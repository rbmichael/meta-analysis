// =============================================================================
// benchmark_app.mjs — the app's result for every block of benchmark_reference.json
// =============================================================================
// Used by diff_benchmarks.mjs. appResults(ref) → [{ block, name, got }], where `got` has the fields of the block in the reference, calculated
// by the app from the data in js/tests/benchmarks.js. diff_benchmarks.mjs compares every value of a block with it; a value that has no counterpart
// here fails, unless it is in its list of exceptions. So a new field in scripts/generate.R needs one here too.

import * as B from "../js/tests/benchmarks.js";
import { compute, meta, metaMH, metaPeto, robustMeta, metaRegression, testContrast, rvePooled, meta3level, lsModel, vcalc, mvMeta, veveaHedges, halfNormalSelModel, powerSelModel,
  negexpSelModel, betaSelModel, influenceDiagnostics, cumulativeMeta, henmiCopas, waapWls, pCurve, pUniform, beggTest, eggerTest, fatPetTest, failSafeN, harbordTest, petersTest,
  deeksTest, rueckerTest, rueckerTau2Test, tesTest } from "../js/stats/analysis.js";
import { permutationDesign } from "../js/stats/regression.js";
import { trimFill } from "../js/stats/trimfill.js";
import { goshCompute } from "../js/stats/gosh.js";
import { permTestSync, permPval } from "../js/stats/perm.js";

const studies = bm => bm.data.map(d => {
  if (d.yi !== undefined && d.vi !== undefined) return { ...d, se: Math.sqrt(d.vi), w: 1 / d.vi };
  const { yi, vi, se, w } = compute(d, bm.type, { hedgesCorrection: bm.correction === "hedges" });
  return { ...d, yi, vi, se, w };
});
const pick = (o, names) => Object.fromEntries(names.map(n => [n, o[n]]));
const waap = w => ({ ...pick(w, ["wlsEstimate", "kAdequate", "estimate", "se", "t", "p", "df", "fallback"]), ciLow: w.ci[0], ciHigh: w.ci[1] });
const upper = matrix => matrix.flatMap((row, i) => row.slice(i + 1));                       // metafor's order of the correlations: 1-2, 1-3, 2-3

function regression(bm) {
  const r = metaRegression(studies(bm), bm.moderators, bm.tauMethod, bm.ciMethod, { alpha: 0.05, interactions: bm.interactions ?? [] });
  return { ...r, QMdf: [r.QMdf], lrt: r.modTests?.map(t => t.lrt), lrtP: r.modTests?.map(t => t.lrtP) };
}
const selection = (r, more) => ({ ...pick(r, ["mu", "se_mu", "zval_mu", "pval_mu", "tau2", "LRT", "LRTdf", "LRTp"]), ...more });
const shape = model => bm => { const r = model(bm.data, { sides: bm.sides }); return selection(r, pick(r, ["delta", "a", "b"])); };

const RUN = {
  BENCHMARKS(bm) {
    const s = studies(bm), m = meta(s, bm.tauMethod, bm.rBlock === "37" ? "normal" : bm.ciMethod ?? "normal");     // 37 has the Wald interval: metafor has no profile interval of μ
    return { ...pick(m, ["FE", "RE", "tau2", "I2", "ciLow", "ciHigh"]), yi: s.map(x => x.yi), vi: s.map(x => x.vi) };
  },
  PUB_BIAS_BENCHMARKS(bm) {
    const s = studies(bm), m = meta(s, bm.tauMethod ?? "DL"), added = trimFill(s, bm.tauMethod ?? "DL", "L0").filled, hc = henmiCopas(s, 0.05);
    const one = bm.tests.deeks ? deeksTest(s) : bm.tests.ruecker ? rueckerTest(s) : bm.tests.rueckerTau2 ? rueckerTau2Test(s) : {};
    return { ...pick(m, ["FE", "RE", "tau2", "I2"]), begg: beggTest(s), egger: pick(eggerTest(s), ["intercept", "slope", "t", "p", "df"]), fatPet: fatPetTest(s),
      failSafe: Object.fromEntries(Object.entries(pick(failSafeN(s, 0.05, bm.fsnTrivial ?? 0.1), ["rosenthal", "orwin"])).map(([k, v]) => [k, Math.round(v)])),
      harbord: harbordTest(s), peters: petersTest(s), trimFill: { k0: added.length, adjustedRE: meta([...s, ...added], bm.tauMethod ?? "DL").RE }, tes: tesTest(s, m),
      hc: { beta: hc.beta, tau2: hc.tau2, ciLb: hc.ci?.[0], ciUb: hc.ci?.[1] }, waap: waap(waapWls(s)), ...one };
  },
  INFLUENCE_BENCHMARKS: bm => ({ loo: influenceDiagnostics(studies(bm), bm.tauMethod) }),
  META_REGRESSION_BENCHMARKS: regression,
  INTERACTION_BENCHMARKS(bm) { const r = regression(bm); return { ...r, R2: 100 * r.R2 }; },            // in percent, as metafor gives it
  CONTRAST_BENCHMARKS(bm) { const r = testContrast(bm.reg, bm.L); return { est: r.est, se: r.se, z: r.stat, p: r.p, ciLow: r.ci[0], ciHigh: r.ci[1] }; },
  VH_BENCHMARKS(bm) { const r = veveaHedges(bm.data, bm.cuts, bm.sides); return selection(r, { delta: r.omega }); },
  HALFNORM_BENCHMARKS: shape(halfNormalSelModel), POWER_BENCHMARKS: shape(powerSelModel), NEGEXP_BENCHMARKS: shape(negexpSelModel), BETA_BENCHMARKS: shape(betaSelModel),
  MH_BENCHMARKS(bm) {
    const s = bm.data.map(d => compute(d, bm.type)), r = bm.rBlock === "MH-PETO" ? metaPeto(s) : metaMH(s, bm.type);
    return { est: r.FE, se: r.seFE, ...pick(r, ["ciLow", "ciHigh", "I2"]) };
  },
  CLUSTER_BENCHMARKS(bm) { const r = robustMeta(studies(bm), bm.method, "normal", 0.05, "CR1"); return { ...pick(r, ["RE", "tau2", "robustSE", "robustCiLow", "robustCiHigh"]), df: r.robustDf }; },
  RVE_BENCHMARKS: rve,
  RVE_MOM_BENCHMARKS: rve,
  THREE_LEVEL_BENCHMARKS: bm => meta3level(bm.data, { method: bm.method }),
  LS_BENCHMARKS: bm => lsModel(bm.data, bm.locMods, bm.scaleMods, { method: bm.method }),
  MULTIVARIATE_BENCHMARKS(bm) {
    const r = mvMeta(bm.data, vcalc(bm.data, { rho: bm.rho }), { struct: bm.struct, method: bm.method, moderators: bm.moderators ?? [], slopes: bm.slopes ?? "separate", ciMethod: bm.ciMethod ?? "normal" });
    return { ...pick(r, ["beta", "se", "I2", "QM", "QE", "Fstat", "logLik"]), tau2: bm.struct === "CS" ? r.tau2[0] : r.tau2, rho: bm.struct === "CS" ? r.rho_between : upper(r.corPsi),
      QMdf: [r.df_QM], QMp: bm.ciMethod === "t" ? r.pF : r.pQM, QEdf: r.df_QE, QEp: r.pQE, ci_lb: r.ci.map(c => c[0]), ci_ub: r.ci.map(c => c[1]), df_QM1: r.df_QM, df_QM2: r.df };
  },
  PERM_BENCHMARKS() {                                                                       // the data are those of MR-A
    const reg = regression({ data: B.BENCHMARKS[0].data.map((d, i) => ({ yi: d.yi, vi: d.vi, ablat: ABLAT[i] })), moderators: [{ key: "ablat", type: "continuous" }], tauMethod: "REML", ciMethod: "normal" });
    const { QM_dist } = permTestSync({ yi: reg.yi, vi: reg.vi, Xf: permutationDesign(reg).X, QM_obs: reg.QM, nPerm: 999, seed: 12345, method: "REML", modTests: [] });
    return { QM_obs: reg.QM, QM_perm_p: permPval(QM_dist, reg.QM) };
  },
  TRIMFILL_BENCHMARKS(bm) {
    const s = studies(bm), { filled } = trimFill(s, bm.tauMethod, bm.estimator), m = meta([...s, ...filled], bm.tauMethod);
    return { k0: filled.length, b_tf: m.RE, se_tf: m.seRE, tau2_tf: m.tau2, ci_lb_tf: m.ciLow, ci_ub_tf: m.ciHigh };
  },
  CUMULATIVE_BENCHMARKS: bm => ({ steps: cumulativeMeta(studies(bm), bm.tauMethod).map(r => ({ estimate: r.RE, se: r.seRE, ci_lb: r.ciLow, ci_ub: r.ciHigh, tau2: r.tau2 })) }),
  HC_BENCHMARKS(bm) { const r = henmiCopas(studies(bm), 0.05); return { beta: r.beta, se: r.se, tau2: r.tau2, ci_lb: r.ci[0], ci_ub: r.ci[1] }; },
  WAAP_BENCHMARKS: bm => waap(waapWls(studies(bm))),
  PCURVE_BENCHMARKS: bm => pCurve(studies(bm)),
  PUNIFORM_BENCHMARKS: bm => pUniform(studies(bm)),
  GOSH_BENCHMARKS(bm) {
    const g = goshCompute(bm.yi, bm.vi), mu = Array.from(g.mu).sort((a, b) => a - b);       // R sorts too: the subsets have another order there
    return { count: g.count, yi: bm.yi, vi: bm.vi, muMin: mu[0], muMax: mu.at(-1), sentMu: [...mu.slice(0, 10), ...mu.slice(-10)] };
  },
};

function rve(bm) {
  const r = rvePooled(bm.data, { rho: bm.rho, moderators: bm.moderators, omega2: bm.rBlock.startsWith("RVE-MoM") ? "MoM" : 0, correction: "CR1" }), all = key => r.coefs.map(c => c[key]);
  return { ...pick(r, ["df", "kCluster", "omega2", "tau2"]), ...(bm.moderators.length ? { beta: all("est"), se: all("se"), t: all("t"), p: all("p") } : { ...pick(r, ["est", "se", "t", "p"]), ciLow: r.ci[0], ciHigh: r.ci[1] }) };
}
const ABLAT = [44, 55, 42, 52, 13, 44, 19, 13, 27, 42, 18, 33, 33];

export const appResults = () => Object.entries(RUN).flatMap(([list, run]) => B[list].filter(bm => bm.rBlock).map(bm => ({ block: bm.rBlock, name: bm.name, got: run(bm) })));
