// Export-parity fixture: meta-regression with a generalized linear mixed model (PLO, binomial-normal), two categorical moderators.
// Dataset and expected numbers: row "two categorical, missing" of crosscheck_glmm_reg.json (R, scripts/crosscheck_glmm_reg.R): 12 studies,
// of which 3 lack a moderator value. They are copied here, because a browser loads this file too (?tests). Each `ref` is a number of R: it, not the number of the app, must be in the reports.
// Catches: a GLMM regression whose coefficients, heterogeneity, fit indices, moderator tests or fitted values are missing from a report.
// run-export-tests.mjs tests its texts.

export default {
  name: 'GLMM meta-regression — two categorical moderators (PLO)',

  rawData: [
    { label: 'Study 1', x: 32, n: 293, mods: { group: "a", region: "east" } },
    { label: 'Study 2', x: 124, n: 349, mods: { group: "a", region: "east" } },
    { label: 'Study 3', x: 26, n: 49, mods: { group: "", region: "east" } },
    { label: 'Study 4', x: 41, n: 94, mods: { group: "b", region: "West" } },
    { label: 'Study 5', x: 22, n: 88, mods: { group: "c", region: "" } },
    { label: 'Study 6', x: 14, n: 57, mods: { group: "c", region: "north" } },
    { label: 'Study 7', x: 102, n: 333, mods: { group: "a", region: "north" } },
    { label: 'Study 8', x: 113, n: 304, mods: { group: "", region: "" } },
    { label: 'Study 9', x: 31, n: 49, mods: { group: "b", region: "north" } },
    { label: 'Study 10', x: 25, n: 134, mods: { group: "a", region: "West" } },
    { label: 'Study 11', x: 166, n: 373, mods: { group: "b", region: "east" } },
    { label: 'Study 12', x: 11, n: 55, mods: { group: "c", region: "West" } },
  ],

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
    { section: 'regression', path: 'reg.beta.0', ref: -1.4056226720853, label: 'β, intercept' },
    { section: 'regression', path: 'reg.se.0', ref: 0.31548307979472, label: 'SE, intercept' },
    { section: 'regression', path: 'reg.beta.1', ref: 1.1917015724748, label: 'β, group:b' },
    { section: 'regression', path: 'reg.se.1', ref: 0.31245661985909, label: 'SE, group:b' },
    { section: 'regression', path: 'reg.beta.2', ref: -0.17116723652984, label: 'β, group:c' },
    { section: 'regression', path: 'reg.se.2', ref: 0.42564287702514, label: 'SE, group:c' },
    { section: 'regression', path: 'reg.beta.3', ref: 0.064471469267554, label: 'β, region:east' },
    { section: 'regression', path: 'reg.se.3', ref: 0.35658083760106, label: 'SE, region:east' },
    { section: 'regression', path: 'reg.beta.4', ref: 0.59656183881514, label: 'β, region:north' },
    { section: 'regression', path: 'reg.se.4', ref: 0.35761346033048, label: 'SE, region:north' },
    { section: 'regression', path: 'reg.tau2', ref: 0.12930998838032, label: 'τ²' },
    { section: 'regression', path: 'reg.I2', ref: 78.691518399483, label: 'I²', pct: true },
    { section: 'regression', path: 'reg.R2', ref: 74.524049928403, label: 'R², %', pct: true },
    { section: 'regression', path: 'reg.QE', ref: 58.330177683435, label: 'QE (likelihood ratio)' },
    { section: 'regression', path: 'reg.QM', ref: 19.860312834487, label: 'QM' },
    { section: 'regression', path: 'reg.LL', ref: -34.106031104832, label: 'log-likelihood' },
    { section: 'regression', path: 'reg.AIC', ref: 80.212062209665, label: 'AIC', d: 2 },
    { section: 'regression', path: 'reg.BIC', ref: 81.395409673682, label: 'BIC', d: 2 },
    { section: 'regression', path: 'reg.modTests.0.QM', ref: 17.644793175608, label: 'Wald, group' },
    { section: 'regression', path: 'reg.modTests.0.lrt', ref: 10.491373133708, label: 'LRT, group' },
    { section: 'regression', path: 'reg.modTests.1.QM', ref: 3.3975681280846, label: 'Wald, region' },
    { section: 'regression', path: 'reg.modTests.1.lrt', ref: 2.9912611486018, label: 'LRT, region' },
    { section: 'regression', path: 'reg.fitted.0', ref: -1.341151202817746, label: 'fitted value of study 1' },
  ],
};
