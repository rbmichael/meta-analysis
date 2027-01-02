// =============================================================================
// run-ui-busy.mjs — the overlay shown while the page calculates or makes a report, through the real page
//
//   node js/tests/harness/run-ui-busy.mjs           (also part of run_tests.mjs, as its own process)
//
// What is put up and taken down, and when. That it appears only after a wait, moves while the page is blocked and
// keeps out what is clicked and typed meanwhile needs a real browser: scripts/browser_checks.mjs, check "busy".
// =============================================================================
import { $, window, until, choose, cell, fill, fillMV, fillNetwork, run, report, download, chk, finish } from "./ui-test-env.mjs";
import { effectProfiles } from "../../core/profiles.js";
import { networkExample } from "../../ui/network-examples.js";
import { networkState } from "../../ui/ui-network.js";

const overlay = $("busyOverlay"), announced = () => $("announcer").textContent;
const shown = () => !overlay.hidden;
// Everything that is written into the live region, as it is written: a later message may take its place at any time
const written = [], textContent = Object.getOwnPropertyDescriptor(window.Node.prototype, "textContent");
Object.defineProperty($("announcer"), "textContent", { get() { return textContent.get.call(this); }, set(v) { written.push(v); textContent.set.call(this, v); } });
const state = () => ({ shown: shown(), text: $("busyText").textContent, note: $("busyNote").textContent, said: written.join(" / "), focus: window.document.activeElement?.id });

// Calls seen() when the run has just begun its work, and then fails if asked to. The hiding of the convergence notice
// is the first thing that the work writes into the page.
const toast = $("convergenceToast");
let atWork = null;
Object.defineProperty(toast, "hidden", { configurable: true, get: () => toast.hasAttribute("hidden"), set(v) { toast.toggleAttribute("hidden", v); const f = atWork; atWork = null; f?.(); } });
const during = async action => {
  let seen = null;
  written.length = 0;
  atWork = () => { seen = state(); };
  await action();
  return seen;
};
// The same for a report, whose plots are written out with XMLSerializer
const serialise = window.XMLSerializer.prototype.serializeToString;
let atPlot = null;
window.XMLSerializer.prototype.serializeToString = function (node) { atPlot?.(); return serialise.call(this, node); };
const duringReport = async action => {
  let seen = null;
  written.length = 0;
  atPlot = () => { seen ??= state(); };
  const result = await action();
  atPlot = null;
  return { seen, result };
};
// console.error of a failing report belongs to the test
const quietly = async action => {
  const error = console.error;
  console.error = () => {};
  try { return await action(); } finally { console.error = error; }
};
let opened = null;
window.open = () => ({ document: { open() {}, write(html) { opened = { html }; }, close() {}, readyState: "complete" },
  print() { opened.shownAtPrint = shown(); } });

console.log("\n===== A run =====");
chk("no overlay when the page has loaded", !shown());
fill("SMD");
let seen = await during(run);
chk("up when the work of a run begins", seen?.shown, JSON.stringify(seen));
chk("says what is being done, without a note", seen?.text === "Calculating…" && seen.note === "", JSON.stringify(seen));
chk("says it to screen readers before the work", seen?.said.includes("Calculating…"), seen?.said);
chk("gone when the run has succeeded", !shown());
await until("the announcement", () => announced().includes("Analysis complete."));
chk("then announces the end", true);

fill("SMD", [["", "", "", "", "", "", "", "", ""]]);
seen = await during(run);
chk("gone when there is nothing to run", seen?.shown && !shown(), JSON.stringify(seen));
fill("SMD", [["A", 1, -1, 10, 2, 1, 10, "", ""]]);
seen = await during(run);
chk("gone when the run has failed (no usable study)", seen?.shown && !shown() && $("outputPlaceholder").textContent.startsWith("No valid studies"), $("outputPlaceholder").textContent);

fill("SMD");
const thrown = [];
process.on("unhandledRejection", e => thrown.push(e));
atWork = () => { throw new Error("put in by the test"); };
await run();
await new Promise(r => setTimeout(r, 20));
chk("gone after an exception in a run", !shown() && thrown.length === 1, `${shown()} ${thrown.map(e => e.message)}`);
chk("  and Run can be used again", !$("run").disabled && $("run").textContent === "Run");
await run();
chk("  and the next run succeeds", !shown() && $("outputPlaceholder").style.display === "none");

let runs = 0;
const count = () => { runs++; atWork = count; };
atWork = count;
$("run").click();
$("run").dispatchEvent(new window.Event("click", { bubbles: true }));
window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
chk("up at once", shown());
await until("the run", () => !$("run").disabled);
await new Promise(r => setTimeout(r, 30));
atWork = null;
chk("Run and Ctrl+Enter while it waits do not start a second run", runs === 1 && !shown(), `${runs} runs`);

console.log("\n===== A tab that is not shown =====");
const frame = globalThis.requestAnimationFrame;
globalThis.requestAnimationFrame = () => 0;                              // there are no frames in a hidden tab
Object.defineProperty(window.document, "visibilityState", { configurable: true, get: () => "hidden" });
await run();
chk("a run ends without a frame", !shown() && !$("run").disabled);
delete window.document.visibilityState;
await run();                                                             // rAF still silent, the tab counted as visible
chk("a run ends if no frame comes", !shown() && !$("run").disabled);
// A busy computer: work that begins before the second frame would keep the overlay from the screen
let frames = 0;
globalThis.requestAnimationFrame = f => { setTimeout(() => { frames++; f(performance.now()); }, 300); return 1; };
let before = null;
atWork = () => { before = frames; };
await run();
chk("slow frames: the work waits until the overlay is drawn", before === 2 && !shown(), `it began after ${before} frames`);
globalThis.requestAnimationFrame = frame;
// The frames have come, but the animation that shows the overlay has not begun
let begun = false;
before = null;
overlay.getAnimations = () => [{ ready: new Promise(r => setTimeout(() => { begun = true; r(); }, 200)) }];
atWork = () => { before = begun; };
await run();
chk("an animation that begins late: the work waits for it", before === true && !shown(), `${before}`);
overlay.getAnimations = () => [{ ready: Promise.reject(new Error("cancelled")) }];
await run();
chk("  and a cancelled one does not stop the run", !shown() && !$("run").disabled);
delete overlay.getAnimations;

console.log("\n===== The reports =====");
let r = await duringReport(report);
chk("HTML report: up while it is made, and says so", r.seen?.shown && r.seen.text === "Making the HTML report…", JSON.stringify(r.seen));
chk("  and to screen readers", r.seen?.said.includes("Making the HTML report…"), r.seen?.said);
chk("  gone when it is saved", !shown());
chk("  and not in the report", !/busy|Calculating|Making the/i.test(r.result.replace(/<style[\s\S]*?<\/style>/g, "")));
r = await duringReport(() => download("exportReportDOCX"));
chk("Word report: up while it is made, and says so", r.seen?.shown && r.seen.text === "Making the Word report…", JSON.stringify(r.seen));
chk("  gone when it is saved, and not in the report", !shown() && !/Making the|Calculating/.test(r.result));
$("exportReportDOCX").focus();
await download("exportReportDOCX");
await until("the focus", () => window.document.activeElement === $("exportReportDOCX")).catch(() => {});
chk("  the focus is on the button again", window.document.activeElement === $("exportReportDOCX"), window.document.activeElement?.id);
$("exportReportPDF").focus();
r = await duringReport(async () => { $("exportReportPDF").click(); await until("print", () => opened?.shownAtPrint !== undefined); });
chk("report to print: up while it is made, and says so", r.seen?.shown && r.seen.text === "Making the report for printing…", JSON.stringify(r.seen));
chk("  gone before the print dialog", opened.shownAtPrint === false && !shown());
// Nothing else gives this button the focus back
chk("  the focus stays on the button", r.seen?.focus === "exportReportPDF" && window.document.activeElement === $("exportReportPDF"), `${r.seen?.focus} ${window.document.activeElement?.id}`);

for (const [id, label] of [["exportReportHTML", "Export HTML"], ["exportReportDOCX", "Export Word"], ["exportReportPDF", "Export PDF"]]) {
  let was = false;
  atPlot = () => { was = shown(); throw new Error("put in by the test"); };
  await quietly(async () => {
    await until(id, () => !$(id).disabled);
    $(id).click();
    await until(`${id} failed`, () => $(id).textContent === "Export failed").catch(() => {});
  });
  atPlot = null;
  chk(`${label}: gone after a report that fails`, was && !shown() && $(id).textContent === "Export failed", `${was} ${shown()} ${$(id).textContent}`);
}

console.log("\n===== Multivariate =====");
fillMV([["A", "x", 0.2, 0.01], ["A", "y", 0.3, 0.02], ["B", "x", 0.4, 0.01], ["B", "y", 0.1, 0.02], ["C", "x", 0.3, 0.02], ["C", "y", 0.2, 0.01],
  ["D", "x", 0.1, 0.01], ["D", "y", 0.4, 0.02]]);
seen = await during(run);
chk("a run: up with its text, then gone", seen?.shown && seen.text === "Calculating…" && !shown() && $("outputPlaceholder").style.display === "none", JSON.stringify(seen));
r = await duringReport(report);
chk("HTML report", r.seen?.shown && r.seen.text === "Making the HTML report…" && !shown(), JSON.stringify(r.seen));
r = await duringReport(() => download("exportReportDOCX"));
chk("Word report", r.seen?.shown && r.seen.text === "Making the Word report…" && !shown(), JSON.stringify(r.seen));
opened = null;
r = await duringReport(async () => { $("exportReportPDF").click(); await until("print", () => opened?.shownAtPrint !== undefined); });
chk("report to print", r.seen?.shown && r.seen.text === "Making the report for printing…" && opened.shownAtPrint === false, JSON.stringify(r.seen));

console.log("\n===== Network mode =====");
// Leave-one-out and the rank probabilities take a second with many studies. What their areas hold, and whether the overlay is up, when it is written there
let writes = [];
for (const id of ["netLeaveOneOut", "netRanking"]) { const area = $(id); area.insertAdjacentHTML = (where, html) => { writes.push({ id, shown: shown(), html }); window.Element.prototype.insertAdjacentHTML.call(area, where, html); }; }
fillNetwork("OR", networkExample("OR").map(r => [r.study, r.treatment, r.events, r.n]));
choose("netDirection", "small");
seen = await during(run);
chk("a run: up with its text, then gone", seen?.shown && seen.text === "Calculating…" && !shown() && $("outputPlaceholder").style.display === "none", JSON.stringify(seen));
chk("  still up when the leave-one-out table and the rank probabilities are written, once each", writes.length === 3 && writes.every(w => w.shown) && writes.some(w => w.id === "netLeaveOneOut" && w.html.includes("Without study")) && writes.some(w => w.id === "netRanking" && w.html.includes("Probability of each rank")),
  JSON.stringify(writes.map(w => [w.id, w.shown])));
const { leaveOneOut, ranks } = networkState.last;
writes = [];
choose("plotTheme", "cochrane");
choose("netForestPageSize", "20");
$("netForestNext")?.click();
choose("netFunnelComparisons", "all");
chk("  and they are neither calculated nor written again for a plot style, a page or the menu of a plot", leaveOneOut?.studies.length > 1 && ranks?.ranks.length > 1
  && networkState.last.leaveOneOut === leaveOneOut && networkState.last.ranks === ranks && !writes.length, `${writes.length}`);
choose("plotTheme", "default");
r = await duringReport(report);
chk("HTML report", r.seen?.shown && r.seen.text === "Making the HTML report…" && !shown() && r.result.includes("Leave-one-out") && r.result.includes("Probability of each rank"), JSON.stringify(r.seen));
r = await duringReport(() => download("exportReportDOCX"));
chk("Word report", r.seen?.shown && r.seen.text === "Making the Word report…" && !shown(), JSON.stringify(r.seen));
$("modeStandard").click();

console.log("\n===== A GLMM with many studies =====");
const NOTE = "With a GLMM and this many studies, this can take a while.";
const many = k => Array.from({ length: k }, (_, i) => [`S${i + 1}`, ...effectProfiles.OR.exampleData[i % 5].slice(1, 5), "", ""]);
fill("OR", many(100));
choose("tauMethod", "GLMM");
seen = await during(run);
chk("100 studies: the note, shown and said", seen?.note === NOTE && seen.said.includes(NOTE), JSON.stringify(seen));
// A new order of the cumulative plots, whose GLMMs are calculated again
const reorder = async order => {
  written.length = 0;
  const before = $("cumulativePlot").innerHTML;
  choose("cumulativeOrder", order);
  const at = { ...state(), waits: $("cumulativePlot").innerHTML === before };
  await until("the new order", () => !shown());
  const drawn = $("cumulativePlot").innerHTML !== before;
  await until("the announcement", () => announced().includes("The cumulative plots are ready."));
  return { ...at, drawn };
};
$("cumulativeSection").open = true; $("cumulativeSection").dispatchEvent(new window.Event("toggle"));
let order = await reorder("effect_desc");
chk("a new cumulative order: up before the work, with the note, then gone", order.shown && order.text === "Calculating…" && order.note === NOTE && order.said.includes(NOTE) && order.waits && order.drawn, JSON.stringify(order));
cell(100, 1).value = cell(100, 2).value = cell(100, 3).value = cell(100, 4).value = cell(100, 0).value = "";
seen = await during(run);
chk("99 studies and an empty row: no note", seen?.note === "", JSON.stringify(seen));
fill("OR", many(100));
choose("tauMethod", "DL");
seen = await during(run);
chk("100 studies without a GLMM: no note", seen?.note === "", JSON.stringify(seen));
$("cumulativeSection").open = true; $("cumulativeSection").dispatchEvent(new window.Event("toggle"));
order = await reorder("effect_asc");
chk("a new cumulative order without a GLMM: the same overlay, which CSS shows only after 0.4 s", order.shown && order.note === "" && order.waits && order.drawn, JSON.stringify(order));
fill("SMD", [["", "", "", "", "", "", "", "", ""]]);
await run();
choose("cumulativeOrder", "input");
chk("without results there is nothing to calculate", !shown());

finish("checks of the overlay");
