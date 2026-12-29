// Export-parity fixture: means and SDs from medians, SEs and CIs. The table of what the studies report, the note that names the studies with
// estimated values, and the pooled result without them.
// Data and expected numbers: js/tests/crosscheck_convert.json, `pooled`, MD (scripts/crosscheck_convert.R): the means and SDs are those of metafor's
// conv.fivenum() and of the raw data, the pooled results those of rma(). `skew`: the attributes "tval", "crit" and "sig" of conv.fivenum().
// Study 10 reports only the width of the IQR beside the median: `width_example` of the same file, which also has the pooled results with it.
// `converted` is what collectStudies() in ui-table.js adds to a study.

export default {
  name: 'Means and SDs from medians, SEs and CIs — MD, REML',

  rawData: [
    { label: 'Study 1', n1: 61, m1: 41.3201160557325, sd1: 8.15467270407116, n2: 68, m2: 38.7983861122081, sd2: 7.4865987142172,
      converted: [{ key: '1', name: 'group 1', values: { se: 1.04409884990322 }, meanFrom: 'reported', sdFrom: 'se', dist: 'normal', skew: null },
        { key: '2', name: 'group 2', values: { lo: 36.986243162975, hi: 40.6105290614412, level: 95 }, meanFrom: 'ci', sdFrom: 'ci', dist: 'normal', skew: null }] },
    { label: 'Study 2', n1: 41, m1: 40.1283853162728, sd1: 6.70254657727798, n2: 33, m2: 40.3742165112033, sd2: 7.22363900451435,
      converted: [{ key: '1', name: 'group 1', values: { q1: 35.6897277820401, med: 40.3149671927477, q3: 44.4142625033886 }, meanFrom: 'quantiles', sdFrom: 'quantiles', dist: 'normal', skew: { t: 0.06028334082, crit: 0.410291165, significant: false } }] },
    { label: 'Study 3', n1: 86, m1: 39.3177358677421, sd1: 8.47806475118299, n2: 30, m2: 41.0076272729904, sd2: 8.15644610713632 },
    { label: 'Study 4', n1: 60, m1: 25.5388236082623, sd1: 17.6080217836691, n2: 38, m2: 39.4849061956428, sd2: 6.50007406997322,
      converted: [{ key: '1', name: 'group 1', values: { q1: 13.4653890637528, med: 21.2799796053944, q3: 31.8209983273729 }, meanFrom: 'quantiles', sdFrom: 'quantiles', dist: 'lognormal', skew: { t: 0.06428389823, crit: 0.3404468622, significant: false } },
        { key: '2', name: 'group 2', values: { se: 1.05445125308628 }, meanFrom: 'reported', sdFrom: 'se', dist: 'normal', skew: null }] },
    { label: 'Study 5', n1: 52, m1: 39.0587499012243, sd1: 8.00450546619594, n2: 58, m2: 38.2293333067771, sd2: 8.74315360442122,
      converted: [{ key: '1', name: 'group 1', values: { lo: 36.0886308247449, hi: 42.0288689777037, level: 99 }, meanFrom: 'ci', sdFrom: 'ci', dist: 'normal', skew: null }] },
    { label: 'Study 6', n1: 79, m1: 41.1484948465065, sd1: 8.43277702538558, n2: 65, m2: 25.3730476297587, sd2: 18.7645311986844,
      converted: [{ key: '2', name: 'group 2', values: { q1: 14.27730340059, med: 22.3008596265701, q3: 39.0274980145577 }, meanFrom: 'quantiles', sdFrom: 'quantiles', dist: 'normal', skew: { t: 0.3516369183, crit: 0.3272719283, significant: true } }] },
    { label: 'Study 7', n1: 44, m1: 39.3667670353655, sd1: 7.54754206176332, n2: 51, m2: 39.7158571785387, sd2: 7.3662619428494,
      converted: [{ key: '2', name: 'group 2', values: { se: 1.03148298923055 }, meanFrom: 'reported', sdFrom: 'se', dist: 'normal', skew: null }] },
    { label: 'Study 8', n1: 84, m1: 38.4184019594322, sd1: 8.79947804240614, n2: 67, m2: 41.6395778424041, sd2: 8.76275958730647,
      converted: [{ key: '1', name: 'group 1', values: { min: 12.2477836553514, q1: 32.888073324082, med: 38.4819724084516, q3: 43.7893635567958, max: 65.4699939329742 }, meanFrom: 'quantiles', sdFrom: 'reported', dist: 'normal', skew: { t: 0.02628202074, crit: 0.327259348, significant: false } },
        { key: '2', name: 'group 2', values: { lo: 39.8536250740637, hi: 43.4255306107446, level: 90 }, meanFrom: 'ci', sdFrom: 'ci', dist: 'normal', skew: null }] },
    { label: 'Study 9', n1: 60, m1: 40.0220490696968, sd1: 7.11213258497249, n2: 51, m2: 40.3481695362229, sd2: 7.89976129053384,
      converted: [{ key: '1', name: 'group 1', values: { lo: 38.4876976222803, hi: 41.5564005171133, level: 90 }, meanFrom: 'ci', sdFrom: 'ci', dist: 'normal', skew: null },
        { key: '2', name: 'group 2', values: { se: 1.10618784037099 }, meanFrom: 'reported', sdFrom: 'se', dist: 'normal', skew: null }] },
    { label: 'Study 10', n1: 40, m1: 12, sd1: 3.84464950739711, n2: 38, m2: 14, sd2: 4,
      converted: [{ key: '1', name: 'group 1', values: { med: 12, iqr: 5 }, meanFrom: 'median', sdFrom: 'quantiles', dist: 'normal', skew: null }] },
  ],

  type: 'MD',

  opts: {
    method: 'REML', ciMethod: 'normal', alpha: 0.05,
    useTF: false, tfEstimator: 'L0', useTFAdjusted: false,
    isMHorPeto: false, hasClusters: false,
    rveRho: 0.8, rveMode: 'corr', threeLevelMethod: 'REML',
    modSpec: [], scaleModSpec: [], interactionSpec: [],
    cumulativeOrder: 'input',
    selModeVal: 'sensitivity', selPreset: 'moderate1', selWeightFn: 'stepfun', selSides: 1,
    selCuts: [0.025, 0.05, 1.0],
    bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5,
    fsnTrivial: 0.1,
  },

  reportSettings: { ciLevel: '95' },

  expected: [
    { section: 'summary', path: 'm.RE', label: 'RE, all studies', ref: -0.289338589069544 },
    { section: 'summary', path: 'withoutEstimated.m.RE', label: 'RE without estimated values', ref: 0.345789934217161 },
    { section: 'summary', path: 'withoutEstimated.m.seRE', label: 'its SE', ref: 0.725597256691391 },
    { section: 'summary', path: 'withoutEstimated.m.ciLow', label: 'its lower limit', ref: -1.07635455617903 },
    { section: 'summary', path: 'withoutEstimated.m.ciHigh', label: 'its upper limit', ref: 1.76793442461335 },
    { section: 'summary', path: 'withoutEstimated.m.tau2', label: 'its τ²', ref: 0.299941803841262 },
    { section: 'conversion', path: 'studies.1.m1', label: 'an estimated mean', ref: 40.1283853162728 },
    { section: 'conversion', path: 'studies.1.sd1', label: 'an estimated SD', ref: 6.70254657727798 },
    { section: 'conversion', path: 'studies.3.sd1', label: 'an SD of log-normal data', ref: 17.6080217836691 },
    { section: 'conversion', path: 'studies.8.sd1', label: 'an SD from a CI', ref: 7.11213258497249 },
    { section: 'conversion', path: 'studies.9.sd1', label: 'an SD from the width of the IQR', ref: 3.84464950739711 },
  ],
  says: [
    { section: 'summary', text: 'k = 5 of 10' },
    { section: 'summary', text: 'Means or SDs estimated from the median, quartiles or range: Study 2, Study 4, Study 6, Study 8 and Study 10. The variances of these studies do not include the uncertainty of the estimates, so they are usually too small.' },
    { section: 'summary', text: 'Median taken as the mean, which assumes symmetric data, and skewness could not be tested: Study 10 (group 1).' },
    { section: 'summary', text: 'Estimated although the skewness test is significant, so the result can be far off: Study 6.' },
    { section: 'summary', text: 'Means or SDs calculated from the SE or CI, which is exact: Study 1, Study 4, Study 5, Study 7, Study 8 and Study 9.' },
    { section: 'conversion', text: 'q1 35.6897277820401, median 40.3149671927477, q3 44.4142625033886' },
    { section: 'conversion', text: '[36.0886308247449, 42.0288689777037]' },
    { section: 'conversion', text: 'Mean reported; SD calculated from the SE' },
    { section: 'conversion', text: 'Mean and SD estimated from the median, quartiles or range, assuming log-normal data' },
    { section: 'conversion', text: 'significant for Study 6 (group 2; value 0.352, critical value 0.327), estimated anyway; not significant for the others' },
    { section: 'conversion', text: 'median 12 (IQR 5)' },
    { section: 'conversion', text: 'Median taken as the mean, assuming symmetric data; SD estimated from the median, quartiles or range' },
    { section: 'conversion', text: 'Wan et al. (2014) for the SD from the quartiles, the range or the width of the IQR' },
  ],
};
