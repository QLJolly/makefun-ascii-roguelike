// Seeded generation of the mountain: nine connected regions on one 72x30 map, each a
// carved room with its own terrain, joined to its neighbours by passes. The map is plain
// data (a grid of glyphs plus lists of rooms, corridors and features) so the world logic
// and the tests can use it without a browser.
import { MAP_W, MAP_H, REGION_W, REGION_H, REGIONS_WIDE, T, GEAR_REGION, GEAR, REGION_FOES, QUEST_GLYPH } from './config.js';
import { randInt } from './random.js';

export function regionIndex(x, y) {
  const col = Math.min(REGIONS_WIDE - 1, Math.floor(x / REGION_W));
  const row = Math.min(REGIONS_WIDE - 1, Math.floor(y / REGION_H));
  return row * REGIONS_WIDE + col; // 0-8
}

export function regionNumber(x, y) {
  return regionIndex(x, y) + 1; // 1-9
}

function regionOrigin(index) {
  const col = index % REGIONS_WIDE;
  const row = Math.floor(index / REGIONS_WIDE);
  return { x: col * REGION_W, y: row * REGION_H };
}

/**
 * Generate the mountain for a seed. Returns:
 *   tiles: array of MAP_H strings, MAP_W chars each
 *   rooms: one {x, y, w, h} per region
 *   corridors: [{x, y, a, b}] pass tiles joining regions a and b (0-8)
 *   trailhead: {x, y} where the adventurer starts (region 1)
 *   gearAt: {lantern|rope|cloak|pick: {x, y}}
 *   clueAt: {x, y} the carved clue-stone (region 2)
 *   questAt: {x, y} where the quest target sits (set by quest kind)
 *   foes: [{kind, x, y}] ordinary foes placed at generation
 *   items: [{kind, x, y}] consumables on the ground
 *   mist: Set of "x,y" mist tiles (region 3); bridge: Set of bridge tiles (region 5)
 */
export function generateMap(random, questKind) {
  const grid = [];
  for (let y = 0; y < MAP_H; y += 1) grid.push(new Array(MAP_W).fill(T.WALL));

  const rooms = [];
  for (let index = 0; index < 9; index += 1) {
    const o = regionOrigin(index);
    const insetX = 1 + randInt(random, 3);
    const insetY = 1 + randInt(random, 2);
    const room = {
      x: o.x + insetX,
      y: o.y + insetY,
      w: REGION_W - insetX - randInt(random, 3) - 1,
      h: REGION_H - insetY - randInt(random, 2) - 1,
    };
    room.w = Math.max(10, room.w);
    room.h = Math.max(5, room.h);
    rooms.push(room);
    for (let y = room.y; y < room.y + room.h; y += 1) {
      for (let x = room.x; x < room.x + room.w; x += 1) grid[y][x] = T.FLOOR;
    }
  }

  // Region terrain: grass and pines in the low regions, scree up high, water pools.
  for (let index = 0; index < 9; index += 1) {
    const room = rooms[index];
    for (let y = room.y; y < room.y + room.h; y += 1) {
      for (let x = room.x; x < room.x + room.w; x += 1) {
        const roll = random();
        if (index <= 1 && roll < 0.08) grid[y][x] = T.GRASS;
        else if (index <= 2 && roll < 0.16) grid[y][x] = T.TREE;
        else if (index >= 6 && roll < 0.12) grid[y][x] = T.SCREE;
        else if ((index === 1 || index === 4) && roll < 0.05) grid[y][x] = T.WATER;
      }
    }
  }

  // Region 3 (Mist Hollow): a drifting mist field across its room.
  const mist = new Set();
  {
    const room = rooms[2];
    for (let y = room.y; y < room.y + room.h; y += 1) {
      for (let x = room.x; x < room.x + room.w; x += 1) {
        if (grid[y][x] === T.FLOOR && random() < 0.35) {
          grid[y][x] = T.MIST;
          mist.add(`${x},${y}`);
        }
      }
    }
  }

  // Region 5 (Chasm Crossing): a void band across the room with one broken bridge.
  // bandY is the band's row; the bridge column is the only way across.
  const bridge = new Set();
  let bandY = -1;
  let bridgeX = -1;
  {
    const room = rooms[4];
    bandY = room.y + Math.floor(room.h / 2);
    for (let x = room.x; x < room.x + room.w; x += 1) {
      if (grid[bandY][x] !== T.WALL) grid[bandY][x] = T.VOID;
    }
    bridgeX = room.x + 2 + randInt(random, Math.max(1, room.w - 4));
    for (let y = bandY - 1; y <= bandY + 1; y += 1) {
      if (grid[y] && grid[y][bridgeX] !== T.WALL) {
        grid[y][bridgeX] = T.BRIDGE;
        bridge.add(`${bridgeX},${y}`);
      }
    }
    // The bridge is broken: its middle plank is missing until rope is carried.
    grid[bandY][bridgeX] = T.BRIDGE;
  }

  // Passes between neighbouring regions: carve a corridor through the shared border.
  // A corridor clears whatever it crosses (wall, tree, mist, rubble) to floor, except
  // the chasm void in region 5: a horizontal pass touching region 5 keeps its rows on
  // one side of the void band, so the broken bridge stays the only way across it.
  const corridors = [];
  function carveCorridor(x0, y0, x1, y1, a, b) {
    let x = x0;
    let y = y0;
    while (x !== x1 || y !== y1) {
      if (grid[y][x] !== T.VOID) grid[y][x] = T.FLOOR;
      corridors.push({ x, y, a, b });
      if (x !== x1) x += Math.sign(x1 - x);
      else if (y !== y1) y += Math.sign(y1 - y);
    }
    if (grid[y][x] !== T.VOID) grid[y][x] = T.FLOOR;
    corridors.push({ x, y, a, b });
  }
  // Rows for a horizontal pass between roomA and roomB. Where the pass touches region 5
  // (index 4), both rows must sit on the same side of the void band and off it, or the
  // pass's leg inside region 5 would have to cross the void.
  function pickPassRows(roomA, roomB, touchesChasm) {
    for (let tries = 0; tries < 100; tries += 1) {
      const yA = roomA.y + randInt(random, roomA.h);
      const yB = roomB.y + randInt(random, roomB.h);
      if (!touchesChasm) return [yA, yB];
      if (yA === bandY || yB === bandY) continue;
      if ((yA < bandY) !== (yB < bandY)) continue;
      return [yA, yB];
    }
    // Fallback: the top row of each room, which always sits above the band.
    return [roomA.y, roomB.y];
  }
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const index = row * 3 + col;
      const room = rooms[index];
      if (col < 2) {
        const right = rooms[index + 1];
        const [y, y2] = pickPassRows(room, right, index === 4 || index + 1 === 4);
        carveCorridor(room.x + room.w - 1, y, right.x, y2, index, index + 1);
      }
      if (row < 2) {
        const below = rooms[index + 3];
        const x = room.x + randInt(random, room.w);
        const x2 = below.x + randInt(random, below.w);
        carveCorridor(x, room.y + room.h - 1, x2, below.y, index, index + 3);
      }
    }
  }

  // The trailhead: the adventurer starts in region 1, at the room's near corner.
  const trailhead = { x: rooms[0].x + 1, y: rooms[0].y + rooms[0].h - 2 };
  grid[trailhead.y][trailhead.x] = T.FLOOR;

  // The clue-stone in region 2, the gear in its home region, the quest target at the end.
  // `margin` keeps a spot off the room's edge (the quest target must sit inside the
  // rubble ring that seals its chamber, never on it).
  function freeSpot(regionIdx, tries = 200, margin = 0) {
    const room = rooms[regionIdx];
    for (let i = 0; i < tries; i += 1) {
      const x = room.x + margin + randInt(random, Math.max(1, room.w - 2 * margin));
      const y = room.y + margin + randInt(random, Math.max(1, room.h - 2 * margin));
      const tile = grid[y][x];
      if (tile === T.FLOOR || tile === T.GRASS) return { x, y };
    }
    return { x: room.x + 1, y: room.y + 1 };
  }
  const clueAt = freeSpot(1);
  const gearAt = {};
  for (const [id, region] of Object.entries(GEAR_REGION)) gearAt[id] = freeSpot(region - 1);
  // On a curse seed the chapel (region 7) is the sealed chamber, so the pick must not
  // spawn inside it: hide it on the Frost Shelf (region 6) instead, or the quest could
  // never be reached.
  if (questKind === 'curse') gearAt.pick = freeSpot(5);

  // The quest target: the relic and the beast wait in the summit chamber (region 9),
  // the bell in the chapel (region 7). Rubble seals the chamber door.
  const questRegion = questKind === 'curse' ? 7 : 9;
  const questAt = freeSpot(questRegion - 1, 200, 1);
  sealChamber(grid, rooms[questRegion - 1], questAt);

  // Ordinary foes, seeded per region.
  const foes = [];
  const taken = new Set([`${trailhead.x},${trailhead.y}`, `${clueAt.x},${clueAt.y}`, `${questAt.x},${questAt.y}`]);
  for (const id of Object.keys(gearAt)) taken.add(`${gearAt[id].x},${gearAt[id].y}`);
  for (const [region, list] of Object.entries(REGION_FOES)) {
    for (const [kind, count] of list) {
      for (let i = 0; i < count; i += 1) {
        const spot = freeSpot(Number(region) - 1);
        if (taken.has(`${spot.x},${spot.y}`)) continue;
        taken.add(`${spot.x},${spot.y}`);
        foes.push({ kind, x: spot.x, y: spot.y });
      }
    }
  }
  // The warden guards the relic; the beast IS the quest target for its quest, standing
  // on the summit where the player must drive it off.
  if (questKind === 'relic') {
    const guard = freeSpot(8);
    foes.push({ kind: 'warden', x: guard.x, y: guard.y });
  }
  if (questKind === 'beast') {
    foes.push({ kind: 'beast', x: questAt.x, y: questAt.y });
  }

  // Consumables scattered on the ground: torches, rations, smoke, stones.
  const items = [];
  const itemKinds = ['torch', 'torch', 'ration', 'ration', 'smoke', 'stone', 'stone', 'stone'];
  for (const kind of itemKinds) {
    const region = 1 + randInt(random, 8);
    const spot = freeSpot(region - 1);
    if (taken.has(`${spot.x},${spot.y}`)) continue;
    taken.add(`${spot.x},${spot.y}`);
    items.push({ kind, x: spot.x, y: spot.y });
  }

  const tiles = grid.map((row) => row.join(''));
  return { tiles, rooms, corridors, trailhead, gearAt, clueAt, questAt, questRegion, foes, items, mist, bridge };
}

/**
 * Seal a chamber: rubble rings the whole room, so the quest target sits behind a
 * barrier only the pick can clear. Every floor tile on the room's edge becomes rubble;
 * the quest target itself sits inside the ring, never on it.
 */
function sealChamber(grid, room, questAt) {
  for (let x = room.x; x < room.x + room.w; x += 1) {
    for (const y of [room.y, room.y + room.h - 1]) {
      if (grid[y][x] === T.FLOOR && !(questAt.x === x && questAt.y === y)) grid[y][x] = T.RUBBLE;
    }
  }
  for (let y = room.y; y < room.y + room.h; y += 1) {
    for (const x of [room.x, room.x + room.w - 1]) {
      if (grid[y][x] === T.FLOOR && !(questAt.x === x && questAt.y === y)) grid[y][x] = T.RUBBLE;
    }
  }
  // The quest target itself never sits on rubble.
  if (grid[questAt.y][questAt.x] === T.RUBBLE) grid[questAt.y][questAt.x] = T.FLOOR;
}

export { GEAR, QUEST_GLYPH };
