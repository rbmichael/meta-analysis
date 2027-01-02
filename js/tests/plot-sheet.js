// =============================================================================
// plot-sheet.js — every plot for data of many kinds, and what can be wrong in the drawing
//
// Runs in the page of the app (scripts/browser_checks.mjs, check "plots"), because only a browser knows how large a text is. No Node modules.
//
//   drawSheet(names, themes)   draws the plots of these datasets in #plotSheet; returns what went wrong
//   auditSheet()               text outside its plot or over other text, wrong or equal ticks, points outside the axes, points or lines not where the numbers are
//   paperSheet()               the plots of the sheet as they go into a Word report or a print (without the Multivariate ones, which come as text)
// =============================================================================
import * as P from "../plots/plots.js";
import { profileLikTau2 } from "../stats/analysis.js";
import { goshCompute } from "../stats/gosh.js";
import { vcalc, mvMeta } from "../stats/multivariate.js";
import { normalQuantile } from "../core/utils.js";
import { serializeSVG, withLightColours } from "../io/export.js";
import { mvForestState, mvForestSVGs } from "../ui/ui-mv.js";
import { computeStudies, runAnalysisHeadless, runNetworkHeadless } from "./analysis-headless.js";
import { effectProfiles } from "../core/profiles.js";
import { networkComparison, networkRanking, networkRanks } from "../stats/analysis.js";

const NETWORKS = await (await fetch(new URL("./crosscheck_network.json", import.meta.url))).json();          // from R: scripts/crosscheck_network.R

const OPTIONS = {
  method: "REML", ciMethod: "normal", alpha: 0.05, useTF: false, tfEstimator: "L0", useTFAdjusted: false, isMHorPeto: false, hasClusters: false,
  rveRho: 0.8, rveMode: "corr", threeLevelMethod: "REML", modSpec: [], scaleModSpec: [], interactionSpec: [], cumulativeOrder: "input",
  selModeVal: "off", selPreset: "b5", selWeightFn: "vevea-hedges", selSides: 2, selCuts: [0.025, 0.05, 1],
  bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5, fsnTrivial: 0.1,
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
// The lines and bands of some plots at a few places, from R. Each `at` has [x, y], for a band [x, lower, upper]; in a funnel plot [SE, effect] (`along: "y"`).
// `ends`: where the line begins and ends, if that is not the whole axis. `key`: its text in the legend. metafor and base R, with these data:
//   groups: d <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg); lat <- dat.bcg$ablat; year <- as.numeric(dat.bcg$year)
//   fisher: d <- escalc("ZCOR", ri = c(.8, .9, .65, .95, .4, .2), ni = c(30, 50, 40, 80, 25, 60)); dose <- c(25, 30, 50, 10, 60, 90)
//   risk:   d <- escalc("RD", ai = c(9, 8, 6, 5), bi = c(1, 0, 1, 1), ci = c(1, 1, 0, 2), di = c(9, 7, 8, 6))
// What they mean, and the calls. s: an SE; x: a place on the x axis
//   Egger, FAT-PET   the effect that a study with that SE is expected to have. One line for both tests, weights 1/v, whatever the τ² estimator and the level:
//                    b <- coef(regtest(d$yi, d$vi, model = "lm", predictor = "sei")$fit); b[1] + b[2] * s
//   PEESE            the same with the variance as the predictor, so a curve: b <- coef(regtest(d$yi, d$vi, model = "lm", predictor = "vi")$fit); b[1] + b[2] * s^2
//   quartiles        through the quartiles of the residuals (chosen τ² estimator) and of the normal distribution, as qqline() does:
//                    z <- rstandard(rma(yi, vi, data = d))$z; b <- lm(quantile(z, c(.25, .75)) ~ qnorm(c(.25, .75)))$coef; b[1] + b[2] * x
//   fixed effect     what y/SE would be if all studies had the fixed-effect estimate, whatever the τ² estimator; about 95% of them are then less than 2 from it:
//                    coef(rma(yi, vi, data = d, method = "FE")) * x + c(0, 2, -2)
//   pooled effect    the event rate in group 1 that belongs to a rate p in group 2 with the pooled effect (chosen τ² estimator): m <- coef(rma(yi, vi, data = d));
//                    100 * plogis(qlogis(p) + m) for the OR, 100 * pmin(p + m, 1) for the RD
//   regression       the mean effect at that value of the moderator, with the other moderator at its mean weighted by 1/(v + τ²); the band is the CI of that mean, not a
//                    prediction interval, at the chosen level and with the quantile of the chosen CI method (groups: 95%, normal; fisher: 90%, t with Knapp-Hartung):
//                    r <- rma(yi, vi, mods = ~ lat + year, data = d); predict(r, newmods = cbind(lat = weighted.mean(lat, 1 / (d$vi + r$tau2)), year = x))
//                    r <- rma(yi, vi, mods = ~ dose + I(dose^2), data = d, test = "knha", level = 90); predict(r, newmods = cbind(dose = x, "I(dose^2)" = x^2))
//   partial          what the moderator alone adds to the partial residuals: coef(r)["year"] * x; its band is as wide as that of the regression: p <- predict(r, …);
//                    coef(r)["year"] * x + c(p$ci.lb, p$ci.ub) - p$pred
//   thresholds       of the influence plot, at x = 2/k and y = 4/k: k = 13 (groups), 6 (fisher)
//   means            of the points of the Baujat plot, which are those of the fixed-effect model: pdf(NULL); a <- baujat(rma(yi, vi, data = d, method = "EE"));
//                    x = mean(a$x) and y = mean(a$y)
//   contours         of the funnel, around 0: a study between the borders ± z * s has a two-sided p-value of 0.10, 0.05 or 0.01; z <- qnorm(c(.95, .975, .995))
//   RR               r <- rma(measure = "RR", ai = c(9, 8, 6, 5), bi = c(1, 0, 1, 1), ci = c(1, 1, 0, 2), di = c(9, 7, 8, 6)); 100 * pmin(exp(coef(r)) * p, 1)
// The right axis of the radial plot has no numbers here: each of its ticks must stand where a line from the origin with the effect at the tick reaches the right
// edge (`right` in plots()).
const FUNNEL = {
  groups: { line: { along: "y", at: [[0.1, -0.3916], [0.2, -0.6262], [0.4, -1.0952], [0.6, -1.5643]], ends: [0.0633, 0.7309] },
    curve: { along: "y", at: [[0.1, -0.4034], [0.2, -0.4777], [0.4, -0.7749], [0.6, -1.2704]], ends: [0.0633, 0.7309] } },
  fisher: { line: { along: "y", at: [[0.13, 1.2337], [0.16, 0.9638], [0.2, 0.6040]], ends: [0.1140, 0.2132] },
    curve: { along: "y", at: [[0.13, 1.2315], [0.16, 1.0014], [0.2, 0.6207]], ends: [0.1140, 0.2132] } },
};
// `ses`: the SEs at which the borders of the contours are looked at
const funnels = ({ line, curve }, ses) => {
  const both = [{ name: "FAT-PET", key: "FAT-PET", ...line }, { name: "PEESE", key: "PEESE", ...curve }];
  const borders = [["0.10", 1.644854], ["0.05", 1.959964], ["0.01", 2.575829]].map(([p, z]) => ({ name: `contour of p = ${p}`, along: "y", at: ses.map(se => [se, -z * se, z * se]) }));
  return { "funnel": both, "funnel with contours": [...both, ...borders] };
};
// The lines at 2/k and 4/k of the influence plot, and at the means of the Baujat plot: [the x of the upright line, the y of the flat one], then where to look
const cross = (names, [x, y], xs, ys) => [{ name: names[0], along: "y", at: ys.map(v => [v, x]) }, { name: names[1], at: xs.map(u => [u, y]) }];
const thresholds = (k, xs, ys) => cross(["x = 2/k", "y = 4/k"], [2 / k, 4 / k], xs, ys);
const means = (at, xs, ys) => cross(["mean of x", "mean of y"], at, xs, ys);
const LINES = {
  groups: {
    ...funnels(FUNNEL.groups, [0.2, 0.4, 0.6]),
    "influence": thresholds(13, [0.02, 0.1, 0.2], [0.1, 0.25, 0.4]),
    "Baujat": means([12.5511, 3.9971], [5, 20, 50], [5, 20, 40]),
    "Q-Q": [{ name: "quartiles", key: "line through the quartiles", at: [[-1.5, -2.2589], [0, -0.0917], [1, 1.3530]] }, { name: "x = 0", along: "y", at: [[-1, 0], [0, 0], [1, 0]] }, { name: "y = 0", at: [[-1, 0], [0, 0], [1, 0]] }],
    "radial": [{ name: "fixed effect", key: "fixed-effect estimate", at: [[2, -0.8723], [8, -3.4891], [14, -6.1059]] }, { name: "+2", key: "±2", at: [[2, 1.1277], [8, -1.4891], [14, -4.1059]] },
      { name: "−2", key: "±2", at: [[2, -2.8723], [8, -5.4891], [14, -8.1059]] }, { name: "y = 0", at: [[2, 0], [8, 0], [14, 0]] }],
    "L'Abbé": [{ name: "pooled effect", key: "RE OR = 0.475", at: [[5, 2.4373], [10, 5.0097], [20, 10.6075]] }, { name: "no effect", key: "no effect", at: [[5, 5], [10, 10], [20, 20]] }],
    "bubble": [{ name: "regression", at: [[1950, -0.7978], [1965, -0.7160], [1980, -0.6342]] }, { name: "band", at: [[1950, -1.3507, -0.2450], [1965, -0.9605, -0.4715], [1980, -1.0135, -0.2548]] },
      { name: "y = 0", at: [[1950, 0], [1965, 0], [1980, 0]] }],
    "bubble with residuals": [{ name: "partial", at: [[1950, 10.6391], [1965, 10.7209], [1980, 10.8028]] }, { name: "band", at: [[1950, 10.0862, 11.1919], [1965, 10.4764, 10.9654], [1980, 10.4234, 11.1821]] }],
  },
  fisher: {
    ...funnels(FUNNEL.fisher, [0.1, 0.15, 0.2]),
    "influence": thresholds(6, [0.05, 0.2, 0.5], [0.1, 0.5, 1]),
    "Baujat": means([17.9222, 5.4007], [2, 20, 45], [2, 10, 18]),
    "Q-Q": [{ name: "quartiles", key: "line through the quartiles", at: [[-1, -1.1415], [0, -0.0383], [1, 1.0649]] }, { name: "x = 0", along: "y", at: [[-1, 0], [0, 0], [1, 0]] }, { name: "y = 0", at: [[-1, 0], [0, 0], [1, 0]] }],
    "radial": [{ name: "fixed effect", key: "fixed-effect estimate", at: [[1, 1.0841], [5, 5.4207], [8, 8.6731]] }, { name: "+2", key: "±2", at: [[1, 3.0841], [5, 7.4207], [8, 10.6731]] },
      { name: "−2", key: "±2", at: [[1, -0.9159], [5, 3.4207], [8, 6.6731]] }, { name: "y = 0", at: [[1, 0], [5, 0], [8, 0]] }],
    "bubble": [{ name: "regression", at: [[20, 1.5142], [30, 1.2285], [45, 0.8597], [60, 0.5625]] }, { name: "band", at: [[20, 1.2488, 1.7796], [30, 0.9697, 1.4873], [45, 0.5415, 1.1779], [60, 0.2357, 0.8894]] },
      { name: "y = 0", at: [[20, 0], [45, 0], [60, 0]] }],
  },
  risk: { "L'Abbé": [{ name: "pooled effect", key: "RE RD = 0.755", at: [[5, 80.4784], [15, 90.4784], [22, 97.4784], [60, 100]] }, { name: "no effect", key: "no effect", at: [[5, 5], [15, 15], [60, 60]] }] },
  ratio: { "L'Abbé": [{ name: "pooled effect", key: "RE RR = 5.386", at: [[5, 26.9285], [10, 53.8571], [15, 80.7856], [30, 100], [60, 100]] },
    { name: "no effect", key: "no effect", at: [[5, 5], [15, 15], [60, 60]] }] },
};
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

// Means and SDs that are estimated: `converted` as collectStudies() in ui-table.js gives it. The sheet checks the drawing, not these numbers
// median: in these the median is taken as the mean, which gives the longest line below the forest plot
const estimated = (rows, which, median = () => false) => rows.map((r, i) => which(i) ? { ...r, converted: [{ key: "1", meanFrom: median(i) ? "median" : "quantiles", sdFrom: "quantiles" }] } : r);

export const DATA = {
  groups:   { type: "OR", rows: BCG, opts: { modSpec: ["latitude", YEAR].map(key => ({ key, type: "continuous" })) } },   // two studies without a group
  two:      { type: "MD", rows: [{ label: "Smith 2001", n1: 20, m1: 5.1, sd1: 2, n2: 22, m2: 4, sd2: 2.1 }, { label: "Jones 2003", n1: 40, m1: 6.1, sd1: 2.4, n2: 41, m2: 4.4, sd2: 2.2 }] },
  long:     { type: "OR", rows: LONG.map((label, i) => ({ label, a: 5 + 3 * i, b: 40 - i, c: 9 + 2 * i, d: 35,
              group: i < 3 ? "Randomised controlled trials with a low risk of bias in all of the domains" : i < 6 ? "観察研究と症例対照研究" : "" })) },
  many:     smd(60, 0.9, i => ({ group: ["Children", "Adults", "Older adults", "Mixed"][i % 4] })),
  // long names and estimated studies, on two pages, with groups; and a type without means
  estimated: { type: "MD", rows: estimated(Array.from({ length: 34 }, (_, i) => ({ label: i < LONG.length ? LONG[i] : `Study ${i + 1}`, n1: 40, m1: 11 + spread(i, 34), sd1: 3, n2: 40, m2: 10, sd2: 3,
                 group: i % 2 ? "Adults" : "Children" })), i => i < LONG.length || i % 3 !== 2, i => i % 4 === 1) },
  estimatedVR: { type: "VR", rows: estimated(LONG.slice(0, 4).map((label, i) => ({ label, n1: 30, sd1: 3 + i / 2, n2: 30, sd2: 3 })), i => i < 2) },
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
  fisher:   { type: "ZCOR", rows: [[0.8, 30], [0.9, 50], [0.65, 40], [0.95, 80], [0.4, 25], [0.2, 60]].map(([r, n], i) => ({ label: `Study ${i + 1}`, r, n, dose: [25, 30, 50, 10, 60, 90][i] })),
              opts: { ciMethod: "KH", alpha: 0.1, modSpec: [{ key: "dose", type: "continuous", transform: "poly2" }] } },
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
  ratio:    { type: "RR", rows: [[9, 1, 1, 9], [8, 0, 1, 7], [6, 1, 0, 8], [5, 1, 2, 6]].map(([a, b, c, d], i) => ({ label: `Study ${i + 1}`, a, b, c, d })) },
  arcsine:  { type: "AS", rows: [[9, 1, 1, 9], [8, 0, 0, 7], [6, 1, 2, 8]].map(([a, b, c, d], i) => ({ label: LONG[[0, 1, 4][i]], a, b, c, d })) },
  alpha:    { type: "AHW", rows: [[0.99, 8, 5], [0.9, 4, 5], [0.7, 3, 6], [0.98, 10, 4]].map(([alpha, k, n], i) => ({ label: LONG[[0, 4, 2, 6][i]], alpha, k, n })) },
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
const BACK = { ZCOR: Math.atanh, PLO: p => Math.log(p / (1 - p)), ZR2: r2 => Math.atanh(Math.sqrt(r2)), PAS: p => Math.asin(Math.sqrt(p)), PFT: p => Math.asin(Math.sqrt(p)), AHW: a => 1 - Math.cbrt(1 - a) };
// The values that a measure can have, on the analysis scale. A limit beyond them, or without end, is an arrow at the edge of the axis
const POSSIBLE = { AS: [-Math.PI / 2, Math.PI / 2], ABT: [0, Infinity], AHW: [0, 1], ZR2: [0, Infinity], R2: [0, 1], PR: [0, 1], PLN: [-Infinity, 0], PAS: [0, Math.PI / 2], PFT: [0, Math.PI / 2], RD: [-1, 1] };
// For these the numbers give the last possible value instead, and the interval ends there without an arrow
const ENDS = ["PR", "PLN", "PAS", "PFT", "ZR2", "ABT", "AHW"];
const same = v => v;
// The quantile of the normal distribution for each of the sorted values: Blom, as in qqnorm() up to 10 values
const blom = list => list.map((v, i) => [v, normalQuantile((i + 0.625) / (list.length + 0.25))]);

// [name, id of the svg, drawing (returns the svg if it has no id), what must be in it]. The last has, as far as it applies:
//   x, y      from the number at a tick to the scale of the points
//   at        [study, x, y]: the points with a name
//   rows      { name, lines, ticks, marks, diamond, bands }, from the top: what is drawn at the height of the text `name`. Intervals [low, high]; ticks: they have
//             end ticks; diamond [estimate, low, high]; `below`: the text is so many px below the row; without a name, the row of the only polygon
//   upright   the vertical lines through the plot; `reference`: is one of them "no effect"?
//   curve, shaded, level, dots, cloud    for likelihoods, densities and GOSH
//   traces    see LINES: every line and band in the plot area, without the middle and the sides of a funnel and the background of its contours
//   right     the radial plot: from the number at a tick of the right axis to the analysis scale
function plots(name, theme, page) {
  const { all, m, mIV, profile, input: studies, type, ...r } = analysis(name);
  const alpha = DATA[name].opts?.alpha ?? OPTIONS.alpha, t = { theme, page, alpha, ciLabel: `${Math.round(100 * (1 - alpha))}% CI` }, iv = mIV ?? m, forest = { profile, pooledDisplay: "Both", ciMethod: "KH", ...t };
  const moderators = DATA[name].opts?.modSpec ?? [], { key, transform = "linear" } = moderators.at(-1) ?? {};
  const bubble = draw => () => {
    const box = document.createElement("div");
    draw(r.reg.studiesUsed, r.reg, { name: key, transform }, box, { profile, ...t });
    return box.querySelector("svg");
  };
  const possible = POSSIBLE[type] ?? [-Infinity, Infinity], reference = !profile.noReference;
  const effect = profile.isLog ? Math.log : BACK[type] ?? same, ofStudy = (list, x, y) => list.map(s => [s.label, x(s), y?.(s)]);
  const se = s => Math.sqrt(s.vi), yi = s => s.yi, funnel = { x: effect, y: same, at: ofStudy(all, yi, se) }, perStudy = { x: effect, at: ofStudy(all, yi) };
  // The studies of a page, in the order of the plot, with their own intervals; and the pooled results
  const Z = alpha === 0.1 ? 1.644854 : 1.959964, limits = s => [s.yi - Z * se(s), s.yi + Z * se(s)], onPage = list => list.slice(30 * page, 30 * page + 30), isLast = 30 * page + 30 >= all.length;
  const groups = [...new Set(all.map(s => s.group || ""))].filter(Boolean), byGroup = [...groups, ""].flatMap(g => all.filter(s => (s.group || "") === g));
  const byEffect = [...all].sort((a, b) => b.yi - a.yi), pooled = Number.isFinite(m.RE) ? m.RE : m.FE;
  const intervals = { x: effect, possible, reference };
  const forestRows = [...onPage(byGroup).map(s => ({ name: s.label + (s.converted ? " †" : ""), lines: [limits(s)], marks: [s.yi] })), ...(!isLast ? [] : [
    Number.isFinite(m.FE) && { name: "Fixed", diamond: [m.FE, m.FE - Z * m.seFE, m.FE + Z * m.seFE] }, { name: "Random", diamond: [m.RE, m.ciLow, m.ciHigh] },
    Number.isFinite(m.predLow) && { name: "Prediction interval", below: 11, lines: [[m.predLow, m.predHigh]], ticks: true }].filter(Boolean))];
  const bands = r.subgroup?.G > 1 ? [...groups.filter(g => r.subgroup.groups[g]).map(g => ({ name: g, ...r.subgroup.groups[g] })).map(({ name, k, y, ci }) => k > 1 ? { name, apex: y, bands: [[ci.lb, ci.ub]] } : { name, bands: [] }),
    ...(all.some(s => !s.group) ? [{ name: "No group", bands: [] }] : [])] : [{ apex: pooled, bands: [[m.ciLow, m.ciHigh], ...(Number.isFinite(m.predLow) ? [[m.predLow, m.predHigh]] : [])] }];
  const steps = r.cumResults ?? [], likelihood = r.profileLikResult ?? profileLikTau2(studies, { method: "REML" }), bayes = r.bayesResult;
  const spacing = bayes?.tauGrid ? bayes.tauGrid[1] - bayes.tauGrid[0] : 1, pairs = (a, b) => Array.from(a, (v, i) => [v, b[i]]);
  const rows = DATA[name].rows, logOR = s => Math.log(s.a * s.d / (s.b * s.c)), moderator = s => key === YEAR ? +s.label.slice(-4) : s[key];          // from the counts, not from the app
  const qq = blom(r.qqResiduals.map((v, i) => [r.qqLabels[i], v]).sort((a, b) => a[1] - b[1])).map(([[label, v], q]) => [label, q, v]);
  const [last, list] = [(r.cumulativeStudies ?? []).length - 1, [
    ["forest", "forestPlot", () => P.drawForest(all, m, forest), { ...intervals, rules: true, at: ofStudy(onPage(byGroup), yi), rows: forestRows, upright: [] }],
    ["funnel", "funnelPlot", () => P.drawFunnel(all, m, profile, { petpeese: r.petpeese, ...t }), { ...funnel, upright: [pooled], arms: pooled }],
    ["funnel with contours", "funnelPlot", () => P.drawFunnel(all, m, profile, { contours: true, petpeese: r.petpeese, ...t }), { ...funnel, upright: [pooled], arms: 0 }],
    ["influence", "influencePlot", () => P.drawInfluencePlot(r.influence, t), { x: same, y: same, at: ofStudy(r.influence, d => d.hat, d => d.cookD) }],
    ["Baujat", "baujatPlot", () => P.drawBaujatPlot(r.baujatResult, profile, t), { x: same, y: same, at: ofStudy(r.baujatResult.points, d => d.x, d => d.influence) }],
    r.blupResult && ["BLUP", "blupPlot", () => P.drawBlupPlot(r.blupResult, profile, t), { ...intervals, upright: [r.blupResult.mu], at: ofStudy(onPage([...r.blupResult.studies].sort((a, b) => b.yi - a.yi)), d => d.blup),
      rows: onPage([...r.blupResult.studies].sort((a, b) => b.yi - a.yi)).map(s => ({ name: s.label, lines: [limits(s), [s.ci_lb, s.ci_ub], [s.yi, s.blup].sort((a, b) => a - b)], ticks: [s.ci_lb, s.ci_ub], marks: [s.yi, s.blup] })) }],
    ["Q-Q", "qqPlot", () => P.drawQQPlot(r.qqResiduals, r.qqLabels, t), { x: same, y: same, at: qq.length > 2 ? qq : [] }],
    ["radial", "radialPlot", () => P.drawRadialPlot(studies, iv, profile, t), { x: same, y: same, at: ofStudy(studies, s => 1 / se(s), s => s.yi / se(s)), right: effect }],
    ["OR", "RR", "RD"].includes(type) && ["L'Abbé", "labbePlot", () => P.drawLabbe(studies, m, profile, { type, ...t }), { x: same, y: same, at: rows.map(s => [s.label, 100 * s.c / (s.c + s.d), 100 * s.a / (s.a + s.b)]) }],
    ["cumulative forest", "cumulativePlot", () => P.drawCumulativeForest(r.cumResults, profile, t), { ...intervals, upright: [], rows: onPage(steps).map(s => ({ name: s.addedLabel, lines: Number.isNaN(s.ciLow) ? [] : [[s.ciLow, s.ciHigh]],
      ...(s === steps.at(-1) ? { diamond: [s.RE, s.ciLow, s.ciHigh] } : { marks: Number.isFinite(s.RE) ? [s.RE] : [] }) })) }],
    ["cumulative funnel", "cumulativeFunnelPlot", () => P.drawCumulativeFunnel(r.cumulativeStudies, r.cumResults, profile, last, t), { ...funnel, at: ofStudy(r.cumulativeStudies ?? [], yi, se), upright: [steps.at(-1)?.RE], arms: steps.at(-1)?.RE }],
    ["orchard", "orchardPlot", () => P.drawOrchardPlot(all, m, profile, { subgroup: r.subgroup, ...t }), { ...intervals, ...perStudy, upright: [], rows: bands }],
    ["caterpillar", "caterpillarPlot", () => P.drawCaterpillarPlot(all, m, profile, t), { ...intervals, upright: [pooled], at: ofStudy(onPage(byEffect), yi), rows: onPage(byEffect).map(s => ({ name: s.label, lines: [limits(s)], ticks: true, marks: [s.yi] })) }],
    ["p-curve", "pCurvePlot", () => P.drawPCurve(r.pcurve, t), { y: percent => percent / 100, bins: r.pcurve }],
    ["p-uniform", "pUniformPlot", () => P.drawPUniform(r.puniform, iv, profile, t), { ...intervals, upright: [], rows: !Number.isFinite(r.puniform?.estimate) ? [] : [{ name: "RE", lines: [[iv.ciLow, iv.ciHigh]], ticks: true, apex: iv.RE },
      { name: "P-uniform", lines: [[r.puniform.ciLow, r.puniform.ciHigh]], ticks: true, marks: [r.puniform.estimate] }].filter(row => !row.lines.flat().some(Number.isNaN)) }],
    r.gosh && ["GOSH", "goshPlot", () => P.drawGoshPlot(r.gosh, profile, t), { x: same, y: same, cloud: pairs(r.gosh.I2, r.gosh.mu).map(([I2, mu]) => [I2, profile.transform(mu)]) }],
    ["profile likelihood", "profileLikTau2Plot", () => P.drawProfileLikTau2(likelihood, t), likelihood?.grid && { x: same, y: same, upright: [likelihood.tau2hat, likelihood.ciHigh, ...(likelihood.ciLow > 0 ? [likelihood.ciLow] : [])], level: likelihood.lCritRel,
      dots: [[likelihood.tau2hat, 0]], shaded: [likelihood.ciLow, likelihood.ciHigh], curve: pairs(likelihood.grid, likelihood.ll).filter(p => Number.isFinite(p[1])) }],
    ["posterior of μ", "bayesMuPlot", () => P.drawBayesMuPosterior(r.bayesResult, { reMean: r.reMeanRef, ...t }), bayes?.muGrid && { x: same, y: same, upright: [...bayes.muCI, bayes.muMean, ...(r.reMeanRef > bayes.muGrid[0] && r.reMeanRef < bayes.muGrid.at(-1) ? [r.reMeanRef] : [])], shaded: bayes.muCI, curve: pairs(bayes.muGrid, bayes.muDensity) }],
    ["posterior of τ", "bayesTauPlot", () => P.drawBayesTauPosterior(r.bayesResult, t), bayes?.tauGrid && { x: same, y: same, upright: [...bayes.tauCI, bayes.tauMean], shaded: bayes.tauCI, curve: pairs(bayes.tauGrid, bayes.tauWeights).map(([tau, w]) => [tau, w / spacing]) }],
    r.reg?.studiesUsed && ["bubble", null, bubble(P.drawBubble), { x: same, y: same, at: rows.map(s => [s.label, moderator(s), type === "OR" ? logOR(s) : Math.atanh(s.r)]) }],
    r.reg?.studiesUsed && moderators.length > 1 && ["bubble with residuals", null, bubble(P.drawPartialResidualBubble), { x: same, y: same, at: rows.map((s, i) => [s.label, moderator(s), PARTIAL[i]]) }],
    ["traffic light", "robTrafficLight", () => P.drawRoBTrafficLight(studies, DOMAINS, r.rob, t)],
    ["risk of bias summary", "robSummary", () => P.drawRoBSummary(studies, DOMAINS, r.rob, t)],
  ]];
  for (const plot of list) if (LINES[name]?.[plot?.[0]]) plot[3].traces = LINES[name][plot[0]];
  if (ENDS.includes(type)) for (const plot of list) for (const row of plot?.[3]?.rows ?? []) {
    const own = row.diamond?.[0] ?? row.apex ?? pooled, into = (limits, estimate) => limits.map(v => Math.min(Math.max(v, Math.min(possible[0], estimate)), Math.max(possible[1], estimate)));
    if (Array.isArray(row.ticks)) row.ticks = into(row.ticks, own);
    for (const key of ["lines", "bands"]) if (row[key]) row[key] = row[key].map((l, i) => into(l, row.marks?.[i] ?? own));
    if (row.diamond) row.diamond = [own, ...into(row.diamond.slice(1), own)];
  }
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
    // From the top: the studies of an outcome, then its pooled result and its prediction interval, with t of k − P − 1 = 2 df
    const rows = outcomes.flatMap(o => {
      const half = 4.302653 * Math.sqrt(res.tau2[o] + res.se[o] ** 2);
      return [...MV_ROWS.filter(r => r.outcome_id === String(res.outcomeIds[o])).map(r => ({ name: r.study_id, lines: [[r.yi - 1.959964 * Math.sqrt(r.vi), r.yi + 1.959964 * Math.sqrt(r.vi)]], marks: [r.yi] })),
        { name: "Pooled (MV)", diamond: [res.beta[o], ...res.ci[o]] }, { name: "Pred. interval", lines: [[res.beta[o] - half, res.beta[o] + half]], ticks: true }];
    });
    return [`Multivariate forest ${i < res.outcomeIds.length ? res.outcomeIds[i] : "combined"}, ${theme}`, svg, { x: same, possible: [-Infinity, Infinity], reference: true, upright: [], rows }];
  });
  Object.assign(mvForestState, before);
  choose(was);
  return out;
}

// Network mode: the graph, and every page of the forest plot. The expected numbers of those with `ref` are from R
const armsOf = ({ rows }) => rows.study.map((_, i) => Object.fromEntries(Object.entries(rows).map(([key, list]) => [key, list[i]])));
// Reported effects, one row per comparison
const effectsInR = (name, more = {}) => { const ref = NETWORKS.contrasts.find(c => c.name === name); return { rows: armsOf(ref), data: "effects", measure: ref.measure, ref, ...more }; };
const inR = (network, measure, more = {}) => ({ rows: armsOf(NETWORKS.networks.find(n => n.name === network)), measure, ref: NETWORKS.analyses.find(a => a.network === network && a.measure === measure), ...more });
const TREATMENTS = ["Placebo", "Cognitive behavioural therapy plus sertraline", "Donaudampfschifffahrtsgesellschaftskapitän", "王小明、李雷與韓梅梅 等人的多中心隨機對照試驗研究", "Müller & <b>Co</b> 5 mg/kg twice daily for twelve weeks",
  "WWWWWWWWWWWWWWWWWWWWWWWW", "دراسة متعددة المراكز لأحمد محمد وآخرون", "A"];
const longName = i => `${TREATMENTS[i % 8]}${i > 7 ? ` ${i}` : ""}`;
const effect = (study, treat1, treat2, effect, se) => ({ study, treat1, treat2, effect, se });
const arm = (study, treatment, events, n) => ({ study, treatment, events, n });
// Every treatment against the first, and some against one another
const star = t => Array.from({ length: t - 1 }, (_, i) => [arm(`S${i}`, longName(0), 5 + i % 4, 40 + 7 * i), arm(`S${i}`, longName(i + 1), 4 + i % 7, 40 + 9 * i),
  ...(i % 3 || i < 3 ? [] : [arm(`T${i}`, longName(i + 1), 6, 60), arm(`T${i}`, longName(i - 1), 9, 60)])]).flat();
const NETWORK_DATA = {
  "Dogliotti": inR("Dogliotti 2014", "OR", { smallIsGood: true }),                                    // 8 treatments, multi-arm studies, a study that is left out
  "Dogliotti, long names": inR("Dogliotti 2014", "RD", { names: longName, alpha: 0.1 }),
  "Linde": inR("Linde 2016", "OR", { smallIsGood: false, pageSize: 8 }),                               // 22 treatments, three pages
  "Linde, long names": inR("Linde 2016", "OR", { names: longName }),
  "Senn": inR("Senn 2013", "MD", { smallIsGood: true }),
  "dietary fat": inR("dietaryfat", "IRR", { names: i => ["Low", "Usual", "Other"][i] }),               // the area is by studies; three treatments
  "hazard ratios": effectsInR("studies left out", { smallIsGood: true }),                               // a study of three treatments, ten studies left out
  "hazard ratios, long names": effectsInR("hazard ratios, two decimals", { names: longName, alpha: 0.1 }),  // five studies of three treatments or more
  "two": inR("two treatments", "OR"),
  "no df": inR("tree, one study each", "MD"),                                                          // no prediction interval
  "25 treatments": { measure: "OR", rows: star(25) },
  "40 treatments": { measure: "OR", rows: star(40), smallIsGood: true },
  // 30 studies beside 1, and a treatment with nearly all participants
  "one side": { measure: "OR", rows: [...Array.from({ length: 30 }, (_, i) => [arm(`a${i}`, "Warfarin", 5 + i % 3, i ? 50 : 20000), arm(`a${i}`, "Aspirin", 8, 50)]).flat(), arm("b", "Aspirin", 5, 40), arm("b", "Rare", 4, 12), arm("c", "Warfarin", 3, 30), arm("c", "Other", 4, 30)] },
  "limits beyond the possible": { measure: "RD", rows: [arm("a", "x", 1, 3), arm("a", "y", 3, 3), arm("b", "x", 2, 3), arm("b", "z", 0, 3), arm("c", "y", 1, 4), arm("c", "z", 3, 3)] },
  // Only the funnel plot: no test, for the reasons that R has; one point; SEs from tiny to huge; many points at 0; 16 comparisons, each with a look and a long name, and 17
  ...Object.fromEntries(NETWORKS.funnelCases.map(c => [c.name, { rows: armsOf(c), data: "effects", measure: c.measure, ref: c, funnelOnly: true }])),
  "loop, one study each": effectsInR("loop, one study each", { funnelOnly: true }),
  "Linde, 90%": inR("Linde 2016", "RR", { alpha: 0.1, funnelOnly: true }),
  "one point": { measure: "HR", data: "effects", funnelOnly: true, rows: [effect("a", "x", "y", 0.8, 0.2)] },
  "tiny and huge SEs": { measure: "MD", data: "effects", funnelOnly: true, rows: [0.00001, 0.01, 1, 40, 2000, 90000].map((se, i) => effect(`s${i}`, longName(0), longName(i % 2 + 1), (i % 3 - 1) * 1.7 * se, se)) },
  "tiny SEs": { measure: "MD", data: "effects", funnelOnly: true, rows: [1, 2, 3, 4, 5].map(i => effect(`s${i}`, "x", "y", 1000 + (i % 3) * 1e-6, i * 1e-6)) },
  "ratios with large SEs": { measure: "OR", data: "effects", funnelOnly: true, rows: [1, 2, 3, 4, 5].map(i => effect(`s${i}`, "x", "y", 10 ** (i % 3 - 1), i * 1.5)) },
  ...Object.fromEntries([16, 17].map(t => [`${t} comparisons`, { measure: "HR", data: "effects", funnelOnly: true, rows: Array.from({ length: 2 * t }, (_, i) => effect(`s${i}`, longName(0), longName(i % t + 1), 0.6 + i % 5 / 10, 0.1 + i / 50)) }])),
  "every pair": { measure: "OR", rows: Array.from({ length: 8 }, (_, i) => Array.from({ length: i }, (_, j) => [arm(`${i} ${j}`, `T${i + 1}`, 5 + i, 60), arm(`${i} ${j}`, `T${j + 1}`, 6 + j, 70)])).flat(2) },
};
// The rankogram has the ranks of the run: the pages that it has, and what each panel of a page must show
const ranked = new Map();                                                                  // dataset → its args with the ranks, which take a moment with many treatments
function rankJobs(name, args, theme, job) {
  if (!ranked.has(name)) {
    const smallIsGood = args.smallIsGood ?? true;                                          // also for data that the other plots have without a direction
    ranked.set(name, { ...args, smallIsGood, ranking: networkRanking(args.res, smallIsGood), ranks: networkRanks(args.res, smallIsGood) });
  }
  const own = ranked.get(name), { res, ranking, ranks } = own, t = res.treatments.length;
  const panels = ranking.ranking.map(({ treatment }) => ({ name: res.treatments[treatment], p: ranks.ranks[treatment] }));
  return Array.from({ length: Math.ceil(t / 24) }, (_, page) => job(`rankogram, page ${page + 1}`, "networkRankPlot", () => P.drawNetworkRanks(own, { theme, page }),
    { ranks: { t, panels: panels.slice(24 * page, 24 * page + 24) } }));
}
function networkPlots(theme) {
  return Object.entries(NETWORK_DATA).flatMap(([name, { rows: typed, data = "arms", measure, ref, names, smallIsGood = null, alpha = 0.05, pageSize = 30, funnelOnly = false }]) => {
    const named = r => data === "effects" ? [r.treat1, r.treat2] : [r.treatment], sorted = ref?.treatments ?? [...new Set(typed.flatMap(named))], shown = new Map(sorted.map((t, i) => [t, names?.(i) ?? t])), of = i => shown.get(sorted[i]);
    const rows = typed.map(r => ({ ...r, ...Object.fromEntries(["treatment", "treat1", "treat2"].filter(f => f in r).map(f => [f, shown.get(r[f]) ?? r[f]])) })), args = runNetworkHeadless(rows, measure, { data, alpha, smallIsGood, reference: of(0), plotsOnly: true });
    if (args.error) throw new Error(`${name}: ${args.error}`);
    const used = rows.filter(r => !ref?.leftOut?.some(l => l.study === r.study));
    const job = (what, id, draw, where) => { draw(); const svg = document.getElementById(id).cloneNode(true); return [`network ${what}, ${name}, ${theme}`, svg, where]; };
    const funnels = ["reference", "all"].map(comparisons => {
      const first = of(ref?.order[0] ?? 0), run = runNetworkHeadless(rows, measure, { data, alpha, reference: first, comparisons, plotsOnly: true });
      return job(`funnel plot, ${comparisons}`, "networkFunnelPlot", () => P.drawNetworkFunnel(run, { theme }), ref && funnelInR(ref, comparisons, of, [...new Set(used.map(r => r.study))], { x: measure === "MD" || measure === "RD" || measure === "SMD" ? same : Math.log, y: same, z: alpha === 0.1 ? 1.644854 : 1.959964 }));
    });
    if (funnelOnly) return funnels;
    // The graph: treatments in the order of the table; participants or studies; for each pair the number of studies, counted here or by R
    const order = [...new Set(used.flatMap(named))], own = t => [...new Map(used.filter(r => named(r).includes(t)).map(r => [r.study, r])).values()];      // one row for each study
    const nodes = order.map(t => ({ name: t, k: own(t).length, size: data === "effects" || measure === "IRR" ? own(t).length : own(t).reduce((s, r) => s + r.n, 0) }));
    const pairs = ref ? ref.pairs.a.map((a, p) => [of(a), of(ref.pairs.b[p]), ref.pairs.k[p]]) : order.flatMap((a, i) => order.slice(0, i).map(b => [a, b, own(a).filter(r => own(b).some(q => q.study === r.study)).length]));
    // The forest plot: against the first treatment of R. Its order: by P-score, or that of the table
    const est = (i, c) => ref ? [-ref.fits.REML.est[ref.pairs.a.findIndex((a, p) => a === 0 && ref.pairs.b[p] === i)], ...[c.normal, c.prediction].flatMap(l => l ? [l[0][i - 1], l[1][i - 1]] : [NaN, NaN])] : null;
    const byName = new Map(sorted.map((_, i) => {
      const c = networkComparison(args.res, args.res.treatments.indexOf(of(i)), args.reference);
      return [of(i), i && ref ? est(i, ref.fits.REML[alpha === 0.1 ? "ci90" : "ci"]) : [c.est, c.ciLow, c.ciHigh, c.predLow, c.predHigh]];
    }));
    const score = t => ref.fits.REML.pscore[sorted.findIndex((_, i) => of(i) === t)] * (smallIsGood ? 1 : -1);
    const inOrder = (smallIsGood === null ? order : ref ? [...order].sort((a, b) => score(b) - score(a)) : args.ranking.ranking.map(r => args.res.treatments[r.treatment])).filter(t => t !== of(0));
    const profile = effectProfiles[measure], at = { id: "networkForestPlot", x: profile.isLog ? Math.log : same, possible: POSSIBLE[measure] ?? [-Infinity, Infinity], reference: true, rules: true, upright: [] };
    return [job("graph", "networkGraph", () => P.drawNetworkGraph(args, { theme }), { graph: { nodes, pairs: pairs.filter(p => p[2]) } }),
      ...Array.from({ length: Math.ceil(inOrder.length / pageSize) }, (_, page) => job(`forest plot, page ${page + 1}`, "networkForestPlot", () => P.drawNetworkForest(args, profile, { theme, page, pageSize }), {
        ...at, rows: inOrder.slice(page * pageSize, (page + 1) * pageSize).flatMap(t => {
          const [e, lo, hi, predLow, predHigh] = byName.get(t), hasPI = Number.isFinite(predLow);
          return [{ name: t, offset: hasPI ? -4 : 0, lines: [[lo, hi]], marks: [e] }, ...(hasPI ? [{ name: t, again: true, offset: 6, lines: [[predLow, predHigh]], ticks: true, marks: [] }] : [])];
        }) })), ...rankJobs(name, args, theme, job), ...funnels];
  });
}
// The funnel plot of R: each point is the effect of the treatment that is later in the table (ref.order) minus the earlier one, or of the other one minus the first. The line of the
// test, x = slope + intercept · SE: the intercept is that of R; the slope follows from it, because a regression line goes through the means of x/SE and 1/SE
function funnelInR({ funnel, pairs, order }, comparisons, of, studies, axes) {
  const at = funnel.pair.flatMap((p, i) => {
    const [later, earlier] = [pairs.a[p], pairs.b[p]].sort((a, b) => order.indexOf(b) - order.indexOf(a));
    return comparisons === "all" || earlier === order[0] ? [[`${studies[funnel.study[i]]}, ${of(later)} vs ${of(earlier)}`, funnel.x[i], funnel.se[i]]] : [];
  });
  const test = funnel.tests[comparisons], mean = f => at.reduce((s, p) => s + f(p), 0) / at.length, ses = at.map(p => p[2]), ends = [Math.min(...ses), Math.max(...ses)];
  const slope = (mean(p => p[1] / p[2]) - test.est) / mean(p => 1 / p[2]);
  return { ...axes, at, onlyThese: true, upright: [0], arms: 0, traces: test.reason ? [] : [{ name: "line of the test", key: "Line of the test", along: "y", at: [0.1, 0.5, 0.9].map(f => ends[0] + f * (ends[1] - ends[0])).map(se => [se, slope + test.est * se]), ends }] };
}

const expected = new Map();                                                               // svg → its axes and the positions of its points
export function drawSheet(names, themes) {
  const problems = [];
  let sheet = document.getElementById("plotSheet");
  if (!sheet) {
    sheet = document.body.appendChild(Object.assign(document.createElement("div"), { id: "plotSheet" }));
    sheet.style.cssText = "position:absolute;left:0;top:0;z-index:99999;display:flex;flex-wrap:wrap;gap:6px;width:1600px;align-items:flex-start;background:var(--bg-base)";
  }
  const paged = ["forest", "BLUP", "cumulative forest", "caterpillar", "traffic light"];
  const jobs = names.flatMap(name => themes.flatMap(theme => Array.from({ length: Math.ceil(DATA[name].rows.length / 30) }, (_, i) => i).flatMap(page =>
    plots(name, theme, page).filter(([plot]) => !page || paged.includes(plot)).map(job => [name, theme, page, ...job]))));
  for (const [name, theme, page, plot, id, draw, where] of jobs) {
    const title = `${plot}, ${name}, ${theme}${page ? `, page ${page + 1}` : ""}`;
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
  for (const theme of themes) for (const [title, svg, where] of networkPlots(theme)) {
    svg.removeAttribute("id");
    svg.dataset.title = title;
    expected.set(svg, where);
    sheet.append(svg);
    if (/\bNaN\b|undefined|Infinity/.test(svg.outerHTML)) problems.push(`${title}: NaN or undefined`);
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

// The intervals, estimates and curves of a drawing against `where` (see plots()), in both directions: what must be there is, and nothing else is
function checkShapes(svg, where, { px, py, edges, sides, say, off }) {
  const place = (el, u, v) => { const m = el.getScreenCTM(); return [m.a * u + m.c * v + m.e, m.b * u + m.d * v + m.f]; };
  const inPlot = selector => [...svg.querySelectorAll(selector)].filter(el => !el.closest(".tick"));
  const segments = inPlot("line").map(l => ({ el: l, from: place(l, l.x1.baseVal.value, l.y1.baseVal.value), to: place(l, l.x2.baseVal.value, l.y2.baseVal.value), arm: l.matches(".funnel-arm"), plain: !l.classList.length }));
  const flat = segments.filter(l => l.from[1] === l.to[1] && Math.abs(l.to[0] - l.from[0]) > 0.3).map(l => ({ y: l.from[1], at: [l.from[0], l.to[0]].sort((a, b) => a - b) }));
  const upright = segments.filter(l => l.from[0] === l.to[0] && l.from[1] !== l.to[1]).map(l => ({ y: (l.from[1] + l.to[1]) / 2, at: [l.from[0]], h: Math.abs(l.to[1] - l.from[1]) }));
  const pathPoints = p => [...p.getAttribute("d").matchAll(/-?[\d.]+(?:e[-+]?\d+)?/g)].map(Number).reduce((list, v, i) => (i % 2 ? list.at(-1).push(v) : list.push([v]), list), []);
  const agree = (a, b) => a.length === b.length && a.every((v, i) => !off(v, b[i]));
  const compare = (what, found, wanted) => {
    const missing = wanted.find(w => !found.some(f => agree(f, w))), extra = found.find(f => !wanted.some(w => agree(f, w))), show = list => list?.map(v => Math.round(v - edges[0])).join(" to ");
    if (missing || extra) say(`${what}: ${missing ? `must be at ${show(missing)} px` : ""}${missing && extra ? ", " : ""}${extra ? `is at ${show(extra)} px` : ""}`);
  };

  if (where.upright) {
    const zero = where.reference ? px(0) : NaN, lines = upright.filter(l => l.h >= 15).map(l => l.at);
    const wanted = [...where.upright.filter(Number.isFinite).map(v => [px(v)]), ...(zero > edges[0] + 1 && zero < edges[1] - 1 ? [[zero]] : [])];
    const allowed = [...(where.rules ? edges.map(e => [e]) : []), ...(Number.isFinite(zero) ? [[zero]] : [])];
    compare("vertical lines", lines.filter(l => !allowed.some(a => agree(l, a)) || wanted.some(w => agree(l, w))), wanted);
  }
  if (where.arms !== undefined) {
    const seMax = Math.max(...where.at.map(p => p[2]));
    compare("sides of the funnel", segments.filter(l => l.arm).map(l => [...l.from, ...l.to]), [-1, 1].map(side => [px(where.arms), py(0), px(where.arms + side * (where.z ?? 1.959964) * seMax), py(seMax)]));
  }
  if (where.level !== undefined) compare("horizontal line", flat.map(l => [l.y]), [[py(where.level)]]);
  if (where.dots) compare("dots", inPlot("circle").map(c => place(c, c.cx.baseVal.value, c.cy.baseVal.value)), where.dots.map(([u, v]) => [px(u), py(v)]));
  if (where.shaded) compare("shaded part", inPlot('path[fill-opacity="0.2"], rect[fill-opacity="0.1"]').map(e => e.getBoundingClientRect()).map(r => [r.left, r.right]), [where.shaded.map(px)]);
  for (const [what, points, drawn] of [["curve", where.curve, where.curve && inPlot('path[fill="none"]:not(.domain)').flatMap(p => pathPoints(p).map(([u, v]) => place(p, u, v)))],
    ["subsets", svg.querySelector("image") ? null : where.cloud, where.cloud && inPlot("circle").map(c => [c.cx.baseVal.value, c.cy.baseVal.value])]]) {
    if (!points) continue;
    const m = what === "subsets" ? svg.querySelector("circle").getScreenCTM() : { a: 1, d: 1, e: 0, f: 0 };          // one for all: there can be thousands
    const wrong = points.filter(([u, v], i) => off(m.a * (drawn[i]?.[0] ?? NaN) + m.e, px(u)) || off(m.d * (drawn[i]?.[1] ?? NaN) + m.f, py(v))).length;
    if (wrong || drawn.length !== points.length) say(`${what}: ${wrong} of ${points.length} points are not at their numbers (${drawn.length} are drawn)`);
  }
  if (where.traces) {
    // Can it be seen? A band by its fill, a line by its stroke
    const strength = colour => colour === "none" ? 0 : +(colour.match(/^rgba.*, ([\d.]+)\)$|\/ ([\d.]+)\)$/)?.slice(1).find(Boolean) ?? 1);
    const visible = (el, paint) => {
      const own = getComputedStyle(el);
      let seen = strength(own[paint]) * own[`${paint}Opacity`] * (paint === "fill" || parseFloat(own.strokeWidth) >= 0.5) * (own.visibility === "visible");
      for (let e = el; e !== svg.parentNode; e = e.parentNode) { const { opacity, display } = getComputedStyle(e); seen *= display === "none" ? 0 : opacity; }
      return seen > 0.05;
    };
    // The corners of its clip rectangle: that of this drawing, because the other plots of the sheet have the same ids
    const clip = el => {
      const id = el.closest("[clip-path]")?.getAttribute("clip-path").match(/#([^)"]+)/)?.[1], r = id && svg.querySelector(`[id="${id}"] rect`);
      if (!r) return id ? [[NaN, NaN], [NaN, NaN]] : [[-Infinity, -Infinity], [Infinity, Infinity]];
      const [x, y, w, h] = ["x", "y", "width", "height"].map(k => r[k].baseVal.value);
      return [place(el, x, y), place(el, x + w, y + h)];
    };
    // The line in the legend before this text, and what must be the same as in the plot
    const keyOf = text => {
      let e = [...svg.querySelectorAll(".legend-text")].find(t => t.textContent === text)?.previousElementSibling;
      while (e && !e.matches("line, .legend-text")) e = e.previousElementSibling;
      return e?.matches("line.legend-key") ? e : null;
    };
    const look = el => { const { stroke, strokeDasharray } = getComputedStyle(el); return `${stroke}, dashes ${strokeDasharray}`; };

    const HALF = devicePixelRatio > 1 ? 0 : 0.5;                                           // d3 draws an axis and its ticks so many px to the right and down, to make them sharp
    // Where a line crosses the place u of one axis (i: 0 for x, 1 for y), as places on the other axis: one for a line, two for the outline of a band
    const crossings = (points, i, u) => points.slice(1).flatMap((q, j) => { const p = points[j]; return (p[i] <= u) === (q[i] <= u) ? [] : [p[1 - i] + (u - p[i]) / (q[i] - p[i]) * (q[1 - i] - p[1 - i])]; }).sort((a, b) => a - b);
    const drawn = [...segments.filter(l => l.plain).map(l => ({ el: l.el, at: [l.from, l.to] })),
      ...inPlot('path[fill="none"]:not(.domain):not([transform])').map(p => ({ el: p, at: pathPoints(p).map(([u, v]) => place(p, u, v)) })),
      ...(where.traces.some(t => t.at[0].length > 2) ? inPlot('path[stroke="none"][clip-path]').filter(p => !/[hv]/.test(p.getAttribute("d"))).map(p => ({ el: p, at: [...pathPoints(p), pathPoints(p)[0]].map(([u, v]) => place(p, u, v)) })) : []),
    ].filter(({ at }) => at.some(p => p[1] > sides[0] - 1) && at.some(p => p[0] < edges[1] - 1));   // not the keys of a legend, nor the right axis of the radial plot
    const wanted = where.traces.map(({ name, key, along = "x", at, ends }) => {
      const i = along === "y" ? 1 : 0, [on, to] = (i ? [py, px] : [px, py]).map(axis => v => axis(v) - HALF);
      return { name, key, i, at: at.map(([u, ...v]) => [on(u), v.map(to).sort((a, b) => a - b)]), ends: ends ? ends.map(on) : (i ? sides : edges).map(v => v - HALF) };
    });
    // The greatest distance in px between a line and the numbers, at the places and at its ends
    const distance = (points, { i, at, ends }) => {
      const us = points.map(p => p[i]), beyond = [Math.min(...us), Math.max(...us)].map((u, j) => Math.abs(u - ends[j]));
      return Math.max(...beyond, ...at.flatMap(([u, vs]) => { const found = crossings(points, i, u); return found.length === vs.length ? found.map((v, j) => Math.abs(v - vs[j])) : [Infinity]; }));
    };
    for (const line of wanted) {
      const { el, by } = drawn.map(d => ({ el: d.el, by: distance(d.at, line) })).reduce((a, b) => b.by < a.by ? b : a, { by: Infinity }), wrong = text => say(`line "${line.name}": ${text}`);
      if (!(by < 1)) { wrong(by === Infinity ? "not there" : `${by.toFixed(1)} px from its numbers`); continue; }
      if (!visible(el, line.at[0][1].length > 1 ? "fill" : "stroke")) wrong("it cannot be seen");
      const [from, to] = clip(el), within = (v, a, b) => v >= a - 1 && v <= b + 1, places = line.at.flatMap(([u, vs]) => vs.map(v => line.i ? [v, u] : [u, v]));
      if (!places.every(([u, v]) => within(u, ...edges) && within(v, ...sides))) wrong("outside the plot, so it cannot be seen");
      if (!places.every(([u, v]) => within(u, from[0], to[0]) && within(v, from[1], to[1]))) wrong("cut off by its clip path");
      if (!line.key) continue;
      const key = keyOf(line.key);
      if (!key) wrong(`"${line.key}" is not in the legend`);
      else if (look(key) !== look(el)) wrong(`${look(el)}, but in the legend ${look(key)}`);
    }
    if (drawn.length !== wanted.length) say(`${drawn.length} lines and bands instead of ${wanted.length}`);
  }

  if (where.right) {
    // The right edge is at u on the x axis; the line from the origin with the effect θ is there at θu
    const u = (edges[1] - px(0)) / (px(1) - px(0)), HALF = devicePixelRatio > 1 ? 0 : 0.5;
    const labels = [...svg.querySelectorAll("text.tick-label")], wanted = labels.map(t => [py(where.right(parseFloat(t.textContent.replace("−", "-").replace(/,/g, ""))) * u) - HALF]);
    if (labels.length < 2) say(`${labels.length} ticks on the right axis`);
    compare("ticks of the right axis", flat.filter(l => !off(l.at[0], edges[1] - HALF) && l.at[1] - l.at[0] < 6).map(l => [l.y]), wanted);
    compare("numbers of the right axis", labels.map(t => [place(t, t.x.baseVal[0].value, t.y.baseVal[0].value - 4)[1]]), wanted);
  }

  if (!where.rows) return;
  const [least, most] = where.possible, beyond = v => v < least || v > most || Math.abs(v) === Infinity, clamp = v => beyond(v) ? edges[v > most || v === Infinity ? 1 : 0] : px(v);
  const names = [...svg.querySelectorAll(svg.querySelector(".net-name") ? ".net-name" : "text")].map(t => ({ text: (t.querySelector("title")?.textContent ?? t.textContent).trim(), box: t.getBoundingClientRect() })).map(({ text, box }) => ({ text, y: (box.top + box.bottom) / 2 })).sort((a, b) => a.y - b.y);
  const circles = inPlot("circle").map(c => place(c, c.cx.baseVal.value, c.cy.baseVal.value)), symbols = inPlot("path[transform]").map(p => place(p, 0, 0));
  const boxes = inPlot("rect").filter(r => r.getAttribute("fill") !== "transparent").map(r => ({ r: r.getBoundingClientRect(), band: r.hasAttribute("opacity") }));
  const marks = [...circles, ...symbols, ...boxes.filter(b => b.r.width < 15 && b.r.height < 15).map(b => [(b.r.left + b.r.right) / 2, (b.r.top + b.r.bottom) / 2])].map(([u, v]) => ({ y: v, at: [u] }));
  const bands = boxes.filter(b => b.band).map(({ r }) => ({ y: (r.top + r.bottom) / 2, at: [r.left, r.right] }));
  const polygons = inPlot("polygon").map(p => { const at = [...p.points].map(q => place(p, q.x, q.y)), xs = at.map(q => q[0]), ys = at.map(q => q[1]), top = Math.min(...ys);
    return { y: (top + Math.max(...ys)) / 2, apex: at.find(q => q[1] === top)[0], left: Math.min(...xs), right: Math.max(...xs) }; });
  const arrows = inPlot(".open-end").map(p => { const [tip, back] = pathPoints(p).map(([u, v]) => place(p, u, v)); return { y: tip[1], at: [tip[0], back[0]] }; });
  // A name that is cut off ends with "…", and keeps the dagger after that
  const DAGGER = / †$/, cut = (text, name) => { const [t, n] = [text, name].map(s => s.replace(DAGGER, ""));
    return DAGGER.test(text) === DAGGER.test(name) && t.endsWith("…") && n.startsWith(t.slice(0, -1).trimEnd()); };
  const used = new Set();
  let before = null;
  for (const row of where.rows) {
    const name = row.again ? before : row.name && names.find(n => !used.has(n) && (n.text === row.name || (row.below && n.text.startsWith(row.name)) || cut(n.text, row.name)));
    if (row.name && !name) { say(`${row.name}: no such row`); continue; }
    if (row.name && !row.again && before && name.y < before.y) say(`${row.name}: not in its place in the order`);
    used.add(name);
    before = name || null;
    const what = row.name ?? "pooled result", height = row.name ? name.y - (row.below ?? 0) + (row.offset ?? 0) : polygons[0]?.y ?? NaN, here = list => list.filter(e => Math.abs(e.y - height) < 5), at = list => here(list).map(e => e.at);
    const spans = (row.bands ?? row.lines ?? []), limits = spans.flat();
    if (row.lines) compare(`${what}, interval`, at(flat), row.lines.map(l => l.map(clamp)).filter(([a, b]) => Math.abs(b - a) > 0.3));
    if (row.bands) compare(`${what}, bands`, at(bands), row.bands.map(l => l.map(clamp)).filter(([a, b]) => Math.abs(b - a) > 0.3));
    if (row.ticks) compare(`${what}, end ticks`, here(upright.filter(l => l.h < 15)).map(l => l.at), (Array.isArray(row.ticks) ? row.ticks : limits).filter(v => !beyond(v)).map(v => [px(v)]));
    if (row.marks) compare(`${what}, estimate`, at(marks), row.marks.map(v => [px(v)]));
    if (row.diamond) compare(`${what}, diamond`, here(polygons).map(p => [p.apex, p.left, p.right]), Number.isFinite(row.diamond[0]) ? [row.diamond.map((v, i) => i ? clamp(v) : px(v))] : []);
    if (row.apex !== undefined) compare(`${what}, estimate`, here(polygons).map(p => [p.apex]), [[px(row.apex)]]);
    const far = [...new Set([...limits, ...(row.diamond ?? []).slice(1)])].filter(beyond).map(v => { const side = v > most || v === Infinity ? 1 : -1; return [clamp(v), clamp(v) - 8 * side]; });
    compare(`${what}, arrows`, at(arrows), far);
    for (const [v, end] of [[least, 0], [most, 1]]) if (Number.isFinite(v) && far.some(([tip]) => tip === edges[end]) && off(edges[end], px(v))) say(`${what}: the axis does not end at the last possible value`);
  }
}

// The network graph against its numbers: circles in their order, area and width in proportion, each line between its two circles, and nothing over a name or a number
function checkGraph(svg, { nodes, pairs }, say) {
  const box = el => el.getBoundingClientRect(), k = svg.getScreenCTM().a, place = (el, x, y) => { const m = el.getScreenCTM(); return [m.a * x + m.e, m.d * y + m.f]; };
  const circles = [...svg.querySelectorAll(".net-node")].map(c => { const [x, y] = place(c, c.cx.baseVal.value, c.cy.baseVal.value); return { x, y, r: k * c.r.baseVal.value }; });
  const lineOf = l => { const [x1, y1] = place(l, l.x1.baseVal.value, l.y1.baseVal.value), [x2, y2] = place(l, l.x2.baseVal.value, l.y2.baseVal.value); return { x1, y1, x2, y2, w: k * parseFloat(getComputedStyle(l).strokeWidth) }; };
  const lines = [...svg.querySelectorAll(".net-line")].map(lineOf), leaders = [...svg.querySelectorAll(".net-leader")].map(lineOf), names = [...svg.querySelectorAll(".net-name")];
  if (circles.length !== nodes.length || names.length !== nodes.length || lines.length !== pairs.length) return say(`${circles.length} circles, ${names.length} names, ${lines.length} lines; must be ${nodes.length}, ${nodes.length}, ${pairs.length}`);
  // How far a point is from a line, and a box from a circle or a line
  const toLine = (x, y, l) => { const [dx, dy] = [l.x2 - l.x1, l.y2 - l.y1], f = Math.max(0, Math.min(1, ((x - l.x1) * dx + (y - l.y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - l.x1 - f * dx, y - l.y1 - f * dy) - l.w / 2; };
  const toCircle = (b, c) => Math.hypot(c.x - Math.max(b.left, Math.min(b.right, c.x)), c.y - Math.max(b.top, Math.min(b.bottom, c.y))) - c.r;
  const grid = b => Array.from({ length: Math.ceil((b.right - b.left) / 2) + 1 }, (_, i) => Array.from({ length: 6 }, (_, j) => [Math.min(b.right, b.left + 2 * i), b.top + j * (b.bottom - b.top) / 5])).flat();
  const over = (b, l) => grid(b).some(([x, y]) => toLine(x, y, l) < 0);
  const inner = t => { const at = corners(t), xs = at.map(p => p[0]), ys = at.map(p => p[1]); return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }; };

  const cx = circles.reduce((s, c) => s + c.x, 0) / circles.length, cy = circles.reduce((s, c) => s + c.y, 0) / circles.length, step = 2 * Math.PI / nodes.length, R = cy - circles[0].y;
  nodes.forEach(({ name, size }, i) => {
    const text = names.find(t => t.textContent === name), c = circles[i];
    if (!text) return say(`${name}: no such name`);
    if (Math.hypot(c.x - cx - R * Math.sin(i * step), c.y - cy + R * Math.cos(i * step)) > 1) say(`${name}: not in its place on the circle`);
    const b = inner(text), all = box(text), near = circles.map(o => toCircle(all, o)), leader = leaders.find(l => Math.abs(Math.hypot(l.x1 - c.x, l.y1 - c.y) - c.r) < 1 && l.x2 > all.left - 3 && l.x2 < all.right + 3 && l.y2 > all.top - 3 && l.y2 < all.bottom + 3);
    if (!leader && !(near[i] < 12 * k && near.every((d, j) => j === i || d > near[i]))) say(`${name}: the name does not stand at its circle`);
    if (circles.some(o => toCircle(b, o) < 0)) say(`${name}: a circle covers the name`);
    if ([...lines, ...leaders.filter(l => l !== leader)].some(l => over(b, l))) say(`${name}: a line covers the name`);
    const label = [...svg.querySelectorAll("circle[aria-label]")].map(e => e.getAttribute("aria-label")).filter(t => t.startsWith(`${name}: `) && t.includes(` ${nodes[i].k} stud`));
    if (label.length !== 1) say(`${name}: ${label.length} points with this name and number of studies`);
    const largest = nodes.reduce((a, n, j) => n.size > nodes[a].size ? j : a, 0), want = circles[largest].r * Math.sqrt(size / nodes[largest].size);
    if (Math.abs(c.r - Math.max(want, 3 * k)) > 0.02) say(`${name}: a radius of ${c.r} px, not ${want}`);
  });
  const at = name => circles[nodes.findIndex(n => n.name === name)], widest = Math.max(...pairs.map(p => p[2])), widestDrawn = Math.max(...lines.map(l => l.w));
  const wanted = pairs.map(([a, b, n]) => {
    const [p, q] = [at(a), at(b)], ends = (l, u, v) => Math.hypot(l.x1 - u.x, l.y1 - u.y) + Math.hypot(l.x2 - v.x, l.y2 - v.y) < 1, line = lines.find(l => ends(l, p, q) || ends(l, q, p));
    if (!line) say(`no line between ${a} and ${b}`);
    else if (Math.abs(line.w - Math.max(widestDrawn * n / widest, 0.8 * k)) > 0.02) say(`${a} and ${b}: a line of ${line.w} px for ${n} of ${widest} studies, the widest has ${widestDrawn}`);
    if (![...svg.querySelectorAll("line[aria-label]")].some(e => [`${a} vs ${b}: ${n} stud`, `${b} vs ${a}: ${n} stud`].some(t => e.getAttribute("aria-label").startsWith(t)))) say(`${a} and ${b}: no point with ${n} studies`);
    return { line, n };
  });
  if (circles.some((c, i) => circles.slice(0, i).some(o => Math.hypot(o.x - c.x, o.y - c.y) < o.r + c.r))) say("two circles touch");
  const counts = [...svg.querySelectorAll(".net-count")];
  if (counts.length && counts.length !== lines.length) say(`${counts.length} numbers on ${lines.length} lines`);
  if (!counts.length && nodes.length < 5) say("no numbers on the lines");
  for (const t of counts) {
    const b = inner(t), [x, y] = [(b.left + b.right) / 2, (b.top + b.bottom) / 2], own = wanted.filter(({ line }) => line && toLine(x, y, line) < 1.5 - line.w / 2);
    if (own.length !== 1 || String(own[0].n) !== t.textContent) { say(`the number ${t.textContent} is on ${own.length} lines${own.length ? ` with ${own.map(o => o.n)} studies` : ""}`); continue; }
    if (lines.some(l => l !== own[0].line && over(b, l)) || circles.some(c => toCircle(b, c) < 0)) say(`something covers the number ${t.textContent}`);
  }
}

// The rankogram against its numbers: a panel for each treatment with its whole name above it, and a bar for each rank as high as its probability, from the 0% of the axis of its row
function checkRanks(svg, { t, panels }, say) {
  const box = el => el.getBoundingClientRect(), middle = el => { const r = box(el); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
  const drawn = [...svg.querySelectorAll(".rank-panel")], columns = Math.min(4, t), scale = svg.getScreenCTM().a;
  if (drawn.length !== panels.length) return say(`${drawn.length} panels, not ${panels.length}`);
  // The ticks of an axis: [text, place]
  const ticksOf = axis => [...axis.parentNode.querySelectorAll(".tick")].map(tick => [tick.textContent, middle(tick.querySelector("line"))]);
  const bars = drawn.flatMap(g => [...g.querySelectorAll(".rank-bar")].map(box));
  let level;                                                                               // the 0% and 100% of the row
  panels.forEach(({ name, p }, i) => {
    const g = drawn[i], [rankAxis, shareAxis] = [...g.querySelectorAll(".domain")], text = g.querySelector(".net-name"), own = [...g.querySelectorAll(".rank-bar")];
    if (text.textContent !== name) say(`panel ${i + 1} is "${text.textContent}", not "${name}"`);
    if (i % columns === 0) {
      const ticks = shareAxis ? ticksOf(shareAxis) : [];
      if (ticks.map(k => k[0]).join() !== "0%,25%,50%,75%,100%") return say(`${name}: no axis from 0 to 100%`);
      level = [ticks[0][1][1], ticks.at(-1)[1][1]];
    } else if (shareAxis) say(`${name}: a second axis in its row`);
    const [zero, full] = level, height = zero - full, plot = box(rankAxis);
    if (!(height > 60 * scale)) say(`${name}: ${height} px for the bars`);
    if (own.length !== t) return say(`${name}: ${own.length} bars, not ${t}`);
    const named = box(text);
    if (named.bottom > full + 1 || Math.abs((named.left + named.right) / 2 - (plot.left + plot.right) / 2) > 2) say(`${name}: the name is not above its panel`);
    if (bars.some(b => b.height > 0 && b.left < named.right && named.left < b.right && b.top < named.bottom && named.top < b.bottom)) say(`${name}: a bar covers the name`);
    const band = (plot.right - plot.left) / t;
    own.forEach((bar, r) => {
      const b = box(bar), style = getComputedStyle(bar);
      // The axis lines stand half a px lower than the bars, to be sharp
      if (Math.abs(b.height - p[r] * height) > 0.05 || Math.abs(b.bottom - zero) > scale) say(`${name}, rank ${r + 1}: a bar of ${b.height} px from ${b.bottom - zero} px, not ${p[r] * height} px`);
      if (Math.abs((b.left + b.right) / 2 - plot.left - (r + 0.5) * band) > 1 || b.width > band || b.width < 0.5 * Math.min(band, 36 * scale)) say(`${name}, rank ${r + 1}: the bar is not in its place`);
      if (style.fill === "none" || +style.fillOpacity < 0.5 || /rgba\(.*, 0\)/.test(style.fill)) say(`${name}, rank ${r + 1}: the bar cannot be seen`);
    });
    const ticks = ticksOf(rankAxis), numbers = ticks.map(k => +k[0]);
    if (numbers[0] !== 1 || numbers.at(-1) !== t || numbers.some((v, j) => j && v <= numbers[j - 1]) || ticks.some(([label, [x]]) => Math.abs(x - middle(own[+label - 1])[0]) > 1)) say(`${name}: ticks ${numbers.join(" ")}`);
    const labels = [...g.querySelectorAll(".rank-hit")].map(h => h.getAttribute("aria-label"));
    if (labels.length !== t || !labels.every((label, r) => label.startsWith(`${name}, rank ${r + 1} of ${t}: `))) say(`${name}: its points`);
  });
}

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

    if (expected.get(svg)?.ranks) { checkRanks(svg, expected.get(svg).ranks, say); continue; }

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

    if (expected.get(svg)?.graph) { checkGraph(svg, expected.get(svg).graph, say); continue; }

    // Ticks and points against the numbers. Between the first and the last tick an axis is even on the analysis scale
    const where = expected.get(svg);
    if (where && !axes.length) { if (where.at?.length || where.bins?.k || where.rows?.length || where.curve) say("nothing is drawn"); continue; }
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
      if (where.onlyThese && marks.length !== where.at.length) say(`${marks.length} points, not ${where.at.length}`);
    }
    if (where?.bins) {
      const bars = [...svg.querySelectorAll(".pcurve-bar")].map(b => b.getBoundingClientRect()), { bins, expected33, k } = where.bins, zero = py(0);
      const curve = svg.querySelector("polyline"), m = curve?.getScreenCTM();
      if (bars.length ? bins.some((b, i) => off(bars[i].top, py(b.count / k)) || off(bars[i].bottom, zero) || off(middle(bars[i])[0], middle(x.ticks[i].box)[0])) : k > 0) say("the bars are not as high as the shares");
      if (curve && expected33.some((v, i) => off(m.f + m.d * curve.points[i].y, py(v)))) say("the 33% curve is not at its values");
    }
    if (where?.x && x) checkShapes(svg, where, { px, py, edges: [x.line.left, x.line.right], sides: y && [y.line.top, y.line.bottom], say, off });
    if (y && y.line.height < 150) say(`${Math.round(y.line.height)} px left for the plot`);
  }
  return problems;
}
