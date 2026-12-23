// =============================================================================
// run-ui-numbers.mjs — numbers on screen and in the reports against R, through the real page
//
//   node js/tests/harness/run-ui-numbers.mjs           (also part of run_tests.mjs, as its own process)
//
// Data are typed into the table. Unless noted, they are the BCG trials (metadat::dat.bcg, odds ratios) and the expected
// values come from metafor 5.2-1; the R call is given with each test. Never copy an expected value from the app.
// =============================================================================
import { $, window, until, cell, modCell, modColumns, choose, fill, addModerator, removeTag, upload, run, download, report,
         screenText, htmlText, wordText, reportPlots, chk, finish } from "./ui-test-env.mjs";

// d <- escalc("OR", ai=tpos, bi=tneg, ci=cpos, di=cneg, data=dat.bcg); columns: a, b, c, d, ablat, year
const BCG = [[4,119,11,128,44,1948], [6,300,29,274,55,1949], [3,228,11,209,42,1960], [62,13536,248,12619,52,1977], [33,5036,47,5761,13,1973],
  [180,1361,372,1079,44,1953], [8,2537,10,619,19,1973], [505,87886,499,87892,13,1980], [29,7470,45,7232,27,1968], [17,1699,65,1600,42,1961],
  [186,50448,141,27197,18,1974], [5,2493,3,2338,33,1969], [27,16886,29,17825,33,1976]];
const ablat = BCG.map(r => r[4]), year = BCG.map(r => r[5]);
const bcg = (cluster = () => "") => BCG.map((r, i) => [`Trial ${i + 1}`, ...r.slice(0, 4), "", cluster(i)]);
// Same text on screen and in both reports. Cells are separated by " | " in the reports, by spaces on screen.
const inReports = async (label, ...texts) => {
  const html = htmlText(await report()), word = await wordText();
  for (const t of texts) chk(`${label}: ${t}`, html.includes(t) && word.includes(t), `HTML ${html.includes(t)}, Word ${word.includes(t)}`);
};
const row = (id, first) => [...$(id).querySelectorAll("tr")].map(r => [...r.cells].map(c => c.textContent.replace(/\s+/g, " ").trim())).find(c => c[0] === first)?.join(" ");
const session = async () => JSON.parse((await download("saveSession")).replace(/^\uFEFF/, ""));
const level = l => choose("ciLevel", l);

console.log("--- Moderators read from their own column ---");
// rma(yi, vi, mods = ~ year, data = d): b = 0.0306, se = 0.0164
const YEAR = /^year 0\.031 0\.016 /;
fill("OR", bcg());
addModerator("ablat", ablat);
addModerator("year", year);
await run();
removeTag("modTags", "ablat");
chk("removing a moderator by its tag removes its column", modColumns().join() === "year", modColumns());
await run();
chk("  and the regression uses the remaining one", YEAR.test(row("regressionPanel", "year")), row("regressionPanel", "year"));
removeTag("modTags", "year");
addModerator("ablat", ablat, "scaleMod");
addModerator("year", year);
const saved = (await session()).studies[0].moderators;
chk("a scale moderator before it does not shift the saved values", saved.year === "1948", JSON.stringify(saved));
removeTag("scaleModTags", "ablat");
chk("removing a scale moderator removes its column", modColumns().join() === "year", modColumns());
await run();
chk("  and the regression uses the right column", YEAR.test(row("regressionPanel", "year")), row("regressionPanel", "year"));
addModerator("year", year, "scaleMod");
removeTag("scaleModTags", "year");
chk("a column that the regression still uses stays", modColumns().join() === "year" && modCell(1, "year").value === "1948", modColumns());

console.log("--- Contrast after a change of the CI level ---");
// predict(rma(yi, vi, mods = ~ ablat), newmods = 1, intercept = FALSE) = the coefficient, 95% CI
removeTag("modTags", "year");
addModerator("ablat", ablat);
await run();
level("90");
const contrast = $("regressionPanel").querySelector(".contrast-section");
contrast.querySelectorAll(".contrast-weight")[1].value = "1";
contrast.querySelector(".contrast-test-btn").click();
const shownContrast = contrast.querySelector(".contrast-result").textContent.replace(/\s+/g, " ");
chk("keeps the level of the run", shownContrast.includes("95% CI") && shownContrast.includes("[-0.044, -0.019]"), shownContrast);
level("95");
removeTag("modTags", "ablat");

console.log("--- RVE with ρ = 0 ---");
// robust(rma(yi, vi, data = d, method = "FE"), cluster = rep(1:5, length.out = 13)): independent within clusters
fill("OR", bcg(i => `c${i % 5}`));
choose("rveRho", "0");
await run();
chk("is calculated with 0, not 0.8", screenText("rveSummary").includes("ρ=0.00") && screenText("rveSummary").includes("[0.306, 1.368]"), screenText("rveSummary"));
await inReports("report", "[0.306, 1.368]");
chk("is saved as 0", (await session()).settings.rveRho === 0);
choose("rveRho", "0.8");

console.log("--- Confidence level of the sensitivity tables ---");
// leave1out(rma(yi, vi, data = d, level = 90), transf = exp); rma(yi, vi, data = d, method = "DL", level = 90)
fill("OR", bcg());
for (const [l, loo, dl] of [["90", ["0.479", "0.347", "0.661"], ["0.474", "0.345", "0.650"]], ["99", ["0.479", "0.289", "0.794"], ["0.474", "0.289", "0.777"]]]) {
  level(l);
  await run();
  chk(`${l}% leave-one-out on screen`, row("sensitivityPanel", "Trial 1")?.includes(loo.join(" ")), row("sensitivityPanel", "Trial 1"));
  await inReports(`${l}%`, `Trial 1 | ${loo.join(" | ")}`, `| ${dl.join(" | ")}`);
}

console.log("--- Confidence level of the plots ---");
// Half-widths are qnorm(1 - alpha/2) * sqrt(vi). The scale of the x-axis follows from the positions of two studies.
const Y = [["a", 0.10, 0.04], ["b", 0.62, 0.05], ["c", 0.35, 0.02], ["d", -0.20, 0.06], ["e", 0.90, 0.05], ["f", 0.41, 0.03], ["g", 0.15, 0.03], ["<i>h</i>", 0.55, 0.04]];
const Z = { 90: 1.644854, 95: 1.959964, 99: 2.575829 };
const byEffect = [...Y].sort((a, b) => b[1] - a[1]);
// critical value drawn for the study with the largest effect
const drawnZ = (svg, width) => {
  const attr = (el, name) => Number(el.getAttribute(name));
  const lines = [...svg.querySelectorAll(`line[stroke-width="${width}"]`)].filter(l => attr(l, "y1") === attr(l, "y2") && attr(l, "x1") !== attr(l, "x2"));
  const mid = l => (attr(l, "x1") + attr(l, "x2")) / 2;
  const pxPerUnit = (mid(lines[0]) - mid(lines[1])) / (byEffect[0][1] - byEffect[1][1]);
  return (attr(lines[0], "x2") - attr(lines[0], "x1")) / 2 / pxPerUnit / Math.sqrt(byEffect[0][2]);
};
const tooltipOf = el => { el?.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true })); return screenText("tooltip"); };
fill("GENERIC", Y.map(r => [...r, "", ""]));
for (const l of ["90", "99"]) {
  level(l);
  await run();
  $("cumulativeSection").open = true;                                    // draws the plot
  await until("cumulative plot", () => !$("cumulativeSection").dataset.dirty);
  const lastStep = tooltipOf([...$("cumulativePlot").querySelectorAll("rect[fill=transparent]")].at(-1));
  chk(`${l}% named in the tooltip of the cumulative plot`, lastStep.includes(`${l}% CI`), lastStep);
  const html = await report();
  for (const [heading, width] of [["Caterpillar Plot", "1.4"], ["BLUPs", "1.5"]]) {
    const z = drawnZ(reportPlots(html, heading)[0], width);
    chk(`${l}% intervals in the plot: ${heading}`, Math.abs(z - Z[l]) < 0.001, z);
  }
  if (l === "90") {
    chk("study names are text, not HTML, in the tooltips of the cumulative plot", lastStep.includes("<i>h</i>"), lastStep);
    const qq = [...$("qqPlot").querySelectorAll("circle.qq-pt")].map(tooltipOf);
    chk("  and of the Q-Q plot", qq.some(t => t.includes("<i>h</i>")), qq.join(" / "));
  }
}

console.log("--- Mantel-Haenszel and Peto ---");
// rma.mh(..., measure = "OR", level = 90), rma.peto(..., level = 99); leave1out(rma(yi, vi, method = "DL")) - pooled
fill("OR", bcg());
for (const [method, l, name, pooled] of [["MH", "90", "Mantel-Haenszel", "Pooled (MH) | 0.623 | 0.041 | [0.582, 0.666] | 100%"], ["Peto", "99", "Peto", "Pooled (Peto) | 0.622 | 0.041 | [0.560, 0.691] | 100%"]]) {
  choose("tauMethod", method);
  level(l);
  await run();
  const [, est, se, ci] = pooled.split(" | "), onScreen = row("studyTable", `Pooled (${method})`);
  chk(`${method} on screen`, onScreen === `Pooled (${method}) ${est} ${ci.replace(/[[\],]/g, "")} ${se} 100%`, onScreen);
  await inReports(method, pooled, `Pooled by the ${name} method (fixed effect).`, `Inverse-variance (DL) pooling, not ${name}.`, `${method} Weight (%)`);
  const html = await report(), text = htmlText(html);
  chk(`${method}: no random-effects label or estimator in the report`, !/Pooled \(RE\)|RE Weight|estimated by/.test(text));
  chk(`${method}: leave-one-out difference in the report`, /Trial 1( \*)? \| 0\.478 \|[^+]*\| \+0\.005 \|/.test(text), text.match(/Trial 1( \*)? \| 0\.478.{70}/)?.[0]);
  const forest = reportPlots(html, "Forest Plot")[0].textContent;
  chk(`${method}: pooled estimate in the forest plot of the report`, forest.includes(`${est} ${ci}`), forest.slice(-120));
}
choose("tauMethod", "REML");
level("95");

console.log("--- Paired designs without r ---");
// escalc("MC", ..., ri = 0.5) or ri = 0, then rma(yi, vi): 3.168 (SE 1.055) or 3.136 (SE 1.041)
const PRE = [[10, 2.2, 12, 2.0, 30], [11, 3.1, 15, 3.5, 40], [8, 2.0, 9, 1.8, 25], [13, 4.0, 20, 4.5, 50], [12, 2.4, 14, 2.5, 35]];
const paired = r => PRE.map((v, i) => [`Study ${i + 1}`, ...v, r, "", ""]);
const WARNING = "missing correlation (r). Assumed r = 0.5";
fill("MD_paired", paired(""));
await run();
chk("a blank r is 0.5", screenText("results").includes("3.168") && screenText("results").includes("SE = 1.055"), screenText("results").slice(0, 120));
chk("  with a warning", screenText("results").includes(WARNING));
await inReports("blank r", "3.168");
fill("MD_paired", paired("0"));
await run();
chk("r = 0 is 0", screenText("results").includes("3.136") && screenText("results").includes("SE = 1.041"), screenText("results").slice(0, 120));
chk("  without a warning", !screenText("results").includes(WARNING));
for (const type of ["SMD_paired", "SMCC"]) {
  fill(type, paired(""));
  await run();
  chk(`warning for ${type}`, screenText("results").includes(WARNING));
}

console.log("--- CSV export and import ---");
fill("GENERIC", Y.map((r, i) => [i ? r[0] : "=1+1", ...r.slice(1), "", ""]));
cell(2, 1).value = "-1.5e-3";
const csv = await download("export");
chk("negative numbers stay numbers", csv.includes("\nd,-0.2,0.06,") && csv.includes("\nb,-1.5e-3,"), JSON.stringify(csv));
chk("text that starts a formula is quoted", csv.includes("\n'=1+1,"));
const tableValues = () => [...$("inputTable").rows].slice(1).map(r => [...r.querySelectorAll("input")].map(i => i.value).join()).join("\n");
const before = tableValues();
for (const [label, text] of [["the exported file", csv], ["a file from version 1.3.1", csv.replace("d,-0.2", "d,'-0.2").replace("b,-1.5", "b,'-1.5")]]) {
  fill("GENERIC", [["x", 1, 1, "", ""]]);
  await upload("csvFile", "data.csv", text);
  $("previewImport").click();
  chk(`importing ${label} gives the same table`, tableValues() === before, tableValues());
}

finish("tests of numbers on screen and in reports");
