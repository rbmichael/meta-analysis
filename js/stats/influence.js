// =============================================================================
// influence.js — influence diagnostics, leave-one-out, cumulative meta,
//                baujat, BLUP, estimator comparison
//
// Extracted from analysis.js (item 4.1.4 of TECHNICAL IMPROVEMENT ROADMAP).
// =============================================================================

// Circular imports — safe: these are only called inside function bodies.
import { meta, glmmSubset, estimateTau2, tau2_REML, validStudies } from "./analysis.js";
import { normalCDF, normalQuantile, tCDF, tCritical, withoutNoise } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";

// ================= LOO ENGINE =================
// looEngine(studies, full, method, ciMethod)
//   → Array<{tau2_loo, RE_loo, seRE_loo, I2_loo, hat}>
//
// The numbers of meta() for each set of k−1 studies, without its intervals, which would take most of the time.
// Shared by influenceDiagnostics and leaveOneOut.
//
//   tau2_loo  — τ² estimated from the k−1 leave-one-out set.
//   RE_loo    — pooled RE estimate from the k−1 set.
//   seRE_loo  — RE standard error (KH-adjusted when ciMethod="KH").
//   I2_loo    — I² of the k−1 set.
//   hat       — leverage h_i = w_i/W (fraction of full-model RE weight).
function looEngine(studies, full, method, ciMethod) {
  const df = studies.length - 2;
  const W  = studies.reduce((acc, d) => acc + 1 / (d.vi + full.tau2), 0);

  return studies.map((study, idx) => {
    const rest = studies.filter((_, i) => i !== idx), tau2_loo = estimateTau2(rest, method);
    let W_l = 0, WY_l = 0, S1 = 0, S2 = 0;
    for (const d of rest) {
      const v = Math.max(d.vi, MIN_VAR), w = 1 / Math.max(d.vi + tau2_loo, MIN_VAR);
      W_l += w; WY_l += w * d.yi;
      S1 += 1 / v; S2 += 1 / (v * v);
    }
    const RE_loo = WY_l / W_l;
    let seRE_loo = Math.sqrt(1 / W_l);
    if (ciMethod === "KH" && df > 0) {
      const rss = rest.reduce((s, d) => s + (d.yi - RE_loo) ** 2 / Math.max(d.vi + tau2_loo, MIN_VAR), 0);
      seRE_loo = Math.sqrt(withoutNoise(rss) / (df * W_l));
    }

    // I² from τ² and the typical within-study variance, as in meta()
    const c = S1 - S2 / S1, sigma2 = c > 0 ? df / c : df / S1;
    const I2_loo = sigma2 > 0 ? Math.max(0, Math.min(100, 100 * tau2_loo / (tau2_loo + sigma2))) : tau2_loo > 0 ? 100 : 0;

    return { tau2_loo, RE_loo, seRE_loo, I2_loo, hat: (1 / (study.vi + full.tau2)) / W };
  });
}

// ================= INFLUENCE DIAGNOSTICS =================
/**
 * Leave-one-out influence diagnostics for a fitted meta-analysis.
 * @param {{ yi: number, vi: number, label?: string }[]} studies
 * @param {string} [method="DL"]       - τ² estimator (passed to meta()).
 * @param {string} [ciMethod="normal"] - CI method (passed to meta()).
 * @returns {{ label: string, RE_loo: number, tau2_loo: number, stdResidual: number,
 *             DFBETA: number, DFFITS: number, covRatio: number, deltaTau2: number,
 *             outlier: boolean, influential: boolean, highDffits: boolean,
 *             highCovRatio: boolean,
 *             hat: number, cookD: number, highLeverage: boolean, highCookD: boolean }[]}
 */
export function influenceDiagnostics(studies, method="DL", ciMethod="normal", alpha=0.05){
  const n = studies.length;
  if(n < 2) return [];
  const full = meta(studies, method, ciMethod, alpha);

  // Total RE weight W = Σ 1/(vi + τ²_full).
  // Computed directly from studies rather than via 1/seRE² because seRE
  // may be the KH-adjusted value (not equal to sqrt(1/W)) when ciMethod="KH".
  const W = studies.reduce((acc, d) => acc + 1 / (d.vi + full.tau2), 0);

  const rows = looEngine(studies, full, method, ciMethod);

  return studies.map((study, idx) => {
    const { tau2_loo, RE_loo, seRE_loo, hat } = rows[idx];

    const W_loo  = studies.reduce((acc, s, j) => j === idx ? acc : acc + 1 / (s.vi + tau2_loo), 0);
    // Knapp-Hartung factors: seRE² = s²/W, so s² = seRE²·W (1 for the other CI methods)
    const s2_loo = seRE_loo ** 2 * W_loo;

    // Internally standardised residual, as metafor's rstandard(): Var(yi − μ̂) = vi + τ² − 1/W
    const r         = (study.yi - full.RE) / Math.sqrt(study.vi + full.tau2 - 1 / W);
    // How far the estimate moves. If the Knapp-Hartung SE is 0, all effects are equal and any difference is rounding error
    const shift     = full.seRE === 0 ? 0 : full.RE - RE_loo;
    // DFBETA as in metafor's influence(): scaled by the SE that all k studies would have
    // with the leave-one-out τ² and s²
    const W_all     = W_loo + 1 / (study.vi + tau2_loo);
    const dfbeta    = shift / Math.sqrt(s2_loo / W_all);
    const deltaTau2 = full.tau2 - tau2_loo;
    const outlier     = Math.abs(r) > 2;
    const influential = Math.abs(dfbeta) > 1;

    // Covariance ratio: Var(μ̂_{−i}) / Var(μ̂)
    const covRatio = (seRE_loo / full.seRE) ** 2;

    // Cook's distance: (μ̂ − μ̂_{−i})² / Var(μ̂)
    const cookD = (shift / full.seRE) ** 2;

    // DFFITS: (μ̂ − μ̂_{−i}) / sqrt(s²_{−i} · h_i · (τ²_{−i} + v_i))
    const dffitsVar = s2_loo * hat * (tau2_loo + study.vi);
    const DFFITS    = dffitsVar > 0 ? shift / Math.sqrt(dffitsVar) : NaN;

    // Flagging thresholds (regression-analogy)
    const highLeverage = hat   > 2 / n;
    const highCookD    = cookD > 4 / n;
    const dffitsThresh = 3 * Math.sqrt(1 / (n - 1));
    const highDffits   = isFinite(DFFITS) && Math.abs(DFFITS) > dffitsThresh;
    const highCovRatio = isFinite(covRatio) && (covRatio > 1 + 1 / n || covRatio < 1 - 1 / n);

    return {
      label: study.label,
      RE_loo,
      tau2_loo,
      stdResidual: r,
      DFBETA: dfbeta,
      DFFITS,
      covRatio,
      deltaTau2,
      outlier,
      influential,
      hat,
      cookD,
      highLeverage,
      highCookD,
      highDffits,
      highCovRatio,
    };
  });
}

// ================= CUMULATIVE META-ANALYSIS =================
// Runs meta() on the first k studies for k = 1 … studies.length,
// returning a sequence of pooled estimates in the chosen accumulation order.
//
// Parameters:
//   studies   — array already sorted into the desired accumulation order;
//               each entry must have { yi, vi, label } set (post-compute).
//   method    — τ² estimator passed through to meta(), or "GLMM"
//   ciMethod  — CI method passed through to meta() or the GLMM
//   type      — effect type, needed for "GLMM" only
//
// Sort responsibility: this function does NOT sort. The caller (ui.js,
//   runAnalysis) sorts a copy of the studies array before calling here,
//   supporting four orderings: precision_desc (most precise first),
//   precision_asc, effect_asc, effect_desc, and "input" (table order).
//   The chosen order determines which study is labelled "added" at each step.
//
// Returns an array of k objects:
//   { k, addedLabel, RE, seRE, ciLow, ciHigh, tau2, I2 }
//
// Note: for k = 1, meta() returns τ² = 0 and uses a normal CI with
// crit = 1.96, matching the behaviour of a single-study analysis.
//
// With a GLMM, k counts the studies used: adding a study without information repeats the
// previous result. All numbers are NaN as long as no study has information, and for a step without an estimate.
export function cumulativeMeta(studies, method = "DL", ciMethod = "normal", alpha = 0.05, type = null) {
  return studies.map((s, idx) => {
    const prefix = studies.slice(0, idx + 1);
    const isGLMM = method === "GLMM";
    const m = isGLMM ? glmmSubset(prefix, type, ciMethod, alpha) : meta(prefix, method, ciMethod, alpha);
    return {
      k:          isGLMM ? m.k : idx + 1,
      addedLabel: s.label ?? `Study ${idx + 1}`,
      RE:         m.RE,
      seRE:       m.seRE,
      ciLow:      m.ciLow,
      ciHigh:     m.ciHigh,
      tau2:       m.tau2,
      I2:         m.I2
    };
  });
}

// ================= LEAVE-ONE-OUT SENSITIVITY =================
// Removes each study in turn and re-runs the meta-analysis on the remaining
// k−1 studies.  Requires at least 3 studies (returns empty rows otherwise).
//
// Returns:
//   full — meta() result for the complete set (with a GLMM: that of glmmSubset(), so without the intervals for τ², I² and H²)
//   rows — one entry per study:
//     { label, estimate, lb, ub, tau2, i2, pval, significant }
//   where `significant` reflects whether the leave-one-out result is
//   statistically significant at p < 0.05.  The rendering layer can compare
//   this against `full.pval < 0.05` to flag significance changes.
//
// With method "GLMM" each row is a GLMM too. The effect type is opts.type, or that of precomputedFull. A row without an estimate has NaN for all
// numbers, and `significant` as in the full set, so that it is not flagged as a change.
export function leaveOneOut(studies, method = "DL", ciMethod = "normal", precomputedFull = null, opts = {}) {
  const alpha = opts.alpha ?? 0.05;
  if (method === "GLMM") return leaveOneOutGLMM(studies, opts.type ?? precomputedFull?.type, ciMethod, alpha);
  const full = precomputedFull ?? meta(studies, method, ciMethod, alpha);
  if (studies.length < 3) return { full, rows: [] };
  const n = studies.length;

  const df_loo  = n - 2;
  const crit_loo = (ciMethod === "KH" || ciMethod === "t") ? tCritical(df_loo, alpha) : normalQuantile(1 - alpha / 2);
  const useT     = (ciMethod === "KH" || ciMethod === "t");

  // Engine is called once for non-PL methods; PL is handled per-study below
  // because meta() returns asymmetric profile-likelihood CI bounds directly.
  const engineRows = ciMethod !== "PL" ? looEngine(studies, full, method, ciMethod) : null;

  const rows = studies.map((omitted, omitIdx) => {
    if (ciMethod === "PL") {
      // Profile-likelihood CIs are asymmetric; take bounds directly from meta().
      const subset = studies.filter((_, i) => i !== omitIdx);
      const m = meta(subset, method, ciMethod, alpha);
      return {
        label:       omitted.label ?? `Study ${omitIdx + 1}`,
        estimate:    m.RE,
        lb:          m.ciLow,
        ub:          m.ciHigh,
        tau2:        m.tau2,
        i2:          m.I2,
        pval:        m.pval,
        significant: m.pval < 0.05,
      };
    }

    const { tau2_loo, RE_loo, seRE_loo, I2_loo } = engineRows[omitIdx];
    const ciLow_loo  = RE_loo - crit_loo * seRE_loo;
    const ciHigh_loo = RE_loo + crit_loo * seRE_loo;
    const stat_loo   = RE_loo / seRE_loo;
    const pval_loo   = useT
      ? 2 * tCDF(-Math.abs(stat_loo), df_loo)
      : 2 * (1 - normalCDF(Math.abs(stat_loo)));

    return {
      label:       omitted.label ?? `Study ${omitIdx + 1}`,
      estimate:    RE_loo,
      lb:          ciLow_loo,
      ub:          ciHigh_loo,
      tau2:        tau2_loo,
      i2:          I2_loo,
      pval:        pval_loo,
      significant: pval_loo < 0.05,
    };
  });

  return { full, rows };
}

function leaveOneOutGLMM(studies, type, ciMethod, alpha) {
  const full = glmmSubset(studies, type, ciMethod, alpha);
  if (full.k < 3) return { full, rows: [] };           // as in leaveOneOut(), counting the studies used
  return { full, rows: studies.map((omitted, i) => {
    const m = glmmSubset(studies.filter((_, j) => j !== i), type, ciMethod, alpha);
    return {
      label:       omitted.label ?? `Study ${i + 1}`,
      estimate:    m.RE,
      lb:          m.ciLow,
      ub:          m.ciHigh,
      tau2:        m.tau2,
      i2:          m.I2,
      pval:        m.pval,
      significant: (isNaN(m.pval) ? full.pval : m.pval) < 0.05,
    };
  }) };
}

// ================= ESTIMATOR COMPARISON =================
// Runs the meta-analysis with every available τ² estimator and returns the
// results side-by-side so the analyst can judge estimator sensitivity.
//
// Returns an array of 15 entries (one per method):
//   { method, estimate, lb, ub, tau2, i2 }
// Order mirrors the τ² dropdown in the UI (REML … EBLUP).
export function estimatorComparison(studies, ciMethod = "normal", alpha = 0.05) {
  const methods = ["REML", "DL", "PM", "ML", "EB", "HE", "HS", "SJ", "GENQ", "DLIT", "PMM", "GENQM", "SQGENQ", "HSk", "EBLUP"];
  return methods.map(method => {
    const m = meta(studies, method, ciMethod, alpha);
    return {
      method,
      estimate: m.RE,
      lb:       m.ciLow,
      ub:       m.ciHigh,
      tau2:     m.tau2,
      i2:       m.I2,
    };
  });
}

// ================= BAUJAT PLOT =================
// -----------------------------------------------------------------------------
// baujat(studies) → result | null
// -----------------------------------------------------------------------------
// Computes per-study coordinates for the Baujat diagnostic scatter plot
// (Baujat et al., 2002, Statistics in Medicine).
//
// Both axes are derived analytically from fixed-effects quantities:
//   w_i    = 1 / v_i                       (FE weight)
//   W      = Σ w_i                          (total FE weight)
//   μ̂_FE  = Σ(w_i · y_i) / W              (FE pooled estimate)
//
//   x_i    = w_i · (y_i − μ̂_FE)²          (contribution to Cochran's Q)
//   infl_i = w_i² · (y_i − μ̂_FE)² / (W − w_i)
//          = w_i · x_i / (W − w_i)         (influence on FE estimate)
//
// Returns
// -------
//   {
//     points : [{ label, x, influence, yi, vi, group }],
//     muFE   : number,   // overall FE pooled estimate
//     Q      : number,   // Cochran's Q = Σ x_i
//     k      : number,   // number of studies used
//   }
// Returns null when fewer than 2 studies have finite yi / vi.
// -----------------------------------------------------------------------------
export function baujat(studies) {
  const valid = validStudies(studies);
  if (valid.length < 2) return null;

  // ---- FE quantities ----
  const W   = valid.reduce((acc, d) => acc + 1 / d.vi, 0);
  const muFE = valid.reduce((acc, d) => acc + d.yi / d.vi, 0) / W;
  const Q   = valid.reduce((acc, d) => acc + (d.yi - muFE) ** 2 / d.vi, 0);

  // ---- Per-study coordinates ----
  const points = valid.map(s => {
    const wi        = 1 / s.vi;
    const dev       = s.yi - muFE;
    const x         = wi * dev ** 2;           // contribution to Q
    const influence = wi * x / (W - wi);       // influence on FE estimate

    return {
      label:     s.label,
      x,
      influence,
      yi:        s.yi,
      vi:        s.vi,
      group:     s.group ?? null,
    };
  });

  return { points, muFE, Q, k: valid.length };
}

// ================= BLUPs =================
// -----------------------------------------------------------------------------
// blupMeta(studies, m, alpha) → result | null
// -----------------------------------------------------------------------------
// Computes per-study Best Linear Unbiased Predictions (BLUPs) under the
// random-effects model (Raudenbush 1994; matches metafor::blup.rma.uni()).
//
// Each study's true effect θᵢ is estimated by shrinking the observed yᵢ
// toward the pooled RE estimate μ̂:
//
//   λᵢ      = τ² / (τ² + vᵢ)                          (shrinkage weight)
//   blup_i  = μ̂_RE + λᵢ · (yᵢ − μ̂_RE)                (shrunken estimate)
//   ranef_i = blup_i − μ̂_RE = λᵢ · (yᵢ − μ̂_RE)       (random effect ûᵢ)
//
// Full uncertainty (accounts for estimation error in μ̂_RE):
//   Var(blup_i)  = λᵢ·vᵢ + (vᵢ/(τ²+vᵢ))² · Var(μ̂_RE)
//   se_blup_i    = √Var(blup_i)
//
// Conditional SE of the random effect (treating μ̂ as fixed):
//   se_ranef_i   = √(λᵢ·vᵢ) = √(τ²·vᵢ/(τ²+vᵢ))
//
// Parameters
// ----------
//   studies  — array of study objects with finite yi, vi (already computed)
//   m        — meta() result for the same studies/method (provides RE, seRE, tau2, dist, df)
//   alpha    — CI level (default 0.05 → 95% CI)
//
// Returns
// -------
//   {
//     studies: [{
//       label, yi, vi, se_obs,
//       blup, se_blup, ci_lb, ci_ub,   // full-uncertainty BLUP CI
//       ranef, se_ranef,                 // random effect and its cond. SE
//       lambda,                          // shrinkage weight λᵢ ∈ [0,1]
//       group,
//     }],
//     mu:   μ̂_RE,   // pooled RE estimate
//     tau2: τ²,
//     k:    number,
//     alpha,         // as given, for the observed intervals in the plot
//   }
// Returns null when k < 2 or τ² is not finite.
// -----------------------------------------------------------------------------
export function blupMeta(studies, m, alpha = 0.05) {
  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 2 || !m || !isFinite(m.RE) || !isFinite(m.tau2) || m.tau2 <= 0) return null;

  // Var(μ̂) and the critical value follow the CI method of the main analysis (Knapp-Hartung
  // or t: t with k−1 df), as in metafor's blup().
  const { RE: mu, tau2 } = m;
  const crit  = m.dist === "t" ? tCritical(m.df, alpha) : normalQuantile(1 - alpha / 2);
  const varMu = m.seRE ** 2;

  const out = valid.map(s => {
    const lambda     = tau2 / (tau2 + s.vi);           // shrinkage weight
    const blup       = mu + lambda * (s.yi - mu);       // shrunken estimate
    const varBlup    = lambda * s.vi + (s.vi / (tau2 + s.vi)) ** 2 * varMu;
    const se_blup    = Math.sqrt(Math.max(varBlup, 0));
    const ranef      = blup - mu;                        // = lambda*(yi - mu)
    const se_ranef   = Math.sqrt(lambda * s.vi);         // conditional SE

    return {
      label:    s.label,
      yi:       s.yi,
      vi:       s.vi,
      se_obs:   Math.sqrt(s.vi),
      blup,
      se_blup,
      ci_lb:    blup - crit * se_blup,
      ci_ub:    blup + crit * se_blup,
      ranef,
      se_ranef,
      lambda,
      group:    s.group ?? null,
    };
  });

  return { studies: out, mu, tau2, k, alpha };
}
