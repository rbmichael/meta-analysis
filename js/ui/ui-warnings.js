// =============================================================================
// ui-warnings.js — Shared validation-panel primitives (leaf module)
//
// No ui.js import — avoids circular dependency.
// All modes call renderWarningBlocks so styling
// and glyph conventions stay identical across modes.
// =============================================================================

import { fmtEst, fmtSE } from "../core/format.js";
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

export const EMPTY_HINT_NETWORK = "Type one row per study and treatment, or import a CSV file. Then click Run.";
export const EMPTY_HINT_EFFECTS = "Type one row per comparison, or import a CSV file. Then click Run.";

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
// for which a median, SE or CI was entered (`groups` in profiles.js); by: what the columns depend on
const KEPT_NAMES = { r: "r (correlation)", r_pre_post: "r (pre-post)", p: "p (number of predictors)", p_group1: "p (proportion in group 1)" };
const listed = names => names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
export const msgKept = (keys, groups = [], by = "effect type") => [
  keys.length && `Values typed under ${escapeHTML(listed(keys.map(k => KEPT_NAMES[k] ?? k)))} are not used by this ${by}. They are kept, and come back with ${by === "measure" ? "a" : "an"} ${by} that has ${keys.length === 1 ? "this column" : "these columns"}.`,
  groups.length && `The median, SE or CI entered for ${escapeHTML(listed(groups.map(name => name || "a single group")))} is not used by this effect type. It is kept, and comes back with an effect type that has ${groups.length === 1 ? "this group" : "these groups"}.`,
].filter(Boolean).join(" ");

// ── Network mode ──
const quoted = names => listed(names.map(name => `“${escapeHTML(name)}”`));
const RATIOS = { OR: "odds ratio", RR: "risk ratio", IRR: "rate ratio", HR: "hazard ratio" };
const isRatio = measure => Object.hasOwn(RATIOS, measure);

// Why a file with one row per comparison cannot be imported: its column of the effect is te or yi, and the measure is a ratio. column: its name. Plain text
export const msgLogColumn = (column, measure) =>
  `The file cannot be imported as ${RATIOS[measure]}s: in files like this, the column “${column}” holds the logarithms of ratios, and this table needs the ${measure} itself. If the numbers are differences, choose RD, MD or SMD under Measure. If you have the ratios, put them in a column named “${measure.toLowerCase()}”, with their CI as ratios or the SE of their logarithm.`;

// Rows of the kind of data that is not shown. data: their kind; locked: the measure allows only the other one
export const msgRowsNotShown = (count, data, locked) => {
  const [one, name] = [count === 1, data === "arms" ? "study arms" : "reported effects"];
  const choose = `choose ${data === "arms" ? "Study arms" : "Reported effects"} under Data`;
  return `${count} ${one ? "row" : "rows"} of ${name} ${one ? "is" : "are"} kept but not shown. To see ${one ? "it" : "them"}, ${locked ? `first choose another measure, then ${choose}` : choose}.`;
};

export const msgArmTwice = (study, treatment) =>
  `${escapeHTML(study)}: more than one row with the treatment “${escapeHTML(treatment)}”. A study can have only one arm per treatment.`;

// reason: as from networkArms() in network.js. Plain text
export const studyLeftOutReason = (reason, measure) => ({
  few_arms:   "a comparison needs two arms with complete data",
  no_events:  `no arm has events, so the study says nothing about the ${RATIOS[measure]}`,
  all_events: `in every arm all participants have the event, so the study says nothing about the ${RATIOS[measure]}`,
  extreme:    "the numbers are too large or too small to calculate with",
}[reason]);
export const msgStudyLeftOut = (study, reason, measure) => `${escapeHTML(study)}: ${studyLeftOutReason(reason, measure)}. This study is left out.`;

// forReport, here and below: the text for a report, which cannot say what to do on the page
export const msgArmLeftOut = (label, reason) => `${escapeHTML(label)}: ${escapeHTML(reason)}. This arm is left out.`;

// Reported effects, one row per comparison. A row that cannot be used leaves its whole study out; alone: is it the only row of its study?
export const msgRowLeftOut = (label, reason) => `${escapeHTML(label)}: ${escapeHTML(reason)}. This comparison is left out.`;
export const msgBadComparison = (label, reason, alone) =>
  `${escapeHTML(label)}: ${escapeHTML(reason)}. This study is left out${alone ? "" : ", because one of its comparisons cannot be used"}.`;

export const msgPairTwice = (study, a, b) =>
  `${escapeHTML(study)}: more than one row compares “${escapeHTML(a)}” and “${escapeHTML(b)}”. A study can have only one row for a pair of treatments, in either direction.`;

// Why a study is left out. Plain text. left: an entry of leftOut of networkContrasts() in network.js, its `rows` being { pair: "A vs B", effect, ci_lo, ci_hi, se: as typed, seCI }[]
export function effectsLeftOutReason({ reason, rows, missing, arms }, measure) {
  const MOST = 6, each = text => rows.map(text).join("; ");
  const some = names => names.length <= MOST ? listed(names) : `${names.slice(0, MOST).join(", ")} and ${names.length - MOST} other ${names.length - MOST === 1 ? "pair" : "pairs"}`;
  switch (reason) {
    case "outside_ci": return each(r => `the ${measure} of ${r.pair}, ${r.effect}, is outside its 95% CI (${r.ci_lo} to ${r.ci_hi})`);
    case "se_differs": return each(r => `the SE and the 95% CI of ${r.pair} differ by more than 10%: the SE is ${r.se}, but the CI (${r.ci_lo} to ${r.ci_hi}) gives an SE of ${fmtSE(r.seCI)}${isRatio(measure) ? ` for the logarithm of the ${measure}` : ""}`);
    case "missing_pair": return `there is no row for ${some(missing.map(pair => pair.join(" vs ")))}, and a study needs a row for every pair of its treatments`;
    case "contradictory": return `the SEs of its comparisons (${listed(arms)}) contradict each other, because of a wrong number or of rounding: one study cannot have them all`;
    case "extreme": return `the numbers of ${listed(rows.map(r => r.pair))} are too large or too small to calculate with`;
  }
}
const LEFT_OUT_ADVICE = {
  se_differs: measure => ` Correct them, or clear one of the two: the SE or both limits of the CI. The other is then used.${isRatio(measure) ? ` The SE must be that of the logarithm of the ${measure}.` : ""}`,
  contradictory: () => " Check the SEs and CIs, and type them with more decimals if the study gives them.",
};
export const msgEffectsLeftOut = (left, measure, forReport = false) =>
  `${escapeHTML(left.study)}: ${escapeHTML(effectsLeftOutReason(left, measure))}. This study is left out.${forReport ? "" : LEFT_OUT_ADVICE[left.reason]?.(measure) ?? ""}`;

// studies: { study, misfit }[]
export const msgMisfits = studies =>
  `In a study with three treatments or more, the effect of one pair follows from the effects of the others. Here they do not fit together, by more than rounding to two decimals explains: ${studies.map(s => `${escapeHTML(s.study)} (up to ${fmtEst(s.misfit)} SE)`).join(", ")}. ${studies.length === 1 ? "The study is" : "These studies are"} used, with the effects that fit the reported ones best. Check the values.`;

export const msgTreatmentsLeftOut = names =>
  `Not in the network, because no study that is used has ${names.length === 1 ? "it" : "them"}: ${names.map(escapeHTML).join(", ")}.`;

// what: "treatments" or "studies"
export const msgAlike = (names, what, forReport = false) =>
  `${quoted(names)} are read as different ${what}, but the names differ only in capitals or spaces.${forReport ? "" : " If they are the same, write them the same way."}`;

export const msgZeroCells = (studies, measure) =>
  `${measure === "IRR" ? "An arm has no events, so 0.5 is added to the events of all arms" : "In an arm nobody or everybody has the event, so 0.5 is added to the numbers with and without the event in all arms"}: ${studies.map(escapeHTML).join(", ")}.`;

export const msgLowVariances = studies =>
  `The variance is set to 1e-8, the lowest that the app uses, and the study can get a very large weight: ${studies.map(escapeHTML).join(", ")}.`;

export const msgTwoTreatments = (forReport = false) =>
  `The network has only two treatments, so this is an ordinary meta-analysis.${forReport ? "" : " Standard mode has more for it, such as more tests for small-study effects."}`;

export const msgNoReference = (chosen, used, inTable, forReport = false) =>
  `The reference treatment “${escapeHTML(chosen)}” is ${inTable ? "in no study that is used" : forReport ? "not in the data" : "not in the table"}. The results use “${escapeHTML(used)}” instead${forReport ? "" : ", until you choose another one"}.`;

export const msgNoT = () =>
  "The network has no degrees of freedom left, so there is no t-distribution to use. The intervals use the normal distribution.";

export const msgNotRanked = () =>
  "The treatments are not ranked. Choose under Better whether small or large values are better, then click Run.";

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
