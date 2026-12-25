// =============================================================================
// build-offline.mjs — generate every offline-branch artifact from main's sources
// =============================================================================
// The offline branch is a pure derivative of main: same tree, plus three
// generated artifacts. Nothing here is hand-maintained, so syncing offline with
// main never needs a merge (and never hits a merge conflict in index.html).
//
// Outputs, written into the repo root (or into the folder given with --out):
//   bundle.js     IIFE bundle of js/ui/ui.js (no module loader needed)
//   lib/*.min.js  third-party libs, downloaded from the CDN URLs in index.html
//   index.html    patched in place — see the four transforms below
//
// Usage:
//   node build-offline.mjs            build (overwrites the three artifacts)
//   node build-offline.mjs --out DIR  build into DIR, with a copy of css/: the
//                                     whole offline app. The repo is only read.
//                                     scripts/browser_checks.mjs uses this.
//   node build-offline.mjs --check    verify only; writes nothing, exits 1 if
//                                     index.html no longer matches the patterns
//                                     or bundle.js cannot be built, for example
//                                     because a module (js/tests/tests.js and its
//                                     fixtures are in the bundle too) imports
//                                     something that a browser does not have.
//                                     The test suite runs this.
//
// Run this on the offline branch, or in CI on an offline checkout.
// `.github/workflows/offline-sync.yml` does exactly that on every push to main.
// Running it on main leaves untracked build output behind; .gitignore covers it.
//
// Why a build script and not the esbuild CLI: ui.js lazy-loads report.js,
// docx.js, help.js, guide.js and onboarding.js through a runtime cache-buster —
//   const _cb = `?cb=${Date.now()}`;
//   import(`./onboarding.js${_cb}`)
// — a non-static path that esbuild cannot analyze, so it leaves a live import()
// that throws in an IIFE bundle. The onLoad plugin below rewrites the _cb
// declaration to "" before bundling, making every path static. esbuild's
// --define flag cannot do this: it does not replace locally-scoped consts.
//
// Web workers: gosh.worker.js and perm.worker.js resolve their URLs through
// import.meta.url, which an IIFE bundle has no equivalent for. Both already
// fall back to synchronous computation in a try/catch, so GOSH and permutation
// tests still produce identical results — just on the main thread. Expected.
// =============================================================================

import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CHECK_ONLY = process.argv.includes('--check');

const outArg = process.argv.indexOf('--out');
if (outArg >= 0 && !process.argv[outArg + 1]) {
  console.error('build-offline: --out needs a folder');
  process.exit(1);
}
const OUT = outArg >= 0 ? resolve(process.argv[outArg + 1]) : ROOT;

const INDEX = join(ROOT, 'index.html');
const LIB_DIR = join(OUT, 'lib');

// ── index.html transforms ────────────────────────────────────────────────────
// Each transform reports how many times it fired. A count of 0 where one is
// required means main's index.html changed shape and this script is now stale —
// that is a hard error, not a silent no-op, so the offline branch can never be
// published half-patched.

const FONT_LINK   = /^[^\n]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^\n]*\n/gm;
// Note: none of these consume the trailing newline of a replaced tag — the repo
// is `text=auto`, so the working tree is CRLF on Windows and LF in CI, and
// eating "\n" while leaving "\r" behind would inject a blank line on Windows.
const CDN_SCRIPT  = /<script\s+src="(https:\/\/cdnjs\.cloudflare\.com\/[^"]*\/([^"/]+\.js))"[^>]*><\/script>/g;
const MODULEPRELOAD = /^[^\n]*<link\s+rel="modulepreload"[^>]*>[^\n]*\n/gm;
const MODULE_ENTRY = /<script\s+type="module"\s+src="js\/ui\/ui\.js"><\/script>/;

function patchIndexHtml(src) {
  const libs = [];
  let html = src;

  // 1. Drop the Google Fonts <link>s. Inter falls back to the system sans and
  //    the FOSMA wordmark to Georgia; nothing functional depends on them.
  const fonts = (html.match(FONT_LINK) || []).length;
  html = html.replace(FONT_LINK, '');

  // 2. Rewrite every cdnjs <script> to a local lib/ path, recording the URL so
  //    the download step below stays in sync with whatever main currently
  //    pins — a version bump in index.html needs no change here.
  html = html.replace(CDN_SCRIPT, (_m, url, file) => {
    libs.push({ url, file });
    return `<script src="lib/${file}"></script>`;
  });

  // 3. Drop every modulepreload hint — the bundle replaces the module graph.
  //    Count is deliberately unbounded: main adds these as files are added.
  const preloads = (html.match(MODULEPRELOAD) || []).length;
  html = html.replace(MODULEPRELOAD, '');

  // 4. Swap the ES module entry point for the bundle. This must replace, not
  //    append: leaving both tags in place double-initializes the app anywhere
  //    ES modules actually load (i.e. when served over http rather than file://).
  const hasEntry = MODULE_ENTRY.test(html);
  if (hasEntry) html = html.replace(MODULE_ENTRY, '<script src="bundle.js" defer></script>');

  return { html, libs, counts: { fonts, cdn: libs.length, preloads, entry: hasEntry ? 1 : 0 } };
}

function verify(counts, alreadyPatched) {
  const problems = [];
  if (alreadyPatched) return problems;
  if (counts.cdn === 0)
    problems.push('no cdnjs <script> tags found — check CDN_SCRIPT against index.html');
  if (counts.preloads === 0)
    problems.push('no <link rel="modulepreload"> tags found — check MODULEPRELOAD');
  if (counts.entry === 0)
    problems.push('module entry <script type="module" src="js/ui/ui.js"> not found — check MODULE_ENTRY');
  if (counts.fonts === 0)
    console.warn('  warning: no Google Fonts links found (harmless if main dropped them)');
  return problems;
}

// ── 1. index.html ────────────────────────────────────────────────────────────

const original = readFileSync(INDEX, 'utf8');
const alreadyPatched = original.includes('<script src="bundle.js"');
const { html, libs, counts } = patchIndexHtml(original);

const problems = verify(counts, alreadyPatched);
if (problems.length) {
  console.error('build-offline: index.html does not match the expected structure:');
  for (const p of problems) console.error(`  - ${p}`);
  console.error('Fix the patterns in build-offline.mjs, then re-run.');
  process.exit(1);
}

if (OUT !== ROOT && !CHECK_ONLY) {
  if (alreadyPatched) {       // lib/ would be missing: there are no URLs left to download it from
    console.error('build-offline: --out needs the index.html of main, not an already patched one');
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  cpSync(join(ROOT, 'css'), join(OUT, 'css'), { recursive: true });
}

if (alreadyPatched) {
  console.log('index.html already patched — leaving it alone');
} else if (CHECK_ONLY) {
  console.log(`--check: index.html patches all matched ` +
    `(fonts ${counts.fonts}, cdn ${counts.cdn}, modulepreload ${counts.preloads}, entry ${counts.entry})`);
} else {
  writeFileSync(join(OUT, 'index.html'), html);
  console.log(`index.html patched ` +
    `(removed ${counts.fonts} font links, ${counts.preloads} modulepreloads; ` +
    `localised ${counts.cdn} CDN scripts; swapped module entry for bundle.js)`);
}

// bundle.js, made in step 3 below
const makeBundle = write => build({
  entryPoints: [join(ROOT, 'js/ui/ui.js')],
  bundle: true,
  write,
  outfile: join(OUT, 'bundle.js'),
  format: 'iife',
  globalName: 'App',
  plugins: [{
    name: 'strip-cache-buster',
    setup(b) {
      b.onLoad({ filter: /[/\\]ui\.js$/ }, args => {
        const contents = readFileSync(args.path, 'utf8').replace(
          /const _cb\s*=\s*`[^`]*`\s*;/,
          'const _cb = "";'
        );
        return { contents, loader: 'js' };
      });
    }
  }]
});

if (CHECK_ONLY) {
  await makeBundle(false);      // throws, exit code 1, if it cannot be built
  console.log('--check: bundle.js can be built');
  console.log('--check: no files written');
  process.exit(0);
}

// ── 2. lib/ ──────────────────────────────────────────────────────────────────
// Downloaded from the URLs parsed out of index.html above, so the pinned
// versions can never drift from what the online version loads. On an
// already-patched index.html there is nothing to parse, so re-read the
// lib/ paths from the current tags and skip the download.

if (libs.length) {
  mkdirSync(LIB_DIR, { recursive: true });
  for (const { url, file } of libs) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download failed ${res.status} ${res.statusText}: ${url}`);
    const body = Buffer.from(await res.arrayBuffer());
    writeFileSync(join(LIB_DIR, file), body);
    console.log(`lib/${file} downloaded (${(body.length / 1024).toFixed(0)} KB)`);
  }
} else {
  console.log('lib/: no CDN scripts to fetch (index.html already localised)');
}

// ── 3. bundle.js ─────────────────────────────────────────────────────────────

await makeBundle(true);

console.log('bundle.js built successfully');
