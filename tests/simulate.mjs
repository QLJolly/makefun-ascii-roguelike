// Headless tests for When the Mountain Calls. Imports the game's own modules (they are
// DOM-free except render.js, which gets a stub window/canvas) and plays real runs:
// determinism, nine regions, gear gating, the changing pass, death and victory, and the
// four screenshot scenes. Run: node tests/simulate.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_SHIFT, EVENT_WIN, EVENT_OVER } from '../game/src/world.js';
import { generateMap, regionNumber } from '../game/src/regions.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from '../game/src/render.js';
import { stageShot } from '../game/src/shots.js';
import { MAP_W, MAP_H, T, GEAR_ORDER } from '../game/src/config.js';

globalThis.window = {
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 720,
  addEventListener() {},
};

function fakeCanvas() {
  const ctx = new Proxy({}, {
    get(_t, k) {
      if (k === 'measureText') return () => ({ width: 0 });
      return () => {};
    },
    set() { return true; },
  });
  return { width: 0, height: 0, getContext: () => ctx, addEventListener() {} };
}

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function newWorld(seed) {
  return createWorld(createRandom(seed), seed);
}

// --- 1. Determinism: the same seed builds the same mountain twice. ---
for (const seed of [1, 7, 42, 12345]) {
  const a = newWorld(seed).serialize();
  const b = newWorld(seed).serialize();
  check(`determinism seed ${seed}`, a === b);
}

// --- 2. Nine regions, all reachable with full gear; quest and clue placed. ---
for (const seed of [1, 7, 42]) {
  const world = newWorld(seed);
  const s = world.state;
  const regions = new Set();
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      if (s.tiles[y][x] !== T.WALL) regions.add(regionNumber(x, y));
    }
  }
  check(`seed ${seed}: all 9 regions have floor`, regions.size === 9, `found ${regions.size}`);
  const fullGear = new Set(GEAR_ORDER);
  const reach = (tx, ty) => world.findPath(s.trailhead.x, s.trailhead.y, tx, ty) !== null;
  // findPath uses the player's current gear; walk the chain instead (see test 3).
  void reach;
  void fullGear;
  check(`seed ${seed}: quest is ${s.quest.id} in region ${s.questRegion}`, [7, 9].includes(s.questRegion));
}

// --- 3. Gear chain: each piece is reachable with only the gear before it. ---
for (const seed of [1, 7, 42, 99]) {
  const world = newWorld(seed);
  const s = world.state;
  const gear = new Set();
  let ok = true;
  let detail = '';
  // Walk the chain: clue (no gear) -> lantern -> rope -> cloak -> pick -> quest target.
  const goals = [
    ['clue-stone', s.clueAt],
    ...GEAR_ORDER.map((id) => [id, s.groundGear[id]]),
    ['quest target', s.questAt],
  ];
  let from = { x: s.trailhead.x, y: s.trailhead.y };
  for (const [label, spot] of goals) {
    const path = world.findPath(from.x, from.y, spot.x, spot.y);
    if (!path) { ok = false; detail = `no path to ${label}`; break; }
    from = { x: spot.x, y: spot.y };
    if (label !== 'clue-stone' && label !== 'quest target') gear.add(label);
    // Simulate carrying the gear found so far for the next leg: findPath reads the
    // player's gear, so grant it on the world state.
    if (label !== 'clue-stone' && label !== 'quest target') s.player.gear.add(label);
  }
  check(`seed ${seed}: gear chain reachable in order`, ok, detail);
}

// --- 4. Gating: mist needs a lantern, the bridge needs a rope, rubble needs a pick. ---
{
  const world = newWorld(7);
  const s = world.state;
  const mistTile = [...s.mist][0].split(',').map(Number);
  check('mist blocks without lantern', world.walkable(mistTile[0], mistTile[1]) === false);
  s.player.gear.add('lantern');
  check('mist opens with lantern', world.walkable(mistTile[0], mistTile[1]) === true);
  const bridgeTile = [...s.bridge][0].split(',').map(Number);
  check('bridge blocks without rope', world.walkable(bridgeTile[0], bridgeTile[1]) === false);
  s.player.gear.add('rope');
  check('bridge opens with rope', world.walkable(bridgeTile[0], bridgeTile[1]) === true);
  // Rubble: find a rubble tile with a floor tile beside it, stand there, and clear it.
  let rubble = null;
  let stand = null;
  outer: for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      if (s.tiles[y][x] !== T.RUBBLE) continue;
      const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => world.walkable(x + dx, y + dy));
      if (spots.length > 0) {
        rubble = { x, y };
        stand = spots[0];
        break outer;
      }
    }
  }
  check('a rubble seal exists', rubble !== null);
  if (rubble) {
    check('rubble blocks without pick', world.walkable(rubble.x, rubble.y) === false);
    s.player.gear.add('pick');
    s.player.x = rubble.x + stand[0];
    s.player.y = rubble.y + stand[1];
    world.act({ type: 'move', dx: -stand[0], dy: -stand[1] });
    check('pick clears rubble', s.tiles[rubble.y][rubble.x] === T.FLOOR);
  }
}

// --- 5. Cold: region 6 bites without a cloak. ---
{
  const world = newWorld(7);
  const s = world.state;
  const room = s.rooms[5];
  s.player.x = room.x + 1;
  s.player.y = room.y + 1;
  s.player.region = 6;
  const hp = s.player.hp;
  world.act({ type: 'wait' });
  check('frost costs 1 HP without cloak', s.player.hp === hp - 1, `hp ${hp} -> ${s.player.hp}`);
  s.player.hp = hp;
  s.player.gear.add('cloak');
  world.act({ type: 'wait' });
  check('frost is harmless with cloak', s.player.hp === hp);
}

// --- 6. Full autopilot runs: play whole games on several seeds. ---
for (const seed of [1, 7, 42, 99, 123]) {
  const world = newWorld(seed);
  const shot = stageShot('end', world);
  const s = world.state;
  check(
    `seed ${seed}: autopilot ends ${s.phase}`,
    s.phase === 'won' || s.phase === 'dead',
    `screen=${shot.screen} turns=${s.turn} kills=${s.kills} hp=${s.player.hp} quest=${s.quest.id} done=${s.questDone} visited=${s.visited.size}/9 changed=${s.changed.size}`,
  );
}

// --- 6b. Sweep: the autopilot wins some seeds and never stalls on any. ---
{
  let wins = 0;
  let stalls = 0;
  const winSeeds = [];
  for (let seed = 1; seed <= 20; seed += 1) {
    const world = newWorld(seed);
    stageShot('end', world);
    const s = world.state;
    if (s.phase === 'won') { wins += 1; winSeeds.push(seed); }
    if (s.phase === 'play') stalls += 1;
  }
  check('sweep seeds 1-20: autopilot wins at least 2', wins >= 2, `wins=${wins} (${winSeeds.join(',')})`);
  check('sweep seeds 1-20: autopilot never stalls', stalls === 0, `stalls=${stalls}`);
}

// --- 7. The changing pass: a re-entered region shifts. ---
{
  let found = null;
  for (let seed = 1; seed <= 15; seed += 1) {
    const world = newWorld(seed);
    stageShot('return', world);
    if (world.state.questDone) { found = world.state; break; }
  }
  check('return scene: some seed finishes the quest', found !== null);
  if (found) {
    check('return scene: pass changed on the way back', found.changed.size > 0, `changed=${found.changed.size} turns=${found.turn} phase=${found.phase}`);
    check('return scene: shift is in the log', found.log.some((e) => e.text.includes('mountain shifts')));
  }
}

// --- 8. Encounter scene stops mid-fight with a choice. ---
{
  const world = newWorld(7);
  const shot = stageShot('encounter', world);
  const s = world.state;
  const p = s.player;
  const adjacent = s.enemies.filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
  check(
    'encounter scene: adjacent to foes',
    shot.screen === SCREEN_PLAY && adjacent.length >= 1,
    `adjacent=${adjacent.length} turns=${s.turn} phase=${s.phase}`,
  );
}

// --- 9. Death ends the run with an outcome. ---
{
  const world = newWorld(7);
  const s = world.state;
  // Put two wolves next to a 1-HP player and let them answer: waiting heals, so one
  // wolf alone would not finish the job.
  s.player.hp = 1;
  const foes = s.enemies.filter((e) => e.kind === 'wolf').slice(0, 2);
  foes[0].x = s.player.x + 1;
  foes[0].y = s.player.y;
  foes[1].x = s.player.x;
  foes[1].y = s.player.y + 1;
  world.act({ type: 'wait' });
  check('death ends the run', s.phase === 'dead' && s.outcome.length > 0, s.outcome.slice(0, 80));
}

// --- 10. Renderer paints every screen without throwing (stub canvas). ---
{
  const renderer = createRenderer(fakeCanvas());
  const world = newWorld(7);
  try {
    renderer.draw(world.state, SCREEN_TITLE);
    renderer.draw(world.state, SCREEN_PLAY);
    stageShot('end', world);
    renderer.draw(world.state, SCREEN_OVER);
    check('renderer paints title/play/over', true);
  } catch (err) {
    check('renderer paints title/play/over', false, String(err));
  }
}

// --- 11. generateMap is pure: same seed, same tiles, no browser. ---
{
  const a = generateMap(createRandom(5), 'relic');
  const b = generateMap(createRandom(5), 'relic');
  check('generateMap deterministic', JSON.stringify(a.tiles) === JSON.stringify(b.tiles));
}

console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
