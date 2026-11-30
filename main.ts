// Emberwild — a survival game entry for make.fun's best-survival-game bounty.
//
// What this program does: it copies this repository's game/ (the static browser game: index.html
// and the ES modules under game/src, with no library and no network request) and its screenshots/
// into the output directory, then writes dossier.json there — the summary of the entry the gate
// checks and the judge reads — using the vendored make.fun library. If the entry breaks the
// scorer's caps or rules, it prints every refusal on stderr and exits 1.
//
// How to run it (Node 22.18+, standard library only, nothing to install):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
// MAKEFUN_OUTPUT_DIR stands in for the grader's /output when it is unset.
//
// To play the game locally, serve game/ and open http://localhost:8080:
//   node serve.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** The output directory must never sit inside the tree it copies, or the copy would chase itself. */
function refuseRecursiveOutput(): boolean {
  const game = resolve(join(here, 'game')) + sep;
  if (resolve(out) + sep === game) return true;
  return resolve(out).startsWith(game);
}

if (refuseRecursiveOutput()) {
  console.error(`main.ts: MAKEFUN_OUTPUT_DIR (${out}) is inside game/; choose a directory beside the game, not within it`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
// The grader runs this program twice and compares the bytes, so start from clean trees: a file
// renamed or deleted in game/ must not survive in the output from an earlier build.
rmSync(join(out, 'game'), { recursive: true, force: true });
rmSync(join(out, 'screenshots'), { recursive: true, force: true });
copyTree(join(here, 'game'), join(out, 'game'));
copyTree(join(here, 'screenshots'), join(out, 'screenshots'));

/** Copies the tree at `src` to `dst`, recursively; a missing `src` leaves `dst` as an empty directory. */
function copyTree(src: string, dst: string): void {
  if (!existsSync(src)) {
    mkdirSync(dst, { recursive: true });
    return;
  }
  cpSync(src, dst, { recursive: true });
}

// Preflight the screenshots before spending a build on them: the gate wants 3 or 4 real images, each
// a whole PNG or JPEG of at most 256 KiB, and the first by name is the cover the judge sees largest.
const shotProblems = checkScreenshots(join(here, 'screenshots'));
if (shotProblems.length > 0) {
  console.error('main.ts: the screenshots are not what the gate takes:');
  for (const problem of shotProblems) console.error(`  ${problem}`);
  process.exit(1);
}

let refused = false;
try {
  const bytes = buildDossier(out, caps);
  // The grader runs this program twice and the two runs must write the same bytes: build the
  // dossier once more from the copied tree and compare it byte for byte, so a nondeterministic
  // entry is caught here rather than by a failed grade.
  const again = buildDossier(out, caps);
  if (Buffer.compare(bytes, again) !== 0) throw new Error('dossier.json is not byte-identical across two builds');
  writeFileSync(join(out, 'dossier.json'), bytes);
  printSummary(out, bytes.length);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  refused = true;
}

if (refused) process.exitCode = 1;

/** One line each for the trees that were handed in, so a local run shows what the gate will see. */
function printSummary(dir: string, dossierBytes: number): void {
  const game = countTree(join(dir, 'game'));
  const shots = imageFiles(join(dir, 'screenshots'));
  console.log(`game/        ${game.files} files, ${(game.bytes / 1024).toFixed(1)} KiB`);
  console.log(`screenshots/ ${shots.length} image${shots.length === 1 ? '' : 's'}${shots[0] ? `, cover ${shots[0].name}` : ''}`);
  for (const shot of shots) console.log(`  ${shot.name}  ${(shot.bytes / 1024).toFixed(1)} KiB`);
  console.log(`dossier.json ${(dossierBytes / 1024).toFixed(1)} KiB`);
}

/**
 * The gate's own screenshot rules, checked here so a local run refuses exactly what it would: three
 * or four images, each a whole PNG or JPEG, each within the size cap, each with a name the gate takes.
 * The first name in order is the cover; it is printed so the scene you meant to lead with is the one.
 */
function checkScreenshots(dir: string): string[] {
  const problems: string[] = [];
  const shots = imageFiles(dir);
  if (shots.length < 3) problems.push(`screenshots/ holds ${shots.length} images; the gate takes 3 or 4`);
  if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images; the gate takes 3 or 4`);
  const maxBytes = caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES;
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const shot of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(shot.name)) {
      problems.push(`screenshots/${shot.name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    if (shot.bytes > maxBytes) problems.push(`screenshots/${shot.name} is ${shot.bytes} bytes (max ${maxBytes})`);
    const head = Buffer.alloc(8);
    const fd = openSync(join(dir, shot.name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      problems.push(`screenshots/${shot.name} is not a whole PNG or JPEG`);
    }
  }
  if (problems.length === 0) console.log(`cover: screenshots/${shots[0]?.name}`);
  return problems;
}

/** Every regular file under `dir`, with the total bytes; a missing directory counts as empty. */
function countTree(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  if (!existsSync(dir)) return { files, bytes };
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = countTree(path);
      files += nested.files;
      bytes += nested.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(path).size;
    }
  }
  return { files, bytes };
}

/** The screenshots buildDossier reads: plain files whose names do not start with '.', in name order. */
function imageFiles(dir: string): { name: string; bytes: number }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => ({ name: entry.name, bytes: statSync(join(dir, entry.name)).size }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
