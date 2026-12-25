// Export-parity fixture: multivariate MA with the unstructured (UN) between-study covariance.
// Dataset: the app's Multivariate example (Berkey et al. 1998; 5 trials × 2 outcomes).
// Catches: the between-study covariance or correlation matrix missing from the HTML or Word export.
// That the real report builders include them is tested in js/tests/harness/run-export-tests.mjs.

export default {
  name: 'Multivariate MA — Berkey98 (UN, REML, rho=0.5)',
  mode: 'mv',

  rawData: [
    { yi: -0.30, vi: 0.0075, study_id: 'Pihlstrom', outcome_id: 'AL' },
    { yi: -0.60, vi: 0.0057, study_id: 'Pihlstrom', outcome_id: 'PD' },
    { yi:  0.10, vi: 0.0058, study_id: 'Zinney',    outcome_id: 'AL' },
    { yi: -0.15, vi: 0.0048, study_id: 'Zinney',    outcome_id: 'PD' },
    { yi:  0.40, vi: 0.0147, study_id: 'Morrison',  outcome_id: 'AL' },
    { yi: -0.32, vi: 0.0091, study_id: 'Morrison',  outcome_id: 'PD' },
    { yi:  0.32, vi: 0.0141, study_id: 'Knowles',   outcome_id: 'AL' },
    { yi: -0.39, vi: 0.0069, study_id: 'Knowles',   outcome_id: 'PD' },
    { yi: -0.29, vi: 0.0091, study_id: 'Ramfjord',  outcome_id: 'AL' },
    { yi: -0.88, vi: 0.0062, study_id: 'Ramfjord',  outcome_id: 'PD' },
  ],

  mvOpts: { struct: 'UN', method: 'REML', rho: 0.5 },

  expected: [
    { section: 'mvPooled',        path: 'beta.0',     label: 'AL pooled beta',             d: 3 },
    { section: 'mvHeterogeneity', path: 'tau2.1',     label: 'PD tau2',                    d: 3 },
    { section: 'mvCovariance',    path: 'Psi.0.0',    label: 'covariance matrix, AL',      d: 3 },
    { section: 'mvCovariance',    path: 'Psi.0.1',    label: 'covariance matrix, AL–PD',   d: 3 },
    { section: 'mvCovariance',    path: 'Psi.1.1',    label: 'covariance matrix, PD',      d: 3 },
    { section: 'mvCorrelation',   path: 'corPsi.0.1', label: 'correlation matrix, AL–PD',  d: 3 },
    { section: 'mvTests',         path: 'QE',         label: 'QE residual',                d: 3 },
  ],
};
