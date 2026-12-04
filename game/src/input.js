// Keyboard (and the on-screen buttons) into one input shape the world understands:
// { throttle: -1..1, steer: -1..1, drill: boolean }. Mouse never steers the rover.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drill',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, drill: false };
  let actions = 0;

  function onKeyDown(event) {
    const name = KEYS[event.code];
    if (name) {
      held[name] = true;
      event.preventDefault();
    } else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
  }

  function onKeyUp(event) {
    const name = KEYS[event.code];
    if (name) held[name] = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The driving input for this frame. */
    drive() {
      return {
        throttle: (held.up ? 1 : 0) - (held.down ? 1 : 0),
        steer: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        drill: held.drill,
      };
    },
    /** One-shot actions since the last call (start, pause, restart). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
