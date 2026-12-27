// =============================================================================
// crosscheck-models.mjs — the part of run-crosscheck.mjs for scripts/crosscheck_models.R
//
// Known differences:
//   Fitted models (multivariate, location-scale, step function)  the likelihood can have several maxima,
//          and metafor stops selection weights at 100. So the app must find a likelihood at least as high
//          as the best of several metafor fits; the estimates are compared if both found the same maximum.
//   Location-scale  if τ² is 0 for some or all studies, some or all scale coefficients have no finite estimate. The
//          app then says so and gives no SE for them; metafor gives one of 1,000 or much more, or none for any of them. So
//          for the finite ones, the infinite ones are kept at a fixed value in metafor (infinite_scale_checks() in crosscheck_models.R).
//   Multivariate, CS  metafor allows ρ below −1/(outcomes − 1), where the between-study matrix is not a
//          covariance matrix. crosscheck_models.R leaves such fits out.
//   Cluster-robust  fits use normal tests: with Knapp-Hartung, metafor's robust() counts the factor s² in its
//          coefficient matrix (clubSandwich does not, and agrees with the app)
//   Orwin  metafor's weighted version
//   Studies with identical effects  metafor gives no values, the app gives 0; not in the data
//   Bayesian  bayesmeta's own error in the quantiles of μ is about 0.001 posterior SDs
//   Permutation test  all orders, in metafor and in the app; statistics that are equal apart from rounding error count as equal
// =============================================================================
import { meta, compute, influenceDiagnostics, blupMeta, cumulativeMeta, subgroupAnalysis, metaRegression, testContrast, lsModel, veveaHedges,
  henmiCopas, robustMeta, petPeeseTest, failSafeN, waapWls, harbordTest, petersTest, deeksTest, rueckerTest, rueckerTau2Test, bayesMeta, profileLikTau2,
  vcalc, mvMeta, clES, priorSensitivity, estimatorComparison, baujat, leaveOneOut, adjustPvals } from "../../stats/analysis.js";
import { permTestSync, permPval, permModPval } from "../../stats/perm.js";
import { permutationDesign } from "../../stats/regression.js";

const CI = { z: "normal", t: "t", knha: "KH" };
const arr = x => [].concat(x);
const mean = a => a.reduce((t, x) => t + x, 0) / a.length;
const LL_TOL = 2e-4;

const studies = d => d.yi.map((yi, i) => ({
  yi, vi: d.vi[i], se: Math.sqrt(d.vi[i]), w: 1 / d.vi[i], label: `s${i}`,
  ...(d.cluster ? { cluster: String(d.cluster[i]) } : {}), ...(d.group ? { group: d.group[i] } : {}),
  ...(d.x ? { x: d.x[i] } : {}), ...(d.z ? { z: d.z[i] } : {}),
}));
const cont = key => ({ key, type: "continuous" });
const modOf = (key, transform) => transform === "group" ? { key, type: "categorical" } : { ...cont(key), transform };
// Moderators as typed in the table: "" where R has NA
const withMods = d => studies({ yi: d.yi, vi: d.vi }).map((s, i) => ({ ...s, mods: Object.fromEntries(Object.entries(d.mods).map(([key, v]) => [key, v[i] ?? ""])) }));
// Every different order of the rows of X, the given one first
const orders = X => {
  const keys = X.map(row => row.join()), id = keys.map(key => keys.indexOf(key)), rows = [...new Set(id)], left = new Map(rows.map(r => [r, id.filter(i => i === r).length])), out = [];
  const go = order => {
    if (order.length === X.length) { out.push(order); return; }
    for (const r of rows) if (left.get(r)) { left.set(r, left.get(r) - 1); go([...order, r]); left.set(r, left.get(r) + 1); }
  };
  go([]);
  return [id, ...out.filter(order => order.join() !== id.join())].map(order => order.map(r => X[r]));
};
const farFrom0 = d => studies({ yi: d.yi, vi: d.vi }).map((s, i) => ({ ...s, mods: { x: d.x[i] + d.m, z: d.z[i], xz: (d.x[i] + d.m) * d.z[i] } }));

// Each analysis returns [name, app value(s), reference, scale, tolerance] rows. Default tolerance 1e-4.
const ANALYSES = {
  "Multivariate"(d, e) {
    const c = d.rows, rows = c.yi.map((yi, i) => ({ study_id: c.study[i], outcome_id: c.outcome[i], yi, vi: c.vi[i], x: c.x[i], g2: +(c.x[i] === 2), g3: +(c.x[i] === 3) }));
    const o = mvMeta(rows, vcalc(rows, { rho: d.rho }), { struct: d.struct, method: d.method, ciMethod: CI[d.test],
      slopes: /common|levels/.test(d.mod) ? "common" : "separate", moderators: { none: [], levels: [cont("g2"), cont("g3")] }[d.mod] ?? [cont("x")] });
    const ix = arr(e.names).map(s => o.betaNames.indexOf(s === "x" ? "x" : s.replace("outcome", ""))), pick = a => ix.map(i => a[i]);
    const I2 = arr(e.outcomes).map(name => o.I2[o.outcomeIds.indexOf(name)]);
    return fitted(o.logLik, e.ll, [
      ["beta", pick(o.beta), e.beta, e.se, 1e-3], ["se", pick(o.se), e.se, e.se, 1e-3], ["lower", pick(o.ci).map(x => x[0]), e.lo, e.se, 2e-3],
      ["p", pick(o.pval), e.p, 1, 1e-3], ["QM", d.test === "t" ? o.Fstat : o.QM, e.QM, Math.max(1, e.QM), 1e-3], ["QM p", d.test === "t" ? o.pF : o.pQM, e.QMp, 1, 1e-3], ["QE", o.QE, e.QE, Math.max(1, e.QE), 1e-6], ["I2", I2, e.I2, 100, 1e-3],
      ["AIC", o.AIC, e.AIC, 1, 1e-3], ["BIC", o.BIC, e.BIC, 1, 1e-3], ["AICc", o.AICc, e.AICc, 1, 1e-3]]);
  },
  "Location-scale"(d, e) {
    const scale = d.group ? { key: "group", type: "categorical" } : cont("z");
    const o = lsModel(studies(d), d.loc ? [cont("x")] : [], [scale], { method: d.method ?? "ML", ciMethod: CI[d.test] });
    const same = [["log-likelihood without moderator", o.LL0, e.ll0, 1], ["QE", o.QE, e.QE, Math.max(1, e.QE), 1e-6]];
    // AIC and BIC come from the log-likelihood, so they are compared if that is the same. So are β and its SE, unless REML leaves a τ² undetermined
    const criteria = [["AIC", o.AIC, e.AIC, 1], ["BIC", o.BIC, e.BIC, 1]];
    // SEs that the app gives although other coefficients are infinite
    const some = o.convergence.withoutSE ? o.se_gamma.flatMap((s, j) => Number.isNaN(s) ? [] : [[`gamma ${j}`, o.gamma[j], e.alpha[j], e.sealpha[j], 1e-2], [`se gamma ${j}`, s, e.sealpha[j], e.sealpha[j], 1e-2], [`p gamma ${j}`, o.pval_gamma[j], e.palpha[j], 1, 1e-2]]) : [];
    if (!o.convergence.converged)
      return { rows: [...same, ["best log-likelihood", Math.max(o.LL, e.ll), o.LL, 1, LL_TOL], ...(Math.abs(o.LL - e.ll) < LL_TOL ? criteria : []),
        ...(Math.abs(o.LL - e.ll) < LL_TOL && !o.convergence.flat ? [["beta", o.beta, e.beta, e.se, 1e-2], ["se", o.se_beta, e.se, e.se, 1e-2], ...some] : [])], note: some.length ? "some scale coefficients not estimable" : "scale coefficients not estimable" };
    return fitted(o.LL, e.ll, [...criteria,
      ["beta", o.beta, e.beta, e.se, 1e-2], ["se", o.se_beta, e.se, e.se, 1e-2], ["p", o.pval_beta, e.p, 1, 1e-2],
      ["gamma", o.gamma, e.alpha, e.sealpha, 1e-2], ["se gamma", o.se_gamma, e.sealpha, e.sealpha, 1e-2], ["p gamma", o.pval_gamma, e.palpha, 1, 1e-2],
      ["scale test p", o.QM_scaleP, e.QSp, 1, 1e-2], ...(d.loc ? [["location test p", o.QM_locP, e.QMp, 1, 1e-2]] : [])], same);
  },
  "Location-scale, infinite coefficients"(d, e) {
    const o = lsModel(withMods(d), d.loc ? [cont("x")] : [], arr(d.scale).map(key => modOf(key, "gh".includes(key) ? "group" : "linear")), { method: d.method, ciMethod: CI[d.test] });
    const se = e.sealpha, finite = se.some(s => s !== null);                 // null: an infinite coefficient, also in the other lists of e
    const listed = o.convergence.withoutSE ?? (finite ? [] : o.scaleColNames);
    return [["log-likelihood", o.LL, e.ll, 1, 1e-5], ["beta", o.beta, e.beta, e.se, 1e-3], ["se", o.se_beta, e.se, e.se, 1e-3], ["without an SE", o.scaleColNames.map(name => +listed.includes(name)), e.none, 1, 0],
      ["reported as not converged", [+o.convergence.converged, +(o.convergence.reason === "singular_hessian"), +o.convergence.flat, Number.isNaN(o.QM_scale) ? 1 : 0], [0, 1, 0, 1], 1, 0],
      ["gamma", o.gamma.map((g, j) => e.none[j] ? NaN : g), e.alpha, se, 1e-3], ["se gamma", o.se_gamma, se, se, 1e-3], ["p gamma", o.pval_gamma, e.palpha, 1, 1e-3], ["lower limit", o.ci_gamma.map(ci => ci[0]), e.lo, se, 3e-3],
      ["QM per moderator", o.scaleModTests.map(t => t.QM), e.terms, arr(e.terms).map(q => Math.max(1, q)), 2e-3], ["p per moderator", o.scaleModTests.map(t => t.QMp), e.termsP, 1, 1e-3],
      ["covariances", o.vcov_gamma.flatMap((row, i) => row.map((v, j) => Number.isNaN(v) ? 1 : 0)), e.none.flatMap(a => e.none.map(b => a || b ? 1 : 0)), 1, 0]];
  },
  "Step function"(d, e) {
    const o = veveaHedges(studies(d), [...arr(d.steps), 1], d.alt === "two.sided" ? 2 : 1, null, d.alt === "less" ? "negative" : "positive");
    const tau0 = mean(d.vi) / 100;
    return fitted(o.logLikSel, e.ll, [
      ["mu", o.mu, e.mu, o.se_mu, 1e-2], ["se", o.se_mu, e.se, e.se, 1e-2], ["tau2", o.tau2, e.tau2, Math.max(e.tau2, tau0), 1e-2],
      ["weights", o.omega, e.delta, arr(e.delta).map(x => Math.max(x, .1)), 1e-2], ["LRT", o.LRT, e.LRT, 1, 1e-3], ["LRT df", o.LRTdf, e.LRTdf, 1], ["LRT p", o.LRTp, e.LRTp, 1, 1e-3]]);
  },
  "Influence diagnostics"(d, e) {
    const o = influenceDiagnostics(studies(d), d.method, CI[d.test]);
    return Object.keys(e).map(k => [k, o.map(s => s[k]), e[k], 1, 1e-3]);
  },
  "BLUP"(d, e) {
    const s = studies(d), o = blupMeta(s, meta(s, d.method, CI[d.test]))?.studies ?? [];
    return Object.keys(e).map(k => [k, o.map(x => x[k]), e[k], e.se_blup]);
  },
  "Cumulative"(d, e) {
    const o = cumulativeMeta(studies(d), d.method, CI[d.test]).slice(1);
    return Object.keys(e).map(k => [k, o.map(x => x[k]), e[k], arr(e.seRE).map(s => s || 1), 1e-3]);
  },
  "Subgroups"(d, e) {
    const o = subgroupAnalysis(studies(d), "REML", CI[d.test]), g = ["a", "b", "c"].map(x => o.groups[x]);
    return [["Q between", o.Qbetween, e.QB, Math.max(1, e.QB)], ["p", o.p, e.p, 1], ["Q within", o.Qwithin, e.QW, Math.max(1, e.QW)],
      ["estimate", g.map(x => x.y), e.est, e.se, 1e-3], ["se", g.map(x => x.se), e.se, e.se, 1e-3], ["lower", g.map(x => x.ci.lb), e.lo, e.se, 1e-2]];
  },
  "Meta-regression, contrasts"(d, e) {
    const r = metaRegression(studies(d), [{ key: "group", type: "categorical" }, cont("x")], d.method, CI[d.test]), o = testContrast(r, d.L);
    return [["contrast", o.est, e.est, e.se], ["contrast se", o.se, e.se], ["contrast p", o.p, e.p, 1], ["se", r.se, e.seb], ["QM", r.QM, e.QM, Math.max(1, e.QM)], ["QMp", r.QMp, e.QMp, 1],
      ["group p", r.modTests[0].QMp, e.groupP, 1], ["residuals", r.stdResiduals, e.resid, 1], ["I2", r.I2, e.I2, 100], ["AIC", r.AIC, e.AIC, 1], ["BIC", r.BIC, e.BIC, 1]];
  },
  "Henmi-Copas"(d, e) {
    const o = henmiCopas(studies(d));
    return [["est", o.beta, e.beta, e.se], ["se", o.se, e.se], ["CI", o.ci, [e.lo, e.hi], e.se, 2e-3]];
  },
  "Q-profile CIs"(d, e) {
    const m = meta(studies(d), "REML", "normal", d.alpha), floor = mean(d.vi) / 1000;
    return [["tau2", m.tauCI, e.tau2, arr(e.tau2).map(x => Math.max(x, floor))], ["I2", m.I2CI, e.I2, 100], ["H2", m.H2CI, e.H2]];
  },
  "Profile likelihood CI"(d, e) {
    const s = studies(d), o = profileLikTau2(s, { method: d.method, alpha: d.alpha });
    return [["tau2", [o.ciLow, o.ciHigh], e.tau2, e.tau2[1]]];
  },
  "Cluster-robust"(d, e) {
    const m = robustMeta(studies(d), "REML", "normal", 0.05, "CR1");
    return [["est", m.RE, e.est, e.se], ["se", m.robustSE, e.se], ["CI", [m.robustCiLow, m.robustCiHigh], [e.lo, e.hi], e.se], ["p", m.robustPval, e.p, 1]];
  },
  "Cluster-robust regression"(d, e) {
    const m = metaRegression(studies(d), [cont("x")], "REML", "normal", { correction: "CR1" });
    return [["est", m.beta, e.est, e.se], ["se", m.robustSE, e.se], ["lower", m.robustCi.map(c => c[0]), e.lo, e.se], ["p", m.robustP, e.p, 1]];
  },
  "PET-PEESE"(d, e) {
    const { fat, peese, petP1 } = petPeeseTest(studies(d)), get = (o, w) => ["", "SE", "T", "P"].map(x => o[w + x]);
    return [["PET", get(fat, "intercept"), e.pet], ["FAT", get(fat, "slope"), e.fat], ["PEESE", get(peese, "intercept"), e.peese]].map(([n, a, r]) => [n, a, r, [r[1], r[1], 1, 1]]).concat([["PET one-sided p", petP1, e.petP1, 1]]);
  },
  "Fail-safe N"(d, e) {
    const o = failSafeN(studies(d), 0.05, 0.1);
    return [["Rosenthal", o.rosenthal, e.rosenthal, 1], ["Orwin", o.orwin, e.orwin, 1]];
  },
  "WAAP-WLS"(d, e) {
    const o = waapWls(studies(d)), [est, se, t, p, lo, hi] = e.all;
    return [["adequate", o.kAdequate, e.kAdequate, 1], ["estimate", o.estimate, est, se], ["se", o.se, se], ["t", o.t, t, 1], ["p", o.p, p, 1], ["CI", o.ci, [lo, hi], se]];
  },
  "Harbord, Peters, Deeks, Ruecker"(d, e) {
    const s = d.a.map((a, i) => { const x = { a, b: d.b[i], c: d.c[i], d: d.d[i] }; return { ...x, ...compute(x, "OR") }; }), rt = rueckerTau2Test(s);
    return [["Harbord", harbordTest(s), e.harbord, "intercept"], ["Rücker", rueckerTest(s), e.ruecker, "intercept"], ["Peters", petersTest(s), e.peters, "slope"], ["Deeks", deeksTest(s), e.deeks, "slope"]]
      .map(([n, o, r, w]) => [n, [o[w + "T"], o[w + "P"]], r, 1])
      .concat([["Rücker with tau2", [rt.slopeT, rt.slopeP], e.rueckerTau2.slice(0, 2), 1], ["Rücker tau2", rt.tau2, e.rueckerTau2[2], 1e-2]]);
  },
  "Bayesian"(d, e) {
    const [mu0, sigma_mu, sigma_tau] = d.prior, o = bayesMeta(studies(d), { mu0, sigma_mu, sigma_tau });
    return [["mu mean, SD", [o.muMean, o.muSD], e.mu, e.mu[1], 5e-3], ["tau mean, SD", [o.tauMean, o.tauSD], e.tau, e.tau[1], 1e-3],
      ["mu CrI", o.muCI, e.muCI, e.mu[1], 1e-2], ["tau CrI", o.tauCI, e.tauCI, e.tau[1], 5e-3], ["log BF", o.logBF10, e.logBF, 1, 1e-3]];
  },
  "Regression, missing values"(d, e) {
    const r = metaRegression(withMods(d), Object.keys(d.mods).map((key, i) => modOf(key, d.transform[i])), "REML", CI[d.test]);
    return [["k", r.k, e.studies, 1], ["tau2", r.tau2, e.tau2, e.tau2], ["QE", r.QE, e.QE, e.QE, 1e-6], ["I2", r.I2, e.I2, 100], ["QM", r.QM, e.QM, Math.max(1, e.QM)], ["QMp", r.QMp, e.QMp, 1],
      ["log-likelihood", r.LL, e.ll, 1], ["QM per moderator", r.modTests.map(t => t.QM), e.terms, arr(e.terms).map(q => Math.max(1, q))]];
  },
  "Location-scale, missing values"(d, e) {
    const o = lsModel(withMods(d), [modOf("grade", "group"), modOf("length", "rcs3")], [cont("meta"), cont("wic")], { method: d.method ?? "ML" });
    return [["k", o.k, e.studies, 1], ["log-likelihood", o.LL, e.ll, 1], ["AIC", o.AIC, e.AIC, 1], ["BIC", o.BIC, e.BIC, 1], ["QE", o.QE, e.QE, e.QE, 1e-6], ["QM", o.QM_loc, e.QM, e.QM, 1e-3], ["QM scale", o.QM_scale, e.QS, Math.max(1, e.QS), 1e-3],
      ["gamma", o.gamma, e.alpha, 1, 1e-3], ["QM per moderator", o.locModTests.map(t => t.QM), e.terms, arr(e.terms).map(q => Math.max(1, q)), 1e-3]];
  },
  "Regression, moderator far from 0"(d, e) {
    const r = metaRegression(farFrom0(d), [cont("x"), cont("z")], "REML", CI[d.test], { interactions: [{ name: "xz", termA: "x", termB: "z" }] });
    return [["beta", r.beta, e.beta, e.se], ["se", r.se, e.se, e.se], ["tau2", r.tau2, e.tau2, e.tau2], ["QE", r.QE, e.QE, e.QE, 1e-6], ["I2", r.I2, e.I2, 100], ["QM", r.QM, e.QM, e.QM],
      ["QMp", r.QMp, e.QMp, 1], ["log-likelihood", r.LL, e.ll, 1], ["QM per moderator", r.modTests.map(t => t.QM), e.terms, arr(e.terms).map(q => Math.max(1, q))]];
  },
  "Location-scale, moderator far from 0"(d, e) {
    const all = ["x", "z", "xz"].map(cont), o = lsModel(farFrom0(d), all, all, { method: d.method ?? "ML" });
    return [["log-likelihood", o.LL, e.ll, 1], ["AIC", o.AIC, e.AIC, 1], ["BIC", o.BIC, e.BIC, 1], ["beta", o.beta, e.beta, e.se, 1e-3], ["se", o.se_beta, e.se, e.se, 1e-3], ["QM", o.QM_loc, e.QM, e.QM, 1e-3], ["QE", o.QE, e.QE, e.QE, 1e-6],
      ["QM scale", o.QM_scale, e.QS, Math.max(1, e.QS), 1e-3], ["gamma", o.gamma, e.alpha, e.sealpha, 1e-3], ["se gamma", o.se_gamma, e.sealpha, e.sealpha, 1e-3]];
  },
  "Multivariate, moderator far from 0"(d, e) {
    const rows = farFrom0(d).map((s, i) => ({ ...s, study_id: d.study[i], outcome_id: d.outcome[i] }));
    const o = mvMeta(rows, vcalc(rows, { rho: 0.5 }), { struct: "CS", method: "REML", slopes: "common", moderators: ["x", "z", "xz"].map(cont) });
    return [["log-likelihood", o.logLik, e.ll, 1], ["beta", o.beta, e.beta, e.se, 1e-3], ["se", o.se, e.se, e.se, 1e-3], ["QM", o.QM, e.QM, e.QM, 1e-3], ["QE", o.QE, e.QE, e.QE, 1e-6]];
  },
  "Adjusted p-values"(d, e) {
    return ["holm", "bonferroni"].map(method => [method, adjustPvals(arr(d.p), method), e[method], 1, 1e-9]);
  },
  "Probability of superiority"(d, e) {
    return [["estimate", d.d.map(x => clES(x, [x, x]).estimate), e.estimate, 1, 1e-6], ["interval", d.d.map(x => clES(0, [x, x + 1]).ci[0]), e.estimate, 1, 1e-6]];
  },
  "Bayesian, other priors"(d, e) {
    const rows = priorSensitivity(studies(d)), at = f => d.sigma_mu.map((s, i) => f(rows.find(r => r.sigma_mu === s && r.sigma_tau === d.sigma_tau[i])));
    return [["mean", at(r => r.muMean), e.mean, e.sd, 5e-3], ["lower", at(r => r.muCI[0]), e.lo, e.sd, 1e-2], ["upper", at(r => r.muCI[1]), e.hi, e.sd, 1e-2], ["log BF", at(r => Math.log(r.BF10)), e.logBF, 1, 1e-3]];
  },
  "Table of estimators"(d, e) {
    const all = estimatorComparison(studies(d), CI[d.test]), rows = d.methods.map(m => all.find(r => r.method === m)), pick = key => rows.map(r => r[key]);
    // Half the width of the interval, or if Knapp-Hartung makes it almost 0, the size of the effects
    const width = e.hi.map((hi, i) => Math.max((hi - e.lo[i]) / 2, 1e-9 * Math.max(...d.yi.map(Math.abs))));
    const v = [...d.vi].sort((a, b) => a - b)[d.vi.length >> 1];
    return [["estimate", pick("estimate"), e.est, width], ["lower", pick("lb"), e.lo, width], ["upper", pick("ub"), e.hi, width], ["tau2", pick("tau2"), e.tau2, e.tau2.map(t => Math.max(t, v / 1000))], ["I2", pick("i2"), e.I2, 100]];
  },
  "Regression, few and many studies"(d, e) {
    const r = metaRegression(studies(d), [cont("x"), ...(d.z ? [cont("z")] : [])], d.method, "normal");
    return [["tau2", r.tau2, e.tau2, Math.max(e.tau2, mean(d.vi) / 1000)], ["beta", r.beta, e.beta, e.se], ["se", r.se, e.se, e.se], ["QE", r.QE, e.QE, Math.max(1, e.QE), 1e-6], ["QM", r.QM, e.QM, Math.max(1, e.QM)]];
  },
  "Variance inflation"(d, e) {          // of moderators in other units: the same
    const r = metaRegression(studies({ ...d, x: d.x.map(x => x * d.units) }), [cont("x"), cont("z")], "DL", "normal");
    return [["VIF", r.vif.slice(1), e.vif, 1, 1e-3]];
  },
  "Baujat"(d, e) {
    const { points } = baujat(studies(d));
    return [["x", points.map(p => p.x), e.x, e.x.map(x => Math.max(x, 1)), 1e-6], ["influence", points.map(p => p.influence), e.influence, e.influence.map(x => Math.max(x, 1e-3)), 1e-6]];
  },
  "Leave-one-out, extreme data"(d, e) {
    const s = studies(d), { rows } = leaveOneOut(s, d.method, "KH"), i = influenceDiagnostics(s, d.method, "KH"), v = mean(d.vi) / 1000;
    return [["estimate", rows.map(r => r.estimate), e.est, e.se], ["tau2", rows.map(r => r.tau2), e.tau2, e.tau2.map(t => Math.max(t, 1e-3 * Math.min(v, 1)))], ["I2", rows.map(r => r.i2), e.I2, 100],
      ["diagnostics, estimate", i.map(r => r.RE_loo), e.est, e.se], ["diagnostics, tau2", i.map(r => r.tau2_loo), e.tau2, e.tau2.map(t => Math.max(t, 1e-3 * Math.min(v, 1)))]];
  },
  "Permutation test"(d, e) {
    const o = metaRegression(withMods(d), Object.keys(d.mods).map((key, i) => modOf(key, arr(d.transform)[i])), d.method, CI[d.test]), { X, modRows } = permutationDesign(o), all = orders(X);
    // The first moderator is the whole model: then permTestSync() calculates the omnibus statistic of the order that it gets
    const slopes = X[0].slice(1).map((_, i) => X[0].map((_, c) => +(c === i + 1))), rows = [slopes, ...modRows], nMods = rows.length;
    const modQM_dist = all.flatMap(Xf => [...permTestSync({ yi: o.yi, vi: o.vi, Xf, modRows: rows, modTests: rows, QM_obs: 1, nPerm: 1, method: d.method, test: o.test }).modQM_dist]), result = { modQM_dist, nPerm: all.length, nMods };
    // The same with orders drawn at random, as on the page
    const { X: Xf, ...design } = permutationDesign(o), drawn = d.method === "DL" ? permTestSync({ yi: o.yi, vi: o.vi, Xf, ...design, modTests: o.modTests, QM_obs: o.QM, nPerm: 2000, seed: 1, method: d.method, test: o.test }) : null;
    return [["orders", all.length, e.orders, 1, 0], ...(drawn ? [["p, random orders", permPval(drawn.QM_dist, o.QM), e.QMp, 1, 0.04]] : []), ["p", permPval(modQM_dist.filter((_, i) => i % nMods === 0), o.QM), e.QMp, 1, 1e-9],
      ...(e.terms ? [["p per moderator", o.modTests.map((t, m) => permModPval(result, m + 1, t.QM)), e.terms, 1, 1e-9]] : [])];
  },
};

// Likelihood at least as high as metafor's; estimates only if it is the same maximum.
function fitted(appLL, refLL, estimates, always = []) {
  const same = appLL - refLL < LL_TOL;
  return { rows: [...always, ["best log-likelihood", Math.max(appLL, refLL), appLL, 1, LL_TOL], ...(same ? estimates : [])], note: same ? null : "higher likelihood in the app" };
}

export function crosscheckModels(records, group, log) {
  log("--- Fitted models, diagnostics, intervals, bias tests and Bayesian analysis ---");
  for (const kind of new Set(records.map(r => r.kind))) {
    const notes = {};
    const all = records.filter(r => r.kind === kind);
    group(`${kind}, ${all.length} datasets`, chk => all.forEach((r, i) => {
      const d = r.data, where = `#${i} ${d.name ?? ""} ${[d.struct, d.method, d.mod, d.alt, d.test].filter(Boolean).join("/")}`;
      const res = ANALYSES[kind](d, r.expected), rows = res.rows ?? res;
      if (res.note) notes[res.note] = (notes[res.note] ?? 0) + 1;
      for (const [name, app, ref, scale, tol = 1e-4] of rows)
        arr(ref).forEach((x, j) => chk(`${where} ${name} ${j}`, arr(app)[j], x, tol, (Array.isArray(scale) ? scale[j] : scale) ?? Math.max(Math.abs(x ?? 0), 1e-12)));
    }));
    for (const [note, n] of Object.entries(notes)) log(`       ${note}: ${n} of ${all.length}`);
  }
}
