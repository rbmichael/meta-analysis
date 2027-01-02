// =============================================================================
// plots.js — D3 plot renderers
// =============================================================================
// Renders all SVG visualisations directly into named DOM elements.
// Each function is stateless: it clears its target SVG, then redraws from
// scratch using the data passed in.  No function in this file reads from the
// DOM beyond the named SVG containers; the tooltip element is injected via
// setTooltipElement() so no "#tooltip" ID is hard-coded in plot functions.
//
// Standard signature
// ------------------
//   draw*(primaryData, pooledResult, profile, options = {})
//
//   Documented deviations (justified):
//   • drawForest(studies, m, options)          — profile is inside options because
//     the forest options bag (pageSize, page, theme, ciMethod, …) is cached as a
//     single object and re-spread on every redraw; extracting profile would split
//     that cache.
//   • drawCumulativeForest(results, profile, options)  — no pooledResult positional arg.
//   • drawCumulativeFunnel(studies, results, profile, stepIdx) — stepIdx is a
//     scalar slider position, not optional config; kept positional for clarity.
//   • drawBubble / drawPartialResidualBubble(studies, reg, mod, container) —
//     multiple bubble plots coexist on the same page, each targeting a caller-
//     supplied DOM container rather than a fixed SVG ID.
//   • drawInfluencePlot / drawPCurve / drawPUniform / drawBaujatPlot /
//     drawRoBTrafficLight / drawRoBSummary — single-argument or specialised
//     data shapes; no meaningful profile or pooledResult parameter.
//
// Exports
// -------
//   drawForest(studies, m, options)
//     Forest plot with paginated study rows, FE/RE/Both pooled diamonds,
//     prediction interval, heterogeneity summary, and annotation columns.
//     options: { ciMethod, profile, pageSize, page, pooledDisplay }
//     Returns { totalPages }.
//
//   drawFunnel(studies, m, profile, options)
//     Funnel plot (effect vs. SE) with optional lines of FAT-PET and PEESE.
//     options: { contours, petpeese }
//
//   drawInfluencePlot(influence)
//     Influence diagnostics plot (Cook's D, hat values, DFFITS per study).
//
//   drawCumulativeForest(results, profile, options)
//     Cumulative forest plot: one row per cumulative step, showing how the
//     pooled estimate evolves as studies are added in order.
//
//   drawCumulativeFunnel(cumulativeStudies, cumResults, profile, stepIdx)
//     Cumulative funnel plot: shows the funnel at one cumulative step at a
//     time.  Axes are globally fixed (all studies) so the view is stable as
//     the slider advances.  The newly added study is highlighted in accent.
//
//   drawBubble(studies, reg, mod, container)
//     Bubble plot for a single continuous moderator in a meta-regression.
//     Bubble area ∝ RE weight (with a GLMM: 1/vᵢ); regression line is the
//     marginal fit.
//
//   drawOrchardPlot(studies, m, profile, { subgroup })
//     Orchard plot (Nakagawa et al., 2021): precision-weighted jittered study
//     circles with pooled PI bar, CI bar, and RE diamond at the band centre.
//     One band per group when groups are present.
//
//   drawCaterpillarPlot(studies, m, profile, options)
//     Caterpillar plot: one horizontal CI segment per study, sorted by effect
//     size descending.  Vertical lines mark the null and RE estimate.
//     SVG height resizes dynamically (16 px/study × page size).  Paginated.
//     options: { pageSize, page }  Returns { totalPages }.
//
//   drawBlupPlot(result, profile, options)
//     Dual caterpillar: each row shows observed yi (gray) and BLUP (accent)
//     connected by a dashed shrinkage line.  Paginated; dynamic SVG height.
//     options: { page, pageSize }.  Returns { totalPages }.
//
//   drawBaujatPlot(result, profile)
//     Baujat diagnostic scatter (Baujat et al., 2002): x = contribution to Q,
//     y = influence on FE pooled estimate.  Quadrant guides at mean x/y.
//
//   drawLabbe(studies, m, profile, options)
//     L'Abbé plot for binary outcomes: x = control event rate c/(c+d),
//     y = treatment event rate a/(a+b).  Bubble radius ∝ √N.  Reference
//     diagonal y = x (no effect); dashed pooled-RE curve (OR/RR/RD).
//     options: { type }  where type = "OR" | "RR" | "RD".
//
//   drawBayesTauPosterior(result, options)
//     Marginal posterior density of τ from bayesMeta().  Shaded 95% credible
//     region; vertical dashed line at posterior mean.
//     SVG target: #bayesTauPlot (500 × 340 px).
//
//   drawBayesMuPosterior(result, options)
//     Marginal posterior density of μ from bayesMeta() (mixture of normals).
//     Shaded 95% credible region; dashed line at posterior mean; dotted line
//     at frequentist RE estimate (options.reMean) for comparison.
//     SVG target: #bayesMuPlot (500 × 340 px).
//
//   drawGoshPlot(result, profile, options)
//     GOSH scatter (Olkin, Dahabreh & Trikalinos, 2012): x = I², y = FE pooled estimate
//     on the display scale.  Points coloured by subset size n (Viridis).
//     Rendering: SVG circles for count ≤ 5 000; ImageData-painted canvas
//     embedded as <image> for larger datasets (zero-copy, ~50 ms for 1 M pts).
//     Canvas mode shows a coordinate-readout tooltip; SVG mode shows per-point
//     details (n, I², μ̂).
//     options: { xAxis, forReport }
//
//   drawProfileLikTau2(result, options)
//     options: { xScale }  "tau2" (default) or "tau"
//
//   drawQQPlot(stdResiduals, labels, options)
//     options: { containerId }  default "#qqPlot"
//
//   drawRadialPlot(studies, m, profile, options)
//     options: { containerId }  default "#radialPlot"
//
//   drawNetworkGraph(args, options), drawNetworkForest(args, profile, options), drawNetworkRanks(args, options), drawNetworkFunnel(args, options)
//     Network mode; args: appState.reportArgs of its run. The graph: treatments on a circle, area by participants (or studies, if their numbers are not known), lines by studies.
//     The forest plot: every treatment against the reference, with options: { page, pageSize }. Returns { totalPages }.
//     The rankogram of args.ranks: one panel for each treatment with a bar for each rank, with options: { page, pageSize }. Returns { totalPages }.
//     The comparison-adjusted funnel plot of args.funnel: every comparison of a study against the direct estimate of that comparison.
//
// All plots use CSS custom properties (var(--fg), var(--accent), etc.) so
// they respond automatically to light/dark theme switches.
//
// Module-level helpers (not exported)
// ------------------------------------
//   groupColor(), groupSymbol() — look of a group, the same in every plot (colours: plotThemes.js)
//   clearAndSelectSVG() — select + clear an SVG; used at the top of each function
//   styleAxis()         — apply stroke/fill/fontFamily to a D3 axis group
//   paginate()          — slice an array to one page + return pagination metadata
//   attachTooltip()     — the points of a plot: tooltip, name and keys (one Tab stop per plot)
//
// Dependencies: utils.js, constants.js, plotThemes.js, plotHelpers.js (widths, axes, labels), D3 (global)
// =============================================================================

import { chiSquareCDF, normalCritical, normalQuantile, modValue } from "../core/utils.js";
import { Z_95 } from "../core/constants.js";
import { PLOT_THEMES, ROB_COLORS, ROB_BORDERS, BW_DASHES } from "./plotThemes.js";
import { networkComparison, rcsBasis, studyWeights, validStudies } from "../stats/analysis.js";
import { fmt, fmtCount, fmtEst, fmtInterval, fmtLevel, fmtP_APA, fmtPct, fmtSE, fmtWeight, fmtWholePct } from "../core/format.js";
import { GLMM_MARKER_NOTE, ESTIMATE_MARK, forestEstimateNote, estimatedPointName, hasEstimates, sdScaleNote, ciMethodName, seName, NETWORK_MEASURES, NETWORK_RANK_PANELS, NETWORK_RANKS_TITLE, networkHasN, networkHasRankPlot, networkEstimatesData, networkFunnelChoice, networkOrder, networkSizes, networkTotal, networkValue, NETWORK_FUNNEL_LOOKS } from "../io/sections.js";
import { escapeHTML } from "../core/utils-html.js";
import { textWidth, fitText, wrapText, nameColumn, effectDomain, cutDomain, effectTicks, tickLabel, placeLabels } from "./plotHelpers.js";

// ── Plot style constants ──────────────────────────────────────────────────────
// Centralised defaults for font sizes, margins, tooltip offsets, and label
// character widths.  All plot functions consume these; override with a spread
// when a plot genuinely needs a different value.

// Mirror of css/tokens.css --plot-font-* (SVG px; keep in sync if tokens change).
const FONT_SIZE = {
  title:       "12px",   // SVG-internal plot title
  axisLabel:   "11px",   // axis labels (x/y legends) — mirrors --plot-font-base
  tickLabel:   "10px",   // axis tick text            — mirrors --plot-font-sm
  annot:       "9px",    // small in-plot annotations — mirrors --plot-font-xs
  legendLabel: "10px",   // legend text               — mirrors --plot-font-sm
};

// Margins for density / likelihood plots (profileLikTau2, bayesTau, bayesMu).
const MARGIN_DENSITY = { top: 34, right: 24, bottom: 56, left: 66 };

// Tooltip positioning offset from the cursor.
const TOOLTIP_OFFSET = { x: 12, y: -24 };

// ── Tooltip element (set once by ui.js on load) ───────────────────────────────
// Decouples plot functions from the specific DOM ID "#tooltip".
// All internal code calls selTooltip().
// d3.select(null) returns an empty selection — method calls on it are no-ops,
// so plots degrade gracefully if setTooltipElement is never called.
let _tooltipEl = null;
export function setTooltipElement(el) { _tooltipEl = el; }
function selTooltip() { return d3.select(_tooltipEl); }

// ── Shared D3 helpers ─────────────────────────────────────────────────────────

// What a group looks like in every plot: a colour (with another marker when the colours have run out) or, in black and white, one of
// 8 markers, filled for the groups 1 to 8 and hollow for 9 to 16, then from the start again.
// i: 0-based index of the group in dataset order, -1 for a study without a group
const NO_GROUP = "No group";
const groupColor  = (T, i) => T.useBwShapes ? T.fg : i < 0 ? T.fgSubtle : T.groupColors[i % T.groupColors.length];
const groupSymbol = (T, i) => {
  const hollow = T.useBwShapes && i % 16 >= 8;
  return { index: T.useBwShapes ? i % 16 : i < 0 ? 0 : Math.floor(i / T.groupColors.length), fill: hollow ? T.bg : groupColor(T, i), stroke: hollow ? T.fg : T.bgSurface };
};

// A study with a large residual: another colour or, in black and white, hollow
const outlierStyle = (T, usual) => ({ fill: T.useBwShapes ? T.bg : T.colorWarning, stroke: T.useBwShapes ? T.fg : usual, index: 0 });

// Names of the groups in dataset order. A name of spaces is no name
const groupOf    = s => String(s.group ?? "").trim();
const groupNames = studies => [...new Set(studies.map(groupOf).filter(Boolean))];

// clearAndSelectSVG(selector)
// Selects the SVG at `selector`, clears all child elements, and returns the
// D3 selection.  Call once at the top of every stateless plot function.
function clearAndSelectSVG(selector) {
  const svg = d3.select(selector);
  svg.selectAll("*").remove();
  return svg;
}

// setSvgSize(sel, w, h)
// Sets width, height, and viewBox on an SVG D3 selection so that the SVG
// scales proportionally when CSS sets max-width: 100%.
function setSvgSize(sel, w, h) {
  return sel.attr("width", w).attr("height", h).attr("viewBox", `0 0 ${w} ${h}`);
}

// The pooled estimate: random effects, or that of Mantel-Haenszel or Peto, which have no random-effects estimate.
const pooledOf = m => isFinite(m.RE) ? m.RE : m.FE;

// An interval runs to the edge of the axis, where an arrow shows that it goes on, if it has no limit on that side (possible with a GLMM),
// or if the limit is a value that the measure cannot have (see cutDomain()): the axis ends there. Where the numbers give the last possible
// value instead (endsAtRange in profiles.js), the interval ends at that value, without an arrow: endsOf().
const isOpen   = v => v === Infinity || v === -Infinity;
const isBeyond = (x, v) => v < x.domain()[0] || v > x.domain()[1];
const atLimit  = (x, v) => x(Math.max(x.domain()[0], Math.min(x.domain()[1], v)));
// The limits of an interval as they are drawn. An estimate that is itself beyond the range (an imputed study) stays in its interval
const endsOf = (profile, estimate, lo, hi) => {
  if (!profile?.endsAtRange) return [lo, hi];
  const [least, most] = profile.axisRange;
  return [Math.max(lo, Math.min(least, estimate)), Math.min(hi, Math.max(most, estimate))];
};
function drawOpenEnds(g, x, limits, y, colour) {
  limits.filter(v => isBeyond(x, v)).forEach(v => {
    const side = v < x.domain()[0] ? -1 : 1, tip = atLimit(x, v), back = tip - side * 8;
    g.append("path").attr("class", isOpen(v) ? "open-end" : "open-end cut").attr("d", `M${tip},${y} L${back},${y - 5} L${back},${y + 5} Z`).attr("fill", colour);
  });
}

// Writes the parts of a text, every second one as a subscript
function withSubscripts(text, parts) {
  parts.forEach((part, i) => text.append("tspan")
    .attr("dy", i === 0 ? null : i % 2 ? 3 : -3)
    .style("font-size", i % 2 ? FONT_SIZE.annot : null)
    .text(part));
}

// "k = 13", or "k = 13 + 1 imputed" with trim-and-fill
function kText(studies) {
  const imputed = studies.filter(s => s.filled).length;
  return `k = ${studies.length - imputed}${imputed ? ` + ${imputed} imputed` : ""}`;
}

// styleAxis(axisG, strokeColor, fillColor [, fontSize [, fontFamily [, lineWidth]]])
// Applies consistent styling to a D3 axis group produced by d3.axis*().
//   strokeColor — .domain line and each .tick line stroke
//   fillColor   — .tick text fill
//   fontSize    — optional font-size string (e.g. "10px") for tick labels
//   fontFamily  — optional font-family string; used by themed forest plots
//   lineWidth   — optional stroke-width for the domain line and tick marks
function styleAxis(axisG, strokeColor, fillColor, fontSize, fontFamily, lineWidth) {
  axisG.attr("font-family", null);          // d3 sets a font of its own; without it, that of the plot applies
  const domainSel = axisG.select(".domain").style("stroke", strokeColor);
  const tickLines = axisG.selectAll(".tick line").style("stroke", strokeColor);
  if (lineWidth) {
    domainSel.style("stroke-width", lineWidth);
    tickLines.style("stroke-width", lineWidth);
  }
  const tickText = axisG.selectAll(".tick text").style("fill", fillColor);
  if (fontSize)   tickText.style("font-size",   fontSize);
  if (fontFamily) tickText.style("font-family", fontFamily);
}

// paginate(arr, options) → { page, pageSize, totalPages, items, isLastPage }
// Extracts pagination state and the current page's item slice from an array.
// Used by drawForest, drawCumulativeForest, and drawCaterpillarPlot.
//   options.pageSize — items per page; Infinity = single page; default 30
//   options.page     — 0-based page index; default 0
function paginate(arr, options = {}) {
  const rawPageSize = options.pageSize ?? 30;
  const pageSize    = rawPageSize === Infinity ? arr.length : rawPageSize;
  const page        = options.page ?? 0;
  const totalPages  = Math.max(1, Math.ceil(arr.length / pageSize));
  const items       = arr.slice(page * pageSize, (page + 1) * pageSize);
  return { page, pageSize, totalPages, items, isLastPage: page >= totalPages - 1 };
}

// showTooltip(tt, html, x, y)
// Shows the tooltip at the page position x, y, moved back inside the window where it would reach out of it.
function showTooltip(tt, html, x, y) {
  tt.style("opacity", 1).html(html).style("left", x + "px").style("top", y + "px");
  const el = tt.node();
  if (!el) return;
  const r = el.getBoundingClientRect();
  const over = r.right - (document.documentElement.clientWidth - 4);
  if (over > 0) el.style.left = Math.max(4, x - over) + "px";
  if (r.height && r.top < 4) el.style.top = (y + 4 - r.top) + "px";
}

// hideOnMouseOut(sel, tt)
// The tooltip goes when the mouse leaves the point. A finger has no hover, and a browser may report that it left right
// after the tap: then the tooltip stays while the point has the focus, which the tap gives it (blur hides it), until
// the next touch elsewhere, also one that only scrolls.
function hideOnMouseOut(sel, tt) {
  let touch = false;
  return sel
    .on("pointerdown.tip pointerenter.tip", event => { touch = event.pointerType === "touch"; })
    .on("focus.tip", event => {
      if (!touch) return;
      const el = event.currentTarget;
      const away = e => {
        if (e.target === el) return;
        document.removeEventListener("pointerdown", away, true);
        el.blur();
      };
      document.addEventListener("pointerdown", away, true);
    })
    .on("mouseout", event => { if (!(touch && document.activeElement === event.currentTarget)) tt.style("opacity", 0); });
}

// One Tab stop per plot: of the points of an <svg>, the one visited last (at first the first one) has tabindex 0 and
// the others -1. The arrow keys, Home and End go from point to point (movePointFocus). The stop of each <svg> is kept
// here, so that no point has to search for it; after a redraw it is no longer in the plot, and there is a new one.
const pointStops = new WeakMap();

function setPointStop(node) {
  const svg = node.ownerSVGElement;
  pointStops.get(svg)?.setAttribute("tabindex", -1);
  node.setAttribute("tabindex", 0);
  pointStops.set(svg, node);
}

// How far a key goes, in the order of the document
const POINT_KEYS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -Infinity, End: Infinity };

// At the first and the last point the focus stays. preventDefault() keeps the page from scrolling, and tells the page's
// own handler that ← and → are not for the pages of the forest plot.
function movePointFocus(event) {
  const step = POINT_KEYS[event.key];
  if (step === undefined || event.ctrlKey || event.altKey || event.metaKey) return;
  event.preventDefault();
  const points = [...event.currentTarget.ownerSVGElement.querySelectorAll("[tabindex]")];
  points[Math.max(0, Math.min(points.length - 1, points.indexOf(event.currentTarget) + step))].focus();
}

// attachTooltip(sel, htmlFn)
// Makes the elements of a selection `sel`, already in their <svg>, the points of a plot: a tooltip for the mouse and
// for the keyboard, the same text as their name, and the keys above.
// htmlFn(d) — called with the datum; returns the tooltip HTML string.
// Returns `sel` for chaining.
function attachTooltip(sel, htmlFn) {
  const tt = selTooltip();
  sel.each(function () {
    const svg = this.ownerSVGElement, stop = pointStops.get(svg);
    if (stop && svg.contains(stop)) this.setAttribute("tabindex", -1);
    else setPointStop(this);
  });
  return hideOnMouseOut(sel, tt)
    .attr("role", "img")
    .attr("aria-label", d => pointName(htmlFn(d)))
    .on("mousemove", (event, d) => showTooltip(tt, htmlFn(d), event.pageX + TOOLTIP_OFFSET.x, event.pageY + TOOLTIP_OFFSET.y))
    .on("focus", (event, d) => {
      const rect = event.target.getBoundingClientRect();
      showTooltip(tt, htmlFn(d), rect.right + window.scrollX + TOOLTIP_OFFSET.x, rect.top + window.scrollY + TOOLTIP_OFFSET.y);
    })
    .on("focus.stop", event => setPointStop(event.currentTarget))        // also by a click or a tap
    .on("blur",    () => tt.style("opacity", 0))
    .on("keydown", (event) => {
      if (event.key === "Escape") tt.style("opacity", 0);
      else movePointFocus(event);
    });
}

// The text of a tooltip on one line, as the name of its point for screen readers
function pointName(html) {
  const ENTITIES = { lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'", nbsp: " ", amp: "&" };
  return html.replace(/<br\s*\/?>/g, ", ").replace(/<[^>]*>/g, "").replace(/&(lt|gt|quot|#39|#x27|nbsp|amp);/g, (_, e) => ENTITIES[e]);
}

// setName(sel, name, maxPx, px, T, bold, mark)
// Writes a name into a text element. If it is cut off ("…"), the mouse shows it in full. A mark stands after the name, also after a cut one.
function setName(sel, name, maxPx, px, T, bold = false, mark = "") {
  const font = { bold, family: T.fontFamily };
  const text = fitText(name, maxPx - (mark && textWidth(mark, px, font)), px, font);
  sel.text(text + mark);
  if (text === name) return sel;
  const tt = selTooltip();
  return sel.attr("class", "cut-name").style("cursor", "help")
    .on("mousemove", event => showTooltip(tt, escapeHTML(name), event.pageX + TOOLTIP_OFFSET.x, event.pageY + TOOLTIP_OFFSET.y))
    .on("mouseout", () => tt.style("opacity", 0));
}

// The names of the points for which there is room (see placeLabels())
function drawPointLabels(g, points, size, T, fill = () => T.fgMuted) {
  for (const l of placeLabels(points, { ...size, family: T.fontFamily }))
    g.append("text").attr("class", "pt-label")
      .attr("x", l.x).attr("y", l.y).attr("text-anchor", l.anchor)
      .attr("fill", fill(l.point))
      .style("font-size", FONT_SIZE.annot).style("pointer-events", "none")
      .text(l.text);
}

// Axis of effect sizes, and the text below it
const effectAxis = (axis, scale, profile, options) => {
  const { values, label } = effectTicks(scale, profile, options);
  return axis(scale).tickValues(values).tickFormat(label);
};
const effectAxisTitle = profile => (profile.label ?? "") + (profile.isLog ? " (log scale)" : "");
// The same for a plot with intervals, when they are drawn: says what an arrow is, if there is one at a limit beyond the axis
const intervalAxisTitle = (svg, profile) => effectAxisTitle(profile) + (svg.select(".open-end.cut").empty() ? "" : "; arrow = limit beyond the possible values");
// Writes it below the middle of the axis, or further to the side if it would not fit in the drawing there
function placeIntervalAxisTitle(sel, svg, middle, profile, T) {
  const text = intervalAxisTitle(svg, profile), half = textWidth(text, parseFloat(FONT_SIZE.axisLabel), { family: T.fontFamily }) / 2 + 6, W = +svg.attr("width");
  return sel.attr("x", Math.max(Math.min(middle, W - half), Math.min(half, W / 2))).text(text);
}
// Is there a value of no effect (0 on the analysis scale), and is it on the axis? A proportion or a mean of one group has none
const hasReference = profile => !profile.noReference;
const showsReference = (scale, profile) => hasReference(profile) && scale.domain()[0] <= 0 && scale.domain()[1] >= 0;

// drawNoDataPlaceholder(svg, w, h [, message [, T]])
// Renders a centred muted "No data" message into a blank SVG.
function drawNoDataPlaceholder(svg, w, h, message = "No data", T = null) {
  setSvgSize(svg, w, h);
  svg.append("text")
    .attr("x", w / 2).attr("y", h / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .style("font-size", FONT_SIZE.axisLabel)
    .style("font-style", "italic")
    .attr("fill", T ? T.fgMuted : "var(--fg-muted)")
    .text(message);
}

// Returns "#ffffff" or "#1a1a1a" based on WCAG relative luminance of fillHex.
function getContrastFg(fillHex) {
  const r = parseInt(fillHex.slice(1, 3), 16) / 255;
  const g = parseInt(fillHex.slice(3, 5), 16) / 255;
  const b = parseInt(fillHex.slice(5, 7), 16) / 255;
  const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.179 ? "#1a1a1a" : "#ffffff";
}

// Legend in centred rows between the title and the plot, where it cannot cover a study or a curve.
// items: { text, line?: {stroke, width, dash}, symbol?: {index, fill, stroke, opacity, size}, swatch?: {fill, stroke} }, with a symbol in the
// middle of its line if it has both; those that do not fit go to a next row. A "p " in the text is written in italics.
const LEGEND_ROW_H = 15, LEGEND_KEY_W = 24, LEGEND_GAP = 14;
const legendKeyW  = d => d.line ? LEGEND_KEY_W : d.symbol || d.swatch ? 13 : 0;
const legendItemW = d => legendKeyW(d) + textWidth(d.text, 10);
function legendRows(items, width) {
  const rows = [];
  let used = Infinity;
  for (const item of items) {
    const w = legendItemW(item) + LEGEND_GAP;
    if (used + w > width + LEGEND_GAP) { rows.push([]); used = 0; }
    rows.at(-1).push(item);
    used += w;
  }
  return rows;
}
const legendTop = rows => 29 + rows.length * LEGEND_ROW_H;               // top margin of a plot with these rows
// top: the baseline of the first row
function drawLegendRows(svg, rows, cx, T, top = 33) {
  rows.forEach((row, ri) => {
    const y = top + ri * LEGEND_ROW_H;
    let x = cx - (row.reduce((s, d) => s + legendItemW(d), 0) + LEGEND_GAP * (row.length - 1)) / 2;
    for (const d of row) {
      if (d.line)
        svg.append("line").attr("class", "legend-key")
          .attr("x1", x).attr("x2", x + LEGEND_KEY_W - 5).attr("y1", y - 3.5).attr("y2", y - 3.5)
          .attr("stroke", d.line.stroke).attr("stroke-width", d.line.width).attr("stroke-dasharray", d.line.dash);
      if (d.symbol)
        svg.append("path").attr("class", "legend-key")
          .attr("transform", `translate(${x + (d.line ? (LEGEND_KEY_W - 5) / 2 : 5)},${y - 3.5})`).attr("d", bwSymbolPath(d.symbol.index, d.symbol.size ?? (d.line ? 40 : 64)))
          .attr("fill", d.symbol.fill).attr("fill-opacity", d.symbol.opacity ?? 0.75).attr("stroke", d.symbol.stroke ?? null);
      if (d.swatch)
        svg.append("rect").attr("class", "legend-key")
          .attr("x", x).attr("y", y - 8.5).attr("width", 10).attr("height", 10)
          .attr("fill", d.swatch.fill).attr("stroke", d.swatch.stroke ?? "none");
      const text = svg.append("text").attr("class", "legend-text")
        .attr("x", x + legendKeyW(d)).attr("y", y)
        .attr("fill", T.fgMuted).style("font-size", FONT_SIZE.legendLabel);
      if (d.italicP) d.text.split(/(p)/).filter(Boolean).forEach(part => text.append("tspan").style("font-style", part === "p" ? "italic" : null).text(part));
      else text.text(d.text);
      x += legendItemW(d) + LEGEND_GAP;
    }
  });
}
// ungrouped: some studies have no group
const groupLegend = (groups, T, ungrouped) => [
  ...groups.map((name, i) => ({ text: fitText(name, 200, 10, { family: T.fontFamily }), symbol: groupSymbol(T, i) })),
  ...(ungrouped ? [{ text: NO_GROUP, symbol: groupSymbol(T, -1) }] : []),
];
// The items of groupLegend() in rows, at most 12: with very many groups the last row says how many more there are
const MAX_LEGEND_ROWS = 12;
function groupLegendRows(items, width) {
  const rows = legendRows(items, width);
  if (rows.length <= MAX_LEGEND_ROWS) return rows;
  const shown = rows.slice(0, MAX_LEGEND_ROWS - 1), rest = items.slice(shown.flat().length), none = rest.filter(d => d.text === NO_GROUP);
  return [...shown, [{ text: `and ${rest.length - none.length} more group${rest.length - none.length === 1 ? "" : "s"}` }, ...none]];
}

// initSvg(selector, ariaLabel, T)
// Clears the SVG and names it with a <title>.
// Use instead of clearAndSelectSVG.
function initSvg(selector, ariaLabel, T) {
  const svg = clearAndSelectSVG(selector);
  svg.attr("aria-label", null);             // the title names it; with both, the name is read twice
  svg.append("title").text(ariaLabel);
  // Always write (or clear) background so switching back to default removes
  // any inline bg left by a previous journal theme.  null = remove inline style.
  svg.style("background", (T && T.bg !== "transparent") ? T.bg : null);
  return svg;
}

// Markers that D3 does not have; `size` is their area, as for its own
const symbolTriangleDown = {
  draw(context, size) {
    const h = Math.sqrt(size / (3 * Math.sqrt(3)));
    context.moveTo(0, 2 * h);
    context.lineTo(-Math.sqrt(3) * h, -h);
    context.lineTo(Math.sqrt(3) * h, -h);
    context.closePath();
  },
};
const symbolBowTie = {                                  // two triangles, tip to tip, in a square of twice their area
  draw(context, size) {
    const a = Math.sqrt(size / 2);
    for (const side of [-a, a]) {
      context.moveTo(0, 0);
      context.lineTo(side, -a);
      context.lineTo(side, a);
      context.closePath();
    }
  },
};

// Returns a D3 symbol path string: the marker of a group (8 of them, repeating).
// groupIdx — 0-based; -1 for a study without a group (a star)
// size     — approximate area in px² (default 64 ≈ r 5 circle)
function bwSymbolPath(groupIdx, size = 64) {
  const markers = [
    d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle,
    d3.symbolDiamond, d3.symbolCross, symbolTriangleDown,
    d3.symbolWye, symbolBowTie,
  ];
  return d3.symbol().type(groupIdx < 0 ? d3.symbolStar : markers[groupIdx % markers.length]).size(size)();
}

// ─────────────────────────────────────────────────────────────────────────────

// ---- Nonlinear moderator basis evaluator ----
// Evaluates the design-matrix basis columns for one continuous moderator
// at a given x value.  The return length matches modColMap[modName].length.
//   linear  → [x]
//   poly2   → [x, x²]
//   poly3   → [x, x², x³]
//   rcs3/4/5→ [x, φ₁(x), …]  (rcsBasis prepends only nonlinear terms; we add x)
function evalModBasis(x, transform, knots) {
  if (transform === "poly2") return [x, x * x];
  if (transform === "poly3") return [x, x * x, x * x * x];
  if (transform === "rcs3" || transform === "rcs4" || transform === "rcs5") {
    return [x, ...rcsBasis(x, knots)];
  }
  return [x];  // linear (default)
}

// ── Bubble/scatter-plot scaffolding ──────────────────────────────────────────
// Shared constants and helpers for drawBubble and drawPartialResidualBubble.
// Both produce 460 × 340 themed scatter plots with identical SVG setup,
// axis styling, and curve-rendering logic.

const BUBBLE_W      = 460;
const BUBBLE_H      = 340;
const BUBBLE_MARGIN = { top: 34, right: 18, bottom: 52, left: 56 };
const BUBBLE_IW     = BUBBLE_W - BUBBLE_MARGIN.left - BUBBLE_MARGIN.right;
const BUBBLE_IH     = BUBBLE_H - BUBBLE_MARGIN.top  - BUBBLE_MARGIN.bottom;
const BUBBLE_RMAX   = 15;

// Create the SVG element, background rect, <title>, and plot-area <g>.
function buildBubbleSVG(container, ariaLabel, T) {
  const svg = setSvgSize(d3.select(container).append("svg")
    .attr("role", "img")
    .style("background", T.bg !== "transparent" ? T.bg : ""), BUBBLE_W, BUBBLE_H);
  svg.append("title").text(ariaLabel);
  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", BUBBLE_W).attr("height", BUBBLE_H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);
  const g = svg.append("g").attr("transform", `translate(${BUBBLE_MARGIN.left},${BUBBLE_MARGIN.top})`);
  return { svg, g };
}

// Linear scales with standard bubble-plot padding.
function bubbleXScale(xVals) {
  const [xMin, xMax] = d3.extent(xVals);
  const xPad = (xMax - xMin) * 0.12 || 0.5;
  return d3.scaleLinear().domain([xMin - xPad, xMax + xPad]).range([0, BUBBLE_IW]);
}
function bubbleYScale(yVals) {
  const [yMin, yMax] = d3.extent(yVals);
  const yPad = (yMax - yMin) * 0.15 || 0.2;
  return d3.scaleLinear().domain([yMin - yPad, yMax + yPad]).nice().range([BUBBLE_IH, 0]);
}

// Dashed zero line (drawn only when domain straddles zero).
function addBubbleZeroLine(g, yScale, T) {
  const [yd0, yd1] = yScale.domain();
  if (yd0 < 0 && yd1 > 0) {
    g.append("line")
      .attr("x1", 0).attr("x2", BUBBLE_IW)
      .attr("y1", yScale(0)).attr("y2", yScale(0))
      .attr("stroke", T.borderGrid).attr("stroke-dasharray", "4,2");
  }
}

// Weights of a bubble plot, one per study in `valid`. size: for the area of the markers, 1/(vᵢ + τ²), the random-effects weight. mean: for the means
// of the other moderators, the same. A GLMM does not give weights to studies: its markers show the precision 1/vᵢ, and its means are plain means.
function bubbleWeights(reg, valid) {
  const tau2 = isFinite(reg.tau2) ? reg.tau2 : 0;
  const size = valid.map(s => 1 / (s.vi + (reg.isGLMM ? 0 : tau2)));
  const mean = reg.isGLMM ? valid.map(() => 1) : size;
  return { size, sizeMax: Math.max(...size), mean, meanSum: mean.reduce((a, b) => a + b, 0) };
}

// Area ∝ size weight, with a minimum radius
const bubbleRadius = (size, sizeMax) => Math.max(3, BUBBLE_RMAX * Math.sqrt(size / sizeMax));

// A GLMM regression without a fit or without convergence has no numbers: there is nothing to draw
const noBubbleNumbers = reg => !!reg.isGLMM && (reg.rankDeficient || !reg.convergence.converged);

// Weighted mean of column i of the design matrix. NaN for an interaction (a×b): the slope then depends on the other
// moderator, so no single line or band describes it. Not told by the name: a moderator or a category may have a × in its own
const columnMean = (reg, i, studies, valid, w, wSum) => reg.modTests.some(t => t.interaction && t.colIdxs.includes(i)) ? NaN
  : valid.reduce((sum, s, k) => sum + w[k] * reg.Xf[studies.indexOf(s)][i], 0) / wSum;

// Delta-method SE factory — identical implementation in both bubble functions.
function makeBubbleSeAt(vcov, wmeans, colIdxs, basisAt, s2) {
  return function seAt(x) {
    if (!vcov) return NaN;
    const l = wmeans.slice();
    const basis = basisAt(x);
    colIdxs.forEach((ci, j) => { l[ci] = basis[j]; });
    let q = 0;
    for (let r = 0; r < l.length; r++)
      for (let c = 0; c < l.length; c++)
        q += l[r] * vcov[r][c] * l[c];
    return Math.sqrt(Math.max(0, q) * s2);
  };
}

// Shaded CI band + fitted line or smooth curve. The y-axis fits the points, so both can leave the plot area: they are cut off there, not drawn over
// the axes. A report has the plots of all moderators in one page, so each clip path needs its own id
function drawBubbleCurve(g, { xScale, yScale, fitFn, seAt, vcov, crit, isLinear, T }) {
  let n = 0;
  while (document.getElementById(`bubble-clip-${n}`)) n++;
  g.append("defs").append("clipPath").attr("id", `bubble-clip-${n}`)
    .append("rect").attr("width", BUBBLE_IW).attr("height", BUBBLE_IH);
  const clip = `url(#bubble-clip-${n})`;
  const [xl, xr] = xScale.domain();
  const pts = Array.from({ length: 120 }, (_, i) => xl + i * (xr - xl) / 119);
  if (vcov && isFinite(crit) && isFinite(seAt(xl))) {
    const area = d3.area()
      .x(x  => xScale(x))
      .y0(x => { const f = fitFn(x); return yScale(f - crit * seAt(x)); })
      .y1(x => { const f = fitFn(x); return yScale(f + crit * seAt(x)); });
    g.append("path").datum(pts).attr("fill", T.accentGlow).attr("stroke", "none").attr("clip-path", clip).attr("d", area);
  }
  if (isLinear) {
    g.append("line").attr("clip-path", clip)
      .attr("x1", xScale(xl)).attr("y1", yScale(fitFn(xl)))
      .attr("x2", xScale(xr)).attr("y2", yScale(fitFn(xr)))
      .attr("stroke", T.accent).attr("stroke-width", 2);
  } else {
    g.append("path").attr("clip-path", clip)
      .datum(pts)
      .attr("fill", "none")
      .attr("stroke", T.accent).attr("stroke-width", 2)
      .attr("d", d3.line().x(x => xScale(x)).y(x => yScale(fitFn(x))));
  }
}

// Axes, axis labels, and plot title.
function drawBubbleDecoration(svg, g, { xScale, yScale, modName, yLabel, titleSuffix, T }) {
  const room = BUBBLE_W - 16 - textWidth(`  (${titleSuffix})`, 12, { family: T.fontFamily });       // centred over the plot area, so the name gives way first
  styleAxis(g.append("g").attr("transform", `translate(0,${BUBBLE_IH})`).call(d3.axisBottom(xScale).ticks(5).tickFormat(v => xScale.tickFormat(5)(v).replace(/,/g, ""))), T.border, T.fgMuted, FONT_SIZE.tickLabel);   // 1950, not 1,950
  styleAxis(g.append("g").call(d3.axisLeft(yScale).ticks(5)), T.border, T.fgMuted, FONT_SIZE.tickLabel);
  g.append("text")
    .attr("x", BUBBLE_IW / 2).attr("y", BUBBLE_IH + 42)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.axisLabel)
    .text(fitText(modName, BUBBLE_IW, 11, { family: T.fontFamily }));
  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -BUBBLE_IH / 2).attr("y", -44)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.axisLabel)
    .text(yLabel);
  svg.append("text")
    .attr("x", BUBBLE_W / 2).attr("y", 16)
    .attr("text-anchor", "middle").attr("fill", T.fg).style("font-size", FONT_SIZE.title)
    .text(`${fitText(modName, room, 12, { family: T.fontFamily })}  (${titleSuffix})`);
}

// ─────────────────────────────────────────────────────────────────────────────

// ================= BUBBLE PLOT =================
// One bubble chart per continuous moderator.
// Bubble radius ∝ √(RE weight); with a GLMM √(1/vᵢ), see bubbleWeights().
// Regression line is the marginal fit:
// ŷ(x) = β₀ + Σ_j β_{colIdxs[j]}·basis_j(x) + Σ_{other} β_i·wmean(X_i)
// wmean is the RE-weighted mean; with a GLMM the plain mean.
//
// mod: { name, type, transform }  (from ui.js moderators state)
export function drawBubble(studies, reg, mod, container, options = {}) {
  const modName = mod.name;
  const transform = mod.transform || "linear";
  if (noBubbleNumbers(reg)) return;

  // studies is already the regression's studiesUsed set (all moderators valid).
  const valid = studies.filter(s => isFinite(modValue(s, modName)) && isFinite(s.yi) && isFinite(s.vi));
  if (valid.length < 2) return;

  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];

  const weights = bubbleWeights(reg, valid);

  // ---- Nonlinear setup ----
  const colIdxs  = (reg.modColMap && reg.modColMap[modName]) || [];
  const centre   = reg.modCentres?.[modName] ?? 0;
  const basisAt  = x => evalModBasis(x - centre, transform, reg.modKnots?.[modName]);
  const isLinear = transform === "linear" || colIdxs.length <= 1;

  // ---- Marginal line: hold every other predictor at its mean (see bubbleWeights()) ----
  const { beta, se, colNames, vcov, crit, s2 } = reg;

  // wmeans[i] = mean of column i.
  // Skip intercept (always 1) and ALL focal moderator columns (set per x).
  const colIdxSet = new Set(colIdxs);
  const wmeans = new Array(colNames.length).fill(0);
  wmeans[0] = 1;

  let intercept0 = beta[0];
  for (let i = 1; i < colNames.length; i++) {
    if (colIdxSet.has(i)) continue;
    wmeans[i]   = columnMean(reg, i, studies, valid, weights.mean, weights.meanSum);
    intercept0 += beta[i] * wmeans[i];
  }

  function fitAt(x) {
    if (!isFinite(intercept0)) return NaN;
    const basis = basisAt(x);
    return colIdxs.reduce((acc, ci, j) => acc + beta[ci] * basis[j], intercept0);
  }

  const seAt = makeBubbleSeAt(vcov, wmeans, colIdxs, basisAt, s2);

  // ---- Scales + SVG ----
  const xScale = bubbleXScale(valid.map(s => modValue(s, modName)));
  const yScale = bubbleYScale(valid.map(s => s.yi));
  const { svg, g } = buildBubbleSVG(container, `Bubble plot for ${modName}`, T);
  addBubbleZeroLine(g, yScale, T);

  // Prediction band + regression curve
  if (colIdxs.length > 0 && isFinite(intercept0))
    drawBubbleCurve(g, { xScale, yScale, fitFn: fitAt, seAt, vcov, crit, isLinear, T });

  // Bubbles
  attachTooltip(
    g.selectAll("circle")
      .data(valid)
      .enter().append("circle")
      .attr("cx", s => xScale(modValue(s, modName)))
      .attr("cy", s => yScale(s.yi))
      .attr("r",  (s, i) => bubbleRadius(weights.size[i], weights.sizeMax))
      .attr("fill",   T.bgSurfaceHover)
      .attr("fill-opacity", T.bubbleOpacity)
      .attr("stroke", T.fgSubtle)
      .attr("stroke-width", 1.2),
    s => {
      const fitted = fitAt(modValue(s, modName));
      return `<b>${escapeHTML(s.label)}</b><br>${escapeHTML(modName)}: ${escapeHTML(String(modValue(s, modName)))}<br>yi: ${fmtEst(s.yi)}${Number.isFinite(fitted) ? `<br>ŷ: ${fmtEst(fitted)}` : ""}`;   // with an interaction there is no line
    }
  );

  const titleSuffix = isLinear
    ? `β = ${colIdxs.length ? fmtEst(beta[colIdxs[0]], se?.[colIdxs[0]]) : "—"}`
    : transform.startsWith("rcs") ? `RCS (${transform.slice(3)} knots)` : transform;
  drawBubbleDecoration(svg, g, {
    xScale, yScale, modName, yLabel: `Effect size yi${sdScaleNote(options.profile ?? {})}`, titleSuffix, T,
  });
}

// ================= PARTIAL-RESIDUAL BUBBLE PLOT =================
// Shows the added-variable (partial residual) view for one continuous moderator
// in a multi-moderator regression.  Use instead of drawBubble when p > 2
// (i.e. the model has more than one moderator) because raw yi vs x is misleading
// when predictors are correlated.
//
// Partial residual for study i:
//   y*_i = e_i + β_j · x_{ij}
//        = y_i − β_0 − Σ_{l≠j, l≥1} β_l · X_{il}
//
// This removes every predictor's contribution except the focal moderator, so
// the slope of y* on x is exactly β_j — matching the coefficient in the table.
//
// Line: the focal terms at x plus the weighted mean of the e_i, which is 0 for a
// weighted regression, but need not be for a GLMM. For a linear moderator that is
// the line with slope β_j through the weighted centroid (x̄_w, ȳ*_w). A curve does
// not go through that point, because the curve at the mean of x is not the mean of
// the curve. Confidence band: the same delta-method seAt(x) as drawBubble (SE of the
// marginal prediction at x with all other predictors at their weighted means).
//
// With a GLMM (see bubbleWeights()): marker sizes by 1/vᵢ, and plain means.
//
// mod: { name, type, transform }  (from ui.js moderators state)
export function drawPartialResidualBubble(studies, reg, mod, container, options = {}) {
  const modName = mod.name;
  const transform = mod.transform || "linear";
  if (noBubbleNumbers(reg)) return;

  const valid = studies.filter(s => isFinite(modValue(s, modName)) && isFinite(s.yi) && isFinite(s.vi));
  if (valid.length < 2) return;

  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];

  const weights = bubbleWeights(reg, valid);

  // ---- Nonlinear setup ----
  const colIdxs  = (reg.modColMap && reg.modColMap[modName]) || [];
  const centre   = reg.modCentres?.[modName] ?? 0;
  const basisAt  = x => evalModBasis(x - centre, transform, reg.modKnots?.[modName]);
  const isLinear = transform === "linear" || colIdxs.length <= 1;

  const { beta, se, colNames, vcov, crit, s2 } = reg;

  // wmeans: skip ALL focal moderator columns.
  const colIdxSet = new Set(colIdxs);
  const wmeans = new Array(colNames.length).fill(0);
  wmeans[0] = 1;
  for (let i = 1; i < colNames.length; i++) {
    if (colIdxSet.has(i)) continue;
    wmeans[i] = columnMean(reg, i, studies, valid, weights.mean, weights.meanSum);
  }

  const seAt = makeBubbleSeAt(vcov, wmeans, colIdxs, basisAt, s2);

  // ---- Partial residuals ----
  // y*_i = residuals_i + focalContrib_i
  //      = (y_i - fitted_i) + Σ_j beta[colIdxs[j]] · basis_j(x_i)
  // This removes all other predictors' contributions, leaving only the
  // focal moderator's contribution plus the residual.
  // reg.residuals are yi - Xf @ beta of the random-effects model or the GLMM,
  // for studiesUsed.
  const residualsMap = new Map((reg.studiesUsed || []).map((s, i) => [s, reg.residuals[i]]));

  function focalContrib(x) {
    const basis = basisAt(x);
    return colIdxs.reduce((acc, ci, j) => acc + beta[ci] * basis[j], 0);
  }

  const resids = valid.map(s => residualsMap.get(s) ?? s.yi - beta[0]);
  const partialY = valid.map((s, i) => resids[i] + focalContrib(modValue(s, modName)));

  // Line or curve through the partial residuals: focalContrib(x) plus the mean residual
  const xVals  = valid.map(s => modValue(s, modName));
  const yIntercept = resids.reduce((sum, e, i) => sum + weights.mean[i] * e, 0) / weights.meanSum;

  function partialFitAt(x) {
    return isFinite(yIntercept) ? yIntercept + focalContrib(x) : NaN;
  }

  // ---- Scales + SVG ----
  const xScale = bubbleXScale(xVals);
  const yScale = bubbleYScale(partialY);
  const { svg, g } = buildBubbleSVG(container, `Partial-residual bubble plot for ${modName}`, T);
  addBubbleZeroLine(g, yScale, T);

  // Prediction band + regression curve
  if (isFinite(yIntercept) && colIdxs.length > 0)
    drawBubbleCurve(g, { xScale, yScale, fitFn: partialFitAt, seAt, vcov, crit, isLinear, T });

  // Bubbles
  attachTooltip(
    g.selectAll("circle")
      .data(valid)
      .enter().append("circle")
      .attr("cx", s => xScale(modValue(s, modName)))
      .attr("cy", (_, i) => yScale(partialY[i]))
      .attr("r",  (_, i) => bubbleRadius(weights.size[i], weights.sizeMax))
      .attr("fill",   T.bgSurfaceHover)
      .attr("fill-opacity", T.bubbleOpacity)
      .attr("stroke", T.fgSubtle)
      .attr("stroke-width", 1.2),
    s => {
      const i      = valid.indexOf(s);
      const fitted = partialFitAt(modValue(s, modName));
      return `<b>${escapeHTML(s.label)}</b><br>${escapeHTML(modName)}: ${escapeHTML(String(modValue(s, modName)))}<br>y*: ${fmtEst(partialY[i])}${Number.isFinite(fitted) ? `<br>ŷ: ${fmtEst(fitted)}` : ""}`;   // with an interaction there is no line
    }
  );

  const titleSuffix = isLinear
    ? `β = ${fmtEst(beta[colIdxs[0]], se?.[colIdxs[0]])}, partial residual`
    : (transform.startsWith("rcs") ? `RCS (${transform.slice(3)} knots)` : transform) + ", partial residual";
  drawBubbleDecoration(svg, g, {
    xScale, yScale, modName, yLabel: `Partial residual${sdScaleNote(options.profile ?? {})}`, titleSuffix, T,
  });
}

// -----------------------------------------------------------------------------
// drawForest(studies, m, options) → { totalPages }
// -----------------------------------------------------------------------------
// Renders the forest plot into the #forestPlot SVG element using D3.
// Handles pagination, adaptive row sizing, subgroup separators, weight boxes,
// and one or two pooled diamonds (FE / RE / Both).
//
// Parameters
// ----------
//   studies  — array of study objects produced by profile.compute(); each must
//              have: { yi, vi, se, w, label, group?, filled? }
//              May include trim-fill imputed studies (flagged by filled: true).
//   m        — output of meta(); must have: FE, seFE, RE, ciLow, ciHigh,
//              predLow, predHigh, tau2, I2, crit, dist, stat, pval, df
//   options  — optional configuration object:
//     ciMethod      — CI method string for title label ("normal" | "t" | "KH" |
//                     "PL"); default "normal"
//     profile       — effect profile with .transform(x) for back-transform;
//                     default identity
//     pooledDisplay — "FE" | "RE" | "Both"; controls which diamond(s) appear
//                     on the last page; default "RE"
//     pageSize      — studies per page; Infinity = single page; default 30
//     page          — 0-based page index; default 0
//
// Return value
// ------------
//   { totalPages }  — total number of pages at the current pageSize, so the
//                     caller can render navigation buttons
//
// Layout strategy
// ---------------
//   All coordinates derive from a single layout object L computed at render
//   time, keyed to the total study count k so that row heights and font sizes
//   adapt uniformly across all pages:
//     k ≤ 20  → rowH 22px, 11px labels
//     k ≤ 40  → rowH 18px, 10px labels
//     k > 40  → rowH 14px,  9px labels
//
//   Column layout (left → right):
//     [labelW 70 to 280px, as the names need] [plotW 440px] [annotW 240px, or more for long numbers]
//
//   Subgroup separators are inserted when consecutive studies differ in their
//   .group field, pushing subsequent rows down by L.sepH.
//
//   Each page has column headings, group headings, numbers and an axis.
//   The summary section (last page only) adds diamond(s), a PI bracket
//   and heterogeneity text. summaryH is sized
//   to fit both diamonds when pooledDisplay = "Both".
//
// Rendering order
// ---------------
//   title → null reference line → study CI lines → weight boxes →
//   study labels → annotation column → group separators → axis →
//   (last page) diamond(s) → PI bracket → heterogeneity annotation
// -----------------------------------------------------------------------------
// ── Forest plot sub-renderers ────────────────────────────────────────────────
// All accept a render context: ctx = { svg, x, L, T, profile, marked }. marked: the studies with an estimated mean or SD.

function forestDrawStudyRows(ctx, pageStudies, studies, studyCrit, widthCiLabel, ciMethodLabel, yPos, weights) {
  const { svg, x, L, T, profile, marked } = ctx;
  const wMax = d3.max(studies, d => weights.get(d));
  const half = d => Math.max(1.5, 1.3 * L.boxHalf * Math.sqrt(weights.get(d) / wMax));   // half the side: area ∝ weight
  const ends = d => endsOf(profile, d.yi, d.yi - studyCrit * d.se, d.yi + studyCrit * d.se);

  svg.selectAll("line.ci")
    .data(pageStudies).enter().append("line")
    .attr("x1", d => atLimit(x, ends(d)[0]))
    .attr("x2", d => atLimit(x, ends(d)[1]))
    .attr("y1", d => yPos.get(d)).attr("y2", d => yPos.get(d))
    .attr("stroke", d => d.filled ? T.fgMuted : T.fgSubtle)
    .attr("stroke-width", T.ciStrokeWidth);

  pageStudies.forEach(d => drawOpenEnds(svg, x, ends(d), yPos.get(d), d.filled ? T.fgMuted : T.fgSubtle));

  // Weight boxes — wMax uses the full study array so sizes are comparable across pages.
  attachTooltip(
    svg.selectAll(null)              // not "rect": the background of a theme is one too, and would take the place of the first study
      .data(pageStudies).enter().append("rect")
      .attr("x", d => x(d.yi) - half(d))
      .attr("y", d => yPos.get(d) - half(d))
      .attr("width",  d => 2 * half(d))
      .attr("height", d => 2 * half(d))
      .attr("fill",   d => d.filled ? "none"    : T.accent)
      .attr("stroke", d => d.filled ? T.fgMuted : T.accent),
    d => {
      const ef_disp = profile.transform(d.yi);
      const lo_disp = profile.transform(d.yi - studyCrit * d.se);
      const hi_disp = profile.transform(d.yi + studyCrit * d.se);
      return `${escapeHTML(d.label)}<br>Effect: ${fmtEst(ef_disp)}<br>` +
        `${widthCiLabel} (${ciMethodLabel}): ${fmtInterval(lo_disp, hi_disp)}` +
        (marked.has(d) ? `<br>${estimatedPointName(profile)}` : "");
    }
  );
}

function forestDrawStudyLabels(ctx, pageStudies, yPos) {
  const { svg, L, T, marked } = ctx;
  pageStudies.forEach(d => {
    setName(svg.append("text")
      .attr("x", L.labelW - 8).attr("y", yPos.get(d) + 4)
      .attr("text-anchor", "end")
      .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
      .attr("fill", d.filled ? T.fgMuted : T.fg), d.label ?? "", L.labelW - 12, L.labelPx, T, false, marked.has(d) ? ESTIMATE_MARK : "");
  });
}

// forestDrawDiamond — appends one pooled-estimate diamond to the forest SVG.
//   center/ciLow/ciHigh — point estimate and CI bounds on the analysis scale
//   yMid                — vertical centre pixel of the diamond row
//   fillColor, labelColor — CSS colour strings
//   labelText           — short label right-aligned in the study-name column
//   tooltipText         — SVG <title> shown on hover
//   diamondHH           — half-height of the diamond in pixels
function forestDrawDiamond(ctx, center, ciLow, ciHigh, yMid, fillColor, labelColor, labelText, tooltipText, diamondHH) {
  const { svg, x, L, T, profile } = ctx;
  const [lo, hi] = endsOf(profile, center, ciLow, ciHigh);
  const pts = [
    [atLimit(x, lo), yMid],
    [x(center), yMid - diamondHH],
    [atLimit(x, hi), yMid],
    [x(center), yMid + diamondHH],
  ];
  if (isFinite(center)) svg.append("polygon")
    .attr("points", pts.map(p => p.join(",")).join(" "))
    .attr("fill",   fillColor).attr("stroke", fillColor)
    .attr("stroke-width", T.diamondStrokeWidth)
    .append("title").text(tooltipText);
  if (isFinite(center)) drawOpenEnds(svg, x, [lo, hi], yMid, fillColor);

  svg.append("text")
    .attr("x", L.labelW - 8).attr("y", yMid + 4)
    .attr("text-anchor", "end")
    .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
    .style("font-weight", "bold")
    .attr("fill", labelColor).text(labelText);
}

function forestDrawColumnHeaders(ctx, separators, hY) {
  const { svg, L, T } = ctx;

  svg.append("text")
    .attr("x", L.labelW - 8).attr("y", hY)
    .attr("text-anchor", "end")
    .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.fgMuted).text("Study");

  svg.append("line")   // horizontal rule below header row
    .attr("x1", 0).attr("x2", L.totalW)
    .attr("y1", L.headerH).attr("y2", L.headerH)
    .attr("stroke", T.border).attr("stroke-width", T.headerRuleWidth);

  svg.append("line")   // vertical rule: label column | plot strip
    .attr("x1", L.labelW).attr("x2", L.labelW)
    .attr("y1", L.studyY0).attr("y2", L.studyY1 + 12)
    .attr("stroke", T.border);

  svg.append("line")   // vertical rule: plot strip | annotation column
    .attr("x1", L.annotX0).attr("x2", L.annotX0)
    .attr("y1", L.studyY0).attr("y2", L.studyY1 + 12)
    .attr("stroke", T.border);

  // Group headers — label at top of the header row, rule at bottom.
  // Every group (including the first) gets its own header.
  separators.forEach(({ y: sepTop, group }) => {
    const labelY = sepTop + Math.round(L.sepH * 0.72);
    const ruleY  = sepTop + L.sepH - 1;
    setName(svg.append("text")
      .attr("x", 8).attr("y", labelY)
      .attr("text-anchor", "start")
      .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
      .style("font-weight", "bold").style("font-style", group ? null : "italic")
      .attr("fill", T.groupLabelFill), group || NO_GROUP, L.totalW - 16, L.labelPx, T, true);
    svg.append("line")
      .attr("x1", 0).attr("x2", L.totalW)
      .attr("y1", ruleY).attr("y2", ruleY)
      .attr("stroke", T.groupSepStroke);
  });
}

function forestDrawAnnotations(ctx, pageStudies, yPos, studyCrit, m,
                               showFE, showRE, showBoth, feCiLow, feCiHigh, hY, widthCiLabel, weights, isLastPage) {
  const { svg, L, T, profile } = ctx;
  const efAnnotX     = L.annotX0 + 8;
  const wtAnnotX     = L.totalW - 6;

  // Column headers
  svg.append("text")
    .attr("x", efAnnotX).attr("y", hY)
    .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.fgMuted).text(`Effect [${widthCiLabel ?? "95% CI"}]`);
  if (weights) svg.append("text")
    .attr("x", wtAnnotX).attr("y", hY).attr("text-anchor", "end")
    .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.fgMuted).text(showBoth ? "RE weight" : "Weight");

  // Per-study annotation rows (page slice only)
  pageStudies.forEach(d => {
    const rowMid = yPos.get(d) + 4;
    const ef  = profile.transform(d.yi);
    const lo  = profile.transform(d.yi - studyCrit * d.se);
    const hi  = profile.transform(d.yi + studyCrit * d.se);
    const efStr = fmtEst(ef);
    const ciStr = fmtInterval(lo, hi);
    const wPct  = d.filled ? "—" : fmtWeight(weights?.get(d));

    svg.append("text")
      .attr("x", efAnnotX).attr("y", rowMid)
      .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
      .attr("fill", d.filled ? T.fgMuted : T.fgSubtle)
      .text(`${efStr} ${ciStr}`);
    if (weights) svg.append("text")
      .attr("x", wtAnnotX).attr("y", rowMid).attr("text-anchor", "end")
      .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
      .attr("fill", d.filled ? T.fgMuted : T.fgSubtle)
      .text(wPct);
  });

  if (!isLastPage) return;

  // Pooled annotation rows — effect + CI, and "100%" for the estimate that the weights belong to
  function annotatePooled(ef, lo, hi, yMid, color, weight = "100%") {
    const efT   = profile.transform(ef);
    const loT   = profile.transform(lo);
    const hiT   = profile.transform(hi);
    const efStr = fmtEst(efT);
    const ciStr = isFinite(ef) ? fmtInterval(loT, hiT) : "";
    svg.append("text")
      .attr("x", efAnnotX).attr("y", yMid + 4)
      .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
      .attr("fill", color).text(`${efStr} ${ciStr}`);
    if (weights) svg.append("text")
      .attr("x", wtAnnotX).attr("y", yMid + 4).attr("text-anchor", "end")
      .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
      .attr("fill", color).text(weight);
  }

  if (showFE) annotatePooled(m.FE, feCiLow, feCiHigh, showBoth ? L.feDiamondY : L.diamondY, T.accentFE, showBoth ? "" : "100%");
  if (showRE) annotatePooled(m.RE, m.ciLow, m.ciHigh, L.diamondY, T.accentREAnnot);
}

function forestDrawPredictionInterval(ctx, m, showRE) {
  const { svg, x, L, T, profile } = ctx;
  if (!showRE || !isFinite(m.predLow) || !isFinite(m.predHigh)) return;
  const ends = endsOf(profile, m.RE, m.predLow, m.predHigh);

  svg.append("line")
    .attr("x1", atLimit(x, ends[0])).attr("x2", atLimit(x, ends[1]))
    .attr("y1", L.piY).attr("y2", L.piY)
    .attr("stroke", T.pi).attr("stroke-width", T.piStrokeWidth).attr("stroke-dasharray", T.piDash)
    .append("title").text("Prediction interval: expected range of true effects in future studies");

  drawOpenEnds(svg, x, ends, L.piY, T.pi);
  ends.filter(v => !isBeyond(x, v)).forEach(v => svg.append("line")
    .attr("x1", x(v)).attr("x2", x(v))
    .attr("y1", L.piY - 5).attr("y2", L.piY + 5)
    .attr("stroke", T.pi).attr("stroke-width", T.piStrokeWidth));

  const pi_disp = { lb: profile.transform(m.predLow), ub: profile.transform(m.predHigh) };
  const piText = `Prediction interval: ${fmtInterval(pi_disp.lb, pi_disp.ub)}`;
  const halfW  = textWidth(piText, L.labelPx, { family: T.fontFamily }) / 2 + 4;       // under the interval, but within the plot
  svg.append("text")
    .attr("x", Math.max(L.labelW + halfW, Math.min(L.annotX0 - halfW, x(m.RE)))).attr("y", L.piY + 15).attr("text-anchor", "middle")
    .style("font-size", L.labelFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.pi)
    .text(piText);
}

function forestDrawHetSummary(ctx, m) {
  const { svg, L, T } = ctx;
  const Qp = (isFinite(m.Q) && isFinite(m.df) && m.df > 0) ? 1 - chiSquareCDF(m.Q, m.df) : NaN;
  { const t = svg.append("text")
    .attr("x", L.labelW + L.plotW / 2).attr("y", L.hetY).attr("text-anchor", "middle")
    .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.fgMuted);
  t.append("tspan").text(`Heterogeneity:  ${m.isMH || m.isPeto ? "" : `τ² = ${fmtEst(m.tau2)},  `}`);
  t.append("tspan").style("font-style", "italic").text("I");
  t.append("tspan").text(`² = ${fmtPct(m.I2)},  `);
  t.append("tspan").style("font-style", "italic").text("Q");
  t.append("tspan").text(`(${isFinite(m.df) ? m.df : "—"}) = ${fmt(m.Q)},  `);
  t.append("tspan").style("font-style", "italic").text("p");
  t.append("tspan").text(` ${fmtP_APA(Qp)}`); }
}

export function drawForest(studies, m, options = {}) {
  const T         = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg       = initSvg("#forestPlot", "Forest plot", T);
  const ciMethod  = options.ciMethod || "normal";
  const profile   = options.profile  || { transform: x => x };

  const pooledDisplay = options.pooledDisplay || "RE";
  const fixedName = m.isMH ? "Mantel-Haenszel" : m.isPeto ? "Peto" : "";     // these have one estimate, given as m.RE
  const showFE   = !fixedName && (pooledDisplay === "FE" || pooledDisplay === "Both");
  const showRE   = !!fixedName || pooledDisplay === "RE" || pooledDisplay === "Both";
  const showBoth = showFE && showRE;

  const alpha        = options.alpha    ?? 0.05;
  const widthCiLabel = options.ciLabel  ?? "95% CI";
  const studyCrit    = normalQuantile(1 - alpha / 2);
  const feCiLow  = isFinite(m.FE) ? m.FE - studyCrit * m.seFE : NaN;
  const feCiHigh = isFinite(m.FE) ? m.FE + studyCrit * m.seFE : NaN;

  // Accessible description with key stats for screen readers
  { const re_t = isFinite(m.RE) ? profile.transform(m.RE) : NaN;
    const desc = [
      `${kText(studies)} studies`,
      isFinite(re_t) ? `${fixedName || (m.isGLMM ? "GLMM" : "RE")} = ${fmtEst(re_t)} ${fmtInterval(profile.transform(m.ciLow), profile.transform(m.ciHigh))}` : null,
      isFinite(m.tau2) && !fixedName ? `τ² = ${fmtEst(m.tau2)}` : null,
      isFinite(m.I2)   ? `I² = ${fmtPct(m.I2)}`  : null,
    ].filter(Boolean).join("; ");
    svg.append("desc").text(desc); }

  const ciMethodLabel = {
    normal: "Normal (z)", t: "t-distribution", KH: "Knapp-Hartung", PL: "Profile Likelihood"
  }[ciMethod] || ciMethod;

  // Sort by group (stable, preserves first-seen group order and within-group input order).
  // Ungrouped studies sort to the end. This is plot-only — the input table is unchanged.
  const groupOrder = groupNames(studies);
  const hasGroups = groupOrder.length > 0;
  if (hasGroups) {
    const rank = new Map(groupOrder.map((g, i) => [g, i])), rankOf = s => rank.get(groupOf(s)) ?? groupOrder.length;
    studies = [...studies].sort((a, b) => rankOf(a) - rankOf(b));
  }

  const { page, totalPages, items: pageStudies, isLastPage } = paginate(studies, options);

  // ----------- LAYOUT -----------
  const k = studies.length;
  if (k === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 600, +svg.attr("height") || 200); return { totalPages: 1 }; }
  const L = k <= 20
    ? { rowH: 22, labelFontSize: FONT_SIZE.axisLabel, annotFontSize: FONT_SIZE.tickLabel, titleFontSize: FONT_SIZE.title,     boxHalf: 5, diamondHH: 8 }
    : k <= 40
    ? { rowH: 18, labelFontSize: FONT_SIZE.tickLabel, annotFontSize: FONT_SIZE.annot,     titleFontSize: FONT_SIZE.axisLabel, boxHalf: 4, diamondHH: 7 }
    : { rowH: 14, labelFontSize: FONT_SIZE.annot,     annotFontSize: "8px",               titleFontSize: FONT_SIZE.tickLabel, boxHalf: 3, diamondHH: 6 };
  L.plotW = 440; L.headerH = 28; L.labelPx = parseFloat(L.labelFontSize);

  const pooledNames = [fixedName, showBoth ? "Random" : showRE ? "Random-effects" : "Fixed-effect"];
  // Studies with a mean or SD from a median, quartiles or range. Not those that trim-and-fill adds, which are copies.
  const marked = new Set(studies.filter(d => !d.filled && hasEstimates(d, profile)));
  L.labelW  = Math.max(nameColumn(studies.map(d => (d.label ?? "") + (marked.has(d) ? ESTIMATE_MARK : "")), L.labelPx, T, { min: 70, gap: 16 }), nameColumn(pooledNames, L.labelPx, T, { min: 70, gap: 16, bold: true }));
  // No column of weights with a GLMM. Wider if the numbers need it
  const numbersW = Math.max(...[...studies.map(d => [d.yi, d.yi - studyCrit * d.se, d.yi + studyCrit * d.se]), [m.RE, m.ciLow, m.ciHigh], [m.FE, feCiLow, feCiHigh]]
    .map(row => { const [e, lo, hi] = row.map(profile.transform); return textWidth(`${fmtEst(e)} ${fmtInterval(lo, hi)}`, parseFloat(L.annotFontSize), { family: T.fontFamily }); }));
  L.annotW  = Math.max(m.isGLMM ? 190 : 240, Math.ceil(numbersW) + (m.isGLMM ? 18 : 78));
  L.totalW  = L.labelW + L.plotW + L.annotW;
  L.summaryH = isLastPage ? (showBoth ? 152 : 132) + (m.isGLMM ? 14 : 0) : 62;
  L.studyY0  = L.headerH;
  L.sepH     = Math.max(18, L.rowH);

  // ----------- Y-POSITION MAP -----------
  // Keyed on study object identity (Map), not label string, so duplicate or
  // empty labels don't collide and overwrite each other.
  // hasGroups already computed above. Each group (including the first) gets a
  // header separator row; within-group order is preserved from the sorted array.
  const yPos       = new Map();
  const separators = [];
  let cursor = L.studyY0, prevGroup = null;
  pageStudies.forEach(d => {
    const group = groupOf(d);
    if (hasGroups && group !== prevGroup) {
      separators.push({ y: cursor, group });
      cursor += L.sepH;
    }
    yPos.set(d, cursor + L.rowH / 2);
    cursor += L.rowH;
    prevGroup = hasGroups ? group : null;
  });

  L.studyY1    = cursor;
  L.totalH     = L.studyY1 + L.summaryH;
  L.axisY      = L.totalH - 26;
  if (effectAxisTitle(profile)) L.totalH += 14;
  L.feDiamondY = L.studyY1 + 18;
  L.diamondY   = showBoth ? L.studyY1 + 36 : L.studyY1 + 18;
  L.piY        = showBoth ? L.studyY1 + 60 : L.studyY1 + 44;
  L.hetY       = showBoth ? L.studyY1 + 98 : L.studyY1 + 80;
  L.annotX0    = L.labelW + L.plotW;
  const hasMarked = pageStudies.some(d => marked.has(d));
  if (hasMarked) L.totalH += 16;                                        // for the line that says what the mark means

  setSvgSize(svg, L.totalW, L.totalH);
  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", L.totalW).attr("height", L.totalH).attr("fill", T.bg);
  }

  // ----------- SCALE -----------
  const domainVals = studies.flatMap(d => [d.yi - studyCrit * d.se, d.yi + studyCrit * d.se]);
  if (showRE) {
    if (isFinite(m.ciLow))    domainVals.push(m.ciLow);
    if (isFinite(m.ciHigh))   domainVals.push(m.ciHigh);
    if (isFinite(m.predLow))  domainVals.push(m.predLow);
    if (isFinite(m.predHigh)) domainVals.push(m.predHigh);
  }
  if (showFE) {
    if (isFinite(feCiLow))  domainVals.push(feCiLow);
    if (isFinite(feCiHigh)) domainVals.push(feCiHigh);
  }
  const x = d3.scaleLinear().domain(d3.extent(domainVals)).nice().range([L.labelW, L.labelW + L.plotW]);
  x.domain(cutDomain(x.domain(), profile, [...studies.map(d => d.yi), m.RE, m.FE]));

  const ctx = { svg, x, L, T, profile, marked };

  // ----------- TITLE -----------
  svg.append("text")
    .attr("x", L.labelW + L.plotW / 2).attr("y", L.headerH / 2 + 5)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", L.titleFontSize).style("font-family", T.fontFamily)
    .text((m.isGLMM ? "GLMM: " : "") + (fixedName ? `${fixedName} method (fixed effect)` : showBoth
      ? `Fixed-effect and Random-effects models (RE: ${ciMethodLabel})`
      : showFE ? "Fixed-effect model" : `Random-effects model (${ciMethodLabel})`));

  // ----------- NULL REFERENCE LINE -----------
  const nullX = x(0);
  if (showsReference(x, profile)) {
    svg.append("line")
      .attr("x1", nullX).attr("x2", nullX)
      .attr("y1", L.studyY0).attr("y2", isLastPage ? L.diamondY + L.diamondHH : L.studyY1)
      .attr("stroke", T.border).attr("stroke-dasharray", T.nullLineDash);
  }

  // Weights in the model shown. All studies, not only this page, so that sizes and percentages agree across pages.
  // A GLMM has no weights: its markers show 1/vᵢ, the weights of the fixed-effect model.
  const shares  = studyWeights(studies, m, showRE && !m.isGLMM ? "RE" : "FE");
  const weights = new Map(studies.map((d, i) => [d, shares[i]]));
  forestDrawStudyRows(ctx, pageStudies, studies, studyCrit, widthCiLabel, ciMethodLabel, yPos, weights);

  // ----------- AXIS -----------
  const axisG = svg.append("g")
    .attr("transform", `translate(0,${L.axisY})`)
    .call(effectAxis(d3.axisBottom, x, profile, { count: 7, px: parseFloat(T.axisFontSize) }));
  styleAxis(axisG, T.border, T.fgMuted, T.axisFontSize, T.fontFamily, T.axisLineWidth);
  if (effectAxisTitle(profile)) {
    svg.append("text").attr("class", "axis-title")
      .attr("x", L.labelW + L.plotW / 2).attr("y", L.axisY + 36)
      .attr("text-anchor", "middle")
      .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
      .attr("fill", T.fgMuted).text(intervalAxisTitle(svg, profile));
  }

  forestDrawStudyLabels(ctx, pageStudies, yPos);
  if (hasMarked) svg.append("text").attr("class", "estimate-note")
    .attr("x", 8).attr("y", L.totalH - 5)
    .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.fgMuted).text(forestEstimateNote(profile, pageStudies.filter(d => marked.has(d))));
  const hY = L.headerH / 2 + 5;
  forestDrawColumnHeaders(ctx, separators, hY);
  forestDrawAnnotations(ctx, pageStudies, yPos, studyCrit, m, showFE, showRE, showBoth, feCiLow, feCiHigh, hY, widthCiLabel, m.isGLMM ? null : weights, isLastPage);

  if (!isLastPage) {
    // Continuation band: shaded rect + chevrons make the page break clearly visible
    svg.append("rect")
      .attr("x", L.labelW + 4).attr("y", L.studyY1 + 6)
      .attr("width", L.plotW - 8).attr("height", 22)
      .attr("fill", T.bgSurface).attr("rx", 3);
    svg.append("text")
      .attr("x", L.labelW + L.plotW / 2).attr("y", L.studyY1 + 21)
      .attr("text-anchor", "middle")
      .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
      .attr("fill", T.fgMuted)
      .text(`▼  page ${page + 1} of ${totalPages}, continued  ▼`);
    setSvgSize(svg, L.totalW, L.totalH);
    return { totalPages };
  }

  // ----------- POOLED DIAMONDS (last page only) -----------
  if (showFE) {
    forestDrawDiamond(ctx, m.FE, feCiLow, feCiHigh,
      showBoth ? L.feDiamondY : L.diamondY,
      T.accentFE, T.accentFE,
      showBoth ? "Fixed" : "Fixed-effect",
      "Fixed-effect model CI: Normal (z)", L.diamondHH);
  }
  if (showRE) {
    const reTooltip = ciMethod === "KH" ? "Knapp-Hartung CI (adjusted variance)" : `${ciMethodName(ciMethod)} CI`;
    forestDrawDiamond(ctx, m.RE, m.ciLow, m.ciHigh,
      L.diamondY, T.accent, T.accentText,
      fixedName || (showBoth ? "Random" : "Random-effects"),
      reTooltip, L.diamondHH);
  }

  forestDrawPredictionInterval(ctx, m, showRE);
  svg.select(".axis-title").text(intervalAxisTitle(svg, profile));         // now with the arrows of the pooled result
  forestDrawHetSummary(ctx, m);
  if (m.isGLMM) svg.append("text")
    .attr("x", L.labelW + L.plotW / 2).attr("y", L.hetY + 16).attr("text-anchor", "middle")
    .style("font-size", L.annotFontSize).style("font-family", T.fontFamily)
    .attr("fill", T.fgMuted).text(GLMM_MARKER_NOTE);

  return { totalPages };
}

// ---- Funnel sub-renderers ----

function funnelDrawContours(svg, bgColor, BANDS, bandPath, W, H, T, clipId) {
  if (BANDS.some(b => b.fill && b.fill.startsWith("url(#hatch-"))) {
    const defs = svg.append("defs");
    [
      { id: "hatch-dense",  size: 4  },
      { id: "hatch-medium", size: 8  },
      { id: "hatch-sparse", size: 16 },
    ].forEach(({ id, size }) => {
      const pat = defs.append("pattern")
        .attr("id", id)
        .attr("patternUnits", "userSpaceOnUse")
        .attr("width", size).attr("height", size)
        .attr("patternTransform", "rotate(45)");
      pat.append("line")
        .attr("x1", 0).attr("y1", 0)
        .attr("x2", 0).attr("y2", size)
        .attr("stroke", T.fgMuted).attr("stroke-width", 1);
    });
  }
  svg.append("rect")
    .attr("width", W).attr("height", H)
    .attr("fill", bgColor);
  BANDS.forEach(({ z, fill }) => {
    svg.append("path")
      .attr("d", bandPath(z)).attr("clip-path", `url(#${clipId})`)
      .attr("fill", fill)
      .attr("stroke", "none");
  });
}

// Dashed lines from (apex, SE = 0) to apex ± 1.96 × SE.
function funnelDrawArms(svg, x, y, seMax, apex, borderClr, clipId) {
  [-1, 1].forEach(side => svg.append("line")
    .attr("class", "funnel-arm")
    .attr("x1", x(apex)).attr("y1", y(0))
    .attr("x2", x(apex + side * Z_95 * seMax)).attr("y2", y(seMax))
    .attr("clip-path", clipId ? `url(#${clipId})` : null)
    .attr("stroke", borderClr).attr("stroke-width", 1).attr("stroke-dasharray", "4,2"));
}

function funnelDrawPooledLine(svg, x, y, seMax, pooled, T) {
  svg.append("line")
    .attr("class", "funnel-pooled")
    .attr("x1", x(pooled)).attr("x2", x(pooled))
    .attr("y1", y(0)).attr("y2", y(seMax))
    .attr("stroke", T.accent)
    .attr("stroke-dasharray", "4");
}

function funnelDrawStudies(svg, studies, x, y, dotFill, dotStroke, dotFillImp, dotStrImp, profile) {
  attachTooltip(svg.selectAll("circle")
    .data(studies).enter().append("circle")
    .attr("cx", d => x(d.yi))
    .attr("cy", d => y(d.se))
    .attr("r", 4)
    .attr("fill",   d => d.filled ? dotFillImp : dotFill)
    .attr("pointer-events", "all")
    .attr("stroke", d => d.filled ? dotStrImp  : dotStroke),
    d => `<b>${escapeHTML(d.label ?? "")}</b><br>Effect: ${fmtEst(profile.transform(d.yi))}<br>${seName(profile)}: ${fmtEst(d.se)}${d.filled ? "<br><i>(imputed)</i>" : ""}`);
}

// Draw FAT-PET line and PEESE curve on funnel plot.
// FAT-PET is a straight line: yi = fat.intercept + fat.slope * se
// PEESE is a parabola:        yi = peese.intercept + peese.slope * vi = peese.intercept + peese.slope * se²
// The active estimate (usePeese → solid, inactive → dashed at lower opacity).
function funnelDrawPeeseLines(svg, petpeese, studies, x, y, T, clipId) {
  const { fat, peese, usePeese } = petpeese;
  const seMin = d3.min(studies, d => d.se);
  const seMax = d3.max(studies, d => d.se);
  if (seMin === seMax) return;
  const pts = d3.range(0, 51).map(i => seMin + (i / 50) * (seMax - seMin));

  const petColor   = T.colorWarning;
  const peeseColor = T.colorSuccess;

  // FAT-PET line
  if (isFinite(fat.intercept) && isFinite(fat.slope)) {
    const lineData = pts.map(se => ({ yi_hat: fat.intercept + fat.slope * se, se }));
    const fatDash = (T.useBwShapes && usePeese) ? BW_DASHES[1] : (usePeese ? "3,3" : "none");
    svg.append("path")
      .datum(lineData)
      .attr("fill", "none")
      .attr("stroke", petColor)
      .attr("stroke-width", usePeese ? 1.5 : 2)
      .attr("stroke-dasharray", fatDash)
      .attr("opacity", usePeese ? 0.55 : 1)
      .attr("clip-path", `url(#${clipId})`)
      .attr("d", d3.line().x(d => x(d.yi_hat)).y(d => y(d.se)));
  }

  // PEESE curve (parabola in se, i.e. linear in vi)
  if (isFinite(peese.intercept) && isFinite(peese.slope)) {
    const curveData = pts.map(se => ({ yi_hat: peese.intercept + peese.slope * se * se, se }));
    const peeseDash = (T.useBwShapes && !usePeese) ? BW_DASHES[3] : (usePeese ? "none" : "3,3");
    svg.append("path")
      .datum(curveData)
      .attr("fill", "none")
      .attr("stroke", peeseColor)
      .attr("stroke-width", usePeese ? 2 : 1.5)
      .attr("stroke-dasharray", peeseDash)
      .attr("opacity", usePeese ? 1 : 0.55)
      .attr("clip-path", `url(#${clipId})`)
      .attr("d", d3.line().x(d => x(d.yi_hat)).y(d => y(d.se)));
  }
}

function funnelDrawAxesAndLabels(svg, x, y, margin, H, iW, iH, profile, borderClr, fgColor) {
  const axisX = svg.append("g")
    .attr("transform", `translate(0,${H - margin.bottom})`)
    .call(effectAxis(d3.axisBottom, x, profile, { count: 7 }));
  styleAxis(axisX, borderClr, fgColor, FONT_SIZE.axisLabel);
  const axisY = svg.append("g")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(6).tickFormat(tickLabel));
  styleAxis(axisY, borderClr, fgColor, FONT_SIZE.axisLabel);
  svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", H - 12)
    .attr("text-anchor", "middle")
    .attr("fill", fgColor)
    .style("font-size", FONT_SIZE.axisLabel)
    .text(effectAxisTitle(profile));
  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2))
    .attr("y", 12)
    .attr("text-anchor", "middle")
    .attr("fill", fgColor)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Standard Error");
}

// Keys of the significance bands and of the lines of FAT-PET and PEESE, for a legend between title and plot
function funnelLegend(BANDS, petpeese, T) {
  const items = [];
  if (petpeese) {
    const { fat, peese, usePeese } = petpeese;
    if (isFinite(fat?.intercept) && isFinite(fat?.slope))
      items.push({ text: "FAT-PET", line: { stroke: T.colorWarning, dash: (T.useBwShapes && usePeese) ? BW_DASHES[1] : (usePeese ? "3,3" : "none"), width: usePeese ? 1.5 : 2 } });
    if (isFinite(peese?.intercept) && isFinite(peese?.slope))
      items.push({ text: "PEESE", line: { stroke: T.colorSuccess, dash: (T.useBwShapes && !usePeese) ? BW_DASHES[3] : (usePeese ? "none" : "3,3"), width: usePeese ? 2 : 1.5 } });
  }
  return [...BANDS.map(({ fill, label }) => ({ text: label, italicP: true, swatch: { fill, stroke: T.border } })), ...items];
}

// Significance bands: { z-critical, fill colour, legend label }, none without contours.
// z values are for a two-tailed test: Φ⁻¹(1 − p/2)
//   p = 0.01 → z = 2.576,  p = 0.05 → z = 1.960,  p = 0.10 → z = 1.645
function funnelBands(contours, T) {
  if (!contours) return { bgColor: null, BANDS: [] };
  const bgColor = T.bg === "transparent" ? "var(--bg-base)" : T.bg;       // not the colour of now: Word and print need that of the light theme
  const fills = T.useBwShapes
    ? ["url(#hatch-dense)", "url(#hatch-medium)", "url(#hatch-sparse)"]
    : [T.contour01, T.contour05, T.contour10];
  return { bgColor, BANDS: [
    { z: Infinity, fill: fills[0], label: "p < 0.01"        },
    { z: 2.576,    fill: fills[1], label: "0.01 ≤ p < 0.05" },
    { z: Z_95,     fill: fills[2], label: "0.05 ≤ p < 0.10" },
    { z: 1.645,    fill: bgColor,  label: "p ≥ 0.10"        },
  ] };
}

// ================= FUNNEL =================
// drawFunnel(studies, m, profile, options)
//
// studies  — study objects with .yi (effect), .se (standard error), .filled flag
// m        — pooled result object; uses its pooled estimate for the funnel and the vertical line
// profile  — effect-type profile with .label, .transform, .isLog
// options  — { contours: false }
//              contours: true  draws four significance bands (Peters et al. 2008)
//                              and switches to a white publication-quality background.
//
// Layout
// ------
//   500 × 400 px SVG, plus the rows of the legend between title and plot.
//   x-axis: effectDomain() of the studies and of the funnel at the widest SE.
//   y-axis: SE from seMax (bottom) to 0 (top, inverted).
//
// Elements rendered (bottom to top)
// ----------------------------------
//   0. [contour mode] White background + four significance bands (outermost first)
//   1. Funnel triangle  — two dashed lines from (pooled estimate, SE=0) to
//                         (pooled ± 1.96×seMax, seMax), as in metafor's funnel().
//                         [contour mode] from the null, as the bands.
//   2. Pooled line      — vertical dashed accent line at the pooled estimate.
//   3. Study circles    — filled for real studies, hollow for trim-and-fill imputed.
//   4. FAT-PET and PEESE lines, with options.petpeese. FAT-PET is also the line of Egger's test: the same regression.
//   5. Axes + labels    — bottom x (effect measure) and left y ("Standard Error").
//   6. Legend between title and plot: the bands with their p-values, and the lines.
export function drawFunnel(studies, m, profile, options = {}) {
  profile = profile || { transform: x => x };
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#funnelPlot", "Funnel plot", T);

  if (!studies || studies.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 400); return; }

  // ---- Layout ----
  const contours = !!options.contours;
  const { bgColor, BANDS } = funnelBands(contours, T);
  const W = 500, legend = legendRows(funnelLegend(BANDS, options.petpeese ?? null, T), W - 40);
  const margin = { top: legendTop(legend) + 5, right: 20, bottom: 52, left: 60 };
  const H = 400 + legend.length * LEGEND_ROW_H;
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;
  setSvgSize(svg, W, H);
  const _funnelClipId = "funnel-plot-clip";
  svg.append("defs").append("clipPath").attr("id", _funnelClipId)
    .append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", iW).attr("height", iH);
  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const seMax = d3.max(studies, d => d.se);
  if (!isFinite(seMax) || seMax === 0) { drawNoDataPlaceholder(svg, W, H); return; }

  const pooled = pooledOf(m);
  const apex   = contours ? 0 : pooled;          // the contours are about the null
  const xVals  = [...studies.map(d => d.yi), pooled];
  if (contours ? xVals.some(v => Math.abs(v) < 2.8 * seMax) : isFinite(pooled))        // room for the funnel, if it is near the studies
    xVals.push(apex - 2.4 * seMax, apex + 2.4 * seMax);
  const x = d3.scaleLinear()
    .domain(cutDomain(effectDomain(xVals, { pad: 0.08, reference: contours || hasReference(profile) }), profile, [...studies.map(d => d.yi), pooled, apex]))
    .range([margin.left, W - margin.right]);

  const y = d3.scaleLinear()
    .domain([seMax, 0])
    .range([H - margin.bottom, margin.top]);

  // ---- Colour scheme ----
  const fgColor    = T.fgMuted;
  const borderClr  = T.border;
  const dotFill    = T.bgSurfaceHover;
  const dotStroke  = T.fgSubtle;
  const dotFillImp = "none";
  const dotStrImp  = T.fgMuted;

  // ---- Contour bands (Peters et al. 2008) ----
  // Outermost first; each band covers the inner part of the one before.
  // bandPath(z): the region |yi| < z × se, cut off at the edges of the plot by the clip path; z = Infinity is the whole plot.
  const bandPath = z => isFinite(z)
    ? `M${x(0)},${y(0)} L${x(z * seMax)},${y(seMax)} L${x(-z * seMax)},${y(seMax)} Z`
    : `M${margin.left},${margin.top} h${iW} v${iH} h${-iW} Z`;

  if (contours) funnelDrawContours(svg, bgColor, BANDS, bandPath, W, H, T, _funnelClipId);
  if (isFinite(apex)) funnelDrawArms(svg, x, y, seMax, apex, borderClr, _funnelClipId);
  if (isFinite(pooled)) funnelDrawPooledLine(svg, x, y, seMax, pooled, T);
  funnelDrawStudies(svg, studies, x, y, dotFill, dotStroke, dotFillImp, dotStrImp, profile);
  if (options.petpeese) funnelDrawPeeseLines(svg, options.petpeese, studies, x, y, T, _funnelClipId);
  funnelDrawAxesAndLabels(svg, x, y, margin, H, iW, iH, profile, borderClr, fgColor);
  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`Funnel plot — ${kText(studies)}`);
}

// ================= INFLUENCE PLOT (hat vs Cook's D) =================
// Scatter plot with one point per study.
//   x = hat value (leverage)
//   y = Cook's distance
// Dashed reference lines at x = 2/k and y = 4/k divide the plot into
// four quadrants; studies in the top-right quadrant are flagged in red.
//
// Parameters:
//   influence — array from influenceDiagnostics(), each entry has
//               { label, hat, cookD, highLeverage, highCookD }
export function drawInfluencePlot(influence, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#influencePlot", "Influence plot", T);

  if (!influence || influence.length < 2) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 400, influence?.length === 1 ? "Need ≥ 2 studies" : "No data"); return; }

  const k = influence.length;
  influence = influence.filter(d => isFinite(d.hat) && isFinite(d.cookD));
  if (!influence.length) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 400, "Cook's distance cannot be calculated: the effects do not differ"); return; }
  const hatThresh  = 2 / k;
  const cookThresh = 4 / k;

  const margin = { top: 30, right: 20, bottom: 50, left: 60 };
  const W = +svg.attr("width")  || 500;
  const H = +svg.attr("height") || 400;
  setSvgSize(svg, W, H);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  // Scales — pad 10% beyond the max on each axis so points aren't clipped
  const xMax = Math.max(d3.max(influence, d => d.hat),  hatThresh  * 1.5);
  const yMax = Math.max(d3.max(influence, d => d.cookD), cookThresh * 1.5);

  const x = d3.scaleLinear().domain([0, xMax * 1.1]).range([0, iW]);
  const y = d3.scaleLinear().domain([0, yMax * 1.1]).range([iH, 0]);

  // ----------- QUADRANT SHADING (top-right = both flags) -----------
  const x2 = x(hatThresh);
  const y2 = y(cookThresh);
  if (isFinite(x2) && isFinite(y2)) {
    g.append("rect")
      .attr("x", x2).attr("y", 0)
      .attr("width", iW - x2).attr("height", y2)
      .attr("fill", T.useBwShapes ? "#000000" : T.colorError)
      .attr("fill-opacity", T.useBwShapes ? 0.05 : 0.08);
  }

  // ----------- REFERENCE LINES -----------
  if (isFinite(x(hatThresh))) {
    g.append("line")
      .attr("x1", x(hatThresh)).attr("x2", x(hatThresh))
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.border).attr("stroke-dasharray", "4,3")
      .append("title").text(`Hat threshold = 2/k = ${fmt(hatThresh)}`);
  }
  if (isFinite(y(cookThresh))) {
    g.append("line")
      .attr("x1", 0).attr("x2", iW)
      .attr("y1", y(cookThresh)).attr("y2", y(cookThresh))
      .attr("stroke", T.border).attr("stroke-dasharray", "4,3")
      .append("title").text(`Cook's D threshold = 4/k = ${fmt(cookThresh)}`);
  }

  // ----------- POINTS -----------
  if (T.useBwShapes) {
    const symbolSize = 60;
    attachTooltip(
      g.selectAll("path.inf-pt")
        .data(influence)
        .enter().append("path")
        .attr("class", "inf-pt")
        .attr("transform", d => `translate(${x(d.hat)},${y(d.cookD)})`)
        .attr("d", d => {
          if (d.highLeverage && d.highCookD) return d3.symbol().type(d3.symbolDiamond).size(symbolSize)();
          if (d.highLeverage) return d3.symbol().type(d3.symbolSquare).size(symbolSize)();
          if (d.highCookD)    return d3.symbol().type(d3.symbolTriangle).size(symbolSize)();
          return d3.symbol().type(d3.symbolCircle).size(symbolSize)();
        })
        .attr("fill", d => {
          if (d.highLeverage && d.highCookD) return "black";
          if (d.highLeverage || d.highCookD) return T.fgSubtle;
          return T.bgSurfaceHover;
        })
        .attr("stroke", d => {
          if (d.highLeverage && d.highCookD) return "black";
          if (d.highLeverage || d.highCookD) return T.fgSubtle;
          return T.fgMuted;
        })
        .attr("opacity", 0.85),
      d => `${escapeHTML(d.label)}<br>Hat: ${fmt(d.hat)}<br>Cook's D: ${fmt(d.cookD)}`
    );
  } else {
    attachTooltip(
      g.selectAll("circle")
        .data(influence)
        .enter().append("circle")
        .attr("cx", d => x(d.hat))
        .attr("cy", d => y(d.cookD))
        .attr("r", 5)
        .attr("fill", d => (d.highLeverage && d.highCookD) ? T.colorError
                          : (d.highLeverage || d.highCookD) ? T.colorWarning
                          : T.bgSurfaceHover)
        .attr("stroke", d => (d.highLeverage && d.highCookD) ? T.colorError
                            : (d.highLeverage || d.highCookD) ? T.colorWarning
                            : T.fgMuted)
        .attr("opacity", 0.85),
      d => `${escapeHTML(d.label)}<br>Hat: ${fmt(d.hat)}<br>Cook's D: ${fmt(d.cookD)}`
    );
  }

  // ----------- LABELS (only flagged studies) -----------
  drawPointLabels(g, influence.map(d => ({ x: x(d.hat), y: y(d.cookD), r: 5, d, text: d.highLeverage || d.highCookD ? d.label ?? "" : "", rank: d.cookD / yMax + d.hat / xMax }))
    , { width: iW, height: iH, px: 10, maxPx: 170 }, T, ({ d }) => T.useBwShapes ? T.fg : (d.highLeverage && d.highCookD) ? T.colorError : T.colorWarning);

  // ----------- AXES -----------
  styleAxis(g.append("g").attr("transform", `translate(0,${iH})`).call(d3.axisBottom(x).ticks(5)), T.border, T.fgMuted, FONT_SIZE.tickLabel);
  styleAxis(g.append("g").call(d3.axisLeft(y).ticks(5)), T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // Axis labels
  g.append("text")
    .attr("x", iW / 2).attr("y", iH + 38)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.title)
    .text("Hat value (leverage)");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -iH / 2).attr("y", -46)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.title)
    .text("Cook's distance");

  // Title
  const titleText = T.useBwShapes
    ? "Influence plot  (◇ = both flags, □/△ = one flag)"
    : "Influence plot  (red = both flags, orange = one flag)";
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg).style("font-size", FONT_SIZE.axisLabel)
    .text(titleText);
}

// ================= CUMULATIVE FOREST =================
// Draws a cumulative meta-analysis plot: each row shows the pooled RE
// estimate and CI after adding one more study in accumulation order, and
// prints both at the right (level: options.ciLabel).
// The final row uses a diamond marker; earlier rows use filled circles.
//
// Parameters:
//   cumulativeResults — array from cumulativeMeta(), already in order
//   profile           — effect-type profile with .label, .transform
export function drawCumulativeForest(cumulativeResults, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#cumulativePlot", "Cumulative forest plot", T);

  if (!cumulativeResults || cumulativeResults.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 580, +svg.attr("height") || 400); return; }

  const rowH       = 22;
  const leftMargin = nameColumn(cumulativeResults.map(r => r.addedLabel ?? ""), 11, T, { min: 70 });
  const plotW  = 580;

  // Positions are on the analysis scale, as in the forest plot (so a log axis for ratios); numbers are back-transformed.
  const rows = cumulativeResults.map(r => {
    const re_disp = profile.transform(r.RE);
    const ci      = { lb: profile.transform(r.ciLow), ub: profile.transform(r.ciHigh) };
    const text    = Number.isNaN(re_disp) ? fmtEst(re_disp) : `${fmtEst(re_disp)} ${fmtInterval(ci.lb, ci.ub)}`;   // a step without an estimate: —
    return { ...r, re_disp, lo_disp: ci.lb, hi_disp: ci.ub, text };
  });
  const heading = `Effect [${options.ciLabel ?? "95% CI"}]`;

  // Room for the numbers at the right: as the widest of all steps needs, so that all pages are equally wide
  const family = T.fontFamily;
  const textW  = Math.max(textWidth(heading, parseFloat(FONT_SIZE.axisLabel), { family }),
    ...rows.map(r => textWidth(r.text, parseFloat(FONT_SIZE.tickLabel), { family })));
  const margin = { top: 40, right: Math.ceil(textW) + 12, bottom: 46, left: leftMargin };
  const totalW = margin.left + plotW + margin.right;

  // ---- Pagination ----
  const { page, pageSize, totalPages, items: pageRows } = paginate(rows, options);
  const pk = pageRows.length;
  const k  = rows.length;

  const totalH = margin.top + pk * rowH + margin.bottom;

  setSvgSize(svg, totalW, totalH);

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", totalW).attr("height", totalH).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  // X scale across all CI bounds (all rows, not just this page)
  const allX = rows.flatMap(r => [r.ciLow, r.RE, r.ciHigh]).filter(isFinite);
  const [xMin = -1, xMax = 1] = d3.extent(allX);          // no numbers at all if no step has an estimate
  const xPad  = Math.max((xMax - xMin) * 0.05, 1e-6);
  const xScale = d3.scaleLinear()
    .domain([xMin - xPad, xMax + xPad])
    .nice()
    .range([0, plotW]);
  xScale.domain(cutDomain(xScale.domain(), profile, rows.map(r => r.RE)));

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Title
  const pageNote = totalPages > 1 ? ` (page ${page + 1} of ${totalPages})` : "";
  svg.append("text")
    .attr("x", margin.left + plotW / 2).attr("y", 20)
    .attr("text-anchor", "middle")
    .attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`Cumulative meta-analysis — k = ${k}${pageNote}`);

  // Heading of the numbers at the right
  svg.append("text")
    .attr("x", margin.left + plotW + 6).attr("y", margin.top - 6)
    .style("font-size", FONT_SIZE.axisLabel)
    .attr("fill", T.fgMuted)
    .text(heading);

  // Null reference line (0 on the analysis scale, so 1 for OR/RR), if it is within the axis
  if (showsReference(xScale, profile)) {
    const nullX = xScale(0);
    g.append("line")
      .attr("x1", nullX).attr("x2", nullX)
      .attr("y1", 0).attr("y2", pk * rowH)
      .attr("stroke", T.border).attr("stroke-dasharray", "4,3");
  }

  // One row per cumulative step (current page only)
  pageRows.forEach((r, i) => {
    const cy          = (i + 0.5) * rowH;
    const globalIdx   = page * pageSize + i;
    const isLast      = globalIdx === k - 1;
    const colour = isLast ? T.colorWarning : T.fgSubtle;

    // Label (left panel)
    setName(svg.append("text")
      .attr("x", margin.left - 8).attr("y", margin.top + cy + 4)
      .attr("text-anchor", "end")
      .style("font-size", FONT_SIZE.axisLabel)
      .attr("fill", colour), r.addedLabel ?? "", margin.left - 10, 11, T);

    const [lo, hi] = endsOf(profile, r.RE, r.ciLow, r.ciHigh);
    const x1 = isNaN(lo) ? null : atLimit(xScale, lo);
    const x2 = isNaN(hi) ? null : atLimit(xScale, hi);
    const cx = isFinite(r.RE)     ? xScale(r.RE)     : null;

    // CI line
    if (x1 !== null && x2 !== null) {
      g.append("line")
        .attr("x1", x1).attr("x2", x2)
        .attr("y1", cy).attr("y2", cy)
        .attr("stroke", colour).attr("stroke-width", 1.5);
      drawOpenEnds(g, xScale, [lo, hi], cy, colour);
    }

    // Marker: diamond for final row, filled circle for others
    if (cx !== null) {
      if (isLast) {
        const dh  = 7;
        const pts = [[x1 ?? cx, cy], [cx, cy - dh], [x2 ?? cx, cy], [cx, cy + dh]]
          .map(p => p.join(",")).join(" ");
        g.append("polygon")
          .attr("points", pts)
          .attr("fill", colour).attr("stroke", colour);
      } else {
        g.append("circle")
          .attr("cx", cx).attr("cy", cy).attr("r", 4)
          .attr("fill", colour).attr("stroke", colour);
      }
    }

    // Estimate and CI (right of plot)
    svg.append("text")
      .attr("x", margin.left + plotW + 6).attr("y", margin.top + cy + 4)
      .style("font-size", FONT_SIZE.tickLabel)
      .attr("fill", colour)
      .text(r.text);

    // Invisible hit rect for tooltip
    const hitX1 = Math.min(x1 ?? cx ?? 0, cx ?? 0);
    const hitX2 = Math.max(x2 ?? cx ?? plotW, cx ?? plotW);
    attachTooltip(
      g.append("rect")
        .attr("x", hitX1 - 4).attr("y", cy - rowH / 2)
        .attr("width", Math.max(hitX2 - hitX1 + 8, 20)).attr("height", rowH)
        .attr("fill", "transparent"),
      () => `<b>After: ${escapeHTML(r.addedLabel)}</b> (k = ${r.k})<br>` +
            `RE = ${fmtEst(r.re_disp)}&nbsp; ` +
            `${options.ciLabel ?? "95% CI"} ${fmtInterval(r.lo_disp, r.hi_disp)}<br>` +
            `τ² = ${fmtEst(r.tau2)}&nbsp; ` +
            `I² = ${fmtPct(r.I2)}`
    );
  });

  // X axis
  const axisG = g.append("g")
    .attr("transform", `translate(0,${pk * rowH + 6})`)
    .call(effectAxis(d3.axisBottom, xScale, profile, { count: 8 }));
  styleAxis(axisG, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // X axis label
  placeIntervalAxisTitle(svg.append("text")
    .attr("y", totalH - 6)
    .attr("text-anchor", "middle")
    .style("font-size", FONT_SIZE.axisLabel).attr("fill", T.fgMuted), svg, margin.left + plotW / 2, profile, T);

  return { totalPages };
}

// ================= CUMULATIVE FUNNEL PLOT =================
//
// drawCumulativeFunnel(cumulativeStudies, cumResults, profile, stepIdx)
//
// cumulativeStudies — the full sorted study array (all k, same order as cumResults)
// cumResults        — array from cumulativeMeta(): { k, addedLabel, RE, … }
// profile           — effect-type profile with .label, .transform, .isLog
// stepIdx           — 0-based index; which step to render (0 = first study only,
//                     k-1 = all studies)
//
// Design
// ------
//   Axes are fixed globally (computed from all k studies) so the view is
//   stable as the slider advances — the funnel triangle moves but never rescales.
//
//   x: effectDomain() of all studies and of the funnels of all steps.
//   y: SE from seMax_global (bottom) to 0 (top, inverted).
//
//   Funnel arms: RE of this step ± 1.96 × seMax_global, same as drawFunnel.
//   RE line:     vertical dashed line at cumResults[stepIdx].RE.
//   Dots:        studies 0..stepIdx-1 in standard grey; study stepIdx in accent.
//   Annotation:  "k = n / total · added: label" in top-right corner.
//
// No Egger line is drawn (per-step Egger is unreliable for small k and the
// purpose here is visual inspection of the evolving dot pattern).
export function drawCumulativeFunnel(cumulativeStudies, cumResults, profile, stepIdx, options = {}) {
  profile = profile || { transform: x => x };
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#cumulativeFunnelPlot", "Cumulative funnel plot", T);

  if (!cumulativeStudies || cumulativeStudies.length === 0 || !cumResults) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 420); return; }

  const k     = cumulativeStudies.length;
  const step  = Math.max(0, Math.min(stepIdx, k - 1));
  const cur   = cumResults[step];

  // ---- Layout — identical to drawFunnel ----
  const margin = { top: 44, right: 20, bottom: 52, left: 60 };
  const W = 500, H = 420;
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;
  setSvgSize(svg, W, H);

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  // ---- Global axes (all studies, fixed regardless of step) ----
  const seMax  = d3.max(cumulativeStudies, d => d.se);
  const x = d3.scaleLinear()
    .domain(cutDomain(effectDomain([...cumulativeStudies.map(d => d.yi), ...cumResults.flatMap(r => [r.RE - 2.2 * seMax, r.RE + 2.2 * seMax])], { pad: 0.08, reference: hasReference(profile) }),
      profile, [...cumulativeStudies.map(d => d.yi), ...cumResults.map(r => r.RE)]))
    .range([margin.left, W - margin.right]);

  const y = d3.scaleLinear()
    .domain([seMax, 0])
    .range([H - margin.bottom, margin.top]);

  const fgColor   = T.fgMuted;
  const borderClr = T.border;

  // ---- Funnel triangle and pooled line of this step (global seMax) ----
  if (isFinite(cur.RE)) {
    svg.append("defs").append("clipPath").attr("id", "cumulative-funnel-clip").append("rect")
      .attr("x", margin.left).attr("y", margin.top).attr("width", iW).attr("height", iH);
    funnelDrawArms(svg, x, y, seMax, cur.RE, borderClr, "cumulative-funnel-clip");
    funnelDrawPooledLine(svg, x, y, seMax, cur.RE, T);
  }

  // ---- Study dots ----
  // Previous studies (0 .. step-1): standard grey
  // Current step's study (step):    accent highlight
  const prevStudies = cumulativeStudies.slice(0, step);
  const newStudy    = cumulativeStudies[step];

  attachTooltip(
    svg.selectAll(".dot-prev")
      .data(prevStudies).enter().append("circle")
      .attr("class", "dot-prev")
      .attr("cx", d => x(d.yi))
      .attr("cy", d => y(d.se))
      .attr("r", 4)
      .attr("fill",   T.bgSurfaceHover)
      .attr("stroke", T.fgSubtle),
    d => `<b>${escapeHTML(d.label ?? "")}</b><br>yi = ${fmtEst(d.yi)}&nbsp; SE = ${fmtEst(d.se)}`
  );

  if (newStudy) {
    attachTooltip(
      svg.append("circle").datum(newStudy)
        .attr("cx", x(newStudy.yi))
        .attr("cy", y(newStudy.se))
        .attr("r", 5)
        .attr("fill",         T.accentLight)
        .attr("stroke",       T.accent)
        .attr("stroke-width", 1.5),
      d => `<b>${escapeHTML(d.label ?? "")}</b> ← added at this step<br>yi = ${fmtEst(d.yi)}&nbsp; SE = ${fmtEst(d.se)}`
    );
  }

  // ---- Title and step (centred above the plot) ----
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 16)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text("Cumulative funnel plot");
  const stepText = `k = ${step + 1} / ${k}\u2003added: `;
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 32)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.tickLabel)
    .text(stepText + fitText(cur.addedLabel, iW - textWidth(stepText, 10, { family: T.fontFamily }), 10, { family: T.fontFamily }));

  // ---- RE estimate annotation (right of RE line, near top) ----
  if (isFinite(cur.RE)) {
    const reDisp = profile.transform(cur.RE);
    if (isFinite(reDisp)) {
      svg.append("text")
        .attr("x", x(cur.RE) + 4)
        .attr("y", y(0) + 12)
        .attr("fill", T.accentText)
        .style("font-size", FONT_SIZE.annot)
        .text(fmtEst(reDisp));
    }
  }

  // ---- Axes ----
  funnelDrawAxesAndLabels(svg, x, y, margin, H, iW, iH, profile, borderClr, fgColor);
}

// ================= P-CURVE PLOT =================
// drawPCurve(result)
//
// Bar chart of observed p-value proportions across five bins (.00–.01 … .04–.05),
// with two reference lines:
//   · H₀ (no effect)  — dashed horizontal at 20%   (var(--fg-subtle))
//   · 33%-power curve — polyline of expected proportions (var(--color-warning))
//
// A legend identifies the two reference lines.
//
// Parameters:
//   result — object returned by pCurve() in analysis.js
export function drawPCurve(result, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#pCurvePlot", "p-curve plot", T);

  if (!result || result.k === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 380, "No significant p-values"); return; }

  const { bins, expected0, expected33 } = result;

  const legend = [[
    { text: "Expected (H₀, no effect)", line: { stroke: T.fgSubtle, width: 1.5, dash: "5,3" } },
    { text: "Expected (33% power)", line: { stroke: T.colorWarning, width: 2, dash: "4,2" }, symbol: { index: 0, fill: T.colorWarning, opacity: 1 } },
  ]];
  const margin = { top: legendTop(legend) + 4, right: 24, bottom: 62, left: 56 };
  const W = +svg.attr("width")  || 500;
  const H = +svg.attr("height") || 380;
  setSvgSize(svg, W, H);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- Scales ----
  // x: band scale for the 5 bins
  const binLabels = bins.map(b => `${fmt(b.lo, 2)}–${fmt(b.hi, 2)}`);
  const x = d3.scaleBand()
    .domain(binLabels)
    .range([0, iW])
    .padding(0.25);

  // y: proportion 0–1, ceiling at max(observed, expected33, 0.25) for headroom
  const yMax = Math.max(
    d3.max(bins, d => d.prop),
    d3.max(expected33),
    0.25
  ) * 1.15;
  const y = d3.scaleLinear().domain([0, yMax]).range([iH, 0]);

  // ---- Gridlines ----
  g.append("g")
    .attr("class", "grid")
    .call(
      d3.axisLeft(y)
        .ticks(5)
        .tickSize(-iW)
        .tickFormat("")
    )
    .selectAll("line")
    .attr("stroke", T.borderGrid)
    .attr("stroke-dasharray", "2,3");
  g.select(".grid .domain").remove();

  // ---- Bars (observed proportions) ----
  g.selectAll(".pcurve-bar")
    .data(bins)
    .enter().append("rect")
    .attr("class", "pcurve-bar")
    .attr("x",      (_, i) => x(binLabels[i]))
    .attr("y",      d => y(d.prop))
    .attr("width",  x.bandwidth())
    .attr("height", d => iH - y(d.prop))
    .attr("fill",   T.accent)
    .attr("opacity", 0.8);

  // ---- Number of studies in each bin, below the axis: above the bar the 33% curve could cover it ----
  g.selectAll(".pcurve-count")
    .data(bins)
    .enter().append("text")
    .attr("class", "pcurve-count")
    .attr("x", (_, i) => x(binLabels[i]) + x.bandwidth() / 2)
    .attr("y", iH + 32)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.tickLabel)
    .text(d => `n = ${d.count}`);

  // ---- H₀ reference line (20%, dashed) ----
  g.append("line")
    .attr("x1", 0).attr("x2", iW)
    .attr("y1", y(expected0)).attr("y2", y(expected0))
    .attr("stroke", T.fgSubtle)
    .attr("stroke-width", 1.5)
    .attr("stroke-dasharray", "5,3");

  // ---- 33%-power reference line (polyline through bin midpoints) ----
  const linePoints = bins.map((_, i) => [
    x(binLabels[i]) + x.bandwidth() / 2,
    y(expected33[i]),
  ]);
  g.append("polyline")
    .attr("points", linePoints.map(p => p.join(",")).join(" "))
    .attr("fill", "none")
    .attr("stroke", T.colorWarning)
    .attr("stroke-width", 2)
    .attr("stroke-dasharray", "4,2");
  // Circle markers at each bin midpoint
  g.selectAll(".pcurve-33-dot")
    .data(expected33)
    .enter().append("circle")
    .attr("class", "pcurve-33-dot")
    .attr("cx", (_, i) => x(binLabels[i]) + x.bandwidth() / 2)
    .attr("cy", d => y(d))
    .attr("r", 3)
    .attr("fill", T.colorWarning);

  // ---- Axes ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(d3.axisBottom(x));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.axisLabel);

  const axisY = g.append("g")
    .call(
      d3.axisLeft(y)
        .ticks(5)
        .tickFormat(d => `${Math.round(d * 100)}%`)
    );
  styleAxis(axisY, T.border, T.fgMuted);

  // ---- Axis labels ----
  svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", H - 6)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("p-value");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2))
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Proportion of studies");

  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`p-curve — k = ${result.k}`);
}

// ================= P-UNIFORM COMPARISON PLOT =================
// drawPUniform(result, m, profile)
//
// Side-by-side horizontal CI comparison of the RE estimate and the
// bias-corrected p-uniform estimate, sharing a common x-axis in the
// transformed effect scale.  Immediately shows how much the bias
// correction shifts the estimate and whether the CIs overlap.
//
// Layout: two labelled rows (RE / P-uniform), each with a CI line
// and a point-estimate marker (diamond for RE, circle for p-uniform).
// A vertical dashed reference line is drawn at x = 0 (null effect), if it is on the axis (see effectDomain()).
//
// Parameters:
//   result  — object returned by pUniform() in analysis.js (estimate has the sign of yi)
//   m       — meta() result, used for RE estimate and CI
//   profile — effect profile (provides .transform and .label)
export function drawPUniform(result, m, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#pUniformPlot", "p-uniform plot", T);

  if (!result || result.k === 0 || !isFinite(result.estimate)) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 170, "No significant p-values"); return; }

  profile = profile || { transform: x => x, label: "Effect" };

  // ---- Layout ----
  const margin = { top: 34, right: 24, bottom: 44, left: 100 };
  const W = +svg.attr("width")  || 500;
  const H = +svg.attr("height") || 170;
  setSvgSize(svg, W, H);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- Data rows ----
  // Stored in the internal (untransformed) scale; profile.transform is applied
  // only at the tick-formatter stage so the x scale stays linear and symmetric.
  const rows = [
    {
      label:    "RE",
      estimate: m.RE,
      lo:       m.ciLow,
      hi:       m.ciHigh,
      color:    T.accent,
      shape:    "diamond",
    },
    {
      label:    "P-uniform",
      estimate: result.estimate,
      lo:       result.ciLow,
      hi:       result.ciHigh,
      color:    T.colorInfo,
      shape:    "circle",
    },
  ].filter(r => isFinite(r.estimate) && !isNaN(r.lo) && !isNaN(r.hi))
    .map(r => { const [lo, hi] = endsOf(profile, r.estimate, r.lo, r.hi); return { ...r, lo, hi }; });

  if (rows.length === 0) return;

  // ---- X scale (internal units) ----
  const x = d3.scaleLinear().domain(cutDomain(effectDomain(rows.flatMap(r => [r.lo, r.estimate, r.hi]), { pad: 0.15, reference: hasReference(profile) }),
    profile, rows.map(r => r.estimate))).range([0, iW]);

  // ---- Y positions — one per row, evenly spaced ----
  const rowH  = iH / rows.length;
  const rowMid = (i) => rowH * i + rowH / 2;

  // ---- Reference line at x = 0 ----
  if (showsReference(x, profile)) g.append("line")
    .attr("x1", x(0)).attr("x2", x(0))
    .attr("y1", 0).attr("y2", iH)
    .attr("stroke", T.border)
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3");

  // ---- CI lines and markers ----
  rows.forEach((row, i) => {
    const cy = rowMid(i);

    // CI line with end ticks
    const TICK = 5;
    g.append("line")
      .attr("x1", atLimit(x, row.lo)).attr("x2", atLimit(x, row.hi))
      .attr("y1", cy).attr("y2", cy)
      .attr("stroke", row.color).attr("stroke-width", 2);
    drawOpenEnds(g, x, [row.lo, row.hi], cy, row.color);
    [row.lo, row.hi].filter(v => !isBeyond(x, v)).forEach(v => {
      g.append("line")
        .attr("x1", x(v)).attr("x2", x(v))
        .attr("y1", cy - TICK).attr("y2", cy + TICK)
        .attr("stroke", row.color).attr("stroke-width", 2);
    });

    // Point estimate marker
    if (row.shape === "diamond") {
      const S = 7;   // half-width of diamond
      const pts = [
        [x(row.estimate), cy - S],
        [x(row.estimate) + S, cy],
        [x(row.estimate), cy + S],
        [x(row.estimate) - S, cy],
      ].map(p => p.join(",")).join(" ");
      g.append("polygon")
        .attr("points", pts)
        .attr("fill", row.color);
    } else {
      g.append("circle")
        .attr("cx", x(row.estimate)).attr("cy", cy)
        .attr("r", 6)
        .attr("fill", row.color);
    }

    // Row label (left margin)
    g.append("text")
      .attr("x", -8).attr("y", cy + 4)
      .attr("text-anchor", "end")
      .attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.axisLabel)
      .text(row.label);
  });

  // ---- X axis ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(effectAxis(d3.axisBottom, x, profile));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- X axis label ----
  placeIntervalAxisTitle(svg.append("text")
    .attr("y", H - 6)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel), svg, margin.left + iW / 2, profile, T);

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`p-uniform — k = ${result.k}`);
}

// ================= ORCHARD PLOT =================
// Precision-weighted jittered dot plot with pooled estimate overlaid.
// Reference: Nakagawa et al. (2021) BMC Biology.
//
// Layout
// ------
//   One horizontal band per group (or a single band if no groups).
//   options.subgroup is the result of subgroupAnalysis(): each group then has its own estimate and CI, and no PI.
//   Studies that are in no estimate of a group (without a group, or imputed) have their own bands, without an estimate.
//   Within each band:
//     • Wide, low-opacity rect  → prediction interval (PI)
//     • Narrower rect           → 95% CI
//     • Diamond                 → RE point estimate
//     • Jittered circles        → individual studies, r ∝ 1/SE
//   Imputed (trim-fill) studies rendered with reduced opacity.
export function drawOrchardPlot(studies, m, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#orchardPlot", "Orchard plot", T);

  if (!studies || studies.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 520, +svg.attr("height") || 340); return; }

  profile = profile || { transform: x => x, label: "Effect" };

  // ---- Group layout (computed before margin so left can scale to label width) ----
  const subgroup  = options.subgroup;
  const hasGroups = subgroup?.G > 1;
  const allGroups = hasGroups ? groupNames(studies).filter(g => subgroup.groups[g]) : [];
  const inGroup   = (s, name) => !s.filled && groupOf(s) === name;
  // Estimate and interval in a band; one study is not pooled
  const bands = hasGroups
    ? [...allGroups.map(name => {
        const r = subgroup.groups[name];
        return { name, studies: studies.filter(s => inGroup(s, name)), ...(r.k > 1 ? { est: r.y, ciLow: r.ci.lb, ciHigh: r.ci.ub } : {}) };
      }), ...[{ name: NO_GROUP, studies: studies.filter(s => inGroup(s, "")), muted: true },
          { name: "imputed", studies: studies.filter(s => s.filled), muted: true }].filter(b => b.studies.length)]
    : [{ name: "All studies", studies, est: pooledOf(m), ciLow: m.ciLow, ciHigh: m.ciHigh, piLow: m.predLow, piHigh: m.predHigh }];

  // Left margin for the names of the groups; the plot itself keeps a width of 350 and each band a height of 44
  const margin = { top: 44, right: 20, bottom: 48, left: hasGroups ? nameColumn(bands.map(b => b.name), 11, T) : 30 };
  const W = Math.max(520, margin.left + 350 + margin.right);
  const H = Math.max(340, margin.top + bands.length * 44 + margin.bottom);
  setSvgSize(svg, W, H);
  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const laneH = iH / bands.length;

  // Scale drawing height with lane — cap higher for single-band layouts where
  // the fixed 80 px cap leaves most of the lane height as dead space.
  const DRAW_CAP = Math.min(laneH, Math.max(80, Math.round(laneH * 0.60)));
  const drawH    = Math.min(laneH, DRAW_CAP);

  // ---- X scale (internal / untransformed) ----
  const allYi = studies.map(s => s.yi).filter(isFinite);
  const refs   = [...bands.flatMap(b => [b.est, b.ciLow, b.ciHigh, b.piLow, b.piHigh]), ...allYi];
  const x = d3.scaleLinear().domain(cutDomain(effectDomain(refs, { pad: 0.12, reference: hasReference(profile) }), profile, [...allYi, ...bands.map(b => b.est)])).range([0, iW]);

  // Size of the circles: by precision, on one scale for all bands
  const precision = s => 1 / Math.max(s.se || Math.sqrt(Math.max(s.vi, 0)), 1e-6);
  const maxInvSE = Math.max(...studies.map(precision)) || 1;
  const R_MIN = 2, R_MAX = 7;

  // ---- Null reference line ----
  if (showsReference(x, profile)) g.append("line")
    .attr("x1", x(0)).attr("x2", x(0))
    .attr("y1", 0).attr("y2", iH)
    .attr("stroke", T.border)
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3");

  // ---- Bands ----
  bands.forEach((band, bi) => {
    const cy      = laneH * bi + laneH / 2;   // lane centre
    const color   = band.muted ? T.fgSubtle : hasGroups ? groupColor(T, bi) : T.accent;     // each band has its name beside it
    const { studies: bStudies, est } = band;
    const [ciLow, ciHigh] = endsOf(profile, est, band.ciLow, band.ciHigh), [piLow, piHigh] = endsOf(profile, est, band.piLow, band.piHigh);

    const jitterRange = drawH * 0.40;

    const invSE = bStudies.map(precision);

    // PI rect (very low opacity)
    if (isFinite(piLow) && isFinite(piHigh)) {
      const piW = Math.max(0, atLimit(x, piHigh) - atLimit(x, piLow));
      drawOpenEnds(g, x, [piLow, piHigh], cy, color);
      if (piW > 0) {
        g.append("rect")
          .attr("x", atLimit(x, piLow))
          .attr("y", cy - drawH * 0.44)
          .attr("width",  piW)
          .attr("height", drawH * 0.88)
          .attr("fill", color)
          .attr("opacity", 0.10)
          .attr("rx", 3);
      }
    }

    // CI rect (moderate opacity)
    if (!isNaN(ciLow) && !isNaN(ciHigh)) {
      drawOpenEnds(g, x, [ciLow, ciHigh], cy, color);
      const ciW = Math.max(0, atLimit(x, ciHigh) - atLimit(x, ciLow));
      if (ciW > 0) {
        g.append("rect")
          .attr("x", atLimit(x, ciLow))
          .attr("y", cy - drawH * 0.20)
          .attr("width",  ciW)
          .attr("height", drawH * 0.40)
          .attr("fill", color)
          .attr("opacity", 0.35)
          .attr("rx", 2);
      }
    }

    // Jittered study circles (spread by index; deterministic)
    bStudies.forEach((s, i) => {
      if (!isFinite(s.yi)) return;
      const n      = bStudies.length;
      const jitter = n > 1 ? (i / (n - 1) - 0.5) * 2 * jitterRange : 0;
      const r      = R_MIN + (R_MAX - R_MIN) * (invSE[i] / maxInvSE);

      attachTooltip(
        g.append("circle").datum(s)
          .attr("cx", x(s.yi))
          .attr("cy", cy + jitter)
          .attr("r",  r)
          .attr("fill", color)
          .attr("fill-opacity", s.filled ? 0.25 : 0.60)
          .attr("stroke", T.bgSurface)
          .attr("stroke-width", 0.8),
        d => {
          const seVal = fmtEst(d.se || Math.sqrt(Math.max(d.vi, 0)));
          const yi_t  = profile.transform(d.yi);
          return `<b>${escapeHTML(d.label)}</b><br>Effect: ${fmtEst(yi_t)}<br>${seName(profile)}: ${seVal}${d.filled ? "<br><i>(imputed)</i>" : ""}`;
        }
      );
    });

    // Diamond at the pooled estimate, over the circles. It is a mark, not an interval: always the same size
    if (isFinite(est)) {
      const S   = Math.min(9, laneH * 0.2);
      const cx  = x(est);
      g.append("polygon")
        .attr("points", [[cx, cy - S],[cx + S, cy],[cx, cy + S],[cx - S, cy]].map(p => p.join(",")).join(" "))
        .attr("fill", color).attr("stroke", T.halo).attr("stroke-width", 1.5);
    }

    // Group label at lane centre (left margin)
    if (hasGroups) setName(g.append("text")
      .attr("x", -8).attr("y", cy + 4)
      .attr("text-anchor", "end")
      .attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.axisLabel).style("font-style", band.muted ? "italic" : null), band.name, margin.left - 10, 11, T);

    // Separator between bands
    if (bi < bands.length - 1) {
      g.append("line")
        .attr("x1", 0).attr("x2", iW)
        .attr("y1", laneH * (bi + 1)).attr("y2", laneH * (bi + 1))
        .attr("stroke", T.borderGrid)
        .attr("stroke-width", 0.5)
        .attr("stroke-dasharray", "3,4");
    }
  });

  // ---- X axis ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(effectAxis(d3.axisBottom, x, profile));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel, T.fontFamily);

  // ---- X axis label ----
  placeIntervalAxisTitle(svg.append("text")
    .attr("y", H - 6)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel), svg, margin.left + iW / 2, profile, T);

  // ---- Heterogeneity annotation ----
  const hetParts = [];
  if (isFinite(m.tau2))          hetParts.push(`τ² = ${fmtEst(m.tau2)}`);
  if (isFinite(m.I2))            hetParts.push(`I² = ${fmtPct(m.I2)}`);
  if (hetParts.length) {
    const ht = svg.append("text")          // under the title, clear of the bands
      .attr("x", margin.left + iW / 2).attr("y", 33)
      .attr("text-anchor", "middle")
      .attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.tickLabel);
    if (hasGroups) ht.append("tspan").text("All studies: ");
    hetParts.forEach((part, pi) => {
      if (pi > 0) ht.append("tspan").text("  ");
      if (part.startsWith("I²")) {
        ht.append("tspan").style("font-style", "italic").text("I");
        ht.append("tspan").text(part.slice(1));
      } else { ht.append("tspan").text(part); }
    });
  }

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`Orchard plot — ${kText(studies)}`);
}

// ================= CATERPILLAR PLOT =================
// One horizontal CI segment per study, sorted by effect size (descending).
// Purely study-level — no pooled diamond.  Vertical reference lines mark the
// null value (dashed) and the RE pooled estimate (solid).
//
// SVG height is set dynamically (16 px per study on the page).
export function drawCaterpillarPlot(studies, m, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const crit = normalQuantile(1 - (options.alpha ?? 0.05) / 2);
  const svg = initSvg("#caterpillarPlot", "Caterpillar plot", T);

  if (!studies || studies.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 520, +svg.attr("height") || 300); return; }

  profile = profile || { transform: x => x, label: "Effect" };

  // ---- Sorted study list (descending yi so largest effect is at top) ----
  const sorted = studies
    .filter(s => isFinite(s.yi) && isFinite(s.vi))
    .slice()
    .sort((a, b) => b.yi - a.yi);

  const k = sorted.length;
  if (k === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 520, +svg.attr("height") || 300, "No valid studies", T); return; }

  // ---- Pagination ----
  const { page, totalPages, items: pageStudies } = paginate(sorted, options);
  const pk = pageStudies.length;

  const ROW_H   = 16;
  // Left margin for the names of the studies; the plot itself keeps a width of 340
  const leftMargin = nameColumn(sorted.map(s => s.label ?? ""), 10, T, { min: 50 });
  const W          = Math.max(520, leftMargin + 340 + 20);

  // ---- Groups: a colour or, in black and white, a marker and a dash pattern ----
  const allGroups = groupNames(studies);   // in dataset order, for the same colours as in the other plots
  const hasGroups = allGroups.length > 1;
  const groupDash = i => T.useBwShapes && i >= 0 ? BW_DASHES[i % BW_DASHES.length] : "none";
  const legend = groupLegendRows(hasGroups ? groupLegend(allGroups, T, studies.some(s => !s.filled && !groupOf(s)))
    .map((item, i) => ({ ...item, line: { stroke: item.text === NO_GROUP && i === allGroups.length ? T.fgSubtle : groupColor(T, i), width: 1.4, dash: groupDash(i < allGroups.length ? i : -1) } })) : [], W - 40);
  const margin = { top: 40 + legend.length * LEGEND_ROW_H, right: 20, bottom: 40, left: leftMargin };
  const pooled  = pooledOf(m);

  // Height fitted to the studies on this page (no cap needed with pagination)
  const H = margin.top + pk * ROW_H + margin.bottom;
  setSvgSize(svg, W, H);
  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- X scale — domain from ALL sorted studies for stability across pages ----
  // Individual study CI: yi ± crit * se  (always normal, per forest plot convention)
  const allCiLows  = sorted.map(s => s.yi - crit * (s.se || Math.sqrt(s.vi)));
  const allCiHighs = sorted.map(s => s.yi + crit * (s.se || Math.sqrt(s.vi)));
  const x = d3.scaleLinear().domain(cutDomain(effectDomain([...allCiLows, ...allCiHighs, pooled], { pad: 0.08, reference: hasReference(profile) }), profile, [...sorted.map(s => s.yi), pooled])).range([0, iW]);

  // ---- Null reference line (dashed) ----
  if (showsReference(x, profile)) g.append("line")
    .attr("x1", x(0)).attr("x2", x(0))
    .attr("y1", 0).attr("y2", iH)
    .attr("stroke", T.border)
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3");

  // ---- Pooled line (solid, muted) ----
  if (isFinite(pooled)) {
    g.append("line")
      .attr("x1", x(pooled)).attr("x2", x(pooled))
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.accent)
      .attr("stroke-width", 1.2)
      .attr("stroke-opacity", 0.55);
  }

  // ---- Study rows (current page only) ----
  pageStudies.forEach((s, i) => {
    const cy    = i * ROW_H + ROW_H / 2;
    const lo    = s.yi - crit * (s.se || Math.sqrt(s.vi));
    const hi    = s.yi + crit * (s.se || Math.sqrt(s.vi));
    const gi    = hasGroups && groupOf(s) ? allGroups.indexOf(groupOf(s)) : -1;
    const color = gi >= 0 ? groupColor(T, gi) : T.fgSubtle;
    const symbol = hasGroups ? groupSymbol(T, gi) : { index: 0, fill: color, stroke: color };

    // CI line
    const ciDash = groupDash(gi);
    const ends = endsOf(profile, s.yi, lo, hi);
    drawOpenEnds(g, x, ends, cy, color);
    g.append("line")
      .attr("x1", atLimit(x, ends[0])).attr("x2", atLimit(x, ends[1]))
      .attr("y1", cy).attr("y2", cy)
      .attr("stroke", color)
      .attr("stroke-width", s.filled ? 1 : 1.4)
      .attr("stroke-opacity", s.filled ? 0.45 : 0.80)
      .attr("stroke-dasharray", ciDash === "none" ? null : ciDash);

    // CI end ticks
    ends.filter(v => !isBeyond(x, v)).forEach(v => {
      g.append("line")
        .attr("x1", x(v)).attr("x2", x(v))
        .attr("y1", cy - 3).attr("y2", cy + 3)
        .attr("stroke", color)
        .attr("stroke-width", s.filled ? 1 : 1.4)
        .attr("stroke-opacity", s.filled ? 0.45 : 0.80);
    });

    // Point estimate: a circle, or the marker of the group
    const tip = `<b>${escapeHTML(s.label)}</b><br>Effect: ${fmtEst(profile.transform(s.yi))} ${fmtInterval(profile.transform(lo), profile.transform(hi))}`
      + `<br>${seName(profile)}: ${fmtEst(s.se || Math.sqrt(s.vi))}${s.filled ? "<br><i>(imputed)</i>" : ""}`;
    const mark = symbol.index
      ? g.append("path").attr("transform", `translate(${x(s.yi)},${cy})`).attr("d", bwSymbolPath(symbol.index, s.filled ? 24 : 40))
      : g.append("circle").attr("cx", x(s.yi)).attr("cy", cy).attr("r", s.filled ? 2.5 : 3.2);
    attachTooltip(mark, () => tip)
      .attr("fill", symbol.fill)
      .attr("fill-opacity", s.filled ? 0.40 : 1)
      .attr("stroke", symbol.fill === T.bg ? symbol.stroke : null);

    // Study label (left margin)
    setName(g.append("text")
      .attr("x", -8).attr("y", cy + 4)
      .attr("text-anchor", "end")
      .attr("fill", s.filled ? T.fgMuted : T.fg)
      .style("font-size", FONT_SIZE.tickLabel), s.label ?? "", margin.left - 10, 10, T);
  });

  // ---- X axis ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(effectAxis(d3.axisBottom, x, profile));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- X axis label ----
  placeIntervalAxisTitle(svg.append("text")
    .attr("y", H - 4)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel), svg, margin.left + iW / 2, profile, T);

  // ---- Heterogeneity + k annotation (top margin, clear of study rows) ----
  const pageNote = totalPages > 1 ? `  ·  page ${page + 1} of ${totalPages}` : "";
  const hetParts = [`${kText(sorted)}${pageNote}`];
  if (isFinite(m.tau2))               hetParts.push(`τ² = ${fmtEst(m.tau2)}`);
  if (isFinite(m.I2))                 hetParts.push(`I² = ${fmtPct(m.I2)}`);
  { const ht = svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", 31)                         // under the title
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.tickLabel);
  hetParts.forEach((part, pi) => {
    if (pi > 0) ht.append("tspan").text("  ");
    if (part.startsWith("I²")) {
      ht.append("tspan").style("font-style", "italic").text("I");
      ht.append("tspan").text(part.slice(1));
    } else { ht.append("tspan").text(part); }
  }); }

  drawLegendRows(svg, legend, W / 2, T, 47);

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 16)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text("Caterpillar plot");

  return { totalPages };
}

// ================= BLUP PLOT =================
// Dual caterpillar: each row shows observed yi (gray) and BLUP (accent)
// connected by a dashed shrinkage line. Vertical dashed null line; solid
// accent line at pooled μ̂_RE. Paginated; SVG height is dynamic.
// result  — blupMeta() return value
// profile — effect profile (transform, label, isTransformedScale)
// options — { page, pageSize }
// Returns { totalPages }.
export function drawBlupPlot(result, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const crit = normalQuantile(1 - (result?.alpha ?? 0.05) / 2);
  const svg = initSvg("#blupPlot", "BLUP forest plot", T);
  if (!result || !result.studies || result.studies.length === 0) {
    drawNoDataPlaceholder(svg, +svg.attr("width") || 560, +svg.attr("height") || 300);
    return { totalPages: 1 };
  }

  profile = profile || { transform: x => x, label: "Effect" };

  // Sort by observed yi descending
  const sorted = result.studies.slice().sort((a, b) => b.yi - a.yi);

  const { totalPages, items: pageStudies } = paginate(sorted, options);
  const pk = pageStudies.length;

  const ROW_H = 18;

  // Accessible description
  { const tau2Str = isFinite(result.tau2) ? `τ² = ${fmtEst(result.tau2)}` : null;
    svg.append("desc").text([`k = ${result.k} studies`, tau2Str].filter(Boolean).join("; ")); }

  const legend = [[
    { text: "Observed", line: { stroke: T.fgSubtle, width: 1.5 }, symbol: { index: 0, fill: T.fgSubtle } },
    { text: "BLUP (shrunken)", line: { stroke: T.accent, width: 2 }, symbol: { index: 0, fill: T.accent, opacity: 1 } },
  ]];
  // Left margin for the names of the studies; the plot itself keeps a width of 360
  const margin = { top: legendTop(legend), right: 24, bottom: 46, left: nameColumn(sorted.map(s => s.label ?? ""), 10, T) };
  const W = Math.max(560, margin.left + 360 + margin.right);

  const H = margin.top + pk * ROW_H + margin.bottom;
  setSvgSize(svg, W, H);
  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // X scale — covers observed CIs and BLUP CIs for all studies
  const allVals = sorted.flatMap(s => [
    s.yi - crit * s.se_obs,
    s.yi + crit * s.se_obs,
    s.ci_lb,
    s.ci_ub,
    result.mu,
  ]);
  const x = d3.scaleLinear().domain(cutDomain(effectDomain(allVals, { reference: hasReference(profile) }), profile, [...sorted.flatMap(s => [s.yi, s.blup]), result.mu])).range([0, iW]);

  // Null reference line
  if (showsReference(x, profile)) g.append("line")
    .attr("x1", x(0)).attr("x2", x(0))
    .attr("y1", 0).attr("y2", iH)
    .attr("stroke", T.border)
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "4,3");

  // Pooled RE line
  if (isFinite(result.mu)) {
    g.append("line")
      .attr("x1", x(result.mu)).attr("x2", x(result.mu))
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.accent)
      .attr("stroke-width", 1.2)
      .attr("stroke-opacity", 0.55);
  }

  // Study rows
  pageStudies.forEach((s, i) => {
    const cy = i * ROW_H + ROW_H / 2;

    // Observed CI (gray)
    const [obsLow, obsHigh] = endsOf(profile, s.yi, s.yi - crit * s.se_obs, s.yi + crit * s.se_obs);
    if (isFinite(obsLow) && isFinite(obsHigh)) {
      g.append("line")
        .attr("x1", atLimit(x, obsLow)).attr("x2", atLimit(x, obsHigh))
        .attr("y1", cy).attr("y2", cy)
        .attr("stroke", T.fgSubtle)
        .attr("stroke-width", 1.5)
        .attr("opacity", 0.55);
      drawOpenEnds(g, x, [obsLow, obsHigh], cy, T.fgSubtle);
      g.append("circle")
        .attr("cx", x(s.yi)).attr("cy", cy).attr("r", 3)
        .attr("fill", T.fgSubtle).attr("opacity", 0.7);
    }

    // Shrinkage connector (dashed, muted)
    if (isFinite(s.blup) && isFinite(s.yi)) {
      g.append("line")
        .attr("x1", x(s.yi)).attr("x2", x(s.blup))
        .attr("y1", cy).attr("y2", cy)
        .attr("stroke", T.fgMuted)
        .attr("stroke-width", 0.8)
        .attr("stroke-dasharray", "2,2")
        .attr("opacity", 0.5);
    }

    // BLUP CI (accent)
    if (isFinite(s.ci_lb) && isFinite(s.ci_ub)) {
      const ends = endsOf(profile, s.blup, s.ci_lb, s.ci_ub);
      g.append("line")
        .attr("x1", atLimit(x, ends[0])).attr("x2", atLimit(x, ends[1]))
        .attr("y1", cy).attr("y2", cy)
        .attr("stroke", T.accent).attr("stroke-width", 2);
      drawOpenEnds(g, x, ends, cy, T.accent);
      // End-tick caps
      ends.filter(v => !isBeyond(x, v)).forEach(v => {
        g.append("line")
          .attr("x1", x(v)).attr("x2", x(v))
          .attr("y1", cy - 3).attr("y2", cy + 3)
          .attr("stroke", T.accent).attr("stroke-width", 1.5);
      });
    }

    // BLUP point (with tooltip)
    if (isFinite(s.blup)) {
      attachTooltip(
        g.append("circle").datum(s)
          .attr("cx", x(s.blup)).attr("cy", cy).attr("r", 4)
          .attr("fill", T.accent)
          .attr("stroke", T.bgSurface).attr("stroke-width", 1),
        d => {
          const effDisplay = profile.transform(d.blup);
          const obsDisplay = profile.transform(d.yi);
          return `<b>${escapeHTML(d.label)}</b>` +
            `<br>Observed: ${fmtEst(obsDisplay)}` +
            `<br>BLUP: ${fmtEst(effDisplay)}` +
            `<br>Random effect (û): ${fmtEst(d.ranef)}` +
            `<br>Shrinkage (λ): ${fmtPct(d.lambda * 100)}`;
        }
      );
    }

    // Study label
    setName(g.append("text")
      .attr("x", -6).attr("y", cy + 4)
      .attr("text-anchor", "end")
      .attr("fill", T.fgMuted).style("font-size", FONT_SIZE.tickLabel), s.label ?? "", margin.left - 8, 10, T);
  });

  // X axis
  const xAxisG = g.append("g").attr("transform", `translate(0,${iH})`).call(effectAxis(d3.axisBottom, x, profile));
  styleAxis(xAxisG, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // Axis label
  placeIntervalAxisTitle(svg.append("text")
    .attr("y", H - 8)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.axisLabel), svg, margin.left + iW / 2, profile, T);

  // Title and legend
  const tau2Str = `τ² = ${fmtEst(result.tau2)}`;
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 16)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`BLUPs — k = ${result.k}, ${tau2Str}`);
  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  return { totalPages };
}

// ================= BAUJAT PLOT =================
// Diagnostic scatter plot: x = each study's contribution to Cochran's Q,
// y = each study's influence on the FE pooled estimate.
// Dashed quadrant guides are drawn at the mean x and mean y across studies.
// Studies in the top-right quadrant are both highly heterogeneous AND highly
// influential — the primary targets for sensitivity investigation.
// Reference: Baujat et al. (2002) Statistics in Medicine 21:2442–2456.
export function drawBaujatPlot(result, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#baujatPlot", "Baujat plot", T);

  if (!result || result.k < 2) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 420, result?.k === 1 ? "Need ≥ 2 studies" : "No data"); return; }

  profile = profile || { transform: x => x, label: "Effect" };

  const allGroups = groupNames(result.points);
  const hasGroups = allGroups.length > 1;
  const muFE_t = profile.transform(result.muFE);
  const W = 500, legend = [
    [{ text: `Q = ${fmt(result.Q)}` }, ...(isFinite(muFE_t) ? [{ text: `FE = ${fmtEst(muFE_t)}` }] : [])],
    ...(hasGroups ? groupLegendRows(groupLegend(allGroups, T, result.points.some(p => !groupOf(p))), W - 40) : []),
  ];
  const H = 420 + (legend.length - 1) * LEGEND_ROW_H;                     // the plot keeps its size: the legend is above it
  setSvgSize(svg, W, H);
  const margin = { top: legendTop(legend), right: 24, bottom: 58, left: 62 };
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const { points } = result;

  // ---- Scales: both axes start at 0 (all values are non-negative) ----
  const xMax = Math.max(...points.map(p => p.x))         * 1.15 || 1;
  const yMax = Math.max(...points.map(p => p.influence)) * 1.15 || 1;
  const x = d3.scaleLinear().domain([0, xMax]).range([0, iW]);
  const y = d3.scaleLinear().domain([0, yMax]).range([iH, 0]);

  const symbolOf = p => hasGroups ? groupSymbol(T, allGroups.indexOf(groupOf(p))) : { index: 0, fill: T.accent, stroke: T.bgSurface };

  // ---- Quadrant guide lines at mean x and mean y ----
  const meanX = points.reduce((s, p) => s + p.x,         0) / points.length;
  const meanY = points.reduce((s, p) => s + p.influence, 0) / points.length;

  [{ val: meanX, axis: "x" }, { val: meanY, axis: "y" }].forEach(({ val, axis }) => {
    const x1 = axis === "x" ? x(val) : 0;
    const x2 = axis === "x" ? x(val) : iW;
    const y1 = axis === "y" ? y(val) : 0;
    const y2 = axis === "y" ? y(val) : iH;
    g.append("line")
      .attr("x1", x1).attr("x2", x2)
      .attr("y1", y1).attr("y2", y2)
      .attr("stroke", T.border)
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "5,3");
  });

  // ---- Points and labels ----
  const labels = [];

  points.forEach(p => {
    const cx = x(p.x);
    const cy = y(p.influence);
    const symbol = symbolOf(p);
    const dot = symbol.index
      ? g.append("path").datum(p).attr("transform", `translate(${cx},${cy})`).attr("d", bwSymbolPath(symbol.index, 64))
      : g.append("circle").datum(p).attr("cx", cx).attr("cy", cy).attr("r", 5);
    attachTooltip(
      dot
        .attr("fill", symbol.fill)
        .attr("fill-opacity", 0.75)
        .attr("stroke", symbol.stroke)
        .attr("stroke-width", 1),
      d => {
        const yi_t = profile.transform(d.yi);
        return `<b>${escapeHTML(d.label)}</b>` +
          `<br>Q contribution: ${fmt(d.x)}` +
          `<br>Influence: ${fmt(d.influence)}` +
          `<br>Effect (${profile.label}): ${fmtEst(yi_t)}`;
      }
    );
    labels.push({ x: cx, y: cy, r: 5, text: p.label ?? "", rank: p.x / xMax + p.influence / yMax });
  });
  drawPointLabels(g, labels, { width: iW, height: iH }, T);

  // ---- Axes ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(tickLabel));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  const axisY = g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat(tickLabel));
  styleAxis(axisY, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- Axis labels ----
  svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", H - 8)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Contribution to Cochran's Q");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2))
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Influence on pooled estimate");

  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`Baujat plot — k = ${result.k}`);
}

// ── drawLabbe ────────────────────────────────────────────────────────────────
// L'Abbé plot for binary outcomes (OR, RR, RD).
// X axis: control event rate   c/(c+d)
// Y axis: treatment event rate a/(a+b)
// Bubble radius ∝ √N.  Reference diagonal y = x (no effect). Both axes end at the same rate.
// Pooled-estimate curve drawn for the RE estimate:
//   OR  →  y = (OR·x) / (1 − x + OR·x)
//   RR  →  y = RR·x   (capped at 1)
//   RD  →  y = x + RD (capped at [0,1])
// studies  — array of study objects with raw a, b, c, d and yi/vi
// m        — meta() result (for pooled RE estimate)
// profile  — effect profile (for transform())
// type     — "OR" | "RR" | "RD"
export function drawLabbe(studies, m, profile, options = {}) {
  const type = options.type ?? "OR";
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#labbePlot", "L'Abbé plot", T);
  if (!studies || studies.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 420); return; }

  // Only meaningful for studies with a/b/c/d cell counts.
  const pts = studies
    .filter(s => isFinite(s.a) && isFinite(s.b) && isFinite(s.c) && isFinite(s.d)
                 && (s.a + s.b) > 0 && (s.c + s.d) > 0)
    .map(s => ({
      label: s.label,
      group: groupOf(s),
      px: s.c / (s.c + s.d),            // control rate
      py: s.a / (s.a + s.b),            // treatment rate
      N:  s.a + s.b + s.c + s.d,
      yi: s.yi,
      vi: s.vi,
    }));

  if (pts.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 420, "No studies with 2×2 data", T); return; }

  const allGroups = groupNames(pts);
  const hasGroups = allGroups.length > 1;
  const noEffectLine = { stroke: T.fgMuted, width: 1, dash: "4,3" }, pooledLine = { stroke: T.accent, width: 1.5, dash: null };
  const reMu = m && isFinite(pooledOf(m)) ? pooledOf(m) : null;
  const reShown = reMu !== null && profile ? profile.transform(reMu) : NaN;
  const W = 500, legend = [
    [...(isFinite(reShown) ? [{ text: `${m.isMH ? "MH" : m.isPeto ? "Peto" : m.isGLMM ? "GLMM" : "RE"} ${type} = ${fmtEst(reShown)}`, line: pooledLine }] : []),
     { text: "no effect", line: noEffectLine }],
    ...(hasGroups ? groupLegendRows(groupLegend(allGroups, T, pts.some(p => !p.group)), W - 40) : []),
  ];
  const H = 420 + (legend.length - 1) * LEGEND_ROW_H;                     // the plot keeps its size: the legend is above it
  setSvgSize(svg, W, H);
  const margin = { top: legendTop(legend), right: 24, bottom: 60, left: 64 };
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Both axes from 0 to the same rate: 100%, or less if all rates are low
  const maxRate = Math.max(...pts.flatMap(p => [p.px, p.py]));
  const top = Math.min(1, maxRate > 0 ? d3.scaleLinear().domain([0, maxRate * 1.1]).nice(5).domain()[1] : 1);
  const x = d3.scaleLinear().domain([0, top]).range([0, iW]);
  const y = d3.scaleLinear().domain([0, top]).range([iH, 0]);
  svg.append("defs").append("clipPath").attr("id", "labbe-clip").append("rect").attr("width", iW).attr("height", iH);

  // Bubble radius proportional to √N, scaled so the largest bubble ≈ 14 px.
  const maxN    = Math.max(...pts.map(p => p.N));
  const rScale  = d3.scaleSqrt().domain([0, maxN]).range([0, 14]);

  // ---- Reference diagonal: y = x (no treatment effect) ----
  g.append("line")
    .attr("x1", x(0)).attr("y1", y(0))
    .attr("x2", x(top)).attr("y2", y(top))
    .attr("stroke", noEffectLine.stroke)
    .attr("stroke-width", noEffectLine.width)
    .attr("stroke-dasharray", noEffectLine.dash);

  // ---- Pooled-estimate curve ----
  if (reMu !== null && profile) {
    const reDisplay = profile.transform(reMu);
    const nCurve = 120;
    const curveData = [];

    if (type === "OR" && isFinite(reDisplay) && reDisplay > 0) {
      const OR = reDisplay;
      for (let i = 0; i <= nCurve; i++) {
        const cx = top * i / nCurve;
        const cy = (OR * cx) / (1 - cx + OR * cx);
        if (isFinite(cy) && cy >= 0 && cy <= 1) curveData.push([cx, cy]);
      }
    } else if (type === "RR" && isFinite(reDisplay) && reDisplay > 0) {
      const RR = reDisplay;
      for (let i = 0; i <= nCurve; i++) {
        const cx = top * i / nCurve;
        const cy = Math.min(RR * cx, 1);
        curveData.push([cx, cy]);
      }
    } else if (type === "RD") {
      const RD = reMu; // RD is already on display scale (no transform)
      for (let i = 0; i <= nCurve; i++) {
        const cx = top * i / nCurve;
        const cy = Math.max(0, Math.min(1, cx + RD));
        curveData.push([cx, cy]);
      }
    }

    if (curveData.length > 1) {
      const line = d3.line()
        .x(d => x(d[0]))
        .y(d => y(d[1]));
      g.append("path")
        .datum(curveData)
        .attr("d", line)
        .attr("fill", "none")
        .attr("stroke", pooledLine.stroke)
        .attr("stroke-width", pooledLine.width)
        .attr("stroke-dasharray", pooledLine.dash)
        .attr("clip-path", "url(#labbe-clip)")
        .attr("opacity", 0.7);
    }
  }

  // ---- Group colours ----
  const symbolOf = p => hasGroups ? groupSymbol(T, allGroups.indexOf(p.group)) : { index: 0, fill: T.accent, stroke: T.bgSurface };

  // ---- Bubbles, the largest first: a small one must not be hidden below it ----
  const labels = [];

  [...pts].sort((a, b) => b.N - a.N).forEach(p => {
    const cx = x(p.px);
    const cy = y(p.py);
    const r  = Math.max(rScale(p.N), 3);
    const symbol = symbolOf(p);
    // Symbol area ≈ π r² for a comparable visual footprint to the bubble radius
    const symSize = Math.PI * r * r;

    const dot = symbol.index
      ? g.append("path").datum(p).attr("transform", `translate(${cx},${cy})`).attr("d", bwSymbolPath(symbol.index, symSize))
      : g.append("circle").datum(p).attr("cx", cx).attr("cy", cy).attr("r", r);
    attachTooltip(
      dot
        .attr("fill", symbol.fill)
        .attr("fill-opacity", 0.65)
        .attr("stroke", symbol.stroke)
        .attr("stroke-width", 1),
      d => {
        const effVal = profile ? profile.transform(d.yi) : d.yi;
        return `<b>${escapeHTML(d.label)}</b>` +
          `<br>Control rate: ${fmtPct(d.px * 100)}` +
          `<br>Treatment rate: ${fmtPct(d.py * 100)}` +
          `<br>N: ${d.N}` +
          (isFinite(effVal) ? `<br>Effect: ${fmtEst(effVal)}` : "");
      }
    );
    labels.push({ x: cx, y: cy, r: r, text: p.label ?? "", rank: p.N });
  });
  drawPointLabels(g, labels, { width: iW, height: iH }, T);

  // ---- Axes ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(v => `${tickLabel(v * 100)}%`));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  const axisY = g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat(v => `${tickLabel(v * 100)}%`));
  styleAxis(axisY, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- Axis labels ----
  svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", H - 10)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Control event rate");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2))
    .attr("y", 15)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Treatment event rate");

  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`L'Abbé plot — k = ${pts.length}`);
}

// ── Risk of bias: marks and legend ───────────────────────────────────────────
// The colours of RoB 2 and ROBINS-I, each with its sign, so that they can also be told apart without colour.
// Rated otherwise, or not at all: "Not rated", a dash.
const ROB_SIGNS = { "Low": "+", "Some concerns": "−", "High": "×", "NI": "?" };
const ROB_NAMES = { "NI": "No information" };
const robName = rating => rating in ROB_SIGNS ? ROB_NAMES[rating] ?? rating : "Not rated";
const robRating = (robData, study, domain) => { const r = robData[study.label ?? study.study ?? ""]?.[domain]; return r in ROB_SIGNS ? r : ""; };

function drawRobMark(svg, cx, cy, rating, T) {
  if (!rating) return svg.append("line")
    .attr("x1", cx - 5).attr("x2", cx + 5).attr("y1", cy).attr("y2", cy)
    .attr("stroke", T.fgMuted).attr("stroke-width", 1.5);
  const mark = svg.append("g").attr("class", "rob-mark");
  mark.append("circle").attr("cx", cx).attr("cy", cy).attr("r", 7.5)
    .attr("fill", ROB_COLORS[rating]).attr("stroke", ROB_BORDERS[rating]).attr("stroke-width", 1);
  mark.append("text").attr("x", cx).attr("y", cy + 4).attr("text-anchor", "middle")
    .attr("fill", getContrastFg(ROB_COLORS[rating]))
    .style("font-size", FONT_SIZE.axisLabel).style("font-weight", "bold").style("pointer-events", "none")
    .text(ROB_SIGNS[rating]);
  return mark;
}

// The marks with their names, centred at y. unrated: some judgements are missing
const robLegendItems = unrated => [...Object.keys(ROB_SIGNS), ...(unrated ? [""] : [])];
const robLegendW = items => items.reduce((w, r) => w + 15 + textWidth(robName(r), 10) + LEGEND_GAP, -LEGEND_GAP);
function drawRobLegend(svg, items, cx, y, T, emptyBar = false) {
  let x = cx - robLegendW(items) / 2;
  for (const rating of items) {
    if (!rating && emptyBar) svg.append("rect").attr("x", x).attr("y", y - 6).attr("width", 12).attr("height", 12).attr("fill", "none").attr("stroke", T.fgMuted).attr("stroke-dasharray", "3,2");
    else drawRobMark(svg, x + 6, y, rating, T);
    svg.append("text").attr("x", x + 17).attr("y", y + 4)
      .attr("fill", T.fgMuted).style("font-size", FONT_SIZE.tickLabel)
      .text(robName(rating));
    x += 15 + textWidth(robName(rating), 10) + LEGEND_GAP;
  }
}

const ROB_TITLE_H = 24;
function drawRobTitle(svg, text, width, T) {
  svg.append("text")
    .attr("x", width / 2).attr("y", 20)
    .attr("text-anchor", "middle")
    .attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(text);
}

// ── drawRoBTrafficLight ──────────────────────────────────────────────────────
// Traffic-light grid: studies (rows) × domains (columns), coloured circles.
// studies  — array of study objects (used for labels)
// domains  — string[]
// robData  — { [studyLabel]: { [domain]: string } }  ("Low"|"Some concerns"|"High"|"NI"|"")
// Paginated: options { pageSize, page }. Returns { totalPages }. Domain names and legend are on every page.
export function drawRoBTrafficLight(studies, domains, robData, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#robTrafficLight", "Risk of bias traffic light", T);
  if (!studies || !domains || domains.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 300); return { totalPages: 1 }; }

  const CELL_W   = 44;
  const CELL_H   = 22;
  const LEGEND_H = 30;

  const k        = studies.length;
  const d        = domains.length;
  const { page, totalPages, items: pageStudies } = paginate(studies, options);
  const title    = n => `Risk of bias — k = ${k}${totalPages > 1 ? ` (page ${n} of ${totalPages})` : ""}`;

  // Widths come from all studies, so that the pages are equally wide
  const LEFT = nameColumn(studies.map(s => s.label ?? s.study ?? ""), 11, T);

  // Room above and at the right for the domain labels, which go up at 45 degrees
  const domainText = domains.map(dom => fitText(dom, 240, 11, { family: T.fontFamily }));
  const slant      = domainText.map(text => textWidth(text, 11, { family: T.fontFamily }) * Math.SQRT1_2 + 8);
  const TOP        = ROB_TITLE_H + Math.max(30, Math.ceil(Math.max(...slant)) + 12);
  const legend     = robLegendItems(studies.some(s => domains.some(dom => !robRating(robData, s, dom))));
  const titleW     = textWidth(title(totalPages), 12, { bold: true, family: T.fontFamily });
  const svgW       = Math.ceil(Math.max(titleW + 20, robLegendW(legend) + 20, LEFT + d * CELL_W + 10, ...slant.map((w, di) => LEFT + (di + 0.5) * CELL_W + w + 6)));
  const rowsH    = pageStudies.length * CELL_H;
  const svgH     = TOP + rowsH + LEGEND_H + 10 + (T.signalColorNote ? 14 : 0);

  setSvgSize(svg, svgW, svgH);

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", svgW).attr("height", svgH).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);
  drawRobTitle(svg, title(page + 1), svgW, T);

  // ── Domain header labels (rotated −45°) ──
  domains.forEach((dom, di) => {
    const cx = LEFT + di * CELL_W + CELL_W / 2;
    setName(svg.append("text")
      .attr("transform", `translate(${cx},${TOP - 4}) rotate(-45)`)
      .attr("text-anchor", "start")
      .attr("fill", T.fg)
      .style("font-size", FONT_SIZE.axisLabel), dom, 240, 11, T);
  });

  // ── Rows ──
  pageStudies.forEach((s, si) => {
    const label = s.label ?? s.study ?? "";
    const cy    = TOP + si * CELL_H + CELL_H / 2;

    // Study label
    setName(svg.append("text")
      .attr("x", LEFT - 6)
      .attr("y", cy + 4)
      .attr("text-anchor", "end")
      .attr("fill", T.fg)
      .style("font-size", FONT_SIZE.axisLabel), label, LEFT - 8, 11, T);

    // Cells
    domains.forEach((dom, di) => {
      const rating = robRating(robData, s, dom);
      const cx     = LEFT + di * CELL_W + CELL_W / 2;
      attachTooltip(drawRobMark(svg, cx, cy, rating, T).datum({ label, dom, rating }),
        d => `<strong>${escapeHTML(d.label)}</strong><br>${escapeHTML(d.dom)}<br>${robName(d.rating)}`);
    });
  });

  // ── Legend ──
  drawRobLegend(svg, legend, svgW / 2, TOP + rowsH + 18, T);

  if (T.signalColorNote) {
    svg.append("text")
      .attr("x", svgW / 2)
      .attr("y", svgH - 4)
      .attr("text-anchor", "middle")
      .attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.annot)
      .text(T.signalColorNote);
  }
  return { totalPages };
}

// ── drawRoBSummary ───────────────────────────────────────────────────────────
// Stacked horizontal bar chart: one bar per domain showing proportion of
// Low / Some concerns / High / NI ratings across all studies.
// studies  — array of study objects (for count)
// domains  — string[]
// robData  — { [studyLabel]: { [domain]: string } }
export function drawRoBSummary(studies, domains, robData, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#robSummary", "Risk of bias summary", T);
  if (!studies || !domains || domains.length === 0) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 300); return; }

  const RATINGS   = ["Low", "Some concerns", "High", "NI"];

  const BAR_H    = 22;
  const BAR_GAP  = 6;
  const TOP      = 20 + ROB_TITLE_H;
  const LEGEND_H = 30;
  const RIGHT    = 20;

  const d     = domains.length;
  const title = `Risk-of-bias summary — k = ${studies.length}`;

  const LEFT   = nameColumn(domains, 11, T);
  const legend = robLegendItems(studies.some(s => domains.some(dom => !robRating(robData, s, dom))));
  const svgW   = Math.ceil(Math.max(LEFT + 320, robLegendW(legend) + 20, textWidth(title, 12, { bold: true, family: T.fontFamily }) + 20));
  const svgH = TOP + d * (BAR_H + BAR_GAP) + LEGEND_H + 10 + (T.signalColorNote ? 14 : 0);

  setSvgSize(svg, svgW, svgH);

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", svgW).attr("height", svgH).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);
  drawRobTitle(svg, title, svgW, T);

  const barW = svgW - LEFT - RIGHT;
  const xScale = d3.scaleLinear().domain([0, 1]).range([0, barW]);

  domains.forEach((dom, di) => {
    const y    = TOP + di * (BAR_H + BAR_GAP);
    const counts = { "Low": 0, "Some concerns": 0, "High": 0, "NI": 0, "": 0 };
    studies.forEach(s => {
      counts[robRating(robData, s, dom)]++;
    });
    const total = studies.length || 1;

    // Domain label
    setName(svg.append("text")
      .attr("x", LEFT - 6).attr("y", y + BAR_H / 2 + 4)
      .attr("text-anchor", "end")
      .attr("fill", T.fg)
      .style("font-size", FONT_SIZE.axisLabel), dom, LEFT - 8, 11, T);

    // Stacked bars, each with its sign and percentage as far as there is room; what is not rated is empty
    let xOffset = 0;
    [...RATINGS, ""].forEach(rating => {
      const prop = counts[rating] / total;
      if (prop === 0) return;
      const w = xScale(prop);
      attachTooltip(
        svg.append("rect").datum({ dom, rating, n: counts[rating], total, pct: Math.round(prop * 100) })
          .attr("x", LEFT + xOffset).attr("y", y)
          .attr("width", w).attr("height", BAR_H)
          .attr("fill", rating ? ROB_COLORS[rating] : "none").attr("pointer-events", "all")
          .attr("stroke", rating ? ROB_BORDERS[rating] : T.fgMuted).attr("stroke-width", rating ? 0.75 : 1)
          .attr("stroke-dasharray", rating ? null : "3,2"),
        d => `<strong>${escapeHTML(d.dom)}</strong><br>${robName(d.rating)}: ${d.n} / ${d.total} (${d.pct}%)`
      );
      // The sign at the start of the bar and not beside the number, where "−" would read as a minus
      const percent = `${Math.round(prop * 100)}%`, percentW = textWidth(percent, 10, { family: T.fontFamily }), sign = ROB_SIGNS[rating];
      const inBar = (text, at, bold) => svg.append("text")
        .attr("x", LEFT + xOffset + at).attr("y", y + BAR_H / 2 + 4)
        .attr("text-anchor", "middle")
        .attr("fill", rating ? getContrastFg(ROB_COLORS[rating]) : T.fgMuted)
        .style("font-size", bold ? FONT_SIZE.title : FONT_SIZE.tickLabel).style("font-weight", bold ? "bold" : null)
        .style("pointer-events", "none")
        .text(text);
      const both = sign && w >= percentW + 26;
      if (both) { inBar(sign, 9, true); inBar(percent, 18 + (w - 22) / 2); }
      else if (w >= percentW + 4) inBar(percent, w / 2);
      else if (sign && w >= 10) inBar(sign, w / 2, true);
      xOffset += w;
    });
  });

  // ── Legend ──
  drawRobLegend(svg, legend, svgW / 2, TOP + d * (BAR_H + BAR_GAP) + 14, T, true);

  if (T.signalColorNote) {
    svg.append("text")
      .attr("x", svgW / 2)
      .attr("y", svgH - 4)
      .attr("text-anchor", "middle")
      .attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.annot)
      .text(T.signalColorNote);
  }
}
// ================= GOSH PLOT =================
// Graphical Display of Study Heterogeneity (Olkin, Dahabreh & Trikalinos, 2012).
// x-axis : I² (0–100 %)
// y-axis : FE pooled estimate on the display scale (profile.transform applied)
// colour : subset size n, Viridis sequential scale (purple=small n, yellow=large n)
//
// Rendering strategy
// ------------------
//   count ≤ SVG_THRESHOLD (5 000) : D3 SVG circles — fully interactive, per-point
//                                   tooltips showing n, I², μ̂.
//   count >  SVG_THRESHOLD        : Raw-pixel ImageData written in O(count) time
//                                   (~50 ms for 1 M subsets), embedded as <image>.
//                                   Alpha compositing gives natural density shading.
//                                   Tooltip shows axis coordinates at the cursor.
//
// Parameters
//   result  — return value of goshCompute() from gosh.js
//   profile — effect-type profile: { transform, label }; defaults to identity
//
// Maximum SVG circle points when rendering for a report (keeps file size small
// and avoids embedding a rasterised PNG inside the exported HTML/SVG).
const GOSH_SVG_REPORT_MAX = 3000;

export function drawGoshPlot(result, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#goshPlot", "GOSH plot", T);
  if (!result || result.error || !result.count) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 400, result?.error || "No data"); return; }

  profile = profile || { transform: x => x, label: "Effect" };

  const { mu: muArr, I2: I2Arr, Q: QArr, n: nArr, count, k, sampled } = result;
  const xAxis     = options.xAxis     || "I2";    // "I2" | "Q" | "n"
  const forReport = options.forReport || false;   // true → SVG circles only (no canvas PNG embed)

  const W = +svg.attr("width")  || 520;
  const H = +svg.attr("height") || 420;
  setSvgSize(svg, W, H);
  const margin = { top: 34, right: 88, bottom: 56, left: 62 };
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- Apply profile transform; find finite range ----
  const muDisplay = new Float64Array(count);
  let muMin = Infinity, muMax = -Infinity;
  for (let i = 0; i < count; i++) {
    const v = profile.transform(muArr[i]);
    muDisplay[i] = isFinite(v) ? v : NaN;
    if (isFinite(v)) {
      if (v < muMin) muMin = v;
      if (v > muMax) muMax = v;
    }
  }
  if (!isFinite(muMin)) return;
  const muPad = (muMax - muMin) * 0.08 || 0.5;

  // ---- Derive x-axis values from selected axis ----
  let xArr, xLabel;
  if (xAxis === "Q") {
    xArr   = QArr;
    xLabel = "Q (Cochran's Q)";
  } else if (xAxis === "n") {
    xArr   = nArr;
    xLabel = "n (subset size)";
  } else {
    xArr   = I2Arr;
    xLabel = "I² (%)";
  }

  // ---- Scales ----
  let xScale;
  if (xAxis === "I2") {
    // Fixed [-2, 102] so I²=0 points aren't clipped
    xScale = d3.scaleLinear().domain([-2, 102]).range([0, iW]);
  } else if (xAxis === "n") {
    xScale = d3.scaleLinear().domain([0.5, k + 0.5]).range([0, iW]);
  } else {
    // Q: auto-range from data
    let qMin = Infinity, qMax = -Infinity;
    for (let i = 0; i < count; i++) {
      if (xArr[i] < qMin) qMin = xArr[i];
      if (xArr[i] > qMax) qMax = xArr[i];
    }
    const qPad = (qMax - qMin) * 0.05 || 1;
    xScale = d3.scaleLinear().domain([qMin - qPad, qMax + qPad]).nice().range([0, iW]);
  }

  const yScale = d3.scaleLinear()
    .domain([muMin - muPad, muMax + muPad])
    .nice()
    .range([iH, 0]);

  // ---- Colour scale: Viridis by default; greyscale in BW mode ----
  const colorScale = d3.scaleSequential(
    T.useBwShapes ? (t => d3.interpolateGreys(0.15 + t * 0.75)) : d3.interpolateViridis
  ).domain([1, k]);

  // ---- Render points ----
  const SVG_THRESHOLD = 5000;
  // For reports: always SVG circles (no canvas PNG embed); stride-subsample if needed.
  const useCanvas = count > SVG_THRESHOLD && !forReport;

  if (useCanvas) {
    // ======================== CANVAS PATH ========================
    // Pre-compute n → [r, g, b] colour lookup (at most k ≤ 30 entries).
    const nColor = new Array(k + 1);
    for (let ni = 1; ni <= k; ni++) {
      const c = d3.color(colorScale(ni));
      nColor[ni] = [c.r, c.g, c.b];
    }

    // Adaptive per-point alpha: more points → lower alpha so overlapping
    // points reveal density rather than saturating to solid fill.
    const alphaInt = Math.max(12, Math.min(220, Math.round(4000 / Math.sqrt(count))));

    // Write pixels directly into ImageData — O(count), no per-call fillRect overhead.
    const canvas = document.createElement("canvas");
    canvas.width  = iW;
    canvas.height = iH;
    const ctx     = canvas.getContext("2d");
    const imgData = ctx.createImageData(iW, iH);
    const pb      = imgData.data;  // Uint8ClampedArray, zeroed (transparent)
    const sum     = new Float32Array(iW * iH * 4);          // colour × opacity, and opacity, of the points drawn so far
    const alpha   = alphaInt / 255;

    for (let i = 0; i < count; i++) {
      const cx = xScale(xArr[i])      | 0;
      const cy = yScale(muDisplay[i]) | 0;
      if (cx < 0 || cx >= iW || cy < 0 || cy >= iH || !isFinite(muDisplay[i])) continue;
      const off    = (cy * iW + cx) << 2;
      const [rc, gc, bc] = nColor[nArr[i]];
      sum[off]     = sum[off]     * (1 - alpha) + rc * alpha;
      sum[off + 1] = sum[off + 1] * (1 - alpha) + gc * alpha;
      sum[off + 2] = sum[off + 2] * (1 - alpha) + bc * alpha;
      sum[off + 3] = sum[off + 3] * (1 - alpha) + alpha;
    }
    // The colour of a pixel is not mixed with that of the empty ones, and a single point stays visible
    for (let off = 0; off < sum.length; off += 4) {
      const a = sum[off + 3];
      if (!a) continue;
      for (let c = 0; c < 3; c++) pb[off + c] = Math.round(sum[off + c] / a);
      pb[off + 3] = Math.round(255 * Math.max(a, 0.45));
    }
    ctx.putImageData(imgData, 0, 0);

    // Embed the rasterised cloud as an SVG <image>.
    const goshImg = g.append("image")
      .attr("x", 0).attr("y", 0)
      .attr("width", iW).attr("height", iH)
      .attr("href", canvas.toDataURL("image/png"))
      .attr("preserveAspectRatio", "none")
      .attr("role", "img");
    goshImg.append("title").text(`GOSH plot point cloud: ${count} subsets of ${k} studies`);

    // Transparent overlay for coordinate-readout tooltip.
    const tt = selTooltip();
    g.append("rect")
      .attr("x", 0).attr("y", 0)
      .attr("width", iW).attr("height", iH)
      .attr("fill", "none")
      .attr("pointer-events", "all")
      .on("mousemove", (event) => {
        const [mx, my] = d3.pointer(event);
        const xval  = xScale.invert(mx);
        const muval = yScale.invert(my);
        const xStr  = xAxis === "I2"
          ? `I² = ${fmtPct(xval)}`
          : xAxis === "n"
            ? `n = ${Math.round(xval)}`
            : `Q = ${fmt(xval)}`;
        showTooltip(tt, `${xStr}<br>${profile.label}: ${fmtEst(muval)}`, event.pageX + TOOLTIP_OFFSET.x, event.pageY + TOOLTIP_OFFSET.y);
      })
      .on("mouseout", () => tt.style("opacity", 0));

  } else {
    // ======================== SVG PATH ========================
    // Build index array; subsample for report renders to keep SVG file size small.
    let indices;
    if (forReport && count > GOSH_SVG_REPORT_MAX) {
      const stride = Math.ceil(count / GOSH_SVG_REPORT_MAX);
      indices = [];
      for (let i = 0; i < count; i += stride) indices.push(i);
    } else {
      indices = Array.from({ length: count }, (_, i) => i);
    }

    attachTooltip(
      g.selectAll("circle")
        .data(indices)
        .enter().append("circle")
        .attr("cx", i => xScale(xArr[i]))
        .attr("cy", i => yScale(muDisplay[i]))
        .attr("r", count <= 500 ? 4 : 3)
        .attr("fill", i => colorScale(nArr[i]))
        .attr("fill-opacity", 0.72)
        .attr("stroke", "none"),
      i => {
        const xStr = xAxis === "I2"
          ? `I² = ${fmtPct(I2Arr[i])}`
          : xAxis === "n"
            ? `n = ${nArr[i]}`
            : `Q = ${fmt(QArr[i])}`;
        return `n = ${nArr[i]}<br>${xStr}<br>${profile.label}: ${fmtEst(muDisplay[i])}`;
      }
    );
  }

  // ---- Axes ----
  let xAxisGen;
  if (xAxis === "I2") {
    xAxisGen = d3.axisBottom(xScale).tickValues([0, 25, 50, 75, 100]).tickFormat(d => d + "%");
  } else if (xAxis === "n") {
    xAxisGen = d3.axisBottom(xScale).ticks(Math.min(k, 10)).tickFormat(d3.format("d"));
  } else {
    xAxisGen = d3.axisBottom(xScale).ticks(5).tickFormat(tickLabel);
  }
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(xAxisGen);
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel, T.fontFamily);

  const axisY = g.append("g")
    .call(d3.axisLeft(yScale).ticks(5).tickFormat(tickLabel));
  styleAxis(axisY, T.border, T.fgMuted, FONT_SIZE.tickLabel, T.fontFamily);

  // ---- Axis labels ----
  { const xl = svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", H - 8)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.axisLabel);
  if (xLabel.startsWith("I²")) {
    xl.append("tspan").style("font-style", "italic").text("I");
    xl.append("tspan").text(xLabel.slice(1));
  } else { xl.text(xLabel); } }

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2)).attr("y", 14)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.axisLabel)
    .text(profile.label);

  // ---- Title ----
  const subsetNote = sampled
    ? `${count.toLocaleString()} sampled of 2^${k}−1`
    : `all 2^${k}−1 = ${count.toLocaleString()}`;
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg).style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`GOSH — k = ${k}  (${subsetNote} subsets)`);

  // ---- Colour legend: vertical gradient bar for n ----
  const legH  = Math.min(iH * 0.65, 110);
  const legW  = 11;
  const legX  = iW + 20;
  const legY  = (iH - legH) / 2;

  const gradId = "gosh-n-grad";
  const defs   = svg.append("defs");
  const grad   = defs.append("linearGradient")
    .attr("id", gradId)
    .attr("x1", "0%").attr("y1", "100%")   // bottom = n=1
    .attr("x2", "0%").attr("y2", "0%");    // top    = n=k

  const stops = Math.min(k - 1, 8);
  for (let s = 0; s <= stops; s++) {
    const t = stops > 0 ? s / stops : 0;
    grad.append("stop")
      .attr("offset", (t * 100).toFixed(1) + "%")
      .attr("stop-color", colorScale(1 + t * (k - 1)));
  }

  const lg = g.append("g").attr("transform", `translate(${legX},${legY})`);

  lg.append("rect")
    .attr("width", legW).attr("height", legH)
    .attr("fill", `url(#${gradId})`)
    .attr("stroke", T.border).attr("stroke-width", 0.5);

  // Tick marks and labels: k (top), the middle if there is a number between, 1 (bottom)
  const middle = Math.round((k + 1) / 2);
  [
    { y: 0,    label: k },
    ...(middle < k ? [{ y: legH * (k - middle) / (k - 1), label: middle }] : []),
    { y: legH, label: 1 },
  ].forEach(({ y, label }) => {
    lg.append("line")
      .attr("x1", legW).attr("x2", legW + 3).attr("y1", y).attr("y2", y)
      .attr("stroke", T.fgMuted).attr("stroke-width", 0.8);
    lg.append("text")
      .attr("x", legW + 5).attr("y", y)
      .attr("dominant-baseline", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.annot)
      .text(label);
  });

  // Rotated legend title
  svg.append("text")
    .attr("transform",
      `rotate(-90) translate(${-(margin.top + legY + legH / 2)},${margin.left + legX + legW + 30})`)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.annot)
    .text("n (subset size)");
}

// =============================================================================
// drawProfileLikTau2(result, options)
// =============================================================================
// Draws the profile log-likelihood curve for τ² produced by profileLikTau2().
//
// options.xScale: "tau2" (default) — x-axis shows τ²
//                 "tau"            — x-axis shows τ = √τ²
//
// SVG target: #profileLikTau2Plot (500 × 380 px by default).
// Elements (back-to-front):
//   CI shaded band → threshold line → τ²_hat line → CI bound lines →
//   profile curve → peak dot → axes → labels → title.
// =============================================================================
export function drawProfileLikTau2(result, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#profileLikTau2Plot", "Profile likelihood plot for τ²", T);
  if (!result || result.error) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 340, result?.error || "No data"); return; }

  const xScale = options.xScale || "tau2";
  const { grid, ll, tau2hat, lCritRel, ciLow, ciHigh, alpha = 0.05, method, k } = result;

  const margin = { ...MARGIN_DENSITY };
  const W  = +svg.attr("width")  || 500;
  const H  = +svg.attr("height") || 380;
  setSvgSize(svg, W, H);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  // ---- Clip path so the curve doesn't bleed into margins ----
  const clipId = "profileLikClip";
  svg.append("defs").append("clipPath").attr("id", clipId)
    .append("rect").attr("width", iW).attr("height", iH);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- Transforms between τ²-space and display-space ----
  const toX = xScale === "tau" ? (t2 => Math.sqrt(t2)) : (t2 => t2);
  const gridMax = grid[grid.length - 1];
  const xDomainMax = toX(gridMax);

  // ---- Scales ----
  const x = d3.scaleLinear().domain([0, xDomainMax]).range([0, iW]);

  const llMin = d3.min(ll);
  const y = d3.scaleLinear()
    .domain([Math.min(llMin - 0.5, lCritRel - 0.5), 0.3])
    .range([iH, 0]);

  // ---- Gridlines ----
  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-iW).tickFormat(""))
    .selectAll("line")
    .attr("stroke", T.borderGrid)
    .attr("stroke-dasharray", "2,3");
  g.select(".grid .domain").remove();

  // ---- 1. CI shaded band ----
  const bandX1 = x(toX(ciLow));
  const bandX2 = x(toX(ciHigh));
  g.append("rect")
    .attr("x", bandX1).attr("y", 0)
    .attr("width",  Math.max(0, bandX2 - bandX1))
    .attr("height", iH)
    .attr("fill", T.accent)
    .attr("fill-opacity", 0.10);

  // ---- 2. Horizontal threshold line (dashed) ----
  const yCrit = y(lCritRel);
  g.append("line")
    .attr("x1", 0).attr("x2", iW)
    .attr("y1", yCrit).attr("y2", yCrit)
    .attr("stroke", T.fgSubtle)
    .attr("stroke-width", 1.2)
    .attr("stroke-dasharray", "5,3");
  // Above the line, because the curve comes below it here. Not where the label of τ̂² is: then below
  const cutoffBelow = yCrit < 20 && x(toX(tau2hat)) > iW - 130;
  g.append("text")
    .attr("x", iW - 2).attr("y", cutoffBelow ? yCrit + 12 : yCrit - 4)
    .attr("text-anchor", "end")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.annot)
    .text(`${fmtLevel(alpha)} CI cutoff`);

  // ---- 3. Vertical τ²_hat line ----
  const xHat = x(toX(tau2hat));
  g.append("line")
    .attr("x1", xHat).attr("x2", xHat)
    .attr("y1", 0).attr("y2", iH)
    .attr("stroke", T.accent)
    .attr("stroke-width", 1.2);
  g.append("text")
    .attr("x", xHat).attr("y", -6)
    .attr("text-anchor", "middle")
    .attr("fill", T.accentText)
    .style("font-size", FONT_SIZE.annot)
    .text(xScale === "tau"
      ? `τ̂ = ${fmtEst(Math.sqrt(tau2hat))}`
      : `τ̂² = ${fmtEst(tau2hat)}`);

  // ---- 4. CI bound lines (dashed) ----
  function drawCIBound(tau2val, label) {
    const xb = x(toX(tau2val));
    g.append("line")
      .attr("x1", xb).attr("x2", xb)
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.fgSubtle)
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,3");
    g.append("text")
      .attr("x", xb).attr("y", iH + 30)
      .attr("text-anchor", "middle")
      .attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.annot)
      .text(label);
  }
  if (ciLow > 0) drawCIBound(ciLow, fmtEst(toX(ciLow)));
  drawCIBound(ciHigh, fmtEst(toX(ciHigh)));

  // ---- 5. Profile curve (clipped) ----
  const lineGen = d3.line()
    .x((_, i) => x(toX(grid[i])))
    .y((_, i) => y(ll[i]))
    .defined((_, i) => isFinite(ll[i]));

  g.append("g").attr("clip-path", `url(#${clipId})`)
    .append("path")
    .datum(ll)
    .attr("fill", "none")
    .attr("stroke", T.accent)
    .attr("stroke-width", 2)
    .attr("d", lineGen);

  // ---- 6. Peak dot ----
  g.append("circle")
    .attr("cx", xHat)
    .attr("cy", y(0))
    .attr("r", 4)
    .attr("fill", T.accent);

  // ---- 7. Axes ----
  const axisX = g.append("g")
    .attr("transform", `translate(0,${iH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(tickLabel));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  const axisY = g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(".2f")));
  styleAxis(axisY, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- 8. Axis labels ----
  const xLabel = xScale === "tau"
    ? "τ (between-study SD)"
    : "τ² (between-study variance)";
  svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", H - 8)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text(xLabel);

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2))
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Profile log-likelihood (relative)");

  // ---- 9. Title ----
  svg.append("text")
    .attr("x", margin.left + iW / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("fill", T.fg)
    .style("font-size", FONT_SIZE.axisLabel)
    .style("font-weight", "600")
    .text(`Profile likelihood \u2014 \u03C4\u00B2 \u2014 ${method} \u2014 k\u202F=\u202F${k}`);
}

// =============================================================================
// drawBayesTauPosterior(result, options)
// =============================================================================
// Marginal posterior density of τ from bayesMeta().
// tauWeights are probability masses (sum to 1); dividing by Δτ gives density.
// SVG target: #bayesTauPlot (500 × 340 px by default).
// Elements (back-to-front):
//   gridlines → 95% CrI shaded area → full density area (faint) →
//   density curve → CI bound lines → posterior mean line → axes → labels → title
// =============================================================================
export function drawBayesTauPosterior(result, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#bayesTauPlot", "Bayesian posterior for τ", T);
  if (!result || result.error) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 340, result?.error || "No data"); return; }

  const { tauGrid, tauWeights, tauMean, tauCI, sigma_tau, k } = result;
  const nGrid = tauGrid.length;
  const dtau  = nGrid > 1 ? tauGrid[1] - tauGrid[0] : 1;

  const meanLine = { stroke: T.accent, width: 2, dash: "6,3" };
  const legend = [[{ text: `posterior mean = ${fmtEst(tauMean)}`, line: meanLine }]];
  const margin = { ...MARGIN_DENSITY, top: legendTop(legend) };
  const W  = +svg.attr("width")  || 500;
  const H  = +svg.attr("height") || 340;
  setSvgSize(svg, W, H);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Convert probability masses → density
  const density = new Float64Array(nGrid);
  for (let i = 0; i < nGrid; i++) density[i] = tauWeights[i] / dtau;

  const tauMax  = tauGrid[nGrid - 1];
  const densMax = d3.max(density);

  const x = d3.scaleLinear().domain([tauGrid[0], tauMax]).range([0, iW]);      // from 0, except for a narrow peak far from it
  const y = d3.scaleLinear().domain([0, densMax * 1.1]).range([iH, 0]);

  // ---- Gridlines ----
  g.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).ticks(4).tickSize(-iW).tickFormat(""))
    .selectAll("line").attr("stroke", T.borderGrid).attr("stroke-dasharray", "2,3");
  g.select(".grid .domain").remove();

  // ---- Helper: linearly interpolate density at arbitrary τ ----
  const interpDens = (tau) => {
    if (dtau <= 0) return 0;
    const idx = Math.min(nGrid - 2, Math.max(0, Math.floor((tau - tauGrid[0]) / dtau)));
    const frac = (tau - tauGrid[idx]) / dtau;
    return density[idx] * (1 - frac) + density[idx + 1] * frac;
  };

  // ---- 1. 95% CrI shaded area ----
  const ciPts = [[tauCI[0], interpDens(tauCI[0])]];
  for (let i = 0; i < nGrid; i++) {
    if (tauGrid[i] > tauCI[0] && tauGrid[i] < tauCI[1]) ciPts.push([tauGrid[i], density[i]]);
  }
  ciPts.push([tauCI[1], interpDens(tauCI[1])]);

  g.append("path")
    .datum(ciPts)
    .attr("fill", T.accent).attr("fill-opacity", 0.20).attr("stroke", "none")
    .attr("d", d3.area().x(d => x(d[0])).y0(iH).y1(d => y(d[1])));

  // ---- 2. Full density area (very light background fill) ----
  const allPts = Array.from({ length: nGrid }, (_, i) => [tauGrid[i], density[i]]);

  g.append("path")
    .datum(allPts)
    .attr("fill", T.accent).attr("fill-opacity", 0.06).attr("stroke", "none")
    .attr("d", d3.area().x(d => x(d[0])).y0(iH).y1(d => y(d[1])));

  // ---- 3. Density curve ----
  g.append("path")
    .datum(allPts)
    .attr("fill", "none").attr("stroke", T.accent).attr("stroke-width", 2)
    .attr("d", d3.line().x(d => x(d[0])).y(d => y(d[1])));

  // ---- 4. CI bound tick lines ----
  [tauCI[0], tauCI[1]].forEach(t => {
    g.append("line")
      .attr("x1", x(t)).attr("x2", x(t))
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.accent).attr("stroke-width", 1)
      .attr("stroke-dasharray", "3,3").attr("opacity", 0.7);
  });

  // ---- 5. Posterior mean line ----
  g.append("line")
    .attr("x1", x(tauMean)).attr("x2", x(tauMean))
    .attr("y1", 0).attr("y2", iH)
    .attr("stroke", meanLine.stroke).attr("stroke-width", meanLine.width)
    .attr("stroke-dasharray", meanLine.dash);
  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  // ---- 6. Axes ----
  const axisX = g.append("g").attr("transform", `translate(0,${iH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(tickLabel));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  const axisY = g.append("g")
    .call(d3.axisLeft(y).ticks(4).tickFormat(tickLabel));
  styleAxis(axisY, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- 7. Axis labels ----
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", H - 8)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("\u03C4 (between-study SD)");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2)).attr("y", 14)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Posterior density");

  // ---- 8. Title ----
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 14)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .call(withSubscripts, ["Posterior of \u03C4 \u2014 HalfNormal(\u03C3", "\u03C4", `\u202F=\u202F${sigma_tau}) \u2014 k\u202F=\u202F${k}`]);
}

// =============================================================================
// drawBayesMuPosterior(result, options)
// =============================================================================
// Marginal posterior density of μ from bayesMeta() — a mixture of Gaussians
// over the τ grid, pre-evaluated and stored in result.muDensity.
// SVG target: #bayesMuPlot (500 × 340 px by default).
// options.reMean: frequentist RE estimate (analysis scale) for comparison line.
// Elements (back-to-front):
//   gridlines → 95% CrI shaded area → full density area (faint) →
//   density curve → CI bound lines → posterior mean line →
//   RE comparison line (if options.reMean provided) → axes → labels → title
// =============================================================================
export function drawBayesMuPosterior(result, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg("#bayesMuPlot", "Bayesian posterior for μ", T);
  if (!result || result.error) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 340, result?.error || "No data"); return; }

  const { muGrid, muDensity, muMean, muCI, mu0, sigma_mu, k } = result;
  const nMu   = muGrid.length;
  const dMu   = nMu > 1 ? muGrid[1] - muGrid[0] : 1;
  const muMin = muGrid[0];
  const muMax = muGrid[nMu - 1];
  const reMean = options.reMean;

  const hasRE    = reMean !== undefined && isFinite(reMean) && reMean >= muMin && reMean <= muMax;
  const meanLine = { stroke: T.accent, width: 2, dash: "6,3" }, reLine = { stroke: T.fgMuted, width: 1.5, dash: "3,2" };
  const legend = [[
    { text: `posterior mean = ${fmtEst(muMean)}`, line: meanLine },
    ...(hasRE ? [{ text: `RE = ${fmtEst(reMean)}`, line: reLine }] : []),
  ]];
  const margin = { ...MARGIN_DENSITY, top: legendTop(legend) };
  const W  = +svg.attr("width")  || 500;
  const H  = +svg.attr("height") || 340;
  setSvgSize(svg, W, H);
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const densMax = d3.max(muDensity);

  const x = d3.scaleLinear().domain([muMin, muMax]).range([0, iW]);
  const y = d3.scaleLinear().domain([0, densMax * 1.1]).range([iH, 0]);

  // ---- Gridlines ----
  g.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).ticks(4).tickSize(-iW).tickFormat(""))
    .selectAll("line").attr("stroke", T.borderGrid).attr("stroke-dasharray", "2,3");
  g.select(".grid .domain").remove();

  // ---- Helper: linearly interpolate muDensity at arbitrary μ ----
  const interpDens = (mu) => {
    if (dMu <= 0) return 0;
    const idx = Math.min(nMu - 2, Math.max(0, Math.floor((mu - muMin) / dMu)));
    const frac = (mu - muGrid[idx]) / dMu;
    return muDensity[idx] * (1 - frac) + muDensity[idx + 1] * frac;
  };

  // ---- 1. 95% CrI shaded area ----
  const ciPts = [[muCI[0], interpDens(muCI[0])]];
  for (let j = 0; j < nMu; j++) {
    if (muGrid[j] > muCI[0] && muGrid[j] < muCI[1]) ciPts.push([muGrid[j], muDensity[j]]);
  }
  ciPts.push([muCI[1], interpDens(muCI[1])]);

  g.append("path")
    .datum(ciPts)
    .attr("fill", T.accent).attr("fill-opacity", 0.20).attr("stroke", "none")
    .attr("d", d3.area().x(d => x(d[0])).y0(iH).y1(d => y(d[1])));

  // ---- 2. Full density area (very light background fill) ----
  const allPts = Array.from({ length: nMu }, (_, j) => [muGrid[j], muDensity[j]]);

  g.append("path")
    .datum(allPts)
    .attr("fill", T.accent).attr("fill-opacity", 0.06).attr("stroke", "none")
    .attr("d", d3.area().x(d => x(d[0])).y0(iH).y1(d => y(d[1])));

  // ---- 3. Density curve ----
  g.append("path")
    .datum(allPts)
    .attr("fill", "none").attr("stroke", T.accent).attr("stroke-width", 2)
    .attr("d", d3.line().x(d => x(d[0])).y(d => y(d[1])));

  // ---- 4. CI bound tick lines ----
  [muCI[0], muCI[1]].forEach(m => {
    g.append("line")
      .attr("x1", x(m)).attr("x2", x(m))
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.accent).attr("stroke-width", 1)
      .attr("stroke-dasharray", "3,3").attr("opacity", 0.7);
  });

  // ---- 5. Posterior mean line ----
  // ---- 6. Frequentist RE comparison line (dotted) ----
  [[muMean, meanLine], ...(hasRE ? [[reMean, reLine]] : [])].forEach(([mu, style]) => {
    g.append("line")
      .attr("x1", x(mu)).attr("x2", x(mu))
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", style.stroke).attr("stroke-width", style.width)
      .attr("stroke-dasharray", style.dash);
  });
  drawLegendRows(svg, legend, margin.left + iW / 2, T);

  // ---- 7. Axes ----
  const axisX = g.append("g").attr("transform", `translate(0,${iH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(tickLabel));
  styleAxis(axisX, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  const axisY = g.append("g")
    .call(d3.axisLeft(y).ticks(4).tickFormat(tickLabel));
  styleAxis(axisY, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- 8. Axis labels ----
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", H - 8)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("\u03BC (pooled effect, analysis scale)");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + iH / 2)).attr("y", 14)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Posterior density");

  // ---- 9. Title ----
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 14)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .call(withSubscripts, ["Posterior of \u03BC \u2014 N(\u03BC", "0", `\u202F=\u202F${mu0}, \u03C3`, "\u03BC", `\u202F=\u202F${sigma_mu}) \u2014 k\u202F=\u202F${k}`]);
}

// =============================================================================
// drawQQPlot — Normal Q-Q plot of standardised residuals
// =============================================================================
// stdResiduals : number[]  — internally standardised residuals  zᵢ = (yᵢ−μ̂)/√((vᵢ+τ²)(1−hᵢ))
// labels       : string[]  — study labels (same order as stdResiduals)
// options      : { containerId? }   default containerId = "#qqPlot"
//
// Theoretical quantiles: Blom's formula  qᵢ = Φ⁻¹((i − 0.375) / (k + 0.25))
// Reference line: fitted through (Q₁_theory, Q₁_sample) and (Q₃_theory, Q₃_sample),
//   matching R's qqline() convention.
// =============================================================================
export function drawQQPlot(stdResiduals, labels, options = {}) {
  const containerId = options.containerId || "#qqPlot";
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg(containerId, "Normal Q-Q plot of standardised residuals", T);

  const k = stdResiduals.length;
  if (k < 3) { drawNoDataPlaceholder(svg, +svg.attr("width") || 420, +svg.attr("height") || 380, "Need ≥ 3 studies"); return; }

  const W = +svg.attr("width")  || 420;
  const H = +svg.attr("height") || 380;
  setSvgSize(svg, W, H);
  const outlier = outlierStyle(T, T.bgSurface);
  const legend = [[
    { text: "line through the quartiles", line: { stroke: T.accent, width: 1.5, dash: "6,3" } },
    ...(stdResiduals.some(z => Math.abs(z) > 2) ? [{ text: "|residual| > 2", symbol: outlier }] : []),
  ]];
  const margin = { top: legendTop(legend), right: 24, bottom: 56, left: 62 };
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  // ---- 1. Compute theoretical quantiles (Blom's formula) ----
  // Sort indices by residual value to pair with quantiles.
  const order = Array.from({ length: k }, (_, i) => i)
    .sort((a, b) => stdResiduals[a] - stdResiduals[b]);

  const points = order.map((origIdx, rank) => {
    const p = (rank + 1 - 0.375) / (k + 0.25);
    return {
      label:    (labels && labels[origIdx]) || String(origIdx + 1),
      theory:   normalQuantile(p),
      observed: stdResiduals[origIdx],
    };
  });

  // ---- 2. Reference line: slope/intercept through Q1 and Q3 ----
  // Theoretical Q1/Q3
  const tQ1 = normalQuantile(0.25);
  const tQ3 = normalQuantile(0.75);

  // Sample Q1/Q3 from sorted residuals
  function quantile(sorted, p) {
    const h = (sorted.length - 1) * p;
    const lo = Math.floor(h), hi = Math.ceil(h);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo);
  }
  const sorted = points.map(p => p.observed);  // already sorted
  const sQ1 = quantile(sorted, 0.25);
  const sQ3 = quantile(sorted, 0.75);

  const slope     = (sQ3 - sQ1) / (tQ3 - tQ1);
  const intercept = sQ1 - slope * tQ1;

  // ---- 3. Scales ----
  const xPad = Math.max(0.3, (tQ3 - tQ1) * 0.2);
  const yPad = Math.max(0.3, (sQ3 - sQ1) * 0.2);
  const allTheory   = points.map(p => p.theory);
  const allObserved = points.map(p => p.observed);

  const xMin = Math.min(...allTheory)   - xPad;
  const xMax = Math.max(...allTheory)   + xPad;
  const yMin = Math.min(...allObserved, intercept + slope * xMin) - yPad;
  const yMax = Math.max(...allObserved, intercept + slope * xMax) + yPad;

  const x = d3.scaleLinear().domain([xMin, xMax]).range([0, iW]);
  const y = d3.scaleLinear().domain([yMin, yMax]).range([iH, 0]);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- 4. Zero guidelines ----
  [[0, "x"], [0, "y"]].forEach(([val, axis]) => {
    const x1 = axis === "x" ? x(val) : 0;
    const x2 = axis === "x" ? x(val) : iW;
    const y1 = axis === "y" ? y(val) : 0;
    const y2 = axis === "y" ? y(val) : iH;
    if (x1 < 0 || x1 > iW || y1 < 0 || y1 > iH) return; // out of range
    g.append("line")
      .attr("x1", x1).attr("x2", x2).attr("y1", y1).attr("y2", y2)
      .attr("stroke", T.borderGrid)
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "3,3");
  });

  // ---- 5. Reference line ----
  const lineX1 = xMin, lineX2 = xMax;
  const lineY1 = intercept + slope * lineX1;
  const lineY2 = intercept + slope * lineX2;

  g.append("line")
    .attr("x1", x(lineX1)).attr("x2", x(lineX2))
    .attr("y1", y(lineY1)).attr("y2", y(lineY2))
    .attr("stroke", T.accent)
    .attr("stroke-width", 1.5)
    .attr("stroke-dasharray", "6,3");

  // ---- 6. Points ----
  attachTooltip(
    g.selectAll("circle.qq-pt")
      .data(points)
      .enter().append("circle")
      .attr("class", "qq-pt")
      .attr("cx", pt => x(pt.theory))
      .attr("cy", pt => y(pt.observed))
      .attr("r", 5)
      .attr("fill", pt => Math.abs(pt.observed) > 2 ? outlier.fill : T.accent)
      .attr("fill-opacity", 0.80)
      .attr("stroke", pt => Math.abs(pt.observed) > 2 ? outlier.stroke : T.bgSurface)
      .attr("stroke-width", 1),
    pt => {
      const isOutlier = Math.abs(pt.observed) > 2;
      return `<b>${escapeHTML(pt.label)}</b>` +
        `<br>Theoretical quantile: ${fmt(pt.theory)}` +
        `<br>Std. residual: ${fmt(pt.observed)}` +
        (isOutlier ? `<br><i>Potential outlier (|z| > 2)</i>` : "");
    }
  );

  // ---- 7. Axes ----
  const xAxis = d3.axisBottom(x).ticks(5).tickSize(4);
  const yAxis = d3.axisLeft(y).ticks(5).tickSize(4);

  const xAxisG = g.append("g").attr("transform", `translate(0,${iH})`).call(xAxis);
  styleAxis(xAxisG, T.border, T.fgMuted, FONT_SIZE.tickLabel);
  const yAxisG = g.append("g").call(yAxis);
  styleAxis(yAxisG, T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // ---- 8. Axis labels ----
  g.append("text")
    .attr("x", iW / 2).attr("y", iH + 42)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Theoretical quantiles");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(iH / 2)).attr("y", -48)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Standardised residuals");

  // ---- 9. Title and legend ----
  drawLegendRows(svg, legend, margin.left + iW / 2, T);
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`Normal Q-Q plot \u2014 k\u202F=\u202F${k}`);
}

// ================= RADIAL (GALBRAITH) PLOT =================
// Standardised effect (yᵢ/seᵢ) vs precision (1/seᵢ).
// Regression line through origin has slope = FE pooled estimate.
// Studies with |yᵢ/seᵢ − θ_FE·(1/seᵢ)| > 2 are highlighted as potential outliers.
// Right axis: effect-size scale (θ = y/x at the right edge).
//
// Parameters:
//   studies  — array with { yi, vi, label } (already filtered valid)
//   m        — meta() result; m.FE used as the slope of the reference line
//   profile  — effect profile (for back-transform labels on the right axis)
//   options  — { containerId: "#radialPlot" }
export function drawRadialPlot(studies, m, profile, options = {}) {
  const containerId = options.containerId || "#radialPlot";
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"];
  const svg = initSvg(containerId, "Radial (Galbraith) plot", T);

  const valid = validStudies(studies);
  const k = valid.length;
  if (k < 2) { drawNoDataPlaceholder(svg, +svg.attr("width") || 500, +svg.attr("height") || 400, "Need ≥ 2 studies"); return; }

  const W = +svg.attr("width")  || 500;
  const H = +svg.attr("height") || 400;
  setSvgSize(svg, W, H);
  const outlier = outlierStyle(T, T.bg === "transparent" ? "none" : T.bg);
  const isOutlier = s => Math.abs((s.yi - m.FE) / Math.sqrt(s.vi)) > 2;          // more than 2 from the line
  const legend = [[
    ...(isFinite(m.FE) ? [{ text: "fixed-effect estimate", line: { stroke: T.accent, width: 1.5 } }, { text: "±2", line: { stroke: T.fgSubtle, width: 1.2, dash: "5,3" } }] : []),
    ...(valid.some(isOutlier) ? [{ text: "outside ±2", symbol: outlier }] : []),
  ]];
  const margin = { top: legendTop(legend), right: 80, bottom: 54, left: 60 };
  const iW = W - margin.left - margin.right;
  const iH = H - margin.top  - margin.bottom;

  if (T.bg && T.bg !== "transparent") {
    svg.insert("rect", ":first-child")
      .attr("width", W).attr("height", H).attr("fill", T.bg);
  }
  svg.style("font-family", T.fontFamily);

  // ---- 1. Compute radial coordinates ----
  const pts = valid.map(s => {
    const se  = Math.sqrt(s.vi);
    const xi  = 1 / se;
    const yi  = s.yi / se;
    return { xi, yi, label: s.label || "", se, raw: s.yi, outlier: isOutlier(s) };
  });

  const theta = m.FE;    // FE pooled estimate = slope of regression line through origin
  const isTransformed = profile && profile.isTransformedScale;

  // ---- 2. Scales ----
  const xMax = d3.max(pts, d => d.xi);
  const xDom = [0, xMax * 1.08];

  const yVals = pts.map(d => d.yi);
  const lineYatXmax  = theta * xMax * 1.08;
  const yAllExtent   = [
    Math.min(...yVals, lineYatXmax - 2, -2.5),
    Math.max(...yVals, lineYatXmax + 2,  2.5),
  ];
  const yPad  = (yAllExtent[1] - yAllExtent[0]) * 0.10;
  const yDom  = [yAllExtent[0] - yPad, yAllExtent[1] + yPad];

  const xScale = d3.scaleLinear().domain(xDom).range([0, iW]);
  const yScale = d3.scaleLinear().domain(yDom).range([iH, 0]);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // ---- 3. Zero line (y = 0) ----
  if (yDom[0] < 0 && yDom[1] > 0) {
    g.append("line")
      .attr("x1", 0).attr("x2", iW)
      .attr("y1", yScale(0)).attr("y2", yScale(0))
      .attr("stroke", T.borderGrid).attr("stroke-dasharray", "3,3").attr("stroke-width", 1);
  }

  // ---- 4. ±2 band lines (dashed) ----
  // y = theta*x ± 2; these are straight lines through (0, ±2)
  [+2, -2].forEach(offset => {
    const x0 = 0, y0 = theta * 0 + offset;
    const x1 = xDom[1], y1 = theta * xDom[1] + offset;
    // Clip to yDom
    const px0 = xScale(x0), py0 = yScale(y0);
    const px1 = xScale(x1), py1 = yScale(y1);
    g.append("line")
      .attr("x1", px0).attr("y1", py0)
      .attr("x2", px1).attr("y2", py1)
      .attr("stroke", T.fgSubtle)
      .attr("stroke-dasharray", "5,3")
      .attr("stroke-width", 1.2);
  });

  // ---- 5. FE reference line through origin ----
  if (isFinite(theta)) {
    const lx0 = 0,        ly0 = theta * 0;
    const lx1 = xDom[1],  ly1 = theta * xDom[1];
    g.append("line")
      .attr("x1", xScale(lx0)).attr("y1", yScale(ly0))
      .attr("x2", xScale(lx1)).attr("y2", yScale(ly1))
      .attr("stroke", T.accent).attr("stroke-width", 1.5);
  }

  // ---- 6. Points ----
  attachTooltip(
    g.selectAll("circle.radial-pt")
      .data(pts)
      .enter().append("circle")
      .attr("class", "radial-pt")
      .attr("cx", d => xScale(d.xi))
      .attr("cy", d => yScale(d.yi))
      .attr("r", 5)
      .attr("fill", d => d.outlier ? outlier.fill : T.accent)
      .attr("fill-opacity", 0.82)
      .attr("stroke", d => d.outlier ? outlier.stroke : T.bg)
      .attr("stroke-width", 0.8),
    d => {
      const disp = isTransformed
        ? `${fmtEst(profile.transform(d.raw))} (raw: ${fmtEst(d.raw)})`
        : fmtEst(d.raw);
      return `<strong>${escapeHTML(d.label || "Study")}</strong><br>` +
        `y/SE = ${fmt(d.yi)}<br>` +
        `1/SE = ${fmt(d.xi)}<br>` +
        `Effect (yᵢ) = ${disp}<br>` +
        (d.outlier ? `<span style="color:${T.colorWarning}">⚠ Potential outlier (|residual| > 2)</span>` : "");
    }
  );

  // ---- 7. Axes ----
  const xAxis = d3.axisBottom(xScale).ticks(6);
  const yAxis = d3.axisLeft(yScale).ticks(7);

  styleAxis(g.append("g").attr("transform", `translate(0,${iH})`).call(xAxis), T.border, T.fgMuted, FONT_SIZE.tickLabel);
  styleAxis(g.append("g").call(yAxis), T.border, T.fgMuted, FONT_SIZE.tickLabel);

  // X-axis label
  g.append("text")
    .attr("x", iW / 2).attr("y", iH + 42)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Precision (1/SE)");

  // Y-axis label
  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -iH / 2).attr("y", -46)
    .attr("text-anchor", "middle").attr("fill", T.fgMuted)
    .style("font-size", FONT_SIZE.axisLabel)
    .text("Standardised effect (y/SE)");

  // ---- 8. Right axis: effect-size scale ----
  // At x = x_max (right edge), the effect size for a given y is θ = y / x_max.
  // Draw a secondary right axis with ticks at nice effect-size values.
  const xRight = xDom[1];   // x value at the right edge
  if (isFinite(xRight) && xRight > 0) {
    // Determine effect-size range visible at the right edge
    const thetaMin = yDom[0] / xRight;
    const thetaMax = yDom[1] / xRight;

    const { values: thetaTicks, label: thetaLabel } = effectTicks(
      d3.scaleLinear().domain([thetaMin, thetaMax]).range([iH, 0]), profile, { horizontal: false });

    // Draw right-axis line
    g.append("line")
      .attr("x1", iW).attr("x2", iW)
      .attr("y1", 0).attr("y2", iH)
      .attr("stroke", T.border).attr("stroke-width", 1);

    thetaTicks.forEach(θ => {
      const yPx = yScale(θ * xRight);
      if (yPx < 0 || yPx > iH) return;
      g.append("line")
        .attr("x1", iW).attr("x2", iW + 4)
        .attr("y1", yPx).attr("y2", yPx)
        .attr("stroke", T.border).attr("stroke-width", 1);
      g.append("text")
        .attr("class", "tick-label")               // not d3's "tick", which is a group with its line
        .attr("x", iW + 7).attr("y", yPx + 4)
        .attr("fill", T.fgMuted).style("font-size", FONT_SIZE.annot)
        .text(thetaLabel(θ));
    });

    // Right-axis label
    const axisLabel = effectAxisTitle(profile ?? {}) || "Effect size (θ)";
    g.append("text")
      .attr("transform", "rotate(90)")
      .attr("x", iH / 2).attr("y", -(iW + margin.right - 10))
      .attr("text-anchor", "middle").attr("fill", T.fgMuted)
      .style("font-size", FONT_SIZE.axisLabel)
      .text(axisLabel);
  }

  // ---- 9. Title and legend ----
  drawLegendRows(svg, legend, margin.left + iW / 2, T);
  const nOut = pts.filter(p => p.outlier).length;
  const outNote = nOut > 0 ? ` \u2014 ${nOut} outlier${nOut > 1 ? "s" : ""}` : "";
  svg.append("text")
    .attr("x", margin.left + iW / 2).attr("y", 18)
    .attr("text-anchor", "middle").attr("fill", T.fg)
    .style("font-size", FONT_SIZE.title).style("font-weight", "600")
    .text(`Radial (Galbraith) plot \u2014 k\u202F=\u202F${k}${outNote}`);
}

// ================= NETWORK META-ANALYSIS =================
// drawNetworkGraph(args, options) — #networkGraph
//
// The treatments on a circle, clockwise from the top in the order of the table, so that the same data always give the same drawing. Their area shows the
// participants, the width of a line the studies that compare the two: networkSizes() in sections.js. The names stand outside the circle, whole, in several lines
// if they are long; one that would cover something moves up or down, and the drawing grows with them. The number of studies stands on every line if there is a place on
// each of them where it can only belong to that line; otherwise on none, and the tooltips have them.
const hitsBox = (a, b, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;
const hitsDisc = (b, { x, y, r }, gap = 0) => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))) < r + gap;
// Does a line of this width touch the box? Clipped at the sides of the box, made larger by half the width
function hitsLine(b, p, q, gap) {
  let from = 0, to = 1;
  for (const [a, d, lo, hi] of [[p.x, q.x - p.x, b.x0 - gap, b.x1 + gap], [p.y, q.y - p.y, b.y0 - gap, b.y1 + gap]]) {
    if (Math.abs(d) < 1e-9) { if (a <= lo || a >= hi) return false; continue; }
    const [s, e] = [(lo - a) / d, (hi - a) / d].sort((x, y) => x - y);
    from = Math.max(from, s); to = Math.min(to, e);
  }
  return from < to;
}
// The lines of wrapText() in a text element, with the middle of all of them at the height y. A space at the end of a line counts as part of it: shifted by that
const writeLines = (text, lines, x, y, lineH, px, family) => lines.forEach((line, i) => text.append("tspan")
  .attr("x", x + (textWidth(line, px, { family }) - textWidth(line.trimEnd(), px, { family })) * { start: 0, middle: 0.5, end: 1 }[text.attr("text-anchor")])
  .attr("y", y + (i - lines.length / 2 + 0.8) * lineH).text(line));
const boxAt = (x, y, w, h) => ({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 });
const countOf = (n, one, many) => `${networkTotal(n)} ${n === 1 ? one : many}`;

export function drawNetworkGraph(args, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"], { res } = args, t = res.treatments.length, family = T.fontFamily;
  const svg = initSvg("#networkGraph", "Network graph", T);
  const NAME_PX = parseFloat(FONT_SIZE.axisLabel), LINE_H = NAME_PX + 2, NAME_W = 170, NUMBERS_UP_TO = 10, byStudies = !networkHasN(args);

  // ----------- LAYOUT ----------- the middle of the circle is (0, 0) until the size of the drawing is known
  const step = 2 * Math.PI / t, { R, nodes, lines } = networkSizes(args);
  nodes.forEach((n, i) => Object.assign(n, { x: R * Math.sin(i * step), y: -R * Math.cos(i * step), sin: Math.sin(i * step), cos: Math.cos(i * step) }));

  // Names, from the sides of the circle to its top and its bottom: near those the names stand closest together, and there is room above and below
  const names = nodes.map(n => {
    const text = wrapText(n.name, NAME_W, NAME_PX, { family }), w = Math.max(...text.map(l => textWidth(l.trimEnd(), NAME_PX, { family }))), h = text.length * LINE_H, out = R + n.r + 5;
    const anchor = Math.abs(n.sin) < 0.01 ? "middle" : n.sin > 0 ? "start" : "end", x = out * n.sin, y = -(out + h / 2) * n.cos;
    const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
    return { n, text, anchor, x, y, h, x0, x1: x0 + w, moved: 0 };
  });
  const placed = [], boxOf = l => ({ x0: l.x0, x1: l.x1, y0: l.y + l.moved - l.h / 2, y1: l.y + l.moved + l.h / 2 });
  for (const l of [...names].sort((a, b) => Math.abs(Math.round(a.n.cos * 1e6)) - Math.abs(Math.round(b.n.cos * 1e6)))) {
    const free = b => !placed.some(p => hitsBox(b, p, 1)) && !nodes.some(n => hitsDisc(b, n, 2)) && !lines.some(e => hitsLine(b, nodes[e.a], nodes[e.b], e.width / 2 + 1));
    while (!free(boxOf(l))) l.moved += l.n.cos > -1e-9 ? -1 : 1;
    placed.push(boxOf(l));
  }

  // Numbers of studies on the lines: as near to the middle as possible, not where lines cross
  const numbers = [];
  if (t <= NUMBERS_UP_TO) for (const e of lines) {
    const [p, q] = [nodes[e.a], nodes[e.b]], w = textWidth(fmtCount(e.k), 10, { family }) + 5;
    const spot = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75, 0.2, 0.8].map(f => boxAt(p.x + f * (q.x - p.x), p.y + f * (q.y - p.y), w, 12))
      .find(b => !numbers.some(o => hitsBox(b, o.box, 2)) && !nodes.some(n => hitsDisc(b, n, 2)) && !lines.some(o => o !== e && hitsLine(b, nodes[o.a], nodes[o.b], o.width / 2 + 1)));
    if (spot) numbers.push({ e, box: spot });
  }
  const numbered = numbers.length === lines.length;

  // Two rows below: what area and width mean, with the smallest and the largest that is drawn
  const ends = (list, key) => { const s = [...list].sort((a, b) => a[key] - b[key]); return s[0][key] === s.at(-1)[key] ? [s[0]] : [s[0], s.at(-1)]; };
  const legend = [
    { title: `Area = ${byStudies ? "studies" : "participants"}:`, keys: ends(nodes, "size").map(n => ({ w: 2 * n.r, h: 2 * n.r, r: n.r, text: networkTotal(n.size) })) },
    { title: "Width = studies:", keys: ends(lines, "k").map(l => ({ w: 26, h: l.width, width: l.width, text: fmtCount(l.k) })) },
  ].map(row => ({ ...row, w: textWidth(row.title, 10, { family }) + row.keys.reduce((s, k) => s + 12 + k.w + 5 + textWidth(k.text, 10, { family }), 0), h: Math.max(16, ...row.keys.map(k => k.h + 6)) }));
  const title = `Network graph — ${countOf(res.k, "study", "studies")}, ${fmtCount(t)} treatments`;

  const half = Math.max(textWidth(title, 12, { bold: true, family }), ...legend.map(r => r.w)) / 2, pad = 12;
  const left = Math.min(-half, ...placed.map(b => b.x0), ...nodes.map(n => n.x - n.r)), right = Math.max(half, ...placed.map(b => b.x1), ...nodes.map(n => n.x + n.r));
  const top = Math.min(...placed.map(b => b.y0), ...nodes.map(n => n.y - n.r)), bottom = Math.max(...placed.map(b => b.y1), ...nodes.map(n => n.y + n.r));
  const cx = Math.ceil(pad - left), cy = Math.ceil(32 - top), W = Math.ceil(cx + right + pad), legendY = Math.ceil(cy + bottom + 14), H = Math.ceil(legendY + legend[0].h + legend[1].h + 8);

  // ----------- DRAWING -----------
  setSvgSize(svg, W, H);
  svg.style("font-family", family);
  if (T.bg && T.bg !== "transparent") svg.insert("rect", ":first-child").attr("width", W).attr("height", H).attr("fill", T.bg);
  svg.append("desc").text(`${countOf(res.k, "study", "studies")}, ${t} treatments, ${countOf(lines.length, "comparison", "comparisons")} with direct evidence`);
  svg.append("text").attr("x", cx).attr("y", 18).attr("text-anchor", "middle").attr("fill", T.fg).style("font-size", FONT_SIZE.title).style("font-weight", "600").text(title);

  const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);
  const along = (sel, p, q) => sel.attr("x1", p.x).attr("y1", p.y).attr("x2", q.x).attr("y2", q.y);
  for (const e of lines) along(g.append("line").attr("class", "net-line"), nodes[e.a], nodes[e.b]).attr("stroke", T.fgMuted).attr("stroke-width", e.width);
  for (const n of nodes) g.append("circle").attr("class", "net-node").attr("cx", n.x).attr("cy", n.y).attr("r", n.r).attr("fill", T.accent);
  if (numbered) for (const { e, box } of numbers) {
    g.append("rect").attr("x", box.x0).attr("y", box.y0).attr("width", box.x1 - box.x0).attr("height", box.y1 - box.y0).attr("rx", 2).attr("fill", T.halo);
    g.append("text").attr("class", "net-count").attr("x", (box.x0 + box.x1) / 2).attr("y", (box.y0 + box.y1) / 2 + 3.5).attr("text-anchor", "middle").attr("fill", T.fg).style("font-size", FONT_SIZE.tickLabel).text(fmtCount(e.k));
  }
  for (const l of names) {
    const { n } = l, b = boxOf(l), text = g.append("text").attr("class", "net-name").attr("text-anchor", l.anchor).attr("fill", T.fg).style("font-size", FONT_SIZE.axisLabel);
    writeLines(text, l.text, l.x, l.y + l.moved, LINE_H, NAME_PX, family);
    // From a name that had to move away, or that stands about as near to another circle, a thin line to its own
    const end = { x: Math.max(b.x0, Math.min(b.x1, n.x)), y: Math.max(b.y0, Math.min(b.y1, n.y)) }, far = Math.hypot(end.x - n.x, end.y - n.y), gap = far - n.r;
    if (gap > 10 || nodes.some(o => o !== n && hitsDisc(b, o, gap + 6))) along(g.append("line").attr("class", "net-leader"), { x: n.x + (end.x - n.x) * n.r / far, y: n.y + (end.y - n.y) * n.r / far }, end).attr("stroke", T.border);
  }

  legend.forEach((row, i) => {
    let x = cx - row.w / 2;
    const y = legendY + (i ? legend[0].h : 0) + row.h / 2;
    const write = text => { svg.append("text").attr("class", "legend-text").attr("x", x).attr("y", y + 3.5).attr("fill", T.fgMuted).style("font-size", FONT_SIZE.legendLabel).text(text); x += textWidth(text, 10, { family }); };
    write(row.title);
    for (const key of row.keys) {
      x += 12;
      if (key.r) svg.append("circle").attr("class", "legend-key").attr("cx", x + key.r).attr("cy", y).attr("r", key.r).attr("fill", T.accent);
      else svg.append("line").attr("class", "legend-key").attr("x1", x).attr("x2", x + key.w).attr("y1", y).attr("y2", y).attr("stroke", T.fgMuted).attr("stroke-width", key.width);
      x += key.w + 5;
      write(key.text);
    }
  });

  // The points: circles first, then the lines from the edge of one circle to that of the other, at least 12 px wide for a mouse or a finger
  const studies = k => countOf(k, "study", "studies");
  for (const n of nodes) attachTooltip(g.append("circle").datum(n).attr("cx", n.x).attr("cy", n.y).attr("r", Math.max(n.r, 8)).attr("fill", "transparent"),
    d => `<b>${escapeHTML(d.name)}</b>: ${studies(d.k)}${byStudies ? "" : `, ${countOf(d.size, "participant", "participants")}`}`);
  for (const e of lines) {
    const [p, q] = [nodes[e.a], nodes[e.b]], d = Math.hypot(q.x - p.x, q.y - p.y), at = far => ({ x: p.x + (q.x - p.x) * far / d, y: p.y + (q.y - p.y) * far / d });
    attachTooltip(along(g.append("line").datum(e), at(Math.max(p.r, 8)), at(d - Math.max(q.r, 8))).attr("stroke", "transparent").attr("stroke-width", Math.max(e.width, 12)),
      l => `<b>${escapeHTML(nodes[l.a].name)} vs ${escapeHTML(nodes[l.b].name)}</b>: ${studies(l.k)}${l.multi ? ` (${fmtCount(l.multi)} with more than two ${args.arms.data === "effects" ? "treatments" : "arms"})` : ""}`);
  }
}

// drawNetworkForest(args, profile, options) — #networkForestPlot
//
// One row for each treatment against the reference, in the order of the tables: the network estimate with its CI, below it the prediction interval if there is one.
// Long names go on in a second line: cut off, two of them could look the same. All estimates have the same marker, because they are results of one model: there are no weights. The numbers are those of the table of estimates. The axis is the same on all pages.
export function drawNetworkForest(args, profile, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"], { res, reference, ranking } = args, M = NETWORK_MEASURES[args.measure], family = T.fontFamily, ref = res.treatments[reference];
  const svg = initSvg("#networkForestPlot", "Network forest plot", T);
  const table = networkEstimatesData(args), level = fmtLevel(args.alpha), hasPI = res.df > 0;
  const rows = networkOrder(args).filter(a => a !== reference).map((a, i) => {
    const [, k, est, ci, , pi] = table.rows[i];
    return { name: res.treatments[a], lines: wrapText(res.treatments[a], 264, parseFloat(FONT_SIZE.axisLabel), { family }), ...networkComparison(res, a, reference), k, text: `${est} ${ci}`, ci: `${est}, ${level} CI ${ci}`, pi };
  });
  const { page, totalPages, items } = paginate(rows, options);

  // ----------- LAYOUT ----------- columns as wide as all rows need, so that the pages are equally wide
  const px = parseFloat(FONT_SIZE.axisLabel), small = parseFloat(FONT_SIZE.tickLabel), LINE_H = 12, ROW_H = Math.max(hasPI ? 28 : 22, 4 + LINE_H * Math.max(...rows.map(r => r.lines.length))), PLOT_W = 400, GAP = 14;
  const heads = { name: "Treatment", k: "Direct studies", text: `${M.effect} [${level} CI]`, pi: `${level} prediction interval` };
  const column = key => Math.ceil(Math.max(textWidth(heads[key], px, { family }), ...rows.map(r => textWidth(r[key], small, { family })))) + GAP;
  const nameW = nameColumn([heads.name, ...rows.flatMap(r => r.lines)], px, T, { min: 70, gap: 16 }), kW = column("k"), x0 = nameW + kW, x1 = x0 + PLOT_W, textX = x1 + 8, piX = textX + column("text");
  const W = Math.max(hasPI ? piX + column("pi") : piX, 0) - 4, rule = 62, H = rule + items.length * ROW_H + 58, middle = (x0 + x1) / 2;
  setSvgSize(svg, W, H);
  svg.style("font-family", family);
  if (T.bg && T.bg !== "transparent") svg.insert("rect", ":first-child").attr("width", W).attr("height", H).attr("fill", T.bg);
  svg.append("desc").text(`${countOf(rows.length, "treatment", "treatments")} against ${ref}`);

  const write = (x, y, text, size, anchor = "start", fill = T.fgMuted) => svg.append("text").attr("x", x).attr("y", y).attr("text-anchor", anchor).attr("fill", fill).style("font-size", size).text(text);
  // Within the drawing, also if the name of the reference is long
  const centred = (y, before, name, after, size, bold) => {
    const pxOf = parseFloat(size), room = W - 16 - textWidth(before + after, pxOf, { bold, family }), text = before + fitText(name, room, pxOf, { bold, family }) + after, w = textWidth(text, pxOf, { bold, family }) / 2 + 8;
    return write(Math.max(w, Math.min(W - w, middle)), y, text, size, "middle", bold ? T.fg : T.fgMuted).style("font-weight", bold ? "600" : null);
  };
  centred(18, "Network estimates vs ", ref, `${ranking ? " — sorted by P-score" : ""}${totalPages > 1 ? ` (page ${page + 1} of ${totalPages})` : ""}`, FONT_SIZE.title, true);
  drawLegendRows(svg, [[{ text: `Estimate and ${level} CI`, line: { stroke: T.accent, width: 2 }, symbol: { index: 0, fill: T.accent, opacity: 1 } },
    ...(hasPI ? [{ text: "Prediction interval", line: { stroke: T.pi, width: T.piStrokeWidth, dash: T.piDash } }] : [])]], Math.min(middle, W - 160), T, 36);
  const headY = rule - 7;
  write(nameW - 8, headY, heads.name, FONT_SIZE.axisLabel, "end");
  write(nameW + kW / 2, headY, heads.k, FONT_SIZE.axisLabel, "middle");
  write(textX, headY, heads.text, FONT_SIZE.axisLabel);
  if (hasPI) write(piX, headY, heads.pi, FONT_SIZE.axisLabel);
  svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", rule).attr("y2", rule).attr("stroke", T.border).attr("stroke-width", T.headerRuleWidth);
  const end = rule + items.length * ROW_H;
  for (const x of [x0, x1]) svg.append("line").attr("x1", x).attr("x2", x).attr("y1", rule).attr("y2", end + 6).attr("stroke", T.border);

  // ----------- SCALE -----------
  // "No difference" is on the axis unless all results are far from it. The two sides are not equally long: one imprecise treatment would take half of the plot from the others
  const [lo, hi] = d3.extent(rows.flatMap(r => [r.est, r.ciLow, r.ciHigh, r.predLow, r.predHigh])), near = Math.max(lo, -hi) <= hi - lo;
  const x = d3.scaleLinear().domain(cutDomain(effectDomain([lo, hi, ...(near ? [0] : [])], { pad: 0.05, reference: false }), profile, rows.map(r => r.est))).range([x0, x1]);
  if (showsReference(x, profile)) svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", rule).attr("y2", end + 6).attr("stroke", T.border).attr("stroke-dasharray", T.nullLineDash);

  // ----------- ROWS -----------
  items.forEach((r, i) => {
    const mid = rule + (i + 0.5) * ROW_H, y = hasPI ? mid - 4 : mid, piY = mid + 6;
    const interval = (limits, yy, colour, width) => {
      const line = svg.append("line").attr("x1", atLimit(x, limits[0])).attr("x2", atLimit(x, limits[1])).attr("y1", yy).attr("y2", yy).attr("stroke", colour).attr("stroke-width", width);
      drawOpenEnds(svg, x, limits, yy, colour);
      return line;
    };
    if (hasPI) {
      const ends = endsOf(profile, r.est, r.predLow, r.predHigh);
      interval(ends, piY, T.pi, T.piStrokeWidth).attr("stroke-dasharray", T.piDash);
      ends.filter(v => !isBeyond(x, v)).forEach(v => svg.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", piY - 4).attr("y2", piY + 4).attr("stroke", T.pi).attr("stroke-width", T.piStrokeWidth));
    }
    interval(endsOf(profile, r.est, r.ciLow, r.ciHigh), y, T.accent, 2);
    svg.append("circle").attr("cx", x(r.est)).attr("cy", y).attr("r", 4).attr("fill", T.accent);

    writeLines(svg.append("text").attr("class", "net-name").attr("text-anchor", "end").attr("fill", T.fg).style("font-size", FONT_SIZE.axisLabel), r.lines, nameW - 8, mid, LINE_H, px, family);
    write(nameW + kW / 2, mid + 4, r.k, FONT_SIZE.tickLabel, "middle", T.fgSubtle);
    write(textX, mid + 4, r.text, FONT_SIZE.tickLabel, "start", T.fgSubtle);
    if (hasPI) write(piX, mid + 4, r.pi, FONT_SIZE.tickLabel, "start", T.fgSubtle);
    attachTooltip(svg.append("rect").datum(r).attr("x", x0).attr("y", mid - ROW_H / 2).attr("width", PLOT_W).attr("height", ROW_H).attr("fill", "transparent"),
      d => `<b>${escapeHTML(d.name)} vs ${escapeHTML(ref)}</b><br>${M.effect} ${d.ci}${hasPI ? `<br>${level} prediction interval ${d.pi}` : ""}<br>Direct studies: ${d.k}`);
  });

  // ----------- AXIS -----------
  const axisG = svg.append("g").attr("transform", `translate(0,${end + 6})`).call(effectAxis(d3.axisBottom, x, profile, { count: 7 }));
  styleAxis(axisG, T.border, T.fgMuted, T.axisFontSize, family, T.axisLineWidth);
  const about = `${M.ratio ? " (log scale)" : ""}${svg.select(".open-end.cut").empty() ? "" : "; arrow = limit beyond the possible values"}`;
  centred(end + 44, `${M.effect}, treatment vs `, ref, about, FONT_SIZE.axisLabel, false).attr("class", "axis-title");
  return { totalPages };
}

// drawNetworkRanks(args, options) — #networkRankPlot
//
// args.ranks (networkRanks() in network.js): one panel for each treatment, in the order of the ranking, 4 in a row, with a bar for each rank whose height is its probability, from 0 at the
// bottom to 100% in every panel. Nothing is enlarged: a bar that is too small to be seen stays so, and the whole column of a rank is its point, with the tooltip. Names are whole, in lines.
// The axis of the probabilities is written once in each row. A page holds NETWORK_RANK_PANELS.pageSize panels; all pages are as wide as each other. Without ranks the <svg> is left empty.

// The ranks that are written below the bars of a panel, each `band` px wide: every one if there is room, otherwise every 2nd, 5th, 10th..., always the first and the last
function rankTicks(t, band, px, family) {
  const half = r => textWidth(String(r), px, { family }) / 2, room = (a, b) => (b - a) * band >= half(a) + half(b) + 3;
  for (const step of [1, 2, 5, 10, 20, 50]) {
    const inner = d3.range(step, t, step).filter(r => r > 1);
    while (step > 1 && inner.length && !room(inner.at(-1), t)) inner.pop();          // the last but one gives way to the last
    const list = [1, ...inner, t];
    if (list.every((r, i) => !i || room(list[i - 1], r))) return list;
  }
  return [1, t];
}

export function drawNetworkRanks(args, options = {}) {
  if (!networkHasRankPlot(args)) { clearAndSelectSVG("#networkRankPlot"); return { totalPages: 1 }; }
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"], { res, ranks } = args, t = res.treatments.length, family = T.fontFamily;
  const svg = initSvg("#networkRankPlot", "Rankogram", T);
  const { page, totalPages, items } = paginate(networkOrder(args), { pageSize: NETWORK_RANK_PANELS.pageSize, ...options });

  // ----------- LAYOUT -----------
  const { width: PW, height: PH, columns } = NETWORK_RANK_PANELS, px = parseFloat(FONT_SIZE.axisLabel), small = parseFloat(FONT_SIZE.tickLabel);
  const LINE_H = 13, GAP = 18, LEFT = 50, RIGHT = 12, cols = Math.min(columns, t), grid = cols * PW + (cols - 1) * GAP;
  const names = items.map(a => wrapText(res.treatments[a], PW, px, { family }));
  const title = `${NETWORK_RANKS_TITLE}${totalPages > 1 ? ` (page ${page + 1} of ${totalPages})` : ""}`;
  const W = Math.ceil(Math.max(LEFT + grid + RIGHT, textWidth(title, parseFloat(FONT_SIZE.title), { bold: true, family }) + 24)), x0 = LEFT + (W - LEFT - grid - RIGHT) / 2;
  // Where the bars of each row begin: below the most lines that a name of the row has
  let y = 30;
  const tops = d3.range(Math.ceil(items.length / cols)).map(r => {
    const top = y + Math.max(...names.slice(r * cols, (r + 1) * cols).map(lines => lines.length)) * LINE_H + 6;
    y = top + PH + 28;
    return top;
  });
  const H = y + 14;
  setSvgSize(svg, W, H);
  svg.style("font-family", family);
  if (T.bg && T.bg !== "transparent") svg.insert("rect", ":first-child").attr("width", W).attr("height", H).attr("fill", T.bg);
  svg.append("desc").text(`${countOf(items.length, "panel", "panels")}, one for each treatment, each with ${t} ranks`);
  const write = (at, yy, text, size) => svg.append("text").attr("x", at).attr("y", yy).attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", size).text(text);
  write(W / 2, 18, title, FONT_SIZE.title).attr("fill", T.fg).style("font-weight", "600");

  // ----------- PANELS -----------
  const x = d3.scaleLinear().domain([0.5, t + 0.5]).range([0, PW]), yScale = d3.scaleLinear().domain([0, 1]).range([PH, 0]);
  const band = PW / t, barW = Math.min(36, 0.8 * band), ticks = rankTicks(t, band, small, family);
  items.forEach((a, i) => {
    const name = res.treatments[a], left = x0 + (i % cols) * (PW + GAP), top = tops[Math.floor(i / cols)];
    const g = svg.append("g").attr("class", "rank-panel").attr("transform", `translate(${left},${top})`);
    writeLines(g.append("text").attr("class", "net-name").attr("text-anchor", "middle").attr("fill", T.fg).style("font-size", FONT_SIZE.axisLabel), names[i], PW / 2, -6 - names[i].length * LINE_H / 2, LINE_H, px, family);
    for (const p of [0.25, 0.5, 0.75, 1]) g.append("line").attr("class", "rank-grid").attr("x1", 0).attr("x2", PW).attr("y1", yScale(p)).attr("y2", yScale(p)).attr("stroke", T.borderGrid);
    ranks.ranks[a].forEach((p, r) => g.append("rect").attr("class", "rank-bar").attr("x", x(r + 1) - barW / 2).attr("y", yScale(p)).attr("width", barW).attr("height", PH - yScale(p)).attr("fill", T.accent));
    const axes = [g.append("g").attr("transform", `translate(0,${PH})`).call(d3.axisBottom(x).tickValues(ticks).tickFormat(String).tickSizeOuter(0).tickSize(3))];
    if (i % cols === 0) axes.push(g.append("g").call(d3.axisLeft(yScale).tickValues([0, 0.25, 0.5, 0.75, 1]).tickFormat(p => `${p * 100}%`).tickSize(3)));
    for (const axis of axes) styleAxis(axis, T.border, T.fgMuted, FONT_SIZE.tickLabel, family);
    // The point of a rank is its whole column, so that also a bar of no height can be pointed at
    ranks.ranks[a].forEach((p, r) => g.append("rect").datum({ name, rank: r + 1, p }).attr("class", "rank-hit").attr("x", r * band).attr("y", 0).attr("width", band).attr("height", PH).attr("fill", "transparent"));
  });
  attachTooltip(svg.selectAll(".rank-hit"), d => `<b>${escapeHTML(d.name)}</b>, rank ${d.rank} of ${t}: ${escapeHTML(fmtWholePct(100 * d.p))}`);

  // ----------- AXIS TITLES ----------- once for all panels
  write(x0 + grid / 2, y - 2, "Rank", FONT_SIZE.axisLabel).attr("class", "axis-title");
  const middle = (tops[0] + tops.at(-1) + PH) / 2;
  write(-middle, 12, "Probability", FONT_SIZE.axisLabel).attr("class", "axis-title").attr("transform", "rotate(-90)");
  return { totalPages };
}

// drawNetworkFunnel(args, options) — #networkFunnelPlot
//
// args.funnel (networkFunnel() in network.js): one point per comparison of each study, x = its effect minus the direct estimate of the comparison, y = its SE, 0 at the top. Around 0, where every
// comparison has its centre, the funnel ± z·SE of the chosen level. The line of the test only if there is one. Up to NETWORK_FUNNEL_LOOKS comparisons each have a colour and a marker, named in
// a legend below the plot; with more, all look the same. The only study of a comparison is always at 0: a smaller, paler marker.
const funnelLook = (T, i, alone) => {
  const { index, fill, stroke } = i < 0 ? { index: 0, fill: T.bgSurfaceHover, stroke: T.fgSubtle } : groupSymbol(T, i);
  return {
    // Also without colours the first 8 differ, and no two have both the same colour and the same marker
    index: i < 0 || T.useBwShapes ? index : (i + Math.floor(i / 8)) % 8,
    fill, stroke: alone && i >= 0 && fill !== T.bg ? fill : stroke, opacity: alone ? 0.3 : 0.85, size: alone ? 32 : 64,
  };
};
export function drawNetworkFunnel(args, options = {}) {
  const T = PLOT_THEMES[options.theme] ?? PLOT_THEMES["default"], { res, funnel, alpha } = args, { points, comparisons, test } = funnel, M = NETWORK_MEASURES[args.measure], family = T.fontFamily;
  const svg = initSvg("#networkFunnelPlot", "Comparison-adjusted funnel plot", T);
  svg.style("font-family", family);
  if (!points.length) { drawNoDataPlaceholder(svg, 500, 400, funnel.error ?? "No data", T); return; }

  // ----------- LAYOUT -----------
  const W = 500, PX = 10, LINE_H = 13, z = normalCritical(alpha), hasTest = !test.reason, name = c => `${res.treatments[c.a]} vs ${res.treatments[c.b]}`;
  const named = comparisons.length <= NETWORK_FUNNEL_LOOKS, looks = new Map(comparisons.map((c, i) => [`${c.a} ${c.b}`, { c, look: funnelLook(T, named ? i : -1, c.alone) }])), of = p => looks.get(`${p.a} ${p.b}`);
  const about = wrapText(networkFunnelChoice(args), W - 40, PX, { family });
  const armLine = { stroke: T.border, width: 1, dash: "4,2" }, testLine = { stroke: T.colorWarning, width: 2, dash: "none" };
  const keys = legendRows([
    { text: `±${fmt(z, 2)} SE (${fmtLevel(alpha)})`, line: armLine },
    ...(hasTest ? [{ text: "Line of the test", line: testLine }] : []),
    ...(comparisons.some(c => c.alone) ? [{ text: "Only study of its comparison", symbol: funnelLook(T, -1, true) }] : []),
  ], W - 40);
  const aboutEnd = 18 + about.length * LINE_H, margin = { top: aboutEnd + keys.length * LEGEND_ROW_H + 14, right: 20, left: 60 }, bottom = margin.top + 310, left = margin.left, right = W - margin.right;
  // The names of the comparisons, whole, in as many columns as fit
  const KEY = 16, GAP = 14, items = !named ? [] : [...looks.values()].map(({ c, look }) => ({ look, lines: wrapText(name(c), W - 40 - KEY, PX, { family }) }));
  const itemW = KEY + Math.max(0, ...items.flatMap(d => d.lines.map(l => textWidth(l.trimEnd(), PX, { family })))), columns = Math.max(1, Math.min(items.length, Math.floor((W - 40 + GAP) / (itemW + GAP))));
  const rows = d3.range(Math.ceil(items.length / columns)).map(r => items.slice(r * columns, (r + 1) * columns)), x0 = (W - columns * itemW - (columns - 1) * GAP) / 2;
  const rowH = row => Math.max(...row.map(d => d.lines.length)) * LINE_H + 2, H = Math.ceil(bottom + 50 + d3.sum(rows, rowH) + (rows.length ? 8 : 0));

  setSvgSize(svg, W, H);
  if (T.bg && T.bg !== "transparent") svg.insert("rect", ":first-child").attr("width", W).attr("height", H).attr("fill", T.bg);
  svg.append("desc").text(`${countOf(points.length, "point", "points")} from ${countOf(funnel.counts.studies, "study", "studies")}, ${countOf(comparisons.length, "comparison", "comparisons")}`);

  // ----------- SCALES ----------- the funnel and the line of the test are whole. A difference of two effects can be beyond the values that the effect can have
  const [seMin, seMax] = d3.extent(points, p => p.se), onLine = se => test.slope + test.est * se;
  const x = d3.scaleLinear().domain(effectDomain([...points.map(p => p.x), -z * seMax, z * seMax, ...(hasTest ? [onLine(seMin), onLine(seMax)] : [])], { pad: 0.08 })).range([left, right]);
  const y = d3.scaleLinear().domain([seMax, 0]).range([bottom, margin.top]);

  // ----------- DRAWING -----------
  const line = (x1, y1, x2, y2, style) => svg.append("line").attr("x1", x(x1)).attr("y1", y(y1)).attr("x2", x(x2)).attr("y2", y(y2)).attr("stroke", style.stroke).attr("stroke-width", style.width).attr("stroke-dasharray", style.dash);
  for (const side of [-1, 1]) line(0, 0, side * z * seMax, seMax, armLine).attr("class", "funnel-arm");
  line(0, 0, 0, seMax, { stroke: T.accent, width: 1, dash: "4" }).attr("class", "funnel-pooled");

  // Below the points, which it would hide if it is steep
  if (hasTest) svg.append("path").attr("class", "funnel-test").attr("d", `M${x(onLine(seMin))},${y(seMin)} L${x(onLine(seMax))},${y(seMax)}`).attr("fill", "none").attr("stroke", testLine.stroke).attr("stroke-width", testLine.width)
    .attr("stroke-dasharray", testLine.dash);

  const axisX = svg.append("g").attr("transform", `translate(0,${bottom})`).call(effectAxis(d3.axisBottom, x, { isLog: M.ratio, isTransformedScale: M.ratio, transform: Math.exp }, { count: 7 }));
  const axisY = svg.append("g").attr("transform", `translate(${left},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(tickLabel));
  for (const axis of [axisX, axisY]) styleAxis(axis, T.border, T.fgMuted, FONT_SIZE.axisLabel, family);
  const write = (at, yy, text, size) => svg.append("text").attr("x", at).attr("y", yy).attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", size).text(text);
  write((left + right) / 2, bottom + 38, `${M.effect} ${M.ratio ? "divided by" : "minus"} the direct estimate${M.ratio ? " (log scale)" : ""}`, FONT_SIZE.axisLabel);
  write(-(margin.top + bottom) / 2, 12, `Standard error${M.ratio ? ` of the log ${M.effect.toLowerCase()}` : ""}`, FONT_SIZE.axisLabel).attr("transform", "rotate(-90)");
  write(W / 2, 18, `Comparison-adjusted funnel plot — ${countOf(funnel.counts.studies, "study", "studies")}`, FONT_SIZE.title).attr("fill", T.fg).style("font-weight", "600");
  writeLines(svg.append("text").attr("class", "funnel-choice").attr("text-anchor", "middle").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.legendLabel), about, W / 2, 20 + about.length * LINE_H / 2, LINE_H, PX, family);
  drawLegendRows(svg, keys, W / 2, T, aboutEnd + 16);

  const value = (v, size) => networkValue(M, v, size);
  const symbol = (sel, look) => sel.attr("d", d => bwSymbolPath(look(d).index, look(d).size)).attr("fill", d => look(d).fill).attr("fill-opacity", d => look(d).opacity).attr("stroke", d => look(d).stroke);
  attachTooltip(symbol(svg.selectAll(".funnel-point").data(points).enter().append("path").attr("class", "funnel-point").attr("transform", p => `translate(${x(p.x)},${y(p.se)})`), p => of(p).look),
    p => `<b>${escapeHTML(p.name)}</b><br>${escapeHTML(name(p))}<br>${M.effect}: ${value(p.effect, p.se)}<br>Direct estimate: ${value(p.centre, p.se)}<br>${M.ratio ? "Ratio of the two" : "Difference"}: ${value(p.x, p.se)}`
      + `<br>SE${M.ratio ? " (log scale)" : ""}: ${fmtSE(p.se)}${of(p).c.alone ? "<br>Only study of this comparison" : ""}`);

  let top = bottom + 56;
  for (const row of rows) {
    row.forEach((d, i) => {
      const at = x0 + i * (itemW + GAP);
      symbol(svg.append("path").datum(d.look).attr("class", "legend-key").attr("transform", `translate(${at + 5},${top})`), look => look);
      writeLines(svg.append("text").attr("class", "legend-text").attr("text-anchor", "start").attr("fill", T.fgMuted).style("font-size", FONT_SIZE.legendLabel), d.lines, at + KEY, top + (d.lines.length - 1) * LINE_H / 2, LINE_H, PX, family);
    });
    top += rowH(row);
  }
}
