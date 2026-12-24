// Export-parity fixture: meta-regression with a generalized linear mixed model (PLO, binomial-normal), two categorical moderators.
// Dataset and expected numbers: row "two categorical, missing" of crosscheck_glmm_reg.json (R, scripts/crosscheck_glmm_reg.R): 12 studies,
// of which 3 lack a moderator value. Each `ref` is a number of R: it, not the number of the app, must be in the reports.
// Catches: a GLMM regression whose coefficients, heterogeneity, fit indices, moderator tests or fitted values are missing from a report.
// run-export-tests.mjs tests its texts.

import { readFileSync } from "fs";

const R = JSON.parse(readFileSync(new URL("../crosscheck_glmm_reg.json", import.meta.url)));
const row = R.rows.find(r => r.type === "PLO" && r.name === "two categorical, missing");
const { ml } = row;
const fitted = i => row.X[i].reduce((sum, x, j) => sum + x * ml.beta[j], 0);

export default {
  name: 'GLMM meta-regression — two categorical moderators (PLO)',

  rawData: row.data.x.map((x, i) => ({
    label: `Study ${i + 1}`, x, n: row.data.n[i],
    mods: { group: row.mods.group[i] ?? "", region: row.mods.region[i] ?? "" },
  })),

  type: 'PLO',

  opts: {
    method: 'GLMM', ciMethod: 'normal', alpha: 0.05,
    useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
    isMHorPeto: false, hasClusters: false,
    rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
    modSpec: [
      { key: 'group',  type: 'categorical' },
      { key: 'region', type: 'categorical' },
    ],
    scaleModSpec: [], interactionSpec: [],
    cumulativeOrder: 'input',
    selModeVal: 'mle', selPreset: 'b5', selWeightFn: 'vevea-hedges', selSides: 2,
    selCuts: [0.025, 0.05, 1.0],
    bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
    fsnTrivial: 0.1, fsnDirection: 'auto',
  },

  reportSettings: { ciLevel: '95' },

  expected: [
    ...row.colNames.flatMap((name, j) => [
      { section: 'regression', path: `reg.beta.${j}`, ref: ml.beta[j], label: `β, ${name}` },
      { section: 'regression', path: `reg.se.${j}`,   ref: ml.se[j],   label: `SE, ${name}` },
    ]),
    { section: 'regression', path: 'reg.tau2', ref: ml.tau2,     label: 'τ²' },
    { section: 'regression', path: 'reg.I2',   ref: ml.I2,       label: 'I²' },
    { section: 'regression', path: 'reg.R2',   ref: row.R2 * 100, label: 'R², %' },
    { section: 'regression', path: 'reg.QE',   ref: row.QE,      label: 'QE (likelihood ratio)' },
    { section: 'regression', path: 'reg.QM',   ref: ml.z.QM,     label: 'QM' },
    { section: 'regression', path: 'reg.LL',   ref: ml.ll,       label: 'log-likelihood' },
    { section: 'regression', path: 'reg.AIC',  ref: row.AIC,     label: 'AIC' },
    { section: 'regression', path: 'reg.BIC',  ref: row.BIC,     label: 'BIC' },
    ...row.terms.flatMap((term, i) => [
      { section: 'regression', path: `reg.modTests.${i}.QM`,  ref: ml.z.mods[i].QM, label: `Wald, ${term.name}` },
      { section: 'regression', path: `reg.modTests.${i}.lrt`, ref: term.lrt,        label: `LRT, ${term.name}` },
    ]),
    { section: 'regression', path: 'reg.fitted.0', ref: fitted(0), label: 'fitted value of study 1' },
  ],
};
