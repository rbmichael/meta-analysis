// =============================================================================
// run-export-tests.mjs — Headless buildReport integration tests
// =============================================================================
// Calls buildReport() in a jsdom environment and asserts that every text
// section heading appears in the output.  Catches: section function dropped
// from the body array, section function renamed without updating the call site,
// buildReport() throwing at runtime on fixture data.
//
// Plot sections are image-gated (liveSVG returns "" when getElementById returns
// null in jsdom) and are covered by the static wiring check in run_tests.mjs,
// except in the GLMM block, which draws the plots first to test their notes.
// The Bayes section is image-gated too, so its τ-grid warnings are tested here
// with a posterior plot drawn first.
//
// Usage (standalone):  node js/tests/harness/run-export-tests.mjs
// Usage (orchestrated): import { runExportTests } from '...'
// =============================================================================

import { setup, makeSvg, makeContainer } from "./plot-test-env.mjs";
import { computeStudies, runAnalysisHeadless, buildReportArgs, runNetworkHeadless } from "../analysis-headless.js";
import { buildReport, reportCSS, buildTableAPA, buildFigureAPA, buildNetworkReport } from "../../io/report.js";
import { buildDocx, buildDocxBodyXML, docSectionXML, buildMVDocx, buildNetworkDocx, buildNetworkDocxBodyXML } from "../../io/docx.js";
import { effectProfiles } from "../../core/profiles.js";
import { buildMVReportHTML, mvForestSVGs, mvForestState, initMV } from "../../ui/ui-mv.js";
import { vcalc, mvMeta } from "../../stats/multivariate.js";
import { goshCompute } from "../../stats/gosh.js";
import { drawBayesMuPosterior, drawFunnel, drawInfluencePlot, drawBaujatPlot, drawQQPlot, drawOrchardPlot, drawGoshPlot, drawLabbe, drawNetworkGraph, drawNetworkForest, drawNetworkRanks, drawNetworkFunnel } from "../../plots/plots.js";
import { fmt, fmtP, fmtP_APA, fmtPct, fmtEst, fmtInterval } from "../../core/format.js";
import { networkTables, networkRanksNote, textTwips } from "../../io/sections.js";
import { readFileSync } from "fs";

// Concatenate all <w:t> text runs in an OOXML string.
// Long strings are split across runs; joining gives searchable plain text.
function extractWt(xml) {
  return [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
    .map(m => m[1])
    .join("");
}

// ── The reports of Network mode ───────────────────────────────────────────────
// Networks and R's numbers from crosscheck_network.json.
const CROSSCHECK = () => JSON.parse(readFileSync(new URL('../crosscheck_network.json', import.meta.url), 'utf8'));
const NETWORK_TITLES = ['Network meta-analysis: ', 'Estimates against ', 'League table', 'Ranking by P-score (equal to SUCRA)', 'Probability of each rank', 'Study contributions to the estimates against ',
  'Leave-one-out', 'Heterogeneity and inconsistency', 'Direct and indirect evidence', 'Designs: heterogeneity and inconsistency', 'Test of small-study effects', 'Study data'];

async function networkReportTests(chk) {
  const json = CROSSCHECK();
  const rowsOf = name => {
    const { rows } = json.networks.find(n => n.name === name);
    return rows.study.map((_, i) => Object.fromEntries(Object.keys(rows).map(key => [key, rows[key][i]])));
  };
  // The arguments of a run, with its plots on the page as after a run
  const network = (rows, measure, opts = {}, pageSize = 30) => {
    const args = { ...runNetworkHeadless(rows, measure, opts), plotTheme: 'default', forestPage: { pageSize, currentPage: 0 } };
    drawNetworkGraph(args, {});
    drawNetworkFunnel(args, {});
    drawNetworkForest(args, effectProfiles[measure], { page: 0, pageSize });
    drawNetworkRanks(args, {});
    return args;
  };
  const parse = html => new window.DOMParser().parseFromString(html, 'text/html');
  const squeeze = s => s.replace(/\s+/g, ' ').trim();
  // Both reports of a run, and their tables as lists of rows of cell texts, the header first
  const reports = args => {
    const html = buildNetworkReport(args), body = buildNetworkDocxBodyXML(args);
    const page = parse(html);
    const tables = [...page.querySelectorAll('table.apa-table')].map(table => ({
      title: table.closest('.apa-table-wrap').previousElementSibling.textContent,
      rows: [...table.querySelectorAll('thead tr, tbody tr')].map(tr => [...tr.cells].map(cell => squeeze(cell.textContent))),
    }));
    const xml = new window.DOMParser().parseFromString(`<root xmlns:w="w" xmlns:r="r" xmlns:wp="wp" xmlns:a="a" xmlns:pic="pic">${body}</root>`, 'application/xml');
    const text = node => [...node.getElementsByTagName('w:t')].map(t => t.textContent).join('');
    const word = [...xml.getElementsByTagName('w:tbl')].map(table => {
      let title = table.previousElementSibling;
      return {
        title: text(title), widths: [...table.getElementsByTagName('w:gridCol')].map(col => Number(col.getAttribute('w:w'))),
        rows: [...table.getElementsByTagName('w:tr')].map(tr => [...tr.getElementsByTagName('w:tc')].map(cell => squeeze(text(cell)))),
      };
    });
    // Which cells are bold, table by table
    const boldHTML = [...page.querySelectorAll('table.apa-table')].map(table => [...table.querySelectorAll('thead tr, tbody tr')].map(tr => [...tr.cells].map(cell => !!cell.querySelector('strong'))));
    const boldWord = [...xml.getElementsByTagName('w:tbl')].map(table => [...table.getElementsByTagName('w:tr')].map(tr => [...tr.getElementsByTagName('w:tc')].map(cell => cell.getElementsByTagName('w:b').length > 0)));
    return { args, html, body, page, xml, tables, word, boldHTML, boldWord, wellFormed: !xml.getElementsByTagName('parsererror').length };
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // HTML and Word have the same tables with the same cells, and no table of Word is wider than the page. markup: names of the data could look like it
  const bothAlike = (name, r, { markup = true } = {}) => {
    chk(`network ${name} — Word is well-formed, and has the tables of the HTML report cell by cell`,
      r.wellFormed && r.tables.length > 0 && same(r.tables, r.word.map(({ title, rows }) => ({ title, rows }))));
    chk(`network ${name} — no Word table is wider than the page`, r.word.length > 0 && r.word.every(t => t.widths.length === t.rows[0].length && t.widths.reduce((a, b) => a + b) <= 9360));
    if (markup)
      chk(`network ${name} — no undefined, NaN or markup in either report`, [r.page.body.textContent.replace(/https:\S+/g, ''), extractWt(r.body)]
        .every(text => !/undefined|NaN|\[object|<\/?(em|span|br|strong)\b/.test(text)));
  };

  // Every pair of treatments of a league table split into parts, once, under its own names, with R's numbers below the diagonal
  const leagueChecks = (name, r, analysis, args, fit) => {
    const { treatments: names, pairs } = analysis, { est, se } = fit, z = 1.959963984540054;
    const parts = r.tables.filter(t => t.title.startsWith('League table'));
    const order = parts.flatMap(t => t.rows[0].slice(1));
    chk(`network ${name} — league: the columns of the parts are the treatments, each once, in the order of the rows`,
      parts.length > 0 && same([...order].sort(), [...names].sort()) && parts.every(t => t.rows[0].length <= 9 && same(t.rows.slice(1).map(row => row[0]), order)));
    const cells = new Map();
    for (const part of parts)
      for (const row of part.rows.slice(1)) part.rows[0].slice(1).forEach((column, j) => cells.set(`${row[0]}|${column}`, (cells.get(`${row[0]}|${column}`) ?? []).concat(row[j + 1])));
    const wrong = [];
    let below = 0;
    order.forEach((row, i) => order.forEach((column, j) => {
      const found = cells.get(`${row}|${column}`);
      if (found?.length !== 1) { wrong.push(`${row} | ${column}: ${found?.length ?? 0} cells`); return; }
      if (i === j) { if (found[0] !== row) wrong.push(`${row}: diagonal ${found[0]}`); return; }
      if (i < j) return;
      below++;
      const a = names.indexOf(column), b = names.indexOf(row);                          // the column treatment against the row treatment
      const k = pairs.a.findIndex((p, m) => p === Math.min(a, b) && pairs.b[m] === Math.max(a, b));
      const value = a < b ? est[k] : -est[k], lo = value - z * se[k], hi = value + z * se[k];
      const expected = `${fmtEst(Math.exp(value))} ${fmtInterval(Math.exp(lo), Math.exp(hi))}`;
      if (found[0] !== expected) wrong.push(`${row} | ${column}: ${found[0]}, R ${expected}`);
    }));
    chk(`network ${name} — league: every cell once, ${below} with R's estimate and interval ${wrong.slice(0, 3).join('; ')}`,
      below === names.length * (names.length - 1) / 2 && !wrong.length);
    // Each part says in its title which columns it has
    let from = 0;
    const titled = parts.map(t => {
      const to = from + t.rows[0].length - 1, columns = to - from === 1 ? `column ${to}` : `columns ${from + 1} to ${to}`;
      from = to;
      return t.title === (parts.length === 1 ? 'League table' : `League table (${columns} of ${names.length})`);
    });
    chk(`network ${name} — league: the title of each part names its columns`, titled.length > 0 && titled.every(Boolean) && from === names.length);
    // Below the header, a cell is bold where a treatment meets itself, and nowhere else
    for (const [report, bold] of [['HTML', r.boldHTML], ['Word', r.boldWord]]) {
      const cells = r.tables.flatMap((t, k) => !t.title.startsWith('League table') ? [] : t.rows.slice(1).flatMap((row, i) =>
        row.map((_, j) => ({ where: `${row[0]} | ${t.rows[0][j]}`, want: j > 0 && t.rows[0][j] === row[0], got: bold[k][i + 1][j] }))));
      const off = cells.filter(c => c.got !== c.want);
      chk(`network ${name} — league: in ${report} the cells of a treatment with itself are bold, and no others ${off.slice(0, 2).map(c => c.where).join('; ')}`,
        cells.filter(c => c.want).length === names.length && !off.length);
    }
    return parts.length;
  };
  // The contributions split into parts: every column of the screen's table once, each part with every study, and the cells as on the screen.
  // Returns the number of parts. The numbers of the screen against R: run-ui-network.mjs
  const contributionChecks = (name, r, args) => {
    const screen = networkTables(args).find(t => t.id === 'contributions');
    const parts = r.tables.filter(t => t.title.startsWith('Study contributions'));
    const columns = parts.flatMap(t => t.rows[0].slice(1));
    const cells = new Map(parts.flatMap(t => t.rows.slice(1).flatMap(row => row.slice(1).map((cell, j) => [`${row[0]}|${t.rows[0][j + 1]}`, cell]))));
    chk(`network ${name} — contributions: each column once, in the order of the screen, and each part with every study`,
      parts.length > 0 && same(columns, screen.headers.slice(1)) && parts.every(t => t.rows[0].length <= 9 && t.rows[0][0] === 'Study' && same(t.rows.slice(1).map(row => row[0]), screen.rows.map(row => row[0]))));
    chk(`network ${name} — contributions: the cells of the parts are those of the screen`, cells.size === screen.rows.length * (screen.headers.length - 1)
      && screen.rows.every(row => row.slice(1).every((cell, j) => cells.get(`${row[0]}|${screen.headers[j + 1]}`) === cell)));
    // Each part after the first says so under it, and not that it is a part of another table
    const later = 'A part of the table of study contributions: the note below its first part says how to read it.';
    chk(`network ${name} — contributions: a note of its own under every later part`, [r.page.body.textContent, extractWt(r.body)].every(text => text.split(later).length === parts.length));
    // What the page offers to download is not in a report
    chk(`network ${name} — contributions: the reports say nothing of the CSV file`, networkTables(args).some(t => /CSV/.test(t.note))
      && ![r.page.body.textContent, extractWt(r.body)].some(text => /CSV/.test(text)));
    let from = 0;
    chk(`network ${name} — contributions: the title of each part names its columns`, parts.every(t => {
      const to = from + t.rows[0].length - 1, title = `Study contributions to the estimates against ${args.res.treatments[args.reference]}`;
      const want = parts.length === 1 ? title : `${title} (${to - from === 1 ? `column ${to}` : `columns ${from + 1} to ${to}`} of ${screen.headers.length - 1})`;
      from = to;
      return t.title === want;
    }) && from === screen.headers.length - 1);
    return parts.length;
  };
  // The same for the rank probabilities, which have as many columns as there are treatments
  const rankChecks = (name, r, args) => {
    const screen = networkTables(args).find(t => t.id === 'ranks'), n = screen.headers.length - 1;
    const parts = r.tables.filter(t => t.title.startsWith('Probability of each rank'));
    const cells = new Map(parts.flatMap(t => t.rows.slice(1).flatMap(row => row.slice(1).map((cell, j) => [`${row[0]}|${t.rows[0][j + 1]}`, cell]))));
    let from = 0;
    chk(`network ${name} — ranks: each column once and in order, each part with every treatment, and the title of each part names its ranks`,
      parts.length > 0 && same(parts.flatMap(t => t.rows[0].slice(1)), screen.headers.slice(1)) && parts.every(t => {
        const to = from + t.rows[0].length - 1, want = parts.length === 1 ? 'Probability of each rank' : `Probability of each rank (${to - from === 1 ? `rank ${to}` : `ranks ${from + 1} to ${to}`} of ${n})`;
        from = to;
        return t.title === want && t.rows[0][0] === 'Treatment' && same(t.rows.slice(1).map(row => row[0]), screen.rows.map(row => row[0]));
      }) && from === n);
    chk(`network ${name} — ranks: the cells of the parts are those of the screen`, cells.size === n * n && screen.rows.every(row => row.slice(1).every((cell, j) => cells.get(`${row[0]}|${screen.headers[j + 1]}`) === cell)));
    const later = 'A part of the table of rank probabilities: the note below its first part says how to read it.', count = `The table is in ${parts.length} parts, each with every row and some of the columns.`;
    chk(`network ${name} — ranks: the note once, and a note of its own under every later part`, [r.page.body.textContent, extractWt(r.body)].every(text => text.split(later).length === parts.length
      && text.split('The probability that a treatment has each rank').length === 2 && (parts.length === 1 || text.includes(count))));
    return parts.length;
  };
  const funnelTitle = ({ funnel, res }) => `Comparison-adjusted funnel plot, ${funnel.choice === 'all' ? 'all comparisons' : `comparisons with ${res.treatments[funnel.reference]}`}`;
  const RANKOGRAM = 'Rankogram: probability of each rank';
  const figureTitles = page => [...page.querySelectorAll('.apa-figure-title')].map(p => p.textContent);
  const headings = (name, r, ranked) => {
    const titles = [...r.page.querySelectorAll('.apa-table-subtitle')].map(p => p.textContent);
    // The rankogram is the third of four figures; without a ranking there is no rankogram, and the funnel plot is the third of three
    const drawn = [...r.page.querySelectorAll('.apa-figure-title')], funnel = drawn.at(-1), rank = ranked ? drawn[2] : null;
    const heading = test => [...r.page.querySelectorAll('.apa-table-subtitle')].filter(p => test(p.textContent));
    chk(`network ${name} — every table and the ${ranked ? 'four' : 'three'} plots, numbered in order`, NETWORK_TITLES.every(title => title === 'Probability of each rank' && !ranked ? !titles.includes(title) && !extractWt(r.body).includes(title) : titles.some(t => t.startsWith(title)) && extractWt(r.body).includes(title))
      && same([...r.page.querySelectorAll('.apa-table-title')].map(p => p.textContent), r.tables.map((_, i) => `Table ${i + 1}`))
      && same([...r.page.querySelectorAll('.apa-figure-num')].map(p => p.textContent), ['Figure 1', 'Figure 2', 'Figure 3', 'Figure 4'].slice(0, ranked ? 4 : 3))
      && same(figureTitles(r.page), ['Network graph', drawn[1].textContent, ...ranked ? [RANKOGRAM] : [], funnelTitle(r.args)])
      // The rankogram stands below the last part of its table, and above what comes after the ranking
      && (!rank || (rank.compareDocumentPosition(heading(t => t.startsWith('Probability of each rank')).at(-1)) === 2 && rank.compareDocumentPosition(heading(t => t === 'Leave-one-out' || t.startsWith('Study contributions'))[0]) === 4))
      // The funnel plot stands right above its test
      && funnel.compareDocumentPosition(heading(t => t === 'Test of small-study effects')[0]) === 4
      && funnel.compareDocumentPosition(heading(t => t.startsWith('Direct and indirect'))[0]) === 2
      && drawn[1].textContent.startsWith('Network estimates against ')
      && r.page.querySelector('h1').textContent === 'Network Meta-Analysis Report' && [...r.page.querySelectorAll('h2')].some(h => h.textContent === 'References')
      && r.tables.some(t => t.title === 'Ranking by P-score (equal to SUCRA)') === ranked && r.tables.some(t => t.title.startsWith('Probability of each rank')) === ranked);
  };

  // The whole Word file, without a zip or a canvas; drawn: the SVG of each image, in the order of the file
  const wordFile = async args => {
    class Zip { files = {}; file(name, content) { this.files[name] = content; } async generateAsync() { return this.files; } }
    const realZip = window.JSZip, realImage = globalThis.Image, drawn = [];
    window.JSZip = Zip;
    globalThis.Image = class { set src(url) { drawn.push(decodeURIComponent(url.slice(url.indexOf(',') + 1))); this.onload(); } };
    const files = await buildNetworkDocx(args);
    window.JSZip = realZip;
    globalThis.Image = realImage;
    const doc = files['word/document.xml'];
    return { files, doc, drawn, images: (doc.match(/<pic:pic/g) ?? []).length, media: Object.keys(files).filter(key => key.startsWith('word/media/')).length };
  };

  // 8 treatments, ranked, with a study left out
  {
    const analysis = json.analyses.find(a => a.network === 'Dogliotti 2014' && a.measure === 'OR');
    const excluded = [{ label: 'WASPO, 2007', reason: 'no arm has events' }];
    const args = network(rowsOf('Dogliotti 2014'), 'OR', { smallIsGood: true, excluded, messages: ['for the page'], reportMessages: ['WASPO, 2007: for the report.'] });
    const r = reports(args);
    headings('Dogliotti', r, true);
    bothAlike('Dogliotti', r);
    const kept = [...r.xml.getElementsByTagName('w:tbl')].map(t => [...t.getElementsByTagName('w:tr')].slice(1).map(tr => tr.getElementsByTagName('w:keepNext').length > 0));
    chk('network Dogliotti — Word keeps a short table on one page, and the rows of each study together',
      kept.length === r.tables.length && kept.slice(0, -1).every(rows => rows.slice(0, -1).every(Boolean) && !rows.at(-1))
      && same(kept.at(-1).flatMap((on, i) => on ? [] : [r.tables.at(-1).rows[i + 1][0]]), [...new Set(r.tables.at(-1).rows.slice(1).map(row => row[0]))]));
    chk('network Dogliotti — long names: the league table is in parts', leagueChecks('Dogliotti', r, analysis, args, analysis.fits.REML) === 2);
    chk('network Dogliotti — the message of the report and the study left out are in both, the message of the page is not',
      [r.page.body.textContent, extractWt(r.body)].every(text => text.includes('⚠ WASPO, 2007: for the report.') && text.includes('Left out: WASPO, 2007 (no arm has events).') && !text.includes('for the page')));
    chk('network Dogliotti — the line below the title, and the plots in the HTML report',
      [r.page.querySelector('.report-meta').textContent, extractWt(r.body)].every(t => t.includes('k = 19 studies, 8 treatments · Odds ratio (OR) · REML'))
      && r.page.querySelectorAll('figure svg, .apa-figure svg, .svg-wrap svg').length === 4);
    chk('network Dogliotti — the references under a heading in both', ['Rücker, G. (2012)', 'Ranking treatments in frequentist', 'Reduce dimension or reduce weights', 'Confidence intervals for the amount of heterogeneity']
      .every(text => r.page.body.textContent.includes(text) && extractWt(r.body).includes(text)));
    chk('network Dogliotti — the rows of a study are together, the header row of a table is repeated',
      r.page.querySelectorAll('tbody.apa-group').length === 19 && [...r.page.querySelectorAll('tbody.apa-group')].every(body => new Set([...body.rows].map(tr => tr.cells[0].textContent)).size === 1)
      && /tbody?|\.apa-group \{ break-inside: avoid/.test(r.html) && r.html.includes('.apa-group { break-inside: avoid; }')
      && [...r.xml.getElementsByTagName('w:tbl')].every(t => t.getElementsByTagName('w:tblHeader').length === 1));

    // The body tested above has no images, and so no figures
    const file = await wordFile(args), inFile = new window.DOMParser().parseFromString(file.doc, 'application/xml');
    chk('network Dogliotti — the Word file has the tables of the body tested above, four figures, and an image for each plot',
      reports(args).word.length === inFile.getElementsByTagName('w:tbl').length && ['Figure 1', 'Network graph', 'Figure 2', 'Network estimates against VKAs', 'Figure 3', RANKOGRAM, 'Figure 4', 'Comparison-adjusted funnel plot, comparisons with VKAs']
        .every(text => extractWt(file.doc).includes(text)) && file.images === 4 && file.media === 4 && file.files['[Content_Types].xml'].includes('png'));
    // The images of the Word file have the shapes of the plots of the HTML report, in the same order: the rankogram is under its own heading
    const shapes = [...r.page.querySelectorAll('.apa-figure svg')].map(svg => (svg.getAttribute('width') / svg.getAttribute('height')).toFixed(3));
    chk('network Dogliotti — the images of the Word file in the order of the figures, and the note of the rankogram in both reports',
      new Set(shapes).size === 4 && same([...file.doc.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map(([, x, y]) => (x / y).toFixed(3)), shapes)
      && [r.page.body.textContent, extractWt(file.doc)].every(text => text.split(networkRanksNote(args)).length === 2));
    const failed = { ...args, ranks: { error: 'No probabilities.', smallIsGood: true } }, without = await wordFile(failed), page = parse(buildNetworkReport(failed));
    chk('network Dogliotti — where the probabilities cannot be calculated there is no rankogram in either report, and no empty figure',
      same(figureTitles(page).length, 3) && same([...page.querySelectorAll('.apa-figure-num')].map(p => p.textContent), ['Figure 1', 'Figure 2', 'Figure 3'])
      && without.images === 3 && without.media === 3 && !without.drawn.some(svg => svg.includes(RANKOGRAM)) && ![page.body.textContent, extractWt(without.doc)].some(text => /[Rr]ankogram/.test(text)));
  }

  // 22 treatments, large values better, and a forest plot with pages
  {
    const analysis = json.analyses.find(a => a.network === 'Linde 2016' && a.measure === 'OR');
    const args = network(rowsOf('Linde 2016'), 'OR', { smallIsGood: false }, 10);
    const r = reports(args);
    headings('Linde 2016', r, true);
    bothAlike('Linde 2016', r);
    chk('network Linde 2016 — 22 treatments are in 3 or more parts', leagueChecks('Linde 2016', r, analysis, args, analysis.fits.REML) >= 3);
    chk('network Linde 2016 — 21 columns of contributions are in 3 or more parts', contributionChecks('Linde 2016', r, args) >= 3);
    chk('network Linde 2016 — 22 columns of ranks are in 2 or more parts', rankChecks('Linde 2016', r, args) >= 2);
    chk('network Linde 2016 — every study in the leave-one-out table of both reports, once, in one table', r.tables.filter(t => t.title === 'Leave-one-out').length === 1
      && r.tables.find(t => t.title === 'Leave-one-out').rows.length === 94 && ['Salanti, G., Ades, A. E.', 'Graphical methods and numerical summaries for presenting results'].every(text => r.page.body.textContent.includes(text) && extractWt(r.body).includes(text)));
    const plots = [...r.page.querySelectorAll('svg')].map(svg => svg.textContent).join(' ');
    chk('network Linde 2016 — every page of the forest plot', r.page.querySelectorAll('svg').length === 6 && analysis.treatments.every(name => plots.includes(name)));

    // Another plot style, with its font, and page 2 of the forest plot on screen
    const styled = { ...args, plotTheme: 'cochrane', forestPage: { pageSize: 10, currentPage: 1 } };
    drawNetworkGraph(styled, { theme: 'cochrane' });
    drawNetworkFunnel(styled, { theme: 'cochrane' });
    drawNetworkForest(styled, effectProfiles.OR, { theme: 'cochrane', page: 1, pageSize: 10 });
    const file = await wordFile(styled), pages = file.drawn.filter(svg => svg.includes('(page '));
    chk(`network Linde 2016 — the Word file has an image of the graph, the rankogram, the funnel plot, and each of the 3 pages of the forest plot (${file.images} images)`,
      file.images === 6 && file.media === 6 && file.drawn.length === 6 && pages.length === 3 && new Set(pages).size === 3 && analysis.treatments.every(name => pages.join().includes(name)));
    const lines = [...new window.DOMParser().parseFromString(`<root xmlns:w="w" xmlns:r="r" xmlns:wp="wp" xmlns:a="a" xmlns:pic="pic">${file.doc.slice(file.doc.indexOf('<w:body>') + 8, file.doc.indexOf('</w:body>'))}</root>`, 'application/xml')
      .getElementsByTagName('w:p')].map(p => [...p.getElementsByTagName('w:t')].map(t => t.textContent).join(''));
    const heading = lines.indexOf(RANKOGRAM), parts = lines.flatMap((line, i) => line.startsWith('Probability of each rank (') ? [i] : []);
    chk('network Linde 2016 — in the Word file the rankogram stands below the last part of its table, and above what comes next', parts.length > 1 && heading > parts.at(-1) && heading < lines.indexOf('Leave-one-out'));
    const inHTML = [...parse(buildNetworkReport(styled)).querySelectorAll('svg')].map(svg => svg.outerHTML);
    chk('network Linde 2016 — the plots of both reports are drawn in the chosen style',
      file.drawn.length > 1 && inHTML.length === 6 && [...file.drawn, ...inHTML].every(svg => svg.includes('Times New Roman')));
  }

  // Not ranked
  {
    const r = reports(network(rowsOf('Pagliaro 1992'), 'OR'));
    headings('Pagliaro, unranked', r, false);
    bothAlike('Pagliaro, unranked', r);
    chk('network unranked — the ranking has a note and no table, no rank probabilities, and no paper of either',
      [r.page.body.textContent, extractWt(r.body)].every(text => text.includes('The treatments are not ranked, because it was not said whether small or large values are better.')
        && !text.includes('then click Run') && !text.includes('Ranking treatments in frequentist') && !/rank probabilit|each rank|Salanti et al|Graphical methods and numerical summaries/i.test(text)));
    chk('network Pagliaro — three treatments: one league table', r.tables.filter(t => t.title === 'League table').length === 1);
    chk('network unranked — the order is that of the data, in the league table and the forest plot, in both reports', [r.page.body.textContent, extractWt(r.body)]
      .every(text => text.includes('The treatments are listed in the order of the data.') && !/order of the table/i.test(text)));
    // The page still has the drawing of the run before, and the run has no ranking: no rankogram
    const figure = await wordFile(network(rowsOf('Pagliaro 1992'), 'OR'));
    chk('network unranked — no rankogram in either report, and three images', figure.images === 3 && r.page.querySelectorAll('svg').length === 3
      && ![r.page.body.textContent, extractWt(figure.doc), ...figure.drawn].some(text => /[Rr]ankogram/.test(text)));
    // The note of the forest plot stands below its image, which the body tested above does not have
    chk('network unranked — the note below the forest plot, in both reports', [r.page.body.textContent, extractWt(figure.doc)]
      .every(text => text.includes('In the order of the data.') && !/order of the table/i.test(text)));
  }

  // No degrees of freedom
  {
    const r = reports(network(rowsOf('tree, one study each'), 'MD', { smallIsGood: true }));
    headings('df = 0', r, true);
    bothAlike('df = 0', r);
    chk('network df = 0 — both say why there is no τ² and no prediction interval, and cite no estimator and no test',
      [r.page.body.textContent, extractWt(r.body)].every(text => text.includes('The network has no degrees of freedom left') && text.includes('— (cannot be estimated)')
        && !/Viechtbauer|DerSimonian|Cochran|Higgins, J\. P\. T\., (?!Mavridis)|Krahn|Dias, S\.|Egger, M\.|Tipton/.test(text) && text.includes('Chaimani, A.')));
  }

  // τ² that does not converge with REML, and does with ML: the data of run-network.mjs
  {
    const md = (study, treatment, mean, sd, n) => ({ study, treatment, mean, sd, n });
    const rows = [md('1', 'A', 0.01, 5.1, 2), md('1', 'B', 0.95, 0.067, 24), md('2', 'B', -0.94, 0.007, 20), md('2', 'C', 1.6, 0.027, 13), md('3', 'A', 0.45, 29, 24), md('3', 'B', -2.46, 0.016, 22)];
    for (const method of ['REML', 'ML']) {
      const args = network(rows, 'MD', { method }), r = reports(args);
      const inHTML = [...r.page.querySelectorAll('.convergence-warning')].map(p => squeeze(p.textContent));
      const inWord = [...r.xml.getElementsByTagName('w:p')].map(p => squeeze(p.textContent)).filter(text => text.includes('did not converge'));
      const said = list => list.length === 1 && /^⚠ Optimizer did not converge( \(\d+\/\d+ iters\))? \[tau2_REML\]$/.test(list[0]);
      chk(`network ${method} — ${method === 'REML' ? 'both reports say that τ² did not converge' : 'no report says that τ² did not converge'}`,
        args.res.convergence.converged === (method === 'ML') && (method === 'REML' ? said(inHTML) && said(inWord) && inHTML[0] === inWord[0]
          && r.html.indexOf('did not converge') < r.html.indexOf('<table') && r.body.indexOf('did not converge') < r.body.indexOf('<w:tbl>') : !inHTML.length && !inWord.length));
    }
  }

  // Reported effects: one row per comparison in the study table, whose heading says whether the studies report an SE, a CI or both, and nothing about participants or arms
  for (const [name, method] of [['hazard ratios, two decimals', 'REML'], ['Senn 2013', 'DL']]) {
    const ref = json.contrasts.find(c => c.name === name), rows = ref.rows.study.map((_, i) => Object.fromEntries(Object.keys(ref.rows).map(key => [key, ref.rows[key][i]])));
    const args = network(rows, ref.measure, { data: 'effects', method, smallIsGood: true }), r = reports(args), file = await wordFile(args);
    const what = `reported effects, ${name}`, texts = [r.page.body.textContent, extractWt(file.doc)], study = r.tables.at(-1);
    headings(what, r, true);
    bothAlike(what, r);
    if (ref.measure === 'HR') leagueChecks(what, r, ref, args, ref.fits[method]);          // it reads ratios
    chk(`network ${what} — the line below the title says what was analysed`, [r.page.querySelector('.report-meta').textContent, extractWt(r.body)]
      .every(t => t.includes(`k = ${ref.k} studies, ${ref.treatments.length} treatments · ${ref.measure === 'HR' ? 'Hazard ratio (HR)' : 'Mean difference (MD)'}, reported effects · ${method}`)));
    chk(`network ${what} — the study table has every comparison, and no cell is empty`, study.title === 'Study data' && study.rows.length === rows.length + 1 && study.rows.every(row => row.length === 5 && row.every(cell => cell && cell !== '—'))
      && same(study.rows[0], ['Study', 'Comparison', `Reported ${ref.measure}`, ref.measure === 'HR' ? 'Reported SE or 95% CI' : 'Reported SE', 'Calculated 95% CI']));
    chk(`network ${what} — the plots and their notes speak of studies and treatments, not of participants or arms`, file.images === 4
      && texts.every(t => t.includes('number of studies with the treatment') && t.includes('A study with three treatments or more counts in the line') && !/participants|\barms?\b/i.test(t.slice(0, t.lastIndexOf('References')))));
  }

  // More than 24 treatments: the rankogram has pages, and the reports have every page under one heading
  {
    const rows = Array.from({ length: 29 }, (_, i) => [{ study: `S${i}`, treatment: 'Placebo', events: 5 + i % 4, n: 40 + 7 * i }, { study: `S${i}`, treatment: `Treatment ${i + 1}`, events: 4 + i % 7, n: 40 + 9 * i }]).flat();
    const args = { ...network(rows, 'OR', { smallIsGood: true }), rankPage: { currentPage: 1 } }, r = reports(args), file = await wordFile(args);
    const pagesOf = list => list.filter(svg => svg.includes(RANKOGRAM));
    for (const [report, pages] of [['HTML', pagesOf([...r.page.querySelectorAll('.apa-figure svg')].map(svg => svg.outerHTML))], ['Word', pagesOf(file.drawn)]])
      chk(`network 30 treatments — both pages of the rankogram in ${report}, each treatment once`, pages.length === 2 && pages.every((svg, i) => svg.includes(`${RANKOGRAM} (page ${i + 1} of 2)`))
        && args.res.treatments.every(name => pages.join('').split(`>${name}</`).length === 2));
    chk('network 30 treatments — one heading for the rankogram, and an image for every page', same(figureTitles(r.page).filter(t => t === RANKOGRAM).length, 1)
      && r.page.querySelectorAll('.apa-figure-num').length === 4 && file.images === 5 && file.media === 5);
  }

  // Two treatments
  {
    const r = reports(network(rowsOf('two treatments'), 'OR', { smallIsGood: true }));
    headings('two treatments', r, true);
    bothAlike('two treatments', r);
    chk('network two treatments — one comparison', r.tables.find(t => t.title.startsWith('Estimates against')).rows.length === 2);
    chk('network two treatments — one column of contributions, which are the weights, and one design',
      [r.page.body.textContent, extractWt(r.body)].every(text => text.includes('With only two treatments these are the ordinary weights') && text.includes('There is only one design') && !text.includes('can count there too')));
  }

  // Names are typed by the user
  {
    const odd = ['A & "B" <c>', '<script>x()</script>', 'D <em>e</em>', `Long${'o'.repeat(60)}ng`];
    const rows = [['S <1> & "2"', 0, 1], ['S2', 1, 2], ['S3', 2, 3], ['S4', 0, 3], ['S5', 0, 1]].flatMap(([study, a, b], i) =>
      [{ study, treatment: odd[a], events: 4 + i, n: 50 }, { study, treatment: odd[b], events: 9 + 2 * i, n: 55 }]);
    const excluded = [{ label: '<b>row</b>', reason: 'Events: “<i>” is not a number' }];
    const r = reports(network(rows, 'OR', { smallIsGood: true, excluded, reportMessages: ['“<u>x</u>” & more'] }));
    bothAlike('escaping', r, { markup: false });
    chk('network escaping — no typed name is read as markup in the HTML report, also in the plots',
      !r.page.querySelector('script, c, em em, b, i, u') && !/<script>x|<c>|<b>row|<u>x|<em>e<\/em>/.test(r.html)
      && [...odd, 'S <1> & "2"'].every(name => r.page.body.textContent.includes(name)) && r.page.body.textContent.includes('“<u>x</u>” & more'));
    chk('network escaping — Word has the names as typed', r.wellFormed && [...odd, 'S <1> & "2"', '<b>row</b>'].every(name => [...r.xml.getElementsByTagName('w:p')].some(p => p.textContent.includes(name))));
    chk('network escaping — a word without a space may be broken', [...r.page.querySelectorAll('.long-word')].some(span => span.textContent === odd[3]));
    // A name of one long word must not leave the numbers beside it too little room: at 8 pt, the smallest size, with margins of 60
    let numbers = 0;
    const narrow = r.word.flatMap(t => t.rows.slice(1).flatMap(row => row.flatMap((cell, i) =>
      (cell.match(/^(\[[^\]]*\]|[<\s.\d%-]+)$/g) ?? []).filter(number => (numbers++, textTwips(number) * 16 / 24 + 120 > t.widths[i])).map(number => `${t.title}: ${number} in ${t.widths[i]}`))));
    chk(`network escaping — every one of ${numbers} numbers in Word fits its column ${narrow.slice(0, 2).join('; ')}`, numbers > 50 && !narrow.length);
  }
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
  fsnTrivial: 0.1,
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

  // ── Meta-regression: standardized residuals and bubble plot names ─────────
  console.log('--- Meta-regression columns and names ---');
  // R: rstandard(rma(yi, vi, mods = ~ year, data = BCG_WITH_YEAR, method = "REML"))$z
  const RSTANDARD = [0.504567, -0.650215, -0.545442, -2.027713, 0.656059, 0.720358, -1.566993, 0.871292, 0.423080, -0.887271, 0.407862, 1.274289, 0.868510];
  const entities = t => t.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const fittedTable = (out, row, cell, end) => {
    const from = out.indexOf('Meta-Regression Fitted Values and Residuals'), table = out.slice(from, out.indexOf(end, from));
    return (table.match(row) ?? []).map(r => (r.match(cell) ?? []).map(c => entities(c.replace(/<[^>]*>/g, '')).trim()));
  };
  for (const [report, rows] of [
    ['HTML', fittedTable(buildReport(args2), /<tr[\s>][\s\S]*?<\/tr>/g, /<t[dh][\s>][\s\S]*?<\/t[dh]>|<t[dh]>[\s\S]*?<\/t[dh]>/g, '</table>')],
    ['DOCX', fittedTable(docSectionXML('regression', args2), /<w:tr>[\s\S]*?<\/w:tr>/g, /<w:tc>[\s\S]*?<\/w:tc>/g, '</w:tbl>')],
  ]) {
    const [head = [], ...body] = rows.filter(r => r.length > 1);      // without the note below the table
    chk(`${report} — standardized residuals of R in the fitted table`, head.at(-1) === 'Std. eᵢ' && body.length === RSTANDARD.length
      && body.every((r, i) => r.length === 5 && r[0] === BCG_WITH_YEAR[i].label && r[4] === fmt(RSTANDARD[i])));
  }
  {
    // A moderator name and an effect label (Hedges' g) with characters that HTML must escape, exactly once
    const raw = [[10, 8], [11, 9], [13, 9], [12, 11]].map(([m1, m2], i) => ({ label: `S${i}`, m1, sd1: 2, n1: 20 + i, m2, sd2: 2, n2: 22, 'A & B <1': i }));
    const args = buildReportArgs(runAnalysisHeadless(computeStudies(raw, 'SMD'), 'SMD', { ...BASE_OPTS, modSpec: [{ key: 'A & B <1', type: 'continuous' }] }));
    const box = makeContainer('bubblePlots'), div = document.createElement('div'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    div.dataset.moderator = 'A & B <1';
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
    div.append(svg);
    box.append(div);
    const html = buildReport(args), at = html.indexOf('<h2>Bubble Plot'), section = html.slice(at, html.indexOf('</section>', at));
    chk('HTML — bubble plot heading and title escaped exactly once', section.startsWith('<h2>Bubble Plot — <span class="as-typed">A &amp; B &lt;1</span></h2>')
      && /<p class="apa-figure-title">Bubble plot of A &amp; B &lt;1 against [^<]*Hedges' g[^<]*<\/p>/.test(section) && !/&amp;(amp|lt);/.test(section));
    box.remove();
  }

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

  // ── GLMM ──────────────────────────────────────────────────────────────────
  // Numbers are those of R (crosscheck_glmm.json), model names and notes are typed here. A text must be in its own section,
  // because many notes are used several times in a report. The real plots are drawn first: a figure and its note need one.
  console.log('--- GLMM ---');
  const R = JSON.parse(readFileSync(new URL('../crosscheck_glmm.json', import.meta.url)));
  const rawOf = (data, more = () => ({})) => Object.values(data)[0].map((_, i) =>
    ({ label: `S${i + 1}`, ...Object.fromEntries(Object.entries(data).map(([key, v]) => [key, v[i]])), ...more(i) }));
  const exp = Math.exp, expit = x => 1 / (1 + exp(-x));
  const plots = ['forestPlot', 'funnelPlot', 'cumulativePlot', 'influencePlot', 'baujatPlot', 'qqPlot', 'orchardPlot', 'labbePlot', 'goshPlot'].map(id => { document.getElementById(id)?.remove(); return makeSvg(id); });
  // Both reports, as { heading: text }. Cells and paragraphs are separated by "|"; "Top" is what comes before the first heading
  const plain = s => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&').replaceAll('&nbsp;', ' ').replaceAll('’', "'").replace(/\s+/g, ' ');
  const glmmReports = async (type, raw, opts = {}, change = m => m) => {
    const studies = computeStudies(raw, type), run = runAnalysisHeadless(studies, type, { ...BASE_OPTS, method: 'GLMM', ...opts }), args = buildReportArgs(run);
    args.mccMethod = opts.mccMethod ?? args.mccMethod;
    args.m = change(args.m);
    args.forestOptions.m = args.m;
    args.gosh = goshCompute(studies.map(s => s.yi), studies.map(s => s.vi), { maxSubsets: 40 });
    const { m, profile } = args;
    drawFunnel(args.studies, m, profile, {});
    drawInfluencePlot(args.influence, {});
    drawBaujatPlot(args.baujatResult, profile, {});
    drawQQPlot(args.qqResiduals, args.qqLabels, {});
    drawOrchardPlot(args.studies, m, profile, { subgroup: args.subgroup });
    drawGoshPlot(args.gosh, profile, { forReport: true });
    if (type === 'OR') drawLabbe(studies, m, profile, { type }); else document.getElementById('labbePlot').replaceChildren();
    const html = buildReport(args), xml = (await buildDocx(args))['word/document.xml'];
    return [
      ['HTML', html.slice(html.indexOf('<body>')).split('<h2>').map((part, i) => (i ? part : 'Top</h2>' + part).split('</h2>'))
        .map(([h, ...text]) => [h.replace(/<[^>]*>/g, ''), text.join('').replace(/<\/(td|th|p|h\d|text)>/g, '|').replace(/<[^>]*>/g, '').replace(/\|\s+/g, '|')])],
      ['DOCX', xml.split(/(?=<w:p>(?:(?!<\/w:p>).)*w:val="Heading1")/s).map(part => part.split('</w:p>').map(extractWt)).map(([h, ...text]) => [h, text.join('|')])],
    ].map(([name, sections]) => ({ name, raw: name === 'HTML' ? html : xml, sections: sections.map(([h, text]) => [plain(h), plain(text)]) }));
  };
  // wanted: { heading, or its start: [texts] }. absent: texts that must not be anywhere
  const inBoth = (name, reports, wanted, absent = []) => reports.forEach(({ name: report, sections }) => {
    const problems = Object.entries(wanted).flatMap(([heading, texts]) => {
      const section = sections.find(([h]) => h === heading) ?? sections.find(([h]) => h.startsWith(heading));
      return section ? texts.filter(t => !section[1].includes(t)).map(t => `"${t}" is not in ${heading}`) : [`no section ${heading}`];
    }).concat(absent.flatMap(t => sections.filter(([, text]) => text.includes(t)).map(([h]) => `"${t}" is in ${h}`)));
    chk(`${report} — ${name}${problems.length ? `; ${problems.join('; ')}` : ''}`, !problems.length);
  });
  {
    const raw = [[4, 119, 11, 128], [6, 300, 29, 274], [3, 228, 11, 209], [62, 13536, 248, 12619]].map(([a, b, c, d], i) => ({ label: `S${i}`, a, b, c, d, group: i < 2 ? 'A' : 'B' }));
    const args = buildReportArgs(runAnalysisHeadless(computeStudies(raw, 'OR'), 'OR', BASE_OPTS)), xml = docSectionXML('subgroup', args), html = buildReport(args);
    for (const name of ['total', 'within', 'between'])
      chk(`Q ${name}: a subscript in HTML and DOCX, without "_"`, html.includes(`<em>Q</em><sub>${name}</sub>(`) && !html.includes(`_${name}`)
        && xml.includes(`<w:vertAlign w:val="subscript"/></w:rPr><w:t xml:space="preserve">${name}</w:t>`) && !xml.includes(`_${name}`));
  }
  const range = (back, lo, hi) => `[${fmt(back(lo))}, ${fmt(back(hi))}]`;

  const NO_WEIGHTS = 'A GLMM does not give weights to studies.', CORRECTED = 'The estimate and CI of each study have a continuity correction where needed, such as for zero events; the pooled result does not use them.';
  const IV = 'This analysis has no GLMM version. It uses inverse-variance pooling with ML, with a continuity correction where needed.', IV_FIXED = IV.replace(' with ML', '');
  const ARROW = 'Arrow = no limit on that side.', bad = ['undefined', 'NaN', '[object', 'Infinity'];
  const subR = R.subsets.find(s => s.type === 'OR' && s.analysis === 'subgroup'), looR = R.subsets.find(s => s.type === 'OR' && s.analysis !== 'subgroup');
  // The last: p of Q, R's pchisq(Qml, df, lower.tail = FALSE)
  for (const [type, name, model, back, pQ] of [
    ['OR',  'nielweise2007', 'hypergeometric-normal', exp, '= .027'],
    ['IRR', 'nielweise2008', 'binomial-normal',       exp, '= .170'],
    ['PLO', 'nielweise2007', 'binomial-normal',       expit, '< .001'],
    ['IR',  'nielweise2008', 'Poisson-normal',        exp, '< .001'],
  ]) {
    const row = R.rows.find(r => r.type === type && r.name.startsWith(name)), r = row.ml, isOR = type === 'OR';
    const estimate = fmt(back(r.est)), ci = range(back, r.z.lo, r.z.hi), year = [{ key: 'year', type: 'continuous' }];
    const reports = await glmmReports(type, rawOf(row.data, i => ({ group: isOR ? subR.group[i] : i % 2 ? 'x' : 'y', year: 1990 + i })),
      isOR ? {} : { modSpec: year, scaleModSpec: type === 'PLO' ? year : [] });
    const left = isOR ? ' Studies that the GLMM leaves out are included.' : '', METHOD = `Generalized linear mixed model (GLMM), ${model}, ML`;
    inBoth(`${type}: summary, with the numbers of R`, reports, { Summary: [
      `Generalized linear mixed model (GLMM), ${model}, ML`, `k = ${row.k}`, `${estimate}, SE (${type === 'PLO' ? 'logit' : 'log'} scale) = ${fmt(r.se)}, 95% CI ${ci}`, `|${range(back, r.z.predLo, r.z.predHi)} · `,
      `${fmt(r.tau2)}, 95% CI ${range(x => x, ...row.profile.tau2)}`, `Q(${row.df})|${fmt(row.Qml)}, p ${pQ}`,
      `${type === 'PLO' ? 'logit' : 'log'} scale: ${fmt(r.est)} ${range(x => x, r.z.lo, r.z.hi)}`, `${type === 'PLO' ? 'logit' : 'log'} scale: ${range(x => x, r.z.predLo, r.z.predHi)}`, 'FE = fixed effect (the same model with τ² = 0)',
      'The GLMM uses the numbers of events themselves, without a continuity correction. Q is a likelihood ratio test of heterogeneity, and the CI of τ² is a profile likelihood interval.',
      'I² and the CIs of I² and H² also use the typical variance of the studies, which has a continuity correction where needed.',
    ] }, [...bad, 'τ² estimated by GLMM', 'RE Weight', 'FE Weight', '★ =', ' ★|', 'Weights|', ARROW, 'not converge']);
    inBoth(`${type}: notes and labels of the GLMM`, reports, {
      'Forest Plot': [`τ² estimated by ML in a GLMM (${model} model)`, CORRECTED], 'Study-Level Results': ['Study-Level Effect Sizes|', `Pooled (GLMM)|${estimate}|${fmt(r.se)}|${ci}|Note.`, NO_WEIGHTS, CORRECTED],
      'Sensitivity Analysis': ['Each row is a GLMM.', 'Inverse-variance pooling, not a GLMM, so no estimator is marked as the selected one.'],
      'Subgroup Analysis': ['Each group is pooled with its own GLMM.', 'Each Q is a likelihood ratio test.'], 'Cumulative Forest Plot': ['Each step is a GLMM; a single study is shown with its own estimate and CI.'],
      'Orchard Plot': ['Each group is pooled with its own GLMM.'],
      References: ['Stijnen, T., Hamza, T. H., & Özdemir, P. (2010)', '3046–3067', 'Viechtbauer, W. (2005)'],
    });
    inBoth(`${type}: notes of the inverse-variance parts`, reports, {
      'Publication Bias': ['These tests do not use the GLMM; the τ² for TES is from inverse-variance pooling with ML.'],
      'Influence Diagnostics': [IV + left], 'Influence Plot': [IV + left], 'Normal Q-Q Plot': [IV + left], 'Baujat Plot': [IV_FIXED + left], 'GOSH Plot': [IV_FIXED + left],
      ...(isOR ? { 'Step-Function Selection Model': ['Unadjusted = inverse-variance pooling with ML, not the GLMM.'] } : type !== 'PLO' ? { 'Meta-Regression': [`k = ${row.kGiven} · ${METHOD} · Normal (z)`, 'compare them only between GLMM regressions on the same studies.'] } : { 'Location-Scale Model': [IV], 'P-uniform (': [`RE (GLMM, uncorrected)|${estimate}|${ci}|`, 'Fixed effect (inverse variance, uncorrected)|'] }),
    });
    if (isOR) {
      const leftOut = '1 study left out of the pooled result, because a study with no events, or only events, in both groups, or with an empty group, says nothing about the odds ratio.', pooled = 'The pooled results leave out 1 study that says nothing about the effect.';
      inBoth('OR: left-out study', reports, { Summary: ['k = 17 (1 left out)', leftOut], 'Forest Plot': [leftOut], 'Study-Level Results': [leftOut], 'Subgroup Analysis': [pooled], 'Orchard Plot': [pooled] });
      // The Word report has these as pictures
      inBoth('OR: texts in the plots', reports.slice(0, 1), { "L'Abbé Plot": [`GLMM OR = ${+exp(r.est).toFixed(3)}|`], 'Forest Plot': ['|Larger markers = more precise studies (1/variance, with a minimum size).', `|${estimate} ${ci}|`] });
      inBoth('OR: subgroups, with the numbers of R', reports, { 'Subgroup Analysis':
        subR.parts.map(p => `${p.group}|${p.k}|${fmt(exp(p.ml.est))}|${fmt(p.ml.se)}|${range(exp, p.ml.z.lo, p.ml.z.hi)}|${fmt(p.ml.tau2)}|`) });
      inBoth('OR: leave-one-out, with the numbers of R', await glmmReports('OR', rawOf(looR.data)), { 'Sensitivity Analysis':
        looR.parts.map(p => `|${fmt(exp(p.ml.est))}|${fmt(exp(p.ml.z.lo))}|${fmt(exp(p.ml.z.hi))}|`) });
    } else inBoth(`${type}: nothing left out`, reports, {}, ['left out', 'leaves out', 'leave out']);
  }

  const plo = (x, n) => x.map((v, i) => ({ label: `S${i + 1}`, x: v, n: n[i], group: i < 3 ? 'A' : 'B' }));
  inBoth('no convergence: a warning, and no numbers', await glmmReports('PLO', plo([0, 30, 0, 40, 0, 25], [30, 30, 20, 40, 18, 25]), { ciMethod: 'PL' }), {
    Summary: ['The generalized linear mixed model did not converge: the estimate of τ² kept growing, so the data do not determine it. There is no pooled result.',
      'Random Effects (RE)|—|', 'Fixed Effect (FE)|—|', '|τ²|—|', 'Q(5)|—|'],
    'Forest Plot': ['The GLMM did not converge, so there is no pooled result.'], 'Study-Level Results': ['Pooled (GLMM)|—|—|—|'],
    'Subgroup Analysis': ['A|3|—|—|—|—|—|', 'The groups cannot be compared, because not every model has an estimate.'],
    'Sensitivity Analysis': ['— = no estimate: too little information, or the model did not converge.'], 'Cumulative Forest Plot': ['— = no estimate: too little information, or the model did not converge.'],
  }, [...bad, '10000.000']);
  inBoth('no SE: a warning', await glmmReports('PLO', plo([1, 2, 3, 4], [30, 30, 20, 40]), {}, m => ({ ...m, convergence: { ...m.convergence, converged: false, reason: 'no_se' } })),
    { Summary: ['did not converge: the standard error could not be calculated. There is no pooled result.', 'Random Effects (RE)|—|'] }, bad);
  // Group B has no events in the first arm, group C none in either
  const irr = [[0, 12, 2, 22, 'A'], [0, 10, 1, 13, 'A'], [1, 40, 0, 29, 'A'], [0, 16, 1, 15, 'B'], [0, 11, 2, 15, 'B'], [0, 9, 0, 9, 'C']]
    .map(([x1, t1, x2, t2, group], i) => ({ label: `S${i + 1}`, x1, t1, x2, t2, group }));
  inBoth('limits without end, and groups without an estimate', await glmmReports('IRR', irr, { ciMethod: 'PL' }), {
    Summary: ['Random Effects (RE)|0.', '95% CI [0.000, ∞]|', '|τ²|0.000 (boundary), 95% CI [0.000, ∞]', 'H²|1.000, 95% CI [1.000, ∞]', '∞ = no limit on that side.', 'k = 5 (1 left out)', 'a study without events in either group says nothing about the rate ratio'],
    'Forest Plot': [ARROW], 'Study-Level Results': ['|[0.000, ∞]|'], 'Subgroup Analysis': ['|[0.000, ∞]|', 'B|2|—|—|—|—|—|', 'C|0|—|—|—|—|—|', 'between(1) = —, p = —', 'The groups cannot be compared'],
    'Orchard Plot': [ARROW], 'Cumulative Forest Plot': [ARROW],
  }, [...bad, ', —]']);
  inBoth('no limits, without groups', await glmmReports('IRR', irr.map(s => ({ ...s, group: '' })), { ciMethod: 'PL' }), { 'Orchard Plot': ['Diamond = pooled estimate', ARROW] }, bad);
  inBoth('clusters', await glmmReports('IRR', irr.map((s, i) => ({ ...s, cluster: String(i >> 1) })), { hasClusters: true }),
    { Summary: ['ℹ The pooled result does not use the clusters: a GLMM has no cluster-robust SE.'] }, [...bad, 'Robust Variance', 'Three-Level Model']);

  // ── GLMM meta-regression ──────────────────────────────────────────────────
  // Numbers are those of R (crosscheck_glmm_reg.json), texts are typed here. A moderator and a category are named with characters that
  // HTML and Word must escape. The bubble plots are stand-ins: the reports take whatever plot is on the page.
  console.log('--- GLMM meta-regression ---');
  const G = JSON.parse(readFileSync(new URL('../crosscheck_glmm_reg.json', import.meta.url)));
  const ODD = 'A & B <1', ODD_LEVEL = 'b <&>';      // ODD_LEVEL sorts where "b" does, so R's reference level stays
  const bubbles = makeContainer('bubblePlots');
  const glmmRegression = async (row, { names = {}, levels = {}, clusters = false, ciMethod = 'normal', mccMethod = 'none' } = {}) => {
    const key = name => names[name] ?? name;
    const raw = rawOf(row.data, i => ({
      cluster: clusters ? String(i >> 1) : '',
      mods: Object.fromEntries(row.moderators.map(m => [key(m.key), m.type === 'categorical' ? levels[row.mods[m.key][i]] ?? row.mods[m.key][i] ?? '' : row.mods[m.key][i] ?? NaN])),
    }));
    const modSpec = row.moderators.map(m => ({ ...m, key: key(m.key) }));
    bubbles.replaceChildren(...modSpec.map(m => {
      const div = document.createElement('div'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      div.dataset.moderator = m.key;
      svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
      div.append(svg);
      return div;
    }));
    const interactionSpec = (row.interactions ?? []).map(ix => ({ name: ix.name, termA: key(ix.termA), termB: key(ix.termB) }));
    return glmmReports(row.type, raw, { modSpec, interactionSpec, hasClusters: clusters, ciMethod, mccMethod });
  };
  const sectionOf = (sections, heading) => sections.filter(([h]) => h.startsWith(heading)).map(([, text]) => text).join('|');
  // Texts that must not be at the regression, and names that must be escaped
  const regressionClean = (name, reports, absent = []) => reports.forEach(({ name: report, raw, sections }) => {
    const text = sectionOf(sections, 'Meta-Regression'), found = [...bad, 'This analysis has no GLMM version', 'regardless of', 'Std.', ...absent].filter(t => text.includes(t));
    chk(`${report} — ${name}: nothing of another method at the regression${found.length ? `; found ${found.join(', ')}` : ''}`, text && !found.length);
    chk(`${report} — ${name}: names escaped exactly once`, !raw.includes(ODD) && !raw.includes(ODD_LEVEL) && raw.includes('A &amp; B &lt;1') && !/&amp;(amp|lt);/.test(raw));
  });

  const MODEL = 'The GLMM uses the numbers of events themselves, without a continuity correction. QE is a likelihood ratio test of the model with τ² = 0 against a model that gives each study its own effect (the saturated model). '
    + 'I² compares τ² with the typical variance of the studies, which has a continuity correction where needed. R² compares τ² with that of a GLMM without moderators on the same studies. '
    + 'LL, AIC and BIC are those of the numbers of events: compare them only between GLMM regressions on the same studies.';
  const FITTED = 'yᵢ = estimate of each study by itself, with a continuity correction where needed, such as for zero events; the meta-regression does not use it. ŷᵢ = value of the meta-regression for the study; eᵢ = yᵢ − ŷᵢ. Standardized residuals are not calculated with a GLMM.';
  const MARKERS = 'Larger markers = more precise studies (1/variance, with a minimum size). A GLMM does not give weights to studies.';
  const BUBBLE = `Line and band = the GLMM meta-regression and its confidence interval. ${MARKERS}`;
  const PARTIAL = 'The points are partial residuals: the residual of each study plus the effect of this moderator. Line = the effect of this moderator in the GLMM, placed at the mean of the residuals';
  const LRT = 'LRT = likelihood ratio test against a GLMM on the same studies without the coefficients of that row.';
  const metaLine = (row, model) => `k = ${row.k} · Generalized linear mixed model (GLMM), ${model}, ML · Normal (z) · τ² = ${fmt(row.ml.tau2)} · I² = ${fmtPct(row.ml.I2)} · R² = ${fmtPct(row.R2 * 100)} · AIC = ${fmt(row.AIC, 2)} · BIC = ${fmt(row.BIC, 2)} · LL = ${fmt(row.ml.ll)}`;
  const coefficients = (row, names) => names.map((n, j) => `|${n}|${fmt(row.ml.beta[j])}|${fmt(row.ml.se[j])}|${fmt(row.ml.z.stat[j])}|`);
  const fittedValues = row => row.X.map(x => `|${fmt(x.reduce((sum, v, j) => sum + v * row.ml.beta[j], 0))}|`);
  const rowNamed = (type, name) => G.rows.find(r => r.type === type && r.name === name);

  {
    const row = rowNamed('OR', 'random, categorical, no information, missing');
    const reports = await glmmRegression(row, { names: { group: ODD }, levels: { b: ODD_LEVEL }, clusters: true });
    const LEFT = '2 studies left out of the regression, because a study with no events, or only events, in both groups, or with an empty group, says nothing about the odds ratio. 1 study left out of the regression, because it has no usable value for a moderator.';
    const names = ['intercept', `${ODD}:${ODD_LEVEL}`, `${ODD}:c`];
    inBoth('regression with a GLMM, with the numbers of R', reports, { 'Meta-Regression': [
      metaLine(row, 'hypergeometric-normal'), ...coefficients(row, names), `QE(${row.QEdf}) = ${fmt(row.QE)}`, `QM χ²(2) = ${fmt(row.ml.z.QM)}`, ...fittedValues(row),
      MODEL, LEFT, 'The regression does not use the clusters: a GLMM has no cluster-robust SE.', 'Study|yᵢ|ŷᵢ|eᵢ|', FITTED,
    ], 'Bubble Plot —': [BUBBLE], References: ['Stijnen, T.', 'Thompson, S. G.'] }, ['random-effects weight', 'partial residuals', 'Per-Moderator']);
    regressionClean('regression with a GLMM', reports, ['CR1']);
    reports.forEach(({ name: report, sections }) => chk(`${report} — the bubble plot heading has the name once`, sections.filter(([h]) => h === `Bubble Plot — ${ODD}`).length === 1));
  }
  {
    const row = rowNamed('IRR', 'random, continuous and categorical, rare');
    const reports = await glmmRegression(row, { names: { group: ODD }, levels: { b: ODD_LEVEL } });
    inBoth('two moderators: tests of each', reports, { 'Meta-Regression': [
      metaLine(row, 'binomial-normal'), ...coefficients(row, ['intercept', 'dose', `${ODD}:${ODD_LEVEL}`, `${ODD}:c`]),
      ...row.terms.map((t, i) => `|${t.name === 'group' ? ODD : t.name}|${fmt(row.ml.z.mods[i].QM)}|${fmt(t.lrt)}|${t.df}|`), `${LRT}|`,
      '2 studies left out of the regression, because a study without events in either group says nothing about the rate ratio.',
    ], 'Bubble Plot — dose': [`${PARTIAL}; band = its confidence interval with the other moderators at their plain mean. ${MARKERS}`] }, ['no usable value for a moderator', 'does not use the clusters']);
    regressionClean('two moderators', reports, ['— = the model']);
  }

  {
    const row = rowNamed('IRR', 'random, continuous and categorical, rare');
    const studies = computeStudies(rawOf(row.data, i => ({ mods: { dose: row.mods.dose[i], group: row.mods.group[i] } })), row.type);
    const args = buildReportArgs(runAnalysisHeadless(studies, row.type, { ...BASE_OPTS, method: 'GLMM', modSpec: row.moderators }));
    args.reg = { ...args.reg, modTests: args.reg.modTests.map(t => ({ ...t, lrt: NaN, lrtP: NaN })) };       // stands for two refits without an estimate
    for (const [report, out] of [['HTML', buildReport(args)], ['DOCX', extractWt(docSectionXML('regression', args))]])
      chk(`${report} — no LRT has an estimate: —, and what it means`, ['LRT χ²', `${LRT} — = the model without those coefficients has no estimate.`].every(t => out.includes(t)));
  }

  {
    const row = rowNamed('IRR', 'random, interaction'), { t } = row.ml;
    const HOLM = [0.461120, 0.014680, 0.026292];          // R: p.adjust(p, "holm") of the p of ml.t.mods in the reference file
    const reports = await glmmRegression(row, { ciMethod: 't', mccMethod: 'holm' });
    inBoth('t tests, Holm and an interaction', reports, { 'Meta-Regression': [
      `|Predictor|β|SE|t(${row.QEdf})|p|95% CI|VIF|`,
      ...row.colNames.map((n, j) => `|${n}|${fmt(row.ml.beta[j])}|${fmt(row.ml.se[j])}|${fmt(t.stat[j])}|${fmtP(t.p[j])}|[${fmt(t.lo[j])}, ${fmt(t.hi[j])}]|`),
      '|Moderator|F (Wald)|LRT χ²|df|p (Wald)|p (LRT)|p (Holm)|',
      ...row.terms.map((term, i) => `|${term.name}|${fmt(t.mods[i].QM)}|${fmt(term.lrt)}|${term.df}|${fmtP(t.mods[i].QMp)}|${fmtP(term.lrtP)}|${fmtP(HOLM[i])}|`),
      'Holm correction applied across 3 moderator tests.',
    ], 'Bubble Plot — dose': [`${PARTIAL}. Interactions are not included in the points and the line, and there is no band. ${MARKERS}`] });
  }

  // An exception in the regression, by any method, or in the location-scale model: the reason is in both reports
  {
    const studies = computeStudies([[10, 40, 20, 30], [5, 45, 9, 41], [12, 88, 15, 85], [7, 60, 11, 58], [9, 70, 16, 66]].map(([a, b, c, d], i) => ({ label: `S${i}`, a, b, c, d, mods: { x: i ? 2 : 1 } })), 'OR');
    const say = console.error;
    console.error = () => {};                           // a name that cannot be read makes the model throw
    const x = { key: 'x', name: 'x', type: 'continuous', transform: 'linear' }, broken = { toString() { throw new Error('unreadable name'); } };
    const args = buildReportArgs(runAnalysisHeadless(studies, 'OR', { ...BASE_OPTS, method: 'REML', modSpec: [{ ...x, key: broken }] }));
    const ls = buildReportArgs(runAnalysisHeadless(studies, 'OR', { ...BASE_OPTS, method: 'REML', modSpec: [], scaleModSpec: [{ ...x, key: broken }] }));
    console.error = say;
    for (const [report, out] of [['HTML', buildReport(args)], ['DOCX', extractWt(docSectionXML('regression', args))]])
      chk(`${report} — REML, an exception in the regression: the reason`, args.reg.rankDeficientCause === 'exception' && out.includes('Meta-Regression') && out.includes('The meta-regression stopped with an error: unreadable name'));
    for (const [report, out] of [['HTML', buildReport(ls)], ['DOCX', extractWt(docSectionXML('locationScale', ls))]])
      chk(`${report} — an exception in the location-scale model: the reason`, ls.ls.rankDeficientCause === 'exception' && out.includes('Location-Scale Model') && out.includes('The location-scale model stopped with an error: unreadable name'));
  }

  // A regression without numbers: the reason, and nothing else
  const onlyReason = (name, reports, text) => {
    reports.forEach(({ name: report, sections }) => {
      const got = sectionOf(sections, 'Meta-Regression').replace(/^[|\s]+|[|\s]+$/g, '');
      chk(`${report} — ${name}: only the reason${got === text ? '' : `; got "${got}"`}`, got === text);
    });
    inBoth(`${name}: no bubble plot`, reports, {}, ['the GLMM meta-regression and its', 'Line = meta-regression fit', 'Bubble Plot']);
  };
  {
    const bcg = [[4, 119, 11, 128], [6, 300, 29, 274], [3, 228, 11, 209], [62, 13536, 248, 12619], [33, 5036, 47, 5761], [180, 1361, 372, 1079]].map(([a, b, c, d], i) => ({ label: `S${i}`, a, b, c, d, mods: { x: i } }));
    const args = buildReportArgs(runAnalysisHeadless(computeStudies(bcg, 'OR'), 'OR', { ...BASE_OPTS, method: 'REML', modSpec: [{ key: 'x', name: 'x', type: 'continuous', transform: 'linear' }] }));
    chk('a paper that both the regression and a bias test use is in the references once', buildReport(args).split('Explaining heterogeneity in meta-analysis').length === 2);
  }
  const unbounded = await glmmRegression(G.unbounded[0], { names: { dose: ODD } });
  inBoth('no convergence: no reference for the regression', unbounded, {}, ['Explaining heterogeneity in meta-analysis']);
  onlyReason('no convergence', unbounded,
    '⚠ The generalized linear mixed model did not converge: the estimate of τ² kept growing, so the data do not determine it. There is no regression result.');
  const separated = (type, name) => G.separated.find(r => r.type === type && r.name === name);
  const lead = (names, these) => `⚠ No finite estimate for ${names}: the further ${these ? 'these coefficients move from 0 together' : 'this coefficient moves from 0'}, with the others adjusted, the fit to the numbers of events never gets worse.`;
  const REFERENCE = 'If that category is the reference category, the coefficients of all the other categories are named.';
  const ARMS = 'have no events, or all have only events, in the same group (group 1 or group 2)';
  const oneInfinite = await glmmRegression(separated('OR', 'no events in one group of a category'), { names: { group: ODD } });
  onlyReason('separated, a category', oneInfinite,
    `${lead(`${ODD}:b`)} This happens, for example, when all studies of a category ${ARMS}. Combine categories, or leave the moderator out. ${REFERENCE}`);
  regressionClean('separated', oneInfinite);
  onlyReason('separated, the reference category', await glmmRegression(separated('PLO', 'no events in the reference category'), { names: { group: ODD } }),
    `${lead(`${ODD}:b and ${ODD}:c`, true)} This happens, for example, when all studies of a category have no events, or all have only events. Combine categories, or leave the moderator out. ${REFERENCE}`);
  onlyReason('separated, an interaction only', await glmmRegression(separated('IR', 'no events in one cell of two groups')),
    `${lead('group:b×method:old')} This happens, for example, when every category has events, but one combination of categories has none. Leave out the interaction, or combine categories.`);
  onlyReason('separated, one number', await glmmRegression(separated('IRR', 'continuous, events in one group only'), { names: { dose: 'dose: mg' } }),
    `${lead('dose: mg')} Leave the moderator out.`);
  onlyReason('separated, two numbers', await glmmRegression(separated('IR', 'two moderators together')),
    `${lead('dose and size', true)} Leaving out one of these moderators can be enough, but not always.`);
  const one = (type, data, mods, moderators, interactions) => ({ type, data, mods, moderators, interactions });
  const number = (key, transform = 'linear') => ({ key, type: 'continuous', transform }), category = key => ({ key, type: 'categorical' });
  const INTERACTION = [{ name: 'g×r', termA: 'g', termB: 'r' }];
  onlyReason('separated, a curve', await glmmRegression(one('PLO', { x: [0, 0, 0, 10, 10], n: [10, 10, 10, 10, 10] }, { dose: [1, 2, 3, 4, 5] }, [number('dose', 'poly2')])),
    `${lead('dose and dose²', true)} A linear term can be enough; otherwise leave the moderator out.`);
  const eight = { x: [3, 5, 8, 6, 9, 4, 7, 2], n: [20, 30, 40, 35, 50, 25, 45, 22] }, g = 'a,a,a,b,b,b,a,b'.split(',');
  onlyReason('separated, a category and a combination', await glmmRegression(one('PLO', { x: [3, 5, 8, 0, 9, 4, 7, 2], n: eight.n },
    { g, r: 'n,s,n,n,s,s,s,s'.split(',') }, [category('g'), category('r')], INTERACTION)),
    `${lead('g:b and g:b×r:s', true)} This happens, for example, when all studies of a category, or of a combination of categories, have no events, or all have only events. Leaving out the interaction can be enough; otherwise combine categories, or leave the moderator out. ${REFERENCE}`);
  onlyReason('separated, a category and a number together', await glmmRegression(one('PLO', { x: [0, 0, 10, 10, 0, 0, 10, 10], n: [10, 10, 10, 10, 10, 10, 10, 10] },
    { g: 'a,a,a,a,b,b,b,b'.split(','), dose: [1, 2, 3, 4, 3, 4, 5, 6] }, [category('g'), number('dose')])),
    `${lead('g:b and dose', true)} Combining categories, or leaving out one of these moderators, can be enough, but not always.`);
  onlyReason('separated, the reference combination', await glmmRegression(one('PLO', { x: [0, 5, 0, 6, 9, 4, 7, 2], n: eight.n },
    { g, r: 'n,s,n,n,s,s,s,s'.split(',') }, [category('g'), category('r')], INTERACTION)),
    `${lead('g:b, r:s and g:b×r:s', true)} Combining categories, or leaving out the interaction or one of these moderators, can be enough, but not always.`);
  const MISSING = '|2 studies left out of the regression, because they have no usable value for a moderator.';
  const lacking = { x: [0, 0, 0, 5, 6], n: [10, 12, 14, 16, 18] };
  onlyReason('separated, the intercept', await glmmRegression(one('PLO', lacking, { g: ['a', 'a', 'a', null, null] }, [category('g')])),
    `⚠ No finite estimate for the intercept: no study used in the regression has an event.${MISSING}`);
  onlyReason('separated, no study with an event', await glmmRegression(one('PLO', lacking, { g: ['a', 'a', 'b', null, null] }, [category('g')])),
    `⚠ No finite estimate for g:b: no study used in the regression has an event.${MISSING}`);

  const few = one('PLO', { x: [3, 5, 8], n: [20, 30, 40] }, { dose: [1, null, null] }, [number('dose')]);
  onlyReason('too few studies', await glmmRegression(few), `⚠ Too few studies for the meta-regression: 1 can be used, and 2 coefficients need at least 3.${MISSING}`);
  onlyReason('too few studies for a spline', await glmmRegression(one('PLO', { x: [3, 5, 8, 6], n: [20, 30, 40, 35] },
    { g: ['a', 'b', 'c', 'a'], dose: [1, 2, 2, 2] }, [category('g'), number('dose', 'rcs5')])),
    '⚠ Too few studies for the meta-regression: 4 can be used, and it needs more studies than it has coefficients.');
  for (const [knots, dose, advice] of [[3, [1, 2, 2, 2, 2, 2, 2, 2], 'Use a linear term.'], [4, [1, 1, 1, 1, 2, 2, 2, 2], 'Use fewer knots, or a linear term.']])
    onlyReason(`too few values for ${knots} knots`, await glmmRegression(one('PLO', eight, { dose }, [number('dose', `rcs${knots}`)]), { names: { dose: ODD } }),
      `⚠ The studies used have too few different values of ${ODD} for a spline with ${knots} knots, or too many of them share one value. ${advice}`);

  const collinear = constant => `⚠ The coefficients cannot be estimated, because terms of the model are collinear. This happens ${constant ? 'with a number that is the same in every study used (leave it out), or ' : ''}with two moderators that carry the same information, or partly the same (leave one out).`;
  const COLLINEAR = collinear(true);
  onlyReason('collinear, a constant', await glmmRegression({ ...few, mods: { dose: [2, 2, 2] } }), COLLINEAR);
  onlyReason('collinear, a combination without studies', await glmmRegression(one('PLO', eight, { g, r: 'n,n,n,n,s,s,n,s'.split(',') }, [category('g'), category('r')], INTERACTION)),
    `${collinear(false)} It also happens with a combination of categories (or a part of the interaction) that no study has (leave out the interaction).`);
  onlyReason('collinear, a number that does not vary in a category', await glmmRegression(one('PLO', eight, { g, dose: [1, 2, 3, 2, 2, 2, 4, 2] },
    [category('g'), number('dose')], [{ name: 'dose×g', termA: 'dose', termB: 'g' }])),
    `${COLLINEAR} It also happens with a combination of categories (or a part of the interaction) that no study has, or with a number that is the same in every study of a category (leave out the interaction).`);
  onlyReason('collinear, a curve with two values in a category', await glmmRegression(one('PLO', { x: [3, 5, 8, 6, 9, 4, 7, 2, 5], n: [...eight.n, 31] }, { g: 'a,a,a,a,a,b,b,b,b'.split(','), dose: [1, 2, 3, 4, 5, 1, 1, 3, 3] },
    [category('g'), number('dose', 'poly2')], [{ name: 'dose×g', termA: 'dose', termB: 'g' }])),
    `${COLLINEAR} It also happens with a combination of categories (or a part of the interaction) that no study has, or with a number that is the same, or for a curve has only a few different values, in the studies of a category (leave out the interaction). It also happens with a curve for a moderator with only a few different values (use a linear term).`);
  onlyReason('collinear, a curve with two values', await glmmRegression(one('PLO', eight, { dose: [1, 1, 1, 1, 2, 2, 2, 2] }, [number('dose', 'poly2')])),
    `${COLLINEAR} It also happens with a curve for a moderator with only a few different values (use a linear term).`);
  bubbles.remove();
  plots.forEach(svg => svg.remove());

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
    const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    chk(`MV ${name} — references under a heading, and the same date in both`, /<section>\s*<h2>References<\/h2>/.test(body) && [body, docxText].every(t => t.includes(today)));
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

  console.log('--- Network mode ---');
  makeSvg('networkGraph');
  makeSvg('networkForestPlot');
  makeSvg('networkRankPlot');
  makeSvg('networkFunnelPlot');
  await networkReportTests(chk);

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
