// =============================================================================
// ui-network.js — Network mode: the table with one row per study arm, its settings, messages and run
//
// The columns of the table follow the measure (NETWORK_INPUTS in network.js). The rows are read by the measure whose columns they have
// (tableMeasure()), never by the menu, whose value changes before the table does. What is typed under a column that the measure lacks stays
// with its row (row._kept, also saved in sessions) and comes back with a measure that has the column.
//
// Public API:
//   networkState              last: the last run, as it was put in appState.reportArgs (its fields: runNetworkAnalysis()), or null;
//                             page, pageSize: of the forest plot
//   initNetwork(deps)         call once from init(); wires the event listeners
//   gatherNetworkState()      the data and settings for a session
//   fillNetworkTable(measure, rows), clearNetwork(), populateNetworkExample(), setNetworkReference(name)
//   updateNetworkWarnings()   writes the messages below the table again
//   runNetworkAnalysis()      true if there are results
//   redrawNetworkPlots()      in the plot style of now
//   clearNetworkResults()     empties the results of this mode
//   networkCSV(), commitImportNetwork(parsed, network)
// =============================================================================

import { NETWORK_INPUTS, networkArms, networkFunnel, networkInconsistency, networkMeta, networkRanking } from "../stats/analysis.js";
import { effectProfiles } from "../core/profiles.js";
import { escapeHTML } from "../core/utils-html.js";
import { cellRich, NETWORK_LABELS, networkForestNote, networkGraphNote, networkTables } from "../io/sections.js";
import { drawNetworkForest, drawNetworkGraph } from "../plots/plots.js";
import { focusSpot, renameRows, rescueFocus } from "./ui-a11y.js";
import { showResultsOf } from "./ui-mode.js";
import { makeNavRenderer } from "./ui-nav.js";
import { hBtn } from "./ui-render.js";
import { cellNumber, cellProblem, isMissingText } from "./ui-settings.js";
import { isEmptyRow } from "./ui-state.js";
import { commitPendingDelete, hideUndoToast, moveNeighbour, networkFileMeasure, refreshPreviewUI, registerDeleteCompanion, showUndoToast } from "./ui-table.js";
import { describeProblems, EMPTY_HINT_NETWORK, msgAlike, msgArmLeftOut, msgArmTwice, msgExcluded, msgKept, msgLowVariances, msgNoReference, msgNoT, msgNotRanked, msgStudyLeftOut, msgTreatmentsLeftOut, msgTwoTreatments,
  msgZeroCells, renderWarningBlocks, studyLeftOutReason } from "./ui-warnings.js";
import { networkExample } from "./network-examples.js";

const el = id => document.getElementById(id);

// The columns after study and treatment, of all measures
const column = (key, title) => ({ label: NETWORK_LABELS[key], title });
const COLUMNS = {
  events: column("events", "Number of participants with the event (for rates: number of events)"),
  n:      column("n", "Number of participants in this arm"),
  mean:   column("mean", "Mean of the outcome in this arm"),
  sd:     column("sd", "Standard deviation of the outcome in this arm"),
  time:   column("time", "Total time that the participants of this arm were observed, such as person-years. The same unit in all studies"),
};
const LABELS = { study: "Study", treatment: "Treatment", ...Object.fromEntries(Object.entries(COLUMNS).map(([key, c]) => [key, c.label])) };
const FIELDS = ["study", "treatment", ...Object.keys(COLUMNS)];

export const networkState = { last: null, page: 0, pageSize: 30 };
let _deps, _timer;

export function initNetwork(deps) {
  _deps = deps;                    // { appState, markStale, getCiAlpha, onRunSuccess, showConvergenceToast, undoable, examples }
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
  el("netMeasure").addEventListener("change", () => {
    commitPendingDelete();                 // else Undo would bring back a row of the old columns
    const measure = el("netMeasure").value;
    if (_deps.examples) populateNetworkExample(measure); else fillNetworkTable(measure, _rows().map(_texts));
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

  fillNetworkTable(el("netMeasure").value, []);
}

// ── Table ─────────────────────────────────────────────────────────────────────
const tableMeasure = () => el("netTable").dataset.measure;
const columnsOf = measure => ["study", "treatment", ...NETWORK_INPUTS[measure]];
const _rows = () => [...el("netTableBody").rows].filter(row => !row.classList.contains("row-pending-delete"));
const _cell = (row, field) => row.querySelector(`input[data-field="${field}"]`);

// Everything typed in a row, also under columns of another measure: { field: text }, without the empty ones
function _texts(row) {
  const texts = { ...row._kept };
  for (const input of row.querySelectorAll("input")) if (input.value !== "") texts[input.dataset.field] = input.value;
  return Object.fromEntries(FIELDS.filter(field => texts[field]).map(field => [field, texts[field]]));
}

/** Gives the table the columns of a measure and these rows: { study, treatment, events, … }, texts or numbers. What has no column is kept. */
export function fillNetworkTable(measure, rows) {
  el("netTable").dataset.measure = measure;
  el("netTableHead").innerHTML = `<th title="Name of the study: the same in the row of each of its arms">Study</th><th title="The treatment of this arm: written the same way in every study">Treatment</th>`
    + NETWORK_INPUTS[measure].map(key => `<th title="${COLUMNS[key].title}">${COLUMNS[key].label}</th>`).join("")
    + `<th class="col-actions" title="Row controls: clear or delete the arm">Actions</th>`;
  el("netTableBody").innerHTML = "";
  rows.forEach(addNetworkRow);
  if (!rows.length) addNetworkRow();       // a table without a row has nowhere to type
  updateNetworkWarnings();
}

/** Adds a row; values: { field: text }. Messages are not written again, so that many rows can be added in one go */
function addNetworkRow(values = {}) {
  const row = document.createElement("tr"), columns = columnsOf(tableMeasure());
  const textOf = field => Object.hasOwn(values, field) ? String(values[field] ?? "") : "";
  row.innerHTML = columns.map(field => `<td><input type="text" data-field="${field}"${field === "study" || field === "treatment" ? ` placeholder="${LABELS[field]}"` : ""}></td>`).join("")
    + `<td class="col-actions"><button class="remove-btn" aria-label="Remove arm">✖</button> <button class="clear-btn" aria-label="Clear row">🧹</button></td>`;
  row._kept = {};
  for (const field of FIELDS) {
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

/** Empties the table, with the columns of the measure in the menu */
export function clearNetwork() {
  _commitPendingDelete();
  fillNetworkTable(el("netMeasure").value, []);
}

export const populateNetworkExample = (measure = el("netMeasure").value) => fillNetworkTable(measure, networkExample(measure));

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
  const { study, treatment } = _texts(row), had = row.contains(document.activeElement), spot = focusSpot();
  row.classList.add("row-pending-delete");
  _pending = row;
  showUndoToast([study, treatment].map(name => name?.trim()).filter(Boolean).join(" / "), () => {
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
    measure: tableMeasure(), method: el("netMethod").value, ciMethod: el("netCiMethod").value, reference: el("netReference").value, direction: el("netDirection").value,
    rows: _rows().map(_texts).filter(texts => Object.values(texts).some(text => text.trim())),
  };
}

/** The table as a CSV file: { headers, rows }. Like the other tables, without what is kept for another measure */
export function networkCSV() {
  const headers = columnsOf(tableMeasure());
  return { headers, rows: _rows().map(row => headers.map(field => _cell(row, field).value)).filter(values => values.some(Boolean)) };
}

/** Fills the table from a file. network: from networkColumns() (csv.js) */
export function commitImportNetwork(parsed, network) {
  _commitPendingDelete();
  const measure = networkFileMeasure(network);
  el("netMeasure").value = measure;
  const oneLine = text => (text ?? "").replace(/\s*(\r\n|\r|\n)\s*/g, " ");
  fillNetworkTable(measure, parsed.rows.map(cells => Object.fromEntries(Object.entries(network.columns).map(([field, at]) => [field, oneLine(cells[at])]))));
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

// Checks the table: marks its cells, and returns the arms (networkArms()), the reference treatment that applies, the messages (escaped HTML) and what is left out
// ({ label, reason, report }, plain text, for the study table; report: the reason without the advice on what to type, as in Standard mode).
// Used by the messages below the table and by the run, so that both say the same. reportWarnings: the messages for the reports, in other words
// where those for the page say what to do there
function _prepare() {
  const measure = tableMeasure(), columns = columnsOf(measure), errors = [], warnings = [], typed = [], excluded = [], reportWarnings = [];
  const warn = (message, inReport = message) => { warnings.push(message); reportWarnings.push(inReport); };
  _rows().forEach((row, i) => {
    row.classList.remove("row-error");
    row.querySelectorAll("input").forEach(input => input.classList.remove("input-error"));
    if (isEmptyRow(row)) return;
    const texts = Object.fromEntries(columns.map(field => [field, _cell(row, field).value.trim()])), { study, treatment } = texts;
    typed.push({ row, texts, label: !study ? `Row ${i + 1}` : treatment ? `${study} / ${treatment}` : study });
  });
  const arms = networkArms(typed.map(({ texts }) => Object.fromEntries(columns.map(field => [field, field in COLUMNS ? cellNumber(texts[field]) : texts[field]]))), measure);

  // Rows that cannot be used
  arms.arms.forEach(({ row: i, errors: wrong }) => {
    const { row, texts, label } = typed[i], wrongFields = columns.filter(field => wrong[field]);
    const problem = forReport => field => {
      const text = texts[field], name = LABELS[field];
      if (isMissingText(text)) return `${name} is missing`;
      return field in COLUMNS && !Number.isFinite(cellNumber(text)) ? cellProblem(name, text, forReport) : wrong[field].replace(field, name);
    };
    wrongFields.forEach(field => _cell(row, field).classList.add("input-error"));
    row.classList.toggle("row-error", wrongFields.length > 0);
    if (!wrongFields.length) return;
    const reason = describeProblems(wrongFields.map(problem(false))), inReport = describeProblems(wrongFields.map(problem(true)));
    warn(msgExcluded(label, reason), msgArmLeftOut(label, inReport));
    excluded.push({ label, reason, report: inReport });
  });
  for (const { study, treatment } of arms.duplicates) {
    errors.push(msgArmTwice(study, treatment));
    typed.filter(({ texts }) => texts.study === study && texts.treatment === treatment).forEach(({ row }) => _cell(row, "treatment").classList.add("input-error"));
  }

  // Studies and treatments
  for (const { study, reason } of arms.leftOut) {
    warn(msgStudyLeftOut(study, reason, measure));
    excluded.push({ label: study, reason: studyLeftOutReason(reason, measure) });
  }
  if (arms.studies.length && arms.treatmentsLeftOut.length) warn(msgTreatmentsLeftOut(arms.treatmentsLeftOut));
  const namesOf = field => [...new Set(typed.map(({ texts }) => texts[field]).filter(Boolean))], names = namesOf("treatment");
  for (const list of _alike(names)) warn(msgAlike(list, "treatments"), msgAlike(list, "treatments", true));
  for (const list of _alike(namesOf("study"))) warn(msgAlike(list, "studies"), msgAlike(list, "studies", true));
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
  return { measure, arms, reference, errors, warnings, excluded, reportWarnings, isEmpty: !typed.length };
}

function _showMessages({ errors, warnings, isEmpty }) {
  const kept = Object.keys(COLUMNS).filter(field => _rows().some(row => row._kept[field]));
  renderWarningBlocks(el("netValidationWarnings"), { errors, warnings: [...warnings, ...(kept.length ? [msgKept(kept.map(field => LABELS[field]), [], "measure")] : [])], hint: isEmpty ? EMPTY_HINT_NETWORK : "" });
}

export function updateNetworkWarnings() {
  clearTimeout(_timer);
  _showMessages(_prepare());
}

// ── Run ──────────────────────────────────────────────────────────────────────
export function runNetworkAnalysis() {
  clearTimeout(_timer);
  const checked = _prepare(), { measure, arms, reference, errors, warnings, excluded, reportWarnings, isEmpty } = checked;
  const failed = problem => { if (problem) errors.push(escapeHTML(problem)); _showMessages(checked); return false; };
  if (isEmpty || errors.length) return failed();

  const method = el("netMethod").value, ciMethod = el("netCiMethod").value, alpha = _deps.getCiAlpha();
  const smallIsGood = { small: true, large: false }[el("netDirection").value] ?? null;
  let res, inconsistency, ranking, funnel;
  try {
    res = networkMeta(arms.studies, { method, ciMethod, alpha });
    if (res.error) return failed(res.error);
    inconsistency = networkInconsistency(res);
    ranking = smallIsGood === null ? null : networkRanking(res, smallIsGood);
    funnel = networkFunnel(res, { reference: res.treatments.indexOf(reference) });
  } catch (e) {
    return failed(`Error: ${e}`);
  }
  _showMessages(checked);
  if (!res.convergence.converged) _deps.showConvergenceToast([res.convergence.source]);

  // The messages are escaped HTML; the results take plain text
  const toText = html => { const box = document.createElement("div"); box.innerHTML = html; return box.textContent; };
  const texts = list => [...list, ...(res.noT ? [msgNoT()] : [])].map(toText);
  networkState.last = _deps.appState.reportArgs = {
    mode: "network", measure, method, ciMethod, alpha, smallIsGood, reference: res.treatments.indexOf(reference),
    arms, res, inconsistency, ranking, funnel, notRanked: ranking ? "" : toText(msgNotRanked()), excluded, messages: texts(warnings), reportMessages: texts(reportWarnings),
  };
  networkState.pageSize = _pageSize();                      // a browser may have put back an earlier choice when the page was loaded
  showResultsOf("network");
  _renderResults(networkState.last);
  _deps.onRunSuccess();
  return true;
}

// ── Results ──────────────────────────────────────────────────────────────────
// The tables of networkTables() (sections.js), each in its area of index.html
const AREAS = { summary: "networkSummary", estimates: "networkEstimates", league: "netLeague", ranking: "netRanking", tests: "netInconsistency", split: "netInconsistency", studies: "netStudies" };

export function clearNetworkResults() {
  for (const id of [...new Set(Object.values(AREAS)), "networkGraph", "networkForestPlot", "netForestNav", "networkGraphNote", "networkForestNote"]) el(id).innerHTML = "";
  networkState.page = 0;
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

export function redrawNetworkPlots() {
  if (!networkState.last) return;
  drawNetworkGraph(networkState.last, { theme: _deps.appState.plotTheme });
  _drawForest();
}

// A header or a label of the summary: with the <em> of sections.js, the rest escaped
const rich = text => cellRich(text).map(r => r.italic ? `<em>${escapeHTML(r.text)}</em>` : r.sub ? `<sub>${escapeHTML(r.text)}</sub>` : escapeHTML(r.text)).join("");

// A table in a box that scrolls sideways. In the league table the headers are names, the diagonal too, and an interval goes below its estimate
function _table(t) {
  const league = t.id === "league", named = t.nameColumn ?? 0;
  const cell = (text, i, r) => {
    const self = league && i === r + 1;
    const shown = league && i && !self ? escapeHTML(text).replace(/ (\[.*\])$/, ' <span class="net-ci">$1</span>') : escapeHTML(text);
    if (i === named) return `<th scope="row">${shown}</th>`;
    const kind = self ? "net-self" : t.textColumns?.includes(i) ? "net-text" : "";
    return `<td${kind ? ` class="${kind}"` : ""}>${shown}</td>`;
  };
  const kind = league ? " net-names net-league" : t.id === "tests" ? "" : " net-names";      // names, or the fixed labels of the tests
  return `<div class="net-scroll"><table class="reg-table net-table${kind}" aria-label="${escapeHTML(t.title)}">
    <thead><tr>${t.headers.map((h, i) => `<th scope="col"${i === named || t.textColumns?.includes(i) ? ' class="net-text"' : ""}>${league ? escapeHTML(h) : rich(h)}</th>`).join("")}</tr></thead>
    <tbody>${t.rows.map((row, r) => `<tr>${row.map((text, i) => cell(text, i, r)).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

// In the note of the split table, each reason starts a line with its mark
const _block = t => `<h4 class="net-title">${escapeHTML(t.title)}${hBtn(t.help)}</h4>${t.rows.length ? _table(t) : ""}
  <p class="reg-note">${t.id === "split" ? escapeHTML(t.note).replace(/ (?=[ᵃᵇᶜ] )/g, "<br>") : escapeHTML(t.note)}</p>`;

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
  for (const t of networkTables(args)) el(AREAS[t.id]).insertAdjacentHTML("beforeend", t.id === "summary" ? _summary(t) : _block(t));
  redrawNetworkPlots();
  el("networkGraphNote").textContent = networkGraphNote(args);
  el("networkForestNote").textContent = networkForestNote(args);
}
