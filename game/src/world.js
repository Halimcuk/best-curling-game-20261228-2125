// Match state machine: campaign screens, 8 ends (plus extra ends on a tie),
// 6 stones a side per end, hammer passing to the team that did not score,
// hog-line and back-line removals, sweeping with brush stamina, the 12 shot
// calls with clean-release power bands, and the 5 rotating river-ice sheets.
// Rendering and input live elsewhere; this file only decides what happens.

import {
  CALLS, CY, ENDS, HOG_X, HOUSE, ICE, RIVALS, STONE_R, STONES_PER_END,
  TEAM_PLAYER, TEAM_RIVAL, THROW,
} from './config.js';
import { anyMoving, createStone, scoreEnd, simulateThrow, speedOf, stepStones } from './physics.js';
import { LAUNCH, autoPlayerShot, callTarget, rivalShot } from './ai.js';
import { buyUpgrade, hasUpgrade, saveCampaign } from './campaign.js';
import { bell } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CALLS = 'calls';
export const SCREEN_END_SCORE = 'endScore';
export const SCREEN_RESULT = 'result';

export function createWorld(random, campaign) {
  const world = {
    random,
    campaign,
    screen: SCREEN_TITLE,
    callsReturn: SCREEN_TITLE,
    paused: false,
    selectedRival: Math.min(campaign.unlocked, RIVALS.length) - 1,
    match: null,
    message: '',
    messageT: 0,
    events: [], // drained by main for audio: clack, release, cheer, groan, out
    time: 0,
  };

  function say(text, seconds = 3.2) {
    world.message = text;
    world.messageT = seconds;
  }
  world.say = say;

  function iceForEnd(end, rivalIdx) {
    return ICE[(end * 2 + rivalIdx) % ICE.length];
  }

  function startEnd(m) {
    m.stones = [];
    m.thrown = [0, 0];
    m.ice = iceForEnd(m.end, m.rivalIdx);
    m.turn = 1 - m.hammer; // team without hammer throws first
    m.phase = m.turn === TEAM_PLAYER ? 'aim' : 'aiThink';
    m.phaseT = 0.9;
    m.power = 0;
    m.charging = false;
    m.aimAdjust = 0;
    m.curlSel = CALLS[m.callIdx].curl;
    m.stamina = 1;
    m.sweeping = false;
    m.sweepStoneId = -1;
    m.thrownId = -1;
    m.trail = [];
    m.track = [];
    m.wakes = []; // Lantern Wake lanes polished this end
    m.aiLabel = '';
    say(m.end > ENDS
      ? `EXTRA END — tied ${m.score[0]}-${m.score[1]}. Next point wins the match.`
      : `End ${m.end} of ${ENDS} · ${m.ice.name} ice — ${m.ice.desc}`, 4);
  }

  world.startMatch = (rivalIdx) => {
    const rival = RIVALS[rivalIdx];
    world.match = {
      rivalIdx,
      rival,
      end: 1,
      score: [0, 0],
      hammer: TEAM_PLAYER, // home sheet: Kapuas throws last in end 1
      callIdx: 0,
      lastEnd: null,
      result: null,
      stones: [],
      thrown: [0, 0],
      turn: TEAM_RIVAL,
      phase: 'aiThink',
      phaseT: 0.9,
      aimAngle: 0,
      aimAdjust: 0,
      power: 0,
      charging: false,
      curlSel: 1,
      stamina: 1,
      sweeping: false,
      sweepStoneId: -1,
      thrownId: -1,
      trail: [],
      track: [],
      wakes: [],
      aiLabel: '',
      ice: ICE[0],
    };
    world.screen = SCREEN_PLAY;
    world.paused = false;
    startEnd(world.match);
    say(`${rival.name} — ${rival.title}. You hold the hammer in end 1.`, 4.5);
  };

  world.toTitle = () => {
    world.screen = SCREEN_TITLE;
    world.paused = false;
    world.selectedRival = Math.min(world.campaign.unlocked, RIVALS.length) - 1;
  };

  world.openCalls = () => {
    world.callsReturn = world.screen === SCREEN_CALLS ? world.callsReturn : world.screen;
    world.screen = SCREEN_CALLS;
  };
  world.closeCalls = () => { world.screen = world.callsReturn; };

  world.selectCall = (index) => {
    const m = world.match;
    if (!m || index < 0 || index >= CALLS.length) return;
    m.callIdx = index;
    m.curlSel = clampCurl(CALLS[index].curl);
    say(`Call: ${CALLS[index].name} — ${CALLS[index].desc}`, 2.6);
  };

  function clampCurl(value) {
    const max = hasUpgrade(world.campaign, 'grip') ? 3 : 2;
    return Math.max(-max, Math.min(max, value));
  }
  world.clampCurl = clampCurl;
  world.curlDelta = (d) => {
    const m = world.match;
    if (m) m.curlSel = clampCurl(m.curlSel + d);
  };
  world.aimNudge = (d) => {
    const m = world.match;
    if (m) m.aimAdjust = Math.max(-0.06, Math.min(0.06, m.aimAdjust + d));
  };

  world.buyUpgrade = (id) => {
    if (buyUpgrade(world.campaign, id)) {
      world.events.push({ type: 'cheer', big: false });
      say('Upgrade fitted to the brush. The dock approves.', 2.6);
      return true;
    }
    say('Not enough victory points for that upgrade yet.', 2.6);
    return false;
  };

  function launch(m, team, angle, speed, curl) {
    const stone = createStone(team, LAUNCH.x, LAUNCH.y);
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    stone.curl = curl;
    stone.thrown = true;
    for (const s of m.stones) s.thrown = false;
    m.stones.push(stone);
    m.thrown[team]++;
    m.thrownId = stone.id;
    m.phase = 'rolling';
    m.phaseT = 0;
    m.power = 0;
    m.charging = false;
    m.aimAdjust = 0;
    m.track = [];
    world.events.push({ type: 'release' });
  }
  world.launch = launch;

  /** Player pressed and holds: power meter starts filling. */
  world.beginCharge = () => {
    const m = world.match;
    if (!m || world.screen !== SCREEN_PLAY || m.phase !== 'aim' || m.turn !== TEAM_PLAYER) return;
    m.charging = true;
    m.power = 0;
  };

  /** Player released: throw, with wobble if outside the call's power band. */
  world.releaseCharge = () => {
    const m = world.match;
    if (!m || !m.charging) return;
    m.charging = false;
    if (m.power < 0.045) { m.power = 0; return; } // a click, not a throw
    const call = CALLS[m.callIdx];
    let [lo, hi] = call.band;
    if (hasUpgrade(world.campaign, 'steady')) {
      const mid = (lo + hi) / 2;
      lo = Math.max(0, mid - (mid - lo) * 2);
      hi = Math.min(1, mid + (hi - mid) * 2);
    }
    let angle = m.aimAngle;
    if (m.power >= lo && m.power <= hi) {
      say(`${call.name} — clean release. Sweep with SPACE!`, 2.2);
    } else {
      angle += bell(random) * 0.0075;
      say(`${call.name} — ${m.power < lo ? 'under the band, wobbly release' : 'over the band, wobbly release'}. Sweep!`, 2.2);
    }
    const speed = THROW.minSpeed + (THROW.maxSpeed - THROW.minSpeed) * m.power;
    launch(m, TEAM_PLAYER, angle, speed, m.curlSel);
  };

  /** Aim preview path for the renderer, simulated on cloned stones. */
  world.preview = () => {
    const m = world.match;
    if (!m || m.phase !== 'aim' || m.turn !== TEAM_PLAYER) return null;
    const call = CALLS[m.callIdx];
    const power = m.charging || m.power > 0 ? m.power : (call.band[0] + call.band[1]) / 2;
    const speed = THROW.minSpeed + (THROW.maxSpeed - THROW.minSpeed) * power;
    const sim = simulateThrow(m.stones, {
      team: TEAM_PLAYER, x: LAUNCH.x, y: LAUNCH.y,
      angle: m.aimAngle, speed, curl: m.curlSel,
    }, m.ice, 9, true, m.wakes);
    let path = sim.path;
    if (!hasUpgrade(world.campaign, 'preview')) {
      // Short preview: only the first stretch of the slide is drawn.
      const cut = [];
      let travelled = 0;
      for (let i = 0; i < path.length; i++) {
        if (i > 0) travelled += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
        if (travelled > 640) break;
        cut.push(path[i]);
      }
      path = cut;
    }
    return {
      path,
      stop: { x: sim.thrown.x, y: sim.thrown.y },
      showStop: hasUpgrade(world.campaign, 'reading'),
      target: callTarget(call.target, m.stones, TEAM_PLAYER),
      power,
    };
  };

  function resolveThrow(m) {
    const thrown = m.stones.find((s) => s.id === m.thrownId);
    if (thrown && thrown.active && !thrown.touched && thrown.x + STONE_R < HOG_X) {
      thrown.active = false;
      say('Hogged! The stone never crossed the hog line and is removed.', 3);
      world.events.push({ type: 'groan' });
    }
    m.sweeping = false;
    m.sweepStoneId = -1;
    if (m.thrown[0] >= STONES_PER_END && m.thrown[1] >= STONES_PER_END) {
      const scored = scoreEnd(m.stones);
      m.lastEnd = { ...scored, end: m.end, ice: m.ice.name };
      if (scored.team >= 0) {
        m.score[scored.team] += scored.points;
        m.hammer = 1 - scored.team; // hammer passes to the team that did not score
      }
      world.screen = SCREEN_END_SCORE;
      if (scored.team === TEAM_PLAYER) world.events.push({ type: 'cheer', big: scored.points >= 3 });
      else if (scored.team === TEAM_RIVAL) world.events.push({ type: 'groan' });
      return;
    }
    m.turn = 1 - m.turn;
    m.phase = m.turn === TEAM_PLAYER ? 'aim' : 'aiThink';
    m.phaseT = 0.9;
    m.stamina = Math.min(1, m.stamina + 0.4);
    m.curlSel = clampCurl(CALLS[m.callIdx].curl);
    if (m.turn === TEAM_PLAYER) {
      const left = STONES_PER_END - m.thrown[TEAM_PLAYER];
      say(`Your stone — ${left} left this end. Call it, aim, hold to charge.`, 2.4);
    }
  }

  function finishMatch(m) {
    const won = m.score[0] > m.score[1];
    const margin = Math.abs(m.score[0] - m.score[1]);
    let earned = 0;
    if (won) {
      const repeat = world.campaign.wins[m.rivalIdx] > 0;
      earned = Math.round((m.rival.reward + margin * 10) * (repeat ? 0.5 : 1));
      world.campaign.points += earned;
      world.campaign.wins[m.rivalIdx]++;
      world.campaign.unlocked = Math.min(RIVALS.length, Math.max(world.campaign.unlocked, m.rivalIdx + 2));
      saveCampaign(world.campaign);
      world.events.push({ type: 'cheer', big: true });
    } else {
      world.events.push({ type: 'groan' });
    }
    m.result = { won, margin, earned };
    world.screen = SCREEN_RESULT;
  }

  /** From the end-score screen: next end, extra end, or the result. */
  world.confirmEnd = () => {
    const m = world.match;
    if (!m || world.screen !== SCREEN_END_SCORE) return;
    if (m.end < ENDS || m.score[0] === m.score[1]) {
      m.end++;
      world.screen = SCREEN_PLAY;
      startEnd(m);
    } else {
      finishMatch(m);
    }
  };

  world.update = (dt, ctl = {}) => {
    world.time += dt;
    if (world.messageT > 0) world.messageT -= dt;
    const m = world.match;
    if (!m || world.paused) return;
    // Brush-trail and stone-track marks fade on the ice.
    for (const mark of m.trail) mark.life -= dt * 0.22;
    m.trail = m.trail.filter((mark) => mark.life > 0);
    for (const mark of m.track) mark.life -= dt * 0.35;
    m.track = m.track.filter((mark) => mark.life > 0);
    for (const s of m.stones) if (!s.active && s.fade > 0) s.fade = Math.max(0, s.fade - dt * 1.6);
    if (world.screen !== SCREEN_PLAY) return;

    if (m.phase === 'aim') {
      const pointer = ctl.pointer;
      if (pointer && pointer.x > LAUNCH.x + 30) {
        const raw = Math.atan2(pointer.y - CY, pointer.x - LAUNCH.x);
        m.aimAngle = Math.max(-THROW.maxAim, Math.min(THROW.maxAim, raw)) + m.aimAdjust;
      } else {
        m.aimAngle = m.aimAdjust;
      }
      if (m.charging) m.power = Math.min(1, m.power + dt / THROW.chargeSeconds);
      m.stamina = Math.min(1, m.stamina + dt * 0.12);
      if (ctl.autoPlayer) {
        m.phaseT -= dt;
        if (m.phaseT <= 0) {
          const shot = autoPlayerShot({ stones: m.stones, ice: m.ice }, random);
          launch(m, TEAM_PLAYER, shot.angle, shot.speed, shot.curl);
        }
      }
      return;
    }

    if (m.phase === 'aiThink') {
      m.phaseT -= dt;
      if (m.phaseT <= 0) {
        const shot = rivalShot(m.rival, {
          stones: m.stones, thrown: m.thrown, hammer: m.hammer,
          end: m.end, score: m.score, ice: m.ice,
        }, random);
        m.aiLabel = `${m.rival.name} calls ${shot.label}`;
        say(`${m.aiLabel}.`, 2.4);
        launch(m, TEAM_RIVAL, shot.angle, shot.speed, shot.curl);
      }
      return;
    }

    if (m.phase === 'rolling') {
      const thrown = m.stones.find((s) => s.id === m.thrownId);
      let sweepPower = 0;
      m.sweeping = false;
      m.sweepStoneId = -1;
      if (thrown && thrown.active && speedOf(thrown) > 25) {
        if (thrown.team === TEAM_PLAYER && ctl.sweep && m.stamina > 0.01) {
          m.sweeping = true;
          m.sweepStoneId = thrown.id;
          sweepPower = hasUpgrade(world.campaign, 'wide') ? 1 : 0.72;
          m.stamina = Math.max(0, m.stamina - dt * (hasUpgrade(world.campaign, 'stamina') ? 0.09 : 0.19));
        } else if (thrown.team === TEAM_RIVAL) {
          // Rival sweepers judge the weight: brush only when the stone is
          // dying short of the house, never on a stone already running long.
          const speed = speedOf(thrown);
          const runLeft = (speed * speed) / (2 * 57 * m.ice.friction);
          if (thrown.x > HOG_X && speed > 60 && speed < 260 && thrown.x + runLeft < HOUSE.x - 60) {
            m.sweeping = true;
            m.sweepStoneId = thrown.id;
            sweepPower = 0.65;
          }
        }
        if (m.sweeping) {
          m.trail.push({
            x: thrown.x + STONE_R + 12, y: thrown.y,
            life: 1, width: hasUpgrade(world.campaign, 'wide') && thrown.team === TEAM_PLAYER ? 30 : 21,
            team: thrown.team,
          });
          if (m.trail.length > 340) m.trail.splice(0, m.trail.length - 340);
          // The sweep polishes a Lantern Wake that lasts the whole end.
          const lastWake = m.wakes[m.wakes.length - 1];
          if (!lastWake || Math.hypot(thrown.x - lastWake.x, thrown.y - lastWake.y) > 24) {
            m.wakes.push({ x: thrown.x, y: thrown.y, team: thrown.team });
            if (m.wakes.length > 220) m.wakes.splice(0, m.wakes.length - 220);
          }
        }
        m.track.push({ x: thrown.x, y: thrown.y, life: 1 });
        if (m.track.length > 260) m.track.splice(0, m.track.length - 260);
      }
      const events = [];
      stepStones(m.stones, dt, { ice: m.ice, sweepId: m.sweepStoneId, sweepPower, wakes: m.wakes }, events);
      for (const event of events) world.events.push(event);
      if (!anyMoving(m.stones)) {
        m.phase = 'settle';
        m.phaseT = 0.6;
        m.sweeping = false;
      }
      return;
    }

    if (m.phase === 'settle') {
      m.phaseT -= dt;
      if (m.phaseT <= 0) resolveThrow(m);
    }
  };

  return world;
}
