// =============================================================================
// crosscheck-glmm-reg.mjs — the part of run-crosscheck.mjs for meta-regression with a GLMM: the fit, glmmRegression(), and the whole result,
// metaRegression(…, "GLMM"), vs js/tests/crosscheck_glmm_reg.json, written by scripts/crosscheck_glmm_reg.R (its `about` explains the fields)
//
// Two references for every fit, as in crosscheck-glmm.mjs: `metafor`, compared unless the file says `use: "ml"`, and `ml`, the highest point of the same
// likelihood found in R. The tolerances for both are in the file. Also: data with an infinite coefficient or without a maximum; a model with an
// intercept only against glmm(); the order of the studies and the units of the moderators.
//
// Known differences:
//   p-values with the normal distribution   normalCDF() is exact to about 1e-7 only
// =============================================================================
import { readFileSync } from "node:fs";
import { compute, glmm } from "../../stats/analysis.js";
import { buildDesignMatrix, metaRegression, testContrast } from "../../stats/regression.js";
import { select } from "../../stats/glmm-core.js";
import { glmmRegression } from "../../stats/glmm-regression.js";

// Data on which a simpler search stops: means of −1000 and less for the studies without events; a likelihood that overflows between two values of τ; and
// precise studies that agree with a few others that do not, so that τ = 0 is a maximum too, but a lower one (log-likelihood −65.465 and −48.659).
// Reference: maximise() of scripts/crosscheck_glmm_reg.R, not in the file. For the first, with τ² = 0, also glm(family = poisson) in R: the same to 9 digits
const HARD = [
  { name: "steep spline", type: "IR", data: { x: [0, 349, 7, 0, 0, 1748], t: [51, 107, 20, 167, 67, 221] }, mods: { year: [1996, 1979, 1975, 1991, 2018, 1976] }, transform: "rcs3",
    ml: { beta: [-6218.531409421, 3.148091942935, -0.2416397098432], se: [754.9783198876, 0.3820765134189, 0.02688332301768], tau2: 0, ll: -10.40260357422 } },
  { name: "quadratic, counts from 0 to 7980", type: "IR", data: { x: [32, 7980, 897, 9, 0, 3], t: [34, 360, 120, 47, 31, 30] }, mods: { dose: [4, 5, 11, 11, 33, 23] }, transform: "poly2",
    ml: { beta: [1.296690793204629, 0.035939708948122, -0.009336085972505], se: [2.392653682863507, 0.405288016686481, 0.013412067259146], tau2: 2.493905405337526, ll: -32.05993433307971 } },
  { name: "two maxima", type: "PLO", data: { x: [5028, 8978, 7471, 4332, 3474, 1, 1, 50], n: [24000, 36000, 29000, 18000, 14000, 34, 24, 80] }, mods: { dose: [1, 6, 7, 5, 7, 9, 1, 8] }, transform: "linear",
    ml: { beta: [-1.84325290569, 0.102881609407], se: [0.737110228651, 0.118341666389], tau2: 0.701657117569, ll: -56.7711989752 } },
  { name: "two maxima, close in height", type: "IRR", data: { x1: [3785, 9050, 12474, 3820, 4375, 7, 1, 66], t1: [13000, 33000, 42000, 14000, 17000, 77, 29, 66], x2: [2629, 6550, 8489, 2707, 3370, 15, 3, 12], t2: [13000, 33000, 42000, 14000, 17000, 77, 29, 66] },
    mods: { dose: [3, 2, 4, 2, 1, 7, 4, 1] }, transform: "linear",
    ml: { beta: [0.935911424792, -0.216819933154], se: [0.294121159048, 0.0991014756388], tau2: 0.120038665151, ll: -48.2115943379 } },
].map(r => ({ ...r, moderators: Object.keys(r.mods).map(key => ({ key, type: "continuous", transform: r.transform })), interactions: [] }));
// One person per study: the likelihood hardly depends on τ. In R (total() and farthest() of the same script) the highest log-likelihood over β rises from −2.86409 at τ = 0 to
// −2.86299 at τ = 4.3 and −2.862960239 at τ = 100, and its limit is −2.862960238574, which is also that of glm(family = binomial("probit")). So there is no maximum
const FLAT = { name: "one person per study", type: "PLO", data: { x: [1, 1, 1, 1, 1, 1, 0], n: [1, 1, 1, 1, 1, 1, 1] }, mods: { dose: [4, 1, 1, 6, 38, 1, 7] }, moderators: [{ key: "dose", type: "continuous" }], interactions: [] };
// Infinite coefficients that rounding errors can hide, also without R: the reason is given here. In the first, the conditions for the uncentred year and its interaction are almost the same for studies
// of a group; there d = the dummy of group b is a direction. In the second, 3 × 0.1 and 0.3 are not the same number, but the studies with events are on one line, size = 3 × dose
const HIDDEN = [
  { name: "year and group", type: "PLO", data: { x: [27, 4, 7, 6, 0, 0, 0, 0, 0, 12, 6, 0], n: [27, 4, 7, 6, 15, 7, 23, 9, 8, 12, 6, 17] },
    mods: { year: [1966, 2014, 1972, 1953, 2008, 2014, 1982, 2022, 2020, 1955, 1948, 2003], group: [..."aaaaababbaaa"] }, end: [1, 1, 1, 1, -1, -1, -1, -1, -1, 1, 1, -1],
    moderators: [{ key: "year", type: "continuous" }, { key: "group", type: "categorical" }], interactions: [{ name: "both", termA: "year", termB: "group" }], infinite: ["group:b", "year×group:b"] },
  { name: "studies on a line", type: "PLO", data: { x: [3, 5, 2, 6, 0, 0], n: [20, 30, 25, 40, 20, 30] }, mods: { dose: [0.1, 0.2, 0.3, 0.7, 0.2, 0.4], size: [0.3, 0.6, 0.9, 2.1, 0.9, 1.9] }, end: [0, 0, 0, 0, -1, -1],
    moderators: ["dose", "size"].map(key => ({ key, type: "continuous" })), interactions: [], infinite: ["dose", "size"] },
  // In the third, the studies with events have a dose of at most 1.8. The third nonlinear column is 0 up to the third knot (5.2) and positive after it, so it is 0 for all of them
  { name: "events in one corner of a spline", type: "IR", data: { x: [0, 0, 0, 2, 0, 0, 7, 0, 5, 5, 0, 0, 0, 0, 0, 5, 5, 0], t: [17, 57, 18, 30, 59, 21, 53, 14, 30, 26, 58, 46, 21, 44, 48, 54, 33, 31] },
    mods: { dose: [5.5, 7.8, null, 1.8, 5.2, 7, 1.4, 5.1, 0.6, 0.7, 4.6, 8.3, 8.9, null, 5.6, 0.5, null, 7.5] }, end: [-1, -1, 0, -1, -1, 0, -1, 0, 0, -1, -1, -1, -1, 0, -1],
    moderators: [{ key: "dose", type: "continuous", transform: "rcs5" }], interactions: [], infinite: ["dose_rcs3"] },
  // In the fourth, the studies with some events have three different doses only. In exact fractions (Python): with d = (16.65232275, −6.28785, 157/377, −534/377, 1), x′d is 0 for them and for
  // dose 4 (in the app 3e-10 of the largest), and 10.4, 9.1, 2.4, 0.73, 0.34, 0.064 and 0.008 for the others, which have no events
  { name: "events at three doses of a spline", type: "PLO", data: { x: [4, 7, 0, 2, 0, 0, 0, 2, 0, 4, 0, 0, 4, 0], n: [11, 37, 46, 13, 18, 36, 42, 26, 52, 21, 16, 19, 15, 30] },
    mods: { dose: [6.5, 6.4, 3.6, 9.3, 1.2, 2.9, 3.1, 6.4, 4, 6.5, 1, 2.4, 8.8, 3.4] }, end: [0, 0, -1, 0, -1, -1, -1, 0, -1, 0, -1, -1, 0, -1],
    moderators: [{ key: "dose", type: "continuous", transform: "rcs5" }], interactions: [], infinite: ["dose", "dose_rcs1", "dose_rcs2", "dose_rcs3"] },
];

// Quantiles for 90% and 99% intervals, from R: qnorm(c(.95, .995)), and qt() of the same for 1, 2, … df
const QUANTILES = {
  0.1:  { z: 1.6448536269515, t: [6.313751514675, 2.9199855803537, 2.3533634348018, 2.1318467863266, 2.015048373333, 1.9431802805153, 1.89457860509, 1.8595480375309, 1.8331129326562, 1.8124611228117, 1.795884818704, 1.7822875556493, 1.7709333959869, 1.7613101357749, 1.7530503556926, 1.7458836762762] },
  0.01: { z: 2.5758293035489, t: [63.656741162872, 9.9248432009183, 5.8409093097334, 4.60409487135, 4.0321429835552, 3.7074280213248, 3.4994832973505, 3.3553873313334, 3.2498355415921, 3.169272672617, 3.1058065155393, 3.0545395893929, 3.0122758387166, 2.9768427343708, 2.9467128834752, 2.9207816224251] },
};
// The model has an estimate (τ² = 0), but neither the one without the dose nor the one without moderators has a maximum. In R (integrate() and optim()) their
// highest log-likelihood rises with τ, from −13.4 and −14.0 at 0 to −3.872 and −4.1883 at τ = 300, towards −3.862264 and −4.187887, the limits given by
// glm(family = binomial("probit")). ll, lrt and p of the size: glm(family = binomial) in R, because τ² = 0 with and without it
const NOTHING_TO_COMPARE = { type: "IRR", data: { x1: [1, 4, 0, 0, 7, 3, 2], t1: [390, 2891, 938, 45, 151, 2516, 68], x2: [0, 0, 3, 3, 0, 0, 0], t2: [103, 31, 96, 5578, 66, 99, 590] },
  mods: { dose: [5, 1, 1, 8, 6, 3, 9], size: [5, 6, 5, 4, 6, 6, 3] }, moderators: ["dose", "size"].map(key => ({ key, type: "continuous" })), interactions: [], ll: -2.42076259276, lrt: 2.96248631602, lrtP: 0.0852168103123 };

// A spline in each of two groups, for a dose far from 0. With counts x: τ² = 0, so QM is from glm(family = binomial) in R, for the dose as it is here and scaled
// columns; of all terms, the dose and the interaction. With `other` counts: typical variance, from rma(method = "FE")$vt, with the same columns
const FAR = { type: "PLO", dose: [0, 4, 7, 11, 15, 18, 22, 26, 29, 33, 38, 41, 45, 49], group: [..."01010011010101"], n: [60, 80, 50, 90, 70, 60, 80, 120, 70, 60, 90, 50, 80, 70],
  x: [12, 20, 14, 33, 27, 24, 30, 40, 26, 17, 28, 12, 17, 16], QM: 17.769236896281, dose_QM: 12.071300012275, both_QM: 1.800097865532,
  other: [12, 40, 8, 33, 40, 14, 30, 80, 16, 37, 28, 22, 37, 16], vt: 0.06481325075505,
  moderators: [{ key: "dose", type: "continuous", transform: "rcs3" }, { key: "group", type: "categorical" }], interactions: [{ name: "both", termA: "dose", termB: "group" }] };
// diag(solve(cor(X[, -1]))) in R, with X from the file
const VIF = [
  ["OR", "bcg, latitude and allocation", [1.0458453182, 2.1528498658, 2.0873358937]],
  ["OR", "random, categorical, no information, missing", [1.2727272727, 1.2727272727]],
  ["OR", "random, restricted cubic spline", [7.5674151513, 7.5674151513]],
  ["OR", "tau2 = 0", [1.018907563, 1.018907563]],
  ["IRR", "random, interaction", [1.7109231027, 6.9545074113, 8.6252227741]],
  ["IRR", "random, quadratic year, no information, missing", [1.006670007, 1.006670007]],
  ["IRR", "random, continuous and categorical, rare", [1.4061083943, 1.4068150209, 1.8424783526]],
  ["IRR", "k = p + 2", [1.0043380184, 1.0043380184]],
  ["PLO", "random, continuous and categorical", [1.0390840500, 1.3124017617, 1.3507968250]],
  ["PLO", "random, restricted cubic spline", [10.113185624, 10.113185624]],
  ["PLO", "two categorical, missing", [1.2000000000, 1.4000000000, 1.5333333333, 1.3333333333]],
  ["IR", "random, quadratic", [18.874357533, 18.874357533]],
  ["IR", "random, interaction of two groups", [1.9911111111, 1.9911111111, 3.2755555556]],
  ["IR", "tau2 = 0", [1.0222772277, 1.0222772277]],
  ["IR", "k = p + 1", [1.3461538462, 1.3461538462]],
  ["IR", "nearly separated, two moderators", [1.0405405405, 1.0405405405]],
  ["PLO", "missing values that would change the levels and knots", [6.2804595563, 6.4099614207, 1.0765873043]],
  ["IRR", "missing values that would change the levels and centre", [1.0322353144, 1.0200458816, 1.0503906681]],
];

const column = (cols, i) => Object.fromEntries(Object.entries(cols).map(([key, v]) => [key, v[i]]));
// A missing value is NaN or "" in the app
const studies = r => Object.values(r.data)[0].map((_, i) => ({ ...compute(column(r.data, i), r.type),
  mods: Object.fromEntries(r.moderators.map(m => [m.key, r.mods[m.key][i] ?? (m.type === "categorical" ? "" : NaN)])) }));
// Studies without information or without a value for a moderator are left out before the design matrix is made
function design(all, r) {
  const { used, kLeftOut } = select(all, r.type), complete = used.filter(s => r.moderators.every(m => m.type === "categorical" ? s.mods[m.key] !== "" : Number.isFinite(s.mods[m.key])));
  return { used: complete, kLeftOut, kMissing: used.length - complete.length, ...buildDesignMatrix(complete, r.moderators, r.interactions) };
}
const fit = (d, type, X = d.X) => glmmRegression(d.used, type, X, d.colNames);

function compareDesign(chk, r, d) {
  if (!r.X) return;                                   // HIDDEN
  chk(`${r.name} k`, d.used.length, r.k, 0); chk(`${r.name} left out`, d.kLeftOut, r.kLeftOut, 0); chk(`${r.name} missing`, d.kMissing, r.kMissing, 0);
  chk(`${r.name} columns ${d.colNames}`, Number(d.colNames.join() === r.colNames.join()), 1, 0);
  r.X.forEach((row, i) => row.forEach((x, j) => chk(`${r.name} X[${i}][${j}]`, d.X[i][j], x, 1e-11, Math.max(1, Math.abs(x)))));
}

function compareNumbers(chk, at, z, r, tol) {
  r.beta.forEach((b, j) => { chk(`${at} β${j}`, z.beta[j], b, tol.beta, r.se[j]); chk(`${at} SE${j}`, z.se[j], r.se[j], tol.se, r.se[j]); });
  chk(`${at} τ²`, z.tau2, r.tau2, tol.tau2, Math.max(r.tau2, tol.tau2abs / tol.tau2));
}

function compareRow(chk, r, tolerances, limits) {
  const d = design(studies(r), r), z = fit(d, r.type);
  compareDesign(chk, r, d);
  if (z.error) return chk(`${r.name}: ${z.error}`, NaN, 0);
  chk(`${r.name} converged`, Number(z.convergence.converged), 1, 0);
  compareNumbers(chk, `${r.name}, ml:`, z, r.ml, tolerances);
  if (r.use === "metafor") compareNumbers(chk, `${r.name}, metafor:`, z, r.metafor, limits);
  r.ml.vcov.forEach((row, i) => row.forEach((v, j) => chk(`${r.name} covariance ${i}, ${j}`, z.vcov[i][j], v, tolerances.se, r.ml.se[i] * r.ml.se[j])));
  chk(`${r.name} log-likelihood`, z.ll, r.ml.ll, tolerances.ll, 1);
  chk(`${r.name} QE`, z.QE, r.QE, tolerances.QE, r.QE);
}

function compareSeparated(chk, r) {
  const d = design(studies(r), r), z = fit(d, r.type);
  compareDesign(chk, r, d);
  chk(`${r.name}: ${z.error}`, Number(z.cause === "separated" && z.infinite.join() === [].concat(r.infinite).join() && z.infinite.every(name => z.error.includes(name))), 1, 0);
  chk(`${r.name}: no numbers`, Number([...z.beta, ...z.se, ...z.vcov.flat(), z.tau2, z.ll, z.QE].every(Number.isNaN)), 1, 0);
  if (!z.direction) return;
  // The direction meets the conditions, and is not 0 for the infinite coefficients only (the intercept is not named)
  const size = Math.max(...z.direction.map(Math.abs)), up = d.X.map(row => row.reduce((s, x, j) => s + x * z.direction[j], 0) / size);
  up.forEach((u, i) => chk(`${r.name}: study ${i} in the direction`, r.end[i] ? Math.min(0, u * r.end[i]) : u, 0, 1e-12, 1));
  chk(`${r.name}: the direction goes somewhere`, Number(Math.max(...up.map(Math.abs)) > 0.01), 1, 0);
  z.direction.forEach((v, j) => { if (j) chk(`${r.name}: ${d.colNames[j]} in the direction`, Number(v !== 0), Number(z.infinite.includes(d.colNames[j])), 0); });
}

const numbers = z => [...z.beta, ...z.se, ...z.vcov.flat(), z.tau2, z.ll, z.QE];

// ---- The whole result ----
const CI = { z: "normal", t: "t" };
const regress = (r, ci = "normal", alpha = 0.05, all = studies(r)) => metaRegression(all, r.moderators, "GLMM", ci, { alpha, type: r.type, interactions: r.interactions });
const spread = (o, j) => { const x = o.Xf.map(row => row[j]), mean = x.reduce((a, b) => a + b) / x.length; return x.reduce((sum, v) => sum + (v - mean) ** 2, 0); };

// Tests and intervals of `o` against those of one source (ml or metafor). `t`: its tolerances for β (in SEs) and SE (relative); those of the rest follow from these
function compareTests(chk, at, o, contrasts, R, test, t) {
  const m = R[test], stat = z => t.beta + t.se * Math.abs(z), QM = q => t.QM ?? 2 * (t.beta / Math.sqrt(q) + t.se);
  const one = (name, z, p, ci, ref, se) => {
    chk(`${at} ${name}: statistic`, z, ref.stat, stat(ref.stat), 1); chk(`${at} ${name}: p`, p, ref.p, test === "z" ? 2e-7 + t.beta : t.beta, 1);
    chk(`${at} ${name}: lower`, ci[0], ref.lo, t.beta + 2 * t.se, (ref.hi - ref.lo) / 2); chk(`${at} ${name}: upper`, ci[1], ref.hi, t.beta + 2 * t.se, (ref.hi - ref.lo) / 2);
  };
  m.stat.forEach((_, j) => one(`β${j}`, o.zval[j], o.pval[j], o.ci[j], { stat: m.stat[j], p: m.p[j], lo: m.lo[j], hi: m.hi[j] }, R.se[j]));
  m.contrasts.forEach((c, i) => {
    const x = testContrast(o, contrasts[i]);
    chk(`${at} contrast ${i}`, x.est, c.est, t.beta, c.se); chk(`${at} contrast ${i}: SE`, x.se, c.se, t.se, c.se); one(`contrast ${i}`, x.stat, x.p, x.ci, c, c.se);
  });
  chk(`${at} QM`, o.QM, m.QM, QM(m.QM), m.QM); chk(`${at} QM: p`, o.QMp, m.QMp, t.QM ?? t.beta, 1);
  chk(`${at} moderators`, o.modTests.length, m.mods.length, 0);
  m.mods.forEach((x, i) => { chk(`${at} ${x.name}: QM`, o.modTests[i].QM, x.QM, QM(x.QM), x.QM); chk(`${at} ${x.name}: QM p`, o.modTests[i].QMp, x.QMp, t.QM ?? t.beta, 1); });
}

function compareResult(chk, r, tolerances, limits) {
  const all = studies(r), z = regress(r, "normal", 0.05, all), t = regress(r, "t", 0.05, all), { ml } = r, at = `${r.name}, ml:`;
  if (z.error || t.error) return chk(`${r.name}: ${z.error ?? t.error}`, NaN, 0);
  chk(`${r.name} converged`, Number(z.convergence.converged && z.convergence.source === "GLMM"), 1, 0);
  for (const [name, x, y] of [["k", z.k, r.k], ["p", z.p, r.p], ["left out", z.kLeftOut, r.kLeftOut], ["missing", z.kMissing, r.kMissing], ["QE df", z.QEdf, r.QEdf], ["QM df", z.QMdf, r.p - 1], ["number of parameters", z.npar, r.p + 1]]) chk(`${r.name} ${name}`, x, y, 0);
  const kept = all.filter((_, i) => ![].concat(r.leftOut, r.missing).includes(i + 1));
  const kind = o => [o.isGLMM, o.type, o.method, o.rankDeficient, o.isClustered, o.s2, o.dist, o.test, o.QMdist].join();
  chk(`${r.name}: the kind of result`, Number(kind(z) === `true,${r.type},GLMM,false,false,1,z,z,chi2` && kind(t) === `true,${r.type},GLMM,false,false,1,t,t,F` && z.stdResiduals === null), 1, 0);
  chk(`${r.name}: the studies used, in the order given`, Number(z.studiesUsed.length === kept.length && kept.every((s, i) => z.studiesUsed[i] === s && z.yi[i] === s.yi && z.vi[i] === s.vi)), 1, 0);
  compareNumbers(chk, at, z, ml, tolerances);
  ml.vcov.forEach((row, i) => row.forEach((v, j) => chk(`${at} covariance ${i}, ${j}`, z.vcov[i][j], v, tolerances.se, ml.se[i] * ml.se[j])));
  chk(`${at} I²`, z.I2, ml.I2, tolerances.I2, 1);
  chk(`${r.name} QE`, z.QE, r.QE, tolerances.QE, r.QE); chk(`${r.name} QE: p`, z.QEp, r.QEp, tolerances.QE, 1);
  chk(`${r.name} log-likelihood`, z.LL, ml.ll, tolerances.ll, 1); chk(`${r.name} AIC`, z.AIC, r.AIC, 2 * tolerances.ll, 1); chk(`${r.name} BIC`, z.BIC, r.BIC, 2 * tolerances.ll, 1);
  chk(`${r.name} τ² without moderators`, z.tau2_0, r.tau2_0, tolerances.tau2, Math.max(r.tau2_0, tolerances.tau2abs / tolerances.tau2));
  chk(`${r.name} R²`, z.R2, r.R2, 2 * tolerances.tau2 * Math.max(1, 0.1 / r.tau2_0), 1);          // from the tolerances of both τ²
  r.terms.forEach((x, i) => {
    const m = z.modTests[i];
    chk(`${r.name} ${x.name}: columns`, Number(m.name === x.name && m.colIdxs.join() === [].concat(x.cols).join() && m.QMdf === x.df && m.lrtDf === x.df), 1, 0);
    chk(`${r.name} ${x.name}: LRT`, m.lrt, x.lrt, tolerances.LRT, 1); chk(`${r.name} ${x.name}: LRT p`, m.lrtP, x.lrtP, tolerances.LRT, 1);
  });
  // yᵢ − xᵢ′β, from X and β in the file
  r.X.forEach((row, i) => { const y = row.reduce((sum, x, j) => sum + x * ml.beta[j], 0), size = row.reduce((sum, x, j) => sum + Math.abs(x) * ml.se[j], 0); chk(`${at} fitted ${i}`, z.fitted[i], y, tolerances.beta, size); chk(`${at} residual ${i}`, z.residuals[i], kept[i].yi - y, tolerances.beta, size); });

  for (const [test, o] of [["z", z], ["t", t]]) {
    compareTests(chk, `${at} ${test}:`, o, r.contrasts, ml, test, tolerances);
    if (r.use === "metafor") compareTests(chk, `${r.name}, metafor: ${test}:`, o, r.contrasts, r.metafor, test, limits);
  }
  if (r.use === "metafor") { compareNumbers(chk, `${r.name}, metafor:`, z, r.metafor, limits); chk(`${r.name}, metafor: I²`, z.I2, r.metafor.I2, 0.1, 1); }
  if (r.QEuse === "metafor") chk(`${r.name}, metafor: QE`, z.QE, r.metafor.QE, 1e-6, Math.max(1, r.metafor.QE));

  for (const alpha of [0.1, 0.01]) for (const test of ["z", "t"]) {
    const o = regress(r, CI[test], alpha, all), q = QUANTILES[alpha], crit = test === "z" ? q.z : q.t[r.QEdf - 1];
    ml.beta.forEach((b, j) => [-1, 1].forEach((side, i) => chk(`${at} ${test}, limit ${i} of β${j} at ${100 - 100 * alpha}%`, o.ci[j][i], b + side * crit * ml.se[j], tolerances.beta + tolerances.se * crit, ml.se[j])));
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), noNumbers = o => [...o.beta, ...o.se, ...o.zval, ...o.pval, ...o.ci.flat(), ...o.vif, ...o.modTests.flatMap(m => [m.QM, m.QMp, m.lrt, m.lrtP]),
  o.tau2, o.QE, o.QEp, o.QM, o.QMp, o.maxVIF, o.I2].every(Number.isNaN);

export function crosscheckGLMMRegression(group, log) {
  const ref = JSON.parse(readFileSync(new URL("../crosscheck_glmm_reg.json", import.meta.url), "utf8")), { tolerances, limits } = ref;
  const pooled = JSON.parse(readFileSync(new URL("../crosscheck_glmm.json", import.meta.url), "utf8")).rows;
  log(`--- Meta-regression with a generalized linear mixed model (metafor ${ref.meta.metafor}, lme4 ${ref.meta.lme4}) ---`);
  for (const type of ["OR", "IRR", "PLO", "IR"]) {
    const rows = ref.rows.filter(r => r.type === type);
    group(`${type}, ${rows.length} regressions`, chk => rows.forEach(r => compareRow(chk, r, tolerances, limits)));
  }
  for (const type of ["OR", "IRR", "PLO", "IR"]) {
    const rows = ref.rows.filter(r => r.type === type);
    group(`metaRegression(), ${type}`, chk => rows.forEach(r => compareResult(chk, r, tolerances, limits)));
  }
  // These are the same models if d is added to the dose, but now its columns are almost collinear. So the values from R still hold, except for the main effect of the
  // other term of an interaction, which is then another question. VIF: what a column adds to the others stays the same, so it changes as much as its variance
  group("metaRegression(): a moderator far from 0", chk => ref.rows.filter(r => r.mods.dose && !r.moderators.some(m => m.transform === "poly2")).forEach(r => [1e4, 3e5].forEach(d => {
    const o = regress({ ...r, mods: { ...r.mods, dose: r.mods.dose.map(x => x === null ? null : x + d) } }), near = regress(r), at = `${r.name}, dose + ${d}:`, { z } = r.ml;
    if (o.error) return chk(`${at} ${o.error}`, NaN, 0);
    chk(`${at} I²`, o.I2, r.ml.I2, tolerances.I2, 1); chk(`${at} QM`, o.QM, z.QM, tolerances.QM, z.QM); chk(`${at} QE`, o.QE, r.QE, tolerances.QE, r.QE);
    z.mods.forEach((m, i) => {
      if (r.interactions.length && m.name === "group") return;
      chk(`${at} QM of ${m.name}`, o.modTests[i].QM, m.QM, tolerances.QM, m.QM); chk(`${at} LRT of ${m.name}`, o.modTests[i].lrt, r.terms[i].lrt, tolerances.LRT, 1);
      if (r.terms[i].df === 1) { const j = [].concat(r.terms[i].cols)[0]; chk(`${at} VIF of ${m.name}`, o.vif[j], near.vif[j] * spread(o, j) / spread(near, j), 1e-6); }
    });
  })));
  group("metaRegression(): a spline per group, far from 0", chk => [0, 2000, 1e5, 5e6].forEach(d => {
    const at = `dose + ${d}`, fitTo = x => regress({ ...FAR, data: { x, n: FAR.n }, mods: { dose: FAR.dose.map(v => v + d), group: FAR.group } }), o = fitTo(FAR.x), other = fitTo(FAR.other);
    chk(`${at}: τ²`, o.tau2, 0, 0); chk(`${at}: QM`, o.QM, FAR.QM, 1e-8); chk(`${at}: QM of the dose`, o.modTests[0].QM, FAR.dose_QM, 1e-8); chk(`${at}: QM of the interaction`, o.modTests[2].QM, FAR.both_QM, 1e-8);
    chk(`${at}: τ² > 0`, Number(other.tau2 > 0.2), 1, 0); chk(`${at}: typical variance`, other.tau2 * (100 / other.I2 - 1), FAR.vt, 1e-8);
  }));
  group("metaRegression(): VIF", chk => VIF.forEach(([type, name, vif]) => {
    const o = regress(ref.rows.find(r => r.type === type && r.name === name));
    chk(`${name}: intercept`, Number(Number.isNaN(o.vif[0])), 1, 0); vif.forEach((v, j) => chk(`${name}: column ${j + 1}`, o.vif[j + 1], v, 1e-8)); chk(`${name}: highest`, o.maxVIF, Math.max(...vif), 1e-8);
  }));
  group("metaRegression(): profile likelihood is as normal; the order of the studies; a changed result", chk => ref.rows.forEach(r => {
    const all = studies(r), z = regress(r, "normal", 0.05, all), text = JSON.stringify(z);
    chk(`${r.name}: PL`, Number(same(regress(r, "PL", 0.05, all), z)), 1, 0);
    const back = regress(r, "normal", 0.05, all.slice().reverse());
    chk(`${r.name}: reversed`, Number(["beta", "se", "vcov", "tau2", "LL", "QE", "tau2_0"].every(f => same(back[f], z[f])) && same(back.fitted.slice().reverse(), z.fitted) && back.studiesUsed.every((s, i) => s === z.studiesUsed[z.k - 1 - i])), 1, 0);
    z.beta.fill(0); z.se.fill(0); z.vcov.forEach(row => row.fill(0)); z.convergence.converged = false; z.modTests[0].lrt = 0; z.Xf[0].fill(0);
    chk(`${r.name}: changing a result does not change the next one`, Number(JSON.stringify(regress(r, "normal", 0.05, all)) === text), 1, 0);
  }));
  group("metaRegression(): infinite coefficients", chk => [...ref.separated, ...HIDDEN].forEach(r => {
    const o = regress(r), names = [].concat(r.infinite);
    chk(`${r.name}: ${o.error}`, Number(o.rankDeficient && o.rankDeficientCause === "separated" && same(o.infinite, names) && names.every(name => o.error.includes(name)) && o.convergence === null && o.isGLMM && noNumbers(o)), 1, 0);
    if (r.k) { chk(`${r.name} k`, o.k, r.k, 0); chk(`${r.name} left out`, o.kLeftOut, r.kLeftOut, 0); chk(`${r.name} missing`, o.kMissing, r.kMissing, 0); }
  }));
  group("metaRegression(): no convergence", chk => [...ref.unbounded, FLAT].forEach(r => ["normal", "t"].forEach(ci => {
    const o = regress(r, ci), c = testContrast(o, o.beta.map(() => 1));
    chk(`${r.name}: ${o.error ?? o.convergence.reason}`, Number(!o.error && !o.rankDeficient && !o.convergence.converged && o.convergence.reason === "tau_range"), 1, 0);
    chk(`${r.name}: no numbers`, Number(noNumbers(o) && [...o.vcov.flat(), ...o.fitted, ...o.residuals, o.tau2_0, o.R2, o.LL, o.LL_ML, o.AIC, o.BIC, o.crit, c.est, c.se, c.p, ...c.ci].every(Number.isNaN)), 1, 0);
    chk(`${r.name} k`, o.k, r.mods.dose.length, 0); chk(`${r.name} df`, o.QEdf, o.k - 2, 0); chk(`${r.name} term`, o.modTests[0].QMdf, 1, 0);
  })));
  group("metaRegression(): no estimate without a moderator, so no R² and no LRT", chk => {
    const r = NOTHING_TO_COMPARE, o = regress(r), [dose, size] = o.modTests;
    chk("converged", Number(o.convergence.converged), 1, 0); chk("log-likelihood", o.LL, r.ll, tolerances.ll, 1);
    chk("R², τ² without moderators", Number([o.R2, o.tau2_0].every(Number.isNaN)), 1, 0); chk("LRT of the dose", Number([dose.lrt, dose.lrtP].every(Number.isNaN)), 1, 0); chk("its Wald test", Number(dose.QMp > 0 && dose.QMp < 1), 1, 0);
    chk("LRT of the size", size.lrt, r.lrt, tolerances.LRT, 1); chk("its p", size.lrtP, r.lrtP, tolerances.LRT, 1);
  });
  group("metaRegression(): errors, and models without moderators", chk => {
    const r = ref.rows.find(x => x.kLeftOut && x.kMissing && x.type === "OR"), all = studies(r), cont = key => ({ key, type: "continuous" });
    const is = (name, o, cause, text, k) => chk(`${name}: ${o.error}, k = ${o.k}`, Number(o.rankDeficient === true && o.rankDeficientCause === cause && text.test(o.error) && noNumbers(o) && o.isGLMM && o.k === k && o.QEdf === k - o.p && o.colNames.length === o.p && same(o.infinite, []) && o.convergence === null), 1, 0);
    is("no type", metaRegression(all, r.moderators, "GLMM"), null, /only available for/, 12);
    is("another type", metaRegression(all, r.moderators, "GLMM", "normal", { type: "RR" }), null, /only available for/, 12);
    is("Knapp-Hartung", regress(r, "KH"), null, /not available with a GLMM/, r.k);
    is("not whole", metaRegression([...all.slice(1), { ...all[0], a: 1.5 }], r.moderators, "GLMM", "normal", { type: "OR" }), null, /whole numbers/, 12);
    is("no studies", metaRegression([], [cont("x")], "GLMM", "normal", { type: "OR" }), "insufficient_k", /^Insufficient studies for regression$/, 0);
    is("k = p", metaRegression([0, 2, 9].map(i => all[i]), r.moderators, "GLMM", "normal", { type: "OR" }), "insufficient_k", /^Insufficient studies/, 3);
    const more = all.map((s, i) => ({ ...s, mods: { ...s.mods, x: i, y: 2 * i, one: "a", huge: 1e200 * (i + 1) } }));
    is("y = 2x", metaRegression(more, [cont("x"), cont("y")], "GLMM", "normal", { type: "OR" }), "collinear", /^Collinear moderators$/, 12);
    is("x² too large for a number", metaRegression(more, [{ ...cont("huge"), transform: "poly2" }], "GLMM", "normal", { type: "OR" }), "collinear", /^Collinear/, 12);
    // Knots that coincide only because studies without a value for the other moderator are left out
    const knots = more.map((s, i) => ({ ...s, mods: { ...s.mods, few: [1, 2, 3, 4, 5, 5, 5, 5, 5, 6, 7, 8][i], other: i > 8 ? NaN : i * i } })), spline = { ...cont("few"), transform: "rcs3" };
    is("too few values for a spline", metaRegression(knots, [spline, cont("other")], "GLMM", "normal", { type: "OR" }), "few_values", /^RCS requires 3 distinct knot positions/, 7);
    is("one study and a spline", metaRegression(knots.slice(0, 1), [spline], "GLMM", "normal", { type: "OR" }), "insufficient_k", /^Insufficient studies/, 1);
    // Without columns: the pooled result. A moderator with one level has no column, but its missing values still count
    const m = glmm(all, "OR"), one = { key: "one", type: "categorical" };
    const some = more.map((s, i) => i === 4 ? { ...s, mods: { ...s.mods, one: "" } } : s), without = glmm(all.filter((_, i) => i !== 4), "OR");
    for (const [name, o, p, missing] of [["no moderators", metaRegression(all, [], "GLMM", "normal", { type: "OR" }), m, 0], ["one level", metaRegression(some, [one], "GLMM", "normal", { type: "OR" }), without, 1]]) {
      chk(`${name}: μ`, o.beta[0], p.RE, 1e-8, p.seRE); chk(`${name}: lower limit`, o.ci[0][0], p.ciLow, 1e-7, p.seRE); chk(`${name}: I²`, o.I2, p.I2, 1e-6, 1); chk(`${name}: Q`, o.QE, p.Q, 1e-10); chk(`${name}: τ²`, o.tau2_0, p.tau2, 1e-7, 0.1);
      chk(`${name}: k`, o.k, p.k, 0); chk(`${name}: missing`, o.kMissing, missing, 0); chk(`${name}: left out`, o.kLeftOut, 2, 0); chk(`${name}: no test`, Number([o.QM, o.QMp, o.R2].every(Number.isNaN) && o.QMdf === 0 && o.modTests.every(t => t.QMdf === 0 && t.lrtDf === 0 && Number.isNaN(t.lrt))), 1, 0);
    }
  });
  group("Hard to maximise", chk => HARD.forEach(r => {
    const z = fit(design(studies(r), r), r.type);
    compareNumbers(chk, `${r.name}:`, z, r.ml, tolerances); chk(`${r.name} log-likelihood`, z.ll, r.ml.ll, tolerances.ll, 1);
  }));
  group("Infinite coefficients", chk => [...ref.separated, ...HIDDEN].forEach(r => compareSeparated(chk, r)));
  group("No maximum: τ goes to the end of the search", chk => [...ref.unbounded, FLAT].forEach(r => {
    const z = fit(design(studies(r), r), r.type);
    chk(`${r.name}: ${z.error ?? z.convergence.reason}`, Number(!z.error && !z.convergence.converged && z.convergence.reason === "tau_range"), 1, 0);
  }));
  group(`Intercept only, against glmm() (${pooled.length} datasets)`, chk => pooled.forEach(r => {
    const all = Object.values(r.data)[0].map((_, i) => compute(column(r.data, i), r.type)), m = glmm(all, r.type), { used } = select(all, r.type);
    const z = glmmRegression(used, r.type, used.map(() => [1]), ["intercept"]);
    chk(`${r.name} μ`, z.beta[0], m.RE, 1e-8, m.seRE); chk(`${r.name} SE`, z.se[0], m.seRE, 1e-7, m.seRE); chk(`${r.name} τ²`, z.tau2, m.tau2, 1e-7, Math.max(m.tau2, 0.1));
    chk(`${r.name} Q`, z.QE, m.Q, 1e-10, Math.max(1, m.Q)); chk(`${r.name} log-likelihood, ml in R`, z.ll, r.ml.ll, tolerances.ll, 1);
  }));
  group("Intercept only, infinite: named, because it is the only one", chk => ["PLO", "IR"].forEach(type => {
    const { used } = select([10, 20, 30].map(n => compute({ x: 0, n, t: n }, type)), type), z = glmmRegression(used, type, used.map(() => [1]), ["intercept"]);
    chk(type, Number(z.cause === "separated" && z.infinite.join() === "intercept"), 1, 0);
  }));
  group("Too few studies, and columns that depend on each other", chk => {
    const { used } = select([[3, 10], [5, 20], [9, 30], [4, 40]].map(([x, n]) => compute({ x, n }, "PLO")), "PLO"), x = [1990, 1995, 2003, 2004], names = ["intercept", "a", "b"];
    chk("k = p", Number(glmmRegression(used.slice(0, 2), "PLO", [[1, 1], [1, 2]], names.slice(0, 2)).cause === "insufficient_k"), 1, 0);
    chk("no studies", Number(glmmRegression([], "PLO", [], names).cause === "insufficient_k"), 1, 0);
    chk("b = 0.1a + 3", Number(glmmRegression(used, "PLO", x.map(v => [1, v, 0.1 * v + 3]), names).cause === "collinear"), 1, 0);
    // 9 columns, of which 3 for the 2 studies of group b: wls() does not see it, because of the uncentred year
    const year = [2010, 1956, 1952, 1979, 2005, 2006, 1976, 1962, 1994, 1992], all = year.map((y, i) => ({ ...compute({ x: 1 + i, n: 40 }, "PLO"), mods: { year: y, group: "bbcacacaca"[i] } }));
    const d = design(all, { type: "PLO", moderators: [{ key: "group", type: "categorical" }, { key: "year", type: "continuous", transform: "rcs3" }], interactions: [{ name: "both", termA: "group", termB: "year" }] });
    chk("a spline in a group of 2", Number(fit(d, "PLO").cause === "collinear"), 1, 0);
    chk("b = a²", Number(!glmmRegression(used, "PLO", x.map(v => [1, v - 2000, (v - 2000) ** 2]), names).error), 1, 0);
  });
  group("The order of the studies does not matter: the same to the last digit", chk => ref.rows.forEach(r => {
    const d = design(studies(r), r), at = [...d.used.keys()].sort((a, b) => a % 3 - b % 3 || b - a), back = studies(r).reverse();
    const one = numbers(fit(d, r.type)), other = design(back, r);
    numbers(glmmRegression(at.map(i => d.used[i]), r.type, at.map(i => d.X[i]), d.colNames)).forEach((v, i) => chk(`${r.name}, value ${i}`, v, one[i], 0));
    if (other.X.every((row, i) => row.every((x, j) => x === d.X[d.X.length - 1 - i][j]))) numbers(fit(other, r.type)).forEach((v, i) => chk(`${r.name}, new studies, value ${i}`, v, one[i], 0));
    else chk(`${r.name}: another design matrix`, NaN, 0);
  }));
  group("The units of a moderator, and an added constant, do not matter", chk => ref.rows.forEach(r => {
    const d = design(studies(r), r), one = fit(d, r.type), p = d.p;
    const by = d.colNames.map((_, j) => j ? [1e-7, 3000, 1e9][j % 3] : 1), z = fit(d, r.type, d.X.map(row => row.map((x, j) => x * by[j])));
    for (let j = 0; j < p; j++) { chk(`${r.name} β${j}`, z.beta[j] * by[j], one.beta[j], 1e-7, one.se[j]); chk(`${r.name} SE${j}`, z.se[j] * by[j], one.se[j], 1e-7, one.se[j]); }
    chk(`${r.name} τ²`, z.tau2, one.tau2, 1e-7, Math.max(one.tau2, 0.1)); chk(`${r.name} log-likelihood`, z.ll, one.ll, 1e-9, 1);
    const spread = Math.max(...d.X.map(row => row[1])) - Math.min(...d.X.map(row => row[1])), s = fit(d, r.type, d.X.map(row => row.map((x, j) => j === 1 ? x + 300 * spread : x)));
    for (let j = 1; j < p; j++) { chk(`${r.name} plus a constant, β${j}`, s.beta[j], one.beta[j], 1e-7, one.se[j]); chk(`${r.name} plus a constant, SE${j}`, s.se[j], one.se[j], 1e-7, one.se[j]); }
    chk(`${r.name} plus a constant, log-likelihood`, s.ll, one.ll, 1e-9, 1);
  }));
}
