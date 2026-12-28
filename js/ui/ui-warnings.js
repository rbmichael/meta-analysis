// =============================================================================
// ui-warnings.js — Shared validation-panel primitives (leaf module)
//
// No ui.js import — avoids circular dependency.
// Both Standard and Multivariate modes call renderWarningBlocks so styling
// and glyph conventions stay identical across modes.
// =============================================================================

import { escapeHTML } from "../core/utils-html.js";
import { announceSettled } from "./ui-a11y.js";

/**
 * Render error + warning blocks into a DOM element.
 * @param {HTMLElement} targetEl
 * @param {{ errors?: string[], warnings?: string[], hint?: string }} blocks — pre-escaped HTML strings
 */
export function renderWarningBlocks(targetEl, { errors = [], warnings = [], hint = "" }) {
  let html = hint ? `<p class="input-hint">${hint}</p>` : "";
  if (errors.length)
    html += `<div class="validation-block validation-block--error">${errors.map(m => `<div>❌ ${m}</div>`).join("")}</div>`;
  if (warnings.length)
    html += `<div class="validation-block validation-block--warning">${warnings.map(m => `<div>⚠ ${m}</div>`).join("")}</div>`;
  targetEl.innerHTML = html;

  // Said once the typing has stopped, and only when the messages have changed; of many, the first three
  const messages = [...targetEl.querySelectorAll(".validation-block > div")].map(el => el.textContent.slice(2).trim());
  const rest = messages.length - 3;
  announceSettled(targetEl.id, messages.slice(0, 3).join(" ") + (rest > 0 ? ` And ${rest} more below the table.` : ""));
}

// ── Texts for a table without input (plain text) ─────────────────────────────

// Below a table in which nothing is typed
export const EMPTY_HINT    = "Type one study per row, or import a CSV file. Then click Run.";
export const EMPTY_HINT_MV = "Type one row per study and outcome, or import a CSV file. Then click Run.";

// Below the rows that are left out, if one of them lacks only a mean or SD of a group
export const CONVERT_HINT = "Does a study report a median, SE or CI instead of a mean or SD? Click ± in its row to enter it.";

// Run with only empty rows
export const NOTHING_TO_RUN = "Nothing to analyse yet: type your studies into the table, or import a CSV file.";

// ── Message builders (return pre-escaped HTML strings) ────────────────────────

// The problems of one row, said once each: "a, b and c are missing" instead of three times "is missing"
export function describeProblems(problems) {
  const unique = [...new Set(problems)], missing = [], other = [];
  for (const p of unique) {
    const m = /^(.+) is missing$/.exec(p);
    if (m) missing.push(m[1]); else other.push(p);
  }
  if (missing.length)
    other.unshift(missing.length === 1 ? `${missing[0]} is missing` : `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)} are missing`);
  return other.join("; ");
}

export const msgExcluded = (label, reason) =>
  `${escapeHTML(label)}: ${escapeHTML(reason)}. This row is left out.`;

export const msgNonNumericMod = (label, value, modName) =>
  `${escapeHTML(label)}: ${escapeHTML(modName)} is “${escapeHTML(value)}”, which is not a number. This row is left out of the meta-regression.`;

export const msgRepeatedOutcome = (label) =>
  `${escapeHTML(label)}: a second row with this Study ID and Outcome ID. Only the first one is used.`;

// Values that a change of effect type took off the screen. keys: as from keyOf() in ui-table.js; groups: names of the groups
// for which a median, SE or CI was entered (`groups` in profiles.js)
const KEPT_NAMES = { r: "r (correlation)", r_pre_post: "r (pre-post)", p: "p (number of predictors)", p_group1: "p (proportion in group 1)" };
const listed = names => names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
export const msgKept = (keys, groups = []) => [
  keys.length && `Values typed under ${escapeHTML(listed(keys.map(k => KEPT_NAMES[k] ?? k)))} are not used by this effect type. They are kept, and come back with an effect type that has ${keys.length === 1 ? "this column" : "these columns"}.`,
  groups.length && `The median, SE or CI entered for ${escapeHTML(listed(groups.map(name => name || "a single group")))} is not used by this effect type. It is kept, and comes back with an effect type that has ${groups.length === 1 ? "this group" : "these groups"}.`,
].filter(Boolean).join(" ");

export const msgLoneGroup = (group, label) =>
  `Group “${escapeHTML(group)}” has only one study (${escapeHTML(label)}).`;

const msgFewStudies = (minK, context) =>
  `Fewer than ${minK} studies — ${context}`;

const msgTinyVariance = () =>
  "One or more studies have extremely small variance (may inflate weights)";

// Plain text, like the other warnings of collectStudies(): updateValidationWarnings() escapes them
export const msgMinVarClamp = (label) =>
  `${label}: the variance is set to 1e-8, the lowest that the app uses. The study can get a very large weight, and trim-and-fill can find another number of missing studies.`;

/**
 * Shared analysis-level pre-checks: no-studies, k<minK, k<3 bias-test, tiny vi.
 *
 * @param {{ studies: object[], minK?: number, biasTests?: boolean, skipTinyVi?: boolean }} opts
 *   studies   — valid study/row objects, each with a .vi field
 *   minK      — minimum k for "not meaningful" warning (default 2)
 *   biasTests — when false, skips the Egger/Begg/FAT-PET k<3 warning (use for MV)
 * @returns {{ errors: string[], warnings: string[] }} pre-escaped HTML strings
 */
export function analysisChecks({ studies, minK = 2, biasTests = true, skipTinyVi = false }) {
  const errors = [], warnings = [];
  const k = studies.length;
  if (k === 0) {
    errors.push("No study can be analysed yet: complete or correct at least one row.");
  } else {
    if (k < minK) warnings.push(msgFewStudies(minK, "meta-analysis not meaningful"));
    else if (biasTests && k < 3) warnings.push(msgFewStudies(3, "Egger / Begg / FAT-PET tests require ≥ 3 studies"));
    if (!skipTinyVi && studies.some(s => s.vi <= 1e-8)) warnings.push(msgTinyVariance());
  }
  return { errors, warnings };
}
