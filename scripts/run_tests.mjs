// run_tests.mjs — Node.js entry point for js/tests.js
// Usage:  node run_tests.mjs
import { runPlotTests } from "../js/tests/harness/run-plot-tests.mjs";
import { runExportTests } from "../js/tests/harness/run-export-tests.mjs";
import { runCrosscheck } from "../js/tests/harness/run-crosscheck.mjs";
import { runPublished } from "../js/tests/harness/run-published.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";

// The page tests each need their own process. They run while the tests below do, a few at a time, the slowest first.
const uiQueue = ["run-ui-settings.mjs 2", "run-ui-settings.mjs 1", "run-ui-sweep.mjs 1 3", "run-ui-sweep.mjs 2 3", "run-ui-sweep.mjs 3 3", "run-ui-settings.mjs 3", "run-ui-sequences.mjs 2",
  "run-ui-reports.mjs", "run-ui-datasets.mjs", "run-ui-sequences.mjs 1", "run-ui-roundtrips.mjs", "run-ui-numbers.mjs", "run-ui-tests.mjs", "run-ui-plots.mjs"].map(line => {
  const [name, ...args] = line.split(" ");
  let done;
  const result = new Promise(r => { done = r; });
  const start = () => new Promise(next => execFile(process.execPath, [fileURLToPath(new URL(`../js/tests/harness/${name}`, import.meta.url)), ...args],
    { timeout: 180000, maxBuffer: 1e8 }, (error, stdout, stderr) => { done({ status: error ? 1 : 0, output: stdout + stderr }); next(); }));
  return { start, result };
});
const uiTests = uiQueue.map(t => t.result);
for (let i = 0; i < Math.min(6, Math.max(2, availableParallelism() - 1)); i++) (async () => { while (uiQueue.length) await uiQueue.shift().start(); })();

let failed = false;
const origLog = console.log.bind(console);
console.log = (...args) => {
  const msg = args.join(" ");
  origLog(...args);
  if (msg.includes("FAIL") && !msg.includes("PASSED") && !msg.includes("FAILED →")) {
    // Check if it's an actual failure line (contains "→ FAIL" or "❌")
    if (msg.includes("→ FAIL") || msg.includes("❌")) failed = true;
  }
};

// Load tests.js only now: about half of its sections are module-level code that runs on import,
// and their failures are only noticed after console.log is replaced above.
const { runTests } = await import("../js/tests/tests.js");
runTests();

// ===== WORKER SYNC CHECKS =====
// Verify that constants and PRNG code in worker files match their upstream
// source modules.  Workers are intentionally self-contained (no ES imports),
// so this catches silent drift when upstream logic changes.
{
  origLog("\n===== WORKER SYNC CHECKS =====\n");
  let syncPass = true;
  const onFail = () => { syncPass = false; failed = true; };
  const chk = (label, ok) => {
    origLog(`  ${label}: ${ok ? "PASS" : "FAIL"}`);
    if (!ok) onFail();
  };

  const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
  const goshJs     = read("../js/stats/gosh.js");
  const goshWorker = read("../js/workers/gosh.worker.js");
  const permJs     = read("../js/stats/perm.js");
  const permWorker = read("../js/workers/perm.worker.js");

  // Extract the numeric value of a named constant from source text.
  // Handles both `50_000` and `50000` forms.
  const extractConst = (src, name) => {
    const m = src.match(new RegExp(`${name}\\s*=\\s*([\\d_]+)`));
    return m ? Number(m[1].replace(/_/g, "")) : null;
  };

  // GOSH constants must match between gosh.js and gosh.worker.js
  for (const name of ["GOSH_MAX_ENUM_K", "GOSH_MAX_K", "GOSH_DEFAULT_MAX_SUBSETS"]) {
    const a = extractConst(goshJs, name);
    const b = extractConst(goshWorker, name);
    chk(`gosh.worker ${name} (${b}) matches gosh.js (${a})`, a !== null && b !== null && a === b);
  }

  // Mulberry32 PRNG magic constant must appear in all four files
  const magic = "0x6D2B79F5";
  chk("mulberry32 magic in gosh.js",      goshJs.includes(magic));
  chk("mulberry32 magic in gosh.worker",  goshWorker.includes(magic));
  chk("mulberry32 magic in perm.js",      permJs.includes(magic));
  chk("mulberry32 magic in perm.worker",  permWorker.includes(magic));

  // perm.js delegates tol/maxIter to tau2Core_* (tau2.js); worker still owns them explicitly
  chk("perm.js imports tau2Core_REML from tau2.js",  permJs.includes("tau2Core_REML"));
  chk("perm.worker.js TOL = 1e-10 present",          permWorker.includes("TOL = 1e-10"));
  chk("perm.worker.js MAX_ITER = 100 present",        permWorker.includes("MAX_ITER = 100"));

  // estimateTau2 must dispatch the same method names in the same order in both perm files
  const methods = ["REML", "EBLUP", "ML", "PM", "EB", "DLIT", "PMM", "GENQM", "HS", "HSk", "SJ", "SQGENQ", "HE"];
  const methodOrder = (src) => {
    const start = src.indexOf("function estimateTau2");
    const section = src.slice(start, src.indexOf("\n}", start));
    return methods.filter(m => section.includes(`'${m}'`));
  };
  const pmOrder = methodOrder(permJs);
  const pwOrder = methodOrder(permWorker);
  chk(
    `estimateTau2 dispatch order matches (${pmOrder.join(",")})`,
    pmOrder.length === methods.length && pmOrder.every((m, i) => m === pwOrder[i])
  );

  origLog(syncPass ? "\n✅ ALL WORKER SYNC CHECKS PASSED" : "\n❌ SOME WORKER SYNC CHECKS FAILED");
}

// ===== AUDIT: MATCH-APP COMMENTS =====
// Phase 6 guard: every "match app/JS" comment in generate.R must have an AUDITED: tag.
// comparisons/*.R are exempt (they are cross-validation scripts by design).
{
  origLog("\n===== AUDIT: MATCH-APP COMMENTS =====\n");

  const ROOT       = fileURLToPath(new URL("..", import.meta.url));
  const WINDOW     = 4;
  const HEADER     = 15;
  const MATCH_PAT  = /match(?:ing)?\s+(?:the\s+)?(?:app|JS)\b|app'?s\s+(?:value|formula|convention|output)/i;
  const AUDITED_P  = /AUDITED:/i;
  const EXEMPT_P   = /AUDIT_EXEMPT:/i;

  function auditFile(filepath) {
    let src;
    try { src = readFileSync(filepath, "utf8"); } catch { return []; }
    const lines  = src.split("\n");
    if (lines.slice(0, Math.min(HEADER, lines.length)).some(l => EXEMPT_P.test(l))) return [];
    const viols = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!MATCH_PAT.test(line) || !/^\s*#/.test(line)) continue;
      const win = lines.slice(i, Math.min(i + WINDOW + 1, lines.length));
      if (!win.some(l => AUDITED_P.test(l)))
        viols.push({ file: relative(ROOT, filepath).replace(/\\/g, "/"), line: i + 1, text: line.trim().slice(0, 100) });
    }
    return viols;
  }

  const targets = [ join(ROOT, "scripts", "generate.R") ];
  try { for (const f of readdirSync(join(ROOT, "comparisons", "scripts")))
    if (f.endsWith(".R")) targets.push(join(ROOT, "comparisons", "scripts", f)); } catch {}

  const viols = targets.flatMap(auditFile);
  if (viols.length === 0) {
    origLog("  ✅ All match-app comments have AUDITED: tags");
  } else {
    origLog(`  ❌ ${viols.length} unaudited match-app comment(s):`);
    for (const v of viols) origLog(`    ${v.file}:${v.line}  ${v.text}`);
    failed = true;
  }
}

// ===== EXPORT WIRING CHECKS =====
// Verify that every section*/doc* function is called within the body array of
// buildReport (report.js) and buildDocx (docx.js).
// Catches: a section call silently removed from either body array.
{
  origLog("\n===== EXPORT WIRING CHECKS =====\n");

  const ROOT = fileURLToPath(new URL("..", import.meta.url));
  let wiringPass = true;
  const onFail = (msg) => { origLog(`  ❌ ${msg}`); wiringPass = false; failed = true; };

  const reportSrc = readFileSync(join(ROOT, "js", "io", "report.js"), "utf8");
  const docxSrc   = readFileSync(join(ROOT, "js", "io", "docx.js"),   "utf8");

  // Slice: report.js  — "const body = [" … "].join"
  const rStart = reportSrc.indexOf("const body = [");
  const rEnd   = reportSrc.indexOf("].join", rStart);
  const reportBody = rStart >= 0 && rEnd >= 0 ? reportSrc.slice(rStart, rEnd) : "";

  // Slice: docx.js (buildDocx, not buildMVDocx) — first "const bodyChunks = [" … "zip.file"
  const dStart = docxSrc.indexOf("const bodyChunks = [");
  const dEnd   = docxSrc.indexOf("zip.file", dStart);
  const docxBody = dStart >= 0 && dEnd >= 0 ? docxSrc.slice(dStart, dEnd) : "";

  if (!reportBody) onFail("Could not locate 'const body = [' slice in report.js");
  if (!docxBody)   onFail("Could not locate 'const bodyChunks = [' slice in docx.js");

  const REPORT_SECTIONS = [
    "sectionSummary", "sectionStudyTable", "sectionBayes",
    "sectionRve", "sectionThreeLevel", "sectionPubBias", "sectionSensitivity",
    "sectionSubgroup", "sectionInfluence", "sectionPCurve", "sectionPUniform",
    "sectionSelectionModel", "sectionGosh", "sectionLocationScale",
    "sectionRegression", "sectionPermutation", "sectionReferences",
  ];
  const DOCX_SECTIONS = [
    "docSummary", "docStudyTable", "docBayes",
    "docRve", "docThreeLevel", "docPubBias", "docSensitivity",
    "docSubgroup", "docInfluence", "docPCurve", "docPUniform",
    "docSelectionModel", "docLocationScale", "docRegression",
    "docPermutation", "docReferences",
  ];

  for (const name of REPORT_SECTIONS) {
    if (!reportBody.includes(name + "("))
      onFail(`report.js body array missing call: ${name}()`);
  }
  for (const name of DOCX_SECTIONS) {
    if (!docxBody.includes(name + "("))
      onFail(`docx.js bodyChunks array missing call: ${name}()`);
  }

  if (wiringPass) origLog("  ✅ All section*/doc* functions wired in body arrays");
}

// ===== EXPORT INTEGRATION TESTS =====
// Calls buildReport() in jsdom and asserts every text-section heading appears.
// Catches: section dropped/renamed in the body array; buildReport() throwing.
{
  origLog("\n===== EXPORT INTEGRATION TESTS =====\n");
  const { fail: exportFail } = await runExportTests();
  if (exportFail > 0) failed = true;
}

// ===== PLOT SMOKE TESTS =====
{
  origLog("\n===== PLOT SMOKE TESTS =====\n");
  const { fail: plotFail } = runPlotTests();
  if (plotFail > 0) failed = true;
}

// ===== METAFOR CROSS-CHECK =====
// Random and published data, all reference values from metafor (scripts/crosscheck.R).
{
  origLog("\n===== METAFOR CROSS-CHECK =====\n");
  const { fail: crossFail } = runCrosscheck();
  if (crossFail > 0) failed = true;
}

// ===== PUBLISHED META-ANALYSES =====
// The app must give the numbers printed in the papers (js/tests/published.js).
{
  origLog("\n===== PUBLISHED META-ANALYSES =====\n");
  const { fail: publishedFail } = runPublished();
  if (publishedFail > 0) failed = true;
}

// ===== USER INTERFACE TESTS =====
// A separate process: it needs its own page, with the real index.html.
{
  origLog("\n===== USER INTERFACE TESTS =====\n");
  for (const { status, output } of await Promise.all(uiTests)) {
    origLog(output);
    if (status !== 0) failed = true;
  }
}

process.exit(failed ? 1 : 0);
