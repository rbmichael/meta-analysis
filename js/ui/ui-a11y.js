// =============================================================================
// ui-a11y.js — names, announcements and focus, for keyboard and screen reader users
// Leaf module: imports only the words of convert.js.
// =============================================================================

import { SOURCES } from "../core/convert.js";

const setAttr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };

// ── Announcements ─────────────────────────────────────────────────────────────
// One polite live region (#announcer) says what appears on screen away from the focus. What is shown is not itself
// live: a panel that is written again would be read again.
let _queue = [], _timer;
export function announce(text) {
  const region = document.getElementById("announcer");
  if (!region || !text) return;
  if (!_queue.includes(text)) _queue.push(text);
  region.textContent = "";
  clearTimeout(_timer);
  _timer = setTimeout(() => { region.textContent = _queue.join(" "); _queue = []; }, 100);
}

// At once, for what is said before the page blocks: announce() waits a moment, which would then end after the work
export function announceNow(text) {
  const region = document.getElementById("announcer");
  if (!region) return;
  clearTimeout(_timer);
  region.textContent = [..._queue, text].join(" ");
  _queue = [];
}

// For what changes while the user types: said when it has stayed the same for a moment, and only if it is not what was said last
const _settled = new Map();
export function announceSettled(key, text, ms = 1000) {
  const entry = _settled.get(key) ?? { said: "" };
  _settled.set(key, entry);
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    if (text !== entry.said) { entry.said = text; announce(text); }
  }, ms);
}

/** What announceSettled() is still waiting to say for key is no longer wanted */
export function forgetSettled(key) {
  clearTimeout(_settled.get(key)?.timer);
  _settled.delete(key);
}

// A message box: said when it appears, and when its text changes. textEl: the part of it that is the message.
export function watchMessage(box, textEl = box) {
  if (!box || !textEl) return;
  let said = "";
  const look = () => {
    const shown = !box.hidden && box.style.display !== "none";
    const text = shown ? textEl.textContent.trim().replace(/\s+/g, " ") : "";
    if (text && text !== said) announce(text);
    said = text;
  };
  new window.MutationObserver(look).observe(box, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style"] });
}

// ── Focus ─────────────────────────────────────────────────────────────────────
let _keyboard = false;
if (typeof document !== "undefined") {
  document.addEventListener("keydown", () => { _keyboard = true; }, true);
  document.addEventListener("pointerdown", () => { _keyboard = false; }, true);
}
/** Was the last thing that the user did a key press? */
export const byKeyboard = () => _keyboard;

/** Can el take the focus: in the page, on screen and not disabled */
const isUsable = el => !!el?.isConnected && !el.disabled && !el.closest("[inert], [hidden]")
  && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);

export const focusFirst = (candidates, options) => candidates.find(isUsable)?.focus(options);

/**
 * After an action that may have removed, hidden or disabled the element `had`, which had the focus: the focus goes to
 * the first of fallbacks() that can take it, and is not left on the page as a whole.
 */
export function rescueFocus(had, fallbacks = () => []) {
  if (!had || had === document.body) return;
  const now = document.activeElement;
  if (now && now !== document.body && isUsable(now)) return;
  focusFirst([had, ...fallbacks()]);
}

// Where rows and tags are removed and written again: their buttons and fields are found again by their place
const BOXES = "#inputTable, #mvTableBody, #netTableBody, #modTags, #scaleModTags, #interactionTags, #robDomainTags, #mvModTags";

/** The first cell of the table that is shown, or else Run */
const tableStart = () => [...document.querySelectorAll("#inputTable input"), ...document.querySelectorAll("#mvTableBody input, #netTableBody input"), document.getElementById("run")];

/**
 * The place of the element that has the focus. Call it before an action that may remove the element: it returns what can
 * take the focus afterwards, best first (the element, what is now in its place, its neighbours, the field to add one).
 */
export function focusSpot(el = document.activeElement) {
  const box = el?.closest?.(BOXES);
  const kind = el?.tagName === "BUTTON" ? `button${el.classList[0] ? "." + el.classList[0] : ""}` : "input, select";
  const index = box ? [...box.querySelectorAll(kind)].indexOf(el) : -1;
  const nameField = box?.closest(".settings-section, #mvModeratorManager")?.querySelector("input[type=text], select");
  return () => {
    const same = box ? [...box.querySelectorAll(kind)] : [];
    const near = same.length ? [same[index], same[index + 1], same[index - 1], same[index - 2], same.at(-1)] : [];
    return [el !== document.body && el, ...near, nameField, ...tableStart()];
  };
}

// A button that removes its own row or tag, and with it the focus
if (typeof document !== "undefined") {
  document.addEventListener("click", e => {
    const button = e.target.closest?.("button");
    if (!button?.closest(BOXES) || document.activeElement !== button) return;
    const spot = focusSpot(button);                   // before the button's own handler runs
    setTimeout(() => rescueFocus(button, spot), 0);
  }, true);
}

export const scrollBehavior = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

// The bar below a paginated plot, written again for another page: the focus stays on its button (or the other one)
export function renderNavBar(nav, html, plot) {
  const had = nav.contains(document.activeElement) ? document.activeElement.id : "";
  nav.innerHTML = html;
  const buttons = [...nav.querySelectorAll("button")];
  for (const button of buttons) setAttr(button, "aria-label", `${button.textContent.replace(/[‹›]/g, "").trim()}, ${plot}`);
  if (had) focusFirst([document.getElementById(had), ...buttons]);
}

/** After a change of page */
export const announcePage = nav => announce(nav?.querySelector("span")?.textContent ?? "");

// From a button that is about to be hidden or disabled to the one that takes its place
export function passFocus(from, to) {
  if (from && document.activeElement === from) focusFirst([to]);
}

// ── Names of the cells of the input tables ────────────────────────────────────
// A "?" button: its tooltip "Help" would be read after its name "Help: …"
const quietHelp = root => root.querySelectorAll(".help-btn").forEach(b => setAttr(b, "aria-description", ""));

// The text of a header without its buttons
const headerText = el => [...el.childNodes].filter(n => n.nodeName !== "BUTTON").map(n => n.textContent).join("").trim();

function describeHeader(th, scope) {
  setAttr(th, "scope", scope);
  quietHelp(th);
  if (th.querySelector("button")) setAttr(th, "aria-label", headerText(th));   // else "Help: …" is part of the column's name
}

const _inputTables = [];

/**
 * Names every field and button of an input table by its column and its row ("yi, Smith 2001", or "yi, row 3" without
 * a label), and keeps the names right when rows are added, removed or moved and when the columns change.
 * @param {HTMLTableElement} table  first row: the column headers
 * @param {{idColumns: number, what?: string} | function} naming  how many columns at the left name the row (their own cells are named by number),
 *   and what a row is ("study"); a function that returns them if they change with the table
 */
export function watchInputTable(table, naming) {
  const nowNamed = () => typeof naming === "function" ? naming() : naming;
  const name = () => {
    const { idColumns, what = "study" } = nowNamed();
    const [head, ...all] = table.querySelectorAll("tr");
    if (!head) return;
    const cells = [...head.cells];
    cells.forEach(th => describeHeader(th, "col"));
    const columns = cells.map(headerText);
    const rows = all.filter(row => !row.hasAttribute("inert"));                  // as the messages below the table count them
    const labels = rows.map(row => [...row.cells].slice(0, idColumns)
      .map(cell => cell.querySelector("input")?.value.trim()).filter(Boolean).join(" "));
    const count = new Map();
    for (const label of labels) count.set(label, (count.get(label) ?? 0) + 1);
    rows.forEach((row, i) => {
      const label = labels[i], number = `row ${i + 1}`;
      const rowName = !label ? number : count.get(label) > 1 ? `${label}, ${number}` : label;
      for (let c = 0; c < row.cells.length; c++) {
        for (const el of row.cells[c].children) {
          const text = el.classList.contains("convert-btn") ? `Median, SE or CI, ${rowName}`
            : el.classList.contains("remove-btn") ? (label ? `Remove ${what}, ${rowName}` : `Remove ${number}`)
            : el.classList.contains("clear-btn") ? (label ? `Clear row, ${rowName}` : `Clear ${number}`)
            // A mean or SD that was not typed: where it comes from (data-from, set in ui-state.js)
            : `${columns[c]}, ${c < idColumns ? number : rowName}${el.dataset.from ? `, ${SOURCES[el.dataset.from]}` : ""}`;
          setAttr(el, "aria-label", text);
        }
      }
    });
  };
  let queued = false, typing;
  // Once for all changes made in one go, such as the 1,000 rows of a file
  const soon = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; name(); });
  };
  new window.MutationObserver(soon).observe(table, { childList: true, subtree: true, attributes: true, attributeFilter: ["inert", "data-from"] });
  table.addEventListener("input", e => {
    if (!(e.target.closest("td")?.cellIndex < nowNamed().idColumns)) return;   // only a label changes names
    clearTimeout(typing);
    typing = setTimeout(name, 200);
  });
  _inputTables.push(name);
  name();
}

/** For values that are changed without typing, such as a cleared row */
export const renameRows = () => _inputTables.forEach(name => name());

// ── Result tables, section headers and export buttons ─────────────────────────
// First columns whose cells name their row
const NAMING_COLUMNS = new Set(["", "Study", "Study omitted", "Term", "Moderator", "Outcome", "Coefficient", "Group", "τ² estimator", "Test"]);

function describeTable(table) {
  const [head, ...body] = table.rows;
  if (!head) return;
  for (const row of table.rows) {
    const allHeaders = [...row.cells].every(c => c.tagName === "TH");
    for (const cell of row.cells) if (cell.tagName === "TH") describeHeader(cell, allHeaders ? "col" : "row");
  }
  const cells = [...head.cells];
  const last = cells.at(-1);
  if (cells.length > 2 && last.tagName === "TH" && !last.textContent.trim()) setAttr(last, "aria-label", "Significance");
  if (cells[0]?.tagName !== "TH" || !NAMING_COLUMNS.has(headerText(cells[0]))) return;
  for (const row of body) {
    const first = row.cells[0];
    if (row.cells.length > 1 && first.tagName === "TD" && first.colSpan === 1) setAttr(first, "role", "rowheader");
  }
}

function describe(root) {
  root.querySelectorAll("table").forEach(describeTable);
  quietHelp(root);
  for (const el of root.querySelectorAll("summary, h2, h3, h4")) {
    if (!el.querySelector(":scope > button")) continue;          // else "Help: …" is part of its name
    setAttr(el, "aria-label", headerText(el));
    if (el.tagName === "SUMMARY") setAttr(el, "aria-description", "");   // else its text is read again
  }
  for (const button of root.querySelectorAll(".export-btn")) {
    const svg = document.getElementById(button.dataset.target);
    const plot = svg?.getAttribute("aria-label") || svg?.querySelector(":scope > title")?.textContent;
    if (plot) setAttr(button, "aria-label", `${button.textContent.trim()}: ${plot}`);
  }
}

/** Describes what is in root now, and what is written there later */
export function watchContent(root) {
  if (!root) return;
  new window.MutationObserver(() => describe(root)).observe(root, { childList: true, subtree: true });
  describe(root);
}
