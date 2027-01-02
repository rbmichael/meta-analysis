// =============================================================================
// run-ui-plots.mjs — what the plots say, the keys on their points, and the GOSH and permutation workers
//
//   node js/tests/harness/run-ui-plots.mjs          (also part of run_tests.mjs, as its own process)
//
// Weights are compared with metafor's weights() in ui_reference.json. There are no workers in Node, so `Worker` is a
// stand-in here that runs the real worker files. While `hold` is true it does not answer, as a worker that is still busy.
// =============================================================================
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { $, window, until, choose, fill, fillMV, fillNetwork, addModerator, cell, modCell, upload, run, report, download, screenText, htmlText, reportPlots, chk, finish } from "./ui-test-env.mjs";

const { bcg } = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const rows = bcg.counts.map((c, i) => [`T${i + 1}`, ...c, "", ""]);
const texts = id => [...$(id).querySelectorAll("text")].map(t => t.textContent);
const tick = async id => { $(id).checked = !$(id).checked; $(id).dispatchEvent(new window.Event("change", { bubbles: true })); };
const near = (a, b, tol = 0.01) => Math.abs(a - b) < tol;

console.log("--- Forest plot: weights ---");
const weights = svg => [...svg.querySelectorAll("text")].map(t => t.textContent).filter(t => /^[\d.]+%$/.test(t));
const pct = list => [...list.map(w => `${w.toFixed(1)}%`), "100%"].join(" ");
const squares = () => [...$("forestPlot").querySelectorAll("rect")].filter(r => r.__data__?.label).map(r => [+r.getAttribute("width"), +r.getAttribute("height")]);
const show = name => [...$("forestSection").querySelectorAll("button")].find(b => b.textContent.trim() === name).click();
const checkWeights = async (name, wanted, header) => {
  chk(`${name}: weights on screen`, weights($("forestPlot")).join(" ") === pct(wanted), weights($("forestPlot")).join(" "));
  const inReport = weights(reportPlots(await report(), "Forest Plot")[0]).join(" ");
  chk(`${name}: weights in the report`, inReport === pct(wanted), inReport);
  chk(`${name}: column header`, texts("forestPlot").includes(header), texts("forestPlot").slice(0, 5).join(" / "));
  const max = Math.max(...wanted), side = Math.max(...squares().map(s => s[0]));
  chk(`${name}: squares with an area in proportion to the weight`, squares().every(([w, h], i) => w === h && near(w, Math.max(3, side * Math.sqrt(wanted[i] / max)))), JSON.stringify(squares()));
};
fill("OR", rows);
await run();
const w = bcg.OR["95"].studies;
await checkWeights("RE", w.map(s => s[4]), "Weight");
show("FE");
await checkWeights("FE", w.map(s => s[5]), "Weight");
show("Both");
await checkWeights("Both", w.map(s => s[4]), "RE weight");
show("RE");
chk("p has one sign", texts("forestPlot").some(t => /p < \.001$/.test(t)), texts("forestPlot").find(t => t.startsWith("Het")));

for (const [type, method, name] of [["OR", "MH", "Mantel-Haenszel"], ["RR", "MH", "Mantel-Haenszel"], ["RD", "MH", "Mantel-Haenszel"], ["OR", "Peto", "Peto"]]) {
  fill(type, rows);
  choose("tauMethod", method);
  await run();
  const wanted = bcg.weights[method === "MH" ? type : "Peto"];
  await checkWeights(`${method} ${type}`, wanted, "Weight");
  const table = screenText("studyTable");
  chk(`${method} ${type}: weights in the study table`, table.includes(`${method} Weight`) && wanted.every((v, i) => new RegExp(`T${i + 1} [^%]* ${v.toFixed(1)}%`).test(table)), table);
  const inReport = htmlText(await report());
  chk(`${method} ${type}: and in that of the report`, wanted.every((v, i) => new RegExp(`T${i + 1} \\| [^%]*\\] \\| ${v.toFixed(1)}% \\|`).test(inReport)));
  chk(`${method} ${type}: not called random effects`, texts("forestPlot").includes(`${name} method (fixed effect)`) && !/Random|τ²/.test($("forestPlot").textContent), texts("forestPlot").join(" / "));
  const line = $("funnelPlot").querySelector(".funnel-pooled");
  chk(`${method} ${type}: pooled estimate in the funnel plot`, +line.getAttribute("x1") > 60, line.outerHTML);
}
choose("tauMethod", "REML");

console.log("--- Other plots ---");                               // trim-and-fill imputes a study for risk ratios
fill("RR", rows.map((r, i) => i ? r : ["A name that is much too long for the margin of any plot", ...r.slice(1)]).map((r, i) => [...r.slice(0, 5), ["random", "alternate", "systematic"][i % 3], ""]));
addModerator("year", [1948, 1949, 1960, 1977, 1973, 1953, 1973, 1980, 1968, 1961, 1974, 1969, 1976]);
await tick("useTrimFill");
await run();
document.querySelectorAll(".results-section").forEach(s => { s.open = true; s.dispatchEvent(new window.Event("toggle")); });
await report();                                                           // also draws the plots of closed panels
const arms = id => [...$(id).querySelectorAll(".funnel-arm")].map(l => ["x1", "x2"].map(a => +l.getAttribute(a)));
for (const id of ["funnelPlot", "cumulativeFunnelPlot"]) {
  const [[a1, left], [a2, right]] = arms(id), pooled = +$(id).querySelector(".funnel-pooled").getAttribute("x1");
  chk(`${id}: the funnel is about the pooled estimate`, a1 === pooled && a2 === pooled && near((left + right) / 2, pooled) && left >= 60 && right <= 480, `${arms(id)} / ${pooled}`);
}
const contour = $("funnelContourToggle") ?? [...document.querySelectorAll("#pubBiasSection button, #pubBiasSection input")].find(b => /contour/i.test(b.id + b.textContent));
contour.click();
chk("contour-enhanced: the funnel is about the null, as the bands", near(arms("funnelPlot")[0][0], 270), arms("funnelPlot"));
contour.click();
const imputed = +texts("funnelPlot").at(-1).match(/k\D*13 \+ (\d+) imputed/)?.[1];
chk("imputed studies are counted apart", imputed > 0 && [["orchardPlot", "k = 13"], ["caterpillarPlot", "k = 13"]].every(([id, t]) => $(id).textContent.includes(`${t} + ${imputed} imputed`)), texts("funnelPlot").at(-1));
const top = [...$("caterpillarPlot").children].filter(e => e.tagName === "text" && +e.getAttribute("y") < 40).map(e => e.getAttribute("y"));
chk("caterpillar plot: title and heterogeneity on their own lines", top.length === 2 && top[0] !== top[1], top);
const years = [...$("bubblePlots").querySelectorAll(".tick text")].map(t => t.textContent);
chk("years without a thousands separator", years.includes("1960") && !years.some(t => t.includes(",")), years.join(" "));
chk("cumulative plot: long names are cut off", texts("cumulativePlot").some(t => /^A name that.*…$/.test(t)) && !texts("cumulativePlot").some(t => t.endsWith("any plot")));
const drawn = [...document.querySelectorAll("#outputSection svg")].filter(s => s.childElementCount);
const unscaled = drawn.filter(s => s.getAttribute("viewBox") !== `0 0 ${s.getAttribute("width")} ${s.getAttribute("height")}`).map(s => s.id);
chk(`all ${drawn.length} plots can shrink with the window`, drawn.length > 15 && !unscaled.length, unscaled.join(" "));
const { PLOT_THEMES } = await import("../../plots/plotThemes.js");
const odd = Object.values(PLOT_THEMES.default).flat().filter(v => /var\(/.test(v) && !/^var\(--[\w-]+\)$/.test(v));
chk("exported plots can resolve every theme colour", !odd.length, odd.join(" "));
// Value on the analysis scale at a horizontal position, from the axis itself
const atX = id => {
  const [a, b] = [...$(id).querySelectorAll(".tick")].filter(t => !/,[1-9]/.test(t.getAttribute("transform"))).map(t => [+t.getAttribute("transform").match(/\(([\d.-]+)/)[1], t.__data__]);
  return px => a[1] + (px - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
};
const middle = points => { const x = points.split(/\s+/).map(p => +p.split(",")[0]); return [(Math.min(...x) + Math.max(...x)) / 2, Math.min(...x), Math.max(...x)]; };
// rma(yi, vi) of RR in each group: estimate, ci.lb, ci.ub
const GROUPS = { random: [-1.061865, -1.671877, -0.451854], alternate: [-0.421833, -0.978985, 0.135318], systematic: [-0.686425, -0.966759, -0.406091] };
const orchard = () => {
  const x = atX("orchardPlot"), all = tag => [...$("orchardPlot").querySelectorAll(tag)];
  return { est: all("polygon").map(p => x(middle(p.getAttribute("points"))[0])), bands: all("rect").filter(r => r.hasAttribute("rx")).map(r => [+r.getAttribute("x"), +r.getAttribute("x") + +r.getAttribute("width")].map(x)).filter(b => b.every(isFinite)) };
};
const groupsShown = () => { const o = orchard(); return Object.values(GROUPS).every(([est, lo, hi], i) => near(o.est[i], est) && near(o.bands[i][0], lo) && near(o.bands[i][1], hi)) && o.est.length === 3 && o.bands.length === 3; };
chk("orchard plot: each group has its own estimate and interval, and no other band", groupsShown(), JSON.stringify(orchard()));
chk("orchard plot: imputed studies are in no group", texts("orchardPlot").includes("imputed") && !texts("orchardPlot").some(t => /no group/i.test(t)));
const notes = [htmlText(await report()), await download("exportReportDOCX")];
chk("orchard plot: the note says what the bands are", notes.every(t => t.includes("Diamond and band = estimate and 95% CI of each group") && !t.includes("random-effects weight. Thick bar")));
{
  const x = atX("cumulativePlot"), circles = [...$("cumulativePlot").querySelectorAll("circle")].map(c => x(+c.getAttribute("cx"))), last = middle($("cumulativePlot").querySelector("polygon").getAttribute("points"));
  const top = [-0.889311, -1.325003], all = [-1.066898, -0.362167];    // rma() of the first one, two and of all studies
  chk("cumulative forest plot: log axis", top.every((v, i) => near(circles[i], v)) && all.every((v, i) => near(x(last[i + 1]), v)) && texts("cumulativePlot").some(t => t.endsWith("(log scale)")), [...circles.slice(0, 2), x(last[1]), x(last[2])].join(" "));
  const ticks = [...$("cumulativePlot").querySelectorAll(".tick")];
  chk("cumulative forest plot: ticks are ratios", ticks.length > 3 && ticks.every(t => near(+t.textContent, Math.exp(t.__data__), 0.001)), ticks.map(t => t.textContent).join(" "));
}
for (const [id, wanted] of Object.entries({ baujatPlot: ["Q = 152.23", "FE = 0.65", "random", "alternate", "systematic"], labbePlot: ["RE RR = 0.489", "no effect", "random", "alternate", "systematic"], bayesMuPlot: ["posterior mean = ", "RE = -0.715"], bayesTauPlot: ["posterior mean = "] })) {
  const legend = [...$(id).querySelectorAll(".legend-text")], plotTop = +$(id).querySelector("g").getAttribute("transform").match(/,([\d.]+)/)[1];
  chk(`${id}: the legend is above the plot`, legend.length === wanted.length && legend.every((t, i) => t.textContent.startsWith(wanted[i]) && +t.getAttribute("y") < plotTop - 5), legend.map(t => `${t.textContent} (${t.getAttribute("y")} / ${plotTop})`).join(", "));
}
choose("plotTheme", "bw");
chk("orchard plot: groups keep their estimates when the theme changes", groupsShown());
const dashes = [...$("caterpillarPlot").children].filter(e => e.tagName === "line").map(e => e.getAttribute("stroke-dasharray"));
chk("black and white: each group has its own line", dashes.length === 3 && new Set(dashes).size === 3, dashes.join(" / "));
choose("plotTheme", "default");

const word = await download("exportReportDOCX");
chk("Word: no table row is split over two pages", word.split("<w:tr>").length > 50 && word.split("<w:tr>").slice(1).every(r => r.trimStart().startsWith("<w:trPr><w:cantSplit/>")));
// Widths of digits and signs in Times New Roman, in em
const EM = { "-": .333, "−": .564, "[": .333, "]": .333, ",": .25, ".": .25, " ": .25, "%": .833, "+": .564, "<": .564, "=": .564 };
const tables = word.split("<w:tbl>").slice(1).map(t => t.split("</w:tbl>")[0]);
const tooNarrow = tables.flatMap(t => {
  const grid = [...t.matchAll(/<w:gridCol w:w="(\d+)"/g)].map(c => +c[1]), pt = +(t.match(/APATableText(\d+)/)?.[1] ?? 24) / 2, pad = 2 * +(t.match(/<w:left w:w="(\d+)" w:type="dxa"/)?.[1] ?? 108);
  if (grid.reduce((a, b) => a + b, 0) > 9360) return ["wider than the page"];
  return t.split("<w:tr>").slice(1).flatMap(r => r.split("<w:tc>").slice(1).flatMap((c, i) => {
    const s = c.replace(/<[^>]*>/g, "").replace("&lt;", "<").trim();
    if (+c.match(/<w:tcW w:w="(\d+)"/)?.[1] !== grid[i]) return [`no width: ${s}`];
    return /^[-−[\],.\d %+<=]+$/.test(s) && [...s].reduce((w, ch) => w + (EM[ch] ?? .5), 0) * pt * 20 + pad > grid[i] ? [s] : [];
  }));
});
chk(`Word: every number and interval in ${tables.length} tables fits in its column`, tables.length > 8 && !tooNarrow.length, tooNarrow.slice(0, 8).join(" / "));
const borders = tables.map(t => [...t.split("</w:tblBorders>")[0].split("<w:tblBorders>")[1].matchAll(/<w:(\w+)/g)].map(b => b[1]).join(" "));
chk("Word: borders in the order of the file format", borders.every(b => b === "top left bottom right insideH insideV"), borders[0]);
const grids = tables.map(t => [...t.matchAll(/<w:gridCol w:w="(\d+)"/g)].map(c => +c[1]));
chk("Word: the column of long names is the widest", tables.some(t => t.includes("A name that is much too long")) && tables.every((t, i) => !t.includes("A name that is much too long") || grids[i][0] === Math.max(...grids[i])), grids.map(g => g.join(" ")).join(" / "));
chk("the notes describe the influence and L'Abbé plots that are shown", [htmlText(await report()), word].every(t => /Cook.s distance 4\/k/.test(t) && t.includes("proportional to the number of participants") && !t.includes("Left panel")));

console.log("--- Workers ---");
const workers = [];
let hold = false;
globalThis.Worker = class {
  constructor(url) {
    this.self = { postMessage: data => { if (!this.dead) this.onmessage({ data }); } };
    vm.runInNewContext(readFileSync(fileURLToPath(url), "utf8").replace(/^\uFEFF/, ""), { self: this.self, Float64Array, Float32Array, Int32Array, Uint8Array, Uint32Array, Set, Map, Math });
    workers.push(this);
  }
  postMessage(data) { this.job = data; this.busy = true; if (!hold) setTimeout(() => { if (!this.dead) this.self.onmessage({ data }); this.busy = false; }, 0); }
  terminate() { this.dead = true; }
};
const shown = id => $(id).style.display !== "none";
const gosh = async () => { $("goshRun").click(); await until("GOSH", () => shown("goshPlotBlock")); };
const perm = async () => { $("permRunBtn").click(); await until("permutation test", () => $("permResults").textContent); };
const goshInReport = async () => (await report()).includes("(GOSH) plot, k = "), permInReport = async () => /\d+ permutations/.test(htmlText(await report()));
await gosh();
await perm();
const byWorker = [$("goshPlot").innerHTML, $("goshInfo").textContent, $("permResults").textContent], used = workers.length, Stand = globalThis.Worker;
delete globalThis.Worker;
await gosh();
await perm();
const onPage = [$("goshPlot").innerHTML, $("goshInfo").textContent, $("permResults").textContent];
globalThis.Worker = Stand;
chk("the workers give the same as the page itself", used === 2 && byWorker.every((v, i) => v === onPage[i]), byWorker.slice(1).join(" / "));
chk("GOSH leaves out imputed studies", $("goshInfo").textContent.includes("13 studies"), $("goshInfo").textContent);
chk("permutation p has one sign", /permutation p (<|=) \.\d+/.test(screenText("permResults")), screenText("permResults"));
chk("both are in the report", await goshInReport() && await permInReport());

const start = () => { hold = true; const n = workers.length; $("goshRun").click(); $("permRunBtn").click(); return workers.slice(n); };
const idle = () => !shown("goshPlotBlock") && !$("goshRun").disabled && $("goshProgress").hidden && !$("goshEmptyState").hidden && !$("permResults").textContent && shown("permRunBtn") && !shown("permCancelBtn") && !shown("permProgress");
let busy = start();
chk("a result that is no longer on screen is not in the report", busy.length === 2 && !(await goshInReport()) && !(await permInReport()));
$("goshCancel").click(); $("permCancelBtn").click();
chk("Cancel stops both", busy.every(b => b.dead) && idle() && $("goshInfo").textContent === "Cancelled." && !(await goshInReport()) && !(await permInReport()));
hold = false;
await gosh();
await perm();
chk("and they can be started again", await goshInReport() && await permInReport());

const session = await download("saveSession");
busy = start();
await upload("sessionFile", "session.json", session);
chk("loading a session stops both", busy.length === 2 && busy.every(b => b.dead) && idle());
await run();
busy = start();
cell(1, 1).value = "7";
await run();
chk("so does a run with other data", busy.length === 2 && busy.every(b => b.dead) && idle() && !(await goshInReport()) && !(await permInReport()));
busy = start();
for (let i = 1; i <= rows.length; i++) cell(i, 1).value = "";
await run();
chk("and a run that fails", busy.length === 2 && busy.every(b => b.dead) && idle() && $("exportReportHTML").disabled);

// A Multivariate run in between: what a worker finds after it would be said and stored over the Multivariate results
const MV_ROWS = [0, 1, 2, 3].flatMap(s => [["S" + s, "A", s / 10, 0.04], ["S" + s, "B", s / 5, 0.05]]);
fill("OR", rows);
rows.forEach((_, i) => { modCell(i + 1, "year").value = String(1950 + i * 2 % 7); });
await run();
hold = false;
await gosh(); await perm();
chk("results to switch away from", await goshInReport() && await permInReport());
fillMV(MV_ROWS);
await run();
chk("a Multivariate run: its report has neither", !(await goshInReport()) && !(await permInReport()) && (await report()).includes("Multivariate"));
$("modeStandard").click();
await run();
chk("  back in Standard mode the GOSH plot of the same data is complete, the permutation test can be run", shown("goshPlotBlock") && await goshInReport() && shown("permRunBtn") && !$("permResults").textContent);
{
  const slow = start();
  $("modeMultivariate").click();
  chk("a switch of mode without a run stops neither: the Standard results are still those shown", slow.length === 2 && slow.every(w => !w.dead));
  $("modeStandard").click();
  $("modeMultivariate").click();
  await run();
  chk("a Multivariate run stops both", slow.every(w => w.dead) && idle());
  $("announcer").textContent = "";
  // As a browser that still delivers what was sent before the worker was stopped
  const mvReport = await report();
  slow.forEach(w => { w.onmessage({ data: { type: "error", message: "late" } }); w.onerror({ lineno: 0, message: "" }); });
  await new Promise(r => setTimeout(r, 150));
  chk("  a late answer is not said, shown or stored", !/GOSH|ermutation/.test($("announcer").textContent) && idle() && !$("goshInfo").textContent.includes("late") && (await report()).length === mvReport.length, $("announcer").textContent);
  $("modeStandard").click();
  await run();
  hold = false;
  await gosh(); await perm();
  chk("  and back in Standard mode they can be started again", await goshInReport() && await permInReport());
  const running = start();
  $("modeMultivariate").click();
  for (const w of running) w.self.onmessage({ data: w.job });
  await until("the end of both", () => shown("goshPlotBlock") && $("permResults").textContent);
  chk("after a switch of mode without a run they end in the Standard results and their report", await goshInReport() && await permInReport());
  $("modeStandard").click();
  hold = false;
}

while ($("modTags").querySelector("button")) $("modTags").querySelector("button").click();
fill("OR", Array.from({ length: 9 }, (_, i) => [`S${i + 1}`, 3 + i % 4, 40, 6 + (i * 5) % 7, 38 + i, "", ""]));
addModerator("dose", [1, 4, 2, 6, 3, 9, 5, 7, 8]);
await run();
busy = start();
choose("tauMethod", "GLMM");
await run();
chk("and a run with a GLMM, which has no permutation test", busy.length === 2 && busy.every(b => b.dead) && !shown("permSection") && !$("permResults").textContent && !shown("permProgress")
  && screenText("regressionPanel").includes("(GLMM)") && !(await permInReport()), screenText("regressionPanel").slice(0, 200));
choose("tauMethod", "REML");
await run();
busy = start();
document.body.dispatchEvent(new window.KeyboardEvent("keydown", { key: "C", ctrlKey: true, shiftKey: true, bubbles: true }));
chk("so does Ctrl+Shift+C", busy.length === 2 && busy.every(b => b.dead) && idle() && $("exportReportHTML").disabled);

console.log("--- Multivariate mode: names and squares ---");
const outcome = "Pain & function <12 months", study = "Fernandez & Vandenberghe et al. 2019", variances = [4, 9, 16, 100];
fillMV(variances.flatMap((v, i) => [[i ? `S${i + 1}` : study, outcome, i, v], [i ? `S${i + 1}` : study, "B", -i, v]]));
await run();
choose("mvForestView", "combined");
const mvSVG = $("mvForestPlotCombined"), mvTexts = [...mvSVG.querySelectorAll("text")].map(t => t.firstChild?.nodeValue);
chk("names with & and < as they were typed", [outcome, study].every(name => mvTexts.includes(name)), mvTexts.slice(0, 5).join(" / "));
const areas = [...mvSVG.querySelectorAll("rect")].map(r => +r.getAttribute("width")).filter(w => w > 0 && w < 40).map(w => w * w);
chk("areas of the squares as 1/vᵢ, also when all vᵢ are above 1", areas.length === 8 && near(areas[0] / areas[1], 9 / 4) && near(areas[0] / areas[2], 16 / 4) && Math.sqrt(areas[0]) > 8, areas.map(v => v.toFixed(1)).join());

console.log("--- Risk-of-bias plots: titles and pages ---");
$("modeStandard").click();
while ($("modTags").querySelector("button")) $("modTags").querySelector("button").click();
const many = k => Array.from({ length: k }, (_, i) => [`R${i + 1}`, 3 + i % 4, 40, 6 + (i * 5) % 7, 38 + i % 9, "", ""]);
const namesIn = svg => [...svg.querySelectorAll("text")].map(t => t.textContent).filter(t => /^R\d+$/.test(t));
const eachOnce = (names, k) => names.join() === Array.from({ length: k }, (_, i) => `R${i + 1}`).join();
const robNav = () => $("robTrafficLightNav").textContent;
const openRob = () => { $("robSection").open = true; $("robSection").dispatchEvent(new window.Event("toggle")); };   // a run closes it
const titleOf = id => texts(id).find(t => t.startsWith("Risk"));
const pagesOf = async () => ({ html: reportPlots(await report(), "Risk-of-bias Traffic Light"),
  word: (await download("exportReportDOCX")).split("Risk-of-bias Traffic Light")[1]?.split("Risk-of-bias Summary")[0].match(/<w:drawing>/g)?.length ?? 0 });
fill("OR", many(65));
$("robDomainInput").value = "Randomisation"; $("addRobDomain").click();
$("robSection").open = false;
await run();
const unopened = await pagesOf();                                          // closed section: drawn for the report
chk("section never opened: both reports have the 3 pages", unopened.html.length === 3 && unopened.word === 3, `${unopened.html.length} / ${unopened.word}`);
openRob();
chk("title with k and the page", titleOf("robTrafficLight") === "Risk of bias — k = 65 (page 1 of 3)", titleOf("robTrafficLight"));
chk("title of the summary, which is one plot", titleOf("robSummary") === "Risk-of-bias summary — k = 65", titleOf("robSummary"));
const seen = [], sizes = [];
for (let p = 1; p <= 3; p++) {
  const svg = $("robTrafficLight");
  seen.push(...namesIn(svg)); sizes.push(+svg.getAttribute("width"));
  chk(`page ${p}: its title, the domain and the legend, and the page buttons`, titleOf("robTrafficLight")?.endsWith(`(page ${p} of 3)`) && ["Randomisation", "Low", "Not rated"].every(t => texts("robTrafficLight").includes(t)) && robNav().includes(`Page ${p} of 3`), robNav());
  if (p < 3) $("robNext")?.click();
}
chk("each study on one page, in the order of the table", eachOnce(seen, 65), seen.join(" "));
chk("the pages are equally wide", new Set(sizes).size === 1, sizes.join());
$("robPrev")?.click();
choose("plotTheme", "bw");
chk("another plot style keeps the page", titleOf("robTrafficLight")?.endsWith("(page 2 of 3)") && namesIn($("robTrafficLight"))[0] === "R31" && robNav().includes("Page 2 of 3"), titleOf("robTrafficLight"));
choose("plotTheme", "default");
const onScreen = $("robTrafficLight").outerHTML;
const both = await pagesOf();
chk("HTML report: 3 images, each study once", both.html.length === 3 && eachOnce(both.html.flatMap(namesIn), 65), `${both.html.length}: ${both.html.flatMap(namesIn).length}`);
chk("Word report: 3 images", both.word === 3, both.word);
chk("the page on screen comes back after the reports", $("robTrafficLight").outerHTML === onScreen, titleOf("robTrafficLight"));
await run();
openRob();
chk("page 1 after a run", titleOf("robTrafficLight")?.endsWith("(page 1 of 3)") && robNav().includes("Page 1 of 3"), titleOf("robTrafficLight"));
const allPages = [];
for (const [size, pages] of [["20", 4], ["50", 2], ["all", 1]]) {
  $("robNext")?.click();
  choose("robPageSize", size);
  const now = await pagesOf(), first = titleOf("robTrafficLight");
  allPages.push(`${size}: ${first} / ${now.html.length} / ${now.word}`);
  chk(`${size} studies per page: from page 1, and as many pages in both reports`, first === `Risk of bias — k = 65${pages > 1 ? ` (page 1 of ${pages})` : ""}` && now.html.length === pages && now.word === pages
    && eachOnce(now.html.flatMap(namesIn), 65) && robNav().includes(`of ${pages}`) === pages > 1, allPages.at(-1));
}
chk("  All: one image has every study", eachOnce(namesIn($("robTrafficLight")), 65));
await run();
openRob();
chk("  the choice stays after a run", eachOnce(namesIn($("robTrafficLight")), 65) && $("robPageSize").value === "all", titleOf("robTrafficLight"));
choose("robPageSize", "30");
$("robNext")?.click();
fill("OR", many(5));
await run();
openRob();
const few = await pagesOf();
chk("5 studies: one page, no page number and no buttons", titleOf("robTrafficLight") === "Risk of bias — k = 5" && eachOnce(namesIn($("robTrafficLight")), 5) && !robNav() && !$("robNext"), `${titleOf("robTrafficLight")} / ${robNav()}`);
chk("  and one image in each report", few.html.length === 1 && few.word === 1, `${few.html.length} / ${few.word}`);

console.log("--- Cumulative forest plot: the CI at the right, on every page ---");
while ($("robDomainTags").querySelector("button")) $("robDomainTags").querySelector("button").click();
// The last study makes the numbers of the last two steps much wider than all others, and they are on page 2
fill("GENERIC", Array.from({ length: 35 }, (_, i) => [`C${i + 1}`, i < 33 ? i % 3 / 10 : 1e7, 1, "", ""]));
choose("ciLevel", "90");
await run();
$("cumulativeSection").open = true;
await until("cumulative plot", () => !$("cumulativeSection").dataset.dirty);
const look = svg => ({ width: +svg.getAttribute("width"), heading: [...svg.querySelectorAll("text")].map(t => t.textContent).filter(t => t.startsWith("Effect [")).join(),
  numbers: [...svg.querySelectorAll("text")].map(t => t.textContent).filter(t => t.endsWith("]") && !t.startsWith("Effect")) });
const widths = [], at90 = (what, rowsWanted) => {
  const got = look($("cumulativePlot"));
  widths.push(got.width);
  chk(`${what}: "Effect [90% CI]" and a CI in each of the ${rowsWanted} rows`, got.heading === "Effect [90% CI]" && got.numbers.length === rowsWanted, `${got.heading}, ${got.numbers.length} rows: ${got.numbers.slice(0, 2).join(" / ")}`);
};
at90("page 1", 30);
$("cumForestNext")?.click();
at90("page 2", 5);
choose("plotTheme", "bw");
at90("another plot style", 5);
choose("plotTheme", "default");
const pages = reportPlots(await report(), "Cumulative Forest Plot").map(look);
chk("HTML report: both pages with the heading and the numbers, as wide as on screen", pages.map(p => `${p.heading}:${p.numbers.length}:${p.width}`).join() === [30, 5].map(k => `Effect [90% CI]:${k}:${widths[0]}`).join(), JSON.stringify(pages.map(p => [p.heading, p.numbers.length, p.width])));
choose("cumulativeForestPageSize", "all");
at90("all on one page", 35);
choose("cumulativeForestPageSize", "30");
at90("30 a page again", 30);
choose("cumulativeOrder", "effect_asc");
await until("new order", () => $("busyOverlay").hidden && texts("cumulativePlot").indexOf("C4") < texts("cumulativePlot").indexOf("C2"));   // C4 has a smaller effect than C2
at90("another order", 30);
chk("all of these are equally wide", new Set(widths).size === 1, widths.join());
choose("cumulativeOrder", "input");
choose("ciLevel", "95");

console.log("--- One Tab stop per plot ---");
// The points are what has a name of its own in a plot; the arrow keys go from one to the next
const pointsOf = svg => [...svg.querySelectorAll("[role=img][aria-label]")];
const stopsOf = svg => [...svg.querySelectorAll("[tabindex='0']")];
const plotsWithPoints = () => [...document.querySelectorAll("#outputSection svg")].filter(svg => pointsOf(svg).length);
// Exactly one point of each plot is a Tab stop, and every point can take the focus
const oneStop = svg => stopsOf(svg).length === 1 && pointsOf(svg).every(el => ["0", "-1"].includes(el.getAttribute("tabindex")))
  && svg.querySelectorAll("[tabindex]").length === pointsOf(svg).length;
const notOneStop = () => plotsWithPoints().filter(svg => !oneStop(svg)).map(svg => `${svg.id}: ${stopsOf(svg).length} of ${pointsOf(svg).length}`).join();
const press = (key, more) => {
  const e = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  (document.activeElement ?? document.body).dispatchEvent(e);
  return e;
};
const focused = () => document.activeElement;
const tooltipShown = () => $("tooltip").style.opacity === "1";
const openAll = () => document.querySelectorAll(".results-section").forEach(s => { s.open = true; s.dispatchEvent(new window.Event("toggle")); });
const groups = (k, group = i => ["a", "b"][i % 2]) => Array.from({ length: k }, (_, i) => [`K${i + 1}`, 2 + (i * 7) % 19, 30, 4 + (i * 5) % 13, 28 + i % 9, group(i), ""]);
fill("OR", groups(25));
addModerator("year", Array.from({ length: 25 }, (_, i) => 1950 + i));
$("robDomainInput").value = "Randomisation"; $("addRobDomain").click();
choose("forestPageSize", "20");
await run();
openAll();
await until("cumulative plot", () => !$("cumulativeSection").dataset.dirty);
const WITH_POINTS = ["forestPlot", "funnelPlot", "influencePlot", "baujatPlot", "qqPlot", "radialPlot", "labbePlot", "orchardPlot", "caterpillarPlot",
  "blupPlot", "cumulativePlot", "cumulativeFunnelPlot", "bubblePlot_0", "robTrafficLight", "robSummary"];
const ids = plotsWithPoints().map(svg => svg.id);
chk("the plots with points", WITH_POINTS.every(id => ids.includes(id)) && ids.length === WITH_POINTS.length, ids.join(" "));
chk("in each of them exactly one point is a Tab stop", !notOneStop(), notOneStop());
chk("  at first the first one", plotsWithPoints().every(svg => stopsOf(svg)[0] === pointsOf(svg)[0]));
const forestPage = () => $("forestNav").textContent;
chk("the forest plot has two pages", /Page 1 of 2/.test(forestPage()), forestPage());
const missed = [];
for (const svg of plotsWithPoints()) {
  const points = pointsOf(svg), seen = [];
  points[0].focus();
  for (let i = 0; i <= points.length; i++) { seen.push(focused()); press("ArrowRight"); }         // once more at the end
  if (!(seen.every((el, i) => el === points[Math.min(i, points.length - 1)]) && focused() === points.at(-1) && oneStop(svg) && stopsOf(svg)[0] === points.at(-1)))
    missed.push(`${svg.id}: ${new Set(seen).size} of ${points.length}`);
}
chk("→ reaches every point in the order of the document, stays at the last, and the stop goes with it", !missed.length, missed.join());
chk("  and the forest plot keeps its page", /Page 1 of 2/.test(forestPage()), forestPage());
{
  const svg = $("caterpillarPlot"), points = pointsOf(svg), at = () => points.indexOf(focused());
  const steps = [["Home", 0], ["ArrowLeft", 0], ["ArrowUp", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowUp", 1], ["End", 24], ["ArrowDown", 24], ["ArrowLeft", 23], ["Home", 0]];
  points[3].focus();
  chk("a point that gets the focus is the one stop", oneStop(svg) && stopsOf(svg)[0] === points[3] && tooltipShown());
  const got = steps.map(([key]) => { const e = press(key); return e.defaultPrevented ? at() : "not used"; });
  chk("Home, End, ← ↑ ↓, and the focus stays at an end", got.join() === steps.map(s => s[1]).join(), got.join());
  press("ArrowRight");
  chk("the tooltip goes with the focus", tooltipShown() && $("tooltip").textContent.startsWith(points[1].__data__?.label ?? points[1].getAttribute("aria-label").split(",")[0]), $("tooltip").textContent);
  press("Escape");
  chk("Escape hides the tooltip, the focus stays", !tooltipShown() && focused() === points[1]);
  const modified = [{ ctrlKey: true }, { altKey: true }, { metaKey: true }].flatMap(more => ["ArrowRight", "End"].map(key => press(key, more).defaultPrevented));
  chk("with Ctrl, Alt or Meta the keys are not used", modified.every(v => !v) && focused() === points[1], modified.join());
}
{
  const svg = $("forestPlot"), points = pointsOf(svg);
  points.at(-1).focus();
  press("ArrowRight"); press("ArrowLeft"); press("ArrowLeft");
  chk("← and → on a point of the forest plot do not turn its page", /Page 1 of 2/.test(forestPage()) && focused() === points.at(-3), forestPage());
  focused().blur();
  press("ArrowRight");
  chk("  elsewhere they do, and the new page has one stop, its first point", /Page 2 of 2/.test(forestPage()) && oneStop(svg) && pointsOf(svg).length === 5 && stopsOf(svg)[0] === pointsOf(svg)[0], `${forestPage()} / ${stopsOf(svg).length}`);
  press("ArrowLeft");
}
for (const svg of plotsWithPoints()) pointsOf(svg).at(-1).focus();
choose("plotTheme", "bw");                                              // draws every plot again, also the one with the focus
openAll();
await until("cumulative plot", () => !$("cumulativeSection").dataset.dirty);
chk("drawn again, each plot still has exactly one stop", plotsWithPoints().length === WITH_POINTS.length && !notOneStop(), notOneStop() || plotsWithPoints().map(svg => svg.id).join(" "));
pointsOf($("caterpillarPlot"))[2].focus();
const withStops = reportPlots(await report(), "Forest Plot").concat(reportPlots(await report(), "Caterpillar Plot"));
chk("the plots of the HTML report have no Tab stops, and keep the names of the points", withStops.length >= 2 && withStops.every(svg => !svg.querySelector("[tabindex]") && pointsOf(svg).length), withStops.map(svg => svg.querySelectorAll("[tabindex]").length).join());
document.querySelector('[data-target="caterpillarPlot"][data-format="svg"]').id = "caterpillarSVG";
const file = await download("caterpillarSVG");
chk("  nor has an exported SVG file", file.includes("aria-label=") && !file.includes("tabindex"));
chk("  and the plot on screen keeps its stop", oneStop($("caterpillarPlot")));
choose("plotTheme", "default");
choose("forestPageSize", "30");
while ($("modTags").querySelector("button")) $("modTags").querySelector("button").click();
while ($("robDomainTags").querySelector("button")) $("robDomainTags").querySelector("button").click();
fill("OR", groups(12));
await run();
hold = false;                                                            // the workers answer again
await gosh();
{
  const svg = $("goshPlot"), points = pointsOf(svg);
  chk("GOSH: 4095 points, one Tab stop", points.length === 4095 && oneStop(svg), `${points.length} / ${stopsOf(svg).length}`);
  stopsOf(svg)[0]?.focus();
  const got = ["ArrowRight", "ArrowRight", "End", "ArrowLeft", "Home"].map(key => { press(key); return points.indexOf(focused()); });
  chk("GOSH: → End ← Home", got.join() === "1,2,4094,4093,0" && oneStop(svg), got.join());
}

console.log("--- Network mode: the graph and the forest plot ---");
{
  const { networkState } = await import("../../ui/ui-network.js"), { drawNetworkForest, drawNetworkRanks } = await import("../../plots/plots.js"), { effectProfiles } = await import("../../core/profiles.js");
  const { collectPagedSVGs, liveSVG } = await import("../../io/export.js");
  const NETWORKS = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url))).networks;
  const rowsOf = name => { const { rows: r } = NETWORKS.find(n => n.name === name); return r.study.map((_, i) => [r.study[i], r.treatment[i], r.events[i], r.n[i]]); };
  const linde = rowsOf("Linde 2016"), graph = $("networkGraph"), forest = $("networkForestPlot"), rank = $("networkRankPlot"), funnel = $("networkFunnelPlot"), PLOTS = [graph, forest, rank, funnel], nav = () => $("netForestNav").textContent;
  const namesOf = svg => [...svg.querySelectorAll(".net-name")].map(t => t.textContent), title = svg => [...svg.querySelectorAll("text")][0].textContent;
  // The rows of the table of estimates, and those of the forest plot: name, direct studies, estimate with CI, prediction interval
  const tableRows = () => [...$("networkEstimates").querySelectorAll("tbody tr")].map(tr => [...tr.cells].map(c => c.textContent)).map(([name, k, est, ci, , pi]) => [name.split(" vs ")[0], k, `${est} ${ci}`, pi].join(" | "));
  const drawnRows = svg => { const t = [...svg.querySelectorAll("text")].filter(e => !e.closest(".tick, .legend-text")).map(e => e.textContent), from = t.findIndex(x => x.endsWith("prediction interval")) + 1;
    return namesOf(svg).map((_, i) => t.slice(from + 4 * i, from + 4 * i + 4).join(" | ")); };
  fillNetwork("OR", linde);
  choose("netDirection", "large");
  await run();
  chk("the rankogram: a panel for each treatment, in the order of the forest plot and the reference among them, with a bar for each rank", title(rank) === "Rankogram: probability of each rank" && $("netRankogram").style.display === "" && namesOf(rank).length === 22
    && namesOf(rank).filter(name => namesOf(forest).includes(name)).join() === namesOf(forest).join() && rank.querySelectorAll(".rank-bar").length === 22 * 22 && $("netRankNav").textContent === "" && $("networkRankNote").textContent.includes("large values are better"), `${namesOf(rank).length} ${$("netRankNav").textContent}`);
  chk("both are drawn, with a title and a line that says what the marks mean", title(graph) === "Network graph — 93 studies, 22 treatments" && title(forest).startsWith("Network estimates vs ") && namesOf(graph).length === 22 && namesOf(forest).length === 21
    && $("networkGraphNote").textContent.includes("width of a line = number of studies") && $("networkForestNote").textContent.includes("(large values are better)"), `${title(graph)} / ${title(forest)}`);
  chk("the forest plot has the numbers of the table, in its order", drawnRows(forest).join() === tableRows().join() && tableRows().length === 21, drawnRows(forest).slice(0, 2).join(" / "));
  chk("one page: no buttons", nav() === "");
  chk("one Tab stop in each, the first point", PLOTS.every(svg => oneStop(svg) && stopsOf(svg)[0] === pointsOf(svg)[0]), PLOTS.map(svg => stopsOf(svg).length).join());
  {
    const points = pointsOf(graph), seen = [];
    points[0].focus();
    for (let i = 0; i < points.length; i++) { seen.push(focused()); press("ArrowRight"); }
    chk("→ goes through the circles, then through the lines", seen.every((el, i) => el === points[i]) && points.slice(0, 22).every(p => p.tagName === "circle") && points.slice(22).every(p => p.tagName === "line") && points.length > 50, points.length);
    press("Home");
    chk("  with the tooltip", tooltipShown() && /^\S.*: \d+ stud(y|ies), \d+ participants$/.test($("tooltip").textContent), $("tooltip").textContent);
    focused().blur();
  }
  {
    const points = pointsOf(funnel), { length } = points;
    points[0].focus(); press("ArrowRight");
    chk("the funnel plot: one Tab stop, → to the next point, with its tooltip", length > 5 && focused() === points[1] && tooltipShown() && /Odds ratio: .*Direct estimate: .*Ratio of the two: .*SE \(log scale\): /.test($("tooltip").textContent), `${length} ${$("tooltip").textContent}`);
    focused().blur();
  }
  {
    const points = pointsOf(rank), first = namesOf(rank)[0];
    points[0].focus(); press("ArrowRight"); press("ArrowRight");
    chk("the rankogram: one Tab stop, → from rank to rank, with its tooltip", points.length === 22 * 22 && focused() === points[2] && tooltipShown() && $("tooltip").textContent.startsWith(`${first}, rank 3 of 22: `) && /: (<1|>99|\d+)%$/.test($("tooltip").textContent), `${points.length} ${$("tooltip").textContent}`);
    press("End");
    chk("  to the last rank of the last treatment", focused() === points.at(-1) && $("tooltip").textContent.startsWith(`${namesOf(rank).at(-1)}, rank 22 of 22: `), $("tooltip").textContent);
    focused().blur();
    document.querySelector('[data-target="networkRankPlot"][data-format="svg"]').id = "rankSVG";
    const saved = await download("rankSVG");
    chk("the rankogram as an SVG file, with every name and bar", namesOf(rank).every(t => saved.includes(t.replace(/&/g, "&amp;"))) && saved.split('class="rank-bar"').length === 22 * 22 + 1);
  }
  choose("netForestPageSize", "20");
  const pageOne = namesOf(forest), width = forest.getAttribute("width");
  chk("20 a page: two pages", pageOne.length === 20 && nav().includes("Page 1 of 2") && title(forest).endsWith("(page 1 of 2)"), `${nav()} / ${title(forest)}`);
  $("netForestNext").click();
  chk("  the next one has the rest, and is as wide", namesOf(forest).length === 1 && !pageOne.includes(namesOf(forest)[0]) && nav().includes("Page 2 of 2") && forest.getAttribute("width") === width && oneStop(forest), nav());
  choose("plotTheme", "bw");
  chk("another plot style draws both again, and keeps the page", PLOTS.every(svg => svg.querySelector("rect")?.getAttribute("fill") === "#ffffff" && oneStop(svg)) && title(forest).endsWith("(page 2 of 2)") && nav().includes("Page 2 of 2"), title(forest));
  choose("plotTheme", "default");
  chk("  and back", !PLOTS.some(svg => svg.querySelector("rect")?.getAttribute("fill") === "#ffffff"));
  press("ArrowLeft");
  chk("← and → turn the page of this forest plot", nav().includes("Page 1 of 2"), nav());
  press("ArrowRight");
  const before = forest.innerHTML;
  const svgs = collectPagedSVGs("networkForestPlot", drawNetworkForest, [networkState.last, effectProfiles.OR], { pageSize: networkState.pageSize, currentPage: networkState.page, theme: "default" });
  chk("every page can go into a report, and the page on the screen comes back", svgs.length === 2 && svgs.every(s => !s.includes("tabindex")) && forest.innerHTML.replace(/ tabindex="[^"]*"/g, "") === before.replace(/ tabindex="[^"]*"/g, "") && liveSVG("networkGraph").length > 1000, svgs.length);
  document.querySelector('[data-target="networkGraph"][data-format="svg"]').id = "graphSVG";
  const file = await download("graphSVG");
  chk("the graph as an SVG file, with every name", namesOf(graph).every(t => file.includes(t.replace(/&/g, "&amp;"))));
  await run();
  chk("a run goes back to page 1", nav().includes("Page 1 of 2") && title(forest).endsWith("(page 1 of 2)"), nav());
  choose("netForestPageSize", "30");
  choose("netReference", "SSRI"); await run();
  chk("another reference: every other treatment against it", title(forest) === "Network estimates vs SSRI — sorted by P-score" && namesOf(forest).length === 21 && !namesOf(forest).includes("SSRI") && drawnRows(forest).join() === tableRows().join(), title(forest));
  // More than 24 treatments: the rankogram has pages
  {
    const star = Array.from({ length: 29 }, (_, i) => [[`S${i}`, "Placebo", 5 + i % 4, 40 + 7 * i], [`S${i}`, `Treatment ${i + 1}`, 4 + i % 7, 40 + 9 * i]]).flat();
    const pages = () => $("netRankNav").textContent;
    fillNetwork("OR", star); await run();
    const first = namesOf(rank);
    chk("30 treatments: the rankogram has two pages of the same axis, the first with 24 panels", first.length === 24 && pages().includes("Page 1 of 2") && pages().includes("All 30 treatments, on the same axis") && title(rank).endsWith("(page 1 of 2)"), `${first.length} ${pages()}`);
    $("netRankNext").click();
    const second = namesOf(rank);
    chk("  Next shows the other 6, with their points", second.length === 6 && !second.some(name => first.includes(name)) && pages().includes("Page 2 of 2") && oneStop(rank) && pointsOf(rank).length === 6 * 30, `${second.length} ${pages()}`);
    const forestPage = nav(); press("ArrowLeft"); press("ArrowRight"); press("ArrowLeft");
    chk("  ← and → do not turn it: they are the forest plot's", pages().includes("Page 2 of 2") && namesOf(rank).join() === second.join() && nav() === forestPage, `${pages()} ${nav()}`);
    choose("plotTheme", "bw");
    chk("  another plot style keeps its page", rank.querySelector("rect")?.getAttribute("fill") === "#ffffff" && pages().includes("Page 2 of 2") && namesOf(rank).join() === second.join(), pages());
    choose("plotTheme", "default");
    const all = collectPagedSVGs("networkRankPlot", drawNetworkRanks, [networkState.last], { currentPage: networkState.rankPage, theme: "default" });
    chk("  every page can go into a report, and the page on the screen comes back", all.length === 2 && all.every(s => !s.includes("tabindex")) && namesOf(rank).join() === second.join() && pages().includes("Page 2 of 2"), all.length);
    const div = document.createElement("div");
    div.innerHTML = await report();
    const written = [...div.querySelectorAll("svg")].filter(svg => svg.querySelector(".rank-panel"));
    chk("  the report has both pages, and the page on the screen stays", written.length === 2 && namesOf(rank).join() === second.join() && pages().includes("Page 2 of 2"), `${written.length} ${pages()}`);
    await run();
    chk("  a run goes back to page 1", pages().includes("Page 1 of 2") && namesOf(rank).join() === first.join(), pages());
    $("netRankNext").click();
    choose("netDirection", ""); await run();
    chk("  without a direction there is no rankogram, no box and no buttons", $("netRankogram").style.display === "none" && !rank.childElementCount && !pages() && !$("networkRankNote").textContent, $("netRankogram").outerHTML.slice(0, 300));
    choose("plotTheme", "bw");
    chk("  also after a change of the plot style", $("netRankogram").style.display === "none" && !rank.childElementCount && !pages());
    choose("plotTheme", "default");
    choose("netDirection", "large"); await run();
    chk("  and with one it is back, at page 1", $("netRankogram").style.display === "" && namesOf(rank).length === 24 && pages().includes("Page 1 of 2"), pages());
    fillNetwork("OR", linde); await run();
    chk("  fewer treatments again: one page, no buttons", namesOf(rank).length === 22 && !pages() && !title(rank).includes("(page"), `${pages()} ${title(rank)}`);
  }
  const empty = () => PLOTS.every(svg => !svg.childElementCount) && $("netRankogram").style.display === "none" && ["netForestNav", "networkGraphNote", "networkForestNote", "netRankNav", "networkRankNote", "networkFunnelNote", "netFunnel"].every(id => !$(id).textContent);
  $("netTableBody").replaceChildren(); $("netAddRow").click();
  await run();
  chk("a run that fails leaves nothing of them", !networkState.last && empty());
  choose("plotTheme", "cochrane"); choose("netForestPageSize", "20");
  chk("  also after a change of the plot style or the page size", empty());
  choose("plotTheme", "default"); choose("netForestPageSize", "30"); choose("netReference", "");

  // The keys turn the plot that is on the screen, whatever other modes have run before
  const page = id => /Page (\d+) of (\d+)/.exec($(id).textContent)?.slice(1).join("/") ?? "none", both = () => `${page("forestNav")} ${page("netForestNav")}`, hidden = id => $(id).style.display === "none";
  const keys = () => { focused()?.blur?.(); const seen = [both()]; for (const key of ["ArrowRight", "ArrowLeft"]) { press(key); seen.push(both()); } return seen.join(", "); };
  const network = async () => { fillNetwork("OR", linde); $("netForestPageSize").value = "20"; await run(); };         // without a change event, as when the browser puts the choice back
  const standard = async () => { $("modeStandard").click(); fill("OR", groups(45)); await run(); };
  await network();
  chk("the page size is the one in the menu, also if it changed without an event", page("netForestNav") === "1/2" && namesOf(forest).length === 20, both());
  await standard();
  let got = keys();
  chk("Network, then Standard: → and ← turn the plot of Standard", got === "1/2 1/2, 2/2 1/2, 1/2 1/2" && hidden("networkSection") && !hidden("forestSection"), got);
  $("modeNetwork").click();
  got = keys();
  chk("  and after a change of mode only, still that one: its results are on the screen", got === "1/2 1/2, 2/2 1/2, 1/2 1/2" && hidden("networkSection"), got);
  await network();
  got = keys();
  chk("Standard, then Network: they turn the network plot", got === "1/2 1/2, 1/2 2/2, 1/2 1/2" && hidden("forestSection") && !hidden("networkSection"), got);
  $("modeStandard").click();
  got = keys();
  chk("  and after a change of mode only, still that one", got === "1/2 1/2, 1/2 2/2, 1/2 1/2", got);
  fillMV(MV_ROWS);
  await run();
  got = keys();
  chk("then Multivariate: they turn no hidden plot", got === "1/2 1/2, 1/2 1/2, 1/2 1/2" && hidden("forestSection") && hidden("networkSection") && !hidden("mvForestSection"), got);
  $("modeStandard").click(); choose("netForestPageSize", "30");
}

finish("tests of plots and workers");
