// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that pathfinds to the clue, the
// gear in order, the quest and home — attacking when cornered, spending a torch on a wolf
// pack, eating when hurt, resting when winded — so every frame is what a real run looks
// like and the same seed always gives the same frame.
import { T } from './config.js';
import { EVENT_SHIFT } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const MAX_TURNS = 4000;

/** The step that puts the most distance between the player and the nearest foe. */
function retreatStep(world) {
  const state = world.state;
  const p = state.player;
  let best = null;
  let bestScore = -Infinity;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!world.walkable(nx, ny)) continue;
    if (world.enemyAt(nx, ny)) continue;
    const nearest = Math.min(...state.enemies.map((e) => Math.abs(e.x - nx) + Math.abs(e.y - ny)), 99);
    const home = Math.abs(nx - state.trailhead.x) + Math.abs(ny - state.trailhead.y);
    const score = nearest * 10 - home;
    if (score > bestScore) {
      bestScore = score;
      best = { dx, dy };
    }
  }
  return best;
}

/** True when a foe stands in a straight line within 4 tiles with a clear throw. */
function stoneInLine(world) {
  const p = world.state.player;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let x = p.x;
    let y = p.y;
    for (let i = 0; i < 4; i += 1) {
      x += dx;
      y += dy;
      const tile = world.tileAt(x, y);
      if (tile === T.WALL || tile === T.TREE || tile === T.RUBBLE) break;
      if (world.enemyAt(x, y)) return true;
    }
  }
  return false;
}

/** One autopilot turn: fight, spend, rest, or walk the path to the current goal.
 *  `memory` carries the cached path across turns: the autopilot commits to a route and
 *  follows it instead of re-pathing every turn, which would let a shadowing foe herd
 *  it back and forth between two tiles. */
export function autopilotStep(world, memory = {}) {
  const state = world.state;
  if (state.phase !== 'play') return false;
  const p = state.player;
  const adjacent = state.enemies.filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
  const near = state.enemies.filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 2);

  if (adjacent.length > 0) {
    memory.path = null;
    const wolves = adjacent.filter((e) => e.kind === 'wolf').length;
    if (p.hp <= 8 && (p.items.ration ?? 0) > 0) {
      world.act({ type: 'use', item: 'ration' });
      return true;
    }
    if (wolves >= 2 && (p.items.torch ?? 0) > 0) {
      world.act({ type: 'use', item: 'torch' });
      return true;
    }
    // Outnumbered and hurt: smoke out or fall back rather than stand and die.
    if (p.hp <= 12 && adjacent.length >= 2) {
      if ((p.items.smoke ?? 0) > 0) {
        world.act({ type: 'use', item: 'smoke' });
        return true;
      }
      const away = retreatStep(world);
      if (away) {
        world.act({ type: 'move', dx: away.dx, dy: away.dy });
        return true;
      }
    }
    // Attack the weakest adjacent foe.
    const target = [...adjacent].sort((a, b) => a.hp - b.hp)[0];
    world.act({ type: 'move', dx: Math.sign(target.x - p.x), dy: Math.sign(target.y - p.y) });
    return true;
  }
  if (p.hp <= 12 && (p.items.ration ?? 0) > 0 && near.length === 0) {
    world.act({ type: 'use', item: 'ration' });
    return true;
  }
  // Soften a foe at range before it closes in.
  if ((p.items.stone ?? 0) > 0 && stoneInLine(world)) {
    world.act({ type: 'use', item: 'stone' });
    return true;
  }
  // Catch your breath between fights: rest while nothing is close. The threshold is
  // "meaningfully hurt", not "below full": in the frost without a cloak, waiting heals
  // +2 while the cold bites -1, so resting at 29 of 30 HP would loop forever.
  const close = state.enemies.filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 4);
  if (close.length === 0 && (p.hp <= p.maxHp - 3 || p.stamina < p.maxStamina)) {
    world.act({ type: 'wait' });
    return true;
  }
  if (p.stamina < 3 && near.length === 0) {
    world.act({ type: 'wait' });
    return true;
  }
  const goal = world.nextGoal();
  const goalKey = `${goal.x},${goal.y}:${goal.label}`;
  if (memory.goal !== goalKey || !memory.path || memory.path.length === 0) {
    memory.goal = goalKey;
    memory.path = world.findPath(p.x, p.y, goal.x, goal.y);
  }
  let step = memory.path && memory.path[0];
  // The cached step must still be next to the player; if a fight or a retreat moved
  // the player off the route, re-path from where it stands.
  if (step && Math.abs(step.x - p.x) + Math.abs(step.y - p.y) !== 1) {
    memory.path = world.findPath(p.x, p.y, goal.x, goal.y);
    step = memory.path && memory.path[0];
  }
  if (step) {
    memory.path.shift();
    world.act({ type: 'move', dx: Math.sign(step.x - p.x), dy: Math.sign(step.y - p.y) });
    return true;
  }
  // No path (the goal sits behind rubble, or it moved): push toward the goal and clear
  // whatever is bumped; if truly stuck, wait a turn so the foes move.
  memory.path = null;
  const dx = Math.sign(goal.x - p.x);
  const dy = Math.sign(goal.y - p.y);
  if (dx !== 0) world.act({ type: 'move', dx, dy: 0 });
  else if (dy !== 0) world.act({ type: 'move', dx: 0, dy });
  else world.act({ type: 'wait' });
  return true;
}

/** Play until `stop(state, events)` is true, the run ends, or the turn cap is hit.
 *  A run that has not moved in 120 turns is stuck (a wall, a sealed pass): stop it
 *  rather than burn the whole cap bumping into it. */
function playUntil(world, stop) {
  const memory = {};
  let lastPos = '';
  let still = 0;
  for (let i = 0; i < MAX_TURNS; i += 1) {
    if (world.state.phase !== 'play') return world.state.phase;
    autopilotStep(world, memory);
    if (stop(world.state)) return 'stopped';
    const pos = `${world.state.player.x},${world.state.player.y}`;
    if (pos === lastPos) {
      still += 1;
      if (still >= 120) return 'stuck';
    } else {
      lastPos = pos;
      still = 0;
    }
  }
  return world.state.phase;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over a fresh mountain. encounter: mid-fight with a real choice.
 * return: the quest done, the pass changed on the way back. end: the run's outcome.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'encounter' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, note: 'title' };
  }
  if (name === 'encounter') {
    // Stop mid-fight, where the choice is real: a foe next to the player and either
    // another foe close by or a usable item in hand (torch, smoke, stone, ration).
    const choice = (state) => {
      const p = state.player;
      const adjacent = state.enemies.filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
      if (adjacent.length === 0) return false;
      const near = state.enemies.filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 3).length;
      const armed = (p.items.torch ?? 0) + (p.items.smoke ?? 0) + (p.items.stone ?? 0) > 0;
      return near >= 2 || armed;
    };
    playUntil(world, choice);
    if (world.state.phase === 'dead') {
      // A dead autopilot makes a poor encounter shot: try again from the start, and
      // stop at the first foe met instead of waiting for a choice.
      world.reset();
      playUntil(world, (state) => {
        const p = state.player;
        return state.enemies.some((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
      });
    }
    return { screen: world.state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER, note: 'encounter' };
  }
  if (name === 'return') {
    playUntil(world, (state) => state.questDone);
    if (world.state.phase === 'play') {
      // Walk home until the pass changes again behind the player: a shift that fires
      // after the quest, so its line is fresh in the log for the screenshot.
      const before = world.state.changed.size;
      playUntil(world, (state) => state.changed.size > before || state.phase !== 'play');
    }
    return { screen: world.state.phase === 'play' ? SCREEN_PLAY : SCREEN_OVER, note: 'return' };
  }
  // end: play the whole run out.
  playUntil(world, () => false);
  return { screen: SCREEN_OVER, note: 'end' };
}
