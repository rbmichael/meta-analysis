// =============================================================================
// run-ui-network-files.mjs — Network mode: CSV files with reported effects, and the example data
//
//   node js/tests/harness/run-ui-network-files.mjs 1     files with one row per comparison: how they are recognised, what the preview says, Undo, export
//   node js/tests/harness/run-ui-network-files.mjs 2     the example data, on a page opened with ?tests
//   (also part of run_tests.mjs, each part as its own process)
//
// Expected values are typed by hand, and those of the example are from js/tests/crosscheck_network.json, which R wrote.
// =============================================================================
import { readFileSync } from "node:fs";

const part = process.argv[2];
if (part !== "1" && part !== "2") throw new Error("say which part: 1 or 2");
globalThis.withExamples = part === "2";                                  // read by ui-test-env.mjs, which is therefore imported after this line
const { $, window, choose, fillNetwork, fillEffects, upload, run, download, screenText, chk, finish } = await import("./ui-test-env.mjs");
const { networkState, populateNetworkExample } = await import("../../ui/ui-network.js");
const { networkExample } = await import("../../ui/network-examples.js");
const { networkColumns, networkFileContent } = await import("../../io/csv.js");
const { checkScreen } = await import("./network-screen.mjs");

const REF = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url)));
const SENN = REF.contrasts.find(c => c.name === "Senn 2013");
const SENN_ROWS = SENN.rows.study.map((_, i) => ["study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se"].map(key => SENN.rows[key][i] ?? "").join("|"));

const table = () => [...$("netTableBody").rows].map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|"));
const shows = (data, measure, rows) => $("netData").value === data && $("netMeasure").value === measure && table().join("\n") === rows.join("\n");
const state = () => `${$("netData").value} ${$("netMeasure").value}\n${table().join("\n")}`;
const messages = () => [...$("netValidationWarnings").querySelectorAll(".validation-block > div")].map(b => b.textContent.slice(2).trim()).join("\n");
const csv = (text, name = "data.csv") => upload("csvFile", name, text);
const notes = () => [...$("previewProblems").children].map(c => c.textContent.slice(2));
const badge = () => screenText("previewConfidence");
const importButton = () => $("previewImport");
const doImport = () => $("previewImport").click();
const cancel = () => $("previewCancel").click();
const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, "")).network;
const lines = text => text.replace(/^\uFEFF/, "").split("\r\n");

if (part === "1") {
  console.log("--- Which column is which ---");
  const BASE = ["study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se"];
  const columnsOf = headers => networkColumns(headers)?.columns;
  // Each name that a column can have, in its place: [field, its place, the names]
  const NAMES = [
    ["study", 0, ["study", "STUDY", "study_id", "Study ID", "studlab", "Stud.Lab"]],
    ["treat1", 1, ["treat1", "Treat 1", "treatment1", "TREATMENT_1", "Treatment.1", "t1", "T1"]],
    ["treat2", 2, ["treat2", "Treat 2", "treatment2", "TREATMENT_2", "Treatment.2", "t2", "T2"]],
    ["ci_lo", 4, ["ci_lo", "CI low", "CI.Lo", "cilow", "lower", "Lower", "Lower CI", "lower_ci", "lowerci", "CI lower", "ci.lower"]],
    ["ci_hi", 5, ["ci_hi", "CI high", "CI.Hi", "cihigh", "upper", "UPPER", "Upper CI", "upper_ci", "upperci", "CI upper", "ci.upper"]],
    ["se", 6, ["se", "SE", "S.E.", "seTE", "SETE"]],
  ];
  for (const [field, at, names] of NAMES) {
    const wrong = names.filter(name => columnsOf(BASE.map((h, i) => i === at ? name : h))?.[field] !== at);
    chk(`${field}: ${names.join(", ")}`, !wrong.length, wrong.join());
  }
  for (const [name, measure] of [["hr", "HR"], ["HR", "HR"], ["or", "OR"], ["rr", "RR"], ["rd", "RD"], ["md", "MD"], ["smd", "SMD"], ["S.M.D.", "SMD"], ["irr", "IRR"]]) {
    const found = networkColumns(BASE.map(h => h === "effect" ? name : h));
    chk(`a column ${name} is the effect, as ${measure}`, found?.data === "effects" && JSON.stringify(found.named) === JSON.stringify([{ measure, at: 3 }]), JSON.stringify(found));
  }
  for (const name of ["te", "TE", "yi"]) chk(`a column ${name} is the effect on the scale of the analysis`, networkColumns(BASE.map(h => h === "effect" ? name : h))?.log === 3);
  const without = (...names) => networkColumns(BASE.filter(h => !names.includes(h)));
  chk("needed: the study, both treatments and an effect", !without("study") && !without("treat1") && !without("treat2") && !without("effect"));
  chk("  and an SE or both limits of the CI", !!without("ci_lo", "ci_hi") && !!without("se") && !!without("se", "x") && !without("se", "ci_lo") && !without("se", "ci_hi") && !without("se", "ci_lo", "ci_hi"));
  chk("with se and seTE, seTE is read, in either order", columnsOf(["study", "t1", "t2", "hr", "se", "seTE"]).se === 5 && columnsOf(["study", "t1", "t2", "hr", "seTE", "se"]).se === 4);
  // t1 and t2 are also person-times
  const RATES = ["study", "x1", "t1", "x2", "t2"];
  chk("person-times beside x1 or x2 are no treatments", [["irr", "ci_lo", "ci_hi"], ["rd", "se"], ["te", "seTE"], ["effect", "se"]].every(more => !networkColumns([...RATES, ...more]))
    && !networkColumns(["study", "x1", "t1", "t2", "hr", "se"]) && !networkColumns(["study", "t1", "t2", "x2", "hr", "se"]));
  chk("  unless the file has other columns for the treatments", networkColumns(["study", "x1", "t1", "t2", "x2", "treat1", "treat2", "hr", "se"])?.columns.treat1 === 5);
  const T = ["study", "t1", "t2", "md", "se"];
  chk("  nor if they hold only numbers", !networkColumns(T, [["a", "100", "120", "1", "1"], ["b", "1,5", "", "1", "1"], ["c", "NA", "2.5e2", "1", "1"]]));
  chk("  with a name among them, or without a value, they are treatments", !!networkColumns(T, [["a", "100", "120", "1", "1"], ["b", "A", "120", "1", "1"]]) && !!networkColumns(T, [["a", "", "NA", "1", "1"]]));
  chk("  numbers under treat1 and treat2 are treatments", !!networkColumns(["study", "treat1", "treat2", "md", "se"], [["a", "1", "2", "1", "1"]]));
  chk("files without two treatments are none for this mode", !networkColumns(["study", "yi", "se"]) && !networkColumns(["study", "hr", "ci_lo", "ci_hi"]) && !networkColumns(["study", "treat", "hr", "ci_lo", "ci_hi"]) && !networkColumns(["study", "x1", "t1", "x2", "t2"]));
  chk("a file with the columns of arms and of comparisons is one of arms", networkColumns(["study", "treatment", "events", "n", "treat1", "treat2", "effect", "se"])?.data === "arms"
    && networkColumns(["study", "treatment", "events", "treat1", "treat2", "effect", "se"])?.data === "effects");

  // [headers, measure of the menu, measure, place of the effect, places of the other columns of an effect, logarithms of ratios?]
  const CHOICES = [
    [["study", "t1", "t2", "te", "hr", "se"], "OR", "HR", 4, [3], false],
    [["study", "t1", "t2", "or", "hr", "se"], "HR", "HR", 4, [3], false],
    [["study", "t1", "t2", "or", "hr", "se"], "OR", "OR", 3, [4], false],
    [["study", "t1", "t2", "or", "hr", "se"], "MD", "OR", 3, [4], false],
    [["study", "t1", "t2", "effect", "te", "se"], "RR", "RR", 3, [4], false],
    [["study", "t1", "t2", "yi", "effect", "se"], "SMD", "SMD", 4, [3], false],
    [["study", "t1", "t2", "yi", "te", "se"], "MD", "MD", 4, [], false],
    [["study", "t1", "t2", "yi", "se"], "HR", "HR", 3, [], true],
    [["study", "t1", "t2", "yi", "se"], "RD", "RD", 3, [], false],
  ];
  for (const [headers, current, measure, effect, others, logarithms] of CHOICES) {
    const got = networkFileContent(networkColumns(headers), current);
    chk(`${headers.slice(3).join()} with ${current} in the menu: ${measure}`, got.measure === measure && got.columns.effect === effect && got.others.join() === others.join() && got.logarithms === logarithms, JSON.stringify(got));
  }
  chk("arms: the measure of the menu if the file has it, otherwise the first that it has", networkFileContent(networkColumns(["study", "treatment", "events", "n"]), "RD").measure === "RD" && networkFileContent(networkColumns(["study", "treatment", "events", "n"]), "HR").measure === "OR");

  console.log("--- Files for the table of reported effects ---");
  const empty = (measure = "OR", data = "arms") => { fillEffects(measure, []); fillNetwork("OR", []); $("netAddRow").click(); if (measure !== "OR") choose("netMeasure", measure); if (data !== "arms") choose("netData", data); };
  // [what, the file, measure of the menu, the measure after it, the rows]
  const FILES = [
    ["capitals and spaces in the names", "Study,Treatment 1,Treatment 2,HR,CI low,CI high,SE\nS1,A,B,0.80,0.6,1.07,\nS2,B,C,0.9,,,0.2\n", "OR", "HR", ["S1|A|B|0.80|0.6|1.07|", "S2|B|C|0.9|||0.2"]],
    ["semicolons and decimal commas, but not in the names", "studlab;treatment.1;treatment.2;smd;lower;upper\nMüller;1,5;2,5;-0,5;-0,9;-0,1\nRené;2,5;3;0,25;0,05;0,45\n", "OR", "SMD", ["Müller|1,5|2,5|-0.5|-0.9|-0.1|", "René|2,5|3|0.25|0.05|0.45|"]],
    ["tabs, effect and seTE: the measure of the menu stays", "STUDY_ID\tt1\tt2\teffect\tseTE\nS1\tA\tB\t1.2\t0.1\n", "RR", "RR", ["S1|A|B|1.2|||0.1"]],
    ["the names of netmeta, with a difference chosen", '"TE","seTE","treat1.long","treat2.long","treat1","treat2","studlab"\n-1.9,0.1414,"Metformin","Placebo","metf","plac","DeFronzo1995"\n', "MD", "MD", ["DeFronzo1995|metf|plac|-1.9|||0.1414"]],
    ["yi, with RD chosen", "study,treat1,treat2,yi,se\nS1,A,B,-0.1,0.05\n", "RD", "RD", ["S1|A|B|-0.1|||0.05"]],
    ["te, with SMD chosen", "study,treat1,treat2,te,se\nS1,A,B,-0.1,0.05\n", "SMD", "SMD", ["S1|A|B|-0.1|||0.05"]],
  ];
  for (const [what, text, from, measure, rows] of FILES) {
    empty(from);
    await csv(text);
    const said = [badge(), importButton().textContent, importButton().disabled];
    doImport();
    chk(what, said.join("|") === `✓ fits the Network table, measure ${measure}|Import to Network Table|false` && shows("effects", measure, rows), `${said} ${state()}`);
  }
  chk("no message of a missing column after it", $("csvWarning").style.display !== "block" && messages().startsWith("The network has only two treatments"), messages());

  empty();
  await csv("study,treat1,treat2,hr,se,country,weight\nS1,A,B,0.8,0.2,NL,3\n");
  chk("further columns are named, and not imported", notes().includes("Not imported, because Network mode does not use them: country, weight.") && screenText("previewMapping") === "✓ study✓ treat1✓ treat2✓ hr✓ se", `${notes()} ${screenText("previewMapping")}`);
  chk("with empty tables the preview says only that the kind of data changes", notes().filter(n => !n.startsWith("Not imported")).join() === "This file has one row per comparison, so Data changes to Reported effects.", notes().join("\n"));
  cancel();
  empty("MD");                                                           // a measure that the file has no column of
  await csv("study,treat1,treat2,te,hr,or,se\nS1,A,B,-0.2,0.8,0.7,0.2\n");
  chk("several columns with an effect: which one is used", badge().endsWith("measure HR") && notes().includes("The file has more than one column with an effect: “hr” is used, and not “or” or “te”.") && !notes().some(n => n.startsWith("Not imported")), notes().join("\n"));
  choose("netMeasure", "OR");
  chk("  the one of the menu, if it is among them", badge().endsWith("measure OR") && notes().some(n => n.includes("“or” is used, and not “hr” or “te”.")), notes().join("\n"));
  doImport();
  chk("  and its values are imported", shows("effects", "OR", ["S1|A|B|0.7|||0.2"]), state());

  console.log("--- te and yi with a ratio ---");
  for (const [measure, ratios, column] of [["HR", "hazard ratios", "TE"], ["OR", "odds ratios", "yi"], ["RR", "risk ratios", "te"], ["IRR", "rate ratios", "Yi"]]) {
    empty(measure);
    const before = state();
    await csv(`study,treat1,treat2,${column},se\nS1,A,B,-0.2,0.1\n`);
    const want = `The file cannot be imported as ${ratios}: in files like this, the column “${column}” holds the logarithms of ratios, and this table needs the ${measure} itself. If the numbers are differences, choose RD, MD or SMD under Measure. `
      + `If you have the ratios, put them in a column named “${measure.toLowerCase()}”, with their CI as ratios or the SE of their logarithm.`;
    chk(`${column} with ${measure}: not imported, and why`, importButton().disabled && badge() === `✗ not read as ${measure}` && notes().join("\n") === want && state() === before, `${badge()} ${notes().join("\n")}`);
    doImport();
    chk("  a press of the button does nothing", state() === before && $("importPreview").style.display === "block", state());
    choose("netMeasure", "MD");
    chk("  choose a difference, and it can be imported", !importButton().disabled && badge().endsWith("measure MD") && !notes().some(n => n.includes("logarithm")), `${badge()} ${notes().join("\n")}`);
    cancel();
  }

  console.log("--- What the import changes ---");
  const ARMS = ["a1|x|5|50", "a1|y|8|50"], EFFECTS = ["e1|x|y|0.5|||0.2", "e2|y|z|0.4|||0.3", "e3|x|z|0.3|||0.4"];
  const both = (armMeasure, effectMeasure, shown) => {
    fillNetwork(armMeasure, ARMS.map(r => r.split("|")));
    fillEffects(effectMeasure, EFFECTS.map(r => r.split("|").map(v => v || null)));
    if (shown === "arms") choose("netData", "arms");
  };
  const ARMFILE = "study,treatment,events,n\nq1,x,5,50\nq1,y,6,50\n", MDFILE = "study,treat1,treat2,md,se\nf1,x,y,0.1,0.2\n";
  const armRows = ["q1|x|5|50", "q1|y|6|50"], mdRows = ["f1|x|y|0.1|||0.2"];
  // [what, shown before, measure before, the file, what the preview says, after the import: data, measure, rows]
  const IMPORTS = [
    ["effects shown, a file of arms", "effects", "MD", ARMFILE,
      ["This file has one row per study arm, so Data changes to Study arms. The reported effects in the table are kept.", "The measure changes from MD to OR: choose MD again when you go back to the reported effects.", "The file replaces the 2 rows of study arms that are kept but not shown now."], "arms", "OR", armRows],
    ["arms shown, a file of arms that changes the measure of the effects that are not shown", "arms", "MD", ARMFILE,
      ["The measure changes from MD to OR: choose MD again when you go back to the reported effects."], "arms", "OR", armRows],
    ["arms shown, a file of effects", "arms", "OR", MDFILE,
      ["This file has one row per comparison, so Data changes to Reported effects. The study arms in the table are kept.", "The measure changes from OR to MD: choose OR again when you go back to the study arms.", "The file replaces the 3 rows of reported effects that are kept but not shown now."], "effects", "MD", mdRows],
    ["effects shown, a file of effects that changes the measure of the arms that are not shown", "effects", "OR", MDFILE,
      ["The measure changes from OR to MD: choose OR again when you go back to the study arms."], "effects", "MD", mdRows],
    ["effects shown, a file of effects with the same measure", "effects", "MD", MDFILE, [], "effects", "MD", mdRows],
  ];
  for (const [what, shown, measure, text, say, data, after, rows] of IMPORTS) {
    both(measure, measure, shown);
    choose("netMeasure", measure);
    const before = await session(), was = state();
    await csv(text);
    chk(`${what}: the preview`, notes().join("\n") === say.join("\n"), notes().join("\n"));
    doImport();
    const now = await session(), other = data === "arms" ? now.effects : now.rows, otherBefore = data === "arms" ? before.effects : before.rows;
    chk("  the file is in its table, and the rows of the other kind are kept", shows(data, after, rows) && JSON.stringify(other) === JSON.stringify(otherBefore) && other.length > 0, `${state()} ${JSON.stringify(other)}`);
    $("undoToastBtn").click();
    chk("  Undo: the rows, the kind of data and the measure as before", state() === was && JSON.stringify(await session()) === JSON.stringify(before), `${state()}\nbefore: ${was}`);
  }
  both("OR", "OR", "arms");
  choose("netMeasure", "HR");                                             // the arms are kept, and there are none with hazard ratios
  await csv(MDFILE);
  chk("from HR nothing is said of going back to it for study arms", !notes().length && badge().endsWith("measure MD"), notes().join("\n"));
  cancel();

  empty();
  await csv("study,treatment,events,n,treat1,treat2,effect,se\nq1,x,5,50,x,y,0.8,0.2\nq1,y,6,50,x,y,0.9,0.2\n");
  doImport();
  chk("a file of both kinds is read as study arms", shows("arms", "OR", armRows), state());

  console.log("--- The preview follows the table ---");
  empty();
  await csv(MDFILE);
  const ALONE = "This file has one row per comparison, so Data changes to Reported effects.";
  const KEPT = [`${ALONE} The study arms in the table are kept.`, "The measure changes from OR to MD: choose OR again when you go back to the study arms."].join("\n");
  let written = 0;
  const watcher = new window.MutationObserver(records => { written += records.filter(r => r.type === "childList").length; });
  watcher.observe($("previewProblems"), { childList: true });
  const typeIn = async (row, col, text) => {
    const input = $("netTableBody").rows[row].querySelectorAll("input")[col];
    input.value = text;
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise(r => setTimeout(r, 250));                           // the messages wait for the typing to stop
  };
  chk("before anything is typed", notes().join("\n") === ALONE, notes().join("\n"));
  await typeIn(0, 0, "a");
  chk("a typed row: the preview says that it is kept", notes().join("\n") === KEPT && written === 1, `${written} ${notes().join("\n")}`);
  await typeIn(0, 0, "a1"); await typeIn(0, 1, "x");
  chk("  further keys do not write the notes again, which a screen reader would say", written === 1, written);
  $("netTableBody").rows[0].querySelector(".clear-btn").click();
  chk("a cleared row: no longer", notes().join("\n") === ALONE, notes().join("\n"));
  $("undoToastBtn").click();
  chk("  and again after Undo", notes().join("\n") === KEPT, notes().join("\n"));
  $("netAddRow").click();
  $("netTableBody").rows[0].querySelector(".remove-btn").click();
  chk("a removed row: no longer", notes().join("\n") === ALONE, notes().join("\n"));
  await typeIn(1, 0, "b");
  written = 0;
  doImport();
  await new Promise(r => setTimeout(r, 0));
  chk("the import closes the preview, and writes nothing more into it", written === 0 && $("importPreview").style.display === "none" && shows("effects", "MD", mdRows), `${written} ${state()}`);
  await typeIn(0, 0, "f2");
  chk("without a preview nothing is written", written === 0, written);
  watcher.disconnect();

  console.log("--- Standard and Multivariate mode ---");
  // Files that Network mode now takes go where they went before, in the other modes. [what, mode, file, effect type, button, headings of the table without the last one, rows]
  const grid = id => [...$(id).querySelectorAll("tr")].map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|")).filter(Boolean);
  const heads = () => [...$("inputTable").rows[0].cells].map(c => c.textContent.replace(/[×?]/g, "").trim()).slice(0, -1).join();
  const OTHER = [
    ["hazard ratios with two treatments", "study,treat1,treat2,hr,ci_lo,ci_hi,se\na,x,y,0.8,0.6,1.07,\nb,y,z,0.9,,,0.2\n", "HR", "Study,hr,ci_lo,ci_hi,Group,Cluster,treat1,treat2,se", ["a|0.8|0.6|1.07|||x|y|", "b|0.9|||||y|z|0.2"]],
    ["yi and se with two treatments", "study,treatment1,treatment2,yi,se\na,x,y,0.1,0.2\n", "GENERIC", "Study,yi,vi,Group,Cluster,treatment1,treatment2,se", ["a|0.1||||x|y|0.2"]],
    ["numbers with decimal commas as treatments are moderators", "study;treat1;treat2;yi;vi;se\na;0,5;1,5;0,1;0,04;0,2\n", "GENERIC", "Study,yi,vi,Group,Cluster,treat1,treat2,se", ["a|0.1|0.04|||0.5|1.5|0.2"]],
    ["an SE and an effect beside the person-time", "study,x1,t1,x2,t2,se,effect\na,1,100,2,120,3,4\n", "IRR", "Study,x1,t1,x2,t2,Group,Cluster,se,effect", ["a|1|100|2|120|||3|4"], false],
  ];
  // Incidence rates, whose person-times t1 and t2 are no treatments: [what, file, effect type chosen before and after, headings, rows]
  const RATE = [
    ["a rate ratio with its CI", "study,x1,t1,x2,t2,irr,ci_lo,ci_hi\na,1,100,2,120,0.6,0.3,1.2\n", "IRR", "Study,x1,t1,x2,t2,Group,Cluster,irr,ci_lo,ci_hi", ["a|1|100|2|120|||0.6|0.3|1.2"]],
    ["a rate difference with its SE", "study,x1,t1,x2,t2,rd,se\na,1,100,2,120,-0.01,0.02\n", "IRD", "Study,x1,t1,x2,t2,Group,Cluster,rd,se", ["a|1|100|2|120|||-0.01|0.02"]],
    ["square roots of rates, with decimal commas", "study;x1;t1;x2;t2;te;seTE\na;1;100,5;2;120,25;-0,03;0,05\n", "IRSD", "Study,x1,t1,x2,t2,Group,Cluster,te,seTE", ["a|1|100.5|2|120.25|||-0.03|0.05"]],
    ["two times that are numbers, without x1 and x2", "study;t1;t2;yi;vi;se\na;1,5;12;0,1;0,04;0,2\n", "GENERIC", "Study,yi,vi,Group,Cluster,t1,t2,se", ["a|0.1|0.04|||1.5|12|0.2"]],
  ];
  // hint: at Network mode
  const imports = async (mode, what, before, text, type, headings, rows, hint = true) => {
    $(mode).click();
    choose("effectType", before);
    await csv(text);
    const said = [importButton().textContent, $("previewNetworkHint").style.display === "none" ? "no hint" : "hint"];
    doImport();
    chk(`${$(mode).textContent}: ${what}`, said.join("|") === `Import to Standard Table|${hint ? "hint" : "no hint"}` && $("effectType").value === type && heads() === headings && grid("inputTable").join("\n") === rows.join("\n"),
      `${said} ${$("effectType").value} ${heads()}\n${grid("inputTable").join("\n")}`);
  };
  for (const mode of ["modeStandard", "modeMultivariate"]) {
    for (const [what, text, ...expected] of OTHER) await imports(mode, what, "SMD", text, ...expected);
    for (const [what, text, type, headings, rows] of RATE) await imports(mode, what, type, text, type, headings, rows, false);
  }
  for (const [what, text, type, headings, rows] of RATE) {
    $("modeNetwork").click();
    choose("effectType", type);
    await csv(text);
    const said = [importButton().textContent, badge().includes("Network"), notes().some(n => n.startsWith("This file does not fit the Network table"))];
    doImport();
    chk(`Network mode: ${what} goes to the Standard table`, said.join() === "Import to Standard Table,false,true" && $("modeStandard").classList.contains("active") && $("effectType").value === type && heads() === headings
      && grid("inputTable").join("\n") === rows.join("\n"), `${said} ${$("effectType").value} ${heads()}\n${grid("inputTable").join("\n")}`);
  }
  $("modeNetwork").click();
  await csv("study;treat1;treat2;hr;se\na;1,5;2,5;0,8;0,2\n");
  const names = screenText("previewTable");
  $("modeStandard").click();                                             // while the preview is open
  chk("names of treatments are text in Network mode only", names.includes("1,52,50.8") && screenText("previewTable").includes("1.52.50.8"), `${names} / ${screenText("previewTable")}`);
  cancel();
  await csv("study,hr,ci_lo,ci_hi\na,0.8,0.6,1.07\n");
  chk("a file without treatments has no hint at Network mode", $("previewNetworkHint").style.display === "none" && importButton().textContent === "Import to Standard Table");
  cancel();
  $("modeMultivariate").click();
  await csv("study_id,outcome_id,yi,vi,study,t1,t2,se\na,o,0.1,0.04,a,1,2,0.2\n");
  chk("Multivariate: its own files go to its table", importButton().textContent === "Import to MV Table");
  doImport();
  chk("  with their rows", grid("mvTableBody").join().startsWith("a|o|0.1|0.04"), grid("mvTableBody").join());
  $("modeNetwork").click();
  empty();
  await csv("study,yi,se,ci_lo,ci_hi\na,0.1,0.2,-0.3,0.5\n");
  chk("Network mode: a file that does not fit says what is needed for both kinds", importButton().textContent === "Import to Standard Table" && notes().some(n => n.includes("study, treatment, and events and n") && n.includes("or one row per comparison, with the columns study, treat1, treat2, the effect (such as hr, md or effect), and se or both ci_lo and ci_hi.")), notes().join("\n"));
  cancel();

  console.log("--- Export and import ---");
  // Values as typed, also some that cannot be used; and names that a CSV file must quote
  const rowsFor = measure => {
    const ratio = ["HR", "OR", "RR", "IRR"].includes(measure);
    return [["S1", "A", "B", ratio ? "0.80" : "-0.80", ratio ? "0.6" : "-1.0", ratio ? "1.07" : "-0.6", ""], ['a "b"; c', "1,5", "2,5", ratio ? "1.5" : "0", "", "", "1e-1"],
      ["=2+2", "-x", "+y", "five", "", "NA", "0.2"], ["", "A", "", "2", "", "", ""]];
  };
  for (const measure of ["HR", "OR", "RR", "IRR", "RD", "MD", "SMD"]) {
    fillEffects(measure, rowsFor(measure));
    const typed = state(), file = await download("export");
    chk(`${measure}: the column of the effect is named ${measure.toLowerCase()}`, lines(file)[0] === `study,treat1,treat2,${measure.toLowerCase()},ci_lo,ci_hi,se` && lines(file).length === 5, file);
    empty(measure === "MD" ? "SMD" : "MD");
    await csv(file);
    doImport();
    chk("  the file gives the same table, measure and kind of data", state() === typed && $("netData").value === "effects" && $("netMeasure").value === measure, `${state()}\nbefore: ${typed}`);
  }
  fillNetwork("OR", [["q", "x", "5", "50"], ["q", "y", "6", "50"]]);
  const armFile = await download("export");
  chk("the file of study arms is as it was", armFile === "\uFEFFstudy,treatment,events,n\r\nq,x,5,50\r\nq,y,6,50", JSON.stringify(armFile));

  console.log("--- Text of a file is never markup ---");
  const P = "<img src=x onerror=1>";
  empty();
  await csv(`study,treat1,treat2,hr,se,${P}\n${P},<b>x</b>,y,0.8,0.2,<i>1</i>\nS,<b>x</b>,y,${P},0.2,2\n`);
  const made = () => document.querySelectorAll("#importPreview img, #importPreview b, #importPreview i, #netTableWrap img, #netTableWrap b, #netValidationWarnings img, #netReference b, #undoToast img").length;
  chk("in the preview", made() === 0 && screenText("previewTable").includes("<b>x</b>") && notes().some(n => n.includes(`does not use it: ${P}.`)), `${made()} ${notes().join("\n")}`);
  await csv(`study,treat1,treat2,${P}hr,se\n`.replace(`${P}hr`, "TE") + `${P},a,b,0.8,0.2\n`);
  chk("  and in the message about a column of logarithms", made() === 0 && importButton().disabled, notes().join("\n"));
  await csv(`study,treat1,treat2,hr,se\n${P},<b>x</b>,y,0.8,0.2\n`);
  doImport();
  await run();
  chk("  and in the table, its messages and the results", made() === 0 && !document.querySelector("#networkSection img, #networkSection b") && !!networkState.last && table()[0].startsWith(`${P}|<b>x</b>|y|0.8`), `${made()} ${state()}`);
  finish("tests of files with reported effects");
} else {
  console.log("--- The example data ---");
  const HINT = "Type one row per comparison, or import a CSV file. Then click Run.";
  const EMPTY = ["||||||"];
  const armsOf = measure => networkExample(measure).map(r => Object.values(r).join("|"));
  chk("Senn2013 of netmeta, as R has it", JSON.stringify(networkExample("MD", "effects").map(Object.values)) === JSON.stringify(SENN.rows.study.map((_, i) => ["study", "treat1", "treat2", "effect", "se"].map(k => SENN.rows[k][i]))));
  chk("  and of no other measure", ["HR", "OR", "RR", "RD", "IRR", "SMD"].every(m => !networkExample(m, "effects").length));
  $("modeNetwork").click();
  chk("on the page as it is opened: study arms with OR", shows("arms", "OR", armsOf("OR")), state().slice(0, 200));
  choose("netData", "effects");
  chk("reported effects with OR, for which there is no example: an empty table that says what to do", shows("effects", "OR", EMPTY) && messages() === `${armsOf("OR").length} rows of study arms are kept but not shown. To see them, choose Study arms under Data.` && screenText("netValidationWarnings").startsWith(HINT), `${state()} ${screenText("netValidationWarnings")}`);
  choose("netMeasure", "MD");
  chk("another measure brings its example: MD", shows("effects", "MD", SENN_ROWS), state().slice(0, 300));
  choose("netReference", SENN.treatments[0]); choose("netMethod", "REML"); choose("netCiMethod", "normal"); choose("netCiLevel", "95"); choose("netDirection", "small");
  await run();
  chk("  which runs", !!networkState.last && networkState.last.data === "effects", messages());
  checkScreen("the example", SENN, "MD", { reference: SENN.treatments[0] }, () => {});
  for (const measure of ["HR", "SMD", "RR", "RD", "IRR"]) {
    choose("netMeasure", measure);
    chk(`  ${measure}: empty, with what to do`, shows("effects", measure, EMPTY) && screenText("netValidationWarnings").startsWith(HINT), state().slice(0, 200));
    choose("netMeasure", "MD");
  }
  chk("  and MD brings it back", shows("effects", "MD", SENN_ROWS), state().slice(0, 300));
  // The menu Data: what is typed is shown again, and the example takes the place of an empty table only
  choose("netData", "arms");
  choose("netMeasure", "SMD");
  chk("study arms: the example of the measure, as before", shows("arms", "SMD", armsOf("SMD")), state().slice(0, 200));
  populateNetworkExample("SMD", "effects");
  chk("a kind of data without an example can be emptied", shows("effects", "SMD", EMPTY), state());
  choose("netData", "arms");
  choose("netMeasure", "MD");
  choose("netData", "effects");
  chk("with nothing typed, the menu Data brings the example", shows("effects", "MD", SENN_ROWS), state().slice(0, 300));
  const first = $("netTableBody").rows[0].querySelector("input");
  first.value = "typed by hand";
  first.dispatchEvent(new window.Event("input", { bubbles: true }));
  choose("netData", "arms"); choose("netData", "effects");
  chk("  and what is typed comes back as it was", table()[0].startsWith("typed by hand|Metformin|Placebo|-1.9") && table().length === SENN_ROWS.length, table()[0]);
  finish("tests of the example data of Network mode");
}
