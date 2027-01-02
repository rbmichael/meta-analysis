// =============================================================================
// linalg.js — Linear algebra primitives
// =============================================================================
// Leaf module (no JS-side imports). Used by glmm-regression.js, multivariate.js,
// perm.js, pubbias.js, regression.js, robust.js, selection.js, tau2.js and trimfill.js.
//
// Exports
// -------
//   wls(X, y, w)              — weighted least squares; returns { beta, vcov, rankDeficient }
//   wlsCholesky(X, y, w)      — wls via Cholesky (2× faster for SPD); falls back to wls
//   separateHeavy(X, w)       — columns of X combined so that studies with far more weight than others do not hide them
//   UNEVEN                    — the ratio of two weights from which wls() and separateHeavy() do that
//   diagSE(vcov, s2)          — diagonal SEs: √max(0, vcov[j][j]·s2) for each j
//   matInverse(A)             — Gauss-Jordan inverse; returns null if singular
//   symmetricEigen(A)         — eigenvalues and eigenvectors of a symmetric matrix
//   jacobiEigen(A)            — the same, slower, but small eigenvalues of a matrix with rows of very different size keep their digits
//   logDet(A)                 — log|det(A)| via Gaussian elimination
//   numericalHessian(f,x)     — central-difference n×n Hessian; fval and h optional
//   preciseHessian(f,x,h)     — the same with an error of h⁴ instead of h²; null if a point has no value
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
export const UNEVEN = 1e6;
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
  if (X[0].length === 1) return unevenMean(X, y, w);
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

// The same for a single column, which needs no other columns: only the study with the most weight, and its 1 − leverage and residual
function unevenMean(X, y, w) {
  const weight = i => w[i] * X[i][0] ** 2;
  let i = 0, least = Infinity;
  w.forEach((x, r) => { if (weight(r) > weight(i)) i = r; least = Math.min(least, x); });
  if (!(w[i] > UNEVEN * least && least > 0 && w[i] < Infinity)) return null;
  const fit = evenWls(X, y, w, matInverse), without = evenWls(X, y, w.map((x, r) => r === i ? 0 : x), matInverse);
  if (fit.rankDeficient || without.rankDeficient) return null;
  const f = 1 / (1 + weight(i) * without.vcov[0][0]);
  return { ...fit, free: [[i, f, f * (y[i] - X[i][0] * without.beta[0])]], logDetV: Math.log(fit.vcov[0][0]) };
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

/**
 * Eigenvalues and eigenvectors of a symmetric matrix: Householder reflections to a tridiagonal one, then QL iterations with implicit shifts (tred2 and tql2 of
 * EISPACK, Bowdler et al. 1968; Wilkinson & Reinsch 1971). An eigenvalue has an error of about 1e-16 of the largest one.
 * @param {ArrayLike<number>[]} A - only the lower triangle is used
 * @returns {{ values: Float64Array, vectors: Float64Array[] }} vectors[i], of length 1, belongs to values[i]; in no particular order
 */
export function symmetricEigen(A) {
  const n = A.length, d = new Float64Array(n), e = new Float64Array(n);
  const V = Array.from({ length: n }, (_, j) => Float64Array.from({ length: n }, (_, i) => i >= j ? A[i][j] : A[j][i]));      // V[j] is column j: the loops then run along memory

  // ---- Tridiagonal: d on the diagonal, e below it ----
  for (let j = 0; j < n; j++) d[j] = V[j][n - 1];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0, h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) { d[j] = V[j][i - 1]; V[j][i] = 0; V[i][j] = 0; }
    } else {
      for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
      const f = d[i - 1], g = f > 0 ? -Math.sqrt(h) : Math.sqrt(h);
      e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
      e.fill(0, 0, i);
      for (let j = 0; j < i; j++) {
        const v = V[j], dj = d[j];
        let sum = e[j] + v[j] * dj;
        V[i][j] = dj;
        for (let k = j + 1; k < i; k++) { sum += v[k] * d[k]; e[k] += v[k] * dj; }
        e[j] = sum;
      }
      let ed = 0;
      for (let j = 0; j < i; j++) { e[j] /= h; ed += e[j] * d[j]; }
      for (let j = 0; j < i; j++) e[j] -= ed / (h + h) * d[j];
      for (let j = 0; j < i; j++) {
        const v = V[j], dj = d[j], ej = e[j];
        for (let k = j; k < i; k++) v[k] -= dj * e[k] + ej * d[k];
        d[j] = v[i - 1]; v[i] = 0;
      }
    }
    d[i] = h;
  }
  // ---- The product of the reflections ----
  for (let i = 0; i < n - 1; i++) {
    const next = V[i + 1], h = d[i + 1];
    V[i][n - 1] = V[i][i]; V[i][i] = 1;
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = next[k] / h;
      for (let j = 0; j <= i; j++) {
        const v = V[j];
        let g = 0;
        for (let k = 0; k <= i; k++) g += next[k] * v[k];
        for (let k = 0; k <= i; k++) v[k] -= g * d[k];
      }
    }
    next.fill(0, 0, i + 1);
  }
  for (let j = 0; j < n; j++) { d[j] = V[j][n - 1]; V[j][n - 1] = 0; }
  V[n - 1][n - 1] = 1;
  e.copyWithin(0, 1); e[n - 1] = 0;

  // ---- Diagonal ----
  let shift = 0, largest = 0;
  for (let l = 0; l < n; l++) {
    largest = Math.max(largest, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n - 1 && Math.abs(e[m]) > Number.EPSILON * largest) m++;
    for (let iter = 0; m > l && Math.abs(e[l]) > Number.EPSILON * largest && iter < 100; iter++) {
      let g = d[l], p = (d[l + 1] - g) / (2 * e[l]), r = p < 0 ? -Math.hypot(p, 1) : Math.hypot(p, 1);
      d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
      const below = d[l + 1], first = e[l + 1], h = g - d[l];
      for (let i = l + 2; i < n; i++) d[i] -= h;
      shift += h; p = d[m];
      let c = 1, c2 = 1, c3 = 1, s = 0, s2 = 0;
      for (let i = m - 1; i >= l; i--) {
        c3 = c2; c2 = c; s2 = s;
        g = c * e[i];
        const ph = c * p;
        r = Math.hypot(p, e[i]);
        e[i + 1] = s * r; s = e[i] / r; c = p / r;
        p = c * d[i] - s * g;
        d[i + 1] = ph + s * (c * g + s * d[i]);
        const a = V[i], b = V[i + 1];
        for (let k = 0; k < n; k++) { const x = b[k]; b[k] = s * a[k] + c * x; a[k] = c * a[k] - s * x; }
      }
      p = -s * s2 * c3 * first * e[l] / below;
      e[l] = s * p; d[l] = c * p;
    }
    d[l] += shift; e[l] = 0;
  }
  return { values: d, vectors: V };
}

/**
 * The same by Jacobi rotations. Slower (500 × 500: 1.2 s, about 6 times), but if the rows and columns of a positive definite matrix differ in size, an eigenvalue far below the
 * largest one keeps its digits too (Demmel & Veselić 1992): each rotation stops at an element that is small beside its own two diagonal elements, not beside the largest one.
 */
export function jacobiEigen(A) {
  const n = A.length, M = A.map(row => Float64Array.from(row)), V = A.map((_, i) => Float64Array.from(A, (_, j) => +(i === j)));
  for (let sweep = 0, rotated = true; rotated && sweep < 30; sweep++) {
    rotated = false;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const x = M[p][q];
      if (!(Math.abs(x) > Number.EPSILON * Math.sqrt(Math.abs(M[p][p] * M[q][q])))) continue;
      rotated = true;
      const half = (M[q][q] - M[p][p]) / (2 * x), t = (half < 0 ? -1 : 1) / (Math.abs(half) + Math.hypot(half, 1)), c = 1 / Math.hypot(t, 1), s = t * c;
      M[p][p] -= t * x; M[q][q] += t * x; M[p][q] = M[q][p] = 0;
      for (let k = 0; k < n; k++) {
        if (k !== p && k !== q) { const a = M[p][k], b = M[q][k]; M[p][k] = M[k][p] = c * a - s * b; M[q][k] = M[k][q] = s * a + c * b; }
        const a = V[p][k], b = V[q][k]; V[p][k] = c * a - s * b; V[q][k] = s * a + c * b;
      }
    }
  }
  return { values: Float64Array.from(M, (row, i) => row[i]), vectors: V };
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

// preciseHessian(f, x, h) → n×n matrix, or null if f has no finite value at one of the points
// Fourth-order central differences: Richardson extrapolation of the differences of numericalHessian() with steps h and 2h, (4·D(h) − D(2h)) / 3. The error of the
// formula goes with h⁴ instead of h². So h (an array) can be larger, and then the rounding errors of f, which are divided by h², count for less. At the same h they count for a little more.
export function preciseHessian(f, x, h) {
  const n = x.length, f0 = f(x), H = Array.from({ length: n }, () => new Array(n).fill(0));
  const at = (...moves) => { const p = x.slice(); for (const [i, m] of moves) p[i] += m * h[i]; return f(p); };
  for (let i = 0; i < n; i++) {
    const second = m => (at([i, m]) - 2 * f0 + at([i, -m])) / (m * h[i]) ** 2;
    H[i][i] = (4 * second(1) - second(2)) / 3;
    for (let j = i + 1; j < n; j++) {
      const mixed = m => (at([i, m], [j, m]) - at([i, m], [j, -m]) - at([i, -m], [j, m]) + at([i, -m], [j, -m])) / (4 * m * m * h[i] * h[j]);
      H[i][j] = H[j][i] = (4 * mixed(1) - mixed(2)) / 3;
    }
  }
  return H.every(row => row.every(Number.isFinite)) ? H : null;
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
