// =============================================================================
// ui-settings.js — typed settings: one reader, and one way to show at the field that its value cannot be used
//
// A value that cannot be used is never replaced by another one. The field keeps what was typed, the analysis that needs
// it gives no numbers and says why, and the other analyses go on. The limits of a number field are its data-min and
// data-max attributes. Number fields are text fields: a number field of the browser shows text that it does not give
// to the page (its value is ""), so what was typed could be neither told apart from an empty field nor saved.
// =============================================================================

import { selectionInputError } from "../stats/analysis.js";

const NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/;    // with a decimal point or a decimal comma
const THOUSANDS = /^[+-]?[1-9]\d{0,2},\d{3}$/;                       // such as 1,000: a thousand, or one with three decimals

// → { value, problem }. problem is "" if the value can be used; otherwise value is NaN.
export function parseNumber(text, { min = -Infinity, max = Infinity } = {}) {
  const s = String(text).trim();
  const no = problem => ({ value: NaN, problem });
  if (s === "") return no("Enter a number.");
  const t = s.replace(/−/g, "-");                                        // a real minus sign, as our help texts print it
  if (!NUMBER.test(t)) return no(`“${s}” is not a number.`);
  if (THOUSANDS.test(t)) return no(`“${s}” is not clear: type ${s.replace(",", "")} or ${s.replace(",", ".")} with a point.`);
  const value = Number(t.replace(",", "."));
  if (!isFinite(value)) return no(`“${s}” is too large.`);
  if (value < min || value > max)
    return no(isFinite(min) && isFinite(max) ? `Must be between ${min} and ${max}.` : isFinite(min) ? `Must be ${min} or more.` : `Must be ${max} or less.`);
  return { value, problem: "" };
}

export const readNumber = input => parseNumber(input.value, {
  min: input.dataset.min === undefined ? -Infinity : Number(input.dataset.min),
  max: input.dataset.max === undefined ?  Infinity : Number(input.dataset.max),
});

// Shows the problem below the field, and takes it away again if it is "". The text is linked to the field for screen readers.
export function showFieldProblem(input, problem) {
  const id = `${input.id}Problem`;
  let note = document.getElementById(id);
  if (!note) {
    if (!problem) return;
    note = document.createElement("span");
    note.id = id;
    note.className = "field-problem";
    note.setAttribute("role", "alert");
    (input.closest("label") ?? input).after(note);             // outside the label, so that it is not part of the field's name
  }
  if (note.textContent !== problem) note.textContent = problem;
  note.hidden = !problem;
  if (problem) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", id);
  } else {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
  }
}

// The cutpoints and weights of the selection model, as far as the chosen mode uses them.
// → { cuts, weights, problems: { selCuts, selWeights } }
export function parseSelectionLists({ mode, preset, weightFn, cutsText, weightsText }) {
  const custom = mode === "sensitivity" && preset === "custom";
  const usesCuts = custom || (mode !== "sensitivity" && weightFn === "stepfun");
  const tokens = text => text.split(",").map(s => s.trim());
  const numbers = text => tokens(text).map(t => parseNumber(t).value);
  let cuts = [], weights = [], cutsProblem = "", weightsProblem = "";

  if (usesCuts) {
    cuts = numbers(cutsText);
    const bad = tokens(cutsText).find((_, i) => isNaN(cuts[i]));
    if (!cutsText.trim()) cutsProblem = "Enter the cutpoints, separated by commas.";
    else if (bad === "") cutsProblem = "Cutpoints: there is an empty entry next to a comma.";
    else if (bad !== undefined) cutsProblem = `Cutpoints must be numbers with a decimal point, separated by commas: “${bad}” is not a number.`;
    else {
      // The last interval ends at p = 1, which may be left out
      if (cuts.every(c => c < 1)) cuts.push(1);
      cutsProblem = selectionInputError(cuts, null) ?? "";
    }
  }
  if (custom) {
    weights = numbers(weightsText);
    if (!weightsText.trim()) weightsProblem = "Enter one weight per p-value interval, separated by commas.";
    else if (!cutsProblem) weightsProblem = selectionInputError(cuts, weights) ?? "";
  }
  return { cuts, weights, problems: { selCuts: cutsProblem, selWeights: weightsProblem } };
}
