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
//                     rveRho                                    (RVE within-cluster correlation),
//                     rveMode                                   ("corr" | "hier" — RVE weighting mode),
//                     threeLevelMethod                          ("REML" | "ML" — three-level estimation),
//                     fsnTrivial                                (Orwin trivial threshold, default 0.1),
//                     fsnDirection                              ("auto" | "positive" | "negative")
//   moderators    — array of { name, type } objects
//   interactions  — array of { name, termA, termB } interaction term specs
//   studies       — array of { study, inputs: {col: value}, group, cluster, moderators: {name: value} }
//   mv            — multivariate mode state (up to 1.3.1 only present when MV data exists):
//                     struct, method, ciMethod ("normal"|"t"), slopes, rho,
//                     moderators: string[], active: boolean,
//                     rows: { study_id, outcome_id, yi, vi, mods: {name: value} }[] (up to 1.3.1 without mods: {…yi, vi, name: value})

export const SESSION_VERSION = 1;

// Build a versioned session object from explicit plain-JS arguments.
// settings        — { effectType, tauMethod, ciMethod, ciLevel, cumulativeOrder, useTrimFill,
//                     tfEstimator, useTFAdjusted, bayesMu0, bayesSigmaMu, bayesSigmaTau,
//                     selMode, selPreset, selWeightFn, selSides, selCuts, selWeights, selDirection,
//                     mccMethod, rveRho, rveMode,
//                     threeLevelMethod, fsnTrivial, fsnDirection }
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

  if (typeof raw.version !== "number")
    return { ok: false, error: "Session file is missing a version field." };
  if (raw.version > SESSION_VERSION)
    return { ok: false, error: `Unsupported session version (${raw.version}).` };

  return { ok: true, session: raw };
}

// Return the subset of inputCols that are entirely absent from savedStudies.
// Used to warn the user when a loaded session was saved under a different effect type.
export function missingInputCols(inputCols, savedStudies) {
  if (!savedStudies.length) return [];
  return inputCols.filter(col => savedStudies.every(r => r.inputs?.[col] === undefined));
}
