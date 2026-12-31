// =============================================================================
// run-ui-network.mjs — Network mode: its table, settings, messages, files and run
//
//   node js/tests/harness/run-ui-network.mjs        (also part of run_tests.mjs, as its own process)
//
// The calculation itself is compared with R in run-network.mjs. Here: the numbers of a run are those that R has for the same data, so
// what is typed reaches the calculation as it should. Expected values are from js/tests/crosscheck_network.json, which R wrote.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fillNetwork, upload, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { networkState } from "../../ui/ui-network.js";
import { networkExample } from "../../ui/network-examples.js";
import { networkLeagueData } from "../../io/sections.js";

const REF = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url)));
const dataOf = name => { const { rows } = REF.networks.find(n => n.name === name); return keys => rows.study.map((_, i) => keys.map(k => rows[k][i])); };
const COUNTS = ["study", "treatment", "events", "n"], MEANS = ["study", "treatment", "mean", "sd", "n"], RATES = ["study", "treatment", "events", "time"];
const dogliotti = dataOf("Dogliotti 2014")(COUNTS), senn = dataOf("Senn 2013")(MEANS), fat = dataOf("dietaryfat")(RATES);
const inputs = i => [...$("netTableBody").rows[i].querySelectorAll("input")];
const table = () => [...$("netTableBody").rows].filter(r => !r.classList.contains("row-pending-delete")).map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|"));
const input = el => el.dispatchEvent(new window.Event("input", { bubbles: true }));
const check = () => choose("netReference", $("netReference").value);                // its messages at once, without the wait after typing
const messages = kind => [...$("netValidationWarnings").querySelectorAll(kind ? `.validation-block--${kind}` : ".validation-block")].map(b => b.textContent.replace(/\s+/g, " ").trim()).join(" ");
const options = () => [...$("netReference").options].map(o => o.textContent);
const undo = () => $("undoToastBtn").click();
const csv = text => upload("csvFile", "data.csv", text);
const preview = () => screenText("importPreview");
const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, ""));
const load = s => upload("sessionFile", "s.json", JSON.stringify(s));
const near = (a, b) => Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b));
// The result of the last run beside that of R: τ², every comparison and its SE, P-scores
const differs = (name, measure, method = "REML") => {
  const last = networkState.last, ref = REF.analyses.find(a => a.network === name && a.measure === measure), fit = ref?.fits[method];
  if (!last || !fit) return `run ${!!last}, R ${!!fit}`;
  const at = ref.treatments.map(t => last.res.treatments.indexOf(t)), wrong = [];
  if (!near(last.res.tau2, fit.tau2)) wrong.push(`τ² ${last.res.tau2}, R ${fit.tau2}`);
  let p = 0;
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++, p++) {
    const est = last.res.est[at[i]][at[j]], se = last.res.se[at[i]][at[j]];
    if (!near(Math.abs(est), Math.abs(fit.est[p])) || !near(se, fit.se[p])) wrong.push(`${ref.treatments[i]} / ${ref.treatments[j]}: ${est} (${se}), R ${fit.est[p]} (${fit.se[p]})`);
  }
  if (p !== fit.est.length) wrong.push(`${p} comparisons, R ${fit.est.length}`);
  return wrong.slice(0, 3).join("; ");
};

console.log("--- The example data ---");
for (const [measures, want] of [[["OR", "RR", "RD"], dogliotti], [["MD", "SMD"], senn]]) for (const m of measures)
  chk(`${m}: the data as in R`, JSON.stringify(networkExample(m).map(Object.values)) === JSON.stringify(want));
chk("IRR has none", !networkExample("IRR").length);
$("modeNetwork").click();
chk("not on the page by themselves: one empty row, and what to do", table().join() === "|||" && screenText("netValidationWarnings") === "Type one row per study and treatment, or import a CSV file. Then click Run.", `${table()} ${screenText("netValidationWarnings")}`);

console.log("--- A run ---");
fillNetwork("OR", dogliotti);
await run();
chk("Dogliotti, OR: as in R", !differs("Dogliotti 2014", "OR"), differs("Dogliotti 2014", "OR"));
chk("the summary: studies, treatments, τ²", /19 studies · 8 treatments · τ² = 0\.023 \(REML\)/.test(screenText("networkSummary")), screenText("networkSummary"));
chk("without a direction no ranking, and the reason", networkState.last.ranking === null && screenText("networkSummary").includes("The treatments are not ranked. Choose under Better"), screenText("networkSummary"));
chk("only the results of this mode are shown", $("networkSection").style.display === "" && $("results").innerHTML === "" && [...document.querySelectorAll("[data-results-of]:not([data-results-of=network])")].every(el => el.style.display === "none"));
chk("all three reports are offered", ["exportReportHTML", "exportReportPDF", "exportReportDOCX"].every(id => !$(id).disabled && !$(id).title));
chk("the study without events is left out, with the reason", messages("warning").includes("WASPO, 2007: no arm has events, so the study says nothing about the odds ratio. This study is left out."), messages());
chk("  and the run keeps that message as plain text", networkState.last.messages.length === 1 && networkState.last.messages[0].startsWith("WASPO, 2007:"), networkState.last.messages.join());
const { arms, inconsistency, reference, mode, measure, alpha, res } = networkState.last;
chk("what the next steps need is there", mode === "network" && measure === "OR" && alpha === 0.05 && arms.arms.length === 44 && inconsistency.comparisons.length > 0 && res.treatments[reference] === dogliotti[0][1]);
const { funnel } = networkState.last, funnelR = REF.analyses.find(a => a.network === "Dogliotti 2014" && a.measure === "OR").funnel.tests.reference;
chk("  and the funnel plot with the reference, its test as in R", funnel.choice === "reference" && funnel.reference === reference && funnel.points.length === funnelR.points && ["est", "se", "t", "df", "p"].every(f => near(funnel.test[f], funnelR[f])), JSON.stringify(funnel.test));
choose("netDirection", "small"); await run();
const small = networkState.last.ranking.ranking;
choose("netDirection", "large"); await run();
const large = networkState.last.ranking.ranking;
chk("with a direction there is a ranking, and the other one turns it round", small.length === 8 && small.every(({ treatment, score }) => near(large.find(r => r.treatment === treatment).score, 1 - score)) && screenText("networkSummary").includes("large values are better"), JSON.stringify(large));
const P = REF.analyses.find(a => a.network === "Dogliotti 2014" && a.measure === "OR"), scores = small.map(({ treatment, score }) => [networkState.last.res.treatments[treatment], score]);
chk("the P-scores as in R", scores.every(([t, s]) => { const r = P.fits.REML.pscore[P.treatments.indexOf(t)]; return near(s, r); }), JSON.stringify(scores));
fillNetwork("MD", senn); await run();
chk("Senn, MD: as in R", !differs("Senn 2013", "MD"), differs("Senn 2013", "MD"));
choose("netMeasure", "SMD"); await run();
chk("  the same rows as SMD", !differs("Senn 2013", "SMD"), differs("Senn 2013", "SMD"));
fillNetwork("IRR", fat); await run();
chk("dietary fat, IRR: as in R", !differs("dietaryfat", "IRR"), differs("dietaryfat", "IRR"));
input(inputs(0)[2]);
await until("stale banner", () => $("staleBanner").style.display === "block");
chk("a change marks the results as out of date", screenText("inputStaleBadge").startsWith("Results out of date"));

console.log("--- The measure and its columns ---");
const heads = () => [...$("netTableHead").cells].map(c => c.textContent).slice(0, -1).join();
fillNetwork("MD", senn.slice(0, 4));
chk("means", heads() === "Study,Treatment,Mean,SD,n", heads());
choose("netMeasure", "OR");
chk("odds ratio: n stays, the other columns are new", heads() === "Study,Treatment,Events,n" && table()[0] === [senn[0][0], senn[0][1], "", senn[0][4]].join("|"), `${heads()} ${table()[0]}`);
chk("  the values that have no column are kept, with a message", /Values typed under Mean and SD are not used by this measure\. They are kept, and come back with a measure that has these columns\./.test(messages()), messages());
const kept = await session();
choose("netMeasure", "SMD");
chk("  and come back", table()[0] === senn[0].join("|"), table()[0]);
await load(kept); choose("netMeasure", "MD");
chk("  also from a session", table()[0] === senn[0].join("|"), table()[0]);

console.log("--- The reference treatment ---");
const three = [["A", "x", 5, 50], ["A", "y", 8, 50], ["B", "y", 9, 60], ["B", "z", 4, 60], ["C", "x", 6, 40], ["C", "z", 7, 40]];
fillNetwork("OR", three);
chk("the menu has the treatments, and the first one by itself", options().join() === "x (first in the table),x,y,z", options().join());
choose("netReference", "z"); await run();
chk("a chosen one is used", networkState.last.res.treatments[networkState.last.reference] === "z");
const before = JSON.stringify(networkState.last.res);
choose("netReference", ""); await run();
chk("  which changes no result", JSON.stringify(networkState.last.res) === before);
choose("netReference", "z");
for (const i of [3, 5]) { inputs(i)[1].value = "w"; }
input(inputs(3)[1]);
await until("the check after typing", () => messages().includes("reference"));
chk("if it disappears: a message, and it stays in the menu", messages().includes("The reference treatment “z” is not in the table. The results use “x” instead, until you choose another one.") && options().at(-1) === "z (not in the table)" && $("netReference").value === "z", `${messages()} / ${options()}`);
await run();
chk("  the run says so too", networkState.last.res.treatments[networkState.last.reference] === "x" && networkState.last.messages.some(m => m.includes("“z”")) && screenText("networkSummary").includes("Reference treatment: x"), networkState.last.messages.join());
for (const i of [3, 5]) inputs(i)[1].value = "z";
check();
chk("  and it is used again when it is back", messages() === "" && options().join() === "x (first in the table),x,y,z" && $("netReference").value === "z", messages());
choose("netReference", "");

console.log("--- Messages ---");
// [what, measure, rows, kind of message, text, are there results?]
const CASES = [
  ["a number that is no number", "OR", [...three, ["D", "x", "five", 50], ["D", "y", 4, 40]], "warning", /D \/ x: .*“five”.*This row is left out\./, true],
  ["a missing number", "OR", [...three, ["D", "x", "", 50], ["D", "y", 4, 40]], "warning", /D \/ x: .*Events is missing.*This row is left out\..*D: a comparison needs two arms with complete data\. This study is left out\./, true],
  ["more events than participants", "OR", [...three, ["D", "x", 60, 50]], "warning", /D \/ x: .*Events cannot exceed n/, true],
  ["a row without a study", "OR", [...three, ["", "x", 5, 50]], "warning", /Row 7: Study is missing/, true],
  ["a row without a treatment", "OR", [...three, ["D", "", 5, 50]], "warning", /D: Treatment is missing/, true],
  ["a decimal comma, as in the other tables", "OR", [...three, ["D", "x", "5,5", 50]], "warning", /D \/ x: Events: “5,5” is not a number \(use a decimal point\)\. This row is left out\./, true],
  ["a treatment twice in a study", "OR", [...three, ["B", "z", 5, 50]], "error", /B: more than one row with the treatment “z”\. A study can have only one arm per treatment\./, false],
  ["  also with spaces around the name", "OR", [...three, ["B", " z ", 5, 50]], "error", /B: more than one row with the treatment “z”/, false],
  ["names that differ in capitals", "OR", [...three, ["D", "X", 5, 50], ["D", "y", 4, 40]], "warning", /“x” and “X” are read as different treatments, but the names differ only in capitals or spaces/, true],
  ["names that differ in spaces", "OR", [["A", "drug a", 5, 50], ["A", "y", 8, 50], ["B", "druga", 9, 60], ["B", "y", 4, 60]], "warning", /“drug a” and “druga” are read as different treatments/, true],
  ["study names that differ in capitals", "OR", [...three, ["d", "x", 5, 50], ["D", "y", 4, 40]], "warning", /“d” and “D” are read as different studies/, true],
  ["a treatment that vanishes", "OR", [...three, ["D", "q", 5, 50]], "warning", /Not in the network, because no study that is used has it: q\./, true],
  ["everybody has the event", "OR", [...three, ["D", "x", 50, 50], ["D", "y", 40, 40]], "warning", /D: in every arm all participants have the event, so the study says nothing about the odds ratio/, true],
  ["a zero cell", "OR", [...three, ["D", "x", 0, 50], ["D", "y", 4, 40]], "warning", /In an arm nobody or everybody has the event, so 0\.5 is added .*: D\./, true],
  ["a zero cell with person-time", "IRR", [["A", "x", 0, 50], ["A", "y", 8, 50], ["B", "y", 9, 60], ["B", "z", 4, 60]], "warning", /An arm has no events, so 0\.5 is added to the events of all arms: A\./, true],
  ["two treatments", "OR", three.slice(0, 2), "warning", /The network has only two treatments, so this is an ordinary meta-analysis/, true],
  ["one arm", "OR", three.slice(0, 1), "error", /./, false],
  ["separate parts", "OR", [...three, ["D", "p", 5, 50], ["D", "q", 4, 40]], "error", /p.*q/, false],
  ["only studies without events", "OR", [["A", "x", 0, 50], ["A", "y", 0, 50]], "error", /No study can be used, for the reasons given below\./, false],
];
for (const [what, m, rows, kind, text, works] of CASES) {
  fillNetwork(m, rows);
  const live = messages(kind);
  await run();
  chk(`${what}: said while typing and by the run, ${works ? "with" : "without"} results`, text.test(live) && messages(kind) === live && !!networkState.last === works
    && (works || (screenText("inputStaleBadge") === "No results: see the messages below the table." && $("toggleResults").disabled)), `${live} / ${messages(kind)} / results ${!!networkState.last}`);
}
fillNetwork("OR", [["A", "x", "five", 50], ["A", "y", 8, 50]]);
chk("a wrong cell is marked, the right ones are not", inputs(0).map(i => i.classList.contains("input-error")).join() === "false,false,true,false" && $("netTableBody").rows[0].classList.contains("row-error"));
fillNetwork("OR", [["<img src=x onerror=1>", "<b>x</b>", 5, 50], ["<img src=x onerror=1>", "<B>X</B>", 5, 50], ["B", "<b>x</b>", 5, 50]]); await run();
chk("names are shown as text, never as markup", !document.querySelector("#netTableWrap img, #netTableWrap b, #networkSection img, #networkSection b, #netReference b") && messages().includes("<b>x</b>"), messages());

console.log("--- Rows ---");
fillNetwork("OR", three);
const key = (el, k) => el.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, altKey: true, bubbles: true, cancelable: true }));
key(inputs(0)[0], "ArrowDown");
chk("Alt+↓ moves a row, and with it the first treatment", table()[1] === three[0].join("|") && options()[0] === "y (first in the table)", `${table().slice(0, 2)} ${options()[0]}`);
key(inputs(1)[0], "ArrowUp");
$("netTableBody").rows[0].querySelector(".remove-btn").click();
chk("a deleted row is gone at once", table().length === 5 && (await session()).network.rows.length === 5 && messages("warning").includes("A: a comparison needs two arms"), messages());
undo();
chk("  and Undo brings it back", table().join() === three.map(r => r.join("|")).join() && messages() === "", messages());
$("netTableBody").rows[0].querySelector(".remove-btn").click(); await run();
chk("  a run leaves it out", networkState.last.res.k === 2);
fillNetwork("OR", three);
$("netTableBody").rows[2].querySelector(".clear-btn").click();
chk("a cleared row is empty", table()[2] === "|||");
undo();
chk("  and Undo fills it again", table()[2] === three[2].join("|"), table()[2]);
fillNetwork("OR", three.slice(0, 1));
$("netTableBody").rows[0].querySelector(".remove-btn").click();
chk("the last row stays", table().length === 1);
fillNetwork("OR", three);
await new Promise(r => setTimeout(r, 50));                                          // the names follow the table
const unnamed = [...$("netTableBody").querySelectorAll("input, button")].filter(el => !el.getAttribute("aria-label"));
const named = [inputs(1)[2], $("netTableBody").rows[1].querySelector(".remove-btn")].map(el => el.getAttribute("aria-label"));
chk("every cell and button has a name that says which row it is in", !unnamed.length && named.every(n => n.includes("A") && n.includes("y")) && named[1].startsWith("Remove arm"), named.join(" / "));

console.log("--- CSV files ---");
const roundTrip = async (label, m, rows) => {
  fillNetwork(m, rows);
  const shown = table().join("\n"), file = await download("export");
  $("netTableBody").replaceChildren();
  await csv(file);
  const target = $("previewImport").textContent;
  $("previewImport").click();
  chk(`${label}: the exported file gives the same table`, table().join("\n") === shown && $("netMeasure").value === m && target === "Import to Network Table", `${target} ${table().slice(0, 3)}`);
};
await roundTrip("Dogliotti", "RR", dogliotti);
await roundTrip("Senn", "SMD", senn);
await roundTrip("person-time", "IRR", fat);
await roundTrip("awkward names, and cells that are no numbers", "OR", [['a "b"; c', "1,5", 5, 50], ['a "b"; c', "2,5", "five", ""], ["", "-x\ty", "", 3]]);
await csv("Trial,Study,Treatment,Events,N,Country\n1,A,x,5,50,NL\n1,A,y,6,50,BE\n");
chk("the preview: fits the table, with the measure, and what is not imported", preview().includes("fits the Network table, measure OR") && preview().includes("Not imported, because Network mode does not use them: Trial, Country."), preview());
chk("  without a menu for an effect type", document.querySelector(".preview-type-label").style.display === "none");
$("previewImport").click();
chk("  the columns in any order, and their names in capitals", table().join() === "A|x|5|50,A|y|6|50", table().join());
chk("  the import can be undone", (undo(), table().length === 3), table().join());
await csv("study;treat;mean;sd;n\nMüller;1,5;0,5;1,1;20\nMüller;2,5;0,7;1,2;21\n");
$("previewImport").click();
chk("decimal commas, but not in the names of treatments, and another measure", table().join(" ") === "Müller|1,5|0.5|1.1|20 Müller|2,5|0.7|1.2|21" && $("netMeasure").value === "MD", `${table().join(" ")} ${$("netMeasure").value}`);
// The same names in another mode are moderators, whose decimal commas count: a dose must not become a category
const doses = "study;yi;vi;arm;events;n\n" + [["0,5", "0,5"], ["0,2", "1,5"], ["0,4", "2,5"], ["0,1", "0,5"]].map(([yi, arm], i) => `S${i};${yi};0,04;${arm};5;50\n`).join("");
const doseColumn = () => [...document.querySelectorAll('#inputTable input[data-mod="arm"]')].map(i => i.value).join();
for (const first of ["modeStandard", "modeNetwork"]) {
  $("modeNetwork").click(); $(first).click();
  await csv(doses);
  if (first === "modeNetwork") {
    chk("the arms of a file in Network mode are names", preview().includes("2,5"), preview());
    $("modeStandard").click();                               // while the preview is open
  }
  chk(`a file with doses, opened in ${$(first).textContent} mode, for the Standard table: numbers in the preview`, preview().includes("2.5") && !preview().includes("2,5"), preview());
  $("previewImport").click();
  chk("  and in the table", doseColumn() === "0.5,1.5,2.5,0.5", doseColumn());
}
$("modeStandard").click();
await csv(doses);
$("modeNetwork").click();
chk("  names again after a change to Network mode", preview().includes("2,5"), preview());
$("previewCancel").click();
const networkFile = "study,treatment,events,n\nA,x,5,50\nA,y,6,50\n";
for (const other of ["modeStandard", "modeMultivariate"]) {
  $(other).click();
  await csv(networkFile);
  chk(`in ${$(other).textContent} mode: a hint to change the mode, and the file goes to the Standard table`, $("previewNetworkHint").style.display === "" && $("previewImport").textContent === "Import to Standard Table", $("previewImport").textContent);
  $("modeNetwork").click();
  chk("  after the change it goes to the Network table", $("previewNetworkHint").style.display === "none" && $("previewImport").textContent === "Import to Network Table");
  $("previewCancel").click();
}
await csv("Study,yi,vi\na,0.1,0.04\nb,0.5,0.05\n");
chk("a file that does not fit: which columns are needed, and that it goes to the Standard table", preview().includes("does not fit the Network table") && preview().includes("study, treatment, and events and n") && $("previewImport").textContent === "Import to Standard Table", preview());
$("previewCancel").click();
await csv("study_id,outcome_id,yi,vi\na,o,0.1,0.04\n");
chk("so does one for Multivariate mode", $("previewMvHint").style.display === "" && $("previewImport").textContent === "Import to Standard Table");
$("previewCancel").click();

console.log("--- The tables on the screen, against R ---");
const R = (network, measure) => REF.analyses.find(a => a.network === network && a.measure === measure);
const AREAS = ["networkSummary", "networkEstimates", "netLeague", "netRanking", "netInconsistency", "netStudies"];
const allText = () => AREAS.map(screenText).join(" ");
// The n-th table of an area as texts
const shownTable = (id, n = 0) => {
  const t = $(id).querySelectorAll("table")[n];
  return t ? { head: [...t.tHead.rows[0].cells].map(c => c.textContent), rows: [...t.tBodies[0].rows].map(r => [...r.cells].map(c => c.textContent)) } : { head: [], rows: [] };
};
// Is this what R's x looks like? As many decimals as the app promises, and within half a unit of the last one (and R's own accuracy)
const agrees = (shown, x, digits = 3) => {
  if (x === null || Number.isNaN(x)) return shown === "—";
  const power = /^(-?\d\.\d\d)\u00a0×\u00a010(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(shown);      // 2.58 × 10⁻⁷: three significant digits
  if (power) {
    const exponent = (power[2] ? -1 : 1) * Number([...power[3]].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).join(""));
    return Math.abs(Number(power[1]) - x / 10 ** exponent) <= 0.005 + 1e-6 * Math.abs(x / 10 ** exponent);
  }
  if (shown === "< .001") return x < 0.001 + 1e-9;
  if (shown === "> .999") return x > 0.999;
  const m = /^-?\d*\.?(\d*)%?$/.exec(shown);
  return !!m && m[1].length >= (shown.endsWith("%") ? 1 : digits) && Math.abs(parseFloat(shown) - x) <= 0.5 * 10 ** -m[1].length + 1e-6 * Math.max(1, Math.abs(x));
};
// The numbers of "0.831 [0.496, 1.390]", of a cell or of several
const parts = (...cells) => cells.join(" ").replace(/[[\]]/g, "").split(/,? /).filter(Boolean);
const all = (cells, values) => { const shown = parts(...cells); return shown.length === values.length && shown.every((s, i) => agrees(s, values[i])); };
const wrongList = list => list.slice(0, 4).join("; ");

// "0.100, 95% CI [0.042, 0.255]" after `before` (and `after`, between the number and its interval): are the number and the limits R's?
const withInterval = (text, before, after, level, values, digits) => {
  const m = text.match(new RegExp(`${before}([^,|(]+?)${after}, ${level}% CI \\[([^,\\]]+), ([^\\]]+)\\]`));
  return !!m && m.slice(1).every((shown, i) => agrees(shown, values[i], digits));
};

// What R has for one comparison, a − b, by names. ci: the limits of each interval, "normal" or "t" with the quantile of the file
function inR(ref, { method = "REML", level = 95, t = false } = {}) {
  const fit = ref.fits[method], at = name => ref.treatments.indexOf(name), n = ref.treatments.length;
  const pair = (a, b) => { const [i, j] = [at(a), at(b)].sort((x, y) => x - y); return { p: ref.pairs.a.findIndex((x, p) => x === i && ref.pairs.b[p] === j), sign: at(a) < at(b) ? 1 : -1 }; };
  const limits = fit[level === 95 ? "ci" : `ci${level}`];
  const crit = (limits[t ? "t" : "normal"][1][0] + fit.est[0]) / fit.se[0];            // of the first treatment against the first other one
  return {
    fit, crit, at, n,
    est: (a, b) => { const { p, sign } = pair(a, b); return sign * fit.est[p]; },
    se: (a, b) => fit.se[pair(a, b).p],
    k: (a, b) => ref.pairs.k[pair(a, b).p],
    pair, limits,
  };
}
const RATIO = new Set(["OR", "RR", "IRR"]);

// Every table of the screen against R. settings: of the run; reference: a name. The file has the splits for REML and DL only: for the others, the
// direct estimates are not compared
function checkScreen(network, measure, { method = "REML", level = 95, t = false, better = "small", reference }) {
  const ref = R(network, measure), r = inR(ref, { method, level, t }), back = RATIO.has(measure) ? Math.exp : x => x, names = ref.treatments;
  const what = `${network}, ${measure}, ${method}, ${level}% ${t ? "t" : "z"}, ${better}`;
  const scores = (t ? r.fit.pscoreT : r.fit.pscore).map(s => better === "small" ? s : 1 - s);
  const order = better ? names.map((_, i) => i).sort((a, b) => scores[b] - scores[a]).map(i => names[i]) : networkState.last.res.treatments;
  const wrong = [];
  const note = (where, got) => wrong.push(`${where}: ${got}`);

  // Summary
  const summary = screenText("networkSummary"), line = label => (summary.match(new RegExp(`${label}: (.*?)(?= (?:[A-Z]|I²|Q|τ)[^:]*:|$)`)) ?? [])[1] ?? "";
  const tau2 = r.fit.tau2, head = summary.match(/(\d+) stud(?:y|ies) · (\d+) treatments · (?:τ² = (\S+) \((\w+)\)|(τ² cannot be estimated))/);
  if (!head || +head[1] !== ref.k || +head[2] !== r.n || (ref.df > 0 ? !agrees(head[3] ?? "", tau2) || head[4] !== method : !head[5])) note("headline", summary.slice(0, 120));
  if (ref.df > 0) {
    // With their intervals, which are the same for every estimator: τ² stands above the rows
    if (!withInterval(summary, "τ² = ", ` \\(${method}\\)`, level, [tau2, ...ref.interval.tau2[level]])) note("interval of τ²", summary.slice(0, 160));
    if (!withInterval(summary, "I²: ", "", level, [r.fit.I2, ...ref.interval.I2[level]], 1)) note("I² and its interval", line("I²"));
    if (!agrees(line("τ").split(" ")[0], Math.sqrt(tau2))) note("τ", line("τ"));
    const q = summary.match(/Q \(heterogeneity and inconsistency\): (\S+) \(df = (\d+)\), p ([=<>]) (\S+)/);
    if (!q || !agrees(q[1], ref.Q.total.Q) || +q[2] !== ref.Q.total.df || !agrees(q[3] === "=" ? q[4] : `${q[3]} ${q[4]}`, ref.Q.total.p)) note("Q", q?.[0]);
  }
  if (!summary.includes(`Designs: ${ref.designs.length}`)) note("designs", summary);
  if (!summary.includes(`Comparisons with direct evidence: ${ref.pairs.k.filter(Boolean).length} of ${r.n * (r.n - 1) / 2}`)) note("direct comparisons", summary);

  // Estimates against the reference
  const estimates = shownTable("networkEstimates");
  const others = order.filter(x => x !== reference);
  if (estimates.rows.map(x => x[0]).join() !== others.map(x => `${x} vs ${reference}`).join()) note("estimates, order", estimates.rows.map(x => x[0]));
  if (estimates.head[3] !== `${level}% CI`) note("estimates, header", estimates.head);
  estimates.rows.forEach(([, k, est, ci, p, pi], i) => {
    const a = others[i], e = r.est(a, reference), se = r.se(a, reference), lo = e - r.crit * se, hi = e + r.crit * se;
    const pValue = reference === names[0] ? r.limits === r.fit.ci ? r.fit.ci[t ? "pT" : "p"][r.at(a) - 1] : null : null;
    if (+k !== r.k(a, reference) || !all([est, ci], [back(e), back(lo), back(hi)])) note(`estimate ${a}`, `${k} ${est} ${ci}, R ${back(e)} ${back(lo)} ${back(hi)}`);
    if (pValue !== null && !agrees(p, pValue)) note(`p ${a}`, `${p}, R ${pValue}`);
    if (reference === names[0]) {                             // the file has the limits against the first treatment
      const j = r.at(a) - 1, L = r.limits[t ? "t" : "normal"], P = r.limits.prediction;
      if (!all([ci], [back(L[0][j]), back(L[1][j])])) note(`CI in R ${a}`, `${ci}, R ${back(L[0][j])} ${back(L[1][j])}`);
      if (ref.df > 0 ? !all([pi], [back(P[0][j]), back(P[1][j])]) : pi !== "—") note(`PI ${a}`, `${pi}, R ${back(P?.[0][j])} ${back(P?.[1][j])}`);
    }
  });

  // League table: names, then both triangles
  const league = shownTable("netLeague"), split = ref.splits[method];
  if (league.head.slice(1).join() !== order.join() || league.rows.map(x => x[0]).join() !== order.join()) note("league, order", league.head);
  const directOf = (a, b) => {                              // a − b from the studies of both, or null
    const { p, sign } = r.pair(a, b), i = ref.splits.direct.indexOf(p);
    return i < 0 ? null : { est: split && sign * split.dir[i], se: split?.seDir[i], i, sign };
  };
  league.rows.forEach((row, i) => order.forEach((column, j) => {
    const shown = row[j + 1], own = order[i];
    if (i === j) { if (shown !== own) note("league, diagonal", shown); return; }
    if (i > j) {                                              // the column treatment against the row treatment
      const e = r.est(column, own), se = r.se(column, own);
      if (!all([shown], [back(e), back(e - r.crit * se), back(e + r.crit * se)])) note(`league ${own} / ${column}`, `${shown}, R ${back(e)}`);
    } else {                                                  // the row treatment against the column treatment, direct
      const d = directOf(own, column);
      if (d && !split) return;
      if (d ? !all([shown], [back(d.est), back(d.est - r.crit * d.se), back(d.est + r.crit * d.se)]) : shown !== "—") note(`league ${own} / ${column}, direct`, `${shown}, R ${d && back(d.est)}`);
    }
  }));

  // Ranking
  const ranking = shownTable("netRanking");
  if (!better) { if (ranking.rows.length) note("ranking", "there is one"); }
  else if (ranking.rows.map(x => x[1]).join() !== order.join() || !ranking.rows.every(([rank, name, score], i) => +rank === i + 1 && agrees(score, scores[r.at(name)]))) note("P-scores", JSON.stringify(ranking.rows));

  // Heterogeneity and inconsistency
  const tests = shownTable("netInconsistency").rows, Q = [ref.Q.total, ref.Q.within, ref.Q.between, ref.Q.random];
  tests.forEach(([source, q, df, p], i) => {
    const none = !Q[i].df;
    if (+df !== Q[i].df || (none ? q !== "—" || p !== "—" : !agrees(q, Q[i].Q) || !agrees(p, Q[i].p))) note(source, `${q} ${df} ${p}, R ${Q[i].Q} ${Q[i].df} ${Q[i].p}`);
  });
  if (tests.length !== 4) note("tests", tests.length);
  if (ref.Q.within.df > 0 && ref.Q.between.df > 0) {
    const said = screenText("netInconsistency").match(/τ² = (\S+) within designs/)?.[1];
    if (!said || !agrees(said, ref.Q.random.tau2)) note("τ² within designs", said);
  }

  // Direct against indirect evidence
  const rows = shownTable("netInconsistency", 1).rows;
  if (rows.length !== ref.splits.direct.length) note("split, rows", `${rows.length}, R ${ref.splits.direct.length}`);
  for (const [label, k, direct, indirect, network_, share, diff, ci, p] of split ? rows : []) {
    const [a, b] = label.replace(/\s[ᵃᵇᶜ]$/, "").split(" vs "), d = directOf(a, b), mark = /\s[ᵃᵇᶜ]$/.test(label);
    if (!d) { note("split", `${label} not in R`); continue; }
    const { p: at } = r.pair(a, b), tested = ref.splits.tested[d.i] && !ref.splits.noIndirect.includes(at), se = r.se(a, b);
    const diffR = tested ? d.sign * split.diff[d.i] : NaN, seDiff = split.seDiff[d.i];
    const shareR = !ref.splits.tested[d.i] ? NaN : 100 * (se / split.seDir[d.i]) ** 2;
    const bad = [+k !== r.k(a, b), !agrees(direct, back(d.est)), !agrees(network_, back(r.est(a, b))), !agrees(indirect, tested ? back(d.sign * split.ind[d.i]) : NaN),
      ref.splits.tested[d.i] ? !agrees(share, shareR, 1) : share !== "—", !agrees(diff, tested ? back(diffR) : NaN), tested ? !all([ci], [back(diffR - r.crit * seDiff), back(diffR + r.crit * seDiff)]) : ci !== "—",
      !agrees(p, tested ? split[t ? "pT" : "p"][d.i] : NaN), mark === tested].findIndex(x => x);
    if (bad >= 0) note(`split ${label}, field ${bad}`, [k, direct, indirect, network_, share, diff, ci, p].join(" | "));
  }

  // Studies
  const studies = shownTable("netStudies"), source = REF.networks.find(n => n.name === network).rows;
  const inputs = measure === "IRR" ? ["events", "time"] : measure === "MD" || measure === "SMD" ? ["mean", "sd", "n"] : ["events", "n"];
  const at = (study, treatment) => source.study.findIndex((s, i) => s === study && source.treatment[i] === treatment);
  let first;
  const z = inR(ref, { method, level }).crit;                        // single studies: the normal distribution
  for (const cells of studies.rows) {
    const study = cells[0].replace(/ \*$/, ""), treatment = cells[1], i = at(study, treatment), effect = cells.at(-2), ci = cells.at(-1);
    if (i < 0 || !inputs.every((key, c) => cells[2 + c] === String(source[key][i]))) { note("study row", cells.join(" | ")); continue; }
    if (effect === "—") { first = { study, i }; continue; }
    let y, v;
    if (measure === "SMD") {
      const own = ref.smd.find(s => s.study === study), order_ = source.study.map((s, j) => s === study ? j : -1).filter(j => j >= 0), c = order_.indexOf(i) - 1;
      y = own.yi[c]; v = own.V[c][c] ?? own.V[c * own.yi.length + c];
    } else { y = ref.arms.yi[i] - ref.arms.yi[first.i]; v = ref.arms.vi[i] + ref.arms.vi[first.i]; }
    if (first.study !== study || !all([effect, ci], [back(y), back(y - z * Math.sqrt(v)), back(y + z * Math.sqrt(v))])) note("study effect", `${cells.join(" | ")}, R ${back(y)}`);
    if (cells[0].endsWith(" *") !== (ref.zero ?? []).includes(study)) note("zero mark", cells[0]);
  }
  const usedRows = source.study.filter(s => !(ref.leftOut ?? []).some(l => l.study === s)).length;
  if (studies.rows.length !== usedRows) note("study rows", `${studies.rows.length}, R ${usedRows}`);

  const words = AREAS.map(id => $(id).innerHTML.replace(/<[^>]*>/g, " ") + [...$(id).querySelectorAll("*")].map(e => [...e.attributes].map(x => x.value).join(" ")).join(" ")).join(" ");
  const bad = words.match(/undefined|\bNaN\b|\[object/)?.[0];
  if (bad) note("text", bad);
  chk(`${what}: every table as in R`, !wrong.length, wrongList(wrong));
}

// Runs a published or special network of the file and compares the screen with R. Without `reference`: the first treatment by name, against which the file has its limits
async function compare(network, measure, settings = {}) {
  const { method = "REML", level = 95, t = false, better = "small", reference = R(network, measure).treatments[0] } = settings;
  const keys = measure === "IRR" ? RATES : measure === "MD" || measure === "SMD" ? MEANS : COUNTS;
  fillNetwork(measure, dataOf(network)(keys));
  choose("netMethod", method); choose("netCiMethod", t ? "t" : "normal"); choose("netCiLevel", String(level)); choose("netDirection", better); choose("netReference", reference);
  await run();
  checkScreen(network, measure, { method, level, t, better, reference });
}

for (const level of [95, 90, 99]) for (const t of [false, true]) await compare("Dogliotti 2014", "OR", { level, t });
await compare("Dogliotti 2014", "OR", { better: "large" });
await compare("Dogliotti 2014", "OR", { better: "" });
await compare("Dogliotti 2014", "OR", { reference: "Placebo/Control" });
await compare("Senn 2013", "MD"); await compare("Senn 2013", "SMD", { level: 99, t: true });
await compare("Stowe 2010", "MD", { level: 90, reference: "Placebo" });
await compare("dietaryfat", "IRR", { level: 90, t: true });                        // with a comparison without indirect evidence
await compare("Dogliotti 2014", "RR", { method: "ML" }); await compare("Dogliotti 2014", "RD", { method: "DL", better: "large" });

console.log("--- Another reference ---");
{
  const names = R("Dogliotti 2014", "OR").treatments, keep = () => [shownTable("netLeague"), shownTable("netRanking"), shownTable("netStudies")].map(t => JSON.stringify(t)).join();
  await compare("Dogliotti 2014", "OR", { reference: names[0] });
  const before = keep(), first = shownTable("networkEstimates").rows;
  await compare("Dogliotti 2014", "OR", { reference: names[3] });
  const after = shownTable("networkEstimates").rows, turned = after.find(r => r[0] === `${names[0]} vs ${names[3]}`), was = first.find(r => r[0] === `${names[3]} vs ${names[0]}`);
  chk("the league table, the ranking and the study table do not depend on it", keep() === before);
  const { funnel, res } = networkState.last;
  chk("  the funnel plot does", res.treatments[funnel.reference] === names[3] && funnel.points.length > 0 && funnel.points.every(p => p.b === funnel.reference), JSON.stringify(funnel.counts));
  chk("  and the comparison of the two is the other way round", Math.abs(parseFloat(turned[2]) * parseFloat(was[2]) - 1) < 0.005, `${turned} / ${was}`);
}

console.log("--- Stowe 2010 as printed by Balduzzi et al. (2023), with DL ---");
{
  const ref = R("Stowe 2010", "MD");
  await compare("Stowe 2010", "MD", { method: "DL", reference: "Placebo" });
  // [what is shown, what is printed, its decimals]
  const printed = (shown, value, digits) => Math.abs(parseFloat(shown) - value) <= 0.5 * 10 ** -digits + 0.5 * 10 ** -(shown.replace(/^.*\./, "").replace("%", "").length);
  const rows = Object.fromEntries(shownTable("networkEstimates").rows.map(r => [r[0].split(" vs ")[0], r])), summary = screenText("networkSummary");
  const want = { "COMTI": [-0.95, -1.27, -0.63], "Dopamine Agonist": [-1.49, -1.86, -1.12], "MAOBI": [-1.03, -1.56, -0.50] };
  chk("estimates and CIs", Object.entries(want).every(([name, values]) => parts(rows[name][2], rows[name][3]).every((s, i) => printed(s, values[i], 2))), JSON.stringify(rows));
  chk("29 studies, 4 designs, τ² = .1518, I² = 43.9%, τ = .3896", /29 studies · 4 treatments · τ² = 0\.152 \(DL\)/.test(summary) && summary.includes("Designs: 4") && summary.includes("I²: 43.9%") && summary.includes("τ: 0.390"), summary);
  const tests = shownTable("netInconsistency").rows, Q = [[48.15, 27, .0074], [46.91, 25, .0050], [1.24, 2, .5376], [.45, 2, .7968]];
  chk("Q, its df and p, total, within, between and with random effects", tests.every(([, q, df, p], i) => printed(q, Q[i][0], 2) && +df === Q[i][1] && Math.abs(parseFloat(p) - Q[i][2]) <= 5.5e-4), JSON.stringify(tests));
  chk("  and τ² within designs = .2067", screenText("netInconsistency").includes("τ² = 0.207 within designs"));
  const scores = Object.fromEntries(shownTable("netRanking").rows.map(r => [r[1], r[2]]));
  chk("P-scores .9677, .5664, .4659 and 0", [["Dopamine Agonist", .9677], ["MAOBI", .5664], ["COMTI", .4659], ["Placebo", 0]].every(([name, s]) => printed(scores[name], s, 4)), JSON.stringify(scores));
  const split = shownTable("netInconsistency", 1).rows, of = (a, b) => split.find(r => r[0].startsWith(`${a} vs ${b}`));
  // Printed as COMTI:MAOBI, COMTI:Placebo, MAOBI:Placebo: the first minus the second. Here MAOBI is listed before COMTI, so that one is turned round
  const s = [[of("MAOBI", "COMTI"), -1, .17, -.19, .7450], [of("COMTI", "Placebo"), 1, -1.65, .72, .5071], [of("MAOBI", "Placebo"), 1, -1.08, .05, .9544]];
  chk("the split: indirect estimates, differences and p", s.every(([row, sign, ind, diff, p]) => row && printed(row[3], sign * ind, 2) && printed(row[6], sign * diff, 2) && Math.abs(parseFloat(row[8]) - p) <= 5.5e-4), JSON.stringify(split));
  chk("  no test for Dopamine Agonist against Placebo", of("Dopamine Agonist", "Placebo")?.[8] === "—");
  chk("ref: the numbers typed above are those of the file", Math.abs(ref.fits.DL.tau2 - .1518) < 5e-5);
}

// The intervals of τ² and I² in both reports, at another level than 95%
for (const [network, measure, level] of [["Senn 2013", "MD", 99], ["Stowe 2010", "MD", 90]]) {
  await compare(network, measure, { level });
  const { fits: { REML: fit }, interval } = R(network, measure);
  for (const [where, text] of [["HTML", htmlText(await report())], ["Word", await wordText()]]) {
    chk(`${network}, ${level}%: the interval of τ² in the ${where} report is R's`, withInterval(text, "τ² \\(REML\\) \\| ", "", level, [fit.tau2, ...interval.tau2[level]]), text.slice(0, 700));
    chk(`${network}, ${level}%: the interval of I² in the ${where} report is R's`, withInterval(text, "I² \\| ", "", level, [fit.I2, ...interval.I2[level]], 1), text.slice(0, 700));
    chk(`${network}, ${level}%: the ${where} report cites the Q-profile method`, text.includes("Confidence intervals for the amount of heterogeneity in meta-analysis"));
  }
}

console.log("--- Special networks ---");
const summaryOf = () => screenText("networkSummary"), tests = () => screenText("netInconsistency"), ranking = () => screenText("netRanking");
const special = async (name, measure, settings) => { await compare(name, measure, settings); return allText(); };
for (const [name, measure] of [["tree, one study each", "MD"], ["one study, four arms", "MD"]]) {
  await special(name, measure);
  chk(`${name}: df = 0 is said, and τ² is not shown as a finding`, summaryOf().includes("τ² cannot be estimated") && !summaryOf().includes("τ² = 0") && summaryOf().includes("is taken as 0, which is not a finding")
    && summaryOf().includes("I²: —") && !/% CI \[/.test(summaryOf()) && summaryOf().includes("Q (heterogeneity and inconsistency): — (no degrees of freedom)"), summaryOf());
  chk("  no prediction interval, no test", shownTable("networkEstimates").rows.every(r => r[5] === "—") && screenText("networkEstimates").includes("no prediction interval") && tests().includes("there is nothing to test"), tests());
  choose("netCiMethod", "t"); await run();
  chk("  with t intervals the normal ones, and it says so", summaryOf().includes("The network has no degrees of freedom left, so there is no t-distribution to use") && summaryOf().includes("95% CI, Normal (z)") && !summaryOf().includes("df = 0)"), summaryOf());
  choose("netCiMethod", "normal");
}
await special("star", "MD");
chk("star: nothing to test between designs, and no indirect evidence", tests().includes("Between designs: The network has no loop of different designs, so inconsistency cannot be tested. That does not show that the evidence is consistent.")
  && shownTable("netInconsistency", 1).rows.every(r => /\sᵃ$/.test(r[0]) && r[3] === "—") && tests().includes("ᵃ All evidence comes from studies that compare the same set of treatments."), tests());
await special("chain", "IRR");
chk("chain: within designs a test, between none", shownTable("netInconsistency").rows[1][3] !== "—" && shownTable("netInconsistency").rows[2][3] === "—", tests());
await special("triangle beside a loop", "MD");
const pairOf = label => label.replace(/\sᵃ$/, "").split(" vs ").sort().join(" vs ");
chk("triangle beside a loop: no p in the triangle, which has one design, p in the loop", shownTable("netInconsistency", 1).rows.map(r => [pairOf(r[0]), r[8] === "—"]).sort().join("|")
  === [["A vs B", true], ["A vs C", true], ["B vs C", true], ["C vs D", false], ["C vs E", false], ["D vs E", false]].join("|"), JSON.stringify(shownTable("netInconsistency", 1).rows.map(r => [r[0], r[8]])));
await special("loop, one study each", "MD");
chk("a loop of single studies: τ² within designs cannot be estimated", tests().includes("τ² within designs cannot be estimated, so the last row is the same test as the one above it.")
  && tests().includes("Within designs: No set of treatments was compared in more than one study, so heterogeneity within designs cannot be tested."), tests());
await special("two treatments", "OR");
chk("two treatments: the ranking and the tests say so", ranking().includes("With only two treatments the ranking says no more than the comparison itself.") && tests().includes("With only two treatments there is no indirect evidence")
  && summaryOf().includes("The network has only two treatments") && shownTable("netInconsistency", 1).rows.length === 1, `${ranking()} / ${tests()}`);
await special("Woods 2010", "OR");
chk("a loop without indirect evidence for a comparison: its own reason", tests().includes("The other studies in this loop say nothing about the difference between these two"), tests());
await special("zero cells", "OR");
chk("zero cells and studies without events: marked, and listed with the reason", screenText("netStudies").includes("* A study with a zero cell: 0.5 is added") && screenText("netStudies").includes("Left out: Study 10 (no arm has events, so the study says nothing about the odds ratio); Study 13 (") && summaryOf().includes("Study 10: no arm has events"), screenText("netStudies"));
fillNetwork("OR", [...three, ["D", "x", "five", 50], ["D", "y", 4, 40]]); await run();
chk("rows and studies left out are listed below the study table", screenText("netStudies").includes("Left out: D / x (Events: “five” is not a number); D (a comparison needs two arms with complete data)."), screenText("netStudies"));

console.log("--- What the sentences say ---");
// Every sentence is typed out here. "New" has clearly fewer events (a lower mean) than "Usual", so its value lies below no difference
const fewer = {
  OR:  { rows: [["1", "New", 10, 200], ["1", "Usual", 40, 200], ["2", "New", 12, 150], ["2", "Usual", 35, 150]], one: 1,
    below: "An odds ratio below 1 means lower odds of the event with", above: "above 1 higher odds" },
  RR:  { one: 1, below: "A risk ratio below 1 means a lower risk of the event with", above: "above 1 a higher risk" },
  RD:  { one: 0, below: "A risk difference below 0 means a lower risk of the event with", above: "above 0 a higher risk" },
  MD:  { rows: [["1", "New", 5, 2, 100], ["1", "Usual", 8, 2, 100], ["2", "New", 4, 2, 80], ["2", "Usual", 6, 2, 80]], one: 0,
    below: "A mean difference below 0 means a lower mean with", above: "above 0 a higher mean" },
  SMD: { one: 0, below: "An SMD below 0 means a lower mean with", above: "above 0 a higher mean" },
  IRR: { rows: [["1", "New", 10, 1000], ["1", "Usual", 40, 1000], ["2", "New", 12, 800], ["2", "Usual", 35, 800]], one: 1,
    below: "A rate ratio below 1 means a lower rate of events with", above: "above 1 a higher rate" },
};
fewer.RR.rows = fewer.RD.rows = fewer.OR.rows;
fewer.SMD.rows = fewer.MD.rows;
for (const [measure, { rows, one, below, above }] of Object.entries(fewer)) {
  fillNetwork(measure, rows);
  choose("netReference", "Usual");
  for (const [better, favours] of [
    ["small", `Small values are better: a value below ${one} favours the treatment, above ${one} favours Usual.`],
    ["large", `Large values are better: a value above ${one} favours the treatment, below ${one} favours Usual.`],
  ]) {
    choose("netDirection", better); await run();
    const estimates = screenText("networkEstimates"), [pair, , value] = shownTable("networkEstimates").rows[0], first = shownTable("netRanking").rows[0][1];
    const league = shownTable("netLeague").rows, row = league.findIndex(r => r[0] === "Usual"), column = league.findIndex(r => r[0] === "New");
    const cell = league[row]?.[column + 1], note = screenText("netLeague");
    chk(`${measure}, ${better}: what below and above ${one} mean`, estimates.includes(`Each treatment is compared with Usual. ${below} the treatment than with Usual, ${above}.`), estimates);
    chk("  and New, with fewer events or a lower mean, is below it", pair === "New vs Usual" && parseFloat(value) < one, `${pair} ${value}`);
    chk("  what favours which", estimates.includes(favours), estimates);
    chk("  so the ranking says", first === (better === "small" ? "New" : "Usual"), first);
    // New and Usual: in the league table the first listed against the other, below the diagonal
    const [leading, other] = row > column ? ["New", "Usual"] : ["Usual", "New"];
    const shown = league[Math.max(row, column)]?.[Math.min(row, column) + 1];
    chk("  the league table: the same sentence for the first of the two, and its cell agrees", note.includes(`${below} the first of the two, ${above}.`)
      && leading === first && (parseFloat(shown) < one) === (leading === "New") && !!cell, `${leading} vs ${other}: ${shown}; ${note}`);
  }
}
choose("netDirection", "small");

// The difference between direct and indirect, against the two numbers in the same row
const unit = shown => 0.5 * 10 ** -(/\.(\d*)/.exec(shown)?.[1].length ?? 0);
for (const [network, measure, sentence, ratio] of [
  ["Dogliotti 2014", "OR", "Ratio of ratios: direct divided by indirect; 1 means that they agree.", true],
  ["Stowe 2010", "MD", "Difference: direct minus indirect; 0 means that they agree.", false],
]) {
  await compare(network, measure);
  const rows = shownTable("netInconsistency", 1).rows.filter(r => r[6] !== "—");
  const off = rows.filter(([, , direct, indirect, , , diff]) => {
    const d = parseFloat(direct), i = parseFloat(indirect), want = ratio ? d / i : d - i;
    const bound = unit(diff) + (ratio ? Math.abs(want) * (unit(direct) / d + unit(indirect) / i) : unit(direct) + unit(indirect));
    return Math.abs(parseFloat(diff) - want) > 1.01 * bound;
  });
  chk(`${measure}: what the last-but-two column is`, tests().includes(sentence) && rows.length > 0 && !off.length && rows.some(r => Math.abs(parseFloat(r[6]) - (ratio ? 1 : 0)) > 0.1), `${JSON.stringify(off)} ${tests()}`);
}

// The example in the note of the league table is the cell that it says it is
{
  await compare("Dogliotti 2014", "OR");
  const league = shownTable("netLeague"), [a, b] = [league.rows[0][0], league.rows[1][0]];
  const said = screenText("netLeague").match(/For example, the cell in row (.+?), column (.+?) is the odds ratio of (.+?) against (.+?): (\S+ \[[^\]]*\])\./);
  const r = inR(R("Dogliotti 2014", "OR"));
  chk("the example of the league note: the cell, and R's number for it", !!said && said[1] === b && said[2] === a && said[3] === a && said[4] === b && said[5] === league.rows[1][1]
    && agrees(said[5].split(" ")[0], Math.exp(r.est(a, b))), `${said?.[0]} / row ${b}, column ${a}: ${league.rows[1][1]}, R ${Math.exp(r.est(a, b))}`);

  // Without the splits there are no direct estimates, which is not the same as no direct evidence
  const failed = "The tests of inconsistency could not be calculated: the numbers are too extreme.";
  const table = networkLeagueData({ ...networkState.last, inconsistency: { error: failed, comparisons: [] } });
  chk("  if the direct estimates could not be calculated, the note says that, not that there is no direct evidence", table.rows.every((row, i) => row.slice(i + 2).every(c => c === "—"))
    && table.note.includes("every cell is —: they could not be calculated.") && table.note.includes(failed) && !table.note.includes("no direct evidence") && table.note.includes(`row ${b}, column ${a}`), table.note);
}

// Participants and person-time, counted from the rows of R's file
for (const [network, measure, key, label] of [["Dogliotti 2014", "OR", "n", "Participants"], ["dietaryfat", "IRR", "time", "Person-time"]]) {
  await compare(network, measure);
  const { rows } = REF.networks.find(n => n.name === network), out = (R(network, measure).leftOut ?? []).map(l => l.study);
  const total = rows[key].reduce((sum, x, i) => out.includes(rows.study[i]) ? sum : sum + x, 0);
  const shown = summaryOf().match(new RegExp(`${label}: ([\\d.]+) `))?.[1];
  chk(`${label}: the sum over the arms that are used`, !!shown && Math.abs(Number(shown) - total) <= unit(shown) + 1e-9 * total, `${shown}, rows ${total}`);
}

// τ² that does not converge with REML, and does with ML: the data of run-network.mjs
{
  const md = (study, treatment, mean, sd, n) => [study, treatment, mean, sd, n];
  fillNetwork("MD", [md("1", "A", 0.01, 5.1, 2), md("1", "B", 0.95, 0.067, 24), md("2", "B", -0.94, 0.007, 20), md("2", "C", 1.6, 0.027, 13), md("3", "A", 0.45, 29, 24), md("3", "B", -2.46, 0.016, 22)]);
  const badge = () => $("networkSummary").querySelector(".convergence-warning")?.textContent ?? "";
  choose("netMethod", "REML"); await run();
  chk("no convergence: the summary says so", /⚠ Optimizer did not converge( \(\d+\/\d+ iters\))? \[tau2_REML\]/.test(badge()), badge() || summaryOf());
  chk("  and gives no intervals of τ² and I²", summaryOf().split("95% CI [—, —]").length === 3, summaryOf());
  choose("netMethod", "ML"); await run();
  chk("  and nothing with ML, which converges", !!shownTable("networkEstimates").rows.length && !badge(), badge());
  choose("netMethod", "REML");
}

// A name that looks like markup is text: in titles, cells and notes alike
{
  const name = "PGE<sub>2</sub>", other = "<em>B</em>";
  fillNetwork("OR", [["S<sub>1</sub>", name, 5, 50], ["S<sub>1</sub>", other, 8, 50], ["T", other, 9, 60], ["T", "C", 4, 60], ["U", name, 6, 40], ["U", "C", 7, 40], ["<em>V</em>", name, 0, 30], ["<em>V</em>", "C", 0, 30]]);
  choose("netReference", name); await run();
  const made = AREAS.flatMap(id => [...$(id).querySelectorAll("sub, em")]).map(e => e.textContent).filter(t => !["p", "Q", "I", "df"].includes(t));
  const notes = id => [...$(id).querySelectorAll(".reg-note")].map(n => n.textContent).join(" ");
  chk("names with <sub> and <em>: shown as typed, not formatted", !made.length && screenText("networkEstimates").includes(`Estimates against ${name}`) && notes("networkEstimates").includes(`compared with ${name}.`)
    && notes("netLeague").includes(name) && shownTable("netLeague").head.includes(other) && notes("netStudies").includes("Left out: <em>V</em> (") && notes("networkSummary").includes("<em>V</em>: ")
    && shownTable("netStudies").rows[0][0] === "S<sub>1</sub>" && !$("netStudies").querySelector("em, sub"), `${made} ${allText()}`);
}

console.log("--- Empty results ---");
fillNetwork("OR", three.slice(0, 1)); await run();
chk("a run without results empties every table", AREAS.every(id => $(id).innerHTML === "") && ["netLeagueSection", "netRankingSection", "netInconsistencySection", "netStudySection"].every(id => $(id).style.display === "none"));
fillNetwork("OR", three); await run();
chk("the sections are shown, closed", ["netLeagueSection", "netRankingSection", "netInconsistencySection", "netStudySection"].every(id => $(id).style.display === "" && !$(id).open));
chk("every table has a help button, and every button a name", $("netRanking").querySelector(".help-btn[data-help='net.ranking']") && AREAS.every(id => [...$(id).querySelectorAll(".net-title, h3")].every(h => h.querySelector(".help-btn[aria-label]"))));

console.log("--- A large table ---");
{
  const linde = dataOf("Linde 2016")(COUNTS);
  fillNetwork("OR", linde);
  const t = performance.now();
  for (let i = 0; i < 20; i++) input(inputs(100)[2]);
  const each = (performance.now() - t) / 20;
  chk("201 rows: a key costs almost nothing, as the check waits", each < 20, `${each.toFixed(1)} ms`);
  await run();
  chk("  and the results are those of R", !differs("Linde 2016", "OR"), differs("Linde 2016", "OR"));
  const league = shownTable("netLeague");
  chk("  22 treatments: a league table of 22 by 22, in a box that can scroll", league.rows.length === 22 && league.head.length === 23 && !!$("netLeague").querySelector(".net-scroll > table"));
}

finish("tests of Network mode");
