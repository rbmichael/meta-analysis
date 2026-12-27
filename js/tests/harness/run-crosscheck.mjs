// =============================================================================
// run-crosscheck.mjs — app vs metafor on random and published data
//
//   node js/tests/harness/run-crosscheck.mjs            (also part of run_tests.mjs)
//
// Reads js/tests/crosscheck_reference.json, written by scripts/crosscheck.R. Every
// reference value comes from metafor or another independent source (see crosscheck.R), never from a
// copy of an app formula. The analyses of scripts/crosscheck_models.R are in crosscheck-models.mjs, those of
// scripts/crosscheck_glmm.R and crosscheck_glmm_reg.R (with reference files of their own) in crosscheck-glmm.mjs and crosscheck-glmm-reg.mjs.
//
// Known differences:
//   UCOR   looser tolerance: metafor's ₂F₁ (package gsl) is off by up to about 5e-4 of yi
//          when r is near 0. Direct integration agrees with the app.
//   RTET   looser tolerance: metafor fits this numerically. Its variance is wrong near ρ = ±1 (see scripts/tetrachoric_exact.R),
//          so "RTET up to ±1" compares with the exact root, and with metafor's variance only up to |ρ| = 0.9
//   SMD1   metafor (SMN) has 2n in the variance where the app has 2(n - 1), as in Hedges (1981)
//   GENQ*  only τ² is compared; metafor also pools with the custom weights
//   Fixed weights (selection model)  est and se are compared in units of the SE, tolerance 0.002:
//          when the best τ² is 0, metafor stops slightly above it (up to 8e-5 here)
//   Continuous selection models  the likelihood can have several maxima. So: the app's likelihood at
//          metafor's solution must equal metafor's, the app must find one at least as high, and the
//          estimates are compared (in units of the SE, tolerance 0.01) if both found the same one.
//   GOR    not in metafor: compared with the package genodds, and with two categories with metafor's OR
//   k = 2  the app gives no prediction interval
// =============================================================================
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { effectProfiles } from "../../core/profiles.js";
import { chiSquareQuantile } from "../../core/utils.js";
import { MIN_VAR } from "../../core/constants.js";
import { meta, metaMH, metaPeto, rvePooled, meta3level, eggerTest, beggTest, tesTest, influenceDiagnostics, pUniform, pCurve, veveaHedges, SELECTION_PRESETS,
  continuousNLL, halfNormalSelModel, negexpSelModel, powerSelModel, betaSelModel } from "../../stats/analysis.js";
import { metaRegression, permutationDesign } from "../../stats/regression.js";
import { trimFill } from "../../stats/trimfill.js";
import { permTestSync } from "../../stats/perm.js";
import { crosscheckModels } from "./crosscheck-models.mjs";
import { crosscheckGLMM } from "./crosscheck-glmm.mjs";
import { crosscheckGLMMRegression } from "./crosscheck-glmm-reg.mjs";

const TOL = { UCOR: 2e-4, RTET: 1e-3 };
const CI = { z: "normal", t: "t", knha: "KH" };
const at = (cols, i) => Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, [].concat(v)[i]]));

export function runCrosscheck(log = console.log) {
  const ref = JSON.parse(readFileSync(new URL("../crosscheck_reference.json", import.meta.url), "utf8"));
  let pass = 0, fail = 0;

  // One line per group: how many values were compared, the worst difference, and any failures.
  function group(label, body) {
    let n = 0, worst = 0;
    const bad = [];
    // scale: size of difference that counts as 1 (default: relative, with a floor of 0.01)
    body((what, app, r, tol = 1e-6, scale = Math.max(Math.abs(r ?? 0), 0.01)) => {
      n++;
      const none = x => x === null || x === undefined || !Number.isFinite(x);
      const d = none(app) && none(r) ? 0 : none(app) || none(r) ? Infinity : Math.abs(app - r) / scale;
      worst = Math.max(worst, d);
      if (d > tol) bad.push(`${what}: app ${app}, metafor ${r}`);
    });
    const ok = n > 0 && bad.length === 0;
    if (ok) pass++; else fail++;
    log(`  ${ok ? "✅" : "❌"} ${label}: ${n} values, largest difference ${worst.toExponential(1)}`);
    bad.slice(0, 5).forEach(b => log(`       ${b}`));
    if (bad.length > 5) log(`       … and ${bad.length - 5} more`);
  }

  const fields = (m, noPI) => ({
    tau2: m.tau2, I2: m.I2, Q: m.Q, est: m.RE, se: m.seRE, lo: m.ciLow, hi: m.ciHigh, p: m.pval,
    ...(noPI ? {} : { predLo: m.predLow, predHi: m.predHigh }),
  });
  function compareFit(chk, where, yi, vi, f, tol = 1e-5) {
    const m = meta(yi.map((y, i) => ({ yi: y, vi: vi[i], se: Math.sqrt(vi[i]), w: 1 / vi[i] })), f.method, CI[f.test]);
    for (const [key, app] of Object.entries(fields(m, yi.length < 3)))
      if (key in f) chk(`${where} ${f.method}/${f.test} ${key}`, app, f[key], tol,
                        key === "I2" ? 100 : key === "p" ? 1 : Math.max(Math.abs(f[key] ?? 0), f.se ?? 0, 0.01));
  }

  log(`--- Effect sizes and variances (metafor ${ref.meta.metafor}) ---`);
  for (const e of ref.effects) group(e.type === "GOR" ? `GOR (R: ${e.measure})` : e.type, chk => {
    e.yi.forEach((yi, i) => {
      const row = at(e.rows, i), o = effectProfiles[e.type].compute(row), se = Math.sqrt(e.vi[i]);
      chk(`yi ${JSON.stringify(row)}`, o.yi, yi, TOL[e.type] ?? 1e-6, Math.max(Math.abs(yi), se));
      const vi = e.vi0 ? e.vi0[i] + (e.vi[i] - e.vi0[i]) * row.n / (row.n - 1) : e.vi[i];
      chk(`vi ${JSON.stringify(row)}`, o.vi, vi, TOL[e.type] ?? 1e-6, vi);
    });
  });
  group("RTET up to ±1, against the exact root", chk => ref.tetrachoric.a.forEach((_, i) => {
    const { metaforYi, metaforVi, rho, vi, ...table } = at(ref.tetrachoric, i), o = effectProfiles.RTET.compute(table), where = JSON.stringify(table);
    chk(`valid ${where}`, Number(effectProfiles.RTET.validate(table).valid), 1);
    chk(`yi ${where}`, o.yi, rho, 1e-11, 1);
    chk(`vi ${where}`, o.vi, Math.max(vi, MIN_VAR), 1e-7, Math.max(vi, MIN_VAR));       // the app uses no variance below MIN_VAR
    if (Math.abs(rho) < 0.9999) chk(`yi, metafor's optimiser ${where}`, o.yi, metaforYi, 1e-4, 1);        // metafor's limit is 0.9999
    if (Math.abs(rho) < 0.9) chk(`vi, metafor's optimiser ${where}`, o.vi, metaforVi, 1e-3, metaforVi);
  }));
  // Mean of the app's variance over all samples, relative to the exact variance. The limits are those in the guide and in
  // docs/benchmark-data.md: it is always slightly too small.
  group("SMD1 against the exact variance", chk => ref.smdExact.n.forEach((n, i) => {
    const { delta, Ed2, var: exact } = at(ref.smdExact, i);
    const error = effectProfiles.SMD1.compute({ m: Math.sqrt(Ed2), sd: 1, n, ref: 0 }).vi / exact - 1;
    const where = `n = ${n}, δ = ${delta}: ${(100 * error).toFixed(1)}%`;
    chk(`${where}: too small`, Number(error < 0), 1);
    if (n >= 20 && delta <= 1) chk(where, error, 0, 0.04, 1);
    if (delta === 0.5 && n === 10) chk(where, error, -0.04, 0.005, 1);
    if (delta === 0.5 && n === 20) chk(where, error, -0.014, 0.001, 1);
  }));

  log("--- Pooling: every τ² estimator, random datasets ---");
  for (const method of new Set(ref.pool[0].fits.map(f => f.method))) group(method, chk =>
    ref.pool.forEach((d, i) => d.fits.filter(f => f.method === method).forEach(f => compareFit(chk, `#${i} k=${d.yi.length}`, d.yi, d.vi, f))));
  group("Q-profile CI for τ² (REML)", chk => ref.pool.forEach((d, i) => {
    const ci = meta(d.yi.map((yi, j) => ({ yi, vi: d.vi[j] })), "REML").tauCI;
    [0, 1].forEach(j => chk(`#${i} bound ${j}`, ci[j], d.tau2CI[j], 1e-5));
  }));

  log("--- Meta-regression: every τ² estimator, two moderators ---");
  const mods = [{ key: "x", type: "continuous" }, { key: "z", type: "continuous" }];
  const regress = (d, method, ci = "normal") => metaRegression(
    d.yi.map((yi, i) => ({ yi, vi: d.vi[i], se: Math.sqrt(d.vi[i]), x: d.x[i], z: d.z[i] })), mods, method, ci);
  for (const method of new Set(ref.reg[0].fits.map(f => f.method))) group(method, chk =>
    ref.reg.forEach((d, i) => {
      const f = d.fits.find(x => x.method === method), o = regress(d, method), at = `#${i} k=${d.yi.length}`;
      chk(`${at} tau2`, o.tau2, f.tau2, 1e-5); chk(`${at} QE`, o.QE, f.QE, 1e-5);
      if (f.beta) {
        chk(`${at} QM`, o.QM, f.QM, 1e-5);
        f.beta.forEach((b, j) => { chk(`${at} b${j}`, o.beta[j], b, 1e-5, Math.max(Math.abs(b), f.se[j])); chk(`${at} se${j}`, o.se[j], f.se[j], 1e-5); });
      }
    }));

  log("--- Other analyses, random datasets ---");
  const selection = {                       // cutpoints, sides, weights, direction
    ...Object.fromEntries(Object.entries(SELECTION_PRESETS).map(([k, p]) => [k, [p.cuts, p.sides, p.omega, "auto"]])),
    "custom one-sided": [[0.025, 0.5, 1], 1, [1, 0.6, 1.3], "auto"],
    "custom two-sided": [[0.05, 0.3, 1], 2, [1, 0.5, 0.2], "auto"],
  };
  const run = (kind, s) => {
    if (kind.startsWith("Fixed weights")) {
      const what = kind.split(", ")[1], { cuts, omega } = SELECTION_PRESETS.severe1;
      const opposite = [cuts, 1, omega, meta(s, "ML").RE < 0 ? "positive" : "negative"];
      const r = veveaHedges(s, ...(selection[what] ?? opposite));
      return { est: r.mu, se: r.se_mu, tau2: r.tau2 };
    }
    const [name, opt] = kind.split(/[- ](?=[A-Za-z0-9]+$)/);
    if (name === "MH" || kind === "Peto") {
      const m = name === "MH" ? metaMH(s, opt) : metaPeto(s);
      return { est: m.FE, se: m.seFE, Q: m.Q, p: m.pval };
    }
    if (kind.startsWith("RVE ")) {
      const { coefs, tau2, omega2 } = rvePooled(s, { rho: 0.8, omega2: kind.startsWith("RVE HIER") ? "MoM" : 0, moderators: kind.endsWith(", moderator") ? ["x"] : kind.endsWith("moderators") ? ["x", "z"] : [], correction: "CR1" });
      return { tau2, omega2, est: coefs.map(c => c.est), se: coefs.map(c => c.se), lo: coefs.map(c => c.ci[0]), hi: coefs.map(c => c.ci[1]), p: coefs.map(c => c.p) };
    }
    if (name === "Shown") {                 // the numbers on the scale that is shown, with limits that no proportion or R² can have
      const m = meta(s, "REML"), f = effectProfiles[opt].transform, each = side => s.map(d => f(d.yi + side * 1.959964 * d.se));
      return { est: f(m.RE), lo: f(m.ciLow), hi: f(m.ciHigh), piLo: f(m.RE - 1.959964 * Math.hypot(m.seRE, Math.sqrt(m.tau2))), piHi: f(m.RE + 1.959964 * Math.hypot(m.seRE, Math.sqrt(m.tau2))),
        study: s.map(d => f(d.yi)), studyLo: each(-1), studyHi: each(1) };
    }
    if (kind === "Three-level") { const r = meta3level(s); return { ll: r.logLik, llML: meta3level(s, { method: "ML" }).logLik, est: r.mu, se: r.se, between: r.tau2_between, within: r.tau2_within, I2between: r.I2_between, I2within: r.I2_within }; }
    if (kind === "Three-level I2") { const r = meta3level(s); return { I2: r.I2_within + r.I2_between, I2between: r.I2_between, I2within: r.I2_within }; }
    if (kind === "Egger") return eggerTest(s);
    if (kind === "Begg")  return beggTest(s);
    if (name === "TES")   return tesTest(s, opt === "FE" ? { FE: meta(s).FE, tau2: 0 } : meta(s, opt));   // the app has no FE method; this checks tau2 = 0
    if (kind.startsWith("Curve")) {
      const [, transform, , test] = kind.split(" ");
      const r = metaRegression(s, [{ key: "x", type: "continuous", transform }], "REML", test === "knha" ? "KH" : "normal");
      return { ...r, top: r.beta.at(-1) };
    }
    if (kind.startsWith("Selection interval")) {
      const [, , type, level] = kind.split(" "), alpha = 1 - level / 100;
      const r = type === "halfnorm" ? halfNormalSelModel(s, { direction: "negative", alpha })
        : type === "step" ? veveaHedges(s, [0.025, 1], 1, null, "negative", alpha)
        : veveaHedges(s, [0.025, 0.5, 1], 1, [1, 0.6, 1.3], "negative", alpha);
      return { lo: r.ci_mu[0], hi: r.ci_mu[1], se: r.se_mu };
    }
    if (kind === "p-uniform") return pUniform(s);
    if (name === "p-uniform") return pUniform(s, 1 - opt / 100);
    if (kind === "p-curve") {
      const r = pCurve(s);
      return { ...r, verdict: ["insufficient", "evidential", "no-evidential", "inconclusive"].indexOf(r.verdict) + 1 };
    }
    if (name === "Trim-and-fill") {
      const { filled } = trimFill(s, "DL", opt), m = meta([...s, ...filled], "DL");
      return { k0: filled.length, est: m.RE, se: m.seRE };
    }
    if (name === "Highest maximum,") {      // pooled, or a regression on a, b and c; and the search of the worker of the permutation test, for the same model
      const mods = ["a", "b", "c"].filter(key => key in s[0]), fit = mods.length ? metaRegression(s, mods.map(key => ({ key, type: "continuous" })), opt) : meta(s, opt);
      const X = s.map(d => [1, ...mods.map(key => d[key])]), search = new Function("self", readFileSync(new URL("../../workers/perm.worker.js", import.meta.url), "utf8") + "\nreturn estimateTau2;")({});
      return { tau2: fit.tau2, converged: Number(fit.convergence.converged), worker: search(Float64Array.from(X.flat()), Float64Array.from(s, d => d.yi), Float64Array.from(s, d => d.vi), s.length, X[0].length, opt) };
    }
    if (name === "Trim-and-fill,") {        // the side, and [L0, R0, Q0]: no number where metafor stops with an error, because Q0 is not defined or k₀ goes round in circles
      const fits = ["L0", "R0", "Q0"].map(est => trimFill(s, opt, est)), pooled = fits.map(f => f.convergence.converged ? meta([...s, ...f.filled], opt) : null);
      return { right: Number(fits[0].side === "right"), k0: fits.map((f, i) => pooled[i] ? f.filled.length : NaN), est: pooled.map(m => m?.RE), se: pooled.map(m => m?.seRE) };
    }
    if (name === "Leave-one-out") return { tau2: influenceDiagnostics(s, opt).map(d => d.tau2_loo) };
    throw new Error("unknown analysis " + kind);
  };
  for (const kind of new Set(ref.other.map(o => o.kind))) group(kind, chk =>
    ref.other.filter(o => o.kind === kind).forEach((o, i) => {
      const n = Object.values(o.data)[0].length;
      const s = Array.from({ length: n }, (_, j) => { const r = at(o.data, j); if ("vi" in r) { r.se = Math.sqrt(r.vi); r.w = 1 / r.vi; } if ("cluster" in r) r.cluster = String(r.cluster); return r; });
      const got = run(kind, s);
      for (const [key, r] of Object.entries(o.expected))
        [].concat(r).forEach((x, j) => chk(`#${i} ${key} ${j}`, [].concat(got[key])[j], x, /^Fixed weights|^Selection interval/.test(kind) ? 2e-3 : /^Three-level/.test(kind) ? (/^I2|^ll/.test(key) ? 1e-4 : 1e-3) : key === "chi2" ? 1e-4 : 1e-5,   // chi2: metafor cuts its integral over the true effects at ±5τ
          /^Three-level/.test(kind) && /^I2/.test(key) ? 100 : /^ll/.test(key) ? 1 : /^p$|^p_|P$|^QMp$/.test(key) ? 1 : !/^Fixed weights|^Selection interval/.test(kind) ? undefined : key === "tau2" ? Math.max(x, 0.1) : o.expected.se));
    }));

  log("--- Continuous selection models ---");
  const continuous = { halfnorm: halfNormalSelModel, negexp: negexpSelModel, power: powerSelModel, beta: betaSelModel };
  for (const [type, fit] of Object.entries(continuous)) {
    let same = 0;
    const all = ref.selmodel.filter(r => r.type === type);
    group(`${type}, ${all.length} fits`, chk => all.forEach((r, i) => {
      const s = r.yi.map((yi, j) => ({ yi, vi: r.vi[j], se: Math.sqrt(r.vi[j]), w: 1 / r.vi[j] }));
      const sides = r.alt === "two.sided" ? 2 : 1, sign = r.alt === "less" ? -1 : 1;
      const at = `#${i} ${r.alt}`, constant = s.length / 2 * Math.log(2 * Math.PI);
      const nll = continuousNLL(r.yi.map(y => sign * y), r.vi, sides, type);
      chk(`${at} log-likelihood at metafor's solution`, -nll(sign * r.mu, r.tau2, r.shape) - constant, r.ll, 1e-4, 1);
      const o = fit(s, { sides, direction: sign === 1 ? "positive" : "negative" });
      chk(`${at} best log-likelihood`, Math.max(o.logLikSel, r.ll), o.logLikSel, 2e-4, 1);
      if (o.logLikSel - r.ll > 1e-4) return;
      same++;
      chk(`${at} mu`, o.mu, r.mu, 1e-2, o.se_mu);
      chk(`${at} tau2`, o.tau2, r.tau2, 1e-2, Math.max(r.tau2, 0.1));
      if (r.se !== null) chk(`${at} se`, o.se_mu, r.se, 1e-2);
    }));
    log(`       same maximum as metafor: ${same} of ${all.length}`);
  }

  log("--- Permutation test: worker and main thread agree for every estimator ---");
  const src = readFileSync(new URL("../../workers/perm.worker.js", import.meta.url), "utf8");
  group("perm.worker.js vs perm.js", chk => {
    for (const { method } of ref.reg[4].fits) for (const ci of ["normal", "t", "KH"]) {
      const o = regress(ref.reg[4], method, ci), X = o.Xf, k = X.length, p = X[0].length;
      const common = { QM_obs: o.QM, nPerm: 40, seed: 5, method, test: o.test };
      const main = permTestSync({ yi: o.yi, vi: o.vi, Xf: X, modTests: [], ...common });
      let out;
      const self = { postMessage: m => { if (m.type !== "progress") out = m; } };
      vm.runInNewContext(src, { self, Math, Float64Array, Int32Array, Array, Number, isFinite, isNaN });
      self.onmessage({ data: { yi: new Float64Array(o.yi), vi: new Float64Array(o.vi), X: new Float64Array(X.flat()), p, k, nMods: 0,
        modRows: new Float64Array(0), modColLens: new Int32Array(0), chi2Median: chiSquareQuantile(0.5, k - p), ...common } });
      main.QM_dist.forEach((q, i) => chk(`${method} ${ci} permutation ${i}`, out.QM_dist?.[i], q));
    }
  });

  // One variance is 1e-8, the others about 1e4. R: the formulas for one moderator, with the effects and x relative to that study, whose residual and leverage come from the
  // regression without it. counts: how many of the 1999 permutations and the observed order (the same as given by the seed) have a QM of at least the observed one
  group("permutation test with one tiny variance: page and worker", chk => {
    const y = [244.36, -547.91, -240.75, -41.723, -180.14, -257.56, 110.99, -70.699], v = [1e-8, 5700, 6940, 10700, 9860, 11900, 13600, 12300], x = [0.168, 2.298, 0.591, -0.401, 0.026, 0.564, -0.857, -0.471];
    const test = (mods, method, ci, nPerm) => {
      const o = metaRegression(y.map((yi, i) => ({ yi, vi: v[i], x: x[i], g: "aabbccab"[i] })), mods, method, ci), { X, modRows } = permutationDesign(o), k = 8, p = X[0].length, common = { QM_obs: o.QM, nPerm, seed: 1, method, test: o.test };
      let out;
      const self = { postMessage: r => { if (r.type !== "progress") out = r; } };
      vm.runInNewContext(src, { self, Math, Float64Array, Int32Array, Array, Number, isFinite, isNaN });
      self.onmessage({ data: { yi: new Float64Array(o.yi), vi: new Float64Array(o.vi), X: new Float64Array(X.flat()), p, k, nMods: mods.length, modRows: new Float64Array(modRows.flat(2)),
        modColLens: new Int32Array(modRows.map(r => r.length)), chi2Median: chiSquareQuantile(0.5, k - p), ...common } });
      return { page: permTestSync({ yi: o.yi, vi: o.vi, Xf: X, modTests: o.modTests, modRows, ...common }), worker: out };
    };
    const X = { key: "x", type: "continuous" }, G = { key: "g", type: "categorical" };
    for (const [method, ci, count, want] of [
      ["DL", "normal", 214, [2.9058128509, 0.3297621245, 0.1830311883, 0.6237898074, 0.4037019261, 1.8113542250, 0.0056229621]],
      ["DL", "KH", 84, [9.7367995318, 0.8170921255, 0.3322973594, 0.7832551327, 0.9450189995, 5.2473145953, 0.0102638373]],
      ["REML", "normal", 119, [7.2773926285, 0.7550206051, 0.3268684413, 0.8061370412, 0.8410106519, 4.3588970937, 0.0034307420]],
      ["REML", "KH", 91, [8.8999969882, 0.8070567412, 0.3428353495, 0.8334597618, 0.8969519590, 4.9800741208, 0.0036023009]]])
      for (const [name, { QM_dist }] of Object.entries(test([X], method, ci, 2000))) {
        want.forEach((q, i) => chk(`${name}, ${method} ${ci} ${i}`, QM_dist?.[i], q, 1e-6));
        chk(`${name}, ${method} ${ci}, count`, QM_dist?.filter(q => q >= QM_dist[0] * (1 - 1e-7)).length, count);
      }
    for (const { method } of ref.reg[4].fits) for (const ci of ["normal", "t", "KH"]) {
      const { page, worker } = test([X, G], method, ci, 40);
      for (const dist of ["QM_dist", "modQM_dist"]) page[dist].forEach((q, i) => chk(`${method} ${ci} ${dist} ${i}`, worker[dist]?.[i], q));
    }
  });

  // x² of a sample size of 100,000 has a variance of about 1e-20, which was taken for a singular matrix
  group("perm.worker.js vs perm.js, quadratic sample size", chk => {
    const d = ref.other.find(o => o.kind === "Curve poly2 size z").data;
    const o = metaRegression(d.yi.map((yi, i) => ({ yi, vi: d.vi[i], se: Math.sqrt(d.vi[i]), x: d.x[i] })), [{ key: "x", type: "continuous", transform: "poly2" }]);
    const X = o.Xf, k = X.length, p = X[0].length, common = { QM_obs: o.QM, nPerm: 40, seed: 5, method: "REML", test: o.test };
    const main = permTestSync({ yi: o.yi, vi: o.vi, Xf: X, modTests: o.modTests, ...common });
    let out;
    const self = { postMessage: m => { if (m.type !== "progress") out = m; } };
    vm.runInNewContext(src, { self, Math, Float64Array, Int32Array, Array, Number, isFinite, isNaN });
    self.onmessage({ data: { yi: new Float64Array(o.yi), vi: new Float64Array(o.vi), X: new Float64Array(X.flat()), p, k, nMods: 1,
      modRows: new Float64Array(o.modTests[0].colIdxs.flatMap(j => X[0].map((_, c) => +(c === j)))), modColLens: new Int32Array([p - 1]), chi2Median: chiSquareQuantile(0.5, k - p), ...common } });
    main.QM_dist.forEach((q, i) => { chk(`permutation ${i}`, out.QM_dist?.[i], q); chk(`moderator, permutation ${i}`, out.modQM_dist?.[i], main.modQM_dist[i]); });
    chk("observed", main.modQM_dist[0], o.QM);
  });

  // x + 10,000,000 in place of x is the same model, with an interaction too, so every permutation gives the same test statistics
  group("permutation test, moderator far from 0: page and worker", chk => {
    const d = ref.more.find(r => r.kind === "Regression, moderator far from 0").data;
    const test = m => {
      const o = metaRegression(d.yi.map((yi, i) => ({ yi, vi: d.vi[i], x: d.x[i] + m, z: d.z[i] })), ["x", "z"].map(key => ({ key, type: "continuous" })), "REML", "normal", { interactions: [{ name: "xz", termA: "x", termB: "z" }] });
      const { X, modRows } = permutationDesign(o), k = X.length, p = X[0].length, common = { QM_obs: o.QM, nPerm: 40, seed: 5, method: "REML", test: o.test };
      let out;
      const self = { postMessage: r => { if (r.type !== "progress") out = r; } };
      vm.runInNewContext(src, { self, Math, Float64Array, Int32Array, Array, Number, isFinite, isNaN });
      self.onmessage({ data: { yi: new Float64Array(o.yi), vi: new Float64Array(o.vi), X: new Float64Array(X.flat()), p, k, nMods: 3, modRows: new Float64Array(modRows.flat(2)),
        modColLens: new Int32Array(modRows.map(r => r.length)), chi2Median: chiSquareQuantile(0.5, k - p), ...common } });
      return { o, main: permTestSync({ yi: o.yi, vi: o.vi, Xf: X, modTests: o.modTests, modRows, ...common }), out };
    };
    const at0 = test(0), far = test(1e7);
    at0.o.modTests.forEach((t, m) => chk(`observed, ${t.name}`, at0.main.modQM_dist[m], t.QM));
    far.o.modTests.forEach((t, m) => chk(`observed far from 0, ${t.name}`, far.main.modQM_dist[m], t.QM));
    for (const [name, r] of [["page", far.main], ["worker at 0", at0.out], ["worker", far.out]]) {
      at0.main.QM_dist.forEach((q, i) => chk(`${name}, permutation ${i}`, r.QM_dist?.[i], q));
      at0.main.modQM_dist.forEach((q, i) => { if (i % 3 !== 1) chk(`${name}, moderators, ${i}`, r.modQM_dist?.[i], q); });      // the test of z itself does depend on where x is 0
    }
  });

  crosscheckModels(ref.more, group, log);
  crosscheckGLMM(group, log);
  crosscheckGLMMRegression(group, log);

  log(`--- Published datasets (metadat ${ref.meta.metadat}) ---`);
  for (const d of ref.published) group(`${d.name} ${d.type}, k=${d.yi.length}`, chk => {
    const tol = TOL[d.type];
    const got = d.yi.map((_, i) => effectProfiles[d.type].compute(at(d.rows, i)));
    got.forEach((o, i) => { chk(`yi ${i}`, o.yi, d.yi[i], tol ?? 1e-6, Math.max(Math.abs(d.yi[i]), Math.sqrt(d.vi[i]))); chk(`vi ${i}`, o.vi, d.vi[i], tol ?? 1e-6, d.vi[i]); });
    d.fits.forEach(f => compareFit(chk, d.name, got.map(o => o.yi), got.map(o => o.vi), f, tol));
  });

  log(`\nPASSED ${pass}/${pass + fail} metafor cross-checks`);
  return { pass, fail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(runCrosscheck().fail ? 1 : 0);
