// Export-parity fixture: cluster-robust SEs (CR2 with Satterthwaite df) of the pooled effect, a meta-regression, the tests for bias and RVE.
// Dataset: that of fixture_bcg_regression.mjs, in 5 clusters (trial 1 to 5 in clusters 1 to 5, trial 6 in cluster 1, and so on).
// The numbers in `ref` and `says` are from R, metafor with clubSandwich, and robumeta:
//   ctl <- list(threshold = 1e-12, maxiter = 1000); cl <- (0:12) %% 5
//   robust(rma(yi, vi, control = ctl), cluster = cl, clubSandwich = TRUE)
//   robust(rma(yi, vi, mods = ~ year + ablat, control = ctl), cluster = cl, clubSandwich = TRUE)
//   robust(rma(yi, vi, mods = ~ sqrt(vi), method = "FE"), cluster = cl, clubSandwich = TRUE)       (Egger's test and FAT: the slope; PET: the intercept)
//   robu(yi ~ 1, studynum = cl, var.eff.size = vi, rho = 0.8, small = TRUE)
//   m <- rma(yi, vi, mods = ~ year + ablat, control = ctl)          (the robust tests of all moderators and of each one)
//   Wald_test(m, constraints = constrain_zero(2:3), vcov = "CR2", cluster = cl, test = "HTZ"), and with constrain_zero(2) and (3)
// Catches: a column of robust results that is missing, a robust test that is missing, and an export that names another correction than the one used.
import bcg from "./fixture_bcg_regression.mjs";

const FEW = "There are too few clusters, or a few of them decide the result.";

export default {
  ...bcg,
  name: 'Cluster-robust SEs — BCG year + ablat in 5 clusters (CR2)',
  rawData: bcg.rawData.map((d, i) => ({ ...d, cluster: String(i % 5 + 1) })),
  opts: { ...bcg.opts, hasClusters: true, clusterCorrection: 'CR2' },
  expected: [
    { section: 'summary', path: 'm.robustSE', label: 'Robust SE of the pooled effect', ref: 0.149260 },
    { section: 'summary', path: 'm.robustDf', label: 'Df of the pooled effect', ref: 3.866047, d: 1 },
    { section: 'regression', path: 'reg.robustSE.0', label: 'Robust SE of the intercept', ref: 38.942596 },
    { section: 'regression', path: 'reg.robustSE.1', label: 'Robust SE of year',   ref: 0.019665 },
    { section: 'regression', path: 'reg.robustSE.2', label: 'Robust SE of ablat',  ref: 0.011545 },
    { section: 'regression', path: 'reg.robustZ.2',  label: 'Robust t of ablat',   ref: -2.426327 },
    { section: 'regression', path: 'reg.robustDf.0', label: 'Df of the intercept', ref: 2.148226, d: 1 },
    { section: 'regression', path: 'reg.robustDf.1', label: 'Df of year',          ref: 2.158142, d: 1 },
    { section: 'regression', path: 'reg.robustDf.2', label: 'Df of ablat',         ref: 1.974920, d: 1 },
    { section: 'regression', path: 'reg.robustQM.F',   label: 'Robust QM',     ref: 4.549144 },
    { section: 'regression', path: 'reg.robustQM.df2', label: 'Df of robust QM', ref: 1.653961, d: 1 },
    { section: 'regression', path: 'reg.modTests.0.robust.F',   label: 'Robust F of year',   ref: 0.009409 },
    { section: 'regression', path: 'reg.modTests.1.robust.F',   label: 'Robust F of ablat',  ref: 5.887065 },
    { section: 'regression', path: 'reg.modTests.1.robust.df2', label: 'Robust df of ablat', ref: 1.974920, d: 1 },
    { section: 'rve', path: 'rveResult.est', label: 'RVE estimate', ref: -0.7633784 },
    { section: 'rve', path: 'rveResult.se',  label: 'RVE SE',       ref: 0.08934267 },
    { section: 'rve', path: 'rveResult.df',  label: 'RVE df',       ref: 3.852875, d: 1 },
  ],
  says: [
    { section: 'summary', text: '[-1.135, -0.294]' },
    { section: 'summary', text: '(3.9)\u202f=\u202f-4.787, ' },
    { section: 'summary', text: 'SE, CR2 with Satterthwaite df.' },
    { section: 'regression', text: 'Rob. df' },
    { section: 'regression', text: '(2, 1.7) = 4.549, ' },
    { section: 'regression', text: '= .213.' },                                        // its p, as it is written: .212660
    { section: 'regression', text: '.138' },                                          // of ablat: .137628
    { section: 'regression', text: 'HTZ test with the cluster-robust SEs' },
    { section: 'regression', text: 'The ordinary QM, the ordinary tests and the LRT ignore the clusters.' },
    { section: 'regression', text: 'Rob. df = denominator df of Rob. F.' },
    { section: 'regression', text: 'Cluster-robust SEs: CR2 with Satterthwaite df; C = 5 clusters.' },
    { section: 'regression', text: `The cluster-robust tests of intercept, year and ablat have fewer than 4 df: their p-values and confidence intervals cannot be trusted. ${FEW}` },
    { section: 'pubBias', text: '(2.8) = -1.986' },
    { section: 'pubBias', text: '(1.6) = -0.520' },
    { section: 'rve', text: 'robust SE: CR2 with Satterthwaite df.' },
    { section: 'rve', text: `The cluster-robust test of the RVE estimate has fewer than 4 df: its p-value and confidence interval cannot be trusted. ${FEW}` },
  ],
};
