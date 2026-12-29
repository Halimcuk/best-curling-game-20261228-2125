// Mouse and keyboard input, translated into logical 1280x720 coordinates.
// Held state is polled each frame; discrete presses queue up for the world.

import { FIELD } from './config.js';

export function createInput(canvas) {
  const state = {
    pointer: { x: FIELD.width / 2, y: FIELD.height / 2, down: false },
    keys: new Set(),
    pressed: [], // discrete key names, drained by the main loop
    clicks: [], // {x, y} on pointer release, drained by the main loop
    wheel: 0,
    gestured: false, // any pointer/key activity (audio may start)
  };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = true;
    state.downAt = { x: p.x, y: p.y, time: performance.now() };
    state.gestured = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = false;
    state.clicks.push({ x: p.x, y: p.y, downAt: state.downAt });
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    state.wheel += Math.sign(event.deltaY);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) state.pressed.push(key);
    state.keys.add(key);
    state.gestured = true;
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    state.keys.delete(key);
  });
  window.addEventListener('blur', () => {
    state.keys.clear();
    state.pointer.down = false;
  });

  return state;
}
