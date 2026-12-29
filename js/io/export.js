// =============================================================================
// export.js — SVG, PNG, and TIFF plot export
// =============================================================================
// Exports
//
//   serializeSVG(svgEl) → string
//     Clone + self-contained SVG string (shared by report.js, docx.js).
//
//   liveSVG(id) → string
//     The plot now in the results, serialized, or "" if it is empty or hidden.
//
//   plotShown(id) → boolean
//     Is there a plot with this id in the results?
//
//   collectPagedSVGs(svgId, drawFn, drawArgs, options) → string[]
//     Render every page of a paginated plot into SVG strings.
//     Replaces the three near-identical collectors that lived in report.js.
//
//   withLightColours(fn), hasLightColours()
//     For Word and print: colours of the light app, also when it is dark.
//     An HTML report saved from the dark app keeps its colours on screen, but each colour of a plot also has its light version, for
//     printing: --print-fill, --print-stroke and --print-color, used by reportCSS() in report.js.
//
//   exportSVG(svgEl, filename)
//     Clones the SVG, makes it self-contained, and downloads it as a .svg file.
//
//   exportPNG(svgEl, filename, scale)
//     Same clone + self-contained step, then rasterises via <canvas> at `scale`×
//     resolution (default 3×) and downloads the result as a .png file.
//
//   exportTIFF(svgEl, filename, scale)
//     Same SVG-to-canvas pipeline as exportPNG, but encodes the pixel data as
//     an uncompressed RGB TIFF via tiff.js.  DPI metadata is written as
//     scale × 96 so that the file reports the correct physical resolution to
//     Photoshop, Preview, and journal submission portals.  Alpha is dropped
//     (3-channel RGB) as most portals reject alpha-channel rasters.
//     Falls back to SVG export if the canvas cannot be read (e.g. taint).
//
// Self-contained SVG pipeline (shared by all three exports)
// -----------------------------------------------------
//   1. Deep-clone the live SVG element (never mutates the DOM).
//   2. Resolve all CSS custom property references (var(--xxx)) in fill/stroke
//      attributes and inline styles, replacing them with computed hex/rgba
//      values.  This is required for standalone SVG files and PNG rasterisation,
//      because both operate outside the page's CSS cascade.
//   3. Add a background rect if the SVG does not already have one (journal
//      presets embed their own white rect via drawForest(); the default theme
//      does not, so a dark fallback rect is injected here).
//
// Dependencies: io.js (downloadBlob, downloadBlobObject), tiff.js (encodeTIFF), png.js (pngWithDpi)
// =============================================================================

import { downloadBlob, downloadBlobObject } from "./io.js";
import { encodeTIFF } from "./tiff.js";
import { pngWithDpi } from "./png.js";
import { xmlSafe } from "../core/utils-html.js";

// Regex that matches a single var(--token) reference (one level, no fallback).
const VAR_RE = /var\(\s*(--[\w-]+)\s*\)/g;

// resolveCSSColor(cssExpr) → string
// Resolves a CSS expression (e.g. "var(--bg-base)", "light-dark(#fff,#000)") to
// a concrete colour string by routing it through a temporary in-document element.
//
// WHY: CSS custom properties that use light-dark() are stored as their literal
// declaration value.  getComputedStyle(root).getPropertyValue("--tok") therefore
// returns "light-dark(#ffffff, #050506)" — not the resolved colour.  Setting
// `color: var(--tok)` on a real element forces the browser to evaluate light-dark()
// in the current color-scheme context and return a plain rgb() / rgba() value.
//
// The resolved colour is always valid in SVG presentation attributes and inline
// styles, unlike the raw light-dark() token which SVG renderers do not evaluate.
let onPaper = false;                    // inside withLightColours()
function resolveCSSColor(cssExpr) {
  const el = document.createElement("span");
  el.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
  if (onPaper) el.dataset.theme = "light";
  document.body.appendChild(el);
  el.style.color = cssExpr;
  const resolved = getComputedStyle(el).color;  // always rgb() / rgba()
  document.body.removeChild(el);
  return resolved || "";
}

// withLightColours(fn) → what fn returns
// The plots that fn serializes get the colours of the light app: a Word file and a print are white, also when the app is dark.
// Only what fn does before its first await.
export function withLightColours(fn) {
  const before = onPaper;
  onPaper = true;
  try { return fn(); } finally { onPaper = before; }
}
export const hasLightColours = () => onPaper || document.documentElement.dataset.theme === "light";

// Derive the current page background colour from the app's active theme so
// SVG exports match what the user sees (light or dark).
function currentBgColour() {
  return resolveCSSColor("var(--bg-base)") || "#121212";
}

// ----------- helpers (exported for report.js) -----------

// resolveThemeVars(svgEl)
// Walks every descendant of svgEl and replaces var(--xxx) references in
// `fill` and `stroke` attributes, and in the fill/stroke/color properties of
// any inline `style` attribute, with the computed colour value.
//
// Uses resolveCSSColor() per token so that light-dark() and other CSS functions
// are evaluated correctly in the current color-scheme context.  Results are
// cached by token name to avoid repeated DOM touches.
//
// Must be called on the *clone* (not the live SVG) so the live DOM is not
// mutated.
// alsoForPrint: also write the colours of the light app, see withLightColours()
function resolveThemeVars(svgEl, alsoForPrint = false) {
  function resolver() {
    const cache = new Map();
    const resolveToken = prop => {
      if (!cache.has(prop)) cache.set(prop, resolveCSSColor(`var(${prop})`));
      return cache.get(prop);
    };
    return val => val.replace(VAR_RE, (orig, prop) => resolveToken(prop) || orig);
  }
  const resolveVal = resolver(), lightVal = resolver();
  const setPrint = (el, prop, val) => { if (alsoForPrint) el.style.setProperty(`--print-${prop}`, withLightColours(() => lightVal(val))); };

  svgEl.querySelectorAll("*").forEach(el => {
    // Presentation attributes (set by D3 via .attr())
    ["fill", "stroke"].forEach(attr => {
      const val = el.getAttribute(attr);
      if (val && val.includes("var(")) {
        el.setAttribute(attr, resolveVal(val));
        setPrint(el, attr, val);
      }
    });

    // Inline style properties (set by D3 via .style() or by the SVG renderer)
    if (el.style) {
      ["fill", "stroke", "color"].forEach(prop => {
        const val = el.style.getPropertyValue(prop);
        if (val && val.includes("var(")) {
          el.style.setProperty(prop, resolveVal(val));
          setPrint(el, prop, val);
        }
      });
    }
  });
}

// hasEmbeddedBackground(svgEl)
// Returns true when the SVG's first child is a <rect> covering the full
// viewport — i.e. a background rect injected by drawForest() for journal
// presets.  Used to avoid stacking a redundant dark rect behind it.
function hasEmbeddedBackground(svgEl) {
  const first = svgEl.firstElementChild;
  if (!first || first.tagName.toLowerCase() !== "rect") return false;
  const w = first.getAttribute("width");
  const h = first.getAttribute("height");
  // drawForest sets explicit pixel dimensions; treat any explicit non-% value as present
  return w && h && !w.includes("%") && !h.includes("%");
}

// The Tab stop of a plot belongs to the page, where the arrow keys go from point to point: a file has no such keys, and
// its one stop would be the point that was visited last.
function cloneWithoutTabStops(svgEl) {
  const clone = svgEl.cloneNode(true);
  clone.querySelectorAll("[tabindex]").forEach(el => el.removeAttribute("tabindex"));
  return clone;
}

// Prepare a cloned, self-contained SVG element ready for serialisation.
function prepareSVGClone(svgEl) {
  const clone = cloneWithoutTabStops(svgEl);

  // Required for standalone SVG files and for the canvas data-URL technique.
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  // Step 2: resolve CSS vars before anything else so that the background-
  // detection below sees resolved fill values, not var(--bg) strings.
  resolveThemeVars(clone);

  // Step 3: inject a dark background only when the SVG has no embedded rect.
  // Journal presets insert their own rect (white/explicit colour) inside
  // drawForest(); the default theme does not, so we add a dark fallback here.
  if (!hasEmbeddedBackground(clone)) {
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("width",  clone.getAttribute("width")  || "100%");
    bg.setAttribute("height", clone.getAttribute("height") || "100%");
    bg.setAttribute("fill",   currentBgColour());
    clone.insertBefore(bg, clone.firstChild);
  }

  return clone;
}

// Serialize a live SVG element to a self-contained SVG string.
// Shared by report.js (HTML report) and docx.js (OOXML export) so both
// produce identical output — resolves CSS vars, injects background if absent,
// and sets explicit width/height from getBoundingClientRect when not present.
export function serializeSVG(svgEl) {
  if (!svgEl) return "";
  const clone = cloneWithoutTabStops(svgEl);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const w = clone.getAttribute("width")  || String(svgEl.getBoundingClientRect().width);
  const h = clone.getAttribute("height") || String(svgEl.getBoundingClientRect().height);
  clone.setAttribute("width",  w);
  clone.setAttribute("height", h);
  const alsoForPrint = !hasLightColours();
  resolveThemeVars(clone, alsoForPrint);
  if (!hasEmbeddedBackground(clone)) {
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("width",  "100%");
    bg.setAttribute("height", "100%");
    bg.setAttribute("fill", currentBgColour());
    if (alsoForPrint) bg.style.setProperty("--print-fill", withLightColours(currentBgColour));
    clone.insertBefore(bg, clone.firstChild);
  }
  return xmlSafe(new XMLSerializer().serializeToString(clone));
}

// The plot with this id for a report, or "" if there is none. A plot that no longer applies (L'Abbé after
// a change of effect type, say) is hidden but keeps its drawing, so hidden plots must be left out.
// A section that is only collapsed counts as shown.
export const liveSVG = id => plotShown(id) ? serializeSVG(document.getElementById(id)) : "";
export function plotShown(id) {
  const el = document.getElementById(id);
  return Boolean(el?.childElementCount) && ![".plot-block", ".results-section"].some(s => el.closest(s)?.style.display === "none");
}

// Render every page of a paginated plot into SVG strings.
// drawFn is called as drawFn(...drawArgs, { ...options, page: p }).
// The originally-displayed page is restored before returning.
export function collectPagedSVGs(svgId, drawFn, drawArgs, options) {
  const svgEl = document.getElementById(svgId);
  if (!svgEl) return [];
  const svgs = [];
  let totalPages = 1;
  try {
    ({ totalPages } = drawFn(...drawArgs, { ...options, page: 0 }));
    svgs.push(serializeSVG(svgEl));
  } catch (e) {
    console.error(`collectPagedSVGs(${svgId}): failed to render page 0`, e);
    return [];
  }
  for (let p = 1; p < totalPages; p++) {
    try {
      drawFn(...drawArgs, { ...options, page: p });
      svgs.push(serializeSVG(svgEl));
    } catch (e) {
      console.error(`collectPagedSVGs(${svgId}): failed to render page ${p}`, e);
    }
  }
  try {
    drawFn(...drawArgs, { ...options, page: options.currentPage ?? 0 });
  } catch (e) {
    console.error(`collectPagedSVGs(${svgId}): failed to restore page`, e);
  }
  return svgs;
}

// ----------- public API -----------

// Download the given SVG element as a .svg file.
export function exportSVG(svgEl, filename = "plot.svg") {
  if (!svgEl) return;

  const svgStr = xmlSafe(new XMLSerializer().serializeToString(prepareSVGClone(svgEl)));
  downloadBlob(svgStr, filename, "image/svg+xml;charset=utf-8");
}

// rasteriseSVG(svgEl, scale) → Promise<{canvas, ctx, w, h}>
// Shared rasterisation step used by both exportPNG and exportTIFF.
// Returns a Promise that resolves once the SVG image has been drawn onto the
// canvas, or rejects on load error.
function rasteriseSVG(svgEl, scale) {
  const w = +svgEl.getAttribute("width")  || svgEl.getBoundingClientRect().width;
  const h = +svgEl.getAttribute("height") || svgEl.getBoundingClientRect().height;

  const clone  = prepareSVGClone(svgEl);
  const svgStr = xmlSafe(new XMLSerializer().serializeToString(clone));

  // UTF-8 encoding handles non-ASCII characters in study labels.
  const svgDataURL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);

  const canvas  = document.createElement("canvas");
  canvas.width  = w * scale;
  canvas.height = h * scale;

  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, 0, 0); resolve({ canvas, ctx, w: canvas.width, h: canvas.height }); };
    img.onerror = reject;
    img.src = svgDataURL;
  });
}

// Download the given SVG element as a .png file.
// scale controls output resolution (3 = 3× the SVG's pixel dimensions, 288 dpi).
// The dpi, scale × 96, is written into the file.
export function exportPNG(svgEl, filename = "plot.png", scale = 3) {
  if (!svgEl) return;

  rasteriseSVG(svgEl, scale).then(({ canvas }) => {
    canvas.toBlob(async blob => {
      if (!blob) {
        console.error("exportPNG: canvas.toBlob returned null. Falling back to SVG export.");
        exportSVG(svgEl, filename.replace(/\.png$/i, ".svg"));
        return;
      }
      const bytes = pngWithDpi(new Uint8Array(await blob.arrayBuffer()), scale * 96);
      downloadBlobObject(new Blob([bytes], { type: "image/png" }), filename);
    }, "image/png");
  }).catch(() => {
    console.error("exportPNG: failed to rasterise SVG. Falling back to SVG export.");
    exportSVG(svgEl, filename.replace(/\.png$/i, ".svg"));
  });
}

// Download the given SVG element as an uncompressed RGB TIFF file.
// scale controls output resolution; dpi metadata is written as scale × 96 so
// that Photoshop, Preview, and journal submission portals report the correct
// physical resolution.  Alpha is dropped (3-channel RGB).
export function exportTIFF(svgEl, filename = "plot.tif", scale = 3) {
  if (!svgEl) return;

  const dpi = Math.round(scale * 96);

  rasteriseSVG(svgEl, scale).then(({ canvas, w, h }) => {
    const rgba = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const blob = encodeTIFF(w, h, rgba, dpi);
    downloadBlobObject(blob, filename);
  }).catch(() => {
    console.error("exportTIFF: failed to rasterise SVG. Falling back to SVG export.");
    exportSVG(svgEl, filename.replace(/\.tiff?$/i, ".svg"));
  });
}
