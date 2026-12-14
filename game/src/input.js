// Keyboard input for a turn-based game. Every movement keypress queues exactly one
// move (a press between two frames is never lost and never counted twice); one-shot
// presses (confirm, pause, restart, new seed, wait, use item) are queued as flags and
// taken once by the loop.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_NEW_SEED = 8;

const MOVES = {
  ArrowLeft: { dx: -1, dy: 0 },
  KeyA: { dx: -1, dy: 0 },
  KeyH: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
  KeyL: { dx: 1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  KeyW: { dx: 0, dy: -1 },
  KeyK: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyS: { dx: 0, dy: 1 },
  KeyJ: { dx: 0, dy: 1 },
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const NEW_SEED = new Set(['KeyN']);
const WAIT = new Set(['Period', 'Comma']);
const USE = { Digit1: 'torch', Digit2: 'ration', Digit3: 'smoke', Digit4: 'stone' };

export function createInput() {
  let moves = [];
  let actions = 0;
  let useItem = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const move = MOVES[event.code];
    if (move) {
      moves.push(move);
      event.preventDefault();
      return;
    }
    if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (RESTART.has(event.code)) {
      actions |= ACTION_RESTART;
    } else if (NEW_SEED.has(event.code)) {
      actions |= ACTION_NEW_SEED;
    } else if (WAIT.has(event.code)) {
      useItem = 'wait';
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (USE[event.code]) {
      useItem = USE[event.code];
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
  });

  return {
    /** The queued moves since the last call, in order. */
    takeMoves() {
      const taken = moves;
      moves = [];
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The item or 'wait' queued by the last one-shot key, or null. */
    takeUse() {
      const taken = useItem;
      useItem = null;
      return taken;
    },
  };
}
