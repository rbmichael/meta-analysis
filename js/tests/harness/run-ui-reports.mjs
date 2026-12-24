// =============================================================================
// run-ui-reports.mjs — what the screen says must also be in the HTML and Word reports
//
//   node js/tests/harness/run-ui-reports.mjs           (also part of run_tests.mjs, as its own process)
//
// One block per bug found on 2026-12-23. The numbers themselves are tested in run-ui-datasets.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, choose, fill, addModerator, removeTag, run, report, screenText, htmlText, wordText, reportPlots, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const bcg = REF.bcg.counts.map((c, i) => [`T${i + 1}`, ...c, "", ""]);
const reports = async () => [htmlText(await report()), await wordText()];
const both = async test => (await reports()).every(test);

const REF_YEAR = [1948, 1949, 1960, 1977, 1973, 1953, 1973, 1980, 1968, 1961, 1974, 1969, 1976];      // dat.bcg$year

console.log("--- Moderators named like an internal field ---");
const OR = `${Math.exp(REF.bcg.OR["95"].RE[0]).toFixed(3)} SE = ${REF.bcg.OR["95"].RE[1].toFixed(3)}`;
for (const name of ["vi", "yi", "se", "w", "cluster", "group", "label", "a", "filled"]) {
  fill("OR", bcg);
  addModerator(name, bcg.map((_, i) => i + 1));
  await run();
  chk(`${name}: the pooled estimate stays the same and the moderator is used`, screenText("results").includes(OR) && screenText("regressionPanel").includes(` ${name} `), screenText("results").slice(0, 150));
  removeTag("modTags", name);
}

console.log("--- Bubble plots ---");
const bubbles = () => [...document.querySelectorAll("#regressionSection svg, [id*=ubble] svg")];
fill("OR", bcg);
addModerator("ablat", REF.bcg.ablat);
$("modType").value = "categorical"; addModerator("alloc", REF.bcg.alloc); $("modType").value = "poly2";
addModerator("size", bcg.map((_, i) => i % 5)); $("modType").value = "linear";
await run();
const clean = svgs => svgs.length > 0 && !svgs.some(s => /NaN|undefined/.test(s.outerHTML));
chk("line and band with a categorical and a quadratic moderator", clean(bubbles()) && bubbles().every(s => s.querySelectorAll("path").length > 2), bubbles().map(s => s.querySelectorAll("path").length).join());
chk("the same in the report", !/<svg[^]*?NaN[^]*?<\/svg>/.test(await report()));
removeTag("modTags", "size"); removeTag("modTags", "alloc");
addModerator("x", bcg.map((_, i) => i * i % 7));
$("interactTermA").value = "ablat"; $("interactTermB").value = "x"; $("addInteraction").click();
await run();
chk("no invalid numbers with an interaction", clean(bubbles()));
for (const name of ["ablat", "x"]) removeTag("modTags", name);

console.log("--- Reports ---");
fill("GENERIC", Array.from({ length: 40 }, (_, i) => [`S${i + 1}`, i === 7 ? 6 : Math.round(1000 * Math.sin(i * 1.7)) / 1000 + .3, .03 + i / 1000, "", ""]));
await run();
const html = await report();
for (const plot of ["BLUPs", "Caterpillar Plot", "Cumulative Forest Plot"]) chk(`40 studies: ${plot} has every page`, reportPlots(html, plot).length === 2, reportPlots(html, plot).length);

const [text, word] = [htmlText(html), await wordText()], infl = screenText("influenceDiagTable");
const k = 40, limits = `CovRatio outside [${(1 - 1 / k).toFixed(3)}, ${(1 + 1 / k).toFixed(3)}]`;
const count = (t, flag) => t.split(flag).length - 1;
chk("CovRatio: low and high values told apart, as on screen", ["Lo-CovRatio", "Hi-CovRatio"].every(f => count(infl, f) > 0 && count(infl, f) === count(text, f) && count(text, f) === count(word, f)),
  ["Lo-CovRatio", "Hi-CovRatio"].map(f => `${f} ${[infl, text, word].map(t => count(t, f))}`).join("; "));
chk("CovRatio: both limits", [infl, text, word].every(t => t.includes(limits)), limits);

chk("prior sensitivity table", await both(t => t.includes("Prior Sensitivity Analysis")));
chk("tables numbered in the order they appear", [...text.matchAll(/Table (\d+) \|/g)].every((m, i) => +m[1] === i + 1), [...text.matchAll(/Table (\d+) \|/g)].map(m => m[1]).join());

for (const type of ["IRD", "IRSD", "AHW", "OR", "MD"]) {
  fill(type);
  await run();
  const shown = screenText("studyTable").includes("SE (transformed)");
  chk(`${type}: SE ${shown ? "" : "not "}called transformed, as on screen`, await both(t => t.includes("SE (transformed)") === shown));
}

const paired = [[10, 2.2, 12, 2.0, 30], [11, 3.1, 15, 3.5, 40], [8, 2.0, 9, 1.8, 25], [13, 4.0, 20, 4.5, 50], [12, 2.4, 14, 2.5, 35]];
const says = t => /assumed r = 0\.5/i.test(t);
for (const r of ["", 0.6]) {
  fill("MD_paired", paired.map((v, i) => [`S${i + 1}`, ...v, r, "", ""]));
  await run();
  chk(r === "" ? "blank r: the reports say that 0.5 was assumed" : "no such message when r is given", says(screenText("results")) === (r === "") && await both(t => says(t) === (r === "")), screenText("results").slice(0, 200));
}

console.log("--- Numbers that were only on screen ---");
// R: rma, trimfill (L0), lm for Egger, PET (yi ~ se) and PEESE (yi ~ vi), robust(rma(yi, vi, mods = ~ se, method = "FE"), cluster),
// hc, and bayesmeta with the app's default priors
const [Y, V] = [[.05, .12, .1, .2, .35, .3, .62, .7, .95, 1.1, 1.3, .15], [.01, .012, .015, .02, .04, .05, .08, .1, .14, .2, .25, .013]];
const small = cluster => Y.map((y, i) => [`S${i + 1}`, y, V[i], "", cluster(i)]);
const setCheck = (id, on) => { if ($(id).checked !== on) $(id).click(); };
const has = async (name, ...texts) => { const got = await reports(); for (const t of texts) chk(`${name}: ${t}`, got.every(r => r.includes(t)), got.map(r => r.includes(t)).join()); };
fill("GENERIC", small(i => `c${i % 4}`));
setCheck("useTrimFill", true); setCheck("useTFAdjusted", true);
await run();
await has("trim-and-fill", "RE (trim-and-fill adjusted) | 0.157, SE = 0.113, 95% CI [-0.063, 0.378] · τ² = 0.140");
await has("bias tests", "Egger’s test (intercept) | 2.931, SE = 0.168, 95% CI [2.558, 3.304]", "FAT — β₁ (bias) | 2.931, SE = 0.168",
  "PET — effect at SE → 0 | -0.226, SE = 0.027, 95% CI [-0.286, -0.165]", "0.044, SE = 0.019, 95% CI [0.001, 0.087]", "0.196, SE = 0.079, 95% CI [0.011, 0.381]");
await has("cluster-robust bias tests", "Egger’s test, cluster-robust (C = 4) | SE = 0.211 | = .005", "PET, cluster-robust (C = 4) | SE = 0.039 | = .028");
await has("Bayes factor", "log(BF₁₀) | 3.518", "does not incorporate cluster-robust adjustment");
setCheck("useTFAdjusted", false); setCheck("useTrimFill", false);

console.log("--- Why there is no cluster-robust interval ---");
fill("GENERIC", small(() => "same"));
await run();
const why = "Cluster-robust SE: Need at least 2 clusters for robust SE.";
chk("one cluster: on screen", screenText("results").includes(why), screenText("results").slice(0, 200));
await has("one cluster", why);
fill("OR", bcg.map((r, i) => [...r.slice(0, -1), `c${i % 5}`]));
choose("tauMethod", "MH");
await run();
const noMH = "Cluster-robust SE is not available for M-H/Peto methods.";
chk("Mantel-Haenszel: on screen", screenText("results").includes(noMH));
await has("Mantel-Haenszel", noMH);
fill("OR", bcg.map((r, i) => [...r.slice(0, -2), i ? "ab"[i % 2] : "", `c${i % 5}`]));
await run();
const NOTES = ["1 study without a group not included.", "SEs within groups are not cluster-robust.", "Groups are pooled with inverse-variance (DL) weights."];
const between = (t, from, to) => t.slice(t.indexOf(from), t.indexOf(to, t.indexOf(from)));
for (const [i, t] of (await reports()).entries())
  for (const [what, from, to] of [["subgroup table", "Subgroup Analysis", "Influence"], ["orchard plot", "Orchard plot of", "Caterpillar"]])
    chk(`${what}: notes on the groups in the ${["HTML", "Word"][i]} report`, NOTES.every(n => between(t, from, to).includes(n)), between(t, from, to).slice(-300));
choose("tauMethod", "REML");
fill("OR", bcg);
await run();
chk("no such message without clusters", (await reports()).every(t => !t.includes("Cluster-robust SE")));

console.log("--- Scale of the posterior SD ---");
for (const [type, scale] of [["OR", " (log)"], ["ZCOR", " (Fisher z scale)"], ["PLO", " (logit scale)"], ["AHW", " (cube-root scale)"], ["SMD", ""]]) {
  fill(type);
  await run();
  chk(`${type}: SD${scale} =`, screenText("bayesSummary").includes(`SD${scale} =`) && await both(t => t.includes(`SD${scale} =`)), screenText("bayesSummary").slice(0, 90));
}

console.log("--- Curved moderators on a large scale ---");
// d <- escalc("OR", dat.bcg); x <- year - 1966.2; rma(yi, vi, mods = ~ x + I(x^2), data = d)
fill("OR", bcg);
$("modType").value = "poly2"; addModerator("year", REF_YEAR); $("modType").value = "linear";
await run();
const YEAR = ["year is centred at 1966.2", "year 0.032 0.019 1.656", "χ²(2) = 3.216"];
chk("quadratic term of the year", YEAR.every(t => screenText("regressionPanel").replace(/ \| /g, " ").includes(t)), screenText("regressionPanel").slice(0, 700));
await has("quadratic term of the year", "year is centred at 1966.2", "year | 0.032 | 0.019 | 1.656", "χ²(2) = 3.216");
chk("the bubble plot has its curve and band", clean(bubbles()) && bubbles().every(s => s.querySelectorAll("path").length > 2));
const curve = [...bubbles()[0].querySelectorAll("path")].map(e => e.getAttribute("d")).filter(d => d && !d.includes("Z")).sort((a, b) => b.length - a.length)[0];
const ys = [...curve.matchAll(/[ML,]?(-?[\d.]+),(-?[\d.]+)/g)].map(m => +m[2]);
chk("  and the curve runs through the plot", ys.length > 50 && ys.every(y => y > -50 && y < 350), `${Math.min(...ys)} to ${Math.max(...ys)}`);
// rma(yi, vi, mods = ~ x + I(x^2), scale = ~ ablat, data = d, method = "ML")
addModerator("ablat", REF.bcg.ablat, "scaleMod");
await run();
chk("location-scale model, quadratic term of the year", ["year is centred at 1966.2", "year 0.037 0.005", "ablat 0.558 0.504"].every(t => screenText("regressionPanel").includes(t)), screenText("regressionPanel").slice(0, 700));
await has("location-scale model", "year is centred at 1966.2", "year | 0.037 | 0.005", "ablat | 0.558 | 0.504");
const ANOTHER = "Another solution of this model fits the data better";
chk("  and no other solution fits better: no warning", !screenText("regressionPanel").includes(ANOTHER) && await both(t => !t.includes(ANOTHER)));
removeTag("scaleModTags", "ablat");
removeTag("modTags", "year");

console.log("--- Location-scale model: another solution fits better ---");
// The numbers shown are those that metafor finds, and so is the better solution (scripts/ui_reference.R)
{
  const { rows, alpha, se, gain, zero } = REF.otherSolution, f = v => v.toFixed(3), k = rows.length;
  fill("GENERIC", rows.map(([yi, vi], i) => [`S${i + 1}`, yi, vi, "", ""])); addModerator("x", rows.map(r => r[2]), "scaleMod");
  await run();
  const note = `⚠ ${ANOTHER} than the one shown here: its log-likelihood is ${f(gain)} higher. So treat these estimates with caution. The scale coefficients of that solution are extreme: τ² is practically 0 for ${zero} of the ${k} studies.`;
  chk("on screen", screenText("regressionPanel").includes(note), screenText("regressionPanel").slice(0, 700));
  await has("in the report", note, `x | ${f(alpha[1])} | ${f(se[1])}`);
  chk("the estimates are those of metafor", screenText("regressionPanel").includes(`x ${f(alpha[1])} ${f(se[1])}`));

  // τ² is 0 for all studies in the solution shown. Without a better one, other values of γ fit equally well; here one fits better (R: by 0.117)
  const yi = [0.15, 0.63, 0.39, 0.25, 0.09, 0.17, 0.14, -0.11, 0.56], vi = [0.005, 0.12, 0.08, 0.25, 0.11, 0.006, 0.0075, 0.041, 0.089];
  fill("GENERIC", yi.map((y, i) => [`S${i + 1}`, y, vi[i], "", ""])); addModerator("x", [1.1, 1.2, -0.5, -0.2, -0.3, -0.4, -0.2, -0.7, 0.9], "scaleMod");
  await run();
  const texts = [screenText("regressionPanel"), ...await reports()];
  chk("with the note that there are no SEs: both, and they do not contradict each other", texts.every(t => t.includes("Their SEs are not available.") && t.includes(ANOTHER) && !t.includes("fit equally well")), texts[0].slice(0, 700));
  removeTag("scaleModTags", "x");
}

console.log("--- Meta-regression with a GLMM ---");
// Every note of the panel and below the bubble plot must be in both reports. The first study has no events, and one has no value for a moderator
fill("OR", bcg.map((r, i) => [r[0], ...(i ? r.slice(1, 5) : [0, 100, 0, 100]), "", `c${i % 5}`]));
choose("tauMethod", "GLMM");
addModerator("dose <mg>", REF.bcg.ablat);
$("modType").value = "categorical"; addModerator("A & B <i>x</i>", REF.bcg.alloc.map((v, i) => i === 3 ? "" : v)); $("modType").value = "linear";
await run();
const regNotes = [...$("regressionPanel").querySelectorAll(".reg-note"), ...$("bubblePlots").querySelectorAll(".reg-note")].map(n => n.textContent.replace(/\s+/g, " ").replace(/^[ℹ⚠\s]+/, "").trim())
  .filter(t => !/^(\*\*\* p|Enter a weight|The \d+×\d+ variance|Very few|High collinearity)/.test(t));
chk("the panel has its notes: model, studies, clusters, tests, fitted values, plot", ["saturated model", "left out of the regression, because it has no value", "does not use the clusters", "LRT = ", "Standardized residuals are not", "partial residuals"].every(t => regNotes.some(n => n.includes(t))) && regNotes.length === 6, regNotes.join(" // "));
{
  const texts = await reports();
  for (const n of regNotes) chk(`in both reports: ${n.slice(0, 60)}…`, texts.every(t => t.includes(n)), n);
  chk("names that look like HTML stay text", texts.every(t => t.includes("A & B <i>x</i>:random")) && screenText("regressionPanel").includes("A & B <i>x</i>:random") && !$("regressionPanel").querySelector("i, mg"));
}
for (const name of ["dose <mg>", "A & B <i>x</i>"]) removeTag("modTags", name);

console.log("--- Subgroups in the order of the input table, whatever their names ---");
const GROUPS = [["late", 2], ["2", 3], ["__proto__", 2], ["1948", 4], ["1", 2]], named = GROUPS.flatMap(([name, k]) => Array(k).fill(name));
for (const method of ["REML", "GLMM"]) {
  fill("OR", bcg.map((row, i) => [...row.slice(0, 5), named[i], ""])); choose("tauMethod", method);
  await run();
  const order = GROUPS.map(([name, k]) => `${name} ${k}`).join(), rows = [...$("subgroupTable").querySelectorAll("tr")].slice(1, 6).map(r => `${r.cells[0].textContent} ${r.cells[1].textContent}`).join();
  chk(`${method}: on screen`, rows === order, rows);
  const texts = await reports(), at = texts.map(t => { const from = t.lastIndexOf("Subgroup Analysis Results"); return GROUPS.map(([name, k]) => t.indexOf(` | ${name} | ${k} | `, from)); });
  chk(`${method}: in both reports`, at.every(list => list.every((v, i) => v > (list[i - 1] ?? 0))), JSON.stringify(at));
}

console.log("--- Long study names, and names with characters that HTML gives a meaning ---");
// Shown whole in the tables on screen: nowhere else on the page is the whole name to be read, and a cut inside "&amp;" showed "&am..."
const names = ["Abdel-Rahman, Fernandez & Vandenberghe (2019), arm A & B <pilot>", "Supercalifragilisticexpialidocious_trial_without_any_spaces & more"];
fill("OR", bcg.map((r, i) => [names[i] ?? r[0], ...r.slice(1)]));
await run();
for (const [id, table] of [["studyTable", "study table"], ["sensitivityPanel", "leave-one-out table"], ["influenceDiagTable", "influence table"]]) {
  const shown = screenText(id);
  chk(`${table}: both names whole`, names.every(n => shown.includes(n)), shown.slice(0, 300));
}

finish("tests of what the reports say");
