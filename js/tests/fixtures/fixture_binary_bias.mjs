// Export-parity fixture: regression tests for bias in 2×2 tables (Harbord, Peters, Deeks, both Rücker tests).
// Dataset: BCG 13 studies (Colditz et al. 1994), as in PUB_BIAS_BENCHMARKS.
// Catches: one of these rows removed from pubBiasData → formatted value absent.

export default {
  name: 'Bias tests for 2×2 tables — BCG (OR)',

  rawData: [
    { label: "Aronson 1948",            a:   4, b:   119, c:  11, d:   128 },
    { label: "Ferguson & Simes 1949",   a:   6, b:   300, c:  29, d:   274 },
    { label: "Rosenthal 1960",          a:   3, b:   228, c:  11, d:   209 },
    { label: "Hart & Sutherland 1977",  a:  62, b: 13536, c: 248, d: 12619 },
    { label: "Frimodt-Moller 1973",     a:  33, b:  5036, c:  47, d:  5761 },
    { label: "Stein & Aronson 1953",    a: 180, b:  1361, c: 372, d:  1079 },
    { label: "Vandiviere 1973",         a:   8, b:  2537, c:  10, d:   619 },
    { label: "TPT Madras 1980",         a: 505, b: 87886, c: 499, d: 87892 },
    { label: "Coetzee & Berjak 1968",   a:  29, b:  7470, c:  45, d:  7232 },
    { label: "Rosenthal 1961",          a:  17, b:  1699, c:  65, d:  1600 },
    { label: "Comstock 1974",           a: 186, b: 50448, c: 141, d: 27197 },
    { label: "Comstock & Webster 1969", a:   5, b:  2493, c:   3, d:  2338 },
    { label: "Comstock 1976",           a:  27, b: 16886, c:  29, d: 17825 }
  ],

  type: 'OR',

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
    { section: 'pubBias', path: 'harbord.intercept', label: 'Harbord' },
    { section: 'pubBias', path: 'peters.slope',      label: 'Peters' },
    { section: 'pubBias', path: 'deeks.slope',       label: 'Deeks' },
    { section: 'pubBias', path: 'ruecker.intercept', label: 'Rücker, AS-Egger' },
    { section: 'pubBias', path: 'rueckerTau2.slope', label: 'Rücker with τ², AS-Thompson' },
  ],
};
