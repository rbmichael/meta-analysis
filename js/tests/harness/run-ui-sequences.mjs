// =============================================================================
// run-ui-sequences.mjs — a run must not depend on what was analysed before
//
//   node js/tests/harness/run-ui-sequences.mjs [1|2]   (run_tests.mjs runs each part as its own process)
//     1: typed in; 2: loaded from a session or a CSV file
//
// All analyses below are done one after the other on one page: typed in, loaded from a session, or imported from a CSV file.
// Everything visible in the results, the settings, and both reports must be the same as on a fresh page where only that
// analysis is typed in. Each fresh page is a child process (`run-ui-sequences.mjs fresh <name>`).
// =============================================================================
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { $, window, until, choose, fill, fillMV, fillNetwork, fillEffects, addModerator, upload, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { currentMode } from "../../ui/ui-mode.js";

const Y = [[.05, .01], [.12, .012], [-.1, .015], [.2, .02], [.35, .04], [.3, .05], [.62, .08], [.7, .1], [.95, .14], [1.1, .2]];
const generic = (k, group = () => "", cluster = () => "") => Y.slice(0, k).map((r, i) => [`S${i + 1}`, ...r, group(i), cluster(i)]);
const OR = [[4, 119, 11, 128], [6, 300, 29, 274], [3, 228, 11, 209], [62, 13536, 248, 12619], [33, 5036, 47, 5761], [180, 1361, 372, 1079], [8, 2537, 10, 619]]
  .map((r, i) => [`T${i + 1}`, ...r, "", ""]);
const MV = [["s1", "a", -.3, .02], ["s1", "b", .5, .03], ["s2", "a", .1, .02], ["s2", "b", .7, .04], ["s3", "a", .2, .03], ["s3", "b", .9, .02], ["s4", "a", .4, .03], ["s4", "b", .3, .02]];
const ARMS = [["A", "x", 5, 50], ["A", "y", 8, 50], ["B", "y", 9, 60], ["B", "z", 4, 60], ["C", "x", 6, 40], ["C", "z", 7, 40], ["D", "x", 9, 70], ["D", "y", 7, 72], ["D", "z", 12, 71]];
const X = [44, 55, 42, 52, 13, 44, 19, 13, 27, 42], W = [2.1, 2.5, 2.4, 4.4, 4, 3.5, 3.6, 5.2, 4.2, 3.5];

// `after` is done after the comparison, to leave as much as possible behind for the next analysis
const ANALYSES = {
  everything: { type: "GENERIC", rows: generic(10, i => "xy"[i % 2], i => `c${i % 4}`), mods: { x: X, w: W }, interaction: ["x", "w"], rob: ["Low", "High", "NI"],
    set: { useTrimFill: true, useTFAdjusted: true, ciLevel: "90", mccMethod: "holm", clusterCorrection: "CR1", rveWeighting: "hier", threeLevelMethod: "ML", cumulativeOrder: "effect_desc", fsnTrivial: "0.2" }, after: "tests" },
  "fewer studies": { type: "GENERIC", rows: generic(6) },
  "location-scale": { type: "GENERIC", rows: generic(10), mods: { x: X }, scale: { w: W }, set: { ciLevel: "99" } },
  regression: { type: "GENERIC", rows: generic(10), mods: { x: X }, after: "tests" },
  "odds ratios": { type: "OR", rows: OR, set: { ciMethod: "KH" } },
  GLMM: { type: "OR", rows: OR.map((r, i) => [...r.slice(0, 5), "ab"[i % 2], `c${i % 3}`]), mods: { x: X }, set: { tauMethod: "GLMM", ciMethod: "t" } },
  "regression, odds ratios": { type: "OR", rows: OR, mods: { x: X, w: W }, after: "permutation" },
  "GLMM regression": { type: "OR", rows: OR, mods: { x: ["", ...X.slice(1)], w: W }, set: { tauMethod: "GLMM", ciLevel: "90", mccMethod: "holm" } },
  "regression, odds ratios, again": { type: "OR", rows: OR, mods: { x: X, w: W } },
  "Mantel-Haenszel": { type: "OR", rows: OR, set: { tauMethod: "MH" } },
  "multivariate UN": { mv: MV, mods: ["x"], values: [5, 5, 6, 6, 7, 7, 9, 9], set: { mvStruct: "UN", mvCiMethod: "t", mvSlopes: "common" }, after: "combined" },
  "multivariate CS": { mv: MV.slice(0, 6), set: { mvRho: "0" } },
  "network, odds ratios": { net: "OR", rows: ARMS, set: { netReference: "z", netDirection: "small", ciLevel: "90" } },
  "network, means": { net: "MD", rows: ARMS.map(([s, t, mean, n]) => [s, t, mean, 2 + mean / 10, n]), set: { netMethod: "PM", netCiMethod: "t", netFunnelComparisons: "all" }, after: "funnel" },
  "network, reported effects": { effects: "HR", rows: [["A", "x", "y", 0.8, 0.6, 1.07, ""], ["B", "y", "z", 1.2, "", "", 0.2], ["C", "x", "z", 0.9, "", "", 0.25], ["D", "x", "z", 2, 0.6, 1, ""]], set: { netDirection: "large" }, says: "Left out: D (" },
  "a row left out": { type: "SMD", rows: [["A", 5, 1, 20, 4, 1.2, 22, "", ""], ["No SD", 6, "", 25, 5, 1.1, 25, "", ""], ["B", 5.5, 1.1, 30, 4.9, 1, 31, "", ""]], says: "Left out: No SD (" },
  "two studies": { type: "SMD", rows: [["A", 5, 1, 20, 4, 1.2, 22, "", ""], ["B", 5.5, 1.1, 30, 4.9, 1, 31, "", ""]] },
  "selection model": { type: "GENERIC", rows: generic(10), set: { selMode: "mle", selWeightFn: "power", bayesPreset: "sceptical" } },
  medians: { type: "MD", rows: [["M1", "", "", 30, 8, 2, 28, "", "a"], ["M2", 9, "", 40, 8.4, 2.2, 41, "", "b"], ["M3", 10.1, 2.4, 35, 8.8, 2.1, 33, "", "c"], ["M4", "", "", 52, 7.7, "", 50, "", "d"], ["M5", 9.6, 2, 44, 9.1, 1.9, 45, "", "a"]], set: { ciMethod: "KH" },
    summaries: [[1, "1", { q1: "8.1", med: "9.5", q3: "11" }], [2, "1", { se: "0.35" }], [4, "1", { min: "4.2", q1: "7", med: "8.6", q3: "10.9", max: "17", dist: "lognormal" }], [4, "2", { q1: "6", med: "6.2", q3: "9.9", anyway: true }]] },
  means: { type: "MD_paired", rows: [["P1", 10, 2.2, 12, 2, 30, "", "", ""], ["P2", 11, 3.1, 15, 3.5, 40, "", "", ""], ["P3", 8, 2, 9, 1.8, 25, "", "", ""]], set: { tauMethod: "DL" } },
};

const removeAll = id => { for (let b; (b = $(id).querySelector("button"));) b.click(); };
const settings = [...$("inputControls").querySelectorAll("select, input"), $("cumulativeOrder"), $("netFunnelComparisons")].filter(el => !/^(preview|modName|modType|interactTerm|scaleMod|robDomainInput|mvModName|bayesPreset|effectType|netMeasure|netData)/.test(el.id));
const defaults = settings.map(el => el.type === "checkbox" ? el.checked : el.value);
const setAll = (set = {}) => {
  const put = (el, v) => {
    if (el.type !== "checkbox") return choose(el.id, v);
    el.checked = v; el.dispatchEvent(new window.Event("change", { bubbles: true }));
  };
  settings.forEach((el, i) => put(el, defaults[i]));
  for (const [id, v] of Object.entries(set)) put($(id), v);
};
const setViews = () => {                                       // display choices are kept on purpose, so set them each time
  choose("mvForestView", "separate");
  if ($("mvShowPI").checked) $("mvShowPI").click();
  choose("goshXAxis", "I2"); choose("profileLikScale", "tau2");
};
const type = a => {
  $("modeStandard").click();
  for (const id of ["modTags", "scaleModTags", "robDomainTags", "mvModTags"]) removeAll(id);
  setAll();
  // The other kind of network data is emptied first: the page says so if it has rows
  if (a.net) { fillEffects(a.net, []); fillNetwork(a.net, a.rows); }
  else if (a.effects) { fillNetwork("OR", []); fillEffects(a.effects, a.rows); }
  else if (a.mv) fillMV(a.mv.map((r, i) => a.values ? [...r, a.values[i]] : r), a.mods);
  else {
    fill(a.type, a.rows);
    // A median, SE or CI, through its window: [row, key of the group, values]
    for (const [row, key, values] of a.summaries ?? []) {
      $("inputTable").rows[row].querySelector(".convert-btn").click();
      for (const [field, value] of Object.entries(values)) if (value === true) $(`conv-${key}-${field}`).click(); else choose(`conv-${key}-${field}`, value);
      $("convertApply").click();
      if (!$("inputTable").rows[row].querySelector("input[data-from]")) throw new Error(`row ${row}: no mean or SD came out of ${JSON.stringify(values)}`);
    }
    for (const [name, v] of Object.entries(a.mods ?? {})) addModerator(name, v.slice(0, a.rows.length));
    for (const [name, v] of Object.entries(a.scale ?? {})) addModerator(name, v, "scaleMod");
    if (a.interaction) { [$("interactTermA").value, $("interactTermB").value] = a.interaction; $("addInteraction").click(); }
    if (a.rob) {
      $("robDomainInput").value = "Blinding"; $("addRobDomain").click();
      $("robDataGrid").querySelectorAll("select").forEach((s, i) => { s.value = a.rob[i % 3]; s.dispatchEvent(new window.Event("change")); });
    }
  }
  setAll(a.set);
};

// Everything a user sees or exports. Times of day, and ids that number the plots, are left out.
const visible = el => {
  if (el.nodeType === 3) return el.textContent.trim();
  if (el.nodeType !== 1 || el.hidden || el.style.display === "none" || el.classList.contains("panel-run-at") || el.tagName === "SELECT" || el.classList.contains("report-export")) return "";
  if (el.tagName.toLowerCase() === "svg") return `<svg ${el.innerHTML}>`;
  return [...el.childNodes].map(visible).filter(Boolean).join("\n");
};
const snapshot = async () => {
  setViews();
  await run();
  const html = await report(), word = await wordText();           // building the report also draws the plots of closed panels
  await new Promise(r => setTimeout(r, 200));                  // panels fade out
  return {
    settings: settings.map(el => `${el.id}=${el.type === "checkbox" ? el.checked : el.value}${el.closest("#mvSettings, #mvStripControls, #netSettings, #netStripControls") ? "" : el.disabled ? " disabled" : ""}`),
    hints: ["rveRhoDisplay", "advancedBadge", "mvBadge", "netBadge", "clusterSettings", "rveSettings"].map(id => `${id}: ${visible($(id))}`),
    screen: visible($("outputSection")).split("\n"), "jump list": visible($("jumpPill")).split("\n"),
    messages: visible($({ standard: "validationWarnings", mv: "mvValidationWarnings", network: "netValidationWarnings" }[currentMode()])).split("\n"),
    HTML: htmlText(html).split(" | "), "plots in HTML": html.match(/<svg[\s\S]*?<\/svg>/g) ?? [], Word: word.split(" | "),
  };
};

if (process.argv[2] === "fresh") {
  type(ANALYSES[process.argv[3]]);
  const text = JSON.stringify(await snapshot());
  process.stdout.write(`\n@@${text}`, () => process.exit(0));
  await new Promise(() => {});
}

const PART = process.argv[2];
const FROM_SESSION = ["everything", "network, reported effects", "network, odds ratios", "multivariate CS", "network, means", "location-scale", "Mantel-Haenszel", "multivariate UN", "GLMM", "medians", "means", "GLMM regression", "selection model"];
const FROM_CSV     = ["odds ratios", "network, means", "network, odds ratios", "regression", "multivariate UN", "fewer studies", "multivariate CS", "GLMM", "medians", "two studies"];
const queue = PART === "2" ? [...new Set([...FROM_SESSION, ...FROM_CSV])] : Object.keys(ANALYSES), fresh = {}, waiting = {};
for (const name of queue) fresh[name] = new Promise(r => { waiting[name] = r; });
for (let i = 0; i < 3; i++) (async () => {
  for (let name; (name = queue.shift());) await new Promise(next => execFile(process.execPath, [fileURLToPath(import.meta.url), "fresh", name], { maxBuffer: 1e8 }, (error, out, err) => {
    waiting[name](error ? { error: err } : JSON.parse(out.slice(out.indexOf("\n@@") + 3)));
    next();
  }));
})();

const clip = s => s === undefined ? "nothing" : `"${s.length > 160 ? `${s.slice(0, 160)}…` : s}"`;
const compare = async (label, name) => {
  const now = await snapshot(), want = await fresh[name], problems = [];
  if (want.error) problems.push(want.error);
  else for (const part of Object.keys(want)) {
    const i = Array.from({ length: Math.max(now[part].length, want[part].length) }).findIndex((_, j) => now[part][j] !== want[part][j]);
    if (i >= 0) problems.push(`${part}: ${clip(now[part][i])}, on a fresh page ${clip(want[part][i])}`);
  }
  chk(label, !problems.length, problems.join("\n            "));
  return now;
};

const saved = {}, csv = {};
let previous = "a fresh page";
for (const [name, a] of Object.entries(ANALYSES)) {
  type(a);
  saved[name] = await download("saveSession");
  csv[name] = await download("export");
  if (PART === "2") { await run(); previous = name; continue; }
  const now = await compare(`${name}, after ${previous}`, name);
  // The next analysis, with no row left out, is compared with a fresh page: the text must be gone there
  if (a.says) chk(`${name}: both reports say so`, ["HTML", "Word"].every(r => now[r].some(t => t.includes(a.says))));
  if (a.after === "tests") {                                    // not for data that the next analysis uses too: their GOSH plot is kept
    $("goshRun").click();
    await until("GOSH", () => $("goshPlotBlock").style.display !== "none");
  }
  if (a.after === "tests" || a.after === "permutation") {
    $("permRunBtn").click();
    await until("permutation test", () => $("permResults").textContent);
  }
  if (a.after === "combined") { choose("mvForestView", "combined"); $("mvShowPI").click(); }
  // The menu of the funnel plot and the plot style after a run: the reports follow both
  if (a.after === "funnel") {
    const shown = async () => { const div = document.createElement("div"); div.innerHTML = await report(); const svg = [...div.querySelectorAll("svg")].find(s => s.textContent.includes("Comparison-adjusted funnel plot")); return `${svg.querySelector(".funnel-choice").textContent} ${svg.outerHTML.includes("Times New Roman")} ${/plot, all comparisons/.test(htmlText(div.innerHTML))}`; };
    const seen = [await shown()];
    for (const [id, value] of [["netFunnelComparisons", "reference"], ["plotTheme", "cochrane"], ["netFunnelComparisons", "all"], ["plotTheme", "default"]]) { choose(id, value); seen.push(await shown()); }
    const all = "All comparisons: the later treatment against the earlier one, in the order of the data", one = "Comparisons with x: the other treatment against x";
    chk(`${name}: the report follows the menu of the funnel plot and the plot style, in any order`, seen.join("\n") === [`${all} false true`, `${one} false false`, `${one} true false`, `${all} true true`, `${all} false true`].join("\n"), seen.join("\n"));
    for (const svg of document.querySelectorAll('svg[style=""]')) svg.removeAttribute("style");      // what is left of the other plot style, and changes nothing
  }
  previous = name;
}
for (const name of PART === "1" ? [] : FROM_SESSION) {
  await upload("sessionFile", "session.json", saved[name]);
  await compare(`${name}, from a session, after ${previous}`, name);
  previous = name;
}
for (const name of PART === "1" ? [] : FROM_CSV) {
  if (ANALYSES[name].mv) $("modeMultivariate").click();
  if (ANALYSES[name].net) { fillEffects(ANALYSES[name].net, []); choose("netData", "arms"); }     // the measure too: the file fits OR, RR and RD alike
  await upload("csvFile", "data.csv", csv[name]);
  if (ANALYSES[name].type) choose("previewEffectType", ANALYSES[name].type);
  $("previewImport").click();
  setAll(ANALYSES[name].set);
  await compare(`${name}, from a CSV file, after ${previous}`, name);
  previous = name;
}

finish(`tests of runs in a row${PART ? `, part ${PART}` : ""}`);
