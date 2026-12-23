// Export-parity fixture: p-curve and p-uniform.
// Made-up studies with significant results in both directions, the same as generate.R blocks
// PCURVE-MIXED and PUNIFORM-MIXED. Type GENERIC, so estimates appear untransformed.
// Catches: a half-curve or fixed-effect value missing from an export.

const yi = [.45, .52, .30, .61, .38, .70, -.55, -.48, .12, .05];
const se = [.15, .20, .14, .22, .12, .25, .20, .19, .10, .20];

const fixture = {
  name: 'P-curve and p-uniform — mixed directions (GENERIC)',

  rawData: yi.map((y, i) => ({ label: `Study ${i + 1}`, yi: y, vi: se[i] ** 2 })),

  type: 'GENERIC',

  opts: {
    method: 'REML', ciMethod: 'normal', alpha: 0.05,
    useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
    isMHorPeto: false, hasClusters: false,
    rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
    modSpec: [], scaleModSpec: [], interactionSpec: [],
    cumulativeOrder: 'input',
    selModeVal: 'mle', selPreset: 'b5', selWeightFn: 'vevea-hedges', selSides: 2,
    selCuts: [0.025, 0.10, 0.25, 0.50, 1.0],
    bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
    fsnTrivial: 0.1, fsnDirection: 'auto',
  },

  reportSettings: { ciLevel: '95' },

  expected: [
    { section: 'pCurve',   path: 'pcurve.rightSkewZ',     label: 'right-skew Z, full' },
    { section: 'pCurve',   path: 'pcurve.rightSkewHalfZ', label: 'right-skew Z, half' },
    { section: 'pCurve',   path: 'pcurve.flatnessZ',      label: 'flatness Z, full' },
    { section: 'pCurve',   path: 'pcurve.flatnessHalfZ',  label: 'flatness Z, half' },
    { section: 'pUniform', path: 'puniform.estimate',     label: 'p-uniform estimate' },
    { section: 'pUniform', path: 'puniform.ciLow',        label: 'p-uniform CI lower' },
    { section: 'pUniform', path: 'puniform.fe',           label: 'fixed-effect estimate' },
    { section: 'pUniform', path: 'puniform.Z_sig',        label: 'p-uniform test of no effect' },
    { section: 'pUniform', path: 'puniform.Z_bias',       label: 'p-uniform bias test' },
  ],
};

export default fixture;

// The same studies at 90%: every interval in the p-uniform table must follow the chosen level.
export const puniform90 = {
  ...fixture,
  name: 'P-uniform — 90% intervals',
  opts: { ...fixture.opts, alpha: 0.10 },
  reportSettings: { ciLevel: '90' },
  expected: [
    { section: 'pUniform', path: 'puniform.ciLow',  label: 'p-uniform CI lower' },
    { section: 'pUniform', path: 'puniform.ciHigh', label: 'p-uniform CI upper' },
    { section: 'pUniform', path: 'puniform.feLow',  label: 'fixed-effect CI lower' },
    { section: 'pUniform', path: 'puniform.feHigh', label: 'fixed-effect CI upper' },
    { section: 'pUniform', path: 'm.ciLow',         label: 'random-effects CI lower' },
  ],
};
