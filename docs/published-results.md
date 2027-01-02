# Published meta-analyses reproduced by the app

The app is run on the data of 41 published meta-analyses and compared with the results they report. It passes
if its result rounds to the reported number. This runs in the test suite, or alone with
`node js/tests/harness/run-published.mjs`.

| File | Contents |
|---|---|
| `js/tests/published.js` | reported numbers, typed by hand, with source and table or page |
| `js/tests/published_data.json` | study data from the R packages metadat, robumeta, clubSandwich, puniform and netmeta, typed from the paper, or from the authors' data file; written by `Rscript scripts/published.R` |
| `js/tests/harness/run-published.mjs` | runs the app and compares |

Every reported number is reproduced except the 88 under [Known differences](#known-differences). There the
app must match an independent R value instead, so a known difference cannot hide a bug. Two of the 88 are a test
that the app does not give (location-scale model): they are not compared.

For two publications the study data are printed with only two decimals, so the results cannot be reproduced to the digit.
There the app must equal R on the same data, and every printed number must be possible: within the range the results take
when the data are changed at random within their rounding (50 times, `rounding_range()` in `scripts/published.R`).

## Sources

Every number was read in the paper or its abstract.

The papers read so far are in `docs/references/` (maintainer's computer only; the list is in its `README.md`).

| Publication | Where | Methods covered |
|---|---|---|
| Nissen & Wolski 2007 | abstract | OR, Peto, rare events |
| Hackshaw et al. 1997 | abstract | ratio with CI, DL |
| Normand 1999 | Tables VII, VIII, X, pp. 355–356 | RD (fixed), MD (fixed, DL, REML) |
| Molloy et al. 2014 | abstract | COR and ZCOR, DL |
| Stijnen et al. 2010 | Tables II, III, VII, VIII | PLO, IR, IRR, REML, zero events; GLMM for PLO, OR, IR and IRR |
| Jackson et al. 2018 (antibiotics for children with measles) | Table 4, model 7 | GLMM for OR, few events, no events in one study |
| van Houwelingen et al. 2002 | pp. 595–598, 608 | OR, ML, profile likelihood CI, meta-regression |
| Viechtbauer 2007 (Stat Med) | Table II, pp. 48–49 | DL, ML, REML, SJ; Q-profile and profile likelihood CIs for τ² |
| Lehmann et al. 2018 | abstract | REML with Knapp-Hartung, CI for I² |
| Henmi & Copas 2010 | p. 2978 | OR, DL, Henmi-Copas CI |
| Assink & Wibbelink 2016 | pp. 160, 163–164 | three-level model, I² within and between |
| Berkey et al. 1998 | Table II; I² from [metafor's website](https://www.metafor-project.org/doku.php/tips:i2_multilevel_multivariate) | multivariate, ML, unstructured, moderator, I² per outcome; meta-regression, EB |
| Hedges, Tipton & Johnson 2010 (phonics instruction) | Table IV, last row | robust variance, correlated effects, moderator |
| Fisher & Tipton 2015 | section 6.7 | robust variance, hierarchical weights, moderators; SEs and df with CR2 |
| Fisher & Tipton 2015 (Oswald et al. data) | sections 6.2, 6.3 | robust variance, correlated effects, CR2 with Satterthwaite df |
| Tipton 2015 (brief alcohol interventions) | Table 6 | robust variance, meta-regression, CR1 and CR2 |
| Tipton & Pustejovsky 2015 (dropout prevention) | Table 1 | robust joint tests (HTZ) |
| Demir et al. 2024 | abstract | Cronbach's α, Bonett transformation |
| Michael et al. 2013 | Results | MD, DL |
| van Assen et al. 2015 (McCall & Carriger data) | pp. 304–305 | ZCOR (fixed), Begg, trim-and-fill (L0, R0), TES |
| Simmons & Simonsohn 2017 | Results, Fig. 1 | p-curve |
| van Aert et al. 2016 (Rabelo et al. data) | Table 2 | p-uniform |
| Stanley & Doucouliagos 2014 (nicotine patches) | Table 9, column 3 | FAT-PET, PEESE |
| Vevea & Woods 2005 (student ratings) | Table 2 | ZCOR, ML, selection model with fixed weights |
| Vevea & Woods 2005 (teacher expectancy) | Table 3 | selection model with fixed weights, no heterogeneity |
| Carter et al. 2015 (ego depletion, 6 of 9 datasets) | Tables 3, 6, 7 | REML with Knapp-Hartung, Q-profile CI, trim-and-fill, FAT-PET, PEESE; rounded data |
| Stanley et al. 2021 (ego depletion) | section 5 | excess significance (TES) with heterogeneity, DL; rounded data |
| Citkowicz 2012, dissertation (teacher expectancy) | pp. 115–116 | beta selection model, ML |
| Francis 2012 (verbal overshadowing) | Table 2, pp. 153–154 | excess significance (TES), exact p |
| Preston et al. 2004 (oral rehydration solution) | Figs. 2 and 7, Table 1 | half-normal and negative exponential selection models, MH |
| Viechtbauer 2010 (BCG data) | p. 30 | RR, Egger's test |
| Stata 19 manual, `meta bias` (teacher expectancy) | Examples 1 and 2 | Egger's test, classic and as a mixed-effects model |
| Holgado et al. 2020, correction (mental fatigue) | correction (10.5334/joc.178), results | REML, Egger's test as a mixed-effects model, selection model with estimated weights |
| Viechtbauer & López-López 2022 (writing-to-learn, data of Bangert-Drowns et al.) | section 3, pp. 9–14, Tables 1–3 | location-scale model, REML and ML, Knapp-Hartung, AIC, BIC, likelihood ratio test |
| Shi et al. 2023 (ALT level in COVID-19, data of Wu and Yang) | Tables 2 and 3, Fig. 7b (arXiv 2010.05749v2: Table 2 on p. 7, the others on pp. 22–23) | skewness test; means and SDs from quartiles, normal and log-normal; SMD, DL |
| Luo et al. 2018 (vitamin D and tuberculosis, data of Nnoaham and Clarke) | Tables 1 and 3 | means and SDs from median and range, SD from mean and range; Cohen's *d* |
| Rücker & Schwarzer 2015 (type 2 diabetes, data of Senn et al. 2013) | Table 2, p. 6; Table 3 (netmeta), p. 7; τ² and confidence intervals, Fig. 4, p. 5; numbers of studies and treatments, p. 2 | network meta-analysis: mean differences, from arm data and from the reported effects, DL, confidence intervals, P-scores |
| Balduzzi et al. 2023 (Parkinson's disease, data of Stowe et al. 2010) | section 5.1, pp. 19, 22, 24, 25 | network meta-analysis: mean differences, a three-arm study, Q within and between designs, design-by-treatment test, direct against indirect evidence, P-scores |
| Balduzzi et al. 2023 (COPD, data of Baker et al. 2009) | section 5.3, pp. 31, 34 | network meta-analysis: odds ratios, multi-arm studies, Q within and between designs, P-scores |
| Riley et al. 2018 (thrombolytic drugs, data of Lu & Ades 2006) | Table 4, p. 15 (two-stage); study data: Table 3, p. 13 | network meta-analysis: odds ratios, three-arm studies, REML, contribution of each study to each estimate |
| Krahn, Binder & König 2013 (type 2 diabetes, data of Senn et al. 2013) | Table 3, p. 12 | network meta-analysis: mean differences, from arm data, Q within each design |

## Known differences

| Publication | Result | Reported | App | Cause |
|---|---|---|---|---|
| Normand 1999, Table X | MD: fixed-effect upper limit; REML lower limit | −1; −32 | −1.96; −32.67 | Cut off instead of rounded. |
| van Houwelingen 2002 | fixed-effect OR, upper limit | 0.703 | 0.702 | Calculated from the rounded log limit, −0.353. |
| Stijnen 2010, Table VIII | SE of the log IRR; upper limit of the IRR | 0.223; 1.04 | 0.227; 1.05 | Unknown. metafor gives the app's values. The estimate, the lower limit and τ match. |
| Stijnen 2010, Table III | GLMM: OR | 0.25 | 0.26 | The value is 0.258, probably cut off: the log OR (−1.353) matches. |
| Stijnen 2010, Table VII | GLMM: τ² of the log rate, not treated | 0.316 | 0.317 | The value is 0.3165, probably cut off. metafor gives the app's value. |
| Stijnen 2010, Table VII | GLMM: log rate, treated; lower limit of the rate | 0.850; 1.23 | 0.849; 1.22 | Unknown. The values are 0.8494 and 1.224, also in metafor. The SE, τ², the rate and its upper limit match. |
| Jackson 2018, Table 4 | outcome 1 (pneumonia), τ² | 4.341 | 4.342 | The value is 4.3416, cut off or less exact. metafor gives the app's value. |
| Jackson 2018, Table 4 | outcome 4 (otitis media), log OR and τ² | −0.793; 0.001 | −0.798; 0 | The authors loosened the optimizer's tolerance to 1e-4 to make it converge (section 5.2). The log-likelihood is 0.003 higher at the app's values; metafor's equal-effects model gives the same estimate. |
| Henmi & Copas 2010 | DL interval, lower limit | −1.06 | −1.07 | The limit is −1.066, cut off instead of rounded. |
| van Houwelingen 2002 | profile likelihood CI for the OR | 0.323–0.691 | 0.322–0.689 | The reported limits are slightly off: the deviance there is 3.81 and 3.90, not 3.84. Direct optimisation in R gives the app's limits. |
| Assink 2016 | Q; I² within; I² between | 808.848; 34.75388; 58.30339 | 809.461; 34.75686; 58.30572 | metafor gives the app's values from the metadat copy of the data. Probably rounded data. |
| Demir 2024 | α (95% CI) | 0.73 (0.68–0.77) | 0.74 (0.69–0.78) | Unknown. metafor gives the app's result; no τ² estimator gives the reported one. |
| Michael 2013 | z | 1.84 | 1.94 | Unknown. metafor gives 1.94. The paper used ESCI. The estimate and CI match. |
| van Assen 2015 | χ² of the excess significance test | 6.22 | 6.21 | Probably rounding: with E rounded to 6.71 it is 6.22. The paper does not print E. metafor gives 6.21. |
| Simmons 2017 | flatness Z (p) | −2.95 (.0016) | −3.07 (.0011) | The paper uses each study's t, F or χ² distribution; the app a normal one. `scripts/pcurve.R` gives −2.95 with the former and −3.07 with the latter. |
| van Aert 2016 | p-uniform estimate (95% CI); test of no effect Z, p; bias test Z | −0.179 (−0.676, 0.160); 0.959, .831; 5.058 | −0.149 (−0.628, 0.186); 0.803, .789; 4.803 | The paper decides significance by each study's t-test (23 studies), the app by effect/SE (21). `puniform` gives the app's values from the same effects and SEs. |
| Vevea & Woods 2005, Table 2 | SE without selection | 0.044 | 0.045 | Figure 2 shows the largest study at a weight of about 125, the metadat copy of the data has 118. With 125 the SE is 0.044. |
| Vevea & Woods 2005, Table 2 | adjusted mean: moderate one-tailed, moderate two-tailed, severe two-tailed | 0.35, 0.35, 0.32 | 0.36, 0.36, 0.33 | Unknown. metafor gives the app's values. The larger study above does not explain it. Perhaps the authors' optimiser stopped early: the likelihood is nearly flat there. |
| Vevea & Woods 2005, Table 2 | adjusted τ², same order as in the paper | 0.002, 0.005, 0.002, 0.004 | 0.004, 0.010, 0.003, 0.006 | As above. |
| Vevea & Woods 2005, Table 3 | moderate two-tailed, prior contact | −0.06 | −0.05 | Probably the sum of the rounded coefficients, 0.18 − 0.24. |
| Vevea & Woods 2005, Table 3 | severe two-tailed, no prior contact | 0.18 | 0.16 | Misprint: this is the intercept, printed as 0.16 in the same row. |
| Stanley & Doucouliagos 2014 | FAT slope (t) | 1.09 (2.38) | 1.10 (3.01) | The slope is 1.097, cut off instead of rounded. The printed t uses robust (HC3) standard errors, which give 2.376; the t of PET in the same table is the ordinary one. `lm()` gives the app's values. |
| Holgado et al. 2020, correction | lower limit; Egger intercept; selection model estimate and p of the likelihood ratio test | −0.76; 0.83; −0.14; .012 | −0.77; 0.84; −0.15; .013 | The values are −0.769, 0.838, −0.149 and .0126, cut off instead of rounded. |
| Citkowicz 2012 | a, b, adjusted mean and χ² of the beta selection model | 1.61, 1.53, 1.33; 5.82 | 0.00, 2.45, −0.41; 9.91 | The likelihood has several maxima. The reported one is real, and the app's likelihood gives all its numbers from a start nearby, but it is not the highest. metafor finds the app's solution, and so does the author's own code (appendix, p. 149) from a start near it. The author doubts the reported mean too: it is larger than every observed effect. |
| Tipton 2015, Table 6 | intercept | 0.704 | 0.740 | Misprint: the printed SE (0.320) and p (.030) are those of 0.740. |
| Tipton 2015, Table 6 | CR2 SE / CR1 SE: intercept, personal, wave_c, wave_m | 1.044, 1.087, 0.920, 0.991 | 1.045, 1.084, 0.935, 0.987 | The paper divided the SEs rounded to 3 decimals, which gives all five printed ratios. `robumeta` gives the app's values. |
| Tipton 2015, Table 6 | p of the intercept with CR2 | .055 | .054 | Probably rounded twice: .05445, then .0545, then .055. `robumeta` gives the app's value. |
| Viechtbauer & López-López 2022, p. 11 | location-scale model with the subject: F test of the scale part (p) | F(2, 45) = 3.32 (.045) | not given | The τ² of the social science studies is estimated as 0, so a scale coefficient is infinite. The app then gives no standard error for it and no test of the scale part, and says so. metafor gives the reported values. |
| Francis 2012 | expected number of significant studies | 4.65 | 4.67 | The paper calculates power from the t distribution, the app and metafor from the normal one. |
| Preston 2004 | half-normal and negative exponential models: CI for the OR; SE of b | 0.45–1.13, 0.41–1.4; 3.23, 2.65 | 0.49–1.04, 0.48–1.20; 2.99, 2.35 | τ² is estimated as 0. The paper still counts it as estimated, the app and metafor as known. A likelihood written in R from equations 3.1–3.6, with the expected information matrix and τ² counted, gives 0.449–1.133 and 0.411–1.395; 3.238 and 2.653. |
| Preston 2004 | negative exponential model: OR | 0.75 | 0.76 | The value is 0.7573, probably cut off: b matches. metafor gives the app's value. |
| Preston 2004 | MH: CI; Q | 0.47–0.81; 6.52 | 0.46–0.80; 6.53 | CI unknown; metafor gives the app's. Q is 6.528, probably cut off. |
| Shi 2023, Table 3b | \|T2\| of the logarithms: Chen, nonsurvivors and survivors; Du, nonsurvivors and survivors; Wang, nonsurvivors | 0.083, 0.205; 0.016, 0.151; 0.495 | 0.079, 0.219; 0.024, 0.149; 0.507 | The paper rounded the logarithms to 2 decimals: with that the app gives all six values of the table (the sixth, Wang's survivors, rounds to the same either way). `conv.fivenum()` gives the app's values. |
| Shi 2023, Table 3b | decision for Chen's survivors (critical value 0.209) | not reject | reject | As above: 0.219 with exact logarithms. So in Fig. 7b that group is estimated only with "Estimate also if the test is significant". |
| Shi 2023, Fig. 7b | mean of Chen's nonsurvivors; mean and SD of Du's nonsurvivors | 37.1; 30.2, 14.2 | 37.0; 30.1, 14.3 | `conv.fivenum()` gives the app's values. Probably slips in two correction terms of the log-normal formulas (Shi et al. 2020b, eqs. 20 and 22): without the 0.75·σ⁴/n term in the correction of the mean, and with σ⁴ divided by 1 + 3.93/n (the constant for all five values) instead of 1 + 19.2/n^1.2 for the SD, all eight printed log-normal means and SDs come out. A reconstruction, found by trying variants, not a proof. |
| Shi 2023, Fig. 7b | CI of Chen's SMD | 0.30, 0.79 | 0.29, 0.78 | Follows from the means and SDs above: with the printed ones, and with the reconstructed ones, metafor's limits round to the paper's. |
| Shi 2023, Fig. 7b | pooled SMD: random effects, fixed effect, τ² | 0.40, 0.46, 0.0527 | 0.39 (0.395), 0.45 (0.454), 0.0522 | Follows from the means and SDs above: with the reconstructed ones metafor gives 0.395, 0.455 and 0.0527; with the printed (rounded) ones 0.395, 0.455 and 0.0519. |
| Riley et al. 2018, Table 4 | weight of study 2 in B, E and G against A; of study 21 in G against A (percent) | 0.02, 0.01, 0.23; 31.02 | 0.01, 0.00, 0.22; 31.03 | Unknown. The values are 0.0147, 0.0048, 0.2236 and 31.0271, also from equations 11 and 12 of the paper in R (`scripts/published.R`). The other 192 weights, the estimates, their SEs and τ² match. |

## Choices made

- **Normand (MD):** the paper uses one pooled SD per study. The app, like metafor by default, uses the two SDs
  separately, so the pooled SD is entered for both groups.
- **van Houwelingen (latitude model):** the SAS output in the paper has 0.37109 and 0.10597 for the intercept and its SE.
  metafor with strict convergence and the app give 0.37107 and 0.10597; 4 decimals are compared.
- **Stijnen (GLMM):** the text says that the intervals use the t distribution, but those in the tables are normal (z), which is what is compared. The numbers in Table VI
  (catheter days of the treated groups) are not those the paper used: its appendix has others, which give the printed results. metadat has those too, some differing by one day.
  The P-values for heterogeneity in Table III are not compared, because it is not clear which test they are (`docs/benchmark-data.md`, "GLMM").
- **Jackson et al. 2018:** the counts are typed from Table 3. Only the model that the app has is compared (model 7).
- **Molloy:** the abstract does not say whether r or Fisher's z was pooled. Both give the reported numbers.
- **Assink:** the paper uses t-based intervals and the app normal ones, so the CI is not compared.
- **Hedges, Tipton & Johnson:** the study data are Table A1 (`scripts/hedges2010.csv`), with the variance of *d* for two equal groups, 4/n + d²/(2(n − 2)), which gives the
  variances printed in Appendix B. The first two rows of Table IV average the effects of each study first, which the app does not do.
- **Fisher & Tipton:** the paper uses `small = TRUE`, which is CR2 with Satterthwaite df. I² is not compared: the app
  gives none for this model.
- **Tipton 2015:** the column HTJ is CR1 in the app (the factor m/(m − p) and m − p df), the column MBBS is CR2. The wave of measurement is entered as two
  moderators, the mean of each study and the difference from it, as in the paper. The jackknife (JKS) is not in the app.
  For the p-value of wave_c with MBBS, the text on p. 391 has .037 and the table .039; the table is compared, and the app gives .0389.
- **Tipton & Pustejovsky 2015:** the categories are entered as moderators of 0 and 1, and each factor is tested by a joint test of its columns (no button for this:
  the app has RVE without moderators on screen). In the subset of 32 studies, one category of the evaluator's independence has no studies, so that factor has 2
  columns, as in the paper. The naive F-test (CR2 with m − p df) is not in the app, and "p < .001" is not compared.
- **Berkey:** each study has its own within-study covariance, which the app's screen cannot take (it asks for one
  correlation). Only the underlying function is tested. The fixed-effect results for attachment level are not compared:
  the paper has −0.394 and −0.012, metafor −0.398 and −0.013. The study variances are printed with 4 decimals (one is 0.0008),
  and that rounding is enough to explain it.
- **Harbord et al. 2006 and Rücker et al. 2008 (not included):** the formulas match the app's, but neither paper prints the data of its
  example. `dat.hartmannboyce2018` in metadat is a later version of Harbord's review and gives other results (Q = 68.6 for 50 trials,
  the paper has 62.0 for 51).
- **Simmons & Simonsohn:** each test result is entered as the z-value with the same p-value. The test statistics are
  in the authors' disclosure table (osf.io/ujpyn), read from a copy in the GitHub repository nicebread/p-checker.
- **van Assen (McCall data):** the p-uniform results in the paper use another estimator (Fisher's method), so they
  are not compared. Egger's test is not compared either: the paper gives z = 2.24 from a
  meta-regression with known variances, the app the classic regression test (t = 5.41).
- **van Assen (excess significance):** the paper's p (.013) is two-tailed and from χ², the app's is exact and one-tailed,
  so only χ² is compared. The app calculates χ² but does not show it.
- **Ioannidis & Trikalinos 2007 (not included):** the χ² p-values in Table 2 follow from the printed O, E and number of
  studies, but the study data are not printed, so the app's E cannot be checked. The same goes for the ESP example in
  Stanley et al. 2021 and those in Francis 2013.
- **Citkowicz 2012:** the paper based on this dissertation (Citkowicz & Vevea 2017, 10.1037/met0000119) could not be read. The I² (49.76%) is
  not compared: it is (Q − df)/Q, the app's is based on τ². The second analysis has a moderator, which the app's selection models do not take.
  The other datasets in the dissertation are not printed.
- **Preston et al. 2004:** as in the paper, the three trials without events are left out. The models that also use the precision, and the
  logistic one, are not in the app. metafor gives the paper's b and OR for the logistic model (3.34, 0.74).
- **Francis 2012:** the effects are entered as Cohen's h with variance 1/n₁ + 1/n₂. The paper counts nine significant studies in the expected
  direction. The app also counts nine, but one is in the other direction (h = −0.675), and one that the paper must count is just
  short of significance (probably h = 0.307, z = 1.94). For that reason the exact p without the two negative studies (.090) is not compared. The other example,
  Bem 2011, uses one-tailed tests, which the app does not.
- **Shi et al. 2023:** the medians, quartiles and group sizes are Table 2. As in the paper, Chen and Du are estimated as log-normal and Zhou as normal, and Wang is
  left out (its nonsurvivors are significantly skewed, also on the log scale). Nonsurvivors are group 1. The pooled results are Hedges' *g*, as in the app.
- **Luo et al. 2018:** the values are typed from Table 1. The app gives Hedges' *g*, so *g*/J is compared with the *d* of Table 3 (controls minus cases). Studies 1 to 3
  are estimated anyway, as in the paper: studies 1 and 2 are significantly skewed. Study 7 reports mean and range, so only its SDs are estimated. Study 5 has 24 and 24
  people in Table 1 but 22 and 23 in Tables 2 and 3; 22 and 23 are used, which give the printed *d* (0.3353; 24 and 24 give 0.3347). Not compared: study 6, which
  reports an odds ratio only; the column "SE", which holds variances of another formula; the weights and the pooled result, which follow from those.
- **Network meta-analyses (Rücker & Schwarzer; Balduzzi et al.):** both papers used netmeta with its defaults, so the app is run with DL for τ², normal intervals
  and placebo as the reference, and "small values are better" (HbA1c, time off, exacerbations). The data of Stowe and Baker have one row per arm. netmeta's `Stowe2010` and
  `Baker2009` are the same tables as metadat's. netmeta's `Senn2013`, which the first paper analysed, has one row per comparison (28 contrasts, one study with three arms),
  rounded to 4 decimals. The app is run on those rows as reported effects, and also on the arms in metadat's `dat.senn2013`, whose differences and standard errors between
  arms are those contrasts. Both give all the printed numbers. The 90 numbers of Table 2 are, for each pair of treatments, the certainty that the first is better
  than the second (1 − p/2 or p/2 of the comparison). In Baker's data one study has an event in every participant; the app leaves it out, as the paper does. Not compared:
  netmeta's interval of I², which comes from Q and is not the app's Q-profile interval; what these entries do not compare (the Q of each design and after leaving out a design,
  rankograms and SUCRA; the Q of each design of Senn 2013 is compared in the entry of Krahn et al.); what the app does not give (the net heat plot, the component network
  meta-analysis of the Baker data); and "p < .0001".
- **Riley et al. 2018:** the study data are Table 3, typed from the paper. As in the paper, REML with treatment A as the reference. The weights of Table 4 are those of the
  two-stage analysis. The paper prints the numbers of its one-stage model too, which the app does not have.
- **Krahn et al. 2013:** from the arm data of `dat.senn2013`. The reported effects of the same studies have SEs rounded to 4 decimals and give Q = 96.99 instead of the printed 96.98.
  The paper prints some p-values only as "< 0.001"; these are not typed.
- **Lehmann, Assink, Berkey, Hedges, Fisher & Tipton:** entered as effects and variances, so these test the pooling, not
  the effect-size formulas.

- **Carter et al. 2015:** the study data are Table 1 (`scripts/carter2015.csv`). Three datasets are left out. *Standardized
  tests*: some printed variances cannot be right (0.03 with 15 people per group, 0.07 with 64), and Q is 30.1 instead of 22.04.
  *Impossible anagrams*: g (0.47, paper 0.46), its lower limit and τ² are just outside the range the rounding allows, so there is probably another misprint.
  *Combined*: the paper does not say how it treats two experiments that are in the table twice. Their excess significance
  test is not compared: it uses the random-effects estimate and no τ², the app the fixed-effect estimate and τ².
- **Stanley et al. 2021 (ego depletion):** uses 116 effects, so the two experiments that are in Carter's table twice are
  averaged. The paper counts only positive significant results, the app those in both directions, so O and E are not compared,
  only the excess and Z (the app's √χ²).
- **Vevea & Woods (weights):** typed from Table 1 of the paper. metafor's help page has an error there, see
  `docs/benchmark-data.md`.
- **Vevea & Woods, Table 3:** the paper uses a moderator and no τ². The app has no selection model for that, so only
  the likelihood function is tested, separately for the two groups. Table 4 needs a continuous moderator and is left out.
- **Viechtbauer & López-López 2022:** the study data are `dat.bangertdrowns2004`, with the sample size divided by 100 and the subjects in three groups
  (mathematics, science, social science) of 28, 9 and 11 studies, as in the paper. The paper's mean effects of the science and social science studies are
  the intercept of the app when that group is the reference. The likelihood ratio test (4.83) is calculated from the app's two log-likelihoods: the app has
  no button for it. The paper used metafor, so this result is published, but not independent of the metafor cross-check. Not compared: what is not in the app (see [Not covered](#not-covered)), and "p < .001".

- **Viechtbauer 2010:** this is the paper that introduced metafor, so its Egger result was calculated with metafor. It is
  published, but not independent of the metafor cross-check. The Stata example is.
- **Stata manual:** the study data are Stata's own (`pupiliqset.dta`), with standard errors of 3 decimals. metadat has the same studies with
  rounded variances (`dat.raudenbush1985`), which give a slope of 1.6243 instead of 1.6277.
- **Egger et al. 1997 (not included):** the authors ran the regression with and without weights 1/v and report the intercept
  further from zero. The app, like metafor and Stata, uses the version without them. For the 15 magnesium trials before ISIS-4
  (`dat.egger2001`) the weighted version gives the printed −1.36 (90% CI −2.06 to −0.66), with p = .0044 (paper .005); the app gives
  −1.19. The trials behind the other intercepts are not listed.
- **Holgado et al. 2020:** t and n come from the authors' file (osf.io/s5tz6, `Data-meta-mf_Long_20200831.xlsx`), copied to
  `scripts/holgado2020.csv`. That file gives the results of the original article. The numbers compared are those of the
  correction, for which the sign of one study (Filipas et al. 2018) is inverted, as the correction says. The authors fitted the
  selection model with weightr, not metafor. The paper does not print the estimated weight. The analysis of perceived exertion
  is left out: the corrections listed there give Q = 59.32, the paper 59.08.

## Not covered

- **Power selection model:** no published result found (searched 2026-12-23). It is checked against metafor.
- **Egger, other results:** Baskerville et al. 2012 reports p = .003 for both Egger and Begg; metafor gives .002 and .005.
- **Location-scale models:** the paper's AICc, profile likelihood intervals and predictions are not in the app.
- **SMD from reported means and SDs:** covered against metafor in `scripts/crosscheck.R`; here only in studies 4 and 5 of Luo.
- **Means and SDs from an SE or a CI, and from all five quantiles:** no published result here; checked against R (`js/tests/crosscheck_convert.json`).
- **Network meta-analysis of hazard ratios:** no published result here. Woods, Hawkins & Scott (2010) is the usual example, but its printed results come from a
  Bayesian model that also uses event counts of three trials, and its largest trial reports only five of the six hazard ratios of its four arms, so the app leaves it out.
  Hazard ratios are checked against R (`js/tests/crosscheck_network.json`).
