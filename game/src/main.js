// Boot and the one loop. Screens: title/campaign map, play, 12 shot calls +
// 6 brush upgrades, end scoring close-up, match result, pause overlay.
// ?shot=cover|title|calls|score stages a deterministic screenshot scene.
// ?sim=match plays a whole match AI-vs-AI headlessly (verification hook).
// ?seed=N fixes the random stream.

import { CALLS, FIELD, RIVALS, STEP } from './config.js';
import { createRandom } from './random.js';
import { loadCampaign, saveCampaign } from './campaign.js';
import {
  SCREEN_CALLS, SCREEN_END_SCORE, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE, createWorld,
} from './world.js';
import { createRenderer, layoutButtons } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { speedOf } from './physics.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

window.addEventListener('error', (event) => {
  status.textContent = `Error: ${event.message}`;
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const campaign = loadCampaign();
const world = createWorld(createRandom(seed), campaign);
const renderer = createRenderer(canvas);
const audio = createAudio();
audio.setMuted(campaign.muted);

// ------------------------------------------------------------- shot mode
if (params.has('shot')) {
  stageShot(params.get('shot'), world);
  let painted = 0;
  const paint = () => {
    renderer.draw(world, null);
    painted++;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else if (params.has('sim')) {
  // Play a full match with the auto-player against the chosen rival, stepping
  // the real world until the result screen. Proves the game can be finished.
  const rivalIdx = Math.min(RIVALS.length - 1, Math.max(0, Number.parseInt(params.get('rival') ?? '0', 10) || 0));
  world.startMatch(rivalIdx);
  const ctl = { pointer: { x: 900, y: 360 }, sweep: false, autoPlayer: true };
  let steps = 0;
  const limit = 60 * 60 * 30;
  while (world.screen !== SCREEN_RESULT && steps < limit) {
    if (world.screen === SCREEN_END_SCORE) world.confirmEnd();
    world.update(STEP, ctl);
    steps++;
  }
  const m = world.match;
  const summary = `sim done: screen=${world.screen} score=${m.score[0]}-${m.score[1]} `
    + `ends=${m.end} steps=${steps} won=${m.result?.won}`;
  status.textContent = summary;
  document.title = summary;
  window.__simResult = summary;
  renderer.draw(world, null);
} else {
  runGame();
}

// ------------------------------------------------------------- live game
function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let prevDown = false;
  let prevEnter = false;
  let pressConsumedByButton = false;
  let lastPointer = { ...input.pointer };
  let mouseSpeed = 0;
  let lastMessage = '';

  function hitButton(x, y) {
    return layoutButtons(world).find((b) => !b.disabled
      && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  }

  function toggleMute() {
    campaign.muted = !campaign.muted;
    audio.setMuted(campaign.muted);
    saveCampaign(campaign);
    world.say(campaign.muted ? 'Sound off.' : 'Sound on.', 1.6);
  }

  function activate(button) {
    audio.ensure();
    audio.click();
    const m = world.match;
    switch (button.id) {
      case 'rival': world.selectedRival = button.arg; break;
      case 'play': world.startMatch(world.selectedRival); break;
      case 'calls': world.openCalls(); break;
      case 'back': world.closeCalls(); break;
      case 'mute': toggleMute(); break;
      case 'call':
        world.selectCall(button.arg);
        if (world.screen === SCREEN_CALLS && world.callsReturn === SCREEN_PLAY) world.closeCalls();
        break;
      case 'buy': world.buyUpgrade(button.arg); break;
      case 'pause': world.paused = true; break;
      case 'resume': world.paused = false; break;
      case 'restart': if (m) world.startMatch(m.rivalIdx); break;
      case 'title': world.toTitle(); break;
      case 'continue': world.confirmEnd(); break;
      case 'next': if (m) world.startMatch(m.rivalIdx + 1); break;
      case 'rematch': if (m) world.startMatch(m.rivalIdx); break;
      default: break;
    }
  }

  function handleKey(key) {
    audio.ensure();
    const m = world.match;
    if (key === 'm') { toggleMute(); return; }
    if (key === 'Tab') {
      if (world.screen === SCREEN_CALLS) world.closeCalls();
      else if (world.screen === SCREEN_PLAY || world.screen === SCREEN_TITLE) world.openCalls();
      return;
    }
    if (world.paused) {
      if (key === 'p' || key === 'Escape' || key === 'Enter') world.paused = false;
      else if (key === 'r' && m) world.startMatch(m.rivalIdx);
      return;
    }
    if (key === 'p' && world.screen === SCREEN_PLAY) { world.paused = true; return; }
    if (key === 'Escape') {
      if (world.screen === SCREEN_CALLS) world.closeCalls();
      else if (world.screen === SCREEN_PLAY) world.paused = true;
      return;
    }
    // Shot-call keys work in play and on the calls screen.
    const callIndex = CALLS.findIndex((c) => c.key === key);
    if (callIndex >= 0 && m && (world.screen === SCREEN_PLAY || world.screen === SCREEN_CALLS)) {
      world.selectCall(callIndex);
      return;
    }
    if (world.screen === SCREEN_TITLE) {
      if (key === 'ArrowLeft') world.selectedRival = Math.max(0, world.selectedRival - 1);
      else if (key === 'ArrowRight') {
        world.selectedRival = Math.min(campaign.unlocked - 1, world.selectedRival + 1);
      } else if (key === 'Enter' || key === ' ') world.startMatch(world.selectedRival);
      return;
    }
    if (world.screen === SCREEN_END_SCORE && (key === 'Enter' || key === ' ')) {
      world.confirmEnd();
      return;
    }
    if (world.screen === SCREEN_RESULT && m) {
      if (key === 'Enter') {
        if (m.result?.won && m.rivalIdx + 1 < RIVALS.length) world.startMatch(m.rivalIdx + 1);
        else world.startMatch(m.rivalIdx);
      } else if (key === 'r') world.startMatch(m.rivalIdx);
      return;
    }
    if (world.screen === SCREEN_PLAY && m) {
      if (key === 'q' || key === 'a') world.curlDelta(-1);
      else if (key === 'e' || key === 'd') world.curlDelta(1);
      else if (key === 'ArrowUp') world.aimNudge(-0.004);
      else if (key === 'ArrowDown') world.aimNudge(0.004);
      else if (key === 'ArrowLeft') world.curlDelta(-1);
      else if (key === 'ArrowRight') world.curlDelta(1);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (input.gestured) audio.ensure();

    // Pointer press: buttons first, otherwise start charging the throw.
    if (input.pointer.down && !prevDown) {
      const button = hitButton(input.pointer.x, input.pointer.y);
      pressConsumedByButton = !!button;
      if (!button && world.screen === SCREEN_PLAY && !world.paused) world.beginCharge();
    }
    if (!input.pointer.down && prevDown) {
      if (world.match?.charging) world.releaseCharge();
    }
    prevDown = input.pointer.down;
    for (const click of input.clicks.splice(0)) {
      const button = hitButton(click.x, click.y);
      if (button && click.downAt && hitButton(click.downAt.x, click.downAt.y) === button) {
        // Rival cards select on click; a second click on the selected card plays.
        if (button.id === 'rival' && world.selectedRival === button.arg
          && now - (world._lastRivalClick ?? 0) < 450) {
          world.startMatch(button.arg);
        } else {
          activate(button);
        }
        if (button.id === 'rival') world._lastRivalClick = now;
      }
    }
    void pressConsumedByButton;

    for (const key of input.pressed.splice(0)) handleKey(key);
    if (input.wheel !== 0) {
      if (world.screen === SCREEN_PLAY) world.curlDelta(Math.sign(input.wheel));
      input.wheel = 0;
    }
    // Held Enter charges like a held mouse button.
    const enter = input.keys.has('Enter');
    if (enter && !prevEnter && world.screen === SCREEN_PLAY && !world.paused) world.beginCharge();
    if (!enter && prevEnter && world.match?.charging) world.releaseCharge();
    prevEnter = enter;
    // Held arrows fine-aim.
    if (world.screen === SCREEN_PLAY && !world.paused) {
      if (input.keys.has('ArrowUp')) world.aimNudge(-dt * 0.03);
      if (input.keys.has('ArrowDown')) world.aimNudge(dt * 0.03);
    }
    // Fast mouse movement in front of the stone also sweeps.
    const moved = Math.hypot(input.pointer.x - lastPointer.x, input.pointer.y - lastPointer.y);
    mouseSpeed = dt > 0 ? moved / dt : 0;
    lastPointer = { ...input.pointer };

    const m = world.match;
    const sweep = input.keys.has(' ')
      || (input.pointer.down && m?.phase === 'rolling')
      || (mouseSpeed > 1100 && m?.phase === 'rolling');
    const ctl = { pointer: input.pointer, sweep };

    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      world.update(STEP, ctl);
      accumulator -= STEP;
      guard++;
    }
    if (guard === 8) accumulator = 0;

    // Audio from world events and live stone speed.
    let fastest = 0;
    if (m) for (const s of m.stones) if (s.active) fastest = Math.max(fastest, speedOf(s));
    audio.update(dt, fastest, !!m?.sweeping);
    for (const event of world.events.splice(0)) {
      if (event.type === 'clack') audio.clack(event.power);
      else if (event.type === 'release') audio.release();
      else if (event.type === 'cheer') audio.cheer(event.big);
      else if (event.type === 'groan') audio.groan();
    }
    if (world.message && world.message !== lastMessage) {
      lastMessage = world.message;
      status.textContent = world.message;
    }
    renderer.draw(world, input.pointer);
  }
  requestAnimationFrame(frame);
}
