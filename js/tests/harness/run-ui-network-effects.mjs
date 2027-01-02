// =============================================================================
// run-ui-network-effects.mjs — Network mode with reported effects: one row per comparison
//
//   node js/tests/harness/run-ui-network-effects.mjs        (also part of run_tests.mjs, as its own process)
//
// The networks of `contrasts` in js/tests/crosscheck_network.json, which R wrote, are typed into the table, and the screen is compared with the numbers of R.
// Then the messages, the two kinds of data beside each other, rows, sessions and files. The calculation itself: run-network.mjs; study arms: run-ui-network.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fillNetwork, fillEffects, upload, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { networkState } from "../../ui/ui-network.js";
import { STUDIES, agrees, all, allText, backOf, checkScreen, inR, shownTable } from "./network-screen.mjs";

const REF = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url)));
const FIELDS = ["study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se"];
const rowsOf = ref => ref.rows.study.map((_, i) => FIELDS.map(f => ref.rows[f][i]));
const notShown = (rows, name) => `⚠ ${rows} of ${name.toLowerCase()} are kept but not shown. To see them, choose ${name} under Data.`;
const notShownHR = rows => `⚠ ${rows} of study arms are kept but not shown. To see them, first choose another measure, then choose Study arms under Data.`;
const inputs = i => [...$("netTableBody").rows[i].querySelectorAll("input")];
const rowText = r => [...r.querySelectorAll("input")].map(i => i.value).join("|");
const table = () => [...$("netTableBody").rows].filter(r => !r.classList.contains("row-pending-delete")).map(rowText);
const texts = rows => rows.map(r => r.map(v => v ?? "").join("|"));
const marked = i => inputs(i).map((el, c) => el.classList.contains("input-error") ? FIELDS[c] : "").filter(Boolean).join();
const messages = kind => [...$("netValidationWarnings").querySelectorAll(kind ? `.validation-block--${kind} > div` : ".validation-block > div")].map(b => b.textContent.replace(/\s+/g, " ").trim()).join("\n");
const heads = () => [...$("netTableHead").cells].map(c => c.textContent).slice(0, -1).join();
const options = () => [...$("netReference").options].map(o => o.textContent);
const input = el => el.dispatchEvent(new window.Event("input", { bubbles: true }));
const undo = () => $("undoToastBtn").click();
const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, ""));
const load = s => upload("sessionFile", "s.json", JSON.stringify(s));
const nonsense = /undefined|\bNaN\b|\[object|participant/i;

console.log("--- Against R ---");
// The study table, one row per comparison of the studies that are used: as typed, and the CI from R's SE. A CI and an SE share a column, and its heading says what it holds
const checkRows = (ref, measure) => (note, { method, level }) => {
  const z = inR(ref, { method, level }).crit;                        // R's quantile of the normal distribution for this level
  const shown = shownTable("netStudies").rows, back = backOf(measure), rows = rowsOf(ref), used = ref.studies.flatMap(s => rows.map((r, i) => [r, i]).filter(([r]) => r[0] === s.study));
  if (shown.length !== used.length) { note("study rows", `${shown.length}, R ${used.length}`); return; }
  const some = [6, 4].map(f => used.some(([r]) => r[f] !== null)), stars = new Set(ref.studies.filter(s => s.misfit > 0.15).map(s => s.study)), head = shownTable("netStudies").head;
  const typed = x => { const [m, e] = String(x).split("e"); return e ? `${m}\u00a0×\u00a010${[...String(+e)].map(c => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]).join("")}` : m; };
  for (const [r, i] of used) {
    const row = shown.find(x => x[0].replace(/\s\*$/, "") === r[0] && x[1] === `${r[1]} vs ${r[2]}`), y = ref.input.yi[i], half = z * ref.input.sei[i];
    const se = r[6] !== null && (some[1] ? "SE " : "") + typed(r[6]), ci = r[4] !== null && (some[0] ? "95% CI " : "") + `[${typed(r[4])}, ${typed(r[5])}]`;
    if (!row || row[2] !== typed(r[3]) || row[3] !== [se, ci].filter(Boolean).join(", ") || !all([row[4]], [back(y - half), back(y + half)])) note("study row", `${row?.join(" | ")}, typed ${r.join(" | ")}, R ${back(y - half)}`);
    else if (/\s\*$/.test(row[0]) !== stars.has(r[0])) note("study row, star", row[0]);
  }
  if (head.join() !== ["Study", "Comparison", `Reported ${measure}`, `Reported ${["SE", "95% CI"].filter((_, i) => some[i]).join(" or ")}`, `Calculated ${level}% CI`].join()) note("study table, headings", head);
  const said = screenText("netStudies"), multi = ref.studies.some(s => s.arms.length > 2), both = used.some(([r]) => r[6] !== null && r[4] !== null);
  if (said.includes("closest to the reported ones") !== multi || said.includes("the SE is used.") !== both || said.includes("divided by 2 × 1.96") !== used.some(([r]) => r[6] === null) || said.includes("* In this study") !== stars.size > 0) note("study table, note", said.slice(-900));
  for (const s of ref.studies.filter(s => stars.has(s.study))) { const x = said.match(new RegExp(`${s.study}, up to ([\\d.]+) SE`)); if (!x || !agrees(x[1], s.misfit)) note("misfit", x?.[0]); }
  if (!screenText("networkSummary").includes(`Data: Reported effects (${used.length} comparisons from ${ref.k} studies)`)) note("summary, data", screenText("networkSummary").slice(0, 300));
  const words = [...ref.studies, ...ref.leftOut].map(s => s.study).sort((a, b) => b.length - a.length).reduce((t, name) => t.replaceAll(name, ""), [allText(), screenText("networkGraphNote"), screenText("networkForestNote"), $("networkGraph").textContent].join(" "));
  if (/\barms?\b/.test(words)) note("arms", words.match(/.{30}\barms?\b/)?.[0]);
};
// Without `reference`: the first treatment by name, against which the file has its limits
async function compare(ref, { method = "REML", level = 95, t = false, better = "small", reference = ref.treatments[0] } = {}) {
  fillEffects(ref.measure, rowsOf(ref));
  choose("netMethod", method); choose("netCiMethod", t ? "t" : "normal"); choose("netCiLevel", String(level)); choose("netDirection", better); choose("netReference", reference);
  await run();
  if (!networkState.last) return chk(`${ref.name}: a run`, false, messages());
  checkScreen(ref.name, ref, ref.measure, { method, level, t, better, reference }, checkRows(ref, ref.measure));
}
const of = name => REF.contrasts.find(c => c.name === name);
// Every network, with the settings in turn
const TURNS = [{}, { method: "DL", better: "large" }, { level: 90 }, { t: true }, { level: 99, t: true }];
for (const [i, ref] of REF.contrasts.entries()) {
  if (ref.parts) {
    fillEffects(ref.measure, rowsOf(ref)); await run();
    chk(`${ref.name}: no results, and the message names them`, !networkState.last && ref.parts.every(p => p.every(name => messages("error").includes(name))), messages());
    continue;
  }
  await compare(ref, ref.df ? TURNS[i % TURNS.length] : {});
  const { misfits, leftOut } = networkState.last.arms, said = messages("warning"), left = screenText("netStudies");
  const toCheck = ref.studies.filter(s => s.misfit > 0.15).map(s => s.study);
  chk("  the studies left out, and those to check", leftOut.length === ref.leftOut.length && ref.leftOut.every(l => said.split("\n").some(m => m.includes(`${l.study}: `) && m.includes("This study is left out.")) && left.includes(`${l.study} (`))
    && misfits.join() === toCheck.join() && toCheck.every(name => said.includes(`${name} (up to `)) && said.includes("do not fit together") === toCheck.length > 0, said);
  chk("  the first treatment of the table, and the order of the menu", options()[0] === `${ref.treatments[ref.order[0]]} (first in the table)`, options().join());
  chk("  nothing that is not a number, and no participants", !nonsense.test(allText() + $("networkGraph").textContent + $("networkForestPlot").textContent + screenText("networkGraphNote") + screenText("networkForestNote")), allText().match(nonsense)?.[0]);
}
{
  await compare(of("hazard ratios, two decimals"), { level: 90 });
  const typedCI = shownTable("netStudies");
  chk("another CI level changes the CIs of the results and not what the typed CI means", typedCI.head.at(-1) === "Calculated 90% CI" && typedCI.head.at(-2) === "Reported SE or 95% CI", typedCI.head.join());
  const { mode, data, measure, arms } = networkState.last;
  chk("the results say what the data are", mode === "network" && data === "effects" && measure === "HR" && arms.data === "effects");
  // The title of Riley et al. (2018) in the list of references has the word: it says nothing about these data
  const both = [htmlText(await report()), await wordText()].map(t => t.replaceAll("individual participant data models", ""));
  chk("both reports: hazard ratios, no participants, nothing that is not a number", both.every(t => t.includes("Network meta-analysis: Hazard ratio (HR)") && t.includes("number of studies with the treatment") && !nonsense.test(t)), both.map(t => t.match(nonsense)?.[0]).join());
}

console.log("--- A design without which the network falls into parts ---");
{
  // Four treatments of one study join two groups of studies: a network of crosscheck_network_studies.json only
  const name = "a bridge of four arms", { rows } = STUDIES.cases.find(c => c.name === name), entry = STUDIES.networks.find(n => n.network === name);
  fillEffects("MD", rows.study.map((_, i) => FIELDS.map(f => rows[f]?.[i] ?? null)));
  await run();
  const design = entry.designs.find(d => d.parts), names = design.treatments.map(i => entry.treatments[i]).join(" vs ");
  const row = shownTable("netInconsistency", 2).rows.find(r => r[0].startsWith(names)), said = screenText("netInconsistency");
  chk("Q and df without it are R's sums over the parts", !!row && agrees(row[5], design.without.Q) && +row[6] === design.without.df && agrees(row[7], design.without.p), `${row}, R ${JSON.stringify(design.without)}`);
  chk("  and both things that it takes with it are said", design.lost.length > 0 && row?.[0] === `${names}\u00a0ᵃᵇ` && said.includes("ᵃ Without this design the network falls into parts: Q and df are the sums over the parts.")
    && said.includes("ᵇ Without this design at least one treatment is in no study: Q and df are those of the network of the others."), `${row?.[0]} / ${said.slice(-400)}`);
}

console.log("--- What the page says ---");
const A = [["S1", "A", "B", 0.8, 0.6, 1.07, null], ["S2", "B", "C", 0.9, null, null, 0.2], ["S3", "A", "C", 0.7, 0.5, 0.98, null]];
fillEffects("HR", A);
chk("the columns", heads() === "Study,Treatment 1,Treatment 2,HR,CI low,CI high,SE", heads());
chk("how to type: direction, ratios, SE of the logarithm, 95%, every pair", ["the HR of treatment 1 against treatment 2", "with its 95% CI or its SE", "Type the HR and its CI as ratios; the SE is that of the logarithm", "The CI must be a 95% CI, whatever CI width is set", "a row for every pair"].every(t => $("netDataNote").textContent.includes(t)) && !$("netDataNote").hidden, $("netDataNote").textContent);
choose("netMeasure", "MD");
chk("  for differences: 1 minus 2, and nothing about logarithms", heads().includes("Treatment 2,MD,CI low") && $("netDataNote").textContent.includes("the MD of treatment 1 against treatment 2 (1 minus 2)") && !/ratio|logarithm/.test($("netDataNote").textContent), $("netDataNote").textContent);
chk("  the titles of the columns too", !/ratio|logarithm/.test([...$("netTableHead").cells].map(c => c.title).join()) && (choose("netMeasure", "OR"), $("netTableHead").cells[6].title.includes("logarithm of the OR") && $("netTableHead").cells[3].title.startsWith("Odds ratio of treatment 1 against treatment 2")));
fillEffects("HR", []);
$("netTableBody").replaceChildren(); $("netAddRow").click(); choose("netReference", "");
chk("an empty table: what to do", screenText("netValidationWarnings") === "Type one row per comparison, or import a CSV file. Then click Run.", screenText("netValidationWarnings"));
chk("the button and the name of the table", $("netAddRow").textContent === "Add Comparison" && $("netTable").getAttribute("aria-label") === "Study data, one row per comparison");

console.log("--- Messages ---");
const THREE = (ab, ac, bc) => [["T", "A", "B", ...ab], ["T", "A", "C", ...ac], ["T", "B", "C", ...bc]];
const L = "This study is left out.";
// [what, measure, rows after those of A, kind of message, its text, marked cells of the first of them, in the study table and the reports (or null: the same as on the page), are there results?]
const CASES = [
  ["a number that is no number", "HR", [["D", "A", "B", "five", null, null, 0.2]], "warning", `D / A vs B: HR: “five” is not a number. ${L}`, "effect"],
  ["a decimal comma", "HR", [["D", "A", "B", "0,8", null, null, 0.2]], "warning", `D / A vs B: HR: “0,8” is not a number (use a decimal point). ${L}`, "effect", "D / A vs B: HR: “0,8” is not a number. This study is left out."],
  ["an SE that is no number beside a CI: not the same as no SE", "HR", [["D", "A", "B", 0.8, 0.6, 1.07, "x"]], "warning", `D / A vs B: SE: “x” is not a number. ${L}`, "se"],
  ["NA is an empty cell", "HR", [["D", "A", "B", "NA", "na", "", 0.2]], "warning", `D / A vs B: HR is missing. ${L}`, "effect"],
  ["a ratio below 0", "HR", [["D", "A", "B", -0.2, null, null, 0.2]], "warning", `D / A vs B: HR must be > 0 (type the HR and its CI as ratios, not as logarithms). ${L}`, "effect", "D / A vs B: HR must be > 0. This study is left out."],
  ["a limit that is 0", "OR", [["D", "A", "B", 0.8, 0, 2, null]], "warning", `D / A vs B: CI low must be > 0 (type the OR and its CI as ratios, not as logarithms). ${L}`, "ci_lo", "D / A vs B: CI low must be > 0. This study is left out."],
  ["an SE of 0", "MD", [["D", "A", "B", 0.8, null, null, 0]], "warning", `D / A vs B: SE must be > 0. ${L}`, "se"],
  ["a difference below 0 is fine", "MD", [["D", "A", "B", -0.8, -1, -0.6, null]], "warning", "", ""],
  ["limits in the wrong order", "HR", [["D", "A", "B", 0.8, 1.07, 0.6, null]], "warning", `D / A vs B: CI low must be below CI high. ${L}`, "ci_lo,ci_hi"],
  ["only one limit", "HR", [["D", "A", "B", 0.8, null, 1.07, null]], "warning", `D / A vs B: CI low is missing. ${L}`, "ci_lo"],
  ["neither a CI nor an SE", "HR", [["D", "A", "B", 0.8, null, null, null]], "warning", `D / A vs B: a CI or an SE is needed. ${L}`, "ci_lo,ci_hi,se"],
  ["no effect, no CI and no SE", "HR", [["D", "A", "B", null, null, null, null]], "warning", `D / A vs B: HR is missing; a CI or an SE is needed. ${L}`, "effect,ci_lo,ci_hi,se"],
  ["treatments called NA are names", "HR", [["D", "NA", "NA", 0.8, null, null, 0.2]], "warning", `D / NA vs NA: a treatment cannot be compared with itself. ${L}`, "treat2"],
  ["  also beside an empty cell", "HR", [["D", "NA", " ", 0.8, null, null, 0.2]], "warning", `D / NA: Treatment 2 is missing. ${L}`, "treat2"],
  ["a treatment against itself", "HR", [["D", "A", "A", 0.8, null, null, 0.2]], "warning", `D / A vs A: a treatment cannot be compared with itself. ${L}`, "treat2"],
  ["no treatment 2", "HR", [["D", "A", null, 0.8, null, null, 0.2]], "warning", `D / A: Treatment 2 is missing. ${L}`, "treat2"],
  ["no study", "HR", [[null, "A", "B", 0.8, null, null, 0.2]], "warning", "Row 4: Study is missing. This row is left out.", "study", "Row 4: Study is missing. This comparison is left out."],
  ["one bad row of three", "HR", THREE([0.8, null, null, 0.2], [0.7, null, null, 0.2], ["x", null, null, 0.2]), "warning", "T / B vs C: HR: “x” is not a number. This study is left out, because one of its comparisons cannot be used.", ""],
  ["outside its CI", "HR", [["D", "A", "B", "2.00", "0.50", "0.90", null]], "warning", `D: the HR of A vs B, 2.00, is outside its 95% CI (0.50 to 0.90). ${L}`, "effect,ci_lo,ci_hi"],
  ["SE and CI differ", "HR", [["D", "A", "B", 0.8, "0.60", 1.07, "0.30"]], "warning",
    `D: the SE and the 95% CI of A vs B differ by more than 10%: the SE is 0.30, but the CI (0.60 to 1.07) gives an SE of 0.148 for the logarithm of the HR. ${L} Correct them, or clear one of the two: the SE or both limits of the CI. The other is then used. The SE must be that of the logarithm of the HR.`, "ci_lo,ci_hi,se",
    "D: the SE and the 95% CI of A vs B differ by more than 10%: the SE is 0.30, but the CI (0.60 to 1.07) gives an SE of 0.148 for the logarithm of the HR. This study is left out."],
  ["  for a difference", "MD", [["D", "A", "B", 1, 0, 2, 0.1]], "warning", `D: the SE and the 95% CI of A vs B differ by more than 10%: the SE is 0.1, but the CI (0 to 2) gives an SE of 0.510. ${L} Correct them, or clear one of the two: the SE or both limits of the CI. The other is then used.`, "ci_lo,ci_hi,se",
    "D: the SE and the 95% CI of A vs B differ by more than 10%: the SE is 0.1, but the CI (0 to 2) gives an SE of 0.510. This study is left out."],
  ["a missing pair", "HR", THREE([0.8, null, null, 0.2], [0.7, null, null, 0.2], [0.9, null, null, 0.2]).slice(0, 2), "warning", `T: there is no row for B vs C, and a study needs a row for every pair of its treatments. ${L}`, ""],
  ["many missing pairs", "HR", [["D", "A", "B", 1, null, null, 1], ["D", "C", "E", 1, null, null, 1], ["D", "F", "G", 1, null, null, 1]], "warning", `D: there is no row for A vs C, A vs E, A vs F, A vs G, B vs C, B vs E and 6 other pairs, and a study needs a row for every pair of its treatments. ${L}`, ""],
  ["SEs that contradict each other", "HR", THREE([0.8, null, null, 0.1], [0.7, null, null, 0.9], [0.9, null, null, 0.1]), "warning",
    `T: the SEs of its comparisons (A, B and C) contradict each other, because of a wrong number or of rounding: one study cannot have them all. ${L} Check the SEs and CIs, and type them with more decimals if the study gives them.`, "",
    "T: the SEs of its comparisons (A, B and C) contradict each other, because of a wrong number or of rounding: one study cannot have them all. This study is left out."],
  ["extreme numbers", "MD", [["D", "A", "B", 1e200, null, null, 1]], "warning", `D: the numbers of A vs B are too large or too small to calculate with. ${L}`, "effect,se"],
  ["effects that do not fit together", "HR", THREE([0.5, null, null, 0.2], [0.7, null, null, 0.2], [0.5, null, null, 0.2]), "warning", "In a study with three treatments or more, the effect of one pair follows from the effects of the others. Here they do not fit together, by more than rounding to two decimals explains: T (up to ", ""],
  ["a very small SE", "MD", [["D", "A", "B", 1, null, null, 1e-6]], "warning", "The variance is set to 1e-8, the lowest that the app uses, and the study can get a very large weight: D.", ""],
  ["a treatment that vanishes", "HR", [["D", "A", "Q", 0.8, null, null, null]], "warning", "Not in the network, because no study that is used has it: Q.", "ci_lo,ci_hi,se"],
  ["names that look alike, in different columns", "HR", [["D", "b", "A", 0.8, null, null, 0.2]], "warning", "“B” and “b” are read as different treatments, but the names differ only in capitals or spaces. If they are the same, write them the same way.", "", "“B” and “b” are read as different treatments, but the names differ only in capitals or spaces."],
  ["a pair twice, the other way round, with spaces around a name", "HR", [["S1", " B", "A ", 1.2, null, null, 0.2]], "error", "S1: more than one row compares “A” and “B”. A study can have only one row for a pair of treatments, in either direction.", "treat1,treat2", null, false],
  ["separate parts", "HR", [["D", "P", "Q", 1.2, null, null, 0.2]], "error", "The network has 2 separate parts, and no study connects them. Part 1: A, B, C. Part 2: P, Q.", "", null, false],
];
for (const [what, m, more, kind, text, cells, inReport = null, works = true] of CASES) {
  const rows = m === "MD" || m === "OR" ? A.map(r => [...r.slice(0, 4), null, null, 0.3]) : A;
  fillEffects(m, [...rows, ...more]);
  const live = messages(kind), at = marked(3);
  await run();
  const found = text ? live.split("\n").some(line => line.slice(2).startsWith(text) && (kind === "error" || text.endsWith("up to ") || line.slice(2) === text)) : live === "";
  chk(`${what}: said while typing and by the run, ${works ? "with" : "without"} results`, found && at === cells && messages(kind) === live && !!networkState.last === works, `${live} / marked ${at} / results ${!!networkState.last}`);
  if (!works) continue;
  // The reports: the same, without what to do on the page; and the reason in the study table
  const { reportMessages, messages: said } = networkState.last, wanted = inReport ?? text;
  chk("  and in the words of the reports", !text || reportMessages.some(r => r.startsWith(wanted) && (text.endsWith("up to ") || r === wanted)) && reportMessages.length === said.length && !reportMessages.some(r => /clear one|type |write them/i.test(r)), reportMessages.join(" / "));
  const listed = screenText("netStudies").split("Left out: ")[1] ?? "";
  chk("  and below the study table, if something is left out", /left out/.test(text) ? listed.includes(wanted.replace(/ This (study|comparison) is left out.*$/, "").replace(/\.$/, "").split(/: | \/ /).slice(-1)[0]) : !listed || text.startsWith("Not in"), listed);
}
fillEffects("HR", [["S1", "A", "B", 0.8, null, null, null]]);
chk("only a study that cannot be used: one error that points to the reasons", messages("error").endsWith("No study can be used, for the reasons given below.") && messages("warning").includes("a CI or an SE is needed"), messages());
fillEffects("HR", [["S1", "A", "B", 0.8, null, null, 0.2], ["S1", "B", "A", 0.8, null, null, null]]);
chk("a pair twice, and one of them has an error: both are said", messages("error").includes("more than one row compares") && messages("warning").includes("S1 / B vs A: a CI or an SE is needed."), messages());
fillEffects("HR", [["<img src=x onerror=1>", "<b>x</b>", "<B>X</B>", 2, 0.5, 0.9, null], ["S", "<b>x</b>", "y", 0.8, null, null, 0.2], ["<i>T</i>", "<b>x</b>", "y", 0.8, 0.6, 1.07, 0.9], ["<i>U</i>", "<b>x</b>", "y", 0.8, null, null, 0.2], ["<i>U</i>", "z", "y", 0.8, null, null, 0.2],
  ["<i>V</i>", "<b>x</b>", "y", 0.5, null, null, 0.2], ["<i>V</i>", "<b>x</b>", "z", 0.5, null, null, 0.2], ["<i>V</i>", "y", "z", 0.5, null, null, 0.2]]);
await run();
chk("names are shown as text, never as markup", !!networkState.last && !document.querySelector("#netTableWrap img, #netTableWrap b, #netTableWrap i, #networkSection img, #networkSection b, #networkSection i, #netReference b") && messages().includes("<i>V</i> (up to") && messages().includes("<b>x</b>"), messages());

console.log("--- Two kinds of data ---");
const ARMS = [["a1", "x", 5, 50], ["a1", "y", 8, 50], ["a2", "y", 9, 60], ["a2", "z", 4, 60]];
const earlier = table();
fillNetwork("OR", ARMS);
chk("study arms: as before, without the texts for effects", heads() === "Study,Treatment,Events,n" && $("netDataNote").hidden && $("netDataLock").hidden && $("netAddRow").textContent === "Add Arm" && $("netData").value === "arms" && !$("netData").disabled);
await run();
const results = allText();
choose("netData", "effects");
chk("the other kind keeps its own rows, and the results are out of date", earlier.length === 8 && table().join("\n") === earlier.join("\n") && heads().includes("Treatment 2,OR") && $("staleBanner").style.display === "block" && allText() === results);
fillEffects("OR", A);
choose("netData", "arms");
chk("  back to study arms: nothing is lost", table().join("\n") === texts(ARMS).join("\n") && messages() === notShown("3 rows", "Reported effects"), `${table()} ${messages()}`);
choose("netData", "effects");
chk("  and to the effects", table().join("\n") === texts(A).join("\n"), table().join("\n"));
choose("netMeasure", "MD");
chk("another measure keeps the effects as typed, and checks them by its own rules", table().join("\n") === texts(A).join("\n") && heads().includes(",MD,"));
inputs(0)[3].value = "-0.8"; inputs(0)[4].value = "-1"; choose("netReference", "");
chk("  −0.8 is a mean difference", messages() === notShown("4 rows", "Study arms"), messages());
choose("netMeasure", "HR");
chk("  but not a hazard ratio", messages().includes("S1 / A vs B: HR must be > 0") && table()[0] === "S1|A|B|-0.8|-1|1.07|", messages());
const describedBy = () => $("netData").getAttribute("aria-describedby");
chk("HR locks the menu, and says why: title, text and description", $("netData").disabled && $("netData").value === "effects" && $("netData").title.startsWith("Hazard ratios can only be analysed as reported effects") && describedBy() === "netDataLock" && $("netDataLock").textContent === $("netData").title && !$("netDataLock").hidden);
choose("netMeasure", "OR");
chk("  another measure unlocks it, and the data stay effects", !$("netData").disabled && $("netData").value === "effects" && !$("netData").title && !describedBy() && $("netDataLock").hidden && heads().includes(",OR,"));
choose("netData", "arms");
$("announcer").textContent = "";
choose("netMeasure", "HR");
await until("the announcement", () => $("announcer").textContent.includes("Hazard ratios can only be analysed"));
chk("from study arms HR goes to the effects, and that is announced", heads().includes(",HR,") && table()[1] === texts(A)[1]);
choose("netMeasure", "RR"); choose("netData", "arms");
chk("  and the study arms are still there", table().join("\n") === texts(ARMS).join("\n"), table().join("\n"));
// What is kept for another measure survives them
fillNetwork("MD", [["m1", "x", 5, 2, 50], ["m1", "y", 6, 2, 50]]);
choose("netMeasure", "HR"); choose("netMeasure", "OR"); choose("netData", "arms"); choose("netMeasure", "MD");
chk("means typed for MD come back after HR and OR", table().join() === "m1|x|5|2|50,m1|y|6|2|50", table().join());

// Rows of the kind that is not shown: said below the table, on the page only
fillEffects("HR", []); fillNetwork("OR", []); choose("netReference", "");
chk("empty rows of the other kind are not mentioned", messages() === "", messages());
fillNetwork("OR", ARMS); choose("netMeasure", "HR");
chk("arms, then HR: the empty table, what to do, and where the arms are", messages() === notShownHR("4 rows") && screenText("netValidationWarnings").startsWith("Type one row per comparison,"), screenText("netValidationWarnings"));
await run();
chk("  a run has nothing to analyse, and the message stays", !networkState.last && messages() === notShownHR("4 rows") && $("outputPlaceholder").textContent.includes("Nothing to analyse yet"), `${messages()} ${$("outputPlaceholder").textContent}`);
choose("netMeasure", "OR");
chk("  OR again: still the effects, and how to get the arms", $("netData").value === "effects" && messages() === notShown("4 rows", "Study arms"), messages());
choose("netData", "arms");
chk("  which then are there, without a message", table().join("\n") === texts(ARMS).join("\n") && messages() === "", messages());
fillNetwork("OR", [["a1", "x", 5, 50]]); choose("netData", "effects");
chk("  one row: singular", messages() === "⚠ 1 row of study arms is kept but not shown. To see it, choose Study arms under Data.", messages());
fillNetwork("OR", ARMS); fillEffects("OR", A); await run();
{
  const both = [htmlText(await report()), await wordText()], { messages: said, reportMessages } = networkState.last;
  chk("  not in the results and the reports", messages() === notShown("4 rows", "Study arms") && !/not shown/.test([allText(), ...both, ...said, ...reportMessages].join()), messages());
}
inputs(0)[0].dispatchEvent(new window.KeyboardEvent("keydown", { key: "C", ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
chk("  and after Clear, which empties only the table that is shown", table().join() === "||||||" && messages() === notShown("4 rows", "Study arms"), messages());

// A study and treatments called NA, as arms: names like any other, with the same numbers
{
  const named = f => ARMS.map(([s, t, ...rest]) => [f(s), f(t), ...rest]), numbers = () => JSON.stringify([networkState.last.res.est, networkState.last.res.se]);
  fillEffects("OR", []); fillNetwork("OR", named(x => x)); await run();
  const plain = numbers();
  fillNetwork("OR", named(x => x === "a1" || x === "y" ? "NA" : x)); await run();
  chk("study arms: a study and a treatment called NA", networkState.last && messages() === "" && numbers() === plain && networkState.last.res.treatments.includes("NA") && shownTable("netStudies").rows.some(r => r[0] === "NA" && r[1] === "NA"), messages());
  fillNetwork("OR", [...ARMS, ["NA", "", 1, 10], ["", "NA", 1, 10], ["NA", "NA", "NA", 10]]); choose("netReference", "");
  chk("  and only empty names are missing", ["NA: Treatment is missing. ", "Row 6: Study is missing. ", "NA / NA: Events is missing. "].every(m => messages().includes(m)), messages());
}

console.log("--- Rows ---");
fillEffects("HR", A); choose("netReference", "");
chk("the menu of references: both columns, in the order of the table", options().join() === "A (first in the table),A,B,C", options().join());
const key = (el, k) => el.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, altKey: true, bubbles: true, cancelable: true }));
key(inputs(0)[0], "ArrowDown");
chk("Alt+↓ moves a row, and with it the first treatment", table()[1] === texts(A)[0] && options().join() === "B (first in the table),B,C,A", `${table()} ${options()}`);
key(inputs(1)[3], "ArrowUp");
chk("  and Alt+↑ moves it back", table().join("\n") === texts(A).join("\n"));
$("netTableBody").rows[0].querySelector(".remove-btn").click();
chk("a deleted row is gone at once, and is named", table().length === 2 && screenText("undoToast").includes("S1 / A vs B") && (await session()).network.effects.length === 2, screenText("undoToast"));
undo();
chk("  and Undo brings it back", table().join("\n") === texts(A).join("\n"));
$("netTableBody").rows[1].querySelector(".remove-btn").click();
choose("netData", "arms"); choose("netData", "effects");
chk("a deletion is final once the data change", table().length === 2 && $("undoToast").hidden, table().join("\n"));
fillEffects("HR", A);
$("netTableBody").rows[2].querySelector(".clear-btn").click();
chk("a cleared row is empty", table()[2] === "||||||");
undo();
chk("  and Undo fills it again, with the kind of data and the lock", table()[2] === texts(A)[2] && $("netData").disabled && heads().includes(",HR,"), table()[2]);
fillNetwork("OR", ARMS); fillEffects("OR", A);
inputs(0)[0].dispatchEvent(new window.KeyboardEvent("keydown", { key: "C", ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
chk("Ctrl+Shift+C clears the table that is shown", table().join() === "||||||" && (await session()).network.rows.length === ARMS.length && $("netData").value === "effects");
undo();
chk("  and Undo brings it back", table().join("\n") === texts(A).join("\n") && (await session()).network.rows.length === ARMS.length);
await new Promise(r => setTimeout(r, 50));                                          // the names follow the table
const unnamed = [...$("netTableBody").querySelectorAll("input, button")].filter(el => !el.getAttribute("aria-label"));
const named = [inputs(1)[5], inputs(1)[2], $("netTableBody").rows[1].querySelector(".remove-btn")].map(el => el.getAttribute("aria-label")).join(" / ");
chk("every cell and button has a name that says which row it is in", !unnamed.length && named === "CI high, S2 B C / Treatment 2, row 2 / Remove comparison, S2 B C", named);
choose("netData", "arms");
await new Promise(r => setTimeout(r, 50));
chk("  and with study arms the names of arms", $("netTableBody").rows[0].querySelector(".remove-btn").getAttribute("aria-label") === "Remove arm, a1 x", $("netTableBody").rows[0].querySelector(".remove-btn").getAttribute("aria-label"));

console.log("--- Sessions and files ---");
fillNetwork("OR", ARMS); fillEffects("OR", [...A, ["S4", " A", "B ", "0.80", "five", "", ""]]);
const s = await session();
chk("a session has the kind of data and the rows of both, as typed", s.network.data === "effects" && s.network.rows.length === 4 && s.network.effects.length === 4 && JSON.stringify(s.network.effects[3]) === JSON.stringify({ study: "S4", treat1: " A", treat2: "B ", effect: "0.80", ci_lo: "five" }), JSON.stringify(s.network));
await load({ version: 1, settings: {}, studies: [] });
chk("a session without a network empties both", $("netData").value === "arms" && table().join() === "|||" && messages() === "" && (choose("netData", "effects"), table().join() === "||||||"), table().join());
await load(s);
chk("  and its table comes back", $("netData").value === "effects" && table()[3] === "S4| A|B |0.80|five||" && table().length === 4, table().join("\n"));
chk("  saved again as before", JSON.stringify(await session()) === JSON.stringify(s));
choose("netData", "arms");
chk("  the study arms too", table().join("\n") === texts(ARMS).join("\n"), table().join("\n"));
await load({ version: 1, settings: {}, studies: [] });
$("undoToast").hidden = true;
fillEffects("HR", A);
await load({ version: 1, settings: {}, studies: [] });
chk("reported effects alone are work: loading something else can be undone", !$("undoToast").hidden && (undo(), table().join("\n") === texts(A).join("\n")), table().join("\n"));
const { data, effects, ...older } = s.network;
await load({ ...s, network: older });
chk("a session without the kind of data has study arms", $("netData").value === "arms" && table().join("\n") === texts(ARMS).join("\n") && $("csvWarning").style.display !== "block");
await load({ ...s, network: { ...s.network, measure: "HR" } });
chk("a session of hazard ratios locks the menu", $("netData").disabled && heads().includes(",HR,"));
await load({ ...s, network: { ...s.network, measure: "HR", data: "arms" } });
chk("hazard ratios with study arms: the effects, and a message", $("netData").disabled && $("netData").value === "effects" && table().length === 4 && screenText("csvWarning") === "Hazard ratios need reported effects, so the study arms of this session are kept but not shown." && messages().includes("4 rows of study arms are kept but not shown."), screenText("csvWarning"));
await load({ ...s, network: { ...s.network, measure: "HR", data: "arms", rows: [] } });
chk("  without arms it does not say that they are kept", screenText("csvWarning") === "Hazard ratios need reported effects, so Data is set to Reported effects." && !messages().includes("not shown"), `${screenText("csvWarning")} ${messages()}`);
await load({ ...s, network: { ...s.network, measure: "HR", data: "arms", method: "x" } });
chk("  a value that cannot be used is a sentence of its own", screenText("csvWarning") === "The session has values that cannot be used, so the defaults apply instead: network τ² method. Hazard ratios need reported effects, so the study arms of this session are kept but not shown.", screenText("csvWarning"));
// Files: the table that is shown goes out as it is; a file of study arms goes to the study arms, also with HR, and the effects stay
fillNetwork("OR", ARMS); fillEffects("HR", A);
const file = await download("export");
chk("export: the effects as typed", file.replace(/^\uFEFF/, "").trim().split(/\r?\n/).join(" ") === `study,treat1,treat2,hr,ci_lo,ci_hi,se ${texts(A).map(r => r.replaceAll("|", ",")).join(" ")}`, file);
await upload("csvFile", "arms.csv", "study,treatment,events,n\nq1,x,5,50\nq1,y,6,50\n");
chk("import: the preview says that the kind of data changes", screenText("importPreview").includes("one row per study arm, so Data changes to Study arms. The reported effects in the table are kept.") && screenText("importPreview").includes("measure OR"), screenText("importPreview"));
const back = "The measure changes from HR to OR: choose HR again when you go back to the reported effects.";
chk("  that the measure changes, and that the stored arms are replaced", screenText("importPreview").includes(back) && screenText("importPreview").includes("The file replaces the 4 rows of study arms that are kept but not shown now."), screenText("importPreview"));
choose("netMeasure", "RR");
chk("  but not if the file has the measure of the menu", !screenText("importPreview").includes("The measure changes") && screenText("importPreview").includes("The file replaces"), screenText("importPreview"));
choose("netMeasure", "HR");
$("previewImport").click();
chk("  after it the page says that the effects are not shown", messages().endsWith(notShown("3 rows", "Reported effects").slice(2)), messages());
chk("  the file is in the table of study arms", $("netData").value === "arms" && !$("netData").disabled && $("netMeasure").value === "OR" && table().join() === "q1|x|5|50,q1|y|6|50", table().join());
choose("netData", "effects");
chk("  and the effects are still there", table().join("\n") === texts(A).join("\n"), table().join("\n"));
await upload("csvFile", "effects.csv", file);
chk("a file of effects goes to the table of effects", $("previewImport").textContent === "Import to Network Table" && screenText("importPreview").includes("measure HR"), screenText("importPreview"));
$("previewImport").click();
chk("  and leaves the study arms as they are", $("netData").value === "effects" && $("netMeasure").value === "HR" && table().join("\n") === texts(A).join("\n") && (await session()).network.rows.length === 2, table().join("\n"));
fillNetwork("OR", []); fillEffects("HR", []);
await upload("csvFile", "arms.csv", "study,treatment,events,n\nq1,x,5,50\nq1,y,6,50\n");
chk("with both tables empty the preview does not speak of rows", screenText("importPreview").includes("so Data changes to Study arms.") && !/are kept|measure changes|replaces/.test(screenText("importPreview")), screenText("importPreview"));
$("previewImport").click();
chk("  and nothing is hidden after it", !messages().includes("not shown"), messages());

finish("tests of Network mode with reported effects");
