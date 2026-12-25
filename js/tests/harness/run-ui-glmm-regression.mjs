// =============================================================================
// run-ui-glmm-regression.mjs — the numbers of a meta-regression with a GLMM, on screen and in both reports, against R, through the real page
//
//   node js/tests/harness/run-ui-glmm-regression.mjs           (also part of run_tests.mjs, as its own process)
//
// Expected values: rows of crosscheck_glmm_reg.json (scripts/crosscheck_glmm_reg.R), field `ml`: maximum likelihood, found by another optimizer in R.
// That file has 95% intervals. The others are estimate ∓ quantile × se, with R's qnorm(c(.95, .975, .995)) and qt(c(.95, .975, .995), 9).
// =============================================================================
import { readFileSync } from "node:fs";
import { $, choose, fill, addModerator, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

const f3 = v => v !== 0 && Math.abs(v) < 0.00095 ? v.toFixed(1 - Math.floor(Math.log10(Math.abs(v)))) : v.toFixed(3);          // two digits of a small value
const f2 = v => v.toFixed(2), pct = v => v.toFixed(1) + "%", ci = (lo, hi) => `[${lo}, ${hi}]`, level = l => choose("ciLevel", l);
const REG = JSON.parse(readFileSync(new URL("../crosscheck_glmm_reg.json", import.meta.url))), Z = { 90: 1.644854, 95: 1.959964, 99: 2.575829 }, T9 = { 90: 1.833112933, 95: 2.262157163, 99: 3.249835542 };
const pTable = p => p < 0.001 ? "< .001" : f3(p).replace("0.", "."), pText = p => (p < 0.001 ? "" : "= ") + pTable(p);       // in a table and in a sentence
const typeRegression = r => {
  const inputs = Object.values(r.data);
  fill(r.type, inputs[0].map((_, i) => [`S${i + 1}`, ...inputs.map(v => v[i]), "", ""]));
  for (const m of r.moderators) {
    $("modType").value = m.type === "categorical" ? "categorical" : m.transform;
    addModerator(m.key, r.mods[m.key].map(v => v ?? ""));
  }
  $("modType").value = "linear";
  for (const ix of r.interactions) { $("interactTermA").value = ix.termA; $("interactTermB").value = ix.termB; $("addInteraction").click(); }
  choose("tauMethod", "GLMM");
};
const rowNamed = (type, name) => REG.rows.find(r => r.type === type && r.name === name);
const removeModerators = () => { for (let b; (b = $("modTags").querySelector("button"));) b.click(); };
const MODEL = { OR: "hypergeometric-normal", IRR: "binomial-normal", PLO: "binomial-normal", IR: "Poisson-normal" };
// Every number of the regression, on screen and in both reports. crit: of the interval at this level
const checkRegression = async (r, l, test, crit) => {
  const { ml } = r, t = ml[test], F = test === "t", label = `${r.type}, ${r.name}, ${test}, ${l}%`, limits = j => ci(f3(ml.beta[j] - crit * ml.se[j]), f3(ml.beta[j] + crit * ml.se[j]));
  const meta = `k = ${r.k} · Generalized linear mixed model (GLMM), ${MODEL[r.type]}, ML · ${F ? "t-distribution" : "Normal (z)"}`, het = `I² = ${pct(ml.I2)}`, qe = `QE(${r.QEdf}) = ${f3(r.QE)}`, r2 = `R² = ${pct(100 * r.R2)}`;
  const fit = [`AIC = ${f2(r.AIC)} · BIC = ${f2(r.BIC)} · LL = ${f3(ml.ll)}`], qm = `QM ${F ? `F(${r.p - 1}, ${r.QEdf})` : `χ²(${r.p - 1})`} = ${f3(t.QM)}`, fitted = r.X.map(x => f3(x.reduce((s, v, j) => s + v * ml.beta[j], 0)));
  const several = r.terms.length > 1, cells = (term, i, screen) => [term.name, f3(t.mods[i].QM), f3(term.lrt), screen ? F ? `F(${term.df}, ${r.QEdf})` : `χ²(${term.df})` : term.df, pTable(t.mods[i].QMp), pTable(term.lrtP)];
  const lines = r.colNames.map((n, j) => [n, f3(ml.beta[j]), f3(ml.se[j]), f3(t.stat[j]), pTable(t.p[j]), limits(j)]);
  const screen = screenText("regressionPanel"), wanted = [meta, `τ² = ${f3(ml.tau2)} (residual) · ${het} · ${r2} · ${qe}, p ${pText(r.QEp)} · ${qm}, p ${pText(t.QMp)} `, ...fit,
    `TermβSE${F ? `t(${r.QEdf})` : "z"} p${l}% CI`, ...lines.map(line => line.join(" ")), ...(several ? r.terms.map((term, i) => cells(term, i, true).join(" ")) : [])];
  const missing = wanted.filter(w => !screen.includes(w)), values = [...$("regressionPanel").querySelectorAll("details")].at(-2).querySelectorAll("tbody tr");
  chk(`${label}: on screen`, !missing.length && fitted.every((v, i) => values[i].cells[2].textContent === v), `not on screen: ${missing.join(" / ")} in ${screen.slice(0, 700)}`);
  const inBoth = [`${meta} · τ² = ${f3(ml.tau2)} · ${het} · ${r2} · ${fit}`, `${qe}, p ${pText(r.QEp)}.`, `${qm}, p ${pText(t.QMp)}.`, ...lines.map(line => `| ${line.join(" | ")}`),
    ...(several ? r.terms.map((term, i) => `| ${cells(term, i, false).join(" | ")}`) : []), ...fitted.map(v => `| ${v} |`)];
  for (const [name, text] of [["HTML", htmlText(await report())], ["Word", await wordText()]]) {
    const at = text.slice(text.indexOf("Meta-Regression |")), lacks = inBoth.filter(w => !at.includes(w));
    chk(`${label}: in the ${name} report`, !lacks.length, `lacks ${lacks.join(" / ")} in ${at.slice(0, 700)}`);
  }
};
level("95");
for (const [type, name] of [["IRR", "random, interaction"], ["PLO", "random, continuous and categorical"], ["IR", "random, quadratic"], ["OR", "random, categorical, no information, missing"]]) {
  const r = rowNamed(type, name);
  removeModerators();
  typeRegression(r);
  await run();
  await checkRegression(r, "95", "z", Z[95]);
}
const two = rowNamed("OR", "bcg, latitude and allocation"), typeContrast = weights => {
  const section = $("regressionPanel").querySelector(".contrast-section");
  section.querySelectorAll(".contrast-weight").forEach((el, i) => { el.value = weights[i]; });
  section.querySelector(".contrast-test-btn").click();
  return section.querySelector(".contrast-result").textContent.replace(/\s+/g, " ");
};
removeModerators();
typeRegression(two);
for (const test of ["z", "t"]) for (const l of ["90", "95", "99"]) {
  const crit = (test === "t" ? T9 : Z)[l];
  choose("ciMethod", test === "t" ? "t" : "normal");
  level(l);
  await run();
  await checkRegression(two, l, test, crit);
  two.contrasts.forEach((weights, i) => {
    const c = two.ml[test].contrasts[i], got = typeContrast(weights);
    chk(`  contrast ${i + 1}`, got.includes(`${test === "t" ? "t(9)" : "z"}p${l}% CI ${f3(c.est)} ${f3(c.se)} ${f3(c.stat)} ${pTable(c.p)} ${ci(f3(c.est - crit * c.se), f3(c.est + crit * c.se))}`), got);
  });
}
$("regressionPanel").querySelector(".vcov-download-btn").id = "vcovDownload";
const vcov = (await download("vcovDownload")).replace(/^\uFEFF/, "").trim().split(/\r?\n/).map(line => line.split(","));
chk("covariance matrix in the CSV file", vcov[0].slice(1).join() === two.colNames.join() && two.ml.vcov.every((v, i) => vcov[i + 1][0] === two.colNames[i] && v.every((x, j) => Math.abs(vcov[i + 1][j + 1] - x) <= 1e-6 * two.ml.se[i] * two.ml.se[j])), JSON.stringify(vcov));
choose("ciMethod", "normal");
level("95");

finish("tests of the numbers of a GLMM meta-regression");
