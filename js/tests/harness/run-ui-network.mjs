// =============================================================================
// run-ui-network.mjs — Network mode: its table, settings, messages, files and run
//
//   node js/tests/harness/run-ui-network.mjs        (also part of run_tests.mjs, as its own process)
//
// The calculation itself is compared with R in run-network.mjs. Here: the numbers of a run are those that R has for the same data, so
// what is typed reaches the calculation as it should. Expected values are from js/tests/crosscheck_network.json, which R wrote.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fillNetwork, upload, run, download, screenText, chk, finish } from "./ui-test-env.mjs";
import { networkState } from "../../ui/ui-network.js";
import { networkExample } from "../../ui/network-examples.js";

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
chk("no report is offered, and the buttons say why", ["exportReportHTML", "exportReportPDF", "exportReportDOCX"].every(id => $(id).disabled && $(id).title));
chk("the study without events is left out, with the reason", messages("warning").includes("WASPO, 2007: no arm has events, so the study says nothing about the odds ratio. This study is left out."), messages());
chk("  and the run keeps that message as plain text", networkState.last.messages.length === 1 && networkState.last.messages[0].startsWith("WASPO, 2007:"), networkState.last.messages.join());
const { arms, inconsistency, reference, mode, measure, alpha, res } = networkState.last;
chk("what the next steps need is there", mode === "network" && measure === "OR" && alpha === 0.05 && arms.arms.length === 44 && inconsistency.comparisons.length > 0 && res.treatments[reference] === dogliotti[0][1]);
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
}

finish("tests of Network mode");
