// =============================================================================
// report.js — HTML report builder and export
// =============================================================================
// Assembles a self-contained, printable HTML report from the last completed
// analysis state and exposes helpers to download it or open a print preview.
//
// Exports
// -------
//   buildReport(args) → string
//     Serialises the current analysis into a full HTML document with embedded
//     styles, SVG plots, and statistics tables.
//
//   downloadHTML(args)
//     Calls buildReport(), wraps the result in a Blob, and triggers a download.
//
//   openPrintPreview(args)
//     Calls buildReport() and opens the result in a new browser tab ready for
//     window.print().
//
//   buildNetworkReport(args) → string
//     The report of Network mode, from the tables of networkReportTables().
//
// args shape (appState.reportArgs in ui.js; its main fields):
//   { studies, m, profile, reg, tf, egger, begg, fatpet, fsn, tes,
//     influence, subgroup, method, ciMethod, useTF, mAdjusted,
//     pcurve, puniform,
//     forestOptions }   ← forestOptions = { ciMethod, profile, pageSize, theme }
//
// Dependencies
// ------------
//   format.js    escHTML
//   citations.js collectCitations(), networkCitations(), references()
//   plots.js     drawForest(), drawNetworkForest(), drawNetworkRanks()
//   io.js        downloadBlob()
//   constants.js Z_95
//   export.js    serializeSVG(), liveSVG(), collectPagedSVGs()

import { escHTML } from "../core/format.js";
import { effectProfiles } from "../core/profiles.js";
import { drawForest, drawCumulativeForest, drawCaterpillarPlot, drawBlupPlot, drawRoBTrafficLight, drawNetworkForest, drawNetworkRanks } from "../plots/plots.js";
import { downloadBlob } from "./io.js";
import { adjustPvals } from "../stats/regression.js";
import { serializeSVG, liveSVG, plotShown, collectPagedSVGs, hasLightColours } from "./export.js";
import { collectCitations, networkCitations, references } from "./citations.js";
import { summaryData, pubBiasData, pCurveData, puniformData, selModelData,
         influenceData, subgroupData, studyTableData, conversionData, regressionData,
         regressionFittedData, locationScaleData, locationScaleNote, permutationData, regressionProblem,
         rveData, threeLevelData, sensitivityData, LOO_TOO_FEW, figureTexts, ciMethodName,
         poolingLabel, pooledK,
         bayesData, bayesSensitivityData, cellRich,
         networkReportArgs, networkReportTables, networkReportLine, networkFigureTexts, networkHasRankPlot, networkCellLines, networkNoteLines, isLeagueDiagonal } from "./sections.js";

// serializeSVG, liveSVG and collectPagedSVGs are imported from export.js.

// ---------------------------------------------------------------------------
// Formatting helpers (plain-text core in format.js; wrappers add HTML escaping)
// ---------------------------------------------------------------------------
const esc = escHTML;
// Render a string that may contain <em>…</em> spans as safe HTML.
// Uses cellRich() from sections.js so the parsing logic lives in one place.
function renderRich(s) {
  return cellRich(s).map(r => r.italic ? `<em>${esc(r.text)}</em>` : r.sub ? `<sub>${esc(r.text)}</sub>` : esc(r.text)).join("");
}

// buildTableAPA(tableNum, subtitle, headers, rows, note) → HTML string
// APA 7th edition table: numbered bold title, italic subtitle, three horizontal
// rules only (no vertical lines, no zebra), and a "Note." paragraph in tfoot.
//   tableNum  number   — sequential table number (from nextTable() in buildReport)
//   subtitle  string   — italic descriptor shown below the bold "Table N" line
//   headers   string[] — header cell text (HTML-safe)
//   rows      string[] — pre-built <tr>…</tr> strings
//   note      string   — content after "Note." in tfoot; omit or pass "" to skip
// An interval or a p-value is not broken over two lines. The text stays the same.
const keepTogether = rows => rows.replace(/\[[^\][<>]*, [^\][<>]*\]|(?<=<td>)&[lg]t; \.\d+(?=<\/td>)/g,
  s => `<span class="nowrap">${s}</span>`);
// A wide table has a smaller font, so that it fits on a page
const apaTable = (nCols, inner, wide = nCols > 8) =>
  `<div class="apa-table-wrap"><table class="apa-table${wide ? " apa-table--wide" : ""}">${inner}</table></div>`;

// wide: the small font, also with few columns. grouped: the rows are in several <tbody class="apa-group">, which a page break does not cut;
// a row that starts another group begins with </tbody><tbody class="apa-group">
export function buildTableAPA(tableNum, subtitle, headers, rows, note = "", { wide, grouped = false } = {}) {
  const head = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>`;
  const body = `<tbody${grouped ? ` class="apa-group"` : ""}>${keepTogether(rows.join(""))}</tbody>`;
  const foot = note
    ? `<tfoot><tr><td colspan="${headers.length}"><span class="apa-note"><em>Note.</em> ${note}</span></td></tr></tfoot>`
    : "";
  return `
<p class="apa-table-title">Table ${tableNum}</p>
<p class="apa-table-subtitle">${esc(subtitle)}</p>
${apaTable(headers.length, head + body + foot, wide)}`;
}

// buildFigureAPA(figNum, title, svgStrings, note) → HTML string
// APA 7th edition figure: bold "Figure N" label, italic title, one SVG div
// per page/panel, and an optional "Note." paragraph below the last panel.
//   figNum     number   — sequential figure number (from nextFigure() in buildReport)
//   title      string   — italic descriptive title (HTML-safe)
//   svgStrings string[] — one serialised SVG string per page/panel
//   note       string   — content after "Note."; omit or pass "" to skip
export function buildFigureAPA(figNum, title, svgStrings, note = "") {
  const panels = svgStrings.filter(Boolean);
  if (!panels.length) return "";
  const noteBlock = note
    ? `<p class="apa-figure-note"><em>Note.</em> ${note}</p>`
    : "";
  return `
<div class="apa-figure${panels.length > 1 ? "" : " apa-figure--single"}">
<p class="apa-figure-num">Figure ${figNum}</p>
<p class="apa-figure-title">${esc(title)}</p>
${panels.map(s => `<div class="svg-wrap">${s}</div>`).join("\n")}
${noteBlock}
</div>`;
}

// ---------------------------------------------------------------------------
// Section builders
// ---------------------------------------------------------------------------

// An analysis without a result: the reason under its heading
const problemSection = (title, problem, severity = "info") => `
<section>
  <h2>${esc(title)}</h2>
  ${convWarn({ severity, text: problem })}
</section>`;

// Returns an HTML warning chip (ℹ for severity "info", ⚠ otherwise), or "" when there is no badge.
function convWarn(badge) {
  if (!badge) return "";
  return `<p class="convergence-warning">${badge.severity === "info" ? "ℹ" : "⚠"} ${esc(badge.text)}</p>`;
}

// sectionSummary(args) → HTML string
// Builds the "Summary" <section> of the exported report.
// Renders two tables: (1) analysis settings (effect type, τ² estimator,
// CI method, k), and (2) pooled statistics (FE/RE estimates, CI, prediction
// interval, τ², I², H²-CI, Q and dist-statistic).
// All estimates are back-transformed through profile.transform() before
// formatting, so OR/RR/HR are displayed on their natural (ratio) scale.
// Trim-fill adjusted RE is included as an extra row when useTF and mAdjusted
// are both truthy.
function sectionSummary(args) {
  const { m, profile, method, ciMethod, tf, studies, nextTable } = args;
  const methodLabel = poolingLabel(m, method);
  const ciLabel     = ciMethodName(ciMethod);

  const settingsProse = `<p class="meta-line">
    Effect type: ${esc(profile.label)} &nbsp;·&nbsp;
    Pooling: ${esc(methodLabel)} &nbsp;·&nbsp;
    CI method: ${esc(ciLabel)} &nbsp;·&nbsp;
    k = ${pooledK(m, studies)}${m.kLeftOut > 0 ? ` (${m.kLeftOut} left out)` : ""}${tf.length > 0 ? ` + ${tf.length} imputed (trim &amp; fill)` : ""}
  </p>`;

  const d = summaryData(args);
  const statsRows = d.rows.map(([label, value], i) => {
    const valCell = i === d.reRowIdx ? `<strong>${renderRich(value)}</strong>` : renderRich(value);
    return `<tr><td>${renderRich(label)}</td><td>${valCell}</td></tr>`;
  });
  const statsTable = buildTableAPA(nextTable(), d.subtitle, d.headers, statsRows, renderRich(d.note));

  return `
<section>
  <h2>Summary</h2>
  ${settingsProse}
  ${convWarn(d.missingR)}${convWarn(d.conversion)}${convWarn(d.cluster)}${convWarn(d.convergence)}${statsTable}
</section>`;
}

// sectionPubBias(args) → HTML string
// Builds the "Publication Bias" <section> of the exported report.
// Renders a three-column table (test, statistic, p-value) covering:
//   Egger's test (intercept), Begg's test (rank correlation τ),
//   FAT (funnel asymmetry test β₁), PET (effect at SE → 0).
// Followed by fail-safe N paragraph (Rosenthal + Orwin) and trim-and-fill
// status. PET estimate is back-transformed through profile.transform().
// "NA (k < 3)" is shown for any test that requires at least 3 studies.
function sectionPubBias(args) {
  const { nextTable, nextFigure } = args;

  const d = pubBiasData(args);
  const lines = d.lines.map(line => `<p>${esc(line)}</p>`).join("\n  ");

  const rows = d.rows.map(([t, s, p]) =>
    `<tr><td>${renderRich(t)}</td><td>${renderRich(s)}</td><td>${renderRich(p)}</td></tr>`);
  const table = buildTableAPA(nextTable(), "Tests of Publication Bias",
    d.headers, rows, renderRich(d.note));

  const { funnelSVG } = args;
  const funnelFig = funnelSVG
    ? buildFigureAPA(nextFigure(), figureTexts(args).funnel[0], [funnelSVG], esc(figureTexts(args).funnel[1]))
    : "";

  return `
<section>
  <h2>Publication Bias</h2>
  ${table}
  ${lines}
  ${funnelFig}
</section>`;
}

function sectionPCurve(pcurve, nextTable) {
  const d = pCurveData(pcurve);
  if (!d) return "";
  if (d.problem) return problemSection("P-curve (Simonsohn et al., 2014)", d.problem);
  const rows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  return `
<section>
  <h2>P-curve (Simonsohn et al., 2014)</h2>
  <p class="meta-line">${renderRich(d.kLine)}  ·  Verdict: <strong>${esc(d.verdict)}</strong></p>
  ${buildTableAPA(nextTable(), "P-curve Test Statistics", d.headers, rows, renderRich(d.note))}
</section>`;
}

function sectionPUniform(puniform, m, profile, nextTable, widthCiLabel = "95% CI") {
  const d = puniformData({ puniform, m, profile, ciLevel: widthCiLabel.replace("% CI", "") });
  if (!d) return "";
  if (d.problem) return problemSection("P-uniform (van Assen et al., 2015)", d.problem);
  const rows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  return `
<section>
  <h2>P-uniform (van Assen et al., 2015)</h2>
  <p class="meta-line">${renderRich(d.kLine)}</p>
  ${buildTableAPA(nextTable(), "P-uniform Bias-Corrected Estimates", d.headers, rows, renderRich(d.note))}
</section>`;
}

// sectionSelectionModel(sel, profile, selLabel, nextTable, ciLevel) → HTML string
function sectionSelectionModel(sel, profile, selLabel, nextTable, ciLevel, ivMethod) {
  const d = selModelData({ sel, profile, selLabel, ciLevel, ivMethod });
  if (!d) return "";
  if (d.problem) return problemSection(d.title, d.problem, d.severity);
  const htmlRows = d.rows.map(r => r.length < d.nCols
    ? `<tr><td>${renderRich(r[0])}</td><td colspan="${d.nCols - 1}">${renderRich(r[1])}</td></tr>`
    : `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  return `
<section>
  <h2>${d.title}</h2>
  <p class="meta-line">${renderRich(d.metaLine)}</p>
  ${convWarn(d.convergence)}${buildTableAPA(nextTable(), "Selection Model Results", d.headers, htmlRows, renderRich(`${d.note} ${d.interpNote}`))}
</section>`;
}

function sectionInfluence(influence, k, nextTable, args) {
  if (!influence || !influence.length) return "";
  const d = influenceData({ ...args, influence, studies: Array.from({ length: k }, () => ({ filled: false })) });
  const apaRows = d.rows.map((r, i) => {
    const cls = d.flagged[i] ? ' class="flagged"' : "";
    return `<tr${cls}>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
  });
  return `
<section>
  <h2>Influence Diagnostics</h2>
  ${buildTableAPA(nextTable(), "Leave-One-Out Influence Diagnostics", d.headers, apaRows, renderRich(d.note))}
</section>`;
}

function sectionSensitivity(args, nextTable) {
  const d = sensitivityData(args);
  if (!d) return "";

  const looRows = d.loo.rows.map((r, i) => {
    const flag = d.loo.sigChanges[i] ? ` title="Removing this study changes statistical significance"` : "";
    const mark = d.loo.sigChanges[i] ? " *" : "";
    return `<tr${flag}><td>${renderRich(r[0])}${mark}</td>${r.slice(1).map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
  });
  const looSection = d.loo.rows.length > 0
    ? buildTableAPA(nextTable(), "Leave-one-out analysis", d.loo.headers, looRows, d.loo.note)
    : `<p class="table-note">${LOO_TOO_FEW}</p>`;

  const estRows = d.est.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  const estSection = buildTableAPA(nextTable(), d.est.tableName, d.est.headers, estRows, d.est.note);

  return `
<section>
  <h2>Sensitivity Analysis</h2>
  ${looSection}
  ${estSection}
</section>`;
}

function sectionSubgroup(args, nextTable) {
  const d = subgroupData(args);
  if (!d) return "";
  const apaRows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  const note = renderRich(d.note);
  return `
<section>
  <h2>Subgroup Analysis</h2>
  ${buildTableAPA(nextTable(), d.subtitle, d.headers, apaRows, note)}
</section>`;
}

function sectionStudyTable(args) {
  const { studies, m, profile, nextTable, ciLevel, excluded } = args;
  const d = studyTableData({ studies, m, profile, ciLevel: ciLevel ?? "95", excluded });
  const bodyRows = d.rows.map((r, i) => {
    const cls = d.filled[i] ? ' class="imputed"' : "";
    return `<tr${cls}>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
  });
  const ncols = d.headers.length;
  const pooled = keepTogether(`<tr class="pooled">${d.pooledRow.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  const head = `<thead><tr>${d.headers.map(h => `<th>${renderRich(h)}</th>`).join("")}</tr></thead>`;
  const body = `<tbody>${keepTogether(bodyRows.join(""))}</tbody>`;
  const foot = `<tfoot>
    ${pooled}
    <tr><td colspan="${ncols}"><span class="apa-note"><em>Note.</em> ${esc(d.note)}</span></td></tr>
  </tfoot>`;
  return `
<section>
  <h2>Study-Level Results</h2>
  <p class="apa-table-title">Table ${nextTable()}</p>
  <p class="apa-table-subtitle">${d.subtitle}</p>
  ${apaTable(ncols, head + body + foot)}
</section>`;
}

// Means and SDs from a median, SE or CI: what the studies report, and what is used. "" if every mean and SD was typed
function sectionConversion(args, nextTable) {
  const d = conversionData(args);
  if (!d) return "";
  return `
<section>
  <h2>${esc(d.title)}</h2>
  ${buildTableAPA(nextTable(), d.subtitle, d.headers, d.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`), esc(d.note))}
</section>`;
}

function sectionRegression(reg, args, nextTable, widthCiLabel = "95% CI", adjPs = null, mccLabel = "") {
  const d = regressionData({ ...args, ciLevel: widthCiLabel.replace("% CI", ""), adjPs, mccLabel });
  if (!d) return "";
  if (d.problem) return `
<section>
  <h2>Meta-Regression</h2>
  ${convWarn(d.problem)}${d.studyNote ? `<p class="meta-line">${esc(d.studyNote)}</p>` : ""}
</section>`;

  const coefRows = d.coef.rows.map((r, j) => {
    const cls = j === 0 ? ' class="intercept"' : "";
    return `<tr${cls}>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
  });
  const coefTable = buildTableAPA(nextTable(), "Meta-Regression Coefficients", d.coef.headers, coefRows, renderRich(d.coef.note));
  const modTestsTable = d.modTests
    ? `<h3>Per-moderator omnibus tests</h3>
  ${buildTableAPA(nextTable(), "Per-Moderator Omnibus Tests",
    d.modTests.headers,
    d.modTests.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`),
    renderRich(d.modTests.note))}`
    : "";

  const fd = regressionFittedData(reg);
  const fittedTable = fd
    ? `<h3>Fitted values &amp; residuals</h3>
  ${buildTableAPA(nextTable(), "Meta-Regression Fitted Values and Residuals",
    fd.headers,
    fd.rows.map(({ cells, flag }) => {
      const flagAttr = flag ? ' class="outlier"' : "";
      return `<tr${flagAttr}>${cells.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
    }),
    renderRich(fd.note))}`
    : "";

  return `
<section>
  <h2>Meta-Regression</h2>
  <p class="meta-line">${renderRich(d.metaLine + d.metaExtra)}</p>
  ${convWarn(d.convergence)}${coefTable}
  ${modTestsTable}
  ${fittedTable}
</section>`;
}

function sectionBayes(args) {
  const { nextTable, nextFigure, sensitivityRows, svgBayesMu, svgBayesTau } = args;
  const d = bayesData(args);
  if (!d) return "";
  if (d.problem) return `
<section>
  <h2>Bayesian Meta-Analysis</h2>
  ${convWarn({ severity: "warn", text: d.problem })}
</section>`;
  if (!svgBayesMu && !svgBayesTau) return "";
  const bodyRows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  const table    = buildTableAPA(nextTable(), d.tableName, d.headers, bodyRows, renderRich(d.note));   // numbered first
  const sensD    = bayesSensitivityData(sensitivityRows, args.profile, args.ciLevel);
  const sensitivitySection = sensD ? (() => {
    const sensRows = sensD.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
    return `<h3>Prior Sensitivity Analysis</h3>
  ${buildTableAPA(nextTable(), sensD.tableName, sensD.headers, sensRows, renderRich(sensD.note))}`;
  })() : "";
  const plotMu = svgBayesMu
    ? buildFigureAPA(nextFigure(), `Posterior distribution of pooled effect μ (${d.profileLabel})`, [svgBayesMu], esc(d.muPriorNote))
    : "";
  const plotTau = svgBayesTau
    ? buildFigureAPA(nextFigure(), "Posterior distribution of between-study standard deviation τ", [svgBayesTau], esc(d.tauPriorNote))
    : "";
  return `
<section>
  <h2>Bayesian Meta-Analysis</h2>
  <p class="meta-line">${esc(d.priorLine)}</p>
  ${table}
  ${sensitivitySection}
  ${plotMu}
  ${plotTau}
</section>`;
}

function sectionRve(args, nextTable) {
  const d = rveData(args);
  if (!d) return "";
  if (d.problem) return problemSection("Robust Variance Estimation (RVE)", d.problem, "warn");
  const bodyRows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  return `
<section>
  <h2>Robust Variance Estimation (RVE)</h2>
  ${buildTableAPA(nextTable(), "RVE Pooled Estimate", d.headers, bodyRows, renderRich(d.note))}
</section>`;
}

function sectionThreeLevel(args, nextTable) {
  const d = threeLevelData(args);
  if (!d) return "";
  if (d.problem) return problemSection("Three-Level Meta-Analysis", d.problem, "warn");
  const bodyRows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  return `
<section>
  <h2>Three-Level Meta-Analysis</h2>
  ${convWarn(d.convergence)}${buildTableAPA(nextTable(), "Three-Level Model Estimates", d.headers, bodyRows, renderRich(d.note))}
</section>`;
}

function sectionLocationScale(ls, args, nextTable, widthCiLabel = "95% CI") {
  const d = locationScaleData(ls, widthCiLabel.replace("% CI", ""), locationScaleNote(args), args.studies);
  if (!d) return "";
  if (d.problem) return `
<section>
  <h2>Location-Scale Model</h2>
  ${convWarn(d.problem)}${d.studyNote ? `<p class="meta-line">${esc(d.studyNote)}</p>` : ""}
</section>`;
  if (!d) return "";

  const locRows = d.locCoef.rows.map((r, j) => {
    const cls = j === 0 ? ' class="intercept"' : "";
    return `<tr${cls}>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
  });
  const scaleRows = d.scaleCoef.rows.map((r, j) => {
    const cls = j === 0 ? ' class="intercept"' : "";
    return `<tr${cls}>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`;
  });
  const locTable   = buildTableAPA(nextTable(), "Location Model Coefficients",   d.locCoef.headers,   locRows,   renderRich(d.locCoef.note));
  const scaleTable = buildTableAPA(nextTable(), "Scale Model Coefficients",       d.scaleCoef.headers, scaleRows, renderRich(d.scaleCoef.note));
  const modTestsTable = d.modTests
    ? `<h3>Per-moderator tests</h3>
  ${buildTableAPA(nextTable(), "Location-Scale Tests per Moderator", d.modTests.headers,
    d.modTests.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`),
    renderRich(d.modTests.note))}`
    : "";
  const fittedTable = d.fitted
    ? `<h3>Fitted values &amp; study-specific τ²ᵢ</h3>
  ${buildTableAPA(nextTable(), "Location-Scale Fitted Values", d.fitted.headers,
    d.fitted.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`),
    renderRich(d.fitted.note))}`
    : "";

  return `
<section>
  <h2>Location-Scale Model</h2>
  <p class="meta-line">${renderRich(d.metaLine)}</p>
  ${convWarn(d.convergence)}${convWarn(d.better)}${convWarn(d.equal)}${locTable}
  ${scaleTable}
  ${modTestsTable}
  ${fittedTable}
</section>`;
}

function sectionPermutation(permResult, reg, nextTable) {
  if (!permResult || !reg) return "";
  const d = permutationData(permResult, reg);
  if (!d) return "";

  const rows = d.rows.map(r => `<tr>${r.map(c => `<td>${renderRich(c)}</td>`).join("")}</tr>`);
  const table = buildTableAPA(nextTable(), "Permutation Test Results", d.headers, rows, esc(d.note));
  return `
<section>
  <h2>Permutation Test</h2>
  ${table}
</section>`;
}

// name: of a moderator, as the user typed it. The heading is in capitals, the name is not
function sectionPlot(label, svgStrings, nextFigure, [title, note], name = "") {
  const filled = svgStrings.filter(Boolean);
  if (!filled.length) return "";
  return `
<section class="plot-section">
  <h2>${esc(label)}${name ? ` — <span class="as-typed">${esc(name)}</span>` : ""}</h2>
  ${buildFigureAPA(nextFigure(), title, filled, esc(note))}
</section>`;
}

// ---------------------------------------------------------------------------
// Embedded CSS
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Report CSS helpers
// ---------------------------------------------------------------------------
// CSS variables resolved from the current app theme. Injected as a :root {}
// block ahead of _REPORT_STATIC_CSS so the structural rules can use var(--).
// Every text colour has a contrast of 4.5 or more with every background that it can stand on (tested).
function _reportCSSVars(isLight) {
  const v = isLight ? {
    bodyBg:         "#f5f5f8",
    bodyColor:      "#1a1a1a",
    metaColor:      "#6b6b6b",
    h2Color:        "#555",
    h2Border:       "#d0d0d0",
    sectionBg:      "#ffffff",
    sectionBorder:  "#ddd",
    tdColor:        "#222",
    imputedColor:   "#6b6b6b",
    pooledColor:    "#6a5000",
    pooledBg:       "#fffff0",
    pooledBorder:   "#bbb",
    interceptColor: "#666",
    flaggedBg:      "#fff5f5",
    metaLine:       "#555",
    noteColor:      "#6b6b6b",
    warnColor:      "#c0392b",
  } : {
    bodyBg:         "#121212",
    bodyColor:      "#eee",
    metaColor:      "#8c8c8c",
    h2Color:        "#8c8c8c",
    h2Border:       "#2e2e2e",
    sectionBg:      "#1a1a1a",
    sectionBorder:  "#333",
    tdColor:        "#ddd",
    imputedColor:   "#8c8c8c",
    pooledColor:    "#ffd740",
    pooledBg:       "#1e1e10",
    pooledBorder:   "#555",
    interceptColor: "#999",
    flaggedBg:      "#2a1a1a",
    metaLine:       "#aaa",
    noteColor:      "#8c8c8c",
    warnColor:      "#ff8a80",
  };
  return `:root {
    --report-body-bg:         ${v.bodyBg};
    --report-body-color:      ${v.bodyColor};
    --report-meta-color:      ${v.metaColor};
    --report-h2-color:        ${v.h2Color};
    --report-h2-border:       ${v.h2Border};
    --report-section-bg:      ${v.sectionBg};
    --report-section-border:  ${v.sectionBorder};
    --report-td-color:        ${v.tdColor};
    --report-imputed-color:   ${v.imputedColor};
    --report-pooled-color:    ${v.pooledColor};
    --report-pooled-bg:       ${v.pooledBg};
    --report-pooled-border:   ${v.pooledBorder};
    --report-intercept-color: ${v.interceptColor};
    --report-flagged-bg:      ${v.flaggedBg};
    --report-meta-line:       ${v.metaLine};
    --report-note-color:      ${v.noteColor};
    --report-warn-color:      ${v.warnColor};
  }`;
}

// Structural CSS for the standalone HTML report, written into the report itself
const _REPORT_STATIC_CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    body {
      font-family: Arial, sans-serif;
      background: var(--report-body-bg);
      color: var(--report-body-color);
      margin: 0;
      padding: 24px 32px;
      font-size: 14px;
    }
    h1 { font-size: 1.4em; margin: 0 0 4px 0; }
    h2 {
      font-size: 0.78em;
      font-weight: bold;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--report-h2-color);
      margin: 0 0 12px 0;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--report-h2-border);
    }
    .symbol { text-transform: none; }              /* a capital μ or τ is another letter */
    .as-typed { text-transform: none; }            /* names of the user */
    .report-meta { font-size: 0.82em; color: var(--report-meta-color); margin-bottom: 28px; }
    section {
      background: var(--report-section-bg);
      border: 1px solid var(--report-section-border);
      border-radius: 8px;
      padding: 16px 20px;
      margin-bottom: 24px;
    }
    p { margin: 4px 0; }
    .meta-line { font-size: 0.84em; color: var(--report-meta-line); margin: 0 0 8px 0; }
    .note { font-size: 0.78em; color: var(--report-note-color); margin-top: 6px; }
    .report-warning { color: var(--report-warn-color); }
    .svg-wrap { margin-bottom: 12px; overflow-x: auto; }
    .svg-wrap svg { display: block; }
    .imputed td   { color: var(--report-imputed-color); font-style: italic; }
    .pooled td    {
      color: var(--report-pooled-color);
      font-weight: bold;
      background: var(--report-pooled-bg) !important;
      border-top: 2px solid var(--report-pooled-border);
    }
    .intercept td { color: var(--report-intercept-color); font-style: italic; }
    .flagged td   { background: var(--report-flagged-bg) !important; }
    .apa-table {
      border-collapse: collapse;
      font-size: 0.88em;
      width: 100%;
      max-width: 900px;
    }
    .apa-table thead th {
      border-top: 2px solid var(--report-body-color);
      border-bottom: 1px solid var(--report-body-color);
      background: none;
      color: var(--report-td-color);
      font-weight: bold;
      text-align: left;
      padding: 4px 8px;
    }
    .apa-table td {
      padding: 3px 8px;
      border: none;
      color: var(--report-td-color);
    }
    .apa-table tfoot td {
      border-top: 2px solid var(--report-body-color);
      padding-top: 5px;
    }
    .apa-table:not(:has(tfoot)) > tbody > tr:last-child > td {
      border-bottom: 2px solid var(--report-body-color);
    }
    .apa-table .imputed td  { color: var(--report-imputed-color); font-style: italic; }
    .apa-table .pooled td   { font-weight: bold; background: none !important; border-top: none; color: var(--report-td-color); }
    .apa-table .flagged td  { font-style: italic; }
    .apa-table .intercept td { color: var(--report-intercept-color); font-style: italic; }
    .apa-table-wrap { overflow-x: auto; }
    .apa-table--wide { font-size: 0.78em; }
    .apa-table--wide thead th, .apa-table--wide td { padding-left: 4px; padding-right: 4px; }
    .apa-table--wide .apa-note { font-size: 1em; }
    .apa-table .nowrap  { white-space: nowrap; }
    .long-word          { overflow-wrap: anywhere; }               /* a name without spaces does not run off the page */
    .apa-table-subtitle, .apa-figure-title, .apa-figure-note, .report-warning { overflow-wrap: break-word; }
    .apa-table-title    { font-weight: bold; margin: 16px 0 2px 0; font-size: 0.88em; }
    .apa-table-subtitle { font-style: italic; margin: 0 0 4px 0; font-size: 0.88em; }
    .apa-note           { font-size: 0.82em; color: var(--report-note-color); }
    .apa-note em        { font-style: italic; }
    .apa-figure-num     { font-weight: bold; font-size: 0.88em; margin: 16px 0 2px 0; }
    .apa-figure-title   { font-style: italic; font-size: 0.88em; margin: 0 0 4px 0; }
    .apa-figure-note    { font-size: 0.82em; color: var(--report-note-color); margin-top: 4px; }
    .apa-figure-note em { font-style: italic; }
    .apa-references     { padding-left: 0; list-style: none; }
    .apa-references li  { font-size: 0.85em; color: var(--report-td-color); margin-bottom: 6px;
                          padding-left: 2em; text-indent: -2em; }
    .apa-references a   { color: inherit; }
    .convergence-warning {
      display: flex; align-items: center; gap: 6px;
      padding: 5px 10px; margin: 0 0 8px;
      background: #fff8e1; border: 1px solid #f9a825;
      border-radius: 4px; color: #8a6000;
      font-size: 0.875em; font-weight: 500;
    }
    @media print {
      body { background: #fff; color: #000; padding: 12px 16px; }
      section { background: #fff; border-color: #ccc; page-break-inside: avoid; }
      h2 { color: #444; border-color: #ccc; }
      .imputed td { color: #6b6b6b; }
      .pooled td { color: #6a5000; background: #fffff0 !important; }
      .flagged td { background: #fff5f5 !important; }
      .meta-line { color: #555; }
      .note { color: #6b6b6b; }
      .svg-wrap, .apa-figure--single, tr, .apa-group { break-inside: avoid; }
      tbody.apa-group:last-of-type { break-after: avoid; }          /* the note does not go to the next page alone */
      h1, h2, h3, .meta-line, .apa-table-title, .apa-table-subtitle, .apa-figure-num, .apa-figure-title { break-after: avoid; }
      .apa-figure-note { break-before: avoid; }
      .apa-table tfoot { display: table-row-group; }                      /* else the pooled row and the note are repeated on every page */
      .apa-table-wrap, .svg-wrap { overflow: visible; }
      .apa-table--wide { font-size: 0.72em; }
      .svg-wrap svg { max-width: 100%; max-height: 225mm; height: auto; }
      .apa-table thead th         { border-top-color: #000; border-bottom-color: #000; color: #000; }
      .apa-table tfoot td         { border-top-color: #000; color: #444; }
      .apa-table:not(:has(tfoot)) > tbody > tr:last-child > td { border-bottom-color: #000; }
      .apa-table td               { color: #000; }
      .apa-table .pooled td       { color: #000; font-weight: bold; background: none !important; border-top: none; }
      .apa-table .imputed td      { color: #666; }
      .apa-table-title            { font-weight: bold; color: #000; }
      .apa-table-subtitle         { font-style: italic; color: #000; }
      .apa-note                   { color: #444; }
      .apa-figure-num             { font-weight: bold; color: #000; }
      .apa-figure-title           { font-style: italic; color: #000; }
      .apa-figure-note            { color: #444; }
      .apa-references li          { color: #000; }
      .apa-references a           { color: #000; }
    }
  `;

// Paper is white: a report saved from the dark app prints in the light colours. The plots carry theirs, see serializeSVG() in export.js.
const _PRINT_LIGHT_CSS = () => `
    @media print {
      ${_reportCSSVars(true)}
      ${["fill", "stroke", "color"].map(prop => `svg [style*="--print-${prop}"] { ${prop}: var(--print-${prop}) !important; }`).join("\n      ")}
    }
`;

export function reportCSS() {
  const isLight = hasLightColours();
  return _reportCSSVars(isLight) + _REPORT_STATIC_CSS + (isLight ? "" : _PRINT_LIGHT_CSS());
}

// ---------------------------------------------------------------------------
// Download helper
// ---------------------------------------------------------------------------

// Trigger a browser download of htmlString as a .html file.
// Uses the same Blob / anchor pattern as export.js to ensure Firefox and
// older Safari compatibility (detached-element clicks are silently ignored).
export function downloadHTML(htmlString, filename = "meta-analysis-report.html") {
  downloadBlob(htmlString, filename, "text/html;charset=utf-8");
}

// ---------------------------------------------------------------------------
// Print-preview helper (PDF export)
// ---------------------------------------------------------------------------

// Open the report in a new browser window and immediately invoke the print
// dialog so the user can "Save as PDF" via the browser's built-in PDF printer.
//
// Strategy:
//   1. Open a blank window synchronously (must happen in the same user-gesture
//      tick as the click, otherwise pop-up blockers will suppress it).
//   2. Write the HTML into the new document.
//   3. Wait for all resources (fonts, images embedded in SVGs) to finish
//      loading via the window's load event before calling print().  If the
//      window is already "complete" by the time the listener fires — which can
//      happen when the HTML has no external resources — we call print()
//      immediately.
export function openPrintPreview(htmlString, filename = "meta-analysis-report.html") {
  const win = window.open("", "_blank");
  if (!win) {
    // Pop-up was blocked; fall back to a direct HTML download so the user
    // is not left with a silent failure.
    downloadHTML(htmlString, filename);
    return;
  }

  win.document.open();
  win.document.write(htmlString);
  win.document.close();

  // Use the new window's load event so that inline SVG images (which the
  // browser may decode asynchronously) are fully rendered before printing.
  if (win.document.readyState === "complete") {
    win.print();
  } else {
    win.addEventListener("load", () => win.print(), { once: true });
  }
}

// ---------------------------------------------------------------------------
// sectionGosh(goshResult, nextFigure, [title, note]) → HTML string
// ---------------------------------------------------------------------------
// goshResult — from gosh.js (or null / undefined). The plot is the one on screen; its note names the horizontal axis and the subsets used.
function sectionGosh(goshResult, nextFigure, [title, note]) {
  if (!goshResult || goshResult.error) return "";
  const svgEl = document.getElementById("goshPlot"), svgStr = svgEl ? serializeSVG(svgEl) : "";
  return `
<section>
  <h2>GOSH Plot (Graphical Display of Study Heterogeneity)</h2>
  ${svgStr ? buildFigureAPA(nextFigure(), title, [svgStr], esc(note)) : `<p class="note">Plot image not available.</p>`}
</section>`;
}

// sectionReferences(keys) → HTML string. keys: from collectCitations() or mvCitations()
export function sectionReferences(keys) {
  return `
<section>
  <h2>References</h2>
  <ol class="apa-references">
    ${references(keys).map(ref => `<li>${ref}</li>`).join("\n    ")}
  </ol>
</section>`;
}

// ---------------------------------------------------------------------------
// Network mode
// ---------------------------------------------------------------------------
// The texts of its tables are plain, with names that the user typed: escaped as a whole, and a very long word may break anywhere
const typed = text => String(text).split(" ").map(word => word.length > 20 ? `<span class="long-word">${esc(word)}</span>` : esc(word)).join(" ");

/** A table of networkReportTables(); a table without rows has only its title and note, and no number */
export function networkTableHTML(t, tableNum) {
  const note = networkNoteLines(t).map(typed).join(" <br>");
  if (!t.rows.length) return `<p class="apa-table-subtitle">${typed(t.title)}</p>\n<p class="apa-figure-note"><em>Note.</em> ${note}</p>`;
  // Only the headers, but not those that are names, and the labels of the summary may hold <em>
  const headers = t.headers.map(h => t.nameHeaders ? typed(h) : renderRich(h));
  const cell = (text, r, i) => {
    if (t.id === "summary" && !i) return renderRich(text);
    const html = networkCellLines(t, text, r, i).map(typed).join(" <br>");
    return isLeagueDiagonal(t, r, i) ? `<strong>${html}</strong>` : html;
  };
  const rows = t.rows.map((row, r) =>
    `${r && t.groups?.includes(r) ? `</tbody><tbody class="apa-group">` : ""}<tr>${row.map((text, i) => `<td>${cell(text, r, i)}</td>`).join("")}</tr>`);
  return buildTableAPA(tableNum, t.title, headers, rows, note, { wide: t.nameHeaders || undefined, grouped: !!t.groups });
}

// args: appState.reportArgs after a run in Network mode, with plotTheme, forestPage ({ pageSize, currentPage }) and rankPage ({ currentPage }) of the plots
export function buildNetworkReport(args) {
  const shown = networkReportArgs(args), tables = networkReportTables(args), figure = networkFigureTexts(args);
  const forestSVGs = collectPagedSVGs("networkForestPlot", drawNetworkForest, [args, effectProfiles[args.measure]],
    { pageSize: 30, currentPage: 0, ...args.forestPage, theme: args.plotTheme ?? "default" });
  const rankSVGs = !networkHasRankPlot(args) ? [] : collectPagedSVGs("networkRankPlot", drawNetworkRanks, [args], { currentPage: 0, ...args.rankPage, theme: args.plotTheme ?? "default" });
  const figures = { summary: [[liveSVG("networkGraph")], figure.graph], estimates: [forestSVGs, figure.forest], ranks: [rankSVGs, figure.ranks], funnel: [[liveSVG("networkFunnelPlot")], figure.funnel] };
  let _tblN = 0, _figN = 0;

  const body = [
    convWarn(tables.find(t => t.id === "summary").convergence),
    ...shown.messages.map(message => `<p class="report-warning">⚠ ${typed(message)}</p>`),
    ...tables.map((t, i) => {
      const [svgs, [title, note]] = (tables[i + 1]?.id !== t.id && figures[t.id]) || [[], ["", ""]], plot = svgs.filter(Boolean);   // after the last part of a table
      const parts = [`<section>${networkTableHTML(t, t.rows.length ? ++_tblN : 0)}</section>`, ...(plot.length ? [`<section>${buildFigureAPA(++_figN, title, plot, esc(note))}</section>`] : [])];
      return (t.id === "funnel" ? parts.reverse() : parts).join("\n");             // as on the page: the test of the funnel plot is below it
    }),
    sectionReferences(networkCitations(args)),
  ].filter(Boolean).join("\n");

  const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Network Meta-Analysis Report</title>
  <style>${reportCSS()}</style>
</head>
<body>
  <h1>Network Meta-Analysis Report</h1>
  <p class="report-meta">Generated ${esc(date)} &nbsp;·&nbsp; ${esc(networkReportLine(args))}</p>
  ${body}
</body>
</html>`;
}

export function buildReport(args) {
  const {
    studies, m, profile, reg, ls, tf, influence,
    rveResult, threeLevelResult, rveRho,
    method, ciMethod, forestOptions,
    cumForestOptions, caterpillarOptions, blupOptions, robOptions,
    pcurve, puniform,
    sel, selLabel,
    gosh,
    ciLevel,
    plotTheme,
    mccMethod = "none",
    permResult = null,
  } = args;

  const theme = plotTheme ?? "default";

  const widthCiLabel = (ciLevel ?? "95") + "% CI";

  // Sequential APA counters — tables and figures are numbered independently
  // (APA 7th keeps separate Table N and Figure N sequences).
  // Pass nextTable / nextFigure into section builders so numbering is
  // automatic regardless of which sections are present.
  let _tblN = 0;
  function nextTable()  { return ++_tblN; }
  let _figN = 0;
  function nextFigure() { return ++_figN; }

  const date  = new Date().toLocaleDateString(undefined, {
    year: "numeric", month: "long", day: "numeric",
  });
  const k = studies.filter(d => !d.filled).length;
  const ciLabel = ciMethodName(ciMethod);

  // Collect forest SVGs for every page; other plots read directly from DOM.
  const forestSVGs        = forestOptions
    ? collectPagedSVGs("forestPlot", drawForest, [studies, forestOptions.m ?? m], { ...forestOptions, theme })
    : [];
  const cumForestSVGs     = cumForestOptions
    ? collectPagedSVGs("cumulativePlot", drawCumulativeForest,
        [cumForestOptions.results, cumForestOptions.profile ?? profile], { ...cumForestOptions, theme })
    : [];
  const caterpillarSVGs   = caterpillarOptions
    ? collectPagedSVGs("caterpillarPlot", drawCaterpillarPlot,
        [caterpillarOptions.studies ?? studies, caterpillarOptions.m ?? m, caterpillarOptions.profile ?? profile],
        { ...caterpillarOptions, theme })
    : [];

  const blupSVGs          = blupOptions
    ? collectPagedSVGs("blupPlot", drawBlupPlot, [blupOptions.result, profile], { ...blupOptions, theme })
    : [];

  const robSVGs           = robOptions
    ? collectPagedSVGs("robTrafficLight", drawRoBTrafficLight, [robOptions.studies, robOptions.domains, robOptions.data], { ...robOptions, theme })
    : [];

  // Collect bubble plot SVGs with their moderator names (set via data-moderator
  // on the wrapper div in ui.js).  Falls back to unnamed SVG scan when the
  // attribute is absent so older cached DOM states don't silently drop plots.
  const bubbleSVGs = (() => {
    const c = document.getElementById("bubblePlots");
    if (!c) return [];
    const named = Array.from(c.querySelectorAll("[data-moderator]"))
      .map(el => ({ svg: serializeSVG(el.querySelector("svg")), moderator: el.dataset.moderator }))
      .filter(b => b.svg);
    if (named.length) return named;
    return Array.from(c.querySelectorAll("svg"))
      .map(el => ({ svg: serializeSVG(el), moderator: "" }))
      .filter(b => b.svg);
  })();

  // Multiple comparison correction for per-moderator tests.
  const mccLabel  = mccMethod === "bonferroni" ? "Bonferroni" : mccMethod === "holm" ? "Holm" : "";
  const rawModPs  = Array.isArray(reg?.modTests) ? reg.modTests.map(mt => mt.QMp) : [];
  const adjRegPs  = mccMethod !== "none" && rawModPs.length > 1 && rawModPs.some(isFinite) ? adjustPvals(rawModPs, mccMethod) : null;

  // Augmented args passed to every section builder.
  const rArgs = { ...args, nextTable, nextFigure, funnelSVG: liveSVG("funnelPlot"),
                  svgBayesMu: liveSVG("bayesMuPlot"), svgBayesTau: liveSVG("bayesTauPlot") };

  const figure = figureTexts(args);

  const body = [
    sectionSummary(rArgs),
    sectionPlot("Forest Plot", forestSVGs, nextFigure, figure.forest),
    sectionStudyTable(rArgs),
    sectionConversion(args, nextTable),
    (() => {
      const svg = liveSVG("profileLikTau2Plot");
      if (!svg) return "";
      return `
<section class="plot-section">
  <h2>Profile Likelihood for <span class="symbol">τ²</span></h2>
  ${buildFigureAPA(nextFigure(), figure.profileLik[0], [svg], esc(figure.profileLik[1]))}
</section>`;
    })(),
    sectionBayes(rArgs),
    sectionRve({ ...rArgs, rveResult, rveRho }, nextTable),
    sectionThreeLevel({ ...rArgs, threeLevelResult }, nextTable),
    sectionPubBias(rArgs),
    sectionSensitivity(rArgs, nextTable),
    sectionSubgroup(args, nextTable),
    sectionInfluence(influence, k, nextTable, args),
    sectionPlot("Influence Plot", [liveSVG("influencePlot")], nextFigure, figure.influence),
    sectionPlot("BLUPs", blupSVGs, nextFigure, figure.blup),
    sectionPlot("Baujat Plot", [liveSVG("baujatPlot")], nextFigure, figure.baujat),
    sectionPlot("Normal Q-Q Plot", [liveSVG("qqPlot")], nextFigure, figure.qq),
    sectionPlot("Radial (Galbraith) Plot", [liveSVG("radialPlot")], nextFigure, figure.radial),
    sectionPlot("L’Abbé Plot", [liveSVG("labbePlot")], nextFigure, figure.labbe),
    sectionPlot("Cumulative Forest Plot", cumForestSVGs.length ? cumForestSVGs : [liveSVG("cumulativePlot")], nextFigure, figure.cumForest),
    sectionPlot("Cumulative Funnel Plot", [liveSVG("cumulativeFunnelPlot")], nextFigure, figure.cumFunnel),
    sectionPlot("Orchard Plot", [liveSVG("orchardPlot")], nextFigure, figure.orchard),
    sectionPlot("Caterpillar Plot", caterpillarSVGs.length ? caterpillarSVGs : [liveSVG("caterpillarPlot")], nextFigure, figure.caterpillar),
    sectionPCurve(pcurve, nextTable),
    sectionPlot("P-curve", [liveSVG("pCurvePlot")], nextFigure, figure.pcurve),
    sectionPUniform(puniform, m, profile, nextTable, widthCiLabel),
    sectionPlot("P-uniform", [liveSVG("pUniformPlot")], nextFigure, figure.puniform),
    sectionSelectionModel(sel ?? null, profile, selLabel ?? "", nextTable, args.ciLevel ?? "95", args.ivMethod),
    sectionGosh(gosh ?? null, nextFigure, figure.gosh),
    sectionPlot("Risk-of-bias Traffic Light", robSVGs.length ? robSVGs : [liveSVG("robTrafficLight")], nextFigure, figure.robTraffic),
    sectionPlot("Risk-of-bias Summary", [liveSVG("robSummary")], nextFigure, figure.robSummary),
    sectionLocationScale(ls, args, nextTable, widthCiLabel),
    sectionRegression(reg, args, nextTable, widthCiLabel, adjRegPs, mccLabel),
    sectionPermutation(permResult, reg, nextTable),
    ...(regressionProblem(reg) ? [] : bubbleSVGs).map(({ svg, moderator }) =>
      sectionPlot(
        "Bubble Plot", [svg], nextFigure, figure.bubble(moderator), moderator       // sectionPlot() escapes the texts
      )
    ),
    sectionReferences(collectCitations(args, plotShown)),
  ].join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Meta-Analysis Report</title>
  <style>${reportCSS()}</style>
</head>
<body>
  <h1>Meta-Analysis Report</h1>
  <p class="report-meta">
    Generated ${esc(date)}
    &nbsp;·&nbsp; k = ${pooledK(m, studies)}${tf.length > 0 ? ` + ${tf.length} imputed` : ""}
    &nbsp;·&nbsp; ${esc(profile.label)}
    &nbsp;·&nbsp; ${esc(method)}
    &nbsp;·&nbsp; ${esc(ciLabel)}
  </p>
  ${body}
</body>
</html>`;
}
