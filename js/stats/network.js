// =============================================================================
// network.js — Network meta-analysis from arm data or from reported effects
// =============================================================================
// Compares three or more treatments at once. Every study has two arms or more: either each with its treatment and its own data, or with an effect reported for every pair of them.
//
// Exports
// -------
//   NETWORK_INPUTS                   the inputs of an arm for each measure
//   networkArms(rows, type)          arm values, zero cells, and which arms and studies cannot be used, with the reason
//   NETWORK_EFFECTS, NETWORK_RATIOS  the measures for reported effects, and which of them are ratios
//   networkContrasts(rows, type)     the counterpart of networkArms() for reported effects, one row per comparison
//   studyContrasts(study)            the effects of a study against its first arm, and their covariance matrix
//   networkMeta(studies, opts)       estimates of every treatment against every other, τ², I² and their intervals, Q; or the separate parts of the network
//   networkComparison(res, a, b)     one comparison: estimate, SE, test, confidence and prediction interval
//   networkInconsistency(res)        Q within and between designs, the random-effects test, and direct against indirect evidence for every comparison
//   networkContributions(res)        the share of each study in the evidence for every comparison
//   networkDesigns(res)              for each design: Q within it, and Q between designs without it
//   networkLeaveOneOut(res, studies) what changes without each study: τ², I², the test of inconsistency, and the comparison that changes most
//   networkRanking(res, smallIsGood) P-scores, from best to worst
//   networkRanks(res, smallIsGood)   the probability of every rank for every treatment
//   networkFunnel(res, opts)         points of the comparison-adjusted funnel plot, and the test of small-study effects
//   networkWork                      how much was calculated so far, for the tests
//
// The arm values
// --------------
// Those of metafor's escalc() for one arm: log odds (PLO), log risk (PLN), risk (PR), log rate (IRLN), mean (MN). Their differences are the yᵢ, and the sums of
// their variances the vᵢ, of Standard mode. If an arm has a zero cell, 0.5 is added in all arms of the study.
// SMD: gᵢ = J(N − m)·(xᵢ − x₁)/s, with one SD s per study, pooled over its m arms, and N = all their participants (Gleser & Olkin 2009). Then
// Var(gᵢ) = 1/nᵢ + 1/n₁ + gᵢ²/(2N) and Cov(gᵢ, gⱼ) = 1/n₁ + gᵢgⱼ/(2N). So the value of an arm is its standardized distance from the first arm, its variance is 1/n,
// and `shared` = 1/(2N) is for the part that comes from the SD.
//
// Reported effects
// ----------------
// A study with m arms reports yᵢⱼ and SEᵢⱼ of every pair; no correlation is assumed. Two things need not fit together, because of rounding or an error:
// - the effects. The value of arm i is the mean of its m differences (0 for itself), the least-squares solution of aᵢ − aⱼ = yᵢⱼ; the study then has the effects aᵢ − aⱼ. How well they
//   fit is its misfit, the largest |yᵢⱼ − (aᵢ − aⱼ)|/SEᵢⱼ.
// - the SEs. With S = SE², Cov(p − q, r − s) = (S_ps + S_qr − S_pr − S_qs)/2 is the only covariance matrix that gives every pair its own SE (`variances` of a study), but it need not be
//   positive definite, and near that limit a study would get an absurd weight: see consistency(). An arm has no variance of its own here: what is left of rounding can make it negative.
//
// The model
// ---------
// The contrasts of a study with one of its arms are y ~ N(Xθ, V + τ²B), with 1 on the diagonal of B and ½ beside it: one τ² for all comparisons
// (Rücker 2012; Rücker & Schwarzer 2014). With B = LL′ and L⁻¹VL⁻ᵀ = U′DU, the elements of UL⁻¹y are independent and have the variances D + τ²: data for an
// ordinary meta-regression, with the rows of UL⁻¹X. The estimators of τ² used here (REML, ML, DL, PM) do not depend on the choice of the arm or of U.
//
// Inconsistency
// -------------
// Q = Q within + Q between designs (Krahn et al. 2013; Higgins et al. 2012): "within" is Q of the model in which every design, a set of treatments compared in one study, has effects of
// its own. A comparison is split into its direct and its indirect evidence (König et al. 2013, section 3.4): the direct estimate pools the studies with both treatments. The
// indirect one comes from the studies without both and from the contrasts of multi-arm studies with both that are independent of the difference between the two. It is the same as
// "back-calculation" from the network estimate, 1/V_ind = 1/V_net − 1/V_dir, but keeps its digits if nearly all evidence is direct.
//
// Contributions of the studies
// ----------------------------
// The share of variance (Riley et al. 2018, eqs. 11 and 12): Var(θ̂) = Var(θ̂)·(Σ information of each study)·Var(θ̂), so for a comparison c the variance c′Var(θ̂)c is a sum with one part per
// study. With g = Var(θ̂)c and the independent effects i of the study, that part is Σwᵢ(xᵢ′g)², wᵢ = 1/(vᵢ + τ²). The shares are never negative and add up to 1, and with two treatments they
// are the usual weights wᵢ/Σw. They are not the contributions of CINeMA and of netmeta's netcontrib(), which follow the flow of evidence and depend on how it is split up.
//
// Ranks
// -----
// The probability of each rank (Salanti et al. 2011), from 100,000 draws of all effects together from N(θ̂, Var(θ̂)); with t intervals from the multivariate t-distribution with the df of Q. So
// each difference has the distribution that the P-scores use, and a mean rank r among t treatments gives the P-score (t − r)/(t − 1), which is also SUCRA (Rücker & Schwarzer 2015).
//
// Funnel plot
// -----------
// Comparison-adjusted (Chaimani et al. 2013): x is the effect of a pair of arms minus the direct estimate of that comparison, so that all comparisons have their centre at 0, and y its
// SE. The test is Egger's regression of the points, x/SE on 1/SE, with a robust SE (CR2, Satterthwaite df) in which a study is a cluster, because the points of a multi-arm study depend
// on each other.
//
// Dependencies: utils.js, constants.js, linalg.js, perm.js (mulberry32), tau2.js, regression.js (tau2_metaReg, typicalVariance, qProfileLimits), robust.js (robustWlsResult), pubbias.js (eggerTest). The last three
// imports are circular (regression → analysis → network → regression) but safe: they are only called inside function bodies.
// =============================================================================

import { fromTypical, hedgesJ, normalCritical, normalSF, tCDF, tCritical, chiSquareCDF } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";
import { wls, separateHeavy, UNEVEN, matInverse, cholFactor, cholSolveVec, jacobiEigen, symmetricEigen } from "../core/linalg.js";
import { tau2_metaReg, typicalVariance, qProfileLimits } from "./regression.js";
import { tau2Core_REML, tau2Core_ML, tau2Core_PM, tau2Core_DL } from "./tau2.js";
import { robustWlsResult } from "./robust.js";
import { mulberry32 } from "./perm.js";
import { eggerTest } from "./pubbias.js";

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
const placeOf = arm => arm.place ?? arm.row ?? 0;
const treatmentsOf = studies => [...new Set(studies.flatMap(s => s.arms).sort((a, b) => placeOf(a) - placeOf(b)).map(a => a.treatment))];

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

// ================= REPORTED EFFECTS =================
export const NETWORK_EFFECTS = ["HR", "OR", "RR", "RD", "IRR", "MD", "SMD"];
export const NETWORK_RATIOS = ["HR", "OR", "RR", "IRR"];
const NO_STUDY_EFFECTS = "No study can be used: each needs the effect of every pair of its treatments, with a CI or an SE, and values that fit together.";

// se: a CI and an SE of the same effect that differ by more than this do not fit together; misfit: above it, the effects of a study are to be checked; the others: see consistency()
const LIMITS = { se: 0.1, misfit: 0.15, variance: 1e-10, lambda: 0.25, eigen: 0.05 };
// A value that is exactly at its limit is within it, whatever the rounding errors say: these depend on the order of the rows
const above = (x, limit) => x > limit * (1 + 1e-9), atLeast = (x, limit) => x >= limit * (1 - 1e-9);

// What is wrong with a row: { field: message }. null, undefined, NaN and "" are empty; anything else that is not a finite number is an error, never the same as empty
const EFFECT_NAMES = { effect: "effect", ci_lo: "CI low", ci_hi: "CI high", se: "SE" }, isEmpty = x => x === null || x === undefined || x === "" || Number.isNaN(x);
function effectErrors(row, type) {
  const errors = {}, { ci_lo, ci_hi, se } = row, isRatio = NETWORK_RATIOS.includes(type);
  if (isBlank(row.study)) errors.study = "the study has no name";
  for (const f of ["treat1", "treat2"]) if (isBlank(row[f])) errors[f] = "the treatment has no name";
  if (!errors.treat1 && String(row.treat1) === String(row.treat2)) errors.treat2 = "a treatment cannot be compared with itself";
  for (const [f, name] of Object.entries(EFFECT_NAMES)) {
    if (isEmpty(row[f])) continue;
    if (!Number.isFinite(row[f])) errors[f] = `${name} must be numeric`;
    else if ((f === "se" || isRatio) && !(row[f] > 0)) errors[f] = `${name} must be > 0`;
  }
  if (isEmpty(row.effect)) errors.effect = "effect is missing";
  if (isEmpty(ci_lo) !== isEmpty(ci_hi)) { const f = isEmpty(ci_lo) ? "ci_lo" : "ci_hi"; errors[f] = `${EFFECT_NAMES[f]} is missing`; }
  else if (isEmpty(ci_lo)) { if (isEmpty(se)) errors.se = "a CI or an SE is needed"; }
  else if (!errors.ci_lo && !errors.ci_hi && !(ci_lo < ci_hi)) errors.ci_lo = "CI low must be below CI high";
  return errors;
}

const Z95 = 1.959963984540054;                              // for a 95% CI. normalQuantile(0.975) is only right to 9 digits

// Can the SEs of a study with three arms or more be true together? se: matrix of the SEs of the pairs, with 0 on the diagonal. Returns { route, armVar, lambda, eigen }; route is null if not.
//   A  the arm variances v, the least-squares solution of vᵢ + vⱼ = Sᵢⱼ, are all positive (above 1e-10 of the largest S), and the smallest eigenvalue `lambda` of V₀⁻¹V is at least 0.25,
//      V being the covariance matrix that follows from S, and V₀ the one that follows from v. For consistent SEs V = V₀, so lambda = 1, also if they are very unequal (up to about 100,000 times)
//   B  or else the smallest eigenvalue of −½JSJ, J = I − 11′/m, other than that of the vector 1 is at least 0.05 of their mean (`eigen`: the ratio). For SEs that are only rounded
//      this is so even if an arm variance is 0 or slightly negative
// The SEs are taken relative to the largest: the answer cannot depend on the unit.
function consistency(se) {
  const m = se.length, most = Math.max(...se.flat()), S = se.map(row => row.map(x => (x / most) ** 2)), sum = list => list.reduce((s, x) => s + x, 0);
  const sums = S.map(sum), v = sums.map(x => (x - sum(sums) / (2 * (m - 1))) / (m - 2)), smallest = A => Math.min(...symmetricEigen(A).values);
  let lambda = NaN;
  if (Math.min(...v) > LIMITS.variance) {
    const order = upTo(m).sort((i, j) => v[i] - v[j]), { V } = studyContrasts({ arms: order.map(index => ({ yi: 0, index })), variances: S }), [first, ...others] = order.map(i => v[i]);
    const L = cholFactor(matrix(m - 1, m - 1, (i, j) => (i === j ? others[i] : 0) + first));
    lambda = smallest(forward(L, transpose(forward(L, V))));
  }
  const H = matrix(m - 1, m, (i, j) => (j <= i ? 1 : j === i + 1 ? -j : 0) / Math.sqrt((i + 1) * (i + 2))), HS = H.map(h => S.map(row => dot(h, row)));      // rows of length 1, at right angles to 1 and to each other
  const centred = HS.map(row => H.map(h => -dot(row, h) / 2)), eigen = smallest(centred) / (sum(centred.map((row, i) => row[i])) / (m - 1));
  return { route: atLeast(lambda, LIMITS.lambda) ? "A" : atLeast(eigen, LIMITS.eigen) ? "B" : null, armVar: v.map(x => x * most * most), lambda, eigen };
}

/**
 * From the table, one row per comparison, to the studies for networkMeta(): the counterpart of networkArms().
 * @param {Object[]} rows - { study, treat1, treat2, effect, ci_lo, ci_hi, se }, the values as numbers, NaN or undefined if empty. effect: of treat1 against treat2, with its 95% CI (normal
 *   distribution), its SE, or both. Ratios: effect and CI are ratios, the SE is that of the logarithm. Rows of a study need not be together, and each pair can be in either direction.
 * @param {string} type   - one of NETWORK_EFFECTS
 * @returns {Object} As from networkArms(), with `rows` instead of `arms`:
 *   error              null, or why there can be no network: another type, a pair twice in one study (`duplicates`: { study, treat1, treat2, rows } for all of them), or no study that
 *                      can be used
 *   data               "effects"
 *   rows               one per row: { ...the row, row (its number, from 0), yi, sei, source, seCI, vi, fitted, misfit, used, errors }. errors: { field: message }, empty if the row itself is
 *                      fine. If it is: yi and sei, effect and SE for the analysis (ratios: logarithms), source of the SE: "se" or "ci", and seCI, that from the CI, NaN without one.
 *                      If the study is used: vi, the variance of the pair in the analysis, fitted, the effect in the analysis, and misfit, |yi − fitted|/√vi. Otherwise these are NaN
 *   studies            the studies that are used: { study, arms, variances, rows, misfit, route, rule, clamped, shared: 0, zero: false }
 *                        arms       { treatment, yi, index, place }, in the order in which the rows name them; yi: the effects, with mean 0. There is no vi
 *                        variances  [p][q]: the variance of arm p against arm q, p and q being the `index` of an arm
 *                        rows       those of `rows` that belong to it
 *                        misfit     the largest of its rows, 0 with two arms
 *                        route, rule   three arms or more: "A" or "B", and { armVar, lambda, eigen }, see consistency(); otherwise null
 *   leftOut            the others: { study, reason }. The first of these that applies:
 *                        "bad_row"        a row with an error (rows: the numbers of all such rows, here and in the next two)
 *                        "outside_ci"     an effect outside its CI
 *                        "se_differs"     a row with a CI and an SE that differ by more than 10% of the SE
 *                        "missing_pair"   no effect for a pair of its treatments (missing: the pairs, as [name, name])
 *                        "contradictory"  the SEs contradict each other (arms: names; rule: as above, armVar in the order of arms)
 *                        "extreme"        numbers too large or too small to calculate with (rows)
 *   misfits            names of the studies with a misfit above 0.15: they are used, but should be checked
 *   clamped            names of the studies with a variance raised to 1e-8; zero: always empty
 *   treatments         those of the studies that are used, in the order of the table (treat1, then treat2 of each row); treatmentsLeftOut: those only in other rows
 */
export function networkContrasts(rows, type) {
  const result = { error: null, type, data: "effects", rows: [], studies: [], leftOut: [], misfits: [], zero: [], clamped: [], duplicates: [], treatments: [], treatmentsLeftOut: [] };
  if (!NETWORK_EFFECTS.includes(type)) return { ...result, error: `Network meta-analysis of reported effects is only available for ${NETWORK_EFFECTS.join(", ")} (got "${type}").` };

  const scale = NETWORK_RATIOS.includes(type) ? Math.log : x => x, byStudy = new Map();
  result.rows = rows.map((r, row) => {
    const errors = effectErrors(r, type), read = { ...r, row, yi: NaN, sei: NaN, source: null, seCI: NaN, vi: NaN, fitted: NaN, misfit: NaN, used: false, errors };
    for (const f of ["study", "treat1", "treat2"]) if (!isBlank(r[f])) read[f] = String(r[f]);
    if (!Object.keys(errors).length) {
      const hasSE = !isEmpty(r.se);
      if (!isEmpty(r.ci_lo)) read.seCI = (scale(r.ci_hi) - scale(r.ci_lo)) / (2 * Z95);
      Object.assign(read, { yi: scale(r.effect), sei: hasSE ? r.se : read.seCI, source: hasSE ? "se" : "ci" });
    }
    if (!isBlank(r.study)) { if (!byStudy.has(read.study)) byStudy.set(read.study, []); byStudy.get(read.study).push(read); }
    return read;
  });

  // Also if one of the two rows has an error: which of them is meant is not for the app to decide
  for (const [study, own] of byStudy) {
    const seen = new Map();
    for (const { treat1, treat2, row } of own) if (!isBlank(treat1) && !isBlank(treat2) && treat1 !== treat2) {
      const key = JSON.stringify([treat1, treat2].sort());
      if (seen.has(key)) seen.get(key).rows.push(row); else seen.set(key, { study, treat1, treat2, rows: [row] });
    }
    result.duplicates.push(...[...seen.values()].filter(d => d.rows.length > 1));
  }
  if (result.duplicates.length) {
    const [{ study, treat1, treat2 }] = result.duplicates;
    return { ...result, error: `Study "${study}" has more than one row that compares "${treat1}" and "${treat2}". A study can have only one row for a pair of treatments, in either direction.` };
  }

  for (const [study, own] of byStudy) {
    const leave = (reason, more) => result.leftOut.push({ study, reason, ...more }), numbers = list => ({ rows: list.map(r => r.row) });
    const bad = own.filter(r => Object.keys(r.errors).length), outside = own.filter(r => !isEmpty(r.ci_lo) && (r.effect < r.ci_lo || r.effect > r.ci_hi)), differ = own.filter(r => r.source === "se" && above(Math.abs(r.seCI / r.sei - 1), LIMITS.se));
    if (bad.length) { leave("bad_row", numbers(bad)); continue; }
    if (outside.length) { leave("outside_ci", numbers(outside)); continue; }
    if (differ.length) { leave("se_differs", numbers(differ)); continue; }

    const places = new Map();
    for (const { treat1, treat2, row } of own) { if (!places.has(treat1)) places.set(treat1, 2 * row); if (!places.has(treat2)) places.set(treat2, 2 * row + 1); }
    const names = [...places.keys()], m = names.length, y = matrix(m, m, () => 0), se = matrix(m, m, (i, j) => i === j ? 0 : NaN), at = new Map(names.map((t, i) => [t, i])), pairs = own.map(r => [r, at.get(r.treat1), at.get(r.treat2)]);
    for (const [r, i, j] of pairs) { y[i][j] = r.yi; y[j][i] = -r.yi; se[i][j] = se[j][i] = r.sei; }
    const missing = names.flatMap((a, i) => names.slice(i + 1).filter((_, j) => Number.isNaN(se[i][i + 1 + j])).map(b => [a, b]));
    if (missing.length) { leave("missing_pair", { missing }); continue; }

    const extreme = own.filter(r => !Number.isFinite(r.yi * r.yi) || !Number.isFinite(r.sei * r.sei) || !(r.sei > 0)), { route, ...rule } = m > 2 && own.every(r => r.sei > 0 && r.sei < Infinity) ? consistency(se) : { route: undefined };
    if (route === null) { leave("contradictory", { arms: names, rule }); continue; }
    if (extreme.length) { leave("extreme", numbers(extreme)); continue; }

    // No effect has a variance below MIN_VAR: as in networkArms(), all arms get the half of what is lacking, so every pair the whole
    const lacking = Math.max(0, MIN_VAR - Math.min(...own.map(r => r.sei ** 2)));
    const effects = y.map(row => row.reduce((s, x) => s + x, 0) / m);
    for (const [r, i, j] of pairs) { const vi = r.sei ** 2 + lacking, fitted = effects[i] - effects[j]; Object.assign(r, { vi, fitted, misfit: Math.abs(r.yi - fitted) / Math.sqrt(vi), used: true }); }
    const misfit = Math.max(...own.map(r => r.misfit)), clamped = lacking > 0;
    result.studies.push({
      study, arms: names.map((treatment, index) => ({ treatment, yi: effects[index], index, place: places.get(treatment) })), variances: se.map((row, i) => row.map((x, j) => i === j ? 0 : x * x + lacking)),
      rows: own, misfit, route: route ?? null, rule: m > 2 ? rule : null, clamped, shared: 0, zero: false,
    });
    if (above(misfit, LIMITS.misfit)) result.misfits.push(study);
    if (clamped) result.clamped.push(study);
  }

  result.treatments = treatmentsOf(result.studies);
  result.treatmentsLeftOut = [...new Set(result.rows.flatMap(r => [r.treat1, r.treat2]))].filter(t => !isBlank(t) && !result.treatments.includes(t));
  if (!result.studies.length) result.error = result.treatmentsLeftOut.length < 2 ? "A network needs at least two treatments." : NO_STUDY_EFFECTS;
  return result;
}

/**
 * The effects of the arms of a study against the first of them, and their covariance matrix: { yi, V }, of all arms but the first.
 * @param {{ arms: { yi: number, vi: number }[], shared: number }} study - from networkArms(), or from networkContrasts(): { arms: { yi, index }[], variances }
 */
export const studyContrasts = ({ arms, shared = 0, variances }) => {
  const [first, ...others] = arms, yi = others.map(a => a.yi - first.yi);
  if (variances) { const S = (p, q) => variances[p.index][q.index]; return { yi, V: others.map((a, i) => others.map((b, j) => i === j ? S(a, first) : (S(a, first) + S(b, first) - S(a, b)) / 2)) }; }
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

// A study as independent effects y with variances v (+ τ²): { set, C, y, v }, and its name and data (`data` below). set: the treatments of its arms, as numbers; row i of C: how y[i] is made from the values of
// these arms, so also how it depends on the treatments. The first arm of the set is the one with the smallest variance, and the others follow in that order: then
// V keeps its digits, however different the variances are, and jacobiEigen() finds them. With reported effects an arm has no variance of its own; the sums of the variances of its pairs
// have the same order.
// arms: { yi, vi, t } in the order of the set, t being the number of the treatment, and shared: the data themselves. With reported effects { yi, index, t }, and `variances`.
function independentEffects(study, numberOf) {
  const { shared, variances } = study, t = a => numberOf.get(a.treatment), bySize = list => list.sort((a, b) => a.size - b.size || a.arm.t - b.arm.t).map(x => x.arm);
  const arms = bySize(study.arms.map(a => variances ? { size: variances[a.index].reduce((s, x) => s + x, 0), arm: { yi: a.yi, index: a.index, t: t(a) } } : { size: a.vi, arm: { yi: a.yi, vi: a.vi, t: t(a) } }));
  const set = arms.map(a => a.t), data = { study: study.study, arms, shared, variances }, { yi, V } = studyContrasts(data), m = yi.length, contrasts = matrix(m, m + 1, (i, j) => j === 0 ? -1 : +(j === i + 1));
  if (m === 1) {                                                             // always in the same direction, so that two treatments are a pooling, with a column of ones
    const sign = set[1] > set[0] ? 1 : -1;
    return { set, C: [[-sign, sign]], y: [sign * yi[0]], v: [V[0][0]], ...data };
  }
  const L = cholFactor(matrix(m, m, (i, j) => i === j ? 1 : 0.5)), { values, vectors: U } = jacobiEigen(forward(L, transpose(forward(L, V))));
  const times = M => { const T = transpose(forward(L, M)); return Array.from(U, u => T.map(column => dot(u, column))); };
  return { set, C: times(contrasts), y: times(yi.map(y => [y])).map(row => row[0]), v: Array.from(values), ...data };
}

// The variance of the difference between two arms of a study of `blocks`, whose effects differ by y
const pairVariance = ({ shared, variances }, p, q, y) => variances ? variances[p.index][q.index] : p.vi + q.vi + shared * y * y;

// The covariance of two contrasts [p, q], p minus q, of the arms of a study of `blocks`, with τ². From arm data the arms have the variances vᵢ + τ²/2, which is the model with V + τ²B;
// with reported effects every pair has S + τ², which is the same
function covarianceOf({ shared, variances }, tau2) {
  if (!variances) return ([p, q], [r, s]) => (p === r) * (p.vi + tau2 / 2) + (q === s) * (q.vi + tau2 / 2) - (p === s) * (p.vi + tau2 / 2) - (q === r) * (q.vi + tau2 / 2) + shared * (p.yi - q.yi) * (r.yi - s.yi);
  const S = (p, q) => p === q ? 0 : variances[p.index][q.index] + tau2;
  return ([p, q], [r, s]) => (S(p, s) + S(q, r) - S(p, r) - S(q, s)) / 2;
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

// The design matrix of the independent effects of these studies, with a column for each of these treatments
const designMatrix = (blocks, treatments) => blocks.flatMap(({ set, C }) => { const at = treatments.map(t => set.indexOf(t)); return C.map(row => at.map(j => j < 0 ? 0 : row[j])); });
const upTo = n => Array.from({ length: n }, (_, i) => i);

// How much was calculated so far, for the tests: p³ for every p × p matrix that is inverted or factored here (not in tau2_metaReg())
export const networkWork = { size: 0 };
// Weighted regression: { beta, vcov, free, Q }, Q = Σwe², or null. free: see typicalVariance() in regression.js
function regress(X, y, w) {
  networkWork.size += X[0].length ** 3;
  const { beta, vcov, rankDeficient, free } = wls(X, y, w);
  if (rankDeficient) return null;
  return { beta, vcov, free, Q: y.reduce((s, yi, i) => s + w[i] * (yi - dot(X[i], beta)) ** 2, 0) };
}
// A row of the design matrix of a network has a few numbers, one per arm of the study, and otherwise zeros. The following leave the zeros out of the sums. For weights that are not too unequal the
// results are those of wls(), regress() and typicalVariance() to the last digit, because the order of the sums is the same. With very unequal weights wls() works with other columns, which
// have fewer zeros, and does more.
const isUneven = w => !(Math.max(...w) <= UNEVEN * Math.min(...w));
// The indices of the numbers of each row that are not 0; Σwxx′; Σwxy; xβ; x′Vx
const filled = X => X.map(row => row.flatMap((x, j) => x === 0 ? [] : [j]));
function crossProducts(X, at, w) {
  const sums = X[0].map(() => Array(X[0].length).fill(0));
  X.forEach((row, i) => { for (const j of at[i]) for (const l of at[i]) if (l >= j) sums[j][l] += w[i] * row[j] * row[l]; });
  sums.forEach((row, j) => { for (let l = 0; l < j; l++) row[l] = sums[l][j]; });
  return sums;
}
const timesEffects = (X, at, w, y) => { const sums = Array(X[0].length).fill(0); X.forEach((row, i) => { for (const j of at[i]) sums[j] += w[i] * row[j] * y[i]; }); return sums; };
const predicted = (row, at, beta) => { let s = 0; for (const j of at) s += row[j] * beta[j]; return s; };
const quadratic = (row, at, V) => { let s = 0; for (const j of at) s += row[j] * predicted(row, at, V[j]); return s; };
function sparseFit(X, at, y, w, invert = matInverse) {
  networkWork.size += X[0].length ** 3;
  const vcov = invert(crossProducts(X, at, w)), XWy = timesEffects(X, at, w, y);
  return vcov && { beta: vcov.map(row => dot(row, XWy)), vcov };
}
function sparseTypical(X, at, w, vcov) {
  const c = w.reduce((s, w, i) => s + w * (1 - w * quadratic(X[i], at[i], vcov)), 0);
  return c > 0 ? (X.length - X[0].length) / c : NaN;
}
// As regress(), { beta, vcov } or null, without column b of X. For weights that are not too unequal the sums over the effects are the same for every b and made only once: also to the last digit
function regressions(X, y, w) {
  if (isUneven(w)) return b => regress(X.map(row => without(row, b)), y, w);
  const at = filled(X), XWX = crossProducts(X, at, w), XWy = timesEffects(X, at, w, y);
  return b => {
    networkWork.size += (XWX.length - 1) ** 3;
    const vcov = matInverse(without(XWX, b).map(row => without(row, b))), right = without(XWy, b);
    return vcov && { beta: vcov.map(row => dot(row, right)), vcov };
  };
}
// Q-profile interval of τ² (qProfileLimits()), with Q of the regression with the weights 1/(v + τ²). The search starts at the typical variance, so the limits are as accurate
// for tiny units as for huge ones. [NaN, NaN] if a number that it needs cannot be calculated
function qProfileInterval(X, y, v, df, alpha, typical) {
  if (!(typical > 0 && typical < Infinity)) return [NaN, NaN];
  let failed = false;
  const Q = tau2 => { const q = regress(X, y, v.map(x => 1 / (x + tau2)))?.Q; if (!Number.isFinite(q)) failed = true; return q; };
  const { lower, upper, empty } = qProfileLimits(Q, df, alpha, typical);
  return failed ? [NaN, NaN] : empty ? [0, 0] : [lower, upper];
}
const without = (row, j) => row.filter((_, i) => i !== j);
const withZero = (row, j) => [...row.slice(0, j), 0, ...row.slice(j)];

const METHODS = ["REML", "ML", "DL", "PM"], CI_METHODS = ["normal", "t"];
const noNetwork = (error, more = {}) => ({
  error, treatments: [], parts: [], k: NaN, effects: NaN, df: NaN, designs: [], direct: [], theta: [], vcov: [], est: [], se: [], cov: [],
  tau2: NaN, tau2Boundary: false, convergence: null, tauCI: [NaN, NaN], I2: NaN, I2CI: [NaN, NaN], typical: NaN, Q: NaN, Qp: NaN, crit: NaN, dist: null, noT: false, predCrit: NaN, method: null, ciMethod: null, alpha: NaN, blocks: [], ...more,
});

const TOO_EXTREME = "The network could not be calculated: the numbers are too extreme.";

// The data of networkMeta() and networkLeaveOneOut() for these studies: the graph, and the independent effects y with the variances v, the weights w0 = 1/v and the design matrix X, with a column
// for every treatment. Or the result of networkMeta() for a network that falls apart
function networkModel(studies) {
  const treatments = treatmentsOf(studies), t = treatments.length, numberOf = new Map(treatments.map((name, i) => [name, i]));
  const sets = studies.map(s => s.arms.map(a => numberOf.get(a.treatment))), k = studies.length, designs = designsOf(sets);
  const parts = partsOf(sets, t).map(p => p.map(i => treatments[i]));
  if (parts.length > 1) return noNetwork(`The network has ${parts.length} separate parts, and no study connects them. ${parts.map((p, i) => `Part ${i + 1}: ${p.join(", ")}.`).join(" ")}`, { treatments, parts, k, designs });
  const blocks = studies.map(s => independentEffects(s, numberOf)), y = blocks.flatMap(b => b.y), v = blocks.flatMap(b => b.v), X = designMatrix(blocks, upTo(t));
  // Any treatment can be the one that the others are compared with here. But if its studies are far less precise than the others, rounding errors hide what the precise ones say.
  // So with very unequal variances the coefficients are not the treatments but the comparisons of the most precise studies that connect all treatments
  const X0 = X.map(row => row.slice(1)), w0 = v.map(x => 1 / x), Z = separateHeavy(X0, w0)?.Z ?? X0, effects = y.length;
  return { treatments, parts, k, designs, sets, blocks, X, Z, y, v, w0, effects, df: effects - (t - 1) };
}

/**
 * Network meta-analysis with random effects and one τ² for all comparisons.
 * @param {Object[]} studies - `studies` of networkArms() or of networkContrasts()
 * @param {{ method?: "REML"|"ML"|"DL"|"PM", ciMethod?: "normal"|"t", alpha?: number }} [opts] - "t": t-distribution with the df of Q
 * @returns {Object} Treatments are given as numbers, their position in `treatments`; use networkComparison() for the results of a comparison.
 *   error          absent, or why there is no result: all numbers are then NaN and the arrays empty. Only if the network has separate parts, or if its numbers are too extreme
 *                  to calculate with, `treatments`, `parts`, `k` and `designs` are given
 *   treatments     names, in the order of the table
 *   parts          the names of the treatments that are connected by studies, for each part of the network. With more than one there is an error
 *   k, effects, df studies; Σ(arms − 1); effects − (treatments − 1)
 *   designs        the sets of treatments that were compared: { treatments, k, studies (positions in `studies`) }
 *   direct[a][b]   number of studies that compare a and b
 *   est[a][b], se[a][b]    effect of a minus that of b (logarithms for HR, OR, RR and IRR), and its SE
 *   theta, vcov    the effects of all treatments minus that of the first one, and their covariance matrix (zeros for the first). Take the SE of a comparison from `se`: if the
 *                  first treatment has only imprecise studies, the same from vcov is a small difference of large numbers
 *   cov[a][b]      only for a > b: the covariances of a minus b with every treatment minus b, in the regression in which all are compared with b. For networkContributions(); from vcov
 *                  they would be small differences of large numbers, as the SEs
 *   tau2, tau2Boundary, convergence     as in meta(). If it did not converge, the numbers are those of the last step
 *   I2             τ²/(τ² + typical), in %, `typical` being the typical variance within studies
 *   tauCI, I2CI    [lower, upper] at the level 1 − alpha, as in meta(). tauCI is the Q-profile interval (Viechtbauer 2007) with the df of Q: it does not depend on the estimator, so
 *                  tau2 can lie outside it (DL, ML, REML). Both limits are 0 if no τ² > 0 fits. I2CI: the formula of I2 at these limits. NaN without convergence
 *   Q, Qp          test of heterogeneity and inconsistency together, χ² with df
 *   crit, dist     of the confidence intervals: "z" or "t". noT: t was asked for, but with df = 0 there is only the normal distribution
 *   predCrit       of the prediction intervals: always t with df
 *   With df = 0 nothing can be said about heterogeneity: tau2 = 0 and Q = 0, but tauCI, I2, I2CI, typical, Qp and predCrit are NaN.
 *   blocks         one per study, see independentEffects(): the data of the model as independent effects
 */
export function networkMeta(studies, { method = "REML", ciMethod = "normal", alpha = 0.05 } = {}) {
  if (!METHODS.includes(method)) return noNetwork(`The τ² estimator of a network must be ${METHODS.slice(0, -1).join(", ")} or ${METHODS.at(-1)} (got "${method}").`);
  if (!CI_METHODS.includes(ciMethod)) return noNetwork(`The confidence intervals of a network must be "normal" or "t" (got "${ciMethod}").`);
  if (!(Number.isFinite(alpha) && alpha > 0 && alpha < 1)) return noNetwork(`alpha must be between 0 and 1 (got ${alpha}).`);
  if (!studies.length) return noNetwork(NO_STUDY);
  for (const { study, arms, variances } of studies) {
    const names = arms.map(a => a.treatment), twice = names.find((t, i) => names.indexOf(t) !== i);
    if (twice !== undefined) return noNetwork(`Study "${study}" has more than one arm with the treatment "${twice}". A study can have only one arm per treatment.`);
    const positive = v => Number.isFinite(v) && v > 0, complete = variances ? arms.every(a => arms.every(b => a === b || positive(variances[a.index]?.[b.index]))) : arms.every(a => positive(a.vi));
    if (arms.length < 2 || !complete || !arms.every(a => Number.isFinite(a.yi))) return noNetwork(`Study "${study}" cannot be used: it needs at least two arms with complete data.`);
  }

  const model = networkModel(studies), { treatments, parts, k, designs, sets, blocks, X, Z, y, v, w0, effects, df } = model, t = treatments.length;
  if (model.error) return model;
  const tooExtreme = () => noNetwork(TOO_EXTREME, { treatments, parts, k, designs }), direct = matrix(t, t, () => 0);
  for (const set of sets) for (const a of set) for (const b of set) if (a !== b) direct[a][b]++;

  // ---- τ², Q and I² ----
  const found = tau2_metaReg(y, v, Z, method), { tau2 } = found;
  const fixed = regress(Z, y, w0);
  if (!fixed) return tooExtreme();
  const typical = df > 0 ? typicalVariance(w0, Z, fixed.vcov, fixed.free) : NaN, Q = df > 0 ? fixed.Q : 0;
  const tauCI = df > 0 && found.converged ? qProfileInterval(Z, y, v, df, alpha, typical) : [NaN, NaN];

  // ---- Estimates ----
  // One regression for each treatment, against which it gives the effects of all others. From a single one, the SE of a comparison of two others would be a difference
  // of variances, which can be far larger than the result
  const w = v.map(x => 1 / (x + tau2)), est = matrix(t, t, () => 0), se = matrix(t, t, () => 0), cov = Array.from({ length: t }, () => []);
  const against = regressions(X, y, w);
  let theta, vcov;
  for (let b = 0; b < t; b++) {
    const fit = against(b);
    if (!fit) return tooExtreme();
    const effect = withZero(fit.beta, b), variance = withZero(fit.vcov.map((row, i) => row[i]), b);
    if (b === 0) { theta = effect; vcov = [Array(t).fill(0), ...fit.vcov.map(row => [0, ...row])]; }
    for (let a = b + 1; a < t; a++) { est[a][b] = effect[a]; est[b][a] = -effect[a]; se[a][b] = se[b][a] = Math.sqrt(variance[a]); cov[a][b] = withZero(fit.vcov[a - 1], b); }
  }
  if (![tau2, Q, ...est.flat()].every(Number.isFinite) || !se.every((row, a) => row.every((x, b) => a === b || Number.isFinite(x) && x > 0))) return tooExtreme();

  const isT = ciMethod === "t" && df > 0;
  return {
    treatments, parts, k, effects, df, designs, direct, theta, vcov, est, se, cov,
    tau2, tau2Boundary: tau2 === 0,
    convergence: { converged: found.converged, iters: found.iters, maxIters: found.maxIters, reason: found.converged ? null : "max_iters", source: "tau2_" + method },
    tauCI, I2: 100 * tau2 / (tau2 + typical), I2CI: tauCI.map(x => 100 * (x / (x + typical))), typical, Q, Qp: df > 0 ? 1 - chiSquareCDF(Q, df) : NaN,
    crit: isT ? tCritical(df, alpha) : normalCritical(alpha), dist: isT ? "t" : "z", noT: ciMethod === "t" && !isT, predCrit: df > 0 ? tCritical(df, alpha) : NaN,
    method, ciMethod, alpha, blocks,
  };
}

// P(more than x) for the distribution of the result
const upperTail = (res, x) => res.dist === "t" ? tCDF(-x, res.df) : normalSF(x);

/**
 * One comparison of a result of networkMeta(): the effect of treatment a minus that of treatment b (their positions in `treatments`).
 * @returns {{ est, se, stat, pval, ciLow, ciHigh, predLow, predHigh, k }} k: the number of studies that compare them directly. All NaN if res has an error.
 */
export function networkComparison(res, a, b) {
  const est = res.est[a]?.[b] ?? NaN, se = a === b ? NaN : res.se[a]?.[b] ?? NaN, stat = est / se, half = res.predCrit * Math.sqrt(se * se + res.tau2);
  return {
    est, se, stat, pval: 2 * upperTail(res, Math.abs(stat)),
    ciLow: est - res.crit * se, ciHigh: est + res.crit * se, predLow: est - half, predHigh: est + half, k: res.direct[a]?.[b] ?? NaN,
  };
}

// ================= CONTRIBUTIONS OF THE STUDIES =================
/**
 * How much does each study contribute to each estimate? Its share of variance: see "Contributions of the studies" at the top.
 * @param {Object} res - from networkMeta()
 * @returns {{ error?: string, studies: string[], share: number[][][] }}
 *   error            absent, or why there is no result: an error of res, or numbers that are too extreme. The arrays are then empty. Without convergence of τ² there are shares, as there
 *                    are the other results: with the τ² of the last step
 *   studies          their names, in the order of `studies` of networkMeta()
 *   share[a][b][i]   the share of study i in the evidence for a minus b, which is that for b minus a (the same array): from 0 to 1, and together 1, but for rounding errors. Treatments as
 *                    numbers. share[a][a]: NaN, there is nothing to estimate
 */
export function networkContributions(res) {
  if (res.error) return { error: res.error, studies: [], share: [] };
  const t = res.treatments.length, share = matrix(t, t, () => res.blocks.map(() => NaN));
  // Root first, then the square: with effects as large as 1e150 the parts themselves would be out of range
  const roots = res.blocks.map(({ v }) => v.map(x => 1 / Math.sqrt(x + res.tau2)));
  for (let a = 0; a < t; a++) for (let b = 0; b < a; b++) {
    const g = res.cov[a][b], se = res.se[a][b];
    share[a][b] = share[b][a] = res.blocks.map(({ set, C }, s) => C.reduce((sum, x, i) => sum + (roots[s][i] * (x.reduce((d, c, j) => d + c * g[set[j]], 0) / se)) ** 2, 0));
    // They add up to 1 by themselves. If not (SDs over some 16 decades), rounding errors are as large as the shares
    if (!(Math.abs(share[a][b].reduce((sum, x) => sum + x, 0) - 1) < 1e-6)) return { error: "The contributions of the studies could not be calculated: the numbers are too extreme.", studies: [], share: [] };
  }
  return { studies: res.blocks.map(b => b.study), share };
}

// ================= INCONSISTENCY =================
// Regression with weights of any size (see networkMeta()): the fitted values, Q, and the typical variance if there are more effects than columns; or null
function fitted(X, y, w) {
  if (!isUneven(w)) {
    const at = filled(X), fit = sparseFit(X, at, y, w);
    if (!fit) return null;
    const values = X.map((row, i) => predicted(row, at[i], fit.beta));
    return { values, Q: y.reduce((s, yi, i) => s + w[i] * (yi - values[i]) ** 2, 0), typical: y.length > X[0].length ? sparseTypical(X, at, w, fit.vcov) : NaN };
  }
  const Z = separateHeavy(X, w)?.Z ?? X, fit = regress(Z, y, w);
  return fit && { values: Z.map(row => dot(row, fit.beta)), Q: fit.Q, typical: y.length > Z[0].length ? typicalVariance(w, Z, fit.vcov, fit.free) : NaN };
}

const pOfQ = (Q, df) => df > 0 ? 1 - chiSquareCDF(Q, df) : NaN, total = list => list.reduce((s, x) => s + x, 0);

// The data of each design: { blocks, treatments, X, y, v, df }, X and df being those of a model with effects of its own
const designGroups = (blocks, designs) => designs.map(({ treatments, studies }) => {
  const own = studies.map(i => blocks[i]), X = designMatrix(own, treatments.slice(1));
  return { blocks: own, treatments, X, y: own.flatMap(b => b.y), v: own.flatMap(b => b.v), df: X.length - X[0].length };
});
// That model: for each design the fitted values, Q and the typical variance. With as many effects as parameters the fitted values are the effects themselves. null if it cannot be fitted
function fitDesigns(groups, tau2) {
  const own = groups.map(g => g.df ? fitted(g.X, g.y, g.v.map(x => 1 / (x + tau2))) : { values: g.y, Q: 0, typical: NaN });
  return own.every(Boolean) ? own : null;
}
// Q between these designs, which connect these treatments; own: from fitDesigns(). Not as the difference of two values of Q, but Σw·(difference of the fitted values)², which is the same
// and loses no digits. null if the network cannot be fitted
function betweenDesigns(groups, own, treatments, tau2) {
  const w = groups.flatMap(g => g.v.map(x => 1 / (x + tau2))), network = fitted(groups.flatMap(g => designMatrix(g.blocks, treatments.slice(1))), groups.flatMap(g => g.y), w), values = own.flatMap(f => f.values);
  return network && total(w.map((w, i) => w * (values[i] - network.values[i]) ** 2));
}

// Q within and between designs, and the test between designs that allows for heterogeneity within them; or null if the numbers are too extreme
function designTests({ blocks, designs, treatments, df }) {
  const groups = designGroups(blocks, designs), dfWithin = total(groups.map(g => g.df)), dfBetween = df - dfWithin;
  const at = tau2 => {
    const own = fitDesigns(groups, tau2), between = own && betweenDesigns(groups, own, upTo(treatments.length), tau2);
    return between === null ? null : { own, within: total(own.map(f => f.Q)), between: dfBetween > 0 ? between : 0 };
  };
  const fixed = at(0);
  if (!fixed) return null;
  // Method of moments: (Q − df)/Σw(1 − h), and Σw(1 − h) of a design is df/typical
  const tau2 = dfWithin > 0 ? Math.max(0, (fixed.within - dfWithin) / total(groups.map((g, i) => g.df ? g.df / fixed.own[i].typical : 0))) : 0, random = tau2 > 0 ? at(tau2) : fixed;
  if (!random || ![fixed.within, fixed.between, tau2, random.between].every(Number.isFinite)) return null;
  const between = dfBetween > 0 ? null : "one_design";
  return {
    within: { Q: fixed.within, df: dfWithin, p: pOfQ(fixed.within, dfWithin), reason: dfWithin > 0 ? null : "one_study" },
    between: { Q: fixed.between, df: dfBetween, p: pOfQ(fixed.between, dfBetween), reason: between },
    random: { Q: random.between, df: dfBetween, p: pOfQ(random.between, dfBetween), tau2, reason: between },
  };
}

/**
 * Which designs carry the heterogeneity and the inconsistency? For each design Q within it, and the Q between designs that is left without it (Krahn et al. 2013), both at τ² = 0, as
 * `within` and `between` of networkInconsistency().
 * @param {Object} res - from networkMeta()
 * @returns {{ error?: string, designs: Object[] }} error: absent, or why there is no result: `designs` is then empty. Without convergence of τ² nothing changes. One element per design, in
 *   the order of res.designs:
 *   treatments, k    as in res.designs: its treatments, as numbers, and its studies
 *   within           { Q, df, p, reason }: heterogeneity between its studies; these add up to `within` of networkInconsistency(). reason: null, or "one_study": then df = 0, Q = 0 and p is NaN
 *   without          { Q, df, p, reason }: inconsistency between the other designs. If they no longer connect all treatments, Q and df are the sums over the parts. reason: null, or
 *                      "nothing_left" the other designs have no inconsistency to test: df = 0, Q = 0 and p is NaN. All there is to test rests on this design
 *                      "same_df"      Q and df are those with the design, which so says nothing about inconsistency. Also if there is none to test in the whole network. Q, df and p are NaN
 *                      "only_design"  there are no other designs. Q, df and p are NaN
 *                      "extreme"      the numbers are too extreme to calculate with. Q, df and p are NaN
 *   lost             the treatments that are only in this design, as numbers
 *   parts            the others, as numbers: those that the other designs connect together. One part if they still connect all; none for the only design
 * netmeta's decomp.design() (Q.inc.detach) also leaves out the designs without which the network loses a treatment or falls apart although df changes; here these have a value.
 */
export function networkDesigns(res) {
  if (res.error) return { error: res.error, designs: [] };
  const groups = designGroups(res.blocks, res.designs), own = fitDesigns(groups, 0), none = { Q: NaN, df: NaN, p: NaN };
  if (!own || !own.every(f => Number.isFinite(f.Q))) return { error: "Q of the designs could not be calculated: the numbers are too extreme.", designs: [] };
  const dfBetween = (designs, parts) => total(designs.map(d => d.treatments.length - 1)) - total(parts.map(p => p.length - 1)), all = dfBetween(groups, [res.treatments]);
  const withoutDesign = (rest, parts) => {
    if (!rest.length) return { ...none, reason: "only_design" };
    const df = dfBetween(rest.map(i => groups[i]), parts);
    if (df === all) return { ...none, reason: "same_df" };
    if (df === 0) return { Q: 0, df, p: NaN, reason: "nothing_left" };
    // Each part is a network of its own. Without more effects than it takes to estimate its comparisons, its Q is 0
    const Q = parts.map(part => {
      const inside = rest.filter(i => part.includes(groups[i].treatments[0])), of = list => inside.map(i => list[i]);
      return dfBetween(of(groups), [part]) ? betweenDesigns(of(groups), of(own), part, 0) ?? NaN : 0;
    });
    return Number.isFinite(total(Q)) ? { Q: total(Q), df, p: pOfQ(total(Q), df), reason: null } : { ...none, reason: "extreme" };
  };
  return {
    designs: res.designs.map(({ treatments, k }, d) => {
      const rest = upTo(groups.length).filter(i => i !== d), left = new Set(rest.flatMap(i => groups[i].treatments)), parts = partsOf(rest.map(i => groups[i].treatments), res.treatments.length).filter(p => left.has(p[0]));
      const { Q } = own[d], { df } = groups[d];
      return { treatments, k, within: { Q, df, p: pOfQ(Q, df), reason: df ? null : "one_study" }, without: withoutDesign(rest, parts), lost: treatments.filter(t => !left.has(t)), parts };
    }),
  };
}

// ================= LEAVE-ONE-OUT =================
// Two changes are equal if they differ by less than this, in SEs, or relative if they are above 1 SE: such differences are only rounding errors (up to 1e-8 with very unequal variances),
// and with them the choice would depend on the order of the rows
const EQUAL_CHANGE = 1e-7;

// The refits. With networkMeta() each of them would take one regression per treatment: a minute for 100 treatments and 130 studies. Here the interval of τ² and the SEs that are not shown are not
// calculated, the zeros of the design matrix are left out of the sums of τ², too, and all estimates come from one regression (lightEstimates()). τ², I² and Q are those of networkMeta() and
// networkInconsistency() to the last digit.

// The inverse from the Cholesky factor, as cholInverse()
function inverseOf(L) {
  const p = L.length, left = filled(L.map((row, i) => Array.from(row, (x, j) => j < i ? x : 0))), below = L.map(() => []), inverse = L.map(() => Array(p).fill(0)), x = new Float64Array(p);
  left.forEach((list, i) => { for (const j of list) below[j].push(i); });
  for (let c = 0; c < p; c++) {
    x.fill(0); x[c] = 1;
    for (let i = c; i < p; i++) { let s = x[i]; const row = L[i]; for (const j of left[i]) s -= row[j] * x[j]; x[i] = s / row[i]; }
    for (let i = p - 1; i >= 0; i--) { let s = x[i]; for (const j of below[i]) s -= L[j][i] * x[j]; x[i] = s / L[i][i]; inverse[i][c] = x[i]; }
  }
  return inverse;
}

// τ² as from tau2_metaReg(y, v, X, method), and Q and the typical variance as from regress() and typicalVariance(), for weights that are not too unequal: { found, Q, typical } or null
function sparseModel(y, v, X, w0, df, method) {
  const at = filled(X), centred = X.every(row => Math.abs(row[0] / X[0][0] - 1) < 1e-12) ? fromTypical(y) : y;
  const forTau2 = w => {
    const f = sparseFit(X, at, centred, w, A => { const L = cholFactor(A); return L ? inverseOf(L) : matInverse(A); });
    return f && { e: centred.map((y, i) => y - predicted(X[i], at[i], f.beta)), free: X.map((row, i) => 1 - w[i] * quadratic(row, at[i], f.vcov)), W: w.reduce((s, x) => s + x, 0), vcov: f.vcov };
  };
  const random = tau2 => forTau2(v.map(x => 1 / (x + tau2))), moments = () => tau2Core_DL(v, () => forTau2(w0), df);
  const found = df <= 0 ? { tau2: 0, converged: true } : method === "REML" ? tau2Core_REML(v, random, moments()) : method === "ML" ? tau2Core_ML(v, random, moments()) : method === "PM" ? tau2Core_PM(v, random, df) : { tau2: moments(), converged: true };
  const fixed = sparseFit(X, at, y, w0);
  if (!fixed) return null;
  return { found, Q: y.reduce((s, yi, i) => s + w0[i] * (yi - predicted(X[i], at[i], fixed.beta)) ** 2, 0), typical: df > 0 ? sparseTypical(X, at, w0, fixed.vcov) : NaN };
}

// The estimates of all comparisons from one regression, and the SE of any one of them: { est(a, b), se(a, b) }, or null. The base is the treatment with the most information: against one whose
// studies are far less precise than the others, the effects are large numbers, and the differences between them lose digits.
// The SE of a minus b comes from the regression in which one of them is the base, the one with more information: from another base it would be a difference of variances.
// Very unequal weights: the coefficients are comparisons of the most precise studies, and effect and SE of a minus b come from the difference of its rows of T, which keeps the digits.
function lightEstimates(X, y, w) {
  const t = X[0].length, information = X[0].map((_, j) => X.reduce((s, row, i) => s + w[i] * row[j] ** 2, 0)), base = information.indexOf(Math.max(...information));
  const basis = isUneven(w) ? separateHeavy(X.map(row => without(row, base)), w) : null;
  if (basis) {
    const fit = sparseFit(basis.Z, filled(basis.Z), y, w), rows = [...basis.T.slice(0, base), Array(t - 1).fill(0), ...basis.T.slice(base)], of = (a, b) => rows[a].map((x, j) => x - rows[b][j]);
    return fit && { est: (a, b) => dot(of(a, b), fit.beta), se: (a, b) => { const c = of(a, b); return Math.sqrt(dot(c, fit.vcov.map(row => dot(row, c)))); } };
  }
  const at = filled(X), all = crossProducts(X, at, w), against = b => { networkWork.size += (t - 1) ** 3; return cholFactor(without(all, b).map(row => without(row, b))); }, L = against(base);
  if (!L) return null;
  const effects = withZero(cholSolveVec(L, without(timesEffects(X, at, w, y), base)), base);
  return {
    est: (a, b) => effects[a] - effects[b],
    se: (a, b) => {
      const [c, other] = information[a] > information[b] ? [a, b] : [b, a], L = against(c), unit = without(upTo(t).map(j => +(j === other)), c);
      return L ? Math.sqrt(cholSolveVec(L, unit)[unit.indexOf(1)]) : NaN;
    },
  };
}

// The network of these studies, without what networkLeaveOneOut() does not use: an error as from networkMeta(), or { treatments, parts, df, blocks, designs, converged, tau2, I2, est, se }
function refit(studies, method) {
  const model = networkModel(studies);
  if (model.error) return model;
  const { treatments, parts, k, designs, blocks, X, Z, y, v, w0, df } = model, tooExtreme = () => noNetwork(TOO_EXTREME, { treatments, parts, k, designs });
  const withHeavy = () => { const fixed = regress(Z, y, w0); return fixed && { found: tau2_metaReg(y, v, Z, method), Q: fixed.Q, typical: df > 0 ? typicalVariance(w0, Z, fixed.vcov, fixed.free) : NaN }; };
  const fit = isUneven(w0) ? withHeavy() : sparseModel(y, v, Z, w0, df, method);
  if (!fit) return tooExtreme();
  const { found: { tau2, converged }, Q, typical } = fit, estimates = lightEstimates(X, y, v.map(x => 1 / (x + tau2)));
  if (!estimates || !Number.isFinite(tau2) || df > 0 && !Number.isFinite(Q)) return tooExtreme();
  return { treatments, parts, df, blocks, designs, converged, tau2, I2: df > 0 ? 100 * tau2 / (tau2 + typical) : NaN, ...estimates };
}

/**
 * What changes without each study? The same analysis (the estimator of res) of the other studies.
 * @param {Object}   res     - from networkMeta()
 * @param {Object[]} studies - those that res was made from, in the same order
 * @returns {{ error?: string, reason: null|"one_study", studies: Object[] }} error: absent, or why there is no result: an error of res, or other studies than those of res. reason "one_study":
 *   there is no study but one. `studies` is empty in both cases. Otherwise one element per study, in their order. Treatments are numbers, their position in res.treatments:
 *   study       its name
 *   k, df       studies that are left, and the df of their Q; df is NaN with reason "parts", and can be with "extreme"
 *   tau2, I2    without the study. With df = 0 nothing can be said about heterogeneity: tau2 = 0 and I2 is NaN
 *   random      as in networkInconsistency(): the test between designs that allows for heterogeneity within them, { Q, df, p, tau2, reason }. reason "one_design": nothing to test, df = 0,
 *               Q = 0 and p is NaN. "extreme": the numbers are too extreme for it, and all are NaN
 *   largest     of all comparisons of the treatments that are left, the one that changes most: { a, b, from, to, seTo, change }. The effects are a minus b, with a before b in res.treatments:
 *               from of all studies and to without this one, with its SE; change = (to − from)/SE, the SE being that of all studies. If several change equally (EQUAL_CHANGE), the
 *               first in the order first–second, first–third, …, second–third, … treatment. It can be 0 but for rounding errors, for example if the study was the only one with a treatment
 *   lost        the treatments that are only in this study: the results are for the others
 *   parts       the treatments that are left, as the other studies connect them: one part, or more with reason "parts"
 *   reason      null, or why there are no results: all numbers but k (and df) are then NaN, and a and b are null
 *                 "parts"           the others fall into separate parts
 *                 "no_convergence"  their τ² did not converge
 *                 "extreme"         the numbers are too extreme to calculate with
 * If τ² of res itself did not converge, its estimates (`from`) and SEs are those of the last step, as everywhere else.
 */
export function networkLeaveOneOut(res, studies) {
  if (res.error) return { error: res.error, reason: null, studies: [] };
  if (studies.length !== res.k || studies.some((s, i) => s.study !== res.blocks[i].study)) return { error: "These are not the studies of this network.", reason: null, studies: [] };
  if (res.k === 1) return { reason: "one_study", studies: [] };
  const numberOf = new Map(res.treatments.map((name, i) => [name, i])), noTest = { Q: NaN, df: NaN, p: NaN, tau2: NaN, reason: "extreme" };
  return {
    reason: null,
    studies: studies.map((left, i) => {
      // The treatments of the others can have other numbers, if their first row is in the study that is left out
      const m = refit(studies.filter((_, j) => j !== i), res.method), place = new Map(m.treatments.map((name, j) => [numberOf.get(name), j]));
      const base = { study: left.study, k: res.k - 1, df: m.df, lost: upTo(res.treatments.length).filter(a => !place.has(a)), parts: m.parts.map(p => p.map(name => numberOf.get(name)).sort((a, b) => a - b)) };
      const none = reason => ({ ...base, tau2: NaN, I2: NaN, random: { ...noTest, reason: null }, largest: { a: null, b: null, from: NaN, to: NaN, seTo: NaN, change: NaN }, reason });
      if (m.error) return none(m.parts.length > 1 ? "parts" : "extreme");
      if (!m.converged) return none("no_convergence");

      const order = [...place.keys()].sort((a, b) => a - b);
      const changes = order.flatMap((a, x) => order.slice(x + 1).map(b => { const to = m.est(place.get(a), place.get(b)); return { a, b, to, change: (to - res.est[a][b]) / res.se[a][b] }; }));
      const most = changes.reduce((x, c) => Math.max(x, Math.abs(c.change)), 0), largest = changes.find(c => Math.abs(c.change) >= most - EQUAL_CHANGE * Math.max(1, most));
      const seTo = largest ? m.se(place.get(largest.a), place.get(largest.b)) : NaN;
      if (!Number.isFinite(most) || !(seTo > 0 && seTo < Infinity) || m.df > 0 && !Number.isFinite(m.I2)) return none("extreme");
      return { ...base, tau2: m.tau2, I2: m.I2, random: designTests(m)?.random ?? noTest, largest: { a: largest.a, b: largest.b, from: res.est[largest.a][largest.b], to: largest.to, seTo, change: largest.change }, reason: null };
    }),
  };
}

// The studies with both treatments: Σwy/Σw of the differences between the two arms, w = 1/(v + τ²): { est, v }
function directEvidence({ blocks, tau2 }, a, b) {
  let sum = 0, weights = 0;
  for (const block of blocks) {
    const p = block.arms.find(x => x.t === a), q = block.arms.find(x => x.t === b);
    if (!p || !q) continue;
    const y = p.yi - q.yi, w = 1 / (pairVariance(block, p, q, y) + tau2);
    sum += w * y; weights += w;
  }
  return { est: sum / weights, v: 1 / weights };
}

// Everything else that the studies say about a minus b, δ: { est, v, linked }. est and v are NaN if that is nothing.
// Studies without both arms give their independent effects. In a study with both and more arms, contrast i of the others is made independent of the difference d between the two:
// cᵢ − γᵢd, with γᵢ = Cov(cᵢ, d)/Var(d).
//
// linked: are the two compared by other studies, or does a third treatment of a study with both belong to the studies that a or b belongs to? If not, a treatment (or a group of
// treatments that other studies compare) is only tied to a weighted mean of a and b, which says nothing about δ, or only because the weights in two studies are not the same
// (or, for SMD, because of the covariance that comes from the shared SD).
// So the effects of such a group are measured from its weighted mean in one of the studies: the column of δ then has the differences between the weights, 0 if there are none.
function indirectEvidence({ blocks, tau2, treatments: { length: t } }, a, b) {
  const both = set => set.includes(a) && set.includes(b), without = blocks.filter(x => !both(x.set)), multi = blocks.filter(x => x.set.length > 2 && both(x.set));
  const part = Array(t), inLoop = () => part[a] === part[b];
  partsOf(without.map(x => x.set), t).forEach((p, i) => p.forEach(j => { part[j] = i; }));
  const linked = inLoop() || multi.some(({ set }) => set.some(j => j !== a && j !== b && (part[j] === part[a] || part[j] === part[b])));

  // The effect of treatment j is the coefficient of its own + mean[j]·δ; for a and b only the second part
  const mean = Array(t).fill(NaN);
  part.forEach((p, j) => { if (inLoop()) mean[j] = +(j === a); else if (p === part[a]) mean[j] = 1; else if (p === part[b]) mean[j] = 0; });
  for (const block of multi) {
    const { arms } = block, cov = covarianceOf(block, tau2), of = j => arms.find(x => x.t === j), d = [of(a), of(b)];
    for (const x of arms) if (Number.isNaN(mean[x.t])) { const weight = cov([x, d[1]], d) / cov(d, d); part.forEach((p, j) => { if (p === part[x.t]) mean[j] = weight; }); }
  }

  const others = upTo(t).filter(j => j !== a && j !== b), X = designMatrix(without, others), y = without.flatMap(x => x.y), w = without.flatMap(x => x.v.map(v => 1 / (v + tau2)));
  const own = without.flatMap(({ set, C }) => C.map(c => inLoop() && set.includes(a) ? c[set.indexOf(a)] : 0));
  X.forEach((row, i) => row.push(own[i]));
  for (const block of multi) {
    // The contrasts: the less precise of a and b against the other one, then every other arm against the most precise arm. So no variance is a small difference of large numbers
    const { arms } = block, cov = covarianceOf(block, tau2), [near, far] = arms.filter(x => x.t === a || x.t === b), d = [far, near], sign = far.t === a ? 1 : -1, contrasts = arms.slice(1).filter(x => x !== far).map(x => [x, arms[0]]);
    const variance = cov(d, d), gamma = contrasts.map(c => cov(c, d) / variance), L = cholFactor(contrasts.map((c, i) => contrasts.map((e, j) => cov(c, e) - gamma[i] * cov(e, d))));
    if (!L) return { est: NaN, v: NaN, linked };
    const data = contrasts.map(([p, q], i) => [p.yi - q.yi - gamma[i] * (far.yi - near.yi), ...others.map(j => (p.t === j) - (q.t === j)), mean[p.t] - mean[q.t] - sign * gamma[i]]);
    forward(L.map(row => row.map((x, j) => x / L[j][j])), data).forEach(([value, ...row], i) => { y.push(value); X.push(row); w.push(1 / L[i][i] ** 2); });
  }
  const fit = regress(X, y, w);
  return { est: fit?.beta.at(-1) ?? NaN, v: fit?.vcov.at(-1).at(-1) ?? NaN, linked };
}

// Below this part of the evidence, what is only due to unequal weights (see indirectEvidence()) cannot be told from rounding errors and has no use. The limit of netsplit()
const LEAST_INDIRECT = Math.sqrt(Number.EPSILON);

/**
 * Do direct and indirect evidence agree? For the whole network, and for every comparison.
 * @param {Object} res - from networkMeta()
 * @returns {Object}
 *   error         absent, or why there is no result: all numbers are then NaN and `comparisons` is empty
 *   within        heterogeneity between studies of the same design: { Q, df, p, reason }, at τ² = 0. reason: null, or "one_study": no design has more studies than it takes to
 *                 estimate its effects, so df = 0, Q = 0 and p is NaN
 *   between       inconsistency between designs, the same at τ² = 0. reason "one_design": there is no loop of different designs, as in a tree
 *   random        the same with heterogeneity within designs (design-by-treatment interaction): { Q, df, p, tau2, reason }. tau2: of the model with effects of its own for each design,
 *                 by the method of moments (DL), whatever the estimator of res is. With within.df = 0 it cannot be estimated: then it is 0, and the test is the same as `between`
 *   comparisons   one for each pair of treatments a < b, as numbers: { a, b, k, est, se, direct, seDirect, indirect, seIndirect, diff, seDiff, stat, pval, share, reason }.
 *                 All effects are a minus b; est and se are those of the network, k is the number of studies with both, diff is direct minus indirect. pval: normal, or t with the df of
 *                 res if its intervals use t. share: V_net/V_dir, the share of the direct evidence; not to be shown as
 *                 such with "one_design", where it can be below 1 although there is no other evidence (a multi-arm design with unequal weights). With a reason there is no test (diff, seDiff, stat and pval are NaN):
 *                   "no_direct"    no study compares the two: the network estimate is the indirect one, and share = 0
 *                   "one_design"   there is direct evidence, and no other design says anything about the two: no loop, or only that within a multi-arm study
 *                   "no_indirect"  the comparison is part of a loop of designs, but still the other designs say nothing about the difference between the two (share = 1)
 *                   "extreme"      the numbers are too extreme to calculate the indirect estimate
 */
export function networkInconsistency(res) {
  const noTest = { Q: NaN, df: NaN, p: NaN, reason: null }, none = error => ({ error, within: noTest, between: noTest, random: { ...noTest, tau2: NaN }, comparisons: [] });
  if (res.error) return none(res.error);
  const tests = designTests(res), t = res.treatments.length;
  if (!tests) return none("The tests of inconsistency could not be calculated: the numbers are too extreme.");

  // Does any other design say something about the treatments of this one? Only if two of them are still connected without it
  const hasLoop = res.designs.map((d, i) => partsOf(res.designs.filter((_, j) => j !== i).map(x => x.treatments), t).some(p => d.treatments.filter(x => p.includes(x)).length > 1));
  const comparisons = [];
  for (let a = 0; a < t; a++) for (let b = a + 1; b < t; b++) {
    const k = res.direct[a][b], est = res.est[a][b], se = res.se[a][b];
    const row = { a, b, k, est, se, direct: NaN, seDirect: NaN, indirect: NaN, seIndirect: NaN, diff: NaN, seDiff: NaN, stat: NaN, pval: NaN, share: 0, reason: null };
    comparisons.push(row);
    if (!k) { Object.assign(row, { indirect: est, seIndirect: se, reason: "no_direct" }); continue; }
    const direct = directEvidence(res, a, b);
    Object.assign(row, { direct: direct.est, seDirect: Math.sqrt(direct.v), share: se * se / direct.v });
    if (!hasLoop[res.designs.findIndex(d => d.treatments.includes(a) && d.treatments.includes(b))]) { row.reason = "one_design"; continue; }
    const indirect = indirectEvidence(res, a, b), share = indirect.v / (indirect.v + direct.v);
    if (!indirect.linked && !(direct.v / (indirect.v + direct.v) >= LEAST_INDIRECT)) { Object.assign(row, { share: 1, reason: "no_indirect" }); continue; }
    if (!(indirect.v > 0 && Number.isFinite(indirect.est) && Number.isFinite(share))) { row.reason = "extreme"; continue; }
    const diff = direct.est - indirect.est, seDiff = Math.sqrt(direct.v + indirect.v), stat = diff / seDiff;
    Object.assign(row, { indirect: indirect.est, seIndirect: Math.sqrt(indirect.v), diff, seDiff, stat, pval: 2 * upperTail(res, Math.abs(stat)), share });
  }
  return { ...tests, comparisons };
}

// ================= RANKING =================
/**
 * P-scores (Rücker & Schwarzer 2015): the mean, over all other treatments, of the certainty that this one is better, which is one minus the one-sided p-value.
 * @param {Object}  res         - from networkMeta(). With t intervals the p-values are those of the t-distribution
 * @param {boolean} smallIsGood - are small values of the outcome better? There is no default: anything but true or false is an error
 * @returns {{ error?: string, smallIsGood: boolean|null, ranking: { treatment: number, score: number }[] }} ranking: from best to worst; treatments with the same score (to 12 decimals)
 *   in the order of the table. Empty if there is an error
 */
export function networkRanking(res, smallIsGood) {
  if (typeof smallIsGood !== "boolean") return { error: "Choose whether small or large values are better: without that, the treatments cannot be ranked.", smallIsGood: null, ranking: [] };
  if (res.error) return { error: res.error, smallIsGood, ranking: [] };
  const others = res.treatments.length - 1, rounded = x => Math.round(x * 1e12);
  const ranking = res.est.map((row, a) => ({ treatment: a, score: row.reduce((s, est, b) => b === a ? s : s + upperTail(res, (smallIsGood ? est : -est) / res.se[a][b]), 0) / others }));
  return { smallIsGood, ranking: ranking.sort((p, q) => rounded(q.score) - rounded(p.score) || p.treatment - q.treatment) };
}

// All effects together as centre + factor·z, z independent and standard normal: the coefficients of the regression are drawn. With very unequal variances these are the comparisons of the
// most precise studies (see networkModel()), so that every difference keeps its digits. Returns null unless every difference has the estimate and the SE of res,
// also after the rounding of the effects themselves, which are drawn first: at most 1% of the SE
function jointDistribution({ blocks, tau2, treatments: { length: t }, est, se }) {
  const X = designMatrix(blocks, upTo(t).slice(1)), w = blocks.flatMap(b => b.v.map(v => 1 / (v + tau2))), { Z, T } = separateHeavy(X, w) ?? { Z: X, T: matrix(t - 1, t - 1, (i, j) => +(i === j)) };
  const fit = regress(Z, blocks.flatMap(b => b.y), w), L = fit && cholFactor(fit.vcov);
  if (!L) return null;
  const columns = transpose(L.map(row => Array.from(row))), centre = [0, ...T.map(row => dot(row, fit.beta))], factor = [Array(t - 1).fill(0), ...T.map(row => columns.map(c => dot(row, c)))];
  const rounding = upTo(t).map(a => Number.EPSILON * Math.max(Math.abs(centre[a]), ...factor[a].map(Math.abs)));
  const fits = (a, b) => Math.max(rounding[a], rounding[b]) < 0.01 * se[a][b] && Math.abs((centre[a] - centre[b] - est[a][b]) / se[a][b]) < 1e-6 && Math.abs(Math.hypot(...factor[a].map((x, j) => (x - factor[b][j]) / se[a][b])) - 1) < 1e-6;
  return upTo(t).every(a => upTo(a).every(b => fits(a, b))) ? { centre, factor } : null;
}

const RANK_DRAWS = 1e5, RANK_SEED = 12345;
/**
 * The probability of every rank for every treatment: see "Ranks" at the top. Always the same for the same res, as the draws have a fixed seed.
 * @param {Object}  res         - from networkMeta()
 * @param {boolean} smallIsGood - are small values of the outcome better? As in networkRanking(): anything but true or false is an error
 * @returns {{ error?: string, smallIsGood: boolean|null, draws: number, ranks: number[][] }}
 *   error        absent, or why there is no result: an error of res, no direction, or numbers that are too extreme. `ranks` is then empty and draws is 0. Without convergence of τ² there are
 *                ranks, as there are P-scores: with the τ² of the last step
 *   draws        how many there were. The standard error of a probability p is √(p(1 − p)/draws): at most 0.0016
 *   ranks[a][r]  the probability that treatment a (its position in `treatments`) has rank r + 1; the first is the best. Each row and each column adds up to 1
 */
export function networkRanks(res, smallIsGood) {
  const { error, smallIsGood: direction } = networkRanking(res, smallIsGood), none = error => ({ error, smallIsGood: direction, draws: 0, ranks: [] });
  if (error) return none(error);
  const joint = jointDistribution(res), t = res.treatments.length, p = t - 1;
  if (!joint) return none("The probabilities of the ranks could not be calculated: the numbers are too extreme.");

  const random = mulberry32(RANK_SEED);
  let spare = NaN;
  const normal = () => {                                                      // Box & Muller: two at a time
    if (!Number.isNaN(spare)) { const x = spare; spare = NaN; return x; }
    const r = Math.sqrt(-2 * Math.log(1 - random())), angle = 2 * Math.PI * random();
    spare = r * Math.sin(angle);
    return r * Math.cos(angle);
  };
  // √(χ²/df), by the rejection method of Marsaglia & Tsang (2000) for gamma variables, which needs a shape of at least 1: with df = 1 that of 3 df times U²
  const shape = res.df / 2 + (res.df === 1), d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  const chi = () => {
    for (;;) {
      const x = normal(), v = (1 + c * x) ** 3;
      if (v > 0 && Math.log(1 - random()) < x * x / 2 + d * (1 - v + Math.log(v))) return Math.sqrt(2 * d * v * (res.df === 1 ? (1 - random()) ** 2 : 1) / res.df);
    }
  };

  // A draw from the t-distribution is centre + factor·z/chi. Times chi, that has the same order
  const sign = smallIsGood ? 1 : -1, centre = Float64Array.from(joint.centre, x => sign * x), factor = Float64Array.from(joint.factor.flat(), x => sign * x);
  const z = new Float64Array(p), value = new Float64Array(t), better = new Int32Array(t), counts = matrix(t, t, () => 0), isT = res.dist === "t";
  for (let draw = 0; draw < RANK_DRAWS; draw++) {
    for (let j = 0; j < p; j++) z[j] = normal();
    const scale = isT ? chi() : 1;
    for (let a = 0; a < t; a++) { let x = scale * centre[a]; for (let j = 0; j < p; j++) x += factor[a * p + j] * z[j]; value[a] = x; }
    better.fill(0);
    for (let a = 1; a < t; a++) for (let b = 0; b < a; b++) better[value[b] < value[a] ? a : b]++;
    for (let a = 0; a < t; a++) counts[a][better[a]]++;
  }
  return { smallIsGood, draws: RANK_DRAWS, ranks: counts.map(row => row.map(n => n / RANK_DRAWS)) };
}

// ================= FUNNEL PLOT =================
/**
 * The comparison-adjusted funnel plot (Chaimani et al. 2013): one point per pair of arms of every study, and Egger's regression as a test of small-study effects.
 * @param {Object} res - from networkMeta()
 * @param {{ comparisons?: "reference"|"all", reference?: number }} [opts] - "reference": only the comparisons with this treatment (its position in `treatments`), as the effect of the other
 *   one minus that of the reference. "all": every comparison, as the effect of the treatment that comes later in the table minus that of the earlier one
 * @returns {Object}
 *   error         absent, or why there is no plot: an error of res, or an option that cannot be used. points and comparisons are then empty, and all numbers NaN. Without convergence of τ²
 *                 there is a plot, as there are the other results: the numbers are those of the last step
 *   choice, reference     as in opts; reference is null with "all"
 *   points        { study, name, a, b, effect, centre, x, se }: study is the position in `studies` and name its name; the effect is a minus b, treatments as numbers, on the scale of the
 *                 analysis; centre is the direct estimate of the comparison, x = effect − centre, and se the SE of the effect without τ². By study
 *   comparisons   { a, b, k, direct, seDirect, alone }: k studies compare the two, direct is their pooled effect (weights 1/(se² + τ²), as in networkInconsistency()).
 *                 alone: only one study, so that x is 0, whatever the study found
 *   counts        { studies, points, comparisons, alone }: studies with a point, and comparisons with one study
 *   test          { k, points, est, se, t, df, p, slope, reason }: k studies, and the intercept of the regression of x/se on 1/se. est > 0: small studies favour larger x. The line in the plot is
 *                 x = slope + est·se. The SE is robust (CR2, a study is a cluster), with Satterthwaite df. If there is a reason, there is no test and the numbers are NaN:
 *                   "few_studies"     fewer than 3 studies
 *                   "all_zero"        every point is at 0
 *                   "one_difference"  only one comparison has more than one study, and it has two. Their points are then d·w₂/(w₁ + w₂) and −d·w₁/(w₁ + w₂) and all others are 0, so |t|, df
 *                                     and p are the same for every difference d between the two studies: they show only the SEs and τ²
 *                   "equal_se"        all SEs are equal
 *                   "undetermined"    without one of the studies the intercept could not be estimated, as with equal SEs in all others
 *                   "uninformative"   |t|, df and p would be the same for any other effects in the same studies, with these SEs and τ²: the general form of "one_difference", see
 *                                     dependsOnEffects(). For example if the SEs are equal within every comparison with more than one study: then the intercept is always 0
 *                   "no_variance"     no residuals: all points are on a line
 *                   "extreme"         the numbers are too extreme to calculate with
 */
export function networkFunnel(res, { comparisons: choice = "reference", reference = 0 } = {}) {
  const noTest = { k: NaN, points: NaN, est: NaN, se: NaN, t: NaN, df: NaN, p: NaN, slope: NaN, reason: null };
  const none = error => ({ error, choice, reference: choice === "all" ? null : reference, points: [], comparisons: [], counts: { studies: NaN, points: NaN, comparisons: NaN, alone: NaN }, test: noTest });
  if (res.error) return none(res.error);
  if (choice !== "reference" && choice !== "all") return none(`The comparisons of the funnel plot must be "reference" or "all" (got "${choice}").`);
  const t = res.treatments.length;
  if (choice === "reference" && !(Number.isInteger(reference) && reference >= 0 && reference < t)) return none(`The reference of the funnel plot is not one of the treatments (got ${reference}).`);

  const comparisons = [], of = new Map();
  for (let b = 0; b < t; b++) for (let a = 0; a < t; a++) if (res.direct[a][b] && (choice === "all" ? a > b : b === reference)) {
    const k = res.direct[a][b], { est, v } = directEvidence(res, a, b), comparison = { a, b, k, direct: est, seDirect: Math.sqrt(v), alone: k === 1 };
    comparisons.push(comparison); of.set(a * t + b, comparison);
  }
  const points = [], sizes = [];                                              // sizes: of the two numbers of which an effect is the difference
  res.blocks.forEach((block, study) => {
    const arms = [...block.arms].sort((p, q) => p.t - q.t);
    for (const q of arms) for (const p of arms) {
      const c = of.get(p.t * t + q.t);
      if (!c) continue;
      const effect = p.yi - q.yi, centre = c.alone ? effect : c.direct;
      sizes.push(Math.abs(p.yi) + Math.abs(q.yi));
      points.push({ study, name: block.study, a: c.a, b: c.b, effect, centre, x: effect - centre, se: Math.sqrt(pairVariance(block, p, q, effect)) });
    }
  });
  if (!points.every(p => Number.isFinite(p.x) && Number.isFinite(p.se) && p.se > 0)) return none("The funnel plot could not be calculated: the numbers are too extreme.");
  const counts = { studies: new Set(points.map(p => p.study)).size, points: points.length, comparisons: comparisons.length, alone: comparisons.filter(c => c.alone).length };
  return { choice, reference: choice === "all" ? null : reference, points, comparisons, counts, test: { ...noTest, k: counts.studies, points: counts.points, ...smallStudyTest(points, comparisons, counts.studies, sizes, res.tau2) } };
}

// Egger's regression of points with these x: { singularMatrix } with equal SEs, { error }, or the numbers of the test, NaN if there are none, and `undetermined`.
// The robust SE is that of the regression of x/SE on 1/SE without weights. As a regression of x on SE with the weights 1/SE² it is the same fit, but CR2 would give another SE for a study with
// several points (see _addRobust() in pubbias.js, where it is that one).
function eggerOf(points, xs) {
  const { intercept: est, slope, singularMatrix } = eggerTest(points.map(({ se }, i) => ({ yi: xs[i], se })));
  if (singularMatrix) return { singularMatrix };
  const rob = robustWlsResult(points.map(({ se }) => [1, 1 / se]), points.map(() => 1), points.map(({ se }, i) => xs[i] / se), [est, slope], points.map(p => String(p.study)), { correction: "CR2" });
  if (rob.error) return { error: rob.error };
  return { est, se: rob.robustSE[0], t: rob.robustZ[0], df: rob.robustDf[0], p: rob.robustP[0], slope, undetermined: rob.robustUndetermined[0] };
}

// Would other effects, in the same studies and with the same SEs and τ², give another |t|? df depends on the SEs only, so if not, p says nothing about the effects.
// The intercept and the parts of its robust SE (one per study, whose squares are summed) are linear in the effects. So t² is a ratio of two quadratic forms: if it is not the same for all
// effects, it differs between any two sets but for coincidences. Three fixed sets are tried, through the same code as the test itself; the first two nearly always settle it.
// In each, every arm gets a random value of the size of the SE of its most precise pair, so that no x/SE is far larger than the others, and the points are centred like the real ones.
// The limit is 1e-6 in |t| (relative if it is above 1): rounding errors, also of SEs calculated from CIs, change it by less than 1e-12. SEs that are nearly equal change it by about as much
// as they differ, relatively: 1e-3 for the third digit.
function dependsOnEffects(points, comparisons, tau2) {
  let state = 1;
  const random = () => { state = state * 48271 % 2147483647; return state / 2147483647 - 0.5; };       // Park & Miller; exact, so the same everywhere
  const arms = new Map(), key = (p, t) => `${p.study} ${t}`, of = new Map(comparisons.map(c => [`${c.a} ${c.b}`, c]));
  for (const p of points) for (const t of [p.a, p.b]) arms.set(key(p, t), Math.min(p.se, arms.get(key(p, t)) ?? Infinity));
  const otherT = () => {
    const value = new Map([...arms].map(([arm, size]) => [arm, size * random()])), sums = new Map(comparisons.map(c => [c, [0, 0]]));
    const effects = points.map(p => value.get(key(p, p.a)) - value.get(key(p, p.b))), own = points.map(p => of.get(`${p.a} ${p.b}`));
    points.forEach(({ se }, i) => { const sum = sums.get(own[i]), w = 1 / (se * se + tau2); sum[0] += w * effects[i]; sum[1] += w; });
    return Math.abs(eggerOf(points, effects.map((y, i) => { const [wy, w] = sums.get(own[i]); return own[i].alone ? 0 : y - wy / w; })).t);
  };
  const first = otherT();
  for (let i = 0; i < 2; i++) if (!(Math.abs(otherT() - first) <= 1e-6 * Math.max(1, first))) return true;       // also if there is no t, because no effects leave a residual
  return false;
}

// The test of networkFunnel(): its numbers, or the reason why there is none. Every limit is relative, also those of eggerTest() and robustOf(): nothing depends on the unit.
function smallStudyTest(points, comparisons, studies, sizes, tau2) {
  if (studies < 3) return { reason: "few_studies" };
  // Zero, but for the rounding errors of the effect, a difference between two numbers of this size
  if (points.every(({ x, se }, i) => Math.abs(x) <= Math.max(1e-10 * se, 1e-14 * sizes[i]))) return { reason: "all_zero" };
  if (comparisons.reduce((s, c) => s + c.k - 1, 0) === 1) return { reason: "one_difference" };
  const { singularMatrix, error, undetermined, ...test } = eggerOf(points, points.map(p => p.x));
  if (singularMatrix) return { reason: "equal_se" };
  if (error) return { reason: "extreme" };
  if (undetermined) return { reason: "undetermined" };
  if (!dependsOnEffects(points, comparisons, tau2)) return { reason: "uninformative" };
  if (Number.isNaN(test.se) && Number.isFinite(test.est)) return { reason: "no_variance" };
  return Object.values(test).every(Number.isFinite) ? test : { reason: "extreme" };
}
