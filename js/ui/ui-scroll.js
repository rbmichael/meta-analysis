// =============================================================================
// ui-scroll.js — boxes that scroll: a sign that there is more, and reachable with the keyboard
// Leaf module: no imports.
//
// A table that is wider than its place scrolls inside a box of its own, and the page does not. While such a box has more
// than it shows, it fades out on that side, can be focused and has a name. A new box that may scroll goes into BOXES.
// =============================================================================

// [selector, name]. A name of null: the box has a role and a name of its own.
const BOXES = [
  ["#inputTableWrap", "Study data table"],
  ["#mvTableScroll", "Multivariate data table"],
  ["#netTableScroll", "Network data table"],
  [".preview-table-wrap", "Rows of the file"],
  ["#robDataGrid", null],
  ["#jumpPill", null],
  ["#results", "Summary of the results"],
  ["#studyTable", "Table of the individual studies"],
  ["#subgroupTable", "Subgroup table"],
  ["#bayesSummary", "Bayesian summary"],
  ["#bayesSensitivity", "Prior sensitivity table"],
  [".sens-block", "Table"],
  ["#influenceDiagTable", "Influence diagnostics table"],
  ["#regressionPanel", "Meta-regression tables"],
  [".net-scroll", "Table"],
  [".about-table-wrap", "Table"],
  [".guide-topic-body pre", "Formula"],
  [".plot-scroll", "Plot"],
];
const FOCUSABLE = "a[href], button, input:not([type=hidden]), select, textarea, summary";

// A plot is not scaled down further than to this part of its size: its text is 9 to 12 px high at full size
const PLOT_MIN = 0.8;
function plotMin(box) {
  const width = +box.querySelector(":scope > svg")?.getAttribute("width");
  const min = width > 0 ? `${Math.round(width * PLOT_MIN)}px` : "";
  if (box.style.getPropertyValue("--plot-min") !== min) box.style.setProperty("--plot-min", min);
}

const setAttr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };

// The words that tell boxes of one kind apart: their own heading, or the one above them
function heading(box) {
  let el = box.querySelector(":scope > summary");
  for (let e = box; !el && e; e = e.parentElement) {
    for (let s = e.previousElementSibling; s && !el; s = s.previousElementSibling) if (/^H[2-4]$/.test(s.tagName)) el = s;
  }
  const text = el ? [...el.childNodes].filter(n => n.nodeName !== "BUTTON").map(n => n.textContent).join("").trim() : "";
  // The second formula of a topic, and those after it, are numbered
  const nth = box.tagName === "PRE" ? [...box.parentElement.querySelectorAll(":scope > pre")].indexOf(box) : 0;
  return nth > 0 ? `${text}, ${nth + 1}` : text;
}

function fade(box) {
  const rest = box.scrollWidth - box.clientWidth;
  box.classList.toggle("scroll-more-left", rest > 1 && box.scrollLeft > 1);
  box.classList.toggle("scroll-more-right", rest > 1 && box.scrollLeft < rest - 1);
}

function look(box, name) {
  if (box.matches(".plot-scroll")) { plotMin(box); name = box.querySelector("svg > title")?.textContent || name; }
  fade(box);
  // Without a control inside, a box that scrolls up and down needs the focus too, or the keys cannot reach what is below
  const sideways = box.scrollWidth - box.clientWidth > 1;
  const downwards = box.scrollHeight - box.clientHeight > 1 && /auto|scroll/.test(window.getComputedStyle(box).overflowY)
    && !box.querySelector(FOCUSABLE);
  if (sideways || downwards) {
    if (box.id === "jumpPill") return;                              // only buttons, which scroll into view when focused
    setAttr(box, "data-scrollbox", "");
    setAttr(box, "tabindex", "0");
    if (name !== null) {
      setAttr(box, "role", "region");
      const which = box.matches(".sens-block, .about-table-wrap, .net-scroll, pre") ? heading(box) : "";
      setAttr(box, "aria-label", `${name}${which ? `: ${which}` : ""}, scrolls`);
    }
  } else if (box.hasAttribute("data-scrollbox")) {
    for (const attr of ["data-scrollbox", "tabindex"]) box.removeAttribute(attr);
    if (name !== null) for (const attr of ["role", "aria-label"]) box.removeAttribute(attr);
  }
}

/** Looks after the boxes of BOXES for as long as the page is open */
export function watchScrollBoxes() {
  if (!window.ResizeObserver) return;                               // nothing has a size there
  const all = () => BOXES.flatMap(([selector, name]) => [...document.querySelectorAll(selector)].map(box => [box, name]));
  const seen = new WeakSet();
  let queued = false;
  const soon = () => {
    if (queued) return;
    queued = true;
    window.setTimeout(() => {                                       // once for all changes made in one go
      queued = false;
      for (const [box, name] of all()) {
        // A box changes size with the window and with its panel, its content with what is written into it
        for (const el of [box, ...box.children]) if (!seen.has(el)) { seen.add(el); sizes.observe(el); }
        look(box, name);
      }
    }, 0);
  };
  const sizes = new window.ResizeObserver(soon);
  new window.MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open", "hidden", "style", "width"] });
  document.addEventListener("scroll", e => { if (e.target.classList?.contains("scroll-more-left") || e.target.classList?.contains("scroll-more-right")) fade(e.target); },
    { capture: true, passive: true });
  soon();
}
