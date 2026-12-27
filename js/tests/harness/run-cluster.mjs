// =============================================================================
// run-cluster.mjs — effects in clusters: the app against clubSandwich (CR2 with Satterthwaite df), metafor's robust() (CR1) and robumeta
//
//   node js/tests/harness/run-cluster.mjs               (about 1 s, also part of run_tests.mjs)
//
// Reference values: js/tests/crosscheck_cluster.json, written by scripts/crosscheck_cluster.R. What its fields mean is in its `about`.
// =============================================================================
import { readFileSync } from "node:fs";
import { rvePooled, robustMeta, eggerTest, fatPetTest, metaRegression, robustOf } from "../../stats/analysis.js";
import { tCDF, tCritical } from "../../core/utils.js";

const { datasets, skipped } = JSON.parse(readFileSync(new URL("../crosscheck_cluster.json", import.meta.url), "utf8"));
let checks = 0, failed = 0;
function compare(where, got, want, tol = 1e-6) {                             // relative; absolute for values below 1e-3
  if (want === null) return;
  checks++;
  if (Math.abs(got - want) <= tol * Math.max(Math.abs(want), 1e-3)) return;
  failed++;
  console.log(`❌ ${where}: app ${got}, R ${want}`);
}
const studiesOf = d => d.data.yi.map((yi, i) => {
  const vi = d.data.vi[i], mods = {};
  for (const name of ["x", "z", "g", "gb", "gc"]) if (d.data[name]) mods[name] = d.data[name][i];
  return { yi, vi, se: Math.sqrt(vi), w: 1 / vi, cluster: String(d.data.cluster[i]), mods };
});

function claim(where, ok, got = "") {
  checks++;
  if (ok) return;
  failed++;
  console.log(`❌ ${where} ${got}`);
}

// ---- Every estimate, SE, df, t, p and interval, with both corrections, at 95% and 90%. No number for exactly the coefficients and contrasts that are not determined ----
const NUMBERS = ["se", "df", "t", "p", "lo", "hi"], LEVELS = [[0.05, "95"], [0.1, "90"]];
// got: { est, se, df, t, p, lo, hi, undetermined }
function compareOne(where, got, want, j, level, undetermined) {
  compare(`${where}, estimate`, got.est, want.est[j]);
  claim(`${where}: ${undetermined ? "not determined, but the app does not say so" : "determined, but the app says that it is not"}`, got.undetermined === undetermined);
  if (undetermined) return claim(`${where}: not determined, but there is a number`, NUMBERS.every(f => Number.isNaN(got[f])), JSON.stringify(got));
  for (const f of NUMBERS) compare(`${where}, ${f}`, got[f], want[f === "lo" || f === "hi" ? f + level : f][j]);
}
const interval = (est, se, df, alpha) => { const half = tCritical(df, alpha) * se; return { lo: est - half, hi: est + half }; };
const biasTest = (r, name, est, alpha) => { const [se, df, t, p, undetermined] = ["SE", "Df", "Z", "P", "Undetermined"].map(f => r[`robust${name}${f}`]); return { est, se, df, t, p, undetermined, ...interval(est, se, df, alpha) }; };
const APP = {
  pooled: (s, c, alpha, correction) => { const m = robustMeta(s, "REML", "normal", alpha, correction);
    return { error: m.robustError, tau2: m.tau2, coefs: m.robustError ? [] : [{ est: m.RE, se: m.robustSE, df: m.robustDf, t: m.robustStat, p: m.robustPval, lo: m.robustCiLow, hi: m.robustCiHigh, undetermined: m.robustUndetermined }] }; },
  fat: (s, c, alpha, correction) => { const r = fatPetTest(s, correction); return { error: r.robustError, coefs: r.robustError ? [] : [biasTest(r, "Intercept", r.intercept, alpha), biasTest(r, "Slope", r.slope, alpha)] }; },
  Egger: (s, c, alpha, correction) => { const r = eggerTest(s, correction); return { error: r.robustError, coefs: r.robustError ? [] : [biasTest(r, "Slope", r.slope, alpha), biasTest(r, "Intercept", r.intercept, alpha)] }; },
  regression: (s, c, alpha, correction) => { const r = metaRegression(s, c.moderators, "REML", "normal", { alpha, interactions: c.interactions ?? [], correction });
    return { error: r.robustError, tau2: r.tau2, names: r.colNames, reg: r, coefs: r.robustError ? [] : r.colNames.map((_, j) => ({ est: r.beta[j], se: r.robustSE[j], df: r.robustDf[j], t: r.robustZ[j], p: r.robustP[j], lo: r.robustCi[j][0], hi: r.robustCi[j][1], undetermined: r.robustUndetermined[j] })) }; },
  rve: (s, c, alpha, correction) => { const r = rvePooled(s, { alpha, correction, moderators: c.moderators, ...(c.weights === "HIER" ? { omega2: "MoM" } : { rho: c.rho }) });
    return { error: r.error, tau2: r.tau2, omega2: r.omega2, coefs: r.error ? [] : r.coefs.map(({ ci: [lo, hi], ...x }) => ({ ...x, lo, hi })) }; },
};
const REASON = /^(Fewer clusters|Too few clusters)/;                         // C ≤ p
for (const d of datasets) {
  const studies = studiesOf(d);
  for (const c of d.cases) for (const analysis of c.analysis === "fat" ? ["fat", "Egger"] : [c.analysis]) for (const correction of ["CR2", "CR1"]) for (const [alpha, level] of LEVELS) {
    const where = `${d.name}, ${analysis === "Egger" ? analysis : c.label}, ${correction}, ${level}%`, r = APP[analysis](studies, c, alpha, correction), want = c[correction];
    if (c.refused || r.error) { claim(`${where}: ${c.refused ? "refused in R's file" : "not refused in R's file"}, app says`, !!c.refused && REASON.test(r.error ?? ""), r.error); continue; }
    if (r.names) claim(`${where}: names of the coefficients`, r.names.join() === c.colNames.join(), r.names.join());
    if (analysis === "regression" || analysis === "rve") compare(`${where}, τ²`, r.tau2, c.tau2);
    if (c.weights === "HIER") compare(`${where}, ω²`, r.omega2, c.omega2);
    c.colNames.forEach((name, j) => compareOne(`${where}, ${name}`, r.coefs[j], want, j, level, c.undetermined.includes(name)));
    // Contrasts: any combination of the coefficients, from what metaRegression() keeps of the clusters
    for (const { L, undetermined, [correction]: w } of c.contrasts ?? []) {
      const { beta, robustFit } = r.reg, est = L.reduce((s, l, j) => s + l * beta[j], 0), row = robustFit.back[0].map((_, i) => L.reduce((s, l, j) => s + l * robustFit.back[j][i], 0));
      const { se, df, undetermined: none } = robustOf(robustFit, row), t = est / se;
      compareOne(`${where}, contrast ${L}`, { est, se, df, t, p: 2 * tCDF(-Math.abs(t), df), undetermined: none, ...interval(est, se, df, alpha) }, w, 0, level, undetermined);
    }
  }
}

// ---- With one effect per cluster only τ² + ω² can be estimated: HIER is then the same as CORR, also where robu() stops ----
for (const d of datasets.filter(d => new Set(d.data.cluster).size === d.data.cluster.length)) {
  const studies = studiesOf(d);
  for (const moderators of [[], ["x"]]) {
    const where = `${d.name}, one effect per cluster, ${moderators[0] ?? "pooled"}`, hier = rvePooled(studies, { moderators, omega2: "MoM" }), corr = rvePooled(studies, { moderators });
    compare(`${where}, τ²`, hier.tau2, corr.tau2);
    compare(`${where}, ω²`, hier.omega2, 0);
    corr.coefs.forEach((c, j) => { compare(`${where}, ${c.name}`, hier.coefs[j].est, c.est); compare(`${where}, SE of ${c.name}`, hier.coefs[j].se, c.se); });
  }
}
if (!skipped.some(s => s.dataset === "bcg")) { failed++; console.log("❌ bcg is no longer among the cases where robu() stops"); }

console.log(failed ? `→ FAIL: ${failed} of ${checks} comparisons for effects in clusters differ` : `✅ Effects in clusters: ${checks} comparisons with clubSandwich, metafor and robumeta agree`);
process.exit(failed ? 1 : 0);
