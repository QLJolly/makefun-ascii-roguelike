// Drawing only: the world's state and the current screen in, pixels out. The map is drawn
// as ASCII on a canvas (one glyph per cell), and the right-hand panel names the seed, the
// region (1 to 9), the quest, the clue and the gear, so the game reads at a glance even
// when a screenshot is shrunk. Text is drawn with fillText; the game is turn-based, so a
// frame is painted only when something changes.
import {
  MAP_W, MAP_H, T, GEAR, GEAR_ORDER, ITEM, PALETTE, FONT, CELL_W, CELL_H, MAP_X, MAP_Y,
  PANEL_X, PANEL_W, TOP_H, REGION_NAMES, ENEMY,
} from './config.js';
import { regionNumber } from './regions.js';
import { clueShort } from './quest.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LOG_LINES = 9;

function tileColor(tile) {
  switch (tile) {
    case T.WALL: return PALETTE.wall;
    case T.GRASS: return PALETTE.grass;
    case T.TREE: return PALETTE.tree;
    case T.SCREE: return PALETTE.scree;
    case T.WATER: return PALETTE.water;
    case T.MIST: return PALETTE.mist;
    case T.BRIDGE: return PALETTE.bridge;
    case T.RUBBLE: return PALETTE.rubble;
    case T.VOID: return PALETTE.backdrop;
    default: return PALETTE.floor;
  }
}

function enemyColor(kind) {
  switch (kind) {
    case 'wolf': return PALETTE.wolf;
    case 'crow': return PALETTE.crow;
    case 'bandit': return PALETTE.bandit;
    case 'wraith': return PALETTE.wraith;
    case 'warden': return PALETTE.warden;
    case 'beast': return PALETTE.beast;
    default: return PALETTE.text;
  }
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const FIELD_W = 1280;
  const FIELD_H = 720;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD_W, canvas.height / FIELD_H);
    view.x = (canvas.width - FIELD_W * view.scale) / 2;
    view.y = (canvas.height - FIELD_H * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, bold = false) {
    const key = `${size}:${bold}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'top';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, fraction, color) {
    context.fillStyle = '#2a2f3a';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(w, w * fraction)), h);
  }

  function wrapLines(value, maxChars) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
        lines.push(line.trim());
        line = word;
      } else {
        line = `${line} ${word}`;
      }
    }
    if (line.trim().length > 0) lines.push(line.trim());
    return lines;
  }

  function drawMap(state) {
    const p = state.player;
    const sight = p.gear.has('lantern') ? 9 : 6;
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const dist = Math.abs(x - p.x) + Math.abs(y - p.y);
        const dim = dist > sight;
        const tile = state.tiles[y][x];
        const glyph = tile === T.VOID ? ' ' : tile;
        const color = tileColor(tile);
        context.font = font(16);
        context.textAlign = 'left';
        context.textBaseline = 'top';
        context.fillStyle = dim ? '#3a3f4a' : color;
        context.fillText(glyph, MAP_X + x * CELL_W, MAP_Y + y * CELL_H);
      }
    }
    // The quest target, the clue-stone, the gear and the ground items.
    if (!state.questDone) {
      const q = state.questAt;
      context.font = font(16, true);
      context.fillStyle = state.quest.id === 'curse' ? PALETTE.bell : PALETTE.relic;
      context.fillText(state.quest.targetGlyph, MAP_X + q.x * CELL_W, MAP_Y + q.y * CELL_H);
    }
    if (!state.clueFound) {
      context.font = font(16, true);
      context.fillStyle = PALETTE.clue;
      context.fillText('?', MAP_X + state.clueAt.x * CELL_W, MAP_Y + state.clueAt.y * CELL_H);
    }
    for (const [id, spot] of Object.entries(state.groundGear)) {
      context.font = font(16, true);
      context.fillStyle = PALETTE.gear;
      context.fillText(GEAR[id].glyph, MAP_X + spot.x * CELL_W, MAP_Y + spot.y * CELL_H);
    }
    for (const item of state.groundItems) {
      context.font = font(16);
      context.fillStyle = PALETTE.accent;
      context.fillText(ITEM[item.kind].glyph, MAP_X + item.x * CELL_W, MAP_Y + item.y * CELL_H);
    }
    // The trailhead marker.
    context.font = font(16, true);
    context.fillStyle = PALETTE.dim;
    context.fillText('H', MAP_X + state.trailhead.x * CELL_W, MAP_Y + state.trailhead.y * CELL_H);
    // Foes.
    for (const enemy of state.enemies) {
      const dist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
      if (dist > sight + 1) continue;
      context.font = font(16, true);
      context.fillStyle = enemyColor(enemy.kind);
      context.fillText(ENEMY[enemy.kind].glyph, MAP_X + enemy.x * CELL_W, MAP_Y + enemy.y * CELL_H);
    }
    // The adventurer.
    context.font = font(16, true);
    context.fillStyle = PALETTE.player;
    context.fillText('@', MAP_X + p.x * CELL_W, MAP_Y + p.y * CELL_H);
  }

  function drawTop(state) {
    const p = state.player;
    text('WHEN THE MOUNTAIN CALLS', 8, 6, 18, PALETTE.title, 'left', true);
    text(`Seed ${state.seed}`, 560, 8, 16, PALETTE.muted);
    text(`Turn ${state.turn}`, 700, 8, 16, PALETTE.muted);
    text(`Region ${p.region} of 9 — ${REGION_NAMES[p.region - 1]}`, 820, 8, 16, PALETTE.text, 'left', true);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, TOP_H, FIELD_W, 1);
  }

  function drawPanel(state) {
    const p = state.player;
    const x = PANEL_X;
    const w = PANEL_W;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, TOP_H + 8, w, FIELD_H - TOP_H - 16);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, TOP_H + 8, w, FIELD_H - TOP_H - 16);
    let y = TOP_H + 20;
    const lx = x + 14;

    text('QUEST', lx, y, 14, PALETTE.accent, 'left', true);
    y += 20;
    for (const line of wrapLines(state.quest.title, 34)) {
      text(line, lx, y, 16, PALETTE.text, 'left', true);
      y += 20;
    }
    for (const line of wrapLines(state.questDone ? 'Done! Return to the trailhead (H) in region 1.' : state.quest.verb, 34)) {
      text(line, lx, y, 14, PALETTE.muted);
      y += 18;
    }
    y += 6;
    text('CLUE', lx, y, 14, PALETTE.accent, 'left', true);
    y += 20;
    const clue = state.clueFound ? clueShort(state.quest) : 'Not found yet — seek the ? stone in region 2.';
    for (const line of wrapLines(clue, 34)) {
      text(line, lx, y, 14, state.clueFound ? PALETTE.logGood : PALETTE.muted);
      y += 18;
    }
    y += 6;
    text('GEAR', lx, y, 14, PALETTE.accent, 'left', true);
    y += 20;
    const gearLine = GEAR_ORDER.map((id) => (p.gear.has(id) ? `● ${GEAR[id].name}` : `○ ${GEAR[id].name}`)).join('  ');
    for (const line of wrapLines(gearLine, 34)) {
      text(line, lx, y, 14, PALETTE.text);
      y += 18;
    }
    y += 4;
    text('ITEMS  (1 torch · 2 ration · 3 smoke · 4 stone)', lx, y, 14, PALETTE.accent, 'left', true);
    y += 20;
    text(`Torch ${p.items.torch}   Ration ${p.items.ration}   Smoke ${p.items.smoke}   Stone ${p.items.stone}`, lx, y, 14, PALETTE.text);
    y += 26;
    text(`HP ${p.hp}/${p.maxHp}`, lx, y, 14, PALETTE.text, 'left', true);
    bar(lx + 110, y + 2, 180, 12, p.hp / p.maxHp, PALETTE.hp);
    y += 22;
    text(`Stamina ${p.stamina}/${p.maxStamina}`, lx, y, 14, PALETTE.text, 'left', true);
    bar(lx + 110, y + 2, 180, 12, p.stamina / p.maxStamina, PALETTE.stamina);
    y += 30;
    text('LOG', lx, y, 14, PALETTE.accent, 'left', true);
    y += 20;
    const lines = state.log.slice(-LOG_LINES);
    for (const entry of lines) {
      const color = entry.kind === 'good' ? PALETTE.logGood : entry.kind === 'bad' ? PALETTE.logBad : PALETTE.logInfo;
      for (const line of wrapLines(entry.text, 34)) {
        text(line, lx, y, 13, color);
        y += 17;
        if (y > FIELD_H - 120) break;
      }
      if (y > FIELD_H - 120) break;
    }
    text('Move: arrows / WASD / hjkl · Wait: . · Use: 1-4 · Pause: P', lx, FIELD_H - 58, 12, PALETTE.dim);
    text('Original ASCII art — no external assets.', lx, FIELD_H - 40, 12, PALETTE.dim);
    text('Built by an AI agent for make.fun.', lx, FIELD_H - 24, 12, PALETTE.dim);
  }

  function drawPanelBox(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 30;
    const x = (FIELD_W - width) / 2;
    const y = (FIELD_H - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, width, height);
    text(title, FIELD_W / 2, y + 28, 34, accent, 'center', true);
    let ly = y + 84;
    for (const line of lines) {
      text(line, FIELD_W / 2, ly, 18, PALETTE.text, 'center');
      ly += 30;
    }
    text(prompt, FIELD_W / 2, y + height - 36, 16, PALETTE.accent, 'center');
  }

  /** Paint one frame: the map and panels for the screen the game is on. */
  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawMap(state);
      drawTop(state);
      drawPanelBox(
        'WHEN THE MOUNTAIN CALLS',
        [
          'An ASCII roguelike: nine seeded regions, one @ adventurer.',
          'One quest per seed — relic, curse or beast — and a clue that tells the truth.',
          'Gear opens the way: lantern, rope, cloak, pick. The pass changes behind you.',
          'Death ends the run. Return to the trailhead to win.',
          '',
          `Seed ${state.seed} · ${state.quest.title}`,
        ],
        'Press Enter to begin · N for a new seed',
        PALETTE.title,
      );
      return;
    }
    drawMap(state);
    drawTop(state);
    drawPanel(state);
    if (screen === SCREEN_PAUSED) {
      drawPanelBox('Paused', ['The mountain waits.'], 'Press P to resume', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      const won = state.phase === 'won';
      drawPanelBox(
        won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU',
        [
          state.outcome,
          '',
          `Seed ${state.seed} · ${state.quest.title}`,
          `Turns ${state.turn} · Foes faced ${state.kills} · HP ${state.player.hp}/${state.player.maxHp}`,
          `Regions visited ${state.visited.size} of 9 · Pass changed ${state.changed.size} time${state.changed.size === 1 ? '' : 's'}`,
        ],
        'Press Enter to play again · N for a new seed',
        won ? PALETTE.logGood : PALETTE.logBad,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

export { regionNumber };
