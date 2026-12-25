// =============================================================================
// csv.js — CSV parsing and effect-type auto-detection
// =============================================================================
// Handles all CSV import logic: delimiter sniffing, RFC 4180 field parsing,
// header normalisation, and heuristic matching of column names to effect-type
// profiles.
//
// Exports
// -------
//   parseCSV(text)
//     Parses raw CSV text into structured data.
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
// Dependencies
// ------------
//   profiles.js  (effectProfiles — passed in as `profiles` argument)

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

// Columns of text: a comma in a label is not a decimal comma, nor one between the counts of the categories (10,20)
const TEXT_COLUMNS = new Set(["study", "group", "cluster", "study_id", "outcome_id", "outcome", "counts1", "counts2"]);

// A number such as 1,000 or 1.000 may be a thousand, or one with three decimals: it does not say which of the two
// characters is the decimal separator
const COMMA_THOUSANDS = /^[+\-\u2212]?[1-9]\d{0,2},\d{3}$/;
const DOT_THOUSANDS   = /^[+\-\u2212]?[1-9]\d{0,2}\.\d{3}$/;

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
export function detectCsvFormat(text) {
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
  let dotCols = 0, commaCols = 0, weakDotCols = 0;

  for (let col = 0; col < colCount; col++) {
    if (TEXT_COLUMNS.has(allRows[0][col].toLowerCase())) continue;
    const cells = dataRows.map(r => (r[col] ?? "").trim()).filter(Boolean);
    if (cells.length === 0) continue;
    const numeric = cells.filter(c => /\d/.test(c) && numRe.test(c));
    if (numeric.length / cells.length < 0.8) continue;

    let dots = 0, commas = 0, weakDots = 0;
    for (const c of numeric) {
      if (DOT_THOUSANDS.test(c)) weakDots++;
      else if (/\.\d/.test(c)) dots++;
      else if (/,\d/.test(c) && !COMMA_THOUSANDS.test(c)) commas++;
    }
    if (dots === 0 && commas === 0) {       // integer column \u2014 uninformative, unless it has values like 1.000
      if (weakDots) weakDotCols++;
      continue;
    }
    if (dots > 0 && commas === 0) dotCols++;
    else if (commas > 0 && dots === 0) commaCols++;
    // Mixed within a single column: skip as inconsistent
  }

  if (commaCols === 0) dotCols += weakDotCols;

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
  const textColumn = headers.map(h => TEXT_COLUMNS.has(h.toLowerCase()));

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

// profiles is the effectProfiles map from ui.js, passed by the caller so
// this module stays independent of the DOM and application state.
export function detectEffectType(headers, currentType, profiles) {
  const lowerHeaders = new Set(headers.map(h => h.toLowerCase()));

  // Score every profile: proportion of its required inputs present in headers.
  const scored = Object.entries(profiles).map(([type, profile]) => {
    const required   = profile.inputs.map(i => i.toLowerCase());
    const matchCount = required.filter(c => lowerHeaders.has(c)).length;
    const score      = required.length > 0 ? matchCount / required.length : 0;
    return { type, score, inputCount: required.length };
  });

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
  const candidates = scored.filter(s => s.score === maxScore);

  const best =
    candidates.find(c => c.type === currentType) ??
    candidates.reduce((a, b) => b.inputCount > a.inputCount ? b : a);

  const profile  = profiles[best.type];
  const required = profile.inputs.map(i => i.toLowerCase());
  const matched  = required.filter(c => lowerHeaders.has(c));
  const missing  = required.filter(c => !lowerHeaders.has(c));

  return {
    type:       best.type,
    confidence: maxScore === 1 ? "full" : "partial",
    tied:       candidates.length > 1,
    tiedTypes:  candidates.map(c => c.type),
    matched,
    missing,
  };
}
