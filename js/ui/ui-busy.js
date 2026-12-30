// =============================================================================
// ui-busy.js — the overlay over the page while it calculates or makes a report
//
// A run and most of the making of a report block the page (there is no worker for them), so nothing here can happen
// while they go on. The overlay is put up before they start, and CSS alone (layout.css) shows it after 0.4 s and keeps
// it moving: only opacity and transform, which the browser animates without the page. So a fast run does not flash.
// What the user clicks and types meanwhile reaches the page only afterwards; it is thrown away.
// =============================================================================
import { announceNow } from "./ui-a11y.js";

let _working = 0;                                   // how much work is under way
let _until = -1;                                    // time stamp: what was done up to here was done while the page was busy

const EVENTS = ["keydown", "keypress", "keyup", "pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick",
  "contextmenu", "dragstart", "drop", "beforeinput", "paste", "cut"];
// Keys of the browser itself, which keep working: reload, close, another tab, the address, find and zoom
const browserKey = e => /^F\d+$/.test(e.key) || ((e.ctrlKey || e.metaKey) && /^[rwtnlf+\-=0]$/i.test(e.key));

// Before every other listener. Only what the user does: the app clicks a link of its own to save a file
function guard(e) {
  if (!e.isTrusted || (!_working && e.timeStamp > _until)) return;
  e.stopImmediatePropagation();
  if (!(e.type.startsWith("key") && browserKey(e))) e.preventDefault();
}
EVENTS.forEach(type => window.addEventListener(type, guard, true));

// Resolves when the overlay is on its way to the screen: after two frames, and when its animation has begun, which on a
// busy computer can be later. Work that starts before that would keep it from the screen until it ends. A tab that is not
// shown has no frames, so a timer ends the wait there; in one that is shown it is long, for a window without any frames.
const painted = overlay => new Promise(resolve => {
  const timer = setTimeout(resolve, document.visibilityState === "hidden" ? 0 : 1000);
  const begun = () => Promise.allSettled((overlay.getAnimations?.() ?? []).map(a => a.ready));     // jsdom has no animations
  requestAnimationFrame(() => requestAnimationFrame(() => begun().then(() => { clearTimeout(timer); resolve(); })));
});

/**
 * Runs work() with the overlay over the page, and returns what it returns.
 * @param {string}   message  what is being done, shown and said to screen readers
 * @param {Function} work     may be async
 * @param {string}   [note]   a second line, such as that it can take a while
 */
export async function whileBusy(message, work, note = "") {
  const overlay = document.getElementById("busyOverlay");
  document.getElementById("busyText").textContent = message;
  document.getElementById("busyNote").textContent = note;
  _working++;
  overlay.hidden = false;                           // from hidden to shown: the wait of the animation starts anew
  announceNow(note ? `${message} ${note}` : message);
  try {
    await painted(overlay);
    return await work();
  } finally {
    if (!--_working) {
      overlay.hidden = true;
      _until = new window.Event("busy").timeStamp;  // the clock of e.timeStamp
    }
  }
}
