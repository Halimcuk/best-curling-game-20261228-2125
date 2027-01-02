// Deterministic screenshot scenes behind ?shot=cover|title|calls|score.
// Each scene is staged through the real game code — a real match state, real
// stones placed where a real end would leave them, and for the cover a real
// throw simulated with the brush down so the trail is the game's own — then
// frozen for the camera. Same seed, same frame.

import { CY, HOUSE, STEP, TEAM_PLAYER, TEAM_RIVAL } from './config.js';
import { createStone } from './physics.js';
import { SCREEN_CALLS, SCREEN_END_SCORE, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

function place(m, team, x, y, spin = 0.4) {
  const stone = createStone(team, x, y);
  stone.spin = spin;
  m.stones.push(stone);
  return stone;
}

function stageCover(world) {
  // End 3 against Mak Sari, Kapuas up 4-3 with hammer, Frosty ice: stones of
  // both teams in and around the house, a guard out front, and the player's
  // come-around stone mid-slide with both sweepers working the brush trail.
  world.campaign.unlocked = 3;
  world.campaign.upgrades = { wide: true, preview: true };
  world.startMatch(1);
  const m = world.match;
  m.end = 3;
  m.score = [4, 3];
  m.hammer = TEAM_PLAYER;
  m.ice = { name: 'FROSTY', friction: 1.05, curl: 1.65, drift: 0, tint: '#eaf6ff', desc: '' };
  m.callIdx = 9; // Come-Around
  m.curlSel = 2;
  m.thrown = [4, 5];
  m.turn = TEAM_PLAYER;
  // Rival teal stones: one counting on the button edge, one in the 8-foot.
  place(m, TEAM_RIVAL, HOUSE.x - 18, CY - 26, 0.9);
  place(m, TEAM_RIVAL, HOUSE.x + 58, CY + 44, 2.2);
  place(m, TEAM_RIVAL, HOUSE.x - 96, CY + 74, 1.4);
  // Kapuas red-amber stones: biting the button, one behind, one guard.
  place(m, TEAM_PLAYER, HOUSE.x + 34, CY - 8, 2.8);
  place(m, TEAM_PLAYER, HOUSE.x - 44, CY + 52, 0.2);
  place(m, TEAM_PLAYER, HOUSE.x - 196, CY - 34, 1.1); // guard
  place(m, TEAM_PLAYER, HOUSE.x - 238, CY + 88, 2.0); // corner guard
  place(m, TEAM_RIVAL, HOUSE.x - 168, CY + 118, 0.6);
  place(m, TEAM_RIVAL, 512, CY - 96, 1.7); // upstream guard in the tide lane
  place(m, TEAM_PLAYER, 586, CY + 104, 2.4); // downstream corner stone
  // A Lantern Wake polished by an earlier swept draw, curving to the house.
  m.wakes = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    m.wakes.push({ x: 300 + t * 620, y: CY + 92 - Math.sin(t * Math.PI) * 118 + t * 30, team: TEAM_PLAYER });
  }
  // The live throw: come-around weight with full curl, swept the whole way.
  world.launch(m, TEAM_PLAYER, 0.052, 352, 2);
  m.thrown = [5, 5];
  m.stamina = 0.62;
  const ctl = { pointer: { x: 900, y: CY + 40 }, sweep: true };
  for (let i = 0; i < 60 * 6; i++) {
    world.update(STEP, ctl);
    const stone = m.stones.find((s) => s.id === m.thrownId);
    if (stone && stone.x > 722) break;
  }
  m.sweeping = true;
  m.sweepStoneId = m.thrownId;
  m.stamina = 0.62;
  world.message = 'Come-Around on the Lantern Wake — sweep with SPACE!';
  world.messageT = 99;
  world.screen = SCREEN_PLAY;
}

function stageTitle(world) {
  world.campaign.unlocked = 3;
  world.campaign.points = 170;
  world.campaign.wins = [2, 1, 0, 0];
  world.campaign.upgrades = { wide: true, stamina: true };
  world.selectedRival = 2;
  world.screen = SCREEN_TITLE;
  world.match = null;
}

function stageCalls(world) {
  world.campaign.unlocked = 2;
  world.campaign.points = 210;
  world.campaign.upgrades = { wide: true, steady: true };
  world.startMatch(1);
  const m = world.match;
  m.end = 2;
  m.score = [2, 1];
  m.callIdx = 3; // Takeout selected
  place(m, TEAM_RIVAL, HOUSE.x - 12, CY + 18, 1.2);
  place(m, TEAM_PLAYER, HOUSE.x - 190, CY - 20, 0.5);
  world.callsReturn = SCREEN_PLAY;
  world.screen = SCREEN_CALLS;
  world.messageT = 0;
}

function stageScore(world) {
  world.campaign.unlocked = 2;
  world.startMatch(1);
  const m = world.match;
  m.end = 3;
  m.score = [6, 3];
  m.hammer = TEAM_RIVAL;
  m.thrown = [6, 6];
  // Kapuas counts two: red stones at 14 cm and 41 cm, teal best at 63 cm.
  const a = place(m, TEAM_PLAYER, HOUSE.x - 8, CY + 4, 0.7);
  const b = place(m, TEAM_PLAYER, HOUSE.x + 20, CY - 12, 2.4);
  const c = place(m, TEAM_RIVAL, HOUSE.x - 30, CY - 18, 1.6);
  const d = place(m, TEAM_RIVAL, HOUSE.x + 66, CY + 40, 0.3);
  const e = place(m, TEAM_PLAYER, HOUSE.x - 104, CY + 58, 1.9);
  const dist = (s) => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
  m.lastEnd = {
    team: TEAM_PLAYER, points: 2, end: 3, ice: m.ice.name,
    ranked: [a, b, c, d, e].map((stone) => ({ stone, dist: dist(stone) }))
      .sort((p, q) => p.dist - q.dist),
  };
  world.screen = SCREEN_END_SCORE;
  world.messageT = 0;
}

export function stageShot(name, world) {
  if (name === 'title') stageTitle(world);
  else if (name === 'calls') stageCalls(world);
  else if (name === 'score') stageScore(world);
  else stageCover(world);
  world.time = 12.5; // fixed lantern flicker phase
}
