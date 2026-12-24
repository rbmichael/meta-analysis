// =============================================================================
// perm.worker.js â€” Web Worker for permutation test computation
// =============================================================================
// Permutes rows of the design matrix X (moderator values) while keeping yi and
// vi fixed, then re-estimates tau2 for each permutation.  Builds the null
// distribution of the omnibus QM statistic (and per-moderator QM statistics)
// for non-parametric inference in meta-regression.
//
// This matches metafor's permutest.rma.uni() behaviour:
//   - Permutes X[sample(k), ] (moderator assignment), not yi
//   - Re-estimates tau2 using the same method as the original model
//   - Inserts QM_obs at position 0 of the distribution
//   - p-value = mean(QM_dist >= QM_obs)  [observed always counts once]
//
// Protocol
// --------
// Main thread â†’ Worker (one message to start):
//   postMessage({
//     yi:       Float64Array(k),
//     vi:       Float64Array(k),
//     X:        Float64Array(k*p),   // row-major, includes intercept col
//     QM_obs:   number,              // observed omnibus QM
//     nPerm:    number,              // default 999 (includes observed at [0])
//     seed:     number,              // default 12345
//     p:        number,              // columns in X (includes intercept)
//     k:        number,
//     method:   string,              // "REML" | "DL" | "PM" | "ML" | "HS" | "HE"
//     nMods:    number,
//     modRows:    Float64Array,      // per moderator: the combinations of coefficients that are tested, p factors each
//     modColLens: Int32Array         // how many combinations each moderator has
//   })
//
// Worker â†’ Main thread:
//   { type: 'progress', done, total, pct }
//   { type: 'done', QM_dist, modQM_dist, nPerm, nMods }
//       Typed arrays are *transferred* (zero-copy).
//   { type: 'error', message: string }
//
// Self-contained: no import/importScripts.
//
// Shadowed functions (keep in sync when updating upstream)
// --------------------------------------------------------
// This file is self-contained to support classic Workers on file://.  When
// any upstream function changes, apply the equivalent change here and update
// the line ranges below.  Note: worker functions use flat (row-major)
// Float64Arrays throughout; upstream uses 2-D JS arrays.  The sync-check in
// run_tests.mjs verifies the PRNG constant, TOL, and estimateTau2 dispatch.
//
//   Worker symbol    Upstream                            Lines (upstream)
//   â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€  â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€  â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
//   mulberry32       gosh.js / perm.js â€” mulberry32      gosh.js 72â€“80
//                                                        perm.js 41â€“49
//   matInv           linalg.js â€” matInverse (flat array) 70â€“110
//   subMatrix        perm.js â€” subMatrix (flat array)    64â€“66
//   quadForm         perm.js â€” quadForm (flat array)     71â€“80
//   quadFormRow      worker-specific helper              â€”
//   fisherYates      perm.js â€” fisherYates               54â€“59
//   cholFactor       linalg.js â€” cholFactor (flat array) 162â€“179
//   cholInverse      linalg.js â€” cholInverse (flat array)218â€“227
//   wlsSolve         linalg.js â€” wlsCholesky (flat array)232â€“257
//   rowDot           worker-specific helper              â€”
//   tau2DL           perm.js â€” tau2DL                    85â€“97
//   tau2REML         perm.js â€” tau2REML                  102â€“128
//   tau2ML           perm.js â€” tau2ML                    133â€“158
//   tau2PM           perm.js â€” tau2PM                    163â€“181
//   tau2HS           perm.js â€” tau2HS                    186â€“199
//   tau2HE           perm.js â€” tau2HE                    204â€“217
//   estimateTau2     perm.js â€” estimateTau2              222â€“229
//   computeQMs       perm.js â€” inline in permTestSync    258â€“329
// =============================================================================

'use strict';

// ---------------------------------------------------------------------------
// Mulberry32 PRNG (identical to gosh.worker.js)
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Gauss-Jordan matrix inverse for a pÃ—p matrix stored flat (row-major).
// Returns a new Float64Array of length p*p, or null if singular.
// ---------------------------------------------------------------------------
function matInv(A, p) {
  let i, j, col, row, pivot, f, tmp;
  let w = 2 * p;
  let M = new Float64Array(p * w);
  // Scaled to a diagonal of ones, as in linalg.js: otherwise the singularity check depends on units
  let d = new Float64Array(p).fill(1);
  let spd = true;
  for (i = 0; i < p; i++) if (!(A[i * p + i] > 0 && isFinite(A[i * p + i]))) spd = false;
  if (spd) for (i = 0; i < p; i++) d[i] = 1 / Math.sqrt(A[i * p + i]);
  let maxAbs = 0;
  for (i = 0; i < p; i++) {
    for (j = 0; j < p; j++) {
      M[i * w + j] = A[i * p + j] * d[i] * d[j];
      maxAbs = Math.max(maxAbs, Math.abs(M[i * w + j]));
    }
    M[i * w + p + i] = 1.0;
  }
  for (col = 0; col < p; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col * w + col]);
    for (row = col + 1; row < p; row++) {
      let v = Math.abs(M[row * w + col]);
      if (v > maxVal) { maxVal = v; pivotRow = row; }
    }
    if (pivotRow !== col) {
      for (j = 0; j < w; j++) {
        tmp = M[col * w + j]; M[col * w + j] = M[pivotRow * w + j]; M[pivotRow * w + j] = tmp;
      }
    }
    pivot = M[col * w + col];
    if (Math.abs(pivot) <= 1e-14 * maxAbs) return null;
    let invP = 1.0 / pivot;
    for (j = 0; j < w; j++) M[col * w + j] *= invP;
    for (row = 0; row < p; row++) {
      if (row === col) continue;
      f = M[row * w + col];
      if (f === 0) continue;
      for (j = 0; j < w; j++) M[row * w + j] -= f * M[col * w + j];
    }
  }
  let inv = new Float64Array(p * p);
  for (i = 0; i < p; i++) for (j = 0; j < p; j++) inv[i * p + j] = M[i * w + p + j] * d[i] * d[j];
  return inv;
}

// ---------------------------------------------------------------------------
// Extract square sub-block of flat pÃ—p matrix for given row/col indices.
// Returns Float64Array(n*n).
// ---------------------------------------------------------------------------
function subMatrix(V, p, idxs, n) {
  let sub = new Float64Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      sub[r * n + c] = V[idxs[r] * p + idxs[c]];
    }
  }
  return sub;
}

// ---------------------------------------------------------------------------
// Quadratic form: v' A v  for nÃ—n flat matrix A and n-vector v.
// ---------------------------------------------------------------------------
function quadForm(A, n, v) {
  let result = 0.0;
  for (let r = 0; r < n; r++) {
    let Avr = 0.0;
    for (let c = 0; c < n; c++) Avr += A[r * n + c] * v[c];
    result += v[r] * Avr;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Quadratic form for a single row of X: X_i' A X_i
// X_flat is k*p row-major, row_i is the i-th row (0-indexed).
// ---------------------------------------------------------------------------
function quadFormRow(A, p, X_flat, i) {
  let result = 0.0;
  let base = i * p;
  for (let r = 0; r < p; r++) {
    let Avr = 0.0;
    for (let c = 0; c < p; c++) Avr += A[r * p + c] * X_flat[base + c];
    result += X_flat[base + r] * Avr;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Fisher-Yates shuffle of an Int32Array of length k (in-place).
// ---------------------------------------------------------------------------
function fisherYates(arr, k, rand) {
  for (let i = k - 1; i > 0; i--) {
    let j = (rand() * (i + 1)) | 0;
    let tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
}

// ---------------------------------------------------------------------------
// Cholesky factorization of flat pÃ—p SPD matrix. Returns L (flat pÃ—p) or null.
// ---------------------------------------------------------------------------
function cholFactor(A, p) {
  let L = new Float64Array(p * p);
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let kk = 0; kk < j; kk++) s += L[i*p+kk] * L[j*p+kk];
      if (i === j) {
        let d = A[i*p+i] - s;
        if (d <= 0) return null;
        L[i*p+i] = Math.sqrt(d);
      } else {
        L[i*p+j] = (A[i*p+j] - s) / L[j*p+j];
      }
    }
  }
  return L;
}

// ---------------------------------------------------------------------------
// Inverse of LL' via column-by-column forward+back substitution.
// Returns flat pÃ—p inverse (Float64Array).
// ---------------------------------------------------------------------------
function cholInverse(L, p) {
  let inv = new Float64Array(p * p);
  let x = new Float64Array(p);
  for (let j = 0; j < p; j++) {
    // Forward solve: Lx = e_j
    for (let i = 0; i < p; i++) {
      let s = (i === j) ? 1.0 : 0.0;
      for (let kk = 0; kk < i; kk++) s -= L[i*p+kk] * x[kk];
      x[i] = s / L[i*p+i];
    }
    // Back solve: L'x = fwd (overwrites x)
    for (let i = p-1; i >= 0; i--) {
      let s = x[i];
      for (let kk = i+1; kk < p; kk++) s -= L[kk*p+i] * x[kk];
      x[i] = s / L[i*p+i];
    }
    for (let i = 0; i < p; i++) inv[i*p+j] = x[i];
  }
  return inv;
}

// ---------------------------------------------------------------------------
// WLS: build XtWX + XtWy, try Cholesky, fall back to Gauss-Jordan.
// X is a FLAT k*p row-major array (or slice from permuted X).
// Returns { V, beta } or null if singular.
// ---------------------------------------------------------------------------
function wlsSolve(X_flat, yi, w, k, p) {
  let r, c, i, s;
  let XtWX = new Float64Array(p * p);
  let XtWy = new Float64Array(p);
  for (i = 0; i < k; i++) {
    let wi = w[i], wyi = wi * yi[i], base = i * p;
    for (r = 0; r < p; r++) {
      let xir = X_flat[base + r];
      XtWy[r] += xir * wyi;
      for (c = r; c < p; c++) {
        let val = wi * xir * X_flat[base + c];
        XtWX[r*p+c] += val;
        if (c !== r) XtWX[c*p+r] += val;
      }
    }
  }
  let L = cholFactor(XtWX, p);
  let V = L !== null ? cholInverse(L, p) : matInv(XtWX, p);
  if (V === null) return null;
  let beta = new Float64Array(p);
  for (r = 0; r < p; r++) {
    s = 0.0;
    for (c = 0; c < p; c++) s += V[r*p+c] * XtWy[c];
    beta[r] = s;
  }
  return { V: V, beta: beta };
}

// ---------------------------------------------------------------------------
// Dot product X_i . beta  (single row of X_flat Ã— p-vector beta).
// ---------------------------------------------------------------------------
function rowDot(X_flat, i, beta, p) {
  let s = 0.0, base = i * p;
  for (let j = 0; j < p; j++) s += X_flat[base + j] * beta[j];
  return s;
}

// ---------------------------------------------------------------------------
// DL tau2 seed for meta-regression.
// ---------------------------------------------------------------------------
function tau2DL(X_flat, yi, vi, k, p) {
  let df = k - p;
  if (df <= 0) return 0.0;
  let w0 = new Float64Array(k);
  for (let i = 0; i < k; i++) w0[i] = 1.0 / vi[i];
  let res0 = wlsSolve(X_flat, yi, w0, k, p);
  if (res0 === null) return 0.0;
  let beta0 = res0.beta, V0 = res0.V;
  // QE (FE residual chi-square)
  let QE = 0.0;
  for (let i = 0; i < k; i++) {
    let e = yi[i] - rowDot(X_flat, i, beta0, p);
    QE += w0[i] * e * e;
  }
  // c = sum_i w0_i * (1 - w0_i * X_i' V0 X_i)
  let c = 0.0;
  for (let i = 0; i < k; i++) {
    c += w0[i] * (1.0 - w0[i] * quadFormRow(V0, p, X_flat, i));
  }
  return c > 0 ? Math.max(0, (QE - df) / c) : 0.0;
}

// ---------------------------------------------------------------------------
// Step at which the iterations for tau2 stop: copy of tau2Step in tau2.js.
// ---------------------------------------------------------------------------
function tau2Step(vi) {
  return 1e-10 * Math.max(1, Float64Array.from(vi).sort()[(vi.length - 1) >> 1]);
}

// ---------------------------------------------------------------------------
// REML tau2 via Fisher scoring (matches regression.js tau2Reg_REML).
// ---------------------------------------------------------------------------
function tau2REML(X_flat, yi, vi, k, p, tol, maxIter) {
  let tau2 = tau2DL(X_flat, yi, vi, k, p);
  for (let iter = 0; iter < maxIter; iter++) {
    let w = new Float64Array(k);
    for (let i = 0; i < k; i++) w[i] = 1.0 / (vi[i] + tau2);
    let res = wlsSolve(X_flat, yi, w, k, p);
    if (res === null) break;
    let beta = res.beta, V = res.V;
    let score = 0.0, info = 0.0;
    for (let i = 0; i < k; i++) {
      let h = w[i] * quadFormRow(V, p, X_flat, i);
      let e = yi[i] - rowDot(X_flat, i, beta, p);
      let pi = w[i] * (1.0 - h);
      score += w[i] * w[i] * e * e - pi;
      info  += w[i] * pi;
    }
    if (info <= 0) break;
    let step = score / info;
    let newTau2 = tau2 + step;
    let sh = 0;
    while (newTau2 < 0 && sh++ < 20) { step /= 2; newTau2 = tau2 + step; }
    newTau2 = Math.max(0, newTau2);
    if (Math.abs(newTau2 - tau2) < tol) { tau2 = newTau2; break; }
    tau2 = newTau2;
  }
  return zeroIfHigher(tau2, X_flat, yi, vi, k, p, true);
}

// ---------------------------------------------------------------------------
// ML tau2 via Fisher scoring (matches regression.js tau2Reg_ML).
// ---------------------------------------------------------------------------
function tau2ML(X_flat, yi, vi, k, p, tol, maxIter) {
  let tau2 = tau2DL(X_flat, yi, vi, k, p);
  for (let iter = 0; iter < maxIter; iter++) {
    let w = new Float64Array(k);
    for (let i = 0; i < k; i++) w[i] = 1.0 / (vi[i] + tau2);
    let res = wlsSolve(X_flat, yi, w, k, p);
    if (res === null) break;
    let beta = res.beta;
    let score = 0.0, info = 0.0;
    for (let i = 0; i < k; i++) {
      let vi_tau = vi[i] + tau2;
      let e = yi[i] - rowDot(X_flat, i, beta, p);
      score += e * e / (vi_tau * vi_tau) - 1.0 / vi_tau;
      info  += 1.0 / (vi_tau * vi_tau);
    }
    if (info <= 0) break;
    let step = score / info;
    let newTau2 = tau2 + step;
    let sh = 0;
    while (newTau2 < 0 && sh++ < 20) { step /= 2; newTau2 = tau2 + step; }
    newTau2 = Math.max(0, newTau2);
    if (Math.abs(newTau2 - tau2) < tol) { tau2 = newTau2; break; }
    tau2 = newTau2;
  }
  return zeroIfHigher(tau2, X_flat, yi, vi, k, p, false);
}

// Use tau2 = 0 if its likelihood is higher (see zeroIfHigher in tau2.js)
function zeroIfHigher(tau2, X_flat, yi, vi, k, p, isREML) {
  if (tau2 > 0 && logLikAt(X_flat, yi, vi, k, p, 0, isREML) > logLikAt(X_flat, yi, vi, k, p, tau2, isREML) + 1e-10) return 0;
  return tau2;
}

function logLikAt(X_flat, yi, vi, k, p, tau2, isREML) {
  let w = new Float64Array(k);
  for (let i = 0; i < k; i++) w[i] = 1.0 / (vi[i] + tau2);
  let res = wlsSolve(X_flat, yi, w, k, p);
  if (res === null) return NaN;
  let s = 0.0;
  for (let i = 0; i < k; i++) {
    let e = yi[i] - rowDot(X_flat, i, res.beta, p);
    s += w[i] * e * e - Math.log(w[i]);
  }
  if (isREML) {                       // log|V|, from the correlation matrix so that units do not matter
    let V = res.V, C = new Float64Array(p * p);
    for (let r = 0; r < p; r++) {
      s -= Math.log(V[r*p+r]);
      for (let c = 0; c < p; c++) C[r*p+c] = V[r*p+c] / Math.sqrt(V[r*p+r] * V[c*p+c]);
    }
    let L = cholFactor(C, p);
    if (L === null) return NaN;
    for (let r = 0; r < p; r++) s -= 2 * Math.log(L[r*p+r]);
  }
  return -0.5 * s;
}

// ---------------------------------------------------------------------------
// PM (Paule-Mandel) tau2 for meta-regression.
// ---------------------------------------------------------------------------
// target: value of Q to solve for; k - p for PM, the chi-square median for PMM.
function tau2PM(X_flat, yi, vi, k, p, tol, maxIter, target) {
  if (k - p <= 0) return 0.0;
  let tau2 = 0.0;
  for (let iter = 0; iter < maxIter; iter++) {
    let w = new Float64Array(k);
    for (let i = 0; i < k; i++) w[i] = 1.0 / (vi[i] + tau2);
    let res = wlsSolve(X_flat, yi, w, k, p);
    if (res === null) break;
    let beta = res.beta;
    let QE = 0.0;
    for (let i = 0; i < k; i++) {
      let e = yi[i] - rowDot(X_flat, i, beta, p);
      QE += w[i] * e * e;
    }
    let sumW = 0.0;
    for (let i = 0; i < k; i++) sumW += w[i];
    let newTau2 = Math.max(0, tau2 + (QE - target) / sumW);
    if (Math.abs(newTau2 - tau2) < tol) return newTau2;
    tau2 = newTau2;
  }
  return tau2;
}

// ---------------------------------------------------------------------------
// HS tau2 (method-of-moments with FE denominator sum(w_FE)).
// ---------------------------------------------------------------------------
function tau2HS(X_flat, yi, vi, k, p, corrected) {
  let df = k - p;
  if (df <= 0) return 0.0;
  let w0 = new Float64Array(k);
  for (let i = 0; i < k; i++) w0[i] = 1.0 / vi[i];
  let res0 = wlsSolve(X_flat, yi, w0, k, p);
  if (res0 === null) return 0.0;
  let beta0 = res0.beta;
  let QE = 0.0, sumW = 0.0;
  for (let i = 0; i < k; i++) {
    let e = yi[i] - rowDot(X_flat, i, beta0, p);
    QE += w0[i] * e * e;
    sumW += w0[i];
  }
  return sumW > 0 ? Math.max(0, ((corrected ? k / df : 1) * QE - k) / sumW) : 0.0;
}

// ---------------------------------------------------------------------------
// SJ tau2 (two-step Sidik-Jonkman).
// ---------------------------------------------------------------------------
function tau2SJ(X_flat, yi, vi, k, p) {
  let df = k - p;
  if (df <= 0) return 0.0;
  let ybar = 0.0, tau0 = 0.0;
  for (let i = 0; i < k; i++) ybar += yi[i] / k;
  for (let i = 0; i < k; i++) tau0 += (yi[i] - ybar) * (yi[i] - ybar) / k;
  if (!(tau0 > 0)) return 0.0;
  let w = new Float64Array(k);
  for (let i = 0; i < k; i++) w[i] = 1.0 / (vi[i] + tau0);
  let res = wlsSolve(X_flat, yi, w, k, p);
  if (res === null) return 0.0;
  let RSS = 0.0;
  for (let i = 0; i < k; i++) {
    let e = yi[i] - rowDot(X_flat, i, res.beta, p);
    RSS += w[i] * e * e;
  }
  return tau0 * RSS / df;
}

// ---------------------------------------------------------------------------
// SQGENQ tau2 (generalised Q with weights sqrt(1/v)).
// ---------------------------------------------------------------------------
function tau2SQGENQ(X_flat, yi, vi, k, p) {
  if (k - p <= 0) return 0.0;
  let a = new Float64Array(k);
  for (let i = 0; i < k; i++) a[i] = Math.sqrt(1.0 / vi[i]);
  let res = wlsSolve(X_flat, yi, a, k, p);
  if (res === null) return 0.0;
  let Q = 0.0, trP = 0.0, trPV = 0.0;
  for (let i = 0; i < k; i++) {
    let e   = yi[i] - rowDot(X_flat, i, res.beta, p);
    let pii = a[i] * (1.0 - a[i] * quadFormRow(res.V, p, X_flat, i));
    Q += a[i] * e * e; trP += pii; trPV += pii * vi[i];
  }
  return trP > 0 ? Math.max(0, (Q - trPV) / trP) : 0.0;
}

// ---------------------------------------------------------------------------
// HE tau2 (unweighted OLS residuals).
// ---------------------------------------------------------------------------
function tau2HE(X_flat, yi, vi, k, p) {
  let df = k - p;
  if (df <= 0) return 0.0;
  let w1 = new Float64Array(k);
  for (let i = 0; i < k; i++) w1[i] = 1.0;
  let res1 = wlsSolve(X_flat, yi, w1, k, p);
  if (res1 === null) return 0.0;
  let beta1 = res1.beta;
  let SS = 0.0, trPV = 0.0;
  for (let i = 0; i < k; i++) {
    let e = yi[i] - rowDot(X_flat, i, beta1, p);
    SS += e * e;
    trPV += vi[i] * (1.0 - quadFormRow(res1.V, p, X_flat, i));
  }
  return Math.max(0, (SS - trPV) / df);
}

// ---------------------------------------------------------------------------
// Dispatch tau2 estimation by method name. Keep in step with estimateTau2 in perm.js.
// chi2Median: median of chi-square(k - p), sent by the main thread (PMM, GENQM).
// ---------------------------------------------------------------------------
function estimateTau2(X_flat, yi, vi, k, p, method, chi2Median) {
  let TOL = tau2Step(vi), MAX_ITER = 100;
  if (method === 'REML' || method === 'EBLUP') return tau2REML(X_flat, yi, vi, k, p, TOL, MAX_ITER);
  if (method === 'ML')   return tau2ML  (X_flat, yi, vi, k, p, TOL, MAX_ITER);
  if (method === 'PM' || method === 'EB' || method === 'DLIT')
    return tau2PM(X_flat, yi, vi, k, p, TOL, MAX_ITER, k - p);
  if (method === 'PMM' || method === 'GENQM')
    return tau2PM(X_flat, yi, vi, k, p, TOL, MAX_ITER, chi2Median);
  if (method === 'HS')   return tau2HS  (X_flat, yi, vi, k, p, false);
  if (method === 'HSk')  return tau2HS  (X_flat, yi, vi, k, p, true);
  if (method === 'SJ')   return tau2SJ  (X_flat, yi, vi, k, p);
  if (method === 'SQGENQ') return tau2SQGENQ(X_flat, yi, vi, k, p);
  if (method === 'HE')   return tau2HE  (X_flat, yi, vi, k, p);
  return tau2DL(X_flat, yi, vi, k, p);  // DL, and GENQ with weights 1/v
}

// ---------------------------------------------------------------------------
// Compute QM from V (flat p*p) and beta: of all coefficients but the intercept, and of the
// combinations of coefficients of each moderator.
// Returns { QM_omni, QM_mods_arr }.
// ---------------------------------------------------------------------------
// scale: 0 = χ² statistics; otherwise F = χ² / (scale · df)
function computeQMs(V, beta, p, pm1, omniIdxs, modRowArrays, nMods, scale) {
  let betaMod = new Float64Array(pm1);
  let QM_omni = NaN;
  if (pm1 > 0) {
    let V22 = subMatrix(V, p, omniIdxs, pm1);
    let V22inv = matInv(V22, pm1);
    if (V22inv !== null) {
      for (let j = 0; j < pm1; j++) betaMod[j] = beta[j + 1];
      QM_omni = quadForm(V22inv, pm1, betaMod) / (scale ? scale * pm1 : 1);
    }
  }
  let QM_mods = new Float64Array(nMods);
  for (let m = 0; m < nMods; m++) {
    let rows = modRowArrays[m];
    let mLen = rows.length / p;
    if (mLen === 0) { QM_mods[m] = NaN; continue; }
    let bm = new Float64Array(mLen), half = new Float64Array(mLen * p), Vmm = new Float64Array(mLen * mLen);
    for (let r = 0; r < mLen; r++) for (let j = 0; j < p; j++) {
      bm[r] += rows[r * p + j] * beta[j];
      for (let c = 0; c < p; c++) half[r * p + j] += rows[r * p + c] * V[c * p + j];
    }
    for (let r = 0; r < mLen; r++) for (let c = 0; c < mLen; c++)
      for (let j = 0; j < p; j++) Vmm[r * mLen + c] += half[r * p + j] * rows[c * p + j];
    let mVinv = matInv(Vmm, mLen);
    if (mVinv === null) { QM_mods[m] = NaN; continue; }
    QM_mods[m] = quadForm(mVinv, mLen, bm) / (scale ? scale * mLen : 1);
  }
  return { QM_omni: QM_omni, QM_mods: QM_mods };
}

// ---------------------------------------------------------------------------
// Scale for computeQMs: 0 for z tests, 1 for t, the Knapp-Hartung s² for KH.
// ---------------------------------------------------------------------------
function testScale(test, X, yi, w, beta, k, p) {
  if (test === 'z') return 0;
  if (test !== 'KH') return 1;
  let rss = 0;
  for (let i = 0; i < k; i++) {
    let e = yi[i];
    for (let j = 0; j < p; j++) e -= X[i * p + j] * beta[j];
    rss += w[i] * e * e;
  }
  return rss / (k - p);
}

// ---------------------------------------------------------------------------
// Message handler
// ---------------------------------------------------------------------------
self.onmessage = function (e) {
  let data       = e.data;
  let yi         = data.yi;
  let vi         = data.vi;
  let X          = data.X;        // flat k*p, original design matrix
  let QM_obs     = data.QM_obs;   // observed QM (inserted at position 0)
  let nPerm      = data.nPerm  !== undefined ? data.nPerm  : 999;
  let seed       = data.seed   !== undefined ? data.seed   : 12345;
  let p          = data.p;
  let k          = data.k;
  let method     = data.method  || 'REML';
  let test       = data.test    || 'z';      // 'z' | 't' | 'KH'
  let nMods      = data.nMods   || 0;
  let modRows    = data.modRows || new Float64Array(0);
  let modColLens = data.modColLens  || new Int32Array(0);

  if (!yi || !vi || !X || k < 2 || p < 2) {
    self.postMessage({ type: 'error', message: 'Invalid permutation inputs (k=' + k + ', p=' + p + ')' });
    return;
  }
  if (method === 'GLMM') {        // not an estimator of tau2: estimateTau2 would fall back to DL
    self.postMessage({ type: 'error', message: 'The permutation test is not available with a GLMM' });
    return;
  }

  let pm1 = p - 1;

  // ---- Combinations of coefficients per moderator (part of modRows) ----
  let modRowArrays = new Array(nMods);
  let offset = 0;
  for (let m = 0; m < nMods; m++) {
    let len = modColLens[m] * p;
    modRowArrays[m] = modRows.subarray(offset, offset + len);
    offset += len;
  }

  // ---- omniIdxs: columns 1..p-1 (all non-intercept) ----
  let omniIdxs = new Int32Array(pm1);
  for (let j = 0; j < pm1; j++) omniIdxs[j] = j + 1;

  // ---- Output buffers ----
  let QM_dist    = new Float64Array(nPerm);
  let modQM_dist = (nMods > 0) ? new Float64Array(nPerm * nMods) : new Float64Array(0);

  // ---- Position 0: observed data ----
  QM_dist[0] = QM_obs;
  // For per-moderator: compute observed per-mod QM
  {
    let tau2_obs = estimateTau2(X, yi, vi, k, p, method, data.chi2Median);
    let w_obs = new Float64Array(k);
    for (let i = 0; i < k; i++) w_obs[i] = 1.0 / (vi[i] + tau2_obs);
    let res_obs = wlsSolve(X, yi, w_obs, k, p);
    if (res_obs !== null && nMods > 0) {
      let q0 = computeQMs(res_obs.V, res_obs.beta, p, pm1, omniIdxs, modRowArrays, nMods, testScale(test, X, yi, w_obs, res_obs.beta, k, p));
      // QM_obs might differ slightly from q0.QM_omni due to rounding; keep data.QM_obs
      for (let m = 0; m < nMods; m++) modQM_dist[0 * nMods + m] = q0.QM_mods[m];
    }
  }

  if (nPerm <= 1) {
    self.postMessage(
      { type: 'done', QM_dist: QM_dist, modQM_dist: modQM_dist, nPerm: nPerm, nMods: nMods },
      [QM_dist.buffer, modQM_dist.buffer]
    );
    return;
  }

  // ---- PRNG ----
  let rand = mulberry32(seed);

  // ---- Permutation index array ----
  let permIdx = new Int32Array(k);
  for (let i = 0; i < k; i++) permIdx[i] = i;

  // ---- X_perm buffer (flat k*p, reused each iteration) ----
  let X_perm = new Float64Array(k * p);

  // ---- Adaptive progress chunk ----
  let progressChunk = Math.max(1, Math.floor((nPerm - 1) / 100));

  for (let perm = 1; perm < nPerm; perm++) {
    // Fisher-Yates shuffle of permIdx
    fisherYates(permIdx, k, rand);

    // Build permuted design matrix:
    // intercept column stays 1; non-intercept columns come from row permIdx[i]
    for (let i = 0; i < k; i++) {
      X_perm[i * p] = 1.0;  // intercept (always 1)
      let srcRow = permIdx[i] * p;
      for (let j = 1; j < p; j++) {
        X_perm[i * p + j] = X[srcRow + j];
      }
    }

    // Re-estimate tau2 for permuted X (yi and vi fixed)
    let tau2_perm = estimateTau2(X_perm, yi, vi, k, p, method, data.chi2Median);

    // WLS with permuted X and re-estimated tau2
    let w_perm = new Float64Array(k);
    for (let i = 0; i < k; i++) w_perm[i] = 1.0 / (vi[i] + tau2_perm);
    let res = wlsSolve(X_perm, yi, w_perm, k, p);

    if (res === null) {
      QM_dist[perm] = NaN;
      for (let m = 0; m < nMods; m++) modQM_dist[perm * nMods + m] = NaN;
    } else {
      let q = computeQMs(res.V, res.beta, p, pm1, omniIdxs, modRowArrays, nMods, testScale(test, X_perm, yi, w_perm, res.beta, k, p));
      QM_dist[perm] = q.QM_omni;
      for (let m = 0; m < nMods; m++) modQM_dist[perm * nMods + m] = q.QM_mods[m];
    }

    // Progress
    if ((perm) % progressChunk === 0) {
      self.postMessage({ type: 'progress', done: perm, total: nPerm - 1, pct: perm / (nPerm - 1) });
    }
  }

  // ---- Transfer results (zero-copy) ----
  self.postMessage(
    { type: 'done', QM_dist: QM_dist, modQM_dist: modQM_dist, nPerm: nPerm, nMods: nMods },
    [QM_dist.buffer, modQM_dist.buffer]
  );
};
