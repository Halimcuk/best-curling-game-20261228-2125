// Stone physics on river ice: friction, handle curl that grows as the stone
// slows, river-current drift, sweeping that cuts friction and straightens the
// bend, and elastic stone-on-stone collisions with momentum transfer — so
// takeouts, raises, freezes and ticks all fall out of the same simulation.
// The aim preview and the rival AI run this exact code on cloned stones.

import { BACK_X, BASE_FRICTION, CURL_SCALE, HOUSE, SHEET, STONE_R, WAKE, tideDriftAt } from './config.js';

let nextId = 1;

export function createStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0, curl: 0,
    active: true, // still on the sheet
    touched: false, // has made contact this throw (hog-line rule)
    thrown: false, // the stone delivered this turn
    spin: 0, // visual handle rotation
    fade: 1, // removal animation
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.active && speedOf(s) > 0.5);
}

export function distToButton(s) {
  return Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
}

/** A stone counts if any part of it touches the outer ring. */
export function inHouse(s) {
  return s.active && distToButton(s) <= HOUSE.rings[0] + STONE_R * 0.6;
}

/**
 * Advance all stones by dt. env: { ice, sweepId, sweepPower } — sweepId is the
 * stone being brushed (or -1), sweepPower 0..1 how hard. Returns clack events.
 */
export function stepStones(stones, dt, env, events) {
  const ice = env.ice;
  for (const s of stones) {
    if (!s.active) continue;
    const speed = speedOf(s);
    if (speed <= 0.5) { s.vx = 0; s.vy = 0; continue; }
    const swept = s.id === env.sweepId && env.sweepPower > 0;
    // Lantern Wake: a stone riding a polished wake lane runs faster.
    let onWake = false;
    if (env.wakes) {
      for (const w of env.wakes) {
        const dx = s.x - w.x; const dy = s.y - w.y;
        if (dx * dx + dy * dy < WAKE.radius * WAKE.radius) { onWake = true; break; }
      }
    }
    s.onWake = onWake;
    // Friction: sweeping melts a film of water under the stone.
    const friction = BASE_FRICTION * ice.friction * (swept ? 1 - 0.48 * env.sweepPower : 1)
      * (onWake ? 1 - WAKE.frictionCut : 1);
    // Curl: lateral acceleration perpendicular to travel, stronger as the
    // stone slows and straighter while swept. curl > 0 bends to the right of
    // travel (down-screen on a normal delivery), curl < 0 to the left.
    const ux = s.vx / speed;
    const uy = s.vy / speed;
    const bend = (s.curl / 2) * CURL_SCALE * ice.curl * (swept ? 1 - 0.55 * env.sweepPower : 1)
      * (170 / (speed + 170));
    s.vx += (-uy * bend) * dt;
    s.vy += (ux * bend + ice.drift + tideDriftAt(s.y)) * dt;
    // Apply friction along the (new) direction of travel.
    const speed2 = speedOf(s);
    const slowed = Math.max(0, speed2 - friction * dt);
    if (slowed <= 0.5) { s.vx = 0; s.vy = 0; }
    else { s.vx *= slowed / speed2; s.vy *= slowed / speed2; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.spin += (s.curl * 0.9 + speed * 0.004) * dt;
    // Fully past the back line or off the side of the sheet: out of play.
    if (s.x - STONE_R > BACK_X || s.y < SHEET.y - STONE_R || s.y > SHEET.y + SHEET.h + STONE_R
      || s.x < SHEET.x - STONE_R * 2) {
      s.active = false;
      s.vx = 0; s.vy = 0;
      if (events) events.push({ type: 'out', x: s.x, y: s.y, team: s.team });
    }
  }
  // Elastic collisions, equal mass, restitution 0.93: a head-on takeout
  // transfers nearly all the momentum; a glancing tick keeps most of it.
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.active) continue;
      if (speedOf(a) <= 0.5 && speedOf(b) <= 0.5) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * 0.965; // (1 + restitution) / 2 for equal masses
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // The struck stone inherits a whisper of the striker's handle.
      b.curl = b.curl * 0.4 + a.curl * 0.25;
      a.touched = true;
      b.touched = true;
      if (events && rel > 35) events.push({ type: 'clack', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.min(1, rel / 520) });
    }
  }
}

/**
 * Simulate a throw on cloned stones until everything rests (or maxSeconds).
 * launch: { team, x, y, angle, speed, curl }. Returns { stones, thrown, path }
 * where path samples the thrown stone's route for the aim preview.
 */
export function simulateThrow(stones, launch, ice, maxSeconds = 9, samplePath = false, wakes = null) {
  const sim = cloneStones(stones);
  const thrown = createStone(launch.team, launch.x, launch.y);
  thrown.vx = Math.cos(launch.angle) * launch.speed;
  thrown.vy = Math.sin(launch.angle) * launch.speed;
  thrown.curl = launch.curl;
  thrown.thrown = true;
  sim.push(thrown);
  const path = samplePath ? [{ x: thrown.x, y: thrown.y }] : null;
  const dt = 1 / 60;
  const steps = Math.floor(maxSeconds / dt);
  for (let i = 0; i < steps; i++) {
    stepStones(sim, dt, { ice, sweepId: -1, sweepPower: 0, wakes }, null);
    if (samplePath && i % 4 === 0) path.push({ x: thrown.x, y: thrown.y });
    if (!anyMoving(sim)) break;
  }
  if (samplePath) path.push({ x: thrown.x, y: thrown.y });
  return { stones: sim, thrown, path };
}

/**
 * Score an end: only the team with the stone closest to the button scores,
 * one point per stone closer than the opponent's best. Returns the ranked
 * in-house stones too, for the scoring close-up.
 */
export function scoreEnd(stones) {
  const ranked = stones
    .filter(inHouse)
    .map((s) => ({ stone: s, dist: distToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (ranked.length === 0) return { team: -1, points: 0, ranked };
  const team = ranked[0].stone.team;
  let points = 0;
  for (const entry of ranked) {
    if (entry.stone.team !== team) break;
    points++;
  }
  return { team, points, ranked };
}

/** The stone of `team` closest to the button, or null. */
export function closestStone(stones, team) {
  let best = null;
  let bestDist = Infinity;
  for (const s of stones) {
    if (!s.active || s.team !== team) continue;
    const d = distToButton(s);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  return best;
}
