// =============================================================================
// robust.js — Cluster-robust (sandwich) variance estimation
// =============================================================================
// Exports
// -------
//   clusterRobust(X, w, y, beta, clusterIds, { back, correction })
//     The parts of the robust variance of a WLS fit, for each cluster; or { error }.
//   largeCluster(Uc, theta, largest)
//     Part of clusterRobust() for a cluster of more than 100 effects, exported for the tests.
//
//   robustOf(fit, row)
//     From these: { se, df, undetermined } of any combination of the coefficients.
//
//   robustTest(fit, rows)
//     From these: the test that several combinations are all 0, { F, df1, df2, p, reason }.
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
//   "CR2"  bias-reduced linearization with Satterthwaite df: Tipton (2015), Tipton & Pustejovsky (2015); clubSandwich, robust(clubSandwich = TRUE).
//          Tests of several coefficients: HTZ, an approximate Hotelling's T² (Tipton & Pustejovsky 2015)
//
// Dependencies
// ------------
//   linalg.js          — symmetricEigen, jacobiEigen, cholFactor, cholSolveVec
//   quadrature.js      — inverseRootRule
//   glmm-regression.js — uncorrelated, testRows
//   utils.js           — tCritical, tCDF, fTailP
//   constants.js       — MIN_VAR
//   analysis.js        — meta  (circular import: robust → analysis → robust via re-export;
//                        safe because meta is only called inside robustMeta's function body,
//                        never at module initialisation time)
// =============================================================================

import { symmetricEigen, jacobiEigen, cholFactor, cholSolveVec } from "../core/linalg.js";
import { inverseRootRule } from "../core/quadrature.js";
import { uncorrelated, testRows } from "./glmm-regression.js";
import { tCritical, tCDF, fTailP } from "../core/utils.js";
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
//        The eigenvectors take a time of n³. For a cluster of more than 100 effects with every eigenvalue of U_c′U_c at most 1 − 1e-6, so that nothing is left out, largeCluster()
//        calculates the same G_c without them, in a time of n: B^(−½) is a sum of 8 to about 100 terms wⱼ·(B + zⱼI)⁻¹ (Hale, Higham & Trefethen 2008, see inverseRootRule()), for the
//        eigenvalues of B between min θ²·(1 − largest eigenvalue of U_c′U_c) and max θ². Each needs a p×p system only (Woodbury), because B is diagonal but for p directions:
//          (B + zI)⁻¹U_c = E⁻¹(U_c + Θ_cU_c·S⁻¹R),  E = Θ_c² + zI,  S = I − U_c′Θ_c²E⁻¹U_c,  R = U_c′Θ_cE⁻¹U_c
//        It is about as exact as the eigenvectors, and more so if the variances are very unequal. Closer to 1, both lose digits, and only the eigenvectors can leave out a direction.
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
// correction — "CR2" (default) or "CR1"
//
// Returns { error } if C < 2 or C ≤ p, or plain data for robustOf() and tests of several coefficients:
//   C, p, correction, back, T, alone, allSingletons (each cluster has one study)
//   estimate — the coefficients of the columns of U: T⁻¹·beta, so that a combination l′·beta is also u′·estimate
//   clusters — for each cluster { score: s_c }, and with CR2 also K: K_c and H: H_c (p×p), and for a cluster of fewer than p studies G: G_c and U: U_c, of which H is made
export function clusterRobust(X, w, y, beta, clusterIds, { back = null, correction = "CR2" } = {}) {
  const k = X.length, p = X[0].length, rowsOf = new Map();
  clusterIds.forEach((id, i) => { if (rowsOf.has(id)) rowsOf.get(id).push(i); else rowsOf.set(id, [i]); });
  const C = rowsOf.size;
  if (C < 2)  return { error: "Need at least 2 clusters for robust SE." };
  if (C <= p) return { error: `${C} clusters are too few for ${p} coefficients; robust SE not available.` };

  const root = w.map(Math.sqrt), basis = uncorrelated(X.map((x, i) => x.map(v => root[i] * v)));
  if (!basis) return { error: "Design matrix is singular; robust SE not available." };
  const U = basis.Z.map(z => z.map(v => v / Math.sqrt(k))), T = basis.back.map(t => t.map(v => v / Math.sqrt(k)));       // Z′Z = k·I
  const r = y.map((yi, i) => root[i] * (yi - dot(X[i], beta)));

  const alone = [], clusters = [...rowsOf.values()].map(rows => {
    const before = alone.length;
    const Uc = rows.map(i => U[i]), rc = rows.map(i => [r[i]]), own = cross(Uc, Uc);
    let largest = 0;                              // eigenvalue of U_c′U_c, only if it is needed
    if (rows.length > LARGE || own.reduce((s, row, j) => s + row[j], 0) >= DETERMINED) {
      const { values, vectors } = symmetricEigen(own);
      largest = Math.max(...values);
      vectors.forEach((a, j) => { if (values[j] >= DETERMINED) alone.push(Array.from(a)); });
    }
    if (correction === "CR1") return { score: cross(Uc, rc).map(([s]) => s) };

    const variances = rows.map(i => 1 / w[i]), most = Math.max(...variances), theta = variances.map(v => v / most);
    const parts = (G, K) => ({ score: cross(G, rc).map(([s]) => s), K, H: cross(G, Uc), ...(rows.length < p ? { G, U: Uc } : {}) });
    const quick = largeCluster(Uc, theta, largest);
    if (quick) return parts(quick, own);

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
    return parts(G, kept.length ? cross(along, along) : own.map(row => row.map(() => 0)));
  });
  // T is upper triangular. From the last one back, so that a large intercept adds no rounding errors to the others
  const estimate = Array(p).fill(0);
  for (let j = p - 1; j >= 0; j--) { let s = beta[j]; for (let i = j + 1; i < p; i++) s -= T[j][i] * estimate[i]; estimate[j] = s / T[j][j]; }
  return { C, p, correction, back, T, estimate, alone, clusters, allSingletons: C === k };
}
const DETERMINED = 1 - 1e-10;
const LARGE = 100;

// G_c = Θ·B^(−½)·U_c of a large cluster without the eigenvectors of B, see above; or null for a cluster that must not or need not go this way.
// Uc (n×p), theta (the variances divided by the largest), largest (eigenvalue of U_c′U_c). The limit of 1e-100 only keeps the squares of theta in the range of numbers.
export function largeCluster(Uc, theta, largest) {
  const n = Uc.length, p = Uc[0].length, least = Math.min(...theta);
  if (!(n > LARGE && largest <= 1 - 1e-6 && least > 1e-100)) return null;
  const U = Float64Array.from(Uc.flat()), sum = new Float64Array(n * p), { poles, weights } = inverseRootRule(least * Math.sqrt(1 - largest));
  poles.forEach((pole, term) => {
    const S = Uc[0].map((_, a) => Uc[0].map((_, b) => +(a === b))), R = S.map(row => row.map(() => 0)), inverse = theta.map(t => 1 / (t * t + pole));          // E⁻¹
    for (let i = 0; i < n; i++) for (let a = 0; a < p; a++) {
      const x = U[i * p + a] * theta[i] * inverse[i];
      for (let b = 0; b < p; b++) { const y = x * U[i * p + b]; R[a][b] += y; S[a][b] -= y * theta[i]; }
    }
    const L = cholFactor(S), Q = R.map((_, b) => cholSolveVec(L, R.map(row => row[b])));                                    // Q[b]: column b of S⁻¹R
    for (let i = 0; i < n; i++) for (let b = 0; b < p; b++) {
      let x = 0;
      for (let a = 0; a < p; a++) x += U[i * p + a] * Q[b][a];
      sum[i * p + b] += weights[term] * inverse[i] * (U[i * p + b] + theta[i] * x);
    }
  });
  return Uc.map((row, i) => row.map((_, b) => theta[i] * sum[i * p + b]));
}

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

// ================= TEST OF SEVERAL COMBINATIONS =================
// H₀: every combination in `rows` is 0; rows as for robustOf(). The test depends on the space they span only, so it uses q combinations with that span that are uncorrelated
// under the model and have variance 1: orthonormal u₁ … u_q. With b their estimates and V their robust covariance matrix, Q = b′V⁻¹b.
//   CR1: F = Q/q with q and C − p df, as metafor's robust()
//   CR2: HTZ (Tipton & Pustejovsky 2015, eqs. 6 to 10 and 14). D = Ω^(−½)·V·Ω^(−½) is treated as a Wishart matrix with η df, with the same total variance:
//          η = q(q + 1)/Σ_st Var(d_st),  F = (η − q + 1)/(ηq)·Q  with q and η − q + 1 df.  For q = 1 it is the t test squared.
//        Ω is the expected value of V under the model. It is not I (their CMC′) if a direction was left out of B, see above.
//        With P_cd as above, now for two combinations s and t: P_cd(s,t) = [c = d]·u_s′K_c u_t − [c ≠ d]·(H_c′u_s)′(H_d′u_t), and eq. 8,
//          Σ_st Var(d_st) = Σ_cd [ (Σ_s P_cd(s,s))² + Σ_st P_cd(s,t)·P_cd(t,s) ],  after the u are changed so that Ω = I.
//        Any root of Ω gives the same sum, so that of Cholesky will do.
//
// Returns { F, df1, df2, p, reason }. df1 = q. If there is no test, F, df2 and p are NaN, and reason (otherwise null) is
//   "no_coefficients"  there is nothing to test: `rows` is empty
//   "undetermined"     some combination of the rows is not determined, see above. Also if each row itself is, or if it is only the difference of two of them
//   "no_variance"      some combination has a robust variance of 0, but for rounding errors: the limit of robustOf(). Its studies have no residuals, or, with CR1, there are too few
//                      clusters: the scores of the two clusters of a category with a slope of its own always cancel out
//   "few_clusters"     η − q + 1 ≤ 0: too few clusters, or too unequal ones, for a test of q combinations. Only with CR2; with CR1 such a test can have a robust variance of 0
//   "rounding"         rounding errors hide how many different combinations there are, as in testable()
export function robustTest({ C, p, correction, T, estimate, alone, clusters }, rows) {
  const q = rows.length, none = reason => ({ F: NaN, df1: q, df2: NaN, p: NaN, reason });
  if (!q) return none("no_coefficients");
  const all = rows.map((_, i) => i), inBeta = testRows(rows, all), U = inBeta && testRows(inBeta.map(row => T[0].map((_, j) => dot(row, T.map(t => t[j])))), all);
  if (!U) return none("rounding");

  if (alone.length) {                            // the combination that rests most on a single cluster
    const along = alone.map(a => U.map(u => dot(u, a)));
    if (Math.max(...symmetricEigen(cross(along, along)).values) > 1e-6) return none("undetermined");
  }

  // V = S′S for the scores S (C×q). S and b are turned until V is diagonal: twice, because the second time the small variances have all their digits
  let S = clusters.map(c => U.map(u => dot(u, c.score))), b = U.map(u => dot(u, estimate));
  for (let twice = 0; twice < 2; twice++) { const { vectors } = jacobiEigen(cross(S, S)); S = S.map(s => vectors.map(v => dot(v, s))); b = vectors.map(v => dot(v, b)); }
  const factor = correction === "CR1" ? C / (C - p) : 1, variances = b.map((_, j) => factor * S.reduce((sum, s) => sum + s[j] ** 2, 0));
  if (!variances.every(v => v > 100 * Number.EPSILON)) return none("no_variance");
  const Q = b.reduce((s, x, j) => s + x * x / variances[j], 0);
  if (correction === "CR1") return { F: Q / q, df1: q, df2: C - p, p: fTailP(Q / q, q, C - p), reason: null };

  const eta = q === 1 ? satterthwaite(clusters, U[0]) : wishartDf(clusters, U), df2 = eta - q + 1;
  if (Number.isNaN(eta)) return none("undetermined");
  if (!(df2 > 1e-6)) return none("few_clusters");                      // it can be exactly 0, but for rounding errors
  const F = df2 / (eta * q) * Q;
  return { F, df1: q, df2, p: fTailP(F, q, df2), reason: null };
}

// η, for more than one combination
function wishartDf(clusters, U) {
  const q = U.length, p = U[0].length, expected = U[0].map((_, i) => U[0].map((_, j) => clusters.reduce((s, { K }) => s + K[i][j], 0)));
  const L = cholFactor(U.map(u => { const half = expected.map(row => dot(row, u)); return U.map(v => dot(half, v)); }));             // of Ω
  if (!L) return NaN;                            // not seen: Ω is close to I if every combination is determined
  const W = U.map(u => u.slice());               // L⁻¹·U
  W.forEach((w, s) => { for (let t = 0; t < s; t++) for (let j = 0; j < p; j++) w[j] -= L[s][t] * W[t][j]; for (let j = 0; j < p; j++) w[j] /= L[s][s]; });
  return q * (q + 1) / totalVariance(clusters, W);
}

// Σ_st Var(d_st), pair by pair for the reason given at satterthwaite(). For c ≠ d, P_cd = L_c′·R_cR_d′·L_d with L_c = G_c·(u₁ … u_q) and R_c = U_c, which have a row per study. So its trace is
// that of Z = R_cR_d′·L_dL_c′, and that of its square the trace of Z²: small matrices for small clusters, whatever q is. For a cluster of p or more studies, L_c = H_c′·(u₁ … u_q) and R_c = I
function totalVariance(clusters, W) {
  const q = W.length, p = W[0].length, flat = M => Float64Array.from(M.flat());
  const parts = clusters.map(({ G, U, H }) => { const left = G ?? H[0].map((_, j) => H.map(row => row[j])); return { n: left.length, L: flat(left.map(g => W.map(w => dot(g, w)))), R: flat(U ?? H.map((_, i) => H.map((_, j) => +(i === j)))) }; });
  const times = (A, B, n, m, size, out) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { let x = 0; for (let l = 0; l < size; l++) x += A[i * size + l] * B[j * size + l]; out[i * m + j] = x; } };         // A·B′
  const moment = (Z, n) => { let trace = 0, squares = 0; for (let i = 0; i < n; i++) { trace += Z[i * n + i]; for (let j = 0; j < n; j++) squares += Z[i * n + j] * Z[j * n + i]; } return trace ** 2 + squares; };
  const RR = new Float64Array(p * p), LL = new Float64Array(p * p), Z = new Float64Array(p * p);
  let total = 0;
  clusters.forEach(({ K }, c) => {
    total += moment(W.flatMap(w => { const half = K.map(row => dot(row, w)); return W.map(v => dot(half, v)); }), q);
    const { n, L, R } = parts[c];
    for (let d = 0; d < c; d++) {
      const { n: m, L: Ld, R: Rd } = parts[d];
      times(R, Rd, n, m, p, RR); times(L, Ld, n, m, q, LL); times(RR, LL, n, n, m, Z);
      total += 2 * moment(Z, n);
    }
  });
  return total;
}

// ================= EACH COEFFICIENT OF A WLS FIT =================
// Parameters: those of clusterRobust(), and alpha for the intervals (default 0.05).
//
// Returns { error }, or for each coefficient
//   robustSE, robustDf, robustZ (the t statistic), robustP, robustCi, robustUndetermined; NaN where clusterRobust() and robustOf() say so
// and C, allSingletons, fit (of clusterRobust(), for tests of combinations)
export function robustWlsResult(X, w, y, beta, clusterIds, { alpha = 0.05, back = null, correction = "CR2" } = {}) {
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
//   correction — "CR2" (default) or "CR1"
//
// Returns
// -------
//   meta() result extended with:
//     robustSE, robustCiLow, robustCiHigh, robustStat, robustPval, robustUndetermined,
//     robustDf, clustersUsed, isClustered, allSingletons, correction
//   Falls back to plain meta() result when no studies carry a cluster ID.
//   Adds robustError when clusterRobust() fails (robust fields are then absent).
export function robustMeta(studies, method, ciMethod, alpha = 0.05, correction = "CR2") {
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
    correction,
  };
}
