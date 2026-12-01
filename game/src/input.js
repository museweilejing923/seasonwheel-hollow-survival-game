// Keyboard and mouse intent: the simulation reads one plain intent object per step, so the
// screenshot autopilot can drive the exact same rules a player's hands do.

import { VIEW } from './config.js';

/** A fresh intent: no movement, aim at the player's feet, no buttons pressed. */
export function createIntent() {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    aimX: 0,
    aimY: 0,
    gather: false,
    swing: false,
    eat: false,
  };
}

/**
 * Wire DOM events into `intent` and the one-shot `actions` queue. Mouse coordinates are
 * converted into world space by the caller through `toWorld`.
 */
export function bindInput(canvas, intent, actions, toWorld) {
  const keys = new Set();
  const refreshMove = () => {
    intent.moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    intent.moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    intent.sprint = keys.has('shift');
    intent.gather = keys.has('e');
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    refreshMove();
    if (key === ' ') actions.push('swing');
    if (key === 'f') actions.push('eat');
    if (key === 'c') actions.push('craftPanel');
    if (key === 'escape') actions.push('escape');
    if (key === 'p') actions.push('pause');
    if (key === 'm') actions.push('mute');
    if (key >= '1' && key <= '9') actions.push(`select:${Number(key) - 1}`);
    else if (key === '0') actions.push('select:9');
    else if (key === '-') actions.push('select:10');
    else if (key === '=') actions.push('select:11');
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
    refreshMove();
  });

  window.addEventListener('blur', () => {
    keys.clear();
    refreshMove();
  });

  const updateAim = (event) => {
    const rect = canvas.getBoundingClientRect();
    const viewX = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    const viewY = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    const world = toWorld(viewX, viewY);
    intent.aimX = world.x;
    intent.aimY = world.y;
    intent.viewX = viewX;
    intent.viewY = viewY;
  };

  canvas.addEventListener('mousemove', updateAim);
  canvas.addEventListener('mousedown', (event) => {
    updateAim(event);
    if (event.button === 0) actions.push('click');
    if (event.button === 2) actions.push('cancelBuild');
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    if (touch) updateAim(touch);
    actions.push('click');
  }, { passive: true });
}
