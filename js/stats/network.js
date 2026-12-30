// =============================================================================
// network.js — Network meta-analysis from arm data
// =============================================================================
// Compares three or more treatments at once. Every study has two arms or more, each with its treatment and its own data.
//
// Exports
// -------
//   NETWORK_INPUTS                   the inputs of an arm for each measure
//   networkArms(rows, type)          arm values, zero cells, and which arms and studies cannot be used, with the reason
//   studyContrasts(study)            the effects of a study against its first arm, and their covariance matrix
//   networkMeta(studies, opts)       estimates of every treatment against every other, τ², I², Q; or the separate parts of the network
//   networkComparison(res, a, b)     one comparison: estimate, SE, test, confidence and prediction interval
//
// The arm values
// --------------
// Those of metafor's escalc() for one arm: log odds (PLO), log risk (PLN), risk (PR), log rate (IRLN), mean (MN). Their differences are the yᵢ, and the sums of
// their variances the vᵢ, of Standard mode. If an arm has a zero cell, 0.5 is added in all arms of the study.
// SMD: gᵢ = J(N − m)·(xᵢ − x₁)/s, with one SD s per study, pooled over its m arms, and N = all their participants (Gleser & Olkin 2009). Then
// Var(gᵢ) = 1/nᵢ + 1/n₁ + gᵢ²/(2N) and Cov(gᵢ, gⱼ) = 1/n₁ + gᵢgⱼ/(2N). So the value of an arm is its standardized distance from the first arm, its variance is 1/n,
// and `shared` = 1/(2N) is for the part that comes from the SD.
//
// The model
// ---------
// The contrasts of a study with one of its arms are y ~ N(Xθ, V + τ²B), with 1 on the diagonal of B and ½ beside it: one τ² for all comparisons
// (Rücker 2012; Rücker & Schwarzer 2014). With B = LL′ and L⁻¹VL⁻ᵀ = U′DU, the elements of UL⁻¹y are independent and have the variances D + τ²: data for an
// ordinary meta-regression, with the rows of UL⁻¹X. The estimators of τ² used here (REML, ML, DL, PM) do not depend on the choice of the arm or of U.
//
// Dependencies: utils.js, constants.js, linalg.js, regression.js (tau2_metaReg, typicalVariance). That import is circular (regression → analysis → network →
// regression) but safe: the two are only called inside function bodies.
// =============================================================================

import { hedgesJ, normalSF, normalQuantile, tCDF, tCritical, chiSquareCDF } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";
import { wls, separateHeavy, cholFactor, jacobiEigen } from "../core/linalg.js";
import { tau2_metaReg, typicalVariance } from "./regression.js";

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const matrix = (rows, cols, value) => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => value(i, j)));
const isBlank = name => String(name ?? "").trim() === "";

// ================= ARMS =================
export const NETWORK_INPUTS = {
  OR: ["events", "n"], RR: ["events", "n"], RD: ["events", "n"], IRR: ["events", "time"], MD: ["mean", "sd", "n"], SMD: ["mean", "sd", "n"],
};
const isMean = type => type === "MD" || type === "SMD";

// What is wrong with an arm: { input: message }. The rules are those of profiles.js for the same inputs: PLO, PLN and PR (a whole number of events), IR (any number of
// events) and MN; for SMD at least 2 participants, as there
function armErrors(row, type) {
  const errors = {}, ok = Number.isFinite, least = type === "SMD" ? 2 : 1;
  if (isMean(type)) {
    if (!ok(row.mean)) errors.mean = "mean must be numeric";
    if (!(ok(row.sd) && row.sd > 0)) errors.sd = "sd must be > 0";
  } else if (type === "IRR") {
    if (!(ok(row.events) && row.events >= 0)) errors.events = "events must be ≥ 0";
    if (!(ok(row.time) && row.time > 0)) errors.time = "time must be > 0";
    return errors;
  } else {
    if (!(Number.isInteger(row.events) && row.events >= 0)) errors.events = "events must be a non-negative integer";
    else if (ok(row.n) && row.events > row.n) errors.events = "events cannot exceed n";
  }
  if (!(ok(row.n) && row.n >= least)) errors.n = `n must be ≥ ${least}`;
  return errors;
}

// yi and vi of an arm for the measures with counts; `add`: 0.5 if the study has a zero cell
const COUNTS = {
  OR:  ({ events: x, n }, add) => [Math.log((x + add) / (n - x + add)), 1 / (x + add) + 1 / (n - x + add)],
  RR:  ({ events: x, n }, add) => [Math.log((x + add) / (n + 2 * add)), 1 / (x + add) - 1 / (n + 2 * add)],
  RD:  ({ events: x, n }, add) => { const p = (x + add) / (n + 2 * add); return [p, p * (1 - p) / (n + 2 * add)]; },
  IRR: ({ events: x, time }, add) => [Math.log((x + add) / time), 1 / (x + add)],
};

// The arms of one study, all usable: { values: [yi, vi] of each, shared, zero } or { reason } if the study says nothing about the effect
function studyValues(rows, type) {
  if (type === "MD") return { values: rows.map(r => [r.mean, r.sd ** 2 / r.n]), shared: 0, zero: false };
  if (type === "SMD") {
    const N = rows.reduce((s, r) => s + r.n, 0), df = N - rows.length, sd = Math.sqrt(rows.reduce((s, r) => s + (r.n - 1) * r.sd ** 2, 0) / df), J = hedgesJ(df);
    return { values: rows.map(r => [J * ((r.mean - rows[0].mean) / sd), 1 / r.n]), shared: 1 / (2 * N), zero: false };
  }
  const none = r => r.events === 0, all = r => type !== "IRR" && r.events === r.n;
  if (type !== "RD" && rows.every(none)) return { reason: "no_events" };
  if (type === "OR" && rows.every(all)) return { reason: "all_events" };
  const zero = rows.some(r => none(r) || all(r));
  return { values: rows.map(r => COUNTS[type](r, zero ? 0.5 : 0)), shared: 0, zero };
}

// The treatments of these studies, in the order of the table. A name can be anything, such as "constructor": so never the key of an object
const treatmentsOf = studies => [...new Set(studies.flatMap(s => s.arms).sort((a, b) => (a.row ?? 0) - (b.row ?? 0)).map(a => a.treatment))];

/**
 * From the table, one row per arm, to the studies for networkMeta().
 * @param {Object[]} rows - { study, treatment, ...the inputs of the measure (NETWORK_INPUTS), as numbers }. The arms of a study need not be together.
 * @param {string} type   - "OR", "RR", "RD", "IRR", "MD" or "SMD"
 * @returns {Object}
 *   error              null, or why there can be no network: another type, a treatment twice in one study (`duplicates` has all of them), or no study that can be used
 *   arms               one per row: { ...the row, row (its number, from 0), yi, vi, used, errors }. errors: { study, treatment or an input: message }, empty if the arm itself is
 *                      fine. yi and vi are NaN unless used. For SMD, yi is relative to the first arm of the study: only differences within a study have a meaning.
 *   studies            the studies that are used: { study, arms, shared, zero, clamped }, arms being those of `arms` that are used
 *   leftOut            the others: { study, reason }: "few_arms" (fewer than two arms can be used), "no_events" (OR, RR, IRR: in no arm), "all_events" (OR: everybody in every
 *                      arm) or "extreme" (numbers too large or too small to calculate with)
 *   zero, clamped      names of the studies with a zero cell, and of those with a variance raised to 1e-8, the lowest that the app uses
 *   treatments         those of the studies that are used, in the order of the table; treatmentsLeftOut: those only in other rows
 */
export function networkArms(rows, type) {
  const result = { error: null, type, arms: [], studies: [], leftOut: [], zero: [], clamped: [], duplicates: [], treatments: [], treatmentsLeftOut: [] };
  if (!Object.hasOwn(NETWORK_INPUTS, type)) return { ...result, error: `Network meta-analysis is only available for ${Object.keys(NETWORK_INPUTS).join(", ")} (got "${type}").` };

  const byStudy = new Map();
  result.arms = rows.map((r, row) => {
    const arm = { ...r, row, yi: NaN, vi: NaN, used: false, errors: armErrors(r, type) };
    if (isBlank(r.study)) arm.errors.study = "the study has no name"; else arm.study = String(r.study);
    if (isBlank(r.treatment)) arm.errors.treatment = "the treatment has no name"; else arm.treatment = String(r.treatment);
    if (!isBlank(r.study)) { if (!byStudy.has(arm.study)) byStudy.set(arm.study, []); byStudy.get(arm.study).push(arm); }
    return arm;
  });

  // Also if one of the two arms cannot be used: which of them is meant is not for the app to decide
  for (const [study, arms] of byStudy) {
    const seen = new Map();
    for (const { treatment } of arms) if (!isBlank(treatment)) seen.set(treatment, (seen.get(treatment) ?? 0) + 1);
    for (const [treatment, times] of seen) if (times > 1) result.duplicates.push({ study, treatment });
  }
  if (result.duplicates.length) {
    const [{ study, treatment }] = result.duplicates;
    return { ...result, error: `Study "${study}" has more than one arm with the treatment "${treatment}". A study can have only one arm per treatment.` };
  }

  for (const [study, all] of byStudy) {
    const arms = all.filter(a => !Object.keys(a.errors).length);
    const { values, shared, zero, reason } = arms.length < 2 ? { reason: "few_arms" } : studyValues(arms, type);
    const why = reason ?? (values.some(([y, v]) => !Number.isFinite(y * y) || !Number.isFinite(v)) ? "extreme" : null);
    if (why) { result.leftOut.push({ study, reason: why }); continue; }
    // No effect has a variance below MIN_VAR, as in Standard mode: if the difference of two arms has less, all arms get the half of what it lacks
    const least = Math.min(...values.flatMap(([y, v], i) => values.slice(0, i).map(([z, u]) => v + u + shared * (y - z) ** 2))), missing = Math.max(0, MIN_VAR - least) / 2;
    arms.forEach((a, i) => { a.yi = values[i][0]; a.vi = values[i][1] + missing; a.used = true; });
    result.studies.push({ study, arms, shared, zero, clamped: missing > 0 });
    if (zero) result.zero.push(study);
    if (missing > 0) result.clamped.push(study);
  }

  result.treatments = treatmentsOf(result.studies);
  result.treatmentsLeftOut = [...new Set(result.arms.map(a => a.treatment))].filter(t => !isBlank(t) && !result.treatments.includes(t));
  if (!result.studies.length) result.error = result.treatmentsLeftOut.length < 2 ? "A network needs at least two treatments." : NO_STUDY;
  return result;
}
const NO_STUDY = "No study can be used: each needs at least two arms with complete data.";

/**
 * The effects of the arms of a study against the first of them, and their covariance matrix: { yi, V }, of all arms but the first.
 * @param {{ arms: { yi: number, vi: number }[], shared: number }} study - from networkArms()
 */
export const studyContrasts = ({ arms, shared = 0 }) => {
  const [first, ...others] = arms, yi = others.map(a => a.yi - first.yi);
  return { yi, V: others.map((a, i) => others.map((_, j) => (i === j ? a.vi : 0) + first.vi + shared * yi[i] * yi[j])) };
};

// ================= INDEPENDENT EFFECTS =================
// L⁻¹M for a lower-triangular L
function forward(L, M) {
  const out = [];
  L.forEach((row, i) => out.push(M[i].map((x, c) => { for (let j = 0; j < i; j++) x -= row[j] * out[j][c]; return x / row[i]; })));
  return out;
}
const transpose = A => A[0].map((_, j) => A.map(row => row[j]));

// A study as independent effects y with variances v (+ τ²): { set, C, y, v }. set: the treatments of its arms, as numbers; row i of C: how y[i] is made from the values of
// these arms, so also how it depends on the treatments. The first arm of the set is the one with the smallest variance, and the others follow in that order: then
// V keeps its digits, however different the variances are, and jacobiEigen() finds them.
function independentEffects(study, numberOf) {
  const arms = study.arms.map(a => ({ yi: a.yi, vi: a.vi, t: numberOf.get(a.treatment) })).sort((a, b) => a.vi - b.vi || a.t - b.t), set = arms.map(a => a.t);
  const { yi, V } = studyContrasts({ arms, shared: study.shared }), m = yi.length, contrasts = matrix(m, m + 1, (i, j) => j === 0 ? -1 : +(j === i + 1));
  if (m === 1) {                                                             // always in the same direction, so that two treatments are a pooling, with a column of ones
    const sign = set[1] > set[0] ? 1 : -1;
    return { set, C: [[-sign, sign]], y: [sign * yi[0]], v: [V[0][0]] };
  }
  const L = cholFactor(matrix(m, m, (i, j) => i === j ? 1 : 0.5)), { values, vectors: U } = jacobiEigen(forward(L, transpose(forward(L, V))));
  const times = M => { const T = transpose(forward(L, M)); return Array.from(U, u => T.map(column => dot(u, column))); };
  return { set, C: times(contrasts), y: times(yi.map(y => [y])).map(row => row[0]), v: Array.from(values) };
}

// ================= THE NETWORK =================
// The parts of the network: for each one its treatments, as numbers
function partsOf(sets, t) {
  const part = Array.from({ length: t }, (_, i) => i);
  for (const set of sets) { const old = new Set(set.map(i => part[i])), to = Math.min(...old); part.forEach((p, i) => { if (old.has(p)) part[i] = to; }); }
  return [...new Set(part)].map(p => part.flatMap((q, i) => q === p ? [i] : []));
}

// The sets of treatments that were compared: { treatments, k, studies }, as numbers
function designsOf(sets) {
  const designs = new Map();
  sets.forEach((set, i) => {
    const treatments = [...set].sort((a, b) => a - b), key = treatments.join();
    if (!designs.has(key)) designs.set(key, { treatments, k: 0, studies: [] });
    const d = designs.get(key);
    d.k++; d.studies.push(i);
  });
  return [...designs.values()];
}

// Weighted regression: { beta, vcov, free, Q }, Q = Σwe², or null. free: see typicalVariance() in regression.js
function regress(X, y, w) {
  const { beta, vcov, rankDeficient, free } = wls(X, y, w);
  if (rankDeficient) return null;
  return { beta, vcov, free, Q: y.reduce((s, yi, i) => s + w[i] * (yi - dot(X[i], beta)) ** 2, 0) };
}
const without = (row, j) => row.filter((_, i) => i !== j);
const withZero = (row, j) => [...row.slice(0, j), 0, ...row.slice(j)];

const METHODS = ["REML", "ML", "DL", "PM"], CI_METHODS = ["normal", "t"];
const noNetwork = (error, more = {}) => ({
  error, treatments: [], parts: [], k: NaN, effects: NaN, df: NaN, designs: [], direct: [], theta: [], vcov: [], est: [], se: [],
  tau2: NaN, tau2Boundary: false, convergence: null, I2: NaN, typical: NaN, Q: NaN, Qp: NaN, crit: NaN, dist: null, noT: false, predCrit: NaN, method: null, ciMethod: null, alpha: NaN, blocks: [], ...more,
});

/**
 * Network meta-analysis with random effects and one τ² for all comparisons.
 * @param {Object[]} studies - `studies` of networkArms()
 * @param {{ method?: "REML"|"ML"|"DL"|"PM", ciMethod?: "normal"|"t", alpha?: number }} [opts] - "t": t-distribution with the df of Q
 * @returns {Object} Treatments are given as numbers, their position in `treatments`; use networkComparison() for the results of a comparison.
 *   error          absent, or why there is no result: all numbers are then NaN and the arrays empty. Only if the network has separate parts, or if its numbers are too extreme
 *                  to calculate with, `treatments`, `parts`, `k` and `designs` are given
 *   treatments     names, in the order of the table
 *   parts          the names of the treatments that are connected by studies, for each part of the network. With more than one there is an error
 *   k, effects, df studies; Σ(arms − 1); effects − (treatments − 1)
 *   designs        the sets of treatments that were compared: { treatments, k, studies (positions in `studies`) }
 *   direct[a][b]   number of studies that compare a and b
 *   est[a][b], se[a][b]    effect of a minus that of b (logarithms for OR, RR and IRR), and its SE
 *   theta, vcov    the effects of all treatments minus that of the first one, and their covariance matrix (zeros for the first). Take the SE of a comparison from `se`: if the
 *                  first treatment has only imprecise studies, the same from vcov is a small difference of large numbers
 *   tau2, tau2Boundary, convergence     as in meta(). If it did not converge, the numbers are those of the last step
 *   I2             τ²/(τ² + typical), in %, `typical` being the typical variance within studies
 *   Q, Qp          test of heterogeneity and inconsistency together, χ² with df
 *   crit, dist     of the confidence intervals: "z" or "t". noT: t was asked for, but with df = 0 there is only the normal distribution
 *   predCrit       of the prediction intervals: always t with df
 *   With df = 0 nothing can be said about heterogeneity: tau2 = 0 and Q = 0, but I2, typical, Qp and predCrit are NaN.
 *   blocks         one per study, see independentEffects(): the data of the model as independent effects
 */
export function networkMeta(studies, { method = "REML", ciMethod = "normal", alpha = 0.05 } = {}) {
  if (!METHODS.includes(method)) return noNetwork(`The τ² estimator of a network must be ${METHODS.slice(0, -1).join(", ")} or ${METHODS.at(-1)} (got "${method}").`);
  if (!CI_METHODS.includes(ciMethod)) return noNetwork(`The confidence intervals of a network must be "normal" or "t" (got "${ciMethod}").`);
  if (!(Number.isFinite(alpha) && alpha > 0 && alpha < 1)) return noNetwork(`alpha must be between 0 and 1 (got ${alpha}).`);
  if (!studies.length) return noNetwork(NO_STUDY);
  for (const { study, arms } of studies) {
    const names = arms.map(a => a.treatment), twice = names.find((t, i) => names.indexOf(t) !== i);
    if (twice !== undefined) return noNetwork(`Study "${study}" has more than one arm with the treatment "${twice}". A study can have only one arm per treatment.`);
    if (arms.length < 2 || !arms.every(a => Number.isFinite(a.yi) && Number.isFinite(a.vi) && a.vi > 0)) return noNetwork(`Study "${study}" cannot be used: it needs at least two arms with complete data.`);
  }

  // ---- The graph ----
  const treatments = treatmentsOf(studies), t = treatments.length, numberOf = new Map(treatments.map((name, i) => [name, i]));
  const sets = studies.map(s => s.arms.map(a => numberOf.get(a.treatment))), k = studies.length, designs = designsOf(sets);
  const parts = partsOf(sets, t).map(p => p.map(i => treatments[i]));
  if (parts.length > 1) return noNetwork(`The network has ${parts.length} separate parts, and no study connects them. ${parts.map((p, i) => `Part ${i + 1}: ${p.join(", ")}.`).join(" ")}`, { treatments, parts, k, designs });
  const direct = matrix(t, t, () => 0);
  for (const set of sets) for (const a of set) for (const b of set) if (a !== b) direct[a][b]++;

  // ---- τ², Q and I² ----
  const blocks = studies.map(s => independentEffects(s, numberOf)), y = blocks.flatMap(b => b.y), v = blocks.flatMap(b => b.v);
  const X = blocks.flatMap(({ set, C }) => C.map(c => { const row = Array(t).fill(0); set.forEach((i, j) => { row[i] = c[j]; }); return row; }));
  // Any treatment can be the one that the others are compared with here. But if its studies are far less precise than the others, rounding errors hide what the precise ones say.
  // So with very unequal variances the coefficients are not the treatments but the comparisons of the most precise studies that connect all treatments
  const X0 = X.map(row => row.slice(1)), w0 = v.map(x => 1 / x), Z = separateHeavy(X0, w0)?.Z ?? X0, effects = y.length, df = effects - (t - 1), tooExtreme = () => noNetwork("The network could not be calculated: the numbers are too extreme.", { treatments, parts, k, designs });
  const found = tau2_metaReg(y, v, Z, method), { tau2 } = found;
  const fixed = regress(Z, y, w0);
  if (!fixed) return tooExtreme();
  const typical = df > 0 ? typicalVariance(w0, Z, fixed.vcov, fixed.free) : NaN, Q = df > 0 ? fixed.Q : 0;

  // ---- Estimates ----
  // One regression for each treatment, against which it gives the effects of all others. From a single one, the SE of a comparison of two others would be a difference
  // of variances, which can be far larger than the result
  const w = v.map(x => 1 / (x + tau2)), est = matrix(t, t, () => 0), se = matrix(t, t, () => 0);
  let theta, vcov;
  for (let b = 0; b < t; b++) {
    const fit = regress(X.map(row => without(row, b)), y, w);
    if (!fit) return tooExtreme();
    const effect = withZero(fit.beta, b), variance = withZero(fit.vcov.map((row, i) => row[i]), b);
    if (b === 0) { theta = effect; vcov = [Array(t).fill(0), ...fit.vcov.map(row => [0, ...row])]; }
    for (let a = b + 1; a < t; a++) { est[a][b] = effect[a]; est[b][a] = -effect[a]; se[a][b] = se[b][a] = Math.sqrt(variance[a]); }
  }
  if (![tau2, Q, ...est.flat()].every(Number.isFinite) || !se.every((row, a) => row.every((x, b) => a === b || Number.isFinite(x) && x > 0))) return tooExtreme();

  const isT = ciMethod === "t" && df > 0;
  return {
    treatments, parts, k, effects, df, designs, direct, theta, vcov, est, se,
    tau2, tau2Boundary: tau2 === 0,
    convergence: { converged: found.converged, iters: found.iters, maxIters: found.maxIters, reason: found.converged ? null : "max_iters", source: "tau2_" + method },
    I2: 100 * tau2 / (tau2 + typical), typical, Q, Qp: df > 0 ? 1 - chiSquareCDF(Q, df) : NaN,
    crit: isT ? tCritical(df, alpha) : normalQuantile(1 - alpha / 2), dist: isT ? "t" : "z", noT: ciMethod === "t" && !isT, predCrit: df > 0 ? tCritical(df, alpha) : NaN,
    method, ciMethod, alpha, blocks,
  };
}

/**
 * One comparison of a result of networkMeta(): the effect of treatment a minus that of treatment b (their positions in `treatments`).
 * @returns {{ est, se, stat, pval, ciLow, ciHigh, predLow, predHigh, k }} k: the number of studies that compare them directly. All NaN if res has an error.
 */
export function networkComparison(res, a, b) {
  const est = res.est[a]?.[b] ?? NaN, se = a === b ? NaN : res.se[a]?.[b] ?? NaN, stat = est / se, half = res.predCrit * Math.sqrt(se * se + res.tau2);
  return {
    est, se, stat, pval: 2 * (res.dist === "t" ? tCDF(-Math.abs(stat), res.df) : normalSF(Math.abs(stat))),
    ciLow: est - res.crit * se, ciHigh: est + res.crit * se, predLow: est - half, predHigh: est + half, k: res.direct[a]?.[b] ?? NaN,
  };
}
