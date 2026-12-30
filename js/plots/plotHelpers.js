// =============================================================================
// plotHelpers.js — widths of texts, axes of effect sizes, and room for labels
// =============================================================================
// Shared by plots.js and by the forest plots of Multivariate mode (ui-mv.js).
// Leaf module: no imports. D3 is a global, as in plots.js.
//
//   textWidth(text, px, { bold, family })       width in px
//   fitText(text, maxPx, px, { bold, family })  the text, or as much of it as fits with "…"
//   wrapText(text, maxPx, px, { bold, family }) the whole text in lines, for a name that must not be cut off
//   nameColumn(names, px, T, options)           width for a column of names
//   effectDomain(values, { pad, reference })    ends of an axis of effects
//   cutDomain(domain, profile, points)          the same, within the values that the measure can have
//   effectTicks(scale, profile, options)        positions and labels of its ticks
//   placeLabels(points, options)                where names can stand beside points
// =============================================================================

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

// Measured on a canvas, which also works while the plot is in a closed section. Without one (Node, old browsers): an
// estimate that is rather too wide, with full-width characters (Chinese, Japanese, Korean) as wide as the font is high.
let _measure;
function measureContext() {
  if (_measure === undefined) {
    try { _measure = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(1, 1).getContext("2d") : null; }
    catch { _measure = null; }
  }
  return _measure;
}
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u;
function estimatedEm(ch) {
  if (/\p{M}|\p{Cf}/u.test(ch)) return 0;                                 // an accent that sits on the letter before it
  if (WIDE.test(ch)) return 1;
  if (/[WM@%m—]/.test(ch)) return 0.95;
  if (/[iljtfI.,:;'|!()[\] ]/.test(ch)) return 0.36;
  return /\p{Lu}|\d/u.test(ch) ? 0.68 : 0.57;
}

export function textWidth(text, px, { bold = false, family = SANS } = {}) {
  const s = String(text ?? ""), ctx = measureContext();
  if (ctx) {
    ctx.font = `${bold ? "bold " : ""}${px}px ${family}`;
    return ctx.measureText(s).width;
  }
  return [...s].reduce((w, ch) => w + estimatedEm(ch), 0) * px * (bold ? 1.08 : 1);
}

// Cut between whole characters: an accent stays with its letter
const graphemes = s => typeof Intl.Segmenter === "function"
  ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].map(g => g.segment)
  : s.match(/\P{M}\p{M}*/gu) ?? [...s];

export function fitText(text, maxPx, px, options) {
  const s = String(text ?? "");
  if (textWidth(s, px, options) <= maxPx) return s;
  const parts = graphemes(s);
  let lo = 1, hi = parts.length;                                          // the most characters that fit with "…"; at least one
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (textWidth(parts.slice(0, mid).join("").trimEnd() + "…", px, options) <= maxPx) lo = mid; else hi = mid - 1;
  }
  return parts.slice(0, lo).join("").trimEnd() + "…";
}

// Broken at spaces, and within a word only if the word alone is too wide. A line keeps the space at its end, so that the lines together are the text
export function wrapText(text, maxPx, px, options) {
  const fits = s => textWidth(s.trimEnd(), px, options) <= maxPx, lines = [""];
  for (const word of String(text ?? "").match(/\S+\s*/g) ?? []) {
    if (fits(lines.at(-1) + word)) { lines[lines.length - 1] += word; continue; }
    if (lines.at(-1)) lines.push("");
    for (const part of fits(word) ? [word] : graphemes(word)) if (fits(lines.at(-1) + part) || !lines.at(-1)) lines[lines.length - 1] += part; else lines.push(part);
  }
  return lines;
}

// Width for a column of these names (px high, in the font of theme T): as they need, up to 280. gap: the space beside the names
const MAX_NAME_W = 280;
export const nameColumn = (names, px, T, { min = 60, gap = 14, bold = false } = {}) =>
  Math.ceil(Math.max(min, Math.min(MAX_NAME_W, names.reduce((w, name) => Math.max(w, textWidth(name, px, { bold, family: T.fontFamily })), 0) + gap)));

// ── Axes of effects ─────────────────────────────────────────────────────────

// Around the reference value (no effect, 0) on both sides alike, so that the sides can be compared. Not if there is none,
// or if the values are so far from it that they would take less than a third of the axis: then around the values.
export function effectDomain(values, { pad = 0.1, reference = true } = {}) {
  const v = values.filter(Number.isFinite);
  if (!v.length) return [-1, 1];
  const lo = Math.min(...v), hi = Math.max(...v), far = Math.max(Math.abs(lo), Math.abs(hi));
  if (reference && far === 0) return [-1, 1];
  if (reference && hi - lo >= 2 * far * (1 + pad) / 3) return [-far * (1 + pad), far * (1 + pad)];
  if (reference && hi === lo) return [-far * (1 + pad), far * (1 + pad)]; // one value: its distance from no effect
  const by = (hi - lo) * pad || Math.abs(hi) * pad || 1;
  return [lo - by, hi + by];
}

// An axis does not go on beyond the values that the measure can have (axisRange in profiles.js): there is no proportion below 0, and the
// back-transform of an arcsine or of Fisher's z of R stays the same there. Only a point can be beyond, such as a study imputed by trim-and-fill.
export function cutDomain([d0, d1], profile, points = []) {
  const [lo, hi] = profile?.axisRange ?? [-Infinity, Infinity], p = points.filter(Number.isFinite);
  return [Math.max(d0, Math.min(lo, ...p)), Math.min(d1, Math.max(hi, ...p))];
}

// A tick as short as it can be, without the noise of rounding: 0.00002 is 2e-5, not 0
export function tickLabel(v) {
  const x = +v.toPrecision(8), size = Math.abs(x);
  if (x !== 0 && (size < 1e-4 || size >= 1e6)) return x.toExponential().replace("e+", "e");
  return String(x);
}

const LOG_STEPS = [[1, 1.5, 2, 3, 5, 7], [1, 2, 5], [1, 3], [1]];         // in a decade, from fine to coarse
const CLOSE_TO_A_LIMIT = [0.001, 0.005, 0.01, 0.05, 0.95, 0.99, 0.995, 0.999];

// Ticks at round numbers of the scale that is shown, such as 0.2, 0.5, 1, 2, 5 for a ratio. On a transformed scale they are
// not evenly spaced. horizontal: false for a vertical axis, where labels need less room.
// None is outside profile.axisRange, within which every transform is monotone.
// → { values: on the analysis scale, label: value → text }
export function effectTicks(scale, profile, { count = 6, px = 11, horizontal = true } = {}) {
  const transform = profile?.transform ?? (x => x);
  const [d0, d1] = cutDomain(scale.domain(), profile);
  const plain = () => ({ values: scale.ticks(count).filter(v => v >= d0 && v <= d1), label: v => { const t = transform(v); return Number.isFinite(t) ? tickLabel(+t.toPrecision(3)) : ""; } });
  if (!profile?.isTransformedScale) return { ...plain(), label: tickLabel };
  const t0 = transform(d0), t1 = transform(d1);
  // So wide that an end is 0 or infinite as a number, such as exp(−1140), a limit of p-uniform with one study: powers of ten, from their exponents
  if (profile.isLog && !(t0 > 0 && t1 < Infinity)) {
    for (let n = count; n >= 1; n--) {
      const list = d3.ticks(d0 / Math.LN10, d1 / Math.LN10, n).map(e => ({ v: e * Math.LN10, text: e === 0 ? "1" : `1e${e}` }));
      if (list.every((tick, i) => !i || (horizontal ? Math.abs(scale(tick.v) - scale(list[i - 1].v)) >= (textWidth(tick.text, px) + textWidth(list[i - 1].text, px)) / 2 + 10 : true)))
        return { values: list.map(tick => tick.v), label: v => list.find(tick => tick.v === v)?.text ?? "" };
    }
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t0 === t1) return plain();
  const lo = Math.min(t0, t1), hi = Math.max(t0, t1), rising = t1 > t0;
  // The value whose back-transform is t
  const back = t => {
    if (profile.isLog) return Math.log(t);
    let a = d0, b = d1;
    for (let i = 0; i < 60; i++) { const mid = (a + b) / 2; if ((transform(mid) < t) === rising) a = mid; else b = mid; }
    return (a + b) / 2;
  };
  const at = t => ({ t, v: back(t), text: tickLabel(t) });
  const room = (a, b, gap = 10) => {
    const between = Math.abs(scale(a.v) - scale(b.v));
    return horizontal ? between >= (textWidth(a.text, px) + textWidth(b.text, px)) / 2 + gap : between >= 1.7 * px + gap / 10;
  };
  const allFit = list => list.every((tick, i) => !i || room(list[i - 1], tick, 10));
  const done = list => {
    const texts = new Map(list.map(tick => [tick.v, tick.text]));
    return { values: list.map(tick => tick.v), label: v => texts.get(v) ?? "" };
  };

  if (profile.isLog && lo > 0) {
    const from = Math.floor(Math.log10(lo)), to = Math.ceil(Math.log10(hi)), max = Math.max(count + 2, 8);
    const decades = every => d3.range(from, to + 1).filter(e => e % every === 0);
    for (const [steps, every] of [...LOG_STEPS.map(s => [s, 1]), [[1], 2], [[1], 3], [[1], 5], [[1], 10], [[1], 25], [[1], 50]]) {
      const list = decades(every).flatMap(e => steps.map(s => +(s * 10 ** e).toPrecision(3))).filter(t => t >= lo * (1 - 1e-9) && t <= hi * (1 + 1e-9)).map(at);
      if (list.length >= 3 && list.length <= max && allFit(list)) return done(list);
    }
  }
  // A short stretch of a log axis, or another scale: evenly spaced round numbers as far as there is room, from the reference value outwards
  const nice = n => d3.ticks(lo, hi, n);
  if (profile.isLog) {
    for (let n = count + 2; n >= 2; n--) { const list = nice(n).map(at); if (list.length >= 2 && allFit(list)) return done(list); }
    return plain();
  }
  const near = CLOSE_TO_A_LIMIT.flatMap(t => [t, -t]).filter(t => t > lo && t < hi && hi <= 1 && lo >= -1);
  const all = [...new Set([...nice(10), ...near])].sort((a, b) => a - b).map(at).filter(tick => Number.isFinite(tick.v));
  const start = Math.max(0, all.findIndex(tick => tick.t === 0 || tick.t === 0.5));
  let kept;
  for (let gap = 10; !kept || kept.length > count + 4; gap += 10) {
    kept = [all[start]];
    for (let i = start + 1; i < all.length; i++) if (room(kept.at(-1), all[i], gap)) kept.push(all[i]);
    for (let i = start - 1; i >= 0; i--) if (room(kept[0], all[i], gap)) kept.unshift(all[i]);
  }
  return all.length >= 2 && kept.length >= 2 ? done(kept) : plain();
}

// ── Names beside points ─────────────────────────────────────────────────────
// points: { x, y, r, text, rank }; without a text, only its place counts. A name stands to the right of its point, or else to
// the left, above or below, where it covers no other name and no other point. Those with a higher rank choose first;
// a name without room is left out (the tooltip has it). → [{ point, text, x, y, anchor }]
export function placeLabels(points, { width, height, px = 9, maxPx = 130, max = 25, family } = {}) {
  const taken = [], out = [];
  const hits = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const discs = points.map(p => ({ p, x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r }));
  for (const p of points.filter(p => p.text).sort((a, b) => b.rank - a.rank).slice(0, max)) {
    const text = fitText(p.text, maxPx, px, { family }), w = textWidth(text, px, { family }), half = px * 0.55;
    const spots = [
      { x: p.x + p.r + 3, y: p.y, anchor: "start" }, { x: p.x - p.r - 3, y: p.y, anchor: "end" },
      { x: p.x, y: p.y - p.r - half - 2, anchor: "middle" }, { x: p.x, y: p.y + p.r + half + 2, anchor: "middle" },
    ];
    for (const s of spots) {
      const x0 = s.anchor === "start" ? s.x : s.anchor === "end" ? s.x - w : s.x - w / 2;
      const box = { x0, x1: x0 + w, y0: s.y - half, y1: s.y + half };
      if (box.x0 < 0 || box.x1 > width || box.y0 < 0 || box.y1 > height) continue;
      if (taken.some(b => hits(b, box)) || discs.some(d => d.p !== p && hits(d, box))) continue;
      taken.push(box);
      out.push({ point: p, text, x: s.x, y: s.y + px * 0.35, anchor: s.anchor });
      break;
    }
  }
  return out;
}
