// =============================================================================
// ui-state.js — DOM → data helpers: row validation, soft warnings, session gather
//
// No imports from ui.js — avoids circular dependency.
// =============================================================================

import { convertGroup } from "../core/convert.js";
import { fmtEst, fmtSE } from "../core/format.js";
import { buildSession } from "../io/session.js";
import { effectProfiles, getProfile } from "../core/profiles.js";
import { cellNumber, cellProblem, isMissingText } from "./ui-settings.js";

// What is typed in a cell: nothing in one that shows a calculated mean or SD. Everything that reads the table uses this
export const typedValue = input => input.dataset.from ? "" : input.value;

// A row in which nothing is typed. It is ignored: no messages, not analysed, not saved
export function isEmptyRow(row) {
  return !usedGroups(row).length && [...row.querySelectorAll("input")].every(input => typedValue(input).trim() === "");
}

// The effect type whose columns the rows of the table have. Rows are read by this, never by the selector: its value
// changes before the table does.
export function tableType() {
  return document.getElementById("inputTable").dataset.type || document.getElementById("effectType").value;
}

// ---------------- MEANS AND SDS FROM A MEDIAN, SE OR CI ----------------
// What a study reports in place of a mean or SD (its summary) belongs to the row, not to cells of its own:
//   row._summary = { [key of the group]: { min, q1, med, q3, max, se, lo, hi, level, dist: texts as typed; anyway: true } }
// A group without one is left out. Set it with setSummary() (ui-table.js). The mean and SD that come out of it are shown in
// their normal cells, which are then read-only and say in data-from where the value is from ("se", "ci" or "quantiles").
// The number itself, at full precision, is in what convertRow() returns: a study is never calculated from the text of the cell.

// The texts that hold a number, and their names in messages
export const SUMMARY_FIELDS = { min: "minimum", q1: "q1", med: "median", q3: "q3", max: "maximum", se: "SE",
  lo: "lower limit of the CI", hi: "upper limit of the CI", level: "level of the CI" };

// The groups of the effect type of the table for which the row has a summary
const usedGroups = row => row._summary ? (getProfile(tableType())?.groups ?? []).filter(group => row._summary[group.key]) : [];

/**
 * Mean and SD of one group from typed texts.
 * @param {object} group    one of the `groups` of an effect type
 * @param {object} cells    { mean, sd, n }: what is typed in these cells
 * @param {object} summary  one group of row._summary
 * @returns what convertGroup() returns, with the mean left out if the effect type has none, and
 *   values   the numbers of the summary, with the level that applies to the CI
 *   dist     as given, or "normal"
 *   at       the input that the problem is about ("n1"), or null if it is about the summary
 */
export function convertTexts(group, cells, summary) {
  const values = {}, typed = {}, unreadable = [], dist = isMissingText(summary.dist ?? "") ? "normal" : summary.dist.trim();
  const no = (problem, at = null) => ({ mean: NaN, sd: NaN, meanFrom: null, sdFrom: null, skew: null, warning: null, problem, at, values, dist });
  for (const [field, name] of Object.entries(SUMMARY_FIELDS)) {
    const text = summary[field] ?? "", x = cellNumber(text);
    if (Number.isFinite(x)) values[field] = x;
    else if (!isMissingText(text)) unreadable.push(cellProblem(name, text));
  }
  if (unreadable.length) return no(unreadable.join("; "));
  if ("lo" in values || "hi" in values) values.level ??= 95; else delete values.level;

  // A cell that cannot be read is not the same as an empty one, which would be filled
  for (const what of ["mean", "sd", "n"].filter(what => group[what])) {
    const text = cells[what], x = cellNumber(text);
    if (Number.isFinite(x)) typed[what] = x;
    else if (!isMissingText(text)) return no(cellProblem(group[what], text), group[what]);
    else if (what === "n") return no(`${group.n} is missing`, group.n);
  }
  const result = { ...convertGroup({ ...values, ...typed, dist, anyway: summary.anyway === true, needsMean: !!group.mean }), at: null, values, dist };
  return group.mean ? result : { ...result, mean: NaN, meanFrom: null };
}

// Shows a calculated value in its cell, or empties a cell that no longer has one (from: null)
function showCalculated(input, from, text, leaving) {
  if (!from) {
    if (!input.dataset.from) return;
    input.value = "";
    input.readOnly = false;
    delete input.dataset.from;
    input.removeAttribute("title");
    return;
  }
  // The user has just emptied this cell, perhaps to type another value: it is filled when the focus leaves it
  if (!input.dataset.from && input === document.activeElement && input !== leaving) return;
  if (input.value !== text) input.value = text;
  input.readOnly = true;
  input.title = "Calculated from a median, SE or CI. Click or press Enter to change it.";
  if (input.dataset.from !== from) input.dataset.from = from;
}

// Puts a value that the user has entered elsewhere into a cell, which may show a calculated one. convertRow() is then needed
export function typeInCell(input, text) {
  showCalculated(input, null);
  input.value = text;
}

/**
 * Calculates the means and SDs of a row that has summaries, and shows them in their cells.
 * @param {HTMLInputElement} [leaving]  the cell that is losing the focus
 * @returns one entry per group with a summary: what convertTexts() returns, with `group` and `calculated`: { [input]: number }
 */
export function convertRow(row, leaving) {
  const profile = getProfile(tableType()), used = new Set(usedGroups(row));
  if (!profile?.groups || !(used.size || row.querySelector("input[data-from]"))) return [];
  const inputs = row.querySelectorAll("input"), results = [];
  for (const group of profile.groups) {
    const cells = Object.fromEntries(["mean", "sd", "n"].filter(what => group[what]).map(what => [what, inputs[profile.inputs.indexOf(group[what]) + 1]]));
    const result = used.has(group) ? convertTexts(group, Object.fromEntries(Object.entries(cells).map(([what, input]) => [what, typedValue(input)])), row._summary[group.key]) : null;
    const calculated = {};
    for (const what of ["mean", "sd"].filter(what => cells[what])) {
      const from = result?.[`${what}From`] ?? null, isNew = from !== null && from !== "reported";
      if (isNew) calculated[group[what]] = result[what];
      showCalculated(cells[what], isNew ? from : null, isNew ? what === "mean" ? fmtEst(result.mean, result.sd) : fmtSE(result.sd) : "", leaving);
    }
    if (result) results.push({ ...result, group, calculated });
  }
  return results;
}

// A problem or warning about the summary of a group, to be used in a sentence: without the full stop at the end
export const ofGroup = (group, text) => `${group.name ? `${group.name}: ` : ""}${text.replace(/\.$/, "")}`;

// ---------------- VALIDATE ROW ----------------
// converted: what convertRow() returns for this row
export function validateRow(row, converted = convertRow(row)) {
  const type    = tableType();
  const profile = getProfile(type);
  const inputs  = row.querySelectorAll("input");

  // Clear previous error state on all inputs.
  inputs.forEach(input => input.classList.remove("input-error"));

  if (!profile || isEmptyRow(row)) {
    row.dataset.validationErrors = "{}";
    row.classList.remove("row-error");
    return true;
  }

  // Build a study object from the effect-column inputs (skip label, group, cluster, moderators).
  const studyObj = {}, typed = {}, calculated = Object.assign({}, ...converted.map(c => c.calculated));
  inputs.forEach((input, idx) => {
    if (idx === 0 || input.classList.contains("group") || input.classList.contains("cluster") || "mod" in input.dataset) return;
    const key = profile.inputs[idx - 1];
    if (key in calculated) { studyObj[key] = calculated[key]; return; }
    const val = input.value.trim();
    typed[key] = val;
    studyObj[key] = profile.rawInputs?.has(key) ? val : cellNumber(val);
  });

  // Delegate to the profile's validate function.
  const errors = { ...profile.validate(studyObj).errors };

  // Say what is wrong with what is in the cell. Also for an optional number, which must not be replaced by its default
  // because it cannot be read. NA, as R writes a missing value, is the same as an empty cell.
  for (const [key, val] of Object.entries(typed)) {
    const missing = isMissingText(val);
    if (missing && errors[key]) errors[key] = `${key} is missing`;
    else if (!missing && !profile.rawInputs?.has(key) && !Number.isFinite(cellNumber(val)))
      errors[key] = cellProblem(key, val);
  }

  // The problem of a summary takes the place of "m1 is missing": the cells that it leaves empty are marked, without a message
  const unfilled = new Set();
  for (const { group, problem, at } of converted) {
    if (!problem) continue;
    for (const key of [group.mean, group.sd].filter(Boolean)) if (isMissingText(typed[key])) { unfilled.add(key); delete errors[key]; }
    if (at) errors[at] ??= problem; else errors[`summary ${group.key}`] = ofGroup(group, problem);
  }
  const valid = Object.keys(errors).length === 0;

  // Mark individual inputs whose key has an error.
  inputs.forEach((input, idx) => {
    if (idx === 0 || input.classList.contains("group") || input.classList.contains("cluster") || "mod" in input.dataset) return;
    const key = profile.inputs[idx - 1];
    if (errors[key] || unfilled.has(key)) input.classList.add("input-error");
  });

  row.dataset.validationErrors = JSON.stringify(errors);
  row.classList.toggle("row-error", !valid);

  // Continuous moderator inputs: highlight non-numeric values visually.
  // Does not affect study inclusion — NaN mods are handled downstream by regression.
  inputs.forEach(input => {
    if (!("mod" in input.dataset) || input.dataset.modType !== "continuous") return;
    const val = input.value.trim();
    if (!isMissingText(val) && !Number.isFinite(cellNumber(val))) input.classList.add("input-error");
  });

  return valid;
}

// ---------------- SOFT WARNINGS ----------------
export function getSoftWarnings(studyInput, type, label) {
  return getProfile(type)?.softWarnings(studyInput, label) ?? [];
}

// Value of a moderator in a table row. Read by name: the order of the columns can differ from that of the moderators.
export function readModValue(row, name) {
  return [...row.cells].find(c => c.dataset.mod === name)?.querySelector("input")?.value ?? "";
}

// Within-cluster correlation for RVE. 0 is a valid choice, so no `|| 0.8`.
export function readRveRho() {
  const rho = parseFloat(document.getElementById("rveRho")?.value);
  return isFinite(rho) ? rho : 0.8;
}

// ---------------- SESSION SCHEMA ----------------

// Gather the current UI state into a versioned session object.
// Schema is defined in session.js.
export function gatherSessionState(mods, scaleMods, ixs, robState) {
  const type    = tableType();
  const profile = effectProfiles[type];

  const settings = {
    effectType:      type,
    tauMethod:       document.getElementById("tauMethod").value,
    ciMethod:        document.getElementById("ciMethod").value,
    ciLevel:         document.getElementById("ciLevel").value,
    cumulativeOrder: document.getElementById("cumulativeOrder").value,
    useTrimFill:     document.getElementById("useTrimFill").checked,
    tfEstimator:     document.getElementById("tfEstimator").value,
    useTFAdjusted:   document.getElementById("useTFAdjusted").checked,
    // Bayesian priors. Typed settings are saved as they are shown, also if they cannot be used
    bayesMu0:        document.getElementById("bayesMu0").value,
    bayesSigmaMu:    document.getElementById("bayesSigmaMu").value,
    bayesSigmaTau:   document.getElementById("bayesSigmaTau").value,
    // Vevea-Hedges selection model
    selMode:         document.getElementById("selMode")?.value      ?? "sensitivity",
    selPreset:       document.getElementById("selPreset")?.value    ?? "moderate1",
    selWeightFn:     document.getElementById("selWeightFn")?.value  ?? "stepfun",
    selSides:        document.getElementById("selSides")?.value     ?? "1",
    selCuts:         document.getElementById("selCuts")?.value      ?? "0.025, 0.05, 0.10, 0.25, 0.50, 1.0",
    selWeights:      document.getElementById("selWeights")?.value   ?? "1, 1, 1, 1, 1, 1",
    selDirection:    document.getElementById("selDirection")?.value ?? "auto",
    // Display / reporting settings
    mccMethod:       document.getElementById("mccMethod")?.value    ?? "none",
    clusterCorrection: document.getElementById("clusterCorrection").value,
    rveRho:           readRveRho(),
    rveMode:          document.getElementById("rveWeighting")?.value ?? "corr",
    threeLevelMethod: document.getElementById("threeLevelMethod")?.value ?? "REML",
    fsnTrivial:       document.getElementById("fsnTrivial").value,
  };

  const savedModerators = mods.map(m => ({ name: m.name, type: m.type, transform: m.transform || "linear" }));
  const savedScaleModerators = scaleMods.map(m => ({ name: m.name, type: m.type, transform: m.transform || "linear" }));
  const savedInteractions = (ixs ?? []).map(ix => ({ name: ix.name, termA: ix.termA, termB: ix.termB }));

  const studies = [];
  document.querySelectorAll("#inputTable tr").forEach((r, i) => {
    if (i === 0) return; // skip header
    if (r.classList.contains("row-pending-delete")) return; // skip pending deletions
    const inputs = [...r.querySelectorAll("input")];
    // inputs order: Study, ...profile.inputs, Group, Cluster, ...moderators
    const study = inputs[0]?.value ?? "";
    const effectInputs = {};
    profile.inputs.forEach((col, idx) => {
      effectInputs[col] = inputs[idx + 1] ? typedValue(inputs[idx + 1]) : "";
    });
    const group   = inputs[profile.inputs.length + 1]?.value ?? "";
    const cluster = inputs[profile.inputs.length + 2]?.value ?? "";
    const modValues = Object.create(null);                 // a moderator may be named "__proto__"
    [...mods, ...scaleMods].forEach(m => { modValues[m.name] = readModValue(r, m.name); });
    const kept = r._kept && Object.keys(r._kept).length ? { ...r._kept } : null;   // of another effect type
    const summary = r._summary ?? null;                                            // also that of another effect type

    // Skip completely empty rows
    const allVals = [study, ...Object.values(effectInputs), group, cluster, ...Object.values(modValues)];
    if (!kept && !summary && allVals.every(v => v === "")) return;

    studies.push({ study, inputs: effectInputs, group, cluster, moderators: modValues, ...(kept && { kept }), ...(summary && { summary }) });
  });

  return buildSession(settings, savedModerators, studies, robState, savedScaleModerators, savedInteractions);
}
