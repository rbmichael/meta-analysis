// =============================================================================
// js/sections.js — shared row-data computation for report.js and docx.js
// =============================================================================
// Each function returns renderer-agnostic plain-string data.
// Headers may contain <em>…</em> — both HTML and OOXML renderers handle it.
// Notes use plain text or <em>…</em> only (no <sub>, no HTML entities).
// Rows are string[][] — renderers wrap cells in <td> or OOXML <w:r>.

import { fmt, fmtCI_APA, fmtInterval, fmtLimit, fmtP_APA } from "../core/format.js";
import { normalQuantile, tCritical } from "../core/utils.js";
import { Z_95 } from "../core/constants.js";
import { leaveOneOut, estimatorComparison } from "../stats/influence.js";
import { SEL_SHAPE_MAX } from "../stats/selection.js";
import { studyWeights } from "../stats/binary.js";

// ---------------------------------------------------------------------------
// cellRich — renderer-agnostic run parser
// ---------------------------------------------------------------------------
// Parse a string that may contain <em>…</em> and <sub>…</sub> spans into an array of runs.
// Returns Array<{text: string, italic?: true, sub?: true}>.
// Renderers (report.js, docx.js) convert each run to their output format.
export function cellRich(s) {
  const str = s == null ? "" : String(s);
  const runs = [];
  for (const part of str.split(/(<em>[^<]*<\/em>|<sub>[^<]*<\/sub>)/)) {
    if (part.startsWith("<em>"))       runs.push({ text: part.slice(4, -5), italic: true });
    else if (part.startsWith("<sub>")) runs.push({ text: part.slice(5, -6), sub: true });
    else if (part)                     runs.push({ text: part });
  }
  return runs.length ? runs : [{ text: str }];
}

// ---------------------------------------------------------------------------
// Convergence badge helper
// ---------------------------------------------------------------------------
// Returns null when converged (or no convergence info), otherwise a
// structured warning object consumed by ui-render.js, report.js, docx.js.
// better: a better solution of a location-scale model was found, so other values do not fit "equally well": see betterSolutionNote()
export function convergenceBadge(convergence, better = null) {
  if (!convergence || convergence.converged !== false) return null;
  if (convergence.reason === 'singular_hessian')
    return { severity: 'warn', text: `The scale coefficients cannot be estimated reliably, usually because τ² is estimated as 0 for some or all studies. Their SEs are not available${better ? "" : ", and other values of γ fit equally well"}.` };
  if (GLMM_PROBLEM[convergence.reason])
    return { severity: 'warn', text: `The generalized linear mixed model did not converge: ${GLMM_PROBLEM[convergence.reason]} There is no pooled result.` };
  const src  = convergence.source ?? 'optimizer';
  const itersNote = (isFinite(convergence.iters) && isFinite(convergence.maxIters))
    ? ` (${convergence.iters}/${convergence.maxIters} iters)`
    : '';
  return { severity: 'warn', text: `Optimizer did not converge${itersNote} [${src}]` };
}

// ---------------------------------------------------------------------------
// Notes shared by the screen and both reports
// ---------------------------------------------------------------------------

export const MISSING_R_NOTE = "Some paired studies are missing correlation (r). Assumed r = 0.5 for computation.";

export const BAYES_CLUSTER_NOTE = "Bayesian analysis does not incorporate cluster-robust adjustment.";

// Generalized linear mixed model. `m` is the result of glmm(); the functions give "" where they do not apply, also for other methods
const GLMM_MODEL = { OR: "hypergeometric-normal", IRR: "binomial-normal", PLO: "binomial-normal", IR: "Poisson-normal" };
const GLMM_PROBLEM = {
  tau_range: "the estimate of τ² kept growing, so the data do not determine it.",
  no_se:     "the standard error could not be calculated.",
};
export const poolingLabel = (m, method) =>
  m.isMH ? "Mantel-Haenszel" : m.isPeto ? "Peto" : m.isGLMM ? `Generalized linear mixed model (GLMM), ${GLMM_MODEL[m.type]}, ML` : method;

const noResult = m => !!m.isGLMM && m.convergence?.converged === false;

// Number of studies in the pooled result: a GLMM leaves out studies without information about the effect
export const pooledK = (m, studies) => m.isGLMM ? m.k : studies.filter(d => !d.filled).length;
// from: what they are left out of
export const leftOutNote = (m, from = "the pooled result") => !(m?.isGLMM && m.kLeftOut > 0) ? ""
  : `${m.kLeftOut} ${m.kLeftOut === 1 ? "study" : "studies"} left out of ${from}, because ${
    m.type === "OR" ? "a study with no events, or only events, in both groups, or with an empty group, says nothing about the odds ratio"
                    : "a study without events in either group says nothing about the rate ratio"}.`;

const GLMM_COUNTS_NOTE = "The GLMM uses the numbers of events themselves, without a continuity correction.";
export const GLMM_NOTE = GLMM_COUNTS_NOTE + " "
  + "<em>Q</em> is a likelihood ratio test of heterogeneity, and the CI of τ² is a profile likelihood interval. "
  + "<em>I</em>² and the CIs of <em>I</em>² and <em>H</em>² also use the typical variance of the studies, which has a continuity correction where needed.";
export const GLMM_STUDY_NOTE = "The estimate and CI of each study have a continuity correction where needed, such as for zero events; the pooled result does not use them.";
export const GLMM_WEIGHT_NOTE = "A GLMM does not give weights to studies.";
export const GLMM_MARKER_NOTE = "Larger markers = more precise studies (1/variance, with a minimum size). A GLMM does not give weights to studies.";
export const NO_ESTIMATE_NOTE = "— = no estimate: too little information, or the model did not converge.";

// limits: of the intervals in a plot. "" if they all end
export const arrowNote = limits => limits.some(v => Math.abs(v) === Infinity) ? "Arrow = no limit on that side." : "";

// Below analyses that have no GLMM, Mantel-Haenszel or Peto version. args: as for the reports
// model: "" for analyses that have no τ² (Baujat and GOSH plots), or that say themselves how they estimate it
export const inverseVarianceNote = ({ ivMethod, m }, model = ` with ${ivMethod ?? "DL"}`) => {
  const pooling = m?.isMH ? "Mantel-Haenszel" : m?.isPeto ? "Peto" : ivMethod ? "GLMM" : "";
  return !pooling ? "" : `This analysis has no ${pooling} version. It uses inverse-variance pooling${model}, with a continuity correction where needed.`
    + (m?.kLeftOut > 0 ? " Studies that the GLMM leaves out are included." : "");
};

// A meta-regression of an MH or Peto analysis estimates τ² with DL
export const regressionMethod = method => method === "MH" || method === "Peto" ? "DL" : method;
export const withNote = (text, note) => [text, note].filter(Boolean).join(" ");
export const ciMethodName = ciMethod => ({ KH: "Knapp-Hartung", t: "t-distribution", PL: "Profile Likelihood" })[ciMethod] ?? "Normal (z)";

// Notes that are part of a longer text in the reports, and that the screen shows by itself
export const glmmTableNote = m => [GLMM_WEIGHT_NOTE, GLMM_STUDY_NOTE, leftOutNote(m)].filter(Boolean).join(" ");
export const glmmForestNote = (m, shown) => !m.isGLMM ? "" : [shown === "FE" ? "" : arrowNote([m.ciLow, m.ciHigh]), GLMM_STUDY_NOTE, leftOutNote(m)].filter(Boolean).join(" ");
export const glmmLooNote = rows => withNote("Each row is a GLMM.", rows.some(r => isNaN(r.estimate)) && NO_ESTIMATE_NOTE);
export const GLMM_ESTIMATOR_NOTE = "Inverse-variance pooling, not a GLMM, so no estimator is marked as the selected one.";
export const pubBiasIvNote = ivMethod => !ivMethod ? "" : `These tests do not use the GLMM; the τ² for TES is from inverse-variance pooling with ${ivMethod}.`;

// ---- Why there is no test, or no SE ----
// Knapp-Hartung, cluster-robust SEs and the tests for bias estimate the SE from the differences between the studies, or around a regression line

// m: result of meta()
export const noSpreadNote = m => m.dist === "t" && m.seRE === 0
  ? "The effects do not differ at all, so the Knapp-Hartung SE is 0: the interval has no width, and there is no test." : "";
const flat = reg => reg.test === "KH" && (reg.se ?? reg.se_beta).every(se => se === 0);
// reg: result of metaRegression() or lsModel()
export const exactFitNote = reg => [
  flat(reg) && "The model fits every study exactly, so the Knapp-Hartung SEs are 0: the intervals have no width, and there are no tests.",
  reg.isClustered && reg.robustSE.some(isNaN) && "— or NA = the robust SE of this coefficient cannot be determined: the studies on which it depends have no residuals.",
].filter(Boolean).join(" ");
const NO_ROBUST_SE = "The SE cannot be determined: the deviations of the studies from the pooled estimate are 0, or cancel out within each cluster.";
export const rveNote = rve => rve.error || isFinite(rve.se) ? "" : NO_ROBUST_SE;
// Does leaving out a study change whether p < .05? row, full: of leaveOneOut(). Not if one of them has no test
export const changesSignificance = (row, full) => isFinite(row.pval) && isFinite(full.pval) && row.significant !== (full.pval < 0.05);
// Below the leave-one-out table and the influence diagnostics. rows: of leaveOneOut() or influenceDiagnostics()
export const looNote = rows => rows.some(r => isNaN(r.pval)) ? "— = no test: without this study the effects do not differ, so the Knapp-Hartung SE is 0." : "";
export const influenceNote = rows => rows.some(r => ["DFBETA", "DFFITS", "covRatio", "cookD", "stdResidual"].some(key => !isFinite(r[key])))
  ? "— = cannot be calculated: an SE is 0, because the effects do not differ, or because one study has all the weight." : "";
// Why a test for bias has no result, or no p; "" if it has one. Only the reason that applies
const LEFT_OUT = { counts: "no 2×2 counts", sizes: "no sample sizes", tiny: "a sample size below 2", empty: "a group without people", none: "no events", all: "only events" };
function tooFew({ kUsed, kGiven, leftOut = [] }) {
  if (!(kGiven >= 3)) return "k < 3";
  const why = leftOut.map(cause => LEFT_OUT[cause] ?? "no valid effect");
  if (kUsed === 0 && why.length === 1) return why[0] + (leftOut[0] === "none" ? " in any study" : ["tiny", "empty", "all"].includes(leftOut[0]) ? " in every study" : "");
  return `only ${kUsed} of ${kGiven} studies can be used: the others have ${why.join(" or ")}`;
}
export const noBiasTest = r => !r || isFinite(r.interceptP) ? ""
  : r.singularMatrix ? `the same ${r.same ?? "precision"} in all studies` : r.noResiduals ? "all studies are exactly on the line" : tooFew(r);
export const noBeggTest = r => isFinite(r?.p) ? "" : "k < 3";
export const noWaapTest = r => isFinite(r?.p) ? "" : !(r?.k > 1) ? "one study"
  : r.fallback || r.kAdequate === r.k ? "the effects do not differ" : `the effects of the ${r.kAdequate} studies with enough power do not differ`;

const anyCluster = studies => studies.some(s => !s.filled && s.cluster?.trim());

// Why there is no cluster-robust interval although clusters were entered; null if there is one, or no clusters.
// what: what `m` is the result of, for a GLMM: clusterProblem(reg, studies, "regression")
export function clusterProblem(m, studies, what = "pooled result") {
  if (!anyCluster(studies)) return null;
  if (m.isMH || m.isPeto) return { severity: "info", text: "Cluster-robust SE is not available for M-H/Peto methods." };
  if (m.isGLMM) return { severity: "info", text: `The ${what} does not use the clusters: a GLMM has no cluster-robust SE.` };
  return m.robustError ? { severity: "warn", text: `Cluster-robust SE: ${m.robustError}` }
    : m.isClustered && isNaN(m.robustSE) ? { severity: "warn", text: `Cluster-robust SE: ${NO_ROBUST_SE}` } : null;
}

// How the groups were pooled, where it differs from the main analysis. Below the subgroup table and the orchard plot
export const subgroupNotes = ({ subgroup, m, studies = [] }) => [
  subgroup.kNoGroup > 0 && `${subgroup.kNoGroup} ${subgroup.kNoGroup === 1 ? "study" : "studies"} without a group not included.`,
  anyCluster(studies) && "SEs within groups are not cluster-robust.",
  (m?.isMH || m?.isPeto) && "Groups are pooled with inverse-variance (DL) weights.",
  subgroup.isGLMM && "Each group is pooled with its own GLMM.",
  subgroup.kLeftOut > 0 && `The pooled results leave out ${subgroup.kLeftOut} ${subgroup.kLeftOut === 1 ? "study that says" : "studies that say"} nothing about the effect.`,
].filter(Boolean).join(" ");
export const orchardNote = ({ subgroup, m, studies, ciLevel = "95" }) => withNote("Point size increases with precision (1/SE). " + (subgroup?.G > 1
  ? `Diamond and band = estimate and ${ciLevel}% CI of each group, from the subgroup analysis; a group of one study has none.${sentence(subgroupNotes({ subgroup, m, studies }))}${subgroup.kNoGroup > 0 ? " Studies without a group are shown under “No group”, without an estimate." : ""}`
  : `Diamond = pooled estimate; dark band = ${ciLevel}% CI${isFinite(m.predLow) && isFinite(m.predHigh) ? `; pale band = ${ciLevel}% prediction interval` : ""}.`),
  arrowNote(subgroup?.G > 1 ? Object.values(subgroup.groups).flatMap(r => r.k > 1 ? [r.ci.lb, r.ci.ub] : []) : [m.ciLow, m.ciHigh]));

// Scale of an SD that is not back-transformed: " (log)", " (Fisher z scale)", …; "" if the effect is not transformed
export const sdScaleNote = profile =>
  profile.isLog ? " (log)" : profile.analysisScaleLabel ? ` (${profile.analysisScaleLabel})` : "";

// Quadratic and cubic moderators that were centred, see polyCentre() in regression.js; "" if none
const sentence = s => s ? " " + s : "";
export const centredNote = centres => Object.entries(centres ?? {})
  .map(([name, c]) => `${name} is centred at ${c}: its powers are of (${name} − ${c}), and the other coefficients describe a study at that value.`).join(" ");

// Trim-and-fill setting and number of imputed studies
const trimFillText = ({ useTF, tf, tfEstimator }) =>
  useTF ? `ON (${tfEstimator ? `${tfEstimator} estimator, ` : ""}${tf?.length ?? 0} filled)` : "OFF";

const CUMULATIVE_ORDER = {
  input:          "in dataset order",
  precision_desc: "from most to least precise",
  precision_asc:  "from least to most precise",
  effect_asc:     "from smallest to largest effect",
  effect_desc:    "from largest to smallest effect",
};
export const cumulativeNote = (order, widthCiLabel, { m, results } = {}) => withNote(
  `Studies added ${CUMULATIVE_ORDER[order] ?? CUMULATIVE_ORDER.input}. Effect and ${widthCiLabel} shown at each cumulative step.`,
  (m?.isMH || m?.isPeto) ? inverseVarianceNote({ m })
  : m?.isGLMM && ["Each step is a GLMM; a single study is shown with its own estimate and CI.",
    results?.some(r => !isFinite(r.RE)) && NO_ESTIMATE_NOTE,
    arrowNote((results ?? []).flatMap(r => [r.ciLow, r.ciHigh]))].filter(Boolean).join(" "));

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

export function summaryData(args) {
  const { m, profile, method, ciMethod, useTF, tf, mAdjusted, studies,
          cles = null, ciLevel = "95" } = args;
  const widthCiLabel = ciLevel + "% CI";
  const isMHorPeto   = m.isMH || m.isPeto;
  const FE_disp      = profile.transform(m.FE);
  const RE_disp      = isMHorPeto ? null : profile.transform(m.RE);
  const ci           = { lb: profile.transform(m.ciLow),   ub: profile.transform(m.ciHigh) };
  const pred         = { lb: profile.transform(m.predLow), ub: profile.transform(m.predHigh) };
  const RE_adj       = (!isMHorPeto && useTF && mAdjusted) ? profile.transform(mAdjusted.RE) : null;
  const feAlpha      = { "90": 0.10, "95": 0.05, "99": 0.01 }[ciLevel] ?? 0.05;
  const feZ          = normalQuantile(1 - feAlpha / 2);
  const feCi         = { lb: profile.transform(m.FE - feZ * m.seFE), ub: profile.transform(m.FE + feZ * m.seFE) };
  const upper        = v => isFinite(v) || m.isGLMM ? fmtLimit(v) : "∞";       // a GLMM without a result has no limits
  const tauCI1       = fmt(m.tauCI?.[0]);
  const tauCI2       = upper(m.tauCI?.[1]);
  const H2hi         = upper(m.H2CI?.[1]);
  const methodLabel  = poolingLabel(m, method);
  const ciLabel      = ciMethodName(ciMethod);

  const settings = `Effect type: ${profile.label}  ·  Pooling: ${methodLabel}  ·  CI method: ${ciLabel}  ·  k = ${pooledK(m, studies)}${m.kLeftOut > 0 ? ` (${m.kLeftOut} left out)` : ""}${tf.length > 0 ? ` + ${tf.length} imputed (trim & fill)` : ""}`;

  const rows = [
    [profile.label + " — Fixed Effects (FE)", `${fmt(FE_disp)}, SE = ${fmt(m.seFE)}, ${widthCiLabel} ${fmtCI_APA(feCi.lb, feCi.ub)}`],
    ...(!isMHorPeto ? [[profile.label + " — Random Effects (RE)", `${fmt(RE_disp)}, SE = ${fmt(m.seRE)}, ${widthCiLabel} ${fmtInterval(ci.lb, ci.ub)}`]] : []),
    ...(isMHorPeto  ? [[widthCiLabel, `${fmtCI_APA(ci.lb, ci.ub)}  ·  SE = ${fmt(m.seFE)}`]] : []),
    ...(cles        ? [["CLES (RE)", `${fmt(cles.estimate)} [${fmt(cles.ci[0])}, ${fmt(cles.ci[1])}]`]] : []),
    ...(RE_adj !== null ? [["RE (trim-and-fill adjusted)",
      `${fmt(RE_adj)}, SE = ${fmt(mAdjusted.seRE)}, ${widthCiLabel} ${fmtCI_APA(profile.transform(mAdjusted.ciLow), profile.transform(mAdjusted.ciHigh))}  ·  τ² = ${fmt(mAdjusted.tau2)}`
      + (anyCluster(studies) ? "  ·  not cluster-robust" : "")]] : []),
    ...(!isMHorPeto ? [[`${ciLevel}% Prediction interval (PI)`, fmtCI_APA(pred.lb, pred.ub)]] : []),
    ...(!isMHorPeto ? [["τ²", `${m.tau2Boundary ? "0 (boundary)" : fmt(m.tau2)}, ${widthCiLabel} [${tauCI1}, ${tauCI2}]`]] : []),
    ["<em>I</em>²", `${fmt(m.I2)}%, ${widthCiLabel} [${fmt(m.I2CI?.[0])}%, ${fmt(m.I2CI?.[1])}%]`],
    ...(!isMHorPeto ? [["H²-CI", `[${fmt(m.H2CI?.[0])}, ${H2hi}]`]] : []),
    [`<em>Q</em> (<em>df</em> = ${m.df})`, fmt(m.Q)],
    ...(m.dist ? [[`${m.dist}-statistic`, `${fmt(m.stat)}, <em>p</em> ${fmtP_APA(m.pval)}`]] : []),
    ...(m.isClustered ? [[
      `Robust CI (C = ${m.clustersUsed} clusters)`,
      `${fmtCI_APA(profile.transform(m.robustCiLow), profile.transform(m.robustCiHigh))}  ·  SE = ${fmt(m.robustSE)}  ·  <em>t</em>(${m.robustDf}) = ${fmt(m.robustStat)}, <em>p</em> ${fmtP_APA(m.robustPval)}`,
    ]] : []),
  ];

  const note = isMHorPeto
    ? `Fixed-effect pooling (${methodLabel}) — RE estimate, τ², and prediction interval not applicable. FE = fixed effects; CI = confidence interval.`
    : `FE = fixed effects${m.isGLMM ? " (the same model with τ² = 0)" : ""}; RE = random effects; CI = confidence interval; PI = prediction interval.${cles ? " CLES = common language effect size = Φ(g/√2); probability that a randomly drawn score from group 1 exceeds group 2 (McGraw & Wong, 1992)." : ""}${sentence(noSpreadNote(m))}${m.isClustered ? " Robust CI uses cluster-robust (sandwich) standard errors." : ""}${m.isGLMM ? sentence(GLMM_NOTE) + (rows.some(([, v]) => v.includes("∞")) ? " ∞ = no limit on that side." : "") + sentence(leftOutNote(m)) : ""}`;

  return {
    settings,
    rows:     noResult(m) ? rows.map(([label]) => [label, "—"]) : rows,
    subtitle: `Summary of Meta-Analysis Results (${profile.label})`,
    headers:  ["Statistic", "Value"],
    note,
    reRowIdx:    !isMHorPeto ? 1 : -1,
    convergence: convergenceBadge(m.convergence),
    cluster:     clusterProblem(m, studies),
    missingR:    args.missingCorrelation ? { severity: "warn", text: MISSING_R_NOTE } : null,
  };
}

// ---------------------------------------------------------------------------
// Publication bias
// ---------------------------------------------------------------------------

// Which subsets a GOSH plot shows. r: the result of goshCompute()
export const goshSampleLine = ({ count, k, sampled }) => sampled
  ? `Random sample of ${count.toLocaleString()} subsets (of ${(Math.pow(2, k) - 1).toLocaleString()} possible).`
  : `All ${count.toLocaleString()} non-empty subsets enumerated exactly.`;

// Why there is no Orwin fail-safe N. problem: of the threshold field
export const orwinNotCalculated = problem => `Fail-safe N (Orwin): not calculated. ${problem}`;

export function pubBiasData(args) {
  const { egger, begg, fatpet, petpeese, fsn, tes, waap, harbord, peters, deeks, ruecker, rueckerTau2, hc,
          profile, fsnTrivial = 0.1, fsnDirection = "auto", ciLevel = "95" } = args;

  const naP = v => isFinite(v) ? fmtP_APA(v) : "NA";

  // "estimate, SE = …, 95% CI [lo, hi]" of a regression coefficient, with t critical values as on screen
  const alpha = 1 - ciLevel / 100;
  const withCI = (est, se, df, back = x => x) => {
    if (!isFinite(est)) return null;
    if (!isFinite(se) || !(df > 0)) return fmt(back(est));
    const half = tCritical(df, alpha) * se;
    return `${fmt(back(est))}, SE = ${fmt(se)}, ${ciLevel}% CI ${fmtCI_APA(back(est - half), back(est + half))}`;
  };
  const why = (text, reason) => reason ? `${text ?? "—"} (${reason})` : text;
  const effect = r => withCI(r?.intercept, r?.interceptSE, r?.df, profile.transform);
  const robust = (name, r, se, p) => r?.clustersUsed
    ? [[`${name}, cluster-robust (C = ${r.clustersUsed})`, `SE = ${fmt(r[se])}`, naP(r[p])]] : [];

  const rows = [
    ["Egger’s test (intercept)", why(withCI(egger?.intercept, egger?.se, egger?.df), noBiasTest(egger)), naP(egger?.p)],
    ...robust("Egger’s test", egger, "robustInterceptSE", "robustInterceptP"),
    ["Begg’s test (rank correlation τ)", why(isFinite(begg?.tau) ? fmt(begg.tau) : null, noBeggTest(begg)), naP(begg?.p)],
    ["FAT — β₁ (bias)", why(isFinite(fatpet?.slope) ? `${fmt(fatpet.slope)}, SE = ${fmt(fatpet.slopeSE)}` : null, noBiasTest(fatpet)), naP(fatpet?.slopeP)],
    ...robust("FAT", fatpet, "robustSlopeSE", "robustSlopeP"),
    ["PET — effect at SE → 0", why(effect(fatpet), noBiasTest(fatpet)), naP(fatpet?.interceptP)],
    ...robust("PET", fatpet, "robustInterceptSE", "robustInterceptP"),
    isFinite(petpeese?.peese?.intercept)
      ? [`PEESE — effect at vᵢ → 0${petpeese.usePeese ? " ✓" : ""}`,
         why(effect(petpeese.peese), noBiasTest(petpeese.peese)),
         naP(petpeese.peese.interceptP)]
      : ["PEESE", why(null, noBiasTest(petpeese?.peese)), "NA"],
    ...([
      ["Harbord", "intercept", harbord],
      ["Peters",  "slope",     peters],
      ["Deeks",   "slope",     deeks],
      ["Rücker, AS-Egger", "intercept", ruecker],
      ["Rücker with τ², AS-Thompson", "slope", rueckerTau2],
    ].map(([name, coef, r]) => [`${name} (${coef})`, why(isFinite(r?.[coef]) ? fmt(r[coef]) : null, noBiasTest(r)), naP(r?.[coef + "P"])])),
    tes && isFinite(tes.p)
      ? ["TES (exact test)", `O = ${tes.O}, E = ${fmt(tes.E)}`, naP(tes.p)]
      : ["TES (test of excess significance)", `— (${args.m?.isMH || args.m?.isPeto ? "not available for Mantel-Haenszel or Peto" : "k < 2"})`, "NA"],
    waap && isFinite(waap.estimate)
      ? [`WAAP-WLS (k_adequate = ${waap.kAdequate} of ${waap.k}${waap.fallback ? "; fewer than 2, so all studies used" : ""})`,
         why(`${fmt(profile.transform(waap.estimate))}, SE = ${fmt(waap.se)}, ${ciLevel}% CI [${fmt(profile.transform(waap.ci[0]))}, ${fmt(profile.transform(waap.ci[1]))}]`, noWaapTest(waap)),
         naP(waap.p)]
      : ["WAAP-WLS", "—", "NA"],
    hc && !hc.error
      ? ["Henmi-Copas CI",
         `${fmt(profile.transform(hc.beta))}, SE = ${fmt(hc.se)}, ${ciLevel}% CI [${fmt(profile.transform(hc.ci[0]))}, ${fmt(profile.transform(hc.ci[1]))}]`,
         "—"]
      : ["Henmi-Copas CI", `— (${hc?.error ?? "k < 3"})`, "NA"],
    hc && !hc.error && isFinite(hc.tau2)
      ? ["Henmi-Copas τ² (DL, bias-robust)", fmt(hc.tau2), "—"]
      : null,
  ].filter(Boolean);

  const orwin = isFinite(fsn?.orwin) ? Math.round(fsn.orwin) : "—";
  const fsnLine = [
    `Fail-safe N (Rosenthal): ${isFinite(fsn?.rosenthal) ? Math.round(fsn.rosenthal) : "—"}`,
    args.orwinProblem ? orwinNotCalculated(args.orwinProblem) : `Fail-safe N (Orwin, trivial=${fsnTrivial}, dir=${fsnDirection}): ${orwin}`,
    `Trim & Fill: ${trimFillText(args)}`,
  ].join("  ·  ");

  const note = "FAT = funnel asymmetry test; PET = precision-effect test; PEESE = precision-effect estimate with standard error (Stanley & Doucouliagos, 2014); ✓ = PEESE preferred (PET one-sided p < .10). "
    + "Harbord, Peters, Deeks, and Rücker are variants of the Egger test for 2×2 tables; Peters and Deeks regress on a function of sample size, so there the slope measures bias; "
    + "Rücker with τ² allows for effects that vary between studies, and its slope corresponds to the intercept of AS-Egger; "
    + "TES = test of excess significance; O and E = observed and expected number of significant studies, E from the fixed-effect estimate and τ², one-sided <em>p</em>; "
    + `WAAP-WLS = weighted average of adequately powered studies; statistic is bias-corrected effect estimate [${ciLevel}% CI], unrestricted WLS; `
    + "Henmi-Copas = bias-robust CI centred on FE estimate (DL τ²). "
    + "NA = not available; the column before says why."
    + sentence(pubBiasIvNote(args.ivMethod));

  return { headers: ["Test", "Statistic", "<em>p</em>"], rows, note, fsnLine, trimFill: trimFillText(args) };
}

// ---------------------------------------------------------------------------
// P-curve
// ---------------------------------------------------------------------------

export function pCurveData(pcurve) {
  if (!pcurve || pcurve.k < 3) return null;

  const verdictLabels = {
    "evidential":    "Evidential value",
    "no-evidential": "No evidential value",
    "inconclusive":  "Inconclusive",
    "insufficient":  "Insufficient data",
  };

  const fmtZ = z => isFinite(z) ? z.toFixed(3) : "—";

  const fmtPv = p => isFinite(p) ? fmtP_APA(p) : "—";

  const rows = [
    ["Right-skew test", fmtZ(pcurve.rightSkewZ), fmtPv(pcurve.rightSkewP),
     fmtZ(pcurve.rightSkewHalfZ), fmtPv(pcurve.rightSkewHalfP), fmtPv(pcurve.rightSkewBinomP)],
    ["Flatness test",   fmtZ(pcurve.flatnessZ),  fmtPv(pcurve.flatnessP),
     fmtZ(pcurve.flatnessHalfZ),  fmtPv(pcurve.flatnessHalfP),  fmtPv(pcurve.flatnessBinomP)],
  ];

  const verdict = verdictLabels[pcurve.verdict] ?? pcurve.verdict ?? "—";

  return {
    kLine:   `${pcurve.k} significant result${pcurve.k !== 1 ? "s" : ""} (p < .05), ${pcurve.kHalf} with p < .025`,
    headers: ["Test", "Full <em>Z</em>", "Full <em>p</em>", "Half <em>Z</em>", "Half <em>p</em>", "Binomial <em>p</em>"],
    rows,
    verdict,
    note: `Right-skew test H₀: no effect. Flatness test H₀: 33% power; a negative Z means flatter than that. Full curve: p < .05; half curve: p < .025. Stouffer's method. Verdict: ${verdict}, by the rules of Simonsohn et al. (2015) and their p-curve app 4.`,
  };
}

// ---------------------------------------------------------------------------
// P-uniform
// ---------------------------------------------------------------------------

export function puniformData(args) {
  const { puniform, m, profile, ciLevel = "95" } = args;
  if (!puniform || puniform.k < 3 || !isFinite(puniform.estimate)) return null;
  const widthCiLabel = ciLevel + "% CI";

  const tr = v => isFinite(v) ? profile.transform(v) : NaN;

  const noteExtra = [
    puniform.biasDetected      ? "Bias detected (p < .05)." : "",
    puniform.significantEffect ? "Significant effect after correction (p < .05)." : "",
  ].filter(Boolean).join(" ");

  const rows = [
    [m.isGLMM ? "RE (GLMM, uncorrected)" : "RE (uncorrected)",
     isFinite(m.RE)              ? fmt(tr(m.RE))              : "—",
     noResult(m) ? "—" : m.isGLMM ? fmtInterval(profile.transform(m.ciLow), profile.transform(m.ciHigh)) : fmtCI_APA(tr(m.ciLow), tr(m.ciHigh)),
     "—",
     "—"],
    [m.isGLMM ? "Fixed effect (inverse variance, uncorrected)" : "Fixed effect (uncorrected)",
     fmt(tr(puniform.fe)),
     fmtCI_APA(tr(puniform.feLow), tr(puniform.feHigh)),
     fmt(puniform.Z_bias),
     fmtP_APA(puniform.p_bias)],
    ["P-uniform (bias-corrected)",
     isFinite(puniform.estimate) ? fmt(tr(puniform.estimate)) : "—",
     fmtCI_APA(tr(puniform.ciLow), tr(puniform.ciHigh)),
     fmt(puniform.Z_sig),
     fmtP_APA(puniform.p_sig)],
  ];

  const note = "Fixed-effect row: bias test (H₀: fixed-effect estimate = true effect). P-uniform row: significance test (H₀: δ = 0). CI = confidence interval."
    + (noteExtra ? " " + noteExtra : "");

  return {
    kLine:   `${puniform.k} significant result${puniform.k !== 1 ? "s" : ""} (p < .05) used${puniform.kOpposite ? `, ${puniform.kOpposite} in the opposite direction left out` : ""}  ·  effect scale: ${profile.label}`,
    headers: ["Method", "Estimate", widthCiLabel, "<em>Z</em>", "<em>p</em>"],
    rows,
    note,
  };
}

// ---------------------------------------------------------------------------
// Selection models (step function and continuous), used by the results panel too
// ---------------------------------------------------------------------------

const SEL_WEIGHT_FN = {
  halfnorm: { title: "Half-Normal Selection Model",          name: "half-normal",          h0: "δ = 0" },
  power:    { title: "Power Selection Model",                name: "power",                h0: "δ = 0" },
  negexp:   { title: "Negative Exponential Selection Model", name: "negative exponential", h0: "δ = 0" },
  beta:     { title: "Beta Selection Model",                 name: "beta",                 h0: "<em>a</em> = <em>b</em> = 1" },
};

// rows holds full rows (one cell per header) followed by summary rows [label, value], where the
// value spans the remaining columns.
export function selModelData(args) {
  const { sel, profile, selLabel, ciLevel = "95" } = args;
  // Cutpoints or weights that cannot be used (only the step function has them): the reason takes the place of the results
  if (sel?.error === "invalid_input") return { title: "Step-Function Selection Model", problem: sel.message };
  if (!sel || sel.error) return null;
  const fn    = SEL_WEIGHT_FN[sel.weightFn];        // undefined for the step function
  const isMLE = !sel.fixed;

  const fmtDisp = v => isFinite(v) ? fmt(profile.transform(v)) : "—";
  const fmtV    = v => isFinite(v) ? fmt(v) : "—";
  const est     = (v, se) => fmtV(v) + (isFinite(se) ? ` ± ${fmtV(se)}` : "");

  const muAdj   = fmtDisp(sel.mu);
  const muUnadj = fmtDisp(sel.RE_unsel);
  const [ciLo, ciHi] = sel.ci_mu.map(fmtDisp);

  const headers = fn ? ["Quantity", "Value"] : ["<em>p</em>-value interval", "Selection weight ω", "Studies"];
  const rows = !fn
    ? sel.cuts.map((c, j) => [
        `(${j === 0 ? "0" : sel.cuts[j - 1]}, ${c}]`,
        isMLE && (j === 0 || sel.referenceEmpty || !sel.nPerInterval[j]) ? `${fmtV(sel.omega[j])} (fixed)` : est(sel.omega[j], sel.se_omega[j]),
        String(sel.nPerInterval[j]),
      ])
    : sel.weightFn === "beta"
      ? [["Shape <em>a</em>", est(sel.a, sel.se_a)], ["Shape <em>b</em>", est(sel.b, sel.se_b)]]
      : [["Selection parameter δ", est(sel.delta, sel.se_delta)]];
  rows.push(
    [`Adjusted μ̂ [${ciLevel}% CI]`, `${muAdj} [${ciLo}, ${ciHi}]  ·  unadjusted: ${muUnadj}`],
    ["Adjusted τ²", `${fmtV(sel.tau2)}  ·  unadjusted: ${fmtV(sel.tau2_unsel)}`],
  );
  if (isMLE && isFinite(sel.LRT)) rows.push(
    [`LRT (H₀: ${fn ? fn.h0 : "no selection"})`, sel.LRTdf === 0 ? "— (no weight is estimated, so there is nothing to test)" : `χ²(${sel.LRTdf}) = ${fmtV(sel.LRT)}, <em>p</em> ${fmtP_APA(sel.LRTp)}`],
    ["Log-likelihood", `selection model: ${fmtV(sel.logLikSel)}  ·  unadjusted: ${fmtV(sel.logLikUnsel)}`],
  );

  const sides = sel.sides === 2 ? "two-sided"
    : `one-sided, ${sel.direction === -1 ? "negative" : "positive"} effects favoured`;
  const mode = !isMLE ? `Sensitivity analysis with fixed weights: ${selLabel}`
    : fn ? `Estimated ${fn.name} weight function` : "Estimated weights (MLE)";

  const empty = isMLE && !fn ? sel.nPerInterval.map((n, j) => n === 0 ? j + 1 : 0).filter(Boolean) : [];
  const emptyNote = empty.length === 0 ? ""
    : sel.referenceEmpty ? " The first interval contains no studies, so there is nothing to compare the other weights with: all are fixed at 1."
    : ` Interval${empty.length > 1 ? "s" : ""} ${empty.join(", ")} contain${empty.length > 1 ? "" : "s"} no studies, so the weight is fixed at 1.`;

  // Estimates without a standard error. A selection parameter without one is at a limit, or all p-values are almost 0
  const shapes = sel.weightFn === "beta" ? [["a", sel.a, sel.se_a], ["b", sel.b, sel.se_b]] : [["δ", sel.delta, sel.se_delta]];
  const atLimit = isMLE && fn ? shapes.filter(([, , se]) => !isFinite(se)) : [];
  const noSE = !sel.ci_mu.every(isFinite)
    ? " Standard errors and the CI are not available: the data do not determine all parameters of this model."
    : sel.undetermined && atLimit.length ? " The data do not determine δ, because every p-value is almost 0, so it has no standard error."
    : atLimit.map(([name, value]) => name === "δ" && value === 0 ? " δ is at its lower limit: the model without selection fits best. An estimate at a limit has no standard error."
        : ` ${name} is at its ${value > 1 ? `upper limit of ${SEL_SHAPE_MAX}` : "lower limit, almost 0"}, so it has no standard error.`).join("");

  return {
    title:       fn ? fn.title : "Step-Function Selection Model",
    metaLine:    `${mode}  ·  p-values: ${sides}  ·  k = ${sel.k}`,
    headers, rows,
    note: (fn ? "" : "ω = selection weight relative to the first interval; ") + "μ̂ = pooled estimate; CI = confidence interval"
      + (isMLE ? "; LRT = likelihood ratio test." + emptyNote + noSE
               : ". The weights are assumed, not estimated from the data, so compare how much the estimate moves under different weights."
                 + " The CI holds only if the weights are correct; Vevea & Woods (2005) advise against reporting it." + noSE)
      + (args.ivMethod ? ` Unadjusted = inverse-variance pooling with ${args.ivMethod}, not the GLMM.` : ""),
    emptyNote:   emptyNote.trim(),
    nCols:       headers.length,
    isMLE,
    converged:   sel.converged,
    convergence: convergenceBadge(sel.convergence),
    LRTp:        sel.LRTp,
    muAdj, ciLo, ciHi, muUnadj,
  };
}

// ---------------------------------------------------------------------------
// Influence diagnostics
// ---------------------------------------------------------------------------

// Flags of a study, and the limits they follow from, for the results panel too
export const influenceFlags = d => [
  d.outlier      ? "Outlier"     : "",
  d.influential  ? "Influential" : "",
  d.highLeverage ? "Hi-Lev"      : "",
  d.highCookD    ? "Hi-Cook"     : "",
  d.highDffits   ? "Hi-DFFITS"   : "",
  d.highCovRatio ? (d.covRatio < 1 ? "Lo-CovRatio" : "Hi-CovRatio") : "",
].filter(Boolean).join(", ");

export const influenceThresholds = k =>
  `Thresholds: Hat > ${fmt(2 / k)} (= 2/k); Cook’s D > ${fmt(4 / k)} (= 4/k); `
  + `|DFFITS| > ${fmt(3 * Math.sqrt(1 / Math.max(k - 1, 1)))} (= 3·√(1/(k−1))); `
  + `CovRatio outside [${fmt(1 - 1 / k)}, ${fmt(1 + 1 / k)}] (= 1 ± 1/k).`;

export function influenceData(args) {
  const { influence, studies } = args;
  if (!influence || !influence.length) return null;
  const k = studies.filter(d => !d.filled).length;

  const em = "—";
  const rows = influence.map(d => [
    d.label,
    isFinite(d.RE_loo)      ? fmt(d.RE_loo)         : em,
    isFinite(d.deltaTau2)   ? fmt(d.deltaTau2)      : em,
    isFinite(d.stdResidual) ? fmt(d.stdResidual)    : em,
    isFinite(d.DFBETA)      ? fmt(d.DFBETA)         : em,
    isFinite(d.DFFITS)      ? fmt(d.DFFITS)         : em,
    isFinite(d.covRatio)    ? d.covRatio.toFixed(3) : em,
    isFinite(d.hat)         ? d.hat.toFixed(3)      : em,
    isFinite(d.cookD)       ? d.cookD.toFixed(3)    : em,
    influenceFlags(d),
  ]);

  const flagged = influence.map(d => influenceFlags(d) !== "");

  return {
    headers: ["Study", "RE (LOO)", "Δτ²", "Std. Residual", "DFBETA", "DFFITS", "CovRatio", "Hat", "Cook’s D", "Flag"],
    rows,
    flagged,
    note: `LOO = leave-one-out. ${influenceThresholds(k)}${sentence(influenceNote(influence))}${sentence(inverseVarianceNote(args))}`,
  };
}

// ---------------------------------------------------------------------------
// Subgroup analysis
// ---------------------------------------------------------------------------

export function subgroupData(args) {
  const { subgroup, profile, ciLevel = "95" } = args;
  if (!subgroup || subgroup.G < 2) return null;
  const widthCiLabel = ciLevel + "% CI";

  const rows = subgroup.groupNames.map(g => {
    const r = subgroup.groups[g];
    const single = r.k === 1, none = isNaN(r.y);       // none: no estimate, possible with a GLMM
    const y_disp = profile.transform(r.y);
    const ci_lb  = profile.transform(r.ci.lb);
    const ci_ub  = profile.transform(r.ci.ub);
    return [
      g, String(r.k),
      isFinite(y_disp) ? fmt(y_disp)        : "—",
      single ? "—" : (isFinite(r.se)   ? fmt(r.se)        : "—"),
      single || none ? "—" : fmtInterval(ci_lb, ci_ub),
      single ? "—" : none ? "—" : (isFinite(r.tau2) ? r.tau2.toFixed(3) : "0"),
      single ? "—" : none ? "—" : (isFinite(r.I2)   ? r.I2.toFixed(1)   : "0"),
    ];
  });

  return {
    subtitle: `Subgroup Analysis Results (${profile.label})`,
    headers:  ["Group", "<em>k</em>", "Effect size", "SE", widthCiLabel, "τ²", "<em>I</em>² (%)"],
    rows,
    note:     `CI = confidence interval. <em>Q</em><sub>total</sub>(${subgroup.k - 1}) = ${fmt(subgroup.Qtotal)}  ·  <em>Q</em><sub>within</sub>(${subgroup.k - subgroup.G}) = ${fmt(subgroup.Qwithin)}  ·  <em>Q</em><sub>between</sub>(${subgroup.df}) = ${fmt(subgroup.Qbetween)}, <em>p</em> ${fmtP_APA(subgroup.p)}.${sentence(subgroupNotes(args))}`
      + (!subgroup.isGLMM ? "" : " Each <em>Q</em> is a likelihood ratio test."
        + (isNaN(subgroup.Qbetween) ? " The groups cannot be compared, because not every model has an estimate." : "")),
    Qbetween: subgroup.Qbetween,
    df:       subgroup.df,
    p:        subgroup.p,
  };
}

// ---------------------------------------------------------------------------
// Study-level table
// ---------------------------------------------------------------------------

export function forestNote({ m, method, forestOptions }, ciLabel, widthCiLabel) {
  const shown = forestOptions?.pooledDisplay ?? "RE";
  if (noResult(m))
    return `The GLMM did not converge, so there is no pooled result. Error bars = ${widthCiLabel}. ${GLMM_STUDY_NOTE}${sentence(leftOutNote(m))}`;
  const model = m.isMH || m.isPeto
    ? `Pooled by the ${m.isMH ? "Mantel-Haenszel" : "Peto"} method (fixed effect).`
    : [shown !== "RE" ? "FE = fixed effects." : "", shown !== "FE" ? `RE = random effects. τ² estimated by ${m.isGLMM ? `ML in a GLMM (${GLMM_MODEL[m.type]} model)` : method}.` : ""].filter(Boolean).join(" ");
  return `${model} Error bars = ${widthCiLabel} (${ciLabel}). Diamond = pooled estimate and ${widthCiLabel}.${shown !== "FE" ? sentence(arrowNote([m.ciLow, m.ciHigh])) : ""}${m.isGLMM ? sentence(GLMM_STUDY_NOTE) + sentence(leftOutNote(m)) : ""}`;
}

// Titles and notes of the figures, the same in both reports. Plain text: for HTML it must be escaped.
// Used by report.js and docx.js; the figures of the Bayesian analysis have theirs in bayesData()
export function figureTexts(args) {
  const { studies, m, profile, ciMethod, ciLevel = "95", cumForestOptions, gosh, goshXAxis, reg } = args;
  const k = studies.filter(d => !d.filled).length, label = profile.label, ci = `${ciLevel}% CI`, own = inverseVarianceNote(args);
  const xAxis = goshXAxis === "Q" ? "Q (Cochran's Q)" : goshXAxis === "n" ? "n (subset size)" : "I² (%)";
  return {
    forest:      [`Forest plot of ${label}, k = ${k} studies`, forestNote(args, ciMethodName(ciMethod), ci)],
    profileLik:  ["Profile likelihood curve for τ²", `Shaded region = ${ci} from likelihood-ratio inversion (LRT). The τ² CI in the summary table uses the Q-profile method (moment-based) and may differ.`],
    funnel:      [`Funnel plot of ${label} against standard error`, "Each point = one study. Asymmetry may indicate publication bias or between-study heterogeneity."],
    influence:   [`Influence diagnostics for k = ${k} studies`, withNote("Each point = one study. Dashed lines = thresholds: hat value 2/k and Cook's distance 4/k.", own)],
    blup:        [`Best linear unbiased predictions (BLUPs) for k = ${k} studies`, "Shrunken study-level estimates sorted by effect size."],
    baujat:      ["Baujat plot of contribution to Q statistic against overall influence on the pooled estimate", inverseVarianceNote(args, "")],
    qq:          ["Normal Q-Q plot of internally standardised residuals from the random-effects model",
      withNote("Points near the reference line support the normality assumption. Points with |z| > 2 are marked.", own)],
    radial:      ["Radial (Galbraith) plot of standardised effect against reciprocal of standard error", "Points near the reference line support homogeneity. Outliers may indicate heterogeneity."],
    labbe:       [`L’Abbé plot of event rates for ${label}`, "Each point = one study. Point area proportional to the number of participants. Applicable to OR, RR, and RD only."],
    cumForest:   [`Cumulative forest plot of ${label}`, cumulativeNote(cumForestOptions?.order, ci, { m, results: cumForestOptions?.results })],
    cumFunnel:   [`Cumulative funnel plot of ${label}`, ""],
    orchard:     [`Orchard plot of ${label}`, orchardNote(args)],
    caterpillar: [`Caterpillar plot of study-level ${label}, sorted by effect size`, `Error bars = ${ci}.`],
    pcurve:      ["P-curve of statistically significant results (p < .05)", "Simonsohn et al. (2014). Only studies with p < .05 included."],
    puniform:    ["P-uniform plot (van Assen et al., 2015)", arrowNote([m.ciLow, m.ciHigh])],       // the row of the pooled result, possible with a GLMM
    gosh:        [`Graphical Display of Study Heterogeneity (GOSH) plot, k = ${k} studies`,
      withNote(`Each point = one non-empty subset of studies. x-axis: ${xAxis}.${gosh && !gosh.error ? sentence(goshSampleLine(gosh)) : ""} Fixed-effects model.`, inverseVarianceNote(args, ""))],
    robTraffic:  ["Risk-of-bias traffic-light plot", ""],
    robSummary:  ["Risk-of-bias summary plot", ""],
    bubble: moderator => [`Bubble plot of ${moderator || "meta-regression moderator"} against ${label}`,
      reg?.isGLMM ? regressionBubbleNote(reg) : "Line = meta-regression fit. Point area proportional to random-effects weight."],
  };
}

export function studyTableData(args) {
  const { studies, m, profile, ciLevel = "95" } = args;
  const widthCiLabel = ciLevel + "% CI";
  const hasWeights = !m.isGLMM;
  const isRE       = !m.isMH && !m.isPeto;
  const showFEcol  = isRE && hasWeights;       // Mantel-Haenszel and Peto have one set of weights
  const weights   = studyWeights(studies, m);
  const weightsFE = studyWeights(studies, m, "FE");

  const zCrit = normalQuantile(0.5 + ciLevel / 200);

  const seLabel = profile.isTransformedScale ? "SE (transformed)" : "SE";

  const fmtV   = v => isFinite(v) ? (+v).toFixed(3) : "—";
  const fmtPct = v => (v !== null && isFinite(v)) ? v.toFixed(1) + "%" : "—";

  const pooledEf = profile.transform(isRE ? m.RE : m.FE);
  const pooledLo = profile.transform(m.ciLow);
  const pooledHi = profile.transform(m.ciHigh);

  const headers = [`Study`, `Effect size (${profile.label})`, seLabel, widthCiLabel];
  if (hasWeights) headers.push(`${showFEcol ? "RE" : m.isMH ? "MH" : "Peto"} Weight (%)`);
  if (showFEcol) headers.push("FE Weight (%)");

  const rows = studies.map((d, i) => {
    const pct   = d.filled ? null : weights[i];
    const pctFE = d.filled ? null : weightsFE[i];
    const ef    = profile.transform(d.yi);
    const lo    = profile.transform(d.yi - zCrit * d.se);
    const hi    = profile.transform(d.yi + zCrit * d.se);
    const lbl   = d.label.length > 40 ? d.label.slice(0, 39) + "…" : d.label;
    const cells = [lbl, fmtV(ef), fmtV(d.se), fmtCI_APA(lo, hi)];
    if (hasWeights) cells.push(fmtPct(pct));
    if (showFEcol) cells.push(fmtPct(pctFE));
    return cells;
  });

  const pooledRow = [`Pooled (${m.isMH ? "MH" : m.isPeto ? "Peto" : m.isGLMM ? "GLMM" : "RE"})`, fmtV(pooledEf), fmtV(isRE ? m.seRE : m.seFE), noResult(m) ? "—" : fmtInterval(pooledLo, pooledHi)];
  if (hasWeights) pooledRow.push("100%");
  if (showFEcol) pooledRow.push("100%");

  const weightNote = m.isGLMM ? glmmTableNote(m) : showFEcol ? "RE and FE weights shown." : `${m.isMH ? "Mantel-Haenszel" : "Peto"} weights shown.`;
  const note = `Effect size = ${profile.label}. SE = standard error. CI = confidence interval. ${weightNote}`
    + (studies.some(d => d.filled) ? " Trim-and-fill imputed rows are included." : "");

  const filled = studies.map(d => !!(d.filled));

  const subtitle = hasWeights ? "Study-Level Effect Sizes and Weights" : "Study-Level Effect Sizes";

  return { subtitle, headers, rows, pooledRow, note, showFEcol, filled, seLabel };
}

// ---------------------------------------------------------------------------
// Meta-regression
// ---------------------------------------------------------------------------

// CI method of a regression, by its `test` field
export const REG_CI_LABEL = { KH: "Knapp-Hartung", t: "t-distribution", z: "Normal CI" };

// Texts for a meta-regression with a GLMM, for the screen and both reports. `reg` is the result of metaRegression(); for a regression by
// another method the functions give "" or null

// Below the coefficients
export const regressionModelNote = reg => !reg?.isGLMM ? "" : [
  GLMM_COUNTS_NOTE,
  "<em>Q</em>E is a likelihood ratio test of the model with τ² = 0 against a model that gives each study its own effect (the saturated model).",
  "<em>I</em>² compares τ² with the typical variance of the studies, which has a continuity correction where needed.",
  reg.p > 1 && isFinite(reg.R2) && "<em>R</em>² compares τ² with that of a GLMM without moderators on the same studies.",
  "LL, AIC and BIC are those of the numbers of events: compare them only between GLMM regressions on the same studies.",
].filter(Boolean).join(" ");

// Studies that are not used, by reason
export const regressionStudyNote = reg => !reg?.isGLMM ? "" : [
  leftOutNote(reg, "the regression"),
  reg.kMissing > 0 && `${reg.kMissing} ${reg.kMissing === 1 ? "study" : "studies"} left out of the regression, because ${reg.kMissing === 1 ? "it has" : "they have"} no value for a moderator.`,
].filter(Boolean).join(" ");

// Whether the per-moderator tests have a column for the LRT. With a GLMM also without any: NA then says that a model has no estimate
export const hasRegressionLrt = reg => (reg.modTests ?? []).some(mt => isFinite(mt.lrt) || (reg.isGLMM && mt.QMdf > 0));

// Below the per-moderator tests
export const regressionLrtNote = reg => !reg?.isGLMM ? ""
  : "LRT = likelihood ratio test against a GLMM on the same studies without the coefficients of that row."
    + (reg.modTests.some(mt => mt.QMdf > 0 && !isFinite(mt.lrt)) ? " NA = the model without those coefficients has no estimate." : "");

export const REG_GLMM_FITTED_NOTE = "<em>y</em>ᵢ = estimate of each study by itself, with a continuity correction where needed, such as for zero events; the meta-regression does not use it. "
  + "<em>ŷ</em>ᵢ = value of the meta-regression for the study; <em>e</em>ᵢ = <em>y</em>ᵢ − <em>ŷ</em>ᵢ. Standardized residuals are not calculated with a GLMM.";

// Below a bubble plot. With several moderators it is a partial residual plot (drawPartialResidualBubble() in plots.js)
export function regressionBubbleNote(reg) {
  if (!reg?.isGLMM) return "";
  if (reg.modTests.length < 2) return `Line and band = the GLMM meta-regression and its confidence interval. ${GLMM_MARKER_NOTE}`;
  const crossed = reg.colKinds.some(kind => kind === "categories" || kind === "interaction");
  return "The points are partial residuals: the residual of each study plus the effect of this moderator. Line = the effect of this moderator in the GLMM, placed at the mean of the residuals"
    + (crossed ? ". Interactions are not included in the points and the line, and there is no band." : "; band = its confidence interval with the other moderators at their plain mean.")
    + ` ${GLMM_MARKER_NOTE}`;
}

const listed = names => names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];

// Why coefficients are infinite, by type. "group 1" and "group 2": as the input columns are named
const NONE_IN_A_GROUP = "have no events in group 1, or all have none in group 2";
const ALL_LACK = { OR: "have no events, or all have only events, in the same group (group 1 or group 2)", IRR: NONE_IN_A_GROUP, PLO: "have no events, or all have only events", IR: "have no events" };    // after "all studies of …"
const EMPTY_COMBINATION = {
  OR: "every category has both events and non-events in each group, but one combination of categories has only one of the two in one of the groups",
  IRR: "every category has events in both groups, but one combination of categories has none in one of the groups",
  PLO: "every category has both events and non-events, but one combination of categories has only one of the two",
  IR: "every category has events, but one combination of categories has none",
};
// Every study used has an infinite estimate on the same side (oneEnd)
const ALL_AT_AN_END = {
  OR: { "-1": "in every study used in the regression, group 1 has no events or group 2 has only events", 1: "in every study used in the regression, group 2 has no events or group 1 has only events" },
  IRR: { "-1": "no study used in the regression has an event in group 1", 1: "no study used in the regression has an event in group 2" },
  PLO: { "-1": "no study used in the regression has an event", 1: "every study used in the regression has only events" },
  IR: { "-1": "no study used in the regression has an event" },
};

// Infinite coefficients: which, why and what to do
function separatedText(reg) {
  const { type, infinite, colNames, colKinds, modColMap, oneEnd } = reg, at = infinite.map(name => colNames.indexOf(name));
  const several = Object.values(modColMap).filter(cols => cols.some(j => at.includes(j) && !["categories", "interaction"].includes(colKinds[j]))).length > 1;
  const kinds = at.map(j => colKinds[j]), who = kinds.includes("intercept") ? "the intercept" : listed(infinite);
  if (oneEnd) return `No finite estimate for ${who}: ${ALL_AT_AN_END[type][oneEnd]}.`;
  const lead = `No finite estimate for ${who}: the further ${infinite.length > 1 ? "these coefficients move from 0 together" : "this coefficient moves from 0"}, `
    + "with the others adjusted, the fit to the numbers of events never gets worse. ";
  const combinations = kinds.includes("categories"), interaction = combinations || kinds.includes("interaction");
  if (kinds.every(kind => kind === "categories"))
    return lead + `This happens, for example, when ${EMPTY_COMBINATION[type]}. Leave out the interaction, or combine categories.`;
  if (kinds.every(kind => kind === "categories" || kind === "interaction"))
    return lead + "The studies limit the moderators themselves, but not their interaction. Leave out the interaction.";
  if (several)
    return lead + (kinds.includes("category") ? "Combining categories, or leaving out " : "Leaving out ") + (interaction ? "the interaction or " : "")
      + `one of these moderators${kinds.includes("category") ? "," : ""} can be enough, but not always.`;
  if (kinds.includes("category"))
    return lead + `This happens, for example, when all studies of a category${combinations ? ", or of a combination of categories," : ""} ${ALL_LACK[type]}. `
      + `${interaction ? "Leaving out the interaction can be enough; otherwise combine categories" : "Combine categories"}, or leave the moderator out. `
      + "If that category is the reference category, the coefficients of all the other categories are named.";
  if (interaction) return lead + "Leaving out the interaction can be enough; otherwise leave the moderator out.";
  return lead + (kinds.includes("curve") ? "A linear term can be enough; otherwise leave the moderator out." : "Leave the moderator out.");
}

// Collinear terms: the causes that this model can have
const collinearText = ({ colKinds }) => {
  const has = kind => colKinds.includes(kind);
  return [
    "The coefficients cannot be estimated, because terms of the model are collinear. This happens "
      + (["number", "curve", "interaction"].some(has) ? "with a number that is the same in every study used (leave it out), or " : "")
      + "with two moderators that carry the same information, or partly the same (leave one out).",
    (has("categories") || has("interaction")) && "It also happens with a combination of categories (or a part of the interaction) that no study has"
      + (!has("interaction") ? "" : has("curve") ? ", or with a number that is the same, or for a curve has only a few different values, in the studies of a category"
        : ", or with a number that is the same in every study of a category") + " (leave out the interaction).",
    has("curve") && "It also happens with a curve for a moderator with only a few different values (use a linear term).",
  ].filter(Boolean).join(" ");
};

const splineText = ({ name, knots }) => `The studies used have too few different values of ${name} for a spline with ${knots} knots, or too many of them share one value. `
  + (knots > 3 ? "Use fewer knots, or a linear term." : "Use a linear term.");

// Too few studies, or a singular design matrix: a regression with inverse variance, or a location-scale model (q: number of scale coefficients)
function noFitText({ rankDeficientCause, error, k = 0, p = 2, q }) {
  const need = q === undefined ? p + 1 : p + q;
  if (rankDeficientCause === "insufficient_k")
    return `${q === undefined ? "The regression" : "The location-scale model"} needs more complete data: ${k} ${k === 1 ? "study has" : "studies have"} all moderator values, `
      + `but at least ${need} are required for ${p + (q ?? 0)} coefficient${p + (q ?? 0) === 1 ? "" : "s"}. Studies with a blank moderator cell are left out: fill in the missing values.`;
  if (rankDeficientCause === "collinear")
    return "The coefficients cannot be estimated: a moderator has the same value in all studies, or moderators are collinear, "
      + "such as two numbers with proportional values, or two categorical columns with the same grouping. Leave one out.";
  return error;
}

// Why a regression has no numbers, as {severity, text}; null if it has them. The text holds names that the user typed
export function regressionProblem(reg) {
  const warn = text => ({ severity: "warn", text });
  if (reg?.rankDeficientCause === "exception") return warn(reg.error);
  if (reg?.rankDeficientCause === "few_values") return warn([...new Set(reg.shortSplines.map(splineText))].join(" "));
  if (!reg?.isGLMM) return reg?.rankDeficient ? warn(noFitText(reg)) : null;
  if (!reg.rankDeficient) {
    if (reg.convergence?.converged !== false) return null;
    const why = { ...GLMM_PROBLEM, no_se: "the standard errors could not be calculated." }[reg.convergence.reason];
    return warn(`The generalized linear mixed model did not converge: ${why} There is no regression result.`);
  }
  const { k, p } = reg;
  switch (reg.rankDeficientCause) {
    case "insufficient_k":                          // with a spline that cannot be made, p is not the number of coefficients of the model asked for
      return warn(`Too few studies for the meta-regression: ${k} can be used, and ` + (reg.shortSplines.length ? "it needs more studies than it has coefficients."
        : `${p} ${p === 1 ? "coefficient needs" : "coefficients need"} at least ${p + 1}.`));
    case "collinear":  return warn(collinearText(reg));
    case "separated":  return warn(separatedText(reg));
    default:           return warn(reg.error);      // numerical, and errors in the input: the text of metaRegression()
  }
}

export function regressionData(args) {
  const { reg, ciMethod, ciLevel = "95", adjPs = null, mccLabel = "" } = args;
  const problem = regressionProblem(reg);            // no numbers: only the reason
  if (problem) return { problem, studyNote: regressionStudyNote(reg) };
  if (!reg || reg.rankDeficient || !reg.colNames) return null;
  const method = poolingLabel(reg, regressionMethod(args.method));
  const widthCiLabel = ciLevel + "% CI";

  const ciLabel   = REG_CI_LABEL[reg.test];
  const statLabel = reg.dist === "t" ? `<em>t</em>(${reg.QEdf})` : "<em>z</em>";
  const QMlabel   = reg.QMdist === "F"
    ? `<em>F</em>(${reg.QMdf}, ${reg.QEdf})`
    : `χ²(${reg.QMdf})`;
  const hasVif    = Array.isArray(reg.vif) && reg.vif.some(v => isFinite(v));
  const hasRobust = reg.isClustered && Array.isArray(reg.robustSE);

  const coefHeaders = ["Predictor", "β", "SE", statLabel, "<em>p</em>", widthCiLabel];
  if (hasVif) coefHeaders.push("VIF");
  if (hasRobust) coefHeaders.push("Rob. SE", "Rob. <em>t</em>", "Rob. <em>p</em>", "Rob. CI");

  const coefRows = reg.colNames.map((name, j) => {
    const [lo, hi] = reg.ci[j];
    const cells = [
      name, fmt(reg.beta[j]), fmt(reg.se[j]),
      fmt(reg.zval[j]), fmtP_APA(reg.pval[j]), fmtCI_APA(lo, hi),
    ];
    if (hasVif) cells.push(j === 0 ? "—" : (isFinite(reg.vif?.[j]) ? fmt(reg.vif[j]) : "—"));
    if (hasRobust) {
      const rci = Array.isArray(reg.robustCi?.[j]) ? reg.robustCi[j] : [NaN, NaN];
      cells.push(
        fmt(reg.robustSE[j]),
        isFinite(reg.robustZ?.[j]) ? fmt(reg.robustZ[j]) : "NA",
        fmtP_APA(reg.robustP?.[j]),
        fmtCI_APA(rci[0], rci[1]),
      );
    }
    return cells;
  });

  const R2str    = reg.p > 1 && isFinite(reg.R2) ? ` <em>R</em>² = ${fmt(reg.R2 * 100)}%.` : "";
  const clusterNote = hasRobust
    ? ` Cluster-robust SE (CR1): C = ${reg.clustersUsed} cluster${reg.clustersUsed === 1 ? "" : "s"}${reg.allSingletons ? "; all singletons (HC-robust)" : ""}.`
    : "";
  const coefNote = `β = unstandardised regression coefficient. SE = standard error. CI = confidence interval. `
    + `<em>Q</em>E(${reg.QEdf}) = ${fmt(reg.QE)}, <em>p</em> ${fmtP_APA(reg.QEp)}.`
    + (reg.p > 1 ? ` <em>Q</em>M ${QMlabel} = ${fmt(reg.QM)}, <em>p</em> ${fmtP_APA(reg.QMp)}.` : "")
    + R2str + (args.m?.isMH || args.m?.isPeto ? sentence(inverseVarianceNote(args)) : "") + sentence(exactFitNote(reg)) + clusterNote + (reg.robustError ? ` Cluster-robust SE: ${reg.robustError}` : "") + sentence(centredNote(reg.modCentres))
    + (reg.isGLMM ? sentence(regressionModelNote(reg)) + sentence(regressionStudyNote(reg)) + sentence(clusterProblem(reg, args.studies, "regression")?.text) : "");

  const metaLine  = `k = ${reg.k}  ·  ${method}  ·  ${ciLabel}  ·  τ² = ${fmt(reg.tau2)}  ·  I² = ${fmt(reg.I2)}%`;
  const metaExtra = (reg.p > 1 && isFinite(reg.R2) ? ` · R² = ${fmt(reg.R2 * 100)}%` : "")
    + (isFinite(reg.AIC)
      ? ` · AIC = ${fmt(reg.AIC)} · BIC = ${fmt(reg.BIC)} · LL = ${fmt(reg.LL)}`
        + (ciMethod === "KH" && isFinite(reg.s2) ? ` · KH s² = ${fmt(reg.s2)}` : "")
      : "");

  let modTests = null;
  if (reg.modTests && reg.modTests.length > 1) {
    const modQlabel = reg.QMdist === "F" ? "<em>F</em>" : "χ²";
    const hasLRT    = hasRegressionLrt(reg);
    const hasAdj    = Array.isArray(adjPs) && adjPs.length === reg.modTests.length;
    const modHeaders = [
      "Moderator", `${modQlabel} (Wald)`,
      ...(hasLRT ? ["LRT χ²"] : []),
      "<em>df</em>", "<em>p</em> (Wald)",
      ...(hasLRT ? ["<em>p</em> (LRT)"] : []),
      ...(hasAdj ? [`<em>p</em> (${mccLabel})`] : []),
    ];
    const modRows = reg.modTests.map((mt, mi) => [
      mt.name, fmt(mt.QM),
      ...(hasLRT ? [isFinite(mt.lrt) ? fmt(mt.lrt) : "NA"] : []),
      String(mt.QMdf), fmtP_APA(mt.QMp),
      ...(hasLRT ? [isFinite(mt.lrtP) ? fmtP_APA(mt.lrtP) : "NA"] : []),
      ...(hasAdj ? [fmtP_APA(adjPs[mi])] : []),
    ]);
    const lrtNote = !hasLRT ? "" : reg.isGLMM ? regressionLrtNote(reg) : "LRT = Likelihood Ratio Test; uses ML estimation internally regardless of τ² method.";
    const adjNote = hasAdj ? ` ${mccLabel} correction applied across ${reg.modTests.length} moderator tests.` : "";
    modTests = {
      headers: modHeaders,
      rows:    modRows,
      note:    lrtNote + adjNote,
    };
  }

  return {
    metaLine,
    metaExtra,
    coef: { headers: coefHeaders, rows: coefRows, note: coefNote },
    modTests,
    convergence: convergenceBadge(reg.convergence),
  };
}

// ---------------------------------------------------------------------------
// Location-scale model
// ---------------------------------------------------------------------------

// The search ended at a solution that is not the best one: see betterScaleFit() in regression.js. null if there is nothing to say
export function betterSolutionNote(ls) {
  if (!ls?.better) return null;
  const { gain, tau2_i } = ls.better, none = tau2_i.filter((t, i) => t < 1e-3 * ls.vi[i]).length;
  const extreme = Math.max(...tau2_i) < 1000 * Math.min(...tau2_i) ? ""
    : `The scale coefficients of that solution are extreme${none > 0 && none < ls.k ? `: τ² is practically 0 for ${none} of the ${ls.k} studies` : ""}.`;
  return { severity: 'warn', text: `Another solution of this model fits the data better than the one shown here: its log-likelihood is ${fmt(gain)} higher. So treat these estimates with caution.${sentence(extreme)}` };
}

// note: inverseVarianceNote(), with a GLMM
export function locationScaleData(ls, ciLevel = "95", note = "") {
  const problem = regressionProblem(ls);
  if (problem) return { problem };
  if (!ls || ls.rankDeficient) return null;
  const widthCiLabel = ciLevel + "% CI";

  const tau2min = ls.tau2_i ? Math.min(...ls.tau2_i) : NaN;
  const tau2max = ls.tau2_i ? Math.max(...ls.tau2_i) : NaN;
  const tau2rng = ls.q > 1
    ? `τ² range: [${fmt(tau2min)}, ${fmt(tau2max)}]`
    : `τ² = ${fmt(ls.tau2_mean)}`;
  const metaLine = `k = ${ls.k}  ·  ML  ·  ${REG_CI_LABEL[ls.test]}  ·  ${tau2rng}  ·  I² = ${fmt(ls.I2)}%  ·  LL = ${fmt(ls.LL)}`;

  const statLabel = df => ls.dist === "t" ? `<em>t</em>(${df})` : "<em>z</em>";
  const QMlabel   = (df, df2) => ls.QMdist === "F" ? `<em>F</em>(${df}, ${df2})` : `χ²(${df})`;

  // Location coefficients (E[yᵢ] = Xᵢβ)
  const locHeaders = ["Term", "β", "SE", statLabel(ls.df_beta), "<em>p</em>", widthCiLabel];
  const locRows = ls.locColNames.map((name, j) => {
    const [lo, hi] = ls.ci_beta[j];
    return [name, fmt(ls.beta[j]), fmt(ls.se_beta[j]), fmt(ls.zval_beta[j]), fmtP_APA(ls.pval_beta[j]), fmtCI_APA(lo, hi)];
  });
  const QMlocStr = ls.p > 1 && isFinite(ls.QM_loc)
    ? ` <em>Q</em>M_loc ${QMlabel(ls.QM_locDf, ls.df_beta)} = ${fmt(ls.QM_loc)}, <em>p</em> ${fmtP_APA(ls.QM_locP)}.`
    : "";
  const locNote = `β = location coefficient. <em>Q</em>E(${ls.QEdf}) = ${fmt(ls.QE)}, <em>p</em> ${fmtP_APA(ls.QEp)}.${QMlocStr}${sentence(exactFitNote(ls))}${sentence(centredNote(ls.locCentres))}${sentence(note)}`;

  // Scale coefficients (log τ²ᵢ = Zᵢγ)
  const scaleHeaders = ["Term", "γ", "SE", statLabel(ls.df_gamma), "<em>p</em>", widthCiLabel, "exp(γ)"];
  const scaleRows = ls.scaleColNames.map((name, j) => {
    const [lo, hi] = ls.ci_gamma[j];
    return [name, fmt(ls.gamma[j]), fmt(ls.se_gamma[j]), fmt(ls.zval_gamma[j]), fmtP_APA(ls.pval_gamma[j]), fmtCI_APA(lo, hi),
      j === 0 ? fmt(Math.exp(ls.gamma[j])) : ""];
  });
  const QMscaleStr = ls.q > 1 && isFinite(ls.QM_scale)
    ? ` <em>Q</em>M_scale ${QMlabel(ls.QM_scaleDf, ls.df_gamma)} = ${fmt(ls.QM_scale)}, <em>p</em> ${fmtP_APA(ls.QM_scaleP)}.`
    : "";
  const LRstr = ls.q > 1 && isFinite(ls.LRchi2)
    ? ` LR test (scale mods): χ²(${ls.LRdf}) = ${fmt(ls.LRchi2)}, <em>p</em> ${fmtP_APA(ls.LRp)}.`
    : "";
  const scaleNote = `γ = scale coefficient (log τ²ᵢ = Zᵢγ). exp(γ₀) = τ² when all scale predictors = 0.${QMscaleStr}${LRstr}${sentence(centredNote(ls.scaleCentres))}`;

  // Fitted values + study-specific τ²ᵢ
  let fitted = null;
  if (ls.labels && ls.fitted) {
    fitted = {
      headers: ["Study", "<em>y</em>ᵢ", "<em>ŷ</em>ᵢ", "<em>e</em>ᵢ", "τ²ᵢ"],
      rows: ls.labels.map((lbl, i) => [
        lbl || String(i + 1), fmt(ls.yi[i]), fmt(ls.fitted[i]), fmt(ls.residuals[i]), fmt(ls.tau2_i[i]),
      ]),
      note: "τ²ᵢ = study-specific between-study variance from the scale model.",
    };
  }

  return { metaLine, locCoef: { headers: locHeaders, rows: locRows, note: locNote }, scaleCoef: { headers: scaleHeaders, rows: scaleRows, note: scaleNote }, fitted, convergence: convergenceBadge(ls.convergence, ls.better), better: betterSolutionNote(ls) };
}

// ---------------------------------------------------------------------------
// Meta-regression fitted values & residuals
// ---------------------------------------------------------------------------

// "" if every study has a standardized residual
export const noResidualNote = reg => reg.stdResiduals?.some(r => !isFinite(r)) ? "— = this study alone determines a coefficient, so the model fits it exactly." : "";
export function regressionFittedData(reg) {
  if (!reg || !reg.labels || !reg.fitted || regressionProblem(reg)) return null;
  const std = !reg.isGLMM;                            // a GLMM has no standardized residuals
  const headers = ["Study", "<em>y</em>ᵢ", "<em>ŷ</em>ᵢ", "<em>e</em>ᵢ", ...(std ? ["Std. <em>e</em>ᵢ"] : [])];
  const rows = reg.labels.map((lbl, i) => {
    const sr    = std ? reg.stdResiduals[i] : NaN;
    const flag  = isFinite(sr) && Math.abs(sr) > Z_95;
    return { cells: [lbl || String(i + 1), fmt(reg.yi[i]), fmt(reg.fitted[i]), fmt(reg.residuals[i]), ...(std ? [fmt(sr)] : [])], flag };
  });
  const note = std ? "Std. <em>e</em>ᵢ = standardized residual. |Std. <em>e</em>ᵢ| > 1.96 may indicate outliers." + sentence(noResidualNote(reg)) : REG_GLMM_FITTED_NOTE;
  return { headers, rows, note };
}

// ---------------------------------------------------------------------------
// Permutation test
// ---------------------------------------------------------------------------

export function permPval(dist, observed) {
  if (!isFinite(observed)) return NaN;
  let exceeds = 0;
  for (let i = 0; i < dist.length; i++) { if (dist[i] >= observed) exceeds++; }
  return (1 + exceeds) / (dist.length + 1);
}

export function permutationData(permResult, reg) {
  if (!permResult || !reg) return null;
  const { QM_dist, modQM_dist, nPerm, nMods } = permResult;
  if (!QM_dist || !nPerm) return null;

  const omniLabel = reg.QMdist === "F"
    ? `<em>F</em>(${reg.QMdf}, ${reg.QEdf})`
    : `χ\xB2(${reg.QMdf})`;
  const omniP = permPval(QM_dist, reg.QM);

  const mods = [];
  if (nMods > 1 && Array.isArray(reg.modTests)) {
    for (let mi = 0; mi < reg.modTests.length; mi++) {
      const mt = reg.modTests[mi];
      if (mt.QMdf === 0 || !mt.colIdxs || mt.colIdxs.length === 0) {
        mods.push({ name: mt.name, label: "—", observed: NaN, p: NaN });
        continue;
      }
      const colDist = new Float64Array(nPerm);
      for (let r = 0; r < nPerm; r++) colDist[r] = modQM_dist[r * nMods + mi];
      const dfLabel = reg.QMdist === "F"
        ? `<em>F</em>(${mt.QMdf}, ${reg.QEdf})`
        : `χ\xB2(${mt.QMdf})`;
      mods.push({ name: mt.name, label: dfLabel, observed: mt.QM, p: permPval(colDist, mt.QM) });
    }
  }

  return { nPerm, omniLabel, omniObserved: reg.QM, omniP, mods };
}

// ---------------------------------------------------------------------------
// Robust Variance Estimation (RVE)
// ---------------------------------------------------------------------------

export function rveData(args) {
  const { rveResult, rveRho = 0.8, rveMode = "corr", profile, ciLevel = "95" } = args;
  if (!rveResult || rveResult.error) return null;
  const widthCiLabel = ciLevel + "% CI";
  const est = profile.transform(rveResult.est);
  const lo  = profile.transform(rveResult.ci[0]);
  const hi  = profile.transform(rveResult.ci[1]);
  const isHier = rveMode === "hier";
  const weightRows = isHier
    ? [
        ["Weighting", "HIER MoM (Hedges, Tipton & Johnson, 2010)"],
        ["ω² (between-cluster)", fmt(rveResult.omega2)],
        ["τ² (within-cluster)", fmt(rveResult.tau2)],
      ]
    : [
        ["Weighting", "CORR (user-specified ρ)"],
        ["ρ (assumed within-cluster correlation)", fmt(rveRho)],
      ];
  const rows = [
    ["Pooled estimate", `${fmt(est)}, ${widthCiLabel} [${fmt(lo)}, ${fmt(hi)}]`],
    ["SE", fmt(rveResult.se)],
    [`<em>t</em>(${rveResult.df})`, fmt(rveResult.t)],
    ["<em>p</em>", fmtP_APA(rveResult.p)],
    ...weightRows,
    ["m (clusters)", String(rveResult.kCluster)],
    ["<em>k</em> (studies)", String(rveResult.k)],
  ];
  const note = isHier
    ? "RVE = robust variance estimation (Hedges, Tipton & Johnson, 2010). HIER MoM: ω² (between-cluster) and τ² (within-cluster) estimated via method-of-moments; weights = 1/(vⱼ + τ² + ω²); sandwich SE scale m/(m−p)."
    : "RVE = robust variance estimation (Hedges, Tipton & Johnson, 2010). Working correlation model: ρ assumed constant within cluster.";
  return { headers: ["Parameter", "Value"], rows, note: note + sentence(rveNote(rveResult)) };
}

// ---------------------------------------------------------------------------
// Three-level meta-analysis
// ---------------------------------------------------------------------------

export function threeLevelData(args) {
  const { threeLevelResult, threeLevelMethod = "REML", profile, ciLevel = "95" } = args;
  if (!threeLevelResult || threeLevelResult.error) return null;
  const tl = threeLevelResult;
  const method = threeLevelMethod ?? "REML";
  const widthCiLabel = ciLevel + "% CI";
  const mu = profile.transform(tl.mu);
  const lo = profile.transform(tl.ci[0]);
  const hi = profile.transform(tl.ci[1]);
  const rows = [
    ["Pooled estimate", `${fmt(mu)}, ${widthCiLabel} [${fmt(lo)}, ${fmt(hi)}]`],
    ["SE", fmt(tl.se)],
    ["<em>z</em>", fmt(tl.z)],
    ["<em>p</em>", fmtP_APA(tl.p)],
    ["σ²_within", fmt(tl.tau2_within)],
    ["σ²_between", fmt(tl.tau2_between)],
    ["<em>I</em>²_within", `${fmt(tl.I2_within)}%`],
    ["<em>I</em>²_between", `${fmt(tl.I2_between)}%`],
    [`<em>Q</em>(${tl.df})`, fmt(tl.Q)],
    ["Estimation", method],
    ["m (clusters)", String(tl.kCluster)],
    ["<em>k</em> (studies)", String(tl.k)],
    ["Log-likelihood", fmt(tl.logLikFull ?? tl.logLik)],
  ];
  const note = `Three-level model: studies nested within clusters. σ²_within = within-cluster, σ²_between = between-cluster between-study heterogeneity. ${method} estimation.`;
  return { headers: ["Parameter", "Value"], rows, note, convergence: convergenceBadge(tl.convergence) };
}

// ---------------------------------------------------------------------------
// Sensitivity analysis (LOO + estimator comparison)
// ---------------------------------------------------------------------------

const TAU_LABELS = {
  DL: "DerSimonian-Laird (DL)", REML: "REML", PM: "Paule-Mandel (PM)",
  EB: "Empirical Bayes (EB)", PMM: "PM-Median (PMM)", GENQM: "GENQ-Median",
  ML: "Maximum Likelihood (ML)", HS: "Hunter-Schmidt (HS)", HE: "Hedges (HE)",
  SJ: "Sidik-Jonkman (SJ)", GENQ: "GENQ", SQGENQ: "SQGENQ",
  DLIT: "DLIT", EBLUP: "EBLUP", HSk: "HSk",
};

const sensFv = v => fmtLimit(v);
function sensFvp(v) { return isFinite(v) ? (v < 0.001 ? "< .001" : v.toFixed(3).replace(/^0\./, ".")) : "—"; }

export function sensitivityData(args) {
  const { studies, m, method, ciMethod, profile, ciLevel = "95" } = args;
  if (!studies || studies.length < 2) return null;

  const alpha = 1 - ciLevel / 100;
  // Mantel-Haenszel and Peto have no version of these tables: they use inverse-variance (DL) pooling, as on screen.
  const isMHorPeto = !!(m.isMH || m.isPeto);
  const ivNote     = isMHorPeto ? `Inverse-variance (DL) pooling, not ${m.isMH ? "Mantel-Haenszel" : "Peto"}. ` : "";

  const widthCiLabel = ciLevel + "% CI";
  const realStudies = studies.filter(d => !d.filled);

  // ── Leave-one-out ──────────────────────────────────────────────────────────
  const loo     = leaveOneOut(realStudies, isMHorPeto ? "DL" : method, ciMethod, isMHorPeto ? null : m, { alpha });
  const fullEst = profile.transform(loo.full.RE);

  const looHeaders = ["Study omitted", "Estimate", `${widthCiLabel} (low)`, `${widthCiLabel} (high)`, "<em>I</em>² (%)", "τ²", "<em>p</em>", "Δ estimate"];
  const looRows = loo.rows.map(row => {
    const est   = profile.transform(row.estimate);
    const lo    = profile.transform(row.lb);
    const hi    = profile.transform(row.ub);
    const delta = est - fullEst;
    return [
      row.label,
      sensFv(est),
      sensFv(lo),
      sensFv(hi),
      sensFv(row.i2),
      sensFv(row.tau2),
      sensFvp(row.pval),
      (delta >= 0 ? "+" : "") + sensFv(delta),
    ];
  });
  const sigChanges = loo.rows.map(row => changesSignificance(row, loo.full));
  const note = ivNote + "Rows marked * change statistical significance (<em>p</em> = .05 threshold) when that study is omitted. Δ estimate = LOO estimate minus full-set estimate."
    + sentence(m.isGLMM ? glmmLooNote(loo.rows) : looNote(loo.rows));

  // ── Estimator comparison ───────────────────────────────────────────────────
  const estData = estimatorComparison(realStudies, ciMethod, alpha);
  const estHeaders = ["τ² Estimator", "Estimate", `${widthCiLabel} (low)`, `${widthCiLabel} (high)`, "τ²", "<em>I</em>² (%)"];
  const estRows = estData.map(row => {
    const isCurrent = !isMHorPeto && row.method === method;
    return [
      (TAU_LABELS[row.method] ?? row.method) + (isCurrent ? " ★" : ""),
      sensFv(profile.transform(row.estimate)),
      sensFv(profile.transform(row.lb)),
      sensFv(profile.transform(row.ub)),
      sensFv(row.tau2),
      sensFv(row.i2),
    ];
  });
  const estNote = (m.isGLMM ? GLMM_ESTIMATOR_NOTE + " " : isMHorPeto ? ivNote : "★ = currently selected estimator. ") + "Estimates on the same scale as the primary analysis.";

  return { loo: { headers: looHeaders, rows: looRows, sigChanges, note }, est: { tableName: `τ² estimator comparison (${ciLevel}% CI)`, headers: estHeaders, rows: estRows, note: estNote } };
}

// ---------------------------------------------------------------------------
// Bayesian meta-analysis
// ---------------------------------------------------------------------------

function _fmtBF(bf) {
  if (!isFinite(bf)) return "NA";
  return (bf >= 1000 || bf < 0.001) ? bf.toExponential(2) : bf.toFixed(3);
}

export function bayesData(args) {
  const { bayesResult, bayesReMean, profile, ciLevel = "95" } = args;
  // Priors that cannot be used: the reason takes the place of the results
  if (bayesResult?.error === "invalid_input") return { problem: bayesResult.message };
  if (!bayesResult || bayesResult.error) return null;
  const widthCrLabel = ciLevel + "% CrI";
  const muDisp   = profile.transform(bayesResult.muMean);
  const muCIDisp = bayesResult.muCI.map(v => profile.transform(v));
  const reDisp   = isFinite(bayesReMean) ? profile.transform(bayesReMean) : NaN;
  const muSDNote = sdScaleNote(profile);
  const priorLine = `Prior: μ ~ N(${bayesResult.mu0}, ${bayesResult.sigma_mu}²)  ·  τ ~ HalfNormal(${bayesResult.sigma_tau})  ·  k = ${bayesResult.k} studies`;
  const rows = [
    [`Posterior mean μ`,
     `${fmt(muDisp)}  ·  ${widthCrLabel} ${fmtCI_APA(muCIDisp[0], muCIDisp[1])}  ·  SD${muSDNote} = ${fmt(bayesResult.muSD)}`],
    [`Posterior mean τ`,
     `${fmt(bayesResult.tauMean)}  ·  ${widthCrLabel} ${fmtCI_APA(bayesResult.tauCI[0], bayesResult.tauCI[1])}  ·  SD = ${fmt(bayesResult.tauSD)}`],
    ...(isFinite(reDisp)
      ? [["Frequentist RE (comparison)", fmt(reDisp)]] : []),
    ...(isFinite(bayesResult.BF10)
      ? [[`Bayes Factor BF₁₀ (H₁: μ≠0)`, _fmtBF(bayesResult.BF10)]] : []),
    ...(bayesResult.BF10 < 1 && isFinite(bayesResult.BF01)
      ? [[`BF₀₁ = 1/BF₁₀ (H₀: μ = 0)`, _fmtBF(bayesResult.BF01)]] : []),
    ...(isFinite(bayesResult.logBF10) ? [["log(BF₁₀)", bayesResult.logBF10.toFixed(3)]] : []),
  ];
  return {
    priorLine,
    muSDNote,
    tableName: `Bayesian Meta-Analysis Results (${profile.label})`,
    headers: ["Statistic", "Value"],
    rows,
    note: `CrI = credible interval. Posterior mean μ on ${profile.label} scale. Frequentist RE shown for comparison only.${anyCluster(args.studies ?? []) ? " " + BAYES_CLUSTER_NOTE : ""}`,
    muPriorNote: `Prior: μ ~ N(${bayesResult.mu0}, ${bayesResult.sigma_mu}²); τ ~ HalfNormal(${bayesResult.sigma_tau}). Vertical line = posterior mean; shaded region = ${widthCrLabel}.`,
    tauPriorNote: `Prior: τ ~ HalfNormal(${bayesResult.sigma_tau}).`,
    profileLabel: profile.label,
  };
}

export function bayesSensitivityData(sensitivityRows, profile, ciLevel = "95") {
  if (!sensitivityRows || !sensitivityRows.length) return null;
  const widthCrLabel = ciLevel + "% CrI";
  const rows = sensitivityRows.map(row => {
    const muDisp   = profile.transform(row.muMean);
    const muCIDisp = row.muCI.map(v => profile.transform(v));
    const ciStr = `[${isFinite(muCIDisp[0]) ? fmt(muCIDisp[0]) : "NA"}, ${isFinite(muCIDisp[1]) ? fmt(muCIDisp[1]) : "NA"}]`;
    return [String(row.sigma_mu), String(row.sigma_tau), isFinite(muDisp) ? fmt(muDisp) : "NA", ciStr, _fmtBF(row.BF10)];
  });
  return {
    tableName: "Prior Sensitivity Analysis",
    headers: ["σ_μ", "σ_τ", "Post. μ", widthCrLabel, "BF₁₀"],
    rows,
    note: "Grid: σ_μ ∈ {0.5, 1, 2}, σ_τ ∈ {0.25, 0.5, 1}. Diffuse priors approach the frequentist RE estimate.",
  };
}

// ---------------------------------------------------------------------------
// Multivariate meta-analysis
// ---------------------------------------------------------------------------

export function mvPooledData(res, alpha = 0.05) {
  const { beta, se, ci, z, pval, outcomeIds, method, struct, dist = "z", df } = res;
  const ciPct = Math.round((1 - alpha) * 100);
  const statHdr = dist === "t" ? `<em>t</em>` : `<em>z</em>`;
  const headers = ["Outcome", "Estimate", "SE", `${ciPct}% CI`, statHdr, "<em>p</em>"];
  const rows = outcomeIds.map((id, o) => {
    const [lo, hi] = ci[o];
    return [String(id), fmt(beta[o], 4), fmt(se[o], 4),
            `[${fmt(lo, 4)}, ${fmt(hi, 4)}]`, fmt(z[o], 3), fmtP_APA(pval[o])];
  });
  const ciNote = dist === "t" ? `, t-dist (df = ${df})` : "";
  return { title: `Pooled effect estimates per outcome (${method}, Ψ = ${struct}${ciNote})`, headers, rows, convergence: convergenceBadge(res.convergence) };
}

// Outcomes whose τ² is estimated as 0. Shown on screen and as the note of the heterogeneity table.
export function mvBoundaryNote(res) {
  const ids = res.outcomeIds.filter((_, o) => res.tau2[o] < 1e-6).map(String);
  return ids.length
    ? `τ² ≈ 0 for ${ids.join(", ")} — estimate is at the boundary; no detectable between-study heterogeneity for these outcomes.`
    : "";
}

export function mvHeterogeneityData(res) {
  const { tau2, I2, rho_between, outcomeIds, struct } = res;
  const headers = struct === "CS"
    ? ["Outcome", "τ²", "<em>I</em>²", "ρ (between)"]
    : ["Outcome", "τ²", "<em>I</em>²"];
  const rows = outcomeIds.map((id, o) => {
    const cells = [String(id), fmt(tau2[o], 5),
                   isFinite(I2[o]) ? (+I2[o]).toFixed(1) + "%" : "—"];
    if (struct === "CS") cells.push(fmt(rho_between ?? 0, 4));
    return cells;
  });
  return { title: "Between-study heterogeneity", headers, rows, note: mvBoundaryNote(res) };
}

// The two matrices below exist only for the unstructured Ψ; CS and Diag are fully described by the
// heterogeneity table. The headers contain outcome names, so HTML callers must escape them.
function mvMatrixData(res, matrix, title, d) {
  if (res.struct !== "UN" || !matrix) return null;
  const ids = res.outcomeIds.map(String);
  return { title, headers: ["Outcome", ...ids], rows: matrix.map((row, i) => [ids[i], ...row.map(v => fmt(v, d))]) };
}

export function mvCovarianceData(res) {
  return mvMatrixData(res, res.Psi, "Between-study covariance matrix Ψ (unstructured)", 5);
}

export function mvCorrelationData(res) {
  return mvMatrixData(res, res.corPsi, "Between-study correlations ρ", 4);
}

export function mvTestsData(res) {
  const { QM, df_QM, pQM, QE, df_QE, pQE, Fstat, pF, beta, P, dist = "z", df } = res;
  const hasMods = beta.length > P;
  const useFtest = dist === "t" && hasMods && isFinite(Fstat);
  const headers = useFtest
    ? ["Test", "Statistic", "<em>df</em>", "<em>p</em>"]
    : ["Test", "χ²", "<em>df</em>", "<em>p</em>"];
  const rows = [
    ...(hasMods && isFinite(QM) ? [
      useFtest
        ? [`Omnibus test of moderators (<em>Q</em>M)`, `F = ${fmt(Fstat, 3)}`, `${df_QM}, ${df}`, fmtP_APA(pF)]
        : [`Omnibus test of moderators (<em>Q</em>M)`, fmt(QM, 3), String(df_QM), fmtP_APA(pQM)],
    ] : []),
    useFtest
      ? [`Residual heterogeneity (<em>Q</em>E)`, `χ² = ${fmt(QE, 3)}`, String(df_QE), fmtP_APA(pQE)]
      : [`Residual heterogeneity (<em>Q</em>E)`, fmt(QE, 3), String(df_QE), fmtP_APA(pQE)],
  ];
  return { title: "Hypothesis tests", headers, rows };
}

export function mvModeratorData(res, alpha = 0.05) {
  const { beta, se, ci, z, pval, betaNames = [], P, dist = "z" } = res;
  if (beta.length <= P) return null;
  const ciPct = Math.round((1 - alpha) * 100);
  const statHdr = dist === "t" ? `<em>t</em>` : `<em>z</em>`;
  const headers = ["Coefficient", "Estimate", "SE", `${ciPct}% CI`, statHdr, "<em>p</em>"];
  const rows = beta.slice(P).map((b, i) => {
    const j = P + i;
    const [lo, hi] = ci[j];
    return [betaNames[j] ?? `β${j}`, fmt(b, 4), fmt(se[j], 4),
            `[${fmt(lo, 4)}, ${fmt(hi, 4)}]`, fmt(z[j], 3), fmtP_APA(pval[j])];
  });
  return { title: "Meta-regression coefficients", headers, rows };
}

// Every result table of Multivariate mode, in report order. The HTML and Word exports both loop over
// this list, so a table added here appears in both.
export function mvTables(res, alpha = 0.05) {
  return [
    mvPooledData(res, alpha),
    mvModeratorData(res, alpha),
    mvHeterogeneityData(res),
    mvCovarianceData(res),
    mvCorrelationData(res),
    mvTestsData(res),
  ].filter(Boolean);
}

// rho is the within-study correlation the user assumed.
export function mvFitLine(res, rho) {
  const { k, n, P, logLik, AIC, BIC, AICc, method, struct, ciMethod = "normal", slopes = "separate", beta } = res;
  const hasMods = beta.length > P;
  return `k = ${k} · n = ${n} obs · P = ${P} outcomes`
    + ` | log-lik = ${fmt(logLik, 4)} · AIC = ${fmt(AIC, 2)} · BIC = ${fmt(BIC, 2)}`
    + (isFinite(AICc) ? ` · AICc = ${fmt(AICc, 2)}` : "")
    + ` | ${method}, Ψ = ${struct}, CI = ${ciMethod === "t" ? "t-dist" : "normal"}`
    + (hasMods ? ` · slopes = ${slopes}` : "")
    + (isFinite(rho) ? ` | assumed within-study correlation ρ = ${rho}` : "");
}

export function mvStudyData(rows, alpha = 0.05) {
  if (!rows || !rows.length) return null;
  const ciPct = Math.round((1 - alpha) * 100);
  const zVal = normalQuantile(1 - alpha / 2);
  const headers = ["Study", "Outcome", "<em>y</em>ᵢ", "<em>v</em>ᵢ", "SE", `${ciPct}% CI`];
  const dataRows = rows.map(r => {
    const se_r = Math.sqrt(r.vi);
    return [String(r.study_id), String(r.outcome_id),
            fmt(r.yi, 4), fmt(r.vi, 4), fmt(se_r, 4),
            `[${fmt(r.yi - zVal * se_r, 4)}, ${fmt(r.yi + zVal * se_r, 4)}]`];
  });
  return { title: "Individual study effect sizes", headers, rows: dataRows };
}
