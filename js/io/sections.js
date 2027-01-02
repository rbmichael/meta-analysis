// =============================================================================
// js/sections.js — shared row-data computation for report.js and docx.js
// =============================================================================
// Each function returns renderer-agnostic plain-string data.
// Headers may contain <em>…</em> — both HTML and OOXML renderers handle it.
// Notes use plain text or <em>…</em> only (no <sub>, no HTML entities).
// Rows are string[][] — renderers wrap cells in <td> or OOXML <w:r>.

import { fmt, fmtBF, fmtBy, fmtCount, fmtEst, fmtIC, fmtInterval, fmtLevel, fmtP, fmtP_APA, fmtPct, fmtReported, fmtSE, fmtSigned, fmtVar, fmtWeight, fmtWholePct, negligibleVar } from "../core/format.js";
import { chiSquareCDF, normalCritical, normalQuantile, tCritical } from "../core/utils.js";
import { Z_95 } from "../core/constants.js";
import { isEstimate, SOURCES, SUMMARY_FIELDS } from "../core/convert.js";
import { leaveOneOut, estimatorComparison } from "../stats/influence.js";
import { SEL_SHAPE_MAX } from "../stats/selection.js";
import { studyWeights } from "../stats/binary.js";
import { NETWORK_INPUTS, networkComparison, studyContrasts, validStudies } from "../stats/analysis.js";
import { adjustPvals } from "../stats/regression.js";
import { permPval, permModPval } from "../stats/perm.js";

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
// equal: the other solutions that fit as well, see equalSolutionNote()
// convergence.withoutSE: only these scale coefficients have no SEs, because they run off to infinity: see finiteScale() in regression.js
// convergence.flat: with REML, the design itself leaves the scale coefficients of a location-scale model undetermined: see scaleDetermined() in regression.js
export function convergenceBadge(convergence, better = null, equal = null) {
  if (!convergence || convergence.converged !== false) return null;
  if (convergence.flat)
    return { severity: 'warn', text: "The scale coefficients cannot be estimated with REML, usually because a category has only one or two studies. One study alone says nothing about its own τ², and two studies that each have their own τ² only about the sum of the two. "
      + `So there are no SEs of γ${better ? "" : ", and other values fit equally well"}. Not valid either: the LR test of the scale moderators, the test of the location moderators, I², and the location coefficients that involve such a category, or their SEs. Combine categories, or use fewer moderators.` };
  if (convergence.withoutSE) {
    const names = convergence.withoutSE.map(termLabel), one = names.length === 1;
    return { severity: 'warn', text: (`${one ? "There is no SE for the scale coefficient" : "There are no SEs for the scale coefficients"} ${listed(names)}, because τ² is estimated as 0 for some studies. `
      + (better ? "" : `Other values of ${one ? "this coefficient" : "these coefficients"} fit equally well. `)
      + (better || equal?.length ? "" : "This does not affect the SEs that are shown.")).trim() };
  }
  if (convergence.reason === 'singular_hessian')
    return { severity: 'warn', text: `The scale coefficients cannot be estimated reliably, usually because τ² is estimated as 0 for some or all studies. Their SEs are not available${better ? "" : ", and other values of γ fit equally well"}. If τ² is 0 for some studies but not for all, I² and the largest τ² are only approximate.` };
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

// H², as metafor's H2 = τ²/(typical variance) + 1, which is 1/(1 − I²); I² in %. With Mantel-Haenszel and Peto, I² is at least 0, so H² at least 1
export const h2 = I2 => I2 >= 0 ? 1 / (1 - I2 / 100) : NaN;

// The name of a term of a regression as it is shown: the columns of a spline are "x_rcs1" inside
export const termLabel = name => String(name).replace(/_rcs(\d+)/g, " (spline $1)");

// τ²ᵢ of a location-scale model, see fmtVar()
export const lsTau2 = ls => v => fmtVar(v, ls.viTypical);
// The name of the SE of a pooled estimate or a study: it is on the scale of the analysis, also where the estimate beside it is back-transformed
export const seName = profile => profile?.isLog ? "SE (log scale)" : profile?.analysisScaleLabel ? `SE (${profile.analysisScaleLabel})` : "SE";

// Number of studies in the pooled result: a GLMM leaves out studies without information about the effect
export const pooledK = (m, studies) => m.isGLMM ? m.k : studies.filter(d => !d.filled).length;
// from: what they are left out of
const leftOutNote = (m, from = "the pooled result") => !(m?.isGLMM && m.kLeftOut > 0) ? ""
  : `${m.kLeftOut} ${m.kLeftOut === 1 ? "study" : "studies"} left out of ${from}, because ${
    m.type === "OR" ? "a study with no events, or only events, in both groups, or with an empty group, says nothing about the odds ratio"
                    : "a study without events in either group says nothing about the rate ratio"}.`;

const GLMM_COUNTS_NOTE = "The GLMM uses the numbers of events themselves, without a continuity correction.";
const GLMM_NOTE = GLMM_COUNTS_NOTE + " "
  + "<em>Q</em> is a likelihood ratio test of heterogeneity, and the CI of τ² is a profile likelihood interval. "
  + "<em>I</em>² and the CIs of <em>I</em>² and <em>H</em>² also use the typical variance of the studies, which has a continuity correction where needed.";
const GLMM_STUDY_NOTE = "The estimate and CI of each study have a continuity correction where needed, such as for zero events; the pooled result does not use them.";
const GLMM_WEIGHT_NOTE = "A GLMM does not give weights to studies.";
export const GLMM_MARKER_NOTE = "Larger markers = more precise studies (1/variance, with a minimum size). A GLMM does not give weights to studies.";
const NO_ESTIMATE_NOTE = "— = no estimate: too little information, or the model did not converge.";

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

// The location-scale model has only REML and ML. EBLUP is REML under another name; a GLMM uses ML, as its other analyses with inverse variance; all others use REML
export const locationScaleMethod = method => method === "ML" || method === "GLMM" ? "ML" : "REML";
// How the model differs from the main analysis. args: as for inverseVarianceNote(), and the method and studies of the main analysis
export const locationScaleNote = args => [inverseVarianceNote(args, ` with ${locationScaleMethod(args.method)}`)
  || (["REML", "EBLUP", "ML"].includes(args.method) ? "" : `This model can be estimated only with REML or ML. It uses REML, not ${args.method}.`),
  anyCluster(args.studies ?? []) ? "The location-scale model ignores the clusters: its SEs are not cluster-robust." : ""].filter(Boolean).join(" ");
// Which models can be compared by AIC, BIC and the log-likelihood. Not with a regression by another estimator, which has the ordinary likelihood, or a GLMM, which has that of the counts
export const locationScaleCompare = ls => ls.method === "REML" ? "compare only REML fits with the same location moderators and studies" : "compare only ML fits of the same studies, not a GLMM";
// The same for a meta-regression, by the τ² estimator of the regression; "" with a GLMM, see regressionModelNote(). The log-likelihood of any estimator but ML and
// REML (also EBLUP, as in metafor) is the ordinary one at a τ² that does not maximise it, so AIC can rise by more than 2 for one more coefficient
const AIC_APPROXIMATE = "AIC and BIC are only approximate; choose ML to compare models";
export const regressionCompare = method => method === "GLMM" ? "" : method === "REML" ? "compare models with same predictors only" : method === "ML" ? "compare any nested meta-regressions"
  : AIC_APPROXIMATE;
const withNote = (text, note) => [text, note].filter(Boolean).join(" ");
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
  ...(reg.isClustered ? noRobustSE(reg) : []),
].filter(Boolean).join(" ");
// The coefficients without a robust SE, by the reason: see clusterRobust() and robustOf() in robust.js
function noRobustSE({ colNames, robustSE, robustUndetermined }) {
  const names = f => colNames.filter((_, j) => isNaN(robustSE[j]) && f(j)).map(termLabel);
  const say = (which, why) => which.length > 0 && `— = the robust SE of ${listed(which)} cannot be determined: ${why(which.length > 1)}`;
  return [
    say(names(j => robustUndetermined[j]), many => `without one of the clusters, ${many ? "these coefficients" : "this coefficient"} could not be estimated, or only very poorly. For example, a category occurs in only one cluster, or a slope rests on two clusters.`),
    say(names(j => !robustUndetermined[j]), many => `the studies on which ${many ? "they depend" : "it depends"} have no residuals.`),
  ];
}
// For a pooled estimate. alone: of the result, robustUndetermined or undetermined
const noPooledRobustSE = alone => alone ? "The SE cannot be determined: one cluster has nearly all the weight."
  : "The SE cannot be determined: the deviations of the studies from the pooled estimate are 0, or cancel out within each cluster.";
export const rveNote = rve => rve.error ? "" : !isFinite(rve.se) ? noPooledRobustSE(rve.undetermined) : fewDf(rve.df) ? lowDf(["the RVE estimate"], rve.correction) : "";
// Why a test for bias has no cluster-robust p. r: result of eggerTest() or fatPetTest(); coef: "Intercept" or "Slope"
export const noRobustBiasTest = (r, coef) => r?.[`robust${coef}Undetermined`] ? "without one of the clusters, this coefficient could not be estimated, or only very poorly"
  : r?.clustersUsed && isNaN(r[`robust${coef}SE`]) && !noBiasTest(r) ? "the residuals cancel out within each cluster" : "";

// ---- The correction of the cluster-robust SEs ----
// Each result with a robust SE has its `correction`, "CR2" or "CR1": those of robustMeta(), metaRegression(), rvePooled(), eggerTest() and fatPetTest()
// df: what C − p is for this result
export const correctionName = (correction, df = "C − p") => correction === "CR1" ? `CR1 with ${df} df` : "CR2 with Satterthwaite df";
// Fewer than 4 df: then the t distribution is not a good approximation (Tipton, 2015). With 5 equal clusters the df are exactly 4, but for rounding errors
const fewDf = df => df < 4 - 1e-6;
// The df of a robust test: whole numbers with CR1. 3.97 is not shown as 4.0, nor 3.997 as 4.00, because the warning is for fewer than 4. A joint test can have a df near 0: not shown as 0.0
export const robustDf = (df, correction) => correction === "CR1" && isFinite(df) ? String(df) : fewDf(df) && fmt(df, 1) === "4.0" ? fmt(Math.min(df, 3.99), 2) : df < 0.05 ? fmtEst(df) : fmt(df, 1);
// t with its df, of a robust test; without the df if there is no test
export const robustT = (df, correction) => `<em>t</em>${isFinite(df) ? `(${robustDf(df, correction)})` : ""}`;
// The clusters and the correction, of the pooled result or a regression
export const clusterNote = (r, df) => `Cluster-robust SEs: ${correctionName(r.correction, df)}; C = ${r.clustersUsed} cluster${r.clustersUsed === 1 ? "" : "s"}${r.allSingletons ? "; all singletons (HC-robust)" : ""}.`;
// The warning for fewer than 4 df. names: the tests or coefficients with so few; what: what they give; clusters: what the clusters are called
const lowDf = (names, correction, what = "The cluster-robust test", gives = ["p-value", "confidence interval"], clusters = "clusters") => {
  const many = names.length > 1, s = many ? "s" : "";
  return !names.length ? "" : `${what}${s} of ${listed(names)} ${many ? "have" : "has"} fewer than 4 df: ${many ? "their" : "its"} ${gives.map(g => g + s).join(" and ")} cannot be trusted. ${
    correction === "CR1" ? `There are too few ${clusters}.` : `There are too few ${clusters}, or a few of them decide the result.`}`;
};
// The coefficients of a regression with fewer than 4 df, of those that have a robust test
export const lowDfNote = reg => reg.isClustered ? lowDf(reg.colNames.filter((_, j) => fewDf(reg.robustDf[j]) && isFinite(reg.robustP[j])).map(termLabel), reg.correction) : "";

// ---- The cluster-robust tests of a meta-regression: of all moderators (reg.robustQM), of each one (modTests[].robust) and of a contrast (testContrast().robust) ----
// reg.robustQM is null if there are none. Why one of them has no result, by the reason of robustTest() in robust.js. what: the coefficients that it tests
const NO_ROBUST_TEST = {
  undetermined: what => `without one of the clusters, ${what} could not be estimated, or only very poorly`,
  no_variance: (what, correction) => `the cluster-robust variance of ${what} is 0, because its studies have no residuals${correction === "CR1" ? ", or because there are too few clusters" : ""}`,
  few_clusters: () => "there are too few clusters, or they are too unequal, for a test of so many coefficients at once",
  no_coefficients: () => "there is no coefficient to test",
  rounding: () => "it cannot be calculated accurately, because of rounding errors",
};
const tested = df1 => df1 > 1 ? "some combination of the coefficients" : "the coefficient";
const hasRobustResult = reg => !!reg.robustQM && [reg.robustQM, ...reg.modTests.map(t => t.robust)].some(t => isFinite(t.p));
// Below the ordinary QM. showP: how to write p
export function robustQMText(reg, showP = fmtP_APA) {
  const r = reg.robustQM;
  if (!r || reg.p < 2) return "";
  return r.reason ? `Robust <em>Q</em>M: — (no test: ${NO_ROBUST_TEST[r.reason](tested(r.df1), reg.correction)}).`
    : `Robust <em>Q</em>M <em>F</em>(${r.df1}, ${robustDf(r.df2, reg.correction)}) = ${fmt(r.F)}, <em>p</em> ${showP(r.p)}.`;
}
// Has the regression a result of the HTZ test? Then its paper is named, and cited
export const hasHTZ = reg => reg.correction === "CR2" && hasRobustResult(reg);
// What the robust tests are, and which tests ignore the clusters
export function robustTestsNote(reg) {
  if (!reg.robustQM) return "";
  const columns = showsTermTests(reg.modTests), names = columns ? "Robust QM and Rob. F" : "Robust QM";
  const method = !hasRobustResult(reg) ? ""
    : reg.correction === "CR1" ? `${names}: F = Wald statistic with the cluster-robust SEs, divided by the number of coefficients tested; C − p denominator df.`
    : `${names}: HTZ test with the cluster-robust SEs (Tipton & Pustejovsky, 2015).`;
  const ignore = reg.p < 2 ? "The ordinary tests" : columns && hasRegressionLrt(reg) ? "The ordinary QM, the ordinary tests and the LRT" : "The ordinary QM and the ordinary tests";
  return [method, `${ignore} ignore the clusters.`].filter(Boolean).join(" ");
}
// The adjusted p-values of the robust tests per moderator, or null. A term without a test does not count. method: "bonferroni", "holm" or "none"
export const robustAdjusted = (reg, method = "none") => reg.robustQM && method !== "none" && reg.modTests.length > 1 ? adjustPvals(reg.modTests.map(t => t.robust.p), method) : null;
// Below the table of the tests per moderator. A row without a test says itself why
export function robustTermsNote(reg) {
  if (!reg.robustQM) return "";
  const why = new Map();
  for (const t of reg.modTests) if (t.QMdf > 0 && t.robust.reason) {
    const reason = NO_ROBUST_TEST[t.robust.reason](tested(t.QMdf), reg.correction);
    why.set(reason, [...why.get(reason) ?? [], t.name]);
  }
  return ["Rob. df = denominator df of Rob. F.", ...[...why].map(([reason, names]) => `— = no robust test of ${listed(names)}: ${reason}.`)].join(" ");
}
// How many tests a correction for several tests counts. m: written before the number
export function adjustNote(reg, label, withRobust, m = "") {
  const n = termTestCount(reg), robust = withRobust && reg.robustQM ? reg.modTests.filter(t => isFinite(t.robust.p)).length : 0;
  return `${label} correction applied across ${m}${n} moderator test${n === 1 ? "" : "s"}${robust && robust !== n ? `, and across ${robust} robust test${robust === 1 ? "" : "s"}` : ""}.`;
}
// At a custom contrast, on screen only. robust: of testContrast(). The note below the table, and the warning for fewer than 4 df
export const robustContrastText = (robust, correction) => ({
  note: `Robust = with the cluster-robust SE, ${correctionName(correction)}.`
    + (robust.reason ? ` — = no robust test: ${NO_ROBUST_TEST[robust.reason]("this combination of the coefficients", correction)}.` : ""),
  warning: fewDf(robust.df) && isFinite(robust.p) ? lowDf(["this contrast"], correction) : "",
});
// The same for the tests for bias. The names of the tests are those of the tables
const BIAS_TESTS = [["Egger’s test", "egger", "Intercept"], ["FAT", "fatpet", "Slope"], ["PET", "fatpet", "Intercept"]];
export const biasCorrectionNote = args => {
  const tests = [args.egger, args.fatpet], r = tests.find(x => x?.clustersUsed);
  return r ? `Cluster-robust versions of Egger’s test, FAT and PET: ${correctionName(r.correction, "C − 2")}.`
    : tests.some(x => x?.robustError) ? "No cluster-robust versions of Egger’s test, FAT and PET: they need at least 3 clusters." : "";
};
export const biasLowDfNote = args => lowDf(BIAS_TESTS.filter(([, key, coef]) => fewDf(args[key]?.[`robust${coef}Df`]) && isFinite(args[key][`robust${coef}P`])).map(([name]) => name),
  (args.egger ?? args.fatpet)?.correction, "The cluster-robust version", ["p-value"]);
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
export const noBeggTest = r => isFinite(r?.p) ? "" : r?.same ? `the same ${r.same} in all studies` : "k < 3";
export const CLES_ROUGH = "only rough: the formula is for two independent groups";
export const noWaapTest = r => isFinite(r?.p) ? "" : !(r?.k > 1) ? "one study"
  : r.fallback || r.kAdequate === r.k ? "the effects do not differ" : `the effects of the ${r.kAdequate} studies with enough power do not differ`;

const anyCluster = studies => studies.some(s => !s.filled && s.cluster?.trim());

// Why there is no cluster-robust interval although clusters were entered, or why it cannot be trusted; null if neither, or no clusters.
// what: what `m` is the result of, for a GLMM: clusterProblem(reg, studies, "regression")
export function clusterProblem(m, studies, what = "pooled result") {
  if (!anyCluster(studies)) return null;
  if (m.isMH || m.isPeto) return { severity: "info", text: "The pooled result does not use the clusters: M-H and Peto have no cluster-robust SE." };
  if (m.isGLMM) return { severity: "info", text: `The ${what} does not use the clusters: a GLMM has no cluster-robust SE.` };
  return m.robustError ? { severity: "warn", text: `Cluster-robust SE: ${m.robustError}` }
    : m.isClustered && isNaN(m.robustSE) ? { severity: "warn", text: `Cluster-robust SE: ${noPooledRobustSE(m.robustUndetermined)}` }
    : m.isClustered && fewDf(m.robustDf) ? { severity: "warn", text: lowDf(["the pooled effect"], m.correction) } : null;
}

// How the groups were pooled, where it differs from the main analysis. Below the subgroup table and the orchard plot
const subgroupNotes = ({ subgroup, m, studies = [] }) => [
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

// Why trim-and-fill has no result, on screen and in both reports; "" if it has one. tfReason: convergence.reason of trimFill()
const TRIM_FILL_REASONS = {
  few_studies:      "it needs at least 3 studies",
  no_fit:           "the pooled estimate could not be calculated",
  max_iters:        "its number of missing studies, k₀, keeps changing and does not settle",
  q0_disc_negative: "the formula of Q0 needs the square root of a negative number",
  r0_one_side:      "R0 needs effects on both sides of the centre, and one side has none",
};
export const trimFillProblem = ({ useTF, tfReason, tfEstimator }) => !useTF || !tfReason ? ""
  : `Trim-and-fill with the ${tfEstimator} estimator has no result for these data: ${TRIM_FILL_REASONS[tfReason]}.`;

// Trim-and-fill setting and number of imputed studies, or why there is no result
const trimFillText = args => !args.useTF ? "OFF"
  : trimFillProblem(args) || `ON (${args.tfEstimator ? `${args.tfEstimator} estimator, ` : ""}${args.tf?.length ?? 0} filled)`;

// ---- Means and SDs that a study does not report ----
// study.converted (collectStudies() in ui-table.js): one entry for each group with a mean or SD that was not typed. No study with one: no note, no
// table and no line. "Estimated" is only what comes from the median, quartiles or range, also the median itself, taken as the mean if only the width of the
// IQR is known beside it (meanFrom "median"); what comes from an SE or CI is exact
const isEstimated = c => isEstimate(c.meanFrom) || isEstimate(c.sdFrom), isCalculated = c => [c.meanFrom, c.sdFrom].some(from => from === "se" || from === "ci");
const wereConverted = studies => studies.filter(s => !s.filled && s.converted?.length);        // trim-and-fill copies the studies
// Only what the effect type uses counts, for all but the table: a value that is asked for but not used (notUsed in profiles.js) changes no result
const groupOf = (c, profile) => profile.groups.find(g => g.key === c.key);
const inUse = (study, profile) => (study.converted ?? []).map(c => ({ ...c, ...(groupOf(c, profile).notUsed === "sd" && { sdFrom: null }) }));
export const hasEstimates = (study, profile) => inUse(study, profile).some(isEstimated);
const hasMeans = profile => profile.groups.some(g => g.mean);                                  // not VR
// The forest plot puts this mark after the name of such a study, says below the plot what it means, and says so in the name of its point
export const ESTIMATE_MARK = " †";
// studies: those with the mark in the plot (of the page)
export const forestEstimateNote = (profile, studies) => `† ${hasMeans(profile) ? "Mean or SD" : "SD"} ${SOURCES.quantiles}${
  studies.some(s => inUse(s, profile).some(c => c.meanFrom === "median")) ? ", or the median taken as the mean, assuming symmetry" : ""}`;
export const estimatedPointName = profile => `${hasMeans(profile) ? "mean or SD" : "SD"} estimated`;

// A group of a study in a note: the study, with the name of the group if it has one, and what else is said of it
const groupInNote = ({ study, c }, ...more) => { const all = [c.name, ...more].filter(Boolean); return study.label + (all.length ? ` (${all.join("; ")})` : ""); };

// Which studies have such values, and what that means for them. null, or { severity, text }: a warning only if something is estimated
export function conversionNote({ studies, profile }) {
  const named = test => wereConverted(studies).filter(s => inUse(s, profile).some(test)).map(s => s.label);
  const estimated = named(isEstimated), skewed = named(c => isEstimated(c) && c.skew?.significant), calculated = named(isCalculated);
  // The groups, not only the studies, with only the width of the IQR, which gives no test: the other group of such a study may have a test
  const medians = wereConverted(studies).flatMap(study => inUse(study, profile).filter(c => c.meanFrom === "median").map(c => groupInNote({ study, c })));
  if (!estimated.length && !calculated.length) return null;
  const what = hasMeans(profile) ? "Means or SDs" : "SDs";
  return { severity: estimated.length ? "warn" : "info", text: [
    estimated.length > 0 && `${what} ${SOURCES.quantiles}: ${listed(estimated)}. ${estimated.length > 1 ? "The variances of these studies do" : "The variance of this study does"} not include the uncertainty of the estimates, so ${estimated.length > 1 ? "they are" : "it is"} usually too small.${profile.comparesSDs ? " With this effect type, which compares SDs, the true variance can be several times as large." : ""}`,
    medians.length > 0 && `Median taken as the mean, which assumes symmetric data, and skewness could not be tested: ${listed(medians)}.`,
    skewed.length > 0 && `Estimated although the skewness test is significant, so the result can be far off: ${listed(skewed)}.`,
    calculated.length > 0 && `${what} ${SOURCES.se} or CI, which is exact: ${listed(calculated)}.`,
  ].filter(Boolean).join(" ") };
}

// The pooled result without the studies that have estimated values: [label, value], or null. args.withoutEstimated: see analysis-headless.js
export function withoutEstimatedRow({ withoutEstimated: rest, profile, studies, ciLevel = "95" }) {
  if (!rest) return null;
  const { m, k, kAll } = rest;
  return ["RE without the studies with estimated values", !m ? `— (${k ? "only 1 study is" : "no studies are"} left)`
    : [`${fmtEst(profile.transform(m.RE))}, ${seName(profile)} = ${fmtEst(m.seRE)}, ${ciLevel}% CI ${fmtInterval(profile.transform(m.ciLow), profile.transform(m.ciHigh))}`,
      `τ² = ${fmtEst(m.tau2Boundary ? 0 : m.tau2)}`, `k = ${k} of ${kAll}`, anyCluster(studies) && "not cluster-robust", convergenceBadge(m.convergence)?.text, noSpreadNote(m)].filter(Boolean).join("  ·  ")];
}

// The paper of an SD from quantiles: the one for all five values also if the width of the IQR takes the place of q1 and q3
const sdWork = c => "min" in c.values && ("q1" in c.values || "iqr" in c.values) ? "SHI_SD" : "WAN";

// The papers whose methods gave the values, by their keys in citations.js. Log-normal data: the methods for normal data are used on the logarithms
// (Shi, Tong et al., 2020, section 2), and both the mean and the SD that come back depend on the mean and the SD of the logarithms
// excluded: a study that is left out because of the test is named in the reports, with that reason
export function conversionWorks({ studies, profile, excluded = [] }) {
  const works = new Set(excluded.some(e => e.skewed) ? ["SHI_TEST"] : []);
  for (const c of wereConverted(studies).flatMap(s => inUse(s, profile)).filter(isEstimated)) {
    const log = c.dist === "lognormal";
    if (log || c.meanFrom === "quantiles") works.add("LUO");
    if (log || c.sdFrom === "quantiles") works.add(sdWork(c));
    if (log) works.add("SHI_LOG");
    if (c.skew) works.add("SHI_TEST");
  }
  return works;
}

// What the studies report, and the means and SDs that are used. null if every mean and SD was typed
export function conversionData({ studies, profile }) {
  const found = wereConverted(studies).flatMap(study => study.converted.map(c => ({ study, c, group: groupOf(c, profile) })));
  if (!found.length) return null;
  const withMean = hasMeans(profile), withGroup = found.some(({ c }) => c.name), Means = withMean ? "Means and SDs" : "SDs";

  // A width beside a median is written as studies do: "median 12 (IQR 5)"
  const values = ({ lo, hi, level, ...rest }) => [
    ...Object.keys(SUMMARY_FIELDS).filter(key => key in rest && !(key === "iqr" && "med" in rest))
      .map(key => `${SUMMARY_FIELDS[key]} ${fmtReported(rest[key])}${key === "med" && "iqr" in rest ? ` (IQR ${fmtReported(rest.iqr)})` : ""}`),
    lo !== undefined && `${level}% CI ${fmtInterval(lo, hi, fmtReported)}`,
  ].filter(Boolean).join(", ");
  const meanIs = from => from === "median" ? "Median taken as the mean, assuming symmetric data" : `Mean ${SOURCES[from]}`;
  const method = c => (!withMean ? `SD ${SOURCES[c.sdFrom]}` : c.meanFrom === c.sdFrom ? `Mean and SD ${SOURCES[c.sdFrom]}` : `${meanIs(c.meanFrom)}; SD ${SOURCES[c.sdFrom]}`)
    + (isEstimated(c) && c.dist === "lognormal" ? ", assuming log-normal data" : "");
  const rows = found.map(({ study, c, group }) => [
    study.label, ...(withGroup ? [c.name] : []), values(c.values), fmtCount(study[group.n]),
    ...(withMean ? [fmtEst(study[group.mean], study[group.sd])] : []), fmtSE(study[group.sd]), method(c),
  ]);

  // The note: how the values were found, and the skewness test of each group with estimates
  const works = conversionWorks({ studies, profile }), estimated = wereConverted(studies).flatMap(study => inUse(study, profile).map(c => ({ study, c }))).filter(({ c }) => isEstimated(c));
  const significant = estimated.filter(({ c }) => c.skew?.significant), others = estimated.filter(({ c }) => c.skew && !c.skew.significant), untested = estimated.filter(({ c }) => !c.skew);
  // The table also shows an estimated SD that is not used. Its own test can be significant, so "not significant" then says for which groups
  const unusedTest = found.some(({ study, c }) => c.skew && isEstimated(c) && !estimated.some(f => f.study === study && f.c.key === c.key));
  const from = (key, source) => found.some(({ c }) => c[key] === source);
  // With log-normal data a mean needs the SD of the logarithms, and an SD their mean, also if only one of the two is estimated
  const ofWhat = (what, key) => estimated.some(({ c }) => c[key] === "quantiles") ? what : `${what} of the logarithms`, mean = ofWhat("mean", "meanFrom"), sd = ofWhat("SD", "sdFrom");
  // What the SDs of a paper come from: the quartiles, the width of the IQR in their place, or both over the studies. Beside q1 and q3 a width is not used
  const widths = work => {
    const values = estimated.filter(({ c }) => (c.dist === "lognormal" || c.sdFrom === "quantiles") && sdWork(c) === work).map(({ c }) => c.values);
    const inPlace = v => "iqr" in v && !("q1" in v);
    return { some: values.some(inPlace), all: values.every(inPlace) };
  };
  const wan = widths("WAN"), shi = widths("SHI_SD");
  const wanFrom = !wan.some ? "the quartiles or the range" : wan.all ? "the width of the IQR" : "the quartiles, the range or the width of the IQR";
  const shiFrom = !shi.some ? "the quartiles and the range" : shi.all ? "the width of the IQR and the range" : "the quartiles or the width of the IQR, and the range";
  const by = [works.has("LUO") && `Luo et al. (2018) for the ${mean}`, works.has("WAN") && `Wan et al. (2014) for the ${sd} from ${wanFrom}`,
    works.has("SHI_SD") && `Shi, Luo et al. (2020) for the ${sd} from ${shiFrom}`].filter(Boolean);
  const byCI = [from("meanFrom", "ci") && "mean = its middle", from("sdFrom", "ci") && "SD = √n × (upper limit − lower limit) / (2 × t), where t has n − 1 df"].filter(Boolean);
  const notUsed = found.find(({ c, group }) => group.notUsed === "sd" && c.sdFrom !== "reported");
  const NOT_SHOWN = "which does not show that the assumed distribution is right";
  const note = [
    by.length > 0 && `Methods of the estimates: ${listed(by)}${works.has("SHI_LOG") ? "; for log-normal data, these methods with the logarithms, transformed back as in Shi, Tong et al. (2020)" : ""}.`,
    works.has("SHI_TEST") && `Skewness test (Shi et al., 2023)${works.has("SHI_LOG") ? ", for log-normal data of the logarithms" : ""}: ${[
      significant.length > 0 && `significant for ${listed(significant.map(f => groupInNote(f, `value ${fmt(f.c.skew.t)}, critical value ${fmt(f.c.skew.crit)}`)))}, estimated anyway`,
      others.length > 0 && `not significant${unusedTest ? ` for ${listed(others.map(f => groupInNote(f)))}` : significant.length ? " for the others" : ""}, ${NOT_SHOWN}`].filter(Boolean).join("; ")}.`,
    untested.length > 0 && `Not tested for skewness, because the reported values give no test: ${listed(untested.map(f => groupInNote(f)))}.`,
    from("sdFrom", "se") && "SD from an SE = SE × √n.",
    byCI.length > 0 && `From a CI: ${byCI.join(", ")}.`,
    notUsed && `This effect type does not use the ${notUsed.c.name} SD, so how it was found changes no result.`,
  ].filter(Boolean).join(" ");

  return { title: `${Means} Not Reported`, subtitle: `${Means} That the Studies Do Not Report, and the Values That They Do`,
    headers: ["Study", ...(withGroup ? ["Group"] : []), "Reported values", "n", ...(withMean ? ["Mean"] : []), "SD", "Method"], rows, note };
}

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

// The p-value of Q, a chi-square test with m.df degrees of freedom
export const qPvalue = m => m.df > 0 ? 1 - chiSquareCDF(m.Q, m.df) : NaN;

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
  const methodLabel  = poolingLabel(m, method);
  const ciLabel      = ciMethodName(ciMethod);

  const settings = `Effect type: ${profile.label}  ·  Pooling: ${methodLabel}  ·  CI method: ${ciLabel}  ·  k = ${pooledK(m, studies)}${m.kLeftOut > 0 ? ` (${m.kLeftOut} left out)` : ""}${tf.length > 0 ? ` + ${tf.length} imputed (trim & fill)` : ""}`;

  // The same on the scale of the analysis, where the effect is transformed
  const scale = profile.isLog ? "log scale" : profile.analysisScaleLabel;
  const onScale = (est, lo, hi) => scale ? `  ·  ${scale}: ${est === null ? "" : fmtEst(est) + " "}${fmtInterval(lo, hi)}` : "";

  const rows = [
    [profile.label + " — Fixed Effect (FE)", `${fmtEst(FE_disp)}, ${seName(profile)} = ${fmtEst(m.seFE)}, ${widthCiLabel} ${fmtInterval(feCi.lb, feCi.ub)}${onScale(m.FE, m.FE - feZ * m.seFE, m.FE + feZ * m.seFE)}`],
    ...(!isMHorPeto ? [[profile.label + " — Random Effects (RE)", `${fmtEst(RE_disp)}, ${seName(profile)} = ${fmtEst(m.seRE)}, ${widthCiLabel} ${fmtInterval(ci.lb, ci.ub)}${onScale(m.RE, m.ciLow, m.ciHigh)}`]] : []),
    ...(isMHorPeto  ? [[widthCiLabel, `${fmtInterval(ci.lb, ci.ub)}  ·  ${seName(profile)} = ${fmtEst(m.seFE)}`]] : []),
    ...(cles        ? [["CLES (RE)", `${fmtEst(cles.estimate)} ${fmtInterval(cles.ci[0], cles.ci[1])}${cles.rough ? ` (${CLES_ROUGH})` : ""}`]] : []),
    ...(RE_adj !== null ? [["RE (trim-and-fill adjusted)",
      `${fmtEst(RE_adj)}, ${seName(profile)} = ${fmtEst(mAdjusted.seRE)}, ${widthCiLabel} ${fmtInterval(profile.transform(mAdjusted.ciLow), profile.transform(mAdjusted.ciHigh))}  ·  τ² = ${fmtEst(mAdjusted.tau2)}`
      + (anyCluster(studies) ? "  ·  not cluster-robust" : "")]] : []),
    ...(args.withoutEstimated ? [withoutEstimatedRow(args)] : []),
    ...(!isMHorPeto ? [[`${ciLevel}% Prediction interval (PI)`, isFinite(m.predLow) ? fmtInterval(pred.lb, pred.ub) + onScale(null, m.predLow, m.predHigh) : "— (k < 3)"]] : []),
    ...(!isMHorPeto ? [["τ²", `${m.tau2Boundary ? `${fmtEst(0)} (boundary)` : fmtEst(m.tau2)}, ${widthCiLabel} ${fmtInterval(m.tauCI?.[0], m.tauCI?.[1])}`]] : []),
    ["<em>I</em>²", `${fmtPct(m.I2)}, ${widthCiLabel} ${fmtInterval(m.I2CI?.[0], m.I2CI?.[1], fmtPct)}`],
    ["<em>H</em>²", `${fmtEst(h2(m.I2))}, ${widthCiLabel} ${fmtInterval(m.H2CI?.[0], m.H2CI?.[1])}`],
    [`<em>Q</em>(${m.df})`, `${fmt(m.Q)}, <em>p</em> ${fmtP_APA(qPvalue(m))}`],
    ...(m.dist ? [[m.dist === "t" ? `<em>t</em>(${m.df})-statistic` : `${m.dist}-statistic`, `${fmt(m.stat)}, <em>p</em> ${fmtP_APA(m.pval)}`]] : []),
    ...(m.isClustered ? [[
      `Robust ${widthCiLabel} (C = ${m.clustersUsed} clusters)`,
      `${fmtInterval(profile.transform(m.robustCiLow), profile.transform(m.robustCiHigh))}  ·  ${seName(profile)} = ${fmtEst(m.robustSE)}  ·  ${robustT(m.robustDf, m.correction)} = ${fmt(m.robustStat)}, <em>p</em> ${fmtP_APA(m.robustPval)}${m.allSingletons ? "  ·  all singletons (HC-robust)" : ""}`,
    ]] : []),
  ];

  const note = isMHorPeto
    ? `Fixed-effect pooling (${methodLabel}) — RE estimate, τ², and prediction interval not applicable. FE = fixed effect; CI = confidence interval.`
    : `FE = fixed effect${m.isGLMM ? " (the same model with τ² = 0)" : ""}; RE = random effects; CI = confidence interval; PI = prediction interval${isFinite(m.predLow) ? ` (Higgins et al., 2009, with ${ciMethod === "normal" ? "the normal distribution" : "t(k − 1)"} instead of t(k − 2))` : ""}.${cles ? ` CLES = common language effect size = Φ(g/√2)${cles.rough ? "" : "; probability that a randomly drawn score from group 1 exceeds group 2"} (McGraw & Wong, 1992).` : ""}${sentence(noSpreadNote(m))}${m.isClustered ? ` Robust CI = CI with a cluster-robust (sandwich) SE, ${correctionName(m.correction, "C − 1")}.` : ""}${m.isGLMM ? sentence(GLMM_NOTE) + (rows.some(([, v]) => v.includes("∞")) ? " ∞ = no limit on that side." : "") + sentence(leftOutNote(m)) : ""}`;

  return {
    settings,
    rows:     noResult(m) ? rows.map(([label]) => [label, "—"]) : rows,
    subtitle: `Summary of Meta-Analysis Results (${profile.label})`,
    headers:  ["Statistic", "Value"],
    note,
    reRowIdx:    !isMHorPeto ? 1 : -1,
    convergence: convergenceBadge(m.convergence),
    cluster:     clusterProblem(m, studies),
    conversion:  conversionNote(args),
    missingR:    args.missingCorrelation ? { severity: "warn", text: MISSING_R_NOTE } : null,
  };
}

// ---------------------------------------------------------------------------
// Publication bias
// ---------------------------------------------------------------------------

// Which subsets a GOSH plot shows. r: the result of goshCompute()
const goshSampleLine = ({ count, k, sampled }) => sampled
  ? `Random sample of ${count.toLocaleString()} subsets (of ${(Math.pow(2, k) - 1).toLocaleString()} possible).`
  : `All ${count.toLocaleString()} non-empty subsets enumerated exactly.`;

// Why there is no Orwin fail-safe N. problem: of the threshold field
export const orwinNotCalculated = problem => `Fail-safe N (Orwin): not calculated. ${problem}`;

export function pubBiasData(args) {
  const { egger, begg, fatpet, petpeese, fsn, tes, waap, harbord, peters, deeks, ruecker, rueckerTau2, hc,
          profile, fsnTrivial = 0.1, ciLevel = "95" } = args;

  // "estimate, SE = …, 95% CI [lo, hi]" of a regression coefficient, with t critical values as on screen
  const alpha = 1 - ciLevel / 100;
  const withCI = (est, se, df, back = x => x, seLabel = "SE") => {
    if (!isFinite(est)) return null;
    if (!isFinite(se) || !(df > 0)) return fmtEst(back(est), se);
    const half = tCritical(df, alpha) * se;
    return `${fmtEst(back(est), se)}, ${seLabel} = ${fmtSE(se)}, ${ciLevel}% CI ${fmtInterval(back(est - half), back(est + half), fmtBy(se))}`;
  };
  const why = (text, reason) => reason ? `${text ?? "—"} (${reason})` : text;
  const effect = r => withCI(r?.intercept, r?.interceptSE, r?.df, profile.transform, seName(profile));
  const robust = (name, r, coef, seLabel = "SE") => r?.clustersUsed
    ? [[`${name}, cluster-robust (C = ${r.clustersUsed})`, why(`${seLabel} = ${fmtSE(r[`robust${coef}SE`])}${isFinite(r[`robust${coef}Z`]) ? `, ${robustT(r[`robust${coef}Df`], r.correction)} = ${fmt(r[`robust${coef}Z`])}` : ""}`, noRobustBiasTest(r, coef)), fmtP(r[`robust${coef}P`])]] : [];

  const rows = [
    ["Egger’s test (intercept)", why(withCI(egger?.intercept, egger?.se, egger?.df), noBiasTest(egger)), fmtP(egger?.p)],
    ...robust("Egger’s test", egger, "Intercept"),
    ["Begg’s test (rank correlation τ)", why(isFinite(begg?.tau) ? fmt(begg.tau) : null, noBeggTest(begg)), fmtP(begg?.p)],
    ["FAT — β₁ (bias)", why(isFinite(fatpet?.slope) ? `${fmtEst(fatpet.slope, fatpet.slopeSE)}, SE = ${fmtSE(fatpet.slopeSE)}` : null, noBiasTest(fatpet)), fmtP(fatpet?.slopeP)],
    ...robust("FAT", fatpet, "Slope"),
    ["PET — effect at SE → 0", why(effect(fatpet), noBiasTest(fatpet)), fmtP(fatpet?.interceptP)],
    ...robust("PET", fatpet, "Intercept", seName(profile)),
    isFinite(petpeese?.peese?.intercept)
      ? [`PEESE — effect at vᵢ → 0${petpeese.usePeese ? " ✓" : ""}`,
         why(effect(petpeese.peese), noBiasTest(petpeese.peese)),
         fmtP(petpeese.peese.interceptP)]
      : ["PEESE", why(null, noBiasTest(petpeese?.peese)), "—"],
    ...([
      ["Harbord", "intercept", harbord],
      ["Peters",  "slope",     peters],
      ["Deeks",   "slope",     deeks],
      ["Rücker, AS-Egger", "intercept", ruecker],
      ["Rücker with τ², AS-Thompson", "slope", rueckerTau2],
    ].map(([name, coef, r]) => [`${name} (${coef})`, why(isFinite(r?.[coef]) ? fmtEst(r[coef], r[coef + "SE"]) : null, noBiasTest(r)), fmtP(r?.[coef + "P"])])),
    tes && isFinite(tes.p)
      ? ["TES (exact test)", `O = ${tes.O}, E = ${fmt(tes.E)}`, fmtP(tes.p)]
      : ["TES (test of excess significance)", `— (${args.m?.isMH || args.m?.isPeto ? "not available for Mantel-Haenszel or Peto" : "k < 2"})`, "—"],
    waap && isFinite(waap.estimate)
      ? [`WAAP-WLS (k<sub>adequate</sub> = ${waap.kAdequate} of ${waap.k}${waap.fallback ? "; fewer than 2, so all studies used" : ""})`,
         why(`${fmtEst(profile.transform(waap.estimate))}, ${seName(profile)} = ${fmtEst(waap.se)}, ${ciLevel}% CI ${fmtInterval(profile.transform(waap.ci[0]), profile.transform(waap.ci[1]))}`, noWaapTest(waap)),
         fmtP(waap.p)]
      : ["WAAP-WLS", "—", "—"],
    hc && !hc.error
      ? ["Henmi-Copas CI",
         `${fmtEst(profile.transform(hc.beta))}, ${seName(profile)} = ${fmtEst(hc.se)}, ${ciLevel}% CI ${fmtInterval(profile.transform(hc.ci[0]), profile.transform(hc.ci[1]))}`,
         "—"]
      : ["Henmi-Copas CI", `— (${hc?.error ?? "k < 3"})`, "—"],
    hc && !hc.error && isFinite(hc.tau2)
      ? ["Henmi-Copas τ² (DL)", fmtEst(hc.tau2), "—"]
      : null,
  ].filter(Boolean);

  const orwin = fmtCount(fsn?.orwin);
  const fsnLine = [
    `Fail-safe N (Rosenthal): ${fmtCount(fsn?.rosenthal)}`,
    args.orwinProblem ? orwinNotCalculated(args.orwinProblem) : `Fail-safe N (Orwin, trivial = ${fsnTrivial}): ${orwin}`,
  ].join("  ·  ");

  const note = `FAT = funnel asymmetry test; PET = precision-effect test; PEESE = precision-effect estimate with standard error${isFinite(fatpet?.slopeP) ? " (Stanley & Doucouliagos, 2014)" : ""}; ✓ = PEESE preferred (PET one-sided p < .10). `
    + "Harbord, Peters, Deeks, and Rücker are variants of the Egger test for 2×2 tables; Peters and Deeks regress on a function of sample size, so there the slope measures bias; "
    + "Rücker with τ² allows for effects that vary between studies, and its slope corresponds to the intercept of AS-Egger; "
    + "TES = test of excess significance; O and E = observed and expected number of significant studies, E from the fixed-effect estimate and τ², one-sided <em>p</em>; "
    + "WAAP-WLS = weighted average of the studies with enough power (at least 80%), by unrestricted weighted least squares; "
    + "Henmi-Copas = CI around the fixed-effect estimate with the τ² of DerSimonian-Laird (DL), less sensitive to publication bias than the usual random-effects CI, but not corrected for it. "
    + "— = no value; where a test cannot be done, the column before <em>p</em> says why."
    + sentence(biasCorrectionNote(args)) + sentence(biasLowDfNote(args)) + sentence(pubBiasIvNote(args.ivMethod));

  return { headers: ["Test", "Statistic", "<em>p</em>"], rows, note, lines: [fsnLine, `Trim & Fill: ${trimFillText(args)}`] };
}

// ---------------------------------------------------------------------------
// P-curve
// ---------------------------------------------------------------------------

export const P_CURVE_VERDICT = { "evidential": "Evidential value", "no-evidential": "No evidential value", "inconclusive": "Inconclusive" };

// Why the p-curve and p-uniform have no result, on screen and in both reports; "" if they have one
const isThere = k => k === 0 ? "there are none" : k === 1 ? "there is 1" : `there are ${k}`;
export const pCurveProblem = pcurve => !pcurve || pcurve.k >= 3 ? ""
  : `Insufficient data: p-curve needs at least 3 significant results (p < .05), and ${isThere(pcurve.k)}.`;
export const pUniformProblem = r => !r || (r.k >= 3 && isFinite(r.estimate)) ? ""
  : r.k === 0 && r.kOpposite > 0 ? "P-uniform is not available: every significant result has the opposite sign to the fixed-effect estimate."
  : r.k >= 3 ? "P-uniform has no estimate for these data: it could not be calculated."
  : `Insufficient data: p-uniform needs at least 3 significant results (p < .05) in the direction of the fixed-effect estimate, and ${isThere(r.k)}.`;

export function pCurveData(pcurve) {
  if (!pcurve) return null;
  if (pCurveProblem(pcurve)) return { problem: pCurveProblem(pcurve) };

  const rows = [
    ["Right-skew test", fmt(pcurve.rightSkewZ), fmtP(pcurve.rightSkewP),
     fmt(pcurve.rightSkewHalfZ), fmtP(pcurve.rightSkewHalfP), fmtP(pcurve.rightSkewBinomP)],
    ["Flatness test",   fmt(pcurve.flatnessZ),  fmtP(pcurve.flatnessP),
     fmt(pcurve.flatnessHalfZ),  fmtP(pcurve.flatnessHalfP),  fmtP(pcurve.flatnessBinomP)],
  ];

  const verdict = P_CURVE_VERDICT[pcurve.verdict] ?? pcurve.verdict ?? "—";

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
  if (!puniform) return null;
  if (pUniformProblem(puniform)) return { problem: pUniformProblem(puniform) };
  const widthCiLabel = ciLevel + "% CI";

  const tr = v => isFinite(v) ? profile.transform(v) : NaN;

  const noteExtra = [
    puniform.biasDetected      ? "Bias detected (p < .05)." : "",
    puniform.significantEffect ? "Significant effect after correction (p < .05)." : "",
  ].filter(Boolean).join(" ");

  const rows = [
    [m.isGLMM ? "RE (GLMM, uncorrected)" : "RE (uncorrected)",
     fmtEst(tr(m.RE)),
     noResult(m) ? "—" : m.isGLMM ? fmtInterval(profile.transform(m.ciLow), profile.transform(m.ciHigh)) : fmtInterval(tr(m.ciLow), tr(m.ciHigh)),
     "—",
     "—"],
    [m.isGLMM ? "Fixed effect (inverse variance, uncorrected)" : "Fixed effect (uncorrected)",
     fmtEst(tr(puniform.fe)),
     fmtInterval(tr(puniform.feLow), tr(puniform.feHigh)),
     fmt(puniform.Z_bias),
     fmtP(puniform.p_bias)],
    ["P-uniform (bias-corrected)",
     fmtEst(tr(puniform.estimate)),
     fmtInterval(tr(puniform.ciLow), tr(puniform.ciHigh)),
     fmt(puniform.Z_sig),
     fmtP(puniform.p_sig)],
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

// Why the selection model has no result: too few studies, or cutpoints or weights that cannot be used; "" if it has one
export const selModelProblem = sel => !sel?.error ? ""
  : sel.error === "insufficient_k" ? `Insufficient studies: need at least ${sel.minK} (have ${sel.k}).` : sel.message;

// rows holds full rows (one cell per header) followed by summary rows [label, value], where the
// value spans the remaining columns.
export function selModelData(args) {
  const { sel, profile, selLabel, ciLevel = "95" } = args;
  if (!sel) return null;                            // not with a meta-regression
  const fn    = SEL_WEIGHT_FN[sel.weightFn];        // undefined for the step function
  const title = fn ? fn.title : "Step-Function Selection Model";
  if (selModelProblem(sel)) return { title, problem: selModelProblem(sel), severity: sel.error === "insufficient_k" ? "info" : "warn" };
  const isMLE = !sel.fixed;

  const fmtDisp = v => isFinite(v) ? fmtEst(profile.transform(v)) : "—";
  const est     = (v, se) => fmtEst(v) + (isFinite(se) ? ` ± ${fmtEst(se)}` : "");

  const muAdj   = fmtDisp(sel.mu);
  const muUnadj = fmtDisp(sel.RE_unsel);
  const [ciLo, ciHi] = sel.ci_mu.map(fmtDisp);

  const headers = fn ? ["Quantity", "Value"] : ["<em>p</em>-value interval", "Selection weight ω", "Studies"];
  const rows = !fn
    ? sel.cuts.map((c, j) => [
        `(${j === 0 ? "0" : sel.cuts[j - 1]}, ${c}]`,
        isMLE && (j === 0 || sel.referenceEmpty || !sel.nPerInterval[j]) ? `${fmtEst(sel.omega[j])} (fixed)` : est(sel.omega[j], sel.se_omega[j]),
        String(sel.nPerInterval[j]),
      ])
    : sel.weightFn === "beta"
      ? [["Shape <em>a</em>", est(sel.a, sel.se_a)], ["Shape <em>b</em>", est(sel.b, sel.se_b)]]
      : [["Selection parameter δ", est(sel.delta, sel.se_delta)]];
  rows.push(
    [`Adjusted μ̂ [${ciLevel}% CI]`, `${muAdj} [${ciLo}, ${ciHi}]  ·  unadjusted: ${muUnadj}`],
    ["Adjusted τ²", `${fmtVar(sel.tau2, sel.viTypical)}  ·  unadjusted: ${fmtEst(sel.tau2_unsel)}`],
  );
  if (isMLE && isFinite(sel.LRT)) rows.push(
    [`LRT (H₀: ${fn ? fn.h0 : "no selection"})`, sel.LRTdf === 0 ? "— (no weight is estimated, so there is nothing to test)" : `χ²(${sel.LRTdf}) = ${fmt(sel.LRT)}, <em>p</em> ${fmtP_APA(sel.LRTp)}`],
    ["Log-likelihood", `selection model: ${fmt(sel.logLikSel)}  ·  unadjusted: ${fmt(sel.logLikUnsel)}`],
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

  const direction = muAdj === muUnadj ? "equal to" : sel.mu > sel.RE_unsel ? "higher than" : "lower than";
  const interpNote = `Under ${isMLE ? "the estimated selection pattern" : `<em>${selLabel}</em> selection`} the adjusted estimate is ${muAdj} [${ciLo}, ${ciHi}], ${direction} the unadjusted RE estimate of ${muUnadj}.`
    + (isMLE && sel.LRTp < 0.05 ? ` The LRT is significant (<em>p</em> ${fmtP_APA(sel.LRTp)}): the model with selection fits these data better than the one without.` : "");

  return {
    title,
    interpNote,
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

// Differences between two estimates, judged by the size of the estimates: without study d, τ² and the pooled estimate
export const deltaTau2Text = d => fmtEst(d.deltaTau2, Math.max(d.tau2_loo, d.tau2_loo + d.deltaTau2));
export const deltaEstimateText = (est, full, se) => fmtSigned(est - full, Math.max(Math.abs(est), Math.abs(full), se));

export function influenceData(args) {
  const { influence, studies } = args;
  if (!influence || !influence.length) return null;
  const k = studies.filter(d => !d.filled).length;

  const rows = influence.map(d => [d.label, fmtEst(d.RE_loo), deltaTau2Text(d), ...[d.stdResidual, d.DFBETA, d.DFFITS, d.covRatio, d.hat, d.cookD].map(v => fmt(v)), influenceFlags(d)]);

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

// Effect, SE, CI, τ² and I² of one group, on screen and in the reports
export function subgroupCells(r, profile) {
  const single = r.k === 1, none = isNaN(r.y);       // none: no estimate, possible with a GLMM
  return [
    fmtEst(profile.transform(r.y)),
    single ? "—" : fmtEst(r.se),
    single || none ? "—" : fmtInterval(profile.transform(r.ci.lb), profile.transform(r.ci.ub)),
    single || none ? "—" : fmtEst(r.tau2),
    single || none ? "—" : fmtPct(r.I2),
  ];
}

export function subgroupData(args) {
  const { subgroup, profile, ciLevel = "95" } = args;
  if (!subgroup || subgroup.G < 2) return null;
  const widthCiLabel = ciLevel + "% CI";

  const rows = subgroup.groupNames.map(g => [g, String(subgroup.groups[g].k), ...subgroupCells(subgroup.groups[g], profile)]);

  return {
    subtitle: `Subgroup Analysis Results (${profile.label})`,
    headers:  ["Group", "<em>k</em>", "Effect size", seName(profile), widthCiLabel, "τ²", "<em>I</em>²"],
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
    : [shown !== "RE" ? "FE = fixed effect." : "", shown !== "FE" ? `RE = random effects. τ² estimated by ${m.isGLMM ? `ML in a GLMM (${GLMM_MODEL[m.type]} model)` : method}.` : ""].filter(Boolean).join(" ");
  // The limits of the studies and of the fixed effect are normal (z) limits, whatever CI method was chosen
  const limits = m.isMH || m.isPeto || shown === "RE" ? ciLabel : shown === "FE" ? "Normal (z)" : `RE: ${ciLabel}; FE: Normal (z)`;
  return `${model} Error bars = ${widthCiLabel} of each study (Normal (z)). Diamond = pooled estimate and its ${widthCiLabel} (${limits}).${shown !== "FE" ? sentence(arrowNote([m.ciLow, m.ciHigh])) : ""}${m.isGLMM ? sentence(GLMM_STUDY_NOTE) + sentence(leftOutNote(m)) : ""}`;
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
      withNote(`Each point = one non-empty subset of studies. x-axis: ${xAxis}.${gosh && !gosh.error ? sentence(goshSampleLine(gosh)) : ""} Fixed-effect model.`, inverseVarianceNote(args, ""))],
    robTraffic:  ["Risk-of-bias traffic-light plot", ""],
    robSummary:  ["Risk-of-bias summary plot", ""],
    bubble: moderator => [`Bubble plot of ${moderator || "meta-regression moderator"} against ${label}`,
      regressionBubbleNote(reg, args.ls)],
  };
}

export function studyTableData(args) {
  const { studies, m, profile, ciLevel = "95", excluded = [] } = args;
  const widthCiLabel = ciLevel + "% CI";
  const hasWeights = !m.isGLMM;
  const isRE       = !m.isMH && !m.isPeto;
  const showFEcol  = isRE && hasWeights;       // Mantel-Haenszel and Peto have one set of weights
  const weights   = studyWeights(studies, m);
  const weightsFE = studyWeights(studies, m, "FE");

  const zCrit = normalQuantile(0.5 + ciLevel / 200);

  const seLabel = seName(profile);

  const pooledEf = profile.transform(isRE ? m.RE : m.FE);
  const pooledLo = profile.transform(m.ciLow);
  const pooledHi = profile.transform(m.ciHigh);

  const headers = [`Study`, `Effect size (${profile.label})`, seLabel, widthCiLabel];
  if (hasWeights) headers.push(`${showFEcol ? "RE" : m.isMH ? "MH" : "Peto"} Weight`);
  if (showFEcol) headers.push("FE Weight");

  const rows = studies.map((d, i) => {
    const pct   = d.filled ? null : weights[i];
    const pctFE = d.filled ? null : weightsFE[i];
    const ef    = profile.transform(d.yi);
    const lo    = profile.transform(d.yi - zCrit * d.se);
    const hi    = profile.transform(d.yi + zCrit * d.se);
    const cells = [d.label, fmtEst(ef), fmtEst(d.se), fmtInterval(lo, hi)];
    if (hasWeights) cells.push(fmtWeight(pct));
    if (showFEcol) cells.push(fmtWeight(pctFE));
    return cells;
  });

  const pooledRow = [`Pooled (${m.isMH ? "MH" : m.isPeto ? "Peto" : m.isGLMM ? "GLMM" : "RE"})`, fmtEst(pooledEf), fmtEst(isRE ? m.seRE : m.seFE), noResult(m) ? "—" : fmtInterval(pooledLo, pooledHi)];
  if (hasWeights) pooledRow.push("100%");
  if (showFEcol) pooledRow.push("100%");

  const weightNote = m.isGLMM ? glmmTableNote(m) : showFEcol ? "RE and FE weights shown." : `${m.isMH ? "Mantel-Haenszel" : "Peto"} weights shown.`;
  const note = `Effect size = ${profile.label}. SE = standard error. CI = confidence interval. ${weightNote}`
    + (studies.some(d => d.filled) ? " Trim-and-fill imputed rows are included." : "")
    // Rows of the input table that give no study, with the reasons shown below the table, without the advice there. Labels are typed by the user: the note is plain text
    + (excluded.length ? ` Left out: ${excluded.map(e => `${e.label} (${e.report ?? e.reason})`).join("; ")}.` : "");

  const filled = studies.map(d => !!(d.filled));

  const subtitle = hasWeights ? "Study-Level Effect Sizes and Weights" : "Study-Level Effect Sizes";

  return { subtitle, headers, rows, pooledRow, note, showFEcol, filled, seLabel };
}

// ---------------------------------------------------------------------------
// Meta-regression
// ---------------------------------------------------------------------------

// CI method of a regression, by its `test` field
export const REG_CI_LABEL = { KH: "Knapp-Hartung", t: "t-distribution", z: "Normal (z)" };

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

// Studies that are not used, by reason. reg: result of metaRegression() or lsModel(), any method; studies: all studies of the run.
// "usable": a cell with a text in a column of numbers counts as missing too. Without enough studies, the reason (noFitText()) already says it
export function regressionStudyNote(reg, studies) {
  if (!reg || reg.rankDeficientCause === "exception" || (!reg.isGLMM && reg.rankDeficientCause === "insufficient_k")) return "";
  const model = reg.q === undefined ? "the regression" : "the location-scale model";
  const n = reg.isGLMM ? reg.kMissing : validStudies(studies).filter(s => !s.filled).length - reg.k;
  return [
    leftOutNote(reg, model),
    n > 0 && `${n} ${n === 1 ? "study" : "studies"} left out of ${model}, because ${n === 1 ? "it has" : "they have"} no usable value for a moderator.`,
  ].filter(Boolean).join(" ");
}

// Why a term has no test of its own, "" if it has one. t: of modTests, locModTests or scaleModTests. A term without columns is a category that all studies
// have, or an interaction with one: a number that is the same in all studies gives no fit at all
// withoutSE: how many coefficients of this term have no SE, if other scale coefficients have one
export const noTermTest = t => t.QMdf > 0 ? "" : t.withoutSE ? `no test: ${t.withoutSE < t.colIdxs.length ? "some of its coefficients have no SE" : t.withoutSE > 1 ? "its coefficients have no SEs" : "its coefficient has no SE"}`
  : t.colIdxs.length ? "no test: there are no SEs of γ"
  : t.interaction ? "no test: a moderator in it has only one category in the studies used" : "no test: only one category in the studies used";
// Are the tests per moderator shown? With one moderator the test is that of the whole model. If it has none, nothing else would say why
export const showsTermTests = tests => tests?.length > 1 || !!tests?.some(noTermTest);

// The number of tests that a correction of the p-values counts: a term without a test is none
export const termTestCount = reg => reg.modTests.filter(t => isFinite(t.QMp)).length;

// The tests per moderator of a location-scale model, or null: { headers, rows: [{ model, name, why, cells: [statistic, df], p }] }. why: noTermTest()
export function scaleTermTests(ls) {
  if (![ls.locModTests, ls.scaleModTests].some(showsTermTests)) return null;
  const rows = (model, tests, df2) => tests.map(t => ({ model, name: t.name, why: noTermTest(t), p: t.QMp,
    cells: [fmt(t.QM), ls.QMdist === "F" ? `<em>F</em>(${t.QMdf}, ${df2})` : `χ²(${t.QMdf})`] }));
  return { headers: ["Model", "Moderator", "<em>Q</em>M (Wald)", "<em>df</em>", "<em>p</em>"],
    rows: [...rows("Location", ls.locModTests, ls.df_beta), ...rows("Scale", ls.scaleModTests, ls.df_gamma)] };
}

// Whether the per-moderator tests have a column for the LRT. With a GLMM also without any: "—" then says that a model has no estimate
export const hasRegressionLrt = reg => (reg.modTests ?? []).some(mt => isFinite(mt.lrt) || (reg.isGLMM && mt.QMdf > 0));

// Below the per-moderator tests
export const regressionLrtNote = reg => !reg?.isGLMM ? ""
  : "LRT = likelihood ratio test against a GLMM on the same studies without the coefficients of that row."
    + (reg.modTests.some(mt => mt.QMdf > 0 && !isFinite(mt.lrt)) ? " — = the model without those coefficients has no estimate." : "");

export const REG_GLMM_FITTED_NOTE = "<em>y</em>ᵢ = estimate of each study by itself, with a continuity correction where needed, such as for zero events; the meta-regression does not use it. "
  + "<em>ŷ</em>ᵢ = value of the meta-regression for the study; <em>e</em>ᵢ = <em>y</em>ᵢ − <em>ŷ</em>ᵢ. Standardized residuals are not calculated with a GLMM.";

// Below a bubble plot. With several moderators it is a partial residual plot (drawPartialResidualBubble() in plots.js)
// ls: a location-scale model, whose plots take the place of those of the regression
export function regressionBubbleNote(reg, ls) {
  const modTests = (ls ? ls.locModTests : reg?.modTests) ?? [];
  if (ls || !reg?.isGLMM) {
    const area = `Point area proportional to ${ls ? "1/(variance + mean τ²)" : "random-effects weight"}.`, crossed = modTests.some(t => t.interaction && t.colIdxs.length);
    const model = !ls && reg?.isClustered && !crossed ? " The band is not cluster-robust." : "";
    if (modTests.length < 2) return `Line and band = the ${ls ? "location model" : "meta-regression"} and its confidence interval.${model} ${area}`;
    return "The points are partial residuals: the residual of each study plus the effect of this moderator. Line = the effect of this moderator, placed at the weighted mean of the residuals"
      + (crossed ? ". Interactions are not included in the points and the line, and there is no band." : "; band = its confidence interval with the other moderators at their weighted mean.")
      + `${model} ${area}`;
  }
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
  const kinds = at.map(j => colKinds[j]), who = kinds.includes("intercept") ? "the intercept" : listed(infinite.map(termLabel));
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
  if (problem) return { problem, studyNote: regressionStudyNote(reg, args.studies) };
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
  if (hasRobust) coefHeaders.push("Rob. SE", "Rob. <em>t</em>", "Rob. df", "Rob. <em>p</em>", `Rob. ${widthCiLabel}`);

  const coefRows = reg.colNames.map((name, j) => {
    const [lo, hi] = reg.ci[j];
    const cells = [
      termLabel(name), fmtEst(reg.beta[j], reg.se[j]), fmtSE(reg.se[j]),
      fmt(reg.zval[j]), fmtP(reg.pval[j]), fmtInterval(lo, hi, fmtBy(reg.se[j])),
    ];
    if (hasVif) cells.push(j === 0 ? "—" : fmt(reg.vif?.[j], 2));
    if (hasRobust) {
      const rci = Array.isArray(reg.robustCi?.[j]) ? reg.robustCi[j] : [NaN, NaN];
      cells.push(
        fmtSE(reg.robustSE[j]),
        fmt(reg.robustZ?.[j]),
        robustDf(reg.robustDf[j], reg.correction),
        fmtP(reg.robustP?.[j]),
        fmtInterval(rci[0], rci[1], fmtBy(reg.robustSE[j])),
      );
    }
    return cells;
  });

  const R2str    = reg.p > 1 && isFinite(reg.R2) ? ` <em>R</em>² = ${fmtPct(reg.R2 * 100)}.` : "";
  const coefNote = `β = unstandardised regression coefficient. SE = standard error. CI = confidence interval. `
    + `<em>Q</em>E(${reg.QEdf}) = ${fmt(reg.QE)}, <em>p</em> ${fmtP_APA(reg.QEp)}.`
    + (reg.p > 1 ? ` <em>Q</em>M ${QMlabel} = ${fmt(reg.QM)}, <em>p</em> ${fmtP_APA(reg.QMp)}.` : "") + sentence(robustQMText(reg))
    + R2str + (args.m?.isMH || args.m?.isPeto ? sentence(inverseVarianceNote(args)) : "") + sentence(exactFitNote(reg)) + (hasRobust ? sentence(clusterNote(reg)) + sentence(lowDfNote(reg)) + sentence(robustTestsNote(reg)) : "") + (reg.robustError ? ` Cluster-robust SE: ${reg.robustError}` : "") + sentence(centredNote(reg.modCentres))
    + (isFinite(reg.AIC) && regressionCompare(regressionMethod(args.method)) === AIC_APPROXIMATE ? ` ${AIC_APPROXIMATE}.` : "") + sentence(regressionModelNote(reg)) + sentence(regressionStudyNote(reg, args.studies)) + (reg.isGLMM ? sentence(clusterProblem(reg, args.studies, "regression")?.text) : "");

  const metaLine  = `k = ${reg.k}  ·  ${method}  ·  ${ciLabel}  ·  τ² = ${fmtEst(reg.tau2)}  ·  I² = ${fmtPct(reg.I2)}`;
  const metaExtra = (reg.p > 1 && isFinite(reg.R2) ? ` · R² = ${fmtPct(reg.R2 * 100)}` : "")
    + (isFinite(reg.AIC)
      ? ` · AIC = ${fmtIC(reg.AIC)} · BIC = ${fmtIC(reg.BIC)} · LL = ${fmt(reg.LL)}`
        + (ciMethod === "KH" && isFinite(reg.s2) ? ` · KH s² = ${fmt(reg.s2)}` : "")
      : "");

  let modTests = null;
  if (showsTermTests(reg.modTests)) {
    const modQlabel = reg.QMdist === "F" ? "<em>F</em>" : "χ²";
    const hasLRT    = hasRegressionLrt(reg);
    const hasAdj    = Array.isArray(adjPs) && adjPs.length === reg.modTests.length;
    const robust    = !!reg.robustQM;
    const robustAdj = hasAdj ? robustAdjusted(reg, args.mccMethod) : null;
    const modHeaders = [
      "Moderator", `${modQlabel} (Wald)`,
      ...(hasLRT ? ["LRT χ²"] : []),
      "<em>df</em>", "<em>p</em> (Wald)",
      ...(hasLRT ? ["<em>p</em> (LRT)"] : []),
      ...(hasAdj ? [`<em>p</em> (${mccLabel})`] : []),
      ...(robust ? ["Rob. <em>F</em>", "Rob. df", "Rob. <em>p</em>"] : []),
      ...(robustAdj ? [`Rob. <em>p</em> (${mccLabel})`] : []),
    ];
    const modRows = reg.modTests.map((mt, mi) => noTermTest(mt) ? [mt.name, noTermTest(mt), ...modHeaders.slice(2).map(() => "—")] : [
      mt.name, fmt(mt.QM),
      ...(hasLRT ? [fmt(mt.lrt)] : []),
      String(mt.QMdf), fmtP(mt.QMp),
      ...(hasLRT ? [fmtP(mt.lrtP)] : []),
      ...(hasAdj ? [fmtP(adjPs[mi])] : []),
      ...(robust ? [fmt(mt.robust.F), robustDf(mt.robust.df2, reg.correction), fmtP(mt.robust.p)] : []),
      ...(robustAdj ? [fmtP(robustAdj[mi])] : []),
    ]);
    const lrtNote = !hasLRT ? "" : reg.isGLMM ? regressionLrtNote(reg) : "LRT = Likelihood Ratio Test; uses ML estimation internally regardless of τ² method.";
    const adjNote = hasAdj ? ` ${adjustNote(reg, mccLabel, !!robustAdj)}` : "";
    modTests = {
      headers: modHeaders,
      rows:    modRows,
      note:    lrtNote + adjNote + sentence(robustTermsNote(reg)),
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

// The search ended at a solution that is not the best one: see otherScaleFits() in regression.js. null if there is nothing to say
export function betterSolutionNote(ls) {
  if (!ls?.better) return null;
  const { gain, tau2_i } = ls.better, none = tau2_i.filter((t, i) => t < 1e-3 * ls.vi[i]).length;
  const extreme = Math.max(...tau2_i) < 1000 * Math.min(...tau2_i) ? ""
    : `The scale coefficients of that solution are extreme${none > 0 && none < ls.k ? `: τ² is practically 0 for ${none} of the ${ls.k} studies` : ""}.`;
  return { severity: 'warn', text: `Another solution of this model fits the data better than the one shown here: its log-likelihood is ${fmt(gain)} higher. So treat these estimates with caution.${sentence(extreme)}` };
}

// Another solution fits exactly as well, with other scale coefficients: see otherScaleFits() in regression.js. null if there is none.
// If some coefficients are infinite, the note gives no values of the other solution, because a coefficient can be finite here and infinite there. It only says what cannot be relied on
export function equalSolutionNote(ls) {
  if (!ls?.equal?.length) return null;
  const several = ls.equal.length > 1;
  // The coefficients that are clearly different in one of these solutions, with their value there. Not those without an SE
  const changed = (names, key, se) => names.flatMap((name, j) => {
    const other = ls.equal.find(f => Math.abs(f[key][j] - ls[key][j]) > 0.001 * se[j]);
    return other ? [{ name: termLabel(name), now: fmtEst(ls[key][j], se[j]), then: fmtEst(other[key][j], se[j]) }] : [];
  });
  const scale = changed(ls.scaleColNames, "gamma", ls.se_gamma), location = changed(ls.locColNames, "beta", ls.se_beta);
  const usual = "The usual cause is a category with only two studies: often only the sum of their two τ² is known, not which of the two is larger.";
  if (ls.convergence.withoutSE) {
    const signs = ls.convergence.withoutSE.filter(name => { const j = ls.scaleColNames.indexOf(name); return ls.equal.some(f => f.gamma[j] * ls.gamma[j] < 0); });
    const of = (what, names) => names.length ? [`${what} coefficient${names.length > 1 ? "s" : ""} of ${listed(names)}`] : [];
    const doubtful = [...of("the scale", scale.map(t => t.name)), ...of("the sign of the scale", signs.map(termLabel)), ...of("the location", location.map(t => t.name))];
    return { severity: "warn", text: "Another solution of this model fits the data exactly as well as the one shown here, with another τ² for some studies. So these data do not tell which is right: do not draw conclusions from "
      + `${doubtful.length > 1 ? `${doubtful.slice(0, -1).join(", from ")}, or from ${doubtful.at(-1)}` : doubtful[0] ?? "the τ² of single studies"}. ${usual}` };
  }
  if (!scale.length) return null;
  return { severity: "warn", text: `${several ? "Other solutions of this model fit" : "Another solution of this model fits"} the data exactly as well as the one shown here, with other scale coefficients: ${listed(scale.map(t => `${t.then} in place of ${t.now} for ${t.name}`))}. `
    + "So these data do not tell which is right: do not draw conclusions from these coefficients, their sign, p-values or intervals"
    + (location.length ? `, nor from the location coefficient${location.length > 1 ? "s" : ""} of ${listed(location.map(t => t.name))}, which differ${location.length > 1 ? "" : "s"} too. ` : ". ") + usual };
}

// note: locationScaleNote(); studies: all studies of the run
export function locationScaleData(ls, ciLevel, note, studies) {
  const problem = regressionProblem(ls), studyNote = regressionStudyNote(ls, studies);
  if (problem) return { problem, studyNote };
  if (!ls || ls.rankDeficient) return null;
  const widthCiLabel = ciLevel + "% CI";

  const tau2min = ls.tau2_i ? Math.min(...ls.tau2_i) : NaN;
  const tau2max = ls.tau2_i ? Math.max(...ls.tau2_i) : NaN;
  const tau2 = lsTau2(ls);
  const tau2rng = ls.q > 1
    ? `τ² range: ${fmtInterval(tau2min, tau2max, tau2)}`
    : `τ² = ${tau2(ls.tau2_mean)}`;
  const metaLine = `k = ${ls.k}  ·  ${ls.method}  ·  ${REG_CI_LABEL[ls.test]}  ·  ${tau2rng}  ·  I² = ${fmtPct(ls.I2)}  ·  AIC = ${fmtIC(ls.AIC)}  ·  BIC = ${fmtIC(ls.BIC)}  ·  LL = ${fmt(ls.LL)}`;

  const statLabel = df => ls.dist === "t" ? `<em>t</em>(${df})` : "<em>z</em>";
  const QMlabel   = (df, df2) => ls.QMdist === "F" ? `<em>F</em>(${df}, ${df2})` : `χ²(${df})`;

  // Location coefficients (E[yᵢ] = Xᵢβ)
  const locHeaders = ["Term", "β", "SE", statLabel(ls.df_beta), "<em>p</em>", widthCiLabel];
  const locRows = ls.locColNames.map((name, j) => {
    const [lo, hi] = ls.ci_beta[j];
    return [termLabel(name), fmtEst(ls.beta[j], ls.se_beta[j]), fmtSE(ls.se_beta[j]), fmt(ls.zval_beta[j]), fmtP(ls.pval_beta[j]), fmtInterval(lo, hi, fmtBy(ls.se_beta[j]))];
  });
  const QMlocStr = ls.p > 1 && isFinite(ls.QM_loc)
    ? ` <em>Q</em>M<sub>loc</sub> ${QMlabel(ls.QM_locDf, ls.df_beta)} = ${fmt(ls.QM_loc)}, <em>p</em> ${fmtP_APA(ls.QM_locP)}.`
    : "";
  const locNote = `β = location coefficient. <em>Q</em>E(${ls.QEdf}) = ${fmt(ls.QE)}, <em>p</em> ${fmtP_APA(ls.QEp)}.${QMlocStr}${sentence(exactFitNote(ls))}${sentence(centredNote(ls.locCentres))}${sentence(note)}${sentence(studyNote)}`;

  // Scale coefficients (log τ²ᵢ = Zᵢγ)
  const scaleHeaders = ["Term", "γ", "SE", statLabel(ls.df_gamma), "<em>p</em>", widthCiLabel, "exp(γ)"];
  const scaleRows = ls.scaleColNames.map((name, j) => {
    const [lo, hi] = ls.ci_gamma[j];
    return [termLabel(name), fmtEst(ls.gamma[j], ls.se_gamma[j]), fmtSE(ls.se_gamma[j]), fmt(ls.zval_gamma[j]), fmtP(ls.pval_gamma[j]), fmtInterval(lo, hi, fmtBy(ls.se_gamma[j])),
      j === 0 ? tau2(Math.exp(ls.gamma[j])) : ""];
  });
  const QMscaleStr = ls.q > 1 && isFinite(ls.QM_scale)
    ? ` <em>Q</em>M<sub>scale</sub> ${QMlabel(ls.QM_scaleDf, ls.df_gamma)} = ${fmt(ls.QM_scale)}, <em>p</em> ${fmtP_APA(ls.QM_scaleP)}.`
    : "";
  const LRstr = ls.q > 1 && isFinite(ls.LRchi2)
    ? ` LR test (scale mods): χ²(${ls.LRdf}) = ${fmt(ls.LRchi2)}, <em>p</em> ${fmtP_APA(ls.LRp)}.`
    : "";
  const scaleNote = `γ = scale coefficient (log τ²ᵢ = Zᵢγ). exp(γ₀) = τ² when all scale predictors = 0.${QMscaleStr}${LRstr} AIC, BIC and LL: ${locationScaleCompare(ls)}.${sentence(centredNote(ls.scaleCentres))}`;

  const tests = scaleTermTests(ls);
  const modTests = tests && { headers: tests.headers, rows: tests.rows.map(t => [t.model, t.name, ...(t.why ? [t.why, "—", "—"] : [...t.cells, fmtP(t.p)])]), note: "" };

  // Fitted values + study-specific τ²ᵢ
  let fitted = null;
  if (ls.labels && ls.fitted) {
    fitted = {
      headers: ["Study", "<em>y</em>ᵢ", "<em>ŷ</em>ᵢ", "<em>e</em>ᵢ", "τ²ᵢ"],
      rows: ls.labels.map((lbl, i) => [
        lbl || String(i + 1), fmtEst(ls.yi[i]), fmtEst(ls.fitted[i]), fmtEst(ls.residuals[i], residualSize(ls, i)), tau2(ls.tau2_i[i]),
      ]),
      note: "τ²ᵢ = study-specific between-study variance from the scale model.",
    };
  }

  return { metaLine, locCoef: { headers: locHeaders, rows: locRows, note: locNote }, scaleCoef: { headers: scaleHeaders, rows: scaleRows, note: scaleNote }, modTests, fitted, convergence: convergenceBadge(ls.convergence, ls.better, ls.equal), better: betterSolutionNote(ls), equal: equalSolutionNote(ls) };
}

// ---------------------------------------------------------------------------
// Meta-regression fitted values & residuals
// ---------------------------------------------------------------------------

// What a residual is judged against: the effect of the study and its SE
export const residualSize = (r, i) => Math.max(Math.abs(r.yi[i]), Math.sqrt(r.vi[i]));

// "" if every study has a standardized residual
export const noResidualNote = reg => reg.stdResiduals?.some(r => !isFinite(r)) ? "— = this study alone determines a coefficient, so the model fits it exactly." : "";
export function regressionFittedData(reg) {
  if (!reg || !reg.labels || !reg.fitted || regressionProblem(reg)) return null;
  const std = !reg.isGLMM;                            // a GLMM has no standardized residuals
  const headers = ["Study", "<em>y</em>ᵢ", "<em>ŷ</em>ᵢ", "<em>e</em>ᵢ", ...(std ? ["Std. <em>e</em>ᵢ"] : [])];
  const rows = reg.labels.map((lbl, i) => {
    const sr    = std ? reg.stdResiduals[i] : NaN;
    const flag  = isFinite(sr) && Math.abs(sr) > Z_95;
    return { cells: [lbl || String(i + 1), fmtEst(reg.yi[i]), fmtEst(reg.fitted[i]), fmtEst(reg.residuals[i], residualSize(reg, i)), ...(std ? [fmt(sr)] : [])], flag };
  });
  const note = std ? "Std. <em>e</em>ᵢ = standardized residual. |Std. <em>e</em>ᵢ| > 1.96 may indicate outliers." + sentence(noResidualNote(reg)) : REG_GLMM_FITTED_NOTE;
  return { headers, rows, note };
}

// ---------------------------------------------------------------------------
// Permutation test
// ---------------------------------------------------------------------------

// Under the table in both reports
const permutationNote = nPerm => `${nPerm} permutations, including the observed order; τ² re-estimated per permutation. Permutation p = share of the statistics that are at least the observed one.`;

// Also on screen. reg has one of these fields if there are Cluster IDs
export const permutationClusterNote = reg => reg.clustersUsed || reg.robustError ? "The permutation test ignores the clusters: it treats all effects as independent." : "";

export function permutationData(permResult, reg) {
  if (!permResult || !reg) return null;
  const { QM_dist, nPerm, nMods } = permResult;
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
        mods.push({ name: mt.name, label: noTermTest(mt), observed: NaN, p: NaN });
        continue;
      }
      const dfLabel = reg.QMdist === "F"
        ? `<em>F</em>(${mt.QMdf}, ${reg.QEdf})`
        : `χ\xB2(${mt.QMdf})`;
      mods.push({ name: mt.name, label: dfLabel, observed: mt.QM, p: permModPval(permResult, mi, mt.QM) });
    }
  }

  return {
    nPerm, omniLabel, omniObserved: reg.QM, omniP, mods,
    headers: ["Test", "Statistic", "Observed", "<em>p</em> (perm.)"],
    rows: [["Omnibus <em>Q</em>M", omniLabel, fmt(reg.QM), fmtP(omniP)], ...mods.map(m => [m.name, m.label, fmt(m.observed), fmtP(m.p)])],
    note: permutationNote(nPerm) + sentence(permutationClusterNote(reg)),
  };
}

// ---------------------------------------------------------------------------
// Robust Variance Estimation (RVE)
// ---------------------------------------------------------------------------

// Is the RVE estimate higher or lower than the RE estimate? 1e-10: rounding
export function rveDirection(rveResult, m) {
  const diff = rveResult.est - m.RE;
  return Math.abs(diff) <= 1e-10 * Math.max(m.seRE, Math.abs(m.RE)) ? "equal" : diff > 0 ? "higher" : "lower";
}

export function rveData(args) {
  const { rveResult, rveRho = 0.8, rveMode = "corr", profile, ciLevel = "95" } = args;
  if (!rveResult) return null;
  if (rveResult.error) return { problem: rveResult.error };
  const widthCiLabel = ciLevel + "% CI";
  const est = profile.transform(rveResult.est);
  const lo  = profile.transform(rveResult.ci[0]);
  const hi  = profile.transform(rveResult.ci[1]);
  const isHier = rveMode === "hier";
  const weightRows = isHier
    ? [
        ["Weighting", "HIER MoM (Hedges, Tipton & Johnson, 2010)"],
        ["ω² (within-cluster)", fmtEst(rveResult.omega2)],
        ["τ² (between-cluster)", fmtEst(rveResult.tau2)],
      ]
    : [
        ["Weighting", "CORR (Hedges, Tipton & Johnson, 2010)"],
        ["ρ (assumed within-cluster correlation)", fmt(rveRho)],
        ["τ² (between-cluster)", fmtEst(rveResult.tau2)],
      ];
  const rows = [
    ["Pooled estimate", `${fmtEst(est)}, ${widthCiLabel} ${fmtInterval(lo, hi)}`],
    [seName(profile), fmtEst(rveResult.se)],
    [robustT(rveResult.df, rveResult.correction), fmt(rveResult.t)],
    ["<em>p</em>", fmtP(rveResult.p)],
    ...weightRows,
    ["m (clusters)", String(rveResult.kCluster)],
    ["<em>k</em> (studies)", String(rveResult.k)],
    ...(args.m ? [["RE (cluster-robust), for comparison", `${fmtEst(profile.transform(args.m.RE))}  ·  RVE estimate is ${rveDirection(rveResult, args.m)}`]] : []),
  ];
  const note = isHier
    ? "RVE = robust variance estimation (Hedges, Tipton & Johnson, 2010). HIER MoM: τ² (between-cluster) and ω² (within-cluster) estimated via method-of-moments; weights = 1/(vⱼ + τ² + ω²); robust SE: "
    : "RVE = robust variance estimation (Hedges, Tipton & Johnson, 2010). CORR: the effects in a cluster have correlated sampling errors; τ² (between-cluster) estimated via method-of-moments, with the assumed ρ; weights = 1/(kᵢ(v̄ᵢ + τ²)), with kᵢ the number and v̄ᵢ the mean variance of the effects in cluster i; robust SE: ";
  return { headers: ["Parameter", "Value"], rows, note: `${note}${correctionName(rveResult.correction, "m − 1")}.${sentence(rveNote(rveResult))}` };
}

// ---------------------------------------------------------------------------
// Three-level meta-analysis
// ---------------------------------------------------------------------------

export function threeLevelData(args) {
  const { threeLevelResult, threeLevelMethod = "REML", profile, ciLevel = "95" } = args;
  if (!threeLevelResult) return null;
  if (threeLevelResult.error) return { problem: threeLevelResult.error };
  const tl = threeLevelResult;
  const method = threeLevelMethod ?? "REML";
  const widthCiLabel = ciLevel + "% CI";
  const mu = profile.transform(tl.mu);
  const lo = profile.transform(tl.ci[0]);
  const hi = profile.transform(tl.ci[1]);
  const rows = [
    ["Pooled estimate", `${fmtEst(mu)}, ${widthCiLabel} ${fmtInterval(lo, hi)}`],
    [seName(profile), fmtEst(tl.se)],
    ["<em>z</em>", fmt(tl.z)],
    ["<em>p</em>", fmtP(tl.p)],
    ["σ²<sub>within</sub>", fmtVar(tl.tau2_within, tl.viTypical)],
    ["σ²<sub>between</sub>", fmtVar(tl.tau2_between, tl.viTypical)],
    ["<em>I</em>²<sub>within</sub>", fmtPct(tl.I2_within)],
    ["<em>I</em>²<sub>between</sub>", fmtPct(tl.I2_between)],
    [`<em>Q</em>(${tl.df})`, fmt(tl.Q)],
    ["Estimation", method],
    ["m (clusters)", String(tl.kCluster)],
    ["<em>k</em> (studies)", String(tl.k)],
    ["Log-likelihood", fmt(tl.logLik)],
  ];
  const note = `Three-level model: studies nested within clusters. σ²<sub>within</sub> = within-cluster, σ²<sub>between</sub> = between-cluster between-study heterogeneity. ${method} estimation.`;
  return { headers: ["Parameter", "Value"], rows, note, convergence: convergenceBadge(tl.convergence) };
}

// ---------------------------------------------------------------------------
// Sensitivity analysis (LOO + estimator comparison)
// ---------------------------------------------------------------------------

export const TAU_METHOD_LABELS = {
  REML:   "REML",
  DL:     "DerSimonian-Laird (DL)",
  PM:     "Paule-Mandel (PM)",
  ML:     "Maximum Likelihood (ML)",
  EB:     "Empirical Bayes (EB)",
  HE:     "Hedges (HE)",
  HS:     "Hunter-Schmidt (HS)",
  SJ:     "Sidik-Jonkman (SJ)",
  GENQ:   "Generalized Q (GENQ)",
  DLIT:   "Iterated DL (DLIT)",
  PMM:    "Paule-Mandel Median (PMM)",
  GENQM:  "Generalized Q Median (GENQM)",
  SQGENQ: "Square-root GENQ (SQGENQ)",
  HSk:    "Hunter-Schmidt corrected (HSk)",
  EBLUP:  "EBLUP (= REML)",
};
export const LOO_TOO_FEW = "Need at least 3 studies for leave-one-out analysis.";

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

  const looHeaders = ["Study omitted", "Estimate", `${widthCiLabel} (low)`, `${widthCiLabel} (high)`, "<em>I</em>²", "τ²", "<em>p</em>", "Δ estimate"];
  const looRows = loo.rows.map(row => {
    const est   = profile.transform(row.estimate);
    const lo    = profile.transform(row.lb);
    const hi    = profile.transform(row.ub);
    return [
      row.label,
      fmtEst(est),
      fmtEst(lo),
      fmtEst(hi),
      fmtPct(row.i2),
      fmtEst(row.tau2),
      fmtP(row.pval),
      deltaEstimateText(est, fullEst, loo.full.seRE),
    ];
  });
  const sigChanges = loo.rows.map(row => changesSignificance(row, loo.full));
  const note = ivNote + "Rows marked * change statistical significance (<em>p</em> = .05 threshold) when that study is omitted. Δ estimate = LOO estimate minus full-set estimate."
    + sentence(m.isGLMM ? glmmLooNote(loo.rows) : looNote(loo.rows));

  // ── Estimator comparison ───────────────────────────────────────────────────
  const estData = estimatorComparison(realStudies, ciMethod, alpha);
  const estHeaders = ["τ² Estimator", "Estimate", `${widthCiLabel} (low)`, `${widthCiLabel} (high)`, "τ²", "<em>I</em>²"];
  const estRows = estData.map(row => {
    const isCurrent = !isMHorPeto && row.method === method;
    return [
      (TAU_METHOD_LABELS[row.method] ?? row.method) + (isCurrent ? " ★" : ""),
      fmtEst(profile.transform(row.estimate)),
      fmtEst(profile.transform(row.lb)),
      fmtEst(profile.transform(row.ub)),
      fmtEst(row.tau2),
      fmtPct(row.i2),
    ];
  });
  const estNote = (m.isGLMM ? GLMM_ESTIMATOR_NOTE + " " : isMHorPeto ? ivNote : "★ = currently selected estimator. ") + "Estimates on the same scale as the primary analysis.";

  return { loo: { headers: looHeaders, rows: looRows, sigChanges, note }, est: { tableName: `τ² estimator comparison (${ciLevel}% CI)`, headers: estHeaders, rows: estRows, note: estNote } };
}

// ---------------------------------------------------------------------------
// Bayesian meta-analysis
// ---------------------------------------------------------------------------

// The estimate of μ is back-transformed like every other; the rest of the Bayesian analysis is not. "" if there is nothing to transform
export const bayesScaleNote = profile => !sdScaleNote(profile) ? ""
  : `τ, the SD of μ, the prior and the plots of the posteriors are on the analysis scale${sdScaleNote(profile)}, not back-transformed.`;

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
     `${fmtEst(muDisp)}  ·  ${widthCrLabel} ${fmtInterval(muCIDisp[0], muCIDisp[1])}  ·  SD${muSDNote} = ${fmtEst(bayesResult.muSD)}`],
    [`Posterior mean τ`,
     `${fmtEst(bayesResult.tauMean)}  ·  ${widthCrLabel} ${fmtInterval(bayesResult.tauCI[0], bayesResult.tauCI[1])}  ·  SD = ${fmtEst(bayesResult.tauSD)}`],
    ...(isFinite(reDisp)
      ? [["Frequentist RE (comparison)", fmtEst(reDisp)]] : []),
    ...(isFinite(bayesResult.BF10)
      ? [[`Bayes Factor BF₁₀ (H₁: μ≠0)`, fmtBF(bayesResult.BF10)]] : []),
    ...(bayesResult.BF10 < 1 && isFinite(bayesResult.BF01)
      ? [[`BF₀₁ = 1/BF₁₀ (H₀: μ = 0)`, fmtBF(bayesResult.BF01)]] : []),
    ...(isFinite(bayesResult.logBF10) ? [["log(BF₁₀)", fmt(bayesResult.logBF10)]] : []),
  ];
  return {
    priorLine,
    muSDNote,
    tableName: `Bayesian Meta-Analysis Results (${profile.label})`,
    headers: ["Statistic", "Value"],
    rows,
    note: `CrI = credible interval. Posterior mean μ on ${profile.label} scale. Frequentist RE shown for comparison only.${sentence(bayesScaleNote(profile))}${anyCluster(args.studies ?? []) ? " " + BAYES_CLUSTER_NOTE : ""}`,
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
    return [String(row.sigma_mu), String(row.sigma_tau), fmtEst(muDisp), fmtInterval(muCIDisp[0], muCIDisp[1]), fmtBF(row.BF10)];
  });
  return {
    tableName: "Prior Sensitivity Analysis",
    headers: ["σ<sub>μ</sub>", "σ<sub>τ</sub>", "Post. μ", widthCrLabel, "BF₁₀"],
    rows,
    note: "Grid: σ<sub>μ</sub> ∈ {0.5, 1, 2}, σ<sub>τ</sub> ∈ {0.25, 0.5, 1}. With wide priors the result comes close to the ordinary RE estimate, unless there are only a few studies.",
  };
}

// ---------------------------------------------------------------------------
// Multivariate meta-analysis
// ---------------------------------------------------------------------------

export function mvPooledData(res, alpha = 0.05) {
  const { beta, se, ci, z, pval, outcomeIds, method, struct, dist = "z", df } = res;
  const level = fmtLevel(alpha);
  const statHdr = dist === "t" ? `<em>t</em>` : `<em>z</em>`;
  const headers = ["Outcome", "Estimate", "SE", `${level} CI`, statHdr, "<em>p</em>"];
  const rows = outcomeIds.map((id, o) => {
    const [lo, hi] = ci[o];
    return [String(id), fmtEst(beta[o], se[o]), fmtSE(se[o]), fmtInterval(lo, hi, fmtBy(se[o])), fmt(z[o]), fmtP(pval[o])];
  });
  const ciNote = dist === "t" ? `, t-distribution (df = ${df})` : "";
  return { title: `Pooled effect estimates per outcome (${method}, Ψ = ${struct}${ciNote})`, headers, rows, convergence: convergenceBadge(res.convergence) };
}

// The typical sampling variance for the τ² of outcome o, see fmtVar(). A shared τ² (CS) is 0 only if it is negligible for every outcome
const mvTypical = (res, o) => res.struct === "CS" ? Math.min(...res.viTypical) : res.viTypical[o];
export const mvTau2 = (res, o) => fmtVar(res.tau2[o], mvTypical(res, o));
// An element of Ψ. The diagonal is τ². A covariance is 0 with a variance of 0, and if it is negligible next to the two typical variances
export function mvPsi(res, i, j) {
  if (i === j) return mvTau2(res, i);
  const zero = [i, j].some(o => negligibleVar(res.tau2[o], mvTypical(res, o)));
  return fmtVar(zero ? 0 : res.Psi[i][j], Math.sqrt(mvTypical(res, i) * mvTypical(res, j)));
}

// Outcomes whose τ² is estimated as 0, those without I², and what I² means with a common slope. Shown on screen and as the note of the heterogeneity table.
export function mvBoundaryNote(res) {
  const ids = res.outcomeIds.filter((_, o) => negligibleVar(res.tau2[o], mvTypical(res, o))).map(String);
  const without = res.outcomeIds.filter((_, o) => Number.isNaN(res.I2[o])).map(String);
  return [ids.length ? `τ² ≈ 0 for ${ids.join(", ")} — estimate is at the boundary; no detectable between-study heterogeneity for these outcomes.` : "",
    without.length ? `No I² for ${without.join(", ")}: too few studies.` : "",
    res.slopes === "common" && res.beta.length > res.P
      ? "I² with a common slope: the slope counts for each outcome in proportion to its number of effects. This division is a choice of this app: metafor's website has no formula for I² per outcome with moderators." : ""].filter(Boolean).join(" ");
}

export function mvHeterogeneityData(res) {
  const { I2, rho_between, outcomeIds, struct } = res;
  const headers = struct === "CS"
    ? ["Outcome", "τ²", "<em>I</em>²", "ρ (between)"]
    : ["Outcome", "τ²", "<em>I</em>²"];
  const rows = outcomeIds.map((id, o) => {
    const cells = [String(id), mvTau2(res, o), fmtPct(I2[o])];
    if (struct === "CS") cells.push(fmt(rho_between ?? 0));
    return cells;
  });
  return { title: "Between-study heterogeneity", headers, rows, note: mvBoundaryNote(res) };
}

// The two matrices below exist only for the unstructured Ψ; CS and Diag are fully described by the
// heterogeneity table. The headers contain outcome names, so HTML callers must escape them.
function mvMatrixData(res, matrix, title, cell) {
  if (res.struct !== "UN" || !matrix) return null;
  const ids = res.outcomeIds.map(String);
  return { title, headers: ["Outcome", ...ids], rows: matrix.map((row, i) => [ids[i], ...row.map((v, j) => cell(v, i, j))]) };
}

export function mvCovarianceData(res) {
  return mvMatrixData(res, res.Psi, "Between-study covariance matrix Ψ (unstructured)", (v, i, j) => mvPsi(res, i, j));
}

export function mvCorrelationData(res) {
  return mvMatrixData(res, res.corPsi, "Between-study correlations ρ", v => fmt(v));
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
        ? [`Omnibus test of moderators (<em>Q</em>M)`, `F = ${fmt(Fstat)}`, `${df_QM}, ${df}`, fmtP(pF)]
        : [`Omnibus test of moderators (<em>Q</em>M)`, fmt(QM), String(df_QM), fmtP(pQM)],
    ] : []),
    useFtest
      ? [`Residual heterogeneity (<em>Q</em>E)`, `χ² = ${fmt(QE)}`, String(df_QE), fmtP(pQE)]
      : [`Residual heterogeneity (<em>Q</em>E)`, fmt(QE), String(df_QE), fmtP(pQE)],
  ];
  return { title: "Hypothesis tests", headers, rows };
}

function mvModeratorData(res, alpha = 0.05) {
  const { beta, se, ci, z, pval, betaNames = [], P, dist = "z" } = res;
  if (beta.length <= P) return null;
  const level = fmtLevel(alpha);
  const statHdr = dist === "t" ? `<em>t</em>` : `<em>z</em>`;
  const headers = ["Coefficient", "Estimate", "SE", `${level} CI`, statHdr, "<em>p</em>"];
  const rows = beta.slice(P).map((b, i) => {
    const j = P + i;
    const [lo, hi] = ci[j];
    return [betaNames[j] ?? `β${j}`, fmtEst(b, se[j]), fmtSE(se[j]), fmtInterval(lo, hi, fmtBy(se[j])), fmt(z[j]), fmtP(pval[j])];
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
    + ` | LL = ${fmt(logLik)} · AIC = ${fmtIC(AIC)} · BIC = ${fmtIC(BIC)}`
    + (isFinite(AICc) ? ` · AICc = ${fmtIC(AICc)}` : "")
    + ` | ${method}, Ψ = ${struct}, CI = ${ciMethodName(ciMethod)}`
    + (hasMods ? ` · slopes = ${slopes}` : "")
    + (isFinite(rho) ? ` | assumed within-study correlation ρ = ${rho}` : "");
}

export function mvStudyData(rows, alpha = 0.05) {
  if (!rows || !rows.length) return null;
  const level = fmtLevel(alpha);
  const zVal = normalQuantile(1 - alpha / 2);
  const headers = ["Study", "Outcome", "<em>y</em>ᵢ", "<em>v</em>ᵢ", "SE", `${level} CI`];
  const dataRows = rows.map(r => {
    const se_r = Math.sqrt(r.vi);
    return [String(r.study_id), String(r.outcome_id),
            fmtEst(r.yi), fmtEst(r.vi), fmtEst(se_r), fmtInterval(r.yi - zVal * se_r, r.yi + zVal * se_r)];
  });
  return { title: "Individual study effect sizes", headers, rows: dataRows };
}

// ---------------------------------------------------------------------------
// Network meta-analysis
// ---------------------------------------------------------------------------
// `args` is appState.reportArgs after a run in Network mode. networkTables() has every result table, in the order of the screen and the reports:
// { id, title, help (a key of HELP), headers, rows, note }, and for some: nameColumn (the column that names the row; else the first), textColumns, noteLines (see networkNoteLines()).
// A table without rows has only its note. The function of a table returns null if there is nothing to show, not even a reason.
// Titles, notes and cells are plain text: they can hold names of treatments and studies, which the user types, so
// escape them as a whole. Only `headers` and the labels of the summary (the first cell of its rows and lines) may hold <em>…</em>, except the headers of
// a table with nameHeaders (the league table and the contributions), which are names and so plain text too. Such a table, and that of the rank probabilities,
// has as many columns as the network needs: partNote says how the reports split it (partMost, partOf: see tableParts()). csv: { file, data() → { headers, rows } }, what the screen offers for download.
// A comparison "a vs b" is the effect of a relative to b; odds, risk, rate and hazard ratios are back-transformed.

// Are the numbers of participants known? Not for rate ratios, whose arms have a time, nor if the data are reported effects, whose studies have no numbers of their arms
export const networkHasN = ({ measure, arms }) => arms.data !== "effects" && measure !== "IRR";

// low and high: what a value below and above no difference says of the first of the two treatments
export const NETWORK_MEASURES = {
  OR:  { name: "Odds ratio (OR)", effect: "Odds ratio", a: "An", ratio: true, low: "lower odds of the event", high: "higher odds" },
  RR:  { name: "Risk ratio (RR)", effect: "Risk ratio", a: "A", ratio: true, low: "a lower risk of the event", high: "a higher risk" },
  RD:  { name: "Risk difference (RD)", effect: "Risk difference", a: "A", low: "a lower risk of the event", high: "a higher risk" },
  MD:  { name: "Mean difference (MD)", effect: "Mean difference", a: "A", low: "a lower mean", high: "a higher mean" },
  SMD: { name: "Standardized mean difference (SMD)", effect: "SMD", a: "An", low: "a lower mean", high: "a higher mean" },
  IRR: { name: "Rate ratio (IRR)", effect: "Rate ratio", a: "A", ratio: true, low: "a lower rate of events", high: "a higher rate" },
  HR:  { name: "Hazard ratio (HR)", effect: "Hazard ratio", a: "A", ratio: true, low: "a lower hazard of the event", high: "a higher hazard" },
};
export const NETWORK_LABELS = { events: "Events", n: "n", mean: "Mean", sd: "SD", time: "Person-time" };

// Why there is no indirect estimate and no test for a comparison: the reasons of networkInconsistency()
const NO_SPLIT = {
  one_design:  "All evidence comes from studies that compare the same set of treatments. There is no independent indirect evidence, so agreement cannot be tested.",
  no_indirect: "The other studies in this loop say nothing about the difference between these two, so there is no indirect estimate to compare with.",
  extreme:     "The numbers are too extreme to calculate an indirect estimate.",
};
const NO_WITHIN = "No set of treatments was compared in more than one study, so heterogeneity within designs cannot be tested.";
const NO_LOOP = "The network has no loop of different designs, so inconsistency cannot be tested. That does not show that the evidence is consistent.";

// An effect on the scale on which it is shown. se: its SE, against which a rounding error is judged
export const networkValue = (M, x, se) => netValue(M, x, se);
const netValue = (M, x, se) => M.ratio ? fmtEst(Math.exp(x)) : fmtEst(x, se);
// "—" without an interval, such as a prediction interval with df = 0
const netInterval = (M, lo, hi, se) => Number.isNaN(lo) || Number.isNaN(hi) ? "—" : M.ratio ? fmtInterval(Math.exp(lo), Math.exp(hi)) : fmtInterval(lo, hi, fmtBy(se));
const noDifference = M => M.ratio ? "1" : "0";
const betterSide = smallIsGood => smallIsGood ? "Small values are better" : "Large values are better";

// The treatments as they are listed: best first if they are ranked, otherwise as in the table
export const networkOrder = ({ res, ranking }) => ranking ? ranking.ranking.map(r => r.treatment) : res.treatments.map((_, i) => i);

/** Also: headline and lines, which the screen shows instead of the rows; notes (rows of the note); convergence, see convergenceBadge() */
export function networkSummaryData(args) {
  const { measure, method, ciMethod, alpha, smallIsGood, reference, arms, res, ranking, notRanked, messages = [] } = args;
  const M = NETWORK_MEASURES[measure], t = res.treatments.length, noDf = res.df === 0;
  const pairs = res.direct.flatMap((row, a) => row.slice(a + 1)).filter(Boolean).length;
  // τ² and I² with their intervals, written as in Standard mode; without df there are none
  const withLevel = (limits, one) => noDf ? "" : `, ${fmtLevel(alpha)} CI ${fmtInterval(...limits, one)}`;
  const tau2 = noDf ? "— (cannot be estimated)" : fmtVar(res.tau2, res.typical), tau2CI = withLevel(res.tauCI, x => fmtVar(x, res.typical));
  const size = networkHasN(args) ? "n" : "time", sumOf = of => arms.studies.reduce((sum, study) => sum + of(study), 0);
  // What was analysed: for study arms the numbers of their arms say it
  const reported = arms.data === "effects" ? sumOf(study => study.rows.length) : 0;
  const studies = ["Studies", fmtCount(res.k)], treatments = ["Treatments", fmtCount(t)], tau = [`τ² (${method})`, tau2 + tau2CI], named = ["Measure", M.name];
  const rows = [
    named,
    ...(reported ? [["Data", `Reported effects (${fmtCount(reported)} ${reported === 1 ? "comparison" : "comparisons"} from ${fmtCount(res.k)} ${res.k === 1 ? "study" : "studies"})`]] : []),
    ["Model", "Random effects, one τ² for all comparisons"],
    studies, treatments,
    ["Designs", fmtCount(res.designs.length)],
    ["Comparisons with direct evidence", `${fmtCount(pairs)} of ${fmtCount(t * (t - 1) / 2)}`],
    ...(reported ? [] : [[size === "time" ? "Person-time" : "Participants", networkTotal(sumOf(study => study.arms.reduce((s, a) => s + a[size], 0)))]]),
    ["Reference treatment", res.treatments[reference]],
    tau,
    ["τ", noDf ? "—" : negligibleVar(res.tau2, res.typical) ? fmt(0) : fmtEst(Math.sqrt(res.tau2))],
    ["<em>I</em>²", noDf ? "—" : fmtPct(res.I2) + withLevel(res.I2CI, fmtPct)],
    ["<em>Q</em> (heterogeneity and inconsistency)", noDf ? "— (no degrees of freedom)" : `${fmt(res.Q)} (df = ${res.df}), p ${fmtP_APA(res.Qp)}`],
    ["Intervals", `${fmtLevel(alpha)} CI, ${ciMethodName(res.noT ? "normal" : ciMethod)}${res.dist === "t" ? ` (df = ${res.df})` : ""}`],
    ["Ranking", ranking ? betterSide(smallIsGood).replace(/^./, c => c.toLowerCase()) : "none"],
  ];
  const notes = [
    ...(noDf ? ["The network has no degrees of freedom left: there is only as much evidence as it takes to estimate the effects. So the heterogeneity between studies cannot be estimated: τ² is taken as 0, which is not a finding. There is no I², no Q test and no prediction interval."] : []),
    ...messages,
    ...(ranking ? [] : [notRanked]),
  ];
  return {
    id: "summary", title: `Network meta-analysis: ${M.name}`, help: "net.summary", headers: ["Quantity", "Value"], rows, notes, note: notes.join(" "),
    headline: `${fmtCount(res.k)} ${res.k === 1 ? "study" : "studies"} · ${fmtCount(t)} treatments · ${noDf ? "τ² cannot be estimated" : `τ² = ${tau2} (${method})${tau2CI}`}`,
    lines: rows.filter(row => ![named, studies, treatments, tau].includes(row)), convergence: convergenceBadge(res.convergence),
  };
}

export function networkEstimatesData(args) {
  const { measure, alpha, smallIsGood, reference, res } = args, M = NETWORK_MEASURES[measure], level = fmtLevel(alpha), ref = res.treatments[reference];
  const rows = networkOrder(args).filter(a => a !== reference).map(a => {
    const c = networkComparison(res, a, reference);
    return [`${res.treatments[a]} vs ${ref}`, fmtCount(c.k), netValue(M, c.est, c.se), netInterval(M, c.ciLow, c.ciHigh, c.se), fmtP(c.pval), netInterval(M, c.predLow, c.predHigh, c.se)];
  });
  const one = noDifference(M);
  const note = [
    `Each treatment is compared with ${ref}. ${M.a} ${M.effect === "SMD" ? M.effect : M.effect.toLowerCase()} below ${one} means ${M.low} with the treatment than with ${ref}, above ${one} ${M.high}.`,
    smallIsGood === null ? "" : `${betterSide(smallIsGood)}: a value ${smallIsGood ? "below" : "above"} ${one} favours the treatment, ${smallIsGood ? "above" : "below"} ${one} favours ${ref}.`,
    "Direct studies: those that compare the two; with 0 the estimate is entirely indirect.",
    res.df > 0 ? `Prediction interval: where the effect in a new study is expected to lie, from the t-distribution with df = ${res.df}.` : "There is no prediction interval without degrees of freedom.",
  ].filter(Boolean).join(" ");
  return { id: "estimates", title: `Estimates against ${ref}`, help: "net.estimates", headers: ["Comparison", "Direct studies", M.effect, `${level} CI`, "<em>p</em>", `${level} prediction interval`], rows, note };
}

// Participants or person-time: a typed n need not be a whole number
export const networkTotal = n => Number.isInteger(n) ? fmtCount(n) : fmtEst(n);

// The lines below the two plots, on the screen and in the reports
export const networkGraphNote = ({ measure, res, arms }) =>
  `Area of a circle = ${networkHasN({ measure, arms }) ? "number of participants" : "number of studies"} with the treatment; width of a line = number of studies that compare the two. No line: none of the studies used compares them directly.`
  + (res.designs.some(d => d.treatments.length > 2) ? ` A study with three ${arms.data === "effects" ? "treatments" : "arms"} or more counts in the line of each pair of its treatments.` : "")
  + (networkSizes({ measure, res, arms }).raised ? " The smallest circles or lines are drawn larger than their number, so that they can be seen." : "");
export const networkForestNote = args =>
  `Circle and solid line = network estimate and ${fmtLevel(args.alpha)} CI${args.res.df > 0 ? `; dashed line = ${fmtLevel(args.alpha)} prediction interval` : "; no prediction interval without degrees of freedom"}. `
  + (args.ranking ? `Sorted by P-score, the best treatment first (${betterSide(args.smallIsGood).replace(/^./, c => c.toLowerCase())}).` : "In the order of the data.");

/**
 * What the network graph draws: areas in proportion to `size` and widths in proportion to `k`, but nothing so small that it cannot be seen
 * @returns {{ R, nodes: { name, size, k, r }[], lines: { a, b, k, multi, width }[], raised }} R: radius of the circle on which the treatments stand, in px; size: participants, or studies without their numbers (networkHasN());
 *   multi: how many of the k studies have more than two arms; raised: is something drawn larger than its number?
 */
export function networkSizes({ measure, res, arms }) {
  const MOST_R = 24, LEAST_R = 3, MOST_W = 10, LEAST_W = 0.8, STEP = 2;                    // px; STEP: the width of one study, as long as the widest line allows it
  const t = res.treatments.length, R = Math.max(t === 2 ? 70 : 120, 26 / Math.sin(Math.PI / t)), rMax = Math.min(MOST_R, 0.76 * R * Math.sin(Math.PI / t));   // neighbours never touch
  const nodes = res.treatments.map(name => ({ name, k: 0, size: 0 })), lines = [], at = new Map(res.treatments.map((name, i) => [name, i])), multi = new Map(), hasN = networkHasN({ measure, arms });
  for (const { arms: own } of arms.studies) for (const a of own) {
    const i = at.get(a.treatment);
    nodes[i].k++;
    nodes[i].size += hasN ? a.n : 1;
    if (own.length > 2) for (const b of own) if (at.get(b.treatment) > i) { const key = `${i} ${at.get(b.treatment)}`; multi.set(key, (multi.get(key) ?? 0) + 1); }
  }
  res.direct.forEach((row, a) => row.forEach((k, b) => { if (a < b && k) lines.push({ a, b, k, multi: multi.get(`${a} ${b}`) ?? 0 }); }));
  const most = Math.max(...nodes.map(n => n.size)), unit = Math.min(STEP, MOST_W / Math.max(...lines.map(l => l.k)));
  let raised = false;
  const atLeast = (v, least) => { if (v < least) raised = true; return Math.max(v, least); };
  for (const n of nodes) n.r = atLeast(rMax * Math.sqrt(n.size / most), LEAST_R);
  for (const l of lines) l.width = atLeast(unit * l.k, LEAST_W);
  return { R, nodes, lines, raised };
}

// Arranged as netleague() of the R package netmeta: below the diagonal the column treatment against the row treatment, above it the row against the column.
// So both cells of a pair are the treatment listed first against the one listed later
export function networkLeagueData(args) {
  const { measure, alpha, res, ranking, inconsistency } = args, M = NETWORK_MEASURES[measure], order = networkOrder(args), name = i => res.treatments[i];
  const split = new Map(inconsistency.comparisons.map(c => [`${c.a} ${c.b}`, c]));
  const cell = (est, lo, hi, se) => `${netValue(M, est, se)} ${netInterval(M, lo, hi, se)}`;
  const rows = order.map((a, i) => [name(a), ...order.map((b, j) => {
    if (i === j) return name(a);
    if (i > j) { const c = networkComparison(res, b, a); return cell(c.est, c.ciLow, c.ciHigh, c.se); }
    const c = split.get(a < b ? `${a} ${b}` : `${b} ${a}`);
    if (!c?.k) return "—";
    const est = a < b ? c.direct : -c.direct, half = res.crit * c.seDirect;
    return cell(est, est - half, est + half, c.seDirect);
  })]);
  const effect = M.effect === "SMD" ? M.effect : M.effect.toLowerCase(), one = noDifference(M);
  const note = [
    `Each cell: estimate and ${fmtLevel(alpha)} CI. Below the diagonal, network estimates from all the evidence: the column treatment against the row treatment.`,
    inconsistency.error ? "Above the diagonal, where the direct estimates belong, every cell is —: they could not be calculated."
      : "Above the diagonal, direct estimates from the studies that compare the two, with the τ² of the network: the row treatment against the column treatment; — = no direct evidence. So both cells of a pair compare the treatment listed first with the one listed later.",
    `For example, the cell in row ${name(order[1])}, column ${name(order[0])} is the ${effect} of ${name(order[0])} against ${name(order[1])}: ${rows[1][1]}.`,
    `${M.a} ${effect} below ${one} means ${M.low} with the first of the two, above ${one} ${M.high}.`,
    ranking ? "The treatments are listed by P-score, best first." : "The treatments are listed in the order of the data.",
    inconsistency.error ?? "",
  ].filter(Boolean).join(" ");
  return { id: "league", title: "League table", help: "net.league", headers: ["Treatment", ...order.map(name)], rows, note,
    nameHeaders: true, partNote: "A part of the league table: the note below its first part says how to read it." };
}

export function networkRankingData(args) {
  const { res, ranking, smallIsGood, notRanked } = args;
  const table = { id: "ranking", title: "Ranking by P-score (equal to SUCRA)", help: "net.ranking", headers: ["Rank", "Treatment", "P-score"], nameColumn: 1 };
  if (!ranking) return { ...table, rows: [], note: notRanked };
  let rank = 0, previous = NaN;
  const rows = ranking.ranking.map(({ treatment, score }, i) => {
    const rounded = Math.round(score * 1e12);                 // equal scores have the same rank
    if (rounded !== previous) rank = i + 1;
    previous = rounded;
    return [String(rank), res.treatments[treatment], fmt(score)];
  });
  const note = [
    `${betterSide(smallIsGood)}.`,
    "A P-score is the mean, over the other treatments, of the certainty that this one is better: near 1 if it is almost certainly better than all of them.",
    "It equals SUCRA, the surface under the cumulative ranking curve, and needs no simulation (Rücker & Schwarzer, 2015).",
    "A P-score shows neither the size nor the certainty of a difference: see the estimates and their intervals.",
    res.dist === "t" ? `The certainties use the t-distribution with df = ${res.df}.` : "",
    res.treatments.length === 2 ? "With only two treatments the ranking says no more than the comparison itself." : "",
  ].filter(Boolean).join(" ");
  return { ...table, rows, note };
}

/** The probability of every rank for every treatment, args.ranks (networkRanks()); null without a direction, as the table of P-scores says why there is no ranking */
export function networkRanksData(args) {
  const { res, ranks, smallIsGood } = args;
  if (!ranks) return null;
  const table = { id: "ranks", title: "Probability of each rank", help: "net.ranks", headers: ["Treatment", ...res.treatments.map((_, i) => `Rank ${i + 1}`)],
    partMost: 20, partOf: ["rank", "ranks"], partNote: "A part of the table of rank probabilities: the note below its first part says how to read it." };
  if (ranks.error) return { ...table, rows: [], note: ranks.error };
  const rows = networkOrder(args).map(a => [res.treatments[a], ...ranks.ranks[a].map(p => fmtWholePct(100 * p))]);
  const note = [
    `The probability that a treatment has each rank (Salanti et al., 2011). Rank 1 is the best: ${betterSide(smallIsGood).replace(/^./, c => c.toLowerCase())}.`,
    `The probabilities are simulated: ${ranks.draws.toLocaleString("en-US")} draws of all the estimates together, from their ${res.dist === "t" ? `multivariate t-distribution with df = ${res.df}` : "normal distribution"}.`,
    "The seed is fixed, so a repeated run gives the same numbers. Simulation can move a value by about 0.3 points.",
    "The probabilities of a treatment over all ranks add up to 100%, as do those of a rank over all treatments (but for rounding). Simulation cannot show that a rank is certain or impossible, so the ends are shown as >99% and <1%.",
    res.treatments.length === 2 ? "With only two treatments the ranks say no more than the comparison itself."
      : "The probability of rank 1 alone can mislead: a treatment with an imprecise estimate can have a high probability of being best and also of being worst. The ranks say nothing about the size of the differences.",
  ].join(" ");
  return { ...table, rows, note };
}

// The rankogram: the plot of the same probabilities (drawNetworkRanks() in plots.js). Without a direction, or without probabilities, there is none: no box, no figure
export const networkHasRankPlot = ({ ranks }) => Boolean(ranks && !ranks.error);
export const NETWORK_RANKS_TITLE = "Rankogram: probability of each rank";
// Panels on a page and in a row; width and height of the bars of one panel, in px
export const NETWORK_RANK_PANELS = { pageSize: 24, columns: 4, width: 160, height: 90 };
export const networkRanksNote = ({ smallIsGood }) =>
  "A rankogram shows the probability of each rank (Salanti et al., 2011): one panel for each treatment, sorted by P-score, the best first, with one bar for each rank, as high as its probability. "
  + `All panels have the same axis, from 0 to 100%. Rank 1, on the left, is the best: ${smallIsGood ? "small" : "large"} values are better. `
  + "The bars are the probabilities of the table of rank probabilities, before they are rounded. "
  + "One tall bar means that the rank of the treatment is clear; several bars of similar height mean that it is uncertain.";

// A share below this is a rounding error: a study that says nothing about a comparison can come out as 1e-20 of it instead of 0
const NO_SHARE = 1e-15;
// A share, from 0 to 1, in percent, and as shown: "<0.1%" if it is above 0 and would be 0.0%
const percentShare = x => x < NO_SHARE ? 0 : 100 * x;
const fmtShare = x => fmtWeight(percentShare(x));

// Every comparison of two treatments, the earlier one in the data first, for the CSV file: in %, with all digits
function networkContributionCSV({ res, contributions: { studies, share } }) {
  const pairs = res.treatments.flatMap((_, a) => res.treatments.map((_, b) => [a, b]).slice(a + 1));
  return {
    headers: ["Study", ...pairs.map(([a, b]) => `${res.treatments[a]} vs ${res.treatments[b]}`)],
    rows: studies.map((study, i) => [study, ...pairs.map(([a, b]) => String(percentShare(share[a][b][i])))]),
  };
}

/** The share of each study in the estimates against the reference, args.contributions (networkContributions()). forReport: without what the page offers */
export function networkContributionData(args) {
  const { res, contributions, reference, forReport = false } = args, ref = res.treatments[reference];
  const others = networkOrder(args).filter(a => a !== reference), two = res.treatments.length === 2;
  const table = { id: "contributions", title: `Study contributions to the estimates against ${ref}`, help: "net.contributions", nameHeaders: true,
    headers: ["Study", ...others.map(a => `${res.treatments[a]} vs ${ref}`)], partNote: "A part of the table of study contributions: the note below its first part says how to read it." };
  if (contributions.error) return { ...table, rows: [], note: contributions.error };
  const rows = contributions.studies.map((study, i) => [study, ...others.map(a => fmtShare(contributions.share[a][reference][i]))]);
  const note = [
    "Each cell: the weight of a study in that network estimate, as its share of the variance of the estimate (Riley et al., 2018), with the τ² of the network.",
    "The shares in a column add up to 100% (but for rounding).",
    two ? "With only two treatments these are the ordinary weights of a random-effects meta-analysis."
      : res.k > 1 ? "A study that does not compare the two treatments of a column can count there too, through indirect evidence." : "",
    res.k > 1 ? "The shares depend on τ² and on the whole network." : "", "A large share does not show that a study is of good quality.",
    forReport || two ? "" : `The CSV file has every comparison of two treatments, also those without ${ref}.`,
  ].filter(Boolean).join(" ");
  return { ...table, rows, note, csv: { file: "network_contributions.csv", data: () => networkContributionCSV(args) } };
}

// A change of an estimate below this part of its SE is a rounding error: without the study nothing changes, and no comparison is named
const NO_CHANGE = 1e-7;
// Why a row of the leave-one-out table has no numbers, or not all of them: the reasons of networkLeaveOneOut(), and what a row without one can lack
const LOO_MARKS = {
  parts:          "Without this study the treatments fall into parts that no study connects, so there are no results. Study (the parts without it):",
  no_convergence: "Without this study the estimate of τ² did not converge, so there are no results.",
  extreme:        "Without this study the numbers are too extreme to calculate with.",
  no_df:          "Without this study no degrees of freedom are left: τ² cannot be estimated, so the estimates are those with τ² = 0, and there is no I² and no test of inconsistency.",
  one_design:     "Without this study there is no inconsistency left to test: no loop of different designs is left.",
  no_test:        "Without this study the numbers are too extreme for the test of inconsistency.",
  lost:           "A treatment is in no other study, so the row is about the other treatments. Study (treatments that only it has):",
};
const andList = names => names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** What changes without each study, args.leaveOneOut (networkLeaveOneOut()) */
export function networkLeaveOneOutData(args) {
  const { measure, res, leaveOneOut: found, inconsistency: inc } = args, M = NETWORK_MEASURES[measure];
  const table = { id: "leaveOneOut", title: "Leave-one-out", help: "net.leaveOneOut", textColumns: [4],
    headers: ["Without study", "τ²", "<em>I</em>²", "<em>p</em> inconsistency", "Comparison that changes most", "With all studies", "Without it", "Change in SEs"] };
  if (found.error) return { ...table, rows: [], note: found.error };
  if (found.reason === "one_study") return { ...table, rows: [], note: "There is only one study, so without it nothing is left to analyse." };

  // Removing a study adds no evidence: without a test of inconsistency with all studies there is none without one of them
  const noTest = !inc.error && inc.random.reason === "one_design", swaps = swapsPair(args), name = i => res.treatments[i];
  const marks = new Map(), details = { parts: [], lost: [] };
  const markOf = key => { if (!marks.has(key)) marks.set(key, "ᵃᵇᶜᵈᵉᶠᵍ"[marks.size]); return marks.get(key); };
  const rows = found.studies.map(({ study, df, tau2, I2, random, largest, lost, parts, reason }) => {
    const keys = reason ? [reason] : !df ? ["no_df"] : random.reason === "one_design" && !noTest ? ["one_design"] : random.reason === "extreme" ? ["no_test"] : [];
    // What the notes below name: the parts, or the treatments that the study takes with it
    const gone = andList(lost.map(name));
    if (reason === "parts") details.parts.push(`${study} (${parts.map((p, i) => `part ${i + 1}: ${p.map(name).join(", ")}`).join("; ")}${lost.length ? `; in no study: ${gone}` : ""})`);
    else if (!reason && lost.length) { keys.push("lost"); details.lost.push(`${study} (${gone})`); }
    const letters = keys.map(markOf).join(""), label = study + (letters ? `\u00a0${letters}` : "");
    if (reason) return [label, ...Array(7).fill("—")];
    // Without df nothing can be said about heterogeneity. The typical variance of the other studies: I² = τ²/(τ² + typical)
    const first = [label, df ? fmtVar(tau2, I2 > 0 ? tau2 * (100 - I2) / I2 : res.typical) : "—", df ? fmtPct(I2) : "—", random.reason ? "—" : fmtP(random.p)];
    const { a, b, from, to, seTo, change } = largest;
    if (Math.abs(change) < NO_CHANGE) return [...first, "No estimate changes", "—", "—", fmt(0)];
    const sign = swaps(a, b) ? -1 : 1, [one, other] = sign < 0 ? [b, a] : [a, b];
    return [...first, `${name(one)} vs ${name(other)}`, netValue(M, sign * from, res.se[a][b]), netValue(M, sign * to, seTo), fmtSigned(sign * change)];
  });

  const full = [
    !res.df ? "With all studies there are no degrees of freedom, so τ² cannot be estimated."
      : `With all studies: τ² = ${fmtVar(res.tau2, res.typical)}, I² = ${fmtPct(res.I2)}${noTest || inc.error ? "" : `, p of inconsistency ${fmtP_APA(inc.random.p)}`}.`,
    inc.error ? "The test of inconsistency with all studies could not be calculated." : "",
    res.convergence.converged ? "" : "The values with all studies are those of the last step of the search for τ² (see the warning above), so a change can also come from that.",
  ].filter(Boolean).join(" ");
  const general = [
    "Each row is the analysis without one study, with the same settings.",
    !noTest ? "p inconsistency: the test of the design-by-treatment interaction model, which allows for heterogeneity within designs."
      : res.treatments.length === 2 ? "With only two treatments there is no indirect evidence and so no test of inconsistency: p inconsistency is —."
        : "The network has no loop of different designs, so inconsistency cannot be tested, with or without a study: p inconsistency is —.",
    `Comparison that changes most: of all comparisons, the one whose ${netNoun(M)} moves by the most standard errors (SEs); of several that move equally, the first in the order of the data.`,
    `Change in SEs: the ${netNoun(M)} without the study minus that with all studies, divided by the SE with all studies${M.ratio ? ", both on the log scale" : ""}.`,
    "A large change is a reason to look at the study, not to leave it out.",
  ].join(" ");
  const line = key => [LOO_MARKS[key], ...details[key] ? [`${details[key].join("; ")}.`] : []].join(" ");
  const noteLines = [full, general, ...[...marks].map(([key, mark]) => `${mark} ${line(key)}`)];
  return { ...table, rows, note: noteLines.join(" "), noteLines };
}

export function networkTestsData(args) {
  const { res, inconsistency: inc } = args;
  const table = { id: "tests", title: "Heterogeneity and inconsistency", help: "net.tests", headers: ["Source", "<em>Q</em>", "<em>df</em>", "<em>p</em>"] };
  const total = ["Total", res.df ? fmt(res.Q) : "—", fmtCount(res.df), res.df ? fmtP(res.Qp) : "—"];
  if (inc.error) return { ...table, rows: [total], note: inc.error };
  const row = (label, x) => [label, x.reason ? "—" : fmt(x.Q), fmtCount(x.df), x.reason ? "—" : fmtP(x.p)];
  const note = [
    "A design is the set of treatments compared in one study. Total is heterogeneity and inconsistency together; total, within and between designs are calculated with τ² = 0.",
    inc.random.reason ? "" : inc.within.df > 0 ? `The last row is the test of the design-by-treatment interaction model, with τ² = ${fmtVar(inc.random.tau2, res.typical)} within designs, estimated by the method of moments (DL) whatever estimator is chosen.`
      : "τ² within designs cannot be estimated, so the last row is the same test as the one above it.",
    res.df ? "" : "Total: there are no degrees of freedom left, so there is nothing to test.",
    inc.within.reason ? `Within designs: ${NO_WITHIN}` : "",
    inc.between.reason ? `Between designs: ${res.treatments.length === 2 ? "With only two treatments there is no indirect evidence, so inconsistency cannot be tested." : NO_LOOP}` : "",
  ].filter(Boolean).join(" ");
  return { ...table, rows: [total, row("Within designs (heterogeneity)", inc.within), row("Between designs (inconsistency)", inc.between), row("Between designs, allowing for heterogeneity within them", inc.random)], note };
}

// Is the comparison of the treatments a and b shown as b vs a? The reference stands second, otherwise the treatment that is listed first stands first
function swapsPair(args) {
  const place = new Map(networkOrder(args).map((t, i) => [t, i]));
  return (a, b) => a === args.reference || (b !== args.reference && place.get(b) < place.get(a));
}

// Only the comparisons with direct evidence: a network of 22 treatments has 231 comparisons, and most have none
export function networkSplitData(args) {
  const { measure, alpha, res, inconsistency: inc } = args, M = NETWORK_MEASURES[measure], level = fmtLevel(alpha);
  const table = { id: "split", title: "Direct and indirect evidence", help: "net.split",
    headers: ["Comparison", "Direct studies", "Direct", "Indirect", "Network", "Share direct", M.ratio ? "Ratio of ratios" : "Difference", `${level} CI`, "<em>p</em>"] };
  if (inc.error) return { ...table, rows: [], note: inc.error };
  const place = new Map(networkOrder(args).map((t, i) => [t, i])), swaps = swapsPair(args);
  const listed = inc.comparisons.filter(c => c.k).map(c => {
    const swap = swaps(c.a, c.b);
    return { c, first: swap ? c.b : c.a, second: swap ? c.a : c.b, sign: swap ? -1 : 1 };
  }).sort((p, q) => place.get(p.first) - place.get(q.first) || place.get(p.second) - place.get(q.second));

  const marks = new Map();                                   // reason → its letter, in the order in which they come
  const rows = listed.map(({ c, first, second, sign }) => {
    if (c.reason && !marks.has(c.reason)) marks.set(c.reason, "ᵃᵇᶜ"[marks.size]);
    const tested = !c.reason, diff = sign * c.diff, half = res.crit * c.seDiff;
    return [
      `${res.treatments[first]} vs ${res.treatments[second]}${c.reason ? `\u00a0${marks.get(c.reason)}` : ""}`,
      fmtCount(c.k),
      netValue(M, sign * c.direct, c.seDirect),
      tested ? netValue(M, sign * c.indirect, c.seIndirect) : "—",
      netValue(M, sign * c.est, c.se),
      c.reason === "one_design" ? "—" : fmtPct(100 * c.share),
      tested ? netValue(M, diff, c.seDiff) : "—",
      tested ? netInterval(M, diff - half, diff + half, c.seDiff) : "—",
      tested ? fmtP(c.pval) : "—",
    ];
  });
  const others = inc.comparisons.length - listed.length;
  const note = [
    "Direct: the studies that compare the two, with the τ² of the network. Indirect: all other evidence. Network: both together. Share direct: the part of the evidence behind the network estimate that is direct.",
    M.ratio ? "Ratio of ratios: direct divided by indirect; 1 means that they agree." : "Difference: direct minus indirect; 0 means that they agree.",
    `p tests whether they agree, with the ${res.dist === "t" ? `t-distribution with df = ${res.df}` : "normal distribution"}.`,
    !others ? "" : `${fmtCount(others)} ${others === 1 ? "comparison without direct evidence is not listed: its network estimate is" : "comparisons without direct evidence are not listed: their network estimates are"} entirely indirect.`,
    ...[...marks].map(([reason, mark]) => `${mark} ${NO_SPLIT[reason]}`),
  ].filter(Boolean).join(" ");
  return { ...table, rows, note };
}

// Why the Q between designs without a design has no number or needs a word: the reasons of networkDesigns(), and what a design takes with it
const DESIGN_MARKS = {
  same_df:      "Without this design, Q between designs and its df are unchanged: it says nothing about inconsistency.",
  nothing_left: "Without this design no inconsistency is left to test: all that can be tested rests on it.",
  extreme:      "The numbers are too extreme to calculate Q without this design.",
  parts:        "Without this design the network falls into parts: Q and df are the sums over the parts.",
  lost:         "Without this design at least one treatment is in no study: Q and df are those of the network of the others.",
};

/** For each design, args.designs (networkDesigns()): Q within it, and the Q between designs without it */
export function networkDesignData({ res, designs: found, inconsistency: inc }) {
  const table = { id: "designs", title: "Designs: heterogeneity and inconsistency", help: "net.designs",
    headers: ["Design", "Studies", "<em>Q</em> within", "<em>df</em> within", "<em>p</em> within", "<em>Q</em> between without it", "<em>df</em> without it", "<em>p</em> without it"] };
  if (found.error) return { ...table, rows: [], note: found.error };
  const { designs } = found, testable = designs.some(d => !["same_df", "only_design"].includes(d.without.reason));

  const marks = new Map();                                   // key of DESIGN_MARKS → its letter, in the order in which they come
  const markOf = key => { if (!marks.has(key)) marks.set(key, "ᵃᵇᶜᵈᵉ"[marks.size]); return marks.get(key); };
  const rows = designs.map(({ treatments, k, within, without, lost, parts }) => {
    const { reason } = without, shown = reason === null;
    const keys = !testable ? [] : shown ? [...parts.length > 1 ? ["parts"] : [], ...lost.length ? ["lost"] : []] : [reason];
    const letters = keys.map(markOf).join("");
    return [
      treatments.map(i => res.treatments[i]).join(" vs ") + (letters ? `\u00a0${letters}` : ""),
      fmtCount(k),
      within.reason ? "—" : fmt(within.Q), fmtCount(within.df), within.reason ? "—" : fmtP(within.p),
      shown ? fmt(without.Q) : "—", shown || reason === "nothing_left" ? fmtCount(without.df) : "—", shown ? fmtP(without.p) : "—",
    ];
  });
  const general = [
    "A design is the set of treatments that one study compares. Q within: heterogeneity between the studies of a design. Q between without it: the inconsistency that is left among the other designs. Both are calculated with τ² = 0.",
    designs.some(d => d.within.reason) ? "A design with only one study has no heterogeneity within it to test." : "",
    !testable ? designs.length === 1 ? "There is only one design, so there are no other designs to compare: the last three columns are —."
        : "There is no inconsistency between the designs to test, so there is none to locate: the last three columns are —."
      : inc.error || inc.between.reason ? ""
        : `With all designs, Q between designs is ${fmt(inc.between.Q)} (df = ${inc.between.df}). If Q falls much more than df when a design is taken out, that design takes part in the inconsistency.`,
  ].filter(Boolean).join(" ");
  const noteLines = [general, ...[...marks].map(([key, mark]) => `${mark} ${DESIGN_MARKS[key]}`)];
  return { ...table, rows, note: noteLines.join(" "), noteLines };
}

// ---- The comparison-adjusted funnel plot, args.funnel, and its test ----
// The notes say what the plot can show and what not, as section 4.2 of Chaimani et al. (2013) asks: it means something only if the direction of the comparisons stands for an assumption about small studies
export const NETWORK_FUNNEL_LOOKS = 16;                       // comparisons with a look of their own in the plot, and a name in its legend
const netNoun = M => M.effect === "SMD" ? M.effect : M.effect.toLowerCase();
/** Which comparisons are in the plot, and in which direction: in the plot itself */
export const networkFunnelChoice = ({ funnel, res }) => funnel.choice === "all" ? "All comparisons: the later treatment against the earlier one, in the order of the data"
  : `Comparisons with ${res.treatments[funnel.reference]}: the other treatment against ${res.treatments[funnel.reference]}`;
/** The lines below the plot. forReport: without what to do on the page */
export function networkFunnelNotes({ funnel, res, measure, alpha, arms }, forReport = false) {
  if (funnel.error) return [];
  const M = NETWORK_MEASURES[measure], one = noDifference(M), ref = res.treatments[funnel.reference], { comparisons, alone } = funnel.counts;
  return [
    [`Each point is one comparison of two treatments in one study: its ${netNoun(M)} ${M.ratio ? "divided by" : "minus"} the direct estimate of that comparison, which pools all studies that compare the two.`,
      `The dashed lines are ${fmt(normalCritical(alpha), 2)} SEs from ${one}${M.ratio ? " on the log scale" : ""}: about ${fmtLevel(alpha)} or more of the points would lie between them if the studies of a comparison differed only by chance.`,
      funnel.test.reason ? "" : "The solid line is that of the test below.",
      alone ? `A small, pale point is the only study of its comparison: it is always at ${one}, whatever the study found.` : "",
      comparisons > NETWORK_FUNNEL_LOOKS ? `With more than ${NETWORK_FUNNEL_LOOKS} comparisons, here ${fmtCount(comparisons)}, all of them look the same${forReport ? "" : ": point at a study for its treatments"}.` : ""],
    funnel.choice === "all"
      ? ["Shown are all comparisons, each as the effect of the treatment that comes later in the data against the earlier one. The plot means something only if small studies can be expected to favour the later treatments, or the earlier ones: for example if the order is from the oldest treatment to the newest.",
        forReport ? "" : "The order is that in which the treatments first appear in the table, in the studies that are used. To change it, move rows with Alt+↑ and Alt+↓ and click Run.",
        // A treatment that is always treatment 2, mostly the placebo, cannot come first by moving rows
        forReport || arms?.data !== "effects" ? "" : `In a row, treatment 1 comes before treatment 2. To turn a row round, swap the two and ${M.ratio ? `replace the ${netNoun(M)} and both limits of its CI by 1 divided by each` : `change the sign of the ${netNoun(M)} and of both limits of its CI`}; the lower limit then becomes the upper one.`]
      : [`Shown are the comparisons with ${ref}, each as the effect of the other treatment against ${ref}. The plot means something only if small studies can be expected to favour one side: for example if the reference is a placebo or the old treatment.`,
        forReport ? "" : "To change it, choose another treatment under Reference and click Run."],
    ["Asymmetry does not prove publication bias: small studies can differ from large ones for other reasons, and by chance."],
  ].map(line => line.filter(Boolean).join(" "));
}

// Why there is no test: the reasons of networkFunnel()
const NO_FUNNEL_TEST = {
  few_studies:    ({ studies }) => `it needs at least 3 studies, and ${studies === 1 ? "only 1 has a point" : "only 2 have a point"} in this plot.`,
  all_zero:       ({ comparisons, alone }, one) => alone === comparisons ? `every comparison has only one study, so all points are at ${one}, whatever the studies found.` : `all points are at ${one}: the studies of each comparison found the same.`,
  one_difference: () => "only one comparison has more than one study, and it has two. The p-value would depend only on their SEs, and not on what they found.",
  equal_se:       () => "all SEs are equal, so there are no small and large studies to compare.",
  undetermined:   () => "without one of the studies all SEs would be equal, so the result would rest on that study alone.",
  uninformative:  () => "with these SEs the p-value would be the same whatever the studies found.",
  no_variance:    () => "all points are exactly on one line, so they do not show how uncertain it is.",
  extreme:        () => "the numbers are too extreme to calculate it.",
};
export function networkFunnelData({ funnel, res, measure, alpha }) {
  const M = NETWORK_MEASURES[measure], { test, counts, choice } = funnel, ref = res.treatments[funnel.reference], all = choice === "all";
  const table = { id: "funnel", title: "Test of small-study effects", help: "net.funnel", rows: [],
    headers: ["Comparisons", "Intercept", `${fmtLevel(alpha)} CI`, "SE", "<em>t</em>", "<em>df</em>", "<em>p</em>", "Studies", "Points"] };
  if (funnel.error) return { ...table, note: funnel.error };
  const alone = counts.alone && counts.alone < counts.comparisons ? `${fmtCount(counts.alone)} of the ${fmtCount(counts.comparisons)} comparisons ${counts.alone === 1 ? "has only one study, so it says" : "have only one study each, so they say"} nothing about small-study effects${test.reason ? "" : `, but ${counts.alone === 1 ? "its point" : "their points"} at ${noDifference(M)} ${counts.alone === 1 ? "counts" : "count"} in the test`}.` : "";
  const noted = lines => { const noteLines = lines.filter(Boolean); return { note: noteLines.join(" "), noteLines }; };
  if (test.reason) return { ...table, ...noted([`${all ? "All comparisons" : `Comparisons with ${ref}`}: there is no test, because ${NO_FUNNEL_TEST[test.reason](counts, noDifference(M))}`, alone]) };
  const half = tCritical(test.df, alpha) * test.se, by = fmtBy(test.se), effects = `${netNoun(M)}s`;
  return {
    ...table,
    rows: [[all ? "All" : `With ${ref}`, by(test.est), fmtInterval(test.est - half, test.est + half, by), fmtSE(test.se), fmt(test.t), robustDf(test.df, "CR2"), fmtP(test.p), fmtCount(test.k), fmtCount(test.points)]],
    ...noted([
      `Egger’s test for the points of the plot. An intercept above 0 means that small studies give higher ${effects} than large ones ${all ? "for the treatment that comes later in the data against the earlier one" : `for the other treatments against ${ref}`}, below 0 lower ones.`,
      "Points of the same study are not independent, and the SE allows for that (a robust SE, CR2 with Satterthwaite df); the CI and p use the t-distribution.",
      test.k < 10 ? `With fewer than 10 studies, here ${fmtCount(test.k)}, the test often misses small-study effects, and its p-value is only rough.` : "",
      fewDf(test.df) ? lowDf(["the intercept"], "CR2", "The test", ["p-value", "confidence interval"], "studies") : "",
      alone,
    ]),
  };
}

const networkLeftOut = (excluded = []) => excluded.length ? `Left out: ${excluded.map(e => `${e.label} (${e.report ?? e.reason})`).join("; ")}.` : "";

// Of reported effects: one row per comparison. What the study reports stands as it was typed; the calculated CI is that of the SE in the analysis.
// A CI and an SE share a column, because most studies report only one of them
function networkEffectData({ measure, alpha, arms, excluded }) {
  const M = NETWORK_MEASURES[measure], z = normalCritical(alpha), level = fmtLevel(alpha), effect = M.effect === "SMD" ? M.effect : M.effect.toLowerCase(), groups = [];
  const all = arms.studies.flatMap(study => study.rows), hasCI = r => Number.isFinite(r.seCI), hasSE = r => r.source === "se";
  const someCI = all.some(hasCI), someSE = all.some(hasSE), misfits = arms.studies.filter(study => arms.misfits.includes(study.study));
  const reported = r => {
    const se = hasSE(r) ? fmtReported(r.se) : "", ci = hasCI(r) ? fmtInterval(r.ci_lo, r.ci_hi, fmtReported) : "";
    return someCI && someSE ? [se && `SE ${se}`, ci && `95% CI ${ci}`].filter(Boolean).join(", ") : se || ci;
  };
  const rows = arms.studies.flatMap((study, s) => {
    groups.push(s ? groups[s - 1] + arms.studies[s - 1].rows.length : 0);
    return study.rows.map(r => {
      const se = Math.sqrt(r.vi);
      return [study.study + (misfits.includes(study) ? "\u00a0*" : ""), `${r.treat1} vs ${r.treat2}`, fmtReported(r.effect), reported(r), netInterval(M, r.yi - z * se, r.yi + z * se, se)];
    });
  });
  const some = test => all.some(test), many = arms.studies.some(study => study.arms.length > 2);
  // One line for each of: what the columns hold; studies of three treatments or more; the star; what is left out
  const lines = [
    [
      `The ${effect} of the treatment named first against the second, as reported.`,
      M.ratio && someSE ? `The SE is that of the logarithm of the ${effect}.` : "",
      some(r => hasCI(r) && hasSE(r)) ? "Where both an SE and a CI are reported, the SE is used." : "",
      some(r => !hasSE(r)) ? `${someSE ? "Where only a 95% CI is reported, the" : "The"} SE is the difference between ${M.ratio ? "the logarithms of " : ""}${someSE ? "its limits" : "the limits of the reported 95% CI"}, divided by 2 × 1.96.` : "",
      `The calculated ${level} CI follows from the SE that is used, with the normal distribution.`,
    ].filter(Boolean).join(" "),
    many ? "For a study with three treatments or more, the analysis uses the effects that fit together and are closest to the reported ones; the SEs of all its comparisons give their correlation." : "",
    misfits.length ? `* In this study a reported effect differs by more than 0.15 SE from the one that is used: ${misfits.map(study => `${study.study}, up to ${fmtEst(study.misfit)} SE`).join("; ")}.` : "",
    [`A study is used only if it reports every comparison of its treatments${someCI || excluded?.length ? ", its effects are inside their CIs, no SE differs from that of its CI by more than 10%," : ""} and its SEs do not contradict each other.`,
      networkLeftOut(excluded)].filter(Boolean).join(" "),
  ].filter(Boolean);
  return {
    id: "studies", title: "Study data", help: "net.studies", rows, textColumns: [1], groups, note: lines.join(" "), noteLines: lines,
    headers: ["Study", "Comparison", `Reported ${measure}`, `Reported ${[someSE && "SE", someCI && "95% CI"].filter(Boolean).join(" or ")}`, `Calculated ${level} CI`],
  };
}

/** The arms of the studies that are used (or the reported comparisons), and what is left out (args.excluded: { label, reason }) */
export function networkStudyData(args) {
  if (args.arms.data === "effects") return networkEffectData(args);
  const { measure, alpha, arms, excluded } = args, M = NETWORK_MEASURES[measure], inputs = NETWORK_INPUTS[measure], z = normalQuantile(1 - alpha / 2);
  const groups = [];                                        // the first row of each study
  const rows = arms.studies.flatMap((study, s) => {
    groups.push(s ? groups[s - 1] + arms.studies[s - 1].arms.length : 0);
    const { yi, V } = studyContrasts(study);
    return study.arms.map((arm, i) => {
      const est = yi[i - 1], se = i ? Math.sqrt(V[i - 1][i - 1]) : NaN;
      return [study.study + (study.zero ? " *" : ""), arm.treatment, ...inputs.map(key => fmtReported(arm[key])),
        ...(i ? [netValue(M, est, se), netInterval(M, est - z * se, est + z * se, se)] : ["—", "—"])];
    });
  });
  const note = [
    "Each arm is compared with the first arm of its study, which has —. The CIs of single studies use the normal distribution.",
    measure === "SMD" ? "The SMD uses one SD for each study, pooled over all its arms." : "",
    arms.studies.some(s => s.zero) ? "* A study with a zero cell: 0.5 is added before the effects are calculated. The numbers are shown as typed." : "",
    networkLeftOut(excluded),
  ].filter(Boolean).join(" ");
  return { id: "studies", title: "Study data", help: "net.studies", headers: ["Study", "Treatment", ...inputs.map(key => NETWORK_LABELS[key]), `${M.effect} vs first arm`, `${fmtLevel(alpha)} CI`], rows, textColumns: [1], groups, note };
}

// Every result table of Network mode. The screen and both reports take them from here
export function networkTables(args) {
  return [networkSummaryData, networkEstimatesData, networkLeagueData, networkRankingData, networkRanksData, networkContributionData, networkLeaveOneOutData,
    networkTestsData, networkSplitData, networkDesignData, networkFunnelData, networkStudyData].map(data => data(args)).filter(Boolean);
}

// ---- The reports of Network mode ----
// They have the tables of the screen, with three differences: what says what to do on the page is worded for a report (reportMessages of the run,
// NOT_RANKED) or left out (forReport: what the page offers to download), the messages of the run stand at the top of the report and not below the
// summary, and a table with names as headers that a page cannot hold is split into parts.

const NOT_RANKED = "The treatments are not ranked, because it was not said whether small or large values are better.";

/** The arguments of a run with the texts of a report */
export const networkReportArgs = args => ({
  ...args, messages: args.reportMessages ?? args.messages ?? [], notRanked: args.ranking ? "" : NOT_RANKED, forReport: true,
});

export const networkReportTables = args => networkTables({ ...networkReportArgs(args), messages: [] }).flatMap(t => t.partNote ? tableParts(t) : [t]);

/** Estimated width in twips of a text in 12 pt Times New Roman, for the column widths of Word and for the parts of a wide table */
export const textTwips = (s, isBold) => [...s].reduce((w, c) =>
  w + (c === "W" ? 240 : /[ .,;:'|!ijltfI\-()[\]·]/.test(c) ? 75 : /[A-Zmw%—+=<>≥≤]/.test(c) ? 165 : 120), 0) * (isBold ? 1.07 : 1);

const PAGE_TWIPS = 9360;                                     // the width of the text on a page in portrait: 6.5 inches in Word, about as much in print
const PART_MOST = 8;                                         // columns of names in one part of a table

// A table with as many columns as treatments or studies need (the league table, the contributions, the rank probabilities) as parts that a page can hold at
// 8 pt, each with every row, the first column, and up to partMost (8, for columns of names) of the other columns. partOf: what these are called, one and
// several. first: the number of columns before those of a part
function tableParts(table) {
  if (!table.rows.length) return [table];
  const n = table.headers.length - 1, [one, many] = table.partOf ?? ["column", "columns"];
  // The widest piece of the texts that is not broken over two lines: a word of a name, an estimate or an interval. A very long word is broken anyway
  const width = texts => Math.min(PAGE_TWIPS / 4, Math.max(...texts.flatMap(text => text.match(/\[[^\]]*\]|[^ ]+/g) ?? []).map(w => textTwips(w, true)))) * 2 / 3 + 160;   // 2/3: 8 pt, not 12; 160: the margins of a cell
  const names = width([table.headers[0], ...table.rows.map(row => row[0])]);
  const columns = table.headers.slice(1).map((name, j) => width([name, ...table.rows.map(row => row[j + 1])]));
  const fits = size => columns.every((_, i) => i % size || columns.slice(i, i + size).reduce((sum, w) => sum + w, names) <= PAGE_TWIPS);
  let size = Math.min(table.partMost ?? PART_MOST, n);
  while (size > 1 && !fits(size)) size--;
  const parts = Math.ceil(n / size), even = Math.ceil(n / parts);
  if (fits(even)) size = even;                               // parts of about the same width, if that fits too
  if (parts === 1) return [{ ...table, first: 0 }];
  return Array.from({ length: parts }, (_, p) => {
    const from = p * size, to = Math.min(n, from + size);
    return {
      ...table, first: from, title: `${table.title} (${to - from === 1 ? `${one} ${to}` : `${many} ${from + 1} to ${to}`} of ${n})`,
      headers: [table.headers[0], ...table.headers.slice(1 + from, 1 + to)], rows: table.rows.map(row => [row[0], ...row.slice(1 + from, 1 + to)]),
      note: p ? table.partNote : `${table.note} The table is in ${parts} parts, each with every row and some of the columns.`,
      // Lines of a note (networkNoteLines()) are split up the same way
      noteLines: p || !table.noteLines ? undefined : [...table.noteLines, `The table is in ${parts} parts, each with every row and some of the columns.`],
    };
  });
}

/** In a table of networkReportTables(): is this the cell of the league table that has a name, where a treatment meets itself? */
export const isLeagueDiagonal = (table, row, column) => table.id === "league" && column > 0 && table.first + column - 1 === row;
/** The lines of a cell of networkReportTables(): in the league table an interval goes below its estimate */
export const networkCellLines = (table, text, row, column) => table.id === "league" && column && !isLeagueDiagonal(table, row, column) ? text.split(/ (?=\[[^[]*\]$)/) : [text];
/** The lines of a note, on the screen and in the reports: in the split table each reason starts a line with its mark, and the test of the funnel plot and the study table of reported effects have noteLines */
export const networkNoteLines = table => !table.note ? [] : table.id === "split" ? table.note.split(/ (?=[ᵃᵇᶜ] )/) : table.noteLines ?? [table.note];

/** Title and note of each plot in the reports */
export const networkFigureTexts = args => ({
  graph:  ["Network graph", networkGraphNote(args)],
  forest: [`Network estimates against ${args.res.treatments[args.reference]}`, networkForestNote(args)],
  ranks: [NETWORK_RANKS_TITLE, networkHasRankPlot(args) ? networkRanksNote(args) : ""],
  funnel: [`Comparison-adjusted funnel plot, ${args.funnel.choice === "all" ? "all comparisons" : `comparisons with ${args.res.treatments[args.funnel.reference]}`}`, networkFunnelNotes(args, true).join(" ")],
});
/** The line below the title of a report */
export const networkReportLine = ({ res, measure, method, arms }) =>
  `k = ${fmtCount(res.k)} ${res.k === 1 ? "study" : "studies"}, ${fmtCount(res.treatments.length)} treatments · ${NETWORK_MEASURES[measure].name}${arms.data === "effects" ? ", reported effects" : ""} · ${method}`;
