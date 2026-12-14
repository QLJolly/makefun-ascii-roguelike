// Every tuning number, name and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the screen.

/** The map is 72 columns by 30 rows, cut into nine regions of 24 by 10. */
export const MAP_W = 72;
export const MAP_H = 30;
export const REGION_W = 24;
export const REGION_H = 10;
export const REGIONS_WIDE = 3;

export const REGION_NAMES = [
  'Pinewood Trail', 'Stone Steps', 'Mist Hollow',
  'Old Quarry', 'Chasm Crossing', 'Frost Shelf',
  'Sunken Chapel', 'The Long Ascent', 'The Summit',
];

export const REGION_BLURBS = [
  'Pines and a worn trail. The mountain waits.',
  'Cairns mark the way up. A lantern glints here.',
  'Thick mist. Without light, the mist turns you back.',
  'Broken carts and cut stone. Rope hangs in the shed.',
  'A broken bridge spans the dark. Rope is the only way.',
  'Wind cuts like a knife. Without a cloak, the cold bites.',
  'A drowned bell in a ruined chapel. Something stirs.',
  'Steep scree under an open sky. The summit is close.',
  'The top of the world. The quest ends here.',
];

/** Tile glyphs. */
export const T = {
  WALL: '#',
  FLOOR: '.',
  GRASS: ',',
  TREE: 'T',
  SCREE: '^',
  WATER: '~',
  MIST: 'm',
  VOID: ' ',
  BRIDGE: '=',
  RUBBLE: '%',
};

export const GEAR = {
  lantern: { id: 'lantern', glyph: 'L', name: 'Lantern', desc: 'Its light parts the mist of region 3.' },
  rope: { id: 'rope', glyph: 'R', name: 'Rope', desc: 'Lets you cross the broken bridge of region 5.' },
  cloak: { id: 'cloak', glyph: 'C', name: 'Warm Cloak', desc: 'Keeps the frost of region 6 from biting.' },
  pick: { id: 'pick', glyph: 'P', name: 'Pick', desc: 'Clears the rubble that seals the summit.' },
};

/** The gear chain, in the order the clue tells the player to find it. */
export const GEAR_ORDER = ['lantern', 'rope', 'cloak', 'pick'];

/** Where each piece of gear is hidden (region number, 1-9). */
export const GEAR_REGION = { lantern: 2, rope: 4, cloak: 5, pick: 7 };

export const QUEST_GLYPH = { relic: '*', curse: 'O', beast: 'B' };

export const PLAYER = { hp: 30, stamina: 10, attack: 4, exhaustedAttack: 2 };

/** Enemies: hp, damage, and how they move. */
export const ENEMY = {
  wolf: { glyph: 'w', name: 'wolf', hp: 6, dmg: 2, sight: 5, pack: true },
  crow: { glyph: 'c', name: 'crow', hp: 3, dmg: 1, sight: 6, speed: 2, hitAndRun: true },
  bandit: { glyph: 'b', name: 'bandit', hp: 8, dmg: 3, sight: 5, ranged: 3, rangedDmg: 2, rangedEvery: 3 },
  wraith: { glyph: 'W', name: 'mist wraith', hp: 5, dmg: 3, sight: 6, ghost: true },
  warden: { glyph: 'S', name: 'Stone Warden', hp: 12, dmg: 4, sight: 6, guard: true },
  beast: { glyph: 'B', name: 'Stonehorn Beast', hp: 20, dmg: 5, sight: 9, charge: true },
};

/** Which ordinary foes wander each region (region number -> [kind, count]). */
export const REGION_FOES = {
  1: [['wolf', 2], ['crow', 1]],
  2: [['wolf', 2], ['crow', 1]],
  3: [['wraith', 2], ['crow', 1]],
  4: [['bandit', 1], ['wolf', 1]],
  5: [['bandit', 1], ['crow', 1]],
  6: [['wolf', 2], ['crow', 1]],
  7: [['wraith', 1], ['bandit', 1]],
  8: [['wolf', 2], ['bandit', 1]],
  9: [['crow', 1]],
};

/** Consumables the player can carry and use with keys 1-4. */
export const ITEM = {
  torch: { glyph: 't', name: 'Torch', key: '1', desc: 'Wolves within 3 tiles flee for 3 turns.' },
  ration: { glyph: 'r', name: 'Ration', key: '2', desc: 'Eat: heal 8 HP. Costs the turn.' },
  smoke: { glyph: 's', name: 'Smoke Bomb', key: '3', desc: 'Nearby foes lose your scent for 2 turns.' },
  stone: { glyph: 'o', name: 'Throwing Stone', key: '4', desc: 'Throw at the nearest foe in a straight line, up to 4 tiles, 3 damage.' },
};

export const START_ITEMS = { torch: 2, ration: 2, smoke: 1, stone: 3 };

/** How many extra foes the mountain sends when a region changes behind the player. */
export const SHIFT_FOES = 1;

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#161a22',
  panelEdge: '#2c3444',
  text: '#e8e4d8',
  muted: '#9a94a0',
  dim: '#5d6470',
  accent: '#f2c94c',
  title: '#f2c94c',
  hp: '#e5534b',
  stamina: '#4fc3f7',
  player: '#ffd75e',
  wall: '#4a4238',
  floor: '#8a8378',
  grass: '#6f8f5a',
  tree: '#4e7a45',
  scree: '#9a8a6a',
  water: '#4a90b8',
  mist: '#8a8fa8',
  bridge: '#c08a4a',
  rubble: '#7a6a55',
  gear: '#7ee0c2',
  relic: '#ffd75e',
  bell: '#d8b25a',
  clue: '#c9a0ff',
  wolf: '#c9a86a',
  crow: '#8a8fa8',
  bandit: '#e5534b',
  wraith: '#a0c8e8',
  warden: '#d8d0c0',
  beast: '#e5534b',
  logGood: '#7ee0a2',
  logBad: '#ff7a6a',
  logInfo: '#9a94a0',
};

export const FONT = '"IBM Plex Mono", "Cascadia Mono", Menlo, Consolas, monospace';

/** Map cell size in the 1280x720 logical playfield. */
export const CELL_W = 12;
export const CELL_H = 20;
export const MAP_X = 8;
export const MAP_Y = 36;
export const PANEL_X = 888;
export const PANEL_W = 384;
export const TOP_H = 28;
