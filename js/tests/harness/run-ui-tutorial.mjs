// =============================================================================
// run-ui-tutorial.mjs — docs/tutorial.md, done step by step in the page
//
//   node js/tests/harness/run-ui-tutorial.mjs           (also part of run_tests.mjs, as its own process)
//
// The data, numbers and names are read from the tutorial, so a changed button or a changed text in the tutorial fails here.
// The numbers must also be those of metafor in the file that the tutorial names, and for the networks those of R: of crosscheck_network.json, and for the
// made-up hazard ratios of step 9 of netmeta and clubSandwich, typed here.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, cell, upload, run, screenText, report, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

const read = path => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const tutorial = read("docs/tutorial.md"), CSV = "comparisons/data/binary_data.csv", FILE = "comparisons/results/results_OR_REML_normal.txt";
const step = n => tutorial.split(/^## /m).find(s => s.startsWith(`${n}. `)) ?? "";
const tables = text => [...text.matchAll(/(?:^\|.*\n)+/gm)].map(([t]) => t.trim().split("\n").filter(r => !/^\|[-\s|:]+\|$/.test(r)).map(r => r.split("|").slice(1, -1).map(c => c.replace(/\*\*/g, "").trim())));
const plain = t => t.replace(/\*\*/g, "").replace(/\s+/g, " ");

console.log("--- The files that it names ---");
for (const path of tutorial.matchAll(/`((?:comparisons|docs)\/[\w./-]+|README\.md)`/g)) {
  let there = true;
  try { read(path[1]); } catch { there = false; }
  chk(path[1], there);
}

console.log("--- Steps 2 and 3: effect type and data ---");
const page = () => [...document.querySelectorAll("button, label, option, summary, #inputTable th, [data-popover]")].map(e => e.textContent.replace(/[?▾●]/g, "").trim());
chk("the lists have the names Effect, τ² and CI", ["effectType", "tauMethod", "ciMethod"].every((id, i) => step(2).includes(`**${["Effect", "τ²", "CI"][i]}**`) && document.querySelector(`label[for=${id}]`).textContent === ["Effect", "τ²", "CI"][i]));
const option = id => $(id).selectedOptions[0].textContent;
choose("effectType", "OR");
chk("the settings that it says are already chosen", ["tauMethod", "ciMethod"].every(id => step(2).includes(`**${option(id)}**`)) && step(2).includes(`**${option("effectType")}**`), `${option("tauMethod")}; ${option("ciMethod")}`);
const heads = () => [...$("inputTable").rows[0].cells].map(c => c.textContent.replace("?", "").trim());
chk("the columns of the table", ["Study", "a", "b", "c", "d", "Group", "Cluster"].every((h, i) => heads()[i] === h && step(2).includes(`**${h}**`)), heads().join());

const [[, ...typed]] = tables(step(3)), file = read(CSV).trim().split("\n").map(r => r.split(",").map(v => v.replace(/^"|"$/g, "")));
const inFile = file.slice(1).map(r => ["study", "a", "b", "c", "d"].map(h => r[file[0].findIndex(x => x.toLowerCase() === h)]));
chk("the data in the tutorial are those of the CSV file", typed.length === +tutorial.match(/the (\d+)-study/)[1] && JSON.stringify(typed) === JSON.stringify(inFile), JSON.stringify(inFile.slice(0, 2)));
while ($("inputTable").rows.length <= typed.length) $("addStudy").click();
typed.forEach((row, i) => row.forEach((v, col) => { cell(i + 1, col).value = v; }));
await run();
const typedResult = screenText("results");
$("toggleInput").click();
await upload("csvFile", "binary_data.csv", read(CSV));
chk("the preview chooses the effect type", $("previewEffectType").selectedOptions[0].textContent === "Odds Ratio (OR)");
chk("  and asks to check the separators, which are right", /verify the dropdowns/.test(screenText("importPreview")) && step(3).includes("asks you to check the separators") && $("previewDelimSep").value === "," && $("previewDecimalSep").value === ".");
chk("  the columns also fit RR and RD", /also matches: RR, RD/.test(screenText("importPreview")) && step(3).includes("such as RR and RD"));
$("previewImport").click();
chk("imported: 12 studies, odds ratio", $("effectType").value === "OR" && $("inputTable").rows.length === typed.length + 1);
const rare = [...screenText("validationWarnings").matchAll(/(Study \d+): rare events/g)].map(m => m[1]);
chk("the messages below the table", rare.length === 2 && plain(step(3)).includes(`${rare.join(" and ")} have few events`) && screenText("validationWarnings").split("⚠").length === 3, screenText("validationWarnings"));

console.log("--- Steps 4 and 5: the results ---");
await run();
const shown = screenText("results"), R = read(FILE);
chk("typed or imported, the results are the same", typedResult.replace(/\d+:\d+ [ap]m/, "") === shown.replace(/\d+:\d+ [ap]m/, ""));
chk("Ctrl+Enter also runs", $("run").title.includes("Ctrl+Enter") && step(4).includes("**Ctrl+Enter**"));
chk("the other sections are closed", [...document.querySelectorAll("details.results-section")].every(d => !d.open) && $("forestPlot").childElementCount > 0 && !$("forestPlot").closest("details.results-section"));
const [pooled, het] = tables(step(5)), row = (t, name) => t.find(r => r[0].startsWith(name)) ?? [];
const inR = (name, i = 0) => [...(R.split("--- RANDOM")[1].match(new RegExp(`${name}.*`))?.[0] ?? "").replace(/^[^:]*:/, "").matchAll(/-?\d+\.\d+/g)].map(m => m[0])[i];
const near = (app, r, by = .0006) => Math.abs(+app - +r) < by;
const [est, lo, hi] = ["Pooled RE", "95% CI lower", "95% CI upper"].map(n => row(pooled, n));
for (const [name, [, log, or], r] of [["pooled estimate", est, inR("Estimate")], ["lower limit", lo, inR("95% CI", 0)], ["upper limit", hi, inR("95% CI", 1)]])
  chk(`${name}: that of metafor's file, back-transformed`, log === r && near(or, Math.exp(r)), `${log} ${or}; in the file ${r}`);
const z = row(pooled, "z-value"), p = row(pooled, "p-value");
chk("z and p", z[1] === inR("z-value") && near(z[2], z[1]) && p[1] === inR("p-value") && near(p[2], p[1]), `${z} ${p}`);
const Q = row(het, "Q(11)"), pQ = row(het, "p for Q"), tau2 = row(het, "τ²"), I2 = row(het, "I²");
chk("Q, p, τ² and I² are those of the file", Q[1] === inR("Q") && near(Q[2], Q[1]) && pQ[1] === inR("Q", 1) && near(pQ[2], pQ[1]) && tau2[1] === inR("tau2") && near(tau2[2], tau2[1]) && I2[1] === `${inR("I2", 0)}%`, `${Q} ${pQ} ${tau2} ${I2}`);
const pi = plain(step(5)).match(/prediction interval on the log scale is (\[[^\]]*\]) \((\[[^\]]*\]) in the reference file\)\. As odds ratios it is (\[[^\]]*\])/);
chk("the prediction interval in the file", pi && R.includes(pi[2]), pi?.[2]);
for (const text of [`(RE) ${est[2]} 95% CI [${lo[2]}, ${hi[2]}]`, `z = ${z[2]}, p = ${p[2]}`, `τ² = ${tau2[2]} [`, `I² = ${I2[2]} [`, `Q(11) = ${Q[2]}, p = ${pQ[2]}`, `Prediction interval ${pi?.[3]}`, `log scale: ${pi?.[1]}`])
  chk(`on screen: ${text}`, shown.includes(text), shown.slice(0, 700));
// R: rma(measure = "OR", ai = a, bi = b, ci = c, di = d, data = read.csv("comparisons/data/binary_data.csv"))$I2 = 20.33
chk("I² of rma()", I2[2] === "20.3%" && step(5).includes("which also gives 20.3%"));

console.log("--- Step 7: names ---");
const namesIn = text => [...text.matchAll(/^(?!- \*\*|#).*$|^- \*\*[^*]*\*\*(.*)$/gm)].flatMap(m => [...(m[1] ?? m[0]).matchAll(/\*\*([^*]+)\*\*/g)].map(x => x[1]));
const names = namesIn(tutorial.replace(step(8), "").replace(step(9), ""));            // those of steps 8 and 9 are checked with them
const known = [...page(), "Ctrl+Enter"], numbers = /^[\d.[\], -]+$|^https:|:$/;
const unknown = names.filter(n => !numbers.test(n) && !known.includes(n));
chk("every name in bold is on the page", names.length > 20 && !unknown.length, unknown.join("; "));
chk("Egger's test", screenText("pubBiasSection").includes(`p = ${step(7).match(/Egger's test \(p = (\.\d+)\)/)?.[1]}`));
chk("trim-and-fill is off", !$("useTrimFill").checked && screenText("pubBiasSection").includes("OFF"));
chk("where the influence results are", $("influencePlot").closest("details").id === "diagnosticSection" && screenText("sensitivitySection").includes("Study 12") && screenText("diagnosticSection").includes("Cook"));
const reports = [htmlText(await report()), await wordText()];
chk("both reports have the result and the references", reports.every(t => t.includes(`${est[2]}, SE`) && t.includes("References")), reports[0].slice(0, 300));

chk("both reports have Q with its p-value, and the values on the log scale", reports.every(t => t.includes(`Q(11) | ${Q[2]}, p = ${pQ[2]}`) && t.includes(`log scale: ${pi[1]}`)), reports[0].slice(0, 1500));
// R: rma.mh() and rma.peto() with the same data: QE = 12.490, QEp = 0.32794; QE = 12.368, QEp = 0.33665
for (const [method, text] of [["MH", "Q(11) | 12.490, p = .328"], ["Peto", "Q(11) | 12.368, p = .337"]]) {
  choose("tauMethod", method);
  await run();
  const both = [htmlText(await report()), await wordText()];
  chk(`${method}: ${text}`, both.every(t => t.includes(text)) && screenText("results").includes(text.replace(" |", " =")), both[0].slice(0, 1500));
}

console.log("--- Step 8: a network ---");
{
  const NET = "comparisons/data/network_data.csv", words = plain(step(8));
  const json = JSON.parse(read("js/tests/crosscheck_network.json")), data = json.networks.find(n => n.name === "Dogliotti 2014").rows;
  const ref = json.analyses.find(a => a.network === "Dogliotti 2014" && a.measure === "OR"), fit = ref.fits.REML;
  const rows = read(NET).trim().split("\n").slice(1).map(r => r.match(/"[^"]*"|[^,]+/g).map(v => v.replace(/^"|"$/g, "")));
  chk("the file has the arms that R has", JSON.stringify(rows) === JSON.stringify(data.study.map((_, i) => ["study", "treatment", "events", "n"].map(k => String(data[k][i])))) && step(8).includes(`\`${NET}\``));

  $("toggleInput").click();
  $("modeNetwork").click();
  const settings = ["netMeasure", "netMethod", "netCiMethod"].map(option);
  chk("the settings that it says are already chosen", settings[0] === "Odds ratio (OR)" && settings[1].startsWith("REML") && /^Normal/.test(settings[2]) && words.includes("τ² at REML and CI at normal"), settings.join("; "));
  await upload("csvFile", "network_data.csv", read(NET));
  const inPreview = [...$("importPreview").querySelectorAll("button")].map(b => b.textContent.trim());
  $("previewImport").click();
  chk("the message about the study that is left out", screenText("netValidationWarnings").includes("WASPO, 2007") && words.includes("WASPO, 2007 is left out"), screenText("netValidationWarnings"));
  const better = [...$("netDirection").options].find(o => words.includes(`choose ${o.textContent}`));
  choose("netDirection", better?.value ?? "");
  await run();
  const unknownNames = namesIn(step(8)).filter(n => ![...page(), ...inPreview, ...[...document.querySelectorAll("[data-results-of=network] h3, [data-results-of=network] h4")].map(h => h.textContent.replace("?", "").trim()), "Estimates against VKAs"].includes(n));
  chk("every name in bold is on the page", namesIn(step(8)).length > 8 && !unknownNames.length, unknownNames.join("; "));
  chk("  and the heading of the estimates", [...$("networkSection").querySelectorAll("h2, h3, h4")].some(h => h.textContent.startsWith("Estimates against VKAs")));

  // The numbers of R. A pair is (a, b) by the positions of ref.treatments, its estimate a − b on the log scale
  const at = t => ref.treatments.indexOf(t), pair = (a, b) => ref.pairs.a.findIndex((x, p) => x === Math.min(at(a), at(b)) && ref.pairs.b[p] === Math.max(at(a), at(b)));
  const sign = (a, b) => at(a) < at(b) ? 1 : -1, f3 = x => x.toFixed(3), pText = p => p.toFixed(3).replace(/^0/, ""), z = 1.959963984540054;
  const expected = [...ref.treatments].sort((a, b) => fit.pscore[at(b)] - fit.pscore[at(a)]).map(t => {
    if (t === "VKAs") return [t, "—", "—", f3(fit.pscore[at(t)])];
    const p = pair(t, "VKAs"), est = sign(t, "VKAs") * fit.est[p], se = fit.se[p];
    return [t, f3(Math.exp(est)), `[${f3(Math.exp(est - z * se))}, ${f3(Math.exp(est + z * se))}]`, f3(fit.pscore[at(t)])];
  });
  const [[, ...table]] = tables(step(8));
  chk("the table of step 8: R's estimates, intervals and P-scores, best first", JSON.stringify(table) === JSON.stringify(expected), JSON.stringify(expected));
  const results = id => screenText(id), all = plain([...document.querySelectorAll("[data-results-of=network]")].map(e => e.textContent).join(" "));
  for (const [t, or, ci, score] of expected) chk(`on screen: ${t}`, (t === "VKAs" || results("networkEstimates").includes(`${or}${ci}`) && results("networkEstimates").includes(`${t} vs VKAs`)) && all.includes(`${t}${score}`), results("networkEstimates"));

  const summary = [`19 studies · 8 treatments · τ² = ${f3(fit.tau2)}`, `I²: ${fit.I2.toFixed(1)}%`, `${f3(ref.Q.total.Q)} (df = ${ref.Q.total.df}), p = ${pText(ref.Q.total.p)}`];
  chk("the summary in the tutorial is R's", ref.k === 19 && ref.treatments.length === 8 && words.includes(`19 studies, 8 treatments and τ² = ${f3(fit.tau2)}, with I² = ${fit.I2.toFixed(1)}%`) && words.includes(`Q = ${summary[2]}`), summary.join("; "));
  chk("  and on screen", summary.every(t => results("networkSummary").includes(t)), results("networkSummary"));
  chk("the number of studies in the file", words.includes(`from ${new Set(data.study).size} studies`));
  const between = `${f3(ref.Q.random.Q)} (df = ${ref.Q.random.df}), p = ${pText(ref.Q.random.p)}`;
  chk("the design-by-treatment test is R's", words.includes(`Q = ${between}`) && all.includes(`${f3(ref.Q.random.Q)}${ref.Q.random.df}${pText(ref.Q.random.p)}`), between);
  const split = ref.splits.REML, s = ref.splits.direct.indexOf(pair("Aspirin", "VKAs")), turn = sign("Aspirin", "VKAs");
  const [direct, indirect, p] = [f3(Math.exp(turn * split.dir[s])), f3(Math.exp(turn * split.ind[s])), pText(split.p[s])];
  chk("direct against indirect, Aspirin vs VKAs, is R's", words.includes(`an odds ratio of ${direct} and the rest of the network ${indirect} (p = ${p})`) && all.includes(`Aspirin vs VKAs8${direct}${indirect}`), `${direct} ${indirect} ${p}`);
  chk("no test finds a conflict", split.p.every(x => x === null || x > 0.05) && ref.Q.random.p > 0.05);

  console.log("--- Step 8: where the results come from ---");
  // R: js/tests/crosscheck_network_studies.json (scripts/crosscheck_network_studies.R): contributions, designs and leave-one-out of the same network
  const more = JSON.parse(read("js/tests/crosscheck_network_studies.json")).networks.find(n => n.network === "Dogliotti 2014" && n.measure === "OR");
  const index = (a, b) => pair(a, b), study = name => more.studies.indexOf(name), f1 = x => x.toFixed(1);
  const share = (name, t) => f1(100 * more.contributions.REML[study(name)][index(t, "VKAs")]);
  const [w, a, r] = [share("ACTIVE (W) 2006", "Aspirin+Clopidogtrel"), share("ACTIVE (A) 2006", "Aspirin+Clopidogtrel"), share("RE-LY 2009", "Dabigatran 150mg")];
  chk("the shares are R's", words.includes(`ACTIVE (W) 2006 has ${w}% and ACTIVE (A) 2006 has ${a}%`) && words.includes(`RE-LY 2009 has ${r}% of Dabigatran 150mg`), `${w} ${a} ${r}`);
  chk("  and ACTIVE (A) 2006 has no VKAs", !data.study.some((s, i) => s === "ACTIVE (A) 2006" && data.treatment[i] === "VKAs"));
  // A row of a table in an area of the page: the first cell is the name, and `n` cells tell two tables of one area apart
  const cellsOf = (id, name, n) => [...$(id).querySelectorAll("tbody tr")].map(tr => [...tr.cells].map(c => c.textContent.trim())).find(c => c.length === n && c[0].replace(/\s*[ᵃᵇᶜᵈᵉᶠᵍ]+$/, "") === name) ?? [];
  const column = name => [...$("netContributions").querySelectorAll("thead th")].findIndex(th => th.textContent.trim() === `${name} vs VKAs`);
  for (const [name, t, x] of [["ACTIVE (W) 2006", "Aspirin+Clopidogtrel", w], ["ACTIVE (A) 2006", "Aspirin+Clopidogtrel", a], ["RE-LY 2009", "Dabigatran 150mg", r]])
    chk(`  on screen: ${name}, ${t}`, cellsOf("netContributions", name, 8)[column(t)]?.startsWith(x), cellsOf("netContributions", name, 8).join(" | "));

  const rowsLoo = more.leaveOneOut.REML, most = rowsLoo.reduce((m, x, i) => Math.abs(x.largest.change) > Math.abs(rowsLoo[m].largest.change) ? i : m, 0), top = rowsLoo[most].largest;
  const two = [ref.treatments[ref.pairs.a[top.pair]], ref.treatments[ref.pairs.b[top.pair]]];
  const loo = [f3(Math.exp(-top.from)), f3(Math.exp(-top.to))], size = Math.abs(top.change).toFixed(3);
  chk("the largest change without a study is R's", more.studies[most] === "ACTIVE (A) 2006" && two.join() === "Aspirin,Aspirin+Clopidogtrel"
    && words.includes("without ACTIVE (A) 2006, the only study that compares Aspirin+Clopidogtrel with Aspirin directly")
    && words.includes(`goes from ${loo[0]} to ${loo[1]}, which is ${size} standard errors`), `${more.studies[most]} ${two} ${loo} ${size}`);
  chk("  and it is the only direct study", more.designs.find(d => d.treatments.map(i => ref.treatments[i]).sort().join() === two.join()).k === 1);
  const looRow = cellsOf("netLeaveOneOut", "ACTIVE (A) 2006", 8);
  chk("  and on screen", looRow[4] === "Aspirin+Clopidogtrel vs Aspirin" && looRow[5] === loo[0] && looRow[6] === loo[1] && looRow[7].endsWith(size), looRow.join(" | "));

  const design = more.designs.find(d => d.treatments.map(i => ref.treatments[i]).sort().join() === "Aspirin,VKAs"), q = design.without;
  const left = `${f3(q.Q)} (df = ${q.df}), p = ${pText(q.p)}`, all2 = `${f3(ref.Q.between.Q)} (df = ${ref.Q.between.df})`;
  chk("Q between designs without VKAs against Aspirin is R's", design.k === 5 && words.includes(`With all designs it is ${all2}`) && words.includes(`it is ${left}`) && words.includes(`p = ${pText(ref.Q.between.p)} for all designs`), `${design.k}; ${all2}; ${left}`);
  const dRow = cellsOf("netInconsistency", "VKAs vs Aspirin", 8);
  chk("  and on screen", dRow.slice(5).join() === [f3(q.Q), String(q.df), pText(q.p)].join(), dRow.join(" | "));

  // R 4.6.1, netmeta 3.9-0: the arms of the file without WASPO, 2007 as d;
  //   net <- netmeta(pairwise(treat = treatment, event = events, n = n, studlab = study, data = d, sm = "OR"), method.tau = "REML", reference.group = "VKAs")
  //   set.seed(1); rankogram(net, nsim = 2e6, common = FALSE, small.values = "desirable")$ranking.matrix.random
  const RANKS = { "Dabigatran 150mg": [67.07, 21.64, 9.33, 1.62, 0.32, 0.02, 0, 0], Rivaroxaban: [19.62, 33.37, 26.87, 13.78, 6.02, 0.35, 0, 0], Apixaban: [11.95, 30.88, 34.72, 17.24, 5.10, 0.10, 0, 0],
    "Dabigatran 110mg": [1.35, 13.79, 23.29, 30.05, 28.54, 2.93, 0.06, 0], "Placebo/Control": [0, 0, 0, 0, 0, 0.12, 1.91, 97.97] };
  const whole = x => `${Math.round(x)}%`, spread = RANKS["Dabigatran 110mg"].slice(1, 5), first = whole(RANKS["Dabigatran 150mg"][0]), last = whole(RANKS["Placebo/Control"][7]);
  chk("the probabilities of the ranks are R's", words.includes(`Dabigatran 150mg is first with a probability of ${first}, and no other treatment with more than 20%`) && Object.entries(RANKS).every(([t, p]) => t === "Dabigatran 150mg" || p[0] < 20) && words.includes(`at the last rank, ${last}`)
    && spread.every(x => x > 10) && words.includes("spread over the second to the fifth rank"), `${first} ${last} ${spread}`);
  chk("  and on screen", cellsOf("netRanking", "Dabigatran 150mg", 9)[1] === first && ref.treatments.every(t => t === "Dabigatran 150mg" || parseFloat(cellsOf("netRanking", t, 9)[1].replace("<", "")) <= 20) && cellsOf("netRanking", "Placebo/Control", 9)[8] === last,
    ["Dabigatran 150mg", "Rivaroxaban", "Placebo/Control"].map(t => cellsOf("netRanking", t, 9).join(" | ")).join("; "));
  chk("  and the rankogram is drawn", $("networkRankPlot").childElementCount > 0);
}

console.log("--- Step 9: hazard ratios and the funnel plot ---");
{
  const words = plain(step(9)), [[head, ...typed], [, ...table]] = tables(step(9));
  choose("netMeasure", "HR");
  chk("Data changes to Reported effects and is locked", $("netData").disabled && option("netData") === "Reported effects" && words.includes("Data changes to Reported effects and cannot be changed"));
  chk("the columns of the table", head.join() === [...$("netTableHead").cells].slice(0, -1).map(c => c.textContent).join(), head.join());
  chk("the number of comparisons", typed.length === +words.match(/Enter the (\d+) comparisons/)?.[1], typed.length);
  while ($("netTableBody").rows.length < typed.length) $("netAddRow").click();
  typed.forEach((row, i) => row.forEach((v, col) => {
    const input = $("netTableBody").rows[i].querySelectorAll("input")[col];
    input.value = v;
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  }));
  await until("the treatments in the menu", () => [...$("netReference").options].some(o => o.value === "Placebo"));
  chk("Study 07 has an SE and no CI, and no other study", typed.filter(r => r[6] !== "").map(r => r[0]).join() === "Study 07" && typed.filter(r => r[4] === "").map(r => r[0]).join() === "Study 07");
  choose("netReference", "Placebo");
  const better = [...$("netDirection").options].find(o => words.includes(`choose ${o.textContent}`));
  choose("netDirection", better?.value ?? "");
  await run();
  // Also the headings of the network table, and the label of the menu of the funnel plot
  const headings = [...$("netTableHead").cells].map(c => c.textContent), menu = $("netFunnelComparisons").closest("label").firstChild.textContent.trim();
  const unknownNames = namesIn(step(9)).filter(n => ![...page(), ...headings, menu, "Estimates against Placebo"].includes(n));
  chk("every name in bold is on the page", namesIn(step(9)).length > 8 && !unknownNames.length, unknownNames.join("; "));
  chk("  and the heading of the estimates", [...$("networkSection").querySelectorAll("h2, h3, h4")].some(h => h.textContent.startsWith("Estimates against Placebo")));

  // R 4.6.1, netmeta 3.9-0, clubSandwich 0.7.1. d: the rows of the tutorial. TE = log(HR), seTE = SE, or (log(CI high) − log(CI low))/(2·qnorm(.975)). The effects of Study 10
  // do not fit together exactly, so its TE are made to fit first: the differences between one value per treatment, by lm() on its three pairs (netmeta's REML would
  // otherwise use the typed effects against one arm only).
  //   net <- netmeta(TE, seTE, treat1, treat2, study, data = d, sm = "HR", method.tau = "REML", reference.group = "Placebo", correlated = d$study == "Study 10", tol.multiarm = 1)
  //   exp(net$TE.random, lower.random, upper.random); netrank(net, small.values = "desirable"); net$tau^2, net$Q, df.Q, pval.Q; decomp.design(net)$Q.inc.random
  //   I²: τ²/(τ² + df/trace(P·B)), and the Q-profile limits of τ²: uniroot() on Q(τ²), B = 1 on the diagonal and ½ beside it in Study 10
  //   f <- funnel(net, order = "Placebo", pooled = "random"); m <- lm(I(f$TE.adj/f$seTE) ~ I(1/f$seTE))
  //   coef_test(m, vcovCR(m, cluster = f$studlab, type = "CR2"), test = "Satterthwaite")
  const R = {
    rows: [["Drug B", 0.7267806, 0.6577600, 0.8030437, 0.9939], ["Drug A", 0.8205624, 0.7481970, 0.8999271, 0.6533], ["Drug C", 0.9291910, 0.8157838, 1.0583636, 0.3080], ["Placebo", null, null, null, 0.0448]],
    k: 12, tau2: 0.0004093617, tauCI: [0, 0.05785592], I2: 2.741325, I2CI: [0, 79.93408], Q: 11.90862, df: 10, Qp: 0.2912185,
    test: { est: -2.4076976, lo: -3.6866219, hi: -1.1287734, se: 0.4929205, t: -4.8845552, df: 4.8505663, p: 0.0049189, studies: 10, points: 11 },
  };
  const f3 = x => x.toFixed(3), f1 = x => x.toFixed(1), pText = p => p.toFixed(3).replace(/^0/, ""), t = R.test;
  const expected = R.rows.map(([name, or, lo, hi, score]) => [name, or === null ? "—" : f3(or), lo === null ? "—" : `[${f3(lo)}, ${f3(hi)}]`, f3(score)]);
  chk("the table of step 9: R's hazard ratios, intervals and P-scores, best first", JSON.stringify(table) === JSON.stringify(expected), JSON.stringify(expected));
  const all = plain([...document.querySelectorAll("[data-results-of=network]")].map(e => e.textContent).join(" "));
  for (const [name, or, ci, score] of expected) chk(`on screen: ${name}`, (name === "Placebo" || screenText("networkEstimates").includes(`${or}${ci}`) && screenText("networkEstimates").includes(`${name} vs Placebo`)) && all.includes(`${name}${score}`), screenText("networkEstimates"));
  const tau2 = R.tau2.toFixed(5), tauCI = `[${R.tauCI.map(f3).join(", ")}]`, I2CI = `[${R.I2CI.map(x => `${f1(x)}%`).join(", ")}]`, Q = `${f3(R.Q)} (df = ${R.df}), p = ${pText(R.Qp)}`;
  chk("the summary in the tutorial is R's", words.includes(`${R.k} studies, 4 treatments and τ² = ${tau2}, with the 95% CI ${tauCI}, and I² = ${f1(R.I2)}%, with the 95% CI ${I2CI}`) && words.includes(`Q = ${Q}`), `${tau2} ${tauCI} ${I2CI} ${Q}`);
  chk("  and on screen", [`${R.k} studies · 4 treatments · τ² = ${tau2}`, `95% CI ${tauCI}`, `I²: ${f1(R.I2)}%, 95% CI ${I2CI}`, Q].every(x => screenText("networkSummary").includes(x)), screenText("networkSummary"));
  chk("the funnel plot is drawn, for the comparisons with the placebo", $("networkFunnelPlot").childElementCount > 0 && option("netFunnelComparisons") === "With the reference" && screenText("networkFunnelNote").includes("comparisons with Placebo"));
  const test = `an intercept of ${f3(t.est)} (95% CI [${f3(t.lo)}, ${f3(t.hi)}]), t = ${f3(t.t)}, df = ${f1(t.df)}, p = ${pText(t.p)}, from ${t.studies} studies and ${t.points} points`;
  chk("the test of the funnel plot is R's", words.includes(test), test);
  const cells = [...$("netFunnel").querySelectorAll("tbody td")].map(c => c.textContent.trim());
  const row = [f3(t.est), `[${f3(t.lo)}, ${f3(t.hi)}]`, f3(t.se), f3(t.t), f1(t.df), pText(t.p), String(t.studies), String(t.points)];
  chk("  and on screen", JSON.stringify(cells) === JSON.stringify(row), `${cells.join(" | ")}; R ${row.join(" | ")}`);
}

finish("steps of the tutorial");
