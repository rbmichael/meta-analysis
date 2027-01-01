// =============================================================================
// ui-test-env.mjs — loads the real index.html and ui.js in jsdom, and drives them as a user would
//
// For the run-ui-*.mjs files, which each run as their own process. There are no workers in Node, so GOSH and the
// permutation test use their main-thread fallbacks. Downloads are caught instead of saved.
// =============================================================================
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import * as d3 from "d3";
import { effectProfiles } from "../../core/profiles.js";

const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
// globalThis.withExamples, set before this file is imported: the page is opened with ?tests, and so loads the example data
export const { window } = new JSDOM(html, { pretendToBeVisual: true, url: globalThis.withExamples ? "http://localhost/?tests" : "http://localhost/" });
// "#id" through getElementById(), which finds the same element: jsdom would look through the whole page each time, a sixth of the time of a test
const { querySelector } = window.Document.prototype;
window.Document.prototype.querySelector = function (selector) { return /^#[A-Za-z][\w-]*$/.test(selector) ? this.getElementById(selector.slice(1)) : querySelector.call(this, selector); };
window.matchMedia = () => ({ matches: false, addEventListener() {} });
window.Element.prototype.scrollTo = window.Element.prototype.scrollIntoView = () => {};
window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 100, height: 20 });
window.SVGElement.prototype.getComputedTextLength = () => 100;
window.HTMLCanvasElement.prototype.getContext = () => ({
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, scale() {}, fillRect() {}, drawImage() {},
});
window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
window.HTMLCanvasElement.prototype.toBlob = done => done(new Blob(["png"]));
window.JSZip = class {                                                   // a Word "file" is only its document.xml
  files = {};
  file(name, content) { this.files[name] = content; }
  async generateAsync() { return new Blob([this.files["word/document.xml"]]); }
};
globalThis.Image = class { set src(_) { setTimeout(() => this.onload(), 0); } };
window.localStorage.setItem("fosma-onboarding-seen", "1");
for (const name of ["document", "localStorage", "XMLSerializer", "Event", "HTMLElement", "Element", "Node", "FileReader"]) globalThis[name] = window[name];
Object.assign(globalThis, { window, d3, requestAnimationFrame: f => setTimeout(f, 0), getComputedStyle: window.getComputedStyle.bind(window) });
let fileRead = () => {};                                                 // called when the app has read an uploaded file
globalThis.FileReader = class extends window.FileReader { constructor() { super(); this.addEventListener("loadend", () => setTimeout(fileRead, 0)); } };
const downloads = [];
URL.createObjectURL = blob => { downloads.push(blob); return "blob:test"; };
URL.revokeObjectURL = () => {};
window.HTMLAnchorElement.prototype.click = () => {};

// The app starts on window.onload. Let that event pass first, then start the app: when it fires differs between Node versions.
if (window.document.readyState !== "complete") await new Promise(r => window.addEventListener("load", r));
await new Promise(r => setTimeout(r, 0));
await import("../../ui/ui.js");
if (globalThis.withExamples) window.history.replaceState(null, "", "/");   // ui.js has read it; init() would also run tests.js in the page
window.onload();

export const $ = id => document.getElementById(id);
export const until = async (what, ok) => {
  for (let i = 0; i < 500; i++) { if (ok()) return; await new Promise(r => setTimeout(r, 10)); }
  throw new Error(`timed out: ${what}`);
};
const fire = (el, ...types) => types.forEach(t => el.dispatchEvent(new window.Event(t, { bubbles: true })));
export const choose = (id, value) => { $(id).value = value; fire($(id), "input", "change"); };

// ── Input table ──────────────────────────────────────────────────────────────
export const cell = (row, col) => $("inputTable").rows[row].querySelectorAll("input")[col];
export const modCell = (row, name) => $("inputTable").rows[row].querySelector(`input[data-mod="${name}"]`);
export const modColumns = () => [...$("inputTable").rows[0].cells].map(c => c.dataset.mod).filter(Boolean);
// rows: [label, ...inputs, group, cluster]; by default the example data
export const fill = (type, rows = effectProfiles[type].exampleData) => {
  choose("effectType", type);
  const table = $("inputTable");
  [...table.rows].slice(1).forEach(row => row.remove());
  rows.forEach(() => $("addStudy").click());
  if (table.rows.length !== rows.length + 1) throw new Error("the table was not filled");
  rows.forEach((values, i) => values.forEach((v, col) => { cell(i + 1, col).value = String(v); }));
};
export const addModerator = (name, values, prefix = "mod") => {
  $(`${prefix}Name`).value = name;
  $(prefix === "mod" ? "addMod" : "addScaleMod").click();
  values.forEach((v, i) => { modCell(i + 1, name).value = String(v); });
};
// Multivariate mode. rows: [study, outcome, yi, vi, ...moderators]
export const fillMV = (rows, moderators = []) => {
  $("modeMultivariate").click();
  $("mvTableBody").replaceChildren();
  moderators.forEach(name => { $("mvModName").value = name; $("mvAddMod").click(); });
  rows.forEach(values => {
    $("mvAddRow").click();
    const inputs = $("mvTableBody").lastElementChild.querySelectorAll("input");
    values.forEach((v, i) => { inputs[i].value = String(v); });
  });
};
// Network mode. rows: [study, treatment, ...the numbers of the measure], or for reported effects [study, treatment 1, treatment 2, effect, CI low, CI high, SE]; null: an empty cell
const typeNetwork = (data, measure, rows) => {
  $("modeNetwork").click();
  if ($("netMeasure").value !== measure) choose("netMeasure", measure);
  if ($("netData").value !== data) choose("netData", data);
  $("netTableBody").replaceChildren();
  rows.forEach(values => {
    $("netAddRow").click();
    const inputs = $("netTableBody").lastElementChild.querySelectorAll("input");
    values.forEach((v, i) => { inputs[i].value = String(v ?? ""); });
  });
  choose("netReference", $("netReference").value);               // checks the table at once, so that the menu has the treatments
};
export const fillNetwork = (measure, rows) => typeNetwork("arms", measure, rows);
export const fillEffects = (measure, rows) => typeNetwork("effects", measure, rows);
export const removeTag = (containerId, name) => [...$(containerId).children].find(tag => tag.textContent.includes(name)).querySelector("button").click();
export const upload = async (inputId, name, text) => {
  Object.defineProperty($(inputId), "files", { configurable: true, value: [new window.File([text], name)] });
  const read = new Promise(r => { fileRead = r; });
  fire($(inputId), "change");
  await read;
};

// ── Runs and output ──────────────────────────────────────────────────────────
export const run = async () => { $("run").click(); await until("run", () => !$("run").disabled); };
// What a download button saves, as text
export const download = async buttonId => {
  await until(buttonId, () => !$(buttonId).disabled);
  downloads.length = 0;
  $(buttonId).click();
  await until(`download by ${buttonId}`, () => downloads.length);
  return Buffer.from(await downloads[0].arrayBuffer()).toString("utf8");   // text() would drop a BOM
};
export const report = () => download("exportReportHTML");
const oneLine = s => s.replace(/\s+/g, " ").trim();
export const screenText = id => oneLine($(id).textContent);
// Text of the reports, with " | " after each cell and paragraph
export const htmlText = html => {
  const div = document.createElement("div");
  div.innerHTML = html.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, "").replace(/<\/(td|th|p|h\d)>/g, " | </$1>");
  return oneLine(div.textContent);
};
export const wordText = async () => {
  const div = document.createElement("div");
  div.innerHTML = (await download("exportReportDOCX")).replace(/<\/w:p>/g, " | ").replace(/<\/?w:[^>]*>/g, "");
  return oneLine(div.textContent);
};
// The plots under a heading of the HTML report
export const reportPlots = (html, heading) => {
  const h2 = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].find(m => m[1].replace(/<[^>]*>/g, "") === heading);   // a symbol in it has a tag of its own
  const start = h2?.index ?? -1, div = document.createElement("div");
  if (start < 0) return [];
  div.innerHTML = html.slice(start, html.indexOf("</section>", start));
  return [...div.querySelectorAll("svg")];
};

// ── Results ──────────────────────────────────────────────────────────────────
let pass = 0, fail = 0;
export const chk = (label, ok, got) => {
  console.log(`  ${ok ? "✅" : "❌"} ${label}${!ok && got !== undefined ? `\n       got: ${got}` : ""}`);
  ok ? pass++ : fail++;
};
export const finish = what => {
  console.log(`\n${fail ? "FAILED" : "PASSED"} ${pass}/${pass + fail} ${what}`);
  process.exit(fail ? 1 : 0);
};
