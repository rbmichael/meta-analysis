// =============================================================================
// run-ui-format.mjs — the form of every number on screen, in the plots and in both reports, through the real page
//
//   node js/tests/harness/run-ui-format.mjs           (also part of run_tests.mjs, as its own process)
//
// Several analyses are run, every panel is opened, and every text is collected: panels, texts and titles of the plots, tooltips, the HTML report and
// the Word report. The rules are those of js/core/format.js. Axis ticks are not checked. The values themselves are checked elsewhere against R;
// here, a statistic must be the same text on screen, in HTML and in Word.
// =============================================================================
import { $, window, until, choose, fill, fillMV, fillNetwork, fillEffects, addModerator, run, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { effectProfiles } from "../../core/profiles.js";
import { HELP } from "../../ui/help.js";
import { networkExample } from "../../ui/network-examples.js";

// ── Texts ────────────────────────────────────────────────────────────────────
const SKIP = "select, input, button, style, script, .help-btn, g.tick, svg";
const TICKS = "g.tick, text.tick, .tick-label";                  // the numbers at an axis keep d3's form
const oneLine = s => s.replace(/\s+/g, " ").trim();
// Sections of an earlier run that are not shown do not count
const hidden = el => { for (; el; el = el.parentElement) if (el.style?.display === "none" || el.hidden) return true; return false; };
// Each text node by itself: the cells of a table run together in textContent
const textNodes = root => {
  const out = [], walker = root.ownerDocument.createTreeWalker(root, window.NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) if (!n.parentElement.closest(SKIP) && !hidden(n.parentElement) && oneLine(n.textContent)) out.push(oneLine(n.textContent));
  return out;
};
const svgTexts = root => [...root.querySelectorAll("svg text, svg title, svg desc")].filter(el => !el.closest(TICKS) && !hidden(el)).map(el => oneLine(el.textContent)).filter(Boolean);
const tooltips = root => {
  const out = [], tip = $("tooltip");
  for (const svg of [...root.querySelectorAll("svg")].filter(s => !hidden(s))) for (const tag of ["circle", "rect", "path", "polygon", "line"]) for (const el of [...svg.querySelectorAll(tag)].slice(0, 12)) {
    tip.textContent = "";
    el.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
    if (tip.textContent) out.push(...textNodes(tip));
  }
  return out;
};

// Opens every results panel, runs what has a button of its own, and returns all texts by where they are
const collect = async () => {
  for (const section of $("outputSection").querySelectorAll("details")) section.open = true;
  await until("the panels drawn on opening", () => !$("outputSection").querySelector("[data-dirty]"));
  if (!hidden($("permSection"))) {
    $("permResults").replaceChildren();
    $("permRunBtn").click();
    await until("permutation test", () => !$("permRunBtn").disabled && $("permResults").textContent.trim());
  }
  if (!hidden($("goshSection"))) {
    $("goshRun").click();
    await until("GOSH", () => $("goshInfo").textContent.trim() && !$("goshRun").disabled);
  }
  const contrast = !hidden($("regressionSection")) && $("regressionPanel").querySelector(".contrast-section");
  if (contrast) {
    contrast.querySelectorAll(".contrast-weight").forEach((el, i) => { el.value = i === 1 ? "1" : "0"; });
    contrast.querySelector(".contrast-test-btn").click();
  }
  const out = $("outputSection"), screen = textNodes(out), plots = svgTexts(out), tips = tooltips(out);
  const html = await report(), word = await wordText();
  const page = document.createElement("div");
  page.innerHTML = html.replace(/<style[\s\S]*?<\/style>/g, "");
  [...page.querySelectorAll("h2")].filter(h => h.textContent === "References").forEach(h => h.closest("section").remove());
  return { screen, plots, tips, "HTML": textNodes(page), "HTML plots": svgTexts(page), "Word": word.split(" | References | ")[0].split(" | ") };
};

// ── The rules ────────────────────────────────────────────────────────────────
const RULES = [
  ["no -0.000", /-0\.0+(?![\d×])/],
  ["at most 3 decimals, but two digits of a small value", /\d\.\d{4,}/, m => m.match(/\d+\.\d{4,}/g).every(n => /^0\.0{3,}[1-9]\d$/.test(n))],
  ["no p with 4 decimals or a leading zero", /\bp\b[^|=<>]{0,10}[=<>] ?0\.\d/i, m => /p (=|<) \.?0\.05 threshold/.test(m)],
  ["no p = 1.000", /\bp\b[^|=<>]{0,10}=? ?1\.000/i],
  ["no NA, N/A, NaN, undefined", /(?<![A-Za-z])(NA|N\/A|NaN)(?![A-Za-z])|undefined|\[object|Infinity/],
  ["no exponent notation", /\d[eE][-+]?\d/, t => /^-?\d+(\.\d+)?e-?\d+$/.test(t)],          // but a tick of an axis (plotHelpers.js)
  ["no 1,000,000 or more in digits", /(?<![\d.,])\d{7,}/],
  ["a hyphen as the minus sign", /(^|[\s[(=,|])−[\d∞]/],
  ["no statistic with an underscore", /[A-Za-zσμτ²]_[A-Za-zσμτ]/],
  ["the names of the CI methods", /Normal CI|t-dist(?!ribution)|log-lik\b/],
  ["a prediction interval as [lo, hi]", /[Pp]rediction interval:? -?[\d.]+ to /],
  ["spaces around =", /[^\s<>≤≥!=:(]=|=[^\s=>]/],
  ["no +0.000", /\+0\.0+(?![\d×])/],
];
const offending = (texts, [, pattern, allowed]) => Object.entries(texts).flatMap(([where, list]) =>
  list.filter(t => pattern.test(t) && !allowed?.(t)).map(t => `${where}: ${t.slice(0, 140)}`));
// Cells of the columns headed p, in the tables on screen and in the HTML report
const badP = root => [...root.querySelectorAll("table")].flatMap(table => {
  const rows = [...table.querySelectorAll("tr")], head = [...rows[0].cells].map(c => oneLine(c.textContent));
  const columns = head.map((h, i) => /^p(\s*\(.*)?\??$/.test(h.replace(/\?$/, "")) || /^Rob\. p$/.test(h) ? i : -1).filter(i => i >= 0);
  return rows.slice(1).filter(r => r.cells.length === head.length).flatMap(r => columns.map(i => oneLine(r.cells[i].textContent)))
    .filter(v => !/^(\.\d{3}|< \.001|> \.999|—)$/.test(v));
});

const checkForm = async (name, level = "95") => {
  const texts = await collect();
  console.log(`--- ${name} (${Object.entries(texts).map(([k, v]) => `${k} ${v.length}`).join(", ")}) ---`);
  for (const rule of RULES) {
    const bad = offending(texts, rule);
    chk(`${name}: ${rule[0]}`, !bad.length, bad.slice(0, 4).join("\n            "));
  }
  const other = offending(texts, ["", new RegExp(`(?<![\\d.])(?!${level}%)(90|95|99)% (CI|CrI|[Pp]rediction)`)]);
  chk(`${name}: every interval is named ${level}%`, !other.length, other.slice(0, 4).join("\n            "));
  const page = document.createElement("div");
  page.innerHTML = (await report()).replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, "");
  const p = [...badP($("outputSection")), ...badP(page)];
  chk(`${name}: p columns in APA form, without stars`, !p.length, [...new Set(p)].slice(0, 8).join(" / "));
  return texts;
};

// ── The same text in all three places ────────────────────────────────────────
const cells = (id, first) => [...$(id).querySelectorAll("tr")].map(r => [...r.cells].map(c => oneLine(c.textContent))).find(c => c[0] === first);
const sameInReports = async (name, wanted) => {
  const texts = [["HTML", htmlText(await report())], ["Word", await wordText()]];
  for (const [label, text] of wanted) {
    const lacks = texts.filter(([, t]) => !t.includes(text)).map(([w]) => w);
    chk(`${name}: ${label} "${text}" is in both reports`, text !== undefined && !/undefined|null/.test(text) && !lacks.length, `not in ${lacks.join(" and ")}`);
  }
};
const match = (text, pattern) => text.match(pattern)?.slice(1) ?? [];
// The summary of a random-effects analysis, the pooled row of the forest plot and its line on heterogeneity
const samePooled = async name => {
  const shown = screenText("results"), forest = svgTexts($("forestSection")).join(" ");
  const est = oneLine($("results").querySelector(".result-re-value").textContent), ci = oneLine($("results").querySelector(".result-ci").textContent).replace(/^\d+% CI /, "");
  const [tau2] = match(shown, /τ² = (.*?)(?: \(boundary\))? \[/), [I2] = match(shown, /I² = ([\d.]+%)/), [H2, H2ci] = match(shown, /H² = (.*?) (\[.*?\])/), [df, Q] = match(shown, /Q\((\d+)\) = (.*?), p/);
  const [pi] = match(shown, /Prediction interval (\[.*?\])/);
  await sameInReports(name, [["estimate and CI", `95% CI ${ci}`], ["estimate", `Random Effects (RE) | ${est}, SE`], ["τ²", `τ² | ${tau2}`], ["I²", `I² | ${I2}, 95% CI`],
    ["H²", `H² | ${H2}, 95% CI ${H2ci}`], ["Q", `Q(${df}) | ${Q}`], ["prediction interval", `interval (PI) | ${pi}`]]);
  for (const [label, text] of [["pooled row", `${est} ${ci}`], ["τ²", `τ² = ${tau2}`], ["I²", `I² = ${I2}`], ["Q", `Q(${df}) = ${Q}`], ["prediction interval", `Prediction interval: ${pi}`]])
    chk(`${name}: ${label} "${text}" is in the forest plot`, forest.includes(text), forest.slice(-300));
};
const sameStudyRows = async (name, labels) => {
  const wanted = labels.map(label => {
    const [, est, lo, hi, se, w] = cells("studyTable", label) ?? [];
    return [`study ${label}`, `${label} | ${est} | ${se} | [${lo}, ${hi}] | ${w}`];
  });
  await sameInReports(name, wanted);
};

// ── The analyses ─────────────────────────────────────────────────────────────
const BCG = [[4,119,11,128,44,1948], [6,300,29,274,55,1949], [3,228,11,209,42,1960], [62,13536,248,12619,52,1977], [33,5036,47,5761,13,1973],
  [180,1361,372,1079,44,1953], [8,2537,10,619,19,1973], [505,87886,499,87892,13,1980], [29,7470,45,7232,27,1968], [17,1699,65,1600,42,1961],
  [186,50448,141,27197,18,1974], [5,2493,3,2338,33,1969], [27,16886,29,17825,33,1976]];
const names = n => Array.from({ length: n }, (_, i) => `T${i + 1}`);
const clearModerators = () => { for (const id of ["modTags", "scaleModTags"]) for (let b; (b = $(id).querySelector("button"));) b.click(); };

// Odds ratios with groups, clusters and two moderators
fill("OR", BCG.map((r, i) => [`T${i + 1}`, ...r.slice(0, 4), r[5] < 1965 ? "early" : "late", `c${i % 5}`]));
addModerator("ablat", BCG.map(r => r[4]));
addModerator("year", BCG.map(r => r[5]));
await run();
const { tips: orTips } = await checkForm("OR with groups, clusters and moderators");
const seTips = orTips.filter(t => /^SE\b/.test(t));
chk("OR: the tooltips say that the SE is on the log scale", seTips.length > 0 && seTips.every(t => /^SE \(log scale\): [\d.]+$/.test(t)), [...new Set(seTips)].slice(0, 6));
await samePooled("OR");
await sameStudyRows("OR", ["T1", "T8"]);
await sameInReports("OR", [["coefficient of ablat", cells("regressionPanel", "ablat").slice(0, 7).join(" | ")], ["group early", cells("subgroupTable", "early").join(" | ")],
  ["influence of T1", cells("influenceDiagTable", "T1").slice(0, 9).join(" | ")], ["without T1", cells("sensitivityPanel", "T1").slice(0, 8).join(" | ")]]);
chk("the Bayesian panel says which numbers are not back-transformed", screenText("bayesSummary").includes("on the analysis scale (log), not back-transformed"), screenText("bayesSummary"));
await sameInReports("OR", [["the note on the scale of the Bayesian numbers", "on the analysis scale (log), not back-transformed."]]);
clearModerators();

// Standardized mean differences: Knapp-Hartung, trim-and-fill
fill("SMD");
choose("ciMethod", "KH");
$("useTrimFill").checked = true;
await run();
await checkForm("SMD");
await samePooled("SMD");
choose("ciMethod", "normal");
$("useTrimFill").checked = false;

// A GLMM with a moderator, profile likelihood intervals
fill("PLO");
addModerator("order", effectProfiles.PLO.exampleData.map((_, i) => i));
choose("tauMethod", "GLMM");
choose("ciMethod", "PL");
await run();
await checkForm("GLMM");
clearModerators();
choose("tauMethod", "REML");
choose("ciMethod", "normal");

// Mantel-Haenszel, and a selection model whose weights are estimated
fill("OR", BCG.map((r, i) => [`T${i + 1}`, ...r.slice(0, 4), "", ""]));
choose("tauMethod", "MH");
await run();
await checkForm("Mantel-Haenszel");
choose("tauMethod", "REML");
choose("selMode", "mle");
await run();
await checkForm("estimated selection weights");
choose("selMode", "sensitivity");

// Proportions at 90%
choose("ciLevel", "90");
fill("PFT");
await run();
await checkForm("proportions", "90");
choose("ciLevel", "95");

// Effects of about 1e-5. The last study has almost no weight.
const tiny = [1.2, -0.7, 2.1, 0.4, 0.9, 1.6].map((y, i) => [`T${i + 1}`, y * 1e-5, 4e-8 * (1 + i / 10), "", ""]);
fill("GENERIC", [...tiny, ["T7", 3e-5, 100, "", ""]]);
addModerator("x", [1, 2, 3, 4, 5, 6, 7]);
await run();
await checkForm("tiny effects");
const small = screenText("results");
chk("tiny effects: the estimate shows on which side of 0 it is", /^0\.0{3,}[1-9]\d$/.test(oneLine($("results").querySelector(".result-re-value").textContent)), small.slice(0, 200));
chk("tiny effects: a study with almost no weight", cells("studyTable", "T7")[5] === "<0.1%" && svgTexts($("forestSection")).includes("<0.1%"), cells("studyTable", "T7"));
await samePooled("tiny effects");
await sameStudyRows("tiny effects", names(7));
clearModerators();

// Effects of about 1e7, at 99%
choose("ciLevel", "99");
fill("GENERIC", [1.2, -0.7, 2.1, 0.4, 0.9, 1.6].map((y, i) => [`T${i + 1}`, y * 1e7, 4e12 * (1 + i / 10), "", ""]));
await run();
await checkForm("huge effects", "99");
chk("huge effects: in scientific form", / × 10⁷|\u00a0×\u00a010⁷/.test($("results").textContent) || /× 10⁶/.test(screenText("results")), screenText("results").slice(0, 200));
choose("ciLevel", "95");

// Multivariate
const MV = [[1,"PD",0.47,0.0075,0],[1,"AL",-0.32,0.0077,0],[2,"PD",0.2,0.0057,0],[2,"AL",-0.6,0.0008,0],[3,"PD",0.4,0.0021,1],[3,"AL",-0.12,0.0007,1],
  [4,"PD",0.26,0.0029,1],[4,"AL",-0.31,0.0009,1],[5,"PD",0.56,0.0148,1],[5,"AL",-0.39,0.0304,1]];
fillMV(MV, ["x"]);
for (const struct of ["CS", "UN"]) {
  choose("mvStruct", struct);
  await run();
  await checkForm(`Multivariate, ${struct}`);
  const forest = svgTexts($("mvForestContainer")).join(" ");
  for (const outcome of ["PD", "AL"]) {
    const row = [...$("results").querySelectorAll("tr")].map(r => [...r.cells].map(c => oneLine(c.textContent))).find(c => c[0] === outcome && c.length === 6);
    await sameInReports(`Multivariate ${struct}`, [[`outcome ${outcome}`, row.join(" | ")]]);
    chk(`Multivariate ${struct}: outcome ${outcome} in the forest plot`, forest.includes(`${row[1]} ${row[3]}`), forest.slice(-200));
  }
}

// Network: the example of odds ratios, ranked; then mean differences of about 0.01, where a τ² of about 1e-5 must not read as 0
const armsOf = (measure, columns, scale = x => x) => networkExample(measure).map(r => [r.study, r.treatment, ...columns.map(c => scale(Number(r[c]), c))]);
fillNetwork("OR", armsOf("OR", ["events", "n"]));
choose("netDirection", "small");
await run();
await checkForm("network, odds ratios");
{
  const row = (id, first, upTo) => cells(id, first)?.slice(0, upTo).join(" | ");
  await sameInReports("network", [["an estimate", row("networkEstimates", "Placebo/Control vs VKAs")], ["a row of the league table", row("netLeague", "Placebo/Control", 4)],
    ["a P-score", row("netRanking", "1")], ["the contributions of a study", row("netContributions", "AFASAK-I 1989", 5)], ["a test", row("netInconsistency", "Between designs (inconsistency)")],
    ["a design", row("netInconsistency", "VKAs vs Aspirin vs Placebo/Control")], ["a study arm", row("netStudies", "AFASAK-I 1989")],
    ["a row of the leave-one-out table", row("netLeaveOneOut", "ACTIVE (W) 2006")], ["a row of the rank probabilities", row("netRanking", "VKAs", 6)]]);
  const [, , estimate, interval] = cells("networkEstimates", "Placebo/Control vs VKAs");
  chk("network: the estimate of the table is in the forest plot", svgTexts($("networkSection")).join(" ").includes(`${estimate} ${interval}`), `${estimate} ${interval}`);
}
choose("netDirection", "");
fillNetwork("MD", armsOf("MD", ["mean", "sd", "n"], (x, c) => c === "n" ? x : Number((x * 1e-2).toFixed(3)) || 0.001));   // 3 decimals: the study table shows them as typed
await run();
await checkForm("network, small mean differences");
chk("network, small mean differences: estimates show on which side of 0 they are", [...$("networkEstimates").querySelectorAll("tbody tr")].every(r => !/^-?0\.000$/.test(oneLine(r.cells[2].textContent))),
  $("networkEstimates").querySelector("tbody tr").textContent);
// Reported effects stand as they were typed; what is calculated from them has the form of every number
fillEffects("HR", [["s1", "A", "P", 0.72, 0.55, 0.94, null], ["s2", "B", "P", 0.581, 0.462, 0.731, null], ["s3", "A", "B", 0.9, null, null, 0.14], ["s4", "A", "P", 0.68, 0.5, 0.92, 0.155], ["s5", "B", "P", 1.1, 0.8, 1.512, null]]);
choose("netDirection", "small");
await run();
await checkForm("network, reported hazard ratios");
{
  // exp(ln 0.72 ± 1.959964 · ln(0.94/0.55)/(2 · 1.959964)), and for s4 with the SE of 0.155
  const s1 = "s1 | A vs P | 0.72 | 95% CI [0.55, 0.94] | [0.551, 0.941]", s4 = "s4 | A vs P | 0.68 | SE 0.155, 95% CI [0.5, 0.92] | [0.502, 0.921]", shown = name => cells("netStudies", name).join(" | ");
  chk("network, reported hazard ratios: as typed, and with the calculated CI", shown("s1") === s1 && shown("s4") === s4, `${shown("s1")}; ${shown("s4")}`);
  await sameInReports("network, reported hazard ratios", [["a comparison with a CI", s1], ["a comparison with both", s4], ["the data", "Reported effects (5 comparisons from 5 studies)"]]);
}
$("modeStandard").click();

// ── Noise of an optimiser, and small values that are real ────────────────────
const sci = (mantissa, exponent) => `${mantissa}\u00a0×\u00a010${exponent}`;
const table = id => [...$(id).querySelectorAll("tr")].map(r => [...r.cells].map(c => oneLine(c.textContent)));
const open = async () => {
  for (const section of $("outputSection").querySelectorAll("details")) section.open = true;
  await until("the panels drawn on opening", () => !$("outputSection").querySelector("[data-dirty]"));
};
const all = async () => [screenText("outputSection"), htmlText(await report()), await wordText()];

// Studies that agree: the τ² of a selection model is 0, whatever the optimiser leaves of it
console.log("--- homogeneous data, selection models ---");
$("modeStandard").click();
const AGREE = [[12,88,14,86], [20,130,22,128], [9,71,10,70], [31,169,34,166], [15,105,16,104]];
const agreeing = rows => fill("OR", rows.map((r, i) => [`T${i + 1}`, ...r, "", ""]));
const adjusted = () => screenText("selectionModelPanel").match(/Adjusted τ²[\s|]*(.*?)\s*·\s*unadjusted/)?.[1];
const zeroTau2 = async name => {
  await run();
  await open();
  chk(`selection model, ${name}: adjusted τ² is 0.000`, adjusted() === "0.000", adjusted() ?? screenText("selectionModelPanel").slice(0, 200));
};
const nearZero = () => screenText("selectionModelPanel").includes("Heterogeneity is near zero");
agreeing(AGREE);
await zeroTau2("default settings");
choose("selMode", "mle");
choose("selWeightFn", "negexp");
await zeroTau2("negexp");
chk("selection model: says that heterogeneity is near zero", nearZero(), screenText("selectionModelPanel").slice(0, 300));
choose("selSides", "2");
for (const fn of ["halfnorm", "power", "negexp", "beta"]) {
  choose("selWeightFn", fn);
  await zeroTau2(`${fn}, 2-sided`);
}
choose("selWeightFn", "stepfun");
agreeing([...AGREE, ...AGREE]);                  // a step function with 6 intervals needs 8 studies
await zeroTau2("step function, 2-sided");
choose("selSides", "1");
choose("selMode", "sensitivity");

console.log("--- homogeneous data, three levels ---");
fill("GENERIC", [[0.46,0.051,0], [0.12,0.095,1], [0.37,0.046,2], [0.96,0.215,0], [-0.22,0.159,1], [0.52,0.054,2], [0.29,0.215,0], [0.53,0.179,1]].map(([y, v, c], i) => [`T${i + 1}`, y, v, "", `c${c}`]));
await run();
await open();
const levels = screenText("threeLevelSummary");
chk("three levels: both variances are 0.000, as their I² is 0.0%", /σ²within = 0\.000 · σ²between = 0\.000/.test(levels) && /I²within = 0\.0% · I²between = 0\.0%/.test(levels), levels);

// Six equal effects: every difference is 0
console.log("--- equal effects ---");
fill("GENERIC", [0, 1, 2, 3, 4, 5].map(i => [`T${i + 1}`, 98765.4321, 0.04 * (1 + i / 10), "", ""]));
await run();
await checkForm("equal effects");
const without = table("sensitivityPanel").filter(c => /^T\d$/.test(c[0])), infl = table("influenceDiagTable").filter(c => /^T\d$/.test(c[0]));
chk("equal effects: Δ estimate of leave-one-out is 0.000", without.length === 6 && without.every(c => c[7] === "0.000"), without.map(c => c[7]));
chk("equal effects: Δτ² is 0.000", infl.length === 6 && infl.every(c => c[2] === "0.000"), infl.map(c => c[2]));

// Δτ² has the form of τ²: it is not 0.000 where leaving the study out changes τ² as shown
console.log("--- tiny τ² ---");
fill("GENERIC", [1.2, -0.7, 2.1, 0.4, 0.9, 1.6].map((y, i) => [`T${i + 1}`, y * 1e-3, 4e-8 * (1 + i / 10), "", ""]));
await run();
await open();
const tauFull = screenText("results").match(/τ² = (.*?) \[/)?.[1];
const changed = table("sensitivityPanel").filter(c => /^T\d$/.test(c[0]) && c[5] !== tauFull).map(c => c[0]);
const flat = changed.filter(id => table("influenceDiagTable").find(c => c[0] === id)[2] === "0.000");
choose("selMode", "mle");
choose("selWeightFn", "halfnorm");
await run();
await open();
chk("tiny τ², selection model: does not say that heterogeneity is near zero", Boolean(adjusted()) && !nearZero(), screenText("selectionModelPanel").slice(0, 300));
choose("selWeightFn", "stepfun");
choose("selMode", "sensitivity");
chk("Δτ²: shown where τ² changes", changed.length > 0 && !flat.length, `τ² ${tauFull}, changed ${changed}, 0.000 for ${flat}`);

// A slope that is small only because its moderator is large. R: rma(y, v, mods = ~ x), z = 45
console.log("--- a small slope ---");
const X = [4e10, 1e12, 4e12, 9e12, 1.6e13, 3.6e13], E = [0.05, -0.08, 0.03, 0.06, -0.04, -0.02];
fill("GENERIC", X.map((x, i) => [`T${i + 1}`, 0.1 + 3e-13 * x + E[i], 0.04, "", ""]));
addModerator("x", X);
await run();
await open();
const slope = [sci("2.99", "⁻¹³"), sci("6.58", "⁻¹⁵")], limits = `[${sci("2.86", "⁻¹³")}, ${sci("3.12", "⁻¹³")}]`;
const row = [...$("regressionPanel").querySelectorAll("tr")].map(r => [...r.cells].map(c => c.textContent.trim())).find(c => c[0] === "x") ?? [];
chk("small slope: β, SE and limits as in R", row[1] === slope[0] && row[2] === slope[1] && row[5] === limits, row);
chk("small slope: in both reports", (await all()).slice(1).every(t => [slope[0], slope[1], limits].every(s => t.includes(s.replace(/\u00a0/g, " ")) || t.includes(s))));
chk("small slope: in the bubble plot", $("outputSection").textContent.includes(`β = ${slope[0]}`));
clearModerators();

// Multivariate (dat.berkey1998): τ² in small units is not 0, and τ² of studies that agree is
console.log("--- multivariate, small and large units ---");
const heterogeneity = () => table("results").filter(c => c.length === 3 && /%$/.test(c[2]));
const noteShown = () => screenText("results").includes("no detectable between-study heterogeneity");
for (const struct of ["CS", "UN"]) {
  choose("mvStruct", struct);
  fillMV(MV.map(([s, o, y, v]) => [s, o, y / 300, v / 90000]));
  await run();
  const small = heterogeneity();
  chk(`multivariate ${struct}, small units: no τ² of 0.000 beside I² above 0, and no note on 0`,
    !noteShown() && (struct === "CS" ? !/Shared τ² = 0\.000/.test(screenText("results")) : small.length === 2 && small.every(c => c[1] !== "0.000" && c[2] !== "0.0%")), `${small.join(" / ")} note ${noteShown()}`);
  fillMV([1, 2, 3, 4, 5].flatMap(i => [[i, "PD", -5 + 0.01 * (i - 3), 15 + 4 * i], [i, "AL", -3 - 0.01 * (i - 3), 44 - 4 * i]]));
  await run();
  const flat = heterogeneity(), shared = screenText("results").match(/Shared τ² = (.*?),/)?.[1];
  chk(`multivariate ${struct}, studies that agree: τ² is 0.000, and said to be`,
    noteShown() && (struct === "CS" ? shared === "0.000" : flat.length === 2 && flat.every(c => c[1] === "0.000")), `${flat.join(" / ")} ${shared}`);
}
// A covariance that is small because the variances are (Ψ unstructured)
fillMV(MV.map(([s, o, y, v]) => [s, o, y / 10, v / 100]));
await run();
const psi = table("results").filter(c => c.length === 3 && !/%$/.test(c[2]) && ["PD", "AL"].includes(c[0]));
chk("multivariate UN: a small covariance is not shown as 0.000", psi.length > 0 && psi[0][2] !== "0.000" && /^0\.000\d{2}$/.test(psi[0][2]), psi);

// H² of MH, Peto and a GLMM. R (metafor), dat.bcg, odds ratios: rma(), rma.mh(), rma.peto(), rma.glmm(model = "CM.EL")
console.log("--- H², BCG ---");
$("modeStandard").click();
fill("OR", BCG.map((r, i) => [`T${i + 1}`, ...r.slice(0, 4), "", ""]));
for (const [method, H2] of [["REML", 12.61462], ["MH", 13.66188], ["Peto", 13.97751], ["GLMM", 11.71587]]) {
  choose("tauMethod", method);
  await run();
  const got = [htmlText(await report()), await wordText()].map(t => t.match(/H² \| ([\d.]+)/)?.[1]);
  chk(`${method}: H² is ${H2.toFixed(3)}`, got.every(v => v === H2.toFixed(3)), got);
}
choose("tauMethod", "REML");

// Names
console.log("--- names ---");
await run();
chk("a back-transformed estimate has no SE beside it", !$("results").querySelector(".result-se") && /log scale: \S+ \| SE = /.test(screenText("results")), screenText("results").slice(0, 200));
chk("the study table names the scale of the SE", [...$("studyTable").querySelectorAll("th")].some(c => c.textContent === "SE (log scale)"));
const UNDERSCORE = /(σ²?|τ²?|I²|QM)_/;
const named = Object.entries(HELP).filter(([, h]) => UNDERSCORE.test(`${h.title} ${h.body}`)).map(([k]) => k);
chk("no underscores in the help texts", !named.length, named);
const labels = ["bayesMu0", "bayesSigmaMu", "bayesSigmaTau"].map(id => $(id).closest("label").textContent);
chk("no underscores in the labels of the priors", !labels.some(t => UNDERSCORE.test(t)), labels.map(oneLine));

finish("tests of the form of numbers");
