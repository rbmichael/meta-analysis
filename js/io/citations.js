// =============================================================================
// citations.js — the references of the reports: which works a report cites, and how they are written
// =============================================================================
// Each text is that of the guide (guide.js), the About page and README, with the DOI added; run-texts.mjs compares them.
//
//   collectCitations(args, plotShown) → keys of CITATIONS for the methods used. args: as for buildReport()
//   mvCitations()                     → the same for the Multivariate reports
//   networkCitations(args)            → the same for the Network reports. args: appState.reportArgs after a run in Network mode
//   references(keys)                  → their texts as HTML, in alphabetical order

import { conversionWorks, hasHTZ, pCurveProblem, regressionProblem, selModelProblem } from "./sections.js";

export const CITATIONS = {
  // Pooling
  MH: `Mantel, N., &amp; Haenszel, W. (1959). Statistical aspects of the analysis of data from retrospective studies of disease. <em>Journal of the National Cancer Institute, 22</em>(4), 719–748. <a href="https://doi.org/10.1093/jnci/22.4.719">https://doi.org/10.1093/jnci/22.4.719</a>`,
  MH_OR: `Robins, J. M., Breslow, N., &amp; Greenland, S. (1986). Estimators of the Mantel-Haenszel variance consistent in both sparse data and large-strata limiting models. <em>Biometrics, 42</em>(2), 311–323. <a href="https://doi.org/10.2307/2531052">https://doi.org/10.2307/2531052</a>`,
  MH_RR: `Greenland, S., &amp; Robins, J. M. (1985). Estimation of a common effect parameter from sparse follow-up data. <em>Biometrics, 41</em>(1), 55–68. <a href="https://doi.org/10.2307/2530643">https://doi.org/10.2307/2530643</a>`,
  MH_RD: `Sato, T., Greenland, S., &amp; Robins, J. M. (1989). On the variance estimator for the Mantel-Haenszel risk difference. <em>Biometrics, 45</em>(4), 1323–1324.`,
  PETO: `Yusuf, S., Peto, R., Lewis, J., Collins, R., &amp; Sleight, P. (1985). Beta blockade during and after myocardial infarction: An overview of the randomized trials. <em>Progress in Cardiovascular Diseases, 27</em>(5), 335–371. <a href="https://doi.org/10.1016/s0033-0620(85)80003-7">https://doi.org/10.1016/s0033-0620(85)80003-7</a>`,
  GLMM: `Stijnen, T., Hamza, T. H., &amp; Özdemir, P. (2010). Random effects meta-analysis of event outcome in the framework of the generalized linear mixed model with applications in sparse data. <em>Statistics in Medicine, 29</em>(29), 3046–3067. <a href="https://doi.org/10.1002/sim.4040">https://doi.org/10.1002/sim.4040</a>`,

  // Estimators of τ²
  REML: `Viechtbauer, W. (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. <em>Journal of Educational and Behavioral Statistics, 30</em>(3), 261–293. <a href="https://doi.org/10.3102/10769986030003261">https://doi.org/10.3102/10769986030003261</a>`,
  DL: `DerSimonian, R., &amp; Laird, N. (1986). Meta-analysis in clinical trials. <em>Controlled Clinical Trials, 7</em>(3), 177–188. <a href="https://doi.org/10.1016/0197-2456(86)90046-2">https://doi.org/10.1016/0197-2456(86)90046-2</a>`,
  PM: `Paule, R. C., &amp; Mandel, J. (1982). Consensus values and weighting factors. <em>Journal of Research of the National Bureau of Standards, 87</em>(5), 377–385. <a href="https://doi.org/10.6028/jres.087.022">https://doi.org/10.6028/jres.087.022</a>`,
  EB: `Morris, C. N. (1983). Parametric empirical Bayes inference: Theory and applications. <em>Journal of the American Statistical Association, 78</em>(381), 47–55. <a href="https://doi.org/10.1080/01621459.1983.10477920">https://doi.org/10.1080/01621459.1983.10477920</a>`,
  MEDIAN: `Viechtbauer, W. (2021). Median-unbiased estimators for the amount of heterogeneity in meta-analysis. European Congress of Methodology, Valencia, Spain. https://www.wvbauer.com/lib/exe/fetch.php/talks:2021_viechtbauer_eam_median_tau2.pdf`,
  HE: `Hedges, L. V. (1983). A random effects model for effect sizes. <em>Psychological Bulletin, 93</em>(2), 388–395. <a href="https://doi.org/10.1037/0033-2909.93.2.388">https://doi.org/10.1037/0033-2909.93.2.388</a>`,
  HS: `Hunter, J. E., &amp; Schmidt, F. L. (2004). <em>Methods of meta-analysis: Correcting error and bias in research findings</em> (2nd ed.). SAGE.`,
  HSk: `Brannick, M. T., Potter, S. M., Benitez, B., &amp; Morris, S. B. (2019). Bias and precision of alternate estimators in meta-analysis: Benefits of blending Schmidt-Hunter and Hedges approaches. <em>Organizational Research Methods, 22</em>(2), 490–514. <a href="https://doi.org/10.1177/1094428117741966">https://doi.org/10.1177/1094428117741966</a>`,
  SJ: `Sidik, K., &amp; Jonkman, J. N. (2005). Simple heterogeneity variance estimation for meta-analysis. <em>Journal of the Royal Statistical Society: Series C (Applied Statistics), 54</em>(2), 367–384. <a href="https://doi.org/10.1111/j.1467-9876.2005.00489.x">https://doi.org/10.1111/j.1467-9876.2005.00489.x</a>`,
  GENQ: `DerSimonian, R., &amp; Kacker, R. (2007). Random-effects model for meta-analysis of clinical trials: An update. <em>Contemporary Clinical Trials, 28</em>(2), 105–114. <a href="https://doi.org/10.1016/j.cct.2006.04.004">https://doi.org/10.1016/j.cct.2006.04.004</a>`,
  TAU2: `Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., &amp; Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79. <a href="https://doi.org/10.1002/jrsm.1164">https://doi.org/10.1002/jrsm.1164</a>`,

  // Confidence and prediction intervals, heterogeneity
  KH: `Knapp, G., &amp; Hartung, J. (2003). Improved tests for a random effects meta-regression with a single covariate. <em>Statistics in Medicine, 22</em>(17), 2693–2710. <a href="https://doi.org/10.1002/sim.1482">https://doi.org/10.1002/sim.1482</a>`,
  T: `Follmann, D. A., &amp; Proschan, M. A. (1999). Valid inference in random effects meta-analysis. <em>Biometrics, 55</em>(3), 732–737. <a href="https://doi.org/10.1111/j.0006-341x.1999.00732.x">https://doi.org/10.1111/j.0006-341x.1999.00732.x</a>`,
  PL: `Hardy, R. J., &amp; Thompson, S. G. (1996). A likelihood approach to meta-analysis with random effects. <em>Statistics in Medicine, 15</em>(6), 619–629. <a href="https://doi.org/10.1002/(sici)1097-0258(19960330)15:6&lt;619::aid-sim188&gt;3.0.co;2-a">https://doi.org/10.1002/(sici)1097-0258(19960330)15:6&lt;619::aid-sim188&gt;3.0.co;2-a</a>`,
  PI: `Higgins, J. P. T., Thompson, S. G., &amp; Spiegelhalter, D. J. (2009). A re-evaluation of random-effects meta-analysis. <em>Journal of the Royal Statistical Society A, 172</em>(1), 137–159. <a href="https://doi.org/10.1111/j.1467-985x.2008.00552.x">https://doi.org/10.1111/j.1467-985x.2008.00552.x</a>`,
  Q: `Cochran, W. G. (1954). The combination of estimates from different experiments. <em>Biometrics, 10</em>(1), 101–129. <a href="https://doi.org/10.2307/3001666">https://doi.org/10.2307/3001666</a>`,
  I2: `Higgins, J. P. T., &amp; Thompson, S. G. (2002). Quantifying heterogeneity in a meta-analysis. <em>Statistics in Medicine, 21</em>(11), 1539–1558. <a href="https://doi.org/10.1002/sim.1186">https://doi.org/10.1002/sim.1186</a>`,
  QPROFILE: `Viechtbauer, W. (2007). Confidence intervals for the amount of heterogeneity in meta-analysis. <em>Statistics in Medicine, 26</em>(1), 37–52. <a href="https://doi.org/10.1002/sim.2514">https://doi.org/10.1002/sim.2514</a>`,
  CLES: `McGraw, K. O., &amp; Wong, S. P. (1992). A common language effect size statistic. <em>Psychological Bulletin, 111</em>(2), 361–365. <a href="https://doi.org/10.1037/0033-2909.111.2.361">https://doi.org/10.1037/0033-2909.111.2.361</a>`,

  // Means and SDs from medians, quartiles, minimum and maximum
  LUO: `Luo, D., Wan, X., Liu, J., &amp; Tong, T. (2018). Optimally estimating the sample mean from the sample size, median, mid-range, and/or mid-quartile range. <em>Statistical Methods in Medical Research, 27</em>(6), 1785–1805. <a href="https://doi.org/10.1177/0962280216669183">https://doi.org/10.1177/0962280216669183</a>`,
  WAN: `Wan, X., Wang, W., Liu, J., &amp; Tong, T. (2014). Estimating the sample mean and standard deviation from the sample size, median, range and/or interquartile range. <em>BMC Medical Research Methodology, 14</em>, 135. <a href="https://doi.org/10.1186/1471-2288-14-135">https://doi.org/10.1186/1471-2288-14-135</a>`,
  SHI_SD: `Shi, J., Luo, D., Weng, H., Zeng, X.-T., Lin, L., Chu, H., &amp; Tong, T. (2020). Optimally estimating the sample standard deviation from the five-number summary. <em>Research Synthesis Methods, 11</em>(5), 641–654. <a href="https://doi.org/10.1002/jrsm.1429">https://doi.org/10.1002/jrsm.1429</a>`,
  SHI_LOG: `Shi, J., Tong, T., Wang, Y., &amp; Genton, M. G. (2020). Estimating the mean and variance from the five-number summary of a log-normal distribution. <em>Statistics and Its Interface, 13</em>(4), 519–531. <a href="https://doi.org/10.4310/sii.2020.v13.n4.a9">https://doi.org/10.4310/sii.2020.v13.n4.a9</a>`,
  SHI_TEST: `Shi, J., Luo, D., Wan, X., Liu, Y., Liu, J., Bian, Z., &amp; Tong, T. (2023). Detecting the skewness of data from the five-number summary and its application in meta-analysis. <em>Statistical Methods in Medical Research, 32</em>(7), 1338–1360. <a href="https://doi.org/10.1177/09622802231172043">https://doi.org/10.1177/09622802231172043</a>`,

  // Dependent effects
  RVE: `Hedges, L. V., Tipton, E., &amp; Johnson, M. C. (2010). Robust variance estimation in meta-regression with dependent effect size estimates. <em>Research Synthesis Methods, 1</em>(1), 39–65. <a href="https://doi.org/10.1002/jrsm.5">https://doi.org/10.1002/jrsm.5</a>`,
  CR2: `Tipton, E. (2015). Small sample adjustments for robust variance estimation with meta-regression. <em>Psychological Methods, 20</em>(3), 375–393. <a href="https://doi.org/10.1037/met0000011">https://doi.org/10.1037/met0000011</a>`,
  HTZ: `Tipton, E., &amp; Pustejovsky, J. E. (2015). Small-sample adjustments for tests of moderators and model fit using robust variance estimation in meta-regression. <em>Journal of Educational and Behavioral Statistics, 40</em>(6), 604–634. <a href="https://doi.org/10.3102/1076998615606099">https://doi.org/10.3102/1076998615606099</a>`,
  THREE: `Cheung, M. W.-L. (2014). Modeling dependent effect sizes with three-level meta-analyses: A structural equation modeling approach. <em>Psychological Methods, 19</em>(2), 211–229. <a href="https://doi.org/10.1037/a0032968">https://doi.org/10.1037/a0032968</a>`,
  THREE2: `Konstantopoulos, S. (2011). Fixed effects and variance components estimation in three-level meta-analysis. <em>Research Synthesis Methods, 2</em>(1), 61–76. <a href="https://doi.org/10.1002/jrsm.35">https://doi.org/10.1002/jrsm.35</a>`,

  // Publication bias
  EGGER: `Egger, M., Davey Smith, G., Schneider, M., &amp; Minder, C. (1997). Bias in meta-analysis detected by a simple, graphical test. <em>BMJ, 315</em>(7109), 629–634. <a href="https://doi.org/10.1136/bmj.315.7109.629">https://doi.org/10.1136/bmj.315.7109.629</a>`,
  BEGG: `Begg, C. B., &amp; Mazumdar, M. (1994). Operating characteristics of a rank correlation test for publication bias. <em>Biometrics, 50</em>(4), 1088–1101. <a href="https://doi.org/10.2307/2533446">https://doi.org/10.2307/2533446</a>`,
  FAT: `Stanley, T. D. (2005). Beyond publication bias. <em>Journal of Economic Surveys, 19</em>(3), 309–345. <a href="https://doi.org/10.1111/j.0950-0804.2005.00250.x">https://doi.org/10.1111/j.0950-0804.2005.00250.x</a>`,
  FATPET: `Stanley, T. D., &amp; Doucouliagos, H. (2014). Meta-regression approximations to reduce publication selection bias. <em>Research Synthesis Methods, 5</em>(1), 60–78. <a href="https://doi.org/10.1002/jrsm.1095">https://doi.org/10.1002/jrsm.1095</a>`,
  PET10: `Stanley, T. D. (2017). Limitations of PET-PEESE and other meta-analysis methods. <em>Social Psychological and Personality Science, 8</em>(5), 581–591. <a href="https://doi.org/10.1177/1948550617693062">https://doi.org/10.1177/1948550617693062</a>`,
  FSN_R: `Rosenthal, R. (1979). The file drawer problem and tolerance for null results. <em>Psychological Bulletin, 86</em>(3), 638–641. <a href="https://doi.org/10.1037/0033-2909.86.3.638">https://doi.org/10.1037/0033-2909.86.3.638</a>`,
  FSN_O: `Orwin, R. G. (1983). A fail-safe N for effect size in meta-analysis. <em>Journal of Educational Statistics, 8</em>(2), 157–159. <a href="https://doi.org/10.3102/10769986008002157">https://doi.org/10.3102/10769986008002157</a>`,
  TF: `Duval, S., &amp; Tweedie, R. (2000). Trim and fill: A simple funnel-plot-based method of testing and adjusting for publication bias in meta-analysis. <em>Biometrics, 56</em>(2), 455–463. <a href="https://doi.org/10.1111/j.0006-341x.2000.00455.x">https://doi.org/10.1111/j.0006-341x.2000.00455.x</a>`,
  TES: `Ioannidis, J. P. A., &amp; Trikalinos, T. A. (2007). An exploratory test for an excess of significant findings. <em>Clinical Trials, 4</em>(3), 245–253. <a href="https://doi.org/10.1177/1740774507079441">https://doi.org/10.1177/1740774507079441</a>`,
  TES2: `Stanley, T. D., Doucouliagos, H., Ioannidis, J. P. A., &amp; Carter, E. C. (2021). Detecting publication selection bias through excess statistical significance. <em>Research Synthesis Methods, 12</em>(6), 776–795. <a href="https://doi.org/10.1002/jrsm.1512">https://doi.org/10.1002/jrsm.1512</a>`,
  TES3: `Francis, G. (2013). Replication, statistical consistency, and publication bias. <em>Journal of Mathematical Psychology, 57</em>(5), 153–169. <a href="https://doi.org/10.1016/j.jmp.2013.02.003">https://doi.org/10.1016/j.jmp.2013.02.003</a>`,
  WAAP: `Stanley, T. D., Doucouliagos, H., &amp; Ioannidis, J. P. A. (2017). Finding the power to reduce publication bias. <em>Statistics in Medicine, 36</em>(10), 1580–1598. <a href="https://doi.org/10.1002/sim.7228">https://doi.org/10.1002/sim.7228</a>`,
  WLS: `Stanley, T. D., &amp; Doucouliagos, H. (2017). Neither fixed nor random: Weighted least squares meta-regression. <em>Research Synthesis Methods, 8</em>(1), 19–42. <a href="https://doi.org/10.1002/jrsm.1211">https://doi.org/10.1002/jrsm.1211</a>`,
  HC: `Henmi, M., &amp; Copas, J. B. (2010). Confidence intervals for random effects meta-analysis and robustness to publication bias. <em>Statistics in Medicine, 29</em>(29), 2969–2983. <a href="https://doi.org/10.1002/sim.4029">https://doi.org/10.1002/sim.4029</a>`,
  HARBORD: `Harbord, R. M., Egger, M., &amp; Sterne, J. A. C. (2006). A modified test for small-study effects in meta-analyses of controlled trials with binary endpoints. <em>Statistics in Medicine, 25</em>(20), 3443–3457. <a href="https://doi.org/10.1002/sim.2380">https://doi.org/10.1002/sim.2380</a>`,
  PETERS: `Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., &amp; Rushton, L. (2006). Comparison of two methods to detect publication bias in meta-analysis. <em>JAMA, 295</em>(6), 676–680. <a href="https://doi.org/10.1001/jama.295.6.676">https://doi.org/10.1001/jama.295.6.676</a>`,
  DEEKS: `Deeks, J. J., Macaskill, P., &amp; Irwig, L. (2005). The performance of tests of publication bias and other sample size effects in systematic reviews of diagnostic test accuracy was assessed. <em>Journal of Clinical Epidemiology, 58</em>(9), 882–893. <a href="https://doi.org/10.1016/j.jclinepi.2005.01.016">https://doi.org/10.1016/j.jclinepi.2005.01.016</a>`,
  RUECKER: `Rücker, G., Schwarzer, G., &amp; Carpenter, J. (2008). Arcsine test for publication bias in meta-analyses with binary outcomes. <em>Statistics in Medicine, 27</em>(5), 746–763. <a href="https://doi.org/10.1002/sim.2971">https://doi.org/10.1002/sim.2971</a>`,
  THOMPSON_SHARP: `Thompson, S. G., &amp; Sharp, S. J. (1999). Explaining heterogeneity in meta-analysis: A comparison of methods. <em>Statistics in Medicine, 18</em>(20), 2693–2708. <a href="https://doi.org/10.1002/(sici)1097-0258(19991030)18:20&lt;2693::aid-sim235&gt;3.0.co;2-v">https://doi.org/10.1002/(sici)1097-0258(19991030)18:20&lt;2693::aid-sim235&gt;3.0.co;2-v</a>`,
  CONTOUR: `Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., &amp; Rushton, L. (2008). Contour-enhanced meta-analysis funnel plots help distinguish publication bias from other causes of asymmetry. <em>Journal of Clinical Epidemiology, 61</em>(10), 991–996. <a href="https://doi.org/10.1016/j.jclinepi.2007.11.010">https://doi.org/10.1016/j.jclinepi.2007.11.010</a>`,
  PCURVE: `Simonsohn, U., Nelson, L. D., &amp; Simmons, J. P. (2014). P-curve: A key to the file-drawer. <em>Journal of Experimental Psychology: General, 143</em>(2), 534–547. <a href="https://doi.org/10.1037/a0033242">https://doi.org/10.1037/a0033242</a>`,
  PCURVE2: `Simonsohn, U., Simmons, J. P., &amp; Nelson, L. D. (2015). Better p-curves: Making p-curve analysis more robust to errors, fraud, and ambitious p-hacking, a reply to Ulrich and Miller (2015). <em>Journal of Experimental Psychology: General, 144</em>(6), 1146–1152. <a href="https://doi.org/10.1037/xge0000104">https://doi.org/10.1037/xge0000104</a>`,
  PUNIF: `van Assen, M. A. L. M., van Aert, R. C. M., &amp; Wicherts, J. M. (2015). Meta-analysis using effect size distributions of only statistically significant studies. <em>Psychological Methods, 20</em>(3), 293–309. <a href="https://doi.org/10.1037/met0000025">https://doi.org/10.1037/met0000025</a>`,
  VH: `Vevea, J. L., &amp; Hedges, L. V. (1995). A general linear model for estimating effect size in the presence of publication bias. <em>Psychometrika, 60</em>(3), 419–435. <a href="https://doi.org/10.1007/bf02294384">https://doi.org/10.1007/bf02294384</a>`,
  VW: `Vevea, J. L., &amp; Woods, C. M. (2005). Publication bias in research synthesis: Sensitivity analysis using a priori weight functions. <em>Psychological Methods, 10</em>(4), 428–443. <a href="https://doi.org/10.1037/1082-989x.10.4.428">https://doi.org/10.1037/1082-989x.10.4.428</a>`,
  PRESTON: `Preston, C., Ashby, D., &amp; Smyth, R. (2004). Adjusting for publication bias: Modelling the selection process. <em>Journal of Evaluation in Clinical Practice, 10</em>(2), 313–322. <a href="https://doi.org/10.1111/j.1365-2753.2003.00457.x">https://doi.org/10.1111/j.1365-2753.2003.00457.x</a>`,
  BETA: `Citkowicz, M., &amp; Vevea, J. L. (2017). A parsimonious weight function for modeling publication bias. <em>Psychological Methods, 22</em>(1), 28–41. <a href="https://doi.org/10.1037/met0000119">https://doi.org/10.1037/met0000119</a>`,
  METAFOR: `Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48. <a href="https://doi.org/10.18637/jss.v036.i03">https://doi.org/10.18637/jss.v036.i03</a>`,

  // Subgroups and regression
  SUBGROUP: `Borenstein, M., &amp; Higgins, J. P. T. (2013). Meta-analysis and subgroups. <em>Prevention Science, 14</em>(2), 134–143. <a href="https://doi.org/10.1007/s11121-013-0377-7">https://doi.org/10.1007/s11121-013-0377-7</a>`,
  REG: `Thompson, S. G., &amp; Higgins, J. P. T. (2002). How should meta-regression analyses be undertaken and interpreted? <em>Statistics in Medicine, 21</em>(11), 1559–1573. <a href="https://doi.org/10.1002/sim.1187">https://doi.org/10.1002/sim.1187</a>`,
  SPLINE: `Harrell, F. E., Jr. (2015). <em>Regression modeling strategies</em> (2nd ed.). Springer.`,
  AIC: `Akaike, H. (1974). A new look at the statistical model identification. <em>IEEE Transactions on Automatic Control, 19</em>(6), 716–723. <a href="https://doi.org/10.1109/tac.1974.1100705">https://doi.org/10.1109/tac.1974.1100705</a>`,
  BIC: `Schwarz, G. (1978). Estimating the dimension of a model. <em>Annals of Statistics, 6</em>(2), 461–464. <a href="https://doi.org/10.1214/aos/1176344136">https://doi.org/10.1214/aos/1176344136</a>`,
  HOLM: `Holm, S. (1979). A simple sequentially rejective multiple test procedure. <em>Scandinavian Journal of Statistics, 6</em>(2), 65–70.`,
  PERM: `Higgins, J. P. T., &amp; Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. <em>Statistics in Medicine, 23</em>(11), 1663–1682. <a href="https://doi.org/10.1002/sim.1752">https://doi.org/10.1002/sim.1752</a>`,
  LS: `Viechtbauer, W., &amp; López-López, J. A. (2022). Location-scale models for meta-analysis. <em>Research Synthesis Methods, 13</em>(6), 697–715. <a href="https://doi.org/10.1002/jrsm.1562">https://doi.org/10.1002/jrsm.1562</a>`,

  // Diagnostics and plots
  INFL: `Viechtbauer, W., &amp; Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125. <a href="https://doi.org/10.1002/jrsm.11">https://doi.org/10.1002/jrsm.11</a>`,
  BLUP: `Raudenbush, S. W. (1994). Random effects models. In H. Cooper &amp; L. V. Hedges (Eds.), <em>The handbook of research synthesis</em> (pp. 301–321). Russell Sage Foundation.`,
  BAUJAT: `Baujat, B., Mahé, C., Pignon, J.-P., &amp; Hill, C. (2002). A graphical method for exploring heterogeneity in meta-analyses: Application to a meta-analysis of 65 trials. <em>Statistics in Medicine, 21</em>(18), 2641–2652. <a href="https://doi.org/10.1002/sim.1221">https://doi.org/10.1002/sim.1221</a>`,
  RADIAL: `Galbraith, R. F. (1988). Graphical display of estimates having differing standard errors. <em>Technometrics, 30</em>(3), 271–281. <a href="https://doi.org/10.1080/00401706.1988.10488400">https://doi.org/10.1080/00401706.1988.10488400</a>`,
  LABBE: `L'Abbé, K. A., Detsky, A. S., &amp; O'Rourke, K. (1987). Meta-analysis in clinical research. <em>Annals of Internal Medicine, 107</em>(2), 224–233. <a href="https://doi.org/10.7326/0003-4819-107-2-224">https://doi.org/10.7326/0003-4819-107-2-224</a>`,
  CUMULATIVE: `Lau, J., Schmid, C. H., &amp; Chalmers, T. C. (1995). Cumulative meta-analysis of clinical trials builds evidence for exemplary medical care. <em>Journal of Clinical Epidemiology, 48</em>(1), 45–57. <a href="https://doi.org/10.1016/0895-4356(94)00106-z">https://doi.org/10.1016/0895-4356(94)00106-z</a>`,
  ORCHARD: `Nakagawa, S., Lagisz, M., O'Dea, R. E., Rutkowska, J., Yang, Y., Noble, D. W. A., &amp; Senior, A. M. (2021). The orchard plot: Cultivating a forest plot for use in ecology, evolution, and beyond. <em>Research Synthesis Methods, 12</em>(1), 4–12. <a href="https://doi.org/10.1002/jrsm.1424">https://doi.org/10.1002/jrsm.1424</a>`,
  GOSH: `Olkin, I., Dahabreh, I. J., &amp; Trikalinos, T. A. (2012). GOSH — a graphical display of study heterogeneity. <em>Research Synthesis Methods, 3</em>(3), 214–223. <a href="https://doi.org/10.1002/jrsm.1053">https://doi.org/10.1002/jrsm.1053</a>`,

  // Network meta-analysis
  NET: `Rücker, G. (2012). Network meta-analysis, electrical networks and graph theory. <em>Research Synthesis Methods, 3</em>(4), 312–324. <a href="https://doi.org/10.1002/jrsm.1058">https://doi.org/10.1002/jrsm.1058</a>`,
  NET_MULTIARM: `Rücker, G., &amp; Schwarzer, G. (2014). Reduce dimension or reduce weights? Comparing two approaches to multi-arm studies in network meta-analysis. <em>Statistics in Medicine, 33</em>(25), 4353–4369. <a href="https://doi.org/10.1002/sim.6236">https://doi.org/10.1002/sim.6236</a>`,
  NET_RANK: `Rücker, G., &amp; Schwarzer, G. (2015). Ranking treatments in frequentist network meta-analysis works without resampling methods. <em>BMC Medical Research Methodology, 15</em>, 58. <a href="https://doi.org/10.1186/s12874-015-0060-8">https://doi.org/10.1186/s12874-015-0060-8</a>`,
  NET_PROB: `Salanti, G., Ades, A. E., &amp; Ioannidis, J. P. A. (2011). Graphical methods and numerical summaries for presenting results from multiple-treatment meta-analysis: An overview and tutorial. <em>Journal of Clinical Epidemiology, 64</em>(2), 163–171. <a href="https://doi.org/10.1016/j.jclinepi.2010.03.016">https://doi.org/10.1016/j.jclinepi.2010.03.016</a>`,
  NET_DL: `Jackson, D., White, I. R., &amp; Riley, R. D. (2013). A matrix-based method of moments for fitting the multivariate random effects model for meta-analysis and meta-regression. <em>Biometrical Journal, 55</em>(2), 231–245. <a href="https://doi.org/10.1002/bimj.201200152">https://doi.org/10.1002/bimj.201200152</a>`,
  NET_Q: `Krahn, U., Binder, H., &amp; König, J. (2013). A graphical tool for locating inconsistency in network meta-analyses. <em>BMC Medical Research Methodology, 13</em>, 35. <a href="https://doi.org/10.1186/1471-2288-13-35">https://doi.org/10.1186/1471-2288-13-35</a>`,
  NET_DESIGN: `Higgins, J. P. T., Jackson, D., Barrett, J. K., Lu, G., Ades, A. E., &amp; White, I. R. (2012). Consistency and inconsistency in network meta-analysis: Concepts and models for multi-arm studies. <em>Research Synthesis Methods, 3</em>(2), 98–110. <a href="https://doi.org/10.1002/jrsm.1044">https://doi.org/10.1002/jrsm.1044</a>`,
  NET_FUNNEL: `Chaimani, A., Higgins, J. P. T., Mavridis, D., Spyridonos, P., &amp; Salanti, G. (2013). Graphical tools for network meta-analysis in STATA. <em>PLoS ONE, 8</em>(10), e76654. <a href="https://doi.org/10.1371/journal.pone.0076654">https://doi.org/10.1371/journal.pone.0076654</a>`,
  NET_SPLIT: `Dias, S., Welton, N. J., Caldwell, D. M., &amp; Ades, A. E. (2010). Checking consistency in mixed treatment comparison meta-analysis. <em>Statistics in Medicine, 29</em>(7–8), 932–944. <a href="https://doi.org/10.1002/sim.3767">https://doi.org/10.1002/sim.3767</a>`,
  RILEY: `Riley, R. D., Ensor, J., Jackson, D., &amp; Burke, D. L. (2018). Deriving percentage study weights in multi-parameter meta-analysis models: With application to meta-regression, network meta-analysis and one-stage individual participant data models. <em>Statistical Methods in Medical Research, 27</em>(10), 2885–2905. <a href="https://doi.org/10.1177/0962280216688033">https://doi.org/10.1177/0962280216688033</a>`,
  NET_SHARE: `König, J., Krahn, U., &amp; Binder, H. (2013). Visualizing the flow of evidence in network meta-analysis and characterizing mixed treatment comparisons. <em>Statistics in Medicine, 32</em>(30), 5414–5429. <a href="https://doi.org/10.1002/sim.6001">https://doi.org/10.1002/sim.6001</a>`,

  // Bayesian analysis
  BAYES: `Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., &amp; Rubin, D. B. (2013). <em>Bayesian data analysis</em> (3rd ed.). CRC Press.`,
  BAYES_PRIOR: `Friede, T., Röver, C., Wandel, S., &amp; Neuenschwander, B. (2017). Meta-analysis of few small studies in orphan diseases. <em>Research Synthesis Methods, 8</em>(1), 79–91. <a href="https://doi.org/10.1002/jrsm.1217">https://doi.org/10.1002/jrsm.1217</a>`,
  BF: `Wagenmakers, E.-J., Lodewyckx, T., Kuriyal, H., &amp; Grasman, R. (2010). Bayesian hypothesis testing for psychologists: A tutorial on the Savage-Dickey method. <em>Cognitive Psychology, 60</em>(3), 158–189. <a href="https://doi.org/10.1016/j.cogpsych.2009.12.001">https://doi.org/10.1016/j.cogpsych.2009.12.001</a>`,

  // Multivariate analysis
  MV: `Berkey, C. S., Hoaglin, D. C., Antczak-Bouckoms, A., Mosteller, F., &amp; Colditz, G. A. (1998). Meta-analysis of multiple outcomes by regression with random effects. <em>Statistics in Medicine, 17</em>(22), 2537–2550. <a href="https://doi.org/10.1002/(sici)1097-0258(19981130)17:22&lt;2537::aid-sim953&gt;3.0.co;2-c">https://doi.org/10.1002/(sici)1097-0258(19981130)17:22&lt;2537::aid-sim953&gt;3.0.co;2-c</a>`,
  MV2: `Jackson, D., Riley, R., &amp; White, I. R. (2011). Multivariate meta-analysis: Potential and promise. <em>Statistics in Medicine, 30</em>(20), 2481–2498. <a href="https://doi.org/10.1002/sim.4172">https://doi.org/10.1002/sim.4172</a>`,
  MV3: `Riley, R. D., Abrams, K. R., Sutton, A. J., Lambert, P. C., &amp; Thompson, J. R. (2007). Bivariate random-effects meta-analysis and the estimation of between-study correlation. <em>BMC Medical Research Methodology, 7</em>, 3. <a href="https://doi.org/10.1186/1471-2288-7-3">https://doi.org/10.1186/1471-2288-7-3</a>`,
};

// τ² estimators. EBLUP is REML under another name, DLIT the solution of the Paule-Mandel equation
const ESTIMATOR = {
  REML: "REML", EBLUP: "REML", ML: "REML", DL: "DL", PM: "PM", DLIT: "PM", EB: "EB", PMM: "MEDIAN", GENQM: "MEDIAN",
  HE: "HE", HS: "HS", HSk: "HSk", SJ: "SJ", GENQ: "GENQ", SQGENQ: "GENQ",
  MH: "DL", Peto: "DL",                          // of the analyses that have no Mantel-Haenszel or Peto version
};

const SELECTION = { halfnorm: ["PRESTON"], negexp: ["PRESTON"], beta: ["BETA"], power: ["METAFOR"] };

// Works that only a plot needs, by the id of the plot
const PLOTS = {
  profileLikTau2Plot: "PL", blupPlot: "BLUP", baujatPlot: "BAUJAT", radialPlot: "RADIAL", labbePlot: "LABBE", cumulativePlot: "CUMULATIVE", orchardPlot: "ORCHARD",
};

// plotShown: id → is the plot with this id in the report? See export.js
export function collectCitations(args, plotShown = () => false) {
  const { m, ciMethod, sel, reg, ls, pcurve, puniform, petpeese, waap, gosh, permResult, tes } = args;
  const keys = new Set();
  const add = (...names) => names.forEach(name => keys.add(name));
  const has = (r, field) => r && isFinite(r[field]);

  // Pooling, τ², intervals and heterogeneity
  if (m.isMH) add("MH", ...{ OR: ["MH_OR"], RR: ["MH_RR"], RD: ["MH_RR", "MH_RD"] }[m.type] ?? []);
  if (m.isPeto) add("PETO");
  if (m.isGLMM) add("GLMM", "PL");               // PL: the interval of τ²
  add(ESTIMATOR[args.ivMethod ?? args.method], "I2");
  if (!m.isGLMM) add("Q");                       // with a GLMM, Q is a likelihood ratio test
  if (!m.isGLMM && isFinite(m.H2CI?.[1])) add("QPROFILE");      // one study has no interval
  if (ciMethod === "KH") add("KH");
  if (ciMethod === "t")  add("T");
  if (ciMethod === "PL") add("PL");
  if (isFinite(m.predLow)) add("PI");
  if (args.cles) add("CLES");
  add(...conversionWorks(args));

  // Dependent effects
  if (m.isClustered || reg?.isClustered) add("RVE");
  if (args.rveResult && !args.rveResult.error) add("RVE");
  if ([m, reg, args.rveResult, args.egger, args.fatpet].some(r => r?.correction === "CR2")) add("CR2");
  if (args.threeLevelResult && !args.threeLevelResult.error) add("THREE", "THREE2");

  // Publication bias
  if (has(args.egger, "p")) add("EGGER");
  if (has(args.begg, "p"))  add("BEGG");
  if (has(args.fatpet, "slopeP")) add("FAT", "FATPET");
  if (has(petpeese?.peese, "intercept")) add("PET10");
  if (has(args.harbord, "interceptP")) add("HARBORD");
  if (has(args.peters, "slopeP"))  add("PETERS");
  if (has(args.deeks, "slopeP"))   add("DEEKS");
  if (has(args.ruecker, "interceptP")) add("RUECKER");
  if (has(args.rueckerTau2, "slopeP")) add("RUECKER", "THOMPSON_SHARP");
  if (has(args.fsn, "rosenthal")) add("FSN_R");
  if (has(args.fsn, "orwin"))     add("FSN_O");
  if (has(tes, "p")) add("TES", "TES2", "TES3");
  if (has(waap, "estimate")) add("WAAP", "WLS");
  if (args.hc && !args.hc.error) add("HC");
  if (args.useTF) add("TF");
  if (args.funnelContours && plotShown("funnelPlot")) add("CONTOUR");
  if (pcurve) add("PCURVE", ...pCurveProblem(pcurve) ? [] : ["PCURVE2"]);
  if (puniform) add("PUNIF");
  if (sel && !selModelProblem(sel)) add(...SELECTION[sel.weightFn] ?? (sel.fixed ? ["VH", "VW"] : ["VH"]));

  // Subgroups and regression
  if (args.subgroup?.G >= 2) add("SUBGROUP");
  if (reg && !reg.rankDeficient && !regressionProblem(reg)) {
    add("REG");
    if (hasHTZ(reg)) add("HTZ");
    if (isFinite(reg.AIC)) add("AIC", "BIC");
    if (args.mccMethod === "holm" && reg.modTests?.length > 1 && reg.modTests.some(t => isFinite(t.QMp))) add("HOLM");
    if (permResult?.nPerm > 0) add("PERM");
  }
  if (ls && !regressionProblem(ls)) add("LS", ESTIMATOR[ls.method], "AIC", "BIC");
  const splines = (r, ...fields) => r && !regressionProblem(r) && fields.some(f => Object.keys(r[f] ?? {}).length);
  if (splines(reg, "modKnots") || splines(ls, "locKnots", "scaleKnots")) add("SPLINE");

  // Sensitivity, diagnostics and plots
  if (args.studies.filter(d => !d.filled).length >= 2) add("TAU2");     // the comparison of the estimators
  if (args.influence?.length) add("INFL");
  if (gosh?.count > 0) add("GOSH");
  for (const [id, key] of Object.entries(PLOTS)) if (plotShown(id)) add(key);

  // Bayesian analysis
  if (args.bayesResult && !args.bayesResult.error) add("BAYES", "BAYES_PRIOR", "BF");

  return [...keys];
}

export const mvCitations = () => ["MV", "MV2", "MV3", "Q", "I2", "REML", "AIC", "BIC"];

// The model, then only what the run did: without degrees of freedom there is no τ², Q, I² or prediction interval, and a test or a ranking that was not made has no paper
export function networkCitations({ method, res, ranking, ranks, funnel, inconsistency: inc, contributions, designs, leaveOneOut }) {
  const keys = new Set(["NET"]), add = (...names) => names.forEach(name => keys.add(name));
  if (res.designs.some(d => d.treatments.length > 2)) add("NET_MULTIARM");
  if (res.df > 0) add(ESTIMATOR[method], ...method === "DL" ? ["NET_DL"] : [], "Q", "I2", "PI");
  if (Number.isFinite(res.tauCI[1])) add("QPROFILE");                // the intervals of τ² and I²
  if (res.dist === "t") add("T");
  if (!inc.error) {
    if (!inc.within.reason || !inc.between.reason) add("NET_Q");       // Q within and between designs
    if (!inc.between.reason) add("NET_DESIGN");                        // the design-by-treatment test
    if (!inc.random.reason && inc.within.df > 0) add("DL", "NET_DL");  // τ² within designs, by moments whatever the estimator is
    if (inc.comparisons.some(c => c.k && !c.reason)) add("NET_SPLIT");                     // direct against indirect
    if (inc.comparisons.some(c => c.k && c.reason !== "one_design")) add("NET_SHARE");     // a share of direct evidence is shown
  }
  if (!contributions.error) add("RILEY");                                                 // the table of contributions has numbers
  if (!designs.error && designs.designs.some(d => !d.within.reason || !d.without.reason)) add("NET_Q");   // Q of a design, or without it
  // The tests of the leave-one-out table: those of the network, without one study
  for (const { reason, df, random } of leaveOneOut.studies) if (!reason && df > 0) {
    add(ESTIMATOR[method], ...method === "DL" ? ["NET_DL"] : [], "I2");
    if (!random.reason) add("NET_DESIGN", ...df > random.df ? ["DL", "NET_DL"] : []);
  }
  if (ranking) add("NET_RANK");
  if (ranks && !ranks.error) add("NET_PROB");                                             // the table of rank probabilities has numbers
  if (!funnel.error) add("NET_FUNNEL", ...funnel.test.reason ? [] : ["EGGER", "CR2"]);
  return [...keys];
}

const plain = html => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
export const references = keys => [...new Set(keys.map(key => CITATIONS[key]).filter(Boolean))].sort((a, b) => plain(a).localeCompare(plain(b), "en"));
