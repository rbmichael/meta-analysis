// =============================================================================
// run-ui-datasets.mjs — published datasets through the real page, against R
//
//   node js/tests/harness/run-ui-datasets.mjs          (also part of run_tests.mjs, as its own process)
//
// The data are typed into the table, and the numbers on screen, in the HTML report and in the Word report are compared with
// ui_reference.json at 90%, 95% and 99%. That file comes from scripts/ui_reference.R. Never put app output in it.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, choose, fill, fillMV, addModerator, run, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const LEVELS = ["90", "95", "99"];
const f = (v, d = 3) => v.toFixed(d);
const p = v => v < 0.001 ? "< .001" : `= ${f(v).slice(1)}`;               // in running text and in most report tables
const pShort = v => p(v).replace("= ", "");                                // in tables where the header says p
const ci = (lo, hi, d) => `[${f(lo, d)}, ${f(hi, d)}]`;
const label = i => `T${i + 1}`;
const pct = v => `${f(v, 1)}%`;

// One test for the screen and one for each report. Cells are separated by " | " in the reports, by spaces on screen.
let shown;
const readReports = async () => { shown = { HTML: htmlText(await report()), Word: await wordText() }; };
const compare = (name, { screen: [id, ...onScreen], reports }) => {
  const missing = (text, wanted) => wanted.filter(t => !text.includes(t)).slice(0, 4).join("  //  ");
  const spaced = screenText(id).replace(/ \| /g, " ");
  const parts = [["screen", missing(spaced, onScreen)], ...["HTML", "Word"].map(k => [k, missing(shown[k], reports)])].filter(([, m]) => m);
  chk(name, parts.length === 0, parts.map(([k, m]) => `${k} lacks: ${m}`).join("\n            "));
};

// Pooled estimates, study table, sensitivity, influence and bias. T: transformation to the scale of the screen.
const pooled = (name, L, r, T) => {
  const [re, reSE, reLo, reHi] = r.RE, [fe, feSE, feLo, feHi] = r.FE, CI = `${L}% CI`, tci = (a, b) => ci(T(a), T(b)), full = T(re);
  const bounded = ([v, lo, hi], unit = "") => [f(v) + unit, `[${f(lo)}${unit}, ${f(hi)}${unit}]`];
  compare(`${name}: pooled estimates, intervals and heterogeneity`, {
    screen: ["results", `${f(full)} SE = ${f(reSE)} ${CI} ${tci(reLo, reHi)}`, `${f(T(fe))} SE = ${f(feSE)} ${CI} ${tci(feLo, feHi)}`, `= ${f(r.stat)}, p ${p(r.p)}`,
      `Prediction interval ${tci(...r.PI)}`, `τ²=${bounded(r.tau2).join(" ")}`, `I²=${bounded(r.I2, "%").join(" ")}`, `H²-CI=${ci(...r.H2)}`, `Q(${r.Q[1]}) = ${f(r.Q[0])}`],
    reports: [`Random Effects (RE) | ${f(full)}, SE = ${f(reSE)}, ${CI} ${tci(reLo, reHi)}`, `Fixed Effects (FE) | ${f(T(fe))}, SE = ${f(feSE)}, ${CI} ${tci(feLo, feHi)}`,
      `statistic | ${f(r.stat)}, p ${p(r.p)}`, `${L}% Prediction interval (PI) | ${tci(...r.PI)}`, `τ² | ${bounded(r.tau2).join(`, ${CI} `)}`, `I² | ${bounded(r.I2, "%").join(`, ${CI} `)}`,
      `H²-CI | ${ci(...r.H2)}`, `Q (df = ${r.Q[1]}) | ${f(r.Q[0])}`],
  });
  compare(`${name}: study table`, {
    screen: ["studyTable", `${CI} (low)`, ...r.studies.map(([y, lo, hi, se, w, wFE], i) => `${label(i)} ${f(T(y))} ${f(T(lo))} ${f(T(hi))} ${f(se)} ${pct(w)} ${pct(wFE)}`)],
    reports: r.studies.map(([y, lo, hi, se, w, wFE], i) => `${label(i)} | ${f(T(y))} | ${f(se)} | ${tci(lo, hi)} | ${pct(w)} | ${pct(wFE)} |`),
  });
  const loo = r.loo.map(([y, lo, hi, I2, tau2, pv]) => [T(y), T(lo), T(hi), I2, tau2].map(v => f(v)).concat(pShort(pv)));
  const DL = r.DL.map((v, i) => f(i < 3 ? T(v) : v)), changes = r.loo.map(l => (l[5] < 0.05) !== (r.p < 0.05) ? " *" : "");
  compare(`${name}: leave-one-out and the DL estimator`, {
    screen: ["sensitivityPanel", ...loo.map((c, i) => `${label(i)} ${c.join(" ")}`), DL.join(" ")],
    reports: [...loo.map((c, i) => `${label(i)}${changes[i]} | ${c.join(" | ")} |`), `(DL) | ${DL.join(" | ")} |`],
  });
  const infl = r.influence.map(v => v.map(x => f(x)));
  const k = r.studies.length, flag = v => Math.abs(v[3] - 1) > 1 / k ? (v[3] < 1 ? "Lo-CovRatio" : "Hi-CovRatio") : "";
  for (const [where, text, sep] of [["screen", screenText("influenceDiagTable"), " "], ["HTML", shown.HTML, " | "], ["Word", shown.Word, " | "]]) {
    // Some columns are not in the reference (Δτ², DFBETA), so each row is cut up instead of searched
    const table = text.slice(text.indexOf("Hat"));
    const bad = r.influence.filter((v, i) => {
      const row = table.slice(table.indexOf(`${label(i)}${sep}`)).split(sep), [y, z, dffits, cov, hat, cook] = infl[i];
      const cells = [row[1], row[3], row[5], row[6], row[7], row[8]];
      const flags = table.slice(table.indexOf(`${label(i)}${sep}`), i + 1 < k ? table.indexOf(`${label(i + 1)}${sep}`) : undefined).match(/..-CovRatio/)?.[0] ?? "";
      return cells.join() !== [y, z, dffits, cov, hat, cook].join() || flags !== flag(v);
    });
    chk(`${name}: influence diagnostics, ${where}`, bad.length === 0, JSON.stringify(bad[0]));
  }
  compare(`${name}: tests of bias`, {
    screen: ["pubBiasStats", `Egger: intercept = ${f(r.egger[0])},`, `p ${p(r.egger[1])}`, `Begg: τ = ${f(r.begg[0])},`, `p ${p(r.begg[1])}`, `${CI} ${tci(r.henmiCopas[1], r.henmiCopas[2])}`],
    reports: [`Egger’s test (intercept) | ${f(r.egger[0])}, SE = `, `] | ${p(r.egger[1])} | Begg’s test`, `τ) | ${f(r.begg[0])} | ${p(r.begg[1])}`, `Henmi-Copas CI | ${f(T(r.henmiCopas[0]))}, SE = `, `${CI} ${tci(r.henmiCopas[1], r.henmiCopas[2])}`],
  });
};

const same = x => x, bcg = REF.bcg.counts.map((c, i) => [label(i), ...c, "", ""]);
for (const L of LEVELS) {
  console.log(`--- ${L}% ---`);
  choose("ciLevel", L);
  for (const type of ["OR", "RR"]) {
    fill(type, bcg);
    await run(); await readReports();
    pooled(`BCG, ${type}`, L, REF.bcg[type][L], Math.exp);
    if (type === "OR") {
      const grid = REF.bcg.bayes.map(b => [...b.sigma.map(String), f(Math.exp(b.mean)), ci(...b.ci[L].map(Math.exp)), f(b.BF10)]);
      compare("BCG, OR: prior sensitivity", { screen: ["bayesSensitivity", `${L}% CrI`, ...grid.map(g => g.join(" "))], reports: [`${L}% CrI | BF₁₀`, ...grid.map(g => g.join(" | "))] });
    }
  }

  addModerator("ablat", REF.bcg.ablat);
  $("modType").value = "categorical"; addModerator("alloc", REF.bcg.alloc); $("modType").value = "linear";
  fill("OR", bcg);
  REF.bcg.ablat.forEach((v, i) => { for (const [n, x] of [["ablat", v], ["alloc", REF.bcg.alloc[i]]]) $("inputTable").rows[i + 1].querySelector(`input[data-mod="${n}"]`).value = x; });
  choose("ciMethod", "KH");
  await run(); await readReports();
  const reg = REF.bcg.regression[L];
  const coef = reg.coef.map(([n, b, se, t, pv, lo, hi]) => [n.replace("intrcpt", "intercept").replace("alloc", "alloc:"), f(b), f(se), f(t), pv, ci(lo, hi)]);
  compare("BCG, regression with Knapp-Hartung", {
    screen: ["regressionPanel", `${L}% CI`, ...coef.map(c => c.map(x => typeof x === "number" ? pShort(x) : x).join(" ")), `F(3, 9) = ${f(reg.QM[0])}, p ${p(reg.QM[3])}`, `F(2, 9) = ${f(reg.alloc[0])}, p ${p(reg.alloc[1])}`,
      `QE(9) = ${f(reg.QE[0])}, p ${p(reg.QE[2])}`, `τ² = ${f(reg.tau2)}`, `R² = ${f(reg.R2)}%`, ...reg.fitted.map(v => v.map(x => f(x)).join(" "))],
    reports: [`p | ${L}% CI | VIF`, ...coef.map(c => c.map(x => typeof x === "number" ? p(x) : x).join(" | ")), `F(3, 9) = ${f(reg.QM[0])}, p ${p(reg.QM[3])}`, `alloc | ${f(reg.alloc[0])} |`,
      `QE(9) = ${f(reg.QE[0])}, p ${p(reg.QE[2])}`, `τ² = ${f(reg.tau2)}`, `R² = ${f(reg.R2)}%`, ...reg.fitted.map(v => v.map(x => f(x)).join(" | "))],
  });
  ["ablat", "alloc"].forEach(n => [...$("modTags").children].find(t => t.textContent.includes(n)).querySelector("button").click());

  fill("MD", REF.normand.rows.map((r, i) => [label(i), ...r, "", ""]));
  await run(); await readReports();
  pooled("Normand, MD with Knapp-Hartung", L, REF.normand.MD[L], same);
  choose("ciMethod", "normal");

  fill("GENERIC", REF.konstantopoulos.rows.map(([y, v, c], i) => [label(i), y, v, "", `d${c}`]));
  await run(); await readReports();
  const c = REF.konstantopoulos.clustered[L], [mu, se, lo, hi, z] = c.three, [rLo, rHi, rSE, rT] = c.robust;
  compare("Konstantopoulos, cluster-robust interval", {
    screen: ["results", `Robust CI ${ci(rLo, rHi)} SE = ${f(rSE)} t(${c.robustDf}) = ${f(rT)} p ${p(c.robustP)}`],
    reports: [`| ${ci(rLo, rHi)} · SE = ${f(rSE)} · t(${c.robustDf}) = ${f(rT)}, p ${p(c.robustP)}`],
  });
  compare("Konstantopoulos, three-level model", {
    screen: ["threeLevelSummary", `estimate: ${f(mu)} ${L}% CI ${ci(lo, hi)} SE = ${f(se)} z = ${f(z)}`, `σ²within=${f(c.sigma2[1])} · σ²between=${f(c.sigma2[0])}`],
    reports: [`Pooled estimate | ${f(mu)}, ${L}% CI ${ci(lo, hi)}`, `σ²_within | ${f(c.sigma2[1])} | σ²_between | ${f(c.sigma2[0])}`],
  });
}

console.log("--- Berkey, multivariate ---");
choose("mvStruct", "UN");
for (const [model, mods] of [["plain", []], ["year", ["x"]]]) {
  fillMV(REF.berkey.rows.map(r => r.slice(0, mods.length ? 5 : 4)), mods);
  for (const L of LEVELS) {
    choose("mvCiLevel", L);
    await run(); await readReports();
    const m = REF.berkey.multivariate[L], r = m[model];
    const line = ([, b, se, lo, hi, z]) => [f(b, 4), f(se, 4), ci(lo, hi, 4), f(z)];
    compare(`${L}%, ${mods.length ? "with" : "without"} a moderator: coefficients, tests and study table`, {
      screen: ["results", `${L}% CI`, ...r.coef.map(c => { const [b, ...rest] = line(c); return b + rest.join(" "); }), `${f(r.QE[0])} ${r.QE[1]}`],
      reports: [`${L}% CI`, ...r.coef.map(c => `| ${line(c).join(" | ")} | ${p(c[6])}`), `${f(r.QE[0])} | ${r.QE[1]} | ${p(r.QE[2])}`, ...(mods.length ? [`${f(r.QM[0])} | ${r.QM[1]} | ${p(r.QM[2])}`] : []),
        `log-lik = ${f(r.ll, 4)}`, ...m.studies.map(([y, v, s, lo, hi]) => `| ${f(y, 4)} | ${f(v, 4)} | ${f(s, 4)} | ${ci(lo, hi, 4)}`)],
    });
    chk(`${L}%: no false warning that the optimizer did not converge`, ![screenText("results"), shown.HTML, shown.Word].some(t => /converge/.test(t)));
    chk(`${L}%: study table on screen`, m.studies.every(([,,, lo, hi]) => screenText("studyTable").includes(ci(lo, hi, 4))), screenText("studyTable").slice(0, 300));
  }
}

finish("tests of published datasets on screen and in reports");
