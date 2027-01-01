// =============================================================================
// run-ui-files.mjs — files and saved work: no data is lost without a message, and no text of a file runs as markup
//
//   node js/tests/harness/run-ui-files.mjs        (also part of run_tests.mjs, as its own process)
//
// CSV files that are damaged or written differently, a change of effect type, Undo, autosave that is blocked, full or
// taken by another tab, markup in every text of a file, and random changes to the table. What needs a real browser is in scripts/browser_checks.mjs.
// =============================================================================
import { effectProfiles } from "../../core/profiles.js";
import { $, window, until, choose, cell, modCell, modColumns, fill, fillMV, fillNetwork, addModerator, removeTag, upload, run, download, report, screenText, chk, finish } from "./ui-test-env.mjs";

const BOM = "\uFEFF", DRAFT = "meta-analysis-draft";
const parse = text => JSON.parse(text.replace(/^\uFEFF/, ""));
const session = async () => parse(await download("saveSession"));
const load = data => upload("sessionFile", "session.json", typeof data === "string" ? data : JSON.stringify(data));
const rowsOf = rows => [...rows].map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|"));
const table = () => rowsOf([...$("inputTable").rows].slice(1)), mvTable = () => rowsOf($("mvTableBody").rows), netTable = () => rowsOf($("netTableBody").rows);
const lines = () => table().join("\n");
// Fills the table and lets the page check it, as after typing
const choosing = (type, rows) => { fill(type, rows); typeIn(cell(1, 0), cell(1, 0).value); };
const csv = content => upload("csvFile", "data.csv", content);
const importCSV = async content => { await csv(content); $("previewImport").click(); };
const problems = () => $("previewProblems")?.textContent ?? "";
const messages = () => [...$("validationWarnings").querySelectorAll(".validation-block > div")].map(d => d.textContent.slice(2));
const undo = () => $("undoToast").hidden ? null : $("undoToastLabel").textContent;
const press = (key, mods) => document.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, ...mods }));
const clearAll = () => press("C", { ctrlKey: true, shiftKey: true });
const typeIn = (el, value) => { el.value = value; el.dispatchEvent(new window.Event("input", { bubbles: true })); };
const Y = [["a", -0.1, 0.04], ["b", 0.62, 0.05], ["c", 0.35, 0.02], ["d", -0.2, 0.06], ["e", 0.9, 0.05]];
const generic = Y.map(r => [...r, "", ""]);
const BLANK = { version: 1, settings: { effectType: "GENERIC" }, moderators: [], studies: Y.map(([study, yi, vi]) => ({ study, inputs: { yi: String(yi), vi: String(vi) } })) };
const start = () => load(BLANK);

console.log("--- CSV files that are written differently ---");
const utf16 = text => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
await start();
await importCSV(Buffer.from("Study;yi;vi\r\nMüller;0,1;0,04\r\nRené;0,5;0,05\r\n", "latin1"));
chk("Windows-1252, as Excel writes CSV: accented letters", lines() === "Müller|0.1|0.04||\nRené|0.5|0.05||", lines());
await csv(Buffer.from("Study,yi,vi\nMüller,0.1,0.04\n", "latin1"));
chk("  and the preview says how the file was read", problems().includes("Windows-1252") && !$("previewImport").disabled, problems());
await importCSV(utf16("Study\tyi\tvi\r\nMüller\t0.1\t0.04\r\n"));
chk("UTF-16, as Excel writes Unicode text", lines() === "Müller|0.1|0.04||", lines());
await importCSV("Study,yi,vi\ra,0.1,0.04\rb,0.5,0.05\r");
chk("lines that end with CR only", lines() === "a|0.1|0.04||\nb|0.5|0.05||", lines());
await importCSV('Study,yi,vi\n12" pipe,0.1,0.04\n"b ""x""",0.5,0.05\n');
chk("a quote inside a value does not swallow the rows after it", lines() === '12" pipe|0.1|0.04||\nb "x"|0.5|0.05||', lines());
await importCSV('Study,yi,vi,"sample\nsize"\n"Smith\r\n2001",0.1,0.04,7\nb,0.5,0.05,8');
chk("a line break in a cell or a name becomes a space", lines() === "Smith 2001|0.1|0.04|||7\nb|0.5|0.05|||8" && modColumns().join() === "sample size", `${lines()} ${modColumns()}`);
await importCSV("yi;vi\n0,1;0,04\n0,5;0,05\n");
chk("semicolons and decimal commas in every value", lines() === "|0.1|0.04||\n|0.5|0.05||", lines());

await importCSV(" VI , Yi ,extra, STUDY ,Group\n0.04, 0.1 ,7, a ,g\n0.05,0.5,8,b");
chk("columns in another order, in capitals, with spaces, and one too many", lines() === "a|0.1|0.04|g||7\nb|0.5|0.05|||8" && modColumns().join() === "extra", `${lines()} ${modColumns()}`);
await importCSV("study,yi\na,0.1");
chk("a column that is missing", lines() === "a|0.1|||", lines());

console.log("--- Export and import give the same table ---");
const labels = ['He said "no", twice', "=1+2", "+x", "-y", "@z", "'quoted'", "", "Müller; Sons\ttab"];
await start();
await load({ ...BLANK, moderators: [{ name: 'a,b "c"', type: "categorical" }],
  studies: labels.map((study, i) => ({ study, inputs: { yi: String(i), vi: "0.04" }, group: i % 2 ? "=g" : "", cluster: i % 3 ? "c,1" : "", moderators: { 'a,b "c"': i % 2 ? "" : "-u" } })) });
const difficult = lines(), difficultMods = modColumns().join();
const exported = await download("export");
await start();
await importCSV(exported);
chk("quotes, commas, leading = + - @ and blank cells", lines() === difficult && modColumns().join() === difficultMods, `${lines()}\n${difficult}`);

console.log("--- One number, one meaning ---");
await importCSV("Study;yi;vi;dose;m\na;−0,5;0,04;−1,5;1,000\nb;0,5;0,05;NA;2,5\nc;0,7;0,05;2;3\nd;0,1;0,02;3;4");
chk("a minus sign as printed (U+2212), with a decimal comma", table()[0].startsWith("a|−0.5|0.04|||−1.5|"), table()[0]);
chk("in a file with decimal commas, 1,000 is one", modCell(1, "m").value === "1.000", modCell(1, "m").value);
chk("NA among numbers is a missing number, not a category", [...$("inputTable").querySelectorAll('[data-mod="dose"] input')].every(i => i.dataset.modType === "continuous" && !i.classList.contains("input-error")), messages().join(" / "));
await importCSV("Study;yi;vi;n\na;1;2;1,000\nb;2;2;250");             // nothing else says what the comma is
chk("1,000 is not read as 1 where the file has no other comma", modCell(1, "n").value === "1,000" && modCell(1, "n").dataset.modType === "continuous", modCell(1, "n").value);
chk("  the cell is marked, and the message names it", modCell(1, "n").classList.contains("input-error") && messages().some(m => m.startsWith("a: n is “1,000”")), messages().join(" / "));
await start();
choosing("GENERIC", [["a", "−0.5", "0.04", "", ""], ["b", "1,000", "0.05", "", ""], ["c", "0x10", "0.05", "", ""], ["d", "0.1", "0.02", "", ""], ["e", "0.3", "0.02", "", ""]]);
await until("messages", () => messages().some(m => m.startsWith("b: yi")));
chk("in a cell too", !cell(1, 1).classList.contains("input-error") && messages().includes("b: yi: “1,000” is not clear: type 1000 or 1.000 with a point. This row is left out.")
  && messages().includes("c: yi: “0x10” is not a number. This row is left out."), messages().join(" / "));
await run();
const withPrinted = screenText("results");
cell(1, 1).value = "-0.5"; await run();
chk("  with the same result as a hyphen", withPrinted === screenText("results") && withPrinted.length > 100, withPrinted.slice(0, 100));

console.log("--- Files that cannot be imported leave the table ---");
const refused = async (label, content, say) => {
  await start();
  await csv(content);
  const shown = $("importPreview").style.display !== "none";
  const text = shown ? problems() : $("csvWarning").style.display === "block" ? $("csvWarning").textContent : "";
  chk(label, say.test(text) && (!shown || $("previewImport").disabled) && lines().startsWith("a|-0.1|0.04"), `${text} / ${table()[0]}`);
  $("previewCancel").click();
};
await refused("a quote that is never closed", 'Study,yi,vi\nx,0.1,0.04\n"y,0.5,0.05\nz,0.2,0.04', /quote .* row 3 is never closed/);
await refused("column names only", "Study,yi,vi\n", /no rows of data/);
await refused("an Excel file", Buffer.from([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 8, 0, 1, 2, 3]), /not a CSV file/);
await refused("a picture", Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13]), /not a CSV file/);
await refused("a session file", JSON.stringify(BLANK), /session file.*Load Session/);
await refused("another JSON file", '{"a": 1}', /JSON file/);
await refused("an empty file", "", /empty/);
await start();
await csv("Study,yi,vi,,yi\n a ,0,5,0,04\nb,1,0.05,note,2,extra");
chk("more values than column names", /2 rows \(the first is row 2\)|Row 3 has/.test(problems()), problems());
chk("a column without a name", /no column name: column 4/.test(problems()), problems());
chk("a column name twice", /more than one column “yi”/.test(problems()), problems());
$("previewCancel").click();
await load({ version: 1 });
chk("a session file with nothing in it is refused", /cannot be read/.test($("csvWarning").textContent) && lines().startsWith("a|"), $("csvWarning").textContent);

console.log("--- Another effect type keeps what was typed ---");
await load({ version: 1, settings: { effectType: "SMD" }, moderators: [{ name: "year", type: "continuous" }],
  studies: [{ study: "s1", inputs: { m1: "5", sd1: "2", n1: "30", m2: "4", sd2: "2", n2: "31" }, group: "g", cluster: "c", moderators: { year: "2001" } },
            { study: "s2", inputs: { m1: "6", sd1: "2", n1: "20", m2: "4", sd2: "2", n2: "21" }, moderators: { year: "2002" } }] });
const smd = lines();
choose("effectType", "OR");
chk("labels, group, cluster and moderators stay", lines() === "s1|||||g|c|2001\ns2|||||||2002", lines());
chk("  and the page says what is set aside", messages().some(m => m.startsWith("Values typed under m1, sd1, n1, m2, sd2 and n2 are not used")), messages().join(" / "));
const keptSession = await session();
choose("effectType", "SMD");
chk("they come back with the type", lines() === smd && !messages().some(m => m.startsWith("Values typed")), lines());
await start();
await load(keptSession);
chk("they are saved in a session", $("effectType").value === "OR" && (choose("effectType", "SMD"), lines() === smd), lines());
choose("effectType", "MD");
chk("columns of the same name carry over", lines() === smd, lines());
await load({ version: 1, settings: { effectType: "ZCOR" }, studies: [{ study: "x", inputs: { r: "0.3", n: "50" } }] });
choose("effectType", "SMD_paired");
chk("a correlation does not become the r of a pre-post design", table()[0] === "x|||||50|||", table()[0]);
typeIn(cell(1, 6), "0.8");
choose("effectType", "ZCOR");
chk("  and comes back", table()[0] === "x|0.3|50||", table()[0]);
choose("effectType", "SMD_paired");
chk("  as does the pre-post r", table()[0] === "x|||||50|0.8||", table()[0]);
$("inputTable").rows[1].querySelector(".clear-btn").click();
choose("effectType", "ZCOR");
chk("a cleared row keeps nothing", table()[0] === "x||||" || table()[0] === "||||", table()[0]);

console.log("--- What replaces or removes typed data can be undone ---");
const undone = async (label, act, expected) => {
  const before = lines(), beforeMods = modColumns().join(), work = await session();
  await act();
  const changed = lines() !== before || modColumns().join() !== beforeMods, offer = undo();
  if (offer) $("undoToastBtn").click();
  const back = lines() === before && modColumns().join() === beforeMods;
  chk(label, changed && !!offer && (!expected || offer === expected) && back, `${offer}: ${lines()}`);
  if (!back) await load(work);                          // so that the next check starts from the same table
};
await start();
addModerator("m", [1, 2, 3, 4, 5]);
$("robDomainInput").value = "Blinding"; $("addRobDomain").click();
const rate = value => { const s = $("robDataGrid").querySelector("select"); s.value = value; s.dispatchEvent(new window.Event("change")); };
rate("High");
await undone("Ctrl+Shift+C", () => clearAll(), "Table cleared");
await undone("importing a file", () => importCSV("Study,yi,vi\nz,1,1"), "Table replaced by the file");
chk("  the moderators and settings come back too", modCell(5, "m").value === "5");
await undone("loading a session", () => load({ ...BLANK, studies: [{ study: "z", inputs: { yi: "1", vi: "1" } }] }), "Session loaded");
await undone("removing a moderator by its tag", () => removeTag("modTags", "m"), "Moderator “m” removed");
await undone("removing a moderator by its column", () => $("inputTable").querySelector(".remove-mod-btn").click());
await undone("clearing a row", () => $("inputTable").rows[1].querySelector(".clear-btn").click(), "Row cleared");
addModerator("z", [5, 4, 3, 2, 1], "scaleMod");
await undone("removing a scale moderator", () => removeTag("scaleModTags", "z"));
removeTag("robDomainTags", "Blinding");
chk("removing a risk-of-bias domain", undo() === "Risk-of-bias domain “Blinding” removed", undo());
$("undoToastBtn").click();
chk("  the ratings come back", $("robDataGrid").querySelector("select")?.value === "High");
clearAll();
typeIn(cell(1, 0), "new");
chk("an offer to undo ends when something is typed", undo() === null, undo());
await start();
fill("GENERIC", []);
clearAll();
chk("nothing to undo in an empty table", undo() === null, undo());

console.log("--- Multivariate ---");
fillMV([["s1", "o1", 0.1, 0.02, 11, 21], ["s1", "o2", 0.5, 0.03, 12, 22]], ["x", "y"]);
$("mvTableBody").dispatchEvent(new window.Event("input", { bubbles: true }));
removeTag("mvModTags", "x");
chk("removing the first of two moderators keeps the values of the second", mvTable().join(" ") === "s1|o1|0.1|0.02|21 s1|o2|0.5|0.03|22", mvTable().join(" "));
chk("  and can be undone", undo() === "Moderator “x” removed", undo());
$("undoToastBtn").click();
chk("  with both columns", mvTable().join(" ") === "s1|o1|0.1|0.02|11|21 s1|o2|0.5|0.03|12|22", mvTable().join(" "));
clearAll();
chk("Ctrl+Shift+C", mvTable().join() === "|||||" && undo() === "Table cleared", mvTable().join(" "));
$("undoToastBtn").click();
chk("  undone", mvTable().length === 2, mvTable().join(" "));
const mvBefore = mvTable().join(" ");
for (const [label, content, say] of [["a quote that is never closed", 'study_id,outcome_id,yi,vi\ns,o,0.1,0.04\n"t,o,1,1', /never closed/], ["column names only", "study_id,outcome_id,yi,vi\n", /no rows of data/]]) {
  await csv(content);
  chk(`import: ${label} is refused`, say.test(problems()) && $("previewImport").disabled && mvTable().join(" ") === mvBefore, problems());
  $("previewCancel").click();
}
await importCSV(Buffer.from("study_id;outcome_id;yi;vi;dose\r\nMüller;o1;-0,5;0,04;1,5\r\nMüller;o2;0,2;0,05;2\r\n", "latin1"));
chk("import: Windows-1252 and decimal commas", mvTable().join(" ") === "Müller|o1|-0.5|0.04|1.5 Müller|o2|0.2|0.05|2", mvTable().join(" "));
chk("  can be undone", undo() === "Table replaced by the file", undo());
$("undoToastBtn").click();
chk("  to the table as it was", mvTable().join(" ") === mvBefore, mvTable().join(" "));
$("modeStandard").click();

console.log("--- Network ---");
fillNetwork("OR", [["s1", "a", 5, 50], ["s1", "b", 6, 50]]); choose("netReference", "b");
clearAll();
chk("Ctrl+Shift+C", netTable().join() === "|||" && undo() === "Table cleared", netTable().join(" "));
$("undoToastBtn").click();
chk("  undone, with the reference treatment", netTable().join(" ") === "s1|a|5|50 s1|b|6|50" && $("netReference").value === "b", `${netTable().join(" ")} ${$("netReference").value}`);
const netBefore = netTable().join(" ");
for (const [label, content, say] of [["a quote that is never closed", 'study,treatment,events,n\ns,a,1,4\n"t,o,1,1', /never closed/], ["column names only", "study,treatment,events,n\n", /no rows of data/]]) {
  await csv(content);
  chk(`import: ${label} is refused`, say.test(problems()) && $("previewImport").disabled && netTable().join(" ") === netBefore, problems());
  $("previewCancel").click();
}
await importCSV(Buffer.from("study;treatment;mean;sd;n\r\nMüller;a;-0,5;0,4;15\r\nMüller;b;0,2;0,5;20\r\n", "latin1"));
chk("import: Windows-1252 and decimal commas", netTable().join(" ") === "Müller|a|-0.5|0.4|15 Müller|b|0.2|0.5|20", netTable().join(" "));
chk("  can be undone", undo() === "Table replaced by the file", undo());
$("undoToastBtn").click();
chk("  to the table and the measure as they were", netTable().join(" ") === netBefore && $("netMeasure").value === "OR", netTable().join(" "));
$("modeStandard").click();

console.log("--- Names that every object has ---");
const odd = name => ({ version: 1, settings: { effectType: "GENERIC" }, moderators: [{ name, type: "continuous" }],
  studies: Y.map(([study, yi, vi], i) => JSON.parse(`{"study":${JSON.stringify(study)},"inputs":{"yi":"${yi}","vi":"${vi}"},"moderators":{${JSON.stringify(name)}:"${i * i}"}}`)) });
const slopes = () => (screenText("regressionPanel").match(/-?\d+\.\d+/g) ?? []).join();
await load(odd("plain")); await run();
const plain = slopes();
for (const name of ["__proto__", "constructor"]) {
  await load(odd(name));
  const cells = rowsOf([...$("inputTable").rows].slice(1)).map(r => r.split("|").at(-1)).join();
  await run();
  const saved = (await session()).studies.map(s => Object.hasOwn(s.moderators, name) && s.moderators[name]).join();
  chk(`a moderator named ${name}: read, analysed and saved`, cells === "0,1,4,9,16" && slopes() === plain && saved === cells, `${cells} / ${saved}`);
  await importCSV(await download("export"));
  chk("  also from a CSV file", modColumns().join() === name && modCell(2, name).value === "1", `${modColumns()}`);
}
await load({ ...BLANK, studies: [{ study: "constructor", inputs: { yi: "1", vi: "1" } }, { study: "__proto__", inputs: { yi: "2", vi: "1" } }] });
$("robDomainInput").value = "toString"; $("addRobDomain").click();
[...$("robDataGrid").querySelectorAll("select")].forEach((s, i) => { s.value = ["Low", "High"][i]; s.dispatchEvent(new window.Event("change")); });
const rob = (await session()).rob.data;
chk("studies with such names keep their risk-of-bias ratings", Object.hasOwn(rob, "constructor") && Object.hasOwn(rob, "__proto__") && rob.constructor.toString === "Low"
  && Object.prototype.toString.call(1) === "[object Number]" && typeof Object.prototype.toString === "function" && typeof Object.toString === "function", JSON.stringify(rob));

console.log("--- A change of effect type and columns in another order ---");
const modValues = name => [...$("inputTable").rows].slice(1).map(r => r.querySelector(`input[data-mod="${name}"]`)?.value).join();
const pcor = () => load({ version: 1, settings: { effectType: "PCOR" }, studies: ["a", "b", "c"].map(study => ({ study, inputs: { r: "0.3", n: "50", p: "2" } })) });
await pcor();
addModerator("dose", [10, 20, 30], "scaleMod");
addModerator("year", [2001, 2002, 2003]);
choose("effectType", "ZPCOR");
chk("a scale moderator added before a model moderator keeps its values", modValues("dose") === "10,20,30" && modValues("year") === "2001,2002,2003", `dose ${modValues("dose")}, year ${modValues("year")}`);
await pcor();
addModerator("both", [1, 2, 3]);
addModerator("both", [1, 2, 3], "scaleMod");
addModerator("year", [2001, 2002, 2003]);
removeTag("modTags", "both");
choose("effectType", "ZPCOR");
chk("  so does one left in the scale model only", modValues("both") === "1,2,3" && modValues("year") === "2001,2002,2003", `both ${modValues("both")}, year ${modValues("year")}`);

const pageErrors = [];
window.addEventListener("error", e => pageErrors.push(e.message));
const removeButton = row => $("inputTable").rows[row].querySelector(".remove-btn");
await start();
removeButton(3).click();
choose("effectType", "SMD");
chk("another effect type just after a row was deleted", pageErrors.length === 0 && table().join(" ") === "a|||||||| b|||||||| d|||||||| e||||||||", `${pageErrors[0] ?? ""} ${table().join(" ")}`);
let held = (await session()).studies;
chk("  what was typed is kept under its own names", held.length === 4 && held.every(s => s.inputs.m1 === "" && s.inputs.sd1 === "" && s.kept?.yi !== undefined), JSON.stringify(held[0]));

await start();
typeIn(cell(1, 0), "to be discarded");
await until("saved", () => window.localStorage.getItem(DRAFT)?.includes("to be discarded"));
removeButton(3).click();
pageErrors.length = 0;
$("draftStartFresh").click();
$("draftStartFresh").click();
chk("Discard draft just after a row was deleted", pageErrors.length === 0 && table().join(" ") === "||||||||" && $("effectType").value === "SMD" && window.localStorage.getItem(DRAFT) === null,
  `${pageErrors[0] ?? ""} ${table().join(" ")} ${window.localStorage.getItem(DRAFT)?.slice(0, 60)}`);

console.log("--- p of a partial correlation and p of a biserial one ---");
await pcor();
choose("effectType", "RBIS");
chk("the number of predictors does not become a proportion", table()[0] === "a|0.3|50|||", table()[0]);
const pTitle = () => [...$("inputTable").rows[0].cells].find(c => c.textContent === "p").title;
chk("  and the column says what it is", pTitle() === "Proportion in group 1", pTitle());
typeIn(cell(1, 3), "0.4");
choose("effectType", "ZPCOR");
chk("  the number of predictors comes back", table()[0] === "a|0.3|50|2||" && pTitle() === "Number of predictors", table()[0]);
choose("effectType", "RBIS");
chk("  and so does the proportion", table()[0] === "a|0.3|50|0.4||", table()[0]);
chk("  the message says which p is kept", messages().some(m => m.startsWith("Values typed under p (number of predictors) are not used")), messages().join());

console.log("--- Separators, thousands and counts ---");
await start();
await importCSV('Study,yi,vi,"Quality (1=low; 2=mid; 3=high; 4=na)"\na,0.1,0.04,2\nb,0.5,0.05,3');
chk("semicolons in a quoted column name do not make them the separator", lines() === "a|0.1|0.04|||2\nb|0.5|0.05|||3", lines());
const hardNames = ["a;b;c;d;e;f;g", "tab\tin it", "x|y|z|w|v", "1,2,3,4,5"];
await load({ ...BLANK, moderators: hardNames.map(name => ({ name, type: "continuous" })),
  studies: [{ study: "s", inputs: { yi: "1", vi: "1" }, moderators: Object.fromEntries(hardNames.map((n, i) => [n, String(i)])) }] });
const hard = lines(), hardExport = await download("export");
await start();
await importCSV(hardExport);
chk("moderators named with separators come back from the app's own file", lines() === hard && modColumns().join("/") === hardNames.join("/"), `${lines()} ${modColumns().join("/")}`);
await start();
await importCSV('\n;;\nStudy;yi;vi\na;0,1;0,04');
chk("empty lines before the column names", lines() === "a|0.1|0.04||", lines());

await csv("Study;yi;vi;n\na;5,5;2,1;1.000\nb;0,5;1,1;250\nc;1,5;0,5;2.500");
chk("a value like 1.000 does not say that the point is the decimal separator", $("previewDecimalSep").value === ",", $("previewDecimalSep").value);
chk("  the preview says where such a value is and how it is read", problems().includes("Row 2, column n: “1.000” is read as 1,") && problems().includes("One more value") && !$("previewImport").disabled, problems());
$("previewImport").click();
chk("  the decimal commas are read", lines().startsWith("a|5.5|2.1|||1.000"), lines());
await csv("Study\tyi\tvi\tn\tages\na\t1.250\t1.125\t1,200\t18,65\nb\t2.500\t1.500\t300\t20,70");
chk("points and commas that contradict each other: the preview says that it is a guess", $("previewLocaleWarn").style.display === "block", $("previewLocaleWarn").textContent);
await csv("Study,yi,vi\na,1.125,1.250");
chk("  in a file with commas between the fields it is a decimal, without a note", $("previewDecimalSep").value === "." && problems() === "" && $("previewLocaleWarn").style.display === "none", problems() + $("previewLocaleWarn").textContent);
$("previewCancel").click();
await load({ version: 1, settings: { effectType: "GOR" }, studies: [] });
await importCSV("Study;counts1;counts2\na;10,20;15,25\nb;5,10;7,8");
chk("counts separated by commas stay counts", lines() === "a|10,20|15,25||\nb|5,10|7,8||", lines());

console.log("--- Every setting ends the offer to undo ---");
const SETTINGS = ["tauMethod", "ciMethod", "ciLevel", "mccMethod", "cumulativeOrder", "tfEstimator", "useTrimFill", "useTFAdjusted", "selMode", "selPreset", "selSides", "selWeightFn",
  "selDirection", "selCuts", "selWeights", "bayesPreset", "bayesMu0", "bayesSigmaMu", "bayesSigmaTau", "clusterCorrection", "rveWeighting", "rveRho", "threeLevelMethod", "fsnTrivial",
  "mvStruct", "mvMethod", "mvCiMethod", "mvSlopes", "mvCiLevel", "mvRho", "netMeasure", "netData", "netMethod", "netCiMethod", "netReference", "netDirection", "netCiLevel"];
const stillOpen = [];
for (const id of SETTINGS) {
  await start();
  if (id === "useTFAdjusted") $("useTrimFill").click();                       // it can be ticked only then
  if (id === "netReference") { fillNetwork("OR", [["A", "x", 1, 9]]); choose("netDirection", ""); $("modeStandard").click(); choose("netReference", ""); }   // its menu has the treatments
  clearAll();
  const el = $(id);
  if (!undo()) stillOpen.push(`${id}: nothing was offered`);
  if (el.type === "checkbox") el.click();
  else {
    el.value = el.tagName === "SELECT" ? [...el.options].find(o => o.value !== el.value && !o.disabled).value : el.type === "range" ? "0.3" : "0.5";
    for (const type of ["input", "change"]) el.dispatchEvent(new window.Event(type, { bubbles: true }));
  }
  if (undo()) stillOpen.push(id);
}
chk(`${SETTINGS.length} settings`, !stillOpen.length, stillOpen.join());

console.log("--- Random changes to the table, against a model of it ---");
{
  // The model knows of each row the texts typed in it, by the name of what they are
  const TYPES = ["GENERIC", "PCOR", "ZPCOR", "RBIS", "SMD", "SMD_paired", "COR", "MD"], NAMES = ["year", "dose", "lab"];
  const columns = type => effectProfiles[type].inputs;
  const keyOf = (type, col) => col === "r" && type === "SMD_paired" ? "r_pre_post" : col === "p" && type === "RBIS" ? "p_group1" : col;
  const blank = () => ({ label: "", group: "", cluster: "", values: {}, mods: {}, pending: false });
  const copy = x => JSON.parse(JSON.stringify(x));
  const sorted = object => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a < b ? -1 : 1));
  const names = s => [...new Set([...s.model, ...s.scale])];
  const view = (s, r) => ({ label: r.label, group: r.group, cluster: r.cluster,
    inputs: columns(s.type).map(c => r.values[keyOf(s.type, c)] ?? ""),
    mods: sorted(Object.fromEntries(names(s).map(n => [n, r.mods[n] ?? ""]))),
    kept: sorted(Object.fromEntries(Object.entries(r.values).filter(([key, v]) => v !== "" && !columns(s.type).some(c => keyOf(s.type, c) === key)))) });
  const isEmpty = v => !Object.keys(v.kept).length && [v.label, v.group, v.cluster, ...v.inputs, ...Object.values(v.mods)].every(t => t === "");
  const shown = s => s.rows.filter(r => !r.pending).map(r => view(s, r));
  const saved_ = s => shown(s).filter(v => !isEmpty(v));                        // what a session holds
  const work = s => JSON.stringify([s.type, s.model, s.scale, saved_(s)]);
  const restored = s => {
    const c = copy(s);
    c.rows = c.rows.filter(r => !r.pending && !isEmpty(view(c, r)));
    if (!c.rows.length) c.rows = [blank()];
    return c;
  };

  const onScreen = () => {
    const tableEl = $("inputTable"), head = [...tableEl.rows[0].cells];
    const inHead = head.map(c => c.dataset.mod).filter(Boolean);
    const rows = [...tableEl.rows].slice(1).filter(r => !r.classList.contains("row-pending-delete")).map(r => {
      const inputs = [...r.querySelectorAll("input")], n = inputs.length - 3 - inHead.length;
      return { label: inputs[0].value, group: inputs[n + 1].value, cluster: inputs[n + 2].value, inputs: inputs.slice(1, n + 1).map(i => i.value),
        mods: sorted(Object.fromEntries(inputs.slice(n + 3).map(i => [i.dataset.mod, i.value]))), order: inputs.slice(n + 3).map(i => i.dataset.mod).join() };
    });
    return { columns: head.slice(1, head.findIndex(c => c.textContent.startsWith("Group"))).map(c => c.textContent), rows, order: inHead.join() };
  };

  let seed, m, offer, file, counter = 0;
  const random = n => (seed = seed * 48271 % 2147483647) % n;
  const pick = list => list[random(list.length)];
  const commit = () => { m.rows = m.rows.filter(r => !r.pending); };
  const domRow = r => $("inputTable").rows[m.rows.indexOf(r) + 1];
  const undoably = act => {
    commit();
    const before = copy(m);
    act();
    return saved_(before).length && work(before) !== work(m) ? before : null;
  };
  const dropMod = name => { if (!names(m).includes(name)) m.rows.forEach(r => { delete r.mods[name]; }); };

  const STEPS = {
    type() { const t = pick(TYPES.filter(t => t !== m.type)); choose("effectType", t); commit(); m.type = t; offer = null; },
    edit() {
      const r = pick(m.rows.filter(r => !r.pending)), inputs = columns(m.type);
      const field = pick(["label", "group", "cluster", ...inputs.map((c, i) => i), ...names(m).map(n => "@" + n)]);
      const value = random(5) ? `v${++counter}` : "";
      const row = domRow(r), all = [...row.querySelectorAll("input")];
      if (typeof field === "number") { typeIn(all[field + 1], value); if (value) r.values[keyOf(m.type, inputs[field])] = value; else delete r.values[keyOf(m.type, inputs[field])]; }
      else if (field[0] === "@") { typeIn(row.querySelector(`input[data-mod="${field.slice(1)}"]`), value); r.mods[field.slice(1)] = value; }
      else { typeIn(field === "label" ? all[0] : row.querySelector("." + field), value); r[field] = value; }
      offer = null;
    },
    add() { $("addStudy").click(); m.rows.push(blank()); offer = null; },
    remove() {
      const open = m.rows.filter(r => !r.pending);
      if (open.length < 2) return;
      const r = pick(open);
      domRow(r).querySelector(".remove-btn").click();
      commit(); r.pending = true; offer = null;
    },
    undo() {
      if ($("undoToast").hidden) return;
      $("undoToastBtn").click();
      const pending = m.rows.find(r => r.pending);
      if (pending) pending.pending = false; else m = restored(offer);
      offer = null;
    },
    move() {
      const r = pick(m.rows.filter(r => !r.pending)), up = !!random(2), i = m.rows.indexOf(r), j = up ? i - 1 : i + 1;
      domRow(r).querySelector("input").dispatchEvent(new window.KeyboardEvent("keydown", { key: up ? "ArrowUp" : "ArrowDown", altKey: true, bubbles: true }));
      if (j >= 0 && j < m.rows.length) { [m.rows[i], m.rows[j]] = [m.rows[j], m.rows[i]]; offer = null; }
    },
    addMod() {
      const [list, input, button] = random(2) ? [m.model, "modName", "addMod"] : [m.scale, "scaleModName", "addScaleMod"];
      const name = pick(NAMES);
      if (list.includes(name)) return;
      const isNew = !names(m).includes(name);
      $(input).value = name; $(button).click(); list.push(name); offer = null;
      if (!isNew) return;                                       // the column is there already, with its values
      for (const r of m.rows.filter(r => !r.pending)) {           // the user fills the new column
        r.mods[name] = `v${++counter}`;
        typeIn(domRow(r).querySelector(`input[data-mod="${name}"]`), r.mods[name]);
      }
    },
    removeMod() {
      const [list, tags] = random(2) ? ["model", "modTags"] : ["scale", "scaleModTags"];
      if (!m[list].length) return;
      const name = pick(m[list]);
      removeTag(tags, name);
      offer = undoably(() => { m[list] = m[list].filter(n => n !== name); dropMod(name); });
    },
    removeColumn() {
      if (!names(m).length) return;
      const name = pick(names(m));
      $("inputTable").querySelector(`th[data-mod="${name}"] .remove-mod-btn`).click();
      offer = undoably(() => { m.model = m.model.filter(n => n !== name); m.scale = m.scale.filter(n => n !== name); dropMod(name); });
    },
    clearRow() {
      const r = pick(m.rows.filter(r => !r.pending));
      domRow(r).querySelector(".clear-btn").click();
      offer = undoably(() => Object.assign(r, blank()));
    },
    clearTable() {
      clearAll();
      offer = undoably(() => { m.rows = [blank()]; }) ?? offer;               // an empty table: nothing new to undo
    },
    removeThenType() { STEPS.remove(); STEPS.type(); },          // within the seconds in which the row can be brought back
    async save() { file = { text: JSON.stringify(await session()), model: copy(m) }; file.model.rows = file.model.rows.filter(r => !r.pending); },
    async open() { if (!file) return; await load(file.text); offer = undoably(() => { m = restored(file.model); }); },
  };
  const WEIGHTS = { type: 14, edit: 24, add: 10, remove: 10, undo: 10, move: 6, addMod: 10, removeMod: 6, removeColumn: 4, clearRow: 4, clearTable: 1, save: 4, open: 4, removeThenType: 8 };
  const deck = Object.entries(WEIGHTS).flatMap(([name, n]) => Array(n).fill(name));

  const problemNow = async () => {
    const screen = onScreen(), expected = shown(m).map(({ kept, ...v }) => v);
    const got = screen.rows.map(({ order, ...v }) => v);
    if (pageErrors.length) return `error: ${pageErrors[0]}`;
    if (screen.columns.join() !== columns(m.type).join()) return `columns ${screen.columns} instead of ${columns(m.type)}`;
    if (screen.rows.some(r => r.order !== screen.order)) return "the cells of a row are in another order than the headings";
    if (JSON.stringify(got) !== JSON.stringify(expected)) return `table ${JSON.stringify(got)}\n       instead of ${JSON.stringify(expected)}`;
    const file_ = (await session()).studies.map(s => ({ label: s.study, group: s.group ?? "", cluster: s.cluster ?? "", inputs: Object.values(s.inputs),
      mods: sorted({ ...s.moderators }), kept: sorted(s.kept ?? {}) }));
    if (JSON.stringify(file_) !== JSON.stringify(saved_(m))) return `session ${JSON.stringify(file_)}\n       instead of ${JSON.stringify(saved_(m))}`;
    const open = m.rows.some(r => r.pending) || offer !== null;
    if ($("undoToast").hidden === open) return `Undo is ${open ? "not " : ""}offered`;
    return "";
  };

  for (const first of [11, 202, 3003]) {
    seed = first; file = null; pageErrors.length = 0;
    const rows = [1, 2, 3, 4].map(i => ({ ...blank(), label: `s${i}`, values: { yi: `${i}`, vi: "1" } }));
    await load({ version: 1, settings: { effectType: "GENERIC" }, studies: rows.map(r => ({ study: r.label, inputs: r.values })) });
    typeIn(cell(1, 0), "s1");                                    // ends the offer to undo the loading
    m = { type: "GENERIC", model: [], scale: [], rows }; offer = null;
    const done = [];
    let problem = "";
    for (let step = 0; step < 150 && !problem; step++) {
      const name = pick(deck);
      done.push(name);
      try { await STEPS[name](); problem = await problemNow(); }
      catch (e) { problem = pageErrors[0] ?? e.message; }
    }
    chk(`150 steps from seed ${first}`, !problem, `after ${done.slice(-6)} (step ${done.length}): ${problem.slice(0, 600)}`);
  }
}

console.log("--- Autosave that is taken, full or blocked ---");
await start();
const stored = () => window.localStorage.getItem(DRAFT);
const saved = what => until(what, () => stored()?.includes(what));
typeIn(cell(1, 0), "mine");
await saved('"mine"');
clearAll();
await until("saved empty", () => parse(stored()).studies.length === 0);
chk("a cleared table is saved, so a reload does not bring the rows back", parse(stored()).studies.length === 0 && $("saveNotice")?.hidden === true, stored().slice(0, 100));
const theirs = JSON.stringify({ ...BLANK, studies: [{ study: "theirs", inputs: {} }], _savedAt: 1 });
window.localStorage.setItem(DRAFT, theirs);                                   // another tab saves
typeIn(cell(1, 0), "mine again");
await until("notice", () => $("saveNotice") && !$("saveNotice").hidden);
chk("work of another tab is not overwritten, and the page says so", stored() === theirs && /Another tab/.test(screenText("saveNotice")), stored().slice(0, 100));
$("saveTakeOver")?.click();
chk("  until asked to", stored().includes("mine again") && $("saveNotice")?.hidden === true, stored().slice(0, 100));
const leave = () => !window.dispatchEvent(new window.Event("beforeunload", { cancelable: true }));     // true if the page asks
window.localStorage.removeItem(DRAFT);                                        // another tab discards the draft
const asked = leave();
chk("work that another tab discarded is saved again when the page is left", !asked && stored()?.includes("mine again"), `${asked} ${stored()?.slice(0, 60)}`);
window.localStorage.setItem(DRAFT, theirs);                                   // another tab saves, this one does nothing
chk("  and a page whose work is no longer saved asks before it is left", leave() && stored() === theirs, stored().slice(0, 60));
$("saveTakeOver").click();
const realSet = window.Storage.prototype.setItem;
window.Storage.prototype.setItem = () => { throw new window.DOMException("full", "QuotaExceededError"); };
typeIn(cell(1, 0), "too much");
await until("notice", () => !$("saveNotice").hidden);
chk("storage that is full: the page says that the work is not saved", !!$("saveNotice") && /not saved automatically.*Save Session/.test(screenText("saveNotice")) && $("saveTakeOver").hidden, $("saveNotice")?.textContent);
$("saveNoticeDismiss")?.click();
typeIn(cell(1, 0), "still too much");
await new Promise(r => setTimeout(r, 1400));
chk("  once", $("saveNotice")?.hidden === true);
window.Storage.prototype.setItem = realSet;

await start();
clearAll();
await importCSV("Study,yi,vi\nz,1,1");
chk("importing after clearing: Undo of the clearing would take the file away, so it ends", undo() === null && lines() === "z|1|1||", `${undo()} ${lines()}`);

console.log("--- Markup in every text of a file ---");
const P = `<img src=x onerror=alert(1)>"><script>alert(2)</script>`, C = "\u000b\u0001\uFFFF\uD800";
const made = root => [...root.querySelectorAll("img, iframe, script, [onerror], [onload]")].map(e => e.outerHTML.slice(0, 80));
const parsed = text => new window.DOMParser().parseFromString(text, "text/html");
const xmlError = text => new window.DOMParser().parseFromString(text, "application/xml").getElementsByTagName("parsererror")[0]?.textContent;
const hostile = { version: 1, settings: { effectType: "GENERIC", useTrimFill: true },
  moderators: [{ name: `M${P}${C}`, type: "categorical" }, { name: `N${P}`, type: "continuous" }],
  studies: [-0.1, 0.62, 0.35, -0.2, 0.9, 0.41, 0.15, 0.3].map((yi, i) => ({ study: `S${i} ${P}${C}`, inputs: { yi: String(yi), vi: "0.04" },
    group: `g${i % 2}${P}${C}`, cluster: `c${i % 3}${P}`, moderators: { [`M${P}${C}`]: `${i % 3 ? "a" : "b"}${P}${C}`, [`N${P}`]: String(i) } })),
  rob: { domains: [`D${P}${C}`], data: Object.fromEntries([0, 1].map(i => [`S${i} ${P}${C}`, { [`D${P}${C}`]: "Low" }])) } };
await load(hostile);
chk("table, tags and messages show it as text", !made(document).length && cell(1, 0).value.includes("<img"), made(document).join());
await run();
document.querySelectorAll("#outputSection details").forEach(d => { d.open = true; d.dispatchEvent(new window.Event("toggle")); });
chk("results and plots too", !made(document).length, made(document).join());
const tooltips = new Set();
for (const el of document.querySelectorAll("svg circle, svg rect, svg path")) for (const type of ["mousemove", "mouseover", "focus"]) {
  el.dispatchEvent(new window.MouseEvent(type));
  if (made($("tooltip")).length) { tooltips.add(el.closest("svg").id || el.closest("[id]")?.id); $("tooltip").replaceChildren(); }
}
chk("and the tooltips of the plots", !tooltips.size, [...tooltips].join());
const html = await report();
chk("the HTML report", !made(parsed(html)).length && html.includes("&lt;img"), made(parsed(html)).join());
const word = await download("exportReportDOCX");                              // a lone surrogate used to stop the export
chk("the Word report is valid XML", !xmlError(word) && word.includes("&lt;img"), xmlError(word));
await csv(`"Study","yi","vi","${P.replace(/"/g, '""')}"\n"${P.replace(/"/g, '""')}",1,1,2`);
chk("the import preview", !made($("importPreview")).length && $("previewTable").textContent.includes("<img"), made($("importPreview")).join());
$("previewCancel").click();
await upload("csvFile", "data.csv", ["study_id,outcome_id,yi,vi", ...[0, 1, 2, 3].flatMap(s => [0, 1].map(o => `"S${s}<img src=x>${C}","O${o}<img src=x>${C}",0.${s + o},0.0${s + 2}`))].join("\n"));
$("modeMultivariate").click();
$("previewImport").click();
await run();
const mvWord = await download("exportReportDOCX"), mvHtml = await report();
chk("Multivariate: screen and reports", !made(document).length && !made(parsed(mvHtml)).length && !xmlError(mvWord), `${made(document)} ${made(parsed(mvHtml))} ${xmlError(mvWord)}`);
await upload("csvFile", "data.csv", ["study,treatment,events,n", ...[0, 1, 2].flatMap(s => [0, 1, 2].map(t => `"S${s}<img src=x>${C}","T${t}<img src=x>${C}",${s + 2 * t},4${t}`)), '"S1<img src=x>","T1<IMG src=x>",x,40'].join("\n"));
$("modeNetwork").click();
const inPreview = made(document);
$("previewImport").click();
choose("netReference", $("netReference").options[2].value);
await run();
chk("Network: preview, table, messages, menu and results", !inPreview.length && !made(document).length && $("networkSummary").textContent.includes("T1<img") && $("netValidationWarnings").textContent.includes("<IMG"), `${inPreview} ${made(document)} ${screenText("networkSummary")} ${screenText("netValidationWarnings")}`);
$("modeStandard").click();

finish("tests of files and saved work");
