// =============================================================================
// format.js — How every number is shown (plain-text output)
// =============================================================================
// One function per kind of number, for the screen, the plots and both reports. They only format: what is saved in a session or a CSV file
// keeps full precision. All return plain text. Callers that build HTML must apply escHTML() to any output that may contain '<' or '>'
// (fmtP, fmtP_APA, fmtWeight). OOXML callers (docx.js) use the plain-text values directly; xmlEsc() handles XML escaping downstream.
//
// All of them: "—" for no value, never "-0.000", a hyphen-minus as the sign (so that numbers can be copied into R or a spreadsheet), and
// from 1,000,000 up the form "1.08 × 10¹⁶" (but see fmtReported).
//
// Exports
// -------
//   fmt(v, d)          — d decimals, by default 3: test statistics, Cook's D, hat values, correlations, covariances, log-likelihood
//   fmtEst(v, size)    — effects, SEs, limits, coefficients, τ, τ²: 3 decimals, but a value below 0.001 gets its first two
//                        significant digits ("0.00021"), and below 1e-6 the scientific form; "∞" / "-∞" without a limit.
//                        size: what v is judged against, such as the SE of a coefficient. A rounding error of it shows as 0.000
//   fmtBy(size), fmtSE — fmtEst() with that size, for a coefficient and its limits; an SE above 0 is always shown
//   fmtVar(v, typical) — a variance from an optimiser: "0.000" if negligible next to the typical sampling variance of the same data
//   fmtSigned(v, size) — fmtEst() with "+", for a difference
//   fmtInterval(lo, hi, one) — "[lo, hi]", each with `one` (fmtEst)
//   fmtReported(v)     — a typed number, to say what a study reports: all its digits, without zeros at the end ("0.0125", "1234567"). Not for a
//                        calculated one, whose rounding errors it would show. "1.5 × 10⁻⁷" only below 1e-6 and from 1e21 up
//   fmtPct(v)          — I², shrinkage, rates, R²: 1 decimal and %
//   fmtWeight(w)       — as fmtPct(), but "<0.1%" for a weight above 0 that would be 0.0%
//   fmtWholePct(v)     — a simulated probability in %: a whole number, and "<1%" and ">99%" at the ends, never 0% or 100%
//   fmtIC(v)           — AIC, BIC, AICc: 2 decimals
//   fmtCount(n)        — whole number, such as a fail-safe N
//   fmtBF(bf)          — Bayes factor: scientific from 1,000 up and below 0.001
//   fmtP(p)            — p in a table column, APA style: ".043", "< .001", "> .999"
//   fmtP_APA(p)        — p in running text: "= .043", "< .001", "> .999"
//   fmtLevel(alpha)    — confidence level: "95%", "99.5%"
//   escHTML(s)         — HTML-escape a string for safe innerHTML insertion
// =============================================================================

const NONE = "—";
// A rounding error: below this part of the size it is judged against. Where no size is known, below NOISE, such as the mean of -0.1 and 0.1
const RELATIVE_NOISE = 1e-10, NOISE = 1e-12;
// A variance below this part of the typical sampling variance would give an I² below 0.01%. An optimiser does not find 0 exactly
const NEGLIGIBLE_VARIANCE = 1e-4;

const hasValue = v => v !== null && v !== "" && isFinite(v);
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
// "1.08 × 10¹⁶", with non-breaking spaces and superscript characters, so that it works as text in HTML, SVG and Word
function scientific(v) {
  return timesPowerOfTen(...v.toExponential(2).split("e"));
}
function timesPowerOfTen(mantissa, exponent) {
  return `${mantissa}\u00a0×\u00a010${exponent < 0 ? "⁻" : ""}${[...String(Math.abs(exponent))].map(c => SUPERSCRIPT[c]).join("")}`;
}

export function fmt(v, d = 3) {
  if (!hasValue(v)) return NONE;
  const x = +v, s = x.toFixed(d);
  if (Math.abs(+s) >= 1e6) return scientific(x);
  return +s === 0 ? (0).toFixed(d) : s;
}

export function fmtEst(v, size) {
  if (v === Infinity) return "∞";
  if (v === -Infinity) return "-∞";
  if (hasValue(v) && (size >= 0 ? Math.abs(v) <= RELATIVE_NOISE * size : Math.abs(v) < NOISE)) return fmt(0);
  if (!hasValue(v) || +v === 0 || Math.abs(v) >= 0.001) return fmt(v);
  if (Math.abs(v) < 1e-6) return scientific(+v);
  const rounded = (+v).toExponential(1);
  if (Math.abs(rounded) >= 0.001) return fmt(v);
  return (+rounded).toFixed(1 - rounded.split("e")[1]);
}

export const fmtBy = size => v => fmtEst(v, size);
export const fmtSE = fmtBy(0);

export const negligibleVar = (v, typical) => Math.abs(v) < NEGLIGIBLE_VARIANCE * typical;
export const fmtVar = (v, typical) => hasValue(v) && negligibleVar(v, typical) ? fmt(0) : fmtSE(v);

export function fmtSigned(v, size) {
  const s = fmtEst(v, size);
  return hasValue(v) && s !== "0.000" && !s.startsWith("-") ? "+" + s : s;
}

export const fmtInterval = (lo, hi, one = fmtEst) => `[${one(lo)}, ${one(hi)}]`;

export function fmtReported(v) {
  if (!hasValue(v)) return NONE;
  const [mantissa, exponent] = String(+v).split("e");                    // the shortest text that gives the number back
  return exponent === undefined ? mantissa : timesPowerOfTen(mantissa, exponent);
}

export const fmtPct = v => hasValue(v) ? fmt(v, 1) + "%" : NONE;

export const fmtWeight = w => w > 0 && fmt(w, 1) === "0.0" ? "<0.1%" : fmtPct(w);

export const fmtWholePct = v => !hasValue(v) ? NONE : Math.round(v) < 1 ? "<1%" : Math.round(v) > 99 ? ">99%" : `${Math.round(v)}%`;

export const fmtIC = v => fmt(v, 2);

export function fmtCount(n) {
  if (!hasValue(n)) return NONE;
  return Math.abs(n) >= 1e6 ? scientific(+n) : String(Math.round(n));
}

export function fmtBF(bf) {
  if (bf === Infinity) return "∞";
  if (hasValue(bf) && bf > 0 && (bf < 0.001 || +(+bf).toFixed(3) >= 1000)) return scientific(+bf);
  return fmt(bf);
}

// APA 7th edition: three decimals without a leading zero, and neither .000 nor 1.000
export function fmtP(p) {
  if (!hasValue(p)) return NONE;
  if (p < 0.001) return "< .001";
  const s = (+p).toFixed(3);
  return s === "1.000" ? "> .999" : s.replace(/^0\./, ".");
}

export function fmtP_APA(p) {
  const s = fmtP(p);
  return s.startsWith("<") || s.startsWith(">") ? s : "= " + s;
}

export const fmtLevel = alpha => `${+(100 * (1 - alpha)).toFixed(4)}%`;

export { escapeHTML as escHTML } from "./utils-html.js";
