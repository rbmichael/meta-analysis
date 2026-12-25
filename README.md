# Meta-Analysis

[![Tests](https://github.com/rbmichael/meta-analysis/actions/workflows/test.yml/badge.svg)](https://github.com/rbmichael/meta-analysis/actions/workflows/test.yml)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.20470389.svg)](https://doi.org/10.5281/zenodo.20470389)

A browser-based meta-analysis tool. No installation, no server, no dependencies beyond a modern browser. All computation runs locally in JavaScript.

---

## Reproducibility

All numerical results are cross-validated against [metafor](https://github.com/wviechtb/metafor) (R). The pipeline:

1. `Rscript scripts/generate.R` — runs 150 named R/metafor blocks and writes `benchmark_reference.json`. `Rscript scripts/crosscheck.R` adds metafor results for random data and 24 published datasets, which the test suite also checks; `Rscript scripts/crosscheck_glmm.R` does the same for the GLMM, and `Rscript scripts/crosscheck_glmm_reg.R` for meta-regression with a GLMM. The suite also checks the app against the results reported by 29 published meta-analyses ([`docs/published-results.md`](docs/published-results.md)).
2. `node scripts/diff_benchmarks.mjs` — compares every block against `js/tests/benchmarks.js` within documented tolerances. Exit 0 = all match.
3. `node scripts/run_tests.mjs` — full test suite (benchmarks, unit tests, export-parity, plot smoke tests). Exit 0 required before every release.

`comparisons/` contains six R scripts (`compare.R`, `compare_mv.R`, `compare_regression.R`, `compare_robust.R`, `compare_selection.R`, `compare_influence.R`) and 71 annotated result snapshots covering all major analysis paths. Any reviewer with R + metafor can re-run them independently. See [`comparisons/scripts/README.md`](comparisons/scripts/README.md) for the coverage table and invocation reference.

Known formula divergences from metafor are listed with bounded tolerances in [`docs/benchmark-data.md`](docs/benchmark-data.md). There are no silent disagreements.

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
| Generic | Pre-computed *yᵢ* / *vᵢ* (GENERIC) |

### Heterogeneity

- **τ² estimators:** REML (default), DerSimonian-Laird (DL), Paule-Mandel (PM), Empirical Bayes (EB), Paule-Mandel Median (PMM), Generalised Q Median (GENQM), Maximum Likelihood, Hunter-Schmidt, Hedges, Sidik-Jonkman, Generalized Q (GENQ), Iterated DL (DLIT), Hunter-Schmidt corrected (HSk), Square-root GENQ (SQGENQ), EBLUP (= REML) — 15 options
- **Pooling methods:** Inverse-variance (default; RE and FE); **Mantel-Haenszel** (OR, RR, RD) and **Peto one-step** (OR only) — fixed-effects pooling that operates directly on cell counts and handles single-zero cells without a continuity correction
- **Generalized linear mixed model (GLMM)** (OR, IRR, PLO, IR) — pools the numbers of events with their exact distribution (hypergeometric, binomial or Poisson) and normally distributed true effects, by maximum likelihood, without a continuity correction; CI normal, *t* or profile likelihood; also in subgroups, leave-one-out, cumulative analysis and meta-regression (Stijnen et al. 2010)
- **CI methods:** Normal/Wald, Knapp-Hartung, *t*-distribution, Profile Likelihood (requires REML, ML or the GLMM)
- **Common Language Effect Size (CLES)** — shown for SMD-family types (SMD, SMDH, SMD_paired, SMD1, SMCC); CLES = Φ(d / √2) = probability that a randomly drawn score from group 1 exceeds group 2; 95% CI from the RE CI endpoints (McGraw & Wong 1992)
- **Heterogeneity statistics:** Cochran's *Q*, *I*², *H*², τ², 95% prediction interval (Higgins 2009, *t*\_{*k*−2})
- **Confidence intervals on heterogeneity:** Profile-likelihood CIs for τ², *I*², *H*²
- **Profile likelihood plot for τ²** — full likelihood surface with LRT-based 95% CI; x-axis toggles between τ² and τ; available for ML and REML only

### Publication bias

- **Egger's regression** — intercept test for funnel plot asymmetry
- **Begg's rank correlation** — Kendall's τ_b with tie correction
- **FAT-PET / PET-PEESE** — funnel asymmetry test, precision-effect test, and the two-stage PET-PEESE correction (Stanley & Doucouliagos 2014); when PET finds an effect (intercept, one-sided p < .10) the PEESE intercept is highlighted as the corrected effect estimate, otherwise the PET intercept; the PEESE regression line is overlaid on the contour-enhanced funnel plot
- **Harbord's test** — score-based Egger variant for binary OR studies; avoids inflated Type I error when effect size and SE share cell-count information (Harbord et al. 2006)
- **Peters' test** — WLS regression on 1/*N*, testing the slope; weights are events × non-events / *N* for 2×2 tables; works with any effect type where total *N* is available; preferred over Egger for OR/RR (Peters et al. 2006)
- **Deeks' test** — funnel-asymmetry test for diagnostic accuracy (DOR) studies using effective sample size as the precision surrogate and testing the slope; 0.5 is added to all cells if any study has a zero cell (Deeks et al. 2005)
- **Rücker's test** — arcsine-transformation Egger variant for binary outcomes with better-controlled Type I error; also with a τ² term for effects that vary between studies, which its authors then prefer (Rücker et al. 2008; Thompson & Sharp 1999)
- **Test of Excess Significance (TES)** — compares the observed number of significant studies (O) with the number expected (E) from their power, averaged over the estimated distribution of true effects N(μ̂_FE, τ²); exact one-sided p; p < .10 flags excess significance (Ioannidis & Trikalinos 2007; Stanley et al. 2021)
- **WAAP-WLS** — Weighted Average of Adequately Powered studies; restricts pooling to studies with ≥ 80% power to detect the FE estimate; all studies are used if fewer than two qualify; unrestricted WLS, so the CI allows for heterogeneity; a WAAP near zero with a large RE estimate is a sign of publication bias (Stanley et al. 2017)
- **Henmi-Copas bias-robust CI** — confidence interval robust to publication bias; always uses DL τ² and FE weights; centred on the FE estimate with CI width determined by numerical integration over the conditional distribution of Q; wider than the standard RE CI when small-study effects are present (Henmi & Copas 2010)
- **Fail-safe N** — Rosenthal and Orwin estimators
- **Trim-and-fill** (L0, R0, Q0 estimators) — imputes missing studies and reports the adjusted pooled estimate; estimator selectable in the UI
- **Funnel plot** — standard or contour-enhanced (p-value regions at α = .10, .05, .01)
- **Selection model (Vevea-Hedges step function)** — ω-weighted likelihood model for publication bias; MLE mode (k ≥ 8) estimates selection weights jointly with μ and τ²; moderate and severe fixed-ω functions for sensitivity analysis (Vevea & Woods 2005) or your own weights, from k ≥ 3; one-sided selection can favour positive or negative effects
- **Continuous selection models** (k ≥ 4) — four smooth weight functions estimated by ML with LRT against unweighted RE: half-normal e<sup>−δp²</sup> (Preston et al. 2004), power (1−p)<sup>δ</sup>, negative exponential e<sup>−δp</sup>, beta p<sup>a−1</sup>(1−p)<sup>b−1</sup>

### P-value analyses

- **P-curve** — distribution of significant p-values; right-skew and flatness tests on the full and half curve, with the authors' verdict rule
- **P-uniform** — effect size estimate corrected for publication bias and bias test, using the significant p-values in one direction

### Sensitivity and influence

- **Leave-one-out analysis** — flags studies whose omission would flip statistical significance
- **Influence diagnostics table** — Cook's distance, DFBETA, DFFITS, covariance ratio, hat values (*h*ᵢ), standardised residuals, Δτ²
- **Influence plot** — per-study leverage and influence visualised
- **BLUPs** — per-study Empirical Bayes shrunken estimates with CIs; visualises shrinkage toward μ̂ (shown when τ² > 0)
- **Baujat plot** — heterogeneity contribution vs. overall influence; identifies problematic studies
- **Normal Q-Q plot** — normal probability plot of internally standardised residuals; assesses the normality assumption of the RE distribution
- **Radial (Galbraith) plot** — precision (1/seᵢ) vs. standardised effect (yᵢ/seᵢ); regression line through origin has slope = FE pooled estimate; dashed ±2 band; orange outliers; right axis shows effect-size scale
- **L'Abbé plot** — treatment vs. control event rate per study (binary outcomes: OR, RR, RD); reveals treatment × baseline-risk interactions
- **GOSH plot** — fixed-effects pooled estimate and I² for every non-empty subset of studies; exact enumeration for k ≤ 15, random-sampled for k ≤ 30 (default 50 000 subsets)
- **Estimator comparison** — runs all τ² estimators side-by-side for a given dataset
- **Cumulative meta-analysis** — adds studies in user-selected order (input order, precision ascending/descending, effect size ascending/descending)

### Dependent effect sizes

When a primary study contributes multiple effect sizes (different outcomes, subgroups, or time points) three complementary approaches are available. All are activated automatically when a non-blank **Cluster ID** is entered for any row:

| Method | What changes | User parameter |
|---|---|---|
| **Cluster-robust SE** | SE only (point estimate unchanged); sandwich estimator with correction C/(C − p) and a t-distribution, as in metafor's `robust()` | — |
| **RVE (Robust Variance Estimation)** | Separate WLS estimator using a working covariance model; CR1 sandwich SE | ρ — assumed within-cluster correlation (default 0.80) |
| **Three-Level Meta-Analysis** | Explicit variance decomposition: σ²_within (level-2) and σ²_between (level-3); REML via BFGS | — |

With a GLMM, RVE and the three-level model are not available, and neither the pooled result nor the meta-regression has a cluster-robust SE.

The three-level model fits the marginal covariance Σ<sub>i</sub> = diag(v<sub>ij</sub> + σ²<sub>within</sub>) + σ²<sub>between</sub>·**1**·**1**ᵀ per cluster and reports decomposed I²<sub>within</sub> and I²<sub>between</sub>.

### Multivariate meta-analysis

A dedicated **Multivariate** mode jointly synthesises P ≥ 2 correlated outcomes from the same studies. Within-study covariance is imputed via the constant-ρ `vcalc` formula (V_jk = ρ·√v_j·√v_k). Between-study heterogeneity is modelled through a P×P matrix Ψ with three structures:

| Ψ structure | Parameters | Description |
|---|---|---|
| **CS** (compound symmetry) | 2 | Shared τ² and between-study correlation |
| **Diag** (diagonal) | P | Independent τ²_p per outcome; zero between-study correlation |
| **UN** (unstructured) | P(P+1)/2 | Full Cholesky-parameterised Ψ |

Estimation by REML or ML via BFGS. Optional meta-regression adds common moderator slopes. Reports per-outcome pooled estimates, Ψ̂, per-outcome I² (from all studies and their correlations, as on metafor's website), Q_E (residual heterogeneity), Q_M (omnibus moderator test), AIC/BIC, and per-outcome forest plots.

**CI method:** Normal (z) or t-distribution (df = n − q, where n = observations and q = fixed-effect parameters). The t-method widens CIs and converts Q_M to an F(q, df) test; recommended when the number of studies is small. Equivalent to `rma.mv(test = "t")` in metafor. Based on Berkey et al. (1998) and Jackson, Riley & White (2011).

### Meta-regression

Continuous and categorical moderators. Multiple moderators may be added simultaneously. Results include coefficients, standard errors, *z*/*t* statistics, *p*-values, *R*² (proportion of heterogeneity explained), and model-fit indices (AIC, BIC, log-likelihood) for comparing competing models. Bubble plots are generated per continuous moderator.

**With a GLMM** (OR, IRR, PLO, IR) the meta-regression is a generalized linear mixed model of the numbers of events, fitted by maximum likelihood without a continuity correction, as `rma.glmm(mods = )` in metafor (`model = "CM.EL"` for OR and IRR). *Q*_E and the per-moderator LRTs are likelihood ratio tests, *R*² compares τ² with that of a GLMM without moderators on the same studies, and AIC/BIC can only be compared between GLMM regressions on the same studies. There are no standardized residuals, no cluster-robust SE and no permutation test, and bubble sizes show precision, not weights. If a coefficient would be infinite or the model does not converge, the app says so and gives no numbers. Scale moderators (location-scale model) use inverse variance with ML.

**Non-linear transforms** (Poly², Poly³, RCS 3–5 knots) are available via the moderator transform dropdown. For values far from 0, such as a year, polynomial terms are centred automatically.

**Interaction terms** — when 2+ moderators are present, an *Interaction terms* row lets you add an A×B term from two existing moderators. Product columns are computed automatically (continuous×continuous → 1 column x₁·x₂; continuous×categorical → k−1 columns; categorical×categorical → (j−1)×(k−1) columns). Main effects are retained automatically, and each interaction gets its own Wald QM and LRT in the per-term table.

**Per-moderator tests** — when 2+ moderators are present, each moderator is tested individually via both a **Wald QM** statistic and a **Likelihood Ratio Test (LRT)**. LRT = 2·(LL_ML,full − LL_ML,reduced) ~ χ²(df); with a τ² estimator it always uses ML internally, whichever is selected, since REML log-likelihoods cannot be compared across different fixed-effect structures. LRT is generally preferred over Wald in small samples.

**Multiple comparison correction** — Bonferroni or Holm adjustment of per-moderator omnibus QM p-values when m ≥ 2 moderators are tested simultaneously. Adjusted p-values displayed alongside raw values in the per-moderator tests table. Matches `p.adjust(method="bonferroni"/"holm")` in R (Holm, 1979).

**Coefficient covariance matrix export** — when ≥ 2 moderators are present, a *Download vcov CSV* button exports the full p×p covariance matrix of estimated coefficients (rows and columns labelled by predictor name). Off-diagonal entries are required for custom contrasts and for replicating SE calculations externally.

**Custom contrasts** — test any linear combination of coefficients H₀: L·β = 0, where L is a weight vector you supply (one weight per model term). SE = √(L′VL) using the full variance–covariance matrix. Typical use: set +1 and −1 on two categorical levels to directly compare them.

**Permutation tests** — after running meta-regression, click *Run permutation test* to compute non-parametric p-values for the omnibus Q_M and per-moderator Q_M statistics. Shuffles moderator values across studies, estimating τ² again each time, to build the null distribution. Recommended when k < 20 where parametric χ²/F approximations may be anti-conservative (Higgins & Thompson, 2004). Runs in a Web Worker with progress bar; equivalent to `metafor::permutest(res, iter=999)`. Not available with a GLMM.

**Location-scale model** — add scale moderators (log τ² = Zγ) to model heterogeneity simultaneously with the mean effect. Each study gets its own τ̂²ᵢ = exp(Zᵢγ̂). Estimated by ML via profile likelihood, with a warning if a wider search finds a solution that fits clearly better. Equivalent to `rma(..., scale = ~ ..., method = "ML")` in metafor, also with the t and Knapp-Hartung methods (Viechtbauer & López-López, 2022).

### Subgroup analysis

Studies can be assigned to named groups via the Group column. Pooled estimates are reported within each subgroup alongside Q_between, degrees of freedom, and the between-group p-value.

### Risk of bias

A built-in RoB assessment panel accepts user-defined domains and Low / Some concerns / High / No information ratings per study. Results are visualised as a traffic light plot (per-study) and a summary bar chart (per-domain).

### Bayesian meta-analysis

Conjugate normal-normal random-effects model fit by numerical integration over τ — no MCMC, no external libraries. Prior on μ: N(μ₀, σ_μ²); prior on τ: HalfNormal(σ_τ). Because the prior on μ is conjugate given τ, the marginal posterior of μ is an analytic mixture of normals. Reports posterior mean and 95% credible interval for μ (overall effect) and τ (heterogeneity SD), plus posterior density plots for both parameters. Diffuse priors recover the REML random-effects estimate.

- **Bayes Factor BF₁₀** — tests H₁: μ ≠ 0 vs H₀: μ = 0 as the ratio of the marginal likelihoods, which equals the Savage-Dickey density ratio. Reported alongside log(BF₁₀) and a Jeffreys (1961) verbal interpretation (Anecdotal / Moderate / Strong / Very strong / Decisive for H₁ or H₀).
- **Prior sensitivity analysis** — loops the Bayesian model over a 3 × 3 grid of (σ_μ, σ_τ) pairs ({0.5, 1, 2} × {0.25, 0.5, 1}, nine combinations) and tabulates the posterior mean μ, credible interval, and BF₁₀ for each. Triggered by the *Prior Sensitivity* button. Robust conclusions are stable across the grid.

---

## Plots

All plots export as SVG, PNG, or TIFF. Log-scale effect types label the axis in the display scale (e.g. OR, RR). A single **Plot style** dropdown applies a visual preset (App default, Cochrane, JAMA, Black & white) to every plot simultaneously; journal presets have fixed colours on white; App default follows light or dark mode, except in Word reports and Print / PDF, which are always light.

| Plot | Description |
|---|---|
| Forest plot | Study CIs + pooled diamond(s). Toggle FE only, RE only, or both. Paginated for large datasets. |
| Funnel plot | Effect vs. SE with Egger regression line. Toggle between standard and contour-enhanced modes. |
| Influence plot | Per-study leverage and Cook's distance in a scatter plot. |
| BLUPs | Dual caterpillar: observed yi (gray) vs. shrunken BLUP (accent) per study. Shrinkage lines, hover tooltips. Only when τ² > 0. |
| Baujat plot | Scatter of heterogeneity contribution vs. overall influence; quadrant guides at the mean. |
| Normal Q-Q plot | Normal probability plot of standardised residuals from the RE model. Reference line through Q1/Q3. Orange = potential outliers (|z| > 2). |
| Radial (Galbraith) plot | Precision (1/seᵢ) vs. standardised effect (yᵢ/seᵢ). Solid line through origin: slope = FE pooled estimate. Dashed ±2 band. Orange = outliers. Right axis: effect-size scale. |
| L'Abbé plot | Treatment vs. control event rate per study (binary outcomes). Reference diagonal = no effect; solid curve = pooled estimate. |
| Cumulative forest plot | Cumulative pooled estimate as studies are added in sequence. Log axis for ratios. Paginated. |
| Cumulative funnel plot | Funnel view at each cumulative step; slider-controlled. |
| Orchard plot | Effect estimates as dots sized by precision, with RE diamond, CI and prediction interval; with subgroups, the estimate and CI of each group. |
| Caterpillar plot | Studies sorted by effect size with 95% CIs; group colour-coding. Paginated. |
| P-curve | Distribution of significant p-values with right-skew and flat tests. |
| P-uniform | Publication-bias-corrected effect size estimate. |
| RoB traffic light | Per-study, per-domain risk-of-bias ratings as a colour-coded grid. |
| RoB summary | Stacked bar chart showing domain-level rating distributions. |
| GOSH plot | Fixed-effects μ̂ and I² for every non-empty subset of studies. Exact for k ≤ 15; sampled for k ≤ 30. |
| Profile likelihood (τ²) | Profile log-likelihood curve for τ² with LRT-based 95% CI. x-axis toggles between τ² and τ. ML/REML only. |
| Bayesian posterior (μ) | Marginal posterior density of the overall effect μ with 95% credible interval shaded. |
| Bayesian posterior (τ) | Marginal posterior density of the heterogeneity SD τ with 95% credible interval shaded. |
| Bubble plots | Meta-regression fit per continuous moderator, bubbles sized by weight (with a GLMM, by precision, 1/vᵢ). |

---

## Data input

- **Manual entry** — inline editable table; rows validate on input with per-field error highlighting and a message that says what is missing or wrong; rows in which nothing is typed are ignored; reorder rows by drag-and-drop or Alt+↑ / Alt+↓
- **CSV import** — auto-detects delimiter and effect type from column headers; reads UTF-8, UTF-16 and Windows-1252 files; shows a preview panel with column-mapping controls, and what cannot be read, before committing
- **Session save / load** — full application state (data, settings, moderators, RoB ratings) serialised to JSON
- **Auto-save** — the work is saved in the browser (`localStorage`) and restored on the next load; the page says when it cannot save, or when another tab has saved other work
- **Undo** — for clearing, importing, loading a session and removing rows, moderators and risk-of-bias domains; a change of effect type keeps what was typed
- **Cluster ID column** — optional study identifier for dependent effect sizes (e.g. multiple outcomes or subgroups from the same trial); activates cluster-robust SE, RVE, and three-level meta-analysis sections in the results panel

CSV column names match the input fields for each effect type (e.g. `m1,sd1,n1,m2,sd2,n2` for MD; `a,b,c,d` for OR). A `Study` column with the study names is optional but recommended. A `Group` column assigns studies to subgroups, a `Cluster` column to clusters. Every other named column becomes a moderator.

---

## Output and export

- **HTML report** — self-contained document with all results tables and plots embedded as inline SVG
- **Word (.docx)** — exports all results tables and plots to a Word document via OOXML/JSZip; no server required
- **PDF** — print-to-PDF via the browser print dialog
- **SVG / PNG / TIFF** — individual plot export from the plot toolbar
- All tables use **APA 7th edition style** — no vertical lines, merged CI columns, *Note* paragraphs

---

## Interface

- **Three-panel layout** — Input, Results, and Guide tabs
- **Collapsible "Advanced settings"** — advanced Input options (moderators, RoB domains, cluster ID, Bayesian priors) tucked behind a disclosure element to keep the default view uncluttered
- **Collapsible results sections** — sections are collapsed by default; only core results and the forest plot are open on load, reducing visual overwhelm on large analyses
- **Light and dark themes** — follows system preference by default; toggle available in the settings bar
- **In-app methodology guide** — reference documentation for every statistical method in the tool, accessible from the Guide tab or via contextual help buttons (?) throughout the interface
- **First-visit onboarding tour** — a three-step inline tour (effect type → columns → Run) fires automatically on first visit; dismissed with Skip or Esc, and replayable from the About tab

---

## Usage

**Tested browsers:** Chrome ≥ 90, Firefox ≥ 90, Safari ≥ 15, Edge ≥ 90. The app uses ES modules and Web Workers; older browsers are not supported.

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

- Agresti A (1980). Generalized odds ratios for ordinal data. *Biometrics*, 36(1), 59–67.
- Akaike H (1974). A new look at the statistical model identification. *IEEE Trans Autom Control*, 19(6), 716–723.
- Berkey CS, Hoaglin DC, Antczak-Bouckoms A, Mosteller F, Colditz GA (1998). Meta-analysis of multiple outcomes by regression with random effects. *Stat Med*, 17(22), 2537–2550.
- Blom G (1958). *Statistical Estimates and Transformed Beta-Variables*. Wiley.
- Bonett DG (2002). Sample size requirements for testing and estimating coefficient alpha. *J Educ Behav Stat*, 27(4), 335–340.
- Borenstein M, Hedges LV, Higgins JPT, Rothstein HR (2009). *Introduction to Meta-Analysis*. Wiley.
- Burnham KP, Anderson DR (2002). *Model Selection and Multimodel Inference* (2nd ed.). Springer.
- Cheung MWL (2014). Modeling dependent effect sizes with three-level meta-analyses: A structural equation modeling approach. *Psychol Methods*, 19(2), 211–229.
- Citkowicz M, Vevea JL (2017). A parsimonious weight function for modeling publication bias. *Psychol Methods*, 22(1), 28–41.
- Deeks JJ, Macaskill P, Irwig L (2005). The performance of tests of publication bias and other sample size effects in systematic reviews of diagnostic test accuracy was assessed. *J Clin Epidemiol*, 58(9), 882–893.
- DerSimonian R, Laird N (1986). Meta-analysis in clinical trials. *Controlled Clinical Trials*, 7, 177–188.
- Feldt LS (1965). The approximate sampling distribution of Kuder-Richardson reliability coefficient twenty. *Psychometrika*, 30(3), 357–370.
- Francis G (2013). Replication, statistical consistency, and publication bias. *J Math Psychol*, 57(5), 153–169.
- Galbraith RF (1988). Graphical display of estimates having differing standard errors. *Technometrics*, 30(3), 271–281.
- Gelman A, Carlin JB, Stern HS, Dunson DB, Vehtari A, Rubin DB (2013). *Bayesian Data Analysis* (3rd ed.). CRC Press.
- Hakstian AR, Whalen TE (1976). A k-sample significance test for independent alpha coefficients. *Psychometrika*, 41(2), 219–231.
- Harbord RM, Egger M, Sterne JAC (2006). A modified test for small-study effects in meta-analyses of controlled trials with binary endpoints. *Stat Med*, 25(20), 3443–3457.
- Harrell FE Jr (2015). *Regression Modeling Strategies* (2nd ed.). Springer.
- Harville DA (1977). Maximum likelihood approaches to variance component estimation and to related problems. *J Am Stat Assoc*, 72(358), 320–338.
- Hedges LV (1981). Distribution theory for Glass's estimator of effect size and related estimators. *Journal of Educational Statistics*, 6(2), 107–128.
- Hedges LV, Olkin I (1985). *Statistical Methods for Meta-Analysis*. Academic Press.
- Hedges LV, Tipton E, Johnson MC (2010). Robust variance estimation in meta-regression with dependent effect size estimates. *Res Synth Methods*, 1, 39–65.
- Henmi M, Copas JB (2010). Confidence intervals for random effects meta-analysis and robustness to publication bias. *Stat Med*, 29(29), 2969–2983.
- Higgins JPT, Thompson SG (2002). Quantifying heterogeneity in a meta-analysis. *Stat Med*, 21(11), 1539–1558.
- Higgins JPT, Thompson SG (2004). Controlling the risk of spurious findings from meta-regression. *Stat Med*, 23(11), 1663–1682.
- Higgins JPT, Thompson SG, Spiegelhalter DJ (2009). A re-evaluation of random-effects meta-analysis. *J R Stat Soc A*, 172, 137–159.
- Holm S (1979). A simple sequentially rejective multiple test procedure. *Scand J Stat*, 6(2), 65–70.
- Ioannidis JPA (2013). Clarifications on the application and interpretation of the test for excess significance and its extensions. *J Math Psychol*, 57(5), 184–187.
- Ioannidis JPA, Trikalinos TA (2007). An exploratory test for an excess of significant findings. *Clin Trials*, 4(3), 245–253.
- Jackson D, Law M, Stijnen T, Viechtbauer W, White IR (2018). A comparison of seven random-effects models for meta-analyses that estimate the summary odds ratio. *Stat Med*, 37(7), 1059–1085.
- Jackson D, Riley R, White IR (2011). Multivariate meta-analysis: Potential and promise. *Stat Med*, 30(20), 2481–2498.
- Jeffreys H (1961). *Theory of Probability* (3rd ed.). Oxford University Press.
- Knapp G, Hartung J (2003). Improved tests for a random effects meta-regression with a single covariate. *Stat Med*, 22, 2693–2710.
- Kraemer HC (1975). On estimation and hypothesis testing problems for correlation coefficients. *Psychometrika*, 40(4), 473–485.
- Lajeunesse MJ (2015). Bias and correction for the log response ratio in ecological meta-analysis. *Ecology*, 96(8), 2056–2063.
- Mantel N, Haenszel W (1959). Statistical aspects of the analysis of data from retrospective studies of disease. *J Natl Cancer Inst*, 22, 719–748.
- McGraw KO, Wong SP (1992). A common language effect size statistic. *Psychol Bull*, 111(2), 361–365.
- Morris CN (1983). Parametric empirical Bayes inference: Theory and applications. *J Am Stat Assoc*, 78(381), 47–55.
- Morris SB (2008). Estimating effect sizes from pretest-posttest-control group designs. *Org Res Methods*, 11, 364–386.
- Olkin I, Dahabreh IJ, Trikalinos TA (2012). GOSH — a graphical display of study heterogeneity. *Res Synth Methods*, 3(3), 214–223.
- Olkin I, Pratt JW (1958). Unbiased estimation of certain correlation coefficients. *Ann Math Stat*, 29(1), 201–211.
- Paule RC, Mandel J (1982). Consensus values and weighting factors. *J Res Natl Bur Stand*, 87, 377–385.
- Pearson K (1900). Mathematical contributions to the theory of evolution. VII. On the correlation of characters not quantitatively measurable. *Phil Trans R Soc Lond A*, 195, 1–47.
- Peters JL, Sutton AJ, Jones DR, Abrams KR, Rushton L (2006). Comparison of two methods to detect publication bias in meta-analysis. *JAMA*, 295(6), 676–680.
- Peto R, Pike MC, Armitage P, et al. (1976). Design and analysis of randomized clinical trials requiring prolonged observation of each patient. *Br J Cancer*, 34, 585–612.
- Preston C, Ashby D, Smyth R (2004). Adjusting for publication bias: modelling the selection process. *J Eval Clin Pract*, 10(2), 313–322.
- Riley RD, Abrams KR, Lambert PC, Sutton AJ, Thompson JR (2007). An evaluation of bivariate random-effects meta-analysis for the joint synthesis of two correlated outcomes. *Stat Med*, 26(1), 78–97.
- Rücker G, Schwarzer G, Carpenter J (2008). Arcsine test for publication bias in meta-analyses with binary outcomes. *Stat Med*, 27(5), 746–763.
- Schwarz G (1978). Estimating the dimension of a model. *Ann Stat*, 6(2), 461–464.
- Senior AM, Viechtbauer W, Nakagawa S (2020). Revisiting and expanding the meta-analysis of variation: The log coefficient of variation ratio. *Res Synth Methods*, 11(4), 553–567.
- Simonsohn U, Nelson LD, Simmons JP (2014). P-curve: A key to the file-drawer. *J Exp Psychol Gen*, 143(2), 534–547.
- Simonsohn U, Simmons JP, Nelson LD (2015). Better p-curves: Making p-curve analysis more robust to errors, fraud, and ambitious p-hacking, a reply to Ulrich and Miller (2015). *J Exp Psychol Gen*, 144(6), 1146–1152.
- Stanley TD (2017). Limitations of PET-PEESE and other meta-analysis methods. *Soc Psychol Personal Sci*, 8(5), 581–591.
- Stanley TD, Doucouliagos H (2014). Meta-regression approximations to reduce publication selection bias. *Res Synth Methods*, 5(1), 60–78.
- Stanley TD, Doucouliagos H (2017). Neither fixed nor random: Weighted least squares meta-regression. *Res Synth Methods*, 8(1), 19–42.
- Stanley TD, Doucouliagos H, Ioannidis JPA (2017). Finding the power to reduce publication bias. *Stat Med*, 36(10), 1580–1598.
- Stanley TD, Doucouliagos H, Ioannidis JPA, Carter EC (2021). Detecting publication selection bias through excess statistical significance. *Res Synth Methods*, 12(6), 776–795.
- Stijnen T, Hamza TH, Özdemir P (2010). Random effects meta-analysis of event outcome in the framework of the generalized linear mixed model with applications in sparse data. *Stat Med*, 29(29), 3046–3067.
- Stone CJ, Koo C-Y (1985). Additive splines in statistics. *ASA Proceedings of the Statistical Computing Section*, 45–48.
- Thompson SG, Sharp SJ (1999). Explaining heterogeneity in meta-analysis: a comparison of methods. *Stat Med*, 18(20), 2693–2708.
- van Aert RCM, Wicherts JM, van Assen MALM (2016). Conducting meta-analyses based on p values: Reservations and recommendations for applying p-uniform and p-curve. *Perspect Psychol Sci*, 11(5), 713–729.
- van Assen MALM, van Aert RCM, Wicherts JM (2015). Meta-analysis using effect size distributions of only statistically significant studies. *Psychol Methods*, 20(3), 293–309.
- Van den Noortgate W, López-López JA, Marín-Martínez F, Sánchez-Meca J (2013). Three-level meta-analysis of dependent effect sizes. *Behav Res Methods*, 45(2), 576–594.
- Vevea JL, Hedges LV (1995). A general linear model for estimating effect size in the presence of publication bias. *Psychometrika*, 60(3), 419–435.
- Vevea JL, Woods CM (2005). Publication bias in research synthesis: Sensitivity analysis using a priori weight functions. *Psychol Methods*, 10(4), 428–443.
- Viechtbauer W (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. *J Educ Behav Stat*, 30, 261–293.
- Viechtbauer W (2007). Confidence intervals for the amount of heterogeneity in meta-analysis. *Stat Med*, 26(1), 37–52.
- Viechtbauer W (2010). Conducting meta-analyses in R with the metafor package. *J Stat Softw*, 36(3), 1–48.
- Viechtbauer W, Cheung MWL (2010). Outlier and influence diagnostics for meta-analysis. *Res Synth Methods*, 1(2), 112–125.
- Viechtbauer W, López-López JA (2022). Location-scale models for meta-analysis. *Res Synth Methods*, 13(6), 697–715.
- Wagenmakers EJ, Lodewyckx T, Kuriyal H, Grasman R (2010). Bayesian hypothesis testing for psychologists: A tutorial on the Savage-Dickey method. *Cogn Psychol*, 60(3), 158–189.
- Yule GU (1900). On the association of attributes in statistics. *Phil Trans R Soc Lond A*, 194, 257–319.
- Yule GU (1912). On the methods of measuring association between two attributes. *J R Stat Soc*, 75(6), 579–642.

---

## Citation

If you use FOSMA in published work, please cite:

> Michael, R. B. (2026). *Free and Open-Source Meta-Analysis (FOSMA): a browser-based meta-analysis tool* (Version 1.7.0). Zenodo. https://doi.org/10.5281/zenodo.20470389

This DOI covers all versions and resolves to the latest. To cite one exact version, use its own DOI from the Zenodo page (v1.0.0: `10.5281/zenodo.20470390`).

BibTeX:

```bibtex
@software{michael2026fosma,
  author    = {Michael, R. B.},
  title     = {Free and Open-Source Meta-Analysis ({FOSMA}): a browser-based meta-analysis tool},
  year      = {2026},
  version   = {1.7.0},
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
