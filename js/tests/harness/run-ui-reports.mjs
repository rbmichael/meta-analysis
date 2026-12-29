// =============================================================================
// run-ui-reports.mjs — what the screen says must also be in the HTML and Word reports
//
//   node js/tests/harness/run-ui-reports.mjs [part]        (1, 2 or 3; run_tests.mjs runs each part as its own process)
//
// 1: moderator names, bubble plots, messages, cluster-robust results and tests of a meta-regression. 2: location-scale models, tests per moderator.
// 3: posterior SD, curved moderators, GLMM regression, subgroups, layout, risk of bias, dark app, titles and notes.
// One block per bug found on 2026-12-23. The numbers themselves are tested in run-ui-datasets.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fill, fillMV, addModerator, modCell, removeTag, upload, run, report, download, screenText, htmlText, wordText, reportPlots, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const bcg = REF.bcg.counts.map((c, i) => [`T${i + 1}`, ...c, "", ""]);
const reports = async () => [htmlText(await report()), await wordText()];
const both = async test => (await reports()).every(test);

const REF_YEAR = [1948, 1949, 1960, 1977, 1973, 1953, 1973, 1980, 1968, 1961, 1974, 1969, 1976];      // dat.bcg$year
const [Y, V] = [[.05, .12, .1, .2, .35, .3, .62, .7, .95, 1.1, 1.3, .15], [.01, .012, .015, .02, .04, .05, .08, .1, .14, .2, .25, .013]];
const small = cluster => Y.map((y, i) => [`S${i + 1}`, y, V[i], "", cluster(i)]);
const setCheck = (id, on) => { if ($(id).checked !== on) $(id).click(); };
const has = async (name, ...texts) => { const got = await reports(); for (const t of texts) chk(`${name}: ${t}`, got.every(r => r.includes(t)), got.map(r => r.includes(t)).join()); };
const between = (t, from, to) => t.slice(t.indexOf(from), t.indexOf(to, t.indexOf(from)));
const bubbles = () => [...document.querySelectorAll("#regressionSection svg, [id*=ubble] svg")];
const clean = svgs => svgs.length > 0 && !svgs.some(s => /NaN|undefined/.test(s.outerHTML));
const ANOTHER = "Another solution of this model fits the data better";
// The rows of the tests per moderator on screen, as they are in the text of a report
const termRows = (id = "regressionPanel") => [...[...$(id).querySelectorAll("details")].find(d => d.textContent.includes("Per-moderator"))?.querySelectorAll("tbody tr") ?? []].map(r => [...r.cells].map(c => c.textContent.trim()).join(" | "));

const PART = process.argv[2];
if (!PART || PART === "1") {
console.log("--- Moderators named like an internal field ---");
const OR = `${Math.exp(REF.bcg.OR["95"].RE[0]).toFixed(3)} 95% CI [${Math.exp(REF.bcg.OR["95"].RE[2]).toFixed(3)}, ${Math.exp(REF.bcg.OR["95"].RE[3]).toFixed(3)}]`;
for (const name of ["vi", "yi", "se", "w", "cluster", "group", "label", "a", "filled"]) {
  fill("OR", bcg);
  addModerator(name, bcg.map((_, i) => i + 1));
  await run();
  chk(`${name}: the pooled estimate stays the same and the moderator is used`, screenText("results").includes(OR) && screenText("regressionPanel").includes(` ${name} `), screenText("results").slice(0, 150));
  removeTag("modTags", name);
}

console.log("--- Bubble plots ---");
fill("OR", bcg);
addModerator("ablat", REF.bcg.ablat);
$("modType").value = "categorical"; addModerator("alloc", REF.bcg.alloc); $("modType").value = "poly2";
addModerator("size", bcg.map((_, i) => i % 5)); $("modType").value = "linear";
await run();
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
  // IRSD is the only one of these with a scale of its own and no name for it
  const names = { IRD: "SE", IRSD: "SE", AHW: "SE (cube-root scale)", OR: "SE (log scale)", MD: "SE" };
  const inTable = t => t.match(/SE(?: \([^)]*scale\))?/)?.[0];
  chk(`${type}: the study table names the scale of the SE: ${names[type]}`, inTable(screenText("studyTable")) === names[type], inTable(screenText("studyTable")));
  chk(`${type}: so do the reports`, await both(t => t.includes(`| ${names[type]} |`)));
}

const paired = [[10, 2.2, 12, 2.0, 30], [11, 3.1, 15, 3.5, 40], [8, 2.0, 9, 1.8, 25], [13, 4.0, 20, 4.5, 50], [12, 2.4, 14, 2.5, 35]];
const says = t => /assumed r = 0\.5/i.test(t);
for (const r of ["", 0.6]) {
  fill("MD_paired", paired.map((v, i) => [`S${i + 1}`, ...v, r, "", ""]));
  await run();
  chk(r === "" ? "blank r: the reports say that 0.5 was assumed" : "no such message when r is given", says(screenText("results")) === (r === "") && await both(t => says(t) === (r === "")), screenText("results").slice(0, 200));
}

console.log("--- Means and SDs from medians, SEs and CIs ---");
{
  // The studies of an analysis in crosscheck_convert.json, with clusters. shown: est, lo and hi of rma() without the studies that have estimated values
  const p = JSON.parse(readFileSync(new URL("../crosscheck_convert.json", import.meta.url))).pooled.find(x => x.type === "ROM"), texts = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === true ? v : String(v)]));
  await upload("sessionFile", "session.json", JSON.stringify({ version: 1, settings: { effectType: p.type, tauMethod: p.method, ciMethod: p.ciMethod, ciLevel: String(p.level) }, moderators: [],
    studies: p.studies.map((s, i) => ({ study: `S${i + 1}`, inputs: texts(s.inputs), cluster: `c${i % 4}`, summary: Object.fromEntries(Object.entries(s.summary).map(([k, v]) => [k, texts(v)])) })) }));
  await run();
  const [est, lo, hi] = p.without.shown.map(v => v.toFixed(3)), note = [...$("results").querySelectorAll(".reg-note")].map(el => el.textContent).find(t => t.includes("estimated from"));
  const line = screenText("results").match(/(RE without the studies with estimated values): (.*? not cluster-robust)/)?.slice(1) ?? [];
  chk("medians: the line on screen", line[1]?.startsWith(`${est}, SE (log scale) = ${p.without.se.toFixed(3)}, 90% CI [${lo}, ${hi}]`), line);
  await has("medians", line.join(" | "), note, $("studyTable").querySelector(".conversion-title").textContent, $("studyTable").lastElementChild.textContent,
    [...$("studyTable").querySelectorAll(".conversion-table tr")].map(r => [...r.cells].map(c => c.textContent).join(" | ")).join(" | "));
  choose("ciLevel", "95"); choose("tauMethod", "REML");
}

console.log("--- Rows of the table that are left out ---");
{
  // A row without an SD, one whose quartiles are clearly skewed (no mean or SD is estimated), and one with a label that looks like markup
  const good = i => ({ study: `S${i}`, inputs: { m1: String(10 + i), sd1: "2", n1: "40", m2: "9", sd2: "2", n2: "40" } });
  const studies = [good(1), { study: "Smith 2001", inputs: { m1: "10", sd1: "", n1: "30", m2: "8", sd2: "2", n2: "30" } }, good(2),
    { study: "Jones 2003", inputs: { m1: "", sd1: "", n1: "200", m2: "8", sd2: "2", n2: "200" }, summary: { 1: { q1: "1", med: "2", q3: "20" } } }, good(3),
    { study: "C <b>& <em>x</em>", inputs: { m1: "10", sd1: "2", n1: "", m2: "8", sd2: "2", n2: "30" } }, good(4)];
  const load = rows => upload("sessionFile", "session.json", JSON.stringify({ version: 1, settings: { effectType: "MD" }, moderators: [], studies: rows }));
  await load(studies);
  await run();
  const shown = [...$("validationWarnings").textContent.matchAll(/(Smith 2001|Jones 2003|C <b>& <em>x<\/em>): (.*?)\. This row is left out\./g)];
  // The reasons of the screen, but for skewed data the reports name the test instead of the advice on what to choose
  const SKEWED = "group 1: The data are significantly skewed", ADVICE = `${SKEWED}, so nothing is estimated. You can choose to estimate anyway, but the result can be far off`;
  chk("left out: three rows on screen, one for the skewness", shown.length === 3 && shown[1][2] === ADVICE, $("validationWarnings").textContent);
  const line = `Left out: ${shown.map(([, label, reason]) => `${label} (${reason === ADVICE ? `${SKEWED} in the test of Shi et al., 2023, so nothing is estimated` : reason})`).join("; ")}.`;
  await has("left out, in the order of the table", line);
  await load(studies.filter(s => /^S\d/.test(s.study)));
  await run();
  chk("no left-out rows: no such text", await both(t => !t.includes("Left out:")));
}

console.log("--- Numbers that were only on screen ---");
// R: rma, trimfill (L0), lm for Egger, PET (yi ~ se) and PEESE (yi ~ vi), robust(rma(yi, vi, mods = ~ se, method = "FE"), cluster),
// hc, and bayesmeta with the app's default priors
fill("GENERIC", small(i => `c${i % 4}`));
choose("clusterCorrection", "CR1");
setCheck("useTrimFill", true); setCheck("useTFAdjusted", true);
await run();
await has("trim-and-fill", "RE (trim-and-fill adjusted) | 0.157, SE = 0.113, 95% CI [-0.063, 0.378] · τ² = 0.140");
await has("bias tests", "Egger’s test (intercept) | 2.931, SE = 0.168, 95% CI [2.558, 3.304]", "FAT — β₁ (bias) | 2.931, SE = 0.168",
  "PET — effect at SE → 0 | -0.226, SE = 0.027, 95% CI [-0.286, -0.165]", "0.044, SE = 0.019, 95% CI [0.001, 0.087]", "0.196, SE = 0.079, 95% CI [0.011, 0.381]");
await has("cluster-robust bias tests", "Egger’s test, cluster-robust (C = 4) | SE = 0.211, t(2) = 13.870 | .005", "PET, cluster-robust (C = 4) | SE = 0.039, t(2) = -5.799 | .028");
await has("Bayes factor", "log(BF₁₀) | 3.518", "does not incorporate cluster-robust adjustment");
choose("clusterCorrection", "CR2");
await run();
await has("cluster-robust bias tests, CR2", "Egger’s test, cluster-robust (C = 4) | SE = 0.171, t(2.8) = 17.182 | < .001", "PET, cluster-robust (C = 4) | SE = 0.032, t(2.9) = -7.110 | .006");
setCheck("useTFAdjusted", false); setCheck("useTrimFill", false);

console.log("--- Why there is no cluster-robust interval ---");
fill("GENERIC", small(() => "same"));
await run();
const why = "Cluster-robust SE: Need at least 2 clusters for robust SE.";
chk("one cluster: on screen", screenText("results").includes(why), screenText("results").slice(0, 200));
await has("one cluster", why);
// metafor: robust(rma(y, v, mods = ~ g), cluster). Category z occurs only in cluster c5, so its coefficient has no robust SE: R gives 0.030 (CR2: 0.034), which leaves out what is not known about z
fill("GENERIC", small(i => `c${i % 6}`));
$("modType").value = "categorical"; addModerator("kind", Y.map((_, i) => "aabbbz"[i % 6]));
const lonely = "— = the robust SE of kind:z cannot be determined: without one of the clusters, this coefficient could not be estimated, or only very poorly. For example, a category occurs in only one cluster, or a slope rests on two clusters.";
const cells = name => [...document.querySelectorAll("#regressionPanel .reg-table tr")].filter(tr => tr.cells[0].textContent.trim() === name).map(tr => [...tr.cells].slice(-5).map(td => td.textContent.trim()).join(" | "))[0];
for (const [correction, numbers] of [["CR1", "0.085 | 1.860 | 3 | .160"], ["CR2", "0.074 | 2.145 | 2.5 | .138"]]) {
  choose("clusterCorrection", correction);
  await run();
  chk(`a category in one cluster, ${correction}: on screen, with the reason`, screenText("regressionPanel").includes(lonely) && cells("kind:z") === "— | — | — | — | [—, —]" && cells("kind:b").startsWith(`${numbers} | `), `${cells("kind:z")}; ${cells("kind:b")}`);
  await has(`a category in one cluster, ${correction}`, lonely, `| ${numbers} |`, "| — | — | — | — | [—, —] |");
}
// The warning names the tests that have fewer than 4 df, and not the coefficient that has no test
chk("  the warning about few df does not name a coefficient without a test", /tests? of intercept and kind:b ha/.test(screenText("regressionPanel")) && !/tests? of [^.]*kind:z/.test(screenText("regressionPanel")), screenText("regressionPanel").match(/⚠.{200}/)?.[0]);
removeTag("modTags", "kind"); $("modType").value = "linear";
// Only cluster c0 has other SEs than the rest, so the line of Egger's test rests on it
fill("GENERIC", Y.map((y, i) => [`S${i + 1}`, y, i === 0 ? 0.02 : i === 6 ? 0.09 : 0.04, "", `c${i % 6}`]));
await run();
const noLine = "(without one of the clusters, this coefficient could not be estimated, or only very poorly)";
chk("Egger, FAT and PET rest on one cluster: on screen", screenText("pubBiasStats").split(noLine).length === 4, screenText("pubBiasStats").slice(0, 900));
await has("Egger, FAT and PET rest on one cluster", `Egger’s test, cluster-robust (C = 6) | SE = — ${noLine} | —`, `FAT, cluster-robust (C = 6) | SE = — ${noLine} | —`, `PET, cluster-robust (C = 6) | SE = — ${noLine} | —`);
// 2 clusters: a pooled effect has a robust SE, the tests for bias and a regression (2 coefficients) have none
fill("GENERIC", small(i => `c${i % 2}`)); addModerator("x", Y.map((_, i) => i));
await run();
const noBias = "No cluster-robust versions of Egger’s test, FAT and PET: they need at least 3 clusters.", noReg = "Cluster-robust SE: 2 clusters are too few for 2 coefficients; robust SE not available.";
chk("2 clusters: on screen", screenText("pubBiasStats").includes(noBias) && screenText("regressionPanel").includes(noReg), `${screenText("pubBiasStats").slice(-400)}\n${screenText("regressionPanel").slice(0, 400)}`);
await has("2 clusters", noBias, noReg);
removeTag("modTags", "x");
fill("OR", bcg.map((r, i) => [...r.slice(0, -1), `c${i % 5}`]));
choose("tauMethod", "MH");
await run();
const noMH = "The pooled result does not use the clusters: M-H and Peto have no cluster-robust SE.";
chk("Mantel-Haenszel: on screen", screenText("results").includes(noMH));
await has("Mantel-Haenszel", noMH);
fill("OR", bcg.map((r, i) => [...r.slice(0, -2), i ? "ab"[i % 2] : "", `c${i % 5}`]));
await run();
const NOTES = ["1 study without a group not included.", "SEs within groups are not cluster-robust.", "Groups are pooled with inverse-variance (DL) weights."];
for (const [i, t] of (await reports()).entries())
  for (const [what, from, to] of [["subgroup table", "Subgroup Analysis", "Influence"], ["orchard plot", "Orchard plot of", "Caterpillar"]])
    chk(`${what}: notes on the groups in the ${["HTML", "Word"][i]} report`, NOTES.every(n => between(t, from, to).includes(n)), between(t, from, to).slice(-300));
choose("tauMethod", "REML");
fill("OR", bcg);
await run();
chk("no such message without clusters", (await reports()).every(t => !t.includes("Cluster-robust SE")));

console.log("--- Cluster-robust tests of a meta-regression ---");
// Every number from clubSandwich (CR2: Wald_test with HTZ, linear_contrast) and metafor's robust() (CR1): scripts/crosscheck_cluster.R, with the R calls
{
  const { datasets } = JSON.parse(readFileSync(new URL("../crosscheck_cluster.json", import.meta.url)));
  // p.adjust(c(x, g), "holm") of the p-values of the two tests of "random 16" (x+g) in R
  const HOLM = { CR2: { x: 0.0113079729856, g: 0.0652662193194 }, CR1: { x: 0.0164811809499, g: 0.0860309221586 } };
  const f = v => v !== 0 && Math.abs(v) < 0.00095 ? v.toFixed(1 - Math.floor(Math.log10(Math.abs(v)))) : v.toFixed(3);
  const p3 = v => v < 0.001 ? "< .001" : v.toFixed(3).slice(1), running = v => v < 0.001 ? "< .001" : `= ${p3(v)}`, dfOf = (df, cr) => cr === "CR1" ? String(df) : df.toFixed(1);
  const panel = () => screenText("regressionPanel").replace(/\u00a0/g, " ");
  const load = name => {
    const d = datasets.find(d => d.name === name), { yi, vi, cluster, x, g } = d.data;
    fill("GENERIC", yi.map((y, i) => [`S${i + 1}`, y, vi[i], "", `c${cluster[i]}`]));
    addModerator("x", x); $("modType").value = "categorical"; addModerator("g", g); $("modType").value = "linear";
    return d.cases.find(c => c.label === "x+g");
  };
  const unload = () => ["x", "g"].forEach(n => removeTag("modTags", n));
  // The result of a contrast on screen: the cells of its two lines, and the notes
  const contrast = L => {
    const section = $("regressionPanel").querySelector(".contrast-section"), inputs = [...section.querySelectorAll(".contrast-weight")];
    inputs.forEach((input, i) => { input.value = String(L[i] ?? 0); });
    section.querySelector(".contrast-test-btn").click();
    const out = section.querySelector(".contrast-result");
    return { rows: [...out.querySelectorAll("tbody tr")].map(r => [...r.cells].map(c => c.textContent.trim())), notes: out.textContent.replace(/\s+/g, " "), head: [...out.querySelectorAll("th")].map(c => c.textContent.trim()).join(" | ") };
  };
  const NONE = "—,—,—,—,[—, —]";                                           // SE, t, df, p and interval of a robust contrast without a test
  const FEW = "The cluster-robust test of this contrast has fewer than 4 df: its p-value and confidence interval cannot be trusted. ";

  // A number and a category of three levels, 10 clusters
  const c = load("random 16");
  chk("random 16: three levels of g", c.colNames.join() === "intercept,x,g:b,g:c", c.colNames.join());
  choose("mccMethod", "holm");
  for (const cr of ["CR2", "CR1"]) {
    choose("clusterCorrection", cr);
    await run();
    const [QM, ...terms] = c.tests, texts = await reports(), [html] = [await report()];
    const q = QM[cr], line = `Robust QM F(${q.df1}, ${dfOf(q.df2, cr)}) = ${f(q.F)}, p ${running(q.p)}`;
    chk(`${cr}: robust QM below the ordinary one`, panel().includes(line) && panel().indexOf(line) > panel().indexOf(" QM χ²(3)") && panel().includes(" QM χ²(3)") && texts.every(t => t.includes(line)), `${line}\n${panel().slice(0, 500)}`);
    const rows = termRows();
    for (const t of terms) {
      const w = t[cr], cells = `${f(w.F)} | ${dfOf(w.df2, cr)} | ${p3(w.p)} | ${p3(HOLM[cr][t.name])}`, row = rows.find(r => r.startsWith(`${t.name} |`));
      chk(`${cr}: robust test of ${t.name}, adjusted with Holm, on screen and in both reports`, row?.endsWith(` | ${cells}`) && texts.every(r => r.includes(` | ${cells} |`)), `${cells}\n${rows.join("\n")}`);
    }
    const head = "Rob. F | Rob. df | Rob. p | Rob. p (Holm)";
    chk(`${cr}: the columns of the table`, [...$("regressionPanel").querySelectorAll("th")].map(h => h.textContent.replace("?", "").trim()).join(" | ").includes(head) && texts.every(t => t.includes(head)));
    const method = cr === "CR2" ? "Robust QM and Rob. F: HTZ test with the cluster-robust SEs (Tipton & Pustejovsky, 2015)." : "Robust QM and Rob. F: F = Wald statistic with the cluster-robust SEs, divided by the number of coefficients tested; C − p denominator df.";
    const ignore = "The ordinary QM, the ordinary tests and the LRT ignore the clusters.";
    chk(`${cr}: what the tests are, and which ignore the clusters`, [panel(), ...texts].every(t => t.includes(method) && t.includes(ignore) && t.includes("Rob. df = denominator df of Rob. F.")), panel().slice(0, 900));
    chk(`${cr}: the paper of the HTZ test is cited with CR2 only`, texts.every(t => t.includes("Tipton, E., & Pustejovsky, J. E. (2015)") === (cr === "CR2")) && html.includes("10.3102/1076998615606099") === (cr === "CR2"));
    for (const { L, [cr]: w } of c.contrasts) {
      const got = contrast(L), want = ["Robust", null, f(w.se[0]), f(w.t[0]), dfOf(w.df[0], cr), p3(w.p[0]), `[${f(w.lo95[0])}, ${f(w.hi95[0])}]`];
      chk(`${cr}: contrast ${L}: a second line with the robust t test`, got.rows.length === 2 && got.rows[0][0] === "Ordinary" && want.every((v, i) => v === null || got.rows[1][i] === v) && got.rows[1][1] === got.rows[0][1]
        && got.head === "Test | Estimate | SE | z or t | df | p | 95% CI" && got.notes.includes(`Robust = with the cluster-robust SE, ${cr === "CR2" ? "CR2 with Satterthwaite df" : "CR1 with C − p df"}.`) && !got.notes.includes("fewer than 4 df"), `${want.join(" | ")}\n${got.rows.join("\n")}`);
    }
  }
  choose("mccMethod", "none"); choose("clusterCorrection", "CR2");
  await run();
  chk("without a correction for several tests: no adjusted robust p", panel().includes("Rob. F") && !panel().includes("(Holm)") && await both(t => !t.includes("(Holm)")));
  unload();

  // lonely 1: a level of g in one cluster only. No test of all moderators, of g, or of a contrast with that level; x has one
  {
    const d = load("lonely 1"), why = "without one of the clusters, some combination of the coefficients could not be estimated, or only very poorly";
    await run();
    const texts = [panel(), ...await reports()], x = d.tests.find(t => t.name === "x").CR2;
    chk("a level in one cluster: why there is no robust QM", texts.every(t => t.includes(`Robust QM: — (no test: ${why})`)), panel().slice(0, 600));
    const note = "— = no robust test of g: without one of the clusters, the coefficient could not be estimated, or only very poorly.";
    chk("  nor a test of g, and x has one", texts.every(t => t.includes(note)) && termRows().find(r => r.startsWith("g |"))?.endsWith(" | — | — | —") && termRows().find(r => r.startsWith("x |"))?.endsWith(` | ${f(x.F)} | ${x.df2.toFixed(1)} | ${p3(x.p)}`), termRows().join("\n"));
    const got = contrast(d.contrasts[0].L);
    chk("  nor of a contrast with that level", got.rows[1].slice(2).join() === NONE && got.notes.includes("— = no robust test: without one of the clusters, this combination of the coefficients could not be estimated, or only very poorly."), `${got.rows.join("\n")}\n${got.notes}`);
    // g has no robust test and does not count: p of x, .00058 in R, stays as it is (with two tests it would be .001)
    choose("mccMethod", "holm"); await run();
    const holm = [panel(), ...await reports()];
    chk("  the robust tests are counted on their own", holm.every(t => /Holm correction applied across (m\s*=\s*)?2 moderator tests, and across 1 robust test\./.test(t)) && termRows().find(r => r.startsWith("x |"))?.endsWith(" | < .001 | < .001"), `${termRows().join("\n")}\n${holm[0].match(/Holm correction[^.]*\./)?.[0]}`);
    choose("mccMethod", "none");
    unload();
  }

  // random 17: too few clusters for the joint test of all moderators with CR2 (df2 < 0 in R); the others have one. With CR1 there is one
  {
    const d = load("random 17"), why = "there are too few clusters, or they are too unequal, for a test of so many coefficients at once";
    await run();
    const texts = [panel(), ...await reports()];
    chk("too few clusters for so many coefficients: why there is no robust QM", d.tests[0].CR2.F === null && texts.every(t => t.includes(`Robust QM: — (no test: ${why})`)), panel().slice(0, 600));
    chk("  the tests of x and of g are there", ["x", "g"].every(n => { const w = d.tests.find(t => t.name === n).CR2; return termRows().find(r => r.startsWith(`${n} |`))?.endsWith(` | ${f(w.F)} | ${dfOf(w.df2, "CR2")} | ${p3(w.p)}`); }), termRows().join("\n"));
    // No warning for the joint tests, although x has 1.3 denominator df: it is one coefficient, and the warning for the coefficients names it
    chk("  one warning for the coefficients, none for the joint tests", panel().split("fewer than 4 df").length === 2 && panel().includes("The cluster-robust tests of intercept, x, g:b and g:c have fewer than 4 df"), panel().match(/.{200}fewer than 4 df/g)?.join(" / "));
    // A contrast with 1.4 df: the numbers, and the warning
    const w = d.contrasts[0].CR2, got = contrast(d.contrasts[0].L);
    chk("a contrast with fewer than 4 df: the warning at the contrast", w.df[0] < 4 && got.rows[1][4] === w.df[0].toFixed(1) && got.rows[1][5] === p3(w.p[0]) && got.notes.includes(`⚠ ${FEW}`), `${got.rows.join("\n")}\n${got.notes}`);
    choose("clusterCorrection", "CR1");
    await run();
    const q = d.tests[0].CR1;
    chk("  and with CR1 the test of all moderators", [panel(), ...await reports()].every(t => t.includes(`Robust QM F(${q.df1}, ${q.df2}) = ${f(q.F)}, p ${running(q.p)}`)), panel().slice(0, 600));
    choose("clusterCorrection", "CR2");
    unload();
  }

  // Levels b and c without residuals: their coefficients have SEs, but their difference has no variance. And a moderator with one category, which has no test at all
  {
    const sets = [["a", 6, 0.1], ["b", 4, 0], ["c", 4, 0]], rows = sets.flatMap(([g, clusters, spread], n) => Array.from({ length: 3 * clusters }, (_, i) => {
      const cl = Math.floor(i / 3); return { g, row: [`${g}${i}`, 0.2 * n + spread * Math.sin(7 * n + 3 * cl + i), 0.01, "", `${g}${cl}`] }; }));
    fill("GENERIC", rows.map(r => r.row));
    $("modType").value = "categorical"; addModerator("g", rows.map(r => r.g)); addModerator("one", rows.map(() => "same")); $("modType").value = "linear";
    for (const cr of ["CR2", "CR1"]) {
      choose("clusterCorrection", cr);
      await run();
      const why = `the cluster-robust variance of some combination of the coefficients is 0, because its studies have no residuals${cr === "CR1" ? ", or because there are too few clusters" : ""}`;
      const texts = [panel(), ...await reports()];
      chk(`${cr}: a difference without residuals: why there is no test of all moderators, and of g`, texts.every(t => t.includes(`Robust QM: — (no test: ${why})`) && t.includes(`— = no robust test of g: ${why}.`)) && termRows()[0].endsWith(" | — | — | —"), `${panel().slice(0, 700)}\n${termRows().join("\n")}`);
      chk(`  ${cr}: a moderator with one category has no robust test either`, termRows()[1]?.startsWith("one | no test: only one category") && (await reports()).every(t => /one \| no test: only one category in the studies used \|( — \|){6}/.test(t)), termRows()[1]);
      const got = contrast([0, -1, 1]);
      chk(`  ${cr}: nor of the contrast`, got.rows[1].slice(2).join() === NONE && got.notes.includes(`— = no robust test: ${why.replace("some combination", "this combination")}.`), `${got.rows.join("\n")}\n${got.notes}`);
    }
    choose("clusterCorrection", "CR2");
    ["g", "one"].forEach(n => removeTag("modTags", n));
  }

  // Without Cluster IDs there are no robust tests, and nothing about them
  fill("GENERIC", datasets.find(d => d.name === "random 16").data.yi.map((y, i) => [`S${i + 1}`, y, 0.05, "", ""]));
  addModerator("x", datasets.find(d => d.name === "random 16").data.x);
  await run();
  const bare = contrast([0, 1]);
  chk("no Cluster IDs: no robust test, column or note, and one line for a contrast", [panel(), ...await reports()].every(t => !/Robust QM|Rob\. |ignore the clusters/.test(t)) && bare.rows.length === 1 && !bare.notes.includes("Robust"), panel().slice(0, 600));
  removeTag("modTags", "x");
}
}

if (!PART || PART === "3") {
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
// rma(yi, vi, mods = ~ x + I(x^2), scale = ~ ablat, data = d, method = "REML")
addModerator("ablat", REF.bcg.ablat, "scaleMod");
await run();
chk("location-scale model, quadratic term of the year", ["year is centred at 1966.2", "year 0.041 0.010", "ablat 0.230 0.166"].every(t => screenText("regressionPanel").includes(t)), screenText("regressionPanel").slice(0, 700));
await has("location-scale model", "year is centred at 1966.2", "year | 0.041 | 0.010", "ablat | 0.230 | 0.166");
chk("  and no other solution fits better: no warning", !screenText("regressionPanel").includes(ANOTHER) && await both(t => !t.includes(ANOTHER)));
removeTag("scaleModTags", "ablat");
removeTag("modTags", "year");
}

if (!PART || PART === "2") {
console.log("--- Location-scale model: another solution fits better ---");
// The numbers shown are those that metafor finds with ML, and so is the better solution (scripts/ui_reference.R)
choose("tauMethod", "ML");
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
choose("tauMethod", "REML");

console.log("--- Tests per moderator, moderators with one category, studies left out ---");
{
  const ONE = "no test: only one category in the studies used", IN_ONE = "no test: a moderator in it has only one category in the studies used", SITE = "A & B <i>site</i>", LEFT = "2 studies left out of the location-scale model, because they have no usable value for a moderator.";
  const add = (name, values, type = "linear", prefix = "mod") => { $(`${prefix}Type`).value = type; addModerator(name, values, prefix); $(`${prefix}Type`).value = "linear"; };
  // Without studies 3 (no year) and 14 (a year that is not a number), the site is the same everywhere. R: the tests of the fixture "tests per moderator", fixture_location_scale.mjs
  fill("OR", [...bcg, ["T14", 5, 95, 10, 90, "", ""]]);
  add("year", [...REF_YEAR.map((y, i) => i === 2 ? "" : y), "abc"]); add("alloc", [...REF.bcg.alloc, "random"], "categorical");
  add("ablat", [...REF.bcg.ablat, 40], "linear", "scaleMod"); add(SITE, REF_YEAR.map((_, i) => i === 2 ? "b" : "a").concat("c"), "categorical", "scaleMod");
  choose("ciMethod", "t");
  await run();
  // R: as in the fixture, with scale = ~ I((ablat - 33) / 10)
  const rows = ["Location | year | 4.183 | F(1, 8) | .075", "Location | alloc | 0.615 | F(2, 8) | .565", "Scale | ablat | 0.195 | F(1, 10) | .668", `Scale | ${SITE} | ${ONE}`];
  const texts = await reports();
  chk("location-scale model: the rows on screen", termRows().join("\n") === rows.join("\n"), termRows().join("\n"));
  for (const r of rows) chk(`  in both reports: ${r}`, texts.every(t => t.includes(` | ${r} | `)), texts.map(t => between(t, "Per-moderator tests", "Fitted values")).join("\n"));
  chk("  a name is not read as HTML", ![...$("regressionPanel").querySelectorAll("i")].some(i => i.textContent === "site"));
  chk("  studies left out, on screen and once in each report", screenText("regressionPanel").includes(`⚠ ${LEFT}`) && texts.every(t => t.split(LEFT).length === 2), screenText("regressionPanel").slice(0, 700));
  chk("  the bubble plots and tables do not show the study without a year", texts.every(t => t.includes("Location-Scale Model | k = 12 ·")));

  const IGNORES = "The location-scale model ignores the clusters: its SEs are not cluster-robust.";
  chk("  no Cluster IDs: no note on clusters", [screenText("regressionPanel"), ...texts].every(t => !t.includes("ignores the clusters")));

  // One moderator for each part: these tests are those of the whole model, which are shown already
  removeTag("modTags", "alloc"); removeTag("scaleModTags", SITE);
  await run();
  chk("one location and one scale moderator: no separate tests, but the studies left out", !termRows().length && await both(t => !t.includes("Per-moderator tests") && t.includes(LEFT)) && screenText("regressionPanel").includes(LEFT), screenText("regressionPanel").slice(0, 600));

  // Without a result, the reason and the studies left out
  add("same", [...REF_YEAR.map((_, i) => i === 2 ? 5 : 1), 2]);
  await run();
  chk("location-scale model without a result: also the studies left out", screenText("regressionPanel").endsWith(LEFT) && await both(t => /has the same value in all studies[^|]*\| 2 studies left out of the location-scale model/.test(t)), screenText("regressionPanel"));
  // With Cluster IDs: the location-scale model and the permutation test ignore them, and say so
  removeTag("modTags", "same");
  fill("OR", bcg.map((r, i) => [...r.slice(0, -1), `c${i % 6}`]));
  removeTag("modTags", "year"); removeTag("scaleModTags", "ablat");
  add("ablat", REF.bcg.ablat, "linear", "scaleMod"); add("year", REF_YEAR);
  await run();
  chk("location-scale model with Cluster IDs: it ignores them, once in each text", [screenText("regressionPanel"), ...await reports()].every(t => t.split(IGNORES).length === 2), screenText("regressionPanel").slice(0, 700));
  removeTag("scaleModTags", "ablat");
  const permutation = async () => { choose("permIter", "99"); $("permRunBtn").click(); await until("permutation test", () => $("permResults").textContent); return [screenText("permResults"), ...await reports()]; };
  const PERM = "The permutation test ignores the clusters: it treats all effects as independent.";
  await run();
  chk("permutation test with Cluster IDs: it ignores them, once in each text", (await permutation()).every(t => t.split(PERM).length === 2), screenText("permResults"));
  chk("  the robust QM has a help button", $("regressionPanel").querySelectorAll('[data-help="mreg.robust"]').length === 1);
  fill("OR", bcg); removeTag("modTags", "year"); add("year", REF_YEAR);
  await run();
  chk("  without Cluster IDs: no note, no button", (await permutation()).every(t => !t.includes("ignores the clusters")) && !$("regressionPanel").querySelector('[data-help="mreg.robust"]'));
  removeTag("modTags", "year");
  fill("OR", [...bcg, ["T14", 5, 95, 10, 90, "", ""]]);
  add("year", [...REF_YEAR.map((y, i) => i === 2 ? "" : y), "abc"]); add("same", [...REF_YEAR.map((_, i) => i === 2 ? 5 : 1), 2]);
  const REG_LEFT = LEFT.replace("the location-scale model", "the regression");
  for (const method of ["REML", "GLMM"]) {
    choose("tauMethod", method); await run();
    chk(`${method}: a meta-regression without a result, too`, screenText("regressionPanel").endsWith(REG_LEFT) && await both(t => t.split(REG_LEFT).length === 2), screenText("regressionPanel"));
  }
  removeTag("modTags", "same");

  // Meta-regression, inverse variance and GLMM
  add(SITE, REF_YEAR.map((_, i) => i === 2 ? "b" : "a").concat("c"), "categorical");
  $("interactTermA").value = "year"; $("interactTermB").value = SITE; $("addInteraction").click();
  for (const method of ["GLMM", "REML"]) {
    choose("tauMethod", method); await run();
    const got = await reports();
    chk(`${method}: a moderator with one category, and its interaction, on screen`, termRows().includes(`${SITE} | ${ONE}`) && termRows().includes(`year×${SITE} | ${IN_ONE}`), termRows().join("\n"));
    chk(`${method}: in both reports`, got.every(t => t.includes(` | ${SITE} | ${ONE} | — | `) && t.includes(` | year×${SITE} | ${IN_ONE} | — | `)), between(got[0], "Per-moderator omnibus", "Fitted"));
    chk(`${method}: the studies left out, once`, screenText("regressionPanel").split(REG_LEFT).length === 2 && got.every(t => t.split(REG_LEFT).length === 2), screenText("regressionPanel").slice(0, 700));
  }
  choose("mccMethod", "bonferroni"); await run();
  chk("Bonferroni: moderators without a test do not count", (c => c.length === 7 && c[6] === c[4])(termRows().find(r => r.startsWith("year |")).split(" | ")) && screenText("regressionPanel").includes("across m = 1 moderator test.") && await both(t => t.includes("Bonferroni correction applied across 1 moderator test.")), termRows().join("\n"));
  choose("mccMethod", "none"); await run();
  $("permRunBtn").click();
  await until("permutation test", () => /\d+ permutations/.test($("permResults").textContent));
  chk("permutation test: offered", $("permSection").style.display === "");
  chk("permutation test: the same reason", termRows("permResults").includes(`${SITE} | ${ONE}`) && await both(t => t.includes(` | ${SITE} | ${ONE} | — | `) && t.split(ONE).length === 3), termRows("permResults").join("\n"));
  removeTag("modTags", "year");
  fill("OR", bcg); bcg.forEach((_, i) => { modCell(i + 1, SITE).value = "a"; });
  await run();
  chk("the only moderator has one category: said on screen, not folded away, and in both reports", termRows().join() === `${SITE} | ${ONE}` && $("regressionPanel").querySelector("details[open]") && await both(t => t.includes(` | ${SITE} | ${ONE} | — | — | `) && !t.includes("left out of the regression")), termRows().join());
  chk("  and no permutation test is offered, as there is nothing to permute", $("permSection").style.display === "none");
  // Two such moderators: nothing to correct, so no word about a correction
  add("country", bcg.map(() => "x"), "categorical"); choose("mccMethod", "holm");
  await run();
  chk("no moderator has a test: no Holm correction, column or reference", termRows().length === 2 && !/Holm/.test(screenText("regressionPanel")) && await both(t => t.includes(` | country | ${ONE} | `) && !t.includes("Holm")), screenText("regressionPanel").slice(-900));
  removeTag("modTags", "country"); choose("mccMethod", "none");
  removeTag("modTags", SITE); choose("ciMethod", "normal");
}

console.log("--- Location-scale model: a category with one study ---");
// With REML, that study says nothing about a τ² of its own; with ML it does, but its best τ² is 0. metafor stops with an error for both.
// With ML and the coefficient of that category kept at −40 (alpha =), metafor gives the SE of the other one
{
  const yi = [.1, .5, .3, .9, -.2, .4, .6, 1.4], vi = [.02, .03, .05, .04, .02, .06, .03, .05];
  fill("GENERIC", yi.map((y, i) => [`S${i + 1}`, y, vi[i], "", ""]));
  $("modType").value = $("scaleModType").value = "categorical";
  addModerator("g", [..."aaaaaaab"]); addModerator("g", [..."aaaaaaab"], "scaleMod"); addModerator("h", [..."cccccccc"], "scaleMod");
  $("modType").value = $("scaleModType").value = "linear";
  const DESIGN = "⚠ The scale coefficients cannot be estimated with REML, usually because a category has only one or two studies.", ZERO = "There is no SE for the scale coefficient g:b, because τ² is estimated as 0 for some studies.";
  for (const [method, says, not] of [["REML", DESIGN, ZERO], ["DL", DESIGN, ZERO], ["ML", ZERO, "with REML"]]) {
    choose("tauMethod", method);
    await run();
    const texts = [screenText("regressionPanel"), ...(await reports()).map(t => between(t, "Location-Scale Model |", "References |"))];
    chk(`${method}: the reason why there are no SEs, on screen and in both reports`, texts.every(t => t.includes(says) && !t.includes(not)), texts[0].slice(0, 900));
    if (method !== "ML") chk("  and that the LR test of the scale moderators is not valid", texts.every(t => t.includes("LR test (scale mods): χ²(1) = 0.000, p > .999") && t.includes("Not valid either: the LR test of the scale moderators,")), texts[0].slice(0, 900));
    if (method === "ML") chk("  the SE, test and interval of the intercept are those of metafor", texts[0].includes("intercept -2.455 0.709 -3.462 < .001 [-3.845, -1.065]") && texts.slice(1).every(t => t.includes(" | intercept | -2.455 | 0.709 | -3.462 | < .001 | [-3.845, -1.065] | ")), texts[1].slice(0, 2500));
    const rows = [`Scale | g | ${method === "ML" ? "no test: its coefficient has no SE" : "no test: there are no SEs of γ"}`, "Scale | h | no test: only one category in the studies used"];
    chk("  no test of g, because it has no SE; only h has one category: on screen and in both reports", rows.every(r => termRows().includes(r) && texts.slice(1).every(t => t.includes(` | ${r} | `))), termRows().join("\n"));
    chk("  no message that the search did not converge", $("convergenceToast").hidden, $("convergenceToast").textContent);
  }
  choose("tauMethod", "REML");
  for (const [tags, name] of [["modTags", "g"], ["scaleModTags", "g"], ["scaleModTags", "h"]]) removeTag(tags, name);

  // The same, and another solution fits better (R: by 0.596, with the restricted likelihood and optim() from many starting points): both are said, and they do not contradict each other
  const rows = [[.31, .06, .81], [-.59, .11, -3.49], [.71, .03, -2.14], [.06, .07, -.23], [.05, .04, 2.92], [.43, .01, 2.78], [.72, .04, -1.18], [.6, .04, -3.41], [.64, .1, -3.12], [.34, .07, -.96], [.62, .13, .87]];
  fill("GENERIC", rows.map(([y, v], i) => [`S${i + 1}`, y, v, "", ""]));
  $("modType").value = $("scaleModType").value = "categorical";
  addModerator("g", [..."aaaaaaaaaab"]); addModerator("g", [..."aaaaaaaaaab"], "scaleMod");
  $("modType").value = $("scaleModType").value = "linear";
  addModerator("x", rows.map(r => r[2]), "scaleMod");
  await run();
  const texts = [screenText("regressionPanel"), ...await reports()];
  chk("with another solution that fits better: both warnings, without a contradiction", texts.every(t => t.includes(DESIGN) && t.includes("So there are no SEs of γ. Not valid either") && t.includes(`${ANOTHER} than the one shown here: its log-likelihood is 0.596 higher`) && !t.includes("fit equally well")), texts[0].slice(0, 1200));
  for (const [tags, name] of [["modTags", "g"], ["scaleModTags", "g"], ["scaleModTags", "x"]]) removeTag(tags, name);

  // With a lower limit for τ², the search stopped too early here, and a message said so (tests.js: "very small variances")
  fill("GENERIC", [-3.2, 2.5, -2.7, -1.6, 8.2, -2.3, -.7].map((y, i) => [`S${i + 1}`, y / 1000, [12, 11, 3, 2, 19, 13, 1][i] / 1e6, "", ""]));
  addModerator("z", [.7, .1, -.9, -1.7, -1.8, 1.3, 1.7], "scaleMod"); choose("tauMethod", "ML");
  await run();
  chk("very small variances: no SEs, and no message that the search did not converge", $("convergenceToast").hidden && screenText("regressionPanel").includes("Their SEs are not available"), $("convergenceToast").textContent + screenText("regressionPanel").slice(0, 700));
  await has("very small variances", "Their SEs are not available");
  removeTag("scaleModTags", "z"); choose("tauMethod", "REML");
}

console.log("--- Location-scale model: only some scale coefficients are infinite ---");
// The effects of studies 11 to 15 are nearly equal, so the τ² of their category is 0. Expected: metafor, rma(yi, vi, scale = ~ g + x), REML, with the infinite coefficient kept at −40 (alpha =).
// Without that it gives the same, and SEs of about 60,000 for the infinite ones. The names must not be read as HTML
{
  const yi = [.1, .9, .3, 1.2, -.4, .3, .7, -.1, .5, .95, .3, .31, .29, .3, .32], vi = [.02, .03, .05, .04, .02, .03, .02, .04, .03, .05, .05, .04, .03, .04, .03], x = [1, 3, 2, 5, 4, 2, 1, 4, 3, 5, 1, 2, 3, 4, 5], NAME = "a<b>c & d";
  const OLD = "The scale coefficients cannot be estimated reliably, usually because τ² is estimated as 0 for some or all studies. Their SEs are not available, and other values of γ fit equally well. If τ² is 0 for some studies but not for all, I² and the largest τ² are only approximate.";
  const WHY = "because τ² is estimated as 0 for some studies.", USE = "This does not affect the SEs that are shown.", APPROXIMATE = "only approximate";
  const start = (groups, withX = true) => {
    fill("GENERIC", yi.map((y, i) => [`S${i + 1}`, y, vi[i], "", ""]));
    $("scaleModType").value = "categorical"; addModerator(NAME, groups, "scaleMod"); $("scaleModType").value = "linear";
    if (withX) addModerator("x", x, "scaleMod");
  };
  const all = async () => { await run(); return [screenText("regressionPanel"), ...(await reports()).map(t => between(t, "Location-Scale Model |", "References |"))]; };
  const stop = names => { for (const name of names) removeTag("scaleModTags", name); };
  // The numbers of a row of the scale table, the last one with this name: SE, statistic, p and interval
  const scaleRow = name => [...$("regressionPanel").querySelectorAll("tr")].filter(r => r.cells[0]?.textContent.trim() === name && r.cells.length === 7).map(r => [...r.cells].slice(0, 6).map(c => c.textContent.trim()).join(" | ")).at(-1);

  start([..."aaaaabbbbbccccc"]);
  for (const [ci, x_row, first] of [["normal", "x | 0.614 | 0.423 | 1.453 | .146 | [-0.214, 1.442]", "intercept | -3.461 | 1.636 | -2.116 | .034 | [-6.666, -0.255]"], ["t", "x | 0.614 | 0.423 | 1.453 | .174 | [-0.316, 1.544]", "intercept | -3.461 | 1.636 | -2.116 | .058 | [-7.060, 0.139]"]]) {
    choose("ciMethod", ci);
    const texts = await all(), note = `⚠ There is no SE for the scale coefficient ${NAME}:c, ${WHY} Other values of this coefficient fit equally well. ${USE}`;
    chk(`${ci}: the note names the infinite coefficient, on screen and in both reports`, texts.every(t => t.includes(note) && !t.includes(APPROXIMATE)), texts.map(t => t.slice(0, 700)).join("\n"));
    chk(`${ci}: SEs, tests and intervals of the finite ones are those of metafor`, scaleRow("x") === x_row && scaleRow("intercept") === first && texts.slice(1).every(t => t.includes(` | ${x_row} | `) && t.includes(` | ${first} | `)), [scaleRow("x"), scaleRow("intercept"), texts[1].slice(0, 2500)].join("\n"));
    chk(`${ci}: none for the infinite one`, / \| -\d+(\.\d+)? \| — \| — \| — \| [^\d]*$/.test(scaleRow(`${NAME}:c`)) && texts.slice(1).every(t => t.includes(` | ${scaleRow(`${NAME}:c`)} | `)), scaleRow(`${NAME}:c`));
    const rows = [`Scale | ${NAME} | no test: some of its coefficients have no SE`, `Scale | x | 2.112 | ${ci === "t" ? "F(1, 11)" : "χ²(1)"} | ${ci === "t" ? ".174" : ".146"}`];
    chk(`${ci}: a test of x, and why there is none of the category`, rows.every(r => termRows().includes(r) && texts.slice(1).every(t => t.includes(` | ${r} | `))) && !texts.some(t => /QMscale|M scale/.test(t)), termRows().join("\n"));
    chk(`${ci}: no message that the search did not converge`, $("convergenceToast").hidden, $("convergenceToast").textContent);
  }
  choose("ciMethod", "normal");
  stop([NAME, "x"]);

  // The reference category has τ² = 0: every coefficient of this moderator is infinite, also the intercept
  start([..."bbbbbcccccaaaaa"]);
  let texts = await all();
  chk("the reference category: the intercept and all its categories are named", texts.every(t => t.includes(`⚠ There are no SEs for the scale coefficients intercept, ${NAME}:b and ${NAME}:c, ${WHY} Other values of these coefficients fit equally well. ${USE}`)), texts[0].slice(0, 700));
  chk("  the other one has its SE", scaleRow("x") === "x | 0.614 | 0.423 | 1.453 | .146 | [-0.214, 1.442]" && termRows().includes(`Scale | ${NAME} | no test: its coefficients have no SEs`), [scaleRow("x"), ...termRows()].join("\n"));
  stop([NAME, "x"]);
  // No scale coefficient is finite then without x: the old note, word for word
  start([..."bbbbbcccccaaaaa"], false);
  texts = await all();
  chk("no coefficient is finite: no SEs, and the note for that", texts.every(t => t.includes(`⚠ ${OLD}`) && !t.includes(USE)) && termRows().includes(`Scale | ${NAME} | no test: there are no SEs of γ`), texts[0].slice(0, 700));
  stop([NAME]);

  // Another solution fits exactly as well (tests.js: "one infinite scale coefficient"): then the SEs do not make z usable
  const SAME = "Another solution of this model fits the data exactly as well as the one shown here, with another τ² for some studies. So these data do not tell which is right: do not draw conclusions from";
  const pair = [.1, .9, .3, 1.2, -.4, .4, .3, .31, .29, .3, .32, 1.9, -1.2], v = [.02, .03, .05, .04, .02, .06, .03, .05, .04, .03, .04, .03, .05];
  fill("GENERIC", pair.map((y, i) => [`S${i + 1}`, y, v[i], "", ""]));
  $("modType").value = $("scaleModType").value = "categorical"; addModerator("l", [..."aaaaaaaaaaabb"]); addModerator("g", [..."aaaaaabbbbbaa"], "scaleMod"); $("modType").value = $("scaleModType").value = "linear";
  addModerator("z", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, -1], "scaleMod");
  texts = await all();
  chk("another solution fits exactly as well: both notes, without a contradiction", texts.every(t => t.includes(`There is no SE for the scale coefficient g:b, ${WHY} Other values of this coefficient fit equally well.`) && !t.includes(USE) && !t.includes(APPROXIMATE)
    && t.includes(`${SAME} the scale coefficient of z, or from the location coefficient of l:b. The usual cause`)), texts[0].slice(0, 1200));
  stop(["g", "z"]);
  // The two studies in the category with τ² = 0: z is infinite too, to either side. metafor from two starting points: the same log-likelihood, and −1.500 or 1.574 for l:b (p < .001 for both)
  $("scaleModType").value = "categorical"; addModerator("g", [..."aaaaaabbbbbbb"], "scaleMod"); $("scaleModType").value = "linear"; addModerator("z", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, -1], "scaleMod");
  texts = await all();
  chk("the same with an infinite coefficient: the note names its sign and the location coefficient", texts.every(t => t.includes(`There are no SEs for the scale coefficients g:b and z, ${WHY} Other values of these coefficients fit equally well.`) && !t.includes(USE)
    && t.includes(`${SAME} the sign of the scale coefficient of z, or from the location coefficient of l:b. `
      + "The usual cause is a category with only two studies: often only the sum of their two τ² is known, not which of the two is larger.")), texts[0].slice(0, 1400));
  chk("  and the location coefficient is one of the two of metafor", texts.every(t => /l:b( \||) (-1\.500( \||) 0\.237|1\.574( \||) 0\.190)( \||) /.test(t)), texts[0].slice(0, 1400));
  removeTag("modTags", "l"); stop(["g", "z"]);
  // z is finite here (−0.650) and infinite in the other solution, where the search stops at 8.438. metafor with z kept at 8.438, 15 or 30: the same log-likelihood. So that number must not be shown
  const y10 = [.013, -.044, .018, .001, .284, -.167, -.477, .304, .635, .156], v10 = [.0326, .033, .0203, .0226, .0222, .0459, .0332, .0419, .0327, .0416];
  fill("GENERIC", y10.map((y, i) => [`S${i + 1}`, y, v10[i], "", ""]));
  $("modType").value = $("scaleModType").value = "categorical"; addModerator("l", [..."aaaaaaaapp"]); addModerator("g", [..."aaaabbbbab"], "scaleMod"); $("modType").value = $("scaleModType").value = "linear";
  addModerator("z", [0, 0, 0, 0, 0, 0, 0, 0, 3, -1], "scaleMod");
  texts = await all();
  chk("finite here, infinite in the other solution: no number of that one", texts.every(t => t.includes(`${SAME} the scale coefficient of z, or from the location coefficient of l:p. The usual cause`) && !t.includes("8.438")), texts[0].slice(0, 1400));
  removeTag("modTags", "l"); stop(["g", "z"]);

  // Another solution fits better (R: by 0.188, the highest of optim() from 600 starting points). metafor, with the two infinite coefficients kept at −30: SE 3.457 and 4.928
  const rows = [[.571, .1139, -.633], [.715, .0643, .575], [.451, .1545, 1.688], [-.313, .1219, -.835], [.482, .1445, .186], [.116, .0143, -1.367], [.291, .0715, .723], [.246, .0274, -.631], [.176, .0279, -1.553], [.38, .0397, .799], [.012, .1107, -.829]];
  fill("GENERIC", rows.map(([y, w], i) => [`S${i + 1}`, y, w, "", ""])); choose("tauMethod", "ML");
  addModerator("x", rows.map(r => r[2]), "scaleMod"); $("scaleModType").value = "categorical"; addModerator("g", [..."babcaaacaca"], "scaleMod"); $("scaleModType").value = "linear";
  texts = await all();
  chk("another solution fits better: both notes, without a contradiction", texts.every(t => t.includes(`There are no SEs for the scale coefficients g:b and g:c, ${WHY}`) && !t.includes(APPROXIMATE) && t.includes(`${ANOTHER} than the one shown here: its log-likelihood is 0.188 higher`) && !t.includes(USE) && !t.includes("fit equally well")), texts[0].slice(0, 1200));
  chk("  and the SEs of metafor", scaleRow("intercept") === "intercept | -4.603 | 3.457 | -1.332 | .183 | [-11.379, 2.172]" && scaleRow("x") === "x | 2.299 | 4.928 | 0.467 | .641 | [-7.360, 11.959]", [scaleRow("intercept"), scaleRow("x")].join("\n"));
  stop(["x", "g"]); choose("tauMethod", "REML");
}

console.log("--- Location-scale model: another solution fits exactly as well ---");
// metafor, from two starting points (tests.js: "two studies alone in a category"): the same log-likelihood with γ = 4.417 and −4.417. The name must not be read as HTML
{
  const vi = [.02, .03, .05, .04, .02, .06, .03, .05], z = [0, 0, 0, 0, 0, 0, 1, -1], name = "a<b>c", EQUAL = "of this model fits the data exactly as well as the one shown here";
  fill("GENERIC", [.1, .5, .3, .9, -.2, .4, 1.9, -1.2].map((y, i) => [`S${i + 1}`, y, vi[i], "", ""]));
  $("modType").value = "categorical"; addModerator("g", [..."aaaaaabb"]); $("modType").value = "linear";
  addModerator(name, z, "scaleMod");
  await run();
  const texts = [screenText("regressionPanel"), ...await reports()], one = texts[0].includes(`${name} 4.417`), at = one ? "4.417" : "-4.417", other = one ? "-4.417" : "4.417";
  const note = `⚠ Another solution ${EQUAL}, with other scale coefficients: ${other} in place of ${at} for ${name}. So these data do not tell which is right: do not draw conclusions from these coefficients, their sign, p-values or intervals, `
    + "nor from the location coefficient of g:b, which differs too. The usual cause is a category with only two studies: often only the sum of their two τ² is known, not which of the two is larger.";
  for (const [i, where] of ["on screen", "in the HTML report", "in the Word report"].entries()) chk(`${where}`, texts[i].includes(note), texts[i].slice(texts[i].indexOf("Another solution") - 100, texts[i].indexOf("Another solution") + 700));
  chk("  the estimates and p stay those of metafor", texts.every(t => t.replace(/ \| /g, " ").includes(`${name} ${at} 1.633 ${one ? "" : "-"}2.704 .007`)), texts[0].slice(0, 1200));
  choose("tauMethod", "ML");
  await run();
  chk("with ML the other solution does not fit as well: no such warning", !screenText("regressionPanel").includes(EQUAL) && await both(t => !t.includes(EQUAL)));
  choose("tauMethod", "REML");
  for (const [tags, tag] of [["modTags", "g"], ["scaleModTags", name]]) removeTag(tags, tag);
}
}

if (!PART || PART === "3") {
console.log("--- Meta-regression with a GLMM ---");
// Every note of the panel and below the bubble plot must be in both reports. The first study has no events, and one has no value for a moderator
fill("OR", bcg.map((r, i) => [r[0], ...(i ? r.slice(1, 5) : [0, 100, 0, 100]), "", `c${i % 5}`]));
choose("tauMethod", "GLMM");
addModerator("dose <mg>", REF.bcg.ablat);
$("modType").value = "categorical"; addModerator("A & B <i>x</i>", REF.bcg.alloc.map((v, i) => i === 3 ? "" : v)); $("modType").value = "linear";
await run();
const regNotes = [...$("regressionPanel").querySelectorAll(".reg-note"), ...$("bubblePlots").querySelectorAll(".reg-note")].map(n => n.textContent.replace(/\s+/g, " ").replace(/^[ℹ⚠\s]+/, "").trim())
  .filter(t => !/^(\*\*\* p|Enter a weight|The \d+×\d+ variance|Very few|High collinearity)/.test(t));
chk("the panel has its notes: model, studies, clusters, tests, fitted values, plot", ["saturated model", "left out of the regression, because it has no usable value", "does not use the clusters", "LRT = ", "Standardized residuals are not", "partial residuals"].every(t => regNotes.some(n => n.includes(t))) && regNotes.length === 6, regNotes.join(" // "));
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

console.log("--- Layout of the reports ---");
const RATINGS = ["Low", "Some concerns", "High", "NI"];
fill("OR", Array.from({ length: 42 }, (_, i) => { const [, ...r] = bcg[i % 13]; return [`T${i + 1}`, ...r.slice(0, -2), ["", "A", "B"][i % 3], ""]; }));
$("robDomainInput").value = "Randomisation"; $("addRobDomain").click();
[...$("robDataGrid").querySelectorAll("select")].forEach((s, i) => { s.value = RATINGS[i % 4]; s.dispatchEvent(new window.Event("change", { bubbles: true })); });
await run();
const big = await report(), doc = await download("exportReportDOCX");
const page = document.createElement("div");
page.innerHTML = big.replace(/<style[\s\S]*?<\/style>/, "");
const css = big.slice(0, big.indexOf("</style>")), print = css.slice(css.indexOf("@media print"));
chk("no character of a title is escaped twice", !/&amp;(lt|gt|amp|#)/.test(big) && page.textContent.includes("P-curve of statistically significant results (p"), big.match(/.{40}&amp;(lt|gt|amp|#).{20}/)?.[0]);
chk("a figure stays with its number, title and note", [...page.querySelectorAll(".apa-figure-num")].every(p => p.parentElement.matches(".apa-figure") && p.parentElement.querySelector("svg"))
  && /\.apa-figure--single[^{]*{ break-inside: avoid/.test(print) && /\.apa-figure-title[^{]*{ break-after: avoid/.test(print));
chk("only the last printed page of a table has the pooled result and the note", /\.apa-table tfoot { display: table-row-group; }/.test(print));
chk("a plot is not higher than a printed page", /\.svg-wrap svg {[^}]*max-height: \d+mm/.test(print));
const intervals = [...page.querySelectorAll(".apa-table td")].filter(td => /^\[[^\]]*, [^\]]*\]$/.test(td.textContent));
chk("an interval is not broken over two lines", intervals.length > 40 && intervals.every(td => td.firstElementChild?.className === "nowrap"), intervals.length);
chk("a table with many columns has a smaller font", [...page.querySelectorAll(".apa-table")].every(t => t.classList.contains("apa-table--wide") === t.rows[0].cells.length > 8)
  && page.querySelector(".apa-table--wide"));
chk("no section without a result: GOSH was not computed", ![...page.querySelectorAll("h2")].some(h => /GOSH/.test(h.textContent)));
chk("τ stays a small letter in a heading of capitals", [...page.querySelectorAll("h2")].filter(h => /τ/.test(h.textContent)).every(h => h.querySelector(".symbol")?.textContent === "τ²") && /\.symbol { text-transform: none; }/.test(css));
const heights = [...doc.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map(m => [+m[1] / 914400, +m[2] / 914400]);        // inches
chk("Word: no figure is wider or higher than the page", heights.length > 10 && heights.every(([w, h]) => w <= 6.01 && h <= 7.51), heights.filter(([w, h]) => w > 6.01 || h > 7.51).join(" | "));
const high = +$("robTrafficLight").getAttribute("height"), wide = +$("robTrafficLight").getAttribute("width");
chk("Word: a figure made smaller keeps its proportions", high / 96 > 7.5 && heights.some(([w, h]) => Math.abs(h - 7.5) < 0.01 && Math.abs(w / h - wide / high) < 0.001), `${wide} x ${high}`);
const blocks = doc.match(/<w:tbl>|<w:p>[\s\S]*?<\/w:p>/g), before = blocks.map((b, i) => [b, blocks[i + 1]]);
chk("Word: the line between a heading and its table stays with them", before.filter(([b]) => /Effect type:|significant results \(p|Prior: /.test(b)).length >= 3
  && before.filter(([b]) => /Effect type:|significant results \(p|Prior: /.test(b) && !/w:pStyle/.test(b)).every(([b]) => b.includes("<w:keepNext/>")));
chk("Word: a figure stays with its note", before.filter(([b, next]) => b.includes("<w:drawing>") && next?.includes("APANote")).every(([b]) => b.includes("<w:keepNext/>")));
const titles = t => [...t.matchAll(/Figure (\d+) \| ([^|]*) \|/g)].map(m => `${m[1]} ${m[2].trim()}`);
const [inHTML, inWord] = [titles(htmlText(big)), titles(await wordText())];
chk("the figures have the same numbers and titles in both reports", inHTML.length > 10 && inHTML.join() === inWord.join(), inHTML.filter((t, i) => t !== inWord[i]).join(" | "));
chk("orchard plot: the note says where the studies without a group are", await both(t => t.includes("Studies without a group are shown under “No group”")));

console.log("--- Risk of bias: the ratings of the run ---");
$("robSection").open = false;                                            // closed: drawn when it is opened, or for a report
fill("OR", bcg);
const domain = name => { $("robDomainInput").value = name; $("addRobDomain").click(); };
const rate = value => $("robDataGrid").querySelectorAll("select").forEach(s => { s.value = value; s.dispatchEvent(new window.Event("change", { bubbles: true })); });
const robPlots = () => ["robTrafficLight", "robSummary"].map(id => $(id).outerHTML).join(), openRob = () => { $("robSection").open = true; $("robSection").dispatchEvent(new window.Event("toggle")); };
const inReport = async () => { const html = await report(); return ["Risk-of-bias Traffic Light", "Risk-of-bias Summary"].map(h => reportPlots(html, h).map(s => s.outerHTML).join()).join(); };
rate("High"); domain("Blinding"); rate("High");
await run();
openRob();
const ofRun = robPlots();
await run();
const reportOfRun = await inReport();
chk("the plots are in the report", reportOfRun.length > 2000 && $("robTrafficLight").textContent.includes("Blinding"));
$("robSection").open = false; await run();
rate("Low"); domain("Attrition"); rate("Low");                            // after the run, before the section is opened
openRob();
chk("ratings changed after the run: not in the plots that are drawn when the section is opened", robPlots() === ofRun, $("robTrafficLight").textContent.slice(0, 200));
choose("plotTheme", "bw");
const bw = robPlots();
chk("  nor after another plot style", bw !== ofRun && !$("robTrafficLight").textContent.includes("Attrition") && $("robTrafficLight").textContent.includes("Blinding"));
choose("plotTheme", "default");
chk("  and back", robPlots() === ofRun);
chk("  nor in the report", await inReport() === reportOfRun);
while ($("robDomainTags").querySelector("button")) $("robDomainTags").querySelector("button").click();
choose("plotTheme", "bw");
chk("all domains removed after the run: the plots of the run follow the style", robPlots() === bw);
choose("plotTheme", "default");
await run();
chk("the next run has none", $("robSection").style.display === "none" && !(await report()).includes("Risk-of-bias"));

console.log("--- A dark app: Word and print are for white paper ---");
const theme = document.documentElement.dataset.theme;
document.documentElement.dataset.theme = "dark";
const themes = [], make = document.createElement;                          // jsdom does not know the colours: which theme is asked for them?
document.createElement = function (tag) {
  const el = make.call(this, tag);
  if (tag === "span") setTimeout(() => themes.push(el.dataset.theme), 0);
  return el;
};
await wordText(); await new Promise(r => setTimeout(r, 0));
const forWord = themes.filter(Boolean); themes.length = 0;
let printed = "";
const open = window.open;
window.open = () => ({ document: { open() {}, write: h => { printed = h; }, close() {}, readyState: "loading" }, addEventListener() {} });
$("exportReportPDF").click();
await until("print", () => printed);
window.open = open;
document.createElement = make;
const colour = (html, name) => html.match(new RegExp(`--report-${name}:\\s*([^;]+);`))?.[1];
const darkHTML = await report();
document.documentElement.dataset.theme = theme;
chk("Word: the colours of the light theme", forWord.length > 0 && forWord.every(t => t === "light"), forWord.length);
chk("print: the colours of the light report", colour(printed, "body-color") === colour(big, "body-color") && colour(darkHTML, "body-color") !== colour(big, "body-color"),
  ["body-color"].map(n => [printed, big, darkHTML].map(h => colour(h, n))).join());

console.log("--- The same titles and notes in both reports ---");
// "Figure 3 | title | note" of every table and figure
const captionsOfHTML = html => {
  const div = document.createElement("div");
  div.innerHTML = html.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, "");
  return [...div.querySelectorAll(".apa-table-title, .apa-figure-num")].map(num => {
    let el = num.nextElementSibling, note = "";
    const title = el.textContent;
    while (!note && (el = el.nextElementSibling) && !el.matches(".apa-table-title, .apa-figure-num, h2, h3")) note = (el.matches(".apa-figure-note") ? el : el.querySelector(".apa-note"))?.textContent ?? "";
    return [num.textContent, title, note].map(t => t.replace(/\s+/g, " ").trim()).join(" | ");
  }).sort();
};
const captionsOfWord = xml => {
  const list = [], text = document.createElement("textarea");
  let open = false;
  for (const p of xml.match(/<w:p>[\s\S]*?<\/w:p>/g)) {
    const style = p.match(/w:pStyle w:val="(\w+)"/)?.[1] ?? "";
    text.innerHTML = [...p.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m => m[1]).join("");
    const t = text.value.replace(/\s+/g, " ").trim();
    if (/^APA(TableTitle|FigureNum)$/.test(style)) { list.push([t, "", ""]); open = true; }
    else if (/^APA(TableSubtitle|FigureTitle)$/.test(style)) list.at(-1)[1] = t;
    else if (style === "APANote" && open && t.startsWith("Note.")) { list.at(-1)[2] = t; open = false; }
    else if (/^Heading/.test(style)) open = false;
  }
  return list.map(c => c.join(" | ")).sort();
};
const sameCaptions = async (name, least) => {
  const html = captionsOfHTML(await report()), word = captionsOfWord(await download("exportReportDOCX"));
  const only = (a, b) => a.filter(c => !b.includes(c)).slice(0, 4).join("  //  ");
  chk(`${name}: ${html.length} tables and figures`, html.length >= least && html.join("\n") === word.join("\n"), `HTML: ${only(html, word)}\n       Word: ${only(word, html)}`);
};
const click = id => $(id).click();
fill("SMD", Array.from({ length: 12 }, (_, i) => [`S${i + 1}`, 20 + 3 * i, 10 + [2.9, 0.2, 1.4, 0.4, 1.8, 0.6, 2, 3.4, 0.9, 1.1, 2.2, 0.1][i], 3, 22 + 2 * i, 10, 3, ["", "A", "B"][i % 3], String(i >> 1)]));
addModerator("dose", [1, 4, 2, 6, 3, 9, 5, 7, 8, 2, 5, 1]); addModerator("year", [2, 7, 1, 8, 2, 8, 1, 8, 2, 8, 4, 5]);
click("useTrimFill"); choose("permIter", "99");
await run();
click("goshRun"); await until("GOSH", () => !$("goshPlotBlock").hidden && $("goshPlotBlock").style.display !== "none" && $("goshPlot").childNodes.length);
click("permRunBtn"); await until("permutation test", () => $("permResults").textContent);
await sameCaptions("most analyses", 30);
removeTag("modTags", "year"); addModerator("size", [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 5], "scaleMod"); click("useTrimFill"); choose("selMode", "mle");
await run();
await sameCaptions("location-scale model, estimated selection weights", 28);
removeTag("modTags", "dose"); removeTag("scaleModTags", "size"); choose("selMode", "sensitivity");
fill("OR", bcg.map((r, i) => [r[0], ...(i ? r.slice(1, 5) : [0, 50, 0, 60]), "", ""]));
addModerator("ablat", REF.bcg.ablat);
for (const [method, ci, least] of [["MH", "normal", 20], ["GLMM", "t", 20], ["REML", "KH", 20], ["REML", "t", 20], ["ML", "PL", 20]]) {
  choose("tauMethod", method); choose("ciMethod", ci);
  await run();
  await sameCaptions(`${method}, ${ci}`, least);
}
choose("tauMethod", "REML"); choose("ciMethod", "normal"); removeTag("modTags", "ablat");
fillMV([1, 2, 3, 4, 5].flatMap(s => [[`S${s}`, "Pain", s / 10, 0.02 * s], [`S${s}`, "Function", s / 7, 0.03]]));
await run();
await sameCaptions("Multivariate", 4);
}

finish(`tests of what the reports say${PART ? `, part ${PART}` : ""}`);
