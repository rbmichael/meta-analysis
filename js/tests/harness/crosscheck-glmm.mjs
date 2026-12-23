// =============================================================================
// crosscheck-glmm.mjs — the part of run-crosscheck.mjs for pooling with a GLMM: glmm() vs js/tests/crosscheck_glmm.json,
// written by scripts/crosscheck_glmm.R (its `about` explains the fields)
//
// Two references for every fit: `metafor` (rma.glmm), and `ml`, the highest point of the same likelihood found by another optimizer in R.
// `ml` is the more exact one, so its tolerances are tighter. metafor's estimates are compared unless the file says `use: "ml"`, which means that
// metafor stopped, stopped short of the maximum, or gave a wrong SE. For every metafor fit, the app's log-likelihood must be higher by the
// same amount as that of `ml`: so where the two differ, the app has the higher likelihood.
//
// Known differences:
//   k = 2     the app gives no prediction interval
//   profile   lme4 has at most 25 quadrature points, too few if τ² is about 30 or more. So the limits are compared to 5e-4 (μ) and 1e-3
//             (τ², relative) only, and three are missing. EXACT has those three and the ones that are off by more than 1e-4, from
//             integration over a grid in R with its own densities, independent of metafor, lme4 and the app.
// =============================================================================
import { readFileSync } from "node:fs";
import { compute, glmm, glmmLogLik } from "../../stats/analysis.js";

const EXACT = {                                       // [lower limit of μ, upper limit of τ²]
  "PLO zeros and all": [-3.457894, 35.60325], "OR zero cells in one arm": [null, 41.95072],
  "IRR random, k = 10, rate 0.01": [null, 29.19985], "IRR zero events in one arm": [-3.915655, 38.18947],
};
// Wide integrands: τ² = 34 with studies without events. glmer's 25 points give −0.73019, 2.41551 and 34.1846
const WIDE = { data: { x: [0, 3, 20, 7, 0, 25, 11], n: [30, 28, 20, 25, 18, 25, 40] }, est: -0.73043, se: 2.42125, tau2: 34.3460 };

const TOL = {                                         // se and tau2: relative (tau2abs: absolute, if that is larger); the rest absolute
  ml:      { est: 2e-6, se: 2e-5, tau2: 1e-5, tau2abs: 1e-6, I2: 1e-4, limit: 5e-5 },
  metafor: { est: 1e-4, se: 1e-3, tau2: 1e-3, tau2abs: 1e-4, I2: 0.1, limit: 1e-3 },
};
const studies = (data, type, keep = () => true) => Object.values(data)[0]
  .map((_, i) => compute(Object.fromEntries(Object.entries(data).map(([key, v]) => [key, v[i]])), type)).filter((_, i) => keep(i));

function compareFit(chk, name, type, s, f) {
  const z = glmm(s, type), t = glmm(s, type, "t");
  if (z.error) return chk(`${name}: ${z.error}`, NaN, 0);
  chk(`${name} k`, z.k, f.k, 0); chk(`${name} left out`, z.kLeftOut, f.kGiven - f.k, 0); chk(`${name} df`, z.df, f.df, 0);
  chk(`${name} converged`, Number(z.convergence.converged), 1, 0);
  chk(`${name} Q`, z.Q, f.Qml, 1e-8, Math.max(1, f.Qml)); chk(`${name} Q, metafor`, z.Q, f.Q, 1e-6, Math.max(1, f.Q));
  for (const source of f.use === "ml" ? ["ml"] : ["ml", "metafor"]) {
    const r = f[source], tol = TOL[source], at = `${name}, ${source}:`;
    chk(`${at} μ`, z.RE, r.est, tol.est, 1);
    chk(`${at} SE`, z.seRE, r.se, tol.se, r.se);
    chk(`${at} τ²`, z.tau2, r.tau2, tol.tau2, Math.max(r.tau2, tol.tau2abs / tol.tau2));
    chk(`${at} I²`, z.I2, r.I2, tol.I2, 1);
    for (const [test, m] of [["z", z], ["t", t]]) {
      chk(`${at} ${test} lower`, m.ciLow, r[test].lo, tol.limit, 1); chk(`${at} ${test} upper`, m.ciHigh, r[test].hi, tol.limit, 1);
      if (f.k > 2) { chk(`${at} ${test} prediction lower`, m.predLow, r[test].predLo, tol.limit, 1); chk(`${at} ${test} prediction upper`, m.predHigh, r[test].predHi, tol.limit, 1); }
    }
  }
  if (!f.metafor.error)
    chk(`${name} log-likelihood above metafor's`, glmmLogLik(s, type, z.RE, z.tau2) - glmmLogLik(s, type, f.metafor.est, f.metafor.tau2), f.ml.ll - f.metafor.ll, 1e-6, 1);
  chk(`${name} μ with τ² = 0`, z.FE, f.ee.ml.est, 1e-7, 1); chk(`${name} SE with τ² = 0`, z.seFE, f.ee.ml.se, 1e-6, f.ee.ml.se);
  if (f.ee.use === "metafor") { chk(`${name} μ with τ² = 0, metafor`, z.FE, f.ee.metafor.est, 1e-4, 1); chk(`${name} SE with τ² = 0, metafor`, z.seFE, f.ee.metafor.se, 1e-3, f.ee.metafor.se); }
}

export function crosscheckGLMM(group, log) {
  const ref = JSON.parse(readFileSync(new URL("../crosscheck_glmm.json", import.meta.url), "utf8"));
  log(`--- Generalized linear mixed models (metafor ${ref.meta.metafor}, lme4 ${ref.meta.lme4}) ---`);
  for (const type of ["OR", "IRR", "PLO", "IR"]) {
    const rows = ref.rows.filter(r => r.type === type);
    group(`${type}, ${rows.length} datasets`, chk => rows.forEach(r => compareFit(chk, r.name, type, studies(r.data, type), r)));
    group(`${type}, profile likelihood intervals`, chk => rows.filter(r => r.profile).forEach(r => {
      const m = glmm(studies(r.data, type), type, "PL"), { mu, tau2 } = r.profile, exact = EXACT[`${type} ${r.name}`] ?? [null, null];
      [m.ciLow, m.ciHigh].forEach((x, i) => { if (mu[i] !== null) chk(`${r.name} μ, limit ${i}`, x, mu[i], 5e-4, 1); });
      m.tauCI.forEach((x, i) => { if (tau2[i] !== null) chk(`${r.name} τ², limit ${i}`, x, tau2[i], 1e-3, Math.max(tau2[i], 0.1)); });
      if (exact[0] !== null) chk(`${r.name} μ, exact lower limit`, m.ciLow, exact[0], 2e-6, 1);
      if (exact[1] !== null) chk(`${r.name} τ², exact upper limit`, m.tauCI[1], exact[1], 5e-7, exact[1]);
    }));
  }
  group("PLO, very large τ²: exact integration", chk => {
    const m = glmm(studies(WIDE.data, "PLO"), "PLO");
    chk("μ", m.RE, WIDE.est, 1e-5, 1); chk("SE", m.seRE, WIDE.se, 1e-5, 1); chk("τ²", m.tau2, WIDE.tau2, 1e-4, 1);
  });
  for (const S of ref.subsets) group(`${S.type}, ${S.name}: ${S.analysis === "subgroup" ? "subgroups" : "leave-one-out"}`, chk => {
    compareFit(chk, "all", S.type, studies(S.data, S.type), S.all);
    for (const p of S.parts) compareFit(chk, `${p.group ?? `without ${p.omit}`}`, S.type, studies(S.data, S.type, i => p.group ? S.group[i] === p.group : i !== p.omit - 1), p);
  });
}
