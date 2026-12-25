// =============================================================================
// multivariate.js — Multivariate meta-analysis
// =============================================================================
// Exports:
//   vcalc(rows, opts)         — Step 1: block-diagonal within-study covariance V
//   mvMeta(rows, V, opts)     — Step 2: REML/ML estimation of the multivariate model
// =============================================================================

import { MIN_VAR } from "../core/constants.js";
import { normalCDF, normalQuantile, chiSquareCDF, tCDF, tCritical, fTailP, modValue } from "../core/utils.js";
import { cholFactor, cholLogDet, cholSolveVec, cholInverse, matInverse, logDet } from "../core/linalg.js";
// bfgs is imported from selection.js to avoid a circular dep through analysis.js.
// Safe: bfgs is only called inside mvMeta (a function body), never at module init.
import { bfgs } from "./selection.js";
import { uncorrelated, testable } from "./glmm-regression.js";

// =============================================================================
// Ψ (between-study covariance) parameterization
// =============================================================================

// Number of free parameters in Ψ for each structure.
function _nPsiParams(struct, P) {
  if (struct === "CS")   return 2;                 // [log τ², atanh ρ]
  if (struct === "Diag") return P;                 // [log τ²₁, ..., log τ²_P]
  if (struct === "UN")   return P * (P + 1) / 2;  // Cholesky factor of Ψ
  return 0;
}

// Recover P×P Ψ matrix from unconstrained parameter vector θ.
//
//   CS:   θ = [log τ², logit of ρ's position between −1/(P−1) and 1]; below −1/(P−1), Ψ is not
//             a covariance matrix. metafor does not have this limit.
//             Ψⱼₖ = τ² for j=k, ρτ² for j≠k
//   Diag: θ = [log τ²₁, ..., log τ²_P]
//             Ψ = diag(exp(θ))
//   UN:   θ = [log L₁₁, ..., log L_PP, L₂₁/u₂, L₃₁/u₃, L₃₂/u₃, ...]  (P log-diags + off-diags)
//             Ψ = LL'  (L lower-triangular, positive diagonal)
//             uᵢ = `units[i]`, the typical SE of outcome i, so that the search does not depend on the units of the data
const csRhoMin = P => -1 / (P - 1);

function _psiFromTheta(theta, struct, P, units) {
  if (struct === "CS") {
    const tau2 = Math.exp(theta[0]);
    const lo   = csRhoMin(P);
    const rho  = lo + (1 - lo) / (1 + Math.exp(-theta[1]));
    return Array.from({ length: P }, (_, j) =>
      Array.from({ length: P }, (_, k) => j === k ? tau2 : rho * tau2)
    );
  }
  if (struct === "Diag") {
    return Array.from({ length: P }, (_, j) => {
      const row = new Array(P).fill(0);
      row[j] = Math.exp(theta[j]);
      return row;
    });
  }
  // UN: build lower-triangular L from θ, then Ψ = LL'
  const L = Array.from({ length: P }, () => new Array(P).fill(0));
  for (let j = 0; j < P; j++) L[j][j] = Math.exp(theta[j]);
  let t = P;
  for (let i = 1; i < P; i++)
    for (let j = 0; j < i; j++)
      L[i][j] = units[i] * theta[t++];
  return Array.from({ length: P }, (_, i) =>
    Array.from({ length: P }, (_, j) => {
      let s = 0;
      for (let k = 0; k < P; k++) s += L[i][k] * L[j][k];
      return s;
    })
  );
}

// =============================================================================
// Starting value helpers
// =============================================================================

// Per-outcome DL-like τ² moment estimates (ignores cross-covariance).
// studyData: [{p, y, idx, Vmat}]  (internal format built in mvMeta)
function _initTau2(studyData, P) {
  const byOutcome = Array.from({ length: P }, () => []);
  for (const { y, idx, Vmat } of studyData) {
    for (let j = 0; j < idx.length; j++)
      byOutcome[idx[j]].push({ yi: y[j], vi: Vmat[j][j] });
  }
  return byOutcome.map(obs => {
    if (obs.length < 2) return 0.01;
    let W = 0, W2 = 0, Wmu = 0;
    for (const { vi } of obs) { const w = 1 / Math.max(vi, MIN_VAR); W += w; W2 += w * w; }
    for (const { yi, vi } of obs) Wmu += yi / Math.max(vi, MIN_VAR);
    const muFE = Wmu / W;
    const Q = obs.reduce((a, { yi, vi }) => a + (yi - muFE) ** 2 / Math.max(vi, MIN_VAR), 0);
    const c = W - W2 / W;
    const t = c > 0 ? Math.max(0, (Q - (obs.length - 1)) / c) : 0;
    return Math.max(MIN_VAR, t > 0 ? t : 0.01);
  });
}

// Starting points θ. The likelihood can have several maxima, so the search starts from several
// τ² (relative to the moment estimates and the sampling variances) and correlations.
function _startingThetas(struct, P, tau2_0, meanV, units) {
  const lo = csRhoMin(P);
  const base = tau2_0.map(t => Math.max(MIN_VAR, t));
  const wide = tau2_0.map(t => Math.max(MIN_VAR, t, 0.1 * meanV));
  const starts = [];
  for (const [t, rhos] of [[base, [0]], ...[1, 0.1, 5].map(c => [wide.map(t => t * c), [0, 0.6, 0.95, -0.4]])]) {
    if (struct === "Diag") { starts.push(t.map(Math.log)); continue; }
    for (const r of rhos) {
      const rho = Math.max(r, 0.8 * lo);
      if (struct === "CS") {
        const share = (rho - lo) / (1 - lo);
        starts.push([Math.log(t.reduce((a, b) => a + b, 0) / P), Math.log(share / (1 - share))]);
        continue;
      }
      const L = cholFactor(t.map((a, i) => t.map((b, j) => i === j ? a : rho * Math.sqrt(a * b))));
      if (L === null) continue;
      const theta = t.map((_, i) => Math.log(L[i][i]));
      for (let i = 1; i < P; i++) for (let j = 0; j < i; j++) theta.push(L[i][j] / units[i]);
      starts.push(theta);
    }
  }
  return starts;
}

// =============================================================================
// vcalc — block-diagonal within-study sampling covariance matrix
// =============================================================================
/**
 * Build block-diagonal within-study sampling covariance matrix V.
 *
 * Each unique study_id forms one block.  Within a block, the covariance
 * between outcomes j and k is:
 *   V[j,k] = rho * sqrt(vi_j * vi_k)   (constant-rho model, type="constant")
 *   V[j,j] = vi_j
 *
 * This matches metafor::vcalc(vi, cluster=study_id, obs=outcome_id, rho=rho).
 *
 * @param {Array<Object>} rows  Flat array of study observations.
 *   Required per row: vi (sampling variance), study_id, outcome_id.
 * @param {Object} [opts]
 *   opts.rho   {number}  Within-study between-outcome correlation (default 0.5).
 *                        Must satisfy -1 < rho < 1.
 *   opts.type  {string}  Correlation structure; only "constant" supported now.
 * @returns {{
 *   blocks:     Array<{studyId, outcomeIds, rows, k, matrix}>,
 *   n:          number,
 *   studyIds:   string[],
 *   outcomeIds: string[],
 *   rho:        number,
 *   type:       string,
 *   warnings:   string[]
 * }}
 *
 * Return fields:
 *   blocks      — one entry per unique study_id, in encounter order.
 *                 block.matrix is a p_i × p_i array (row-major 2-D JS array).
 *                 block.rows   is the deduplicated, ordered row subset.
 *   n           — total number of observations (sum of block.k).
 *   studyIds    — unique study IDs in encounter order.
 *   outcomeIds  — all unique outcome IDs encountered across all studies.
 *   warnings    — non-fatal diagnostic messages (singular blocks, duplicates, etc.).
 */
export function vcalc(rows, { rho = 0.5, type = "constant" } = {}) {
  const warnings = [];

  if (!isFinite(rho) || rho <= -1 || rho >= 1)
    warnings.push(`rho=${rho} is outside the open interval (-1, 1); V blocks may be singular`);
  if (type !== "constant") {
    warnings.push(`type="${type}" is not supported; falling back to "constant"`);
    type = "constant";
  }

  const studyMap = new Map();
  rows.forEach((row, i) => {
    const sid = row.study_id != null ? String(row.study_id) : `__s${i}`;
    const oid = row.outcome_id != null ? String(row.outcome_id) : `__o${i}`;
    if (!studyMap.has(sid)) studyMap.set(sid, []);
    studyMap.get(sid).push({ ...row, _sid: sid, _oid: oid });
  });

  const blocks = [];
  const allOutcomeIdSet = new Set();
  let n = 0;

  for (const [studyId, studyRows] of studyMap) {
    const seen = new Set();
    const uniqRows = [];
    for (const r of studyRows) {
      if (seen.has(r._oid)) {
        warnings.push(`study_id="${studyId}": duplicate outcome_id="${r._oid}" — keeping first occurrence`);
      } else {
        seen.add(r._oid);
        allOutcomeIdSet.add(r._oid);
        uniqRows.push(r);
      }
    }

    const p = uniqRows.length;
    n += p;

    const matrix = Array.from({ length: p }, (_, j) =>
      Array.from({ length: p }, (_, k) => {
        const vj = Math.max(uniqRows[j].vi ?? 0, MIN_VAR);
        const vk = Math.max(uniqRows[k].vi ?? 0, MIN_VAR);
        if (j === k) return vj;
        return rho * Math.sqrt(vj * vk);
      })
    );

    if (p > 1 && cholFactor(matrix) === null)
      warnings.push(`study_id="${studyId}": V block is not positive definite (check rho and vi values)`);

    blocks.push({ studyId, outcomeIds: uniqRows.map(r => r._oid), rows: uniqRows, k: p, matrix });
  }

  return { blocks, n, studyIds: [...studyMap.keys()], outcomeIds: [...allOutcomeIdSet], rho, type, warnings };
}

// The number of effects left on each outcome j after the fixed effects: nⱼ minus the coefficients that belong to j alone (its intercept, its own
// slopes), minus a part of each common slope: nⱼ / (the number of effects on the outcomes that share it). An outcome in which a moderator has one
// value has no part in its slope. This depends only on the design, not on ρ or the variances, and adds up to n − p over all outcomes.
function _effectsLeft(rowsOf, slopes, moderators) {
  const left = rowsOf.map(rows => rows.length - 1);
  for (const { key } of moderators) {
    const sharing = rowsOf.map((_, o) => o).filter(o => slopes !== "common" || rowsOf[o].some(r => Number(modValue(r, key)) !== Number(modValue(rowsOf[o][0], key))));
    const total = sharing.reduce((t, o) => t + rowsOf[o].length, 0);
    for (const o of sharing) left[o] -= slopes === "common" ? rowsOf[o].length / total : 1;
  }
  return left;
}

// The typical sampling variance of each outcome, for its I²: ṽⱼ = (effects left on j) / trⱼ(P), P = W − WX(X′WX)⁻¹X′W, W = V⁻¹, where trⱼ sums the
// diagonal elements of the effects on j. Without moderators it is (nⱼ − 1) / trⱼ(P), as on metafor's website ("I² for Multilevel and Multivariate Models").
// The website has no formula per outcome for a model with moderators: that a common slope is divided as in _effectsLeft() is a choice of this app.
// trⱼ(PV) is no substitute. It is the same without a common slope, but with one, PV is not symmetric, and with ρ near 1 the part of an outcome in the
// slope can be below 0 or above 1.
// NaN if nothing is left for an outcome, such as one with a single effect. viTypical is then the harmonic mean of its variances: it is only used to
// tell whether a τ² is negligible (sections.js), which has to work there too.
// V is block-diagonal: V = LL′ study by study, and no n×n matrix is inverted. With R = I − QQ′, where the columns of Q are L⁻¹X made orthonormal, P = L⁻ᵀRL⁻¹:
// Pᵢᵢ = |R L⁻¹eᵢ|². This is not a difference of large numbers, so it stays right if one variance is far smaller than the others.
function _typicalVariances(blocks, units, left) {
  const n = blocks.reduce((t, b) => t + b.idx.length, 0), p = blocks[0].X[0].length, Q = [];
  const dot = (a, b) => { let t = 0; for (let i = 0; i < n; i++) t += a[i] * b[i]; return t; };
  const project = z => { for (let pass = 0; pass < 2; pass++) for (const q of Q) { const c = dot(q, z); for (let i = 0; i < n; i++) z[i] -= c * q[i]; } return z; };
  // L⁻¹z for the effects of one study
  const solveL = (L, z) => { const out = []; for (let i = 0; i < z.length; i++) { let t = z[i]; for (let j = 0; j < i; j++) t -= L[i][j] * out[j]; out.push(t / L[i][i]); } return out; };
  for (let c = 0; c < p; c++) {
    const z = project(Float64Array.from(blocks.flatMap(b => solveL(b.L, b.X.map(row => row[c]))))), size = Math.sqrt(dot(z, z));
    if (size > 0) Q.push(z.map(v => v / size));
  }
  const traceP = units.map(() => 0);
  let start = 0;
  for (const { idx, L } of blocks) {
    idx.forEach((o, i) => {
      const z = new Float64Array(n);
      solveL(L, idx.map((_, j) => +(i === j))).forEach((v, j) => { z[start + j] = v; });
      const whole = dot(z, z), rest = dot(project(z), z);
      if (rest > 1e-24 * whole) traceP[o] += rest;                       // below it is only rounding error: the model fits this effect exactly
    });
    start += idx.length;
  }
  const typical = units.map((_, o) => left[o] > 1e-9 && traceP[o] > 0 ? left[o] / traceP[o] : NaN);
  return { typical, viTypical: typical.map((v, o) => Number.isNaN(v) ? units[o] ** 2 : v) };
}

// =============================================================================
// mvMeta — multivariate random-effects meta-analysis (REML or ML)
// =============================================================================
/**
 * Fit the multivariate random-effects model:
 *
 *   yᵢ ~ N(Xᵢβ, Vᵢ + ZᵢΨZᵢ')
 *
 *   yᵢ  — pᵢ-vector of outcomes for study i
 *   Vᵢ  — known pᵢ×pᵢ sampling covariance block (from vcalc)
 *   Ψ   — P×P unknown between-study covariance matrix
 *   Xᵢ  — pᵢ×P design matrix (intercept-per-outcome in the base model)
 *   Zᵢ  — selection matrix linking study i's outcomes to the full P-vector
 *
 * Estimates Ψ by maximising the (RE)ML log-likelihood via BFGS.
 * Fixed effects β̂ are concentrated out analytically at each iteration.
 *
 * @param {Array}  rows  Flat array of study observations (same rows passed to vcalc).
 *                       Required fields: yi, vi, study_id, outcome_id.
 * @param {Object} V     vcalc() return object.
 * @param {Object} [opts]
 *   opts.struct  {"CS"|"Diag"|"UN"}  Ψ structure (default "CS").
 *   opts.method  {"REML"|"ML"}       Estimation method (default "REML").
 *   opts.alpha   {number}            Significance level for CIs (default 0.05).
 * @returns {Object}  The estimates, tests and fit indices (see the return statement), or { error, ... }.
 */
export function mvMeta(rows, V, opts = {}) {
  const {
    struct    = "CS",
    method    = "REML",
    ciMethod  = "normal",  // "normal" (z/Wald) | "t" (t-distribution, df = n − q_total)
    alpha     = 0.05,
    moderators = [],   // [{key, type}] — continuous moderators only for now
    slopes    = "separate",  // "separate" (one slope per outcome) | "common" (shared slope)
  } = opts;

  const mvErr = msg => ({
    error: msg, beta: [], se: [], ci: [], z: [], pval: [], tau2: [],
    Psi: null, QM: NaN, QE: NaN, k: NaN,
    convergence: { converged: false, iters: 0, maxIters: 500, reason: 'max_iters', source: 'bfgs_mvMeta' },
  });

  // ---- Validate inputs ----
  if (!V || !Array.isArray(V.blocks) || V.blocks.length === 0)
    return mvErr('V must be a vcalc() result with at least one block');
  if (!["CS", "Diag", "UN"].includes(struct))
    return mvErr(`struct must be "CS", "Diag", or "UN" (got "${struct}")`);
  if (!["REML", "ML"].includes(method))
    return mvErr(`method must be "REML" or "ML" (got "${method}")`);

  const k = V.blocks.length;    // number of studies
  const P = V.outcomeIds.length; // number of unique outcomes
  const n = V.n;                 // total observations

  if (P < 2)
    return mvErr('mvMeta requires at least 2 outcomes; use meta() for univariate analysis');
  if (k < 3)
    return mvErr('mvMeta requires at least 3 studies');

  // Warn if model may be overparameterised
  const nPsiPar = _nPsiParams(struct, P);
  const warnings = [...V.warnings];

  // Pairs of outcomes that at least one study reports together. Without such a study, the data
  // say nothing about the between-study correlation of the two outcomes.
  const pairs = new Set();
  for (const { rows } of V.blocks) {
    const ids = rows.map(r => V.outcomeIds.indexOf(r._oid));
    for (const i of ids) for (const j of ids) if (i < j) pairs.add(i * P + j);
  }
  if (struct !== "Diag" && pairs.size === 0)
    warnings.push("No study reports two outcomes, so the between-study correlation cannot be estimated");
  else if (struct === "UN" && pairs.size < P * (P - 1) / 2)
    warnings.push("Some outcomes are never reported in the same study; their between-study correlation cannot be estimated (NA)");
  if (k < P + nPsiPar)
    warnings.push(`Only ${k} studies for ${P} outcomes + ${nPsiPar} Ψ parameters — results may be unreliable`);

  // Validate all yi/vi
  for (const block of V.blocks) {
    for (const r of block.rows) {
      if (!isFinite(r.yi) || !isFinite(r.vi) || r.vi <= 0)
        return mvErr(`Invalid yi=${r.yi} or vi=${r.vi} in study "${block.studyId}", outcome "${r._oid}"`);
    }
  }

  // ---- Build per-study data objects ----
  const outcomeIdx = new Map(V.outcomeIds.map((id, i) => [id, i]));

  // q_total = number of fixed-effect columns in X
  //   no moderators: q_total = P (one intercept per outcome)
  //   separate slopes: P + P * q  (each outcome gets its own slope per moderator)
  //   common slopes:   P + q      (one shared slope per moderator)
  const q = moderators.length;
  const q_total = q === 0 ? P
                : slopes === "common" ? P + q
                : P + P * q;   // separate

  // Column names for beta
  const betaNames = V.outcomeIds.map(id => String(id));
  if (q > 0) {
    if (slopes === "common") {
      for (const m of moderators) betaNames.push(m.key);
    } else {
      for (const m of moderators)
        for (const id of V.outcomeIds) betaNames.push(`${id}:${m.key}`);
    }
  }

  // Build X row (q_total-vector) for one observation:
  //   j = global outcome index, row = raw data row with moderator fields
  function _xrow(j, row) {
    const xr = new Float64Array(q_total);
    xr[j] = 1;
    for (let m = 0; m < q; m++) {
      const val = Number(modValue(row, moderators[m].key));
      if (slopes === "common") {
        xr[P + m] = val;
      } else {
        xr[P + m * P + j] = val;
      }
    }
    return xr;
  }

  const studyData = V.blocks.map(block => ({
    p:     block.k,
    y:     block.rows.map(r => r.yi),
    idx:   block.outcomeIds.map(oid => outcomeIdx.get(oid)),
    Vmat:  block.matrix,
    Xrows: block.rows.map(r => _xrow(outcomeIdx.get(r._oid), r)),
  }));

  // Everything is calculated with uncorrelated columns Z in place of X, as in metaRegression(): β = back·γ. With X itself, rounding errors are large
  // if columns are almost collinear, such as a year and its interaction. The likelihood is the same, also with REML: |X'Ω⁻¹X| / |X'X| does not change.
  const basis = uncorrelated(studyData.flatMap(s => s.Xrows.map(xr => Array.from(xr))));
  if (!basis) return mvErr("The moderators are collinear: a column of the design matrix depends on the others");
  const { Z: zRows, back } = basis;
  let used = 0;
  for (const s of studyData) s.Xrows = s.Xrows.map(() => zRows[used++]);

  // ---- Starting values ----
  const tau2_0 = _initTau2(studyData, P);
  const meanV  = studyData.reduce((s, { Vmat }) => s + Vmat.reduce((a, row, j) => a + row[j], 0), 0) / n;
  const units  = Array.from({ length: P }, (_, i) => {         // from the harmonic mean, so one very imprecise study does not matter
    const w = studyData.flatMap(({ idx, Vmat }) => idx.flatMap((o, j) => o === i ? [1 / Vmat[j][j]] : []));
    return Math.sqrt(w.length / w.reduce((a, b) => a + b, 0));
  });

  // ---- Concentrated (RE)ML log-likelihood ----
  // Returns negative log-likelihood (positive) for minimisation by BFGS.
  // Fixed effects β are concentrated out analytically at each θ.
  function negLogLik(theta) {
    const Psi = _psiFromTheta(theta, struct, P, units);

    let logDetSum = 0;
    let yOy = 0;
    const XOX = Array.from({ length: q_total }, () => new Array(q_total).fill(0));
    const XOy = new Array(q_total).fill(0);

    for (const { p, y, idx, Vmat, Xrows } of studyData) {
      // Σᵢ = Vᵢ + Ψᵢ  (Ψᵢ is the pᵢ×pᵢ submatrix of Ψ)
      const Sigma = Array.from({ length: p }, (_, j) =>
        Array.from({ length: p }, (_, k) => Vmat[j][k] + Psi[idx[j]][idx[k]])
      );

      const L = cholFactor(Sigma);
      if (L === null) return 1e10;           // step rejected; the search goes on

      logDetSum += cholLogDet(L);

      const Oiy = cholSolveVec(L, y);           // Σᵢ⁻¹yᵢ
      for (let j = 0; j < p; j++) yOy += y[j] * Oiy[j];

      // X'Ω⁻¹y += Xᵢ' (Σᵢ⁻¹yᵢ)
      for (let j = 0; j < p; j++) {
        const xrj = Xrows[j];
        for (let c = 0; c < q_total; c++) XOy[c] += xrj[c] * Oiy[j];
      }

      // X'Ω⁻¹X += Xᵢ' Σᵢ⁻¹ Xᵢ  (via Σᵢ⁻¹ Xᵢ intermediate)
      const Oi = cholInverse(L);                // Σᵢ⁻¹  (full pᵢ×pᵢ)
      for (let j = 0; j < p; j++) {
        const OiXrow = new Float64Array(q_total);
        for (let kk = 0; kk < p; kk++) {
          const oijk = Oi[j][kk];
          const xrk = Xrows[kk];
          for (let c = 0; c < q_total; c++) OiXrow[c] += oijk * xrk[c];
        }
        const xrj = Xrows[j];
        for (let c1 = 0; c1 < q_total; c1++)
          for (let c2 = 0; c2 < q_total; c2++)
            XOX[c1][c2] += xrj[c1] * OiXrow[c2];
      }
    }

    const XOXinv = matInverse(XOX);
    if (XOXinv === null) return 1e10;

    // Q = y'Ω⁻¹y − (X'Ω⁻¹y)'β̂  =  yOy − XOy'·XOXinv·XOy
    let crossTerm = 0;
    for (let j = 0; j < q_total; j++) {
      let s = 0;
      for (let kk = 0; kk < q_total; kk++) s += XOXinv[j][kk] * XOy[kk];
      crossTerm += XOy[j] * s;
    }
    const Q = Math.max(0, yOy - crossTerm);

    // Concentrated log L (without −n/2·log(2π) constant — omitted, cancels in optimisation)
    let logL = -0.5 * (logDetSum + Q);

    // REML correction: −½ log|X'Ω⁻¹X|
    if (method === "REML") {
      const ld = logDet(XOX);
      if (!isFinite(ld)) return 1e10;
      logL -= 0.5 * ld;
    }

    return isFinite(logL) ? -logL : 1e10;
  }

  // ---- Optimise ----
  // The highest maximum; of fits that are equally good, one that converged. Close to a maximum, rounding can stop a search just before it counts as converged.
  const fits = _startingThetas(struct, P, tau2_0, meanV, units).map(start => bfgs(negLogLik, start, { maxIter: 500, gtol: 1e-6 })).sort((a, b) => a.fval - b.fval);
  const res  = fits.find(fit => fit.converged && fit.fval < fits[0].fval + 1e-6) ?? fits[0];
  const thetaStar = res.x;
  const Psi = _psiFromTheta(thetaStar, struct, P, units);

  // ---- Final accumulation pass at θ* ----
  // Re-run the likelihood components to extract β̂, XOXinv, QE, logLik.
  let logDetSum = 0, yOy = 0;
  const XOX = Array.from({ length: q_total }, () => new Array(q_total).fill(0));
  const XOy = new Array(q_total).fill(0);

  for (const { p, y, idx, Vmat, Xrows } of studyData) {
    const Sigma = Array.from({ length: p }, (_, j) =>
      Array.from({ length: p }, (_, kk) => Vmat[j][kk] + Psi[idx[j]][idx[kk]])
    );
    const L = cholFactor(Sigma);
    if (L === null) return mvErr('Cholesky factorisation failed at converged parameters');
    logDetSum += cholLogDet(L);
    const Oiy = cholSolveVec(L, y);
    for (let j = 0; j < p; j++) yOy += y[j] * Oiy[j];
    for (let j = 0; j < p; j++) {
      const xrj = Xrows[j];
      for (let c = 0; c < q_total; c++) XOy[c] += xrj[c] * Oiy[j];
    }
    const Oi = cholInverse(L);
    for (let j = 0; j < p; j++) {
      const OiXrow = new Float64Array(q_total);
      for (let kk = 0; kk < p; kk++) {
        const oijk = Oi[j][kk];
        const xrk = Xrows[kk];
        for (let c = 0; c < q_total; c++) OiXrow[c] += oijk * xrk[c];
      }
      const xrj = Xrows[j];
      for (let c1 = 0; c1 < q_total; c1++)
        for (let c2 = 0; c2 < q_total; c2++)
          XOX[c1][c2] += xrj[c1] * OiXrow[c2];
    }
  }

  const XOXinv = matInverse(XOX);
  if (XOXinv === null) return mvErr('Singular information matrix X\'Ω⁻¹X at converged parameters');

  // Fixed effects γ̂ = (Z'Ω⁻¹Z)⁻¹ Z'Ω⁻¹y (from here on, X in a name is Z), and β̂ = back·γ̂
  const times = (row, v) => row.reduce((s, x, j) => s + x * v[j], 0);
  const gamma = XOXinv.map(row => times(row, XOy));
  const beta  = back.map(row => times(row, gamma));
  const se    = back.map(row => Math.sqrt(Math.max(0, times(row, XOXinv.map(v => times(v, row))))));

  // Residual df: total observations minus fixed-effect parameters.
  // Matches metafor rma.mv(test="t") default df.
  const df_residual = n - q_total;

  const z    = beta.map((b, j) => se[j] > 0 ? b / se[j] : NaN);
  let crit, ci, pval, dist;
  if (ciMethod === "t" && df_residual > 0) {
    crit  = tCritical(df_residual, alpha);
    ci    = beta.map((b, j) => [b - crit * se[j], b + crit * se[j]]);
    pval  = z.map(zi => isFinite(zi) ? 2 * tCDF(-Math.abs(zi), df_residual) : NaN);
    dist  = "t";
  } else {
    crit  = normalQuantile(1 - alpha / 2);
    ci    = beta.map((b, j) => [b - crit * se[j], b + crit * se[j]]);
    pval  = z.map(zi => isFinite(zi) ? 2 * (1 - normalCDF(Math.abs(zi))) : NaN);
    dist  = "z";
  }

  // y'Ω⁻¹X(X'Ω⁻¹X)⁻¹X'Ω⁻¹y, for the residual y'Ω⁻¹y − crossTerm in logL below
  let crossTerm = 0;
  for (let j = 0; j < q_total; j++) {
    let s = 0;
    for (let kk = 0; kk < q_total; kk++) s += XOXinv[j][kk] * XOy[kk];
    crossTerm += XOy[j] * s;
  }
  // QM — omnibus Wald test at Ω = V + ZΨ*Z'. With moderators it tests only their coefficients
  // (columns P and up); without, it tests all pooled effects. Same rule as metafor's rma(), and as
  // rma.mv() with btt = the moderator coefficients. By default rma.mv() also tests the pooled effects here,
  // because the model has no intercept.
  const first = q_total > P ? P : 0;
  const tested = testable({ inside: { back, gamma, vcov: XOXinv } }, beta.map((_, j) => j).slice(first));
  const bTest = tested ? tested.beta : [];
  const covInv = tested && matInverse(tested.vcov);
  const QM    = covInv
    ? Math.max(0, bTest.reduce((s, bi, i) => s + bi * bTest.reduce((t, bj, j) => t + covInv[i][j] * bj, 0), 0))
    : NaN;
  const df_QM = q_total - first;
  const pQM   = isFinite(QM) ? 1 - chiSquareCDF(QM, df_QM) : NaN;
  // F-test equivalent (used when ciMethod === "t"): F = QM/df_QM ~ F(df_QM, df_residual)
  const Fstat = df_QM > 0 ? QM / df_QM : NaN;
  const pF    = (ciMethod === "t" && df_residual > 0 && isFinite(Fstat))
                ? fTailP(Fstat, df_QM, df_residual) : NaN;
  const residOmega  = Math.max(0, yOy - crossTerm);   // used only for logLik below

  // QE — Cochran residual heterogeneity test, evaluated at Ψ = 0 (V only).
  // Matches metafor rma.mv() QE definition:
  //   "test of (residual) heterogeneity ... random effects removed"
  //   QE = y'(V⁻¹ − V⁻¹X(X'V⁻¹X)⁻¹X'V⁻¹)y
  let yVy = 0;
  const XVX = Array.from({ length: q_total }, () => new Array(q_total).fill(0));
  const XVy = new Array(q_total).fill(0);
  const blocks = [];                           // per study: the outcomes of its effects, the Cholesky factor of its V, and its rows of X
  for (const { p, y, idx, Vmat, Xrows } of studyData) {
    const Lv = cholFactor(Vmat);
    if (Lv === null) continue;                 // V validated at entry; shouldn't happen
    blocks.push({ idx, L: Lv, X: Xrows });
    const Viy = cholSolveVec(Lv, y);
    for (let j = 0; j < p; j++) yVy += y[j] * Viy[j];
    for (let j = 0; j < p; j++) {
      const xrj = Xrows[j];
      for (let c = 0; c < q_total; c++) XVy[c] += xrj[c] * Viy[j];
    }
    const Vi = cholInverse(Lv);
    for (let j = 0; j < p; j++) {
      const ViXrow = new Float64Array(q_total);
      for (let kk = 0; kk < p; kk++) {
        const vik = Vi[j][kk];
        const xrk = Xrows[kk];
        for (let c = 0; c < q_total; c++) ViXrow[c] += vik * xrk[c];
      }
      const xrj = Xrows[j];
      for (let c1 = 0; c1 < q_total; c1++)
        for (let c2 = 0; c2 < q_total; c2++)
          XVX[c1][c2] += xrj[c1] * ViXrow[c2];
    }
  }
  const XVXinv = matInverse(XVX);
  let crossTermV = 0;
  if (XVXinv) {
    for (let j = 0; j < q_total; j++) {
      let s = 0;
      for (let kk = 0; kk < q_total; kk++) s += XVXinv[j][kk] * XVy[kk];
      crossTermV += XVy[j] * s;
    }
  }
  const QE    = Math.max(0, yVy - crossTermV);
  const df_QE = df_residual;  // n − q_total
  const pQE   = df_QE > 0 ? 1 - chiSquareCDF(QE, df_QE) : NaN;

  // Between-study correlation matrix: corPsi[i][j] = Psi[i][j] / sqrt(Psi[i][i] * Psi[j][j])
  const corPsi = Array.from({ length: P }, (_, i) =>
    Array.from({ length: P }, (_, j) => {
      if (i === j) return 1;
      if (struct === "UN" && !pairs.has(Math.min(i, j) * P + Math.max(i, j))) return NaN;
      const denom = Math.sqrt(Math.max(0, Psi[i][i]) * Math.max(0, Psi[j][j]));
      if (denom < 1e-15) return 0;
      return Psi[i][j] / denom;
    })
  );

  const rowsOf = V.outcomeIds.map(id => V.blocks.flatMap(b => b.rows.filter(r => r._oid === id)));
  const { typical, viTypical } = _typicalVariances(blocks, units, _effectsLeft(rowsOf, slopes, moderators));
  const I2 = typical.map((v, o) => 100 * Math.max(0, Psi[o][o]) / (Math.max(0, Psi[o][o]) + v));

  // Full log-likelihood at (β̂, Ψ*):  −½[n·log(2π) + log|Ω| + y'Ω⁻¹y − crossTerm]
  let logL = -0.5 * (n * Math.log(2 * Math.PI) + logDetSum + residOmega);
  if (method === "REML") {
    logL -= 0.5 * logDet(XOX);
    // REML normalizing constant: +q_total/2·log(2π) + ½·log|X'X|
    // (here Z'Z = n·I)
    logL += q_total / 2 * Math.log(2 * Math.PI) + q_total / 2 * Math.log(n);
  }

  // AIC / BIC
  // Parameters: fixed effects + variance parameters. Observations: n for ML, n − q_total for REML.
  // A correlation that no study informs is not counted. Same definitions as metafor's rma.mv(). REML values are only comparable between models with
  // the same fixed effects.
  const nPairs  = P * (P - 1) / 2;
  const nKnown  = struct === "UN" ? pairs.size : Math.min(1, pairs.size);
  const nParamsFit = q_total + nPsiPar - (struct === "Diag" ? 0 : (struct === "UN" ? nPairs : 1) - nKnown);
  const nObs = method === "ML" ? n : n - q_total;
  const nObsC = Math.max(nObs, nParamsFit + 2);
  const AIC  = -2 * logL + 2 * nParamsFit;
  const BIC  = -2 * logL + Math.log(nObs) * nParamsFit;
  const AICc = -2 * logL + 2 * nParamsFit * nObsC / (nObsC - nParamsFit - 1);

  // tau2 = diagonal of Ψ; rho_between = off-diagonal / τ² for CS
  const tau2 = V.outcomeIds.map((_, o) => Math.max(0, Psi[o][o]));
  const rho_between = struct !== "CS" ? undefined : pairs.size === 0 ? NaN : Psi[0][1] / Psi[0][0];

  return {
    // Fixed effects (one entry per outcome, same order as V.outcomeIds)
    beta,
    se,
    ci,
    z,
    pval,
    betaNames,
    outcomeIds: V.outcomeIds,

    // Between-study covariance
    Psi,
    corPsi,
    tau2,
    rho_between,

    // Omnibus Wald/F test (moderators, or all pooled effects if there are none)
    QM, df_QM, pQM,   // χ²-based (always available)
    Fstat, pF,        // F-based (defined when ciMethod === "t")

    // Residual heterogeneity
    QE, df_QE, pQE,

    // Per-outcome I² (NaN if it cannot be calculated), and the typical sampling variance it is computed with (always a number)
    I2, viTypical,

    // Fit
    logLik: logL,
    AIC, BIC, AICc,

    // Model metadata
    k, n, P,
    struct, method, ciMethod, slopes,
    dist, df: df_residual,
    convergence: { converged: res.converged, iters: res.iters, maxIters: 500,
                   reason: res.converged ? null : 'max_iters',
                   source: 'bfgs_mvMeta_' + method },
    optimizer: { iters: res.iters, gnorm: res.gnorm },
    warnings,
  };
}
