// =============================================================================
// ui-convert.js — the window for what a study reports in place of a mean or SD: an SE, a CI, or a median with quartiles
// (or the width of the IQR) and/or minimum and maximum. For the effect types with `groups` (profiles.js).
//
// It opens from the button of a row, and from a calculated cell (click or Enter). Its n, mean and SD are those of the
// row's cells; the rest is the row's summary (row._summary, see ui-state.js). Nothing is changed before Apply or
// Remove summary. Nothing is calculated here: what is shown below a group is what convertTexts() says.
//
// The rest of the page is inert while it is open. No import from ui.js: what is needed of it is given to initConvert().
// =============================================================================

import { getProfile } from "../core/profiles.js";
import { isEstimate, SOURCES, SUMMARY_FIELDS } from "../core/convert.js";
import { fmt, fmtEst, fmtSE } from "../core/format.js";
import { cellNumber, isMissingText } from "./ui-settings.js";
import { convertTexts, tableType, typedValue, typeInCell } from "./ui-state.js";
import { setSummary, holdsSummary, revalidateTable } from "./ui-table.js";
import { announceSettled, forgetSettled, byKeyboard, focusFirst } from "./ui-a11y.js";
import { HELP_LABELS } from "./help-labels.js";

const LEVELS = [["90", "90%"], ["95", "95%"], ["99", "99%"]], DISTRIBUTIONS = [["normal", "normal"], ["lognormal", "log-normal"]];
// The names of the fields: those of the messages (SUMMARY_FIELDS), with a capital where it is a word
const NAMES = { n: "n", mean: "Mean", sd: "SD", ...Object.fromEntries(Object.entries(SUMMARY_FIELDS)
  .map(([key, name]) => [key, /^q\d/.test(name) ? name : name.charAt(0).toUpperCase() + name.slice(1)])) };

let _cb = { undoable: (_text, action) => action(), markStale: () => {}, scheduleSave: () => {} };
let _open = null;       // what the window is about, while it is open

const $ = id => document.getElementById(id);
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
export const isConvertOpen = () => _open !== null;

// ── The fields ───────────────────────────────────────────────────────────────
// Only constant texts and the names of groups (profiles.js) are put into markup; what the user has typed is set as a value

const textField = (id, label, group) =>
  `<label class="convert-field">${label}<input type="text" id="${id}" aria-label="${group ? `${label}, ${group}` : label}" autocomplete="off" spellcheck="false"></label>`;

const options = list => list.map(([value, text]) => `<option value="${value}">${text}</option>`).join("");

function groupMarkup(group, id, sharedN) {
  const name = group.name, named = label => name ? `${label}, ${name}` : label;
  const fields = (...keys) => keys.map(key => textField(`${id}-${key}`, NAMES[key], name)).join("");
  const cells = [!sharedN && "n", group.mean && "mean", "sd"].filter(Boolean);
  return `<${name ? "fieldset" : "div"} class="convert-group">
    ${name ? `<legend>${capital(name)}</legend>` : ""}
    <div class="convert-row">${fields(...cells)}</div>
    <div class="convert-row convert-wide">${fields("se", "lo", "hi")}
      <label class="convert-field">${NAMES.level}<select id="${id}-level" aria-label="${named(NAMES.level)}">${options(LEVELS)}</select></label>
    </div>
    <div class="convert-row convert-quantiles">${fields("min", "q1", "med", "q3", "iqr", "max")}</div>
    <div class="convert-assume">
      <label>Assume <select id="${id}-dist" aria-label="${named("Assume")}">${options(DISTRIBUTIONS)}</select></label>
      <button type="button" class="help-btn" data-help="convert.assume" aria-label="Help: ${HELP_LABELS["convert.assume"]}" aria-description="" title="Help">?</button>
    </div>
    <label class="convert-anyway"><input type="checkbox" id="${id}-anyway" aria-label="${named("Estimate also if the test is significant")}"> Estimate also if the test is significant</label>
    <div class="convert-result" id="${id}-result"></div>
  </${name ? "fieldset" : "div"}>`;
}

// A value that a menu does not offer, such as a level of 80 from a session, is shown and kept, not replaced
function choose(select, value) {
  if (![...select.options].some(o => o.value === value)) {
    const option = document.createElement("option");
    option.value = option.textContent = value;
    select.appendChild(option);
  }
  select.value = value;
}

// What the window holds of one group, as the row would keep it: only what says something
function summaryOf(els) {
  const texts = {};
  for (const key of Object.keys(SUMMARY_FIELDS)) if (key !== "level" && els[key].value !== "") texts[key] = els[key].value;
  if ("lo" in texts || "hi" in texts) texts.level = els.level.value;
  if (els.dist.value !== "normal") texts.dist = els.dist.value;
  if (els.anyway.checked) texts.anyway = true;
  return texts;
}
// All the fields of a group, to tell whether the user has changed one
const stateOf = els => JSON.stringify([...Object.keys(SUMMARY_FIELDS), "dist"].map(key => els[key].value).concat(els.anyway.checked));
// A summary of a group as one text, whatever the order of its values; "" for none
const asText = texts => texts ? JSON.stringify(Object.entries(texts).sort()) : "";

// ── What comes out of it ─────────────────────────────────────────────────────
// The lines below a group: [text, "problem" | "warning" | undefined]
function resultLines({ group, cellEls, els }) {
  const cells = Object.fromEntries(Object.entries(cellEls).map(([what, el]) => [what, el.value]));
  const summary = summaryOf(els), result = convertTexts(group, cells, summary), needed = group.mean ? ["mean", "sd"] : ["sd"];
  const unused = group.notUsed === "sd";             // then an empty SD is nothing to ask for
  const asked = unused && isMissingText(cells.sd) ? needed.filter(key => key !== "sd") : needed;

  // Nothing but the mean, SD and n of the row
  if (!holdsSummary(summary) && (!result.problem || isMissingText(cells.n))) {
    const what = !group.mean ? "SD" : asked.includes("sd") ? "mean and SD" : "mean", many = what === "mean and SD";
    return [[asked.every(key => !isMissingText(cells[key]))
      ? `Nothing to calculate: the ${what} ${many ? "are" : "is"} reported.`
      : `Enter the ${what}, or what ${many ? "they" : "it"} can be calculated from.`]];
  }

  const lines = [];
  if (result.problem) lines.push([`No result: ${result.problem}${/[.!?]$/.test(result.problem) ? "" : "."}`, "problem"]);
  else for (const key of needed) {
    const from = result[`${key}From`], name = NAMES[key];
    if (!from && key === "sd" && unused) lines.push(["No SD: these values give none. This effect type does not use it."]);
    else if (!from) lines.push([key === "mean"
      ? "No mean: enter it, the limits of a CI, or the median with the quartiles, the width of the IQR, or the minimum and maximum."
      : "No SD: enter it, the SE, the limits of a CI, the quartiles, the width of the IQR, or the minimum and maximum.", "problem"]);
    else {
      const value = from === "reported" ? cells[key].trim() : key === "mean" ? fmtEst(result.mean, result.sd) : fmtSE(result.sd);
      lines.push([`${name} ${value}, ${SOURCES[from]}.`]);
    }
  }

  const estimated = !result.problem && needed.some(key => isEstimate(result[`${key}From`])), log = result.dist === "lognormal";
  if (result.skew) {
    const { t, crit, significant } = result.skew;
    // An SD that the effect type does not use is estimated whatever the test says (needsSD in convert.js): nothing can be far off then
    const harmless = unused && !isEstimate(result.meanFrom);
    const meaning = !significant ? `Not significant. This does not show that the data are ${log ? "log-normal" : "normal"}.`
      : `Significant: the ${log ? "logarithms of the data" : "data"} are skewed.${!estimated ? "" : harmless ? " This SD changes no result." : " Estimated anyway, so the result can be far off."}`;
    lines.push([`Skewness test${log ? " of the logarithms" : ""}: value ${fmt(t)}, critical value ${fmt(crit)}. ${meaning}`]);
  } else if (estimated && !result.warning) {          // a warning says why there is none
    lines.push([`Not tested for skewness: ${"med" in result.values ? "these values give no test" : "the test needs the median"}.`]);
  }
  if (result.warning) lines.push([`Warning: ${result.warning}`, "warning"]);
  return lines;
}

// Writes the lines below each group again. changed: the field that the user has just changed
function showResults(changed) {
  for (const entry of _open.entries) {
    const lines = resultLines(entry);
    entry.result.replaceChildren(...lines.map(([text, kind]) => {
      const p = document.createElement("p");
      p.textContent = text;
      if (kind) p.className = `convert-${kind}`;
      return p;
    }));
    // A field whose text is no number
    const texts = [...Object.values(entry.cellEls), ...Object.keys(SUMMARY_FIELDS).filter(key => key !== "level").map(key => entry.els[key])];
    for (const el of texts) {
      if (!isMissingText(el.value) && !Number.isFinite(cellNumber(el.value))) el.setAttribute("aria-invalid", "true");
      else el.removeAttribute("aria-invalid");
    }
    // Said when it has stayed the same for a moment, not at each key
    if (changed && (entry.box.contains(changed) || $("convertShared").contains(changed)))
      announceSettled(`convert-${entry.group.key}`, `${entry.group.name ? `${capital(entry.group.name)}: ` : ""}${lines.map(([text]) => text).join(" ")}`);
  }
}

// ── Open and close ───────────────────────────────────────────────────────────
function openConvert(row, opener) {
  const type = tableType(), profile = getProfile(type), table = $("inputTable");
  if (_open || !profile?.groups || row.classList.contains("row-pending-delete")) return;
  const { groups } = profile, inputs = row.querySelectorAll("input");
  const cellOf = column => inputs[profile.inputs.indexOf(column) + 1];
  const sharedN = groups.length > 1 && new Set(groups.map(group => group.n)).size === 1;       // pre-post designs
  const idOf = group => `conv-${group.key || "one"}`;

  const rows = [...table.rows].slice(1).filter(r => !r.classList.contains("row-pending-delete"));
  $("convertTitle").textContent = `Median, SE or CI: ${inputs[0].value.trim() || `row ${rows.indexOf(row) + 1}`}`;
  $("convertShared").innerHTML = sharedN ? textField("conv-n", `n, for ${groups.map(group => group.name).join(" and ")}`) : "";
  $("convertGroups").innerHTML = groups.map(group => groupMarkup(group, idOf(group), sharedN)).join("");
  $("convertBox").classList.toggle("convert-single", groups.length === 1);

  // The cells of the row that the window edits: [field of the window, cell of the table, its text now]
  const cells = [];
  const edits = (field, column) => {
    field.value = typedValue(cellOf(column));
    cells.push([field, cellOf(column), field.value]);
    return field;
  };
  const shared = sharedN ? edits($("conv-n"), groups[0].n) : null;
  const entries = groups.map(group => {
    const id = idOf(group), stored = row._summary?.[group.key] ?? {};
    const els = Object.fromEntries([...Object.keys(SUMMARY_FIELDS), "dist", "anyway"].map(key => [key, $(`${id}-${key}`)]));
    for (const key of Object.keys(SUMMARY_FIELDS)) if (key !== "level") els[key].value = stored[key] ?? "";
    choose(els.level, stored.level ?? "95");
    choose(els.dist, stored.dist ?? "normal");
    els.anyway.checked = stored.anyway === true;
    const cellEls = { ...(group.mean && { mean: edits($(`${id}-mean`), group.mean) }), sd: edits($(`${id}-sd`), group.sd),
      n: shared ?? edits($(`${id}-n`), group.n) };
    return { group, els, cellEls, box: els.se.closest(".convert-group"), result: $(`${id}-result`), before: stateOf(els) };
  });
  $("convertRemove").disabled = !groups.some(group => row._summary?.[group.key]);

  // Nothing behind the window can be used. The help of its ? buttons, and what is said to screen readers, are not behind it
  const inerted = [...document.body.children].filter(el => !el.matches("#convertWindow, #helpPopover, #announcer, #busyOverlay, script") && !el.hasAttribute("inert"));
  inerted.forEach(el => el.setAttribute("inert", ""));

  // Should the row go, or the table get other columns, the window has nothing to be about
  const observer = new window.MutationObserver(() => {
    if (!row.isConnected || tableType() !== type || row.classList.contains("row-pending-delete")) closeConvert();
  });
  observer.observe(table, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-type"] });

  _open = { row, opener, entries, cells, inerted, observer };
  showResults();
  $("convertWindow").hidden = false;
  $("convertWindow").scrollTop = 0;
  // By keyboard straight to the first field; otherwise to the window, so that no keyboard comes up on a touch screen
  if (byKeyboard()) $("convertBox").querySelector("input").focus();
  else $("convertBox").focus({ preventScroll: true });
}

/** Closes the window, without a change */
export function closeConvert() {
  if (!_open) return;
  const { row, opener, entries, inerted, observer } = _open;
  _open = null;
  observer.disconnect();
  entries.forEach(({ group }) => forgetSettled(`convert-${group.key}`));
  inerted.forEach(el => el.removeAttribute("inert"));
  $("convertWindow").hidden = true;
  focusFirst([opener, row.querySelector(".convert-btn"), $("addStudy")]);
}

// Closes the window and makes a change to its row, which can be undone
function changeRow(text, row, change) {
  closeConvert();                                  // first, so that Undo leads back to what opened the window
  _cb.undoable(text, () => {
    change(row);
    revalidateTable();
    _cb.markStale();
    _cb.scheduleSave();
  });
}

function apply() {
  const { row, entries, cells } = _open;
  const typed = cells.filter(([field, , before]) => field.value !== before);
  const summary = { ...row._summary };             // with the groups of other effect types
  let changed = typed.length > 0;
  for (const { group, els, before } of entries) {
    if (stateOf(els) === before) continue;         // kept as it is
    const texts = summaryOf(els), kept = holdsSummary(texts) ? texts : undefined;
    if (asText(kept) === asText(summary[group.key])) continue;          // such as a level without a CI
    if (kept) summary[group.key] = kept; else delete summary[group.key];
    changed = true;
  }
  if (!changed) { closeConvert(); return; }
  const has = values => entries.some(({ group }) => values?.[group.key]);
  changeRow(has(summary) ? "Summary applied" : has(row._summary) ? "Summary removed" : "Row changed", row, () => {
    for (const [field, cell] of typed) typeInCell(cell, field.value);
    setSummary(row, summary);
  });
}

function remove() {
  const { row, entries } = _open;
  const summary = { ...row._summary };
  entries.forEach(({ group }) => delete summary[group.key]);
  changeRow("Summary removed", row, () => setSummary(row, summary));
}

// Tab goes round in the window
function trapTab(e) {
  const box = $("convertBox"), stops = [...box.querySelectorAll("button, input, select")].filter(el => !el.disabled);
  const first = stops[0], last = stops.at(-1), at = document.activeElement;
  if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}

/**
 * Wires the window and what opens it. Call once, from ui.js init().
 * @param {{ undoable: Function, markStale: Function, scheduleSave: Function }} callbacks
 */
export function initConvert(callbacks) {
  _cb = { ..._cb, ...callbacks };
  const table = $("inputTable"), win = $("convertWindow");

  table.addEventListener("click", e => {
    const opener = e.target.closest(".convert-btn, input[data-from]");
    if (opener) openConvert(opener.closest("tr"), opener);
  });
  table.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.target.matches("input[data-from]")) return;
    e.preventDefault();                            // else the Enter goes on to what gets the focus
    openConvert(e.target.closest("tr"), e.target);
  });

  // Escape is in ui.js, which closes what is on top
  win.addEventListener("keydown", e => {
    if (!_open) return;
    if (e.key === "Tab") trapTab(e);
    // Enter in a field applies, as in a form
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing) return;
    if (!e.target.matches("input:not([type=checkbox])")) return;
    e.preventDefault();
    apply();
  });
  for (const type of ["input", "change"]) win.addEventListener(type, e => { if (_open) showResults(e.target); });
  $("convertApply").addEventListener("click", () => { if (_open) apply(); });
  $("convertRemove").addEventListener("click", () => { if (_open) remove(); });
  $("convertCancel").addEventListener("click", closeConvert);
}
