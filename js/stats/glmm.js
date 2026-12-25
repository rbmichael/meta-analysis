// =============================================================================
// glmm.js — Pooling with a generalized linear mixed model (GLMM)
// =============================================================================
// The counts have their exact distribution, and the true effects are normal:
//   θᵢ ~ N(μ, τ²),  log-likelihood = Σ log ∫ P(counts of study i | θ) · N(θ; μ, τ²) dθ,  maximised over μ and τ ≥ 0.
//
//   type  counts given θ (Stijnen, Hamza & Özdemir 2010)                      metafor's rma.glmm
//   OR    a ~ noncentral hypergeometric, given a + c and the group sizes (10)  measure="OR",   model="CM.EL"
//   IRR   x1 ~ binomial(x1 + x2, expit(θ + log(t1/t2)))                  (15)  measure="IRR",  model="CM.EL"
//   PLO   x ~ binomial(n, expit(θ))                                       (7)  measure="PLO"
//   IR    x ~ Poisson(t·exp(θ))                                          (13)  measure="IRLN"
//
// The raw counts enter the fit, without continuity correction. yi and vi are used only for I² (typical variance) and to
// recognise studies that failed validation (as in meta(), these are skipped and not counted).
//
// Exports
// -------
//   glmm(studies, type, ciMethod, alpha)        the fields of meta(), and isGLMM, type, k, kLeftOut
//   glmmSubset(studies, type, ciMethod, alpha)  the same for a part of the studies: a subgroup, leave-one-out, a cumulative step
//   glmmLogLik(studies, type, mu, tau2)         log-likelihood relative to the saturated model (each study at its own estimate)
//
// Numerical choices and the comparison with metafor: docs/benchmark-data.md, section "GLMM".
//
// Dependencies: utils.js, constants.js, glmm-core.js (likelihood and integral of one study, search over τ), analysis.js (meta; circular, but only
// called inside functions).
// =============================================================================

import { tCritical, normalCDF, normalQuantile, tCDF, chiSquareQuantile, sum, typicalVariance } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";
import { MODELS, memo, likelihood, addStudy, addRough, isClear, advance, solve, finish, overTau, topBetween, searchRange, select, xlogx, MAX_ITER, NOISE } from "./glmm-core.js";
import { meta } from "./analysis.js";

// Log-likelihood of all studies and its derivatives. With `add` = addRough: interpolated
function evaluate(fits, mu, tau, add = addStudy) {
  const r = { mu, tau, ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0, size: 0 };
  for (const f of fits) add(f, mu, tau, r);
  return finish(r);
}

// ================= MAXIMISATION =================
// Best μ for a given τ. The log-likelihood is concave in μ, so Newton's method cannot go to another maximum.
// It stops when the next step would be below `tol` standard errors. The error in the log-likelihood is about the square of that.
function bestMu(fits, tau, start, tol = 1e-9, add = addStudy) {
  let mu = start, lo = -Infinity, hi = Infinity, last = Infinity, r;
  for (let i = 0; i < MAX_ITER; i++) {
    r = evaluate(fits, mu, tau, add);
    if (r.m > 0) lo = mu; else hi = mu;
    const most = 2 + 2 * tau, step = Math.max(-most, Math.min(most, -r.m / r.mm));
    if (Math.abs(step) < tol / Math.sqrt(-r.mm)) break;
    const next = advance(mu, step, lo, hi, last);
    last = Math.abs(next - mu); mu = next;
  }
  r.curve = r.tt - r.mt * r.mt / r.mm;                // second derivative with respect to τ, with the best μ for each τ
  return r;
}

// Two equations in μ and τ² by Newton's method, from `start` to where the next step is below 1e-9 SE. equations(r) gives for the likelihood r at a point the two values
// that must be 0, and their derivatives with respect to μ and τ²: [f, fμ, fv, g, gμ, gv]. null if it does not go straight to a solution with τ between low and high
function newton(fits, { mu, tau }, low, high, equations) {
  for (let i = 0, before = Infinity; i < 12; i++) {
    const r = evaluate(fits, mu, tau), [f, fm, fv, g, gm, gv] = equations(r), D = fm * gv - fv * gm;
    const stepMu = (fv * g - gv * f) / D, stepV = (gm * f - fm * g) / D, size = Math.max(Math.abs(stepMu) * Math.sqrt(-r.mm), Math.abs(stepV) / (tau * tau));
    if (!(size < before)) return null;
    if (size < 1e-9 || (size < 1e-7 && size > before / 2)) return r;            // the second: only rounding errors are left
    const v = tau * tau + stepV;
    if (!(v > low * low && v < high * high)) return null;
    mu += stepMu; tau = Math.sqrt(v); before = size;
  }
  return null;
}
// The derivatives of the log-likelihood and of its slope with respect to τ²
const mixed = r => r.mt / (2 * r.tau), second = r => (r.tt - r.t / r.tau) / (4 * r.tau * r.tau);

// The maximum over μ and τ between two points of the search, where the slope changes sign
function refineTop(fits, a, b) {
  const [tau] = topBetween(a, b), part = (tau * tau - a.tau ** 2) / (b.tau ** 2 - a.tau ** 2);
  const r = newton(fits, { mu: a.mu + part * (b.mu - a.mu), tau }, a.tau, b.tau, r => [r.m, r.mm, mixed(r), r.slope, mixed(r), second(r)]);
  if (!r) return null;
  r.curve = r.tt - r.mt * r.mt / r.mm;
  return r.curve < 0 ? r : null;
}

function fit({ error, used, key }, type) {
  if (error) return { error };
  if (used.length < 2) return { error: "A GLMM requires at least 2 studies with information about the effect." };
  return memo(used[0], key, () => maximise(used, type));
}

function maximise(used, type) {
  const fits = used.map(s => likelihood(s, type)), k = fits.length;
  if (fits[0].end && fits.every(f => f.end === fits[0].end)) return { error: `The estimate is infinite (${MODELS[type].infinite}).` };

  const { grid, bound } = searchRange(fits);
  const start = sum(fits.map(f => f.home / f.se ** 2)) / sum(fits.map(f => 1 / f.se ** 2));
  const search = overTau((tau, near, exact) => {
    const from = near ? near.mu - near.mt / near.mm * (tau - near.tau) : start;
    if (exact) return bestMu(fits, tau, from);
    const r = bestMu(fits, tau, from, 1e-4, addRough);
    return isClear(r) ? r : bestMu(fits, tau, Number.isFinite(r.mu) ? r.mu : from);        // the sign of its slope decides on which side of τ the maximum is
  }, grid, bound, (a, b) => refineTop(fits, a, b));
  if (!search.best || ![search.best.mu, search.best.ll, search.best.mm].every(Number.isFinite)) return { error: "The likelihood could not be maximised: the numbers are too extreme." };
  // If every count is at an end of its range, the likelihood tends to a constant when μ = cτ and τ → ∞: Φ(c) for each study at the upper end and
  // Φ(−c) at the lower end. Its highest value over c > 0 (side 1) or c < 0 (side −1); −∞ if a study is not at an end
  const high = fits.filter(f => f.end > 0).length, low = k - high;
  const farthest = side => fits.some(f => !f.end) ? -Infinity : side * (high - low) > 0 ? xlogx(high, k) + xlogx(low, k) : k * Math.log(0.5);
  if (Math.max(farthest(-1), farthest(1)) > search.best.ll + NOISE) Object.assign(search, { best: search.points[search.points.length - 1], edge: true });
  return { fits, farthest, ...search, zero: search.points[0] };
}

// ================= PROFILE LIKELIHOOD INTERVALS =================
// From the lowest to the highest value with 2·(highest log-likelihood − log-likelihood) ≤ χ²(1), at the best value of the other parameter. If the
// likelihood has two maxima, there can be values in between for which that is not true. A limit is ±Infinity if the likelihood never falls that
// far (see `farthest`), or not before the end of the search for τ.

function profileTau2(f, cut) {
  const points = f.points.slice().sort((a, b) => a.tau - b.tau);
  const cross = (inside, outside) => solve(t => { const r = bestMu(f.fits, t, inside.mu); return [r.ll - cut, r.t, r]; }, inside.tau, outside.tau).tau ** 2;
  const first = points.findIndex(p => p.ll >= cut), last = points.findLastIndex(p => p.ll >= cut);
  return [first === 0 ? 0 : cross(points[first], points[first - 1]), last === points.length - 1 || Math.max(f.farthest(-1), f.farthest(1)) >= cut ? Infinity : cross(points[last], points[last + 1])];
}

const STEEP = 2;                                       // log-likelihood; see roughTop

// For a given τ the log-likelihood is concave in μ. So each separate piece of the region {(μ, τ): log-likelihood ≥ cut} contains a maximum over τ of
// the best μ for each τ, and those are among f.points. Beyond the outermost of the f.points in the region there is then one limit only.
// It is found with rough values first. From there, Newton's method gives the point where the log-likelihood is at the cut and has its maximum over τ. If that
// fails, the search is done with exact values.
function profileMu(f, se, cut, side) {
  if (f.farthest(side) >= cut) return side * Infinity;
  // Where the likelihood is below the cut for the best μ, it is for every μ: τ outside the range of the points in the region is not needed
  const points = f.points.slice().sort((a, b) => a.tau - b.tau);
  const from = points[Math.max(0, points.findIndex(p => p.ll >= cut) - 1)].tau, to = (points[points.findLastIndex(p => p.ll >= cut) + 1] ?? points[points.length - 1]).tau;
  const needed = points.filter(p => p.tau > 0 && p.tau >= from && p.tau <= to), taus = ps => ps.map(p => p.tau);
  const inside = side * Math.max(...f.points.filter(p => p.ll >= cut).map(p => side * p.mu));
  const along = (mu, add) => tau => {
    let r = evaluate(f.fits, mu, tau, add);
    if (!Number.isFinite(r.ll + r.m)) r = evaluate(f.fits, mu, tau);     // far from the data the values to interpolate between can overflow
    r.curve = r.tt;
    return r;
  };
  const exact = mu => overTau(along(mu, addStudy), taus(needed));
  // With many studies the likelihood falls steeply on both sides of its maximum over τ, and topBetween() is then not exact enough for exactLimit(). So it first goes
  // halfway between the two points, until they are close enough. These τ are the same for most sets of studies, so they too share the integrals
  const roughTop = (a, b) => {
    const [tau, ll] = topBetween(a, b), part = (tau - a.tau) / (b.tau - a.tau);
    if (a.tau > 0 && ll - Math.min(a.ll, b.ll) > STEEP) {
      const middle = along(a.mu, addRough)(Math.sqrt(a.tau * b.tau));
      return middle.slope > 0 ? roughTop(middle, b) : roughTop(a, middle);
    }
    return { mu: a.mu, tau, ll, m: a.m + part * (b.m - a.m) };
  };
  const rough = mu => overTau(along(mu, addRough), taus(needed.filter(p => !p.isTop)), undefined, roughTop);
  const search = at => {
    for (let near = inside, step = 2 * se; ; step *= 2) {
      const outside = near + side * step, p = at(outside);
      if (p.best.ll < cut) return solve(mu => { const r = at(mu); return [r.best.ll - cut, r.best.m, r]; }, near, outside);
      if (p.edge) return p;
      near = outside;
    }
  };
  const near = search(rough), limit = near.edge ? near : exactLimit(f.fits, near, cut, side) ?? search(exact);
  return limit.edge ? side * Infinity : limit.best.mu;                   // at the edge, the limit would depend on TAU_MAX
}

// The limit from a rough one: { points: the maxima over τ and other points at that μ, best }. null if that is not certain
function exactLimit(fits, { points, best }, cut, side) {
  const found = [];
  for (const p of points.filter(p => (p.isTop || p === best || (p.tau === 0 && p.slope <= 0)) && p.ll > best.ll - 0.01)) {
    let r;
    if (p.tau > 0) {
      r = newton(fits, p, 0, Infinity, r => [r.ll - cut, r.m, r.slope, r.slope, mixed(r), second(r)]);
      if (!r || !(second(r) < 0)) return null;
    } else {
      r = solve(mu => { const r = evaluate(fits, mu, 0); return [r.ll - cut, r.m, r]; }, p.mu - side * 0.1 / Math.sqrt(-p.mm), p.mu + side * 0.1 / Math.sqrt(-p.mm), p.mu);
      if (!(Math.abs(r.ll - cut) < 1e-6 && r.slope <= 0)) return null;
    }
    if (!(side * r.m < 0) || Math.abs(r.mu - p.mu) * Math.sqrt(-r.mm) > 0.01 || Math.abs(Math.log(r.tau / p.tau)) > 0.1) return null;
    found.push(r);
  }
  return { best: found.reduce((a, b) => side * b.mu > side * a.mu ? b : a) };
}

// ================= POOLING =================
/**
 * Pool studies with a GLMM, by maximum likelihood.
 * @param {object[]} studies  - from compute(): the raw counts, yi and vi
 * @param {string} type       - "OR", "IRR", "PLO" or "IR"
 * @param {string} [ciMethod] - "normal", "t" (k − 1 df) or "PL" (profile likelihood; the test stays Wald, as in meta())
 * @param {number} [alpha]
 * @returns {object} The fields of meta(). FE and seFE: the same likelihood with τ² = 0. Q: likelihood ratio test against the saturated model.
 *   tauCI: profile likelihood, whatever the CI method; I2CI and H2CI follow from it. Also isGLMM; type; k: number of studies used;
 *   kLeftOut: valid studies without information, such as no events in either group. There are no study weights.
 *   convergence.converged is false if τ ran to the end of the search range (reason "tau_range": the numbers then have no meaning) or if
 *   there is no SE ("no_se"). On error: { error, …NaN fields }.
 */
export const glmm = (studies, type, ciMethod = "normal", alpha = 0.05) => fitted(studies, type, ciMethod, alpha, false);

function fitted(studies, type, ciMethod, alpha, part) {
  const level = `${ciMethod}::${+alpha.toFixed(12)}`;      // the reports have 1 − 95/100, which is not exactly 0.05
  return memo(studies, `${type}::${level}::${part}`, () => {
    const chosen = select(studies, type), f = fit(chosen, type), n = { k: chosen.used.length, kLeftOut: chosen.kLeftOut };
    const error = f.error ?? (["normal", "t", "PL"].includes(ciMethod) ? null : `This confidence interval method is not available with a GLMM (got "${ciMethod}").`);
    if (error) return noEstimate(error, type, n);
    const pooled = memo(chosen.used[0], `${chosen.key}::${level}`, () => pool(f, chosen.used, type, ciMethod, alpha));
    return { ...pooled, ...(part ? noIntervals() : memo(chosen.used[0], `${chosen.key}::τ²::${+alpha.toFixed(12)}`, () => heterogeneity(f, chosen.used, alpha))), ...n };
  });
}

const noIntervals = () => ({ tauCI: [NaN, NaN], I2CI: [NaN, NaN], H2CI: [NaN, NaN] });
const noEstimate = (error, type, n) => ({
  error, FE: NaN, seFE: NaN, RE: NaN, seRE: NaN, tau2: NaN, tau2Boundary: false, convergence: null, Q: NaN, df: NaN, I2: NaN,
  ...noIntervals(), predLow: NaN, predHigh: NaN, ciLow: NaN, ciHigh: NaN,
  crit: NaN, stat: NaN, pval: NaN, dist: null, isGLMM: true, type, ...n,
});

function pool(f, used, type, ciMethod, alpha) {
  const { best, zero } = f, df = used.length - 1, RE = best.mu, tau2 = best.tau ** 2;
  // From the Hessian over μ and τ; if τ² = 0, from the information about μ alone
  const variance = best.tau === 0 ? -1 / best.mm : -best.tt / (best.mm * best.tt - best.mt * best.mt);
  const seRE = best.curve < 0 || best.tau === 0 ? Math.sqrt(variance) : NaN;

  const stat = RE / seRE, isT = ciMethod === "t";
  const crit = isT ? tCritical(df, alpha) : normalQuantile(1 - alpha / 2);
  const pval = isT ? 2 * tCDF(-Math.abs(stat), df) : 2 * (1 - normalCDF(Math.abs(stat)));
  const cut = lowest(best, alpha);
  const [ciLow, ciHigh] = ciMethod === "PL" ? (seRE > 0 ? [-1, 1].map(side => profileMu(f, seRE, cut, side)) : [NaN, NaN]) : [RE - crit * seRE, RE + crit * seRE];
  const predCrit = used.length < 3 ? NaN : ciMethod === "normal" ? crit : tCritical(df, alpha);       // as in meta()
  const predHalf = predCrit * Math.sqrt(seRE * seRE + tau2);

  return {
    FE: zero.mu, seFE: 1 / Math.sqrt(-zero.mm),
    RE, seRE, tau2, tau2Boundary: tau2 === 0,
    convergence: { converged: !f.edge && seRE > 0, iters: NaN, maxIters: NaN, reason: f.edge ? "tau_range" : seRE > 0 ? null : "no_se", source: "GLMM" },
    Q: Math.max(0, -2 * zero.ll), df, I2: toI2(tau2, typicalOf(used)),
    predLow: RE - predHalf, predHigh: RE + predHalf, ciLow, ciHigh,
    crit, stat, pval, dist: isT ? "t" : "z",
    isGLMM: true, type,
  };
}

// Points with a lower log-likelihood than this are outside a profile interval
const lowest = (best, alpha) => best.ll - chiSquareQuantile(1 - alpha, 1) / 2;
// Of the studies used, as in meta()
const typicalOf = used => typicalVariance(used.map(s => Math.max(s.vi, MIN_VAR)));
const toI2 = (tau2, typical) => tau2 === Infinity ? 100 : 100 * tau2 / (tau2 + typical);

function heterogeneity(f, used, alpha) {
  const tauCI = profileTau2(f, lowest(f.best, alpha)), typical = typicalOf(used);
  return { tauCI, I2CI: tauCI.map(t => toI2(t, typical)), H2CI: tauCI.map(t => t / typical + 1) };
}

/**
 * glmm() for a part of the studies: a subgroup, all but one, or a cumulative step. Differences:
 *   the intervals for τ², I² and H² are not calculated: tauCI, I2CI and H2CI are NaN
 *   one study with information: its own estimate, as meta() gives for one study (with the continuity correction, if it has one)
 *   the search did not converge: { error, …NaN fields }, because numbers in a table have no room for that warning
 */
export function glmmSubset(studies, type, ciMethod = "normal", alpha = 0.05) {
  const m = fitted(studies, type, ciMethod, alpha, true), n = { k: m.k, kLeftOut: m.kLeftOut };
  if (m.k === 1) return { ...meta(select(studies, type).used, "ML", ciMethod, alpha), isGLMM: true, type, ...n };
  return m.error || m.convergence.converged ? m : noEstimate("The model did not converge.", type, n);
}

/**
 * glmm() for the screen and the reports: if the search did not converge, the numbers are not a result, so they are all NaN, except k, kLeftOut and df.
 * `convergence` still gives the reason, and there is no `error`: the other analyses go on.
 */
export function glmmResult(studies, type, ciMethod = "normal", alpha = 0.05) {
  const m = glmm(studies, type, ciMethod, alpha);
  if (m.error || m.convergence.converged) return m;
  return { ...noEstimate(null, type, { k: m.k, kLeftOut: m.kLeftOut }), df: m.df, convergence: m.convergence };
}

export function glmmLogLik(studies, type, mu, tau2) {
  const f = fit(select(studies, type), type);
  return f.error ? NaN : evaluate(f.fits, mu, Math.sqrt(tau2)).ll;
}
