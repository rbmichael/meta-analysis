// =============================================================================
// run-plot-tests.mjs — Plot rendering smoke tests
// =============================================================================
// Headless smoke suite: for every exported plot function in plots.js, render
// against a real fixture and assert:
//   (a) no exception is thrown
//   (b) the resulting SVG contains at least one path/line/rect/circle/polygon
//
// Usage (standalone):  node js/test-harness/run-plot-tests.mjs
//                      npm run test:plots
// Usage (from run_tests.mjs): import { runPlotTests } from '...'
// =============================================================================

import { readFileSync } from "node:fs";
import { setup, makeSvg, makeContainer } from "./plot-test-env.mjs";
import { computeStudies, runAnalysisHeadless, runNetworkHeadless } from "../analysis-headless.js";
import { meta, influenceDiagnostics, baujat, blupMeta, pCurve, pUniform,
         metaRegression, profileLikTau2, bayesMeta, cumulativeMeta, compute } from "../../stats/analysis.js";
import { goshCompute } from "../../stats/gosh.js";
import { effectProfiles } from "../../core/profiles.js";
import { networkForestNote, networkGraphNote, networkOrder, networkRanksNote, networkTables, regressionBubbleNote } from "../../io/sections.js";
import { textWidth, wrapText } from "../../plots/plotHelpers.js";
import {
  drawForest, drawFunnel,
  drawBubble, drawPartialResidualBubble,
  drawInfluencePlot, drawCumulativeForest, drawCumulativeFunnel,
  drawOrchardPlot, drawCaterpillarPlot,
  drawBlupPlot, drawBaujatPlot, drawLabbe,
  drawRoBTrafficLight, drawRoBSummary,
  drawGoshPlot, drawProfileLikTau2,
  drawBayesTauPosterior, drawBayesMuPosterior,
  drawQQPlot, drawRadialPlot, setTooltipElement,
  drawPCurve, drawPUniform, drawNetworkGraph, drawNetworkForest, drawNetworkRanks, drawNetworkFunnel,
} from "../../plots/plots.js";
import { PLOT_THEMES } from "../../plots/plotThemes.js";
import { HELP } from "../../ui/help.js";
import { GUIDE } from "../../ui/guide.js";

// ── Fixture data (module-level constants, no DOM needed) ──────────────────────

// Normand 1999 — 4-study SMD dataset.
const NORMAND_RAW = [
  { label: 'Edinburgh',          n1: 155, m1:  55, sd1: 47, n2: 156, m2:  75, sd2: 64 },
  { label: 'Orpington-Mild',     n1:  31, m1:  27, sd1:  7, n2:  32, m2:  29, sd2:  4 },
  { label: 'Orpington-Moderate', n1:  75, m1:  64, sd1: 17, n2:  71, m2: 119, sd2: 29 },
  { label: 'Orpington-Severe',   n1:  18, m1:  66, sd1: 20, n2:  18, m2: 137, sd2: 48 },
];

// BCG vaccine: a/b/c/d cell counts for L'Abbé plot.
const BCG_BINARY = [
  { label: 'Aronson 1948',            a:  4, b:  119, c:  11, d:  128 },
  { label: 'Ferguson & Simes 1949',   a:  6, b:  300, c:  29, d:  274 },
  { label: 'Rosenthal 1960',          a:  3, b:  228, c:  11, d:  209 },
  { label: 'Hart & Sutherland 1977',  a: 62, b:13536, c: 248, d:12619 },
  { label: 'Frimodt-Moller 1973',     a: 33, b: 5036, c:  47, d: 5761 },
  { label: 'Stein & Aronson 1953',    a:180, b: 1361, c: 372, d: 1079 },
  { label: 'Vandiviere 1973',         a:  8, b: 2537, c:  10, d:  619 },
  { label: 'TPT Madras 1980',         a:505, b:87886, c: 499, d:87892 },
  { label: 'Coetzee & Berjak 1968',   a: 29, b: 7470, c:  45, d: 7232 },
  { label: 'Rosenthal 1961',          a: 17, b: 1699, c:  65, d: 1600 },
  { label: 'Comstock 1974',           a:186, b:50448, c: 141, d:27197 },
  { label: 'Comstock & Webster 1969', a:  5, b: 2493, c:   3, d: 2338 },
  { label: 'Comstock 1976',           a: 27, b:16886, c:  29, d:17825 },
];

// BCG vaccine: pre-computed log-OR (yi/vi) with year moderator for bubble/regression.
const BCG_GENERIC_RAW = [
  { label: 'Aronson 1948',            yi: -0.8893, vi: 0.3256, year: 1948 },
  { label: 'Ferguson & Simes 1949',   yi: -1.5854, vi: 0.1946, year: 1949 },
  { label: 'Rosenthal 1960',          yi: -1.3481, vi: 0.4154, year: 1960 },
  { label: 'Hart & Sutherland 1977',  yi: -1.4416, vi: 0.0200, year: 1977 },
  { label: 'Frimodt-Moller 1973',     yi: -0.2175, vi: 0.0512, year: 1973 },
  { label: 'Stein & Aronson 1953',    yi: -0.7861, vi: 0.0069, year: 1953 },
  { label: 'Vandiviere 1973',         yi: -1.6209, vi: 0.2230, year: 1973 },
  { label: 'TPT Madras 1980',         yi:  0.0120, vi: 0.0040, year: 1980 },
  { label: 'Coetzee & Berjak 1968',   yi: -0.4694, vi: 0.0564, year: 1968 },
  { label: 'Rosenthal 1961',          yi: -1.3713, vi: 0.0730, year: 1961 },
  { label: 'Comstock 1974',           yi: -0.3394, vi: 0.0124, year: 1974 },
  { label: 'Comstock & Webster 1969', yi:  0.4459, vi: 0.5325, year: 1969 },
  { label: 'Comstock 1976',           yi: -0.0173, vi: 0.0714, year: 1976 },
];

const BASE_OPTS = {
  method: 'REML', ciMethod: 'normal', alpha: 0.05,
  useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
  isMHorPeto: false, hasClusters: false,
  rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
  modSpec: [], scaleModSpec: [], interactionSpec: [],
  cumulativeOrder: 'input',
  selModeVal: 'mle', selPreset: 'b5', selWeightFn: 'vevea-hedges', selSides: 2,
  selCuts: [0.025, 0.05, 1.0],
  bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
  fsnTrivial: 0.1,
};

// Bubble plots of a meta-regression with a GLMM. Data: rows of crosscheck_glmm_reg.json. Expected values: from the coefficients (ml$beta) and their
// covariance (ml$vcov) in that file, combined in R, with r the row, d its counts for the studies used and X its design matrix:
//   es <- escalc(<measure>, …d)               # OR: ai, bi, ci, di; IRR: x1i, t1i, x2i, t2i; PLO: xi, ni
//   e  <- es$yi - drop(X %*% b)
//   at <- min(x) - pad + c(10, 60, 110) * (max(x) - min(x) + 2 * pad) / 119, pad <- 0.12 * diff(range(x))     # 3 of the 120 points of the plot
//   l  <- colMeans(X); l[1] <- 1; l[foc] <- basis(at)          # plain means; foc: the columns of the moderator on the x axis
//   se <- sqrt(drop(l %*% V %*% l));  line <- sum(b * l);  line -+ qnorm(.975) * se                           # bubble plot
//   line <- sum(b[foc] * l[foc]) + mean(e);  line -+ qnorm(.975) * se;  y <- e + drop(X[, foc] %*% b[foc])     # partial residual plot
// basis(a) is a; for poly2 c(a - c0, (a - c0)^2) with c0 the centre of X; for rcs3 c(a, the nonlinear column of scripts/crosscheck_glmm_reg.R)
const GLMM_REG = JSON.parse(readFileSync(new URL('../crosscheck_glmm_reg.json', import.meta.url), 'utf8')).rows;
function glmmRegression(name) {
  const r = GLMM_REG.find(row => row.name === name), column = (cols, i) => Object.fromEntries(Object.entries(cols).map(([key, v]) => [key, v[i]]));
  const studies = Object.values(r.data)[0].map((_, i) => ({ ...compute(column(r.data, i), r.type), label: `S${i}`,
    mods: Object.fromEntries(r.moderators.map(m => [m.key, r.mods[m.key][i] ?? (m.type === 'categorical' ? '' : NaN)])) }));
  return { r, reg: metaRegression(studies, r.moderators, 'GLMM', 'normal', { type: r.type, interactions: r.interactions }), mod: { name: r.moderators[0].key, transform: r.moderators[0].transform } };
}

const nums = text => text.trim().split(/[\s,]+/).map(Number);
const GLMM_PLOTS = [
  { row: 'bcg, year', fn: drawBubble, x: [1947.494453781513, 1964.166722689076, 1980.838991596639],
    line:  [-1.378666481593, -0.855535799709, -0.332405117824], lower: [-2.056553283885, -1.179290390758, -0.822040184454], upper: [-0.700779679302, -0.531781208659, 0.157229948805],
    y:  nums('-0.938694141 -1.666190729 -1.386294361 -1.456443549 -0.219141086 -0.958122041 -1.633775838 0.012020601 -0.471746036 -1.401210139 -0.340849646 0.446634682 -0.017341874'),
    vi: nums('0.357124952 0.208132394 0.433413078 0.020314413 0.0519517773 0.00990526552 0.227009675 0.00400696201 0.056977124 0.0754217263 0.0125251338 0.534162172 0.0716351173') },
  { row: 'random, quadratic year, no information, missing', fn: drawBubble, x: [1989.6524369747899, 2001.1146218487395, 2012.5768067226891],
    line:  [0.4217479391933, -0.3261019405267, 0.0469239123753], lower: [-1.3413386125548, -1.2150613516777, -1.5559659685040], upper: [2.1848344909414, 0.5628574706242, 1.6498137932547],
    y:  nums('1.203972804 -1.704748092 0.287682072 -0.405465108 0.374693449 -2.833213344 0.060624622 0.715620036 -0.405465108 -0.492476485'),
    vi: nums('0.433333333 0.590909091 0.291666667 0.833333333 0.153409091 2.11764706 0.121323529 0.0676767677 0.833333333 0.146464646') },
  { row: 'random, quadratic year, no information, missing', fn: drawPartialResidualBubble, x: [1989.652436974790, 2001.114621848739, 2012.576806722689],
    line:  [0.579968052696, -0.167881827024, 0.205144025878], lower: [-1.183118499052, -1.056841238175, -1.397745855001], upper: [2.343054604444, 0.721077584127, 1.808033906758],
    y:  nums('1.534393406 -1.374327491 0.618102674 -0.075044507 0.705114051 -2.502792742 0.391045223 1.046040638 -0.075044507 -0.162055883'),
    vi: nums('0.433333333 0.590909091 0.291666667 0.833333333 0.153409091 2.11764706 0.121323529 0.0676767677 0.833333333 0.146464646') },
  { row: 'random, restricted cubic spline', fn: drawBubble, x: [0.9625546218487, 5.4953277310924, 10.0281008403361],
    line:  [1.0996063262742, 0.4457942655774, -1.2517068301088], lower: [0.3670338702393, 0.0951641011145, -2.0129048928668], upper: [1.8321787823092, 0.7964244300402, -0.4905087673508],
    y:  nums('0.567579727 -0.693107221 0.153334020 1.190419838 1.167619252 1.278197866 -0.349441639 1.514127733 0.847849432 -1.243970217 -0.169494543 0.513083632 0.894499462 1.230755783'),
    vi: nums('0.0553077421 0.0427561761 0.153664799 0.18194257 0.0459003315 0.126157147 0.141689849 0.266883117 0.0432619068 0.158320785 0.0565856651 0.0297868459 0.100985944 0.0239068724') },
  { row: 'random, restricted cubic spline', fn: drawPartialResidualBubble, x: [0.9625546218487, 5.4953277310924, 10.0281008403361],
    line:  [-0.0371415108331, -0.6909535715300, -2.3884546672162], lower: [-0.7697139668681, -1.0415837359928, -3.1496527299741], upper: [0.6954309452019, -0.3403234070671, -1.6272566044582],
    y:  nums('-0.623464724 -1.884151672 -1.037710431 -0.000624613 -0.023425199 0.087153415 -1.540486090 0.323083282 -0.343195019 -2.435014668 -1.360538994 -0.677960819 -0.296544989 0.039711332'),
    vi: nums('0.0553077421 0.0427561761 0.153664799 0.18194257 0.0459003315 0.126157147 0.141689849 0.266883117 0.0432619068 0.158320785 0.0565856651 0.0297868459 0.100985944 0.0239068724') },
  { row: 'random, continuous and categorical', fn: drawPartialResidualBubble, x: [1.07203361344538, 5.29220168067227, 9.51236974789916],
    line:  [0.00308077581299, 0.04822316245511, 0.09336554909724], lower: [-0.41941217378035, -0.12739546732806, -0.26434018238794], upper: [0.42557372540632, 0.22384179223828, 0.45107128058243],
    y:  nums('0.135505052 -0.109511315 -0.234980337 0.014420962 0.219588170 -0.059691462 -0.123356582 0.695831320 0.471196344 0.247557252 -0.475935803 0.505112131 -0.423279008 -0.564247472 0.800993480 0.224141493 -0.038222772 -0.710316543 0.444800571 0.031031010'),
    vi: nums('0.0572916667 0.0928030303 0.015736246 0.0904365904 0.0454159593 0.0284833091 0.0234449761 0.0376526459 0.0476434426 0.0192376521 0.0256056001 0.0389986825 0.0506091846 0.0363247863 0.0469176214 0.0935897436 0.0555555556 0.271276596 0.0189576312 0.015425852') },
  // With an interaction there is no band. line <- b[dose] * at + mean(e)
  { row: 'random, interaction', fn: drawPartialResidualBubble, x: [0.770453781513, 5.042722689076, 9.314991596639], line: [0.159789772374, 0.373665583008, 0.587541393642] },
];

// Partial residual plots of a weighted regression: BCG, log OR, REML, latitude (as `transform`) and year. From R:
//   r <- rma(yi, vi, mods = cbind(B, year)), with B = basis(ablat); b <- coef(r); w <- 1 / (vi + r$tau2); e <- yi - fitted(r)
//   line <- basis(at) %*% b[focal] + weighted.mean(e, w)      # this mean is 0
//   band: line -+ qnorm(.975) * se, se of the prediction at `at` and the weighted mean of year;  y <- e + B %*% b[focal]
// `at` as above. rcs3: the linear column and the nonlinear one of Harrell, with knots at the 10th, 50th and 90th percentile
const BCG_CURVES = {
  yi: nums('-0.93869414 -1.66619073 -1.38629436 -1.45644355 -0.21914109 -0.95812204 -1.63377584 0.0120206 -0.47174604 -1.40121014 -0.34084965 0.44663468 -0.01734187'),
  vi: nums('0.35712495 0.20813239 0.43341308 0.02031441 0.05195178 0.00990527 0.22700968 0.00400696 0.05697712 0.07542173 0.01252513 0.53416217 0.07163512'),
  ablat: nums('44 55 42 52 13 44 19 13 27 42 18 33 33'), year: nums('1948 1949 1960 1977 1973 1953 1973 1980 1968 1961 1974 1969 1976'),
  x: [12.3364705882, 34.2188235294, 56.1011764706],
  fits: [
    { transform: 'linear', line: [-0.355510813639, -0.98611363013, -1.61671644662], lower: [-0.77367179843, -1.21593331507, -2.12984936743], upper: [0.0626501711521, -0.756293945188, -1.10358352582],
      y: nums('-1.0322075929 -1.76515998511 -1.54527743942 -1.70817526698 -0.449049598144 -1.07891450395 -1.86368434814 -0.256078523611 -0.674375537095 -1.56564902163 -0.576213960353 0.238549380695 -0.263617784773') },
    { transform: 'poly2', line: [0.25045471393, 0.00710451182023, -1.11566921463], lower: [-0.267224516932, -0.395356877485, -1.81573561667], upper: [0.768133944792, 0.409565901125, -0.415602812582],
      y: nums('-0.148093825504 -0.885481713836 -0.71438962549 -0.952690887138 0.324176766191 -0.216978217165 -1.09045798381 0.486099367866 0.121028307852 -0.739196703822 0.192576907859 1.02951772952 0.496302091195') },
    { transform: 'rcs3', line: [0.0333305985441, -0.155701395514, -1.3213315182], lower: [-0.455504053904, -0.579458532526, -1.95770605592], upper: [0.522165250992, 0.268055741498, -0.684956980473],
      y: nums('-0.361741532988 -1.09916426971 -0.928455513606 -1.16734919782 0.109657849057 -0.430800166579 -1.30497690094 0.27133651203 -0.0933163673518 -0.953297440324 -0.021976857661 0.81513820593 0.281678628903') },
  ],
};

// The drawing read back. The scale of an axis, from its first and last tick (d3 sets a tick 0.5 px further): value → pixel
function axisScale(svg, axis) {
  const ticks = [...svg.querySelectorAll('g.tick')].map(tick => [...tick.getAttribute('transform').match(/translate\(([^,]+),([^)]+)\)/).slice(1).map(Number), Number(tick.textContent.replace('−', '-'))])
    .filter(([x, y]) => axis === 'x' ? y === 0 : x === 0);
  const [a, b] = [ticks[0], ticks.at(-1)].map(([x, y, value]) => ({ value, px: (axis === 'x' ? x : y) - 0.5 }));
  return v => a.px + (v - a.value) * (b.px - a.px) / (b.value - a.value);
}
const points = path => [...(path?.getAttribute('d') ?? '').matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(match => [+match[1], +match[2]]);
function readPlot(svg) {
  const line = svg.querySelector('g > line[stroke-width="2"]'), curve = svg.querySelector('g > path[stroke-width="2"]'), band = points(svg.querySelector('g > path[stroke="none"]'));
  const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(a => +line?.getAttribute(a)), onCurve = points(curve);
  return {
    band: band.length,
    lineAt: px => line ? y1 + (px - x1) * (y2 - y1) / (x2 - x1) : onCurve.find(([x]) => Math.abs(x - px) < 0.01)?.[1],
    bandAt: px => band.filter(([x]) => Math.abs(x - px) < 0.01).map(([, y]) => y).sort((a, b) => b - a),      // lower limit first: it has the larger pixel
    circles: [...svg.querySelectorAll('circle')].map(c => ({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), r: +c.getAttribute('r') })),
  };
}

// ── Exported test entry point ─────────────────────────────────────────────────

// ── Network mode ──────────────────────────────────────────────────────────────
// Numbers, order and sizes against R (js/tests/crosscheck_network.json). Whether a name is covered or cut off needs a browser: js/tests/plot-sheet.js
const NETWORKS = JSON.parse(readFileSync(new URL('../crosscheck_network.json', import.meta.url), 'utf8'));
function networkChecks(expect, smoke) {
  console.log('--- Network mode ---');
  const load = (name, measure, opts) => {
    const { rows } = NETWORKS.networks.find(n => n.name === name), ref = NETWORKS.analyses.find(a => a.network === name && a.measure === measure);
    const args = runNetworkHeadless(rows.study.map((_, i) => Object.fromEntries(Object.keys(rows).map(key => [key, rows[key][i]]))), measure, { reference: ref.treatments[0], ...opts });
    return { args, ref, rows, profile: effectProfiles[measure] };
  };
  const $$ = selector => [...document.querySelectorAll(selector)], texts = id => $$(`#${id} text`).map(t => t.textContent), num = (el, a) => +el.getAttribute(a), near = (a, b, tol) => Math.abs(a - b) <= tol;
  const { args, ref, rows, profile } = load('Dogliotti 2014', 'OR', { smallIsGood: true });
  for (const theme of Object.keys(PLOT_THEMES)) {
    smoke(`drawNetworkGraph theme=${theme}`, 'networkGraph', () => drawNetworkGraph(args, { theme }));
    smoke(`drawNetworkForest theme=${theme}`, 'networkForestPlot', () => drawNetworkForest(args, profile, { theme }));
    if (theme === 'bw') expect('black and white: only black, white and grey', $$('#networkGraph *, #networkForestPlot *').flatMap(e => [e.getAttribute('fill'), e.getAttribute('stroke')]).filter(c => c?.startsWith('#')).every(c => /^#(..)\1\1$/.test(c)));
  }

  // What stands where in the graph that is drawn: the treatments in the order of the rows, clockwise from the top; each line, name and number at its own place
  const graphPlaces = (name, rows, ref, t) => {
    const order = [...new Set(rows.treatment.filter((_, i) => !ref.leftOut.some(l => l.study === rows.study[i])))], circles = $$('#networkGraph .net-node').map(c => ({ x: num(c, 'cx'), y: num(c, 'cy'), r: num(c, 'r') }));
    const R = Math.hypot(circles[0].x, circles[0].y), index = (x, y) => circles.findIndex(c => Math.hypot(c.x - x, c.y - y) < 0.01);
    expect(`graph, ${name}: the circles stand in the order of the table, clockwise from the top`, order.length === t && circles.length === t && circles.every((c, i) => near(c.x, R * Math.sin(2 * Math.PI * i / t), 0.01) && near(c.y, -R * Math.cos(2 * Math.PI * i / t), 0.01)));
    const key = (a, b) => [a, b].sort((p, q) => p - q).join(), pairs = new Map(ref.pairs.a.map((a, p) => [key(order.indexOf(ref.treatments[a]), order.indexOf(ref.treatments[ref.pairs.b[p]])), ref.pairs.k[p]]).filter(p => p[1]));
    const ends = l => ['x1', 'y1', 'x2', 'y2'].map(a => num(l, a)), lines = $$('#networkGraph .net-line').map(l => { const [x1, y1, x2, y2] = ends(l); return { key: key(index(x1, y1), index(x2, y2)), at: ends(l), w: num(l, 'stroke-width') }; });
    const most = Math.max(...pairs.values()), widest = Math.max(...lines.map(l => l.w));
    expect(`graph, ${name}: a line between the circles of each pair that R has, as wide as its studies`, lines.length === pairs.size && new Set(lines.map(l => l.key)).size === pairs.size && lines.every(l => near(l.w, Math.max(0.8, widest * pairs.get(l.key) / most), 0.01)));
    const off = (x, y, [x1, y1, x2, y2]) => { const f = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2))); return Math.hypot(x - x1 - f * (x2 - x1), y - y1 - f * (y2 - y1)); };
    const counts = $$('#networkGraph .net-count').map(c => ({ k: +c.textContent, on: lines.filter(l => off(num(c, 'x'), num(c, 'y') - 3.5, l.at) < 1) }));
    if (counts.length) expect(`graph, ${name}: each number of studies on its own line`, counts.every(c => c.on.length === 1 && pairs.get(c.on[0].key) === c.k) && new Set(counts.map(c => c.on[0]?.key)).size === pairs.size);
    // A name is nearest to its own circle, or a thin line goes from that circle to it
    const leaders = $$('#networkGraph .net-leader').map(ends), astray = $$('#networkGraph .net-name').filter(e => {
      const spans = [...e.children].map(s => [num(s, 'x'), num(s, 'y'), textWidth(s.textContent.trimEnd(), 11)]), anchor = e.getAttribute('text-anchor'), from = ([x, , w]) => anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
      const b = { x0: Math.min(...spans.map(from)), x1: Math.max(...spans.map(s => from(s) + s[2])), y0: spans[0][1] - 11, y1: spans.at(-1)[1] + 4 }, gap = c => Math.hypot(Math.max(b.x0 - c.x, 0, c.x - b.x1), Math.max(b.y0 - c.y, 0, c.y - b.y1)) - c.r;
      const own = circles[order.indexOf(e.textContent)], led = leaders.some(([x1, y1, x2, y2]) => own && near(Math.hypot(x1 - own.x, y1 - own.y), own.r, 0.01) && x2 > b.x0 - 5 && x2 < b.x1 + 5 && y2 > b.y0 - 5 && y2 < b.y1 + 5);
      return !own || !(led || gap(own) < 12 && circles.every(c => c === own || gap(c) > gap(own)));
    });
    expect(`graph, ${name}: each name at its own circle`, !astray.length && new Set($$('#networkGraph .net-name').map(e => e.textContent)).size === t);
    const spots = $$('#networkGraph [aria-label]').map(e => [e.getAttribute('aria-label'), e]);
    expect(`graph, ${name}: the tooltips are those of the circle and the line below them`, spots.length === t + pairs.size && order.every((n, i) => spots.some(([label, e]) => label.startsWith(`${n}: `) && e.tagName === 'circle' && index(num(e, 'cx'), num(e, 'cy')) === i))
      && lines.every(l => { const [a, b] = l.key.split(',').map(i => order[i]); return spots.some(([label, e]) => e.tagName === 'line' && [`${a} vs ${b}: `, `${b} vs ${a}: `].some(s => label.startsWith(s + pairs.get(l.key) + ' stud')) && [0, 2].every(i => off(ends(e)[i], ends(e)[i + 1], l.at) < 0.01)); }));
  };

  // The graph. Participants: added up from the rows of the studies that R uses
  drawNetworkGraph(args);
  const size = t => rows.study.reduce((s, study, i) => rows.treatment[i] === t && !ref.leftOut.some(l => l.study === study) ? s + rows.n[i] : s, 0);
  const points = $$('#networkGraph circle[aria-label]').map(c => c.getAttribute('aria-label')), lines = $$('#networkGraph line[aria-label]').map(c => c.getAttribute('aria-label'));
  expect('graph: each circle says its participants', ref.treatments.every(t => points.some(p => p.startsWith(`${t}: `) && p.endsWith(`, ${size(t)} participants`))) && points.length === 8);
  const radii = $$('#networkGraph .net-node').map(c => num(c, 'r')), sizes = args.res.treatments.map(size), top = Math.max(...sizes);
  expect('graph: the area is in proportion to the participants', radii.every((r, i) => near(r ** 2, Math.max(...radii) ** 2 * sizes[i] / top, 0.01)));
  const pairs = ref.pairs.a.map((a, i) => [ref.treatments[a], ref.treatments[ref.pairs.b[i]], ref.pairs.k[i]]).filter(p => p[2]);
  const drawn = $$('#networkGraph .net-line').map(l => num(l, 'stroke-width')), shown = $$('#networkGraph line[aria-label]').map(l => l.__data__);
  expect('graph: one line for each pair that is compared, with its number of studies', lines.length === pairs.length && pairs.every(([a, b, k]) => lines.some(l => [`${a} vs ${b}: ${k} stud`, `${b} vs ${a}: ${k} stud`].some(t => l.startsWith(t)))));
  expect('graph: the width is in proportion to the studies', drawn.length === pairs.length && drawn.every((w, i) => near(w / drawn[0], shown[i].k / shown[0].k, 1e-9)));
  expect('graph: the number of studies on each line', $$('#networkGraph .net-count').map(t => +t.textContent).sort().join() === pairs.map(p => p[2]).sort().join());
  graphPlaces('Dogliotti', rows, ref, 8);
  const inKey = ['Area = participants:', String(Math.min(...sizes)), String(top), 'Width = studies:', '1', '8'];
  expect('graph: what area and width mean, with the smallest and the largest number', $$('#networkGraph .legend-text').map(t => t.textContent).join() === inKey.join());
  const twoArms = $$('#networkGraph line[aria-label]').map(l => l.getAttribute('aria-label')), multi = ref.designs.filter(d => d.treatments.length > 2 && [1, 7].every(i => d.treatments.includes(i))).reduce((s, d) => s + d.k, 0);
  expect('graph: how many of the studies have more than two arms', twoArms.some(l => l.includes('Aspirin') && l.includes('VKAs') && l.endsWith(`(${multi} with more than two arms)`)));
  const linde = load('Linde 2016', 'OR'), fat = load('dietaryfat', 'IRR');
  drawNetworkGraph(linde.args);
  expect('graph: with 22 treatments every name, no numbers on the lines', linde.ref.treatments.every(t => $$('#networkGraph .net-name').some(e => e.textContent === t)) && !$$('#networkGraph .net-count').length);
  expect('graph: the note says that small ones are drawn larger, only where they are', networkGraphNote(linde.args).includes('drawn larger') && !networkGraphNote(args).includes('drawn larger'));
  graphPlaces('Linde', linde.rows, linde.ref, 22);
  drawNetworkGraph(fat.args);
  graphPlaces('dietary fat', fat.rows, fat.ref, 3);
  const studiesOf = t => fat.rows.treatment.filter(x => x === t).length, fatRadii = $$('#networkGraph .net-node').map(c => num(c, 'r')), fatNames = [...new Set(fat.rows.treatment)];
  expect('graph: with rate ratios the area is in proportion to the studies, not to the person-time', fatRadii.length === 3 && fatRadii.every((r, i) => near(r ** 2 / fatRadii[0] ** 2, studiesOf(fatNames[i]) / studiesOf(fatNames[0]), 0.01)));
  expect('graph: rate ratios have no n, so the area is by studies', texts('networkGraph').includes('Area = studies:') && !$$('#networkGraph [aria-label*=participant]').length && networkGraphNote(fat.args).startsWith('Area of a circle = number of studies'));

  // The forest plot: order, numbers and intervals as in R, at each level
  for (const [alpha, level, key] of [[0.05, 95, 'ci'], [0.1, 90, 'ci90'], [0.01, 99, 'ci99']]) {
    const { args, profile } = load('Dogliotti 2014', 'OR', { smallIsGood: true, alpha }), fit = ref.fits.REML;
    drawNetworkForest(args, profile);
    const order = ref.treatments.map((_, i) => i).sort((a, b) => fit.pscore[b] - fit.pscore[a]).filter(i => i), names = $$('#networkForestPlot .net-name').map(t => t.textContent);
    expect(`forest plot, ${level}%: best treatment first`, names.join() === order.map(i => ref.treatments[i]).join());
    const has = texts('networkForestPlot'), values = has.filter(t => /^[\d.]+ \[/.test(t)), intervals = has.filter(t => t.startsWith('[')), read = t => t.match(/[\d.]+/g).map(Number);
    const agree = (shown, logs) => shown.length === logs.length && shown.every((v, j) => near(v, Math.exp(logs[j]), 5.1e-4 * Math.max(1, Math.exp(logs[j]) / 100)));
    expect(`forest plot, ${level}%: the numbers`, values.length === 7 && order.every((i, row) => agree(read(values[row]), [-fit.est[i - 1], fit[key].normal[0][i - 1], fit[key].normal[1][i - 1]]) && agree(read(intervals[row]), [fit[key].prediction[0][i - 1], fit[key].prediction[1][i - 1]])));
    // Where the marks stand, read with the ticks of the axis: the number of a tick is an odds ratio
    const ticks = $$('#networkForestPlot .tick').map(t => [+t.getAttribute('transform').match(/\(([-\d.]+)/)[1], Math.log(+t.textContent)]), [[p, v], [q, w]] = [ticks[0], ticks.at(-1)], px = at => p + (at - v) * (q - p) / (w - v);
    const marks = $$('#networkForestPlot circle').slice(-7).map(c => num(c, 'cx')), bars = selector => $$(`#networkForestPlot line${selector}`).filter(l => num(l, 'y1') === num(l, 'y2')).map(l => [num(l, 'x1'), num(l, 'x2')]).slice(-7);
    const pi = bars('[stroke-dasharray="6,3"]'), solid = bars('[stroke-width="2"]:not([stroke-dasharray])');
    expect(`forest plot, ${level}%: each circle and interval stands where the number of R is`, marks.length === 7 && order.every((i, row) => near(marks[row], px(-fit.est[i - 1]), 1)
      && [0, 1].every(e => near(solid[row][e], px(fit[key].normal[e][i - 1]), 1) && near(pi[row][e], px(fit[key].prediction[e][i - 1]), 1))));
    const upright = $$('#networkForestPlot line').filter(l => !l.closest('.tick') && num(l, 'x1') === num(l, 'x2')), caps = upright.filter(l => near(num(l, 'y2') - num(l, 'y1'), 8, 0.01)).map(l => num(l, 'x1'));
    expect(`forest plot, ${level}%: the ends of the prediction intervals`, caps.length === 14 && order.every((i, row) => [0, 1].every(e => near(caps[2 * row + e], px(fit[key].prediction[e][i - 1]), 1))));
    const none = upright.filter(l => l.getAttribute('stroke-dasharray') === PLOT_THEMES.default.nullLineDash);
    expect(`forest plot, ${level}%: one line for no difference, at an odds ratio of 1`, none.length === 1 && near(num(none[0], 'x1'), px(0), 1));
    const direct = $$('#networkForestPlot text').filter(t => !t.closest('.tick') && /^\d+$/.test(t.textContent)).map(t => +t.textContent);
    expect(`forest plot, ${level}%: the number of direct studies`, direct.join() === order.map(i => ref.pairs.k[ref.pairs.a.findIndex((a, p) => a === 0 && ref.pairs.b[p] === i)]).join());
    expect(`forest plot, ${level}%: headings, axis, legend`, ['Direct studies', `Odds ratio [${level}% CI]`, `${level}% prediction interval`, `Estimate and ${level}% CI`, 'Prediction interval', 'Odds ratio, treatment vs Apixaban (log scale)', 'Network estimates vs Apixaban — sorted by P-score'].every(t => has.includes(t)));
  }
  drawNetworkForest(args, profile, { page: 1, pageSize: 3 });
  expect('forest plot: a page has its rows, its number and the same axis', (() => {
    const at = () => $$('#networkForestPlot .tick').map(t => t.getAttribute('transform') + t.textContent).join(), second = [at(), num($$('#networkForestPlot')[0], 'width')].join(), title = texts('networkForestPlot')[0], n = $$('#networkForestPlot .net-name').length;
    const { totalPages } = drawNetworkForest(args, profile, { page: 2, pageSize: 3 });
    return totalPages === 3 && n === 3 && title.endsWith('(page 2 of 3)') && $$('#networkForestPlot .net-name').length === 1 && second === [at(), num($$('#networkForestPlot')[0], 'width')].join();
  })());
  const tree = load('tree, one study each', 'MD');
  drawNetworkForest(tree.args, tree.profile);
  expect('forest plot without degrees of freedom: no prediction interval, in the order of the data', !texts('networkForestPlot').some(t => /rediction/.test(t)) && !$$('#networkForestPlot [stroke-dasharray="6,3"]').length && networkForestNote(tree.args).includes('no prediction interval without degrees of freedom')
    && $$('#networkForestPlot .net-name').map(t => t.textContent).join() === tree.args.res.treatments.filter(t => t !== 'A').join() && networkForestNote(tree.args).endsWith('In the order of the data.'));

  // The funnel plot: every point, the sides, the line of the test, the legend and the tooltips, in each theme and for both choices. Places are read with the ticks of the axes
  const funnelPlaces = (name, measure, comparisons, theme, alpha = 0.05) => {
    const { args, ref, rows } = load(name, measure, { alpha, comparisons, reference: undefined }), { funnel } = ref, what = `funnel plot, ${name}, ${comparisons}, ${theme}`, back = ['MD', 'RD', 'SMD'].includes(measure) ? x => x : Math.log;
    smoke(`drawNetworkFunnel ${name}, ${comparisons}, theme=${theme}`, 'networkFunnelPlot', () => drawNetworkFunnel(args, { theme }));
    const studies = [...new Set(rows.study.filter(s => !ref.leftOut.some(l => l.study === s)))], all = selector => $$(`#networkFunnelPlot ${selector}`);
    // R has the treatment that comes later in the table minus the earlier one; the first one is the reference
    const points = funnel.pair.flatMap((p, i) => {
      const [later, earlier] = [ref.pairs.a[p], ref.pairs.b[p]].sort((a, b) => ref.order.indexOf(b) - ref.order.indexOf(a));
      return comparisons === 'all' || earlier === ref.order[0] ? [{ pair: `${ref.treatments[later]} vs ${ref.treatments[earlier]}`, study: studies[funnel.study[i]], x: funnel.x[i], se: funnel.se[i], alone: ref.pairs.k[p] === 1 }] : [];
    });
    const at = t => t.getAttribute('transform').match(/\(([-\d.]+),([-\d.]+)/).slice(1).map(Number), number = t => +t.textContent.replace('−', '-');
    const axes = [0, 1].map(i => {
      const ticks = all('.domain')[i].parentNode.querySelectorAll('.tick'), list = [...ticks].filter(t => t.textContent).map(t => [at(t)[i], i ? number(t) : back(number(t))]), [[p, v], [q, w]] = [list[0], list.at(-1)];
      return x => p + (x - v) * (q - p) / (w - v);
    });
    const [px, py] = axes, marks = all('.funnel-point').map(e => ({ e, at: at(e), label: e.getAttribute('aria-label') })), own = p => marks.find(m => m.label.startsWith(`${p.study}, ${p.pair}, `));
    expect(`${what}: each point where R has it, 0 at the top`, marks.length === points.length && points.every(p => own(p) && near(own(p).at[0], px(p.x), 1) && near(own(p).at[1], py(p.se), 1)) && py(0) < py(Math.max(...points.map(p => p.se))));
    expect(`${what}: the only study of a comparison is smaller and paler, and its tooltip says so`, points.every(p => own(p) && p.alone === own(p).label.endsWith('Only study of this comparison') && p.alone === (num(own(p).e, 'fill-opacity') < 0.5)));
    const end = Math.max(...points.map(p => p.se)), z = { 0.05: 1.959964, 0.1: 1.644854 }[alpha], sides = all('.funnel-arm').map(l => ['x1', 'y1', 'x2', 'y2'].map(a => num(l, a)));
    expect(`${what}: the sides, ${z} SEs from the middle`, sides.length === 2 && [-1, 1].every(side => sides.some(s => [px(0), py(0), px(side * z * end), py(end)].every((v, i) => near(s[i], v, 1)))));
    // The line of the test goes through the means of x/SE and 1/SE, with the intercept of R
    const test = funnel.tests[comparisons], line = all('.funnel-test'), mean = f => points.reduce((s, p) => s + f(p), 0) / points.length, slope = (mean(p => p.x / p.se) - test.est) / mean(p => 1 / p.se);
    const drawn = line[0]?.getAttribute('d').match(/-?[\d.]+/g).map(Number), ends = [Math.min(...points.map(p => p.se)), end].flatMap(se => [px(slope + test.est * se), py(se)]), legend = all('.legend-text').map(t => t.textContent);
    expect(`${what}: the line of the test only if there is one`, test.reason ? !line.length && !legend.includes('Line of the test') : line.length === 1 && ends.every((v, i) => near(drawn[i], v, 1)) && legend.includes('Line of the test'));
    const pairs = [...new Set(points.map(p => p.pair))], look = e => ['d', 'fill', 'stroke', 'fill-opacity'].map(a => e.getAttribute(a)).join();
    const lookOf = p => { const key = all('.legend-text').find(t => t.textContent === p).previousElementSibling; return marks.filter(m => m.label.includes(`, ${p}, `)).every(m => look(m.e) === look(key)) ? look(key) : ''; };
    expect(`${what}: the legend has each of up to 16 comparisons, with its own look`, pairs.every(p => legend.includes(p) === pairs.length <= 16) && (pairs.length > 16 || (looks => looks.size === pairs.length && !looks.has(''))(new Set(pairs.map(lookOf)))));
    if (theme === 'bw') expect(`${what}: only black, white and grey`, all('*').flatMap(e => [e.getAttribute('fill'), e.getAttribute('stroke')]).filter(c => c?.startsWith('#')).every(c => /^#(..)\1\1$/.test(c)));
  };
  for (const comparisons of ['reference', 'all']) {
    for (const theme of Object.keys(PLOT_THEMES)) funnelPlaces('Dogliotti 2014', 'OR', comparisons, theme);
    funnelPlaces('Linde 2016', 'OR', comparisons, 'default', 0.1);
    funnelPlaces('Senn 2013', 'MD', comparisons, 'default');
    funnelPlaces('tree, one study each', 'MD', comparisons, 'bw');
  }

  const nasty = '<img src=x onerror=1> & "quoted" name of a treatment that goes on and on', arm = (study, treatment, events) => ({ study, treatment, events, n: 40 });
  const named = runNetworkHeadless([arm('1', nasty, 5), arm('1', 'B', 8), arm('2', 'B', 9), arm('2', 'C', 4), arm('3', nasty, 9), arm('3', 'C', 7)], 'OR', { reference: 'B' });
  drawNetworkGraph(named); drawNetworkForest(named, effectProfiles.OR); drawNetworkFunnel(named);
  expect('a name with signs of HTML is text, and whole in the three plots', !$$('#networkGraph img, #networkForestPlot img, #networkFunnelPlot img').length && $$('#networkFunnelPlot [aria-label]').some(e => e.getAttribute('aria-label').includes(`${nasty} vs B`)) && $$('#networkFunnelPlot .legend-text').some(t => t.textContent === `${nasty} vs B`) && ['networkGraph', 'networkForestPlot'].every(id => texts(id).includes(nasty) && $$(`#${id} [aria-label]`).some(e => e.getAttribute('aria-label').startsWith(nasty))));
  // A study of B and C that is left out: there is no line, though a study compares them
  const n = (study, treatment, events, n) => ({ study, treatment, events, n }), odd = [n('1', 'A', 3, 10.4), n('1', 'B', 1, 1.4), n('2', 'A', 2, 8), n('2', 'C', 0, 1), n('3', 'B', 0, 10), n('3', 'C', 0, 12)];
  const uneven = runNetworkHeadless(odd, 'OR');
  drawNetworkGraph(uneven);
  const says = $$('#networkGraph circle[aria-label]').map(e => e.getAttribute('aria-label')), total = networkTables(uneven)[0].rows.find(r => r[0] === 'Participants')[1];
  expect('graph: a number of participants that is not whole is written as in the summary', says.join() === 'A: 2 studies, 18.400 participants,B: 1 study, 1.400 participants,C: 1 study, 1 participant' && total === '20.800' && ['1', '18.400'].every(t => texts('networkGraph').includes(t)));
  expect('graph: the note speaks of the studies that are used', $$('#networkGraph .net-line').length === 2 && networkGraphNote(uneven).includes('No line: none of the studies used compares them directly.'));
  expect('runNetworkHeadless(): an unknown reference is an error, and it takes the messages of the page', /reference "D"/.test(runNetworkHeadless(odd, 'OR', { reference: 'D' }).error) && uneven.reference === 0 && !uneven.messages.length
    && runNetworkHeadless(odd, 'OR', { messages: ['m'], excluded: ['e'], notRanked: 'r' }).messages[0] === 'm');

  // The rankogram: a panel for each treatment in the order of the ranking, a bar for each rank as high as its probability, on an axis from 0 to 100%
  const R_RANKS = JSON.parse(readFileSync(new URL('../crosscheck_network_studies.json', import.meta.url), 'utf8'));
  const at = el => el.getAttribute('transform')?.match(/\(([-\d.]+),([-\d.]+)/).slice(1).map(Number) ?? [0, 0];
  const panelsDrawn = () => $$('#networkRankPlot .rank-panel').map(g => ({
    g, at: at(g), name: g.querySelector('.net-name').textContent, bars: [...g.querySelectorAll('.rank-bar')], hits: [...g.querySelectorAll('.rank-hit')],
    // The two axes of a panel: that of the ranks below, that of the probabilities only in the first panel of a row
    axes: [...g.querySelectorAll('.domain')].map(d => [...d.parentNode.querySelectorAll('.tick')].map(t => ({ text: t.textContent, at: at(t) }))),
  }));
  const percent = p => Math.round(100 * p) < 1 ? '<1%' : Math.round(100 * p) > 99 ? '>99%' : `${Math.round(100 * p)}%`;
  // wanted(name) → the probability of each rank. slack(p): how far from it a bar may be
  const rankPlaces = (what, args, { theme = 'default', page = 0, wanted, slack = () => 1e-9 } = {}) => {
    const T = PLOT_THEMES[theme], t = args.res.treatments.length, order = networkOrder(args).map(i => args.res.treatments[i]), own = order.slice(24 * page, 24 * page + 24), columns = Math.min(4, t);
    smoke(`drawNetworkRanks ${what}, theme=${theme}, page ${page + 1}`, 'networkRankPlot', () => drawNetworkRanks(args, { theme, page }));
    const panels = panelsDrawn(), wrong = [], rows = [...new Set(panels.map(p => p.at[1]))];
    if (panels.map(p => p.name).join() !== own.join()) wrong.push(`panels: ${panels.map(p => p.name)}`);
    // Rows of four (or of all treatments, if fewer), from the left, and the columns of each row one below the other
    if (!panels.every((p, i) => p.at[1] === rows[Math.floor(i / columns)] && p.at[0] === panels[i % columns].at[0] && (!(i % columns) || p.at[0] >= panels[i - 1].at[0] + 160 + 10))) wrong.push('the places of the panels');
    // The height of the bars of 100%, from the ticks of 0% and 100%: a bar begins at the foot of the panel, this far down
    const y = panels.find(p => p.axes.length === 2)?.axes[1] ?? [], zero = y[0]?.at[1], full = zero - y.at(-1)?.at[1];
    panels.forEach((p, i) => {
      if (p.axes.length !== (i % columns ? 1 : 2) || (p.axes[1] && (p.axes[1].map(k => k.text).join() !== '0%,25%,50%,75%,100%' || p.axes[1].some((k, j) => !near(k.at[1], zero - full * j / 4, 1e-6))))) wrong.push(`${p.name}: the axis of the probabilities`);
      const grid = [...p.g.querySelectorAll('.rank-grid')].map(l => num(l, 'y1')).join();
      if (grid !== [0.25, 0.5, 0.75, 1].map(v => full * (1 - v)).join()) wrong.push(`${p.name}: the lines at 25, 50, 75 and 100% are at ${grid}`);
      const want = wanted(p.name), band = 160 / t;
      if (p.bars.length !== t || p.hits.length !== t) { wrong.push(`${p.name}: ${p.bars.length} bars, ${p.hits.length} points`); return; }
      p.bars.forEach((bar, r) => {
        const h = num(bar, 'height'), q = h / full, x = num(bar, 'x') + num(bar, 'width') / 2, hit = p.hits[r];
        if (!near(num(bar, 'y') + h, full, 1e-6) || !near(q, want[r], slack(want[r])) || (want[r] === 0 && h !== 0)) wrong.push(`${p.name}, rank ${r + 1}: a bar of ${q}, not ${want[r]}`);
        if (!near(x, (r + 0.5) * band, 1e-6) || num(bar, 'width') > band || bar.getAttribute('fill') !== T.accent) wrong.push(`${p.name}, rank ${r + 1}: the place or look of the bar`);
        const label = hit.getAttribute('aria-label');
        // A simulated probability is a number of draws out of 100,000: without the noise of the height, which could round it the other way
        if (label !== `${p.name}, rank ${r + 1} of ${t}: ${percent(Math.round(q * 1e5) / 1e5)}` || !near(num(hit, 'x'), r * band, 1e-6) || !near(num(hit, 'width'), band, 1e-6) || num(hit, 'y') !== 0 || !near(num(hit, 'height'), full, 1e-6)) wrong.push(`${p.name}, rank ${r + 1}: its point, "${label}"`);
      });
      // Ticks of the ranks: the first and the last, at the middle of their bars, and apart from each other; every rank if all have room
      const ticks = p.axes[0].map(k => ({ r: +k.text, x: k.at[0] })), room = (a, b) => (b - a) * band >= (textWidth(String(a), 10) + textWidth(String(b), 10)) / 2 + 3;
      const all = Array.from({ length: t }, (_, j) => j + 1), fits = all.every((r, j) => !j || room(all[j - 1], r));
      if (ticks[0]?.r !== 1 || ticks.at(-1)?.r !== t || !ticks.every((k, j) => near(k.x, (k.r - 0.5) * band, 1) && (!j || room(ticks[j - 1].r, k.r))) || (fits && ticks.length !== t) || (!fits && ticks.length < 3)) wrong.push(`${p.name}: ticks ${ticks.map(k => k.r)}`);
    });
    const title = texts('networkRankPlot')[0], pages = Math.ceil(t / 24);
    if (title !== `Rankogram: probability of each rank${pages > 1 ? ` (page ${page + 1} of ${pages})` : ''}`) wrong.push(`title: ${title}`);
    if (['Rank', 'Probability'].some(word => texts('networkRankPlot').filter(x => x === word).length !== 1)) wrong.push('the titles of the axes');
    if ($$('#networkRankPlot [tabindex="0"]').length !== 1 || $$('#networkRankPlot [tabindex]').length !== own.length * t) wrong.push('the Tab stop');
    if (theme === 'bw' && !$$('#networkRankPlot *').flatMap(e => [e.getAttribute('fill'), e.getAttribute('stroke')]).filter(c => c?.startsWith('#')).every(c => /^#(..)\1\1$/.test(c))) wrong.push('colours');
    expect(`rankogram, ${what}, ${theme}, page ${page + 1}: every panel, bar, tick and tooltip${wrong.length ? ` (${wrong.slice(0, 3).join('; ')})` : ''}`, !wrong.length);
    return { width: num($$('#networkRankPlot')[0], 'width'), full, panels };
  };
  const own = args => name => args.ranks.ranks[args.res.treatments.indexOf(name)];
  // Networks of 2, 3, 5 and 10 treatments against the probabilities of R, which takes small values as better: exact, or simulated
  for (const [network, measure] of [['two treatments', 'OR'], ['loop, one study each', 'MD'], ['Franchini 2012', 'MD'], ['Senn 2013', 'MD']]) {
    const entry = R_RANKS.networks.find(n => n.network === network && n.from === 'analyses'), R = entry.ranks;
    for (const smallIsGood of [true, false]) {
      const { args } = load(network, measure, { smallIsGood, reference: undefined }), draws = R.exact ? 0 : 1 / R.draws;
      const wanted = name => { const p = R.normal[entry.treatments.indexOf(name)]; return smallIsGood ? p : [...p].reverse(); };
      for (const theme of smallIsGood ? Object.keys(PLOT_THEMES) : ['default']) rankPlaces(`${network}, ${smallIsGood ? 'small' : 'large'} is better`, args, { theme, wanted, slack: p => 5 * Math.sqrt(p * (1 - p) * (1 / 1e5 + draws)) + 1e-9 });
    }
  }
  // 8 and 22 treatments, and 30 in two pages: the bars are those of the ranks of the run
  const wide = load('Linde 2016', 'OR', { smallIsGood: false }).args;
  const star = runNetworkHeadless(Array.from({ length: 29 }, (_, i) => [{ study: `S${i}`, treatment: 'T00', events: 5 + i % 4, n: 40 + 7 * i }, { study: `S${i}`, treatment: `T${String(i + 1).padStart(2, '0')}`, events: 4 + i % 7, n: 40 + 9 * i }]).flat(), 'OR', { smallIsGood: true });
  for (const theme of Object.keys(PLOT_THEMES)) {
    rankPlaces('Dogliotti', args, { theme, wanted: own(args) });
    rankPlaces('Linde', wide, { theme, wanted: own(wide) });
    const one = rankPlaces('30 treatments', star, { theme, wanted: own(star) }), two = rankPlaces('30 treatments', star, { theme, page: 1, wanted: own(star) });
    expect(`rankogram, ${theme}: pages of 24 and 6, as wide as each other and with the same axis`, one.panels.length === 24 && two.panels.length === 6 && one.width === two.width && one.full === two.full && drawNetworkRanks(star, { theme }).totalPages === 2);
  }
  expect('rankogram: all pages together on one, if the size asks for it', drawNetworkRanks(star, { pageSize: Infinity }).totalPages === 1 && panelsDrawn().length === 30);
  expect('rankogram: its note says which side is better', networkRanksNote(star).includes('small values are better') && networkRanksNote(wide).includes('large values are better'));
  const unranked = load('Dogliotti 2014', 'OR').args;
  for (const [what, none] of [['without a direction', unranked], ['with ranks that could not be calculated', { ...args, ranks: { error: 'x', ranks: [] } }]]) {
    drawNetworkRanks(args);
    const { totalPages } = drawNetworkRanks(none);
    expect(`no rankogram ${what}: nothing is left of the one before`, totalPages === 1 && !$$('#networkRankPlot *').length);
  }
  const nameful = runNetworkHeadless([arm('1', nasty, 5), arm('1', 'B', 8), arm('2', 'B', 9), arm('2', 'C', 4), arm('3', nasty, 9), arm('3', 'C', 7)], 'OR', { smallIsGood: true });
  drawNetworkRanks(nameful);
  expect('rankogram: a name with signs of HTML is text, and whole', !$$('#networkRankPlot img').length && panelsDrawn().some(p => p.name === nasty && p.hits.every(h => h.getAttribute('aria-label').startsWith(`${nasty}, rank `))));

  const word = 'Pneumonoultramicroscopicsilicovolcanoconiosis', wrapped = wrapText(`a ${word} b`, 60, 11);
  expect('wrapText(): the lines are the text, and none is too wide', wrapped.join('') === `a ${word} b` && wrapped.length > 3 && wrapped.every(l => textWidth(l.trimEnd(), 11) <= 60) && wrapText('', 60, 11).join() === '');
}

// ── What the drawings say ─────────────────────────────────────────────────────
// Where texts and points are on the page needs a browser: js/tests/plot-sheet.js
function drawingChecks(expect) {
  const $$ = selector => [...document.querySelectorAll(selector)], texts = selector => $$(`${selector} text`).map(t => t.textContent.replaceAll('−', '-'));
  const analysis = (type, raw, opts = {}, extra = () => ({})) => {
    const studies = computeStudies(raw, type).map((s, i) => ({ ...s, ...extra(i) }));
    return { studies, ...runAnalysisHeadless(studies, type, { ...BASE_OPTS, ...opts }) };
  };
  const ticks = selector => $$(`${selector} .tick text`).map(t => parseFloat(t.textContent.replace('−', '-')));
  const generic = (yi, vi) => yi.map((y, i) => ({ label: `S${i + 1}`, yi: y, vi: vi?.[i] ?? 0.1 }));

  console.log('--- Forest plot: pages, groups, diamond ---');
  const many = analysis('GENERIC', generic(Array.from({ length: 40 }, (_, i) => i / 40)), {}, i => ({ group: ['', 'Children', 'Adults'][i % 3] }));
  for (const page of [0, 1]) {
    drawForest(many.studies, many.m, { profile: many.profile, ciMethod: 'KH', pooledDisplay: 'RE', page });
    const t = texts('#forestPlot');
    expect(`page ${page + 1} of 2: headings of the columns, numbers, axis`, t.includes('Study') && t.includes('Effect [95% CI]') && t.filter(s => /^-?[\d.]+ \[/.test(s)).length >= 5 && ticks('#forestPlot').length > 2);
    expect(`page ${page + 1} of 2: no heading without a name`, !$$('#forestPlot text').some(e => !e.textContent.trim()));
  }
  expect('studies without a group come under "No group"', texts('#forestPlot').includes('No group'));
  expect('Knapp-Hartung: the outline of the diamond is not dashed', $$('#forestPlot polygon').length === 1 && !$$('#forestPlot polygon')[0].getAttribute('stroke-dasharray'));

  console.log('--- Names of studies ---');
  const long = '王小明、李雷與韓梅梅 等人的多中心隨機對照試驗研究以及長期隨訪結果的系統評價 '.repeat(3).trim(), middle = 'Fernandez & Vandenberghe et al. 2019';
  const named = analysis('GENERIC', generic([0.1, 0.4, 0.3]).map((s, i) => ({ ...s, label: [long, middle, 'Smith 2001'][i] })));
  drawForest(named.studies, named.m, { profile: named.profile, ciMethod: 'normal', pooledDisplay: 'RE' });
  expect('a name of 36 characters is whole', texts('#forestPlot').includes(middle));
  const cut = $$('#forestPlot .cut-name')[0];
  const tooltip = document.body.appendChild(document.createElement('div'));
  setTooltipElement(tooltip);
  drawForest(named.studies, named.m, { profile: named.profile, ciMethod: 'normal', pooledDisplay: 'RE' });
  document.querySelector('#forestPlot .cut-name')?.dispatchEvent(new window.MouseEvent('mousemove'));
  setTooltipElement(null);
  expect('a name that is cut off is in the tooltip', !!cut && cut.textContent.endsWith('…') && tooltip.textContent === long);

  console.log('--- Estimated means and SDs ---');
  // converted: as collectStudies() in ui-table.js gives it
  const from = (source, sdFrom = source) => ({ converted: [{ key: '1', meanFrom: source, sdFrom }] });
  const mdRows = n => Array.from({ length: n }, (_, i) => ({ label: `S${i + 1}`, n1: 40, m1: 11 + i / n, sd1: 3, n2: 40, m2: 10, sd2: 3 }));
  const names = () => texts('#forestPlot').filter(t => t.endsWith(' †')), notes = () => texts('#forestPlot').filter(t => t.startsWith('†'));
  const height = () => +document.querySelector('#forestPlot').getAttribute('height');
  const MARK_NOTE = '† Mean or SD estimated from the median, quartiles or range';
  const paged = analysis('MD', mdRows(40), {}, i => i === 34 ? from('quantiles') : i === 2 ? from('se') : i === 3 ? from('ci') : {});
  const forest = (r, more = {}) => drawForest(r.studies, r.m, { profile: r.profile, ciMethod: 'normal', pooledDisplay: 'RE', ...more });
  forest(paged);
  expect('page 1: no estimated study, so no dagger and no line, also with studies calculated from an SE and a CI', !names().length && !notes().length);
  forest(paged, { page: 1 });
  expect('page 2: the dagger after the estimated study, and the line', String(names()) === 'S35 †' && String(notes()) === MARK_NOTE);
  const pointNames = () => $$('#forestPlot rect[aria-label]').map(e => e.getAttribute('aria-label')).filter(t => t.endsWith('mean or SD estimated'));
  expect('the name of its point says so, and no other', pointNames().length === 1 && pointNames()[0].startsWith('S35,'));
  forest(paged, { pageSize: Infinity });
  expect('one page: the line once', names().length === 1 && notes().length === 1);
  const first = analysis('MD', mdRows(40), {}, i => i === 0 ? from('quantiles') : {});
  forest(first);
  expect('a page that is not the last: the line below the axis and its title, within the drawing', (() => {
    const note = document.querySelector('#forestPlot .estimate-note'), title = document.querySelector('#forestPlot .axis-title');
    return String(notes()) === MARK_NOTE && +note.getAttribute('y') >= +title.getAttribute('y') + 12 && +note.getAttribute('y') < height() && texts('#forestPlot').some(t => t.includes('page 1 of 2')); })());
  forest(first, { page: 1 });
  expect('  and not on the next page, which has no such study', !notes().length);
  const plain = analysis('MD', mdRows(5)), one = analysis('MD', mdRows(5), {}, i => i === 1 ? from('quantiles') : {});
  forest(plain);
  const without = height();
  forest(one);
  expect('the drawing is higher by the line', height() === without + 16);
  for (const theme of ['default', 'cochrane', 'jama', 'bw']) {
    forest(one, { theme });
    expect(`theme ${theme}: the dagger and the line`, String(names()) === 'S2 †' && String(notes()) === MARK_NOTE);
  }
  drawCaterpillarPlot(one.studies, one.m, one.profile, {});
  expect('not in the caterpillar plot', !texts('#caterpillarPlot').some(t => t.includes('†')));
  const filled = analysis('MD', mdRows(5), {}, i => ({ ...from('quantiles'), filled: i > 0 }));
  forest(filled);
  expect('not on imputed studies', String(names()) === 'S1 †');
  const longName = '王小明、李雷與韓梅梅 等人的多中心隨機對照試驗研究以及長期隨訪結果的系統評價 '.repeat(3).trim();
  const cutOff = analysis('MD', mdRows(3).map((s, i) => i ? s : { ...s, label: longName }), {}, i => i ? {} : from('quantiles'));
  forest(cutOff);
  expect('a name that is cut off keeps the dagger', String(names()).endsWith('… †') && longName.startsWith(String(names()).slice(0, -3)));
  const cutText = $$('#forestPlot text').find(t => t.textContent.endsWith('… †'));
  expect('  and stays within the drawing', !!cutText && +cutText.getAttribute('x') - textWidth(cutText.textContent, parseFloat(cutText.style.fontSize)) >= 0);
  forest(analysis('MD', mdRows(3).map((s, i) => i ? s : { ...s, label: middle }), {}, i => i ? {} : from('quantiles')));
  expect('the column leaves room for the dagger: a name of 36 characters is whole', String(names()) === `${middle} †`);
  const vrRows = Array.from({ length: 3 }, (_, i) => ({ label: `S${i + 1}`, n1: 30, sd1: 3 + i, n2: 30, sd2: 3 }));
  forest(analysis('VR', vrRows, {}, i => i ? {} : from('quantiles')));
  expect('VR, which has no means: the SD', String(notes()) === '† SD estimated from the median, quartiles or range' && $$('#forestPlot rect[aria-label$="SD estimated"]').length === 1 && !pointNames().length);
  // The median taken as the mean, which only the width of the IQR leads to
  const MEDIAN_NOTE = `${MARK_NOTE}, or the median taken as the mean, assuming symmetry`;
  forest(analysis('MD', mdRows(5), {}, i => i === 1 ? from('median', 'quantiles') : {}));
  expect('the median taken as the mean: the dagger, the line that says so, and the name of the point', String(names()) === 'S2 †' && String(notes()) === MEDIAN_NOTE && pointNames().length === 1);
  forest(analysis('MD', mdRows(5), {}, i => i === 1 ? from('median', 'reported') : {}));
  expect('  also beside a typed SD', String(names()) === 'S2 †' && String(notes()) === MEDIAN_NOTE);
  const mixed = analysis('MD', mdRows(40), {}, i => i === 0 ? from('quantiles') : i === 34 ? from('median', 'quantiles') : {});
  forest(mixed);
  expect('  not said on a page without such a study', String(notes()) === MARK_NOTE);
  forest(mixed, { page: 1 });
  expect('    but on the page that has it', String(notes()) === MEDIAN_NOTE);

  console.log('--- Axes ---');
  const far = analysis('MD', [0, 1, 2, 3].map(i => ({ label: `S${i + 1}`, n1: 50, m1: 112 + i, sd1: 6, n2: 50, m2: 10, sd2: 6 })));
  const farPlots = [['#caterpillarPlot', () => drawCaterpillarPlot(far.studies, far.m, far.profile, {})], ['#orchardPlot', () => drawOrchardPlot(far.studies, far.m, far.profile, {})],
    ['#blupPlot', () => drawBlupPlot(far.blupResult, far.profile, {})], ['#funnelPlot', () => drawFunnel(far.studies, far.m, far.profile, {})]];
  for (const [id, draw] of farPlots) {
    draw();
    expect(`effects of 102 to 105, ${id.slice(1)}: the axis is around the effects`, ticks(id).filter(v => v > 90 && v < 120).length >= 3 && !ticks(id).some(v => v > 2 && v < 90 || v < 0));
  }
  const blupTitle = (type, raw) => { const r = analysis(type, raw); drawBlupPlot(r.blupResult, r.profile, {}); return texts('#blupPlot').find(t => t.startsWith(r.profile.label)); };
  expect('BLUPs of correlations: the axis is not called a log scale', !/log/.test(blupTitle('ZCOR', [[0.8, 30], [0.2, 50], [0.6, 40]].map(([r, n], i) => ({ label: `S${i}`, r, n }))) ?? 'log'));
  expect('BLUPs of odds ratios: it is', /\(log scale\)/.test(blupTitle('OR', BCG_BINARY) ?? ''));
  const rare = analysis('OR', [[1, 999, 3, 997], [2, 998, 5, 995], [4, 1996, 9, 1991]].map(([a, b, c, d], i) => ({ label: `S${i + 1}`, a, b, c, d })));
  drawLabbe(rare.studies, rare.m, rare.profile, { type: 'OR' });
  expect("L'Abbé plot of events below 1%: the axes end below 2%", Math.max(...ticks('#labbePlot')) <= 2);
  drawFunnel(far.studies, far.m, far.profile, {});
  expect('the size of the numbers at an axis is in the drawing, so that a file has it too', $$('#funnelPlot .tick text').every(t => t.closest('[style*="font-size"], [font-size]')));

  // A limit that the measure cannot have: the interval ends at the edge of the axis with an arrow, and the axis title says so.
  // For PR, PLN, PAS, PFT, ZR2, ABT and AHW the numbers say 0 or 1 there (`end`: the lower or the upper limit): the interval ends at the edge of the axis without an arrow
  const CUT = 'arrow = limit beyond the possible values', rates = (type, list) => analysis(type, list.map(([x, n], i) => ({ label: `S${i + 1}`, x, r2: x, n }))), alphas = (type, list) => analysis(type, list.map(([alpha, k, n], i) => ({ label: `S${i + 1}`, alpha, k, n })));
  const beyond = [['PAS', rates('PAS', [[0, 20], [0, 15], [2, 40], [5, 60]]), 0, 1, 0], ['PFT', rates('PFT', [[20, 20], [15, 15], [38, 40], [55, 60]]), 0, 1, 1], ['PR', rates('PR', [[1, 20], [1, 15], [2, 40], [5, 60]]), 0, 1, 0], ['PLN', rates('PLN', [[19, 20], [14, 15], [38, 40], [55, 60]]), 0, 1, 1],
    ['ABT', alphas('ABT', [[0.05, 3, 12], [0.3, 5, 30], [0.12, 4, 15], [0.5, 6, 20]]), 0, 1, 0], ['AHW', alphas('AHW', [[0.9, 2, 3], [0.99, 3, 4], [0.8, 2, 3], [0.97, 4, 5]]), 0, 1, 1], ['ZR2', rates('ZR2', [[0.001, 20], [0.02, 30], [0.15, 40], [0.05, 25]]), 0, 1, 0],
    ['RD', analysis('RD', [[9, 1, 1, 9], [8, 0, 1, 7], [6, 1, 0, 8]].map(([a, b, c, d], i) => ({ label: `S${i + 1}`, a, b, c, d }))), -1, 1]];
  for (const [type, r, least, most, end] of beyond)
    for (const [id, draw] of [['forestPlot', () => drawForest(r.studies, r.m, { profile: r.profile, ciMethod: 'normal', pooledDisplay: 'RE' })], ['caterpillarPlot', () => drawCaterpillarPlot(r.studies, r.m, r.profile, {})]]) {
      draw();
      const at = ticks(`#${id}`);
      expect(`${type}, ${id}: the axis has only values from ${least} to ${most}, rising`, at.length > 2 && at.every((v, i) => v >= least && v <= most && (!i || v > at[i - 1])));
      const arrows = $$(`#${id} .open-end`).length, titled = texts(`#${id}`).some(t => t.endsWith(CUT));
      if (end === undefined) { expect(`${type}, ${id}: a limit beyond them is an arrow, and the title of the axis says so`, arrows > 0 && titled); continue; }
      expect(`${type}, ${id}: no arrow, and nothing about arrows in the title of the axis`, !arrows && !titled);
      const xs = $$(`#${id} line`).filter(l => l.getAttribute('y1') === l.getAttribute('y2') && l.getAttribute('stroke-width') === (id === 'forestPlot' ? '1.5' : '1.4')).map(l => +l.getAttribute(end ? 'x2' : 'x1'));
      const edge = end ? Math.max(...xs) : Math.min(...xs), tick = $$(`#${id} .tick`).find(t => +t.textContent === end);
      expect(`${type}, ${id}: the intervals end at ${end}, the edge of the axis`, xs.length >= 4 && xs.filter(x => Math.abs(x - edge) < 0.01).length >= 2 && (!tick || Math.abs(+tick.getAttribute('transform').match(/[\d.]+/)[0] - edge) < 0.6));
    }
  drawForest(rare.studies, rare.m, { profile: rare.profile, ciMethod: 'normal', pooledDisplay: 'RE' });
  expect('odds ratios: no arrow and no such title', !$$('#forestPlot .open-end').length && !texts('#forestPlot').some(t => t.includes(CUT)));

  console.log('--- Points ---');
  expect('funnel plot: each point says which study it is', $$('#funnelPlot [aria-label]').filter(c => /^S\d/.test(c.getAttribute('aria-label'))).length === 4);
  const even = analysis('GENERIC', generic([0.1, 0.2, 0.3, 0.4, 0.5, 0.6], [0.1, 0.1, 0.1, 0.1, 0.01, 0.4]), {}, i => ({ group: 'AAABBB'[i] }));
  drawOrchardPlot(even.studies, even.m, even.profile, { subgroup: even.subgroup });
  const radii = $$('#orchardPlot circle').filter(c => /^S[1-4]\b/.test(c.getAttribute('aria-label') ?? c.__data__?.label ?? '')).map(c => +c.getAttribute('r'));
  expect('orchard plot: the same precision has the same size in every group', radii.length === 4 && Math.max(...radii) - Math.min(...radii) < 1e-9);
  const reg = metaRegression(rare.studies.map((s, i) => ({ ...s, mods: { year: 1990 + i } })), [{ key: 'year', type: 'continuous' }], 'REML', 'normal', { alpha: 0.05 });
  for (const theme of ['cochrane', 'jama', 'bw']) {
    const box = document.createElement('div');
    drawBubble(reg.studiesUsed, reg, { name: 'year', transform: 'linear' }, box, { theme, profile: rare.profile });
    const bubbles = [...box.querySelectorAll('circle')];
    expect(`bubble plot, ${theme}: a large bubble lets a small one through`, bubbles.length === 3 && bubbles.every(c => c.getAttribute('fill-opacity') && +c.getAttribute('fill-opacity') < 0.8));
    if (theme === 'bw') expect('bubble plot of odds ratios: the axis says that the scale is a log scale', [...box.querySelectorAll('text')].some(t => /yi.*log/.test(t.textContent)));
  }

  console.log('--- Groups and colours ---');
  const eight = analysis('GENERIC', generic(Array.from({ length: 24 }, (_, i) => i / 10)));
  for (const theme of Object.keys(PLOT_THEMES)) {
    drawBaujatPlot({ ...eight.baujatResult, points: eight.baujatResult.points.map((p, i) => ({ ...p, group: `Region ${i % 8 + 1}` })) }, eight.profile, { theme });
    const looks = new Set($$('#baujatPlot g > [fill-opacity]').map(e => [e.getAttribute('fill'), e.getAttribute('stroke'), e.getAttribute('d')?.replace(/[\d.]+/g, '')].join()));
    expect(`${theme}: eight groups look different`, looks.size === 8);
  }
  // Black and white: 8 markers, filled and then hollow, so that 16 groups look different and the 17th like the 1st. The groups are of the same
  // size, or the bubbles of the L'Abbé plot would differ by it. A circle is a <circle> or a path with arcs
  const seventeen = analysis('OR', Array.from({ length: 17 }, (_, i) => ({ label: `T${i + 1}`, a: 5 + i, b: 35 - i, c: 10, d: 30 })), {}, i => ({ group: `G${i + 1}` }));
  const look = e => `${e.tagName === 'circle' || e.getAttribute('d').includes('A') ? 'circle' : e.getAttribute('d')} ${e.getAttribute('fill')}`;
  const sixteen = looks => looks.length === 17 && new Set(looks.slice(0, 16)).size === 16 && looks[16] === looks[0];
  const byGroup = marks => marks.sort((a, b) => a.__data__.group.slice(1) - b.__data__.group.slice(1));
  for (const [name, id, draw, marks] of [
    ['caterpillar', 'caterpillarPlot', () => drawCaterpillarPlot(seventeen.studies, seventeen.m, seventeen.profile, { theme: 'bw' }),
      () => seventeen.studies.flatMap(s => $$('#caterpillarPlot g > [aria-label]').filter(e => e.getAttribute('aria-label').startsWith(`${s.label},`)))],
    ['Baujat', 'baujatPlot', () => drawBaujatPlot(seventeen.baujatResult, seventeen.profile, { theme: 'bw' }), () => byGroup($$('#baujatPlot g > [fill-opacity]'))],
    ["L'Abbé", 'labbePlot', () => drawLabbe(seventeen.studies, seventeen.m, seventeen.profile, { type: 'OR', theme: 'bw' }), () => byGroup($$('#labbePlot g > [fill-opacity]'))]]) {
    draw();
    expect(`${name}, bw, 17 groups: 16 looks in the plot, and the 17th is that of the 1st`, sixteen(marks().map(look)));
    expect(`${name}, bw, 17 groups: 16 looks in the legend, and the 17th is that of the 1st`, sixteen($$(`#${id} path.legend-key`).map(look)));
  }
  const crowd = analysis('OR', Array.from({ length: 65 }, (_, i) => ({ label: `T${i + 1}`, a: 5 + (i * 7) % 20, b: 30, c: 8 + (i * 5) % 15, d: 25 + i % 9 })), {}, i => ({ group: i ? `Hospital number ${i}` : '' }));
  for (const [id, draw] of [['baujatPlot', () => drawBaujatPlot(crowd.baujatResult, crowd.profile, {})], ['labbePlot', () => drawLabbe(crowd.studies, crowd.m, crowd.profile, { type: 'OR' })]]) {
    draw();
    const keys = texts(`#${id}`).filter(t => /^Hospital number \d+$/.test(t)).length, more = +texts(`#${id}`).map(t => t.match(/^and (\d+) more groups$/)?.[1]).find(Boolean);
    const heights = $$(`#${id} .domain`).map(d => Math.max(...[...d.getAttribute('d').matchAll(/[V,]([\d.]+)/g)].map(m => +m[1])));
    expect(`${id}: of 64 groups the legend names some and counts the rest`, keys >= 20 && keys + more === 64);
    expect(`${id}: the plot does not get smaller for them`, Math.max(...heights) > 280);
  }
  document.documentElement.style.setProperty('--bg-base', '#050506');
  drawFunnel(eight.studies, eight.m, eight.profile, { contours: true });
  document.documentElement.style.removeProperty('--bg-base');
  expect('funnel with contours: the colour of the page is not written into the drawing', !$$('#funnelPlot')[0].outerHTML.includes('#050506'));
  // 6000 subsets of 3 of 10 studies, drawn on a canvas: every pixel has the colour that the legend gives to n = 3
  const n = 6000, create = document.createElement, spread = Float32Array.from({ length: n }, (_, i) => (i * 7919 % n) / n);
  let pixels, columns;
  document.createElement = tag => Object.assign(create.call(document, tag), tag === 'canvas' ? { getContext: () => ({
    createImageData: (w, h) => { columns = w; return { data: new Uint8ClampedArray(w * h * 4) }; }, putImageData: image => { pixels = image.data; } }) } : {});
  drawGoshPlot({ mu: Float32Array.from(spread, (_, i) => i / n), I2: spread.map(v => 100 * v), Q: spread, n: new Uint8Array(n).fill(3), count: n, k: 10 }, many.profile, { theme: 'default' });
  document.createElement = create;
  const legend = d3.color(d3.scaleSequential(d3.interpolateViridis).domain([1, 10])(3)), wanted = [legend.r, legend.g, legend.b], drawn = [];
  for (let i = 0; i < pixels?.length; i += 4) if (pixels[i + 3]) drawn.push(wanted.every((v, c) => Math.abs(pixels[i + c] - v) <= 1));
  expect('GOSH, 6000 subsets: the points have the colours of the legend', drawn.length > 5000 && drawn.every(Boolean));
  // … and is where its subset belongs, by the first and the last tick of both axes
  const steps = $$('#goshPlot .tick').filter(t => t.querySelector('text')?.textContent).map(t => ({ value: parseFloat(t.textContent.replace('−', '-')), at: t.getAttribute('transform').match(/[-\d.]+/g).map(Number) }));
  const along = i => { const list = steps.filter(t => t.at[1 - i] === 0 && t.at[i] !== 0), a = list[0], b = list.at(-1); return v => a.at[i] + (v - a.value) * (b.at[i] - a.at[i]) / (b.value - a.value); };
  const [across, up] = [along(0), along(1)], near = [-1, 0, 1], painted = (u, v) => near.some(i => near.some(j => pixels[4 * ((Math.floor(v) + j) * columns + Math.floor(u) + i) + 3] > 0));
  expect('GOSH, 6000 subsets: each has its pixel where its numbers are', [...spread].every((v, i) => painted(across(100 * v), up(i / n))));
  // Contrast with white, of the texts and marks with a colour of their own
  const luminance = hex => hex.match(/\w\w/g).map(c => parseInt(c, 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const theme of ['cochrane', 'jama', 'bw'])
    for (const [key, least] of [['fg', 4.5], ['fgMuted', 4.5], ['accentFE', 4.5], ['accent', 3]]) {
      const colour = PLOT_THEMES[theme][key];
      if (/^#\w{6}$/.test(colour)) expect(`${theme}: ${key} ${colour} has a contrast of ${least} with white`, 1.05 / (luminance(colour) + 0.05) >= least);
    }

  console.log('--- What the help says ---');
  drawLabbe(crowd.studies, crowd.m, crowd.profile, { type: 'OR' });
  const sizes = $$('#labbePlot g > [fill-opacity]').map(e => e.__data__.N);
  expect("L'Abbé plot: the largest studies are drawn first, so that they do not hide small ones", sizes.length === 65 && new Set(sizes).size > 5 && sizes.every((n, i) => !i || n <= sizes[i - 1]));
  const dash = e => (e.getAttribute('stroke-dasharray') ?? 'none') === 'none' ? 'solid' : 'dashed';
  const curve = $$('#labbePlot path[clip-path]')[0], diagonal = $$('#labbePlot line').find(l => +l.getAttribute('x2') > 100 && +l.getAttribute('y2') === 0);
  expect("L'Abbé plot: line of no effect and pooled curve are as the help says", !!curve && !!diagonal && HELP['diag.labbe'].body.includes(`The ${dash(diagonal)} diagonal`) && HELP['diag.labbe'].body.includes(`The ${dash(curve)} curve`));
  const guide = JSON.stringify(GUIDE), said = JSON.stringify(HELP) + guide + ['index.html', 'README.md'].map(f => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8')).join('');
  drawInfluencePlot(eight.influence, {});
  expect('influence plot: points of one size, so not called a bubble chart', new Set($$('#influencePlot circle[aria-label]').map(c => c.getAttribute('r'))).size === 1 && !/bubble chart/i.test(said));
  expect('caterpillar plot: the colours are the groups', !guide.includes('colour-coded by whether their CI'));

  console.log('--- Risk of bias ---');
  const domains = ['Deviations from the intended interventions', 'D2', 'D3', 'D4', 'D5'], rated = ['Low', 'Some concerns', 'High', 'NI', ''];
  const rob = { 'S 1': Object.fromEntries(domains.map((d, i) => [d, rated[i]])) };
  for (const [name, id, draw] of [['traffic light', '#robTrafficLight', drawRoBTrafficLight], ['summary', '#robSummary', drawRoBSummary]]) {
    draw([{ label: 'S 1' }], domains, rob, {});
    const t = texts(id);
    expect(`${name}: each rating has its sign, not only a colour`, ['+', '-', '×', '?'].every(sign => t.includes(sign)));
    expect(`${name}: the legend says what they mean`, ['Low', 'Some concerns', 'High', 'No information', 'Not rated'].every(s => t.includes(s)));
    expect(`${name}: a domain of 42 characters is whole`, t.includes(domains[0]));
  }
  {
    // A long name on page 1 only, and a study without a rating on page 2 only: the width and the legend come from all studies
    const studies = Array.from({ length: 45 }, (_, i) => ({ label: i === 2 ? 'A study with a much longer name than the others, 2019' : `S ${i + 1}` }));
    const five = ['D1', 'D2', 'D3', 'D4', 'D5'];                 // so many that the names set the width, not the legend
    const ratings = Object.fromEntries(studies.filter((_, i) => i !== 40).map(st => [st.label, Object.fromEntries(five.map(d => [d, 'Low']))]));
    const page = p => {
      const result = drawRoBTrafficLight(studies, five, ratings, { page: p });
      return { totalPages: result?.totalPages, t: texts('#robTrafficLight'), width: $$('#robTrafficLight')[0].getAttribute('width') };
    };
    const [a, b] = [page(0), page(1)];
    expect('traffic light: 30 studies a page, the rest on the next', a.totalPages === 2 && b.totalPages === 2 && a.t.includes('S 30') && !a.t.includes('S 31') && b.t.includes('S 31') && b.t.includes('S 45') && !b.t.includes('S 30'));
    expect('traffic light: the title has k and the page', a.t.includes('Risk of bias — k = 45 (page 1 of 2)') && b.t.includes('Risk of bias — k = 45 (page 2 of 2)'));
    expect('traffic light: domain names and legend on each page, pages equally wide', [a, b].every(x => x.t.includes('D1') && x.t.includes('Not rated')) && a.width === b.width && b.t.includes('S 45'));
    drawRoBSummary(studies, ['D1'], {}, {});
    expect('summary: the title has k', texts('#robSummary').includes('Risk-of-bias summary — k = 45'));
  }
}

export function runPlotTests() {
  // Set up jsdom + D3 globals.  Safe to call multiple times (each call replaces
  // globalThis.document with a fresh jsdom instance, clearing prior SVG state).
  setup();

  // ── Compute fixtures ──────────────────────────────────────────────────────
  const normStudies = computeStudies(NORMAND_RAW, 'SMD');
  const normResult  = runAnalysisHeadless(normStudies, 'SMD', BASE_OPTS);
  const { m, profile,
          influence: normInfluence, baujatResult,
          cumResults, cumulativeStudies,
          bayesResult, qqResiduals, qqLabels,
          profileLik, pcurve, puniform } = normResult;

  const bcgStudies = computeStudies(BCG_GENERIC_RAW, 'GENERIC');
  const bcgM       = meta(bcgStudies, 'REML', 'normal', 0.05);
  const bcgProfile = { transform: x => x, label: 'log-OR' };
  const bcgReg     = metaRegression(bcgStudies,
    [{ key: 'year', type: 'continuous' }], 'REML', 'normal', { alpha: 0.05 });

  const profLik    = profileLik  ?? profileLikTau2(normStudies, { method: 'REML' });
  const bayesRes   = bayesResult ?? bayesMeta(normStudies,
    { mu0: 0, sigma_mu: 1, sigma_tau: 0.5, alpha: 0.05 });
  const blupRes    = blupMeta(normStudies, m);
  const pcurveRes  = pcurve   ?? pCurve(normStudies);
  const puniformRes = puniform ?? pUniform(normStudies);
  const cumRes     = cumResults     ?? cumulativeMeta(normStudies, 'REML', 'normal', 0.05);
  const cumSt      = cumulativeStudies ?? normStudies.slice();
  const inf        = normInfluence ?? influenceDiagnostics(normStudies);
  const baujatRes  = baujatResult  ?? baujat(normStudies);

  const goshRes = goshCompute(
    normStudies.map(d => d.yi),
    normStudies.map(d => d.vi),
    { method: 'REML', maxSubsets: 200, k: normStudies.length },
  );

  const labbeBinaryStudies = BCG_BINARY.map(({ label, a, b, c, d }) => {
    const yi = Math.log((a * d) / (b * c));
    const vi = 1/a + 1/b + 1/c + 1/d;
    return { label, a, b, c, d, yi, vi, se: Math.sqrt(vi), w: 1/vi };
  });

  const robStudies = normStudies.map(s => ({ label: s.label }));
  const robDomains = ['D1: Randomization', 'D2: Blinding', 'D3: Attrition'];
  const robData    = Object.fromEntries(normStudies.map((s, i) => [
    s.label,
    Object.fromEntries(robDomains.map((dom, j) =>
      [dom, ['Low', 'Some concerns', 'High'][(i + j) % 3]])),
  ]));

  // ── Create SVG elements ───────────────────────────────────────────────────
  const SVG_IDS = [
    'forestPlot', 'funnelPlot', 'influencePlot', 'cumulativePlot',
    'cumulativeFunnelPlot', 'pCurvePlot', 'pUniformPlot', 'orchardPlot',
    'caterpillarPlot', 'blupPlot', 'baujatPlot', 'labbePlot',
    'robTrafficLight', 'robSummary', 'goshPlot', 'profileLikTau2Plot',
    'bayesTauPlot', 'bayesMuPlot', 'qqPlot', 'radialPlot', 'networkGraph', 'networkForestPlot', 'networkRankPlot', 'networkFunnelPlot',
  ];
  SVG_IDS.forEach(id => makeSvg(id, 600, 450));
  const bubbleContainer1 = makeContainer('bubble-year');
  const bubbleContainer2 = makeContainer('bubble-partial');

  // ── Test runner ───────────────────────────────────────────────────────────
  let pass = 0;
  let fail = 0;

  /**
   * Base smoke test: assert no throw and SVG contains at least one drawable primitive.
   * Prints PASS/FAIL and returns the resolved SVG element (or null on failure) so
   * callers can attach extra assertions via chk().
   */
  function smoke(name, svgId, renderFn, containerEl) {
    try {
      renderFn();
    } catch (err) {
      console.log(`  ${name}: → FAIL (threw: ${err.message})`);
      fail++;
      return null;
    }
    const svg = svgId
      ? document.getElementById(svgId)
      : containerEl?.querySelector('svg');
    if (!svg) {
      console.log(`  ${name}: → FAIL (no SVG element found)`);
      fail++;
      return null;
    }
    const n = svg.querySelectorAll('path, line, rect, circle, polygon, polyline').length;
    if (n === 0) {
      console.log(`  ${name}: → FAIL (SVG has no drawable primitives)`);
      fail++;
      return null;
    }
    console.log(`  ${name}: PASS (${n} primitives)`);
    pass++;
    return svg;
  }

  /**
   * Additional assertion chained after smoke().
   * `gotFn` receives the SVG element and must return a number >= `min`.
   * Does NOT log on success — the parent smoke() PASS already covers it.
   * Only logs on failure so extra assertions appear as separate FAIL lines.
   */
  function chk(name, svgEl, gotFn, min, label) {
    if (!svgEl) return;  // upstream smoke already failed — skip silently
    const got = gotFn(svgEl);
    if (got < min) {
      console.log(`  ${name}: → FAIL (${label}: got ${got}, need ≥ ${min})`);
      fail++;
    }
    // Success: pass already counted by smoke(); no additional log needed.
  }

  // Widths of the squares of the studies. One per study, also if the theme has a background, which is a rect too
  function squareWidths(name, n) {
    const widths = [...document.querySelectorAll('#forestPlot rect')].map(r => +r.getAttribute('width')).filter(w => w < 20);
    if (widths.length !== n) { console.log(`  ${name}: → FAIL (${widths.length} squares for ${n} studies)`); fail++; }
    return widths;
  }

  const k = normStudies.length;  // 4 — used for data-layer floor assertions

  // ── Tests ─────────────────────────────────────────────────────────────────
  console.log('--- Forest ---');
  // AC1: assert rect count ≥ k (study squares) and polygon ≥ 1 (pooled diamond).
  // These catch data-layer regressions that axis elements would mask in a plain n > 0 check:
  //   • Removing the study-rect render loop: rects drop from k to 0 → chk fails.
  //   • Removing forestDrawDiamond(): polygons drop to 0 → chk fails.
  {
    const svg = smoke('drawForest RE-only', 'forestPlot', () =>
      drawForest(normStudies, m, { profile, ciMethod: 'normal', pooledDisplay: 'RE', theme: 'default' }));
    chk('drawForest RE-only rects', svg, el => el.querySelectorAll('rect').length,
      k, `rect ≥ ${k} study squares`);
    chk('drawForest RE-only diamond', svg, el => el.querySelectorAll('polygon').length,
      1, 'polygon ≥ 1 (pooled diamond)');
  }
  {
    const svg = smoke('drawForest FE-only', 'forestPlot', () =>
      drawForest(normStudies, m, { profile, ciMethod: 'normal', pooledDisplay: 'FE', theme: 'default' }));
    chk('drawForest FE-only rects', svg, el => el.querySelectorAll('rect').length,
      k, `rect ≥ ${k} study squares`);
    chk('drawForest FE-only diamond', svg, el => el.querySelectorAll('polygon').length,
      1, 'polygon ≥ 1 (pooled diamond)');
  }
  smoke('drawForest Both', 'forestPlot', () =>
    drawForest(normStudies, m, { profile, ciMethod: 'normal', pooledDisplay: 'Both', theme: 'cochrane' }));

  console.log('--- Funnel ---');
  smoke('drawFunnel standard', 'funnelPlot', () =>
    drawFunnel(normStudies, m, profile, { theme: 'default' }));
  smoke('drawFunnel contour', 'funnelPlot', () =>
    drawFunnel(normStudies, m, profile, { contours: true, theme: 'cochrane' }));

  console.log('--- Bubble ---');
  smoke('drawBubble year', null, () =>
    drawBubble(bcgStudies, bcgReg, { name: 'year', transform: 'linear' },
      '#bubble-year', { theme: 'default' }),
    bubbleContainer1);
  smoke('drawPartialResidualBubble year', null, () =>
    drawPartialResidualBubble(bcgStudies, bcgReg, { name: 'year', transform: 'linear' },
      '#bubble-partial', { theme: 'default' }),
    bubbleContainer2);

  console.log('--- Influence / Diagnostics ---');
  smoke('drawInfluencePlot', 'influencePlot', () =>
    drawInfluencePlot(inf, { theme: 'default' }));
  smoke('drawBaujatPlot', 'baujatPlot', () =>
    drawBaujatPlot(baujatRes, profile, { theme: 'default' }));
  smoke('drawBlupPlot', 'blupPlot', () =>
    drawBlupPlot(blupRes, profile, { theme: 'default' }));
  smoke('drawQQPlot', 'qqPlot', () =>
    drawQQPlot(qqResiduals, qqLabels, { containerId: '#qqPlot', theme: 'default' }));

  console.log('--- Cumulative ---');
  smoke('drawCumulativeForest', 'cumulativePlot', () =>
    drawCumulativeForest(cumRes, profile, { theme: 'default' }));
  smoke('drawCumulativeFunnel stepIdx=0', 'cumulativeFunnelPlot', () =>
    drawCumulativeFunnel(cumSt, cumRes, profile, 0, { theme: 'default' }));
  smoke('drawCumulativeFunnel stepIdx=last', 'cumulativeFunnelPlot', () =>
    drawCumulativeFunnel(cumSt, cumRes, profile, cumSt.length - 1, { theme: 'default' }));

  console.log('--- Orchard / Caterpillar ---');
  smoke('drawOrchardPlot', 'orchardPlot', () =>
    drawOrchardPlot(normStudies, m, profile, { theme: 'default' }));
  smoke('drawCaterpillarPlot', 'caterpillarPlot', () =>
    drawCaterpillarPlot(normStudies, m, profile, { theme: 'default' }));

  console.log('--- Radial ---');
  smoke('drawRadialPlot', 'radialPlot', () =>
    drawRadialPlot(normStudies, m, profile, { containerId: '#radialPlot', theme: 'default' }));

  console.log('--- p-curve / p-uniform ---');
  smoke('drawPCurve', 'pCurvePlot', () =>
    drawPCurve(pcurveRes, { theme: 'default' }));
  smoke('drawPUniform', 'pUniformPlot', () =>
    drawPUniform(puniformRes, m, profile, { theme: 'default' }));

  console.log('--- Binary ---');
  smoke("drawLabbe (OR)", 'labbePlot', () =>
    drawLabbe(labbeBinaryStudies, bcgM, bcgProfile, { type: 'OR', theme: 'default' }));

  console.log('--- RoB ---');
  smoke('drawRoBTrafficLight', 'robTrafficLight', () =>
    drawRoBTrafficLight(robStudies, robDomains, robData, { theme: 'default' }));
  smoke('drawRoBSummary', 'robSummary', () =>
    drawRoBSummary(robStudies, robDomains, robData, { theme: 'default' }));

  console.log('--- GOSH ---');
  smoke('drawGoshPlot', 'goshPlot', () =>
    drawGoshPlot(goshRes, profile, { forReport: true, theme: 'default' }));

  console.log('--- Likelihood / Bayes ---');
  smoke('drawProfileLikTau2', 'profileLikTau2Plot', () =>
    drawProfileLikTau2(profLik, { xScale: 'tau2', theme: 'default' }));
  smoke('drawBayesTauPosterior', 'bayesTauPlot', () =>
    drawBayesTauPosterior(bayesRes, { theme: 'default' }));
  smoke('drawBayesMuPosterior', 'bayesMuPlot', () =>
    drawBayesMuPosterior(bayesRes, { reMean: m.RE, theme: 'default' }));

  console.log('--- Theme coverage (forest) ---');
  for (const theme of ['default', 'cochrane', 'jama', 'bw']) {
    smoke(`drawForest theme=${theme}`, 'forestPlot', () =>
      drawForest(normStudies, m, { profile, ciMethod: 'normal', pooledDisplay: 'RE', theme }));
    squareWidths(`drawForest theme=${theme}`, k);
  }

  console.log('--- Groups: a study without a group ---');
  const groupOf = i => ['', 'A', 'B'][i % 3];                                    // the first study has none
  const looksPerGroup = (marks, look) => ['A', 'B', ''].map(name => new Set(marks.filter(el => (el.__data__.group || '') === name).map(look)).size);
  const grouped = baujatRes => ({ ...baujatRes, points: baujatRes.points.map((p, i) => ({ ...p, group: groupOf(i) })) });
  const labbeGrouped = labbeBinaryStudies.map((s, i) => ({ ...s, group: groupOf(i) }));
  for (const theme of ['default', 'bw'])
    for (const [name, id, draw, dots] of [
      ['drawBaujatPlot', 'baujatPlot', () => drawBaujatPlot(grouped(baujatRes), profile, { theme }), baujatRes.points.length],
      ['drawLabbe', 'labbePlot', () => drawLabbe(labbeGrouped, bcgM, bcgProfile, { type: 'OR', theme }), labbeGrouped.length]]) {
      smoke(`${name} theme=${theme}, a study without a group`, id, draw);
      const marks = [...document.querySelectorAll(`#${id} g > [fill-opacity]`)], look = el => [el.getAttribute('fill'), theme === 'bw' ? el.getAttribute('d')?.replace(/[-\d.]+/g, '') : ''].join();
      const labels = [...document.querySelectorAll(`#${id} .legend-text`)].map(t => t.textContent);
      const ok = marks.length === dots && new Set(marks.map(look)).size === 3 && looksPerGroup(marks, look).every(n => n === 1) && ['A', 'B', 'No group'].every(l => labels.includes(l));
      console.log(`  ${name} theme=${theme}: every study drawn, 3 kinds of marker, "No group" in the legend: ${ok ? 'PASS' : '→ FAIL'}`); ok ? pass++ : fail++;
    }

  console.log('--- GLMM ---');
  const glmmRun = (type, raw, ciMethod = 'PL') => runAnalysisHeadless(computeStudies(raw, type), type, { ...BASE_OPTS, method: 'GLMM', ciMethod });
  const text = id => [...document.querySelectorAll(`#${id} text`)].map(t => t.textContent).join('|');
  const expect = (name, ok) => { console.log(`  ${name}: ${ok ? 'PASS' : '→ FAIL'}`); ok ? pass++ : fail++; };

  console.log('--- Cumulative forest plot: the numbers at the right ---');
  {
    // Steps 33 and 34, on page 2, have much wider numbers than all others; step 2 has no estimate, step 3 limits without end
    const steps = Array.from({ length: 35 }, (_, i) => ({ k: i + 1, addedLabel: `S${i + 1}`, RE: 0.5, ciLow: 0.25, ciHigh: 0.75, tau2: 0, I2: 0 }));
    Object.assign(steps[1], { RE: NaN, ciLow: NaN, ciHigh: NaN });
    Object.assign(steps[2], { RE: 1.5, ciLow: -Infinity, ciHigh: Infinity });
    Object.assign(steps[32], { RE: 123456.789, ciLow: -234567.891, ciHigh: 345678.912 });
    Object.assign(steps[33], steps[32], { k: 34, addedLabel: 'S34' });
    const prof = { label: 'MD', transform: x => x };
    for (const theme of Object.keys(PLOT_THEMES)) {
      const widths = [], rows = [], headings = [];
      let outside = 0;
      for (const page of [0, 1]) {
        drawCumulativeForest(steps, prof, { theme, page, ciLabel: '99% CI' });
        const svg = document.getElementById('cumulativePlot'), W = +svg.getAttribute('width'), texts = [...svg.querySelectorAll('text')];
        widths.push(W);
        for (const t of texts.filter(t => t.textContent.endsWith(']') || t.textContent === '—')) {
          const x = +t.getAttribute('x'), own = textWidth(t.textContent, parseFloat(t.style.fontSize), { family: PLOT_THEMES[theme].fontFamily });
          if (x + own > W) outside++;
          (t.textContent.startsWith('Effect') ? headings : rows).push(t.textContent);
        }
      }
      expect(`theme=${theme}: estimate [lower, upper] in each row, ∞ and — where there is no limit or estimate`, rows.length === 35 && rows[0] === '0.500 [0.250, 0.750]'
        && rows[1] === '—' && rows[2] === '1.500 [-∞, ∞]' && rows[32] === '123456.789 [-234567.891, 345678.912]');
      expect(`theme=${theme}: "Effect [99% CI]" on both pages`, headings.join() === 'Effect [99% CI],Effect [99% CI]');
      expect(`theme=${theme}: every number inside the plot, and both pages equally wide (${widths.join(', ')})`, outside === 0 && widths[0] === widths[1]);
    }
    drawCumulativeForest(steps, prof, {});
    expect('95% CI if no level is given', text('cumulativePlot').includes('|Effect [95% CI]|'));
  }
  const bcg = glmmRun('OR', BCG_BINARY, 'normal');
  const [large, small] = ['TPT Madras 1980', 'Comstock 1974'].map(name => bcg.studies.findIndex(s => s.label === name));
  for (const theme of ['default', 'cochrane', 'jama', 'bw']) {
    smoke(`drawForest GLMM theme=${theme}`, 'forestPlot', () =>
      drawForest(bcg.studies, bcg.m, { profile: bcg.profile, pooledDisplay: 'Both', theme }));
    const widths = squareWidths(`drawForest GLMM theme=${theme}`, bcg.studies.length), t = text('forestPlot');
    expect(`GLMM theme=${theme}: no column of weights, a note, squares by 1/vᵢ`, !/weight\|/i.test(t) && !t.includes('%|') && t.includes('Larger markers = more precise studies (1/variance, with a minimum size).')
      && Math.abs((widths[small] / widths[large]) ** 2 - bcg.studies[large].vi / bcg.studies[small].vi) < 1e-6);
  }
  // As the note says: a more precise study never has a smaller square, and there is a smallest one
  const uneven = glmmRun('PLO', [4, 6, 10, 20, 200, 2000, 20000].map(n => ({ label: `n${n}`, x: n / 4 | 0, n })));
  drawForest(uneven.studies, uneven.m, { profile: uneven.profile });
  const sizes = squareWidths('GLMM, uneven studies', 7);
  expect('GLMM, uneven studies: larger = more precise, with a minimum of 3', sizes.every((w, i) => w >= 3 && (!i || w >= sizes[i - 1])) && sizes[2] === 3 && sizes[5] > 3 && sizes[6] > sizes[5]);

  // No convergence; and a CI without limits, with one study left out, so a first cumulative step without an estimate
  const ends = glmmRun('PLO', [[0, 30], [30, 30], [0, 20], [40, 40], [0, 18], [25, 25]].map(([x, n], i) => ({ label: `S${i}`, x, n })));
  const open = glmmRun('IRR', [[0, 9, 0, 9], [0, 12, 2, 22], [0, 10, 1, 13], [1, 40, 0, 29], [0, 16, 1, 15]].map(([x1, t1, x2, t2], i) => ({ label: `S${i}`, x1, t1, x2, t2 })));
  for (const [name, r] of [['no convergence', ends], ['no limits', open]]) {
    for (const [id, draw] of [
      ['forestPlot',      () => drawForest(r.studies, r.m, { profile: r.profile, pooledDisplay: 'Both' })],
      ['funnelPlot',      () => drawFunnel(r.studies, r.m, r.profile, {})],
      ['cumulativePlot',  () => drawCumulativeForest(r.cumResults, r.profile, {})],
      ['cumulativeFunnelPlot', () => drawCumulativeFunnel(r.cumulativeStudies, r.cumResults, r.profile, 0, {})],
      ['orchardPlot',     () => drawOrchardPlot(r.studies, r.m, r.profile, {})],
      ['caterpillarPlot', () => drawCaterpillarPlot(r.studies, r.m, r.profile, {})],
      ['pUniformPlot',    () => drawPUniform(puniformRes, r.m, r.profile, {})],
    ]) {
      const svg = smoke(`GLMM, ${name}: ${id}`, id, draw);
      chk(`GLMM, ${name}: ${id}`, svg, el => /NaN|Infinity|undefined/.test(el.outerHTML) ? 0 : 1, 1, 'no NaN');
    }
  }
  expect('GLMM, no limits: ∞ and two arrows in the forest plot', text('forestPlot').includes('[0.000, ∞]') && document.querySelectorAll('#forestPlot .open-end').length === 2);
  expect('GLMM, no limits: arrows in the cumulative plot, — for the step without an estimate', text('cumulativePlot').includes('S0|—|') && document.querySelectorAll('#cumulativePlot .open-end').length > 0);
  const orchard = document.getElementById('orchardPlot'), band = orchard.querySelector('rect[opacity="0.35"]');
  expect('GLMM, no limits: the band of the orchard plot is as wide as the axis, with two arrows', !!band && +band.getAttribute('x') === 0
    && +band.getAttribute('width') === +orchard.getAttribute('width') - 50 && orchard.querySelectorAll('.open-end').length === 2);

  console.log('--- GLMM: bubble plots ---');
  let bubbles = 0;
  const bubble = (fn, reg, mod, theme) => {
    const el = makeContainer(`glmm-bubble-${bubbles++}`);
    fn(reg.studiesUsed, reg, mod, `#${el.id}`, { theme });
    return el;
  };
  for (const row of ['bcg, year', 'random, quadratic year, no information, missing', 'random, restricted cubic spline', 'random, interaction']) {
    const { reg, mod } = glmmRegression(row);
    for (const theme of Object.keys(PLOT_THEMES))
      for (const fn of [drawBubble, drawPartialResidualBubble]) {
        const name = `${fn.name}, GLMM, ${row}, theme=${theme}`;
        let el;
        const svg = smoke(name, null, () => { el = bubble(fn, reg, mod, theme); }, { querySelector: () => el?.querySelector('svg') });
        chk(name, svg, el => /NaN|Infinity|undefined/.test(el.outerHTML) ? 0 : 1, 1, 'no NaN');
      }
  }

  for (const { row, fn, x, line, lower, upper, y, vi } of GLMM_PLOTS) {
    const { reg, mod } = glmmRegression(row), name = `${fn.name}, GLMM, ${row}`;
    const svg = bubble(fn, reg, mod, 'default').querySelector('svg'), plot = readPlot(svg), xPx = axisScale(svg, 'x'), yPx = axisScale(svg, 'y');
    const near = (got, value) => Math.abs(got - yPx(value)) < 0.01;
    expect(`${name}: the line at 3 values, as in R`, x.every((v, i) => near(plot.lineAt(xPx(v)), line[i])));
    if (!lower) { expect(`${name}: no band with an interaction`, plot.band === 0); continue; }
    expect(`${name}: the band at 3 values, as in R`, x.every((v, i) => { const [lo, hi] = plot.bandAt(xPx(v)); return near(lo, lower[i]) && near(hi, upper[i]); }));
    expect(`${name}: the points, as in R`, plot.circles.length === y.length && plot.circles.every((c, i) => near(c.y, y[i])));
    // Area ∝ 1/vᵢ, with a minimum radius of 3 and a maximum of 15
    const vMin = Math.min(...vi);
    expect(`${name}: sizes by 1/vᵢ`, plot.circles.every((c, i) => Math.abs(c.r - Math.max(3, 15 * Math.sqrt(vMin / vi[i]))) < 1e-5));
    const [a, b] = plot.circles.map((c, i) => ({ ...c, v: vi[i] })).filter(c => c.r > 3).sort((p, q) => q.r - p.r);
    expect(`${name}: two areas are as their 1/vᵢ`, !!b && Math.abs((a.r / b.r) ** 2 - b.v / a.v) < 1e-6);
  }

  console.log('--- Partial residual plots of a weighted regression ---');
  const bcgCurve = BCG_CURVES.yi.map((yi, i) => ({ label: `S${i}`, yi, vi: BCG_CURVES.vi[i], se: Math.sqrt(BCG_CURVES.vi[i]), w: 1 / BCG_CURVES.vi[i], mods: { ablat: BCG_CURVES.ablat[i], year: BCG_CURVES.year[i] } }));
  for (const { transform, line, lower, upper, y } of BCG_CURVES.fits) {
    const reg = metaRegression(bcgCurve, [{ key: 'ablat', type: 'continuous', transform }, { key: 'year', type: 'continuous' }], 'REML', 'normal', { alpha: 0.05 });
    const svg = bubble(drawPartialResidualBubble, reg, { name: 'ablat', transform }, 'default').querySelector('svg'), plot = readPlot(svg), xPx = axisScale(svg, 'x'), yPx = axisScale(svg, 'y');
    const near = (got, value) => Math.abs(got - yPx(value)) < 0.01;
    expect(`REML, ${transform}: the line at 3 values, as in R`, BCG_CURVES.x.every((v, i) => near(plot.lineAt(xPx(v)), line[i])));
    expect(`REML, ${transform}: the band at 3 values, as in R`, BCG_CURVES.x.every((v, i) => { const [lo, hi] = plot.bandAt(xPx(v)); return near(lo, lower[i]) && near(hi, upper[i]); }));
    expect(`REML, ${transform}: the points, as in R`, plot.circles.length === y.length && plot.circles.every((c, i) => near(c.y, y[i])));
  }

  console.log('--- A moderator with × in its name is not an interaction ---');
  {
    const named = bcgCurve.map(s => ({ ...s, mods: { ...s.mods, 'dose×freq': s.mods.ablat } }));
    const mods = [{ key: 'dose×freq', type: 'continuous' }, { key: 'year', type: 'continuous' }], cross = [{ name: 'dose×freq×year', termA: 'dose×freq', termB: 'year' }];
    const bands = reg => mods.map(({ key }) => { const wrap = document.body.appendChild(document.createElement('div')); drawPartialResidualBubble(reg.studiesUsed, reg, { name: key, transform: 'linear' }, wrap);
      const n = wrap.querySelectorAll('path[stroke="none"][clip-path]').length; wrap.remove(); return n; }).join();
    const plain = metaRegression(named, mods, 'REML', 'normal', { alpha: 0.05 }), crossed = metaRegression(named, mods, 'REML', 'normal', { alpha: 0.05, interactions: cross });
    const clustered = metaRegression(named.map((s, i) => ({ ...s, cluster: `c${i % 5}` })), mods, 'REML', 'normal', { alpha: 0.05 }), noBand = 'and there is no band', robust = 'The band is not cluster-robust.';
    expect('without an interaction: a band in both plots, and the note says so', bands(plain) === '1,1' && regressionBubbleNote(plain).includes('band = its confidence interval') && !regressionBubbleNote(plain).includes(noBand));
    expect('with an interaction: no band, and the note says so', crossed.modTests.length === 3 && bands(crossed) === '0,0' && regressionBubbleNote(crossed).includes(noBand));
    expect('with clusters the note says that the band is not cluster-robust, and only then', clustered.isClustered && regressionBubbleNote(clustered).includes(robust) && ![plain, crossed].some(r => regressionBubbleNote(r).includes(robust)));
  }

  console.log('--- An axis of a ratio that is too wide for its numbers ---');
  // p-uniform with one study, z = 2 and SE = 1: its lower limit is log OR = -1140.68, and exp() of that is 0
  for (const [low, high, name] of [[-1140.6831966364043, 10.160707840858581, 'p-uniform, one study'], [-4556.389785464757, 10.26, 'z = 1.97'], [-10, 800, 'an upper limit of Infinity']]) {
    document.body.insertAdjacentHTML('beforeend', '<svg id="pUniformPlot" width="500" height="170"></svg>');
    drawPUniform({ k: 1, estimate: (low + high) / 2, ciLow: low, ciHigh: high }, { RE: 0.2, ciLow: -0.1, ciHigh: 0.5 }, effectProfiles.OR, {});
    const svg = document.getElementById('pUniformPlot'), ticks = [...svg.querySelectorAll('.tick')].map(t => [t.textContent, +t.getAttribute('transform').match(/[\d.]+/)[0]]);
    const one = ticks.find(([text]) => text === '1'), others = ticks.filter(t => t !== one), power = text => +/^1e(-?\d+)$/.exec(text)?.[1];
    const perPower = others.map(([text, x]) => (x - one?.[1]) / power(text));
    expect(`${name}: every tick is 1 or a power of ten, none twice, at its place (${ticks.map(t => t[0]).join(' ')})`, !!one && others.length >= 2 && new Set(ticks.map(t => t[0])).size === ticks.length
      && perPower.every(v => v > 0 && Math.abs(v / perPower[0] - 1) < 0.02));
    svg.remove();
  }

  console.log('--- Bubble plots: the band and the curve stay in the plot area ---');
  {
    const reg = metaRegression(bcgCurve, [{ key: 'ablat', type: 'continuous', transform: 'poly2' }, { key: 'year', type: 'continuous' }], 'REML', 'normal', { alpha: 0.05 });
    const wraps = [['ablat', 'poly2'], ['year', 'linear']].map(([name, transform]) => {
      const wrap = document.body.appendChild(document.createElement('div'));
      drawPartialResidualBubble(bcgCurve, reg, { name, transform }, wrap);
      return wrap;
    });
    const rects = wraps.map(wrap => wrap.querySelector('clipPath rect')), ids = wraps.map(wrap => wrap.querySelector('clipPath')?.id);
    expect('BCG, poly2: the band is higher than the plot area, so this matters', Math.max(...points(wraps[0].querySelector('path[stroke="none"]')).map(([, y]) => y)) > +rects[0]?.getAttribute('height'));
    wraps.forEach((wrap, i) => {
      const axis = kind => wrap.querySelectorAll('path.domain')[kind].getAttribute('d').match(/-?[\d.]+/g).map(Number), [w, h] = ['width', 'height'].map(a => +rects[i]?.getAttribute(a));
      expect(`plot ${i + 1}: cut off at the axes`, Math.abs(Math.max(...axis(0)) - w) <= 0.5 && Math.abs(Math.max(...axis(1)) - h) <= 0.5
        && [...wrap.querySelectorAll('g > [stroke-width="2"], g > path[stroke="none"]')].filter(el => el.getAttribute('clip-path') === `url(#${ids[i]})`).length === 2);
    });
    expect('two plots in one page have different clip paths', !!ids[0] && ids[0] !== ids[1]);
    wraps.forEach(wrap => wrap.remove());
  }

  // Without numbers there is no plot, not even an empty frame: too few studies, an infinite coefficient, and no convergence
  const fitOf = (raw, x) => metaRegression(computeStudies(raw, 'PLO').map((s, i) => ({ ...s, mods: { dose: x[i] } })), [{ key: 'dose', type: 'continuous' }], 'GLMM', 'normal', { type: 'PLO' });
  const counts = pairs => pairs.map(([x, n], i) => ({ label: `S${i}`, x, n }));
  for (const [name, reg, ok] of [
    ['too few studies', fitOf(counts([[3, 10], [4, 10]]), [1, 2]), r => r.rankDeficientCause === 'insufficient_k'],
    ['an infinite coefficient', fitOf(counts([[0, 10], [0, 12], [9, 9], [8, 8]]), [1, 2, 3, 4]), r => r.rankDeficientCause === 'separated'],
    ['no convergence', fitOf(counts([[1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [0, 1]]), [4, 1, 1, 6, 38, 1, 7]), r => r.convergence?.converged === false],
  ]) {
    let empty = ok(reg);
    for (const fn of [drawBubble, drawPartialResidualBubble]) {
      try { empty &&= bubble(fn, reg, { name: 'dose', transform: 'linear' }, 'default').innerHTML === ''; }
      catch (err) { console.log(`    ${err.message}`); empty = false; }
    }
    expect(`GLMM bubble plots, ${name}: nothing drawn`, empty);
  }
  drawForest(ends.studies, ends.m, { profile: ends.profile });
  expect('GLMM, no convergence: no diamond', !document.querySelector('#forestPlot polygon'));

  networkChecks(expect, smoke);
  drawingChecks(expect);

  // ── Summary ───────────────────────────────────────────────────────────────
  const total = pass + fail;
  console.log(`\n${fail === 0 ? 'PASSED' : 'FAILED'} ${pass}/${total} plot smoke tests`);

  return { pass, fail };
}

// ── Standalone entry point ────────────────────────────────────────────────────
// When invoked directly (node run-plot-tests.mjs), print the section header and
// exit non-zero on failure.
import { fileURLToPath } from 'url';
import { resolve } from 'path';

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  console.log('\n===== PLOT SMOKE TESTS =====\n');
  const { fail } = runPlotTests();
  if (fail > 0) process.exit(1);
}
