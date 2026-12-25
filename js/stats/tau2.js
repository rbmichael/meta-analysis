// =============================================================================
// tau2.js — τ² estimators, log-likelihood, RE_mean, FE_mean, I2
//
// Standalone module: no imports from analysis.js.
// =============================================================================

import { chiSquareQuantile, clamp01 } from "../core/utils.js";
import { REML_TOL } from "../core/constants.js";
import { logDet, separateHeavy } from "../core/linalg.js";

// ================= STOPPING STEP =================
// The iterations for τ² stop at a step below 1e-10 × max(1, typical sampling variance). τ² has rounding errors in proportion to the variances: if effects have
// an SE of 1,000 or more (costs, for example), a step of 1e-10 is below them, and the iterations would never stop.
// The typical variance is the median, which one very imprecise or very precise study does not change. With an even number of studies it is the lower of the two
// in the middle: with two studies their mean would depend on the largest. perm.worker.js has a copy.
export function tau2Step(vi) {
  return REML_TOL * Math.max(1, Float64Array.from(vi).sort()[(vi.length - 1) >> 1]);
}
const stepFor = studies => tau2Step(studies.map(d => d.vi));
// One very precise study makes the steps of the iterations below about as small as min(vᵢ) + τ², however far away the solution is. So a small step only counts
// if it is also small compared with that: every weight 1/(vᵢ + τ²) then stays the same to 1e-6. A step of 1e-12·τ² is always small enough:
// if τ² is far larger than the typical variance, its rounding errors can be more than tol. perm.worker.js has a copy.
export const tau2Settled = (step, tau2, tol, least) => Math.abs(step) <= Math.max(tol, 1e-12 * tau2) && Math.abs(step) <= 1e-6 * (tau2 + least);

// ================= DERSIMONIAN-LAIRD (DL) TAU² =================
// Classic method-of-moments estimator (DerSimonian & Laird 1986, Controlled
// Clinical Trials 7:177–188).  τ² = max(0, (Q − (k−1)) / C) where
//   Q = Σwᵢ(yᵢ − ȳ_FE)²  (Cochran's Q, using FE weights wᵢ = 1/vᵢ)
//   C = W − Σwᵢ²/W        (bias-corrected denominator)
export function tau2_DL(studies) {
  const k = studies.length;
  if (k <= 1) return 0;
  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  let W = 0, Wmu = 0;
  for (let i = 0; i < k; i++) { const wi = 1/vi[i]; W += wi; Wmu += wi * yi[i]; }
  const mu = Wmu / W;
  return tau2Core_DL(vi, () => ({ e: yi.map(y => y - mu), free: freeMean(vi.map(v => 1 / v), W), W }), k - 1);
}

// ================= HUNTER-SCHMIDT TAU² =================
// τ² = max(0, (Q − k) / Σwᵢ), wᵢ = 1/vᵢ. Same as metafor method="HS".
// The observed variance of the effects (Q/Σwᵢ) minus the mean sampling
// variance (k/Σwᵢ). Biased downward in small samples; see HSk.
export function tau2_HS(studies) {
  return hsCore(studies, false);
}

// ================= HUNTER-SCHMIDT (small-sample corrected) TAU² =================
// τ² = max(0, (Q·k/(k−1) − k) / Σwᵢ). Same as metafor method="HSk"
// (Brannick et al. 2019).
export function tau2_HSk(studies) {
  return hsCore(studies, true);
}

function hsCore(studies, corrected) {
  const k = studies.length;
  if (k <= 1) return 0;
  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  let W = 0, Wmu = 0;
  for (let i = 0; i < k; i++) { const wi = 1/vi[i]; W += wi; Wmu += wi * yi[i]; }
  const mu = Wmu / W;
  return tau2Core_HS(vi, () => ({ e: yi.map(y => y - mu), W }), k - 1, corrected);
}

// ================= DL WITH ITERATION (DLIT) TAU² =================
// Re-applies the generalised DL moment formula with weights wᵢ = 1/(vᵢ + τ²):
//   τ²_new = max(0, (Q(τ²) − tr(PV)) / tr(P))
// Since tr(PV) + τ²·tr(P) = k − 1, the fixed point is Q(τ²) = k − 1, which is the
// Paule-Mandel equation. DLIT therefore equals PM, and PM's solver is used.
export function tau2_DLIT(studies, tol = stepFor(studies), maxIter = 200, tau2Init = null) {
  return tau2_PM(studies, tol, maxIter, tau2Init);
}

// ================= HEDGES TAU² =================
// Unweighted method-of-moments (Hedges & Olkin 1985).
// τ²_HE = max(0, SSuw/(k−1) − mean(vᵢ))
// where SSuw = Σ(yᵢ − ȳ_uw)² is the unweighted sum of squared deviations.
// Does not depend on within-study variances for the residual term — useful
// when vᵢ are suspected to be unreliable.
export function tau2_HE(studies) {
  const k = studies.length;
  if (k <= 1) return 0;
  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  const mu = yi.reduce((s, y) => s + y, 0) / k;
  return tau2Core_HE(vi, () => ({ e: yi.map(y => y - mu), h: vi.map(() => 1 / k) }), k - 1);
}

// ================= SIDIK-JONKMAN TAU² =================
// Two-step estimator (Sidik & Jonkman 2005), same as metafor method="SJ":
//   τ²₀ = Σ(yᵢ − ȳ)² / k
//   τ²  = τ²₀ · Σ wᵢ(yᵢ − μ̂)² / (k − 1),  wᵢ = 1/(vᵢ + τ²₀)
// Always positive unless all yᵢ are identical.
export function tau2_SJ(studies) {
  const k = studies.length;
  if (k <= 1) return { tau2: 0, converged: true, iters: 0, maxIters: 0, tau2Boundary: false };
  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  return tau2Core_SJ(vi, yi, tau2 => {
    let W = 0, Wmu = 0;
    for (let i = 0; i < k; i++) { const wi = 1 / (vi[i] + tau2); W += wi; Wmu += wi * yi[i]; }
    const mu = Wmu / W;
    return { e: yi.map(y => y - mu) };
  }, k - 1);
}

// 1 − hᵢ, hᵢ = wᵢ/W: the leverages of a mean. For a study with nearly all the weight, 1 − wᵢ/W would lose its digits, so the weights of the others are added up
function freeMean(w, W) {
  return w.map((wi, i) => 2 * wi > W ? w.reduce((s, x, j) => j === i ? s : s + x, 0) / W : 1 - wi / W);
}

// ================= FISHER SCORING CORE =================
// The τ² ≥ 0 with the highest (restricted) likelihood. at(τ²) → [its derivative, the information] (both times 2), or null; logL(τ²) → the log-likelihood.
// perm.worker.js has a copy.
//
// climb(): Fisher scoring to the nearest maximum. With unequal variances its steps can be far too long, and jump to and fro without getting smaller, or far too
// short. If the last two show this, the step is corrected (secant method). [lo, hi] keeps the nearest points on both sides of the maximum: a step that leaves
// them, or that goes back and is not below half of the last one, goes to the middle instead.
//
// There can be more than one maximum if the variances are very unequal, also one at 0. The derivative is A(τ²) − B(τ²), with A = Σ cⱼ/(aⱼ + τ²)² and B = Σ 1/(aⱼ + τ²),
// for ML B = Σ 1/(vᵢ + τ²): cⱼ ≥ 0, and all aⱼ are between the smallest and the largest vᵢ (see tau2Core_PM). It follows that once it is negative at some
// τ² ≥ max(vᵢ) − 2·min(vᵢ), it stays negative. Up to there, its sign is looked at in steps of a factor 2 in min(vᵢ) + τ², and where it changes from + to − away from the
// maximum that was found, there is another one. The highest one counts.
export function highestTau2(vi, at, logL, seed, tol, maxIter) {
  const least = Math.min(...vi), most = Math.max(...vi);
  const climb = (tau2, lo, hi) => {
    let last = 0, was = 0, iters = 0;
    for (; iters < maxIter; iters++) {
      const now = at(tau2);
      if (now === null || !(now[1] > 0)) break;
      if (now[0] > 0) lo = tau2; else hi = tau2;
      let step = now[0] / now[1];
      const rate = last ? (was - step) / last : 1;                   // 1: this step goes straight to the maximum
      was = step;
      if (Math.abs(rate - 1) > 0.5) step /= Math.max(rate, 0.001);
      let next = tau2 + step;
      if (next <= 0 && tau2 > 0 && lo < 0) {                         // past 0: is there a maximum?
        const end = at(0);
        if (end !== null && end[0] <= 0) return { tau2: 0, converged: true, iters: iters + 1 };
        lo = 0;
      }
      if (lo >= 0 && hi < Infinity && (next <= lo || next >= hi || (next - tau2) * last < 0 && Math.abs(next - tau2) > Math.abs(last) / 2)) next = (lo + hi) / 2;
      next = Math.max(0, next);
      last = next - tau2; tau2 = next;
      if (tau2Settled(last, tau2, tol, least)) return { tau2, converged: true, iters: iters + 1 };
    }
    return { tau2, converged: false, iters };
  };
  const first = climb(seed, -1, Infinity);
  if (!(least > 0 && most > 2 * least && Number.isFinite(first.tau2))) return first;     // the last: data that cannot be used

  const found = [first];
  let before = 0, rising = false;
  for (let v = least; v < Infinity; v *= 2) {
    const tau2 = v - least, now = at(tau2);
    if (now === null) break;
    const up = now[0] > 0;
    if (!up && (rising || tau2 === 0) && !(first.tau2 >= before && first.tau2 <= tau2)) found.push(tau2 === 0 ? { tau2, converged: true, iters: first.iters } : climb((before + tau2) / 2, before, tau2));
    if (!up && tau2 >= first.tau2 && tau2 >= most - 2 * least) break;
    before = tau2; rising = up;
  }
  if (found.length === 1) return first;
  let best = first, top = logL(first.tau2);
  for (const other of found.slice(1)) { const ll = logL(other.tau2); if (ll > top + 1e-10) { best = other; top = ll; } }
  return best;
}

// ================= ML TAU² =================
// Maximum Likelihood estimator via Fisher scoring. Same algorithm as REML
// but without the leverage correction in the score/information terms:
//   score = Σ [(yᵢ−μ)²/(vᵢ+τ²)² − 1/(vᵢ+τ²)]
//   info  = Σ [1/(vᵢ+τ²)²]
// ML is asymptotically unbiased but has greater downward bias than REML
// in small samples. Useful when comparing nested models via LRT.
export function tau2_ML(studies, tol = stepFor(studies), maxIter = 100, tau2Init = null) {
  const k = studies.length;
  if (k <= 1) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter };
  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  const seed = tau2Init !== null ? Math.max(0, tau2Init) : tau2_DL(studies);
  const reFitFn = tau2 => {
    let W = 0, Wmu = 0;
    for (let i = 0; i < k; i++) { const wi = 1/(vi[i]+tau2); W += wi; Wmu += wi * yi[i]; }
    const mu = Wmu / W;
    return { e: yi.map(y => y - mu), W };
  };
  return tau2Core_ML(vi, reFitFn, seed, tol, maxIter);
}

// ================= LOG-LIKELIHOOD =================
// Full normal log-likelihood for the random-effects model:
//   L(μ, τ²) = −½ Σ [log(vᵢ + τ²) + (yᵢ − μ)² / (vᵢ + τ²)]
export function logLik(studies, mu, tau2) {
  let ll = 0;
  for (const d of studies) {
    const v = d.vi + tau2;
    ll -= 0.5 * (Math.log(v) + (d.yi - mu) ** 2 / v);
  }
  return ll;
}


// ================= REML TAU² =================
// General-purpose REML estimator. Works for any effect type — studies must
// already have yi and vi set (as produced by compute()). Uses the DL
// estimator as the starting value and refines via Fisher scoring.
export function tau2_REML(studies, tol = stepFor(studies), maxIter = 100, tau2Init = null) {
  const k = studies.length;
  if (k <= 1) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter };
  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  const seed = tau2Init !== null ? Math.max(0, tau2Init) : tau2_DL(studies);
  const reFitFn = tau2 => {
    let W = 0, Wmu = 0;
    for (let i = 0; i < k; i++) { const wi = 1/(vi[i]+tau2); W += wi; Wmu += wi * yi[i]; }
    const mu = Wmu / W;
    return { e: yi.map(y => y - mu), free: freeMean(vi.map(v => 1 / (v + tau2)), W), W };
  };
  return tau2Core_REML(vi, reFitFn, seed, tol, maxIter);
}

// ================= TAU² PAULE-MANDEL =================
// τ² with Q(τ²) = Σ (yᵢ − ȳ)²/(vᵢ + τ²) = target; see tau2Core_PM().
function solvePM(studies, target, tol, maxIter, tau2Init) {
  const vi = studies.map(d => d.vi);
  const fit = tau2 => {
    let W = 0, Wmu = 0;
    for (const d of studies) { const wi = 1 / (d.vi + tau2); W += wi; Wmu += wi * d.yi; }
    const mu = Wmu / W;
    return { e: studies.map(d => d.yi - mu) };
  };
  const r = tau2Core_PM(vi, fit, target, tau2Init !== null ? Math.max(0, tau2Init) : 0, tol, maxIter);
  return { ...r, tau2Boundary: r.converged && r.tau2 === 0 };
}

export function tau2_PM(studies, tol = stepFor(studies), maxIter = 100, tau2Init = null) {
  const k = studies.length;
  return k <= 1 ? 0 : solvePM(studies, k - 1, tol, maxIter, tau2Init);
}

// ================= EB (EMPIRICAL BAYES) TAU² =================
// Empirical Bayes estimator (Morris 1983). Its own steps are
//   τ² ← max(0, τ² + (Q(τ²)·k/(k−1) − k)/W),
// which end where Q(τ²) = k − 1: the Paule-Mandel estimate. They can need more than 200 steps
// when the variances are very unequal, so the solver of PM is used.
export function tau2_EB(studies, tol = stepFor(studies), maxIter = 200, tau2Init = null) {
  return tau2_PM(studies, tol, maxIter, tau2Init);
}

// ================= PMM (PAULE-MANDEL MEDIAN) TAU² =================
// Median-unbiased variant of the PM estimator: the target is the median of χ²(k−1) rather
// than its mean k−1.
//
// PM   Q(τ²) = k−1
// PMM  Q(τ²) = χ²₀.₅(k−1)
//
// Because the median of χ²(k−1) < k−1 for k ≥ 2, τ² is slightly larger than with PM, which
// makes it median-unbiased under the RE model.
export function tau2_PMM(studies, tol = stepFor(studies), maxIter = 200, tau2Init = null) {
  const k = studies.length;
  return k <= 1 ? 0 : solvePM(studies, chiSquareQuantile(0.5, k - 1), tol, maxIter, tau2Init);
}

// ================= GENQM (GENERALISED Q, MEDIAN-UNBIASED) TAU² =================
// Median-unbiased generalised-Q estimator using fixed FE weights aᵢ = 1/vᵢ.
// Finds τ² such that the observed FE Q-statistic equals the median of its
// distribution under the RE model with heterogeneity τ².
//
// Under H(τ²): Q_FE ~ Σⱼ λⱼ(τ²) χ²(1), where λⱼ(τ²) are the eigenvalues of
// S·P·S, P = A − AX(X′AX)⁻¹X′A, A = diag(aᵢ), S = diag(√(vᵢ+τ²)); X is a column of ones
// for pooling. See quadraticFormCDF().
export function tau2_GENQM(studies, tol = stepFor(studies), maxIter = 200) {
  const k = studies.length;
  if (k <= 1) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter };

  const vi = studies.map(d => d.vi);
  const yi = studies.map(d => d.yi);
  const wi = vi.map(v => 1 / v);
  const W  = wi.reduce((s, w) => s + w, 0);

  // Observed FE Q-statistic (constant — does not depend on τ²)
  const ybarFE = yi.reduce((s, y, i) => s + wi[i] * y, 0) / W;
  const Q_obs  = yi.reduce((s, y, i) => s + wi[i] * (y - ybarFE) ** 2, 0);
  if (Q_obs <= 0) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter, tau2Boundary: true };

  return tau2Core_GENQM(vi, vi.map(() => [1]), Q_obs, tol, maxIter);
}

// GENQM core, also for a regression with design matrix X. Q_obs: the observed Q (or QE) with weights 1/vᵢ.
// The λⱼ themselves are not needed, only the product D(s) = Πⱼ (1 + 2λⱼs) = det(I + 2s·S·P·S). With eᵢ = 1 + 2s(vᵢ+τ²)/vᵢ it is
//   Πᵢ eᵢ · det(X′AE⁻¹X) / det(X′AX)
// (matrix determinant lemma), which takes k steps; to find the eigenvalues takes k² to k³.
export function tau2Core_GENQM(vi, X, Q_obs, tol = tau2Step(vi), maxIter = 200) {
  const k = vi.length, w = vi.map(v => 1 / v), p = X[0].length;
  X = separateHeavy(X, w)?.Z ?? X;               // other columns with the same span: the ratio of the determinants stays the same
  const log0 = logD(0)(0, 0)[0];
  function logD(tau2) { return (sr, si) => {
    let log = 0, arg = 0;
    const re = X[0].map(() => Array(p).fill(0)), im = X[0].map(() => Array(p).fill(0));
    for (let i = 0; i < k; i++) {
      const a = 2 * w[i] * (vi[i] + tau2), er = 1 + a * sr, ei = a * si, m2 = er * er + ei * ei;
      log += 0.5 * Math.log(m2);
      arg += Math.atan2(ei, er);
      for (let r = 0; r < p; r++) for (let c = 0; c < p; c++) {
        const x = w[i] * X[i][r] * X[i][c] / m2;
        re[r][c] += x * er;
        im[r][c] -= x * ei;
      }
    }
    // Elimination without row swaps. All eᵢ are above the real axis, so all pivots are below it: their arguments add up without jumps
    for (let j = 0; j < p; j++) {
      const pr = re[j][j], pi = im[j][j], m2 = pr * pr + pi * pi;
      log += 0.5 * Math.log(m2);
      arg += Math.atan2(pi, pr);
      for (let r = j + 1; r < p; r++) {
        const fr = (re[r][j] * pr + im[r][j] * pi) / m2, fi = (im[r][j] * pr - re[r][j] * pi) / m2;
        for (let c = j; c < p; c++) {
          const xr = re[j][c], xi = im[j][c];
          re[r][c] -= fr * xr - fi * xi;
          im[r][c] -= fr * xi + fi * xr;
        }
      }
    }
    return [log, arg];
  }; }
  const cdf = tau2 => { const at = logD(tau2); return quadraticFormCDF((sr, si) => { const [log, arg] = at(sr, si); return [log - log0, arg]; }, Q_obs); };
  return solveGENQM(cdf, tol, maxIter, Math.min(...vi));
}

// P(Σ λⱼ·χ²(1) ≤ q) for λⱼ > 0, by numerical inversion of its Laplace transform:
//   1/(2πi) ∫ exp(K(s)) ds,   K(s) = q·s − ½·log D(s) − log s,   D(s) = Πⱼ (1 + 2λⱼs)
// logD(sr, si) gives log|D| and arg D at s = sr + i·si, with arg D continuous in s from 0 at s = 0. All singularities are at s ≤ 0.
// The path is a hyperbola through the saddle point s₀ > 0, where K'(s₀) = 0, with its bend in the scale σ = 1/√K″(s₀) of the peak there:
//   s = s₀ − SLOPE·σ·(cosh u − 1) + i·σ·sinh u
// With aⱼ = 2λⱼ/(1 + 2λⱼs₀) and two more aⱼ = 1/s₀ for the log s, q = ½·Σaⱼ, so that K(s) − K(s₀) = ½·Σⱼ [aⱼz − log(1 + aⱼz)], z = s − s₀. On a line that goes to the left at
// less than 45° from the vertical, the real part of every term falls from 0, so exp(K) falls along the path for any number and spread of λ, and there is no
// cancellation. (Talbot's path, the same for all λ, has this problem: with 80 λ or more, D^(−½) gets far larger on it than the result.) Error: below 1e-10.
const SLOPE = Math.tan(Math.PI / 8), STEP = 0.08;
export function quadraticFormCDF(logD, q) {
  if (!(q > 0)) return 0;
  // Newton's steps for s₀. K' is concave and negative at s = 1/q, so they go up to s₀ and never past it. The derivatives of f = log D come from its values just beside
  // the real axis: arg D(s + iε) ≈ ε·f', log|D(s + iε)| ≈ f − ½ε²·f″. The path need not be exact, so that is enough. bend: s²·K″
  let s0 = 1 / q, bend = 1;
  for (let i = 0, step = Infinity; i < 100 && Math.abs(step) > 1e-3 * s0; i++) {
    const e = 1e-3 * s0, [log, arg] = logD(s0, e);
    bend = Math.max(1, 1 + 1e6 * (log - logD(s0, 0)[0]));
    step = (0.5 * arg / e + 1 / s0 - q) * s0 * s0 / bend;
    s0 += step;
  }
  const scale = s0 / Math.sqrt(bend);
  let sum = 0;
  for (let u = 0; u < 40; u += STEP) {           // the path below the real axis is the mirror image: twice the real part
    const ch = Math.cosh(u), sh = Math.sinh(u), sr = s0 - SLOPE * scale * (ch - 1), si = scale * sh, [log, arg] = logD(sr, si);
    const size = ch * Math.exp(q * sr - 0.5 * log - Math.log(Math.hypot(sr, si))), angle = q * si - 0.5 * arg - Math.atan2(si, sr);
    sum += (u ? 1 : 0.5) * size * (Math.cos(angle) - SLOPE * sh / ch * Math.sin(angle));     // the real part of exp(K)·(ds/du)/(i·σ)
    if (size < 1e-15 * sum) break;
  }
  return clamp01(sum * scale * STEP / Math.PI);
}

// Find τ² where cdf(τ²) = P(Q ≤ Q_obs | τ²) is 0.5. tol: from tau2Step(). least: the smallest variance.
function solveGENQM(cdf, tol, maxIter = 200, least = 1) {
  if (cdf(0) <= 0.5) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter, tau2Boundary: true };

  let lo = 0, hi = tol / REML_TOL;               // the typical variance, at least 1
  const most = 1e12 * hi;
  while (cdf(hi) > 0.5 && hi < most) hi *= 2;
  if (hi >= most) return { tau2: hi / 2, converged: false, iters: 0, maxIters: maxIter, tau2Boundary: false };

  let iters = 0, converged = false;
  for (; iters < maxIter; iters++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) > 0.5) lo = mid; else hi = mid;
    // Not only small in the units of the typical variance, but also compared with τ²; see tau2Settled()
    if (hi - lo < Math.max(Math.min(tol, 1e-6 * (lo + least)), REML_TOL * hi)) { converged = true; iters++; break; }
  }
  return { tau2: (lo + hi) / 2, converged, iters, maxIters: maxIter, tau2Boundary: false };
}

// genqCore(studies, weights) → τ² estimate (≥ 0)
// -------------------------------------------------
// Generalised Q-statistic τ² estimator with caller-supplied weights aᵢ.
// Computes the weighted pooled mean yā, the weighted sum of squared deviations
// Qₐ, and the expected value of Qₐ under homogeneity (bₐ), then solves for τ²:
//
//   yā  = Σ(aᵢ yᵢ) / Σaᵢ
//   Qₐ  = Σ aᵢ(yᵢ − yā)²
//   bₐ  = ΣaᵢvᵢΣaᵢ − Σaᵢ²vᵢ) / Σaᵢ   (expected Qₐ under τ²=0)
//   cₐ  = Σaᵢ − Σaᵢ²/Σaᵢ
//   τ²  = max(0, (Qₐ − bₐ) / cₐ)
//
// Special cases (called via thin wrappers):
//   DL       — aᵢ = 1/vᵢ   (standard inverse-variance weights)
//   SQGENQ   — aᵢ = √(1/vᵢ) (square-root weights; rarely used, not in UI)
//
// Returns 0 when k ≤ 1 or cₐ ≤ 0 (degenerate design matrix).
function genqCore(studies, weights) {
  const k = studies.length;
  if (k <= 1) return 0;

  const A  = weights.reduce((acc, a) => acc + a, 0);
  const ya = studies.reduce((acc, d, i) => acc + weights[i] * d.yi, 0) / A;
  const Qa = studies.reduce((acc, d, i) => acc + weights[i] * (d.yi - ya) ** 2, 0);

  const sumAV  = studies.reduce((acc, d, i) => acc + weights[i] * d.vi, 0);
  const sumA2V = studies.reduce((acc, d, i) => acc + weights[i] ** 2 * d.vi, 0);
  const sumA2  = weights.reduce((acc, a) => acc + a ** 2, 0);

  const ba = sumAV - sumA2V / A;  // expected Q under homogeneity
  const ca = A    - sumA2  / A;   // slope

  return ca > 0 ? Math.max(0, (Qa - ba) / ca) : 0;
}

// ================= SQUARE-ROOT GENQ (SQGENQ) TAU² =================
// Generalised Q-statistic estimator using square-root weights aᵢ = √(1/vᵢ)
// instead of the standard inverse-variance weights aᵢ = 1/vᵢ used by DL.
// Down-weights high-precision studies more aggressively than DL and is
// less sensitive to outlying within-study variances.
export function tau2_SQGENQ(studies) {
  const weights = studies.map(d => Math.sqrt(1 / d.vi));
  return genqCore(studies, weights);
}

// ================= EBLUP (no separate function — aliases REML) =================
// Empirical Bayes Linear Unbiased Predictor (EBLUP) produces the same τ²
// as REML when estimated by Fisher scoring in the standard normal-normal
// random-effects model.  The "EBLUP" label comes from the mixed-model
// framing (per-study effects uᵢ are treated as random deviates); "REML"
// refers to the estimation criterion on the marginal likelihood.  Both labels
// converge to the same numerical estimate, so the dispatch in meta() simply
// aliases "EBLUP" → tau2_REML. Included in estimatorComparison() alongside
// the other methods.

export function tau2_GENQ(studies) {
  return genqCore(studies, studies.map(d => 1 / d.vi));
}

// ================= REGRESSION TAU² CORES =================
// Unified estimator cores for meta-regression (regression.js).
// Each function accepts a fitFn callback that supplies residuals + hat diagonals,
// allowing the same algorithm to serve both intercept-only and regression paths.

// REML (useHat = true) and ML: fitFn as in tau2Core_REML()
function likelihoodCore(vi, fitFn, seed, tol, maxIter, useHat) {
  const at = tau2 => {
    const fit = fitFn(tau2);
    if (!fit) return null;
    let score = 0, info = 0;
    for (let i = 0; i < vi.length; i++) {
      const wi = 1 / (vi[i] + tau2), c = useHat ? fit.free[i] : 1;
      score += wi * wi * fit.e[i] * fit.e[i] - c * wi;
      info  += c * wi * wi;
    }
    return [score, info];
  };
  const logL = tau2 => {
    const fit = fitFn(tau2);
    if (!fit) return NaN;
    const ll = -0.5 * vi.reduce((s, v, i) => s + Math.log(v + tau2) + fit.e[i] ** 2 / (v + tau2), 0);
    return useHat ? ll + 0.5 * logDetVcov(fit) : ll;
  };
  const r = highestTau2(vi, at, logL, seed, tol, maxIter);
  return { ...r, maxIters: maxIter, tau2Boundary: r.converged && r.tau2 === 0 };
}

// log|(X'WX)⁻¹|, from the correlation matrix so that it does not depend on the units of X
function logDetVcov({ vcov, W, logDetV }) {
  if (logDetV !== undefined) return logDetV;                       // of unevenWls() in linalg.js
  if (!vcov) return -Math.log(W);                                  // intercept only
  const sd = vcov.map((row, i) => Math.sqrt(row[i]));
  return logDet(vcov.map((row, i) => row.map((c, j) => c / (sd[i] * sd[j])))) + 2 * sd.reduce((s, x) => s + Math.log(x), 0);
}

// REML core: Fisher scoring with leverage correction.
// fitFn(tau2) → { e: residual[], free: (1 − hat-diagonal)[], W: sumW, vcov: (X'WX)⁻¹ if there are moderators, logDetV: its log-determinant if already known } | null
export function tau2Core_REML(vi, fitFn, seed = 0, tol = tau2Step(vi), maxIter = 100) {
  return likelihoodCore(vi, fitFn, seed, tol, maxIter, true);
}

// ML core: Fisher scoring without leverage correction.
// fitFn(tau2) → { e: residual[], W: sumW } | null
export function tau2Core_ML(vi, fitFn, seed = 0, tol = tau2Step(vi), maxIter = 100) {
  return likelihoodCore(vi, fitFn, seed, tol, maxIter, false);
}

// PM core: Q(τ²) = Σ eᵢ²/(vᵢ+τ²) = df, where df = k − p, or the median of χ² for PMM, by Newton steps for 1/Q(τ²) = 1/df. The derivative of Q is
// −Σ eᵢ²/(vᵢ+τ²)²: the coefficients minimise Q, so that their own change does not count. Q can be written as Σ cⱼ/(aⱼ + τ²) with fixed aⱼ, cⱼ ≥ 0, so 1/Q is concave
// and nearly a straight line, and from 0 the steps never pass the solution. For Q itself each step at most doubles min(vᵢ) + τ² or so if two very precise studies differ.
// fitFn(tau2) → { e: residual[], W: sumW } | null
export function tau2Core_PM(vi, fitFn, df, seed = 0, tol = tau2Step(vi), maxIter = 100) {
  const least = Math.min(...vi);
  let tau2 = seed;
  let iters = 0;
  let converged = false;
  for (; iters < maxIter; iters++) {
    const fit = fitFn(tau2);
    if (!fit) break;
    const { e } = fit;
    let QE = 0, slope = 0;
    for (let i = 0; i < vi.length; i++) { const r2 = e[i] * e[i] / (vi[i] + tau2); QE += r2; slope += r2 / (vi[i] + tau2); }
    const newTau2 = slope > 0 ? Math.max(0, tau2 + (QE / df - 1) * QE / slope) : 0;
    if (tau2Settled(newTau2 - tau2, newTau2, tol, least)) { tau2 = newTau2; converged = true; iters++; break; }
    tau2 = newTau2;
  }
  return { tau2, converged, iters, maxIters: maxIter };
}

// DL core: one-shot with leverage correction. fitFn0 uses FE weights. df = k − p.
// fitFn0() → { e: residual[], free: (1 − hat-diagonal)[], W: sumW } | null
export function tau2Core_DL(vi, fitFn0, df) {
  if (df <= 0) return 0;
  const fit = fitFn0();
  if (!fit) return 0;
  const { e, free } = fit;
  const QE = vi.reduce((s, v, i) => s + e[i] * e[i] / v, 0);
  const c  = vi.reduce((s, v, i) => s + free[i] / v, 0);
  return c > 0 ? Math.max(0, (QE - df) / c) : 0;
}

// HS / HSk core: one-shot, W denominator (no leverage). fitFn0 uses FE weights. df = k − p.
// fitFn0() → { e: residual[], W: sumW } | null
export function tau2Core_HS(vi, fitFn0, df, corrected = false) {
  if (df <= 0) return 0;
  const fit = fitFn0();
  if (!fit) return 0;
  const { e, W } = fit;
  const k  = vi.length;
  const QE = vi.reduce((s, v, i) => s + e[i] * e[i] / v, 0);
  return W > 0 ? Math.max(0, ((corrected ? k / df : 1) * QE - k) / W) : 0;
}

// Generalised-Q core for fixed weights a. fit is the WLS fit with those weights:
// { e: residual[], free: (1 − hat-diagonal)[] }. With P = A − AX(X'AX)⁻¹X'A, Pᵢᵢ = aᵢ(1 − hᵢ).
export function tau2Core_GENQ(vi, a, fit) {
  if (!fit) return 0;
  let Q = 0, trP = 0, trPV = 0;
  for (let i = 0; i < vi.length; i++) {
    const pii = a[i] * fit.free[i];
    Q += a[i] * fit.e[i] ** 2; trP += pii; trPV += pii * vi[i];
  }
  return trP > 0 ? Math.max(0, (Q - trPV) / trP) : 0;
}

// HE core: one-shot, unweighted OLS. df = k − p. τ² = (SS − Σvᵢ(1 − hᵢ)) / df.
// fitFn0() → { e: residual[], h: hat-diagonal[] } | null
export function tau2Core_HE(vi, fitFn0, df) {
  if (df <= 0) return 0;
  const fit = fitFn0();
  if (!fit) return 0;
  const SS   = fit.e.reduce((s, ei) => s + ei * ei, 0);
  const trPV = vi.reduce((s, v, i) => s + v * (1 - fit.h[i]), 0);
  return Math.max(0, (SS - trPV) / df);
}

// SJ core: two-step Sidik-Jonkman. fitFn uses RE weights. df = k − p.
// fitFn(tau2) → { e: residual[] } | null
export function tau2Core_SJ(vi, yi, fitFn, df) {
  const k = vi.length;
  const ybar = yi.reduce((s, y) => s + y, 0) / k;
  const tau0 = yi.reduce((s, y) => s + (y - ybar) ** 2, 0) / k;
  const done = tau2 => ({ tau2, converged: true, iters: 1, maxIters: 1, tau2Boundary: false });
  const fit = tau0 > 0 && df > 0 ? fitFn(tau0) : null;
  if (!fit) return done(0);
  return done(tau0 * vi.reduce((s, v, i) => s + fit.e[i] ** 2 / (v + tau0), 0) / df);
}
