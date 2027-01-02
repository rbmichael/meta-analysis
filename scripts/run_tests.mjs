// run_tests.mjs — Node.js entry point for js/tests.js
// Usage:  node run_tests.mjs
import { runPlotTests } from "../js/tests/harness/run-plot-tests.mjs";
import { runPublished } from "../js/tests/harness/run-published.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { availableParallelism, freemem } from "node:os";

// These run as processes of their own, side by side with the tests below, up to 10 at a time, the slowest first: the export tests, the comparison with
// metafor, every analysis on extreme data, whether the offline version can be built, and the page tests, which each need their own page with the real index.html. A thread starts them, because this one is busy with the tests
// below, and could not start the next one when a process ends.
const queue = ["run-crosscheck.mjs", "run-ui-plots.mjs", "run-ui-settings.mjs 3", "run-ui-numbers.mjs", "run-ui-tests.mjs", "run-ui-format.mjs", "run-ui-files.mjs", "run-ui-convert.mjs 5", "run-ui-convert.mjs 4", "run-ui-invalid.mjs 3",
  "run-ui-reports.mjs 2", "run-ui-reports.mjs 3", "run-ui-invalid.mjs 1", "run-ui-sequences.mjs 2", "run-ui-settings.mjs 1", "run-ui-settings.mjs 5", "run-ui-reports.mjs 1",
  "run-ui-both-reports.mjs 3", "run-ui-datasets.mjs", "run-ui-sequences.mjs 1", "run-ui-messages.mjs", "run-ui-convert.mjs 1", "run-ui-convert.mjs 2", "run-ui-convert.mjs 3", "run-extremes.mjs analyses", "run-ui-settings.mjs 2", "run-ui-both-reports.mjs 2",
  "run-ui-both-reports.mjs 1", "run-ui-sweep.mjs 1 3", "run-ui-sweep.mjs 2 3", "run-ui-sweep.mjs 3 3", "run-export-tests.mjs", "run-ui-roundtrips.mjs",
  "run-ui-settings.mjs 4", "run-ui-invalid.mjs 2", "run-ui-glmm-regression.mjs", "run-relations.mjs", "run-ui-busy.mjs", "run-glmm-work.mjs", "run-extremes.mjs reports", "run-cluster.mjs",
  "run-ui-tutorial.mjs", "run-texts.mjs", "run-convert.mjs", "run-network.mjs", "run-network-studies.mjs 2", "run-network-studies.mjs 3", "run-network-studies.mjs 1", "run-ui-network.mjs", "run-ui-network-effects.mjs", "run-ui-network-funnel.mjs", "run-ui-network-files.mjs 1", "run-ui-network-files.mjs 2",
  "../../../build-offline.mjs --check"];
const processes = new Promise((resolve, reject) => {
  const thread = new Worker(new URL("./run_ui_queue.mjs", import.meta.url), { workerData: { queue, atOnce: Math.max(2, Math.min(10, availableParallelism() - 1, Math.floor((freemem() / 2 ** 30 - 2) / 0.8))) } });
  thread.on("message", resolve); thread.on("error", reject);
});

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
  const tolerance = read("../js/core/constants.js").match(/REML_TOL = ([\de.-]+);/)?.[1];
  const stepOf = (src) => src.match(/function tau2Step\(vi\) \{[^}]*\}/)?.[0].replace("REML_TOL", tolerance).replace(/\s+/g, " ");
  chk("perm.worker.js tau2Step matches tau2.js",     permWorker.includes("TOL = tau2Step(vi)") && stepOf(permWorker) === stepOf(read("../js/stats/tau2.js")));
  const settledOf = (src) => src.match(/const tau2Settled = .*/)?.[0].trim();
  chk("perm.worker.js tau2Settled matches tau2.js",  settledOf(permWorker) !== undefined && settledOf(permWorker) === settledOf(read("../js/stats/tau2.js")));
  // Copies of whole functions
  const copyOf = (src, start) => { const at = src.replace(/\r/g, "").replace(/^export /gm, ""), i = at.indexOf(start); return i < 0 ? null : at.slice(i, at.indexOf(start.startsWith("function") ? "\n}" : "\n", i)); };
  for (const [name, start, file] of [["separateHeavy", "function separateHeavy(", "core/linalg.js"], ["UNEVEN", "const UNEVEN =", "core/linalg.js"], ["fromTypical", "function fromTypical(", "core/utils.js"], ["withoutNoise", "const withoutNoise =", "core/utils.js"], ["highestTau2", "function highestTau2(", "stats/tau2.js"]]) {
    const original = copyOf(read(`../js/${file}`), start);
    chk(`perm.worker.js ${name} matches ${file}`, original !== null && original.length > 15 && copyOf(permWorker, start) === original);
  }
  // The worker's own search for τ², with very unequal variances: rma(mods = ~x, method = "PM", control = list(tau2.max = 1e12, tol = 1e-14)), as in tests.js
  const workerTau2 = new Function("self", permWorker + "\nreturn estimateTau2;")({});
  for (const [y, v, want] of [[[10, 110, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4], 3602.522416], [[1000, 1100, 5000, -8000, 12000, 3000], [1e-4, 1e-4, 1e7, 1e7, 1e7, 1e7], 42847214.82], [[10, 110, 50, -80, 220], [1e-8, 1e4, 1e4, 1e4, 1e4], 7659.651339]]) {
    const got = workerTau2(Float64Array.from(y.flatMap((_, i) => [1, [1, 2, 3, 5, 4, 7][i]])), Float64Array.from(y), Float64Array.from(v), y.length, 2, "PM");
    chk(`perm.worker.js PM, tiny and large variances: ${got}`, Math.abs(got / want - 1) < 1e-8);
  }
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
// Every "match app/JS" comment in generate.R must have an AUDITED: tag.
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
    "sectionSummary", "sectionStudyTable", "sectionConversion", "sectionBayes",
    "sectionRve", "sectionThreeLevel", "sectionPubBias", "sectionSensitivity",
    "sectionSubgroup", "sectionInfluence", "sectionPCurve", "sectionPUniform",
    "sectionSelectionModel", "sectionGosh", "sectionLocationScale",
    "sectionRegression", "sectionPermutation", "sectionReferences",
  ];
  const DOCX_SECTIONS = [
    "docSummary", "docStudyTable", "docConversion", "docBayes",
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

  // Network mode: every table of sections.js is in networkTables(), and both reports print all of those, the plots and the references
  const sectionsSrc = readFileSync(join(ROOT, "js", "io", "sections.js"), "utf8").replace(/\r/g, "");
  const tablesBody = sectionsSrc.match(/export function networkTables\(args\) \{[\s\S]*?\n\}/)?.[0] ?? "";
  const networkData = [...sectionsSrc.matchAll(/^export function (network\w+Data)\(/gm)].map(m => m[1]);
  if (networkData.length < 7) onFail(`sections.js: ${networkData.length} network*Data functions found`);
  for (const name of networkData)
    if (!new RegExp(`\\b${name}\\b`).test(tablesBody)) onFail(`sections.js networkTables() lacks ${name}`);
  const slice = (src, from, to) => {
    const start = src.indexOf(from), end = src.indexOf(to, start + from.length);
    return start >= 0 && end > start ? src.slice(start, end) : "";
  };
  for (const [file, what, text, calls] of [
    ["report.js", "buildNetworkReport()", slice(reportSrc, "export function buildNetworkReport(", "export function buildReport("),
      ["networkReportTables(", "networkTableHTML(", 'liveSVG("networkGraph")', 'liveSVG("networkFunnelPlot")', 'collectPagedSVGs("networkForestPlot", drawNetworkForest', 'collectPagedSVGs("networkRankPlot", drawNetworkRanks', "sectionReferences(networkCitations("]],
    ["docx.js", "the Word report of Network mode", slice(docxSrc, "function networkBodyChunks(", "docSectionXML — headless"),
      ["networkReportTables(", "networkTableDocx(", 'liveSVG("networkGraph")', 'liveSVG("networkFunnelPlot")', 'collectPagedSVGs("networkForestPlot", drawNetworkForest', 'collectPagedSVGs("networkRankPlot", drawNetworkRanks', "docReferences(networkCitations("]],
  ])
    for (const call of calls)
      if (!text.includes(call)) onFail(`${file}: ${what} lacks ${call}`);

  if (wiringPass) origLog("  ✅ All section*/doc* functions wired in body arrays, and all network tables in both reports");
}

// ===== CSS VARIABLES =====
// Every variable that the style sheets, the page and the scripts use must be defined: with an undefined one the browser silently ignores the whole declaration, or
// uses a fallback that does not follow the theme. In the scripts, also a name on its own in quotes counts as used, as in `var(${bad ? "--color-error" : "--fg-muted"})`.
// Defined: "--x:" (style sheets, also the one of the HTML report) or setProperty("--x"). A name built from parts, such as `--plot-group-${i}`, stands for all that begin with it.
{
  origLog("\n===== CSS VARIABLES =====\n");
  const ROOT = fileURLToPath(new URL("..", import.meta.url));
  const files = ["index.html", ...["css", ...["core", "io", "plots", "ui"].map(d => join("js", d))].flatMap(d => readdirSync(join(ROOT, d)).filter(f => /\.(css|js)$/.test(f)).map(f => join(d, f)))];
  const defined = new Set(), used = new Map();
  for (const file of files) {
    const text = readFileSync(join(ROOT, file), "utf8").replace(/\/\*[^]*?\*\/|<!--[^]*?-->/g, "").replace(file.endsWith(".js") ? /(^|\s)\/\/.*/gm : /$^/g, "$1");
    for (const [, name] of text.matchAll(/(?<![\w-])(--[a-z][\w-]*)\s*:/g)) defined.add(name);
    for (const [, name] of text.matchAll(/setProperty\(\s*["'`](--[a-z][\w-]*)/g)) defined.add(name);
    for (const [, name] of text.matchAll(file.endsWith(".js") ? /(?:var\(\s*|["'`])(--[a-z][\w-]*)(?=["'`),\s$])/g : /var\(\s*(--[a-z][\w-]*)/g)) used.set(name, (used.get(name) ?? new Set()).add(file));
  }
  const missing = [...used].filter(([name]) => !(name.endsWith("-") ? [...defined].some(d => d.startsWith(name)) : defined.has(name)));
  for (const [name, where] of missing) origLog(`  ❌ ${name} is not defined: ${[...where].join(", ")}`);
  if (missing.length || used.size < 50) { failed = true; if (used.size < 50) origLog(`  ❌ only ${used.size} variables found: is this check still right?`); }
  else origLog(`  ✅ All ${used.size} CSS variables that are used are defined`);
}

// ===== PLOT SMOKE TESTS =====
{
  origLog("\n===== PLOT SMOKE TESTS =====\n");
  const { fail: plotFail } = runPlotTests();
  if (plotFail > 0) failed = true;
}

// ===== PUBLISHED META-ANALYSES =====
// The app must give the numbers printed in the papers (js/tests/published.js).
{
  origLog("\n===== PUBLISHED META-ANALYSES =====\n");
  const { fail: publishedFail } = runPublished();
  if (publishedFail > 0) failed = true;
}

// ===== EXPORT INTEGRATION TESTS, METAFOR CROSS-CHECK, USER INTERFACE TESTS =====
{
  origLog("\n===== EXPORT INTEGRATION TESTS, METAFOR CROSS-CHECK, USER INTERFACE TESTS =====\n");
  for (const { status, output } of await processes) {
    origLog(output);
    if (status !== 0) failed = true;
  }
}

process.exit(failed ? 1 : 0);
