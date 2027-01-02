// =============================================================================
// ui.js — Application controller and DOM layer
// =============================================================================
// Owns all interaction between the user and the rest of the app.  This is the
// only module that reads from or writes to the DOM (aside from plots.js, which
// renders into named SVG elements).
//
// Responsibilities
// ----------------
//   Input table      Build and maintain the study data table; add/remove rows;
//                    validate cells on change; apply CSV imports.
//
//   Settings         Read effect type, τ² method, CI method, cumulative order,
//                    and trim-and-fill toggles from the settings row.
//
//   runAnalysis()    Central orchestration function.  Reads the input table,
//                    calls compute() → meta() → publication-bias tests →
//                    influence diagnostics → all plot renderers, and populates
//                    the results panels.  Returns true on success (used to gate
//                    the Results tab).
//
//   Results panels   Render pooled-estimate text, heterogeneity stats,
//                    subgroup table, leave-one-out table, estimator comparison,
//                    and meta-regression panel from the analysis output.
//
//   Forest nav       Pagination state and FE/RE/Both toggle for the forest plot.
//
//   Import / export  CSV import with preview dialog; CSV export; session
//                    save/load (JSON); HTML report; PDF; per-plot SVG/PNG.
//
//   Autosave         Debounced localStorage draft; recovery banner on reload.
//
//   Help system      Delegated click listener for all .help-btn elements;
//                    popover positioning with viewport clamping.
//
//   Theme            Light/dark toggle; persisted to localStorage.
//
// Architecture
// ============
//
// Module dependency graph  (A → B means A imports from B)
// --------------------------------------------------------
//   ui.js           → analysis.js, profiles.js, trimfill.js, plots.js,
//                     report.js, session.js, autosave.js,
//                     export.js, io.js, help.js, utils.js,
//                     ui-table.js, ui-render.js, ui-state.js,
//                     ui-mv.js, ui-network.js, ui-nav.js, ui-convert.js, ui-mode.js
//   ui-convert.js   → profiles.js, format.js, ui-state.js, ui-table.js, ui-settings.js, ui-a11y.js, help-labels.js
//   ui-mv.js        → multivariate.js, utils.js, format.js, utils-html.js,
//                     plotThemes.js, export.js, io.js, ui-table.js, ui-mode.js
//   ui-network.js   → analysis.js, utils-html.js, sections.js, ui-a11y.js, ui-mode.js, ui-render.js, ui-settings.js, ui-state.js, ui-table.js,
//                     ui-warnings.js, network-examples.js
//   ui-mode.js      (no imports — the current mode, what it shows and does)
//   ui-nav.js       (no imports — pure DOM factory)
//   ui-table.js     → profiles.js, ui-state.js, utils-html.js, csv.js, io.js
//   ui-render.js    → analysis.js, plots.js, constants.js, utils-html.js, help-labels.js
//   ui-state.js     → profiles.js, session.js
//   analysis.js     → utils.js, constants.js
//   profiles.js     → utils.js, constants.js
//   trimfill.js     → analysis.js
//   plots.js        → utils.js, constants.js
//   report.js       → plots.js, io.js, constants.js
//   session.js      → profiles.js
//   autosave.js     → session.js
//   export.js       → io.js
//   utils.js        → constants.js
//   csv.js          (no imports — pure functions)
//   io.js           (no imports — browser API wrappers)
//   help.js         (no imports — static content object)
//   constants.js    (no imports — numeric constants only)
//   help-labels.js  (no imports — string lookup table)
//   utils-html.js   (no imports — leaf module)
//
// Analysis pipeline  (triggered by runAnalysis() on every input change)
// ----------------------------------------------------------------------
//   DOM table rows
//     │  profile.validate()              row-level hard validation
//     │  profile.compute()               raw inputs → { yi, vi, se, w, … }
//     ↓
//   studies[]   { label, yi, vi, se, w, group, moderators, filled? }
//     │  trimFill()  [optional]          appends imputed mirror studies
//     ↓
//   all[]   = studies ∪ imputed
//     │  meta(studies, method, ciMethod)
//     ↓
//   m   { FE, seFE, RE, seRE, ciLow, ciHigh, predLow, predHigh,
//          tau2, tauCI, I2, I2CI, H2CI, Q, stat, pval, df, crit, … }
//     ├─ eggerTest(studies)              → { intercept, se, p }
//     ├─ beggTest(studies)               → { tau, p }
//     ├─ fatPetTest(studies)             → { slope, intercept, … }
//     ├─ failSafeN(studies)              → { rosenthal, orwin }
//     ├─ influenceDiagnostics(…)         → influence[]
//     ├─ subgroupAnalysis(…)             → { groups, Qbetween, … }
//     ├─ metaRegression(…)               → reg{}
//     ├─ cumulativeMeta(…)               → cumResults[]
//     └─ draw*(studies/m/…)              → SVG elements written to DOM
//
//   forestPlot.args / appState.reportArgs are cached after each run so that forest
//   pagination, FE/RE toggle, and report export can re-use the last
//   analysis result without re-running the pipeline.
//
// Persistence layer
// -----------------
//   localStorage["meta-analysis-draft"]  autosave.js  — survives tab/browser close
//   localStorage["theme"]          ui.js        — light/dark preference
//   localStorage["fosma-plot-theme"] ui.js       — plot theme preset (default/cochrane/jama/bw)
//   <input type="file"> (hidden) csv.js       — CSV import
//   Blob download                io.js        — CSV export, session JSON,
//                                               HTML report, SVG, PNG
//
// Entry point
// -----------
//   index.html loads ui.js as <script type="module">; no bundler.
//   All other modules are resolved by the browser via native ES imports.
//   ui.js calls init() on DOMContentLoaded, which populates dropdowns,
//   restores any autosave draft, and attaches all event listeners.
// =============================================================================
import { clesOf, testContrast, cumulativeMeta, SELECTION_PRESETS } from "../stats/analysis.js";
import { normalQuantile, chiSquareQuantile, tCritical } from "../core/utils.js";
import { fmt, fmtBy, fmtCount, fmtEst, fmtInterval, fmtLevel, fmtP_APA as fmtPval, fmtPct, fmtSE, fmtVar } from "../core/format.js";
import { escapeHTML } from "../core/utils-html.js";
import { effectProfiles, getProfile } from "../core/profiles.js";
import { drawForest, drawFunnel, drawBubble, drawPartialResidualBubble, drawInfluencePlot, drawCumulativeForest, drawCumulativeFunnel, drawOrchardPlot, drawCaterpillarPlot, drawBlupPlot, drawBaujatPlot, drawLabbe, drawRoBTrafficLight, drawRoBSummary, drawGoshPlot, drawProfileLikTau2, drawBayesTauPosterior, drawBayesMuPosterior, drawQQPlot, drawRadialPlot, drawPCurve, drawPUniform, setTooltipElement } from "../plots/plots.js";
import { goshCompute, GOSH_MAX_K } from "../stats/gosh.js";
import { permTestSync } from "../stats/perm.js";
import { parseNumber, readNumber, showFieldProblem, parseSelectionLists } from "./ui-settings.js";
import { permutationDesign } from "../stats/regression.js";
import { makeNavRenderer } from "./ui-nav.js";
import {
  mvModerators, mvForestState,
  initMV, gatherMVState, runMVAnalysis,
  populateMVExample, commitImportMV, redrawAllMVForestPlots,
  renderMVModTags, rebuildMVTableHeaders, addMVRow,
  buildMVReportHTML, mvForestSVGs, mvDownloadHTML, mvOpenPrintPreview, clearMV, updateMVValidationWarnings,
} from "./ui-mv.js";
import { clearNetwork, clearNetworkResults, clearNetworkTable, commitImportNetwork, fillNetwork, gatherNetworkState, initNetwork, networkCSV, networkImportNotes, networkRowNaming, networkState, populateNetworkExample, redrawNetworkPlots, runNetworkAnalysis, updateNetworkFunnel, setNetworkReference, updateNetworkWarnings } from "./ui-network.js";
import { exportSVG, exportPNG, exportTIFF, withLightColours } from "../io/export.js";
import { HELP_LABELS } from "./help-labels.js";
// report.js (81 KB) and docx.js (51 KB) are loaded on first export click.
// guide.js (166 KB) and help.js (76 KB) are loaded on first use so they don't
// block startup.
// Each getter caches the resolved promise. On rejection the cache is cleared so
// the next call retries the import rather than re-throwing the stale failure.
// The ?cb= suffix is a per-session cache-buster: ES module registries key by
// exact URL, so appending a timestamp forces a fresh fetch on every page load
// without re-fetching within the same session. Python's http.server strips
// query strings before translating paths, so static serving is unaffected.
const _cb = `?cb=${Date.now()}`;
let _reportMod, _docxMod, _helpMod, _guideMod, _onboardingMod;
function getReport()     { return (_reportMod     ??= import(`../io/report.js${_cb}`    ).catch(e => { _reportMod     = null; throw e; })); }
function getDocx()       { return (_docxMod       ??= import(`../io/docx.js${_cb}`      ).catch(e => { _docxMod       = null; throw e; })); }
function getHelp()       { return (_helpMod       ??= import(`./help.js${_cb}`      ).catch(e => { _helpMod       = null; throw e; })); }
function getGuide()      { return (_guideMod      ??= import(`./guide.js${_cb}`     ).catch(e => { _guideMod      = null; throw e; })); }
function getOnboarding() { return (_onboardingMod ??= import(`./onboarding.js${_cb}`).catch(e => { _onboardingMod = null; throw e; })); }
import { currentMode, defineModes, hideResults, isMode, modeActions, setMode, showResultsOf } from "./ui-mode.js";
import { serializeSession, parseSession, missingInputCols, sessionMode } from "../io/session.js";
import { saveDraft, loadDraft, clearDraft, isOtherDraft, draftStillStored, storedItem, storeItem, DRAFT_KEY } from "../io/autosave.js";
import { qPvalue, CLES_ROUGH, rveDirection, MISSING_R_NOTE, BAYES_CLUSTER_NOTE, clusterProblem, clusterNote, correctionName, biasCorrectionNote, biasLowDfNote, noSpreadNote, rveNote, robustT, noRobustBiasTest, noBiasTest, noBeggTest, noWaapTest, convergenceBadge, inverseVarianceNote, locationScaleNote, orwinNotCalculated, trimFillProblem, conversionNote, withoutEstimatedRow, pubBiasIvNote,
         regressionProblem, regressionBubbleNote, glmmForestNote, cumulativeNote, orchardNote, arrowNote, h2, seName } from "../io/sections.js";
import { downloadBlob, readTextFile, serializeCSV } from "../io/io.js";
import { renderLocationScalePanel, renderRegressionPanel,
         renderSensitivityPanel, renderStudyTable,
         renderPCurvePanel, renderPUniformPanel, renderSelectionModelPanel,
         buildInfluenceHTML, buildBayesSummaryHTML,
         buildSensitivityHTML, buildSubgroupHTML, renderGoshInfo,
         formatContrastResult, renderPermResults, buildTag, renderConvergenceBadge, buildGLMMPooledHTML, hBtn }
  from "./ui-render.js";
import { validateRow, gatherSessionState, readRveRho, isEmptyRow, tableType, typedValue } from "./ui-state.js";
import { NOTHING_TO_RUN } from "./ui-warnings.js";
import { announce, byKeyboard, focusFirst, focusSpot, passFocus, rescueFocus, scrollBehavior, watchContent, watchInputTable, watchMessage } from "./ui-a11y.js";
import { whileBusy } from "./ui-busy.js";
import { watchScrollBoxes } from "./ui-scroll.js";
import { initTable, moderators, doAddModerator, clearModerators,
         interactions, doAddInteraction, removeInteraction, clearInteractions,
         updateTableHeaders, addRow, commitPendingDelete,
         updateValidationWarnings, revalidateTable, collectStudies, ensureModColumn, removeModColumn, modColumns,
         refreshPreviewUI, previewCSV, commitImport, cancelImport, getPendingImport,
         reparseWithDelimiter, updatePendingDecimal, changeTableType, setKept, setSummary, summaryColumnsOf, summaryExport, offerUndo, dropUndoOffer, msgModeratorRemoved }
  from "./ui-table.js";
import { initConvert, isConvertOpen, closeConvert } from "./ui-convert.js";
import { runAnalysisHeadless, selectionLabel } from "../tests/analysis-headless.js";

const USE_EXAMPLES = new URLSearchParams(window.location.search).has("tests");

// ---------------- AUTOSAVE ----------------

let _saveTimer = null;


// scheduleSave()
// Debounced autosave trigger. Resets the 1.2 s idle timer on every call; the
// actual save fires once the user pauses for 1.2 s. Does NOT call runAnalysis()
// — analysis is triggered separately by the callers.
// Build a complete session object, for saving and autosave. The data and settings of every
// mode are included, not only of the current one, so that they are not lost.
function _buildSession() {
  const session = gatherSessionState(moderators, scaleModerators, interactions, { domains: robPlotState.domains, data: robPlotState.data });
  session.mode = currentMode();
  session.mv = gatherMVState();
  session.network = gatherNetworkState();
  return session;
}

// Return true if the session has any data worth preserving.
function _autosaveHasData(session) {
  if (session.studies?.length > 0 || session.network?.rows?.length > 0 || session.network?.effects?.length > 0) return true;     // all without empty rows
  return !!session.mv?.rows?.some(r => [r.study_id, r.outcome_id, r.yi, r.vi, ...Object.values(r.mods ?? {})].some(Boolean));
}

// Only what a page has changed is saved: an idle tab never overwrites the work of another. So the work of a session,
// written as JSON, is compared with:
let _stored  = null;    // what storage last got from this page, or what the page started with
let _filed   = null;    // what was last saved to a session file
let _wrote   = false;   // whether this page has written the draft
let _started = false;   // not before init() has put the saved work back: until then there is nothing to save

function scheduleSave() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(flushSave, 1200);
}

// Why the work is not saved automatically, said once
const UNSAVED_TEXT = {
  failed: "This browser does not let the page save, so your work is not saved automatically. To keep it, use Save Session.",
  other:  "Another tab of this app has saved other work. So as not to overwrite it, this tab is not saved automatically.",
};
let _toldUnsaved = "";
function _tellUnsaved(why) {
  if (_toldUnsaved === why) return;
  _toldUnsaved = why;
  document.getElementById("saveNoticeText").textContent = UNSAVED_TEXT[why];
  document.getElementById("saveTakeOver").hidden = why !== "other";
  document.getElementById("saveNotice").hidden = false;
}

// Saves now, if there is something new to save
function flushSave({ takeOver = false } = {}) {
  clearTimeout(_saveTimer);
  _saveTimer = null;
  if (!_started) return;
  const session = _buildSession(), work = JSON.stringify(session);
  // Nothing new, and either storage still holds this page's draft, or it is not this page's work, or there is nothing to lose
  if (work === _stored && !takeOver && (!_wrote || draftStillStored(session) || !_autosaveHasData(session))) return;
  const result = saveDraft(session, { takeOver });
  if (result !== "saved") { _tellUnsaved(result); return; }
  _stored = work;
  _wrote = true;
  _toldUnsaved = "";
  document.getElementById("saveNotice").hidden = true;
}

// Would closing the page lose work?
function _workAtRisk() {
  const session = _buildSession(), work = JSON.stringify(session);
  if (!_started || !_autosaveHasData(session) || work === _filed) return false;
  return work !== _stored || (_wrote && !draftStillStored(session));
}

// Closed with the focus in it: the focus goes to where the work can be saved to a file
function _afterSaveNotice(action) {
  const had = document.getElementById("saveNotice").contains(document.activeElement);
  action();
  if (had && document.getElementById("saveNotice").hidden) focusFirst([document.getElementById("saveSession"), document.querySelector("#viewToggleGroup .active")]);
}
document.getElementById("saveTakeOver").addEventListener("click", () => _afterSaveNotice(() => flushSave({ takeOver: true })));
document.getElementById("saveNoticeDismiss").addEventListener("click", () => _afterSaveNotice(() => { document.getElementById("saveNotice").hidden = true; }));

// Another tab has saved: say so at once if this tab has work of its own that is no longer the saved one
window.addEventListener("storage", e => {
  if (e.key !== DRAFT_KEY || !_started) return;
  const session = _buildSession();
  if ((_wrote || JSON.stringify(session) !== _stored) && _autosaveHasData(session) && isOtherDraft(e.newValue, session)) _tellUnsaved("other");
});

// ---------------- DEBOUNCED ANALYSIS ----------------

let _analysisRunning = false;

// Changes made in the last 1.2 s before the page is closed or hidden are not lost. If the work cannot be saved, the
// browser asks before the page is left.
window.addEventListener("beforeunload", e => {
  flushSave();
  if (_workAtRisk()) {
    e.preventDefault();
    e.returnValue = "";
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushSave();
});



// ---------------- HELP POPOVER ----------------

const _helpPopover   = document.getElementById("helpPopover");
const _helpTitle     = document.getElementById("helpPopoverTitle");
const _helpBody      = document.getElementById("helpPopoverBody");
const _helpClose     = _helpPopover.querySelector(".help-popover-close");
const _helpGuideLink = document.getElementById("helpPopoverGuideLink");
let   _helpOpener    = null;  // element that opened the popover; focus returns here on close

_helpClose.addEventListener("click", () => {
  _helpPopover.dataset.activeKey = "";
  hideHelp();
});

// Focus trap: Tab/Shift+Tab cycles within the popover while it is open.
_helpPopover.addEventListener("keydown", e => {
  if (e.key !== "Tab") return;
  // Collect currently visible focusable elements in DOM order.
  const focusable = [_helpClose, _helpGuideLink].filter(
    el => el && el.style.display !== "none"
  );
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last  = focusable[focusable.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === first) { e.preventDefault(); last.focus(); }
  } else {
    if (document.activeElement === last)  { e.preventDefault(); first.focus(); }
  }
});

async function showHelp(anchorEl, key) {
  let HELP, HELP_TO_GUIDE;
  try {
    [{ HELP }, { HELP_TO_GUIDE }] = await Promise.all([getHelp(), getGuide()]);
  } catch (err) {
    console.error("showHelp: failed to load help/guide modules:", err);
    return;
  }
  const entry = HELP[key];
  if (!entry) {
    console.warn(`showHelp: no HELP entry for key "${key}"`);
    return;
  }

  _helpTitle.textContent = entry.title;
  _helpBody.textContent  = entry.body;

  // Show/hide "More detail →" cross-link to guide. Not from the window for a median, SE or CI, which would stay over the guide
  const guideId = anchorEl.closest("#convertWindow") ? null : HELP_TO_GUIDE[key];
  if (guideId) {
    _helpGuideLink.style.display = "";
    _helpGuideLink.onclick = (e) => {
      e.preventDefault();
      hideHelp();
      showView("guide");
      // After guide renders, scroll to the target topic, and go on from there
      requestAnimationFrame(() => {
        const el = document.getElementById(guideId);
        if (!el) return;
        el.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
        el.tabIndex = -1;
        el.focus({ preventScroll: true });
      });
    };
  } else {
    _helpGuideLink.style.display = "none";
  }

  _helpOpener = anchorEl;
  _helpPopover.style.display = "block";
  _helpClose.focus();

  // Position below the anchor, clamped to viewport.
  const rect     = anchorEl.getBoundingClientRect();
  const popW     = _helpPopover.offsetWidth  || 320;
  const popH     = _helpPopover.offsetHeight || 120;
  const margin   = 8;

  let top  = rect.bottom + margin;
  let left = rect.left;

  // Clamp horizontally so the popover doesn't overflow the right edge.
  if (left + popW > window.innerWidth - margin)
    left = window.innerWidth - popW - margin;
  if (left < margin) left = margin;

  // If it would overflow the bottom, flip above the anchor; if it fits neither way, keep its top and close button in sight.
  if (top + popH > window.innerHeight - margin)
    top = rect.top - popH - margin;
  if (top < margin) top = Math.max(margin, window.innerHeight - popH - margin);

  // position: fixed — coordinates are already viewport-relative, no scroll offset needed.
  _helpPopover.style.top  = `${top}px`;
  _helpPopover.style.left = `${left}px`;
}

function hideHelp() {
  _helpPopover.style.display = "none";
  const opener = _helpOpener;
  _helpOpener = null;
  if (!opener) return;
  // The button may have been written again since (results), or be in a panel that has closed
  const again = opener.dataset.help && document.querySelector(`.help-btn[data-help="${opener.dataset.help}"]`);
  focusFirst([opener, again, document.querySelector("#viewToggleGroup .active")], { preventScroll: true });
}

// Close on any click outside the popover, but not when clicking a help button
// (those are handled by the click toggle below).
document.addEventListener("pointerdown", e => {
  if (_helpPopover.style.display !== "none"
      && !_helpPopover.contains(e.target)
      && !e.target.closest(".help-btn"))
    hideHelp();
});

// Single delegated listener for all .help-btn clicks.
// Buttons may use either:
//   data-help="KEY"                          — fixed key
//   data-help-select="selectId"
//   data-help-prefix="prefix."              — key = prefix + select.value (resolved at click time)
document.addEventListener("click", async e => {
  const btn = e.target.closest(".help-btn");
  if (!btn) return;
  e.stopPropagation();

  // Resolve the key synchronously (no await yet) so the toggle check runs
  // before the module loads, avoiding a double-open on slow connections.
  let key;
  if (btn.dataset.helpSelect) {
    const sel    = document.getElementById(btn.dataset.helpSelect);
    const prefix = btn.dataset.helpPrefix ?? "";
    const value  = sel ? sel.value : "";
    key = prefix + value;
  } else {
    key = btn.dataset.help;
  }

  // Toggle: clicking the same button again closes the popover.
  if (_helpPopover.style.display !== "none" &&
      _helpPopover.dataset.activeKey === key) {
    hideHelp();
    return;
  }

  _helpPopover.dataset.activeKey = key;
  await showHelp(btn, key);
});

// Derive aria-label text from a help key.
// data-help-select buttons use a prefix (e.g. "effect.") — strip the dot.
function _helpAriaLabel(key) {
  const base = key.replace(/\.$/, "").split(".")[0];
  return HELP_LABELS[key] ?? HELP_LABELS[base] ?? key;
}

// One-time pass: assign aria-labels to all static .help-btn elements in the DOM.
document.querySelectorAll(".help-btn").forEach(btn => {
  if (btn.hasAttribute("aria-label")) return;
  const key  = btn.dataset.help ?? btn.dataset.helpPrefix?.replace(/\.$/, "") ?? "";
  const label = _helpAriaLabel(key);
  btn.setAttribute("aria-label", label === key ? "Help" : `Help: ${label}`);
  if (btn.title === "Help") btn.setAttribute("aria-description", "");   // else "Help" is read after the name
});

// ---------------- FADE SHOW/HIDE UTILITY ----------------
// Fades el in or out using a CSS opacity transition (defined in layout.css).
// Cancels any in-progress hide timer so rapid toggling is safe.
function setVisible(el, show) {
  if (!el) return;
  el._hideTimer && clearTimeout(el._hideTimer);
  delete el._hideTimer;
  const isHidden = el.style.display === "none";
  // Skip animation during initial page setup (document not yet fully loaded).
  if (document.readyState !== "complete") {
    el.style.display = show ? "" : "none";
    return;
  }
  if (show) {
    if (!isHidden) return;
    el.style.opacity = "0";
    el.style.display = "";
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = ""; }));
  } else {
    if (isHidden) return;
    el.style.opacity = "0";
    el._hideTimer = setTimeout(() => {
      el.style.display = "none";
      el.style.opacity = "";
      delete el._hideTimer;
    }, 140);
  }
}

// ---------------- CUSTOMIZED BADGE ----------------
function _checkAdvancedBadge() {
  const selDiffers = id => {
    const el = document.getElementById(id); if (!el) return false;
    const def = [...el.options].findIndex(o => o.defaultSelected);
    return el.selectedIndex !== (def >= 0 ? def : 0);
  };
  const chkDiffers = id => { const el = document.getElementById(id); return el && el.checked !== el.defaultChecked; };
  const valDiffers = id => { const el = document.getElementById(id); return el && el.value !== el.defaultValue; };

  const custom =
    selDiffers("ciLevel") || selDiffers("mccMethod") ||
    selDiffers("tfEstimator") || chkDiffers("useTrimFill") || chkDiffers("useTFAdjusted") ||
    selDiffers("selMode") || selDiffers("selPreset") || selDiffers("selSides") || selDiffers("selWeightFn") || selDiffers("selDirection") ||
    valDiffers("bayesMu0") || valDiffers("bayesSigmaMu") || valDiffers("bayesSigmaTau") ||
    valDiffers("selCuts") || valDiffers("selWeights") || valDiffers("rveRho") || selDiffers("rveWeighting") || selDiffers("threeLevelMethod") || selDiffers("clusterCorrection") ||
    valDiffers("fsnTrivial");

  const badge = document.getElementById("advancedBadge");
  if (badge) badge.style.display = custom ? "" : "none";
  document.getElementById("advancedSettings")?.classList.toggle("settings-modified", custom);
}

// ---------------- MODERATOR STATE ----------------
// moderators[] is owned by ui-table.js (imported above) — a live array mutated
// in place by doAddModerator / removeModerator / clearModerators.
let scaleModerators = []; // { name: string, type: "continuous"|"categorical", transform: string }


function _readModSpec(selectId) {
  const val = document.getElementById(selectId).value;
  return val === "categorical"
    ? { type: "categorical", transform: "linear" }
    : { type: "continuous", transform: val || "linear" };
}

function addModerator() {
  const nameEl = document.getElementById("modName");
  const name = nameEl.value.trim();
  const { type, transform } = _readModSpec("modType");
  if (!name) return;
  doAddModerator(name, type, transform);
  nameEl.value = "";
  refreshInteractionUI();
  markStale();
}

// ---- Interaction term manager ----

function refreshInteractionUI() {
  const names = moderators.map(m => m.name);
  const mgr = document.getElementById("interactionManager");
  if (!mgr) return;
  setVisible(mgr, names.length >= 2);

  const termA = document.getElementById("interactTermA");
  const termB = document.getElementById("interactTermB");
  if (!termA || !termB) return;

  const prevA = termA.value;
  const prevB = termB.value;
  const opts = names.map(n => `<option value="${escapeHTML(n)}">${escapeHTML(n)}</option>`).join("");
  termA.innerHTML = opts;
  termB.innerHTML = opts;
  if (names.includes(prevA)) termA.value = prevA;
  if (names.includes(prevB) && prevB !== termA.value) termB.value = prevB;
  // Ensure the two selects default to different moderators when possible.
  if (termA.value === termB.value && names.length >= 2) {
    termB.value = names.find(n => n !== termA.value) ?? names[0];
  }

  renderInteractionTags();
}

function renderInteractionTags() {
  const container = document.getElementById("interactionTags");
  if (!container) return;
  container.innerHTML = "";
  interactions.forEach(({ name, termA, termB }) => {
    const span = buildTag(`${termA} × ${termB}`, () => {
      removeInteraction(name);
      renderInteractionTags();
      markStale();
    }, "Remove interaction");
    container.appendChild(span);
  });
}

function addInteractionTerm() {
  const termA = document.getElementById("interactTermA")?.value ?? "";
  const termB = document.getElementById("interactTermB")?.value ?? "";
  if (!termA || !termB || termA === termB) return;
  doAddInteraction(termA, termB);
  renderInteractionTags();
  markStale();
}


// ---- Scale moderator manager (location-scale model) ----

function renderScaleModTags() {
  const container = document.getElementById("scaleModTags");
  if (!container) return;
  container.innerHTML = "";
  scaleModerators.forEach(({ name }) => {
    const span = buildTag(name, () => undoable(msgModeratorRemoved(name), () => removeScaleModerator(name)), "Remove scale moderator");
    container.appendChild(span);
  });
}

function doAddScaleModerator(name, type, transform = "linear") {
  if (!name || scaleModerators.some(m => m.name === name)) return;
  scaleModerators.push({ name, type, transform });
  renderScaleModTags();
}

function removeScaleModerator(name) {
  if (!scaleModerators.some(m => m.name === name)) return;
  scaleModerators = scaleModerators.filter(m => m.name !== name);
  removeModColumn(name);
  renderScaleModTags();
  revalidateTable();
  markStale();
}

function addScaleModerator() {
  const nameEl = document.getElementById("scaleModName");
  const name = nameEl.value.trim();
  const { type, transform } = _readModSpec("scaleModType");
  if (!name) return;
  doAddScaleModerator(name, type, transform);
  ensureModColumn(name, type);
  nameEl.value = "";
  markStale();
}

// ---- Risk-of-bias domain manager ----

function _applyRoBClass(selectEl, value) {
  selectEl.className = "";
  if      (value === "Low")            selectEl.className = "rob-rating-low";
  else if (value === "Some concerns")  selectEl.className = "rob-rating-some";
  else if (value === "High")           selectEl.className = "rob-rating-high";
  else if (value === "NI")             selectEl.className = "rob-rating-ni";
}

function renderRoBDomainTags() {
  const container = document.getElementById("robDomainTags");
  container.innerHTML = "";
  robPlotState.domains.forEach(name => {
    const tag = document.createElement("span");
    tag.className = "rob-domain-tag";
    tag.textContent = name + " ";
    const btn = document.createElement("button");
    btn.textContent = "×";
    btn.setAttribute("aria-label", `Remove ${name}`);
    btn.addEventListener("click", () => undoable(`Risk-of-bias domain “${name}” removed`, () => removeRoBDomain(name)));
    tag.appendChild(btn);
    container.appendChild(tag);
  });
}

const ROB_RATINGS = ["", "Low", "Some concerns", "High", "NI"];   // "": not rated

function renderRoBDataGrid() {
  const container = document.getElementById("robDataGrid");
  const btn       = document.getElementById("robGridBtn");
  container.innerHTML = "";

  const hide = () => {
    btn.style.display = "none";
    if (!container.hidden) _closeAllPopovers();
  };

  if (robPlotState.domains.length === 0) { hide(); return; }

  // Collect current (non-empty) study labels from the input table.
  const labels = [];
  document.querySelectorAll("#inputTable tr").forEach((row, i) => {
    if (i === 0) return;
    const label = row.querySelector("input")?.value?.trim();
    if (label) labels.push(label);
  });

  if (labels.length === 0) { hide(); return; }

  btn.style.display = "";

  const table = document.createElement("table");

  // Header
  const hrow = table.createTHead().insertRow();
  const th0 = document.createElement("th");
  th0.textContent = "Study";
  th0.scope = "col";
  hrow.appendChild(th0);
  robPlotState.domains.forEach(domain => {
    const th = document.createElement("th");
    th.textContent = domain;
    th.scope = "col";
    hrow.appendChild(th);
  });

  // Study rows
  const tbody = table.createTBody();
  labels.forEach(label => {
    const row = tbody.insertRow();
    const td0 = row.insertCell();
    const name = document.createElement("span");
    name.className = "study-name";
    name.textContent = label;
    td0.appendChild(name);
    td0.className = "rob-study-label";
    td0.setAttribute("role", "rowheader");

    robPlotState.domains.forEach(domain => {
      const td = row.insertCell();
      const sel = document.createElement("select");
      sel.setAttribute("aria-label", `${domain}, ${label}`);
      ROB_RATINGS.forEach(opt => {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt || "—";
        sel.appendChild(o);
      });
      const current = robPlotState.data[label]?.[domain] ?? "";
      sel.value = current;
      _applyRoBClass(sel, current);

      sel.addEventListener("change", () => {
        if (!robPlotState.data[label]) robPlotState.data[label] = Object.create(null);
        robPlotState.data[label][domain] = sel.value;
        _applyRoBClass(sel, sel.value);
        markStale();
        scheduleSave();
      });

      td.appendChild(sel);
    });
  });

  container.appendChild(table);
}

function addRoBDomain() {
  const input = document.getElementById("robDomainInput");
  const name  = input.value.trim();
  if (!name || robPlotState.domains.includes(name)) return;
  robPlotState.domains.push(name);
  input.value = "";
  renderRoBDomainTags();
  renderRoBDataGrid();
  markStale();
  scheduleSave();
}

function removeRoBDomain(name) {
  robPlotState.domains = robPlotState.domains.filter(d => d !== name);
  Object.values(robPlotState.data).forEach(ratings => { delete ratings[name]; });
  renderRoBDomainTags();
  renderRoBDataGrid();
  markStale();
  scheduleSave();
}

document.getElementById("addRobDomain").addEventListener("click", addRoBDomain);
document.getElementById("robDomainInput").addEventListener("keydown", e => {
  if (e.key === "Enter") addRoBDomain();
});

// ---------------- VIEW TOGGLE ----------------

// ---------------- THEME TOGGLE ----------------

const THEMES = ["light", "dark"]; // extend here to add future themes

const _themeToggle = document.getElementById("themeToggle");

function _applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isLight = theme === "light";
  _themeToggle.textContent  = isLight ? "☾" : "☀";
  _themeToggle.title        = isLight ? "Switch to dark mode" : "Switch to light mode";
  _themeToggle.setAttribute("aria-label", isLight ? "Switch to dark mode" : "Switch to light mode");
}

// On load: honour localStorage, fall back to OS preference.
_applyTheme(
  storedItem("theme") ??
  (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
);

_themeToggle.addEventListener("click", () => {
  const current = document.documentElement.dataset.theme;
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  storeItem("theme", next);
  _applyTheme(next);
  // "App default" plots embed var(--xxx) colour references that are resolved at
  // paint time.  Re-rendering after the page theme changes ensures computed fills
  // (contour regions, background clearing, etc.) use the new token values.
  // Journal presets use hardcoded colours and don't need a redraw here.
  if (appState.plotTheme === "default") redrawCachedPlots();
});

// ---------------- VIEW TOGGLE ----------------

const _inputSection  = document.getElementById("inputSection");
const _outputSection = document.getElementById("outputSection");
const _guideSection  = document.getElementById("guideSection");
const _aboutSection  = document.getElementById("aboutSection");
const _toggleInput   = document.getElementById("toggleInput");
const _toggleResults = document.getElementById("toggleResults");
const _toggleGuide   = document.getElementById("toggleGuide");
const _toggleAbout   = document.getElementById("toggleAbout");

function getCiAlpha() {
  const v = document.getElementById("ciLevel")?.value ?? "95";
  return { "90": 0.10, "95": 0.05, "99": 0.01 }[v] ?? 0.05;
}
function showView(name) {
  _inputSection.style.display  = name === "input"   ? "" : "none";
  _outputSection.style.display = name === "results" ? "" : "none";
  _guideSection.style.display  = name === "guide"   ? "" : "none";
  _aboutSection.style.display  = name === "about"   ? "" : "none";
  _toggleInput.classList.toggle("active",   name === "input");
  _toggleResults.classList.toggle("active", name === "results");
  _toggleGuide.classList.toggle("active",   name === "guide");
  _toggleAbout.classList.toggle("active",   name === "about");
  [_toggleInput, _toggleResults, _toggleGuide, _toggleAbout].forEach(b => b.setAttribute("aria-pressed", String(b.classList.contains("active"))));
  document.getElementById("appLayout").scrollTo(0, 0);
  if (name === "guide") getGuide().then(({ renderGuide }) => renderGuide(document.getElementById("guidePanel")));
  // Hide jump pill when leaving results view (safe: getElementById avoids TDZ on module init)
  if (name !== "results") document.getElementById("jumpPill")?.classList.remove("visible");
}

_toggleResults.disabled = true;
_toggleResults.setAttribute("aria-disabled", "true");

_toggleInput.addEventListener("click",   () => showView("input"));
_toggleResults.addEventListener("click", () => { if (!_toggleResults.disabled) showView("results"); });
_toggleGuide.addEventListener("click",   () => showView("guide"));
_toggleAbout.addEventListener("click",   () => showView("about"));

// Show input view by default; output hidden until first run switches to it.
showView("input");

// ── Settings-strip popovers ───────────────────────────────────────────────────

function _closeAllPopovers() {
  const open = [...document.querySelectorAll(".settings-popover")].find(p => !p.hidden);
  const had = open?.contains(document.activeElement);
  document.querySelectorAll(".settings-popover").forEach(p => { p.hidden = true; });
  document.querySelectorAll("[data-popover]").forEach(b => b.setAttribute("aria-expanded", "false"));
  if (had) focusFirst([document.querySelector(`[data-popover="${open.id}"]`)]);   // not left on the page as a whole
}

// Below its button and inside the window, never reaching out of it, so that all of it can be scrolled to. With too
// little room below (a low window), the button is first scrolled to the top; if that does not help, the panel moves up
function _positionPopover(btn, panel) {
  const edge = 8;
  panel.style.maxHeight = "";
  panel.style.left = edge + "px";                    // it wraps to the room at its right: measured with all of it
  const panelW = panel.offsetWidth || 340, panelH = panel.offsetHeight;
  const room = () => window.innerHeight - edge - btn.getBoundingClientRect().bottom - 4;
  if (room() < Math.min(panelH, 160)) btn.scrollIntoView?.({ block: "start" });
  const r = btn.getBoundingClientRect();
  let left = r.left;
  if (left + panelW > window.innerWidth - edge) left = Math.max(edge, window.innerWidth - panelW - edge);
  let top = r.bottom + 4;
  if (room() < Math.min(panelH, 160)) top = Math.max(edge, window.innerHeight - edge - panelH);
  if (top + panelH > window.innerHeight - edge) {
    const s = window.getComputedStyle(panel);       // max-height does not count the padding and the border
    const frame = s.boxSizing === "border-box" ? 0 : ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((sum, p) => sum + (parseFloat(s[p]) || 0), 0);
    panel.style.maxHeight = (window.innerHeight - edge - top - frame) + "px";
  }
  panel.style.top  = top + "px";
  panel.style.left = left + "px";
}

function initSettingsPopovers() {
  document.querySelectorAll("[data-popover]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const panel  = document.getElementById(btn.dataset.popover);
      const isOpen = !panel.hidden;
      _closeAllPopovers();
      if (!isOpen) {
        panel.hidden = false;
        btn.setAttribute("aria-expanded", "true");
        _positionPopover(btn, panel);
        // The panel is not next to its button in the page: by keyboard, go straight to its first field
        if (byKeyboard()) focusFirst([...panel.querySelectorAll("input, select"), ...panel.querySelectorAll("button")]);
      }
    });
  });

  window.addEventListener("resize", () => {
    const panel = document.querySelector(".settings-popover:not([hidden])");
    if (panel) _positionPopover(document.querySelector(`[data-popover="${panel.id}"]`), panel);
  });

  const INSIDE = "[data-popover], .settings-popover, #helpPopover, #undoToast";
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest(INSIDE)) _closeAllPopovers();
  }, { capture: true });
  document.addEventListener("focusin", e => {       // left with Tab: it must not stay open over what has the focus
    if (!e.target.closest(INSIDE)) _closeAllPopovers();
  });
}

initSettingsPopovers();

// ---------------- MODES ----------------
// What each mode does. What a mode shows is in index.html (data-for-mode, data-results-of): see ui-mode.js
defineModes({
  standard: {
    rows:       () => document.querySelectorAll("#inputTable tr"),     // of its table, the header too
    validate:   () => revalidateTable(),                               // shows the messages below its table
    clearTable: () => {
      const table = document.getElementById("inputTable");
      while (table.rows.length > 1) table.deleteRow(1);
      addRow();
      renderRoBDataGrid();
      revalidateTable();
    },
    takesFile:  () => true,                                            // does the file in the preview fit its table?
    importName: "Import to Standard Table",
    importFile: _importStandard,
    exportCSV:  _exportStandardCSV,
    runNote:    _standardRunNote,                                      // what the overlay adds during a run, or ""
    run:        _runStandardAnalysis,                                  // returns "" or, if there are no results, the reason
    reportHTML: _standardReportHTML,                                   // of the last run, which was one in this mode
    reportWord: _standardReportWord,
    pageKeys:   { ArrowLeft: "forestPrev", ArrowRight: "forestNext" }, // the buttons that these keys press while its results are shown
  },
  mv: {
    rows:       () => document.querySelectorAll("#mvTableBody tr"),
    validate:   () => updateMVValidationWarnings(),
    clearTable: () => {
      document.getElementById("mvTableBody").innerHTML = "";
      addMVRow();
      updateMVValidationWarnings();
    },
    takesFile:  pending => !!pending?.mvHeaders,
    importName: "Import to MV Table",
    importFile: pending => { commitImportMV(pending.parsed, pending.mvHeaders); cancelImport(); },
    exportCSV:  _exportMVCSV,
    runNote:    () => "",
    run:        () => runMVAnalysis() ? "" : "No results: see the messages below the table.",
    reportHTML: _mvReportHTML,
    reportWord: _mvReportWord,
    pageKeys:   {},                                                    // several plots, each with its own pages
  },
  network: {
    rows:       () => document.querySelectorAll("#netTableBody tr"),
    validate:   () => updateNetworkWarnings(),
    clearTable: () => clearNetworkTable(),
    takesFile:  pending => !!pending?.network,
    importName: "Import to Network Table",
    importFile: pending => { cancelImport(); commitImportNetwork(pending.parsed, pending.network); },   // closed first: its notes follow the table
    exportCSV:  () => { const { headers, rows } = networkCSV(); downloadBlob(serializeCSV(headers, rows), "network_meta_data.csv", "text/csv;charset=utf-8;"); },
    runNote:    () => "",
    run:        () => runNetworkAnalysis() ? "" : "No results: see the messages below the table.",
    reportHTML: _networkReportHTML,
    reportWord: _networkReportWord,
    pageKeys:   { ArrowLeft: "netForestPrev", ArrowRight: "netForestNext" },
  },
});

// Every change of the mode goes through here
function _applyMode(mode) {
  setMode(mode);
  _nameImportButton();
  refreshPreviewUI(document.getElementById("previewEffectType").value);   // its notes differ between the tables
  _closeAllPopovers();
}

// The mode whose table the file in the preview goes into: the current one if the file fits it, otherwise Standard mode, which is then shown
const _importTarget = () => modeActions().takesFile(getPendingImport()) ? currentMode() : "standard";
// Called when the mode or the preview changes
function _nameImportButton() {
  document.getElementById("previewImport").textContent = modeActions(_importTarget()).importName;
  const pending = getPendingImport(), advise = (id, on) => { document.getElementById(id).style.display = on ? "" : "none"; };   // they say: change the mode first
  advise("previewMvHint", pending?.mvHeaders && currentMode() !== "mv");
  advise("previewNetworkHint", pending?.network && currentMode() !== "network");
}

function _switchMode(mode) {
  if (currentMode() === mode) return;
  _applyMode(mode);
  _hideCsvWarning();                                          // about what was loaded into the other table
  modeActions().validate();
  markStale();
}

const NO_RESULTS_YET = "Run the analysis to see results.";
const _hideCsvWarning = () => { document.getElementById("csvWarning").style.display = "none"; };

// The rows of the table of the current mode in which something is typed
const _rowsInUse = () => [...modeActions().rows()]
  .filter(row => row.querySelector("input") && !row.classList.contains("row-pending-delete") && !isEmptyRow(row));

// ---------------- INITIALIZE ----------------
document.querySelectorAll("#analysisModeTabs [data-mode]").forEach(button => button.addEventListener("click", () => _switchMode(button.dataset.mode)));
document.getElementById("addStudy").addEventListener("click", () => { addRow(); renderRoBDataGrid(); markStale(); });
// Runs and shows the results. What had the focus on the input page (Run, a cell) is off screen then
async function runAndShow() {
  const had = document.activeElement;
  const ok = await runAnalysis();
  if (ok) showView("results");
  if (ok && document.getElementById("inputSection").contains(had)) focusFirst([document.querySelector("#outputSection .section-title")]);
  else rescueFocus(had, () => [document.getElementById("run"), document.getElementById("toggleInput")]);
}
document.getElementById("run").addEventListener("click", runAndShow);
document.getElementById("import").addEventListener("click", () => document.getElementById("csvFile").click());
document.getElementById("csvFile").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";                          // so that the same file can be chosen again, once it is corrected
  try {
    await previewCSV(file);
  } catch (err) {
    const warn = document.getElementById("csvWarning");
    warn.textContent = `Could not read file: ${err?.message ?? err}`;
    warn.style.display = "block";
  }
});
document.getElementById("previewImport").addEventListener("click", () => {
  const target = _importTarget();
  commitPendingDelete();
  const before = _snapshot();
  modeActions(target).importFile(getPendingImport());
  if (currentMode() !== target) _applyMode(target);            // show the table that was filled
  clearResults();
  scheduleSave();
  _offerRestore("Table replaced by the file", before);
});
function _importStandard() {
  const missingCols = commitImport();
  renderRoBDataGrid();
  syncMHOptions(document.getElementById("effectType").value);
  revalidateTable();
  if (missingCols.length > 0) {
    const warningDiv = document.getElementById("csvWarning");
    warningDiv.textContent = `Warning: CSV is missing required columns: ${missingCols.join(", ")}`;
    warningDiv.style.display = "block";
  }
}

// ---------------- UNDO ----------------
// What replaces or removes typed data (a file, a session, clearing the table, removing a moderator) can be undone.
// The work before it is kept as a session.
const _snapshot = () => JSON.parse(JSON.stringify(_buildSession()));   // a copy: the ratings in a session are the live ones

function _offerRestore(text, before, spot) {
  dropUndoOffer();                 // an older offer would take this change back too
  const typed = _autosaveHasData(before) || Object.keys(before.rob.data).length > 0;
  if (typed && JSON.stringify(before) !== JSON.stringify(_buildSession())) offerUndo(text, () => _restore(before), spot);
}

// Runs an action that removes typed data, and offers to undo it
function undoable(text, action) {
  commitPendingDelete();
  const before = _snapshot(), spot = focusSpot();
  action();
  _offerRestore(text, before, spot);
}

function _restore(session) {
  applySession(session);
  syncMHOptions(document.getElementById("effectType").value);
  revalidateTable();
  _hideCsvWarning();
  markStale();
}
document.getElementById("previewCancel").addEventListener("click", cancelImport);

// Escape closes what is on top, and only that: help, then the window for a median, SE or CI, a settings panel, the import preview
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  if (document.querySelector(".onboarding-tip")?.style.display === "") return;     // the tour closes itself
  if (_helpPopover.style.display === "block") hideHelp();
  else if (isConvertOpen()) closeConvert();
  else if (document.querySelector(".settings-popover:not([hidden])")) _closeAllPopovers();
  else if (document.getElementById("importPreview").style.display !== "none") cancelImport();
  else return;
  e.preventDefault();
});
document.getElementById("previewEffectType").addEventListener("change", e => refreshPreviewUI(e.target.value));
document.getElementById("previewDelimSep").addEventListener("change", e => reparseWithDelimiter(e.target.value));
document.getElementById("previewDecimalSep").addEventListener("change", e => updatePendingDecimal(e.target.value));
document.getElementById("export").addEventListener("click", e => {
  const done = flashBtn(e.currentTarget, null, "Saved \u2713");
  modeActions().exportCSV();
  done();
});
document.getElementById("saveSession").addEventListener("click", e => {
  const done = flashBtn(e.currentTarget, null, "Saved \u2713");
  saveSession();
  done();
});
document.getElementById("loadSession").addEventListener("click", () => document.getElementById("sessionFile").click());
document.getElementById("sessionFile").addEventListener("change", e => { if (e.target.files[0]) { loadSession(e.target.files[0]); e.target.value = ""; } });
document.getElementById("addMod").addEventListener("click", addModerator);
document.getElementById("modName").addEventListener("keydown", e => { if (e.key === "Enter") addModerator(); });
document.getElementById("addInteraction").addEventListener("click", addInteractionTerm);
document.getElementById("addScaleMod").addEventListener("click", addScaleModerator);
document.getElementById("scaleModName").addEventListener("keydown", e => { if (e.key === "Enter") addScaleModerator(); });
document.getElementById("cumulativeOrder").addEventListener("change", async () => {
  dropUndoOffer();                              // as for every setting: Undo would take this choice back too
  scheduleSave();                               // and no results become old, so markStale() is not called
  const { sourceStudies, method } = cumForestPlot;
  if (!sourceStudies) return;
  if (await whileBusy("Calculating\u2026", reorderCumulative, _slowNote(method, sourceStudies.length))) announce("The cumulative plots are ready.");
});
// False if the results have been removed while it waited
function reorderCumulative() {
  if (!cumForestPlot.sourceStudies) return false;
  const order = document.getElementById("cumulativeOrder").value;
  const sorted = cumForestPlot.sourceStudies.slice();
  if      (order === "precision_desc") sorted.sort((a, b) => a.vi - b.vi);
  else if (order === "precision_asc")  sorted.sort((a, b) => b.vi - a.vi);
  else if (order === "effect_asc")     sorted.sort((a, b) => a.yi - b.yi);
  else if (order === "effect_desc")    sorted.sort((a, b) => b.yi - a.yi);
  const cumResults = cumulativeMeta(sorted, cumForestPlot.method, cumForestPlot.ciMethod, cumForestPlot.alpha, cumForestPlot.type);
  cumForestPlot.args.results = cumResults;
  cumForestPlot.page = 0;
  cumFunnelPlot.studies = sorted;
  cumFunnelPlot.results = cumResults;
  const slider = document.getElementById("cumulativeFunnelStep");
  if (slider) { slider.max = cumResults.length - 1; slider.value = cumResults.length - 1; }
  _updateCumFunnelLabel(cumResults.length - 1);
  const { totalPages } = redrawCumForest();
  renderCumulativeForestNav(totalPages);
  drawCumulativeFunnel(sorted, cumResults, cumFunnelPlot.profile, cumResults.length - 1, { theme: appState.plotTheme });
  if (appState.reportArgs?.cumForestOptions) {
    appState.reportArgs = { ...appState.reportArgs,
      cumForestOptions: { ...appState.reportArgs.cumForestOptions, results: cumResults, order, currentPage: 0 } };
  }
  _renderGLMMNotes();
  return true;
}
document.getElementById("cumulativeFunnelStep").addEventListener("input", e => {
  if (!cumFunnelPlot.studies) return;
  const step = +e.target.value;
  _updateCumFunnelLabel(step);
  drawCumulativeFunnel(cumFunnelPlot.studies, cumFunnelPlot.results, cumFunnelPlot.profile, step, { theme: appState.plotTheme });
});
document.getElementById("caterpillarPageSize").addEventListener("change", () => {
  if (!caterpillarPlot.args) return;
  caterpillarPlot.page = 0;
  const raw = document.getElementById("caterpillarPageSize").value;
  caterpillarPlot.args.pageSize = raw === "all" ? Infinity : +raw;
  const { totalPages } = redrawCaterpillar();
  renderCaterpillarNav(totalPages);
  if (appState.reportArgs?.caterpillarOptions) {
    appState.reportArgs = { ...appState.reportArgs, caterpillarOptions: { ...appState.reportArgs.caterpillarOptions, pageSize: caterpillarPlot.args.pageSize, currentPage: 0 } };
  }
});

document.getElementById("blupPageSize").addEventListener("change", () => {
  if (!blupPlot.result) return;
  blupPlot.page = 0;
  const raw = document.getElementById("blupPageSize").value;
  blupPlot.pageSize = raw === "all" ? Infinity : +raw;
  const { totalPages } = drawBlupPlot(blupPlot.result, blupPlot.profile, { pageSize: blupPlot.pageSize, page: 0, theme: appState.plotTheme });
  renderBlupNav(totalPages);
});

document.getElementById("cumulativeForestPageSize").addEventListener("change", () => {
  if (!cumForestPlot.args) return;
  cumForestPlot.page = 0;
  const raw = document.getElementById("cumulativeForestPageSize").value;
  cumForestPlot.args.pageSize = raw === "all" ? Infinity : +raw;
  const { totalPages } = redrawCumForest();
  renderCumulativeForestNav(totalPages);
  if (appState.reportArgs?.cumForestOptions) {
    appState.reportArgs = { ...appState.reportArgs, cumForestOptions: { ...appState.reportArgs.cumForestOptions, pageSize: cumForestPlot.args.pageSize, currentPage: 0 } };
  }
});

document.getElementById("robPageSize").addEventListener("change", () => {
  if (!robOfRun) return;
  robOfRun.pageSize = _robPageSize();
  robOfRun.page = 0;
  renderRobNav(_drawRoBTrafficLightPage(0).totalPages);
});

document.getElementById("forestPageSize").addEventListener("change", () => {
  if (!forestPlot.args) return;
  forestPlot.page = 0;
  const rawPageSize = document.getElementById("forestPageSize").value;
  const pageSize    = rawPageSize === "all" ? Infinity : +rawPageSize;
  forestPlot.args.options = { ...forestPlot.args.options, pageSize, theme: appState.plotTheme };
  if (appState.reportArgs) {
    appState.reportArgs = { ...appState.reportArgs, forestOptions: { ...appState.reportArgs.forestOptions, pageSize, currentPage: 0 } };
  }
  const { totalPages } = drawForest(
    forestPlot.args.studies, forestPlot.args.m,
    { ...forestPlot.args.options, page: forestPlot.page }
  );
  renderForestNav(totalPages);
});

// ---------------- KEYBOARD SHORTCUTS ----------------
// Ctrl/Cmd+Enter       — run analysis, switch to results
// Ctrl/Cmd+Shift+C     — clear all study rows
// Escape               — close help popover
// ← / → (results view) — paginate forest plot, unless the focus is on a point of a plot or on a box that scrolls sideways
document.addEventListener("keydown", e => {
  const tag = (document.activeElement?.tagName ?? "").toUpperCase();
  const inEditable = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
    || document.activeElement?.isContentEditable;

  // While the window for a median, SE or CI is open, no shortcut acts on the page behind it
  if (isConvertOpen()) {
    if ((e.ctrlKey || e.metaKey) && (e.key === "Enter" || (e.shiftKey && e.key.toLowerCase() === "c"))) e.preventDefault();
    return;
  }

  // Ctrl/Cmd+Enter — run and show results
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === "Enter") {
    e.preventDefault();
    runAndShow();
    return;
  }

  // Ctrl/Cmd+Shift+C — clear all study rows of the table that is shown
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "C" || e.key === "c")) {
    e.preventDefault();
    if (_analysisRunning) return;
    undoable("Table cleared", () => {            // also ends a pending deletion, whose timer must not touch the new table
      modeActions().clearTable();
      _hideCsvWarning();
      clearResults();
      scheduleSave();
    });
    return;
  }

  // ← / → — paginate forest plot (results view only, not in text inputs, and not if the keys were used: on a point of a
  // plot they go to the next point). ↑ / ↓ are left to scroll the page.
  if (inEditable || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (_outputSection.style.display === "none") return;
  const box = document.activeElement;                    // a box that scrolls sideways (ui-scroll.js) keeps them, also at its end
  if (box?.matches("[data-scrollbox]") && box.scrollWidth - box.clientWidth > 1) return;

  // Of the plot that is shown: the results stay when the mode changes, and those of an earlier run in another mode are only hidden
  const btn = appState.reportArgs && document.getElementById(modeActions(appState.reportArgs.mode).pageKeys[e.key]);
  if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
});

// ---------------- JUMP PILL ----------------
// Compact floating nav (bottom-right) that lists visible results panels.
// Appears when the user scrolls the results view; auto-hides after 3 s.

const _jumpPill  = document.getElementById("jumpPill");
const _appLayout = document.getElementById("appLayout");
let   _jumpHideTimer = null;

function _buildJumpPill() {
  if (!_jumpPill) return;
  _jumpPill.innerHTML = "";
  const panels = document.querySelectorAll(".results-section");
  let count = 0;
  panels.forEach(panel => {
    if (panel.style.display === "none") return;
    const summary = panel.querySelector("summary");
    if (!summary) return;
    // Read label text (exclude the .panel-run-at badge and the ::after chevron)
    let label = "";
    summary.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) label += node.textContent;
      else if (node.nodeName !== "SPAN") label += node.textContent;  // skip badge
    });
    label = label.trim() || summary.textContent.trim();
    const btn = document.createElement("button");
    btn.className = "jump-pill-btn";
    btn.textContent = label;
    btn.title = label;
    btn.addEventListener("click", () => {
      panel.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
      summary.focus({ preventScroll: true });             // the pill goes away, and Tab goes on from the section
      _hidePillSoon(200);   // short delay so user sees the pill react
    });
    _jumpPill.appendChild(btn);
    count++;
  });
  if (count === 0) {
    _jumpPill.hidden = true;
  } else {
    _jumpPill.hidden = false;
    _jumpPill.classList.remove("visible");  // start hidden until scroll
  }
}

function _showPill() {
  if (!_jumpPill || _jumpPill.hidden) return;
  if (_outputSection.style.display === "none") return;
  _jumpPill.classList.add("visible");
  clearTimeout(_jumpHideTimer);
  _jumpHideTimer = setTimeout(_hidePill, 3000);
}

function _hidePill() {
  _jumpPill?.classList.remove("visible");
}

function _hidePillSoon(delay = 800) {
  clearTimeout(_jumpHideTimer);
  _jumpHideTimer = setTimeout(_hidePill, delay);
}

// Highlight the button for the panel nearest the top of the viewport
function _updateJumpActive() {
  if (!_jumpPill || !_jumpPill.classList.contains("visible")) return;
  const panels = [...document.querySelectorAll(".results-section")]
    .filter(p => p.style.display !== "none");
  const layoutTop = _appLayout.getBoundingClientRect().top;
  let bestIdx = 0, bestDist = Infinity;
  panels.forEach((p, i) => {
    const rect = p.getBoundingClientRect();
    const dist = Math.abs(rect.top - layoutTop);
    if (dist < bestDist) { bestDist = dist; bestIdx = i; }
  });
  const btns = _jumpPill.querySelectorAll(".jump-pill-btn");
  btns.forEach((b, i) => {
    b.classList.toggle("jump-active", i === bestIdx);
    if (i === bestIdx) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  });
}

if (_appLayout) {
  _appLayout.addEventListener("scroll", () => {
    _showPill();
    _updateJumpActive();
  }, { passive: true });
}

// ---------------- DRAFT BANNER ----------------

function relativeTime(ts) {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function showDraftBanner(savedAt) {
  const banner = document.getElementById("draftBanner");
  const text   = document.getElementById("draftBannerText");
  text.textContent = "Draft restored" + (savedAt ? " · saved " + relativeTime(savedAt) : "");
  banner.style.display = "";
}

function hideDraftBanner() {
  const banner = document.getElementById("draftBanner"), had = banner.contains(document.activeElement);
  banner.style.display = "none";
  _resetDiscardBtn();
  if (had) focusFirst([document.getElementById("effectType"), document.getElementById("toggleInput")]);
}

document.getElementById("draftDismiss").addEventListener("click", hideDraftBanner);

// Two-step confirmation state for the destructive "Discard draft" button.
let _discardPending = false;

function _resetDiscardBtn() {
  const btn = document.getElementById("draftStartFresh");
  if (btn) btn.textContent = "Discard draft";
  _discardPending = false;
}

document.getElementById("draftStartFresh").addEventListener("click", () => {
  if (!_discardPending) {
    _discardPending = true;
    const btn = document.getElementById("draftStartFresh");
    btn.textContent = "Sure?";
    announce("Sure? Press again to discard the draft.");
    // Auto-cancel after 4 s if user doesn't confirm.
    setTimeout(_resetDiscardBtn, 4000);
    return;
  }
  _discardPending = false;

  resetControls([...MAIN_SETTINGS, ...ADVANCED_SETTINGS, ...MV_SETTINGS, "netMeasure", "netData", ...NETWORK_SETTINGS, "plotTheme"]);
  appState.plotTheme = "default";
  storeItem("fosma-plot-theme", null);
  document.getElementById("effectType").value = "SMD";   // as on the first visit

  // Sync dependent UI state.
  syncTrimFillState();
  syncMHOptions(document.getElementById("effectType").value);
  syncPLAvailability();
  syncSelControls();
  readTypedSettings();

  // Reset table and moderators.
  commitPendingDelete();
  clearDraft();
  clearModerators();
  refreshInteractionUI();
  robPlotState.domains = [];
  robPlotState.data    = Object.create(null);
  renderRoBDomainTags();
  renderRoBDataGrid();
  updateTableHeaders();
  const table = document.getElementById("inputTable");
  while (table.rows.length > 1) table.deleteRow(1);
  addRow();
  hideDraftBanner();
  clearMV();
  clearNetwork();
  _checkMvBadge();
  _checkAdvancedBadge();
  _hideCsvWarning();
  revalidateTable();
  clearResults();
  dropUndoOffer();
  _stored = JSON.stringify(_buildSession());    // nothing to save until something is typed
  _wrote = false;
});

// Draft restore is handled inside init() — see below.

// ---------------- FLASH BUTTON HELPER ----------------
// Briefly shows a working label, then a done label, then restores the original.
// workingLabel: shown immediately + button disabled (pass null to skip)
// doneLabel:    shown after the async work completes for durationMs
// Returns a resolve function the caller invokes when the work is done.
// Flash the convergence-failure toast for durationMs, then hide it.
// sources is an array of convergence.source strings (one per failed optimizer).
function showConvergenceToast(sources) {
  const el = document.getElementById("convergenceToast");
  if (!el || !sources.length) return;
  const list = sources.join(", ");
  el.textContent = `⚠ Optimizer did not converge: ${list}`;
  el.hidden = false;
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => { el.hidden = true; }, 5000);
}

function flashBtn(btn, workingLabel, doneLabel, durationMs = 1500) {
  const original = btn._label ??= btn.textContent;   // pressed again, the button still shows the last "Saved"
  clearTimeout(btn._flashTimer);
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  const had = document.activeElement === btn;       // a disabled button loses the focus
  if (workingLabel) {
    btn.disabled = true;
    btn.textContent = workingLabel;
  }
  promise.then(() => {
    btn.disabled = false;
    btn.textContent = doneLabel;
    announce(doneLabel.replace(" \u2713", ""));
    if (had) rescueFocus(btn);
    btn._flashTimer = setTimeout(() => { btn.textContent = original; }, durationMs);
  });
  return resolve;
}

// ---------------- REPORT EXPORT BUTTONS ----------------
// buildReport internally re-renders every forest page into a hidden element
// then restores the live view.  After it returns we re-render the live forest
// at the currently-viewed page and re-sync the nav, because buildReport has no
// access to renderForestNav.
// The cached arguments of the last run, with what the user changed in the plots since then.
function standardReportArgs() {
  const args  = appState.reportArgs;
  const paged = (options, page) => options ? { ...options, currentPage: page } : undefined;
  return {
    ...args,
    forestOptions:      paged(args.forestOptions, forestPlot.page),
    cumForestOptions:   paged(args.cumForestOptions, cumForestPlot.page),
    caterpillarOptions: paged(args.caterpillarOptions, caterpillarPlot.page),
    blupOptions:        blupPlot.result ? { result: blupPlot.result, pageSize: blupPlot.pageSize, currentPage: blupPlot.page } : undefined,
    robOptions:         robOfRun ? { studies: robOfRun.studies, domains: robOfRun.domains, data: robOfRun.data, pageSize: robOfRun.pageSize, currentPage: robOfRun.page } : undefined,
    gosh:      goshState.result ?? args.gosh,             // may have been computed after the run
    goshXAxis: document.getElementById("goshXAxis")?.value ?? args.goshXAxis ?? "I2",
    plotTheme: appState.plotTheme,
    apaFormat: true,
    funnelContours: funnelPlot.contours,                  // which reference the funnel needs
  };
}

// forPrint: in light colours, also when the app is dark
async function buildReportAndResync({ forPrint = false } = {}) {
  if (!appState.reportArgs) return null;
  return whileBusy(forPrint ? "Making the report for printing\u2026" : "Making the HTML report\u2026", () => _buildReport(forPrint));
}
// The results decide which report it is, not the current mode: they stay when the mode changes
async function _buildReport(forPrint) {
  flushDeferredDraws();
  return modeActions(appState.reportArgs.mode).reportHTML(forPrint ? withLightColours : fn => fn());
}

async function _mvReportHTML(build) {
  const { reportCSS, buildTableAPA, buildFigureAPA } = await getReport();
  const html = build(() => buildMVReportHTML(
    appState.reportArgs.mvRes,
    appState.reportArgs.mvRows ?? [],
    appState.reportArgs.mvAlpha ?? 0.05,
    { reportCSS, buildTableAPA, buildFigureAPA, rho: appState.reportArgs.mvRho, messages: appState.reportArgs.mvMessages },
  ));
  return { html, downloadHTML: mvDownloadHTML, openPrintPreview: mvOpenPrintPreview };
}

// The arguments of the last run, with the look and the page of the plots as they are now
const _networkReportArgs = () => ({ ...appState.reportArgs, plotTheme: appState.plotTheme, forestPage: { pageSize: networkState.pageSize, currentPage: networkState.page }, rankPage: { currentPage: networkState.rankPage } });

async function _networkReportHTML(build) {
  const { buildNetworkReport, downloadHTML, openPrintPreview } = await getReport();
  const html = build(() => buildNetworkReport(_networkReportArgs()));
  const name = "network-meta-analysis-report.html";
  return { html, downloadHTML: text => downloadHTML(text, name), openPrintPreview: text => openPrintPreview(text, name) };
}

function _networkReportWord({ buildNetworkDocx }) {
  return buildNetworkDocx({ ..._networkReportArgs(), exportScale: appState.exportScale });
}

async function _standardReportHTML(build) {
  const { buildReport, downloadHTML, openPrintPreview } = await getReport();

  const html = build(() => buildReport(standardReportArgs()));
  // Re-render the live forest at the current page and re-sync nav buttons.
  if (forestPlot.args) {
    const { totalPages } = drawForest(
      forestPlot.args.studies, forestPlot.args.m,
      { ...forestPlot.args.options, page: forestPlot.page }
    );
    renderForestNav(totalPages);
  }
  return { html, downloadHTML, openPrintPreview };
}

document.getElementById("exportReportHTML").addEventListener("click", async e => {
  const btn  = e.currentTarget;
  const done = flashBtn(btn, "Building\u2026", "Saved \u2713");
  try {
    const result = await buildReportAndResync();
    if (result) { result.downloadHTML(result.html); done(); }
    else { btn.disabled = false; btn.textContent = "Export HTML"; }
  } catch (err) {
    console.error("Export HTML failed:", err);
    btn.disabled = false;
    btn.textContent = "Export failed";
    setTimeout(() => { btn.textContent = "Export HTML"; }, 3000);
  }
});

document.getElementById("exportReportPDF").addEventListener("click", async e => {
  const btn  = e.currentTarget;
  try {
    const result = await buildReportAndResync({ forPrint: true });
    if (result) result.openPrintPreview(result.html);
  } catch (err) {
    console.error("Export PDF failed:", err);
    btn.disabled = false;
    btn.textContent = "Export failed";
    setTimeout(() => { btn.textContent = "Export PDF"; }, 3000);
  }
});

async function _buildWordReport() {
  flushDeferredDraws();
  const docx = await getDocx();
  return withLightColours(() => modeActions(appState.reportArgs.mode).reportWord(docx));
}

function _mvReportWord({ buildMVDocx }) {
  return buildMVDocx({
    res:         appState.reportArgs.mvRes,
    rows:        appState.reportArgs.mvRows ?? [],
    alpha:       appState.reportArgs.mvAlpha ?? 0.05,
    exportScale: appState.exportScale,
    forestSVGs:  mvForestSVGs(),
    rho:         appState.reportArgs.mvRho,
    messages:    appState.reportArgs.mvMessages,
  });
}

function _standardReportWord({ buildDocx }) {
  return buildDocx({ ...standardReportArgs(), exportScale: appState.exportScale });
}

document.getElementById("exportReportDOCX").addEventListener("click", async () => {
  if (!appState.reportArgs) return;
  const btn  = document.getElementById("exportReportDOCX");
  const done = flashBtn(btn, "Building\u2026", "Saved \u2713");
  try {
    const blob = await whileBusy("Making the Word report\u2026", _buildWordReport);
    downloadBlob(blob, "meta-analysis-report.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    done();
  } catch (e) {
    console.error("Export Word failed:", e);
    btn.disabled = false;
    btn.textContent = "Export failed";
    setTimeout(() => { btn.textContent = "Export Word"; }, 3000);
  }
});

// Delegated listener for custom contrast Test button (injected into results panel).
document.addEventListener("click", e => {
  const btn = e.target.closest(".contrast-test-btn");
  if (!btn) return;
  const section = btn.closest(".ls-contrast-section") ?? btn.closest(".contrast-section");
  if (!section) return;
  const isLs = section.classList.contains("ls-contrast-section");
  const inputs = [...section.querySelectorAll(".contrast-weight")];
  const weights = inputs.map(readNumber);
  weights.forEach((w, i) => showFieldProblem(inputs[i], w.problem));
  const L = weights.map(w => w.value);
  const unusable = weights.some(w => w.problem) ? "No result: see the weights marked above."
    : L.every(v => v === 0) ? "Give at least one term a weight other than 0." : "";
  if (unusable) {
    section.querySelector(".contrast-result").innerHTML = `<div class="reg-note reg-warn" style="margin-top:6px">⚠ ${unusable}</div>`;
    return;
  }
  if (isLs) {
    if (!appState.results.ls) return;
    const regLike = { beta: appState.results.ls.beta, vcov: appState.results.ls.vcov_beta, crit: appState.results.ls.crit, dist: appState.results.ls.dist, QEdf: appState.results.ls.QEdf };   // vcov_beta includes s²
    section.querySelector(".contrast-result").innerHTML = formatContrastResult(testContrast(regLike, L), regLike, appState.results.alpha);
  } else {
    if (!appState.results.reg) return;
    section.querySelector(".contrast-result").innerHTML = formatContrastResult(testContrast(appState.results.reg, L), appState.results.reg, appState.results.alpha);
  }
});

// A contrast result belongs to the weights it was tested with
document.addEventListener("input", e => {
  if (!e.target.classList?.contains("contrast-weight")) return;
  (e.target.closest(".ls-contrast-section") ?? e.target.closest(".contrast-section")).querySelector(".contrast-result").innerHTML = "";
  if (!readNumber(e.target).problem) showFieldProblem(e.target, "");
});

// Delegated listener for vcov CSV download button (injected into regression panel).
document.addEventListener("click", e => {
  const btn = e.target.closest(".vcov-download-btn");
  if (!btn) return;
  const which = btn.dataset.which;
  let vcov, colNames, filename;
  if (which === "loc") {
    if (!appState.results.ls?.vcov_beta) return;
    vcov = appState.results.ls.vcov_beta; colNames = appState.results.ls.locColNames; filename = "vcov_beta.csv";
  } else if (which === "scale") {
    if (!appState.results.ls?.vcov_gamma) return;
    vcov = appState.results.ls.vcov_gamma; colNames = appState.results.ls.scaleColNames; filename = "vcov_gamma.csv";
  } else {
    if (!appState.results.reg?.vcov || !appState.results.reg?.colNames) return;
    const { s2 = 1 } = appState.results.reg;     // Knapp-Hartung factor
    vcov = appState.results.reg.vcov.map(row => row.map(v => v * s2)); colNames = appState.results.reg.colNames; filename = "vcov.csv";
  }
  const headers = ["", ...colNames];
  const rows = vcov.map((row, i) => [colNames[i], ...row.map(v => isFinite(v) ? String(+v.toPrecision(10)) : "NA")]);
  downloadBlob(serializeCSV(headers, rows), filename, "text/csv;charset=utf-8;");
});

// Single delegated listener covers all static plot-export buttons and any
// bubble-plot buttons injected dynamically during runAnalysis.
document.addEventListener("click", e => {
  const btn = e.target.closest(".export-btn");
  if (!btn) return;
  const svgEl = document.getElementById(btn.dataset.target);
  if (!svgEl) return;
  const name = btn.dataset.target;
  if      (btn.dataset.format === "svg")  exportSVG(svgEl,  name + ".svg");
  else if (btn.dataset.format === "png")  exportPNG(svgEl,  name + ".png",  appState.exportScale);
  else if (btn.dataset.format === "tiff") exportTIFF(svgEl, name + ".tif",  appState.exportScale);
});

// ---------------- EFFECT TYPE HANDLER ----------------
document.getElementById("effectType").addEventListener("change", () => {
  const type = document.getElementById("effectType").value;
  commitPendingDelete();   // else Undo would bring back a row of the old columns
  // With ?tests in the address, the example data of the new type. Otherwise the rows stay, with what was typed
  if (USE_EXAMPLES) { updateTableHeaders(); populateExampleData(type); }
  else changeTableType(type);
  syncMHOptions(type);

  _hideCsvWarning();
  renderRoBDataGrid();
  revalidateTable();
  markStale();
});

document.getElementById("tauMethod").addEventListener("change", () => {
  const type = document.getElementById("effectType").value;
  syncMHOptions(type);
  markStale();
});
document.getElementById("ciMethod").addEventListener("change", () => {
  const ciSel  = document.getElementById("ciMethod");
  const tauSel = document.getElementById("tauMethod");
  showSettingsNote([]);
  // If PL is chosen but τ² is not likelihood-based, switch τ² to REML, and say so
  if (ciSel.value === "PL" && !["REML", "ML", "GLMM"].includes(tauSel.value)) {
    showSettingsNote([`Profile likelihood needs ML, REML or a GLMM, so the τ² method is now REML instead of ${tauSel.value}.`]);
    tauSel.value = "REML";
    syncMHOptions(document.getElementById("effectType").value, true);   // REML may allow what MH or Peto did not
  }
  syncPLAvailability();
  markStale();
});
// A menu or a checkbox marks the results as out of date on "change", a field that is typed in only on "input": its "change"
// comes when it loses the focus, and after Ctrl+Enter that is after the run, which has used the value already
document.getElementById("mccMethod").addEventListener("change", markStale);
["fsnTrivial", "selCuts", "selWeights"].forEach(id => document.getElementById(id).addEventListener("input", markStale));
// ---------------- BAYESIAN PRESETS ----------------
const BAYES_PRESETS = {
  default:   { mu0: 0,   sigmaMu: 1,    sigmaTau: 0.5  },
  weakly:    { mu0: 0,   sigmaMu: 2,    sigmaTau: 1.0  },
  sceptical: { mu0: 0,   sigmaMu: 0.5,  sigmaTau: 0.25 },
};

function syncBayesPreset() {
  const [mu0, smu, stau] = ["bayesMu0", "bayesSigmaMu", "bayesSigmaTau"].map(id => parseNumber(document.getElementById(id).value).value);
  const match = Object.entries(BAYES_PRESETS).find(([, p]) =>
    p.mu0 === mu0 && p.sigmaMu === smu && p.sigmaTau === stau
  );
  document.getElementById("bayesPreset").value = match ? match[0] : "custom";
}

document.getElementById("bayesPreset").addEventListener("change", () => {
  const preset = BAYES_PRESETS[document.getElementById("bayesPreset").value];
  if (!preset) return; // "custom" — leave inputs alone
  document.getElementById("bayesMu0").value      = preset.mu0;
  document.getElementById("bayesSigmaMu").value  = preset.sigmaMu;
  document.getElementById("bayesSigmaTau").value = preset.sigmaTau;
  readTypedSettings();   // takes away the reasons shown at the fields
  markStale();
  _checkAdvancedBadge();
});

document.getElementById("bayesMu0").addEventListener("input", () => { syncBayesPreset(); markStale(); });
document.getElementById("bayesSigmaMu").addEventListener("input", () => { syncBayesPreset(); markStale(); });
document.getElementById("bayesSigmaTau").addEventListener("input", () => { syncBayesPreset(); markStale(); });

const trimFillCheckbox = document.getElementById("useTrimFill");
const adjustedCheckbox = document.getElementById("useTFAdjusted");
const tfEstimatorSelect = document.getElementById("tfEstimator");

function syncTrimFillState() {
  const enabled = trimFillCheckbox.checked;
  tfEstimatorSelect.disabled = !enabled;
  adjustedCheckbox.disabled  = !enabled;
  const tfLbl  = tfEstimatorSelect.closest("label");
  const adjLbl = adjustedCheckbox.closest("label");
  if (enabled) {
    tfLbl?.removeAttribute("aria-disabled");
    adjLbl?.removeAttribute("aria-disabled");
  } else {
    tfLbl?.setAttribute("aria-disabled", "true");
    adjLbl?.setAttribute("aria-disabled", "true");
  }
}

syncTrimFillState();
trimFillCheckbox.addEventListener("change", () => {
  if (!trimFillCheckbox.checked) adjustedCheckbox.checked = false;
  syncTrimFillState();
  markStale();
});
adjustedCheckbox.addEventListener("change", markStale);
document.getElementById("tfEstimator").addEventListener("change", markStale);

// ---------------- SELECTION MODEL CONTROLS ----------------
function syncSelControls() {
  const val = id => document.getElementById(id).value;
  const isSensitivity = val("selMode") === "sensitivity";
  const isCustom      = isSensitivity && val("selPreset") === "custom";
  const isStepMLE     = !isSensitivity && val("selWeightFn") === "stepfun";
  const preset        = isSensitivity && !isCustom ? SELECTION_PRESETS[val("selPreset")] : null;
  const sides         = preset ? preset.sides : Number(val("selSides"));

  const show = (id, on) => setVisible(document.getElementById(id), on);
  show("selWeightFnRow",  !isSensitivity);
  show("selPresetRow",    isSensitivity);
  show("selSidesRow",     !preset);
  show("selDirectionRow", sides === 1);
  show("selCutsRow",      isCustom || isStepMLE);
  show("selWeightsRow",   isCustom);
}

document.getElementById("selMode").addEventListener("change", () => { syncSelControls(); markStale(); });
document.getElementById("selPreset").addEventListener("change", () => { syncSelControls(); markStale(); });
document.getElementById("selWeightFn").addEventListener("change", () => { syncSelControls(); markStale(); });
document.getElementById("selSides").addEventListener("change", () => { syncSelControls(); markStale(); });
document.getElementById("selDirection").addEventListener("change", markStale);
syncSelControls();

// ---------------- TYPED SETTINGS ----------------
// A value that cannot be used stays in its field, with the reason below it: see ui-settings.js
const TYPED_NUMBERS = ["fsnTrivial", "bayesMu0", "bayesSigmaMu", "bayesSigmaTau", "mvRho"];
const TYPED_SETTINGS = [...TYPED_NUMBERS, "selCuts", "selWeights"];

// The typed settings as they are used, and for each field why it cannot be used ("" if it can). Also shows the reasons.
function readTypedSettings() {
  const el = id => document.getElementById(id);
  const numbers = Object.fromEntries(TYPED_NUMBERS.map(id => [id, readNumber(el(id))]));
  const lists = parseSelectionLists({ mode: el("selMode").value, preset: el("selPreset").value, weightFn: el("selWeightFn").value,
    cutsText: el("selCuts").value, weightsText: el("selWeights").value });
  const problems = { ...Object.fromEntries(TYPED_NUMBERS.map(id => [id, numbers[id].problem])), ...lists.problems };
  Object.entries(problems).forEach(([id, problem]) => showFieldProblem(el(id), problem));
  return { numbers, problems, cuts: lists.cuts, weights: lists.weights };
}

// Checked when a field is left, or when the mode changes which fields are used. While typing, a reason is only taken away.
document.addEventListener("change", e => {
  if ([...TYPED_SETTINGS, "selMode", "selPreset", "selWeightFn"].includes(e.target.id)) readTypedSettings();
});
document.addEventListener("input", e => {
  if (TYPED_NUMBERS.includes(e.target.id) && !readNumber(e.target).problem) showFieldProblem(e.target, "");
  if (e.target.id === "selCuts" || e.target.id === "selWeights") showFieldProblem(e.target, "");
});

// ---------------- ADVANCED SETTINGS: BADGE + RESET ----------------

// Delegated listeners so the badge updates whenever any advanced control changes.
document.getElementById("advancedSettings").addEventListener("change", _checkAdvancedBadge);
document.getElementById("advancedSettings").addEventListener("input",  _checkAdvancedBadge);
_checkAdvancedBadge();

const MAIN_SETTINGS     = ["tauMethod", "ciMethod"];
const ADVANCED_SETTINGS = ["ciLevel", "mccMethod", "cumulativeOrder", "tfEstimator", "useTrimFill", "useTFAdjusted",
  "selMode", "selPreset", "selSides", "selWeightFn", "selDirection", "selCuts", "selWeights",
  "bayesPreset", "bayesMu0", "bayesSigmaMu", "bayesSigmaTau", "clusterCorrection", "rveWeighting", "rveRho", "threeLevelMethod", "fsnTrivial"];
const MV_SETTINGS       = ["mvStruct", "mvMethod", "mvCiMethod", "mvSlopes", "mvRho"];   // and ciLevel, which all modes use
const NETWORK_SETTINGS  = ["netMethod", "netCiMethod", "netReference", "netDirection", "netFunnelComparisons"];      // also ciLevel; and netMeasure and netData, on which the table depends, like effectType

// The confidence level has a menu in each mode. The analyses, sessions and reports read #ciLevel, so the others must always show the same.
// Called after every change of one; `from` is the one that was changed
const CI_LEVELS = ["ciLevel", "mvCiLevel", "netCiLevel"];
function _syncCiLevel(from = "ciLevel") {
  const { value } = document.getElementById(from);
  for (const id of CI_LEVELS) document.getElementById(id).value = value;
  _checkAdvancedBadge();
  _checkMvBadge();
  _checkNetworkBadge();
}
CI_LEVELS.forEach(id => document.getElementById(id).addEventListener("change", () => { _syncCiLevel(id); markStale(); }));

// Back to the defaults in index.html
function resetControls(ids) {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el.type === "checkbox")       el.checked = el.defaultChecked;
    else if (el.tagName === "SELECT") el.selectedIndex = Math.max(0, [...el.options].findIndex(o => o.defaultSelected));
    else                              el.value = el.defaultValue;
  }
  _syncCiLevel();
  // These two update their hints and the shown value on their events
  document.getElementById("rveWeighting").dispatchEvent(new Event("change"));
  document.getElementById("rveRho").dispatchEvent(new Event("input"));
}

function resetAdvancedSettings() {
  resetControls(ADVANCED_SETTINGS);
  syncTrimFillState();
  syncSelControls();
  readTypedSettings();
  markStale();
  _checkAdvancedBadge();
}

document.getElementById("resetAdvanced").addEventListener("click", resetAdvancedSettings);

function _checkMvBadge() {
  const selDiffers = id => {
    const el = document.getElementById(id); if (!el) return false;
    const def = [...el.options].findIndex(o => o.defaultSelected);
    return el.selectedIndex !== (def >= 0 ? def : 0);
  };
  const valDiffers = id => { const el = document.getElementById(id); return el && el.value !== el.defaultValue; };

  const custom = selDiffers("mvSlopes") || valDiffers("mvRho") || selDiffers("mvCiLevel");

  const badge = document.getElementById("mvBadge");
  if (badge) badge.style.display = custom ? "" : "none";
  document.getElementById("mvSettings")?.classList.toggle("settings-modified", custom);
}

document.getElementById("mvSlopes").addEventListener("change", () => { _checkMvBadge(); markStale(); });
document.getElementById("mvRho").addEventListener("input",     () => { _checkMvBadge(); markStale(); });
_checkMvBadge();

// Strip selects: mark stale + save on change (mirrors Standard effectType/tauMethod behavior)
document.getElementById("mvStruct").addEventListener("change",    () => { scheduleSave(); markStale(); });
document.getElementById("mvMethod").addEventListener("change",    () => { scheduleSave(); markStale(); });
document.getElementById("mvCiMethod").addEventListener("change",  () => { scheduleSave(); markStale(); });

function resetMvSettings() {
  resetControls([...MV_SETTINGS, "ciLevel"]);
  readTypedSettings();
  markStale();
  _checkMvBadge();
  _checkAdvancedBadge();
}

document.getElementById("resetMv").addEventListener("click", resetMvSettings);

// The badge is for what is behind the Settings button of Network mode; its other settings are in sight
function _checkNetworkBadge() {
  const custom = document.getElementById("netCiLevel").value !== "95";
  document.getElementById("netBadge").style.display = custom ? "" : "none";
  document.getElementById("netSettings").classList.toggle("settings-modified", custom);
}

// The measure and the kind of data stay, as the effect type does
document.getElementById("resetNetwork").addEventListener("click", () => {
  resetControls([...NETWORK_SETTINGS, "ciLevel"]);
  updateNetworkFunnel();                                    // its menu acts at once, without a run
  updateNetworkWarnings();
  markStale();
});

// ---------------- RVE ρ SLIDER + WEIGHTING SELECT ----------------
{
  const rveRhoSlider    = document.getElementById("rveRho");
  const rveRhoDisplay   = document.getElementById("rveRhoDisplay");
  const rveWeightingEl  = document.getElementById("rveWeighting");
  const rveRhoRow       = document.getElementById("rveRhoRow");
  const rveRhoHint      = document.getElementById("rveRhoHint");
  const rveHierHint     = document.getElementById("rveHierHint");

  const syncRhoDisplay = () => {
    rveRhoDisplay.textContent = fmt(rveRhoSlider.value, 2);
  };
  const syncWeighting = () => {
    const isHier = rveWeightingEl?.value === "hier";
    if (rveRhoRow)   rveRhoRow.style.display   = isHier ? "none" : "";
    if (rveRhoHint)  rveRhoHint.style.display  = isHier ? "none" : "";
    if (rveHierHint) rveHierHint.style.display = isHier ? ""     : "none";
  };

  syncRhoDisplay();
  syncWeighting();
  rveRhoSlider.addEventListener("input", () => { syncRhoDisplay(); markStale(); });
  rveWeightingEl?.addEventListener("change", () => { syncWeighting(); markStale(); });
  document.getElementById("threeLevelMethod")?.addEventListener("change", markStale);
  document.getElementById("clusterCorrection").addEventListener("change", markStale);
}

// ---------------- GOSH ----------------
document.getElementById("goshRun").addEventListener("click", runGosh);

// ---------------- PERMUTATION TEST ----------------
document.getElementById("permRunBtn").addEventListener("click", _startPermTest);
document.getElementById("permCancelBtn").addEventListener("click", () => {
  if (permState.worker) { permState.worker.terminate(); permState.worker = null; }
  const elProgress = document.getElementById("permProgress");
  const elRun      = document.getElementById("permRunBtn");
  const elCancel   = document.getElementById("permCancelBtn");
  if (elProgress) elProgress.style.display = "none";
  if (elRun)    elRun.style.display = "";
  if (elCancel) elCancel.style.display = "none";
  passFocus(elCancel, elRun);
  announce("Permutation test cancelled.");
});

// ---------------- PROFILE LIKELIHOOD SCALE TOGGLE ----------------
document.getElementById("goshXAxis").addEventListener("change", e => {
  if (goshState.result) drawGoshPlot(goshState.result, goshState.profile, { xAxis: e.target.value, theme: appState.plotTheme });
});
document.getElementById("profileLikScale").addEventListener("change", () => {
  if (appState.reportArgs?.profileLik) {
    const xScale = document.getElementById("profileLikScale").value;
    drawProfileLikTau2(appState.reportArgs.profileLik, { xScale, theme: appState.plotTheme });
    appState.reportArgs.profileLikXScale = xScale;
  }
});

// ---------------- SESSION SAVE ----------------

function saveSession() {
  const session = _buildSession();
  downloadBlob(serializeSession(session), "session.json", "application/json;charset=utf-8;");
  _filed = JSON.stringify(session);
}

// ---------------- SESSION APPLY ----------------
// Shared logic for applying a parsed session object to the UI.
// Used by both loadSession() (file load) and draft restore (on-load autosave).
// Returns { profile, savedStudies } so callers can inspect missing columns etc.

function applySession(session) {
  const { settings = {}, moderators: savedMods = [], scaleModerators: savedScaleMods = [], interactions: savedInteractions = [], studies: savedStudies = [], rob = {} } = session;

  // Its timer could remove the risk-of-bias ratings of a study in this session
  commitPendingDelete();

  // Apply settings. Those that the session lacks (older versions) get their default, not the value of the previous data.
  // So does a choice that is not one of the choices here, and a value of the wrong kind: these are listed in `unusable`.
  // A typed value is taken as it was typed, also if it cannot be used; the field then says why.
  resetControls([...MAIN_SETTINGS, ...ADVANCED_SETTINGS, ...MV_SETTINGS, "netMeasure", "netData", ...NETWORK_SETTINGS]);
  const s = settings;
  const unusable = [];
  let otherData = "";
  const el = id => document.getElementById(id);
  const isText = v => typeof v === "string" || (typeof v === "number" && isFinite(v));
  const choose = (id, value, label) => {
    if (value === undefined) return;
    if (isText(value) && [...el(id).options].some(o => o.value === String(value))) el(id).value = value;
    else unusable.push(label);
  };
  const takeText = (id, value, label) => {
    if (value === undefined) return;
    if (isText(value)) el(id).value = value;
    else unusable.push(label);
  };
  const check = (id, value, label) => {
    if (value === undefined) return;
    if (typeof value === "boolean") el(id).checked = value;
    else unusable.push(label);
  };

  el("effectType").value = "SMD";
  choose("effectType",      s.effectType,      "effect type");
  choose("tauMethod",       s.tauMethod,       "τ² method");
  choose("ciMethod",        s.ciMethod,        "CI method");
  choose("ciLevel",         s.ciLevel,         "confidence level");
  _syncCiLevel();
  choose("cumulativeOrder", s.cumulativeOrder, "cumulative order");
  check("useTrimFill",      s.useTrimFill,     "trim and fill");
  choose("tfEstimator",     s.tfEstimator,     "trim-and-fill estimator");
  check("useTFAdjusted",    s.useTFAdjusted,   "adjusted estimate");

  // Bayesian priors
  takeText("bayesMu0",      s.bayesMu0,      "prior mean μ₀");
  takeText("bayesSigmaMu",  s.bayesSigmaMu,  "prior SD of μ");
  takeText("bayesSigmaTau", s.bayesSigmaTau, "prior SD of τ");

  // Selection model
  choose("selMode",      s.selMode,      "selection model mode");
  choose("selPreset",    s.selPreset,    "selection model preset");
  choose("selSides",     s.selSides,     "selection model sides");
  choose("selWeightFn",  s.selWeightFn,  "selection model weight function");
  choose("selDirection", s.selDirection, "selection model direction");
  takeText("selCuts",       s.selCuts,      "p-value cutpoints");
  takeText("selWeights",    s.selWeights,   "selection weights");
  syncSelControls();

  // Display / reporting settings
  choose("mccMethod",        s.mccMethod,        "multiple comparison correction");
  choose("clusterCorrection", s.clusterCorrection, "correction of the cluster-robust SEs");
  choose("rveWeighting",     s.rveMode,          "RVE weighting");
  el("rveWeighting").dispatchEvent(new Event("change"));
  choose("threeLevelMethod", s.threeLevelMethod, "three-level estimation");
  if (s.rveRho !== undefined) {
    // The slider would move a value that it does not have to the nearest one it has
    if (isText(s.rveRho)) el("rveRho").value = s.rveRho;
    if (!isText(s.rveRho) || Number(el("rveRho").value) !== Number(s.rveRho)) {
      el("rveRho").value = el("rveRho").defaultValue;
      unusable.push("RVE ρ");
    }
    el("rveRho").dispatchEvent(new Event("input"));
  }
  takeText("fsnTrivial",    s.fsnTrivial,   "Orwin threshold");

  // Rebuild moderators (this also removes the scale moderators)
  const addSaved = (saved, add) => saved.forEach(m => {
    if (!m?.name || (m.type !== "continuous" && m.type !== "categorical")) { unusable.push(`moderator “${m?.name ?? ""}”`); return; }
    const transform = m.transform || "linear";
    const known = [...el("modType").options].some(o => o.value === transform);
    if (!known) unusable.push(`form of moderator “${m.name}”`);
    add(String(m.name), m.type, known ? transform : "linear");
  });
  clearModerators();
  addSaved(savedMods, doAddModerator);
  addSaved(savedScaleMods, doAddScaleModerator);

  // Rebuild interaction terms (after moderators are restored)
  clearInteractions();
  savedInteractions.forEach(ix => {
    if (ix?.termA && ix.termB && ix.termA !== ix.termB) doAddInteraction(ix.termA, ix.termB);
  });
  refreshInteractionUI();

  // Rebuild table
  const type    = document.getElementById("effectType").value;
  const profile = effectProfiles[type];
  updateTableHeaders();
  const table = document.getElementById("inputTable");
  while (table.rows.length > 1) table.deleteRow(1);

  // A moderator may be named "constructor" or "__proto__": only the row's own values count
  const own = (values, name) => values && Object.hasOwn(values, name) ? values[name] : undefined;
  savedStudies.forEach(row => {
    const v = [];
    v.push(row.study ?? "");
    profile.inputs.forEach(col => v.push(row.inputs?.[col] ?? ""));
    v.push(row.group ?? "");
    v.push(row.cluster ?? "");
    modColumns().forEach(m => v.push(own(row.moderators, m.name) ?? ""));
    const tr = addRow(v);
    setKept(tr, row.kept);
    setSummary(tr, row.summary);
  });
  if (!savedStudies.length) addRow();   // a table without a row has nowhere to type

  // Restore risk-of-bias state
  robPlotState.domains = Array.isArray(rob.domains) ? [...rob.domains] : [];
  robPlotState.data    = _copyRatings(rob.data);
  // A rating that the grid does not offer would show a blank menu, and still be plotted
  Object.values(robPlotState.data).forEach(ratings => Object.keys(ratings).forEach(domain => {
    if (ROB_RATINGS.includes(ratings[domain])) return;
    delete ratings[domain];
    if (!unusable.includes("risk-of-bias ratings")) unusable.push("risk-of-bias ratings");
  }));
  renderRoBDomainTags();
  renderRoBDataGrid();

  // Restore the mode, and the data of the other modes
  const mode = sessionMode(session), { mv, network } = session;
  if (!isMode(mode)) unusable.push("analysis mode");
  clearMV();
  clearNetwork();
  _applyMode(isMode(mode) ? mode : "standard");
  if (mv) {
    choose("mvStruct",   mv.struct,   "multivariate Ψ structure");
    choose("mvMethod",   mv.method,   "multivariate method");
    choose("mvCiMethod", mv.ciMethod, "multivariate CI method");
    choose("mvSlopes",   mv.slopes,   "multivariate slopes");
    takeText("mvRho",       mv.rho,      "within-study correlation ρ");
    if (Array.isArray(mv.moderators)) mv.moderators.forEach(n => { if (n) mvModerators.push(n); });
    renderMVModTags();
    rebuildMVTableHeaders();
    document.getElementById("mvTableBody").innerHTML = "";
    if (Array.isArray(mv.rows)) {
      mv.rows.forEach(r => {
        const tr = addMVRow();
        if (r.study_id   !== undefined) tr.querySelector(".mv-study-id").value   = r.study_id;
        if (r.outcome_id !== undefined) tr.querySelector(".mv-outcome-id").value = r.outcome_id;
        if (r.yi         !== undefined) tr.querySelector(".mv-yi").value = r.yi;
        if (r.vi         !== undefined) tr.querySelector(".mv-vi").value = r.vi;
        mvModerators.forEach((name, i) => {
          const inputs = tr.querySelectorAll(".mv-mod-cell");
          const value = own(typeof r.mods === "object" ? r.mods : r, name);   // up to version 1.3.1 they were next to yi and vi
          if (inputs[i] && value !== undefined) inputs[i].value = value;
        });
      });
    }
    if (!document.getElementById("mvTableBody").children.length) addMVRow();
    updateMVValidationWarnings();
  }
  if (network) {
    choose("netMeasure",   network.measure,   "network measure");
    choose("netMethod",    network.method,    "network τ² method");
    choose("netCiMethod",  network.ciMethod,  "network CI method");
    choose("netDirection", network.direction, "network direction (which values are better)");
    choose("netData",      network.data,      "network data");
    choose("netFunnelComparisons", network.funnelComparisons, "comparisons of the funnel plot");
    otherData = fillNetwork({ arms: network.rows, effects: network.effects });      // study arms with a measure that only reported effects have
    if (isText(network.reference)) setNetworkReference(String(network.reference));       // also one that the table lacks: a message says so
    else if (network.reference !== undefined) unusable.push("network reference treatment");
  }

  syncTrimFillState();
  syncBayesPreset();
  syncRveVisibility();
  _checkAdvancedBadge();
  _checkMvBadge();
  readTypedSettings();
  const settingsProblem = [unusable.length && `The session has values that cannot be used, so the defaults apply instead: ${unusable.join(", ")}.`, otherData].filter(Boolean).join(" ");
  return { profile, savedStudies, settingsProblem };
}

// ---------------- SESSION LOAD ----------------

async function loadSession(file) {
  const warningDiv = document.getElementById("csvWarning");
  warningDiv.style.display = "none";

  // Dismiss any in-progress CSV import so the preview panel doesn't linger
  // over the freshly-loaded session data.
  cancelImport();

  let text;
  try { ({ text } = await readTextFile(file)); }
  catch {
    warningDiv.textContent = "Could not read the selected session file.";
    warningDiv.style.display = "block";
    return;
  }

  const result = parseSession(text);
  if (!result.ok) {
    warningDiv.textContent = result.error;
    warningDiv.style.display = "block";
    return;
  }

  commitPendingDelete();
  const before = _snapshot();
  const { profile, savedStudies, settingsProblem } = applySession(result.session);
  clearResults();
  scheduleSave();
  const _sessionType = document.getElementById("effectType").value;
  syncMHOptions(_sessionType);
  { const { studies, excluded, softWarnings } = collectStudies(); updateValidationWarnings(studies, excluded, softWarnings); }

  // Warn about any effect-input columns absent from the saved data, and about settings that could not be taken over.
  const missingCols = missingInputCols(profile.inputs, savedStudies);
  showSessionWarnings([missingCols.length > 0 ? `Warning: session is missing data for: ${missingCols.join(", ")}` : "", settingsProblem]);
  _offerRestore("Session loaded", before);
}

function showSessionWarnings(warnings) {
  const text = warnings.filter(Boolean).join(" ");
  if (!text) return;
  const warningDiv = document.getElementById("csvWarning");
  warningDiv.textContent = text;
  warningDiv.style.display = "block";
}

// ---------------- CSV EXPORT ----------------

function _exportMVCSV() {
  const headers = ["study_id", "outcome_id", "yi", "vi", ...mvModerators];
  const rows    = [];
  document.querySelectorAll("#mvTableBody tr:not(.row-pending-delete)").forEach(r => {
    const studyId   = r.querySelector(".mv-study-id")?.value  ?? "";
    const outcomeId = r.querySelector(".mv-outcome-id")?.value ?? "";
    const yi        = r.querySelector(".mv-yi")?.value         ?? "";
    const vi        = r.querySelector(".mv-vi")?.value         ?? "";
    const mods      = [...r.querySelectorAll(".mv-mod-cell")].map(x => x.value);
    const vals      = [studyId, outcomeId, yi, vi, ...mods];
    if (vals.some(v => v !== "")) rows.push(vals);
  });
  downloadBlob(serializeCSV(headers, rows), "mv_meta_data.csv", "text/csv;charset=utf-8;");
}

function _exportStandardCSV() {
  const profile = effectProfiles[tableType()];

  const tableRows = [...document.querySelectorAll("#inputTable tr")].slice(1).filter(r => !r.classList.contains("row-pending-delete"));
  // What studies report in place of means and SDs comes before the moderators: where no mean or SD is lacking, such a
  // column is read back as a moderator, in the same place
  const summaries = summaryExport(tableRows);
  const beforeMods = 1 + profile.inputs.length + 2;
  const headers = ["Study", ...profile.inputs, "Group", "Cluster", ...summaries.names, ...modColumns().map(m => m.name)];
  const rows    = [];

  tableRows.forEach((r, i) => {
    const vals = [...r.querySelectorAll("input")].map(typedValue);     // blank for a calculated mean or SD: it was not reported
    vals.splice(beforeMods, 0, ...summaries.cells[i]);
    if (vals.some(v => v !== "")) rows.push(vals);
  });

  // Each moderator with the name, in any case, of a summary column that the file has, or that would be read back as one
  // (such as se), gets another name: else the one would be read for the other
  const lower = name => name.toLowerCase();
  const reserved = new Set([...summaries.names, ...summaryColumnsOf(headers, rows, tableType()).map(c => headers[c.idx])].map(lower));
  const used = new Set(headers.map(lower));
  for (let i = beforeMods + summaries.names.length; i < headers.length; i++) {
    if (!reserved.has(lower(headers[i]))) continue;
    let name = `${headers[i]} (moderator)`;
    for (let n = 2; used.has(lower(name)); n++) name = `${headers[i]} (moderator ${n})`;
    used.add(lower(name));
    headers[i] = name;
  }

  downloadBlob(serializeCSV(headers, rows), "meta_data.csv", "text/csv;charset=utf-8;");
}

// ---------------- INIT ----------------

// Group order for the effect type dropdown.
const EFFECT_GROUP_ORDER = [
  "Continuous (two groups)",
  "Variability",
  "Continuous (paired)",
  "Continuous (single group)",
  "Binary outcomes",
  "Correlations",
  "Proportions",
  "Time-to-event / Rates",
  "Reliability",
  "Generic",
];

function populateEffectTypeDropdowns() {
  // Build grouped <optgroup> HTML from profile group metadata.
  const grouped = {};
  for (const [val, p] of Object.entries(effectProfiles)) {
    const g = p.group ?? "Other";
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(`<option value="${val}">${p.label}</option>`);
  }
  const html = EFFECT_GROUP_ORDER
    .filter(g => grouped[g])
    .map(g => `<optgroup label="${g}">${grouped[g].join("")}</optgroup>`)
    .join("");
  document.getElementById("effectType").innerHTML = html;
  document.getElementById("previewEffectType").innerHTML = html;
}

// Profile Likelihood CI requires a likelihood-based τ² estimator (REML or ML) or the GLMM.
// When a method-of-moments estimator is selected, disable the PL option.
// When PL is selected, auto-switch τ² to REML.
function showSettingsNote(notes) {
  document.getElementById("settingsNote").textContent = notes.join(" ");
}
const addSettingsNote = note => showSettingsNote([document.getElementById("settingsNote").textContent, note].filter(Boolean));

function syncPLAvailability() {
  const tauSel = document.getElementById("tauMethod");
  const ciSel  = document.getElementById("ciMethod");
  const plOpt  = ciSel.querySelector('option[value="PL"]');
  if (!plOpt) return;
  const likelihoodBased = ["REML", "ML", "GLMM"].includes(tauSel.value);
  plOpt.disabled = !likelihoodBased;
  if (!likelihoodBased && ciSel.value === "PL") {
    ciSel.value = "normal";
    addSettingsNote("Profile likelihood needs ML, REML or a GLMM, so the CI method is now Normal.");
  }
}

// MH is available for OR, RR, RD; Peto is available for OR only.
// When MH or Peto is selected: lock CI method to "normal" and disable trim-and-fill.
// Show #clusterSettings whenever the table has any non-empty cluster cell: the tests for bias use the clusters with every method.
// Show #rveSettings if also the current method is not MH, Peto or GLMM.  Called eagerly on table edits, CSV import,
// session restore, and method change — not gated on a Run.
function syncRveVisibility() {
  const method = document.getElementById("tauMethod")?.value ?? "";
  const noClusters = method === "MH" || method === "Peto" || method === "GLMM";
  const hasClusters = [...document.querySelectorAll("#inputTable .cluster")]
    .some(el => el.value.trim() !== "");
  setVisible(document.getElementById("clusterSettings"), hasClusters);
  setVisible(document.getElementById("rveSettings"), hasClusters && !noClusters);
}

const METHOD_NAMES = { MH: "Mantel-Haenszel", Peto: "Peto", GLMM: "A GLMM" };

// The GLMM is available for OR, IRR, PLO and IR. Its CI can be normal, t or profile likelihood, and it has no trim-and-fill.
// keepNote: add to the note on changed choices instead of starting a new one
function syncMHOptions(type, keepNote = false) {
  if (!keepNote) showSettingsNote([]);
  const tauSel  = document.getElementById("tauMethod");
  const ciSel   = document.getElementById("ciMethod");
  const tfCheck = document.getElementById("useTrimFill");
  const mhOpt   = tauSel.querySelector('option[value="MH"]');
  const petoOpt = tauSel.querySelector('option[value="Peto"]');
  if (!mhOpt || !petoOpt) return;

  const mhTypes   = ["OR", "RR", "RD"];
  const petoTypes = ["OR"];
  const glmmTypes = ["OR", "IRR", "PLO", "IR"];
  const glmmOpt   = tauSel.querySelector('option[value="GLMM"]');

  mhOpt.disabled   = !mhTypes.includes(type);
  petoOpt.disabled = !petoTypes.includes(type);
  glmmOpt.disabled = !glmmTypes.includes(type);

  // If the selected method is not available for this type, take REML and say so.
  const chosen = tauSel.selectedOptions[0];
  if (["MH", "Peto", "GLMM"].includes(chosen.value) && chosen.disabled) {
    addSettingsNote(`${METHOD_NAMES[chosen.value]} is not available for this effect type, so the τ² method is now REML.`);
    tauSel.value = "REML";
  }

  const isMHorPeto = tauSel.value === "MH" || tauSel.value === "Peto";
  const isGLMM     = tauSel.value === "GLMM";

  // Lock CI method to normal when MH/Peto is active; a GLMM has no Knapp-Hartung. Re-enable otherwise.
  Array.from(ciSel.options).forEach(opt => {
    opt.disabled = (isMHorPeto && opt.value !== "normal") || (isGLMM && opt.value === "KH");
  });
  if ((isMHorPeto && ciSel.value !== "normal") || (isGLMM && ciSel.value === "KH")) {
    addSettingsNote(`${METHOD_NAMES[tauSel.value]} has no ${ciSel.selectedOptions[0].text} CI, so the CI method is now Normal.`);
    ciSel.value = "normal";
  }

  // Disable trim-and-fill for MH/Peto (incompatible weighting) and for the GLMM.
  const noTrimFill = isMHorPeto || isGLMM;
  if (tfCheck) {
    tfCheck.disabled = noTrimFill;
    if (noTrimFill && tfCheck.checked) addSettingsNote(`Trim & Fill is not available with ${tauSel.value === "GLMM" ? "a GLMM" : METHOD_NAMES[tauSel.value]}, so it is now off.`);
    if (noTrimFill) tfCheck.checked = adjustedCheckbox.checked = false;
    syncTrimFillState();
  }

  syncRveVisibility();
  syncPLAvailability();
  _checkAdvancedBadge();
}

function init() {
  // Inject callbacks into ui-table.js (required before any table operations)
  initTable({
    markStale,
    scheduleSave,
    renderRoBDataGrid,
    deleteRobEntry: key => { delete robPlotState.data[key]; },
    onModeratorChanged: () => { refreshInteractionUI(); renderInteractionTags(); revalidateTable(); },
    getScaleModerators: () => scaleModerators,
    removeScaleModerator,
    clearScaleModerators: () => { scaleModerators = []; renderScaleModTags(); },
    undoable,
    onPreviewChanged: _nameImportButton,
    networkImportNotes,
    importTarget: _importTarget,
  });

  // The window for a median, SE or CI (ui-convert.js)
  initConvert({ undoable, markStale, scheduleSave });

  // Inject callbacks into ui-mv.js (required before MV table or session operations)
  initMV({
    appState,
    markStale: () => { markStale(); scheduleSave(); },
    getCiAlpha,
    showConvergenceToast,
    onRunSuccess: () => { showFreshResults(); _buildJumpPill(); },
    undoable,
  });

  // Inject callbacks into ui-network.js (required before its table or session operations)
  initNetwork({
    appState,
    markStale,
    scheduleSave,
    getCiAlpha,
    showConvergenceToast,
    onRunSuccess: () => { showFreshResults(); _stampPanels('.results-section[data-results-of="network"] > summary'); _buildJumpPill(); },
    undoable,
    examples: USE_EXAMPLES,
  });

  // Wire the shared tooltip element into plots.js (removes "#tooltip" coupling)
  setTooltipElement(document.getElementById("tooltip"));

  // Names that change with the content, and messages that appear (ui-a11y.js)
  watchInputTable(document.getElementById("inputTable"), { idColumns: 1 });
  watchInputTable(document.getElementById("mvTable"), { idColumns: 2 });
  watchInputTable(document.getElementById("netTable"), networkRowNaming);
  watchContent(document.getElementById("outputSection"));
  watchContent(document.getElementById("importPreview"));
  watchScrollBoxes();
  const byId = id => document.getElementById(id);
  watchMessage(byId("csvWarning"));
  watchMessage(byId("convergenceToast"));
  watchMessage(byId("previewProblems"));
  watchMessage(byId("inputStaleBadge"));
  watchMessage(byId("saveNotice"), byId("saveNoticeText"));
  watchMessage(byId("draftBanner"), byId("draftBannerText"));

  // Populate effect type dropdowns from profiles
  populateEffectTypeDropdowns();

  // Restore autosaved draft if one exists, otherwise populate example data. A draft without data is restored too:
  // the table was cleared, and the settings and columns are still the user's.
  const { draft, problem: draftProblem } = loadDraft();
  if (draft) {
    showSessionWarnings([applySession(draft).settingsProblem]);
    if (_autosaveHasData(draft)) showDraftBanner(draft._savedAt);
  } else {
    // Default effect type: SMD (scale-free, broadly applicable)
    document.getElementById("effectType").value = "SMD";
    updateTableHeaders();
    populateExampleData("SMD");
  }
  // Run validation after table is populated (draft restore or example data).
  {
    const { studies, excluded, softWarnings } = collectStudies();
    updateValidationWarnings(studies, excluded, softWarnings);
  }

  // Initialise MH/Peto and PL availability based on default/restored settings.
  syncMHOptions(document.getElementById("effectType").value, true);
  if (draftProblem === "unreadable") showSessionWarnings(["The work that was saved automatically in this browser could not be read, so it was not restored."]);

  // Update RVE visibility whenever a cluster cell changes (no Run required).
  document.getElementById("inputTable").addEventListener("input", e => {
    if (e.target.classList.contains("cluster")) syncRveVisibility();
  });

  // Populate MV example data (Berkey 1998: 5 trials, 2 outcomes).
  // Skip if applySession already restored MV rows from a draft.
  if (document.getElementById("mvTableBody").children.length === 0) {
    if (USE_EXAMPLES) populateMVExample(); else addMVRow();
  }
  if (USE_EXAMPLES && !draft) populateNetworkExample();

  // Validate all rows
  document.querySelectorAll("#inputTable tr").forEach((row, i) => {
    if (i === 0) return;
    validateRow(row);
  });

  // From here on, what changes is saved
  _stored = JSON.stringify(_buildSession());
  _started = true;
  if (draftProblem === "blocked") _tellUnsaved("failed");

  if (new URLSearchParams(window.location.search).has("tests")) {
    import("../tests/tests.js").then(({ runTests }) => runTests());
  }

  // Fire the onboarding tour after idle — never blocks initial render.
  const _ric = window.requestIdleCallback ?? (cb => setTimeout(cb, 200));
  _ric(() => getOnboarding().then(m => m.maybeStartTour()).catch(() => {}));

  // Replay link in the About tab: switch to Input view first so tour anchors
  // are visible (all Input elements have zero dimensions while hidden).
  document.getElementById("replayTourLink")?.addEventListener("click", e => {
    e.preventDefault();
    showView("input");
    _switchMode("standard");
    getOnboarding().then(m => m.startTour({ force: true })).catch(() => {});
  });
}

window.onload = init;

// ---------------- POPULATE EXAMPLES ----------------
function populateExampleData(type) {
  const table = document.getElementById("inputTable");
  while (table.rows.length > 1) table.deleteRow(1);
  if (USE_EXAMPLES) {
    (getProfile(type)?.exampleData ?? []).forEach(row => addRow(row));
  } else {
    addRow();
  }
}

// ---------------- OUTPUT SECTION VISIBILITY ----------------
const staleBanner       = document.getElementById("staleBanner");
const inputStaleBadge   = document.getElementById("inputStaleBadge");
const outputPlaceholder = document.getElementById("outputPlaceholder");
const _reportButtons    = ["exportReportHTML", "exportReportPDF", "exportReportDOCX"].map(id => document.getElementById(id));

// ---- Structured plot/app state objects ----
// Grouping related variables prevents scattered module-level names and makes
// each subsystem's state self-documenting.

const appState = {
  hasRunOnce:  false,  // prevents stale banner before the first run
  exportScale: 3,      // matches <option selected> in #exportScale (3× ≈ 288 dpi)
  reportArgs:  null,   // cached after each run; consumed by export buttons
  plotTheme:   "default",
  results: { reg: null, ls: null, alpha: 0.05 }, // last successful metaRegression / lsModel result
};

// Restore plot theme from localStorage so the user's visual preference survives reload.
{
  const saved = storedItem("fosma-plot-theme");
  const sel   = document.getElementById("plotTheme");
  if (saved && sel && sel.querySelector(`option[value="${saved}"]`)) {
    sel.value          = saved;
    appState.plotTheme = saved;
  }
}

const forestPlot = {
  page:        0,
  args:        null,        // { studies, m, options } — cached for page-nav re-renders
  poolDisplay: "RE",        // "FE" | "RE" | "Both"
  theme:       "default",   // visual style preset key (see plotThemes.js)
};

const caterpillarPlot = {
  page: 0,
  args: null,               // { studies, m, profile, pageSize }
};

const blupPlot = {
  page:   0,
  result: null,             // blupMeta() return value
  profile: null,
  pageSize: 30,
};

const cumForestPlot = {
  page: 0,
  args: null,               // { results, profile, pageSize }
  sourceStudies: null,      // original unsorted studies for live re-sort
  method:   null,
  ciMethod: null,
  alpha:    null,
  type:     null,
};

const funnelPlot = {
  args:     null,           // [studies, m, profile] — cached for mode toggle
  contours: false,
};

const cumFunnelPlot = {
  studies: null,            // sorted study array for cumulative funnel
  results: null,            // cumResults array, same order
  profile: null,            // effect-type profile
};

const goshState = {
  worker:  null,   // active Worker instance (null when idle)
  result:  null,   // last GoshResult from worker 'done' message
  profile: null,   // profile used for last result (for axis transform)
  studies: null,   // studies used for last result
};

const bayesState = {
  studies: null,   // study array from the last runAnalysis() call
  reMean:  NaN,    // RE pooled mean from the last runAnalysis() call
  profile: null,   // effect-type profile from the last runAnalysis() call
  result:  null,   // cached for theme redraw
};

const pCurvePlot  = { result: null };
const pUniformPlot = { result: null, m: null, profile: null };

const diagnosticsState = {
  influence: null, baujatResult: null, profile: null,
  qqResiduals: null, qqLabels: null,
  studies: null, m: null, type: null,
  showQQ: false, showLabbe: false, showRadial: false,
};
const bubblePlotState = { bubbleResult: null, moderators: null, usePartialBubble: false };
const robPlotState    = {        // what is typed now
  domains: [],  // string[] — ordered domain names
  data:    {},  // { [studyLabel]: { [domain]: "Low"|"Some concerns"|"High"|"NI"|"" } }
};
let robOfRun = null;             // { studies, domains, data, pageSize, page } of the last run: what the plots and the reports show

// Without prototypes, because a study or a domain may be named "constructor" or "__proto__"
function _copyRatings(data) {
  const copy = Object.create(null);
  for (const [label, ratings] of Object.entries(data ?? {})) copy[label] = Object.assign(Object.create(null), ratings);
  return copy;
}
const _robPageSize = () => { const raw = document.getElementById("robPageSize").value; return raw === "all" ? Infinity : +raw; };
function _drawRoBTrafficLightPage(page) {
  const { studies, domains, data, pageSize } = robOfRun;
  return drawRoBTrafficLight(studies, domains, data, { page, pageSize, theme: appState.plotTheme });
}
function _drawRoBPlots() {
  if (!robOfRun) return;
  const { studies, domains, data, page } = robOfRun;
  const { totalPages } = _drawRoBTrafficLightPage(page);
  renderRobNav(totalPages);
  drawRoBSummary(studies, domains, data, { theme: appState.plotTheme });
}

document.getElementById("exportScale").addEventListener("change", e => {
  appState.exportScale = +e.target.value;
});

document.querySelectorAll(".forest-pool-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!forestPlot.args) return;
    forestPlot.poolDisplay = btn.dataset.display;
    document.querySelectorAll(".forest-pool-btn").forEach(b => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });
    forestPlot.page = 0;
    forestPlot.args.options = { ...forestPlot.args.options, pooledDisplay: forestPlot.poolDisplay };
    if (appState.reportArgs?.forestOptions) {
      appState.reportArgs = { ...appState.reportArgs, forestOptions: { ...appState.reportArgs.forestOptions, pooledDisplay: forestPlot.poolDisplay } };
    }
    const { totalPages } = drawForest(forestPlot.args.studies, forestPlot.args.m, { ...forestPlot.args.options, page: forestPlot.page });
    renderForestNav(totalPages);
    _renderGLMMNotes();
  });
});

document.getElementById("plotTheme").addEventListener("change", e => {
  appState.plotTheme = e.target.value;
  storeItem("fosma-plot-theme", e.target.value);
  if (appState.reportArgs) {
    appState.reportArgs = { ...appState.reportArgs, plotTheme: appState.plotTheme };
  }
  redrawCachedPlots();
});

// Draws the bubble plots of bubblePlotState again, or removes them if there is no result
function _drawBubblePlots() {
  const container = document.getElementById("bubblePlots");
  const { bubbleResult, moderators: mods, usePartialBubble, profile } = bubblePlotState;
  container.innerHTML = "";
  if (!bubbleResult) return;
  mods.forEach((mod, i) => {
    if (!bubbleResult.modColMap?.[mod.name]?.length) return;
    const wrap = document.createElement("div");
    wrap.dataset.moderator = mod.name;
    container.appendChild(wrap);
    (usePartialBubble ? drawPartialResidualBubble : drawBubble)(bubbleResult.studiesUsed, bubbleResult, mod, wrap, { profile, theme: appState.plotTheme });
    const bubbleSvg = wrap.querySelector("svg");
    if (bubbleSvg) {
      const svgId = `bubblePlot_${i}`;
      bubbleSvg.id = svgId;
      const exportDiv = document.createElement("div");
      exportDiv.className = "plot-export";
      exportDiv.innerHTML =
        `<button class="export-btn" data-target="${svgId}" data-format="svg">SVG</button>` +
        `<button class="export-btn" data-target="${svgId}" data-format="png">PNG</button>` +
        `<button class="export-btn" data-target="${svgId}" data-format="tiff">TIFF</button>`;
      const box = document.createElement("div");
      box.className = "plot-scroll";
      wrap.append(exportDiv, box);
      box.append(bubbleSvg);
    }
    const note = document.createElement("p");
    note.className = "reg-note";
    note.textContent = bubblePlotState.note;
    wrap.appendChild(note);
  });
}

function redrawCachedPlots() {
  const theme = appState.plotTheme;
  if (mvForestState?.lastRes) redrawAllMVForestPlots();
  redrawNetworkPlots();
  if (forestPlot.args) {
    forestPlot.args.options = { ...forestPlot.args.options, theme };
    const { totalPages } = drawForest(forestPlot.args.studies, forestPlot.args.m, { ...forestPlot.args.options, page: forestPlot.page });
    renderForestNav(totalPages);
  }
  if (funnelPlot.args) {
    drawFunnel(...funnelPlot.args, { contours: funnelPlot.contours, petpeese: funnelPlot.petpeese, theme });
  }
  if (cumForestPlot.args) {
    const { totalPages } = redrawCumForest();
    renderCumulativeForestNav(totalPages);
  }
  if (cumFunnelPlot.studies) {
    const slider = document.getElementById("cumulativeFunnelStep");
    const step = slider ? +slider.value : (cumFunnelPlot.results?.length ?? 1) - 1;
    drawCumulativeFunnel(cumFunnelPlot.studies, cumFunnelPlot.results, cumFunnelPlot.profile, step, { theme });
  }
  if (caterpillarPlot.args) {
    const { totalPages } = redrawCaterpillar();
    renderCaterpillarNav(totalPages);
  }
  if (blupPlot.result) {
    const { totalPages } = drawBlupPlot(blupPlot.result, blupPlot.profile, { pageSize: blupPlot.pageSize, page: blupPlot.page, theme });
    renderBlupNav(totalPages);
  }
  if (goshState.result) {
    const xAxis = document.getElementById("goshXAxis")?.value || "I2";
    drawGoshPlot(goshState.result, goshState.profile, { xAxis, theme });
  }
  if (bayesState.result) {
    drawBayesMuPosterior(bayesState.result, { reMean: bayesState.reMean, theme });
    drawBayesTauPosterior(bayesState.result, { theme });
  }
  if (appState.reportArgs?.profileLik) {
    const xScale = document.getElementById("profileLikScale")?.value || appState.reportArgs.profileLikXScale || "tau2";
    drawProfileLikTau2(appState.reportArgs.profileLik, { xScale, theme });
  }
  if (pCurvePlot.result) {
    drawPCurve(pCurvePlot.result, { theme });
  }
  if (pUniformPlot.result) {
    drawPUniform(pUniformPlot.result, pUniformPlot.m, pUniformPlot.profile, { theme });
  }
  if (diagnosticsState.influence) {
    drawInfluencePlot(diagnosticsState.influence, { theme });
    drawBaujatPlot(diagnosticsState.baujatResult, diagnosticsState.profile, { theme });
    if (diagnosticsState.showQQ)
      drawQQPlot(diagnosticsState.qqResiduals, diagnosticsState.qqLabels, { theme });
    if (diagnosticsState.showRadial)
      drawRadialPlot(diagnosticsState.studies, diagnosticsState.m, diagnosticsState.profile, { theme });
    if (diagnosticsState.showLabbe)
      drawLabbe(diagnosticsState.studies, diagnosticsState.m, diagnosticsState.profile, { type: diagnosticsState.type, theme });
  }
  if (caterpillarPlot.args) {
    drawOrchardPlot(caterpillarPlot.args.studies, caterpillarPlot.args.m, caterpillarPlot.args.profile, { theme, subgroup: appState.reportArgs?.subgroup });
  }
  _drawBubblePlots();
  _drawRoBPlots();
}

document.querySelectorAll(".funnel-mode-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!funnelPlot.args) return;
    funnelPlot.contours = btn.dataset.mode === "contour";
    document.querySelectorAll(".funnel-mode-btn").forEach(b => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });
    drawFunnel(...funnelPlot.args, { contours: funnelPlot.contours, petpeese: funnelPlot.petpeese, theme: appState.plotTheme });
  });
});

function _updateCumFunnelLabel(stepIdx) {
  const r = cumFunnelPlot.results[stepIdx];
  document.getElementById("cumulativeFunnelLabel").textContent =
    `Step ${stepIdx + 1} of ${cumFunnelPlot.results.length}\u2003added: ${r.addedLabel}`;
}

const renderForestNav = makeNavRenderer({
  navId:   "forestNav",
  plot:    "forest plot",
  prevId:  "forestPrev",
  nextId:  "forestNext",
  note:    k => {                              // a GLMM leaves out studies without information
    const m = forestPlot.args?.m;
    return m?.isGLMM && m.kLeftOut > 0 ? `Pooled estimate includes ${m.k} of ${k} studies` : `Pooled estimate includes all ${k} studies`;
  },
  getKAll: () => forestPlot.args?.studies?.length ?? "?",
  getPage: () => forestPlot.page,
  setPage: p  => { forestPlot.page = p; },
  redraw:  p  => drawForest(forestPlot.args.studies, forestPlot.args.m, { ...forestPlot.args.options, page: p, theme: appState.plotTheme }),
});

const renderCaterpillarNav = makeNavRenderer({
  navId:   "caterpillarNav",
  plot:    "caterpillar plot",
  prevId:  "caterpillarPrev",
  nextId:  "caterpillarNext",
  note:    k => `Sorted by effect size across all ${k} studies`,
  getKAll: () => caterpillarPlot.args?.studies?.length ?? "?",
  getPage: () => caterpillarPlot.page,
  setPage: p  => { caterpillarPlot.page = p; },
  redraw:  redrawCaterpillar,
});

function redrawCaterpillar(page = caterpillarPlot.page) {
  const { studies, m, profile, ...opts } = caterpillarPlot.args;
  return drawCaterpillarPlot(studies, m, profile, { ...opts, page, theme: appState.plotTheme });
}

function redrawCumForest(page = cumForestPlot.page) {
  const { results, profile, ...opts } = cumForestPlot.args;
  return drawCumulativeForest(results, profile, { ...opts, page, theme: appState.plotTheme });
}

const renderBlupNav = makeNavRenderer({
  navId:   "blupNav",
  plot:    "BLUP plot",
  prevId:  "blupPrev",
  nextId:  "blupNext",
  note:    k => `Sorted by observed effect across all ${k} studies`,
  getKAll: () => blupPlot.result?.k ?? "?",
  getPage: () => blupPlot.page,
  setPage: p  => { blupPlot.page = p; },
  redraw:  p  => drawBlupPlot(blupPlot.result, blupPlot.profile, { pageSize: blupPlot.pageSize, page: p, theme: appState.plotTheme }),
});

const renderRobNav = makeNavRenderer({
  navId:   "robTrafficLightNav",
  plot:    "risk-of-bias traffic light",
  prevId:  "robPrev",
  nextId:  "robNext",
  note:    k => `All ${k} studies, in the order of the table`,
  getKAll: () => robOfRun?.studies.length ?? "?",
  getPage: () => robOfRun?.page ?? 0,
  setPage: p  => { robOfRun.page = p; },
  redraw:  _drawRoBTrafficLightPage,
});

const renderCumulativeForestNav = makeNavRenderer({
  navId:   "cumulativeForestNav",
  plot:    "cumulative forest plot",
  prevId:  "cumForestPrev",
  nextId:  "cumForestNext",
  note:    k => `Cumulative steps across all ${k} studies`,
  getKAll: () => cumForestPlot.args?.results?.length ?? "?",
  getPage: () => cumForestPlot.page,
  setPage: p  => { cumForestPlot.page = p; },
  redraw:  redrawCumForest,
});

// ---------------- LAZY / DEFERRED PLOT RENDERING ----------------
// Panels that start collapsed (all panels are reset to collapsed on every run)
// need not be drawn immediately. drawIfVisible() skips the draw and stores a
// deferred function instead.  When the user opens a panel, the stored function
// fires once, then is discarded.
//
// Panels deferred: pubBiasSection, diagnosticSection, cumulativeSection,
//                  altVizSection, robSection.
// Not deferred:    forestSection (always visible div), studyTableSection
//                  (HTML, not D3), sensitivitySection, regressionSection
//                  (conditionally shown — defer adds complexity for little gain).

const _deferredDraws = new Map();  // panel element → pending draw function

function drawIfVisible(sectionId, drawFn) {
  const panel = document.getElementById(sectionId);
  if (!panel) { drawFn(); return; }

  // <details>.open is true when open; non-details (div) should always draw.
  const isOpen      = panel.tagName === "DETAILS" ? panel.open : true;
  const isDisplayed = panel.style.display !== "none";

  if (isOpen && isDisplayed) {
    drawFn();
    _deferredDraws.delete(panel);
    delete panel.dataset.dirty;
  } else {
    _deferredDraws.set(panel, drawFn);
    panel.dataset.dirty = "1";
  }
}

// Wire one-time toggle listeners so deferred draws fire when a panel opens.
// toggle does not bubble, so each panel gets its own listener.
[
  "pubBiasSection", "diagnosticSection", "cumulativeSection",
  "altVizSection",  "robSection",
].forEach(id => {
  const panel = document.getElementById(id);
  if (!panel) return;
  panel.addEventListener("toggle", () => {
    if (panel.open && _deferredDraws.has(panel)) {
      _deferredDraws.get(panel)();
      _deferredDraws.delete(panel);
      delete panel.dataset.dirty;
    }
  });
});

// flushDeferredDraws()
// Force-executes every pending deferred draw function so that all plot SVGs are
// populated before report / export serialisation reads them from the DOM.
// Called by buildReportAndResync() and the DOCX export handler.
function flushDeferredDraws() {
  for (const [panel, drawFn] of _deferredDraws) {
    try { drawFn(); } catch (e) { console.error("flushDeferredDraws: error in draw for", panel?.id, e); }
    _deferredDraws.delete(panel);
    delete panel.dataset.dirty;
  }
}

// markStale()
// Signals that the displayed results are out of date with the current inputs.
// Shows the stale-results banner and adds the "stale" CSS class to the results
// toggle button so the user can see at a glance that a re-run is needed.
// No-ops until the first successful runAnalysis() call (appState.hasRunOnce = true),
// which prevents the banner from appearing before any results exist.
// Called whenever data or settings change
function markStale() {
  dropUndoOffer();                 // undoing an earlier action would take this change back too
  scheduleSave();
  // Only show stale indicators after the first run has produced results.
  // Without results, the reason why the last run gave none no longer applies to what has changed since.
  if (!appState.hasRunOnce) {
    inputStaleBadge.hidden = true;
    outputPlaceholder.textContent = NO_RESULTS_YET;
    document.body.classList.remove("nothing-to-run");
    return;
  }
  staleBanner.style.display = "block";
  _toggleResults.classList.add("stale");
  inputStaleBadge.hidden = false;
  inputStaleBadge.textContent = "Results out of date — click Run";
}

// Cancels a GOSH computation in progress. runGosh() has already removed the previous result.
function _stopGosh() {
  if (!goshState.worker) return;
  goshState.worker.terminate();
  goshState.worker = null;
  document.getElementById("goshEmptyState").hidden = false;
  document.getElementById("goshRun").disabled    = false;
  document.getElementById("goshCancel").disabled = true;
  document.getElementById("goshProgress").hidden = true;
}

// Called when a run succeeds: clears the stale indicators and unlocks the results panel.
function showFreshResults() {
  appState.hasRunOnce = true;
  outputPlaceholder.style.display = "none";
  staleBanner.style.display = "none";
  _toggleResults.classList.remove("stale");
  inputStaleBadge.hidden = true;
  _toggleResults.disabled = false;
  _toggleResults.removeAttribute("aria-disabled");
  _toggleResults.removeAttribute("title");
  _reportButtons.forEach(btn => { btn.disabled = false; });
}

// Back to the state before the first run: after loading a session, importing a file, or a run that fails. The old results
// would be of other data, so they can't stay on screen or be exported. `problem` says why a run failed.
function clearResults(problem = "") {
  _stopGosh();
  _dropOldGosh([], null);
  _clearPermResults();
  Object.assign(appState, { hasRunOnce: false, reportArgs: null, results: { reg: null, ls: null, alpha: 0.05 } });
  // What redrawCachedPlots() and the plot controls would draw again
  forestPlot.args = funnelPlot.args = caterpillarPlot.args = cumForestPlot.args = cumForestPlot.sourceStudies = null;
  cumFunnelPlot.studies = blupPlot.result = bayesState.result = pCurvePlot.result = pUniformPlot.result = null;
  diagnosticsState.influence = bubblePlotState.bubbleResult = robOfRun = mvForestState.lastRes = networkState.last = null;
  _deferredDraws.clear();

  document.getElementById("results").innerHTML = "";
  clearNetworkResults();
  hideResults();
  _buildJumpPill();
  staleBanner.style.display = "none";
  _toggleResults.classList.remove("stale");
  _toggleResults.disabled = true;
  _toggleResults.setAttribute("aria-disabled", "true");
  _toggleResults.title = "Run the analysis first to see results";
  _reportButtons.forEach(btn => { btn.disabled = true; });
  outputPlaceholder.style.display = "";
  outputPlaceholder.textContent = problem || NO_RESULTS_YET;
  document.body.classList.toggle("nothing-to-run", problem === NOTHING_TO_RUN);   // said once: not also below the table
  inputStaleBadge.hidden = !problem;
  inputStaleBadge.textContent = problem;
}

// Removes a GOSH result of other data. It is kept if only settings changed, because GOSH depends on nothing else.
function _dropOldGosh(studies, profile) {
  const old = goshState.studies;
  if (!old || (profile === goshState.profile && old.length === studies.length
    && old.every((s, i) => s.yi === studies[i].yi && s.vi === studies[i].vi))) return;
  goshState.result = goshState.profile = goshState.studies = null;
  document.getElementById("goshPlotBlock").style.display = "none";
  document.getElementById("goshInfo").innerHTML = "";
  document.getElementById("goshEmptyState").hidden = false;
}

// -----------------------------------------------------------------------------
// runGosh()
// -----------------------------------------------------------------------------
// Spins up a gosh.worker.js Web Worker (with a fallback on the main thread
// for file:// origins that block Workers) and renders the GOSH plot on completion.
// Cancels any previously running Worker before starting a new one.
// -----------------------------------------------------------------------------
function runGosh() {
  // The analysed studies, not the input table: the table may have been edited since the last run.
  const { studies: shown = [], profile } = appState.reportArgs ?? {};
  const studies = shown.filter(s => !s.filled);          // not the studies imputed by trim-and-fill

  const k = studies.length;
  const elInfo    = document.getElementById("goshInfo");
  const elPlot    = document.getElementById("goshPlotBlock");
  const elProg    = document.getElementById("goshProgress");
  const elBar     = document.getElementById("goshProgressBar");
  const elLabel   = document.getElementById("goshProgressLabel");
  const elRun     = document.getElementById("goshRun");
  const elCancel  = document.getElementById("goshCancel");
  const elEmpty   = document.getElementById("goshEmptyState");

  if (k < 2) {
    if (elInfo) elInfo.innerHTML = '<p class="gosh-info">GOSH requires at least 2 valid studies.</p>';
    return;
  }
  if (k > GOSH_MAX_K) {
    if (elInfo) elInfo.innerHTML = `<p class="gosh-info">GOSH supports at most ${GOSH_MAX_K} studies (${k} present).</p>`;
    return;
  }
  if (elEmpty) elEmpty.hidden = true;

  // Cancel any running Worker, and remove the previous result: it is no longer on screen, so it must not be in the reports
  if (goshState.worker) {
    goshState.worker.terminate();
    goshState.worker = null;
  }
  goshState.result = goshState.profile = goshState.studies = appState.reportArgs.gosh = null;

  const yi = studies.map(s => s.yi);
  const vi = studies.map(s => s.vi);
  const maxSubsets = parseInt(document.getElementById("goshMaxSubsets").value, 10);

  function resetControls() {
    if (elRun)    { elRun.disabled = false; }
    if (elCancel) { elCancel.disabled = true; }
    passFocus(elCancel, elRun);
  }

  // Show progress bar, hide old plot
  if (elProg)   { elProg.hidden  = false; }
  if (elPlot)   { elPlot.style.display = "none"; }
  if (elInfo)   { elInfo.innerHTML = ""; }
  if (elBar)    { elBar.value = 0; }
  if (elLabel)  { elLabel.textContent = "Starting…"; }
  if (elRun)    { elRun.disabled = true; }
  if (elCancel) { elCancel.disabled = false; }
  passFocus(elRun, elCancel);
  announce("Computing the GOSH plot.");

  function onDone(result) {
    goshState.result  = result;
    goshState.profile = profile;
    goshState.studies = studies;
    if (elProg) { elProg.hidden = true; }
    if (elPlot) { elPlot.style.display = ""; }
    resetControls();
    const xAxis = document.getElementById("goshXAxis").value;
    drawGoshPlot(result, profile, { xAxis, theme: appState.plotTheme });
    renderGoshInfo(result, inverseVarianceNote(appState.reportArgs, ""));
    announce("The GOSH plot is ready.");
  }

  function onProgress(done, total) {
    const pct = Math.round(done / total * 100);
    if (elBar)   { elBar.value = pct; }
    if (elLabel) { elLabel.textContent = `${done.toLocaleString()} / ${total.toLocaleString()} (${pct}%)`; }
  }

  function onError(msg) {
    if (elProg) { elProg.hidden = true; }
    if (elInfo) { elInfo.innerHTML = `<p class="gosh-info" style="color:var(--color-error)">Error: ${msg}</p>`; }
    resetControls();
    announce(`GOSH error: ${msg}`);
  }

  // Cancel button — terminates the Worker and resets the UI
  if (elCancel) {
    elCancel.onclick = () => {
      _stopGosh();
      passFocus(elCancel, elRun);
      if (elInfo) { elInfo.innerHTML = '<p class="gosh-info">Cancelled.</p>'; }
      announce("GOSH computation cancelled.");
    };
  }

  // ---- Try Worker first ----
  let workerOk = false;
  try {
    const workerUrl = new URL("../workers/gosh.worker.js", import.meta.url).href;
    const w = new Worker(workerUrl);
    goshState.worker = w;
    workerOk = true;

    w.onmessage = function(e) {
      if (goshState.worker !== w) return;                    // stopped, and this was still under way
      const msg = e.data;
      if (msg.type === "progress") {
        onProgress(msg.done, msg.total);
      } else if (msg.type === "done") {
        goshState.worker = null;
        onDone(msg);
      } else if (msg.type === "error") {
        goshState.worker = null;
        onError(msg.message);
      }
    };
    w.onerror = function(e) {
      if (goshState.worker !== w) return;
      // Worker.onerror fires for two distinct cases:
      //
      // 1. Load failure (e.g. file:// security restriction in Chrome):
      //    e.lineno === 0, e.filename === "".
      //    Safe to fall back to synchronous computation — the inputs are valid
      //    and the JS engine itself is fine.
      //
      // 2. Runtime exception inside the worker (uncaught throw, OOM when
      //    allocating Float32Array/Set for large k, unexpected JS error):
      //    e.lineno > 0, e.filename points to gosh.worker.js.
      //    Falling back to synchronous is NOT safe — the same allocation that
      //    crashed the worker will crash the main thread (and block the UI).
      //    Surface the error to the user instead.
      //
      // Distinguishing the two: e.lineno is 0 for network/security load errors
      // and non-zero for uncaught runtime exceptions.
      goshState.worker = null;

      if (e.lineno > 0) {
        // Runtime crash inside the worker — do not attempt synchronous fallback.
        const detail = e.message || "unknown error";
        onError(`GOSH worker crashed (${detail}). Try reducing the number of studies or max subsets.`);
        return;
      }

      // Load failure — fall back to synchronous computation on the main thread.
      // With GOSH_MAX_ENUM_K=15 the sync path handles ≤32 767 subsets in < 5 ms
      // and up to maxSubsets sampled subsets (default 50 K) in < 20 ms, so there
      // is no meaningful UI blocking.
      const result = goshCompute(yi, vi, { maxSubsets });
      if (result.error) { onError(result.error); return; }
      onDone(result);
    };
    w.postMessage({ yi, vi, maxSubsets });
  } catch (_) {
    workerOk = false;
  }

  if (!workerOk) {
    // ---- Fallback: synchronous computation on main thread ----
    const result = goshCompute(yi, vi, { maxSubsets });
    if (result.error) { onError(result.error); return; }
    onDone(result);
  }
}


// -----------------------------------------------------------------------------
// Permutation test state and runner
// -----------------------------------------------------------------------------
const permState = { worker: null, lastResult: null, lastReg: null };

function _clearPermResults() {
  const el = document.getElementById("permResults");
  if (el) el.innerHTML = "";
  const prog = document.getElementById("permProgress");
  if (prog) prog.style.display = "none";
  const cancelBtn = document.getElementById("permCancelBtn");
  if (cancelBtn) cancelBtn.style.display = "none";
  const runBtn = document.getElementById("permRunBtn");
  if (runBtn) runBtn.style.display = "";
  if (permState.worker) { permState.worker.terminate(); permState.worker = null; }
  permState.lastResult = null;
  permState.lastReg    = null;
}

function _startPermTest() {
  if (!appState.results.reg || appState.results.reg.isGLMM) return;
  const reg = appState.results.reg;

  const nPerm = parseInt(document.getElementById("permIter")?.value ?? "999", 10);
  const seed  = 12345;

  const elProgress = document.getElementById("permProgress");
  const elBar      = document.getElementById("permProgressBar");
  const elText     = document.getElementById("permProgressText");
  const elRun      = document.getElementById("permRunBtn");
  const elCancel   = document.getElementById("permCancelBtn");
  const elResults  = document.getElementById("permResults");

  // The previous result is no longer on screen, so it must not be in the reports either
  permState.lastResult = permState.lastReg = null;
  if (appState.reportArgs) appState.reportArgs.permResult = null;
  if (elResults) elResults.innerHTML = "";
  if (elProgress) elProgress.style.display = "";
  if (elBar) { elBar.value = 0; elBar.max = 100; }
  if (elText) elText.textContent = "0%";
  if (elRun) elRun.style.display = "none";
  if (elCancel) elCancel.style.display = "";
  passFocus(elRun, elCancel);
  announce("Running the permutation test.");

  // Flatten design matrix to Float64Array for worker transfer
  const k = reg.yi.length;
  const p = reg.p;
  const { X, modRows } = permutationDesign(reg), { modTests } = reg;
  const XTA = new Float64Array(X.flat());
  const modColLens = new Int32Array(modRows.map(rows => rows.length));

  const onProgress = (done, total) => {
    const pct = Math.round(done / total * 100);
    if (elBar)  elBar.value = pct;
    if (elText) elText.textContent = `${pct}%`;
  };

  const onDone = (result) => {
    permState.worker = null;
    permState.lastResult = result;
    permState.lastReg    = reg;
    if (appState.reportArgs) {
      appState.reportArgs = { ...appState.reportArgs, permResult: result };
    }
    if (elProgress) elProgress.style.display = "none";
    if (elRun)    elRun.style.display = "";
    if (elCancel) elCancel.style.display = "none";
    passFocus(elCancel, elRun);
    renderPermResults(result, reg);
    announce("The permutation test is done.");
  };

  const onError = (msg) => {
    permState.worker = null;
    if (elProgress) elProgress.style.display = "none";
    if (elRun)    elRun.style.display = "";
    if (elCancel) elCancel.style.display = "none";
    passFocus(elCancel, elRun);
    if (elResults) elResults.innerHTML = `<div class="reg-note reg-warn">⚠ Permutation error: ${escapeHTML(msg)}</div>`;
    announce(`Permutation error: ${msg}`);
  };

  // Try Worker first
  const yiTA = new Float64Array(reg.yi);
  const viTA = new Float64Array(reg.vi);

  let workerOk = false;
  try {
    const workerUrl = new URL("../workers/perm.worker.js", import.meta.url).href;
    const w = new Worker(workerUrl);
    permState.worker = w;
    workerOk = true;

    w.onmessage = function (e) {
      if (permState.worker !== w) return;                    // stopped, and this was still under way
      const msg = e.data;
      if (msg.type === "progress") {
        onProgress(msg.done, msg.total);
      } else if (msg.type === "done") {
        permState.worker = null;
        onDone(msg);
      } else if (msg.type === "error") {
        permState.worker = null;
        onError(msg.message);
      }
    };
    w.onerror = function (e) {
      if (permState.worker !== w) return;
      permState.worker = null;
      if (e.lineno > 0) {
        onError(e.message || "Worker crashed");
        return;
      }
      // file:// load failure — synchronous fallback
      const result = permTestSync({ yi: reg.yi, vi: reg.vi, Xf: X, modRows,
        QM_obs: reg.QM, nPerm, seed, method: reg.method || 'REML', modTests, test: reg.test });
      if (result.error) { onError(result.error); return; }
      onDone(result);
    };
    w.postMessage(
      { yi: yiTA, vi: viTA, X: XTA, QM_obs: reg.QM, nPerm, seed, p, k,
        method: reg.method || 'REML', test: reg.test,
        chi2Median: chiSquareQuantile(0.5, k - p),
        nMods: modTests.length, modRows: new Float64Array(modRows.flat(2)), modColLens },
      [yiTA.buffer, viTA.buffer, XTA.buffer]
    );
  } catch (_) {
    workerOk = false;
  }

  if (!workerOk) {
    const result = permTestSync({ yi: reg.yi, vi: reg.vi, Xf: X, modRows,
      QM_obs: reg.QM, nPerm, seed, method: reg.method || 'REML', modTests, test: reg.test });
    if (result.error) { onError(result.error); return; }
    onDone(result);
  }
}

// =============================================================================
// runAnalysis() decomposed into focused named helpers
// =============================================================================
// Pure computation helpers live in analysis-headless.js (no DOM deps, callable
// from Node test harnesses).  runAnalysis() builds opts from the DOM, calls
// runAnalysisHeadless(), then delegates all DOM writes to _renderAllResults().
// =============================================================================

function _animateFresh(el) {
  if (!el) return;
  el.classList.remove("results-fresh");
  void el.offsetWidth;
  el.classList.add("results-fresh");
}

// ── Pooled-panel sub-functions (called from _renderAllResults) ────────────────

function _renderRveThreeLevel(ctx) {
  const { profile, m, rveResult, threeLevelResult } = ctx;
  const { alpha, hasClusters, isMHorPeto, isGLMM } = ctx.opts;

  // Without them a GLMM would show "Assign a Cluster ID", which would not enable them
  for (const id of ["rveSection", "threeLevelSection"]) document.getElementById(id).style.display = isGLMM ? "none" : "";

  // RVE section
  {
    const elRve         = document.getElementById("rveSection");
    const elRveSummary  = document.getElementById("rveSummary");
    const elRveEmpty    = document.getElementById("rveEmptyState");
    const elRveSettings = document.getElementById("rveSettings");
    const showRve = hasClusters && !isMHorPeto && !isGLMM;
    if (elRveSettings) setVisible(elRveSettings, showRve);
    if (elRve) {
      if (showRve && rveResult) {
        if (elRveEmpty) elRveEmpty.style.display = "none";
        if (rveResult.error) {
          elRveSummary.innerHTML = `<p class="reg-note" style="color:var(--color-warning)">⚠ RVE: ${escapeHTML(rveResult.error)}</p>`;
        } else {
          const rveEst  = profile.transform(rveResult.est);
          const rveLo   = profile.transform(rveResult.ci[0]);
          const rveHi   = profile.transform(rveResult.ci[1]);
          const reDisp  = profile.transform(m.RE);
          const rveMode = ctx.opts.rveMode;
          const rveRho  = ctx.opts.rveRho;
          const rveLine3 = rveMode === "hier"
            ? `HIER MoM &nbsp;·&nbsp; ω² = ${fmtEst(rveResult.omega2)} &nbsp;·&nbsp; τ² = ${fmtEst(rveResult.tau2)} &nbsp;·&nbsp; m = ${rveResult.kCluster} cluster${rveResult.kCluster === 1 ? "" : "s"} &nbsp;·&nbsp; k = ${rveResult.k} studies`
            : `CORR &nbsp;·&nbsp; ρ = ${fmt(rveRho)} &nbsp;·&nbsp; τ² = ${fmtEst(rveResult.tau2)} &nbsp;·&nbsp; m = ${rveResult.kCluster} cluster${rveResult.kCluster === 1 ? "" : "s"} &nbsp;·&nbsp; k = ${rveResult.k} studies`;
          elRveSummary.innerHTML = `
            <div style="font-size:0.8125rem;line-height:1.9;margin-bottom:8px">
              ${hBtn("rve.model")}<b>RVE pooled estimate:</b> ${fmtEst(rveEst)}<br>
              ${fmtLevel(alpha)} CI ${fmtInterval(rveLo, rveHi)} | ${seName(profile)} = ${fmtEst(rveResult.se)} | ${robustT(rveResult.df, rveResult.correction)} = ${fmt(rveResult.t)} | <em>p</em> ${fmtPval(rveResult.p)}<br>
              ${rveLine3} &nbsp;·&nbsp; robust SE: ${correctionName(rveResult.correction, "m − 1")}<br>
              <span style="color:var(--fg-muted);font-size:0.93em">RE (cluster-robust): ${fmtEst(reDisp)} &nbsp;·&nbsp; RVE estimate is ${rveDirection(rveResult, m)}.</span>
            </div>
            ${rveNote(rveResult) ? `<div class="reg-note reg-warn">⚠ ${rveNote(rveResult)}</div>` : ""}
          `;
        }
      } else {
        if (elRveEmpty) elRveEmpty.style.display = "";
        elRveSummary.innerHTML = "";
      }
    }
  }

  // Three-level section
  {
    const elThree        = document.getElementById("threeLevelSection");
    const elThreeSummary = document.getElementById("threeLevelSummary");
    const elThreeEmpty   = document.getElementById("threeLevelEmptyState");
    const showThree = hasClusters && !isMHorPeto && !isGLMM;
    if (elThree) {
      if (showThree && threeLevelResult) {
        if (elThreeEmpty) elThreeEmpty.style.display = "none";
        if (threeLevelResult.error) {
          elThreeSummary.innerHTML = `<p class="reg-note" style="color:var(--color-warning)">⚠ Three-level: ${escapeHTML(threeLevelResult.error)}</p>`;
        } else {
          const tl = threeLevelResult;
          const muDisp   = profile.transform(tl.mu);
          const ciLoDisp = profile.transform(tl.ci[0]);
          const ciHiDisp = profile.transform(tl.ci[1]);
          elThreeSummary.innerHTML = `
            ${renderConvergenceBadge(tl.convergence)}
            <div style="font-size:0.8125rem;line-height:1.9;margin-bottom:8px">
              ${hBtn("threelevel.model")}<b>Three-level pooled estimate:</b> ${fmtEst(muDisp)}<br>
              ${fmtLevel(alpha)} CI ${fmtInterval(ciLoDisp, ciHiDisp)} | ${seName(profile)} = ${fmtEst(tl.se)} | <em>z</em> = ${fmt(tl.z)} | <em>p</em> ${fmtPval(tl.p)}<br>
              m = ${tl.kCluster} cluster${tl.kCluster === 1 ? "" : "s"} &nbsp;·&nbsp; k = ${tl.k} studies &nbsp;·&nbsp; df = ${tl.df}<br>
              ${hBtn("threelevel.tau2")}σ²<sub>within</sub> = ${fmtVar(tl.tau2_within, tl.viTypical)} &nbsp;·&nbsp; σ²<sub>between</sub> = ${fmtVar(tl.tau2_between, tl.viTypical)}<br>
              ${hBtn("threelevel.I2")}<em>I</em>²<sub>within</sub> = ${fmtPct(tl.I2_within)} &nbsp;·&nbsp; <em>I</em>²<sub>between</sub> = ${fmtPct(tl.I2_between)}<br>
              ${hBtn("het.Q")}<em>Q</em>(${tl.df}) = ${fmt(tl.Q)} | method = ${ctx.opts.threeLevelMethod ?? "REML"}<br>
              LL = ${fmt(tl.logLik)} (${ctx.opts.threeLevelMethod ?? "REML"})
            </div>
          `;
        }
      } else {
        if (elThreeEmpty) elThreeEmpty.style.display = "";
        elThreeSummary.innerHTML = "";
      }
    }
  }
}

function _renderPooledPanel(ctx) {
  const { profile, m, studies, bayesResult, sensitivityRows, profileLikResult, reMeanRef,
          missingCorrelation, type, mAdjusted } = ctx;
  const { method, ciMethod, alpha, isMHorPeto, isGLMM, hasClusters, bayesSigmaMu, bayesSigmaTau,
          useTF } = ctx.opts;

  // ── Profile likelihood ───────────────────────────────────────────────────────
  const elHetDiag        = document.getElementById("hetDiagSection");
  const elProfileLikScale = document.getElementById("profileLikScale");
  if (profileLikResult && !profileLikResult.error) {
    elHetDiag.style.display = "";
    drawProfileLikTau2(profileLikResult, { xScale: elProfileLikScale?.value || "tau2", theme: appState.plotTheme });
  } else {
    elHetDiag.style.display = "none";
  }

  // ── Bayesian ─────────────────────────────────────────────────────────────────
  const elBayes = document.getElementById("bayesSection");
  const bayesProblem = bayesResult?.error === "invalid_input" ? bayesResult.message : "";   // priors that cannot be used
  elBayes.querySelectorAll(".plot-block").forEach(block => { block.style.display = bayesProblem ? "none" : ""; });
  if (bayesResult && !bayesResult.error) {
    bayesState.studies = studies;
    bayesState.result  = bayesResult;
    bayesState.reMean  = reMeanRef;
    bayesState.profile = profile;
    elBayes.style.display = "";
    const bayesClusterNote = hasClusters
      ? `<p class="reg-note" style="color:var(--fg-muted);margin:0 0 6px">ℹ ${BAYES_CLUSTER_NOTE}</p>`
      : "";
    document.getElementById("bayesSummary").innerHTML =
      bayesClusterNote + buildBayesSummaryHTML(bayesResult, profile, reMeanRef, alpha);
    drawBayesMuPosterior(bayesResult, { reMean: reMeanRef, theme: appState.plotTheme });
    drawBayesTauPosterior(bayesResult, { theme: appState.plotTheme });
    const ciLevel = document.getElementById("ciLevel")?.value ?? "95";
    document.getElementById("bayesSensitivity").innerHTML = buildSensitivityHTML(sensitivityRows, profile, ciLevel, bayesSigmaMu, bayesSigmaTau);
    document.getElementById("bayesSensitivitySection").style.display = "";
  } else {
    bayesState.studies = null;
    bayesState.result  = null;
    elBayes.style.display = bayesProblem ? "" : "none";
    document.getElementById("bayesSummary").innerHTML = bayesProblem ? `<div class="reg-note reg-warn">⚠ ${escapeHTML(bayesProblem)}</div>` : "";
    const elSensSection = document.getElementById("bayesSensitivitySection");
    if (elSensSection) elSensSection.style.display = "none";
  }

  // ── RVE + three-level ────────────────────────────────────────────────────────
  _renderRveThreeLevel(ctx);

  // ── Pooled estimate panel ────────────────────────────────────────────────────
  const FE_disp    = profile.transform(m.FE);
  const RE_disp    = profile.transform(m.RE);
  const ci_disp    = { lb: profile.transform(m.ciLow),   ub: profile.transform(m.ciHigh) };
  const feZ        = normalQuantile(1 - alpha / 2);
  const feCi_disp  = { lb: profile.transform(m.FE - feZ * m.seFE), ub: profile.transform(m.FE + feZ * m.seFE) };
  const pred_disp  = { lb: profile.transform(m.predLow), ub: profile.transform(m.predHigh) };
  const RE_adj_disp = useTF && mAdjusted ? profile.transform(mAdjusted.RE) : null;

  const warningHTML = missingCorrelation
    ? `<div style="color:var(--color-warning);font-weight:bold;">
         ⚠️ ${MISSING_R_NOTE}
       </div>`
    : "";

  // Means and SDs from a median, SE or CI: which studies, and the result without those with estimates
  const conversion = conversionNote({ studies, profile });
  const conversionHTML = conversion
    ? `<div class="reg-note${conversion.severity === "info" ? "" : " reg-warn"}" style="margin:2px 0 6px">${conversion.severity === "info" ? "ℹ" : "⚠"} ${escapeHTML(conversion.text)}</div>`
    : "";
  const without = withoutEstimatedRow({ ...ctx, ciLevel: fmtLevel(alpha).slice(0, -1) });

  const methodLabel = m.isMH ? "MH" : m.isPeto ? "Peto" : "";
  const clusterWarning = clusterProblem(m, studies);
  const clusterBanner = hasClusters
    ? (clusterWarning
      ? `<div class="reg-note${clusterWarning.severity === "info" ? "" : " reg-warn"}" style="margin:2px 0 6px">${clusterWarning.severity === "info" ? "ℹ" : "⚠"} ${escapeHTML(clusterWarning.text)}</div>`
      : "")
      + (m.isClustered && isFinite(m.robustSE) ? `<div class="reg-note" style="margin:2px 0 6px">${clusterNote(m, "C − 1")}</div>` : "")
    : "";

  const robust_ci_disp = m.isClustered
    ? { lb: profile.transform(m.robustCiLow), ub: profile.transform(m.robustCiHigh) }
    : null;
  const robustCILine = m.isClustered
    ? `Robust ${fmtLevel(alpha)} CI ${fmtInterval(robust_ci_disp.lb, robust_ci_disp.ub)} | ${seName(profile)} = ${fmtEst(m.robustSE)} | ${robustT(m.robustDf, m.correction)} = ${fmt(m.robustStat)} | <em>p</em> ${fmtPval(m.robustPval)}${hBtn("cluster.robust")}<br>`
    : "";

  const cles = clesOf(type, m);
  const clesLine = cles
    ? `CLES: ${fmtEst(cles.estimate)} ${fmtInterval(cles.ci[0], cles.ci[1])}${cles.rough ? ` (${CLES_ROUGH})` : ""}${hBtn("pool.cles")}<br>`
    : "";

  const ciLbl = fmtLevel(alpha) + " CI";
  const showLogScale = !!profile.isLog;
  const seSpan = se => showLogScale || profile.analysisScaleLabel ? "" : `<span class="result-se">SE = ${fmtEst(se)}</span>`;
  const logScaleRELine = showLogScale
    ? `<div class="result-log-note">log scale: ${fmtEst(m.RE)} | SE = ${fmtEst(m.seRE)} | ${ciLbl} ${fmtInterval(m.ciLow, m.ciHigh)}</div>`
    : "";
  const logScaleFELine = showLogScale
    ? `<div class="result-log-note">log scale: ${fmtEst(m.FE)} | SE = ${fmtEst(m.seFE)} | ${ciLbl} ${fmtInterval(m.FE - feZ * m.seFE, m.FE + feZ * m.seFE)}</div>`
    : "";
  const analysisScaleLabel = profile.analysisScaleLabel ?? null;
  const analysisScaleRELine = analysisScaleLabel
    ? `<div class="result-log-note">${analysisScaleLabel}: ${fmtEst(m.RE)} | SE = ${fmtEst(m.seRE)} | ${ciLbl} ${fmtInterval(m.ciLow, m.ciHigh)}</div>`
    : "";
  const analysisScaleFELine = analysisScaleLabel
    ? `<div class="result-log-note">${analysisScaleLabel}: ${fmtEst(m.FE)} | SE = ${fmtEst(m.seFE)} | ${ciLbl} ${fmtInterval(m.FE - feZ * m.seFE, m.FE + feZ * m.seFE)}</div>`
    : "";
  document.getElementById("results").innerHTML = warningHTML + conversionHTML + clusterBanner + (isGLMM ? buildGLMMPooledHTML({ m, profile, studies, method, ciMethod, alpha }) : isMHorPeto ? `
    <div class="result-re-primary">
      <span class="result-label">${profile.label} (${methodLabel})</span>
      <span class="result-re-value">${fmtEst(FE_disp)}</span>
      ${seSpan(m.seFE)}
      <span class="result-ci">${ciLbl} ${fmtInterval(feCi_disp.lb, feCi_disp.ub)}</span>
    </div>
    ${logScaleFELine}${analysisScaleFELine}
    <div class="result-stat-row">
      <span class="result-row-label">Test of pooled effect</span>
      <span class="result-stat-value">${m.dist === "t" ? `<em>t</em>(${m.df})` : "<em>z</em>"} = ${fmt(m.stat)}, <em>p</em> ${fmtPval(m.pval)}</span>
    </div>
    <div class="result-method-note">Fixed-effect only — no τ², RE estimate, or prediction interval.</div>
    <div class="result-het-group">
      <div class="result-section-label">Heterogeneity</div>
      <div class="result-het-stats"><em>I</em>² = ${fmtPct(m.I2)} ${fmtInterval(m.I2CI[0], m.I2CI[1], fmtPct)}${hBtn("het.I2")} &nbsp;·&nbsp; <em>H</em>² = ${fmtEst(h2(m.I2))} ${fmtInterval(m.H2CI[0], m.H2CI[1])}${hBtn("het.H2")}</div>
      <div class="result-het-stats result-het-test"><em>Q</em>(${m.df}) = ${fmt(m.Q)}, <em>p</em> ${fmtPval(qPvalue(m))}${hBtn("het.Q")}</div>
    </div>
  ` : `
    <div class="result-re-primary">
      <span class="result-label">${profile.label} (RE)</span>
      <span class="result-re-value">${fmtEst(RE_disp)}</span>
      ${seSpan(m.seRE)}
      <span class="result-ci">${ciLbl} ${fmtInterval(ci_disp.lb, ci_disp.ub)}</span>
    </div>
    ${logScaleRELine}${analysisScaleRELine}
    ${useTF && mAdjusted ? `<div class="result-re-adjusted">RE (adjusted): <b>${fmtEst(RE_adj_disp)}</b>${hasClusters ? ` <span class="result-note">(cluster-robust not applied to imputed studies)</span>` : ""}</div>` : ""}
    ${without ? `<div class="result-re-adjusted">${escapeHTML(without.join(": "))}</div>` : ""}
    <div class="result-stat-row">
      <span class="result-row-label">Test of pooled effect</span>
      <span class="result-stat-value">${m.dist === "t" ? `<em>t</em>(${m.df})` : "<em>z</em>"} = ${fmt(m.stat)}, <em>p</em> ${fmtPval(m.pval)}</span>
    </div>
    ${noSpreadNote(m) ? `<div class="result-method-note">${noSpreadNote(m)}</div>` : ""}
    <div class="result-stat-row">
      <span class="result-row-label">Prediction interval</span>
      <span class="result-stat-value">${isFinite(pred_disp.lb) ? fmtInterval(pred_disp.lb, pred_disp.ub) : "— (k &lt; 3)"}${hBtn("het.pred")}</span>
    </div>
    ${showLogScale && isFinite(m.predLow) ? `<div class="result-log-note">log scale: ${fmtInterval(m.predLow, m.predHigh)}</div>` : ""}
    ${analysisScaleLabel && isFinite(m.predLow) ? `<div class="result-log-note">${analysisScaleLabel}: ${fmtInterval(m.predLow, m.predHigh)}</div>` : ""}
    <div class="result-fe-secondary">
      <span class="result-label">${profile.label} (FE)</span>
      <span>${fmtEst(FE_disp)}</span>
      ${seSpan(m.seFE)}
      <span class="result-ci">${ciLbl} ${fmtInterval(feCi_disp.lb, feCi_disp.ub)}</span>
    </div>
    ${logScaleFELine}${analysisScaleFELine}
    ${robustCILine}${clesLine}<div class="result-het-group">
      <div class="result-section-label">Heterogeneity</div>
      <div class="result-het-stats">τ² = ${m.tau2Boundary ? '0.000 <span class="badge-warn" title="τ² optimizer converged at the boundary (constrained to 0)">(boundary)</span>' : fmtEst(m.tau2)} ${fmtInterval(m.tauCI[0], m.tauCI[1])}${hBtn("het.tau2")}${(m.convergence && m.convergence.converged === false) ? ' <span class="badge-warn" title="τ² estimator did not converge within the iteration limit">(did not converge)</span>' : ""} &nbsp;·&nbsp; <em>I</em>² = ${fmtPct(m.I2)} ${fmtInterval(m.I2CI[0], m.I2CI[1], fmtPct)}${hBtn("het.I2")} &nbsp;·&nbsp; <em>H</em>² = ${fmtEst(h2(m.I2))} ${fmtInterval(m.H2CI[0], m.H2CI[1])}${hBtn("het.H2")}</div>
      <div class="result-het-stats result-het-test"><em>Q</em>(${m.df}) = ${fmt(m.Q)}, <em>p</em> ${fmtPval(qPvalue(m))}${hBtn("het.Q")}</div>
    </div>
  `);
}

function _renderPubBiasPanel(ctx) {
  const { profile, egger, begg, fatpet, petpeese, fsn, tes, waap, hc,
          harbord, peters, deeks, ruecker, rueckerTau2, mAdjusted, tf, tfReason } = ctx;
  const { alpha, tfEstimator, useTF, fsnTrivial = 0.1 } = ctx.opts;

  const ciPct    = `${fmtLevel(alpha)} CI`;
  const eggerTC  = isFinite(egger.df)  ? tCritical(egger.df,  alpha) : NaN;
  const fatpetTC = isFinite(fatpet.df) ? tCritical(fatpet.df, alpha) : NaN;

  const why = (text, reason) => reason ? `${text} (${escapeHTML(reason)})` : text;
  const robustP  = (r, coef, label) => why(`${isFinite(r[`robust${coef}Z`]) ? `${robustT(r[`robust${coef}Df`], r.correction)} = ${fmt(r[`robust${coef}Z`])}, ` : ""}<em>p</em><sub>${label}</sub> ${fmtPval(r[`robust${coef}P`])}`, noRobustBiasTest(r, coef));
  const eggerRobustNote  = egger.clustersUsed  ? ` | ${robustP(egger, "Intercept", "robust")}` : "";
  const fatpetRobustNote = fatpet.clustersUsed ? ` | ${robustP(fatpet, "Slope", "FAT,rob")} · ${robustP(fatpet, "Intercept", "PET,rob")}` : "";
  const eggerStats = isFinite(egger.intercept)
    ? `intercept = ${fmtEst(egger.intercept, egger.se)}, SE = ${fmtSE(egger.se)}, ${ciPct} ${fmtInterval(egger.intercept - eggerTC * egger.se, egger.intercept + eggerTC * egger.se, fmtBy(egger.se))}, <em>t</em>(${egger.df}) = ${fmt(egger.t)}, <em>p</em> ${fmtPval(egger.p)}`
    : "intercept";

  const beggStats = isFinite(begg.tau)
    ? `τ = ${fmt(begg.tau)}, <em>z</em> = ${fmt(begg.z)}, <em>p</em> ${fmtPval(begg.p)}`
    : "τ";

  const fatStats = isFinite(fatpet.slope)
    ? `β₁ = ${fmtEst(fatpet.slope, fatpet.slopeSE)}, SE = ${fmtSE(fatpet.slopeSE)}, <em>t</em>(${fatpet.df}) = ${fmt(fatpet.slopeT)}, <em>p</em> ${fmtPval(fatpet.slopeP)}`
    : "β₁";

  const petStats = (() => {
    if (!isFinite(fatpet.intercept))
      return "—";
    if (!isFinite(fatpetTC)) return `${fmtEst(profile.transform(fatpet.intercept), fatpet.interceptSE)}, <em>p</em> ${fmtPval(fatpet.interceptP)}`;
    const lo = profile.transform(fatpet.intercept - fatpetTC * fatpet.interceptSE);
    const hi = profile.transform(fatpet.intercept + fatpetTC * fatpet.interceptSE);
    return `${fmtEst(profile.transform(fatpet.intercept), fatpet.interceptSE)}, ${seName(profile)} = ${fmtSE(fatpet.interceptSE)}, ${ciPct} ${fmtInterval(lo, hi, fmtBy(fatpet.interceptSE))}, <em>t</em>(${fatpet.df}) = ${fmt(fatpet.interceptT)}, <em>p</em> ${fmtPval(fatpet.interceptP)}`;
  })();

  const ppSrc   = petpeese.usePeese ? petpeese.peese : petpeese.fat;
  const ppTC    = isFinite(ppSrc.df) ? tCritical(ppSrc.df, alpha) : NaN;
  const ppLabel = petpeese.usePeese ? "PEESE" : "PET";
  const ppStats = (() => {
    if (!isFinite(ppSrc.intercept))
      return "—";
    if (!isFinite(ppTC)) return `${fmtEst(profile.transform(ppSrc.intercept), ppSrc.interceptSE)}, <em>p</em> ${fmtPval(ppSrc.interceptP)} [${ppLabel}]`;
    const lo = profile.transform(ppSrc.intercept - ppTC * ppSrc.interceptSE);
    const hi = profile.transform(ppSrc.intercept + ppTC * ppSrc.interceptSE);
    return `${fmtEst(profile.transform(ppSrc.intercept), ppSrc.interceptSE)}, ${seName(profile)} = ${fmtSE(ppSrc.interceptSE)}, ${ciPct} ${fmtInterval(lo, hi, fmtBy(ppSrc.interceptSE))}, <em>t</em>(${ppSrc.df}) = ${fmt(ppSrc.interceptT)}, <em>p</em> ${fmtPval(ppSrc.interceptP)} [${ppLabel}]`;
  })();

  const waapStats = (() => {
    if (!isFinite(waap.estimate)) return `— (k&lt;1)`;
    const [lo, hi] = waap.ci.map(v => profile.transform(v));
    const fb = waap.fallback ? ` <span style='color:var(--fg-muted)'>(fewer than 2: all studies used)</span>` : "";
    return `${fmtEst(profile.transform(waap.estimate))}, ${seName(profile)} = ${fmtEst(waap.se)}, ${ciPct} ${fmtInterval(lo, hi)}, <em>t</em>(${waap.df}) = ${fmt(waap.t)}, <em>p</em> ${isFinite(waap.p) ? fmtPval(waap.p) : `= — (${noWaapTest(waap)})`} | k<sub>adequate</sub> = ${waap.kAdequate}/${waap.k}${fb}`;
  })();

  const hcStats = hc.error
    ? `— (${escapeHTML(hc.error)})`
    : `${fmtEst(profile.transform(hc.beta))}, ${seName(profile)} = ${fmtEst(hc.se)}, ${ciPct} ${fmtInterval(profile.transform(hc.ci[0]), profile.transform(hc.ci[1]))} (DL τ² = ${fmtEst(hc.tau2)})`;

  document.getElementById("pubBiasStats").innerHTML = `
    &nbsp;&nbsp;${hBtn("bias.egger")}Egger: ${why(eggerStats, noBiasTest(egger))}${eggerRobustNote}<br>
    &nbsp;&nbsp;${hBtn("bias.begg")}Begg: ${why(beggStats, noBeggTest(begg))}<br>
    &nbsp;&nbsp;${hBtn("bias.fatpet")}FAT (bias): ${why(fatStats, noBiasTest(fatpet))} &nbsp;·&nbsp; PET (effect at SE→0): ${why(petStats, noBiasTest(fatpet))}${fatpetRobustNote}<br>
    &nbsp;&nbsp;${hBtn("bias.petpeese")}${petpeese.usePeese?"<b>":""}PET-PEESE (corrected): ${why(ppStats, noBiasTest(ppSrc))}${petpeese.usePeese?"</b>":""}<br>
    &nbsp;&nbsp;${hBtn("bias.fsn")}Fail-safe N (Rosenthal): ${fmtCount(fsn.rosenthal)} &nbsp;·&nbsp; ${ctx.opts.orwinProblem ? `<span class="reg-warn">⚠ ${escapeHTML(orwinNotCalculated(ctx.opts.orwinProblem))}</span>` : `Orwin (trivial = ${fsnTrivial}): ${fmtCount(fsn.orwin)}`}<br>
    &nbsp;&nbsp;${hBtn("bias.tes")}TES: ${isFinite(tes.p) ? `O = ${tes.O} | E = ${fmt(tes.E)} | <em>p</em> ${fmtPval(tes.p)} (exact, one-sided)${tes.p<0.1?" <span style='color:var(--color-warning)'>⚠ excess</span>":""}` : `— ${tes.k<2?"(k<2)":"(not available for Mantel-Haenszel or Peto)"}`}<br>
    &nbsp;&nbsp;${hBtn("bias.waap")}WAAP-WLS: ${waapStats}<br>
    &nbsp;&nbsp;${hBtn("bias.hc")}Henmi-Copas: ${hcStats}<br>
    <b>Trim &amp; Fill:</b>${hBtn("bias.trimfill")} ${useTF ? (() => {
      const problem = trimFillProblem({ useTF, tfReason, tfEstimator });
      if (problem) return `<span class="reg-warn">⚠ ${escapeHTML(problem)}</span>`;
      const k0Line = `k₀ = ${tf.length} (${tfEstimator} estimator)`;
      const adjLine = mAdjusted
        ? `, adjusted RE = ${fmtEst(profile.transform(mAdjusted.RE))}, ${seName(profile)} = ${fmtEst(mAdjusted.seRE)}, τ² = ${fmtEst(mAdjusted.tau2)}, ${ciPct} ${fmtInterval(profile.transform(mAdjusted.ciLow), profile.transform(mAdjusted.ciHigh))}`
        : "";
      return k0Line + adjLine;
    })() : "OFF"}
    <details style="margin-top:4px">
      <summary style="cursor:pointer;color:var(--fg-muted);font-size:0.9em">Additional regression tests (binary outcomes)</summary>
      <div style="margin-top:4px">
        ${[
          ["bias.harbord", "Harbord",  harbord,  "intercept"],
          ["bias.peters",  "Peters",   peters,   "slope"],
          ["bias.deeks",   "Deeks",    deeks,    "slope"],
          ["bias.ruecker", "Rücker (AS-Egger)", ruecker, "intercept"],
          ["bias.rueckertau2", "Rücker with τ² (AS-Thompson)", rueckerTau2, "slope"],
        ].map(([key, name, r, coef]) =>
          `&nbsp;&nbsp;${hBtn(key)}${name}: ${coef} = ${fmtEst(r[coef], r[coef + "SE"])} | <em>p</em> ${isFinite(r[coef + "P"])?fmtPval(r[coef + "P"]):`= — (${escapeHTML(noBiasTest(r))})`}`
        ).join("<br>\n        ")}
      </div>
    </details>
    ${biasCorrectionNote(ctx) ? `<div class="reg-note">ℹ ${escapeHTML(biasCorrectionNote(ctx))}</div>` : ""}
    ${biasLowDfNote(ctx) ? `<div class="reg-note reg-warn">⚠ ${escapeHTML(biasLowDfNote(ctx))}</div>` : ""}
    ${ctx.ivMethod ? `<div class="reg-note">ℹ ${escapeHTML(pubBiasIvNote(ctx.ivMethod))}</div>` : ""}
  `;
  _animateFresh(document.getElementById("results"));
}

// A regression, or null if it has no numbers: no fit, or a GLMM that did not converge
const _withNumbers = reg => reg && !reg.rankDeficient && !regressionProblem(reg) ? reg : null;

function _renderForestAndBubbles(ctx) {
  const { profile, m, studies, all, type, reg, ls, egger, petpeese,
          influence, baujatResult, blupResult, qqResiduals, qqLabels,
          cumResults, cumulativeStudies, excluded, softWarnings,
          tf, tfReason, begg, fatpet, fsn, tes, waap, hc,
          harbord, peters, deeks, ruecker, rueckerTau2, selResult,
          rveResult, threeLevelResult, bayesResult, sensitivityRows, profileLikResult,
          pcurve, puniform, subgroup, missingCorrelation } = ctx;
  const { mAdjusted } = ctx;
  const { method, ciMethod, alpha, isMHorPeto, isGLMM, useTF,
          selModeVal, selPreset, fsnTrivial, tfEstimator, cumulativeOrder } = ctx.opts;

  // ── Bubble plots ─────────────────────────────────────────────────────────────
  const bubbleResult = ls ? {
    tau2:        ls.tau2_mean,
    beta:        ls.beta,
    colNames:    ls.locColNames,
    modColMap:   ls.locColMap,
    modKnots:    ls.locKnots,
    modCentres:  ls.locCentres,
    Xf:          ls.Xf,
    vcov:        ls.vcov_beta,
    crit:        ls.crit,
    s2:          1,
    fitted:      ls.fitted,
    residuals:   ls.residuals,
    studiesUsed: ls.studiesUsed,
    rankDeficient: ls.rankDeficient,
    modTests:    ls.locModTests,
  } : reg;
  bubblePlotState.bubbleResult     = _withNumbers(bubbleResult);
  bubblePlotState.moderators       = moderators.filter(mod => mod.type === "continuous");
  bubblePlotState.usePartialBubble = moderators.length > 1;
  bubblePlotState.profile          = profile;
  bubblePlotState.note             = regressionBubbleNote(reg, ls);
  _drawBubblePlots();

  // ── Forest plot ───────────────────────────────────────────────────────────────
  const elForestPageSize = document.getElementById("forestPageSize");
  const rawPageSize = elForestPageSize?.value ?? "30";
  const pageSize    = rawPageSize === "all" ? Infinity : +rawPageSize;
  const forestOpts  = { ciMethod, profile, pageSize, pooledDisplay: forestPlot.poolDisplay, theme: appState.plotTheme, alpha, ciLabel: fmtLevel(alpha) + " CI" };
  const mForest     = isMHorPeto
    ? { ...m, RE: m.FE, seRE: m.seFE, tau2: 0, predLow: NaN, predHigh: NaN }
    : m;
  forestPlot.args = { studies: all, m: mForest, options: forestOpts };
  const { totalPages } = drawForest(all, mForest, { ...forestOpts, page: forestPlot.page });
  renderForestNav(totalPages);

  // ── Report args cache ─────────────────────────────────────────────────────────
  const elProfileLikScale = document.getElementById("profileLikScale");
  const cles = clesOf(type, m);

  appState.reportArgs = {
    mode: "standard",
    studies: all, m, ivMethod: ctx.ivMethod, mIV: ctx.mIV, withoutEstimated: ctx.withoutEstimated, profile, reg, ls,
    tf, egger, begg, fatpet, petpeese, fsn, tes, waap, cles, pcurve, puniform,
    harbord, peters, deeks, ruecker, rueckerTau2, hc, baujatResult,
    influence, subgroup, method, ciMethod,
    rveResult, threeLevelResult,
    rveRho: ctx.opts.rveRho, rveMode: ctx.opts.rveMode, threeLevelMethod: ctx.opts.threeLevelMethod,
    fsnTrivial, orwinProblem: ctx.opts.orwinProblem,
    permResult: permState.lastResult ?? null,
    ciLevel:   document.getElementById("ciLevel")?.value   ?? "95",
    mccMethod: document.getElementById("mccMethod")?.value ?? "none",
    useTF, tfEstimator, tfReason, mAdjusted, missingCorrelation, excluded,
    sel: selResult, selLabel: selectionLabel(selModeVal, selPreset),
    gosh: goshState.result,
    goshXAxis: document.getElementById("goshXAxis")?.value ?? "I2",
    profileLik: profileLikResult,
    profileLikXScale: elProfileLikScale?.value || "tau2",
    bayesResult, bayesReMean: m.RE,
    sensitivityRows,
    forestOptions: { ...forestOpts, m: mForest, currentPage: forestPlot.page },
    qqResiduals, qqLabels,
  };

  // ── Funnel plot ───────────────────────────────────────────────────────────────
  funnelPlot.args = [all, m, profile];
  funnelPlot.petpeese = petpeese;
  drawIfVisible("pubBiasSection", () => {
    drawFunnel(...funnelPlot.args, { contours: funnelPlot.contours, petpeese: funnelPlot.petpeese, theme: appState.plotTheme });
  });

  // ── BLUPs, Baujat, QQ, Radial, L'Abbé ────────────────────────────────────────
  const labbeTypes  = ["OR", "RR", "RD"];
  const showLabbe   = labbeTypes.includes(type);
  const showQQ      = qqResiduals.length >= 3;
  const showRadial  = studies.length >= 2 && !isMHorPeto && !isGLMM;

  blupPlot.result   = blupResult;
  blupPlot.profile  = profile;
  blupPlot.page     = 0;
  const elBlupPageSize  = document.getElementById("blupPageSize");
  const rawBlupPageSize = elBlupPageSize?.value ?? "30";
  blupPlot.pageSize = rawBlupPageSize === "all" ? Infinity : +rawBlupPageSize;
  document.getElementById("blupBlock").style.display       = blupResult ? "" : "none";
  document.getElementById("baujatPlotBlock").style.display = baujatResult ? "" : "none";
  document.getElementById("qqPlotBlock").style.display     = showQQ ? "" : "none";
  document.getElementById("radialPlotBlock").style.display = showRadial ? "" : "none";
  document.getElementById("labbeBlock").style.display      = showLabbe ? "" : "none";

  Object.assign(diagnosticsState, {
    influence, baujatResult, profile,
    qqResiduals, qqLabels,
    studies, m, type,
    showQQ, showLabbe, showRadial,
  });

  drawIfVisible("diagnosticSection", () => {
    drawInfluencePlot(influence, { theme: appState.plotTheme });
    if (blupResult) {
      const { totalPages: blupPages } = drawBlupPlot(blupResult, profile, { pageSize: blupPlot.pageSize, page: 0, theme: appState.plotTheme });
      renderBlupNav(blupPages);
    }
    drawBaujatPlot(baujatResult, profile, { theme: appState.plotTheme });
    if (showQQ)  drawQQPlot(qqResiduals, qqLabels, { theme: appState.plotTheme });
    if (showRadial) drawRadialPlot(studies, m, profile, { theme: appState.plotTheme });
    if (showLabbe) drawLabbe(studies, m, profile, { type, theme: appState.plotTheme });
  });

  // ── Cumulative meta-analysis ──────────────────────────────────────────────────
  const elCumForestPageSize = document.getElementById("cumulativeForestPageSize");
  const elCumFunnelStep     = document.getElementById("cumulativeFunnelStep");
  const elCumFunnelBlock    = document.getElementById("cumulativeFunnelBlock");
  const rawCumPageSize    = elCumForestPageSize?.value ?? "30";
  const cumForestPageSize = rawCumPageSize === "all" ? Infinity : +rawCumPageSize;
  const ciLabel = fmtLevel(alpha) + " CI";
  cumForestPlot.args          = { results: cumResults, profile, pageSize: cumForestPageSize, alpha, ciLabel };
  cumForestPlot.sourceStudies = studies.slice();
  cumForestPlot.method        = method;
  cumForestPlot.ciMethod      = ciMethod;
  cumForestPlot.alpha         = alpha;
  cumForestPlot.type          = type;
  appState.reportArgs.cumForestOptions = { results: cumResults, order: cumulativeOrder, profile, pageSize: cumForestPageSize, currentPage: 0, alpha, ciLabel };

  cumFunnelPlot.studies = cumulativeStudies;
  cumFunnelPlot.results = cumResults;
  cumFunnelPlot.profile = profile;
  elCumFunnelStep.max   = cumResults.length - 1;
  elCumFunnelStep.value = cumResults.length - 1;
  _updateCumFunnelLabel(cumResults.length - 1);
  elCumFunnelBlock.style.display = "";

  drawIfVisible("cumulativeSection", () => {
    const { totalPages: cumForestPages } = redrawCumForest(0);
    renderCumulativeForestNav(cumForestPages);
    drawCumulativeFunnel(cumulativeStudies, cumResults, profile, cumResults.length - 1, { theme: appState.plotTheme });
  });

  // ── Orchard + caterpillar plots ───────────────────────────────────────────────
  const elCatPageSize      = document.getElementById("caterpillarPageSize");
  const elCaterpillarBlock = document.getElementById("caterpillarPlotBlock");
  document.getElementById("orchardPlotBlock").style.display = "";
  caterpillarPlot.page = 0;
  const rawCatPageSize = elCatPageSize?.value ?? "30";
  const catPageSize    = rawCatPageSize === "all" ? Infinity : +rawCatPageSize;
  caterpillarPlot.args = { studies: all, m, profile, pageSize: catPageSize, alpha };
  elCaterpillarBlock.style.display = "";
  appState.reportArgs.caterpillarOptions = { ...caterpillarPlot.args, currentPage: 0 };

  drawIfVisible("altVizSection", () => {
    drawOrchardPlot(all, m, profile, { theme: appState.plotTheme, subgroup });
    const { totalPages: catPages } = redrawCaterpillar();
    renderCaterpillarNav(catPages);
  });

  // ── Risk-of-bias plots ────────────────────────────────────────────────────────
  const elRobSection = document.getElementById("robSection");
  const hasRoB = robPlotState.domains.length > 0 && studies.length > 0;
  elRobSection.style.display = hasRoB ? "" : "none";
  robOfRun = hasRoB ? { studies, domains: [...robPlotState.domains], data: _copyRatings(robPlotState.data), pageSize: _robPageSize(), page: 0 } : null;
  if (hasRoB) drawIfVisible("robSection", _drawRoBPlots);

  // ── Validation warnings + run-state badges ────────────────────────────────────
  _renderGLMMNotes();
  updateValidationWarnings(studies, excluded, softWarnings);

  _stampPanels(".results-section > summary");
  _buildJumpPill();
}

// The time of the run, at the head of these sections
function _stampPanels(selector) {
  const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  document.querySelectorAll(selector).forEach(summary => {
    let badge = summary.querySelector(".panel-run-at");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "panel-run-at";
      summary.appendChild(badge);
    }
    badge.textContent = ts;
  });
}

// The notes of the reports that a GLMM needs below the plots on screen. Empty, and hidden, for the other methods.
function _renderGLMMNotes() {
  const args = appState.reportArgs;
  if (!args) return;
  const glmm = !!args.m?.isGLMM;
  const iv = glmm || !!args.m?.isMH || !!args.m?.isPeto;   // the pooled result is not by inverse variance, unlike these plots
  const set = (id, text) => { const el = document.getElementById(id); el.textContent = text; el.hidden = !text; };
  set("forestNote",        glmm ? glmmForestNote(args.m, forestPlot.poolDisplay) : "");
  set("influencePlotNote", inverseVarianceNote(args));      // "" for a result by inverse variance
  set("baujatNote",        inverseVarianceNote(args, ""));
  set("qqNote",            inverseVarianceNote(args));
  set("cumulativeNote",    iv ? cumulativeNote(args.cumForestOptions.order, `${args.ciLevel}% CI`, { m: args.m, results: args.cumForestOptions.results }) : "");
  set("orchardNote",       glmm ? orchardNote(args) : "");
  set("pUniformNote",      glmm ? arrowNote([args.m.ciLow, args.m.ciHigh]) : "");
}

// ── All DOM writes: renders every output panel from computed results ──────────
function _renderAllResults(ctx) {
  const { profile, studies, all, m,
          influence, subgroup, reg, ls,
          pcurve, puniform, selResult } = ctx;
  const { method, ciMethod, alpha, isMHorPeto, hasClusters,
          selModeVal, selPreset } = ctx.opts;
  const { ivMethod } = ctx;          // with a GLMM: the method of the analyses that have no GLMM version, otherwise null
  const ivNote = inverseVarianceNote(ctx);

  _renderPooledPanel(ctx);
  _renderPubBiasPanel(ctx);

  // ── Influence diagnostics + subgroup ─────────────────────────────────────────
  const elInfluenceDiagTable = document.getElementById("influenceDiagTable");
  const elSubgroupSection    = document.getElementById("subgroupSection");
  const elSubgroupTable      = document.getElementById("subgroupTable");
  const influenceOpen = elInfluenceDiagTable.querySelector(".sens-block")?.open ?? true;
  const influenceHTML = buildInfluenceHTML(influence, influenceOpen, ivNote);
  const hasSubgroup   = subgroup && subgroup.G >= 2;
  const ciLevel       = fmtLevel(alpha).slice(0, -1);
  const subgroupHTML  = hasSubgroup ? buildSubgroupHTML(subgroup, profile, hasClusters, { m, studies, ciLevel }) : "";
  elInfluenceDiagTable.innerHTML = influenceHTML;
  elInfluenceDiagTable.querySelectorAll(".sens-summary").forEach(summary => {
    summary.addEventListener("click", e => { if (e.target.closest(".help-btn")) e.preventDefault(); });
  });
  elSubgroupSection.style.display = hasSubgroup ? "" : "none";
  elSubgroupTable.innerHTML = (hasSubgroup && isMHorPeto)
    ? `<p class="reg-note" style="margin:4px 0 8px">⚠ Subgroups are pooled with inverse-variance (DL) weights, not with Mantel-Haenszel or Peto.</p>` + subgroupHTML
    : subgroupHTML;
  renderStudyTable(all, m, profile, alpha);
  _animateFresh(document.getElementById("studyTable"));

  // ── Sensitivity panel (LOO) + p-curve + selection model ─────────────────────
  renderSensitivityPanel(studies, isMHorPeto ? null : m, isMHorPeto ? "DL" : method, ciMethod, profile, alpha, { isMHFallback: isMHorPeto });
  pCurvePlot.result = pcurve;
  pUniformPlot.result = puniform; pUniformPlot.m = m; pUniformPlot.profile = profile;
  renderPCurvePanel(pcurve, { theme: appState.plotTheme });
  renderPUniformPanel(puniform, m, profile, { theme: appState.plotTheme, ciLabel: `${ciLevel}% CI` });
  renderSelectionModelPanel(selResult, selectionLabel(selModeVal, selPreset), profile, ciLevel, ivMethod);

  // ── Regression panel ─────────────────────────────────────────────────────────
  if (ls) {
    appState.results.reg = null;
    appState.results.ls  = ls.rankDeficient ? null : ls;
    renderLocationScalePanel(ls, studies, alpha, locationScaleNote({ ...ctx, method }));
  } else {
    appState.results.ls  = null;
    appState.results.reg = _withNumbers(reg);
    const _allTermMods = [...moderators, ...interactions.map(ix => ({ name: ix.name }))];
    renderRegressionPanel(reg ?? {}, method, ciMethod, _allTermMods, alpha, studies, ctx.m.isMH || ctx.m.isPeto ? ivNote : "");
  }
  // Not for location-scale models or a GLMM, nor without a coefficient to test (only an intercept, if each moderator has one category)
  document.getElementById("permSection").style.display = appState.results.reg?.p > 1 && !appState.results.reg.isGLMM ? "" : "none";

  appState.results.alpha = alpha;   // of this run, for contrasts tested later

  _renderForestAndBubbles(ctx);

  // A GOSH plot of the same studies is kept, so its note must follow the method of this run
  if (goshState.result) renderGoshInfo(goshState.result, inverseVarianceNote(ctx, ""));
}

// The run in Standard mode. Returns "" or, if there are no results, the reason.
function _runStandardAnalysis() {
  showResultsOf("standard");
  forestPlot.page = 0;
  caterpillarPlot.page = 0;
  cumForestPlot.page = 0;

  const type    = document.getElementById("effectType").value;
  const profile = effectProfiles[type];

  // ── Phase 1: Parse input table ────────────────────────────────────────
  const { studies, excluded, softWarnings, missingCorrelation } = collectStudies(scaleModerators);

  if (!studies.length) {
    updateValidationWarnings(studies, excluded, softWarnings);
    return "No valid studies to analyse. See the messages below the table.";
  }

  // ── Shared settings ───────────────────────────────────────────────────
  const method        = document.getElementById("tauMethod")?.value   || "DL";
  const ciMethod      = document.getElementById("ciMethod")?.value    || "normal";
  const alpha         = getCiAlpha();
  const useTF         = document.getElementById("useTrimFill")?.checked;
  const tfEstimator   = document.getElementById("tfEstimator")?.value || "L0";
  const useTFAdjusted = document.getElementById("useTFAdjusted")?.checked;
  const isMHorPeto    = method === "MH" || method === "Peto";
  const hasClusters   = studies.some(s => s.cluster);
  const rveRho             = readRveRho();
  const rveMode            = document.getElementById("rveWeighting")?.value ?? "corr";
  const threeLevelMethod   = document.getElementById("threeLevelMethod")?.value ?? "REML";
  const clusterCorrection  = document.getElementById("clusterCorrection").value;
  const modSpec       = moderators.map(mod => ({ key: mod.name, type: mod.type, transform: mod.transform || "linear" }));
  const scaleModSpec  = scaleModerators.map(mod => ({ key: mod.name, type: mod.type, transform: mod.transform || "linear" }));
  const interactionSpec = interactions.map(ix => ({ name: ix.name, termA: ix.termA, termB: ix.termB }));
  const cumulativeOrder = document.getElementById("cumulativeOrder")?.value || "input";

  // Selection model settings (part of opts passed to runAnalysisHeadless)
  const selModeVal  = document.getElementById("selMode").value;
  const selPreset   = document.getElementById("selPreset").value;
  const selWeightFn = document.getElementById("selWeightFn").value;
  const selSides    = parseInt(document.getElementById("selSides").value, 10);
  const selDirection = document.getElementById("selDirection").value;

  // Typed settings. A value that cannot be used is NaN, and the analysis that needs it gets the reason instead of a number
  const typed = readTypedSettings();
  const [fsnTrivial, bayesMu0, bayesSigmaMu, bayesSigmaTau] = ["fsnTrivial", "bayesMu0", "bayesSigmaMu", "bayesSigmaTau"].map(id => typed.numbers[id].value);
  const { cuts: selCuts, weights: selWeights, problems } = typed;
  const reasons = pairs => pairs.filter(([, id]) => problems[id]).map(([label, id]) => `${label}: ${problems[id]}`).join(" ");
  const bayesProblem = reasons([["Prior mean μ₀", "bayesMu0"], ["Prior SD of μ, σ(μ)", "bayesSigmaMu"], ["Prior SD of τ, σ(τ)", "bayesSigmaTau"]]);
  const orwinProblem = reasons([["Threshold", "fsnTrivial"]]);
  const selProblem   = [problems.selCuts, problems.selWeights].filter(Boolean).join(" ");

  const opts = {
    method, ciMethod, alpha, type, useTF, tfEstimator, useTFAdjusted,
    isMHorPeto, hasClusters, clusterCorrection, rveRho, rveMode, threeLevelMethod, modSpec, scaleModSpec, interactionSpec, cumulativeOrder,
    selModeVal, selPreset, selWeightFn, selSides, selCuts, selWeights, selDirection,
    bayesMu0, bayesSigmaMu, bayesSigmaTau,
    fsnTrivial,
    selProblem, bayesProblem, orwinProblem,
  };

  // ── Phases 2–6: Pure computation (no DOM) ────────────────────────────
  const r = runAnalysisHeadless(studies, type, opts);
  const { m, threeLevelResult } = r;

  if (m.error) return `Error: ${m.error}`;

  // ── Convergence diagnostics ───────────────────────────────────────────
  {
    const nonConverged = [
      m.convergence,
      threeLevelResult?.convergence,
      r.reg?.convergence,
      r.ls?.convergence?.reason === "singular_hessian" ? null : r.ls?.convergence,       // not the search failed: there are no SEs of γ, and the panel says why
      r.selResult?.convergence,
    ].filter(c => c && c.converged === false);
    if (nonConverged.length) {
      const isRegression = c => c.source === "GLMM" && c === r.reg?.convergence;
      const sources = nonConverged.map(c => isRegression(c) ? "GLMM meta-regression" : c.source);
      console.warn("[FOSMA] Optimizer did not converge:",
        nonConverged.map(c => isRegression(c) ? regressionProblem(r.reg).text : c.source === "GLMM" ? convergenceBadge(c).text : `${c.source} (${c.iters}/${c.maxIters} iters)`).join("; "));
      showConvergenceToast(sources);
    }
  }

  showFreshResults();
  _dropOldGosh(studies, profile);

  // ── Phase 7: Render all output panels ─────────────────────────────────
  _renderAllResults({
    ...r,
    excluded, softWarnings, missingCorrelation,
  });

  return "";
}

// ── Thin coordinator ──────────────────────────────────────────────────────────
// A GLMM fits its model once for each study that is left out or added: with many studies a run takes seconds
const GLMM_MANY = 100;
const _slowNote = (method, k) => method === "GLMM" && k >= GLMM_MANY ? "With a GLMM and this many studies, this can take a while." : "";
function _standardRunNote() {
  return document.getElementById("tauMethod").value === "GLMM" ? _slowNote("GLMM", _rowsInUse().length) : "";
}

async function runAnalysis() {
  if (_analysisRunning) return false;
  _analysisRunning = true;
  const _runBtn = document.getElementById("run");
  if (_runBtn) { _runBtn.disabled = true; _runBtn.innerHTML = "Running\u2026"; }
  let problem = "The analysis stopped with an unexpected error.";
  try {
    await whileBusy("Calculating\u2026", () => {
      scheduleSave();
      _hideCsvWarning();
      document.getElementById("convergenceToast").hidden = true;   // of the run before
      // In every mode: GOSH and the permutation test belong to the results that are replaced now. A switch of mode alone
      // stops neither: until the next run those results are still shown, and are still what a report is made of
      _stopGosh();
      _clearPermResults();
      if (!_rowsInUse().length) {
        modeActions().validate();
        problem = NOTHING_TO_RUN;
      } else problem = modeActions().run();
    }, modeActions().runNote());
    return !problem;
  } finally {
    if (problem) clearResults(problem);
    _analysisRunning = false;
    if (_runBtn) { _runBtn.disabled = false; _runBtn.textContent = 'Run'; }
    announce(problem || "Analysis complete.");
  }
}
