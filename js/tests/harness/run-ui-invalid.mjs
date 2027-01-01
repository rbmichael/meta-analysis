// =============================================================================
// run-ui-invalid.mjs — a setting that cannot be used gives a reason, never a number from another value
//
//   node js/tests/harness/run-ui-invalid.mjs [part]        (1, 2 or 3; run_tests.mjs runs each part as its own process)
//
// 1 and 3: for every typed setting of Standard mode and each kind of bad value: the field keeps what was typed and says why, the
//    analysis that needs it has no numbers on screen and in both reports and says the same there, the other analyses are
//    unchanged, and a saved session brings back the same field and message. 1: priors and Orwin's threshold. 3: cutpoints and
//    weights, priors that are too extreme, other ways to type a number, and fields that the chosen mode does not use.
// 2: contrast weights, choices that exclude each other, the multivariate ρ, and session files with values that cannot be used.
// That the numbers are right is tested elsewhere.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, choose, fill, fillMV, addModerator, removeTag, run, upload, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const bcg = REF.bcg.counts.map((c, i) => [`T${i + 1}`, ...c, "", ""]);

const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, ""));
const load = s => upload("sessionFile", "s.json", JSON.stringify(s));
const reports = async () => [["HTML", htmlText(await report())], ["Word", await wordText()]];
const number = w => `“${w}” is not a number.`;
// What a field says: "" if nothing is wrong with it
const said = input => {
  if (input.getAttribute("aria-invalid") !== "true") return "";
  const note = $(input.getAttribute("aria-describedby"));
  return note && !note.hidden ? note.textContent : "(aria-invalid, but no message)";
};

const PART = process.argv[2];
fill("OR", bcg);

if (!PART || PART === "1" || PART === "3") {
// ── Typed settings of Standard mode ──────────────────────────────────────────
const PANELS = ["results", "bayesSummary", "selectionModelPanel", "pubBiasStats"];
const snapshot = () => Object.fromEntries(PANELS.map(id => [id, screenText(id)]));
const ORWIN = /(⚠ )?(Fail-safe N \()?Orwin.*?(?=TES:)/;
// per analysis: its panel, what the panel and the reports must not contain without numbers, the label of the reason
const ANALYSES = {
  bayes: { panel: "bayesSummary",        screen: /CrI|Posterior mean/,   report: /Posterior mean|Prior Sensitivity Analysis|BF₁₀/ },
  orwin: { panel: "pubBiasStats",        screen: /Orwin \(trivial/,      report: /Orwin, trivial/ },
  sel:   { panel: "selectionModelPanel", screen: /Selection weight|LRT/, report: /Selection weight ω/ },
};
const CUTS = "Cutpoints must be increasing numbers between 0 and 1, ending with 1.";
const WEIGHTS = "Weights must be numbers greater than 0.";
const count = (n, m) => `Enter one weight per p-value interval: ${n} cutpoints need ${n} weights, but there ${m === 1 ? "is" : "are"} ${m}.`;
const listNumber = w => `Cutpoints must be numbers with a decimal point, separated by commas: “${w}” is not a number.`;

// [field, typed, analysis, what the field says]
const BAD = [
  ["bayesMu0", "", "bayes", "Enter a number."], ["bayesMu0", "abc", "bayes", number("abc")], ["bayesMu0", "1e999", "bayes", "“1e999” is too large."],
  ["bayesSigmaMu", "", "bayes", "Enter a number."], ["bayesSigmaMu", "abc", "bayes", number("abc")], ["bayesSigmaMu", "0", "bayes", "Must be 0.01 or more."],
  ["bayesSigmaMu", "-2", "bayes", "Must be 0.01 or more."], ["bayesSigmaMu", "0,005", "bayes", "Must be 0.01 or more."], ["bayesSigmaMu", "1e999", "bayes", "“1e999” is too large."],
  ["bayesSigmaTau", "", "bayes", "Enter a number."], ["bayesSigmaTau", "0.5abc", "bayes", number("0.5abc")], ["bayesSigmaTau", "0", "bayes", "Must be 0.01 or more."],
  ["fsnTrivial", "", "orwin", "Enter a number."], ["fsnTrivial", "abc", "orwin", number("abc")], ["fsnTrivial", "0", "orwin", "Must be 0.001 or more."],
  ["fsnTrivial", "-1", "orwin", "Must be 0.001 or more."], ["fsnTrivial", "0.5abc", "orwin", number("0.5abc")], ["fsnTrivial", "0,1,2", "orwin", number("0,1,2")],
  ["fsnTrivial", "0 .1", "orwin", number("0 .1")], ["fsnTrivial", "1e999", "orwin", "“1e999” is too large."],
  ["selCuts", "", "sel", "Enter the cutpoints, separated by commas."], ["selCuts", "abc", "sel", listNumber("abc")], ["selCuts", "0.05, abc, 1", "sel", listNumber("abc")],
  ["selCuts", "0.05,, 1", "sel", "Cutpoints: there is an empty entry next to a comma."], ["selCuts", "0.05, 1.5", "sel", CUTS], ["selCuts", "0.5, 0.1, 1", "sel", CUTS],
  ["selCuts", "0, 1", "sel", CUTS], ["selCuts", "-0.1, 1", "sel", CUTS], ["selCuts", "0,025, 0,05", "sel", CUTS],
  ["selWeights", "", "sel", "Enter one weight per p-value interval, separated by commas."], ["selWeights", "1, abc", "sel", WEIGHTS], ["selWeights", "1, 0", "sel", WEIGHTS],
  ["selWeights", "1, -1", "sel", WEIGHTS], ["selWeights", "2, 1", "sel", "The first weight must be 1. The others are relative to it."], ["selWeights", "1", "sel", count(2, 1)],
  ["selWeights", "1, 0,4", "sel", count(2, 3)],
];
const LABEL = { bayesMu0: "Prior mean μ₀: ", bayesSigmaMu: "Prior SD of μ, σ(μ): ", bayesSigmaTau: "Prior SD of τ, σ(τ): " };

choose("selPreset", "custom"); choose("selCuts", "0.05, 1"); choose("selWeights", "1, 0.4");
await run();
const start = snapshot(), startReports = await reports();
chk("the analyses have numbers to start with", Object.values(ANALYSES).every(a => a.screen.test(start[a.panel]) && startReports.every(([, t]) => a.report.test(t))),
  Object.entries(ANALYSES).map(([n, a]) => `${n}: ${a.screen.test(start[a.panel])} ${startReports.map(([, t]) => a.report.test(t))}`).join("; "));

for (const [id, typed, name, message] of BAD.filter(([,, name]) => !PART || (name === "sel") === (PART === "3"))) {
  const analysis = ANALYSES[name], good = $(id).value, problems = [];
  const reason = name === "orwin" ? `Fail-safe N (Orwin): not calculated. Threshold: ${message}` : (LABEL[id] ?? "") + message;
  choose(id, typed);
  if ($(id).value !== typed) problems.push(`the field shows "${$(id).value}"`);
  if (said($(id)) !== message) problems.push(`the field says "${said($(id))}"`);
  await run();
  const now = snapshot(), texts = await reports();
  if (!now[analysis.panel].includes(reason) || analysis.screen.test(now[analysis.panel])) problems.push(`screen: ${now[analysis.panel].slice(0, 250)}`);
  for (const panel of PANELS) {
    const [a, b] = [start[panel], now[panel]].map(t => panel === "pubBiasStats" ? t.replace(ORWIN, "") : t);
    if ((panel !== analysis.panel || name === "orwin") && a !== b) problems.push(`${panel} changed`);
  }
  for (const [kind, text] of texts) {
    if (!text.includes(reason)) problems.push(`${kind} lacks the reason`);
    if (analysis.report.test(text)) problems.push(`${kind} has numbers`);
  }
  // Saved and loaded again
  const saved = await session();
  if (saved.settings[id] !== typed) problems.push(`session has ${JSON.stringify(saved.settings[id])}`);
  choose(id, good);
  await load(saved);
  if ($(id).value !== typed || said($(id)) !== message) problems.push(`after loading: "${$(id).value}", "${said($(id))}"`);
  await run();
  if (!screenText(analysis.panel).includes(reason)) problems.push("after loading: no reason on screen");
  chk(`${id} = ${JSON.stringify(typed)}`, !problems.length, problems.join("; "));
  choose(id, good);
}
await run();
chk("with good values again, the numbers are back", PANELS.every(p => snapshot()[p] === start[p]) && ["bayesMu0", "fsnTrivial", "selCuts", "selWeights"].every(id => !said($(id))));

if (PART !== "1") {
// Priors whose numbers cannot be calculated: the values are numbers, so the fields have nothing to say
for (const [id, typed] of [["bayesMu0", "1e200"], ["bayesSigmaMu", "1e200"], ["bayesSigmaTau", "1e200"]]) {
  const good = $(id).value, message = "The posterior cannot be calculated with these priors: the numbers are too extreme.";
  choose(id, typed);
  await run();
  const texts = await reports();
  chk(`${id} = ${typed}: no posterior, and it says so`, screenText("bayesSummary").includes(message) && texts.every(([, t]) => t.includes(message) && !ANALYSES.bayes.report.test(t)), screenText("bayesSummary").slice(0, 200));
  choose(id, good);
}

// Ways to type a number that are accepted: the same results as with the plain form
for (const [id, typed, plain] of [["fsnTrivial", "0,2", "0.2"], ["fsnTrivial", " 2e-1 ", "0.2"], ["bayesMu0", "-0,3", "-0.3"], ["bayesSigmaMu", "+1,5", "1.5"], ["bayesSigmaTau", ",7", "0.7"]]) {
  const good = $(id).value;
  choose(id, plain); await run();
  const want = snapshot();
  choose(id, typed); await run();
  const got = snapshot(), differs = PANELS.filter(p => got[p] !== want[p]);
  chk(`${id} = ${JSON.stringify(typed)} is ${plain}`, !said($(id)) && !differs.length && $(id).value === typed, `${said($(id))} ${differs}: ${got[differs[0]]?.slice(0, 200)}`);
  choose(id, good);
}

// A field that the chosen mode does not use has nothing to say and changes nothing
choose("selPreset", "moderate1"); await run();
const preset = snapshot();
choose("selCuts", "abc"); choose("selWeights", "abc"); await run();
chk("cutpoints and weights are not read with a preset", !said($("selCuts")) && !said($("selWeights")) && snapshot().selectionModelPanel === preset.selectionModelPanel);
choose("selMode", "mle");
chk("estimated weights read the cutpoints, not the weights", said($("selCuts")) === listNumber("abc") && !said($("selWeights")), `${said($("selCuts"))} / ${said($("selWeights"))}`);
await run();
chk("... and the step function says why it has no numbers", screenText("selectionModelPanel").includes(listNumber("abc")) && (await reports()).every(([, t]) => t.includes(listNumber("abc"))));
choose("selWeightFn", "beta"); await run();
chk("the other weight functions read neither", !said($("selCuts")) && /beta weight function/.test(screenText("selectionModelPanel")), `${said($("selCuts"))} | ${screenText("selectionModelPanel").slice(0, 200)}`);
$("resetAdvanced").click();
chk("Reset to defaults takes the messages away", !said($("selCuts")) && $("selCuts").value === $("selCuts").defaultValue);
choose("bayesSigmaMu", "0");
choose("bayesPreset", "weakly");
chk("a prior preset replaces a bad value and its message", $("bayesSigmaMu").value === "2" && !said($("bayesSigmaMu")) && $("bayesPreset").value === "weakly");
choose("bayesPreset", "default");
}
}

if (!PART || PART === "2") {
// ── Contrast weights ─────────────────────────────────────────────────────────
console.log("--- Contrast weights ---");
addModerator("ablat", REF.bcg.ablat);
await run();
const contrast = document.querySelector("#regressionPanel .contrast-section");
const weights = [...contrast.querySelectorAll(".contrast-weight")];
const result = () => contrast.querySelector(".contrast-result").textContent.replace(/\s+/g, " ").trim();
const type = (input, value) => { input.value = value; input.dispatchEvent(new window.Event("input", { bubbles: true })); };
const test = values => { values.forEach((v, i) => type(weights[i], v)); contrast.querySelector(".contrast-test-btn").click(); return result(); };
const half = test(["1", "1.5"]);
chk("a decimal comma is a decimal point", /\d\.\d/.test(half) && test(["1", "1,5"]) === half && test(["1", "1"]) !== half, half);
for (const [typed, message] of [["", "Enter a number."], ["abc", number("abc")], ["1e999", "“1e999” is too large."]]) {
  const text = test(["1", typed]);
  chk(`contrast weight ${JSON.stringify(typed)}: no result`, text.includes("No result") && said(weights[1]) === message && !/Estimate/.test(text), `${text} / ${said(weights[1])}`);
}
chk("all weights 0: no result, and why", test(["0", "0"]).includes("a weight other than 0"), result());
test(["1", "2"]);
type(weights[1], "3");
chk("a changed weight removes the result", result() === "", result());

// ── Choices that exclude each other ──────────────────────────────────────────
console.log("--- Choices that exclude each other ---");
$("modTags").querySelector("button").click();
const note = () => $("settingsNote")?.textContent.trim() ?? "";
choose("tauMethod", "DL"); choose("ciMethod", "KH");
choose("useTrimFill", $("useTrimFill").value); $("useTrimFill").checked = true; $("useTrimFill").dispatchEvent(new window.Event("change", { bubbles: true }));
chk("nothing to note yet", note() === "", note());
choose("tauMethod", "MH");
chk("MH: the CI method and trim-and-fill that it does not have are switched, with a note", $("ciMethod").value === "normal" && !$("useTrimFill").checked
  && note().includes("Mantel-Haenszel has no Knapp-Hartung CI, so the CI method is now Normal.") && note().includes("Trim & Fill is not available with Mantel-Haenszel, so it is now off."), note());
choose("effectType", "SMD");
chk("another effect type: the τ² method that it does not have is switched, with a note", $("tauMethod").value === "REML" && note() === "Mantel-Haenszel is not available for this effect type, so the τ² method is now REML.", note());
choose("tauMethod", "DL");
chk("the note goes with the next change", note() === "", note());
choose("ciMethod", "PL");
chk("profile likelihood with DL: τ² method REML, with a note", $("tauMethod").value === "REML" && note() === "Profile likelihood needs ML, REML or a GLMM, so the τ² method is now REML instead of DL.", note());
choose("tauMethod", "DL");
chk("DL with profile likelihood: CI method Normal, with a note", $("ciMethod").value === "normal" && note() === "Profile likelihood needs ML, REML or a GLMM, so the CI method is now Normal.", note());

// MH and Peto have no meta-regression, influence or cumulative analysis of their own
for (const [method, name] of [["MH", "Mantel-Haenszel"], ["Peto", "Peto"]]) {
  fill("OR", bcg); choose("tauMethod", "DL");
  addModerator("ablat", REF.bcg.ablat);
  await run();
  const dl = screenText("regressionPanel").match(/τ² = \d\.\d+/)[0];
  choose("tauMethod", method); await run();
  const own = `This analysis has no ${name} version. It uses inverse-variance pooling`, panel = screenText("regressionPanel");
  chk(`${method}: the meta-regression is named DL, and says why`, panel.includes("· DL ·") && panel.includes(dl) && panel.includes(`${own} with DL`) && !panel.includes(`· ${name} ·`), panel.slice(0, 250));
  const texts = await reports();
  chk(`${method}: so do the reports`, texts.every(([, t]) => t.includes("k = 13 · DL · Normal (z)") && !t.includes(`k = 13 · ${name} · Normal (z)`) && t.includes(`${own} with DL`)), texts.map(([, t]) => t.match(/k = 13 · .{40}/)?.[0]).join("; "));
  chk(`${method}: the plots below say that they use inverse variance`, ["influencePlotNote", "baujatNote", "qqNote", "cumulativeNote"].every(id => screenText(id).includes(own) && !$(id).hidden),
    ["influencePlotNote", "baujatNote", "qqNote", "cumulativeNote"].map(id => screenText(id).slice(0, 60)).join(" | "));
  $("modTags").querySelector("button").click();
}
choose("tauMethod", "REML"); await run();
chk("no such note for inverse variance", ["influencePlotNote", "baujatNote", "qqNote", "cumulativeNote"].every(id => screenText(id) === "") && !screenText("results").includes("has no"));

// ── Multivariate: ρ ──────────────────────────────────────────────────────────
console.log("--- Multivariate ρ ---");
fillMV(REF.berkey.rows, ["x"]);
const RHO = /ρ = ([^ |]+)/;
const runMV = async () => { await run(); return screenText("mvValidationWarnings"); };
for (const [typed, message] of [["", "Enter a number."], ["abc", number("abc")], ["1", "Must be between -0.999 and 0.999."], ["-2", "Must be between -0.999 and 0.999."],
  ["1e999", "“1e999” is too large."]]) {
  choose("mvRho", "0.5"); await runMV();
  choose("mvRho", typed);
  const before = said($("mvRho")), text = await runMV(), saved = await session();
  choose("mvRho", "0.5"); await load(saved);
  chk(`mvRho = ${JSON.stringify(typed)}: no results, the reason, and the same after loading`, before === message && text.includes(`Within-study correlation ρ: ${message}`)
    && screenText("results") === "" && $("exportReportHTML").disabled && saved.mv.rho === typed && $("mvRho").value === typed && said($("mvRho")) === message,
    `${before} / ${text} / saved ${JSON.stringify(saved.mv.rho)} / ${$("mvRho").value}`);
}
choose("mvRho", "0.8"); await runMV();
const at8 = screenText("results");
choose("mvRho", "0,8"); await runMV();
chk("mvRho = 0,8 is 0.8", screenText("results") === at8 && (await reports()).every(([, t]) => t.match(RHO)?.[1] === "0.8"), (await reports())[0][1].match(RHO)?.[0]);
// Three outcomes cannot all correlate by -0.5 or less
removeTag("mvModTags", "x");
const three = [1, 2, 3, 4, 5].flatMap(s => ["a", "b", "c"].map((o, j) => [`S${s}`, o, (s + j) % 4 / 10 + 0.1, 0.02 + s / 100]));
fillMV(three);
choose("mvRho", "-0.6");
let text = await runMV();
const limit = "Must be greater than -1/2: a study has 3 outcomes, and they cannot all correlate by -0.6.";
chk("ρ below what three outcomes allow: no results, and why", text.includes(limit) && said($("mvRho")) === limit && $("exportReportHTML").disabled, `${text} / ${said($("mvRho"))}`);
choose("mvRho", "-0.4"); text = await runMV();
chk("... and results just above it", !said($("mvRho")) && screenText("results") !== "" && !$("exportReportHTML").disabled, text);
// One outcome per study: ρ is not used, whatever the field says
fillMV([["S1", "a", .1, .02], ["S2", "a", .3, .03], ["S3", "b", .2, .02], ["S4", "b", .4, .05], ["S5", "a", .2, .04], ["S6", "b", .1, .03]]);
for (const typed of ["0.5", "abc"]) {
  choose("mvRho", typed);
  text = await runMV();
  const texts = await reports();
  chk(`one outcome per study, ρ = ${typed}: results, and the reports name no ρ`, screenText("results") !== "" && text.includes("ρ is not used") && texts.every(([, t]) => !RHO.test(t)),
    `${text} / ${texts.map(([, t]) => t.match(RHO)?.[0])}`);
}
// The same outcome twice in a study adds nothing: only the first row is used, and ρ is judged by the different outcomes
const two = [1, 2, 3, 4, 5, 6].flatMap(s => [[`S${s}`, "a", s % 4 / 10 + 0.1, 0.02 + s / 100], [`S${s}`, "b", s % 3 / 10, 0.03 + s / 100]]);
fillMV(two);
choose("mvRho", "-0.6"); text = await runMV();
const once = screenText("results");
fillMV([...two, ["S1", "b", 0.9, 0.05]]);
text = await runMV();
const twice = screenText("results");
chk("a repeated outcome does not lower the limit of ρ: the results are those without it", !said($("mvRho")) && once !== "" && twice.endsWith(once) && twice.includes('duplicate outcome_id="b"'), `${said($("mvRho"))} | ${text} | ${twice.slice(0, 200)}`);
fillMV([["S1", "a", .1, .02], ["S1", "a", .9, .05], ["S2", "a", .3, .03], ["S3", "b", .2, .02], ["S4", "b", .4, .05], ["S5", "a", .2, .04], ["S6", "b", .1, .03]]);
for (const typed of ["0.5", "abc"]) {
  choose("mvRho", typed);
  text = await runMV();
  const shown = screenText("results") !== "", texts = shown ? await reports() : [];
  chk(`only one study has two rows, of the same outcome, ρ = ${typed}: results, and no ρ in the reports`, shown && text.includes("ρ is not used") && texts.every(([, t]) => !RHO.test(t)),
    `${text} / ${texts.map(([, t]) => t.match(RHO)?.[0])}`);
}
// The limit of ρ is written exactly
fillMV([1, 2, 3, 4].flatMap(s => ["a", "b", "c", "d", "e", "f", "g"].map((o, j) => [`S${s}`, o, (s * 3 + j) % 5 / 10, 0.02 + (s + j) % 3 / 100])));
choose("mvRho", "-0.1668"); await runMV();
chk("the limit for seven outcomes is -1/6", said($("mvRho")) === "Must be greater than -1/6: a study has 7 outcomes, and they cannot all correlate by -0.1668.", said($("mvRho")));
choose("mvRho", "-0.1666"); await runMV();
chk("... and ρ just above it is used", !said($("mvRho")) && screenText("results") !== "", said($("mvRho")));
choose("mvRho", "0.5");
$("modeStandard").click();

// ── Ways to type a number ────────────────────────────────────────────────────
console.log("--- Ways to type a number ---");
fill("OR", bcg);
const unclear = (typed, a, b) => `“${typed}” is not clear: type ${a} or ${b} with a point.`;
for (const [id, typed, message] of [["fsnTrivial", "1,000", unclear("1,000", "1000", "1.000")], ["bayesMu0", "-2,500", unclear("-2,500", "-2500", "-2.500")],
  ["bayesSigmaMu", "+12,345", unclear("+12,345", "+12345", "+12.345")], ["bayesSigmaTau", "100,000", unclear("100,000", "100000", "100.000")],
  ["bayesMu0", "−1,000", unclear("−1,000", "−1000", "−1.000")], ["bayesMu0", "1.000,5", number("1.000,5")], ["bayesMu0", "1,000,000", number("1,000,000")]]) {
  const good = $(id).value;
  choose(id, typed);
  chk(`${id} = ${JSON.stringify(typed)} is refused`, said($(id)) === message && $(id).value === typed, said($(id)));
  choose(id, good);
}
for (const [id, typed] of [["bayesMu0", "0,005"], ["bayesMu0", "-0,500"], ["bayesMu0", "1,25"], ["bayesMu0", "1,0000"], ["bayesMu0", "1000,000"], ["bayesMu0", "−0,3"], ["bayesSigmaTau", "5e−1"]]) {
  const good = $(id).value;
  choose(id, typed);
  chk(`${id} = ${JSON.stringify(typed)} is accepted`, !said($(id)), said($(id)));
  choose(id, good);
}
choose("bayesMu0", "-0.3"); await run();
const minus = screenText("bayesSummary");
choose("bayesMu0", "−0.3"); await run();
chk("a real minus sign is a minus sign", screenText("bayesSummary") === minus && minus.includes("N(-0.3,"), screenText("bayesSummary").slice(0, 200));
choose("bayesMu0", "0");
choose("selPreset", "custom"); choose("selCuts", "0.05, 1"); choose("selWeights", "1, 0.5"); await run();
const plainLists = screenText("selectionModelPanel");
choose("selCuts", "5e−2, 1"); choose("selWeights", "1, 5e−1"); await run();
chk("... also in the cutpoints and weights", !said($("selCuts")) && !said($("selWeights")) && screenText("selectionModelPanel") === plainLists, `${said($("selCuts"))} ${said($("selWeights"))}`);
$("resetAdvanced").click();
addModerator("ablat", REF.bcg.ablat); await run();
const rows = [...document.querySelectorAll("#regressionPanel .contrast-weight")];
const contrasted = values => { values.forEach((v, i) => type(rows[i], v)); document.querySelector("#regressionPanel .contrast-test-btn").click(); return document.querySelector("#regressionPanel .contrast-result").textContent.replace(/\s+/g, " ").trim(); };
const negative = contrasted(["1", "-1"]);
chk("... and in the contrast weights", /\d\.\d/.test(negative) && contrasted(["1", "−1"]) === negative, negative);
$("modTags").querySelector("button").click();

// The notes on changed choices read as sentences
fill("OR", bcg);
$("useTrimFill").checked = true; $("useTrimFill").dispatchEvent(new window.Event("change", { bubbles: true }));
choose("tauMethod", "GLMM");
chk("GLMM: the note on trim-and-fill", note() === "Trim & Fill is not available with a GLMM, so it is now off.", note());
choose("tauMethod", "REML");

// The fail-safe N has no direction: it changed no number
const { HELP } = await import("../../ui/help.js"), { GUIDE } = await import("../../ui/guide.js");
const topic = GUIDE.flatMap(group => group.topics ?? group).find(t => t.id === "guide-fsn");
chk("no setting for the direction of the fail-safe N, and the help does not name one", !$("fsnDirection") && !/Direction/.test($("fsnTrivial").closest(".settings-section").textContent + HELP["bias.fsn"].body)
  && /direction of the effect does not matter/.test(topic.body.replace(/\s+/g, " ")));

// ── Session files with values that cannot be used ────────────────────────────
console.log("--- Session files ---");
fill("OR", bcg);
const good = await session();
const SELECTS = ["tauMethod", "ciMethod", "ciLevel", "cumulativeOrder", "tfEstimator", "selMode", "selPreset", "selSides", "selWeightFn",
  "selDirection", "mccMethod", "threeLevelMethod", "clusterCorrection"];
const blank = () => [...SELECTS, "effectType", "rveWeighting", "mvStruct", "mvMethod", "mvCiMethod", "mvSlopes", "netMeasure", "netData", "netMethod", "netCiMethod", "netReference", "netDirection", "netFunnelComparisons"].filter(id => $(id).selectedIndex < 0);
for (const [label, value] of [["a value that the list lacks", "nothing like this"], ["quotes", 'x"]'], ["the name of a built-in", "constructor"], ["null", null], ["an array", ["95"]]]) {
  const file = structuredClone(good);
  [...SELECTS, "rveMode"].forEach(k => { file.settings[k] = value; });
  file.mv = { ...file.mv, struct: value, method: value, ciMethod: value, slopes: value };
  file.network = { ...file.network, measure: value, data: value, method: value, ciMethod: value, direction: value, funnelComparisons: value };
  $("csvWarning").style.display = "none";
  await load(file);
  const warning = $("csvWarning").style.display === "block" ? screenText("csvWarning") : "";
  const wrong = SELECTS.filter(id => $(id).value !== ([...$(id).options].find(o => o.defaultSelected)?.value ?? $(id).options[0].value));
  chk(`session with ${label} for every choice: the defaults, and a message`, !blank().length && !wrong.length
    && ["τ² method", "confidence level", "selection model preset", "RVE weighting", "multivariate Ψ structure", "multivariate slopes", "network measure", "network data", "network τ² method", "network CI method", "network direction (which values are better)", "comparisons of the funnel plot"].every(n => warning.includes(n)),
    `blank ${blank()}, not default ${wrong}, "${warning}"`);
}
{
  // The name of the reference treatment is any text; what is no text is reported
  $("csvWarning").style.display = "none";
  await load({ ...good, network: { ...good.network, reference: ["x"] } });
  chk("session with a reference treatment that is no text: the first one, and a message", $("netReference").value === "" && screenText("csvWarning").includes("network reference treatment"), screenText("csvWarning"));
}
const older = structuredClone(good);
Object.assign(older.settings, { fsnDirection: "negative", fsnTrivial: "0.2" });
$("csvWarning").style.display = "none";
await load(older);
chk("session with the direction of the fail-safe N, which older versions had: loaded without a message", $("csvWarning").style.display === "none" && $("fsnTrivial").value === "0.2"
  && !("fsnDirection" in (await session()).settings), screenText("csvWarning"));
const typed = structuredClone(good);
Object.assign(typed.settings, { useTrimFill: "yes", useTFAdjusted: 1, bayesMu0: null, bayesSigmaMu: ["1"], bayesSigmaTau: {}, fsnTrivial: true, selCuts: null, selWeights: 3.5, rveRho: 1.5 });
$("csvWarning").style.display = "none";
await load(typed);
let warning = screenText("csvWarning");
chk("session with values of the wrong kind: the defaults, and a message", !$("useTrimFill").checked && !$("useTFAdjusted").checked && $("bayesMu0").value === "0"
  && $("bayesSigmaMu").value === "1" && $("fsnTrivial").value === "0.1" && $("selCuts").value === $("selCuts").defaultValue && $("rveRho").value === "0.8"
  && ["trim and fill", "adjusted estimate", "prior mean μ₀", "prior SD of μ", "prior SD of τ", "Orwin threshold", "p-value cutpoints", "RVE ρ"].every(n => warning.includes(n)), warning);
const numbers = structuredClone(good);
Object.assign(numbers.settings, { bayesMu0: 0.25, fsnTrivial: 0.2, rveRho: 0.35, bayesSigmaMu: -1 });
$("csvWarning").style.display = "none";
await load(numbers);
chk("numbers in a session are shown as they are, also if they cannot be used", $("bayesMu0").value === "0.25" && $("fsnTrivial").value === "0.2" && $("rveRho").value === "0.35"
  && $("bayesSigmaMu").value === "-1" && said($("bayesSigmaMu")) === "Must be 0.01 or more." && $("csvWarning").style.display === "none", `${$("bayesMu0").value} ${said($("bayesSigmaMu"))} ${screenText("csvWarning")}`);
const lists = structuredClone(good);
Object.assign(lists.settings, { selPreset: "custom", selCuts: "", selWeights: "" });
await load(lists);
chk("empty cutpoints and weights stay empty", $("selCuts").value === "" && $("selWeights").value === "" && !!said($("selCuts")));
const mods = structuredClone(good);
mods.moderators = [{ name: "x", type: "continuous", transform: "cubic" }, { name: "y", type: "other" }];
$("csvWarning").style.display = "none";
await load(mods);
warning = screenText("csvWarning");
chk("a moderator of an unknown kind or form is reported", warning.includes("form of moderator “x”") && warning.includes("moderator “y”") && $("modTags").textContent.includes("x"), warning);
for (const [label, change] of [["settings that are text", { settings: "abc" }], ["settings that are null", { settings: null }], ["moderators that are text", { moderators: "x" }],
  ["a study that is null", { studies: [null] }], ["an unknown effect type", { settings: { ...good.settings, effectType: "XX" } }], ["no readable effect type", { settings: { ...good.settings, effectType: null } }],
  ["a built-in name as effect type", { settings: { ...good.settings, effectType: "constructor" } }],
  ["network that is text", { network: "abc" }], ["network rows that are text", { network: { rows: "abc" } }], ["a network row that is null", { network: { rows: [null] } }], ["a network cell that is an object", { network: { rows: [{ study: { toString: 1 } }] } }],
  ["reported effects that are text", { network: { effects: "abc" } }], ["a reported effect that is null", { network: { effects: [null] } }], ["a cell of a reported effect that is an object", { network: { effects: [{ se: { toString: 1 } }] } }],
  // Parts further down: loading stopped halfway, after the old data were gone, or dropped data in silence
  ["mv that is text", { mv: "abc" }], ["mv that is a list", { mv: [1] }], ["MV rows that are text", { mv: { rows: "abc" } }], ["an MV row that is null", { mv: { rows: [null] } }],
  ["MV moderator values that are null", { mv: { moderators: ["x"], rows: [{ study_id: "S1", mods: null }] } }], ["an MV cell that is an object", { mv: { rows: [{ study_id: { toString: 1 } }] } }],
  ["an MV moderator name that is an object", { mv: { moderators: [{ toString: 1 }] } }], ["a cell of a study that is an object", { studies: [{ study: "A", inputs: { a: { toString: 1 } } }] }],
  ["a study name that is an object", { studies: [{ study: { toString: 1 } }] }], ["inputs that are text", { studies: [{ study: "A", inputs: "abc" }] }],
  ["moderator values of a study that are text", { studies: [{ study: "A", moderators: "abc" }] }], ["a moderator without a name", { moderators: [{ type: "continuous" }] }],
  ["a moderator name that is an object", { moderators: [{ name: { toString: 1 }, type: "continuous" }] }], ["a scale moderator name that is a number", { scaleModerators: [{ name: 5, type: "continuous" }] }],
  ["an interaction of names that are objects", { interactions: [{ termA: { toString: 1 }, termB: "b" }] }], ["a risk-of-bias domain that is an object", { rob: { domains: [{ toString: 1 }] } }],
  ["risk-of-bias ratings that are text", { rob: { domains: ["d"], data: "abc" } }], ["risk-of-bias ratings of a study that are text", { rob: { domains: ["d"], data: { A: "abc" } } }]]) {
  $("csvWarning").style.display = "none";
  const shown = () => JSON.stringify([...document.querySelectorAll("#inputTable input, #mvTableBody input, #netTableBody input")].map(i => i.value)), before = shown();
  await load({ ...good, ...change });
  chk(`session with ${label}: refused, and nothing changes`, screenText("csvWarning").startsWith("Session file cannot be read") && shown() === before,
    `${screenText("csvWarning")} | table ${shown() === before ? "unchanged" : "changed"}`);
}
const odd = structuredClone(good);
odd.settings.rveRho = { toString: 1 };
odd.rob = { domains: ["d"], data: { T1: { d: "Low" }, T2: { d: "terrible" } } };
$("csvWarning").style.display = "none";
await load(odd);
const menus = [...document.querySelectorAll("#robDataGrid select")];
chk("an object for RVE ρ and a rating that the menu lacks: the defaults, and a message", $("rveRho").value === "0.8" && menus.length === bcg.length && menus.every(m => m.selectedIndex >= 0)
  && menus[0].value === "Low" && menus[1].value === "" && ["RVE ρ", "risk-of-bias ratings"].every(n => screenText("csvWarning").includes(n)), `${menus.length} menus, ${screenText("csvWarning")}`);

}

finish(`tests of settings that cannot be used${PART ? `, part ${PART}` : ""}`);
