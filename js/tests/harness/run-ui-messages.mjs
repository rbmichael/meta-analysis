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
same("no errors in the console", errors, []);

finish("tests of messages and presses");
