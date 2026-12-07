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

  return {
    controls() {
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
      };
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
