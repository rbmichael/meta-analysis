// =============================================================================
// ui-render.js — Pure HTML builders and results panel renderers
//
// All functions are stateless: they receive computed data as parameters and
// return HTML strings or write to a specific DOM element passed by caller.
// No imports from ui.js — avoids circular dependency.
// =============================================================================

import { fmt, fmtBF, fmtBy, fmtEst, fmtIC, fmtInterval, fmtLevel, fmtP, fmtP_APA as fmtPval, fmtPct, fmtSE, fmtWeight } from "../core/format.js";
import { effectProfiles } from "../core/profiles.js";
import { Z_95 } from "../core/constants.js";
import { leaveOneOut, estimatorComparison } from "../stats/influence.js";
import { adjustPvals } from "../stats/regression.js";
import { studyWeights } from "../stats/binary.js";
import { normalQuantile } from "../core/utils.js";
import { permPval, permModPval } from "../stats/perm.js";
import { selModelData, sdScaleNote, bayesScaleNote, h2, termLabel, lsTau2, seName, residualSize, deltaTau2Text, deltaEstimateText, subgroupCells, centredNote, REG_CI_LABEL, convergenceBadge, betterSolutionNote, equalSolutionNote, locationScaleCompare, regressionCompare, noTermTest, showsTermTests, scaleTermTests, termTestCount, robustQMText, robustTestsNote, robustTermsNote, robustAdjusted, adjustNote, robustContrastText, permutationClusterNote, cellRich, influenceFlags, influenceThresholds,
  summaryData, qPvalue, subgroupData, conversionData, poolingLabel, regressionMethod, clusterProblem, regressionProblem, exactFitNote, clusterNote, lowDfNote, robustDf, looNote, noResidualNote, changesSignificance, influenceNote, regressionModelNote, regressionStudyNote, hasRegressionLrt, regressionLrtNote,
  REG_GLMM_FITTED_NOTE, glmmTableNote, glmmLooNote, GLMM_ESTIMATOR_NOTE,
  TAU_METHOD_LABELS, LOO_TOO_FEW, P_CURVE_VERDICT, pCurveProblem, pUniformProblem, selModelProblem } from "../io/sections.js";
import { drawPCurve, drawPUniform } from "../plots/plots.js";
import { escapeHTML } from "../core/utils-html.js";
import { HELP_LABELS } from "./help-labels.js";

// Returns an HTML string for a yellow convergence-warning chip, or "" if converged.
const _badgeHTML = badge => badge ? `<div class="convergence-warning">⚠ ${escapeHTML(badge.text)}</div>` : "";
export function renderConvergenceBadge(convergence, better, equal) {
  return _badgeHTML(convergenceBadge(convergence, better, equal));
}

// Build a <span class="mod-tag"> with label text and a remove button.
// onRemove: function called when the button is clicked.
export function buildTag(label, onRemove, title = "Remove") {
  const span = document.createElement("span");
  span.className = "mod-tag";
  const btn = document.createElement("button");
  btn.className = "remove-mod-btn";
  btn.title = title;
  btn.textContent = "×";
  btn.setAttribute("aria-label", `${title} ${label}`);
  btn.setAttribute("aria-description", "");           // else the tooltip is read after the name
  btn.addEventListener("click", onRemove);
  span.append(label, " ", btn);
  return span;
}

export function hBtn(key) {
  const base  = key.replace(/\.$/, "").split(".")[0];
  const label = HELP_LABELS[key] ?? HELP_LABELS[base] ?? key;
  const aria  = label === key ? "Help" : `Help: ${label}`;
  return `<button class="help-btn" data-help="${key}" aria-label="${aria}" aria-description="" title="Help">?</button>`;
}
const _centredHTML = centres => {
  const note = centredNote(centres);
  return note ? `<div class="reg-note">ℹ ${escapeHTML(note)}</div>` : "";
};
const _noteHTML = note => note ? `<div class="reg-note">ℹ ${escapeHTML(note)}</div>` : "";
// Studies left out of a regression or location-scale model: a warning if values are missing, otherwise only a note
const _studyNoteHTML = (reg, studies) => {
  const note = regressionStudyNote(reg, studies);
  return note && (!reg.isGLMM || reg.kMissing > 0) ? `<div class="reg-note reg-warn">⚠ ${note}</div>` : _noteHTML(note);
};
const _richHTML = s => cellRich(s).map(r => r.italic ? `<em>${escapeHTML(r.text)}</em>` : r.sub ? `<sub>${escapeHTML(r.text)}</sub>` : escapeHTML(r.text)).join("");
const _ciLabel = alpha => fmtLevel(alpha) + " CI";

// ---------------- POOLED RESULT OF A GLMM ----------------
// The pooled panel. A model that did not converge has no numbers (all NaN), and a profile likelihood interval can be without a limit.
// The name of the method and the note below are those of the reports.
export function buildGLMMPooledHTML({ m, profile, studies, method, ciMethod, alpha }) {
  const ciLevel = fmtLevel(alpha).slice(0, -1), ciLbl = _ciLabel(alpha);
  const tr = v => profile.transform(v);
  const none = m.convergence?.converged === false;
  const half = normalQuantile(1 - alpha / 2) * m.seFE;
  const scale = profile.isLog ? "log scale" : profile.analysisScaleLabel;
  const onScale = text => scale ? `<div class="result-log-note">${scale}: ${text}</div>` : "";
  const seSpan = se => scale ? "" : `<span class="result-se">SE = ${fmtEst(se)}</span>`;
  const onScaleEst = (est, se, lo, hi) => onScale(`${fmtEst(est)} | SE = ${fmtEst(se)} | ${ciLbl} ${fmtInterval(lo, hi)}`);
  const pred = isFinite(m.predLow) ? fmtInterval(tr(m.predLow), tr(m.predHigh)) : none ? "—" : "— (k &lt; 3)";
  const k = `k = ${m.k}${m.kLeftOut > 0 ? ` (${m.kLeftOut} left out)` : ""}`;
  const { note } = summaryData({ m, profile, studies, method, ciMethod, tf: [], ciLevel });
  return renderConvergenceBadge(m.convergence) + `
    <div class="result-re-primary">
      <span class="result-label">${profile.label} (RE)</span>
      <span class="result-re-value">${fmtEst(tr(m.RE))}</span>
      ${seSpan(m.seRE)}
      <span class="result-ci">${ciLbl} ${fmtInterval(tr(m.ciLow), tr(m.ciHigh))}</span>
    </div>
    ${onScaleEst(m.RE, m.seRE, m.ciLow, m.ciHigh)}
    <div class="result-method-note">${poolingLabel(m, method)}${hBtn("tau.GLMM")} &nbsp;·&nbsp; ${k}</div>
    <div class="result-stat-row">
      <span class="result-row-label">Test of pooled effect</span>
      <span class="result-stat-value">${m.dist === "t" ? `<em>t</em>(${m.df})` : "<em>z</em>"} = ${fmt(m.stat)}, <em>p</em> ${fmtPval(m.pval)}</span>
    </div>
    <div class="result-stat-row">
      <span class="result-row-label">Prediction interval</span>
      <span class="result-stat-value">${pred}${hBtn("het.pred")}</span>
    </div>
    ${isFinite(m.predLow) ? onScale(fmtInterval(m.predLow, m.predHigh)) : ""}
    <div class="result-fe-secondary">
      <span class="result-label">${profile.label} (FE)</span>
      <span>${fmtEst(tr(m.FE))}</span>
      ${seSpan(m.seFE)}
      <span class="result-ci">${ciLbl} ${fmtInterval(tr(m.FE - half), tr(m.FE + half))}</span>
    </div>
    ${onScaleEst(m.FE, m.seFE, m.FE - half, m.FE + half)}
    <div class="result-het-group">
      <div class="result-section-label">Heterogeneity</div>
      <div class="result-het-stats">τ² = ${m.tau2Boundary ? '0.000 <span class="badge-warn" title="τ² optimizer converged at the boundary (constrained to 0)">(boundary)</span>' : fmtEst(m.tau2)} ${fmtInterval(m.tauCI[0], m.tauCI[1])}${hBtn("het.tau2")} &nbsp;·&nbsp; <em>I</em>² = ${fmtPct(m.I2)} ${fmtInterval(m.I2CI[0], m.I2CI[1], fmtPct)}${hBtn("het.I2")} &nbsp;·&nbsp; <em>H</em>² = ${fmtEst(h2(m.I2))} ${fmtInterval(m.H2CI[0], m.H2CI[1])}${hBtn("het.H2")}</div>
      <div class="result-het-stats result-het-test"><em>Q</em>(${m.df}) = ${fmt(m.Q)}, <em>p</em> ${fmtPval(qPvalue(m))}</div>
    </div>
    <div class="result-method-note">${note}</div>`;
}

// ---------------- META-REGRESSION RESULTS PANEL ----------------

/**
 * formatContrastResult(result, reg)
 * Returns an HTML string for the contrast test result row.
 * @param {{ est, se, stat, p, ci, robust }} result  from testContrast(). robust: a second line with the cluster-robust SE, or null
 * @param {{ dist: string, QEdf: number, correction?: string }} reg  the regression result object
 */
export function formatContrastResult(result, reg, alpha = 0.05) {
  const { est, se, stat, p, ci, robust } = result;
  const statLabel = reg.dist === "t" ? `<em>t</em>(${reg.QEdf})` : "<em>z</em>";
  const ciLabel   = _ciLabel(alpha);
  if (!isFinite(est)) {
    return `<div class="reg-note reg-warn" style="margin-top:6px">
      ⚠ Contrast SE is zero — all weights may be zero or the contrast is not estimable.
    </div>`;
  }
  const cells = (se, stat, df, p, ci) => `<td>${fmtEst(est, se)}</td>
        <td>${fmtSE(se)}</td>
        <td>${fmt(stat)}</td>${df === null ? "" : `<td>${df}</td>`}
        <td>${regFmtP(p)}</td>
        <td>${fmtInterval(ci[0], ci[1], fmtBy(se))}</td>`;
  if (!robust) return `
    <table class="reg-table" style="margin-top:8px">
      <thead><tr>
        <th>Estimate</th><th>SE</th><th>${statLabel}</th><th><em>p</em></th><th>${ciLabel}</th>
      </tr></thead>
      <tbody><tr>
        ${cells(se, stat, null, p, ci)}
      </tr></tbody>
    </table>`;
  // Two lines: the df of the robust test are other than those of the ordinary one, so they have a column
  const { note, warning } = robustContrastText(robust, reg.correction), none = robust.reason !== null;
  return `
    <table class="reg-table" style="margin-top:8px">
      <thead><tr>
        <th>Test</th><th>Estimate</th><th>SE</th><th>${reg.dist === "t" ? "<em>t</em>" : "<em>z</em> or <em>t</em>"}</th><th>df</th><th><em>p</em></th><th>${ciLabel}</th>
      </tr></thead>
      <tbody><tr>
        <td>Ordinary</td>${cells(se, stat, reg.dist === "t" ? reg.QEdf : "", p, ci)}
      </tr><tr>
        <td>Robust</td>${cells(robust.se, robust.stat, none ? "—" : robustDf(robust.df, reg.correction), robust.p, robust.ci)}
      </tr></tbody>
    </table>
    <div class="reg-note">${escapeHTML(note)}</div>${warning ? `<div class="reg-note reg-warn">⚠ ${escapeHTML(warning)}</div>` : ""}`;
}

function regStars(p) {
  if (p < 0.001) return `<span class="reg-sig-3">***</span>`;
  if (p < 0.01)  return `<span class="reg-sig-2">**</span>`;
  if (p < 0.05)  return `<span class="reg-sig-1">*</span>`;
  if (p < 0.10)  return `<span style="color:var(--fg-muted)">.</span>`;
  return "";
}

// A p-value with the colour of its size; running: in a sentence, "p = .043"
function regFmtP(p, running = false) {
  if (!isFinite(p)) return running ? fmtPval(p) : fmtP(p);
  const s   = escapeHTML(running ? fmtPval(p) : fmtP(p));
  const cls = p < 0.001 ? "reg-sig-3" : p < 0.01 ? "reg-sig-2" : p < 0.05 ? "reg-sig-1" : "";
  return cls ? `<span class="${cls}">${s}</span>` : s;
}

function buildRegCoeffRows(reg, adjPs = null, mods = []) {
  const hasVif    = Array.isArray(reg.vif) && reg.vif.length === reg.p;
  const hasRobust = reg.isClustered && Array.isArray(reg.robustSE);
  // Group header rows only when there are genuinely multiple moderators whose
  // column indices are tracked in modTests.
  const multiMod = mods.length > 1
    && Array.isArray(reg.modTests) && reg.modTests.length > 0;
  const colCount = 8 + (hasRobust ? 5 : 0);  // Term + β + SE + stat + p + CI + VIF + stars [+ Rob.SE + Rob.t + Rob.df + Rob.p + Rob.CI]

  function vifCell(j) {
    if (!hasVif || j === 0) return `<td class="reg-vif">—</td>`;
    const v = reg.vif[j];
    if (!isFinite(v)) return `<td class="reg-vif">—</td>`;
    const cls = v > 10 ? "vif-high" : v > 5 ? "vif-mid" : "vif-ok";
    return `<td class="reg-vif ${cls}">${fmt(v, 2)}</td>`;
  }

  function dataRow(j) {
    const [lo, hi] = reg.ci[j];
    const robustCells = hasRobust ? (() => {
      const rci = Array.isArray(reg.robustCi?.[j]) ? reg.robustCi[j] : [NaN, NaN];
      return `<td>${fmtSE(reg.robustSE[j])}</td>`
           + `<td>${fmt(reg.robustZ?.[j])}</td>`
           + `<td>${robustDf(reg.robustDf[j], reg.correction)}</td>`
           + `<td>${regFmtP(reg.robustP[j])}</td>`
           + `<td>${fmtInterval(rci[0], rci[1], fmtBy(reg.robustSE[j]))}</td>`;
    })() : "";
    return `<tr class="${j === 0 ? "reg-intercept" : ""}">
      <td>${escapeHTML(termLabel(reg.colNames[j]))}</td>
      <td>${fmtEst(reg.beta[j], reg.se[j])}</td>
      <td>${fmtSE(reg.se[j])}</td>
      <td>${fmt(reg.zval[j])}</td>
      <td>${regFmtP(reg.pval[j])}</td>
      <td>${fmtInterval(lo, hi, fmtBy(reg.se[j]))}</td>
      ${vifCell(j)}
      <td>${regStars(reg.pval[j])}</td>
      ${robustCells}
    </tr>`;
  }

  if (!multiMod) {
    return reg.colNames.map((_, j) => dataRow(j)).join("");
  }

  // Multi-moderator: intercept first, then one labelled group per moderator.
  let html = dataRow(0);
  for (let mi = 0; mi < reg.modTests.length; mi++) {
    const mt = reg.modTests[mi];
    if (mt.colIdxs.length === 0) continue;
    const QMlabel = reg.QMdist === "F"
      ? `F(${mt.QMdf},\u2009${reg.QEdf})`
      : `χ²(${mt.QMdf})`;
    let qmStr = isFinite(mt.QM)
      ? ` &nbsp;·&nbsp; <em>Q</em>M ${QMlabel} = ${fmt(mt.QM)}, <em>p</em> ${regFmtP(mt.QMp, true)}`
      : "";
    if (adjPs && adjPs[mi] !== undefined && isFinite(adjPs[mi]) && adjPs[mi] !== mt.QMp) {
      qmStr += `, <em>p</em> (adj) ${regFmtP(adjPs[mi], true)}`;
    }
    html += `<tr class="reg-mod-group">
      <td colspan="${colCount}"><span class="reg-mod-name">${escapeHTML(mt.name)}</span>${qmStr}</td>
    </tr>`;
    for (const j of mt.colIdxs) html += dataRow(j);
  }
  return html;
}

function buildRegFittedRows(reg) {
  if (!reg.labels || !reg.fitted) return "";
  return reg.labels.map((lbl, i) => {
    const sr   = reg.stdResiduals?.[i];
    const flag = Math.abs(sr) > Z_95 ? " style='color:var(--color-warning)'" : "";
    return `<tr>
      <td>${lbl ? escapeHTML(lbl) : i + 1}</td>
      <td>${fmtEst(reg.yi[i])}</td>
      <td>${fmtEst(reg.fitted[i])}</td>
      <td>${fmtEst(reg.residuals[i], residualSize(reg, i))}</td>
      ${reg.stdResiduals ? `<td${flag}>${fmt(sr)}</td>` : ""}
    </tr>`;
  }).join("");
}

// ── Shared panel helpers ──────────────────────────────────────────────────────

// Renders coefficient table rows with optional per-moderator group headers.
// colNames   string[]        row labels
// coefs/ses/zvals/pvals  number[]
// cis        [lo,hi][]
// modTests   modTest[]|null  when non-null and length > 0, group rows are emitted
// extraCell  (j) => string   HTML for the trailing cell (stars or special content)
function _lsCoefRows(colNames, coefs, ses, zvals, pvals, cis, modTests, extraCell, QMlabel) {
  function dataRow(j) {
    const [lo, hi] = cis[j];
    return `<tr class="${j === 0 ? "reg-intercept" : ""}">
      <td>${escapeHTML(termLabel(colNames[j]))}</td>
      <td>${fmtEst(coefs[j], ses[j])}</td>
      <td>${fmtSE(ses[j])}</td>
      <td>${fmt(zvals[j])}</td>
      <td>${regFmtP(pvals[j])}</td>
      <td>${fmtInterval(lo, hi, fmtBy(ses[j]))}</td>
      <td>${extraCell(j)}</td>
    </tr>`;
  }
  const multiMod = modTests && modTests.length > 0;
  if (!multiMod) return colNames.map((_, j) => dataRow(j)).join("");
  let html = dataRow(0);
  for (const mt of modTests) {
    if (!mt.colIdxs || mt.colIdxs.length === 0) continue;
    const qmStr = isFinite(mt.QM)
      ? ` &nbsp;·&nbsp; <em>Q</em>M ${QMlabel(mt.QMdf)} = ${fmt(mt.QM)}, <em>p</em> ${regFmtP(mt.QMp, true)}`
      : "";
    html += `<tr class="reg-mod-group"><td colspan="7"><span class="reg-mod-name">${escapeHTML(mt.name)}</span>${qmStr}</td></tr>`;
    for (const j of mt.colIdxs) html += dataRow(j);
  }
  return html;
}

// Renders the contrast <details> block shared by LS and regression panels.
function _contrastBlock(colNames, detailsClass, summaryHTML, noteHTML) {
  return `<details class="${detailsClass}">
      <summary>${summaryHTML}</summary>
      <div class="reg-note" style="margin:4px 0 8px">${noteHTML}</div>
      <table class="reg-table">
        <thead><tr><th>Term</th><th style="width:6em">Weight</th></tr></thead>
        <tbody>
          ${colNames.map((name, i) => `
            <tr>
              <td>${escapeHTML(termLabel(name))}</td>
              <td><input type="text" class="contrast-weight" data-idx="${i}" id="${detailsClass}-weight-${i}"
                   value="0" aria-label="Weight of ${escapeHTML(termLabel(name))}" style="width:5em"></td>
            </tr>`).join("")}
        </tbody>
      </table>
      <button class="btn-sm contrast-test-btn" type="button" style="margin-top:6px">
        Test contrast
      </button>
      <div class="contrast-result"></div>
    </details>`;
}

// ---- Location-scale model panel ----
// studies: all studies of the run; note: locationScaleNote()
export function renderLocationScalePanel(ls, studies, alpha = 0.05, note = "") {
  const panel   = document.getElementById("regressionPanel");
  const section = document.getElementById("regressionSection");
  section.style.display = "";

  if (ls.rankDeficient) {
    panel.innerHTML = `
      <div class="reg-header">
        <span class="reg-title">Location-Scale Model${hBtn("diag.locationscale")}</span>
      </div>
      <div class="reg-body"><div class="reg-note reg-warn">⚠ ${escapeHTML(regressionProblem(ls).text)}</div>${_studyNoteHTML(ls, studies)}</div>`;
    return;
  }

  const statLabel = df => ls.dist === "t" ? `<em>t</em>(${df})` : "<em>z</em>";
  const QMlabelFor = df2 => df => ls.QMdist === "F" ? `<em>F</em>(${df}, ${df2})` : `χ²(${df})`;
  const QMlabelLoc = QMlabelFor(ls.df_beta), QMlabelScale = QMlabelFor(ls.df_gamma);
  const ciLbl  = _ciLabel(alpha);
  const tau2min = Math.min(...ls.tau2_i);
  const tau2max = Math.max(...ls.tau2_i);
  const tau2 = lsTau2(ls);
  const tau2rng = ls.q > 1
    ? `τ²ᵢ range: ${fmtInterval(tau2min, tau2max, tau2)}`
    : `τ² = ${tau2(ls.tau2_mean)}`;

  // Location coefficient rows
  const locRows = () => _lsCoefRows(
    ls.locColNames, ls.beta, ls.se_beta, ls.zval_beta, ls.pval_beta, ls.ci_beta,
    ls.p > 1 ? ls.locModTests : null,
    j => regStars(ls.pval_beta[j]),
    QMlabelLoc
  );

  // Scale coefficient rows (log τ² = Zγ)
  const scaleRows = () => _lsCoefRows(
    ls.scaleColNames, ls.gamma, ls.se_gamma, ls.zval_gamma, ls.pval_gamma, ls.ci_gamma,
    ls.q > 1 ? ls.scaleModTests : null,
    j => j === 0
      ? `<span title="exp(γ₀) = τ²">eˣ = ${tau2(Math.exp(ls.gamma[j]))}</span>`
      : regStars(ls.pval_gamma[j]),
    QMlabelScale
  );

  // Fitted values table with study-specific τ²ᵢ
  function fittedRows() {
    if (!ls.labels || !ls.fitted) return "";
    return ls.labels.map((lbl, i) => `<tr>
      <td>${lbl ? escapeHTML(lbl) : i + 1}</td>
      <td>${fmtEst(ls.yi[i])}</td>
      <td>${fmtEst(ls.fitted[i])}</td>
      <td>${fmtEst(ls.residuals[i], residualSize(ls, i))}</td>
      <td>${tau2(ls.tau2_i[i])}</td>
    </tr>`).join("");
  }

  const QM_locRow = ls.p > 1 && isFinite(ls.QM_loc)
    ? ` &nbsp;·&nbsp; <em>Q</em>M<sub>loc</sub> ${QMlabelLoc(ls.QM_locDf)} = ${fmt(ls.QM_loc)}, <em>p</em> ${regFmtP(ls.QM_locP, true)}`
    : "";
  const QM_scaleRow = ls.q > 1 && isFinite(ls.QM_scale)
    ? ` &nbsp;·&nbsp; <em>Q</em>M<sub>scale</sub> ${QMlabelScale(ls.QM_scaleDf)} = ${fmt(ls.QM_scale)}, <em>p</em> ${regFmtP(ls.QM_scaleP, true)}`
    : "";
  const lrRow = ls.q > 1 && isFinite(ls.LRchi2)
    ? `<br><span style="color:var(--fg-muted);font-size:0.93em">LR test (scale mods): χ²(${ls.LRdf}) = ${fmt(ls.LRchi2)}, <em>p</em> ${regFmtP(ls.LRp, true)}</span>`
    : "";

  const fRows = fittedRows();

  const tests = scaleTermTests(ls);
  const modTestsBlock = !tests ? "" : `
      <details${tests.rows.some(t => t.why) ? " open" : ""}>
        <summary>Per-moderator tests (${tests.rows.length})</summary>
        <table class="reg-table">
          <thead><tr>${tests.headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>
          <tbody>${tests.rows.map(t => `<tr><td>${t.model}</td><td>${escapeHTML(t.name)}</td>${t.why ? `<td colspan="3"><i>${t.why}</i></td>`
            : `${t.cells.map(c => `<td>${_richHTML(c)}</td>`).join("")}<td>${regFmtP(t.p)}</td>`}</tr>`).join("")}</tbody>
        </table>
      </details>`;

  panel.innerHTML = `
    <div class="reg-header">
      <span class="reg-title">Location-Scale Model${hBtn("diag.locationscale")}</span>
      <span class="reg-meta">k = ${ls.k} &nbsp;·&nbsp; ${ls.method} &nbsp;·&nbsp; ${REG_CI_LABEL[ls.test]}</span>
    </div>
    <div class="reg-het">
      ${tau2rng} &nbsp;·&nbsp; I² = ${fmtPct(ls.I2)}
      &nbsp;·&nbsp; <em>Q</em>E(${ls.QEdf}) = ${fmt(ls.QE)}, <em>p</em> ${regFmtP(ls.QEp, true)}
      ${QM_locRow}${QM_scaleRow}
      ${lrRow}
      <br><span style="color:var(--fg-muted);font-size:0.93em">${hBtn("reg.aic")}AIC&nbsp;=&nbsp;${fmtIC(ls.AIC)} &nbsp;·&nbsp; BIC&nbsp;=&nbsp;${fmtIC(ls.BIC)} &nbsp;·&nbsp; LL&nbsp;=&nbsp;${fmt(ls.LL)}&nbsp;&nbsp;<span style="font-size:0.9em;opacity:0.75">(${locationScaleCompare(ls)})</span></span>
    </div>
    <div class="reg-body">
      ${_noteHTML(note)}${renderConvergenceBadge(ls.convergence, ls.better, ls.equal)}${_badgeHTML(betterSolutionNote(ls))}${_badgeHTML(equalSolutionNote(ls))}${_noteHTML(exactFitNote(ls))}${_studyNoteHTML(ls, studies)}
      <p style="margin:4px 0 2px;font-weight:600;font-size:0.95em">Location model — E[yᵢ] = Xᵢβ</p>
      <table class="reg-table">
        <thead><tr>
          <th>Term</th><th>β</th><th>SE</th><th>${statLabel(ls.df_beta)}</th>
          <th><em>p</em></th><th>${ciLbl}</th><th></th>
        </tr></thead>
        <tbody>${locRows()}</tbody>
      </table>
      ${_centredHTML(ls.locCentres)}
      <p style="margin:10px 0 2px;font-weight:600;font-size:0.95em">Scale model — log τ²ᵢ = Zᵢγ</p>
      <table class="reg-table">
        <thead><tr>
          <th>Term</th><th>γ</th><th>SE</th><th>${statLabel(ls.df_gamma)}</th>
          <th><em>p</em></th><th>${ciLbl}</th><th></th>
        </tr></thead>
        <tbody>${scaleRows()}</tbody>
      </table>
      ${_centredHTML(ls.scaleCentres)}
      <div class="reg-note">*** <em>p</em> &lt; .001 &nbsp;·&nbsp; ** <em>p</em> &lt; .01 &nbsp;·&nbsp; * <em>p</em> &lt; .05 &nbsp;·&nbsp; · <em>p</em> &lt; .10 &nbsp;·&nbsp; eˣ: exponentiated intercept = τ² when all scale predictors = 0</div>
      ${fRows ? `
      <details>
        <summary>Fitted values &amp; study-specific τ²ᵢ (k = ${ls.k})</summary>
        <table class="reg-table">
          <thead><tr>
            <th>Study</th><th>yᵢ</th><th>ŷᵢ</th><th>eᵢ</th><th>τ²ᵢ</th>
          </tr></thead>
          <tbody>${fRows}</tbody>
        </table>
      </details>` : ""}
      ${modTestsBlock}
      ${_contrastBlock(
        ls.locColNames,
        "ls-contrast-section",
        `Custom contrasts — location model${hBtn("mreg.contrasts")}`,
        `Enter a weight for each location term, then click <em>Test</em>.
          The test evaluates whether the linear combination L·β differs from zero.`
      )}
      ${ls.vcov_beta && ls.p >= 2 ? `
      <details>
        <summary>Coefficient covariance matrices (vcov)</summary>
        <div class="reg-note" style="margin:4px 0 8px">
          Location model: ${ls.p}&times;${ls.p} vcov(β).${ls.q >= 2 ? ` Scale model: ${ls.q}&times;${ls.q} vcov(γ).` : ""}
          Useful for computing SEs of linear combinations not available in the contrasts panel.
        </div>
        <button class="btn-sm vcov-download-btn" data-which="loc" type="button">Download vcov(β) as CSV</button>
        ${ls.q >= 2 ? `<button class="btn-sm vcov-download-btn" data-which="scale" type="button" style="margin-left:6px">Download vcov(γ) as CSV</button>` : ""}
      </details>` : ""}
    </div>`;
}

// studies: all studies of the run. The texts of a GLMM regression are those of the reports, from sections.js
// note: that an MH or Peto analysis has no meta-regression of its own
export function renderRegressionPanel(reg, method, ciMethod, mods = [], alpha = 0.05, studies = [], note = "") {
  const panel = document.getElementById("regressionPanel");
  const section = document.getElementById("regressionSection");

  if (!mods.length) { section.style.display = "none"; return; }
  section.style.display = "";

  const studyNoteHTML = _studyNoteHTML(reg, studies);
  const problem = regressionProblem(reg);
  if (problem) {
    panel.innerHTML = `
      <div class="reg-header">
        <span class="reg-title">Meta-Regression${hBtn("diag.metaregression")}</span>
      </div>
      <div class="reg-body"><div class="reg-note reg-warn">⚠ ${escapeHTML(problem.text)}</div>${studyNoteHTML}</div>`;
    return;
  }

  const statLabel = reg.dist === "t" ? `<em>t</em>(${reg.QEdf})` : "<em>z</em>";
  const QMlabel   = reg.QMdist === "F"
    ? `<em>F</em>(${reg.QMdf}, ${reg.QEdf})`
    : `χ²(${reg.QMdf})`;
  const ciLabel   = REG_CI_LABEL[reg.test];
  const shownMethod = regressionMethod(method);

  const QMrow = reg.p > 1
    ? ` &nbsp;·&nbsp; <em>Q</em>M ${QMlabel} = ${fmt(reg.QM)}, <em>p</em> ${regFmtP(reg.QMp, true)}`
    : "";
  const robustQM = robustQMText(reg, p => regFmtP(p, true)).replace(/\.$/, "");       // below the ordinary one; none without cluster-robust results

  const mccMethod = document.getElementById("mccMethod")?.value ?? "none";
  const rawModPs  = Array.isArray(reg.modTests) ? reg.modTests.map(mt => mt.QMp) : [];
  const adjModPs  = mccMethod !== "none" && rawModPs.length > 1 && rawModPs.some(isFinite)
    ? adjustPvals(rawModPs, mccMethod) : null;

  const rows       = buildRegCoeffRows(reg, adjModPs, mods);
  const fittedRows = buildRegFittedRows(reg);

  const lowDfWarning = reg.QEdf < 3
    ? `<div class="reg-note reg-warn">⚠ Very few residual df (k − p = ${reg.QEdf}) — estimates may be unreliable.</div>`
    : "";
  const vifWarning = isFinite(reg.maxVIF) && reg.maxVIF > 10
    ? `<div class="reg-note reg-warn">⚠ High collinearity detected (max VIF = ${fmt(reg.maxVIF, 2)}) — coefficient estimates may be unstable.</div>`
    : "";
  const clusterRegNote = reg.isClustered
    ? `<div class="reg-note" style="margin:2px 0 6px">${clusterNote(reg)} ${escapeHTML(robustTestsNote(reg))}</div>${lowDfNote(reg) ? `<div class="reg-note reg-warn">⚠ ${escapeHTML(lowDfNote(reg))}</div>` : ""}`
    : (reg.robustError
      ? `<div class="reg-note reg-warn">⚠ Cluster-robust SE: ${reg.robustError}</div>`
      : _noteHTML(reg.isGLMM && clusterProblem(reg, studies, "regression")?.text));

  // Per-moderator test block, open if a moderator has no test: the table of coefficients does not have it either.
  const mccLabel = mccMethod === "bonferroni" ? "Bonferroni"
                 : mccMethod === "holm"       ? "Holm"
                 : "";
  const hasAdjPs = adjModPs !== null && adjModPs.length > 0;
  const hasLRT = hasRegressionLrt(reg);
  const robustTests = !!reg.robustQM;
  const robustAdj = hasAdjPs ? robustAdjusted(reg, mccMethod) : null;
  const modTestsBlock = showsTermTests(reg.modTests)
    ? `<details${reg.modTests.some(noTermTest) ? " open" : ""}>
        <summary>Per-moderator tests (${reg.modTests.length}${hasAdjPs ? `, ${mccLabel} adj.` : ""})</summary>
        <table class="reg-table">
          <thead><tr>
            <th>Moderator</th>
            <th>${reg.QMdist === "F" ? "<em>F</em>" : "<em>Q</em>M"} (Wald)</th>
            ${hasLRT ? `<th>LRT χ²${hBtn("mreg.lrt")}</th>` : ""}
            <th>df</th>
            <th><em>p</em> (Wald)</th>
            ${hasLRT ? `<th><em>p</em> (LRT)</th>` : ""}
            ${hasAdjPs ? `<th><em>p</em> (${mccLabel})</th>` : ""}
            ${robustTests ? `<th>Rob. <em>F</em>${hBtn("mreg.robust")}</th><th>Rob. df</th><th>Rob. <em>p</em></th>` : ""}
            ${robustAdj ? `<th>Rob. <em>p</em> (${mccLabel})</th>` : ""}
          </tr></thead>
          <tbody>
            ${reg.modTests.map((mt, mi) => {
              if (mt.QMdf === 0) {
                return `<tr><td>${escapeHTML(mt.name)}</td><td colspan="${(hasAdjPs ? 1 : 0) + (hasLRT ? 2 : 0) + (robustTests ? 3 : 0) + (robustAdj ? 1 : 0) + 3}"><i>${noTermTest(mt)}</i></td></tr>`;
              }
              const dfLabel = reg.QMdist === "F"
                ? `F(${mt.QMdf},\u2009${reg.QEdf})`
                : `χ²(${mt.QMdf})`;
              const lrtStatCell = hasLRT
                ? `<td>${fmt(mt.lrt)}</td>`
                : "";
              const lrtPCell = hasLRT
                ? `<td>${regFmtP(mt.lrtP)}</td>`
                : "";
              const adjCell = hasAdjPs
                ? `<td>${regFmtP(adjModPs[mi])}</td>` : "";
              const robustCells = !robustTests ? "" : `<td>${fmt(mt.robust.F)}</td> <td>${robustDf(mt.robust.df2, reg.correction)}</td> <td>${regFmtP(mt.robust.p)}</td>`
                + (robustAdj ? ` <td>${regFmtP(robustAdj[mi])}</td>` : "");
              return `<tr>
                <td>${escapeHTML(mt.name)}</td>
                <td>${fmt(mt.QM)}</td>
                ${lrtStatCell}
                <td>${dfLabel}</td>
                <td>${regFmtP(mt.QMp)}</td>
                ${lrtPCell}
                ${adjCell}
                ${robustCells}
              </tr>`;
            }).join("")}
          </tbody>
        </table>
        ${hasLRT ? `<div class="reg-note">${reg.isGLMM ? regressionLrtNote(reg) : "LRT\u202F=\u202FLikelihood Ratio Test; uses ML estimation internally regardless of τ² method selected."}</div>` : ""}
        ${hasAdjPs ? `<div class="reg-note">${adjustNote(reg, mccLabel, !!robustAdj, "m\u2009=\u2009")}</div>` : ""}
        ${robustTests ? `<div class="reg-note">${escapeHTML(robustTermsNote(reg))}</div>` : ""}
      </details>`
    : "";

  const robustHeaders = reg.isClustered
    ? `<th>Rob. SE</th><th>Rob. <em>t</em></th><th>Rob. df</th><th>Rob. <em>p</em></th><th>Rob. ${_ciLabel(alpha)}</th>`
    : "";

  panel.innerHTML = `
    <div class="reg-header">
      <span class="reg-title">Meta-Regression${hBtn("diag.metaregression")}</span>
      <span class="reg-meta">k = ${reg.k} &nbsp;·&nbsp; ${poolingLabel(reg, shownMethod)} &nbsp;·&nbsp; ${ciLabel}</span>
    </div>
    <div class="reg-het">
      τ² = ${fmtEst(reg.tau2)} (residual) &nbsp;·&nbsp; I² = ${fmtPct(reg.I2)}
      ${reg.p > 1 ? `&nbsp;·&nbsp; R² = ${fmtPct(reg.R2 * 100)}` : ""}
      &nbsp;·&nbsp; <em>Q</em>E(${reg.QEdf}) = ${fmt(reg.QE)}, <em>p</em> ${regFmtP(reg.QEp, true)}
      ${QMrow}
      ${robustQM ? `<br>${robustQM}${hBtn("mreg.robust")}` : ""}
      <br><span style="color:var(--fg-muted);font-size:0.93em">${hBtn("reg.aic")}AIC&nbsp;=&nbsp;${fmtIC(reg.AIC)} &nbsp;·&nbsp; BIC&nbsp;=&nbsp;${fmtIC(reg.BIC)} &nbsp;·&nbsp; LL&nbsp;=&nbsp;${fmt(reg.LL)}${ciMethod === "KH" && isFinite(reg.s2) ? ` &nbsp;·&nbsp; KH&nbsp;<em>s</em>²&nbsp;=&nbsp;${fmt(reg.s2)}` : ""}${reg.isGLMM ? "" : `&nbsp;&nbsp;<span style="font-size:0.9em;opacity:0.75">(${shownMethod}; ${regressionCompare(shownMethod)})</span>`}</span>
    </div>
    <div class="reg-body">
      ${renderConvergenceBadge(reg.convergence)}${_noteHTML(note)}${_noteHTML(exactFitNote(reg))}${clusterRegNote}${studyNoteHTML}${lowDfWarning}${vifWarning}
      <table class="reg-table">
        <thead><tr>
          <th>Term</th><th>β</th><th>SE</th><th>${statLabel}</th>
          <th><em>p</em></th><th>${_ciLabel(alpha)}</th><th>VIF</th><th></th>
          ${robustHeaders}
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${_centredHTML(reg.modCentres)}
      <div class="reg-note">*** <em>p</em> &lt; .001 &nbsp;·&nbsp; ** <em>p</em> &lt; .01 &nbsp;·&nbsp; * <em>p</em> &lt; .05 &nbsp;·&nbsp; · <em>p</em> &lt; .10</div>
      ${reg.isGLMM ? `<div class="reg-note">ℹ ${regressionModelNote(reg)}</div>` : ""}
      ${modTestsBlock}
      ${_contrastBlock(
        reg.colNames,
        "contrast-section",
        `Custom contrasts${hBtn("mreg.contrasts")}`,
        `Enter a weight for each term, then click <em>Test</em>.
          The test evaluates whether the linear combination L·β differs from zero.
          Example: to compare two categorical levels, set their weights to 1 and -1.`
      )}
      ${fittedRows ? `
      <details>
        <summary>Fitted values &amp; residuals (k = ${reg.k})</summary>
        <table class="reg-table">
          <thead><tr>
            <th>Study</th><th>yᵢ</th><th>ŷᵢ</th><th>eᵢ</th>${reg.isGLMM ? "" : "<th>std. eᵢ</th>"}
          </tr></thead>
          <tbody>${fittedRows}</tbody>
        </table>
        <div class="reg-note">${reg.isGLMM ? REG_GLMM_FITTED_NOTE : "Standardized residuals |std. e| &gt; 1.96 highlighted. " + noResidualNote(reg)}</div>
      </details>` : ""}
      ${reg.vcov && reg.p >= 2 ? `
      <details>
        <summary>Coefficient covariance matrix (vcov)</summary>
        <div class="reg-note" style="margin:4px 0 8px">
          The ${reg.p}&times;${reg.p} variance-covariance matrix of regression coefficients.
          Useful for computing SEs of linear combinations not available in the contrasts panel.
          ${reg.isClustered ? "Note: this is the model-based vcov, not the cluster-robust sandwich estimator." : ""}
        </div>
        <button class="btn-sm vcov-download-btn" type="button">Download vcov as CSV</button>
      </details>` : ""}
    </div>`;
}

// ---------------- SENSITIVITY ANALYSIS PANEL ----------------

function buildLooBody(loo, fullEst, profile, alpha, glmm) {
  if (loo.rows.length === 0) {
    return `<p class="sens-placeholder">${LOO_TOO_FEW}</p>`;
  }
  const headerRow = `
    <tr>
      <th>Study omitted</th>
      <th>Estimate</th>
      <th>${_ciLabel(alpha)} (low)</th>
      <th>${_ciLabel(alpha)} (high)</th>
      <th>I²</th>
      <th>τ²</th>
      <th><em>p</em></th>
      <th>Δ estimate</th>
    </tr>`;
  const dataRows = loo.rows.map(row => {
    const est       = profile.transform(row.estimate);
    const ci        = { lb: profile.transform(row.lb), ub: profile.transform(row.ub) };
    const sigChange = changesSignificance(row, loo.full);
    const cls       = sigChange ? " class=\"sens-sigchange\"" : "";
    return `
      <tr${cls}>
        <td><span class="study-name">${escapeHTML(row.label)}</span></td>
        <td>${fmtEst(est)}</td>
        <td>${fmtEst(ci.lb)}</td>
        <td>${fmtEst(ci.ub)}</td>
        <td>${fmtPct(row.i2)}</td>
        <td>${fmtEst(row.tau2)}</td>
        <td>${escapeHTML(fmtP(row.pval))}</td>
        <td class="sens-delta">${deltaEstimateText(est, fullEst, loo.full.seRE)}</td>
      </tr>`;
  }).join("");
  return `
    <table class="study-table sens-table">
      <thead>${headerRow}</thead>
      <tbody>${dataRows}</tbody>
    </table>
    <div class="sens-note">
      Rows highlighted amber: removing that study changes statistical significance (p = .05 threshold).
      Δ estimate = back-transformed leave-one-out estimate minus full-set estimate.
      ${escapeHTML(glmm ? glmmLooNote(loo.rows) : looNote(loo.rows))}
    </div>`;
}

function buildEstimatorBody(estData, method, profile, alpha) {
  const rows = estData.map(row => {
    const est       = profile.transform(row.estimate);
    const ci        = { lb: profile.transform(row.lb), ub: profile.transform(row.ub) };
    const isCurrent = row.method === method;
    const cls       = isCurrent ? " class=\"sens-current\"" : "";
    return `
      <tr${cls}>
        <td>${TAU_METHOD_LABELS[row.method] ?? row.method}${isCurrent ? " ★" : ""}</td>
        <td>${fmtEst(est)}</td>
        <td>${fmtEst(ci.lb)}</td>
        <td>${fmtEst(ci.ub)}</td>
        <td>${fmtEst(row.tau2)}</td>
        <td>${fmtPct(row.i2)}</td>
      </tr>`;
  }).join("");
  return `
    <table class="study-table sens-table">
      <thead>
        <tr>
          <th>τ² estimator</th>
          <th>Estimate</th>
          <th>${_ciLabel(alpha)} (low)</th>
          <th>${_ciLabel(alpha)} (high)</th>
          <th>τ²</th>
          <th>I²</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="sens-note">${method === "GLMM" ? GLMM_ESTIMATOR_NOTE : "★ = currently selected estimator."}</div>`;
}
export function renderSensitivityPanel(studies, m, method, ciMethod, profile, alpha = 0.05, opts = {}) {
  const { isMHFallback = false } = opts;
  const container = document.getElementById("sensitivityPanel");
  if (!container) return;

  // Preserve open/collapsed state of the two <details> blocks across re-renders.
  const blocks = container.querySelectorAll(".sens-block");
  const openState = [...blocks].map(b => b.open);
  const looOpen = openState[0] ?? true;
  const estOpen = openState[1] ?? true;

  // ---- Leave-one-out ----
  // Pass the already-computed meta result to avoid rerunning meta() for the full set.
  const loo     = leaveOneOut(studies, method, ciMethod, m, { alpha });
  const fullEst = profile.transform(loo.full.RE);
  const looBody = buildLooBody(loo, fullEst, profile, alpha, method === "GLMM");

  // ---- Estimator comparison ----
  const estBody = buildEstimatorBody(estimatorComparison(studies, ciMethod, alpha), method, profile, alpha);

  const ivNote = isMHFallback
    ? `<p class="reg-note" style="margin:4px 0 8px">⚠ Leave-one-out and estimator comparison use inverse-variance (DL) weights — M-H/Peto per-fold pooling is not yet supported.</p>`
    : "";

  container.innerHTML = `
    ${ivNote}
    <details class="sens-block"${looOpen ? " open" : ""}>
      <summary class="sens-summary">
        Leave-one-out analysis ${hBtn("sens.loo")}
      </summary>
      ${looBody}
    </details>
    <details class="sens-block"${estOpen ? " open" : ""}>
      <summary class="sens-summary">
        τ² estimator comparison ${hBtn("sens.estimator")}
      </summary>
      ${estBody}
    </details>`;

  // Prevent <summary> from toggling <details> when a help button inside it is
  // clicked. stopPropagation() at the button level would also block the
  // document-level help listener, so we use preventDefault() on the summary
  // instead — this cancels the toggle while still letting the event bubble.
  container.querySelectorAll(".sens-summary").forEach(summary => {
    summary.addEventListener("click", e => {
      if (e.target.closest(".help-btn")) e.preventDefault();
    });
  });
}

// ---------------- STUDY-LEVEL RESULTS TABLE ----------------
export function renderStudyTable(studies, m, profile, alpha = 0.05) {
  const container = document.getElementById("studyTable");
  if (!container) return;

  const hasWeights = !m.isGLMM;
  const showFEcol = !m.isMH && !m.isPeto && hasWeights;     // Mantel-Haenszel and Peto have one set of weights
  const weights   = studyWeights(studies, m);
  const weightsFE = studyWeights(studies, m, "FE");

  const zCrit   = normalQuantile(1 - alpha / 2);

  // SE column header: label the scale when yi is stored on a transformed scale.
  const seLabel = seName(profile);

  // Build one row object per study
  const rows = studies.map((d, i) => {
    const pct   = d.filled ? null : weights[i];
    const pctFE = d.filled ? null : weightsFE[i];
    const ef    = profile.transform(d.yi);
    const lo    = profile.transform(d.yi - zCrit * d.se);
    const hi    = profile.transform(d.yi + zCrit * d.se);
    return { label: escapeHTML(d.label), ef, lo, hi, se: d.se, pct, pctFE, filled: !!d.filled };
  });

  // Pooled row values — use FE for MH/Peto (RE is NaN)
  const pooledEf = profile.transform(isFinite(m.RE) ? m.RE : m.FE);
  const pooledLo = profile.transform(m.ciLow);
  const pooledHi = profile.transform(m.ciHigh);

  // Resolve the effect type key by object identity for the help button.
  const effectTypeKey = Object.keys(effectProfiles).find(k => effectProfiles[k] === profile) ?? "";
  const effectHelpBtn = effectTypeKey ? hBtn("effect." + effectTypeKey) : "";

  const weightLabel = m.isMH ? "MH Weight" : m.isPeto ? "Peto Weight" : `RE Weight ${hBtn("het.tau2")}`;
  const headerRow = `
    <tr>
      <th>Study</th>
      <th>Effect ${effectHelpBtn}</th>
      <th>${_ciLabel(alpha)} (low)</th>
      <th>${_ciLabel(alpha)} (high)</th>
      <th>${seLabel}</th>
      ${hasWeights ? `<th>${weightLabel}</th>` : ""}
      ${showFEcol ? "<th>FE Weight</th>" : ""}
    </tr>`;

  const studyRows = rows.map(r => `
    <tr class="${r.filled ? "imputed-row" : ""}">
      <td><span class="study-name">${r.label}</span></td>
      <td>${fmtEst(r.ef)}</td>
      <td>${fmtEst(r.lo)}</td>
      <td>${fmtEst(r.hi)}</td>
      <td>${fmtEst(r.se)}</td>
      ${hasWeights ? `<td>${escapeHTML(fmtWeight(r.pct))}</td>` : ""}
      ${showFEcol ? `<td>${escapeHTML(fmtWeight(r.pctFE))}</td>` : ""}
    </tr>`).join("");

  const feRow = showFEcol ? `
    <tr class="pooled-row">
      <td>Pooled (FE)</td>
      <td>${fmtEst(profile.transform(m.FE))}</td>
      <td>${fmtEst(profile.transform(m.FE - zCrit * m.seFE))}</td>
      <td>${fmtEst(profile.transform(m.FE + zCrit * m.seFE))}</td>
      <td>${fmtEst(m.seFE)}</td>
      <td>—</td>
      <td>100%</td>
    </tr>` : "";

  const pooledLabel = m.isMH ? "Pooled (MH)" : m.isPeto ? "Pooled (Peto)" : m.isGLMM ? "Pooled (GLMM)" : "Pooled (RE)";
  const pooledSE    = isFinite(m.seRE) ? m.seRE : m.seFE;
  const pooledRow = `
    <tr class="pooled-row">
      <td>${pooledLabel}</td>
      <td>${fmtEst(pooledEf)}</td>
      <td>${fmtEst(pooledLo)}</td>
      <td>${fmtEst(pooledHi)}</td>
      <td>${fmtEst(pooledSE)}</td>
      ${hasWeights ? "<td>100%</td>" : ""}
      ${showFEcol ? "<td>—</td>" : ""}
    </tr>`;

  container.innerHTML = `<table class="study-table">${headerRow}${studyRows}${feRow}${pooledRow}</table>`
    + (m.isGLMM ? `<div class="reg-note">${escapeHTML(glmmTableNote(m))}</div>` : "") + _conversionHTML(studies, profile);
}

// Below it: means and SDs from a median, SE or CI. The same table as in the reports; "" if every mean and SD was typed
function _conversionHTML(studies, profile) {
  const d = conversionData({ studies, profile });
  if (!d) return "";
  const KIND = { Study: "text", Group: "group", "Reported values": "long", Method: "long" };
  const cells = (row, tag) => row.map((text, i) => `<${tag} class="${KIND[d.headers[i]] ?? "number"}">${escapeHTML(text)}</${tag}>`).join("");
  return `<h4 class="conversion-title">${escapeHTML(d.title)}</h4>
    <table class="study-table conversion-table"><tr>${cells(d.headers, "th")}</tr>${d.rows.map(r => `<tr>${cells(r, "td")}</tr>`).join("")}</table>
    <div class="reg-note">${escapeHTML(d.note)}</div>`;
}

// ---------------- P-CURVE PANEL ----------------
export function renderPCurvePanel(pcurve, options = {}) {
  const panel     = document.getElementById("pCurvePanel");
  const plotBlock = document.getElementById("pCurvePlotBlock");
  if (!panel || !plotBlock) return;

  const hasData = pcurve && pcurve.k > 0;
  plotBlock.style.display = hasData ? "" : "none";

  const problem = pCurveProblem(pcurve) && `<span>${escapeHTML(pCurveProblem(pcurve))}</span>`;
  if (!hasData) {
    panel.innerHTML = problem && `<div class="pcurve-summary">${problem}</div>`;
    return;
  }

  const curve = (name, z, p) => isFinite(z)
    ? `${name} <em>Z</em> = <strong>${fmt(z)}</strong>, <em>p</em> <strong>${escapeHTML(fmtPval(p))}</strong>`
    : `${name} not available`;

  panel.innerHTML = `
    <div class="pcurve-summary">
      <span>P-curve &nbsp;·&nbsp; <strong>${pcurve.k}</strong> significant result${pcurve.k !== 1 ? "s" : ""} (p &lt; .05), ${pcurve.kHalf} with p &lt; .025 (half curve)</span>
      <span>Right-skew test: ${curve("full", pcurve.rightSkewZ, pcurve.rightSkewP)}; ${curve("half", pcurve.rightSkewHalfZ, pcurve.rightSkewHalfP)}; binomial <em>p</em> <strong>${escapeHTML(fmtPval(pcurve.rightSkewBinomP))}</strong></span>
      <span>Flatness test: ${curve("full", pcurve.flatnessZ, pcurve.flatnessP)}; ${curve("half", pcurve.flatnessHalfZ, pcurve.flatnessHalfP)}; binomial <em>p</em> <strong>${escapeHTML(fmtPval(pcurve.flatnessBinomP))}</strong></span>
      ${problem || `<span class="status-pill ${pcurve.verdict}">${P_CURVE_VERDICT[pcurve.verdict] ?? pcurve.verdict}</span>`}
    </div>`;

  drawPCurve(pcurve, options);
}

// ---------------- P-UNIFORM PANEL ----------------
export function renderPUniformPanel(puniform, m, profile, options = {}) {
  const panel     = document.getElementById("pUniformPanel");
  const plotBlock = document.getElementById("pUniformPlotBlock");
  if (!panel || !plotBlock) return;

  const hasData = puniform && puniform.k > 0 && isFinite(puniform.estimate);
  plotBlock.style.display = hasData ? "" : "none";

  const problem = pUniformProblem(puniform) && `<span>${escapeHTML(pUniformProblem(puniform))}</span>`;
  if (!hasData) {
    panel.innerHTML = problem && `<div class="puniform-summary">${problem}</div>`;
    return;
  }

  const shown = v => isFinite(v) ? fmtEst(profile.transform(v)) : "—";

  const flags = [];
  if (puniform.k < 3) {
    flags.push(problem);
  } else {
    if (puniform.significantEffect) flags.push(`<span class="status-pill significant">Significant effect</span>`);
    if (puniform.biasDetected)      flags.push(`<span class="status-pill biased">Bias detected</span>`);
  }

  panel.innerHTML = `
    <div class="puniform-summary">
      <span>P-uniform &nbsp;·&nbsp; <strong>${puniform.k}</strong> significant result${puniform.k !== 1 ? "s" : ""} (p &lt; .05)${puniform.kOpposite ? `; ${puniform.kOpposite} in the opposite direction left out` : ""}</span>
      <span>Estimate: <strong>${shown(puniform.estimate)}</strong> ${options.ciLabel ?? "95% CI"} ${fmtInterval(puniform.ciLow, puniform.ciHigh, shown)}</span>
      <span>Significance test: <em>Z</em> = <strong>${fmt(puniform.Z_sig)}</strong>, <em>p</em> <strong>${escapeHTML(fmtPval(puniform.p_sig))}</strong></span>
      <span>Bias test (fixed-effect estimate ${shown(puniform.fe)}): <em>Z</em> = <strong>${fmt(puniform.Z_bias)}</strong>, <em>p</em> <strong>${escapeHTML(fmtPval(puniform.p_bias))}</strong></span>
      ${flags.join(" ")}
    </div>`;

  drawPUniform(puniform, m, profile, options);
}

// ---------------- SELECTION MODEL PANEL ----------------
const SEL_FORMULA = {
  halfnorm: "w(p; δ) = e<sup>−δp²</sup>",
  power:    "w(p; δ) = (1 − p)<sup>δ</sup>",
  negexp:   "w(p; δ) = e<sup>−δp</sup>",
  beta:     "w(p; a, b) = p<sup>a−1</sup>(1−p)<sup>b−1</sup>",
};

// r: result of the selection model, or null when not run. label: name of the weight scheme.
export function renderSelectionModelPanel(r, label, profile, ciLevel = "95", ivMethod = null) {
  const panel = document.getElementById("selectionModelPanel");
  if (!panel) return;
  const note = (text, cls = "sel-note") => `<p class="${cls}">${text}</p>`;
  const help = hBtn(`sel.${r?.weightFn ?? "model"}`);

  if (r === null) {
    panel.innerHTML = help + note("Selection model not available when meta-regression is active.");
    return;
  }
  if (r.error) {
    panel.innerHTML = help + note(escapeHTML(selModelProblem(r)), r.error === "insufficient_k" ? "sel-note" : "sel-warn");
    return;
  }

  // Same table as in the exports. Cells may contain <em>, never user text.
  const d = selModelData({ sel: r, profile, selLabel: label, ciLevel, ivMethod });
  const rows = d.rows.map(cells => cells.length < d.nCols
    ? `<tr><td>${cells[0]}</td><td colspan="${d.nCols - 1}">${cells[1]}</td></tr>`
    : `<tr>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`).join("");
  panel.innerHTML = help
    + note(escapeHTML(d.metaLine))
    + (r.weightFn ? note(SEL_FORMULA[r.weightFn]) : "")
    + (d.isMLE && r.tau2_unsel < 0.05 * (r.tau2_unsel + r.viTypical)
        ? note("Note: Heterogeneity is near zero (I² below 5%). The selection model may be underidentified and results unreliable.") : "")
    + `<table class="sel-table"><thead><tr>${d.headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`
    + note(escapeHTML(d.note))
    + (d.isMLE ? renderConvergenceBadge(r.convergence) : "");
}

// note: inverseVarianceNote(), with a GLMM
export function buildInfluenceHTML(influence, isOpen = true, note = "") {
  const k    = influence.length;
  const rows = influence.map(d => {
    const flags    = influenceFlags(d);
    const rowStyle = flags ? "class='results-row-flagged'" : "";
    const W = " style='color:var(--color-warning);font-weight:bold;'";
    const stdResStyle   = d.outlier       ? W : "";
    const dfbetaStyle   = d.influential   ? W : "";
    const hatStyle      = d.highLeverage  ? W : "";
    const cookStyle     = d.highCookD     ? W : "";
    const dffitsStyle   = d.highDffits    ? W : "";
    const covRatioStyle = d.highCovRatio  ? W : "";
    return `<tr ${rowStyle}>
      <td><span class="study-name">${escapeHTML(d.label)}</span></td>
      <td>${fmtEst(d.RE_loo)}</td>
      <td>${deltaTau2Text(d)}</td>
      <td${stdResStyle}>${fmt(d.stdResidual)}</td>
      <td${dfbetaStyle}>${fmt(d.DFBETA)}</td>
      <td${dffitsStyle}>${fmt(d.DFFITS)}</td>
      <td${covRatioStyle}>${fmt(d.covRatio)}</td>
      <td${hatStyle}>${fmt(d.hat)}</td>
      <td${cookStyle}>${fmt(d.cookD)}</td>
      <td>${flags}</td></tr>`;
  }).join("");
  return `<details class="sens-block"${isOpen ? " open" : ""}>
    <summary class="sens-summary">
      Influence diagnostics ${hBtn("diag.influence")}
    </summary>
    <table border="1">
      <tr><th>Study</th><th>RE (LOO)</th><th>Δτ²</th><th>Std Residual</th><th>DFBETA</th><th>DFFITS${hBtn("diag.dffits")}</th><th>CovRatio${hBtn("diag.covratio")}</th><th>Hat</th><th>Cook's D</th><th>Flag</th></tr>
      ${rows}
    </table>
    <small style="color:var(--fg-muted);">${escapeHTML(influenceThresholds(k))}</small>
    ${[influenceNote(influence), note].map(_noteHTML).join("")}
  </details>`;
}

// Jeffreys (1961) interpretation scale for BF₁₀
function bayesInterpretation(BF10) {
  if (!isFinite(BF10) || BF10 <= 0) return "";
  const bf = BF10 >= 1 ? BF10 : 1 / BF10;
  const dir = BF10 >= 1 ? "H\u2081" : "H\u2080";
  let label;
  if      (bf > 100) label = "Decisive";
  else if (bf > 30)  label = "Very strong";
  else if (bf > 10)  label = "Strong";
  else if (bf > 3)   label = "Moderate";
  else if (bf > 1)   label = "Anecdotal";
  else               label = "No evidence";
  return `${label} for ${dir}`;
}

export function buildBayesSummaryHTML(result, profile, reMean, alpha = 0.05) {
  const muDisp   = profile.transform(result.muMean);
  const muCIDisp = result.muCI.map(v => profile.transform(v));
  const muSDNote = sdScaleNote(profile);
  const crLabel  = _ciLabel(alpha).replace("CI", "CrI");
  return `
    <table class="stats-table" style="margin-bottom:8px">
      <tr>
        <td>Posterior mean μ</td>
        <td>${fmtEst(muDisp)}</td>
        <td>${crLabel} ${fmtInterval(muCIDisp[0], muCIDisp[1])} · SD${muSDNote} = ${fmtEst(result.muSD)}</td>
      </tr>
      <tr>
        <td>Posterior mean τ</td>
        <td>${fmtEst(result.tauMean)}</td>
        <td>${crLabel} ${fmtInterval(result.tauCI[0], result.tauCI[1])} · SD = ${fmtEst(result.tauSD)}</td>
      </tr>
      ${isFinite(reMean) ? `<tr>
        <td>Frequentist RE (comparison)</td>
        <td>${fmtEst(profile.transform(reMean))}</td>
        <td></td>
      </tr>` : ""}
      ${isFinite(result.BF10) ? `<tr>
        <td>Bayes Factor BF\u2081\u2080 (H\u2081: \u03BC\u22600)</td>
        <td>${fmtBF(result.BF10)}</td>
        <td>${bayesInterpretation(result.BF10)}</td>
      </tr>
      ${result.BF10 < 1 && isFinite(result.BF01) ? `<tr>
        <td>BF\u2080\u2081 = 1/BF\u2081\u2080 (H\u2080: \u03BC\u202F=\u202F0)</td>
        <td>${fmtBF(result.BF01)}</td>
        <td>${bayesInterpretation(result.BF10)}</td>
      </tr>` : ""}
      <tr>
        <td>log(BF\u2081\u2080)</td>
        <td>${fmt(result.logBF10)}</td>
        <td></td>
      </tr>` : ""}
    </table>
    <p style="font-size:0.82em;color:var(--fg-muted);margin:0 0 8px">
      Prior: μ\u202F~\u202FN(${result.mu0},\u202F${result.sigma_mu}\u00B2)\u2003
      τ\u202F~\u202FHalfNormal(${result.sigma_tau}).
      Posterior by numerical integration over τ (${result.k} studies). ${bayesScaleNote(profile)}
    </p>`;
}

export function buildSensitivityHTML(rows, profile, ciLevel, currentSigmaMu, currentSigmaTau) {
  const crLabel = (ciLevel ?? "95") + "% CrI";
  const header = `<tr>
    <th>σ<sub>μ</sub></th><th>σ<sub>τ</sub></th><th>Post. μ</th><th>${crLabel}</th><th>BF₁₀</th>
  </tr>`;
  const dataRows = rows.map(row => {
    const isCurrent = row.sigma_mu === currentSigmaMu && row.sigma_tau === currentSigmaTau;
    const muDisp   = profile.transform(row.muMean);
    const muCIDisp = row.muCI.map(v => profile.transform(v));
    const style = isCurrent ? " style=\"font-weight:bold;background:var(--accent-subtle)\"" : "";
    return `<tr${style}>
      <td>${row.sigma_mu}</td>
      <td>${row.sigma_tau}</td>
      <td>${fmtEst(muDisp)}</td>
      <td>${fmtInterval(muCIDisp[0], muCIDisp[1])}</td>
      <td>${fmtBF(row.BF10)}</td>
    </tr>`;
  }).join("");
  return `<b>Prior sensitivity analysis${hBtn("bayes.sensitivity")}</b>
  <table border="1" style="margin:4px 0 8px">${header}${dataRows}</table>
  <p style="font-size:0.82em;color:var(--fg-muted);margin:0 0 8px">
    Grid: σ<sub>μ</sub> ∈ {0.5, 1, 2}, σ<sub>τ</sub> ∈ {0.25, 0.5, 1}. <strong>Bold row</strong> = current prior.
    Diffuse priors (large σ<sub>μ</sub>, σ<sub>τ</sub>) approach the frequentist RE estimate.
  </p>`;
}

// Subgroups pooled with a GLMM: the cells and the note of the reports, which also name the studies left out of each group
function buildGLMMSubgroupHTML(args) {
  const d = subgroupData(args);
  const rows = args.subgroup.groupNames.map((g, i) => {
    const r = args.subgroup.groups[g];
    const [group, k, ...cells] = d.rows[i];
    const left = r.kLeftOut > 0 ? ` (${r.kLeftOut} left out)` : "";
    return `<tr><td>${escapeHTML(group)}</td><td>${k}${left}</td>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`;
  }).join("");
  return `<b>Subgroup analysis:${hBtn("diag.subgroup")}</b><br>
    <table border="1">
      <tr><th>Group</th><th>k</th><th>Effect</th><th>${seName(args.profile)}</th><th>${args.ciLevel ?? "95"}% CI</th><th>τ²</th><th>I²</th></tr>
      ${rows}
    </table>
    <div class="reg-note">${d.note}</div>`;
}

// args: { m, studies, ciLevel }, used with a GLMM
export function buildSubgroupHTML(subgroup, profile, hasClusters, args = {}) {
  if (subgroup.isGLMM) return buildGLMMSubgroupHTML({ ...args, subgroup, profile });
  const noGroupWarn = subgroup.kNoGroup > 0
    ? `<div class="reg-note reg-warn">⚠ ${subgroup.kNoGroup} ${subgroup.kNoGroup === 1 ? "study" : "studies"} excluded from subgroup analysis (no group label assigned).</div>`
    : "";
  const clusterNote = hasClusters
    ? `<div class="reg-note" style="color:var(--fg-muted);margin:2px 0 6px">ℹ Cluster-robust SE is not applied within subgroups.</div>`
    : "";
  const rows = subgroup.groupNames.map(g => {
    const r = subgroup.groups[g];
    return `<tr>
      <td>${escapeHTML(g)}</td>
      <td>${r.k}</td>
      ${subgroupCells(r, profile).map(c => `<td>${c}</td>`).join("")}
    </tr>`;
  }).join("");
  return `${clusterNote}${noGroupWarn}<b>Subgroup analysis:${hBtn("diag.subgroup")}</b><br>
    <table border="1">
      <tr><th>Group</th><th>k</th><th>Effect</th><th>${seName(profile)}</th><th>${args.ciLevel ?? "95"}% CI</th><th>τ²</th><th>I²</th></tr>
      ${rows}
      <tr>
        <td colspan="7" style="font-size:0.92em;color:var(--fg-muted)">
          <em>Q</em><sub>total</sub>(${subgroup.k - 1}) = ${fmt(subgroup.Qtotal)}
          &ensp;·&ensp;
          <em>Q</em><sub>within</sub>(${subgroup.k - subgroup.G}) = ${fmt(subgroup.Qwithin)}
        </td>
      </tr>
      <tr style="font-weight:bold;">
        <td colspan="7"><em>Q</em><sub>between</sub>(${subgroup.df}) = ${fmt(subgroup.Qbetween)}, <em>p</em> ${fmtPval(subgroup.p)}</td>
      </tr>
    </table>`;
}

// -----------------------------------------------------------------------------
// renderGoshInfo(result, note)
// -----------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// renderPermResults — render permutation test p-values into #permResults.
// ---------------------------------------------------------------------------
export function renderPermResults(permResult, reg) {
  const el = document.getElementById("permResults");
  if (!el) return;

  const { QM_dist, nPerm, nMods } = permResult;

  const omniP   = permPval(QM_dist, reg.QM);
  const omniLabel = reg.QMdist === "F"
    ? `F(${reg.QMdf}, ${reg.QEdf})`
    : `χ²(${reg.QMdf})`;

  let modRows = "";
  if (nMods > 0 && Array.isArray(reg.modTests)) {
    modRows = reg.modTests.map((mt, mi) => {
      if (mt.QMdf === 0 || !mt.colIdxs || mt.colIdxs.length === 0)
        return `<tr><td>${escapeHTML(mt.name)}</td><td colspan="2"><i>${noTermTest(mt)}</i></td></tr>`;
      const mp = permModPval(permResult, mi, mt.QM);
      const dfLabel = reg.QMdist === "F"
        ? `F(${mt.QMdf}, ${reg.QEdf})`
        : `χ²(${mt.QMdf})`;
      return `<tr>
        <td>${escapeHTML(mt.name)}</td>
        <td>${fmt(mt.QM)} (${dfLabel})</td>
        <td><strong>${escapeHTML(fmtP(mp))}</strong></td>
      </tr>`;
    }).join("");
  }

  const modTable = nMods > 1 && modRows
    ? `<details style="margin-top:6px">
        <summary style="cursor:pointer;color:var(--fg-muted)">Per-moderator permutation <em>p</em>-values</summary>
        <table class="reg-table" style="margin-top:4px">
          <thead><tr><th>Moderator</th><th><em>Q</em>M (${reg.QMdist ?? "χ²"})</th><th>Perm <em>p</em></th></tr></thead>
          <tbody>${modRows}</tbody>
        </table>
      </details>`
    : "";

  el.innerHTML = `
    <div class="perm-results-block">
      <strong>Permutation <em>Q</em>M ${omniLabel} = ${fmt(reg.QM)}</strong>
      &nbsp;&mdash;&nbsp;
      permutation <em>p</em> <strong>${escapeHTML(fmtPval(omniP))}</strong>
      <span class="reg-note" style="display:inline;margin-left:8px">(${nPerm} permutations, τ² re-estimated per permutation)</span>
    </div>
    ${_noteHTML(permutationClusterNote(reg))}
    ${modTable}`;
}

// note: inverseVarianceNote(), with a GLMM
export function renderGoshInfo(result, note = "") {
  const el = document.getElementById("goshInfo");
  if (!el) return;
  const { count, k, sampled } = result;
  const sampleNote = sampled
    ? ` (random sample of ${count.toLocaleString()} of ${(Math.pow(2, k) - 1).toLocaleString()} possible subsets)`
    : ` (all ${count.toLocaleString()} non-empty subsets)`;
  el.innerHTML = `<p class="gosh-info">GOSH plot: ${k} studies, fixed-effect model${sampleNote}.${note ? ` ${escapeHTML(note)}` : ""}</p>`;
}

