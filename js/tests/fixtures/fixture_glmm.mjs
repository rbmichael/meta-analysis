// Export-parity fixture: generalized linear mixed model (OR, hypergeometric-normal), with subgroups.
// Dataset: Nielweise et al. 2007, 18 studies (metadat dat.nielweise2007), of which one without events is left out of the pooled result.
// Catches: a GLMM result missing from the summary, study or subgroup table of a report. run-export-tests.mjs compares with R.

export default {
  name: 'GLMM — Nielweise 2007 (OR)',

  rawData: [
    { label: 'Study 1', a: 0, b: 116, c: 3, d: 114, group: 'before 1999' },
    { label: 'Study 2', a: 1, b: 43, c: 3, d: 32, group: 'before 1999' },
    { label: 'Study 3', a: 2, b: 206, c: 9, d: 186, group: 'before 1999' },
    { label: 'Study 4', a: 0, b: 130, c: 7, d: 129, group: 'before 1999' },
    { label: 'Study 5', a: 5, b: 146, c: 6, d: 151, group: 'before 1999' },
    { label: 'Study 6', a: 1, b: 97, c: 4, d: 135, group: '1999 and later' },
    { label: 'Study 7', a: 1, b: 173, c: 3, d: 174, group: '1999 and later' },
    { label: 'Study 8', a: 1, b: 73, c: 2, d: 37, group: '1999 and later' },
    { label: 'Study 9', a: 1, b: 96, c: 19, d: 84, group: '1999 and later' },
    { label: 'Study 10', a: 1, b: 112, c: 2, d: 120, group: '1999 and later' },
    { label: 'Study 11', a: 0, b: 66, c: 7, d: 57, group: '1999 and later' },
    { label: 'Study 12', a: 0, b: 70, c: 1, d: 57, group: '1999 and later' },
    { label: 'Study 13', a: 3, b: 185, c: 5, d: 170, group: '1999 and later' },
    { label: 'Study 14', a: 6, b: 181, c: 11, d: 169, group: '1999 and later' },
    { label: 'Study 15', a: 0, b: 118, c: 0, d: 105, group: '1999 and later' },
    { label: 'Study 16', a: 0, b: 252, c: 1, d: 261, group: '1999 and later' },
    { label: 'Study 17', a: 1, b: 344, c: 3, d: 359, group: '1999 and later' },
    { label: 'Study 18', a: 4, b: 60, c: 1, d: 68, group: '1999 and later' },
  ],

  type: 'OR',

  opts: {
    method: 'GLMM', ciMethod: 'normal', alpha: 0.05,
    useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
    isMHorPeto: false, hasClusters: false,
    rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
    modSpec: [], scaleModSpec: [], interactionSpec: [],
    cumulativeOrder: 'input',
    selModeVal: 'mle', selPreset: 'b5', selWeightFn: 'vevea-hedges', selSides: 2,
    selCuts: [0.025, 0.05, 1.0],
    bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
    fsnTrivial: 0.1, fsnDirection: 'auto',
  },

  reportSettings: { ciLevel: '95' },

  expected: [
    { section: 'summary', path: 'm.df', label: 'df, from the 17 studies used', d: 0 },
    { section: 'summary', path: 'm.seFE' },
    { section: 'summary', path: 'm.seRE' },
    { section: 'summary', path: 'm.tau2' },
    { section: 'summary', path: 'm.tauCI.1', label: 'τ², upper limit' },
    { section: 'summary', path: 'm.I2', pct: true },
    { section: 'summary', path: 'm.H2CI.1',  label: 'H², upper limit' },
    { section: 'summary', path: 'm.Q',    label: 'Q (likelihood ratio)' },
    { section: 'summary', path: 'm.stat', label: 'z' },
    { section: 'studyTable', path: 'm.seRE', label: 'SE in the pooled row' },
    { section: 'subgroup', path: 'subgroup.groups.before 1999.se',       label: 'SE, before 1999' },
    { section: 'subgroup', path: 'subgroup.groups.1999 and later.tau2',  label: 'τ², 1999 and later' },
    { section: 'subgroup', path: 'subgroup.Qbetween', label: 'Q between' },
    { section: 'influence', path: 'influence.0.RE_loo', label: 'influence, inverse variance with ML' },
  ],
};
