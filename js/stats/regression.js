// =============================================================================
// regression.js — subgroup analysis, heterogeneity CIs, RCS helpers,
//                 meta-regression, location-scale model, RVE, three-level MA
//
// metaRegression() with method "GLMM" fits a generalized linear mixed model to the counts: the fit is in glmm-regression.js, and its tests, I²,
// VIFs and fit indices are here, from the same functions as those of the other methods.
// =============================================================================

// Circular imports — safe: these are only called inside function bodies.
import { meta, glmmSubset, robustWlsResult, robustOf, robustTest, validStudies, resolveClusterIds, groupByCluster } from "./analysis.js";
import { tau2Core_REML, tau2Core_ML, tau2Core_PM, tau2Core_DL, tau2Core_HS, tau2Core_HE, tau2Core_SJ, tau2Core_GENQ, tau2Core_GENQM, tau2Step } from "./tau2.js";
import { wls, wlsCholesky, cholFactor, matInverse, logDet, numericalHessian, diagSE } from "../core/linalg.js";
import { normalCDF, normalQuantile, tCDF, tCritical, fTailP, chiSquareCDF, chiSquareQuantile, median, sum, bisect, modValue, withoutNoise, fromTypical, typicalVariance as typicalOf } from "../core/utils.js";
import { bfgs } from "./selection.js";
import { select, likelihood } from "./glmm-core.js";
import { glmmRegression, uncorrelated, independent, testable, testRows, spanOf, split } from "./glmm-regression.js";

// ================= SUBGROUP =================
// Pools each group, and tests the difference between groups with Q between = Q total − Q within.
// With method "GLMM", which needs `type`, every pooled result is a GLMM and every Q a likelihood ratio test. k and the df then count only studies
// with information about the effect (kLeftOut: the others). A group without any has k = 0 and no estimate, and does not count in G and the df. If a group with
// such studies has no estimate, there is no Q between either.
export function subgroupAnalysis(studies, method="REML", ciMethod="normal", alpha=0.05, type=null) {
  const usable = studies.filter(s => s && isFinite(s.yi) && isFinite(s.vi));
  const valid = usable.filter(s => String(s.group ?? "").trim()), kNoGroup = usable.length - valid.length;
  if(valid.length < 2) return null;
  const groups = new Map();                           // in the order of the studies; an object would put names such as "2" first
  valid.forEach(s => { const g = String(s.group).trim(); if(!groups.has(g)) groups.set(g, []); groups.get(g).push(s); });
  const groupNames = [...groups.keys()];
  if(groupNames.length < 2) return null;
  const isGLMM = method === "GLMM";
  const pool = s => isGLMM ? glmmSubset(s, type, ciMethod, alpha) : meta(s, method, ciMethod, alpha);
  const overall = pool(valid);
  const sgCrit = normalQuantile(1 - alpha / 2);
  const results = Object.create(null);                // no inherited names: a group can have any name
  let Qwithin_sum = 0;
  groupNames.forEach(g => {
    const groupStudies = groups.get(g);
    let res;
    if(groupStudies.length === 1 && !isGLMM){
      const s = groupStudies[0];
      res = {
        RE: s.yi,
        se: Math.sqrt(s.vi),
        ciLow: s.yi - sgCrit * Math.sqrt(s.vi),
        ciHigh: s.yi + sgCrit * Math.sqrt(s.vi),
        tau2: 0,
        I2: 0,
        Q: 0
      };
    } else {
      res = pool(groupStudies);
    }
    results[g] = {
      k: isGLMM ? res.k : groupStudies.length,
      y: res.RE,
      se: res.seRE ?? res.se ?? Math.sqrt(res.vi ?? 0),
      ci: { lb: res.ciLow, ub: res.ciHigh },
      tau2: res.tau2 ?? 0,
      I2: res.I2 ?? 0,
      ...(isGLMM ? { kLeftOut: res.kLeftOut } : {})
    };
    if(isGLMM ? res.k > 0 : isFinite(res.Q)) Qwithin_sum += res.Q;
  });
  if(isGLMM){
    const G = Object.values(results).filter(r => r.k > 0).length, df = G - 1;
    const Qbetween = df > 0 ? Math.max(0, overall.Q - Qwithin_sum) : NaN;        // NaN if one of them is
    return { groups: results, groupNames, Qtotal: overall.Q, Qwithin: Qwithin_sum, Qbetween, df, p: isNaN(Qbetween) ? NaN : 1 - chiSquareCDF(Qbetween, df),
             k: overall.k, kLeftOut: overall.kLeftOut, G, kNoGroup, isGLMM };
  }
  const Qtotal = isFinite(overall.Q) ? overall.Q : 0;
  let Qbetween = Qtotal - Qwithin_sum;
  if(!isFinite(Qbetween) || Qbetween < 0) Qbetween = 0;
  const df = groupNames.length - 1;
  const p = 1 - chiSquareCDF(Qbetween, df);
  return { groups: results, groupNames, Qtotal, Qwithin: Qwithin_sum, Qbetween, df, p, k: valid.length, G: groupNames.length, kNoGroup };
}

// ================= Q-PROFILE HETEROGENEITY CIs =================
// Weighted Q statistic as a function of τ². Monotone decreasing in τ²;
// equals Q_FE when τ² = 0.
function qProfile(tau2, studies) {
  const w  = studies.map(d => 1 / (d.vi + tau2));
  const W  = sum(w);
  const mu = studies.reduce((acc, d, i) => acc + w[i] * d.yi, 0) / W;
  return studies.reduce((acc, d, i) => acc + w[i] * (d.yi - mu) ** 2, 0);
}

// Q-profile (Viechtbauer 2007): the interval of τ² holds the values at which Q(τ²), which falls as τ² grows, lies between the two quantiles of χ² with df.
// start: the first τ² above 0 that the search tries, doubled until it is far enough. A limit is then right to about start·2⁻⁶⁴, or better if it is above start.
// Returns { lower, upper, empty }. empty: Q(0) is not above the lower quantile, so no τ² > 0 fits, and `upper` is only what is left of the search towards 0.
export function qProfileLimits(Q, df, alpha, start) {
  const chiLo = chiSquareQuantile(alpha / 2,       df);  // lower quantile (small x)
  const chiHi = chiSquareQuantile(1 - alpha / 2,   df);  // upper quantile (large x)

  const Q0 = Q(0);

  // --- Lower τ² bound: Q(lower) = chiHi ---
  // Q is decreasing; if Q(0) ≤ chiHi, no positive solution → 0.
  // Q(τ²) ≤ Σ(yᵢ − ȳ)²/τ², so doubling always finds a τ² where Q is below a positive value.
  let lower;
  if (Q0 <= chiHi) {
    lower = 0;
  } else {
    let lo = 0, hi = start;
    while (Q(hi) > chiHi) hi *= 2;
    lower = bisect(mid => Q(mid) - chiHi, lo, hi);
  }

  // --- Upper τ² bound: Q(upper) = chiLo ---
  // Q → 0 as τ² → ∞, so a solution always exists when chiLo > 0.
  let upper;
  if (!isFinite(chiLo) || chiLo <= 0) {
    upper = Infinity;
  } else {
    let hi = start;
    while (Q(hi) > chiLo) hi *= 2;
    upper = bisect(mid => Q(mid) - chiLo, lower, hi);
  }

  return { lower, upper, empty: Q0 <= chiLo };
}

// Q-profile 95% CI for τ², I², H² (Viechtbauer 2007), see qProfileLimits().
//
// Returns: { tauCI: [lo, hi], I2CI: [lo, hi], H2CI: [lo, hi] }
//   tauCI  — 95% CI for τ² on the variance scale
//   I2CI   — corresponding I² (%) bounds
//   H2CI   — corresponding H² bounds
export function heterogeneityCIs(studies, tau2, alpha = 0.05) {
  const k = studies.length;
  if (k < 2) return { tauCI: [0, NaN], I2CI: [0, NaN], H2CI: [1, NaN] };

  const df = k - 1;
  const { lower: tau2_lo, upper: tau2_hi } = qProfileLimits(t => qProfile(t, studies), df, alpha, Math.max(tau2, 1));

  // --- I² and H² CIs ---
  // Convert τ²CI bounds to I²/H²CI using the τ²-based formula
  // (Higgins & Thompson 2002, Stat Med 21:1539–1558, eq. 6 and 9):
  //   c          = Σwᵢ − Σwᵢ²/Σwᵢ        — H&T eq. 6 (wᵢ = 1/vᵢ)
  //   σ²_typical = (k−1) / c              — H&T eq. 9 rearranged
  //   I²         = τ² / (τ² + σ²_typical) × 100 %
  //   H²         = τ² / σ²_typical + 1
  // Using c (not Σwᵢ) in the denominator matches metafor's confint() and the
  // Higgins & Thompson paper; it gives larger σ²_typical, hence smaller I²/H²
  // CI upper bounds, especially when study weights are heterogeneous.
  const sumWFE  = studies.reduce((acc, d) => acc + 1 / d.vi,          0);
  const sumWFE2 = studies.reduce((acc, d) => acc + 1 / (d.vi * d.vi), 0);
  const c       = sumWFE - sumWFE2 / sumWFE;
  const sigma2  = c > 0 ? df / c : df / sumWFE;

  const toI2 = t => 100 * t / (t + sigma2);
  const toH2 = t => t / sigma2 + 1;

  return {
    tauCI: [tau2_lo, tau2_hi],
    I2CI:  [toI2(tau2_lo), isFinite(tau2_hi) ? toI2(tau2_hi) : 100],
    H2CI:  [toH2(tau2_lo), isFinite(tau2_hi) ? toH2(tau2_hi) : Infinity]
  };
}

// ================= RESTRICTED CUBIC SPLINE HELPERS =================
/**
 * Compute knot positions for a restricted cubic spline using Harrell's
 * recommended percentile-based placement.
 *   3 knots → {10, 50, 90}th percentiles
 *   4 knots → {5, 35, 65, 95}th percentiles
 *   5 knots → {5, 27.5, 50, 72.5, 95}th percentiles
 * @param {number[]} values - array of predictor values (NaN entries ignored)
 * @param {number}   nKnots - 3, 4, or 5
 * @returns {number[]} sorted knot positions
 */
export function rcsKnots(values, nKnots) {
  const pctMap = {
    3: [10, 50, 90],
    4: [5, 35, 65, 95],
    5: [5, 27.5, 50, 72.5, 95],
  };
  const pcts = pctMap[nKnots];
  if (!pcts) throw new Error(`rcsKnots: nKnots must be 3, 4, or 5; got ${nKnots}`);

  const sorted = values.filter(isFinite).slice().sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return pcts.map(() => NaN);

  const knots = pcts.map(p => {
    const idx = (p / 100) * (n - 1);
    const lo  = Math.floor(idx);
    const hi  = Math.ceil(idx);
    return lo === hi ? sorted[lo] : sorted[lo] + (idx - lo) * (sorted[hi] - sorted[lo]);
  });

  // rcsBasis divides by (last knot − second-to-last knot); guard before caller hits NaN.
  if (knots[nKnots - 1] === knots[nKnots - 2])
    throw new Error(`RCS requires ${nKnots} distinct knot positions — moderator has too few unique values. Use fewer knots or a linear term.`);

  return knots;
}

/**
 * Evaluate the restricted cubic spline (RCS) nonlinear basis columns for a
 * single x value given a set of knots, using Harrell's formula.
 *
 * For k knots t[0]…t[k-1], produces k-2 nonlinear columns φ₁…φ_{k-2}:
 *   φ_j(x) = (x − t_j)³₊
 *             − (t_{k-1} − t_j)/(t_{k-1} − t_{k-2}) · (x − t_{k-2})³₊
 *             + (t_{k-2} − t_j)/(t_{k-1} − t_{k-2}) · (x − t_{k-1})³₊
 * for j = 0, 1, …, k-3.
 *
 * Note: the linear term (x itself) is NOT included here; buildDesignMatrix
 * adds x as its own column and then appends the rcsBasis columns.
 *
 * @param {number}   x     - predictor value
 * @param {number[]} knots - k knot positions (k = 3, 4, or 5)
 * @returns {number[]} array of k-2 nonlinear basis values
 */
export function rcsBasis(x, knots) {
  const k   = knots.length;          // total number of knots
  const tk  = knots[k - 1];          // last knot
  const tk1 = knots[k - 2];          // second-to-last knot
  const denom = tk - tk1;

  const pos3 = t => {
    const d = x - t;
    return d > 0 ? d * d * d : 0;
  };

  const result = [];
  for (let j = 0; j <= k - 3; j++) {
    const tj = knots[j];
    const phi = pos3(tj)
      - ((tk - tj) / denom) * pos3(tk1)
      + ((tk1 - tj) / denom) * pos3(tk);
    result.push(phi);
  }
  return result;
}

// ================= META-REGRESSION DESIGN MATRIX =================
// Builds the k×p design matrix X for meta-regression.
//
// moderators: array of { key: string, type: "continuous"|"categorical",
//                        transform?: "linear"|"poly2"|"poly3"|"rcs3"|"rcs4"|"rcs5" }
//   key       — moderator name, read with modValue()
//   type      — "continuous" (read as number) or "categorical" (dummy-coded)
//   transform — nonlinear transform for continuous moderators (default "linear")
//
// interactions: array of { name: string, termA: string, termB: string }
//   name      — display name (e.g. "age×region"); used as key in modColMap
//   termA/B   — keys of moderators already processed above; outer product of
//               their columns is appended to the design matrix.
//               Poly/RCS moderators: all basis columns participate in the product.
//
// Returns:
//   X         — k×p row-major matrix (array of k rows, each a p-length array)
//   colNames  — p column labels; first is always "intercept"
//   refLevels — maps each categorical key to its (dropped) reference level
//   modColMap — maps each moderator key to the column indices it occupies in X
//               e.g. continuous "age" (linear) → [2]
//                    continuous "age" (poly2)  → [2, 3]  (x, x²)
//                    categorical "type" (3 lvl)→ [3, 4]
//               degenerate moderators (< 2 levels) map to []
//               interaction "age×region"        → [5, 6]  (one per level pair)
//   modKnots  — maps moderator key to knot array (only set for rcs* transforms)
//   modCentres — maps moderator key to the value subtracted before taking powers (see polyCentre())
//   k, p      — matrix dimensions
// A quadratic or cubic term of a value far from 0 compared with its spread, such as a year, is almost collinear
// with the linear term. metafor refuses such a model, and its coefficients would describe the year 0. So the
// moderator is centred if its mean is more than 50 SDs from 0. This changes the coefficients of the lower powers
// only, not the fit. The centre is rounded to about SD/100, so that a reader can use exactly the same.
const POLY_CENTRE_SDS = 50;
function polyCentre(xVals) {
  const x    = xVals.filter(isFinite);
  const mean = x.reduce((s, v) => s + v, 0) / x.length;
  const sd   = Math.sqrt(x.reduce((s, v) => s + (v - mean) ** 2, 0) / (x.length - 1));
  if (!(sd > 0) || Math.abs(mean) <= POLY_CENTRE_SDS * sd) return 0;
  return +mean.toFixed(Math.min(100, Math.max(0, Math.ceil(2 - Math.log10(sd)))));
}

const isBlank = v => v == null || v === "";     // a missing value

export function buildDesignMatrix(studies, moderators = [], interactions = []) {
  const k = studies.length;

  // Build column-by-column, then transpose to row-major at the end.
  const columns  = [Array(k).fill(1)];  // intercept
  const colNames = ["intercept"];
  const refLevels = {};
  const modColMap = {};
  const modKnots  = {};
  const modCentres = {};
  let nextColIdx = 1;  // intercept occupies index 0

  for (const { key, type, transform = "linear" } of moderators) {
    const raw = studies.map(s => modValue(s, key));

    if (type === "categorical") {
      // Unique non-null levels, sorted so the reference is deterministic.
      const levels = [...new Set(raw.filter(v => !isBlank(v)))].sort();
      if (levels.length < 2) {
        modColMap[key] = [];  // degenerate — no columns added
        continue;
      }

      refLevels[key] = levels[0];
      modColMap[key] = [];

      for (const level of levels.slice(1)) {
        // Missing values become NaN (completeDesign() leaves those studies out before).
        columns.push(raw.map(v => isBlank(v) ? NaN : (v === level ? 1 : 0)));
        colNames.push(`${key}:${level}`);
        modColMap[key].push(nextColIdx++);
      }

    } else {
      // Continuous: coerce to number; non-numeric (including undefined) → NaN.
      let xVals = raw.map(v => +v);

      if (transform.startsWith("poly")) {
        const centre = polyCentre(xVals);
        if (centre !== 0) {
          modCentres[key] = centre;
          xVals = xVals.map(v => v - centre);
        }
      }

      if (transform === "poly2") {
        // x and x²
        columns.push(xVals);
        columns.push(xVals.map(v => v * v));
        colNames.push(key, `${key}²`);
        modColMap[key] = [nextColIdx, nextColIdx + 1];
        nextColIdx += 2;

      } else if (transform === "poly3") {
        // x, x², x³
        columns.push(xVals);
        columns.push(xVals.map(v => v * v));
        columns.push(xVals.map(v => v * v * v));
        colNames.push(key, `${key}²`, `${key}³`);
        modColMap[key] = [nextColIdx, nextColIdx + 1, nextColIdx + 2];
        nextColIdx += 3;

      } else if (transform === "rcs3" || transform === "rcs4" || transform === "rcs5") {
        const nKnots = parseInt(transform.slice(3), 10);  // 3, 4, or 5
        const knots  = rcsKnots(xVals, nKnots);
        modKnots[key] = knots;

        // Linear term
        columns.push(xVals);
        colNames.push(key);
        modColMap[key] = [nextColIdx++];

        // Nonlinear RCS terms (nKnots - 2 columns)
        const nNL = nKnots - 2;
        for (let j = 0; j < nNL; j++) {
          columns.push(xVals.map(v => isFinite(v) ? rcsBasis(v, knots)[j] : NaN));
          colNames.push(`${key}_rcs${j + 1}`);
          modColMap[key].push(nextColIdx++);
        }

      } else {
        // Default: linear
        columns.push(xVals);
        colNames.push(key);
        modColMap[key] = [nextColIdx++];
      }
    }
  }

  // ---- Interaction terms (outer product of parent moderator columns) ----
  for (const { name, termA, termB } of interactions) {
    const colsA = modColMap[termA] ?? [];
    const colsB = modColMap[termB] ?? [];
    modColMap[name] = [];
    if (colsA.length === 0 || colsB.length === 0) continue;
    for (const ia of colsA) {
      for (const ib of colsB) {
        const ca = columns[ia], cb = columns[ib];
        columns.push(ca.map((a, i) => a * cb[i]));
        // Name each product column from its parent column names.
        colNames.push(`${colNames[ia]}×${colNames[ib]}`);
        modColMap[name].push(nextColIdx++);
      }
    }
  }

  const p = columns.length;

  // Transpose: X[i][j] = study i, column j.
  const X = Array.from({ length: k }, (_, i) => columns.map(col => col[i]));

  return { X, colNames, refLevels, modColMap, modKnots, modCentres, k, p };
}

// ================= TAU² FOR META-REGRESSION =================

// The design matrix of the studies that have a value for every moderator: { rows, design, noSpline, shortSplines }. The studies are chosen first, so that a
// category, the reference category, a knot or the centre of a polynomial cannot come from a study that is not in the model.
// If these studies have too few different values for a spline, noSpline says so, shortSplines has the names, and the design has linear terms instead.
function completeDesign(studies, moderators, interactions = []) {
  const rows = studies.filter(s => moderators.every(({ key, type }) => { const v = modValue(s, key); return !isBlank(v) && (type === "categorical" || isFinite(+v)); }));
  try { return { rows, design: buildDesignMatrix(rows, moderators, interactions), noSpline: null, shortSplines: [] }; }
  catch (e) {
    const design = buildDesignMatrix(rows, moderators.map(m => ({ ...m, transform: "linear" })), interactions);
    const shortSplines = moderators.filter(m => m.type !== "categorical" && m.transform?.startsWith("rcs"))
      .map(m => ({ name: m.key, knots: +m.transform.slice(3) }))
      .filter(({ name, knots }) => { try { rcsKnots(rows.map(s => +modValue(s, name)), knots); return false; } catch { return true; } });
    return { rows, design, noSpline: e.message, shortSplines };
  }
}

function dot(a, b) {
  return a.reduce((acc, v, i) => acc + v * b[i], 0);
}

function quadForm(A, x) {
  return dot(x, A.map(row => dot(row, x)));
}

export function tau2_metaReg(yi, vi, X, method = "REML", tol = tau2Step(vi), maxIter = 100) {
  const k = vi.length, p = X[0].length, df = k - p;
  if (df <= 0) return { tau2: 0, converged: true, iters: 0, maxIters: maxIter };
  if (X.every(row => Math.abs(row[0] / X[0][0] - 1) < 1e-12)) yi = fromTypical(yi);     // there is an intercept

  const fitW = w => {
    const { beta, vcov, rankDeficient, free: exact, logDetV } = wlsCholesky(X, yi, w);
    if (rankDeficient) return null;
    const h = X.map((xi, i) => w[i] * quadForm(vcov, xi)), free = h.map(hi => 1 - hi), e = yi.map((y, i) => y - dot(X[i], beta));
    exact?.forEach(([i, f, residual]) => { free[i] = f; e[i] = residual; });      // of studies with nearly all the weight, see unevenWls() in linalg.js
    return {
      e, h, free,
      W: w.reduce((s, v) => s + v, 0),
      vcov, logDetV
    };
  };
  const reFitFn = tau2 => fitW(vi.map(v => 1 / (v + tau2)));
  const feFitFn = ()   => fitW(vi.map(v => 1 / v));
  const uwFitFn = ()   => fitW(vi.map(() => 1));

  const oneShot = tau2 => ({ tau2, converged: true, iters: 0, maxIters: 0 });

  // Every estimator offered by meta() has its regression form here, as in metafor.
  switch (method) {
    case "REML":
    case "EBLUP": return tau2Core_REML(vi, reFitFn, tau2Core_DL(vi, feFitFn, df), tol, maxIter);
    case "ML":    return tau2Core_ML  (vi, reFitFn, tau2Core_DL(vi, feFitFn, df), tol, maxIter);
    case "PM":
    case "EB":
    case "DLIT":  return tau2Core_PM  (vi, reFitFn, df, 0, tol, maxIter);   // same solution
    case "PMM":   return tau2Core_PM  (vi, reFitFn, chiSquareQuantile(0.5, df), 0, tol, maxIter);
    case "HS":    return oneShot(tau2Core_HS(vi, feFitFn, df));
    case "HSk":   return oneShot(tau2Core_HS(vi, feFitFn, df, true));
    case "HE":    return oneShot(tau2Core_HE(vi, uwFitFn, df));
    case "SJ":    return tau2Core_SJ(vi, yi, reFitFn, df);
    case "SQGENQ": {
      const a = vi.map(v => Math.sqrt(1 / v));
      return oneShot(tau2Core_GENQ(vi, a, fitW(a)));
    }
    case "GENQM": {
      const fit = feFitFn();
      if (!fit) return oneShot(0);
      const Q = fit.e.reduce((s, e, i) => s + e * e / vi[i], 0);
      return tau2Core_GENQM(vi, X, Q, tol, 200);
    }
    default:      return oneShot(tau2Core_DL(vi, feFitFn, df));   // DL, and GENQ with weights 1/v
  }
}

// ================= META-REGRESSION =================
// ---- Shared by all methods of metaRegression(), the GLMM included ----

// p of a chi-squared statistic
const chiSquareP = (Q, df) => 1 - chiSquareCDF(Q, df);

// Test statistic, p and CI of each coefficient. df: of the t-distribution; null for z
function coefficientTests(beta, se, alpha, df) {
  const crit = df === null ? normalQuantile(1 - alpha / 2) : tCritical(df, alpha);
  const zval = beta.map((b, j) => b / se[j]);
  const pval = zval.map(z => df === null ? 2 * (1 - normalCDF(Math.abs(z))) : 2 * tCDF(-Math.abs(z), df));
  return { zval, pval, ci: beta.map((b, j) => [b - crit * se[j], b + crit * se[j]]), crit, dist: df === null ? "z" : "t" };
}

// β and its covariance from those of uncorrelated columns: β = back·γ
const backToX = (back, gamma, vcov) => ({ beta: back.map(row => dot(row, gamma)), vcov: back.map(r => { const half = vcov.map(v => dot(v, r)); return back.map(c => dot(c, half)); }) });

// The permutation test with uncorrelated columns: the design matrix X, and for each moderator the combinations of coefficients that are tested (testRows())
export function permutationDesign(reg) {
  const { Z, back } = independent(reg.Xf);
  return { X: Z, modRows: reg.modTests.map(t => t.colIdxs.length ? testRows(back, t.colIdxs) ?? [] : []) };
}

// Wald test that all coefficients in b, with covariance V, are 0: [statistic, p]. NaN if s2 is 0, as in metafor: without residuals there is no F.
//   df null (normal):  χ² = b′V⁻¹b with b.length df
//   otherwise (t, KH): F = χ² / (s2·b.length) with b.length and df degrees of freedom (s2 = 1 for t)
function waldTest(b, V, df, s2 = 1) {
  const inv = matInverse(V);
  if (inv === null || s2 === 0) return [NaN, NaN];
  const chi = b.reduce((acc, bi, r) =>
    acc + bi * inv[r].reduce((iacc, v, c) => iacc + v * b[c], 0), 0);
  if (df === null) return [chi, chiSquareP(chi, b.length)];
  const F = chi / (s2 * b.length);
  return [F, fTailP(F, b.length, df)];
}

// One Wald test per input moderator and per interaction term, restricted to the columns that term contributed to the design matrix.
// wald(colIdxs) gives [statistic, p]
const termTests = (moderators, interactions, modColMap, wald) => [...moderators.map(m => m.key), ...interactions.map(ix => ix.name)].map((name, i) => {
  const colIdxs = modColMap[name] ?? [], [QM, QMp] = colIdxs.length ? wald(colIdxs) : [NaN, NaN];
  return { name, interaction: i >= moderators.length, colIdxs, QM, QMdf: colIdxs.length, QMp, robust: null };
});

// Likelihood ratio test per term, added to each entry of modTests as {lrt, lrtDf, lrtP}: 2·(LL − LL without the columns of that term) ~ χ².
// All other columns stay, also those of an interaction with that moderator. logLikOf(X) gives the highest log-likelihood with design matrix X
function addLRTs(modTests, X, logLikOf) {
  const full = logLikOf(X);
  for (const mt of modTests) {
    if (mt.QMdf === 0 || mt.colIdxs.length === 0 || !isFinite(full)) {
      mt.lrt = NaN; mt.lrtDf = 0; mt.lrtP = NaN;
      continue;
    }
    const dropSet = new Set(mt.colIdxs);
    const lrtStat = 2 * (full - logLikOf(X.map(row => row.filter((_, c) => !dropSet.has(c)))));
    mt.lrt   = isFinite(lrtStat) ? Math.max(0, lrtStat) : NaN;
    mt.lrtDf = mt.QMdf;  // columns dropped = same df as Wald test
    mt.lrtP  = isFinite(mt.lrt) ? chiSquareP(mt.lrt, mt.lrtDf) : NaN;
  }
}

// Variance inflation factor of each column:
// VIF_j = 1 / (1 − R²_j), where R²_j is the coefficient of determination
// from an unweighted OLS regression of column j on all other columns of X.
// Only meaningful for non-intercept columns (j ≥ 1).
// With a single predictor (p = 2) the auxiliary regression has only an
// intercept, R² = 0, so VIF = 1 — no collinearity possible.
// The other columns are replaced by uncorrelated ones with the same span, against rounding errors
function inflation(X) {
  const k = X.length, p = X[0].length, wOnes = Array(k).fill(1);
  const vif = Array(p).fill(NaN);   // vif[0] remains NaN (intercept)
  for (let j = 1; j < p; j++) {
    const yAux = X.map(row => row[j]);
    // Every column of X except column j (keeps the intercept).
    const XAux = uncorrelated(X.map(row => row.filter((_, c) => c !== j)))?.Z;
    if (!XAux) continue;

    const { beta: betaAux, rankDeficient: rdAux } = wls(XAux, yAux, wOnes);
    if (rdAux) continue;  // vif[j] stays NaN

    const meanY  = yAux.reduce((s, v) => s + v, 0) / k;
    const ssTot  = yAux.reduce((s, v) => s + (v - meanY) ** 2, 0);
    if (ssTot <= 1e-26 * yAux.reduce((s, v) => s + v * v, 0)) continue;  // constant column — VIF undefined

    const ssRes = yAux.reduce((s, v, i) => {
      const fit = XAux[i].reduce((acc, x, c) => acc + x * betaAux[c], 0);
      return s + (v - fit) ** 2;
    }, 0);

    const r2  = Math.max(0, 1 - ssRes / ssTot);
    vif[j] = r2 < 1 ? 1 / (1 - r2) : Infinity;
  }
  return { vif, maxVIF: vif.slice(1).reduce((mx, v) => isFinite(v) && v > mx ? v : mx, 0) };
}

// Typical within-study variance for I² (metafor's vt): (k − p) / Σ wᵢ(1 − hᵢ), with weights w = 1/vᵢ, hᵢ = wᵢ·xᵢ′(X′WX)⁻¹xᵢ and vcov = (X′WX)⁻¹.
// free: of wls(), 1 − hᵢ of studies with nearly all the weight, which a difference would lose. NaN if that sum is not above 0
export function typicalVariance(w, X, vcov, free) {
  const exact = new Map(free), c = w.reduce((acc, wi, i) => acc + wi * (exact.get(i) ?? 1 - wi * quadForm(vcov, X[i])), 0);
  return c > 0 ? (X.length - X[0].length) / c : NaN;
}
const residualI2 = (tau2, typical) => Math.max(0, tau2 / (tau2 + typical) * 100);

// Pseudo-R²: the part of the heterogeneity (tau2_0, without moderators) that the moderators explain
const pseudoR2 = (tau2_0, tau2, p) => p > 1 && tau2_0 > 0 ? Math.max(0, (tau2_0 - tau2) / tau2_0) : NaN;

const informationCriteria = (LL, npar, k) => ({ AIC: -2 * LL + 2 * npar, BIC: -2 * LL + npar * Math.log(k) });

// The result without numbers
const noRegression = ({ colNames, modColMap, modKnots, modCentres, p }, k, cause, error) => ({
  beta: Array(p).fill(NaN), se: Array(p).fill(NaN),
  zval: Array(p).fill(NaN), pval: Array(p).fill(NaN),
  ci: Array(p).fill([NaN, NaN]),
  tau2: NaN, QE: NaN, QEdf: k - p, QEp: NaN,
  QM: NaN, QMdf: p - 1, QMp: NaN, robustQM: null, modTests: [],
  vif: Array(p).fill(NaN), maxVIF: NaN, I2: NaN,
  colNames, modColMap, modKnots, modCentres, k, p, rankDeficient: true, rankDeficientCause: cause,
  error
});

// ---- metaRegression() ----
// Fits a weighted mixed-effects meta-regression model, or with method "GLMM" a generalized linear mixed model (see glmmMetaRegression()).
//
// Parameters:
//   studies    — array of study objects, each with { yi, vi, ... }
//   moderators — array of { key, type } passed to buildDesignMatrix
//   method     — τ² estimator: "REML" (default), "DL", "PM", …; or "GLMM" (needs opts.type)
//   ciMethod   — "normal" (default), "t" or "KH" (Knapp-Hartung, not with "GLMM"); "PL" is treated as "normal"
//   opts       — alpha; interactions, as for buildDesignMatrix(); type: effect type, only for "GLMM": "OR", "IRR", "PLO" or "IR"
//
// Returns:
//   beta       — p-vector of coefficients
//   se         — p-vector of standard errors
//   zval/tval  — test statistics (z for normal, t for KH)
//   pval       — two-tailed p-values
//   ci         — [ [lo,hi], ... ] per coefficient
//   tau2       — estimated between-study variance
//   QE         — residual heterogeneity statistic
//   QEdf       — df for QE (k − p)
//   QEp        — p-value for QE (chi-squared)
//   QM         — omnibus test for all moderators jointly (Wald chi-sq or F)
//   QMdf       — df for QM (p − 1, i.e. excluding intercept)
//   QMp        — p-value for QM
//   modTests   — per-moderator omnibus tests (one entry per input moderator):
//                  { name, interaction (true or false), colIdxs, QM, QMdf, QMp, robust }
//                Same chi-sq/F logic as the global QM but restricted to each
//                moderator's own columns.  Identical to global QM when there is
//                exactly one moderator.  QMdf = 0 for degenerate moderators.
//   robustQM, and `robust` of each entry of modTests — the same tests with the cluster-robust covariance matrix: { F, df1, df2, p, reason }, see
//                robustTest() in robust.js; reason says why there is no test. null without cluster-robust results: no cluster IDs, robustError, a GLMM, or no fit
//   vif        — p-length array; vif[0] = NaN (intercept), vif[j] = VIF for
//                column j.  VIF_j = 1/(1 − R²_j) where R²_j is from unweighted
//                OLS of X[:,j] on all other columns.  NaN when the auxiliary
//                regression is rank-deficient or the column is constant.
//                VIF = 1 with a single predictor (no collinearity possible).
//   maxVIF     — max of vif[1..p-1]; 0 when p ≤ 1; NaN entries excluded.
//   I2         — residual I² (%)
//   colNames   — column names matching beta
//   k          — number of studies used
//   p          — number of parameters
//   rankDeficient — true if there is no fit: the design matrix was singular, or see rankDeficientCause
//   rankDeficientCause, error — then: "collinear" or "insufficient_k", and a text
//
// With "GLMM" the same fields, with these differences:
//   isGLMM: true; type
//   k            — studies used; kLeftOut: valid studies without information about the effect; kMissing: the other studies without a value for a
//                  moderator. A study that lacks both counts in kLeftOut only
//   QE           — likelihood ratio test of the model with τ² = 0 against the saturated model
//   R2, tau2_0   — tau2_0 from a GLMM without moderators; NaN if that has no estimate
//   lrt          — from GLMMs on the same studies; NaN if the model without the moderator has no estimate
//   LL (= LL_ML) — with all constants; for OR and IRR conditional on the totals. Not comparable with that of another method. LL_REML: NaN
//   stdResiduals — null; no fields of a cluster-robust SE, except isClustered: false and the tests, which are null
//   The next three are there to say why there are no numbers (regressionProblem() in sections.js):
//   colKinds     — for each column: "intercept", "category", "number" (a linear term), "curve" (of a poly or rcs moderator), "categories" (of an
//                  interaction of two categorical moderators) or "interaction" (of another one)
//   shortSplines — {name, knots} of each rcs moderator whose knots cannot be told apart, otherwise []. The design matrix then has a linear term in its
//                  place, and p counts that one
//   oneEnd       — −1 or 1 if each study used has an infinite estimate of its own, all on that side; otherwise 0
//   rankDeficientCause — also "separated" (an infinite coefficient; `infinite` has the names of these columns, otherwise []), "numerical" (the
//                  likelihood could not be maximised), "few_values" (too few different values for the knots of a spline; the other methods throw then)
//                  or null (no `type`, no whole numbers, or a CI method that a GLMM does not have)
//   convergence  — source "GLMM"; null if there is no fit. If converged is false, `reason` is "tau_range" or "no_se" and all numbers are NaN (not the
//                  counts and df), without `error` and with rankDeficient false
/**
 * Fit a random-effects meta-regression model via WLS/REML.
 * Full return-value documentation in the block comment above.
 * @param {{ yi: number, vi: number, [key: string]: * }[]} studies
 * @param {{ key: string, type: "continuous"|"categorical" }[]} [moderators=[]]
 * @param {string} [method="REML"]     - τ² estimator: "REML","DL","PM","ML", …, or "GLMM".
 * @param {string} [ciMethod="normal"] - "KH" (Knapp-Hartung) or "t": t and F tests with k−p df; anything else: z and χ².
 * @param {{ alpha?: number, interactions?: object[], type?: string, correction?: "CR2"|"CR1" }} [opts] - type: only for "GLMM"; correction: of the cluster-robust SEs, by default "CR2".
 * @returns {{ beta: number[], se: number[], zval: number[], pval: number[],
 *             ci: {lb: number, ub: number}[], tau2: number,
 *             QE: number, QEp: number, QM: number, QMp: number,
 *             I2: number, R2: number|null, vif: number[], maxVIF: number,
 *             colNames: string[], k: number, p: number, rankDeficient: boolean }}
 */
export function metaRegression(studies, moderators = [], method = "REML", ciMethod = "normal", opts = {}) {
  if (method === "GLMM") return glmmMetaRegression(studies, moderators, ciMethod, opts);
  const { alpha = 0.05, interactions = [], correction = "CR2" } = opts;
  // Filter to studies with finite yi and vi
  const valid = validStudies(studies);

  const { rows, design, noSpline, shortSplines } = completeDesign(valid, moderators, interactions);
  const { X: Xf, colNames, modColMap, modKnots, modCentres, p } = design;
  const kf     = rows.length;
  const yi     = rows.map(s => s.yi);
  const vi     = rows.map(s => s.vi);

  if (noSpline) return { ...noRegression(design, kf, "few_values", noSpline), shortSplines };
  if (kf < p + 1) return noRegression(design, kf, "insufficient_k", "Insufficient studies for regression");

  // Everything is calculated with uncorrelated columns Z, as in the GLMM: β = back·γ. With X itself, rounding errors are large if columns are almost
  // collinear, such as a moderator with values around 10⁶ and its interaction.
  const basis = independent(Xf);
  if (!basis) return noRegression(design, kf, "collinear", "Collinear moderators");
  const { Z, back } = basis;

  // ---- τ² ----
  const tau2Res = tau2_metaReg(yi, vi, Z, method);
  const tau2 = tau2Res.tau2;

  // ---- pseudo-R² (proportion of heterogeneity explained by moderators) ----
  // Only meaningful when there are actual moderators (p > 1).
  const X0   = Xf.map(() => [1]);  // intercept-only design matrix
  const tau2_0 = p > 1 ? tau2_metaReg(yi, vi, X0, method).tau2 : tau2;
  const R2 = pseudoR2(tau2_0, tau2, p);

  // ---- WLS with RE weights ----
  const w = vi.map(v => 1 / (v + tau2));
  // Fitted to effects relative to a typical one, which is added to the intercept again (the first column of Z is a constant): the residuals need that if
  // the effects are large compared with their SEs
  const yRel = fromTypical(yi), typicalY = yi[yRel.indexOf(0)];
  const { beta: gammaRel, vcov: vcovZ, rankDeficient, free } = wls(Z, yRel, w);
  if (rankDeficient) return noRegression(design, kf, "collinear", "Collinear moderators");
  const gamma = gammaRel.map((g, j) => j ? g : g + typicalY / Z[0][0]);
  const { beta, vcov } = backToX(back, gamma, vcovZ);

  // ---- residuals and QE ----
  // QE uses FE weights (1/vᵢ) with FE-estimated fitted values (β from FE-WLS).
  // This matches metafor's convention and gives QE ~ χ²(k−p) under H₀: τ²=0
  // with a null distribution that does not depend on τ².  Using RE weights or
  // RE-fitted values is circular (τ² appears while testing τ²=0) and produces
  // wrong p-values.  See Thompson & Sharp (1999), Viechtbauer (2010).
  const w0  = vi.map(v => 1 / v);   // FE weights — also used below for I²
  const { beta: gammaFE, vcov: vcov0, rankDeficient: rd0, free: free0 } = wls(Z, yi, w0);
  const QE  = !rd0 ? yi.reduce((acc, y, i) => {
    const e = y - dot(Z[i], gammaFE);
    return acc + w0[i] * e * e;
  }, 0) : NaN;
  const QEdf = kf - p;
  const QEp  = QEdf > 0 && isFinite(QE) ? chiSquareP(QE, QEdf) : NaN;

  // ---- I² (residual) ----
  // τ²-based formula (Higgins & Thompson 2002, eq. 9 rearranged):
  //   I² = τ² / (τ² + σ²_typical) × 100 %
  // where σ²_typical = QEdf / c  (leverage-adjusted typical within-study variance,
  //   c = Σ(1/vᵢ)(1 − hᵢ), the FE hat-matrix diagonal adjustment).
  // The τ²-based formula is used here — not the Q-based formula in meta() —
  // because with REML the fitted τ² can be > 0 while QE ≤ QEdf (residual Q
  // below its expectation), which would produce I² = 0 from the Q formula
  // despite positive heterogeneity.
  // vcov0 (FE vcov) already computed above for QE; reuse here for I².
  const typical = rd0 ? NaN : typicalVariance(w0, Z, vcov0, free0);
  const I2 = Number.isNaN(typical) ? 0 : residualI2(tau2, typical);

  // ---- SE and CIs for beta ----
  // s2: KH variance inflation factor (Knapp & Hartung 2003, eq. 8).
  // Uses RE residuals (RE weights × RE-fitted values), NOT QE (which uses FE
  // weights × FE-fitted values).  These are distinct quantities — QE tests
  // residual heterogeneity while s2 scales the RE-WLS covariance matrix.
  // s2 may be below 1, as in meta() and in metafor (test = "knha").
  const useKH = ciMethod === "KH";
  const useT  = useKH || ciMethod === "t";   // kf > p, checked above
  let s2 = 1;
  if (useKH) {
    const rssRE = yi.reduce((acc, y, i) => {
      const e = y - dot(Z[i], gamma);  // RE-WLS residuals
      return acc + w[i] * e * e;       // RE weights
    }, 0);
    s2 = withoutNoise(rssRE) / QEdf;
  }

  const se = useT ? diagSE(vcov, s2) : diagSE(vcov), testDf = useT ? QEdf : null;
  const { zval, pval, ci, crit, dist } = coefficientTests(beta, se, alpha, testDf);

  // ---- Wald tests: all moderators (QM), and each one ----
  // With exactly one moderator (and no interactions), modTests[0] equals the global QM.
  const wald = idx => { const t = testable({ inside: { back, gamma, vcov: vcovZ } }, idx); return t ? waldTest(t.beta, t.vcov, testDf, s2) : [NaN, NaN]; };
  const QMdf = p - 1, [QM, QMp] = p > 1 ? wald(colNames.map((_, j) => j).slice(1)) : [NaN, NaN];
  const modTests = termTests(moderators, interactions, modColMap, wald);

  const { vif, maxVIF } = inflation(Xf);

  const fitted      = Z.map(z => dot(z, gamma));
  const eRE         = yRel.map((y, i) => y - dot(Z[i], gammaRel));
  // Internally standardised, as metafor's rstandard(): Var(e) = (vᵢ + τ²)(1 − hᵢ). NaN for a study
  // that fits exactly because it alone determines a coefficient (hᵢ = 1).
  // For studies with nearly all the weight, 1 − hᵢ and the residual are almost but not quite 0: these come from wls().
  const exact = new Map(free?.map(([i, oneMinusH, e]) => { eRE[i] = e; return [i, oneMinusH]; }));
  const stdResiduals = eRE.map((ei, i) => {
    const oneMinusH = exact.get(i) ?? 1 - w[i] * quadForm(vcovZ, Z[i]);
    return oneMinusH > (exact.has(i) ? 0 : 1e-10) ? ei / Math.sqrt((vi[i] + tau2) * oneMinusH) : NaN;
  });

  // ---- Cluster-robust SEs for regression coefficients ----
  // Reads study.cluster from each study in rows (the filtered set used in the fit).
  const rob = rows.some(s => s.cluster?.trim()) ? robustWlsResult(Z, w, yi, gamma, resolveClusterIds(rows), { alpha, back, correction }) : {};
  const slopes = back.slice(1), robustQM = rob.fit ? robustTest(rob.fit, slopes) : null;
  if (rob.fit) for (const t of modTests) t.robust = t.colIdxs.length === slopes.length ? robustQM : robustTest(rob.fit, t.colIdxs.map(j => back[j]));

  // ---- Log-likelihood, AIC, BIC ----
  //
  // ML log-likelihood at the fitted (β̂, τ²):
  //   LL_ML = −½ Σ [ log(2π) + log(vᵢ+τ²) + (yᵢ − xᵢ′β̂)² / (vᵢ+τ²) ]
  //
  // REML log-likelihood (fixed effects marginalised out):
  //   LL_REML = LL_ML − ½ log(det(X′WX))   where W = diag(1/(vᵢ+τ²))
  //
  // Number of parameters (both ML and REML):
  //   npar = p + 1  (p fixed-effect coefficients + 1 variance component τ²)
  //
  // Effective sample size for BIC:
  //   ML:   k       (full number of studies)
  //   REML: k − p   (REML likelihood is defined over k−p error contrasts after
  //                  projecting out the p-dimensional column space of X)
  //
  // Matches metafor AIC.rma() / BIC.rma() conventions (verified 4.8-0).
  // REML AIC/BIC can only be compared across models with identical fixed-effect
  // structure; ML AIC/BIC can compare models differing in predictors or τ².
  let LL_ML = 0;
  for (let i = 0; i < kf; i++) {
    const v = vi[i] + tau2;
    LL_ML -= 0.5 * (Math.log(2 * Math.PI) + Math.log(v) + (yi[i] - fitted[i]) ** 2 / v);
  }

  // ---- Per-moderator Likelihood Ratio Tests ----
  // LRT = 2·(LL_ML_full − LL_ML_reduced) ~ χ²(df_mod) where reduced model
  // omits the columns contributed by that moderator.  Must use ML for valid
  // nested-model comparisons — REML LL cannot be compared across different
  // fixed-effect structures (Verbeke & Molenberghs 2000).
  //
  // LL_ML is always evaluated at the ML estimates (beta_ML, tau2_ML), not at
  // the current method's estimates, so LRT is valid even when method = "REML".
  {
    // --- ML fit of the full model or of one without a moderator ---
    // Always checks tau2=0 (boundary) as well as the Fisher-scoring optimum,
    // then returns the higher LL. This handles cases where the true ML estimate
    // is at the boundary (tau2=0) but the iterative solver converges elsewhere.
    const _llAt = (X_, t2) => {
      const w_ = vi.map(v => 1 / (v + t2));
      const { beta: b_, rankDeficient: rd_ } = wls(X_, yi, w_);
      if (rd_ || !b_) return NaN;
      let ll = 0;
      for (let i = 0; i < kf; i++) {
        const v = vi[i] + t2;
        const fit = X_[i].reduce((acc, x, c) => acc + x * b_[c], 0);
        ll -= 0.5 * (Math.log(2 * Math.PI) + Math.log(v) + (yi[i] - fit) ** 2 / v);
      }
      return ll;
    };
    const _mlFit = (X_) => {
      const Z_ = uncorrelated(X_)?.Z;
      if (!Z_) return NaN;
      const t2_opt = Math.max(0, tau2_metaReg(yi, vi, Z_, "ML").tau2);
      const ll_opt = _llAt(Z_, t2_opt);
      if (t2_opt === 0) return ll_opt;
      const ll_bnd = _llAt(Z_, 0);
      return isFinite(ll_bnd) && ll_bnd > ll_opt ? ll_bnd : ll_opt;
    };
    addLRTs(modTests, Xf, _mlFit);
  }

  // X′WX (W = diag(1/(vᵢ+τ²)) already in w[]) and X′X (unweighted) for REML correction.
  // REML LL = ML LL + p/2·log(2π) + ½·log|X′X| − ½·log|X′WX|
  // (Harville 1977; metafor 4.8.0 convention with REMLf = TRUE)
  // The difference is the same with Z in place of X, and Z′Z = k·I.
  const ZtWZ = Z[0].map((_, r) =>
    Z[0].map((_, c) => Z.reduce((s, row, i) => s + w[i] * row[r] * row[c], 0))
  );
  const LL_REML = LL_ML + 0.5 * p * Math.log(2 * Math.PI) + 0.5 * p * Math.log(kf) - 0.5 * logDet(ZtWZ);
  const isREML  = method === "REML";
  const LL      = isREML ? LL_REML : LL_ML;
  const npar    = p + 1;                              // same for ML and REML
  const kBIC    = isREML ? Math.max(kf - p, 1) : kf; // error contrasts for REML
  const { AIC, BIC } = informationCriteria(LL, npar, kBIC);

  return {
    beta, se, zval, pval, ci, vcov, crit, s2,
    tau2, tau2_0, R2,
    QE, QEdf, QEp,
    QM, QMdf, QMp, QMdist: useT ? "F" : "chi2",
    test: useKH ? "KH" : useT ? "t" : "z",
    modTests, vif, maxVIF,
    I2, colNames, modColMap, modKnots, modCentres, k: kf, p, rankDeficient: false, dist,
    method,
    fitted, residuals: eRE, stdResiduals,
    labels: rows.map(s => s.label || ""),
    studiesUsed: rows,   // exact set used in the fit (for bubble plot)
    Xf,        // filtered design matrix (k×p) — used by permutation worker
    yi, vi,    // pass through for display
    // Model-fit indices
    LL, LL_ML, LL_REML, AIC, BIC, npar, kBIC,
    alpha,
    // Cluster-robust fields (undefined when no clusters present; the tests are then null), each with one value per coefficient. robustFit: for robustOf(), of any combination of them
    robustSE: rob.robustSE, robustZ: rob.robustZ, robustP: rob.robustP, robustCi: rob.robustCi, robustDf: rob.robustDf, robustUndetermined: rob.robustUndetermined,
    robustFit: rob.fit, clustersUsed: rob.C, allSingletons: rob.allSingletons, correction: rob.fit?.correction,
    robustError: rob.error, robustQM,
    isClustered: rob.robustSE !== undefined,
    convergence: { converged: tau2Res.converged, iters: tau2Res.iters, maxIters: tau2Res.maxIters,
                   reason: tau2Res.converged ? null : 'max_iters', source: 'tau2_' + method },
  };
}

// ---- metaRegression() with a GLMM ----
// θᵢ ~ N(xᵢ′β, τ²) with the exact distribution of the counts, by maximum likelihood (glmmRegression()). First the studies without information about the
// effect are left out, then those without a value for a moderator, and only then is the design matrix made. So levels, reference level, knots and
// centre come from the studies used.
//
// The columns of the design matrix can be almost collinear: a moderator far from 0 and its interaction. The tests, VIFs and I² use uncorrelated columns
// with the same span, which gives the same result. With X itself they lose digits: a QM off by 2e-8 (relative) for a year, but by a factor of 3 at 10⁷.
function glmmMetaRegression(studies, moderators, ciMethod, { alpha = 0.05, interactions = [], type = null }) {
  const chosen = select(studies, type), withInfo = new Set(chosen.used);
  const informative = validStudies(studies).filter(s => chosen.error || withInfo.has(s));
  const { rows, design, noSpline, shortSplines } = completeDesign(informative, moderators, interactions);
  const { X, colNames, modColMap, modKnots, modCentres, p } = design, k = rows.length;
  const categorical = key => moderators.some(m => m.key === key && m.type === "categorical");
  const colKinds = colNames.map(() => "intercept");
  for (const { key, transform = "linear" } of moderators)
    for (const j of modColMap[key] ?? []) colKinds[j] = categorical(key) ? "category" : transform === "linear" ? "number" : "curve";
  for (const { name, termA, termB } of interactions)
    for (const j of modColMap[name] ?? []) colKinds[j] = categorical(termA) && categorical(termB) ? "categories" : "interaction";
  const ends = chosen.error ? [] : rows.map(s => likelihood(s, type).end);
  const oneEnd = ends.length && ends.every(end => end === ends[0]) ? ends[0] : 0;
  const about = { isGLMM: true, type, kLeftOut: chosen.kLeftOut, kMissing: informative.length - k, colKinds, shortSplines, oneEnd };
  const none = (cause, error, infinite = []) => ({ ...noRegression(design, k, cause, error), infinite, convergence: null, ...about });

  if (chosen.error) return none(null, chosen.error);
  if (!["normal", "t", "PL"].includes(ciMethod)) return none(null, `This confidence interval method is not available with a GLMM (got "${ciMethod}").`);
  if (noSpline && k > p) return none("few_values", noSpline);           // with fewer studies, that is the reason to give
  const found = glmmRegression(rows, type, X, colNames);
  if (found.error) return none(found.cause, found.error, found.infinite);

  // Without convergence the numbers are not a result, so they are all NaN. `convergence` gives the reason, and there is no `error`, as in glmmResult()
  const ok = found.convergence.converged, noNumbers = Array(p).fill(NaN);
  const beta = ok ? found.beta.slice() : noNumbers, se = ok ? found.se.slice() : noNumbers.slice(), vcov = found.vcov.map(row => ok ? row.slice() : noNumbers.slice());
  const { tau2, ll: LL, QE } = ok ? found : { tau2: NaN, ll: NaN, QE: NaN };
  // The same model without some of the columns; undefined without an estimate
  const refit = Xr => { const r = glmmRegression(rows, type, Xr, Xr[0].map(String)); return r.convergence?.converged ? r : undefined; };

  const tau2_0 = !ok ? NaN : p > 1 ? refit(X.map(() => [1]))?.tau2 ?? NaN : tau2;
  const QEdf = k - p, useT = ciMethod === "t", testDf = useT ? QEdf : null;
  const { zval, pval, ci, crit, dist } = coefficientTests(beta, se, alpha, testDf);
  const wald = idx => { const t = ok && testable(found, idx); return t ? waldTest(t.beta, t.vcov, testDf) : [NaN, NaN]; };
  const [QM, QMp] = p > 1 ? wald(colNames.map((_, j) => j).slice(1)) : [NaN, NaN];
  const modTests = termTests(moderators, interactions, modColMap, wald);
  addLRTs(modTests, X, Xr => ok ? refit(Xr)?.ll ?? NaN : NaN);

  // Typical variance, from uncorrelated columns U of √W·X: then U′U = k·I, and with X·R⁻¹ = W^(−½)·U in place of X, (X′WX)⁻¹ is I/k
  const yi = rows.map(s => s.yi), vi = rows.map(s => s.vi), w = vi.map(v => 1 / v);
  const U = uncorrelated(uncorrelated(X).Z.map((row, i) => row.map(x => x * Math.sqrt(w[i]))))?.Z;
  const typical = U ? typicalVariance(w, U.map((row, i) => row.map(x => x / Math.sqrt(w[i]))), X[0].map((_, r) => X[0].map((_, c) => r === c ? 1 / k : 0))) : NaN;

  const fitted = X.map(xi => dot(xi, beta)), npar = p + 1;
  return {
    beta, se, zval, pval, ci, vcov, crit: ok ? crit : NaN, s2: 1,
    tau2, tau2_0, R2: pseudoR2(tau2_0, tau2, p),
    QE, QEdf, QEp: isFinite(QE) ? chiSquareP(QE, QEdf) : NaN,
    QM, QMdf: p - 1, QMp, QMdist: useT ? "F" : "chi2", robustQM: null,
    test: useT ? "t" : "z",
    modTests, ...(ok ? inflation(X) : { vif: noNumbers.slice(), maxVIF: NaN }),
    I2: residualI2(tau2, typical), colNames, modColMap, modKnots, modCentres, k, p, rankDeficient: false, dist,
    method: "GLMM",
    fitted, residuals: yi.map((y, i) => y - fitted[i]), stdResiduals: null,
    labels: rows.map(s => s.label || ""),
    studiesUsed: rows, Xf: X, yi, vi,
    LL, LL_ML: LL, LL_REML: NaN, ...informationCriteria(LL, npar, k), npar, kBIC: k,
    isClustered: false,
    infinite: [], convergence: { ...found.convergence },
    ...about,
  };
}

// ================= CUSTOM CONTRAST =================
/**
 * testContrast(reg, L)
 * Test an arbitrary linear combination L·β of meta-regression coefficients.
 *
 * @param {object}   reg  metaRegression() result (must not be rankDeficient)
 * @param {number[]} L    contrast vector, length reg.p
 * @returns {{ est: number, se: number, stat: number, p: number, ci: [number,number],
 *             robust: { se: number, stat: number, df: number, p: number, ci: [number,number], reason: string|null }|null }}
 *   robust: with the cluster-robust SE, a t test with df degrees of freedom. Without a test all are NaN (df can be a number), and reason is "no_coefficients" (L is 0),
 *   "undetermined" or "no_variance", as in robustTest(). null if reg has no cluster-robust results.
 */
export function testContrast(reg, L) {
  const { beta, vcov, crit, dist, QEdf, s2 = 1 } = reg;   // vcov excludes the Knapp-Hartung factor s2
  const est    = dot(L, beta);
  const varEst = s2 * quadForm(vcov, L);     // L' V L
  const se     = Math.sqrt(Math.max(0, varEst));
  const stat   = se > 0 ? est / se : NaN;
  const p      = !isFinite(stat) ? NaN
    : dist === "t"
    ? 2 * tCDF(-Math.abs(stat), QEdf)
    : 2 * (1 - normalCDF(Math.abs(stat)));
  const ci = [est - crit * se, est + crit * se];
  return { est, se, stat, p, ci, robust: reg.robustFit ? robustContrast(reg, L, est) : null };
}

function robustContrast({ robustFit: fit, alpha }, L, est) {
  const { se, df, undetermined } = robustOf(fit, fit.back[0].map((_, i) => L.reduce((s, l, j) => s + l * fit.back[j][i], 0)));
  const stat = est / se, half = tCritical(df, alpha) * se;
  const reason = L.every(l => l === 0) ? "no_coefficients" : undetermined ? "undetermined" : Number.isNaN(se) ? "no_variance" : null;
  return { se, stat, df, p: 2 * tCDF(-Math.abs(stat), df), ci: [est - half, est + half], reason };
}

// ================= MULTIPLE COMPARISON CORRECTION =================
/**
 * Adjust an array of p-values for multiple comparisons. NaN (no test) stays NaN and does not count as a test, as in R's p.adjust().
 * @param {number[]} pvals  - raw p-values, m of them not NaN
 * @param {string}   method - "none" | "bonferroni" | "holm"
 * @returns {number[]} adjusted p-values (same length, each in [0,1])
 */
export function adjustPvals(pvals, method) {
  const m = pvals.filter(p => isFinite(p)).length;
  if (!m || method === "none") return pvals.slice();

  if (method === "bonferroni") {
    return pvals.map(p => Math.min(1, isFinite(p) ? p * m : NaN));
  }

  if (method === "holm") {
    // Step-down: sort by ascending p, multiply by decreasing factor, enforce monotonicity.
    const order = pvals.map((_, i) => i).sort((a, b) => {
      if (!isFinite(pvals[a]) && !isFinite(pvals[b])) return 0;
      if (!isFinite(pvals[a])) return 1;
      if (!isFinite(pvals[b])) return -1;
      return pvals[a] - pvals[b];
    });
    const adj = new Array(pvals.length);
    let runMax = 0;
    for (let rank = 0; rank < pvals.length; rank++) {            // those without a p-value come last
      const i = order[rank];
      const raw = pvals[i];
      const a = isFinite(raw) ? Math.min(1, raw * (m - rank)) : NaN;
      if (isFinite(a)) runMax = Math.max(runMax, a);
      adj[i] = isFinite(a) ? runMax : NaN;
    }
    return adj;
  }

  return pvals.slice();
}

// ================= LOCATION-SCALE MODEL =================

// Other solutions of a location-scale model than the one that lsModel() found, only to say that they are there. Two kinds:
//
// better: one that fits clearly better. The likelihood can have several maxima, and the search in lsModel() can end in one that is not the highest, mostly the same
//   one as in metafor. Clearly: the log-likelihood is at least 0.1 higher, so the data are 10% more likely, and the χ² of the LR test rises by 0.2.
//   null, or { gain, LL, tau2_i }.
// equal: those that fit exactly as well, with clearly other τ²ᵢ. Example: two studies alone in a category, with 1 and −1 for a scale moderator that is 0 for all others.
//   The restricted likelihood depends on the sum of their two τ² only, so γ and −γ fit equally well. A list of γ (for Zstd), mostly empty.
//
// reml: with the restricted likelihood. shown: { gamma (for Zstd), raw (γ itself), resid, LL, sure: has SEs of γ, or of some } of the estimates. profileAt: of lsModel(), more exact with
// very unequal variances than the likelihood used here.
// Each LL here is without the constant, as in the search of lsModel().
//
// A better solution is mostly one in which τ² is about 0 for all studies but one to five: those beyond a cut, in some direction in the space of the scale moderators.
// So this tries, in many directions, the cuts that leave 1, 2, 4, 8, ... studies, with several slopes and values of τ². It goes on from the best ones, at most two
// with the same studies beyond the cut: others would mostly lead to the same place.
const BETTER_LL = 0.1, EQUAL_LL = 1e-6;
function otherScaleFits({ vi, Zloc, Zscale, Zstd, reml, shown, profileAt }) {
  const k = vi.length, p = Zloc[0].length, q = Zstd[0].length;
  if (q < 2) return { better: null, equal: [] };            // one τ² for all studies

  // −LL as in lsModel(), without the other results, which makes it many times faster. In units of the typical variance: the same search for the same data in
  // other units. Effects minus the fit shown: against rounding errors, also with an enormous effect in a study that hardly counts there. To save time, it takes one logarithm of a product of many variances, and no exponential if
  // a τ² is so small (below e⁻⁴⁰ = 4e-18 times the variance) that it does not change the sum
  const unit = median(vi), e = Float64Array.from(shown.resid, x => x / Math.sqrt(unit)), vu = Float64Array.from(vi, v => v / unit);
  const none = vu.map(v => Math.log(v) - 40);
  const X = Float64Array.from(Zloc.flat()), Z = Float64Array.from(Zstd.flat()), A = new Float64Array(p * p), b = new Float64Array(p);        // matrices, row by row
  const tau2 = new Float64Array(k), solved = new Float64Array(p);
  const negLL = gamma => {
    let total = 0, product = 1;
    A.fill(0); b.fill(0);
    for (let i = 0, x = 0, z = 0; i < k; i++, x += p, z += q) {
      let logT = 0;
      for (let j = 0; j < q; j++) logT += Z[z + j] * gamma[j];
      tau2[i] = logT < none[i] ? 0 : Math.exp(logT);
      const v = vu[i] + tau2[i], w = 1 / v, ei = e[i];
      product *= v;
      if (product > 1e50 || product < 1e-50) { total += Math.log(product); product = 1; }
      total += w * ei * ei;
      for (let r = 0; r < p; r++) {
        const wx = w * X[x + r];
        b[r] += wx * ei;
        for (let c = 0; c <= r; c++) A[r * p + c] += wx * X[x + c];
      }
    }
    total += Math.log(product);
    for (let r = 0; r < p; r++) {                      // Cholesky: A = LL′, and b becomes L⁻¹b
      const whole = A[r * p + r];
      for (let c = 0; c <= r; c++) {
        let a = A[r * p + c];
        for (let j = 0; j < c; j++) a -= A[r * p + j] * A[c * p + j];
        if (c < r) a /= A[c * p + c];
        else if (a > 1e-10 * whole) a = Math.sqrt(a);
        else return 1e10;                            // what is left is a rounding error
        A[r * p + c] = a;
      }
      for (let j = 0; j < r; j++) b[r] -= A[r * p + j] * b[j];
      b[r] /= A[r * p + r];
      total -= b[r] * b[r];
      if (reml) total += 2 * Math.log(A[r * p + r]);        // log|Z′WZ|
    }
    return Number.isFinite(total) ? total / 2 : 1e10;
  };
  // Its derivatives: with vᵢ + τᵢ² = 1/w, ∂(−LL)/∂τᵢ² = ½·(w − w²·residual² − w²·x′A⁻¹x), the last term with REML only, and ∂τᵢ²/∂γ = τᵢ²·zᵢ
  const slopes = gamma => {
    const g = new Array(q).fill(0);
    if (negLL(gamma) === 1e10) return g;               // also calculates tau2, A and b
    for (let i = 0, x = 0, z = 0; i < k; i++, x += p, z += q) if (tau2[i] > 0) {
      const w = 1 / (vu[i] + tau2[i]);
      let residual = e[i], size = 0;
      for (let r = 0; r < p; r++) {                    // L⁻¹x
        let a = X[x + r];
        for (let c = 0; c < r; c++) a -= A[r * p + c] * solved[c];
        solved[r] = a / A[r * p + r];
        residual -= solved[r] * b[r];
        size += solved[r] * solved[r];
      }
      const d = tau2[i] * w * (1 - w * residual * residual - (reml ? w * size : 0)) / 2;
      for (let j = 0; j < q; j++) g[j] += d * Z[z + j];
    }
    return g;
  };

  // Directions: each scale moderator, the sum and the difference of two, and with several moderators also others, spread evenly (a sequence of Kronecker type:
  // multiples of the powers of 1/root, root^q = root + 1, without their whole part). At most 100, and fewer with many studies, to save time
  const standard = x => {
    const mean = sum(x) / k, sd = Math.sqrt(x.reduce((acc, v) => acc + (v - mean) ** 2, 0) / k);
    return sd > 0 ? x.map(v => (v - mean) / sd) : null;
  };
  const fewer = Math.min(1, (100 / k) ** 1.25), most = Math.max(20, Math.round(100 * fewer)), directions = [], add = x => {
    const u = standard(x);
    if (u && directions.length < most && !directions.some(d => Math.abs(dot(d, u)) > 0.9999 * k)) directions.push(u);
  };
  for (const Z of [Zscale, Zstd]) for (let j = 1; j < q; j++) add(Z.map(z => z[j]));
  for (const Z of [Zscale, Zstd]) for (let j = 1; j < q; j++) for (let l = 1; l < j; l++) {
    const x = standard(Z.map(z => z[j])), y = standard(Z.map(z => z[l]));
    add(x.map((v, i) => v + y[i])); add(x.map((v, i) => v - y[i]));
  }
  if (q > 2) {
    let root = 2;
    for (let i = 0; i < 60; i++) root = (1 + root) ** (1 / q);
    for (let i = 1; i <= most; i++) {
      const c = Zstd[0].map((_, j) => j === 0 ? 0 : normalQuantile((0.5 + i * root ** -j) % 1));
      add(Zstd.map(z => dot(z, c)));
    }
  }

  const tried = [];
  for (const d of directions) for (const sign of [1, -1]) {
    // Different values only: equal sums of moderators can differ by a rounding error
    const u = d.map(v => sign * v), values = u.slice().sort((a, c) => c - a).filter((v, i, all) => i === 0 || all[i - 1] - v > 1e-6);
    const along = Zstd[0].map((_, j) => dot(Zstd.map(z => z[j]), u) / k);                     // u = Zstd·along: the columns of Zstd are uncorrelated
    for (let n = 1; n < values.length; n *= 2) for (const slope of [5, 20, 80]) for (const logT of [-1, 1, 3]) {
      const x = along.map(v => v * slope);
      x[0] = logT - slope * (values[n - 1] + values[n]) / 2;
      tried.push({ x, f: negLL(x) });
    }
  }
  const starts = [], count = {}, enough = Math.max(4, Math.round(150 * fewer));
  for (const { x } of tried.sort((a, c) => a.f - c.f)) {
    if (starts.length === enough) break;
    const beyond = Zstd.map((z, i) => dot(z, x) > Math.log(vu[i]) ? 1 : 0).join("");
    count[beyond] = (count[beyond] ?? 0) + 1;
    if (count[beyond] <= 2) starts.push(x);
  }

  // Where an equal solution is to be expected: with the other sign for one uncorrelated column, or with another slope for one moderator. For the second, all other coefficients stay
  // as they are, and τ² at the median of the moderator too (0 in the example, so only the two studies change). The slopes tried go from 0.05 to 1000 for the study farthest from the median, on the
  // log scale of τ², in steps of 7%, in both directions. In the example, also with 3 and −1 in place of 1 and −1, the equal solution is on this line: it is a maximum there. So each maximum is a start
  const inUnits = (x, factor) => x.map((v, j) => j === 0 ? v + factor * Math.log(unit) : v);          // the first column of Zstd is all 1
  const own = inUnits(shown.gamma, -1), slopesTried = Array.from({ length: 148 }, (_, i) => 0.05 * 1.07 ** i), line = [...slopesTried.map(v => -v).reverse(), 0, ...slopesTried];
  for (let j = 1; j < q; j++) {
    starts.push(own.map((v, l) => l === j ? -v : v));
    const x = Zscale.map(z => z[j]), middle = median(x), far = Math.max(...x.map(v => Math.abs(v - middle))), column = own.map((_, l) => dot(Zstd.map(z => z[l]), x.map(v => v - middle)) / k);
    const at = slope => own.map((v, l) => v + (slope / far - shown.raw[j]) * column[l]), now = shown.raw[j] * far, f = line.map(slope => negLL(at(slope)));
    for (let i = 1; i < line.length - 1; i++)
      if (f[i] < f[i - 1] && f[i] <= f[i + 1] && !(line[i - 1] <= now && now <= line[i + 1])) starts.push(at(line[i]));      // the last: not the solution shown
  }

  const fits = starts.map(x => bfgs(negLL, x, { maxIter: 600, gtol: 1e-7, grad: slopes })), best = fits.reduce((a, c) => c.fval < a.fval ? c : a);
  const found = profileAt(inUnits(best.x, 1)), gain = found ? found.LL - shown.LL : 0;

  // Equal: a maximum of its own, so the likelihood is lower between the two
  const tau2Of = x => Zstd.map(z => unit * Math.exp(dot(z, x))), equal = [], differ = (s, t) => s.some((v, i) => Math.abs(v - t[i]) > 0.01 * (vi[i] + Math.max(v, t[i]))), f0 = negLL(own), known = [tau2Of(own)];
  if (shown.sure) for (const { x, fval } of fits) {
    if (!(Math.abs(fval - f0) <= EQUAL_LL && negLL(x.map((v, j) => (v + own[j]) / 2)) > Math.max(fval, f0) + EQUAL_LL)) continue;
    const tau2 = tau2Of(x);
    if (known.every(t => differ(t, tau2))) { known.push(tau2); equal.push(inUnits(x, 1)); }
  }
  return { better: gain >= BETTER_LL ? { gain, LL: found.LL, tau2_i: found.tau2_i } : null, equal };
}

// How much lower f could still become near x, if it is a parabola there: ½·g′H⁻¹g. inv: H⁻¹, the inverse of the Hessian at x.
// steps: those of the numerical derivatives, one per parameter. NaN if f cannot be calculated around x
function couldGain(f, x, inv, steps) {
  const g = steps.map((h, j) => {
    const at = d => f(x.map((v, i) => i === j ? v + d : v));
    return (at(h) - at(-h)) / (2 * h);
  });
  return quadForm(inv, g) / 2;
}

// With REML, do the location and scale moderators leave γ determined? Not if a continuous range of values of γ gives the same restricted likelihood, for any data:
//   - a study that alone determines a coefficient of β, such as the only one of its category, says nothing about its own τ², because it fits exactly
//   - two studies in a category say something about the sum of their two τ² only, not about each one
//   - and so on: with M = I − X(X′X)⁻¹X′, that likelihood depends on the τᵢ² only through the matrix Σᵢ (vᵢ + τᵢ²)·mᵢmᵢ′, mᵢ: column i of M
// So γ is not determined if some change of it, that is a change of the τᵢ² by cᵢ, changes nothing in that matrix: Σᵢ cᵢ·mᵢmᵢ′ = 0. The size of this sum (squares of all its
// numbers) is c′(M∘M)c, with M∘M: every number of M squared. The smallest it can be if Σ cᵢ² = 1 is the smallest eigenvalue of Q′(M∘M)Q, with Q an orthonormal
// basis of all possible c. It counts as 0 up to 1e-14, the limit of wls() for squares.
// c depends on γ, but whether there is such a change is the same for all γ, apart from exceptional ones, such as a slope of exactly 0. So this is calculated at an arbitrary γ, in which τ² differs
// between the studies by a factor of at most e²: the data and the estimates do not count, and large differences between variances give no rounding errors.
// Zloc, Zstd: the two design matrices with uncorrelated columns
function scaleDetermined(Zloc, Zstd) {
  const k = Zloc.length, logT = Zstd.map(z => z.reduce((acc, x, j) => acc + x * Math.cos(j + 1), 0)), most = Math.max(...logT.map(Math.abs));
  const basis = uncorrelated(Zstd.map((z, i) => z.map(x => x * Math.exp(logT[i] / most))));
  if (!basis) return false;
  const Q = basis.Z, size = Q[0].map(() => Q[0].map(() => 0));                     // Q′Q = k·I
  for (let i = 0; i < k; i++) {
    const sums = Q[0].map(() => 0);                    // row i of (M∘M)Q
    for (let l = 0; l < k; l++) {
      const m2 = ((i === l ? 1 : 0) - dot(Zloc[i], Zloc[l]) / k) ** 2;
      Q[l].forEach((x, j) => { sums[j] += m2 * x; });
    }
    Q[i].forEach((x, a) => sums.forEach((y, b) => { size[a][b] += x * y / k; }));
  }
  return cholFactor(size.map((row, a) => row.map((x, b) => a === b ? x - 1e-14 : x))) !== null;                 // positive definite: every eigenvalue is above 1e-14
}

// The search for γ in lsModel() went off to infinity, because τ² is estimated as 0 for some studies, such as those of one category. Which coefficients are still
// finite, and what are their SEs? In the limit the τ² of those studies is exactly 0. The likelihood then depends on γ only through log τᵢ² = zᵢ′γ of the other
// studies. So a coefficient is finite if it is a combination of these zᵢ′γ, and any value of the others fits equally well.
// This is an ordinary problem with fewer coefficients, u, for uncorrelated columns. SE: from the Hessian of −LL over u.
// A τ² may also be tiny with finite coefficients, such as far down a slope: if zᵢ is a combination of those of the other studies, the study keeps its own τ².
//
// profileOf: of lsModel(), for any τᵢ². tau2_i and LL: the estimates shown.
// Returns { finite, back, gamma, vcov }: finite[j] says whether γⱼ has an SE. If so, γⱼ = back[j]·gamma, as γ = M·gamma in lsModel(), and vcov is the covariance of gamma.
// null if no coefficient is finite, or if it is not certain that the search was going to this limit: the limit must fit as well as the estimates, and be a maximum over u.
// ZERO_TAU2: relative to the sampling variance. In random data fewer than 1 in 100 studies have a τ² between 1e-7 and 1e-4 times that
const ZERO_TAU2 = 1e-5;
function finiteScale({ vi, Zloc, Zstd, M, reml, tau2_i, LL, profileOf }) {
  const size = x => Math.sqrt(dot(x, x)), some = tau2_i.map((t, i) => t >= ZERO_TAU2 * vi[i]), basis = spanOf(Zstd.filter((_, i) => some[i]), 1e-10);
  if (basis.length === 0 || basis.length === M.length) return null;
  // The coordinates of a vector for this basis, and whether it is a combination of it. What rounding errors leave of a combination is below 1e-13, of any other above 1e-5
  const partOf = x => { const rest = x.slice(), along = split(rest, basis); return { along, inside: size(rest) <= 1e-9 * size(x) }; };
  const studies = Zstd.map(partOf), coefs = M.map(partOf);
  const own = coefs.some(c => c.inside) ? uncorrelated(studies.filter((_, i) => some[i]).map(s => s.along)) : null;
  if (!own) return null;

  const toOwn = ({ along }) => own.back.map((_, j) => own.back.reduce((acc, row, i) => acc + along[i] * row[j], 0));
  const U = studies.map(s => s.inside ? toOwn(s) : null);                    // null: τ² = 0
  if (reml && !scaleDetermined(Zloc, U.map(row => row ?? own.back.map(() => 0)))) return null;
  const used = U.filter((_, i) => some[i]), logT = tau2_i.filter((_, i) => some[i]).map(Math.log), u = own.back.map((_, j) => dot(used.map(row => row[j]), logT) / used.length);
  const negLL = x => { const res = profileOf(U.map(row => row ? Math.exp(dot(row, x)) : 0)); return res ? -res.LL : 1e10; };
  if (!(Math.abs(negLL(u) + LL) <= EQUAL_LL)) return null;
  const steps = hessianSteps(u), vcov = usableInverse(numericalHessian(negLL, u, undefined, steps));
  if (!vcov || !(couldGain(negLL, u, vcov, steps) <= 1e-8)) return null;
  return { finite: coefs.map(c => c.inside), back: coefs.map(toOwn), gamma: u, vcov };
}

// For the numerical derivatives of −LL in lsModel(). Steps of at most 0.001: if γ runs off to infinity, longer ones give an SE that is not there
const hessianSteps = x => x.map(g => Math.min(1e-3, Math.max(1e-4, 1e-4 * Math.abs(g))));
// The inverse of the Hessian, or null if the likelihood stays flat in some direction: the Hessian is not positive definite, or an SE of log τ² is enormous
function usableInverse(H) {
  const inv = cholFactor(H) === null ? null : matInverse(H);
  return inv?.every((row, j) => row[j] < 100 ** 2) ? inv : null;
}

/**
 * Location-scale meta-regression (rma.ls equivalent).
 *
 * Fits separate moderator models for:
 *   Location (mean):  E[yᵢ] = Xᵢ β
 *   Scale (log τ²):   log(τᵢ²) = Zᵢ γ  →  τᵢ² = exp(Zᵢ γ)
 *
 * Estimation: REML or ML, over γ only, because γ determines the best β:
 *   β̂(γ) = (X'W(γ)X)⁻¹ X'W(γ) y,  wᵢ = 1/(vᵢ + exp(Zᵢγ))
 *   ML:   LL(γ) = −½ Σ [ log(2π) + log(vᵢ + τᵢ²) + (yᵢ − Xᵢ β̂)²/(vᵢ + τᵢ²) ]
 *   REML: LL(γ) = the same with (k − p)/2·log(2π) in place of k/2·log(2π), + ½ log|X'X| − ½ log|X'W(γ)X|   (Viechtbauer & López-López, 2022, eq. 9)
 *   Both as metafor's logLik(). The search leaves out what does not depend on γ, log(2π) and log|X'X|: LL, LL0 and better.LL have it.
 *   AIC and BIC count p + q parameters, and BIC k studies with ML, k − p with REML. With REML, LL, AIC and BIC of two models can only be compared if X is
 *   the same. That is so in the LR test of the scale moderators.
 *
 * @param {object[]} studies      - array of study objects with yi, vi
 * @param {object[]} locMods      - location moderators { key, type, transform }
 * @param {object[]} scaleMods    - scale moderators { key, type, transform }
 * @param {object}   [opts]
 *   method    "REML"|"ML"  (default "REML"). Any other one gives an error
 *   ciMethod  "normal"|"t"|"KH"  (default "normal"). "t" and "KH": t and F tests with k−p df
 *             (location) and k−q df (scale); "KH" also rescales the location SEs
 *   alpha     confidence level (default 0.05)
 *   maxIter   most iterations of the search (default 600)
 * @returns structured result object
 */
export function lsModel(studies, locMods = [], scaleMods = [], opts = {}) {
  const method      = opts.method      ?? "REML";
  const ciMethod    = opts.ciMethod    ?? "normal";
  const alpha       = opts.alpha       ?? 0.05;
  const maxIter     = opts.maxIter     ?? 600;
  const locInteractions = opts.locInteractions ?? [];

  // ---- Filter valid studies ----
  const valid = validStudies(studies);

  // ---- Build design matrices ----
  const complete = completeDesign(completeDesign(valid, scaleMods).rows, locMods, locInteractions), rows = complete.rows;
  const { design: scaleDM, ...scaleSpline } = completeDesign(rows, scaleMods);
  const locDM  = complete.design, noSpline = complete.noSpline ?? scaleSpline.noSpline;
  const Xloc   = locDM.X;
  const Zscale = scaleDM.X;
  const kf     = rows.length;
  const yi     = rows.map(s => s.yi);
  const vi     = rows.map(s => s.vi);
  const p      = locDM.p;    // location parameters
  const q      = scaleDM.p;  // scale parameters

  const emptyResult = {
    beta: Array(p).fill(NaN), se_beta: Array(p).fill(NaN),
    zval_beta: Array(p).fill(NaN), pval_beta: Array(p).fill(NaN),
    ci_beta: Array(p).fill([NaN, NaN]),
    gamma: Array(q).fill(NaN), se_gamma: Array(q).fill(NaN),
    zval_gamma: Array(q).fill(NaN), pval_gamma: Array(q).fill(NaN),
    ci_gamma: Array(q).fill([NaN, NaN]),
    tau2_i: Array(kf).fill(NaN),
    QE: NaN, QEdf: kf - p, QEp: NaN,
    QM_loc: NaN, QM_locDf: p - 1, QM_locP: NaN,
    QM_scale: NaN, QM_scaleDf: q - 1, QM_scaleP: NaN,
    LRchi2: NaN, LRdf: q - 1, LRp: NaN,
    method, LL: NaN, LL0: NaN, AIC: NaN, BIC: NaN, I2: NaN, better: null, equal: [],
    locColNames: locDM.colNames, scaleColNames: scaleDM.colNames,
    locColMap: locDM.modColMap, scaleColMap: scaleDM.modColMap,
    locKnots: locDM.modKnots, scaleKnots: scaleDM.modKnots,
    locCentres: locDM.modCentres, scaleCentres: scaleDM.modCentres,
    k: kf, p, q, rankDeficient: true, converged: false,
    studiesUsed: rows, yi, vi,
  };

  if (method !== "REML" && method !== "ML") return { ...emptyResult, rankDeficientCause: null, error: "The location-scale model needs REML or ML" };
  const reml = method === "REML";
  if (noSpline) return { ...emptyResult, rankDeficientCause: "few_values", error: noSpline, shortSplines: [...complete.shortSplines, ...scaleSpline.shortSplines] };
  if (kf < p + q) return { ...emptyResult, rankDeficientCause: "insufficient_k", error: "Insufficient studies for a location-scale model" };

  // Uncorrelated columns in place of Xloc, as in metaRegression(): β = back·(coefficients of Zloc)
  const basis = independent(Xloc);
  if (!basis) return { ...emptyResult, rankDeficientCause: "collinear", error: "Collinear moderators" };
  const { Z: Zloc, back } = basis;

  // The same for the scale moderators: γ = M·(coefficients of Zstd). The search over γ would also fail with a column of Z that has a large mean or range,
  // such as a year or a sample size.
  const scaleBasis = independent(Zscale);
  if (!scaleBasis) return { ...emptyResult, rankDeficientCause: "collinear", error: "Collinear scale moderators",       // also a constant moderator
    convergence: { converged: false, iters: 0, maxIters: maxIter, reason: 'singular_hessian', source: 'bfgs_locScale' } };
  const { Z: Zstd, back: M } = scaleBasis;

  // log|Z′WZ| (Z: Zloc) for REML. The search can try a τ² of about 1e200 for every study. The determinant itself is then too small for a number and becomes 0,
  // and LL = +∞, although in fact LL goes to −∞ there. logDet() adds logarithms, so it has no such limit.
  // logDetV: of wls(), log|(Z′WZ)⁻¹| if some weights are far larger than others
  const logDetInfo = (w, logDetV) => logDetV !== undefined ? -logDetV
    : logDet(back.map((_, r) => back.map((_, c) => Zloc.reduce((acc, z, i) => acc + w[i] * z[r] * z[c], 0))));

  // ---- Likelihood over γ (for Zstd), with the best β for each γ ----
  // Returns { coef (of Zloc), tau2_i, w, resid, LL } for a given gamma vector; null if there is no finite likelihood.
  const profileAt = gamma => profileOf(Zstd.map(z => Math.exp(dot(z, gamma))));
  function profileOf(tau2_i) {
    const w      = vi.map((v, i) => 1 / (v + tau2_i[i]));
    const { beta: coef, rankDeficient, logDetV } = wls(Zloc, yi, w);
    if (rankDeficient) return null;
    const resid = yi.map((y, i) => y - dot(Zloc[i], coef));
    const ML    = -0.5 * resid.reduce((acc, e, i) => {
      return acc + Math.log(vi[i] + tau2_i[i]) + e * e * w[i];
    }, 0);
    const LL    = reml ? ML - logDetInfo(w, logDetV) / 2 : ML;
    return Number.isFinite(LL) ? { coef, tau2_i, w, resid, LL } : null;
  }

  // Objective: −LL (minimise).
  function negLL(gamma) {
    const res = profileAt(gamma);
    return res ? -res.LL : 1e10;
  }

  // ---- Model without scale moderators (one τ²): baseline of the LR test and a start ----
  const best    = fits => fits.reduce((a, b) => b.fval < a.fval ? b : a);
  const search  = (fn, start) => bfgs(fn, start, { maxIter, gtol: 1e-7 });
  const medVi   = median(vi);
  const tau2One = tau2_metaReg(yi, vi, Zloc, method).tau2;
  const logTau2 = [tau2One, medVi * 0.1, medVi].filter(t => t > 0).map(Math.log);
  const null1   = g => negLL([g[0], ...Array(q - 1).fill(0)]);
  const opt0    = best(logTau2.map(g => search(null1, [g])));

  // ---- Optimise ----
  // Several starts, because the likelihood can have more than one maximum. The first is the
  // solution without scale moderators, so the full model never fits worse than that one.
  const starts = [opt0.x[0], ...logTau2].map(g => [g, ...Array(q - 1).fill(0)]);
  for (let j = 1; j < q; j++) for (const s of [-1, 1])
    starts.push(starts[0].map((g, i) => i === j ? s : g));
  const opt = best(starts.map(s => search(negLL, s)));
  const gamma_std = opt.x;
  const gamma_hat = M.map(row => dot(row, gamma_std));
  const pr        = profileAt(gamma_std);
  const noFit = { ...emptyResult, rankDeficientCause: "numerical", error: "The location-scale model could not be calculated for these data" };
  if (!pr) return noFit;

  const { coef, tau2_i, w, resid, LL } = pr;

  // ---- SE for β: (X'W(γ̂)X)⁻¹ ----
  // Knapp-Hartung: multiplied by s² = Σ wᵢeᵢ² / (k−p). vcov_beta includes s².
  const { vcov: vcov_coef0, rankDeficient: rdBeta } = wls(Zloc, yi, w);
  if (rdBeta) return noFit;
  const useT = ciMethod === "t" || ciMethod === "KH";
  const s2   = ciMethod === "KH" ? withoutNoise(resid.reduce((acc, e, i) => acc + w[i] * e * e, 0)) / (kf - p) : 1;
  const vcov_coef = vcov_coef0.map(row => row.map(v => v * s2)), { beta, vcov: vcov_beta } = backToX(back, coef, vcov_coef);

  // ---- SE for γ: numerical Hessian of negLL at γ̂ ----
  // γ is not estimable when the likelihood stays flat in some direction, for example when τ² is estimated as 0: see usableInverse().
  // With REML the model itself can have such a direction. Rounding errors can then look like a finite SE, so this is not left to the Hessian.
  const steps = hessianSteps(gamma_std), flat = reml && !scaleDetermined(Zloc, Zstd);
  const vcov_gamma_raw = flat ? null : usableInverse(numericalHessian(negLL, gamma_std, undefined, steps));
  const rdGamma = vcov_gamma_raw === null;
  // Without that: the coefficients that are finite all the same. `scale`: γ = back·gamma, and the covariance of gamma
  const partial = rdGamma && !flat ? finiteScale({ vi, Zloc, Zstd, M, reml, tau2_i, LL, profileOf }) : null;
  const scale = partial ?? (rdGamma ? null : { back: M, gamma: gamma_std, vcov: vcov_gamma_raw }), hasSE = cols => !!scale && cols.every(j => partial?.finite[j] ?? true);
  const vcov_gamma = Array.from({ length: q }, (_, i) => Array.from({ length: q }, (_, j) => !hasSE([i, j]) ? NaN
    : scale.back[i].reduce((acc, a, l) => acc + a * dot(scale.vcov[l], scale.back[j]), 0)));              // back V back'

  // The search can stop at the maximum and still say that it did not converge: close to it, a step changes the likelihood by less than its rounding errors.
  // So what counts then is how much the log-likelihood could still rise, with gradient g and Hessian H of −LL: ½·g′H⁻¹g.
  const converged = !rdGamma && (opt.converged || couldGain(negLL, gamma_std, vcov_gamma_raw, steps) <= 1e-8);

  // ---- Inference for β ----
  const df_beta = kf - p, df_gamma = kf - q;
  const critFor = df => useT ? tCritical(df, alpha) : normalQuantile(1 - alpha / 2);
  const pFor    = (stat, df) => useT ? 2 * tCDF(-Math.abs(stat), df) : 2 * (1 - normalCDF(Math.abs(stat)));
  // Wald test of several coefficients: F (statistic divided by its df) or χ²
  const waldFor = (Q, df, df2) => useT
    ? { stat: Q / df, p: fTailP(Q / df, df, df2) }
    : { stat: Q, p: 1 - chiSquareCDF(Q, df) };
  const crit = critFor(df_beta), crit_gamma = critFor(df_gamma);
  const se_beta  = diagSE(vcov_beta);
  const zval_beta = beta.map((b, j) => b / se_beta[j]);
  const pval_beta = zval_beta.map(z => pFor(z, df_beta));
  const ci_beta   = beta.map((b, j) => [b - crit * se_beta[j], b + crit * se_beta[j]]);

  // ---- Inference for γ ----
  const se_gamma   = diagSE(vcov_gamma);
  const zval_gamma = gamma_hat.map((g, j) => g / se_gamma[j]);
  const pval_gamma = zval_gamma.map(z => pFor(z, df_gamma));
  const ci_gamma   = gamma_hat.map((g, j) => [g - crit_gamma * se_gamma[j], g + crit_gamma * se_gamma[j]]);

  // ---- QE: residual heterogeneity (FE-based, same convention as metaRegression) ----
  const w0  = vi.map(v => 1 / v);
  const { beta: coefFE, vcov: vcov_FE, rankDeficient: rdFE, free: freeFE } = wls(Zloc, yi, w0);
  const QE  = !rdFE ? yi.reduce((acc, y, i) => {
    const e = y - dot(Zloc[i], coefFE);
    return acc + w0[i] * e * e;
  }, 0) : NaN;
  const QEdf = kf - p;
  const QEp  = QEdf > 0 && isFinite(QE) ? 1 - chiSquareCDF(QE, QEdf) : NaN;

  // ---- QM for location moderators (Wald test on β[1..p-1]) ----
  const waldOf = (inside, cols, df2) => {
    const t = testable({ inside }, cols), inv = t && matInverse(t.vcov);
    return inv ? waldFor(quadForm(inv, t.beta), cols.length, df2) : { stat: NaN, p: NaN };
  };
  const waldLoc = cols => waldOf({ back, gamma: coef, vcov: vcov_coef }, cols, df_beta);
  const QM_locDf = p - 1, { stat: QM_loc, p: QM_locP } = p > 1 ? waldLoc(Array.from({ length: p - 1 }, (_, i) => i + 1)) : { stat: NaN, p: NaN };

  // ---- QM for scale moderators (Wald test on γ[1..q-1]) ----
  const waldScale = cols => waldOf(scale, cols, df_gamma), allScale = Array.from({ length: q - 1 }, (_, i) => i + 1);
  const QM_scaleDf = q - 1, { stat: QM_scale, p: QM_scaleP } = q > 1 && hasSE(allScale) ? waldScale(allScale) : { stat: NaN, p: NaN };

  // ---- Likelihood ratio test for scale moderators ----
  // Compare full model (q scale params) vs intercept-only scale model (1 scale param). With REML too: X is the same in both (Viechtbauer & López-López,
  // 2022, section 2.5.3).
  let LRchi2 = NaN, LRdf = q - 1, LRp = NaN, LL0 = NaN;
  if (q > 1) {
    LL0    = -opt0.fval;
    LRchi2 = 2 * (LL - LL0);
    LRp    = LRchi2 > 0 ? 1 - chiSquareCDF(LRchi2, LRdf) : 1;
  }

  // ---- I² (residual) using mean τ² ----
  const tau2_mean = tau2_i.reduce((s, t) => s + t, 0) / kf;
  const typical = !rdFE && QEdf > 0 ? typicalVariance(w0, Zloc, vcov_FE, freeFE) : NaN;
  const I2 = Number.isNaN(typical) ? 0 : residualI2(tau2_mean, typical);

  // ---- Per-location-moderator Wald tests (includes interaction terms) ----
  const _allLocTermKeys = [
    ...locMods.map(m => m.key),
    ...locInteractions.map(ix => ix.name),
  ];
  const locModTests = _allLocTermKeys.map((key, i) => {
    const colIdxs = locDM.modColMap[key] ?? [];
    const df = colIdxs.length, interaction = i >= locMods.length;
    if (df === 0) return { name: key, interaction, colIdxs, QM: NaN, QMdf: 0, QMp: NaN };
    const { stat, p: pv } = waldLoc(colIdxs);
    return { name: key, interaction, colIdxs, QM: stat, QMdf: df, QMp: pv };
  });

  // ---- Per-scale-moderator Wald tests ----
  const scaleModTests = scaleMods.map(({ key }) => {
    const colIdxs = scaleDM.modColMap[key] ?? [];
    const df = colIdxs.length;
    if (df === 0 || !hasSE(colIdxs)) return { name: key, colIdxs, QM: NaN, QMdf: 0, QMp: NaN, ...(partial ? { withoutSE: colIdxs.filter(j => !hasSE([j])).length } : {}) };       // how many of its coefficients
    const { stat, p: pv } = waldScale(colIdxs);
    return { name: key, colIdxs, QM: stat, QMdf: df, QMp: pv };
  });

  // ---- Are there other solutions, better or equally good? ----
  const { better, equal } = otherScaleFits({ vi, Zloc, Zscale, Zstd, reml, shown: { gamma: gamma_std, raw: gamma_hat, resid, LL, sure: converged || !!partial }, profileAt });

  // ---- Fitted values and residuals ----
  const fitted    = rows.map((_, i) => dot(Zloc[i], coef));
  const residuals = yi.map((y, i) => y - fitted[i]);

  // ---- Log-likelihood with the parts that do not depend on γ, AIC, BIC ----
  // Z′Z = k·I, as in metaRegression()
  const constant  = (reml ? kf - p : kf) / 2 * Math.log(2 * Math.PI) - (reml ? p / 2 * Math.log(kf) : 0);
  const { AIC, BIC } = informationCriteria(LL - constant, p + q, reml ? Math.max(kf - p, 1) : kf);

  return {
    beta, se_beta, zval_beta, pval_beta, ci_beta,
    gamma: gamma_hat, se_gamma, zval_gamma, pval_gamma, ci_gamma,
    tau2_i, tau2_mean, viTypical: Number.isNaN(typical) ? Math.min(...vi) : typical,
    vcov_beta, vcov_gamma,
    QE, QEdf, QEp,
    QM_loc, QM_locDf, QM_locP,
    QM_scale, QM_scaleDf, QM_scaleP,
    LRchi2, LRdf, LRp,
    method, LL: LL - constant, LL0: LL0 - constant, AIC, BIC, I2,
    better: better && { ...better, LL: better.LL - constant },                                                                   // see otherScaleFits()
    equal: equal.map(x => { const at = profileAt(x); return { gamma: M.map(row => dot(row, x)), beta: back.map(row => dot(row, at.coef)), tau2_i: at.tau2_i }; }),
    Xf: Xloc,
    locColNames: locDM.colNames,
    scaleColNames: scaleDM.colNames,
    locColMap: locDM.modColMap,
    scaleColMap: scaleDM.modColMap,
    locKnots: locDM.modKnots,
    scaleKnots: scaleDM.modKnots,
    locCentres: locDM.modCentres,
    scaleCentres: scaleDM.modCentres,
    locModTests, scaleModTests,
    k: kf, p, q,
    rankDeficient: false,
    convergence: { converged, iters: opt.iters, maxIters: maxIter,
                   reason: rdGamma ? 'singular_hessian' : !converged ? 'max_iters' : null,        // the first says why there are no SEs
                   withoutSE: partial && scaleDM.colNames.filter((_, j) => !hasSE([j])),            // the names of the coefficients without an SE if only some have none: see finiteScale(). Otherwise null
                   flat,                               // true: with REML, no data for this model determine γ (scaleDetermined()). The reason is then 'singular_hessian'
                   source: 'bfgs_locScale' },
    studiesUsed: rows,
    fitted, residuals,
    yi, vi,
    labels: rows.map(s => s.label || ""),
    crit, alpha, s2,
    test: useT ? ciMethod : "z", dist: useT ? "t" : "z", QMdist: useT ? "F" : "chi2", df_beta, df_gamma,
  };
}

// ---- Internal: hierarchical effects, method of moments ----
//
// robu(..., modelweights = "HIER", small = FALSE) of the R package robumeta; the model is that of Hedges, Tipton & Johnson (2010), eqs. 18 to 20.
//
// Step 1: 1/vᵢⱼ WLS → β₀, residuals
// Step 2: τ² (between clusters) and ω² (within clusters), named as in robumeta
// Step 3: rveFit() with the weights 1/(vᵢⱼ + τ² + ω²)
function _rveHIERMoM(clusterMap, k, p, columns, xVec, options) {
  const m = clusterMap.size;
  // ── Step 1: initial WLS with Wᵢ = diag(1/vᵢⱼ) ──
  const B0    = Array.from({ length: p }, () => new Array(p).fill(0));
  const bVec0 = new Array(p).fill(0);
  const clData = [];

  for (const clStudies of clusterMap.values()) {
    const ki = clStudies.length;
    const SX = new Array(p).fill(0);    // Σⱼ (1/vⱼ) xⱼ  (weighted)
    const sumX = new Array(p).fill(0);  // Σⱼ xⱼ          (unweighted)
    let SWi = 0, SWWi = 0, SVi = 0;

    for (const s of clStudies) {
      const wj = 1 / s.vi;
      const xj = xVec(s);
      SWi += wj; SWWi += wj * wj; SVi += s.vi;
      for (let r = 0; r < p; r++) {
        SX[r]    += wj * xj[r];
        sumX[r]  += xj[r];
        bVec0[r] += wj * xj[r] * s.yi;
        for (let c = 0; c < p; c++) B0[r][c] += wj * xj[r] * xj[c];
      }
    }
    clData.push({ ki, SX, sumX, SWi, SWWi, SVi, clStudies });
  }

  const Q0 = matInverse(B0);
  if (Q0 === null) return { error: "Design matrix is singular (collinear moderators?)." };
  const beta0 = Q0.map(row => row.reduce((acc, v, j) => acc + v * bVec0[j], 0));

  // ── Precompute Q0·SXᵢ and Q0·sumXᵢ per cluster ──
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const mvMul = (M, v) => M.map(row => dot(row, v));

  for (const ci of clData) {
    ci.qSX   = mvMul(Q0, ci.SX);
    ci.qsumX = mvMul(Q0, ci.sumX);
  }

  // G = Q0 · (Σᵢ sumXᵢ·sumXᵢ') · Q0 = Σᵢ qsumXᵢ·qsumXᵢ'  (p×p)
  const G = Array.from({ length: p }, (_, r) =>
    new Array(p).fill(0).map((_, c) =>
      clData.reduce((acc, ci) => acc + ci.qsumX[r] * ci.qsumX[c], 0)
    )
  );

  // ── Step 2: residuals, Qe, Qa ──
  let Qe = 0, Qa = 0;
  for (const ci of clData) {
    let sumE = 0;
    for (const s of ci.clStudies) {
      const xj = xVec(s);
      const ej = s.yi - dot(xj, beta0);
      Qe += ej * ej / s.vi;
      sumE += ej;
    }
    Qa += sumE * sumE;
  }

  // ── Step 3: trace terms for MoM formula (robu HIER, eq. A1–B2) ──
  let sumKsq = 0, sumV = 0, sumW = 0;
  let trQJX = 0, trQWJWX = 0, trQWJX = 0, trQWJJX = 0;
  let trQJX_QWJWX = 0, trQWWX = 0, trQJX_QWWX = 0;

  for (const ci of clData) {
    sumKsq += ci.ki * ci.ki;
    sumV   += ci.SVi;
    sumW   += ci.SWi;
    trQJX    += dot(ci.sumX, ci.qsumX);          // sumXᵢ'Q₀sumXᵢ
    trQWJWX  += dot(ci.SX,   ci.qSX);            // SXᵢ'Q₀SXᵢ
    trQWJX   += dot(ci.sumX, ci.qSX);            // sumXᵢ'Q₀SXᵢ
    trQWJJX  += ci.ki * dot(ci.sumX, ci.qSX);    // kᵢ·sumXᵢ'Q₀SXᵢ
    // SXᵢ'·G·SXᵢ
    let sxGsx = 0;
    for (let r = 0; r < p; r++) for (let c = 0; c < p; c++) sxGsx += ci.SX[r] * G[r][c] * ci.SX[c];
    trQJX_QWJWX += sxGsx;
  }

  // Per-study terms for trQWWX and trQJX_QWWX
  for (const ci of clData) {
    for (const s of ci.clStudies) {
      const wj2 = 1 / (s.vi * s.vi);
      const xj  = xVec(s);
      const qxj = mvMul(Q0, xj);
      const xqx = dot(xj, qxj);
      let xGx = 0;
      for (let r = 0; r < p; r++) for (let c = 0; c < p; c++) xGx += xj[r] * G[r][c] * xj[c];
      trQWWX    += wj2 * xqx;
      trQJX_QWWX += wj2 * xGx;
    }
  }

  // ── MoM estimates ──
  const C2 = k - p;
  const A1 = sumKsq - 2 * trQWJJX + trQJX_QWJWX;
  const B1 = k      - 2 * trQWJX  + trQJX_QWWX;
  const C1 = sumV   - trQJX;
  const A2 = sumW   - trQWJWX;
  const B2 = sumW   - trQWWX;

  const momDen = B1 * A2 - B2 * A1;
  // With one effect per cluster A1 = B1 and A2 = B2, so only τ² + ω² can be estimated: it is then τ², as with CORR. The same if a moderator takes the only pairs apart.
  let omega2 = 0, tau2 = A2 > 1e-10 * sumW ? Math.max(0, (Qe - C2) / A2) : 0;
  if (m < k && Math.abs(momDen) > 1e-10 * (Math.abs(B1 * A2) + Math.abs(B2 * A1))) {         // relative, so that the units of the effects do not matter
    omega2 = Math.max(0, ((Qa - C1) * A2 - (Qe - C2) * A1) / momDen);
    tau2   = Math.max(0, (Qe - C2) / A2 - omega2 * (B2 / A2));
  }

  const fit = rveFit([...clusterMap.values()], s => 1 / (s.vi + omega2 + tau2), xVec, columns, options);
  return fit.error ? fit : { ...fit, k, omega2, tau2 };
}

// ================= ROBUST VARIANCE ESTIMATION (RVE) =================
//
// Hedges, Tipton & Johnson (2010, Res Synth Methods 1(1):39–65), and the R package robumeta. For effects that depend on each other: weights from a
// simple working model, and a standard error from the residuals of the clusters, which also holds if that model is wrong.
//
// CORR (default), correlated effects, eqs. 13 to 17. Study j has kⱼ effects with the mean variance v̄ⱼ:
//   1. WLS with the weights wⱼ = 1/(kⱼ·v̄ⱼ), the same for all effects of a study. V = (ΣXⱼ'wⱼXⱼ)⁻¹, Q_E = Σw·e²
//   2. τ² = [Q_E − m + tr(V·Σ(wⱼ/kⱼ)·Xⱼ'Xⱼ) + ρ·tr(V·Σ(wⱼ/kⱼ)·(Xⱼ'JXⱼ − Xⱼ'Xⱼ))] / [Σkⱼwⱼ − tr(V·Σwⱼ²·Xⱼ'JXⱼ)], or 0 if negative
//   3. rveFit() with the weights 1/(kⱼ·(v̄ⱼ + τ²))
//   ρ is used for τ² only, and matters little.
// HIER (omega2: "MoM"), hierarchical effects, eqs. 18 to 20: _rveHIERMoM().
//
// Until 1.8.0 CORR was generalised least squares with Vᵢ[j,k] = ρ√(vⱼvₖ) and without τ²: docs/benchmark-data.md, "RVE_BENCHMARKS".
//
// Parameters
//   studies     — [{yi, vi, cluster?, <mod>?}] — cluster absent/blank → singleton
//   opts        — { rho: 0.80 (0 to 1), alpha: 0.05, moderators: [], omega2: 0 | "MoM", correction: "CR2" | "CR1" }
//     moderators — names of the covariates; the intercept is always included, and studies without a value are left out
// Returns
//   { est, se, ci: [lo, hi], df, t, p, coefs, kCluster, k, tau2, correction }, and rho (CORR) or omega2 (HIER)
//   coefs: [{ name, est, se, ci, df, t, p, undetermined }] — coefs[0] is the intercept / pooled effect, and also in est, se, …
//   robustFit: for robustTest(), of several coefficients. The app has no such tests for RVE; run-cluster.mjs compares them with R
//   or { error: string }
//
export function rvePooled(studies, opts = {}) {
  const rho        = opts.rho        ?? 0.80;
  const alpha      = opts.alpha      ?? 0.05;
  const omega2opt  = opts.omega2     ?? 0;    // 0 | "MoM"
  const moderators = opts.moderators ?? [];   // array of covariate names
  const correction = opts.correction ?? "CR2";

  if (!(rho >= 0 && rho <= 1)) return { error: "ρ must be from 0 to 1." };

  const p = 1 + moderators.length;  // intercept + moderators

  // Filter to valid studies — finite yi/vi and all moderator values present.
  const valid = studies.filter(s => {
    if (!s || !isFinite(s.yi) || !isFinite(s.vi) || s.vi <= 0) return false;
    for (const mod of moderators) if (!isFinite(modValue(s, mod))) return false;
    return true;
  });
  const k = valid.length;
  if (k < 2) return { error: "Need at least 2 valid studies." };

  // Group studies by cluster; studies without a cluster ID are singletons.
  const clusterMap = groupByCluster(valid);
  const m = clusterMap.size;
  if (m < 2) return { error: "Need at least 2 clusters for RVE." };

  if (m <= p) return { error: `Too few clusters (m=${m}) for ${p} predictors; need m > p.` };

  // Row of the design matrix for a study: [1, mod1, mod2, ...], with moderators as uncorrelated columns. β = back·γ
  const X = valid.map(s => [1, ...moderators.map(mod => modValue(s, mod))]);
  const basis = moderators.length ? independent(X) : { Z: X, back: [[1]] };
  if (!basis) return { error: "Design matrix is singular (collinear moderators?)." };
  const rows = new Map(valid.map((s, i) => [s, basis.Z[i]])), xVec = s => rows.get(s);
  const columns = ["intercept", ...moderators].map((name, i) => ({ name, back: basis.back[i] }));

  if (omega2opt === "MoM") return _rveHIERMoM(clusterMap, k, p, columns, xVec, { alpha, correction });

  const clusters = [...clusterMap.values()];
  const meanV = new Map(clusters.flatMap(cl => { const mean = cl.reduce((a, s) => a + s.vi, 0) / cl.length; return cl.map(s => [s, { k: cl.length, v: mean }]); }));
  const weight = tau2 => s => { const { k, v } = meanV.get(s); return 1 / (k * (v + tau2)); };

  const first = rveWls(clusters, weight(0), xVec, p);
  if (first.error) return first;
  const { V, beta } = first, quad = (a, b) => a.reduce((sum, x, r) => sum + x * V[r].reduce((acc, v, c) => acc + v * b[c], 0), 0);      // a'Vb: tr(V·ba')
  let QE = 0, trXX = 0, trXJX = 0, trWJW = 0, sumW = 0;
  for (const cl of clusters) {
    const w = weight(0)(cl[0]), sumX = new Array(p).fill(0);
    let own = 0;
    for (const s of cl) {
      const x = xVec(s), e = s.yi - x.reduce((acc, v, j) => acc + v * beta[j], 0);
      QE += w * e * e;
      own += quad(x, x);
      x.forEach((v, r) => { sumX[r] += v; });
    }
    const all = quad(sumX, sumX);
    trXX  += w / cl.length * own;
    trXJX += w / cl.length * (all - own);
    trWJW += w * w * all;
    sumW  += w * cl.length;
  }
  const denom = sumW - trWJW;
  const tau2 = denom > 1e-10 * sumW ? Math.max(0, (QE - m + trXX + rho * trXJX) / denom) : 0;       // relative, so that the units of the effects do not matter

  const fit = rveFit(clusters, weight(tau2), xVec, columns, { alpha, correction });
  return fit.error ? fit : { ...fit, k, rho, tau2 };
}

// ---- Internal: weighted least squares, V = (X'WX)⁻¹ ----
function rveWls(clusters, weight, xVec, p) {
  const B = Array.from({ length: p }, () => new Array(p).fill(0)), b = new Array(p).fill(0);
  for (const s of clusters.flat()) {
    const w = weight(s), x = xVec(s);
    for (let r = 0; r < p; r++) {
      b[r] += w * x[r] * s.yi;
      for (let c = 0; c < p; c++) B[r][c] += w * x[r] * x[c];
    }
  }
  const V = matInverse(B);
  if (V === null) return { error: "Design matrix is singular (collinear moderators?)." };
  return { V, beta: V.map(row => row.reduce((acc, v, j) => acc + v * b[j], 0)) };
}

// ---- Internal: the estimates with the final weights, and their robust SEs, for both models ----
// The working model is that of the final weights (eqs. 6 to 9): m/(m−p) · V · Σgᵢgᵢ' · V with gᵢ = Xᵢ'Wᵢeᵢ and t(m − p) with "CR1"; "CR2": see robust.js
function rveFit(clusters, weight, xVec, columns, options) {
  const fit = rveWls(clusters, weight, xVec, columns.length);
  if (fit.error) return fit;
  const rows = clusters.flat(), back = columns.map(c => c.back);
  const rob = robustWlsResult(rows.map(xVec), rows.map(weight), rows.map(s => s.yi), fit.beta, resolveClusterIds(rows), { ...options, back });
  if (rob.error) return { error: rob.error };
  const coefs = columns.map(({ name }, j) => ({ name, est: dot(back[j], fit.beta), se: rob.robustSE[j], ci: rob.robustCi[j], df: rob.robustDf[j], t: rob.robustZ[j], p: rob.robustP[j], undetermined: rob.robustUndetermined[j] }));
  const { name: _, ...pooled } = coefs[0];
  return { ...pooled, coefs, kCluster: clusters.length, correction: rob.fit.correction, robustFit: rob.fit };
}

// =============================================================================
// THREE-LEVEL META-ANALYSIS
// =============================================================================
//
// Model: studies nested within clusters (e.g. multiple outcomes per paper).
// Three variance components:
//   σ²ₑ — within-study sampling variance (known: vᵢⱼ)
//   σ²ᵤ — between-study-within-cluster (unknown, tau2_within)
//   σ²ₜ — between-cluster (unknown, tau2_between)
//
// Marginal covariance for cluster i (kᵢ studies):
//   Σᵢ = diag(vᵢⱼ + σ²ᵤ) + σ²ₜ · 1·1'
//
// Efficient inversion via Sherman-Morrison (rank-1 update of diagonal):
//   |Σᵢ| = (∏ⱼ dᵢⱼ) · (1 + σ²ₜ·Sdᵢ)    where dᵢⱼ = vᵢⱼ+σ²ᵤ,  Sdᵢ = Σⱼ 1/dᵢⱼ
//   1'·Σᵢ⁻¹·1   = Sdᵢ / denomᵢ            where denomᵢ = 1 + σ²ₜ·Sdᵢ
//   1'·Σᵢ⁻¹·yᵢ  = (Σⱼ yᵢⱼ/dᵢⱼ) / denomᵢ
//   r'·Σᵢ⁻¹·r   = Σⱼ rᵢⱼ²/dᵢⱼ − σ²ₜ·(Σⱼ rᵢⱼ/dᵢⱼ)² / denomᵢ
//
// Estimation by REML (default) or ML via BFGS in log-τ² space.
// Pooled mean μ̂ = Σᵢ (1'·Σᵢ⁻¹·yᵢ) / Σᵢ (1'·Σᵢ⁻¹·1)
// Var(μ̂) = 1 / Σᵢ (1'·Σᵢ⁻¹·1)
//
// References:
//   Cheung (2014). Modeling Dependent Effect Sizes with Three-Level Meta-Analyses.
//   Psychological Methods, 19(2), 211–229.
//   Van den Noortgate et al. (2013). Three-level meta-analysis. Behav Res Methods.
//
// Returns: { mu, se, ci, z, p, tau2_within, tau2_between, I2_within, I2_between,
//            Q, df, k, kCluster, logLik, convergence }
//
export function meta3level(studies, opts = {}) {
  const method = opts.method ?? "REML";
  const alpha  = opts.alpha  ?? 0.05;

  const t3Err = msg => ({
    error: msg, mu: NaN, se: NaN, ci: [NaN, NaN], z: NaN, p: NaN,
    tau2_within: NaN, tau2_between: NaN, I2_within: NaN, I2_between: NaN,
    Q: NaN, df: NaN, k: Array.isArray(studies) ? studies.length : NaN,
    kCluster: NaN, logLik: NaN,
    convergence: { converged: false, iters: 0, maxIters: 400, reason: 'max_iters', source: 'bfgs_meta3level' },
  });

  if (method !== "REML" && method !== "ML")
    return t3Err(`method must be "REML" or "ML" (got "${method}")`);
  if (!Array.isArray(studies) || studies.length < 3)
    return t3Err("Three-level meta-analysis requires at least 3 studies");

  // Group studies by cluster; singletons get a unique synthetic key.
  const clusterMap = groupByCluster(studies);
  const clusters = [...clusterMap.values()];
  const m = clusters.length;
  const k = studies.length;

  if (m < 2) return t3Err("Three-level meta-analysis requires at least 2 clusters");

  // ------------------------------------------------------------------
  // Concentrated log-likelihood at (tau2u, tau2t).
  // We marginalise out μ analytically, then return log L(τ²ᵤ, τ²ₜ | data).
  // The constant −k/2·log(2π) is omitted (cancels in optimisation).
  // ------------------------------------------------------------------
  function evalLL(tau2u, tau2t) {
    let W = 0, Wmu = 0, ll = 0;

    for (const cl of clusters) {
      let logdetD = 0, Sd = 0, Wyi = 0;
      for (const s of cl) {
        const dj = s.vi + tau2u;
        logdetD += Math.log(dj);
        Sd      += 1 / dj;
        Wyi     += s.yi / dj;
      }
      const denom = 1 + tau2t * Sd;
      if (denom <= 0) return -Infinity;
      ll   -= 0.5 * (logdetD + Math.log(denom));
      W    += Sd / denom;
      Wmu  += Wyi / denom;
    }

    if (!isFinite(W) || W <= 0) return -Infinity;
    const mu = Wmu / W;

    // Quadratic form: Σᵢ rᵢ'·Σᵢ⁻¹·rᵢ
    for (const cl of clusters) {
      let Sd = 0, rD = 0, rDone = 0;
      for (const s of cl) {
        const dj = s.vi + tau2u;
        const rj = s.yi - mu;
        Sd    += 1 / dj;
        rD    += rj * rj / dj;
        rDone += rj / dj;
      }
      const denom = 1 + tau2t * Sd;
      ll -= 0.5 * (rD - tau2t * rDone * rDone / denom);
    }

    // REML correction: subtract ½ log(Σᵢ 1'·Σᵢ⁻¹·1) = ½ log(W)
    if (method === "REML") ll -= 0.5 * Math.log(W);

    return isFinite(ll) ? ll : -Infinity;
  }

  // ------------------------------------------------------------------
  // BFGS minimisation in log-τ² space: x = [log(τ²ᵤ), log(τ²ₜ)]
  // ------------------------------------------------------------------
  function negLL(x) {
    const ll = evalLL(Math.exp(x[0]), Math.exp(x[1]));
    return ll === -Infinity ? 1e10 : -ll;
  }

  // Starting values, in the units of the data: the DL τ² (or a tenth of the typical variance if that is more), split in three ways between the two parts;
  // the variance of the effects; and nearly 0. With very unequal variances the likelihood can have a maximum near each of them. The highest one is taken.
  // A search that starts close to the maximum can stop there without meeting its own criteria, because of rounding: the log-likelihoods then differ by less
  // than 1e-6 (at most 4.5e-7 in 18,000 random datasets), and the search that did meet them is taken
  let W0 = 0, W02 = 0, Wmu0 = 0;
  for (const s of studies) {
    const w = 1 / s.vi;
    W0 += w; W02 += w * w; Wmu0 += w * s.yi;
  }
  const muFE0  = Wmu0 / W0;
  const Q0     = studies.reduce((a, s) => a + (s.yi - muFE0) ** 2 / s.vi, 0);
  const c0     = W0 - W02 / W0;
  const tau2DL = Math.max(0.1 * (k - 1), Q0 - (k - 1)) / c0;
  const mean   = sum(studies.map(s => s.yi)) / k, spread = sum(studies.map(s => (s.yi - mean) ** 2)) / (k - 1);
  const least  = studies.reduce((a, s) => Math.min(a, s.vi), Infinity), half = Math.max(spread, least) / 2;
  const fits   = [[tau2DL / 2, tau2DL / 2], [tau2DL, tau2DL / 100], [tau2DL / 100, tau2DL], [half, half], [least / 10, least / 10]]
    .map(start => bfgs(negLL, start.map(Math.log), { maxIter: 400, gtol: 1e-6 }))
    .sort((a, b) => a.fval - b.fval);
  const res    = fits.find(fit => fit.converged && fit.fval < fits[0].fval + 1e-6) ?? fits[0];
  const tau2u = Math.max(0, Math.exp(res.x[0]));
  const tau2t = Math.max(0, Math.exp(res.x[1]));

  // ------------------------------------------------------------------
  // Final pooled estimates at optimum (τ²ᵤ, τ²ₜ)
  // ------------------------------------------------------------------
  let W = 0, Wmu = 0;
  for (const cl of clusters) {
    let Sd = 0, Wyi = 0;
    for (const s of cl) {
      const dj = s.vi + tau2u;
      Sd  += 1 / dj;
      Wyi += s.yi / dj;
    }
    const denom = 1 + tau2t * Sd;
    W   += Sd / denom;
    Wmu += Wyi / denom;
  }
  const mu    = Wmu / W;
  const se    = 1 / Math.sqrt(W);
  const zcrit = normalQuantile(1 - alpha / 2);
  const ci    = [mu - zcrit * se, mu + zcrit * se];
  const zval  = se > 0 ? mu / se : NaN;
  const pval  = isFinite(zval) ? 2 * (1 - normalCDF(Math.abs(zval))) : NaN;

  // ------------------------------------------------------------------
  // Heterogeneity: Q (fixed-effects) and decomposed I²
  // ṽ is the typical sampling variance of the ordinary I², (k − 1)/(Σw − Σw²/Σw) with w = 1/vᵢ. It is equal to
  // (k − p)/tr(P), P = W − WX(X′WX)⁻¹X′W, which metafor's website gives for rma.mv() models (rma.mv() has no I² itself)
  //   I²_within  = τ²ᵤ / (τ²ᵤ + τ²ₜ + ṽ)
  //   I²_between = τ²ₜ / (τ²ᵤ + τ²ₜ + ṽ)
  // ------------------------------------------------------------------
  const Q      = Q0;
  const viTypical = typicalOf(studies.map(s => s.vi));
  const tot    = tau2u + tau2t + viTypical;
  const I2_within  = tot > 0 ? 100 * tau2u / tot : 0;
  const I2_between = tot > 0 ? 100 * tau2t / tot : 0;

  // With all constants, as metafor's logLik(): the search leaves out −½·(k − p)·log(2π), and with REML also ½·log|X′X| = ½·log(k); p = 1 for REML, 0 for ML
  const logLik = -res.fval - (method === "REML" ? k - 1 : k) / 2 * Math.log(2 * Math.PI) + (method === "REML" ? Math.log(k) / 2 : 0);

  return {
    mu, se, ci, z: zval, p: pval,
    tau2_within:  tau2u,
    tau2_between: tau2t,
    I2_within, I2_between,
    viTypical,
    Q, df: k - 1,
    k, kCluster: m,
    logLik,
    convergence: { converged: res.converged, iters: res.iters, maxIters: 400,
                   reason: res.converged ? null : 'max_iters', source: 'bfgs_meta3level' },
  };
}
