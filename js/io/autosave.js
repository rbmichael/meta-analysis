// ================= AUTOSAVE =================
// Persists the current session state to localStorage so the app can
// recover from accidental tab/browser closure.
//
// The draft payload is a standard session object (same schema as session.js)
// with one extra field:
//   _savedAt — Unix timestamp (ms) recorded at write time.
//
// Storage can be full, or blocked: in some privacy modes even reading the property
// `localStorage` throws. All functions here are safe to call unconditionally, and every
// other use of localStorage goes through storedItem() and storeItem().
//
// There is one draft for all tabs. A page remembers the draft as it last read or wrote it,
// and does not overwrite one that another tab has saved since.

import { parseSession } from "./session.js";

export const DRAFT_KEY = "meta-analysis-draft";

export function storedItem(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function storeItem(key, value) {
  try {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
  } catch { /* full or blocked */ }
}

let seen = null;                                  // the stored draft as this page last read or wrote it

// Does the stored draft hold this session? The time of saving does not count.
function holds(raw, session) {
  try {
    const { _savedAt, ...stored } = JSON.parse(raw);
    return JSON.stringify(stored) === JSON.stringify(session);
  } catch { return false; }
}

// Is `raw`, what storage holds now, work that another tab saved and that this page would destroy?
export const isOtherDraft = (raw, session) => raw !== null && raw !== seen && !holds(raw, session);

// Is this page's work still in storage: the draft as it last read or wrote it, or the same work? Not if another tab has
// saved or discarded it since, or the storage of the browser was cleared.
export function draftStillStored(session) {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw === seen || holds(raw, session);
  } catch { return false; }
}

// Write sessionObj to localStorage, stamping _savedAt with the current time. Returns "saved"; "other" if another tab
// has saved other work since (nothing is written, unless takeOver is true); "failed" if the browser does not let it.
export function saveDraft(sessionObj, { takeOver = false } = {}) {
  try {
    if (!takeOver && isOtherDraft(localStorage.getItem(DRAFT_KEY), sessionObj)) return "other";
    const next = JSON.stringify({ ...sessionObj, _savedAt: Date.now() });
    localStorage.setItem(DRAFT_KEY, next);
    seen = next;
    return "saved";
  } catch {
    return "failed";
  }
}

// Read the stored draft. Returns { draft, problem }: draft is the session object (including _savedAt) or null.
// problem is "blocked" if storage cannot be read, "unreadable" if there is a draft that cannot be used (it is removed),
// and otherwise "".
export function loadDraft() {
  let raw;
  try { raw = localStorage.getItem(DRAFT_KEY); } catch { return { draft: null, problem: "blocked" }; }
  seen = raw;
  if (raw === null) return { draft: null, problem: "" };
  const { ok, session } = parseSession(raw);                  // as strict as for a session file
  if (ok && Array.isArray(session.studies) && typeof session.settings?.effectType === "string") return { draft: session, problem: "" };
  clearDraft();
  return { draft: null, problem: "unreadable" };
}

// Remove the stored draft, unless it is the work that another tab has saved.
export function clearDraft() {
  try {
    if (localStorage.getItem(DRAFT_KEY) !== seen) return;
    localStorage.removeItem(DRAFT_KEY);
    seen = null;
  } catch {
    // Ignore.
  }
}
