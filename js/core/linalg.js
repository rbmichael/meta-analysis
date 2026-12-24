// =============================================================================
// linalg.js — Linear algebra primitives
// =============================================================================
// Leaf module (no JS-side imports). Used by analysis.js, regression.js,
// selection.js, pubbias.js, perm.js, and multivariate.js.
//
// Exports
// -------
//   wls(X, y, w)              — weighted least squares; returns { beta, vcov, rankDeficient }
//   wlsCholesky(X, y, w)      — wls via Cholesky (2× faster for SPD); falls back to wls
//   separateHeavy(X, w)       — columns of X combined so that studies with far more weight than others do not hide them
//   diagSE(vcov, s2)          — diagonal SEs: √max(0, vcov[j][j]·s2) for each j
//   matInverse(A)             — Gauss-Jordan inverse; returns null if singular
//   logDet(A)                 — log|det(A)| via Gaussian elimination
//   inverseWithRidge(H)       — matInverse with progressive diagonal ridge fallback
//   numericalHessian(f,x)     — central-difference n×n Hessian; fval and h optional
//   cholFactor(m)             — lower-triangular L s.t. m = LL'; null if not PD
//   cholLogDet(L)             — log|det(LL')| = 2·Σ log(Lⱼⱼ)
//   cholSolveVec(L, b)        — solve LL'x = b via forward+back substitution
//   cholInverse(L)            — full inverse of LL' via column-by-column solves
// =============================================================================

/**
 * Weighted least squares: fit y = X·β with diagonal weight matrix W = diag(w).
 * Called at every τ² iteration inside metaRegression, so kept lean.
 * @param {number[][]} X - k×p row-major design matrix (from buildDesignMatrix).
 * @param {number[]}   y - k-length array of effect sizes.
 * @param {number[]}   w - k-length array of weights (typically 1/(vi + τ²)).
 * @returns {{ beta: number[], vcov: number[][], rankDeficient: boolean }}
 *   beta: p-length coefficient vector;
 *   vcov: p×p variance-covariance matrix = (X'WX)⁻¹;
 *   rankDeficient: true when X'WX is singular (all results NaN-filled).
 *   free, logDetV: only if one study has far more weight than another; see unevenWls().
 */
export function wls(X, y, w) {
  return unevenWls(X, y, w) ?? evenWls(X, y, w, matInverse);
}

// If a study has a million times the weight of another, X'WX has numbers of about its weight in every cell, and what the others add is lost in rounding (at a
// ratio of 1e14 the matrix even counts as singular). So the columns of X are combined to new ones, Z = X·T, in which the p studies with the most
// weight are the rows of the identity matrix (Gauss-Jordan elimination with full pivoting): each has a cell of its own on the diagonal of Z'WZ.
// rows: these studies. logDetT: log|det T|. Returns null if the weights are not so uneven.
const UNEVEN = 1e6;
export function separateHeavy(X, w) {
  const p = X[0].length;
  if (p < 2) return null;
  let most = 0, least = Infinity;
  for (const wi of w) { if (wi > most) most = wi; if (wi < least) least = wi; }
  if (!(most > UNEVEN * least && least > 0 && most < Infinity)) return null;

  const Z = X.map(row => row.slice()), T = X[0].map((_, i) => X[0].map((_, j) => +(i === j))), rows = [], root = w.map(Math.sqrt);
  const all = [...Z, ...T], size = Array(p).fill(0);
  for (const row of X) for (let j = 0; j < p; j++) size[j] = Math.max(size[j], Math.abs(row[j]));
  let logDetT = 0;
  for (let j = 0; j < p; j++) {
    let best = 0, row = -1, col = -1;
    for (let i = 0; i < Z.length; i++) if (!rows.includes(i)) for (let c = j; c < p; c++) {
      const x = Math.abs(Z[i][c]) / size[c];
      if (x > 1e-10 && root[i] * x > best) { best = root[i] * x; row = i; col = c; }
    }
    if (row < 0) return null;
    if (col !== j) for (const r of all) { const x = r[j]; r[j] = r[col]; r[col] = x; }
    [size[j], size[col]] = [size[col], size[j]];
    const pivot = [...Z[row]];
    logDetT -= Math.log(Math.abs(pivot[j]));
    for (const r of all) {
      r[j] /= pivot[j];
      for (let c = 0; c < p; c++) if (c !== j) r[c] -= pivot[c] * r[j];
    }
    rows.push(row);
    for (let c = 0; c < p; c++) Z[row][c] = +(c === j);
  }
  return { Z, T, rows, logDetT };
}

// wls() for such weights: β = T·γ. free: for the studies with the most weight [study, 1 − leverage, residual], which are also lost as differences: the residual is
// (1 − h)·(y − its prediction without the study). logDetV: log|(X'WX)⁻¹|, which vcov no longer determines if two studies have nearly all the weight
function unevenWls(X, y, w) {
  const separate = separateHeavy(X, w);
  if (!separate) return null;
  const { Z, T, rows, logDetT } = separate;
  const fit = evenWls(Z, y, w, matInverse);
  if (fit.rankDeficient) return null;
  const times = (A, b) => A.map(row => row.reduce((s, a, i) => s + a * b[i], 0));
  const free = rows.map((i, j) => {              // 1 − h = 1/(1 + w·z'(Z'WZ without this study)⁻¹z), and z is column j of the identity matrix
    const without = evenWls(Z, y, w.map((x, r) => r === i ? 0 : x), matInverse);
    if (without.rankDeficient) return [i, 0, 0];
    const f = 1 / (1 + w[i] * without.vcov[j][j]);
    return [i, f, f * (y[i] - without.beta[j])];
  });
  const half = T.map(row => times(fit.vcov, row));
  return { beta: times(T, fit.beta), vcov: half.map(h => times(T, h)), rankDeficient: false, free, logDetV: 2 * logDetT + logDet(fit.vcov) };
}

function evenWls(X, y, w, invert) {
  const k = X.length;
  const p = X[0].length;

  // --- X'WX (p×p, symmetric) and X'Wy (p-vector) ---
  const XtWX = Array.from({ length: p }, () => Array(p).fill(0));
  const XtWy = Array(p).fill(0);

  for (let i = 0; i < k; i++) {
    const wi = w[i];
    for (let j = 0; j < p; j++) {
      XtWy[j] += wi * X[i][j] * y[i];
      for (let l = j; l < p; l++) {            // exploit symmetry
        const v = wi * X[i][j] * X[i][l];
        XtWX[j][l] += v;
        if (l !== j) XtWX[l][j] += v;
      }
    }
  }

  // --- Invert X'WX ---
  const inv = invert(XtWX);
  if (inv === null) {
    return {
      beta: Array(p).fill(NaN),
      vcov: Array.from({ length: p }, () => Array(p).fill(NaN)),
      rankDeficient: true
    };
  }

  // --- beta = (X'WX)⁻¹ · X'Wy ---
  const beta = inv.map(row => row.reduce((acc, v, j) => acc + v * XtWy[j], 0));

  return { beta, vcov: inv, rankDeficient: false };
}

// Factors that give a symmetric matrix a diagonal of ones. All 1 if a diagonal entry is not positive.
// Without them, whether a matrix counts as singular depends on units: x² of a sample size of 100,000 has a
// variance of about 1e-20.
const unitDiagonal = A => A.every((row, i) => row[i] > 0 && isFinite(row[i])) ? A.map((row, i) => 1 / Math.sqrt(row[i])) : A.map(() => 1);

// Gauss-Jordan elimination with partial pivoting.
// Returns the inverse of the symmetric p×p matrix A, or null if singular.
export function matInverse(A) {
  const p = A.length;
  const d = unitDiagonal(A);

  // Augment the scaled A with the identity: M = [D·A·D | I]
  const M = A.map((row, i) => {
    const aug = row.map((v, j) => v * d[i] * d[j]);
    for (let j = 0; j < p; j++) aug.push(i === j ? 1 : 0);
    return aug;
  });

  // Relative to the largest entry, which is 1 for a covariance or X'WX matrix
  const singTol = 1e-14 * M.reduce((m, row) => Math.max(m, ...row.slice(0, p).map(Math.abs)), 0);

  for (let col = 0; col < p; col++) {
    // Partial pivoting: swap in the row with the largest absolute value
    let pivotRow = col;
    for (let row = col + 1; row < p; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivotRow][col])) pivotRow = row;
    }
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];

    const pivot = M[col][col];
    if (Math.abs(pivot) <= singTol) return null;   // singular or near-singular

    // Scale the pivot row so the leading entry becomes 1
    for (let j = col; j < 2 * p; j++) M[col][j] /= pivot;

    // Zero out every other row in this column
    for (let row = 0; row < p; row++) {
      if (row === col) continue;
      const f = M[row][col];
      if (f === 0) continue;
      for (let j = col; j < 2 * p; j++) M[row][j] -= f * M[col][j];
    }
  }

  // The right half of M is now (D·A·D)⁻¹, and A⁻¹ = D·(D·A·D)⁻¹·D
  return M.map((row, i) => row.slice(p).map((v, j) => v * d[i] * d[j]));
}

// numericalHessian(f, x, fval?, h?) → n×n matrix
// Central-difference second-order approximation of the Hessian of f at x.
//   fval — f(x) if already computed; evaluated internally when omitted.
//   h    — step sizes: scalar, array, or omitted (default: max(1e-4, 1e-4·|xⱼ|)).
// Used for observed Fisher information and standard errors after optimisation.
export function numericalHessian(f, x, fval, h) {
  const n = x.length;
  const fv = fval !== undefined ? fval : f(x);
  const hs = h === undefined
    ? x.map(v => Math.max(1e-4, 1e-4 * Math.abs(v)))
    : (typeof h === "number" ? x.map(() => h) : h);
  const H = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    const xp = x.slice(); xp[i] += hs[i];
    const xm = x.slice(); xm[i] -= hs[i];
    H[i][i] = (f(xp) - 2 * fv + f(xm)) / (hs[i] * hs[i]);
    for (let j = i + 1; j < n; j++) {
      const xpp = x.slice(); xpp[i] += hs[i]; xpp[j] += hs[j];
      const xpm = x.slice(); xpm[i] += hs[i]; xpm[j] -= hs[j];
      const xmp = x.slice(); xmp[i] -= hs[i]; xmp[j] += hs[j];
      const xmm = x.slice(); xmm[i] -= hs[i]; xmm[j] -= hs[j];
      const hij = (f(xpp) - f(xpm) - f(xmp) + f(xmm)) / (4 * hs[i] * hs[j]);
      H[i][j] = hij;
      H[j][i] = hij;
    }
  }
  return H;
}

// inverseWithRidge(H, schedule) → matrix | null
// Attempts matInverse(H); on failure retries with progressively larger diagonal
// ridge penalties until inversion succeeds or the schedule is exhausted.
// Returns null only when every ridge value fails.
export function inverseWithRidge(H, schedule = [1e-8, 1e-6, 1e-4, 1e-2, 1, 10]) {
  let inv = matInverse(H);
  if (inv !== null) return inv;
  for (const lam of schedule) {
    const ridge = H.map((row, i) => row.map((v, j) => i === j ? v + lam : v));
    inv = matInverse(ridge);
    if (inv !== null) return inv;
  }
  return null;
}

// =============================================================================
// Cholesky decomposition helpers for symmetric positive-definite (SPD) matrices.
// All operate on regular JS arrays (row-major, 2-D or flat).
// =============================================================================

// Returns lower-triangular L s.t. m = LL', or null if m is not positive-definite.
export function cholFactor(m) {
  const p = m.length;
  const L = Array.from({ length: p }, () => new Float64Array(p));
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = 0; k < j; k++) s += L[i][k] * L[j][k];
      if (i === j) {
        const d = m[i][i] - s;
        if (d <= 0) return null;
        L[i][j] = Math.sqrt(d);
      } else {
        L[i][j] = (m[i][j] - s) / L[j][j];
      }
    }
  }
  return L;
}

// log|det(LL')| = 2 · Σⱼ log(Lⱼⱼ)
export function cholLogDet(L) {
  let s = 0;
  for (let j = 0; j < L.length; j++) s += Math.log(L[j][j]);
  return 2 * s;
}

// Forward substitution: solve Lx = b (L lower-triangular).
function forwardSolve(L, b) {
  const p = L.length;
  const x = new Float64Array(p);
  for (let i = 0; i < p; i++) {
    let s = b[i];
    for (let j = 0; j < i; j++) s -= L[i][j] * x[j];
    x[i] = s / L[i][i];
  }
  return x;
}

// Back substitution: solve L'x = b (L lower-triangular, L' upper-triangular).
function backSolve(L, b) {
  const p = L.length;
  const x = new Float64Array(p);
  for (let i = p - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < p; j++) s -= L[j][i] * x[j];
    x[i] = s / L[i][i];
  }
  return x;
}

// Solve LL'x = b (Cholesky solve).
export function cholSolveVec(L, b) {
  return backSolve(L, forwardSolve(L, b));
}

// Full inverse of LL' via column-by-column Cholesky solves.
export function cholInverse(L) {
  const p = L.length;
  const inv = Array.from({ length: p }, () => new Array(p).fill(0));
  for (let j = 0; j < p; j++) {
    const ej = new Array(p).fill(0); ej[j] = 1;
    const col = cholSolveVec(L, ej);
    for (let i = 0; i < p; i++) inv[i][j] = col[i];
  }
  return inv;
}

// WLS via Cholesky (≈2× faster than wls() for SPD X'WX).
// Falls back to matInverse when X'WX is not positive-definite (e.g. rank-deficient X).
// Same return shape as wls(): { beta, vcov, rankDeficient }.
export function wlsCholesky(X, y, w) {
  return unevenWls(X, y, w) ?? evenWls(X, y, w, A => { const L = cholFactor(A); return L ? cholInverse(L) : matInverse(A); });
}

// log|det(A)| via partial-pivoting Gaussian elimination.
// A must be square and positive definite (used only for X'WX, which always is).
// Returns -Infinity if the matrix is (near-)singular.
export function logDet(A) {
  const n = A.length;
  const d = unitDiagonal(A);
  const M = A.map((row, i) => row.map((v, j) => v * d[i] * d[j]));
  let logd = -2 * d.reduce((s, v) => s + Math.log(v), 0);
  for (let i = 0; i < n; i++) {
    let maxVal = Math.abs(M[i][i]), maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > maxVal) { maxVal = Math.abs(M[k][i]); maxRow = k; }
    }
    if (maxRow !== i) [M[i], M[maxRow]] = [M[maxRow], M[i]];
    if (Math.abs(M[i][i]) < 1e-15) return -Infinity;
    logd += Math.log(Math.abs(M[i][i]));
    for (let k = i + 1; k < n; k++) {
      const f = M[k][i] / M[i][i];
      for (let j = i; j < n; j++) M[k][j] -= f * M[i][j];
    }
  }
  return logd;
}

// Extract diagonal standard errors from a variance-covariance matrix.
// Returns p-vector: √max(0, vcov[j][j] · s2) for each j.
export function diagSE(vcov, s2 = 1) {
  return vcov.map((row, j) => Math.sqrt(Math.max(0, row[j] * s2)));
}
