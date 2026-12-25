// =============================================================================
// run-ui-tutorial.mjs — docs/tutorial.md, done step by step in the page
//
//   node js/tests/harness/run-ui-tutorial.mjs           (also part of run_tests.mjs, as its own process)
//
// The data, numbers and names are read from the tutorial, so a changed button or a changed text in the tutorial fails here.
// The numbers must also be those of metafor in the file that the tutorial names.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, choose, cell, upload, run, screenText, report, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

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
const names = [...tutorial.matchAll(/^(?!- \*\*|#).*$|^- \*\*[^*]*\*\*(.*)$/gm)].flatMap(m => [...(m[1] ?? m[0]).matchAll(/\*\*([^*]+)\*\*/g)].map(x => x[1]));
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

finish("steps of the tutorial");
