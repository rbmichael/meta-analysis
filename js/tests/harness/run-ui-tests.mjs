// =============================================================================
// run-ui-tests.mjs — loads index.html and ui.js in jsdom and clicks through runs
//
//   node js/tests/harness/run-ui-tests.mjs             (also part of run_tests.mjs, as its own process)
//
// Tests what a second run leaves behind from the first: results of other data must not stay on
// screen or reach the report. The table is filled with the example data of the effect type.
// =============================================================================
import { $, until, choose, cell, fill, run, report, chk, finish } from "./ui-test-env.mjs";

const gosh = async () => { $("goshRun").click(); await until("GOSH", () => $("goshPlotBlock").style.display !== "none"); };
const goshShown = () => $("goshPlotBlock").style.display !== "none" && $("goshInfo").innerHTML !== "";

console.log("--- GOSH ---");
fill("SMD");
await run();
chk("not in the report before it is computed", !(await report()).includes("(GOSH) plot, k = "));
await gosh();
chk("in the report once computed", (await report()).includes("(GOSH) plot, k = "));
choose("ciLevel", "90");
await run();
chk("kept when only the CI level changes", goshShown() && (await report()).includes("(GOSH) plot, k = "));
const old = cell(1, 1).value;
cell(1, 1).value = String(Number(old) * 1.5);
await run();
chk("removed when a study changes", !goshShown() && !$("goshEmptyState").hidden && !(await report()).includes("(GOSH) plot, k = "));
const k = $("inputTable").rows.length - 1;
$("inputTable").rows[1].remove();
await gosh();
chk("uses the analysed studies, not later edits of the table", $("goshInfo").textContent.includes(`${k} studies`));
fill("OR");
await run();
chk("removed when the effect type changes", !goshShown() && !(await report()).includes("(GOSH) plot, k = "));

console.log("--- Settings ---");
$("fsnTrivial").value = "0.2";
$("fsnDirection").value = "positive";
await run();
chk("fail-safe N settings in the report", (await report()).includes("trivial = 0.2, dir = positive"));

console.log("--- Plots ---");
chk("L'Abbé plot in the report for OR", (await report()).includes("Abbé plot of event rates"));
fill("SMD");
await run();
chk("no L'Abbé plot in the report for SMD after OR", !(await report()).includes("Abbé plot of event rates"));

finish("user interface tests");
