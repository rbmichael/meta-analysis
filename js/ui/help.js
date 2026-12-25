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
    body:  "Import CSV: load study data from a comma- or tab-separated file. " +
           "Column headers are matched automatically to the fields required by the selected effect type " +
           "(e.g. m1, sd1, n1, m2, sd2, n2 for MD; a, b, c, d for OR). " +
           "A Study column with the study names is optional but recommended; a Group column assigns studies to subgroups, " +
           "a Cluster column to clusters. Every other named column becomes a moderator. " +
           "A preview panel shows how the columns were matched before you import. " +
           "Importing replaces the studies and moderators and removes the old results; the settings stay as they are. " +
           "It can be undone. UTF-8, UTF-16 and Windows-1252 files can be read. The preview says what is not imported and " +
           "why a file cannot be imported. " +
           "Export CSV: download the current data table as a CSV file. It holds only the data, in the columns of the present " +
           "effect type: to keep the settings, the type of each moderator and the values that a change of effect type has " +
           "set aside, save a session.",
  },

  "input.session": {
    title: "Save / Load Session",
    body:  "Save Session: serialises the full application state — data, effect type, " +
           "τ² estimator, CI method, moderators, scale moderators, interaction terms, " +
           "cumulative order, trim-and-fill toggles, Bayesian priors, selection-model settings, " +
           "the Multivariate table and settings, and RoB ratings — to a JSON file. " +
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
           "(Q_between) is reported. " +
           "Studies with a blank Group field are included in the overall pooled estimate " +
           "but excluded from subgroup-specific estimates. " +
           "In the forest plot, studies are sorted by group into labelled blocks " +
           "(first-seen group order; within-group order matches the table). " +
           "Group labels do not change the overall pooled estimate.",
  },

  "input.moderators": {
    title: "Moderators",
    body:  "Study-level covariates used in meta-regression and subgroup analysis. " +
           "Continuous moderators produce a bubble plot and a slope estimate (β) per unit increase. " +
           "Categorical moderators are dummy-coded automatically (first level = reference). " +
           "Multiple moderators may be added simultaneously. " +
           "Enter a column name, select Continuous or Categorical, then click + Add. " +
           "Values are entered in the moderator columns of the data table.",
  },

  "input.interactions": {
    title: "Interaction terms",
    body:  "An interaction term A×B tests whether the effect of A on the outcome differs across levels of B. " +
           "Select two existing moderators and click + Add. No new data column is needed — values are computed as the outer product of the parent moderator columns. " +
           "Continuous×continuous: one product column (x₁·x₂). " +
           "Continuous×categorical (k levels): k−1 product columns. " +
           "Categorical×categorical (j, k levels): (j−1)×(k−1) product columns. " +
           "Each interaction receives its own Wald test and LRT in the per-term table. " +
           "Caution: interaction tests have low power unless k is large; include main effects of both terms alongside any interaction.",
  },

  "input.scaleModerators": {
    title: "Scale moderators (log τ²)",
    body:  "Variables that predict between-study heterogeneity τ² in a location-scale model. " +
           "The scale model is log(τᵢ²) = Zᵢγ, so τᵢ² = exp(Zᵢγ) varies by study. " +
           "Scale moderators must reference column names already present in the data table. " +
           "Adding any scale moderator switches the analysis from standard meta-regression " +
           "to the location-scale model (ML estimation). " +
           "Implements metafor's rma.ls() (Viechtbauer & López-López, 2022).",
  },

  "input.rob": {
    title: "Risk-of-bias domains",
    body:  "User-defined assessment domains (e.g. Randomisation, Blinding, Attrition). " +
           "Each domain gets a Low / Some concerns / High / NI (no information) rating per study, " +
           "entered in the RoB grid that appears below the data table once domains are added. " +
           "Results are visualised as a per-study traffic light grid and a per-domain summary bar chart " +
           "in the Risk of Bias section of the Results pane.",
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
           "Instead of the pooled SD, the standardizer is sdi = √((sd₁² + sd₂²) / 2) " +
           "— the square root of the average group variance. " +
           "The same Hedges J correction is applied, and the delta-method variance " +
           "is vi = (sd₁²/n₁ + sd₂²/n₂) / sdi² + d² / (2·df). " +
           "Prefer SMDH over SMD when the intervention is expected to change the " +
           "outcome variance (e.g. a treatment that both shifts and narrows the " +
           "distribution), making the homoscedasticity assumption of the pooled SD " +
           "implausible. When sd₁ ≈ sd₂ the two estimators agree closely and the " +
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
    body:  "Raw mean difference for pre/post or matched-pairs designs. " +
           "Requires the pre-post correlation r to compute the correct within-person " +
           "variance. Using the independent-groups formula when data are paired " +
           "over-estimates the standard error.",
  },

  "effect.SMD_paired": {
    title: "Standardized Mean Change — pre-test SD (SMD paired / SMCR)",
    body:  "The pre-post mean difference standardised by the pre-measurement SD (sd_pre). " +
           "Equivalent to metafor's SMCR (Morris 2008). " +
           "Hedges g correction is applied: g = d·J, J = Γ(df/2)/(√(df/2)·Γ((df−1)/2)) (exact). " +
           "Variance: var(d) = 2(1−r)/n + d²/(2(n−1)); vi = J²·var(d). " +
           "Requires the pre-post correlation r; defaults to 0.5 if not provided. " +
           "Use this when studies report sd_pre but not sd_post.",
  },

  "effect.SMCC": {
    title: "Standardized Mean Change — change-score SD (SMCC)",
    body:  "The pre-post mean difference standardised by the SD of the change scores: " +
           "sd_change = √(sd_pre² + sd_post² − 2r·sd_pre·sd_post). " +
           "Hedges g correction is applied: g = d·J, J = Γ(df/2)/(√(df/2)·Γ((df−1)/2)) (exact). " +
           "Variance: var(d) = 2(1−r)/n + d²/(2(n−1)); vi = J²·var(d). " +
           "Requires both sd_pre and sd_post plus the pre-post correlation r. " +
           "If r is not provided it defaults to 0.5 with a soft warning. " +
           "Use this when studies report the change-score SD directly.",
  },

  "effect.OR": {
    title: "Odds Ratio (OR)",
    body:  "Ratio of the odds of an event in the treatment group to the odds in " +
           "the control group, computed from a 2×2 table (a, b, c, d). " +
           "Analysed on the log scale internally; back-transformed for display. " +
           "OR overestimates the relative risk when event rates are common (>10%).",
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
           "Cox proportional-hazards model. Requires the log HR and its 95% CI " +
           "directly (hr, ci_lo, ci_hi) — no 2×2 table. Analysed on the log scale.",
  },

  "effect.IRR": {
    title: "Incidence Rate Ratio (IRR)",
    body:  "Ratio of event counts per unit of person-time between two groups. " +
           "Requires event counts (x1, x2) and person-time denominators (t1, t2). " +
           "Analysed on the log scale. Assumes events follow a Poisson process.",
  },

  "effect.IRD": {
    title: "Incidence Rate Difference (IRD)",
    body:  "Absolute difference of two Poisson incidence rates: yi = x₁/t₁ − x₂/t₂; " +
           "vi = x₁/t₁² + x₂/t₂² (delta method). " +
           "Directly interpretable as an absolute risk reduction. " +
           "Results are on the events-per-person-time scale. " +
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
           "Requires an event count (x) and person-time denominator (t). " +
           "Use for single-arm studies or prevalence estimates expressed as rates. " +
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
           "same number of categories. Returns undefined (NaN) when one group has " +
           "zero probability of scoring strictly above or below the other (complete separation).",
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
           "The correction is most important for small n (< 30) and large |ρ|. " +
           "Matches metafor escalc('UCOR') to 6 decimal places. Requires n ≥ 4.",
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
           "Minimum sample size: n ≥ p + 3 (ensures the denominator is ≥ 2). " +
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
           "Minimum sample size: n ≥ p + 4 (ensures the variance denominator is ≥ 1). " +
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
           "Always larger in magnitude than r_pb (by factor ≈ 1.25 at a 50/50 split). " +
           "Inputs: r (point-biserial r_pb), n (total sample size), p (proportion in group 1 = n₁/n, 0 < p < 1). " +
           "Conversion: r_bis = √(p·(1−p)) / φ(z) · r_pb, where z = Φ⁻¹(1−p) and φ is the normal PDF. " +
           "For extreme splits (p < 0.1 or p > 0.9) the estimate can exceed ±1 and is unreliable. " +
           "Variance from metafor escalc('RBIS'). " +
           "Pooled on the raw scale — no back-transformation.",
  },

  "effect.R2": {
    title: "R² (R2)",
    body:  "Pools raw R² values (explained variance from a regression model) on the [0, 1] scale. " +
           "Variance uses the metafor 'LS' large-sample formula: vi = 4R²(1−R²)²/n. " +
           "Inputs: r2 (R² value, 0 ≤ r² ≤ 1) and n (total sample size). " +
           "The number of predictors does not enter the variance formula. " +
           "Pooled on the raw scale — pooled estimate is an R². " +
           "For heterogeneous sets consider ZR2 (Fisher z transformation of √R²).",
  },

  "effect.ZR2": {
    title: "Fisher-z R² (ZR2)",
    body:  "Applies the Fisher z-transformation to √R² before pooling, analogous to ZCOR for correlations. " +
           "Transformation: yi = atanh(√R²); variance: vi = 1/n (not 1/(n−3) as for ZCOR). " +
           "Back-transformation: R² = tanh(yi)². " +
           "Inputs: r2 (R² value, 0 ≤ r² ≤ 1) and n (total sample size). " +
           "Preferred over R2 when there is heterogeneity — variance-stabilises the scale and linearises effects. " +
           "Pooled estimate displayed as R² after back-transformation. A confidence limit below 0 is shown as 0.",
  },

  "effect.PHI": {
    title: "Phi Coefficient (PHI)",
    body:  "Pearson correlation for two binary variables, computed from a 2×2 table: " +
           "φ = (ad − bc) / √((a+b)(c+d)(a+c)(b+d)). " +
           "Ranges from −1 to +1; φ = 0 means no association. " +
           "Variance: vi = (1 − φ²)² / (N − 1), the same approximation used for raw Pearson r (COR). " +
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
           "Key properties: |ρ_tet| ≥ |φ| for the same table; with 50/50 marginals ρ_tet = sin(πφ/2), so φ = 0.6 goes with ρ_tet = 0.81. " +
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
    body:  "Proportion pooled after log transformation. Stabilises variance for " +
           "rare events but is undefined when p = 0. Back-transformed for display.",
  },

  "effect.PLO": {
    title: "Proportion — logit (PLO)",
    body:  "Proportion pooled on the logit (log-odds) scale: log[p/(1−p)]. " +
           "The most widely used transformation; back-transforms to a probability. " +
           "Undefined at p = 0 or p = 1 (continuity correction may be applied).",
  },

  "effect.PAS": {
    title: "Proportion — arcsine (PAS)",
    body:  "Proportion pooled after the arcsine square-root transformation: " +
           "arcsin(√p). Variance-stabilising across a wide range of p. " +
           "Recommended by some authors for sparse data, though the Freeman-Tukey " +
           "double arcsine (PFT) often performs better near the boundaries. " +
           "Results are transformed back with sin²(x). A confidence limit beyond the possible values is shown as 0 or 1.",
  },

  "effect.PFT": {
    title: "Proportion — Freeman-Tukey double arcsine (PFT)",
    body:  "Applies the Freeman-Tukey double arcsine transformation for better " +
           "variance stabilisation near 0 and 1 than the plain arcsine (PAS). " +
           "Particularly useful for very rare or very common events. " +
           "Results are transformed back with sin²(x). A confidence limit beyond the possible values is shown as 0 or 1.",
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
    body:  "Meta-analysis of Cronbach's α on the raw (untransformed) scale. " +
           "Inputs: α (observed reliability), k (number of items), n (sample size). " +
           "Variance: 2k(1−α)² / [(k−1)(n−2)] (Feldt, 1965). " +
           "Best for moderate α (0.6–0.9) and large n; variance stabilisation is incomplete near 0 or 1. " +
           "Consider ABT for a variance-stabilised alternative.",
  },

  "effect.ABT": {
    title: "Cronbach's α — log transform (ABT)",
    body:  "Meta-analysis of Cronbach's α using Bonett's (2002) log transformation: yi = −ln(1−α). " +
           "Inputs: α (observed reliability), k (number of items), n (sample size). " +
           "Variance: 2k / [(k−1)(n−2)]. " +
           "The pooled estimate is back-transformed to the α scale (1 − exp(−RE)) for display. " +
           "Generally preferred over ARAW for better variance stabilisation across the full range of α.",
  },

  "effect.AHW": {
    title: "Cronbach's α — cube-root transform (AHW)",
    body:  "Meta-analysis of Cronbach's α using Hakstian & Whalen's (1976) cube-root transformation: " +
           "yi = 1 − (1−α)^(1/3). " +
           "Inputs: α (observed reliability), k (number of items), n (sample size). " +
           "Variance: 18k(n−1)(1−α)^(2/3) / [(k−1)(9n−11)²]. " +
           "The pooled estimate is back-transformed to the α scale (1 − (1−RE)³) for display. " +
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
           "small and the normality assumption may not hold. " +
           "A good alternative to REML when model assumptions are uncertain.",
  },

  "tau.PMM": {
    title: "Paule-Mandel Median (PMM)",
    body:  "A median-unbiased variant of PM. Iterates the same RE-weighted Q(τ²) " +
           "statistic but targets the median of χ²(k−1) rather than its mean. " +
           "Typically gives a slightly larger τ² than PM. " +
           "Recommended when median-unbiasedness is desired over mean-unbiasedness.",
  },

  "tau.GENQM": {
    title: "Generalised Q Median (GENQM)",
    body:  "Median-unbiased generalisation of the DL estimator using fixed FE weights. " +
           "Finds τ² such that the observed FE Q-statistic equals the median of its " +
           "exact distribution under the RE model (weighted chi-square). " +
           "More accurate than PMM for datasets with highly variable within-study variances.",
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
           "Can produce negative estimates (clamped to 0). " +
           "Less efficient than REML for general use.",
  },

  "tau.HE": {
    title: "Hedges (HE)",
    body:  "One of the earliest moment estimators, derived from the expected value " +
           "of Q. Similar properties to DL but derived via a different route. " +
           "Rarely outperforms DL or REML and is included mainly for comparability.",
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
    body:  "A generalisation of the DL estimator that allows arbitrary study weights aᵢ. " +
           "With aᵢ = 1/vᵢ it reduces exactly to DL. " +
           "Useful when custom weighting schemes are required; otherwise DL or REML is preferred.",
  },

  "tau.SQGENQ": {
    title: "Square-root weight GENQ (SQGENQ)",
    body:  "A GENQ variant using aᵢ = √(1/vᵢ) instead of the usual inverse-variance weights. " +
           "Down-weights large, precise studies relative to DL, producing larger τ² estimates " +
           "in heterogeneous sets. Included for sensitivity analysis.",
  },

  "tau.DLIT": {
    title: "DL with iteration (DLIT)",
    body:  "Applies the generalised DL moment formula iteratively: after each estimate of τ², weights are " +
           "updated as 1/(vᵢ + τ²) and the formula is re-applied until convergence. " +
           "At convergence it solves the Paule-Mandel equation, so it equals PM.",
  },

  "tau.EBLUP": {
    title: "EBLUP (= REML)",
    body:  "In the univariate random-effects model, the Empirical Best Linear Unbiased Predictor " +
           "(EBLUP) of τ² is identical to REML (Harville 1977; Raudenbush 2009). " +
           "This option is provided for compatibility with metafor's naming convention.",
  },

  "tau.HSk": {
    title: "Hunter-Schmidt corrected (HSk)",
    body:  "The Hunter-Schmidt (HS) estimate with Q multiplied by k/(k−1) to correct the " +
           "downward bias in small samples. Reduces to HS as k → ∞. " +
           "Recommended over plain HS when k is small.",
  },

  "tau.MH": {
    title: "Mantel-Haenszel (MH)",
    body:  "Fixed-effects pooling using Mantel-Haenszel weights derived directly from raw 2×2 " +
           "cell counts (a, b, c, d). Available for OR, RR, and RD. " +
           "No between-study variance τ² is estimated; the result is a fixed-effect estimate only. " +
           "Unlike inverse-variance pooling, MH handles single-zero cells without a continuity " +
           "correction and is more robust to sparse data. " +
           "The Cochrane Handbook recommends MH as the default pooling method for binary outcomes. " +
           "Variance formulas: Robins et al. (1986) for OR; Greenland & Robins (1985) for RR " +
           "and RD (Sato et al. 1989 variance for RD).",
  },

  "tau.Peto": {
    title: "Peto OR",
    body:  "One-step fixed-effects log-OR estimator based on the sum of observed-minus-expected " +
           "cell counts, weighted by their hypergeometric variance. OR only. " +
           "No τ² is estimated. " +
           "Best suited when events are rare (<10% event rate) and arm sizes are balanced; " +
           "can be substantially biased when events are common (>20%) or arms are very " +
           "unbalanced (n₁/n₂ > 3) — in those cases prefer Mantel-Haenszel or an " +
           "inverse-variance random-effects model. " +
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
           "error of the weighted regression. Produces wider, better-calibrated " +
           "intervals when k is small. Recommended when using REML.",
  },

  "ci.t": {
    title: "t-distribution CI",
    body:  "Uses a t-distribution with k − 1 degrees of freedom for the critical " +
           "value without the Knapp-Hartung SE rescaling. An intermediate option " +
           "between Normal and full KH adjustment.",
  },

  "ci.PL": {
    title: "Profile Likelihood CI",
    body:  "Inverts the likelihood ratio test to find the set of μ values not rejected " +
           "at the 5% level: { μ : 2[L(μ̂,τ̂²) − L_p(μ)] ≤ 3.84 }, where L_p(μ) is " +
           "maximised over τ² for each fixed μ. Always uses ML internally regardless " +
           "of the selected τ² estimator. Produces asymmetric CIs that are better " +
           "calibrated than Wald CIs when k is small, at the cost of extra computation.",
  },

  "ci.width": {
    title: "CI Width (confidence level)",
    body:  "Sets the nominal coverage of all confidence intervals in the analysis: " +
           "90%, 95% (default), or 99%. The critical value z_{α/2} (or t_{α/2} for " +
           "Knapp-Hartung / t-distribution methods) is derived from the chosen level " +
           "and applied consistently to pooled estimates, prediction intervals, " +
           "leave-one-out estimates, subgroup CIs, meta-regression coefficients, " +
           "and Bayesian credible intervals. Wider levels (99%) reduce false positives " +
           "at the cost of wider intervals; narrower levels (90%) increase power but " +
           "raise the risk of excluding the true value. The chosen level is reflected " +
           "in all tables, forest plots, and exported reports.",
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
           "The 95% CI is obtained by applying the same transformation to the CI " +
           "endpoints of the RE pooled d.\n" +
           "Shown for standardised-mean-difference types only (SMD, SMDH, SMD_paired, " +
           "SMD1, SMCC). Verified against R pnorm(RE/sqrt(2)) to ≤ 0.001.",
  },

  "het.pred": {
    title: "Prediction interval",
    body:  "The prediction interval estimates the range within which the true " +
           "effect of a new, comparable study would fall with 95% probability. " +
           "Unlike the confidence interval (which quantifies uncertainty about " +
           "the pooled mean), the prediction interval also accounts for " +
           "between-study heterogeneity (τ²) and therefore widens as studies " +
           "differ more from one another.\n\n" +
           "Method: Higgins, Thompson & Spiegelhalter (2009, J R Stat Soc A " +
           "172:137-159), as in metafor. The critical value and standard error are those of " +
           "the chosen CI method: normal quantile for Wald; t with df = k − 1 for t and " +
           "Knapp-Hartung, the latter with the Knapp-Hartung standard error. " +
           "Requires k ≥ 3; shown as — otherwise.",
  },

  // ------------------------------------------------------------------ //
  // Publication bias                                                     //
  // ------------------------------------------------------------------ //

  "bias.egger": {
    title: "Egger's test",
    body:  "Regresses the standardised effect size on precision (1 / SE). " +
           "A significant non-zero intercept indicates funnel-plot asymmetry, " +
           "which may reflect publication bias. Has inflated Type I error for " +
           "ratio measures (OR, RR). Has low power below ~10 studies; the app accepts k ≥ 3 " +
           "but small-k results should be treated as exploratory.",
  },

  "bias.begg": {
    title: "Begg's test",
    body:  "Rank correlation (Kendall's τ) between standardised effect sizes and " +
           "their variances. More conservative than Egger's test (lower power) but " +
           "less sensitive to outliers. Also requires at least 10 studies.",
  },

  "bias.trimfill": {
    title: "Trim-and-Fill",
    body:  "Iteratively removes ('trims') asymmetric outlier studies, estimates the " +
           "true effect centre, then imputes ('fills') the mirror-image missing studies. " +
           "Produces an adjusted pooled estimate. Three estimators for the number of " +
           "missing studies (k₀): " +
           "L0 (rank sum — default, most widely used); " +
           "R0 (run test — based on the largest gap in the rank ordering, conservative); " +
           "Q0 (chi-square approximation — can give larger k₀ than L0). " +
           "All three use the same iteration structure; they only differ in how k₀ is " +
           "derived from the signed ranks. " +
           "Assumes asymmetry is caused solely by publication bias; may over-correct " +
           "when asymmetry has other causes (heterogeneous populations, outliers, or " +
           "between-study design differences).",
  },

  "bias.hc": {
    title: "Henmi-Copas Bias-Robust CI",
    body:  "Henmi & Copas (2010). A confidence interval for the overall effect that is " +
           "robust to potential publication bias. Always uses DL τ² and fixed-effect " +
           "weights (wᵢ = 1/vᵢ); the point estimate is the FE weighted mean. " +
           "The CI half-width is u₀ × SE where u₀ = SDR × t₀, and t₀ is solved " +
           "by numerical integration over the conditional distribution of Q given R. " +
           "Wider than the standard RE CI when small-study effects are present; " +
           "similar when the funnel is symmetric. Use as a sensitivity analysis: if " +
           "the HC CI excludes zero and the RE CI also excludes zero, the result is " +
           "robust to publication bias. Matched against metafor::hc() to ≤ 0.005.",
  },

  "bias.tes": {
    title: "Test of Excess Significance (TES)",
    body:  "Ioannidis & Trikalinos (2007). Tests whether the observed number of " +
           "statistically significant studies (O) exceeds the number expected (E) " +
           "from their power.\n" +
           "Power is averaged over the estimated distribution of true effects, N(μ̂_FE, τ²), " +
           "so ordinary heterogeneity is rarely mistaken for bias. E = Σ powerᵢ. " +
           "p is exact and one-sided; p < 0.10 suggests selective reporting or p-hacking. " +
           "A larger p does not rule out bias: power is low with few studies, and bias " +
           "also inflates μ̂ and τ². " +
           "Same as metafor::tes() with theta = fixed-effect estimate, the model's τ² (with a GLMM, that of inverse-variance pooling with ML) and test=\"exact\".",
  },

  "bias.waap": {
    title: "WAAP-WLS",
    body:  "Stanley, Doucouliagos & Ioannidis (2017). Weighted Average of Adequately Powered studies.\n" +
           "Step 1: compute the fixed-effect (WLS) estimate θ̂_WLS using all studies.\n" +
           "Step 2: keep only studies with power ≥ 80% to detect |θ̂_WLS|: " +
           "powerᵢ = Φ(|θ̂_WLS|/SEᵢ − 1.96) + Φ(−1.96 − |θ̂_WLS|/SEᵢ).\n" +
           "Step 3: re-run WLS on the adequate subset (all studies if fewer than two qualify). " +
           "WLS is unrestricted: its SE grows with the spread of the effects, and the CI uses a t-distribution.\n" +
           "Interpretation: if WAAP ≈ 0 while RE is large, high-power studies support a " +
           "weaker effect — a sign of publication bias inflating the pooled estimate.",
  },

  "bias.fsn": {
    title: "Fail-Safe N",
    body:  "Two fail-safe N statistics are reported. " +
           "Rosenthal's FSN: number of unpublished null-result studies needed to reduce the pooled " +
           "p-value below significance (Rosenthal, 1979). Rule of thumb: FSN > 5k + 10 suggests robustness. " +
           "Orwin's FSN: number of studies needed to bring the pooled effect below a trivial threshold " +
           "(Orwin, 1983). Set 'Orwin trivial threshold' to the smallest effect considered meaningful " +
           "(default 0.1 on the analysis scale). " +
           "The threshold must be 0.001 or more; it can be typed with a decimal point or a decimal comma (1,000 is not accepted, as it could mean a thousand). " +
           "'Direction' sets the sign of Rosenthal's sum of z-values; it does not change either number, because the sum is squared and Orwin uses the size of the effect. " +
           "Both statistics are widely criticised as too lenient; selection models and trim-and-fill are preferred.",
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
           "it computes E_i = (a+b)(a+c)/N (expected events) and " +
           "V_i = (a+b)(c+d)(a+c)(b+d) / (N²(N−1)) (hypergeometric variance), then " +
           "regresses z_i = (a − E_i)/√V_i on √V_i using OLS. " +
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
           "Uses the effective sample size ESS_i = 4(a+c)(b+d)/N (twice the harmonic mean of diseased " +
           "and non-diseased group sizes) as the precision surrogate. " +
           "Regresses log(DOR_i) on 1/√ESS_i using weighted regression with weights ESS_i; " +
           "a significant slope indicates asymmetry. " +
           "Requires raw 2×2 counts. If any study has a zero cell, 0.5 is added to all cells of all studies " +
           "to calculate the DOR, as in the paper. " +
           "Designed specifically for diagnostic ORs — not appropriate for therapeutic OR/RR studies.",
  },

  "bias.rueckertau2": {
    title: "Rücker's Test with τ² (AS-Thompson)",
    body:  "Rücker's arcsine test with an extra term, τ², for effects that vary between studies " +
           "(Rücker et al. 2008, Stat Med 27:746–763). " +
           "Regresses the arcsine risk difference y_i on se_i with weights 1/(se_i² + τ²) and tests the slope, " +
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
           "y_i = asin(√p1) − asin(√p2) with se_i = √(1/(4n1) + 1/(4n2)), " +
           "then regresses the standardised statistic z_i = y_i/se_i on precision 1/se_i using OLS. " +
           "Because the arcsine risk difference and its SE depend on different aspects of the data " +
           "than the log-OR, this test has better-controlled Type I error than Egger for binary outcomes. " +
           "Studies with zero group sizes (n1 = 0 or n2 = 0) are skipped; " +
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
           "MLE mode estimates ω jointly with μ and τ² (requires k ≥ 8); " +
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
           "The selection-corrected μ̂ and τ² are obtained by MLE jointly with δ. " +
           "The likelihood ratio test (H₀: δ = 0) tests for selective reporting. " +
           "Requires k ≥ 4. Matches metafor selmodel(type='halfnorm').",
  },

  "sel.power": {
    title: "Power selection model",
    body:  "A continuous selection model where the probability of observing a study " +
           "with p-value p is proportional to w(p; δ) = (1 − p)^δ. " +
           "δ = 0 gives uniform selection (reduces exactly to the RE model); " +
           "δ > 0 gives more weight to studies with smaller p-values. " +
           "The selection-corrected μ̂ and τ² are obtained by MLE jointly with δ. " +
           "The likelihood ratio test (H₀: δ = 0) tests for selective reporting. " +
           "Requires k ≥ 4. Matches metafor selmodel(type='power').",
  },

  "sel.beta": {
    title: "Beta selection model",
    body:  "A continuous selection model using an unnormalised beta density as the weight: " +
           "w(p; a, b) = p^(a−1) · (1−p)^(b−1), a > 0, b > 0. " +
           "When a = b = 1 the weight is uniform (reduces exactly to the RE model). " +
           "When a = 1 and b > 1 the model resembles power selection (small p preferred). " +
           "The two-parameter shape allows flexible asymmetric selection patterns. " +
           "The selection-corrected μ̂ and τ² are obtained by MLE jointly with a and b. " +
           "The likelihood ratio test (H₀: a = b = 1) uses df = 2. " +
           "Requires k ≥ 4. Matches metafor selmodel(type='beta').",
  },

  "sel.negexp": {
    title: "Negative exponential selection model",
    body:  "A continuous selection model where the probability of observing a study " +
           "with p-value p is proportional to w(p; δ) = exp(−δ · p). " +
           "δ = 0 gives uniform selection (reduces exactly to the RE model); " +
           "δ > 0 gives more weight to studies with smaller p-values. " +
           "The selection-corrected μ̂ and τ² are obtained by MLE jointly with δ. " +
           "The likelihood ratio test (H₀: δ = 0) tests for selective reporting. " +
           "Requires k ≥ 4. Matches metafor selmodel(type='negexp').",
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
    body:  "Normal probability plot of internally standardised residuals " +
           "zᵢ = (yᵢ − μ̂_RE) / √((vᵢ + τ²)(1 − hᵢ)) from the random-effects model, with hᵢ the study's share of the weights. " +
           "If the normality assumption holds, points should fall close to the " +
           "reference line (fitted through the first and third quartiles, matching " +
           "R's qqline convention). Points with |z| > 2 (orange; hollow in the B&W style) " +
           "are potential outliers. Substantial departure from the line — especially " +
           "heavy tails — suggests the normal random-effects assumption may be violated.",
  },

  "diag.labbe": {
    title: "L'Abbé plot",
    body:  "Scatter plot for binary outcomes (OR, RR, RD). Each study is plotted as a " +
           "bubble (radius ∝ √N) with the control event rate on the x-axis and the " +
           "treatment event rate on the y-axis. The dashed diagonal y = x marks the line " +
           "of no effect. The solid curve shows the pooled random-effects estimate — an " +
           "OR curve, an RR line (y = RR·x), or an RD shift (y = x + RD). Deviation from " +
           "the diagonal indicates a treatment effect; curvature of the cloud away from a " +
           "straight line indicates a treatment × baseline-risk interaction. " +
           "Introduced by L'Abbé, Detsky, & O'Rourke (1987).",
  },

  "diag.gosh": {
    title: "GOSH plot",
    body:  "Graphical Display of Study Heterogeneity (Olkin et al. 2012). " +
           "Plots the fixed-effects pooled estimate and I² (or Q, or n) for every " +
           "non-empty subset of the k studies. Fan-shaped or bimodal clusters reveal " +
           "influential studies invisible to leave-one-out analysis. " +
           "Enumerated exactly for k ≤ 15; random-sampled for k ≤ 30 (default 50 000 subsets). " +
           "Click Compute to run; large k may take a few seconds.",
  },

  "diag.profileLik": {
    title: "Profile likelihood for τ²",
    body:  "Shows the profile log-likelihood curve for τ² (ML or REML). " +
           "The 95% CI is the range where the curve exceeds the −1.921 threshold " +
           "(likelihood-ratio inversion). " +
           "This CI differs from the Q-profile CI in the summary table, which is " +
           "moment-based and uses Cochran's Q rather than the full likelihood. " +
           "The x-axis can be toggled between τ² (variance) and τ (SD). " +
           "Only available for ML and REML estimators.",
  },

  "diag.metaregression": {
    title: "Meta-regression",
    body:  "Regresses study effect sizes on one or more study-level moderators " +
           "(continuous or categorical) using weighted least squares with RE weights. " +
           "Reports β coefficients with SEs, z/t statistics, p-values, and 95% CIs; " +
           "Q_M (omnibus moderator test); Q_E (residual heterogeneity); " +
           "R² (proportion of variance explained). " +
           "Bubble plots are generated per continuous moderator. " +
           "With a GLMM selected, the regression is instead a GLMM of the numbers of events, fitted by " +
           "maximum likelihood, without standardized residuals, cluster-robust SE or permutation test. " +
           "Rule of thumb: ≥ 10 studies per predictor for adequate power.",
  },

  "diag.locationscale": {
    title: "Location-scale model",
    body:  "Fits separate moderator models for the mean effect (location: E[yᵢ] = Xᵢβ) " +
           "and between-study heterogeneity (scale: log τᵢ² = Zᵢγ). " +
           "Each study gets its own τ̂²ᵢ = exp(Zᵢγ̂) > 0. " +
           "Estimated by ML via profile likelihood (BFGS); SEs for γ from the numerical Hessian. " +
           "QM (location): Wald test for location moderators. " +
           "QM (scale): Wald test for scale moderators. " +
           "LR test: likelihood ratio test comparing the full scale model vs intercept-only scale. " +
           "If a wider search finds a solution that fits clearly better, a warning says so. " +
           "With the t and Knapp-Hartung CI methods, t and F tests replace z and χ². " +
           "Equivalent to metafor rma(..., scale = ~ ..., method = 'ML') (Viechtbauer & López-López, 2022).",
  },

  "mreg.lrt": {
    title: "Likelihood Ratio Test (LRT) — meta-regression",
    body:  "LRT = 2·(LL_ML_full − LL_ML_reduced) ~ χ²(df), where the reduced model " +
           "omits that moderator's columns. With a τ² estimator, it always uses ML estimation " +
           "internally, whichever estimator is selected — REML log-likelihoods " +
           "cannot be compared across models with different fixed-effect structures. " +
           "With a GLMM, both models are GLMMs on the same studies, and — means that the " +
           "reduced model has no estimate. " +
           "LRT and Wald QM test the same hypothesis and are asymptotically equivalent; " +
           "LRT is generally preferred in small samples because Wald tests can be " +
           "anti-conservative when the number of studies k is small. " +
           "df = number of columns contributed by the moderator (1 for a continuous " +
           "predictor; levels − 1 for a categorical predictor).",
  },

  "perm.run": {
    title: "Permutation test",
    body:  "Non-parametric test of the omnibus moderator effect (QM). " +
           "Shuffles the moderator values across studies, estimates τ² again, " +
           "refits the regression, and records the resulting QM statistic. " +
           "Repeating this nPerm times builds a null distribution; the permutation p-value is " +
           "share of the nPerm statistics, including the observed one, that are at least the observed QM. " +
           "As in metafor's permutest(), the statistic follows the CI method: F for t and Knapp-Hartung, otherwise χ². " +
           "Useful when k is small (< 20) and parametric χ² or F approximations are unreliable. " +
           "A fixed random seed (12345) is used so results are fully reproducible across runs " +
           "for the same data and nPerm setting.",
  },

  "perm.iter": {
    title: "Number of permutations",
    body:  "Number of random label permutations used to build the null QM distribution. " +
           "More permutations give a more precise p-value: with nPerm = 999 the Monte Carlo " +
           "standard error of a p = 0.05 result is ≈ 0.007; with nPerm = 4999 it is ≈ 0.003. " +
           "The minimum achievable p-value is 1/(nPerm + 1).",
  },

  "mreg.contrasts": {
    title: "Custom contrasts",
    body:  "Tests a linear combination L·β = 0, where L is a weight vector you supply " +
           "and β is the full vector of regression coefficients. " +
           "SE = √(L′VL) where V is the variance–covariance matrix of β̂. " +
           "Typical use: set weight +1 for one categorical level and −1 for another " +
           "to test whether they differ (rather than each vs. the reference category).",
  },

  "reg.aic": {
    title: "AIC / BIC (meta-regression)",
    body:  "AIC (Akaike Information Criterion) and BIC (Bayesian Information Criterion) " +
           "measure model fit penalised for complexity: AIC = −2·LL + 2·npar; " +
           "BIC = −2·LL + npar·log(n). " +
           "For meta-regression, npar = p + 1 (p fixed-effect coefficients + τ²). " +
           "For ML, n = k (number of studies); " +
           "for REML, n = k − p (error contrasts — the REML likelihood is defined " +
           "over the k − p residual degrees of freedom after projecting out X). " +
           "Lower AIC/BIC = better fit. Differences > 2 are considered meaningful; " +
           "differences > 10 are decisive. " +
           "REML AIC/BIC can only be compared across models with identical predictors; " +
           "ML AIC/BIC can compare models with different numbers of predictors. " +
           "LL is the method-appropriate log-likelihood at the fitted parameters. " +
           "With a GLMM, LL is that of the numbers of events and n = k: compare AIC and BIC only " +
           "between GLMM regressions on the same studies.",
  },

  "reg.mcc": {
    title: "Multiple comparison correction (regression)",
    body:  "When a meta-regression includes m moderators, conducting m tests " +
           "inflates the family-wise error rate. MCC adjusts the per-moderator " +
           "omnibus QM p-values (one per moderator) to control this inflation. " +
           "Bonferroni: p_adj = min(1, m · p) — simple, conservative, assumes independence. " +
           "Holm: step-down procedure that sorts p-values and applies decreasing multipliers; " +
           "always at least as powerful as Bonferroni. " +
           "Adjusted p-values appear in the per-moderator tests table alongside raw values. " +
           "With a single moderator (m = 1), all methods give the same result.",
  },

  "diag.subgroup": {
    title: "Subgroup analysis",
    body:  "Fits a separate RE model within each study group (defined by the Group column). " +
           "Reports the pooled estimate, τ², I², and 95% CI for each group. " +
           "Q_between tests whether the mean effect differs across groups " +
           "(χ² with G − 1 df, where G is the number of groups). " +
           "Subgroup analyses should be pre-registered to control Type I error.",
  },

  "diag.covratio": {
    title: "Covariance ratio",
    body:  "Ratio of the determinant of the variance-covariance matrix of the pooled estimate " +
           "with study i removed vs. the full dataset. For an intercept-only model: " +
           "covRatio_i = W_full / W_loo,i, where W = Σ 1/(v_j + τ²). " +
           "Values < 1 mean that the pooled estimate is more precise without the study, " +
           "usually because the study adds heterogeneity; values > 1 mean that it is less precise without it. " +
           "Flagged if outside 1 ± 1/k: Lo-CovRatio below, Hi-CovRatio above. " +
           "Equal to metafor's influence(), which does not flag it.",
  },

  "diag.dffits": {
    title: "DFFITS",
    body:  "Standardised change in the pooled RE estimate when study i is removed: " +
           "DFFITS_i = (μ̂_full − μ̂_loo) / √(h_i · (τ²(loo) + v_i)). " +
           "The denominator is the leave-one-out SE of the fitted value, incorporating leverage. " +
           "Flag threshold: |DFFITS| > 3·√(1/(k−1)). " +
           "Complements DFBETA (divides by the SE of the pooled estimate at the leave-one-out τ²) and Cook's D (uses full-model variance). " +
           "Equal to metafor's influence().",
  },

  "diag.influence": {
    title: "Influence diagnostics",
    body:  "Per-study diagnostics computed by leave-one-out re-analysis: " +
           "standardised residual (|r| > 2 flags outliers), " +
           "DFBETA (|DFBETA| > 1 flags disproportionate influence on the pooled estimate), " +
           "DFFITS (standardised change in fitted value; |DFFITS| > 3·√(1/(k−1)) flags influence), " +
           "covariance ratio (W_full/W_loo; > 1+1/k flags low precision contribution), " +
           "hat value (leverage, h > 2/k), " +
           "Cook's distance (D > 4/k), and Δτ² (change in heterogeneity on removal). " +
           "The influence plot shows hat value vs. Cook's distance as a scatter plot. " +
           "Viechtbauer & Cheung (2010).",
  },

  // Cluster-robust SE                                                   //
  "cluster.id": {
    title: "Cluster ID",
    body:  "An optional study identifier used to form clusters of dependent effect sizes. " +
           "Studies sharing the same non-blank Cluster ID are assumed correlated — " +
           "for example, multiple outcomes or subgroups from the same primary study, " +
           "or multiple papers from the same cohort. " +
           "The Cluster ID does not affect the point estimate; it corrects the standard error " +
           "using the sandwich (cluster-robust) variance estimator. " +
           "Leave blank for independent studies. " +
           "At least 2 clusters are required; 10 or more is recommended for reliable inference.",
  },

  "cluster.robust": {
    title: "Cluster-robust SE",
    body:  "The cluster-robust (sandwich) standard error accounts for dependence among effect sizes " +
           "that share a Cluster ID. It replaces the model-based SE without changing the point estimate. " +
           "The small-sample correction C / (C − p) is applied, and a t-distribution with " +
           "C − p degrees of freedom is used for the confidence interval and p-value, " +
           "as in metafor's robust(). " +
           "When every row has a distinct cluster ID the result is the HC1 " +
           "heteroscedasticity-robust SE. " +
           "Not available for M-H/Peto methods or for the pooled result of a GLMM. " +
           "Based on Hedges, Tipton & Johnson (2010).",
  },

  // RVE                                                                  //
  "rve.model": {
    title: "RVE (Robust Variance Estimation)",
    body:  "The RVE pooled estimator (Hedges, Tipton & Johnson 2010) accounts for " +
           "dependent effect sizes. Two weighting modes are available:\n\n" +
           "CORR (default): constructs a working covariance matrix for each cluster — " +
           "diagonal entries equal the sampling variance vⱼ; off-diagonal entries equal " +
           "ρ·√(vⱼ·vₖ), where ρ is the assumed within-cluster correlation (default 0.80). " +
           "Sherman-Morrison inversion gives the WLS estimate without explicit matrix ops. " +
           "The sandwich (CR1) SE is valid regardless of whether ρ is correct: " +
           "SE² = m/(m−p) · Σg²ᵢ / (ΣAᵢ)².\n\n" +
           "HIER MoM (robumeta model): estimates ω² (between-cluster) and τ² (within-cluster) " +
           "via method-of-moments in two steps — (1) initial 1/vⱼ WLS gives residuals used to " +
           "compute ω² and τ²; (2) updated weights 1/(vⱼ + τ² + ω²) give the final estimate. " +
           "ρ is not used. Sandwich SE scale: m/(m−p). " +
           "Equivalent to robu(..., modelweights='HIER', small=FALSE) in R.\n\n" +
           "Both modes: df = m − p (m = clusters, p = coefficients with the intercept). " +
           "Unlike the cluster-robust SE in the summary line above (which post-hoc adjusts a RE " +
           "estimate), RVE uses a separate WLS estimator. " +
           "Choose mode in the RVE settings row; re-run fires automatically.",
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
           "Both variance components are estimated simultaneously by REML via BFGS optimisation " +
           "in log-τ² space. " +
           "The pooled estimate μ is concentrated out analytically using the generalised " +
           "weighted mean. " +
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
           "Both components are non-negative; REML estimation may return values very " +
           "close to zero (boundary solution) when the data do not support that level of " +
           "heterogeneity.",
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
           "within clusters. " +
           "Both values are on the percentage scale [0, 100].",
  },

  // Keyboard shortcuts                                                  //
  "keyboard.shortcuts": {
    title: "Keyboard shortcuts",
    body:  "Ctrl+Enter (Cmd+Enter on Mac) — run analysis and switch to Results.\n" +
           "Ctrl+Shift+C (Cmd+Shift+C) — clear the table that is shown (can be undone).\n" +
           "Alt+↑ / Alt+↓ — move the focused row up or down.\n" +
           "Escape — close what is on top: this help, a settings panel or the import preview.\n" +
           "← / → arrow keys — navigate forest plot pages (when Results tab is active " +
           "and focus is not in a text field).",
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
           "study's true effect is expected to fall with 95% probability.",
  },

  "plot.funnel": {
    title: "Funnel plot",
    body:  "Effect estimates plotted against their standard errors. Without bias, " +
           "estimates scatter symmetrically inside an inverted funnel centred on the " +
           "pooled estimate. Asymmetry is a sign of small-study effects or publication bias. " +
           "Toggle to contour-enhanced mode to overlay significance-region shading " +
           "(α = .10, .05, .01).",
  },

  "bayes.tau": {
    title: "Posterior of τ",
    body:  "Marginal posterior density of the between-study SD τ. " +
           "Computed by numerical integration over τ: " +
           "each value has a weight proportional to the marginal likelihood × HalfNormal(σ(τ)) prior. " +
           "The 95% credible interval is shaded. A spike near zero indicates " +
           "the data are consistent with little heterogeneity.",
  },

  "plot.cumulative": {
    title: "Cumulative meta-analysis",
    body:  "Re-runs the analysis after each study is added in the chosen order. " +
           "The cumulative forest plot tracks how the pooled estimate and CI evolved. " +
           "The cumulative funnel plot (slider-controlled) shows the funnel shape " +
           "at each step — useful for spotting when the evidence base converged.",
  },

  "plot.orchard": {
    title: "Orchard plot",
    body:  "Beeswarm-style display of study estimates, sized by precision (1/SE). " +
           "The diamond and dark band show the pooled estimate and CI, the pale band the prediction interval. " +
           "With groups, each group has its own estimate and CI, from the subgroup analysis. " +
           "Studies are jittered vertically to avoid overlap. Gives a richer " +
           "visual sense of the effect-size distribution than a standard forest plot.",
  },

  "plot.caterpillar": {
    title: "Caterpillar plot",
    body:  "Studies sorted by effect size with 95% CIs as horizontal lines. " +
           "Useful for spotting extreme studies and checking approximate normality " +
           "of effects — a key assumption of the random-effects model. " +
           "The solid vertical line is the pooled estimate. A dashed line marks no effect, unless the effect is that of one " +
           "group, such as a proportion or a mean, or no effect is far from all studies. " +
           "Colours show the groups, if there are any (line styles and markers in the B&W style).",
  },

  "plot.rob": {
    title: "Risk-of-bias plots",
    body:  "Traffic light plot: study × domain grid with a colour and a sign for each rating " +
           "(+ Low, − Some concerns, × High, ? No information; a dash where nothing was entered). " +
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
           "With diffuse priors (σ(μ) = 2, σ(τ) = 1) the posterior mean should approach the frequentist RE estimate. " +
           "The current prior setting (from the Bayesian priors inputs above) is highlighted in bold. " +
           "Runs automatically alongside the main Bayesian analysis. " +
           "The grid values {0.5, 1, 2} × {0.25, 0.5, 1} are deliberately fixed to span a wide range " +
           "of prior informativeness; they cannot be changed in the UI.",
  },

  "bayes.model": {
    title: "Bayesian meta-analysis",
    body:  "Fits a conjugate normal-normal random-effects model using an " +
           "numerical integration over τ, in a range adapted to the data. " +
           "Prior on μ: N(μ₀, σ(μ)²); prior on τ: HalfNormal(σ(τ)). " +
           "Because the prior on μ is conjugate given τ, the marginal " +
           "posterior of μ is an analytic mixture of normals — no MCMC required. " +
           "Outputs: posterior mean and 95% credible interval for μ and τ; " +
           "Bayes Factor BF₁₀ (ratio of marginal likelihoods, H₁: μ≠0 vs H₀: μ=0) " +
           "with Jeffreys-scale interpretation; posterior density plots. " +
           "Defaults: μ₀ = 0, σ(μ) = 1, σ(τ) = 0.5. All three are adjustable in the " +
           "Advanced settings; σ(μ) and σ(τ) must be 0.01 or more. A prior that cannot be used gives no Bayesian results, " +
           "and the panel and the reports say why. " +
           "With diffuse priors (σ(μ), σ(τ) large) the posterior mean of μ " +
           "approaches the REML random-effects estimate.",
  },

  // ------------------------------------------------------------------ //
  // Multivariate meta-analysis                                           //
  // ------------------------------------------------------------------ //

  "mv.model": {
    title: "Multivariate Meta-Analysis",
    body:  "Models multiple correlated outcomes from the same studies jointly. " +
           "The marginal covariance Ω = V + ZΨZʹ decomposes into a known within-study " +
           "block V (estimated via the assumed within-study correlation ρ) and an " +
           "unknown between-study covariance Ψ estimated by REML or ML. " +
           "Pooled effects (one per outcome) are obtained by generalised least squares. " +
           "Continuous moderators may be included with common or separate slopes across outcomes. " +
           "Switch to this mode using the Standard / Multivariate toggle above the data table.",
  },

  "mv.ci": {
    title: "CI method (multivariate)",
    body:  "Controls how confidence intervals and p-values are computed for the pooled effects β.\n\n" +
           "Normal (z) (default): Wald z-based intervals — β̂ ± z_{α/2} · SE. " +
           "Appropriate when the number of study-outcome observations is large relative to the number of parameters.\n\n" +
           "t-distribution: uses a t critical value with df = n − q residual degrees of freedom, " +
           "where n is the total number of effect-size observations and q is the number of fixed-effect parameters. " +
           "Matches metafor rma.mv(test=\"t\"). " +
           "Recommended when k is small or when moderators are included, as z-based CIs are then anticonservative. " +
           "The omnibus test switches from χ²(q) to F(q, df) under this option.",
  },

  "mv.struct": {
    title: "Ψ structure",
    body:  "Determines how many parameters describe the between-study covariance matrix Ψ. " +
           "CS (Compound Symmetric): all outcomes share one variance τ² and one correlation ρ — 2 parameters, most parsimonious. " +
           "Diag (Diagonal): separate τ²ⱼ per outcome, zero between-study correlation — P parameters. " +
           "UN (Unstructured): freely estimated P×P Cholesky Ψ — P(P+1)/2 parameters; requires many studies. " +
           "Prefer CS when k is small relative to P; UN is appropriate only when k ≫ P.",
  },

  "mv.method": {
    title: "Estimation method",
    body:  "REML (Restricted Maximum Likelihood) estimates the between-study covariance matrix Ψ " +
           "from the residual likelihood after profiling out the fixed effects — less biased than ML " +
           "for variance components and the default choice. " +
           "ML (Maximum Likelihood) estimates all parameters jointly; " +
           "it underestimates variance components in small samples but is required when " +
           "comparing models with different fixed-effect structures via likelihood-ratio tests.",
  },

  "mv.slopes": {
    title: "Moderator slopes",
    body:  "Controls how moderator effects are parameterised when at least one moderator is present.\n\n" +
           "Separate (default): each outcome gets its own slope per moderator. " +
           "With P outcomes and q moderators, the design matrix has P + P·q columns " +
           "and β contains P intercepts followed by P·q slopes (one per outcome–moderator pair). " +
           "Coefficient names take the form 'outcome:moderator'. " +
           "Equivalent to mods = ~outcome*moderator - 1 in metafor.\n\n" +
           "Common: all outcomes share a single slope per moderator. " +
           "The design matrix has P + q columns; β contains P intercepts then q shared slopes. " +
           "Coefficient names are the plain moderator names. " +
           "Equivalent to mods = ~outcome + moderator - 1 in metafor. " +
           "Use when theory predicts the same moderator relationship across outcomes and " +
           "sample size is too small to support outcome-specific estimates.",
  },

  "mv.forest": {
    title: "MV forest plot",
    body:  "One forest plot per outcome. Each study's effect estimate (square, sized by inverse-variance weight) " +
           "and 95% CI whisker are shown. The pooled multivariate estimate appears as a diamond below the separator. " +
           "Prediction interval (optional): expected range for a new study's true effect, " +
           "computed as β̂_p ± t_{k−P−1} · √(τ̂²_p + SE²_p). " +
           "Studies per page: limits rows displayed per plot; the pooled diamond always uses all studies regardless of page.",
  },

  "mv.rho": {
    title: "Within-study correlation ρ",
    body:  "Assumed correlation between outcomes measured within the same study. " +
           "Used by vcalc to impute the within-study covariance matrix V: " +
           "Cov(yⱼ, yₖ) = ρ · √vⱼ · √vₖ for j ≠ k within the same study. " +
           "This value is rarely reported in primary studies and must be assumed. " +
           "ρ = 0 treats outcomes as independent within studies (conservative); " +
           "ρ = 0.5 is the app default and is commonly used in practice. " +
           "It affects the pooled estimates, their SEs, Ψ and I². " +
           "Sensitivity to this assumption can be checked by re-running with ρ = 0 and ρ = 0.8. " +
           "ρ must be between −0.999 and 0.999, and above −1/(m − 1) if a study has m different outcomes; otherwise there are no results. " +
           "It is not used if no study has two outcomes.",
  },

};
