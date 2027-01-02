// =============================================================================
// run-ui-settings.mjs — every setting must change what it should, on screen and in both reports
//
//   node js/tests/harness/run-ui-settings.mjs [part]        (1 to 5; run_tests.mjs runs each part as its own process)
//
// One row per setting value: [setting, value, panel, shown, says]
//   panel   where the result is shown (an id, or "summary")
//   shown   the number that must change: a pattern with one group. The number on screen must differ from the one with the
//           starting value, and both reports must contain it.
//   says    what both reports must say about the setting
// That the numbers are right is tested elsewhere (run-crosscheck.mjs, run-ui-datasets.mjs).
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fill, fillMV, fillNetwork, fillEffects, addModerator, run, report, screenText, htmlText, wordText, reportPlots, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const PART = process.argv[2];
const bcg = REF.bcg.counts.map((c, i) => [`T${i + 1}`, ...c, "", `c${i % 6}`]);
const set = (id, value) => {
  if ($(id).type !== "checkbox") return choose(id, String(value));
  $(id).checked = value;
  $(id).dispatchEvent(new window.Event("change", { bubbles: true }));
};
const get = id => $(id).type === "checkbox" ? $(id).checked : $(id).value;
const reports = async () => [["HTML", htmlText(await report())], ["Word", await wordText()]];

const table = async (title, rows) => {
  console.log(`--- ${title} ---`);
  await run();
  const start = Object.fromEntries(rows.filter(r => r[3]).map(([,, panel, shown]) => [panel + shown, screenText(panel).match(shown)?.[1]]));
  for (const [id, value, panel, shown, ...says] of rows) {
    const old = get(id), problems = [];
    set(id, value);
    await run();
    const texts = await reports();
    if (shown) {
      const now = screenText(panel).match(shown)?.[1], before = start[panel + shown];
      if (!now || !before || now === before) problems.push(`screen: "${before}" before, "${now}" after`);
      for (const [name, text] of texts) if (!text.includes(now)) problems.push(`${name} lacks "${now}"`);
    }
    for (const [name, text] of texts) for (const s of says) if (!text.includes(s)) problems.push(`${name} does not say "${s}"`);
    chk(`${id} = ${value}`, !problems.length, problems.join("; "));
    set(id, old);
  }
};

// For settings that work without a new run: the plot on screen must change, and the report must have the same plot
const live = async (name, plotId, heading, change, says) => {
  const before = $(plotId).innerHTML;
  await change();
  const html = await report(), inReport = reportPlots(html, heading).some(svg => svg.textContent === $(plotId).textContent);
  const texts = says ? await reports() : [];
  chk(name, $(plotId).innerHTML !== before && inReport && texts.every(([, t]) => t.includes(says)), `changed ${$(plotId).innerHTML !== before}, same plot in the report ${inReport}, says ${texts.map(([, t]) => t.includes(says))}`);
};

const TAU = /τ² = (\d\.\d+)/, CI = /95% CI (\[[^\]]*\])/;

if (!PART || PART === "1") {
  fill("OR", bcg);
  // EBLUP is REML under another name. The variances of MH and Peto do not involve τ².
  await table("Between-study variance", [
    ...["DL", "PM", "ML", "EB", "HE", "HS", "SJ", "GENQ", "DLIT", "PMM", "GENQM", "SQGENQ", "HSk"].map(m => ["tauMethod", m, "results", TAU, `· ${m} ·`, `Pooling: ${m} `]),
    ["tauMethod", "EBLUP", "results", null, "· EBLUP ·", "Pooling: EBLUP "],
    ["tauMethod", "MH", "results", CI, "· MH ·"], ["tauMethod", "Peto", "results", CI, "· Peto ·"],
  ]);
  await table("Confidence interval", [
    ["ciMethod", "KH", "results", CI, "Knapp-Hartung"], ["ciMethod", "t", "results", CI, "CI method: t-dist"], ["ciMethod", "PL", "results", CI, "Profile Likelihood"],
  ]);
  for (const level of ["90", "99"]) {
    choose("ciLevel", level);
    await run();
    const texts = [["screen", screenText("results")], ["selection model", screenText("selectionModelPanel")], ...await reports()];
    chk(`ciLevel = ${level}`, texts.every(([, t]) => t.includes(`${level}% CI`) && !/95% (CI|CrI|Pred)/.test(t)), texts.map(([n, t]) => `${n}: ${t.match(/.{30}95% (CI|CrI|Pred).{20}/)?.[0]}`).join("; "));
  }
  choose("ciLevel", "95");
}

if (!PART || PART === "4") {
  fill("OR", bcg);
  await table("Generalized linear mixed model (GLMM)", [
    ["tauMethod", "GLMM", "results", CI, "Pooling: Generalized linear mixed model (GLMM), hypergeometric-normal, ML "],
  ]);
  choose("tauMethod", "GLMM");
  await table("Confidence interval with a GLMM", [
    ["ciMethod", "t", "results", CI, "CI method: t-dist"], ["ciMethod", "PL", "results", CI, "Profile Likelihood"],
  ]);
  addModerator("ablat", REF.bcg.ablat); addModerator("year", REF.bcg.counts.map((_, i) => 1948 + (i * 7) % 33));
  const FIT = /BIC = (-?\d+\.\d+)/, SLOPE = /ablat -?\d\.\d+ .*?(\[[^\]]*\])/;
  choose("tauMethod", "REML");
  // The robust tests of a meta-regression: of all moderators, and of each one (of the first row, the first number with 3 decimals after its ordinary df)
  await table("Cluster-robust tests of a meta-regression", [
    ["clusterCorrection", "CR1", "regressionPanel", /Robust QM F\([^)]*\) = (\d+\.\d+)/, "Robust QM and Rob. F: F = Wald statistic with the cluster-robust SEs"],
    ["clusterCorrection", "CR1", "regressionPanel", /Rob\. p ablat .*?χ²\(1\) .*? (\d+\.\d{3}) /, "C − p denominator df."],
  ]);
  await table("Regression with a GLMM", [["tauMethod", "GLMM", "regressionPanel", FIT, "· Generalized linear mixed model (GLMM), hypergeometric-normal, ML · Normal (z) · τ² ="]]);
  choose("tauMethod", "GLMM");
  await table("Regression with a GLMM, its settings", [
    ["ciMethod", "t", "regressionPanel", SLOPE, "ML · t-distribution · τ² =", "F(2, 10)"], ["ciMethod", "PL", "regressionPanel", null, "ML · Normal (z) · τ² ="],
    ["ciLevel", "90", "regressionPanel", SLOPE, "| 90% CI | VIF |"], ["ciLevel", "99", "regressionPanel", SLOPE, "| 99% CI | VIF |"],
    ["mccMethod", "bonferroni", "regressionPanel", null, "p (Bonferroni)", "Bonferroni correction applied across 2 moderator tests"], ["mccMethod", "holm", "regressionPanel", null, "p (Holm)", "Holm correction applied across 2 moderator tests"],
  ]);
  choose("mccMethod", "holm");
  await run();
  chk("the correction for several tests is on screen", screenText("regressionPanel").includes("p (Holm)") && screenText("regressionPanel").includes("Holm correction applied across"), screenText("regressionPanel").slice(-900));
  choose("mccMethod", "none");
  for (let b; (b = $("modTags").querySelector("button"));) b.click();
  await run();
  // The calculation blocks the page, so the page first says that it is busy. The last order chosen counts
  choose("cumulativeOrder", "precision_desc"); choose("cumulativeOrder", "effect_desc");
  chk("a new cumulative order with a GLMM: the overlay says that it is busy", !$("busyOverlay").hidden && $("busyText").textContent === "Calculating…");
  const calculated = () => until("cumulative order", () => $("busyOverlay").hidden);
  await calculated();
  chk("the note below the cumulative plot follows the order", screenText("cumulativeNote").startsWith("Studies added from largest to smallest effect") && screenText("cumulativeNote").includes("Each step is a GLMM"), screenText("cumulativeNote"));
  choose("cumulativeOrder", "input");
  await calculated();

  console.log("--- What a GLMM allows ---");
  const off = sel => [...$(sel).options].filter(o => o.disabled).map(o => o.value);
  const allowed = [];
  for (const type of [...$("effectType").options].map(o => o.value)) {
    choose("effectType", type);
    if (!off("tauMethod").includes("GLMM")) allowed.push(type);
  }
  chk("offered for OR, IRR, PLO and IR only", allowed.sort().join() === "IR,IRR,OR,PLO", allowed.join());
  set("useTrimFill", false);
  choose("effectType", "OR"); choose("tauMethod", "REML"); choose("ciMethod", "KH");
  set("useTrimFill", true); set("useTFAdjusted", true);
  choose("tauMethod", "GLMM");
  chk("no Knapp-Hartung and no trim-and-fill: KH becomes normal", off("ciMethod").join() === "KH" && $("ciMethod").value === "normal" && ["useTrimFill", "useTFAdjusted", "tfEstimator"].every(id => $(id).disabled) && !$("useTrimFill").checked,
    `${off("ciMethod")} ${$("ciMethod").value} ${["useTrimFill", "useTFAdjusted", "tfEstimator"].map(id => $(id).disabled)}`);
  choose("tauMethod", "REML");
  chk("  both come back with another method", !off("ciMethod").length && !$("useTrimFill").disabled);
  choose("tauMethod", "GLMM"); choose("ciMethod", "PL");
  chk("profile likelihood keeps the GLMM", $("tauMethod").value === "GLMM" && $("ciMethod").value === "PL");
  choose("effectType", "RR");
  chk("an effect type without it gives REML", $("tauMethod").value === "REML" && !off("ciMethod").length && !$("useTrimFill").disabled, $("tauMethod").value);
  choose("ciMethod", "normal");
  // bcg has clusters: their RVE settings follow the method as soon as it is chosen, without a run
  fill("OR", bcg);
  const rve = async method => { choose("tauMethod", method); await new Promise(r => setTimeout(r, 200)); return $("rveSettings").style.display; };    // they fade out
  const shownThen = [await rve("REML"), await rve("GLMM"), await rve("REML")];
  chk("no RVE settings for a GLMM", shownThen.join() === ",none,", shownThen.join());
  // The correction of the cluster-robust SEs has a group of its own: shown whenever there are Cluster IDs
  const group = $("clusterSettings"), inSettings = [];
  for (const method of ["REML", "GLMM", "MH", "Peto"]) { await rve(method); inSettings.push(group.style.display); }
  chk("the correction for clusters: also with a GLMM, Mantel-Haenszel and Peto", inSettings.join() === ",,,", inSettings.join());
  fill("OR", bcg.map(r => [...r.slice(0, -1), ""]));
  await rve("REML");
  await run();
  chk("  but not without Cluster IDs", group.style.display === "none", group.style.display);
}

if (!PART || PART === "2" || PART === "5") {
  // One-sided asymmetry, so that trim-and-fill has something to fill
  fill("GENERIC", [[.05, .01], [.12, .012], [.1, .015], [.2, .02], [.35, .04], [.3, .05], [.62, .08], [.7, .1], [.95, .14], [1.1, .2], [1.3, .25], [.15, .013]]
    .map(([y, v], i) => [`S${i + 1}`, y, v, "", `c${i % 5}`]));
  set("useTrimFill", true);
}

if (!PART || PART === "2") {
  await table("Bias, Bayesian, clusters", [
    ["useTrimFill", false, "pubBiasStats", null, "Fill: OFF"],
    ["tfEstimator", "R0", "pubBiasStats", /k₀ = (\d+)/, "ON (R0 estimator"], ["tfEstimator", "Q0", "pubBiasStats", /(..) estimator/, "with the Q0 estimator has no result"],     // metafor stops with an error for these data
    ["useTFAdjusted", true, "results", null, "(trim-and-fill adjusted)"],
    ["fsnTrivial", 0.2, "pubBiasStats", /Orwin \(trivial = [\d.]+\): (\d+)/, "Orwin, trivial = 0.2)"],
    ["cumulativeOrder", "precision_desc", "results", null, "Studies added from most to least precise"], ["cumulativeOrder", "precision_asc", "results", null, "Studies added from least to most precise"],
    ["cumulativeOrder", "effect_asc", "results", null, "Studies added from smallest to largest effect"], ["cumulativeOrder", "effect_desc", "results", null, "Studies added from largest to smallest effect"],
    ["bayesPreset", "weakly", "bayesSummary", /95% CrI (\[[^\]]*\])/, "N(0, 2²)", "HalfNormal(1)"], ["bayesPreset", "sceptical", "bayesSummary", /95% CrI (\[[^\]]*\])/],
    ["bayesMu0", 0.7, "bayesSummary", /95% CrI (\[[^\]]*\])/, "N(0.7, 1²)"], ["bayesSigmaMu", 0.2, "bayesSummary", /95% CrI (\[[^\]]*\])/, "N(0, 0.2²)"],
    ["bayesSigmaTau", 0.1, "bayesSummary", /95% CrI (\[[^\]]*\])/, "HalfNormal(0.1)"],
    ["clusterCorrection", "CR1", "results", /Robust 95% CI (\[[^\]]*\])/, "Robust CI = CI with a cluster-robust (sandwich) SE, CR1 with C − 1 df.", "robust SE: CR1 with m − 1 df."], ["clusterCorrection", "CR1", "rveSummary", /t\([\d.]+\) = ([\d.]+)/],
    ["clusterCorrection", "CR1", "pubBiasStats", /(t\([\d.]+\) = [\d.]+), probust/, "Cluster-robust versions of Egger’s test, FAT and PET: CR1 with C − 2 df."],
    ["rveRho", 0.2, "rveSummary", /τ² = (\d\.\d+)/, "correlation) | 0.200"], ["rveWeighting", "hier", "rveSummary", /SE = (\d\.\d+)/, "HIER"],
    ["threeLevelMethod", "ML", "threeLevelSummary", /within = (\d\.\d+)/, "Estimation | ML"],
  ]);
}

if (!PART || PART === "5") {
  await table("Selection model, fixed weights", [
    ["selPreset", "severe1", "selectionModelPanel", null, "Severe (one-sided)"], ["selPreset", "moderate2", "selectionModelPanel", null, "Moderate (two-sided)", "p-values: two-sided"],
    ["selPreset", "severe2", "selectionModelPanel", null, "Severe (two-sided)"], ["selMode", "mle", "selectionModelPanel", null, "Estimated weights (MLE)"],
  ]);
  choose("selMode", "mle"); choose("selCuts", "0.025, 0.5, 1");
  await table("Selection model, estimated weights", [
    ["selSides", "2", "selectionModelPanel", null, "p-values: two-sided"], ["selDirection", "negative", "selectionModelPanel", null, "negative effects favoured"],
    ["selCuts", "0.05, 1", "selectionModelPanel", null, "(0, 0.05]"],
    ...[["halfnorm", "Half-Normal"], ["power", "Power"], ["negexp", "Negative Exponential"], ["beta", "Beta"]].map(([v, name]) => ["selWeightFn", v, "selectionModelPanel", null, `${name} Selection Model`]),
  ]);
  choose("selMode", "sensitivity"); choose("selPreset", "custom");
  choose("selCuts", "0.05, 1"); choose("selWeights", "1, 0.4");
  await run();
  chk("selPreset = custom, with its own cut points and weights", (await reports()).every(([, t]) => t.includes("(0, 0.05]") && t.includes("0.400")), screenText("selectionModelPanel").slice(0, 300));

  console.log("--- Plots, changed after the run ---");
  await live("forest plot: FE", "forestPlot", "Forest Plot", () => document.querySelector('.forest-pool-btn[data-display="FE"]').click(), "FE = fixed effect");
  await live("forest plot: both", "forestPlot", "Forest Plot", () => document.querySelector('.forest-pool-btn[data-display="Both"]').click(), "FE = fixed effect");
  await live("cumulative order", "cumulativePlot", "Cumulative Forest Plot", async () => { choose("cumulativeOrder", "effect_desc"); await until("the order", () => $("busyOverlay").hidden); }, "Studies added from largest to smallest effect");
  await live("funnel plot: contours", "funnelPlot", "Publication Bias", () => document.querySelector('.funnel-mode-btn[data-mode="contour"]').click());
  await live("profile likelihood on the scale of τ", "profileLikTau2Plot", "Profile Likelihood for τ²", () => choose("profileLikScale", "tau"));
  for (const theme of ["cochrane", "jama", "bw"]) await live(`plot theme: ${theme}`, "forestPlot", "Forest Plot", () => choose("plotTheme", theme));
  $("goshRun").click();
  await until("GOSH", () => $("goshPlotBlock").style.display !== "none");
  for (const x of ["Q", "n"]) {
    const before = $("goshPlot").innerHTML;
    choose("goshXAxis", x);
    const texts = await reports(), label = { Q: "x-axis: Q (Cochran's Q)", n: "x-axis: n (subset size)" }[x];
    chk(`GOSH plot: horizontal axis ${x}`, $("goshPlot").innerHTML !== before && texts.every(([, t]) => t.includes(label)));
  }
  await live("cumulative funnel: an earlier step", "cumulativeFunnelPlot", "Cumulative Funnel Plot", () => choose("cumulativeFunnelStep", "3"));

  // Pages of the long plots: the screen shows one, the reports have them all. 17 studies are too many to fit all GOSH subsets in any of the limits.
  fill("GENERIC", Array.from({ length: 24 }, (_, i) => [`S${i + 1}`, (i % 7) / 10, 0.02 + (i % 5) / 100, "", ""]));
  await run();
  for (const [id, plot, heading] of [["forestPageSize", "forestPlot", "Forest Plot"], ["cumulativeForestPageSize", "cumulativePlot", "Cumulative Forest Plot"],
    ["caterpillarPageSize", "caterpillarPlot", "Caterpillar Plot"], ["blupPageSize", "blupPlot", "BLUPs"]]) {
    const pages = async () => reportPlots(await report(), heading).length, before = [$(plot).innerHTML, await pages()];
    choose(id, "20");
    const after = [$(plot).innerHTML, await pages()];
    chk(`${id} = 20: two pages in the report`, before[0] !== after[0] && before[1] === 1 && after[1] === 2, `pages ${before[1]} -> ${after[1]}`);
  }
  fill("GENERIC", Array.from({ length: 17 }, (_, i) => [`S${i + 1}`, (i % 7) / 10, 0.02 + (i % 5) / 100, "", ""]));
  await run();
  for (const [n, shown] of [["10000", "10,000"], ["100000", "100,000"]]) {
    choose("goshMaxSubsets", n);
    $("goshRun").click();
    await until("GOSH", () => $("goshInfo").textContent.includes(shown));
    chk(`goshMaxSubsets = ${n}`, (await reports()).every(([, t]) => t.includes(`Random sample of ${shown} subsets`)));
  }
}

if (!PART || PART === "3") {
  fill("OR", bcg.map(r => [...r.slice(0, -1), ""]));
  addModerator("ablat", REF.bcg.ablat);
  addModerator("size", REF.bcg.counts.map(([a, b]) => Math.round(Math.log(a + b) * 100) / 100));
  await table("Regression", [
    ["mccMethod", "bonferroni", "regressionPanel", null, "p (Bonferroni)", "Bonferroni correction applied across 2 moderator tests"], ["mccMethod", "holm", "regressionPanel", null, "p (Holm)", "Holm correction applied across 2 moderator tests"],
    ["ciMethod", "KH", "regressionPanel", null, "Knapp-Hartung", "F(2, 10)"],
  ]);
  for (const n of ["99", "999"]) {
    choose("permIter", n);
    $("permRunBtn").click();
    await until("permutation test", () => $("permResults").textContent.includes(`${n} permutations`));
    chk(`permIter = ${n}`, (await reports()).every(([, t]) => t.includes(`${n} permutations`)));
  }
  $("modTags").querySelectorAll("button").forEach(() => $("modTags").querySelector("button").click());
  const shapes = [["linear", ["m |"]], ["poly2", ["m²"]], ["poly3", ["m³"]], ["rcs3", ["m"]], ["rcs4", ["m"]], ["rcs5", ["m"]], ["categorical", ["m:"]]], seen = new Set();
  for (const [type] of shapes) {
    $("modType").value = type;
    addModerator("m", type === "categorical" ? REF.bcg.alloc : REF.bcg.ablat);
    await run();
    const fit = screenText("regressionPanel").match(/BIC = (-?\d+\.\d+)/)?.[1], texts = await reports();
    chk(`moderator as ${type}`, fit && !seen.has(fit) && texts.every(([, t]) => t.includes(`BIC = ${fit}`)), `BIC ${fit}`);
    seen.add(fit);
    $("modTags").querySelector("button").click();
  }
  $("modType").value = "linear";

  // AIC and BIC can compare meta-regressions only with ML and, with the same moderators, REML; not where τ² does not maximise the likelihood
  addModerator("m", REF.bcg.ablat);
  for (const [method, used, says] of [["REML", "REML", "compare models with same predictors only"], ["ML", "ML", "compare any nested meta-regressions"], ...["DL", "PM", "SJ", "HE", "EBLUP", "MH"].map(m => [m, m === "MH" ? "DL" : m, "AIC and BIC are only approximate; choose ML to compare models"])]) {
    choose("tauMethod", method);
    await run();
    const text = "AIC and BIC are only approximate; choose ML to compare models.";
    chk(`tauMethod = ${method}: the reports say if AIC and BIC are only approximate`, (await reports()).every(([, t]) => t.includes(text) === says.startsWith("AIC")));
    chk(`tauMethod = ${method}: what AIC and BIC of a meta-regression can compare`, screenText("regressionPanel").includes(`(${used}; ${says})`), screenText("regressionPanel").slice(0, 400));
  }
  choose("tauMethod", "REML");
  $("modTags").querySelector("button").click();

  // The τ² estimator and the location-scale model, which has only REML and ML
  // d <- escalc("OR", dat.bcg); r <- rma(yi, vi, mods = ~ year, scale = ~ ablat, data = d, method = "REML" or "ML"): coef(r), logLik(r), AIC(r), BIC(r)
  const LS_FIT = {
    REML: { LL: "-8.250", AIC: "24.50", BIC: "26.09", year: "0.046 0.009", ablat: "0.213 0.133" },
    ML:   { LL: "-7.284", AIC: "22.57", BIC: "24.83", year: "0.046 0.009", ablat: "0.240 0.138" },
  };
  const LS_NOTE = { MH: "This analysis has no Mantel-Haenszel version. It uses inverse-variance pooling with REML,", Peto: "This analysis has no Peto version. It uses inverse-variance pooling with REML,", GLMM: "This analysis has no GLMM version. It uses inverse-variance pooling with ML," };
  const LS_COMPARE = { REML: "compare only REML fits with the same location moderators and studies", ML: "compare only ML fits of the same studies, not a GLMM" };
  addModerator("year", [1948, 1949, 1960, 1977, 1973, 1953, 1973, 1980, 1968, 1961, 1974, 1969, 1976]);
  addModerator("ablat", REF.bcg.ablat, "scaleMod");
  for (const [method, used] of [["REML", "REML"], ["ML", "ML"], ["EBLUP", "REML"], ["GLMM", "ML"], ["MH", "REML"], ["Peto", "REML"], ...["DL", "PM", "EB", "HSk", "GENQM"].map(m => [m, "REML"])]) {
    choose("tauMethod", method);
    await run();
    const { LL, AIC, BIC, year, ablat } = LS_FIT[used], note = LS_NOTE[method] ?? (["REML", "ML", "EBLUP"].includes(method) ? "" : `This model can be estimated only with REML or ML. It uses REML, not ${method}.`);
    const texts = [["screen", screenText("regressionPanel").replace(/\u00a0/g, " ")], ...(await reports()).map(([name, t]) => [name, t.slice(t.indexOf("Location-Scale Model |"), t.indexOf("References |")).replace(/ \| /g, " ")])], problems = [];
    for (const [name, t] of texts) {
      for (const s of [`k = 13 · ${used} · `, `AIC = ${AIC} · BIC = ${BIC} · LL = ${LL}`, `year ${year}`, `ablat ${ablat}`, LS_COMPARE[used], note]) if (!t.includes(s)) problems.push(`${name} lacks "${s}"`);
      const notes = t.split(/This model can be estimated only|This analysis has no/).length - 1;
      if (notes !== (note ? 1 : 0)) problems.push(`${name} has ${notes} notes`);
    }
    chk(`location-scale model, tauMethod = ${method}: fitted with ${used}`, !problems.length, `${problems.join("; ")}: ${texts[0][1].slice(0, 500)}`);
  }
  choose("tauMethod", "REML");
  for (const id of ["modTags", "scaleModTags"]) $(id).querySelector("button").click();

  // The form of a scale moderator (location-scale model)
  const scaleFits = new Set();
  for (const type of ["linear", "poly2"]) {
    $("scaleModType").value = type;
    addModerator("w", REF.bcg.ablat, "scaleMod");
    await run();
    const fit = screenText("regressionPanel").match(/LL = (-?\d+\.\d+)/)?.[1], texts = await reports();
    chk(`scale moderator as ${type}`, fit && !scaleFits.has(fit) && texts.every(([, t]) => t.includes(`LL = ${fit}`)), `LL ${fit}: ${screenText("regressionPanel").slice(0, 200)}`);
    scaleFits.add(fit);
    $("scaleModTags").querySelector("button").click();
  }
  $("scaleModType").value = "linear";

  fillMV(REF.berkey.rows, ["x"]);
  // The cells run together: the SE follows the estimate. With a diagonal Ψ the estimate is the same to 3 decimals, so the SE is read there
  const PD = /PD (\d\.\d{3})/, PD_SE = /PD \d\.\d{3}(\d\.\d{3})/, CI95 = /9\d% CI ?[zt]p PD [\d.]+ (\[[^\]]*\])/;
  await table("Multivariate", [
    ["mvStruct", "Diag", "results", PD_SE, "Ψ = Diag"], ["mvStruct", "UN", "results", PD, "Ψ = UN"], ["mvMethod", "ML", "results", PD, "(ML, Ψ = CS)"], ["mvCiMethod", "t", "results", CI95, "t-distribution (df = 6)"],
    ["mvSlopes", "common", "results", PD, "| x |"], ["mvRho", 0.8, "results", PD, "0.8"], ["mvCiLevel", "90", "results", CI95, "90% CI"], ["mvCiLevel", "99", "results", CI95, "99% CI"],
  ]);
  for (const [name, change] of [["prediction interval in the forest plot", () => set("mvShowPI", true)], ["one combined forest plot", () => choose("mvForestView", "combined")]]) {
    const svg = () => [...$("mvForestContainer").querySelectorAll("svg")].map(s => s.outerHTML).join(""), before = svg();
    change();
    const now = [...$("mvForestContainer").querySelectorAll("svg")].find(s => s.childNodes.length && s.closest("[style*=none]") === null).textContent, html = await report(), div = document.createElement("div");
    div.innerHTML = html;
    chk(`Multivariate: ${name}`, svg() !== before && [...div.querySelectorAll("svg")].some(s => s.textContent === now));
  }

  // Network mode, against the same settings in R: τ² and the limits of every comparison. Each row: the setting, what the summary on screen says, and
  // what both reports say
  console.log("--- Network ---");
  const { networks, analyses, contrasts } = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url)));
  const { networkState } = await import("../../ui/ui-network.js"), near = (a, b) => Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b));
  const { rows: data } = networks.find(n => n.name === "Dogliotti 2014"), refOf = measure => analyses.find(a => a.network === "Dogliotti 2014" && a.measure === measure);
  // The table of reported effects has hazard ratios. Typed as odds ratios they give the same numbers
  const ratios = contrasts.find(c => c.name === "hazard ratios, two decimals");
  fillEffects("OR", ratios.rows.study.map((_, i) => ["study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se"].map(key => ratios.rows[key][i])));
  fillNetwork("OR", data.study.map((s, i) => [s, data.treatment[i], data.events[i], data.n[i]]));
  const START = { netMeasure: "OR", netData: "arms", netMethod: "REML", netCiMethod: "normal", netReference: "", netDirection: "", netCiLevel: "95" }, texts = new Set();
  const asInR = (measure, method, level, t) => {
    const ref = $("netData").value === "effects" ? ratios : refOf(measure), fit = ref.fits[method], { res } = networkState.last, at = ref.treatments.map(name => res.treatments.indexOf(name)), z = { 90: 1.644853627, 95: 1.959963985, 99: 2.575829304 }[level];
    // With t only the width is compared: larger than with z. The quantile itself is compared with R in run-network.mjs
    return near(res.tau2, fit.tau2) && fit.se.every((se, p) => near(res.se[at[ref.pairs.a[p]]][at[ref.pairs.b[p]]], se)) && (t ? res.dist === "t" && res.crit > z : near(res.crit, z));
  };
  const written = new Set();
  for (const [id, value, says, ...inReport] of [["netMeasure", "RR", "Risk ratio (RR)", "Measure | Risk ratio (RR)", "· Risk ratio (RR) · REML"], ["netMeasure", "RD", "Risk difference (RD)", "Measure | Risk difference (RD)", "| Risk difference | 95% CI |"],
    ["netMeasure", "HR", "Hazard ratio (HR)", "Measure | Hazard ratio (HR)", "| Hazard ratio | 95% CI |", "Study | Comparison | Reported HR |"],
    ["netData", "effects", "11 studies · 5 treatments", "Measure | Odds ratio (OR)", "Study | Comparison | Reported OR |"],
    ["netMethod", "ML", "(ML)", "τ² (ML) |", "Viechtbauer, W. (2005)"], ["netMethod", "DL", "(DL)", "τ² (DL) |", "Jackson, D., White, I. R., & Riley, R. D. (2013)"], ["netMethod", "PM", "(PM)", "τ² (PM) |", "Paule, R. C., & Mandel, J. (1982)"],
    ["netCiMethod", "t", "t-distribution", "95% CI, t-distribution (df = 16)", "Follmann, D. A., & Proschan, M. A. (1999)"], ["netCiLevel", "90", "90% CI", "| 90% CI |", "| 90% prediction interval |"],
    ["netCiLevel", "99", "99% CI", "| 99% CI |", "| 99% prediction interval |"], ["netReference", "Placebo/Control", "Reference treatment: Placebo/Control", "Reference treatment | Placebo/Control", "Estimates against Placebo/Control", "Network estimates against Placebo/Control", "Comparison-adjusted funnel plot, comparisons with Placebo/Control"],
    ["netDirection", "small", "small values are better", "Ranking | small values are better", "Ranking by P-score (equal to SUCRA) | Rank | Treatment | P-score | 1 | Dabigatran 150mg", "Rank 1 is the best: small values are better."],
    ["netDirection", "large", "large values are better", "Ranking | large values are better", "Ranking by P-score (equal to SUCRA) | Rank | Treatment | P-score | 1 | Placebo/Control", "Rank 1 is the best: large values are better."]]) {
    for (const [other, start] of Object.entries(START)) choose(other, start);
    choose(id, value);
    await run();
    const s = { ...START, [id]: value }, text = screenText("networkSummary");
    chk(`${id} = ${value}: as in R, and the summary says so`, asInR(s.netMeasure, s.netMethod, s.netCiLevel, s.netCiMethod === "t") && text.includes(says) && !texts.has(text), text);
    texts.add(text);
    // Both reports, without the line with the date
    const both = (await reports()).map(([where, t]) => [where, t.replace(/Generated [^·|]*/g, "")]);
    const lacks = both.flatMap(([where, t]) => inReport.filter(part => !t.includes(part)).map(part => `${where} lacks "${part}"`));
    chk(`${id} = ${value}: both reports say so`, inReport.length > 1 && !lacks.length && !written.has(both[0][1]), lacks.join("; "));
    written.add(both[0][1]);
  }
  // The settings of the plots: the page of the forest plot and the look of both plots reach the report
  const { rows: large } = networks.find(n => n.name === "Linde 2016");                 // 22 treatments: 21 rows in the forest plot
  fillNetwork("OR", large.study.map((s, i) => [s, large.treatment[i], large.events[i], large.n[i]]));
  for (const [other, start] of Object.entries(START)) choose(other, start);
  await run();
  {
    const plots = async () => { const div = document.createElement("div"); div.innerHTML = await report(); return [...div.querySelectorAll("svg")]; };
    const rest = [...new Set(large.treatment)].filter(name => name !== networkState.last.res.treatments[networkState.last.reference]);
    const before = await plots();
    choose("netForestPageSize", "20");
    const paged = await plots(), shown = $("networkForestPlot").textContent, forest = paged.filter(svg => svg.textContent.includes("Network estimates vs")).map(svg => svg.textContent).join();
    chk("netForestPageSize: every page is in the report, and the page on screen stays", rest.length === 21 && before.length === 3 && paged.length === 4
      && rest.every(name => forest.includes(name)) && shown.includes("(page 1 of 2)") && $("networkForestPlot").textContent === shown, `${before.length} and ${paged.length} plots`);
    choose("plotTheme", "bw");
    const themed = await plots();
    chk("plotTheme: every plot of the report is drawn with it", paged.length === themed.length && paged.every((svg, i) => svg.outerHTML !== themed[i].outerHTML));
    choose("plotTheme", "default");
    choose("netForestPageSize", "30");
    // With a direction there is the rankogram too, in the same style
    const rankogram = list => list.filter(svg => svg.textContent.includes("Rankogram"));
    choose("netDirection", "small"); await run();
    const plain = rankogram(await plots());
    choose("plotTheme", "bw");
    const black = await plots();
    chk("netDirection and plotTheme: the rankogram is in the report, drawn with the style", black.length === 4 && plain.length === 1 && rankogram(black).length === 1 && rankogram(black)[0].outerHTML !== plain[0].outerHTML
      && rankogram(black)[0].querySelector("rect").getAttribute("fill") === "#ffffff", `${black.length} plots, ${plain.length} rankograms`);
    choose("plotTheme", "default"); choose("netDirection", ""); await run();
    chk("netDirection: without one no rankogram in the report, whatever was drawn before", !rankogram(await plots()).length);
    // The comparisons of the funnel plot: at once on the screen, and in both reports
    const funnel = () => `${$("networkFunnelPlot").textContent} ${screenText("networkFunnelNote")} ${screenText("netFunnel")}`, old = [funnel(), ...(await reports()).map(r => r[1])];
    choose("netFunnelComparisons", "all");
    const now = [funnel(), ...(await reports()).map(r => r[1])], { all } = analyses.find(a => a.network === "Linde 2016" && a.measure === "OR").funnel.tests;
    chk("netFunnelComparisons: the plot, its note and the test follow the menu", old[0].includes("Shown are the comparisons with ") && now[0].includes("Shown are all comparisons") && now[0].includes(`All${all.est.toFixed(3)}[`), now[0].slice(-900));
    chk("netFunnelComparisons: both reports say so", [1, 2].every(i => !old[i].includes("funnel plot, all comparisons") && now[i].includes("Comparison-adjusted funnel plot, all comparisons") && now[i].includes(`All | ${all.est.toFixed(3)} | [`)), now[1].slice(-3000));
    choose("netFunnelComparisons", "reference");
  }
}

finish(`tests of settings${PART ? `, part ${PART}` : ""}`);
