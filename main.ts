// Bridgewright — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ into the output directory
// and writes output/dossier.json with the kit's vendored library, exactly as the
// competition asks. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program is deterministic: the same repository always writes the same bytes.

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit documents them: the dossier text is capped,
// screenshots are at most 4 files of 256 KiB, and game/ stays within 993 entries
// and 48 MiB with no path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shotNames = existsSync(join(out, 'screenshots'))
    ? (await import('node:fs')).readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort()
    : [];
  console.log(`Bridgewright handed in: dossier.json ${statSync(join(out, 'dossier.json')).size} bytes, ${shotNames.length} screenshot(s) (${shotNames.join(', ')})`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
