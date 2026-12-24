// =============================================================================
// run-ui-sweep.mjs — no "undefined", "NaN" or "[object" in any output, for every effect type
//
//   node js/tests/harness/run-ui-sweep.mjs [part parts]     (slow, so run_tests.mjs runs it in parts, each its own process)
//
// Runs the example data of each type with groups, clusters and trim-and-fill, and reads the page and both reports, plots included.
// =============================================================================
import { $, window, choose, fill, fillMV, run, report, download, chk, finish } from "./ui-test-env.mjs";
import { effectProfiles } from "../../core/profiles.js";

const [part, parts] = process.argv[2] ? process.argv.slice(2).map(Number) : [1, 1];
const BAD = /undefined|NaN|\[object|Infinity/;
const find = s => { const m = s.match(BAD); return m && s.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, " "); };
const check = async name => {
  const page = document.createElement("div");
  page.innerHTML = $("outputSection").innerHTML;
  const found = Object.entries({ screen: page.innerHTML, HTML: await report(), Word: await download("exportReportDOCX") }).map(([k, s]) => [k, find(s)]).filter(([, x]) => x);
  chk(name, !found.length, found.map(([k, x]) => `${k}: ${x}`).join("\n            "));
};

const trimFillOn = () => {
  $("useTrimFill").checked = true;
  $("useTrimFill").dispatchEvent(new window.Event("change", { bubbles: true }));
};
trimFillOn();
for (const type of Object.keys(effectProfiles).filter((_, i) => i % parts === part - 1)) {
  fill(type, effectProfiles[type].exampleData.map((row, i) => [...row.slice(0, 1 + effectProfiles[type].inputs.length), i % 2 ? "a" : "b", `c${i >> 1}`]));
  await run();
  await check(type);
  if (["OR", "IRR", "PLO", "IR"].includes(type)) {
    choose("tauMethod", "GLMM");
    await run();
    if (!$("results").textContent.includes("(GLMM)")) chk(`${type}, GLMM: there is a result`, false, $("inputStaleBadge").textContent);
    await check(`${type}, GLMM`);
    choose("tauMethod", "REML");
    trimFillOn();                              // a GLMM has none
  }
}
if (part === parts) for (const struct of ["CS", "Diag", "UN"]) {
  choose("mvStruct", struct);
  fillMV([1, 2, 3, 4, 5, 6].flatMap(s => ["a", "b"].map(o => [s, o, (s % 3) / 5 + (o === "a" ? .2 : .5), .02 + s / 200])));
  await run();
  await check(`Multivariate, ${struct}`);
}
finish(`effect types without invalid text${parts > 1 ? `, part ${part} of ${parts}` : ""}`);
