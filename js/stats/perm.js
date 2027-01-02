// =============================================================================
// perm.js — Permutation test for meta-regression
// =============================================================================
// Builds the null distribution of QM (omnibus moderator Wald statistic) by
// permuting design matrix rows (moderator assignment) with yi/vi fixed, then
// re-estimating tau2 for each permutation.  Matches metafor permutest.rma.uni().
//
// Exports
// -------
//   permTestSync(params) → PermResult | { error: string }
//   permPval(dist, observed), permModPval(result, m, observed) → p-values, for the screen and both reports
//   mulberry32(seed) → function that gives random numbers in [0, 1); also for the ranks in network.js
//
//   params: {
//     yi:       number[]   — effect sizes (k)
//     vi:       number[]   — variances (k)
//     Xf:       number[][] — design matrix k×p (includes intercept col)
//     QM_obs:   number     — observed omnibus QM (inserted at dist[0])
//     tau2:     number     — observed tau2 (unused; re-estimated per perm)
//     nPerm:    number     — permutations (default 999, includes observed)
//     seed:     number     — PRNG seed (default 12345)
//     method:   string     — tau2 method ("REML"|"DL"|"PM"|"ML"|"HS"|"HE")
//     modTests: { colIdxs: number[] }[]
//     test:     string     — "z" (default): QM is χ². "t": F = QM/df. "KH": F = QM/(s²·df), with
//                            s² re-estimated for every permutation, as in metafor. QM_obs must
//                            be the same statistic (metaRegression() returns it).
//   }
//
//   PermResult: {
//     QM_dist:    Float64Array(nPerm)       — dist[0] = QM_obs
//     modQM_dist: Float64Array(nPerm*nMods)
//     nPerm:      number
//     nMods:      number
//   }
//
// p-value: the share of QM_dist that is at least QM_obs, see permPval()
//
// Dependencies: matInverse, wls from analysis.js
// =============================================================================

import { matInverse, wlsCholesky } from "../core/linalg.js";
import { chiSquareQuantile, fromTypical, withoutNoise } from "../core/utils.js";
import { tau2Core_DL, tau2Core_HS, tau2Core_HE, tau2Core_REML, tau2Core_ML, tau2Core_PM, tau2Core_SJ, tau2Core_GENQ } from "./tau2.js";

// ---------------------------------------------------------------------------
// Mulberry32 PRNG (same as gosh.js / perm.worker.js)
// ---------------------------------------------------------------------------
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Fisher-Yates shuffle of an integer index array (in-place).
// ---------------------------------------------------------------------------
function fisherYates(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (rand() * (i + 1)) | 0;
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
}

// ---------------------------------------------------------------------------
// Helper: extract square sub-block for given row/col indices.
// ---------------------------------------------------------------------------
function subMatrix(A, idxs) {
  return idxs.map(r => idxs.map(c => A[r][c]));
}

// ---------------------------------------------------------------------------
// Helper: quadratic form v' A v for array-of-arrays A and array v.
// ---------------------------------------------------------------------------
function quadForm(A, v) {
  const n = v.length;
  let result = 0.0;
  for (let r = 0; r < n; r++) {
    let Avr = 0.0;
    for (let c = 0; c < n; c++) Avr += A[r][c] * v[c];
    result += v[r] * Avr;
  }
  return result;
}

// ---------------------------------------------------------------------------
// χ² of the combinations `rows` of the coefficients; NaN if there are none.
// ---------------------------------------------------------------------------
function modQM(rows, beta, V) {
  if (!rows.length) return NaN;
  const times = (row, v) => row.reduce((s, x, j) => s + x * v[j], 0);
  const half = rows.map(row => V.map(v => times(row, v)));
  const Vinv = matInverse(half.map(h => rows.map(row => times(row, h))));
  return Vinv === null ? NaN : quadForm(Vinv, rows.map(row => times(row, beta)));
}

// 1 − leverage. exact: free of wlsCholesky(), more exact for studies with nearly all the weight; their residuals are put in e
function free(h, e, exact = []) {
  const f = h.map(hi => 1 - hi);
  for (const [i, x, residual] of exact) { f[i] = x; e[i] = residual; }
  return f;
}

// ---------------------------------------------------------------------------
// Build FE fitFn0 for tau2Core_DL / tau2Core_HS: FE-weighted WLS residuals.
// ---------------------------------------------------------------------------
function buildFeFit0(X, yi, vi) {
  return function () {
    const w0 = vi.map(v => 1 / v);
    const { beta, vcov: V, rankDeficient: rd, free: exact } = wlsCholesky(X, yi, w0);
    if (rd) return null;
    const e = yi.map((y, i) => y - X[i].reduce((a, xi, j) => a + xi * beta[j], 0));
    const h = vi.map((v, i) => (1 / v) * quadForm(V, X[i]));
    const W = w0.reduce((s, wi) => s + wi, 0);
    return { e, h, free: free(h, e, exact), W };
  };
}

// ---------------------------------------------------------------------------
// Build RE fitFn for tau2Core_REML / tau2Core_ML / tau2Core_PM: RE-weighted WLS residuals.
// ---------------------------------------------------------------------------
function buildReFitFn(X, yi, vi) {
  return function (tau2) {
    const w = vi.map(v => 1 / (v + tau2));
    const { beta, vcov: V, rankDeficient: rd, free: exact, logDetV } = wlsCholesky(X, yi, w);
    if (rd) return null;
    const e = yi.map((y, i) => y - X[i].reduce((a, xi, j) => a + xi * beta[j], 0));
    const h = w.map((wi, i) => wi * quadForm(V, X[i]));
    const W = w.reduce((s, wi) => s + wi, 0);
    return { e, h, free: free(h, e, exact), W, vcov: V, logDetV };
  };
}

// ---------------------------------------------------------------------------
// Dispatch tau2 estimation by method name.
// Delegates to tau2Core_* (tau2.js); fitFns built from the X matrix.
// Same estimators as tau2_metaReg, except that GENQM uses PMM: solving GENQM for
// every permutation is too slow, and both are median-unbiased.
// ---------------------------------------------------------------------------
function estimateTau2(X, yi, vi, method) {
  const k = yi.length, p = X[0].length, df = k - p;
  if (df <= 0) return 0;
  const feFit0  = buildFeFit0(X, yi, vi);
  const reFitFn = buildReFitFn(X, yi, vi);
  if (method === 'REML' || method === 'EBLUP') return tau2Core_REML(vi, reFitFn, tau2Core_DL(vi, feFit0, df)).tau2;
  if (method === 'ML')   return tau2Core_ML  (vi, reFitFn, tau2Core_DL(vi, feFit0, df)).tau2;
  if (method === 'PM' || method === 'EB' || method === 'DLIT')
    return tau2Core_PM(vi, reFitFn, df, 0).tau2;
  if (method === 'PMM' || method === 'GENQM')
    return tau2Core_PM(vi, reFitFn, chiSquareQuantile(0.5, df), 0).tau2;
  if (method === 'HS')   return tau2Core_HS  (vi, feFit0, df);
  if (method === 'HSk')  return tau2Core_HS  (vi, feFit0, df, true);
  if (method === 'SJ')   return tau2Core_SJ  (vi, yi, reFitFn, df).tau2;
  if (method === 'SQGENQ') {
    const a = vi.map(v => Math.sqrt(1 / v));
    return tau2Core_GENQ(vi, a, buildReFitFn(X, yi, vi.map(Math.sqrt))(0));
  }
  if (method === 'HE') {
    return tau2Core_HE(vi, () => buildReFitFn(X, yi, vi.map(() => 1))(0), df);
  }
  return tau2Core_DL(vi, feFit0, df);  // DL, and GENQ with weights 1/v
}

const NO_QM = 'The regression has no test of its moderators, so there is nothing to compare the permutations with';

// ---------------------------------------------------------------------------
// permTestSync — synchronous permutation test (Worker fallback).
// ---------------------------------------------------------------------------
export function permTestSync(params) {
  const {
    vi, Xf: X,
    QM_obs,
    nPerm  = 999,
    seed   = 12345, // fixed seed — reproducible results; not exposed in UI
    method = 'REML',
    modTests = [],
    test = 'z',
  } = params;
  // For each moderator the combinations of coefficients that are tested, as rows of factors. By default its own coefficients; permutationDesign() in
  // regression.js gives others, with an X of uncorrelated columns
  const modRows = params.modRows ?? modTests.map(({ colIdxs }) => (colIdxs ?? []).map(j => X[0].map((_, c) => +(c === j))));

  const yi = fromTypical(params.yi);      // only slopes are tested
  const k = yi.length;
  const p = X[0].length;
  const pm1 = p - 1;

  if (k < 2 || p < 2)
    return { error: `Permutation test requires k ≥ 2 and p ≥ 2 (got k=${k}, p=${p})` };
  if (!isFinite(QM_obs))
    return { error: NO_QM };
  if (method === 'GLMM')          // not an estimator of τ²: estimateTau2 would fall back to DL
    return { error: 'The permutation test is not available with a GLMM' };

  const omniIdxs = Array.from({ length: pm1 }, (_, j) => j + 1);
  const nMods = modTests.length;
  const QM_dist    = new Float64Array(nPerm);
  const modQM_dist = nMods > 0 ? new Float64Array(nPerm * nMods) : new Float64Array(0);

  // Divisor that turns the χ² of `df` coefficients into the statistic of the chosen test. 0 with KH if the model fits a permutation exactly: F = ∞
  const divisor = (X_, w, beta, df) => {
    if (test === 'z') return 1;
    if (test !== 'KH') return df;
    let rss = 0;
    for (let i = 0; i < k; i++) {
      let e = yi[i];
      for (let j = 0; j < p; j++) e -= X_[i][j] * beta[j];
      rss += w[i] * e * e;
    }
    return df * withoutNoise(rss) / (k - p);
  };

  // Position 0: observed
  QM_dist[0] = QM_obs;

  // Compute observed per-moderator QM from original X
  if (nMods > 0) {
    const tau2_obs = estimateTau2(X, yi, vi, method);
    const w_obs = vi.map(v => 1 / (v + tau2_obs));
    const { beta: b0, vcov: V0, rankDeficient: rd0 } = wlsCholesky(X, yi, w_obs);
    if (!rd0) {
      for (let m = 0; m < nMods; m++) modQM_dist[m] = modQM(modRows[m], b0, V0) / divisor(X, w_obs, b0, modRows[m].length);
    }
  }

  if (nPerm <= 1) return { QM_dist, modQM_dist, nPerm, nMods };

  const rand = mulberry32(seed);
  const permIdx = Array.from({ length: k }, (_, i) => i);

  for (let perm = 1; perm < nPerm; perm++) {
    // Shuffle row indices
    fisherYates(permIdx, rand);

    // Build permuted X: intercept fixed at 1, non-intercept columns permuted
    const X_perm = X.map((_, i) => {
      const srcRow = X[permIdx[i]];
      return [1, ...srcRow.slice(1)];
    });

    // Re-estimate tau2
    const tau2_p = estimateTau2(X_perm, yi, vi, method);
    const w_p = vi.map(v => 1 / (v + tau2_p));
    const { beta, vcov: V, rankDeficient: rd } = wlsCholesky(X_perm, yi, w_p);

    if (rd) {
      QM_dist[perm] = NaN;
      for (let m = 0; m < nMods; m++) modQM_dist[perm * nMods + m] = NaN;
      continue;
    }

    // Omnibus QM
    if (pm1 > 0) {
      const V22 = subMatrix(V, omniIdxs);
      const V22inv = matInverse(V22);
      if (V22inv !== null) {
        const bMod = omniIdxs.map(j => beta[j]);
        QM_dist[perm] = quadForm(V22inv, bMod) / divisor(X_perm, w_p, beta, pm1);
      } else {
        QM_dist[perm] = NaN;
      }
    }

    // Per-moderator QM
    for (let m = 0; m < nMods; m++) modQM_dist[perm * nMods + m] = modQM(modRows[m], beta, V) / divisor(X_perm, w_p, beta, modRows[m].length);
  }

  return { QM_dist, modQM_dist, nPerm, nMods };
}

// ---------------------------------------------------------------------------
// permPval — the p-value of a permutation test, as in metafor's permutest(): #{dist ≥ observed − PERM_TOL} / number of values.
// dist[0] is the observed order, so p is at least 1/N and nothing is added. A statistic that is equal apart from rounding error counts as equal: with two
// equal groups, for example, every division of the studies occurs twice. Left out is an order without a statistic: NaN, or ∞ (an
// exact fit with Knapp-Hartung, for which metafor gives none).
// ---------------------------------------------------------------------------
const PERM_TOL = Math.sqrt(Number.EPSILON);          // 1.5e-8, metafor's comptol. Absolute, as there

export function permPval(dist, observed) {
  if (!isFinite(observed)) return NaN;
  let n = 0, atLeast = 0;
  for (const x of dist) {
    if (!Number.isFinite(x)) continue;
    n++;
    if (x >= observed - PERM_TOL) atLeast++;
  }
  return atLeast / n;
}

// The same for moderator m. The observed statistic takes its place in the distribution, as QM_obs does in QM_dist
export function permModPval({ modQM_dist, nPerm, nMods }, m, observed) {
  const dist = Float64Array.from({ length: nPerm }, (_, i) => modQM_dist[i * nMods + m]);
  dist[0] = observed;
  return permPval(dist, observed);
}
