# Meta-Analysis

[![Tests](https://github.com/rbmichael/meta-analysis/actions/workflows/test.yml/badge.svg)](https://github.com/rbmichael/meta-analysis/actions/workflows/test.yml)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.20470389.svg)](https://doi.org/10.5281/zenodo.20470389)

A browser-based meta-analysis tool. No installation, no server, no dependencies beyond a modern browser. All computation runs locally in JavaScript.

---

## Reproducibility

The numerical results are checked against R, mostly the package [metafor](https://github.com/wviechtb/metafor); where metafor has no such method, against other packages (such as `puniform`, `bayesmeta` and `genodds`) or R's own `lm()`. The pipeline:

1. `Rscript scripts/generate.R` — runs 156 named R/metafor blocks and writes `benchmark_reference.json`. `Rscript scripts/crosscheck.R` adds metafor results for random data and 24 published datasets, which the test suite also checks; `Rscript scripts/crosscheck_glmm.R` does the same for the GLMM, and `Rscript scripts/crosscheck_glmm_reg.R` for meta-regression with a GLMM. `Rscript scripts/crosscheck_cluster.R` does it for effects in clusters, with clubSandwich, robumeta and metafor, and `Rscript scripts/crosscheck_convert.R` for means and SDs from medians, SEs and CIs, and `Rscript scripts/crosscheck_network.R` for network meta-analysis, with netmeta and metafor, and `Rscript scripts/crosscheck_network_studies.R` for its contributions, designs, leave-one-out and rank probabilities, also with mvtnorm. The suite also checks the app against the results reported by 41 published meta-analyses ([`docs/published-results.md`](docs/published-results.md)).
2. `node scripts/diff_benchmarks.mjs` — compares every block against `js/tests/benchmarks.js` within documented tolerances. Exit 0 = all match.
3. `node scripts/run_tests.mjs` — full test suite (benchmarks, unit tests, reports, plots, and the page itself). Exit 0 required before every release.

`comparisons/` contains six R scripts (`compare.R`, `compare_mv.R`, `compare_regression.R`, `compare_robust.R`, `compare_selection.R`, `compare_influence.R`) and 70 annotated result snapshots covering all major analysis paths. Any reviewer with R + metafor can re-run them independently. See [`comparisons/scripts/README.md`](comparisons/scripts/README.md) for the coverage table and invocation reference.

Known formula divergences from metafor are listed with bounded tolerances in [`docs/benchmark-data.md`](docs/benchmark-data.md).

---

## Features

### Effect types

44 effect measures across 10 categories:

| Category | Measures |
|---|---|
| Continuous (two groups) | Mean Difference (MD), Standardized Mean Difference — Hedges' *g* (SMD), SMD heteroscedastic (SMDH), Ratio of Means, bias-corrected (ROM) |
| Continuous (paired) | Mean Difference Paired (MD_paired), Standardized Mean Change — pre-SD (SMD_paired), Standardized Mean Change — change-score SD (SMCC) |
| Continuous (single group) | One-sample SMD (SMD1), Mean raw (MN), Mean log (MNLN) |
| Variability | Coefficient of Variation Ratio (CVR), Variability Ratio (VR) — both bias-corrected |
| Binary outcomes | Odds Ratio (OR), Risk Ratio (RR), Risk Difference (RD), Arcsine-transformed Risk Difference (AS), Yule's Q (YUQ), Yule's Y (YUY), Generalised Odds Ratio — ordinal (GOR) |
| Correlations | Pearson *r* (COR), Bias-corrected *r* (UCOR), Fisher's *z* (ZCOR), Partial *r* (PCOR), Partial Fisher's *z* (ZPCOR), Point-biserial (RPB), Biserial (RBIS), R² (R2), Fisher-z R² (ZR2), Phi (PHI), Tetrachoric (RTET) |
| Proportions | Raw (PR), Log (PLN), Logit (PLO), Arcsine (PAS), Freeman-Tukey double arcsine (PFT) |
| Time-to-event / Rates | Hazard Ratio (HR), Incidence Rate Ratio (IRR), Incidence Rate Difference (IRD), Incidence Rate Difference sqrt (IRSD), Incidence Rate log (IR) |
| Reliability | Cronbach's α raw (ARAW), log-transformed (ABT), cube-root-transformed (AHW) |
| Generic | Pre-computed *y*<sub>i</sub> / *v*<sub>i</sub> (GENERIC) |

### Heterogeneity

- **τ² estimators:** REML (default), DerSimonian-Laird (DL), Paule-Mandel (PM), Empirical Bayes (EB), Paule-Mandel Median (PMM), Generalised Q Median (GENQM), Maximum Likelihood, Hunter-Schmidt, Hedges, Sidik-Jonkman, Generalised Q (GENQ), Iterated DL (DLIT), Hunter-Schmidt corrected (HSk), Square-root GENQ (SQGENQ), EBLUP (= REML) — 15 options; EB and DLIT give the results of PM, and GENQ those of DL
- **Pooling methods:** Inverse-variance (default; RE and FE); **Mantel-Haenszel** (OR, RR, RD) and **Peto one-step** (OR only) — fixed-effect pooling that works directly on the cell counts and needs no continuity correction for a zero cell
- **Generalized linear mixed model (GLMM)** (OR, IRR, PLO, IR) — pools the numbers of events with their exact distribution (hypergeometric, binomial or Poisson) and normally distributed true effects, by maximum likelihood, without a continuity correction; CI normal, *t* or profile likelihood; also in subgroups, leave-one-out, cumulative analysis and meta-regression (Stijnen et al., 2010)
- **CI methods:** Normal/Wald, Knapp-Hartung, *t*-distribution, Profile Likelihood (REML, ML or GLMM); CI width 90%, 95% or 99%
- **Common Language Effect Size (CLES)** — shown for SMD-family types (SMD, SMDH, SMD_paired, SMD1, SMCC); CLES = Φ(d / √2), the probability that a randomly drawn score from group 1 exceeds one from group 2; its CI is transformed from the RE CI (McGraw & Wong, 1992)
- **Heterogeneity statistics:** Cochran's *Q*, *I*², *H*², τ², and a prediction interval from 3 studies on: *z* with the normal CI method, otherwise *t* with k − 1 df (Higgins et al., 2009, proposed k − 2)
- **Confidence intervals on heterogeneity:** Q-profile intervals for τ², *I*² and *H*² (Viechtbauer, 2007); with a GLMM, a profile likelihood interval for τ²
- **Profile likelihood plot for τ²** — the log-likelihood for each value of τ², with a likelihood-ratio CI; on the scale of τ² or τ; only with ML or REML

### Publication bias

- **Egger's regression** — intercept test for funnel plot asymmetry
- **Begg's rank correlation** — Kendall's τ<sub>b</sub> with tie correction
- **FAT-PET / PET-PEESE** — funnel asymmetry test, precision-effect test, and the two-stage PET-PEESE correction; when PET finds an effect (intercept, one-sided p < .10) the PEESE intercept is highlighted as the corrected effect estimate, otherwise the PET intercept; the FAT-PET line and the PEESE curve are drawn in the funnel plot (Stanley, 2005, 2017; Stanley & Doucouliagos, 2014)
- **Harbord's test** — score-based Egger variant for binary OR studies; avoids inflated Type I error when effect size and SE share cell-count information (Harbord et al., 2006)
- **Peters' test** — WLS regression on 1/*N*, testing the slope; weights are events × non-events / *N* for 2×2 tables; works with any effect type where total *N* is available; preferred over Egger for OR/RR (Peters et al., 2006)
- **Deeks' test** — funnel-asymmetry test for diagnostic accuracy (DOR) studies using effective sample size as the precision surrogate and testing the slope; 0.5 is added to all cells if any study has a zero cell (Deeks et al., 2005)
- **Rücker's test** — arcsine-transformation Egger variant for binary outcomes with better-controlled Type I error; also with a τ² term for effects that vary between studies, which its authors then prefer (Rücker et al., 2008; Thompson & Sharp, 1999)
- **Test of Excess Significance (TES)** — compares the observed number of significant studies (O) with the number expected (E) from their power, averaged over the estimated distribution of true effects N(μ̂<sub>FE</sub>, τ²); exact one-sided p; p < .10 flags excess significance (Ioannidis & Trikalinos, 2007; Stanley et al., 2021)
- **WAAP-WLS** — Weighted Average of Adequately Powered studies; restricts pooling to studies with ≥ 80% power to detect the FE estimate; all studies are used if fewer than two qualify; unrestricted WLS, so the CI allows for heterogeneity; a WAAP near zero with a large RE estimate is a sign of publication bias (Stanley et al., 2017)
- **Henmi-Copas CI** — confidence interval around the fixed-effect estimate, with a standard error that allows for heterogeneity (always the DL τ²); less sensitive to publication bias than the usual RE interval, but not corrected for it; with much heterogeneity often the wider of the two, also without bias (Henmi & Copas, 2010)
- **Fail-safe N** — Rosenthal and Orwin estimators
- **Trim-and-fill** (L0, R0, Q0 estimators) — imputes missing studies and reports the adjusted pooled estimate; estimator selectable in the UI
- **Funnel plot** — standard or contour-enhanced (p-value regions at α = .10, .05, .01)
- **Selection model (Vevea-Hedges step function)** — estimates μ and τ² while allowing for studies that were not published because of their p-value (Vevea & Hedges, 1995); the weights of the p-value intervals are estimated (needs 2 studies more than intervals: 8 with the default ones), or fixed for a sensitivity analysis, moderate or severe (Vevea & Woods, 2005) or your own (k ≥ 3); one-sided selection can favour positive or negative effects
- **Continuous selection models** (k ≥ 4) — four smooth weight functions estimated by ML with an LRT against the RE model without selection: half-normal e<sup>−δp²</sup> and negative exponential e<sup>−δp</sup> (Preston et al., 2004), power (1−p)<sup>δ</sup>, beta p<sup>a−1</sup>(1−p)<sup>b−1</sup> (Citkowicz & Vevea, 2017)

### P-value analyses

- **P-curve** — distribution of significant p-values; right-skew and flatness tests on the full and half curve, with the verdict rule of the authors (Simonsohn et al., 2014, 2015)
- **P-uniform** — effect size estimate corrected for publication bias and bias test, using the significant p-values in one direction (van Assen et al., 2015; van Aert et al., 2016)

### Sensitivity and influence

- **Leave-one-out** — the pooled result without each study in turn; marks the studies without which it changes between significant and not (p = .05)
- **Influence diagnostics table** — Cook's distance, DFBETA, DFFITS, covariance ratio, hat values, standardised residuals, Δτ²
- **Influence plot** — per-study leverage and Cook's distance in a scatter plot
- **BLUPs** — per-study Empirical Bayes shrunken estimates with CIs; shows shrinkage toward μ̂ (available when τ² > 0; not with M-H, Peto or a GLMM)
- **Baujat plot** — heterogeneity contribution vs. overall influence; identifies problematic studies
- **Normal Q-Q plot** — normal probability plot of internally standardised residuals; assesses the normality assumption of the RE distribution
- **Radial (Galbraith) plot** — precision (1/se<sub>i</sub>) vs. standardised effect (y<sub>i</sub>/se<sub>i</sub>); regression line through origin has slope = FE pooled estimate; dashed ±2 band; orange outliers; right axis shows effect-size scale
- **L'Abbé plot** — treatment vs. control event rate per study (OR, RR, RD); shows whether the effect depends on the risk in the control group
- **GOSH plot** — fixed-effect estimate and *I*² for every non-empty subset of the studies; all subsets for k ≤ 15, a random sample for k = 16 to 30 (default 50 000 subsets), not possible with more
- **Estimator comparison** — the pooled result with each τ² estimator, side by side
- **Cumulative meta-analysis** — adds studies in user-selected order (input order, precision ascending/descending, effect size ascending/descending)

### Dependent effect sizes

When a primary study contributes multiple effect sizes (different outcomes, subgroups, or time points) three complementary approaches are available. All are activated automatically when a non-blank **Cluster ID** is entered for any row:

| Method | What changes | User parameter |
|---|---|---|
| **Cluster-robust SE** | SE only (point estimate unchanged); sandwich estimator with a t-distribution, corrected for few clusters: CR2 with Satterthwaite df, or CR1 with the factor C/(C − p) and C − p df, the default of metafor's `robust()` | CR2 or CR1 (default CR2) |
| **RVE (Robust Variance Estimation)** | Separate estimate with weights from a working model, and a sandwich SE with the same corrections, CR2 or CR1. CORR: sampling errors in a cluster are correlated; HIER: true effects vary between and within clusters. Does not use moderators | CORR or HIER; with CORR also ρ, the correlation within a cluster (default 0.80) |
| **Three-Level Meta-Analysis** | Explicit variance decomposition: σ²<sub>within</sub> (level 2) and σ²<sub>between</sub> (level 3); decomposed I² | REML (default) or ML |

With M-H, Peto or a GLMM, RVE and the three-level model are not available, and the pooled result has no cluster-robust SE. With a GLMM the meta-regression has none either.

**CR2 or CR1** — the fit is pulled towards each cluster, so an uncorrected cluster-robust SE is too small, above all with few or unequal clusters. CR2 (bias-reduced linearization, the default; Tipton, 2015) adjusts the residuals of each cluster for this, and tests each coefficient with its own Satterthwaite degrees of freedom, which can be low even with many clusters. CR1 is enough with many clusters of similar size, and reproduces metafor's `robust()` and older papers. With fewer than 4 df the p-value and the interval cannot be trusted, and the app says so. A coefficient that cannot be estimated without one of the clusters, such as a category that occurs in only one cluster, has no robust SE or test with either correction. One setting is for the pooled effect, meta-regression, RVE, Egger's test, FAT and PET.

The three-level model fits the marginal covariance Σ<sub>i</sub> = diag(v<sub>ij</sub> + σ²<sub>within</sub>) + σ²<sub>between</sub>·**1**·**1**ᵀ per cluster. Based on Hedges, Tipton & Johnson (2010), Cheung (2014) and Van den Noortgate et al. (2013).

### Multivariate meta-analysis

A dedicated **Multivariate** mode jointly synthesises P ≥ 2 correlated outcomes from the same studies. The covariance within studies is calculated from a correlation ρ that you set, the same for all (V<sub>jk</sub> = ρ·√v<sub>j</sub>·√v<sub>k</sub>, default 0.5; as `vcalc()` in metafor). Between-study heterogeneity is modelled through a P×P matrix Ψ with three structures:

| Ψ structure | Parameters | Description |
|---|---|---|
| **CS** (compound symmetry) | 2 | Shared τ² and between-study correlation |
| **Diag** (diagonal) | P | Independent τ²<sub>p</sub> per outcome; zero between-study correlation |
| **UN** (unstructured) | P(P+1)/2 | Full Cholesky-parameterised Ψ |

Estimation by REML or ML. Moderators have a separate slope for each outcome or one common slope. Reports per-outcome pooled estimates, Ψ̂, per-outcome I² (from all studies and their correlations, as on metafor's website), Q<sub>E</sub> (residual heterogeneity), Q<sub>M</sub> (omnibus moderator test), AIC / BIC / AICc / log-likelihood, and forest plots, one per outcome or combined.

**CI method:** Normal (z) or t-distribution (df = n − q, where n = observations and q = fixed-effect parameters). The t-method widens CIs and turns Q<sub>M</sub> into an F-test; better with few studies. The same as `rma.mv(test = "t")` in metafor. Based on Berkey et al. (1998) and Jackson, Riley & White (2011).

### Network meta-analysis

A **Network** mode compares three or more treatments in one model, from direct and indirect evidence (Rücker, 2012). The data are of one of two kinds:

- **Study arms** — one row per arm of a study: events and n (odds ratio, risk ratio, risk difference), mean, SD and n (mean difference, standardized mean difference), or events and person-time (rate ratio)
- **Reported effects** — one row per comparison: the effect of one treatment against another with its 95% CI or its SE, for the hazard ratio (only this way), odds ratio, risk ratio, risk difference, rate ratio, mean difference and standardized mean difference

Studies with three treatments or more are used with the correlation of their comparisons (Rücker & Schwarzer, 2014). With reported effects such a study needs a row for every pair of its treatments, and the SEs of the pairs give the correlation. A study that cannot be used is named, with the reason.

- **Model** — random effects, one τ² for all comparisons: REML (default), ML, DL (Jackson et al., 2013) or PM; normal or t intervals; prediction intervals
- **Results** — every treatment against a reference, a league table of all pairs (network and direct estimates), and τ² and I² with Q-profile confidence intervals (Viechtbauer, 2007)
- **Ranking** — P-scores, which equal SUCRA (Rücker & Schwarzer, 2015), and the probability of each rank, simulated with a fixed seed, as a table and as a plot, the rankogram (Salanti et al., 2011)
- **Inconsistency** — Q within and between designs (Krahn et al., 2013), also for each design (Q within it, and the inconsistency that is left without it), the test of the design-by-treatment interaction model (Higgins et al., 2012), and direct against indirect evidence for each comparison (Dias et al., 2010; König et al., 2013), with the reason where there is no test
- **Study contributions** — the share of each study in each estimate (Riley et al., 2018), in a table against the reference and in a CSV file of every comparison
- **Leave-one-out** — the analysis without each study: τ², I², the test of inconsistency and the comparison that changes most, with a note where a treatment is lost or the network falls apart
- **Small-study effects** — comparison-adjusted funnel plot (Chaimani et al., 2013), for the comparisons with the reference or for all of them, with Egger's test and a robust SE that allows for studies with several points; where a test could not say anything, the reason instead. The plot means something only if the direction of the comparisons stands for an assumption, and asymmetry does not prove publication bias
- **Plots and reports** — network graph, forest plot, rankogram and funnel plot; all results in the HTML and Word reports and in print
- **Data** — typed, or imported from a CSV file with one row per arm or per comparison, which can also be exported; saved in sessions and in the browser; an example file with study arms is `comparisons/data/network_data.csv`

Study arms and reported effects cannot be combined in one network. There is no common-effect model and no network meta-regression. The comparison rests on transitivity, which the app cannot test (see the guide). Checked against the R package netmeta and metafor's `rma.mv()`, and against published results (Balduzzi et al., 2023; Rücker & Schwarzer, 2015).

### Meta-regression

Numeric (linear or curved) and categorical moderators. Multiple moderators may be added simultaneously. Results include coefficients, standard errors, *z*/*t* statistics, *p*-values, *R*² (proportion of heterogeneity explained), and model-fit indices (AIC, BIC, log-likelihood) for comparing competing models. With an estimator other than ML and REML, AIC and BIC are only approximate: choose ML to compare models. A bubble plot is drawn for each numeric moderator.

**With a GLMM** (OR, IRR, PLO, IR) the meta-regression is a generalized linear mixed model of the numbers of events, fitted by maximum likelihood without a continuity correction, as `rma.glmm(mods = )` in metafor (`model = "CM.EL"` for OR and IRR). *Q*<sub>E</sub> and the per-moderator LRTs are likelihood ratio tests, *R*² compares τ² with that of a GLMM without moderators on the same studies, and AIC/BIC can only be compared between GLMM regressions on the same studies. There are no standardized residuals, no cluster-robust SE and no permutation test, and bubble sizes show precision, not weights. If a coefficient would be infinite or the model does not converge, the app says so and gives no numbers. Scale moderators (location-scale model) use inverse variance with ML.

**Curves** — Quadratic (x²), Cubic (x², x³) and RCS (restricted cubic spline with 3, 4 or 5 knots; Harrell, 2015) — are chosen in the list beside the name of a moderator. For quadratic and cubic terms, a moderator far from 0 compared with its spread, such as a year, is centred first.

**Interaction terms** — when 2+ moderators are present, an *Interaction terms* row lets you add an A×B term from two existing moderators. Product columns are computed automatically (linear×linear → 1 column x₁·x₂; linear×categorical → k−1 columns; categorical×categorical → (j−1)×(k−1) columns). Main effects are retained automatically, and each interaction gets its own Wald QM and LRT in the per-term table.

**Per-moderator tests** — when 2+ moderators are present, each moderator is tested individually via both a **Wald QM** statistic and a **Likelihood Ratio Test (LRT)**. LRT = 2·(LL<sub>ML,full</sub> − LL<sub>ML,reduced</sub>) ~ χ²(df); with a τ² estimator it always uses ML internally, whichever is selected, since REML log-likelihoods cannot be compared across different fixed-effect structures. With few studies the two tests can differ.

**Cluster-robust tests** — with Cluster IDs, a meta-regression also tests all moderators together, each moderator and a custom contrast with the cluster-robust SEs (CR2 or CR1). With CR2, a test of several coefficients is the HTZ test (Tipton & Pustejovsky, 2015). With few df the HTZ test does not give too many false positives, but it has very little power. The ordinary tests stay beside them; they ignore the clusters.

**Multiple comparison correction** — Bonferroni or Holm adjustment of per-moderator omnibus QM p-values when m ≥ 2 moderators are tested simultaneously; a moderator without a test does not count. Adjusted p-values displayed alongside raw values in the per-moderator tests table. The cluster-robust p-values are adjusted too, counted on their own. Matches `p.adjust(method="bonferroni"/"holm")` in R (Holm, 1979).

**Coefficient covariance matrix export** — the *Download vcov as CSV* button saves the covariance matrix of the coefficients (rows and columns labelled by predictor name), for calculations of your own.

**Custom contrasts** — test any linear combination of coefficients H₀: L·β = 0, where L is a weight vector you supply (one weight per model term). SE = √(L′VL) using the full variance–covariance matrix. Typical use: set +1 and −1 on two categorical levels to directly compare them.

**Permutation tests** — after running meta-regression, click *Run permutation test* to compute non-parametric p-values for the omnibus Q<sub>M</sub> and per-moderator Q<sub>M</sub> statistics. Shuffles moderator values across studies, estimating τ² again each time, to build the null distribution. Choose 99, 999 or 4999 permutations. Most useful with fewer than about 20 studies, when the usual p-values can be too small (Higgins & Thompson, 2004). Runs in the background with a progress bar; the same test as `permutest()` in metafor. Not available with a GLMM.

**Location-scale model** — add scale moderators (log τ² = Zγ) to model heterogeneity simultaneously with the mean effect. Each study gets its own τ̂²<sub>i</sub> = exp(Z<sub>i</sub>γ̂). Estimated by REML via profile likelihood, or by ML if ML or a GLMM is the chosen τ² estimator (a GLMM then uses inverse variance); with every other estimator, and with Mantel-Haenszel and Peto, it uses REML and says so (EBLUP is REML). REML is preferred because ML estimates of variances are too low on average. A warning appears if a wider search finds a solution that fits clearly better, if another solution with other scale coefficients fits exactly as well, or if REML cannot determine the scale coefficients (usually because a category has only one or two studies that each have a τ² of their own). Reports AIC and BIC; REML's AIC, BIC and likelihood ratio test are meant for models with the same location moderators. Equivalent to `rma(..., scale = ~ ..., method = "REML")` (or `"ML"`) in metafor, also with the t and Knapp-Hartung methods (Viechtbauer & López-López, 2022).

### Subgroup analysis

Studies can be assigned to named groups via the Group column. Pooled estimates are reported within each subgroup alongside Q<sub>between</sub>, degrees of freedom, and the between-group p-value.

### Risk of bias

A built-in RoB assessment panel accepts user-defined domains and Low / Some concerns / High / No information ratings per study. Results are visualised as a traffic light plot (per-study) and a summary bar chart (per-domain).

### Bayesian meta-analysis

The random-effects model with a prior for the overall effect μ, N(μ₀, σ<sub>μ</sub>²), and for the heterogeneity SD τ, HalfNormal(σ<sub>τ</sub>). Presets: Default, Weakly informative, Sceptical; or your own values. Calculated by numerical integration over τ, without simulation (MCMC), so the results are the same every time. Reports the posterior mean and credible interval of μ and τ, with density plots of both. Very wide priors give results close to the ordinary random-effects estimate, if there are more than a few studies. Not available with M-H, Peto or a GLMM.

- **Bayes Factor BF₁₀** — tests H₁: μ ≠ 0 vs H₀: μ = 0 as the ratio of the marginal likelihoods, which equals the Savage-Dickey density ratio. Reported with log(BF₁₀) and a label for the strength of the evidence, on the scale of Jeffreys (1961) with newer names (Lee & Wagenmakers, 2013).
- **Prior sensitivity analysis** — repeats the model with nine pairs of prior SDs (σ<sub>μ</sub> 0.5, 1 or 2; σ<sub>τ</sub> 0.25, 0.5 or 1) and shows the posterior mean, credible interval and BF₁₀ of each. The table is made automatically. If the results change clearly between the priors, there are too few data to outweigh them; report the table then.

---

## Plots

All plots export as SVG, PNG, or TIFF. Log-scale effect types label the axis in the display scale (e.g. OR, RR). A single **Plot style** dropdown applies a visual preset (App default, Cochrane, JAMA, Black & white) to every plot simultaneously; journal presets have fixed colours on white; App default follows light or dark mode, except in Word reports and Print / PDF, which are always light.

| Plot | Description |
|---|---|
| Forest plot | Study CIs + pooled diamond(s). Toggle FE only, RE only, or both. A dagger (†) marks studies with an estimated mean or SD. Paginated for large datasets. |
| Funnel plot | Effect vs. SE, with the line of FAT-PET, which is also that of Egger's test, and the PEESE curve. Standard or contour-enhanced (p-value regions). |
| Influence plot | Hat value (weight share) and Cook's distance of each study, with their thresholds. |
| BLUPs | Dual caterpillar: observed y<sub>i</sub> (gray) vs. shrunken BLUP (accent) per study. Shrinkage lines, hover tooltips. Only when τ² > 0. |
| Baujat plot | Scatter of heterogeneity contribution vs. overall influence; quadrant guides at the mean. |
| Normal Q-Q plot | Normal probability plot of standardised residuals z<sub>i</sub> = (y<sub>i</sub> − μ̂) / √((v<sub>i</sub> + τ²)(1 − h<sub>i</sub>)), with h<sub>i</sub> the study's share of the weight. Reference line through Q1/Q3. Orange = potential outliers (more than 2 from 0). |
| Radial (Galbraith) plot | Precision (1/se<sub>i</sub>) vs. standardised effect (y<sub>i</sub>/se<sub>i</sub>). Solid line through origin: slope = FE pooled estimate. Dashed ±2 band. Orange = outliers. Right axis: effect-size scale. |
| L'Abbé plot | Treatment vs. control event rate per study (binary outcomes). Reference diagonal = no effect; solid curve = pooled estimate. |
| Cumulative forest plot | Cumulative pooled estimate and CI, drawn and printed, as studies are added in sequence. Log axis for ratios. Paginated. |
| Cumulative funnel plot | Funnel view at each cumulative step; slider-controlled. |
| Orchard plot | Effect estimates as dots sized by precision, with RE diamond, CI and prediction interval; with subgroups, the estimate and CI of each group. |
| Caterpillar plot | Studies sorted by effect size with their CIs; group colour-coding. Paginated. |
| P-curve | Distribution of significant p-values with right-skew and flatness tests. |
| P-uniform | Publication-bias-corrected effect size estimate. |
| RoB traffic light | Per-study, per-domain risk-of-bias ratings as a colour-coded grid. Paginated. |
| RoB summary | Stacked bar chart showing domain-level rating distributions. |
| Network graph | Treatments on a circle in the order of the table: the area of a circle is its number of participants (or of studies, if there is no n), the width of a line the number of studies that compare the two. Network mode. |
| Network forest plot | Network estimate of each treatment against the reference, with CI and prediction interval, sorted by P-score if a direction is chosen. Log axis for ratios. Paginated. Network mode. |
| Rankogram | The probability of each rank: one panel for each treatment in the order of the P-scores, a bar for each rank, the same axis from 0 to 100%. Only if it is chosen which values are better. Paginated. Network mode. |
| Comparison-adjusted funnel plot | Each comparison of a study against the direct estimate of that comparison, by SE, with the line of the test of small-study effects. Comparisons with the reference, or all. Network mode. |
| GOSH plot | Fixed-effect μ̂ and I² for every non-empty subset of studies. All subsets for k ≤ 15, a random sample for k = 16 to 30. |
| Profile likelihood (τ²) | Profile log-likelihood curve for τ² with a CI from likelihood-ratio inversion (LRT). x-axis toggles between τ² and τ. ML/REML only. |
| Bayesian posterior (μ) | Marginal posterior density of the overall effect μ with the credible interval shaded. |
| Bayesian posterior (τ) | Marginal posterior density of the heterogeneity SD τ with the credible interval shaded. |
| Bubble plots | Meta-regression fit per numeric moderator, bubbles sized by weight (with a GLMM, by precision, 1/v<sub>i</sub>). |

---

## Data input

- **Manual entry** — inline editable table; rows validate on input with per-field error highlighting and a message that says what is missing or wrong; rows in which nothing is typed are ignored; reorder rows by drag-and-drop or Alt+↑ / Alt+↓
- **Median, SE or CI** — for a study without a mean or SD, the **±** button of its row takes an SE, a CI, or a median with quartiles (or only the width of the IQR) and/or minimum and maximum, in the effect types that need means or SDs. From an SE or CI the calculation is exact. From quantiles it is an estimate (Luo et al., 2018; Wan et al., 2014; Shi et al., 2020), for normal or log-normal data, with a test for skewness (Shi et al., 2023). With only the width of the IQR and no minimum and maximum, the median is taken as the mean, which assumes symmetric data, and there is no test; the width cannot be used for log-normal data. Results and reports name the studies with estimated values and also give the pooled result without them
- **CSV import** — auto-detects delimiter and effect type from column headers; reads UTF-8, UTF-16 and Windows-1252 files; shows a preview panel with column-mapping controls, and what cannot be read, before committing
- **Session save / load** — full application state (data, settings, moderators, RoB ratings) serialised to JSON
- **Auto-save** — the work is saved in the browser (`localStorage`) and restored on the next load; the page says when it cannot save, or when another tab has saved other work
- **Undo** — for clearing, importing, loading a session and removing rows, moderators and risk-of-bias domains; a change of effect type keeps what was typed
- **Cluster ID column** — optional study identifier for dependent effect sizes (e.g. multiple outcomes or subgroups from the same trial); activates cluster-robust SE, RVE, and three-level meta-analysis sections in the results panel
- **Network data** — in Network mode, one row per study arm (the columns follow the measure) or one row per comparison (the effect with its CI or SE)

CSV column names match the input fields for each effect type (e.g. `m1,sd1,n1,m2,sd2,n2` for MD; `a,b,c,d` for OR). A `Study` column with the study names is optional but recommended. A `Group` column assigns studies to subgroups, a `Cluster` column to clusters. Columns for a median, SE or CI are read as such if a mean or SD is missing (see the guide). Every other named column becomes a moderator.

---

## Output and export

- **HTML report** — self-contained document with all results tables and plots embedded as inline SVG
- **Word (.docx)** — exports all results tables and plots to a Word document via OOXML/JSZip; no server required
- **PDF** — print-to-PDF via the browser print dialog
- **SVG / PNG / TIFF** — individual plot export from the plot toolbar
- All tables use **APA 7th edition style** — no vertical lines, and a *Note* below the table; a list of references for the methods used closes the report

---

## Interface

- **Four tabs** — Input, Results, Guide and About
- **Panels for what not every analysis needs** — *Variables ▾* (moderators, interactions, scale moderators, risk-of-bias domains) and *Settings ▾* (CI width, trim-and-fill, selection model, priors and others)
- **Collapsible results sections** — only the pooled result and the forest plot are open after a run; click a heading to open a section
- **Light and dark themes** — follows system preference by default; the button at the top right switches
- **Keyboard shortcuts** — Ctrl+Enter runs the analysis, Ctrl+Shift+C clears the table, Alt+↑ / Alt+↓ moves a row, ← / → turns the pages of the forest plot, a plot with points is one Tab stop (there the arrow keys, Home and End go from point to point), Esc closes what is on top; Cmd instead of Ctrl on a Mac
- **In-app methodology guide** — reference documentation for every statistical method in the tool, accessible from the Guide tab or via contextual help buttons (?) throughout the interface
- **First-visit onboarding tour** — a three-step inline tour (effect type → columns → Run) fires automatically on first visit; dismissed with Skip or Esc, and replayable from the About tab

---

## Usage

**Browsers:** the app needs Chrome or Edge 111, Firefox 121 or Safari 16.4 (all from 2023) or later. Older versions miss some colours of the app and lines in the tables of the HTML report, and an older Safari cannot make that report. The automatic tests in a browser use a recent Edge.

**Option 1 — Hosted (no setup):**
Visit **https://rbmichael.github.io/meta-analysis/** in any modern browser. Nothing to install or configure.

---

**Option 2 — Run locally from source:**

> The app uses ES modules. Browsers block ES module imports over the `file://` protocol, so double-clicking `index.html` will not work — you need a local web server.

Clone the repository, then start a server from the project folder:

```bash
git clone https://github.com/rbmichael/meta-analysis.git
cd meta-analysis
```

**Option 2a — Python:**
```bash
python -m http.server 8080
# open http://localhost:8080
```

**Option 2b — Node.js:**
```bash
npx serve .
# open http://localhost:3000
```

---

**Option 3 — Fully offline (no server, no internet required):**

The easiest path is to download the pre-built zip from the [offline release](https://github.com/rbmichael/meta-analysis/releases/tag/offline-latest), unzip it, and open `index.html` directly in a browser — no installation, server, or internet connection needed.

Alternatively, clone the `offline` branch directly:

```bash
git clone https://github.com/rbmichael/meta-analysis.git
cd meta-analysis
git checkout offline
# open index.html directly in your browser
```

---

## Statistical references

- Agresti, A. (1980). Generalized odds ratios for ordinal data. *Biometrics, 36*(1), 59–67.
- Akaike, H. (1974). A new look at the statistical model identification. *IEEE Transactions on Automatic Control, 19*(6), 716–723.
- Anzures-Cabrera, J., & Higgins, J. P. T. (2010). Graphical displays for meta-analysis: An overview with suggestions for practice. *Research Synthesis Methods, 1*(1), 66–80.
- Balduzzi, S., Rücker, G., Nikolakopoulou, A., Papakonstantinou, T., Salanti, G., Efthimiou, O., & Schwarzer, G. (2023). netmeta: An R package for network meta-analysis using frequentist methods. *Journal of Statistical Software, 106*(2), 1–40.
- Barendregt, J. J., Doi, S. A., Lee, Y. Y., Norman, R. E., & Vos, T. (2013). Meta-analysis of prevalence. *Journal of Epidemiology and Community Health, 67*(11), 974–978.
- Baujat, B., Mahé, C., Pignon, J.-P., & Hill, C. (2002). A graphical method for exploring heterogeneity in meta-analyses: Application to a meta-analysis of 65 trials. *Statistics in Medicine, 21*(18), 2641–2652.
- Becker, B. J. (2005). Failsafe N or file-drawer number. In H. R. Rothstein, A. J. Sutton, & M. Borenstein (Eds.), *Publication bias in meta-analysis: Prevention, assessment and adjustments* (pp. 111–125). Wiley.
- Begg, C. B., & Mazumdar, M. (1994). Operating characteristics of a rank correlation test for publication bias. *Biometrics, 50*(4), 1088–1101.
- Belsley, D. A., Kuh, E., & Welsch, R. E. (1980). *Regression diagnostics: Identifying influential data and sources of collinearity*. Wiley.
- Berkey, C. S., Hoaglin, D. C., Antczak-Bouckoms, A., Mosteller, F., & Colditz, G. A. (1998). Meta-analysis of multiple outcomes by regression with random effects. *Statistics in Medicine, 17*(22), 2537–2550.
- Blom, G. (1958). *Statistical estimates and transformed beta-variables*. Wiley.
- Bonett, D. G. (2002). Sample size requirements for testing and estimating coefficient alpha. *Journal of Educational and Behavioral Statistics, 27*(4), 335–340.
- Bonett, D. G. (2009). Meta-analytic interval estimation for standardized and unstandardized mean differences. *Psychological Methods, 14*(3), 225–238.
- Borenstein, M., & Higgins, J. P. T. (2013). Meta-analysis and subgroups. *Prevention Science, 14*(2), 134–143.
- Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). *Introduction to meta-analysis*. Wiley.
- Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2010). A basic introduction to fixed-effect and random-effects models for meta-analysis. *Research Synthesis Methods, 1*(2), 97–111.
- Borenstein, M., Higgins, J. P. T., Hedges, L. V., & Rothstein, H. R. (2017). Basics of meta-analysis: I² is not an absolute measure of heterogeneity. *Research Synthesis Methods, 8*(1), 5–18.
- Brannick, M. T., Potter, S. M., Benitez, B., & Morris, S. B. (2019). Bias and precision of alternate estimators in meta-analysis: Benefits of blending Schmidt-Hunter and Hedges approaches. *Organizational Research Methods, 22*(2), 490–514.
- Brown, M. B., & Benedetti, J. K. (1977). On the mean and variance of the tetrachoric correlation coefficient. *Psychometrika, 42*(3), 347–355.
- Burnham, K. P., & Anderson, D. R. (2002). *Model selection and multimodel inference: A practical information-theoretic approach* (2nd ed.). Springer.
- Chaimani, A., Higgins, J. P. T., Mavridis, D., Spyridonos, P., & Salanti, G. (2013). Graphical tools for network meta-analysis in STATA. *PLoS ONE, 8*(10), e76654.
- Cheung, M. W.-L. (2014). Modeling dependent effect sizes with three-level meta-analyses: A structural equation modeling approach. *Psychological Methods, 19*(2), 211–229.
- Citkowicz, M., & Vevea, J. L. (2017). A parsimonious weight function for modeling publication bias. *Psychological Methods, 22*(1), 28–41.
- Cochran, W. G. (1954). The combination of estimates from different experiments. *Biometrics, 10*(1), 101–129.
- Cohen, J. (1988). *Statistical power analysis for the behavioral sciences* (2nd ed.). Lawrence Erlbaum.
- Cook, R. D. (1977). Detection of influential observation in linear regression. *Technometrics, 19*(1), 15–18.
- Deeks, J. J. (2002). Issues in the selection of a summary statistic for meta-analysis of clinical trials with binary outcomes. *Statistics in Medicine, 21*(11), 1575–1600.
- Deeks, J. J., Macaskill, P., & Irwig, L. (2005). The performance of tests of publication bias and other sample size effects in systematic reviews of diagnostic test accuracy was assessed. *Journal of Clinical Epidemiology, 58*(9), 882–893.
- DerSimonian, R., & Kacker, R. (2007). Random-effects model for meta-analysis of clinical trials: An update. *Contemporary Clinical Trials, 28*(2), 105–114.
- DerSimonian, R., & Laird, N. (1986). Meta-analysis in clinical trials. *Controlled Clinical Trials, 7*(3), 177–188.
- Dias, S., Welton, N. J., Caldwell, D. M., & Ades, A. E. (2010). Checking consistency in mixed treatment comparison meta-analysis. *Statistics in Medicine, 29*(7–8), 932–944.
- Duval, S. (2005). The trim and fill method. In H. R. Rothstein, A. J. Sutton, & M. Borenstein (Eds.), *Publication bias in meta-analysis: Prevention, assessment and adjustments* (pp. 127–144). Wiley.
- Duval, S., & Tweedie, R. (2000). Trim and fill: A simple funnel-plot-based method of testing and adjusting for publication bias in meta-analysis. *Biometrics, 56*(2), 455–463.
- Egger, M., Davey Smith, G., Schneider, M., & Minder, C. (1997). Bias in meta-analysis detected by a simple, graphical test. *BMJ, 315*(7109), 629–634.
- Feldt, L. S. (1965). The approximate sampling distribution of Kuder-Richardson reliability coefficient twenty. *Psychometrika, 30*(3), 357–370.
- Fisher, R. A. (1921). On the probable error of a coefficient of correlation deduced from a small sample. *Metron, 1*, 3–32.
- Follmann, D. A., & Proschan, M. A. (1999). Valid inference in random effects meta-analysis. *Biometrics, 55*(3), 732–737.
- Francis, G. (2013). Replication, statistical consistency, and publication bias. *Journal of Mathematical Psychology, 57*(5), 153–169.
- Freeman, M. F., & Tukey, J. W. (1950). Transformations related to the angular and the square root. *Annals of Mathematical Statistics, 21*(4), 607–611.
- Friede, T., Röver, C., Wandel, S., & Neuenschwander, B. (2017). Meta-analysis of few small studies in orphan diseases. *Research Synthesis Methods, 8*(1), 79–91.
- Galbraith, R. F. (1988). Graphical display of estimates having differing standard errors. *Technometrics, 30*(3), 271–281.
- Galbraith, R. F. (1994). Some applications of radial plots. *Journal of the American Statistical Association, 89*(428), 1232–1242.
- Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013). *Bayesian data analysis* (3rd ed.). CRC Press.
- Greenland, S., & Robins, J. M. (1985). Estimation of a common effect parameter from sparse follow-up data. *Biometrics, 41*(1), 55–68.
- Hakstian, A. R., & Whalen, T. E. (1976). A k-sample significance test for independent alpha coefficients. *Psychometrika, 41*(2), 219–231.
- Harbord, R. M., Egger, M., & Sterne, J. A. C. (2006). A modified test for small-study effects in meta-analyses of controlled trials with binary endpoints. *Statistics in Medicine, 25*(20), 3443–3457.
- Hardy, R. J., & Thompson, S. G. (1996). A likelihood approach to meta-analysis with random effects. *Statistics in Medicine, 15*(6), 619–629.
- Harrell, F. E., Jr. (2015). *Regression modeling strategies* (2nd ed.). Springer.
- Harville, D. A. (1977). Maximum likelihood approaches to variance component estimation and to related problems. *Journal of the American Statistical Association, 72*(358), 320–338.
- Hedges, L. V. (1981). Distribution theory for Glass's estimator of effect size and related estimators. *Journal of Educational Statistics, 6*(2), 107–128.
- Hedges, L. V. (1983). A random effects model for effect sizes. *Psychological Bulletin, 93*(2), 388–395.
- Hedges, L. V., & Olkin, I. (1985). *Statistical methods for meta-analysis*. Academic Press.
- Hedges, L. V., Gurevitch, J., & Curtis, P. S. (1999). The meta-analysis of response ratios in experimental ecology. *Ecology, 80*(4), 1150–1156.
- Hedges, L. V., Tipton, E., & Johnson, M. C. (2010). Robust variance estimation in meta-regression with dependent effect size estimates. *Research Synthesis Methods, 1*(1), 39–65.
- Henmi, M., & Copas, J. B. (2010). Confidence intervals for random effects meta-analysis and robustness to publication bias. *Statistics in Medicine, 29*(29), 2969–2983.
- Higgins, J. P. T., & Thompson, S. G. (2002). Quantifying heterogeneity in a meta-analysis. *Statistics in Medicine, 21*(11), 1539–1558.
- Higgins, J. P. T., & Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. *Statistics in Medicine, 23*(11), 1663–1682.
- Higgins, J. P. T., & Whitehead, A. (1996). Borrowing strength from external trials in a meta-analysis. *Statistics in Medicine, 15*(24), 2733–2749.
- Higgins, J. P. T., Jackson, D., Barrett, J. K., Lu, G., Ades, A. E., & White, I. R. (2012). Consistency and inconsistency in network meta-analysis: Concepts and models for multi-arm studies. *Research Synthesis Methods, 3*(2), 98–110.
- Higgins, J. P. T., Thomas, J., Chandler, J., Cumpston, M., Li, T., Page, M. J., & Welch, V. A. (Eds.). (2023). *Cochrane handbook for systematic reviews of interventions* (version 6.4). Cochrane. Chapter 10.
- Higgins, J. P. T., Thompson, S. G., & Spiegelhalter, D. J. (2009). A re-evaluation of random-effects meta-analysis. *Journal of the Royal Statistical Society A, 172*(1), 137–159.
- Holm, S. (1979). A simple sequentially rejective multiple test procedure. *Scandinavian Journal of Statistics, 6*(2), 65–70.
- Hunter, J. E., & Schmidt, F. L. (2004). *Methods of meta-analysis: Correcting error and bias in research findings* (2nd ed.). SAGE.
- IntHout, J., Ioannidis, J. P. A., & Borm, G. F. (2014). The Hartung-Knapp-Sidik-Jonkman method for random effects meta-analysis is straightforward and considerably outperforms the standard DerSimonian-Laird method. *BMC Medical Research Methodology, 14*, 25.
- IntHout, J., Ioannidis, J. P. A., Rovers, M. M., & Goeman, J. J. (2016). Plea for routinely presenting prediction intervals in meta-analysis. *BMJ Open, 6*, e010247.
- Ioannidis, J. P. A. (2013). Clarifications on the application and interpretation of the test for excess significance and its extensions. *Journal of Mathematical Psychology, 57*(5), 184–187.
- Ioannidis, J. P. A., & Trikalinos, T. A. (2007). An exploratory test for an excess of significant findings. *Clinical Trials, 4*(3), 245–253.
- Jackson, D., Law, M., Stijnen, T., Viechtbauer, W., & White, I. R. (2018). A comparison of seven random-effects models for meta-analyses that estimate the summary odds ratio. *Statistics in Medicine, 37*(7), 1059–1085.
- Jackson, D., Riley, R., & White, I. R. (2011). Multivariate meta-analysis: Potential and promise. *Statistics in Medicine, 30*(20), 2481–2498.
- Jackson, D., White, I. R., & Riley, R. D. (2013). A matrix-based method of moments for fitting the multivariate random effects model for meta-analysis and meta-regression. *Biometrical Journal, 55*(2), 231–245.
- Jeffreys, H. (1961). *Theory of probability* (3rd ed.). Oxford University Press.
- Knapp, G., & Hartung, J. (2003). Improved tests for a random effects meta-regression with a single covariate. *Statistics in Medicine, 22*(17), 2693–2710.
- König, J., Krahn, U., & Binder, H. (2013). Visualizing the flow of evidence in network meta-analysis and characterizing mixed treatment comparisons. *Statistics in Medicine, 32*(30), 5414–5429.
- Konstantopoulos, S. (2011). Fixed effects and variance components estimation in three-level meta-analysis. *Research Synthesis Methods, 2*(1), 61–76.
- Kraemer, H. C. (1975). On estimation and hypothesis testing problems for correlation coefficients. *Psychometrika, 40*(4), 473–485.
- Krahn, U., Binder, H., & König, J. (2013). A graphical tool for locating inconsistency in network meta-analyses. *BMC Medical Research Methodology, 13*, 35.
- L'Abbé, K. A., Detsky, A. S., & O'Rourke, K. (1987). Meta-analysis in clinical research. *Annals of Internal Medicine, 107*(2), 224–233.
- Lajeunesse, M. J. (2015). Bias and correction for the log response ratio in ecological meta-analysis. *Ecology, 96*(8), 2056–2063.
- Lau, J., Schmid, C. H., & Chalmers, T. C. (1995). Cumulative meta-analysis of clinical trials builds evidence for exemplary medical care. *Journal of Clinical Epidemiology, 48*(1), 45–57.
- Lee, M. D., & Wagenmakers, E.-J. (2013). *Bayesian cognitive modeling: A practical course*. Cambridge University Press.
- Lewis, S., & Clarke, M. (2001). Forest plots: Trying to see the wood and the trees. *BMJ, 322*(7300), 1479–1480.
- Luo, D., Wan, X., Liu, J., & Tong, T. (2018). Optimally estimating the sample mean from the sample size, median, mid-range, and/or mid-quartile range. *Statistical Methods in Medical Research, 27*(6), 1785–1805.
- Mantel, N., & Haenszel, W. (1959). Statistical aspects of the analysis of data from retrospective studies of disease. *Journal of the National Cancer Institute, 22*(4), 719–748.
- McGraw, K. O., & Wong, S. P. (1992). A common language effect size statistic. *Psychological Bulletin, 111*(2), 361–365.
- Morris, C. N. (1983). Parametric empirical Bayes inference: Theory and applications. *Journal of the American Statistical Association, 78*(381), 47–55.
- Morris, S. B. (2008). Estimating effect sizes from pretest-posttest-control group designs. *Organizational Research Methods, 11*(2), 364–386.
- Morris, S. B., & DeShon, R. P. (2002). Combining effect size estimates in meta-analysis with repeated measures and independent-groups designs. *Psychological Methods, 7*(1), 105–125.
- Nakagawa, S., Lagisz, M., O'Dea, R. E., Rutkowska, J., Yang, Y., Noble, D. W. A., & Senior, A. M. (2021). The orchard plot: Cultivating a forest plot for use in ecology, evolution, and beyond. *Research Synthesis Methods, 12*(1), 4–12.
- Nakagawa, S., Poulin, R., Mengersen, K., Reinhold, K., Engqvist, L., Lagisz, M., & Senior, A. M. (2015). Meta-analysis of variation: Ecological and evolutionary applications and beyond. *Methods in Ecology and Evolution, 6*(2), 143–152.
- Olkin, I., & Finn, J. D. (1995). Correlations redux. *Psychological Bulletin, 118*(1), 155–164.
- Olkin, I., & Pratt, J. W. (1958). Unbiased estimation of certain correlation coefficients. *Annals of Mathematical Statistics, 29*(1), 201–211.
- Olkin, I., Dahabreh, I. J., & Trikalinos, T. A. (2012). GOSH — a graphical display of study heterogeneity. *Research Synthesis Methods, 3*(3), 214–223.
- Orwin, R. G. (1983). A fail-safe N for effect size in meta-analysis. *Journal of Educational Statistics, 8*(2), 157–159.
- Paule, R. C., & Mandel, J. (1982). Consensus values and weighting factors. *Journal of Research of the National Bureau of Standards, 87*(5), 377–385.
- Pearson, K. (1900). Mathematical contributions to the theory of evolution. VII. On the correlation of characters not quantitatively measurable. *Philosophical Transactions of the Royal Society of London, Series A, 195*, 1–47.
- Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., & Rushton, L. (2006). Comparison of two methods to detect publication bias in meta-analysis. *JAMA, 295*(6), 676–680.
- Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., & Rushton, L. (2008). Contour-enhanced meta-analysis funnel plots help distinguish publication bias from other causes of asymmetry. *Journal of Clinical Epidemiology, 61*(10), 991–996.
- Preston, C., Ashby, D., & Smyth, R. (2004). Adjusting for publication bias: Modelling the selection process. *Journal of Evaluation in Clinical Practice, 10*(2), 313–322.
- Pustejovsky, J. E. (2026). *clubSandwich: Cluster-robust (sandwich) variance estimators with small-sample corrections*. R package. https://CRAN.R-project.org/package=clubSandwich
- Raudenbush, S. W. (1994). Random effects models. In H. Cooper & L. V. Hedges (Eds.), *The handbook of research synthesis* (pp. 301–321). Russell Sage Foundation.
- Riley, R. D., Abrams, K. R., Sutton, A. J., Lambert, P. C., & Thompson, J. R. (2007). Bivariate random-effects meta-analysis and the estimation of between-study correlation. *BMC Medical Research Methodology, 7*, 3.
- Riley, R. D., Ensor, J., Jackson, D., & Burke, D. L. (2018). Deriving percentage study weights in multi-parameter meta-analysis models: With application to meta-regression, network meta-analysis and one-stage individual participant data models. *Statistical Methods in Medical Research, 27*(10), 2885–2905.
- Robins, J. M., Breslow, N., & Greenland, S. (1986). Estimators of the Mantel-Haenszel variance consistent in both sparse data and large-strata limiting models. *Biometrics, 42*(2), 311–323.
- Robinson, G. K. (1991). That BLUP is a good thing: The estimation of random effects. *Statistical Science, 6*(1), 15–32.
- Rosenthal, R. (1979). The file drawer problem and tolerance for null results. *Psychological Bulletin, 86*(3), 638–641.
- Rothman, K. J., Greenland, S., & Lash, T. L. (2008). *Modern epidemiology* (3rd ed.). Lippincott Williams & Wilkins.
- Röver, C., Bender, R., Dias, S., Schmid, C. H., Schmidli, H., Sturtz, S., Weber, S., & Friede, T. (2021). On weakly informative prior distributions for the heterogeneity parameter in Bayesian random-effects meta-analysis. *Research Synthesis Methods, 12*(4), 448–474.
- Rücker, G. (2012). Network meta-analysis, electrical networks and graph theory. *Research Synthesis Methods, 3*(4), 312–324.
- Rücker, G., & Schwarzer, G. (2014). Reduce dimension or reduce weights? Comparing two approaches to multi-arm studies in network meta-analysis. *Statistics in Medicine, 33*(25), 4353–4369.
- Rücker, G., & Schwarzer, G. (2015). Ranking treatments in frequentist network meta-analysis works without resampling methods. *BMC Medical Research Methodology, 15*, 58.
- Rücker, G., Schwarzer, G., & Carpenter, J. (2008). Arcsine test for publication bias in meta-analyses with binary outcomes. *Statistics in Medicine, 27*(5), 746–763.
- Rücker, G., Schwarzer, G., Carpenter, J., & Olkin, I. (2009). Why add anything to nothing? The arcsine difference as a measure of treatment effect in meta-analysis with zero cells. *Statistics in Medicine, 28*(5), 721–738.
- Salanti, G., Ades, A. E., & Ioannidis, J. P. A. (2011). Graphical methods and numerical summaries for presenting results from multiple-treatment meta-analysis: An overview and tutorial. *Journal of Clinical Epidemiology, 64*(2), 163–171.
- Sato, T., Greenland, S., & Robins, J. M. (1989). On the variance estimator for the Mantel-Haenszel risk difference. *Biometrics, 45*(4), 1323–1324.
- Schwarz, G. (1978). Estimating the dimension of a model. *Annals of Statistics, 6*(2), 461–464.
- Senior, A. M., Viechtbauer, W., & Nakagawa, S. (2020). Revisiting and expanding the meta-analysis of variation: The log coefficient of variation ratio. *Research Synthesis Methods, 11*(4), 553–567.
- Shi, J., Luo, D., Wan, X., Liu, Y., Liu, J., Bian, Z., & Tong, T. (2023). Detecting the skewness of data from the five-number summary and its application in meta-analysis. *Statistical Methods in Medical Research, 32*(7), 1338–1360.
- Shi, J., Luo, D., Weng, H., Zeng, X.-T., Lin, L., Chu, H., & Tong, T. (2020). Optimally estimating the sample standard deviation from the five-number summary. *Research Synthesis Methods, 11*(5), 641–654.
- Shi, J., Tong, T., Wang, Y., & Genton, M. G. (2020). Estimating the mean and variance from the five-number summary of a log-normal distribution. *Statistics and Its Interface, 13*(4), 519–531.
- Sidik, K., & Jonkman, J. N. (2005). Simple heterogeneity variance estimation for meta-analysis. *Journal of the Royal Statistical Society: Series C (Applied Statistics), 54*(2), 367–384.
- Simonsohn, U., Nelson, L. D., & Simmons, J. P. (2014). P-curve: A key to the file-drawer. *Journal of Experimental Psychology: General, 143*(2), 534–547.
- Simonsohn, U., Simmons, J. P., & Nelson, L. D. (2015). Better p-curves: Making p-curve analysis more robust to errors, fraud, and ambitious p-hacking, a reply to Ulrich and Miller (2015). *Journal of Experimental Psychology: General, 144*(6), 1146–1152.
- Stanley, T. D. (2005). Beyond publication bias. *Journal of Economic Surveys, 19*(3), 309–345.
- Stanley, T. D. (2008). Meta-regression methods for detecting and estimating empirical effects in the presence of publication selection. *Oxford Bulletin of Economics and Statistics, 70*(1), 103–127.
- Stanley, T. D. (2017). Limitations of PET-PEESE and other meta-analysis methods. *Social Psychological and Personality Science, 8*(5), 581–591.
- Stanley, T. D., & Doucouliagos, H. (2014). Meta-regression approximations to reduce publication selection bias. *Research Synthesis Methods, 5*(1), 60–78.
- Stanley, T. D., & Doucouliagos, H. (2017). Neither fixed nor random: Weighted least squares meta-regression. *Research Synthesis Methods, 8*(1), 19–42.
- Stanley, T. D., Doucouliagos, H., & Ioannidis, J. P. A. (2017). Finding the power to reduce publication bias. *Statistics in Medicine, 36*(10), 1580–1598.
- Stanley, T. D., Doucouliagos, H., Ioannidis, J. P. A., & Carter, E. C. (2021). Detecting publication selection bias through excess statistical significance. *Research Synthesis Methods, 12*(6), 776–795.
- Sterne, J. A. C., & Egger, M. (2001). Funnel plots for detecting bias in meta-analysis: Guidelines on choice of axis. *Journal of Clinical Epidemiology, 54*(10), 1046–1055.
- Sterne, J. A. C., Savović, J., Page, M. J., Elbers, R. G., Blencowe, N. S., Boutron, I., Cates, C. J., Cheng, H.-Y., Corbett, M. S., Eldridge, S. M., Emberson, J. R., Hernán, M. A., Hopewell, S., Hróbjartsson, A., Junqueira, D. R., Jüni, P., Kirkham, J. J., Lasserson, T., Li, T., McAleenan, A., … Higgins, J. P. T. (2019). RoB 2: A revised tool for assessing risk of bias in randomised trials. *BMJ, 366*, l4898.
- Sterne, J. A. C., Sutton, A. J., Ioannidis, J. P. A., Terrin, N., Jones, D. R., Lau, J., Carpenter, J., Rücker, G., Harbord, R. M., Schmid, C. H., Tetzlaff, J., Deeks, J. J., Peters, J., Macaskill, P., Schwarzer, G., Duval, S., Altman, D. G., Moher, D., & Higgins, J. P. T. (2011). Recommendations for examining and interpreting funnel plot asymmetry in meta-analyses of randomised controlled trials. *BMJ, 343*, d4002.
- Stijnen, T., Hamza, T. H., & Özdemir, P. (2010). Random effects meta-analysis of event outcome in the framework of the generalized linear mixed model with applications in sparse data. *Statistics in Medicine, 29*(29), 3046–3067.
- Stone, C. J., & Koo, C.-Y. (1985). Additive splines in statistics. *Proceedings of the Statistical Computing Section* (pp. 45–48). American Statistical Association.
- Thompson, S. G., & Higgins, J. P. T. (2002). How should meta-regression analyses be undertaken and interpreted? *Statistics in Medicine, 21*(11), 1559–1573.
- Thompson, S. G., & Sharp, S. J. (1999). Explaining heterogeneity in meta-analysis: A comparison of methods. *Statistics in Medicine, 18*(20), 2693–2708.
- Tierney, J. F., Stewart, L. A., Ghersi, D., Burdett, S., & Sydes, M. R. (2007). Practical methods for incorporating summary time-to-event data into meta-analysis. *Trials, 8*, 16.
- Tipton, E. (2015). Small sample adjustments for robust variance estimation with meta-regression. *Psychological Methods, 20*(3), 375–393.
- Tipton, E., & Pustejovsky, J. E. (2015). Small-sample adjustments for tests of moderators and model fit using robust variance estimation in meta-regression. *Journal of Educational and Behavioral Statistics, 40*(6), 604–634.
- Turner, R. M., Davey, J., Clarke, M. J., Thompson, S. G., & Higgins, J. P. T. (2012). Predicting the extent of heterogeneity in meta-analysis, using empirical data from the Cochrane Database of Systematic Reviews. *International Journal of Epidemiology, 41*(3), 818–827.
- van Aert, R. C. M., Wicherts, J. M., & van Assen, M. A. L. M. (2016). Conducting meta-analyses based on p values: Reservations and recommendations for applying p-uniform and p-curve. *Perspectives on Psychological Science, 11*(5), 713–729.
- van Assen, M. A. L. M., van Aert, R. C. M., & Wicherts, J. M. (2015). Meta-analysis using effect size distributions of only statistically significant studies. *Psychological Methods, 20*(3), 293–309.
- Van den Noortgate, W., López-López, J. A., Marín-Martínez, F., & Sánchez-Meca, J. (2013). Three-level meta-analysis of dependent effect sizes. *Behavior Research Methods, 45*(2), 576–594.
- Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. *Research Synthesis Methods, 7*(1), 55–79.
- Vevea, J. L., & Hedges, L. V. (1995). A general linear model for estimating effect size in the presence of publication bias. *Psychometrika, 60*(3), 419–435.
- Vevea, J. L., & Woods, C. M. (2005). Publication bias in research synthesis: Sensitivity analysis using a priori weight functions. *Psychological Methods, 10*(4), 428–443.
- Viechtbauer, W. (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. *Journal of Educational and Behavioral Statistics, 30*(3), 261–293.
- Viechtbauer, W. (2007). Confidence intervals for the amount of heterogeneity in meta-analysis. *Statistics in Medicine, 26*(1), 37–52.
- Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. *Journal of Statistical Software, 36*(3), 1–48.
- Viechtbauer, W. (2021). Median-unbiased estimators for the amount of heterogeneity in meta-analysis. European Congress of Methodology, Valencia, Spain. https://www.wvbauer.com/lib/exe/fetch.php/talks:2021_viechtbauer_eam_median_tau2.pdf
- Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. *Research Synthesis Methods, 1*(2), 112–125.
- Viechtbauer, W., & López-López, J. A. (2022). Location-scale models for meta-analysis. *Research Synthesis Methods, 13*(6), 697–715.
- Wagenmakers, E.-J., Lodewyckx, T., Kuriyal, H., & Grasman, R. (2010). Bayesian hypothesis testing for psychologists: A tutorial on the Savage-Dickey method. *Cognitive Psychology, 60*(3), 158–189.
- Wan, X., Wang, W., Liu, J., & Tong, T. (2014). Estimating the sample mean and standard deviation from the sample size, median, range and/or interquartile range. *BMC Medical Research Methodology, 14*, 135.
- White, H. (1980). A heteroskedasticity-consistent covariance matrix estimator and a direct test for heteroskedasticity. *Econometrica, 48*(4), 817–838.
- Yule, G. U. (1900). On the association of attributes in statistics. *Philosophical Transactions of the Royal Society of London, Series A, 194*, 257–319.
- Yule, G. U. (1912). On the methods of measuring association between two attributes. *Journal of the Royal Statistical Society, 75*(6), 579–642.
- Yusuf, S., Peto, R., Lewis, J., Collins, R., & Sleight, P. (1985). Beta blockade during and after myocardial infarction: An overview of the randomized trials. *Progress in Cardiovascular Diseases, 27*(5), 335–371.

---

## Citation

If you use FOSMA in published work, please cite:

> Michael, R. B. (2027). *Free and Open-Source Meta-Analysis (FOSMA): a browser-based meta-analysis tool* (Version 1.15.0). Zenodo. https://doi.org/10.5281/zenodo.20470389

This DOI covers all versions and resolves to the latest. To cite one exact version, use its own DOI from the Zenodo page (v1.0.0: `10.5281/zenodo.20470390`).

BibTeX:

```bibtex
@software{michael2027fosma,
  author    = {Michael, R. B.},
  title     = {Free and Open-Source Meta-Analysis ({FOSMA}): a browser-based meta-analysis tool},
  year      = {2027},
  version   = {1.15.0},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.20470389},
  url       = {https://doi.org/10.5281/zenodo.20470389}
}
```

---

## Conflict of interest and funding

The author declares no conflicts of interest. This work received no external funding.

---

## License

MIT
