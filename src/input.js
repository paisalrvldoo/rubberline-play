// Keyboard controls for racing: throttle, brake, steer, confirm, restart, and pause.

export const ACTION_CONFIRM = 1;
export const ACTION_RESTART = 2;
export const ACTION_MENU = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const RESTART = new Set(['KeyR']);
const MENU = new Set(['Escape']);

export function isTouchDevice() {
  try {
    return ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
  } catch (_) {
    return false;
  }
}

export function createInput() {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;

  window.addEventListener('keydown', (e) => {
    if (UP.has(e.code)) up = true;
    else if (DOWN.has(e.code)) down = true;
    else if (LEFT.has(e.code)) left = true;
    else if (RIGHT.has(e.code)) right = true;
    else if (CONFIRM.has(e.code)) {
      if (!e.repeat) actions |= ACTION_CONFIRM;
    } else if (RESTART.has(e.code)) {
      if (!e.repeat) actions |= ACTION_RESTART;
    } else if (MENU.has(e.code)) {
      if (!e.repeat) actions |= ACTION_MENU;
    } else {
      return;
    }
    e.preventDefault();
  });

  window.addEventListener('keyup', (e) => {
    if (UP.has(e.code)) up = false;
    else if (DOWN.has(e.code)) down = false;
    else if (LEFT.has(e.code)) left = false;
    else if (RIGHT.has(e.code)) right = false;
  });

  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
  });

  // On-screen touch controls (mobile). Each pointer is tracked separately so steer + gas work together.
  const touch = { up: false, down: false, left: false, right: false };
  const pointers = new Map();
  const key = { left: 'left', right: 'right', gas: 'up', brake: 'down' };
  const root = document.getElementById('touch-controls');
  if (root) {
    const sync = () => {
      for (const k of Object.keys(touch)) touch[k] = false;
      for (const code of pointers.values()) if (key[code]) touch[key[code]] = true;
      for (const el of root.querySelectorAll('[data-touch]')) {
        el.classList.toggle('is-pressed', [...pointers.values()].includes(el.dataset.touch));
      }
    };
    const release = (e) => {
      pointers.delete(e.pointerId);
      sync();
    };
    for (const el of root.querySelectorAll('[data-touch]')) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const code = el.dataset.touch;
        if (code === 'restart') actions |= ACTION_RESTART;
        else if (code === 'menu') actions |= ACTION_MENU;
        else pointers.set(e.pointerId, code);
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        sync();
      });
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    window.addEventListener('blur', () => { pointers.clear(); sync(); });
  }
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  return {
    setTouchVisible(visible) {
      if (!root) return;
      root.classList.toggle('hidden', !visible);
      if (!visible) { pointers.clear(); for (const k of Object.keys(touch)) touch[k] = false; }
    },
    controls() {
      return {
        throttle: (up || touch.up) ? 1 : 0,
        brake: (down || touch.down) ? 1 : 0,
        steer: ((right || touch.right) ? 1 : 0) - ((left || touch.left) ? 1 : 0),
      };
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
