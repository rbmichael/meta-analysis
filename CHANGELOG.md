# Changelog

All notable changes to FOSMA are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/).

---

## [1.16.0] — 2027-01-02

### Added
- **Study contributions** in Network mode: the share of each study in each estimate, as its share of the variance (Riley et al., 2018), in a table against the reference and in a CSV file of every comparison of two treatments. They are not the numbers of CINeMA or of netmeta's `netcontrib()`, which follow the flow of evidence.
- **Q of each design** in Network mode: the heterogeneity within each design, and the inconsistency between designs that is left without it (Krahn et al., 2013).
- **Leave-one-out** in Network mode: for each study, τ², I², the test of inconsistency and the comparison that changes most without it, with a note where a treatment is lost or the network falls apart.
- **Rank probabilities and rankogram** in Network mode: the probability of each rank for every treatment, simulated with a fixed seed, as a table and as a plot with SVG, PNG and TIFF export (Salanti et al., 2011), if it is chosen which values are better. The P-scores are now labelled as equal to SUCRA.
- **Reports and help:** all of these are in the HTML, Word and PDF reports, with their references; new guide topics and help texts, and a part of the [tutorial](docs/tutorial.md).
- **Published results:** the app is now also checked against the study weights of a network in Riley et al. (2018) and the Q of each design in Krahn et al. (2013), which makes 41 published meta-analyses.

### Fixed
- **Network mode, two treatments:** the heterogeneity results (τ² of DerSimonian and Laird, I²) were wrong if the SE of one study was vastly smaller than all others, because of rounding: by a few millionths at a million times, by up to 7% in our tests at 100 million times. Ordinary data give the same results as before.

---

## [1.15.0] — 2027-01-02

### Added
- **Network meta-analysis from reported effects:** beside study arms, Network mode now takes one row per comparison: the effect of one treatment against another with its 95% CI or its SE, for the hazard ratio, odds ratio, risk ratio, risk difference, rate ratio, mean difference and standardized mean difference. **Hazard ratios** are new in this mode and can only be entered this way. A study with three treatments or more needs a row for every pair of them; the SEs give the correlation of its comparisons. A study that cannot be used is named, with the reason, and a study whose effects do not fit together well is used with a message to check it.
- **CSV files and sessions** for reported effects: import and export of files with one row per comparison; a column named after the measure (`hr`, `or`, …) sets it. A session keeps the study arms and the reported effects.
- **Confidence intervals of τ² and I²** in Network mode (Q-profile), on screen and in the reports.
- **Comparison-adjusted funnel plot** in Network mode, for the comparisons with the reference or for all of them, with Egger’s test and a robust SE that allows for studies with several points, or the reason why there is no test. Also in the HTML, Word and PDF reports.
- **Help and checks:** new guide topics and help texts, a part of the [tutorial](docs/tutorial.md) on hazard ratios and the funnel plot, and the network meta-analysis of Senn et al. (2013), as analyzed by Rücker & Schwarzer (2015), now also checked from its reported effects.

### Changed
- **Import preview in Network mode:** it says what an import changes, for example that the rows of the other kind of data are kept but not shown.

### Fixed
- **Import button:** for a file that cannot be imported, the button now looks disabled.

---

## [1.14.0] — 2026-12-30

### Added
- **Network meta-analysis**, in a third mode, **Network**, beside Standard and Multivariate: three or more treatments are compared from direct and indirect evidence, from arm data (one row per study and treatment) for the odds ratio, risk ratio, risk difference, mean difference, standardised mean difference and rate ratio. The model has random effects with one τ² for all comparisons (REML, ML, DL or PM), normal or t intervals and prediction intervals; studies with three arms or more are allowed for. Studies and arms that cannot be used are named, with the reason.
- **Results:** every treatment against a reference that you choose, a league table of all pairs, P-scores (if you say whether small or large values are better), heterogeneity and inconsistency within and between designs with the test of the design-by-treatment interaction model, and direct against indirect evidence for each comparison, with the reason where there is no test.
- **Plots and reports:** a network graph and a forest plot, in every plot style, and HTML, Word and PDF reports with all results, plots and references. The ← and → keys turn the pages of the forest plot whose results are on screen.
- **Data:** a table of its own, import and export of CSV files with one row per arm, saving in sessions and in the browser, and undo. A guide section, help texts and a part of the [tutorial](docs/tutorial.md) explain the method.
- **Published results:** the app is now also checked against the network meta-analyses of Rücker & Schwarzer (2015) and Balduzzi et al. (2023), which makes 39 published meta-analyses.

### Changed
- **Session files** now record the mode. Sessions saved by earlier versions still load in the right mode.

### Fixed
- **Busy computers:** the sign that the app is calculating or making a report could stay away for the whole run, because the work began before the browser had drawn it.
- **Import preview:** the green note that says a file’s columns fit is now dark enough to read in the light theme (contrast 4.0:1 before, at least 4.5:1 now).

---

## [1.13.0] — 2026-12-30

### Added
- **Median with only the width of the IQR:** a study that reports, for example, "median 12 (IQR 5)" without q1 and q3 can now be entered, in the new field **Width of the IQR** of the **±** window or in the CSV columns `iqr` (`iqr_1`, `iqr_2`, `iqr_pre`, `iqr_post`). The SD is estimated from the width (Wan et al., 2014; with minimum and maximum, Shi, Luo et al., 2020). With minimum, median and maximum the mean is estimated as from these three. Without them **the median is taken as the mean, which assumes symmetric data**, and skewness cannot be tested. The width cannot be used for log-normal data, which need q1 and q3 themselves. These studies count as studies with estimated values: dagger in the forest plot, note, result without them, table in both reports. Where the median is taken as the mean, the line below the forest plot, the note and the table say so.
- **CSV files with a column `iqr`:** it is now read as this width if at least one row lacks a mean or SD that the effect type asks for; before, it became a moderator. In a row that also has q1 and q3 it changes nothing if it is q3 − q1; if it is not, the row is left out, with the reason. Rename the column to keep it as a moderator.

### Changed
- **SMD paired, post-test SD:** the cell may now be empty, as the effect type does not use this SD. Before, the study was left out. With a reported post-test mean, a study is also no longer left out if the values entered through **±** give no post-test SD (only a median, n below 5, no spread). A typed SD of 0 or below, or a text, is still an error. A CSV file without the column `sd_post` is now recognised as SMD paired, also if MD paired or SMCC was selected, if it has all other columns (`r` may be lacking too) and does not fit another type as well. MD paired and SMCC still need this SD. No result of a study that was analysed before changes.
- **Black & white plots, groups:** 16 groups can now be told apart, before 10. There are 8 markers (circle, square, triangle, diamond, cross, triangle on its point, a three-armed marker and a bow tie), filled for groups 1 to 8 and hollow for 9 to 16; then they repeat. The first five groups look as before; from the sixth on they look different. This concerns the caterpillar, Baujat and L'Abbé plots and their legends.
- **Cluster-robust results (CR2) with very large clusters** (more than 100 effects) are calculated much faster. With 400 effects in one cluster, an analysis took about 1 to 3.5 s and now takes 0.5 to 0.9 s. The results are the same.

### Fixed
- **Selection models (beta, half-normal, negative exponential, power), standard errors:** the SEs of μ, τ² and the selection parameters (a, b, δ), and so the CI and p-value of μ, are now calculated more exactly. In most datasets only the fifth digit or a later one changes. In datasets with few studies or one very precise study, the old SE could be off by 1 to 10%, in single cases by much more, and sometimes there was none where there is one now. The old SE also depended a little on the order of the studies: in the example that showed it, it was 0.6338 to 0.6343, and is now 0.6340 in every order, as in R. The estimates are the same as before.

## [1.12.0] — 2026-12-29

### Changed
- **Keyboard, plots:** each plot with points is now one Tab stop, so that one press passes it (two if the plot is wider than its place, because a box that scrolls is a stop too); before, every point was a stop, up to 5,000 in a GOSH plot. On a point, → and ↓ go to the next one, ← and ↑ to the one before, Home and End to the first and last, and the tooltip goes with the focus. There ← and → no longer turn the pages of the forest plot, nor do they on a plot that scrolls sideways: they scroll it. Exported plot files and the HTML report have no Tab stops in their plots any more.
- **Cumulative forest plot:** at the right of each step it now prints the confidence interval after the estimate, under the heading "Effect [95% CI]" (with the chosen level), as the forest plot does. This is so on screen, in both reports and in the exported image files.
- **Risk-of-bias plots:** both now have a title with the number of studies. The traffic light shows 30 studies a page, with the domain names and the legend on each, and page buttons below it. A new menu, **Studies per page**, changes the number. Both reports include every page, and an exported image file holds the page that is shown: with **All**, every study. Before, it was one plot, which became very small on paper with many studies.
- **SMD paired:** a post-test SD that would come from skewed quantiles no longer leaves the study out if the post-test mean is reported. The effect type does not use this SD: it is estimated all the same, and the **±** window says that it changes no result.
- **Guide:** the topic of each effect type that needs means or SDs now links to the topic on means and SDs from a median, SE or CI.
- **Forest plot:** a study with a mean or SD that is estimated from the median, quartiles or range now has a dagger (†) after its name, and a line below the plot says what it means. This is so on screen, in both reports and in the exported image files.
- **Reports:** the note of the study table, in the HTML and Word reports, now names every row of the input table that was left out, with the reason. Before, only the screen said so. If the reason is a significant skewness test, the reference list has its paper.
- **CSV import, decimal comma:** if a column has values such as 1,000, which may be meant as a thousand, and none such as 0,512 that shows them to be decimals, the preview now asks to check the separators. The decimal comma stays chosen.
- **CSV import, effect type:** in a file of one group with a median and no mean, columns of an SE or CI beside a column of an effect size (such as `hr`, `or` or `yi`) no longer count towards a type that needs means, as they can belong to that effect. Quartiles and ranges still count.
- **Page buttons:** they look the same below every plot, also in Multivariate mode.

### Fixed
- **Bubble plots:** the text below a partial-residual plot said that the other moderators are held at zero. They are at their weighted mean, as the band always was. The text now says so, and what the points, line and band are; it is the same on screen and in both reports. A moderator or category with a "×" in its name is no longer taken for an interaction, for which there is no band.
- **p-uniform plot of a ratio (such as OR or RR):** with one significant study, the axis could have labels such as "0 0 0 1". It now has powers of ten.
- **SMD paired:** with q1 = q3 for the post-test, a warning said that the estimate can be far off, also if only the SD was estimated, which this effect type does not use.

---

## [1.11.0] — 2026-12-28

### Added
- **Means and SDs from a median, SE or CI:** a study that does not report a mean or SD can be entered with what it does report: an SE, a confidence interval, or a median with quartiles and/or minimum and maximum. The new **±** button of a row opens a window for it (a message points to it if a mean or SD is missing), in every effect type that needs means or SDs. From an SE or CI the calculation is exact. From quantiles it is an estimate, as in metafor's `conv.fivenum()` (Luo et al., 2018; Wan et al., 2014; Shi et al., 2020), for normal or log-normal data. A test for skewness (Shi et al., 2023) stops the estimate if the data are clearly skewed, unless you ask for it anyway.
- **What the results say about it:** a note names the studies with estimated values (their variances are usually too small, and for VR and CVR by several times), a line gives the pooled result without them, and a table in the results and in both reports shows what each study reported and how its mean and SD were found.
- **CSV files and sessions** keep these values. The CSV columns are `q1_1`, `med_1`, `cilo_1` and so on. A file with columns of these names, and without a mean or SD in some row, is now read this way; before, they became moderators.
- **Published results:** the app is also checked against Shi et al. (2023) and Luo et al. (2018), which estimate means and SDs from medians. That makes 36 published meta-analyses.

### Changed
- **Clusters:** the permutation test and the location-scale model now say, on screen and in both reports, that they ignore the clusters. Before, only the guide said so.
- **Help and guide:** the cluster-robust tests of moderators have a help text of their own. Two unclear lines about RVE and the three-level model are rewritten.

### Fixed
- **CSV import:** a cell with NA no longer keeps the app from recognising decimal commas in the file.

---

## [1.10.0] — 2026-12-27

### Results that change
- **All cluster-robust results:** the default is now CR2 (bias-reduced linearization) with Satterthwaite degrees of freedom (Tipton, 2015), as in the R package clubSandwich; before, it was CR1 with C − p df. This holds for
  the pooled effect, meta-regression, RVE, and Egger's test, FAT and PET. The estimates stay the same; the SEs, df, p-values and intervals change. With 40 clusters of the same size hardly anything changes. With few
  clusters, or if a few of them decide the result, the change can be large, because CR1 gives p-values that are too small then. Example: 68 effects in 15 clusters (`hierdat` of robumeta), pooled effect: the SE is 0.059 instead of 0.060,
  but the df are 4.3 instead of 14, so p = .012 instead of p < .001. In a random dataset with one very large cluster, the SE was 2.5 times as large. For the numbers of before, choose "CR1 with C − p df" (see
  Added). An old session has no such setting, so it gets CR2.
- **Cluster-robust SEs in a meta-regression, if a coefficient rests on one cluster,** for example because a category occurs in only one cluster, or because a slope goes through two clusters: the app now gives no
  robust SE, test or interval for it, with either correction, and says why on screen and in both reports. Before, it gave an SE that was far too small, as metafor's `robust()` still does: it cannot show how much such a coefficient
  would differ between clusters. The same for the cluster-robust p-values of Egger's test, FAT and PET, if only one cluster has studies with another SE. The estimates and all other coefficients stay the same.
- **Robust variance estimation with HIER weights, if every cluster has only one effect:** τ² and ω² were both set to 0, so the heterogeneity was ignored and the weights were 1/v. Now τ² is the heterogeneity between
  the effects, as with CORR weights. Example: −0.714 instead of −0.430 for the 13 BCG trials.

### Added
- **Cluster-robust tests in a meta-regression with Cluster IDs:** a robust Q<sub>M</sub> test of all moderators below the ordinary one and, with two or more moderators, a robust F test of each one, with Bonferroni or Holm also adjusted; a custom contrast
  gets a second line with a robust t test (on screen). With CR2 a test of several coefficients is the HTZ test (Tipton & Pustejovsky, 2015), as `Wald_test()` of clubSandwich; with CR1 it is an F test with C − p df, as metafor's `robust()`. Where there is no test,
  the app says why. The ordinary tests and the likelihood ratio tests stay; they ignore the clusters, and the screen and both reports now say so.
- **A setting "Clusters": CR2 with Satterthwaite df or CR1 with C − p df,** for all results that use the Cluster IDs except the three-level model. The screen and both reports say which one was used, and give the df
  of every cluster-robust test; the coefficient table has a new column "Rob. df".
- **Published results:** the cluster-robust SEs, df, p-values, intervals and joint tests are checked against the numbers printed by Fisher & Tipton (2015), Tipton (2015) and Tipton & Pustejovsky (2015). All are reproduced, except a misprint and
  five differences by rounding.
- **A warning for a cluster-robust test with fewer than 4 df:** its p-value and confidence interval cannot be trusted. It names the tests and coefficients, on screen and in both reports. With only 2 clusters, the app says that there are no cluster-robust tests for bias.

### Changed
- **Begg's test:** if all effects or all variances are equal, there is nothing to rank. The app now gives no test and says why, as metafor does; before, it gave τ = 0 and p = 1.
- **CLES** for paired and one-group standardised mean differences: the results and both reports now say that it is only rough, because the formula is for two independent groups.
- **PNG files of plots** now contain their resolution (dpi), as TIFF files already did.
- **L'Abbé plot:** small studies are drawn on top of large ones, so that they are not hidden.
- **Guide:** differences from metafor for PFT (transforming back), UCOR with n = 4, and Cronbach's α of 0 or below.

### Fixed
- **Warning for a variance below 1e-8:** it said that the study gets the minimum weight, but a small variance gives a large weight. It now also says that trim-and-fill can be affected. A study name with a character such as & was shown wrongly in it.
- **Permutation test:** it is no longer offered if no moderator has more than one category. It could only give an error.

---

## [1.9.0] — 2026-12-27

### Results that change
- **Location-scale model:** it is now fitted with REML, unless ML or the GLMM is the chosen τ² estimator; before, it always used ML. So all its numbers change: with REML the τ² of the studies is on
  average mostly a bit higher, and so are the SEs of the location coefficients. For the numbers of before, choose ML. This model has only REML and ML, so with another estimator, such as DerSimonian-Laird, or with Mantel-Haenszel or Peto
  it uses REML, and says so on screen and in both reports.

### Added
- **Location-scale model:** AIC and BIC, on screen and in both reports, with a note on which models can be compared by them. That is only models fitted with the same estimator, and with REML only those with the same location moderators.
- **Location-scale model:** a warning of its own when REML cannot estimate the scale coefficients because of the design, for example because a category has only one or two studies that each have a τ² of their own.
- **Location-scale model:** a warning when another solution, with other scale coefficients, fits the data exactly as well as the one shown. This happens when two studies are alone in a category and only the sum of their two τ² is known. The sign of a scale coefficient is then arbitrary, although its p-value can be very small.
- **Location-scale model:** if no scale coefficient can be estimated reliably, the warning also says when I² and the largest τ² are only approximate. The guide explains this warning, and says that a better solution can exist without a warning.
- **Location-scale model: SEs for the scale coefficients that are finite.** If τ² is estimated as 0 for some studies, such as those of one category, a scale coefficient is infinite and has no SE. Before, no scale coefficient had one then. Now the others have
  their SE, test and confidence interval, as in metafor, and the warning names those without. In random data in which one category has hardly any heterogeneity, 5 in 6 of the analyses without SEs now have some. The estimates stay the same. Now the app also says in these cases if another solution, with other scale coefficients, fits exactly as well, and which coefficients you cannot rely on then.
- **Location-scale model:** both reports have the tests per moderator. They are shown, there and on screen, when the location or the scale model has two or more moderators, or when a moderator has no test; the reason is then given.
- **Studies left out of a meta-regression or location-scale model** because a moderator has no usable value: both reports say how many, in the words of the screen, and the screen says it also when the model has no result. Before, only a GLMM did.
- **Published results:** the location-scale example of Viechtbauer & López-López (2022) is reproduced, except for what the app does not have: AICc, profile likelihood intervals, predictions, and one F test of a model with an infinite scale coefficient.

### Changed
- **AIC and BIC of a meta-regression with an estimator other than ML and REML** (DerSimonian-Laird, Paule-Mandel, ...): the app said that they can compare any nested models. Now the screen and both reports say that they are only approximate, and to choose ML to compare models. The numbers are the same.

### Fixed
- **Bonferroni and Holm in a meta-regression:** a moderator without a test, because it has only one category, was counted as a test. So the corrected p-values of the others were too large.
- **A categorical moderator with only one category** in the studies used has no coefficient and no test. The reports left it out without a word, or showed only dashes; if it was the only moderator, so did the screen. Now the screen and both reports say
  "no test: only one category in the studies used", in place of "degenerate (≤ 1 level)". For an interaction with such a moderator, they say that.
- **Location-scale model: "did not converge" for a right result.** In a few datasets the warning appeared although the estimates were at the maximum of the likelihood, for example with the data of Bangert-Drowns et al. (2004)
  and the sample size as moderator. It is now left out if the log-likelihood can practically not rise any more. In more than 10,000 random datasets, each with REML and with ML, it does not appear any more.
- **Location-scale model: no lower limit for τ² any more.** The app kept the τ² of each study above 0.00000001, metafor does not. With standard errors below about 0.005, the log-likelihood was a little too low, "did not converge" could appear for a right result,
  and the SEs of the scale coefficients could be meaningless if the τ² of some studies is 0. Now there are no SEs for scale coefficients that are infinite in such cases, and the app says so. In random data with larger standard errors, this took away meaningless SEs in about 1 in 230 analyses. The estimates stay the same, except in rare cases (about 1 in 5,000 analyses) in which the likelihood has several maxima and the search ends at another one, mostly the one of metafor.
- **Location-scale model: "another solution fits the data better" misses fewer cases.** The wider search tries more starting points. In new random data, 200 analyses have such a solution (91 with REML, 109 with ML). The search missed none of these; before, it missed about 7 in 100.
- **Location-scale model without SEs of the scale coefficients:** a message still said that the optimizer did not converge, and the tests per moderator called a scale moderator with several levels "degenerate (≤ 1 level)". Neither was true.

---

## [1.8.1] — 2026-12-26

### Results that change
- **RVE with the CORR weighting (the default):** the estimate, its SE and interval change, often clearly. The model is now the one that Hedges, Tipton & Johnson (2010) recommend, as in the R package robumeta:
  every effect in a cluster has the same weight, and the weights include the variance between clusters (τ²), which is shown. Before, the weights came from the correlation ρ alone. That ignored how much the
  true effects differ, and could give effects a negative weight: for the data of Assink & Wibbelink (2016) the estimate was 0.12 and is now 0.36. ρ now matters little. RVE with HIER and the cluster-robust SE have not changed.

### Added
- **Published results:** the example of Hedges, Tipton & Johnson (2010), 179 effects from 66 studies, is reproduced.

---

## [1.8.0] — 2026-12-26

### Results that change
Most results are the same as in 1.7.0. These are the ones to look at again; the details are under "Fixed".

- **For everybody who used them:** I² within and between clusters of the three-level model (lower, often much), I² per outcome in Multivariate mode (mostly higher), and p-values of the permutation test (slightly).
- **For about 5% of datasets:** trim-and-fill, where the missing studies are now looked for on the other side.
- **Only for some data:** tetrachoric correlations above about 0.97 or below −0.97; confidence limits of arcsine proportions, R² (Fisher's z) and Cronbach's α (ABT, AHW) that went beyond 0 or 1; the median-unbiased τ² (GENQM) with about 80 studies or more;
  the three-level model with typical variances below about 0.0001; intervals of τ², I² and H² with Mantel-Haenszel or Peto at 90% or 99%; robust standard errors that rest on studies without residuals; and in rare cases τ² with very unequal variances.
- **Only in comparison with other software:** the log-likelihood of the three-level model (REML) and the location-scale model.

### Added
- **Undo** for everything that replaces or removes typed data: clearing the table or a row, importing a CSV file, loading a session, and removing a moderator, a scale moderator or a risk-of-bias domain. It is offered for 20 seconds, until something is changed.
- **A notice when the work is not saved automatically:** the browser blocks or has run out of storage, or another tab of the app has saved other work. That work is then not overwritten; "Save this tab instead" does it on request. Leaving a page whose work is not saved asks first.
- **CSV import:** files in UTF-16 and Windows-1252 (CSV from Excel) are read correctly, with a note in the preview for Windows-1252. The preview also says when rows have more values than there are column names, when a column has no name or a name occurs twice, and when no column matches an input. A file with a quote that is never closed, with column names only, or that is not a CSV file (spreadsheet, picture, JSON, session) cannot be imported, and the page says why.
- **Location-scale model:** a warning, on screen and in both reports, when another solution of the model fits the data clearly better than the one shown. The search ends below the highest likelihood in
  about 4% of random datasets, mostly at the same place as metafor. The estimates have not changed.

### Changed
- **While the page calculates or makes a report**, a box over it says which, when this takes longer than about 0.4 s, and with a GLMM and 100 or more studies that it can take a while. It replaces the thin bar below the Run button, and reports had none. Clicks and keys meanwhile do nothing; before, they took effect afterwards, so that pressing Ctrl+Enter again ran the analysis a second time.
- **GLMM: much faster with many studies.** Leave-one-out and cumulative analysis fit the model once per study, and blocked the page: a run with 100 studies (OR) now takes 0.7 s instead of 13 s, and 2 s instead of 39 s
  with profile likelihood. The results are the same, except that in rare cases the search had stopped just beside the maximum, by about 0.001 standard errors or less.
- **Numbers are shown in one way** on screen, in the plots and in both reports, in Standard and Multivariate mode. Effects, standard errors, intervals, variances and test statistics have 3 decimals; percentages (I², R², weights) 1; AIC, BIC, AICc and VIF 2. An estimate, standard error, limit or variance below 0.001 shows two significant digits (0.00021, below 0.000001 as 3.03 × 10⁻¹³); a variance that an optimiser cannot tell from 0 (below 0.01% of a typical sampling variance) is 0.000. A value of 1,000,000 or more is written as 1.08 × 10⁶, and a study with a very small weight shows <0.1%. p-values are in APA form (.043, < .001, > .999), without stars in Multivariate mode. A missing value is always —, the minus sign in text and tables is a hyphen (so that numbers can be copied into R or a spreadsheet), intervals are [lower, upper], and the statistics have the same names everywhere (for example "Normal (z)", H², Q(df)). The standard error of a back-transformed effect names its scale, such as "SE (log scale)" (before "SE (transformed)"), and the headings of the multivariate tables stand over their numbers. What is calculated and what is saved in sessions and CSV files has not changed.
- **Choosing another effect type keeps the table.** Study names, groups, clusters, moderators and columns of the same name stay; the other values are set aside, named in a message, saved with the work, and come back with an effect type that has their columns. Before, the table was emptied without asking.
- **Messages below the table:** one line for each row that is left out, naming the row and the columns as the table does, with what is missing or wrong. Errors (red) are only what stops a run. Advice such as a small
  sample size is given only for rows that are analysed, and the Multivariate mode names each row that it leaves out, also one without a moderator value or with the same study and outcome as another.
- **Ctrl+Shift+C** clears the table that is shown, also in Multivariate mode, and removes the results instead of running on the empty table.
- **Plots:** the forest plot has column headings, numbers and an axis on every page, and name and number columns as wide as they need to be. Legends stand above the plots and show the line or marker, ticks are at round numbers, and the pooled diamond has a solid
  outline also with Knapp-Hartung. Outliers are hollow in the Black & white style. Up to eight groups have different colours, dark enough to read; the ninth starts again, with another marker.
- **Axis of effects:** measures without a value of "no effect" (such as proportions, rates, means and reliabilities), and effects far from it, no longer have an axis around 0 in the funnel, caterpillar, orchard and BLUP plots, with all studies at its edge. The axes of the L'Abbé plot end just above the highest rate.
  An axis shows only values that the measure can have: an interval that goes beyond them is cut off there and has an arrow, and the axis title says so. For proportions (PR, PLN, PAS, PFT),
  R² (Fisher's z) and Cronbach's α (ABT, AHW) the numbers say 0 or 1 there, and the interval ends without an arrow.
- **Risk-of-bias plots:** each rating has a sign as well as a colour (+ Low, − Some concerns, × High, ? No information), and "Not rated" is told apart from "No information".
- **Printed report:** plots no longer each start on a new page; a plot stays with its title and note.
- **Covariance matrices as CSV** have 10 significant digits instead of 6 decimals, which were too few for small variances.
- **τ² list:** the abbreviation comes first (*GLMM – Generalized linear mixed model*), so that it is not cut off.

### Removed
- **Fail-safe N, the setting "Direction".** It changed no number: Rosenthal's sum of z-values is squared, and Orwin's fail-safe N uses the size of the effect. Sessions saved with it still load.

### Fixed
- **REML and ML: τ² is now at the highest maximum of the likelihood.** In rare cases, with very unequal variances (about 1 in 500 random datasets with ML, 1 in 3,000 with REML), the search stepped to and fro and ended with "did not converge" and a τ² that could be far off, or it stopped at the lower of two maxima.
  This also concerns meta-regression, the permutation test, leave-one-out and everything else that uses REML, EBLUP or ML. Other results have not changed.
- **Trim-and-fill without a result:** with some data an estimator gives no number of missing studies: k₀ does not settle, the formula of Q0 has no solution, or R0 finds no effects on one side. metafor then stops with an error; the app said "k₀ = 0" or gave an arbitrary number, with an adjusted estimate.
  The screen and both reports now say that there is no result and why, also with fewer than 3 studies.
- **Trim-and-fill: the side on which studies are missing** followed from the regression of Egger's test, with fixed-effect weights. It now follows from a meta-regression with the chosen τ² estimator, as in metafor.
  **Expect other results for about 5% of datasets:** with another side, other studies are imputed, or none. An example is the school data of Konstantopoulos (2011) with REML and L0: 11 studies are imputed and the adjusted
  estimate is 0.206, where before none was imputed and it stayed at 0.128. The estimate that is not adjusted has not changed.
- **Colour of some notes:** those on cluster-robust standard errors and the Q line of the subgroup table had the colour of normal text instead of the muted one of other notes.
- **GLMM: "The likelihood could not be maximised"** for data that have an estimate, mostly very precise studies with few events together with studies in which everybody has the event, such as 33 of 100,000 and 757 of 757.
  The integral of a study far from the overall effect could be wrong. No wrong estimate from this is known.
- **GLMM, meta-regression:** in rare cases the search stopped just beside the maximum, for example at τ² = 8.31314 instead of 8.31412.
- **Three-level model, I² within and between clusters were too high,** often far too high. The typical sampling variance in their formula left out the number of effects; it is now the one of the
  ordinary I² (Higgins & Thompson 2002). **Expect lower values than before:** the sum of the two goes from 99.9% to 95.2% for the school data of Konstantopoulos (2011), and from 67.0% to 20.1% for a small example with little
  heterogeneity. I² of this model from earlier versions should not be used. The pooled estimate, its standard error, confidence interval and p-value, σ² within and between, and Q have not changed.
- **Multivariate mode, I² per outcome** used the median sampling variance, which ignores very precise studies and the correlation within studies. It is now calculated as on metafor's website, from all studies and ρ.
  **Expect other values than before, mostly higher:** 63.5% instead of 44.3% for overall survival in Riley (2003), 78.6% instead of 69.2% for probing depth in Berkey et al. (1998), both with ρ = 0.5. An outcome with one study
  has no I². With moderators, a common slope counts for each outcome in proportion to its number of effects, and a note says so. The pooled estimates, their standard errors, confidence intervals and p-values, τ² and the correlations have not changed.
- **Arcsine proportions (PAS, PFT) and R² (ZR2): confidence limits beyond 0 or 1** were mirrored back, so that an interval could leave out its own estimate: 0 of 20 events with PAS was 0.000 [0.047, 0.047].
  Such a limit is now 0 or 1, here [0.000, 0.047], as in metafor. This affects the intervals of studies, pooled results, subgroups and all other analyses, and prediction intervals, when they reach 0 or 1.
- **Permutation test, p-value:** the observed order was counted twice, and rounding decided about orders with the same statistic, which are common with groups of equal size. **Expect slightly other p-values:** at most 0.001 lower
  with 999 permutations from the first, and .015 to .03 higher for two groups of four studies from the second. They are now counted as in metafor's `permutest()`, for the model and for each moderator, on screen and in both reports.
- **Log-likelihood of the three-level model (REML) and the location-scale model** left out a constant, so that it could not be compared with metafor: −9.971 instead of −7.959 for the data of Konstantopoulos (2011). It is now that of
  metafor's `logLik()`. Estimates and tests have not changed.
- **Cronbach's α with the ABT and AHW transforms:** a confidence or prediction limit could be shown below 0, and with AHW above 1. Such a limit is now 0 or 1, as in metafor: 0.050 [0.000, 0.675] instead of 0.050 [−1.779, 0.675].
- **Robust variance estimation with moderators** (`rvePooled()`): standard errors were too small, because the correction for few clusters was m/(m − 1) instead of m/(m − p). The app never showed such a result: it uses this
  analysis without moderators, where the two are the same.
- **Studies without a group** came under a heading without a name in the forest plot, and had no name in legends. They are under "No group", on screen and in both reports.
- **Names cut off in plots** at 8 to 40 characters although there was room, and names over each other in the Baujat, L'Abbé, radial and funnel plots. A name that is still too long ends in "…" and is shown whole when pointed at; names are only written beside points where there is room.
- **Points without a tooltip** in the funnel plot now name their study.
- **Plots on a phone** were made so narrow that their text could not be read. They keep at least 80% of their size and scroll in their own box.
- **Axes with the same number at every tick,** or with one or no tick, for very small, very large or almost equal effects, and in the GOSH plot and the posterior of μ also for effects far from 0, such as 102.1 and 102.3.
- **Axes that turned round:** for R² (Fisher's z) and arcsine proportions near 0 or 1 the ticks went down to 0 and up again.
- **Baujat and L'Abbé plots with many groups** were squeezed by their legend. They now grow with it, and a legend of more than 12 rows ends in "and N more groups".
- **BLUP plot:** the axis was called a log scale for every transformed effect type, also for correlations and proportions. **Bubble plots** now say that the axis is a log scale.
- **Orchard plot:** points of the same precision had different sizes in different groups.
- **Bubble plots in the journal styles:** large bubbles hid small ones.
- **GOSH plot of more than 5,000 subsets:** the colours of the points were darker than those of the legend.
- **Multivariate forest plot, combined view:** an outcome named with `&` or `<` was shown as `&amp;` or `&lt;`, and the squares were all tiny when every variance was above 1.
- **Word report and Print / PDF with the app in dark mode:** the plots were dark on white paper, the funnel plot with contours too. They are now in light colours.
- **Word report:** the lower part of tall plots was cut off, a heading could stand alone at the end of a page, and some titles and notes differed from the HTML report, such as the note of the Q-Q plot.
- **Printed report:** the pooled row and the note of a long table were repeated on every page, and a tall risk-of-bias plot was cut in two. Tables with many columns were wider than the page, and intervals were broken over two lines.
- **HTML report:** the title of the p-curve showed `&lt;`, a GOSH section without a plot told the reader to click a button, and the headings turned τ² into Τ². The references of the Multivariate report had no heading.
- **RVE with HIER weights:** the names of the two variances were exchanged in both reports, the settings, the help and the guide. τ² is the variance between clusters and ω² that within clusters, as in robumeta. No number changes.
- **Help and guide:** the L'Abbé, influence, Baujat, Q-Q, caterpillar and forest plots were described otherwise than they are drawn. All texts were compared with the code, with R and with the papers they name. Corrected are, among others, the variance formulas of SMD, SMDH, SMD paired, SMCC and phi, the zero cells of proportions, Yule's Q and Y and the rate difference, the median-unbiased τ² estimators, the smallest number of studies of each analysis, when Peto's method is advised, Henmi-Copas, fail-safe N, RVE (which does not use moderators), Δτ², the profile likelihood intervals at 90% and 99%, the plot styles and several references. Every help text now links to the guide, a new topic describes CSV files and sessions, line breaks in the help are shown, and the help of the permutation test can be opened.
- **Reports, an analysis without a result:** with too few studies, the p-curve, p-uniform and selection model sections were left out without a word, and in Word also the leave-one-out table. Both reports now say why, with the sentence of the screen.
- **Reports, references:** the list has the paper of each method that was used, and only those. Papers were missing for several τ² estimators and confidence intervals, the prediction interval, FAT-PET, WAAP, contour-enhanced funnel plots, multiple testing, information criteria and others. The HTML and the Word report have the same list, each reference with its DOI if it has one.
- **Reports, notes:** the HTML and the Word report now have the same text in the same order; the prior sensitivity table stands before the plots of the posterior in both. Corrected are the notes of the prediction interval, the forest plot (which intervals follow the CI method, and which are always Normal), Henmi-Copas, WAAP and RVE. "Trim & Fill" was given twice in the HTML report.
- **HTML report, headings:** the name of a moderator in a heading was in capitals. It stays as you typed it.
- **HTML report saved with the app in dark mode** printed dark. It is still dark on screen, and prints light.
- **HTML report, colours:** grey text, such as notes, imputed studies and the line under the title, was hard to read, most of all in a report saved with the app in dark mode. Its contrast is now at least 4.5
  (WCAG 2.1, level AA) on screen and on paper.
- **Reports, values that only the screen had:** the p-value of Q; for effects such as odds ratios, the pooled estimates, intervals and prediction interval on the scale of the analysis (log or logit); the comparison of the RVE
  estimate with the RE estimate; and why RVE or the three-level model has no result.
- **About, README and tutorial** are corrected in the same way as the guide, among others on the prediction interval, the intervals for τ², I² and H², Henmi-Copas, the selection models, RVE, the three-level model, curves and interactions, priors, GOSH and the browsers that the app needs. Both reference lists are now those of the guide. The tutorial named buttons and sections that do not exist.
- **Phones and narrow windows:** the effect type, τ² and CI menus, the settings menus, the Multivariate settings, the import preview, messages below the table, risk-of-bias names and result lines are no longer cut off. Tables that are wider than the window scroll in their own box, with a fade at the edge where there is more, and can be scrolled with the keyboard, so that the page itself no longer scrolls sideways. Below 1200 px the jump list is a bar at the bottom; on a phone the guide's list of topics is above the text.
- **Low windows and zoom:** settings panels and the help stay inside the window and scroll, so their buttons can be reached. Text enlarged to 200% wraps.
- **Touch:** small buttons, menus and checkboxes are larger on narrow and touch screens, fields do not zoom the page on an iPhone, and a tap on a plot point shows its tooltip, which stays inside the window.
- **Long study names** were cut to 40 characters in the study and leave-one-out tables, and a name with `&` or `<` could end in part of a code such as `&am…`. They are shown whole.
- **Forced colours** (Windows contrast themes): the chosen tab, mode and pooling button can be told apart from the others.
- **Names for screen readers:** every field, button, table cell and plot point has a name. A cell is named by its column and its study, such as "yi, Smith 2001". Before, the effect type, τ², CI method and plot style lists and all table cells had none.
- **Clicking a label** goes to its field. Before, it opened the help.
- **Keyboard:** settings panels take the focus and give it back, Escape closes only what is on top, Undo can be reached and waits while it has the focus, and the focus stays in place after a run, after removing a row or a column, and when a page of a plot is turned. The focused table cell is marked. The ↑ and ↓ keys scroll the results again; only ← and → turn the pages of the forest plot.
- **Announcements:** the end of a run, new messages below the table, the Undo offer and notices are read once.
- **Contrast** of field borders, table lines, the focus and selection marks, notes and status badges in both themes now meets WCAG 2.1 AA.
- **Multivariate mode, removing a moderator** that was not the last one left its values under the name of the next moderator.
- **CSV files read wrongly:** lines ending with CR only, a quote inside a value (`12" pipe`, which swallowed the rows after it) and a semicolon file whose names are `yi;vi` with decimal commas. `1,000` is no longer read as 1 where nothing in the file shows that the comma is a decimal comma. `NA` in a numeric moderator no longer makes it categorical. A minus sign as printed (−) is a minus sign in cells and files too. A value such as `1.000` in a file with decimal commas no longer makes the file be read with decimal points, and the preview says that it is read as 1. Ordinal counts written as `10,20` stay two counts.
- **Import preview:** the button names the table that is filled, also after a change of mode, and the advice to change to Multivariate mode is no longer shown to those who are already there.
- **Confidence level:** "Reset to defaults" in Standard mode left the menu of Multivariate mode at, for example, 90%, while 95% was used.
- **Multivariate mode:** a run now stops a GOSH plot or permutation test that is still being calculated. It could be announced over the new results.
- **Risk-of-bias plots** in a report showed ratings that were changed after the run. They now belong to the run, as everything else in it.
- **Cleared work came back:** after Ctrl+Shift+C a reload brought the old rows back.
- **A browser that blocks storage** showed a page on which nothing worked. A damaged autosaved draft stopped the page at every load.
- **A session file without settings or studies** emptied the table; it is now refused.
- **Markup in a study name or risk-of-bias domain** was run in the tooltips of the radial, cumulative funnel and risk-of-bias plots.
- **Control characters in a name** made the Word report and SVG files unreadable, or stopped the Word export.
- **A moderator named `__proto__`** lost its values.
- **Choosing the same file again** in the import, after correcting it, did nothing.
- **Biserial correlation (RBIS):** the `p` column was described as the number of predictors; it is the proportion in group 1.
- **Tetrachoric correlation (RTET) close to −1 or 1:** the correlation and its variance were wrong, or the study was left out. The variance could be ten times too small or worse, which gave the study nearly all the
  weight. For a = 100, b = 1, c = 1, d = 100 the correlation was 0.99995 with a variance of 4.6e-8; correct is 0.99952 and 4.6e-7. Results change if a correlation is above about 0.97 or below −0.97. For other correlations
  they change visibly only with an empty or nearly empty cell and more than about 100,000 people; there too the correlation or its variance could be wrong, or the study left out. Near −1 and 1 the variance now differs from metafor's, which is inaccurate there (`docs/benchmark-data.md`).
- **A first visit showed six errors and two warnings for the empty row.** A row in which nothing is typed is now ignored: it has no messages, is not counted as a study that is left out, and is not in the results or reports.
  Running a table without any input says what to do.
- **A value that could not be read was replaced by the default** in the columns that may be left blank (such as `r` = `0,7`, which counted as 0.5). The row now says that it is not a number.
- **"Computation failed" without a reason:** SMCC with `r` = 1 and equal SDs, tetrachoric tables whose correlation cannot be told from −1 or 1, and ordinal counts without overlap between the groups now say why they cannot be used.
- **Messages that no longer applied** stayed after a change of the effect type, deleting, reordering, removing a moderator, changing the mode and similar; now they always belong to what the table holds.
- **Quick or double presses:** pressing delete twice could lose the row without Undo; a run started just after typing, in the table or in a settings field, was marked as out of date; Alt+↑ / Alt+↓ moved a row only once; a button pressed again while it
  said "Saved" kept that name; a deletion waiting in one mode's table stayed when a row was deleted in the other.
- **Tour of the first visit:** it could not be closed if the browser blocks storage, its card reached outside narrow screens, it stayed over the results after Ctrl+Enter, and it named a wrong number of effect types.
- **Settings that cannot be used were replaced without saying so:** an Orwin threshold of 0 was shown while 0.1 was used (-1: 0.001), an empty or mistyped prior mean counted as 0, an empty prior SD was set to 0.01 or 1, cutpoints that
  are not numbers or above 1 were dropped, and an empty contrast weight counted as 0. Now the field keeps what was typed and says what is wrong, the analysis that needs it gives no numbers and says why, on screen and in both reports,
  and the other analyses run as usual. Number settings accept a decimal comma and a real minus sign; a number such as `1,000`, which could mean a thousand or one, is refused. Sessions keep the value as typed.
- **Priors too extreme to calculate with** (such as a prior mean of 1e200) gave a Bayesian section without numbers or with wrong ones. It now says why there are none.
- **Multivariate model:** a within-study correlation that three or more outcomes cannot have (such as -0.6 with three), or one of 1 or more typed into the field, gave numbers. There are now none, with the reason. If no study has two
  outcomes, the reports no longer name an assumed ρ.
- **Mantel-Haenszel and Peto:** the meta-regression was labelled `MH` or `Peto` although it estimates τ² with DerSimonian-Laird. It is now labelled DL, and it, the influence, Baujat, Q-Q and cumulative plots and the location-scale model
  say that they use inverse-variance pooling.
- **A choice that the app changes** (the τ² method, the CI method or trim and fill, because another choice excludes it) is now announced below the toolbar.
- **Session files** with a choice that the app does not have, or a value of the wrong kind, could give a blank menu, lose data without a message, or stop the loading halfway. They now get the default, with a message, or are refused before anything changes.
- **"Optimizer did not converge" without a reason:** with REML, ML, Paule-Mandel, empirical Bayes and related τ² estimators, the warning appeared for 15 to 40% of random datasets if the effects are on a large
  scale (standard errors of about 1,000 or more, such as costs), although the results were right. The iterations now stop at a step that depends on the variances of the studies. Results change only if the typical
  variance is more than 1, and then far less than can be seen.
- **Median-unbiased τ² estimator (GENQM):** a τ² of more than about 5e11, for effects with standard errors near a million, was cut off there.
- **Bubble plots with several moderators:** the curve and band of a polynomial or spline were drawn too high or too low (BCG trials, log OR, quadratic latitude and year: 0.20 too low). Straight lines,
  the points, the tables and the plots of a GLMM are not affected.
- **Bubble plots:** a wide band or a steep curve is cut off at the edge of the plot, instead of running over the axes and their labels.
- **Subgroups** are listed in the order of the input table, on screen and in both reports, also if a group is named with a whole number, such as `2` or `1948`:
  those came first. A group named `__proto__` no longer stops the analysis.
- **Meta-regression with a GLMM:** for a spline, an infinite coefficient could in rare cases be reported as "the numbers are too extreme". It is now named, with the reason.
- **GLMM with OR:** the reason given for studies left out now also names those with an empty group.
- **Mantel-Haenszel and Peto:** the intervals of τ², I² and H² were always 95% intervals, also when 90% or 99% was selected.
- **Three-level model:** for effects on a small scale (typical variances below about 0.0001, such as differences of small risks) the search often stopped too early, usually without a warning, with a wrong
  estimate and SE. On other scales it could find the lower of two maxima: in about 0.2% of random datasets, and more often if the variances are very unequal. It now starts from the scale of the data, at
  several points.
- **Multivariate model with an unstructured Ψ:** for effects on a large scale (standard errors of 100 or more) or a very small one (below about 0.001) the search could stop too early, not always with a warning. It no longer depends on the units.
- **Beta selection model with two-sided p-values:** the SE and interval of the estimate were in rare cases several times too small, because of rounding errors, mostly when the estimate is positive.
- **Profile likelihood interval of the pooled estimate:** with very unequal variances (in less than 1% of random datasets) a limit could be wrong, because the likelihood has two maxima.
- **Cluster-robust SE and RVE:** a coefficient that rests on studies without residuals, such as the intercept when the reference category has one study, or a pooled estimate of equal effects, could get an SE of about 0
  and p < .001. There is now no robust SE for it, as in metafor's `robust()`.
- **Profile likelihood of τ²:** the plot always ran to a τ² of at least 0.5, which left it nearly empty if τ² is small, as for risk differences and proportions. Its end now depends on the data. With 2 to 4
  studies the curve can still take up a small part of the plot, because it falls slowly.
- **Step function selection model:** if all studies are in the first p-value interval, the p-value of the likelihood ratio test could be missing. There is nothing to test then, and the table says so.
- **GENQM with about 80 studies or more:** τ² was wrong, without a warning, because of rounding errors in the distribution of Q: slightly for 80 to 100 studies, and several times too large for 300 (1.63 instead of 0.22 in a test). **Results change** for such
  data, in pooling and in meta-regression.
- **τ² with Paule-Mandel, empirical Bayes, PMM and DLIT:** the search was slow if one study is far more precise than the others, and then ended with a wrong τ² and the warning "did not converge" (often in regressions with few studies). It now
  gets there in a few steps.
- **One or a few studies with a tiny variance (such as 0.00000001) next to others with a large one:** the search for τ² could stop almost at 0, without a warning, with Paule-Mandel and related estimators, REML and ML, in pooling, meta-regression, leave-one-out and
  the permutation test. A meta-regression could also be called collinear by mistake. In the permutation test the p-value could be very wrong (.91 instead of .11 in a test).
- **Standardized residuals in a meta-regression:** for a study with nearly all the weight and effects that are large compared with their SE, the residual was only rounding error. I² could be 0% instead of, for example, 95% if one variance is tiny, also in a
  location-scale model.
- **"Did not converge" by mistake** if the studies differ very much more than their standard errors, and in meta-regressions with effects of more than about 10 million times their SE.
- **Leave-one-out table:** a row without a test was marked as changing the significance.
- **Leave-one-out and influence diagnostics:** with very unequal variances, or effects that are large compared with their SE, τ² without a study could be wrong, usually without a warning. The numbers are now those of the analysis without
  that study. For large effects the same goes for Q and I² in the GOSH plot.
- **Equal effects in all studies:** rounding errors gave results that were not there: a Begg test with p < .001, influential studies, and an RVE estimate "higher" than the pooled one. Tests that cannot be done (Knapp-Hartung, Egger, FAT-PET,
  WAAP, RVE, permutation) now show "—" and the reason.
- **Reasons instead of "NA":** the bias tests, influence diagnostics, leave-one-out, meta-regression, location-scale and selection models say why a number is missing, on screen and in both reports. A bias test that cannot be done names the reason that applies, such as no events in any study.
- **Intervals of τ², I² and H²** were missing or 100% for effects with standard errors in the millions.
- **Henmi-Copas interval** was missing for data with very unequal variances.
- **Bayesian analysis:** if the standard errors are far larger than the prior SD of τ, the posterior of τ was wrong (0 instead of the prior), and for a very narrow posterior it was a little off.
- **p-values of χ² tests with more than about 800 degrees of freedom** were wrong, and an infinite F gave p = 1.
- **RVE with hierarchical weights:** for effects with standard errors in the millions, ω² was set to 0.
- **Subgroups:** a group name of only spaces, in data from a file, counted in the total Q but in no group.
- **GENQM in a meta-regression** took more than a minute with 300 studies. It now takes less than a second.
- **Multivariate model:** in rare cases "did not converge" was shown although another start of the search had converged on the same solution.

---

## [1.7.0] — 2026-12-24

### Added
- **Meta-regression with a GLMM** (OR, IRR, PLO, IR): with *Generalized linear mixed model (GLMM)* selected, a meta-regression is now a GLMM of the numbers of
  events too, fitted by maximum likelihood without a continuity correction, on screen and in the HTML and Word reports. In version 1.6.0 it used inverse-variance
  pooling with ML, so **its results with "GLMM" selected change**. It gives coefficients, tests (normal or t), per-moderator likelihood ratio tests, R², I², AIC and BIC,
  custom contrasts, fitted values and bubble plots. It has no standardized residuals, cluster-robust SE or permutation test, and Knapp-Hartung is not available.
  If a coefficient would be infinite (for example no events in any study of a category) or the model does not converge, it says so and gives no numbers.
  The location-scale model still uses inverse variance with ML.
  Checked against an independent maximisation of the same likelihood in R, and against metafor's `rma.glmm(mods = )` where that gives the maximum.

### Changed
- **An error in a meta-regression** by any method, for example a spline for a moderator with too few different values, no longer stops the whole analysis:
  the regression panel and both reports say why. The same goes for the location-scale model.

### Fixed
- **Studies without a value for a moderator** still had an effect on a meta-regression or location-scale model, although they were left out: a category that only such a study
  has, or its value for a spline or polynomial, was used to set up the model. **Results change** for data with missing moderator values if a spline is used, and the reference
  category can be another one. Some models were called collinear without reason. Now only the studies used count, as in metafor.
- **Moderators far from 0** (such as a year or a sample size) together with their product with another moderator: rounding errors made tests inaccurate. In a meta-regression this was visible
  with values from about 100,000, but in the scale part of a location-scale model already with years, where QM could be completely wrong. Also corrected for multivariate models and the permutation test.
- **Bubble plots in the HTML report:** moderator names with `&`, `<` or `>` were escaped twice in the headings and titles (`A &amp; B`).
- **References in the reports:** Thompson & Sharp (1999) was listed twice for a meta-regression of odds ratios.

---

## [1.6.0] — 2026-12-24

### Added
- **Generalized linear mixed model (GLMM)** for OR, IRR, PLO (logit proportion) and IR (log incidence rate): choose it in the τ² list. It pools the numbers of
  events with their exact distribution and normally distributed true effects, by maximum likelihood, so without a continuity correction (Stijnen et al. 2010).
  It is the model of metafor's `rma.glmm()`, with `model = "CM.EL"` for OR and IRR. Confidence intervals: normal, t or profile likelihood.
  Subgroups, leave-one-out and cumulative analysis are GLMMs too, on screen and in the HTML and Word reports. Influence diagnostics, meta-regression and some other
  analyses have no GLMM version: they use inverse-variance pooling with ML, and say so. Trim-and-fill, the cluster-robust SE of the pooled result, RVE, three-level and Bayesian analysis,
  the radial plot, BLUPs and the τ² profile likelihood plot are not available with it. The guide says when to use it.
  Checked against metafor, and against results published by Stijnen et al. and Jackson et al. 2018.

### Changed
- **Warnings about zero cells and zero events:** they now say that the continuity correction applies to the estimate of that study.

### Fixed
- **Intervals based on the t distribution with 1 degree of freedom at 99%** were too narrow: the critical value was 20 instead of 63.66. This affects every
  analysis that uses t with 1 df, such as Knapp-Hartung and t intervals of 2 studies, prediction intervals in Multivariate mode, and meta-regression, Egger's test and robust
  standard errors with 1 df left. At 90% and 95%, and with 2 or more df, nothing changes.
- **Forest plot in the Cochrane, JAMA and B&W themes:** the first study on every page had no square.
- **Baujat and L'Abbé plots in the B&W theme** could not be drawn if there were groups and a study had none. Such studies now have a marker of their own,
  and in all themes the legend names it ("No group").
- **I² in the help and the guide:** the formula given, (Q − df)/Q, is only right for DerSimonian-Laird, Mantel-Haenszel and Peto. The texts now give the one that the app
  uses for the other methods, τ²/(τ² + typical within-study variance). The calculated values were right and have not changed.
- **Settings:** choosing Mantel-Haenszel or Peto switches trim-and-fill off, but left "use adjusted estimate" on and Settings marked as customized.
- **Word report:** the names of the Q statistics of the subgroup analysis are subscripts, as in the HTML report, not "Q_between".
- **After a run that failed**, an empty results box stayed below the error.

## [1.5.0] — 2026-12-23

**Results change for the analyses below. Re-run them if you used them:**
- Meta-regression with a quadratic, cubic or spline term of a moderator on a large scale, such as a sample size.
- Meta-regression with a quadratic or cubic term of a moderator whose mean is more than 50 SDs from 0, such as a year: the intercept and the
  coefficients of the lower powers. The fitted curve is the same.
- Selection models at another level than 95%: the confidence interval.
- SMD1H: use SMD1.

### Removed
- **SMD1H**, the second one-sample SMD. It was the same effect as SMD1 with a less accurate variance: 8% too small for n = 20, against 1% for SMD1, at an
  effect of 0.5. Use SMD1.

### Changed
- **Orchard plot with groups:** each group now shows its own estimate and confidence interval, from the subgroup analysis. Before, every group showed the
  overall estimate and prediction interval in its own colour. Imputed studies, and studies without a group, have their own row.
- **Cumulative forest plot:** log axis for ratios, as in the other plots.
- **L'Abbé plot:** the curve of the pooled estimate is solid, so that it differs from the diagonal in black and white.
- **Word tables:** columns are as wide as their content needs, so names, numbers and intervals are no longer broken where they fit. Tables with many
  columns have a smaller font. The borders are written in the order that the file format prescribes.

### Fixed
- **Labels over other things:** the legend, the estimate and the names of the lines are now above the plot in the Baujat, L'Abbé and posterior plots.
- **Orchard plot in reports:** the note said that points are scaled by random-effects weight; it is by precision (1/SE). It also described the bands wrongly.
- **Subgroup table in reports:** the notes on screen were missing (studies without a group, SEs that are not cluster-robust, weights with
  Mantel-Haenszel or Peto).
- **Meta-regression with a moderator on a large scale**, such as a sample size: with a quadratic term the test of moderators (QM) was missing, and a
  cubic term or a spline was refused as "perfectly collinear". The permutation test had the same problem. Other results are the same.
- **Quadratic and cubic terms of a year** were refused as "perfectly collinear". A moderator whose mean is more than 50 SDs from 0 is now centred before
  its powers are taken. The value is given below the table. This also applies to the location-scale model.
- **Selection models:** the confidence interval was always 95%. It now follows the chosen level.
- **Bayesian section:** the SD of μ was labelled "(log)" for all transformed effect types. It now names the scale, such as "Fisher z scale".
- **Reports left out some of what the screen shows.** Added: the SE, interval and τ² of the trim-and-fill adjusted estimate; SEs and intervals of the
  Egger, PET, PEESE, WAAP-WLS and Henmi-Copas results; their cluster-robust *p*-values; log(BF₁₀); and the message why there is no cluster-robust interval.

---

## [1.4.0] — 2026-12-23

**Results change for the analyses below. Re-run them if you used them:**
- Meta-regression after a moderator was removed with the × of its tag, or with a scale moderator added before a moderator.
- Paired designs (MD_paired, SMD_paired, SMCC) with a blank *r*.
- RVE with ρ = 0.
- Any analysis with a moderator named `yi` or `vi`.
- An analysis run after loading a session, if RVE weighting HIER or three-level ML was chosen before.
- An analysis of an imported CSV file with moderator columns that had the same name apart from upper and lower case, the name of another column
  (such as `yi`), or that came after a column without a name (as R's `write.csv()` writes).

**Plots change for these. Export them again if you used them:**
- Forest plots: the weights, and the size of the squares.
- Study tables and forest plots with Mantel-Haenszel or Peto: the weights.
- Funnel plots: the place of the funnel.
- GOSH with trim-and-fill on.

The pooled results of these analyses are the same.

### Added
- The **generalised odds ratio** is now checked against the R package `genodds`: the results were right. The guide says how ties are treated.
- The **one-sample SMD** (SMD1, SMD1H) is now checked against metafor and against the exact variance. The results are the same as before.

### Changed
- **Funnel plots** are centred on the pooled estimate, as the help says and as metafor does. The funnel was drawn around no effect. The
  contour-enhanced plot still has it there, because its bands are about no effect.
- The squares in the forest plot are squares, with an area in proportion to the weight. They were rectangles of equal height.
- Funnel, orchard and caterpillar plots count the studies imputed by trim-and-fill apart ("k = 13 + 1 imputed").
- **Old results are removed** after loading a session, importing a CSV file, discarding the draft, or a run that fails. They used to stay on screen
  and could be exported as if they belonged to the new data. The reason why a run failed is now shown next to Run. Ordinary edits still keep
  the results, marked as out of date.
- Importing a file that is not multivariate while in Multivariate mode switches to Standard mode, where the data are. They were put in the hidden table.
- "Discard draft" also removes scale moderators, and sets the effect type to SMD, as on the first visit (was MD).

### Fixed
- **Forest plot:** the weights, and the sizes of the squares, were always those of the fixed-effect model, also in a random-effects plot. They now
  follow the model shown ("Both": random effects). The study table was right.
- **Mantel-Haenszel and Peto:** the weights in the forest plot and the study table were inverse-variance weights, not those of the method. The forest
  plot called the result "random effects" with τ² = 0, and the funnel, orchard, caterpillar and L'Abbé plots lacked the pooled estimate.
- **GOSH** included the studies imputed by trim-and-fill.
- **GOSH and permutation test:** after Cancel, or while computing again, the previous result was no longer on screen but still in the reports.
- The forest plot wrote "p = = .034" or "p = < .001", and the permutation test "p = < .001".
- **Reports:** the note under the influence plot described another plot, and the one under the L'Abbé plot said that the points are sized by weight
  (it is by number of participants).
- **Word:** headings and captions could be on another page than their table or figure, and table rows were split over two pages.
- **Plot layout:** the title of the caterpillar plot was printed over the heterogeneity; I² and τ² over the last group of the orchard plot; long study
  names were cut off on the left of the cumulative plot; years on bubble plots had a comma (1,950); and most plots were cut off in a narrow window.
- **Black & white plots:** groups could get the same line in the caterpillar plot, the groups in the legend of the L'Abbé plot all had the same symbol, and
  the note under the risk-of-bias plot did not fit. The caterpillar plot now uses the same group colours as the other plots.
- **SVG export of the funnel plot:** the PEESE line had a colour that programs other than browsers may not understand.
- **One-sample SMD:** the help, the guide and the name of SMD1H called it a version for unequal variances, but there is only one group. The two types differ only
  in the variance, and that of SMD1H is further below the exact one (8% for n = 20, against 1% for SMD1, at an effect of 0.5). The guide now advises SMD1, and names the source
  of the formula, Hedges (1981).
- **Help:** the texts on the caterpillar and Q-Q plots described things that they don't do.
- **Sessions:** loading one kept the Multivariate table, and RVE weighting HIER and three-level ML, of the previous data. Settings that a session
  lacks now get their default value.
- **Moderators used only for scale** (location-scale model): their values were not saved in sessions, their column had no header in CSV files and was
  gone after loading, and new rows had no cell for them.
- **CSV import** kept the scale moderators of the old data, so that the model failed, and was not saved as a draft.
- **CSV files:** exports included a study that was just being deleted, and Multivariate exports left out the values of the moderators. Study names
  with several semicolons, or with a tab, could make an exported file unreadable for the import.
- **Permutation test:** its results stayed on screen after a scale moderator was added.
- **Multivariate moderators** named `yi`, `vi`, `study_id` or `outcome_id` overwrote that column in saved sessions.
- **Risk of bias:** the ratings of a study were lost if a session with that study was loaded within 5 seconds after deleting it from the table.
- Multivariate edits were only saved as a draft on Run or when the page was closed.
- **Meta-regression used the wrong column.** Removing a moderator with the × of its tag left its column in the table, and the next moderator was
  then read from that column. A scale moderator added before a moderator had the same effect, also in saved sessions. Columns are now read by
  name, and removing a moderator or scale moderator removes its column.
- **Paired designs:** a blank *r* was calculated as 0, without a warning. It is now 0.5 with a warning, as the help text says.
- **RVE:** ρ = 0 was calculated, and saved in sessions, as 0.8, while the reports said 0.
- **Sensitivity tables in the reports:** the intervals were always 95%, also under a 90% or 99% heading. The screen was right.
- **Caterpillar plot, and observed intervals in the BLUP plot:** always 95%. They now follow the chosen level. The tooltip of the
  cumulative forest plot now names the level that is shown.
- **Contrasts:** after a change of the CI level without a new run, the interval kept the old level but got the new label.
- **CSV export** wrote negative numbers as `'-0.2`, so importing the file dropped those studies. Files exported by earlier versions can now be
  imported too.
- **Mantel-Haenszel and Peto reports:** the pooled estimate was missing from the study table and the forest plot, which were labelled as random
  effects, and leave-one-out had no differences. The estimates on screen were right.
- **Moderators named like an internal field:** one named `yi` or `vi` replaced the effect sizes or variances, and one named `cluster` or `group`
  could stop the run. Any name now works.
- **Multivariate:** the warning "Optimizer did not fully converge" also appeared when the result was right, for example for the Berkey data. It was
  shown whenever any step of the search was rejected. The results are the same.
- **Missing or wrong in the HTML and Word reports,** while the screen was right:
  - the prior sensitivity table was never included;
  - the cumulative forest plot was always said to be in dataset order;
  - the FE / RE / Both choice of the forest plot was ignored if made after the run;
  - only one page of the BLUP plot was included, with more than 30 studies;
  - the estimator of trim-and-fill (L0, R0, Q0) was not named;
  - a blank *r* in paired designs was not said to be taken as 0.5;
  - a low CovRatio was called "Hi-CovRatio", and only the upper limit was given;
  - the SE was called "transformed" for IRD and IRSD, and not for AHW.
- **GOSH:** a change of the horizontal axis reached the reports at once, but the plot on screen only after computing again.
- **Bubble plots:** the line or its band was missing if another moderator was a polynomial or a spline.
- **Help on CovRatio:** the explanation of values below 1 was the wrong way round.
- Study names with HTML in them were run as HTML in the tooltips of the cumulative forest and Q-Q plots.

---

## [1.3.1] — 2026-12-23

### Added
- The test suite now also checks the beta, half-normal and negative exponential selection models and the exact p of the excess significance test
  against published results: 28 publications.

### Changed
- **P-uniform:** its confidence interval follows the chosen level (90%, 95% or 99%) on screen, in the plot and in both reports, and so does the
  fixed-effect interval in the same table of the reports. Both were always 95%. The results at 95% are the same.

### Fixed
- **Reports showed plots that no longer applied.** The HTML and Word reports took over plots left from an earlier run that were hidden on screen:
  - risk-of-bias figures of Standard mode in a Multivariate report, and in a Standard report after all domains were removed;
  - the L'Abbé plot after a change to an effect type that has none;
  - the profile likelihood plot after a change to a τ² estimator that has none.
- **GOSH:** an old result stayed on screen and in both reports after a run with other data or another effect type. It is now removed. It is kept
  if only settings changed, because GOSH does not depend on them. Compute uses the studies of the last run, not later edits of the table.
- **Fail-safe N:** the reports printed "trivial = [object HTMLInputElement], dir = [object HTMLSelectElement]" instead of the two settings. The
  number itself was right.

---

## [1.3.0] — 2026-12-23

**Results change for the analysis below. Re-run it if you used it:**
- Multivariate mode: the omnibus test of moderators.

### Added
- **Rücker's test with τ² (AS-Thompson)** for 2×2 tables, next to the existing test, now labelled AS-Egger. It allows for
  heterogeneity, and its authors prefer it when there is a lot of it. It is in the results, both reports and the guide, and checked
  against metafor.
- The test suite now also checks Egger's test and a selection model with estimated weights against published results: 25 publications.

### Fixed
- **Multivariate mode, omnibus test of moderators:** it also tested whether the pooled effects are zero, so it could be
  significant without any moderator effect. It now tests only the moderators, as in meta-regression.
- **Multivariate mode, HTML and Word reports** now include the results that were shown only on screen.
  - With the unstructured (UN) structure, the between-study covariance and correlation matrices were missing.
  - The note that τ² is about 0 for an outcome was missing. In Word, so were warnings, such as a correlation that
    cannot be estimated.
  - Only the visible page of a forest plot was exported, so with more than 20 studies some were left out.
  - Word numbered the tables in the wrong order (for example 3, 4, 5, 1, 2), and gave each outcome's forest plot its own
    figure number with the same title. They are now one figure, as in the HTML report.
  - The test names showed formatting code: `Q<sub>E</sub>` instead of *Q*E.
  - The messages above the results, such as rows left out, and the assumed within-study correlation ρ were missing.
- **Multivariate mode:** running the analysis removed the messages about rows left out because of invalid input.
- The reference for the FAT-PET test was missing from the reports.

---

## [1.2.0] — 2026-12-23

**Results change for the analyses below. Re-run any analysis that used them:**
- Publication bias: p-curve, p-uniform, excess significance (TES), Peters, Deeks, WAAP-WLS, PET-PEESE and all selection models.
- Models: ML and REML estimates of τ² (rarely), multivariate, location-scale, Bayesian, and meta-regression with the Knapp-Hartung or t method.
- Diagnostics and dependent effects: standardised residuals, DFBETA, and cluster-robust SEs in meta-regression or with 30 or more clusters.


### Fixed
- **P-uniform** ignored the sign of the effects. With negative effects, such as a log OR below 0, it reported the
  estimate on the wrong side of the null and almost never detected publication bias.
- **P-uniform** now uses only significant results in the direction of the fixed-effect estimate and shows how many
  were left out. Before, it mixed both directions.
- **P-uniform's bias test** now tests the fixed-effect estimate, as in the published method, not the random-effects one.
- **P-uniform** gave a wrong estimate or lower limit when p-values were just below .05. Its confidence interval is
  now exact for up to 100 significant studies.
- **P-curve** now combines studies with Stouffer's method, as its authors do. The flatness Z has the opposite sign
  from before: negative means flatter than expected at 33% power.
- The app called p-uniform "p-uniform*" in places, which is a different method.
- **Test of excess significance (TES)** often mistook ordinary heterogeneity for bias. The expected number of
  significant studies now allows for heterogeneity (τ²) and assumes the fixed-effect estimate, as in Stanley et al.
  (2021), and the p-value is exact. The χ² value is no longer shown; its label also gave the wrong degrees of freedom.
- **Selection model, fixed weights:** the Mild, Moderate and Severe weights were credited to Vevea & Woods (2005) but are
  not in that paper, and no source for them was found. They are replaced by the paper's four functions: moderate and
  severe, each one- and two-sided. The new weights are weaker, so estimates move less. The default is now moderate
  one-sided. Sessions saved with an old scheme open with the new weights.
- **One-sided selection models** always assumed that positive effects are favoured. With negative effects, such as a log
  OR below 0, the adjustment went the wrong way. The direction now follows the pooled estimate.
- **"Custom" fixed weights** were estimated from the data but labelled as fixed. You can now enter the weights.
- A study with an effect of exactly 0 could be counted in the wrong p-value interval of the selection model. Standard
  errors of the step-function model are also more accurate.
- **Beta, half-normal, power and negative exponential selection models** could be wrong, because an integral was not
  computed precisely enough and the search could stop at the wrong solution. One-sided beta models were worst: one
  published dataset gave μ = 5.3 instead of 0.94.
- **Half-normal selection model** now uses e^(−δp²) (Preston et al., 2004), as in metafor. The app used another formula and
  the guide showed a third. δ is not comparable with earlier versions.
- **Selection models when τ² = 0:** the step-function model could not move away from an unadjusted τ² of 0.
- HTML and Word exports failed when a half-normal, power, negative exponential or beta selection model was chosen.
- Exports labelled the selection model's confidence interval with the chosen level, but it is always 95%.
- The excess significance test gave a wrong reason ("k<2") for being unavailable with Mantel-Haenszel and Peto.
- **Peters' and Deeks' tests** showed the p-value of the intercept, which is small whenever there is a real effect, so they
  reported bias far too often (Peters in 87% of simulated meta-analyses without bias at OR = 0.5). They now test the slope, as published.
  Peters' test also uses the weights of the paper for 2×2 tables.
- **WAAP-WLS** had confidence intervals that were much too narrow when effects vary between studies. It now uses unrestricted
  weighted least squares and needs two adequately powered studies, as published.
- **Bayesian analysis:** the upper limit for τ could be far too high (up to 3.0) when τ is close to 0, and results were imprecise for effects in
  very small or large units. Results now agree with the R package `bayesmeta`.
- **Location-scale model:** scale moderators far from 0, such as a publication year, gave wrong estimates, and the likelihood ratio
  test was wrong. The t and Knapp-Hartung methods were ignored. When the scale coefficients cannot be estimated, the app now says so.
- **Multivariate model:** the search could stop at a solution that was not the best one, and with three or more outcomes the
  compound-symmetric structure allowed an impossible between-study correlation. AIC, BIC and AICc now equal metafor's. A correlation
  between outcomes that no study reports together is no longer shown, because it cannot be estimated.
- **ML and REML** could stop at a τ² above 0 although τ² = 0 has a higher likelihood, mainly when one study is far more precise than the
  rest. With REML this is very rare.
- **Deeks' test** left out studies with a zero cell. As in the paper, 0.5 is now added to all cells of all studies if any cell is zero.
- **PET-PEESE** now uses PEESE if PET is significant at 10% one-sided, as its authors recommend, instead of 10% two-sided. PET must point the
  same way as the fixed-effect estimate. The choice between the two estimates can change, the estimates do not.
- **PET-PEESE:** the help texts said that the bias test (FAT) decides whether PEESE is used. It is the test of the effect (PET). The
  calculation was right.
- **Session files** made by other programs, with counts stored as numbers, lost every 0. Files saved by the app were not affected.
- **P-curve:** the guide and exports named the 2015 paper as the source of the whole verdict. Its "no evidential value" part is from the
  authors' p-curve app. The verdict itself is unchanged.
- **References:** wrong volume, pages or DOI for Rücker et al. 2008 (also in exported reports), Jackson et al. 2011, the location-scale
  paper (Viechtbauer & López-López 2022), and Stanley & Doucouliagos 2017.
- **Step-function selection model:** wrong standard errors when τ² = 0, and wrong results for effects in very small units.
- **Meta-regression:** Knapp-Hartung no longer raises its variance factor to at least 1, and the t method now uses t and F tests, both as in
  metafor. Standard errors can therefore be smaller than before.
- **Permutation test** compared different statistics with the Knapp-Hartung method, so its p-value was wrong.
- **Standardised residuals** (influence table, Q-Q plot, meta-regression) and **DFBETA** now equal metafor's; residuals were
  slightly too small. DFBETA, DFFITS, Cook's distance, the covariance ratio and BLUP intervals now follow the Knapp-Hartung and t methods.
- **Cluster-robust standard errors** are now the same as metafor's `robust()`: larger in meta-regression, and always with a t-distribution.
- The chosen confidence level was ignored by the profile likelihood interval for τ², BLUPs, WAAP, the estimator comparison, the Henmi-Copas and
  trim-and-fill lines, and some labels.

### Added
- **Selection models:** a setting for which effects one-sided selection favours (automatic, positive or negative), and a
  field for your own fixed weights.
- **P-curve:** half p-curve, binomial tests and the authors' current verdict rules, so some verdicts can change.
- The metafor cross-check now also covers multivariate, location-scale and step-function models, influence diagnostics, BLUPs, contrasts,
  cluster-robust SEs, confidence intervals for τ², the bias tests, the permutation test and the Bayesian analysis.
- P-uniform and p-curve are now checked against the authors' R package `puniform` and a published p-curve.
- The test suite now checks the app against the results reported by 22 published meta-analyses. All are
  reproduced except 34 numbers, explained in `docs/published-results.md`.

## [1.1.2] — 2026-12-23

**Results change for the cases below. Re-run any analysis that used them.** The default settings (REML with
common effect types and no zero-event studies) are not affected, except Begg's test and Knapp-Hartung
prediction intervals.

### Fixed
- **Begg's test** ranked raw effects instead of standardised effects, so τ and p were wrong. It now matches
  metafor's `ranktest()`, with an exact p-value for small samples.
- **Sidik-Jonkman (SJ)** did not implement the published estimator and could badly underestimate τ².
- **GENQM** could be badly wrong with few studies or tied variances.
- **HS, HSk and DLIT** now match metafor.
- **Meta-regression** silently used DL when EB, PMM, GENQM, HSk, DLIT, SQGENQ or EBLUP was chosen, and HE was
  wrong with moderators. Permutation tests had the same problems.
- **Zero events:** a study with 0% or 100% events (PR), or no events in either arm (RD, IRD), got almost all the
  weight. 0.5 is now added, as in metafor. YUQ and YUY no longer exclude studies with a zero cell.
- **Tetrachoric correlation (RTET)** variances were up to twice too large.
- **Prediction intervals** with Knapp-Hartung now use the Knapp-Hartung standard error, as in metafor.
- UCOR is more accurate for very small n with r near 0.

### Added
- The test suite now compares the app with metafor on random data, edge cases and 23 published datasets.

---

## [1.1.1] — 2026-12-23

**Results for Cronbach's α (ARAW, ABT, AHW) change. Re-run any analysis that used them.**

### Fixed
- **ARAW and AHW variances were too large by a factor of about k, the number of items.** Standard errors
  and confidence intervals were too wide, and study weights and heterogeneity were wrong. Both now match
  metafor's `escalc()`.
- ABT uses n − 2 instead of n in its variance, and AHW uses the 1 − (1 − α)^(1/3) transform, as in
  metafor. AHW results are now shown on the α scale. ABT confidence bounds are no longer reversed.
- ARAW and ABT need n ≥ 3.
- Corrected the Bonett (2002) reference for ABT.
- HTML and DOCX exports now include the Bayesian τ-grid warnings shown in the app.

### Added
- R cross-validation for `AS`, `RPB`, `RBIS`, `R2`, `ZR2`, `SMD1`, `SMD1H`, `ARAW`, `ABT`, `AHW`, the
  `EB`, `PMM` and `GENQM` estimators, and quadratic, spline and ML meta-regression (143 R blocks, up
  from 120). Benchmarks for these effect types now also check per-study variances.

---

## [1.1.0] — 2026-12-23

Results for Ratio of Means (ROM) and Coefficient of Variation Ratio (CVR) differ slightly from
1.0.0. No other effect type or analysis method changed.

### Changed
- **ROM and CVR now include the full small-sample bias correction** (Lajeunesse 2015; Senior et al. 2020),
  matching the default in metafor 5.0-1 and later. Estimates for these two effect types change slightly;
  variances do not. The CVR estimator previously corrected only the log-SD bias.
- `benchmark_reference.json` regenerated with metafor 5.2.1.
- Citations use the all-versions Zenodo DOI (`10.5281/zenodo.20470389`).

### Added
- The `offline` branch and its download are rebuilt automatically on every push to `main`.
- DOCX/HTML export integration tests and export wiring checks.
- About page: author, citation and keyboard-shortcut sections; RVE CR2/CR3 limitation documented.

### Fixed
- `scripts/generate.R` writes `benchmark_reference.json` to the repo root from any working directory.
- Benchmark docs: corrected the explanations of I² and the beta selection model `se_mu`.
- README offline download link points to the offline bundle instead of the latest release.

---

## [1.0.0] — 2026-05-31

First citable release. Milestones A (numerical hardening) and B (cross-validation coverage)
complete; CI badge live; Zenodo DOI minted.

### Added
- **Zenodo DOI** (`10.5281/zenodo.20470390`) and DOI badge in README.
- **`CITATION.cff`** — machine-readable citation metadata (author, ORCID, DOI, version).
- **`.zenodo.json`** — Zenodo deposit metadata (title, license, creator, ORCID).
- **`package.json` version field** set to `1.0.0`.
- **CI workflow** (`.github/workflows/test.yml`): runs `npm ci`, `node scripts/run_tests.mjs`,
  `node scripts/diff_benchmarks.mjs` on Node 20.x + 22.x matrix.
- **Plot smoke tests** (`js/tests/harness/run-plot-tests.mjs`): 30 headless jsdom + D3
  assertions covering all 24 exported plot functions.
- **Export-parity tests** (`js/tests/tests.js` EXPORT PARITY block): fixture-driven checks
  that every displayed value appears in both HTML and DOCX exports. Sections covered: summary,
  pubBias, regression, influence, selModel, rve, threeLevel, bayes, MV (pooled/heterogeneity/tests).
- **R cross-validation blocks** for: Henmi–Copas, WAAP-WLS, TES, trim-and-fill (L₀/R₀/Q₀ ×
  3 datasets), influence diagnostics (Cook's D, DFFITS, DFBETAS, covRatio, hatᵢ), selection-model
  edge cases, p-curve, p-uniform, multivariate UN structure.
- **Bayesian τ-grid auto-extension**: grid extends when REML τ̂ approaches boundary; post-hoc
  doubling up to 3× with `grid_truncated` flag.
- **Locale-aware CSV parsing**: auto-detects EU semicolon+comma format; warns on low-confidence
  detection; re-parse toggle in import dialog.
- **`MIN_VAR` audit trail**: soft warning emitted per study when vi is clamped to 1e-8.
- **Boundary τ²=0 disambiguation**: `tau2Boundary` flag propagated to heterogeneity panel
  ("0 (boundary)" display).
- **Singular-matrix guarding**: `matInverse` null-checks in subgroup-contrast, location-scale
  Hessian, three-level Qr, sandwich variance; flagged result instead of silent NaN.
- **CDF overflow guards**: `tCDF`/`fCDF` clamped against under/overflow at extreme df; floor
  at 1e-300.
- **Convergence badges**: `converged` flag surfaced in UI, HTML report, and DOCX for all
  iterative methods (selection models, mvMeta, three-level, location-scale, τ² estimators).
- **Multivariate t-CI method** for MV mode.
- **Unified validation panel** (`ui-warnings.js`): shared warning infrastructure for Standard
  and Multivariate modes.
- **`failSafeN` `trivial` and `direction` parameters**.
- **`mvMeta` `slopes: "common"` mode**.
- **`meta3level` ML estimation**.
- **`rvePooled` `omega2: "MoM"` mode** (robumeta HIER two-step).
- **Selection-model log-likelihood normalisation** (fixes scale inconsistency vs. metafor).
- **TF-Q0-SYNTH graceful failure**: Q₀ trim-and-fill returns `reason:'q0_disc_negative'` and
  k₀=0 when discriminant is negative (R errors; JS breaks cleanly).

### Changed
- Benchmark tolerances tightened (Phase 5 audit 2026-05-29).
- File and folder reorganisation (scripts, tests, docs moved to canonical locations).
