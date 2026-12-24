// =============================================================================
// ui-state.js — DOM → data helpers: row validation, soft warnings, session gather
//
// Extracted from ui.js (item 4.2.2 of TECHNICAL IMPROVEMENT ROADMAP).
// No imports from ui.js — avoids circular dependency.
// =============================================================================

import { buildSession } from "../io/session.js";
import { effectProfiles, getProfile } from "../core/profiles.js";
import { cellNumber, cellProblem, isMissingText } from "./ui-settings.js";

// A row in which nothing is typed. It is ignored: no messages, not analysed, not saved
export function isEmptyRow(row) {
  return [...row.querySelectorAll("input")].every(input => input.value.trim() === "");
}

// The effect type whose columns the rows of the table have. Rows are read by this, never by the selector: its value
// changes before the table does.
export function tableType() {
  return document.getElementById("inputTable").dataset.type || document.getElementById("effectType").value;
}

// ---------------- VALIDATE ROW ----------------
export function validateRow(row) {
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
  const studyObj = {}, typed = {};
  inputs.forEach((input, idx) => {
    if (idx === 0 || input.classList.contains("group") || input.classList.contains("cluster") || "mod" in input.dataset) return;
    const key = profile.inputs[idx - 1];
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
  const valid = Object.keys(errors).length === 0;

  // Mark individual inputs whose key has an error.
  inputs.forEach((input, idx) => {
    if (idx === 0 || input.classList.contains("group") || input.classList.contains("cluster") || "mod" in input.dataset) return;
    const key = profile.inputs[idx - 1];
    if (errors[key]) input.classList.add("input-error");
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
    rveRho:           readRveRho(),
    rveMode:          document.getElementById("rveWeighting")?.value ?? "corr",
    threeLevelMethod: document.getElementById("threeLevelMethod")?.value ?? "REML",
    fsnTrivial:       document.getElementById("fsnTrivial").value,
    fsnDirection:     document.getElementById("fsnDirection")?.value ?? "auto",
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
      effectInputs[col] = inputs[idx + 1]?.value ?? "";
    });
    const group   = inputs[profile.inputs.length + 1]?.value ?? "";
    const cluster = inputs[profile.inputs.length + 2]?.value ?? "";
    const modValues = Object.create(null);                 // a moderator may be named "__proto__"
    [...mods, ...scaleMods].forEach(m => { modValues[m.name] = readModValue(r, m.name); });
    const kept = r._kept && Object.keys(r._kept).length ? { ...r._kept } : null;   // of another effect type

    // Skip completely empty rows
    const allVals = [study, ...Object.values(effectInputs), group, cluster, ...Object.values(modValues)];
    if (!kept && allVals.every(v => v === "")) return;

    studies.push({ study, inputs: effectInputs, group, cluster, moderators: modValues, ...(kept && { kept }) });
  });

  return buildSession(settings, savedModerators, studies, robState, savedScaleModerators, savedInteractions);
}
