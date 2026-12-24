// =============================================================================
// plot-sheet.js — every plot for data of many kinds, and what can be wrong in the drawing
//
// Runs in the page of the app (scripts/browser_checks.mjs, check "plots"), because only a browser knows how large a text is. No Node modules.
//
//   drawSheet(names, themes)   draws the plots of these datasets in #plotSheet; returns what went wrong
//   auditSheet()               text outside its plot or over other text, wrong or equal ticks, points outside the axes or not where the numbers are
//   paperSheet()               the plots of the sheet as they go into a Word report or a print (without the Multivariate ones, which come as text)
// =============================================================================
import * as P from "../plots/plots.js";
import { profileLikTau2 } from "../stats/analysis.js";
import { goshCompute } from "../stats/gosh.js";
import { vcalc, mvMeta } from "../stats/multivariate.js";
import { normalQuantile } from "../core/utils.js";
import { serializeSVG, withLightColours } from "../io/export.js";
import { mvForestState, mvForestSVGs } from "../ui/ui-mv.js";
import { computeStudies, runAnalysisHeadless } from "./analysis-headless.js";

const OPTIONS = {
  method: "REML", ciMethod: "normal", alpha: 0.05, useTF: false, tfEstimator: "L0", useTFAdjusted: false, isMHorPeto: false, hasClusters: false,
  rveRho: 0.8, rveMode: "corr", threeLevelMethod: "REML", modSpec: [], scaleModSpec: [], interactionSpec: [], cumulativeOrder: "input",
  selModeVal: "off", selPreset: "b5", selWeightFn: "vevea-hedges", selSides: 2, selCuts: [0.025, 0.05, 1],
  bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5, fsnTrivial: 0.1, fsnDirection: "auto",
};
const BCG = [
  ["Aronson 1948", 4, 119, 11, 128, "random"], ["Ferguson & Simes 1949", 6, 300, 29, 274, ""], ["Rosenthal 1960", 3, 228, 11, 209, "random"],
  ["Hart & Sutherland 1977", 62, 13536, 248, 12619, "random"], ["Frimodt-Moller 1973", 33, 5036, 47, 5761, "alternate"],
  ["Stein & Aronson 1953", 180, 1361, 372, 1079, "alternate"], ["Vandiviere 1973", 8, 2537, 10, 619, ""], ["TPT Madras 1980", 505, 87886, 499, 87892, "random"],
  ["Coetzee & Berjak 1968", 29, 7470, 45, 7232, "random"], ["Rosenthal 1961", 17, 1699, 65, 1600, "systematic"],
  ["Comstock 1974", 186, 50448, 141, 27197, "systematic"], ["Comstock & Webster 1969", 5, 2493, 3, 2338, "systematic"],
  ["Comstock 1976", 27, 16886, 29, 17825, "systematic"],
].map(([label, a, b, c, d, group], i) => ({ label, a, b, c, d, group, latitude: [44, 55, 42, 52, 13, 44, 19, 13, 27, 42, 18, 33, 33][i] }));
// metafor: r <- rma(yi, vi, mods = ~ latitude + year, data = escalc("OR", …)); residuals(r) + coef(r)["year"] * year
const PARTIAL = [10.86368194, 10.45318192, 10.35844598, 10.57647549, 10.68988101, 10.84425404, 9.44815348, 10.92104270, 10.84072625, 10.34353020, 10.71226180, 11.93201419, 11.46803763];
const LONG = [
  "Consortium for the Long-Term Evaluation of Multicentre Vaccination Programmes in Sub-Saharan Africa 2004",
  "王小明、李雷與韓梅梅 等人的多中心隨機對照試驗研究 2019", "دراسة متعددة المراكز لأحمد محمد وآخرون ٢٠١٥", "Nguyễn Thị Hồng Hạnh và cộng sự 2020",
  "Müller-Lüdenscheidt, Østergård & Šťastný-Březinová 2011", "WWWWWWWWWWWWWWWWWWWWWWWW 1999", "Pneumonoultramicroscopicsilicovolcanoconiosis2001",
];
const DOMAINS = ["Randomisation process", "Deviations from the intended interventions", "Missing outcome data", "Measurement of the outcome", "Selection of the reported result"];
const generic = list => ({ type: "GENERIC", rows: list.map(([yi, vi], i) => ({ label: `Study ${i + 1}`, yi, vi })) });
const spread = (i, n) => ((i * 7919) % n) / n - 0.5;                                      // the same numbers every time, between −0.5 and 0.5
const smd = (n, m, extra = () => ({})) => ({ type: "SMD", rows: Array.from({ length: n }, (_, i) => ({ label: `Author${i + 1} et al. ${1960 + i}`, n1: 10 + (i * 37) % 90,
  m1: 10 + m + 3 * spread(i, n), sd1: 3, n2: 10 + (i * 37) % 90, m2: 10, sd2: 3, ...extra(i) })) });

const YEAR = "Year of publication of the first report";
const counts = (type, list) => ({ type, rows: list.map(([x, n], i) => ({ label: `Study ${i + 1}`, x, r2: x, n })) });

export const DATA = {
  groups:   { type: "OR", rows: BCG, opts: { modSpec: ["latitude", YEAR].map(key => ({ key, type: "continuous" })) } },   // two studies without a group
  two:      { type: "MD", rows: [{ label: "Smith 2001", n1: 20, m1: 5.1, sd1: 2, n2: 22, m2: 4, sd2: 2.1 }, { label: "Jones 2003", n1: 40, m1: 6.1, sd1: 2.4, n2: 41, m2: 4.4, sd2: 2.2 }] },
  long:     { type: "OR", rows: LONG.map((label, i) => ({ label, a: 5 + 3 * i, b: 40 - i, c: 9 + 2 * i, d: 35,
              group: i < 3 ? "Randomised controlled trials with a low risk of bias in all of the domains" : i < 6 ? "観察研究と症例対照研究" : "" })) },
  many:     smd(60, 0.9, i => ({ group: ["Children", "Adults", "Older adults", "Mixed"][i % 4] })),
  regions:  smd(24, 0.3, i => ({ group: `Region ${i % 8 + 1}` })),
  imputed:  { type: "SMD", rows: Array.from({ length: 12 }, (_, i) => { const se = 0.1 + 0.4 * i / 11, n = Math.round(4 / se ** 2);
              return { label: `Study ${i + 1}`, n1: n, m1: 10 + 3 * (0.2 + 1.6 * se * (0.9 + 0.6 * spread(i, 12))), sd1: 3, n2: n, m2: 10, sd2: 3 }; }), opts: { useTF: true } },
  wide:     generic([[0.2, 1e-6], [0.5, 400], [-0.4, 0.3], [0.9, 0.2], [0.1, 0.5], [1.4, 25]]),
  equal:    generic([0.1, 0.2, 0.05, 0.3, 0.12].map(vi => [0.3, vi])),
  tiny:     { ...generic([1, 2.4, 1.7, 3.1, -0.5, 2.2].map((y, i) => [y * 1e-5, (0.3 + 0.1 * i) * 1e-10])), opts: { bayesSigmaMu: 1e-4, bayesSigmaTau: 1e-4 } },
  huge:     { type: "MD", rows: [1, 2.4, 1.7, 3.1, -0.5, 2.2].map((y, i) => ({ label: `Study ${i + 1}`, n1: 30, m1: 50000 + y * 10000, sd1: 9000, n2: 30, m2: 50000, sd2: 8000 + 500 * i })),
              opts: { bayesSigmaMu: 1e5, bayesSigmaTau: 1e4 } },
  far:      { type: "MD", rows: [0, 1, 2, 3, 4].map(i => ({ label: `Study ${i + 1}`, n1: 50, m1: 112 + i, sd1: 6, n2: 50, m2: 10, sd2: 6 })) },
  largeOR:  { type: "OR", rows: [[40, 1, 2, 60], [55, 2, 1, 48], [30, 0, 1, 33], [70, 1, 3, 66], [25, 1, 0, 29]].map(([a, b, c, d], i) => ({ label: `Study ${i + 1}`, a, b, c, d })) },
  fisher:   { type: "ZCOR", rows: [[0.8, 30], [0.9, 50], [0.65, 40], [0.95, 80], [0.4, 25], [0.2, 60]].map(([r, n], i) => ({ label: `Study ${i + 1}`, r, n })) },
  rates:    { type: "PLO", rows: [[1, 50], [3, 60], [2, 110], [9, 90], [30, 60], [5, 200]].map(([x, n], i) => ({ label: `Study ${i + 1}`, x, n })) },
  // far from 0 and close together
  near:     { ...generic([[101.8, 0.02], [102, 0.03], [102.1, 0.01], [102.3, 0.02], [102.6, 0.04]]), opts: { bayesMu0: 102 } },
  thousand: { ...generic([[1005, 9], [1010, 4], [1012, 16], [1017, 9], [1022, 25]]), opts: { bayesMu0: 1010, bayesSigmaMu: 10, bayesSigmaTau: 5 } },
  // close to the least or the greatest value that the measure can have
  none:     counts("PAS", [[0, 20], [1, 30], [2, 40], [0, 15], [5, 60]]),
  nearlyAll: counts("PFT", [[20, 20], [29, 30], [38, 40], [15, 15], [55, 60]]),
  share:    counts("PR", [[1, 20], [1, 30], [2, 40], [1, 15], [5, 60]]),
  squared:  counts("ZR2", [[0.001, 20], [0.02, 30], [0.15, 40], [0.05, 25], [0.01, 60]]),
  squares:  counts("R2", [[0.001, 20], [0.02, 30], [0.15, 40], [0.05, 25], [0.01, 60]]),
  risk:     { type: "RD", rows: [[9, 1, 1, 9], [8, 0, 1, 7], [6, 1, 0, 8], [5, 1, 2, 6]].map(([a, b, c, d], i) => ({ label: `Study ${i + 1}`, a, b, c, d })) },
  hospitals: { type: "OR", rows: Array.from({ length: 65 }, (_, i) => ({ label: `Trial ${i + 1}`, a: 5 + (i * 7) % 20, b: 30, c: 8 + (i * 5) % 15, d: 25 + i % 9, group: `Hospital number ${i + 1}` })) },
  infinite: { type: "IRR", rows: [[0, 9, 0, 9], [0, 12, 2, 22], [0, 10, 1, 13], [1, 40, 0, 29], [0, 16, 1, 15]].map(([x1, t1, x2, t2], i) => ({ label: `Study ${i + 1}`, x1, t1, x2, t2 })),
              opts: { method: "GLMM", ciMethod: "PL" } },                                 // the lower limit is −∞
};

const runs = new Map();
function analysis(name) {
  if (!runs.has(name)) {
    const { type, rows, opts } = DATA[name], mods = opts?.modSpec?.map(m => m.key) ?? [];
    const studies = computeStudies(rows, type).map((s, i) => ({ ...s, mods: Object.fromEntries(mods.map(m => [m, m === YEAR ? +rows[i].label.slice(-4) : rows[i][m]])) }));
    const r = runAnalysisHeadless(studies, type, { ...OPTIONS, ...opts });
    const of = key => Float64Array.from(studies.map(s => s[key]));
    r.gosh ??= studies.length < 16 ? goshCompute(of("yi"), of("vi"), {}) : null;
    r.rob = Object.fromEntries(studies.map((s, i) => [s.label, Object.fromEntries(DOMAINS.map((d, j) => [d, ["Low", "Some concerns", "High", "NI", ""][(i * j + i + j) % 5]]))]));
    runs.set(name, { ...r, input: studies, type });
  }
  return runs.get(name);
}

// From the number at a tick to the analysis scale
const BACK = { ZCOR: Math.atanh, PLO: p => Math.log(p / (1 - p)), ZR2: r2 => Math.atanh(Math.sqrt(r2)), PAS: p => Math.asin(Math.sqrt(p)), PFT: p => Math.asin(Math.sqrt(p)) };
const same = v => v;
// The quantile of the normal distribution for each of the sorted values: Blom, as in qqnorm() up to 10 values
const blom = list => list.map((v, i) => [v, normalQuantile((i + 0.625) / (list.length + 0.25))]);

// [name, id of the svg, drawing (returns the svg if it has no id), { x, y: from a tick to the scale of the points, at: [study, x, y] }].
// at: undefined where the drawing has another place than the numbers give
function plots(name, theme, page) {
  const { all, m, mIV, profile, input: studies, type, ...r } = analysis(name);
  const t = { theme, page }, iv = mIV ?? m, forest = { profile, pooledDisplay: "Both", ciMethod: "KH", ...t };
  const bubble = draw => () => {
    const box = document.createElement("div");
    draw(r.reg.studiesUsed, r.reg, { name: r.reg.colNames.at(-1), transform: "linear" }, box, { profile, ...t });
    return box.querySelector("svg");
  };
  const effect = profile.isLog ? Math.log : BACK[type] ?? same, ofStudy = (list, x, y) => list.map(s => [s.label, x(s), y?.(s)]);
  const se = s => Math.sqrt(s.vi), yi = s => s.yi, funnel = { x: effect, y: same, at: ofStudy(all, yi, se) }, perStudy = { x: effect, at: ofStudy(all, yi) };
  const rows = DATA[name].rows, logOR = s => Math.log(s.a * s.d / (s.b * s.c)), year = s => +s.label.slice(-4);          // from the counts, not from the app
  const qq = blom(r.qqResiduals.map((v, i) => [r.qqLabels[i], v]).sort((a, b) => a[1] - b[1])).map(([[label, v], q]) => [label, q, v]);
  const [last, list] = [(r.cumulativeStudies ?? []).length - 1, [
    ["forest", "forestPlot", () => P.drawForest(all, m, forest), page || all.length > 30 ? { x: effect } : perStudy],
    ["funnel", "funnelPlot", () => P.drawFunnel(all, m, profile, { egger: r.egger, ...t }), funnel],
    ["funnel with contours", "funnelPlot", () => P.drawFunnel(all, m, profile, { contours: true, petpeese: r.petpeese, ...t }), funnel],
    ["influence", "influencePlot", () => P.drawInfluencePlot(r.influence, t), { x: same, y: same, at: ofStudy(r.influence, d => d.hat, d => d.cookD) }],
    ["Baujat", "baujatPlot", () => P.drawBaujatPlot(r.baujatResult, profile, t), { x: same, y: same, at: ofStudy(r.baujatResult.points, d => d.x, d => d.influence) }],
    r.blupResult && ["BLUP", "blupPlot", () => P.drawBlupPlot(r.blupResult, profile, t), { x: effect, at: all.length > 30 ? [] : ofStudy(r.blupResult.studies, d => d.blup) }],
    ["Q-Q", "qqPlot", () => P.drawQQPlot(r.qqResiduals, r.qqLabels, t), { x: same, y: same, at: qq.length > 2 ? qq : [] }],
    ["radial", "radialPlot", () => P.drawRadialPlot(studies, iv, profile, t), { x: same, y: same, at: ofStudy(studies, s => 1 / se(s), s => s.yi / se(s)) }],
    type === "OR" && ["L'Abbé", "labbePlot", () => P.drawLabbe(studies, m, profile, { type, ...t }), { x: same, y: same, at: rows.map(s => [s.label, 100 * s.c / (s.c + s.d), 100 * s.a / (s.a + s.b)]) }],
    ["cumulative forest", "cumulativePlot", () => P.drawCumulativeForest(r.cumResults, profile, t), { x: effect }],
    ["cumulative funnel", "cumulativeFunnelPlot", () => P.drawCumulativeFunnel(r.cumulativeStudies, r.cumResults, profile, last, t), { ...funnel, at: ofStudy(r.cumulativeStudies ?? [], yi, se) }],
    ["orchard", "orchardPlot", () => P.drawOrchardPlot(all, m, profile, { subgroup: r.subgroup, ...t }), perStudy],
    ["caterpillar", "caterpillarPlot", () => P.drawCaterpillarPlot(all, m, profile, t), all.length > 30 ? { x: effect } : perStudy],
    ["p-curve", "pCurvePlot", () => P.drawPCurve(r.pcurve, t), { y: percent => percent / 100, bins: r.pcurve }],
    ["p-uniform", "pUniformPlot", () => P.drawPUniform(r.puniform, iv, profile, t), { x: effect }],
    r.gosh && ["GOSH", "goshPlot", () => P.drawGoshPlot(r.gosh, profile, t), { x: same, y: same }],
    ["profile likelihood", "profileLikTau2Plot", () => P.drawProfileLikTau2(r.profileLikResult ?? profileLikTau2(studies, { method: "REML" }), t), { x: same, y: same }],
    ["posterior of μ", "bayesMuPlot", () => P.drawBayesMuPosterior(r.bayesResult, { reMean: r.reMeanRef, ...t }), { x: same, y: same }],
    ["posterior of τ", "bayesTauPlot", () => P.drawBayesTauPosterior(r.bayesResult, t), { x: same, y: same }],
    r.reg?.studiesUsed && ["bubble", null, bubble(P.drawBubble), { x: same, y: same, at: rows.map(s => [s.label, year(s), logOR(s)]) }],
    r.reg?.studiesUsed && ["bubble with residuals", null, bubble(P.drawPartialResidualBubble), { x: same, y: same, at: rows.map((s, i) => [s.label, year(s), PARTIAL[i]]) }],
    ["traffic light", "robTrafficLight", () => P.drawRoBTrafficLight(studies, DOMAINS, r.rob, t)],
    ["risk of bias summary", "robSummary", () => P.drawRoBSummary(studies, DOMAINS, r.rob, t)],
  ]];
  return list.filter(Boolean);
}

// The forest plots of the Multivariate mode, one per outcome and one for all, in the plot style that is chosen in the page
const MV_ROWS = [["Smith 2001", 0.31, 0.02, 0.9, 0.05], ["Jones 2003", -0.12, 0.05, 0.41, 0.03], ["Consortium for the Long-Term Evaluation of Vaccination 2004", 0.55, 0.01, 1.2, 0.08],
  ["Lee 2010", 0.2, 0.09, 0.66, 0.02], ["Novak 2014", 0.05, 0.03, 0.35, 0.04]].flatMap(([study_id, y1, v1, y2, v2]) => [{ study_id, outcome_id: "Pain", yi: y1, vi: v1 }, { study_id, outcome_id: "Function", yi: y2, vi: v2 }]);
function multivariate(theme) {
  const before = { ...mvForestState }, select = document.getElementById("plotTheme"), was = select.value;
  const choose = value => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); };
  const res = mvMeta(MV_ROWS, vcalc(MV_ROWS, { rho: 0.5 }));
  choose(theme);
  const draw = viewMode => { Object.assign(mvForestState, { lastRes: res, lastRows: MV_ROWS, alpha: 0.05, showPI: true, pageSize: 20, viewMode }); return mvForestSVGs(); };
  const out = [...draw("separate"), ...draw("combined")].map((svg, i) => {
    const outcomes = i < res.outcomeIds.length ? [i] : res.outcomeIds.map((_, o) => o);
    // From the top: the studies of an outcome, then its pooled result
    const at = outcomes.map(o => ({ studies: MV_ROWS.filter(r => r.outcome_id === String(res.outcomeIds[o])).map(r => [r.study_id, r.yi, r.yi - 1.959964 * Math.sqrt(r.vi), r.yi + 1.959964 * Math.sqrt(r.vi)]),
      pooled: [res.beta[o], ...res.ci[o]] }));
    return [`Multivariate forest ${i < res.outcomeIds.length ? res.outcomeIds[i] : "combined"}, ${theme}`, svg, { x: same, rows: at }];
  });
  Object.assign(mvForestState, before);
  choose(was);
  return out;
}

const expected = new Map();                                                               // svg → its axes and the positions of its points
export function drawSheet(names, themes) {
  const problems = [];
  let sheet = document.getElementById("plotSheet");
  if (!sheet) {
    sheet = document.body.appendChild(Object.assign(document.createElement("div"), { id: "plotSheet" }));
    sheet.style.cssText = "position:absolute;left:0;top:0;z-index:99999;display:flex;flex-wrap:wrap;gap:6px;width:1600px;align-items:flex-start;background:var(--bg-base)";
  }
  const paged = ["forest", "BLUP", "cumulative forest", "caterpillar"];
  const jobs = names.flatMap(name => themes.flatMap(theme => [0, ...(DATA[name].rows.length > 30 ? [1] : [])].flatMap(page =>
    plots(name, theme, page).filter(([plot]) => !page || paged.includes(plot)).map(job => [name, theme, page, ...job]))));
  for (const [name, theme, page, plot, id, draw, where] of jobs) {
    const title = `${plot}, ${name}, ${theme}${page ? ", page 2" : ""}`;
    let svg;
    try { const drawn = draw(); svg = id ? document.getElementById(id) : drawn; } catch (e) { problems.push(`${title}: ${e.message}`); continue; }
    const copy = svg.cloneNode(true);
    copy.removeAttribute("id");
    copy.dataset.title = title;
    if (where) expected.set(copy, where);
    sheet.append(copy);
    if ([...copy.querySelectorAll("*")].some(e => [...e.attributes].some(a => a.name !== "href" && /NaN|undefined|Infinity/.test(a.value)) || (!e.childElementCount && /\bNaN\b|undefined/.test(e.textContent))))
      problems.push(`${title}: NaN or undefined`);
  }
  for (const theme of themes) for (const [title, text, where] of multivariate(theme)) {
    const box = document.createElement("div");
    box.innerHTML = text;
    box.firstElementChild.dataset.title = title;
    expected.set(box.firstElementChild, where);
    sheet.append(box.firstElementChild);
  }
  return problems;
}

export const paperSheet = () => [...document.querySelectorAll("#plotSheet > svg")].filter(svg => !/^Multivariate/.test(svg.dataset.title)).map(svg => [svg.dataset.title, withLightColours(() => serializeSVG(svg))]);

// Corners of a text on the screen, without the free space in its box. Works for turned text
function corners(text) {
  const { x, y, width: w, height: h } = text.getBBox(), m = text.getScreenCTM(), dx = Math.min(1.5, w / 10), dy = h / 5;
  return [[x + dx, y + dy], [x + w - dx, y + dy], [x + w - dx, y + h - dy], [x + dx, y + h - dy]].map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]);
}
// Two rectangles are apart if they are on one of the directions of their sides
const apart = (p, q) => [p, q].some(r => [0, 1].some(i => {
  const [dx, dy] = [r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]], on = s => s.map(([x, y]) => dx * y - dy * x), [a, b] = [on(p), on(q)];
  return Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a);
}));
const ticks = axis => [...axis.querySelectorAll(".tick")].map(t => ({ text: t.querySelector("text")?.textContent ?? "", box: t.querySelector("line").getBoundingClientRect() })).filter(t => t.text);

export function auditSheet() {
  const problems = [];
  for (const svg of document.querySelectorAll("#plotSheet > svg")) {
    const say = text => problems.push(`${svg.dataset.title}: ${text}`), box = svg.getBoundingClientRect();
    const texts = [...svg.querySelectorAll("text")].filter(t => t.textContent.trim()).map(t => ({ what: t.textContent.slice(0, 40), at: corners(t) }));
    for (const { what, at } of texts) {
      const xs = at.map(p => p[0]), ys = at.map(p => p[1]);
      const by = Math.max(box.left - Math.min(...xs), Math.max(...xs) - box.right, box.top - Math.min(...ys), Math.max(...ys) - box.bottom);
      if (by > 1) say(`"${what}" is ${Math.ceil(by)} px outside`);
    }
    texts.forEach((a, i) => texts.slice(0, i).forEach(b => { if (!apart(a.at, b.at)) say(`"${b.what}" and "${a.what}" overlap`); }));

    const axes = [...new Set([...svg.querySelectorAll(".tick")].map(t => t.parentNode))].map(axis => ({ ticks: ticks(axis), line: axis.querySelector(".domain")?.getBoundingClientRect() })).filter(a => a.ticks.length);
    for (const { ticks } of axes) {
      const labels = ticks.map(t => t.text);
      if (new Set(labels).size < labels.length) say(`the same tick twice: ${labels.join(" ")}`);
      if (labels.length < 3 || labels.length > 12) say(`${labels.length} ticks: ${labels.join(" ")}`);
    }
    const x = axes.find(a => a.line && a.line.width > a.line.height), y = axes.find(a => a.line && a.line.height > a.line.width);
    if (x) for (const c of svg.querySelectorAll("circle:not(.legend-key), polygon")) {
      const r = c.getBoundingClientRect(), [cx, cy] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
      if (cy > x.line.top + 4 || cy < box.top + 40) continue;                              // the legend, above or below
      if (cx < x.line.left - 2 || cx > x.line.right + 2) say(`a ${c.tagName} beside the x axis`);
      if (y && (cy < y.line.top - 2 || cy > y.line.bottom + 2)) say(`a ${c.tagName} above or below the y axis`);
    }

    // Ticks and points against the numbers. Between the first and the last tick an axis is even on the analysis scale
    const where = expected.get(svg);
    if (where && !axes.length) { if (where.at?.length || where.bins?.k || where.rows) say("nothing is drawn"); continue; }
    const number = text => parseFloat(text.replace("−", "-").replace(/,/g, "")), middle = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
    for (const [axis, i] of [[x, 0], [y, 1]]) {
      const values = axis?.ticks.map(t => number(t.text)) ?? [];
      const rising = values.map((v, j) => j && Math.sign(v - values[j - 1]) * Math.sign(middle(axis.ticks[j].box)[i] - middle(axis.ticks[j - 1].box)[i]) * (i ? -1 : 1));
      if (new Set(rising.slice(1)).size > 1) say(`the numbers at the ticks go up and down: ${axis.ticks.map(t => t.text).join(" ")}`);
    }
    const on = (axis, i, back) => {
      if (!axis || !back) return null;
      const known = axis.ticks.map(t => ({ text: t.text, v: back(number(t.text)), px: middle(t.box)[i] })).filter(t => Number.isFinite(t.v));
      if (known.length < 2) return say("an axis without two ticks") ?? null;
      const [a, b] = [known[0], known.at(-1)], place = v => a.px + (v - a.v) * (b.px - a.px) / (b.v - a.v);
      const wrong = known.filter(t => Math.abs(place(t.v) - t.px) > 1.5);
      if (wrong.length) say(`ticks that are not at their value: ${wrong.map(t => t.text).join(" ")}`);
      return place;
    };
    const px = on(x, 0, where?.x), py = on(y, 1, where?.y), off = (a, b) => !(Math.abs(a - b) < 1.5);
    if (where?.at) {
      const marks = [...svg.querySelectorAll("[aria-label]")].map(el => {
        const m = el.getScreenCTM();                                                      // a path has its place in its transform
        return [el.getAttribute("aria-label"), el.tagName === "path" ? [m.e, m.f] : middle(el.getBoundingClientRect())];
      });
      const wrong = where.at.filter(([label, vx, vy]) => !marks.some(([text, at]) => (text.startsWith(`${label},`) || text.startsWith(`${label} ←`)) && !off(at[0], px(vx)) && (vy === undefined || !off(at[1], py(vy)))));
      if (wrong.length) say(`${wrong.length} of ${where.at.length} studies are not where their numbers are: ${wrong.slice(0, 3).map(w => w[0]).join(", ")}`);
    }
    if (where?.bins) {
      const bars = [...svg.querySelectorAll(".pcurve-bar")].map(b => b.getBoundingClientRect()), { bins, expected33, k } = where.bins, zero = py(0);
      const curve = svg.querySelector("polyline"), m = curve?.getScreenCTM();
      if (bars.length ? bins.some((b, i) => off(bars[i].top, py(b.count / k)) || off(bars[i].bottom, zero) || off(middle(bars[i])[0], middle(x.ticks[i].box)[0])) : k > 0) say("the bars are not as high as the shares");
      if (curve && expected33.some((v, i) => off(m.f + m.d * curve.points[i].y, py(v)))) say("the 33% curve is not at its values");
    }
    if (where?.rows) {
      const inPlot = [...svg.querySelectorAll("g > rect")].map(r => middle(r.getBoundingClientRect())), diamonds = [...svg.querySelectorAll("polygon")].map(d => d.getBoundingClientRect());
      const lines = [...svg.querySelectorAll("g > line")].map(l => l.getBoundingClientRect()), names = [...svg.querySelectorAll("text")].map(t => [t.querySelector("title")?.textContent ?? t.textContent, middle(t.getBoundingClientRect())[1]]);
      let next = 0;
      where.rows.forEach(({ studies, pooled }, o) => {
        for (const [name, est, lo, hi] of studies) {
          const [bx, by] = inPlot[next++];
          const line = lines.find(l => Math.abs(middle(l)[1] - by) < 1 && l.width > 0);
          if (off(bx, px(est)) || !line || off(line.left, px(lo)) || off(line.right, px(hi)) || !names.some(([text, ty]) => text.startsWith(name) && Math.abs(ty - by) < 4)) say(`${name}: not where its numbers are`);
        }
        const d = diamonds[o], m = svg.querySelectorAll("polygon")[o].points[0].x + svg.querySelectorAll("polygon")[o].getScreenCTM().e;
        if (off(m, px(pooled[0])) || off(d.left, px(pooled[1])) || off(d.right, px(pooled[2]))) say(`pooled result ${o + 1}: not where its numbers are`);
      });
    }
    if (y && y.line.height < 150) say(`${Math.round(y.line.height)} px left for the plot`);
  }
  return problems;
}
