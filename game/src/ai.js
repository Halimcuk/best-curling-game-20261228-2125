// Rival skip AI. Each of the 4 skips has a style — guard wall, takeout artist,
// draw surgeon, near-perfect all-rounder — and picks a shot the way a skip
// reads an end: who is counting, how many stones are left, who holds hammer.
// The chosen shot is then solved against the real physics by trying candidate
// angles, speeds and handle turns on cloned stones and keeping the throw whose
// simulated result best matches the intent, then blurred by the skip's skill.

import { CY, HACK_X, HOUSE, STONE_R, TEAM_PLAYER, TEAM_RIVAL } from './config.js';
import { closestStone, distToButton, inHouse, scoreEnd, simulateThrow } from './physics.js';
import { bell } from './random.js';

const LAUNCH = { x: HACK_X + 26, y: CY };

/** Where each shot-call target sits right now (shared by AI and preview ring). */
export function callTarget(kind, stones, team) {
  const foe = team === TEAM_PLAYER ? TEAM_RIVAL : TEAM_PLAYER;
  const foeBest = closestStone(stones, foe);
  const ownBest = closestStone(stones, team);
  switch (kind) {
    case 'guard': return { x: HOUSE.x - HOUSE.rings[0] - 62, y: CY };
    case 'corner': return { x: HOUSE.x - HOUSE.rings[0] - 40, y: CY - 96 };
    case 'takeout': return foeBest ? { x: foeBest.x, y: foeBest.y } : { x: HOUSE.x, y: CY };
    case 'peel': {
      const guard = stones.filter((s) => s.active && s.team === foe && s.x < HOUSE.x - 60)
        .sort((a, b) => distToButton(a) - distToButton(b))[0];
      return guard ? { x: guard.x, y: guard.y } : (foeBest ? { x: foeBest.x, y: foeBest.y } : { x: HOUSE.x, y: CY });
    }
    case 'double': {
      const foes = stones.filter((s) => s.active && s.team === foe && inHouse(s))
        .sort((a, b) => distToButton(a) - distToButton(b));
      if (foes.length >= 2) return { x: (foes[0].x + foes[1].x) / 2, y: (foes[0].y + foes[1].y) / 2 };
      return foeBest ? { x: foeBest.x, y: foeBest.y } : { x: HOUSE.x, y: CY };
    }
    case 'freeze': return foeBest ? { x: foeBest.x - STONE_R * 2 - 2, y: foeBest.y } : { x: HOUSE.x, y: CY };
    case 'raise': {
      const own = stones.filter((s) => s.active && s.team === team && s.x < HOUSE.x - 40)
        .sort((a, b) => distToButton(a) - distToButton(b))[0];
      return own ? { x: own.x, y: own.y } : { x: HOUSE.x, y: CY };
    }
    case 'tick': {
      const guard = stones.filter((s) => s.active && s.team === foe && s.x < HOUSE.x - 60)
        .sort((a, b) => distToButton(a) - distToButton(b))[0];
      return guard ? { x: guard.x - 6, y: guard.y + STONE_R } : { x: HOUSE.x, y: CY };
    }
    case 'around': return { x: HOUSE.x - 26, y: CY + 58 };
    case 'blank': return { x: HOUSE.x + 40, y: CY };
    case 'button':
    default: return { x: HOUSE.x, y: CY };
  }
}

/**
 * Decide the rival's intent for this stone. ctx: { stones, thrown:[p,r],
 * hammer, end, score }. Returns { kind, label } where kind matches callTarget.
 */
export function chooseIntent(rival, ctx) {
  const stones = ctx.stones;
  const mine = closestStone(stones, TEAM_RIVAL);
  const theirs = closestStone(stones, TEAM_PLAYER);
  const counting = scoreEnd(stones);
  const myStonesLeft = 6 - ctx.thrown[TEAM_RIVAL];
  const lastStone = myStonesLeft === 1;
  const iCount = counting.team === TEAM_RIVAL;
  const theyCount = counting.team === TEAM_PLAYER;
  const guardsMine = stones.some((s) => s.active && s.team === TEAM_RIVAL && s.x < HOUSE.x - 70 && Math.abs(s.y - CY) < 70);
  const style = rival.style;

  if (lastStone) {
    if (theyCount && theirs && inHouse(theirs)) {
      // Must remove or out-draw their counter.
      return style === 'draw' && counting.points === 1
        ? { kind: 'freeze', label: 'Freeze' }
        : { kind: 'takeout', label: 'Takeout' };
    }
    if (iCount && counting.points >= 2) return { kind: 'guard', label: 'Guard' };
    return { kind: 'button', label: 'Hammer Draw' };
  }
  if (style === 'guard') {
    if (!guardsMine && ctx.thrown[TEAM_RIVAL] < 3) return { kind: 'guard', label: 'Guard' };
    if (theyCount && theirs && inHouse(theirs)) return { kind: 'around', label: 'Come-Around' };
    return { kind: 'button', label: 'Draw' };
  }
  if (style === 'takeout') {
    if (theirs && (inHouse(theirs) || distToButton(theirs) < HOUSE.rings[0] + 90)) {
      return counting.points >= 2 && theyCount
        ? { kind: 'double', label: 'Double' }
        : { kind: 'takeout', label: 'Takeout' };
    }
    return { kind: 'button', label: 'Draw' };
  }
  if (style === 'draw') {
    if (theyCount && mine && inHouse(mine)) return { kind: 'freeze', label: 'Freeze' };
    if (theyCount && theirs && inHouse(theirs) && counting.points >= 2) return { kind: 'takeout', label: 'Takeout' };
    return { kind: 'button', label: 'Draw' };
  }
  // perfect: the whole book, chosen by the count.
  if (theyCount && counting.points >= 2) return { kind: 'double', label: 'Double' };
  if (theyCount && theirs && inHouse(theirs)) {
    return guardsMine ? { kind: 'takeout', label: 'Takeout' } : { kind: 'freeze', label: 'Freeze' };
  }
  if (iCount && !guardsMine) return { kind: 'guard', label: 'Guard' };
  if (iCount) return { kind: 'corner', label: 'Corner Guard' };
  return { kind: 'button', label: 'Draw' };
}

const HIT_KINDS = new Set(['takeout', 'double', 'peel', 'raise', 'tick', 'blank']);

/**
 * Solve a throw at `target` by simulating candidates. For draw-weight kinds
 * the thrown stone should come to rest on the target; for hit kinds it should
 * arrive fast and leave the rival counting nothing. Returns launch parameters.
 */
export function solveThrow(stones, ice, team, kind, target) {
  const foe = team === TEAM_PLAYER ? TEAM_RIVAL : TEAM_PLAYER;
  const baseAngle = Math.atan2(target.y - LAUNCH.y, target.x - LAUNCH.x);
  const hit = HIT_KINDS.has(kind);
  const speeds = hit
    ? [440, 500, 560, 620]
    : [255, 290, 320, 348, 378, 415];
  const angles = [-0.042, -0.021, 0, 0.021, 0.042];
  const curls = hit ? [-1, 1] : [-2, -1, 1, 2];
  let best = null;
  let bestScore = -Infinity;
  for (const curl of curls) {
    for (const da of angles) {
      for (const speed of speeds) {
        const angle = baseAngle + da;
        const sim = simulateThrow(stones, { team, x: LAUNCH.x, y: LAUNCH.y, angle, speed, curl }, ice, 9, false);
        const result = scoreEnd(sim.stones);
        let value;
        if (hit) {
          const foeLeft = sim.stones.filter((s) => s.active && s.team === foe && inHouse(s)).length;
          const mineLeft = sim.stones.filter((s) => s.active && s.team === team && inHouse(s)).length;
          value = -foeLeft * 130 + mineLeft * 45
            + (result.team === team ? result.points * 90 : result.team === foe ? -result.points * 70 : 0)
            - (sim.thrown.active ? 0 : 12);
        } else {
          const miss = Math.hypot(sim.thrown.x - target.x, sim.thrown.y - target.y);
          value = -miss * 1.6
            + (result.team === team ? result.points * 80 : result.team === foe ? -result.points * 55 : 0)
            - (sim.thrown.active ? 0 : 260);
        }
        if (value > bestScore) {
          bestScore = value;
          best = { angle, speed, curl };
        }
      }
    }
  }
  // Refine around the winner once, finer.
  const coarse = best;
  for (const da of [-0.008, 0, 0.008]) {
    for (const ds of [-14, 0, 14]) {
      const angle = coarse.angle + da;
      const speed = coarse.speed + ds;
      const sim = simulateThrow(stones, { team, x: LAUNCH.x, y: LAUNCH.y, angle, speed, curl: coarse.curl }, ice, 9, false);
      const miss = Math.hypot(sim.thrown.x - target.x, sim.thrown.y - target.y);
      const result = scoreEnd(sim.stones);
      const value = hit
        ? (result.team === team ? result.points * 90 : result.team === foe ? -result.points * 70 : 0) - miss * 0.15
        : -miss * 1.6 + (result.team === team ? result.points * 80 : result.team === foe ? -result.points * 55 : 0)
          - (sim.thrown.active ? 0 : 260);
      if (value > bestScore) {
        bestScore = value;
        best = { angle, speed, curl: coarse.curl };
      }
    }
  }
  return best;
}

/** The rival's full decision: intent, solved throw, skill-blurred release. */
export function rivalShot(rival, ctx, random) {
  const intent = chooseIntent(rival, ctx);
  const target = callTarget(intent.kind, ctx.stones, TEAM_RIVAL);
  const solved = solveThrow(ctx.stones, ctx.ice, TEAM_RIVAL, intent.kind, target);
  const error = 1 - rival.skill;
  return {
    label: intent.label,
    kind: intent.kind,
    angle: solved.angle + bell(random) * 0.016 * error * 2.2,
    speed: solved.speed * (1 + bell(random) * 0.055 * error * 2.2),
    curl: solved.curl,
  };
}

/** An auto-player throw (used by the headless full-match simulation test). */
export function autoPlayerShot(ctx, random) {
  const counting = scoreEnd(ctx.stones);
  const theirs = closestStone(ctx.stones, TEAM_RIVAL);
  const kind = counting.team === TEAM_RIVAL && theirs && inHouse(theirs) ? 'takeout' : 'button';
  const target = callTarget(kind, ctx.stones, TEAM_PLAYER);
  const solved = solveThrow(ctx.stones, ctx.ice, TEAM_PLAYER, kind, target);
  return {
    label: kind,
    kind,
    angle: solved.angle + bell(random) * 0.008,
    speed: solved.speed * (1 + bell(random) * 0.02),
    curl: solved.curl,
  };
}

export { LAUNCH };
