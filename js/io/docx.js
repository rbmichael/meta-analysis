// =============================================================================
// docx.js — Word (.docx) export
// =============================================================================
// Exports buildDocx(args) → Promise<Blob>.
// args is the same shape as buildReport() in report.js.
// Always uses APA formatting.
//
// Requires window.JSZip (loaded via CDN <script> in index.html).
//
// Dependencies
// ------------
//   format.js    fmt, fmtP_APA, fmtCI_APA
//   plots.js     drawForest, drawCumulativeForest, drawCaterpillarPlot
//   export.js    serializeSVG, liveSVG, collectPagedSVGs
//   constants.js Z_95
//   report.js    CITATIONS, collectCitations

import { fmt, fmtP_APA, fmtCI_APA } from "../core/format.js";
import { xmlSafe } from "../core/utils-html.js";
import { drawForest, drawCumulativeForest, drawCaterpillarPlot, drawBlupPlot } from "../plots/plots.js";
import { serializeSVG, liveSVG, collectPagedSVGs } from "./export.js";
import { Z_95 } from "../core/constants.js";
import { normalQuantile } from "../core/utils.js";
import { adjustPvals } from "../stats/regression.js";
import { CITATIONS, collectCitations } from "./report.js";
import { summaryData, pubBiasData, pCurveData, puniformData, selModelData,
         influenceData, subgroupData, studyTableData, regressionData,
         regressionFittedData, locationScaleData, permutationData, regressionProblem, regressionBubbleNote,
         rveData, threeLevelData, sensitivityData, forestNote, cumulativeNote, orchardNote,
         pooledK, inverseVarianceNote, goshSampleLine, withNote, arrowNote,
         bayesData, bayesSensitivityData, cellRich, convergenceBadge,
         mvPooledData, mvHeterogeneityData, mvCovarianceData, mvCorrelationData, mvTestsData,
         mvTables, mvFitLine, mvStudyData } from "./sections.js";

// serializeSVG, liveSVG and collectPagedSVGs are imported from export.js.

// ---------------------------------------------------------------------------
// SVG → PNG rasterisation (canvas pipeline from export.js)
// ---------------------------------------------------------------------------

function parseSVGDims(svgString) {
  const w = parseFloat(svgString.match(/\swidth="([^"]+)"/)?.[1]  || "800");
  const h = parseFloat(svgString.match(/\sheight="([^"]+)"/)?.[1] || "600");
  return { w: isFinite(w) && w > 0 ? w : 800, h: isFinite(h) && h > 0 ? h : 600 };
}

// Returns Promise<{blob, svgW, svgH}> or null on failure.
//
// scale=2: canvas is rendered at 2× CSS pixel dimensions for retina/high-DPI
// quality. The PNG file therefore contains svgW*2 × svgH*2 pixels.
//
// IMPORTANT — scale does NOT affect the EMU display dimensions in the DOCX.
// inlineImage() always uses svgW and svgH (1× CSS px), which maps correctly to
// physical size via PX_EMU = 9525 (1 CSS px = 1/96 inch = 9525 EMU). The result
// is a 192 dpi PNG rendered at a 96 dpi physical frame — exactly what Word and
// PDF renderers need for retina-quality output. No downsampling occurs.
async function svgStringToPng(svgString, scale = 2) {
  if (!svgString) return null;
  const { w: svgW, h: svgH } = parseSVGDims(svgString);
  const canvas = document.createElement("canvas");
  canvas.width  = Math.round(svgW * scale);
  canvas.height = Math.round(svgH * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, svgW, svgH);
  const dataURL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgString);
  const blob = await new Promise(resolve => {
    const img = new Image();
    img.onload  = () => { ctx.drawImage(img, 0, 0); canvas.toBlob(b => resolve(b || null), "image/png"); };
    img.onerror = () => resolve(null);
    img.src = dataURL;
  });
  return blob ? { blob, svgW, svgH } : null;
}

// ---------------------------------------------------------------------------
// Hyperlink manager
// ---------------------------------------------------------------------------

// Deduplicating hyperlink rId registry.
//
// rId namespace in document.xml.rels:
//   rId{n}      — images (1-based, assigned in imgReg build loop)
//   rIdH{n}     — hyperlinks (assigned here; "H" infix prevents collision with images)
//   rIdStyles, rIdSettings — fixed literal suffixes, no overlap with either above
//
// Deduplication: same URL submitted twice → same rIdH{n} returned both times.
// The Map guarantees each URL appears exactly once in the rels file regardless
// of how many times it is referenced in the document body.
class HyperlinkManager {
  constructor() { this._map = new Map(); this._n = 0; }
  getId(url) {
    if (this._map.has(url)) return this._map.get(url);
    const id = `rIdH${++this._n}`;
    this._map.set(url, id);
    return id;
  }
  entries() { return Array.from(this._map.entries()).map(([url, id]) => ({ id, url })); }
}

// ---------------------------------------------------------------------------
// Open XML primitive builders
// ---------------------------------------------------------------------------

function xmlEsc(s) {
  return xmlSafe(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Plain text run.
function run(text) {
  if (text === null || text === undefined || text === "") return "";
  return `<w:r><w:t xml:space="preserve">${xmlEsc(String(text))}</w:t></w:r>`;
}

// Bold run.
function bold(text) {
  if (!text) return "";
  return `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${xmlEsc(String(text))}</w:t></w:r>`;
}

// Italic run.
function italic(text) {
  if (!text) return "";
  return `<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${xmlEsc(String(text))}</w:t></w:r>`;
}

// Render a string that may contain <em>…</em> and <sub>…</sub> tags as OOXML runs.
// Delegates parsing to cellRich() from sections.js.
function richRuns(text, { bold: isBold = false } = {}) {
  if (!text) return "";
  const bTag = isBold ? "<w:b/>" : "";
  return cellRich(text).map(r => {
    const t = xmlEsc(r.text);
    if (!t) return "";
    const iTag = r.italic ? "<w:i/>" : "";
    const sTag = r.sub ? '<w:vertAlign w:val="subscript"/>' : "";
    return `<w:r><w:rPr>${bTag}${iTag}${sTag}</w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`;
  }).join("");
}

// External hyperlink. rId must be registered in document.xml.rels.
function hyperlink(rId, text) {
  return `<w:hyperlink r:id="${rId}" w:history="1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr><w:t xml:space="preserve">${xmlEsc(String(text))}</w:t></w:r></w:hyperlink>`;
}

// Paragraph. content is pre-built run/hyperlink XML; style is optional styleId.
function para(content, style) {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
  return `<w:p>${pPr}${content}</w:p>`;
}

// Convenience: paragraph with plain text.
function paraText(text, style) { return para(run(text), style); }

// Inline image paragraph. svgW/svgH are the original SVG CSS pixel dimensions
// (1× scale, not the 2× canvas used during rasterisation). imgIdx is the
// 1-based document image counter (used for docPr id/name).
//
// PX_EMU = 9525: 1 CSS px = 1/96 inch; 1 inch = 914 400 EMU → 914400/96 = 9525.
// MAX_CX = 5 486 400 EMU = 6 inches (standard body width for 1.25" margins on
// US Letter). Images wider than this are scaled down proportionally.
function inlineImage(rId, svgW, svgH, imgIdx) {
  const MAX_CX  = 5486400; // 6 inches in EMU (body width at 1.25" margins)
  const PX_EMU  = 9525;    // 1 CSS px at 96 dpi = 914400/96 = 9525 EMU
  let cxEmu = Math.round(svgW * PX_EMU);
  let cyEmu = Math.round(svgH * PX_EMU);
  if (cxEmu > MAX_CX) { cyEmu = Math.round(cyEmu * MAX_CX / cxEmu); cxEmu = MAX_CX; }
  const NS_A   = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const NS_PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";
  return `<w:p><w:r><w:drawing>
  <wp:inline distT="0" distB="0" distL="0" distR="0">
    <wp:extent cx="${cxEmu}" cy="${cyEmu}"/>
    <wp:docPr id="${imgIdx}" name="Figure${imgIdx}"/>
    <wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NS_A}" noChangeAspect="1"/></wp:cNvGraphicFramePr>
    <a:graphic xmlns:a="${NS_A}">
      <a:graphicData uri="${NS_PIC}">
        <pic:pic xmlns:pic="${NS_PIC}">
          <pic:nvPicPr>
            <pic:cNvPr id="${imgIdx}" name="Figure${imgIdx}"/>
            <pic:cNvPicPr/>
          </pic:nvPicPr>
          <pic:blipFill>
            <a:blip r:embed="${rId}"/>
            <a:stretch><a:fillRect/></a:stretch>
          </pic:blipFill>
          <pic:spPr>
            <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cxEmu}" cy="${cyEmu}"/></a:xfrm>
            <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          </pic:spPr>
        </pic:pic>
      </a:graphicData>
    </a:graphic>
  </wp:inline>
</w:drawing></w:r></w:p>`;
}

// Convert an HTML citation string (from CITATIONS) to OOXML run+hyperlink XML.
// Handles: <em>…</em>, <a href="…">…</a>, <br>, &amp;, &lt;, &gt;
function citationToRunXML(htmlStr, linkMgr) {
  // Unescape HTML entities (the CITATIONS strings use &amp; etc.)
  const s = htmlStr
    .replace(/&amp;/g,  "&")
    .replace(/&lt;/g,   "<")
    .replace(/&gt;/g,   ">")
    .replace(/&quot;/g, '"');

  const parts = [];
  const re = /<em>(.*?)<\/em>|<a href="([^"]+)">(.*?)<\/a>|<br>/g;
  let lastIdx = 0, m;
  while ((m = re.exec(s)) !== null) {
    const before = s.slice(lastIdx, m.index);
    if (before) parts.push(run(before));
    if (m[0] === "<br>") {
      parts.push(run("  "));          // separator between dual entries (Duval & Tweedie)
    } else if (m[1] !== undefined) {
      parts.push(italic(m[1]));
    } else {
      parts.push(hyperlink(linkMgr.getId(m[2]), m[3]));
    }
    lastIdx = m.index + m[0].length;
  }
  const after = s.slice(lastIdx);
  if (after) parts.push(run(after));
  return parts.join("");
}

// ---------------------------------------------------------------------------
// APA table builder
// ---------------------------------------------------------------------------
// headers : string[]
// rows    : Array<Array<string>>  — each inner string is pre-built OOXML run XML
// Returns an array of XML string chunks (title para, subtitle para, tbl, note para).

const TABLE_W = 9360; // twips; 6.5" usable width
const cellMargin = size => size < 24 ? 60 : 108;                         // left and right; 108 is the default of Word

// Estimated width in twips of text in 12 pt Times New Roman
const textW = (s, isBold) => [...s].reduce((w, c) =>
  w + (/[ .,;:'|!ijltfI\-()[\]·]/.test(c) ? 75 : /[A-Zmw%—+=<>≥≤]/.test(c) ? 165 : 120), 0) * (isBold ? 1.07 : 1);

// Column widths by content, and the font size in half-points. No word or interval is broken and only the widest columns wrap.
// The font is smaller if the table does not fit otherwise. headers, rows: run XML of each cell
export function columnLayout(headers, rows) {
  const measure = xml => {
    const s = [...(xml || "").matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(r => r[1]).join("").replace(/&\w+;/g, "&");
    const b = /<w:b\/>/.test(xml);
    return { full: textW(s, b), word: Math.max(0, ...(s.match(/\[[^\]]*\]\S*|\S+/g) ?? []).map(w => textW(w, b))) };
  };
  const cells = headers.map((h, i) => {
    const head = measure(h), body = rows.map(r => measure(r[i]));
    const min = Math.max(head.word, ...body.map(c => c.word));
    return { min, body: Math.max(min, ...body.map(c => c.full)), full: Math.max(min, head.full, ...body.map(c => c.full)) };
  });
  const sum = a => a.reduce((s, v) => s + v, 0);
  let size, cols;
  for (size of [24, 22, 20, 18, 16]) {
    const width = w => w * size / 24 + 2 * cellMargin(size) + 40;        // 40: room for error
    cols = cells.map(c => ({ min: width(c.min), body: width(c.body), full: width(c.full) }));
    if (sum(cols.map(c => c.min)) <= TABLE_W) break;
  }
  // Headers wrap before the cells below them do
  const key = sum(cols.map(c => c.body)) > TABLE_W ? "body" : "full";
  const capped = cap => cols.map(c => Math.max(c.min, Math.min(c[key], cap)));
  let lo = 0, hi = TABLE_W;                                              // largest width that no column may exceed
  for (let i = 0; i < 30; i++) {
    const cap = (lo + hi) / 2;
    if (sum(capped(cap)) > TABLE_W) hi = cap; else lo = cap;
  }
  const scale = TABLE_W / sum(capped(lo));                               // fill the page; below 1 only if even the words do not fit
  return { size, widths: capped(lo).map(v => Math.floor(v * scale)) };
}

function apaTableDocx(tableNum, subtitle, headers, rows, note) {
  const headerXML = headers.map(h => richRuns(h, { bold: true }));
  const { size, widths } = columnLayout(headerXML, rows);
  const pPr       = size < 24 ? `<w:pPr><w:pStyle w:val="APATableText${size}"/></w:pPr>` : "";
  const tcW       = i => `<w:tcW w:w="${widths[i]}" w:type="dxa"/>`;
  const gridCols  = widths.map(w => `<w:gridCol w:w="${w}"/>`).join("");

  const headerRow = `<w:tr>
  <w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>
  ${headerXML.map((h, i) => `<w:tc>
    <w:tcPr>${tcW(i)}<w:tcBorders>
      <w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>
    </w:tcBorders></w:tcPr>
    <w:p>${pPr}${h}</w:p>
  </w:tc>`).join("")}
</w:tr>`;

  const bodyRowsXML = rows.map(cells => `<w:tr>
  <w:trPr><w:cantSplit/></w:trPr>
  ${cells.map((cellXML, i) => `<w:tc><w:tcPr>${tcW(i)}</w:tcPr><w:p>${pPr}${cellXML || ""}</w:p></w:tc>`).join("")}
</w:tr>`).join("\n");

  const tableXML = `<w:tbl>
<w:tblPr>
  <w:tblW w:w="${TABLE_W}" w:type="dxa"/>
  <w:tblBorders>
    <w:top     w:val="single" w:sz="12" w:space="0" w:color="000000"/>
    <w:left    w:val="none"   w:sz="0"  w:space="0" w:color="auto"/>
    <w:bottom  w:val="single" w:sz="12" w:space="0" w:color="000000"/>
    <w:right   w:val="none"   w:sz="0"  w:space="0" w:color="auto"/>
    <w:insideH w:val="none"   w:sz="0"  w:space="0" w:color="auto"/>
    <w:insideV w:val="none"   w:sz="0"  w:space="0" w:color="auto"/>
  </w:tblBorders>${size < 24 ? `
  <w:tblCellMar><w:left w:w="${cellMargin(size)}" w:type="dxa"/><w:right w:w="${cellMargin(size)}" w:type="dxa"/></w:tblCellMar>` : ""}
</w:tblPr>
<w:tblGrid>${gridCols}</w:tblGrid>
${headerRow}
${bodyRowsXML}
</w:tbl>`;

  const notePara = note
    ? `<w:p><w:pPr><w:pStyle w:val="APANote"/></w:pPr>${italic("Note.")}${richRuns(" " + note)}</w:p>`
    : "";

  return [
    paraText(`Table ${tableNum}`, "APATableTitle"),
    paraText(subtitle, "APATableSubtitle"),
    tableXML,
    ...(notePara ? [notePara] : []),
  ];
}

// ---------------------------------------------------------------------------
// APA figure builder
// ---------------------------------------------------------------------------
// imgs : Array<{blob, svgW, svgH, rId, idx}> — pre-collected PNG records

function apaFigureDocx(figNum, title, imgs, note) {
  const chunks = [
    paraText(`Figure ${figNum}`, "APAFigureNum"),
    paraText(title, "APAFigureTitle"),
  ];
  for (const img of imgs) {
    if (!img || !img.blob) continue;
    chunks.push(inlineImage(img.rId, img.svgW, img.svgH, img.idx));
  }
  if (note) {
    chunks.push(`<w:p><w:pPr><w:pStyle w:val="APANote"/></w:pPr>${italic("Note.")}${run(" " + note)}</w:p>`);
  }
  return chunks;
}

// ---------------------------------------------------------------------------
// Section body builders
// Each returns an array of OOXML XML string chunks.
// ---------------------------------------------------------------------------

// Returns a one-element array with a warning paragraph (ℹ for severity "info"), or [] when there is no badge.
function convWarnPara(badge) {
  if (!badge) return [];
  return [paraText(`${badge.severity === "info" ? "ℹ" : "⚠"} ${badge.text}`)];
}

function docSummary(args, ctx) {
  const d = summaryData(args);
  return [
    paraText("Summary", "Heading1"),
    paraText(d.settings),
    ...convWarnPara(d.missingR),
    ...convWarnPara(d.cluster),
    ...convWarnPara(d.convergence),
    ...apaTableDocx(ctx.nextTable(), d.subtitle, d.headers,
      d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docPubBias(args, ctx) {
  const d = pubBiasData(args);
  return [
    paraText("Publication Bias", "Heading1"),
    ...apaTableDocx(ctx.nextTable(), "Tests of Publication Bias",
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
    paraText(d.fsnLine),
  ];
}

function docPCurve(args, ctx) {
  const d = pCurveData(args.pcurve);
  if (!d) return [];
  return [
    paraText("P-curve (Simonsohn et al., 2014)", "Heading1"),
    paraText(`${d.kLine}  ·  Verdict: ${d.verdict}`),
    ...apaTableDocx(ctx.nextTable(), "P-curve Test Statistics",
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docPUniform(args, ctx) {
  const d = puniformData(args);
  if (!d) return [];
  return [
    paraText("P-uniform (van Assen et al., 2015)", "Heading1"),
    paraText(d.kLine),
    ...apaTableDocx(ctx.nextTable(), "P-uniform Bias-Corrected Estimates",
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docSelectionModel(args, ctx) {
  const d = selModelData(args);
  if (!d) return [];
  if (d.problem) return [paraText(d.title, "Heading1"), ...convWarnPara({ severity: "warn", text: d.problem })];
  const N = d.nCols;
  const normalizedRows = d.rows.map(r => {
    const padded = [...r];
    while (padded.length < N) padded.push("");
    return padded.slice(0, N).map(richRuns);
  });
  return [
    paraText(d.title, "Heading1"),
    paraText(d.metaLine),
    ...convWarnPara(d.convergence),
    ...apaTableDocx(ctx.nextTable(), "Selection Model Results", d.headers, normalizedRows, d.note),
  ];
}

function docInfluence(args, ctx) {
  const d = influenceData(args);
  if (!d) return [];
  return [
    paraText("Influence Diagnostics", "Heading1"),
    ...apaTableDocx(ctx.nextTable(), "Leave-One-Out Influence Diagnostics",
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docSensitivity(args, ctx) {
  const d = sensitivityData(args);
  if (!d) return [];
  const looRows = d.loo.rows.map((r, i) => {
    const cells = r.map(richRuns);
    if (d.loo.sigChanges[i]) cells[0] = richRuns(r[0] + " *");
    return cells;
  });
  const estRows = d.est.rows.map(r => r.map(richRuns));
  const chunks = [paraText("Sensitivity Analysis", "Heading1")];
  if (d.loo.rows.length > 0) {
    chunks.push(...apaTableDocx(ctx.nextTable(), "Leave-one-out analysis",
      d.loo.headers, looRows, d.loo.note));
  }
  chunks.push(...apaTableDocx(ctx.nextTable(), "τ² Estimator comparison",
    d.est.headers, estRows, d.est.note));
  return chunks;
}

function docSubgroup(args, ctx) {
  const d = subgroupData(args);
  if (!d) return [];
  return [
    paraText("Subgroup Analysis", "Heading1"),
    ...apaTableDocx(ctx.nextTable(), d.subtitle, d.headers,
      d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docStudyTable(args, ctx) {
  const d = studyTableData(args);
  const bodyRows = [
    ...d.rows.map(r => r.map(richRuns)),
    d.pooledRow.map(bold),
  ];
  return [
    paraText("Study-Level Results", "Heading1"),
    ...apaTableDocx(ctx.nextTable(), d.subtitle,
      d.headers, bodyRows, d.note),
  ];
}

function docRegression(args, ctx) {
  const d = regressionData(args);
  if (!d) return [];
  if (d.problem) return [paraText("Meta-Regression", "Heading1"), ...convWarnPara(d.problem), ...(d.studyNote ? [paraText(d.studyNote)] : [])];
  const chunks = [
    paraText("Meta-Regression", "Heading1"),
    paraText(d.metaLine + (d.metaExtra || "")),
    ...convWarnPara(d.convergence),
    ...apaTableDocx(ctx.nextTable(), "Meta-Regression Coefficients",
      d.coef.headers, d.coef.rows.map(r => r.map(richRuns)), d.coef.note),
  ];
  if (d.modTests) {
    chunks.push(
      paraText("Per-moderator omnibus tests", "Heading2"),
      ...apaTableDocx(ctx.nextTable(), "Per-Moderator Omnibus Tests",
        d.modTests.headers, d.modTests.rows.map(r => r.map(richRuns)), d.modTests.note),
    );
  }
  const fd = regressionFittedData(args.reg);
  if (fd) {
    chunks.push(
      paraText("Fitted values & residuals", "Heading2"),
      ...apaTableDocx(ctx.nextTable(), "Meta-Regression Fitted Values and Residuals",
        fd.headers, fd.rows.map(({ cells }) => cells.map(richRuns)), fd.note),
    );
  }
  return chunks;
}

function docBayes(args, ctx) {
  const { getImgs } = args;
  const d = bayesData(args);
  if (!d) return [];
  if (d.problem) return [paraText("Bayesian Meta-Analysis", "Heading1"), ...convWarnPara({ severity: "warn", text: d.problem })];
  const muImgs  = getImgs("bayesMu");
  const tauImgs = getImgs("bayesTau");
  if (!muImgs.length && !tauImgs.length) return [];
  const chunks = [
    paraText("Bayesian Meta-Analysis", "Heading1"),
    paraText(d.priorLine),
    ...apaTableDocx(ctx.nextTable(), d.tableName,
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
  ];
  if (muImgs.length)  chunks.push(...apaFigureDocx(ctx.nextFigure(), `Posterior distribution of pooled effect μ (${d.profileLabel})`, muImgs, d.muPriorNote));
  if (tauImgs.length) chunks.push(...apaFigureDocx(ctx.nextFigure(), "Posterior distribution of between-study standard deviation τ", tauImgs, d.tauPriorNote));
  const sensD = bayesSensitivityData(args.sensitivityRows, args.profile, args.ciLevel);
  if (sensD) {
    chunks.push(...apaTableDocx(ctx.nextTable(), sensD.tableName,
      sensD.headers, sensD.rows.map(r => r.map(richRuns)), sensD.note));
  }
  return chunks;
}

function docRve(args, ctx) {
  const d = rveData(args);
  if (!d) return [];
  return [
    paraText("Robust Variance Estimation (RVE)", "Heading1"),
    ...apaTableDocx(ctx.nextTable(), "RVE Pooled Estimate",
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docThreeLevel(args, ctx) {
  const d = threeLevelData(args);
  if (!d) return [];
  return [
    paraText("Three-Level Meta-Analysis", "Heading1"),
    ...convWarnPara(d.convergence),
    ...apaTableDocx(ctx.nextTable(), "Three-Level Model Estimates",
      d.headers, d.rows.map(r => r.map(richRuns)), d.note),
  ];
}

function docLocationScale(args, ctx) {
  const d = locationScaleData(args.ls, args.ciLevel ?? "95", inverseVarianceNote(args, args.ivMethod ? undefined : ""));
  if (!d) return [];
  if (d.problem) return [paraText("Location-Scale Model", "Heading1"), ...convWarnPara(d.problem)];
  const chunks = [
    paraText("Location-Scale Model", "Heading1"),
    paraText(d.metaLine),
    ...convWarnPara(d.convergence),
    ...convWarnPara(d.better),
    ...apaTableDocx(ctx.nextTable(), "Location Model Coefficients",
      d.locCoef.headers, d.locCoef.rows.map(r => r.map(richRuns)), d.locCoef.note),
    ...apaTableDocx(ctx.nextTable(), "Scale Model Coefficients",
      d.scaleCoef.headers, d.scaleCoef.rows.map(r => r.map(richRuns)), d.scaleCoef.note),
  ];
  if (d.fitted) {
    chunks.push(
      paraText("Fitted values & study-specific τ²ᵢ", "Heading2"),
      ...apaTableDocx(ctx.nextTable(), "Location-Scale Fitted Values",
        d.fitted.headers, d.fitted.rows.map(r => r.map(richRuns)), d.fitted.note),
    );
  }
  return chunks;
}

function docPermutation(args, ctx) {
  const { permResult, reg } = args;
  const d = permutationData(permResult, reg);
  if (!d) return [];

  const headers = ["Test", "Statistic", "Observed", "p (perm.)"];
  const omniRow = [run("Omnibus QM"), richRuns(d.omniLabel), run(fmt(d.omniObserved)), run(fmtP_APA(d.omniP))];
  const modRows = d.mods.map(m => [
    run(m.name), richRuns(m.label),
    run(isFinite(m.observed) ? fmt(m.observed) : "—"),
    run(isFinite(m.p) ? fmtP_APA(m.p) : "—"),
  ]);
  const rows = [omniRow, ...modRows];
  const note = `${d.nPerm} permutations; τ\xB2 re-estimated per permutation. Permutation p = (1 + #≥observed) / (B + 1).`;
  return [
    paraText("Permutation Test", "Heading1"),
    ...apaTableDocx(ctx.nextTable(), "Permutation Test Results", headers, rows, note),
  ];
}

function docReferences(args, linkMgr) {
  const keys = collectCitations(args);
  if (!keys.length) return [];

  const chunks = [paraText("References", "Heading1")];

  const items = keys
    .map(k => CITATIONS[k])
    .filter(Boolean)
    .filter((ref, i, arr) => arr.indexOf(ref) === i)    // de-duplicate (ML/REML share text)
    .sort((a, b) => {
      const plain = s => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
      return plain(a).localeCompare(plain(b));
    });

  for (const htmlStr of items) {
    const runXML = citationToRunXML(htmlStr, linkMgr);
    chunks.push(`<w:p><w:pPr><w:pStyle w:val="APAReference"/></w:pPr>${runXML}</w:p>`);
  }

  return chunks;
}

// ---------------------------------------------------------------------------
// Static XML templates
// ---------------------------------------------------------------------------

function contentTypesXML(imageCount) {
  const imgEntries = Array.from({ length: imageCount }, (_, i) =>
    `  <Override PartName="/word/media/image${i + 1}.png" ContentType="image/png"/>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml"  ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml"   ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
${imgEntries}
</Types>`;
}

function rootRelsXML() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
}

function settingsXML() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:compat>
    <w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>
  </w:compat>
</w:settings>`;
}

function stylesXML() {
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:docDefaults>
    <w:rPrDefault><w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="24"/><w:szCs w:val="24"/>
    </w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="0"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="160" w:after="40"/></w:pPr>
    <w:rPr><w:b/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="APATableTitle">
    <w:name w:val="APA Table Title"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="0"/></w:pPr>
    <w:rPr><w:b/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="APATableSubtitle">
    <w:name w:val="APA Table Subtitle"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="0" w:after="60"/></w:pPr>
    <w:rPr><w:i/></w:rPr>
  </w:style>
${[22, 20, 18, 16].map(s => `  <w:style w:type="paragraph" w:styleId="APATableText${s}">
    <w:name w:val="APA Table Text ${s / 2} pt"/><w:basedOn w:val="Normal"/>
    <w:rPr><w:sz w:val="${s}"/><w:szCs w:val="${s}"/></w:rPr>
  </w:style>`).join("\n")}
  <w:style w:type="paragraph" w:styleId="APAFigureNum">
    <w:name w:val="APA Figure Num"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="0"/></w:pPr>
    <w:rPr><w:b/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="APAFigureTitle">
    <w:name w:val="APA Figure Title"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="0" w:after="60"/></w:pPr>
    <w:rPr><w:i/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="APANote">
    <w:name w:val="APA Note"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="40" w:after="0"/></w:pPr>
    <w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="APAReference">
    <w:name w:val="APA Reference"/><w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:after="120"/><w:ind w:left="720" w:hanging="720"/></w:pPr>
    <w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="character" w:styleId="Hyperlink">
    <w:name w:val="Hyperlink"/>
    <w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr>
  </w:style>
</w:styles>`;
}

function wrapDocumentXML(bodyContent) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
<w:body>
${bodyContent}
<w:sectPr>
  <w:pgSz w:w="12240" w:h="15840"/>
  <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
</w:sectPr>
</w:body>
</w:document>`;
}

function docRelsXML(imageCount, linkMgr) {
  const imgRels = Array.from({ length: imageCount }, (_, i) =>
    `  <Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${i + 1}.png"/>`
  ).join("\n");

  const linkRels = linkMgr.entries().map(({ id, url }) =>
    `  <Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xmlEsc(url)}" TargetMode="External"/>`
  ).join("\n");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles"   Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"   Target="styles.xml"/>
  <Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
${imgRels}
${linkRels}
</Relationships>`;
}

// ---------------------------------------------------------------------------
// buildDocx() — main entry point
// ---------------------------------------------------------------------------

export async function buildDocx(args) {
  const {
    studies, m, profile, reg, tf, influence, subgroup,
    method, ciMethod, ciLevel, useTF, mAdjusted,
    forestOptions, cumForestOptions, caterpillarOptions, blupOptions,
    pcurve, puniform, sel, selLabel,
    gosh, goshXAxis,
    bayesResult, bayesReMean,
    sensitivityRows,
    plotTheme,
    mccMethod = "none",
    exportScale = 3,
  } = args;

  const theme = plotTheme ?? "default";

  const widthCiLabel = (ciLevel ?? "95") + "% CI";
  const widthCrLabel = (ciLevel ?? "95") + "% CrI";

  const mccLabel  = mccMethod === "bonferroni" ? "Bonferroni" : mccMethod === "holm" ? "Holm" : "";
  const rawModPs  = Array.isArray(reg?.modTests) ? reg.modTests.map(mt => mt.QMp) : [];
  const adjPs     = mccMethod !== "none" && rawModPs.length > 1 ? adjustPvals(rawModPs, mccMethod) : null;

  // Augment args so section helpers can access CI width labels and MCC data
  const docArgs = { ...args, widthCiLabel, widthCrLabel, adjPs, mccLabel };

  // ── 1. Collect all SVG strings synchronously ────────────────────────────

  // Named sets: key → string[]
  const svgArrays = new Map();

  svgArrays.set("forest",
    forestOptions
      ? collectPagedSVGs("forestPlot", drawForest, [studies, forestOptions.m ?? m], { ...forestOptions, theme })
      : [liveSVG("forestPlot")].filter(Boolean));

  svgArrays.set("funnel",       [liveSVG("funnelPlot")].filter(Boolean));
  svgArrays.set("influence",    [liveSVG("influencePlot")].filter(Boolean));
  svgArrays.set("blup",
    blupOptions
      ? collectPagedSVGs("blupPlot", drawBlupPlot, [blupOptions.result, profile], { ...blupOptions, theme })
      : []);
  svgArrays.set("baujat",       [liveSVG("baujatPlot")].filter(Boolean));
  svgArrays.set("qqplot",       [liveSVG("qqPlot")].filter(Boolean));
  svgArrays.set("radial",       [liveSVG("radialPlot")].filter(Boolean));
  svgArrays.set("labbe",        [liveSVG("labbePlot")].filter(Boolean));

  svgArrays.set("cumForest",
    cumForestOptions
      ? collectPagedSVGs("cumulativePlot", drawCumulativeForest,
          [cumForestOptions.results, cumForestOptions.profile ?? profile], { ...cumForestOptions, theme })
      : [liveSVG("cumulativePlot")].filter(Boolean));

  svgArrays.set("cumFunnel",    [liveSVG("cumulativeFunnelPlot")].filter(Boolean));
  svgArrays.set("pcurve",       [liveSVG("pCurvePlot")].filter(Boolean));
  svgArrays.set("puniformPlot", [liveSVG("pUniformPlot")].filter(Boolean));
  svgArrays.set("orchard",      [liveSVG("orchardPlot")].filter(Boolean));

  svgArrays.set("caterpillar",
    caterpillarOptions
      ? collectPagedSVGs("caterpillarPlot", drawCaterpillarPlot,
          [caterpillarOptions.studies ?? studies, caterpillarOptions.m ?? m, caterpillarOptions.profile ?? profile],
          { ...caterpillarOptions, theme })
      : [liveSVG("caterpillarPlot")].filter(Boolean));

  svgArrays.set("robTL",        [liveSVG("robTrafficLight")].filter(Boolean));
  svgArrays.set("robSummary",   [liveSVG("robSummary")].filter(Boolean));

  // Bubble plots (one key per moderator)
  const bubbleMods = [];  // [{key, mod}] in order
  const bubbleContainer = document.getElementById("bubblePlots");
  const rawBubbles = bubbleContainer
    ? Array.from(bubbleContainer.querySelectorAll("[data-moderator]"))
        .map(el => ({ svg: serializeSVG(el.querySelector("svg")), mod: el.dataset.moderator }))
        .filter(b => b.svg)
    : [];
  const fallbackBubbles = (!rawBubbles.length && bubbleContainer)
    ? Array.from(bubbleContainer.querySelectorAll("svg"))
        .map(el => ({ svg: serializeSVG(el), mod: "" })).filter(b => b.svg)
    : [];
  const allBubbles = rawBubbles.length ? rawBubbles : fallbackBubbles;
  for (let i = 0; i < allBubbles.length; i++) {
    const key = `bubble_${i}`;
    svgArrays.set(key, [allBubbles[i].svg]);
    bubbleMods.push({ key, mod: allBubbles[i].mod });
  }

  if (gosh && !gosh.error) {
    svgArrays.set("gosh", [liveSVG("goshPlot")].filter(Boolean));
  }

  // Profile likelihood + Bayesian
  svgArrays.set("profileLik", [liveSVG("profileLikTau2Plot")].filter(Boolean));
  if (bayesResult && !bayesResult.error) {
    svgArrays.set("bayesMu",  [liveSVG("bayesMuPlot")].filter(Boolean));
    svgArrays.set("bayesTau", [liveSVG("bayesTauPlot")].filter(Boolean));
  }

  // ── 2. Convert all SVGs to PNGs in parallel ─────────────────────────────

  // Flatten to a single array for one Promise.all call.
  const flatItems = [];
  for (const [key, svgs] of svgArrays) {
    for (let i = 0; i < svgs.length; i++) {
      flatItems.push({ key, pageIdx: i });
    }
  }
  // Build a matching flat array of SVG strings for conversion.
  const flatSVGs = [];
  for (const [key, svgs] of svgArrays) {
    for (const svg of svgs) flatSVGs.push(svg);
  }

  const pngResults = await Promise.all(flatSVGs.map(svg => svgStringToPng(svg, exportScale)));

  // Build image registry: key → [{blob, svgW, svgH, rId, idx}]
  const imgReg = new Map();
  let imgCounter = 0;
  for (let i = 0; i < flatItems.length; i++) {
    const { key } = flatItems[i];
    if (!imgReg.has(key)) imgReg.set(key, []);
    const png = pngResults[i];
    if (png && png.blob) {
      imgCounter++;
      imgReg.get(key).push({ ...png, rId: `rId${imgCounter}`, idx: imgCounter });
    }
  }

  const getImgs = key => (imgReg.get(key) || []).filter(img => img.blob);

  // ── 3. Build document body ──────────────────────────────────────────────

  const linkMgr = new HyperlinkManager();
  let _tblN = 0, _figN = 0;
  const ctx = { nextTable: () => ++_tblN, nextFigure: () => ++_figN, imgReg, linkMgr };

  // Helper: emit a named section heading + APA figure from a single image key.
  function figSection(heading, key, apaTitle, apaNote) {
    const imgs = getImgs(key);
    if (!imgs.length) return [];
    return [paraText(heading, "Heading1"), ...apaFigureDocx(ctx.nextFigure(), apaTitle, imgs, apaNote)];
  }

  const k = studies.filter(d => !d.filled).length;
  const ciLabel = ciMethod === "KH" ? "Knapp-Hartung"
                : ciMethod === "t"  ? "t-distribution"
                : ciMethod === "PL" ? "Profile Likelihood"
                : "Normal (z)";
  const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  const ivNote = inverseVarianceNote(args);       // "" if the pooled result is by inverse variance

  const bodyChunks = [
    // Title + metadata
    paraText("Meta-Analysis Report", "Heading1"),
    paraText(`Generated ${date}  ·  k = ${pooledK(m, studies)}${tf.length > 0 ? ` + ${tf.length} imputed` : ""}  ·  ${profile.label}  ·  ${method}  ·  ${ciLabel}`),

    // Summary statistics
    ...docSummary(docArgs, ctx),

    // Forest plot
    ...figSection("Forest Plot", "forest",
      `Forest plot of ${profile.label}, k = ${k} studies`,
      forestNote(args, ciLabel, widthCiLabel)),

    // Individual studies table
    ...docStudyTable(docArgs, ctx),

    // Profile likelihood
    ...(() => {
      const imgs = getImgs("profileLik");
      if (!imgs.length) return [];
      return [
        paraText("Profile Likelihood for τ²", "Heading1"),
        ...apaFigureDocx(ctx.nextFigure(), "Profile likelihood curve for τ²", imgs,
          `Shaded region = ${widthCiLabel} from likelihood-ratio inversion (LRT).`),
      ];
    })(),

    // Bayesian
    ...docBayes({ ...docArgs, getImgs }, ctx),

    // RVE and three-level (cluster-dependent results)
    ...docRve(docArgs, ctx),
    ...docThreeLevel(docArgs, ctx),

    // Publication bias
    ...docPubBias(docArgs, ctx),
    ...(getImgs("funnel").length ? apaFigureDocx(ctx.nextFigure(),
        `Funnel plot of ${profile.label} against standard error`,
        getImgs("funnel"),
        "Each point = one study. Asymmetry may indicate publication bias or between-study heterogeneity.") : []),

    // Sensitivity analysis
    ...docSensitivity(docArgs, ctx),

    ...docSubgroup(docArgs, ctx),

    // Influence diagnostics
    ...docInfluence(docArgs, ctx),

    ...figSection("Influence Plot", "influence",
      `Influence diagnostics for k = ${k} studies`,
      withNote("Each point = one study. Dashed lines = thresholds: hat value 2/k and Cook's distance 4/k.", ivNote)),

    ...figSection("BLUPs", "blup",
      `Best linear unbiased predictions (BLUPs) for k = ${k} studies`,
      "Shrunken study-level estimates sorted by effect size."),

    ...figSection("Baujat Plot", "baujat",
      "Baujat plot of contribution to Q statistic against overall influence on the pooled estimate", inverseVarianceNote(args, "")),

    ...figSection("Normal Q-Q Plot", "qqplot",
      "Normal Q-Q plot of internally standardised residuals from the random-effects model",
      withNote("Points near the reference line support the normality assumption. Orange points have |z| > 2.", ivNote)),

    ...figSection("Radial (Galbraith) Plot", "radial",
      "Radial (Galbraith) plot of standardised effect against reciprocal of standard error",
      "Points near the reference line support homogeneity. Outliers may indicate heterogeneity."),

    ...figSection("L'Abbé Plot", "labbe",
      `L'Abbé plot of event rates for ${profile.label}`,
      "Each point = one study. Point area proportional to the number of participants. Applicable to OR, RR, and RD only."),

    // Cumulative analysis
    ...figSection("Cumulative Forest Plot", "cumForest",
      `Cumulative forest plot of ${profile.label}`,
      cumulativeNote(cumForestOptions?.order, widthCiLabel, { m, results: cumForestOptions?.results })),

    ...figSection("Cumulative Funnel Plot", "cumFunnel", "Cumulative funnel plot", ""),

    // Alternative visualisations
    ...figSection("Orchard Plot", "orchard",
      `Orchard plot of ${profile.label}`,
      orchardNote(args)),

    ...figSection("Caterpillar Plot", "caterpillar",
      `Caterpillar plot of study-level ${profile.label}, sorted by effect size`,
      `Error bars = ${widthCiLabel}.`),

    // P-value analyses
    ...docPCurve(docArgs, ctx),

    ...figSection("P-curve", "pcurve",
      "P-curve of statistically significant results (p < .05)",
      "Simonsohn et al. (2014). Only studies with p < .05 included."),
    ...docPUniform(docArgs, ctx),

    ...figSection("P-uniform", "puniformPlot", "P-uniform plot (van Assen et al., 2015)", arrowNote([m.ciLow, m.ciHigh])),

    // Selection model
    ...docSelectionModel(docArgs, ctx),

    // GOSH plot
    ...figSection("GOSH Plot", "gosh",
      `Graphical Display of Study Heterogeneity (GOSH) plot, k = ${k} studies`,
      withNote(`Each point = one non-empty subset. x-axis: ${goshXAxis === "Q" ? "Q (Cochran's Q)" : goshXAxis === "n" ? "n (subset size)" : "I² (%)"}.`
        + (gosh && !gosh.error ? ` ${goshSampleLine(gosh)}` : ""), inverseVarianceNote(args, ""))),

    // Risk of bias
    ...figSection("Risk-of-bias Traffic Light", "robTL", "Risk-of-bias traffic-light plot", ""),
    ...figSection("Risk-of-bias Summary",        "robSummary", "Risk-of-bias summary plot",  ""),

    // Location-scale model
    ...docLocationScale(docArgs, ctx),

    // Meta-regression
    ...docRegression(docArgs, ctx),

    // Permutation test
    ...docPermutation(docArgs, ctx),

    // Bubble plots (one figure per moderator)
    ...(regressionProblem(reg) ? [] : bubbleMods).flatMap(({ key, mod }) => {
      const imgs = getImgs(key);
      if (!imgs.length) return [];
      const title = mod
        ? `Bubble plot of ${mod} against ${profile.label}`
        : `Bubble plot of meta-regression moderator against ${profile.label}`;
      return [
        paraText(mod ? `Bubble Plot — ${mod}` : "Bubble Plot", "Heading1"),
        ...apaFigureDocx(ctx.nextFigure(), title, imgs,
          reg?.isGLMM ? regressionBubbleNote(reg) : "Line = meta-regression fit. Point area proportional to random-effects weight."),
      ];
    }),

    // References
    ...docReferences(args, linkMgr),
  ].filter(chunk => chunk != null && chunk !== "");

  // ── 4. Assemble ZIP ─────────────────────────────────────────────────────

  const zip = new window.JSZip();
  zip.file("[Content_Types].xml", contentTypesXML(imgCounter));
  zip.file("_rels/.rels",          rootRelsXML());
  zip.file("word/document.xml",    wrapDocumentXML(bodyChunks.join("\n")));
  zip.file("word/styles.xml",      stylesXML());
  zip.file("word/settings.xml",    settingsXML());
  zip.file("word/_rels/document.xml.rels", docRelsXML(imgCounter, linkMgr));

  // Add PNG files — must be in rId order (rId1 = image1.png, etc.)
  let fileIdx = 0;
  for (const imgs of imgReg.values()) {
    for (const img of imgs) {
      if (img.blob) {
        fileIdx++;
        zip.file(`word/media/image${fileIdx}.png`, img.blob);
      }
    }
  }

  return zip.generateAsync({ type: "blob" });
}

// ---------------------------------------------------------------------------
// Multivariate DOCX builder
// ---------------------------------------------------------------------------

// forestSVGs: SVG strings of every forest plot page, from mvForestSVGs() in ui-mv.js.
export async function buildMVDocx({ res, rows = [], alpha = 0.05, exportScale = 3, forestSVGs = [], rho, messages = [] }) {
  const { k, P, method, struct, warnings: engineWarnings = [] } = res;
  const toDocxRows = dataRows => dataRows.map(r => r.map(c => richRuns(c)));

  // Convert SVGs to PNGs
  const pngResults = await Promise.all(forestSVGs.map(s => svgStringToPng(s, exportScale)));
  let imgCounter = 0;
  const forestImgs = pngResults.map(png => {
    if (!png || !png.blob) return null;
    imgCounter++;
    return { ...png, rId: `rId${imgCounter}`, idx: imgCounter };
  }).filter(Boolean);

  // APA counters
  let _tblN = 0, _figN = 0;
  const nextTable  = () => ++_tblN;
  const nextFigure = () => ++_figN;

  // Tables and figures are numbered as they are built, so build them in document order.
  const tableChunks = d => [...apaTableDocx(nextTable(), d.title, d.headers, toDocxRows(d.rows), d.note), para("")];

  const resultChunks = mvTables(res, alpha).flatMap(tableChunks);
  const studyD       = mvStudyData(rows, alpha);
  const studyChunks  = studyD ? tableChunks(studyD) : [];
  const forestChunks = forestImgs.length
    ? [...apaFigureDocx(nextFigure(), "Forest plot of multivariate meta-analysis results", forestImgs, ""), para("")]
    : [];

  // References
  const linkMgr = new HyperlinkManager();
  const mvCitationHTMLs = [
    `Berkey, C. S., Hoaglin, D. C., Antczak-Bouckoms, A., Mosteller, F., &amp; Colditz, G. A. (1998). Meta-analysis of multiple outcomes by regression with random effects. <em>Statistics in Medicine</em>, <em>17</em>(22), 2537–2550.`,
    `Cheung, M. W.-L. (2014). Modeling dependent effect sizes with three-level meta-analyses: a structural equation modeling approach. <em>Psychological Methods</em>, <em>19</em>(2), 211–229.`,
    `Cochran, W. G. (1954). The combination of estimates from different experiments. <em>Biometrics</em>, <em>10</em>(1), 101–129.`,
    `Higgins, J. P. T., Thompson, S. G., Deeks, J. J., &amp; Altman, D. G. (2003). Measuring inconsistency in meta-analyses. <em>BMJ</em>, <em>327</em>(7414), 557–560.`,
    `Jackson, D., Riley, R., &amp; White, I. R. (2011). Multivariate meta-analysis: Potential and promise. <em>Statistics in Medicine</em>, <em>30</em>(20), 2481–2498.`,
    `Riley, R. D., Abrams, K. R., Sutton, A. J., Lambert, P. C., &amp; Thompson, J. R. (2007). Bivariate random-effects meta-analysis and the estimation of between-study correlation. <em>BMC Medical Research Methodology</em>, <em>7</em>, 3.`,
    `Viechtbauer, W. (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. <em>Journal of Educational and Behavioral Statistics</em>, <em>30</em>(3), 261–293.`,
  ];
  const refChunks = [
    paraText("References", "Heading1"),
    ...mvCitationHTMLs.map(html =>
      `<w:p><w:pPr><w:pStyle w:val="APAReference"/></w:pPr>${citationToRunXML(html, linkMgr)}</w:p>`
    ),
  ];

  const bodyChunks = [
    para(bold("Multivariate Meta-Analysis Report"), "Heading1"),
    paraText(`Generated ${new Date().toLocaleDateString()} · k = ${k} studies, P = ${P} outcomes · ${method}, Ψ = ${struct}`, "APANote"),
    ...convWarnPara(convergenceBadge(res.convergence)),
    ...[...messages, ...engineWarnings].map(w => paraText(`⚠ ${w}`)),
    para(""),
    ...resultChunks,
    paraText(mvFitLine(res, rho), "APANote"),
    para(""),
    ...forestChunks,
    ...studyChunks,
    ...refChunks,
  ].filter(Boolean);

  const zip = new window.JSZip();
  zip.file("[Content_Types].xml", contentTypesXML(imgCounter));
  zip.file("_rels/.rels",          rootRelsXML());
  zip.file("word/document.xml",    wrapDocumentXML(bodyChunks.join("\n")));
  zip.file("word/styles.xml",      stylesXML());
  zip.file("word/settings.xml",    settingsXML());
  zip.file("word/_rels/document.xml.rels", docRelsXML(imgCounter, linkMgr));
  forestImgs.forEach((img, i) => zip.file(`word/media/image${i + 1}.png`, img.blob));

  return zip.generateAsync({ type: "blob" });
}

// ---------------------------------------------------------------------------
// docSectionXML — headless OOXML generator for export-parity tests
// ---------------------------------------------------------------------------
// Returns the raw concatenated OOXML XML produced by the named doc* section
// function, calling the same sections.js data functions that buildDocx() uses.
// No JSZip, no DOM, no PNG conversion — safe to call from Node.js tests.
//
// Sections supported: summary | pubBias | regression | locationScale | influence |
//                     selModel | pCurve | pUniform | rve | threeLevel | bayes |
//                     subgroup | studyTable
// (Bayes is image-gated inside docBayes: it returns "" unless reportArgs.getImgs
// supplies figures.)
//
// @param {string} sectionName
// @param {object} reportArgs  Same shape as buildReportArgs() output.
// @returns {string}  Raw OOXML XML string (not a complete document).

export function docSectionXML(sectionName, reportArgs) {
  let _n = 0;
  const ctx = {
    nextTable:  () => ++_n,
    nextFigure: () => ++_n,
    imgReg:     new Map(),
    linkMgr:    { getId: () => "rId0" },
  };
  const args = { getImgs: () => [], ...reportArgs };
  let chunks;
  switch (sectionName) {
    case "summary":    chunks = docSummary(args, ctx);         break;
    case "pubBias":    chunks = docPubBias(args, ctx);         break;
    case "regression": chunks = docRegression(args, ctx);      break;
    case "locationScale": chunks = docLocationScale(args, ctx); break;
    case "influence":  chunks = docInfluence(args, ctx);       break;
    case "subgroup":   chunks = docSubgroup(args, ctx);        break;
    case "studyTable": chunks = docStudyTable(args, ctx);      break;
    case "selModel":   chunks = docSelectionModel(args, ctx);  break;
    case "pCurve":     chunks = docPCurve(args, ctx);          break;
    case "pUniform":   chunks = docPUniform(args, ctx);        break;
    case "rve":        chunks = docRve(args, ctx);             break;
    case "threeLevel": chunks = docThreeLevel(args, ctx);      break;
    case "bayes":      chunks = docBayes(args, ctx);           break;
    default: return "";
  }
  return chunks.join("");
}

// ---------------------------------------------------------------------------
// buildDocxBodyXML — headless full-body OOXML assembly for integration tests
// ---------------------------------------------------------------------------
// Identical wiring to buildDocx's body-chunk array but with no JSZip, no DOM,
// and no canvas/PNG conversion.  getImgs always returns [] so figure sections
// and docBayes return [] (image-gated).  Text sections produce their full OOXML.
//
// Returns raw concatenated OOXML suitable for string-contains assertions via
// the extractWt() helper (<w:t> run concatenation) in test harnesses.
//
// Add as a named export only — never call from buildDocx to avoid side effects.

export function buildDocxBodyXML(args) {
  const { reg, ciLevel, mccMethod = "none" } = args;

  const widthCiLabel = (ciLevel ?? "95") + "% CI";
  const widthCrLabel = (ciLevel ?? "95") + "% CrI";
  const mccLabel  = mccMethod === "bonferroni" ? "Bonferroni" : mccMethod === "holm" ? "Holm" : "";
  const rawModPs  = Array.isArray(reg?.modTests) ? reg.modTests.map(mt => mt.QMp) : [];
  const adjPs     = mccMethod !== "none" && rawModPs.length > 1 ? adjustPvals(rawModPs, mccMethod) : null;

  const getImgs  = () => [];
  const docArgs  = { ...args, widthCiLabel, widthCrLabel, adjPs, mccLabel, getImgs };
  const linkMgr  = new HyperlinkManager();
  let _n = 0;
  const ctx = { nextTable: () => ++_n, nextFigure: () => ++_n, imgReg: new Map(), linkMgr };

  return [
    ...docSummary(docArgs, ctx),
    ...docStudyTable(docArgs, ctx),
    ...docBayes(docArgs, ctx),          // returns [] — image-gated (no getImgs)
    ...docRve(docArgs, ctx),
    ...docThreeLevel(docArgs, ctx),
    ...docPubBias(docArgs, ctx),
    ...docSensitivity(docArgs, ctx),
    ...docSubgroup(docArgs, ctx),
    ...docInfluence(docArgs, ctx),
    ...docPCurve(docArgs, ctx),
    ...docPUniform(docArgs, ctx),
    ...docSelectionModel(docArgs, ctx),
    ...docLocationScale(docArgs, ctx),
    ...docRegression(docArgs, ctx),
    ...docPermutation(docArgs, ctx),
    ...docReferences(docArgs, linkMgr),
  ].filter(chunk => chunk != null && chunk !== "").join("");
}

// docMVSectionXML — headless OOXML generator for MV export-parity tests
// Supports: mvPooled | mvHeterogeneity | mvCovariance | mvCorrelation | mvTests
// No JSZip, no DOM, no async — safe to call from Node.js tests.
export function docMVSectionXML(sectionName, mvRes, alpha = 0.05) {
  let _n = 0;
  const toDocxRows = rows => rows.map(r => r.map(c => richRuns(c)));
  switch (sectionName) {
    case "mvPooled": {
      const d = mvPooledData(mvRes, alpha);
      return apaTableDocx(++_n, d.title, d.headers, toDocxRows(d.rows)).join("");
    }
    case "mvHeterogeneity": {
      const d = mvHeterogeneityData(mvRes);
      return apaTableDocx(++_n, d.title, d.headers, toDocxRows(d.rows), d.note).join("");
    }
    case "mvCovariance":
    case "mvCorrelation": {
      const d = sectionName === "mvCovariance" ? mvCovarianceData(mvRes) : mvCorrelationData(mvRes);
      return d ? apaTableDocx(++_n, d.title, d.headers, toDocxRows(d.rows)).join("") : "";
    }
    case "mvTests": {
      const d = mvTestsData(mvRes);
      return apaTableDocx(++_n, d.title, d.headers, toDocxRows(d.rows)).join("");
    }
    default: return "";
  }
}