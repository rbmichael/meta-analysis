// =============================================================================
// robust.js — Cluster-robust (sandwich) variance estimation
// =============================================================================
// Exports
// -------
//   clusterRobust(X, w, y, beta, clusterIds, { back, correction })
//     The parts of the robust variance of a WLS fit, for each cluster; or { error }.
//   robustOf(fit, row)
//     From these: { se, df, undetermined } of any combination of the coefficients.
//
//   robustWlsResult(X, w, y, beta, clusterIds, { alpha, back, correction })
//     Robust SE, df, test and interval of each coefficient of a WLS fit.
//
//   robustMeta(studies, method, ciMethod, alpha, correction)
//     Wraps meta() and appends the same for the pooled estimate.
//     Falls back to plain meta() when no cluster IDs present.
//
// Used by all analyses with cluster IDs: the pooled estimate, metaRegression(), rvePooled(), eggerTest() and fatPetTest().
//
// The two corrections
// -------------------
//   "CR1"  the variance times C/(C − p), and t with C − p df: the default of metafor's robust()
//   "CR2"  bias-reduced linearization with Satterthwaite df: Tipton (2015), Tipton & Pustejovsky (2015); clubSandwich, robust(clubSandwich = TRUE)
//
// Dependencies
// ------------
//   linalg.js          — symmetricEigen, jacobiEigen
//   glmm-regression.js — uncorrelated
//   utils.js           — tCritical, tCDF
//   constants.js       — MIN_VAR
//   analysis.js        — meta  (circular import: robust → analysis → robust via re-export;
//                        safe because meta is only called inside robustMeta's function body,
//                        never at module initialisation time)
// =============================================================================

import { symmetricEigen, jacobiEigen } from "../core/linalg.js";
import { uncorrelated } from "./glmm-regression.js";
import { tCritical, tCDF } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";
// Circular import — safe: meta() only called inside robustMeta function body.
import { meta, resolveClusterIds } from "./analysis.js";

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
// A′B, for matrices given as arrays of rows
const cross = (A, B) => A[0].map((_, i) => B[0].map((_, j) => { let s = 0; for (let r = 0; r < A.length; r++) s += A[r][i] * B[r][j]; return s; }));

// ================= THE ROBUST VARIANCE, PER CLUSTER =================
// Everything is in columns that are uncorrelated with the weights in them: U = W^½·X·T, U′U = I, so that (X′WX)⁻¹ = T·T′. A combination l′β of the coefficients is then
// u′γ with u = T′l, its variance under the model is u′u, and rounding errors do not depend on the units or the zero point of a moderator.
// Θ = W⁻¹, the variances of the working model; r = W^½·(y − Xβ), the residuals; c a cluster.
//
//   CR1: V(l′β) = C/(C − p) · Σ_c (u′s_c)²  with the score s_c = U_c′r_c, and C − p df
//   CR2: V(l′β) = Σ_c (u′s_c)²              with s_c = G_c′r_c. In the notation of Tipton & Pustejovsky (2015, eq. 4) the adjustment matrix is
//          A_c = D·B^(−½)·D,  B = D(Θ_c − X_c M X_c′)D = Θ_c(I − U_cU_c′)Θ_c,  D = Θ_c^½
//        with the symmetric root of the pseudo-inverse, which makes G_c = Θ_c·B^(−½)·U_c. B has as many eigenvalues 0 as U_c′U_c has eigenvalues 1, and only that many
//        are left out. Not all those below some limit: a study far more precise than others in its cluster also has a small one, about its variance squared, and without it the SE is
//        that of the other studies, hundreds of times too small.
//        Not the shorter (I − U_c′U_c)^(−½), which is p × p: it is another root if the variances within a cluster differ, and up to 3% off.
//        df (eqs. 5 and 8), from the expected value and the variance of V(l′β) under the working model:
//          (tr P)² / Σ_cd P_cd²,  P_cd = [c = d]·u′G_c′G_c u − (H_c′u)′(H_d′u),  H_c = G_c′U_c
//        On the diagonal this is u′K_c u with K_c = U_c′·Π·U_c, Π the projection on the eigenvectors that are kept: without cancellation of digits.
//
// l′β is not determined if there is a cluster without which it cannot be estimated any more: a category that occurs in one cluster, but also a line through two clusters.
// The residuals of that cluster do not show how uncertain l′β is, and the robust variance leaves that out. Only cluster c determines the eigenvectors a of
// U_c′U_c with an eigenvalue of at least 1 − 1e-10 (`alone`). Not determined if Σ(u′a)² > 1e-6·u′u. For both corrections. R gives a number here that is far too small.
//
// X          — k×p design matrix (array of k p-vectors)
// w, y, beta — weights, effects and coefficients of the WLS fit
// clusterIds — k strings, see resolveClusterIds()
// back       — matrix: the coefficients to report are back·beta (metaRegression() fits with uncorrelated columns). Default: beta itself
// correction — "CR1" (default) or "CR2"
//
// Returns { error } if C < 2 or C ≤ p, or plain data for robustOf() and tests of several coefficients:
//   C, p, correction, back, T, alone, allSingletons (each cluster has one study)
//   clusters — for each cluster { score: s_c }, and with CR2 also K: K_c and H: H_c (p×p)
export function clusterRobust(X, w, y, beta, clusterIds, { back = null, correction = "CR1" } = {}) {
  const k = X.length, p = X[0].length, rowsOf = new Map();
  clusterIds.forEach((id, i) => { if (rowsOf.has(id)) rowsOf.get(id).push(i); else rowsOf.set(id, [i]); });
  const C = rowsOf.size;
  if (C < 2)  return { error: "Need at least 2 clusters for robust SE." };
  if (C <= p) return { error: `Fewer clusters (C=${C}) than parameters (p=${p}); robust SE not available.` };

  const root = w.map(Math.sqrt), basis = uncorrelated(X.map((x, i) => x.map(v => root[i] * v)));
  if (!basis) return { error: "Design matrix is singular; robust SE not available." };
  const U = basis.Z.map(z => z.map(v => v / Math.sqrt(k))), T = basis.back.map(t => t.map(v => v / Math.sqrt(k)));       // Z′Z = k·I
  const r = y.map((yi, i) => root[i] * (yi - dot(X[i], beta)));

  const alone = [], clusters = [...rowsOf.values()].map(rows => {
    const before = alone.length;
    const Uc = rows.map(i => U[i]), rc = rows.map(i => [r[i]]), own = cross(Uc, Uc);
    if (own.reduce((s, row, j) => s + row[j], 0) >= DETERMINED) {
      const { values, vectors } = symmetricEigen(own);
      vectors.forEach((a, j) => { if (values[j] >= DETERMINED) alone.push(Array.from(a)); });
    }
    if (correction === "CR1") return { score: cross(Uc, rc).map(([s]) => s) };

    const variances = rows.map(i => 1 / w[i]), most = Math.max(...variances), theta = variances.map(v => v / most);
    const B = Uc.map((a, i) => Uc.map((b, j) => theta[i] * ((i === j) - dot(a, b)) * theta[j])), none = alone.slice(before).map(a => Uc.map(x => dot(x, a)));
    // An eigenvector v of B has the eigenvalue 0 if Θ_c·v is a combination of the U_c·a (`none`, orthonormal)
    const share = v => { const x = v.map((vi, i) => theta[i] * vi); return none.reduce((s, n) => s + dot(x, n) ** 2, 0) / dot(x, x); };
    const keep = ({ values, vectors }) => vectors.map((v, e) => [v, values[e], none.length && share(v)]).sort((a, b) => b[2] - a[2]).slice(none.length).sort((a, b) => a[1] - b[1]);
    let kept = keep(symmetricEigen(B));
    if (kept.length && !(kept[0][1] > 1e-9 * kept.at(-1)[1])) kept = keep(jacobiEigen(B));          // the error of symmetricEigen() is 1e-16 of the largest
    // If rounding still left nothing of the eigenvalue of v, U_c′Θ_c·v would be the direction that this cluster almost alone determines: not determined, instead of an SE of ∞ or NaN.
    // Not seen in random data since jacobiEigen() is used.
    for (const [v, value] of kept) if (!(value > 0)) {
      const a = own.map((_, j) => v.reduce((s, x, i) => s + x * theta[i] * Uc[i][j], 0)), size = Math.hypot(...a);
      if (size > 0) alone.push(a.map(x => x / size));
    }
    kept = kept.filter(([, value]) => value > 0);
    const along = kept.map(([v]) => own.map((_, j) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * Uc[i][j]; return s; }));
    const G = Uc.map((row, i) => row.map((_, j) => { let s = 0; for (let e = 0; e < kept.length; e++) s += kept[e][0][i] * along[e][j] / Math.sqrt(kept[e][1]); return theta[i] * s; }));
    return { score: cross(G, rc).map(([s]) => s), K: kept.length ? cross(along, along) : own.map(row => row.map(() => 0)), H: cross(G, Uc) };
  });
  return { C, p, correction, back, T, alone, clusters, allSingletons: C === k };
}
const DETERMINED = 1 - 1e-10;

// The robust SE and df of Σⱼ row[j]·βⱼ, with β the coefficients of the fit; for the reported coefficients, take a row of fit.back or a combination of them.
// Both are NaN if undetermined. The SE is also NaN without residuals: a coefficient that rests on studies that are all exactly on the line has a robust variance of 0 plus a
// rounding error, and a test would give p < .001. As in metafor's robust(): below 100 times the machine epsilon, but relative to the variance under the
// model, so that the units do not matter. The variance is a sum of squares, because row·V·row′ loses digits when it is nearly 0.
export function robustOf({ C, p, correction, T, alone, clusters }, row) {
  const u = T[0].map((_, j) => row.reduce((s, l, i) => s + l * T[i][j], 0)), model = dot(u, u), sum = f => clusters.reduce((s, c) => s + f(c), 0);
  if (alone.reduce((s, a) => s + dot(u, a) ** 2, 0) > 1e-6 * model) return { se: NaN, df: NaN, undetermined: true };
  const variance = (correction === "CR1" ? C / (C - p) : 1) * sum(c => dot(u, c.score) ** 2);
  return { se: variance > 100 * Number.EPSILON * model ? Math.sqrt(variance) : NaN, df: correction === "CR1" ? C - p : satterthwaite(clusters, u), undetermined: false };
}

// (tr P)²/ΣΣP_cd². Pair by pair: the shorter way over the sum of all h_c·h_c′ loses digits if one cluster almost determines a coefficient, as h_c is then large
function satterthwaite(clusters, u) {
  const h = clusters.map(({ H }) => u.map((_, j) => u.reduce((s, x, i) => s + x * H[i][j], 0)));
  let trace = 0, squares = 0;
  clusters.forEach(({ K }, c) => {
    const own = dot(u, K.map(row => dot(row, u)));
    trace += own;
    squares += own ** 2;
    for (let d = 0; d < c; d++) squares += 2 * dot(h[c], h[d]) ** 2;
  });
  return trace ** 2 / squares;
}

// ================= EACH COEFFICIENT OF A WLS FIT =================
// Parameters: those of clusterRobust(), and alpha for the intervals (default 0.05).
//
// Returns { error }, or for each coefficient
//   robustSE, robustDf, robustZ (the t statistic), robustP, robustCi, robustUndetermined; NaN where clusterRobust() and robustOf() say so
// and C, allSingletons, fit (of clusterRobust(), for tests of combinations)
export function robustWlsResult(X, w, y, beta, clusterIds, { alpha = 0.05, back = null, correction = "CR1" } = {}) {
  const fit = clusterRobust(X, w, y, beta, clusterIds, { back, correction });
  if (fit.error) return { error: fit.error };

  const rows = back ?? beta.map((_, i) => beta.map((_, j) => +(i === j))), found = rows.map(row => robustOf(fit, row));
  const est = rows.map(row => dot(row, beta)), robustZ = est.map((b, j) => b / found[j].se);
  return {
    robustSE: found.map(f => f.se), robustDf: found.map(f => f.df), robustUndetermined: found.map(f => f.undetermined),
    robustZ, robustP: robustZ.map((t, j) => 2 * tCDF(-Math.abs(t), found[j].df)),
    robustCi: est.map((b, j) => { const half = tCritical(found[j].df, alpha) * found[j].se; return [b - half, b + half]; }),
    C: fit.C, allSingletons: fit.allSingletons, fit,
  };
}

// ================= CLUSTER-ROBUST POOLED-ESTIMATE WRAPPER =================
// Wraps meta() and appends a cluster-robust SE and CI for the pooled estimate.
// Cluster IDs are read from study.cluster on each study object.
//
// Parameters
// ----------
//   studies    — array of study objects (must have yi, vi, and optionally cluster)
//   method     — τ² estimator string, forwarded to meta()
//   ciMethod   — CI method string, forwarded to meta()
//   correction — "CR1" (default) or "CR2"
//
// Returns
// -------
//   meta() result extended with:
//     robustSE, robustCiLow, robustCiHigh, robustStat, robustPval, robustUndetermined,
//     robustDf, clustersUsed, isClustered, allSingletons
//   Falls back to plain meta() result when no studies carry a cluster ID.
//   Adds robustError when clusterRobust() fails (robust fields are then absent).
export function robustMeta(studies, method, ciMethod, alpha = 0.05, correction = "CR1") {
  const m = meta(studies, method, ciMethod, alpha);

  if (!studies.some(s => s.cluster?.trim())) return m;
  const w = studies.map(s => 1 / Math.max(s.vi + m.tau2, MIN_VAR));
  const rob = robustWlsResult(studies.map(() => [1]), w, studies.map(s => s.yi), [m.RE], resolveClusterIds(studies), { alpha, correction });
  if (rob.error) return { ...m, robustError: rob.error };

  return {
    ...m,
    robustSE:     rob.robustSE[0],
    robustCiLow:  rob.robustCi[0][0],
    robustCiHigh: rob.robustCi[0][1],
    robustStat:   rob.robustZ[0],
    robustPval:   rob.robustP[0],
    robustDf:     rob.robustDf[0],
    robustUndetermined: rob.robustUndetermined[0],
    clustersUsed: rob.C,
    isClustered:  true,
    allSingletons: rob.allSingletons,
  };
}
