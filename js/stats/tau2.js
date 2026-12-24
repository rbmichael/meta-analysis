// =============================================================================
// tau2.js — τ² estimators, log-likelihood, RE_mean, FE_mean, I2
//
// Standalone module: no imports from analysis.js.
// Extracted from analysis.js (item 4.1.6 of TECHNICAL IMPROVEMENT ROADMAP).
// =============================================================================

import { chiSquareQuantile, clamp01 } from "../core/utils.js";
import { REML_TOL } from "../core/constants.js";
import { logDet } from "../core/linalg.js";

// ================= STOPPING STEP =================
// The iterations for τ² stop at a step below 1e-10 × max(1, typical sampling variance). τ² has rounding errors in proportion to the variances: if effects have
// an SE of 1,000 or more (costs, for example), a step of 1e-10 is below them, and the iterations would never stop.
// The typical variance is the median, which one very imprecise or very precise study does not change. With an even number of studies it is the lower of the two
// in the middle: with two studies their mean would depend on the largest. perm.worker.js has a copy.
export function tau2Step(vi) {
  return REML_TOL * Math.max(1, Float64Array.from(vi).sort()[(vi.length - 1) >> 1]);
}
const stepFor = studies => tau2Step(studies.map(d => d.vi));

function iterate(seed, updateFn, maxIter, tol) {
  let tau2 = seed;
  for (let iter = 0; iter < maxIter; iter++) {
    const newTau2 = updateFn(tau2);
    if (Math.abs(newTau2 - tau2) < tol) return { tau2: newTau2, converged: true, iters: iter + 1, tau2Boundary: newTau2 === 0 };
    tau2 = newTau2;
  }
  return { tau2, converged: false, iters: maxIter, tau2Boundary: false };
}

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
  return tau2Core_DL(vi, () => ({ e: yi.map(y => y - mu), h: vi.map(v => 1/(W*v)), W }), k - 1);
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

// ================= FISHER SCORING CORE =================
// Shared loop for REML (useHat=true) and ML (useHat=false).
// fitFn(tau2) → { e: residual[], h: hat-diagonal[], W: sumW } | null
function fisherScoringCore(vi, fitFn, seed, tol, maxIter, useHat) {
  const k = vi.length;
  let tau2 = seed;
  let iters = 0;
  let converged = false;
  for (; iters < maxIter; iters++) {
    const fit = fitFn(tau2);
    if (!fit) break;
    const { e, h } = fit;
    let score = 0, info = 0;
    for (let i = 0; i < k; i++) {
      const wi = 1 / (vi[i] + tau2);
      const c = useHat ? 1 - h[i] : 1;
      score += wi * wi * e[i] * e[i] - c * wi;
      info  += c * wi * wi;
    }
    if (info <= 0) break;
    let step = score / info;
    let newTau2 = tau2 + step;
    let sh = 0;
    while (newTau2 < 0 && sh++ < 20) { step /= 2; newTau2 = tau2 + step; }
    newTau2 = Math.max(0, newTau2);
    if (Math.abs(newTau2 - tau2) < tol) { tau2 = newTau2; converged = true; iters++; break; }
    tau2 = newTau2;
  }
  return { tau2, converged, iters, maxIters: maxIter, tau2Boundary: converged && tau2 === 0 };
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
    return { e: yi.map(y => y - mu), h: vi.map(v => 1/(W*(v+tau2))), W };
  };
  return tau2Core_REML(vi, reFitFn, seed, tol, maxIter);
}

// ================= TAU² PAULE-MANDEL =================
export function tau2_PM(studies, tol = stepFor(studies), maxIter = 100, tau2Init = null) {
  const k = studies.length;
  if (k <= 1) return 0;
  const seed = tau2Init !== null ? Math.max(0, tau2Init) : 0;
  return iterate(seed, tau2 => {
    let W = 0, Wmu = 0;
    for (const d of studies) {
      const wi = 1 / (d.vi + tau2);
      W += wi; Wmu += wi * d.yi;
    }
    const mu = Wmu / W;
    let Q = 0;
    for (const d of studies) {
      const r = d.yi - mu;
      Q += r * r / (d.vi + tau2);
    }
    return Math.max(0, tau2 + (Q - (k - 1)) / W);
  }, maxIter, tol);
}

// ================= EB (EMPIRICAL BAYES) TAU² =================
// Morris (1983) Empirical Bayes estimator. Uses the same RE-weighted Q(τ²)
// as PM but applies a scaled update step:
//
//   adj = (Q(τ²) · k/(k−1) − k) / W
//   τ²  ← max(0, τ² + adj)
//
// The factor k/(k−1) makes the step larger than PM's (Q − (k−1))/W by the
// same ratio, so both converge to the same fixed point Q(τ²) = k−1.
// In practice EB and PM agree to within machine precision; small numerical
// differences arise only from floating-point rounding in the convergence check.
export function tau2_EB(studies, tol = stepFor(studies), maxIter = 200, tau2Init = null) {
  const k = studies.length;
  if (k <= 1) return 0;
  const df   = k - 1;
  const seed = tau2Init !== null ? Math.max(0, tau2Init) : 0;
  return iterate(seed, tau2 => {
    let W = 0, Wmu = 0;
    for (const d of studies) {
      const wi = 1 / (d.vi + tau2);
      W += wi; Wmu += wi * d.yi;
    }
    const mu = Wmu / W;
    let Q = 0;
    for (const d of studies) {
      const r = d.yi - mu;
      Q += r * r / (d.vi + tau2);
    }
    return Math.max(0, tau2 + (Q * k / df - k) / W);
  }, maxIter, tol);
}

// ================= PMM (PAULE-MANDEL MEDIAN) TAU² =================
// Median-unbiased variant of the PM estimator. Same fixed-point iteration
// as PM but the target is the median of χ²(k−1) rather than its mean (k−1).
//
// PM  iterates until Q(τ²) = k−1          (sets Q to expected chi-square)
// PMM iterates until Q(τ²) = χ²₀.₅(k−1)  (sets Q to median chi-square)
//
// Because the median of χ²(k−1) < k−1 for k > 2, the fixed-point update
// τ² ← max(0, τ² + (Q − target) / W) drives τ² to a slightly larger value
// than PM, giving a median-unbiased estimate under the RE model.
export function tau2_PMM(studies, tol = stepFor(studies), maxIter = 200, tau2Init = null) {
  const k = studies.length;
  if (k <= 1) return 0;
  const target = chiSquareQuantile(0.5, k - 1);
  const seed   = tau2Init !== null ? Math.max(0, tau2Init) : 0;
  return iterate(seed, tau2 => {
    let W = 0, Wmu = 0;
    for (const d of studies) {
      const wi = 1 / (d.vi + tau2);
      W += wi; Wmu += wi * d.yi;
    }
    const mu = Wmu / W;
    let Q = 0;
    for (const d of studies) {
      const r = d.yi - mu;
      Q += r * r / (d.vi + tau2);
    }
    return Math.max(0, tau2 + (Q - target) / W);
  }, maxIter, tol);
}

// ================= GENQM (GENERALISED Q, MEDIAN-UNBIASED) TAU² =================
// Median-unbiased generalised-Q estimator using fixed FE weights aᵢ = 1/vᵢ.
// Finds τ² such that the observed FE Q-statistic equals the median of its
// distribution under the RE model with heterogeneity τ².
//
// Under H(τ²): Q_FE ~ Σᵢ λᵢ(τ²) χ²(1), where λᵢ(τ²) are eigenvalues of
// S·P·S, P = diag(1/vᵢ) − (1/vᵢ)(1/vᵢ)'/W, S = diag(√(vᵢ+τ²)).
// For intercept-only models (p=1) S·P·S is a rank-1 perturbed diagonal matrix;
// its k−1 positive eigenvalues are found via the secular equation
//   Σ bᵢ²/(dᵢ − λ) = W,   dᵢ = (vᵢ+τ²)/vᵢ,   bᵢ² = (vᵢ+τ²)/vᵢ²
// The CDF of Σλᵢ χ²(1) is computed by weightedChiSqCDF().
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

  // k−1 positive eigenvalues of S·P·S via secular equation (rank-1 case)
  function eigenvalues(tau2) {
    const d   = vi.map(v => (v + tau2) / v);       // dᵢ
    const b2  = vi.map(v => (v + tau2) / (v * v)); // bᵢ²

    // Sort indices so d is in decreasing order
    const idx = Array.from({ length: k }, (_, i) => i)
      .sort((a, b) => d[b] - d[a]);
    const ds  = idx.map(i => d[i]);
    const b2s = idx.map(i => b2[i]);

    const secular = lam =>
      b2s.reduce((s, b, i) => s + b / (ds[i] - lam), 0) - W;

    // Eigenvalue i lies between ds[i+1] and ds[i] (both ends when they are equal).
    const lams = [];
    for (let i = 0; i < k - 1; i++) {
      let a = ds[i + 1], b = ds[i];
      for (let j = 0; j < 64 && b - a > 1e-15 * b; j++) {
        const m = (a + b) / 2;
        if (secular(m) < 0) a = m; else b = m;
      }
      lams.push((a + b) / 2);
    }
    return lams;
  }

  return solveGENQM(eigenvalues, Q_obs, tol, maxIter);
}

// P(Σ λⱼ·χ²(1) ≤ q) for λⱼ > 0, by numerical inversion of its Laplace transform
//   (1/s)·Πⱼ (1 + 2λⱼs)^(−1/2)
// on Talbot's contour with the parameters of Weideman (2006, SIAM J Numer Anal
// 44:2342-2362). Every singularity is on the negative real axis, so 24 nodes give
// about 1e-12 accuracy for any number and spread of λ.
export function weightedChiSqCDF(lams, q) {
  if (!(q > 0)) return 0;
  const N = 24;
  let sum = 0;
  for (let n = 0; n < N / 2; n++) {           // conjugate nodes: use half, double the real part
    const th  = (2 * n + 1) * Math.PI / N;
    const cot = 1 / Math.tan(0.6407 * th);
    const zr  = N * (0.5017 * th * cot - 0.6122), zi = N * 0.2645 * th;
    const dr  = N * (0.5017 * cot - 0.5017 * 0.6407 * th * (1 + cot * cot)), di = N * 0.2645;
    const sr  = zr / q, si = zi / q;
    let logR = zr, arg = zi;                  // log of e^z · Π(1 + 2λs)^(−1/2) / s
    for (const lam of lams) {
      const re = 1 + 2 * lam * sr, im = 2 * lam * si;
      logR -= 0.5 * Math.log(Math.hypot(re, im));
      arg  -= 0.5 * Math.atan2(im, re);
    }
    logR -= Math.log(Math.hypot(sr, si));
    arg  -= Math.atan2(si, sr);
    // Im( e^{logR + i·arg} · (dr + i·di) ); the 1/i in the inversion turns it into the real part
    sum += Math.exp(logR) * (Math.sin(arg) * dr + Math.cos(arg) * di);
  }
  return clamp01(2 * sum / (N * q));
}

// Find τ² where P(Q ≤ Q_obs) = 0.5. eigFn(τ²) → weights λ of Q's chi-square mixture. tol: from tau2Step().
export function solveGENQM(eigFn, Q_obs, tol, maxIter = 200) {
  const cdf = tau2 => weightedChiSqCDF(eigFn(tau2), Q_obs);
  if (cdf(0) <= 0.5) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter, tau2Boundary: true };

  let lo = 0, hi = tol / REML_TOL;               // the typical variance, at least 1
  const most = 1e12 * hi;
  while (cdf(hi) > 0.5 && hi < most) hi *= 2;
  if (hi >= most) return { tau2: hi / 2, converged: false, iters: 0, maxIters: maxIter, tau2Boundary: false };

  let iters = 0, converged = false;
  for (; iters < maxIter; iters++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) > 0.5) lo = mid; else hi = mid;
    if (hi - lo < Math.max(tol, REML_TOL * hi)) { converged = true; iters++; break; }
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

// The likelihood can have one peak at τ² = 0 and another above it. Fisher scoring stops at the
// nearest one, so τ² = 0 is used if its likelihood is higher, as in metafor's rma.uni().
function zeroIfHigher(r, vi, fitFn, isREML) {
  if (!(r.tau2 > 0)) return r;
  const logL = tau2 => {
    const fit = fitFn(tau2);
    if (!fit) return NaN;
    const ll = -0.5 * vi.reduce((s, v, i) => s + Math.log(v + tau2) + fit.e[i] ** 2 / (v + tau2), 0);
    return isREML ? ll + 0.5 * logDetVcov(fit) : ll;
  };
  return logL(0) > logL(r.tau2) + 1e-10 ? { ...r, tau2: 0, tau2Boundary: r.converged } : r;
}

// log|(X'WX)⁻¹|, from the correlation matrix so that it does not depend on the units of X
function logDetVcov({ vcov, W }) {
  if (!vcov) return -Math.log(W);                                  // intercept only
  const sd = vcov.map((row, i) => Math.sqrt(row[i]));
  return logDet(vcov.map((row, i) => row.map((c, j) => c / (sd[i] * sd[j])))) + 2 * sd.reduce((s, x) => s + Math.log(x), 0);
}

// REML core: Fisher scoring with leverage correction.
// fitFn(tau2) → { e: residual[], h: hat-diagonal[], W: sumW, vcov: (X'WX)⁻¹ if there are moderators } | null
export function tau2Core_REML(vi, fitFn, seed = 0, tol = tau2Step(vi), maxIter = 100) {
  return zeroIfHigher(fisherScoringCore(vi, fitFn, seed, tol, maxIter, true), vi, fitFn, true);
}

// ML core: Fisher scoring without leverage correction.
// fitFn(tau2) → { e: residual[], W: sumW } | null
export function tau2Core_ML(vi, fitFn, seed = 0, tol = tau2Step(vi), maxIter = 100) {
  return zeroIfHigher(fisherScoringCore(vi, fitFn, seed, tol, maxIter, false), vi, fitFn, false);
}

// PM core: fixed-point iteration. df = k − p.
// fitFn(tau2) → { e: residual[], W: sumW } | null
export function tau2Core_PM(vi, fitFn, df, seed = 0, tol = tau2Step(vi), maxIter = 100) {
  let tau2 = seed;
  let iters = 0;
  let converged = false;
  for (; iters < maxIter; iters++) {
    const fit = fitFn(tau2);
    if (!fit) break;
    const { e, W } = fit;
    const QE = vi.reduce((s, v, i) => s + e[i] * e[i] / (v + tau2), 0);
    const newTau2 = Math.max(0, tau2 + (QE - df) / W);
    if (Math.abs(newTau2 - tau2) < tol) { tau2 = newTau2; converged = true; iters++; break; }
    tau2 = newTau2;
  }
  return { tau2, converged, iters, maxIters: maxIter };
}

// DL core: one-shot with leverage correction. fitFn0 uses FE weights. df = k − p.
// fitFn0() → { e: residual[], h: hat-diagonal[], W: sumW } | null
export function tau2Core_DL(vi, fitFn0, df) {
  if (df <= 0) return 0;
  const fit = fitFn0();
  if (!fit) return 0;
  const { e, h } = fit;
  const QE = vi.reduce((s, v, i) => s + e[i] * e[i] / v, 0);
  const c  = vi.reduce((s, v, i) => s + (1 - h[i]) / v, 0);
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
// { e: residual[], h: hat-diagonal[] }. With P = A − AX(X'AX)⁻¹X'A, Pᵢᵢ = aᵢ(1 − hᵢ).
export function tau2Core_GENQ(vi, a, fit) {
  if (!fit) return 0;
  let Q = 0, trP = 0, trPV = 0;
  for (let i = 0; i < vi.length; i++) {
    const pii = a[i] * (1 - fit.h[i]);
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
