// =============================================================================
// utils-html.js — HTML string utilities (no imports, no DOM access)
//
// Leaf module: safe to import from any other module without circular risk.
// =============================================================================

export function escapeHTML(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// A text from a file can hold characters that XML does not allow (control characters, a lone half of a surrogate
// pair). One of them makes a Word report or an SVG file unreadable, so they are left out.
export function xmlSafe(s) {
  return String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "");
}
