// =============================================================================
// robust.js — Cluster-robust (sandwich) variance estimation
// =============================================================================
// Exports
// -------
//   sandwichVar(X, w, residuals, clusterIds)
//     CR1 sandwich variance matrix for a WLS estimator.
//     Returns { V_rob, SE_rob, df, C, B, allSingletons } or { error }.
//
//   robustWlsResult(X, w, y, beta, clusterIds, alpha)
//     Post-processes a WLS fit with cluster-robust SEs via sandwichVar.
//     Returns { robustSE, robustZ, robustP, robustCi, df, C, allSingletons } or { error }.
//
//   robustMeta(studies, method, ciMethod, alpha)
//     Wraps meta() and appends cluster-robust pooled-estimate SE/CI.
//     Returns meta() result extended with robustSE, robustCiLow, robustCiHigh,
//     robustStat, robustPval, robustDf, clustersUsed, isClustered, allSingletons.
//     Falls back to plain meta() when no cluster IDs present.
//
// Dependencies
// ------------
//   linalg.js  — matInverse
//   utils.js   — tCritical, tCDF
//   constants.js — MIN_VAR
//   analysis.js  — meta  (circular import: robust → analysis → robust via re-export;
//                  safe because meta is only called inside robustMeta's function body,
//                  never at module initialisation time)
// =============================================================================

import { matInverse } from "../core/linalg.js";
import { tCritical, tCDF } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";
// Circular import — safe: meta() only called inside robustMeta function body.
import { meta, resolveClusterIds } from "./analysis.js";


// ================= SANDWICH (CLUSTER-ROBUST) VARIANCE ESTIMATOR =================
// Computes the cluster-robust (sandwich) variance matrix for a WLS estimator.
//
// Parameters
// ----------
//   X          — k×p design matrix (array of k p-vectors)
//   w          — k-vector of weights w_i
//   residuals  — k-vector of residuals ê_i = y_i − x_i'β̂
//   clusterIds — k-vector of cluster identifiers (strings/numbers).
//                Rows with null/undefined/empty string are treated as singletons.
//
// Returns
// -------
//   { V_rob, SE_rob, V_model, scores, df, C, B, allSingletons }  on success
//   { error }  when C < 2 or C ≤ p
//
//   V_rob       — p×p robust variance matrix (array of p p-vectors)
//   SE_rob      — p-vector of robust SEs (sqrt of diagonal of V_rob)
//   V_model     — A = (X'WX)⁻¹, the variance under the model
//   scores      — g_c of each cluster, so that B = Σ_c g_c g_c'
//   df          — C − p  (degrees of freedom for small-sample t CI)
//   C           — number of clusters
//   B           — p×p meat matrix
//   allSingletons — true if every cluster contains exactly one study
//
// Small-sample correction: V_rob is multiplied by C/(C−p), as in metafor::robust().
export function sandwichVar(X, w, residuals, clusterIds) {
  const k = residuals.length;
  const p = X[0].length;

  // clusterIds is a pre-resolved string[] from resolveClusterIds(); the
  // null-fallback handles direct external calls (each row becomes a singleton).
  const ids = clusterIds ?? Array.from({ length: k }, (_, i) => `__s${i}`);

  // Group row indices by cluster
  const clusterMap = new Map();
  for (let i = 0; i < k; i++) {
    const id = ids[i];
    if (!clusterMap.has(id)) clusterMap.set(id, []);
    clusterMap.get(id).push(i);
  }
  const C = clusterMap.size;
  const allSingletons = [...clusterMap.values()].every(rows => rows.length === 1);

  if (C < 2)  return { error: "Need at least 2 clusters for robust SE." };
  if (C <= p) return { error: `Fewer clusters (C=${C}) than parameters (p=${p}); robust SE not available.` };

  // A = (X'WX)^{-1}
  const XtWX = Array.from({ length: p }, () => Array(p).fill(0));
  for (let i = 0; i < k; i++) {
    const wi = w[i];
    for (let j = 0; j < p; j++) {
      for (let l = j; l < p; l++) {
        const v = wi * X[i][j] * X[i][l];
        XtWX[j][l] += v;
        if (l !== j) XtWX[l][j] += v;
      }
    }
  }
  const A = matInverse(XtWX);
  if (A === null) return { error: "Design matrix is singular; robust SE not available." };

  // Small-sample correction C / (C − p), as in metafor::robust(). clubSandwich's CR1 uses
  // C / (C − 1), which is the same for a pooled mean (p = 1).
  const cr1 = C / (C - p);

  // Meat B = Σ_c g_c g_c'   where g_c = Σ_{i∈c} w_i X[i] ê_i   (p-vector)
  const B = Array.from({ length: p }, () => Array(p).fill(0)), scores = [];
  for (const clRows of clusterMap.values()) {
    const g = Array(p).fill(0);
    for (const i of clRows) {
      const wiei = w[i] * residuals[i];
      for (let j = 0; j < p; j++) g[j] += X[i][j] * wiei;
    }
    scores.push(g);
    for (let j = 0; j < p; j++) {
      for (let l = 0; l < p; l++) B[j][l] += g[j] * g[l];
    }
  }

  // V_rob = cr1 · A B A   (A is symmetric)
  // First compute AB, then V_rob[j][l] = cr1 · Σ_m AB[j][m] · A[l][m]
  const AB = Array.from({ length: p }, () => Array(p).fill(0));
  for (let j = 0; j < p; j++)
    for (let l = 0; l < p; l++)
      for (let m = 0; m < p; m++) AB[j][l] += A[j][m] * B[m][l];

  const V_rob = Array.from({ length: p }, () => Array(p).fill(0));
  for (let j = 0; j < p; j++)
    for (let l = 0; l < p; l++) {
      let v = 0;
      for (let m = 0; m < p; m++) v += AB[j][m] * A[l][m];
      V_rob[j][l] = cr1 * v;
    }

  const SE_rob = Array.from({ length: p }, (_, j) => Math.sqrt(Math.max(0, V_rob[j][j])));

  return { V_rob, SE_rob, V_model: A, scores, df: C - p, C, B, allSingletons };
}

// A coefficient that rests on studies without residuals, such as the intercept when the reference category has one study, has a robust variance of 0 plus a
// rounding error: it cannot be determined, and a test would give p < .001. As in metafor's robust(), it is then NaN: below 100 times the machine epsilon,
// but relative to the variance under the model, so that the units do not matter. Used by robustWlsResult(), robustMeta() and rvePooled().
// The SE of Σⱼ row[j]·βⱼ, from A = (X'WX)⁻¹, the scores g_c of the clusters and the small-sample factor, such as C/(C−p). As a sum of squares over the
// clusters, factor · Σ_c (row·A·g_c)², because row·V_rob·row' loses digits when it is nearly 0.
export function robustSEof(V_model, scores, factor, row) {
  const times = (a, b) => a.reduce((s, x, j) => s + x * b[j], 0), weights = V_model.map(a => times(a, row));
  const robust = factor * scores.reduce((s, g) => s + times(weights, g) ** 2, 0);
  return robust > 100 * Number.EPSILON * times(weights, row) ? Math.sqrt(robust) : NaN;
}

// ================= CLUSTER-ROBUST WLS POST-PROCESSOR =================
// Given a WLS fit (X, w, y, beta), computes cluster-robust SEs and returns
// robust inference alongside the model-based fit.
//
// Parameters
// ----------
//   X          — k×p design matrix (same as passed to wls())
//   w          — k-vector of weights (same as passed to wls())
//   y          — k-vector of response values
//   beta       — p-vector of fitted coefficients from wls()
//   clusterIds — k-vector of cluster IDs; rows with null/empty are singletons
//   alpha      — for the intervals (default 0.05). Tests and intervals use t with C−p df.
//   back       — matrix; the results are then for the coefficients back·beta (metaRegression() fits
//                with uncorrelated columns)
//
// Returns
// -------
//   { robustSE, robustZ, robustP, robustCi, df, C, allSingletons }  on success
//   { error }  if sandwichVar returns an error
export function robustWlsResult(X, w, y, beta, clusterIds, alpha = 0.05, back = null) {
  const k = y.length;
  const residuals = y.map((yi, i) => yi - X[i].reduce((acc, xij, j) => acc + xij * beta[j], 0));

  const rob = sandwichVar(X, w, residuals, clusterIds);
  if (rob.error) return { error: rob.error };

  const crit = tCritical(rob.df, alpha);
  const robustSE = (back ?? beta.map((_, i) => beta.map((_, j) => i === j ? 1 : 0))).map(row => robustSEof(rob.V_model, rob.scores, rob.C / rob.df, row));
  if (back) beta = back.map(row => row.reduce((s, x, j) => s + x * beta[j], 0));
  const robustZ  = beta.map((b, j) => b / robustSE[j]);
  const robustP  = robustZ.map(t => 2 * tCDF(-Math.abs(t), rob.df));
  const robustCi = beta.map((b, j) => [b - crit * robustSE[j], b + crit * robustSE[j]]);

  return {
    robustSE, robustZ, robustP, robustCi,
    df: rob.df, C: rob.C, allSingletons: rob.allSingletons,
  };
}

// ================= CLUSTER-ROBUST POOLED-ESTIMATE WRAPPER =================
// Wraps meta() and appends a cluster-robust SE and CI for the pooled estimate.
// Cluster IDs are read from study.cluster on each study object.
//
// Parameters
// ----------
//   studies   — array of study objects (must have yi, vi, and optionally cluster)
//   method    — τ² estimator string, forwarded to meta()
//   ciMethod  — CI method string, forwarded to meta()
//
// Returns
// -------
//   meta() result extended with:
//     robustSE, robustCiLow, robustCiHigh, robustStat, robustPval,
//     robustDf, clustersUsed, isClustered, allSingletons
//   Falls back to plain meta() result when no studies carry a cluster ID.
//   Adds robustError when sandwichVar fails (robust fields are then absent).
export function robustMeta(studies, method, ciMethod, alpha = 0.05) {
  const m = meta(studies, method, ciMethod, alpha);

  if (!studies.some(s => s.cluster?.trim())) return m;
  const clusterIds = resolveClusterIds(studies);

  const k = studies.length;
  const X = Array.from({ length: k }, () => [1]);
  const w = studies.map(s => 1 / Math.max(s.vi + m.tau2, MIN_VAR));
  const residuals = studies.map(s => s.yi - m.RE);

  const rob = sandwichVar(X, w, residuals, clusterIds);
  if (rob.error) return { ...m, robustError: rob.error };

  const robSE = robustSEof(rob.V_model, rob.scores, rob.C / rob.df, [1]);
  const crit  = tCritical(rob.df, alpha);
  const robStat = m.RE / robSE;
  const robPval = 2 * tCDF(-Math.abs(robStat), rob.df);

  return {
    ...m,
    robustSE:     robSE,
    robustCiLow:  m.RE - crit * robSE,
    robustCiHigh: m.RE + crit * robSE,
    robustStat:   robStat,
    robustPval:   robPval,
    robustDf:     rob.df,
    clustersUsed: rob.C,
    isClustered:  true,
    allSingletons: rob.allSingletons,
  };
}
