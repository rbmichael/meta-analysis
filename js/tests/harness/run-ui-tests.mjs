// =============================================================================
// run-ui-tests.mjs — loads index.html and ui.js in jsdom and clicks through runs
//
//   node js/tests/harness/run-ui-tests.mjs             (also part of run_tests.mjs, as its own process)
//
// Tests what a second run leaves behind from the first: results of other data must not stay on
// screen or reach the report. There are no workers in Node, so GOSH uses its main-thread fallback.
// The table is filled with the example data of the effect type.
// =============================================================================
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import * as d3 from "d3";
import { effectProfiles } from "../../core/profiles.js";

const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const { window } = new JSDOM(html, { pretendToBeVisual: true, url: "http://localhost/" });
window.matchMedia = () => ({ matches: false, addEventListener() {} });
window.Element.prototype.scrollTo = window.Element.prototype.scrollIntoView = () => {};
window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 100, height: 20 });
window.SVGElement.prototype.getComputedTextLength = () => 100;
window.HTMLCanvasElement.prototype.getContext = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} });
window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
window.localStorage.setItem("fosma-onboarding-seen", "1");
for (const name of ["document", "localStorage", "XMLSerializer", "Event", "HTMLElement", "Element", "Node"]) globalThis[name] = window[name];
Object.assign(globalThis, { window, d3, requestAnimationFrame: f => setTimeout(f, 0), getComputedStyle: window.getComputedStyle.bind(window) });
const reports = [];                                                     // the export button downloads a Blob
URL.createObjectURL = blob => { reports.push(blob); return "blob:test"; };
window.HTMLAnchorElement.prototype.click = () => {};

// The app starts on window.onload. Let that event pass first, then start the app: when it fires differs between Node versions.
if (window.document.readyState !== "complete") await new Promise(r => window.addEventListener("load", r));
await new Promise(r => setTimeout(r, 0));
await import("../../ui/ui.js");
window.onload();

const $ = id => document.getElementById(id);
const until = async (what, ok) => {
  for (let i = 0; i < 500; i++) { if (ok()) return; await new Promise(r => setTimeout(r, 10)); }
  throw new Error(`timed out: ${what}`);
};
const choose = (id, value) => { $(id).value = value; $(id).dispatchEvent(new window.Event("change", { bubbles: true })); };
const fill = type => {
  choose("effectType", type);
  const { exampleData } = effectProfiles[type], table = $("inputTable");
  [...table.rows].slice(1).forEach(row => row.remove());
  exampleData.forEach(() => $("addStudy").click());
  if (table.rows.length !== exampleData.length + 1) throw new Error("the table was not filled");
  exampleData.forEach((values, i) => values.forEach((v, col) => { cell(i + 1, col).value = v; }));
};
const run = async () => { $("run").click(); await until("run", () => !$("run").disabled); };
const report = async () => {
  reports.length = 0;
  await until("export button", () => !$("exportReportHTML").disabled);
  $("exportReportHTML").click();
  await until("report", () => reports.length);
  return reports[0].text();
};
const gosh = async () => { $("goshRun").click(); await until("GOSH", () => $("goshPlotBlock").style.display !== "none"); };
const goshShown = () => $("goshPlotBlock").style.display !== "none" && $("goshInfo").innerHTML !== "";
const cell = (row, col) => $("inputTable").rows[row].querySelectorAll("input")[col];

let pass = 0, fail = 0;
const chk = (label, ok) => { console.log(`  ${ok ? "✅" : "❌"} ${label}`); ok ? pass++ : fail++; };

console.log("--- GOSH ---");
fill("SMD");
await run();
chk("not in the report before it is computed", !(await report()).includes("(GOSH) plot, k = "));
await gosh();
chk("in the report once computed", (await report()).includes("(GOSH) plot, k = "));
choose("ciLevel", "90");
await run();
chk("kept when only the CI level changes", goshShown() && (await report()).includes("(GOSH) plot, k = "));
const old = cell(1, 1).value;
cell(1, 1).value = String(Number(old) * 1.5);
await run();
chk("removed when a study changes", !goshShown() && !$("goshEmptyState").hidden && !(await report()).includes("(GOSH) plot, k = "));
const k = $("inputTable").rows.length - 1;
$("inputTable").rows[1].remove();
await gosh();
chk("uses the analysed studies, not later edits of the table", $("goshInfo").textContent.includes(`${k} studies`));
fill("OR");
await run();
chk("removed when the effect type changes", !goshShown() && !(await report()).includes("(GOSH) plot, k = "));

console.log("--- Settings ---");
$("fsnTrivial").value = "0.2";
$("fsnDirection").value = "positive";
await run();
chk("fail-safe N settings in the report", (await report()).includes("trivial = 0.2, dir = positive"));

console.log("--- Plots ---");
chk("L'Abbé plot in the report for OR", (await report()).includes("Abbé plot of event rates"));
fill("SMD");
await run();
chk("no L'Abbé plot in the report for SMD after OR", !(await report()).includes("Abbé plot of event rates"));

console.log(`\n${fail ? "FAILED" : "PASSED"} ${pass}/${pass + fail} user interface tests`);
process.exit(fail ? 1 : 0);
