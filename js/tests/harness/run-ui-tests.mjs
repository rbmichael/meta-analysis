// =============================================================================
// run-ui-tests.mjs — loads index.html and ui.js in jsdom and clicks through runs
//
//   node js/tests/harness/run-ui-tests.mjs             (also part of run_tests.mjs, as its own process)
//
// Tests what a second run leaves behind from the first: results of other data must not stay on
// screen or reach the report. The table is filled with the example data of the effect type.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, until, choose, cell, modCell, fill, addModerator, removeTag, run, report, reportPlots, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

const gosh = async () => { $("goshRun").click(); await until("GOSH", () => $("goshPlotBlock").style.display !== "none"); };
const goshShown = () => $("goshPlotBlock").style.display !== "none" && $("goshInfo").innerHTML !== "";

console.log("--- GOSH ---");
fill("SMD");
await run();
chk("not in the report before it is computed", !(await report()).includes("(GOSH) plot, k = "));
await gosh();
chk("in the report once computed", (await report()).includes("(GOSH) plot, k = "));
choose("ciLevel", "90");
await run();
chk("kept when only the CI level changes", goshShown() && (await report()).includes("(GOSH) plot, k = "));
const old = cell(1, 1).value;
cell(1, 1).value = String(Number(old) * 1.5);
await run();
chk("removed when a study changes", !goshShown() && !$("goshEmptyState").hidden && !(await report()).includes("(GOSH) plot, k = "));
const k = $("inputTable").rows.length - 1;
$("inputTable").rows[1].remove();
await gosh();
chk("uses the analysed studies, not later edits of the table", $("goshInfo").textContent.includes(`${k} studies`));
fill("OR");
await run();
chk("removed when the effect type changes", !goshShown() && !(await report()).includes("(GOSH) plot, k = "));

console.log("--- Settings ---");
$("fsnTrivial").value = "0.2";
await run();
chk("the threshold of the fail-safe N in the report", (await report()).includes("Fail-safe N (Orwin, trivial = 0.2):"));

console.log("--- Plots ---");
chk("L'Abbé plot in the report for OR", (await report()).includes("Abbé plot of event rates"));
fill("SMD");
await run();
chk("no L'Abbé plot in the report for SMD after OR", !(await report()).includes("Abbé plot of event rates"));

console.log("--- GLMM: a run that fails leaves nothing of the run before ---");
const table = (rows, groups = () => "") => rows.map((r, i) => [`S${i + 1}`, ...r, groups(i), ""]);
const good = table([[1, 20, 3, 17], [2, 30, 5, 25], [6, 30, 2, 28], [4, 30, 9, 21]]);
const exports = () => ["exportReportHTML", "exportReportPDF", "exportReportDOCX"].filter(id => !$(id).disabled);
const left = () => [exports().length && "export buttons", $("results").textContent && "pooled result", $("forestSection").style.display !== "none" && "forest plot",
  [...document.querySelectorAll(".results-section")].some(el => el.style.display !== "none") && "result sections"].filter(Boolean).join();
for (const [label, type, rows, message] of [
  ["no events in one group of any study", "OR", table([[0, 20, 3, 17], [0, 30, 5, 25]]), "The estimate is infinite"],
  ["no events in any study of proportions", "PLO", table([[0, 20], [0, 30]]), "The estimate is infinite"],
  ["one study with information", "OR", table([[1, 20, 3, 17], [0, 30, 0, 30]]), "at least 2 studies with information"],
  ["one study", "IR", table([[3, 120]]), "at least 2 studies with information"],
  ["no study with information", "IRR", table([[0, 20, 0, 20], [0, 30, 0, 30]]), "at least 2 studies with information"],
  ["counts that are not whole numbers", "OR", table([[1.5, 20, 3, 17], [2, 30, 5, 25]]), "requires whole numbers"],
]) {
  fill("OR", good);
  choose("tauMethod", "GLMM");
  await run();
  const before = !!$("results").textContent && exports().length === 3;
  fill(type, rows);
  await run();
  chk(`${label}: the error is shown and the old results are gone`, before && $("tauMethod").value === "GLMM" && !left() && !$("inputStaleBadge").hidden
    && [screenText("inputStaleBadge"), screenText("outputPlaceholder")].every(t => t.startsWith("Error: ") && t.includes(message)), `${left()} | ${screenText("inputStaleBadge")}`);
}

console.log("--- GLMM: without an estimate, or without a limit ---");
const invalid = /NaN|undefined|\[object|Infinity/;
const bad = async () => {
  const plots = [...document.querySelectorAll("#outputSection svg")].filter(s => !s.closest("[style*=none]")).map(s => s.outerHTML).join("");
  const texts = { screen: $("results").textContent + plots, HTML: await report(), Word: await wordText() };
  return Object.entries(texts).flatMap(([name, t]) => invalid.test(t) ? [`${name}: ${t.slice(Math.max(0, t.search(invalid) - 60), t.search(invalid) + 40)}`] : []).join("; ");
};
const arrow = /P-uniform plot \(van Assen et al\., 2015\)(?: \|)+ Note\. Arrow = no limit on that side\./;
const proportions = rows => table(rows, i => "ab"[i % 2]);
choose("ciLevel", "95");
choose("ciMethod", "PL");
fill("PLO", proportions([[0, 500], [500, 500], [0, 500]]));
await run();
const notConverged = "The generalized linear mixed model did not converge: the estimate of τ² kept growing, so the data do not determine it. There is no pooled result.";
chk("not converged: said on screen, with no numbers", screenText("results").includes(notConverged) && screenText("results").includes("95% CI [—, —]") && screenText("studyTable").includes("Pooled (GLMM) — — — —"), screenText("results").slice(0, 300));
chk("  and in both reports", [htmlText(await report()), await wordText()].every(t => t.includes(notConverged)));
chk("  without invalid text", !await bad(), await bad());
chk("  the Run button is free again", !$("run").disabled);

// Proportions so different that the profile likelihood interval has no limits
fill("PLO", proportions([[0, 20], [0, 25], [25, 25], [30, 30], [1, 20]]));
await run();
chk("no limits: shown as infinite", screenText("results").includes("95% CI [-∞, ∞]"), screenText("results").slice(0, 300));
chk("  without invalid text", !await bad(), await bad());
chk("p-uniform arrow: note on screen", !$("pUniformNote").hidden && screenText("pUniformNote") === "Arrow = no limit on that side.", screenText("pUniformNote"));
chk("  in the HTML report", arrow.test(htmlText(await report())));
chk("  in the Word report", arrow.test(await wordText()));
chk("note of the arrow below the forest plot", screenText("forestNote").startsWith("Arrow = no limit on that side."), screenText("forestNote"));
document.querySelector('.forest-pool-btn[data-display="FE"]').click();
chk("  not when it shows the fixed effect", !screenText("forestNote").includes("Arrow") && !$("forestNote").hidden, screenText("forestNote"));
document.querySelector('.forest-pool-btn[data-display="RE"]').click();
choose("ciMethod", "normal");
await run();
chk("no arrow note when the interval has limits", $("pUniformNote").hidden && !arrow.test(htmlText(await report())) && !arrow.test(await wordText()), screenText("pUniformNote"));

console.log("--- GLMM: other parts of the page ---");
// 31 studies, so that the forest plot has pages; the last has no events at all
fill("OR", table(Array.from({ length: 31 }, (_, i) => i < 30 ? [1 + i % 4, 40, 3 + i % 5, 40] : [0, 40, 0, 40])));
await run();
chk("pages of the forest plot: studies in the pooled estimate", screenText("forestNav").includes("Pooled estimate includes 30 of 31 studies"), screenText("forestNav"));
const goshNote = "This analysis has no GLMM version. It uses inverse-variance pooling, with a continuity correction where needed.";
fill("OR", good);
await run();
await gosh();
chk("GOSH says that it is not a GLMM", screenText("goshInfo").includes(goshNote), screenText("goshInfo"));
choose("tauMethod", "REML");
await run();
chk("  no longer after a run with another method, which keeps the plot", goshShown() && !screenText("goshInfo").includes("GLMM"), screenText("goshInfo"));
choose("tauMethod", "GLMM");
await run();
chk("  and again with the GLMM", goshShown() && screenText("goshInfo").includes(goshNote), screenText("goshInfo"));

console.log("--- Trim-and-fill switched off by a method that has none ---");
const tfState = () => [$("useTrimFill").checked, $("useTFAdjusted").checked, $("useTFAdjusted").disabled, $("advancedBadge").style.display !== "none"].join();
const tick = id => { if (!$(id).checked) $(id).click(); };
$("resetAdvanced").click();
fill("OR", good);
for (const method of ["MH", "Peto", "GLMM"]) {
  choose("tauMethod", "REML");
  tick("useTrimFill"); tick("useTFAdjusted");
  const before = tfState();
  choose("tauMethod", method);
  chk(`${method}: both boxes are off, and Settings is no longer marked as customized`, before === "true,true,false,true" && tfState() === "false,false,true,false", `${before} → ${tfState()}`);
  choose("tauMethod", "REML");
  chk("  and after leaving it, the adjusted estimate needs trim-and-fill first", tfState() === "false,false,true,false", tfState());
}

console.log("--- Trim-and-fill without a result ---");
// metafor 5.2-1 stops with an error in the four cases without a result, trimfill(rma(yi, vi, method), estimator), and gives k0 = 3 and 0.0734 in the last
const noResult = (est, why) => `Trim-and-fill with the ${est} estimator has no result for these data: ${why}.`;
const small6 = [[-0.1, 0.3, 0.1, 0.9, 1.4, 0.5], [0.04, 0.09, 0.0225, 0.36, 0.64, 0.16]];
for (const [label, method, est, [y, v], text] of [
  ["a negative number under the root", "DL", "Q0", small6, noResult("Q0", "the formula of Q0 needs the square root of a negative number")],
  ["k₀ that does not settle", "HE", "L0", [[-1.0340778, -0.63690444, -1.13161, -1.4925267, -0.082910348, -0.59035253, -0.66603524, 0.089428228, 0.22271126, -0.076200492],
    [0.76352, 0.621548, 0.240341, 0.596361, 0.0127756, 0.164069, 0.187359, 0.0112783, 0.0117237, 0.0160817]], noResult("L0", "its number of missing studies, k₀, keeps changing and does not settle")],
  ["R0 without effects on one side", "DL", "R0", [[0, 0, 0], [0.0204072, 0.071698, 0.096811]], noResult("R0", "R0 needs effects on both sides of the centre, and one side has none")],
  ["2 studies", "DL", "L0", [[0.1, 0.5], [0.02, 0.09]], noResult("L0", "it needs at least 3 studies")],
  ["with a result", "DL", "L0", small6, ""],
]) {
  fill("GENERIC", y.map((yi, i) => [`S${i + 1}`, yi, v[i], "", ""]));
  choose("tauMethod", method);
  if ($("useTrimFill").checked) $("useTrimFill").click();
  await run();
  await report();                                                         // also draws the funnel plot
  const pooled = screenText("results"), points = () => $("funnelPlot").querySelectorAll("circle, path, polygon").length, before = points();
  tick("useTrimFill"); tick("useTFAdjusted"); choose("tfEstimator", est);
  await run();
  const html = await report(), line = screenText("pubBiasStats").match(/Trim & Fill:.*?(?=Additional regression)/)?.[0] ?? "", texts = [htmlText(html), await wordText()];
  if (text) {
    chk(`${label}: the reason on screen, without k₀ or an adjusted estimate`, line.includes(text) && !/k₀ =|adjusted/.test(line), line);
    chk("  the pooled results are as without trim-and-fill, and no study is added to the table or the funnel plot", screenText("results") === pooled && !$("studyTable").querySelector(".imputed-row") && before > 0 && points() === before, `${points()} ${before} ${screenText("results")}`);
    chk("  the same reason in both reports, and no number", texts.every(t => t.includes(`Trim & Fill: ${text}`) && !/filled\)|imputed|trim-and-fill adjusted/.test(t)), texts.map(t => t.match(/Trim & Fill:.{0,200}/)?.[0]).join(" / "));
  } else {
    chk(`${label}: k₀ and the adjusted estimate`, line.includes("k₀ = 3 (L0 estimator), adjusted RE = 0.073") && screenText("results").includes("RE (adjusted): 0.073") && $("studyTable").querySelectorAll(".imputed-row").length === 3 && points() > before, line);
    chk("  and in both reports", texts.every(t => t.includes("ON (L0 estimator, 3 filled)") && /trim-and-fill adjusted\) \| 0\.073/.test(t) && !t.includes("no result for these data")));
  }
}
$("resetAdvanced").click();
choose("tauMethod", "REML");

console.log("--- GLMM meta-regression: without numbers ---");
// Data of crosscheck_glmm_reg.json, written by scripts/crosscheck_glmm_reg.R, which also says which coefficients are infinite
const REG = JSON.parse(readFileSync(new URL("../crosscheck_glmm_reg.json", import.meta.url)));
const typeData = (type, data, cluster = () => "") => { const cols = Object.values(data); fill(type, cols[0].map((_, i) => [`S${i + 1}`, ...cols.map(v => v[i]), "", cluster(i)])); };
const typeMod = (name, values, how = "linear") => { $("modType").value = how; addModerator(name, values.map(v => v ?? "")); $("modType").value = "linear"; };
const clearMods = () => { for (const id of ["modTags", "scaleModTags"]) for (let b; (b = $(id).querySelector("button"));) b.click(); };
const panel = () => screenText("regressionPanel"), shownBlock = id => $(id).style.display !== "none";
const sectionOf = (t, heading) => { const at = t.indexOf(`${heading} |`); return at < 0 ? "" : t.slice(at); };
// Only the reason, on screen and in the reports, and nothing that works with the numbers: also not after the plot style changes
const onlyReason = async (label, text, studies = "") => {
  const all = `⚠ ${text}`, wanted = `Meta-Regression? ${all}${studies ? `${/no usable value/.test(studies) ? "⚠" : "ℹ"} ${studies}` : ""}`;
  chk(`${label}: only the reason on screen`, shownBlock("regressionSection") && panel() === wanted, panel());
  chk("  no bubble plot, permutation test, contrast or covariance matrix", !$("bubblePlots").innerHTML && !shownBlock("permSection") && !$("regressionPanel").querySelector("table, input, .vcov-download-btn"));
  choose("plotTheme", "bw"); choose("plotTheme", "default");
  $("permRunBtn").click();
  chk("  nor after a change of the plot style, and no test starts", !$("bubblePlots").innerHTML && !$("permResults").textContent && !shownBlock("permProgress"));
  const html = await report(), texts = [htmlText(html), await wordText()];
  chk("  the same reason in both reports, without numbers or plots", texts.every(t => { const s = sectionOf(t, "Meta-Regression"); return s.startsWith(`Meta-Regression | ${all}`) && s.includes(studies) && !s.includes("Predictor"); }) && !html.includes("Bubble Plot"),
    texts.map(t => sectionOf(t, "Meta-Regression").slice(0, 200)).join(" // "));
  chk("  the pooled result is there, and nothing invalid", screenText("results").includes("(GLMM)") && !invalid.test($("results").textContent + panel()) && !await bad(), await bad());
};
choose("ciLevel", "95"); choose("ciMethod", "normal"); choose("tauMethod", "GLMM");
const LACK = "have no events, or all have only events, in the same group (group 1 or group 2)";
const infiniteOf = (type, name) => REG.separated.find(r => r.type === type && r.name === name);
const end = REG.unbounded[0], apart = infiniteOf("OR", "no events in one group of a category");
typeData(end.type, end.data); choose("tauMethod", "GLMM");
typeMod("dose", end.mods.dose);
await run();
await onlyReason("no convergence", "The generalized linear mixed model did not converge: the estimate of τ² kept growing, so the data do not determine it. There is no regression result.");
chk("  the message that passes names the regression", $("convergenceToast").textContent.includes("GLMM meta-regression"), $("convergenceToast").textContent);
clearMods();
typeData(apart.type, apart.data); choose("tauMethod", "GLMM");
typeMod("<i>arm</i>", apart.mods.group, "categorical");
await run();
await onlyReason("infinite coefficient, and a name that is not HTML", `No finite estimate for ${apart.infinite.join().replace("group", "<i>arm</i>")}: the further this coefficient moves from 0, with the others adjusted, the fit to the numbers of events never gets worse. `
  + `This happens, for example, when all studies of a category ${LACK}. Combine categories, or leave the moderator out. If that category is the reference category, the coefficients of all the other categories are named.`);
apart.mods.group.forEach((_, i) => { modCell(i + 1, "<i>arm</i>").value = i ? "" : "a"; });
await run();
await onlyReason("too few studies", "Too few studies for the meta-regression: 1 can be used, and 1 coefficient needs at least 2.", "6 studies left out of the regression, because they have no usable value for a moderator.");
clearMods();
typeMod("dose", [1, 2, 2, 2, 2, 2, 2], "rcs3");
await run();
await onlyReason("a spline without enough values", "The studies used have too few different values of dose for a spline with 3 knots, or too many of them share one value. Use a linear term.");
choose("tauMethod", "REML");
const SPLINE = "⚠ The studies used have too few different values of dose for a spline with 3 knots, or too many of them share one value. Use a linear term.";
for (const [name, heading] of [["another method", "Meta-Regression"], ["location-scale model", "Location-Scale Model"]]) {
  if (heading !== "Meta-Regression") addModerator("size", [3, 1, 2, 5, 4, 7, 6], "scaleMod");
  await run();
  chk(`${name}: a spline without enough values leaves the other results`, shownBlock("regressionSection") && panel().startsWith(heading) && panel().endsWith(SPLINE) && /SE = \d/.test(screenText("results")) && !$("exportReportHTML").disabled, panel());
  const texts = [htmlText(await report()), await wordText()];
  chk("  and both reports say why", texts.every(t => sectionOf(t, heading).startsWith(`${heading} | ${SPLINE}`)), texts.map(t => sectionOf(t, heading).slice(0, 200)).join(" // "));
}
clearMods();

console.log("--- GLMM meta-regression: what is shown with it ---");
const [fewer, two] = ["random, categorical, no information, missing", "bcg, latitude and allocation"].map(name => REG.rows.find(r => r.type === "OR" && r.name === name));
typeData("OR", fewer.data, i => `c${i % 5}`); choose("tauMethod", "GLMM");
typeMod("group", fewer.mods.group, "categorical");
await run();
const LEFT = "2 studies left out of the regression, because a study with no events, or only events, in both groups, or with an empty group, says nothing about the odds ratio. 1 study left out of the regression, because it has no usable value for a moderator.";
const CLUSTERS = "The regression does not use the clusters: a GLMM has no cluster-robust SE.";
chk("studies left out and studies without a value: two sentences", panel().includes(`⚠ ${LEFT}`) && !panel().includes("excluded from regression"), panel().slice(0, 700));
chk("clusters not used: said, without cluster-robust columns", panel().includes(`ℹ ${CLUSTERS}`) && !panel().includes("Rob."), panel().slice(0, 700));
typeData("OR", fewer.data); choose("tauMethod", "GLMM");
fewer.mods.group.forEach((v, i) => { modCell(i + 1, "group").value = v ?? "a"; });
await run();
chk("no such notes without clusters and with all values", !panel().includes("clusters") && panel().includes(`ℹ ${LEFT.split(". ")[0]}.`) && !panel().includes("no usable value"), panel().slice(0, 700));
clearMods();

typeData("OR", two.data); choose("tauMethod", "REML");
typeMod("latitude", two.mods.latitude);
const permutations = async () => { choose("permIter", "99"); $("permRunBtn").click(); await until("permutation test", () => $("permResults").textContent.includes("99 permutations")); };
const permuted = async () => [htmlText(await report()), await wordText()].map(t => t.includes("Permutation Test") || t.includes("99 permutations")).join();
await run();
await permutations();
chk("REML: the permutation test is in both reports", shownBlock("permSection") && await permuted() === "true,true");
const NOTE = " Larger markers = more precise studies (1/variance, with a minimum size). A GLMM does not give weights to studies.";
const bubbleNotes = () => [...$("bubblePlots").querySelectorAll("p.reg-note")].map(p => p.textContent), drawnBubbles = () => [...$("bubblePlots").querySelectorAll("svg")].map(s => s.innerHTML);
const WEIGHTED = "Line and band = the meta-regression and its confidence interval. Point area proportional to random-effects weight.";
chk("  the note of a bubble plot, also in the report", bubbleNotes().join() === WEIGHTED && drawnBubbles().length === 1 && htmlText(await report()).includes(WEIGHTED), bubbleNotes());
choose("tauMethod", "GLMM");
await run();
chk("GLMM: no permutation test, and the old result is gone, also from the reports", !shownBlock("permSection") && !$("permResults").textContent && await permuted() === "false,false");
chk("  nothing says that the regression uses inverse variance", !panel().includes("no GLMM version") && [htmlText(await report()), await wordText()].every(t => !sectionOf(t, "Meta-Regression").includes("no GLMM version")), panel());
const ONE = "Line and band = the GLMM meta-regression and its confidence interval." + NOTE;
const PARTIAL = "The points are partial residuals: the residual of each study plus the effect of this moderator. Line = the effect of this moderator in the GLMM, placed at the mean of the residuals; band = its confidence interval with the other moderators at their plain mean." + NOTE;
chk("  note below the bubble plot", bubbleNotes().join() === ONE, bubbleNotes());
typeMod("allocation", two.mods.allocation, "categorical");
await run();
chk("  with two moderators", bubbleNotes().join() === PARTIAL, bubbleNotes());
const plotBefore = drawnBubbles()[0];
choose("plotTheme", "bw");
const html = await report();
chk("  a change of the plot style redraws the plot, with its note", drawnBubbles().length === 1 && drawnBubbles()[0] !== plotBefore && bubbleNotes().join() === PARTIAL
  && reportPlots(html, "Bubble Plot — latitude")[0]?.textContent === $("bubblePlots").querySelector("svg").textContent && htmlText(html).includes(PARTIAL), bubbleNotes());
choose("plotTheme", "default");
addModerator("latitude", [], "scaleMod");
await run();
const LS = "This analysis has no GLMM version. It uses inverse-variance pooling with ML, with a continuity correction where needed.";
const LS_NOTE = "The points are partial residuals: the residual of each study plus the effect of this moderator. Line = the effect of this moderator, placed at the weighted mean of the residuals; band = its confidence interval with the other moderators at their weighted mean. Point area proportional to 1/(variance + mean τ²).";
chk("  a location-scale model stays inverse variance: its own notes", panel().includes(LS) && bubbleNotes().join() === LS_NOTE && !shownBlock("permSection"), bubbleNotes());
chk("    also in the report", (t => t.includes(LS_NOTE) && !t.includes(PARTIAL))(htmlText(await report())));
removeTag("scaleModTags", "latitude"); removeTag("modTags", "allocation");
choose("tauMethod", "REML");
await run();
chk("  back to REML: the permutation test again, without a result", shownBlock("permSection") && !$("permResults").textContent && await permuted() === "false,false" && !panel().includes("GLMM") && bubbleNotes().join() === WEIGHTED, panel());
clearMods();

console.log("--- Data without an answer: the reason is on screen and in both reports ---");
{
  const V = [0.04, 0.09, 0.02, 0.05, 0.12, 0.03, 0.08, 0.015];
  const both = async text => { const html = htmlText(await report()), word = await wordText(); return html.includes(text) && word.includes(text); };
  fill("GENERIC", V.map((v, i) => [`S${i}`, 0.9, v, "ab"[i % 2], `c${i >> 1}`]));
  choose("tauMethod", "DL"); choose("ciMethod", "KH");
  await run();
  const NO_SPREAD = "The effects do not differ at all, so the Knapp-Hartung SE is 0", LINE = "all studies are exactly on the line";
  chk("equal effects, Knapp-Hartung: why there is no test", screenText("results").includes(NO_SPREAD) && await both(NO_SPREAD), screenText("results"));
  chk("equal effects: why Egger's test has no p-value", screenText("pubBiasStats").includes(LINE) && await both(LINE), screenText("pubBiasStats"));
  chk("equal effects: no influential studies", !/Influential|Hi-Cook|Hi-DFFITS/.test(screenText("influenceDiagTable")), screenText("influenceDiagTable"));
  chk("equal effects: the RVE estimate is not higher or lower", screenText("rveSummary").includes("RVE estimate is equal"), screenText("rveSummary"));
  chk("equal effects: the RVE says why it has no SE", screenText("rveSummary").includes("The SE cannot be determined"), screenText("rveSummary"));
  typeMod("dose", V.map((_, i) => (i * 7) % 5));
  await run();
  $("permRunBtn").click(); await until("permutation test", () => $("permResults").textContent);
  chk("equal effects: why there is no permutation test", $("permResults").textContent.includes("no test of its moderators"), $("permResults").textContent);
  clearMods();

  choose("ciMethod", "normal");
  fill("GENERIC", V.map((_, i) => [`S${i}`, i / 10, 0.04, "", ""]));
  await run();
  chk("equal SEs: why Egger's test has no line", screenText("pubBiasStats").includes("Egger: intercept (the same precision in all studies)") && await both("the same precision in all studies"), screenText("pubBiasStats"));
  fill("GENERIC", [["S1", 0.3, 0.04, "", ""], ["S2", 0.5, 0.09, "", ""]]);
  addModerator("dose", [1, 2], "scaleMod");
  await run();
  const SMALL = "2 studies have all moderator values, but at least 3 are required";
  chk("location-scale model with 2 studies: why there is none", screenText("regressionPanel").includes(SMALL) && await both(SMALL), screenText("regressionPanel"));
  removeTag("scaleModTags", "dose");

  choose("tauMethod", "DL"); choose("ciMethod", "KH");
  fill("GENERIC", [[0.5, 0.01], [0.5, 0.02], [0.5, 0.03], [0.52, 0.02]].map(([y, v], i) => [`S${i + 1}`, y, v, "", ""]));
  await run();
  const rows = [...$("sensitivityPanel").querySelectorAll(".sens-table tbody tr")].filter(r => /^S[1-4]$/.test(r.cells[0].textContent)), last = rows.find(r => r.cells[0].textContent === "S4");
  chk("leave-one-out: no test without S4, so no change of significance", rows.length === 4 && last.cells[6].textContent === "—" && !last.classList.contains("sens-sigchange"), last?.outerHTML);
  const looReport = htmlText(await report()).replace(/\s+/g, " ");
  chk("leave-one-out: nor in the report", looReport.includes("S4 | 0.500") && !looReport.includes("S4 *"), looReport.match(/.{40}S4 .{40}/g));

  choose("ciMethod", "normal");
  fill("OR", [[0, 10, 0, 12], [0, 20, 0, 15], [0, 30, 0, 30], [0, 9, 0, 11]].map((t, i) => [`T${i + 1}`, ...t, "", ""]));
  await run();
  const NO_EVENTS = "no events in any study";
  for (const name of ["Harbord", "Peters", "Deeks"]) chk(`four tables without events: why there is no ${name} test`, new RegExp(`${name}: \\w+ = — \\| p = — \\(${NO_EVENTS}\\)`).test(screenText("pubBiasStats")), screenText("pubBiasStats"));
  chk("four tables without events: the same in both reports", await both(NO_EVENTS));
  fill("GENERIC", [[-0.0342, 0.0346], [-0.6057, 0.0619], [0.6147, 0.0735], [-0.1663, 0.1958], [-0.4098, 0.1243], [0.2156, 0.034], [0.1701, 0.0178], [0.1009, 0.0922], [0.0829, 0.0359], [-0.3746, 0.0903], [0.3302, 0.0607], [0.1858, 0.0553]].map(([y, v], i) => [`S${i + 1}`, y, v, "", ""]));
  choose("selMode", "mle"); choose("selWeightFn", "halfnorm");
  await run();
  const LIMIT = "δ is at its lower limit: the model without selection fits best";
  chk("selection model with δ = 0: at its limit", screenText("selectionModelPanel").includes(LIMIT) && await both(LIMIT), screenText("selectionModelPanel"));
  choose("tauMethod", "REML");
}

finish("user interface tests");
