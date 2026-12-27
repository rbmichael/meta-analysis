// =============================================================================
// run-extremes.mjs — every analysis on data at the limits
//
// One to three studies, equal effects, variances from 1e-8 to 1e6 in one dataset, empty cells, one cluster, a study per group, collinear and constant
// moderators, more coefficients than studies, and so on. Checked for each analysis and dataset:
//   - no exception, and at most LIMIT ms;
//   - only finite numbers, or a reason why not: `error`, or an exception listed in ALLOWED. No convergence is a reason only for a GLMM, which then has no
//     numbers and says so; other analyses show what they have, with a warning;
//   - each effect type with n = 1, 2 and 3, r = ±1, SD = 0, no or only events, and so on: an effect with a variance above 0, or neither;
//   - nothing like "NaN" or "undefined" in the HTML and Word reports.
// That the finite numbers are right is checked against metafor in run-crosscheck.mjs.
//
// Usage: node js/tests/harness/run-extremes.mjs [analyses | reports | part of the name of an analysis]
//        Without an argument: all, about 17 s. The suite runs "analyses" and "reports" side by side.
// =============================================================================
import { selModelData, exactFitNote, rveNote, clusterProblem, noRobustBiasTest, mvHeterogeneityData } from "../../io/sections.js";
import { setup } from "./plot-test-env.mjs";
import * as A from "../../stats/analysis.js";
import { permutationDesign } from "../../stats/regression.js";
import { permTestSync } from "../../stats/perm.js";
import { goshCompute } from "../../stats/gosh.js";
import { effectProfiles, validateStudy } from "../../core/profiles.js";
import { trimFill } from "../../stats/trimfill.js";
import { runAnalysisHeadless, buildReportArgs } from "../analysis-headless.js";
import { buildReport } from "../../io/report.js";
import { buildDocxBodyXML } from "../../io/docx.js";

const LIMIT = 5000;          // each takes well under a second; the rest is for a busy computer
const arg = process.argv[2], only = arg === "analyses" ? undefined : arg, all = !only;

// ---- Datasets ----
const study = (yi, vi, i, o) => ({ label: `S${i + 1}`, yi, vi, se: Math.sqrt(vi), w: 1 / vi, group: "ab"[i % 2], cluster: `c${i >> 1}`, mods: { x: (i * 7) % 5 + i / 10, z: (i * 3) % 7 - 2, cat: "pqr"[i % 3], ...o.mods?.(i) },
  ...("group" in o ? { group: o.group(i) } : {}), ...("cluster" in o ? { cluster: o.cluster(i) } : {}) });
const Y = [0.3, -0.1, 0.5, 0.2, 0.8, 0, 0.4, 0.1, 0.6, 0.25], V = [0.04, 0.09, 0.02, 0.05, 0.12, 0.03, 0.08, 0.015, 0.06, 0.1], WIDE = [1e-8, 1e-6, 1e-4, 0.01, 1, 100, 1e4, 1e6, 0.001, 0.1];
const S = (yi, vi = V, o = {}) => yi.map((y, i) => study(y, Array.isArray(vi) ? vi[i] : typeof vi === "function" ? vi(i) : vi, i, o));
const MANY = Array.from({ length: 300 }, (_, i) => +(0.2 + 0.6 * Math.sin(i * 1.7)).toFixed(3));
const DATA = {
  "no studies": [], "1 study": S([0.3]), "2 studies": S([0.3, -0.1]), "2 equal studies": S([0.3, 0.3], 0.04), "3 studies": S([0.3, -0.1, 0.5]), "3 studies far apart": S([0, 50, 100], 0.01), "3 studies, one cluster": S([0.3, -0.1, 0.5], V, { cluster: () => "c" }),
  "equal effects": S(Array(8).fill(0.3)), "equal effects and variances": S(Array(8).fill(0.3), 0.04), "all effects 0": S(Array(8).fill(0)), "equal except for rounding": S(Y.map((_, i) => 0.3 + (i % 3) * 1e-12)), "equal variances": S(Y, 0.04),
  "variances from 1e-8 to 1e6": S(Y, WIDE), "the same, large effects": S(Y.map(y => 100 * y), WIDE), "all variances 1e-8": S(Y, 1e-8), "SE in the millions": S(Y.map(y => 2e6 * y), V.map(v => 2e13 * v)), "one huge variance": S(Y, [1e6, ...V.slice(1)]),
  "one tiny variance": S(Y, [1e-8, ...V.slice(1)]), "one effect of a million": S([...Y.slice(0, 9), 1e6]), "huge effects": S(Y.map(y => 1e8 + y)),
  "one cluster": S(Y, V, { cluster: () => "c" }), "two clusters": S(Y, V, { cluster: i => i < 5 ? "c" : "d" }), "no clusters": S(Y, V, { cluster: () => "" }),
  "one group": S(Y, V, { group: () => "g" }), "a study per group": S(Y, V, { group: i => `g${i}` }), "blank groups": S(Y, V, { group: i => i < 3 ? "  " : "ab"[i % 2] }),
  "constant moderators": S(Y, V, { mods: () => ({ x: 5, z: 5, cat: "p" }) }), "collinear moderators": S(Y, V, { mods: i => ({ x: i, z: 2 * i + 1 }) }), "a category per study": S(Y, V, { mods: i => ({ cat: `p${i}` }) }),
  "two moderator values": S(Y, V, { mods: i => ({ x: i % 2, z: +(i < 1) }) }), "no moderator values": S(Y, V, { mods: () => ({ x: "", z: "", cat: "" }) }), "huge and tiny moderators": S(Y, V, { mods: i => ({ x: 1e12 + i, z: 1e-12 * i }) }),
  "2 tiny variances that differ": S([10, 110, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4]), "2 tiny variances, close": S([0, 1, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4]),
  "2 tiny variances, 6 studies": S([1000, 1100, 5000, -8000, 12000, 3000], [1e-4, 1e-4, 1e7, 1e7, 1e7, 1e7]), "1 tiny variance, 5 studies": S([10, 110, 50, -80, 220], [1e-8, 1e4, 1e4, 1e4, 1e4]),
  "no selection": S([-0.0342, -0.6057, 0.6147, -0.1663, -0.4098, 0.2156, 0.1701, 0.1009, 0.0829, -0.3746, 0.3302, 0.1858], [0.0346, 0.0619, 0.0735, 0.1958, 0.1243, 0.034, 0.0178, 0.0922, 0.0359, 0.0903, 0.0607, 0.0553]),
  "selection limit, δ = 100": S([0.365, 0.546, 0.696, 0.687, 0.825, 0.323], [0.0408, 0.0576, 0.2007, 0.1648, 0.1482, 0.01613]),
  "selection limit, b = 100": S([0.7, 0.377, 0.468, 0.687, 0.088, 0.124, 0.116, 0.885, 0.724, 0.704, 0.6, 0.361], [0.117, 0.0404, 0.08122, 0.1391, 0.003136, 0.002601, 0.003721, 0.1149, 0.07618, 0.117, 0.1482, 0.0256]),
  "selection limit, a = 0": S([-0.043, 0.027, -0.02, 1.111, 0.704, -0.02, 1.095, 0.031, 0.71, 0.008, 1.359], [0.05108, 0.07023, 0.09302, 0.1318, 0.06101, 0.05954, 0.1482, 0.1584, 0.06708, 0.0104, 0.1989]),
  "100 studies": S(MANY.slice(0, 100), i => V[i % 10] + i / 1e4), "300 studies": S(MANY, i => V[i % 10] + i / 1e4),
  "all significant": S(Y.map(y => 5 + y)), "z = 40": S(Y.map(y => 40 + y), 1), "none significant": S(Y.map(y => y / 100)), "effects on a line": S(Y.map((_, i) => 0.1 * ((i * 7) % 5 + i / 10))),
};
// Datasets that differ only in clusters, groups or moderators are for the analyses that use these; "no clusters" stands for ordinary data
const EXTRA = { cluster: /^(one|two) cluster/, group: /group/, moderator: /moderator|category per study/, selection: /^selection limit/ };
const USES = { cluster: /RVE|robust|three-level|multivariate/, group: /subgroups/, moderator: /regression|interaction|contrast|location-scale|RVE with|multivariate ML|permutation/, selection: /^selection model/ };
const SLOW = /^selection model|^multivariate/;      // about a second each with 300 studies, so 100 is the most
const datasets = name => Object.entries(DATA).filter(([what]) => !(what === "300 studies" && SLOW.test(name)) && Object.keys(EXTRA).every(key => !EXTRA[key].test(what) || USES[key].test(name)));
const TABLES = Object.fromEntries(Object.entries({
  "1 table": [[3, 7, 5, 5]], "2 tables": [[3, 7, 5, 5], [1, 9, 4, 6]], "equal tables": Array(6).fill([3, 7, 3, 7]),
  "no events": [[0, 10, 0, 12], [0, 20, 0, 15], [0, 30, 0, 30], [0, 9, 0, 11]], "only events": [[10, 0, 12, 0], [20, 0, 15, 0], [30, 0, 30, 0], [9, 0, 11, 0]],
  "no events in group 1": [[0, 10, 3, 12], [0, 20, 2, 15], [0, 30, 5, 30], [0, 9, 1, 11]], "no events in group 2": [[3, 10, 0, 12], [4, 20, 0, 15], [2, 30, 0, 30], [1, 9, 0, 11]],
  "groups apart": [[10, 0, 0, 12], [20, 0, 0, 15], [30, 0, 0, 30], [9, 0, 0, 11]], "groups of 2": [[1, 1, 1, 1], [0, 2, 1, 1], [2, 0, 1, 1], [1, 1, 0, 2]], "groups of 1": [[1, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 0], [0, 1, 0, 1]],
  "one table with events": [[3, 7, 5, 5], [0, 9, 0, 6], [0, 8, 0, 8], [0, 5, 0, 5]], "millions of people": [[3e6, 7e6, 5e6, 5e6], [1e6, 9e6, 4e6, 6e6], [2e6, 8e6, 2e6, 8e6], [2e6, 9e6, 2e6, 8e6]],
  "empty group": [[0, 0, 5, 5], [1, 9, 4, 6], [2, 8, 2, 8], [3, 8, 2, 8]], "empty and full cells": [[0, 10, 0, 12], [10, 0, 12, 0], [0, 20, 5, 15], [5, 5, 0, 10], [3, 7, 4, 6]],
}).map(([name, rows]) => [name, rows.map(([a, b, c, d], i) => A.compute({ label: `T${i + 1}`, a, b, c, d, group: "ab"[i % 2], cluster: `c${i >> 1}`, mods: { x: (i * 7) % 5 + i / 10, cat: "pq"[i % 2] } }, "OR"))]));

// ---- Analyses ----
const num = (key, transform = "linear") => ({ key, type: "continuous", transform }), cat = { key: "cat", type: "categorical" };
const REG = { none: [], x: [num("x")], "x, z": [num("x"), num("z")], cat: [cat], "x, cat": [num("x"), cat], poly2: [num("x", "poly2")], poly3: [num("x", "poly3")], rcs3: [num("x", "rcs3")], rcs5: [num("z", "rcs5")] };
const METHODS = ["REML", "ML", "EBLUP", "DL", "PM", "EB", "PMM", "GENQM", "DLIT", "HE", "HS", "HSk", "SJ", "GENQ", "SQGENQ"], CIS = ["normal", "t", "KH", "PL"];
const list = (names, name, f) => Object.fromEntries(names.map(n => [`${name} ${n}`, s => f(s, n)]));
const perm = (s, ci) => { const r = A.metaRegression(s, REG.x, "REML", ci); if (r.rankDeficient) return r;
  const { X, modRows } = permutationDesign(r); return permTestSync({ yi: r.yi, vi: r.vi, Xf: X, QM_obs: r.QM, nPerm: 50, method: r.method, test: r.test, modRows, modTests: r.modTests }); };
const mv = (s, struct, method, moderators) => { const rows = s.map((x, i) => ({ ...x, study_id: x.cluster || `s${i}`, outcome_id: `o${i % 2}` })); return A.mvMeta(rows, A.vcalc(rows, { rho: 0.5 }), { struct, method, moderators }); };
const ANALYSES = {
  ...Object.assign({}, ...CIS.map(ci => list(METHODS, `pooled ${ci}`, (s, m) => A.meta(s, m, ci)))),
  ...list(["REML", "ML", "DL", "PM", "SJ", "HE", "HS", "PMM", "GENQM"], "regression", (s, m) => A.metaRegression(s, REG.x, m, "normal")),
  ...list(Object.keys(REG), "regression KH", (s, n) => A.metaRegression(s, REG[n], "REML", "KH")),
  "interaction": s => A.metaRegression(s, REG["x, cat"], "REML", "normal", { interactions: [{ name: "x×cat", termA: "x", termB: "cat" }] }),
  ...list(["normal", "KH"], "contrast", (s, ci) => { const r = A.metaRegression(s, REG.cat, "DL", ci); return r.rankDeficient ? r : A.testContrast(r, r.colNames.map((_, j) => +(j > 0))); }),
  ...list(["x", "cat", "x, z"], "location-scale", (s, n) => A.lsModel(s, REG.x, REG[n], { method: "ML", ciMethod: "KH" })), "location-scale without location": s => A.lsModel(s, [], REG.x, { method: "ML" }),
  ...list(["x", "cat", "x, z"], "location-scale REML", (s, n) => A.lsModel(s, REG.x, REG[n], { method: "REML", ciMethod: "KH" })), "location-scale without location, REML": s => A.lsModel(s, [], REG.x, { method: "REML" }),
  ...list([0, "MoM"], "RVE", (s, omega2) => A.rvePooled(s, { rho: 0.8, omega2 })), ...list([0, "MoM"], "RVE with moderators", (s, omega2) => A.rvePooled(s, { rho: 0.8, omega2, moderators: ["x", "z"] })),
  "cluster-robust": s => A.robustMeta(s, "REML", "normal"), "cluster-robust, CR1": s => A.robustMeta(s, "REML", "normal", 0.05, "CR1"), ...list([0, "MoM"], "RVE, CR1", (s, omega2) => A.rvePooled(s, { rho: 0.8, omega2, moderators: ["x"], correction: "CR1" })),
  ...list(["x", "x, z", "x, cat", "poly2", "rcs3"], "regression CR1", (s, n) => A.metaRegression(s, REG[n], "REML", "normal", { correction: "CR1" })), "Egger, CR1": s => A.eggerTest(s, "CR1"),
  ...list(["REML", "ML"], "three-level", (s, method) => A.meta3level(s, { method })), ...list(["REML", "ML"], "profile likelihood", (s, method) => A.profileLikTau2(s, { method })),
  ...list(["CS", "Diag", "UN"], "multivariate", (s, struct) => mv(s, struct, "REML", [])), "multivariate ML, moderator": s => mv(s, "CS", "ML", REG.x),
  "selection model, half-normal": s => A.halfNormalSelModel(s, {}), "selection model, exponential": s => A.negexpSelModel(s, {}), "selection model, power": s => A.powerSelModel(s, {}), "selection model, beta": s => A.betaSelModel(s, {}),
  "selection model, steps": s => A.veveaHedges(s, [0.025, 0.5, 1], 1, null, "auto"), "selection model, fixed weights": s => { const p = A.SELECTION_PRESETS.severe2; return A.veveaHedges(s, p.cuts, p.sides, p.omega, "auto"); },
  Egger: A.eggerTest, Begg: A.beggTest, "FAT-PET": A.fatPetTest, "PET-PEESE": A.petPeeseTest, "fail-safe N": s => A.failSafeN(s, 0.05, 0.1), TES: s => A.tesTest(s, A.meta(s, "REML")), "WAAP-WLS": s => A.waapWls(s),
  "Henmi-Copas": s => A.henmiCopas(s), "p-curve": A.pCurve, "p-uniform": s => A.pUniform(s), ...list(["L0", "R0", "Q0"], "trim-and-fill", (s, e) => trimFill(s, "REML", e)),
  ...list(["normal", "KH"], "influence", (s, ci) => A.influenceDiagnostics(s, "REML", ci)), ...list(["normal", "KH"], "leave-one-out", (s, ci) => A.leaveOneOut(s, "PM", ci).rows), "cumulative": s => A.cumulativeMeta(s, "REML", "KH"),
  Baujat: A.baujat, BLUP: s => A.blupMeta(s, A.meta(s, "SJ")), "all estimators": s => A.estimatorComparison(s, "normal"), weights: s => A.studyWeights(s, A.meta(s, "REML")),
  ...list(["normal", "KH"], "subgroups", (s, ci) => A.subgroupAnalysis(s, "REML", ci)),
  Bayesian: s => A.bayesMeta(s, {}), "Bayesian, wide priors": s => A.bayesMeta(s, { mu0: 0, sigma_mu: 100, sigma_tau: 100 }), "Bayesian, narrow priors": s => A.bayesMeta(s, { mu0: 0, sigma_mu: 0.001, sigma_tau: 0.001 }),
  ...list(["normal", "KH"], "permutation test", perm), GOSH: s => goshCompute(s.slice(0, 10).map(d => d.yi), s.slice(0, 10).map(d => d.vi)),
};
const glmmReg = n => s => A.metaRegression(s, REG[n], "GLMM", "t", { type: "OR" });
const TABLE_ANALYSES = {
  ...list(["OR", "RR", "RD"], "Mantel-Haenszel", (s, type) => A.metaMH(s, type)), Peto: s => A.metaPeto(s), "Peto weights": s => { const m = A.metaPeto(s); return m.error ? m : A.studyWeights(s, m); },
  Harbord: A.harbordTest, Peters: A.petersTest, Deeks: A.deeksTest, Rücker: A.rueckerTest, "Rücker, τ²": A.rueckerTau2Test,
  ...list(CIS, "GLMM", (s, ci) => A.glmmResult(s, "OR", ci)), "GLMM regression x": glmmReg("x"), "GLMM regression cat": glmmReg("cat"), "GLMM regression x, cat": glmmReg("x, cat"),
};

// ---- Results without a number, and why that is right. [analysis, field, reason, condition for the result (r) and the studies (s)] ----
const few = n => (r, s) => s.length < n;
const noSpread = (r, s) => { const y = s.map(d => d.yi); return Math.max(...y) - Math.min(...y) < 1e-11; };
const onLine = (r, s) => noSpread(r, s) || s === DATA["effects on a line"] || s === DATA["3 studies far apart"];       // a line fits every effect
const equalSE = (r, s) => new Set(s.map(d => d.vi)).size < 2;
const selNote = sel => selModelData({ sel, profile: effectProfiles.GENERIC }).note;
const tinyP = s => s.every(d => Math.abs(d.yi) / d.se > 5);
const without = (f, s, i) => { const r = f(s.filter((_, j) => j !== i)), all = f(s); return r.rankDeficient || r.p < all.p; };       // without study i the model has one coefficient less
// Without one cluster it could not be estimated, or that cluster has all the weight (more than 1 − 1e-10): the page says so
const alone = (se, undetermined) => se.every((x, j) => Number.isFinite(x) || undetermined[j]);
// A cluster-robust test without numbers gives the reason, and it must be true. cols: the columns that are tested
const trueReason = (r, s, { reason, df1, F, df2, p }, cols) => reason === null ? [F, df2, p].every(Number.isFinite) : [F, df2, p].every(Number.isNaN) && {
  no_coefficients: df1 === 0, undetermined: cols.some(j => r.robustUndetermined[j]), no_variance: onLine(r, s), few_clusters: df1 > 1 && r.robustDf.some(df => df < df1) }[reason] === true;
const ALLOWED = [
  // The page says why, with a sentence below the table or instead of it
  [/^fail-safe N$|^WAAP|^all estimators$/, /./, "no studies: the page does not start the analysis", few(1)],
  [/^pooled|^cluster-robust/, /^(tauCI|I2CI|H2CI)\[\]$|^pred|^pval$/, "one study: no heterogeneity and no test", few(2)],
  [/^pooled|^cluster-robust|^GLMM/, /^pred(Low|High)$/, "a prediction interval needs 3 studies (for a GLMM: with information)", (r, s) => (r.k ?? s.length) < 3],
  [/^pooled KH/, /^(stat|pval)$/, "equal effects: the Knapp-Hartung SE is 0", noSpread],
  [/^regression|^interaction|^contrast/, /^(zval|pval)\[\]$|^(QM|QMp|stat|p)$|^modTests/, "every effect is on the line: the Knapp-Hartung SE is 0", (r, s) => r.s2 === 0 || onLine(r, s)],
  [/^contrast|^regression KH cat$/, /^(stat|p|QM|QMp)$|^modTests/, "a moderator with one category has no coefficient", (r, s) => s === DATA["constant moderators"]],
  [/^regression|^interaction/, /^robust(SE|Z|P|Ci)\b/, "cluster-robust: no residuals", onLine],
  [/^regression|^interaction/, /^robust(SE|Z|P|Ci|Df)\b/, "cluster-robust: it rests on one cluster", r => alone(r.robustSE, r.robustUndetermined) && exactFitNote(r).includes("without one of the clusters")],
  [/^regression|^interaction/, /^(robustQM|modTests\[\]\.robust)\.(F|df2|p)$/, "no cluster-robust test, for the reason it gives", (r, s) => trueReason(r, s, r.robustQM, r.colNames.map((_, j) => j).slice(1)) && r.modTests.every(t => trueReason(r, s, t.robust, t.colIdxs))],
  [/^contrast/, /^robust\.(se|stat|df|p|ci\[\])$/, "no cluster-robust test of the contrast, for the reason it gives", (r, s) => { const g = A.metaRegression(s, REG.cat, "DL"); return { undetermined: g.robustUndetermined.slice(1).some(Boolean), no_variance: onLine(g, s), no_coefficients: g.p === 1 }[r.robust.reason] === true; }],
  [/^regression|^interaction/, /^stdResiduals\[\]$/, "a study that alone determines a coefficient has no residual", (r, s, f) => r.stdResiduals.every((x, i) => Number.isFinite(x) || without(f, s, i))],
  [/^location-scale/, /_gamma\[\]|^QM_scaleP?$|^scaleModTests/, "τ² is 0 for some or all studies: the page says that the scale coefficients cannot be estimated, or names those that cannot",
    r => r.convergence?.reason === "singular_hessian" && r.scaleColNames.filter((_, j) => !Number.isFinite(r.se_gamma[j])).join() === (r.convergence.withoutSE ?? r.scaleColNames).join()],
  [/^location-scale/, /^[zp]val_beta\[\]$|^QM_locP?$|^locModTests/, "the model fits every study: the Knapp-Hartung SEs are 0, and the page says so", r => exactFitNote(r).includes("fits every study exactly")],
  [/^regression|^interaction/, /^R2$/, "no heterogeneity without the moderators, or no moderators with a coefficient", r => !(r.tau2_0 > 0) || r.p < 2],
  [/^RVE|^cluster-robust/, /^(se|t|p|ci\[\]|robust\w+)$|^coefs/, "no residuals", onLine],
  [/^RVE|^cluster-robust/, /^(se|df|t|p|ci\[\]|robust\w+)$|^coefs/, "it rests on one cluster", (r, s) => r.coefs ? alone(r.coefs.map(c => c.se), r.coefs.map(c => c.undetermined)) && (!r.undetermined || rveNote(r).includes("one cluster"))
    : alone([r.robustSE], [r.robustUndetermined]) && clusterProblem(r, s).text.includes("one cluster")],
  [/^selection model/, /^(se_\w+(\[\])?|[zp]val_mu|ci_mu\[\])$/, "no standard errors: the page says that the data do not determine all parameters", r => !Number.isFinite(r.se_mu) && selNote(r).includes("the data do not determine all parameters")],
  [/^selection model/, /^se_tau2$/, "not shown; τ² is 0, or the likelihood has no selection", (r, s) => r.referenceEmpty || r.tau2 < Math.max(1e-4, 0.001 * Math.min(...s.map(d => d.vi)))],
  [/^selection model/, /^se_delta$/, "δ = 0: the page says that it is at its limit, or that every p-value is almost 0", (r, s) => r.delta === 0 && selNote(r).includes(tinyP(s) ? "do not determine δ" : "δ is at its lower limit")],
  [/^selection model/, /^se_delta$/, "δ = 100, its upper limit", r => r.delta === 100 && selNote(r).includes("δ is at its upper limit")],
  [/^selection model, beta/, /^se_[ab]$/, "a or b is at its limit", r => ["a", "b"].every(x => Number.isFinite(r[`se_${x}`]) || (r[x] === 100 || r[x] === 1e-5) && selNote(r).includes(` ${x} is at its `))],
  [/^selection model, (steps|fixed)/, /^se_(omega|alpha)\[\]$/, "weight of the first interval, of an empty one, or chosen by the user", r => r.fixed || r.se_omega.every((x, j) => Number.isFinite(x) || j === 0 || r.referenceEmpty || !r.nPerInterval[j])],
  [/^Egger|^FAT-PET|^PET-PEESE/, /./, "too few studies, equal SEs, or no residuals", (r, s) => s.length < 3 || equalSE(r, s) || onLine(r, s)],
  [/^Egger|^FAT-PET|^PET-PEESE/, /^(fat\.)?robust/, "it rests on one cluster", r => ["Intercept", "Slope"].every(c => { const f = r.fat ?? r; return Number.isFinite(f[`robust${c}SE`]) || f[`robust${c}Undetermined`] && noRobustBiasTest(f, c).startsWith("without one of the clusters"); })],
  [/^Begg|^Harbord|^Peters|^Deeks|^Rücker/, /./, "too few studies, or nothing that differs between them", (r, s) => s.length < 3 || (r.fat ?? r).singularMatrix || r.k < 3 || !(r.k >= 0)],
  [/^WAAP/, /^(se|t|p|ci\[\])$/, "one study, or no residuals", (r, s) => s.length < 2 || noSpread(r, s)],
  [/^p-(curve|uniform)$/, /./, "fewer than 3 significant results", r => r.k < 3],
  [/^TES$/, /./, "one study", few(2)],
  [/^influence KH/, /^\[\]\.(DFBETA|DFFITS|covRatio|cookD)$/, "equal effects: the Knapp-Hartung SE is 0", (r, s) => noSpread(r, s) || s.length < 3],
  [/^leave-one-out KH/, /^\[\]\.pval$/, "equal effects: the Knapp-Hartung SE is 0", noSpread],
  [/^multivariate/, /^(rho_between|corPsi\[\]\[\])$/, "no study has two outcomes: the page has a warning", r => r.warnings.some(w => w.includes("cannot be estimated"))],
  [/^multivariate/, /^rho_between$/, "τ² is 0, and a note says so", r => r.tau2.every(t => t === 0) && mvHeterogeneityData(r).note.includes("≈ 0")],
  [/^multivariate/, /^I2\[\]$/, "an outcome with no more studies than coefficients has no I², and a note says so",
    (r, s) => r.I2.every((v, o) => Number.isFinite(v) || s.filter((_, i) => i % 2 === o).length <= r.beta.length / 2 && mvHeterogeneityData(r).note.includes(`No I² for o${o}`))],
  [/^GLMM/, /^ci(Low|High)$/, "the likelihood has no limit: shown as −∞ or ∞"],
  // Not shown
  [/^regression KH none/, /^(R2|QM|QMp)$/, "no moderators"],
  [/^GLMM regression/, /^(LL_REML|R2)$/, "maximum likelihood; R² needs heterogeneity"],
  [/^GLMM/, /^(H2CI|I2CI|tauCI)\[\]$/, "no interval"],
  [/^location-scale without location/, /^QM_locP?$/, "no location moderators"],
  [/^multivariate/, /^pF$/, "only with a t-test"],
  [/^selection model, fixed/, /^LRTp?$/, "fixed weights have no test"],
  [/^TES$/, /^chi2$/, "all studies significant: the binomial p-value is shown", r => r.O === r.k],
  [/^Mantel-Haenszel|^Peto/, /^(RE|seRE|tau2|predLow|predHigh)$/, "fixed-effect methods"],
];

// Fields without a finite number, e.g. "coefs[].se". The intercept, the first in vif, has no VIF
function missing(x, path = "", out = new Set()) {
  if (typeof x === "number") { if (!Number.isFinite(x)) out.add(path); }
  else if (Array.isArray(x) || ArrayBuffer.isView(x)) for (const v of x) missing(v, `${path}[]`, out);
  else if (x && typeof x === "object") for (const [key, v] of Object.entries(x)) if (key !== "studiesUsed" && key !== "mods" && key !== "convergence") missing(key === "vif" ? v.slice(1) : v, path ? `${path}.${key}` : key, out);
  return out;
}

let pass = 0, fail = 0;
const bad = (what, why) => { fail++; console.log(`❌ ${what}: ${why}`); }, seen = new Set();
function check(name, f, what, studies) {
  const at = `${name}, ${what}`, start = performance.now();
  let r;
  try { r = f(studies.map(s => ({ ...s }))); } catch (e) { return bad(at, e.stack.split("\n").slice(0, 3).join(" ")); }
  const ms = performance.now() - start;
  if (ms > LIMIT) return bad(at, `${ms.toFixed(0)} ms`);
  if (r === undefined) return bad(at, "nothing returned");
  if (r?.error || /^GLMM/.test(name) && r.convergence?.converged === false && r.convergence.reason?.length > 40) return pass++;
  const left = [...missing(r)].filter(field => !ALLOWED.some(([analysis, fields, , when], i) => analysis.test(name) && fields.test(field) && (!when || when(r, studies, f)) && seen.add(i)));
  if (left.length) bad(at, `no number and no reason: ${left.slice(0, 6).join(", ")}${left.length > 6 ? ` and ${left.length - 6} more` : ""}`); else pass++;
}

console.log("===== EVERY ANALYSIS ON EXTREME DATA =====");
const silent = f => { const { warn, error } = console; console.warn = console.error = () => {}; try { return f(); } finally { Object.assign(console, { warn, error }); } };
silent(() => {
  for (const [name, f] of Object.entries(ANALYSES)) if (all || name.includes(only)) for (const [what, studies] of datasets(name)) check(name, f, what, studies);
  for (const [name, f] of Object.entries(TABLE_ANALYSES)) if (all || name.includes(only)) for (const [what, studies] of Object.entries(TABLES)) check(name, f, what, studies);
});

// ---- Each effect type with extreme input ----
// Input that gives no effect must also fail validation, which says why
const VALUES = { r: [-1, 1, 0, 0.999999], n: [1, 2, 3], n1: [1, 2, 3], n2: [1, 2, 3], sd: [0], sd1: [0], sd2: [0], sd_pre: [0], sd_post: [0], a: [0], b: [0], c: [0], d: [0], x: [0], x1: [0], x2: [0], t: [0], t1: [0], t2: [0], p: [0, 1], r2: [0, 1], k: [1, 2], alpha: [0, 1, -1],
  m: [0], m1: [0], m2: [0], m_pre: [0], m_post: [0], hr: [0], ci_lo: [0], ci_hi: [0], ref: [0], vi: [0, 1e-8] };
if (!only) for (const [type, profile] of Object.entries(effectProfiles)) {
  const keys = profile.inputs, row = Object.fromEntries(keys.map((key, i) => { const x = profile.exampleData[0][i + 1]; return [key, Number.isFinite(+x) ? +x : x]; })), one = keys.flatMap(key => (VALUES[key] ?? []).map(x => ({ [key]: x })));
  const cells = keys.filter(key => /^([abcd]|x[12]?)$/.test(key));
  if (!Number.isFinite(A.compute({ ...row }, type).yi)) bad(type, `no effect for its example ${JSON.stringify(row)}`);
  const changes = [...one, ...one.flatMap(a => one.map(b => ({ ...a, ...b }))), ...(cells.length ? [Object.fromEntries(cells.map(c => [c, 0]))] : []),
    ...(keys.includes("x") && keys.includes("n") ? [1, 2, 3].map(n => ({ x: n, n })) : [])];
  for (const change of changes) {
    const s = { ...row, ...change }, at = `${type}, ${JSON.stringify(change)}`;
    try {
      const { yi, vi, se, w } = A.compute({ ...s }, type), found = [yi, vi, se, w].every(Number.isFinite) && vi > 0 && w > 0, none = w === 0 && [yi, vi, se].every(Number.isNaN);
      if (found || none && !validateStudy(s, type).valid) pass++; else bad(at, `yi ${yi}, vi ${vi}, se ${se}, w ${w}${none ? ", but the input is valid" : ""}`);
    } catch (e) { bad(at, e.stack.split("\n").slice(0, 3).join(" ")); }
  }
}

// ---- Both reports. The screen uses the same functions (sections.js) for most tables ----
setup();
const OPTS = { alpha: 0.05, ciMethod: "normal", useTF: true, useTFAdjusted: true, tfEstimator: "L0", hasClusters: true, isMHorPeto: false, isIV: true, rveRho: 0.8, rveMode: "corr", threeLevelMethod: "REML", bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
  selModeVal: "mle", selPreset: "moderate1", selWeightFn: "power", selSides: 1, selCuts: [0.05, 1], cumulativeOrder: "input", modSpec: [], scaleModSpec: [], interactionSpec: [] };
const REPORTS = [["REML", {}], ["DL", { ciMethod: "KH", modSpec: REG["x, cat"] }], ["REML", { scaleModSpec: REG.x }]];
const TABLE_REPORTS = [["GLMM", { ciMethod: "PL", isIV: false, modSpec: REG.x }], ["MH", { isMHorPeto: true, isIV: false }], ["DL", {}]];
if (!arg || arg === "reports") silent(() => {
  for (const [data, type, runs] of [[DATA, "GENERIC", REPORTS], [TABLES, "OR", TABLE_REPORTS]]) for (const [i, [what, studies]] of Object.entries(data).entries()) for (const [j, [method, more]] of runs.entries()) {
    if (i % 3 !== j && !/^2 studies|^equal effects$|^one cluster|^empty/.test(what)) continue;       // to save time, most datasets get one of the three reports
    const at = `reports, ${method}${more.modSpec ? " with moderators" : more.scaleModSpec ? " location-scale" : ""}, ${what}`;
    try {
      const result = runAnalysisHeadless(studies, type, { ...OPTS, method, ...more }), args = buildReportArgs(result);
      if (result.m.error) { pass++; continue; }                  // the page shows the error, and has no report
      for (const [kind, text] of [["HTML", buildReport(args).replace(/<style[\s\S]*?<\/style>|<[^>]*>/g, " ")], ["Word", buildDocxBodyXML(args).replace(/<[^>]*>/g, " ")]]) {
        const found = text.match(/.{0,60}(\bNaN\b|undefined(?!:)|\bInfinity\b|\[object|\bnull\b(?! (results|of))).{0,20}/);
        if (found) bad(`${at}, ${kind}`, found[0].replace(/\s+/g, " ")); else pass++;
      }
    } catch (e) { bad(at, e.stack.split("\n").slice(0, 3).join(" ")); }
  }
});

const total = pass + fail;
if (all) ALLOWED.forEach(([analysis, field, reason], i) => { if (!seen.has(i)) bad(`exception ${analysis} ${field}`, `never needed (${reason})`); });
console.log(`\n${fail ? "FAILED" : "PASSED"} ${pass}/${total} analyses of extreme data`);
process.exit(fail ? 1 : 0);
