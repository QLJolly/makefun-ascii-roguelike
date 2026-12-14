// The game's rules and state, with no drawing and no browser in it: the adventurer, the
// foes, the gear, the quest, the pass that changes behind the player, and death and victory.
// act() takes one player action, the foes answer, and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound. Nothing here
// uses Math.random or the clock: the same seed always plays the same mountain.
import {
  MAP_W, MAP_H, T, GEAR, GEAR_ORDER, GEAR_REGION, PLAYER, ENEMY, ITEM, START_ITEMS,
  REGION_FOES, SHIFT_FOES, REGION_NAMES,
} from './config.js';
import { generateMap, regionNumber } from './regions.js';
import { pickQuest, clueText, clueShort } from './quest.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_QUEST = 8;
export const EVENT_SHIFT = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;

function key(x, y) {
  return `${x},${y}`;
}

export function createWorld(random, seed) {
  let state;

  function build() {
    const quest = pickQuest(random);
    const map = generateMap(random, quest.id);
    const tiles = map.tiles.map((row) => row.split(''));
    const player = {
      x: map.trailhead.x,
      y: map.trailhead.y,
      hp: PLAYER.hp,
      maxHp: PLAYER.hp,
      stamina: PLAYER.stamina,
      maxStamina: PLAYER.stamina,
      gear: new Set(),
      items: { ...START_ITEMS },
      facing: { dx: 0, dy: 1 },
      region: 1,
    };
    const enemies = map.foes.map((f, i) => ({
      id: i,
      kind: f.kind,
      x: f.x,
      y: f.y,
      hp: ENEMY[f.kind].hp,
      maxHp: ENEMY[f.kind].hp,
      flee: 0,
      confused: 0,
      rangedCooldown: 0,
    }));
    let nextId = enemies.length;
    const groundGear = {};
    for (const [id, spot] of Object.entries(map.gearAt)) groundGear[id] = { ...spot };
    const groundItems = map.items.map((it) => ({ ...it }));
    state = {
      seed,
      quest,
      tiles,
      rooms: map.rooms,
      corridors: map.corridors,
      trailhead: map.trailhead,
      questAt: map.questAt,
      questRegion: map.questRegion,
      mist: map.mist,
      bridge: map.bridge,
      player,
      enemies,
      groundGear,
      groundItems,
      clueAt: map.clueAt,
      clueFound: false,
      questDone: false,
      stirred: false,
      visited: new Set([1]),
      changed: new Set(),
      turn: 0,
      kills: 0,
      phase: 'play',
      outcome: '',
      log: [],
      nextEnemyId: nextId,
    };
    log(`Seed ${seed}. ${quest.title}.`, 'info');
    log('Find the carved clue-stone in region 2.', 'info');
  }

  function log(text, kind = 'info') {
    state.log.push({ text, kind });
    if (state.log.length > 40) state.log.shift();
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return T.WALL;
    return state.tiles[y][x];
  }

  function setTile(x, y, glyph) {
    state.tiles[y][x] = glyph;
  }

  function enemyAt(x, y) {
    return state.enemies.find((e) => e.x === x && e.y === y) ?? null;
  }

  function gearAt(x, y) {
    for (const [id, spot] of Object.entries(state.groundGear)) {
      if (spot.x === x && spot.y === y) return id;
    }
    return null;
  }

  function itemAt(x, y) {
    return state.groundItems.find((it) => it.x === x && it.y === y) ?? null;
  }

  function hasGear(id) {
    return state.player.gear.has(id);
  }

  /** Can the player step onto this tile with the gear they carry? */
  function walkable(x, y, gear = state.player.gear) {
    const tile = tileAt(x, y);
    if (tile === T.WALL || tile === T.TREE || tile === T.VOID || tile === T.RUBBLE) return false;
    if (tile === T.MIST && !gear.has('lantern')) return false;
    if (tile === T.BRIDGE && !gear.has('rope')) return false;
    return true;
  }

  function moveCost(x, y) {
    const tile = tileAt(x, y);
    if (tile === T.WATER) return 2;
    if (tile === T.SCREE) return 1;
    return 0;
  }

  /** Cheapest path from (sx, sy) to (tx, ty) over walkable tiles, cheapest first:
   *  a step next to a live foe costs extra, so the path skirts packs instead of walking
   *  through them. Rubble counts as passable once the pick is carried. `gear` overrides
   *  the gear the path is planned with (the pass-change check plans with full gear). */
  function findPath(sx, sy, tx, ty, gear = state.player.gear) {
    if (!walkable(tx, ty, gear) && !(tx === sx && ty === sy)) return null;
    const cost = new Map();
    const prev = new Map();
    const start = key(sx, sy);
    cost.set(start, 0);
    prev.set(start, null);
    const open = [[sx, sy]];
    const danger = (x, y) => (state.enemies.some((e) => Math.abs(e.x - x) + Math.abs(e.y - y) === 1) ? 2 : 0);
    // The frost shelf costs health without a cloak: price its tiles so the path goes
    // around it until the cloak is found, instead of freezing on the way through.
    const cold = (x, y) => (regionNumber(x, y) === 6 && !gear.has('cloak') ? 2 : 0);
    while (open.length > 0) {
      let best = 0;
      for (let i = 1; i < open.length; i += 1) {
        if (cost.get(key(open[i][0], open[i][1])) < cost.get(key(open[best][0], open[best][1]))) best = i;
      }
      const [x, y] = open.splice(best, 1)[0];
      if (x === tx && y === ty) {
        const path = [];
        let at = key(x, y);
        while (prev.get(at) !== null) {
          const [px, py] = at.split(',').map(Number);
          path.unshift({ x: px, y: py });
          at = prev.get(at);
        }
        return path;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = key(nx, ny);
        // Rubble counts as passable once the pick is carried: the path leads through it
        // and the player clears it by bumping.
        if (!walkable(nx, ny, gear) && !(gear.has('pick') && tileAt(nx, ny) === T.RUBBLE)) continue;
        const nextCost = cost.get(key(x, y)) + 1 + danger(nx, ny) + cold(nx, ny);
        if (cost.has(k) && cost.get(k) <= nextCost) continue;
        cost.set(k, nextCost);
        prev.set(k, key(x, y));
        open.push([nx, ny]);
      }
    }
    return null;
  }

  function payStamina(cost) {
    const p = state.player;
    if (cost <= 0) return;
    if (p.stamina >= cost) p.stamina -= cost;
    else {
      p.stamina = 0;
      p.hp -= 1;
      log('You push on, exhausted. (-1 HP)', 'bad');
    }
  }

  function damagePlayer(amount, source) {
    const p = state.player;
    p.hp -= amount;
    log(`${source} hits you for ${amount}.`, 'bad');
    if (p.hp <= 0) {
      p.hp = 0;
      state.phase = 'dead';
      state.outcome = `Slain in region ${p.region} (${REGION_NAMES[p.region - 1]}) by ${source} after ${state.turn} turns. The mountain keeps its secrets.`;
      log(state.outcome, 'bad');
      return EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function damageEnemy(enemy, amount, source) {
    enemy.hp -= amount;
    if (enemy.hp > 0) return 0;
    state.enemies = state.enemies.filter((e) => e !== enemy);
    state.kills += 1;
    log(`You ${source} the ${ENEMY[enemy.kind].name}.`, 'good');
    // A fallen foe sometimes drops a ration or a stone.
    if (random() < 0.3) {
      const kind = random() < 0.5 ? 'ration' : 'stone';
      state.groundItems.push({ kind, x: enemy.x, y: enemy.y });
      log(`It drops a ${ITEM[kind].name.toLowerCase()}.`, 'good');
    }
    return EVENT_KILL;
  }

  function pickupHere() {
    const p = state.player;
    let events = 0;
    const gearId = gearAt(p.x, p.y);
    if (gearId) {
      p.gear.add(gearId);
      delete state.groundGear[gearId];
      log(`You take the ${GEAR[gearId].name}. ${GEAR[gearId].desc}`, 'good');
      events |= EVENT_PICKUP;
    }
    const item = itemAt(p.x, p.y);
    if (item) {
      state.player.items[item.kind] = (state.player.items[item.kind] ?? 0) + 1;
      state.groundItems = state.groundItems.filter((it) => it !== item);
      log(`You pick up a ${ITEM[item.kind].name.toLowerCase()}.`, 'good');
      events |= EVENT_PICKUP;
    }
    if (!state.clueFound && p.x === state.clueAt.x && p.y === state.clueAt.y) {
      state.clueFound = true;
      log(`Clue: ${clueText(state.quest)}`, 'good');
      events |= EVENT_PICKUP;
    }
    return events;
  }

  function checkQuest() {
    const p = state.player;
    if (state.questDone) return 0;
    const q = state.quest;
    if (q.id === 'relic' && p.x === state.questAt.x && p.y === state.questAt.y) {
      state.questDone = true;
      log(q.doneLine, 'good');
      log('Now return to the trailhead in region 1.', 'good');
      return EVENT_QUEST;
    }
    if (q.id === 'beast') {
      const beast = state.enemies.find((e) => e.kind === 'beast');
      if (beast && beast.hp <= 8) {
        state.enemies = state.enemies.filter((e) => e !== beast);
        state.questDone = true;
        log(q.doneLine, 'good');
        log('Now return to the trailhead in region 1.', 'good');
        return EVENT_QUEST;
      }
    }
    return 0;
  }

  function stirMountain() {
    if (state.stirred) return;
    state.stirred = true;
    log('The mountain stirs. Something has noticed you.', 'bad');
    // Fresh foes wander into about half the regions — the way back is harder,
    // but not a wall of them.
    for (let region = 1; region <= 9; region += 1) {
      if (random() < 0.5) spawnFoes(region, 1);
    }
  }

  function spawnFoes(region, count) {
    const kinds = REGION_FOES[region] ?? [['wolf', 1]];
    for (let i = 0; i < count; i += 1) {
      const kind = kinds[Math.floor(random() * kinds.length)][0];
      for (let tries = 0; tries < 40; tries += 1) {
        const room = state.rooms[region - 1];
        const x = room.x + Math.floor(random() * room.w);
        const y = room.y + Math.floor(random() * room.h);
        if (!walkable(x, y)) continue;
        if (enemyAt(x, y) || (state.player.x === x && state.player.y === y)) continue;
        state.enemies.push({
          id: state.nextEnemyId++,
          kind,
          x,
          y,
          hp: ENEMY[kind].hp,
          maxHp: ENEMY[kind].hp,
          flee: 0,
          confused: 0,
          rangedCooldown: 0,
        });
        break;
      }
    }
  }

  /** True when the player can still reach everything they need: home and the clue and
   *  the gear they lack with the gear they carry, and the quest with full gear (the
   *  pick opens its rubble ring, so the quest is planned as if the pick were carried). */
  function roadStillOpen() {
    const p = state.player;
    const fullGear = new Set(GEAR_ORDER);
    const goals = [{ x: state.trailhead.x, y: state.trailhead.y, gear: state.player.gear }];
    if (!state.clueFound) goals.push({ x: state.clueAt.x, y: state.clueAt.y, gear: state.player.gear });
    for (const spot of Object.values(state.groundGear)) {
      goals.push({ x: spot.x, y: spot.y, gear: state.player.gear });
    }
    goals.push({ x: state.questAt.x, y: state.questAt.y, gear: fullGear });
    return goals.every((g) => findPath(p.x, p.y, g.x, g.y, g.gear) !== null);
  }

  /**
   * The pass changes behind the player: when a region is entered again after being left,
   * a rockfall seals one of its passes, a new side passage opens, and fresh foes wander
   * in. A rockfall is refused when it would cut the player's road to anything they still
   * need — the clue, the gear they lack, the quest, or home — so the mountain can never
   * trap the adventurer behind rubble they cannot clear.
   */
  function shiftRegion(region) {
    state.changed.add(region);
    // Rockfall: seal a pass tile of this region with rubble, unless it would strand the player.
    const passes = state.corridors.filter((c) => c.a === region - 1 || c.b === region - 1);
    if (passes.length > 0) {
      const spot = passes[Math.floor(random() * passes.length)];
      if (tileAt(spot.x, spot.y) === T.FLOOR) {
        setTile(spot.x, spot.y, T.RUBBLE);
        const stranded = !roadStillOpen();
        if (stranded) {
          setTile(spot.x, spot.y, T.FLOOR);
          log('The mountain groans, but this pass holds.', 'info');
        } else {
          log(`Rockfall! A pass in ${REGION_NAMES[region - 1]} is choked with rubble.`, 'bad');
        }
      }
    }
    // A new side passage: carve a wall tile that joins two floors inside the region.
    const room = state.rooms[region - 1];
    for (let tries = 0; tries < 60; tries += 1) {
      const x = room.x + Math.floor(random() * room.w);
      const y = room.y + Math.floor(random() * room.h);
      if (tileAt(x, y) !== T.WALL) continue;
      const horizontal = tileAt(x - 1, y) !== T.WALL && tileAt(x + 1, y) !== T.WALL;
      const vertical = tileAt(x, y - 1) !== T.WALL && tileAt(x, y + 1) !== T.WALL;
      if (horizontal || vertical) {
        setTile(x, y, T.FLOOR);
        log(`A new side passage has opened in ${REGION_NAMES[region - 1]}.`, 'info');
        break;
      }
    }
    spawnFoes(region, SHIFT_FOES);
    log('The mountain shifts behind you — the pass has changed.', 'bad');
  }

  function enterRegion(region) {
    const p = state.player;
    p.region = region;
    if (!state.visited.has(region)) {
      state.visited.add(region);
      log(`Region ${region} of 9: ${REGION_NAMES[region - 1]}.`, 'info');
      return 0;
    }
    if (!state.changed.has(region)) {
      shiftRegion(region);
      return EVENT_SHIFT;
    }
    return 0;
  }

  function coldBite() {
    const p = state.player;
    if (p.region === 6 && !hasGear('cloak')) {
      p.hp -= 1;
      log('The frost bites. (-1 HP) Find a warm cloak.', 'bad');
      if (p.hp <= 0) {
        p.hp = 0;
        state.phase = 'dead';
        state.outcome = `Frozen on the Frost Shelf after ${state.turn} turns. The mountain keeps its secrets.`;
        log(state.outcome, 'bad');
        return EVENT_OVER;
      }
    }
    return 0;
  }

  function stepToward(enemy, tx, ty, ghost) {
    const options = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let best = null;
    let bestDist = Math.abs(enemy.x - tx) + Math.abs(enemy.y - ty);
    for (const [dx, dy] of options) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (nx === state.player.x && ny === state.player.y) continue;
      if (enemyAt(nx, ny)) continue;
      const tile = tileAt(nx, ny);
      if (tile === T.WALL || tile === T.VOID || tile === T.RUBBLE) continue;
      if (tile === T.TREE && !ghost) continue;
      if (tile === T.MIST && !ghost) continue;
      if (tile === T.BRIDGE) continue;
      const dist = Math.abs(nx - tx) + Math.abs(ny - ty);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x: nx, y: ny };
      }
    }
    if (best) {
      enemy.x = best.x;
      enemy.y = best.y;
    }
  }

  function stepAway(enemy) {
    const p = state.player;
    const options = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let best = null;
    let bestDist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
    for (const [dx, dy] of options) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (enemyAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
      const tile = tileAt(nx, ny);
      if (tile === T.WALL || tile === T.TREE || tile === T.VOID || tile === T.RUBBLE || tile === T.MIST || tile === T.BRIDGE) continue;
      const dist = Math.abs(nx - p.x) + Math.abs(ny - p.y);
      if (dist > bestDist) {
        bestDist = dist;
        best = { x: nx, y: ny };
      }
    }
    if (best) {
      enemy.x = best.x;
      enemy.y = best.y;
    }
  }

  function lineClear(x0, y0, x1, y1) {
    if (x0 !== x1 && y0 !== y1) return false;
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    let x = x0 + dx;
    let y = y0 + dy;
    while (x !== x1 || y !== y1) {
      const tile = tileAt(x, y);
      if (tile === T.WALL || tile === T.TREE || tile === T.RUBBLE) return false;
      x += dx;
      y += dy;
    }
    return true;
  }

  /** A wolf pack hunts together: +1 damage while two or more wolves stand next to you. */
  function packBonus() {
    const pack = state.enemies.filter((e) => e.kind === 'wolf' && Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y) === 1).length;
    return pack >= 2 ? 1 : 0;
  }

  function enemiesAct() {
    const p = state.player;
    let events = 0;
    for (const enemy of [...state.enemies]) {
      if (state.phase !== 'play') break;
      if (enemy.flee > 0) {
        enemy.flee -= 1;
        stepAway(enemy);
        continue;
      }
      if (enemy.confused > 0) {
        enemy.confused -= 1;
        const options = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dy] = options[Math.floor(random() * options.length)];
        const nx = enemy.x + dx;
        const ny = enemy.y + dy;
        if (walkable(nx, ny) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
          enemy.x = nx;
          enemy.y = ny;
        }
        continue;
      }
      const def = ENEMY[enemy.kind];
      const dist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
      const adjacent = dist === 1;
      if (enemy.rangedCooldown > 0) enemy.rangedCooldown -= 1;
      if (adjacent) {
        let dmg = def.dmg;
        if (def.pack) dmg += packBonus();
        events |= damagePlayer(dmg, `The ${def.name}`);
        if (def.hitAndRun) stepAway(enemy);
        continue;
      }
      if (def.ranged && enemy.rangedCooldown === 0 && dist >= 2 && dist <= def.ranged && lineClear(enemy.x, enemy.y, p.x, p.y)) {
        enemy.rangedCooldown = def.rangedEvery;
        events |= damagePlayer(def.rangedDmg, `The ${def.name}'s thrown knife`);
        continue;
      }
      if (dist > def.sight) continue;
      if (def.guard && dist > 6) {
        // The warden stays near what it guards.
        stepToward(enemy, state.questAt.x, state.questAt.y, false);
        continue;
      }
      const steps = def.charge && (enemy.x === p.x || enemy.y === p.y) ? 2 : def.speed ?? 1;
      for (let s = 0; s < steps; s += 1) {
        if (Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y) === 1) break;
        stepToward(enemy, p.x, p.y, def.ghost === true);
      }
      if (Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y) === 1) {
        let dmg = def.dmg;
        if (def.pack) dmg += packBonus();
        events |= damagePlayer(dmg, `The ${def.name}`);
      }
    }
    return events;
  }

  function useItem(kind) {
    const p = state.player;
    if ((p.items[kind] ?? 0) <= 0) {
      log(`You have no ${ITEM[kind].name.toLowerCase()}.`, 'info');
      return 0;
    }
    if (kind === 'torch') {
      p.items.torch -= 1;
      let scared = 0;
      for (const e of state.enemies) {
        if (e.kind === 'wolf' && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 3) {
          e.flee = 3;
          scared += 1;
        }
      }
      log(scared > 0 ? `You raise the torch. ${scared} ${scared === 1 ? 'wolf' : 'wolves'} fall back, snarling.` : 'You raise the torch. No wolf is close enough to scare.', 'info');
      return 0;
    }
    if (kind === 'ration') {
      p.items.ration -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 8);
      log('You eat a ration. (+8 HP)', 'good');
      return 0;
    }
    if (kind === 'smoke') {
      p.items.smoke -= 1;
      let lost = 0;
      for (const e of state.enemies) {
        if (Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 4) {
          e.confused = 2;
          lost += 1;
        }
      }
      log(lost > 0 ? `Smoke blooms. ${lost} ${lost === 1 ? 'foe loses' : 'foes lose'} your scent.` : 'Smoke blooms, but no foe is near.', 'info');
      return 0;
    }
    if (kind === 'stone') {
      // The stone flies at the nearest foe in a straight line, up to 4 tiles away.
      let best = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let x = p.x;
        let y = p.y;
        for (let i = 0; i < 4; i += 1) {
          x += dx;
          y += dy;
          const tile = tileAt(x, y);
          if (tile === T.WALL || tile === T.TREE || tile === T.RUBBLE) break;
          const enemy = enemyAt(x, y);
          if (enemy) {
            if (!best || i < best.dist) best = { enemy, dist: i };
            break;
          }
        }
      }
      if (!best) {
        log('No foe in a straight line to hit.', 'info');
        return 0;
      }
      p.items.stone -= 1;
      log(`You throw a stone at the ${ENEMY[best.enemy.kind].name}.`, 'info');
      return damageEnemy(best.enemy, 3, 'strike down');
    }
    return 0;
  }

  function movePlayer(dx, dy) {
    const p = state.player;
    p.facing = { dx, dy };
    const nx = p.x + dx;
    const ny = p.y + dy;
    const enemy = enemyAt(nx, ny);
    if (enemy) {
      // Bump attack.
      let dmg = PLAYER.attack;
      if (p.stamina >= 2) p.stamina -= 2;
      else {
        dmg = PLAYER.exhaustedAttack;
        log('Exhausted, your blow is weak.', 'bad');
      }
      log(`You strike the ${ENEMY[enemy.kind].name} for ${dmg}.`, 'info');
      return damageEnemy(enemy, dmg, 'strike down');
    }
    const tile = tileAt(nx, ny);
    if (tile === T.WALL || tile === T.TREE || tile === T.VOID) {
      log(tile === T.VOID ? 'A dark chasm. No crossing here.' : 'Blocked.', 'info');
      return 0;
    }
    if (tile === T.MIST && !hasGear('lantern')) {
      log('The mist is too thick to enter. A lantern would part it.', 'bad');
      return 0;
    }
    if (tile === T.BRIDGE && !hasGear('rope')) {
      log('The bridge is broken — a wide gap. A rope would let you cross.', 'bad');
      return 0;
    }
    if (tile === T.RUBBLE) {
      if (hasGear('pick')) {
        setTile(nx, ny, T.FLOOR);
        log('You clear the rubble with your pick.', 'good');
        return 0;
      }
      log('Rubble blocks the way. A pick would clear it.', 'bad');
      return 0;
    }
    // The bell: bumping it rings it.
    if (state.quest.id === 'curse' && !state.questDone && nx === state.questAt.x && ny === state.questAt.y) {
      state.questDone = true;
      log(state.quest.doneLine, 'good');
      log('Now return to the trailhead in region 1.', 'good');
      return EVENT_QUEST;
    }
    p.x = nx;
    p.y = ny;
    payStamina(moveCost(nx, ny));
    let events = pickupHere();
    events |= checkQuest();
    const region = regionNumber(nx, ny);
    if (region !== p.region) events |= enterRegion(region);
    return events;
  }

  /**
   * One keyboard turn. `action` is {type:'move',dx,dy}, {type:'wait'} or {type:'use',item}.
   * Returns bit flags of what happened.
   */
  function act(action) {
    if (state.phase !== 'play') return 0;
    let events = 0;
    if (action.type === 'move') events |= movePlayer(action.dx, action.dy);
    else if (action.type === 'wait') {
      const p = state.player;
      p.stamina = Math.min(p.maxStamina, p.stamina + 4);
      p.hp = Math.min(p.maxHp, p.hp + 2);
      log('You catch your breath. (+4 stamina, +2 HP)', 'info');
    } else if (action.type === 'use') events |= useItem(action.item);
    else return 0;
    // The quest can complete off any action: a bump attack that drives the beast to
    // its knees must make it flee, not just wound it — so the check runs here, after
    // the action, and not only after a move.
    events |= checkQuest();
    if (state.phase !== 'play') return events;
    // The quest done stirs the mountain before the foes answer.
    if (state.questDone && !state.stirred) stirMountain();
    state.turn += 1;
    events |= enemiesAct();
    if (state.phase !== 'play') return events;
    events |= coldBite();
    if (state.phase !== 'play') return events;
    // Victory: back at the trailhead with the quest done.
    if (state.questDone && state.player.x === state.trailhead.x && state.player.y === state.trailhead.y) {
      state.phase = 'won';
      state.outcome = `${state.quest.title} — done in ${state.turn} turns, ${state.kills} foes faced, ${state.player.hp} HP left. The mountain lets you go.`;
      log(state.outcome, 'good');
      events |= EVENT_WIN;
    }
    return events;
  }

  /** The autopilot's current objective: clue, then gear in order, then the quest, then home. */
  function nextGoal() {
    const p = state.player;
    if (!state.clueFound) return { x: state.clueAt.x, y: state.clueAt.y, label: 'the clue-stone' };
    for (const id of GEAR_ORDER) {
      if (!hasGear(id)) {
        const spot = state.groundGear[id];
        if (spot) return { x: spot.x, y: spot.y, label: `the ${GEAR[id].name}` };
      }
    }
    if (!state.questDone) {
      if (state.quest.id === 'beast') {
        const beast = state.enemies.find((e) => e.kind === 'beast');
        if (beast) return { x: beast.x, y: beast.y, label: 'the Stonehorn Beast' };
      }
      return { x: state.questAt.x, y: state.questAt.y, label: state.quest.targetName };
    }
    return { x: state.trailhead.x, y: state.trailhead.y, label: 'the trailhead' };
  }

  function reset() {
    const rng = createRandom(seed);
    random = rng;
    build();
  }

  build();

  return {
    // A getter: reset() rebuilds the state object, and callers must always see the live one.
    get state() {
      return state;
    },
    reset,
    act,
    findPath,
    walkable,
    tileAt,
    enemyAt,
    nextGoal,
    clueShort: () => clueShort(state.quest),
    serialize() {
      return JSON.stringify({
        seed: state.seed,
        quest: state.quest.id,
        tiles: state.tiles.map((row) => row.join('')),
        player: { x: state.player.x, y: state.player.y },
        enemies: state.enemies.map((e) => [e.kind, e.x, e.y, e.hp]),
        gear: Object.entries(state.groundGear),
        clue: state.clueAt,
        questAt: state.questAt,
        items: state.groundItems,
      });
    },
  };
}
