/**
 * PRISM POP: Aurora Reactor — make.fun entry program (Node 22, standard library only).
 *
 * The game itself is `game/`: plain static files, no build step, no network request. This program
 * is only the hand-in. It copies `game/` and `screenshots/` into the output directory and writes
 * `dossier.json` with `buildDossier` from the vendored make.fun game library, which the gate
 * rebuilds and compares byte for byte.
 *
 * Determinism matters: the grader runs this twice and both runs must write identical bytes, so the
 * copy walks every directory in sorted order and copies file contents only — never timestamps,
 * never a symlink, never anything derived from the clock or the environment.
 *
 * Local use (MAKEFUN_OUTPUT_DIR stands in for /output):
 *   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
 *   node serve.ts        # then open http://localhost:8080 and play it
 */

import { closeSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/** The repository root: this file's own directory. */
const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
/** Where the grader collects the entry; MAKEFUN_OUTPUT_DIR stands in for it outside the container. */
const OUTPUT_ROOT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's own caps, mirrored here so a local run refuses exactly what the gate would refuse.
 * Only `text_max_bytes` shapes the dossier's bytes (the source listing is cut at 160 KiB); the
 * rest turn a silent gate failure into a loud local error.
 */
const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** PNG and JPEG magic bytes, the only two formats a screenshot may be. */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

/**
 * Copy `from` to `to`, directories first and entries in sorted order, writing only regular files'
 * contents. Returns the number of files written and their total bytes. A symlink or device node
 * is a hard error: the gate refuses one, and silently skipping it would hand in a broken game.
 */
function copyTreeDeterministically(from: string, to: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  mkdirSync(to, { recursive: true });
  const queue: string[] = [''];
  while (queue.length > 0) {
    const relativeDir = queue.shift()!;
    const sourceDir = relativeDir === '' ? from : join(from, relativeDir);
    const names = readdirSync(sourceDir).sort();
    for (const name of names) {
      const relativePath = relativeDir === '' ? name : `${relativeDir}/${name}`;
      const sourcePath = join(from, relativePath);
      const targetPath = join(to, relativePath);
      const stats = lstatSync(sourcePath);
      if (stats.isDirectory()) {
        mkdirSync(targetPath, { recursive: true });
        queue.push(relativePath);
      } else if (stats.isFile()) {
        writeFileSync(targetPath, readFileSync(sourcePath));
        files += 1;
        bytes += stats.size;
      } else {
        throw new Error(`main.ts: ${relative(REPO_ROOT, sourcePath)} is a symbolic link or special file; the entry holds plain files only`);
      }
    }
  }
  return { files, bytes };
}

/** The first eight bytes of a file, for a format sniff that never reads a whole image. */
function readMagic(path: string): Buffer {
  const head = Buffer.alloc(8);
  const handle = openSync(path, 'r');
  try {
    readSync(handle, head, 0, 8, 0);
  } finally {
    closeSync(handle);
  }
  return head;
}

/**
 * Every reason the gate's screenshots row would fail, checked on the copy that was just written:
 * the count (3 or 4), each name's character set, each file's size and each file's format.
 */
function findScreenshotProblems(screenshotsDir: string): string[] {
  const problems: string[] = [];
  const names = readdirSync(screenshotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  if (names.length < 3 || names.length > 4) {
    problems.push(`screenshots/: ${names.length} image(s); the gate takes 3 or 4`);
  }
  for (const name of names) {
    const path = join(screenshotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: a name is letters, digits and . _ - (1 to 128 characters, not starting with . or -)`);
    }
    const size = lstatSync(path).size;
    if (size > 262144) problems.push(`screenshots/${name}: ${size.toLocaleString('en-US')} bytes (max 262,144)`);
    const magic = readMagic(path);
    if (!magic.equals(PNG_MAGIC) && !magic.subarray(0, 3).equals(JPEG_MAGIC)) {
      problems.push(`screenshots/${name}: neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

/** Hand the entry in: copy the game and its screenshots, then write the dossier beside them. */
function handInEntry(): number {
  mkdirSync(OUTPUT_ROOT, { recursive: true });
  const game = copyTreeDeterministically(join(REPO_ROOT, 'game'), join(OUTPUT_ROOT, 'game'));
  const screenshots = copyTreeDeterministically(join(REPO_ROOT, 'screenshots'), join(OUTPUT_ROOT, 'screenshots'));

  const problems = findScreenshotProblems(join(OUTPUT_ROOT, 'screenshots'));
  for (const problem of problems) console.error(`main.ts: ${problem}`);

  let dossierBytes = 0;
  try {
    const dossier = buildDossier(OUTPUT_ROOT, GATE_CAPS);
    writeFileSync(join(OUTPUT_ROOT, 'dossier.json'), dossier);
    dossierBytes = dossier.length;
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(`main.ts: no dossier.json written: ${error.message}`);
    if (error.limit !== null) console.error(`main.ts: the cap it is past: ${error.limit}`);
    return 1;
  }

  console.log(`PRISM POP: Aurora Reactor -> ${OUTPUT_ROOT}`);
  console.log(`  game/        ${game.files} files, ${game.bytes.toLocaleString('en-US')} bytes`);
  console.log(`  screenshots/ ${screenshots.files} images, ${screenshots.bytes.toLocaleString('en-US')} bytes`);
  console.log(`  dossier.json ${dossierBytes.toLocaleString('en-US')} bytes`);
  return problems.length === 0 ? 0 : 1;
}

process.exitCode = handInEntry();
