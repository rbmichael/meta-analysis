// ================= HELP CONTENT =================
// Keyed plain-text descriptions used by the help popover.
// Each entry: { title, body }
// Keys must match the data-help attributes in index.html and the
// inline icons injected by ui.js.

export const HELP = {

  // ------------------------------------------------------------------ //
  // Input pane                                                           //
  // ------------------------------------------------------------------ //

  "input.csv": {
    title: "Import / Export CSV",
    body:  "Import CSV: load study data from a comma- or tab-separated file. The app chooses the effect type that fits the " +
           "column names (e.g. m1, sd1, n1, m2, sd2, n2 for MD; a, b, c, d for OR); you can change it in the preview. A " +
           "Study column with the study names is optional but recommended; a Group column assigns studies to subgroups, a " +
           "Cluster column to clusters. Every other named column becomes a moderator. The preview shows how the columns " +
           "were matched before you import. For Network mode, switch to it first: the file needs one row per study arm, with the columns study and treatment, and " +
           "events and n, or mean, sd and n, or events and time; or one row per comparison, with the columns study, treat1 and treat2, a column with the effect of " +
           "treatment 1 against treatment 2, and se or both ci_lo and ci_hi (also read: treatment1 and treatment2; t1 and t2, unless they hold numbers or the file " +
           "has x1 or x2, as for rates; lower and upper, or lower CI and upper CI; seTE, which counts before se). " +
           "A column of the effect named after the measure (hr, or, rr, rd, md, smd or irr) sets the measure; with a column named effect the measure of the menu stays. " +
           "Give ratios and their CI as ratios, and se as that of the logarithm. Columns named te or yi are read only for differences (RD, MD, SMD), " +
           "because for ratios they hold logarithms. Importing replaces the studies and moderators and removes the old results; the " +
           "settings stay as they are. It can be undone. UTF-8, UTF-16 and Windows-1252 files can be read. The preview says " +
           "what is not imported and why a file cannot be imported. Export CSV: download the current data table as a CSV " +
           "file. It holds only the data, in the columns of the present effect type or measure (for reported effects the column of the effect has the name of the measure, " +
           "such as hr): to keep the settings, the type of each " +
           "moderator and the values that a change of effect type has set aside, save a session.",
  },

  "input.session": {
    title: "Save / Load Session",
    body:  "Save Session: saves everything — data, effect type, " +
           "τ² estimator, CI method, moderators, scale moderators, interaction terms, " +
           "cumulative order, trim-and-fill settings, Bayesian priors, selection-model settings, " +
           "the tables and settings of Multivariate and Network mode, and RoB ratings — to a JSON file. " +
           "Load Session: restores a previously saved session from that JSON file. It replaces all data and settings and " +
           "removes the old results, so click Run afterwards. It can be undone. " +
           "A typed setting is saved as shown, also if it cannot be used. A choice that the app does not have, or a value of the wrong kind, " +
           "is replaced by the default, with a message. A file with a part in the wrong form is refused, and nothing on the page changes. " +
           "The work is also saved automatically in this browser and restored when the page is loaded again. If the browser " +
           "does not allow that, or another tab of the app has saved other work, the page says so; save a session then. " +
           "A saved session is the only copy that does not depend on the browser.",
  },

  "input.group": {
    title: "Group",
    body:  "An optional label that assigns a study to a named subgroup. " +
           "When at least two distinct group labels are present, subgroup analysis runs automatically: " +
           "a separate pooled estimate is computed for each group, and a between-group heterogeneity test " +
           "(Q between groups) is reported. " +
           "Studies with a blank Group field are included in the overall pooled estimate " +
           "but not in the estimate of any group. " +
           "In the forest plot, studies are sorted by group into labelled blocks " +
           "(first-seen group order; within-group order matches the table). " +
           "Group labels do not change the overall pooled estimate.",
  },

  "input.moderators": {
    title: "Moderators",
    body:  "Study characteristics that may explain differences between the effects, used in meta-regression. Type a " +
           "column name, choose a type and click + Add; then enter the values in the new column of the table. In " +
           "Standard mode the type is Linear, Quadratic, Cubic or RCS (a flexible curve) for numbers, or Categorical. A " +
           "numeric moderator gives a slope (β) and a bubble plot. A categorical one is compared with a reference " +
           "category, the first in alphabetical order. In Multivariate mode moderators are numeric and linear. Several " +
           "moderators can be used together. A study without a value for one of them is left out of the regression.",
  },

  "input.interactions": {
    title: "Interaction terms",
    body:  "An interaction A×B tests whether the effect of moderator A differs across the values of moderator B. Select " +
           "two of the moderators and click + Add. No new data column is needed: the app multiplies the columns of the " +
           "two moderators. Two linear moderators give one product column (x₁·x₂), a linear and a categorical moderator " +
           "with k levels k − 1 columns, and two categorical moderators with j and k levels (j − 1)×(k − 1). Each " +
           "interaction has its own Wald test and likelihood ratio test in the table of tests per moderator. The two " +
           "moderators themselves always stay in the model. Interaction tests have low power unless there are many " +
           "studies.",
  },

  "input.scaleModerators": {
    title: "Scale moderators (log τ²)",
    body:  "Variables that predict between-study heterogeneity τ² in a location-scale model. " +
           "The scale model is log(τᵢ²) = Zᵢγ, so τᵢ² = exp(Zᵢγ) varies by study. " +
           "Type a column name, choose a type and click + Add. If the table has no column with that name yet, it is added; " +
           "the name of an existing moderator uses its column. " +
           "Adding any scale moderator switches the analysis from standard meta-regression " +
           "to the location-scale model, estimated with REML (with ML if ML or a GLMM is the chosen τ² estimator). " +
           "Same as rma() with the scale argument in metafor (Viechtbauer & López-López, 2022).",
  },

  "input.rob": {
    title: "Risk-of-bias domains",
    body:  "User-defined assessment domains (e.g. Randomisation, Blinding, Attrition). " +
           "Each domain gets a Low / Some concerns / High / NI (no information) rating per study, " +
           "entered in the grid that the RoB button opens; the button appears once there is a domain. " +
           "Results are visualised as a per-study traffic light grid and a per-domain summary bar chart " +
           "in the Risk of Bias section of the results.",
  },

  "convert.window": {
    title: "Median, SE or CI instead of a mean and SD",
    body:  "For a study that does not report a mean or SD: enter what it reports. A mean or SD that is entered is used as " +
           "it is. One that is left empty is calculated and shown in its cell in italics, with a dotted line.\n" +
           "From an SE: SD = SE·√n. From the limits of a CI: the mean is the middle of the CI, and SD = √n·(upper − lower)/(2t), " +
           "where t is the quantile of the t distribution with n − 1 degrees of freedom. These are exact.\n" +
           "From the median with q1 and q3, the minimum and maximum, or all four (n of 5 or more): the mean and SD are " +
           "estimated, and a test looks for clear skewness. The variance of the effect does not count the " +
           "uncertainty of the estimate, so it is usually too small.\n" +
           "For a study that reports the width of the IQR (q3 − q1) but not q1 and q3, enter the width. It gives the SD. " +
           "Without minimum and maximum the median is then taken as the mean, which assumes symmetric data, and skewness " +
           "cannot be tested.\n" +
           "Apply, or Enter in a field, keeps the values with the row. Cancel or Escape leaves the row as it was.",
  },

  "convert.assume": {
    title: "Assume normal or log-normal data",
    body:  "What the data of this group are taken to be when the mean and SD are estimated from the median, quartiles, " +
           "width of the IQR, minimum or maximum. Normal is the default. Log-normal is for values that are all above 0, with a long tail to " +
           "the right; the mean and SD are still those of the data, not of their logarithms. The width of the IQR cannot be used with " +
           "log-normal: it would need q1 and q3 themselves.\n" +
           "A test looks for skewness, of the logarithms with log-normal. If it is significant, nothing is estimated, unless " +
           "you choose to estimate also then. The post-test SD of SMD paired, which changes no result, " +
           "is estimated also then, unless the post-test mean is estimated from the same values. A test that is not significant does not show that the data are normal: in a " +
           "small group it often misses clear skewness. With only the width of the IQR and no minimum and maximum there is no test.",
  },

  // ------------------------------------------------------------------ //
  // Effect types                                                         //
  // ------------------------------------------------------------------ //

  "effect.ROM": {
    title: "Ratio of Means (ROM)",
    body:  "The log ratio of two group means, with a small-sample bias correction: " +
           "yi = log(m₁/m₂) + ½[sd₁²/(n₁·m₁²) − sd₂²/(n₂·m₂²)] (Lajeunesse 2015), " +
           "with variance vi = sd₁²/(n₁·m₁²) + sd₂²/(n₂·m₂²) " +
           "from the delta method. Results are back-transformed to the ratio scale " +
           "(m₁/m₂) for display: a value of 1 indicates no difference, values above 1 " +
           "indicate a higher mean in group 1. " +
           "Both means must be strictly positive — the log is undefined at zero or below. " +
           "Widely used in ecology (plant biomass, population abundance) and increasingly " +
           "in psychology. Introduced by Hedges, Gurevitch & Curtis (1999). " +
           "The delta-method variance approximation becomes unreliable when the " +
           "coefficient of variation (SD/mean) exceeds 1.",
  },

  "effect.CVR": {
    title: "Coefficient of Variation Ratio (CVR)",
    body:  "The log ratio of two coefficients of variation: yi = log(CV₁ / CV₂), " +
           "where CV₁ = sd₁/m₁ and CV₂ = sd₂/m₂, plus small-sample bias corrections for " +
           "the log SDs and log means (Senior et al. 2020). " +
           "Results are back-transformed to the ratio scale (CV₁/CV₂) for display: " +
           "a value of 1 means equal relative variability across groups, " +
           "values above 1 indicate greater relative dispersion in group 1. " +
           "The variance formula is vi = 1/(2·(n₁−1)) + CV₁²/n₁ + 1/(2·(n₂−1)) + CV₂²/n₂, " +
           "which combines the sampling variance of each log-CV estimate. " +
           "Both means must be strictly positive (the CV is undefined at zero or below), " +
           "and both SDs must be positive; a minimum n of 2 per group is required. " +
           "The variance approximation degrades when CVs exceed 1 (highly skewed populations). " +
           "CVR is useful when you want to compare variability independently of the mean — " +
           "for example, to test whether an intervention homogenises or disperses outcomes " +
           "beyond any shift in the mean. " +
           "Corresponds to measure=\"CVR\" in metafor 5.0 and later. " +
           "References: Nakagawa et al. (2015), Methods in Ecology and Evolution; " +
           "Senior et al. (2020), Research Synthesis Methods.",
  },

  "effect.VR": {
    title: "Variability Ratio (VR)",
    body:  "The log ratio of two standard deviations: yi = log(sd₁ / sd₂), " +
           "stored on the log scale and back-transformed to the ratio scale (sd₁/sd₂) for display. " +
           "A value of 1 indicates equal spread in both groups; values above 1 indicate " +
           "greater absolute variability in group 1. " +
           "A small-sample bias correction, 1/(2(n₁−1)) − 1/(2(n₂−1)), is added. " +
           "The variance formula is vi = 1/(2·(n₁−1)) + 1/(2·(n₂−1)), " +
           "which depends only on sample sizes — not on the observed SDs themselves. " +
           "Only sd₁, sd₂, n₁, and n₂ are required; group means are not needed. " +
           "Both SDs must be strictly positive and n ≥ 2 per group. " +
           "VR measures absolute dispersion, in contrast to CVR (Coefficient of Variation Ratio) " +
           "which measures relative dispersion (SD/mean). Prefer VR when the outcome scale is " +
           "fixed and meaningful; prefer CVR when you want to control for mean-level differences. " +
           "Corresponds to measure=\"VR\" in metafor. " +
           "Reference: Nakagawa et al. (2015), Methods in Ecology and Evolution.",
  },

  "effect.MD": {
    title: "Mean Difference (MD)",
    body:  "The raw arithmetic difference between two group means (μ₁ − μ₂). " +
           "Preserves the original measurement scale, so studies must share the " +
           "same unit. Use when all studies report the outcome on an identical scale.",
  },

  "effect.SMD": {
    title: "Standardized Mean Difference — Hedges' g",
    body:  "The mean difference divided by a pooled standard deviation, with " +
           "Hedges' small-sample correction (J factor) applied. " +
           "Use when studies measure the same construct on different scales or " +
           "instruments. Values of 0.2, 0.5, and 0.8 are conventionally labelled " +
           "small, medium, and large.",
  },

  "effect.SMDH": {
    title: "Standardized Mean Difference — heteroscedastic (SMDH)",
    body:  "A variant of Hedges' g that does not assume equal population variances. " +
           "Instead of the pooled SD, the standardizer is s = √((sd₁² + sd₂²) / 2) " +
           "— the square root of the average group variance. " +
           "The same Hedges J correction is applied. The variance is " +
           "vi = (sd₁²/(n₁−1) + sd₂²/(n₂−1)) / s² + g²·(sd₁⁴/(n₁−1) + sd₂⁴/(n₂−1)) / (8s⁴). " +
           "Prefer SMDH over SMD when the intervention is expected to change the " +
           "outcome variance (e.g. a treatment that both shifts and narrows the " +
           "distribution), so that equal variances in both groups are not plausible. When sd₁ ≈ sd₂ the two estimators agree closely and the " +
           "standard SMD is more widely understood. " +
           "Corresponds to measure=\"SMDH\" in metafor. " +
           "Reference: Bonett (2009), Psychological Methods.",
  },

  "effect.SMD1": {
    title: "Standardized Mean Difference — one sample (SMD1)",
    body:  "Compares a single group's mean against a known reference value (default 0), " +
           "standardized by the group SD with Hedges' J correction. " +
           "d = (m − ref) / sd; yi = d · J; vi = 1/n + yi² / (2(n−1)). " +
           "Use when studies report a single group measured against an external norm " +
           "or established threshold with no control group. " +
           "The variance is the approximation of Hedges (1981), with the reference as a fixed constant. " +
           "The nearest measure in metafor is escalc(\"SMN\"), which has 2n in place of 2(n−1). " +
           "metafor's own \"SMD1\" is a measure for two groups and not comparable.",
  },

  "effect.MD_paired": {
    title: "Mean Difference — Paired (MD paired)",
    body:  "Raw mean difference for pre/post or matched-pairs designs. The pre-post correlation r is needed for the correct " +
           "variance; a blank r is taken as 0.5, with a warning. When r is positive, the formula for independent groups " +
           "gives a standard error that is too large.",
  },

  "effect.SMD_paired": {
    title: "Standardized Mean Change — pre-test SD (SMD paired / SMCR)",
    body:  "The pre-post mean difference standardised by the pre-measurement SD (sd_pre). " +
           "Equivalent to metafor's SMCR (Morris 2008). " +
           "Hedges' small-sample correction is applied: g = d·J, J = Γ(df/2)/(√(df/2)·Γ((df−1)/2)), df = n − 1. " +
           "Variance: vi = 2(1−r)/n + g²/(2n). " +
           "Needs the pre-post correlation r; a blank r is taken as 0.5, with a warning. " +
           "Use it when the spread before the treatment is a meaningful yardstick. " +
           "sd_post does not change the result and may be left empty; a number that is typed must be above 0.",
  },

  "effect.SMCC": {
    title: "Standardized Mean Change — change-score SD (SMCC)",
    body:  "The pre-post mean difference standardised by the SD of the change scores, " +
           "which is √(sd_pre² + sd_post² − 2r·sd_pre·sd_post). " +
           "Hedges' small-sample correction is applied: g = d·J, J = Γ(df/2)/(√(df/2)·Γ((df−1)/2)), df = n − 1. " +
           "Variance: vi = 1/n + g²/(2n). " +
           "Needs sd_pre, sd_post and the pre-post correlation r; a blank r is taken as 0.5, with a warning. " +
           "If a study reports the SD of the change scores itself, enter it as sd_pre and as sd_post, with r = 0.5: " +
           "the formula then gives that SD.",
  },

  "effect.OR": {
    title: "Odds Ratio (OR)",
    body:  "Ratio of the odds of an event in the treatment group to the odds in " +
           "the control group, computed from a 2×2 table (a, b, c, d). " +
           "Analysed on the log scale internally; back-transformed for display. " +
           "With common events (above about 10%), the OR is further from 1 than the risk ratio.",
  },

  "effect.RR": {
    title: "Risk Ratio / Relative Risk (RR)",
    body:  "Ratio of event proportions between groups, computed from a 2×2 table. " +
           "More directly interpretable than OR but can only be estimated from " +
           "prospective or experimental studies. Analysed on the log scale.",
  },

  "effect.RD": {
    title: "Risk Difference (RD)",
    body:  "Absolute difference in event proportions (p₁ − p₂) from a 2×2 table. " +
           "Clinically interpretable: the number needed to treat is 1 / |RD|. " +
           "Tends to show greater heterogeneity than ratio measures and can be " +
           "bounded by the baseline risk. 0.5 is added to all cells if any is zero, as in metafor.",
  },

  "effect.AS": {
    title: "Arcsine-transformed Risk Difference (AS)",
    body:  "Variance-stabilising transformation of the risk difference. " +
           "yi = arcsin(√p₁) − arcsin(√p₂) with variance vi = 1/(4·n₁) + 1/(4·n₂). " +
           "The transformation makes the sampling variance approximately constant " +
           "across all event rates, avoiding instability near 0 or 1. " +
           "Results are on the arcsine scale (no simple back-transform to RD). " +
           "Equivalent to metafor escalc('AS').",
  },

  "effect.YUQ": {
    title: "Yule's Q (YUQ)",
    body:  "Bounded association measure for 2×2 tables: yi = (a·d − b·c)/(a·d + b·c). " +
           "Ranges from −1 to +1. Related to the odds ratio by Q = (OR−1)/(OR+1). " +
           "Variance: vi = (1−Q²)²/4 · (1/a+1/b+1/c+1/d). " +
           "0.5 is added to all cells if any is zero. Equivalent to metafor escalc('YUQ').",
  },

  "effect.YUY": {
    title: "Yule's Y (YUY) — coefficient of colligation",
    body:  "Bounded association measure for 2×2 tables: yi = (√(a·d)−√(b·c))/(√(a·d)+√(b·c)). " +
           "Ranges from −1 to +1. Related to Q by Q = 2Y/(1+Y²). " +
           "Variance: vi = (1−Y²)²/16 · (1/a+1/b+1/c+1/d). " +
           "Compresses extreme values relative to Q. 0.5 is added to all cells if any is zero. Equivalent to metafor escalc('YUY').",
  },

  "effect.HR": {
    title: "Hazard Ratio (HR)",
    body:  "Ratio of instantaneous event rates between groups, typically from a " +
           "Cox proportional-hazards model. Enter the HR and its 95% CI as reported (hr, ci_lo, ci_hi), " +
           "not their logs. The CI must be a 95% one: the variance is calculated from its width on the log scale. " +
           "Analysed on the log scale.",
  },

  "effect.IRR": {
    title: "Incidence Rate Ratio (IRR)",
    body:  "Ratio of event counts per unit of person-time between two groups. " +
           "Requires event counts (x1, x2) and person-time (t1, t2). If either count is zero, 0.5 is added to both. " +
           "Analysed on the log scale. Assumes events follow a Poisson process.",
  },

  "effect.IRD": {
    title: "Incidence Rate Difference (IRD)",
    body:  "Absolute difference of two Poisson incidence rates: yi = x₁/t₁ − x₂/t₂; " +
           "vi = x₁/t₁² + x₂/t₂² (delta method). " +
           "The result is a number of events per unit of person-time. " +
           "If either count is zero, 0.5 is added to both, as in metafor.",
  },

  "effect.IRSD": {
    title: "Incidence Rate Difference — sqrt (IRSD)",
    body:  "Variance-stabilising square-root transform of the rate difference: " +
           "yi = √(x₁/t₁) − √(x₂/t₂); vi = 1/(4t₁) + 1/(4t₂). " +
           "Variance is independent of event counts, so zero-event arms remain informative. " +
           "Preferable over IRD when some studies have very low or zero event counts.",
  },

  "effect.IR": {
    title: "Incidence Rate — log (IR)",
    body:  "Single-group incidence rate modelled on the log scale. " +
           "Requires an event count (x) and person-time (t); a count of 0 is replaced by 0.5. " +
           "Use for studies with one group. " +
           "Corresponds to metafor escalc(\"IRLN\") — metafor's \"IR\" returns the raw rate.",
  },

  "effect.MN": {
    title: "Mean — raw (MN)",
    body:  "Synthesises the raw sample mean across single-arm studies. " +
           "Effect size: yi = m̄; variance: vi = sd²/n. " +
           "Assumes the sampling distribution of the mean is approximately normal. " +
           "No back-transformation is applied — pooled estimate is on the original scale. " +
           "If means are strictly positive and right-skewed, consider MNLN instead.",
  },

  "effect.MNLN": {
    title: "Mean — log-transformed (MNLN)",
    body:  "Synthesises the log-transformed sample mean across single-arm studies. " +
           "Effect size: yi = log(m̄); variance: vi = sd²/(n·m̄²) via the delta method. " +
           "Requires m̄ > 0. Pooled estimate back-transforms to the original mean scale " +
           "via exp(). Preferable over MN when means span orders of magnitude or are " +
           "right-skewed. The delta-method approximation is less accurate when the " +
           "coefficient of variation (sd/m̄) exceeds 0.5.",
  },

  "effect.GOR": {
    title: "Generalised Odds Ratio — ordinal (GOR)",
    body:  "Effect size for ordinal outcomes (Agresti 1980). " +
           "GOR = P(Y₁ > Y₂) / P(Y₁ < Y₂): the odds that a randomly selected " +
           "participant from group 1 scores higher than one from group 2, relative " +
           "to the reverse. GOR > 1 means group 1 tends to score higher. Pairs with the same score are left out. " +
           "Stored on the log scale; displayed as the ratio (back-transformed). " +
           "Input: enter category counts from lowest to highest category, separated " +
           "by commas or spaces (e.g. \"15,28,22,10\"). Both groups must have the " +
           "same number of categories. If no one in group 1 scores above anyone in group 2, or no one below, " +
           "there is no GOR: the study is left out, with a message.",
  },

  "effect.COR": {
    title: "Correlation — raw r (COR)",
    body:  "Pearson r pooled directly on the untransformed scale. " +
           "Not generally recommended because r is bounded (−1 to 1) and its " +
           "sampling variance depends on the true ρ, making standard weighting " +
           "suboptimal. Prefer Fisher's z (ZCOR) unless r values are all small.",
  },

  "effect.UCOR": {
    title: "Bias-corrected correlation (UCOR)",
    body:  "Applies the exact Olkin-Pratt (1958) bias correction to Pearson r. " +
           "yi = r · ₂F₁(1/2,1/2;(n−2)/2;1−r²) via the Gauss hypergeometric function; " +
           "vi = (1−yi²)²/(n−1). " +
           "The correction matters most in small studies (n < 30). " +
           "Same as metafor escalc('UCOR'). Requires n ≥ 4.",
  },

  "effect.ZCOR": {
    title: "Correlation — Fisher's z (ZCOR)",
    body:  "Pearson r after Fisher's r-to-z transformation: z = 0.5 ln[(1+r)/(1−r)]. " +
           "The variance is approximately 1/(n−3), independent of the true ρ. " +
           "This is the preferred approach for pooling correlations. " +
           "Results are back-transformed to r for display.",
  },

  "effect.PCOR": {
    title: "Partial Correlation — raw r (PCOR)",
    body:  "Pearson partial correlation controlling for p covariates, pooled on the untransformed scale. " +
           "Inputs: r (partial correlation coefficient), n (sample size), p (number of covariates partialled out; default 0). " +
           "Variance: vi = (1 − r²)² / (n − p − 1). " +
           "When p = 0 this reduces exactly to COR: vi = (1 − r²)² / (n − 1). " +
           "Requires n ≥ p + 3. " +
           "The same caveats as COR apply: r is bounded and its variance depends on the true ρ, " +
           "so ZPCOR is generally preferred when r values are not all small. " +
           "Pooled on the raw scale — no back-transformation.",
  },

  "effect.ZPCOR": {
    title: "Partial Correlation — Fisher's z (ZPCOR)",
    body:  "Partial correlation (controlling for p covariates) after Fisher's r-to-z transformation: " +
           "z = atanh(r) = 0.5 ln[(1+r)/(1−r)]. " +
           "Inputs: r (partial correlation), n (sample size), p (number of covariates; default 0). " +
           "Variance: vi = 1 / (n − p − 3). " +
           "When p = 0 this reduces exactly to ZCOR: vi = 1 / (n − 3). " +
           "Requires n ≥ p + 4. " +
           "Because the Fisher z variance is nearly independent of the true ρ, ZPCOR is preferred " +
           "over PCOR in the same way ZCOR is preferred over COR. " +
           "Results are back-transformed to r for display.",
  },

  "effect.RPB": {
    title: "Point-Biserial Correlation (RPB)",
    body:  "Pearson correlation between a continuous variable and a binary grouping variable. " +
           "Equivalent to r = t / √(t² + n − 2) from an independent-samples t-test. " +
           "Inputs: r (point-biserial correlation), n (total sample size). " +
           "Variance: vi = (1 − r²)³/(n − 2) + r²(1 − r²)²/(2n)  [Kraemer 1975, metafor 'ST' formula]. " +
           "Note: the RPB variance formula differs from COR (which uses (1 − r²)²/(n − 1)); " +
           "the RPB formula accounts for the binary nature of the grouping variable. " +
           "Pooled on the raw scale — no back-transformation.",
  },

  "effect.RBIS": {
    title: "Biserial Correlation (RBIS)",
    body:  "Estimates the correlation that would hold between two underlying continuous variables " +
           "if the dichotomous grouping variable were actually continuous and normally distributed. " +
           "It is always further from 0 than the point-biserial r: 1.25 times at a 50/50 split, more at other splits. " +
           "Inputs: r (point-biserial), n (total sample size), p (proportion in group 1 = n₁/n, 0 < p < 1). " +
           "Conversion: biserial r = √(p·(1−p)) / φ(z) · point-biserial r, where z = Φ⁻¹(1−p) and φ is the normal PDF. " +
           "For extreme splits (p < 0.1 or p > 0.9) the estimate can exceed ±1 and is unreliable. " +
           "Variance from metafor escalc('RBIS'). " +
           "Pooled on the raw scale — no back-transformation.",
  },

  "effect.R2": {
    title: "R² (R2)",
    body:  "Pools raw R² values (explained variance from a regression model) on the [0, 1] scale. " +
           "Variance uses the metafor 'LS' large-sample formula: vi = 4R²(1−R²)²/n. " +
           "Inputs: r2 (R² value, 0 ≤ r² < 1) and n (total sample size, at least 3). " +
           "The number of predictors does not enter the variance formula. " +
           "Pooled on the raw scale — pooled estimate is an R². " +
           "For heterogeneous sets consider ZR2 (Fisher z transformation of √R²).",
  },

  "effect.ZR2": {
    title: "Fisher-z R² (ZR2)",
    body:  "Applies the Fisher z-transformation to √R² before pooling, analogous to ZCOR for correlations. " +
           "Transformation: yi = atanh(√R²); variance: vi = 1/n (not 1/(n−3) as for ZCOR). " +
           "Back-transformation: R² = tanh(yi)². " +
           "Inputs: r2 (R² value, 0 ≤ r² < 1) and n (total sample size). " +
           "The variance does not depend on R², which is why it is often preferred over R2. " +
           "Pooled estimate displayed as R² after back-transformation. A confidence limit below 0 is shown as 0.",
  },

  "effect.PHI": {
    title: "Phi Coefficient (PHI)",
    body:  "Pearson correlation for two binary variables, computed from a 2×2 table: " +
           "φ = (ad − bc) / √((a+b)(c+d)(a+c)(b+d)). " +
           "Ranges from −1 to +1; φ = 0 means no association. " +
           "Variance: the large-sample formula for a 2×2 table, metafor escalc('PHI', vtype='LS'), given in the guide. " +
           "It is not the one for a Pearson r (COR). " +
           "Unlike OR or RR, phi captures symmetric association rather than a directional risk contrast. " +
           "Inputs are the four cells of a 2×2 table (a, b, c, d ≥ 0); all four marginal totals " +
           "(a+b, c+d, a+c, b+d) must be > 0. Individual zero cells are allowed but produce a warning. " +
           "No continuity correction is applied (contrast with OR/RR). " +
           "Pooled on the raw scale — no back-transformation.",
  },

  "effect.RTET": {
    title: "Tetrachoric Correlation (RTET)",
    body:  "Estimates the latent Pearson correlation between two underlying continuous, " +
           "bivariate-normal variables from their dichotomisation in a 2×2 table (Pearson 1900). " +
           "Algorithm: thresholds h = Φ⁻¹((a+b)/N) and k = Φ⁻¹((a+c)/N) are computed from " +
           "the marginal proportions; the tetrachoric ρ is then the value for which the bivariate " +
           "normal CDF Φ₂(h, k; ρ) equals a/N. " +
           "Variance: delta method for the maximum-likelihood estimate with estimated thresholds " +
           "(Brown & Benedetti 1977), as in metafor escalc('RTET'). " +
           "A zero cell triggers a +0.5 continuity correction to all cells before estimation. " +
           "It is at least as far from 0 as φ of the same table: with 50/50 marginals it is sin(πφ/2), so φ = 0.6 goes with 0.81. " +
           "Appropriate when the binary outcomes reflect an underlying continuous normal construct. " +
           "Contrast with PHI (distribution-free) and COR/ZCOR (continuous r input). " +
           "Same inputs as OR/RR/PHI: a, b, c, d ≥ 0 with all four marginal totals > 0.",
  },

  "effect.PR": {
    title: "Proportion — raw (PR)",
    body:  "Single-group event proportion pooled on the untransformed (0–1) scale. " +
           "Simple to interpret but the variance depends on the true proportion, " +
           "which causes problems near 0 or 1. Consider a transformation (PLO, PFT) " +
           "for sparse data. With 0 or n events, 0.5 is added to x and 1 to n, as in metafor.",
  },

  "effect.PLN": {
    title: "Proportion — log (PLN)",
    body:  "Proportion pooled after log transformation, and transformed back for display. A study with 0 or n events " +
           "has no usable log proportion or variance, so 0.5 is then added to x and 1 to n, as in metafor.",
  },

  "effect.PLO": {
    title: "Proportion — logit (PLO)",
    body:  "Proportion pooled on the logit (log-odds) scale: log[p/(1−p)]. " +
           "The most widely used transformation; back-transforms to a probability. " +
           "With 0 or n events the logit is infinite, so 0.5 is then added to x and 1 to n, as in metafor. A GLMM needs no such correction.",
  },

  "effect.PAS": {
    title: "Proportion — arcsine (PAS)",
    body:  "Proportion pooled after the arcsine square-root transformation: " +
           "arcsin(√p). Variance-stabilising across a wide range of p. " +
           "0 or n events need no correction. The Freeman-Tukey " +
           "double arcsine (PFT) keeps the variance more constant near 0 and 1. " +
           "Results are transformed back with sin²(x). A confidence limit outside the possible range is shown as 0 or 1.",
  },

  "effect.PFT": {
    title: "Proportion — Freeman-Tukey double arcsine (PFT)",
    body:  "Applies the Freeman-Tukey double arcsine transformation for better " +
           "variance stabilisation near 0 and 1 than the plain arcsine (PAS). " +
           "Particularly useful for very rare or very common events. " +
           "Results are transformed back with sin²(x). A confidence limit outside the possible range is shown as 0 or 1.",
  },

  "effect.GENERIC": {
    title: "Generic effect size (yi / vi)",
    body:  "Accepts any pre-computed effect size yi and its variance vi directly. " +
           "Use when your effect measure is not listed above, or when you have " +
           "already computed the estimates (e.g. from specialised software). " +
           "No transformation is applied.",
  },

  "effect.ARAW": {
    title: "Cronbach's α — raw (ARAW)",
    body:  "Meta-analysis of Cronbach's α on the raw (untransformed) scale. Inputs: α (observed reliability), k (number of " +
           "items), n (sample size). Variance: 2k(1−α)² / [(k−1)(n−2)] (Feldt, 1965). The variance depends strongly on α " +
           "itself, so studies with a high α get too much weight, above all with small n. With ABT the variance does not " +
           "depend on α.",
  },

  "effect.ABT": {
    title: "Cronbach's α — log transform (ABT)",
    body:  "Meta-analysis of Cronbach's α using Bonett's (2002) log transformation: yi = −ln(1−α). " +
           "Inputs: α (observed reliability), k (number of items), n (sample size). " +
           "Variance: 2k / [(k−1)(n−2)]. " +
           "The pooled estimate is back-transformed to the α scale (1 − exp(−RE)) for display, and a limit below 0 is shown as 0. " +
           "Generally preferred over ARAW for better variance stabilisation across the full range of α.",
  },

  "effect.AHW": {
    title: "Cronbach's α — cube-root transform (AHW)",
    body:  "Meta-analysis of Cronbach's α using Hakstian & Whalen's (1976) cube-root transformation: " +
           "yi = 1 − (1−α)^(1/3). " +
           "Inputs: α (observed reliability), k (number of items), n (sample size). " +
           "Variance: 18k(n−1)(1−α)^(2/3) / [(k−1)(9n−11)²]. " +
           "The pooled estimate is back-transformed to the α scale (1 − (1−RE)³) for display, and a limit below 0 or above 1 is shown as 0 or 1. " +
           "Similar properties to ABT.",
  },

  // ------------------------------------------------------------------ //
  // τ² estimators                                                        //
  // ------------------------------------------------------------------ //

  "tau.DL": {
    title: "DerSimonian-Laird (DL)",
    body:  "A closed-form moment estimator based on Cochran's Q statistic. " +
           "Fast and widely used, but tends to underestimate τ² when the number " +
           "of studies k is small, which can inflate the Type I error of the " +
           "pooled estimate. A reasonable default for large k.",
  },

  "tau.REML": {
    title: "Restricted Maximum Likelihood (REML)",
    body:  "An iterative estimator that maximises the restricted likelihood, " +
           "accounting for uncertainty in estimating the pooled mean. " +
           "Generally outperforms DL in simulation studies and is the current " +
           "methodological recommendation for most applications. " +
           "Pair with Knapp-Hartung CIs for small k.",
  },

  "tau.EB": {
    title: "Empirical Bayes (EB)",
    body:  "An iterative moment estimator (Morris 1983) that has the same " +
           "solution as PM: Q(τ²) = k−1. " +
           "So the results are those of PM; included for comparability with " +
           "software that reports EB explicitly.",
  },

  "tau.PM": {
    title: "Paule-Mandel (PM)",
    body:  "An iterative moment estimator that solves for τ² such that the " +
           "expected Q equals its degrees of freedom. Performs well when k is " +
           "small, and does not assume normally distributed effects. " +
           "A good alternative to REML.",
  },

  "tau.PMM": {
    title: "Paule-Mandel Median (PMM)",
    body:  "A median-unbiased variant of PM: the true τ² is as likely to lie above the estimate as below it. It sets " +
           "the Q statistic with random-effects weights equal to the median of χ²(k−1) rather than its mean. The median " +
           "is the smaller of the two, so τ² is never smaller than with PM.",
  },

  "tau.GENQM": {
    title: "Generalised Q Median (GENQM)",
    body:  "A median-unbiased variant of the DL estimator, with the same fixed-effect weights 1/vᵢ. It finds the τ² at " +
           "which the observed Q equals the median of its exact distribution under the random-effects model. PMM has " +
           "the same aim, but weights that depend on τ².",
  },

  "tau.ML": {
    title: "Maximum Likelihood (ML)",
    body:  "Similar to REML but does not apply a degrees-of-freedom correction " +
           "for estimating the pooled mean, producing a downward-biased τ² estimate. " +
           "Rarely preferred over REML in practice. If τ² = 0 has a higher likelihood than the " +
           "estimate the search stops at, τ² is set to 0, as in metafor (also for REML).",
  },

  "tau.HS": {
    title: "Hunter-Schmidt (HS)",
    body:  "A moment estimator from the Hunter-Schmidt meta-analytic tradition, " +
           "commonly used in industrial-organisational psychology: τ² = (Q − k) / Σw. " +
           "A negative result is set to 0. " +
           "Less efficient than REML for general use.",
  },

  "tau.HE": {
    title: "Hedges (HE)",
    body:  "One of the earliest moment estimators: the unweighted variance of the effects, minus the average sampling " +
           "variance. It gives every study the same weight, whatever its size. A negative result is set to 0. Included " +
           "mainly for comparison.",
  },

  "tau.SJ": {
    title: "Sidik-Jonkman (SJ)",
    body:  "Two-step estimator (Sidik & Jonkman, 2005): starts from the raw variance of the " +
           "effects and rescales it by a weighted Q statistic. It is always above zero, reducing the downward bias " +
           "seen in DL and ML when true heterogeneity is large. " +
           "Can overestimate τ² when studies are homogeneous. " +
           "Useful as a sensitivity check against DL/REML.",
  },

  "tau.GENQ": {
    title: "Generalized Q (GENQ)",
    body:  "The generalised form of DL, in which each study can have any weight aᵢ. The app uses aᵢ = 1/vᵢ, which is " +
           "DL, so the result is the same as with DL. SQGENQ is the variant with other weights.",
  },

  "tau.SQGENQ": {
    title: "Square-root weight GENQ (SQGENQ)",
    body:  "Like DL, but with weights aᵢ = √(1/vᵢ) instead of 1/vᵢ, so large, precise studies have less influence on " +
           "τ². In metafor: method = \"GENQ\" with weights = sqrt(1/vi). Included for sensitivity analysis.",
  },

  "tau.DLIT": {
    title: "DL with iteration (DLIT)",
    body:  "Repeats the DL formula: after each estimate of τ², the weights become " +
           "1/(vᵢ + τ²) and the formula is applied again, until τ² no longer changes. " +
           "That is the solution of the Paule-Mandel equation, so the result equals PM.",
  },

  "tau.EBLUP": {
    title: "EBLUP (= REML)",
    body:  "Gives the same result as REML. Some papers and programs use the name EBLUP (empirical best linear unbiased " +
           "predictor) for this estimate, because it comes from the same mixed model. metafor has no estimator with " +
           "this name: use REML there.",
  },

  "tau.HSk": {
    title: "Hunter-Schmidt corrected (HSk)",
    body:  "The Hunter-Schmidt (HS) estimate with Q multiplied by k/(k−1) to correct the " +
           "downward bias with few studies. With many studies it is nearly the same as HS.",
  },

  "tau.MH": {
    title: "Mantel-Haenszel (MH)",
    body:  "Fixed-effect pooling using Mantel-Haenszel weights derived directly from raw 2×2 " +
           "cell counts (a, b, c, d). Available for OR, RR, and RD. " +
           "No between-study variance τ² is estimated; the result is a fixed-effect estimate only. " +
           "Unlike inverse-variance pooling, MH handles single-zero cells without a continuity " +
           "correction and is more robust to sparse data. " +
           "The Cochrane Handbook (section 10.4.1) prefers it to inverse-variance pooling for fixed-effect meta-analyses. " +
           "Variance formulas: Robins et al. (1986) for OR; Greenland & Robins (1985) for RR " +
           "and RD (Sato et al. 1989 variance for RD).",
  },

  "tau.Peto": {
    title: "Peto OR",
    body:  "One-step fixed-effect log-OR estimator based on the sum of observed-minus-expected " +
           "cell counts, weighted by their hypergeometric variance. OR only. " +
           "No τ² is estimated. " +
           "It works well when events are rare, the two groups are of similar size and the effect is not large, and gives " +
           "biased results otherwise: then use Mantel-Haenszel or a random-effects model. The Cochrane Handbook " +
           "(sections 10.4.2 and 10.4.4) does not recommend it as a default. " +
           "Formula: log OR = Σ(aᵢ − Eᵢ) / ΣVᵢ where " +
           "Eᵢ = n₁ᵢ(aᵢ+cᵢ)/Nᵢ and Vᵢ = n₁ᵢn₂ᵢ(aᵢ+cᵢ)(bᵢ+dᵢ) / [Nᵢ²(Nᵢ−1)]. " +
           "Reference: Yusuf et al. (1985).",
  },

  "tau.GLMM": {
    title: "Generalized linear mixed model (GLMM)",
    body:  "Pools OR, IRR, PLO or IR from the numbers of events themselves, with their exact distribution " +
           "(hypergeometric for OR, binomial for IRR and PLO, Poisson for IR) and normally distributed " +
           "true effects, fitted by maximum likelihood. No continuity correction is needed, which matters " +
           "with rare events and zero cells. The CI can be normal, t or profile likelihood. Studies get " +
           "no weights. Subgroups, leave-one-out, cumulative analysis and meta-regression are GLMMs too. " +
           "Influence diagnostics, the location-scale model and some other analyses have no GLMM " +
           "version and use inverse-variance pooling with ML. Reference: Stijnen et al. (2010).",
  },

  // ------------------------------------------------------------------ //
  // CI methods                                                           //
  // ------------------------------------------------------------------ //

  "ci.normal": {
    title: "Normal (z) CI",
    body:  "Computes the confidence interval as estimate ± z* × SE, where z* is " +
           "the standard normal critical value (1.96 for 95% CI). " +
           "Assumes the pooled estimate is approximately normally distributed. " +
           "Valid for large k; can be anti-conservative when k is small.",
  },

  "ci.KH": {
    title: "Knapp-Hartung (KH) CI",
    body:  "Replaces the standard normal critical value with a t critical value " +
           "(df = k − 1) and rescales the standard error using the mean squared " +
           "error of the weighted regression. With few studies the interval is usually wider, and closer to " +
           "the chosen confidence level, than the Normal (z) one. It can be narrower when the effects vary little.",
  },

  "ci.t": {
    title: "t-distribution CI",
    body:  "Uses a t-distribution with k − 1 degrees of freedom for the critical value, without changing the standard " +
           "error as Knapp-Hartung does. Always wider than the Normal (z) interval, and hardly so with many studies.",
  },

  "ci.PL": {
    title: "Profile Likelihood CI",
    body:  "The interval holds all values of μ that a likelihood ratio test does not reject at the chosen level: those " +
           "with 2·[L(best fit) − L(μ)] ≤ 3.84 for a 95% interval, where L(μ) is the highest log-likelihood with this " +
           "μ, over all τ². It always uses ML, also when τ² is estimated with REML. It need not be symmetric around the " +
           "estimate, and is often better than the Normal (z) interval with few studies. The p-value of the pooled " +
           "estimate is still that of a z test. Available with REML, ML and a GLMM.",
  },

  "ci.width": {
    title: "CI Width (confidence level)",
    body:  "The confidence level of the intervals: 90%, 95% (default) or 99%. It applies to all confidence intervals, " +
           "prediction intervals and credible intervals, in the tables, plots and reports. The critical value is that " +
           "of the normal distribution, or of a t-distribution with the t and Knapp-Hartung methods. A higher level " +
           "gives wider intervals. The fail-safe N also uses it: with 90% it is about p > .10 instead of p > .05. " +
           "All modes share this setting.",
  },

  // ------------------------------------------------------------------ //
  // Heterogeneity statistics                                             //
  // ------------------------------------------------------------------ //

  "het.Q": {
    title: "Cochran's Q",
    body:  "Weighted sum of squared deviations of individual study estimates from " +
           "the pooled mean. Under the null of homogeneity it follows a χ² " +
           "distribution with k − 1 degrees of freedom. " +
           "Has low power when k is small and is almost always significant for " +
           "large k regardless of the practical magnitude of heterogeneity.",
  },

  "het.I2": {
    title: "I²",
    body:  "Proportion of total variance attributable to between-study heterogeneity " +
           "rather than sampling error: I² = τ² / (τ² + s²), where s² is the typical within-study variance. " +
           "It therefore depends on the τ² estimator. With DerSimonian-Laird it equals (Q − df) / Q, " +
           "which is also used with Mantel-Haenszel and Peto. " +
           "Ranges from 0% to 100%. Common benchmarks are 25% (low), 50% " +
           "(moderate), and 75% (high), but these should not be applied " +
           "mechanically — τ² is often more informative.",
  },

  "het.tau2": {
    title: "τ² (tau-squared)",
    body:  "The estimated between-study variance on the effect-size scale. " +
           "Unlike I², τ² does not depend on the average within-study precision, " +
           "making it more useful for comparisons across meta-analyses. " +
           "√τ² (tau) can be used to construct a prediction interval for the " +
           "true effect in a new study.",
  },

  "het.H2": {
    title: "H²",
    body:  "Ratio of total variance to within-study variance. H² = 1 indicates " +
           "perfect homogeneity; H² = 1 / (1 − I²) otherwise. " +
           "Conveys the same information as I² on a ratio scale and is less " +
           "commonly reported.",
  },

  "pool.cles": {
    title: "Common Language Effect Size (CLES)",
    body:  "CLES = Φ(d / √2) — the probability that a randomly drawn score from " +
           "group 1 exceeds a randomly drawn score from group 2, assuming independent " +
           "normal distributions with equal variance (McGraw & Wong, 1992).\n" +
           "d = 0 → CLES = 0.50 (no difference); d = 1 → CLES ≈ 0.76; d = −1 → CLES ≈ 0.24.\n" +
           "The limits of its interval are those of the pooled d, transformed in the same way.\n" +
           "Shown for standardised mean differences only (SMD, SMDH, SMD paired, SMD1, SMCC). " +
           "The formula is for two independent groups: with SMD paired, SMD1 and SMCC it is only a rough translation of d.",
  },

  "het.pred": {
    title: "Prediction interval",
    body:  "The range in which the true effect of a new, comparable study is expected to lie, with a probability of 95% " +
           "or the other level chosen under CI width. The confidence interval shows how uncertain the average effect " +
           "is; the prediction interval also includes how much the true effects differ between studies (τ²), so it is " +
           "wider when they differ more.\n\nMethod: μ̂ ± critical value · √(SE² + τ²), as in metafor. The critical value " +
           "and SE are those of the chosen CI method: the normal distribution for Normal (z), and a t-distribution with " +
           "k − 1 df for t, Knapp-Hartung (with its own SE) and Profile Likelihood. Higgins, Thompson & Spiegelhalter " +
           "(2009) proposed k − 2 df, which gives a wider interval, much wider with 3 or 4 studies. Requires k ≥ 3; shown as — otherwise.",
  },

  // ------------------------------------------------------------------ //
  // Publication bias                                                     //
  // ------------------------------------------------------------------ //

  "bias.egger": {
    title: "Egger's test",
    body:  "Regresses the standardised effect size on precision (1 / SE). " +
           "A significant non-zero intercept indicates funnel-plot asymmetry, " +
           "which may reflect publication bias. Has inflated Type I error for " +
           "ratio measures (OR, RR). The app gives a result from 3 studies on, but the test has little power " +
           "with fewer than about 10.",
  },

  "bias.begg": {
    title: "Begg's test",
    body:  "Rank correlation (Kendall's τ) between the standardised effects and their variances: do smaller studies " +
           "have other effects? It usually has less power than Egger's test, but one extreme study matters less. The " +
           "app gives a result from 3 studies on, but the test has little power with few studies.",
  },

  "bias.trimfill": {
    title: "Trim-and-Fill",
    body:  "Iteratively removes ('trims') asymmetric outlier studies, estimates the true effect centre, then imputes " +
           "('fills') the mirror-image missing studies. Produces an adjusted pooled estimate. Three estimators for the " +
           "number of missing studies (k₀): L0 (default) and Q0 use the sum of the ranks on the side with too many studies, " +
           "in two different formulas; R0 counts how many of the largest ranks are all on that side. metafor recommends L0 " +
           "and R0. Needs at least 3 studies. Assumes asymmetry is caused solely by publication bias; may over-correct when " +
           "asymmetry has other causes (heterogeneous populations, outliers, or between-study design differences).",
  },

  "bias.hc": {
    title: "Henmi-Copas CI",
    body:  "Henmi & Copas (2010). A confidence interval that is less sensitive to publication bias than the usual " +
           "random-effects interval. Its centre is the fixed-effect estimate, which gives small studies little weight: " +
           "publication bias mostly affects small studies. Its width allows for heterogeneity (τ² of DerSimonian-Laird, " +
           "whatever estimator is selected). It is not corrected for bias, only less sensitive to it. Use it as a " +
           "sensitivity analysis: if it leads to another conclusion than the random-effects interval, the small studies " +
           "matter for the result. Requires k ≥ 3. Same as metafor's hc().",
  },

  "bias.tes": {
    title: "Test of Excess Significance (TES)",
    body:  "Ioannidis & Trikalinos (2007). Tests whether the observed number of " +
           "statistically significant studies (O) exceeds the number expected (E) " +
           "from their power.\n" +
           "Power is averaged over the estimated distribution of true effects, a normal distribution around the fixed-effect estimate μ̂ with variance τ², " +
           "so ordinary heterogeneity is rarely mistaken for bias. E = Σ powerᵢ. " +
           "p is exact and one-sided; p < 0.10 suggests selective reporting or p-hacking. " +
           "A larger p does not rule out bias: power is low with few studies, and bias " +
           "also inflates μ̂ and τ². " +
           "Same as metafor::tes() with theta = fixed-effect estimate, the model's τ² (with a GLMM, that of inverse-variance pooling with ML) and test=\"exact\".",
  },

  "bias.waap": {
    title: "WAAP-WLS",
    body:  "Stanley, Doucouliagos & Ioannidis (2017). Weighted Average of Adequately Powered studies.\n" +
           "Step 1: compute the fixed-effect (WLS) estimate θ̂ using all studies.\n" +
           "Step 2: keep only studies with power ≥ 80% to detect |θ̂|: " +
           "powerᵢ = Φ(|θ̂|/SEᵢ − 1.96) + Φ(−1.96 − |θ̂|/SEᵢ).\n" +
           "Step 3: re-run WLS on the adequate subset (all studies if fewer than two qualify). " +
           "WLS is unrestricted: its SE grows with the spread of the effects, and the CI uses a t-distribution.\n" +
           "Interpretation: if WAAP ≈ 0 while RE is large, high-power studies support a " +
           "weaker effect — a sign of publication bias inflating the pooled estimate.",
  },

  "bias.fsn": {
    title: "Fail-Safe N",
    body:  "Two fail-safe N statistics are reported. " +
           "Rosenthal's: the number of unpublished studies with an average z of 0 that would make the combined " +
           "one-sided p-value no longer significant (Rosenthal, 1979). Rule of thumb: more than 5k + 10 suggests robustness. " +
           "Orwin's: the number of studies with an effect of 0 that would bring the fixed-effect estimate down to a trivial size " +
           "(Orwin, 1983). Set 'Orwin trivial threshold' to the smallest effect considered meaningful " +
           "(default 0.1 on the analysis scale). " +
           "The threshold must be 0.001 or more; it can be typed with a decimal point or a decimal comma (1,000 is not accepted, as it could mean a thousand). " +
           "Both are widely criticised as too lenient. Selection models and trim-and-fill say more.",
  },

  "bias.fatpet": {
    title: "FAT-PET Regression",
    body:  "The Funnel Asymmetry Test (FAT) regresses the effect size on its " +
           "standard error; a significant slope indicates asymmetry (potential bias). " +
           "The intercept from the Precision Effect Test (PET) estimates the effect " +
           "size corrected for small-study bias. Requires sufficient variation in " +
           "study precision to be informative.",
  },

  "bias.petpeese": {
    title: "PET-PEESE",
    body:  "Two-stage pub-bias correction (Stanley & Doucouliagos 2014). " +
           "Stage 1 runs FAT-PET (WLS of effect on SE). " +
           "If PET is significant (its intercept, one-sided p < .10; Stanley 2017), Stage 2 — PEESE — replaces the predictor " +
           "with variance (vᵢ) instead of SE: yᵢ = γ₀ + γ₁·vᵢ. " +
           "The intercept γ₀ estimates the true effect at infinite precision (vᵢ → 0). " +
           "PEESE is preferred when there is a real effect, because PET then corrects too much. " +
           "The selected estimate is shown in bold; orange = FAT-PET line, green = PEESE curve on the funnel plot.",
  },

  "bias.harbord": {
    title: "Harbord's Test",
    body:  "Modified Egger test for meta-analyses of binary outcomes (OR studies) proposed by " +
           "Harbord et al. (2006, Stat Med 25:3443-3457). " +
           "The standard Egger test has inflated Type I error for log-ORs because the effect " +
           "size and its standard error share information (both depend on the same cell counts). " +
           "Harbord's test sidesteps this by working with the score statistic: for each 2×2 table " +
           "it computes Eᵢ = (a+b)(a+c)/N (expected events) and " +
           "Vᵢ = (a+b)(c+d)(a+c)(b+d) / (N²(N−1)) (hypergeometric variance), then " +
           "regresses (a − Eᵢ)/√Vᵢ on √Vᵢ, unweighted. " +
           "A significant non-zero intercept indicates small-study effects. " +
           "Made for trials with little heterogeneity; not advised for cohort studies with very unequal groups. " +
           "Requires raw 2×2 cell counts; not applicable to continuous or pre-computed effect sizes.",
  },

  "bias.peters": {
    title: "Peters' Test",
    body:  "Modified Egger test proposed by Peters et al. (2006, JAMA 295:676-680). " +
           "Rather than regressing on the standard error (which shares variance components with log-OR), " +
           "Peters regresses the effect size yi on 1/N (inverse total sample size) using " +
           "weighted regression (weights: events × non-events / N for 2×2 tables, otherwise 1/vi). " +
           "A significant slope indicates small-study effects. " +
           "Works with any effect type where total N can be determined (from a+b+c+d, n1+n2, or n). " +
           "Preferred over Egger's test when the effect measure is an OR or RR.",
  },

  "bias.deeks": {
    title: "Deeks' Test",
    body:  "Funnel-plot asymmetry test for meta-analyses of diagnostic accuracy studies, " +
           "proposed by Deeks et al. (2005, J Clin Epidemiol 58:882-893). " +
           "Uses the effective sample size ESSᵢ = 4(a+c)(b+d)/N (twice the harmonic mean of diseased " +
           "and non-diseased group sizes) as the precision surrogate. " +
           "Regresses log(DORᵢ) on 1/√ESSᵢ with weights ESSᵢ; " +
           "a significant slope indicates asymmetry. " +
           "Requires raw 2×2 counts. If any study has a zero cell, 0.5 is added to all cells of all studies " +
           "to calculate the DOR, as in the paper. " +
           "Designed specifically for diagnostic ORs — not appropriate for therapeutic OR/RR studies.",
  },

  "bias.rueckertau2": {
    title: "Rücker's Test with τ² (AS-Thompson)",
    body:  "Rücker's arcsine test with an extra term, τ², for effects that vary between studies " +
           "(Rücker et al. 2008, Stat Med 27:746–763). " +
           "Regresses the arcsine risk difference yᵢ on seᵢ with weights 1/(seᵢ² + τ²) and tests the slope, " +
           "using a t distribution with k − 2 df. τ² is the moment estimator of Thompson & Sharp (1999). " +
           "The authors prefer it to AS-Egger when effects vary, because AS-Egger then finds asymmetry too often. " +
           "With few studies and no heterogeneity it is too cautious and can miss bias. " +
           "Requires raw 2×2 cell counts.",
  },

  "bias.ruecker": {
    title: "Rücker's Test (AS-Egger)",
    body:  "Arcsine-based Egger test for binary outcomes proposed by " +
           "Rücker et al. (2008, Stat Med 27:746–763). " +
           "Applies the variance-stabilising arcsine transformation: " +
           "yᵢ = arcsin(√p₁) − arcsin(√p₂) with seᵢ = √(1/(4n₁) + 1/(4n₂)), " +
           "then regresses yᵢ/seᵢ on 1/seᵢ, unweighted. " +
           "Because the arcsine risk difference and its SE depend on different aspects of the data " +
           "than the log-OR, this test has better-controlled Type I error than Egger for binary outcomes. " +
           "Studies with an empty group are skipped; " +
           "zero cells within a group (p = 0 or p = 1) are allowed. " +
           "Requires raw 2×2 cell counts.",
  },

  // ------------------------------------------------------------------ //
  // Cumulative order                                                     //
  // ------------------------------------------------------------------ //

  "cumorder.input": {
    title: "Cumulative order — Input order",
    body:  "Studies are added cumulatively in the order they appear in the table. " +
           "Useful when the table is arranged chronologically to show how the " +
           "evidence base evolved over time.",
  },

  "cumorder.precision_desc": {
    title: "Cumulative order — Most precise first",
    body:  "Studies are sorted from smallest to largest variance before cumulation. " +
           "Shows how the pooled estimate stabilises as high-quality evidence " +
           "accumulates, and makes it easy to spot whether later imprecise studies " +
           "shift the conclusion.",
  },

  "cumorder.precision_asc": {
    title: "Cumulative order — Least precise first",
    body:  "Studies sorted from largest to smallest variance. Useful for visualising " +
           "how a high-variance early study might skew the cumulative estimate " +
           "before more precise studies are added.",
  },

  "cumorder.effect_asc": {
    title: "Cumulative order — Effect ascending",
    body:  "Studies sorted from smallest to largest effect size before cumulation. " +
           "Helps detect whether the pooled estimate drifts systematically as " +
           "larger effects are added, which could indicate heterogeneity or bias.",
  },

  "cumorder.effect_desc": {
    title: "Cumulative order — Effect descending",
    body:  "Studies sorted from largest to smallest effect size. The mirror image " +
           "of effect-ascending; useful as a sensitivity check.",
  },

  // ------------------------------------------------------------------ //
  // Sensitivity analysis                                                 //
  // ------------------------------------------------------------------ //

  "sens.loo": {
    title: "Leave-one-out analysis",
    body:  "Re-runs the meta-analysis k times, each time omitting one study. " +
           "The pooled estimate, confidence interval, I², and τ² are shown for each " +
           "omission. Rows highlighted amber indicate that removing that study changes " +
           "statistical significance (p = .05 threshold), suggesting the overall " +
           "conclusion is sensitive to that study. Requires at least 3 studies.",
  },

  "sens.estimator": {
    title: "τ² estimator comparison",
    body:  "Runs the random-effects model with all 15 available τ² estimators " +
           "(DL, REML, EB, PM, PMM, GENQM, ML, HS, HE, SJ, GENQ, SQGENQ, DLIT, EBLUP, HSk) " +
           "and displays their pooled estimates side by side. If results differ substantially " +
           "across estimators, the conclusion is sensitive to the choice of heterogeneity " +
           "estimation method. The currently selected estimator is highlighted.",
  },

  // ------------------------------------------------------------------ //
  // P-value analyses                                                     //
  // ------------------------------------------------------------------ //

  "bias.pcurve": {
    title: "P-curve",
    body:  "Examines the distribution of significant p-values (p < .05) across studies. " +
           "A right-skewed distribution — most p-values near zero — indicates evidential value. " +
           "A flat or left-skewed distribution suggests p-hacking or absence of a true effect. " +
           "Two formal tests: right-skew test (H₀: no effect) and flatness test (H₀: 33% power), " +
           "each on the full curve (p < .05) and the half curve (p < .025). " +
           "The verdict follows the authors' 2015 paper and their p-curve app. " +
           "Simonsohn, Nelson & Simmons (2014); Simonsohn, Simmons & Nelson (2015).",
  },

  "bias.puniform": {
    title: "P-uniform",
    body:  "Estimates an effect size corrected for publication bias from the p-values of the significant studies. " +
           "Uses only significant results in the direction of the fixed-effect estimate. " +
           "Reports an estimate with a confidence interval, a test of no effect, and a publication-bias test of " +
           "whether the fixed-effect estimate is inflated. " +
           "Flags need at least 3 significant studies. " +
           "van Assen, van Aert & Wicherts (2015).",
  },

  // ------------------------------------------------------------------ //
  // Selection model                                                      //
  // ------------------------------------------------------------------ //

  "sel.model": {
    title: "Selection model (Vevea-Hedges)",
    body:  "Models the publication process by assigning relative selection weights ω " +
           "to studies based on their p-value interval. " +
           "MLE mode estimates ω together with μ and τ² (requires k ≥ 8 with the six default intervals); " +
           "sensitivity mode holds ω at fixed weights: a moderate or severe pattern, or your own (requires k ≥ 3). " +
           "With fixed weights the question is how much μ moves, not whether there is bias. " +
           "One-sided p-values assume that effects in one direction are favoured: by default the direction of " +
           "the pooled estimate. " +
           "Vevea & Hedges (1995); fixed weights from Vevea & Woods (2005), who call them examples.",
  },

  "sel.halfnorm": {
    title: "Half-normal selection model",
    body:  "A continuous selection model where the probability of observing a study " +
           "with p-value p is proportional to w(p; δ) = exp(−δ · p²). " +
           "δ = 0 gives uniform selection (reduces exactly to the RE model); " +
           "δ > 0 gives progressively more weight to studies with smaller p-values. " +
           "μ̂ and τ², corrected for selection, are estimated together with δ. " +
           "The likelihood ratio test (H₀: δ = 0) tests whether there is selection. " +
           "Requires k ≥ 4. Same as metafor selmodel(type='halfnorm').",
  },

  "sel.power": {
    title: "Power selection model",
    body:  "A continuous selection model where the probability of observing a study " +
           "with p-value p is proportional to w(p; δ) = (1 − p)^δ. " +
           "δ = 0 gives uniform selection (reduces exactly to the RE model); " +
           "δ > 0 gives more weight to studies with smaller p-values. " +
           "μ̂ and τ², corrected for selection, are estimated together with δ. " +
           "The likelihood ratio test (H₀: δ = 0) tests whether there is selection. " +
           "Requires k ≥ 4. Same as metafor selmodel(type='power').",
  },

  "sel.beta": {
    title: "Beta selection model",
    body:  "A continuous selection model using an unnormalised beta density as the weight: " +
           "w(p; a, b) = p^(a−1) · (1−p)^(b−1), a > 0, b > 0. " +
           "When a = b = 1 the weight is uniform (reduces exactly to the RE model). " +
           "When a = 1 and b > 1 the model resembles power selection (small p preferred). " +
           "The two-parameter shape allows flexible asymmetric selection patterns. " +
           "μ̂ and τ², corrected for selection, are estimated together with a and b. " +
           "The likelihood ratio test (H₀: a = b = 1) uses df = 2. " +
           "Requires k ≥ 4. Same as metafor selmodel(type='beta').",
  },

  "sel.negexp": {
    title: "Negative exponential selection model",
    body:  "A continuous selection model where the probability of observing a study " +
           "with p-value p is proportional to w(p; δ) = exp(−δ · p). " +
           "δ = 0 gives uniform selection (reduces exactly to the RE model); " +
           "δ > 0 gives more weight to studies with smaller p-values. " +
           "μ̂ and τ², corrected for selection, are estimated together with δ. " +
           "The likelihood ratio test (H₀: δ = 0) tests whether there is selection. " +
           "Requires k ≥ 4. Same as metafor selmodel(type='negexp').",
  },

  // ------------------------------------------------------------------ //
  // Diagnostics                                                          //
  // ------------------------------------------------------------------ //

  "diag.blup": {
    title: "BLUPs (shrunken study estimates)",
    body:  "Best Linear Unbiased Predictions (BLUPs) shrink each study's observed effect " +
           "toward the pooled RE estimate μ̂ by a factor λᵢ = τ²/(τ²+vᵢ). Studies with " +
           "large within-study variance (high vᵢ) are pulled strongly toward μ̂; precise " +
           "studies barely move. The plot shows observed yi (gray) and BLUP (accent) per " +
           "study, connected by a dashed shrinkage line. Hover a BLUP point to see the " +
           "random effect û = BLUP − μ̂ and the shrinkage percentage λᵢ×100%. " +
           "Only available when τ² > 0 (random-effects model with detected heterogeneity).",
  },

  "diag.baujat": {
    title: "Baujat plot",
    body:  "Scatter plot of per-study heterogeneity contribution (x) versus overall " +
           "influence on the pooled estimate (y). Studies in the upper-right quadrant " +
           "simultaneously inflate Cochran's Q and shift the pooled estimate — the most " +
           "important candidates for sensitivity analysis. Reference lines are drawn at " +
           "the means of each axis. Introduced by Baujat et al. (2002).",
  },

  "diag.radial": {
    title: "Radial (Galbraith) plot",
    body:  "Plots each study as a point at (1/seᵢ, yᵢ/seᵢ) — precision on x, " +
           "standardised effect on y. The solid line through the origin has slope equal " +
           "to the fixed-effect pooled estimate; dashed ±2 lines mark approximate 95% " +
           "limits under homogeneity. Studies outside the band (orange; hollow in the B&W style) are " +
           "potential outliers. The right axis shows the corresponding effect-size scale " +
           "at the rightmost precision. Introduced by Galbraith (1988).",
  },

  "diag.qqplot": {
    title: "Normal Q-Q plot",
    body:  "Shows whether the standardised residuals of the studies follow a normal distribution: " +
           "zᵢ = (yᵢ − μ̂) / √((vᵢ + τ²)(1 − hᵢ)) from the random-effects model, with hᵢ the study's share of the weights. " +
           "If the normality assumption holds, points should fall close to the " +
           "reference line (fitted through the first and third quartiles, matching " +
           "R's qqline convention). Points with |z| > 2 (orange; hollow in the B&W style) " +
           "are potential outliers. Substantial departure from the line — especially " +
           "heavy tails — suggests the normal random-effects assumption may be violated.",
  },

  "diag.labbe": {
    title: "L'Abbé plot",
    body:  "Scatter plot for binary outcomes (OR, RR, RD). Each study is plotted as a bubble (radius ∝ √N) with the control " +
           "event rate on the x-axis and the treatment event rate on the y-axis. The dashed diagonal y = x marks the line " +
           "of no effect. The solid curve shows the pooled estimate — an OR curve, an RR line (y = RR·x), or an RD shift (y " +
           "= x + RD). Deviation from the diagonal indicates a treatment effect. If the studies follow another pattern than " +
           "the solid curve, the effect may depend on the risk in the control group. Introduced by L'Abbé, Detsky, & " +
           "O'Rourke (1987).",
  },

  "diag.gosh": {
    title: "GOSH plot",
    body:  "Graphical Display of Study Heterogeneity (Olkin et al. 2012). " +
           "Plots the fixed-effect pooled estimate and I² (or Q, or n) for every " +
           "non-empty subset of the k studies. Fan-shaped or bimodal clusters reveal " +
           "influential studies, or groups of studies, that leave-one-out analysis can miss. " +
           "With 15 studies or fewer all subsets are used; with 16 to 30 a random sample (default 50 000). More than 30 is not possible. " +
           "Click Compute to run; large k may take a few seconds.",
  },

  "diag.profileLik": {
    title: "Profile likelihood for τ²",
    body:  "Shows the profile log-likelihood curve for τ² (ML or REML). " +
           "The curve is 0 at the estimate. The CI is the range where it is above the threshold: −1.92 for a 95% CI, " +
           "another value for another CI width. " +
           "It differs from the CI of τ² in the summary, which comes from the Q statistic (the Q-profile method). " +
           "The x-axis can be toggled between τ² (variance) and τ (SD). " +
           "Only available for ML and REML estimators.",
  },

  "diag.metaregression": {
    title: "Meta-regression",
    body:  "Regresses study effect sizes on one or more study-level moderators " +
           "(numeric or categorical), weighting each study by its precision. " +
           "Reports the coefficients β with SE, test and CI; " +
           "QM (test of all moderators together); QE (test of the remaining heterogeneity); " +
           "R² (the part of the heterogeneity τ² that the moderators explain). " +
           "Each numeric moderator has a bubble plot. " +
           "With a GLMM selected, the regression is instead a GLMM of the numbers of events, fitted by " +
           "maximum likelihood, without standardized residuals, cluster-robust SE or permutation test. " +
           "Rule of thumb: at least 10 studies per moderator.",
  },

  "diag.locationscale": {
    title: "Location-scale model",
    body:  "Fits separate moderator models for the mean effect (location: E[yᵢ] = Xᵢβ) " +
           "and between-study heterogeneity (scale: log τᵢ² = Zᵢγ). " +
           "Each study gets its own τ̂²ᵢ = exp(Zᵢγ̂) > 0. " +
           "Estimated with REML, or with ML if ML or a GLMM is the chosen τ² estimator (a GLMM then uses inverse variance). " +
           "With every other estimator, and with Mantel-Haenszel and Peto, it uses REML and says so (EBLUP is REML). " +
           "REML is preferred because ML estimates of variances are too low on average. " +
           "QM (location): Wald test for location moderators. " +
           "QM (scale): Wald test for scale moderators. " +
           "LR test: likelihood ratio test comparing the full scale model vs intercept-only scale. " +
           "If a wider search finds a solution that fits clearly better, or another one that fits exactly as well, a warning says so. " +
           "With the t and Knapp-Hartung CI methods, t and F tests replace z and χ². " +
           "With REML, the scale coefficients can be undetermined, usually when a category has only one or two studies that each have a τ² of their own; a warning says so. " +
           "If τ² is estimated as 0 for some studies, such as those of one category, a scale coefficient can be infinite. It then has no SE, and a warning says so. " +
           "Compare AIC, BIC and LL only between fits with the same estimator and studies; REML's AIC, BIC and LR test " +
           "are meant for models with the same location moderators. " +
           "Same as metafor rma(..., scale = ~ ..., method = 'REML' or 'ML') (Viechtbauer & López-López, 2022).",
  },

  "mreg.lrt": {
    title: "Likelihood Ratio Test (LRT) — meta-regression",
    body:  "LRT = 2·(LL of the full model − LL of the reduced model), compared with χ²(df). The reduced model is the model " +
           "without that moderator. With a τ² estimator, it always uses ML internally, whichever estimator is selected — " +
           "REML log-likelihoods cannot be compared across models with different fixed-effect structures. With a GLMM, both " +
           "models are GLMMs on the same studies, and — means that the reduced model has no estimate. The LRT and the Wald " +
           "test QM test the same hypothesis. With many studies they give nearly the same result, with few studies they can " +
           "differ. df = the number of coefficients of the moderator: 1 if it is linear, more for a curve, levels − 1 if it " +
           "is categorical.",
  },

  "perm.run": {
    title: "Permutation test",
    body:  "Non-parametric test of the omnibus moderator effect (QM). " +
           "Shuffles the moderator values across studies, estimates τ² again, " +
           "refits the regression, and records the resulting QM. " +
           "Repeating this builds a null distribution; the permutation p-value is the " +
           "share of the nPerm statistics, including the observed one, that are at least the observed QM. " +
           "As in metafor's permutest(), the statistic follows the CI method: F for t and Knapp-Hartung, otherwise χ². " +
           "Useful when k is small (< 20) and parametric χ² or F approximations are unreliable. " +
           "A fixed random seed (12345) is used so results are fully reproducible across runs " +
           "for the same data and nPerm setting. " +
           "The test ignores Cluster IDs: it treats all effects as independent.",
  },

  "perm.iter": {
    title: "Number of permutations",
    body:  "Number of random label permutations used to build the null QM distribution. " +
           "More permutations give a more precise p-value: with nPerm = 999 the Monte Carlo " +
           "standard error of a p = 0.05 result is ≈ 0.007; with nPerm = 4999 it is ≈ 0.003. " +
           "The observed order is one of them, so the smallest possible p-value is 1/nPerm.",
  },

  "mreg.robust": {
    title: "Cluster-robust tests of moderators",
    body:  "Robust QM tests all moderators together, Rob. F each moderator, with the cluster-robust SEs. Unlike the ordinary QM and the LRT, " +
           "they allow for effects of the same cluster being related. " +
           "With CR2 (default) this is the HTZ test (Tipton & Pustejovsky, 2015): an F test whose denominator df are estimated from the clusters. " +
           "With CR1 it is the Wald statistic divided by the number of coefficients, with C − p denominator df, for C clusters and p coefficients. " +
           "With few denominator df the HTZ test has very little power, so a result that is not significant then says next to nothing. " +
           "— means that there is no test; a note says why.",
  },

  "mreg.contrasts": {
    title: "Custom contrasts",
    body:  "Tests a linear combination L·β = 0, where L is a weight vector you supply " +
           "and β is the full vector of regression coefficients. " +
           "SE = √(L′VL) where V is the variance–covariance matrix of β̂. " +
           "Typical use: set weight +1 for one categorical level and −1 for another " +
           "to test whether they differ (rather than each vs. the reference category). " +
           "With Cluster IDs a second line, Robust, gives a t-test of the same combination with the cluster-robust SE: with its own Satterthwaite df (CR2), " +
           "or C − p df (CR1).",
  },

  "reg.aic": {
    title: "AIC / BIC (meta-regression and location-scale model)",
    body:  "AIC (Akaike Information Criterion) and BIC (Bayesian Information Criterion) measure model fit penalised for " +
           "complexity: AIC = −2·LL + 2·npar; BIC = −2·LL + npar·log(n). For meta-regression, npar = p + 1 (p fixed-effect " +
           "coefficients + τ²). For the location-scale model, npar = p + q (p location and q scale coefficients, intercepts " +
           "included); it is fitted with REML or ML only. With REML, n = k − p; with all other estimators, n = k (number of studies). Lower is " +
           "better. Rule of thumb for AIC (Burnham & Anderson 2002): with a difference below 2 the models are about equally " +
           "good; above 10 the model with the higher AIC has essentially no support. Strictly, REML AIC/BIC can only be compared " +
           "across models with identical predictors (in the location-scale model: the same location moderators); ML AIC/BIC " +
           "can compare models with different numbers of predictors. With another estimator (DL, PM, …) AIC and BIC are only " +
           "approximate, because its τ² does not give the highest LL: choose ML to compare models. " +
           "Compare only fits with the same estimator and studies. LL " +
           "is the log-likelihood: restricted with REML, ordinary with all other estimators. With a GLMM, LL is that of the " +
           "numbers of events and n = k: compare AIC and BIC only between GLMM regressions on the same studies.",
  },

  "reg.mcc": {
    title: "Multiple comparison correction (regression)",
    body:  "When a meta-regression includes m moderators, conducting m tests " +
           "makes a false positive somewhere more likely. The correction adjusts the QM p-value of each moderator. " +
           "Bonferroni: p × m, at most 1; simple, and stricter than needed. " +
           "Holm: the smallest p-value × m, the next × (m − 1), and so on, never letting a p-value become smaller than the one before; " +
           "as safe as Bonferroni and at least as powerful. " +
           "Adjusted p-values appear in the per-moderator tests table alongside raw values. " +
           "A moderator without a test, because it has only one category, does not count. With one test (m = 1), all methods give the same result.",
  },

  "diag.subgroup": {
    title: "Subgroup analysis",
    body:  "Fits a separate RE model within each study group (defined by the Group column). " +
           "Reports the pooled estimate, its CI, τ² and I² of each group. " +
           "Q between groups tests whether the mean effect differs across groups " +
           "(χ² with G − 1 df, where G is the number of groups). " +
           "Subgroup analyses should be pre-registered to control Type I error.",
  },

  "diag.covratio": {
    title: "Covariance ratio",
    body:  "Compares the variance of the pooled estimate without study i with the variance with all studies: Var(μ̂ " +
           "without i) / Var(μ̂). Values below 1 mean that the pooled estimate is more precise without the study, " +
           "usually because the study adds heterogeneity; values above 1 mean that it is less precise without it. " +
           "Flagged if outside 1 ± 1/k: Lo-CovRatio below, Hi-CovRatio above. Equal to metafor's influence(), which " +
           "does not flag it.",
  },

  "diag.dffits": {
    title: "DFFITS",
    body:  "Change of the pooled estimate when study i is removed, in standard errors: DFFITSᵢ = (μ̂ − μ̂₍₋ᵢ₎) / " +
           "√(hᵢ·(τ²₍₋ᵢ₎ + vᵢ)), where (−i) means without study i and hᵢ is the study's share of the weights. Flagged " +
           "if |DFFITS| > 3·√(1/(k−1)). DFBETA uses the SE of the pooled estimate without the study instead, and Cook's " +
           "distance the variance with all studies. Equal to metafor's influence().",
  },

  "diag.influence": {
    title: "Influence diagnostics",
    body:  "What changes when a study is left out, for each study: standardised residual (flagged if |r| > 2), DFBETA " +
           "(flagged if |DFBETA| > 1) and DFFITS (flagged if > 3·√(1/(k−1)) in size), both the change of the pooled " +
           "estimate in standard errors, covariance ratio (flagged outside 1 ± 1/k), hat value (share of the weights; " +
           "flagged if > 2/k), Cook's distance (flagged if > 4/k), and Δτ², the change of τ², positive if the study " +
           "increases heterogeneity. The influence plot shows the hat values and Cook's distances. Viechtbauer & Cheung " +
           "(2010).",
  },

  // Cluster-robust SE                                                   //
  "cluster.id": {
    title: "Cluster ID",
    body:  "An optional study identifier used to form clusters of dependent effect sizes. " +
           "Studies sharing the same non-blank Cluster ID are assumed correlated — " +
           "for example, multiple outcomes or subgroups from the same primary study, " +
           "or multiple papers from the same cohort. " +
           "In the main result the Cluster ID does not change the pooled estimate, but gives it a cluster-robust standard error. " +
           "It also adds the RVE and three-level results, which have estimates of their own. " +
           "Leave blank for independent studies. " +
           "At least 2 clusters are needed, and more clusters than coefficients. With few clusters the robust results are uncertain: see Correction of " +
           "cluster-robust SEs in the settings, under Clusters, and look at the df.",
  },

  "cluster.robust": {
    title: "Cluster-robust SE",
    body:  "The cluster-robust (sandwich) standard error accounts for dependence among effect sizes " +
           "that share a Cluster ID. It is shown beside the model-based one; the point estimate does not change. " +
           "The correction for few clusters is chosen in the settings, under Clusters. By default it is CR2 with " +
           "Satterthwaite degrees of freedom: the residuals of each cluster are adjusted for how much that cluster has determined the fit. With CR1, the small-sample correction C / (C − p) is applied, and a t-distribution with " +
           "C − p degrees of freedom is used for the confidence interval and p-value, " +
           "as in metafor's robust(). " +
           "When every row has a distinct cluster ID the result is the HC2 (with CR2) or HC1 (with CR1) " +
           "SE, robust to unequal variances only. " +
           "With fewer than 4 df, do not trust the p-value and the interval (Tipton, 2015). " +
           "A coefficient that cannot be estimated without one of the clusters, such as a category in only one cluster, has no robust SE. " +
           "A meta-regression also gets robust tests of its moderators, and a custom contrast a second line with a robust test. " +
           "Not available for the pooled result of M-H, Peto or a GLMM, or for a meta-regression with a GLMM. " +
           "Based on Hedges, Tipton & Johnson (2010).",
  },

  // RVE                                                                  //
  "cluster.correction": {
    title: "Correction of cluster-robust SEs",
    body:  "Without a correction, cluster-robust standard errors are too small if there are few clusters, or if a few clusters are much larger " +
           "than the others. This setting is for every result that uses the Cluster IDs, except the three-level model: the robust interval of the pooled effect, RVE, " +
           "the robust columns of a meta-regression, and the robust versions of Egger's test, FAT and PET. The estimates do not change.\n\n" +
           "CR2 with Satterthwaite df (default): bias-reduced linearization (Tipton, 2015), with degrees of freedom that are estimated for each coefficient. " +
           "They are low if few clusters decide the result, even if there are many clusters. With fewer than 4 df, do not trust the p-value and the interval; the app then shows a warning. " +
           "Same as robust(..., clubSandwich = TRUE) in metafor and robu(..., small = TRUE) in robumeta.\n\n" +
           "CR1 with C − p df: the simple factor C / (C − p), for C clusters and p coefficients. Its intervals are often too narrow with fewer than about 40 clusters, above all for moderators. " +
           "It is enough with many clusters of similar size. Choose it also to reproduce the default of metafor's robust(), robu(..., small = FALSE), or an older paper.\n\n" +
           "With either correction, a coefficient that cannot be estimated without one of the clusters, such as a category in only one cluster, has no robust SE and no robust test.",
  },

  "rve.model": {
    title: "RVE (Robust Variance Estimation)",
    body:  "Robust variance estimation (Hedges, Tipton & Johnson 2010) pools effect sizes that depend on each other. It " +
           "has an estimate of its own, unlike the cluster-robust SE in the summary, which only changes the standard " +
           "error. Choose the weighting in the settings, under RVE, and click Run.\n\nCORR (default): effects in " +
           "the same cluster are assumed to have correlated sampling errors, for example several outcomes of the same people. " +
           "Each effect in cluster i gets the weight 1/(kᵢ · (v̄ᵢ + τ²)), where kᵢ is the number of effects in the cluster and " +
           "v̄ᵢ their mean variance. So a cluster does not count more because it has more effects. τ² is estimated with the correlation ρ " +
           "that you set (default 0.80), which usually matters little. Same as robu(..., modelweights = \"CORR\") in the R package robumeta.\n\nHIER MoM: the true effects are assumed to vary between clusters (τ²) and within clusters (ω²). " +
           "Both are estimated, and study j has the weight 1/(vⱼ + τ² + ω²). ρ is not used. Same as robu(..., " +
           "modelweights = \"HIER\") in robumeta.\n\nIn both, the SE is estimated from the residuals of the " +
           "clusters, so it also holds if these assumptions are wrong, provided there are enough clusters. The CI uses " +
           "a t-distribution with Satterthwaite df or, with CR1, m − 1 df, where m is the number of clusters; choose the correction in the settings, under Clusters. With fewer than 4 df, do not trust the p-value and the CI; " +
           "the app then shows a warning (Tipton, 2015). Moderators are not used.",
  },

  // Three-level meta-analysis                                           //
  "threelevel.model": {
    title: "Three-Level Meta-Analysis",
    body:  "Extends the standard two-level random-effects model to handle clustered effect sizes " +
           "(e.g. multiple outcomes or timepoints from the same study). " +
           "The marginal covariance for cluster i is: " +
           "Σᵢ = diag(vᵢⱼ + σ²(within)) + σ²(between) · 1·1ᵀ, " +
           "where vᵢⱼ is the within-study sampling variance for the j-th effect in cluster i, " +
           "σ²(within) is the variance of true effects within a cluster (level 2), " +
           "and σ²(between) is the variance of cluster means (level 3). " +
           "Both variances are estimated together, with REML (default) or ML; choose it in the settings. " +
           "Inference uses a standard normal (z) distribution. " +
           "Requires at least 3 studies in at least 2 clusters. " +
           "Based on Van den Noortgate et al. (2013, Behav Res Methods 45:576).",
  },

  "threelevel.tau2": {
    title: "Variance components: σ²(within) and σ²(between)",
    body:  "σ²(within) (level-2 variance): variability of true effects within a cluster, " +
           "over and above sampling error. " +
           "A value near zero means effects within each cluster are homogeneous; " +
           "a large value means effects within clusters vary substantially. " +
           "σ²(between) (level-3 variance): variability of cluster-mean true effects. " +
           "A value near zero means clusters share a common mean; " +
           "a large value means cluster means differ substantially. " +
           "An estimate of about zero means that the data show no variation at that level.",
  },

  "threelevel.I2": {
    title: "Decomposed I²",
    body:  "I²(within) and I²(between) partition total heterogeneity into its two components. " +
           "With a typical sampling variance v* = (k − 1) / (Σw − Σw² / Σw), w = 1/vᵢⱼ, as in the ordinary I²: " +
           "I²(within)  = 100 · σ²(within)  / (σ²(within) + σ²(between) + v*), " +
           "I²(between) = 100 · σ²(between) / (σ²(within) + σ²(between) + v*). " +
           "The remainder (100 − I²(within) − I²(between)) reflects sampling error. " +
           "A dominant I²(between) indicates that the main source of heterogeneity is " +
           "differences between clusters; a dominant I²(within) indicates heterogeneity " +
           "within clusters. ",
  },

  // Keyboard shortcuts                                                  //
  "keyboard.shortcuts": {
    title: "Keyboard shortcuts",
    body:  "Ctrl+Enter (Cmd+Enter on Mac) — run analysis and switch to Results.\n" +
           "Ctrl+Shift+C (Cmd+Shift+C) — clear the table that is shown (can be undone).\n" +
           "Alt+↑ / Alt+↓ — move the focused row up or down.\n" +
           "Escape — close what is on top: this help, the window for a median, SE or CI, a settings panel or the import preview.\n" +
           "Enter on a calculated mean or SD — open the window for a median, SE or CI.\n" +
           "← / → arrow keys — navigate forest plot pages (when Results tab is active " +
           "and focus is not in a field or on a point of a plot).\n" +
           "On a point of a plot: each plot with points is one Tab stop. ← → ↑ ↓ go to the point before or after, " +
           "Home and End to the first and last one; Escape hides the tooltip.",
  },

  // Plots                                                               //
  "plot.theme": {
    title: "Plot style",
    body:  "Applies a visual theme to every plot — forest, funnel, bubble, caterpillar, orchard, " +
           "BLUP, Baujat, L’Abbé, GOSH, p-curve, p-uniform, profile-likelihood, " +
           "Bayesian posteriors, Q-Q, radial, cumulative forest/funnel, influence, " +
           "and risk-of-bias plots. " +
           "App default follows light/dark mode, also in SVG, PNG and TIFF files; in Word reports and " +
           "Print / PDF the plots are always in light colours. " +
           "Cochrane, JAMA, and Black & white are journal presets with fixed colours on white. " +
           "Risk-of-bias traffic-light colours are preserved in all presets.",
  },

  "plot.forest": {
    title: "Forest plot",
    body:  "Each row shows one study's effect estimate (square, area ∝ weight in the model shown) " +
           "with its confidence interval. The pooled estimate is a diamond spanning its CI. " +
           "A dashed prediction interval is shown when k ≥ 3, indicating where a new " +
           "study's true effect is expected to lie, with the probability set under CI width. " +
           "A dagger (†) marks a study whose mean or SD is estimated from the median, quartiles or range, " +
           "or whose median is taken as the mean.",
  },

  "plot.funnel": {
    title: "Funnel plot",
    body:  "Effect estimates plotted against their standard errors. Without bias " +
           "or heterogeneity, estimates scatter symmetrically inside an inverted funnel centred on the " +
           "pooled estimate. Asymmetry is a sign of small-study effects or publication bias. " +
           "Toggle to contour-enhanced mode to overlay significance-region shading " +
           "(α = .10, .05, .01).",
  },

  "bayes.tau": {
    title: "Posterior of τ",
    body:  "Marginal posterior density of the between-study SD τ. " +
           "Computed by numerical integration over τ: " +
           "each value has a weight proportional to the marginal likelihood × HalfNormal(σ(τ)) prior. " +
           "The credible interval is shaded. A spike near zero indicates " +
           "the data are consistent with little heterogeneity.",
  },

  "plot.cumulative": {
    title: "Cumulative meta-analysis",
    body:  "Re-runs the analysis after each study is added in the chosen order. " +
           "The cumulative forest plot tracks how the pooled estimate and CI evolved, and prints both at the right of each step. " +
           "The cumulative funnel plot (slider-controlled) shows the funnel shape " +
           "at each step — useful for spotting when the evidence base converged.",
  },

  "plot.orchard": {
    title: "Orchard plot",
    body:  "All study estimates as points in one row, larger for a smaller SE. " +
           "The diamond and dark band show the pooled estimate and CI, the pale band the prediction interval. " +
           "With groups, each group has its own estimate and CI, from the subgroup analysis. " +
           "The height of a point within the row has no meaning: it only keeps the points apart.",
  },

  "plot.caterpillar": {
    title: "Caterpillar plot",
    body:  "Studies sorted by effect size, with their CIs as horizontal lines. " +
           "Useful for spotting extreme studies and seeing how much the effects differ. " +
           "The solid vertical line is the pooled estimate. A dashed line marks no effect, unless the effect is that of one " +
           "group, such as a proportion or a mean, or no effect is far from all studies. " +
           "Colours show the groups, if there are any (line styles and markers in the B&W style).",
  },

  "plot.rob": {
    title: "Risk-of-bias plots",
    body:  "Traffic light plot: study × domain grid with a colour and a sign for each rating " +
           "(+ Low, − Some concerns, × High, ? No information; a dash where nothing was entered), " +
           "in pages of 30 studies, or as many as you choose. " +
           "Summary bar chart: stacked horizontal bars per domain showing the " +
           "percentage of studies at each rating level. The domains are user-defined.",
  },

  // Bayesian                                                            //
  "bayes.sensitivity": {
    title: "Prior sensitivity analysis",
    body:  "Runs the Bayesian meta-analysis over a fixed 3×3 grid of prior combinations: " +
           "σ(μ) ∈ {0.5, 1, 2} and σ(τ) ∈ {0.25, 0.5, 1} (9 combinations total). " +
           "For each combination, the posterior mean μ, credible interval, and BF₁₀ are reported. " +
           "Robust conclusions are stable across the grid. " +
           "If your own prior is in the grid, its row is in bold. " +
           "Runs automatically with the main Bayesian analysis. The grid cannot be changed.",
  },

  "bayes.model": {
    title: "Bayesian meta-analysis",
    body:  "Fits the normal random-effects model with a prior for μ and for τ. " +
           "Prior on μ: N(μ₀, σ(μ)²); prior on τ: HalfNormal(σ(τ)). " +
           "The result is calculated by numerical integration, not by simulation, so it is the same every time. " +
           "Outputs: posterior mean and credible interval for μ and τ; " +
           "Bayes factor BF₁₀ (how much better the data fit H₁: μ ≠ 0 than H₀: μ = 0), " +
           "with a verbal label; plots of the posterior distributions. " +
           "Defaults: μ₀ = 0, σ(μ) = 1, σ(τ) = 0.5. All three are adjustable in the " +
           "settings, under Bayesian priors; σ(μ) and σ(τ) must be 0.01 or more. A prior that cannot be used gives no Bayesian results, " +
           "and the panel and the reports say why. " +
           "The defaults suit log ratios and standardised mean differences. For effects in larger units, such as mm Hg, " +
           "choose larger values. Not available with Mantel-Haenszel, Peto or a GLMM.",
  },

  // ------------------------------------------------------------------ //
  // Multivariate meta-analysis                                           //
  // ------------------------------------------------------------------ //

  "mv.model": {
    title: "Multivariate Meta-Analysis",
    body:  "Models multiple correlated outcomes from the same studies jointly. " +
           "The model has two parts: the covariance V of the sampling errors within a study, calculated from the variances " +
           "and the within-study correlation ρ that you set, and the covariance Ψ of the true effects between studies, " +
           "estimated with REML or ML. " +
           "Pooled effects (one per outcome) are obtained by generalised least squares. " +
           "Numeric moderators can be included with common or separate slopes across outcomes. " +
           "Switch to this mode with the Multivariate button above the data table (beside Standard and Network).",
  },

  "mv.ci": {
    title: "CI method (multivariate)",
    body:  "Controls how confidence intervals and p-values are computed for the pooled effects β.\n\n" +
           "Normal (z) (default): β̂ ± z · SE, with z = 1.96 for 95%. " +
           "For many studies.\n\n" +
           "t-distribution: uses a t critical value with df = n − q residual degrees of freedom, " +
           "where n is the total number of effect-size observations and q is the number of fixed-effect parameters. " +
           "Matches metafor rma.mv(test=\"t\"). " +
           "Better with few studies, when z intervals are too narrow. " +
           "The test of the moderators (QM) is then an F test instead of a χ² test.",
  },

  "mv.struct": {
    title: "Ψ structure",
    body:  "Determines how many parameters describe the between-study covariance matrix Ψ. " +
           "CS (Compound Symmetric): all outcomes share one variance τ² and one correlation ρ — 2 parameters, most parsimonious. " +
           "Diag (Diagonal): separate τ²ⱼ per outcome, zero between-study correlation — P parameters. " +
           "UN (Unstructured): a variance for each outcome and a correlation for each pair — P(P+1)/2 parameters. " +
           "P is the number of outcomes. With few studies use CS; UN needs many more studies than parameters.",
  },

  "mv.method": {
    title: "Estimation method",
    body:  "REML (Restricted Maximum Likelihood) estimates the between-study covariance matrix Ψ " +
           "allowing for the uncertainty in the pooled effects, so it is less biased than ML. It is the default. " +
           "ML (Maximum Likelihood) estimates all parameters jointly; " +
           "with few studies it underestimates the variances, but it is needed to " +
           "compare models with different moderators (AIC, BIC, likelihood ratio test).",
  },

  "mv.slopes": {
    title: "Moderator slopes",
    body:  "How a moderator acts on the outcomes.\n\nSeparate (default): the moderator has its own slope for each " +
           "outcome. With P outcomes and q moderators there are P·q slopes, named outcome:moderator. In metafor: mods = " +
           "~ outcome + outcome:moderator - 1.\n\nCommon: the moderator has one slope for all outcomes, named after the " +
           "moderator. In metafor: mods = ~ outcome + moderator - 1. Use it if the moderator should act on all outcomes " +
           "alike, or if there are too few studies for separate slopes.",
  },

  "mv.forest": {
    title: "MV forest plot",
    body:  "One forest plot per outcome. Each study's effect estimate (square, sized by inverse-variance weight) " +
           "and CI are shown. The pooled multivariate estimate appears as a diamond below the separator. " +
           "Prediction interval (optional): expected range for a new study's true effect, " +
           "β̂ ± t · √(τ² + SE²), with β̂, SE and τ² of that outcome and k − P − 1 df (at least 1), for k studies and P outcomes. " +
           "Studies per page: limits rows displayed per plot; the pooled diamond always uses all studies regardless of page.",
  },

  "mv.rho": {
    title: "Within-study correlation ρ",
    body:  "Assumed correlation between outcomes measured within the same study. " +
           "The covariance of the sampling errors of two outcomes in a study is then ρ·√(v₁·v₂), " +
           "with v₁ and v₂ their variances (as vcalc() in metafor). " +
           "This value is rarely reported in primary studies and must be assumed. " +
           "ρ = 0 treats the outcomes of a study as independent. The default, 0.5, is only a starting point. " +
           "It affects the pooled estimates, their SEs, Ψ and I². " +
           "Try other values, for example 0 and 0.8, to see how much the results depend on it. " +
           "ρ must be between −0.999 and 0.999, and above −1/(m − 1) if a study has m different outcomes; otherwise there are no results. " +
           "It is not used if no study has two outcomes.",
  },

  // ------------------------------------------------------------------ //
  // Network meta-analysis                                                //
  // ------------------------------------------------------------------ //

  "net.measure": {
    title: "Measure (network)",
    body:  "What the treatments are compared with. The columns of the table follow it.\n\n" +
           "With one row for each arm of a study: events and n for the odds ratio, risk ratio and risk difference; mean, SD and n for the mean difference and " +
           "the standardized mean difference; events and person-time for the rate ratio. The hazard ratio needs reported effects, one row per comparison: see Data.\n\n" +
           "Write the name of a study the same way in all its rows, and the name of a treatment the same way in all studies. " +
           "What you typed in a column that the new measure lacks is kept, and comes back with a measure that has it.",
  },

  "net.data": {
    title: "Data (network)",
    body:  "What the studies report. Study arms: one row for each arm, with its numbers. Reported effects: one row for each comparison, with the effect of " +
           "treatment 1 against treatment 2 and its 95% CI or its SE. If a study reports the numbers of its arms, study arms are the better choice.\n\n" +
           "Type ratios (HR, OR, RR, IRR) and their CI as ratios. Their SE is that of the logarithm. If both a CI and an SE are typed, the SE is used, and the study is left " +
           "out if the two differ by more than 10%. The CI must be a 95% CI, whatever CI width is set for the results.\n\n" +
           "A study with three treatments needs all three comparisons, one with four needs six. Hazard ratios are always reported effects. " +
           "Each kind of data keeps its own rows when you change this menu.",
  },

  "net.method": {
    title: "τ² estimator (network)",
    body:  "How the variance between studies, τ², is estimated. All comparisons of the network share one τ². " +
           "REML is the default. DL (DerSimonian-Laird) and PM (Paule-Mandel) use " +
           "the Q statistic of the whole network instead of a likelihood.",
  },

  "net.ci": {
    title: "CI method (network)",
    body:  "How the confidence intervals and p-values of the comparisons are calculated. Normal (z) is the default. " +
           "The t-distribution gives wider intervals, and is the more careful choice if the network has few studies.",
  },

  "net.reference": {
    title: "Reference treatment",
    body:  "The treatment that the others are compared with, often placebo or usual care. Until you choose one, it is the first " +
           "treatment of the table. The results of each comparison stay the same, whichever you choose. But the funnel plot and its test use, unless you choose All comparisons there, " +
           "only the comparisons with this treatment: choose it before you look at them.",
  },

  "net.direction": {
    title: "Which values are better",
    body:  "Needed to rank the treatments. Choose Small values if a low value is good, for example with deaths or pain. Choose Large " +
           "values if a high value is good, for example with patients who recovered. There is no default: until you choose, the treatments " +
           "are not ranked. The comparisons do not depend on it.",
  },

  "net.summary": {
    title: "Network results",
    body:  "One model for all studies: each study compares some of the treatments, and one variance between studies, τ², is shared by all comparisons. " +
           "A design is the set of treatments that one study compares.\n\n" +
           "Q tests heterogeneity and inconsistency together: whether the studies differ by more than chance. I² is the share of the variation " +
           "of a typical study that comes from differences between studies.\n\n" +
           "The confidence intervals of τ² and I² come from the Q statistic (the Q-profile method). They are the same for every estimator of τ², " +
           "so an estimate can lie outside its interval.",
  },

  "net.estimates": {
    title: "Estimates against the reference",
    body:  "Each treatment compared with the reference treatment, from all the evidence, direct and indirect. Odds, risk, rate and hazard ratios are shown " +
           "as ratios, so 1 means no difference; for differences 0 means no difference.\n\n" +
           "The prediction interval is where the effect in a new study is expected to lie. It is wider than the confidence interval if the " +
           "studies differ from one another.",
  },

  "net.graph": {
    title: "Network graph",
    body:  "Which treatments have been compared, and by how much evidence. Each circle is a treatment, and its area shows how many participants received it " +
           "(for rate ratios and reported effects: how many studies have it). A line joins two treatments that at least one study compares, and its width shows how many studies do.\n\n" +
           "Two treatments without a line are only compared indirectly, through the others. The circles stand in the order of the table, clockwise from the top. " +
           "Point at a circle or a line for its numbers.",
  },

  "net.forest": {
    title: "Network forest plot",
    body:  "The network estimates of each treatment against the reference treatment, the same numbers as in the table above it. The circle and the solid line are the " +
           "estimate and its confidence interval; the dashed line is the prediction interval, where the effect in a new study is expected to lie.\n\n" +
           "Each row compares one treatment with the reference. Two treatments whose intervals overlap can still differ from each other: that comparison is in the league table.",
  },

  "net.league": {
    title: "League table",
    body:  "Every treatment compared with every other. Below the diagonal are the network estimates, from all the evidence: the column treatment " +
           "against the row treatment. Above the diagonal are the direct estimates, from the studies that compare the two, with the τ² of the " +
           "network: the row treatment against the column treatment.\n\n" +
           "So the two cells of a pair compare the same treatment with the same other one, and can be held side by side. The R package netmeta " +
           "arranges its league table in the same way.",
  },

  "net.ranking": {
    title: "P-scores",
    body:  "A P-score is the mean, over all other treatments, of the certainty that this one is better: near 1 if it is almost certainly better " +
           "than all others, near 0 if almost certainly worse. It needs to know whether small or large values are better.\n\n" +
           "It equals SUCRA, the surface under the cumulative ranking curve, and needs no simulation (Rücker & Schwarzer, 2015).\n\n" +
           "A P-score shows neither the size nor the certainty of a difference. A treatment can rank first although the differences are small and uncertain.",
  },

  "net.ranks": {
    title: "Rank probabilities",
    body:  "For each treatment, the probability of each rank in percent, from the best (rank 1) to the worst, given the estimates and their uncertainty " +
           "(Salanti et al., 2011). The numbers come from 100,000 simulated draws with a fixed seed, so a value can be about 0.3 points from the exact one before it is rounded.\n\n" +
           "A treatment with an imprecise estimate can have a high probability of being best and also of being worst. The ranks say nothing about the size " +
           "of the differences. The mean rank of a treatment carries the same information as its P-score.",
  },

  "net.rankogram": {
    title: "Rankogram",
    body:  "The rank probabilities as a plot: one panel for each treatment, in the order of the P-scores, with a bar for each rank from the best (rank 1, on the left) to the worst. " +
           "Every panel has the same axis, from 0 to 100% (Salanti et al., 2011).\n\n" +
           "One tall bar means that the rank of the treatment is clear; several bars of similar height mean that it is uncertain. Point at a bar, or go to it with the arrow keys, " +
           "to read its probability.",
  },

  "net.leaveOneOut": {
    title: "Leave-one-out (network)",
    body:  "The analysis without each study in turn, with the same settings: τ², I², the test of inconsistency, and the comparison whose estimate moves " +
           "the most, with its estimate from all studies and without this one.\n\n" +
           "Change in SEs is that move divided by the standard error with all studies. A large change is a reason to look at the study, not to leave it out. " +
           "With many studies, some noticeable changes are expected by chance.\n\n" +
           "Without a study, a treatment can be left in no study, or the network can fall into parts: the notes below the table say so.",
  },

  "net.contributions": {
    title: "Study contributions",
    body:  "How much each study counts for each network estimate: its share of the variance of the estimate, in percent (Riley et al., 2018). The shares for one comparison " +
           "add up to 100%. With two treatments they are the ordinary weights of a random-effects meta-analysis.\n\n" +
           "A study can count for a comparison that it does not include, through the indirect evidence. The shares depend on τ² and on the whole network. A large " +
           "share does not show that the study is of good quality.\n\n" +
           "The table has the comparisons with the reference treatment, and the CSV file every comparison. CINeMA and the function netcontrib() of netmeta give other " +
           "numbers: they follow the flow of evidence.",
  },

  "net.designs": {
    title: "Designs: heterogeneity and inconsistency",
    body:  "For each design, the set of treatments that one study compares: Q within it (heterogeneity between its studies), and the Q between designs that is left " +
           "when it is taken out. Both are calculated with τ² = 0.\n\n" +
           "If Q between designs falls much more than its df when a design is taken out, that design takes part in the inconsistency. A small p without a design means " +
           "inconsistency among the others. With many designs some large falls are expected by chance. A — in the last three columns has a note that says why.",
  },

  "net.tests": {
    title: "Heterogeneity and inconsistency",
    body:  "The Q statistic of the network is split into the part within designs (heterogeneity: studies of the same set of treatments differ) " +
           "and the part between designs (inconsistency: the designs disagree with each other). The last test allows for heterogeneity within designs. " +
           "A design is the set of treatments that one study compares.\n\n" +
           "Inconsistency can only be tested where the network has a loop of different designs. Without a loop, the missing test does not show " +
           "that the evidence is consistent.",
  },

  "net.split": {
    title: "Direct and indirect evidence",
    body:  "For each comparison with direct evidence: the direct estimate, from the studies that compare the two, the indirect estimate, from all " +
           "other evidence, and the difference between them with its test.\n\n" +
           "A small p-value says that the two disagree, so that the network estimate mixes evidence that does not fit together. With many comparisons " +
           "some small p-values are expected by chance. Without independent indirect evidence there is no test.",
  },

  "net.funnel": {
    title: "Comparison-adjusted funnel plot",
    body:  "Do small studies give other results than large ones? Each point is one comparison of two treatments in one study. Its effect is taken relative to the direct estimate " +
           "of that comparison, so that all comparisons can share one plot. Without small-study effects the points lie evenly on both sides of the middle line.\n\n" +
           "With the reference: only comparisons with the reference treatment, as the effect of the other one against it. All comparisons: also the others, as the effect of the treatment that " +
           "comes later in the table against the earlier one. The plot means something only if this direction does: a placebo or the old treatment as reference, or the treatments in order from the " +
           "oldest to the newest.\n\n" +
           "The test below the plot is Egger's regression. Asymmetry or a small p-value does not prove publication bias: small studies can differ for other reasons, and by chance.",
  },

  "net.studies": {
    title: "Study data (network)",
    body:  "The data of the studies that are used, as typed. Studies and rows that are left out are listed below the table, with the reason.\n\n" +
           "Study arms: one row for each arm, also with its effect against the first arm of its study and the confidence interval of that effect.\n\n" +
           "Reported effects: one row for each comparison, with the effect of the treatment named first against the second, and the CI or SE that was typed. The last column is the " +
           "confidence interval at the chosen CI width, calculated from the SE that the analysis uses: the typed one or, without one, that of the typed CI. " +
           "A star marks a study of three treatments or more in which an effect differs from the one that is used by more than 0.15 SE: check its values.",
  },

};
