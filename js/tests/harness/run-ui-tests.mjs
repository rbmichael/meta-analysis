// =============================================================================
// run-ui-tests.mjs — loads index.html and ui.js in jsdom and clicks through runs
//
//   node js/tests/harness/run-ui-tests.mjs             (also part of run_tests.mjs, as its own process)
//
// Tests what a second run leaves behind from the first: results of other data must not stay on
// screen or reach the report. The table is filled with the example data of the effect type.
// =============================================================================
import { $, until, choose, cell, fill, run, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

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
$("fsnDirection").value = "positive";
await run();
chk("fail-safe N settings in the report", (await report()).includes("trivial = 0.2, dir = positive"));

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
chk("no limits: shown as infinite", screenText("results").includes("95% CI [−∞, ∞]"), screenText("results").slice(0, 300));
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

finish("user interface tests");
