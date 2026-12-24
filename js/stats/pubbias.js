// =============================================================================
// pubbias.js — Publication bias tests and corrections
// =============================================================================
// Extracted from analysis.js.  analysis.js re-exports everything via:
//   export * from "./pubbias.js";
//
// Exports
// -------
//   eggerTest(studies)
//   beggTest(studies)
//   fatPetTest(studies)
//   petPeeseTest(studies)
//   harbordTest(studies)
//   petersTest(studies)
//   deeksTest(studies)
//   rueckerTest(studies)
//   failSafeN(studies, alpha, trivial)
//   henmiCopas(studies, alpha)
//   tesTest(studies, m)
//   waapWls(studies)
//
// Dependencies
// ------------
//   analysis.js  wls(), robustWlsResult()  [circular — safe]
//   utils.js     normalCDF, normalQuantile, tCDF, tCritical, regularizedGammaP
//   constants.js BISECTION_ITERS

import { robustWlsResult, validStudies, resolveClusterIds } from "./analysis.js";
import { tau2_metaReg } from "./regression.js";
import { wls, diagSE } from "../core/linalg.js";
import { normalCDF, normalQuantile, tCDF, tCritical, regularizedGammaP, sum, mean, bisect, withoutNoise } from "../core/utils.js";
import { BISECTION_ITERS } from "../core/constants.js";

// ================= EGGER TEST =================
export function eggerTest(studies){
  const k = studies.length;
  if(k < 3) return { ..._pubBiasNaN(NaN), se: NaN, t: NaN, p: NaN };
  const Z = studies.map(d => d.yi / d.se);
  const X = studies.map(d => 1 / d.se);
  const meanX = mean(X), meanZ = mean(Z);
  let num=0, den=0;
  for(let i=0;i<k;i++){ num += (X[i]-meanX)*(Z[i]-meanZ); den += (X[i]-meanX)**2; }
  if(den <= 1e-14 * X.reduce((s, x) => s + x*x, 0)) return { ..._pubBiasNaN(k - 2, true), se: NaN, t: NaN, p: NaN };   // equal SEs; the limit is that of matInverse()
  const slope = num/den;
  const intercept = meanZ - slope*meanX;
  let rss=0;
  for(let i=0;i<k;i++){ rss += (Z[i] - (intercept + slope*X[i]))**2; }
  const df = k-2, noResiduals = withoutNoise(rss) === 0;     // see _coefTests()
  const se = Math.sqrt(withoutNoise(rss)/df) * Math.sqrt(1/k + (meanX*meanX)/den);
  const t = noResiduals ? NaN : intercept/se;
  const p = 2 * tCDF(-Math.abs(t), df);
  const result = { intercept, slope, se, t, df, p, interceptSE: se, interceptT: t, interceptP: p, ...(noResiduals ? { noResiduals } : {}) };

  // Cluster-robust extension: reads study.cluster (set by ui.js)
  if (studies.some(s => s.cluster?.trim())) {
    const clusters = resolveClusterIds(studies);
    const X2d = studies.map((_, i) => [1, X[i]]);
    const wUnit = Array(k).fill(1);
    const rob = robustWlsResult(X2d, wUnit, Z, [intercept, slope], clusters);
    if (!rob.error) {
      result.robustInterceptSE = rob.robustSE[0];
      result.robustInterceptZ  = rob.robustZ[0];
      result.robustInterceptP  = rob.robustP[0];
      result.robustSlopeSE     = rob.robustSE[1];
      result.robustSlopeZ      = rob.robustZ[1];
      result.robustSlopeP      = rob.robustP[1];
      result.robustDf          = rob.df;
      result.clustersUsed      = rob.C;
      result.allSingletons     = rob.allSingletons;
    } else {
      result.robustError = rob.error;
    }
  }
  return result;
}

// ================= BEGG'S RANK CORRELATION TEST =================
// Kendall's τ between standardised effects and variances (Begg & Mazumdar 1994),
// same as metafor ranktest():
//   tᵢ = (yᵢ − μ̂_FE) / √(vᵢ − 1/Σwⱼ)
// Dividing by each study's own SE changes the ranking, so raw yᵢ cannot be used.
//
// Returns: { tau, S, z, p }; all NaN with fewer than 3 studies. If all variances or all effects are equal, there is no order: τ = 0, p = 1.
//   tau — Kendall's τ_b (normalised S)
//   S   — raw concordance statistic
//   z   — S / √Var(S)
//   p   — two-tailed: exact without ties and k < 50, otherwise from z
export function beggTest(studies) {
  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 3) return { tau: NaN, S: NaN, z: NaN, p: NaN };

  const vi = valid.map(s => s.vi);
  const W  = vi.reduce((s, v) => s + 1 / v, 0);
  const mu = valid.every(d => d.yi === valid[0].yi) ? valid[0].yi : valid.reduce((s, d) => s + d.yi / d.vi, 0) / W;   // equal effects: no rounding error
  const t  = valid.map(d => (d.yi - mu) / Math.sqrt(d.vi - 1 / W));

  // Kendall S = Σ_{i<j} sign(tᵢ − tⱼ) · sign(vᵢ − vⱼ)
  let S = 0;
  for (let i = 0; i < k - 1; i++)
    for (let j = i + 1; j < k; j++)
      S += Math.sign(t[i] - t[j]) * Math.sign(vi[i] - vi[j]);

  // Var(S) under H₀ with tie corrections (Kendall & Gibbons 1990 §3.3), as in R's cor.test().
  const tieStats = vals => {
    const counts = new Map();
    for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
    let a = 0, b = 0, c = 0;
    for (const n of counts.values()) { a += n * (n - 1) * (2 * n + 5); b += n * (n - 1); c += n * (n - 1) * (n - 2); }
    return { a, b, c };
  };
  const x = tieStats(t), y = tieStats(vi);
  const varS = (k * (k - 1) * (2 * k + 5) - x.a - y.a) / 18
             + x.b * y.b / (2 * k * (k - 1))
             + x.c * y.c / (9 * k * (k - 1) * (k - 2));

  const z = varS > 0 ? S / Math.sqrt(varS) : 0;
  const p = x.b === 0 && y.b === 0 && k < 50 ? kendallExactP(S, k) : Math.min(1, 2 * (1 - normalCDF(Math.abs(z))));      // normalCDF(0) is not exactly 0.5

  const pairs = k * (k - 1);
  const denom = Math.sqrt((pairs - x.b) * (pairs - y.b)) / 2;
  return { tau: denom > 0 ? S / denom : 0, S, z, p };
}

// Exact two-tailed p-value of Kendall's S for k untied pairs.
function kendallExactP(S, k) {
  // prob[d] = P(d discordant pairs); adding item n puts it in one of n equally likely places.
  let prob = [1];
  for (let n = 2; n <= k; n++) {
    const next = new Array(prob.length + n - 1).fill(0);
    prob.forEach((q, d) => { for (let m = 0; m < n; m++) next[d + m] += q / n; });
    prob = next;
  }
  const extreme = (k * (k - 1) / 2 - Math.abs(S)) / 2;
  let tail = 0;
  for (let d = 0; d <= extreme; d++) tail += prob[d];
  return Math.min(1, 2 * tail);
}

// ================= SHARED WLS HELPERS (pub-bias tests) =================
// Used by fatPetTest, harbordTest, petersTest, deeksTest, rueckerTest, rueckerTau2Test.

// NaN result object for when a pub-bias regression cannot be computed.
// singularMatrix=true when caused by a rank-deficient design matrix (not just k<3). In a result with numbers, noResiduals=true: see _coefTests().
function _pubBiasNaN(df, singularMatrix = false) {
  const r = {
    intercept: NaN, interceptSE: NaN, interceptT: NaN, interceptP: NaN,
    slope:     NaN, slopeSE:     NaN, slopeT:     NaN, slopeP:     NaN,
    df
  };
  if (singularMatrix) r.singularMatrix = true;
  return r;
}

// Why a study is not in a test: "counts" (it has none), "empty" (no people in a group), "none" (no events) or "all" (only events). petersTest()
// also has "sizes" (no sample size) and "tiny" (one below 2). null if none of these
const tableProblem = ({ a, b, c, d }) => ![a, b, c, d].every(x => Number.isFinite(x) && x >= 0) ? "counts"
  : a + b === 0 || c + d === 0 ? "empty" : a + c === 0 ? "none" : b + d === 0 ? "all" : null;
// Fewer than 3 studies can be used. leftOut: the causes, for the reason in noBiasTest() (sections.js)
const _tooFew = (studies, used, problem) => ({ ..._pubBiasNaN(used.length - 2), kUsed: used.length, kGiven: studies.length,
  leftOut: [...new Set(studies.filter(s => !used.includes(s)).map(problem))] });

// Compute RSS, s², SE/t/p for intercept and slope from WLS output.
// ys, xs, ws must be parallel arrays of length k; df = k − 2.
function _wlsFinish(beta, vcov, ys, xs, ws, df) {
  let rss = 0;
  for (let i = 0; i < ys.length; i++) {
    const e = ys[i] - beta[0] - beta[1] * xs[i];
    rss += ws[i] * e * e;
  }
  return _coefTests(beta, vcov, df > 0 ? withoutNoise(rss) / df : NaN, df);
}

// t tests of intercept and slope; the covariance matrix is s2·vcov. If all studies are on the line (s2 = 0) there is no test: noResiduals.
function _coefTests(beta, vcov, s2, df) {
  const [interceptSE, slopeSE] = diagSE(vcov, s2);
  const noResiduals = s2 === 0;
  const interceptT  = noResiduals ? NaN : beta[0] / interceptSE;
  const slopeT      = noResiduals ? NaN : beta[1] / slopeSE;
  const interceptP  = 2 * tCDF(-Math.abs(interceptT), df);
  const slopeP      = 2 * tCDF(-Math.abs(slopeT),     df);
  return {
    intercept: beta[0], interceptSE, interceptT, interceptP,
    slope:     beta[1], slopeSE,     slopeT,     slopeP,
    df, ...(noResiduals ? { noResiduals } : {})
  };
}

// ================= FAT-PET =================
// Precision-Effect Test / Funnel Asymmetry Test (Stanley & Doucouliagos 2014).
// WLS regression of yᵢ on SEᵢ with weights wᵢ = 1/vᵢ:
//   yᵢ = β₀ + β₁·SEᵢ + εᵢ
//
// FAT: H₀: β₁ = 0  (no funnel asymmetry / no publication bias)
// PET: β₀ = effect estimate purged of bias (effect at SE → 0)
//
// Returns: { intercept, interceptSE, interceptT, interceptP,
//            slope,     slopeSE,     slopeT,     slopeP,     df }
export function fatPetTest(studies) {
  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 3) return _pubBiasNaN(k - 2);

  const ys = valid.map(s => s.yi);
  const xs = valid.map(s => s.se ?? Math.sqrt(s.vi));
  const ws = valid.map(s => 1 / s.vi);

  const X = xs.map(x => [1, x]);
  const { beta, vcov, rankDeficient } = wls(X, ys, ws);
  if (rankDeficient) return _pubBiasNaN(k - 2, true);

  const result = _wlsFinish(beta, vcov, ys, xs, ws, k - 2);

  // Cluster-robust extension: reads study.cluster (set by ui.js)
  if (valid.some(s => s.cluster?.trim())) {
    const clusters = resolveClusterIds(valid);
    const rob = robustWlsResult(X, ws, ys, beta, clusters);
    if (!rob.error) {
      result.robustInterceptSE = rob.robustSE[0];
      result.robustInterceptZ  = rob.robustZ[0];
      result.robustInterceptP  = rob.robustP[0];
      result.robustSlopeSE     = rob.robustSE[1];
      result.robustSlopeZ      = rob.robustZ[1];
      result.robustSlopeP      = rob.robustP[1];
      result.robustDf          = rob.df;
      result.clustersUsed      = rob.C;
      result.allSingletons     = rob.allSingletons;
    } else {
      result.robustError = rob.error;
    }
  }
  return result;
}

// ================= PET-PEESE =================
// Two-stage pub-bias correction (Stanley & Doucouliagos 2014, Res Synth Methods 5:60-78;
// Stanley 2008, Oxford Bull Econ Stat 70:103-127).
//
// Stage 1 — FAT-PET (same WLS as fatPetTest):
//   yᵢ = β₀ + β₁·SEᵢ + εᵢ,  wᵢ = 1/vᵢ
//   If β₀ is significant (PET) → evidence of an effect → use PEESE. PET is tested one-sided at 10%, as
//   recommended by Stanley, Doucouliagos & Ioannidis (2017, section 3) and Stanley (2017, SPPS 8:581).
//   They assume a positive effect; here the direction is that of the fixed-effect estimate.
//
// Stage 2 — PEESE (Precision-Effect Estimate with Standard Error):
//   yᵢ = γ₀ + γ₁·vᵢ  + εᵢ,  wᵢ = 1/vᵢ
//   γ₀ is the bias-corrected effect estimate (effect as vᵢ → 0).
//
// usePeese = (petP1 < 0.10); petP1 is the one-sided p-value of PET
//
// Returns: { fat, peese, petP1, usePeese }
//   fat/peese each have the same shape as _wlsFinish output.
export function petPeeseTest(studies) {
  const fat = fatPetTest(studies);
  const valid = validStudies(studies);
  const k = valid.length;
  let peese = _pubBiasNaN(k - 2, fat.singularMatrix);
  if (k >= 3 && !isNaN(fat.intercept)) {
    const ys = valid.map(s => s.yi);
    const xs = valid.map(s => s.vi);           // predictor is vᵢ, not SEᵢ
    const ws = valid.map(s => 1 / s.vi);
    const X  = xs.map(x => [1, x]);
    const { beta, vcov, rankDeficient } = wls(X, ys, ws);
    peese = rankDeficient ? _pubBiasNaN(k - 2, true) : _wlsFinish(beta, vcov, ys, xs, ws, k - 2);
  }
  const dir   = Math.sign(valid.reduce((a, s) => a + s.yi / s.vi, 0));
  const petP1 = dir * fat.interceptT > 0 ? fat.interceptP / 2 : 1 - fat.interceptP / 2;
  return { fat, peese, petP1, usePeese: petP1 < 0.10 };
}

// ================= HARBORD TEST =================
// Harbord et al. (2006, Stat Med 25:3443-3457): modified Egger test for OR
// studies that avoids the artefactual correlation between log(OR) and its SE.
//
// For each 2×2 table (a,b,c,d), N = a+b+c+d:
//   E_i   = (a+b)(a+c)/N               (expected events under H₀)
//   V_i   = (a+b)(c+d)(a+c)(b+d) / (N²(N−1))   (hypergeometric variance)
//   z_i   = (a − E_i) / √V_i           (standardized score)
//
// OLS regression of z_i on √V_i; test H₀: intercept = 0.
// Studies with V_i ≤ 0 (zero marginal or N < 2) are skipped.
export function harbordTest(studies) {
  const valid = studies.filter(s => {
    const { a, b, c, d } = s;
    if (!isFinite(a) || !isFinite(b) || !isFinite(c) || !isFinite(d)) return false;
    if (a < 0 || b < 0 || c < 0 || d < 0) return false;
    const N = a + b + c + d;
    if (N < 2) return false;
    const V = (a+b) * (c+d) * (a+c) * (b+d) / (N * N * (N - 1));
    return V > 0;
  });

  const k = valid.length;
  if (k < 3) return _tooFew(studies, valid, tableProblem);

  const ys = [], xs = [];
  for (const s of valid) {
    const { a, b, c, d } = s;
    const N     = a + b + c + d;
    const E     = (a + b) * (a + c) / N;
    const V     = (a + b) * (c + d) * (a + c) * (b + d) / (N * N * (N - 1));
    const sqrtV = Math.sqrt(V);
    ys.push((a - E) / sqrtV);
    xs.push(sqrtV);
  }

  const X  = xs.map(x => [1, x]);
  const ws = xs.map(() => 1);   // OLS — uniform weights
  const { beta, vcov, rankDeficient } = wls(X, ys, ws);
  if (rankDeficient) return _pubBiasNaN(k - 2, true);

  return _wlsFinish(beta, vcov, ys, xs, ws, k - 2);
}

// ================= PETERS TEST =================
// Peters et al. (2006, JAMA 295:676-680): WLS regression of yi on 1/N; test H₀: slope = 0.
// The intercept estimates the effect in very large studies, so it says nothing about bias.
//
// Weights for 2×2 tables: S·F/N, with S = a+c events and F = b+d non-events in both groups
// together (1/(1/S + 1/F), as in the R package meta). They do not depend on the effect.
// Other data have no event counts and get inverse-variance weights, as in metafor's
// regtest(predictor = "ninv").
//
// N is extracted in priority order: a+b+c+d → n1+n2 → n.
// Studies where N cannot be determined or N < 2, or with S = 0 or F = 0, are skipped.
export function petersTest(studies) {
  const hasTable = s => [s.a, s.b, s.c, s.d].every(isFinite);
  const weight   = s => hasTable(s) ? (s.a + s.c) * (s.b + s.d) / getN(s) : 1 / s.vi;
  // Resolve total N from whatever count fields are present
  function getN(s) {
    if (hasTable(s))
      return s.a + s.b + s.c + s.d;
    if (isFinite(s.n1) && isFinite(s.n2))
      return s.n1 + s.n2;
    if (isFinite(s.n))
      return s.n;
    return NaN;
  }

  const valid = studies.filter(s => {
    if (!isFinite(s.yi) || !isFinite(s.vi) || s.vi <= 0) return false;
    const N = getN(s);
    return isFinite(N) && N >= 2 && weight(s) > 0;
  });

  const k = valid.length;
  if (k < 3) return _tooFew(studies, valid, s => !isFinite(getN(s)) ? "sizes" : hasTable(s) ? tableProblem(s) : getN(s) < 2 ? "tiny" : null);

  const ys = valid.map(s => s.yi);
  const xs = valid.map(s => 1 / getN(s));
  const ws = valid.map(weight);

  const X = xs.map(x => [1, x]);
  const { beta, vcov, rankDeficient } = wls(X, ys, ws);
  if (rankDeficient) return { ..._pubBiasNaN(k - 2, true), same: "total sample size" };

  return _wlsFinish(beta, vcov, ys, xs, ws, k - 2);
}

// ================= DEEKS TEST =================
// Deeks et al. (2005, J Clin Epidemiol 58:882-893): funnel-plot asymmetry
// test for meta-analyses of diagnostic test accuracy (DOR studies).
//
// For each 2×2 table (a,b,c,d), N = a+b+c+d:
//   ESS_i = 4(a+c)(b+d)/N   (effective sample size; a+c with and b+d without the disease)
//   DOR_i = (a·d)/(b·c)     (diagnostic odds ratio)
//
// WLS regression of log(DOR_i) on 1/√ESS_i with weights ESS_i;
// test H₀: slope = 0. The intercept estimates the log DOR in very large studies.
// If any study has a zero cell, 0.5 is added to all cells of all studies to calculate the DOR, as in
// the paper (section 4). ESS uses the observed counts. Studies with ESS = 0 are skipped.
export function deeksTest(studies) {
  const ess = ({ a, b, c, d }) => 4 * (a + c) * (b + d) / (a + b + c + d);
  const valid = studies.filter(s => [s.a, s.b, s.c, s.d].every(x => isFinite(x) && x >= 0) && ess(s) > 0);

  const k = valid.length;
  if (k < 3) return _tooFew(studies, valid, tableProblem);

  const add = valid.some(s => [s.a, s.b, s.c, s.d].includes(0)) ? 0.5 : 0;
  const ys = valid.map(({ a, b, c, d }) => Math.log((a + add) * (d + add) / ((b + add) * (c + add))));
  const ws = valid.map(ess);
  const xs = ws.map(e => 1 / Math.sqrt(e));

  const X = xs.map(x => [1, x]);
  const { beta, vcov, rankDeficient } = wls(X, ys, ws);
  if (rankDeficient) return { ..._pubBiasNaN(k - 2, true), same: "effective sample size" };

  return _wlsFinish(beta, vcov, ys, xs, ws, k - 2);
}

// ================= RÜCKER TEST =================
// Rücker et al. (2008, Stat Med 27:746–763): arcsine-based Egger test for
// binary outcomes. Applies the variance-stabilising arcsine transformation so
// that the effect size and its precision are less correlated than for log-OR,
// reducing the artefactual bias inflated type-I error of the standard Egger test.
//
// For each 2×2 table (a,b,c,d):
//   n1 = a+b,  n2 = c+d
//   p1 = a/n1, p2 = c/n2
//   y_i  = asin(√p1) − asin(√p2)          (arcsine risk difference)
//   se_i = √(1/(4n1) + 1/(4n2))
//   z_i  = y_i / se_i                      (standardised statistic)
//
// OLS regression (weights = 1) of z_i on 1/se_i (precision);
// test H₀: intercept = 0.
// Studies with n1 = 0 or n2 = 0 are skipped (se undefined).
const _arcsineStudies = studies => studies.filter(({ a, b, c, d }) => [a, b, c, d].every(x => isFinite(x) && x >= 0) && a + b > 0 && c + d > 0);
function _arcsineEffects(studies) {
  return studies.map(({ a, b, c, d }) => ({
      y:  Math.asin(Math.sqrt(a / (a + b))) - Math.asin(Math.sqrt(c / (c + d))),
      se: Math.sqrt(1 / (4 * (a + b)) + 1 / (4 * (c + d))),
    }));
}

export function rueckerTest(studies) {
  const used = _arcsineStudies(studies), eff = _arcsineEffects(used);
  const k = eff.length;
  if (k < 3) return _tooFew(studies, used, tableProblem);

  const ys = eff.map(({ y, se }) => y / se);
  const xs = eff.map(({ se }) => 1 / se);

  const X  = xs.map(x => [1, x]);
  const ws = xs.map(() => 1);   // OLS — uniform weights
  const { beta, vcov, rankDeficient } = wls(X, ys, ws);
  if (rankDeficient) return _pubBiasNaN(k - 2, true);

  return _wlsFinish(beta, vcov, ys, xs, ws, k - 2);
}

// ================= RÜCKER TEST WITH τ² =================
// The "AS-Thompson" test of the same paper, which its authors prefer when effects vary between studies:
//   y_i ~ N(α + β·se_i, se_i² + τ²),  weights 1/(se_i² + τ²);  test H₀: β = 0.
// τ² is the moment estimator of Thompson & Sharp (1999), with se_i in the model. The slope β
// corresponds to the intercept of rueckerTest.
// The weights are treated as known, so the SE is not multiplied by the residual SD; t with k − 2 df. The
// paper does not say this, but the authors' R package meta does it (versions 0.9-15 and 9.0-0), and only
// this version is conservative without heterogeneity, as the paper reports. See docs/benchmark-data.md.
export function rueckerTau2Test(studies) {
  const used = _arcsineStudies(studies), eff = _arcsineEffects(used);
  const k = eff.length;
  if (k < 3) return { ..._tooFew(studies, used, tableProblem), tau2: NaN };
  const none = () => ({ ..._pubBiasNaN(k - 2, true), tau2: NaN });

  const ys = eff.map(e => e.y);
  const vs = eff.map(e => e.se ** 2);
  const X  = eff.map(e => [1, e.se]);
  if (wls(X, ys, vs.map(v => 1 / v)).rankDeficient) return none();
  const { tau2 } = tau2_metaReg(ys, vs, X, "DL");
  const { beta, vcov, rankDeficient } = wls(X, ys, vs.map(v => 1 / (v + tau2)));
  if (rankDeficient) return none();
  return { ..._coefTests(beta, vcov, 1, k - 2), tau2 };
}

// ================= FAIL-SAFE N =================
// Rosenthal's (1979) file-drawer number: how many null studies (effect = 0)
// would be needed to push the combined p-value above alpha.
//
//   Nfs = (Σzᵢ / z_α)² − k   where zᵢ = yᵢ/seᵢ (signed)
//
// direction controls sign convention for zᵢ:
//   "positive" (default) — zᵢ = yᵢ/seᵢ; positive effects support the hypothesis
//   "negative"           — zᵢ = −yᵢ/seᵢ; negative effects support the hypothesis
//   "auto"               — sign from FE pooled estimate; sumZ is always ≥ 0
//
// Mixed-direction studies contribute with opposite sign (cancel instead of
// inflate), matching metafor::fsn(). Previous absolute-value formula inflated
// Nfs when some studies ran counter to the dominant direction.
//
// Also computes Orwin's (1983) fail-safe N: studies needed to bring the
// pooled RE below a trivial threshold |effect_trivial|.
//
//   N_orwin = k · (|RE| − |trivial|) / |trivial|   (clamped to 0)
//
// Returns: { rosenthal, orwin, sumZ, z_crit, k }
export function failSafeN(studies, alpha = 0.05, trivial = 0.1, direction = "positive") {
  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 1) return { rosenthal: NaN, orwin: NaN, sumZ: NaN, z_crit: NaN, k: 0 };

  // FE pooled estimate — needed for Orwin and "auto" direction
  const w0 = valid.map(s => 1 / s.vi);
  const W  = sum(w0);
  const FE = valid.reduce((acc, d, i) => acc + w0[i] * d.yi, 0) / W;

  // Sign multiplier: "auto" aligns with FE direction so sumZ ≥ 0
  const signMul = direction === "negative" ? -1
                : direction === "auto"     ? (FE >= 0 ? 1 : -1)
                : 1;  // "positive"

  // Signed z for each study (Rosenthal 1979; matches metafor::fsn)
  const sumZ = valid.reduce((acc, d) => acc + signMul * d.yi / Math.sqrt(d.vi), 0);

  // Critical z for the chosen alpha (one-tailed; for α=0.05, z_crit ≈ 1.6449)
  const z_crit = bisect(mid => (1 - alpha) - normalCDF(mid), 0, 10);

  // Squaring means sign of sumZ does not affect rosenthal — both directions give same N
  // Math.ceil matches metafor::fsn() rounding convention (need whole studies).
  // 1e-9: rounding error must not add a study when the value is a whole number.
  const roundUp   = n => Math.max(0, Math.ceil(n - 1e-9 * Math.max(1, Math.abs(n))));
  const rosenthal = roundUp((sumZ / z_crit) ** 2 - k);

  const orwin     = roundUp(k * (Math.abs(FE) - Math.abs(trivial)) / Math.abs(trivial));

  return { rosenthal, orwin, sumZ, z_crit, k };
}

// ================= HENMI-COPAS METHOD =================
/**
 * Henmi & Copas (2010) confidence interval robust to publication bias.
 *
 * Always uses DL τ² and FE weights (wi = 1/vi), matching metafor::hc().
 * The CI is centred on the FE estimate but accounts for potential small-study
 * bias by integrating over the conditional distribution of Q given the
 * ratio R = (theta_hat - mu) / sqrt(vb).
 *
 * Algorithm: Henmi M & Copas JB (2010). Confidence intervals for random
 *   effects meta-analysis and robustness to publication bias.
 *   Statistics in Medicine, 29(29), 2969–2983.
 *
 * Ported from metafor::hc.rma.uni (original code by Henmi & Copas,
 * modified by Michael Dewey).
 *
 * Returns: { beta, se, ci, tau2, t0, u0, k } or { error }
 */
export function henmiCopas(studies, alpha = 0.05) {
  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 3) return { error: "k < 3" };

  const yi = valid.map(s => s.yi);
  const vi = valid.map(s => s.vi);

  // FE weights (NOT RE weights — metafor hc() uses wi = 1/vi)
  const wi = vi.map(v => 1 / v);
  const W1 = wi.reduce((s, w) => s + w, 0);
  const W2 = wi.reduce((s, w) => s + w * w, 0) / W1;
  const W3 = wi.reduce((s, w) => s + w * w * w, 0) / W1;
  const W4 = wi.reduce((s, w) => s + w * w * w * w, 0) / W1;

  // FE estimate and Q statistic
  const beta = yi.reduce((s, y, i) => s + wi[i] * y, 0) / W1;
  const Q    = yi.reduce((s, y, i) => s + wi[i] * (y - beta) ** 2, 0);

  // DL τ² (always DL in HC, matching metafor)
  const tau2 = Math.max(0, (Q - (k - 1)) / (W1 - W2));

  // Variance of beta under RE model
  const vb  = (tau2 * W2 + 1) / W1;
  const se  = Math.sqrt(vb);

  // Variance/SD of ratio R
  const VR  = 1 + tau2 * W2;
  const SDR = Math.sqrt(VR);

  // Conditional mean of Q given R = r
  const EQ = r =>
    (k - 1) + tau2 * (W1 - W2) +
    tau2 ** 2 * ((1 / VR ** 2) * r * r - 1 / VR) * (W3 - W2 ** 2);

  // Conditional variance of Q given R = r
  const VQ = r => {
    const rsq      = r * r;
    const recipvr2 = 1 / VR ** 2;
    return (
      2 * (k - 1) +
      4 * tau2 * (W1 - W2) +
      2 * tau2 ** 2 * (W1 * W2 - 2 * W3 + W2 ** 2) +
      4 * tau2 ** 2 * (recipvr2 * rsq - 1 / VR) * (W3 - W2 ** 2) +
      4 * tau2 ** 3 * (recipvr2 * rsq - 1 / VR) * (W4 - 2 * W2 * W3 + W2 ** 3) +
      2 * tau2 ** 4 * (recipvr2 - 2 * (1 / VR ** 3) * rsq) * (W3 - W2 ** 2) ** 2
    );
  };

  // Gamma distribution params (shape/scale) as functions of r
  const shapeF = r => { const eq = EQ(r); const vq = VQ(r); return vq > 0 ? eq * eq / vq : NaN; };
  const scaleF = r => { const eq = EQ(r); const vq = VQ(r); return eq > 0 ? vq / eq : NaN; };

  // finv(f) = (W1/W2 − 1)·(f² − 1) + (k − 1)
  const finv = f => (W1 / W2 - 1) * (f * f - 1) + (k - 1);

  // pgamma(q, shape, scale) = regularizedGammaP(shape, q/scale)
  const pgamma = (q, shape, scale) => {
    if (!isFinite(q) || !isFinite(shape) || !isFinite(scale) || shape <= 0 || scale <= 0) {
      return q <= 0 ? 0 : 1;
    }
    if (q <= 0) return 0;
    return regularizedGammaP(shape, q / scale);
  };

  const SQRT2PI = Math.sqrt(2 * Math.PI);
  const dnorm   = x => Math.exp(-0.5 * x * x) / SQRT2PI;

  // Numerical integration ∫ₓ^∞ pgamma(finv(r/x), shape(SDR·r), scale(SDR·r))·φ(r) dr
  // via composite Simpson's rule (N=400 panels) over log r, because the first factor depends on r/x: with
  // even steps in r a small x, from very unequal variances, would get no points where it rises from 0 to 1.
  // dnorm decays to ~0 by r≈7, so truncating at max(1.01·x, 7) is safe for any practical x < 7.
  const integrate = x => {
    const lo = Math.log(x);
    const hi = Math.log(Math.max(1.01 * x, 7));
    const N  = 400; // must be even
    const h  = (hi - lo) / N;
    let sum  = 0;
    for (let i = 0; i <= N; i++) {
      const r      = Math.exp(lo + i * h);
      const rv     = SDR * r;
      const fv     = finv(r / x);
      const pg     = pgamma(fv, shapeF(rv), scaleF(rv));
      const coeff  = (i === 0 || i === N) ? 1 : (i % 2 === 0 ? 2 : 4);
      sum += coeff * pg * dnorm(r) * r;
    }
    return (sum * h) / 3;
  };

  // Solve eqn(t0) = 0  where  eqn(x) = ∫ₓ^∞ (…) dr − α/2
  // Root exists in (0, ∞); bracket: eqn(ε)≈0.5−α/2>0, eqn(large)<0.
  const halfAlpha = alpha / 2;
  const eqn = x => integrate(x) - halfAlpha;

  let lo = 1e-4, hi = 10, vLo = eqn(lo);
  while (vLo < 0 && lo > 1e-30) vLo = eqn(lo /= 10);      // very unequal variances
  const vHi = eqn(hi);
  if (!isFinite(vLo) || !isFinite(vHi) || vLo < 0 || vHi > 0) {
    return { error: "cannot be calculated for these data" };
  }

  let t0 = (lo + hi) / 2;
  for (let iter = 0; iter < BISECTION_ITERS; iter++) {
    t0 = (lo + hi) / 2;
    const fmid = eqn(t0);
    if (Math.abs(fmid) < 1e-12 || (hi - lo) < 1e-14 * hi) break;
    if (fmid > 0) lo = t0; else hi = t0;
  }

  const u0 = SDR * t0;

  return {
    beta,
    se,
    ci:   [beta - u0 * se, beta + u0 * se],
    tau2,
    t0,
    u0,
    k,
  };
}

// ================= TEST OF EXCESS SIGNIFICANCE (TES) =================
/**
 * Ioannidis & Trikalinos (2007) test of excess significance.
 * Tests whether the observed number of statistically significant results (O)
 * exceeds the number expected (E) given the power of the studies.
 *
 * The true effects are taken as N(m.FE, m.tau2), so each study's power is its
 * expected power over that distribution (Stanley et al. 2021). With tau2 = 0 this is
 * the ordinary power at the pooled effect. The mean is the fixed-effect estimate because
 * selective reporting inflates the random-effects one more (Ioannidis 2013).
 * Same as metafor's tes(yi, vi, theta = FE estimate, tau2 = tau2, test = "exact");
 * tes(model) would use the random-effects estimate.
 *
 * Studies count as significant at two-tailed α = 0.05, in either direction.
 *
 * @param {{ yi: number, vi: number, label?: string }[]} studies
 * @param {{ FE: number, tau2: number }}                  m   — fitted meta object
 * @returns {{ O: number, E: number, chi2: number, p: number, k: number,
 *             theta: number, tau2: number, powers: number[], sig: boolean[] }}
 *   p is exact and one-sided (O > E). chi2 (1 df) is Pearson's statistic from the
 *   paper; it is not shown in the app, only compared with metafor and published results.
 *   All NaN for Mantel-Haenszel and Peto results, which have no τ².
 */
export function tesTest(studies, m) {
  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 2 || !m || !isFinite(m.FE) || !isFinite(m.tau2))
    return { O: NaN, E: NaN, chi2: NaN, p: NaN, k, theta: NaN, tau2: NaN, powers: [], sig: [] };

  const theta = m.FE, tau2 = m.tau2;
  const z025  = normalQuantile(0.975);   // ≈ 1.959964

  // yi ~ N(θ, vi + τ²), significant when |yi| ≥ z·SEi. This is the closed form of
  // the power averaged over N(θ, τ²).
  const powers = valid.map(s => {
    const crit = z025 * Math.sqrt(s.vi), sd = Math.sqrt(s.vi + tau2);
    return normalCDF((theta - crit) / sd) + normalCDF((-crit - theta) / sd);
  });
  const sig = valid.map(s => Math.abs(s.yi) >= z025 * Math.sqrt(s.vi));
  const O   = sig.filter(Boolean).length;
  const E   = sum(powers);

  // Exact distribution of the number of significant studies, adding one study at a time.
  let dist = [1];
  for (const pw of powers) {
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((q, j) => { next[j] += q * (1 - pw); next[j + 1] += q * pw; });
    dist = next;
  }
  const p = O === 0 ? 1 : Math.min(1, sum(dist.slice(O)));

  const Var  = E * (1 - E / k);
  const chi2 = Var > 0 ? (O - E) ** 2 / Var : NaN;

  return { O, E, chi2, p, k, theta, tau2, powers, sig };
}

// ================= WAAP-WLS =================
/**
 * Weighted Average of Adequately Powered studies, WAAP-WLS (Stanley, Doucouliagos & Ioannidis 2017).
 *
 *  1. Unrestricted WLS over all valid studies (weights 1/vi) → μ̂_WLS.
 *  2. Keep studies with a two-tailed power ≥ 0.80 to detect |μ̂_WLS| at α = 0.05
 *     (SE ≤ |μ̂_WLS| / 2.80).
 *  3. WAAP = unrestricted WLS on those studies. With fewer than 2 of them, fall back to
 *     the estimate from all studies.
 *
 * "Unrestricted": the estimate equals the fixed-effect one, but its SE is multiplied by
 * √(Q/(k−1)) of the studies used, and inference uses t with k−1 df. This is the regression
 * of yi/SEi on 1/SEi without intercept.
 *
 * All estimates remain on the analysis scale (log scale for OR/RR/etc.);
 * call profile.transform() in the UI layer for display.
 *
 * @param {{ yi: number, vi: number }[]} studies
 * @param {number} [alpha=0.05]  for the confidence interval; the power rule always uses 0.05
 * @returns {{ estimate, se, ci, t, df, p, k, kAdequate, wlsEstimate, fallback }}
 */
export function waapWls(studies, alpha = 0.05) {
  const valid = validStudies(studies);
  const k     = valid.length;
  if (k < 1) return { estimate: NaN, se: NaN, ci: [NaN, NaN], t: NaN, df: NaN, p: NaN,
                      k, kAdequate: 0, wlsEstimate: NaN, fallback: false };

  const wls0 = d => d.reduce((s, x) => s + x.yi / x.vi, 0) / d.reduce((s, x) => s + 1 / x.vi, 0);
  const wlsEst = wls0(valid);

  const z025 = normalQuantile(0.975);
  const adequate = valid.filter(d => {
    const ncp = Math.abs(wlsEst) / Math.sqrt(d.vi);
    return normalCDF(ncp - z025) + normalCDF(-z025 - ncp) >= 0.80;
  });

  const kAdequate = adequate.length;
  const fallback  = kAdequate < 2;
  const used      = fallback ? valid : adequate;

  const estimate = wls0(used);
  const df = used.length - 1;
  const Q  = withoutNoise(used.reduce((s, d) => s + (d.yi - estimate) ** 2 / d.vi, 0));
  const se = df > 0 ? Math.sqrt(Q / df / used.reduce((s, d) => s + 1 / d.vi, 0)) : NaN;
  const t  = estimate / se;
  const p  = df > 0 ? 2 * tCDF(-Math.abs(t), df) : NaN;
  const h  = df > 0 ? tCritical(df, alpha) * se : NaN;

  return { estimate, se, ci: [estimate - h, estimate + h], t, df, p, k, kAdequate, wlsEstimate: wlsEst, fallback };
}
