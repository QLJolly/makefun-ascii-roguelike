// Boot and the one loop: the game is turn-based, so the loop only acts when the player
// presses a key, and repaints only when something changed. The game moves between four
// screens: title, play, paused and game over.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_NEW_SEED, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let dirty = true;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    dirty = true;
    announce(`Playing. ${world.state.quest.title}. Find the clue-stone in region 2.`);
  }

  function newSeed() {
    const fresh = Math.floor(Math.random() * 4294967296);
    window.location.search = `?seed=${fresh}`;
  }

  function endGame() {
    screen = SCREEN_OVER;
    dirty = true;
    announce(world.state.phase === 'won' ? `Victory. ${world.state.outcome}` : `Dead. ${world.state.outcome}`);
  }

  function handleInput() {
    const actions = input.takeActions();
    const use = input.takeUse();
    const moves = input.takeMoves();
    if (actions & ACTION_NEW_SEED && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      newSeed();
      return;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      dirty = true;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      dirty = true;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (use === 'wait') {
      world.act({ type: 'wait' });
      dirty = true;
    } else if (use) {
      world.act({ type: 'use', item: use });
      dirty = true;
    }
    for (const move of moves) {
      if (world.state.phase !== 'play') break;
      const events = world.act({ type: 'move', dx: move.dx, dy: move.dy });
      dirty = true;
      if (events & (EVENT_OVER | EVENT_WIN)) {
        endGame();
        return;
      }
    }
    if (world.state.phase !== 'play') endGame();
  }

  function frame() {
    requestAnimationFrame(frame);
    handleInput();
    if (dirty) {
      renderer.draw(world.state, screen);
      dirty = false;
    }
  }

  canvas.addEventListener('pointerdown', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      dirty = true;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
