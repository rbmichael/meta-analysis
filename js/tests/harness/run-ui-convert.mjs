// =============================================================================
// run-ui-convert.mjs — a median, SE or CI in place of a mean and SD, as part of a table row
//
//   node js/tests/harness/run-ui-convert.mjs        (also part of run_tests.mjs, as its own process)
//
// Effects: js/tests/crosscheck_convert.json, `studies` (metafor's escalc() on the values of conv.fivenum() or of raw data),
// written by scripts/crosscheck_convert.R. The calculation itself is tested in run-convert.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, cell, fill, addModerator, removeTag, upload, run, download, report, screenText, chk, finish } from "./ui-test-env.mjs";
import { effectProfiles } from "../../core/profiles.js";
import { collectStudies } from "../../ui/ui-table.js";

const REF = JSON.parse(readFileSync(new URL("../crosscheck_convert.json", import.meta.url), "utf8")).studies;
const TOL = 1e-6;
const pageErrors = [];
window.addEventListener("error", e => pageErrors.push(e.message));

const wait = ms => new Promise(r => setTimeout(r, ms));
const typeIn = (input, value) => { input.value = value; input.dispatchEvent(new window.Event("input", { bubbles: true })); };
const settle = () => wait(200);                            // the cells are checked 150 ms after the last key
const type = async (input, value) => { typeIn(input, value); await settle(); };
const parse = text => JSON.parse(text.replace(/^\uFEFF/, ""));
const session = async () => parse(await download("saveSession"));
const load = data => upload("sessionFile", "session.json", typeof data === "string" ? data : JSON.stringify(data));
const of = (effectType, studies, more = {}) => ({ version: 1, settings: { effectType }, moderators: [], studies, ...more });
const row = i => $("inputTable").rows[i];
const at = (i, col) => cell(i, effectProfiles[$("effectType").value].inputs.indexOf(col) + 1);
const state = input => [input.value, input.readOnly, input.dataset.from ?? ""].join("|");
const messages = () => [...$("validationWarnings").querySelectorAll(".validation-block > div")].map(d => d.textContent.replace(/^(❌|⚠) /, ""));
const left = () => messages().filter(m => m.endsWith("This row is left out."));
const same = (label, got, want) => chk(label, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
const close = (a, b) => Math.abs(a - b) <= TOL * Math.abs(b);
const studies = () => collectStudies().studies;
const key = (el, k, more) => el.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...more }));
const texts = values => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v)]));
const keyOf = k => k === "one" ? "" : k;

console.log("--- Which effect types ---");
const withGroups = Object.entries(effectProfiles).filter(([, p]) => p.groups);
same("the 12 types that need means and SDs", withGroups.map(([t]) => t).sort(), ["CVR", "MD", "MD_paired", "MN", "MNLN", "ROM", "SMCC", "SMD", "SMD1", "SMDH", "SMD_paired", "VR"]);
chk("each input that is a mean, SD or n belongs to a group, and the others do not", withGroups.every(([, p]) =>
  p.inputs.filter(c => /^(m|sd|n)(\d|_|$)/.test(c)).sort().join() === [...new Set(p.groups.flatMap(g => [g.mean, g.sd, g.n]).filter(Boolean))].sort().join()));

console.log("--- Effects against escalc() ---");
// As they would be in a session: nothing in the cells that were not typed
const typedStudy = (s, i) => ({ study: `S${i + 1}`, inputs: Object.fromEntries(effectProfiles[s.type].inputs.map(c => [c, String(s.inputs[c] ?? "")])), group: "", cluster: "", moderators: {},
  summary: Object.fromEntries(Object.entries(s.summary).map(([k, v]) => [keyOf(k), texts(v)])) });
for (const [t, profile] of withGroups) {
  const refs = REF.filter(s => s.type === t);
  await load(of(t, refs.map(typedStudy)));
  await run();
  const got = studies(), bad = [];
  if (got.length !== refs.length) bad.push(`${got.length} studies: ${left().join(" ")}`);
  else refs.forEach((want, i) => {
    const s = got[i], notTyped = new Map((s.converted ?? []).map(c => [c.key, c]));
    // SMN has 2n in the variance of SMD1 where the app has 2(n - 1): only the part that the effect adds
    const vi = want.vi0 === undefined ? want.vi : want.vi0 + (want.vi - want.vi0) * s.n / (s.n - 1);
    if (!close(s.yi, want.yi) || !close(s.vi, vi)) bad.push(`S${i + 1}: yi ${s.yi} (R ${want.yi}), vi ${s.vi} (R ${vi})`);
    for (const g of profile.groups) {
      const r = want.means[g.key || "one"], summary = want.summary[g.key || "one"], c = notTyped.get(g.key);
      for (const [what, col] of [["mean", g.mean], ["sd", g.sd]]) {
        if (!col) continue;
        const typed = col in want.inputs, input = at(i + 1, col);
        if (!close(s[col], r[what])) bad.push(`S${i + 1} ${col}: ${s[col]} (R ${r[what]})`);
        if (typed ? state(input) !== `${want.inputs[col]}|false|` : !(input.readOnly && Math.abs(input.value - r[what]) <= 0.00051 && input.dataset.from === c?.[`${what}From`])) bad.push(`S${i + 1} ${col}, the cell: ${state(input)}`);
        if (typed && c && c[`${what}From`] !== "reported") bad.push(`S${i + 1} ${col}: from ${c[`${what}From`]}`);
      }
      if (!!c !== [g.mean, g.sd].some(col => col && !(col in want.inputs))) bad.push(`S${i + 1}, group “${g.key}”: ${c ? "" : "not "}said to be converted`);       // not if a typed SD is all that VR needs
      if (!c) continue;
      const { dist = "normal", anyway, ...numbers } = summary, from = "se" in numbers ? "se" : "lo" in numbers ? "ci" : "quantiles";
      if ("lo" in numbers) numbers.level ??= 95;
      const sorted = o => JSON.stringify(Object.entries(o).sort());
      if (sorted(c.values) !== sorted(numbers) || c.dist !== dist || c.name !== g.name) bad.push(`S${i + 1}: ${JSON.stringify(c)}`);
      if (![c.meanFrom, c.sdFrom].includes(from) || (from === "quantiles") !== !!c.skew || c.skew && c.skew.significant !== !!anyway) bad.push(`S${i + 1}: ${JSON.stringify(c)}`);
      if (!g.mean && c.meanFrom !== null) bad.push(`S${i + 1}: a mean for ${t}`);
    }
  });
  chk(`${t}: ${refs.length} studies`, !bad.length, bad.slice(0, 5).join("\n       "));
  chk("  they are on the results page", !$("exportReportHTML").disabled && refs.every((_, i) => screenText("studyTable").includes(`S${i + 1}`)));
}

console.log("--- What the cells show ---");
const Q = { q1: "3", med: "5", q3: "7.2" }, FULL = { m2: "8", sd2: "2", n2: "28" };
const md = (summary, inputs = {}, more = {}) => ({ study: "s", inputs: { m1: "", sd1: "", n1: "30", ...FULL, ...inputs }, summary, ...more });
const OTHER = { study: "other", inputs: { m1: "10", sd1: "2", n1: "30", m2: "8.5", sd2: "2.5", n2: "28" } };
const one = async (summary, inputs, more) => { await load(of("MD", [md(summary, inputs, more), OTHER])); };
// SD = SE·√n: 1 with 1/√25, 1e-5 with 2e-6, 1.2e9 with 2.4e8
for (const [mean, se, shownSD, sd] of [["10.123456789", "0.2", "1.000", 1], ["0.5", "0.000002", "0.000010", 1e-5], ["5e9", "240000000", "1.20 × 10⁹", 1.2e9]]) {
  await one({ 1: { se } }, { m1: mean, n1: "25" });
  chk(`SD ${shownSD}`, at(1, "sd1").value.replace(/\u00a0/g, " ") === shownSD && close(studies()[0].sd1, sd) && at(1, "m1").value === mean, `${state(at(1, "sd1"))} ${studies()[0]?.sd1}`);
}
await one({ 1: { lo: "-1", hi: "1.0000000001" } });
chk("a mean that is 0 apart from rounding", at(1, "m1").value === "0.000" && studies()[0].m1 !== 0, state(at(1, "m1")));
await one({ 1: Q, 2: { se: "0.4" } }, { sd2: "" });
const names = () => ["m1", "sd1", "n1", "m2", "sd2"].map(c => at(1, c).getAttribute("aria-label"));
same("the name of a cell says that its value was not typed", names(), ["m1, s, estimated from the median, quartiles or range", "sd1, s, estimated from the median, quartiles or range", "n1, s", "m2, s", "sd2, s, calculated from the SE"]);
await type(at(1, "n1"), "3");
same("  and no longer when there is none", names().slice(0, 2), ["m1, s", "sd1, s"]);

console.log("--- What is typed changes ---");
const REF1 = REF.find(s => s.type === "MD" && "se" in (s.summary[1] ?? {})), typed1 = typedStudy(REF1, 0);
await load(of("MD", [{ ...typed1, inputs: { ...typed1.inputs, n1: "12" } }, OTHER]));
const wrongN = state(at(1, "sd1"));
typeIn(at(1, "n1"), typed1.inputs.n1);
await run();                                               // at once, before the cells are checked
chk("a run just after n was changed uses the new n", close(studies()[0].yi, REF1.yi) && close(studies()[0].vi, REF1.vi) && state(at(1, "sd1")) !== wrongN && screenText("studyTable").includes(REF1.yi.toFixed(3)), screenText("studyTable"));
chk("  and results are out of date when it changes again", $("inputStaleBadge").hidden && (typeIn(at(1, "n1"), "31"), !$("inputStaleBadge").hidden));
await one({ 1: Q });
const before = [state(at(1, "m1")), state(at(1, "sd1"))];
await type(at(1, "n1"), "4");
same("n too small: no old numbers stay in the cells", ["m1", "sd1"].map(c => state(at(1, c))), ["|false|", "|false|"]);
same("  and the reason", left(), ["s: group 1: n must be 5 or more to estimate from the median, quartiles, minimum or maximum. This row is left out."]);
chk("  the cells are marked", at(1, "m1").classList.contains("input-error") && at(1, "sd1").classList.contains("input-error") && !at(1, "m2").classList.contains("input-error") && row(1).classList.contains("row-error"));
await run();
chk("  the run is without the study", [...$("studyTable").querySelectorAll("tr")].map(r => r.cells[0].textContent.trim()).filter(t => ["s", "other"].includes(t)).join() === "other" && messages().some(m => m.startsWith("Fewer than 2 studies")), screenText("studyTable"));
for (const [n, reason] of [["", "n1 is missing"], ["NA", "n1 is missing"], ["x", "n1: “x” is not a number"]]) {
  await type(at(1, "n1"), n);
  chk(`n1 is “${n}”`, left()[0] === `s: ${reason}. This row is left out.` && state(at(1, "m1")) === "|false|", left().join(" "));
}
await type(at(1, "n1"), "30");
same("n is right again: so are the cells", [state(at(1, "m1")), state(at(1, "sd1")), left().length], [...before, 0]);
await type(at(1, "n1"), "4");
await type(at(1, "m1"), "5.5");
await type(at(1, "n1"), "30");
chk("a mean that is typed stays, only the SD is estimated", state(at(1, "m1")) === "5.5|false|" && state(at(1, "sd1")) === before[1] && studies()[0].converted[0].meanFrom === "reported", state(at(1, "m1")));
at(1, "m1").focus();
await type(at(1, "m1"), "");
chk("while it is being replaced, nothing is put into the cell", state(at(1, "m1")) === "|false|" && !left().length && studies()[0].converted[0].meanFrom === "quantiles", state(at(1, "m1")));
at(1, "n2").focus();
chk("  but when the focus leaves it", state(at(1, "m1")) === before[0], state(at(1, "m1")));
await one({ 1: Q }, { m1: "abc" });
same("a mean that is no number is not replaced", [state(at(1, "m1")), state(at(1, "sd1")), ...left()], ["abc|false|", "|false|", "s: m1: “abc” is not a number. This row is left out."]);
await one({ 1: Q }, { m1: "NA" });
same("one that is said to be missing is", state(at(1, "m1")), before[0]);
await one({ 1: { se: "0.3" } }, { m1: "5", sd1: "-2" });
same("the usual checks of a typed SD", left(), ["s: sd1 must be > 0. This row is left out."]);

console.log("--- Reasons and warnings ---");
const LEFT = " This row is left out.";
const SKEWED = { q1: "2", med: "4", q3: "9" };
for (const [what, effect, study, want] of [
  ["SE without a mean", "MD", md({ 1: { se: "0.3" } }), "s: m1 is missing."],
  ["  and without n", "MD", md({ 1: { se: "0.3" } }, { n1: "" }), "s: n1 is missing."],
  ["only a level and a distribution", "MD", md({ 1: { level: "90", dist: "lognormal", anyway: true } }), "s: m1 and sd1 are missing."],
  ["only blanks", "MD", md({ 1: { se: " ", q1: "NA", med: "" } }), "s: m1 and sd1 are missing."],
  ["a text that is no number", "MD", md({ 1: { ...Q, med: "abc" } }), "s: group 1: median: “abc” is not a number."],
  ["two of them", "MD", md({ 1: { se: "1,000", lo: "0,5", hi: "3" } }), "s: group 1: SE: “1,000” is not clear: type 1000 or 1.000 with a point; lower limit of the CI: “0,5” is not a number (use a decimal point)."],
  ["also where nothing depends on it", "MD", md({ 1: { max: "abc", se: "0.3" } }, { m1: "5", sd1: "2" }), "s: group 1: maximum: “abc” is not a number."],
  ["a level of the CI", "MD", md({ 1: { lo: "1", hi: "3", level: "80" } }), "s: group 1: The level of the CI must be 90, 95 or 99%."],
  ["an unknown distribution", "MD", md({ 1: { ...Q, dist: "gamma" } }), "s: group 1: “gamma” is not a distribution that can be assumed: choose normal or lognormal."],
  ["skewed", "MD", md({ 1: SKEWED }, { n1: "100" }), "s: group 1: The data are significantly skewed, so nothing is estimated. If log-normal data are plausible, assume that. You can also choose to estimate anyway, but the result can be far off."],
  ["both groups, and an SD", "MD", md({ 1: { min: "3" }, 2: { med: "5" } }, { m2: "", sd2: "x", n2: "20" }), "s: sd2: “x” is not a number; group 1: Enter both the minimum and the maximum, or neither."],
  ["both typed, but the summary is wrong", "MD", md({ 1: { lo: "3", hi: "2" } }, { m1: "2.5", sd1: "1" }), "s: group 1: The lower limit of the CI must be below the upper limit."],
  ["the pre-test", "SMCC", { study: "s", inputs: { m_pre: "", sd_pre: "", m_post: "8", sd_post: "2", n: "4", r: "2" }, summary: { pre: Q } }, "s: r must be between -1 and 1; pre-test: n must be 5 or more to estimate from the median, quartiles, minimum or maximum."],
  ["a type with one group", "MN", { study: "s", inputs: { m: "", sd: "", n: "4" }, summary: { "": Q } }, "s: n must be 5 or more to estimate from the median, quartiles, minimum or maximum."],
  ["an estimated mean that the type cannot use", "MNLN", { study: "s", inputs: { m: "", sd: "", n: "40" }, summary: { "": { q1: "-9", med: "-7", q3: "-5" } } }, "s: m must be > 0."],
]) {
  await load(of(effect, [study]));
  same(what, left(), [want + LEFT]);
}
await load(of("VR", [{ study: "s", inputs: { sd1: "", n1: "30", sd2: "2", n2: "28" }, summary: { 1: { se: "0.3" } } }]));
chk("without a mean, where the type has none", !left().length && at(1, "sd1").dataset.from === "se" && studies()[0].converted[0].meanFrom === null, left().join(" "));
await one({ 1: { lo: "4", hi: "6" } }, { m1: "5.8" });
same("a warning, and the study stays", [left().length, messages().filter(m => m.includes("CI"))], [0, ["s: group 1: The mean is not near the middle of its CI. Check for a typing error, or a CI from another scale, such as logarithms"]]);
await one({ 1: { ...SKEWED, anyway: true } }, { n1: "100" });
chk("estimated anyway", !left().length && studies()[0].converted[0].skew.significant && at(1, "m1").dataset.from === "quantiles");
await one({ 1: { se: "0.3" } }, { m1: "5", sd1: "2" });
chk("a summary beside a typed mean and SD: nothing is converted", !left().length && !("converted" in studies()[0]) && !("converted" in studies()[1]) && at(1, "sd1").value === "2");

console.log("--- Sessions and saved work ---");
const S = [md({ 1: { ...Q, dist: "lognormal", anyway: true }, 2: { lo: "7", hi: "9.0", level: "90" } }, { m2: "", sd2: "" }, { group: "x", cluster: "c", moderators: { dose: "3" } }), OTHER];
const withMod = { moderators: [{ name: "dose", type: "continuous" }] };
await load(of("MD", S, withMod));
const saved = await session(), shown = () => [...$("inputTable").rows].slice(1).map(r => [...r.querySelectorAll("input")].map(state).join(" ")).join("\n"), table = shown();
same("the summary is saved as typed, and nothing in the calculated cells", [saved.studies[0].summary, saved.studies[0].inputs, saved.studies[1].summary], [S[0].summary, { m1: "", sd1: "", n1: "30", m2: "", sd2: "", n2: "28" }, undefined]);
await load(of("GENERIC", []));
await load(saved);
chk("it comes back", shown() === table && JSON.stringify(await session()) === JSON.stringify(saved) && !messages().some(m => m.includes("median")), shown());
await type(cell(1, 0), "renamed");
await until("saved", () => window.localStorage.getItem("meta-analysis-draft")?.includes("renamed"));
same("and is in the work that is saved automatically", JSON.parse(window.localStorage.getItem("meta-analysis-draft")).studies[0].summary, S[0].summary);
await load(of("MD", [{ study: "", inputs: {}, summary: { 1: { med: "5" } } }]));
chk("a row with only a summary is not empty", left()[0] === "Row 1: n1, m2, sd2 and n2 are missing. This row is left out.", left().join(" "));
chk("  and is saved", (await session()).studies.length === 1);
await load(of("MD", [OTHER]));
chk("a session without summaries", studies().length === 1 && !("summary" in (await session()).studies[0]) && !$("inputTable").querySelector("[data-from], input[readonly]"));

const refused = async summary => { $("csvWarning").textContent = ""; await load(of("MD", [md(summary)])); return $("csvWarning").textContent; };
await load(of("MD", [OTHER]));
for (const summary of [null, [], "x", 3, { 1: null }, { 1: "x" }, { 1: [1] }, { 1: { q1: {} } }, { 1: { q1: ["1"] } }]) {
  const text = await refused(summary);
  chk(`refused: ${JSON.stringify(summary)}`, text === "Session file cannot be read: studies has the wrong form." && cell(1, 0).value === "other", text);
}
await load(`{"version":1,"settings":{"effectType":"MD"},"studies":[{"study":"s","inputs":{"m1":"5","sd1":"","n1":30,"m2":8,"sd2":2,"n2":28},
  "summary":{"1":{"se":0.3,"q1":null,"__proto__":"1","what":"2","anyway":"yes"},"__proto__":{"se":"1"},"constructor":{"se":"1"},"7":{"se":"1"},"pre":{}}}]}`);
same("numbers are taken as texts, and unknown names dropped", [(await session()).studies[0].summary, state(at(1, "sd1")), pageErrors.length], [{ 1: { se: "0.3" } }, "1.643|true|se", 0]);
const EVIL = "<img src=x onerror=boom()>";
await load(of("MD", [md({ 1: { ...Q, med: EVIL } }), md({ 1: { ...Q, dist: EVIL } }), OTHER, { ...OTHER, study: "o2" }]));
await run();
chk("no text of it runs as markup", left().filter(m => m.includes(EVIL)).length === 2 && !document.querySelector("img[src=x]") && (await report()).includes("other") && !/<img src=x/.test(await report()), left().join(" "));

console.log("--- Another effect type ---");
const KEPT = groups => `The median, SE or CI entered for ${groups} is not used by this effect type. It is kept, and comes back with an effect type that has ${groups.includes(" and ") ? "these groups" : "this group"}.`;
const kept = () => messages().filter(m => m.includes("not used by this effect type"));
await load(of("MD", S, withMod));
for (const t of ["SMD", "SMDH", "ROM", "CVR"]) { choose("effectType", t); chk(`${t}: works there too`, shown() === table && !kept().length, shown()); }
choose("effectType", "VR");
chk("VR: only the SDs", at(1, "sd1").dataset.from === "quantiles" && at(1, "sd2").dataset.from === "ci" && kept().join() === "Values typed under m1 and m2 are not used by this effect type. They are kept, and come back with an effect type that has these columns.", `${shown()} ${kept().join(" ")}`);
choose("effectType", "SMCC");
same("SMCC: set aside", [$("inputTable").querySelectorAll("[data-from]").length, kept()], [0, ["Values typed under n1, n2, m1, m2, sd1 and sd2 are not used by this effect type. They are kept, and come back with an effect type that has these columns. " + KEPT("group 1 and group 2")]]);
const aside = await session();
await load(of("MD", [OTHER]));
await load(aside);
same("  also in a session", (await session()).studies[0].summary, S[0].summary);
choose("effectType", "GENERIC");
choose("effectType", "MD");
chk("  and it comes back", shown() === table && JSON.stringify(await session()) === JSON.stringify(saved), shown());
await load(of("MN", [{ study: "s", inputs: { m: "", sd: "", n: "40" }, summary: { "": Q } }]));
const mn = shown();
choose("effectType", "SMD1");
chk("MN to SMD1", at(1, "m").dataset.from === "quantiles" && !kept().length);
choose("effectType", "COR");
same("  to a type without means", kept(), [KEPT("a single group")]);
choose("effectType", "MN");
chk("  and back", shown() === mn, shown());

console.log("--- Rows ---");
await load(of("MD", S, withMod));
const undo = () => $("undoToastBtn").click();
row(1).querySelector(".remove-btn").click();
chk("a removed row", studies().length === 1 && (await session()).studies.length === 1);
undo();
chk("  comes back with its summary", shown() === table && JSON.stringify(await session()) === JSON.stringify(saved), shown());
row(1).querySelector(".clear-btn").click();
chk("Clear row takes the summary away", !$("inputTable").querySelector("[data-from]") && ![...row(1).querySelectorAll("input")].some(i => i.value || i.readOnly) && (await session()).studies.length === 1, shown());
undo();
chk("  and Undo brings it back", shown() === table, shown());
key(document.body, "C", { ctrlKey: true, shiftKey: true });
chk("so does a cleared table", !row(1).querySelector("[data-from]") && (undo(), shown() === table), shown());
removeTag("modTags", "dose");
undo();
chk("  and a removed moderator", shown() === table, shown());
key(cell(1, 0), "ArrowDown", { altKey: true });
chk("a moved row keeps it", shown() === table.split("\n").reverse().join("\n") && (await session()).studies[1].summary[1].med === "5", shown());
$("addStudy").click();
chk("a new row has none", !row(3).querySelector("[data-from]") && (await session()).studies.length === 2);
await load(of("MD", S, withMod));
const csv = (await download("export")).replace(/^\uFEFF/, "").trim().split(/\r?\n/);
same("a CSV file has no calculated values", csv, ["Study,m1,sd1,n1,m2,sd2,n2,Group,Cluster,dose", "s,,,30,,,28,x,c,3", "other,10,2,30,8.5,2.5,28,,,"]);
fill("MD");
chk("other data", studies().length === effectProfiles.MD.exampleData.length && !studies().some(s => s.converted) && !$("inputTable").querySelector("[data-from]"));
chk("no errors on the page", !pageErrors.length, pageErrors.join("; "));

finish("tests of means and SDs from a median, SE or CI in the table");
