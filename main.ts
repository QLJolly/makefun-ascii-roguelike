// When the Mountain Calls: the ASCII Roguelike — a make.fun game entry (Node 22, standard
// library only). The game is this directory's game/ folder, plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and no network
// request), and the program hands it in: it copies game/ and screenshots/ from beside this
// file to /output and writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/**
 * The entry's own gate check, run before anything is copied: game/index.html must be a
 * regular file, and screenshots/ must hold 3 or 4 PNG or JPEG images, each at most
 * 256 KiB. Exits the process with a message naming the missing piece.
 */
function validateEntry(here: string): void {
  const problems: string[] = [];
  const index = join(here, 'game', 'index.html');
  if (!existsSync(index) || !lstatSync(index).isFile()) {
    problems.push('game/index.html is missing or not a regular file');
  }
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    problems.push('screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.'))
      .sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    }
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!lstatSync(path).isFile()) {
        problems.push(`screenshots/${name} is not a regular file`);
        continue;
      }
      if (!/\.(png|jpg|jpeg)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG`);
      if (lstatSync(path).size > 262144) problems.push(`screenshots/${name} is over 256 KiB`);
    }
  }
  if (problems.length > 0) {
    console.error(`main.ts: entry is not ready to hand in (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
}

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Gate check: the entry is not handed in half-built. The game page must exist, and the
// screenshots must be 3 or 4 real renders of the game (the first by name is the cover),
// each a PNG or JPEG under the scorer's 256 KiB cap. A missing piece exits 1 here,
// with its name, instead of failing later in the grader with a bare dossier error.
validateEntry(here);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a path under
// game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
