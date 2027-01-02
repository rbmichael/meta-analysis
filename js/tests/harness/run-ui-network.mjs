// =============================================================================
// run-ui-network.mjs — Network mode: its table, settings, messages, files and run
//
//   node js/tests/harness/run-ui-network.mjs        (also part of run_tests.mjs, as its own process)
//
// The calculation itself is compared with R in run-network.mjs. Here: the numbers of a run are those that R has for the same data, so
// what is typed reaches the calculation as it should. Expected values are from js/tests/crosscheck_network.json, which R wrote.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fillNetwork, fillEffects, upload, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { networkState } from "../../ui/ui-network.js";
import { networkExample } from "../../ui/network-examples.js";
import { networkLeagueData } from "../../io/sections.js";
import { AREAS, agrees, all, allText, backOf, checkScreen, checked, inR, parts, shownTable, studiesOf, withInterval } from "./network-screen.mjs";

const REF = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url)));
const BRIDGE = JSON.parse(readFileSync(new URL("../crosscheck_network_studies.json", import.meta.url))).cases.find(c => c.name === "a bridge of four arms").rows;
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
// The study table, one row per arm
const checkArms = (network, measure) => (note, { method, level }) => {
  const ref = R(network, measure), back = backOf(measure);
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
};

// Runs a published or special network of the file and compares the screen with R. Without `reference`: the first treatment by name, against which the file has its limits
async function compare(network, measure, settings = {}) {
  const { method = "REML", level = 95, t = false, better = "small", reference = R(network, measure).treatments[0] } = settings;
  const keys = measure === "IRR" ? RATES : measure === "MD" || measure === "SMD" ? MEANS : COUNTS;
  fillNetwork(measure, dataOf(network)(keys));
  choose("netMethod", method); choose("netCiMethod", t ? "t" : "normal"); choose("netCiLevel", String(level)); choose("netDirection", better); choose("netReference", reference);
  await run();
  checkScreen(network, R(network, measure), measure, { method, level, t, better, reference }, checkArms(network, measure));
}

for (const level of [95, 90, 99]) for (const t of [false, true]) await compare("Dogliotti 2014", "OR", { level, t });
await compare("Dogliotti 2014", "OR", { better: "large" });
await compare("Dogliotti 2014", "OR", { better: "" });
await compare("Dogliotti 2014", "OR", { reference: "Placebo/Control" });
await compare("Senn 2013", "MD"); await compare("Senn 2013", "SMD", { level: 99, t: true });
await compare("Stowe 2010", "MD", { level: 90, reference: "Placebo" });
await compare("dietaryfat", "IRR", { level: 90, t: true });                        // with a comparison without indirect evidence
await compare("Dogliotti 2014", "RR", { method: "ML" }); await compare("Dogliotti 2014", "RD", { method: "DL", better: "large" });

// The file that a table offers: its name and its rows, as a spreadsheet reads them
async function savedCsv(id) {
  let name;
  const click = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () { name = this.download; };
  const text = await download(id);
  window.HTMLAnchorElement.prototype.click = click;
  const rows = [[""]];
  for (const [, quoted, plain, end] of text.replace(/^\uFEFF/, "").matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|$)/g)) {
    rows.at(-1)[rows.at(-1).length - 1] = quoted === undefined ? plain : quoted.replace(/""/g, '"');
    if (end === ",") rows.at(-1).push(""); else if (end) rows.push([""]); else break;
  }
  return { name, text, head: rows[0], rows: rows.slice(1) };
}

console.log("--- Contributions: the CSV file ---");
for (const [network, measure, method] of [["Dogliotti 2014", "OR", "REML"], ["Stowe 2010", "MD", "DL"]]) {
  const ref = R(network, measure), entry = studiesOf(ref, measure), names = ref.treatments, r = inR(ref, { method });
  await compare(network, measure, { method, reference: names[2] });
  const file = await savedCsv("netCsv-contributions"), { treatments } = networkState.last.res;
  // Every pair, the treatment that comes first in the data named first
  const pairs = treatments.flatMap((a, i) => treatments.slice(i + 1).map(b => [a, b]));
  chk(`${network}: the button saves every comparison, whatever the reference`, file.name === "network_contributions.csv" && file.text.startsWith("\uFEFF")
    && file.head.join() === ["Study", ...pairs.map(([a, b]) => `${a} vs ${b}`)].join() && file.rows.map(x => x[0]).join() === entry.studies.join(), `${file.name} ${file.head} ${file.rows.length}`);
  const off = file.rows.flatMap(([study, ...cells], s) => cells.map((cell, j) => Math.abs(Number(cell) - 100 * entry.contributions[method][s][r.pair(...pairs[j]).p]) < 1e-7 ? "" : `${study} ${pairs[j]}: ${cell}`)).filter(Boolean);
  // R's fractions are rounded to 11 decimals; no share of these two networks is so small that it would be 0 there
  const zeros = file.rows.flatMap(([, ...cells], s) => cells.map((cell, j) => (cell === "0") === (entry.contributions[method][s][r.pair(...pairs[j]).p] === 0))).filter(same => !same).length;
  chk("  a study that says nothing about a comparison has 0, not a rounding error", !zeros && file.rows.some(x => x.includes("0")), zeros);
  chk("  in percent with all their digits, as R has them", file.rows.every(x => x.length === pairs.length + 1) && !off.length && file.rows.some(x => x.slice(1).some(cell => cell.length > 12)), off.slice(0, 3).join("; "));
  choose("netReference", names[0]); await run();
  chk("  the same file with another reference", (await savedCsv("netCsv-contributions")).text === file.text);
}
chk("the button says what it saves, and has a help button beside its title", $("netCsv-contributions").textContent === "CSV of all comparisons" && !!$("netContributions").querySelector(".help-btn[data-help='net.contributions']") && !!$("netInconsistency").querySelector(".help-btn[data-help='net.designs']"));
{
  // Names are typed: in the file none of them is a formula of a spreadsheet, and commas and quotation marks stay in their field
  fillNetwork("OR", [["=1+1", "@cmd", 5, 50], ["=1+1", 'a, "b"', 8, 50], ["+s", 'a, "b"', 9, 60], ["+s", "-c", 4, 60]]);
  await run();
  const file = await savedCsv("netCsv-contributions");
  chk("names in the CSV file: no formulas, and each in its field", file.head.join("|") === `Study|'@cmd vs a, "b"|'@cmd vs -c|a, "b" vs -c` && file.rows.map(x => x[0]).join("|") === "'=1+1|'+s" && file.rows.every(x => x.length === 4), `${file.head.join("|")} / ${file.rows}`);
}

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
const contributions = () => screenText("netContributions");
await special("tree, one study each", "MD");
chk("a tree: a study that says nothing about a comparison has 0.0%, not <0.1%", shownTable("netContributions").rows.flatMap(x => x.slice(1)).filter(c => c === "0.0%").length >= 3 && !contributions().includes("<0.1%"), contributions());
chk("  and there is no inconsistency to locate", tests().includes("There is no inconsistency between the designs to test, so there is none to locate: the last three columns are —."), tests());
await special("one study, four arms", "MD");
chk("one study: nothing that the shares could depend on", contributions().includes("100%") && !contributions().includes("depend"), contributions());
chk("one study: the notes say that the order of the names has no meaning, in the file and in a design", $("netContributions").textContent.includes("In the file the treatment that comes first in the data is named first; a share is the same either way.")
  && tests().includes("A design is the set of treatments that one study compares; the order of their names has no meaning."), tests());
chk("one study: all of every comparison", shownTable("netContributions").rows.length === 1 && shownTable("netContributions").rows[0].slice(1).every(c => c === "100.0%") && tests().includes("There is only one design, so there are no other designs to compare"), `${contributions()} ${tests()}`);
await special("two treatments", "OR");
chk("two treatments: the shares are the weights", contributions().includes("With only two treatments these are the ordinary weights of a random-effects meta-analysis.") && !contributions().includes("can count there too")
  && !contributions().includes("those without") && tests().includes("There is only one design"), contributions());
await special("loop, one study each", "MD");
chk("a loop: each design holds all that can be tested", shownTable("netInconsistency", 2).rows.every(row => /\u00a0ᵃ$/.test(row[0]) && row.slice(5).join() === "—,0,—")
  && tests().includes("ᵃ Without this design no inconsistency is left to test: all that can be tested rests on it."), tests());
for (const [name, measure] of [["triangle between two loops", "MD"], ["tree with a triangle", "OR"], ["treatment only in a multi-arm study", "OR"]]) await special(name, measure);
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

console.log("--- Leave-one-out and rank probabilities: what is said ---");
{
  const loo = () => shownTable("netLeaveOneOut"), lines = () => ($("netLeaveOneOut").querySelector(".reg-note")?.innerHTML ?? "").split("<br>"), said = () => screenText("netLeaveOneOut");
  const ranks = () => $("netRanking").querySelectorAll("table").length === 2 ? shownTable("netRanking", 1) : { head: [], rows: [] };
  // The rankogram: its panels as rows of the table, from what each point says, and whether anything of it is left
  const panels = () => [...$("networkRankPlot").querySelectorAll(".rank-panel")].map(g => [g.querySelector(".net-name").textContent, ...[...g.querySelectorAll(".rank-hit")].map(h => h.getAttribute("aria-label").split(": ").pop())]);
  const rankogram = () => $("netRankogram").style.display !== "none";
  const likeTable = () => rankogram() && panels().length > 1 && JSON.stringify(panels()) === JSON.stringify(ranks().rows);
  const noRankogram = () => !rankogram() && !$("networkRankPlot").childElementCount && !$("networkRankNote").textContent && !$("netRankNav").textContent;
  // The line of the notes for the mark on a row
  const noteOf = (row, words) => [...(loo().rows[row]?.[0].match(/\u00a0([ᵃᵇᶜᵈᵉᶠᵍ]+)$/)?.[1] ?? "")].some(letter => lines().some(line => line.startsWith(`${letter} `) && line.includes(words)));
  const dashes = row => loo().rows[row].slice(1).every(c => c === "—");

  await special("one study, four arms", "MD");
  chk("one study: no leave-one-out table, and the reason", !$("netLeaveOneOut").querySelector("table") && said().includes("There is only one study, so without it nothing is left to analyse."), said());
  chk("  the rankogram of one study too: a panel for each treatment, in the order of the table, with its percentages", likeTable(), JSON.stringify(panels()));
  await special("one study, four arms", "MD", { better: "" });
  chk("no direction: no rankogram, nothing left of the one before", noRankogram(), $("netRankogram").outerHTML.slice(0, 300));
  chk("no direction: no ranks and no empty block, and the reason once", $("netRanking").querySelectorAll("h4").length === 1 && $("netRanking").querySelectorAll("table").length === 0 && ranking().split("are not ranked").length === 2, ranking());
  chk("  the title of the P-scores says what they equal", ranking().includes("Ranking by P-score (equal to SUCRA)"), ranking());
  await special("two treatments", "OR");
  chk("two treatments: no test of inconsistency, said once for the column", said().includes("With only two treatments there is no indirect evidence and so no test of inconsistency: p inconsistency is —.") && loo().rows.every(r => r[3] === "—") && !lines().some(line => line.includes("no inconsistency left")), said());
  chk("  the ranks of two treatments: no more than the comparison", ranking().includes("With only two treatments the ranks say no more than the comparison itself.") && !ranking().includes("can mislead") && ranks().head.join() === "Treatment,Rank 1,Rank 2", ranking());
  chk("  the rankogram is back with the direction, with two panels that say what the table says", likeTable() && panels().length === 2 && $("networkRankNote").textContent.includes("small values are better"), JSON.stringify(panels()));
  chk("  the probability of rank 1 is the P-score, in whole percent", shownTable("netRanking").rows.every(([, name, score]) => Math.abs(parseFloat(ranks().rows.find(r => r[0] === name)[1]) - 100 * score) <= 1.05), JSON.stringify(ranks()));
  await special("tree, one study each", "MD");
  chk("no degrees of freedom with all studies: said, with no value of τ²", lines()[0] === "With all studies there are no degrees of freedom, so τ² cannot be estimated.", lines()[0]);
  chk("  a tree: every row is marked, for no df or for parts", loo().rows.every((_, i) => noteOf(i, "no degrees of freedom are left") || noteOf(i, "fall into parts")), JSON.stringify(loo().rows));
  chk("  and nothing is said of a test that a study takes with it", !said().includes("no inconsistency left") && said().includes("The network has no loop of different designs, so inconsistency cannot be tested, with or without a study: p inconsistency is —."), said());
  // There the estimate of two treatments that no study compares comes from several designs
  chk("  nor that every comparison has evidence from one design only", !/evidence from more than one design/.test(said()), said());
  await special("star", "MD");
  chk("a star: no test with or without a study", said().includes("so inconsistency cannot be tested, with or without a study: p inconsistency is —.") && loo().rows.every(r => r[3] === "—") && !said().includes("no inconsistency left"), said());
  await special("loop, one study each", "MD");
  chk("a loop of single studies: without one of them nothing is left to test", loo().rows.every((_, i) => noteOf(i, "no degrees of freedom are left")) && lines()[0].includes("p of inconsistency"), said());

  fillEffects("MD", BRIDGE.study.map((_, i) => ["study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se"].map(f => BRIDGE[f]?.[i] ?? null)));
  choose("netDirection", "small"); await run();
  chk("a network that falls apart: no numbers, and the parts and the lost treatment by name", dashes(0) && noteOf(0, "the treatments fall into parts that no study connects") && noteOf(0, "Study 1 (part 1: A, B; part 2: C, D, E; in no study: F)"), `${loo().rows[0]} / ${lines().join(" / ")}`);
  chk("  the other rows have numbers and no mark", loo().rows.slice(1).every(r => !/\u00a0/.test(r[0]) && r[1] !== "—" && r[4] !== "—"), JSON.stringify(loo().rows));

  await special("Dogliotti 2014", "OR");
  chk("a lost treatment: the study and what only it has, and that nothing else changes", loo().rows.filter(r => /^(RE-LY 2009|ROCKET 2011)/.test(r[0])).every(r => r.slice(4).join() === "No estimate changes,—,—,0.000" && /\u00a0ᵃ$/.test(r[0]))
    && lines().some(line => line.startsWith("ᵃ A treatment is in no other study, so the row is about the other treatments.") && line.includes("RE-LY 2009 (Dabigatran 110mg and Dabigatran 150mg)") && line.includes("ROCKET 2011 (Rivaroxaban)")), said());

  // A session brings back the data and the direction: the run then gives the same two tables
  const both = () => $("netLeaveOneOut").innerHTML + $("netRanking").innerHTML + $("networkRankPlot").innerHTML + $("networkRankNote").textContent, shownBefore = both(), saved = await session();
  await special("two treatments", "OR", { better: "large" });
  chk("  the note of the rankogram follows the direction", $("networkRankNote").textContent.includes("large values are better"), $("networkRankNote").textContent);
  await load(saved); await run();
  chk("a session: the same leave-one-out table, P-scores, rank probabilities and rankogram", both() === shownBefore && shownTable("netRanking", 1).rows.length === 8 && likeTable(), both().slice(0, 300));

  // Data of run-network-studies.mjs: τ² of the three studies does not converge, with a fourth one it does
  const rows = [["1", "A", 0.01, 5.1, 2], ["1", "B", 0.95, 0.067, 24], ["2", "B", -0.94, 0.007, 20], ["2", "C", 1.6, 0.027, 13], ["3", "A", 0.45, 29, 24], ["3", "B", -2.46, 0.016, 22]];
  fillNetwork("MD", [...rows, ["4", "B", 0, 1, 20], ["4", "C", 1, 1, 20]]); choose("netMethod", "REML"); await run();
  chk("no convergence without a study: no numbers, and said", loo().rows.length === 4 && dashes(3) && noteOf(3, "the estimate of τ² did not converge, so there are no results") && !lines()[0].includes("last step"), said());
  fillNetwork("MD", [...rows, ["4", "B", 0, 1, 20], ["4", "C", 1, 1, 20], ["4", "D", 1, 1, 20]]); await run();
  chk("  also if it takes a treatment with it: there is no row about the others", dashes(3) && noteOf(3, "the estimate of τ² did not converge, so there are no results") && !said().includes("the row is about the other treatments"), said());
  fillNetwork("MD", rows); await run();
  chk("no convergence with all studies: the values with all studies are said to be the last step", !networkState.last.res.convergence.converged && lines()[0].includes("The values with all studies are those of the last step of the search for τ² (see the warning above), so a change can also come from that.") && loo().rows.some(r => r[4] !== "—"), said());

  // Names with the marks of the notes in them, and names that look like markup
  fillNetwork("OR", [["<b>S1</b>", "A & B", 4, 50], ["<b>S1</b>", "<i>C</i>", 9, 50], ["S2", "A & B", 3, 40], ["S2", "D", 8, 40], ["S3", "A & B", 5, 60], ["S3", "<i>C</i>", 9, 60]]);
  choose("netDirection", "small"); await run();
  chk("names are written as typed, also in the notes", said().includes("<b>S1</b>") && said().includes("S2 (D)") && !$("netLeaveOneOut").querySelector("b, i") && !$("netRanking").querySelector("b, i"), said());
}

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
    && shownTable("netContributions").head.includes(`${other} vs ${name}`) && shownTable("netContributions").rows[0][0] === "S<sub>1</sub>" && shownTable("netInconsistency", 2).rows.some(r => r[0].includes(name))
    && shownTable("netStudies").rows[0][0] === "S<sub>1</sub>" && !$("netStudies").querySelector("em, sub"), `${made} ${allText()}`);
}

console.log("--- Empty results ---");
fillNetwork("OR", three.slice(0, 1)); await run();
chk("a run without results empties every table and the rankogram", $("netRankogram").style.display === "none" && !$("networkRankPlot").childElementCount && AREAS.every(id => $(id).innerHTML === "") && ["netLeagueSection", "netRankingSection", "netContributionSection", "netLeaveOneOutSection", "netInconsistencySection", "netStudySection"].every(id => $(id).style.display === "none"));
fillNetwork("OR", three); await run();
chk("the sections are shown, closed", ["netLeagueSection", "netRankingSection", "netContributionSection", "netLeaveOneOutSection", "netInconsistencySection", "netStudySection"].every(id => $(id).style.display === "" && !$(id).open));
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
  const shares = shownTable("netContributions");
  chk("  93 studies by 21 comparisons, in a box that can scroll too", shares.rows.length === 93 && shares.head.length === 22 && !!$("netContributions").querySelector(".net-scroll > table"), `${shares.rows.length} ${shares.head.length}`);
}
chk(`the screen was compared with R: contributions ${checked.contributions} times, designs ${checked.designs} times, leave-one-out ${checked.leaveOneOut} times, ranks ${checked.ranks} times, ${checked.simulated} of them with R's`,
  checked.contributions >= 20 && checked.designs >= 20 && checked.leaveOneOut >= 20 && checked.ranks >= 20 && checked.simulated >= 10);

finish("tests of Network mode");
