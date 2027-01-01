// =============================================================================
// run-ui-convert.mjs — a median, SE or CI in place of a mean and SD: as part of a table row, the window that enters it,
// CSV files, and the results and both reports
//
//   node js/tests/harness/run-ui-convert.mjs [1|2|3|4|5]  (also part of run_tests.mjs, each part in its own process)
//
// Effects: js/tests/crosscheck_convert.json, `studies` (metafor's escalc() on the values of conv.fivenum() or of raw data),
// written by scripts/crosscheck_convert.R. What the window shows: `groups` (conv.fivenum()) and `raw` (t.test()) of the same file.
// Results: `pooled` (metafor's rma()). With only the width of the IQR: `width_studies`, `widths`, `width_pooled` and `width_example`.
// The calculation itself is tested in run-convert.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, cell, fill, addModerator, removeTag, upload, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { effectProfiles } from "../../core/profiles.js";
import { collectStudies } from "../../ui/ui-table.js";
import { fmt, fmtEst, fmtInterval, fmtSE } from "../../core/format.js";
import { runAnalysisHeadless } from "../analysis-headless.js";
import { HELP } from "../../ui/help.js";
import { detectCsvFormat } from "../../io/csv.js";

const JSON_REF = JSON.parse(readFileSync(new URL("../crosscheck_convert.json", import.meta.url), "utf8"));
const REF = JSON_REF.studies;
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

// ---- Shared by the parts ----
const typedStudy = (s, i) => ({ study: `S${i + 1}`, inputs: Object.fromEntries(effectProfiles[s.type].inputs.map(c => [c, String(s.inputs[c] ?? "")])), group: "", cluster: "", moderators: {},
  summary: Object.fromEntries(Object.entries(s.summary).map(([k, v]) => [keyOf(k), texts(v)])) });
const Q = { q1: "3", med: "5", q3: "7.2" }, FULL = { m2: "8", sd2: "2", n2: "28" };
const md = (summary, inputs = {}, more = {}) => ({ study: "s", inputs: { m1: "", sd1: "", n1: "30", ...FULL, ...inputs }, summary, ...more });
const OTHER = { study: "other", inputs: { m1: "10", sd1: "2", n1: "30", m2: "8.5", sd2: "2.5", n2: "28" } };
const S = [md({ 1: { ...Q, dist: "lognormal", anyway: true }, 2: { lo: "7", hi: "9.0", level: "90" } }, { m2: "", sd2: "" }, { group: "x", cluster: "c", moderators: { dose: "3" } }), OTHER];
const withMod = { moderators: [{ name: "dose", type: "continuous" }] };
const EVIL = "<img src=x onerror=boom()>";
const button = i => row(i).querySelector(".convert-btn");
const lines = group => [...$(`conv-${group}-result`).children].map(p => p.textContent);
const tableText = () => [...$("inputTable").rows].slice(1).map(r => [...r.querySelectorAll("input")].map(state).join(" ")).join("\n");
const sorted = o => JSON.stringify(o, (_, v) => v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort()) : v);   // in any order
const WIDTHS = JSON_REF.width_studies, SAID = "the median, taken as the mean", SYMMETRY = "Median taken as the mean, assuming symmetric data";
const NO_TEST = "Only the width of the IQR is known, so it could not be tested whether the data are skewed. If they are, the estimate can be far off";
const ONLY_SYMMETRIC = `${NO_TEST}: the median is taken as the mean, which is right only for symmetric data`;

const PART = process.argv[2];               // "1": the table and the window, "2": CSV files, "3": results and reports against rma(), "4" and "5": what they say, none: all
if (!PART || PART === "1") {
console.log("--- Which effect types ---");
const withGroups = Object.entries(effectProfiles).filter(([, p]) => p.groups);
same("the 12 types that need means and SDs", withGroups.map(([t]) => t).sort(), ["CVR", "MD", "MD_paired", "MN", "MNLN", "ROM", "SMCC", "SMD", "SMD1", "SMDH", "SMD_paired", "VR"]);
chk("each input that is a mean, SD or n belongs to a group, and the others do not", withGroups.every(([, p]) =>
  p.inputs.filter(c => /^(m|sd|n)(\d|_|$)/.test(c)).sort().join() === [...new Set(p.groups.flatMap(g => [g.mean, g.sd, g.n]).filter(Boolean))].sort().join()));

// What a group says is not used must not change the effect, and all else must: then only that value may be left out of the note on estimates
const NUMBERS = { m1: 10, sd1: 2, n1: 30, m2: 8, sd2: 2.5, n2: 28, m_pre: 10, sd_pre: 2, m_post: 8, sd_post: 2.5, n: 30, r: 0.6, m: 10, sd: 2, ref: 8 };
for (const [t, p] of withGroups) {
  const base = p.compute(NUMBERS), wrong = [];
  for (const g of p.groups) for (const what of ["mean", "sd", "n"]) {
    if (!g[what]) continue;
    const got = p.compute({ ...NUMBERS, [g[what]]: NUMBERS[g[what]] * 1.5 }), changes = got.yi !== base.yi || got.vi !== base.vi;
    if (!isFinite(got.yi + got.vi) || changes === (g.notUsed === what)) wrong.push(`${g[what]} ${changes ? "changes" : "does not change"} the effect`);
  }
  chk(`${t}: each mean, SD and n changes the effect, but for what is said not to be used`, isFinite(base.yi + base.vi) && !wrong.length, wrong);
}
same("  that is the post-test SD of SMD_paired", withGroups.flatMap(([t, p]) => p.groups.filter(g => g.notUsed).map(g => `${t} ${g.key} ${g.notUsed}`)), ["SMD_paired post sd"]);

console.log("--- Effects against escalc() ---");
// As they would be in a session: nothing in the cells that were not typed
for (const [list, more] of [[REF, ""], [WIDTHS, " with a width of the IQR"]]) for (const [t, profile] of withGroups) {
  const refs = list.filter(s => s.type === t);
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
      if ("iqr" in numbers) {
        // The mean is the median itself without minimum and maximum, and then there is no test
        const range = "min" in numbers, wantMean = !g.mean ? null : g.mean in want.inputs ? "reported" : range ? "quantiles" : "median";
        const wantSD = g.sd in want.inputs ? "reported" : "se" in numbers ? "se" : "quantiles";
        if (c.meanFrom !== wantMean || c.sdFrom !== wantSD || !!c.skew !== range || c.skew && c.skew.significant !== !!anyway) bad.push(`S${i + 1}: ${JSON.stringify(c)}`);
      } else if (![c.meanFrom, c.sdFrom].includes(from) || (from === "quantiles") !== !!c.skew || c.skew && c.skew.significant !== !!anyway) bad.push(`S${i + 1}: ${JSON.stringify(c)}`);
      if (!g.mean && c.meanFrom !== null) bad.push(`S${i + 1}: a mean for ${t}`);
    }
  });
  chk(`${t}: ${refs.length} studies${more}`, refs.length > 0 && !bad.length, bad.slice(0, 5).join("\n       "));
  chk("  they are on the results page", !$("exportReportHTML").disabled && refs.every((_, i) => screenText("studyTable").includes(`S${i + 1}`)));
}

console.log("--- What the cells show ---");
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
// A post-test SD that SMD paired asks for and does not use: a significant test does not leave the study out, unless the mean comes from the same quantiles
const prePost = (summary, inputs = {}) => ({ study: "s", summary, inputs: { m_pre: "10", sd_pre: "2", m_post: "8", sd_post: "", n: "100", r: "0.5", ...inputs } });
const SKEW_LEFT = group => [new RegExp(`^s: ${group}: The data are significantly skewed, so nothing is estimated\\.`)];
const leftAs = (label, want) => chk(label, left().length === want.length && want.every((w, i) => w.test(left()[i])), left().join(" "));
await load(of("SMD_paired", [prePost({ post: SKEWED })]));
chk("SMD_paired, skewed post-test quartiles beside a typed mean: the study stays", !left().length && messages().every(m => !/skew|far off/i.test(m)) && at(1, "sd_post").dataset.from === "quantiles"
  && at(1, "m_post").value === "8" && studies()[0]?.converted[0].skew.significant, `${messages().join(" ")} ${state(at(1, "sd_post"))}`);
const estimatedSD = studies()[0];
// q1 = q3: no test is possible. A warning if the estimate counts, none if it does not
const flat = { min: "1", q1: "5", med: "5", q3: "5", max: "9" }, noTestText = () => messages().filter(m => /could not be tested/.test(m)).length;
await load(of("SMD_paired", [prePost({ post: flat })]));
chk("  q1 = q3: no warning about an SD that changes no result", !left().length && !noTestText() && studies().length === 1, messages().join(" "));
await load(of("SMD_paired", [prePost({ post: flat }, { m_post: "" })]));
chk("    but one if the mean comes from the same values", !left().length && noTestText() === 1, messages().join(" "));
await load(of("SMCC", [prePost({ post: flat })]));
chk("    and with a type that uses the SD", !left().length && noTestText() === 1, messages().join(" "));
await load(of("SMD_paired", [prePost({ post: SKEWED })]));
await load(of("SMD_paired", [prePost({}, { sd_post: "99" })]));
chk("  with the yi and vi of any typed post-test SD", !!estimatedSD && estimatedSD.yi === studies()[0].yi && estimatedSD.vi === studies()[0].vi && estimatedSD.sd_post !== 99, `${estimatedSD?.yi} ${studies()[0].yi}`);
await load(of("SMD_paired", [prePost({ post: SKEWED }, { m_post: "" })]));
leftAs("  without a typed mean it is left out", SKEW_LEFT("post-test"));
await load(of("SMD_paired", [prePost({ pre: SKEWED }, { sd_pre: "", sd_post: "2" })]));
leftAs("  and for skewed pre-test quartiles, whose SD is used", SKEW_LEFT("pre-test"));
for (const type of ["SMCC", "MD_paired"]) {
  await load(of(type, [prePost({ post: SKEWED })]));
  leftAs(`  ${type}, which uses the post-test SD: left out`, SKEW_LEFT("post-test"));
}

console.log("--- SMD paired without a post-test SD ---");
// R: escalc("SMCR", m1i = 8, m2i = 10, sd1i = 2, ni = 100, ri = 0.5), and ni = 4
const BY_PRE = { yi: -0.9924018511144463, vi: 0.0149243071704769 }, BY_PRE_4 = { yi: -0.723601254558268, vi: 0.315449846949787 };
const isR = (s, want) => !!s && close(s.yi, want.yi) && close(s.vi, want.vi);
for (const sd_post of ["", "NA", "2", "99"]) {
  await load(of("SMD_paired", [prePost({}, { sd_post })]));
  chk(`sd_post “${sd_post}”: the effect of escalc()`, !left().length && isR(studies()[0], BY_PRE) && !at(1, "sd_post").classList.contains("input-error") && !row(1).classList.contains("row-error"),
    `${left().join(" ")} ${studies()[0]?.yi} ${studies()[0]?.vi}`);
}
for (const [sd_post, reason] of [["0", "sd_post must be > 0"], ["-2", "sd_post must be > 0"], ["abc", "sd_post: “abc” is not a number"], ["1,5", "sd_post: “1,5” is not a number (use a decimal point)"]]) {
  await load(of("SMD_paired", [prePost({}, { sd_post })]));
  same(`sd_post “${sd_post}” is refused`, left(), [`s: ${reason}.${LEFT}`]);
}
for (const type of ["SMCC", "MD_paired"]) {
  await load(of(type, [prePost({})]));
  same(`  ${type} needs it`, left(), [`s: sd_post is missing.${LEFT}`]);
}
// Values that give no post-test SD
for (const [what, post, n, want] of [["only a median", { med: "8" }, "100", BY_PRE], ["n below 5", SKEWED, "4", BY_PRE_4], ["no spread", { q1: "5", med: "5", q3: "5" }, "100", BY_PRE]]) {
  await load(of("SMD_paired", [prePost({ post }, { n })]));
  chk(`${what} for the post-test: the study stays, and the cell is empty`, !left().length && isR(studies()[0], want) && state(at(1, "sd_post")) === "|false|" && !("converted" in studies()[0]),
    `${left().join(" ")} ${state(at(1, "sd_post"))} ${studies()[0]?.yi}`);
  await load(of("SMCC", [prePost({ post }, { n })]));
  chk("  SMCC leaves it out", left().length === 1 && left()[0].startsWith("s: post-test: ") && !studies().length, left().join(" "));
  await load(of("SMD_paired", [prePost({ post }, { n, m_post: "" })]));
  chk("  so does SMD_paired without a post-test mean", left().length === 1 && !studies().length, left().join(" "));
}
// In a run and both reports, with a second study so that there is something to pool
await load(of("SMD_paired", [prePost({}), { ...prePost({ post: { med: "8" } }, { n: "100" }), study: "t" }]));
await run();
const bare = [screenText("results"), htmlText(await report()), await wordText()];
chk("a run without post-test SDs: nothing is “NaN” or “undefined”", bare.every(t => t.includes(fmt(BY_PRE.yi)) && !/NaN|undefined/.test(t)));
// Another effect type and back
choose("effectType", "MD_paired"); await settle();
chk("as MD_paired the cell is empty and asked for", at(1, "sd_post").value === "" && left()[0] === `s: sd_post is missing.${LEFT}`, left().join(" "));
choose("effectType", "SMD_paired"); await settle();
chk("  and back as SMD_paired the study is in again", !left().length && at(1, "sd_post").value === "" && isR(studies()[0], BY_PRE), left().join(" "));
const blankPost = await session();
same("a session keeps the empty cell", blankPost.studies.map(s => s.inputs.sd_post), ["", ""]);
await load(blankPost);
chk("  and gives the same effects from it", !left().length && at(1, "sd_post").value === "" && studies().every(s => isR(s, BY_PRE)), left().join(" "));

await load(of("VR", [{ study: "s", inputs: { sd1: "", n1: "30", sd2: "2", n2: "28" }, summary: { 1: { se: "0.3" } } }]));
chk("without a mean, where the type has none", !left().length && at(1, "sd1").dataset.from === "se" && studies()[0].converted[0].meanFrom === null, left().join(" "));
await one({ 1: { lo: "4", hi: "6" } }, { m1: "5.8" });
same("a warning, and the study stays", [left().length, messages().filter(m => m.includes("CI"))], [0, ["s: group 1: The mean is not near the middle of its CI. Check for a typing error, or a CI from another scale, such as logarithms"]]);
await one({ 1: { ...SKEWED, anyway: true } }, { n1: "100" });
chk("estimated anyway", !left().length && studies()[0].converted[0].skew.significant && at(1, "m1").dataset.from === "quantiles");
await one({ 1: { se: "0.3" } }, { m1: "5", sd1: "2" });
chk("a summary beside a typed mean and SD: nothing is converted", !left().length && !("converted" in studies()[0]) && !("converted" in studies()[1]) && at(1, "sd1").value === "2");

console.log("--- Sessions and saved work ---");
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
same("a CSV file has the summaries, and no calculated values", csv, ["Study,m1,sd1,n1,m2,sd2,n2,Group,Cluster,q1_1,med_1,q3_1,dist_1,cilo_2,cihi_2,cilevel_2,dose",
  "s,,,30,,,28,x,c,3,5,7.2,lognormal anyway,7,9.0,90,3", "other,10,2,30,8.5,2.5,28,,,,,,,,,,"]);
fill("MD");
chk("other data", studies().length === effectProfiles.MD.exampleData.length && !studies().some(s => s.converted) && !$("inputTable").querySelector("[data-from]"));
console.log("--- The window: what opens it ---");
const win = () => !$("convertWindow").hidden;
const enter = values => { for (const [id, value] of Object.entries(values)) {
  const el = $(`conv-${id}`);
  if (el.type === "checkbox") el.checked = value; else el.value = value;
  el.dispatchEvent(new window.Event("input", { bubbles: true }));
} };
const field = id => $(`conv-${id}`).value;
const press = (el, k, more) => { const e = new window.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...more }); el.dispatchEvent(e); return e; };
const toast = () => $("undoToast").hidden ? "" : $("undoToastLabel").textContent;
const inert = () => [...document.body.children].filter(el => el.hasAttribute("inert")).map(el => el.id || el.localName);
const focused = () => document.activeElement;

const EVERY = Object.keys(effectProfiles), withButton = [];
for (const t of EVERY) {
  fill(t);
  const found = $("inputTable").querySelectorAll(".convert-btn").length;
  if (found === effectProfiles[t].exampleData.length) withButton.push(t); else if (found) withButton.push(`${t}: ${found}`);
}
same("a button in each row of the types that need means and SDs, and of no other", withButton.sort(), withGroups.map(([t]) => t).sort());
await load(of("MD", S, withMod));
same("its name", [button(1).getAttribute("aria-label"), button(2).getAttribute("aria-label")], ["Median, SE or CI, s", "Median, SE or CI, other"]);
$("advancedSettings").hidden = true;
press(button(2), "Enter");                                 // the last thing done was a key press
button(2).focus();
button(2).click();                                         // which a browser does for Enter on a button
chk("by keyboard: to the first field", win() && focused() === $("conv-1-n"), focused()?.id);
const box = $("convertBox");
same("a dialog with a name", [box.getAttribute("role"), box.getAttribute("aria-modal"), box.getAttribute("aria-labelledby"), $("convertTitle").textContent], ["dialog", "true", "convertTitle", "Median, SE or CI: other"]);
chk("the page behind it cannot be used, its help and announcements can", ["appHeader", "appLayout", "undoToast"].every(id => $(id).hasAttribute("inert")) && ![$("announcer"), $("helpPopover"), $("convertWindow")].some(el => el.hasAttribute("inert")), inert().join());
chk("a row without a summary has nothing to remove", $("convertRemove").disabled);
same("its cells", ["1-n", "1-mean", "1-sd", "2-n", "2-mean", "2-sd"].map(field), ["30", "10", "2", "28", "8.5", "2.5"]);
same("  and nothing to calculate", [lines("1"), lines("2")], [["Nothing to calculate: the mean and SD are reported."], ["Nothing to calculate: the mean and SD are reported."]]);
const named = group => [...$(`conv-${group}-result`).parentElement.querySelectorAll("input, select")].map(el => el.getAttribute("aria-label"));
same("the fields are named with their group", named("2"), ["n", "Mean", "SD", "SE", "Lower limit of the CI", "Upper limit of the CI", "Level of the CI", "Minimum", "q1", "Median", "q3", "Width of the IQR", "Maximum", "Assume", "Estimate also if the test is significant"].map(n => `${n}, group 2`));
press(focused(), "Escape");
chk("Escape closes it, and the focus is back on the button", !win() && focused() === button(2) && !inert().length, `${focused()?.outerHTML.slice(0, 60)} ${inert()}`);
$("appLayout").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
button(1).click();
chk("by pointer: to the window itself", win() && focused() === box, focused()?.id);
chk("a row with a summary can have it removed", !$("convertRemove").disabled);
same("the summary is in the fields, and the calculated cells are empty there", ["1-n", "1-mean", "1-sd", "1-q1", "1-med", "1-q3", "1-dist", "1-level", "2-lo", "2-hi", "2-level", "2-dist"].map(field).concat($("conv-1-anyway").checked), ["30", "", "", "3", "5", "7.2", "lognormal", "95", "7", "9.0", "90", "normal", true]);
$("convertCancel").click();
chk("Cancel closes it", !win() && focused() === button(1));
at(1, "m1").click();
chk("a click on a calculated cell opens it", win() && $("convertTitle").textContent === "Median, SE or CI: s");
$("convertCancel").click();
chk("  and the focus comes back to the cell", focused() === at(1, "m1"));
at(2, "m1").click();
chk("a click on a typed cell does not", !win());
chk("a calculated cell says how to change it", /Enter/.test(at(1, "m1").title) && !at(2, "m1").title);
press(at(1, "sd1"), "Enter", { ctrlKey: true });
chk("Ctrl+Enter on it runs, and does not open it", !win());
await until("run", () => !$("run").disabled);
const enterKey = press(at(1, "sd1"), "Enter");
chk("Enter on a calculated cell opens it", win() && enterKey.defaultPrevented);
$("convertCancel").click();

console.log("--- The window: fields by type ---");
await load(of("VR", [{ study: "s", inputs: { sd1: "", n1: "30", sd2: "2", n2: "28" } }]));
button(1).click();
chk("VR has no mean", !$("conv-1-mean") && !$("conv-2-mean") && !!$("conv-1-sd"));
same("  and asks only for the SD", [lines("1"), lines("2")], [["Enter the SD, or what it can be calculated from."], ["Nothing to calculate: the SD is reported."]]);
$("convertCancel").click();
await load(of("SMCC", [{ study: "s", inputs: { m_pre: "1", sd_pre: "2", m_post: "8", sd_post: "2", n: "20", r: "0.5" } }]));
button(1).click();
chk("a paired design has one n", !!$("conv-n") && !$("conv-pre-n") && !$("conv-post-n") && $("conv-n").parentElement.textContent === "n, for pre-test and post-test" && field("n") === "20" && $("convertGroups").querySelectorAll("legend").length === 2);
same("  and the names of its groups", [...$("convertGroups").querySelectorAll("legend")].map(l => l.textContent), ["Pre-test", "Post-test"]);
enter({ "pre-se": "1", "pre-sd": "", n: "25" });
same("  which both use", lines("pre"), ["Mean 1, reported.", "SD 5.000, calculated from the SE."]);
press($("conv-pre-se"), "Enter");
chk("Enter in a field applies", !win() && at(1, "n").value === "25" && at(1, "sd_pre").value === "5.000" && at(1, "sd_pre").readOnly, `${at(1, "n").value} ${state(at(1, "sd_pre"))}`);
await load(of("MN", [{ study: "s", inputs: { m: "4", sd: "1", n: "20" } }]));
button(1).click();
chk("one group: no legend", !$("convertGroups").querySelector("legend") && $("conv-one-se").getAttribute("aria-label") === "SE" && $("convertBox").classList.contains("convert-single"));
$("convertCancel").click();

console.log("--- The window: a significant test and an SD that is not used ---");
for (const [type, unused] of [["SMD_paired", true], ["SMCC", false], ["MD_paired", false]]) {
  await load(of(type, [{ study: "s", inputs: { m_pre: "10", sd_pre: "2", m_post: "8", sd_post: "", n: "100", r: "0.5" } }]));
  button(1).click();
  enter({ "post-q1": "2", "post-med": "4", "post-q3": "9" });
  if (!unused) {
    chk(`${type}: no result`, lines("post")[0].startsWith("No result: The data are significantly skewed"), lines("post").join(" | "));
    enter({ "post-anyway": true });
    chk("  estimated anyway: the result can be far off", lines("post").at(-1).endsWith("Significant: the data are skewed. Estimated anyway, so the result can be far off."), lines("post").join(" | "));
  } else {
    for (const anyway of [false, true]) {
      enter({ "post-anyway": anyway });
      const got = lines("post");
      chk(`${type}${anyway ? ", ticked to estimate anyway" : ""}: the SD changes no result, and nothing is far off`, got.length === 3 && got[0] === "Mean 8, reported." && /^SD [\d.]+, estimated from/.test(got[1])
        && got[2].endsWith("Significant: the data are skewed. This SD changes no result."), got.join(" | "));
    }
    enter({ "post-mean": "", "post-anyway": false });
    chk("  no result without a mean", lines("post")[0].startsWith("No result: The data are significantly skewed"), lines("post").join(" | "));
    enter({ "post-anyway": true });
    chk("  with the mean from the same quartiles, estimated anyway: the result can be far off", lines("post").at(-1).endsWith("Estimated anyway, so the result can be far off."), lines("post").join(" | "));
    enter({ "post-mean": "8", "post-anyway": false, "post-q1": "", "post-med": "", "post-q3": "", "pre-sd": "", "pre-q1": "2", "pre-med": "4", "pre-q3": "9", "pre-anyway": true });
    chk("  and for the pre-test SD, which is used", lines("pre").at(-1).endsWith("Estimated anyway, so the result can be far off."), lines("pre").join(" | "));
  }
  $("convertCancel").click();
}

console.log("--- The window: an SD that is not used and not there ---");
const NOTHING = "No SD: these values give none. This effect type does not use it.";
await load(of("SMD_paired", [{ study: "s", inputs: { m_pre: "10", sd_pre: "2", m_post: "8", sd_post: "", n: "100", r: "0.5" } }]));
button(1).click();
same("an empty post-test SD is not asked for", lines("post"), ["Nothing to calculate: the mean is reported."]);
enter({ "post-mean": "" });
same("  only the mean", lines("post"), ["Enter the mean, or what it can be calculated from."]);
enter({ "post-mean": "8", "post-med": "8" });
same("  a median gives no SD, which is no problem", lines("post"), ["Mean 8, reported.", NOTHING]);
chk("    and is not shown as one", !$("conv-post-result").querySelector(".convert-problem"));
$("convertCancel").click();
await load(of("SMCC", [{ study: "s", inputs: { m_pre: "10", sd_pre: "2", m_post: "8", sd_post: "", n: "100", r: "0.5" } }]));
button(1).click();
same("SMCC asks for both", lines("post"), ["Enter the mean and SD, or what they can be calculated from."]);
$("convertCancel").click();

console.log("--- The window: what it shows, against conv.fivenum() and t.test() ---");
await load(of("MD", [{ study: "s", inputs: { m1: "", sd1: "", n1: "", m2: "", sd2: "", n2: "" } }]));
button(1).click();
const EMPTY = { "1-mean": "", "1-sd": "", "1-n": "", "1-se": "", "1-lo": "", "1-hi": "", "1-level": "95", "1-min": "", "1-q1": "", "1-med": "", "1-q3": "", "1-max": "", "1-dist": "normal", "1-anyway": false };
const FROM = "estimated from the median, quartiles or range";
const skewLine = ({ t, crit, significant }, log, estimated) => `Skewness test${log ? " of the logarithms" : ""}: value ${fmt(t)}, critical value ${fmt(crit)}. ` + (significant
  ? `Significant: the ${log ? "logarithms of the data" : "data"} are skewed.${estimated ? " Estimated anyway, so the result can be far off." : ""}`
  : `Not significant. This does not show that the data are ${log ? "log-normal" : "normal"}.`);
const estimates = (r, skew, log) => [`Mean ${fmtEst(r.mean, r.sd)}, ${FROM}.`, `SD ${fmtSE(r.sd)}, ${FROM}.`, skewLine(skew, log, true)];
const wanted = new Map();                                  // one group of each kind: the quantiles given, the distribution, significant or not
for (const g of JSON_REF.groups.filter(g => g.kind === "random")) for (const dist of ["normal", "lognormal"]) {
  if (!g[dist]?.skew) continue;
  const kind = `${["min", "q1"].filter(k => k in g.values).join("+")} ${dist}${g[dist].skew.significant ? " significant" : ""}`;
  if (!wanted.has(kind)) wanted.set(kind, [g, dist]);
}
chk("the references have all twelve kinds", wanted.size === 12, [...wanted.keys()].join("; "));
for (const [kind, [g, dist]] of wanted) {
  const r = g[dist], log = dist === "lognormal";
  enter({ ...EMPTY, "1-dist": dist, ...Object.fromEntries(Object.entries(g.values).map(([k, v]) => [`1-${k}`, String(v)])) });
  if (!r.skew.significant) same(kind, lines("1"), estimates(r.tested, r.skew, log));
  else {
    const got = lines("1");
    chk(`${kind}: no result, and the test`, got.length === 2 && got[0].startsWith(`No result: The ${log ? "logarithms of the data" : "data"} are significantly skewed, so nothing is estimated.`) && got[1] === skewLine(r.skew, log, false), got.join(" | "));
    enter({ "1-anyway": true });
    same("  estimated anyway", lines("1"), estimates(r.anyway, r.skew, log));
  }
}
const RAW = JSON_REF.raw.find(r => r.n > 10);
enter({ ...EMPTY, "1-n": String(RAW.n), "1-se": String(RAW.se) });
same("an SE, without a mean", lines("1"), ["No mean: enter it, the limits of a CI, or the median with the quartiles, the width of the IQR, or the minimum and maximum.", `SD ${fmtSE(RAW.sd)}, calculated from the SE.`]);
RAW.level.forEach((level, i) => {
  enter({ ...EMPTY, "1-n": String(RAW.n), "1-lo": String(RAW.lo[i]), "1-hi": String(RAW.hi[i]), "1-level": String(level) });
  same(`a CI of ${level}%`, lines("1"), [`Mean ${fmtEst(RAW.mean, RAW.sd)}, calculated from the CI.`, `SD ${fmtSE(RAW.sd)}, calculated from the CI.`]);
});

console.log("--- The window: problems and warnings ---");
const shows = (label, values, want) => { enter({ ...EMPTY, ...values }); same(label, lines("1"), want); };
const marked = () => [...box.querySelectorAll("[aria-invalid]")].map(el => el.id.replace("conv-", ""));
shows("nothing", {}, ["Enter the mean and SD, or what they can be calculated from."]);
shows("a text that is no number", { "1-n": "20", "1-q1": "3", "1-med": "abc", "1-q3": "5" }, ["No result: median: “abc” is not a number."]);
same("  the field is marked", marked(), ["1-med"]);
shows("  also a mean, with nothing else", { "1-mean": "x", "1-n": "20" }, ["No result: m1: “x” is not a number."]);
same("  and marked", marked(), ["1-mean"]);
shows("n missing", { "1-se": "1" }, ["No result: n1 is missing."]);
same("  no field is marked", marked(), []);
shows("half a range", { "1-n": "20", "1-min": "1" }, ["No result: Enter both the minimum and the maximum, or neither."]);
shows("the median alone", { "1-n": "20", "1-med": "4" }, ["No result: The median alone is not enough: enter also q1 and q3 (or only the width of the IQR), or the minimum and maximum, or both."]);
const NOMED = JSON_REF.groups.find(g => g.name === "quartiles, mean, no median");
shows("quartiles without a median: an SD, and no test", Object.fromEntries(Object.entries(NOMED.values).map(([k, v]) => [`1-${k}`, String(v)])),
  [`Mean ${NOMED.values.mean}, reported.`, `SD ${fmtSE(NOMED.normal.tested.sd)}, ${FROM}.`, "Not tested for skewness: the test needs the median."]);
enter({ ...EMPTY, "1-n": "20", "1-q1": "4", "1-med": "4", "1-q3": "5" });
chk("no test with q1 = q3 is not said, but q1 = median is tested", lines("1").some(l => l.startsWith("Skewness test: value 1.000")), lines("1").join(" | "));
enter({ ...EMPTY, "1-n": "20", "1-min": "1", "1-q1": "4", "1-med": "4", "1-q3": "4", "1-max": "9" });
chk("q1 = q3: the warning says that there is no test, and only that", lines("1").at(-1).startsWith("Warning: q1 and q3 are equal, so it could not be tested") && !lines("1").some(l => /Not tested|Skewness test/.test(l)), lines("1").join(" | "));
shows("a mean that is not near the middle of its CI", { "1-n": "20", "1-mean": "5.8", "1-sd": "1", "1-lo": "4", "1-hi": "6" }, ["Mean 5.8, reported.", "SD 1, reported.", "Warning: The mean is not near the middle of its CI. Check for a typing error, or a CI from another scale, such as logarithms."]);
chk("a warning is told from a problem", $("conv-1-result").lastElementChild.className === "convert-warning");
enter({ ...EMPTY, "1-n": "100", "1-q1": "2", "1-med": "4", "1-q3": "9" });
chk("a problem is told from a result", $("conv-1-result").firstElementChild.className === "convert-problem" && !$("conv-1-result").lastElementChild.className);

$("announcer").textContent = "";
enter({ ...EMPTY, "1-n": "25", "1-mean": "3", "1-se": "1" });
await wait(300);
chk("not said at each key", !$("announcer").textContent.includes("Group 1"), $("announcer").textContent);
await wait(1100);
chk("said when it has stayed the same, with the group", $("announcer").textContent.endsWith("Group 1: Mean 3, reported. SD 5.000, calculated from the SE."), $("announcer").textContent);
$("convertCancel").click();

console.log("--- The window: Apply, Remove summary, Cancel ---");
await load(of("MD", [md({}, { m1: "5", sd1: "2" }), OTHER]));
await run();
const first = await session(), stale = () => !$("inputStaleBadge").hidden;
const offered = toast();                                   // of the session that was loaded
button(1).click();
enter({ "1-mean": "", "1-sd": "", "1-q1": "3", "1-med": "5", "1-q3": "7.2" });
chk("nothing is changed before Apply", at(1, "m1").value === "5" && !stale() && JSON.stringify(await session()) === JSON.stringify(first));
$("convertCancel").click();
chk("  nor by Cancel", at(1, "m1").value === "5" && !stale() && toast() === offered && JSON.stringify(await session()) === JSON.stringify(first));
button(1).click();
enter({ "1-mean": "", "1-sd": "", "1-q1": "3", "1-med": "5", "1-q3": "7.2" });
press($("conv-1-q1"), "Escape");
chk("  or Escape", !win() && !stale() && JSON.stringify(await session()) === JSON.stringify(first));
button(1).click();
chk("  and the window has forgotten it", field("1-q1") === "" && field("1-mean") === "5");
enter({ "1-mean": "", "1-sd": "", "1-q1": "3", "1-med": "5", "1-q3": "7.2" });
$("convertApply").click();
const applied = await session();
same("Apply: the summary and the emptied cells are saved", [applied.studies[0].summary, applied.studies[0].inputs.m1, applied.studies[0].inputs.sd1], [{ 1: Q }, "", ""]);
chk("  the cells show the result", !win() && ["m1", "sd1"].every(c => at(1, c).readOnly && at(1, c).dataset.from === "quantiles"), `${state(at(1, "m1"))} ${state(at(1, "sd1"))}`);
chk("  the results are out of date, and it can be undone", stale() && toast() === "Summary applied", toast());
$("undoToastBtn").click();
chk("  Undo", JSON.stringify(await session()) === JSON.stringify(first) && at(1, "m1").value === "5" && !at(1, "m1").readOnly);

await load(of("MD", S, withMod));
await run();
for (const [what, open] of [["Apply without a change", () => $("convertApply").click()], ["Enter without a change", () => press($("conv-2-hi"), "Enter")]]) {
  const offer = toast();
  button(1).click();
  open();
  chk(what, !win() && !stale() && toast() === offer && focused() === button(1) && JSON.stringify(await session()) === JSON.stringify(saved), `${stale()} ${toast()}`);
}
for (const [what, values] of [["only the distribution, without a value", { "1-dist": "lognormal", "1-anyway": true }], ["only the level, without a CI", { "2-level": "99" }]]) {
  const offer = toast();
  button(2).click();                                         // `other`, which has no summary
  enter(values);
  $("convertApply").click();
  chk(`changed, but nothing to keep: ${what}`, !win() && !stale() && toast() === offer && JSON.stringify(await session()) === JSON.stringify(saved), `${stale()} ${toast()}`);
}
const ODD = md({ 1: { ...Q, dist: "gamma", level: "80", lo: "1", hi: "9" }, 2: { se: "0.4", dist: "normal", level: "99" } }, { sd2: "" });
await load(of("MD", [ODD, OTHER]));
button(1).click();
same("a level and a distribution that the menus do not have are shown", [field("1-level"), field("1-dist")], ["80", "gamma"]);
$("convertApply").click();
same("  and stay", sorted((await session()).studies[0].summary), sorted(ODD.summary));
button(1).click();
enter({ "1-q1": "4" });
$("convertApply").click();
same("  also when another field of the group is changed, and the other group is not touched", sorted((await session()).studies[0].summary), sorted({ 1: { ...ODD.summary[1], q1: "4" }, 2: ODD.summary[2] }));

await load(of("MD", [md({ 1: Q, pre: { se: "1" }, "": { se: "2" } }, {}), OTHER]));
button(1).click();
$("convertRemove").click();
same("Remove summary takes away those of this effect type only", (await session()).studies[0].summary, { pre: { se: "1" }, "": { se: "2" } });
chk("  the cells are empty and can be typed in", !win() && ["m1", "sd1"].every(c => state(at(1, c)) === "|false|") && toast() === "Summary removed", `${state(at(1, "m1"))} ${toast()}`);
$("undoToastBtn").click();
same("  Undo", (await session()).studies[0].summary, { 1: Q, pre: { se: "1" }, "": { se: "2" } });

await load(of("MD", S, withMod));
const untyped = tableText();
button(1).click();
enter({ "1-med": "", "1-q1": "", "1-q3": "", "1-mean": "5", "1-sd": "1.5", "1-n": "31" });
$("convertApply").click();
const retyped = (await session()).studies[0];
chk("emptying a summary and typing the values", state(at(1, "m1")) === "5|false|" && state(at(1, "sd1")) === "1.5|false|" && at(1, "n1").value === "31" && !("1" in retyped.summary) && "2" in retyped.summary && toast() === "Summary applied", `${state(at(1, "m1"))} ${JSON.stringify(retyped.summary)}`);
$("undoToastBtn").click();
chk("  Undo brings back the cells of n, mean and SD too", tableText() === untyped && JSON.stringify(await session()) === JSON.stringify(saved), tableText());
button(2).click();
enter({ "1-n": "33" });
$("convertApply").click();
chk("only n changed: the cell, and no summary", at(2, "n1").value === "33" && toast() === "Row changed" && !("summary" in (await session()).studies[1]), toast());

console.log("--- The window: while it is open ---");
await load(of("MD", S, withMod));
const openTable = tableText();
await run();
$("toggleInput").click();
const offeredThen = toast();
button(1).click();
press(focused(), "C", { ctrlKey: true, shiftKey: true });
chk("Ctrl+Shift+C does not clear the table", tableText() === openTable && toast() === offeredThen && win(), toast());
$("announcer").textContent = "";
const ctrlEnter = press($("conv-1-q1"), "Enter", { ctrlKey: true });
chk("Ctrl+Enter neither runs nor applies", ctrlEnter.defaultPrevented && win() && !$("run").disabled && $("outputSection").style.display === "none", $("outputSection").style.display);
press(focused(), "ArrowUp", { altKey: true });
chk("Alt+↑ does not move a row", tableText() === openTable);
const stops = [...box.querySelectorAll("button, input, select")].filter(el => !el.disabled);
stops.at(-1).focus();
press(stops.at(-1), "Tab");
chk("Tab from the last goes to the first", focused() === stops[0], focused()?.outerHTML.slice(0, 80));
press(stops[0], "Tab", { shiftKey: true });
chk("  and Shift+Tab back", focused() === stops.at(-1));
const help = box.querySelector('[data-help="convert.assume"]');
help.click();
await until("the help", () => $("helpPopover").style.display === "block");
chk("the help of a field, without a link that would leave the window", $("helpPopoverTitle").textContent === "Assume normal or log-normal data" && /does not show that the data are normal/.test($("helpPopoverBody").textContent) && $("helpPopoverGuideLink").style.display === "none" && !$("helpPopover").hasAttribute("inert"));
press(focused(), "Escape");
chk("Escape closes the help first", $("helpPopover").style.display === "none" && win() && focused() === help);
press(focused(), "Escape");
chk("  and then the window", !win());
button(1).click();
choose("effectType", "OR");                                  // not by a user, who cannot reach it
await until("closed", () => !win());
chk("another effect type closes it", !inert().length);
choose("effectType", "MD");
button(1).click();
row(1).querySelector(".remove-btn").click();                 // nor this
await until("closed", () => !win());
chk("so does the removal of its row", !inert().length);
$("undoToastBtn").click();
await load(of("MD", [{ ...OTHER, study: EVIL }]));
button(1).click();
chk("a name is not markup", $("convertTitle").textContent === `Median, SE or CI: ${EVIL}` && !document.querySelector("img[src=x]"));
$("convertCancel").click();
await load(of("MD", [{ ...OTHER, study: "" }, { ...OTHER, study: "" }]));
button(2).click();
same("a row without a name", $("convertTitle").textContent, "Median, SE or CI: row 2");
$("convertCancel").click();

console.log("--- Only the width of the IQR: typed in the window ---");
for (const [t] of withGroups) {
  const refs = WIDTHS.filter(s => s.type === t);
  // Only what is typed in the cells; the rest through the window of each row
  await load(of(t, refs.map((s, i) => { const study = typedStudy(s, i); delete study.summary; return study; })));
  refs.forEach((s, i) => {
    button(i + 1).click();
    for (const [group, values] of Object.entries(s.summary)) enter(Object.fromEntries(Object.entries(values).map(([k, v]) => [`${group}-${k}`, typeof v === "boolean" ? v : String(v)])));
    $("convertApply").click();
  });
  const got = studies(), saved = await session();
  chk(`${t}: ${refs.length} studies, as escalc()`, refs.length > 0 && !left().length && got.length === refs.length && refs.every((r, i) => {
    const s = got[i], vi = r.vi0 === undefined ? r.vi : r.vi0 + (r.vi - r.vi0) * s.n / (s.n - 1);
    return close(s.yi, r.yi) && close(s.vi, vi);
  }), `${left().join(" ")} ${JSON.stringify(got[0])}`);
  same("  what is saved", saved.studies.map(s => sorted(s.summary ?? null)), refs.map(typedStudy).map(s => sorted(s.summary)));
  const results = JSON.stringify(got.map(s => [s.yi, s.vi, s.converted])), cells = tableText();
  await load(of("GENERIC", []));
  await load(saved);
  chk("  and from the saved session: the same", JSON.stringify(studies().map(s => [s.yi, s.vi, s.converted])) === results && tableText() === cells && JSON.stringify(await session()) === JSON.stringify(saved), tableText());
}

console.log("--- Only the width of the IQR: cells, names, messages ---");
await load(of("MD", [md({ 1: { med: "5", iqr: "4" }, 2: { se: "0.4", med: "8", iqr: "2" } }, { m2: "", sd2: "" }), OTHER]));
same("the name of each cell says where its value is from", ["m1", "sd1", "m2", "sd2"].map(c => at(1, c).getAttribute("aria-label")),
  [`m1, s, ${SAID}`, "sd1, s, estimated from the median, quartiles or range", `m2, s, ${SAID}`, "sd2, s, calculated from the SE"]);
chk("  the cells are calculated, and say so", ["m1", "sd1", "m2", "sd2"].every(c => at(1, c).readOnly) && at(1, "m1").dataset.from === "median" && at(1, "m1").value === "5.000" && at(1, "m2").dataset.from === "median", `${state(at(1, "m1"))} ${state(at(1, "m2"))}`);
same("  the warnings", messages().filter(m => /width/.test(m)), [`s: group 1: ${ONLY_SYMMETRIC}`, `s: group 2: ${ONLY_SYMMETRIC}`]);
for (const [what, study, want] of [
  ["q1, q3 and another width", md({ 1: { ...Q, iqr: "4" } }), "s: group 1: The width of the IQR is not q3 minus q1. Correct it, or leave it out."],
  ["q1 and a width", md({ 1: { q1: "3", med: "5", iqr: "4" } }), "s: group 1: Enter both q1 and q3, or only the width of the IQR."],
  ["a width that is no number", md({ 1: { med: "5", iqr: "3-7" } }), "s: group 1: width of the IQR: “3-7” is not a number."],
  ["a width below 0", md({ 1: { med: "5", iqr: "-1" } }), "s: group 1: The width of the IQR cannot be below 0."],
  ["a width of 0", md({ 1: { med: "5", iqr: "0" } }), "s: group 1: The width of the IQR is 0, so the SD would be 0."],
  ["log-normal data", md({ 1: { med: "5", iqr: "4", dist: "lognormal" } }), "s: group 1: Log-normal data need q1 and q3 themselves, not only the width of the IQR."],
]) {
  await load(of("MD", [study]));
  same(what, left(), [`${want} This row is left out.`]);
}

console.log("--- Only the width of the IQR: what the window shows, against conv.fivenum() ---");
await load(of("MD", [{ study: "s", inputs: { m1: "", sd1: "", n1: "", m2: "", sd2: "", n2: "" } }]));
button(1).click();
const WIDE = { ...EMPTY, "1-iqr": "" };
const asEntered = values => ({ ...WIDE, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [`1-${k}`, String(v)])) });
const found = test => JSON_REF.widths.find(g => g.kind === "random" && g.values.n > 20 && test(g));
const alone = found(g => !("min" in g.values)), ranged = found(g => "min" in g.values && !g.skew.significant), skewedOne = found(g => g.skew.significant);
chk("the references have the three kinds", !!(alone && ranged && skewedOne));
enter(asEntered(alone.values));
same("width and median", lines("1"), [`Mean ${fmtEst(alone.tested.mean, alone.tested.sd)}, ${SAID}.`, `SD ${fmtSE(alone.tested.sd)}, ${FROM}.`, `Warning: ${ONLY_SYMMETRIC}.`]);
chk("  which is the median itself", alone.tested.mean === alone.values.med || Math.abs(alone.tested.mean - alone.values.med) <= 1e-9 * Math.abs(alone.values.med), `${alone.tested.mean} ${alone.values.med}`);
enter(asEntered(ranged.values));
same("width, median, minimum and maximum", lines("1"), estimates(ranged.tested, ranged.skew, false));
enter(asEntered(skewedOne.values));
chk("  skewed: no result, and the test", lines("1").length === 2 && lines("1")[0].startsWith("No result: The data are significantly skewed") && lines("1")[1] === skewLine(skewedOne.skew, false, false), lines("1").join(" | "));
enter({ "1-anyway": true });
same("  estimated anyway", lines("1"), estimates(skewedOne.anyway, skewedOne.skew, false));
const typedSD = found(g => !("min" in g.values));
enter({ ...asEntered(typedSD.values), "1-sd": "2" });
same("a typed SD: the mean alone", lines("1"), [`Mean ${fmtEst(typedSD.values.med, 2)}, ${SAID}.`, "SD 2, reported.", `Warning: ${ONLY_SYMMETRIC}.`]);
enter({ ...asEntered(typedSD.values), "1-mean": "3" });
same("a typed mean: the SD alone, and no word of the median", lines("1"), ["Mean 3, reported.", `SD ${fmtSE(typedSD.tested.sd)}, ${FROM}.`, `Warning: ${NO_TEST}.`]);
enter({ ...asEntered(typedSD.values), "1-med": "" });
same("a width without a median: an SD, and no mean", lines("1"), ["No mean: enter it, the limits of a CI, or the median with the quartiles, the width of the IQR, or the minimum and maximum.", `SD ${fmtSE(typedSD.tested.sd)}, ${FROM}.`, `Warning: ${NO_TEST}.`]);
$("convertCancel").click();
}
if (!PART || PART === "2") {
console.log("--- CSV files: there and back ---");
const csvFile = async () => (await download("export")).replace(/^\uFEFF/, "");
const give = text => upload("csvFile", "data.csv", text);
const importCSV = async (text, type) => { await give(text); if (type) choose("previewEffectType", type); $("previewImport").click(); await settle(); };
const chips = () => [...$("previewMapping").children].map(c => c.textContent);
const marks = sign => chips().filter(c => c.startsWith(sign)).map(c => c.slice(2));
const headers = text => text.split(/\r?\n/)[0].split(",");
const results = () => JSON.stringify(studies().map(s => [s.label, s.yi, s.vi, s.group, s.cluster, s.mods, s.converted]));
const summaries = async () => (await session()).studies.map(s => sorted(s.summary ?? null));
const modNames = () => [...$("inputTable").rows[0].cells].map(c => c.dataset.mod).filter(Boolean);
const againstR = refs => { const got = studies(); return got.length === refs.length && refs.every((r, i) => close(got[i].yi, r.yi) && close(got[i].vi, r.vi)); };
const blank = () => load(of("GENERIC", []));
const note = () => [...$("previewProblems").children].map(d => d.textContent.slice(2));
const READ = "Read as what a study reports in place of a mean or SD (marked ±): ";

// One type of each kind of groups: two, two without means, pre-test and post-test, one
for (const t of ["MD", "VR", "SMCC", "MN"]) {
  const refs = REF.filter(s => s.type === t);
  const rows = refs.map(typedStudy).map((s, i) => ({ ...s, study: i ? s.study : 'A, "B"', group: i % 2 ? "x" : "y", cluster: `c${i}`, moderators: { dose: String(i) } }));
  await load(of(t, rows, withMod));
  const first = await csvFile(), had = results(), cells = tableText(), kept = await summaries();
  await blank();
  await give(first);
  choose("previewEffectType", t);
  const columns = headers(first).filter(h => /^(min|q1|med|q3|max|se|cilo|cihi|cilevel|dist)(_|$)/.test(h));
  chk(`${t}: the summary columns are recognised`, columns.length > 3 && sorted(marks("±")) === sorted(columns) && !marks("✗").length && marks("~").join() === "dose" && note()[0]?.startsWith(READ), chips().join(" "));
  $("previewImport").click();
  await settle();
  chk("  the same results, and as escalc()", results() === had && againstR(refs) && tableText() === cells, `${results().slice(0, 200)} ${had.slice(0, 200)}`);
  same("  the same summaries", await summaries(), kept);
  same("  and the same file again", await csvFile(), first);
}

console.log("--- CSV files: from R ---");
// write.csv() and write.csv2() of the MD studies of crosscheck_convert.json that have only n and summaries
const R_POINT = `"study","n1","n2","min_1","q1_1","med_1","q3_1","max_1","cilo_1","cihi_1","cilevel_1","dist_1","min_2","q1_2","med_2","q3_2","max_2","cilo_2","cihi_2","cilevel_2","dist_2"
"Study 1",46,80,NA,NA,NA,NA,NA,36.4586645116306,41.5543743928709,NA,NA,NA,14.1875240806773,20.5752714809671,41.1101498591346,NA,NA,NA,NA,"normal anyway"
"Study 2",37,33,24.3857940913182,33.8458051905137,40.7036708148185,45.2355992571111,54.547817793228,NA,NA,NA,NA,NA,NA,NA,NA,NA,36.4240219926351,41.146754108012,90,NA
"Study 3",53,83,NA,15.2924099875528,18.8727864934419,24.1604301197464,NA,NA,NA,NA,"lognormal",NA,NA,NA,NA,NA,37.6704549221777,42.5028273787847,99,NA
"Study 4",33,58,NA,11.1053745505517,17.7305911030612,36.4532073395027,NA,NA,NA,NA,"normal anyway",22.1070429290321,NA,43.3044114944203,NA,55.4282231884404,NA,NA,NA,NA
"Study 5",35,21,NA,NA,NA,NA,NA,36.3380917228263,43.5675110864036,99,NA,NA,NA,NA,NA,NA,39.5141378293422,48.1453420337598,NA,NA
"Study 6",37,78,NA,8.88337778612496,11.8002606780923,34.3310018887525,NA,NA,NA,NA,"lognormal anyway",21.0095530369576,35.439459298903,40.8016632736534,46.8887604615628,66.5417161527192,NA,NA,NA,NA`;
const R_COMMA = `"study";"n1";"n2";"min_1";"q1_1";"med_1";"q3_1";"max_1";"cilo_1";"cihi_1";"cilevel_1";"dist_1";"min_2";"q1_2";"med_2";"q3_2";"max_2";"cilo_2";"cihi_2";"cilevel_2";"dist_2"
"Study 1";46;80;NA;NA;NA;NA;NA;36,4586645116306;41,5543743928709;NA;NA;NA;14,1875240806773;20,5752714809671;41,1101498591346;NA;NA;NA;NA;"normal anyway"
"Study 2";37;33;24,3857940913182;33,8458051905137;40,7036708148185;45,2355992571111;54,547817793228;NA;NA;NA;NA;NA;NA;NA;NA;NA;36,4240219926351;41,146754108012;90;NA
"Study 3";53;83;NA;15,2924099875528;18,8727864934419;24,1604301197464;NA;NA;NA;NA;"lognormal";NA;NA;NA;NA;NA;37,6704549221777;42,5028273787847;99;NA
"Study 4";33;58;NA;11,1053745505517;17,7305911030612;36,4532073395027;NA;NA;NA;NA;"normal anyway";22,1070429290321;NA;43,3044114944203;NA;55,4282231884404;NA;NA;NA;NA
"Study 5";35;21;NA;NA;NA;NA;NA;36,3380917228263;43,5675110864036;99;NA;NA;NA;NA;NA;NA;39,5141378293422;48,1453420337598;NA;NA
"Study 6";37;78;NA;8,88337778612496;11,8002606780923;34,3310018887525;NA;NA;NA;NA;"lognormal anyway";21,0095530369576;35,439459298903;40,8016632736534;46,8887604615628;66,5417161527192;NA;NA;NA;NA`;
const ONLY = REF.filter(s => s.type === "MD" && Object.keys(s.inputs).every(k => k === "n1" || k === "n2"));
const columns = R_POINT.split("\n")[0].replace(/"/g, "").split(",").slice(3);
await blank();
await give(R_POINT);
same("only n and summaries: recognised", [$("previewEffectType").value, marks("✓"), marks("±").sort(), marks("✗"), marks("~")], ["MD", ["n1", "n2"], [...columns].sort(), [], []]);
chk("  and said", note().length === 1 && note()[0].startsWith(READ) && note()[0].includes("another name") && !$("previewImport").disabled, note().join(" "));
for (const [type, sign, names] of [["OR", "~", columns.length + 2], ["VR", "±", columns.length], ["MD", "±", columns.length]]) {
  choose("previewEffectType", type);
  chk(`  with ${type} chosen`, marks(sign).length === names && (sign === "~") === !note().some(m => m.startsWith(READ)), chips().join(" "));
}
choose("previewDelimSep", "|");
chk("  with another separator", !marks("±").length && !$("previewImport").disabled, chips().join(" "));
choose("previewDelimSep", ",");
same("  and back", marks("±").length, columns.length);
$("previewImport").click();
await settle();
chk("the effects of escalc()", ONLY.length === 6 && againstR(ONLY) && !left().length && $("csvWarning").style.display === "none", `${left().join(" ")} ${results().slice(0, 300)}`);
const fromPoint = results(), exported = await csvFile();
chk("  NA is not kept in a summary", !JSON.stringify((await session()).studies).includes('"NA"') && !exported.includes("NA"));
await blank();
await give(R_COMMA);
same("with decimal commas: recognised", [$("previewDelimSep").value, $("previewDecimalSep").value, $("previewEffectType").value, marks("✗")], [";", ",", "MD", []]);
choose("previewDecimalSep", ".");
choose("previewDecimalSep", ",");
$("previewImport").click();
await settle();
same("  the same results", results(), fromPoint);
chk("  no comma reaches a row", (await session()).studies.every(s => Object.values(s.summary).every(g => Object.values(g).every(v => !String(v).includes(",")))));
same("  and the same file", await csvFile(), exported);

console.log("--- CSV files: SMD paired without the post-test SD ---");
// The studies of Morris (2008), treatment group; R: escalc("SMCR", ...)
const MORRIS = [{ yi: 0.5055527858734400, vi: 0.0593895904826099 }, { yi: 1.0481248983481823, vi: 0.0253856580253739 }, { yi: 1.8054066673528193, vi: 0.2321940685845563 },
  { yi: 1.4180817286436165, vi: 0.1225477894556434 }, { yi: 0.0800836142528634, vi: 0.0802290494739929 }];
const NO_POST = "study,m_pre,sd_pre,m_post,n,r\nA,30.6,15,38.5,20,0.47\nB,23.5,3.1,26.8,50,0.64\nC,0.5,0.1,0.7,9,0.77\nD,53.4,14.5,75.9,10,0.89\nE,35.6,4.7,36,14,0.44";
for (const current of ["MD", "SMCC", "MD_paired"]) {
  await load(of(current, []));
  await give(NO_POST);
  same(`without the column sd_post, from ${current}: recognised as SMD_paired, nothing missing`, [$("previewEffectType").value, marks("✗")], ["SMD_paired", []]);
}
$("previewImport").click();
await settle();
chk("  the effects of escalc(), and no warning", !left().length && againstR(MORRIS) && $("csvWarning").style.display === "none", `${left().join(" ")} ${$("csvWarning").textContent}`);
const written = await csvFile();
chk("  the file written has the column, with empty cells", headers(written).includes("sd_post") && written.trim().split(/\r?\n/)[1].split(",")[4] === "", written);
await blank();
await importCSV(written, "SMD_paired");
chk("  and gives the same effects", againstR(MORRIS) && !left().length && at(1, "sd_post").value === "", left().join(" "));
same("  and the same file", await csvFile(), written);
await load(of("MD", []));
await give(NO_POST.replace(/,r\n/, "\n").replace(/,0\.\d\d(?=\n|$)/g, ""));
same("without r too: SMD_paired, and only r is missing", [$("previewEffectType").value, marks("✗")], ["SMD_paired", ["r"]]);
choose("previewEffectType", "SMCC");
same("  with SMCC chosen the post-test SD is missing", marks("✗"), ["sd_post", "r"]);
// Nor does the lack of sd_post keep a summary column from giving another SD: se_pre = sd_pre / √n
await load(of("MD", []));
await give(`study,m_pre,se_pre,m_post,n,r\nA,30.6,${15 / Math.sqrt(20)},38.5,20,0.47`);
same("sd_pre from se_pre, without sd_post: recognised", [$("previewEffectType").value, marks("✗"), marks("±")], ["SMD_paired", [], ["se_pre"]]);
$("previewImport").click();
await settle();
chk("  the effect of escalc()", againstR(MORRIS.slice(0, 1)), left().join(" "));
// A file with all the columns of a type is recognised as before
for (const [what, type, names] of [["SMCC", "SMCC", "m_pre,sd_pre,m_post,sd_post,n,r"], ["a paired type with sd_post", "MD_paired", "m_pre,sd_pre,m_post,sd_post,n"],
  ["a generic effect beside paired columns", "GENERIC", "yi,vi,m_pre,sd_pre,m_post,n"],
  ["correlations", "COR", "r,n"]]) {
  await load(of(type === "SMCC" ? "SMCC" : "MD", []));
  await give(`study,${names}\nA,${names.split(",").map(() => "1").join(",")}`);
  same(`  ${what}`, $("previewEffectType").value, type);
}
await load(of("SMD_paired", []));

console.log("--- CSV files: names that are moderators ---");
const complete = "study,m,sd,n,se,min,max,dist\nA,5,1,20,0.3,1,9,12\nB,6,2,30,0.4,2,11,30";
await blank();
await give(complete);
choose("previewEffectType", "MN");
const AS_MODERATORS = what => `Imported as moderators, because every row has its ${what}: `;
same("beside complete means and SDs", [marks("±"), marks("~"), note()], [[], ["se", "min", "max", "dist"], [`${AS_MODERATORS("mean and SD")}se, min, max.`]]);
$("previewImport").click();
await settle();
chk("  and after the import", modNames().join() === "se,min,max,dist" && studies().length === 2 && !studies().some(s => s.converted) && (await session()).studies.every(s => !s.summary) && studies()[1].mods.se === 0.4, `${modNames()} ${left().join(" ")}`);
same("  in the file they keep their names", headers(await csvFile()), ["Study", "m", "sd", "n", "Group", "Cluster", "se", "min", "max", "dist"]);
await give("study,m1,sd1,n1,m2,sd2,n2,se_1,med_2\nA,5,1,20,4,1,20,0.3,7");
choose("previewEffectType", "MD");
same("two groups", [marks("±"), marks("~"), note()], [[], ["se_1", "med_2"], [`${AS_MODERATORS("mean and SD")}se_1, med_2.`]]);
await give("study,m,sd,n,se\nA,5,1,20,0.3\nB,6,NA,30,0.4");
choose("previewEffectType", "MN");
same("one SD is missing: se is the SE", [marks("±"), marks("~")], [["se"], []]);
chk("  which is said", note().some(m => m === `${READ}se. A column among these that is a moderator needs another name in the file.`), note().join(" "));
$("previewImport").click();
await settle();
chk("  and calculated with", close(studies()[1].sd, 0.4 * Math.sqrt(30)) && studies()[0].sd === 1 && !modNames().length, results());
await give("study,m,sd,n,dist\nA,5,,20,12\nB,6,2,30,7");
choose("previewEffectType", "MN");
same("a dist of numbers alone is a distance", [marks("±"), marks("~"), note()], [[], ["dist"], []]);
await give("study,m,sd,n,cilevel\nA,5,1,20,95");
choose("previewEffectType", "MN");
same("  and a level alone says nothing", note(), []);
await give("study,sd1,n1,sd2,n2,se_1,cilevel_1,dist_2\nA,1,20,1,20,0.3,95,near");
choose("previewEffectType", "VR");
same("VR, which has no means", note(), [`${AS_MODERATORS("SD")}se_1, cilevel_1, dist_2.`]);

// A moderator of the table with such a name, and a study that needs its summary
const mods = [{ name: "se", type: "continuous" }, { name: "Max", type: "continuous" }];
const mnStudy = (study, inputs, se, summary) => ({ study, inputs: { m: "", sd: "", n: "40", ...inputs }, moderators: { se, Max: "3" }, ...(summary && { summary: { "": summary } }) });
await load(of("MN", [mnStudy("A", {}, "1", Q), mnStudy("B", { m: "4", sd: "1" }, "2")], { moderators: mods }));
const clash = await csvFile(), clashResults = studies().map(s => [s.yi, s.vi]);
same("moderators with these names get another one", headers(clash), ["Study", "m", "sd", "n", "Group", "Cluster", "q1", "med", "q3", "se (moderator)", "Max (moderator)"]);
await blank();
await importCSV(clash, "MN");
same("  and are moderators again", [modNames(), studies().map(s => [s.yi, s.vi]), studies().map(s => s.mods["se (moderator)"])], [["se (moderator)", "Max (moderator)"], clashResults, [1, 2]]);
same("  with the same file", await csvFile(), clash);
await load(of("MN", [mnStudy("A", { m: "5" }, "1", { se: "0.5" }), mnStudy("B", { m: "4", sd: "1" }, "2")], { moderators: mods.slice(0, 1) }));
const both = await csvFile(), bothResults = studies().map(s => [s.yi, s.vi]);
same("a column se for the SE, and a moderator se", headers(both), ["Study", "m", "sd", "n", "Group", "Cluster", "se", "se (moderator)"]);
await blank();
await give(both);
choose("previewEffectType", "MN");
same("  one is the SE, the other the moderator", [marks("±"), marks("~")], [["se"], ["se (moderator)"]]);
$("previewImport").click();
await settle();
same("  and both keep their values", [modNames(), studies().map(s => [s.yi, s.vi]), studies().map(s => s.mods["se (moderator)"]), (await session()).studies[0].summary], [["se (moderator)"], bothResults, [1, 2], { "": { se: "0.5" } }]);
same("  with the same file", await csvFile(), both);
await load(of("MD", [md({ 1: { se: "0.3" } }, { m1: "5", sd1: "2" }), OTHER], {}));
const beside = await csvFile();
await blank();
await importCSV(beside, "MD");
same("a summary that adds nothing comes back as a moderator", [modNames(), studies().map(s => s.converted ?? null), await csvFile()], [["se_1"], [null, null], beside]);

// Names that differ only in case, that are taken, or that an exported summary has: the moderators' values are the last ones
const trip = async (label, type, names, studyRows, wanted) => {
  await load(of(type, studyRows, { moderators: names.map(name => ({ name, type: "continuous" })) }));
  const file = await csvFile(), had = studies().map(s => [s.yi, s.vi, Object.values(s.mods)]), out = left().length;
  await blank();
  await importCSV(file, type);
  same(label, headers(file).slice(headers(file).indexOf("Cluster") + 1), wanted);
  same("  the same results and values", [studies().map(s => [s.yi, s.vi, Object.values(s.mods).slice(-names.length)]), left().length], [had, out]);
  same("  and the same file", await csvFile(), file);
};
const row2 = (study, inputs, values, summary) => ({ study, inputs, moderators: values, ...(summary && { summary }) });
const oneGroup = (m, sd) => ({ m, sd, n: "40" });
await trip("se and SE", "MN", ["se", "SE"], [row2("A", oneGroup("", ""), { se: "1", SE: "2" }, { "": Q }), row2("B", oneGroup("4", "1"), { se: "3", SE: "4" })],
  ["q1", "med", "q3", "se (moderator)", "SE (moderator 2)"]);
await trip("min and Min, without a summary", "MN", ["min", "Min"], [row2("A", oneGroup("5", "1"), { min: "1", Min: "2" }), row2("B", oneGroup("4", ""), { min: "3", Min: "4" })],
  ["min (moderator)", "Min (moderator 2)"]);
const mdRow = (study, m1, sd1, values, summary) => row2(study, { m1, sd1, n1: "30", m2: "8", sd2: "2", n2: "28" }, values, summary);
await trip("se_1 and Se_1", "MD", ["se_1", "Se_1"], [mdRow("A", "", "", { se_1: "1", Se_1: "2" }, { 1: Q }), mdRow("B", "5", "1", { se_1: "3", Se_1: "4" })],
  ["q1_1", "med_1", "q3_1", "se_1 (moderator)", "Se_1 (moderator 2)"]);
await trip("a moderator that has the new name already", "MN", ["se (moderator)", "se"], [row2("A", oneGroup("", ""), { "se (moderator)": "7", se: "1" }, { "": Q }), row2("B", oneGroup("4", "1"), { "se (moderator)": "8", se: "3" })],
  ["q1", "med", "q3", "se (moderator)", "se (moderator 2)"]);
await trip("an SE that adds nothing, and a moderator se", "MN", ["se"], [row2("A", oneGroup("5", "1"), { se: "11" }, { "": { se: "0.5" } }), row2("B", oneGroup("4", "1"), { se: "12" })],
  ["se", "se (moderator)"]);
await blank();
await give("study,m,sd,n,se,se\nA,5,,40,0.5,1");
choose("previewEffectType", "MN");
same("a file with two columns se: the first is the SE", [marks("±"), marks("~"), note().filter(m => m.startsWith("There is more than one column “se”")).length], [["se"], ["se"], 1]);

console.log("--- CSV files: the decimal separator where NA is frequent ---");
const table4 = rows => ["study;yi;vi;x", ...rows.map((x, i) => `S${i};0,${i + 1};0,1;${x}`)].join("\n");
const counts = (...x) => ["study;m;sd;n;x", ...x.map((v, i) => `S${i};${5 + i};1;20;${v}`)].join("\n");
const dots = "study;m;sd;n;x\nA;5.5;1.5;20;NA\nB;6.1;2.5;30;NA\nC;6.1;2.5;30;1,3";
for (const [what, text, decimal, confidence] of [
  ["a date beside decimal commas", table4(["NA", "NA", "NA", "03.2021"]), ",", "high"],
  ["a version", table4(["NA", "NA", "NA", "1.5"]), ",", "high"],
  ["decimal points elsewhere", dots, ".", "medium"],
  ["only one value among NA", counts("NA", "NA", "1,3"), ",", "medium"],
  ["two", counts("0,3", "NA", "NA", "0,5"), ",", "medium"],
  ["three", counts("0,3", "0,4", "NA", "0,5", "NA"), ",", "high"],
]) {
  const got = detectCsvFormat(text);
  same(what, [got.decimal, got.confidence], [decimal, confidence]);
}
await give(counts("NA", "NA", "1,3"));
chk("  a few values: the preview asks to check", $("previewLocaleWarn").style.display === "block", $("previewLocaleWarn").style.display);
await give(R_COMMA);
chk("  many, as from R: it does not", $("previewLocaleWarn").style.display === "none", $("previewLocaleWarn").style.display);
await give("study;m;sd;n\nA;5,5;1,5;250\nB;6,1;2,5;1,000");
chk("an n that may be a thousand: the preview asks to check", $("previewLocaleWarn").style.display === "block", $("previewLocaleWarn").style.display);
same("  the decimal comma is still the one chosen", [$("previewDelimSep").value, $("previewDecimalSep").value], [";", ","]);

console.log("--- CSV files: a file that could go to the Multivariate table ---");
await blank();
await give("study,outcome,yi,vi,n,med,q1,q3\nA,o,1,.1,40,5,3,7");
choose("previewEffectType", "MN");
const read = () => note().filter(m => m.startsWith(READ)).length;
same("into the Standard table: what is read is said", [read(), $("previewImport").textContent], [1, "Import to Standard Table"]);
$("modeMultivariate").click();
same("  not into the Multivariate table", [read(), $("previewImport").textContent], [0, "Import to MV Table"]);
$("modeStandard").click();
same("  and again", read(), 1);
await give("study,outcome,yi,vi,m,sd,n,se\nA,o,1,.1,5,1,40,0.2");
choose("previewEffectType", "MN");
same("what is imported as a moderator too", note(), [`${AS_MODERATORS("mean and SD")}se.`]);
$("previewCancel").click();

console.log("--- CSV files: distributions ---");
await blank();
await give(`Study,n1,n2,M2,SD2,m1,sd1,Q1_1,MED_1,q3_1,dist_1
A,30,28,8,2,,,3,5,7.2,Gamma
B,30,28,8,2,5,2,,,,gamma anyway
C,30,28,8,2,,,3,5,7.2,LogNormal  ANYWAY
D,30,28,8,2,,,3,5,7.2,NA
E,30,28,8,2,,,3,5,7.2,log-normal`);
choose("previewEffectType", "MD");
same("names in any case", marks("±"), ["Q1_1", "MED_1", "q3_1", "dist_1"]);
$("previewImport").click();
await settle();
const UNKNOWN = word => `group 1: “${word}” is not a distribution that can be assumed: choose normal or lognormal. This row is left out.`;
same("an unknown word is shown, and never read as normal", left(), [`A: ${UNKNOWN("Gamma")}`, `B: ${UNKNOWN("gamma")}`, `E: ${UNKNOWN("log-normal")}`]);
same("  a known one in any case", [studies().map(s => [s.label, s.converted[0].dist]), (await session()).studies.map(s => s.summary[1].dist ?? "", null), (await session()).studies[2].summary[1].anyway], [[["C", "lognormal"], ["D", "normal"]], ["Gamma", "gamma", "lognormal", "", "log-normal"], true]);
const words = await csvFile();
same("  and written", words.split(/\r\n/).slice(1).map(l => l.split(",").at(-1)), ["Gamma", "gamma anyway", "lognormal anyway", "", "log-normal"]);
await blank();
await importCSV(words, "MD");
same("  and read again", [left().length, await csvFile()], [3, words]);
button(2).click();
chk("the window shows it too, also without a value", lines("1")[0] === `No result: “gamma” is not a distribution that can be assumed: choose normal or lognormal.`, lines("1").join(" | "));
$("convertCancel").click();
await importCSV("study,m,sd,n,dist\nA,,,20,gamma", "MN");
chk("a column of words is one of distributions, also alone", left()[0]?.startsWith("A: “gamma” is not a distribution") && !modNames().length, `${left()} ${modNames()}`);

console.log("--- CSV files: what is not there ---");
await load(of("MD", [{ study: "", inputs: {}, summary: { 1: { med: "5", dist: "normal" }, 2: { se: "1", anyway: true }, pre: { se: "3" }, "": { se: "4" } } }, OTHER]));
const lone = await csvFile();
same("a row with only a summary is written; summaries of other effect types are not", lone.split(/\r\n/), ["Study,m1,sd1,n1,m2,sd2,n2,Group,Cluster,med_1,se_2,dist_2", ",,,,,,,,,5,1,normal anyway", "other,10,2,30,8.5,2.5,28,,,,,"]);
await blank();
await importCSV(lone, "MD");
same("  and read", [(await session()).studies[0].summary, await csvFile()], [{ 1: { med: "5" }, 2: { se: "1", anyway: true } }, lone]);
for (const [what, text, missing] of [["no column for mean, SD or n", "study,se_1,se_2\nA,0.2,0.3", "m1, n1, m2, n2"], ["no column for n", "study,q1_1,med_1,q3_1,q1_2,med_2,q3_2\nA,3,5,7,4,6,8", "n1, n2"]]) {
  await blank();
  await give(text);
  choose("previewEffectType", "MD");
  same(`${what}: said before the import`, marks("✗").join(", "), missing);
  $("previewImport").click();
  same("  and after it", $("csvWarning").textContent, `Warning: CSV is missing required columns: ${missing}`);
}
await load(of("MD", S, withMod));
const whole = sorted(await session());
await importCSV("study,m1,sd1,n1,m2,sd2,n2\nA,5,1,20,4,1,20");
chk("an import over a table with summaries", studies().length === 1 && !$("inputTable").querySelector("[data-from]"));
$("undoToastBtn").click();
same("  Undo", sorted(await session()), whole);
const proportions = Object.keys(effectProfiles).filter(t => effectProfiles[t].inputs.join() === "x,n");
for (const [file, types] of [["study,hr,ci_lo,ci_hi\nA,0.8,0.6,1.1", ["HR"]], ["study,x,n,cilo,cihi\nA,5,20,0.1,0.4", proportions], ["study,x,n,med,q1,q3\nA,5,20,4,3,6", proportions],
                             ["study,yi,se,n\nA,0.5,0.1,20", Object.keys(effectProfiles).filter(t => !effectProfiles[t].groups)],
                             ["study,hr,cilo,cihi\nA,0.8,0.6,1.1", ["HR"]], ["study,hr,n,cilo,cihi\nA,0.8,100,0.6,1.1", ["COR"]], ["study,or,cilo,cihi,n\nA,0.8,0.6,1.1,100", ["COR"]], ["study,events,n,cilo,cihi\nA,9,100,0.1,0.4", ["COR"]], ["study,yi,se,n,cilo,cihi\nA,0.5,0.1,100,0.3,0.7", ["GENERIC"]],
                             ["study,yi,se,cilo,cihi\nA,0.5,0.1,0.3,0.7", ["GENERIC"]], ["study,alpha,n,cilo,cihi\nA,0.8,100,0.7,0.9", ["ARAW"]], ["study,p,n,cilo,cihi\nA,2,100,0.1,0.4", ["PCOR"]], ["study,hr,n,med,cilo,cihi\nA,0.8,40,5,3,7", ["COR"]], ["study,or,n,med,cilo,cihi\nA,0.8,40,5,3,7", ["COR"]], ["study,yi,n1,n2,min_1,max_1,min_2,max_2\nA,0.5,40,40,1,9,2,8", ["GENERIC"]],
                             ["study,yi,se,n1,n2,se_1,se_2\nA,0.5,0.1,20,20,0.3,0.3", ["GENERIC"]]]) {
  await blank();
  await give(file);
  chk(`${file.split("\n")[0]}: not taken for a file of means`, types.includes($("previewEffectType").value) && !marks("±").length, `${$("previewEffectType").value} ${chips().join(" ")}`);
  $("previewCancel").click();
}
for (const [file, type, marked] of [["study,n,cilo,cihi\nA,40,3,7", "MN", 2], ['"","study","n","cilo","cihi"\n"1","A",40,3,7', "MN", 2], ["study,n1,n2,cilo_1,cihi_1,cilo_2,cihi_2\nA,40,40,3,7,4,8", "MD", 4],
                                   ["study,yi,m,n,se\nA,0.5,4,40,0.3", "MN", 1], ["study,hr,n,med,q1,q3\nA,0.8,40,5,3,7", "MN", 3], ["study,n,med,cilo,cihi\nA,40,5,3,7", "MN", 3], ["study,hr,m,n,med,cilo,cihi\nA,0.8,,40,5,3,7", "MN", 3],
                                   // a p-value or a total n is no effect size, and an SE or CI of one of two groups cannot belong to one
                                   ["study,n,med,cilo,cihi,p\nA,40,5,3,7,0.04", "MN", 3], ["study,n,n1,n2,med_1,cilo_1,cihi_1,med_2,cilo_2,cihi_2\nA,80,40,40,5,3,7,6,4,8", "MD", 6],
                                   ["study,hr,n1,n2,med_1,cilo_1,cihi_1,med_2,cilo_2,cihi_2\nA,0.8,40,40,5,3,7,6,4,8", "MD", 6],
                                   ["study,m1,m2,n1,n2,se_1,se_2\nA,5,4,40,40,0.3,0.3", "MD", 2]]) {
  await blank();
  await give(file);
  same(`${file.split("\n")[0]}: means`, [$("previewEffectType").value, marks("±").length, marks("✗")], [type, marked, []]);
  $("previewCancel").click();
}
await blank();
await give(`study,n,med,q1,q3,${EVIL}\nA,40,5,3,7.2,1`);
chk("a column name is not markup", marks("~").join() === EVIL && marks("±").join() === "med,q1,q3" && !document.querySelector("img[src=x]"), chips().join(" "));
$("previewImport").click();

console.log("--- CSV files: only the width of the IQR ---");
// The columns by their names in a file: the field, "cilo" and "cihi" not needed here, and the key of the group
const widthFile = (type, refs) => {
  const { inputs, groups } = effectProfiles[type];
  const columns = groups.flatMap(g => ["min", "med", "max", "iqr", "se", "dist"].map(field => ({ key: g.key || "one", field, name: g.key ? `${field}_${g.key}` : field })));
  return [["study", ...inputs, ...columns.map(c => c.name)], ...refs.map((s, i) => [`S${i + 1}`, ...inputs.map(c => s.inputs[c] ?? ""),
    ...columns.map(({ key, field }) => field === "dist" ? s.summary[key]?.anyway ? "normal anyway" : "" : s.summary[key]?.[field] ?? "")])].map(r => r.join(",")).join("\n");
};
const inputsOf = type => effectProfiles[type].inputs.join();
for (const t of Object.keys(effectProfiles).filter(t => effectProfiles[t].groups)) {
  const refs = WIDTHS.filter(s => s.type === t);
  const close_ = () => { const got = studies(); return got.length === refs.length && refs.every((r, i) => close(got[i].yi, r.yi) && close(got[i].vi, r.vi0 === undefined ? r.vi : r.vi0 + (r.vi - r.vi0) * got[i].n / (got[i].n - 1))); };
  await blank();
  await give(widthFile(t, refs));
  // Types with the same columns cannot be told apart. A file with medians gives means too, so it is not taken for one of VR, which has none
  chk(`${t}: recognised, nothing missing`, inputsOf($("previewEffectType").value) === inputsOf(t === "VR" ? "MD" : t) && !marks("✗").length, `${$("previewEffectType").value} ${chips().join(" ")}`);
  choose("previewEffectType", t);
  chk("  all columns are read", !marks("~").length && marks("±").includes(effectProfiles[t].groups[0].key ? `iqr_${effectProfiles[t].groups[0].key}` : "iqr"), chips().join(" "));
  $("previewImport").click();
  await settle();
  chk("  as escalc()", refs.length > 0 && !left().length && close_(), `${left().join(" ")} ${results().slice(0, 300)}`);
  const first = await csvFile(), had = results(), kept = await summaries();
  chk("  the file written has the widths", headers(first).some(h => /^iqr(_|$)/.test(h)), headers(first).join());
  await blank();
  await importCSV(first, t);
  chk("  and read back: the same", results() === had && close_(), results().slice(0, 300));
  same("  the same summaries", await summaries(), kept);
  same("  and the same file", await csvFile(), first);
}
for (const [file, type, marked] of [["study,n1,n2,med_1,iqr_1,med_2,iqr_2\nA,40,40,5,3,6,4", "MD", 4], ["study,n,med,iqr\nA,40,5,3", "MN", 2], ["study,n1,n2,iqr_1,iqr_2\nA,40,40,3,4", "VR", 2],
                                    ["study,hr,n,med,iqr\nA,0.8,40,5,3", "MN", 2], ["study,hr,n1,n2,med_1,iqr_1,med_2,iqr_2\nA,0.8,40,40,5,3,6,4", "MD", 4]]) {
  await blank();
  await give(file);
  same(`${file.split("\n")[0]}: means`, [$("previewEffectType").value, marks("±").length, marks("✗")], [type, marked, []]);
  $("previewCancel").click();
}
await blank();
await give("study,yi,se,n1,n2,iqr_1,iqr_2\nA,0.5,0.1,20,20,3,3");
chk("widths beside effect sizes: not taken for a file of means", !effectProfiles[$("previewEffectType").value].groups && !marks("±").length, `${$("previewEffectType").value} ${chips().join(" ")}`);
$("previewCancel").click();
await blank();
await give("study,m,sd,n,iqr\nA,5,1,20,3\nB,6,2,30,4");
choose("previewEffectType", "MN");
same("beside complete means and SDs: iqr is a moderator", [marks("±"), marks("~"), note()], [[], ["iqr"], [`${AS_MODERATORS("mean and SD")}iqr.`]]);
$("previewCancel").click();
await blank();
await give("study,m1,sd1,n1,m2,sd2,n2,q1_1,med_1,q3_1,iqr_1\nA,,,40,4,2,38,3.1,5,7.2,4.1\nB,,,30,4,2,28,2,5,8,5\nC,,,40,4,2,38,3.1,5,7.2,");
chk("q1, q3 and iqr in one file: the preview shows iqr as a summary column", $("previewEffectType").value === "MD" && marks("±").join() === "q1_1,med_1,q3_1,iqr_1" && !marks("~").length && !marks("✗").length, chips().join(" "));
$("previewImport").click();
await settle();
same("  a row with another width is left out, with the reason", left(), ["B: group 1: The width of the IQR is not q3 minus q1. Correct it, or leave it out. This row is left out."]);
chk("  one with the width that q1 and q3 have gives the same as without it", studies().length === 2 && studies()[0].yi === studies()[1].yi && studies()[0].vi === studies()[1].vi, results());
await trip("a moderator that is named iqr", "MN", ["iqr"], [row2("A", oneGroup("", ""), { iqr: "7" }, { "": { med: "5", iqr: "4" } }), row2("B", oneGroup("4", "1"), { iqr: "8" })],
  ["med", "iqr", "iqr (moderator)"]);
}

if (!PART || ["3", "4", "5"].includes(PART)) {
const reports = async () => [htmlText(await report()), await wordText()];
const listed = names => names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
const plain = t => t.replace(/\u00a0/g, " ");
// The parts of the text of a report: cells and paragraphs
const cellsOf = text => text.split("|").map(t => t.trim());
const LINE = "RE without the studies with estimated values", TOO_SMALL = /too small/, HEADING = /\| (Means and )?SDs Not Reported \|/;
const mainLine = text => text.match(/\(RE\) (\S+ SE = \S+ .*?\])/)?.[1] ?? "";
const table = () => [...$("studyTable").querySelectorAll(".conversion-table tr")].slice(1).map(r => [...r.cells].map(c => plain(c.textContent)));
const PAPERS = { LUO: "Luo, D., Wan, X., Liu, J., & Tong, T. (2018)", WAN: "Wan, X., Wang, W., Liu, J., & Tong, T. (2014)", SHI_SD: "Shi, J., Luo, D., Weng, H.",
  SHI_LOG: "Shi, J., Tong, T., Wang, Y.", SHI_TEST: "Shi, J., Luo, D., Wan, X." };
const cited = text => Object.keys(PAPERS).filter(k => text.slice(text.lastIndexOf("References")).includes(PAPERS[k])).join(" ");
const OPTS = { modSpec: [], scaleModSpec: [], interactionSpec: [], cumulativeOrder: "input", selModeVal: "sensitivity", selPreset: "moderate1", selCuts: [], bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5, fsnTrivial: 0.1 };
const show = async (type, rows, settings = {}) => { await load({ version: 1, settings: { effectType: type, ...settings }, moderators: [], studies: rows }); await run(); return reports(); };

if (!PART || PART === "3") {
console.log("--- With and without the studies with estimated values, against rma() ---");
const LOG = ["ROM", "CVR", "VR", "MNLN"];
for (const p of [...JSON_REF.pooled, ...JSON_REF.width_pooled]) {
  const width = JSON_REF.width_pooled.includes(p);
  const both = await show(p.type, p.studies.map(typedStudy), { tauMethod: p.method, ciMethod: p.ciMethod, ciLevel: String(p.level) }), where = [["on screen", plain(screenText("results"))], ["HTML", both[0]], ["Word", both[1]]];
  const all = studies(), r = runAnalysisHeadless(all, p.type, { ...OPTS, method: p.method, ciMethod: p.ciMethod, alpha: 1 - p.level / 100 });
  // An estimate near 0 is judged against its SE, τ² against the variances
  const near = (m, w) => [[m.RE, w.est, w.se], [m.seRE, w.se, 0], [m.ciLow, w.lo, w.se], [m.ciHigh, w.hi, w.se], [m.tau2, w.tau2, w.se ** 2]].every(([a, b, size]) => Math.abs(a - b) <= TOL * Math.max(Math.abs(b), size));
  chk(`${p.type}${width ? " with widths of the IQR" : ""}, ${p.method}, ${p.ciMethod}, ${p.level}%: all studies, and those without estimated values`, all.length === p.studies.length && near(r.m, p.all) && near(r.withoutEstimated.m, p.without)
    && r.withoutEstimated.k === p.without.k && r.withoutEstimated.kAll === p.all.k, JSON.stringify([r.withoutEstimated.m, p.without]));
  const [est, lo, hi] = p.without.shown, w = p.without;
  const line = `${fmtEst(est)}, SE${LOG.includes(p.type) ? " (log scale)" : ""} = ${fmtEst(w.se)}, ${p.level}% CI ${fmtInterval(lo, hi)} · τ² = ${fmtEst(w.tau2)} · k = ${w.k} of ${p.all.k}`;
  const missing = where.filter(([at, t]) => !t.includes(at === "on screen" ? `${LINE}: ${line} Test of` : `| ${LINE} | ${line} |`)).map(([at]) => at);
  chk(`  the line "${line}" on screen and in both reports`, !missing.length, `${missing}; ${where[0][1].slice(0, 900)}`);

  // Whose values are estimated and calculated, by R's file: what each study reports
  const names = test => p.studies.flatMap((s, i) => test(s) ? [`S${i + 1}`] : []);
  // converted: something that was not typed comes from the summary; used: something that the effect type uses
  const what = p.type === "VR" ? "SDs" : "Means or SDs", converted = s => Object.entries(s.summary).filter(([k]) => p.type !== "VR" || !(`sd${k}` in s.inputs));
  const used = s => converted(s).filter(([k]) => p.type !== "SMD_paired" || k !== "post" || !("m_post" in s.inputs));
  const note = `⚠ ${what} estimated from the median, quartiles or range: ${listed(names(s => s.estimated))}. The variances of these studies do not include the uncertainty of the estimates, so they are usually too small.${["VR", "CVR"].includes(p.type) ? " With this effect type, which compares SDs, the true variance can be several times as large." : ""}`;
  // Of the post-test of SMD_paired only the mean counts, which an SE does not give
  const exact = `${what} calculated from the SE or CI, which is exact: ${listed(names(s => used(s).some(([k, v]) => "lo" in v || "se" in v && !(p.type === "SMD_paired" && k === "post"))))}.`;
  const skewed = names(s => used(s).some(([, v]) => v.anyway)), anyway = `Estimated although the skewness test is significant, so the result can be far off: ${listed(skewed)}.`;
  // The median is taken as the mean where the width is known without minimum and maximum, and no mean is typed
  const medianGroups = s => p.type === "VR" ? [] : effectProfiles[p.type].groups.filter(g => { const v = s.summary[g.key || "one"]; return v && "iqr" in v && !("min" in v) && !(g.mean in s.inputs); });
  const medians = p.studies.flatMap((s, i) => medianGroups(s).map(g => `S${i + 1}${g.name ? ` (${g.name})` : ""}`));
  const symmetric = `Median taken as the mean, which assumes symmetric data, and skewness could not be tested: ${listed(medians)}.`;
  chk("  the note says where the median is taken as the mean", where.every(([, t]) => medians.length ? t.includes(symmetric) : !t.includes("assumes symmetric")) && (medians.length > 0) === (width && p.type !== "VR"), `${symmetric}\n${where[0][1].slice(0, 900)}`);
  chk("  only VR and CVR: several times too small", where.every(([, t]) => t.includes("several times as large") === ["VR", "CVR"].includes(p.type)));
  chk("  the note names the studies", where.every(([, t]) => t.includes(note) && t.includes(exact) && (skewed.length ? t.includes(anyway) : !t.includes("Estimated although"))), `${note} ${exact}\n${where[0][1].slice(0, 700)}`);

  const groups = effectProfiles[p.type].groups, want = p.studies.flatMap((s, i) => groups.filter(g => converted(s).some(([k]) => keyOf(k) === g.key)).map(g => {
    const m = s.means[g.key || "one"];
    return [`S${i + 1}`, ...(g.name ? [g.name] : []), String(s.inputs[g.n]), ...(g.mean ? [fmtEst(m.mean, m.sd)] : []), fmtSE(m.sd)];
  }));
  const reported = groups[0].name ? 2 : 1, got = table();
  same("  the table: the study, n, mean and SD", got.map(r => r.filter((_, i) => i !== reported && i !== r.length - 1)), want);
  // As in R's file, in the order of the window; no number there is so small or large that it needs an exponent
  const numbers = v => [["min", "minimum"], ["q1", "q1"], ["med", "median"], ["q3", "q3"], ["max", "maximum"], ["se", "SE"]].filter(([f]) => f in v).map(([f, name]) => `${name} ${v[f]}${f === "med" && "iqr" in v ? ` (IQR ${v.iqr})` : ""}`).concat("lo" in v ? `${v.level ?? 95}% CI [${v.lo}, ${v.hi}]` : []).join(", ");
  same("  what is reported, with all its digits", got.map(r => r[reported]), p.studies.flatMap(s => groups.flatMap(g => converted(s).filter(([k]) => keyOf(k) === g.key).map(([, v]) => numbers(v)))));
  const unused = p.type === "SMD_paired" && p.studies.some(s => "post" in s.summary && !("sd_post" in s.inputs));
  chk("  the note says so if an SD is not used", both.every(t => t.includes("This effect type does not use the post-test SD, so how it was found changes no result.") === unused), String(unused));
  chk("  and the same in both reports", got.length > 0 && both.every(t => cellsOf(t).join("|").includes(got.flat().join("|"))) && both.every(t => HEADING.test(t)) && both.every(t => t.includes(plain($("studyTable").lastElementChild.textContent))), JSON.stringify(got));
  if (width) {
    // Widths alone and with minimum and maximum; VR uses no mean
    same("  the papers", both.map(cited), Array(2).fill(p.type === "VR" ? "WAN SHI_SD SHI_TEST" : "LUO WAN SHI_SD SHI_TEST"));
    same("  the method says so in the table, once for each such group", got.filter(r => r.at(-1).startsWith(`${SYMMETRY}; SD `)).length, p.studies.reduce((sum, s) => sum + medianGroups(s).length, 0));
  } else {
    // Quartiles alone, one group with log-normal data; the study with all five values has an SD
    same("  the papers", both.map(cited), Array(2).fill("LUO WAN SHI_LOG SHI_TEST"));
  }
}

console.log("--- Median 12 (IQR 5) ---");
{
  const E = JSON_REF.width_example, sd = E.study.means["1"].sd;
  const both = await show("MD", [...JSON_REF.pooled.find(p => p.type === "MD").studies, E.study].map(typedStudy), { tauMethod: "REML", ciMethod: "normal", ciLevel: "95" });
  const r = runAnalysisHeadless(studies(), "MD", { ...OPTS, method: "REML", ciMethod: "normal", alpha: 0.05 });
  const near = (m, w) => [[m.RE, w.est, w.se], [m.seRE, w.se, 0], [m.ciLow, w.lo, w.se], [m.ciHigh, w.hi, w.se], [m.tau2, w.tau2, w.se ** 2]].every(([a, b, size]) => Math.abs(a - b) <= TOL * Math.max(Math.abs(b), size));
  chk("all 10 studies and the 5 without estimates, as rma()", near(r.m, E.all) && near(r.withoutEstimated.m, E.without) && r.withoutEstimated.k === E.without.k && r.withoutEstimated.kAll === E.all.k, JSON.stringify([r.m, E.all]));
  const screen = plain(`${screenText("results")} ${screenText("studyTable")}`), w = E.without;
  const all = `${fmtEst(E.all.est)}`, line = `${fmtEst(w.est)}, SE = ${fmtEst(w.se)}, 95% CI ${fmtInterval(w.lo, w.hi)} · τ² = ${fmtEst(w.tau2)} · k = ${w.k} of ${E.all.k}`;
  chk("  on screen and in both reports", mainLine(screen).startsWith(`${all} `) && both.every(t => t.includes(all)) && screen.includes(`${LINE}: ${line}`) && both.every(t => t.includes(`| ${LINE} | ${line} |`)), `${mainLine(screen)}; ${line}`);
  const want = ["S10", "group 1", "median 12 (IQR 5)", "40", fmtEst(12, sd), fmtSE(sd), `${SYMMETRY}; SD estimated from the median, quartiles or range`];
  same("median 12 (IQR 5): its row on screen", table().find(row => row[0] === "S10"), want);
  chk("  and in both reports", both.every(t => cellsOf(t).join("|").includes(want.join("|"))), both[0].slice(both[0].search(HEADING), both[0].search(HEADING) + 1500));
  for (const text of ["Median taken as the mean, which assumes symmetric data, and skewness could not be tested: S10 (group 1).",
    "Wan et al. (2014) for the SD from the quartiles, the range or the width of the IQR", "Not tested for skewness, because the reported values give no test: S10 (group 1)."])
    chk(`  “${text}”`, both.every(t => t.includes(text)) && screen.includes(text), screen.slice(0, 1500));
}
}

if (PART !== "3") {
const everywhere = async test => (await reports()).every(test) && test(plain(`${screenText("results")} ${screenText("studyTable")}`));
const T = (name, summary, inputs = {}, more = {}) => ({ ...md(summary, inputs, more), study: name });
const TYPED = ["A", "B", "C"].map((name, i) => T(name, {}, { m1: String(8 + i), sd1: "2" }));
const FIVE = { min: "1", q1: "3", med: "5", q3: "7", max: "9.25" }, LOGS = { min: "1.5", q1: "3", med: "5", q3: "8.3", max: "17", dist: "lognormal" };
const rowOf = name => table().find(r => r[0] === name);
const W = { med: "5", iqr: "4" }, RW = { min: "1", med: "5", max: "9", iqr: "4" };
const tableNote = () => plain($("studyTable").lastElementChild.textContent), all3 = async text => (await reports()).every(t => t.includes(text)) && tableNote().includes(text);
const vr = summary => [["a", {}], ["b", {}], ["x", { 1: summary }]].map(([study, summary]) => ({ study, inputs: { sd1: study === "x" ? "" : "2", n1: "30", sd2: "2", n2: "28" }, summary }));
const pair = (study, summary, inputs) => ({ study, summary, inputs: { m_pre: "10", sd_pre: "2", m_post: "8", sd_post: "2.2", n: "30", r: "0.5", ...inputs } });
const SD_CI = "SD = √n × (upper limit − lower limit) / (2 × t), where t has n − 1 df.", CI = { lo: "4", hi: "6" };
const PAIRS = [pair("A", {}), pair("B", {}, { m_post: "9.5" }), pair("C", {}, { m_post: "7" })], UNUSED = "This effect type does not use the post-test SD, so how it was found changes no result.";
let both;
if (PART !== "5") {
console.log("--- What is reported, and how the values were found ---");
both = await show("MD", [...TYPED, T("five", { 1: FIVE }), T("range", { 1: { min: "1", med: "5", max: "9" } }), T("log", { 1: LOGS }), T("no median", { 1: { q1: "3", q3: "7" } }, { m1: "5" }),
  T("mean typed", { 1: Q }, { m1: "5" }), T("SE & CI", { 1: { se: "0.4", ...Q } }, { m1: "5" })]);
same("all five values", [rowOf("five")[2], rowOf("five").at(-1)], ["minimum 1, q1 3, median 5, q3 7, maximum 9.25", "Mean and SD estimated from the median, quartiles or range"]);
same("log-normal", rowOf("log").at(-1), "Mean and SD estimated from the median, quartiles or range, assuming log-normal data");
same("a mean that is reported", [rowOf("mean typed").at(-1), rowOf("no median").at(-1)], Array(2).fill("Mean reported; SD estimated from the median, quartiles or range"));
same("an SE, beside quartiles that are not needed", [rowOf("SE & CI")[2], rowOf("SE & CI").at(-1)], ["q1 3, median 5, q3 7.2, SE 0.4", "Mean reported; SD calculated from the SE"]);
same("the papers of each method", both.map(cited), Array(2).fill("LUO WAN SHI_SD SHI_LOG SHI_TEST"));
chk("  only the studies with estimated values are left out", both.every(t => /· k = 4 of 9 \|/.test(t)), both[0].slice(0, 1500));
chk("  no test without a median", both.every(t => t.includes("Not tested for skewness, because the reported values give no test: no median (group 1).")), $("studyTable").lastElementChild.textContent);
for (const [name, summary, inputs, papers] of [["quartiles", Q, {}, "LUO WAN SHI_TEST"], ["the range", { min: "1", med: "5", max: "9" }, {}, "LUO WAN SHI_TEST"], ["all five", FIVE, {}, "LUO SHI_SD SHI_TEST"],
  ["quartiles beside a mean", Q, { m1: "5" }, "WAN SHI_TEST"], ["quartiles beside an SD", Q, { sd1: "2" }, "LUO SHI_TEST"], ["quartiles without a median", { q1: "3", q3: "7" }, { m1: "5" }, "WAN"],
  ["all five, log-normal", LOGS, {}, "LUO SHI_SD SHI_LOG SHI_TEST"], ["q1 = q3, no test", { min: "1", q1: "5", med: "5", q3: "5", max: "9" }, {}, "LUO SHI_SD"],
  ["an SE", { se: "0.4" }, { m1: "5" }, ""], ["a CI", { lo: "4", hi: "6" }, {}, ""], ["an SE, beside quartiles", { se: "0.4", ...Q }, { m1: "5" }, ""],
  ["a width and the median", W, {}, "WAN"], ["a width, median, minimum and maximum", RW, {}, "LUO SHI_SD SHI_TEST"], ["a width beside a mean", W, { m1: "5" }, "WAN"],
  ["a width beside an SD: the median is the mean", W, { sd1: "2" }, ""], ["an SE, beside a median and a width", { se: "0.4", ...W }, {}, ""],
  ["a width without a median, beside a mean", { iqr: "4" }, { m1: "5" }, "WAN"], ["a width, minimum and maximum without a median", { min: "1", max: "9", iqr: "4" }, { m1: "5" }, "SHI_SD"]]) {
  both = await show("MD", [...TYPED, T("x", { 1: summary }, inputs)]);
  same(`${name}: the papers`, both.map(cited), [papers, papers]);
}
same("VR of log-normal data: the SD needs the mean of the logarithms", (await show("VR", vr({ ...Q, dist: "lognormal" }))).map(cited), Array(2).fill("LUO WAN SHI_LOG SHI_TEST"));
const ofLogs = "Luo et al. (2018) for the mean of the logarithms and Wan et al. (2014) for the SD from the quartiles or the range; for log-normal data";
chk("  and the note says so, because the table has no mean", await all3(ofLogs), tableNote());
await show("MD", [...TYPED, T("x", { 1: { ...Q, dist: "lognormal" } }, { m1: "5" })]);
chk("  the same if the mean is reported", await all3(ofLogs), tableNote());
await show("MD", [...TYPED, T("x", { 1: { ...Q, dist: "lognormal" } }, { sd1: "2" })]);
chk("  and for the SD of the logarithms", await all3("Luo et al. (2018) for the mean and Wan et al. (2014) for the SD of the logarithms from the quartiles or the range;"), tableNote());

// What is reported, as it was typed. An SE of 0.0125 with n = 100 is an SD of 0.125, and one of 0.013 is not
for (const [summary, inputs, want] of [[{ se: "0.0125" }, { m1: "5", n1: "100" }, "SE 0.0125"], [{ q1: "1234567", med: "1236567", q3: "1238567" }, {}, "q1 1234567, median 1236567, q3 1238567"],
  [{ lo: "-4.50001", hi: "6.10", level: "99" }, {}, "99% CI [-4.50001, 6.1]"], [{ se: "1.25e-7" }, { m1: "5" }, "SE 1.25 × 10⁻⁷"]]) {
  const both = await show("MD", [...TYPED, T("x", { 1: summary }, inputs)]);
  chk(`“${want}”, as it was typed`, rowOf("x")[2] === want && both.every(t => t.includes(`x | group 1 | ${want} | `)), rowOf("x")[2]);
}

// A formula only for a value that was found with it
for (const [name, summary, inputs, type, want] of [["mean and SD from a CI", CI, {}, "MD", `From a CI: mean = its middle, ${SD_CI}`], ["the mean is typed", CI, { m1: "5" }, "MD", `From a CI: ${SD_CI}`],
  ["the SD is from the SE", { ...CI, se: "0.5" }, {}, "MD", "SD from an SE = SE × √n. From a CI: mean = its middle."], ["the SD is typed", CI, { sd1: "2" }, "MD", "From a CI: mean = its middle."],
  ["an SE beside a CI and a mean", { ...CI, se: "0.5" }, { m1: "5" }, "MD", "SD from an SE = SE × √n."], ["VR", CI, {}, "VR", `From a CI: ${SD_CI}`]]) {
  const both = await show(type, type === "VR" ? vr(summary) : [...TYPED, T("x", { 1: summary }, inputs)]);
  chk(`the formulas: ${name}`, tableNote() === want && both.every(t => t.includes(want) && ["mean = its middle", "(2 × t)", "SE × √n"].every(f => t.includes(f) === want.includes(f))), tableNote());
}

console.log("--- An SD that the effect type does not use ---");
for (const [name, summary, more] of [["quartiles", Q, ""], ["log-normal", { ...Q, dist: "lognormal" }, ""], ["skewed, anyway", { ...Q, med: "3.2", anyway: true }, ""], ["skewed", { ...Q, med: "3.2" }, ""], ["an SE", { se: "0.4" }, "SD from an SE = SE × √n. "]]) {
  const both = await show("SMD_paired", [...PAIRS, pair("x", { post: summary }, { sd_post: "" })]), screen = plain(screenText("results"));
  chk(`SMD_paired, only the post-test SD from ${name}: not called estimated or calculated`, [...both, screen].every(t => !TOO_SMALL.test(t) && !t.includes(LINE) && !/skewness test|which is exact/i.test(t)) && both.every(t => cited(t) === ""), both.map(cited).join("; ") + screen.slice(0, 400));
  chk("  but it is in the table, and the note says that it is not used", table().length === 1 && rowOf("x")[1] === "post-test" && tableNote() === more + UNUSED && both.every(t => t.includes(more + UNUSED)), tableNote());
  chk("  no text says that it can be far off or was estimated anyway", [...both, screen, plain(screenText("studyTable")), messages().join(" ")].every(t => !/far off|estimated anyway|left out:/i.test(t)) && !left().length, left().join(" "));
  const s = studies(), alone = effectProfiles.SMD_paired.compute({ ...s[3], sd_post: 99 });
  chk("  and its yi and vi are the usual ones", s.length === 4 && s[3].yi === alone.yi && s[3].vi === alone.vi);
}
// Beside other estimates: the note must not call the significant test of the SD that is not used "not significant"
const SKEW = { q1: "2", med: "2.5", q3: "9" }, EVEN = { q1: "3", med: "5", q3: "7.2" }, big = (study, summary, inputs) => pair(study, summary, { n: "100", ...inputs });
const X = big("x", { post: SKEW }, { sd_post: "" }), E = big("e", { pre: { ...SKEW, anyway: true } }, { sd_pre: "" }), F = big("f", { pre: EVEN }, { sd_pre: "" });
const testOf = () => tableNote().match(/Skewness test \(Shi et al\., 2023\): (.*?), which does not show/)?.[1];
for (const [what, rows, want] of [["a study that is not skewed", [F, X], "not significant for f (pre-test)"],
  ["one that is, and one that is not", [E, F, X], "significant for e (pre-test; value 0.857, critical value 0.264), estimated anyway; not significant for f (pre-test)"],
  ["both groups of one study", [big("y", { pre: EVEN, post: SKEW }, { sd_pre: "", sd_post: "" })], "not significant for y (pre-test)"],
  ["without an SD that is not used", [E, F], "significant for e (pre-test; value 0.857, critical value 0.264), estimated anyway; not significant for the others"]]) {
  await show("SMD_paired", [...PAIRS, ...rows]);
  same(`the test in the note: ${what}`, testOf(), want);
  chk("  the same in both reports", await all3(`${want}, which does not show`));
}
both = await show("SMD_paired", [...PAIRS, pair("x", { post: Q }, { m_post: "", sd_post: "" })]);
chk("SMD_paired: a post-test mean that is estimated counts, its SD does not", both.every(t => t.includes("range: x. The variance") && t.includes("k = 3 of 4") && cited(t) === "LUO SHI_TEST") && await all3("Methods of the estimates: Luo et al. (2018) for the mean.") && await all3(UNUSED), `${both.map(cited)}; ${tableNote()}`);
both = await show("SMD_paired", [...PAIRS, pair("x", { pre: Q }, { sd_pre: "" })]);
chk("  and so does a pre-test SD", both.every(t => t.includes("range: x. The variance") && t.includes("k = 3 of 4") && cited(t) === "WAN SHI_TEST" && !t.includes(UNUSED)), both.map(cited).join("; "));
await show("SMCC", [...PAIRS, pair("x", { post: Q }, { sd_post: "" })]);
chk("  and the post-test SD of SMCC, which uses it", await everywhere(t => t.includes("range: x. The variance") && t.includes("k = 3 of 4") && !t.includes(UNUSED)), screenText("results").slice(0, 300));
}
if (PART !== "4") {
console.log("--- Only an SE or CI; few studies; clusters; trim-and-fill ---");
const EXACT = [T("one", { 1: { se: "0.4" } }, { m1: "5" }), T("two", { 1: { lo: "4", hi: "6" } })];
both = await show("MD", [...TYPED, ...EXACT]);
chk("only an SE or CI: a plain statement", await everywhere(t => t.includes("ℹ Means or SDs calculated from the SE or CI, which is exact: one and two.") && !TOO_SMALL.test(t) && !t.includes(LINE) && !/estimated from the median|skewness test/i.test(t)), (await reports()).map(t => t.match(/.{40}(estimated from the median|skewness test|too small).{40}/i)?.[0]).join("; "));
chk("  and the table", table().length === 2 && both.every(t => HEADING.test(t)));
await show("MD", [TYPED[0], T("x", { 1: Q }), T("y", { 1: Q })]);
chk("1 study is left: said, no number", await everywhere(t => /RE without the studies with estimated values(:| \|) — \(only 1 study is left\)/.test(t)) && !/NaN|undefined/.test(screenText("results")), screenText("results").slice(0, 600));
await show("MD", [T("x", { 1: Q }), T("y", { 1: Q })]);
chk("  the help of the window says of the variance what the note says", /does not count the uncertainty of the estimate, so it is usually too small\./.test(HELP["convert.window"].body));
chk("no study is left", await everywhere(t => /RE without the studies with estimated values(:| \|) — \(no studies are left\)/.test(t)), screenText("results").slice(0, 600));
await show("MD", [T("x", { 1: Q })]);
chk("one study, which has them: “the variance of this study”", await everywhere(t => t.includes("range: x. The variance of this study does not include the uncertainty of the estimates, so it is usually too small.")), screenText("results").slice(0, 600));
const MIXED = [...TYPED, T("D", {}, { m1: "14", sd1: "3" }), T("x", { 1: Q }), T("y", { 1: { ...Q, med: "4.7" } })];
await show("MD", MIXED.map((s, i) => ({ ...s, cluster: `c${i % 3}` })));
chk("clusters: said that the line is not cluster-robust", await everywhere(t => /· k = 4 of 6 · not cluster-robust/.test(t)), screenText("results").slice(0, 900));
await show("MD", MIXED);
chk("  and not without clusters", await everywhere(t => /· k = 4 of 6/.test(t) && !t.includes("not cluster-robust")));

// The line is the main result of a run with only those studies, with each method and interval
const lineNow = () => plain(screenText("results")).match(/RE without the studies with estimated values: (\S+), SE = (\S+), (.*?\]) · τ² = (\S+)/)?.slice(1).join(" ");
const mainNow = () => { const t = plain(screenText("results")); return [t.match(/\(RE\) (\S+) SE = (\S+) (.*?\])/).slice(1), t.match(/τ² = (\S+)/)[1]].flat().join(" "); };
for (const [method, ci, level] of [["REML", "PL", "95"], ["ML", "PL", "90"], ["GENQM", "KH", "99"], ["PMM", "t", "95"], ["HSk", "normal", "95"], ["SQGENQ", "normal", "95"], ["EBLUP", "KH", "95"], ["DLIT", "normal", "90"]]) {
  const settings = { tauMethod: method, ciMethod: ci, ciLevel: level };
  await show("MD", MIXED, settings);
  const line = lineNow(), before = mainNow();
  await show("MD", MIXED.slice(0, 4), settings);
  chk(`${method}, ${ci}, ${level}%: the line is the result of those studies alone`, line && line === mainNow() && line !== before, `${line}; ${mainNow()}`);
}
// Studies that trim-and-fill adds are not studies with estimated values, and are not in the line
const LOPSIDED = [[10, .5], [10.2, .7], [10.9, 1.5], [11.8, 2.5], [13, 4]].map(([m, sd], i) => T(`t${i}`, {}, { m1: String(m), sd1: String(sd), sd2: String(sd) })), WITH = [...LOPSIDED, T("x", { 1: { min: "8", med: "14", max: "21" } }, { sd2: "4" })];
await show("MD", WITH);
const untrimmed = lineNow();
await show("MD", WITH, { useTrimFill: true, useTFAdjusted: true });
chk("trim-and-fill: the same line, and the added studies are not named", $("studyTable").querySelector(".imputed-row") && untrimmed && lineNow() === untrimmed && table().length === 1 && await everywhere(t => t.includes("range: x. The variance") && t.includes("k = 5 of 6")), `${untrimmed}; ${lineNow()}; ${JSON.stringify(table())}`);

console.log("--- The dagger in the forest plot ---");
const forestTexts = () => [...document.querySelectorAll("#forestPlot text")].map(t => t.textContent);
const marked = () => ({ names: forestTexts().filter(t => t.endsWith(" †")), note: forestTexts().filter(t => t.startsWith("†")),
  points: [...document.querySelectorAll("#forestPlot rect[aria-label]")].map(e => e.getAttribute("aria-label")).filter(t => / estimated$/.test(t)).map(t => t.split(",")[0]) });
const none = { names: [], note: [], points: [] }, only = (names, what = "Mean or SD") => ({ names: names.map(n => `${n} †`), note: [`† ${what} estimated from the median, quartiles or range`], points: names });
await show("MD", MIXED);
same("quantiles: after the names of those studies, one line, and the names of their points", marked(), only(["x", "y"]));
await show("MD", [...TYPED, ...EXACT]);
same("an SE or CI, which are exact: no dagger", marked(), none);
await show("VR", vr(Q));
same("VR: the SD", marked(), only(["x"], "SD"));
await show("SMD_paired", [...PAIRS, pair("x", { post: Q }, { sd_post: "" })]);
same("SMD_paired, only an SD that is not used: no dagger", marked(), none);
await show("SMD_paired", [...PAIRS, pair("x", { post: { ...Q, med: "3.2" } }, { sd_post: "" })]);
chk("  the same from skewed quartiles, and the study is in the plot", marked().note.length === 0 && marked().names.length === 0 && marked().points.length === 0 && forestTexts().includes("x"), JSON.stringify(marked()));
await show("SMD_paired", [...PAIRS, pair("x", { post: Q }, { m_post: "", sd_post: "" })]);
same("  but for the post-test mean", marked(), only(["x"]));
await show("MD", WITH, { useTrimFill: true, useTFAdjusted: true });
const copies = [...$("studyTable").querySelectorAll(".imputed-row")].map(r => r.cells[0].textContent);
chk("trim-and-fill has added a copy of the estimated study", copies.some(t => /\bx\b/.test(t)), JSON.stringify(copies));
same("  which has no dagger", marked(), only(["x"]));


console.log("--- Only the width of the IQR: what is said ---");
const wanFrom = what => `Wan et al. (2014) for the SD from ${what}`, shiFrom = what => `Shi, Luo et al. (2020) for the SD from ${what}`;
for (const [name, rows, want] of [
  ["widths alone", [T("x", { 1: W })], [wanFrom("the width of the IQR")]],
  ["quartiles with their width", [T("x", { 1: { ...Q, iqr: "4.2" } })], [wanFrom("the quartiles or the range")]],
  ["widths and quartiles", [T("x", { 1: W }), T("y", { 1: Q })], [wanFrom("the quartiles, the range or the width of the IQR")]],
  ["a width with minimum and maximum", [T("x", { 1: RW })], [shiFrom("the width of the IQR and the range")]],
  ["all five values, and a width with minimum and maximum", [T("x", { 1: RW }), T("y", { 1: FIVE })], [shiFrom("the quartiles or the width of the IQR, and the range")]],
  ["quartiles alone, and a width with minimum and maximum", [T("x", { 1: RW }), T("y", { 1: Q })], [wanFrom("the quartiles or the range"), shiFrom("the width of the IQR and the range")]],
  ["a width that gives the mean only, beside quartiles", [T("x", { 1: W }, { sd1: "2" }), T("y", { 1: Q })], [wanFrom("the quartiles or the range")]],
]) {
  await show("MD", [...TYPED, ...rows]);
  chk(`the papers in the note: ${name}`, (await Promise.all(want.map(all3))).every(Boolean), tableNote());
}
const medianNote = names => `Median taken as the mean, which assumes symmetric data, and skewness could not be tested: ${names}.`;
await show("MD", [...TYPED, T("x", { 1: W }), T("y", { 1: W }, { sd1: "2" }), T("z", { 1: RW })]);
chk("the median taken as the mean: named on screen and in both reports", await everywhere(t => t.includes(medianNote("x (group 1) and y (group 1)")) && t.includes("k = 3 of 6")), screenText("results").slice(0, 900));
same("  the methods", ["x", "y", "z"].map(n => rowOf(n).at(-1)), [`${SYMMETRY}; SD estimated from the median, quartiles or range`, `${SYMMETRY}; SD reported`, "Mean and SD estimated from the median, quartiles or range"]);
same("  and what is reported", ["x", "z"].map(n => rowOf(n)[2]), ["median 5 (IQR 4)", "minimum 1, median 5 (IQR 4), maximum 9"]);
await show("MD", [...TYPED, T("x", { 1: { se: "0.4", ...W } })]);
chk("  beside an SE: the mean is estimated, the SD calculated", await everywhere(t => t.includes(medianNote("x (group 1)")) && t.includes("which is exact: x.") && t.includes("k = 3 of 4")) && rowOf("x").at(-1) === `${SYMMETRY}; SD calculated from the SE`, rowOf("x").join(" | "));
await show("MD", [...TYPED, T("x", { 1: W }, { m1: "5" })]);
chk("  a typed mean: no word of it", await everywhere(t => !t.includes("assumes symmetric") && !t.includes("taken as the mean") && t.includes("k = 3 of 4")) && rowOf("x").at(-1) === "Mean reported; SD estimated from the median, quartiles or range", rowOf("x").join(" | "));
await show("MD", [...TYPED, T("x", { 1: { iqr: "4" } }, { m1: "5" })]);
same("  a width without a median", [rowOf("x")[2], rowOf("x").at(-1)], ["width of the IQR 4", "Mean reported; SD estimated from the median, quartiles or range"]);

// The median of one group and a significant test of the other are of the same study: the group of the median is named
const SKEWED_ANYWAY = { q1: "2", med: "2.5", q3: "9", anyway: true };
await show("MD", [...TYPED, T("A", { 1: W, 2: SKEWED_ANYWAY }, { n1: "40", m2: "", sd2: "", n2: "60" })]);
chk("a median in one group, a skewed test in the other: the group is named", await everywhere(t => t.includes(medianNote("A (group 1)")) && !t.includes(medianNote("A"))
  && t.includes("Estimated although the skewness test is significant, so the result can be far off: A.")), screenText("results").slice(0, 900));
await show("MD", [...TYPED, T("A", { 1: W, 2: W }, { m2: "", sd2: "" })]);
chk("  in both groups: each is named", await everywhere(t => t.includes(medianNote("A (group 1) and A (group 2)"))), screenText("results").slice(0, 900));
await show("MN", [{ study: "A", inputs: { m: "", sd: "", n: "40" }, summary: { "": W } }, { study: "B", inputs: { m: "5", sd: "2", n: "30" } }]);
chk("  a type with one group: the study alone", await everywhere(t => t.includes(medianNote("A"))), screenText("results").slice(0, 900));

console.log("--- Only the width of the IQR: the dagger in the forest plot ---");
const BOTH = "† Mean or SD estimated from the median, quartiles or range, or the median taken as the mean, assuming symmetry";
await show("MD", [...TYPED, T("x", { 1: W })]);
same("the median taken as the mean: the line says it", marked(), { ...only(["x"]), note: [BOTH] });
await show("MD", [...TYPED, T("x", { 1: W }, { sd1: "2" })]);
same("  also if nothing else is estimated", marked(), { ...only(["x"]), note: [BOTH] });
await show("MD", [...TYPED, T("x", { 1: RW })]);
same("with minimum and maximum: the usual line", marked(), only(["x"]));
await show("MD", [...TYPED, T("x", { 1: W }, { m1: "5" })]);
same("  and with a typed mean", marked(), only(["x"]));
await show("VR", vr(W));
same("VR: the SD", marked(), only(["x"], "SD"));

console.log("--- Names, later changes of the table, other data ---");
const TAGS = "x <em>very</em> <sub>2</sub>";
both = await show("MD", [...TYPED, T(TAGS, { 1: { ...Q, med: "3.2", anyway: true } }), T(`${TAGS} b`, { 1: { min: "1", q1: "5", med: "5", q3: "5", max: "9" } })]);
const inNote = [`significant for ${TAGS} (group 1; value`, `give no test: ${TAGS} b (group 1).`];
chk("a name with tags in the note of the table", inNote.every(t => tableNote().includes(t)) && both.every(r => inNote.every(t => r.includes(t))), `${tableNote()}\n${both.map(r => r.match(/Methods of the estimates[^|]*/)?.[0]).join("\n")}`);
both = await show("MD", [...TYPED, T(EVIL, { 1: Q }), T("a | <em>b</em> & c", { 1: { se: "0.4" } }, { m1: "5" })]);
chk("the name of a study is not markup", !document.querySelector("#results img, #studyTable img, #studyTable em") && plain(screenText("results")).includes(`${EVIL}. The variance`) && rowOf(EVIL) && !(await report()).includes("<img src=x"), screenText("results").slice(0, 300));
chk("  and it is the same in the table of both reports", both.every(t => t.includes(`${EVIL} | group 1 | q1 3`) && t.includes("a | <em>b</em> & c | group 1 | SE 0.4")), both[1].slice(both[1].search(HEADING), both[1].search(HEADING) + 500));
await show("MD", MIXED);
const shown = await reports(), screen = [screenText("results"), screenText("studyTable")];
await type(at(5, "n1"), "300");
at(5, "m1").closest("tr").querySelector("input").value = "renamed";
same("a change of the table after the run changes no report", await reports(), shown);
same("  nor the screen", [screenText("results"), screenText("studyTable")], screen);
const NOTHING = t => !TOO_SMALL.test(t) && !HEADING.test(t) && !t.includes(LINE) && !/estimated from the median|which is exact/.test(t);
await load(of("MD", TYPED));
chk("loading other data: nothing is left on screen, and there is no report", $("exportReportHTML").disabled && $("results").innerHTML === "");
await run();
chk("  nor after a run with it", await everywhere(NOTHING) && !document.querySelector(".conversion-table"));
same("  no paper is cited", (await reports()).map(cited), ["", ""]);
await show("MD", MIXED);
fill("OR");
await run();
chk("another effect type: nothing is left", await everywhere(NOTHING) && !document.querySelector(".conversion-table"));
// A study that is left out, because its data are skewed, is in no result. Both reports name it once, with the reason, and cite the paper of the test; the advice is only on screen
const without = await show("MD", [...TYPED, T("skewed one", { 1: { q1: "1", med: "1.2", q3: "9" } }, { n1: "200" })]);
chk("a study that is left out is in no result", await everywhere(NOTHING) && !screenText("results").includes("skewed one") && !screenText("studyTable").includes("skewed one") && without.every(t => cited(t) === "SHI_TEST"), `${without.map(cited)} ${screenText("results").slice(0, 300)}`);
chk("  and both reports name it once, as left out", without.every(t => t.split("skewed one").length === 2 && t.includes("Left out: skewed one (group 1: The data are significantly skewed in the test of Shi et al., 2023, so nothing is estimated).") && !/estimate anyway/.test(t)) && messages().some(m => m.includes("You can also choose to estimate anyway") || m.includes("You can choose to estimate anyway")), without.map(t => t.slice(t.indexOf("skewed one") - 60, t.indexOf("skewed one") + 200)).join(" // "));
}
}
}
chk("no errors on the page", !pageErrors.length, pageErrors.join("; "));

finish("tests of means and SDs from a median, SE or CI in the table");
