// ================= SESSION SCHEMA =================
// Single source of truth for the session file format.
//
// Schema (version 1):
//   version       — integer, bumped on breaking changes
//   settings      — UI controls that govern analysis behaviour:
//                     effectType, tauMethod, ciMethod, ciLevel, cumulativeOrder,
//                     useTrimFill, tfEstimator, useTFAdjusted,
//                     bayesMu0, bayesSigmaMu, bayesSigmaTau    (Bayesian priors),
//                     selMode, selPreset, selWeightFn,
//                     selSides, selCuts, selWeights,
//                     selDirection ("auto" | "positive" | "negative")   (selection model),
//                     mccMethod                                 (multiple-comparison correction),
//                     clusterCorrection                         ("CR2" | "CR1" — correction of the cluster-robust SEs),
//                     rveRho                                    (RVE within-cluster correlation),
//                     rveMode                                   ("corr" | "hier" — RVE weighting mode),
//                     threeLevelMethod                          ("REML" | "ML" — three-level estimation),
//                     fsnTrivial                                (Orwin trivial threshold, default 0.1)
//                     Typed settings (bayesMu0, bayesSigmaMu, bayesSigmaTau, fsnTrivial, selCuts, selWeights, mv.rho)
//                     are saved as the text in the field, also if it cannot be used. Numbers are accepted.
//   moderators    — array of { name, type } objects
//   interactions  — array of { name, termA, termB } interaction term specs
//   mode          — "standard" | "mv" | "network": the mode that was shown (up to 1.13.0 in mv.active, see sessionMode())
//   studies       — array of { study, inputs: {col: value}, group, cluster, moderators: {name: value},
//                     kept?: {col: value},    (typed for another effect type, in columns that this one lacks)
//                     summary?: { [group]: { min, q1, med, q3, iqr, max, se, lo, hi, level, dist, anyway } } }
//                     What the study reports in place of a mean or SD. Group: "1", "2", "pre", "post" or "" (`groups` in
//                     profiles.js). The texts as typed; anyway: true. The mean and SD calculated from it are "" in inputs.
//   mv            — the data and settings of Multivariate mode, whatever the mode (up to 1.3.1 only present when MV data exists):
//                     struct, method, ciMethod ("normal"|"t"), slopes, rho,
//                     moderators: string[],
//                     rows: { study_id, outcome_id, yi, vi, mods: {name: value} }[] (up to 1.3.1 without mods: {…yi, vi, name: value})
//   network       — the data and settings of Network mode, whatever the mode (absent up to 1.13.0):
//                     data ("arms"|"effects": the kind of data that was shown; absent up to 1.14.0, when there were only arms),
//                     measure ("OR"|"RR"|"RD"|"MD"|"SMD"|"IRR"|"HR"; HR only with effects), method ("REML"|"ML"|"DL"|"PM"), ciMethod ("normal"|"t"),
//                     reference (name of a treatment, "" for the first one of the table), direction ("small"|"large": which values are better; "" if not chosen),
//                     funnelComparisons ("reference"|"all": those in the funnel plot; absent up to 1.14.0, when there was no funnel plot),
//                     rows: { study, treatment, events, n, mean, sd, time }[], one per arm: the texts as typed, without the empty ones. Also those
//                     typed for another measure, in columns that this one lacks.
//                     effects: { study, treat1, treat2, effect, ci_lo, ci_hi, se }[], the rows of reported effects, one per comparison: texts as typed (absent up to 1.14.0).
//                     Both kinds of rows are saved, whichever was shown

import { effectProfiles } from "../core/profiles.js";

const SESSION_VERSION = 1;

// Build a versioned session object from explicit plain-JS arguments.
// settings        — { effectType, tauMethod, ciMethod, ciLevel, cumulativeOrder, useTrimFill,
//                     tfEstimator, useTFAdjusted, bayesMu0, bayesSigmaMu, bayesSigmaTau,
//                     selMode, selPreset, selWeightFn, selSides, selCuts, selWeights, selDirection,
//                     mccMethod, clusterCorrection, rveRho, rveMode,
//                     threeLevelMethod, fsnTrivial }
// savedModerators — array of { name, type }
// studies         — array of { study, inputs, group, moderators }
// rob             — { domains: string[], data: { [label]: { [domain]: string } } }
//                   Optional; omitted fields default to empty on load.
// scaleModerators — array of { name, type }
// interactions    — array of { name, termA, termB }
export function buildSession(settings, savedModerators, studies, rob = { domains: [], data: {} }, scaleModerators = [], interactions = []) {
  return { version: SESSION_VERSION, settings, moderators: savedModerators, scaleModerators, interactions, studies, rob };
}

// Serialize a session object to a BOM-prefixed JSON string.
export function serializeSession(session) {
  return "\uFEFF" + JSON.stringify(session, null, 2);
}

// The form that each part of a session must have, if the file has it. Loading would stop halfway on another one,
// after the old data are gone, or drop data without saying so. What the values may be is checked where they are used.
const isRecord = v => typeof v === "object" && v !== null && !Array.isArray(v);
const isScalar = v => v === null || ["string", "number", "boolean"].includes(typeof v);
const isName = v => typeof v === "string" && v !== "";
const absentOr = (v, ok) => v === undefined || ok(v);
const isList = (v, ok) => Array.isArray(v) && v.every(ok);
const isValues = v => isRecord(v) && Object.values(v).every(isScalar);       // of a row: column → value
const isModerators = v => isList(v, m => isRecord(m) && isName(m.name));

const PARTS = {
  settings: isRecord,
  studies: v => isList(v, row => isRecord(row) && [row.study, row.group, row.cluster].every(x => absentOr(x, isScalar))
    && absentOr(row.inputs, isValues) && absentOr(row.moderators, isValues) && absentOr(row.kept, isValues)
    && absentOr(row.summary, groups => isRecord(groups) && Object.values(groups).every(isValues))),
  moderators: isModerators,
  scaleModerators: isModerators,
  interactions: v => isList(v, ix => isRecord(ix) && isName(ix.termA) && isName(ix.termB)),
  rob: v => isRecord(v) && absentOr(v.domains, d => isList(d, isName)) && absentOr(v.data, d => isRecord(d) && Object.values(d).every(isValues)),
  mv: v => isRecord(v) && absentOr(v.moderators, names => isList(names, isName))
    && absentOr(v.rows, rows => isList(rows, row => isRecord(row) && Object.entries(row).every(([key, x]) => key === "mods" ? isValues(x) : isScalar(x)))),
  network: v => isRecord(v) && [v.rows, v.effects].every(list => absentOr(list, rows => isList(rows, isValues))),
};

// Parse and validate a session file's text content.
// Returns { ok: true, session } on success, or { ok: false, error } on failure.
// Strips a leading BOM if present before parsing.
export function parseSession(text) {
  let raw;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "Session file is not valid JSON." };
  }

  if (typeof raw?.version !== "number")
    return { ok: false, error: "Session file is missing a version field." };
  if (raw.version > SESSION_VERSION)
    return { ok: false, error: `Unsupported session version (${raw.version}).` };

  const unreadable = Object.keys(PARTS).filter(key => raw[key] !== undefined && !PARTS[key](raw[key]));
  if (unreadable.length) return { ok: false, error: `Session file cannot be read: ${unreadable.join(", ")} ${unreadable.length === 1 ? "has" : "have"} the wrong form.` };
  // Loading a file without either would only empty the page
  if (raw.settings === undefined && raw.studies === undefined && raw.mv === undefined && raw.network === undefined)
    return { ok: false, error: "Session file cannot be read: it has no studies and no settings. Is it a file that Save Session wrote?" };
  // Without its effect type the columns of the studies cannot be read, so no default takes its place
  const type = raw.settings?.effectType;
  if (type !== undefined && !(typeof type === "string" && Object.hasOwn(effectProfiles, type)))
    return { ok: false, error: `Session file cannot be read: it has an unknown effect type (${JSON.stringify(type)}).` };

  return { ok: true, session: raw };
}

// The mode of a session. Up to 1.13.0 mv.active said it: false in Standard mode; without it, a session with mv was of
// Multivariate mode. Whether the mode exists is checked where it is used.
export function sessionMode({ mode, mv }) {
  if (mode !== undefined) return mode;
  return mv && mv.active !== false ? "mv" : "standard";
}

// Return the subset of inputCols that are entirely absent from savedStudies.
// Used to warn the user when a loaded session was saved under a different effect type.
export function missingInputCols(inputCols, savedStudies) {
  if (!savedStudies.length) return [];
  return inputCols.filter(col => savedStudies.every(r => r.inputs?.[col] === undefined));
}
