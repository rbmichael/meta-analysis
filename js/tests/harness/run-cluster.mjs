// =============================================================================
// run-cluster.mjs — effects in clusters: the app against clubSandwich (CR2 with Satterthwaite df), metafor's robust() (CR1) and robumeta
//
//   node js/tests/harness/run-cluster.mjs               (about 10 s, also part of run_tests.mjs)
//
// Reference values: js/tests/crosscheck_cluster.json, written by scripts/crosscheck_cluster.R. What its fields mean is in its `about`.
// =============================================================================
import { readFileSync } from "node:fs";
import { rvePooled, robustMeta, eggerTest, fatPetTest, metaRegression, robustOf, robustTest, testContrast, compute, largeCluster } from "../../stats/analysis.js";
import { uncorrelated } from "../../stats/glmm-regression.js";
import { symmetricEigen } from "../../core/linalg.js";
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
    return { error: r.robustError, tau2: r.tau2, names: r.colNames, reg: r, fit: r.robustFit, coefs: r.robustError ? [] : r.colNames.map((_, j) => ({ est: r.beta[j], se: r.robustSE[j], df: r.robustDf[j], t: r.robustZ[j], p: r.robustP[j], lo: r.robustCi[j][0], hi: r.robustCi[j][1], undetermined: r.robustUndetermined[j] })) }; },
  rve: (s, c, alpha, correction) => { const r = rvePooled(s, { alpha, correction, moderators: c.moderators, ...(c.weights === "HIER" ? { omega2: "MoM" } : { rho: c.rho }) });
    return { error: r.error, tau2: r.tau2, omega2: r.omega2, fit: r.robustFit, coefs: r.error ? [] : r.coefs.map(({ ci: [lo, hi], ...x }) => ({ ...x, lo, hi })) }; },
};
// A joint test: what the app says, against R. `null` in R's file means no test there: df2 ≤ 0, or a robust variance that is only noise
let withoutHTZ = 0;
function compareTest(where, got, want, undetermined, count = true) {
  claim(`${where}: ${undetermined ? "not determined, but the app does not say so" : "determined, but the app says that it is not"}`, (got.reason === "undetermined") === undetermined, got.reason);
  claim(`${where}: df1`, got.df1 === want.df1, got.df1);
  const none = undetermined || want.F === null;
  claim(`${where}: ${none ? "a number without a test, or no reason" : "no test"}`, none ? [got.F, got.df2, got.p].every(Number.isNaN) && got.reason !== null : got.reason === null, JSON.stringify(got));
  if (none && !undetermined && /df2/.test(want.why)) { withoutHTZ += count; claim(`${where}: the reason is not the df`, got.reason === "few_clusters", got.reason); }
  if (!none) for (const f of ["F", "df2", "p"]) compare(`${where}, ${f}`, got[f], want[f]);
}
const REASON = /^(\d+ clusters are too few|Too few clusters)/;                         // C ≤ p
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
      const { est: whole, robust: { se, df, stat, p, ci: [lo, hi], reason } } = testContrast(r.reg, L), at = `${where}, contrast ${L}`;
      claim(`${at}: another estimate`, whole === est || Math.abs(whole - est) < 1e-12 * Math.max(...beta.map(Math.abs)), whole);
      claim(`${at}: another df or SE from robustOf()`, Object.is(robustOf(robustFit, row).df, df) && Object.is(robustOf(robustFit, row).se, se));
      compareOne(at, { est, se, df, t: stat, p, lo, hi, undetermined: reason === "undetermined" }, w, 0, level, undetermined);
      // The joint test of one combination is the t test squared
      const { F, df1, df2, p: pF } = robustTest(robustFit, [row]);
      if (!undetermined && w.t[0] !== null) { compare(`${at}, F`, F, stat ** 2, 1e-9); compare(`${at}, df of F`, df2, df, 1e-9); compare(`${at}, p of F`, pF, p, 1e-9); claim(`${at}: df1`, df1 === 1, df1); }
    }
    // Joint tests: all slopes, each moderator, and some more: all from the parts of the fit, and the first two also as metaRegression() gives them
    for (const { name, terms, undetermined, [correction]: w } of c.tests ?? []) {
      const at = `${where}, joint test ${name}`, columns = terms.map(t => c.colNames.indexOf(t));
      const got = robustTest(r.fit, columns.map(j => r.fit.back[j]));
      compareTest(at, got, w, undetermined);
      if (!r.reg) continue;
      const own = name === "QM" ? r.reg.robustQM : r.reg.modTests.find(t => t.name === name)?.robust;
      if (own) for (const f of ["F", "df1", "df2", "p", "reason"]) claim(`${at}: metaRegression() has another ${f}`, Object.is(own[f], got[f]), own[f]); else claim(`${at}: not in metaRegression()`, name === "x,z");
    }
  }
}

// ---- The joint tests with x far from 0 and in other units, and with another reference category: the same numbers from R. With an interaction that holds for the test of all slopes and for that of the interaction ----
const CHANGES = [["x + 2000, another reference category", x => x + 2000, (g, levels) => `level ${9 - levels.indexOf(g)}`], ["10⁷ − 40·x", x => 1e7 - 40 * x, g => g]];
for (const d of datasets) for (const [what, change, other] of CHANGES) {
  const studies = studiesOf(d).map(s => ({ ...s, mods: { ...s.mods, ...(s.mods.x === undefined ? {} : { x: change(s.mods.x) }), ...(s.mods.g === undefined ? {} : { g: other(s.mods.g, d.levels) }) } }));
  for (const c of d.cases) for (const correction of ["CR2", "CR1"]) if (!c.refused && c.tests?.length && (c.analysis === "regression" || c.analysis === "rve")) {
    const r = APP[c.analysis](studies, c, 0.05, correction);
    if (r.error) { claim(`${d.name}, ${c.label}, ${what}: refused`, false, r.error); continue; }
    for (const { name, terms, undetermined, [correction]: w } of c.tests) {
      if (c.interactions?.length && name !== "QM" && name !== c.interactions[0].name) continue;
      const own = !r.reg ? robustTest(r.fit, terms.map(t => r.fit.back[c.colNames.indexOf(t)])) : name === "QM" ? r.reg.robustQM : r.reg.modTests.find(t => t.name === name)?.robust;
      if (own) compareTest(`${d.name}, ${c.label}, ${correction}, ${what}, joint test ${name}`, own, w, undetermined, false);
    }
  }
}

// ---- Why there is no robust test: the reason must be right, and there is none if there are no robust results at all ----
{
  // sets: [level, clusters, variance, spread of the effects]. Three effects per cluster
  const make = (sets, name = g => g, cluster = c => c) => sets.flatMap(([g, clusters, vi, spread], n) => Array.from({ length: 3 * clusters }, (_, i) => {
    const c = Math.floor(i / 3); return { yi: 0.2 * n + spread * Math.sin(7 * n + 3 * c + i), vi, se: Math.sqrt(vi), w: 1 / vi, cluster: cluster(`${g}${c}`), mods: { g: name(g), one: "same" } }; }));
  const g = [{ key: "g", type: "categorical" }], fit = (studies, correction, moderators = g) => metaRegression(studies, moderators, "DL", "normal", { correction });
  const contrast = (r, L) => testContrast(r, L).robust, isNone = t => [t.F, t.df2, t.p].every(Number.isNaN);
  for (const correction of ["CR2", "CR1"]) {
    // Level c is in one cluster, and level a is very imprecise. Then b − a and c − a are determined but for a millionth, because nearly all their uncertainty is that of a; but c − b, which
    // the same test has in it, is not. With b as the reference category, c − b is a coefficient of its own
    const imprecise = [["a", 6, 1e6, 100], ["b", 6, 0.01, 0.1], ["c", 1, 0.01, 0.1]], r = fit(make(imprecise), correction), other = fit(make(imprecise, g => ({ a: "z", b: "k", c: "l" }[g])), correction);
    claim(`${correction}, a difference that is not determined, coefficients`, r.robustUndetermined.join() === "false,false,false" && other.robustUndetermined.join() === "false,true,false", r.robustUndetermined);
    for (const x of [r, other]) claim(`${correction}, a difference that is not determined, joint test`, x.robustQM.reason === "undetermined" && isNone(x.robustQM) && x.robustQM.df1 === 2 && x.modTests[0].robust === x.robustQM, JSON.stringify(x.robustQM));
    claim(`${correction}, a contrast that is not determined`, contrast(r, [0, -1, 1]).reason === "undetermined" && contrast(r, [0, 1, 0]).reason === null);
    // Levels b and c have no residuals: b − a and c − a have an SE, but c − b has not
    const exact = fit(make([["a", 6, 0.01, 0.1], ["b", 4, 0.01, 0], ["c", 4, 0.01, 0]]), correction);
    claim(`${correction}, a difference without residuals`, exact.robustSE.every(Number.isFinite) && exact.robustQM.reason === "no_variance" && isNone(exact.robustQM), JSON.stringify(exact.robustQM));
    claim(`${correction}, a contrast without residuals`, contrast(exact, [0, -1, 1]).reason === "no_variance" && Number.isNaN(contrast(exact, [0, -1, 1]).p) && contrast(exact, [0, 0, 0]).reason === "no_coefficients");
    // A slope for each level, and two levels in two clusters, with other values of x in each effect: the CR1 scores of these two clusters cancel out, so that the variance of a combination is 0, although
    // there are residuals. metafor's anova(robust()) gives F(5, 6) = 1.5e15 for such data. With CR2 there are too few clusters
    const slopes = make([["a", 8, 0.01, 0.1], ["b", 2, 0.01, 0.1], ["c", 2, 0.01, 0.1]]).map((s, i) => ({ ...s, mods: { ...s.mods, x: Math.cos(5 * i) } }));
    const crossed = metaRegression(slopes, [{ key: "x", type: "continuous" }, ...g], "DL", "normal", { correction, interactions: [{ name: "x×g", termA: "x", termB: "g" }] }).robustQM;
    claim(`${correction}, slopes of levels in two clusters`, crossed.reason === (correction === "CR1" ? "no_variance" : "few_clusters") && isNone(crossed) && crossed.df1 === 5, JSON.stringify(crossed));
    // One category only: a term without a coefficient
    const usual = [["a", 4, 0.01, 0.1], ["b", 4, 0.01, 0.1]], single = fit(make(usual), correction, [...g, { key: "one", type: "categorical" }]);
    claim(`${correction}, a term without a coefficient`, single.modTests[1].robust.reason === "no_coefficients" && single.modTests[1].robust.df1 === 0 && single.modTests[0].robust.reason === null && single.robustQM.reason === null);
    claim(`${correction}, no moderators`, fit(make(usual), correction, []).robustQM.reason === "no_coefficients");
    // No robust results: null, not undefined
    const none = { "no clusters": fit(make(usual, g => g, () => ""), correction), "as many coefficients as clusters": fit(make(usual, g => g, c => c < "b" ? "1" : "2"), correction), "too few studies": fit(make(usual).slice(0, 1), correction),
      GLMM: metaRegression([[3, 17, 5, 15], [2, 28, 6, 24], [8, 42, 9, 41], [1, 19, 4, 16], [7, 33, 9, 31]].map(([a, b, c, d], i) => ({ ...compute({ a, b, c, d }, "OR"), a, b, c, d, cluster: `c${i}`, mods: { x: i % 3 } })), [{ key: "x", type: "continuous" }], "GLMM", "normal", { type: "OR", correction }) };
    for (const [what, x] of Object.entries(none)) claim(`${correction}, ${what}: no robust tests`, x.robustQM === null && x.modTests.every(t => t.robust === null) && (x.rankDeficient || x.modTests.length === 1 && contrast(x, x.beta.map(() => 1)) === null) && !x.isClustered);
    claim(`${correction}, as many coefficients as clusters: the reason`, REASON.test(none["as many coefficients as clusters"].robustError));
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
claim("the cases in which HTZ gives no test because of the df", withoutHTZ === 2 * 12, withoutHTZ);

// ---- A cluster of more than 100 effects is calculated without eigenvectors, but not if it (almost) alone determines a coefficient: is each of the two ways among the cases compared above? ----
{
  const ways = { yes: 0, no: 0 };
  for (const d of datasets.filter(d => d.name.startsWith("large cluster"))) for (const c of d.cases.filter(c => c.analysis !== "rve")) {
    const { data } = d, column = { intercept: () => 1, "sqrt(vi)": i => Math.sqrt(data.vi[i]), x: i => data.x[i], z: i => data.z[i] };
    const value = (name, i) => name.startsWith("x×g:") ? data.x[i] * (data.g[i] === name.slice(4)) : name.startsWith("g:") ? +(data.g[i] === name.slice(2)) : column[name](i);
    const root = data.vi.map(v => Math.sqrt(1 / (v + c.tau2))), k = root.length, U = uncorrelated(root.map((r, i) => c.colNames.map(name => r * value(name, i)))).Z.map(z => z.map(v => v / Math.sqrt(k)));
    const rows = root.map((_, i) => i).filter(i => data.cluster[i] === data.cluster.find(id => data.cluster.filter(other => other === id).length > 100)), Uc = rows.map(i => U[i]);
    const variances = rows.map(i => root[i] ** -2), most = Math.max(...variances), largest = Math.max(...symmetricEigen(c.colNames.map((_, a) => c.colNames.map((_, b) => Uc.reduce((s, u) => s + u[a] * u[b], 0)))).values);
    const quick = largeCluster(Uc, variances.map(v => v / most), largest) !== null, meant = !c.undetermined.length && d.name !== "large cluster far from the others";
    claim(`${d.name}, ${c.label}: ${quick ? "without" : "with"} eigenvectors`, quick === meant, `largest eigenvalue 1 − ${1 - largest}`);
    ways[quick ? "yes" : "no"]++;
  }
  claim("clusters with and without eigenvectors", ways.yes >= 10 && ways.no >= 4, JSON.stringify(ways));
}
if (!skipped.some(s => s.dataset === "bcg")) { failed++; console.log("❌ bcg is no longer among the cases where robu() stops"); }

console.log(failed ? `→ FAIL: ${failed} of ${checks} comparisons for effects in clusters differ` : `✅ Effects in clusters: ${checks} comparisons with clubSandwich, metafor and robumeta agree`);
process.exit(failed ? 1 : 0);
