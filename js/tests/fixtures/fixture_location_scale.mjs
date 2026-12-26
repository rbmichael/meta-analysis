// Export-parity fixture: location-scale model, year for the mean and ablat for τ². The τ² estimator is DL, so the model must use REML, and both reports must say so.
// Dataset: Colditz et al. (1994) BCG vaccine, 13 studies, log odds ratios of escalc().
// Each `ref` is a number of R (metafor 5.2-1): it, not the number of the app, must be in the reports:
//   d <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg)
//   r <- rma(yi, vi, mods = ~ I(year - 1966), scale = ~ I((ablat - 33) / 10), data = d, method = "REML", test = "t"); r0: the same with scale = ~ 1
//   The coefficients and SEs are those of year and ablat themselves, calculated from r$beta, r$vb, r$alpha and r$va. With scale = ~ ablat, metafor's numerical SE of the
//   scale intercept is 6.4563 instead of 6.4567; optim() with numDeriv::hessian() gives 6.4567 too
//   LR test: 2 * (logLik(r) - logLik(r0)); fitted value: r$X %*% r$beta
// Catches: a coefficient, test, fit index, fitted value or study-specific τ² of this model that is missing from a report, or that comes from ML.

const fixture = {
  name: 'Location-scale model: BCG, year and ablat (DL chosen, so REML; t-distribution)',

  rawData: [
    { label: 'Study 1',  yi: -0.93869414087,   vi: 0.357124952254,   mods: { year: 1948, ablat: 44 } },
    { label: 'Study 2',  yi: -1.66619072903,   vi: 0.208132393657,   mods: { year: 1949, ablat: 55 } },
    { label: 'Study 3',  yi: -1.38629436112,   vi: 0.43341307815,    mods: { year: 1960, ablat: 42 } },
    { label: 'Study 4',  yi: -1.45644354931,   vi: 0.0203144129732,  mods: { year: 1977, ablat: 52 } },
    { label: 'Study 5',  yi: -0.219141085675,  vi: 0.0519517773171,  mods: { year: 1973, ablat: 13 } },
    { label: 'Study 6',  yi: -0.958122040776,  vi: 0.00990526551534, mods: { year: 1953, ablat: 44 } },
    { label: 'Study 7',  yi: -1.63377583823,   vi: 0.227009675223,   mods: { year: 1973, ablat: 19 } },
    { label: 'Study 8',  yi: 0.0120206014527,  vi: 0.00400696201215, mods: { year: 1980, ablat: 13 } },
    { label: 'Study 9',  yi: -0.471746035839,  vi: 0.0569771239878,  mods: { year: 1968, ablat: 27 } },
    { label: 'Study 10', yi: -1.40121013928,   vi: 0.0754217263149,  mods: { year: 1961, ablat: 42 } },
    { label: 'Study 11', yi: -0.340849646366,  vi: 0.0125251338202,  mods: { year: 1974, ablat: 18 } },
    { label: 'Study 12', yi: 0.446634682274,   vi: 0.534162172475,   mods: { year: 1969, ablat: 33 } },
    { label: 'Study 13', yi: -0.0173418739291, vi: 0.0716351172957,  mods: { year: 1976, ablat: 33 } },
  ],

  type: 'GENERIC',

  opts: {
    method: 'DL', ciMethod: 't', alpha: 0.05,
    useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
    isMHorPeto: false, hasClusters: false,
    rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
    modSpec: [{ key: 'year', type: 'continuous' }],
    scaleModSpec: [{ key: 'ablat', type: 'continuous' }], interactionSpec: [],
    cumulativeOrder: 'input',
    selModeVal: 'mle', selPreset: 'b5', selWeightFn: 'vevea-hedges', selSides: 2,
    selCuts: [0.025, 0.05, 1.0],
    bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
    fsnTrivial: 0.1,
  },

  reportSettings: { ciLevel: '95' },

  says: [{ section: 'locationScale', text: 'This model can be estimated only with REML or ML. It uses REML, not DL.' }, { section: 'locationScale', text: 'k = 13  ·  REML  ·  ' }],

  expected: [
    { section: 'locationScale', path: 'ls.beta.0', ref: -91.8042235454, label: 'β, intercept' },
    { section: 'locationScale', path: 'ls.se_beta.0', ref: 17.9046478383, label: 'SE, intercept' },
    { section: 'locationScale', path: 'ls.beta.1', ref: 0.0463615952, label: 'β, year' },
    { section: 'locationScale', path: 'ls.se_beta.1', ref: 0.0090579299, label: 'SE, year' },
    { section: 'locationScale', path: 'ls.zval_beta.1', ref: 5.1183433526, label: 't, year' },
    { section: 'locationScale', path: 'ls.ci_beta.1.0', ref: 0.0264252259, label: 'lower limit, year' },
    { section: 'locationScale', path: 'ls.gamma.0', ref: -11.2586358184, label: 'γ, intercept' },
    { section: 'locationScale', path: 'ls.se_gamma.0', ref: 6.4566667089, label: 'SE of γ, intercept' },
    { section: 'locationScale', path: 'ls.gamma.1', ref: 0.2134088352, label: 'γ, ablat' },
    { section: 'locationScale', path: 'ls.se_gamma.1', ref: 0.1331071858, label: 'SE of γ, ablat' },
    { section: 'locationScale', path: 'ls.zval_gamma.1', ref: 1.6032856074, label: 't, ablat' },
    { section: 'locationScale', path: 'ls.ci_gamma.1.1', ref: 0.5063757757, label: 'upper limit, ablat' },
    { section: 'locationScale', path: 'ls.QE', ref: 96.0185788080, label: 'QE' },
    { section: 'locationScale', path: 'ls.QM_loc', ref: 26.1974386749, label: 'test of the location moderators' },
    { section: 'locationScale', path: 'ls.QM_scale', ref: 2.5705247389, label: 'test of the scale moderators' },
    { section: 'locationScale', path: 'ls.LRchi2', ref: 4.5038037270, label: 'LR test of the scale moderators' },
    { section: 'locationScale', path: 'ls.LL', ref: -8.2500650347, label: 'log-likelihood' },
    { section: 'locationScale', path: 'ls.AIC', ref: 24.5001300693, label: 'AIC', d: 2 },
    { section: 'locationScale', path: 'ls.BIC', ref: 26.0917111605, label: 'BIC', d: 2 },
    { section: 'locationScale', path: 'ls.I2', label: 'I²', pct: true },
    { section: 'locationScale', path: 'ls.tau2_i.1', ref: 1.6142171706, label: 'τ² of study 2, the largest' },
    { section: 'locationScale', path: 'ls.tau2_i.3', ref: 0.8509717132, label: 'τ² of study 4' },
    { section: 'locationScale', path: 'ls.fitted.0', ref: -1.4918361347, label: 'fitted value of study 1' },
  ],
};
export default fixture;

// The tests per moderator: year and the way of allocation for the mean, ablat and year for τ². Study 3 has no year; without it, "site" has only one category.
//   d <- escalc("OR", ...)[-3, ]
//   r <- rma(yi, vi, mods = ~ I(year - 1966) + alloc, scale = ~ I((ablat - 33) / 10) + I((year - 1966) / 10), data = d, method = "REML", test = "t",
//            control = list(optimizer = "BFGS", reltol = 1e-14, maxit = 1e5)); anova(r, btt = 2); anova(r, btt = 3:4); anova(r, att = 2); anova(r, att = 3)
// A Wald test does not depend on the origin and unit of a moderator.
// Catches: a test per moderator that is missing from a report, a moderator without a test and without the reason, and studies left out without a word.
const ALLOC = ['random', 'random', 'random', 'random', 'alternate', 'alternate', 'random', 'random', 'random', 'systematic', 'systematic', 'systematic', 'systematic'];
export const perModerator = {
  ...fixture,
  name: 'Location-scale model, tests per moderator: BCG without study 3 (t-distribution)',
  rawData: fixture.rawData.map((s, i) => ({ ...s, mods: { ...s.mods, year: i === 2 ? NaN : s.mods.year, alloc: ALLOC[i], site: i === 2 ? 'b' : 'a' } })),
  opts: {
    ...fixture.opts, method: 'REML',
    modSpec: [{ key: 'year', type: 'continuous' }, { key: 'alloc', type: 'categorical' }],
    scaleModSpec: [{ key: 'ablat', type: 'continuous' }, { key: 'year', type: 'continuous' }, { key: 'site', type: 'categorical' }],
  },
  says: [
    { section: 'locationScale', text: 'k = 12  ·  REML  ·  ' },
    { section: 'locationScale', text: '1 study left out of the location-scale model, because it has no usable value for a moderator.' },
    { section: 'locationScale', text: 'no test: only one category in the studies used' },
    // p of the four tests
    ...['.007', '.510', '.476', '.367'].map(text => ({ section: 'locationScale', text })),
  ],
  expected: [
    { section: 'locationScale', path: 'ls.locModTests.0.QM', ref: 13.245958887, label: 'F, year for the mean' },
    { section: 'locationScale', path: 'ls.locModTests.1.QM', ref: 0.733984750996, label: 'F, allocation for the mean' },
    { section: 'locationScale', path: 'ls.scaleModTests.0.QM', ref: 0.553720089864, label: 'F, ablat for τ²' },
    { section: 'locationScale', path: 'ls.scaleModTests.1.QM', ref: 0.903939874682, label: 'F, year for τ²' },
  ],
};
