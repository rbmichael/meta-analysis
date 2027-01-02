# References

Papers used to check the app's formulas and published results. **Only this list is in git.** The papers are copyrighted,
so the files exist only on the maintainer's computer (see `.gitignore`). Read the paper here before changing a formula it covers.

File names are first author and year. To add one, save it in this folder and add a row.

## In this folder

| File | Paper | DOI | Used for |
|---|---|---|---|
| `assink2016.pdf` | Assink & Wibbelink 2016, Fitting three-level meta-analytic models in R | 10.20982/tqmp.12.3.p154 | published result: three-level model |
| `balduzzi2023.pdf` | Balduzzi et al. 2023, netmeta: An R package for network meta-analysis using frequentist methods | 10.18637/jss.v106.i02 | network meta-analysis: overview of the formulas (section 3); published results (section 5: Stowe 2010, Baker 2009) |
| `berkey1998.pdf` | Berkey et al. 1998, Meta-analysis of multiple outcomes by regression with random effects | 10.1002/(SICI)1097-0258(19981130)17:22<2537::AID-SIM953>3.0.CO;2-C | published results (Table II): multivariate model, meta-regression |
| `carter2015.pdf` | Carter et al. 2015, A series of meta-analytic tests of the depletion effect | 10.1037/xge0000083 | study data (Table 1) and published results (Tables 3, 6, 7) |
| `chaimani2013.pdf` | Chaimani, Higgins, Mavridis, Spyridonos & Salanti 2013, Graphical tools for network meta-analysis in STATA | 10.1371/journal.pone.0076654 | funnel plot of a network (section 4.2): effect minus the direct estimate of its comparison; the order of the treatments must stand for an expected direction; asymmetry is no evidence of publication bias |
| `citkowicz2012.pdf` | Citkowicz 2012, A parsimonious weight function for modeling publication bias (dissertation, UC Merced) | escholarship.org/uc/item/9hw610q5 | beta selection model; published result (chapter 6) |
| `deeks2005.pdf` | Deeks, Macaskill & Irwig 2005, tests of publication bias in reviews of diagnostic test accuracy | 10.1016/j.jclinepi.2005.01.016 | Deeks' test |
| `dias2010.pdf` | Dias, Welton, Caldwell & Ades 2010, Checking consistency in mixed treatment comparison meta-analysis | 10.1002/sim.3767 | network meta-analysis: direct against indirect evidence by back-calculation (section 3.4, eqs. 4 and 5) |
| `egger1997.pdf` | Egger, Davey Smith, Schneider & Minder 1997, Bias in meta-analysis detected by a simple, graphical test | 10.1136/bmj.315.7109.629 | Egger's test: formula; why its results are not in the published-results check |
| `fisher2015.pdf` | Fisher & Tipton 2015, robumeta | arXiv:1503.02220 | published result: robust variance |
| `francis2012.pdf` | Francis 2012, Too good to be true: Publication bias in two prominent studies from experimental psychology | 10.3758/s13423-012-0227-9 | excess significance (TES): exact p; published result (Table 2) |
| `francis2013.pdf` | Francis 2013, Replication, statistical consistency, and publication bias | 10.1016/j.jmp.2013.02.003 | excess significance (TES) |
| `friede2016.pdf` | Friede, Röver, Wandel & Neuenschwander 2017 (online 2016), Meta-analysis of few small studies in orphan diseases | 10.1002/jrsm.1217 | Bayesian analysis: half-normal prior on τ with scale 0.5 or 1 for log odds ratios (section 6) |
| `hale2008.pdf` | Hale, Higham & Trefethen 2008, Computing A^α, log(A), and related matrix functions by contour integrals | 10.1137/070700607 | cluster-robust inference: CR2 for a cluster of more than 100 effects without eigenvectors (section 4, "Method 3") |
| `harbord2005.pdf` | Harbord, Egger & Sterne 2006 (online 2005), A modified test for small-study effects | 10.1002/sim.2380 | Harbord's test: formula (section 4), when not to use it |
| `hedges1981.pdf` | Hedges 1981, Distribution theory for Glass's estimator of effect size and related estimators | 10.3102/10769986006002107 | one-sample SMD: variance (p. 117), exact variance (Theorem 1) |
| `hedges2010.pdf` | Hedges, Tipton & Johnson 2010, Robust variance estimation in meta-regression with dependent effect size estimates | 10.1002/jrsm.5 | RVE: standard error (eqs. 6 to 9), weights for correlated effects (eqs. 13 to 17) and for hierarchical effects (eqs. 18 to 20); example with data (Tables IV and A1) |
| `henmi2010.pdf` | Henmi & Copas 2010, Confidence intervals for random effects meta-analysis and robustness to publication bias | 10.1002/sim.4029 | Henmi-Copas interval; published result (p. 2978) |
| `higgins2012.pdf` | Higgins, Jackson, Barrett, Lu, Ades & White 2012, Consistency and inconsistency in network meta-analysis: concepts and models for multi-arm studies | 10.1002/jrsm.1044 | network meta-analysis: designs, design-by-treatment test; no inconsistency within a multi-arm study (section 2.5) |
| `ioannidis2007.pdf` | Ioannidis & Trikalinos 2007, An exploratory test for an excess of significant findings | 10.1177/1740774507079441 | TES |
| `ioannidis2013.pdf` | Ioannidis 2013, Clarifications on the test for excess significance | 10.1016/j.jmp.2013.03.002 | TES |
| `jackson2013.pdf` | Jackson, White & Riley 2013, A matrix-based method of moments for fitting the multivariate random effects model for meta-analysis and meta-regression | 10.1002/bimj.201200152 | network meta-analysis: τ² by the method of moments (DL) with correlated effects |
| `jackson2018.pdf` | Jackson, Law, Stijnen, Viechtbauer & White 2018, A comparison of seven random-effects models for meta-analyses that estimate the summary odds ratio | 10.1002/sim.7588 | GLMM: model 7 is the one for OR; published result (Table 4); advice on use |
| `10.1002@sim.6001.pdf` | König, Krahn & Binder 2013, Visualizing the flow of evidence in network meta-analysis and characterizing mixed treatment comparisons | 10.1002/sim.6001 | network meta-analysis: share of direct evidence, also with multi-arm studies (sections 3.4.1 and 3.4.2) |
| `krahn2013.pdf` | Krahn, Binder & König 2013, A graphical tool for locating inconsistency in network meta-analyses | 10.1186/1471-2288-13-35 | network meta-analysis: Q within and between designs (section "Decomposition of Cochran's Q"); published results (Table 3: Q within each design of Senn 2013) |
| `lehmann2018.xml` | Lehmann, Elliot & Calin-Jageman 2018, Red and perceived attractiveness | 10.1177/1474704918802412 | published result: REML with Knapp-Hartung |
| `luo2016.pdf` | Luo, Wan, Liu & Tong 2018 (online 2016), Optimally estimating the sample mean from the sample size, median, mid-range, and/or mid-quartile range | 10.1177/0962280216669183 | mean from a median with quartiles and/or minimum and maximum (eqs. 7, 11, 15); published results (Tables 1 and 3) |
| `macaskill2001.pdf` | Macaskill, Walter & Irwig 2001, A comparison of methods to detect publication bias in meta-analysis | 10.1002/sim.698 | weights of Peters' test (section 2) |
| `normand1999.pdf` | Normand 1999, Meta-analysis: formulating, evaluating, combining, and reporting | 10.1002/(SICI)1097-0258(19990215)18:3<321::AID-SIM28>3.0.CO;2-P | published results (Tables VII, VIII, X) |
| `peters2006.pdf` | Peters et al. 2006, Comparison of two methods to detect publication bias | 10.1001/jama.295.6.676 | Peters' test |
| `preston2004.pdf` | Preston, Ashby & Smyth 2004, Adjusting for publication bias: modelling the selection process | 10.1111/j.1365-2753.2003.00457.x | half-normal and negative exponential selection models; published result (Figs. 2 and 7, Table 1) |
| `riley2018.pdf` | Riley, Ensor, Jackson & Burke 2018 (online 2017), Deriving percentage study weights in multi-parameter meta-analysis models: with application to meta-regression, network meta-analysis and one-stage individual participant data models | 10.1177/0962280216688033 | network meta-analysis: contribution of each study to an estimate (section 3.1, eqs. 10a, 11 and 12); published weights (Tables 3 and 4) |
| `10.1002@jrsm.1475.pdf` | Röver et al. 2021, On weakly informative prior distributions for the heterogeneity parameter in Bayesian random-effects meta-analysis | 10.1002/jrsm.1475 | Bayesian analysis: how to choose the prior on τ for each kind of effect (section 4), examples (section 5) |
| `10.1002@jrsm.1058.pdf` | Rücker 2012, Network meta-analysis, electrical networks and graph theory | 10.1002/jrsm.1058 | network meta-analysis: the method of netmeta (section 2) |
| `rucker2008.pdf` | Rücker, Schwarzer & Carpenter 2008, Arcsine test for publication bias in meta-analyses with binary outcomes | 10.1002/sim.2971 | Rücker's tests without and with τ² (section 2, "AS-Egger" and "AS-Thompson") |
| `10.1002@sim.6236.pdf` | Rücker & Schwarzer 2014, Reduce dimension or reduce weights? Comparing two approaches to multi-arm studies in network meta-analysis | 10.1002/sim.6236 | network meta-analysis: multi-arm studies (section 3), τ² by the method of moments and I² (section 3.6, eqs. 4 to 6) |
| `rucker2015.pdf` | Rücker & Schwarzer 2015, Ranking treatments in frequentist network meta-analysis works without resampling methods | 10.1186/s12874-015-0060-8 | network meta-analysis: P-scores; published results (Tables 2 and 3, Fig. 4: Senn 2013) |
| `salanti2011.pdf` | Salanti, Ades & Ioannidis 2011, Graphical methods and numerical summaries for presenting results from multiple-treatment meta-analysis: an overview and tutorial | 10.1016/j.jclinepi.2010.03.016 | network meta-analysis: rank probabilities, rankogram and SUCRA (section 3.3); the SUCRA printed below Table 1 is a test |
| `shi2020.pdf` | Shi, Luo, Weng, Zeng, Lin, Chu & Tong 2020, Optimally estimating the sample standard deviation from the five-number summary | 10.1002/jrsm.1429 | SD from quartiles with minimum and maximum (eq. 10) |
| `shi2020-2.pdf` | Shi, Tong, Wang & Genton 2020, Estimating the mean and variance from the five-number summary of a log-normal distribution | 10.4310/sii.2020.v13.n4.a9 | mean and SD from the same values of log-normal data, with bias correction (sections 2 and 3) |
| `shi2023.pdf` | Shi, Luo, Wan, Liu, Liu, Bian & Tong 2023, Detecting the skewness of data from the five-number summary and its application in meta-analysis (arXiv version 2010.05749v2) | 10.1177/09622802231172043 | tests for skewness and their critical values (section 3); published results (Tables 2 and 3, Fig. 7b) |
| `simmons2017.pdf`, `simmons2017_disclosure.xlsx` | Simmons & Simonsohn 2017, Power posing: P-curving the evidence, and its disclosure table | 10.1177/0956797616658563 | published result: p-curve |
| `simonsohn2014.pdf` | Simonsohn, Nelson & Simmons 2014, P-curve: A key to the file-drawer | 10.1037/a0033242 | p-curve |
| `simonsohn2015.pdf` | Simonsohn, Simmons & Nelson 2015, Better P-curves | 10.1037/xge0000104 | p-curve: Stouffer's method, half curve, rule for "evidential value" |
| `stanley2013.pdf` | Stanley & Doucouliagos 2014 (online 2013), Meta-regression approximations to reduce publication selection bias | 10.1002/jrsm.1095 | FAT-PET, PET-PEESE; published result (Tables 9, A1) |
| `stanley2017.pdf` | Stanley, Doucouliagos & Ioannidis 2017, Finding the power to reduce publication bias | 10.1002/sim.7228 | WAAP-WLS; rule for choosing PET or PEESE |
| `stanley2017_2.pdf` | Stanley 2017, Limitations of PET-PEESE and other meta-analysis methods | 10.1177/1948550617693062 | rule for choosing PET or PEESE; limits of the method |
| `stanley2021.pdf` | Stanley et al. 2021, Detecting publication selection bias through excess statistical significance | 10.1002/jrsm.1512 | TES; published result (section 5) |
| `stijnen2010.pdf` | Stijnen, Hamza & Özdemir 2010, Random effects meta-analysis of event outcome in the framework of the GLMM | 10.1002/sim.4040 | GLMM: the likelihoods (eqs. 7, 10, 13, 15); published results (Tables II, III, VII, VIII) |
| `tipton2015.pdf` | Tipton 2015 (online 2014), Small sample adjustments for robust variance estimation with meta-regression | 10.1037/met0000011 | cluster-robust inference: CR2 and Satterthwaite df for coefficients; fewer than 4 df |
| `tipton2015-2.pdf` | Tipton & Pustejovsky 2015, Small-sample adjustments for tests of moderators and model fit using robust variance estimation in meta-regression | 10.3102/1076998615606099 | cluster-robust inference: CR2, joint tests with Hotelling's T-squared (HTZ) |
| `vanaert2016.pdf` | van Aert, Wicherts & van Assen 2016, Conducting meta-analyses based on p values | 10.1177/1745691616650874 | p-uniform: advice on use; published result (Table 2) |
| `vanassen2015.pdf` | van Assen, van Aert & Wicherts 2015, Meta-analysis using effect size distributions of only statistically significant studies | 10.1037/met0000025 | p-uniform; published result |
| `vanhouwelingen2002.pdf` | van Houwelingen, Arends & Stijnen 2002, Advanced methods in meta-analysis | 10.1002/sim.1040 | published results: ML, profile likelihood, meta-regression |
| `vevea2005.pdf` | Vevea & Woods 2005, Sensitivity analysis using a priori weight functions | 10.1037/1082-989X.10.4.428 | selection model weights; published results |
| `viechtbauer2006.pdf` | Viechtbauer 2007 (online 2006), Confidence intervals for the amount of heterogeneity in meta-analysis | 10.1002/sim.2514 | intervals for τ²; published results (Table II) |
| `viechtbauer2022.pdf` | Viechtbauer & López-López 2022, Location-scale models for meta-analysis | 10.1002/jrsm.1562 | location-scale model: likelihoods and tests (section 2); published results (section 3, Tables 1 to 3) |
| `wan2014.pdf` | Wan, Wang, Liu & Tong 2014, Estimating the sample mean and standard deviation from the sample size, median, range and/or interquartile range | 10.1186/1471-2288-14-135 | SD from quartiles, or from minimum and maximum (eqs. 9 and 16) |
| `woods2010.pdf` | Woods, Hawkins & Scott 2010, Network meta-analysis on the log-hazard scale, combining count and hazard ratio statistics accounting for multi-arm trials: a tutorial | 10.1186/1471-2288-10-54 | read, not used: its results cannot be reproduced from reported hazard ratios alone (see published-results.md, "Not covered") |

## Wanted

- Gleser & Olkin 2009, Stochastically dependent effect sizes, in Cooper, Hedges & Valentine (Eds.), The Handbook of Research Synthesis and
  Meta-Analysis, 2nd ed., pp. 357-376 (no DOI known): covariance of SMDs that share an arm, for network meta-analysis. Until then:
  <https://www.metafor-project.org/doku.php/analyses:gleser2009>, which recalculates its examples.
- Citkowicz & Vevea 2017, A parsimonious weight function for modeling publication bias, 10.1037/met0000119: another published result for the
  beta selection model (data: probably `dat.baskerville2012`). Not accessible so far; the 2012 dissertation covers the model.
