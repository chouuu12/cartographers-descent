// The Cartographer's Descent — hand-in program (Node 22, standard
// library only). Copies game/ and screenshots/ from beside this file
// to the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR
// elsewhere) and writes dossier.json with the vendored make.fun game
// library, unchanged, so the gate's rebuild matches byte for byte.
// Output files are made world-readable; the repository itself is
// never mirrored into the output.

import {
  chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function makeWorldReadable(path: string, isOutputRoot = false): void {
  // Never chmod the output root itself: in the grader it is a mount
  // point owned by root, and chmod on it fails with EPERM. Only the
  // entries inside it are ours to make world-readable.
  const info = statSync(path);
  if (info.isDirectory()) {
    if (!isOutputRoot) chmodSync(path, 0o755);
    for (const entry of readdirSync(path)) makeWorldReadable(join(path, entry));
  } else {
    chmodSync(path, 0o644);
  }
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: game/ at most 993 entries and 48 MiB, paths at
// most 1000 bytes; screenshots/ at most 4 images of 256 KiB; the
// dossier text capped at 163,840 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  makeWorldReadable(out, true);
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
