// =============================================================================
// ui-mode.js — the mode of the app, such as Standard or Multivariate
//
// Leaf module (no imports), so that every other one can read the mode. There is one mode at a time, and only setMode()
// changes it, together with what the page shows: an element with data-for-mode in index.html is shown only in that mode,
// and an area of the results with data-results-of only after a run in that mode. The buttons that choose a mode have data-mode.
//
// What an action such as Run does in each mode is in defineModes() in ui.js. Code that depends on the mode takes it from
// there, or compares with one mode by name: never "if not Multivariate, then Standard".
// =============================================================================

let modes = {};
let current = "standard";

/**
 * The modes that exist, and what each does: { name: { action: value } }. Every mode must have the same actions.
 */
export function defineModes(table) {
  const actions = new Set(Object.values(table).flatMap(Object.keys));
  for (const [mode, own] of Object.entries(table)) for (const action of actions)
    if (!(action in own)) throw new Error(`Mode "${mode}" lacks "${action}"`);
  modes = table;
}

export const currentMode = () => current;
export const isMode = mode => typeof mode === "string" && Object.hasOwn(modes, mode);

/** What the mode does; by default the current one. An unknown mode is an error, never another mode in its place. */
export function modeActions(mode = current) {
  if (!isMode(mode)) throw new Error(`Unknown mode: ${mode}`);
  return modes[mode];
}

/** Changes the mode, and shows and hides what belongs to it. An unknown mode is an error, and changes nothing. */
export function setMode(mode) {
  if (!isMode(mode)) throw new Error(`Unknown mode: ${mode}`);
  current = mode;
  document.querySelectorAll("#analysisModeTabs [data-mode]").forEach(button => {
    button.classList.toggle("active", button.dataset.mode === mode);
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  });
  document.querySelectorAll("[data-for-mode]").forEach(el => { el.style.display = el.dataset.forMode === mode ? "" : "none"; });
}

// ── Results ──────────────────────────────────────────────────────────────────
// They stay when the mode changes, until the next run. A section without data-results-of belongs to Standard mode.
const resultAreas = () => document.querySelectorAll(".results-section, [data-results-of]");

/** Before the results of a run in this mode are written: shows its areas, closed, and hides those of the other modes. */
export function showResultsOf(mode) {
  resultAreas().forEach(el => {
    el.removeAttribute("open");
    el.style.display = (el.dataset.resultsOf ?? "standard") === mode ? "" : "none";
  });
}

export function hideResults() {
  resultAreas().forEach(el => { el.style.display = "none"; });
}
