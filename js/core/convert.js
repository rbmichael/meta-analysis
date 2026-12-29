// =============================================================================
// convert.js — mean and SD of a group from what a study reports instead: SE, CI, or median with quartiles (or the width of the IQR) and/or minimum and maximum
// =============================================================================
// convertGroup() calculates. SUMMARY_FIELDS and SOURCES are the words for what goes into it and where its results are from, for the screen and
// the reports. Nothing here touches the DOM.
//
// SE and CI     SD = SE·√n;  SD = √n·(upper − lower) / (2·t(n − 1)); mean = middle of the CI. Exact.
//               Cochrane Handbook, section 6.5.2.2
// Quantiles     estimates, as metafor's conv.fivenum() with its default method "luo/wan/shi":
//   mean        Luo et al. (2018, online 2016), eqs. 7, 11, 15                   10.1177/0962280216669183
//   SD          Wan et al. (2014), eqs. 9, 16; Shi et al. (2020a), eq. 10        10.1186/1471-2288-14-135, 10.1002/jrsm.1429
//   log-normal  Shi et al. (2020b), eqs. 3, 4, 7, 8, 11, 12; back: 16, 18, 20, 22, 24, 26  10.4310/sii.2020.v13.n4.a9
//   skewness    Shi et al. (2023), sections 3.1 to 3.3                           10.1177/09622802231172043
// Width of the IQR, q3 − q1, without q1 and q3 themselves: the formulas of the SD above use only this width. For the mean and the test q1 and q3 are not
//               known, so these are the ones for minimum, median and maximum. Without minimum and maximum the median is taken as the mean, which is what
//               Luo et al., eq. 11, gives if q1 and q3 are equally far from the median, and there is no test. Normal data only
//
// Reference values: js/tests/crosscheck_convert.json (conv.fivenum() and t.test()), compared by js/tests/harness/run-convert.mjs
//
// Dependencies: utils.js
// =============================================================================

import { normalQuantile, tCritical } from "./utils.js";

// The values that take the place of a mean or SD, and their names
export const SUMMARY_FIELDS = { min: "minimum", q1: "q1", med: "median", q3: "q3", iqr: "width of the IQR", max: "maximum", se: "SE",
  lo: "lower limit of the CI", hi: "upper limit of the CI", level: "level of the CI" };
// Where a mean or SD is from (meanFrom and sdFrom)
export const SOURCES = { reported: "reported", se: "calculated from the SE", ci: "calculated from the CI", quantiles: "estimated from the median, quartiles or range",
  median: "the median, taken as the mean" };
// Is a value from this source an estimate? Those from an SE or CI are exact
export const isEstimate = from => from === "quantiles" || from === "median";

const has = Number.isFinite;

// Which quantiles are there decides the formulas (z, d, a, b and c: Shi et al. 2020b, constants of the log-normal ones; none with a width, see above).
//   test(v, n)     → test value for skewness; critical(n): it is significant from there
//   mean(v, n)     → on the scale of v
//   spread(v, n)   → SD on the scale of v
//   meanFrom       if it is not "quantiles"
const xi = n => 2 * normalQuantile((n - 0.375) / (n + 0.25)), eta = n => 2 * normalQuantile((0.75 * n - 0.125) / (n + 0.25));
const rangeSkew = v => Math.abs((v.min + v.max - 2 * v.med) / (v.max - v.min)), quartileSkew = v => Math.abs((v.q1 + v.q3 - 2 * v.med) / (v.q3 - v.q1));
const CASES = {
  range: {                                                                   // minimum, median, maximum
    test: rangeSkew,
    critical: n => 1 / Math.log(n + 9) + 2.5 / (n + 1),
    mean(v, n) { const w = 4 / (4 + n ** 0.75); return w * (v.min + v.max) / 2 + (1 - w) * v.med; },
    spread: (v, n) => (v.max - v.min) / xi(n),
    z: n => 1.01 + 0.25 / Math.log(n) ** 2, d: n => 1 + 2.23 / Math.log(n) ** 2, a: [0.565, 0.37], b: 2.26, c: 1.48,
    noSpread: "The minimum and maximum are equal, so the SD would be 0.",
  },
  quartiles: {                                                               // q1, median, q3
    test: quartileSkew,
    critical: n => 2.65 / Math.sqrt(n) - 6 / n ** 2,
    mean(v, n) { const w = 0.7 + 0.39 / n; return w * (v.q1 + v.q3) / 2 + (1 - w) * v.med; },
    spread: (v, n) => (v.q3 - v.q1) / eta(n),
    z: n => 1 + 1.58 / n, d: n => 1 + 19.2 / n ** 1.2, a: [0.57, 0.75], b: 2.28, c: 3,
    noSpread: "q1 and q3 are equal, so the SD would be 0.",
  },
  all: {
    test: (v, n) => Math.max(2.65 * Math.log(0.6 * n) / Math.sqrt(n) * rangeSkew(v), quartileSkew(v)),
    critical: n => 3 / Math.sqrt(n) - 40 / n ** 3,
    mean(v, n) {
      const w1 = 2.2 / (2.2 + n ** 0.75), w2 = 0.7 - 0.72 / n ** 0.55;
      return w1 * (v.min + v.max) / 2 + w2 * (v.q1 + v.q3) / 2 + (1 - w1 - w2) * v.med;
    },
    spread(v, n) { const w = 1 / (1 + 0.07 * n ** 0.6); return w * (v.max - v.min) / xi(n) + (1 - w) * (v.q3 - v.q1) / eta(n); },
    z: n => 1 + 0.28 / Math.log(n) ** 2, d: n => 1 + 3.93 / n, a: [0.405, 0.315], b: 1.62, c: 1.26,
    noSpread: "The minimum and maximum are equal, so the SD would be 0.",
  },
  width: {                                                                   // width of the IQR, perhaps with the median
    mean: v => v.med, meanFrom: "median",
    spread: (v, n) => CASES.quartiles.spread(ofWidth(v), n),
    noSpread: "The width of the IQR is 0, so the SD would be 0.",
  },
  rangeAndWidth: {                                                           // width of the IQR, minimum and maximum, perhaps with the median
    test: rangeSkew,
    critical: n => CASES.range.critical(n),
    mean: (v, n) => CASES.range.mean(v, n),
    spread: (v, n) => CASES.all.spread(ofWidth(v), n),
    noSpread: "The minimum and maximum are equal, so the SD would be 0.",
  },
};
// Any q1 and q3 this far apart, for formulas that use only q3 − q1
const ofWidth = v => ({ ...v, q1: 0, q3: v.iqr });

// Mean and SD of log-normal data from quantiles on the log scale. The paper's SD² is
//   exp(2m + 2s²)/φ₁ − exp(2m + s²)/φ₂,  with φ₁ = 1 + (b·s² + 4c·s⁴)/n and φ₂ = 1 + (b·s² + c·s⁴)/n.
// Here exp(2m + s²)/(φ₁φ₂) is taken out, so that a small s² keeps its digits.
function backTransformed(form, logs, n) {
  const m = form.mean(logs, n), spread = form.spread(logs, n), s2 = spread ** 2 / form.z(n), s4 = spread ** 4 / form.d(n);
  const phi = 1 + (form.a[0] * s2 + form.a[1] * s4) / n, phi1 = 1 + (form.b * s2 + 4 * form.c * s4) / n, phi2 = 1 + (form.b * s2 + form.c * s4) / n;
  const middle = Math.exp(m + s2 / 2);
  return { mean: middle / phi, sd: middle * Math.sqrt((Math.expm1(s2) * phi2 - 3 * form.c * s4 / n) / (phi1 * phi2)) };
}

// What is typed must be possible, also where the result does not need it. Returns the first thing that is wrong.
function contradiction({ mean, se, lo, hi, level, min, q1, med, q3, max, iqr, dist }) {
  if (dist !== "normal" && dist !== "lognormal") return `“${dist}” is not a distribution that can be assumed: choose normal or lognormal.`;
  if (has(min) !== has(max)) return "Enter both the minimum and the maximum, or neither.";
  if (has(iqr) && has(q1) !== has(q3)) return "Enter both q1 and q3, or only the width of the IQR.";
  if (has(q1) !== has(q3)) return "Enter both q1 and q3, or neither.";
  if (has(lo) !== has(hi)) return "Enter both limits of the CI, or neither.";
  if ([min, q1, med, q3, max].filter(has).some((x, i, all) => i && x < all[i - 1])) return "The values must be in this order: minimum ≤ q1 ≤ median ≤ q3 ≤ maximum.";
  if (iqr < 0) return "The width of the IQR cannot be below 0.";
  // 0.3 − 0.1 is just below 0.2 for a computer
  const rounding = (a, b) => 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
  if (Math.abs(iqr - (q3 - q1)) > rounding(q1, q3)) return "The width of the IQR is not q3 minus q1. Correct it, or leave it out.";
  // Where the quartiles are is not known, so med ± iqr / 2 may be outside minimum to maximum
  if (iqr > max - min + rounding(min, max)) return "The width of the IQR cannot be above the maximum minus the minimum.";
  if (has(se) && se <= 0) return "The SE must be above 0.";
  if (has(lo)) {
    if (lo >= hi) return "The lower limit of the CI must be below the upper limit.";
    if (![90, 95, 99].includes(level)) return "The level of the CI must be 90, 95 or 99%.";
    if (mean < lo || mean > hi) return "The mean is outside its CI.";
  }
  if (mean < min || mean > max) return "The mean is not between the minimum and the maximum.";
  const middle = (lo + hi) / 2;
  if (!has(mean) && (middle < min || middle > max)) return "The middle of the CI is not between the minimum and the maximum.";
  return null;
}

/**
 * Mean and SD of one group. What is typed is never replaced:
 *   SD   = typed, else from the SE, else from the CI, else from the quantiles
 *   mean = typed, else the middle of the CI, else from the quantiles, or the median itself if only the width of the IQR is known beside it
 *
 * All values are numbers; one that was not given is NaN (or left out).
 *   iqr        width of the IQR, q3 − q1, for a study that does not report q1 and q3 themselves: not with "lognormal". Counts as one of the
 *              quantiles below. Beside q1 and q3 it must be q3 − q1, and is then not used
 *   level      of the CI, in %: 90, 95 or 99. Needed with a CI: that a blank one means 95 is up to the caller, who can tell blank from wrong
 *   dist       "normal" (also if left out or "") or "lognormal": assumed for the quantiles
 *   anyway     true: estimate also if the test for skewness is significant
 *   needsMean  false for an effect type that uses only the SD: then a mean is not estimated from the quantiles, and cannot fail
 *   needsSD    false for an SD that the effect type asks for but does not use: then a significant test does not stop it, and an SD that
 *              cannot be estimated (only a median, n below 5, no spread) is no problem, unless the mean is to be estimated from the
 *              quantiles too. The SD is calculated and returned all the same, if it can be
 *
 * Returns { mean, sd, meanFrom, sdFrom, skew, problem, warning }
 *   …From      "reported" (typed), "se", "ci" or "quantiles"; meanFrom also "median": the median, taken as the mean; null if there is no value
 *   skew       { t, crit, significant }, of the logarithms with "lognormal"; also if nothing is estimated from the quantiles.
 *              null if there is no test: no median, n below 5, q1 = q3, min = max, nothing to take a logarithm of, or only the width of the IQR
 *              (with minimum and maximum too, the test is the one for these and the median)
 *   problem    text for the user, or null. With a problem, a mean and SD that were not typed are NaN.
 *              A mean or SD for which nothing was given is NaN without a problem: only the caller knows whether it is needed.
 *              So is an SD that is not used and cannot be estimated (sdFrom null)
 *   reason     only if a significant test for skewness is the problem: the same for a report, without the advice
 *   warning    text for the user, or null: the mean is far from the middle of its CI, or something was estimated from quantiles with q1 = q3 (and not all
 *              values equal) or from the width of the IQR, so that there is no test for skewness, but not for an SD that is not used. These also with
 *              `anyway`, which is about a test that is significant
 */
export function convertGroup({ mean = NaN, sd = NaN, n = NaN, se = NaN, lo = NaN, hi = NaN, level = NaN, min = NaN, q1 = NaN, med = NaN, q3 = NaN, max = NaN,
                               iqr = NaN, dist = "normal", anyway = false, needsMean = true, needsSD = true } = {}) {
  const typed = { mean, sd, meanFrom: has(mean) ? "reported" : null, sdFrom: has(sd) ? "reported" : null };
  let skew = null;
  const no = (problem, reason) => ({ ...typed, skew, problem, ...(reason && { reason }), warning: null });

  const wrong = contradiction({ mean, se, lo, hi, level, min, q1, med, q3, max, iqr, dist: dist || "normal" });
  if (wrong) return no(wrong);
  if (has(q1)) iqr = NaN;   // it says nothing new

  const values = { min, q1, med, q3, max }, given = Object.values(values).filter(has), log = dist === "lognormal", positive = given.every(x => x > 0);
  const form = has(iqr) ? has(min) ? CASES.rangeAndWidth : CASES.width : has(min) ? has(q1) ? CASES.all : CASES.range : has(q1) ? CASES.quartiles : null;
  const logs = Object.fromEntries(Object.entries(values).map(([key, x]) => [key, Math.log(x)])), scaled = log ? logs : { ...values, iqr };
  if (form?.test && has(med) && n >= 5 && (positive || !log)) {
    const t = form.test(scaled, n), crit = form.critical(n);
    if (has(t)) skew = { t, crit, significant: t >= crit };
  }

  const result = { ...typed };
  if (!result.meanFrom && has(lo)) { result.mean = (lo + hi) / 2; result.meanFrom = "ci"; }
  if (!result.sdFrom && (has(se) || has(lo))) {
    const from = has(se) ? "SE" : "CI";
    if (!has(n)) return no(`n is needed to calculate the SD from the ${from}.`);
    if (n < 2) return no(`n must be 2 or more to calculate the SD from the ${from}.`);
    result.sd = has(se) ? se * Math.sqrt(n) : Math.sqrt(n) * (hi - lo) / (2 * tCritical(n - 1, 1 - level / 100));
    result.sdFrom = from.toLowerCase();
  }

  // The rest from the quantiles. spare: nothing is wanted of them but an SD that is not used, if that, so no reason why
  // they give none is a problem
  const wantsMean = !result.meanFrom && needsMean, wantsSD = !result.sdFrom, spare = !needsSD && !wantsMean;
  const fromQuantiles = () => {
    if (!form) return no("The median alone is not enough: enter also q1 and q3 (or only the width of the IQR), or the minimum and maximum, or both.");
    if (!has(n)) return no("n is needed to estimate from the median, quartiles, minimum or maximum.");
    if (n < 5) return no("n must be 5 or more to estimate from the median, quartiles, minimum or maximum.");
    if (log && !positive) return no("Log-normal data are always above 0, but not all of these values are.");
    if (log && has(iqr)) return !wantsSD && !has(med) ? null                       // nothing to estimate
      : no(`Log-normal data need q1 and q3 themselves, not only the width of the IQR.${has(min) && has(med) ? " You can also leave the width out." : ""}`);
    if (log && wantsSD && !has(med)) return no("The median is needed to estimate from log-normal data.");
    if (skew?.significant && !anyway && (wantsMean || needsSD)) {
      const logHelps = !log && positive && form.test(logs, n) < skew.crit;    // not for data skewed to the left, for example
      const what = `The ${log ? "logarithms of the data" : "data"} are significantly skewed`;
      return no(`${what}, so nothing is estimated. ${
        logHelps ? `If log-normal data are plausible, assume that${has(iqr) ? " and leave the width of the IQR out" : ""}. You can also` : "You can"} choose to estimate anyway, but the result can be far off.`,
        `${what} in the test of Shi et al., 2023, so nothing is estimated.`);
    }
    const estimate = log ? backTransformed(form, scaled, n) : { mean: form.mean(scaled, n), sd: form.spread(scaled, n) };
    if (wantsSD) {
      if (form.spread(scaled, n) === 0) return no(form.noSpread);
      result.sd = estimate.sd; result.sdFrom = "quantiles";
    }
    if (wantsMean && has(med)) { result.mean = estimate.mean; result.meanFrom = form.meanFrom ?? "quantiles"; }
    return null;
  };
  const failed = (given.length || has(iqr)) && (wantsMean || wantsSD) ? fromQuantiles() : null;
  if (failed && !spare) return failed;
  if (spare && result.sdFrom === "quantiles" && !(has(result.sd) && result.sd > 0)) { result.sd = NaN; result.sdFrom = null; }
  if (result.meanFrom && !has(result.mean) || result.sdFrom && result.sdFrom !== "reported" && !(has(result.sd) && result.sd > 0))
    return no("No usable mean and SD come out of these values. Check them.");

  // The first warning never meets one of the others: with a CI, nothing is estimated from the quantiles
  const estimated = [result.meanFrom, needsSD && result.sdFrom].some(from => from === "quantiles" || from === "median");
  const untested = !estimated || min === max ? null : has(iqr) ? !skew && (has(min) ? "The median is not known" : "Only the width of the IQR is known")
    : has(med) && scaled.q1 === scaled.q3 && "q1 and q3 are equal";
  const offCentre = has(mean) && Math.abs(mean - (lo + hi) / 2) > 0.1 * (hi - lo);
  return { ...result, skew, problem: null,
    warning: offCentre ? "The mean is not near the middle of its CI. Check for a typing error, or a CI from another scale, such as logarithms."
      : untested ? `${untested}, so it could not be tested whether the ${log ? "logarithms of the data" : "data"} are skewed. If they are, the estimate can be far off${
        result.meanFrom === "median" ? ": the median is taken as the mean, which is right only for symmetric data" : ""}.` : null };
}
