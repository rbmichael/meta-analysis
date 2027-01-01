// =============================================================================
// run-ui-messages.mjs — empty rows, the messages below the table, and quick or double presses
//
//   node js/tests/harness/run-ui-messages.mjs        (also part of run_tests.mjs, as its own process)
//
// The page of a first visit and the tour are checked in a real browser: scripts/browser_checks.mjs.
// =============================================================================
import { $, window, until, choose, cell, modCell, fill, fillMV, addModerator, removeTag, upload, run, download, report, htmlText, screenText, chk, finish } from "./ui-test-env.mjs";

const errors = [];
const consoleError = console.error;
console.error = (...args) => { errors.push(args.join(" ")); consoleError(...args); };

const wait = ms => new Promise(r => setTimeout(r, ms));
const settle = () => wait(200);                            // the cells are checked 150 ms after the last key
const fire = (el, type, more = {}) => el.dispatchEvent(new window.Event(type, { bubbles: true, ...more }));
const key = (el, k, more) => el.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...more }));
const ctrlEnter = async () => { key(document.body, "Enter", { ctrlKey: true }); await wait(20); await until("run", () => !$("run").disabled); };
const clearAll = () => key(document.body, "C", { ctrlKey: true, shiftKey: true });
const type = async (input, value) => { input.value = value; fire(input, "input"); await settle(); };
const rows = () => [...$("inputTable").rows].slice(1);
const mvRows = () => [...$("mvTableBody").rows];
const mvCell = (row, col) => mvRows()[row].querySelectorAll("input")[col];
const messages = (id = "validationWarnings") => [...$(id).querySelectorAll(".validation-block > div")].map(d => d.textContent.replace(/^(❌|⚠) /, ""));
const mvMessages = () => messages("mvValidationWarnings");
const inBlock = (kind, text, id = "validationWarnings") => [...$(id).querySelectorAll(`.validation-block--${kind} > div`)].some(d => d.textContent.includes(text));
const badge = () => $("inputStaleBadge").hidden ? "" : screenText("inputStaleBadge");
const same = (label, got, want) => chk(label, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
// The cells of a table that holds the rows: type them as far as given, then let the page check them
const typeRows = async (effect, data) => { fill(effect, data); fire(cell(1, 0), "input"); await settle(); };
const standard = () => $("modeStandard").click();
const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, ""));
const load = async data => { await upload("sessionFile", "session.json", JSON.stringify(data)); await wait(20); };
const importCSV = async text => { await upload("csvFile", "data.csv", text); $("previewImport").click(); await wait(20); };

const HINT = "Type one study per row, or import a CSV file. Then click Run.";
const HINT_MV = "Type one row per study and outcome, or import a CSV file. Then click Run.";
const NOTHING = "Nothing to analyse yet: type your studies into the table, or import a CSV file.";
const NOT_RUN = "Run the analysis to see results.";
const hint = (id = "validationWarnings") => $(id).querySelector(".input-hint")?.textContent ?? "";

console.log("--- A first visit ---");
chk("one empty row in each table", rows().length === 1 && mvRows().length === 1);
same("no messages", messages(), []);
same("  also not in Multivariate mode", mvMessages(), []);
chk("  and no red cells", !document.querySelector(".input-error, .row-error"));
same("what to do, below the table", [hint(), hint("mvValidationWarnings")], [HINT, ""]);
$("modeMultivariate").click();
same("  in Multivariate mode", hint("mvValidationWarnings"), HINT_MV);
standard();

console.log("--- Run with only empty rows ---");
for (const [mode, switchTo, id] of [["Standard", standard, "validationWarnings"], ["Multivariate", () => $("modeMultivariate").click(), "mvValidationWarnings"]]) {
  switchTo();
  for (const [how, start] of [["Run", run], ["Ctrl+Enter", ctrlEnter]]) {
    $(mode === "Standard" ? "addStudy" : "mvAddRow").click();
    await start();
    same(`${mode}, ${how}: one message next to Run and under Results`, [badge(), screenText("outputPlaceholder")], [NOTHING, NOTHING]);
    same("  and none below the table", messages(id), []);
    chk("  the hint is not shown beside it", document.body.classList.contains("nothing-to-run"));
  }
  await type(mode === "Standard" ? cell(1, 0) : mvCell(0, 0), "Smith");
  const id2 = mode === "Standard" ? "validationWarnings" : "mvValidationWarnings";
  chk(`${mode}: the message and the hint go when something is typed`, !badge() && screenText("outputPlaceholder") === NOT_RUN && !hint(id2), badge() || screenText("outputPlaceholder"));
  clearAll();
  same("  the hint is back after Ctrl+Shift+C", [hint(id2), document.body.classList.contains("nothing-to-run")], [mode === "Standard" ? HINT : HINT_MV, false]);
}
standard();

console.log("--- Empty rows between filled ones ---");
const G = [["a", "0.1", "0.04", "x", ""], ["b", "0.6", "0.05", "x", ""], ["c", "0.35", "0.02", "y", ""], ["d", "-0.2", "0.06", "y", ""]];
const EMPTY = ["", "", "", "", ""];
const output = async () => [screenText("results"), screenText("studyTable"), screenText("subgroupTable"), messages().join(" | "), htmlText(await report()).replace(/\d{1,2}:\d\d(:\d\d)?|\d{4}-\d\d-\d\d|\d{1,2}[./]\d{1,2}[./]\d{4}/g, "")].join("\n");
await typeRows("GENERIC", G);
await run();
const without = await output();
await typeRows("GENERIC", [EMPTY, G[0], G[1], EMPTY, G[2], G[3], EMPTY]);
await run();
chk("the same results, messages and report as without them", (await output()) === without, messages().join(" | "));
same("no message about them", messages().filter(m => /Row \d|left out/.test(m)), []);
await typeRows("GENERIC", [G[0], EMPTY, ["", "0.3", "", "", ""], G[1]]);
same("a partly filled row is named by its place in the table", messages().filter(m => m.includes("left out")), ["Row 3: vi is missing. This row is left out."]);
key(cell(3, 0), "ArrowUp", { altKey: true });
same("  also after it is moved", messages().filter(m => m.includes("left out")), ["Row 2: vi is missing. This row is left out."]);
for (const [what, col] of [["a group", 3], ["a cluster", 4]]) {
  await typeRows("GENERIC", [G[0], EMPTY]);
  await type(cell(2, col), "x");
  chk(`a row with only ${what} typed is not empty`, messages().includes("Row 2: yi and vi are missing. This row is left out."), messages().join(" | "));
}
await typeRows("GENERIC", [G[0], G[1], EMPTY]);
addModerator("dose", ["1", "2"]);
await type(modCell(3, "dose"), "5");
chk("so is one with only a moderator value", messages().includes("Row 3: yi and vi are missing. This row is left out."), messages().join(" | "));
removeTag("modTags", "dose");
same("  until the moderator is removed", messages().filter(m => m.includes("left out")), []);

console.log("--- Sessions and CSV files ---");
await typeRows("GENERIC", [EMPTY, G[0], EMPTY, ["", "0.3", "", "", ""]]);
const saved = await session();
same("a session has every row with something typed", saved.studies.map(s => [s.study, s.inputs.yi]), [["a", "0.1"], ["", "0.3"]]);
same("  so does a CSV file", (await download("export")).trim().split(/\r?\n/).slice(1).length, 2);
await load({ ...saved, studies: [] });
chk("a session without studies gives one empty row", rows().length === 1 && !messages().length, rows().length);
await importCSV("Study,yi,vi\n");
chk("a CSV file without rows is refused", $("previewImport").disabled && /no rows of data/.test($("previewProblems").textContent), $("previewProblems").textContent);
$("previewCancel").click();
await load(saved);
chk("a loaded session has its messages", messages().includes("Row 2: vi is missing. This row is left out."), messages().join(" | "));

console.log("--- What is said about a row ---");
const LEFT = " This row is left out.";
const CASES = [                             // type, cells, what is said of the row "s"
  ["MD", ["", "2", "30", "8", "2", "28"], "m1 is missing."],
  ["MD", ["", "", "30", "8", "2", "28"], "m1 and sd1 are missing."],
  ["MD", ["NA", "2", "30", "8", "2", "28"], "m1 is missing."],
  ["MD", ["abc", "2", "30", "8", "2", "28"], "m1: “abc” is not a number."],
  ["MD", ["0,5", "2", "30", "8", "2", "28"], "m1: “0,5” is not a number (use a decimal point)."],
  ["MD", ["-1e300", "1e200", "30", "8", "2", "28"], "no effect size can be calculated from these numbers (are some far too large or too small?)."],
  ["MD_paired", ["10", "2", "8", "2", "30", "0,7"], "r: “0,7” is not a number (use a decimal point)."],     // not the default 0.5
  ["SMD1", ["10", "2", "30", "x"], "ref: “x” is not a number."],
  ["SMCC", ["10", "2", "8", "2", "30", "1"], "r = 1 with sd_pre equal to sd_post means that every subject changed by the same amount, so there is no SD to standardize with."],
  ["SMCC", ["10", "2", "8", "3", "30", "1"], ""],                       // metafor: yi -1.9477, vi 0.0966
  ["SMCC", ["10", "2", "8", "2", "30", "-1"], ""],                      // metafor: yi -0.4869, vi 0.0373
  ["RTET", ["1", "30", "10000", "1"], ""],                              // metafor: yi -0.99965
  ["RTET", ["1000000000", "1", "1", "1000000000"], "the tetrachoric correlation of this table cannot be calculated: it is too close to −1 or 1, or the counts are too extreme."],
  ["RTET", ["45", "5", "10", "40"], ""],
  ["PHI", ["0", "0", "5", "5"], "a + b must be above 0."],
  ["OR", ["0", "0", "0", "0"], "a, b, c and d are all 0."],
  ["HR", ["1.2", "2", "1"], "ci_lo must be below ci_hi."],
  ["GOR", ["5 0", "0 5"], "no odds ratio can be calculated: no subject of one group is in a higher category than a subject of the other."],
  ["GOR", ["1 2", "1 2 3"], "counts1 and counts2 must have the same number of categories."],
  ["GOR", ["", "1 2 3"], "counts1 is missing."],
  ["ARAW", ["1.2", "5", "50"], "alpha must be strictly between 0 and 1."],
];
for (const [effect, cells, said] of CASES) {
  await typeRows(effect, [["s", ...cells, "", ""]]);
  same(`${effect} ${cells.join(" | ")}`, messages().filter(m => m.startsWith("s: ") && m.endsWith(LEFT)), said ? [`s: ${said}${LEFT}`] : []);
}
// Where ± is, said once: only if a mean or SD of a group that has an n is missing, and there is no summary yet
const WHERE = "Does a study report a median, SE or CI instead of a mean or SD? Click ± in its row to enter it.";
const FULL = ["8", "2", "28", "", ""], hints = () => messages().filter(m => m === WHERE).length;
for (const [what, effect, rows, n] of [
  ["a mean", "MD", [["s", "", "2", "30", ...FULL]], 1], ["an SD", "MD", [["s", "1", "", "30", ...FULL]], 1], ["both, in two rows", "MD", [["s", "", "", "30", ...FULL], ["t", "NA", "", "30", ...FULL]], 1],
  ["an SD of VR", "VR", [["s", "", "30", "2", "28", "", ""]], 1], ["the n too: still being typed", "MD", [["s", "", "", "", ...FULL]], 0], ["only the n", "MD", [["s", "1", "2", "", ...FULL]], 0],
  ["nothing", "MD", [["s", "1", "2", "30", ...FULL]], 0], ["nothing, but a mean is no number", "MD", [["s", "x", "2", "30", ...FULL]], 0], ["a count of an odds ratio", "OR", [["s", "1", "", "3", "4", "", ""]], 0],
]) { await typeRows(effect, rows); same(`missing: ${what}`, hints(), n); }
await typeRows("GENERIC", [["A & B", "0.3", "1e-12", "", ""], G[0]]);
chk("a variance below 1e-8: a large weight, and the name as it was typed", messages().some(m => m.startsWith("A & B: the variance is set to 1e-8") && m.includes("large weight")), messages().join(" | "));
await typeRows("MD", [["small", "1", "2", "5", "8", "2", "28", "g", ""], ["bad", "", "2", "5", "8", "2", "28", "g", ""]]);
chk("advice only for rows that are analysed, without a second warning sign", messages().includes("small: small sample size (n1 < 10)") && !messages().some(m => m.startsWith("bad: small")) && !$("validationWarnings").textContent.includes("⚠️"), messages().join(" | "));
chk("  a group is counted with those only", messages().includes("Group “g” has only one study (small)."), messages().join(" | "));
chk("  a row that is left out is a warning, said once", inBlock("warning", "bad: m1") && !$("validationWarnings").querySelector(".validation-block--error"), $("validationWarnings").textContent);
await typeRows("MD", [["bad", "", "2", "5", "8", "2", "28", "", ""]]);
chk("without any row to analyse there is an error", inBlock("error", "No study can be analysed yet"), messages().join(" | "));
await run();
same("  and the run says where to look", badge(), "No valid studies to analyse. See the messages below the table.");
await typeRows("GENERIC", [["<img src=x>", "", "1", "", ""], ["<b>n</b>", "1", "1", "<i>g</i>", ""]]);
chk("typed text is shown as typed", !$("validationWarnings").querySelector("img, b, i") && messages().includes("<img src=x>: yi is missing. This row is left out.")
  && messages().includes("Group “<i>g</i>” has only one study (<b>n</b>)."), $("validationWarnings").innerHTML);

await typeRows("RBIS", [["s", "0.1", "60", "0.004", "", ""]]);
chk("a small proportion is not shown as 0.00", messages().includes("s: extreme group proportion (p = 0.004) — biserial estimate may be unstable"), messages().join(" | "));

console.log("--- The messages belong to what the table holds ---");
const BAD = ["bad", "", "1", "", ""];
const gone = label => same(label, messages(), []);
const lines = () => messages().filter(m => m.includes("left out"));
// The rows stay when the effect type changes: the messages are those of the new type, and name what was set aside
const ofNewType = (label, kept, rows) => same(label, messages(), ["No study can be analysed yet: complete or correct at least one row.",
  `Values typed under ${kept} are not used by this effect type. They are kept, and come back with an effect type that has ${kept.includes(" and ") ? "these columns" : "this column"}.`,
  ...rows.map(r => `${r}: m1, sd1, n1, m2, sd2 and n2 are missing. This row is left out.`)]);
await typeRows("OR", [["s", "1", "", "", "", "", ""]]);
chk("there is a message", lines().length === 1);
choose("effectType", "MD");
ofNewType("after another effect type, those of the new type", "a", ["s"]);
await typeRows("GENERIC", [G[0], G[1], G[2], BAD]);
choose("effectType", "SMD");
ofNewType("  also in a filled table", "yi and vi", ["a", "b", "c", "bad"]);
await typeRows("GENERIC", [G[0], G[1], G[2], BAD]);
rows()[3].querySelector(".remove-btn").click();
same("deleting the row removes its message", lines(), []);
$("undoToastBtn").click();
same("  Undo brings it back", lines(), ["bad: yi is missing. This row is left out."]);
rows()[3].querySelector(".clear-btn").click();
same("clearing the row removes it", lines(), []);
await typeRows("GENERIC", [G[0], G[1], G[2], BAD]);
clearAll();
gone("Ctrl+Shift+C: no messages");
await importCSV("Study,yi,vi,dose\na,0.1,0.04,1\nb,0.6,0.05,high\nc,,0.02,3\n");
chk("an imported file has its messages", lines().includes("c: yi is missing. This row is left out."), messages().join(" | "));
await typeRows("GENERIC", [G[0], G[1], G[2]]);
addModerator("age", ["1", "high", "3"]);
await type(modCell(2, "age"), "high");
chk("a moderator value that is not a number", messages().includes("b: age is “high”, which is not a number. This row is left out of the meta-regression."), messages().join(" | "));
removeTag("modTags", "age");
same("  no message without the moderator", messages().filter(m => m.includes("age")), []);
addModerator("width", ["1", "2", "3"], "scaleMod");
await type(modCell(2, "width"), "high");
removeTag("scaleModTags", "width");
same("  nor without a scale moderator", messages().filter(m => m.includes("width")), []);
await typeRows("GENERIC", [BAD]);
await run();
chk("a run that fails says so", badge().startsWith("No valid studies"), badge());
await type(cell(1, 1), "0.2");
chk("  until the table is changed", !badge() && screenText("outputPlaceholder") === NOT_RUN, badge());

console.log("--- Multivariate ---");
const MV = [["s1", "o1", "0.1", "0.04"], ["s1", "o2", "0.3", "0.05"], ["s2", "o1", "0.4", "0.02"], ["s2", "o2", "0.2", "0.03"], ["s3", "o1", "0.5", "0.04"], ["s3", "o2", "0.6", "0.05"]];
const mvTyped = async (data, moderators) => { fillMV(data, moderators); fire(mvCell(0, 0), "input"); await settle(); };
const mvLines = () => mvMessages().filter(m => m.includes("left out"));
await mvTyped(MV);
await run();
const mvWithout = screenText("results"), mvNotes = mvMessages();
await mvTyped([["", "", "", ""], ...MV.slice(0, 3), ["", "", "", ""], ...MV.slice(3)]);
await run();
chk("empty rows: the same results and messages", screenText("results") === mvWithout && JSON.stringify(mvMessages()) === JSON.stringify(mvNotes), mvMessages().join(" | "));
for (const [cells, said] of [
  [["s4", "o1", "0.1", ""], "s4 / o1: Variance (vi) is missing."],
  [["s4", "o1", "0.1", "0"], "s4 / o1: Variance (vi) must be above 0."],
  [["s4", "", "x", "1"], "s4: Outcome ID is missing; Effect (yi): “x” is not a number."],
  [["", "", "1", "1"], "Row 8: Study ID and Outcome ID are missing."],
]) {
  await mvTyped([...MV, ["", "", "", ""], cells]);
  same(`row ${cells.join(" | ")}`, mvLines(), [`${said} This row is left out.`]);
}
await mvTyped([...MV, ["s3", "o2", "9", "1"]]);
chk("a second row with the same study and outcome is named", mvMessages().includes("s3 / o2: a second row with this Study ID and Outcome ID. Only the first one is used."), mvMessages().join(" | "));
await mvTyped([...MV, ["s4", "o1", "0.1", ""]]);
mvRows()[6].querySelector(".remove-btn").click();
same("deleting the row removes its message", mvLines(), []);
$("undoToastBtn").click();
same("  Undo brings it back", mvLines().length, 1);
mvRows()[6].querySelector(".clear-btn").click();
same("clearing the row removes it", mvLines(), []);
await mvTyped(MV.map((r, i) => [...r, i === 2 ? "" : i === 3 ? "high" : String(i)]), ["dose"]);
const lacking = ["s2 / o1: dose is missing. This row is left out.", "s2 / o2: dose: “high” is not a number. This row is left out."];
same("rows without a moderator value are named before the run", mvLines(), lacking);
await run();
same("  and after it", mvLines(), lacking);
removeTag("mvModTags", "dose");
same("  not without the moderator", mvLines(), []);
standard();
await typeRows("GENERIC", [BAD]);
$("modeMultivariate").click();
chk("after a change of mode each table has its own messages", mvLines().length === 0 && !mvMessages().some(m => m.includes("bad")), mvMessages().join(" | "));
standard();
same("  and back", lines(), ["bad: yi is missing. This row is left out."]);

console.log("--- Quick or double presses ---");
await typeRows("GENERIC", [G[0], G[1], G[2]]);
await run();
const once = screenText("results");
const forests = () => $("forestSection").querySelectorAll("#forestPlot > *").length;
const marks = forests();
$("run").click(); $("run").click();
key(document.body, "Enter", { ctrlKey: true }); key(document.body, "Enter", { ctrlKey: true });
await wait(50); await until("run", () => !$("run").disabled);
chk("Run and Ctrl+Enter pressed twice: one result", screenText("results") === once && forests() === marks && !badge(), badge());
standard();
cell(1, 1).value = "0.11"; fire(cell(1, 1), "input");
await run(); await settle();
chk("Run at once after typing: the results are not out of date", !badge(), badge());
rows()[0].querySelector(".remove-btn").click(); rows()[0].querySelector(".remove-btn").click();
$("undoToastBtn").click();
same("delete pressed twice, then Undo: the row is back", rows().map(r => r.querySelector("input").value), ["a", "b", "c"]);
cell(rows().length, 0).focus();
key(document.activeElement, "ArrowUp", { altKey: true });
key(document.activeElement, "ArrowUp", { altKey: true });
same("Alt+Up twice moves a row two places", rows().map(r => r.querySelector("input").value), ["c", "a", "b"]);
chk("  and the cell keeps the focus", document.activeElement === cell(1, 0));
$("addStudy").click(); $("addStudy").click(); $("addStudy").click();
chk("Add row three times: three empty rows, no messages about them", rows().length === 6 && !lines().length, `${rows().length}; ${lines().join()}`);
const label = $("export").textContent;
$("export").click(); await wait(20); $("export").click(); await wait(1700);
same("a button pressed again while it says Saved gets its name back", $("export").textContent, label);

// A deletion that waits in each table: the second one must not leave the first behind
await mvTyped(MV);
mvRows()[0].querySelector(".remove-btn").click(); mvRows()[0].querySelector(".remove-btn").click();
$("undoToastBtn").click();
same("Multivariate: delete twice, then Undo", mvRows().length, 6);
const before = mvRows().length;
mvRows()[0].querySelector(".remove-btn").click();
standard();
rows()[0].querySelector(".remove-btn").click();
chk("a deletion in the other table ends the one that waits", mvRows().length === before - 1 && !$("undoToast").hidden, mvRows().length);
$("undoToastBtn").click();

$("modeMultivariate").click();
await run();
const std = rows().map(r => r.querySelector("input").value);
clearAll();
chk("Ctrl+Shift+C in Multivariate mode clears that table", mvRows().length === 1 && mvCell(0, 0).value === "", mvRows().length);
same("  not the hidden one", rows().map(r => r.querySelector("input").value), std);
chk("  and removes the results", $("exportReportHTML").disabled && !badge() && screenText("outputPlaceholder") === NOT_RUN && hint("mvValidationWarnings") === HINT_MV, `${badge()} ${screenText("outputPlaceholder")}`);
standard();

await typeRows("GENERIC", [G[0], G[1], G[2]]);
await run();
const other = await session();
other.studies = other.studies.slice(0, 2);
$("run").click();
await load(other);
await until("run", () => !$("run").disabled);
chk("a session loaded during a run: no results of the old data", $("exportReportHTML").disabled || !htmlText(await report()).includes("| c |"), screenText("results").slice(0, 100));
$("run").click(); $("modeMultivariate").click();
await until("run", () => !$("run").disabled);
standard();
$("run").click(); choose("effectType", "MD");
await until("run", () => !$("run").disabled);
// What a screen reader hears and where the keyboard is. The browser's own names, and contrast: scripts/browser_checks.mjs.
console.log("--- Names of the cells ---");
while ($("inputTable").querySelector(".remove-mod-btn")) $("inputTable").querySelector(".remove-mod-btn").click();
const labels = (row, table = "inputTable") => [...$(table).rows[row].querySelectorAll("input, button")].map(el => el.getAttribute("aria-label"));
const yiNames = () => rows().map(r => r.querySelectorAll("input")[1].getAttribute("aria-label"));
const typed = async (input, value) => { await type(input, value); await wait(50); };      // the names wait 200 ms
await typeRows("GENERIC", [G[0], G[1], ["", "0.3", "0.01", "", ""]]);
same("a row is named by its column and its study", labels(1), ["Study, row 1", "yi, a", "vi, a", "Group, a", "Cluster, a", "Remove study, a", "Clear row, a"]);
same("  without a label by its place", labels(3), ["Study, row 3", "yi, row 3", "vi, row 3", "Group, row 3", "Cluster, row 3", "Remove row 3", "Clear row 3"]);
await typed(cell(2, 0), "Smith 2001");
same("  a label that is typed", yiNames(), ["yi, a", "yi, Smith 2001", "yi, row 3"]);
await typed(cell(3, 0), "a");
same("  the same label twice: with the place", yiNames(), ["yi, a, row 1", "yi, Smith 2001", "yi, a, row 3"]);
key(cell(3, 0), "ArrowUp", { altKey: true }); await wait(20);
same("after a row is moved", yiNames(), ["yi, a, row 1", "yi, a, row 2", "yi, Smith 2001"]);
$("addStudy").click(); await wait(20);
same("after a row is added", yiNames().at(-1), "yi, row 4");
rows()[0].querySelector(".remove-btn").click(); await wait(20);
same("after a row is removed: the others count again", yiNames().slice(1), ["yi, a", "yi, Smith 2001", "yi, row 3"]);
$("undoToastBtn").click(); await wait(20);
rows()[0].querySelector(".clear-btn").click(); await wait(20);
same("after a row is cleared: its place again", labels(1).slice(1, 3), ["yi, row 1", "vi, row 1"]);
$("undoToastBtn").click(); await wait(20);
addModerator("year", rows().map((_, i) => 2001 + i)); await wait(20);
chk("a moderator column", labels(1).includes("year, a, row 1"), labels(1).join());
same("  its header: the name without the button", [...$("inputTable").rows[0].cells].find(th => th.dataset.mod === "year").getAttribute("aria-label"), "year");
choose("effectType", "MD"); await wait(20);
same("after another effect type", labels(1).slice(1, 4), ["m1, a, row 1", "sd1, a, row 1", "n1, a, row 1"]);
$("inputTable").querySelector(".remove-mod-btn").click(); choose("effectType", "GENERIC"); await wait(20);
$("modeMultivariate").click();
await mvTyped(MV); await wait(250);
const mvName = [".mv-study-id", ".mv-outcome-id"].map(c => mvRows()[0].querySelector(c).value).join(" ");
same("Multivariate: by study and outcome", labels(1, "mvTable").slice(0, 3), ["Study ID, row 1", "Outcome ID, row 1", `Effect (yi), ${mvName}`]);
standard();

console.log("--- Where the focus is, and what is said ---");
// What was announced: it is written 100 ms after the last message, and another message in that time starts the wait again, so an empty announcer is looked at again, for a second
const said = async (ms = 150) => { await wait(ms); for (let i = 0; i < 20 && $("announcer")?.textContent === ""; i++) await wait(50); return $("announcer")?.textContent ?? "(nothing)"; };
const mouse = el => { fire(el, "pointerdown"); el.click(); };
const active = () => document.activeElement.getAttribute("aria-label") ?? document.activeElement.id;
await typeRows("GENERIC", [G[0], G[1], G[2]]);
let remove = rows()[1].querySelector(".remove-btn");
remove.focus(); key(remove, "Enter"); remove.click();
same("a row removed with the keyboard: the focus is on Undo", active(), "undoToastBtn");
key(document.activeElement, "Tab");
same("  Tab goes back to the next row", active(), "Remove study, c");
$("undoToastBtn").focus(); key($("undoToastBtn"), "Enter"); $("undoToastBtn").click();
same("  Undo goes back to the row", active(), "Remove study, b");
await wait(1200);                                           // messages about what was typed before are said 1 s after the last change: not together with the next one
remove = rows()[1].querySelector(".remove-btn");
remove.focus(); mouse(remove);
same("removed with the mouse: the focus stays in the table", active(), "Remove study, c");
same("  and Undo is offered in words", await said(), "\"b\" removed. Undo is available.");
$("undoToastBtn").click();

$("variablesPanelBtn").focus(); key($("variablesPanelBtn"), "Enter"); $("variablesPanelBtn").click();
chk("a panel opened with the keyboard has the focus", $("variablesPanel").contains(document.activeElement), active());
const help = $("variablesPanel").querySelector(".help-btn");
help.focus(); help.click(); await until("help", () => $("helpPopover").style.display === "block");
key(document.activeElement, "Escape");
same("Escape closes the help, not the panel under it", [$("helpPopover").style.display, $("variablesPanel").hidden], ["none", false]);
chk("  with the focus back on its button", document.activeElement === help, active());
key(document.activeElement, "Escape");
same("  the next one closes the panel", [$("variablesPanel").hidden, active()], [true, "variablesPanelBtn"]);

await typeRows("GENERIC", [G[0], G[1], G[2]]);
await run();
chk("the end of a run is said", (await said()).includes("Analysis complete."), await said(0));
$("run").focus(); key($("run"), "Enter"); $("run").click(); await until("run", () => !$("run").disabled); await wait(20);
chk("  with the keyboard, the focus goes to the results", document.activeElement === document.querySelector("#outputSection h2"), active());
same("  a column header of the study table", [...$("studyTable").querySelectorAll("th")].map(th => th.scope), Array($("studyTable").querySelectorAll("th").length).fill("col"));
same("  the study names its row", $("studyTable").querySelector("tbody tr td").getAttribute("role"), "rowheader");
same("  the export buttons are told apart", document.querySelector('.export-btn[data-target="forestPlot"]').getAttribute("aria-label"), "SVG: Forest plot");
$("toggleInput").click();
await type(cell(1, 1), "zz");
chk("a new message below the table is said once the typing has stopped", (await said(1200)).includes("This row is left out"), await said(0));
if ($("announcer")) $("announcer").textContent = "";
await type(cell(1, 1), "zzz");
chk("  not again while it says the same", !(await said(1200)).includes("This row is left out") || messages().join().includes("zzz"), await said(0));

console.log("--- A field that is left after the run ---");
// A browser fires "change" when a field that was typed in loses the focus: after Ctrl+Enter that is after the run
const OUT_OF_DATE = "Results out of date — click Run";
const panels = ["inputControls", "variablesPanel", "advancedSettings", "mvSettings", "inputTableWrap", "mvTableWrap"];
const textFields = () => [...new Set(panels.flatMap(id => [...$(id).querySelectorAll("input")]))].filter(el => el.type !== "checkbox");
const nameOf = el => el.id || el.dataset.mod || el.className || `cell ${el.closest("td").cellIndex}`;
const goesOld = (el, event) => { fire(el, event); return !!badge(); };
await typeRows("GENERIC", [G[0], G[1], G[2], G[3]]);
addModerator("dose", ["1", "2", "3", "5"]);
addModerator("width", ["2", "1", "3", "4"], "scaleMod");
await mvTyped(MV.map((r, i) => [...r, String(i)]), ["age"]);
for (const [mode, change, typedIds] of [
  ["Standard", standard, ["fsnTrivial", "bayesMu0", "bayesSigmaMu", "bayesSigmaTau", "selCuts", "selWeights", "rveRho"]],
  ["Multivariate", () => $("modeMultivariate").click(), ["mvRho"]],
]) {
  change();
  await run();
  const fields = textFields();
  chk(`${mode}: all typed settings and cells of both tables are looked at`, fields.length > 40 && typedIds.every(id => fields.includes($(id))) && fields.some(el => el.dataset.mod === "dose") && fields.some(el => el.matches(".mv-mod-cell")), fields.length);
  const late = [];
  for (const el of fields) if (goesOld(el, "change")) { late.push(nameOf(el)); await run(); }
  same(`${mode}: leaving a field does not mark the new results as out of date`, late, []);
  for (const id of typedIds) {
    chk(`${mode}: typing in ${id} does, at once`, !badge() && goesOld($(id), "input") && badge() === OUT_OF_DATE, badge());
    await run();
  }
  const other = mode === "Standard" ? [cell(1, 1), modCell(1, "dose"), modCell(1, "width")] : [mvCell(0, 2), mvCell(0, 4)];
  for (const el of other) {
    chk(`${mode}: so does typing in ${nameOf(el)}`, !badge() && goesOld(el, "input"), badge());
    await run();
  }
}
for (const [id, value] of [["mvSlopes", "common"], ["mvCiLevel", "90"], ["mvStruct", "Diag"]]) {
  $(id).value = value;
  chk(`a menu does so when it changes: ${id}`, !badge() && goesOld($(id), "change"), badge());
  await run();
}

console.log("--- One confidence level, two menus ---");
const levels = () => `${$("ciLevel").value} ${$("mvCiLevel").value}`, modified = () => ["advancedBadge", "mvBadge"].map(id => $(id).style.display !== "none").join();
$("resetMv").click();
$("resetAdvanced").click();
same("after both resets", [levels(), modified()], ["95 95", "false,false"]);
for (const id of ["ciLevel", "mvCiLevel"]) for (const reset of ["resetAdvanced", "resetMv"]) {
  choose(id, "90");
  same(`${id} at 90%: both menus`, [levels(), modified()], ["90 90", "true,true"]);
  $(reset).click();
  same(`  after ${reset}`, [levels(), modified()], ["95 95", "false,false"]);
  await run();
  chk("  what is shown is what is calculated", screenText("results").includes(`${$("mvCiLevel").value}% CI`), screenText("results").slice(0, 200));
}
choose("mvCiLevel", "99");
const at99 = await session();
$("resetMv").click();
await load(at99);
same("a session: both menus", [levels(), modified()], ["99 99", "true,true"]);
await load({ ...at99, settings: { ...at99.settings, ciLevel: undefined } });
same("  one without a level", [levels(), modified()], ["95 95", "false,false"]);

console.log("--- The import button names the table that is filled ---");
const MV_FILE = "study_id,outcome_id,yi,vi\n" + MV.map(r => r.join(",")).join("\n"), FILE = "Study,yi,vi\na,0.1,0.04\nb,0.6,0.05\nc,0.2,0.05\n";
const TO_MV = "Import to MV Table", TO_STANDARD = "Import to Standard Table", importName = () => screenText("previewImport"), advised = () => $("previewMvHint").style.display !== "none";
const preview = text => upload("csvFile", "data.csv", text).then(() => wait(20));
const multivariate = () => $("modeMultivariate").click();
standard();
await preview(MV_FILE);
same("opened in Standard mode", importName(), TO_STANDARD);
chk("  with the advice to change to Multivariate mode", advised());
multivariate();
same("  after a switch to Multivariate mode", importName(), TO_MV);
chk("  without that advice", !advised());
standard();
same("  and back", importName(), TO_STANDARD);
chk("  the advice too", advised());
$("previewImport").click();
chk("  the rows go into that table", !$("modeMultivariate").classList.contains("active") && rows().length === 6);
multivariate();
await preview(MV_FILE);
same("opened in Multivariate mode", importName(), TO_MV);
chk("  without the advice", !advised());
choose("previewDelimSep", ";");
same("  read with another separator it is no multivariate file", importName(), TO_STANDARD);
choose("previewDelimSep", ",");
same("  and with the right one it is", importName(), TO_MV);
clearAll();
$("previewImport").click();
chk("  the rows go into that table", $("modeMultivariate").classList.contains("active") && mvRows().length === 6);
await preview(FILE);
same("a file that does not fit Multivariate mode", importName(), TO_STANDARD);
$("previewImport").click();
chk("  goes into the Standard table, which is then shown", !$("modeMultivariate").classList.contains("active") && rows().length === 3);
const inStandard = await session();
multivariate();
await preview(MV_FILE);
await load(inStandard);
chk("a session loaded while the preview is open closes it", $("importPreview").style.display === "none");
await preview(MV_FILE);
same("  the next preview has the right name", importName(), TO_STANDARD);
$("previewCancel").click();

same("no errors in the console", errors, []);

finish("tests of messages and presses");
