// =============================================================================
// selection.js — Selection models and p-value-based publication-bias methods
// =============================================================================
// analysis.js re-exports everything via:
//   export * from "./selection.js";
//
// Exports
// -------
//   pCurve(studies)
//   pUniform(studies, alpha)
//   bfgs(f, x0, opts)
//   selIntervalProbs(mu, totalVar, se_i, zcuts, sides)
//   selIntervalIdx(yi, se_i, cuts, sides)
//   selectionLogLik(params, yi, vi, cuts, sides)
//   SEL_CUTS_ONE_SIDED
//   SEL_CUTS_TWO_SIDED
//   SELECTION_PRESETS
//   veveaHedges(studies, cuts, sides, fixedOmega, direction, ciAlpha)
//   halfNormalSelModel(studies, opts)
//   powerSelModel(studies, opts)
//   negexpSelModel(studies, opts)
//   betaSelModel(studies, opts)
//
// Dependencies
// ------------
//   analysis.js  meta(), logLik(), validStudies()
//   utils.js     normalCDF, normalQuantile, normalSF, normalMills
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
import { numericalHessian, preciseHessian, cholFactor, cholInverse } from "../core/linalg.js";
import { normalCDF, normalQuantile, normalSF, normalMills, chiSquareCDF, bisect, median, typicalVariance } from "../core/utils.js";
import { GL20_X, GL20_W } from "../core/quadrature.js";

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
// Verdict (the first rule is in the 2015 paper, the second only in p-curve app 4):
//   evidential     half p < .05, or half and full both p < .10       (right-skew tests)
//   no-evidential  full p < .05, or half and binomial both p < .10   (flatness tests)
//   With no true effect "evidential" comes up in about 6% of cases, not 5% (6.2% in the paper, note 11).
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
// pUniform(studies, alpha = 0.05)      alpha sets only the width of the intervals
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
//   CI            : Σq_i(δ) = the α/2 and 1 − α/2 points of that distribution (exact for k ≤ 100)
//   test of δ = 0 : Z = [Σq_i(0) − k/2] / √(k/12),     p = Φ(Z)
//   bias test     : same with the fixed-effect estimate of ALL studies in place of 0, p = 1 − Φ(Z)
//
// Returns
// -------
//   k, kOpposite     — significant studies used, and left out because of their direction
//   direction        — 1 or −1, the direction used
//   estimate, ciLow, ciHigh — on the scale and with the sign of yi (NaN if not solvable)
//   fe, feSE, feLow, feHigh — fixed-effect estimate of all studies, tested by the bias test
//   Z_sig, p_sig     — test of no effect
//   Z_bias, p_bias   — publication-bias test
//   significantEffect, biasDetected — p < .05 and k ≥ 3

const Z_CRIT = -normalQuantile(0.025);     // not the rounded 1.96: must match the p < .05 filter exactly

// q for one study: P(Z ≥ z − λ) / P(Z ≥ c − λ), with z ≥ c. Mills ratios avoid 0/0 far in the tail.
function conditionalP(z, c, lambda) {
  const a = z - lambda, b = c - lambda;
  return b <= 0 ? normalSF(a) / normalSF(b)
                : Math.exp(-(z - c) * (a + b) / 2) * normalMills(a) / normalMills(b);
}

// The point of the sum of k independent uniforms with probability p below it (p < .5). The recurrence
// F_n(x) = [x F_{n−1}(x) + (n − x) F_{n−1}(x − 1)] / n has only positive terms, so it is stable.
function uniformSumLower(k, p) {
  if (k > 100) return k / 2 + normalQuantile(p) * Math.sqrt(k / 12);
  const cdf = x => {
    const F = Array.from({ length: k + 1 }, (_, i) => x - i >= 0 ? 1 : 0);          // F_0(x − i)
    for (let n = 1; n <= k; n++)
      for (let i = 0; i <= k - n; i++) {
        const u = x - i;
        F[i] = u <= 0 ? 0 : u >= n ? 1 : (u * F[i] + (n - u) * F[i + 1]) / n;
      }
    return F[0];
  };
  return bisect(x => p - cdf(x), 0, k / 2);
}

export function pUniform(studies, alpha = 0.05) {
  const all = studies.filter(d => isFinite(d.yi) && isFinite(d.se) && d.se > 0);
  const W   = all.reduce((acc, d) => acc + 1 / d.se ** 2, 0);
  const fe  = all.reduce((acc, d) => acc + d.yi / d.se ** 2, 0) / W;                // NaN with no studies
  const direction = fe < 0 ? -1 : 1;

  const significant = all.filter(d => 2 * normalSF(Math.abs(d.yi / d.se)) < 0.05);
  const used = significant.filter(d => d.yi * direction > 0).map(d => ({ z: Math.abs(d.yi / d.se), se: d.se }));
  const k = used.length, kOpposite = significant.length - k;
  const feSE = Math.sqrt(1 / W), half = normalQuantile(1 - alpha / 2) * feSE;
  const result = {
    k, kOpposite, direction, fe, feSE, feLow: fe - half, feHigh: fe + half,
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
  const cv = uniformSumLower(k, alpha / 2);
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

  // Central-difference numerical gradient, if there is no opts.grad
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

  const grad = opts.grad ?? numGrad;
  let H    = eye();
  let x    = x0.slice();
  let fval = f(x);
  let g    = grad(x);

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
    const gnew = grad(xnew);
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
//
// Uses normalSF(), not normalCDF(): the latter is off by about 1e-7 and jumps at 0, which the
// second differences behind the standard errors magnify (SEs could be off by 1% or more).
// The area is taken from the nearer tail: 1 − 1 would lose small probabilities below the mean.
const tail = z => z === Infinity ? 0 : z === -Infinity ? 1 : normalSF(z);
const normalArea = (lo, hi) => Math.max(0, hi < 0 ? tail(-hi) - tail(-lo) : tail(lo) - tail(hi));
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
      p[j] = normalArea(loZ, hiZ);
    }
  } else {
    // Two-sided: p = 2·(1 − Φ(|y/se_i|)).
    // Interval j covers |y| ∈ [lo, hi):
    //   j=0:     |y| ∈ [se_i·z_0,    ∞)             — most significant
    //   j=1..K-2:|y| ∈ [se_i·z_j,    se_i·z_{j-1})
    //   j=K-1:   |y| ∈ [0,           se_i·z_{K-2})  — least significant
    // Its probability is the area of [lo, hi) plus that of (−hi, −lo].
    for (let j = 0; j < K; j++) {
      const lo = j === K - 1 ? 0       : se_i * zcuts[j];
      const hi = j === 0     ? Infinity : se_i * zcuts[j - 1];
      p[j] = normalArea((lo - mu) / sd, (hi - mu) / sd) + normalArea((lo + mu) / sd, (hi + mu) / sd);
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
    ? 2 * normalSF(Math.abs(yi / se_i))
    : normalSF(yi / se_i);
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
    if (!(probs[j_i] > 0)) return Infinity;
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
// SELECTION_PRESETS — fixed-weight functions for sensitivity analysis
// =============================================================================
// The four functions in Table 1 of Vevea & Woods (2005, p. 435). The authors call them "merely
// examples" that "should not be regarded as canonical". Only μ and τ² are estimated.
//
// The table gives all four on one-tailed p-values with 14 intervals. The two-tailed functions are
// symmetric around p = .5, so they are written here with two-sided p-values (cutpoints doubled, 7
// intervals), which is the same model. For one-sided functions the direction of selection is
// chosen separately, see selectionDirection().
//
// metafor's help page for selmodel() copies this table with an error: "moderate one-tailed" lacks
// the .90 for p = .05–.10, which moves the later weights up one row. The printed table is right:
// it reproduces the paper's Table 3 and the help page does not. See docs/benchmark-data.md.
const VW_CUTS_ONE = [0.005, 0.01, 0.05, 0.10, 0.25, 0.35, 0.50, 0.65, 0.75, 0.90, 0.95, 0.99, 0.995, 1.0];
const VW_CUTS_TWO = [0.01, 0.02, 0.10, 0.20, 0.50, 0.70, 1.0];
export const SELECTION_PRESETS = {
  moderate1: { label: "Moderate (one-sided)", sides: 1, cuts: VW_CUTS_ONE,
    omega: [1, 0.99, 0.95, 0.90, 0.80, 0.75, 0.65, 0.60, 0.55, 0.50, 0.50, 0.50, 0.50, 0.50] },
  severe1:   { label: "Severe (one-sided)",   sides: 1, cuts: VW_CUTS_ONE,
    omega: [1, 0.99, 0.90, 0.75, 0.60, 0.50, 0.40, 0.35, 0.30, 0.25, 0.10, 0.10, 0.10, 0.10] },
  moderate2: { label: "Moderate (two-sided)", sides: 2, cuts: VW_CUTS_TWO,
    omega: [1, 0.99, 0.95, 0.90, 0.80, 0.75, 0.60] },
  severe2:   { label: "Severe (two-sided)",   sides: 2, cuts: VW_CUTS_TWO,
    omega: [1, 0.99, 0.90, 0.75, 0.60, 0.50, 0.25] },
};

// =============================================================================
// Direction of one-sided selection
// =============================================================================
// One-sided p-values are small for effects in one direction only, so the models need to know which
// direction is favoured (metafor: alternative = "greater" or "less").
//
//   "positive" | "negative"  as given
//   "auto"                   the sign of the unadjusted ML estimate (positive if exactly 0)
//
// Returns 1 or −1.
function selectionDirection(studies, direction = "auto") {
  if (direction === "positive") return 1;
  if (direction === "negative") return -1;
  return meta(validStudies(studies), "ML").RE < 0 ? -1 : 1;
}

// Runs fit(studies), which assumes that positive effects are favoured. For the negative direction
// the effects are mirrored before the fit and the results mirrored back. Adds `direction` to the
// result: 1, −1, or null for two-sided p-values, where it has no meaning.
function fitInDirection(studies, sides, direction, fit) {
  const viTypical = typicalVariance(validStudies(studies).map(s => s.vi));     // for the display of τ², see fmtVar()
  if (sides === 2) return { ...fit(studies), direction: null, viTypical };
  const dir = selectionDirection(studies, direction);
  if (dir === 1) return { ...fit(studies), direction: 1, viTypical };
  const r = fit(studies.map(s => ({ ...s, yi: -s.yi })));
  if (r.error) return { ...r, direction: -1 };
  return {
    viTypical,
    ...r, direction: -1,
    mu: -r.mu, zval_mu: -r.zval_mu, ci_mu: [-r.ci_mu[1], -r.ci_mu[0]],
    RE_unsel: -r.RE_unsel, ciLow_unsel: -r.ciHigh_unsel, ciHigh_unsel: -r.ciLow_unsel,
  };
}

// =============================================================================
// CONTINUOUS SELECTION MODELS (half-normal, power, negative exponential, beta)
// =============================================================================
// Study i is observed with probability proportional to w(p_i):
//
//   halfnorm   w(p; δ) = exp(−δ·p²)                 δ ≥ 0
//   negexp     w(p; δ) = exp(−δ·p)                  δ ≥ 0
//   power      w(p; δ) = (1 − p)^δ                  δ ≥ 0
//   beta       w(p; a, b) = p^(a−1) · (1 − p)^(b−1)  a, b > 0
//
// Same functions, bounds and p-value limits as metafor selmodel(). Half-normal and negative
// exponential: Preston, Ashby & Smyth (2004); beta: Citkowicz & Vevea (2017); power: metafor.
// δ = 0, or a = b = 1, means no selection.
//
//   logW(shapes, q, j)  log weight at p-value j of q = { p, lp = log p, lq = log(1 − p) }
//   starts      starting values on the log scale
//   pMin        p-values are kept within [pMin, 1 − pMin], where the function can reach 0 or ∞

export const SEL_SHAPE_MAX = 100;
const DELTA_STARTS  = [0.1, 0.5, 1, 2, 5, 25].map(d => [Math.log(d)]);
const CONTINUOUS_MODELS = {
  halfnorm: { pMin: 0,    logW: ([d], q, j) => -d * q.p[j] ** 2, starts: DELTA_STARTS },
  negexp:   { pMin: 0,    logW: ([d], q, j) => -d * q.p[j],      starts: DELTA_STARTS },
  power:    { pMin: 1e-5, logW: ([d], q, j) => d * q.lq[j],      starts: DELTA_STARTS },
  beta:     { pMin: 1e-5, logW: ([a, b], q, j) => (a - 1) * q.lp[j] + (b - 1) * q.lq[j],
              starts: [0.05, 0.4, 1, 2, 6].flatMap(a => [0.05, 0.4, 1, 2, 6].map(b => [a, b])).map(s => s.map(Math.log)) },
};

// p, log p and log(1 − p) for each z = y/se
function pValuesAt(z, sides, pMin) {
  const clamp = x => Math.min(Math.max(x, pMin), 1 - pMin);
  const p = [], lp = [], lq = [];
  for (const zi of z) {
    const upper = sides === 2 ? 2 * normalSF(Math.abs(zi)) : normalSF(zi);
    const lower = sides === 2 ? 1 - upper : normalSF(-zi);      // 1 − p without rounding error
    p.push(clamp(upper));
    lp.push(Math.log(clamp(upper)));
    lq.push(Math.log(clamp(lower)));
  }
  return { p, lp, lq };
}

// Gauss-Legendre nodes for E[w(p(Z))], Z = Y/se ~ N(μ/se, 1 + τ²/v).
// w depends on z only, so one set of nodes serves all studies. It covers lo ≤ |z| ≤ hi; w is
// constant below lo (two-sided only) and above hi, where the normal tail areas are used instead.
// Panels are 2 wide. Near z = 0 the two-sided beta function behaves as |z|^(b−1), so there each
// panel ends at 4 times its start.
function selectionNodes(sides, pMin) {
  const hi = pMin > 0 ? -normalQuantile(pMin / sides) : 8.3;       // p < 1e-16 beyond 8.3
  const lo = sides === 2 && pMin > 0 ? normalQuantile(0.5 + pMin / 2) : 0;
  const edges = [sides === 2 ? lo : -hi];
  while (edges.at(-1) < hi) {
    const last = edges.at(-1);
    edges.push(Math.min(hi, lo > 0 && last < 2 / 3 ? 4 * last : last + 2));
  }
  const z = [], wt = [];
  for (let e = 1; e < edges.length; e++) {
    const mid = (edges[e] + edges[e - 1]) / 2, half = (edges[e] - edges[e - 1]) / 2;
    GL20_X.forEach((x, j) => { z.push(mid + half * x); wt.push(half * GL20_W[j] / Math.sqrt(2 * Math.PI)); });
  }
  return { z, wt, lo, hi, q: pValuesAt([...z, hi, sides === 2 ? 0 : -hi], sides, pMin) };
}

// Returns shapes → { logMax, mean(μ/se, sd) }: E[w] = exp(logMax) · mean. Scaling by the largest
// weight prevents overflow.
function selectionMean(model, sides) {
  const { z, wt, lo, hi, q } = selectionNodes(sides, model.pMin);
  const n = z.length;
  return shapes => {
    const logW = q.p.map((_, j) => model.logW(shapes, q, j));
    const logMax = Math.max(...logW);
    const w = logW.map((l, j) => Math.exp(l - logMax) * (j < n ? wt[j] : 1));
    const mean = (ratio, sd) => {
      // Two-sided p-values: the same for −m. With m ≥ 0 the tail areas below are small, so that their difference is not lost in rounding
      const m = sides === 2 ? Math.abs(ratio) : ratio;
      let sum = 0;
      for (let j = 0; j < n; j++) {
        const u = (z[j] - m) / sd;
        sum += w[j] * Math.exp(-u * u / 2);
        if (sides === 2) { const v = (z[j] + m) / sd; sum += w[j] * Math.exp(-v * v / 2); }
      }
      const above = normalSF((hi - m) / sd), below = normalSF((hi + m) / sd);
      return sum / sd + (sides === 2
        ? w[n] * (above + below) + (lo > 0 ? w[n + 1] * (normalSF((m - lo) / sd) - normalSF((m + lo) / sd)) : 0)
        : w[n] * above + w[n + 1] * below);
    };
    return { logMax, mean };
  };
}

// Negative log-likelihood without the constant k/2·log(2π), as a function of μ, τ² and the
// shape parameters on their natural scale.
export function continuousNLL(yi, vi, sides, weightFn) {
  const model = CONTINUOUS_MODELS[weightFn];
  const se    = vi.map(Math.sqrt);
  const obs   = pValuesAt(yi.map((y, i) => y / se[i]), sides, model.pMin);
  const expectedWeight = selectionMean(model, sides);
  return (mu, tau2, shapes) => {
    const { logMax, mean } = expectedWeight(shapes);
    let nll = 0;
    for (let i = 0; i < yi.length; i++) {
      const total = vi[i] + tau2;
      nll += 0.5 * (Math.log(total) + (yi[i] - mu) ** 2 / total)
           - (model.logW(shapes, obs, i) - logMax) + Math.log(mean(mu / se[i], Math.sqrt(total / vi[i])));
    }
    return Number.isFinite(nll) ? nll : Infinity;      // −∞ or NaN: the integral underflowed far from the data
  };
}

const waldCI = (est, se, alpha) => {
  const half = normalQuantile(1 - alpha / 2) * se;
  return [est - half, est + half];
};

function continuousSelModel(studies, weightFn, { sides = 1, direction = "positive", alpha = 0.05 } = {}) {
  return fitInDirection(studies, sides, direction, d => fitContinuousPositive(d, sides, weightFn, alpha));
}

function fitContinuousPositive(studies, sides, weightFn, alpha) {
  const valid = validStudies(studies);
  const k     = valid.length;
  if (k < 4) return { error: "insufficient_k", k, minK: 4, weightFn };

  const yi = valid.map(s => s.yi), vi = valid.map(s => s.vi);
  const mUnsel      = meta(valid, "ML", "normal", alpha);
  const logLikUnsel = logLik(valid, mUnsel.RE, mUnsel.tau2);
  const nll    = continuousNLL(yi, vi, sides, weightFn);
  const model  = CONTINUOUS_MODELS[weightFn];
  const isBeta = weightFn === "beta";

  // Optimise [(μ − μ₀)/se₀, log τ², log shapes]. τ² must not start at 0, where log τ² has no slope.
  const mu0 = mUnsel.RE, se0 = mUnsel.seRE;
  const minV = Math.min(...vi);
  const shapesAt = logs => logs.map(l => Math.min(SEL_SHAPE_MAX, Math.max(isBeta ? 1e-5 : 0, Math.exp(l))));
  const objective = x => nll(mu0 + se0 * x[0], Math.exp(x[1]), shapesAt(x.slice(2)));
  // The likelihood can have several maxima, some far from μ₀. So evaluate it on a coarse grid of μ and τ²
  // for each starting shape, and start the optimiser from the best grid points.
  const meanV = vi.reduce((a, v) => a + v, 0) / k;
  const unit  = Math.sqrt(mUnsel.tau2 + meanV) / se0;
  const best  = model.starts.map(shape => {
    let top = { fval: Infinity, x: [0, Math.log(mUnsel.tau2 + minV / 10), ...shape] };
    for (const extra of [minV / 10, meanV, 5 * meanV])
      for (const m of [-6, -4, -2, -1, 0, 1, 2, 4, 6]) {
        const x = [m * unit, Math.log(mUnsel.tau2 + extra), ...shape], fval = objective(x);
        if (fval < top.fval) top = { fval, x };
      }
    return top;
  }).sort((a, b) => a.fval - b.fval).slice(0, 6)
    .map(start => bfgs(objective, start.x))
    .reduce((a, b) => b.fval < a.fval ? b : a);
  let mu = mu0 + se0 * best.x[0], tau2 = Math.exp(best.x[1]), shapes = shapesAt(best.x.slice(2));
  let logLikSel = -best.fval, converged = best.converged;

  // The optimiser only approaches δ = 0. And δ cannot be estimated if, say, every p is tiny. So take the
  // model without selection if it fits as well.
  let undetermined = false;                      // δ = 1 fits as well as δ = 0
  if (!isBeta && logLikSel <= logLikUnsel + 1e-4) {
    undetermined = -nll(mu0, mUnsel.tau2, [1]) > logLikUnsel - 1e-4;
    mu = mu0; tau2 = mUnsel.tau2; shapes = [0]; logLikSel = logLikUnsel; converged = true;
  }

  // Standard errors: Hessian in μ, log τ² and the shapes on their natural scale (weights are defined
  // for δ < 0 too, so δ = 0 is no obstacle). As in metafor, a τ² of practically 0 is treated as known.
  // If that has no inverse, parameters on a bound are treated as known too.
  // The step for μ follows `scale`, the SE of μ without selection for this τ². It is never above √(vᵢ + τ²) of any study, over which the likelihood changes.
  // se0, with the τ² of the model without selection, can be 1,000 times too small for that, or 40 times too large, if one study is very precise and the two models differ in τ²
  // (docs/benchmark-data.md, F-33). Without a value at some point, the differences used before: then the search ended where the likelihood underflows.
  const tau2Zero = tau2 < Math.max(Math.min(minV / 10, 1e-4), minV / 1000);
  const onBound  = shapes.map(s => s >= SEL_SHAPE_MAX || s <= (isBeta ? 1e-5 : 0));
  const point = [mu, tau2Zero ? tau2 : Math.log(tau2), ...shapes];
  const scale = 1 / Math.sqrt(vi.reduce((sum, v) => sum + 1 / (v + tau2), 0));
  const steps = [7e-3 * scale, 1e-3, ...shapes.map(s => 1e-3 * Math.max(s, 0.1))], before = [1e-3 * se0, ...steps.slice(1)];
  function standardErrors(known) {
    const free = point.map((_, j) => j).filter(j => !known[j]);
    const f = y => {
      const x = point.slice();
      free.forEach((j, i) => { x[j] = y[i]; });
      return nll(x[0], tau2Zero ? tau2 : Math.exp(x[1]), x.slice(2));
    };
    const of = values => free.map(j => values[j]);
    const L = cholFactor(preciseHessian(f, of(point), of(steps)) ?? numericalHessian(f, of(point), undefined, of(before)));
    if (!L) return null;
    const inv = cholInverse(L), se = point.map(() => NaN);
    free.forEach((j, i) => { se[j] = Math.sqrt(inv[i][i]); });
    return se;
  }
  const se = standardErrors([false, tau2Zero, ...shapes.map(() => false)])
          ?? standardErrors([false, tau2Zero, ...onBound])
          ?? point.map(() => NaN);

  const se_mu = se[0], zval_mu = mu / se_mu;
  const LRT   = Math.max(0, 2 * (logLikSel - logLikUnsel));
  const LRTdf = shapes.length;
  const constant = k * 0.5 * Math.log(2 * Math.PI);
  return {
    mu, se_mu, zval_mu,
    pval_mu: 2 * normalSF(Math.abs(zval_mu)),
    ci_mu: waldCI(mu, se_mu, alpha),
    tau2, se_tau2: tau2 * se[1],
    ...(isBeta ? { a: shapes[0], se_a: se[2], b: shapes[1], se_b: se[3] } : { delta: shapes[0], se_delta: se[2], undetermined }),
    logLikSel:   logLikSel   - constant,
    logLikUnsel: logLikUnsel - constant,
    LRT, LRTdf, LRTp: LRT > 0 ? 1 - chiSquareCDF(LRT, LRTdf) : 1,
    RE_unsel:     mUnsel.RE,
    tau2_unsel:   mUnsel.tau2,
    ciLow_unsel:  mUnsel.ciLow,
    ciHigh_unsel: mUnsel.ciHigh,
    converged,
    iters:       best.iters,
    convergence: { converged, iters: best.iters, maxIters: 400,
                   reason: converged ? null : 'max_iters', source: 'bfgs_' + weightFn },
    k, sides, weightFn,
  };
}

// opts: { sides: 1 (default) | 2, direction: "positive" (default) | "negative" | "auto",
//         alpha: 0.05 (default), sets only the width of the intervals }
//
// Each returns mu, se_mu, zval_mu, pval_mu, ci_mu; tau2, se_tau2; delta, se_delta (beta: a, se_a,
// b, se_b); logLikSel, logLikUnsel, LRT, LRTdf, LRTp; RE_unsel, tau2_unsel, ciLow_unsel,
// ciHigh_unsel; converged, iters, k, sides, direction, weightFn. With k < 4: error "insufficient_k".
// undetermined (not beta): the data say nothing about δ, because every p-value is almost 0.
// A shape at a limit has no SE. Limits: δ 0 and SEL_SHAPE_MAX, a and b 1e-5 and SEL_SHAPE_MAX.
export const halfNormalSelModel = (studies, opts) => continuousSelModel(studies, "halfnorm", opts);
export const negexpSelModel     = (studies, opts) => continuousSelModel(studies, "negexp",   opts);
export const powerSelModel      = (studies, opts) => continuousSelModel(studies, "power",    opts);
export const betaSelModel       = (studies, opts) => continuousSelModel(studies, "beta",     opts);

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
//     Between-study variance (τ²) and its SE (delta method on log scale; NaN if τ² is 0).
//   omega[K], se_omega[K]
//     Selection weights on natural scale (ω₀ = 1 fixed; se_omega[0] = NaN).
//   alpha[K], se_alpha[K]
//     Log selection weights (α₀ = 0 fixed; se_alpha[0] = NaN).
//   logLikSel    — log-likelihood of the selection model at MLE
//   logLikUnsel  — log-likelihood of the unweighted ML model (for LRT comparison)
//   LRT, LRTdf, LRTp
//     Likelihood ratio test: H₀: all ωⱼ = 1 (no selection); χ²(K−1).
//   RE_unsel, tau2_unsel, ciLow_unsel, ciHigh_unsel
//     Unweighted RE estimate and its CI (for display alongside corrected estimate).
//   converged, iters    — BFGS convergence status
//   cuts, sides, k, K   — configuration and study count
//   nPerInterval[K]     — observed study count per selection interval
// =============================================================================
// veveaHedges(studies, cuts, sides, fixedOmega, direction)
//
// fixedOmega — optional K-element array of fixed selection weights for
//   sensitivity analysis (Vevea & Woods 2005).  When provided, only μ and τ²
//   are estimated; the selection weights are held at the specified values and
//   no LRT is computed.  When null (default), all parameters are estimated
//   by MLE (full Vevea-Hedges model).  One positive weight per interval, the first 1.
//   The SE and CI assume that the weights are correct; Vevea & Woods advise against using them.
//
// direction — for sides = 1: which effects are favoured, "positive" (default), "negative" or
//   "auto"; see selectionDirection().  The result has direction 1, −1, or null for sides = 2.
//
// ciAlpha — sets only the width of the intervals (0.05: 95%). Not to be confused with the log weights α.
export function veveaHedges(studies, cuts = SEL_CUTS_ONE_SIDED, sides = 1, fixedOmega = null, direction = "positive", ciAlpha = 0.05) {
  const message = selectionInputError(cuts, fixedOmega);
  if (message) {
    const K = cuts.length, nan = () => new Array(K).fill(NaN);
    return { error: "invalid_input", message, K, mu: NaN, tau2: NaN, omega: nan(), se_omega: nan(),
             LRT: NaN, LRTdf: NaN, LRTp: NaN, converged: false };
  }
  return fitInDirection(studies, sides, direction, d => _veveaHedgesScaled(d, cuts, sides, fixedOmega, ciAlpha));
}

// The search and the numerical SEs assume effects of ordinary size. So fit in units of a typical
// SE and convert back; p-values, and with them the weights, do not depend on the units.
function _veveaHedgesScaled(studies, cuts, sides, fixedOmega, ciAlpha) {
  const valid = validStudies(studies);
  const u = Math.sqrt(median(valid.map(s => s.vi)));
  if (!(u > 0)) return _veveaHedgesPositive(valid, cuts, sides, fixedOmega, ciAlpha);
  const r = _veveaHedgesPositive(valid.map(s => ({ yi: s.yi / u, vi: s.vi / (u * u), se: Math.sqrt(s.vi) / u, w: u * u / s.vi })),
                                 cuts, sides, fixedOmega, ciAlpha);
  for (const key of ["mu", "se_mu", "RE_unsel", "ciLow_unsel", "ciHigh_unsel"]) if (key in r) r[key] *= u;
  for (const key of ["tau2", "se_tau2", "tau2_unsel"]) if (key in r) r[key] *= u * u;
  for (const key of ["logLikSel", "logLikUnsel"]) if (key in r) r[key] -= valid.length * Math.log(u);
  if (r.ci_mu) r.ci_mu = r.ci_mu.map(x => x * u);
  return r;
}

// Why veveaHedges() cannot use these cutpoints and weights; null if it can. omega: null if the weights are estimated
export function selectionInputError(cuts, omega) {
  if (cuts.length < 2 || cuts[cuts.length - 1] !== 1 || !cuts.every((c, j) => c > (j ? cuts[j - 1] : 0)))
    return "Cutpoints must be increasing numbers between 0 and 1, ending with 1.";
  if (omega === null) return null;
  if (omega.length !== cuts.length)
    return `Enter one weight per p-value interval: ${cuts.length} cutpoints need ${cuts.length} weights, but there ${omega.length === 1 ? "is" : "are"} ${omega.length}.`;
  if (omega[0] !== 1) return "The first weight must be 1. The others are relative to it.";
  if (!omega.every(w => w > 0 && isFinite(w))) return "Weights must be numbers greater than 0.";
  return null;
}

function _veveaHedgesPositive(studies, cuts, sides, fixedOmega, ciAlpha) {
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
  const mUnsel      = meta(valid, "ML", "normal", ciAlpha);
  const logLikUnsel = logLik(valid, mUnsel.RE, mUnsel.tau2);

  // ---- Standard errors ----
  // From the Hessian for x = [μ, log τ², free α…]. As in metafor and in the continuous models
  // above, a τ² of practically 0 is treated as known: the likelihood is flat in log τ² there.
  function standardErrors(x, nll) {
    const minV = Math.min(...vi), tau2 = Math.exp(x[1]);
    const free = x.map((_, j) => j).filter(j => j !== 1 || tau2 >= Math.max(Math.min(minV / 10, 1e-4), minV / 1000));
    const at   = y => { const z = x.slice(); free.forEach((j, i) => { z[j] = y[i]; }); return nll(z); };
    const L    = cholFactor(numericalHessian(at, free.map(j => x[j]), undefined, 1e-3));
    const se   = x.map(() => NaN);
    if (L) cholInverse(L).forEach((row, i) => { se[free[i]] = Math.sqrt(row[i]); });
    return se;
  }

  // Starting values for τ². Not 0: there log τ² has no slope, so the optimiser would stay.
  const tau2Starts = [Math.min(...vi) / 10, vi.reduce((a, v) => a + v, 0) / k].map(extra => mUnsel.tau2 + extra);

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

    const result = tau2Starts.map(t => bfgs(f2, [mUnsel.RE, Math.log(t)])).reduce((a, b) => b.fval < a.fval ? b : a);
    const [mu_fit, rho_fit] = result.x;
    const mu    = mu_fit;
    const tau2  = Math.exp(rho_fit);
    const alpha = fixedAlpha;
    const omega = fixedOmega.slice();
    const logLikSel = -result.fval;

    const [se_mu, se_rho] = standardErrors(result.x, f2);
    const se_tau2 = tau2 * se_rho;
    // Weights are fixed — no SEs
    const se_omega = new Array(K).fill(NaN);
    const se_alpha = new Array(K).fill(NaN);

    const zval_mu = mu / se_mu;
    const pval_mu = 2 * (1 - normalCDF(Math.abs(zval_mu)));
    const ci_mu   = waldCI(mu, se_mu, ciAlpha);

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

  const alphaInits = nPerInterval[0] > 0
    ? [
        new Array(nFree).fill(0),               // ω = 1
        new Array(nFree).fill(Math.log(0.5)),   // ω = 0.5
        new Array(nFree).fill(Math.log(0.1)),   // ω = 0.1
      ]
    : [ new Array(nFree).fill(0) ];             // single start: reference is empty
  let result = null;
  for (const aInit of alphaInits) for (const t of tau2Starts) {
    const r = bfgs(f, [mu0, Math.log(t), ...aInit]);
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

  // ---- Standard errors ----
  // Empty intervals contribute no information, so their SEs remain NaN.
  const [se_mu, se_rho, ...seFree] = standardErrors(params, f);
  const se_alpha = new Array(K).fill(NaN);     // NaN for reference and empty intervals
  for (let fi = 0; fi < nFree; fi++) se_alpha[freeIdx[fi]] = seFree[fi];

  // Delta method: SE(τ²) = τ² · SE(log τ²); SE(ωⱼ) = ωⱼ · SE(αⱼ)
  const se_tau2  = tau2 * se_rho;
  const se_omega = omega.map((w, j) => j === 0 ? NaN : (isFinite(se_alpha[j]) ? w * se_alpha[j] : NaN));

  // ---- Inference on mu ----
  const zval_mu = mu / se_mu;
  const pval_mu = 2 * (1 - normalCDF(Math.abs(zval_mu)));
  const ci_mu   = waldCI(mu, se_mu, ciAlpha);

  // ---- Likelihood ratio test: H₀: all ωⱼ = 1 ----
  // df = nFree (free alpha params only; empty intervals excluded from test)
  const lrt_stat = 2 * (logLikSel - logLikUnsel);
  const lrt_df   = nFree;
  // Without free weights (all studies in the first interval) both models are the same, and the LRT is 0 or a rounding error
  const lrt_p    = isNaN(lrt_stat) ? NaN : lrt_df > 0 && lrt_stat > 0 ? 1 - chiSquareCDF(lrt_stat, lrt_df) : 1;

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
