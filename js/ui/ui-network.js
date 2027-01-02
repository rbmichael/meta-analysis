// =============================================================================
// ui-network.js — Network mode: its table, settings, messages and run
//
// There are two kinds of data (KINDS): "arms", one row per study arm, and "effects", one row per comparison with the effect that a study reports. Each keeps its own rows (_stored)
// while the other is shown. The columns follow the kind, and for arms also the measure (NETWORK_INPUTS in network.js). The rows are read by the kind and the measure whose
// columns they have (tableData(), tableMeasure()), never by the menus, whose value changes before the table does. What is typed under a column that the measure
// lacks stays with its row (row._kept, also saved in sessions) and comes back with a measure that has the column.
//
// Public API:
//   networkState              last: the last run, as it was put in appState.reportArgs (its fields: runNetworkAnalysis()), or null;
//                             page, pageSize: of the forest plot; rankPage: the page of the rankogram
//   initNetwork(deps)         call once from init(); wires the event listeners
//   gatherNetworkState()      the data and settings for a session
//   fillNetwork({ arms, effects })  the rows of both kinds, for the choices in the menus. False if the measure does not have the chosen kind: the other one is then shown
//   clearNetwork(), clearNetworkTable()   everything typed; only the table that is shown
//   networkRowNaming()        for watchInputTable() (ui-a11y.js): what the rows are called
//   populateNetworkExample(measure, data), setNetworkReference(name)
//   updateNetworkWarnings()   writes the messages below the table again
//   runNetworkAnalysis()      true if there are results
//   redrawNetworkPlots()      in the plot style of now
//   updateNetworkFunnel()     the funnel plot and its test for the comparisons in the menu, of the last run
//   clearNetworkResults()     empties the results of this mode
//   networkCSV(), networkImportNotes(content), commitImportNetwork(parsed, network)
// =============================================================================

import { NETWORK_INPUTS, NETWORK_RATIOS, networkArms, networkContrasts, networkContributions, networkDesigns, networkFunnel, networkInconsistency, networkLeaveOneOut, networkMeta, networkRanking, networkRanks } from "../stats/analysis.js";
import { effectProfiles } from "../core/profiles.js";
import { escapeHTML } from "../core/utils-html.js";
import { downloadBlob, serializeCSV } from "../io/io.js";
import { cellRich, NETWORK_LABELS, NETWORK_MEASURES, networkForestNote, networkFunnelData, networkFunnelNotes, networkGraphNote, networkHasRankPlot, networkNoteLines, networkRanksNote, networkTables } from "../io/sections.js";
import { drawNetworkForest, drawNetworkFunnel, drawNetworkGraph, drawNetworkRanks } from "../plots/plots.js";
import { announce, focusSpot, renameRows, rescueFocus } from "./ui-a11y.js";
import { showResultsOf } from "./ui-mode.js";
import { makeNavRenderer } from "./ui-nav.js";
import { hBtn } from "./ui-render.js";
import { cellNumber, cellProblem, isMissingText } from "./ui-settings.js";
import { isEmptyRow } from "./ui-state.js";
import { commitPendingDelete, hideUndoToast, moveNeighbour, networkFile, refreshPreviewNotes, refreshPreviewUI, registerDeleteCompanion, showUndoToast } from "./ui-table.js";
import { describeProblems, effectsLeftOutReason, EMPTY_HINT_EFFECTS, EMPTY_HINT_NETWORK, msgAlike, msgArmLeftOut, msgArmTwice, msgBadComparison, msgEffectsLeftOut, msgExcluded, msgKept, msgLowVariances, msgMisfits, msgNoReference,
  msgNoT, msgNotRanked, msgPairTwice, msgRowsNotShown, msgRowLeftOut, msgStudyLeftOut, msgTreatmentsLeftOut, msgTwoTreatments, msgZeroCells, renderWarningBlocks, studyLeftOutReason } from "./ui-warnings.js";
import { networkExample } from "./network-examples.js";

const el = id => document.getElementById(id);

// Columns: { label, title }. Of the arms, all measures together
const column = (key, title) => ({ label: NETWORK_LABELS[key], title });
const ARM_COLUMNS = {
  study:     { label: "Study", title: "Name of the study: the same in the row of each of its arms" },
  treatment: { label: "Treatment", title: "The treatment of this arm: written the same way in every study" },
  events: column("events", "Number of participants with the event (for rates: number of events)"),
  n:      column("n", "Number of participants in this arm"),
  mean:   column("mean", "Mean of the outcome in this arm"),
  sd:     column("sd", "Standard deviation of the outcome in this arm"),
  time:   column("time", "Total time that the participants of this arm were observed, such as person-years. The same unit in all studies"),
};
// Of reported effects: the same for all measures, with another heading for the effect
const isRatio = measure => NETWORK_RATIOS.includes(measure);
const effectColumns = measure => {
  const ratio = isRatio(measure), limit = side => `${side} limit of the 95% CI${ratio ? ", as a ratio" : ""}. Leave both limits empty if the study reports an SE`;
  return {
    study:  { label: "Study", title: "Name of the study: the same in the row of each of its comparisons" },
    treat1: { label: "Treatment 1", title: "The effect is that of this treatment against treatment 2. Write a treatment the same way in every study" },
    treat2: { label: "Treatment 2", title: "The treatment that treatment 1 is compared with" },
    effect: { label: measure, title: `${NETWORK_MEASURES[measure].effect} of treatment 1 against treatment 2${ratio ? ", as a ratio and not as its logarithm" : ""}` },
    ci_lo:  { label: "CI low", title: limit("Lower") },
    ci_hi:  { label: "CI high", title: limit("Upper") },
    se:     { label: "SE", title: `Standard error of the ${ratio ? `logarithm of the ${measure}` : measure}. Leave it empty if the study reports a CI` },
  };
};

// What the two kinds of data differ in. fields: all their columns; columns(measure): those that are shown; names: the ones that hold a name; treatments: those of them that hold a
// treatment; read: from the rows to the studies; list: the rows in its result; messages: what is wrong with the rows and the studies, see _armMessages()
const KINDS = {
  arms: {
    fields: Object.keys(ARM_COLUMNS), columns: measure => ["study", "treatment", ...NETWORK_INPUTS[measure]], heads: () => ARM_COLUMNS, names: ["study", "treatment"], treatments: ["treatment"],
    has: measure => Object.hasOwn(NETWORK_INPUTS, measure), read: networkArms, list: "arms", messages: _armMessages,
    row: "arm", add: "Add Arm", table: "Study data, one row per study and treatment", hint: EMPTY_HINT_NETWORK, note: () => "",
  },
  effects: {
    fields: Object.keys(effectColumns("HR")), columns: () => KINDS.effects.fields, heads: effectColumns, names: ["study", "treat1", "treat2"], treatments: ["treat1", "treat2"],
    has: () => true, read: networkContrasts, list: "rows", messages: _effectMessages,
    row: "comparison", add: "Add Comparison", table: "Study data, one row per comparison", hint: EMPTY_HINT_EFFECTS,
    note: measure => `One row per comparison: the ${measure} of treatment 1 against treatment 2${isRatio(measure) ? "" : " (1 minus 2)"}, with its 95% CI or its SE. `
      + (isRatio(measure) ? `Type the ${measure} and its CI as ratios; the SE is that of the logarithm of the ${measure}. ` : "")
      + "The CI must be a 95% CI, whatever CI width is set for the results. A study of three or more treatments needs a row for every pair of them.",
  },
};
// The measures that only reported effects have. Shown at the Data menu, which is then locked
const LOCKED = "Hazard ratios can only be analysed as reported effects, because the numbers of the arms do not give them. So Data cannot be changed for this measure.";

export const networkState = { last: null, page: 0, pageSize: 30, rankPage: 0 };
const _stored = { arms: [], effects: [] };      // of the kind that is not shown: its rows, { field: text }[]
let _deps, _timer;

export function initNetwork(deps) {
  _deps = deps;                    // { appState, markStale, scheduleSave, getCiAlpha, onRunSuccess, showConvergenceToast, undoable, examples }
  registerDeleteCompanion(_commitPendingDelete);

  el("netAddRow").addEventListener("click", () => { addNetworkRow(); _deps.markStale(); });
  const body = el("netTableBody");
  body.addEventListener("input", () => {
    _deps.markStale();                     // at once, as in the other tables
    clearTimeout(_timer);
    _timer = setTimeout(updateNetworkWarnings, 150);
  });
  body.addEventListener("keydown", e => {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    const row = e.target.closest("tr");
    if (!row) return;
    e.preventDefault();
    if (!moveNeighbour(row, e.key === "ArrowUp")) return;
    updateNetworkWarnings();               // the messages are in the order of the rows, and the first treatment can be another one
    _deps.markStale();
  });
  for (const id of ["netMeasure", "netData"]) el(id).addEventListener("change", () => {
    commitPendingDelete();                 // else Undo would bring back a row of the old columns
    const measure = el("netMeasure").value, data = KINDS.arms.has(measure) ? el("netData").value : "effects", wasLocked = el("netData").disabled;
    // With example data (?tests): another measure brings its own, and so does a kind of data of which nothing is typed
    if (_deps.examples && (id === "netMeasure" || !_typedRows(data).length)) populateNetworkExample(measure, data); else _show(data, measure, _rowsOf(data));
    if (el("netData").disabled && !wasLocked) announce(LOCKED);
    refreshPreviewUI(el("previewEffectType").value);     // it names the measure of a file
    _deps.markStale();
  });
  el("netReference").addEventListener("change", () => { updateNetworkWarnings(); _deps.markStale(); });
  ["netMethod", "netCiMethod", "netDirection"].forEach(id => el(id).addEventListener("change", _deps.markStale));
  el("netForestPageSize").addEventListener("change", () => {
    networkState.pageSize = _pageSize();
    networkState.page = 0;
    if (networkState.last) _drawForest();
  });

  // Another view of the same results: they do not become old, but a session saves the choice
  el("netFunnelComparisons").addEventListener("change", () => { updateNetworkFunnel(); _deps.scheduleSave(); });

  clearNetwork();
}

// ── Table ─────────────────────────────────────────────────────────────────────
const tableMeasure = () => el("netTable").dataset.measure;
const tableData = () => el("netTable").dataset.data;
const _kind = () => KINDS[tableData()];
const _rows = () => [...el("netTableBody").rows].filter(row => !row.classList.contains("row-pending-delete"));
const _cell = (row, field) => row.querySelector(`input[data-field="${field}"]`);

// Everything typed in a row, also under columns of another measure: { field: text }, without the empty ones
function _texts(row) {
  const texts = { ...row._kept };
  for (const input of row.querySelectorAll("input")) if (input.value !== "") texts[input.dataset.field] = input.value;
  return Object.fromEntries(_kind().fields.filter(field => texts[field]).map(field => [field, texts[field]]));
}
const _rowsOf = data => data === tableData() ? _rows().map(_texts) : _stored[data];
const _typedRows = data => _rowsOf(data).filter(texts => Object.values(texts).some(text => text.trim()));

// What names a row: "Study / treatment", or "Study / treatment 1 vs treatment 2"
const _pair = (texts, kind = _kind()) => kind.treatments.map(field => texts[field]?.trim()).filter(Boolean).join(" vs ");
const _rowName = texts => [texts.study?.trim(), _pair(texts)].filter(Boolean).join(" / ");
export const networkRowNaming = () => ({ idColumns: _kind().names.length, what: _kind().row });

// Shows the table of one kind of data, with the columns of a measure and these rows: { field: text or number }[]. What has no column is kept with its row.
// The rows of the other kind are stored
function _show(data, measure, rows) {
  const table = el("netTable"), kind = KINDS[data], heads = kind.heads(measure), locked = !KINDS.arms.has(measure);
  if (table.dataset.data && table.dataset.data !== data) _stored[tableData()] = _rowsOf(tableData());
  _stored[data] = [];
  table.dataset.measure = measure;
  table.dataset.data = data;
  table.setAttribute("aria-label", kind.table);
  el("netTableHead").innerHTML = kind.columns(measure).map(field => `<th title="${heads[field].title}">${heads[field].label}</th>`).join("")
    + `<th class="col-actions" title="Row controls: clear or delete the ${kind.row}">Actions</th>`;
  el("netTableBody").innerHTML = "";
  rows.forEach(addNetworkRow);
  if (!rows.length) addNetworkRow();       // a table without a row has nowhere to type

  const menu = el("netData");
  menu.value = data;
  menu.disabled = locked;
  menu.title = locked ? LOCKED : "";
  if (locked) menu.setAttribute("aria-describedby", "netDataLock"); else menu.removeAttribute("aria-describedby");
  for (const [id, text] of [["netDataLock", locked ? LOCKED : ""], ["netDataNote", kind.note(measure)]]) { el(id).textContent = text; el(id).hidden = !text; }
  el("netAddRow").textContent = kind.add;
  updateNetworkWarnings();
}

/** The rows of both kinds of data, { field: text }[], for the choices in the menus. Returns what is not as chosen, as a sentence, or "" */
export function fillNetwork({ arms = [], effects = [] }) {
  const measure = el("netMeasure").value, chosen = el("netData").value, data = KINDS[chosen].has(measure) ? chosen : "effects", rows = { arms, effects };
  _show(data, measure, rows[data]);
  // As the table would hold them: the known columns, as texts
  for (const other of Object.keys(KINDS)) if (other !== data)
    _stored[other] = rows[other].map(row => Object.fromEntries(KINDS[other].fields.filter(field => Object.hasOwn(row, field) && String(row[field] ?? "")).map(field => [field, String(row[field])])));
  updateNetworkWarnings();                 // it says which rows are not shown
  if (data === chosen) return "";
  return `Hazard ratios need reported effects, so ${_typedRows("arms").length ? "the study arms of this session are kept but not shown" : "Data is set to Reported effects"}.`;
}

/** Adds a row; values: { field: text }. Messages are not written again, so that many rows can be added in one go */
function addNetworkRow(values = {}) {
  const row = document.createElement("tr"), kind = _kind(), columns = kind.columns(tableMeasure()), heads = kind.heads(tableMeasure());
  const textOf = field => Object.hasOwn(values, field) ? String(values[field] ?? "") : "";
  row.innerHTML = columns.map(field => `<td><input type="text" data-field="${field}"${kind.names.includes(field) ? ` placeholder="${heads[field].label}"` : ""}></td>`).join("")
    + `<td class="col-actions"><button class="remove-btn" aria-label="Remove ${kind.row}">✖</button> <button class="clear-btn" aria-label="Clear row">🧹</button></td>`;
  row._kept = {};
  for (const field of kind.fields) {
    const input = columns.includes(field) ? _cell(row, field) : null, text = textOf(field);
    if (input) input.value = text; else if (text) row._kept[field] = text;
  }
  row.querySelector(".remove-btn").addEventListener("click", () => _removeRow(row));
  row.querySelector(".clear-btn").addEventListener("click", () => _deps.undoable("Row cleared", () => {
    row.querySelectorAll("input").forEach(input => { input.value = ""; });
    row._kept = {};
    renameRows();
    updateNetworkWarnings();
    _deps.markStale();
  }));
  el("netTableBody").append(row);
  return row;
}

/** Empties the tables of both kinds of data; the one that is shown follows the menus */
export function clearNetwork() {
  _commitPendingDelete();
  fillNetwork({});
}
/** Empties the table that is shown */
export function clearNetworkTable() {
  _commitPendingDelete();
  _show(tableData(), tableMeasure(), []);
}

/** The example data of a measure, of study arms or of reported effects; if there is none, the table is empty */
export const populateNetworkExample = (measure = el("netMeasure").value, data = "arms") => _show(data, measure, networkExample(measure, data));

// ── Undo of a deletion, as in the other tables ───────────────────────────────
let _pending = null;

function _commitPendingDelete() {
  if (!_pending) return;
  _pending.remove();
  _endPendingDelete();
}

function _endPendingDelete() {
  _pending = null;
  hideUndoToast();
  updateNetworkWarnings();
}

function _removeRow(row) {
  if (row === _pending || _rows().length < 2) return;     // pressed again: Undo must stay possible. One row stays
  commitPendingDelete();                                  // of any table
  const texts = _texts(row), had = row.contains(document.activeElement), spot = focusSpot();
  row.classList.add("row-pending-delete");
  _pending = row;
  showUndoToast(_rowName(texts), () => {
    row.classList.remove("row-pending-delete");
    row.removeAttribute("inert");
    _endPendingDelete();
    _deps.markStale();
  }, _commitPendingDelete);
  row.setAttribute("inert", "");
  if (had) rescueFocus(document.activeElement, spot);
  updateNetworkWarnings();
  _deps.markStale();
}

// ── Sessions and CSV files ───────────────────────────────────────────────────
export function gatherNetworkState() {
  return {
    data: tableData(), measure: tableMeasure(), method: el("netMethod").value, ciMethod: el("netCiMethod").value, reference: el("netReference").value, direction: el("netDirection").value,
    funnelComparisons: el("netFunnelComparisons").value,
    rows: _typedRows("arms"), effects: _typedRows("effects"),
  };
}

/** The table that is shown as a CSV file: { headers, rows }. Like the other tables, without what is kept for another measure. The column of a
 * reported effect has the name of the measure, so that the file is read back with it */
export function networkCSV() {
  const columns = _kind().columns(tableMeasure());
  const headers = columns.map(field => field === "effect" ? tableMeasure().toLowerCase() : field);
  return { headers, rows: _rows().map(row => columns.map(field => _cell(row, field).value)).filter(values => values.some(Boolean)) };
}

/** What a file for this table changes besides the rows that are shown: for the preview, plain text. content: from networkFile() (ui-table.js) */
export function networkImportNotes({ data, measure }) {
  const other = data === "arms" ? "effects" : "arms", changes = data !== tableData(), from = tableMeasure(), notes = [];
  const NAMES = { arms: "study arms", effects: "reported effects" }, kept = _typedRows(other).length, replaced = changes ? _typedRows(data).length : 0;
  if (changes) notes.push(`This file has one row per ${data === "arms" ? "study arm" : "comparison"}, so Data changes to ${data === "arms" ? "Study arms" : "Reported effects"}.${kept ? ` The ${NAMES[other]} in the table are kept.` : ""}`);
  // The rows of the other kind have the same menu of measures, which the file can change
  if (kept && measure !== from && KINDS[other].has(from)) notes.push(`The measure changes from ${from} to ${measure}: choose ${from} again when you go back to the ${NAMES[other]}.`);
  if (replaced) notes.push(`The file replaces the ${replaced === 1 ? "row" : `${replaced} rows`} of ${NAMES[data]} that ${replaced === 1 ? "is" : "are"} kept but not shown now.`);
  return notes;
}

/** Fills the table of the kind of data that the file has; the rows of the other kind are kept. network: from networkColumns() (csv.js) */
export function commitImportNetwork(parsed, network) {
  _commitPendingDelete();
  const { data, measure, columns } = networkFile(network);
  el("netMeasure").value = measure;
  const oneLine = text => (text ?? "").replace(/\s*(\r\n|\r|\n)\s*/g, " ");
  _show(data, measure, parsed.rows.map(cells => Object.fromEntries(Object.entries(columns).map(([field, at]) => [field, oneLine(cells[at])]))));
}

// ── Reference treatment ──────────────────────────────────────────────────────
// The menu holds the treatments of the table. Its first choice, with the value "", stands for the first treatment, whichever that is. A treatment that was
// chosen and is no longer in the table stays chosen, and is shown as such: a message says which one takes its place, until it comes back or another is chosen.
let _shown = "";
function _writeReferenceMenu(names, first) {
  const menu = el("netReference"), chosen = menu.value, key = JSON.stringify([names, first, names.includes(chosen) ? "" : chosen]);
  if (key === _shown) return;
  _shown = key;
  const option = (value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; return o; };
  menu.replaceChildren(option("", first === undefined ? "First in the table" : `${first} (first in the table)`), ...names.map(name => option(name, name)),
    ...(chosen && !names.includes(chosen) ? [option(chosen, `${chosen} (not in the table)`)] : []));
  menu.value = chosen;
}

/** Chooses a reference treatment, also one that is not in the table; "" is the first one */
export function setNetworkReference(name) {
  const menu = el("netReference");
  if (![...menu.options].some(o => o.value === name)) { const o = document.createElement("option"); o.value = o.textContent = name; menu.append(o); }
  menu.value = name;
  updateNetworkWarnings();
}

// ── Checks ───────────────────────────────────────────────────────────────────
// Names of one kind that differ only in capitals or spaces, one list for each
function _alike(names) {
  const groups = new Map();
  for (const name of new Set(names)) { const key = name.toLowerCase().replace(/\s+/g, ""); groups.set(key, [...(groups.get(key) ?? []), name]); }
  return [...groups.values()].filter(list => list.length > 1);
}

// Do studies connect all treatments? Asked while the user types, so without the calculation, which then names the parts
function _isConnected({ studies, treatments }) {
  const seen = new Set([treatments[0]]);
  for (let grown = true; grown;) {
    grown = false;
    for (const { arms } of studies) if (arms.some(a => seen.has(a.treatment))) for (const { treatment } of arms) if (!seen.has(treatment)) { seen.add(treatment); grown = true; }
  }
  return seen.size === treatments.length;
}

// What a cell holds for the calculation: a number, NaN if it is empty, or its text if it is no number, which is not the same as empty
const _cellValue = text => { const x = cellNumber(text); return Number.isFinite(x) || isMissingText(text) ? x : text; };

// Messages about rows and studies, one function for each kind of data. read: from networkArms() or networkContrasts(); typed: { row, texts, label } of its rows;
// problems: what is wrong with each of them, null or { page, report }: texts for the page and for a report; warn(message, inReport), errors, excluded: see _prepare()
function _armMessages({ read, typed, problems, measure, warn, errors, excluded }) {
  problems.forEach((problem, i) => {
    if (!problem) return;
    const { label } = typed[i];
    warn(msgExcluded(label, problem.page), msgArmLeftOut(label, problem.report));
    excluded.push({ label, reason: problem.page, report: problem.report });
  });
  for (const { study, treatment } of read.duplicates) {
    errors.push(msgArmTwice(study, treatment));
    typed.filter(({ texts }) => texts.study === study && texts.treatment === treatment).forEach(({ row }) => _mark(row, ["treatment"]));
  }
  for (const { study, reason } of read.leftOut) {
    warn(msgStudyLeftOut(study, reason, measure));
    excluded.push({ label: study, reason: studyLeftOutReason(reason, measure) });
  }
}

// A row that cannot be used leaves its whole study out, so there is one message for each such row, and one entry in the study table for the study
const WRONG_CELLS = { outside_ci: ["effect", "ci_lo", "ci_hi"], se_differs: ["ci_lo", "ci_hi", "se"], extreme: ["effect", "ci_lo", "ci_hi", "se"] };
function _effectMessages({ read, typed, problems, measure, warn, errors, excluded }) {
  typed.forEach(({ row, texts, label }, i) => {
    if (texts.study || !problems[i]) return;                 // it belongs to no study
    warn(msgExcluded(label, problems[i].page), msgRowLeftOut(label, problems[i].report));
    excluded.push({ label, reason: problems[i].page, report: problems[i].report });
  });
  for (const { study, treat1, treat2, rows } of read.duplicates) {
    errors.push(msgPairTwice(study, treat1, treat2));
    rows.forEach(i => _mark(typed[i].row, ["treat1", "treat2"]));
  }
  // If there is a pair twice nothing else is read; what is wrong with single rows is said all the same
  const bad = read.duplicates.length ? [...new Set(typed.filter(({ texts }, i) => texts.study && problems[i]).map(({ texts }) => texts.study))].map(study => ({ study, reason: "bad_row", rows: typed.flatMap(({ texts }, i) => texts.study === study && problems[i] ? [i] : []) })) : [];
  for (const out of [...read.leftOut, ...bad]) {
    const { study, reason, rows = [] } = out, alone = typed.filter(({ texts }) => texts.study === study).length === 1;
    if (reason === "bad_row") {
      for (const i of rows) warn(msgBadComparison(typed[i].label, problems[i].page, alone), msgBadComparison(typed[i].label, problems[i].report, alone));
      const all = key => rows.map(i => { const pair = _pair(typed[i].texts); return pair ? `${pair}: ${problems[i][key]}` : problems[i][key]; }).join("; ");
      excluded.push({ label: study, reason: all("page"), report: all("report") });
      continue;
    }
    const said = { ...out, rows: rows.map(i => ({ ...typed[i].texts, seCI: read.rows[i].seCI, pair: _pair(typed[i].texts) })) };
    rows.forEach(i => { _mark(typed[i].row, WRONG_CELLS[reason].filter(field => !isMissingText(typed[i].texts[field]))); typed[i].row.classList.add("row-error"); });
    warn(msgEffectsLeftOut(said, measure), msgEffectsLeftOut(said, measure, true));
    excluded.push({ label: study, reason: effectsLeftOutReason(said, measure) });
  }
  if (read.misfits.length) warn(msgMisfits(read.studies.filter(s => read.misfits.includes(s.study))));
}

const _mark = (row, fields) => fields.forEach(field => _cell(row, field).classList.add("input-error"));

// Checks the table: marks its cells, and returns what was read (networkArms() or networkContrasts()), the reference treatment that applies, the messages (escaped HTML) and what is left
// out ({ label, reason, report }, plain text, for the study table; report: the reason without the advice on what to type, as in Standard mode).
// Used by the messages below the table and by the run, so that both say the same. reportWarnings: the messages for the reports, in other words
// where those for the page say what to do there
function _prepare() {
  const measure = tableMeasure(), data = tableData(), kind = _kind(), columns = kind.columns(measure), heads = kind.heads(measure), errors = [], warnings = [], typed = [], excluded = [], reportWarnings = [];
  const warn = (message, inReport = message) => { warnings.push(message); reportWarnings.push(inReport); };
  _rows().forEach((row, i) => {
    row.classList.remove("row-error");
    row.querySelectorAll("input").forEach(input => input.classList.remove("input-error"));
    if (isEmptyRow(row)) return;
    const texts = Object.fromEntries(columns.map(field => [field, _cell(row, field).value.trim()]));
    typed.push({ row, texts, label: texts.study ? _rowName(texts) : `Row ${i + 1}` });
  });
  const arms = kind.read(typed.map(({ texts }) => Object.fromEntries(columns.map(field => [field, kind.names.includes(field) ? texts[field] : _cellValue(texts[field])]))), measure);

  // Rows that cannot be used
  const problems = arms[kind.list].map(({ row: i, errors: wrong }) => {
    const { row, texts } = typed[i], wrongFields = columns.filter(field => wrong[field]);
    if (!wrongFields.length) return null;
    const problem = forReport => field => {
      const text = texts[field], name = heads[field].label;
      if (kind.names.includes(field) ? !text : isMissingText(text)) return / is needed$/.test(wrong[field]) ? wrong[field] : `${name} is missing`;
      return !kind.names.includes(field) && !Number.isFinite(cellNumber(text)) ? cellProblem(name, text, forReport) : wrong[field].replace(field, name);
    };
    _mark(row, wrongFields);
    // About more than one cell: limits in the wrong order, or neither a CI nor an SE
    if (/below|is needed$/.test([wrong.ci_lo, wrong.se].join("|"))) _mark(row, ["ci_lo", "ci_hi", ...(wrong.se ? ["se"] : [])]);
    row.classList.add("row-error");
    const logs = data === "effects" && isRatio(measure) && ["effect", "ci_lo", "ci_hi"].some(field => / > 0$/.test(wrong[field])) ? ` (type the ${measure} and its CI as ratios, not as logarithms)` : "";
    return { page: describeProblems(wrongFields.map(problem(false))) + logs, report: describeProblems(wrongFields.map(problem(true))) };
  });
  kind.messages({ read: arms, typed, problems, measure, warn, errors, excluded });

  // Studies and treatments
  if (arms.studies.length && arms.treatmentsLeftOut.length) warn(msgTreatmentsLeftOut(arms.treatmentsLeftOut));
  const namesOf = fields => [...new Set(typed.flatMap(({ texts }) => fields.map(field => texts[field])).filter(Boolean))], names = namesOf(kind.treatments);
  for (const list of _alike(names)) warn(msgAlike(list, "treatments"), msgAlike(list, "treatments", true));
  for (const list of _alike(namesOf(["study"]))) warn(msgAlike(list, "studies"), msgAlike(list, "studies", true));
  if (arms.zero.length) warn(msgZeroCells(arms.zero, measure));
  if (arms.clamped.length) warn(msgLowVariances(arms.clamped));

  // The network
  if (typed.length && arms.error && !arms.duplicates.length)
    errors.push(arms.leftOut.some(s => s.reason !== "few_arms") ? "No study can be used, for the reasons given below." : escapeHTML(arms.error));
  if (arms.studies.length) {
    if (!_isConnected(arms)) errors.push(escapeHTML(networkMeta(arms.studies).error));
    else if (arms.treatments.length === 2) warn(msgTwoTreatments(), msgTwoTreatments(true));
  }

  const first = arms.treatments[0] ?? names[0];
  _writeReferenceMenu(names, first);
  const chosen = el("netReference").value;
  let reference = first;
  if (chosen && arms.treatments.includes(chosen)) reference = chosen;
  else if (chosen && arms.treatments.length) warn(msgNoReference(chosen, first, names.includes(chosen)), msgNoReference(chosen, first, names.includes(chosen), true));
  return { data, measure, arms, reference, errors, warnings, excluded, reportWarnings, isEmpty: !typed.length };
}

function _showMessages({ errors, warnings, isEmpty }) {
  const other = tableData() === "arms" ? "effects" : "arms", hidden = _typedRows(other).length;
  const kind = _kind(), heads = kind.heads(tableMeasure()), kept = kind.fields.filter(field => _rows().some(row => row._kept[field]));
  renderWarningBlocks(el("netValidationWarnings"), { errors, warnings: [...warnings, ...(kept.length ? [msgKept(kept.map(field => heads[field].label), [], "measure")] : []),
    ...(hidden ? [msgRowsNotShown(hidden, other, el("netData").disabled)] : [])], hint: isEmpty ? kind.hint : "" });
  refreshPreviewNotes();                     // an import preview speaks of these rows
}

export function updateNetworkWarnings() {
  clearTimeout(_timer);
  _showMessages(_prepare());
}

// ── Run ──────────────────────────────────────────────────────────────────────
export function runNetworkAnalysis() {
  clearTimeout(_timer);
  const checked = _prepare(), { data, measure, arms, reference, errors, warnings, excluded, reportWarnings, isEmpty } = checked;
  const failed = problem => { if (problem) errors.push(escapeHTML(problem)); _showMessages(checked); return false; };
  if (isEmpty || errors.length) return failed();

  const method = el("netMethod").value, ciMethod = el("netCiMethod").value, alpha = _deps.getCiAlpha();
  const smallIsGood = { small: true, large: false }[el("netDirection").value] ?? null;
  let res, inconsistency, contributions, designs, leaveOneOut, ranking, ranks, funnel;
  try {
    res = networkMeta(arms.studies, { method, ciMethod, alpha });
    if (res.error) return failed(res.error);
    inconsistency = networkInconsistency(res);
    contributions = networkContributions(res);
    designs = networkDesigns(res);
    // These two take a second with many studies: here, under the overlay of the run, and never again for a plot
    leaveOneOut = networkLeaveOneOut(res, arms.studies);
    ranking = smallIsGood === null ? null : networkRanking(res, smallIsGood);
    ranks = smallIsGood === null ? null : networkRanks(res, smallIsGood);
    funnel = networkFunnel(res, { comparisons: el("netFunnelComparisons").value, reference: res.treatments.indexOf(reference) });
  } catch (e) {
    return failed(`Error: ${e}`);
  }
  _showMessages(checked);
  if (!res.convergence.converged) _deps.showConvergenceToast([res.convergence.source]);

  // The messages are escaped HTML; the results take plain text
  const toText = html => { const box = document.createElement("div"); box.innerHTML = html; return box.textContent; };
  const texts = list => [...list, ...(res.noT ? [msgNoT()] : [])].map(toText);
  networkState.last = _deps.appState.reportArgs = {
    mode: "network", data, measure, method, ciMethod, alpha, smallIsGood, reference: res.treatments.indexOf(reference),
    arms, res, inconsistency, contributions, designs, leaveOneOut, ranking, ranks, funnel, notRanked: ranking ? "" : toText(msgNotRanked()), excluded, messages: texts(warnings), reportMessages: texts(reportWarnings),
  };
  networkState.pageSize = _pageSize();                      // a browser may have put back an earlier choice when the page was loaded
  showResultsOf("network");
  _renderResults(networkState.last);
  _deps.onRunSuccess();
  return true;
}

// ── Results ──────────────────────────────────────────────────────────────────
// The tables of networkTables() (sections.js), each in its area of index.html
const AREAS = { summary: "networkSummary", estimates: "networkEstimates", league: "netLeague", ranking: "netRanking", ranks: "netRanking", contributions: "netContributions",
  leaveOneOut: "netLeaveOneOut", tests: "netInconsistency", split: "netInconsistency", designs: "netInconsistency", funnel: "netFunnel", studies: "netStudies" };

export function clearNetworkResults() {
  for (const id of [...new Set(Object.values(AREAS)), "networkGraph", "networkForestPlot", "netForestNav", "networkGraphNote", "networkForestNote", "networkRankPlot", "netRankNav", "networkRankNote", "networkFunnelPlot", "networkFunnelNote"]) el(id).innerHTML = "";
  el("netRankogram").style.display = "none";
  networkState.page = networkState.rankPage = 0;
}

const _pageSize = () => { const raw = el("netForestPageSize").value; return raw === "all" ? Infinity : +raw; };
const _forestPage = page => drawNetworkForest(networkState.last, effectProfiles[networkState.last.measure], { page, pageSize: networkState.pageSize, theme: _deps.appState.plotTheme });
const _renderForestNav = makeNavRenderer({
  navId: "netForestNav", prevId: "netForestPrev", nextId: "netForestNext", plot: "network forest plot",
  note: t => `All ${t} treatments except the reference, on the same axis`,
  getKAll: () => networkState.last?.res.treatments.length ?? "?",
  getPage: () => networkState.page,
  setPage: page => { networkState.page = page; },
  redraw: _forestPage,
});
function _drawForest() { _renderForestNav(_forestPage(networkState.page).totalPages); }

// The rankogram, only with a direction. Its pages are turned with its buttons: ← and → turn the forest plot
const _ranksPage = page => drawNetworkRanks(networkState.last, { page, theme: _deps.appState.plotTheme });
const _renderRankNav = makeNavRenderer({
  navId: "netRankNav", prevId: "netRankPrev", nextId: "netRankNext", plot: "rankogram",
  note: t => `All ${t} treatments, on the same axis`,
  getKAll: () => networkState.last?.res.treatments.length ?? "?",
  getPage: () => networkState.rankPage,
  setPage: page => { networkState.rankPage = page; },
  redraw: _ranksPage,
});
function _drawRanks() {
  el("netRankogram").style.display = networkHasRankPlot(networkState.last) ? "" : "none";
  _renderRankNav(_ranksPage(networkState.rankPage).totalPages);
}

export function redrawNetworkPlots() {
  if (!networkState.last) return;
  drawNetworkGraph(networkState.last, { theme: _deps.appState.plotTheme });
  _drawForest();
  _drawRanks();
  _drawFunnel();
}

function _drawFunnel() { drawNetworkFunnel(networkState.last, { theme: _deps.appState.plotTheme }); }
const _funnelNote = args => { el("networkFunnelNote").innerHTML = networkFunnelNotes(args).map(escapeHTML).join("<br>"); };

// The reports follow the menu. appState.reportArgs can be a copy of networkState.last with a newer plot style
export function updateNetworkFunnel() {
  const { last } = networkState, comparisons = el("netFunnelComparisons").value, { appState } = _deps;
  if (!last || last.funnel.choice === comparisons) return;
  const funnel = networkFunnel(last.res, { comparisons, reference: last.reference });
  networkState.last = { ...last, funnel };
  if (appState.reportArgs?.mode === "network") appState.reportArgs = { ...appState.reportArgs, funnel };
  el("netFunnel").innerHTML = _block(networkFunnelData(networkState.last));
  _funnelNote(networkState.last);
  _drawFunnel();
}

// A header or a label of the summary: with the <em> of sections.js, the rest escaped
const rich = text => cellRich(text).map(r => r.italic ? `<em>${escapeHTML(r.text)}</em>` : r.sub ? `<sub>${escapeHTML(r.text)}</sub>` : escapeHTML(r.text)).join("");

// A table in a box that scrolls sideways. With nameHeaders (sections.js) the headers are names. In the league table the diagonal has names too, and an
// interval goes below its estimate
function _table(t) {
  const league = t.id === "league", named = t.nameColumn ?? 0;
  const cell = (text, i, r) => {
    const self = league && i === r + 1;
    const shown = league && i && !self ? escapeHTML(text).replace(/ (\[.*\])$/, ' <span class="net-ci">$1</span>') : escapeHTML(text);
    if (i === named) return `<th scope="row">${shown}</th>`;
    const kind = self ? "net-self" : t.textColumns?.includes(i) ? "net-text" : "";
    return `<td${kind ? ` class="${kind}"` : ""}>${shown}</td>`;
  };
  const kind = league ? " net-names net-league" : t.id === "tests" ? "" : t.nameHeaders || t.id === "designs" ? " net-names net-heads" : " net-names";   // names, or the fixed labels of the tests
  return `<div class="net-scroll"><table class="reg-table net-table${kind}" aria-label="${escapeHTML(t.title)}">
    <thead><tr>${t.headers.map((h, i) => `<th scope="col"${i === named || t.textColumns?.includes(i) ? ' class="net-text"' : ""}>${t.nameHeaders ? escapeHTML(h) : rich(h)}</th>`).join("")}</tr></thead>
    <tbody>${t.rows.map((row, r) => `<tr>${row.map((text, i) => cell(text, i, r)).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

const _block = t => `<h4 class="net-title">${escapeHTML(t.title)}${hBtn(t.help)}</h4>${t.csv
  ? `<div class="plot-export"><button type="button" class="export-btn" id="netCsv-${t.id}">CSV of all comparisons</button></div>` : ""}${t.rows.length ? _table(t) : ""}
  <p class="reg-note">${networkNoteLines(t).map(escapeHTML).join("<br>")}</p>`;

// What a table offers for download, as csv of sections.js says
const _download = ({ file, data }) => { const { headers, rows } = data(); downloadBlob(serializeCSV(headers, rows), file, "text/csv;charset=utf-8;"); };

function _summary(t) {
  const badge = t.convergence ? `<div class="convergence-warning">⚠ ${escapeHTML(t.convergence.text)}</div>` : "";
  return `<h3>${escapeHTML(t.title)}${hBtn(t.help)}</h3>${badge}
    <p>${escapeHTML(t.headline)}</p>
    <p>${t.lines.map(([label, value]) => `${rich(label)}: ${escapeHTML(value)}`).join("<br>\n")}</p>
    ${t.notes.map(note => `<p class="reg-note">${escapeHTML(note)}</p>`).join("")}`;
}

function _renderResults(args) {
  el("results").innerHTML = "";
  clearNetworkResults();
  for (const t of networkTables(args)) {
    el(AREAS[t.id]).insertAdjacentHTML("beforeend", t.id === "summary" ? _summary(t) : _block(t));
    if (t.csv) el(`netCsv-${t.id}`).addEventListener("click", () => _download(t.csv));
  }
  redrawNetworkPlots();
  el("networkGraphNote").textContent = networkGraphNote(args);
  el("networkForestNote").textContent = networkForestNote(args);
  el("networkRankNote").textContent = networkHasRankPlot(args) ? networkRanksNote(args) : "";
  _funnelNote(args);
}
