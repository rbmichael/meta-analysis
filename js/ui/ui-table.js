// =============================================================================
// ui-table.js — Input table CRUD, drag-reorder, undo deletion, CSV helpers,
//               and collectStudies() data extraction.
//
// Parallel to ui-render.js: this module owns all stateful DOM mutations on
// the #inputTable element.  ui.js imports these functions and calls them on
// DOM events; this module never imports from ui.js.
//
// Dependency injection: call initTable(callbacks) once from ui.js init()
// before any table operations are performed.
// =============================================================================

import { effectProfiles } from "../core/profiles.js";
import { validateRow, getSoftWarnings, readModValue, isEmptyRow, tableType, typedValue, convertRow, ofGroup } from "./ui-state.js";
import { SUMMARY_FIELDS } from "../core/convert.js";
import { cellNumber, isMissingText, isNumberLike } from "./ui-settings.js";
import { escapeHTML } from "../core/utils-html.js";
import { renderWarningBlocks, EMPTY_HINT, CONVERT_HINT, describeProblems, msgExcluded, msgNonNumericMod, msgLoneGroup, msgLogColumn, msgMinVarClamp, msgKept, analysisChecks } from "./ui-warnings.js";
import { MIN_VAR } from "../core/constants.js";
import { buildTag } from "./ui-render.js";
import { parseCSV, detectCsvFormat, detectEffectType, SUMMARY_COLUMNS, summaryColumn, readDist, writeDist, givenBySummary, unusedColumns, networkColumns, networkFileContent } from "../io/csv.js";
import { readTextFile } from "../io/io.js";
import { announce, byKeyboard, focusFirst, focusSpot, renameRows, rescueFocus } from "./ui-a11y.js";
import { currentMode } from "./ui-mode.js";

// Pre-post designs, where a blank r is allowed and means 0.5
const PAIRED_TYPES = new Set(["MD_paired", "SMD_paired", "SMCC"]);

// Descriptive titles for each input column name, used as <th title="..."> tooltips.
const INPUT_TITLES = {
  m1: "Mean — group 1",      sd1: "SD — group 1",      n1: "n — group 1",
  m2: "Mean — group 2",      sd2: "SD — group 2",      n2: "n — group 2",
  m_pre: "Mean — pre",       sd_pre: "SD — pre",
  m_post: "Mean — post",     sd_post: "SD — post",
  n:  "Sample size",         r:  "Correlation",
  a:  "Events — group 1",    b:  "Non-events — group 1",
  c:  "Events — group 2",    d:  "Non-events — group 2",
  x:  "Events / successes",
  yi: "Effect size",         vi: "Variance",
  hr: "Hazard ratio",        ci_lo: "CI lower bound",  ci_hi: "CI upper bound",
  x1: "Events — group 1",    t1: "Person-time — group 1",
  x2: "Events — group 2",    t2: "Person-time — group 2",
  t:  "Person-time",         m:  "Mean",               sd: "SD",
  ref: "Reference value",    r2: "R²",                 p:  "Number of predictors",
  counts1: "Group 1 counts", counts2: "Group 2 counts",
  alpha: "Cronbach α",       k:  "Number of items",
};

// ── Injected callbacks (set by initTable) ────────────────────────────────────
let _cb = {
  markStale:            () => {},
  scheduleSave:         () => {},
  renderRoBDataGrid:    () => {},
  deleteRobEntry:       (_key) => {},
  onModeratorChanged:   () => {},  // called after any moderator add/remove
  getScaleModerators:   () => [],
  removeScaleModerator: (_name) => {},
  clearScaleModerators: () => {},
  onPreviewChanged:     () => {},  // the file in the import preview, or how it is read, has changed
  networkImportNotes:   () => [],          // what a file for the Network table changes besides the rows that are shown, as texts
  importTarget:         () => "standard",  // the mode whose table the file in the preview goes into
  undoable:             (_text, action) => action(),   // runs an action that removes typed data, and offers to undo it
};

/**
 * Inject dependencies that ui-table.js cannot import without creating a
 * circular dependency.  Call once from ui.js init() before any table use.
 *
 * @param {{ markStale: Function, scheduleSave: Function,
 *           renderRoBDataGrid: Function, deleteRobEntry: Function }} callbacks
 */
export function initTable(callbacks) {
  _cb = { ..._cb, ...callbacks };
  _wireUndoToast();

  // A calculated value is not put into a cell while the user is in it (showCalculated() in ui-state.js), but when it is left
  document.getElementById("inputTable").addEventListener("focusout", e => {
    const row = e.target.closest("tr");
    if (row?._summary) convertRow(row, e.target);
  });

  // Keyboard row reorder: Alt+Up / Alt+Down while any cell in a row is focused.
  document.getElementById("inputTable").addEventListener("keydown", e => {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    const row = e.target.closest("tr");
    if (!row || !row.draggable) return;   // only data rows have draggable=true
    e.preventDefault();
    if (!moveNeighbour(row, e.key === "ArrowUp")) return;
    revalidateTable();                     // the messages are in the order of the rows
    _cb.markStale();
    _cb.scheduleSave();
  });
}

// Moves a row one place up or down by moving its neighbour: a browser takes the focus from a row that is moved itself,
// and a second Alt+↑ would then do nothing. False if there is no neighbour.
export function moveNeighbour(row, up) {
  const other = up ? row.previousElementSibling : row.nextElementSibling;
  if (!other?.querySelector("input")) return false;          // no row, or the header
  if (up) row.after(other); else row.before(other);
  return true;
}

// =============================================================================
// MODERATOR STATE
// Exported as a live array; callers mutate it in place.  Use clearModerators()
// to reset (splice-in-place so the same reference remains valid for importers).
// =============================================================================

/** @type {{ name: string, type: "continuous"|"categorical", transform: string }[]} */
export const moderators = [];

// ── Moderator DOM helpers ────────────────────────────────────────────────────

function makeModTh(name) {
  const th = document.createElement("th");
  th.dataset.mod = name;
  th.title = `Moderator — ${name}`;
  th.innerHTML = `${escapeHTML(name)} <button class="remove-mod-btn" data-mod="${escapeHTML(name)}" title="Remove moderator" aria-label="Remove column ${escapeHTML(name)}">×</button>`;
  th.querySelector(".remove-mod-btn").addEventListener("click", () => {
    _cb.undoable(msgModeratorRemoved(name), () => {
      _cb.removeScaleModerator(name);   // the column may serve both models
      removeModerator(name);
    });
  });
  return th;
}

function makeModTd(name, type) {
  const td = document.createElement("td");
  td.dataset.mod = name;
  const input = document.createElement("input");
  input.dataset.mod = name;
  input.dataset.modType = type;
  input.style.width = "70px";
  input.placeholder = type === "categorical" ? "A/B/…" : "0";
  let _t;
  input.addEventListener("input", () => {
    _cb.markStale();                       // at once: a run started before the timer ends must not be marked as out of date
    clearTimeout(_t);
    _t = setTimeout(() => { revalidateTable(); _cb.scheduleSave(); }, 150);
  });
  td.appendChild(input);
  return td;
}

// ── Moderator CRUD ───────────────────────────────────────────────────────────

export const msgModeratorRemoved = name => `Moderator “${name}” removed`;

/**
 * Low-level: add one moderator to state + DOM.
 * Does not read form inputs; does not call runAnalysis.
 */
function renderModTags() {
  const container = document.getElementById("modTags");
  if (!container) return;
  container.innerHTML = "";
  moderators.forEach(({ name }) => {
    container.appendChild(buildTag(name, () => _cb.undoable(msgModeratorRemoved(name), () => removeModerator(name)), "Remove moderator"));
  });
}

export function doAddModerator(name, type, transform = "linear") {
  if (!name || moderators.some(m => m.name === name)) return;
  moderators.push({ name, type, transform });
  ensureModColumn(name, type);
  renderModTags();
}

/** Add a moderator column to the table without touching moderators[] state. No-op if already present. */
export function ensureModColumn(name, type) {
  const table = document.getElementById("inputTable");
  const headerRow = table.rows[0];
  if ([...headerRow.cells].some(c => c.dataset.mod === name)) return;
  headerRow.insertBefore(makeModTh(name), headerRow.lastElementChild);
  for (let i = 1; i < table.rows.length; i++) {
    table.rows[i].insertBefore(makeModTd(name, type), table.rows[i].lastElementChild);
  }
}

/** Moderator columns in the order of the table: those of the model and those used only for scale. */
export function modColumns() {
  const all = [...moderators, ..._cb.getScaleModerators()];
  return [...document.getElementById("inputTable").rows[0].cells].filter(c => "mod" in c.dataset)
    .map(c => all.find(m => m.name === c.dataset.mod));
}

/** Remove a moderator's table column, unless the model or the scale model still uses it. */
export function removeModColumn(name) {
  if (moderators.some(m => m.name === name) || _cb.getScaleModerators().some(m => m.name === name)) return;
  for (const row of document.getElementById("inputTable").rows) {
    [...row.cells].find(c => c.dataset.mod === name)?.remove();
  }
}

/** Remove a moderator, its interactions and its table column. */
function removeModerator(name) {
  moderators.splice(0, moderators.length, ...moderators.filter(m => m.name !== name));
  // Remove any interaction terms that reference this moderator.
  interactions.splice(0, interactions.length, ...interactions.filter(ix => ix.termA !== name && ix.termB !== name));
  removeModColumn(name);
  renderModTags();
  _cb.onModeratorChanged();
  _cb.markStale();
}

/** Reset all moderators, also those used only for scale: clears state and removes all [data-mod] DOM elements. */
export function clearModerators() {
  _cb.clearScaleModerators();
  moderators.splice(0);
  interactions.splice(0);
  document.querySelectorAll("[data-mod]").forEach(el => el.remove());
  renderModTags();
}

// =============================================================================
// INTERACTION TERM STATE
// Derived terms (A×B outer product) — no table column, computed at analysis time.
// =============================================================================

/** @type {{ name: string, termA: string, termB: string }[]} */
export const interactions = [];

/** Add an interaction between two existing moderators (no-op if already exists). */
export function doAddInteraction(termA, termB) {
  const name = `${termA}×${termB}`;
  if (!termA || !termB || termA === termB) return;
  if (interactions.some(ix => ix.name === name)) return;
  interactions.push({ name, termA, termB });
}

/** Remove a single interaction by its composite name. */
export function removeInteraction(name) {
  interactions.splice(0, interactions.length, ...interactions.filter(ix => ix.name !== name));
}

/** Reset all interactions. */
export function clearInteractions() {
  interactions.splice(0);
}

// =============================================================================
// TABLE HEADER
// =============================================================================

/** Rebuild the header row to match the currently selected effect type. */
export function updateTableHeaders() {
  const type = document.getElementById("effectType").value;
  const profile = effectProfiles[type];
  if (!profile) return;

  const table = document.getElementById("inputTable");
  const headerRow = table.rows[0];
  headerRow.innerHTML = "";
  table.dataset.type = type;                  // the columns that the rows have, for changeTableType()

  // Study column
  const thStudy = document.createElement("th");
  thStudy.textContent = "Study";
  thStudy.title = "Study label or identifier";
  headerRow.appendChild(thStudy);

  // Effect columns
  profile.inputs.forEach(col => {
    const th = document.createElement("th");
    th.textContent = col;
    const title = type === "RBIS" && col === "p" ? "Proportion in group 1" : INPUT_TITLES[col];
    if (title) th.title = title;
    headerRow.appendChild(th);
  });

  // Group column
  const thGroup = document.createElement("th");
  thGroup.title = "Optional subgroup label — used for subgroup analysis";
  thGroup.innerHTML = 'Group <button class="help-btn" data-help="input.group" aria-label="Help: Group" title="Help">?</button>';
  headerRow.appendChild(thGroup);

  // Cluster column — inline help button (avoids importing hBtn from ui.js)
  const thCluster = document.createElement("th");
  thCluster.title = "Optional cluster ID — used for cluster-robust or three-level analysis";
  thCluster.innerHTML = 'Cluster <button class="help-btn" data-help="cluster.id" aria-label="Help: Cluster ID" title="Help">?</button>';
  headerRow.appendChild(thCluster);

  // Moderator columns, also those used only for scale
  new Set([...moderators, ..._cb.getScaleModerators()].map(m => m.name)).forEach(name => headerRow.appendChild(makeModTh(name)));

  // Actions column
  const thActions = document.createElement("th");
  thActions.textContent = "Actions";
  thActions.title = `Row controls: ${profile.groups ? "enter a median, SE or CI, or " : ""}clear or delete the study`;
  headerRow.appendChild(thActions);
}

// =============================================================================
// DRAG-TO-REORDER
// =============================================================================

let _dragRow        = null;
let _dragPointerSrc = null;

function _rowPointerDown(e) { _dragPointerSrc = e.target; }

function _rowDragStart(e) {
  if (_dragPointerSrc && _dragPointerSrc.matches("input, button, select, textarea")) {
    e.preventDefault();
    return;
  }
  _dragRow = this;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "");
  this.classList.add("row-dragging");
}

function _rowDragOver(e) {
  if (!_dragRow || _dragRow === this) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const rect = this.getBoundingClientRect();
  const aboveMid = e.clientY < rect.top + rect.height / 2;
  this.classList.toggle("drag-over-top",    aboveMid);
  this.classList.toggle("drag-over-bottom", !aboveMid);
}

function _rowDragLeave() {
  this.classList.remove("drag-over-top", "drag-over-bottom");
}

function _rowDrop(e) {
  e.preventDefault();
  if (!_dragRow || _dragRow === this) return;
  const rect = this.getBoundingClientRect();
  const insertBefore = e.clientY < rect.top + rect.height / 2;
  this.parentNode.insertBefore(_dragRow, insertBefore ? this : this.nextSibling);
  this.classList.remove("drag-over-top", "drag-over-bottom");
  revalidateTable();
  _cb.markStale();
  _cb.scheduleSave();
}

function _rowDragEnd() {
  _dragRow?.classList.remove("row-dragging");
  document.querySelectorAll("#inputTable .drag-over-top, #inputTable .drag-over-bottom")
    .forEach(r => r.classList.remove("drag-over-top", "drag-over-bottom"));
  _dragRow = null;
}

// =============================================================================
// ADD ROW
// =============================================================================

/**
 * Append a new study row to #inputTable.
 * @param {string[]} [values]  Optional pre-filled values:
 *   [label, ...effectInputs, group, cluster, ...moderatorValues], the last in the order of modColumns()
 */
export function addRow(values) {
  const type = tableType();
  const profile = effectProfiles[type];
  if (!profile) return;

  const table = document.getElementById("inputTable");
  const row = table.insertRow();
  row.draggable = true;
  row._dragHandlers = [
    ["pointerdown", _rowPointerDown],
    ["dragstart",   _rowDragStart],
    ["dragover",    _rowDragOver],
    ["dragleave",   _rowDragLeave],
    ["drop",        _rowDrop],
    ["dragend",     _rowDragEnd],
  ];
  row._dragHandlers.forEach(([evt, fn]) => row.addEventListener(evt, fn));

  const v = values || ["", ...Array(profile.inputs.length).fill(""), "", ""];

  // Study column
  const cellStudy = row.insertCell();
  const inputStudy = document.createElement("input");
  inputStudy.value = v[0] || "";
  cellStudy.appendChild(inputStudy);

  // Effect columns
  profile.inputs.forEach((_, idx) => {
    const cell = row.insertCell();
    const input = document.createElement("input");
    input.value = v[idx + 1] ?? "";   // not ||: a count can be the number 0
    cell.appendChild(input);
  });

  // Group column
  const groupCell = row.insertCell();
  const groupInput = document.createElement("input");
  groupInput.className = "group";
  groupInput.placeholder = "e.g. A";
  groupInput.value = v[profile.inputs.length + 1] || "";
  groupCell.appendChild(groupInput);

  // Cluster column
  const clusterCell = row.insertCell();
  const clusterInput = document.createElement("input");
  clusterInput.className = "cluster";
  clusterInput.placeholder = "e.g. 1";
  clusterInput.value = v[profile.inputs.length + 2] || "";
  clusterCell.appendChild(clusterInput);

  // Moderator columns
  const modOffset = profile.inputs.length + 3;
  modColumns().forEach(({ name, type: mtype }, modIdx) => {
    const td = makeModTd(name, mtype);
    const val = v[modOffset + modIdx];
    if (val !== undefined) td.querySelector("input").value = val;
    row.appendChild(td);
  });

  // Actions. The first button opens the window of ui-convert.js, for an effect type that needs means or SDs
  const actionCell = row.insertCell();
  const convertButton = profile.groups ? `<button class="convert-btn" aria-label="Median, SE or CI" title="Enter a median, SE or CI">±</button> ` : "";
  actionCell.innerHTML = `${convertButton}<button class="remove-btn" aria-label="Remove study">✖</button> <button class="clear-btn" aria-label="Clear row">🧹</button>`;

  // Input listeners — mod inputs are wired by makeModTd; skip them here to avoid double-firing.
  let _valTimer;
  row.querySelectorAll("input:not([data-mod])").forEach(input => {
    input.addEventListener("input", () => {
      _cb.markStale();
      clearTimeout(_valTimer);
      _valTimer = setTimeout(() => {
        revalidateTable();
        _cb.scheduleSave();
      }, 150);
    });
  });

  row.querySelector(".remove-btn").addEventListener("click", () => removeRow(row.querySelector(".remove-btn")));
  row.querySelector(".clear-btn").addEventListener("click",  () => _cb.undoable("Row cleared", () => clearRow(row.querySelector(".clear-btn"))));
  return row;
}

// =============================================================================
// CHANGE OF EFFECT TYPE
// Nothing typed is lost: what the new type has no column for stays with its row (row._kept, also saved in sessions),
// and comes back with a type that has the column.
// =============================================================================

// The name under which a value is kept: that of its column. Where two columns of the same name hold different
// quantities they have names of their own, so that one does not turn into the other: r of a pre-post design and r of a
// correlation, p as the proportion in group 1 (biserial) and p as the number of predictors (partial correlations).
const keyOf = (type, col) => col === "r" && PAIRED_TYPES.has(type) ? "r_pre_post" : col === "p" && type === "RBIS" ? "p_group1" : col;
const KEPT_KEYS = new Set(Object.entries(effectProfiles).flatMap(([type, p]) => p.inputs.map(col => keyOf(type, col))));

// Puts values kept with a row of a session back on it. Names that are no column of any type are dropped.
export function setKept(row, values) {
  const known = Object.entries(values ?? {}).filter(([key, v]) => KEPT_KEYS.has(key) && v !== null && v !== "");
  row._kept = Object.fromEntries(known.map(([key, v]) => [key, String(v)]));
}

// The groups that a summary can belong to, of all effect types: key → name
const GROUP_NAMES = new Map(Object.values(effectProfiles).flatMap(p => p.groups ?? []).map(group => [group.key, group.name]));

// Does one group of a summary hold a number, or a text where one belongs, or a distribution that does not exist, which must be
// said? The level of the CI, a distribution that does exist and the choice to estimate anyway say nothing without a value
export const holdsSummary = texts => Object.keys(SUMMARY_FIELDS).some(field => field !== "level" && !isMissingText(texts[field] ?? ""))
  || !isMissingText(texts.dist ?? "") && !/^(log)?normal$/.test(texts.dist.trim());

/**
 * Gives a row what the study reports in place of means and SDs (row._summary, see ui-state.js), or takes it away (null), and shows
 * the means and SDs that come out of it. Unknown names are dropped, and so is a group that holdsSummary() does not count.
 * @param {object|null} summary  { [key of the group]: { min, q1, med, q3, iqr, max, se, lo, hi, level, dist, anyway } }
 */
export function setSummary(row, summary) {
  const groups = {};
  for (const [key, values] of Object.entries(summary ?? {})) {
    if (!GROUP_NAMES.has(key)) continue;
    const texts = {};
    for (const field of [...Object.keys(SUMMARY_FIELDS), "dist"]) {
      const text = String((Object.hasOwn(values, field) ? values[field] : null) ?? "");
      if (text !== "") texts[field] = text;
    }
    if (!holdsSummary(texts)) continue;
    if (values.anyway === true) texts.anyway = true;
    groups[key] = texts;
  }
  if (Object.keys(groups).length) row._summary = groups; else delete row._summary;
  convertRow(row);
}

/** Gives the table the columns of another effect type, and each row its values in them. */
export function changeTableType(type) {
  const table = document.getElementById("inputTable");
  const old = table.dataset.type, columns = modColumns().map(m => m.name);
  const rows = [...table.rows].slice(1).map(row => {
    const inputs = [...row.querySelectorAll("input")], values = { ...row._kept };
    effectProfiles[old].inputs.forEach((col, i) => {
      const value = typedValue(inputs[i + 1]);
      if (value !== "") values[keyOf(old, col)] = value;
    });
    return { label: inputs[0].value, values, summary: row._summary, group: row.querySelector(".group").value, cluster: row.querySelector(".cluster").value,
      mods: new Map(columns.map(name => [name, readModValue(row, name)])) };
  });
  updateTableHeaders();
  const order = modColumns().map(m => m.name);          // the new headers can have them in another order
  while (table.rows.length > 1) table.deleteRow(1);
  for (const { label, values, summary, group, cluster, mods } of rows) {
    const inputs = effectProfiles[type].inputs.map(col => {
      const key = keyOf(type, col), value = values[key] ?? "";
      delete values[key];
      return value;
    });
    const row = addRow([label, ...inputs, group, cluster, ...order.map(name => mods.get(name))]);
    row._kept = values;
    setSummary(row, summary);
  }
  if (!rows.length) addRow();
}

// =============================================================================
// UNDO DELETION
// One pending deletion at a time.  The row stays in the DOM marked with
// .row-pending-delete (excluded from analysis + session state) until the
// 5-second window expires or the user clicks Undo.
// =============================================================================

const _undoState = { row: null, robKey: null };
const _UNDO_MS   = 5000;

// The table of each other mode has a pending deletion of its own, which ends with that of the Standard table
const _companionCommits = [];
export function registerDeleteCompanion(fn) { _companionCommits.push(fn); }

export function commitPendingDelete() {
  _companionCommits.forEach(commit => commit());
  if (!_undoState.row) return;
  if (_undoState.robKey) _cb.deleteRobEntry(_undoState.robKey);
  _undoState.row._dragHandlers?.forEach(([evt, fn]) => _undoState.row.removeEventListener(evt, fn));
  _undoState.row.remove();
  _undoState.row    = null;
  _undoState.robKey = null;
  _cb.renderRoBDataGrid();
  hideUndoToast();
  revalidateTable();
}

function _cancelPendingDelete() {
  if (!_undoState.row) return;
  _undoState.row.classList.remove("row-pending-delete");
  _undoState.row.removeAttribute("inert");
  _undoState.row    = null;
  _undoState.robKey = null;
  hideUndoToast();
  revalidateTable();
  _cb.markStale();
  _cb.scheduleSave();
}

// The toast that offers Undo. Who used the keyboard gets the focus on the button, as it is at the end of the page; there
// the offer does not run out, and Tab or Escape lead back to where the action was (_toast.spot).
const _toast = { timer: null, ms: 0, expire: null, spot: null };

function _startToastTimer() {
  clearTimeout(_toast.timer);
  _toast.timer = setTimeout(_toast.expire, _toast.ms);
  const bar = document.querySelector("#undoToast .undo-toast-bar");
  if (bar) { const newBar = bar.cloneNode(true); newBar.style.animationDuration = `${_toast.ms}ms`; bar.replaceWith(newBar); }
}

function _wireUndoToast() {
  const toast = document.getElementById("undoToast");
  const btn   = document.getElementById("undoToastBtn");
  btn.addEventListener("focus", () => clearTimeout(_toast.timer));
  btn.addEventListener("blur", () => { if (!toast.hidden) _startToastTimer(); });
  btn.addEventListener("keydown", e => {
    if (e.key !== "Tab" && e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    focusFirst(_toast.spot());
  });
}

function _openToast(text, undoFn, expire, ms, spot) {
  const toast = document.getElementById("undoToast");
  const lbl   = document.getElementById("undoToastLabel");
  const btn   = document.getElementById("undoToastBtn");
  if (!toast) return;
  if (lbl) lbl.textContent = text;
  Object.assign(_toast, { ms, expire, spot });
  _offered = false;                                   // an offer before this one is gone
  btn.onclick = undoFn;
  toast.hidden = false;
  _startToastTimer();
  if (byKeyboard()) btn.focus();                      // its description is the text of the toast
  else announce(`${text}. Undo is available.`);
}

export function showUndoToast(label, undoFn, expire) {
  _openToast(label ? `"${label}" removed` : "Row removed", undoFn, expire, _UNDO_MS, focusSpot());
}

// An offer to undo an action on more than one row: a file, a session, a cleared table. It stays longer than that for a
// deleted row, and ends when anything is changed afterwards (dropUndoOffer), as Undo would take that back too.
let _offered = false;
const _OFFER_MS = 20000;

// spot: focusSpot() from before the action
export function offerUndo(text, undoFn, spot = focusSpot()) {
  const undo = () => {
    const had = document.activeElement?.id === "undoToastBtn";
    dropUndoOffer();
    undoFn();
    if (had) focusFirst(spot());                        // the action has written the table or the tags again
  };
  _openToast(text, undo, dropUndoOffer, _OFFER_MS, spot);
  _offered = true;
}

export function dropUndoOffer() {
  if (_offered) hideUndoToast();
}

export function hideUndoToast() {
  const toast = document.getElementById("undoToast");
  _offered = false;
  clearTimeout(_toast.timer);
  if (!toast) return;
  const had = toast.contains(document.activeElement);
  toast.hidden = true;
  if (had) focusFirst(_toast.spot());
}

// =============================================================================
// REMOVE & CLEAR
// =============================================================================

function removeRow(btn) {
  const table = document.getElementById("inputTable");
  const nonPending = [...table.rows].filter(r => !r.classList.contains("row-pending-delete")).length;
  if (nonPending <= 2) return; // keep at least 1 data row
  if (btn.closest("tr").classList.contains("row-pending-delete")) return;   // pressed again: Undo must stay possible

  commitPendingDelete();

  const row   = btn.closest("tr");
  const label = row.querySelector("input")?.value?.trim() || "";

  row.classList.add("row-pending-delete");
  _undoState.row    = row;
  _undoState.robKey = label || null;

  const had = row.contains(document.activeElement), spot = focusSpot();
  showUndoToast(label, _cancelPendingDelete, commitPendingDelete);
  row.setAttribute("inert", "");                       // it is as good as gone, also for the keyboard
  if (had) rescueFocus(document.activeElement, spot);
  revalidateTable();
  _cb.markStale();
  _cb.scheduleSave();
}

export function clearRow(btn) {
  const row = btn.closest("tr");
  setSummary(row, null);
  row.querySelectorAll("input").forEach(input => { input.value = ""; });
  delete row._kept;
  renameRows();                                     // the study may have lost its label
  revalidateTable();
  _cb.markStale();
  _cb.scheduleSave();
}

// Writes the messages below the table again, for what the table holds now
export function revalidateTable() {
  const { studies, excluded, softWarnings } = collectStudies();
  updateValidationWarnings(studies, excluded, softWarnings);
}

// =============================================================================
// VALIDATION WARNINGS (below input table)
// =============================================================================

export function updateValidationWarnings(studies, excluded, softWarnings) {
  const table      = document.getElementById("inputTable");
  const warningDiv = document.getElementById("validationWarnings");
  const rows       = [...table.rows].slice(1).filter(row => !row.classList.contains("row-pending-delete"));

  // Values of another effect type, which are not on screen
  const kept = [...new Set(rows.flatMap(row => Object.keys(row._kept ?? {})))];
  const inUse = new Set((effectProfiles[tableType()]?.groups ?? []).map(group => group.key));
  const keptGroups = [...GROUP_NAMES.keys()].filter(key => !inUse.has(key) && rows.some(row => row._summary?.[key]));
  const keptLines = kept.length || keptGroups.length ? [msgKept(kept, keptGroups.map(key => GROUP_NAMES.get(key)))] : [];

  // Nothing typed: only what to do
  if (rows.every(isEmptyRow)) { renderWarningBlocks(warningDiv, { hint: EMPTY_HINT, warnings: keptLines }); return; }

  const errLines  = [];
  const warnLines = [...keptLines];

  // Rows that are left out, one line each
  excluded.forEach(e => warnLines.push(msgExcluded(e.label, e.reason)));
  if (excluded.some(e => e.noMeanOrSD)) warnLines.push(CONVERT_HINT);

  // Continuous moderator inputs with non-numeric values, of the rows that are analysed
  rows.forEach((row, idx) => {
    if (row.classList.contains("row-error")) return;
    row.querySelectorAll("input[data-mod]").forEach(inp => {
      if (inp.dataset.modType === "continuous" && inp.classList.contains("input-error"))
        warnLines.push(msgNonNumericMod(rowLabel(row, idx), inp.value.trim(), inp.dataset.mod));
    });
  });

  // Groups of one study
  const groups = new Map();                           // a group can have any name, also one that objects have already
  studies.forEach(s => { if (s.group) groups.set(s.group, [...(groups.get(s.group) ?? []), s.label]); });
  groups.forEach((labels, group) => { if (labels.length < 2) warnLines.push(msgLoneGroup(group, labels[0])); });

  // Soft warnings (already carry descriptive text from profiles.js)
  softWarnings.forEach(w => warnLines.push(escapeHTML(w)));

  // Analysis-level
  const checks = analysisChecks({ studies, skipTinyVi: true });
  errLines.push(...checks.errors);
  warnLines.push(...checks.warnings);

  renderWarningBlocks(warningDiv, { errors: errLines, warnings: warnLines });
}

// The name of a row in messages and results. idx: its place among the rows that are not being deleted, empty ones included
function rowLabel(row, idx) {
  const label = row.querySelector("input")?.value ?? "";
  return label.trim() ? label : `Row ${idx + 1}`;
}

// =============================================================================
// COLLECT STUDIES
// Extracted from the top of runAnalysis() so it can be called independently
// and tested in isolation.  This is also the natural first extract for R-1.
// =============================================================================

/**
 * Parse the input table and return structured data, for the effect type whose columns it has (tableType()).
 *
 * @returns {{ studies: object[], excluded: object[], softWarnings: string[],
 *             missingCorrelation: boolean }}
 */
export function collectStudies(extraMods = []) {
  const type    = tableType();
  const profile = effectProfiles[type];
  if (!profile) return { studies: [], excluded: [], softWarnings: [], missingCorrelation: false };

  const rows      = document.querySelectorAll("#inputTable tr");

  const studies  = [];
  const excluded = [];
  const softWarnings = [];
  let missingCorrelation = false;

  let idx = -1;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.classList.contains("row-pending-delete")) continue;
    idx++;
    const converted = convertRow(row), calculated = Object.assign({}, ...converted.map(c => c.calculated));
    const inputs = [...row.querySelectorAll("input")].map(typedValue);

    const isValid = validateRow(row, converted);
    if (isEmptyRow(row)) continue;

    const group   = row.querySelector(".group")?.value.trim() || "";
    const cluster = row.querySelector(".cluster")?.value.trim() || "";
    const label   = rowLabel(row, idx);

    const studyInput = { label };
    profile.inputs.forEach((key, idx) => {
      const text = inputs[idx + 1];                            // an empty cell is 0 here; validate() has said if it may be
      // but one that may be empty (optional in profiles.js) is missing: +"" is 0, not missing
      const empty = profile.optional?.includes(key) ? NaN : 0;
      studyInput[key] = key in calculated ? calculated[key] : profile.rawInputs?.has(key) ? text : text.trim() === "" ? empty : cellNumber(text);
    });

    // Paired designs: compute() assumes r = 0.5 when r is missing
    if (profile.optional?.includes("r") && isValid && !isFinite(studyInput.r)) missingCorrelation = true;

    if (!isValid) {
      const problems = JSON.parse(row.dataset.validationErrors);
      const order = [...profile.inputs, ...converted.map(c => `summary ${c.group.key}`)];
      // Only a mean or SD of a group with an n is missing: perhaps the study reports something else
      const noMeanOrSD = (profile.groups ?? []).some(g => !row._summary?.[g.key] && !problems[g.n] && [g.mean, g.sd].some(key => key && problems[key] === `${key} is missing`));
      const texts = order.filter(key => problems[key]).map(key => problems[key]), skewed = converted.filter(c => c.reason);
      const forReport = skewed.length ? { skewed: true, report: describeProblems(texts.map(text => { const c = skewed.find(c => ofGroup(c.group, c.problem) === text); return c ? ofGroup(c.group, c.reason) : text; })) } : {};
      excluded.push({ label, reason: describeProblems(texts), noMeanOrSD, ...forReport });
      continue;
    }

    const study = profile.compute(studyInput);

    if (!isFinite(study.yi) || !isFinite(study.vi)) {
      excluded.push({ label, reason: "no effect size can be calculated from these numbers (are some far too large or too small?)" });
      continue;
    }

    softWarnings.push(...converted.filter(c => c.warning).map(c => `${label}: ${ofGroup(c.group, c.warning)}`));
    softWarnings.push(...getSoftWarnings(studyInput, type, label));
    if (study.vi === MIN_VAR) softWarnings.push(msgMinVarClamp(label));

    study.group   = group;
    study.cluster = cluster;
    // Where a mean or SD was not typed. values: the numbers that the study reports; the mean, SD and n are those of the study itself
    const notTyped = converted.filter(c => Object.keys(c.calculated).length)
      .map(({ group: { key, name }, values, meanFrom, sdFrom, dist, skew }) => ({ key, name, values, meanFrom, sdFrom, dist, skew }));
    if (notTyped.length) study.converted = notTyped;

    study.mods = Object.create(null);           // read with modValue(). A moderator may be named "__proto__"
    const readMod = ({ name, type: mtype }) => {
      const raw = readModValue(row, name).trim();
      study.mods[name] = mtype === "continuous" ? cellNumber(raw) : raw;
    };
    moderators.forEach(readMod);
    extraMods.forEach(mod => { if (!Object.hasOwn(study.mods, mod.name)) readMod(mod); });   // scale moderators

    studies.push(study);
  }

  return { studies, excluded, softWarnings, missingCorrelation };
}

// =============================================================================
// CSV — the columns of what studies report in place of means and SDs (their names: csv.js)
// =============================================================================

// Where the first column of a file with this name is, in any case; -1 if there is none
const columnAt = (headers, name) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());

/**
 * The columns of a file with the names of summary columns of one effect type. A level of a CI says nothing by itself, nor
 * does a distribution that is a number (a distance): a group has such columns if one of them has a value, or `dist` a word.
 * @returns {{ group: object, field: string, idx: number }[]}  field: of row._summary; idx: of the column
 */
function summaryNamed(headers, rows, type) {
  const at = name => columnAt(headers, name);
  return (effectProfiles[type].groups ?? []).flatMap(group => {
    const columns = Object.keys(SUMMARY_COLUMNS).map(field => ({ group, field, idx: at(summaryColumn(field, group)) })).filter(c => c.idx >= 0);
    const says = ({ field, idx }) => field === "dist" ? rows.some(r => !isMissingText(r[idx]) && !isNumberLike(r[idx])) : field !== "level";
    return columns.some(says) ? columns : [];
  });
}

/**
 * Those of them that hold summaries: all, if at least one row lacks a mean or SD that the type asks for, and otherwise none,
 * as such a name is then that of a moderator.
 */
export function summaryColumnsOf(headers, rows, type) {
  const needed = (effectProfiles[type].groups ?? []).flatMap(g => [g.mean, g.sd]).filter(Boolean).map(name => columnAt(headers, name));
  return rows.some(r => needed.some(i => i < 0 || isMissingText(r[i]))) ? summaryNamed(headers, rows, type) : [];
}

/**
 * What a CSV file holds of the summaries of these rows of the table: only the columns that have something in them. Like
 * the values of another effect type (row._kept), the summaries of groups that this type does not have are not written.
 * @returns {{ names: string[], cells: string[][] }}  the column names, and their cells for each row
 */
export function summaryExport(rows) {
  const groups = effectProfiles[tableType()].groups ?? [];
  const texts = rows.map(row => Object.fromEntries(groups.flatMap(group => {
    const summary = row._summary?.[group.key];
    if (!summary) return [];
    return Object.keys(SUMMARY_COLUMNS).map(field => {
      const text = field === "dist" ? writeDist(summary.dist, summary.anyway) : summary[field] ?? "";
      return [summaryColumn(field, group), isMissingText(text) ? "" : text.trim()];
    });
  })));
  const names = groups.flatMap(group => Object.keys(SUMMARY_COLUMNS).map(field => summaryColumn(field, group)))
    .filter(name => texts.some(t => t[name]));
  return { names, cells: texts.map(t => names.map(name => t[name] ?? "")) };
}

// The summary of one row of a file, as setSummary() takes it
function rowSummary(columns, values) {
  const summary = {};
  for (const { group, field, idx } of columns) {
    const text = values[idx];
    if (!isMissingText(text)) Object.assign(summary[group.key] ??= {}, field === "dist" ? readDist(text) : { [field]: text });
  }
  return summary;
}

// =============================================================================
// CSV IMPORT — preview helpers
// classifyColumns and refreshPreviewUI are used by the import preview dialog.
// The full previewCSV / commitImport / cancelImport orchestration lives in
// ui.js alongside detectEffectType and the effect-type selector event handler.
// =============================================================================

/**
 * Classify the columns of a CSV file for the chosen effect type. A mean or SD that is no column, but that the summary
 * columns can give, is not missing, nor is an SD that the type does not use.
 * @returns {{ matched: string[], summary: string[], missing: string[], modCols: string[],
 *             structural: string[], confidence: "full"|"partial"|"none" }}
 */
function classifyColumns(headers, rows, type) {
  const profile    = effectProfiles[type];
  const structural = new Set(["study", "group", "cluster"]);
  const lowerHdr   = new Set(headers.map(h => h.toLowerCase()));

  const found      = new Set(summaryColumnsOf(headers, rows, type).map(c => c.idx));
  const summary    = headers.filter((_, i) => found.has(i));                    // in the order of the file
  const given      = givenBySummary(profile, lowerHdr);
  const matched    = profile.inputs.filter(i =>  lowerHdr.has(i.toLowerCase()));
  const needed     = profile.inputs.filter(i =>  lowerHdr.has(i.toLowerCase()) || !unusedColumns(profile).includes(i));
  const missing    = needed.filter(i => !lowerHdr.has(i.toLowerCase()) && !given.includes(i));
  const modCols    = mapColumns(headers, [...structural, ...profile.inputs, ...summary]).modCols.map(c => c.name);
  const structCols = headers.filter(h =>  structural.has(h.toLowerCase()));

  const score      = needed.length > 0 ? (needed.length - missing.length) / needed.length : 0;
  const confidence = score === 1 ? "full" : score > 0 ? "partial" : "none";

  return { matched, summary, missing, modCols, structural: structCols, confidence };
}

// An input of the table holds one line, and would join the lines of a cell without a space
const oneLine = text => text.replace(/\s*(\r\n|\r|\n)\s*/g, " ");

/**
 * Which CSV column holds what. The first column with the name of a known one (any case) is that one; the others are
 * moderators, so that an exported moderator named "yi" or "Group" does not replace it. Repeated names get a number.
 * Columns without a name (the row names of R's write.csv()) are left out.
 * @returns {{ headerMap: Object<string, number>, modCols: { name: string, idx: number }[] }}
 */
export function mapColumns(headers, known) {
  const knownSet = new Set(known.map(c => c.toLowerCase()));
  const headerMap = {}, modCols = [];
  headers.forEach((h, idx) => {
    const key = h.toLowerCase();
    if (knownSet.has(key) && !(key in headerMap)) { headerMap[key] = idx; return; }
    if (!h) return;
    const base = oneLine(h);
    let name = base;
    for (let n = 2; modCols.some(c => c.name === name); n++) name = `${base} (${n})`;
    modCols.push({ name, idx });
  });
  return { headerMap, modCols };
}

/** What Network mode reads from a file of networkColumns(), with the measure that its menu shows now: see networkFileContent() in csv.js */
export const networkFile = found => networkFileContent(found, document.getElementById("netMeasure").value);

/** Columns of a multivariate file (study_id/study, outcome_id/outcome, yi, vi), or null if it is not one. */
function findMVHeaders(headers) {
  const find = (...names) => names.map(n => headers.find(h => h.toLowerCase() === n)).find(h => h !== undefined);
  const mv = { studyCol: find("study_id", "study"), outcomeCol: find("outcome_id", "outcome"), yiCol: find("yi"), viCol: find("vi") };
  return Object.values(mv).every(h => h !== undefined) ? mv : null;
}

// Files that would give a table of nonsense in place of the data: Excel, pictures, PDF and other programs' files
// (not text), and JSON.
function whyNotCSV(text) {
  if (text.includes("\u0000") || text.startsWith("PK\u0003") || text.startsWith("%PDF"))
    return "This is not a CSV file. A spreadsheet must first be saved as CSV.";
  const start = text.trimStart()[0];
  if (start === "{" || start === "[") {
    try {
      return "version" in JSON.parse(text) ? "This is a session file: open it with Load Session, not Import CSV."
        : "This is a JSON file, not a CSV file.";
    } catch { /* a CSV file may start with a bracket */ }
  }
  return "";
}

// Cached parsed CSV waiting for user confirmation.
let _pendingImport = null;

export function getPendingImport() { return _pendingImport; }

// Why the pending file cannot be imported, and what else the user should know before importing it (plain text)
function previewMessages(type) {
  const { parsed, encoding, mvHeaders, network } = _pendingImport, target = _cb.importTarget();
  const { headers, rows, unclosedQuote, longRows, dotThousands } = parsed;
  const problems = [], notes = [];
  if (unclosedQuote !== null)
    problems.push(`A quote (") in row ${unclosedQuote} is never closed, so the rest of the file is read as one cell. Close it in the file, then import the file again.`);
  else if (!rows.length)
    problems.push("The file has column names but no rows of data, so there is nothing to import.");

  if (encoding === "windows-1252")
    notes.push("The file is not UTF-8. It was read as Windows-1252: check accented letters before you import.");
  if (longRows.count)
    notes.push(`${longRows.count === 1 ? `Row ${longRows.first} has` : `${longRows.count} rows (the first is row ${longRows.first}) have`} more values than there are column names, and the extra values are not imported. The numbers may be in the wrong columns: check the field separator, and quote a value that holds it (such as 0,5 in a file with commas).`);
  if (dotThousands.count) {
    const { row, column, text } = dotThousands.first, more = dotThousands.count - 1;
    notes.push(`Row ${row}, column ${column}: “${text}” is read as ${cellNumber(text)}, because the decimal separator of this file is the comma. If it means a thousand, write it without the point in the file.${more ? ` ${more === 1 ? "One more value is" : `${more} more values are`} written like this.` : ""}`);
  }
  const unnamed = headers.map((h, i) => !h && rows.some(r => r[i]) ? i + 1 : 0).filter(Boolean);
  if (unnamed.length)
    notes.push(`Not imported, because ${unnamed.length === 1 ? "it has" : "they have"} no column name: column ${unnamed.join(", ")}.`);
  if (target === "network") {
    const content = networkFile(network), { columns, others, measure } = content;
    if (content.logarithms) problems.push(msgLogColumn(oneLine(headers[columns.effect]), measure));
    else {
      if (others.length)
        notes.push(`The file has more than one column with an effect: “${oneLine(headers[columns.effect])}” is used, and not ${others.map(i => `“${oneLine(headers[i])}”`).join(" or ")}.`);
      notes.push(..._cb.networkImportNotes(content));
    }
    const used = [...Object.values(columns), ...others], unread = headers.filter((h, i) => h && !used.includes(i));
    if (unread.length) notes.push(`Not imported, because Network mode does not use ${unread.length === 1 ? "it" : "them"}: ${unread.map(oneLine).join(", ")}.`);
    return { problems, notes };
  }
  if (currentMode() === "network")
    notes.push("This file does not fit the Network table, so it goes into the Standard table. Network mode needs one row per arm, with the columns study, treatment, and events and n, or mean, sd and n, or events and time; or one row per comparison, with the columns study, treat1, treat2, the effect (such as hr, md or effect), and se or both ci_lo and ci_hi.");
  const { summary, confidence } = classifyColumns(headers, rows, type);
  if (target === "standard") {
    if (summary.length)
      notes.push(`Read as what a study reports in place of a mean or SD (marked ±): ${summary.join(", ")}. A column among these that is a moderator needs another name in the file.`);
    // The same names as moderators: a study that a wrong summary left out of the table is in again
    const asModerators = summary.length || !rows.length ? [] : summaryNamed(headers, rows, type)
      .filter(c => c.field !== "dist" || rows.some(r => !isMissingText(r[c.idx]) && !isNumberLike(r[c.idx])));
    if (asModerators.length) {
      const what = effectProfiles[type].groups.some(g => g.mean) ? "mean and SD" : "SD";
      const names = headers.filter((_, i) => asModerators.some(c => c.idx === i));
      notes.push(`Imported as moderators, because every row has its ${what}: ${names.join(", ")}.`);
    }
  }
  const known = new Set(["study", "group", "cluster", ...(mvHeaders ? ["study_id", "outcome_id"] : []), ...effectProfiles[type].inputs, ...summary].map(c => c.toLowerCase()));
  const lower = headers.map(h => h.toLowerCase());
  for (const name of new Set(headers.filter((h, i) => known.has(lower[i]) && lower.indexOf(lower[i]) < i)))
    notes.push(`There is more than one column “${name}”: the first is used, the others become moderators.`);
  if (!mvHeaders && !network && confidence === "none")
    notes.push("No column has the name of an input. The first row of the file must hold the column names.");
  return { problems, notes };
}

/** Rebuild the mapping chips and preview table for the currently selected type. */
export function refreshPreviewUI(type) {
  if (!_pendingImport) return;
  // The mode has changed since the file was read: names of treatments are text in Network mode only
  if (_pendingImport.format.network !== (currentMode() === "network")) {
    _pendingImport.format.network = !_pendingImport.format.network;
    _pendingImport.parsed = parseCSV(_pendingImport.rawText, _pendingImport.format);
  }
  const { headers, rows } = _pendingImport.parsed;
  const cls = classifyColumns(headers, rows, type);

  // For Network mode the effect type says nothing: its table has a measure
  const network = _cb.importTarget() === "network" ? networkFile(_pendingImport.network) : null;
  document.querySelector(".preview-type-label").style.display = network ? "none" : "";

  const confEl = document.getElementById("previewConfidence");
  const isAutoDetected = _pendingImport.tied && type === _pendingImport.detectedType;
  const displayConf    = (isAutoDetected && cls.confidence === "full") ? "tied" : cls.confidence;
  const otherTypes     = (_pendingImport.tiedTypes ?? []).filter(t => t !== type);
  const tiedMsg        = otherTypes.length > 0
    ? `⚠ ambiguous — also matches: ${otherTypes.join(", ")}`
    : "⚠ ambiguous — multiple types match";
  const confText = {
    full:    "✓ all columns matched",
    tied:    tiedMsg,
    partial: "⚠ partial match",
    none:    "✗ no columns matched",
  };
  const networkText = network?.logarithms ? `✗ not read as ${network.measure}` : network && `✓ fits the Network table, measure ${network.measure}`;
  confEl.textContent = network ? networkText : confText[displayConf];
  confEl.className   = `badge-pill conf-${network ? network.logarithms ? "none" : "full" : displayConf}`;

  const lowerMatched    = new Set([...cls.matched, ...cls.summary].map(c => c.toLowerCase()));
  const lowerStructural = new Set(cls.structural.map(c => c.toLowerCase()));

  const used = network && Object.values(network.columns);
  function colClass(h, i) {
    if (network) return used.includes(i) ? "col-matched" : "";
    const hl = h.toLowerCase();
    if (lowerStructural.has(hl)) return "";
    if (lowerMatched.has(hl))    return "col-matched";
    return "col-moderator";
  }

  const chips = network ? headers.filter((_, i) => used.includes(i)).map(c => ["matched", `✓ ${c}`]) : [
    ...cls.structural.map(c => ["ignored", c]), ...cls.matched.map(c => ["matched", `✓ ${c}`]), ...cls.summary.map(c => ["matched", `± ${c}`]),
    ...cls.missing.map(c => ["missing", `✗ ${c}`]), ...cls.modCols.map(c => ["moderator", `~ ${c}`])];
  document.getElementById("previewMapping").innerHTML = chips.map(([kind, text]) => `<span class="badge-pill chip-${kind}">${escapeHTML(text)}</span>`).join("");

  let tbl = '<table class="preview-table"><thead><tr>';
  headers.forEach((h, i) => { tbl += `<th class="${colClass(h, i)}">${escapeHTML(h)}</th>`; });
  tbl += "</tr></thead><tbody>";
  rows.slice(0, 5).forEach(row => {
    tbl += "<tr>";
    row.forEach(cell => { tbl += `<td>${escapeHTML(cell)}</td>`; });
    tbl += "</tr>";
  });
  tbl += "</tbody></table>";
  document.getElementById("previewTable").innerHTML = tbl;

  _showPreviewMessages(type);
  _cb.onPreviewChanged();
}

// What the preview says about the import, and whether it can be done. The text is written only when it changes: a screen reader says it each time
let _previewMessages = "";
function _showPreviewMessages(type) {
  const { problems, notes } = previewMessages(type), box = document.getElementById("previewProblems");
  const html = [...problems, ...notes].map(m => `<div>⚠ ${escapeHTML(m)}</div>`).join("");
  if (html !== _previewMessages) box.innerHTML = _previewMessages = html;
  box.style.display = html ? "" : "none";
  document.getElementById("previewImport").disabled = problems.length > 0;
}

/** Writes those messages again, after rows of the table that they speak of were typed or removed. Nothing without a preview */
export function refreshPreviewNotes() {
  if (_pendingImport) _showPreviewMessages(document.getElementById("previewEffectType").value);
}

/** Phase 1 — parse the file and show the preview panel without touching the table. */
export async function previewCSV(file) {
  const warningDiv = document.getElementById("csvWarning");
  warningDiv.style.display = "none";

  // A file that is refused leaves no preview of the file before it
  const refuse = text => {
    _pendingImport = null;
    document.getElementById("importPreview").style.display = "none";
    warningDiv.textContent = text;
    warningDiv.style.display = "block";
  };

  let text, encoding;
  try { ({ text, encoding } = await readTextFile(file)); }
  catch { refuse("Could not read the selected file."); return; }

  const notCSV = whyNotCSV(text);
  if (notCSV) { refuse(notCSV); return; }

  const network = currentMode() === "network";
  const fmt     = detectCsvFormat(text, { network });
  const format  = { delimiter: fmt.delimiter, decimal: fmt.decimal, network };
  const parsed  = parseCSV(text, format);

  if (!parsed.headers.length) { refuse("The selected file is empty."); return; }

  const currentType = document.getElementById("effectType").value;
  const detection   = detectEffectType(parsed.headers, currentType, effectProfiles);

  _pendingImport = {
    rawText:      text,
    encoding,
    parsed,
    format,
    detectedType: detection.type,
    tied:         detection.tied,
    tiedTypes:    detection.tiedTypes ?? [],
    mvHeaders:    findMVHeaders(parsed.headers),
    network:      networkColumns(parsed.headers, parsed.rows),
  };

  // Populate format dropdowns with detected values.
  document.getElementById("previewDelimSep").value   = fmt.delimiter;
  document.getElementById("previewDecimalSep").value = fmt.decimal;

  // Warn user when locale detection is uncertain.
  const localeWarn = document.getElementById("previewLocaleWarn");
  if (fmt.confidence !== "high") {
    const sepNames = { ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" };
    const sepName  = sepNames[fmt.delimiter] ?? fmt.delimiter;
    const decName  = fmt.decimal === "," ? "comma" : "period";
    localeWarn.textContent =
      `⚠ Locale detection is uncertain — guessing ${sepName} field separator and ${decName} decimal. ` +
      `Please verify the dropdowns above before importing.`;
    localeWarn.style.display = "block";
  } else {
    localeWarn.style.display = "none";
  }

  document.getElementById("previewEffectType").value = detection.type;

  refreshPreviewUI(detection.type);
  document.getElementById("importPreview").style.display = "block";
  document.getElementById("previewImport").focus();
}

/**
 * Re-parse the pending file with a different delimiter (triggered by the field-separator dropdown).
 * Updates _pendingImport.parsed and refreshes the preview table.
 */
export function reparseWithDelimiter(delimiter) {
  if (!_pendingImport) return;
  const parsed = parseCSV(_pendingImport.rawText, { ..._pendingImport.format, delimiter });
  if (!parsed.headers.length) return;

  _pendingImport.parsed = parsed;
  _pendingImport.format = { ..._pendingImport.format, delimiter };

  // Re-detect effect type since headers may have changed with the new delimiter.
  const currentType = document.getElementById("previewEffectType").value;
  const detection   = detectEffectType(parsed.headers, currentType, effectProfiles);
  _pendingImport.detectedType = detection.type;
  _pendingImport.tied         = detection.tied;
  _pendingImport.tiedTypes    = detection.tiedTypes ?? [];
  _pendingImport.mvHeaders    = findMVHeaders(parsed.headers);
  _pendingImport.network      = networkColumns(parsed.headers, parsed.rows);

  document.getElementById("previewEffectType").value = detection.type;
  refreshPreviewUI(detection.type);
}

/** Re-parse with a new decimal separator and refresh the preview table. */
export function updatePendingDecimal(decimal) {
  if (!_pendingImport) return;
  const parsed = parseCSV(_pendingImport.rawText, { ..._pendingImport.format, decimal });
  if (!parsed.headers.length) return;

  _pendingImport.parsed = parsed;
  _pendingImport.format = { ..._pendingImport.format, decimal };

  refreshPreviewUI(document.getElementById("previewEffectType").value);
}

/**
 * Phase 2 — commit the parsed CSV to the table.
 * Infers moderators, rebuilds the table with the summaries of its rows, and dismisses the preview.
 * Returns the list of required columns that are absent from the CSV and that no summary column can give (may be empty).
 * A column of an SD that the type does not use is not required.
 * @returns {string[]} missingCols
 */
export function commitImport() {
  if (!_pendingImport) return [];
  const { headers } = _pendingImport.parsed;
  const rows = _pendingImport.parsed.rows.map(r => r.map(oneLine));

  const type    = document.getElementById("previewEffectType").value;
  const profile = effectProfiles[type];

  commitPendingDelete();   // else its timer could remove the risk-of-bias ratings of an imported study

  const summaryCols = summaryColumnsOf(headers, rows, type);
  const { headerMap, modCols } = mapColumns(headers, ["study", "group", "cluster", ...profile.inputs, ...summaryCols.map(c => headers[c.idx])]);

  // Infer moderator types and register them
  clearModerators();
  modCols.forEach(({ name, idx }) => {
    // Numbers, one perhaps written like 1,000 (the cell is then marked), and missing values as R writes them
    const vals  = rows.map(r => r[idx] ?? "").filter(v => !isMissingText(v));
    const mtype = vals.every(isNumberLike) && vals.some(v => Number.isFinite(cellNumber(v))) ? "continuous" : "categorical";
    doAddModerator(name, mtype);
  });
  _cb.onModeratorChanged();

  document.getElementById("effectType").value = type;
  updateTableHeaders();
  const table = document.getElementById("inputTable");
  while (table.rows.length > 1) table.deleteRow(1);

  rows.forEach(values => {
    const v = [];
    v.push(values[headerMap["study"]] ?? "");
    profile.inputs.forEach(col => v.push(values[headerMap[col.toLowerCase()]] ?? ""));
    v.push(values[headerMap["group"]]   ?? "");
    v.push(values[headerMap["cluster"]] ?? "");
    modColumns().forEach(m => v.push(values[modCols.find(c => c.name === m.name).idx] ?? ""));
    const row = addRow(v);
    if (summaryCols.length) setSummary(row, rowSummary(summaryCols, values));
  });

  cancelImport();

  const given = [...givenBySummary(profile, new Set(headers.map(h => h.toLowerCase()))), ...unusedColumns(profile)];
  return profile.inputs.filter(c => !(c.toLowerCase() in headerMap) && !given.includes(c));
}

/** Dismiss the preview panel and reset the file input. */
export function cancelImport() {
  _pendingImport = null;
  document.getElementById("importPreview").style.display  = "none";
  document.getElementById("csvWarning").style.display     = "none";
  document.getElementById("csvFile").value                = "";
  document.getElementById("import")?.focus();
}
