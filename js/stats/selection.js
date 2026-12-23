// =============================================================================
// selection.js — Selection models and p-value-based publication-bias methods
// =============================================================================
// Extracted from analysis.js.  analysis.js re-exports everything via:
//   export * from "./selection.js";
//
// Exports
// -------
//   pCurve(studies)
//   pUniform(studies)
//   bfgs(f, x0, opts)
//   selIntervalProbs(mu, totalVar, se_i, zcuts, sides)
//   selIntervalIdx(yi, se_i, cuts, sides)
//   selectionLogLik(params, yi, vi, cuts, sides)
//   SEL_CUTS_ONE_SIDED
//   SEL_CUTS_TWO_SIDED
//   SELECTION_PRESETS
//   veveaHedges(studies, cuts, sides, fixedOmega)
//   halfNormalSelModel(studies, opts)
//   powerSelModel(studies, opts)
//   negexpSelModel(studies, opts)
//   betaSelModel(studies, opts)
//
// Dependencies
// ------------
//   analysis.js  meta(), logLik(), validStudies()
//   utils.js     normalCDF, normalQuantile, normalSF, normalMills
//   constants.js Z_95, BISECTION_ITERS
//
// Naming convention
// -----------------
// Selection-model result objects use snake_case for statistical parameter fields
// (se_mu, zval_mu, pval_mu, ci_mu, se_tau2, se_omega, se_alpha, RE_unsel,
// tau2_unsel, ciLow_unsel, ciHigh_unsel).  The underscore separates the role
// prefix (se_, zval_, …) from the Greek parameter name (mu, tau2, omega, alpha)
// and reads naturally as "standard error of μ".  This is intentional — do not
// rename to camelCase without updating benchmarks.js, tests.js, ui-render.js,
// sections.js, and report.js in the same commit.

import { meta, logLik, validStudies } from "./analysis.js";
import { inverseWithRidge, numericalHessian } from "../core/linalg.js";
import { normalCDF, normalQuantile, normalSF, normalMills, chiSquareCDF, bisect } from "../core/utils.js";
import { Z_95, BISECTION_ITERS } from "../core/constants.js";
import { GL20_X, GL20_W, GH20_X, GH20_W } from "../core/quadrature.js";

// ================ P-CURVE ANALYSIS ================
// pCurve(studies)
//
// Tests whether a set of significant p-values has evidential value. Follows the authors'
// current method (p-curve app 4): Simonsohn, Nelson & Simmons (2014) for the two tests,
// Simonsohn, Simmons & Nelson (2015) for Stouffer's method, the half p-curve and the verdict.
//
// Each study gives z = |yi / se| and a two-tailed p. Studies with p < .05 form the full
// p-curve, those with p < .025 the half p-curve. The sign of the effect is ignored, as in the
// authors' code. Each p becomes a pp-value, uniform on (0,1) under the null being tested:
//
//   Right-skew test (null: no effect)      pp = p/.05   (full)      p/.025   (half)
//   Flatness test   (null: 33% power)      pp = P(less extreme result | significant)
//     The noncentrality giving a power of 1/3 for a two-tailed z-test is 1.5286.
//
// Stouffer: Z = Σ Φ⁻¹(pp) / √k, one-tailed p = Φ(Z). So a negative Z means "more right-skewed
// than no effect" in the first test and "flatter than 33% power" in the second.
// The binomial tests compare the share of p < .025 with 1/2 and with its value at 33% power.
//
// Verdict (2015 rule):
//   evidential     half p < .05, or half and full both p < .10       (right-skew tests)
//   no-evidential  full p < .05, or half and binomial both p < .10   (flatness tests)
//   With no true effect "evidential" comes up in about 6% of cases, not 5%.
//
// Returns
// -------
//   k, kHalf      — number of studies with p < .05 and with p < .025
//   bins          — 5 objects { lo, hi, count, prop }, boundaries .00, .01, .02, .03, .04, .05
//   expected0     — expected proportion per bin with no effect: 0.20
//   expected33    — expected proportion per bin at 33% power
//   rightSkewZ, rightSkewP, rightSkewHalfZ, rightSkewHalfP, rightSkewBinomP
//   flatnessZ,  flatnessP,  flatnessHalfZ,  flatnessHalfP,  flatnessBinomP
//                 — half-curve values are NaN when no p is below .025
//   verdict       — "evidential" | "no-evidential" | "inconclusive" | "insufficient" (k < 3)
const TINY = 2.2e-16;                                      // bound used by the authors
const clampP = p => Math.min(Math.max(p, TINY), 1 - TINY);

// P(two-tailed p-value < p) for a z-test with noncentrality ncp
const powerAtP = (p, ncp) => {
  const zp = -normalQuantile(p / 2);
  return normalSF(zp - ncp) + normalSF(zp + ncp);
};
const POWER_33 = 1 / 3;
const NCP_33   = bisect(ncp => POWER_33 - powerAtP(0.05, ncp), 0, 10);   // 1.5286
const HALF_33  = powerAtP(0.025, NCP_33) / POWER_33;                     // P(p < .025 | p < .05), 33% power

// P(X ≤ x), X ~ Binomial(n, q)
function binomialCDF(x, n, q) {
  let term = (1 - q) ** n, total = 0;
  for (let i = 0; i <= x; i++) { total += term; term *= (n - i) / (i + 1) * q / (1 - q); }
  return Math.min(total, 1);
}

export function pCurve(studies) {
  const all = studies
    .filter(d => isFinite(d.yi) && isFinite(d.se) && d.se > 0)
    .map(d => {
      const z = Math.abs(d.yi / d.se);
      return { z, p: Math.max(2 * normalSF(z), TINY) };
    });
  const full = all.filter(d => d.p < 0.05), half = full.filter(d => d.p < 0.025);
  const k = full.length, kHalf = half.length;

  const BIN_EDGES = [0, 0.01, 0.02, 0.03, 0.04, 0.05];
  const bins = BIN_EDGES.slice(0, 5).map((lo, i) => {
    const hi    = BIN_EDGES[i + 1];
    const count = full.filter(d => d.p >= lo && d.p < hi).length;
    return { lo, hi, count, prop: k > 0 ? count / k : 0 };
  });
  const cum33 = BIN_EDGES.map(p => p === 0 ? 0 : powerAtP(p, NCP_33) / POWER_33);
  const expected33 = cum33.slice(1).map((c, i) => c - cum33[i]);

  const stouffer = scores => scores.length ? scores.reduce((a, b) => a + b, 0) / Math.sqrt(scores.length) : NaN;
  // Under 33% power pp = 1 − up/share, where up = P(more extreme result). Φ⁻¹(1 − x) = −Φ⁻¹(x)
  // keeps full precision for very small p-values.
  const up33 = d => normalSF(d.z - NCP_33) + normalSF(d.z + NCP_33);
  const rightSkewZ     = stouffer(full.map(d => normalQuantile(clampP(d.p / 0.05))));
  const rightSkewHalfZ = stouffer(half.map(d => normalQuantile(clampP(d.p / 0.025))));
  const flatnessZ      = stouffer(full.map(d => -normalQuantile(clampP(up33(d) / POWER_33))));
  const flatnessHalfZ  = stouffer(half.map(d => -normalQuantile(clampP(up33(d) / (POWER_33 * HALF_33)))));

  const pOf = Z => isFinite(Z) ? normalSF(-Z) : NaN;
  const rightSkewP = pOf(rightSkewZ), rightSkewHalfP = pOf(rightSkewHalfZ);
  const flatnessP  = pOf(flatnessZ),  flatnessHalfP  = pOf(flatnessHalfZ);
  const rightSkewBinomP = k ? binomialCDF(k - kHalf, k, 0.5) : NaN;       // P(X ≥ kHalf), by symmetry
  const flatnessBinomP  = k ? binomialCDF(kHalf, k, HALF_33) : NaN;

  let verdict = "inconclusive";
  if (k < 3) verdict = "insufficient";
  else if (rightSkewHalfP < 0.05 || (rightSkewHalfP < 0.10 && rightSkewP < 0.10)) verdict = "evidential";
  else if (flatnessP < 0.05 || (flatnessHalfP < 0.10 && flatnessBinomP < 0.10)) verdict = "no-evidential";

  return {
    k, kHalf, bins, expected0: 0.20, expected33,
    rightSkewZ, rightSkewP, rightSkewHalfZ, rightSkewHalfP, rightSkewBinomP,
    flatnessZ, flatnessP, flatnessHalfZ, flatnessHalfP, flatnessBinomP,
    verdict,
  };
}

// ================ P-UNIFORM (van Assen, van Aert & Wicherts, 2015) ================
// pUniform(studies)
//
// Bias-corrected effect estimate and two tests, based on the p-values of the significant
// studies being uniform, given that they are significant, at the true effect δ. Same as
// puniform(yi, vi, side, method = "P") in the authors' R package.
//
// Only significant studies in one direction are used. Effects of the opposite sign are left out
// (van Aert, Wicherts & van Assen 2016, footnote 5) and counted in kOpposite. The direction is
// that of the fixed-effect estimate; the user of the R package chooses it with `side`.
//
// With effects mirrored so that this direction is positive, for each study used:
//
//   q_i(δ) = P(Z ≥ z_i − δ/se_i) / P(Z ≥ 1.96 − δ/se_i)          (conditional p-value)
//
// Σq_i(δ) increases with δ and is a sum of k uniforms (Irwin-Hall) at the true δ:
//   estimate      : Σq_i(δ) = k/2
//   95% CI        : Σq_i(δ) = the 2.5% and 97.5% points of that distribution (exact for k ≤ 100)
//   test of δ = 0 : Z = [Σq_i(0) − k/2] / √(k/12),     p = Φ(Z)
//   bias test     : same with the fixed-effect estimate of ALL studies in place of 0, p = 1 − Φ(Z)
//
// Returns
// -------
//   k, kOpposite     — significant studies used, and left out because of their direction
//   direction        — 1 or −1, the direction used
//   estimate, ciLow, ciHigh — on the scale and with the sign of yi (NaN if not solvable)
//   fe, feSE         — fixed-effect estimate of all studies, tested by the bias test
//   Z_sig, p_sig     — test of no effect
//   Z_bias, p_bias   — publication-bias test
//   significantEffect, biasDetected — p < .05 and k ≥ 3

const Z_CRIT = -normalQuantile(0.025);     // not the rounded Z_95: must match the p < .05 filter exactly

// q for one study: P(Z ≥ z − λ) / P(Z ≥ c − λ), with z ≥ c. Mills ratios avoid 0/0 far in the tail.
function conditionalP(z, c, lambda) {
  const a = z - lambda, b = c - lambda;
  return b <= 0 ? normalSF(a) / normalSF(b)
                : Math.exp(-(z - c) * (a + b) / 2) * normalMills(a) / normalMills(b);
}

// 2.5% point of the sum of k independent uniforms. The recurrence
// F_n(x) = [x F_{n−1}(x) + (n − x) F_{n−1}(x − 1)] / n has only positive terms, so it is stable.
function uniformSumLower(k) {
  if (k > 100) return k / 2 - Z_CRIT * Math.sqrt(k / 12);
  const cdf = x => {
    const F = Array.from({ length: k + 1 }, (_, i) => x - i >= 0 ? 1 : 0);          // F_0(x − i)
    for (let n = 1; n <= k; n++)
      for (let i = 0; i <= k - n; i++) {
        const u = x - i;
        F[i] = u <= 0 ? 0 : u >= n ? 1 : (u * F[i] + (n - u) * F[i + 1]) / n;
      }
    return F[0];
  };
  return bisect(x => 0.025 - cdf(x), 0, k / 2);
}

export function pUniform(studies) {
  const all = studies.filter(d => isFinite(d.yi) && isFinite(d.se) && d.se > 0);
  const W   = all.reduce((acc, d) => acc + 1 / d.se ** 2, 0);
  const fe  = all.reduce((acc, d) => acc + d.yi / d.se ** 2, 0) / W;                // NaN with no studies
  const direction = fe < 0 ? -1 : 1;

  const significant = all.filter(d => 2 * normalSF(Math.abs(d.yi / d.se)) < 0.05);
  const used = significant.filter(d => d.yi * direction > 0).map(d => ({ z: Math.abs(d.yi / d.se), se: d.se }));
  const k = used.length, kOpposite = significant.length - k;
  const result = {
    k, kOpposite, direction, fe, feSE: Math.sqrt(1 / W),
    estimate: NaN, ciLow: NaN, ciHigh: NaN,
    Z_sig: NaN, p_sig: NaN, Z_bias: NaN, p_bias: NaN,
    significantEffect: false, biasDetected: false,
  };
  if (k === 0) return result;

  // From here on effects are mirrored, so that the direction used is positive.
  const sumQ  = delta => used.reduce((acc, d) => acc + conditionalP(d.z, Z_CRIT, delta / d.se), 0);
  const zStat = delta => (sumQ(delta) - k / 2) / Math.sqrt(k / 12);

  const maxY = Math.max(...used.map(d => d.z * d.se)), maxSE = Math.max(...used.map(d => d.se));
  function solve(target) {
    let hi = maxY + maxSE, lo = -hi;
    for (let i = 0; sumQ(hi) < target; i++) { if (i > 60) return NaN; hi *= 2; }
    for (let i = 0; sumQ(lo) > target; i++) { if (i > 60) return NaN; lo *= 2; }
    return bisect(delta => target - sumQ(delta), lo, hi);
  }
  const cv = uniformSumLower(k);
  const low = solve(cv), high = solve(k - cv);

  result.estimate = direction * solve(k / 2);
  result.ciLow    = direction > 0 ? low  : -high;
  result.ciHigh   = direction > 0 ? high : -low;
  result.Z_sig    = zStat(0);
  result.p_sig    = normalSF(-result.Z_sig);
  result.Z_bias   = zStat(fe * direction);
  result.p_bias   = normalSF(result.Z_bias);
  result.significantEffect = k >= 3 && result.p_sig  < 0.05;
  result.biasDetected      = k >= 3 && result.p_bias < 0.05;
  return result;
}

// =============================================================================
// BFGS MINIMIZER
// =============================================================================
// Minimizes f: Rⁿ → R via the inverse-Hessian form of BFGS with a numerical
// central-difference gradient and Armijo backtracking line search.
// Broyden (1970), Fletcher (1970), Goldfarb (1970), Shanno (1970); Armijo (1966).
//
// Parameters
// ----------
//   f    : objective function, accepts an array of length n, returns a scalar
//   x0   : starting point (array length n) — not modified
//   opts : optional overrides
//     maxIter  (default 400)  — maximum number of iterations
//     gtol     (default 1e-6) — gradient-norm convergence threshold
//     ftol     (default 1e-10)— |Δf| convergence threshold
//     c1       (default 1e-4) — Armijo sufficient-decrease constant
//
// Returns { x, fval, gnorm, iters, converged }
//   x         — best parameter vector found
//   fval      — f(x)
//   gnorm     — ‖∇f(x)‖ at return
//   iters     — iterations completed
//   converged — true if gnorm < gtol or |Δf| < ftol was satisfied
// =============================================================================
export function bfgs(f, x0, opts = {}) {
  const maxIter = opts.maxIter ?? 400;
  const gtol    = opts.gtol    ?? 1e-6;
  const ftol    = opts.ftol    ?? 1e-10;
  const c1      = opts.c1      ?? 1e-4;
  const n       = x0.length;

  // Central-difference numerical gradient
  function numGrad(x) {
    const g = new Array(n);
    for (let j = 0; j < n; j++) {
      const h = Math.max(1e-5, 1e-5 * Math.abs(x[j]));
      const xp = x.slice(); xp[j] += h;
      const xm = x.slice(); xm[j] -= h;
      g[j] = (f(xp) - f(xm)) / (2 * h);
    }
    return g;
  }

  // Symmetric matrix–vector product
  function mv(H, v) {
    const r = new Array(n).fill(0);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        r[i] += H[i][j] * v[j];
    return r;
  }

  function dot(a, b) {
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i] * b[i];
    return s;
  }

  function eye() {
    return Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 1.0 : 0.0))
    );
  }

  let H    = eye();
  let x    = x0.slice();
  let fval = f(x);
  let g    = numGrad(x);

  let iters = 0;
  let converged = false;

  for (; iters < maxIter; iters++) {
    const gnorm = Math.sqrt(dot(g, g));
    if (gnorm < gtol) { converged = true; break; }

    // Search direction d = −Hg
    let d  = mv(H, g).map(v => -v);
    let dg = dot(d, g);

    // If d is not a descent direction, reset H to identity and use steepest descent
    if (dg >= 0) {
      H  = eye();
      d  = g.map(v => -v);
      dg = dot(d, g);
    }

    // Armijo backtracking line search
    let alpha    = 1.0;
    let xnew, fnew;
    let accepted = false;
    for (let sh = 0; sh < 20; sh++) {
      xnew = x.map((xi, j) => xi + alpha * d[j]);
      fnew = f(xnew);
      if (fnew <= fval + c1 * alpha * dg) { accepted = true; break; }
      alpha /= 2;
    }

    if (!accepted) break;   // line search failed — return best point so far

    const s    = d.map(v => v * alpha);
    const gnew = numGrad(xnew);
    const y    = gnew.map((gi, j) => gi - g[j]);

    const sy = dot(s, y);
    const ss = dot(s, s);
    const yy = dot(y, y);

    // BFGS inverse-Hessian update (skipped if curvature condition fails)
    if (sy > 1e-12 * Math.sqrt(ss * yy)) {
      const Hy  = mv(H, y);
      const yHy = dot(y, Hy);
      const rho = 1.0 / sy;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          H[i][j] += rho * ((1.0 + rho * yHy) * s[i] * s[j]
                            - s[i] * Hy[j] - Hy[i] * s[j]);
        }
      }
    }

    const fdiff = Math.abs(fval - fnew);
    x    = xnew;
    fval = fnew;
    g    = gnew;

    if (fdiff < ftol) { converged = true; iters++; break; }
  }

  return { x, fval, gnorm: Math.sqrt(dot(g, g)), iters, converged };
}

// =============================================================================
// SELECTION MODEL HELPERS
// =============================================================================

// selIntervalProbs — probability that study i's true effect falls in each
// selection interval, under the marginal distribution Y_i ~ N(mu, vi + τ²).
//
//   mu       : pooled mean
//   totalVar : vi + τ²  (marginal variance for study i)
//   se_i     : sqrt(vi)   (study i's standard error, used to define boundaries)
//   zcuts    : normal quantiles of the p-value cutpoints
//              zcuts[j] = Φ⁻¹(1 − cuts[j]);  length K (same as cuts)
//              zcuts[K-1] = Φ⁻¹(0) = −∞ (lower boundary of last interval)
//   sides    : 1 = one-sided p-values (default), 2 = two-sided
//
// Returns an array of K probabilities that sum to 1 (up to floating-point error).
//
// One-sided interval layout (K intervals, K-1 interior boundaries):
//   j=0     :  y ∈ [se_i·z₀,  +∞)           — smallest p-values
//   j=1..K-2:  y ∈ [se_i·zⱼ,  se_i·zⱼ₋₁)
//   j=K-1   :  y ∈ (−∞,        se_i·z_{K-2}) — largest p-values
export function selIntervalProbs(mu, totalVar, se_i, zcuts, sides) {
  const K  = zcuts.length;
  const sd = Math.sqrt(totalVar);
  const p  = new Array(K);

  if (sides === 1) {
    for (let j = 0; j < K; j++) {
      // Upper boundary in standardised units: +∞ for j=0, else se_i·z_{j-1}
      const hiZ = j === 0   ? Infinity  : (se_i * zcuts[j - 1] - mu) / sd;
      // Lower boundary: −∞ for j=K-1, else se_i·z_j
      const loZ = j === K - 1 ? -Infinity : (se_i * zcuts[j]     - mu) / sd;
      p[j] = Math.max(0, normalCDF(hiZ) - normalCDF(loZ));
    }
  } else {
    // Two-sided: p = 2·(1 − Φ(|y/se_i|)).
    // Interval j covers |y| ∈ [lo, hi):
    //   j=0:     |y| ∈ [se_i·z_0,    ∞)             — most significant
    //   j=1..K-2:|y| ∈ [se_i·z_j,    se_i·z_{j-1})
    //   j=K-1:   |y| ∈ [0,           se_i·z_{K-2})  — least significant
    // P(|Y| ∈ [lo, hi)) = P(|Y| ≥ lo) − P(|Y| ≥ hi)
    //   P(|Y| ≥ a) = Φ((−a−μ)/sd) + 1 − Φ((a−μ)/sd)
    for (let j = 0; j < K; j++) {
      const lo = j === K - 1 ? 0       : se_i * zcuts[j];
      const hi = j === 0     ? Infinity : se_i * zcuts[j - 1];
      const pLo = lo === 0        ? 1 : normalCDF((-lo - mu) / sd) + (1 - normalCDF((lo - mu) / sd));
      const pHi = hi === Infinity ? 0 : normalCDF((-hi - mu) / sd) + (1 - normalCDF((hi - mu) / sd));
      p[j] = Math.max(0, pLo - pHi);
    }
  }
  return p;
}

// selIntervalIdx — returns the interval index j (0-based) that study i belongs
// to, based on its observed p-value relative to the cutpoints array.
//
//   yi   : observed effect size for study i
//   se_i : standard error of study i
//   cuts : p-value cutpoints array, e.g. [0.025, 0.05, 0.10, 0.25, 0.50, 1.0]
//   sides: 1 (one-sided) or 2 (two-sided)
export function selIntervalIdx(yi, se_i, cuts, sides) {
  const pval = sides === 2
    ? 2 * (1 - normalCDF(Math.abs(yi / se_i)))
    : 1 - normalCDF(yi / se_i);
  for (let j = 0; j < cuts.length; j++) {
    if (pval <= cuts[j]) return j;
  }
  return cuts.length - 1;  // pval = 1.0 always lands in the last interval
}

// =============================================================================
// SELECTION MODEL LOG-LIKELIHOOD (Vevea-Hedges 1995)
// =============================================================================
// Computes the *negative* log-likelihood for minimisation (BFGS convention).
//
// Model: study i is observed with probability proportional to ω_j when its
// p-value falls in interval j.  The likelihood correction divides each study's
// density by the normalising constant c_i = Σ_j ω_j · P(Y_i ∈ interval j | μ, τ²+σᵢ²).
//
// Parameters vector layout:
//   params[0]       = μ            (pooled mean)
//   params[1]       = ρ            (log τ², i.e. τ² = exp(ρ))
//   params[2..K]    = α₁, …, α_{K-1}  (log relative weights; ω_j = exp(α_j),
//                                       ω₀ = 1 is the reference category)
//
// Arguments
//   params : parameter vector of length K+1 (K = cuts.length)
//   yi     : array of observed effect sizes (length n)
//   vi     : array of within-study variances (length n)
//   cuts   : p-value cutpoints, e.g. [0.025, 0.05, 0.10, 0.25, 0.50, 1.0]
//   sides  : 1 (one-sided, default) or 2 (two-sided)
//
// Identity: when all α_j = 0 (ω_j = 1 ∀j), c_i = 1 and log(ω_{j_i}) = 0, so
//   selectionLogLik([μ, log(τ²), 0,…,0], yi, vi, cuts) = −logLik(studies, μ, τ²)
export function selectionLogLik(params, yi, vi, cuts, sides = 1) {
  const K    = cuts.length;
  const mu   = params[0];
  const tau2 = Math.exp(params[1]);

  // Selection weights: ω₀ = 1 (reference), ω_j = exp(α_j) for j ≥ 1
  const omega = new Array(K);
  omega[0] = 1.0;
  for (let j = 1; j < K; j++) omega[j] = Math.exp(params[j + 1]);

  // Precompute normal quantiles of the cutpoints (reused across all studies)
  // One-sided: z_j = Φ⁻¹(1 − c_j)   (z such that P(Z > z) = c_j)
  // Two-sided: z_j = Φ⁻¹(1 − c_j/2) (z such that P(|Z| > z) = c_j)
  const zcuts = sides === 2
    ? cuts.map(c => normalQuantile(1 - c / 2))
    : cuts.map(c => normalQuantile(1 - c));

  let negLL = 0;
  for (let i = 0; i < yi.length; i++) {
    const se_i     = Math.sqrt(vi[i]);
    const totalVar = vi[i] + tau2;

    // Standard normal log-likelihood contribution (negated for minimisation)
    negLL += 0.5 * (Math.log(totalVar) + (yi[i] - mu) ** 2 / totalVar);

    // Normalising constant c_i = Σ_j ω_j · P(Y_i in interval j | μ, τ²+σᵢ²)
    const probs = selIntervalProbs(mu, totalVar, se_i, zcuts, sides);
    let c_i = 0;
    for (let j = 0; j < K; j++) c_i += omega[j] * probs[j];
    if (c_i <= 0) return Infinity;   // degenerate — all weight on empty intervals

    // Selection term: log(ω_{j_i}) − log(c_i)
    const j_i = selIntervalIdx(yi[i], se_i, cuts, sides);
    negLL -= Math.log(omega[j_i]);
    negLL += Math.log(c_i);
  }
  return negLL;
}

// =============================================================================
// VEVEA-HEDGES SELECTION MODEL — full API
// =============================================================================

// Default p-value cutpoints (one-sided or two-sided).
// Each entry is an upper boundary; the last entry must be 1.0.
// K = cuts.length defines the number of selection intervals.
// The first interval [0, cuts[0]) carries ω₀ = 1 (reference weight).
export const SEL_CUTS_ONE_SIDED = [0.025, 0.05, 0.10, 0.25, 0.50, 1.0];
export const SEL_CUTS_TWO_SIDED = [0.025, 0.05, 0.10, 0.25, 0.50, 1.0];

// =============================================================================
// SELECTION_PRESETS — named fixed-weight sensitivity presets
// =============================================================================
// Follows Vevea & Woods (2005) Table 1 and JASP conventions.
// Each preset specifies a fixed ω vector and the corresponding p-value
// cutpoints and sidedness.  ω[0] = 1 is the reference interval (most
// significant); ω[j] < 1 means studies in that interval are under-represented
// relative to the reference.
//
// These are used for sensitivity analysis: ω is held fixed, and only μ and τ²
// are estimated via veveaHedges().  The "1" suffix → one-sided p-values;
// the "2" suffix → two-sided p-values.
//
// Reference cuts for all presets: [0.025, 0.05, 0.10, 0.25, 0.50, 1.0]
// =============================================================================
export const SELECTION_PRESETS = {
  // ---- One-sided ----
  mild1: {
    label:  "Mild (one-sided)",
    sides:  1,
    cuts:   [0.025, 0.05, 0.10, 0.25, 0.50, 1.0],
    omega:  [1, 1, 0.75, 0.75, 0.5, 0.25],
  },
  moderate1: {
    label:  "Moderate (one-sided)",
    sides:  1,
    cuts:   [0.025, 0.05, 0.10, 0.25, 0.50, 1.0],
    omega:  [1, 0.9, 0.5, 0.3, 0.2, 0.1],
  },
  severe1: {
    label:  "Severe (one-sided)",
    sides:  1,
    cuts:   [0.025, 0.05, 0.10, 0.25, 0.50, 1.0],
    omega:  [1, 0.5, 0.1, 0.1, 0.05, 0.01],
  },
  // ---- Two-sided ----
  mild2: {
    label:  "Mild (two-sided)",
    sides:  2,
    cuts:   [0.025, 0.05, 0.10, 0.25, 0.50, 1.0],
    omega:  [1, 1, 0.75, 0.75, 0.5, 0.25],
  },
  moderate2: {
    label:  "Moderate (two-sided)",
    sides:  2,
    cuts:   [0.025, 0.05, 0.10, 0.25, 0.50, 1.0],
    omega:  [1, 0.9, 0.5, 0.3, 0.2, 0.1],
  },
};


// GL20_X/GL20_W and GH20_X/GH20_W imported from quadrature.js (single source of truth).
const _SQRT_PI = Math.sqrt(Math.PI);

// continuousNormConst — normalising constant for a continuous weight function.
// Computes A_i = ∫ wFn(p(y)) · φ((y−μ)/σᵢ)/σᵢ dy via 20-point GH quadrature.
//
//   p(y) = 1 − Φ(y/seᵢ)         when sides = 1 (one-sided)
//   p(y) = 2·(1 − Φ(|y|/seᵢ))   when sides = 2 (two-sided)
//
// Returns a positive scalar (≈ E[w(p(Y_i)) | μ, τ²+vᵢ]).
function continuousNormConst(mu, tau2, vi, wFn, sides) {
  const sigma_i = Math.sqrt(vi + tau2);
  const se_i    = Math.sqrt(vi);
  let sum = 0;
  for (let j = 0; j < 20; j++) {
    const y = mu + GH20_X[j] * Math.SQRT2 * sigma_i;
    const p = sides === 2
      ? 2 * (1 - normalCDF(Math.abs(y) / se_i))
      : 1 - normalCDF(y / se_i);
    sum += GH20_W[j] * wFn(p);
  }
  return sum / _SQRT_PI;
}

// betaNormConst — normalising constant for the beta weight w(p;a,b)=p^(a−1)·(1−p)^(b−1).
//
// Two-sided case: the integrand has an integrable singularity at y=0 (p→1,
// (1−p)^(b−1)→∞ when b<1).  Near y=0: (1−p) ≈ K·y, p ≈ 1 with K=√(2/π)/seᵢ,
// so the integrand behaves like (K·y)^(b−1)·φ(0;μ,σ), and
//   ∫_0^ε (K·y)^(b−1) dy  = K^(b−1)·ε^b / b  → ∞  as b→0.
// GL-20 on [0, δ] places its closest node at y ≈ 0.003·δ — too far from y=0
// when b is small, so it misses the spike and computes A_i ≈ 0 instead of ∞.
//
// Fix: compute ±[0, ε] analytically via the incomplete beta series
//   ∫_0^ε p^{a−1}·(1−p)^{b−1}·φ(y;μ,σ) dy  ≈  φ(0;μ,σ)/K · B_inc(K·ε; b, a)
//   B_inc(x; p, q) = ∫_0^x t^{p−1}·(1−t)^{q−1} dt
//                  = Σ_{k=0}^∞ (−1)^k·C(q−1,k)·x^{p+k}/(p+k)
// then use GL-20 on [ε, δ] and the outer pieces where the integrand is smooth.
// pval_min: lower bound for p-value clamping (1e-5 for beta to match metafor, 1e-15 otherwise)
function betaNormConst(mu, tau2, vi, a, b, sides, pval_min = 1e-5) {
  const sigma_i  = Math.sqrt(vi + tau2);
  const se_i     = Math.sqrt(vi);
  const inv_norm = 1 / (sigma_i * Math.SQRT2 * Math.sqrt(Math.PI));

  function integrand(y) {
    const p  = sides === 2
      ? 2 * (1 - normalCDF(Math.abs(y) / se_i))
      : 1 - normalCDF(y / se_i);
    const pc = Math.max(pval_min, Math.min(1 - pval_min, p));
    const w  = Math.pow(pc, a - 1) * Math.pow(1 - pc, b - 1);
    if (!isFinite(w)) return 0;
    const z  = (y - mu) / sigma_i;
    return w * Math.exp(-0.5 * z * z) * inv_norm;
  }

  function glIntegral(lo, hi) {
    const mid  = 0.5 * (lo + hi);
    const half = 0.5 * (hi - lo);
    let s = 0;
    for (let j = 0; j < 20; j++) s += GL20_W[j] * integrand(mid + half * GL20_X[j]);
    return s * half;
  }

  const y_lo = mu - 8 * sigma_i;
  const y_hi = mu + 8 * sigma_i;

  if (sides !== 2) {
    return glIntegral(y_lo, y_hi);
  }

  // Analytical piece for ±[0, ε], ε = seᵢ/10.
  // K·ε = √(2/π)/10 ≈ 0.0798 — a universal constant independent of seᵢ.
  // Error of linear approximation (1−p) ≈ K·y at y=ε: < 0.3%.
  const eps   = se_i / 10;
  const delta = 6 * se_i;
  const K     = Math.sqrt(2 / Math.PI) / se_i;
  const x_inc = K * eps;     // ≈ 0.0798
  const D0    = Math.exp(-0.5 * (mu / sigma_i) ** 2) * inv_norm;  // φ(0; μ, σᵢ)/σᵢ

  // Incomplete beta series: B_inc(x; b, a) = Σ_{k≥0} (−1)^k·C(a−1,k)·x^{b+k}/(b+k)
  let B_inc = 0, coeff = 1;
  for (let k = 0; k < 80; k++) {
    const contrib = Math.pow(x_inc, b + k) / (b + k);
    B_inc += (k % 2 === 0 ? 1 : -1) * coeff * contrib;
    const next = coeff * (a - 1 - k) / (k + 1);
    if (!isFinite(next) || Math.abs(next * Math.pow(x_inc, b + k + 1)) < 1e-14 * Math.abs(B_inc) + 1e-300) break;
    coeff = next;
  }
  if (!isFinite(B_inc) || B_inc < 0) B_inc = 0;

  // Factor 2: both positive and negative halves are symmetric in |y|.
  const analytical = 2 * D0 / K * B_inc;

  // GL-20 on [ε, δ] and [−δ, −ε] (smooth, singularity not reached) plus outer pieces.
  let numerical = 0;
  if (delta > eps) numerical += glIntegral(eps, delta) + glIntegral(-delta, -eps);
  if (y_lo < -delta) numerical += glIntegral(y_lo, -delta);
  if (y_hi >  delta) numerical += glIntegral(delta, y_hi);

  return analytical + numerical;
}

// Upper bound on log-scale shape parameters for continuous selection models.
// Matches metafor selmodel() which constrains δ ≤ exp(100) ≈ 2.7×10^43.
// Beyond this the weight function collapses to a step function, the Hessian
// becomes ill-conditioned, and the asymptotic theory for the LRT breaks down.
// The soft-wall is applied inside makeWFn and extractShapeParams: any logδ > 100
// evaluates identically to logδ = 100, so BFGS sees zero gradient there and stops.
const SEL_MAX_LOG_SHAPE = 100;

// =============================================================================
// _fitContinuousSelModel — shared BFGS/Hessian/LRT engine for all four
// continuous selection models (halfnorm, power, negexp, beta).
//
//   makeWFn(logShapes) → { w, normConst }
//     logShapes: log-scale shape params from result.x.slice(2).
//     w(p):                weight function — must be positive for observed pvals.
//     normConst(mu, tau2, vi_i): normalising constant E[w(p(Y))|mu, tau2, vi_i].
//
//   initGrid: array of initial log-shape vectors, e.g. [[ld0], [ld1], ...]
//   lrtDf: degrees of freedom for the LRT (1 for 1-param models, 2 for beta)
//   pvalMin: p-value floor for clamping observed p-values (1e-15 or 1e-5 for beta)
//
//   extractShapeParams(logShapeFits, getSE) → object with named shape params.
// =============================================================================
function _fitContinuousSelModel({ studies, sides, weightFn, makeWFn, initGrid, lrtDf, pvalMin, extractShapeParams }) {
  const valid = validStudies(studies);
  const k     = valid.length;
  if (k < 4) return { error: "insufficient_k", k, minK: 4, weightFn };

  const yi = valid.map(s => s.yi);
  const vi = valid.map(s => s.vi);
  const mUnsel      = meta(valid, "ML");
  const logLikUnsel = logLik(valid, mUnsel.RE, mUnsel.tau2);

  const pvals = yi.map((y, i) => {
    const se_i = Math.sqrt(vi[i]);
    const p    = sides === 2
      ? 2 * (1 - normalCDF(Math.abs(y) / se_i))
      : 1 - normalCDF(y / se_i);
    return Math.max(pvalMin, Math.min(1 - pvalMin, p));
  });

  function nLL(params) {
    const mu   = params[0];
    const tau2 = Math.exp(params[1]);
    const { w, normConst } = makeWFn(params.slice(2));
    let ll = 0;
    for (let i = 0; i < k; i++) {
      const totalVar = vi[i] + tau2;
      ll += 0.5 * (Math.log(totalVar) + (yi[i] - mu) ** 2 / totalVar);
      const wi = w(pvals[i]);
      if (!(wi > 0)) return Infinity;
      ll -= Math.log(wi);
      const c_i = normConst(mu, tau2, vi[i]);
      if (!(c_i > 0) || !isFinite(c_i)) return Infinity;
      ll += Math.log(c_i);
    }
    return ll;
  }

  const mu0  = mUnsel.RE;
  const rho0 = Math.log(Math.max(mUnsel.tau2, 1e-9));
  let result = null;
  for (const init of initGrid) {
    const r = bfgs(nLL, [mu0, rho0, ...init]);
    if (result === null || r.fval < result.fval) result = r;
  }

  const [mu_fit, rho_fit, ...logShapeFits] = result.x;
  const mu   = mu_fit;
  const tau2 = Math.exp(rho_fit);
  const logLikSel = -result.fval;

  const hess = numericalHessian(nLL, result.x, result.fval);
  const inv  = inverseWithRidge(hess);

  function getSE(j) {
    if (inv !== null && inv[j][j] > 0) return Math.sqrt(inv[j][j]);
    return hess[j][j] > 0 ? 1 / Math.sqrt(hess[j][j]) : NaN;
  }

  const se_mu   = getSE(0);
  const se_rho  = getSE(1);
  const se_tau2 = isFinite(se_rho) ? tau2 * se_rho : NaN;

  const zval_mu = mu / se_mu;
  const pval_mu = 2 * (1 - normalCDF(Math.abs(zval_mu)));
  const ci_mu   = [mu - Z_95 * se_mu, mu + Z_95 * se_mu];

  const lrt_stat = 2 * (logLikSel - logLikUnsel);
  const lrt_p    = lrt_stat > 0 ? 1 - chiSquareCDF(lrt_stat, lrtDf) : 1;

  const _log2pi = Math.log(2 * Math.PI);
  return {
    mu, se_mu, zval_mu, pval_mu, ci_mu,
    tau2, se_tau2,
    ...extractShapeParams(logShapeFits, getSE),
    logLikSel:   logLikSel   - k * 0.5 * _log2pi,
    logLikUnsel: logLikUnsel - k * 0.5 * _log2pi,
    LRT: lrt_stat, LRTdf: lrtDf, LRTp: lrt_p,
    RE_unsel:     mUnsel.RE,
    tau2_unsel:   mUnsel.tau2,
    ciLow_unsel:  mUnsel.ciLow,
    ciHigh_unsel: mUnsel.ciHigh,
    converged: result.converged,
    iters:     result.iters,
    convergence: { converged: result.converged, iters: result.iters, maxIters: 500,
                   reason: result.converged ? null : 'max_iters', source: 'bfgs_' + weightFn },
    k, sides,
    weightFn,
  };
}

// =============================================================================
// HALF-NORMAL SELECTION MODEL
// =============================================================================
// halfNormalSelModel(studies, opts)
//
// Fits a continuous selection model with a half-normal-inspired weight function:
//   w(p; δ) = Φ(Φ⁻¹(1−p) · δ),   δ ≥ 0
//
// p is the one- or two-sided p-value of the observed effect.
// z_p = Φ⁻¹(1−p) is the standard normal quantile (z-statistic for one-sided p).
//
// Interpretation:
//   δ = 0   → w = Φ(0) = 0.5 for all p; after normalising, weights are equal
//              (no selection; selection terms cancel, reduces to unweighted RE)
//   δ > 0   → smaller p → larger z_p → Φ(z_p·δ) → 1  (significant results preferred)
//   δ → ∞   → sharp threshold at p = 0.5 (only studies with p < 0.5 selected)
//
// This formulation is monotone decreasing in p: most significant studies (p→0)
// always have the highest selection weight (w→1), giving positive publication bias
// when δ > 0.
//
// BFGS is run over [μ, log(τ²+ε), log(δ+ε)] to enforce δ ≥ 0.
//
// NOTE: The exact formula may differ from metafor selmodel(type="halfnorm").
// Cross-validate with generate.R block HN-1 and adjust if needed.
//
// Parameters estimated:
//   μ   — pooled mean
//   τ²  — between-study variance
//   δ   — selection parameter (unrestricted)
//
// BFGS is run over [μ, log(τ²+ε), δ]; SEs from numerical Hessian (delta method).
// LRT compares the selection model vs. the unweighted ML model (df = 1).
//
// Arguments:
//   studies — array of { yi, vi } objects (invalid rows silently dropped)
//   opts    — { sides: 1|2 (default 1) }
//
// Returns:
//   mu, se_mu, zval_mu, pval_mu, ci_mu   — pooled estimate with inference
//   tau2, se_tau2                          — between-study variance
//   delta, se_delta                        — selection parameter
//   logLikSel, logLikUnsel                 — log-likelihoods
//   LRT, LRTdf, LRTp                       — likelihood ratio test (df = 1)
//   RE_unsel, tau2_unsel, ciLow_unsel, ciHigh_unsel
//   converged, iters, k, sides, weightFn: "halfnorm"
//   error: "insufficient_k" if k < 4
export function halfNormalSelModel(studies, opts = {}) {
  const sides   = opts.sides ?? 1;
  const pvalMin = 1e-15;
  return _fitContinuousSelModel({
    studies, sides,
    weightFn: "halfnorm",
    pvalMin,
    makeWFn: ([logDelta]) => {
      const delta = Math.exp(Math.min(logDelta, SEL_MAX_LOG_SHAPE));
      const w = p => {
        const pc = Math.max(pvalMin, Math.min(1 - pvalMin, p));
        return normalCDF(normalQuantile(1 - pc) * delta);
      };
      return { w, normConst: (mu, tau2, vi) => continuousNormConst(mu, tau2, vi, w, sides) };
    },
    initGrid:           [[Math.log(1e-3)], [Math.log(0.5)], [Math.log(1.0)], [Math.log(2.0)]],
    lrtDf:              1,
    extractShapeParams: ([logDelta], getSE) => {
      const delta = Math.exp(Math.min(logDelta, SEL_MAX_LOG_SHAPE));
      const se_logDelta = getSE(2);
      return { delta, se_delta: isFinite(se_logDelta) ? delta * se_logDelta : NaN };
    },
  });
}

// =============================================================================
// POWER SELECTION MODEL
// =============================================================================
// powerSelModel(studies, opts)
//
// Fits a continuous selection model with a power weight function:
//   w(p; δ) = (1 − p)^δ,   δ ≥ 0
//
// Interpretation:
//   δ = 0   → w = 1 for all p; no selection (reduces to unweighted RE)
//   δ > 0   → smaller p → larger (1−p) → higher selection weight
//
// BFGS is run over [μ, log(τ²+ε), log(δ+ε)] to enforce δ ≥ 0.
// LRT compares the selection model vs. the unweighted ML model (df = 1).
//
// Arguments:
//   studies — array of { yi, vi } objects (invalid rows silently dropped)
//   opts    — { sides: 1|2 (default 1) }
//
// Returns:
//   mu, se_mu, zval_mu, pval_mu, ci_mu   — pooled estimate with inference
//   tau2, se_tau2                          — between-study variance
//   delta, se_delta                        — selection parameter
//   logLikSel, logLikUnsel                 — log-likelihoods
//   LRT, LRTdf, LRTp                       — likelihood ratio test (df = 1)
//   RE_unsel, tau2_unsel, ciLow_unsel, ciHigh_unsel
//   converged, iters, k, sides, weightFn: "power"
//   error: "insufficient_k" if k < 4
export function powerSelModel(studies, opts = {}) {
  const sides   = opts.sides ?? 1;
  const pvalMin = 1e-15;
  return _fitContinuousSelModel({
    studies, sides,
    weightFn: "power",
    pvalMin,
    makeWFn: ([logDelta]) => {
      const delta = Math.exp(Math.min(logDelta, SEL_MAX_LOG_SHAPE));
      const w = p => {
        const pc = Math.max(pvalMin, Math.min(1 - pvalMin, p));
        return Math.pow(1 - pc, delta);
      };
      return { w, normConst: (mu, tau2, vi) => continuousNormConst(mu, tau2, vi, w, sides) };
    },
    initGrid:           [[Math.log(1e-3)], [Math.log(0.5)], [Math.log(1.0)], [Math.log(2.0)]],
    lrtDf:              1,
    extractShapeParams: ([logDelta], getSE) => {
      const delta = Math.exp(Math.min(logDelta, SEL_MAX_LOG_SHAPE));
      const se_logDelta = getSE(2);
      return { delta, se_delta: isFinite(se_logDelta) ? delta * se_logDelta : NaN };
    },
  });
}

// =============================================================================
// NEGATIVE EXPONENTIAL SELECTION MODEL
// =============================================================================
// negexpSelModel(studies, opts)
//
// Fits a continuous selection model with a negative exponential weight function:
//   w(p; δ) = exp(−δ · p),   δ ≥ 0
//
// Interpretation:
//   δ = 0   → w = 1 for all p; no selection (reduces to unweighted RE)
//   δ > 0   → smaller p → smaller −δ·p → exp closer to 1 → higher weight
//
// BFGS is run over [μ, log(τ²+ε), log(δ+ε)] to enforce δ ≥ 0.
// LRT compares the selection model vs. the unweighted ML model (df = 1).
//
// Arguments:
//   studies — array of { yi, vi } objects (invalid rows silently dropped)
//   opts    — { sides: 1|2 (default 1) }
//
// Returns:
//   mu, se_mu, zval_mu, pval_mu, ci_mu   — pooled estimate with inference
//   tau2, se_tau2                          — between-study variance
//   delta, se_delta                        — selection parameter
//   logLikSel, logLikUnsel                 — log-likelihoods
//   LRT, LRTdf, LRTp                       — likelihood ratio test (df = 1)
//   RE_unsel, tau2_unsel, ciLow_unsel, ciHigh_unsel
//   converged, iters, k, sides, weightFn: "negexp"
//   error: "insufficient_k" if k < 4
export function negexpSelModel(studies, opts = {}) {
  const sides   = opts.sides ?? 1;
  const pvalMin = 1e-15;
  return _fitContinuousSelModel({
    studies, sides,
    weightFn: "negexp",
    pvalMin,
    makeWFn: ([logDelta]) => {
      const delta = Math.exp(Math.min(logDelta, SEL_MAX_LOG_SHAPE));
      const w = p => {
        const pc = Math.max(pvalMin, Math.min(1 - pvalMin, p));
        return Math.exp(-delta * pc);
      };
      return { w, normConst: (mu, tau2, vi) => continuousNormConst(mu, tau2, vi, w, sides) };
    },
    initGrid:           [[Math.log(1e-3)], [Math.log(0.5)], [Math.log(1.0)], [Math.log(2.0)]],
    lrtDf:              1,
    extractShapeParams: ([logDelta], getSE) => {
      const delta = Math.exp(Math.min(logDelta, SEL_MAX_LOG_SHAPE));
      const se_logDelta = getSE(2);
      return { delta, se_delta: isFinite(se_logDelta) ? delta * se_logDelta : NaN };
    },
  });
}

// =============================================================================
// BETA SELECTION MODEL
// =============================================================================
// betaSelModel(studies, opts)
//
// Fits a continuous selection model with an unnormalised beta density weight:
//   w(p; a, b) = p^(a−1) · (1−p)^(b−1),   a > 0, b > 0
//
// Interpretation:
//   a = 1, b = 1   → w = 1 for all p; no selection (reduces to unweighted RE)
//   a = 1, b > 1   → smaller p preferred (typical publication bias)
//   a < 1, b = 1   → larger p preferred (rare/perverse selection)
//   Most flexible shape among the four continuous weight models.
//
// BFGS is run over [μ, log(τ²+ε), log(a), log(b)] to enforce a, b > 0.
// LRT compares the selection model vs. the unweighted ML model (df = 2).
//
// Arguments:
//   studies — array of { yi, vi } objects (invalid rows silently dropped)
//   opts    — { sides: 1|2 (default 1) }
//
// Returns:
//   mu, se_mu, zval_mu, pval_mu, ci_mu   — pooled estimate with inference
//   tau2, se_tau2                          — between-study variance
//   a, se_a, b, se_b                       — beta shape parameters
//   logLikSel, logLikUnsel                 — log-likelihoods
//   LRT, LRTdf, LRTp                       — likelihood ratio test (df = 2)
//   RE_unsel, tau2_unsel, ciLow_unsel, ciHigh_unsel
//   converged, iters, k, sides, weightFn: "beta"
//   error: "insufficient_k" if k < 4
export function betaSelModel(studies, opts = {}) {
  const sides   = opts.sides ?? 1;
  // pvalMin=1e-5: clamp both observed pvals and the normConst integral.
  // Matches metafor's behavior — prevents degenerate a < 0.1 solutions when
  // some studies have extreme p-values (< 1e-5 in double precision).
  const pvalMin = 1e-5;
  return _fitContinuousSelModel({
    studies, sides,
    weightFn: "beta",
    pvalMin,
    makeWFn: ([logA, logB]) => {
      const a = Math.exp(Math.min(logA, SEL_MAX_LOG_SHAPE));
      const b = Math.exp(Math.min(logB, SEL_MAX_LOG_SHAPE));
      const w = p => {
        const pc = Math.max(pvalMin, Math.min(1 - pvalMin, p));
        return Math.pow(pc, a - 1) * Math.pow(1 - pc, b - 1);
      };
      return { w, normConst: (mu, tau2, vi) => betaNormConst(mu, tau2, vi, a, b, sides, pvalMin) };
    },
    // Multi-start: (log a, log b) pairs covering b<1 (near-null) and b>1 (pub bias)
    initGrid: [
      [0,              0              ],  // a=1, b=1 — uniform
      [0,              Math.log(2)    ],  // a=1, b=2 — mild selection
      [0,              Math.log(4)    ],  // a=1, b=4 — strong selection
      [Math.log(0.5),  Math.log(2)    ],  // a=0.5, b=2
      [0,              Math.log(0.75) ],  // a=1, b=0.75 — typical near-null
      [Math.log(1.2),  Math.log(0.75) ],  // a=1.2, b=0.75
      [Math.log(0.8),  Math.log(0.8)  ],  // a=0.8, b=0.8
      [0,              Math.log(0.5)  ],  // a=1, b=0.5
    ],
    lrtDf: 2,
    extractShapeParams: ([logA, logB], getSE) => {
      const a = Math.exp(Math.min(logA, SEL_MAX_LOG_SHAPE));
      const b = Math.exp(Math.min(logB, SEL_MAX_LOG_SHAPE));
      const se_logA = getSE(2);
      const se_logB = getSE(3);
      return {
        a, se_a: isFinite(se_logA) ? a * se_logA : NaN,
        b, se_b: isFinite(se_logB) ? b * se_logB : NaN,
      };
    },
  });
}

// =============================================================================
// veveaHedges(studies, cuts, sides)
// =============================================================================
// Fits the Vevea-Hedges (1995) step-function weight model for publication bias.
//
// The model assumes study i is observed with probability proportional to ω_{j(i)},
// where j(i) is determined by the study's one-sided (or two-sided) p-value and
// the cutpoint vector cuts.  ω₀ = 1 is the reference; ωⱼ = exp(αⱼ) for j ≥ 1.
//
// Parameters:
//   studies — array of { yi, vi } objects
//   cuts    — K-element array of p-value upper boundaries; last entry must be 1.0
//             Default: SEL_CUTS_ONE_SIDED = [0.025, 0.05, 0.10, 0.25, 0.50, 1.0]
//   sides   — 1 (one-sided, default) or 2 (two-sided)
//
// Returns:
//   mu, se_mu, zval_mu, pval_mu, ci_mu
//     Pooled mean and inference on the selection-model adjusted estimate.
//   tau2, se_tau2
//     Between-study variance (τ²) and its SE (delta method on log scale).
//   omega[K], se_omega[K]
//     Selection weights on natural scale (ω₀ = 1 fixed; se_omega[0] = NaN).
//   alpha[K], se_alpha[K]
//     Log selection weights (α₀ = 0 fixed; se_alpha[0] = NaN).
//   logLikSel    — log-likelihood of the selection model at MLE
//   logLikUnsel  — log-likelihood of the unweighted ML model (for LRT comparison)
//   LRT, LRTdf, LRTp
//     Likelihood ratio test: H₀: all ωⱼ = 1 (no selection); χ²(K−1).
//   RE_unsel, tau2_unsel, ciLow_unsel, ciHigh_unsel
//     Unweighted RE estimate and 95% CI (for display alongside corrected estimate).
//   converged, iters    — BFGS convergence status
//   cuts, sides, k, K   — configuration and study count
//   nPerInterval[K]     — observed study count per selection interval
// =============================================================================
// veveaHedges(studies, cuts, sides, fixedOmega)
//
// fixedOmega — optional K-element array of fixed selection weights for
//   sensitivity analysis (Vevea & Woods 2005).  When provided, only μ and τ²
//   are estimated; the selection weights are held at the specified values and
//   no LRT is computed.  When null (default), all parameters are estimated
//   by MLE (full Vevea-Hedges model).
export function veveaHedges(studies, cuts = SEL_CUTS_ONE_SIDED, sides = 1, fixedOmega = null) {
  const valid = validStudies(studies);
  const k = valid.length;
  const K = cuts.length;

  // Minimum k: fixed-omega needs k≥3 (2 free params); MLE needs k≥K+2
  const isFixed = fixedOmega !== null;
  const minK    = isFixed ? 3 : K + 2;
  if (k < minK) {
    return {
      error: "insufficient_k", k, K, minK,
      mu: NaN, tau2: NaN,
      omega: new Array(K).fill(NaN), se_omega: new Array(K).fill(NaN),
      LRT: NaN, LRTdf: NaN, LRTp: NaN,
      converged: false,
    };
  }

  const yi = valid.map(s => s.yi);
  const vi = valid.map(s => s.vi);

  // ---- Unweighted ML model (starting values and LRT baseline) ----
  const mUnsel      = meta(valid, "ML");
  const logLikUnsel = logLik(valid, mUnsel.RE, mUnsel.tau2);

  // ---- Shared helper: invert Hessian with progressive ridge fallback ----
  function invertHess(params, fval, f2) {
    const hess = numericalHessian(f2, params, fval);
    return { hess, inv: inverseWithRidge(hess) };
  }

  function getSE(hess, inv, j) {
    if (inv !== null && inv[j][j] > 0) return Math.sqrt(inv[j][j]);
    return hess[j][j] > 0 ? 1 / Math.sqrt(hess[j][j]) : NaN;
  }

  // ---- Study counts per selection interval (same for both branches) ----
  const nPerInterval = new Array(K).fill(0);
  for (let i = 0; i < k; i++)
    nPerInterval[selIntervalIdx(yi[i], Math.sqrt(vi[i]), cuts, sides)]++;

  // ==========================================================================
  // FIXED-OMEGA BRANCH (sensitivity analysis)
  // ==========================================================================
  if (isFixed) {
    const fixedAlpha = fixedOmega.map(w => Math.log(Math.max(w, 1e-15)));
    // Wrap selectionLogLik to only expose [mu, rho] as free parameters
    const f2 = x => selectionLogLik(
      [x[0], x[1], ...fixedAlpha.slice(1)], yi, vi, cuts, sides
    );

    const x0     = [mUnsel.RE, Math.log(Math.max(mUnsel.tau2, 1e-9))];
    const result = bfgs(f2, x0);
    const [mu_fit, rho_fit] = result.x;
    const mu    = mu_fit;
    const tau2  = Math.exp(rho_fit);
    const alpha = fixedAlpha;
    const omega = fixedOmega.slice();
    const logLikSel = -result.fval;

    const { hess, inv } = invertHess(result.x, result.fval, f2);
    const se_mu   = getSE(hess, inv, 0);
    const se_rho  = getSE(hess, inv, 1);
    const se_tau2 = isFinite(se_rho) ? tau2 * se_rho : NaN;
    // Weights are fixed — no SEs
    const se_omega = new Array(K).fill(NaN);
    const se_alpha = new Array(K).fill(NaN);

    const zval_mu = mu / se_mu;
    const pval_mu = 2 * (1 - normalCDF(Math.abs(zval_mu)));
    const ci_mu   = [mu - Z_95 * se_mu, mu + Z_95 * se_mu];

    const _log2pi_f = Math.log(2 * Math.PI);
    return {
      mu, se_mu, zval_mu, pval_mu, ci_mu,
      tau2, se_tau2,
      omega, se_omega,
      alpha, se_alpha,
      logLikSel:   logLikSel   - k * 0.5 * _log2pi_f,
      logLikUnsel: logLikUnsel - k * 0.5 * _log2pi_f,
      LRT: NaN, LRTdf: K - 1, LRTp: NaN,
      RE_unsel: mUnsel.RE, tau2_unsel: mUnsel.tau2,
      ciLow_unsel: mUnsel.ciLow, ciHigh_unsel: mUnsel.ciHigh,
      converged: result.converged, iters: result.iters,
      convergence: { converged: result.converged, iters: result.iters, maxIters: 400,
                     reason: result.converged ? null : 'max_iters', source: 'bfgs_vh' },
      cuts, sides, k, K, nPerInterval,
      fixed: true,
    };
  }

  // ==========================================================================
  // MLE BRANCH (estimate all parameters)
  // ==========================================================================

  // ---- Identify free alpha indices: non-reference intervals with ≥1 study ----
  // alpha[0] is always fixed at 0 (reference); alpha[j] for j≥1 is free only
  // when nPerInterval[j] > 0.  Empty intervals are fixed at alpha=0 (ω=1).
  const freeIdx = [];
  for (let j = 1; j < K; j++) {
    if (nPerInterval[j] > 0) freeIdx.push(j);
  }
  const nFree = freeIdx.length;

  // ---- Unidentifiable guard: reference interval (j=0) has no studies ----
  // When nPerInterval[0]=0, there are no studies to anchor the selection scale,
  // making the likelihood unbounded as ω→∞.  Return the unweighted ML result
  // with all ω fixed at 1 and the LRT undefined (df=0, p=1).
  if (nPerInterval[0] === 0) {
    const alpha0 = new Array(K).fill(0);
    const omega0 = new Array(K).fill(1);
    const zval_mu0 = mUnsel.RE / mUnsel.seRE;
    const pval_mu0 = 2 * (1 - normalCDF(Math.abs(zval_mu0)));
    return {
      mu: mUnsel.RE, se_mu: mUnsel.seRE, zval_mu: zval_mu0, pval_mu: pval_mu0,
      ci_mu: [mUnsel.ciLow, mUnsel.ciHigh],
      tau2: mUnsel.tau2, se_tau2: NaN,
      omega: omega0, se_omega: new Array(K).fill(NaN),
      alpha: alpha0, se_alpha: new Array(K).fill(NaN),
      logLikSel: logLikUnsel - k * 0.5 * Math.log(2 * Math.PI),
      logLikUnsel: logLikUnsel - k * 0.5 * Math.log(2 * Math.PI),
      LRT: 0, LRTdf: 0, LRTp: 1,
      RE_unsel: mUnsel.RE, tau2_unsel: mUnsel.tau2,
      ciLow_unsel: mUnsel.ciLow, ciHigh_unsel: mUnsel.ciHigh,
      converged: true, iters: 0,
      convergence: { converged: true, iters: 0, maxIters: 400, reason: null, source: 'bfgs_vh' },
      cuts, sides, k, K, nFree: 0,
      nPerInterval, freeIdx: [],
      fixed: false,
      referenceEmpty: true,
    };
  }

  // ---- Wrapper: reduced param vector → full selectionLogLik call ----
  // Reduced: [mu, rho, alpha[freeIdx[0]], alpha[freeIdx[1]], ...]
  // Fixed (empty-interval) alphas stay at 0.
  const f = x => {
    const fullAlpha = new Array(K).fill(0);
    for (let fi = 0; fi < nFree; fi++) fullAlpha[freeIdx[fi]] = x[fi + 2];
    return selectionLogLik([x[0], x[1], ...fullAlpha.slice(1)], yi, vi, cuts, sides);
  };

  // ---- Multi-start BFGS: try 3 alpha initializations, keep best fval ----
  // Multi-start only when the reference interval (j=0) has ≥1 study; when it is
  // empty the model is unidentifiable and extreme starting points produce
  // degenerate (spuriously high-likelihood) solutions.
  const mu0  = mUnsel.RE;
  const rho0 = Math.log(Math.max(mUnsel.tau2, 1e-9));
  const alphaInits = nPerInterval[0] > 0
    ? [
        new Array(nFree).fill(0),               // ω = 1
        new Array(nFree).fill(Math.log(0.5)),   // ω = 0.5
        new Array(nFree).fill(Math.log(0.1)),   // ω = 0.1
      ]
    : [ new Array(nFree).fill(0) ];             // single start: reference is empty
  let result = null;
  for (const aInit of alphaInits) {
    const r = bfgs(f, [mu0, rho0, ...aInit]);
    if (result === null || r.fval < result.fval) result = r;
  }
  const params = result.x;

  // ---- Reconstruct full-length alpha and omega arrays ----
  const mu   = params[0];
  const tau2 = Math.exp(params[1]);
  const alpha = new Array(K).fill(0);  // alpha[0]=0 (reference); empty intervals=0
  for (let fi = 0; fi < nFree; fi++) alpha[freeIdx[fi]] = params[fi + 2];
  const omega = alpha.map(a => Math.exp(a));

  const logLikSel = -result.fval;

  // ---- Standard errors via numerical observed Fisher information ----
  // Hessian is over the reduced param space (only free indices).  Empty
  // intervals contribute no information, so their SEs remain NaN.
  const { hess: hessMat, inv: hessInv } = invertHess(params, result.fval, f);

  const se_mu  = getSE(hessMat, hessInv, 0);
  const se_rho = getSE(hessMat, hessInv, 1);   // SE of log(τ²)

  const se_alpha = new Array(K).fill(NaN);     // NaN for reference and empty intervals
  for (let fi = 0; fi < nFree; fi++) se_alpha[freeIdx[fi]] = getSE(hessMat, hessInv, fi + 2);

  // Delta method: SE(τ²) = τ² · SE(log τ²); SE(ωⱼ) = ωⱼ · SE(αⱼ)
  const se_tau2  = isFinite(se_rho) ? tau2 * se_rho : NaN;
  const se_omega = omega.map((w, j) => j === 0 ? NaN : (isFinite(se_alpha[j]) ? w * se_alpha[j] : NaN));

  // ---- Inference on mu ----
  const zval_mu = mu / se_mu;
  const pval_mu = 2 * (1 - normalCDF(Math.abs(zval_mu)));
  const ci_mu   = [mu - Z_95 * se_mu, mu + Z_95 * se_mu];

  // ---- Likelihood ratio test: H₀: all ωⱼ = 1 ----
  // df = nFree (free alpha params only; empty intervals excluded from test)
  const lrt_stat = 2 * (logLikSel - logLikUnsel);
  const lrt_df   = nFree;
  const lrt_p    = lrt_df > 0 && lrt_stat > 0
    ? 1 - chiSquareCDF(lrt_stat, lrt_df)
    : (lrt_stat <= 0 ? 1 : NaN);

  const _log2pi_v = Math.log(2 * Math.PI);
  return {
    // Corrected pooled estimate
    mu, se_mu, zval_mu, pval_mu, ci_mu,

    // Between-study variance
    tau2, se_tau2,

    // Selection weights (natural scale and log scale)
    omega, se_omega,
    alpha, se_alpha,

    // Log-likelihoods (include −k/2·log(2π) to match R's logLik())
    logLikSel:   logLikSel   - k * 0.5 * _log2pi_v,
    logLikUnsel: logLikUnsel - k * 0.5 * _log2pi_v,

    // Likelihood ratio test
    LRT: lrt_stat, LRTdf: lrt_df, LRTp: lrt_p,

    // Unweighted ML model for side-by-side display
    RE_unsel:    mUnsel.RE,
    tau2_unsel:  mUnsel.tau2,
    ciLow_unsel: mUnsel.ciLow,
    ciHigh_unsel: mUnsel.ciHigh,

    // Optimiser diagnostics
    converged: result.converged,
    iters:     result.iters,
    convergence: { converged: result.converged, iters: result.iters, maxIters: 400,
                   reason: result.converged ? null : 'max_iters', source: 'bfgs_vh' },

    // Configuration and counts
    cuts, sides, k, K, nFree,
    nPerInterval, freeIdx,
    fixed: false,
  };
}
