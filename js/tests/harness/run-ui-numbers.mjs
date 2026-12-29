// =============================================================================
// run-ui-numbers.mjs — numbers on screen and in the reports against R, through the real page
//
//   node js/tests/harness/run-ui-numbers.mjs           (also part of run_tests.mjs, as its own process)
//
// Data are typed into the table. Unless noted, they are the BCG trials (metadat::dat.bcg, odds ratios) and the expected
// values come from metafor 5.2-1; the R call is given with each test. Never copy an expected value from the app.
// Those of the generalized linear mixed model are read from crosscheck_glmm.json, written by scripts/crosscheck_glmm.R. Its meta-regression is in
// run-ui-glmm-regression.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, cell, modCell, modColumns, choose, fill, addModerator, removeTag, upload, run, download, report,
         screenText, htmlText, wordText, reportPlots, chk, finish } from "./ui-test-env.mjs";
import { HELP } from "../../ui/help.js";
import { GUIDE } from "../../ui/guide.js";

// d <- escalc("OR", ai=tpos, bi=tneg, ci=cpos, di=cneg, data=dat.bcg); columns: a, b, c, d, ablat, year
const BCG = [[4,119,11,128,44,1948], [6,300,29,274,55,1949], [3,228,11,209,42,1960], [62,13536,248,12619,52,1977], [33,5036,47,5761,13,1973],
  [180,1361,372,1079,44,1953], [8,2537,10,619,19,1973], [505,87886,499,87892,13,1980], [29,7470,45,7232,27,1968], [17,1699,65,1600,42,1961],
  [186,50448,141,27197,18,1974], [5,2493,3,2338,33,1969], [27,16886,29,17825,33,1976]];
const ablat = BCG.map(r => r[4]), year = BCG.map(r => r[5]);
const bcg = (cluster = () => "") => BCG.map((r, i) => [`Trial ${i + 1}`, ...r.slice(0, 4), "", cluster(i)]);
// Same text on screen and in both reports. Cells are separated by " | " in the reports, by spaces on screen.
const inReports = async (label, ...texts) => {
  const html = htmlText(await report()), word = await wordText();
  for (const t of texts) chk(`${label}: ${t}`, html.includes(t) && word.includes(t), `HTML ${html.includes(t)}, Word ${word.includes(t)}`);
};
const row = (id, first) => [...$(id).querySelectorAll("tr")].map(r => [...r.cells].map(c => c.textContent.replace(/\s+/g, " ").trim())).find(c => c[0] === first)?.join(" ");
const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, ""));
const level = l => choose("ciLevel", l);

console.log("--- Moderators read from their own column ---");
// rma(yi, vi, mods = ~ year, data = d): b = 0.0306, se = 0.0164
const YEAR = /^year 0\.031 0\.016 /;
fill("OR", bcg());
addModerator("ablat", ablat);
addModerator("year", year);
await run();
removeTag("modTags", "ablat");
chk("removing a moderator by its tag removes its column", modColumns().join() === "year", modColumns());
await run();
chk("  and the regression uses the remaining one", YEAR.test(row("regressionPanel", "year")), row("regressionPanel", "year"));
removeTag("modTags", "year");
addModerator("ablat", ablat, "scaleMod");
addModerator("year", year);
const saved = (await session()).studies[0].moderators;
chk("a scale moderator before it does not shift the saved values", saved.year === "1948", JSON.stringify(saved));
removeTag("scaleModTags", "ablat");
chk("removing a scale moderator removes its column", modColumns().join() === "year", modColumns());
await run();
chk("  and the regression uses the right column", YEAR.test(row("regressionPanel", "year")), row("regressionPanel", "year"));
addModerator("year", year, "scaleMod");
removeTag("scaleModTags", "year");
chk("a column that the regression still uses stays", modColumns().join() === "year" && modCell(1, "year").value === "1948", modColumns());

console.log("--- Contrast after a change of the CI level ---");
// predict(rma(yi, vi, mods = ~ ablat), newmods = 1, intercept = FALSE) = the coefficient, 95% CI
removeTag("modTags", "year");
addModerator("ablat", ablat);
await run();
level("90");
const contrast = $("regressionPanel").querySelector(".contrast-section");
contrast.querySelectorAll(".contrast-weight")[1].value = "1";
contrast.querySelector(".contrast-test-btn").click();
const shownContrast = contrast.querySelector(".contrast-result").textContent.replace(/\s+/g, " ");
chk("keeps the level of the run", shownContrast.includes("95% CI") && shownContrast.includes("[-0.044, -0.019]"), shownContrast);
level("95");
removeTag("modTags", "ablat");

console.log("--- RVE with ρ = 0 ---");
// robumeta: robu(yi ~ 1, data = d, studynum = rep(1:5, length.out = 13), var.eff.size = vi, rho = 0, small = FALSE), so CR1; with ρ = 0.8, τ² = 0.371
fill("OR", bcg(i => `c${i % 5}`));
choose("clusterCorrection", "CR1");
choose("rveRho", "0");
await run();
chk("is calculated with 0, not 0.8", screenText("rveSummary").includes("ρ = 0.000") && screenText("rveSummary").includes("τ² = 0.360") && screenText("rveSummary").includes("[0.356, 0.577]"), screenText("rveSummary"));
await inReports("report", "[0.356, 0.577]", "τ² (between-cluster) | 0.360");
chk("is saved as 0", (await session()).settings.rveRho === 0);
choose("rveRho", "0.8");

console.log("--- RVE, HIER: τ² is between clusters, ω² within clusters ---");
// robumeta: r <- robu(yi ~ 1, data = d, studynum = cl, var.eff.size = vi, modelweights = "HIER", small = FALSE); r$mod_info$tau.sq, r$mod_info$omega.sq.
// Its help page: tau.sq is the between-cluster and omega.sq the between-studies-within-cluster variance component. Eight clusters of three effects:
// first the clusters differ (the variance of their means is 1.14), then only the effects within a cluster
const NESTED = [
  ["between", (c, j) => [-1.2, -0.6, -0.1, 0.2, 0.5, 0.9, 1.4, 2.1][c] + [0.05, -0.02, -0.03][j], "1.113", "0.000", "[-0.493, 1.294]"],
  ["within", (c, j) => 0.4 + [-0.9, 0.1, 1.1][j] + (c % 2 ? -0.02 : 0.02), "0.000", "0.748", "[0.469, 0.505]"],
];
choose("rveWeighting", "hier");
for (const [where, effect, tau2, omega2, ci] of NESTED) {
  fill("GENERIC", Array.from({ length: 24 }, (_, i) => [`S${i + 1}`, effect(i / 3 | 0, i % 3).toFixed(2), [0.02, 0.03, 0.05][i % 3], "", `c${i / 3 | 0}`]));
  await run();
  const shownRve = screenText("rveSummary");
  chk(`effects that differ ${where} clusters: on screen`, shownRve.includes(`ω² = ${omega2}`) && shownRve.includes(`τ² = ${tau2}`) && shownRve.includes(ci), shownRve);
  await inReports(`  ${where}`, `τ² (between-cluster) | ${tau2}`, `ω² (within-cluster) | ${omega2}`, "τ² (between-cluster) and ω² (within-cluster) estimated", ci);
}
chk("the hint under the setting has the same names", $("rveHierHint").textContent.includes("τ² (between-cluster) and ω² (within-cluster)"), $("rveHierHint").textContent);
for (const [id, body] of [["rve.model", HELP["rve.model"].body], ["guide-rve", GUIDE.flatMap(s => s.topics).find(t => t.id === "guide-rve").body]])
  chk(`${id}: and so has the text`, /between clusters \((variance )?τ²\)[^.]*within (a cluster|clusters) \((variance )?ω²\)/.test(body.replace(/\s+/g, " ")));
choose("rveWeighting", "corr"); choose("clusterCorrection", "CR2");

console.log("--- Cluster-robust SEs: CR2 with Satterthwaite df, CR1 with C − p df ---");
// All numbers from clubSandwich, metafor and robumeta: scripts/crosscheck_cluster.R, with the R calls
{
  const f = v => v !== 0 && Math.abs(v) < 0.00095 ? v.toFixed(1 - Math.floor(Math.log10(Math.abs(v)))) : v.toFixed(3), p3 = v => v < 0.001 ? "< .001" : v.toFixed(3).slice(1), running = v => v < 0.001 ? "< .001" : `= ${p3(v)}`;
  const { datasets } = JSON.parse(readFileSync(new URL("../crosscheck_cluster.json", import.meta.url))), few = "There are too few clusters, or a few of them decide the result.";
  const shownPanel = id => screenText(id).replace(/\u00a0/g, " ").replace(/ \| /g, " ");
  // The rows of the coefficients, as they are in the text of a report
  const tableRows = () => [...$("regressionPanel").querySelectorAll("tr")].map(r => [...r.cells].map(c => c.textContent.trim()).join(" | "));
  // With both datasets x + g has coefficients with fewer than 4 df: 3.97 in the second, which must not be shown as 4.0
  for (const [name, correction, L] of [["konstantopoulos2011", "CR2", "95"], ["konstantopoulos2011", "CR2", "90"], ["konstantopoulos2011", "CR1", "95"], ["bcg, random or not", "CR2", "95"]]) {
    const { data: { yi, vi, cluster, x, g }, cases } = datasets.find(d => d.name === name), C = new Set(cluster).size, at = `${name}, ${correction}, ${L}%`;
    const of = label => { const c = cases.find(c => c.label === label), r = c[correction]; return { names: c.colNames, low: c.colNames.filter((_, j) => r.df[j] < 4),
      rows: c.colNames.map((_, j) => ({ se: f(r.se[j]), t: f(r.t[j]), df: correction === "CR1" ? String(r.df[j]) : r.df[j].toFixed(r.df[j] < 4 && r.df[j] > 3.95 ? 2 : 1), p: r.p[j], ci: `[${f(r[`lo${L}`][j])}, ${f(r[`hi${L}`][j])}]` })) }; };
    fill("GENERIC", yi.map((y, i) => [`S${i + 1}`, y, vi[i], "", `c${cluster[i]}`]));
    addModerator("x", x);
    $("modType").value = "categorical"; addModerator("g", g); $("modType").value = "linear";
    choose("clusterCorrection", correction); level(L);
    await run();
    const both = [htmlText(await report()), await wordText()], problems = [], named = { CR2: () => "CR2 with Satterthwaite df", CR1: df => `CR1 with ${df} df` }[correction];
    const want = (where, screen, inReport = screen) => { if (!(Array.isArray(screen) ? screen : [screen]).every(s => shownPanel(where).includes(s))) problems.push(`${where} lacks ${screen}: ${shownPanel(where).slice(0, 600)}`);
      both.forEach((t, i) => { if (!t.includes(inReport)) problems.push(`${["HTML", "Word"][i]} lacks ${inReport}`); }); };
    const [m] = of("pooled").rows, [pet, fat] = of("fat").rows, [rve] = of("rve CORR 1").rows, reg = of("x+g"), singletons = C === yi.length ? "; all singletons (HC-robust)" : "";
    want("results", `Robust ${L}% CI ${m.ci} SE = ${m.se} t(${m.df}) = ${m.t} p ${running(m.p)}`, `Robust ${L}% CI (C = ${C} clusters) | ${m.ci} · SE = ${m.se} · t(${m.df}) = ${m.t}, p ${running(m.p)}`);
    want("results", `Cluster-robust SEs: ${named("C − 1")}; C = ${C} clusters${singletons}.`, `Robust CI = CI with a cluster-robust (sandwich) SE, ${named("C − 1")}.`);
    want("rveSummary", [`${L}% CI ${rve.ci} SE = ${rve.se} t(${rve.df}) = ${rve.t} p ${running(rve.p)}`, `robust SE: ${named("m − 1")}`], `| SE | ${rve.se} | t(${rve.df}) | ${rve.t} | p | ${p3(rve.p)} |`);
    want("rveSummary", rve.ci, `robust SE: ${named("m − 1")}.`);
    reg.names.forEach((n, j) => { const { se, t, df, p, ci } = reg.rows[j], cells = `| ${se} | ${t} | ${df} | ${p3(p)} | ${ci}`;
      if (!tableRows().some(r => r.startsWith(`${n} |`) && r.endsWith(cells))) problems.push(`screen lacks ${n} ${cells}: ${tableRows().join("\n")}`);
      want("regressionPanel", n, `${cells} |`); });
    const head = "| Rob. SE | Rob. t | Rob. df | Rob. p |";
    if (!tableRows()[0].includes(head)) problems.push(`screen: ${tableRows()[0]}`);
    want("regressionPanel", "Rob. df", head);
    want("regressionPanel", `Cluster-robust SEs: ${named("C − p")}; C = ${C} clusters${singletons}.`);
    // Egger's intercept is the coefficient of the SE, as the slope of FAT
    for (const [test, r, label] of [["Egger’s test", fat, "robust"], ["FAT", fat, "FAT,rob"], ["PET", pet, "PET,rob"]])
      want("pubBiasStats", `t(${r.df}) = ${r.t}, p${label} ${running(r.p)}`, `${test}, cluster-robust (C = ${C}) | SE = ${r.se}, t(${r.df}) = ${r.t} | ${p3(r.p)}`);
    want("pubBiasStats", `Cluster-robust versions of Egger’s test, FAT and PET: ${named("C − 2")}.`);
    chk(`${at}: pooled effect, RVE, regression and tests for bias, on screen and in both reports`, !problems.length, problems.join("\n    "));

    const low = reg.low.length === reg.names.length ? "intercept, x and g:late" : "intercept", many = reg.low.length > 1;
    const warnings = [["regressionPanel", many ? `The cluster-robust tests of ${low} have fewer than 4 df: their p-values and confidence intervals cannot be trusted. ${few}` : `The cluster-robust test of ${low} has fewer than 4 df: its p-value and confidence interval cannot be trusted. ${few}`],
      ["pubBiasStats", `The cluster-robust version of PET has fewer than 4 df: its p-value cannot be trusted. ${few}`]];
    const all = [...["results", "rveSummary", "regressionPanel", "pubBiasStats"].map(shownPanel), ...both];
    chk(`${at}: ${correction === "CR2" ? "warnings only for the tests with fewer than 4 df" : "no warning, all have 8 df or more"}`, correction === "CR2" ? warnings.every(([id, w]) => shownPanel(id).includes(`⚠ ${w}`) && both.every(t => t.split(w).length === 2)) && all.join().split("fewer than 4 df").length === 7
      : all.every(t => !t.includes("fewer than 4 df")), all.map(t => t.match(/.{60}fewer than 4 df.{80}/g)?.join(" / ")).join("\n    "));
    ["x", "g"].forEach(n => removeTag("modTags", n));
  }
  level("95");

  // HIER, and few clusters: every robust result has fewer than 4 df. robust(rma(Y, V, control = list(threshold = 1e-12)), cluster, clubSandwich = TRUE); robust(rma(Y, V, mods = ~ sqrt(V), method = "FE"), …)
  const c = datasets.find(d => d.name === "hierdat"), [h] = c.cases.filter(x => x.label === "rve HIER 1").map(x => x.CR2);
  fill("GENERIC", c.data.yi.map((y, i) => [`S${i + 1}`, y, c.data.vi[i], "", `c${c.data.cluster[i]}`]));
  choose("rveWeighting", "hier");
  await run();
  chk("RVE with HIER, CR2", shownPanel("rveSummary").includes(`[${f(h.lo95[0])}, ${f(h.hi95[0])}] SE = ${f(h.se[0])} t(${h.df[0].toFixed(1)}) = ${f(h.t[0])} p = ${p3(h.p[0])}`), shownPanel("rveSummary"));
  await inReports("RVE with HIER, CR2", `| SE | ${f(h.se[0])} | t(${h.df[0].toFixed(1)}) | ${f(h.t[0])} | p | ${p3(h.p[0])} |`);
  choose("rveWeighting", "corr");
  const Y = [.05, .12, .1, .2, .35, .3, .62, .7, .95, 1.1, 1.3, .15], V = [.01, .012, .015, .02, .04, .05, .08, .1, .14, .2, .25, .013];
  fill("GENERIC", Y.map((y, i) => [`S${i + 1}`, y, V[i], "", `c${i % 4}`]));
  await run();
  const LOW = [["results", "Robust 95% CI [0.196, 0.303] SE = 0.017 t(2.9) = 15.068 p < .001", `The cluster-robust test of the pooled effect has fewer than 4 df: its p-value and confidence interval cannot be trusted. ${few}`],
    ["rveSummary", "robust SE: CR2 with Satterthwaite df", `The cluster-robust test of the RVE estimate has fewer than 4 df: its p-value and confidence interval cannot be trusted. ${few}`],
    ["pubBiasStats", "t(2.8) = 17.182, probust < .001", `The cluster-robust versions of Egger’s test, FAT and PET have fewer than 4 df: their p-values cannot be trusted. ${few}`]];
  for (const [id, numbers, warning] of LOW) chk(`4 clusters, ${id}: the numbers, with the warning`, shownPanel(id).includes(numbers) && shownPanel(id).includes(`⚠ ${warning}`), shownPanel(id).slice(0, 900));
  await inReports("4 clusters", ...LOW.map(([,, w]) => w), "[0.196, 0.303] · SE = 0.017 · t(2.9) = 15.068, p < .001", "Egger’s test, cluster-robust (C = 4) | SE = 0.171, t(2.8) = 17.182 | < .001", "PET, cluster-robust (C = 4) | SE = 0.032, t(2.9) = -7.110 | .006");

  // Mantel-Haenszel and a GLMM have no robust pooled effect, but the tests for bias use the clusters and so the setting:
  // d <- escalc("OR", dat.bcg); robust(rma(yi, vi, mods = ~ sqrt(vi), method = "FE", data = d), cluster = 1:13, clubSandwich = TRUE), and FALSE for CR1
  const EGGER = [["CR2", "1.616", "t(7.9) = -1.451", ".185"], ["CR1", "1.285", "t(11) = -1.825", ".095"]];
  fill("OR", bcg(i => `c${i}`));
  for (const method of ["MH", "Peto", "GLMM"]) for (const [correction, se, t, p] of EGGER) {
    choose("tauMethod", method); choose("clusterCorrection", correction);
    await run();
    chk(`${method}, ${correction}: Egger's test uses the clusters`, shownPanel("pubBiasStats").includes(`${t}, probust = ${p}`) && !shownPanel("results").includes("Cluster-robust SEs:"), shownPanel("pubBiasStats").slice(0, 500));
    await inReports(`${method}, ${correction}`, `Egger’s test, cluster-robust (C = 13) | SE = ${se}, ${t} | ${p}`);
  }
  choose("tauMethod", "REML"); choose("clusterCorrection", "CR2");
}

console.log("--- Confidence level of the sensitivity tables ---");
// leave1out(rma(yi, vi, data = d, level = 90), transf = exp); rma(yi, vi, data = d, method = "DL", level = 90)
fill("OR", bcg());
for (const [l, loo, dl] of [["90", ["0.479", "0.347", "0.661"], ["0.474", "0.345", "0.650"]], ["99", ["0.479", "0.289", "0.794"], ["0.474", "0.289", "0.777"]]]) {
  level(l);
  await run();
  chk(`${l}% leave-one-out on screen`, row("sensitivityPanel", "Trial 1")?.includes(loo.join(" ")), row("sensitivityPanel", "Trial 1"));
  await inReports(`${l}%`, `Trial 1 | ${loo.join(" | ")}`, `| ${dl.join(" | ")}`);
}

console.log("--- Confidence level of the plots ---");
// Half-widths are qnorm(1 - alpha/2) * sqrt(vi). The scale of the x-axis follows from the positions of two studies.
const Y = [["a", 0.10, 0.04], ["b", 0.62, 0.05], ["c", 0.35, 0.02], ["d", -0.20, 0.06], ["e", 0.90, 0.05], ["f", 0.41, 0.03], ["g", 0.15, 0.03], ["<i>h</i>", 0.55, 0.04]];
const Z = { 90: 1.644854, 95: 1.959964, 99: 2.575829 };
const byEffect = [...Y].sort((a, b) => b[1] - a[1]);
// critical value drawn for the study with the largest effect
const drawnZ = (svg, width) => {
  const attr = (el, name) => Number(el.getAttribute(name));
  const lines = [...svg.querySelectorAll(`line[stroke-width="${width}"]`)].filter(l => attr(l, "y1") === attr(l, "y2") && attr(l, "x1") !== attr(l, "x2"));
  const mid = l => (attr(l, "x1") + attr(l, "x2")) / 2;
  const pxPerUnit = (mid(lines[0]) - mid(lines[1])) / (byEffect[0][1] - byEffect[1][1]);
  return (attr(lines[0], "x2") - attr(lines[0], "x1")) / 2 / pxPerUnit / Math.sqrt(byEffect[0][2]);
};
const tooltipOf = el => { el?.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true })); return screenText("tooltip"); };
fill("GENERIC", Y.map(r => [...r, "", ""]));
for (const l of ["90", "99"]) {
  level(l);
  await run();
  $("cumulativeSection").open = true;                                    // draws the plot
  await until("cumulative plot", () => !$("cumulativeSection").dataset.dirty);
  const lastStep = tooltipOf([...$("cumulativePlot").querySelectorAll("rect[fill=transparent]")].at(-1));
  chk(`${l}% named in the tooltip of the cumulative plot`, lastStep.includes(`${l}% CI`), lastStep);
  const html = await report();
  for (const [where, svg] of [["on screen", $("cumulativePlot")], ["in the report", reportPlots(html, "Cumulative Forest Plot")[0]]]) {
    const heading = [...svg.querySelectorAll("text")].map(t => t.textContent).filter(t => t.startsWith("Effect ["));
    chk(`${l}% named above the numbers of the cumulative plot ${where}`, heading.join() === `Effect [${l}% CI]`, heading.join());
  }
  for (const [heading, width] of [["Caterpillar Plot", "1.4"], ["BLUPs", "1.5"]]) {
    const z = drawnZ(reportPlots(html, heading)[0], width);
    chk(`${l}% intervals in the plot: ${heading}`, Math.abs(z - Z[l]) < 0.001, z);
  }
  if (l === "90") {
    chk("study names are text, not HTML, in the tooltips of the cumulative plot", lastStep.includes("<i>h</i>"), lastStep);
    const qq = [...$("qqPlot").querySelectorAll("circle.qq-pt")].map(tooltipOf);
    chk("  and of the Q-Q plot", qq.some(t => t.includes("<i>h</i>")), qq.join(" / "));
  }
}

console.log("--- Mantel-Haenszel and Peto ---");
// rma.mh(..., measure = "OR", level = 90), rma.peto(..., level = 99); leave1out(rma(yi, vi, method = "DL")) - pooled
fill("OR", bcg());
for (const [method, l, name, pooled] of [["MH", "90", "Mantel-Haenszel", "Pooled (MH) | 0.623 | 0.041 | [0.582, 0.666] | 100%"], ["Peto", "99", "Peto", "Pooled (Peto) | 0.622 | 0.041 | [0.560, 0.691] | 100%"]]) {
  choose("tauMethod", method);
  level(l);
  await run();
  const [, est, se, ci] = pooled.split(" | "), onScreen = row("studyTable", `Pooled (${method})`);
  chk(`${method} on screen`, onScreen === `Pooled (${method}) ${est} ${ci.replace(/[[\],]/g, "")} ${se} 100%`, onScreen);
  await inReports(method, pooled, `Pooled by the ${name} method (fixed effect).`, `Inverse-variance (DL) pooling, not ${name}.`, `${method} Weight`);
  const html = await report(), text = htmlText(html);
  chk(`${method}: no random-effects label or estimator in the report`, !/Pooled \(RE\)|RE Weight|estimated by/.test(text));
  chk(`${method}: leave-one-out difference in the report`, /Trial 1( \*)? \| 0\.478 \|[^+]*\| \+0\.005 \|/.test(text), text.match(/Trial 1( \*)? \| 0\.478.{70}/)?.[0]);
  const forest = reportPlots(html, "Forest Plot")[0].textContent;
  chk(`${method}: pooled estimate in the forest plot of the report`, forest.includes(`${est} ${ci}`), forest.slice(-120));
}
choose("tauMethod", "REML");
level("95");

console.log("--- Paired designs without r ---");
// escalc("MC", ..., ri = 0.5) or ri = 0, then rma(yi, vi): 3.168 (SE 1.055) or 3.136 (SE 1.041)
const PRE = [[10, 2.2, 12, 2.0, 30], [11, 3.1, 15, 3.5, 40], [8, 2.0, 9, 1.8, 25], [13, 4.0, 20, 4.5, 50], [12, 2.4, 14, 2.5, 35]];
const paired = r => PRE.map((v, i) => [`Study ${i + 1}`, ...v, r, "", ""]);
const WARNING = "missing correlation (r). Assumed r = 0.5";
fill("MD_paired", paired(""));
await run();
chk("a blank r is 0.5", screenText("results").includes("3.168") && screenText("results").includes("SE = 1.055"), screenText("results").slice(0, 120));
chk("  with a warning", screenText("results").includes(WARNING));
await inReports("blank r", "3.168");
fill("MD_paired", paired("0"));
await run();
chk("r = 0 is 0", screenText("results").includes("3.136") && screenText("results").includes("SE = 1.041"), screenText("results").slice(0, 120));
chk("  without a warning", !screenText("results").includes(WARNING));
for (const type of ["SMD_paired", "SMCC"]) {
  fill(type, paired(""));
  await run();
  chk(`warning for ${type}`, screenText("results").includes(WARNING));
}

console.log("--- CSV export and import ---");
fill("GENERIC", Y.map((r, i) => [i ? r[0] : "=1+1", ...r.slice(1), "", ""]));
cell(2, 1).value = "-1.5e-3";
const csv = await download("export");
chk("negative numbers stay numbers", csv.includes("\nd,-0.2,0.06,") && csv.includes("\nb,-1.5e-3,"), JSON.stringify(csv));
chk("text that starts a formula is quoted", csv.includes("\n'=1+1,"));
const tableValues = () => [...$("inputTable").rows].slice(1).map(r => [...r.querySelectorAll("input")].map(i => i.value).join()).join("\n");
const before = tableValues();
for (const [label, text] of [["the exported file", csv], ["a file from version 1.3.1", csv.replace("d,-0.2", "d,'-0.2").replace("b,-1.5", "b,'-1.5")]]) {
  fill("GENERIC", [["x", 1, 1, "", ""]]);
  await upload("csvFile", "data.csv", text);
  $("previewImport").click();
  chk(`importing ${label} gives the same table`, tableValues() === before, tableValues());
}

console.log("--- Limits that a proportion, R² or Cronbach's α cannot have ---");
// e <- escalc(type, xi, ni) (ZR2: r2i, ni, mi = 1; ABT and AHW: ai, mi, ni), r <- rma(yi, vi, data = e, control = list(threshold = 1e-12)), f = transf.iarcsin (ZR2: transf.ztor2(pmax(x, 0)), ABT: transf.iabt, AHW: transf.iahw):
// predict(r, transf = f), the same with method = "EE", summary(e, transf = f), leave1out(r, transf = f), cumul(r, transf = f), the rows 1, 3, 5 and 2, 4, 6 with rma(),
// f() of the estimate and the t limits of lm(yi ~ sqrt(vi), weights = 1/vi), and of those of hc() with method = "DL"
const BEYOND = {
  PAS: { rows: [[0, 20], [1, 30], [8, 25], [0, 15], [1, 28], [0, 60]], pooled: "0.027 0.000 0.117", pi: "0.000 0.334", fe: "0.021 0.005 0.047",
    study: ["0.000 0.000 0.047", "0.033 0.000 0.126", "0.320 0.155 0.512", "0.000 0.000 0.063", "0.036 0.000 0.134", "0.000 0.000 0.016"],
    loo: ["0.037 0.000 0.158", "0.025 0.000 0.143", "0.006 0.000 0.029", "0.037 0.000 0.155", "0.025 0.000 0.142", "0.040 0.000 0.163"],
    cum: ["0.000 0.000 0.047", "0.011 0.000 0.077", "0.068 0.000 0.328", "0.040 0.000 0.214", "0.040 0.000 0.163", "0.027 0.000 0.117"],
    groups: ["0.069 0.000 0.330", "0.004 0.000 0.034"], pet: "0.000 0.000 0.818", hc: "0.021 0.000 0.156" },
  PFT: { rows: [[20, 20], [29, 30], [17, 25], [15, 15], [27, 28], [60, 60]], pooled: "0.950 0.860 0.996", pi: "0.680 1.000", fe: "0.959 0.926 0.983",
    study: ["0.988 0.897 1.000", "0.953 0.851 0.998", "0.673 0.483 0.838", "0.984 0.866 1.000", "0.950 0.841 0.998", "0.996 0.964 1.000"],
    loo: ["0.941 0.824 0.996", "0.950 0.832 0.999", "0.981 0.953 0.997", "0.943 0.828 0.997", "0.950 0.833 0.999", "0.933 0.818 0.993"],
    cum: ["0.988 0.897 1.000", "0.970 0.906 0.999", "0.905 0.673 1.000", "0.928 0.768 0.998", "0.933 0.818 0.993", "0.950 0.860 0.996"],
    groups: ["0.903 0.671 0.999", "0.985 0.948 1.000"], pet: "1.000 0.324 1.000", hc: "0.959 0.829 1.000" },
  ZR2: { rows: [[0.001, 20], [0.02, 30], [0.35, 40], [0.05, 25], [0.01, 60], [0.2, 50]], pooled: "0.081 0.007 0.214", pi: "0.000 0.387", fe: "0.086 0.029 0.166",
    study: ["0.001 0.000 0.192", "0.020 0.000 0.214", "0.350 0.125 0.574", "0.050 0.000 0.303", "0.010 0.000 0.115", "0.200 0.041 0.410"],
    loo: ["0.102 0.011 0.254", "0.095 0.006 0.258", "0.045 0.002 0.139", "0.086 0.003 0.248", "0.108 0.012 0.269", "0.059 0.000 0.204"],
    cum: ["0.001 0.000 0.192", "0.010 0.000 0.129", "0.087 0.000 0.372", "0.081 0.000 0.280", "0.059 0.000 0.204", "0.081 0.007 0.214"],
    groups: ["0.075 0.000 0.355", "0.092 0.008 0.241"], pet: "0.263 0.000 0.956", hc: "0.086 0.002 0.259" },
  ABT: { rows: [[0.05, 3, 12], [0.3, 5, 30], [0.5, 4, 25], [0.12, 6, 15], [0.62, 8, 40], [0.2, 3, 14]], pooled: "0.408 0.173 0.576", pi: "0.002 0.648", fe: "0.432 0.249 0.570",
    study: ["0.050 0.000 0.675", "0.300 0.000 0.610", "0.500 0.025 0.743", "0.120 0.000 0.621", "0.620 0.385 0.765", "0.200 0.000 0.700"],
    loo: ["0.434 0.201 0.599", "0.426 0.143 0.615", "0.369 0.051 0.581", "0.443 0.211 0.607", "0.302 0.017 0.505", "0.425 0.177 0.598"],
    cum: ["0.050 0.000 0.675", "0.249 0.000 0.551", "0.355 0.030 0.571", "0.316 0.013 0.526", "0.425 0.177 0.598", "0.408 0.173 0.576"],
    groups: ["0.538 0.329 0.683", "0.237 0.000 0.505"], pet: "0.785 0.427 0.919", hc: "0.432 0.230 0.581" },
  AHW: { rows: [[0.9, 2, 3], [0.99, 3, 4], [0.6, 2, 4], [0.97, 4, 5], [0.1, 2, 6], [0.8, 2, 5]], pooled: "0.917 0.738 0.987", pi: "0.409 1.000", fe: "0.966 0.921 0.989",
    study: ["0.900 0.152 1.000", "0.990 0.950 1.000", "0.600 0.000 0.997", "0.970 0.885 0.998", "0.100 0.000 0.947", "0.800 0.032 0.994"],
    loo: ["0.907 0.659 0.991", "0.859 0.569 0.977", "0.937 0.787 0.992", "0.866 0.511 0.987", "0.961 0.886 0.993", "0.927 0.730 0.993"],
    cum: ["0.900 0.152 1.000", "0.987 0.944 0.999", "0.951 0.715 1.000", "0.977 0.939 0.995", "0.927 0.730 0.993", "0.917 0.738 0.987"],
    groups: ["0.679 0.000 0.950", "0.977 0.937 0.995"], pet: "1.000 0.989 1.000", hc: "0.966 0.765 1.000" },
};
const three = text => (text?.replace(/−/g, "-").match(/-?\d+(?:\.\d+)?/g) ?? []).map(v => Number(v).toFixed(3)).join(" ");
const names = ["Alba", "Bora", "Cato", "Dina", "Egon", "Fred"], groupOf = ["odd", "even"];
const plain = text => text.replace(/SE(?: \([^=]*\))? = [\d.]+|95% CI/g, "");
for (const [type, e] of Object.entries(BEYOND)) {
  fill(type, e.rows.map((r, i) => [names[i], ...r, groupOf[i % 2], ""]));
  await run();
  const summary = screenText("results"), stats = screenText("pubBiasStats");
  const same = (what, text, wanted) => chk(`${type}, ${what}: ${wanted}`, three(text).includes(wanted), text.slice(0, 400));
  same("pooled", plain(summary), e.pooled);
  same("fixed effect", plain(summary), e.fe);
  same("prediction interval", plain(summary), e.pi);
  same("FAT-PET", plain(stats), e.pet);
  same("Henmi-Copas", plain(stats), e.hc);
  $("cumulativeSection").open = true;
  await until("cumulative plot", () => !$("cumulativeSection").dataset.dirty);
  const steps = [...$("cumulativePlot").querySelectorAll("rect[fill=transparent]")].map(tooltipOf);
  const tables = [["study table", e.study.map((_, i) => row("studyTable", names[i])), e.study], ["leave-one-out", e.loo.map((_, i) => row("sensitivityPanel", names[i])), e.loo],
    ["cumulative", e.cum.map((_, i) => steps[i].replace("95% CI", "")), e.cum], ["subgroups", groupOf.map(g => row("subgroupTable", g).replace(/ \S+ \[/, " [")), e.groups]];
  for (const [what, shown, wanted] of tables) chk(`${type}, ${what}`, wanted.every((w, i) => three(shown[i]).includes(w)), shown);
  const atRight = [...$("cumulativePlot").querySelectorAll("text")].map(t => t.textContent).filter(t => t.endsWith("]") && !t.startsWith("Effect"));
  chk(`${type}, printed in the cumulative plot`, atRight.map(three).join(" / ") === e.cum.join(" / "), atRight);

  // Everywhere: an estimate is inside its interval, and both are from 0 to 1. The forest plot, the reports and their plots have the same numbers
  const html = await report(), forest = reportPlots(html, "Forest Plot")[0].textContent;
  const texts = { "on screen": ["results", "studyTable", "subgroupTable", "sensitivityPanel", "pubBiasStats", "forestPlot"].map(screenText).join(" | "), "in the HTML report": htmlText(html), "in the Word report": await wordText() };
  for (const [where, text] of Object.entries(texts)) {
    const found = [...text.replace(/−/g, "-").matchAll(/(-?\d\.\d+)(?:, SE[^=]*= [\d.]+)?,?(?: 95% CI)? \[(-?[\d.]+), (-?[\d.]+)\]/g)], wrong = found.filter(([, y, lo, hi]) => !(+lo <= +y && +y <= +hi));
    chk(`${type}: ${found.length} estimates inside their intervals ${where}`, found.length > 5 && !wrong.length, wrong.map(w => w[0]).slice(0, 5));
  }
  chk(`${type}: the forest plot of the report`, e.study.every(w => three(forest.replace(/%/g, "% ")).includes(w)), forest.slice(0, 300));
  chk(`${type}: no arrow in the forest plot`, !$("forestPlot").querySelector(".open-end") && !$("forestPlot").textContent.includes("arrow"), $("forestPlot").textContent.slice(-200));
}

console.log("--- Generalized linear mixed model (GLMM) ---");
// Field `ml` of each fit: the highest point of the same likelihood found by another optimizer in R. A normal CI is est ∓ qnorm × se.
const GLMM = JSON.parse(readFileSync(new URL("../crosscheck_glmm.json", import.meta.url)));
const niel = GLMM.rows.find(r => r.type === "OR" && r.name === "nielweise2007"), sub = GLMM.subsets.find(s => s.type === "OR" && s.analysis === "subgroup");
const f3 = v => v.toFixed(3), pct = v => v.toFixed(1) + "%", or = x => f3(Math.exp(x)), ci = (lo, hi) => `[${lo}, ${hi}]`, orCI = r => ci(or(r.lo), or(r.hi));
const at = (r, z) => ({ lo: r.est - z * r.se, hi: r.est + z * r.se });
const N = niel.data;
fill("OR", N.a.map((_, i) => [`S${i + 1}`, N.a[i], N.b[i], N.c[i], N.d[i], sub.group[i], ""]));
choose("tauMethod", "GLMM");
await run();
const all = niel.ml, fe = niel.ee.ml, tau2 = niel.profile.tau2.map(f3);
const shown = () => screenText("results");
const has = (label, text) => chk(`${label}: ${text}`, shown().includes(text), shown().slice(0, 900));
has("pooled OR", `${or(all.est)} 95% CI ${orCI(all.z)}`);
has("on the log scale", `log scale: ${f3(all.est)} | SE = ${f3(all.se)} | 95% CI ${ci(f3(all.z.lo), f3(all.z.hi))}`);
has("prediction interval", ci(or(all.z.predLo), or(all.z.predHi)));
has("fixed effect", `(FE) ${or(fe.est)} 95% CI ${orCI(at(fe, Z[95]))}`);
has("fixed effect on the log scale", `log scale: ${f3(fe.est)} | SE = ${f3(fe.se)} | 95% CI `);
has("τ² with its profile interval", `τ² = ${f3(all.tau2)} ${ci(...tau2)}`);
has("I²", `I² = ${pct(all.I2)}`);
has("Q, likelihood ratio", `Q(${niel.df}) = ${f3(niel.Qml)}, p = .027`);                  // R: pchisq(28.60927, 16, lower.tail = FALSE) = 0.02671
has("one study left out", `k = ${niel.k} (${niel.kGiven - niel.k} left out)`);
const pooled = [`Odds Ratio (OR) — Random Effects (RE) | ${or(all.est)}, SE (log scale) = ${f3(all.se)}, 95% CI ${orCI(all.z)}`,
  `Pooled (GLMM) | ${or(all.est)} | ${f3(all.se)} | ${orCI(all.z)}`, `${f3(all.tau2)}, 95% CI ${ci(...tau2)}`, `Q(${niel.df}) | ${f3(niel.Qml)}, p = .027`, `k = ${niel.k} (${niel.kGiven - niel.k} left out)`];
chk("study table: no weights, one pooled row", !screenText("studyTable").includes("Weight") && !row("studyTable", "Pooled (FE)")
  && row("studyTable", "Pooled (GLMM)") === `Pooled (GLMM) ${or(all.est)} ${or(all.z.lo)} ${or(all.z.hi)} ${f3(all.se)}` && row("studyTable", "S1").split(" ").length === 5,
  [row("studyTable", "Pooled (GLMM)"), row("studyTable", "S1")]);
for (const id of ["radialPlotBlock", "blupBlock", "hetDiagSection", "bayesSection", "rveSection", "threeLevelSection"]) chk(`no ${id}`, $(id).style.display === "none", $(id).style.display);

// The subgroup fits of the file; Q between = Q of all studies − Q within them, with the p of R's pchisq (see crosscheck-glmm.mjs)
const groups = ["before 1999", "1999 and later"].map(g => sub.parts.find(p => p.group === g));
for (const g of groups) {
  const cells = [or(g.ml.est), f3(g.ml.se), orCI(g.ml.z), f3(g.ml.tau2), pct(g.ml.I2)], left = g.kGiven - g.k;
  const onScreen = row("subgroupTable", g.group);
  chk(`subgroup ${g.group} on screen`, onScreen === `${g.group} ${g.k}${left ? ` (${left} left out)` : ""} ${cells.join(" ")}`, onScreen);
  pooled.push(`${g.group} | ${g.k} | ${cells.join(" | ")}`);
}
const between = `between(1) = ${f3(sub.all.Qml - groups[0].Qml - groups[1].Qml)}, p = .794`;          // "Q" with a subscript
chk("Q between on screen", screenText("subgroupTable").includes("Q" + between), screenText("subgroupTable"));
await inReports("GLMM", ...pooled, between);

for (const [l, key] of [["90", 90], ["99", 99]]) {
  level(l);
  await run();
  has(`${l}% CI`, `${or(all.est)} ${l}% CI ${orCI(at(all, Z[key]))}`);
  has(`${l}% CI of the fixed effect`, `${or(fe.est)} ${l}% CI ${orCI(at(fe, Z[key]))}`);
  await inReports(`${l}%`, `SE (log scale) = ${f3(all.se)}, ${l}% CI ${orCI(at(all, Z[key]))}`);
}
level("95");
choose("ciMethod", "t");
await run();
has("t interval", `95% CI ${orCI(all.t)}`);
has("  and its prediction interval", ci(or(all.t.predLo), or(all.t.predHi)));
await inReports("t", orCI(all.t));
choose("ciMethod", "PL");
await run();
const pl = ci(...niel.profile.mu.map(or));
has("profile likelihood interval", `95% CI ${pl}`);
await inReports("PL", pl);
choose("ciMethod", "normal");

// Leave-one-out: the same fits without one study
const loo = GLMM.subsets.find(s => s.type === "PLO" && s.analysis === "leaveoneout"), expit = x => f3(1 / (1 + Math.exp(-x)));
fill("PLO", loo.data.x.map((x, i) => [`Trial ${i + 1}`, x, loo.data.n[i], "", ""]));
await run();
chk("the GLMM stays selected for a proportion", $("tauMethod").value === "GLMM");
const looTexts = [htmlText(await report()), await wordText()];
for (const p of [loo.parts[0], loo.parts.at(-1)]) {
  const cells = [`Trial ${p.omit}`, expit(p.ml.est), expit(p.ml.z.lo), expit(p.ml.z.hi), pct(p.ml.I2), f3(p.ml.tau2)];
  const onScreen = row("sensitivityPanel", cells[0]);
  chk(`leave-one-out without ${cells[0]} on screen`, onScreen?.startsWith(cells.join(" ") + " "), onScreen);
  // the reports mark with " *" a row that changes the significance
  const found = looTexts.map(t => t.replaceAll(`${cells[0]} * |`, `${cells[0]} |`).includes(cells.join(" | ")));
  chk(`  and in both reports`, found.every(Boolean), found);
}
chk("no estimator is marked", !screenText("sensitivityPanel").includes("★") && screenText("sensitivityPanel").includes("no estimator is marked"), screenText("sensitivityPanel").slice(-400));

// Analyses without a GLMM version use inverse variance with ML:
//   (control = list(threshold = 1e-12): with the default threshold tau2 stops short of the maximum)
//   rma(yi, vi, data = d, method = "ML"): OR 0.476 [0.336, 0.675], tau2 = 0.302, I2 = 91.228
//   leave1out() of the latter: estimate 1 = -0.734. rma.glmm(measure = "OR", model = "CM.EL", data = dat.bcg): -0.753811, se 0.180064, tau2 0.311635
fill("OR", bcg(i => `c${i % 5}`));
addModerator("ablat", ablat);
choose("tauMethod", "GLMM");                  // the RVE settings follow the method when it is chosen, and the table when it is edited
await run();
chk("BCG: the pooled result is the GLMM", shown().includes(`${or(-0.753811)} 95% CI`) && shown().includes("SE = 0.180") && shown().includes("τ² = 0.312"), shown().slice(0, 300));
chk("estimator comparison: ML row", row("sensitivityPanel", "Maximum Likelihood (ML)") === "Maximum Likelihood (ML) 0.476 0.336 0.675 0.302 91.2%", row("sensitivityPanel", "Maximum Likelihood (ML)"));
chk("influence diagnostics with ML", row("influenceDiagTable", "Trial 1")?.startsWith("Trial 1 -0.734 "), row("influenceDiagTable", "Trial 1"));
chk("clusters: said on screen, no RVE settings", shown().includes("The pooled result does not use the clusters: a GLMM has no cluster-robust SE.") && $("rveSettings").style.display === "none", $("rveSettings").style.display);

// The screen's notes are those of the reports
const notes = ["forestNote", "influencePlotNote", "baujatNote", "qqNote", "cumulativeNote", "orchardNote"];
const texts = [htmlText(await report()), await wordText()];
for (const id of notes) {
  const note = screenText(id);
  chk(`${id} is shown, and is in both reports`, !$(id).hidden && note.length > 20 && texts.every(t => t.includes(note)), note);
}
for (const [id, text] of [["studyTable", "A GLMM does not give weights to studies."], ["influenceDiagTable", "This analysis has no GLMM version."],
  ["pubBiasStats", "These tests do not use the GLMM; the τ² for TES is from inverse-variance pooling with ML."]])
  chk(`note below ${id}`, screenText(id).includes(text) && texts.every(t => t.includes(text)), screenText(id).slice(-300));
removeTag("modTags", "ablat");
await run();
const unadjusted = "Unadjusted = inverse-variance pooling with ML, not the GLMM.";
chk("note of the selection model", screenText("selectionModelPanel").includes(unadjusted), screenText("selectionModelPanel").slice(-300));
await inReports("selection model", unadjusted);
choose("tauMethod", "REML");
await run();
chk("  and the RVE settings are back", $("rveSettings").style.display !== "none" && $("rveSection").style.display !== "none", [$("rveSettings").style.display, $("rveSection").style.display]);
const left = ["results", "studyTable", "subgroupTable", "sensitivityPanel", "influenceDiagTable", "pubBiasStats", "selectionModelPanel"].filter(id => $(id).style.display !== "none" && screenText(id).includes("GLMM"));
chk("with REML the notes are gone", [...notes, "pUniformNote"].every(id => $(id).hidden && !$(id).textContent) && !left.length, [notes.filter(id => !$(id).hidden), left]);

console.log("--- Permutation test: the observed order counts once ---");
// No other order comes near: permutest(rma(yi, vi, mods = ~ x + z), iter = 99, exact = FALSE) gives 1/99 for the model and for x with every seed; for z it depends on the seed
fill("GENERIC", [0.11, 0.19, 0.42, 0.5, 0.88, 1.12, 1.6, 2.31].map((y, i) => [`T${i + 1}`, y, [0.02, 0.03, 0.015, 0.04, 0.02, 0.05, 0.03, 0.02][i], "", ""]));
addModerator("x", [1, 2, 4, 5, 9, 11, 16, 23]); addModerator("z", [3, 1, 4, 1, 5, 9, 2, 6]);
choose("tauMethod", "REML"); choose("ciMethod", "normal"); choose("permIter", "99");
await run();
$("permRunBtn").click();
await until("permutation test", () => $("permResults").textContent);
const permTexts = { "on screen": screenText("permResults"), "in the HTML report": htmlText(await report()).split(/Permutation Test Results/).at(-1), "in the Word report": (await wordText()).split(/Permutation Test Results/).at(-1) };
for (const [where, text] of Object.entries(permTexts)) {
  const p = [...text.slice(0, 700).matchAll(/(?<!\d)0?\.010(?!\d)/g)].length;
  chk(`p = 1/99 for the model and for x ${where}`, p === 2, text.slice(0, 700));
}

finish("tests of numbers on screen and in reports");
