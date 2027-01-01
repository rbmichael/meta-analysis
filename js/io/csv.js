// =============================================================================
// csv.js — CSV parsing and effect-type auto-detection
// =============================================================================
// Handles all CSV import logic: delimiter sniffing, RFC 4180 field parsing,
// header normalisation, and heuristic matching of column names to effect-type
// profiles.
//
// Exports
// -------
//   parseCSV(text, { delimiter, decimal, network })
//     Parses raw CSV text into structured data. network: is it read in Network mode, where the names of the treatments are text?
//     Returns { delimiter, headers, rows, unclosedQuote, longRows, dotThousands } where rows is string[][].
//     unclosedQuote is the number of the row in which a quote is opened and never closed, or null.
//     longRows = { count, first } counts the rows with more values than there are column names.
//     Row numbers are as in a spreadsheet: the column names are row 1.
//     dotThousands = { count, first } counts, with the decimal comma, the values written like 1.000: they are read
//     as written (1), but may be meant as thousands. first = { row, column, text } or null.
//     Handles: UTF-8 BOM, auto-delimiter detection (comma / semicolon / tab / pipe), CRLF, LF and CR,
//     RFC 4180 quoted fields (embedded commas, newlines, escaped quotes).
//
//   detectEffectType(headers, currentType, profiles)
//     Scores every effect profile against the CSV headers and returns the
//     best-matching effect type.
//     Returns { type, confidence, matched, missing }.
//
//   networkColumns(headers, rows)
//     Which columns of a file for Network mode hold what (one row per study arm, or one per comparison), or null if it is no such file.
//
//   networkFileContent(found, current)
//     What such a file holds for a menu that shows the measure `current`: the kind of data, the measure and the columns that are read.
//
//   SUMMARY_COLUMNS, summaryColumn(field, group), readDist(text), writeDist(dist, anyway), givenBySummary(profile, names)
//     The columns for what a study reports in place of a mean or SD: an SE, a CI, or a median with quartiles (or the
//     width of the IQR) and/or minimum and maximum.
//
// Dependencies
// ------------
//   profiles.js  (effectProfiles — passed in as `profiles` argument)
//   network.js   (NETWORK_INPUTS, NETWORK_EFFECTS, NETWORK_RATIOS)

import { NETWORK_EFFECTS, NETWORK_INPUTS, NETWORK_RATIOS } from "../stats/analysis.js";

// ---------------------------------------------------------------------------
// parseNumberWithDecimal
// ---------------------------------------------------------------------------

// Parse a numeric string, treating `decimal` as the decimal separator.
// When decimal is "," the pattern ^[+-]?\d+,\d+…$ is normalised to dot-form
// before parseFloat; all other strings pass through unchanged.
export function parseNumberWithDecimal(s, decimal) {
  if (typeof s !== "string") return parseFloat(s);
  const norm = decimal === ","
    ? s.replace(/^([+-]?\d+),(\d+(?:[eE][+-]?\d+)?)$/, "$1.$2")
    : s;
  return parseFloat(norm);
}

// Normalise a single CSV cell value when the file uses comma as decimal separator.
// Only cells that are unambiguously numeric (sign? digits comma digits opt-exp) are
// touched; other text and empty strings pass through unchanged. The minus sign may be U+2212.
function normalizeCell(s, decimal) {
  if (decimal !== ",") return s;
  return s.replace(/^([+\-\u2212]?\d*),(\d+(?:[eE][+\-\u2212]?\d+)?)$/, "$1.$2");
}

// ---------------------------------------------------------------------------
// Columns for what a study reports in place of a mean or SD
// ---------------------------------------------------------------------------

// Field of row._summary (ui-state.js) → name of its column, which the key of its group follows: q1_1, med_pre, and cilo
// for a type with one group. The only place where the two sets of names meet.
export const SUMMARY_COLUMNS = { min: "min", q1: "q1", med: "med", q3: "q3", iqr: "iqr", max: "max", se: "se", lo: "cilo", hi: "cihi", level: "cilevel", dist: "dist" };
export const summaryColumn = (field, group) => group.key ? `${SUMMARY_COLUMNS[field]}_${group.key}` : SUMMARY_COLUMNS[field];

// One word of the `dist` column says two things: what is assumed, and whether to estimate also if the test is significant.
// As the window does, nothing is kept for "normal", which applies without a word. A word that is not known is kept as typed,
// so that the message about it can name it.
export function readDist(text) {
  const [, word, anyway] = /^(.*?)(\s+anyway)?$/i.exec(text.trim());
  const dist = /^(log)?normal$/i.test(word) ? word.toLowerCase() : word;
  return { ...(dist !== "normal" && { dist }), ...(anyway && { anyway: true }) };
}

// The word for a row; "" for what applies to a blank cell
export function writeDist(dist, anyway) {
  const word = dist?.trim() || "normal";
  return anyway ? `${word} anyway` : word === "normal" ? "" : word;
}

// The means and SDs (names of inputs) that are no column of a file but can come out of its summary columns.
// names: the column names of the file, in lower case
export function givenBySummary(profile, names) {
  return (profile.groups ?? []).flatMap(group => {
    const has = field => names.has(summaryColumn(field, group));
    const ci = has("lo") && has("hi"), quantiles = has("q1") && has("q3") || has("iqr") || has("min") && has("max");
    return [[group.mean, ci || has("med") && quantiles], [group.sd, has("se") || ci || quantiles]]
      .filter(([input, given]) => input && given && !names.has(input.toLowerCase())).map(([input]) => input);
  });
}

// The inputs that change no result of the type (notUsed in profiles.js), so that a file need not have them
export const unusedColumns = profile => (profile.groups ?? []).filter(group => group.notUsed).map(group => group[group.notUsed]);

// Columns of text: a comma in a label is not a decimal comma, nor one between the counts of the categories (10,20)
const TEXT_COLUMNS = new Set(["study", "group", "cluster", "study_id", "outcome_id", "outcome", "counts1", "counts2"]);
// Of these column names, the ones with text. With `network` (the file is read in Network mode) also the names of the treatments, if it fits that table: in the
// other tables such a column is a moderator, which can be a number
const textColumns = (headers, network, rows) => {
  const { study, treatment, treat1, treat2 } = (network && networkColumns(headers, rows)?.columns) || {};
  return headers.map((h, i) => TEXT_COLUMNS.has(h.toLowerCase()) || [study, treatment, treat1, treat2].includes(i));
};

// ---------------------------------------------------------------------------
// Files for Network mode: one row per study arm, or one per comparison
// ---------------------------------------------------------------------------

// The names that a column can have, in any case. If a file has more than one of them, the first of the list counts
const NETWORK_COLUMNS = {
  study: ["study", "study_id", "studlab"], treatment: ["treatment", "treat", "trt", "arm"],
  events: ["events", "event"], n: ["n"], mean: ["mean"], sd: ["sd"], time: ["time", "person_time", "person-time"],
};
// The same for one row per comparison, where the names are compared without spaces, points and underscores too. The column of the effect has the name of
// a measure (NETWORK_EFFECTS), or is `effect`. te and yi are what R calls the effect on the scale of the analysis: for a ratio its logarithm
const COMPARISON_COLUMNS = {
  study: ["study", "studyid", "studlab"], treat1: ["treat1", "treatment1", "t1"], treat2: ["treat2", "treatment2", "t2"],
  ci_lo: ["cilo", "cilow", "cilower", "lower", "lowerci"], ci_hi: ["cihi", "cihigh", "ciupper", "upper", "upperci"],
  se: ["sete", "se"],                                          // seTE first: for a ratio it is certainly the SE of the logarithm
};
const EFFECT_NAMES = { plain: ["effect"], log: ["te", "yi"] };

// The place of the first of these names that is there, or -1
const placeOf = (names, list) => names.indexOf(list.find(name => names.includes(name)));
const placesOf = (names, table) => Object.fromEntries(Object.entries(table).map(([field, list]) => [field, placeOf(names, list)]).filter(([, at]) => at >= 0));

function armColumns(headers) {
  const columns = placesOf(headers.map(h => h.toLowerCase()), NETWORK_COLUMNS);
  const measures = Object.keys(NETWORK_INPUTS).filter(measure => ["study", "treatment", ...NETWORK_INPUTS[measure]].every(field => field in columns));
  return measures.length ? { data: "arms", columns, measures } : null;
}

// t1 and t2 are also the person-times of the incidence rates (IRR, IRD and IRSD in profiles.js, whose other inputs are x1 and x2): they are no treatments
// in a file with x1 or x2, or if all that they hold are numbers
const NUMBER = /^[+\-\u2212]?(\d+([.,]\d*)?|[.,]\d+)([eE][+\-\u2212]?\d+)?$/;
function arePersonTimes(names, columns, rows) {
  const places = [columns.treat1, columns.treat2].filter(at => ["t1", "t2"].includes(names[at]));
  if (!places.length) return false;
  const values = rows.flatMap(row => places.map(at => (row[at] ?? "").trim())).filter(value => !/^(|na|nan|n\/a)$/i.test(value));
  return names.includes("x1") || names.includes("x2") || values.length > 0 && values.every(value => NUMBER.test(value));
}

// It needs the study, both treatments, a column with the effect, and an SE or both limits of a CI
function comparisonColumns(headers, rows) {
  const names = headers.map(h => h.toLowerCase().replace(/[\s._]/g, ""));
  const columns = placesOf(names, COMPARISON_COLUMNS), { plain, log } = placesOf(names, EFFECT_NAMES);
  const named = names.flatMap((name, at) => {
    const measure = NETWORK_EFFECTS.find(m => m.toLowerCase() === name);
    return measure && names.indexOf(name) === at ? [{ measure, at }] : [];
  });
  const complete = ["study", "treat1", "treat2"].every(field => field in columns) && (named.length || plain !== undefined || log !== undefined)
    && ("se" in columns || "ci_lo" in columns && "ci_hi" in columns) && !arePersonTimes(names, columns, rows);
  return complete ? { data: "effects", columns, named, plain, log } : null;
}

/**
 * Which column holds what, or null if this is no file for Network mode. One row per study arm: the study, the treatment and all inputs of a measure. A file
 * that also has the columns of comparisons is one of arms. rows: the cells of the file, if they are known: they say if t1 and t2 hold treatments.
 * @returns {{ data: "arms", columns: Object<string, number>, measures: string[] }
 *          | { data: "effects", columns: Object<string, number>, named: { measure: string, at: number }[], plain: number|undefined, log: number|undefined } | null}
 *   columns: field → place of its column. measures: those that the file has the inputs of. named, plain, log: the columns of the effect, see networkFileContent()
 */
export function networkColumns(headers, rows = []) {
  return armColumns(headers) ?? comparisonColumns(headers, rows);
}

/**
 * What a file of networkColumns() holds, for a menu that shows the measure `current`. That measure stays if the file allows it; a column with the name
 * of a measure sets it, and counts before `effect`, which counts before te and yi.
 * @returns {{ data: "arms"|"effects", measure: string, columns: Object<string, number>, others: number[], logarithms: boolean }}
 *   columns: those that are read, of reported effects with `effect`. others: further columns of an effect. logarithms: the effects are te or yi and the
 *   measure is a ratio, so the file cannot be read: it holds the logarithms of the ratios, and the table needs the ratios themselves
 */
export function networkFileContent(found, current) {
  const { data, columns } = found;
  if (data === "arms") return { data, measure: found.measures.includes(current) ? current : found.measures[0], columns, others: [], logarithms: false };
  const { named, plain, log } = found;
  const chosen = named.find(c => c.measure === current) ?? named[0];
  const measure = chosen?.measure ?? current, effect = chosen?.at ?? plain ?? log;
  return {
    data, measure, columns: { ...columns, effect }, others: [...named.map(c => c.at), plain, log].filter(at => at !== undefined && at !== effect),
    logarithms: effect === log && NETWORK_RATIOS.includes(measure),
  };
}

// A number such as 1,000 or 1.000 may be a thousand, or one with three decimals: it does not say which of the two
// characters is the decimal separator
const COMMA_THOUSANDS = /^[+\-\u2212]?[1-9]\d{0,2},\d{3}$/;
const DOT_THOUSANDS   = /^[+\-\u2212]?[1-9]\d{0,2}\.\d{3}$/;
// Three digits after the comma: unless it is also written like 1,000 (0,512 is not), the comma can only be a decimal one
const THREE_AFTER_COMMA = /^[+\-\u2212]?\d*,\d{3}$/;

// ---------------------------------------------------------------------------
// parseCSV
// ---------------------------------------------------------------------------

// The separator of the column names: counted in the first line that names something, outside quotes. Names rarely hold
// a separator unquoted, numbers often hold a decimal comma, so the other lines are not asked. Which character ends a
// field is not known yet, so a quote opens quoted text after any of the four. A tab counts as soon as there is one;
// otherwise the most frequent one, and in a tie ; before , before | (a name holds a comma more often than a semicolon).
// null if that line has none.
function headerDelimiter(text) {
  const counts = new Map(["\t", ";", ",", "|"].map(d => [d, 0]));
  let quoted = false, named = false, last = "";                 // last: the last character that is not a space
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') continue;
      if (text[i + 1] === '"') i++; else quoted = false;
    } else if (ch === '"' && (last === "" || counts.has(last))) {
      quoted = named = true;
    } else if (ch === "\r" || ch === "\n") {
      if (named) break;
      counts.forEach((_, d) => counts.set(d, 0));                // a line of separators only, or an empty one
      last = "";
      continue;
    } else if (counts.has(ch)) {
      counts.set(ch, counts.get(ch) + 1);
    } else if (ch !== " ") {
      named = true;
    }
    if (ch !== " ") last = ch;
  }
  if (counts.get("\t")) return "\t";
  const best = [";", ",", "|"].reduce((a, b) => counts.get(b) > counts.get(a) ? b : a);
  return counts.get(best) ? best : null;
}

// Minimal RFC 4180 state-machine parser.
// Quoted fields: a `"` at the start of a field opens one (elsewhere it is text, as in 12" pipe).
// Embedded `""` → literal `"`.
// Embedded delimiters and newlines inside quotes are preserved.
// Lines end with CRLF, LF or CR. Blank lines are kept, so that rows[i] is row i + 1 of a spreadsheet.
// maxRows: stop after that many rows that are not blank.
function parseFields(text, delim, maxRows = Infinity) {
  const rows   = [];
  let row      = [];
  let field    = "";
  let inQuotes = false;
  let opened   = 0;                     // the row in which the last quoted field was opened
  let filled   = 0;
  let i        = 0;

  while (i < text.length && filled < maxRows) {
    const ch   = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        // Escaped quote
        field += '"';
        i += 2;
      } else if (ch === '"') {
        // Close quote
        inQuotes = false;
        i++;
      } else {
        field += ch;
        i++;
      }
    } else {
      if (ch === '"' && field.trim() === "") {
        inQuotes = true;
        opened = rows.length + 1;
        i++;
      } else if (ch === delim) {
        row.push(field.trim());
        field = "";
        i++;
      } else if (ch === "\r" || ch === "\n") {
        row.push(field.trim());
        rows.push(row);
        if (row.some(f => f !== "")) filled++;
        row   = [];
        field = "";
        i += ch === "\r" && next === "\n" ? 2 : 1;
      } else {
        field += ch;
        i++;
      }
    }
  }

  // Flush the last field / row.
  if (filled < maxRows && (inQuotes || field !== "" || row.length > 0)) {
    row.push(field.trim());
    rows.push(row);
  }

  return { rows, unclosedQuote: inQuotes ? opened : null };
}

// Detect CSV format (delimiter + decimal separator) from the full file text.
// Returns { delimiter, decimal, confidence } where confidence is 'high' | 'medium' | 'low'.
// Uses RFC-4180 tokenisation for decimal analysis to avoid false positives from
// commas embedded inside quoted fields.
export function detectCsvFormat(text, { network = false } = {}) {
  text = text.replace(/^\uFEFF/, "");

  const lines = text.split(/\r\n|\r|\n/).filter(l => l.trim() !== "").slice(0, 100);
  if (lines.length === 0) return { delimiter: ",", decimal: ".", confidence: "low" };

  // Count each candidate delimiter, skipping characters inside quoted fields.
  const candidates = [",", ";", "\t", "|"];
  const totals = Object.fromEntries(candidates.map(d => [d, 0]));
  for (const line of lines) {
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQ = !inQ; continue; }
      if (!inQ && totals[ch] !== undefined) totals[ch]++;
    }
  }

  // The column names say which it is. If their line has none (a title line), count over all lines.
  let delimiter = headerDelimiter(text);
  if (!delimiter) {
    delimiter = totals["\t"] > 0 ? "\t" : [";", "|", ","].reduce((best, d) => totals[d] > totals[best] ? d : best, ",");
  }

  // Tokenise with the chosen delimiter (RFC-4180) to get clean cell values.
  const allRows = parseFields(text, delimiter, 101).rows.filter(r => r.some(f => f !== ""));
  if (allRows.length < 2) {
    return { delimiter, decimal: delimiter === ";" ? "," : ".", confidence: "low" };
  }

  const dataRows = allRows.slice(1);
  const colCount = allRows[0].length;

  // For each column of numbers that is \u2265 80 % numeric-looking, tally dot- vs comma-decimal cells.
  // A numeric-looking cell matches ^[+-]?\d+([.,]\d+)?([eE][+-]?\d+)?$ (the minus sign may be U+2212).
  // Those like 1,000 say nothing, and those like 1.000 only where no value has a decimal comma.
  const numRe = /^[+\-\u2212]?\d*([.,]\d+)?([eE][+\-\u2212]?\d+)?$/;
  // sparse: columns that are numbers only if NA, as R writes a missing value, is taken as blank; a column of summaries can
  // have more of these than numbers. values: the cells that have a decimal separator
  const full = { dot: 0, comma: 0, weak: 0, values: 0 }, sparse = { ...full };
  let thousands = false;                // a column has values like 1,000, and none that shows them to be decimals

  const textColumn = textColumns(allRows[0], network, dataRows);
  for (let col = 0; col < colCount; col++) {
    if (textColumn[col]) continue;
    const cells = dataRows.map(r => (r[col] ?? "").trim()).filter(Boolean);
    if (cells.length === 0) continue;
    const numeric = cells.filter(c => /\d/.test(c) && numRe.test(c));
    let tally = full;
    if (numeric.length / cells.length < 0.8) {
      const filled = cells.filter(c => !/^(na|nan|n\/a)$/i.test(c)).length;
      if (numeric.length === 0 || numeric.length / filled < 0.8) continue;
      tally = sparse;
    }

    if (numeric.some(c => COMMA_THOUSANDS.test(c)) &&
        !numeric.some(c => THREE_AFTER_COMMA.test(c) && !COMMA_THOUSANDS.test(c))) thousands = true;

    let dots = 0, commas = 0, weakDots = 0;
    for (const c of numeric) {
      if (DOT_THOUSANDS.test(c)) weakDots++;
      else if (/\.\d/.test(c)) dots++;
      else if (/,\d/.test(c) && !COMMA_THOUSANDS.test(c)) commas++;
    }
    if (dots === 0 && commas === 0) {       // integer column \u2014 uninformative, unless it has values like 1.000
      if (weakDots) { tally.weak++; tally.values += weakDots; }
      continue;
    }
    if (dots > 0 && commas === 0) tally.dot++;
    else if (commas > 0 && dots === 0) tally.comma++;
    else continue;                          // mixed within a single column: skip as inconsistent
    tally.values += dots + commas;
  }

  // The columns that need NA taken out decide only if no other column does
  const used = full.dot || full.comma || full.weak ? full : sparse;
  const commaCols = used.comma, weakDotCols = used.weak;
  const dotCols = used.dot + (commaCols === 0 ? weakDotCols : 0);

  // Decision rules (see Plan A.5 edge cases).
  let decimal, confidence;

  if (dotCols > 0 && commaCols === 0) {
    decimal = ".";
    // US locale (comma or tab delimiter) is unambiguous; semicolon-with-dot is unusual.
    confidence = (delimiter === "," || delimiter === "\t" || delimiter === "|") ? "high" : "medium";
  } else if (commaCols > 0 && dotCols === 0) {
    decimal = ",";
    if (delimiter === ";") {
      confidence = "high"; // classic EU locale: semicolon delimiter + comma decimal
    } else if (delimiter === "\t" || delimiter === "|") {
      confidence = weakDotCols ? "low" : "high"; // tab/pipe + comma decimal \u2014 EU variant
    } else {
      // delimiter "," and decimal "," conflict \u2014 default to dot, emit warning via low confidence
      decimal = ".";
      confidence = "low";
    }
  } else {
    // No fractional columns detected, or conflicting signals \u2014 safe US default.
    decimal = ".";
    confidence = "low";
  }

  // One or two values among many NA can be a list or a date: the preview then asks to check the separators
  if (used === sparse && sparse.values < 3 && confidence === "high") confidence = "medium";

  // With the decimal comma, 1,000 is read as 1. In a column that may mean thousands, the preview asks to check.
  if (decimal === "," && thousands && confidence === "high") confidence = "medium";

  // Single-column files: delimiter selection was arbitrary, downgrade confidence.
  if (colCount <= 1) {
    if (confidence === "high") confidence = "medium";
  }

  return { delimiter, decimal, confidence };
}

export function parseCSV(text, opts = {}) {
  // Strip UTF-8 BOM written by Excel and some Windows tools.
  text = text.replace(/^\uFEFF/, "");

  // Caller may supply an explicit delimiter (e.g. from the import-preview dropdowns).
  const delimiter = opts.delimiter ?? headerDelimiter(text) ?? ",";

  const parsed = parseFields(text, delimiter);
  // csvField() in io.js puts a quote before text that a spreadsheet would run as a formula (and, up to version 1.3.1,
  // before negative numbers).
  const allRows = parsed.rows
    .map((r, i) => ({ number: i + 1, cells: r.map(f => f.replace(/^'(?=[=+\-@\t\r])/, "")) }))
    .filter(r => r.cells.some(f => f !== ""));  // drop blank rows

  const longRows = { count: 0, first: null }, dotThousands = { count: 0, first: null };
  if (allRows.length === 0) {
    return { delimiter, headers: [], rows: [], unclosedQuote: parsed.unclosedQuote, longRows, dotThousands };
  }

  const headers  = allRows[0].cells;
  const colCount = headers.length;
  const textColumn = textColumns(headers, opts.network, allRows.slice(1).map(row => row.cells));

  // Pad every data row to the header width so callers can safely use index
  // access without bounds checks.
  const { decimal } = opts;
  const rows = allRows.slice(1).map(({ number, cells }) => {
    if (cells.slice(colCount).some(f => f !== "")) {
      longRows.count++;
      longRows.first ??= number;
    }
    const padded = cells.length >= colCount ? cells.slice(0, colCount)
                                            : [...cells, ...Array(colCount - cells.length).fill("")];
    if (decimal !== ",") return padded;
    return padded.map((cell, i) => {
      if (textColumn[i]) return cell;
      if (DOT_THOUSANDS.test(cell)) {
        dotThousands.count++;
        dotThousands.first ??= { row: number, column: headers[i] || String(i + 1), text: cell };
      }
      return normalizeCell(cell, decimal);
    });
  });

  return { delimiter, headers, rows, unclosedQuote: parsed.unclosedQuote, longRows, dotThousands };
}

// ---------------------------------------------------------------------------
// detectEffectType
// ---------------------------------------------------------------------------

// Names of columns with an effect size, whose SE or CI can stand in the file under the names of those of a mean
const EFFECT_COLUMNS = ["yi", "hr", "or", "rr", "rd", "irr", "r", "r2", "alpha"];

// profiles is the effectProfiles map from ui.js, passed by the caller so
// this module stays independent of the DOM and application state.
export function detectEffectType(headers, currentType, profiles) {
  const lowerHeaders = new Set(headers.map(h => h.toLowerCase()));

  // Score every profile: proportion of its required inputs that are columns of the file. A mean or SD that the summary
  // columns can give counts too, but only if no mean or SD of the type is then lacking. Such names are also common beside
  // other effect sizes (yi with se, or with cilo and cihi): they count for a type only in a file with one of its mean or
  // median columns, or without any other column, which could be that effect size. Better no type than a wrong one.
  // In a type with one group, an SE or CI beside a median, without a mean column, does not count either if the file has a
  // column of an effect size (EFFECT_COLUMNS): they can belong to it. Quartiles, widths of the IQR and ranges still
  // count, and so do the columns of one of two groups (cilo_1).
  const ofEffects = EFFECT_COLUMNS.filter(c => lowerHeaders.has(c));
  const scored = Object.entries(profiles).map(([type, profile]) => {
    const required = profile.inputs.map(i => i.toLowerCase());
    const named    = required.filter(c => lowerHeaders.has(c)).length;
    const groups   = profile.groups ?? [];
    const counted  = new Set(lowerHeaders);
    const hasMean  = groups.some(g => g.mean && lowerHeaders.has(g.mean.toLowerCase()));
    const hasMedian = groups.some(g => lowerHeaders.has(summaryColumn("med", g)));
    const known    = new Set(["", "study", "group", "cluster", ...required, ...groups.flatMap(g => Object.keys(SUMMARY_COLUMNS).map(field => summaryColumn(field, g)))]);
    const dropped  = !hasMean && !hasMedian && [...lowerHeaders].some(h => !known.has(h)) ? Object.keys(SUMMARY_COLUMNS)
                   : !hasMean && hasMedian && groups.every(g => !g.key) && ofEffects.length  ? ["se", "lo", "hi"]
                   : [];
    groups.forEach(g => dropped.forEach(field => counted.delete(summaryColumn(field, g))));
    let given      = givenBySummary(profile, counted);
    const lacking  = groups.flatMap(g => [g.mean, g.sd])
      .filter(c => c && !lowerHeaders.has(c.toLowerCase()) && !given.includes(c) && !unusedColumns(profile).includes(c));
    if (lacking.length) given = [];
    const score = required.length > 0 ? (named + given.length) / required.length : 0;
    return { type, score, named, given, inputCount: required.length };
  });

  // A file need not have the column of an SD that a type does not use. It counts as there if nothing else is lacking but
  // cells that may be empty, and if the types that have all their columns have none that this type has not: r and n of a
  // correlation are also in a paired file, but a file with yi and vi stays one of effect sizes.
  const complete = scored.filter(s => s.score === 1).map(s => profiles[s.type]);
  for (const s of scored) {
    const profile = profiles[s.type], there = c => lowerHeaders.has(c.toLowerCase()) || s.given.includes(c);
    const unused = unusedColumns(profile).filter(c => !there(c));
    if (unused.length && profile.inputs.every(c => there(c) || profile.optional?.includes(c))
        && complete.every(p => p.inputs.every(c => profile.inputs.includes(c))))
      s.score = (s.named + s.given.length + unused.length) / s.inputCount;
  }

  const maxScore = Math.max(...scored.map(s => s.score));

  // Nothing matched — return current selection with "none" confidence.
  if (maxScore === 0) {
    const profile  = profiles[currentType];
    const required = profile ? profile.inputs.map(i => i.toLowerCase()) : [];
    return {
      type:       currentType,
      confidence: "none",
      matched:    [],
      missing:    required,
    };
  }

  // Among all tied top-scorers, apply priority:
  //   1. currentType (keeps the user's existing selection when ambiguous)
  //   2. Profile with the most required inputs (more specific match wins)
  //   3. First in definition order (stable fallback)
  // A type that needs summary columns to get that far does not beat one with more columns of its own names, such as
  // proportions (x, n) beside the columns med, q1 and q3
  const top        = scored.filter(s => s.score === maxScore);
  const ownNames   = Math.max(0, ...top.filter(c => !c.given.length).map(c => c.named));
  const candidates = top.filter(c => !c.given.length || c.named >= ownNames);

  const best =
    candidates.find(c => c.type === currentType) ??
    candidates.reduce((a, b) => b.inputCount > a.inputCount ? b : a);

  const profile  = profiles[best.type];
  const required = profile.inputs.map(i => i.toLowerCase());
  const matched  = required.filter(c => lowerHeaders.has(c));
  const given    = best.given.map(c => c.toLowerCase());
  const missing  = required.filter(c => !lowerHeaders.has(c) && !given.includes(c));

  return {
    type:       best.type,
    confidence: maxScore === 1 ? "full" : "partial",
    tied:       candidates.length > 1,
    tiedTypes:  candidates.map(c => c.type),
    matched,
    missing,
  };
}
