// =============================================================================
// run-ui-reports.mjs — what the screen says must also be in the HTML and Word reports
//
//   node js/tests/harness/run-ui-reports.mjs           (also part of run_tests.mjs, as its own process)
//
// One block per bug found on 2026-12-23. The numbers themselves are tested in run-ui-datasets.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, choose, fill, addModerator, removeTag, run, report, screenText, htmlText, wordText, reportPlots, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const bcg = REF.bcg.counts.map((c, i) => [`T${i + 1}`, ...c, "", ""]);
const reports = async () => [htmlText(await report()), await wordText()];
const both = async test => (await reports()).every(test);

console.log("--- Moderators named like an internal field ---");
const OR = `${Math.exp(REF.bcg.OR["95"].RE[0]).toFixed(3)} SE = ${REF.bcg.OR["95"].RE[1].toFixed(3)}`;
for (const name of ["vi", "yi", "se", "w", "cluster", "group", "label", "a", "filled"]) {
  fill("OR", bcg);
  addModerator(name, bcg.map((_, i) => i + 1));
  await run();
  chk(`${name}: the pooled estimate stays the same and the moderator is used`, screenText("results").includes(OR) && screenText("regressionPanel").includes(` ${name} `), screenText("results").slice(0, 150));
  removeTag("modTags", name);
}

console.log("--- Bubble plots ---");
const bubbles = () => [...document.querySelectorAll("#regressionSection svg, [id*=ubble] svg")];
fill("OR", bcg);
addModerator("ablat", REF.bcg.ablat);
$("modType").value = "categorical"; addModerator("alloc", REF.bcg.alloc); $("modType").value = "poly2";
addModerator("size", bcg.map((_, i) => i % 5)); $("modType").value = "linear";
await run();
const clean = svgs => svgs.length > 0 && !svgs.some(s => /NaN|undefined/.test(s.outerHTML));
chk("line and band with a categorical and a quadratic moderator", clean(bubbles()) && bubbles().every(s => s.querySelectorAll("path").length > 2), bubbles().map(s => s.querySelectorAll("path").length).join());
chk("the same in the report", !/<svg[^]*?NaN[^]*?<\/svg>/.test(await report()));
removeTag("modTags", "size"); removeTag("modTags", "alloc");
addModerator("x", bcg.map((_, i) => i * i % 7));
$("interactTermA").value = "ablat"; $("interactTermB").value = "x"; $("addInteraction").click();
await run();
chk("no invalid numbers with an interaction", clean(bubbles()));
for (const name of ["ablat", "x"]) removeTag("modTags", name);

console.log("--- Reports ---");
fill("GENERIC", Array.from({ length: 40 }, (_, i) => [`S${i + 1}`, i === 7 ? 6 : Math.round(1000 * Math.sin(i * 1.7)) / 1000 + .3, .03 + i / 1000, "", ""]));
await run();
const html = await report();
for (const plot of ["BLUPs", "Caterpillar Plot", "Cumulative Forest Plot"]) chk(`40 studies: ${plot} has every page`, reportPlots(html, plot).length === 2, reportPlots(html, plot).length);

const [text, word] = [htmlText(html), await wordText()], infl = screenText("influenceDiagTable");
const k = 40, limits = `CovRatio outside [${(1 - 1 / k).toFixed(3)}, ${(1 + 1 / k).toFixed(3)}]`;
const count = (t, flag) => t.split(flag).length - 1;
chk("CovRatio: low and high values told apart, as on screen", ["Lo-CovRatio", "Hi-CovRatio"].every(f => count(infl, f) > 0 && count(infl, f) === count(text, f) && count(text, f) === count(word, f)),
  ["Lo-CovRatio", "Hi-CovRatio"].map(f => `${f} ${[infl, text, word].map(t => count(t, f))}`).join("; "));
chk("CovRatio: both limits", [infl, text, word].every(t => t.includes(limits)), limits);

chk("prior sensitivity table", await both(t => t.includes("Prior Sensitivity Analysis")));
chk("tables numbered in the order they appear", [...text.matchAll(/Table (\d+) \|/g)].every((m, i) => +m[1] === i + 1), [...text.matchAll(/Table (\d+) \|/g)].map(m => m[1]).join());

for (const type of ["IRD", "IRSD", "AHW", "OR", "MD"]) {
  fill(type);
  await run();
  const shown = screenText("studyTable").includes("SE (transformed)");
  chk(`${type}: SE ${shown ? "" : "not "}called transformed, as on screen`, await both(t => t.includes("SE (transformed)") === shown));
}

const paired = [[10, 2.2, 12, 2.0, 30], [11, 3.1, 15, 3.5, 40], [8, 2.0, 9, 1.8, 25], [13, 4.0, 20, 4.5, 50], [12, 2.4, 14, 2.5, 35]];
const says = t => /assumed r = 0\.5/i.test(t);
for (const r of ["", 0.6]) {
  fill("MD_paired", paired.map((v, i) => [`S${i + 1}`, ...v, r, "", ""]));
  await run();
  chk(r === "" ? "blank r: the reports say that 0.5 was assumed" : "no such message when r is given", says(screenText("results")) === (r === "") && await both(t => says(t) === (r === "")), screenText("results").slice(0, 200));
}

finish("tests of what the reports say");
