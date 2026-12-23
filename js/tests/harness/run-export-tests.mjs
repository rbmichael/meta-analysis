// =============================================================================
// run-export-tests.mjs — Headless buildReport integration tests
// =============================================================================
// Calls buildReport() in a jsdom environment and asserts that every text
// section heading appears in the output.  Catches: section function dropped
// from the body array, section function renamed without updating the call site,
// buildReport() throwing at runtime on fixture data.
//
// Plot sections are image-gated (liveSVG returns "" when getElementById returns
// null in jsdom) and are covered by the static wiring check in run_tests.mjs.
// The Bayes section is image-gated too, so its τ-grid warnings are tested here
// with a posterior plot drawn first.
//
// Usage (standalone):  node js/tests/harness/run-export-tests.mjs
// Usage (orchestrated): import { runExportTests } from '...'
// =============================================================================

import { setup, makeSvg, makeContainer } from "./plot-test-env.mjs";
import { computeStudies, runAnalysisHeadless, buildReportArgs } from "../analysis-headless.js";
import { buildReport, reportCSS, buildTableAPA, buildFigureAPA } from "../../io/report.js";
import { buildDocx, buildDocxBodyXML, docSectionXML, buildMVDocx } from "../../io/docx.js";
import { buildMVReportHTML, mvForestSVGs, mvForestState, initMV } from "../../ui/ui-mv.js";
import { vcalc, mvMeta } from "../../stats/multivariate.js";
import { drawBayesMuPosterior } from "../../plots/plots.js";
import { fmt } from "../../core/format.js";

// Concatenate all <w:t> text runs in an OOXML string.
// Long strings are split across runs; joining gives searchable plain text.
function extractWt(xml) {
  return [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
    .map(m => m[1])
    .join("");
}

// ── Fixture datasets ──────────────────────────────────────────────────────────

// BCG (Colditz 1994) — 13 studies, pre-computed log-OR / vi.
// Used for VH selection, publication-bias tests, and influence diagnostics.
const BCG_LOGRR = [
  { label: 'Aronson 1948',            yi: -0.8893113339202054,  vi: 0.3255847650039614   },
  { label: 'Ferguson & Simes 1949',   yi: -1.5853886572014306,  vi: 0.19458112139814387  },
  { label: 'Rosenthal 1960',          yi: -1.348073148299693,   vi: 0.41536796536796533  },
  { label: 'Hart & Sutherland 1977',  yi: -1.4415511900213054,  vi: 0.020010031902247573 },
  { label: 'Frimodt-Moller 1973',     yi: -0.2175473222112957,  vi: 0.05121017216963086  },
  { label: 'Stein & Aronson 1953',    yi: -0.786115585818864,   vi: 0.0069056184559087574},
  { label: 'Vandiviere 1973',         yi: -1.6208982235983924,  vi: 0.22301724757231517  },
  { label: 'TPT Madras 1980',         yi:  0.011952333523841173, vi: 0.00396157929781773 },
  { label: 'Coetzee & Berjak 1968',   yi: -0.4694176487381487,  vi: 0.056434210463248966 },
  { label: 'Rosenthal 1961',          yi: -1.3713448034727846,  vi: 0.07302479361302891  },
  { label: 'Comstock 1974',           yi: -0.33935882833839015, vi: 0.01241221397155972  },
  { label: 'Comstock & Webster 1969', yi:  0.4459134005713783,  vi: 0.5325058452001528   },
  { label: 'Comstock 1976',           yi: -0.017313948216879493, vi: 0.0714046596839863  },
];

// BCG with year moderator — for meta-regression section.
const BCG_WITH_YEAR = [
  { label: 'Aronson 1948',            yi: -0.8893113339202054,  vi: 0.3255847650039614,   year: 1948 },
  { label: 'Ferguson & Simes 1949',   yi: -1.5853886572014306,  vi: 0.19458112139814387,  year: 1949 },
  { label: 'Rosenthal 1960',          yi: -1.348073148299693,   vi: 0.41536796536796533,  year: 1960 },
  { label: 'Hart & Sutherland 1977',  yi: -1.4415511900213054,  vi: 0.020010031902247573, year: 1977 },
  { label: 'Frimodt-Moller 1973',     yi: -0.2175473222112957,  vi: 0.05121017216963086,  year: 1973 },
  { label: 'Stein & Aronson 1953',    yi: -0.786115585818864,   vi: 0.0069056184559087574,year: 1953 },
  { label: 'Vandiviere 1973',         yi: -1.6208982235983924,  vi: 0.22301724757231517,  year: 1973 },
  { label: 'TPT Madras 1980',         yi:  0.011952333523841173, vi: 0.00396157929781773, year: 1980 },
  { label: 'Coetzee & Berjak 1968',   yi: -0.4694176487381487,  vi: 0.056434210463248966, year: 1968 },
  { label: 'Rosenthal 1961',          yi: -1.3713448034727846,  vi: 0.07302479361302891,  year: 1961 },
  { label: 'Comstock 1974',           yi: -0.33935882833839015, vi: 0.01241221397155972,  year: 1974 },
  { label: 'Comstock & Webster 1969', yi:  0.4459134005713783,  vi: 0.5325058452001528,   year: 1969 },
  { label: 'Comstock 1976',           yi: -0.017313948216879493, vi: 0.0714046596839863,  year: 1976 },
];

// 3-cluster × 2-study — for RVE + three-level sections.
const CLUSTER_DATA = [
  { label: 'C1-S1', yi: 0.10, vi: 0.04, cluster: '1' },
  { label: 'C1-S2', yi: 0.30, vi: 0.05, cluster: '1' },
  { label: 'C2-S1', yi: 0.50, vi: 0.03, cluster: '2' },
  { label: 'C2-S2', yi: 0.70, vi: 0.06, cluster: '2' },
  { label: 'C3-S1', yi: 0.20, vi: 0.04, cluster: '3' },
  { label: 'C3-S2', yi: 0.80, vi: 0.05, cluster: '3' },
];

const BASE_OPTS = {
  method: 'REML', ciMethod: 'normal', alpha: 0.05,
  useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
  isMHorPeto: false, hasClusters: false,
  rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
  modSpec: [], scaleModSpec: [], interactionSpec: [],
  cumulativeOrder: 'input',
  selModeVal: 'mle', selPreset: 'b5', selWeightFn: 'vevea-hedges', selSides: 2,
  selCuts: [0.025, 0.05, 1.0],
  bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
  fsnTrivial: 0.1, fsnDirection: 'auto',
};

// ── Exported test entry point ─────────────────────────────────────────────────

export async function runExportTests() {
  // jsdom + D3 globals required by report.js (document.getElementById, plots.js).
  // collectPagedSVGs() returns [] early when getElementById returns null, so no
  // actual SVG rendering occurs — text sections produce their full HTML output.
  setup();

  let pass = 0;
  let fail = 0;

  function chk(label, ok) {
    if (ok) {
      console.log(`  ✅ ${label}`);
      pass++;
    } else {
      console.log(`  ❌ ${label}: → FAIL`);
      fail++;
    }
  }

  // ── Run 1: BCG (no mods) ──
  // Produces: sel (VH), pubBias tests, influence, summary.
  // Selection model runs because modSpec is empty.
  const bcgStudies = computeStudies(BCG_LOGRR, 'GENERIC');
  const r1 = runAnalysisHeadless(bcgStudies, 'GENERIC', BASE_OPTS);

  // ── Run 2: BCG with year moderator ──
  // Produces: reg (meta-regression).
  // Selection model is skipped (modSpec non-empty) — that's OK, we get it from r1.
  const bcgYearStudies = computeStudies(BCG_WITH_YEAR, 'GENERIC');
  const r2 = runAnalysisHeadless(bcgYearStudies, 'GENERIC', {
    ...BASE_OPTS,
    modSpec: [{ key: 'year', type: 'continuous' }],
  });

  // ── Run 3: cluster data ──
  // Produces: rveResult, threeLevelResult.
  const clStudies = computeStudies(CLUSTER_DATA, 'GENERIC');
  const r3 = runAnalysisHeadless(clStudies, 'GENERIC', {
    ...BASE_OPTS, hasClusters: true,
  });

  // ── Build combined reportArgs ──
  // Merge: summary/pubBias/influence/sel from r1,
  //        reg from r2, rveResult/threeLevelResult from r3.
  const args1 = buildReportArgs(r1);
  const args2 = buildReportArgs(r2);
  const args3 = buildReportArgs(r3);

  const fullArgs = {
    ...args1,
    reg: args2.reg,
    rveResult: args3.rveResult,
    threeLevelResult: args3.threeLevelResult,
    // forestOptions / cumForestOptions / caterpillarOptions stay from args1.
    // In jsdom without SVG elements, collectPagedSVGs() returns [] immediately —
    // no draw function is called, so D3 is not exercised here.
  };

  // ── Call buildReport ──────────────────────────────────────────────────────
  console.log('--- buildReport integration ---');
  let html;
  try {
    html = buildReport(fullArgs);
  } catch (err) {
    console.log(`  ❌ buildReport threw: ${err.message}`);
    fail++;
    const total = pass + fail;
    console.log(`\nFAILED ${pass}/${total} export integration tests`);
    return { pass, fail };
  }

  // ── HTML section-presence assertions ─────────────────────────────────────
  chk('full HTML document returned',         html.startsWith('<!DOCTYPE'));
  chk('sectionSummary — <h2>Summary</h2>',   html.includes('<h2>Summary</h2>'));
  chk('sectionPubBias — Publication Bias',   html.includes('<h2>Publication Bias</h2>'));
  chk('sectionRegression — Meta-Regression', html.includes('<h2>Meta-Regression</h2>'));
  chk('sectionInfluence — Influence Diagnostics',
      html.includes('<h2>Influence Diagnostics</h2>'));
  chk('sectionRve — Robust Variance',        html.includes('Robust Variance'));
  chk('sectionThreeLevel — Three-Level',     html.includes('Three-Level'));
  chk('sectionSelectionModel — Selection Model',
      html.includes('Selection Model'));
  chk('references — FAT-PET (Stanley 2005)', html.includes('Beyond publication bias'));

  // ── buildDocxBodyXML integration ──────────────────────────────────────────
  console.log('--- buildDocxBodyXML integration ---');
  let ooxml;
  try {
    ooxml = buildDocxBodyXML(fullArgs);
  } catch (err) {
    console.log(`  ❌ buildDocxBodyXML threw: ${err.message}`);
    fail++;
    const total = pass + fail;
    console.log(`\nFAILED ${pass}/${total} export integration tests`);
    return { pass, fail };
  }

  // Extract concatenated <w:t> runs so split strings are searchable.
  const wt = extractWt(ooxml);

  chk('DOCX body XML produced',               ooxml.length > 0);
  chk('docSummary — Summary',                 wt.includes('Summary'));
  chk('docPubBias — Publication Bias',        wt.includes('Publication Bias'));
  chk('docRegression — Meta-Regression',      wt.includes('Meta-Regression'));
  chk('docInfluence — Influence Diagnostics', wt.includes('Influence Diagnostics'));
  chk('docRve — Robust Variance',             wt.includes('Robust Variance'));
  chk('docThreeLevel — Three-Level',          wt.includes('Three-Level'));
  chk('docSelectionModel — Selection Model',  wt.includes('Selection Model'));

  // ── Selection models ──────────────────────────────────────────────────────
  // Every kind of model must reach both exports. BCG effects are mostly negative.
  console.log('--- Selection models ---');
  const selArgs = opts => buildReportArgs(runAnalysisHeadless(bcgStudies, 'GENERIC', { ...BASE_OPTS, ...opts }));
  const custom = { selModeVal: 'sensitivity', selPreset: 'custom', selSides: 1, selCuts: [0.05, 1] };
  for (const [name, opts, wanted] of [
    ['Moderate one-sided',  { selModeVal: 'sensitivity', selPreset: 'moderate1' }, ['fixed weights: Moderate (one-sided)', 'negative effects favoured', 'The CI holds only if']],
    ['chosen direction',    { selModeVal: 'sensitivity', selPreset: 'severe1', selDirection: 'positive' }, ['positive effects favoured']],
    ['Severe two-sided',    { selModeVal: 'sensitivity', selPreset: 'severe2' }, ['Severe (two-sided)', 'p-values: two-sided']],
    ['custom weights',      { ...custom, selWeights: [1, 0.37] }, ['fixed weights: Custom', fmt(0.37)]],
    ['estimated weights',   {}, ['Estimated weights (MLE)', 'LRT', 'Log-likelihood']],
    ['half-normal',         { selWeightFn: 'halfnorm' }, ['Half-Normal Selection Model', 'Selection parameter δ', 'Log-likelihood']],
    ['power',               { selWeightFn: 'power' },    ['Power Selection Model', 'Selection parameter δ']],
    ['negative exponential', { selWeightFn: 'negexp' },  ['Negative Exponential Selection Model', 'Selection parameter δ']],
    ['beta',                { selWeightFn: 'beta' },     ['Beta Selection Model', 'Shape a']],
  ]) {
    const args = selArgs(opts);
    const values = [args.sel.mu, args.sel.tau2, args.sel.ci_mu[0]].map(v => fmt(v));
    const outputs = {
      HTML: buildReport(args).replace(/<\/?em>/g, ''),
      DOCX: extractWt(docSectionXML('selModel', args)),
    };
    for (const [fmtName, out] of Object.entries(outputs))
      chk(`${fmtName} — ${name}`, [...wanted, ...values].every(t => out.includes(t)));
  }
  const badArgs = selArgs({ ...custom, selWeights: [1] });
  chk('invalid custom weights: no selection model section, no crash',
      badArgs.sel.error === 'invalid_input' && !buildReport(badArgs).includes('Selection Model Results'));

  // ── Bayesian section with a plot ─────────────────────────────────────────
  // Two distant studies, so τ̂ is far beyond the prior scale. Values checked with bayesmeta.
  console.log('--- Bayesian section ---');
  const fakeImgs = () => [{ blob: {}, rId: 'rId1', svgW: 500, svgH: 340, idx: 1 }];
  makeSvg('bayesMuPlot', 500, 340);
  const farStudies = computeStudies(
    [{ label: 'A', yi: -2, vi: 1 }, { label: 'B', yi: 2, vi: 1 }], 'GENERIC');
  const farArgs = buildReportArgs(runAnalysisHeadless(farStudies, 'GENERIC', BASE_OPTS));
  drawBayesMuPosterior(farArgs.bayesResult, {});
  chk('HTML — posterior mean and SD of τ', buildReport(farArgs).includes('0.574') && buildReport(farArgs).includes('0.360'));
  chk('DOCX — section heading', extractWt(docSectionXML('bayes', { ...farArgs, getImgs: fakeImgs })).includes('Bayesian Meta-Analysis'));

  // ── Plots that no longer apply ────────────────────────────────────────────
  // The app hides them (or their section) but does not erase them. A collapsed section is not hidden.
  console.log('--- Plots in the reports ---');
  class FakeZip {
    files = {};
    file(name, content) { this.files[name] = content; }
    async generateAsync() { return this.files; }
  }
  const realZip = window.JSZip;
  window.JSZip = FakeZip;
  globalThis.Image = class { set src(_) { this.onload(); } };   // jsdom does not load images
  for (const [id, box, title] of [
    ['labbePlot',          'plot-block',      'Abbé plot of event rates'],
    ['profileLikTau2Plot', 'results-section', 'Profile likelihood curve'],
    ['robTrafficLight',    'results-section', 'traffic-light plot'],
    ['robSummary',         'results-section', 'Risk-of-bias summary plot'],
  ]) {
    const div = makeContainer(`box-${id}`), svg = makeSvg(id);
    div.className = box;
    div.append(svg);
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
    const inReports = async () => [buildReport(args1), extractWt((await buildDocx(args1))['word/document.xml'])].map(t => t.includes(title));
    chk(`${id} shown — in both reports`, (await inReports()).every(Boolean));
    div.style.display = 'none';
    chk(`${id} hidden — in neither report`, !(await inReports()).some(Boolean));
  }

  // ── Multivariate mode ─────────────────────────────────────────────────────
  // Runs the real builders. The titles are typed here, not taken from sections.js, so a table that
  // disappears from the shared list fails too.
  console.log('--- Multivariate reports ---');
  // Risk of bias belongs to Standard mode: its domains and plots, left on the page, must stay out.
  ['mvAddRow', 'mvTableBody', 'mvStruct', 'mvAddMod', 'mvModName', 'mvForestPageSize', 'mvForestView', 'mvShowPI'].forEach(makeContainer);
  initMV({ robPlotState: { domains: ['Randomisation'] } });
  document.getElementById('box-robTrafficLight').style.display = '';
  const TITLES = {
    pooled: 'Pooled effect estimates per outcome', mod: 'Meta-regression coefficients',
    het: 'Between-study heterogeneity', cov: 'Between-study covariance matrix',
    cor: 'Between-study correlations', tests: 'Hypothesis tests', studies: 'Individual study effect sizes',
  };
  // B<i> tests escaping. C never varies, so its τ² is 0; B<i> and C are never in the same study.
  const mvRows = [];
  for (let i = 1; i <= 12; i++) {
    mvRows.push({ study_id: `S${i}`, outcome_id: 'A', yi: 0.5 * Math.sin(i), vi: 0.02, dose: i });
    mvRows.push(i % 2
      ? { study_id: `S${i}`, outcome_id: 'B<i>', yi: 0.4 + 0.5 * Math.cos(i), vi: 0.02, dose: i }
      : { study_id: `S${i}`, outcome_id: 'C', yi: 0.1, vi: 0.02, dose: i });
  }
  const dose = [{ key: 'dose', type: 'continuous' }];
  const extra = { rho: 0.35, messages: ['Excluded: S<13> (Invalid input)'] };
  for (const [struct, moderators, want] of [
    ['UN',   [],   ['pooled', 'het', 'cov', 'cor', 'tests', 'studies']],
    ['UN',   dose, ['pooled', 'mod', 'het', 'cov', 'cor', 'tests', 'studies']],
    ['CS',   dose, ['pooled', 'mod', 'het', 'tests', 'studies']],
    ['Diag', [],   ['pooled', 'het', 'tests', 'studies']],
  ]) {
    const res = mvMeta(mvRows, vcalc(mvRows, { rho: 0.5 }), { struct, method: 'REML', moderators });
    const html = buildMVReportHTML(res, mvRows, 0.05, { reportCSS, buildTableAPA, buildFigureAPA, ...extra });
    const xml  = (await buildMVDocx({ res, rows: mvRows, ...extra }))['word/document.xml'];
    const paras = xml.split('</w:p>').map(extractWt);
    const body = html.slice(html.indexOf('<body>'));
    const name = `${struct}${moderators.length ? ' + moderator' : ''}`;

    // "Table N" and the title after it, in document order
    const htmlTables = [...body.matchAll(/Table (\d+)<[\s\S]*?>([^<>\s][^<>]*)</g)].map(m => [+m[1], m[2].trim()]);
    const docxTables = paras.flatMap((t, i) => /^Table \d+$/.test(t) ? [[+t.slice(6), paras[i + 1]]] : []);
    for (const [format, tables] of [['HTML', htmlTables], ['DOCX', docxTables]]) {
      chk(`MV ${name}, ${format} — tables complete and numbered in order`,
        tables.length === want.length && tables.every(([n, title], i) => n === i + 1 && title.startsWith(TITLES[want[i]])));
    }
    const docxText = paras.join('\n');
    chk(`MV ${name} — no markup shown as text`, !body.includes('&lt;sub') && !docxText.includes('&lt;sub'));
    chk(`MV ${name} — outcome names escaped`, body.includes('B&lt;i&gt;') && !body.includes('B<i>') && !xml.includes('B<i>'));
    chk(`MV ${name} — no risk-of-bias figure from Standard mode`, ![body, docxText].some(t => /risk.of.bias/i.test(t)) && !xml.includes('<w:drawing'));
    chk(`MV ${name} — messages and assumed ρ`, [body, docxText].map(t => t.replaceAll('&lt;', '<').replaceAll('&gt;', '>')).every(t =>
      t.includes('⚠ Excluded: S<13> (Invalid input)') && t.includes('assumed within-study correlation ρ = 0.35')) && !body.includes('S<13>') && !xml.includes('S<13>'));
    if (struct === 'Diag')
      chk(`MV ${name} — note about τ² ≈ 0`, body.includes('τ² ≈ 0 for C') && docxText.includes('τ² ≈ 0 for C'));
    if (struct === 'UN')
      chk(`MV ${name} — warning about a correlation without data`, [body, docxText].every(t => t.includes('never reported in the same study')));

    if (struct === 'UN' && !moderators.length) {
      Object.assign(mvForestState, { lastRes: res, lastRows: mvRows, alpha: 0.05, pageSize: 5, viewMode: 'separate' });
      const svgs = mvForestSVGs();  // A: 12 studies = 3 pages; B<i> and C: 6 studies = 2 pages each
      chk('MV forest plots — every page exported', svgs.length === 7 &&
        mvRows.every(r => svgs.some(s => s.includes(`>${r.study_id}<`))));
      mvForestState.viewMode = 'combined';
      chk('MV combined forest plot — every page exported', mvForestSVGs().length === 3);
      mvForestState.lastRes = null;
    }
  }
  window.JSZip = realZip;

  const total = pass + fail;
  console.log(`\n${fail === 0 ? 'PASSED' : 'FAILED'} ${pass}/${total} export integration tests`);

  return { pass, fail };
}

// ── Standalone entry point ────────────────────────────────────────────────────
import { fileURLToPath } from 'url';
import { resolve } from 'path';

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  console.log('\n===== EXPORT INTEGRATION TESTS =====\n');
  const { fail } = await runExportTests();
  if (fail > 0) process.exit(1);
}
