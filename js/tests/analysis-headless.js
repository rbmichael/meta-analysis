// =============================================================================
// analysis-headless.js — Pure computation path, callable from Node
// =============================================================================
// Owns the six batch helpers that were previously private to ui.js and the
// runAnalysisHeadless() coordinator that wires them together.  Zero DOM
// references — every input arrives as a plain argument.
//
// Import chain:
//   analysis-headless.js  → analysis.js, profiles.js, trimfill.js, io/sections.js
//   All of them run without a browser.
//
// Exports:
//   runAnalysisHeadless(studies, type, opts) → result object
//     Runs the full statistical pipeline and returns a result object that
//     mirrors the shape of appState.reportArgs.  ui.js passes the result
//     straight to _renderAllResults(); test harnesses pass it to buildReport()
//     and buildDocx() to verify export-pipeline parity.
//   runNetworkHeadless(rows, measure, opts) → the same for Network mode
//
// opts shape (all fields required unless noted):
//   method, ciMethod, alpha, useTF, tfEstimator, useTFAdjusted,
//   isMHorPeto, hasClusters, clusterCorrection ("CR2", also if it is absent, or "CR1"), rveRho, rveMode, threeLevelMethod,
//   modSpec, scaleModSpec, interactionSpec, cumulativeOrder,
//   selModeVal, selPreset, selWeightFn, selSides, selCuts, selDirection, selWeights,
//   bayesMu0, bayesSigmaMu, bayesSigmaTau,
//   fsnTrivial,
//   selProblem, bayesProblem, orwinProblem (optional): why a typed setting cannot be used. The analysis that needs it then gives no numbers.
//
// method "GLMM" (OR, IRR, PLO, IR): the pooled result, subgroups, leave-one-out, cumulative analysis and meta-regression are GLMMs. A meta-regression
// without an estimate still has a `reg`: regressionProblem() in sections.js says why it has no numbers. Every other analysis that needs a τ² estimator
// gets `iv`, the inverse-variance fit with ML, so "GLMM" reaches none of them. The result then has ivMethod "ML" and mIV, that fit (both null for the
// other methods), and opts.isGLMM is true (false for the other methods). If the GLMM did not converge, its numbers in m are NaN.
//
// Studies whose means or SDs are estimated from a median, quartiles or range (study.converted, see collectStudies() in ui-table.js): withoutEstimated is
// the pooled result without them, { m, k, kAll }: m is that of meta() with the same settings, or null if fewer than 2 of the kAll studies are left.
// withoutEstimated itself is null if no study has such values.
// =============================================================================

import {
  eggerTest, beggTest, petPeeseTest, failSafeN, tesTest, waapWls,
  pCurve, pUniform, baujat, blupMeta, meta, metaMH, metaPeto, glmmResult, robustMeta,
  influenceDiagnostics, subgroupAnalysis, metaRegression, cumulativeMeta,
  veveaHedges, SELECTION_PRESETS, halfNormalSelModel, powerSelModel,
  negexpSelModel, betaSelModel, profileLikTau2, bayesMeta, rvePooled,
  meta3level, harbordTest, petersTest, deeksTest, rueckerTest, rueckerTau2Test, lsModel,
  henmiCopas, isValidStudy, compute, clesOf, priorSensitivity,
  networkArms, networkContrasts, networkContributions, networkDesigns, networkFunnel, networkInconsistency, networkLeaveOneOut, networkMeta, networkRanking, networkRanks,
} from "../stats/analysis.js";
import { effectProfiles } from "../core/profiles.js";
import { trimFill } from "../stats/trimfill.js";
import { hasEstimates, locationScaleMethod } from "../io/sections.js";

// ── Batch helpers ─────────────────────────────────────────────────────────────

function _runCoreMeta(studies, opts) {
  const { method, ciMethod, alpha, type, useTF, tfEstimator, useTFAdjusted,
          isMHorPeto, isGLMM, hasClusters, clusterCorrection, rveRho, rveMode, threeLevelMethod } = opts;
  const isIV = !isMHorPeto && !isGLMM;       // pooled by inverse variance

  let tf = [], tfReason = null, all = studies;     // tfReason: why trim-and-fill has no result, see trimFillProblem() in sections.js
  if (useTF && isIV) {
    const result = trimFill(studies, method, tfEstimator);
    tf  = result.filled;
    tfReason = result.convergence.reason;
    all = [...studies, ...tf];
  }

  let m;
  if      (method === "MH"  ) m = metaMH(studies, type, alpha);
  else if (method === "Peto") m = metaPeto(studies, alpha);
  else if (isGLMM)            m = glmmResult(studies, type, ciMethod, alpha);
  else if (hasClusters)       m = robustMeta(studies, method, ciMethod, alpha, clusterCorrection);
  else                        m = meta(studies, method, ciMethod, alpha);

  if (m.error) return { m, tf, tfReason, all, profileLikResult: null, mAdjusted: null, rveResult: null, threeLevelResult: null };

  const profileLikResult =
    (method === "ML" || method === "REML") && studies.length >= 2
      ? profileLikTau2(studies, { method, alpha })
      : null;

  const mAdjusted = (useTF && useTFAdjusted && !isGLMM && !tfReason)
    ? (tf.length > 0 ? meta([...studies, ...tf], method, ciMethod, alpha) : m)
    : null;

  const rveResult = (hasClusters && isIV)
    ? rvePooled(studies, { rho: rveRho, alpha, omega2: rveMode === "hier" ? "MoM" : 0, correction: clusterCorrection })
    : null;

  const threeLevelResult = (hasClusters && isIV)
    ? meta3level(studies, { method: threeLevelMethod ?? "REML", alpha })
    : null;

  return { m, tf, tfReason, all, profileLikResult, mAdjusted, rveResult, threeLevelResult };
}

function _runWithoutEstimated(studies, profile, { method, ciMethod, alpha, isMHorPeto, isGLMM }) {
  const rest = studies.filter(s => !hasEstimates(s, profile)), k = rest.length, kAll = studies.length;
  if (k === kAll || isMHorPeto || isGLMM) return null;           // those are for counts, which are never estimated
  return { m: k < 2 ? null : meta(rest, method, ciMethod, alpha), k, kAll };
}

function _runBayesBatch(studies, m, opts) {
  const { bayesMu0, bayesSigmaMu, bayesSigmaTau, bayesProblem, alpha, isMHorPeto, isGLMM } = opts;
  if (studies.length < 2 || isMHorPeto || isGLMM) return { bayesResult: null, reMeanRef: NaN, sensitivityRows: null };
  const reMeanRef   = isFinite(m.RE) ? m.RE : m.FE;
  if (bayesProblem) return { bayesResult: { error: "invalid_input", message: bayesProblem }, reMeanRef, sensitivityRows: null };
  const bayesResult = bayesMeta(studies, { mu0: bayesMu0, sigma_mu: bayesSigmaMu, sigma_tau: bayesSigmaTau, alpha });
  const sensitivityRows = bayesResult.error ? null : priorSensitivity(studies, { mu0: bayesMu0, alpha });
  return { bayesResult, reMeanRef, sensitivityRows };
}

function _runPubBiasBatch(studies, iv, opts) {
  const { alpha, clusterCorrection, selModeVal, selPreset, selWeightFn, selSides, selCuts,
          selDirection = "auto", selWeights = [],
          fsnTrivial = 0.1,
          modSpec = [], scaleModSpec = [] } = opts;

  const egger    = eggerTest(studies, clusterCorrection);
  const begg     = beggTest(studies);
  const petpeese = petPeeseTest(studies, clusterCorrection);
  const fatpet   = petpeese.fat;
  const fsn      = failSafeN(studies, alpha, fsnTrivial);
  const tes      = tesTest(studies, iv.m);
  const waap     = waapWls(studies, alpha);
  const pcurve   = pCurve(studies);
  const puniform = pUniform(studies, alpha);
  const harbord  = harbordTest(studies);
  const peters   = petersTest(studies);
  const deeks    = deeksTest(studies);
  const ruecker  = rueckerTest(studies);
  const rueckerTau2 = rueckerTau2Test(studies);
  const hc       = henmiCopas(studies, alpha);

  // Selection model — skip when meta-regression moderators are active
  let selResult = null;
  if (modSpec.length === 0 && scaleModSpec.length === 0) {
    const selOpts = { sides: selSides, direction: selDirection, alpha };
    if (opts.selProblem) {
      selResult = { error: "invalid_input", message: opts.selProblem };
    } else if (selModeVal === "sensitivity") {
      const p = selPreset === "custom"
        ? { cuts: selCuts, sides: selSides, omega: selWeights }
        : SELECTION_PRESETS[selPreset];
      selResult = veveaHedges(studies, p.cuts, p.sides, p.omega, selDirection, alpha);
    } else if (selWeightFn === "halfnorm") {
      selResult = halfNormalSelModel(studies, selOpts);
    } else if (selWeightFn === "power") {
      selResult = powerSelModel(studies, selOpts);
    } else if (selWeightFn === "negexp") {
      selResult = negexpSelModel(studies, selOpts);
    } else if (selWeightFn === "beta") {
      selResult = betaSelModel(studies, selOpts);
    } else {
      selResult = veveaHedges(studies, selCuts, selSides, null, selDirection, alpha);
    }
  }

  return { egger, begg, petpeese, fatpet, fsn, tes, waap, pcurve, puniform,
           harbord, peters, deeks, ruecker, rueckerTau2, hc, selResult };
}

function _runSensitivityBatch(studies, iv, opts) {
  const { type, method, ciMethod, alpha, cumulativeOrder, isGLMM } = opts;

  const influence    = influenceDiagnostics(studies, iv.method, ciMethod, alpha);
  const baujatResult = baujat(studies);
  const blupResult   = (!isGLMM && isFinite(iv.m.tau2) && iv.m.tau2 > 0 && studies.length >= 2)
    ? blupMeta(studies, iv.m, alpha) : null;
  const qqResiduals  = influence.map(d => d.stdResidual).filter(isFinite);
  const qqLabels     = influence.filter(d => isFinite(d.stdResidual)).map(d => d.label);

  const cumulativeStudies = studies.slice();
  if      (cumulativeOrder === "precision_desc") cumulativeStudies.sort((a, b) => a.vi - b.vi);
  else if (cumulativeOrder === "precision_asc")  cumulativeStudies.sort((a, b) => b.vi - a.vi);
  else if (cumulativeOrder === "effect_asc")     cumulativeStudies.sort((a, b) => a.yi - b.yi);
  else if (cumulativeOrder === "effect_desc")    cumulativeStudies.sort((a, b) => b.yi - a.yi);

  const cumResults = cumulativeMeta(cumulativeStudies, method, ciMethod, alpha, type);

  return { influence, baujatResult, blupResult, qqResiduals, qqLabels, cumResults, cumulativeStudies };
}

// The rest of the analysis does not depend on the meta-regression or location-scale model, so an exception there becomes a result without numbers, with the reason in `error`
function _orReason(name, fit, extra = {}) {
  try { return fit(); }
  catch (e) {
    console.error(`The ${name} failed:`, e);
    return { error: `The ${name} stopped with an error: ${e.message}`, rankDeficient: true, rankDeficientCause: "exception", k: 0, modTests: [], convergence: null, ...extra };
  }
}

function _runRegressionBatch(studies, opts) {
  const { type, method, ciMethod, alpha, modSpec, scaleModSpec, interactionSpec, clusterCorrection } = opts;

  const subgroup = subgroupAnalysis(studies, method, ciMethod, alpha, type);
  let reg = null, ls = null;
  if (scaleModSpec.length > 0) {
    ls = _orReason("location-scale model", () => lsModel(studies, modSpec, scaleModSpec, { method: locationScaleMethod(method), ciMethod, alpha, locInteractions: interactionSpec }));
  } else if (modSpec.length > 0 || interactionSpec.length > 0) {
    reg = _orReason("meta-regression", () => metaRegression(studies, modSpec, method, ciMethod, { type, alpha, interactions: interactionSpec, correction: clusterCorrection }), method === "GLMM" ? { isGLMM: true, type } : {});
  }
  return { subgroup, reg, ls };
}

// ── Public API ────────────────────────────────────────────────────────────────

// Name of the selection model's weight scheme, for the results panel and exports
export const selectionLabel = (mode, preset) =>
  mode === "mle" ? "MLE" : SELECTION_PRESETS[preset]?.label ?? "Custom";

/**
 * Run the full statistical pipeline without touching the DOM.
 *
 * @param {object[]} studies  Valid study objects from collectStudies() or a fixture.
 * @param {string}   type     Effect-type key (e.g. "SMD", "OR").
 * @param {object}   opts     Analysis configuration — see module header for shape.
 * @returns {object}  Flat result object consumed by _renderAllResults() and
 *                    the export-parity test harness.  Contains m, tf, tfReason, all,
 *                    profileLikResult, mAdjusted, rveResult, threeLevelResult,
 *                    bayesResult, reMeanRef, plus all pub-bias, sensitivity, and
 *                    regression fields, plus profile and type for convenience.
 *                    ivMethod, mIV and withoutEstimated: see the module header.
 */
export function runAnalysisHeadless(studies, type, opts) {
  const profile = effectProfiles[type];
  opts = { ...opts, type, isGLMM: opts.method === "GLMM" };

  const coreMeta = _runCoreMeta(studies, opts);
  const { m, tf, tfReason, all, profileLikResult, mAdjusted, rveResult, threeLevelResult } = coreMeta;

  // Early exit on fatal error — return a partial result so the caller can
  // surface m.error without having to destructure before checking.
  if (m.error) {
    return { m, ivMethod: null, mIV: null, withoutEstimated: null, tf, tfReason, all, profileLikResult, mAdjusted, rveResult, threeLevelResult,
             bayesResult: null, reMeanRef: NaN, sensitivityRows: null,
             egger: null, begg: null, petpeese: null, fatpet: null, fsn: null,
             tes: null, waap: null, pcurve: null, puniform: null,
             harbord: null, peters: null, deeks: null, ruecker: null, rueckerTau2: null, hc: null,
             selResult: null,
             influence: [], baujatResult: null, blupResult: null,
             qqResiduals: [], qqLabels: [], cumResults: [], cumulativeStudies: [],
             subgroup: null, reg: null, ls: null,
             profile, type, studies, opts };
  }

  // The method and pooled result for the analyses that have no GLMM version
  const iv = opts.isGLMM ? { method: "ML", m: meta(studies, "ML", opts.ciMethod, opts.alpha) } : { method: opts.method, m };

  const { bayesResult, reMeanRef, sensitivityRows } = _runBayesBatch(studies, m, opts);
  const pubBias    = _runPubBiasBatch(studies, iv, opts);
  const sensitivity = _runSensitivityBatch(studies, iv, opts);
  const regression  = _runRegressionBatch(studies, opts);

  return {
    m, ivMethod: opts.isGLMM ? iv.method : null, mIV: opts.isGLMM ? iv.m : null, withoutEstimated: _runWithoutEstimated(studies, profile, opts), tf, tfReason, all, profileLikResult, mAdjusted, rveResult, threeLevelResult,
    bayesResult, reMeanRef, sensitivityRows,
    ...pubBias,
    ...sensitivity,
    ...regression,
    profile, type, studies, opts,
  };
}

/**
 * Convert raw fixture data (n1, m1, sd1 … or yi, vi) to the validated study
 * objects expected by runAnalysisHeadless.  Mirrors the collectStudies() path
 * in ui-table.js but without any DOM dependency.
 *
 * @param {object[]} rawData  Array of raw study rows (profile-specific inputs).
 * @param {string}   type     Effect-type key.
 * @returns {object[]}  Filtered array of valid study objects with yi, vi, se, w.
 */
export function computeStudies(rawData, type) {
  return rawData
    .map((d, i) => {
      const computed = compute(d, type);
      return { label: d.label ?? `Study ${i + 1}`, ...d, ...computed };
    })
    .filter(d => isValidStudy(d));
}

/**
 * Assemble a reportArgs object from a headless result and optional display
 * settings.  This is the DOM-free equivalent of the appState.reportArgs
 * assembly in _renderForestAndBubbles() in ui.js.
 *
 * The returned object can be passed directly to sections.js data functions
 * (summaryData, pubBiasData, …) and, once a DOM mock is available, to
 * buildReport() and buildDocx().
 *
 * @param {object} r         Return value of runAnalysisHeadless().
 * @param {object} settings  Display settings normally read from DOM.
 *   ciLevel          "90"|"95"|"99"   default "95"
 *   mccMethod        string           default "none"
 *   goshXAxis        string           default "I2"
 *   profileLikXScale string           default "tau2"
 * @returns {object}  reportArgs — see CLAUDE.md "Export parity" for field list.
 */
export function buildReportArgs(r, settings = {}) {
  const { ciLevel = "95", mccMethod = "none",
          goshXAxis = "I2", profileLikXScale = "tau2" } = settings;

  const { m, ivMethod, mIV, withoutEstimated, tf, tfReason, all, profileLikResult, mAdjusted, rveResult, threeLevelResult,
          bayesResult, egger, begg, fatpet, petpeese, fsn, tes, waap, pcurve,
          puniform, harbord, peters, deeks, ruecker, rueckerTau2, hc, selResult,
          influence, baujatResult, blupResult, qqResiduals, qqLabels, cumResults,
          sensitivityRows, subgroup, reg, ls, profile, type, studies, opts, excluded = [] } = r;

  const { method, ciMethod, alpha, selModeVal, selPreset,
          rveRho, rveMode, threeLevelMethod,
          fsnTrivial, useTF, tfEstimator, cumulativeOrder } = opts;

  const cles = clesOf(type, m);


  const ciPct = Math.round((1 - alpha) * 100);
  const ciLabel = `${ciPct}% CI`;
  const forestOptions = {
    ciMethod, profile, pageSize: 30, pooledDisplay: "RE",
    theme: "default", alpha, ciLabel,
    m: opts.isMHorPeto ? { ...m, RE: m.FE, seRE: m.seFE, tau2: 0, predLow: NaN, predHigh: NaN } : m,
  };

  return {
    studies: all, m, ivMethod, mIV, withoutEstimated, profile, reg, ls,
    tf, egger, begg, fatpet, petpeese, fsn, tes, waap, cles, pcurve, puniform,
    harbord, peters, deeks, ruecker, rueckerTau2, hc, baujatResult,
    influence, subgroup, method, ciMethod,
    rveResult, threeLevelResult,
    rveRho, rveMode, threeLevelMethod,
    fsnTrivial, orwinProblem: opts.orwinProblem,
    permResult: null, ciLevel, mccMethod, excluded,
    useTF, tfEstimator, tfReason, mAdjusted,
    sel: selResult, selLabel: selectionLabel(selModeVal, selPreset),
    gosh: null, goshXAxis,
    profileLik: profileLikResult, profileLikXScale,
    bayesResult, bayesReMean: m.RE,
    sensitivityRows,
    forestOptions,
    blupOptions: blupResult ? { result: blupResult, pageSize: 30, currentPage: 0 } : null,
    cumForestOptions: { results: cumResults, order: cumulativeOrder, profile, pageSize: 30, currentPage: 0, alpha, ciLabel },
    caterpillarOptions: { studies: all, m, profile, pageSize: 30, currentPage: 0, alpha },
    qqResiduals, qqLabels,
  };
}

/**
 * Network mode without the page: what runNetworkAnalysis() in ui-network.js puts in appState.reportArgs; or { error }.
 * data: "arms", rows being one object per arm, with the numbers as numbers (see networkArms()); or "effects", one object per comparison (see networkContrasts(), whose result is then in
 * `arms`). reference: a name, by default the first treatment. comparisons: those of the funnel plot, see networkFunnel().
 * The page makes excluded, messages (lists) and notRanked (a text) from the table, and reportMessages, the words of the messages for the reports:
 * here they are empty unless they are given in the options.
 * plotsOnly: without leaveOneOut and ranks, which take long with many studies or treatments; the tables cannot be made from such args. The rankogram needs the ranks (networkRanks()).
 */
export function runNetworkHeadless(rows, measure, { data = "arms", method = "REML", ciMethod = "normal", alpha = 0.05, smallIsGood = null, reference, comparisons = "reference", excluded = [], messages = [], notRanked = "", reportMessages, plotsOnly = false } = {}) {
  if (data !== "arms" && data !== "effects") return { error: `The data of a network must be "arms" or "effects" (got "${data}").` };
  const arms = (data === "effects" ? networkContrasts : networkArms)(rows, measure);
  if (arms.error) return { error: arms.error };
  const res = networkMeta(arms.studies, { method, ciMethod, alpha });
  if (res.error) return { error: res.error };
  const position = reference === undefined ? 0 : res.treatments.indexOf(reference);
  if (position < 0) return { error: `The reference "${reference}" is not one of the treatments of the studies that are used.` };
  return {
    mode: "network", data, measure, method, ciMethod, alpha, smallIsGood, reference: position, arms, res,
    inconsistency: networkInconsistency(res), contributions: networkContributions(res), designs: networkDesigns(res), leaveOneOut: plotsOnly ? null : networkLeaveOneOut(res, arms.studies),
    funnel: networkFunnel(res, { comparisons, reference: position }), ranking: smallIsGood === null ? null : networkRanking(res, smallIsGood), ranks: plotsOnly || smallIsGood === null ? null : networkRanks(res, smallIsGood),
    notRanked, excluded, messages, reportMessages,
  };
}
