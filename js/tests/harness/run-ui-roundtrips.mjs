// =============================================================================
// run-ui-roundtrips.mjs — what is saved in a session or CSV file comes back, and nothing of the previous data stays
//
//   node js/tests/harness/run-ui-roundtrips.mjs        (also part of run_tests.mjs, as its own process)
//
// That a run after loading gives the same results as typing the data is tested in run-ui-sequences.mjs.
// =============================================================================
import { $, window, until, choose, cell, modCell, modColumns, fill, fillMV, fillNetwork, fillEffects, addModerator, removeTag, upload, run, download, report, screenText, chk, finish } from "./ui-test-env.mjs";
import { currentMode, defineModes, isMode, modeActions, setMode } from "../../ui/ui-mode.js";

const parse = text => JSON.parse(text.replace(/^\uFEFF/, ""));
const session = async () => parse(await download("saveSession"));
const load = data => upload("sessionFile", "session.json", JSON.stringify(data));
const importCSV = async text => { await upload("csvFile", "data.csv", text); $("previewImport").click(); };
const rowsOf = rows => [...rows].map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|"));
const table = () => rowsOf([...$("inputTable").rows].slice(1)), mvTable = () => rowsOf($("mvTableBody").rows), netTable = () => rowsOf($("netTableBody").rows);
const headers = () => [...$("inputTable").rows[0].cells].map(c => c.dataset.mod ?? c.firstChild.textContent.trim());
// The same with each value next to the name of its column: columns used only for scale move to the end when loading
const byColumn = () => [...$("inputTable").rows].slice(1).map(r => [...r.querySelectorAll("input")].map((el, i) => `${headers()[i]}${el.dataset.mod ? "*" : ""}=${el.value}`).sort().join("|")).join("\n");
const DRAFT = "meta-analysis-draft";
const Y = [["a", -0.1, 0.04], ["b", 0.62, 0.05], ["c", 0.35, 0.02], ["d", -0.2, 0.06], ["e", 0.9, 0.05], ["f", 0.41, 0.03], ["g", 0.15, 0.03]];
const generic = Y.map(r => [...r, "", ""]);
const BLANK = { version: 1, settings: { effectType: "GENERIC" }, moderators: [], studies: Y.map(([study, yi, vi]) => ({ study, inputs: { yi: String(yi), vi: String(vi) } })) };

// Nothing of the last run may be visible or exportable
const cleared = () => {
  const shown = [...document.querySelectorAll("#forestSection, #mvForestSection, #networkSection, .results-section")].filter(el => el.style.display !== "none").map(el => el.id);
  const problems = [shown.length && `visible: ${shown}`, ($("results").textContent || $("networkSummary").textContent) && "pooled result", $("outputPlaceholder").style.display === "none" && "no placeholder",
    !$("toggleResults").disabled && "Results tab", ...["exportReportHTML", "exportReportPDF", "exportReportDOCX"].filter(id => !$(id).disabled)].filter(Boolean);
  return problems.join("; ");
};
const chkCleared = label => { const left = cleared(); chk(label, !left, left); };

console.log("--- Every setting is saved in a session ---");
// Text boxes and sliders need a value here; a new one without it fails the test.
const VALUES = { fsnTrivial: "0.25", selCuts: "0.01, 0.2, 1", selWeights: "1, 0.7, 0.3", bayesMu0: "-0.3", bayesSigmaMu: "1.5", bayesSigmaTau: "0.7", rveRho: "0.35", mvRho: "-0.25" };
const NOT_SETTINGS = /^(preview|effectType$|modName|modType|interactTerm|scaleMod|robDomainInput|mvModName)/;   // for adding things, or tested below
const controls = [...$("inputControls").querySelectorAll("select, input"), $("cumulativeOrder"), $("netFunnelComparisons")].filter(el => !NOT_SETTINGS.test(el.id));
const value = el => el.type === "checkbox" ? String(el.checked) : el.value;
const values = () => Object.fromEntries(controls.map(el => [el.id, value(el)]));
const differ = (a, b) => Object.keys(a).filter(id => a[id] !== b[id]).map(id => `${id}: ${a[id]} / ${b[id]}`).join(", ");
const defaults = values();
const ARMS = [["A", "x", 5, 50], ["A", "y", 8, 50], ["B", "y", 9, 60], ["B", "z", 4, 60], ["C", "x", 6, 40], ["C", "z", 7, 40]];
const EFFECTS = [["A", "x", "y", 0.8, 0.6, 1.07, ""], ["B", "y", "z", 1.2, "", "", 0.2]];
fillEffects("OR", EFFECTS); fillNetwork("OR", ARMS); choose("netReference", ""); $("modeStandard").click();                    // so that the menu of reference treatments has a second choice
const change = () => {
  for (const el of controls) {
    if (el.type === "checkbox") { el.checked = true; el.dispatchEvent(new window.Event("change", { bubbles: true })); continue; }
    const other = el.tagName === "SELECT" ? [...el.options].find(o => o.value !== defaults[el.id] && !o.disabled && o.value !== "custom")?.value : VALUES[el.id];
    if (other === undefined) throw new Error(`give ${el.id} a value in VALUES`);
    choose(el.id, other);
  }
};
fill("GENERIC", generic);
change();
const set = values(), withSettings = await session();
const unchanged = controls.filter(el => set[el.id] === defaults[el.id]).map(el => el.id);
chk(`${controls.length} settings were changed`, !unchanged.length, unchanged.join());
await load(BLANK);
chk("a session without them (older version) gives the defaults", !differ(values(), defaults), differ(values(), defaults));
await load(withSettings);
chk("all come back", !differ(values(), set), differ(values(), set));
chk("  and are saved again as before", JSON.stringify(await session()) === JSON.stringify(withSettings));
await load(BLANK);
for (const method of ["MH", "Peto", "GLMM"]) {
  fill("OR"); choose("tauMethod", method);
  const s = await session();
  await load(BLANK);
  await load(s);
  chk(`tauMethod = ${method}`, $("tauMethod").value === method && $("ciMethod").value === "normal" && $("useTrimFill").disabled);
}
for (const [type, ci] of [["OR", "PL"], ["IRR", "t"], ["PLO", "PL"], ["IR", "normal"]]) {
  fill(type); choose("tauMethod", "GLMM"); choose("ciMethod", ci);
  const s = await session();
  await load(BLANK);
  await load(s);
  chk(`GLMM for ${type}, CI ${ci}`, $("tauMethod").value === "GLMM" && $("ciMethod").value === ci && JSON.stringify(await session()) === JSON.stringify(s), `${$("tauMethod").value} ${$("ciMethod").value}`);
}
// A GLMM with a regression: the loaded session gives the same regression on screen. Study 3 has no value for one of its moderators
{
  await load(BLANK);
  fill("OR", Array.from({ length: 12 }, (_, i) => [`S${i + 1}`, 3 + i % 5, 40 + i, 6 + (i * 5) % 7, 38 + 2 * i, "", ""]));
  choose("tauMethod", "GLMM"); choose("ciMethod", "t");
  $("modType").value = "poly2"; addModerator("dose", Array.from({ length: 12 }, (_, i) => (i * 5) % 12));
  $("modType").value = "categorical"; addModerator("arm", Array.from({ length: 12 }, (_, i) => i === 2 ? "" : "ab"[i % 2])); $("modType").value = "linear";
  $("interactTermA").value = "dose"; $("interactTermB").value = "arm"; $("addInteraction").click();
  await run();
  const s = await session(), before = screenText("regressionPanel"), notes = $("bubblePlots").textContent;
  await load(BLANK);
  chk("a GLMM regression is gone after loading other data", $("regressionSection").style.display === "none" && $("tauMethod").value !== "GLMM");
  await load(s);
  await run();
  chk("a session with a GLMM regression gives the same regression", /· Generalized linear mixed model .*dose².*×/.test(before) && before.includes("1 study left out of the regression") && screenText("regressionPanel") === before && $("bubblePlots").textContent === notes, before.slice(0, 300));
  for (let b; (b = $("modTags").querySelector("button"));) b.click();
  await load(BLANK);
}
// An effect type without a GLMM, in a session changed by hand: REML, not an analysis by another name
fill("RR"); choose("tauMethod", "REML");
const edited = await session();
await load(BLANK);
await load({ ...edited, settings: { ...edited.settings, tauMethod: "GLMM", ciMethod: "KH" } });
await run();
chk("a session with GLMM for risk ratios gives REML", $("tauMethod").value === "REML" && $("ciMethod").value === "KH" && (await report()).includes("Pooling: REML") && !screenText("results").includes("GLMM"), `${$("tauMethod").value} ${screenText("results").slice(0, 200)}`);
// Importing a CSV file of another effect type does the same
fill("OR"); choose("tauMethod", "REML");
const file2 = await download("export");
fill("PLO"); choose("tauMethod", "GLMM");
await upload("csvFile", "data.csv", file2);
choose("previewEffectType", "RR");
$("previewImport").click();
chk("a CSV file of risk ratios ends the GLMM", $("effectType").value === "RR" && $("tauMethod").value === "REML" && $("tauMethod").querySelector('[value="GLMM"]').disabled, `${$("effectType").value} ${$("tauMethod").value}`);
await load(BLANK);

console.log("--- Data, moderators and risk of bias in a session ---");
await load(BLANK);
fill("GENERIC", generic.map((r, i) => [...r.slice(0, 3), i % 2 ? "x" : "y", `c${i % 3}`]));
cell(2, 1).value = "-1.5e-3";
addModerator("scale only", [3, 1, 2, 5, 4, 7, -6.5], "scaleMod");            // its column comes before those of the regression
$("modType").value = "rcs3"; addModerator("dose", [1, 2, 3, 4, 5, 6, 8]);
$("modType").value = "categorical"; addModerator("vi", ["A", "B", "A", "B", "A", "B", ""]); $("modType").value = "linear";
addModerator("dose", [], "scaleMod");
$("interactTermA").value = "dose"; $("interactTermB").value = "vi"; $("addInteraction").click();
chk("a new row has a cell for every column", ($("addStudy").click(), $("inputTable").rows[8].cells.length === $("inputTable").rows[0].cells.length));
$("inputTable").rows[8].remove();
$("robDomainInput").value = "Blinding"; $("addRobDomain").click();
const ratings = () => [...$("robDataGrid").querySelectorAll("select")].map(s => s.value).join();
[...$("robDataGrid").querySelectorAll("select")].forEach((s, i) => { s.value = ["Low", "High", "NI"][i % 3]; s.dispatchEvent(new window.Event("change")); });
const rated = ratings(), typed = byColumn(), full = await session();
const tags = () => ["modTags", "scaleModTags", "interactionTags", "robDomainTags"].map(id => $(id).textContent).join(" / "), typedTags = tags();
await load(BLANK);
chk("loading other data removes them", headers().join() === "Study,yi,vi,Group,Cluster,Actions" && tags() === " /  /  / " && !ratings(), `${headers()} ${tags()}`);
$("inputTable").rows[1].querySelector(".remove-btn").click();                 // study "a", which the session rates too
await load(full);
await new Promise(r => setTimeout(r, 5200));                                  // until the undo of the deletion has expired
chk("the table comes back, with the columns used only for scale", byColumn() === typed, byColumn());
chk("so do the tags", tags() === typedTags, tags());
chk("so does the risk of bias, also of a study that had just been deleted", ratings() === rated, ratings());
chk("saved again as before", JSON.stringify(await session()) === JSON.stringify(full));

console.log("--- CSV files ---");
await load(BLANK);
fill("GENERIC", generic);
cell(1, 0).value = 'O"Neil; Lee, Q; W; E; R; T; Z'; cell(2, 0).value = "-x\ty"; cell(3, 1).value = "-1.5e-3";
for (const name of ["Dose", "dose", "yi", "Group"]) addModerator(name, Y.map((_, i) => name.length * 10 - i * 5.5));
addModerator("scale", [1, 2, 3, 4, 5, 6, 7], "scaleMod");
let before = table().join("\n"), file = await download("export");
chk("columns used only for scale have a header", file.split("\r\n")[0].endsWith("Dose,dose,yi,Group,scale"), file.split("\r\n")[0]);
await run();
await importCSV(file);
chk("the same table, whatever the names", table().join("\n") === before, table().join("\n"));
chkCleared("the old results are gone");
chk("the scale moderators of the old data too", $("scaleModTags").textContent === "" && !(await session()).scaleModerators.length);
localStorage.removeItem(DRAFT);
await new Promise(r => setTimeout(r, 1300));
chk("saved as a draft", parse(localStorage.getItem(DRAFT) ?? "{}").studies?.length === 7);
$("inputTable").rows[1].querySelector(".remove-btn").click();
chk("a study being deleted is left out of the export", (await download("export")).split("\r\n").length === 7);
await importCSV("Study;yi;vi;Group;Cluster;m\r\nMüller;-0,1;0,04;;;-1,5\r\nb;0,5;5e-2;;;2,5e-1\r\nc;-1,3e-1;0,03;;;3");
chk("decimal commas", table().join(" ") === "Müller|-0.1|0.04|||-1.5 b|0.5|5e-2|||2.5e-1 c|-1.3e-1|0.03|||3", table().join(" "));
await importCSV('"","study","dose","yi","vi"\n"1","a",7,0.1,0.04\n"2","b",8,0.5,0.05');
chk("the row names of R's write.csv() do not shift the moderators", table().join(" ") === "a|0.1|0.04|||7 b|0.5|0.05|||8" && modColumns().join() === "dose", table().join(" "));

console.log("--- Multivariate ---");
const MV = [["s1", "o1", -0.3, 0.02, 5, 1], ["s1", "o2", 0.5, 0.03, 5, 2], ["s2", "o1", 0.1, 0.02, -6.5, 3], ["s2", "o2", 0.7, 0.04, 6, 4], ["s3", "o1", 0.2, 0.03, 7, 5], ["s3", "o2", 0.9, 0.02, 8, 6]];
await load(BLANK);
fillMV(MV, ["yi", "outcome_id"]);
choose("mvForestView", "combined"); $("mvShowPI").checked = true;
before = mvTable().join("\n"); file = await download("export");
const mvSession = await session();
await load(BLANK);
chk("a session without Multivariate data empties the table and resets its plot", mvTable().join() === "|||" && $("mvModTags").textContent === "" && $("mvForestView").value === "separate" && !$("mvShowPI").checked && $("modeStandard").classList.contains("active"), mvTable().join("\n"));
await load(mvSession);
chk("session: the same table, whatever the names of the moderators", mvTable().join("\n") === before && $("modeMultivariate").classList.contains("active"), mvTable().join("\n"));
const { mods, ...rest } = mvSession.mv.rows[2];
await load({ ...mvSession, mv: { ...mvSession.mv, moderators: ["x"], rows: [{ ...rest, x: "4" }] } });
chk("session of version 1.3.1", mvTable().join() === "s2|o1|0.1|0.02|4", mvTable().join());
await importCSV(file);
chk("CSV: the same table", mvTable().join("\n") === before, mvTable().join("\n"));
localStorage.removeItem(DRAFT);
await new Promise(r => setTimeout(r, 1300));
chk("saved as a draft", parse(localStorage.getItem(DRAFT) ?? "{}").mv?.rows.length === 6);
$("mvTableBody").rows[0].querySelector(".remove-btn").click();
chk("a row being deleted is left out of the export", (await download("export")).split("\r\n").length === 6);
await importCSV("study_id;outcome_id;yi;vi;x\ns1;o1;-0,3;0,02;1,5\ns1;o2;0,5;0,03;2");
chk("decimal commas", mvTable().join(" ") === "s1|o1|-0.3|0.02|1.5 s1|o2|0.5|0.03|2", mvTable().join(" "));
await importCSV("Study,yi,vi\na,0.1,0.04\nb,0.5,0.05");
chk("another kind of file opens in Standard mode, where its data are", $("modeStandard").classList.contains("active") && table().length === 2);

console.log("--- Network ---");
{
  await load(BLANK);
  chk("a session without Network data empties the table", netTable().join() === "|||" && $("netMeasure").value === "OR" && $("netReference").options.length === 1, netTable().join("\n"));
  fillNetwork("MD", [["A", " x", 5, "1.10", 50], ["A", "y", "n/a", 2, 50], ["", "", "", "", ""], ["B", "y", 9, 2, 60], ["B", "z", 4, 2, 60]]);
  choose("netMeasure", "OR"); choose("netReference", "z"); choose("netDirection", "large"); choose("netCiLevel", "99"); choose("netFunnelComparisons", "all");
  const kept = netTable().filter(r => r !== "|||").join("\n"), s = await session();
  chk("without reported effects the session has none", s.network.data === "arms" && !s.network.effects?.length, JSON.stringify(s.network));
  chk("only rows with something in them are saved, as typed", s.network.rows.length === 4 && s.network.rows[0].treatment === " x" && s.network.rows[0].sd === "1.10" && s.network.rows[1].mean === "n/a", JSON.stringify(s.network.rows));
  await load(BLANK);
  await load(s);
  chk("session: the same table, also what another measure uses", netTable().join("\n") === kept && (choose("netMeasure", "MD"), netTable()[0] === "A| x|5|1.10|50"), netTable().join("\n"));
  choose("netMeasure", "OR");
  chk("  and saved again as before", JSON.stringify(await session()) === JSON.stringify(s));
  chk("the level is one setting for all modes", $("ciLevel").value === "99" && $("mvCiLevel").value === "99" && $("netBadge").style.display === "");
  $("resetNetwork").click();
  chk("Reset gives the defaults, and keeps the measure and the table", ["netMethod", "netCiMethod", "netReference", "netDirection", "netCiLevel", "netFunnelComparisons"].every(id => $(id).value === defaults[id]) && $("netMeasure").value === "OR" && netTable().join("\n") === kept && $("netBadge").style.display === "none");
  // The reference is a name, also if no row has it
  await load({ ...s, network: { ...s.network, reference: "gone" } });
  chk("a reference treatment that the table lacks stays, and is shown as such", $("netReference").value === "gone" && $("netReference").selectedOptions[0].textContent === "gone (not in the table)" && (await session()).network.reference === "gone");
  fillNetwork("OR", ARMS);
  localStorage.removeItem(DRAFT);
  await new Promise(r => setTimeout(r, 1300));
  chk("saved as a draft", parse(localStorage.getItem(DRAFT) ?? "{}").network?.rows.length === 6);
  // Reported effects alone are work too
  await load({ ...BLANK, studies: [] });
  fillEffects("HR", EFFECTS);
  localStorage.removeItem(DRAFT);
  await new Promise(r => setTimeout(r, 1300));
  const draft = parse(localStorage.getItem(DRAFT) ?? "{}").network;
  chk("  and reported effects too", draft?.data === "effects" && draft.measure === "HR" && draft.effects.length === 2 && draft.effects[0].ci_hi === "1.07", JSON.stringify(draft));
}

console.log("--- The mode ---");
{
  const buttons = [...$("analysisModeTabs").querySelectorAll("[data-mode]")], names = buttons.map(b => b.dataset.mode);
  const tagged = [...document.querySelectorAll("[data-for-mode]")], areas = [...document.querySelectorAll("[data-results-of]")];
  const refused = action => { try { action(); return false; } catch { return true; } };
  // The mode, and whether the pressed button and everything that is shown belong to it
  const shown = () => {
    const wrong = [...buttons.filter(b => b.classList.contains("active") !== (b.dataset.mode === currentMode()) || b.getAttribute("aria-pressed") !== String(b.dataset.mode === currentMode())),
      ...tagged.filter(el => (el.style.display !== "none") !== (el.dataset.forMode === currentMode()))];
    return wrong.length ? `${currentMode()}, but wrong: ${wrong.map(el => el.id)}` : currentMode();
  };
  const same = (label, got, want) => chk(label, got === want, got);
  chk("each button and each tagged element names a mode that exists", names.length >= 2 && names.every(isMode) && [...tagged.map(el => el.dataset.forMode), ...areas.map(el => el.dataset.resultsOf)].every(m => names.includes(m)), names.join());
  for (const button of buttons) {
    button.click();
    same(`the button ${button.textContent} shows its mode, and nothing of another`, shown(), button.dataset.mode);
    const saved = await session();
    same("  a session keeps it", saved.mode, button.dataset.mode);
    buttons.find(b => b !== button).click();
    await load(saved);
    same("  and opens in it", shown(), button.dataset.mode);
    chk("  without a message", $("csvWarning").style.display === "none", screenText("csvWarning"));
  }
  $("modeMultivariate").click();
  for (const unknown of ["Network", "MV", "", "constructor", undefined, null, ["mv"]]) {
    chk(`the mode ${JSON.stringify(unknown)} is refused, and nothing changes`, !isMode(unknown) && refused(() => setMode(unknown)) && (unknown === undefined || refused(() => modeActions(unknown))) && shown() === "mv", shown());
  }
  chk("so is a table in which a mode lacks an action", refused(() => defineModes({ standard: { run: () => "", clear: () => "" }, mv: { run: () => "" } })) && names.every(isMode));

  const { mode: _, ...old } = await session(), { mv: data, ...noData } = old;
  for (const [label, file, want] of [["mv.active: true", { ...old, mv: { ...data, active: true } }, "mv"], ["mv.active: false", { ...old, mv: { ...data, active: false } }, "standard"],
    ["mv without active", old, "mv"], ["no mv", noData, "standard"]]) {
    $(want === "mv" ? "modeStandard" : "modeMultivariate").click();
    await load(file);
    same(`session of an older version, ${label}`, shown(), want);
    chk("  without a message", $("csvWarning").style.display === "none", screenText("csvWarning"));
  }
  for (const unknown of ["Network", "constructor", null, ["mv"]]) {
    $("modeMultivariate").click();
    await load({ ...old, mode: unknown });
    chk(`a session with the mode ${JSON.stringify(unknown)} opens in Standard mode, with a message`, shown() === "standard" && screenText("csvWarning").includes("defaults apply instead: analysis mode"), `${shown()} / ${screenText("csvWarning")}`);
  }
}
await load(BLANK);

console.log("--- Results of other data are removed ---");
fill("GENERIC", generic);
await run();
chk("there are results", !$("exportReportHTML").disabled && (await report()).length > 1000);
await load(BLANK);
chkCleared("after loading a session");
chk("  without a message", $("inputStaleBadge").hidden);
await run();
Y.forEach((_, i) => { cell(i + 1, 2).value = ""; });
await run();
chkCleared("after a run without valid studies");
chk("  with a message next to Run and on the results page", !$("inputStaleBadge").hidden && [screenText("inputStaleBadge"), screenText("outputPlaceholder")].every(t => t.startsWith("No valid studies")), screenText("inputStaleBadge"));
fill("GENERIC", generic);
await run();
chk("the next run shows results again", $("inputStaleBadge").hidden && $("outputPlaceholder").style.display === "none" && !$("toggleResults").disabled && !$("exportReportDOCX").disabled);
cell(1, 1).value = "0.3"; cell(1, 1).dispatchEvent(new window.Event("input", { bubbles: true }));
await until("stale banner", () => $("staleBanner").style.display === "block");
chk("an ordinary edit keeps them, marked as out of date", screenText("inputStaleBadge").startsWith("Results out of date") && !$("exportReportHTML").disabled);
await load(BLANK);
await run();
fillMV(MV.slice(0, 2).map(r => r.slice(0, 4)));
await run();
chkCleared("after a Multivariate run that fails");
chk("  with a message", screenText("inputStaleBadge").startsWith("No results") && screenText("mvValidationWarnings").includes("3 studies"));
fillMV(MV.map(r => r.slice(0, 4)));
await run();
chk("a Multivariate run shows results again", $("inputStaleBadge").hidden && $("mvForestSection").style.display === "" && !$("exportReportHTML").disabled);
await load(BLANK);
chkCleared("a session loaded after a Multivariate run");
fillNetwork("OR", ARMS);
await run();
chk("a Network run shows its results", $("networkSection").style.display === "" && $("networkSummary").textContent.includes("3 studies") && $("mvForestSection").style.display === "none");
fillNetwork("OR", ARMS.slice(0, 1));
await run();
chkCleared("after a Network run that fails");
fillNetwork("OR", ARMS);
await run();
await load(BLANK);
chkCleared("a session loaded after a Network run");
fillNetwork("OR", ARMS); fillEffects("RR", EFFECTS); choose("netReference", "z"); choose("netDirection", "small"); choose("netFunnelComparisons", "all"); $("modeStandard").click();
addModerator("m", [1, 2, 3, 4, 5, 6, 8]);
await run();
choose("permIter", "99"); $("permRunBtn").click();
await until("permutation test", () => $("permResults").textContent.includes("99 permutations"));
addModerator("z", [2, 1, 3, 5, 4, 7, 6], "scaleMod");
await run();
chk("no permutation test with a location-scale model", $("permSection").style.display === "none" && !$("permResults").textContent && !(await report()).includes("99 permutations"));
removeTag("scaleModTags", "z");
$("draftStartFresh").click(); $("draftStartFresh").click();
chkCleared("after discarding the draft");
chk("  which also empties the tables and moderators", table().join() === "||||||||" && modColumns().length === 0 && mvTable().join() === "|||" && $("effectType").value === "SMD", `${table()} ${modColumns()} ${mvTable()}`);
chk("  and those of Network mode", netTable().join() === "|||" && ["netMeasure", "netData", "netReference", "netDirection", "netFunnelComparisons"].every(id => $(id).value === defaults[id]) && $("netReference").options.length === 1 && !$("netValidationWarnings").textContent.includes("not shown")
  && !(await session()).network.effects?.length, `${netTable()} ${$("netReference").textContent}`);

finish("round-trip tests");
