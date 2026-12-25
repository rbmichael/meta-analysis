// ================= IN-APP METHODOLOGY GUIDE =================
// GUIDE — array of sections, each with an id, heading, and topics array.
// Each topic: { id, title, body (HTML string), citations (string[]) }
//
// renderGuide(container) — lazy DOM builder; call once with the guide <div>.
// HELP_TO_GUIDE — maps help.js keys to guide topic ids for cross-linking.

export const GUIDE = [

  // ------------------------------------------------------------------ //
  // Effect Types                                                         //
  // ------------------------------------------------------------------ //
  {
    id: "effect-types",
    heading: "Effect Types",
    topics: [

      {
        id: "guide-smd",
        title: "Standardised Mean Difference — Hedges' g (SMD)",
        body: `<p>The mean difference between two groups divided by a pooled standard
deviation, with Hedges' small-sample correction (J factor) applied.
Use when studies measure the same construct on different scales or
instruments. Values of 0.2, 0.5, and 0.8 are conventionally labelled
small, medium, and large (Cohen 1988).</p>
<p><strong>Formula:</strong><br>
<code>d = (m₁ − m₂) / s_p</code><br>
where <code>s_p = √[((n₁−1)s₁² + (n₂−1)s₂²) / (n₁+n₂−2)]</code>
and the corrected <code>g = d · J</code>, with
<code>J = 1 − 3 / (4(n₁+n₂−2) − 1)</code>.<br>
Variance: <code>vi = (n₁+n₂)/(n₁·n₂) + g²/(2(n₁+n₂−2))</code>.</p>
<p><strong>When to use:</strong> Studies report means and SDs on different but
commensurable scales (e.g. different anxiety questionnaires). All studies
must share roughly equal population variances (homoscedasticity).</p>
<p><strong>When to avoid:</strong> When intervention is expected to change
outcome variance as well as the mean (consider SMDH); when all studies
use the same scale (use MD instead to preserve interpretability).</p>`,
        citations: [
          "Hedges, L. V., & Olkin, I. (1985). <em>Statistical methods for meta-analysis</em>. Academic Press.",
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
          "Cohen, J. (1988). <em>Statistical power analysis for the behavioral sciences</em> (2nd ed.). Lawrence Erlbaum.",
        ],
      },

      {
        id: "guide-smdh",
        title: "Standardised Mean Difference — heteroscedastic (SMDH)",
        body: `<p>A variant of Hedges' g that does not assume equal population variances.
Instead of the pooled SD, the standardiser is
<code>s_d = √((s₁² + s₂²) / 2)</code> — the square root of the average
group variance. The same Hedges J correction is applied.</p>
<p><strong>Formula:</strong><br>
<code>d = (m₁ − m₂) / s_d</code>,&ensp;
<code>g = d · J</code><br>
Variance: <code>vi = (s₁²/n₁ + s₂²/n₂) / s_d² + g² / (2·df)</code>,
where <code>df = n₁ + n₂ − 2</code>.</p>
<p><strong>When to use:</strong> When the intervention is expected to both
shift and narrow (or widen) the distribution, making the equal-variance
assumption of the pooled SD implausible.</p>
<p><strong>When to avoid:</strong> When <code>s₁ ≈ s₂</code>, in which case
SMDH and SMD agree closely and SMD is more widely understood.</p>`,
        citations: [
          "Bonett, D. G. (2009). Meta-analytic interval estimation for standardized and unstandardized mean differences. <em>Psychological Methods, 14</em>(3), 225–238.",
        ],
      },

      {
        id: "guide-smd1",
        title: "Standardised Mean Difference — one sample (SMD1)",
        body: `<p>A one-sample standardised effect: a single group's mean compared to a
known reference value (e.g. a population norm or test threshold), divided
by the group's standard deviation, with Hedges' small-sample correction
applied.</p>
<p><strong>Formula:</strong><br>
<code>d = (m − ref) / sd</code>&ensp;(raw one-sample Cohen's d)<br>
<code>df = n − 1</code><br>
<code>J = Γ(df/2) / (√(df/2) · Γ((df − 1)/2))</code>&ensp;(Hedges' exact small-sample correction, about 1 − 3 / (4·df − 1))<br>
<code>yi = d · J</code>&ensp;(bias-corrected effect)</p>
<p><strong>Variance:</strong><br>
<code>vi = 1/n + yi² / (2·df)</code>&ensp;(Hedges, 1981)</p>
<p>This is an approximation that is slightly too small in small studies. For a
true effect of 0.5 it is on average 4% too small at <em>n</em> = 10 and 1% at
<em>n</em> = 20. The default reference value is 0.</p>
<p><strong>In metafor:</strong> the nearest measure is <code>SMN</code>, with
2<em>n</em> in place of 2·df in the variance. metafor's own <code>SMD1</code> is
a measure for two groups.</p>
<p><strong>When to use:</strong> A single-group study is compared to an
external norm or known standard (e.g. checking whether a clinical sample
deviates from a healthy-population mean). No control group is available.</p>
<p><strong>When to avoid:</strong> When a control group is present — use SMD
or SMDH instead, which account for between-group variance. Avoid when the
reference value is itself estimated with uncertainty.</p>`,
        citations: [
          "Hedges, L. V. (1981). Distribution theory for Glass's estimator of effect size and related estimators. <em>Journal of Educational Statistics, 6</em>(2), 107–128.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-md",
        title: "Mean Difference (MD)",
        body: `<p>The raw arithmetic difference between two group means (μ₁ − μ₂).
Preserves the original measurement scale and is the most directly
interpretable effect measure when all studies share the same unit.</p>
<p><strong>Formula:</strong><br>
<code>yi = m₁ − m₂</code><br>
<code>vi = s₁²/n₁ + s₂²/n₂</code></p>
<p><strong>When to use:</strong> All studies report the outcome on an identical
scale with a meaningful unit (e.g. blood pressure in mmHg, weight in kg).</p>
<p><strong>When to avoid:</strong> Studies use different instruments or scales;
use SMD instead.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-md-paired",
        title: "Mean Difference — Paired (MD paired)",
        body: `<p>Raw mean difference for pre/post or matched-pairs designs.
The within-person correlation <em>r</em> is needed to compute the correct
variance. Using the independent-groups formula for paired data
over-estimates the standard error.</p>
<p><strong>Formula:</strong><br>
<code>yi = m_post − m_pre</code><br>
<code>vi = (s_pre² + s_post² − 2r·s_pre·s_post) / n</code></p>
<p><strong>When to use:</strong> Studies report pre and post means with SDs
from the same participants (within-subjects design).</p>
<p><strong>When to avoid:</strong> Parallel-group (between-subjects) designs;
use MD or SMD instead.</p>`,
        citations: [
          "Morris, S. B., & DeShon, R. P. (2002). Combining effect size estimates in meta-analysis with repeated measures and independent-groups designs. <em>Psychological Methods, 7</em>(1), 105–125.",
        ],
      },

      {
        id: "guide-smd-paired",
        title: "Standardised Mean Change — pre-test SD (SMD paired / SMCR)",
        body: `<p>The pre-post mean difference standardised by the pre-measurement SD
(<code>s_pre</code>). Equivalent to metafor's SMCR (Morris 2008).
Hedges' g correction is applied.</p>
<p><strong>Formula:</strong><br>
<code>d = (m_post − m_pre) / s_pre</code>,&ensp;
<code>g = d · J</code><br>
<code>var(d) = 2(1−r)/n + d²/(2(n−1))</code>;
<code>vi = J²·var(d)</code></p>
<p><strong>When to use:</strong> Studies report <code>s_pre</code> but not
<code>s_post</code>. The pre-test SD is meaningful as a standardiser.</p>
<p><strong>When to avoid:</strong> When <code>s_post</code> is available and
the change-score SD is preferable; use SMCC instead.</p>`,
        citations: [
          "Morris, S. B. (2008). Estimating effect sizes from pretest-posttest-control group designs. <em>Organizational Research Methods, 11</em>(2), 364–386.",
        ],
      },

      {
        id: "guide-smcc",
        title: "Standardised Mean Change — change-score SD (SMCC)",
        body: `<p>The pre-post mean difference standardised by the SD of the change scores:
<code>s_change = √(s_pre² + s_post² − 2r·s_pre·s_post)</code>.
Hedges' g correction is applied.</p>
<p><strong>Formula:</strong><br>
<code>d = (m_post − m_pre) / s_change</code>,&ensp;
<code>g = d · J</code><br>
<code>var(d) = 2(1−r)/n + d²/(2(n−1))</code>;
<code>vi = J²·var(d)</code></p>
<p><strong>When to use:</strong> Studies report both <code>s_pre</code> and
<code>s_post</code> (and optionally <code>r</code>), and you want to
standardise by actual change variability rather than baseline.</p>
<p><strong>When to avoid:</strong> When <code>s_post</code> is unavailable;
use SMCR (SMD paired) instead.</p>`,
        citations: [
          "Morris, S. B. (2008). Estimating effect sizes from pretest-posttest-control group designs. <em>Organizational Research Methods, 11</em>(2), 364–386.",
        ],
      },

      {
        id: "guide-rom",
        title: "Ratio of Means (ROM)",
        body: `<p>The log ratio of two group means, back-transformed to the ratio scale
(m₁/m₂) for display. A value of 1 indicates no difference; values above 1
indicate a higher mean in group 1. Introduced by Hedges, Gurevitch &amp;
Curtis (1999) and widely used in ecology.</p>
<p><strong>Formula:</strong><br>
<code>yi = log(m₁ / m₂) + ½[s₁²/(n₁·m₁²) − s₂²/(n₂·m₂²)]</code>&ensp;(bias-corrected)<br>
<code>vi = s₁²/(n₁·m₁²) + s₂²/(n₂·m₂²)</code> (delta method)</p>
<p>The bias correction accounts for the fact that E[log m] ≈ log μ − σ²/(2nμ²)
(Lajeunesse, 2015). It is zero when both groups have the same CV and n, and matches
the default in metafor 5.0 and later (<code>correct=FALSE</code> there gives the plain log ratio).</p>
<p><strong>When to use:</strong> Both means are strictly positive (e.g. plant
biomass, population abundance). The ratio scale is more interpretable than
the raw difference.</p>
<p><strong>When to avoid:</strong> When either mean can be zero or negative;
when the coefficient of variation (SD/mean) exceeds 1, the delta-method
variance approximation becomes unreliable.</p>`,
        citations: [
          "Hedges, L. V., Gurevitch, J., & Curtis, P. S. (1999). The meta-analysis of response ratios in experimental ecology. <em>Ecology, 80</em>(4), 1150–1156.",
          "Lajeunesse, M. J. (2015). Bias and correction for the log response ratio in ecological meta-analysis. <em>Ecology, 96</em>(8), 2056–2063.",
        ],
      },

      {
        id: "guide-cvr",
        title: "Coefficient of Variation Ratio (CVR)",
        body: `<p>The log ratio of two coefficients of variation (CV = SD/mean), useful
when you want to compare variability independently of the mean — e.g. to test
whether an intervention homogenises or disperses outcomes beyond any shift
in the mean.</p>
<p><strong>Formula:</strong><br>
<code>yi = log(CV₁ / CV₂) + 1/(2(n₁−1)) − 1/(2(n₂−1)) − ½[CV₁²/n₁ − CV₂²/n₂]</code>&ensp;(bias-corrected)<br>
<code>vi = 1/(2(n₁−1)) + CV₁²/n₁ + 1/(2(n₂−1)) + CV₂²/n₂</code></p>
<p>Two small-sample biases are corrected: E[log S] ≈ log σ − 1/(2(n−1)) for the SDs
(Nakagawa et al., 2015) and E[log m] ≈ log μ − CV²/(2n) for the means (Senior et al., 2020).
This matches the default in metafor 5.0 and later.</p>
<p><strong>When to use:</strong> Both means are strictly positive; you are
specifically interested in dispersion differences after controlling for the
mean.</p>
<p><strong>When to avoid:</strong> CVs exceed 1 (highly skewed populations),
where the variance approximation degrades. For absolute spread, use VR.</p>`,
        citations: [
          "Nakagawa, S., Poulin, R., Mengersen, K., Reinhold, K., Engqvist, L., Lagisz, M., & Senior, A. M. (2015). Meta-analysis of variation: Ecological and evolutionary applications and beyond. <em>Methods in Ecology and Evolution, 6</em>(2), 143–152.",
          "Senior, A. M., Viechtbauer, W., & Nakagawa, S. (2020). Revisiting and expanding the meta-analysis of variation: The log coefficient of variation ratio. <em>Research Synthesis Methods, 11</em>(4), 553–567.",
        ],
      },

      {
        id: "guide-vr",
        title: "Variability Ratio (VR)",
        body: `<p>The log ratio of two standard deviations, back-transformed to the ratio
scale. Measures absolute dispersion rather than relative dispersion (CVR).
Unusually, the variance depends only on sample sizes, not on the SDs.</p>
<p><strong>Formula:</strong><br>
<code>yi = log(s₁ / s₂) + 1/(2(n₁−1)) − 1/(2(n₂−1))</code>&ensp;(bias-corrected)<br>
<code>vi = 1/(2(n₁−1)) + 1/(2(n₂−1))</code></p>
<p>The bias correction is the same as for CVR: E[log S] ≈ log σ − 1/(2(n−1)) (Nakagawa et al., 2015, eq. 1).</p>
<p><strong>When to use:</strong> The outcome scale is fixed and meaningful, and
you want to compare spread without reference to group means.</p>
<p><strong>When to avoid:</strong> When means differ substantially and you want
to control for that; use CVR instead.</p>`,
        citations: [
          "Nakagawa, S., Poulin, R., Mengersen, K., Reinhold, K., Engqvist, L., Lagisz, M., & Senior, A. M. (2015). Meta-analysis of variation. <em>Methods in Ecology and Evolution, 6</em>(2), 143–152.",
        ],
      },

      {
        id: "guide-or",
        title: "Odds Ratio (OR)",
        body: `<p>Ratio of the odds of an event in the treatment group to the odds in the
control group, computed from a 2×2 table (a, b, c, d). Analysed on the log
scale internally; back-transformed for display.</p>
<p><strong>Formula:</strong><br>
<code>OR = (a/b) / (c/d) = ad / bc</code><br>
<code>yi = log(OR)</code>,&ensp;
<code>vi = 1/a + 1/b + 1/c + 1/d</code></p>
<p><strong>When to use:</strong> Case-control studies where RR cannot be
estimated; when rare events make OR ≈ RR.</p>
<p><strong>When to avoid:</strong> When event rates are common (&gt;10%), OR
overestimates the relative risk. Prefer RR for prospective/experimental
studies.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-rr",
        title: "Risk Ratio / Relative Risk (RR)",
        body: `<p>Ratio of event proportions between groups. More directly interpretable than
the OR but requires prospective or experimental data where both groups are
followed forward in time.</p>
<p><strong>Formula:</strong><br>
<code>RR = (a/(a+b)) / (c/(c+d))</code><br>
<code>yi = log(RR)</code>,&ensp;
<code>vi = 1/a − 1/(a+b) + 1/c − 1/(c+d)</code></p>
<p><strong>When to use:</strong> Prospective or experimental studies where
absolute event rates are meaningful and common events make OR inappropriate.</p>
<p><strong>When to avoid:</strong> Retrospective case-control studies where
the sampling is conditioned on outcome status.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-rd",
        title: "Risk Difference (RD)",
        body: `<p>Absolute difference in event proportions (p₁ − p₂) from a 2×2 table.
The most clinically interpretable binary measure: the number needed to treat
(NNT) is 1 / |RD|.</p>
<p><strong>Formula:</strong><br>
<code>RD = a/(a+b) − c/(c+d)</code><br>
<code>vi = p₁(1−p₁)/(a+b) + p₂(1−p₂)/(c+d)</code></p>
<p><strong>When to use:</strong> When absolute risk differences are the
clinically relevant quantity (e.g. NNT calculations in systematic reviews
informing clinical guidelines).</p>
<p><strong>When to avoid:</strong> When baseline risk varies widely across
studies — RD is constrained by baseline risk and tends to show greater
heterogeneity than ratio measures.</p>`,
        citations: [
          "Sterne, J. A. C., & Egger, M. (2001). Funnel plots for detecting bias in meta-analysis. <em>Journal of Clinical Epidemiology, 54</em>(10), 1046–1055.",
        ],
      },

      {
        id: "guide-as",
        title: "Arcsine-transformed Risk Difference (AS)",
        body: `<p>A variance-stabilising transformation of the risk difference that makes
the sampling variance approximately constant across the full range of event
rates.</p>

<h4>Formula</h4>
<p>For a 2×2 table with cells a (events, group 1), b (non-events, group 1),
c (events, group 2), d (non-events, group 2):</p>
<pre>  p₁ = a / (a+b),  n₁ = a + b
  p₂ = c / (c+d),  n₂ = c + d

  yi = arcsin(√p₁) − arcsin(√p₂)
  vi = 1/(4·n₁) + 1/(4·n₂)</pre>
<p>Note: this is the single-angle version (metafor <code>escalc("AS")</code>). Some
textbooks define the transformation as <code>2·arcsin(√p)</code> with
variance 1/n; both are equivalent up to a scaling factor of 2.</p>

<h4>Why use the arcsine transformation?</h4>
<p>The variance of a raw proportion p depends on the true event rate:
var(p̂) = p(1−p)/n. Near 0 or 1 this approaches 0, making standard
inverse-variance weighting unstable. The arcsine transformation is the
variance-stabilising transformation for a binomial proportion: var(arcsin(√p̂)) ≈ 1/(4n),
which is independent of p.</p>

<h4>When to use</h4>
<ul>
  <li>Event rates vary widely across studies (some near 0 or 1) where the
  delta-method approximation for RD breaks down.</li>
  <li>You want a transformation with approximately equal variance regardless
  of baseline risk.</li>
</ul>

<h4>When to avoid</h4>
<ul>
  <li>Results are difficult to communicate to clinical audiences — the arcsine
  scale has no direct clinical interpretation.</li>
  <li>Studies have very low event rates (&lt; 1%) or zero cells; the
  Freeman-Tukey double-arcsine (PFT) may be preferred for single proportions
  in that setting.</li>
  <li>All event rates are moderate (10%–90%) and far from boundary — in that
  range the variance-stabilisation advantage is minimal and plain RD is
  preferable.</li>
</ul>

<h4>Back-transformation</h4>
<p>No simple closed-form back-transform exists for the difference of two
arcsine values. If clinical interpretation requires a risk difference, pooled
results are often converted approximately using
<code>sin²(μ̂_AS + arcsin(√p_ref)) − p_ref</code> for a specified reference
risk p_ref, but this depends on the choice of reference and should be
interpreted cautiously.</p>`,
        citations: [
          "Freeman, M. F., & Tukey, J. W. (1950). Transformations related to the angular and the square root. <em>Annals of Mathematical Statistics, 21</em>(4), 607–611.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-yuq",
        title: "Yule's Q, Yule's Y, and Generalised Odds Ratio (GOR)",
        body: `<p>Three non-parametric association measures for ordered categorical outcomes.</p>

<h4>Generalised Odds Ratio — ordinal (GOR)</h4>
<p>Extends the odds ratio to outcomes with more than two ordered categories
(Agresti 1980). GOR = P(Y₁ &gt; Y₂) / P(Y₁ &lt; Y₂): the odds that a randomly
drawn participant from group 1 scores higher than one from group 2, relative
to the reverse. GOR &gt; 1 means group 1 tends to score higher. With two categories it
is the odds ratio.</p>
<p><strong>Ties:</strong> pairs with the same score are left out. Some papers and programs
count them half for each group instead (the default of the R package <em>genodds</em>),
which gives values closer to 1. Do not mix the two. Results match <em>genodds</em> with
<code>ties = "drop"</code>.</p>
<p><strong>Inputs:</strong> category counts from lowest to highest, entered as
comma- or space-separated integers for each group (e.g. <code>15,28,22,10</code>).
Both groups must have the same number of categories. Stored on the log scale;
displayed back-transformed as the ratio.</p>
<p><strong>When undefined:</strong> when one group has zero probability of scoring
strictly above or below the other (complete separation).</p>

<hr style="margin:1em 0">
<p>Yule's Q and Yule's Y are two bounded association measures for 2×2 tables
derived from the cross-product ratio (odds ratio). Both lie on [−1, +1] and are
symmetric around 0 (no association). They pre-date the log-odds ratio but are
still used in bibliometric, epidemiological, and psychological research.</p>

<h4>Formulas</h4>
<p>For a 2×2 table with cells a (events, group 1), b (non-events, group 1),
c (events, group 2), d (non-events, group 2):</p>

<p><strong>Yule's Q (YUQ):</strong></p>
<pre>  yi = (a·d − b·c) / (a·d + b·c)
  vi = (1 − Q²)² / 4 · (1/a + 1/b + 1/c + 1/d)</pre>

<p><strong>Yule's Y — coefficient of colligation (YUY):</strong></p>
<pre>  yi = (√(a·d) − √(b·c)) / (√(a·d) + √(b·c))
  vi = (1 − Y²)² / 16 · (1/a + 1/b + 1/c + 1/d)</pre>

<p>Q and Y are monotonically related: <code>Q = 2Y / (1 + Y²)</code>,
so they convey identical rank-order information. Y compresses extreme values
toward zero relative to Q, making it less sensitive to sampling variation when
the true association is strong.</p>

<h4>Relationship to the odds ratio</h4>
<p>Let OR = a·d/(b·c). Then Q = (OR−1)/(OR+1) and Y = (√OR−1)/(√OR+1).
Both are bounded transformations of the OR, removing the asymmetry that makes
raw OR hard to pool directly.</p>

<h4>When undefined</h4>
<p>Q and Y are undefined when a·d + b·c = 0 (Q) or √(a·d) + √(b·c) = 0 (Y).
This occurs only for fully degenerate tables (e.g. all events in one cell and
zero everywhere else). Studies with a single zero cell are still estimable
provided the denominator is positive; a warning is shown in that case.</p>

<h4>When to use</h4>
<ul>
  <li>You want a bounded [−1, +1] effect measure that is symmetric and directly
  interpretable as an association strength.</li>
  <li>Following conventions in bibliometrics, historical epidemiology, or
  pre-OR-era literature that reports Q or Y.</li>
</ul>

<h4>When to avoid</h4>
<ul>
  <li>When odds ratios or risk ratios are the primary quantity of interest —
  prefer OR/RR for clinical communication.</li>
  <li>When zero cells are common: consider adding a continuity correction, or
  analysing the odds ratio (OR) with Peto or a <a href="#guide-glmm">GLMM</a> instead.</li>
</ul>`,
        citations: [
          "Yule, G. U. (1900). On the association of attributes in statistics. <em>Philosophical Transactions of the Royal Society of London, Series A, 194</em>, 257–319.",
          "Yule, G. U. (1912). On the methods of measuring association between two attributes. <em>Journal of the Royal Statistical Society, 75</em>(6), 579–642.",
          "Agresti, A. (1980). Generalized odds ratios for ordinal data. <em>Biometrics, 36</em>(1), 59–67.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-hr",
        title: "Hazard Ratio (HR)",
        body: `<p>Ratio of instantaneous event rates between groups, typically from a Cox
proportional-hazards model. Requires the log HR and its 95% CI directly —
no 2×2 table is needed.</p>
<p><strong>Input:</strong> log(HR), CI lower, CI upper<br>
<code>vi = ((log(CI_hi) − log(CI_lo)) / (2·z*)²)</code> where z* = 1.96.</p>
<p><strong>When to use:</strong> Studies report time-to-event outcomes with
Cox model results. HR is the natural effect measure for survival data.</p>
<p><strong>When to avoid:</strong> When the proportional hazards assumption is
violated; the HR then averages over time and may be misleading.</p>`,
        citations: [
          "Tierney, J. F., Stewart, L. A., Ghersi, D., Burdett, S., & Sydes, M. R. (2007). Practical methods for incorporating summary time-to-event data into meta-analysis. <em>Trials, 8</em>, 16.",
        ],
      },

      {
        id: "guide-irr",
        title: "Incidence Rate Ratio (IRR)",
        body: `<p>Ratio of event counts per unit of person-time between two groups.
Assumes events follow a Poisson process.</p>
<p><strong>Formula:</strong><br>
<code>IRR = (x₁/t₁) / (x₂/t₂)</code><br>
<code>yi = log(IRR)</code>,&ensp;
<code>vi = 1/x₁ + 1/x₂</code></p>
<p><strong>When to use:</strong> Rates expressed as events per person-year or
per 1000 person-hours where person-time denominators differ across studies.</p>
<p><strong>When to avoid:</strong> When the Poisson assumption is violated by
overdispersion; consider negative-binomial models in that case.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-ird",
        title: "Incidence Rate Difference (IRD / IRSD)",
        body: `<p>Two-arm measures of the absolute difference in event rates between
groups, as alternatives to the multiplicative Incidence Rate Ratio (IRR).</p>

<p><strong>IRD — raw rate difference:</strong></p>
<p><code>yi = x₁/t₁ − x₂/t₂</code></p>
<p><code>vi = x₁/t₁² + x₂/t₂²</code> &ensp;(delta method under Poisson sampling)</p>
<p>Results are on the original events-per-person-time scale, making them
directly interpretable as an absolute risk reduction. No logarithm is taken,
so no continuity correction is needed (unlike IRR). However, vi depends
on the cell counts, so studies with very low rates have large variance and
low weight.</p>

<p><strong>IRSD — square-root variance-stabilised difference:</strong></p>
<p><code>yi = √(x₁/t₁) − √(x₂/t₂)</code></p>
<p><code>vi = 1/(4t₁) + 1/(4t₂)</code> &ensp;(delta method; independent of event counts)</p>
<p>The square-root transformation stabilises the variance under Poisson sampling
(analogous to the arcsine transform for proportions). Because vi depends only
on person-time and not on event counts, studies with zero events remain
informative. The back-transform to the original rate-difference scale is
<code>(yi + √(x₂/t₂))² − x₂/t₂</code>, which is non-trivial; results are
typically reported on the sqrt-rate scale.</p>

<p><strong>When to use IRD:</strong> When absolute effects are the primary
interest (e.g. number needed to treat). Events must be rare enough that
vi is well-estimated from the data.</p>

<p><strong>When to use IRSD:</strong> When some studies have very low event
counts or zero events in one arm, as vi does not inflate to infinity.
Also preferable when the analyst wishes to weight by precision on a
variance-stabilised scale.</p>

<p><strong>Inputs:</strong> x₁, t₁ (events and person-time, arm 1);
x₂, t₂ (events and person-time, arm 2). Both t values must be strictly
positive; event counts must be ≥ 0.</p>`,
        citations: [
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-ir",
        title: "Incidence Rate — log (IR)",
        body: `<p>Single-group incidence rate modelled on the log scale.
Use for single-arm studies or prevalence estimates expressed as rates.</p>
<p><strong>Formula:</strong><br>
<code>yi = log(x/t)</code>,&ensp;
<code>vi = 1/x</code></p>
<p><strong>When to use:</strong> Single-arm designs with event count and
person-time denominator.</p>
<p><strong>Correspondence with metafor:</strong> This effect type corresponds
to <code>escalc("IRLN")</code> in metafor (log incidence rate). metafor's
<code>"IR"</code> measure returns the raw rate, not the log.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-mn",
        title: "Mean — raw (MN)",
        body: `<p>Synthesises the raw sample mean across single-arm studies on the original
scale. No back-transformation is applied.</p>
<p><strong>Formula:</strong><br>
<code>yi = m̄</code>,&ensp;<code>vi = s²/n</code></p>
<p><strong>When to use:</strong> Single-arm studies where the mean is the
quantity of interest and the sampling distribution is approximately normal.</p>
<p><strong>When to avoid:</strong> When means are strictly positive and
right-skewed — consider MNLN for better behaviour.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-mnln",
        title: "Mean — log-transformed (MNLN)",
        body: `<p>Synthesises the log-transformed sample mean across single-arm studies.
Pooled estimate back-transforms to the original mean scale via exp().
Preferable over MN when means span orders of magnitude or are right-skewed.</p>
<p><strong>Formula:</strong><br>
<code>yi = log(m̄)</code>,&ensp;
<code>vi = s²/(n·m̄²)</code> (delta method)</p>
<p><strong>When to use:</strong> Right-skewed positive outcomes (e.g. cytokine
concentrations, enzyme activity) measured in single-arm studies.</p>
<p><strong>When to avoid:</strong> When the coefficient of variation (s/m̄)
exceeds 0.5, the delta-method approximation is less accurate.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-ucor",
        title: "Bias-corrected correlation (UCOR)",
        body: `<p>The Pearson correlation r is a biased estimator of the true population
correlation ρ, with expected value E[r] &lt; ρ for small samples. UCOR applies
the exact Olkin-Pratt (1958) correction to remove this bias.</p>

<h4>Formula</h4>
<pre>  yi = r · ₂F₁(1/2, 1/2; (n−2)/2; 1−r²)
  vi = (1 − yi²)² / (n − 1)</pre>
<p>where ₂F₁ is the Gauss hypergeometric function. The variance is computed
from the bias-corrected r (yi), not the raw r. Requires n ≥ 4.</p>

<h4>How large is the bias?</h4>
<p>The first-order approximation of the correction is
<code>r_uc ≈ r · [1 + (1−r²) / (2(n−3))]</code>.
For large n (≥ 50) and moderate |r| (0.2–0.7) the correction is typically
&lt; 0.01; it becomes more important for small n or extreme ρ.</p>

<h4>When to use</h4>
<ul>
  <li>Small-sample studies (n &lt; 30) where bias in r is non-trivial.</li>
  <li>Sensitivity analysis alongside COR or ZCOR.</li>
</ul>

<h4>When to avoid</h4>
<ul>
  <li>When Fisher's z (ZCOR) is adequate — ZCOR is the standard for pooling
  correlations and implicitly reduces bias through the z-scale variance
  stabilisation. UCOR is appropriate when you specifically want results on
  the r scale with bias correction.</li>
  <li>Very large studies (n ≥ 200) where the correction is negligible.</li>
</ul>

<h4>Verification</h4>
<p>Per-study yi and vi match metafor <code>escalc("UCOR")</code> to 6 decimal
places (requires the gsl package in R). The exact hypergeometric series
converges to machine precision for all valid |r| &gt; 0.</p>`,
        citations: [
          "Olkin, I., & Pratt, J. W. (1958). Unbiased estimation of certain correlation coefficients. <em>Annals of Mathematical Statistics, 29</em>(1), 201–211.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-zcor",
        title: "Correlation — Fisher's z (ZCOR)",
        body: `<p>Pearson r after Fisher's r-to-z transformation. The variance
1/(n−3) is nearly independent of the true ρ, making this the preferred
approach for pooling correlations. Results are back-transformed to r.</p>
<p><strong>Formula:</strong><br>
<code>yi = 0.5 · ln[(1+r)/(1−r)]</code>,&ensp;
<code>vi = 1/(n−3)</code></p>
<p><strong>When to use:</strong> Pooling Pearson correlations across studies.
Prefer ZCOR over raw COR in almost all situations.</p>
<p><strong>When to avoid:</strong> When r values are very small (&lt;0.1), raw
COR and ZCOR are nearly identical; either is acceptable.</p>`,
        citations: [
          "Fisher, R. A. (1921). On the probable error of a coefficient of correlation deduced from a small sample. <em>Metron, 1</em>, 3–32.",
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-rpb",
        title: "Point-biserial, biserial, and tetrachoric correlations (RPB / RBIS / RTET)",
        body: `<p><strong>Point-biserial (RPB)</strong> is the Pearson correlation between a
continuous variable and a binary grouping variable. Computed from an
independent-samples t-test as r<sub>pb</sub> = t / √(t² + n−2). Unlike the standard
COR formula, its variance uses the Kraemer (1975) "ST" estimator:</p>
<p style="margin-left:1.5em"><code>vi = (1−r²)³/(n−2) + r²(1−r²)²/(2n)</code></p>
<p>This is the default variance formula in metafor's <code>escalc("RPB")</code>.</p>

<p><strong>Biserial (RBIS)</strong> converts r<sub>pb</sub> to an estimate of the
correlation that would obtain if the dichotomous variable were underlying-continuous
and normally distributed. The conversion requires the group proportion p₁ = n₁/n:</p>
<p style="margin-left:1.5em"><code>r<sub>bis</sub> = √(p₁·p₂) / φ(z) · r<sub>pb</sub></code></p>
<p>where z = Φ⁻¹(p₂) and φ is the standard normal PDF. For a 50/50 split,
r<sub>bis</sub> ≈ 1.25 · r<sub>pb</sub>. For very unequal splits r<sub>bis</sub>
can exceed ±1, which signals unreliable estimation.</p>

<p><strong>Inputs:</strong> RPB takes r<sub>pb</sub> and n.
RBIS additionally takes p, the proportion of participants in group 1.</p>

<p><strong>Tetrachoric Correlation (RTET)</strong> estimates the latent Pearson
correlation between two underlying continuous, bivariate-normal variables from
their dichotomisation in a 2×2 table (Pearson 1900). Thresholds
h = Φ⁻¹((a+b)/N) and k = Φ⁻¹((a+c)/N) are computed from the marginal
proportions; the tetrachoric ρ is then the solution of Φ₂(h, k; ρ) = a/N, also very close to ±1.
Variance uses the delta method with estimated thresholds (Brown &amp; Benedetti 1977).
A zero cell triggers a +0.5 continuity correction to all cells before estimation.</p>
<p>Key properties: |ρ<sub>tet</sub>| ≥ |φ| for the same table; with 50/50
marginals ρ<sub>tet</sub> = sin(πφ/2), so φ = 0.6 goes with ρ<sub>tet</sub> = 0.81. Appropriate when binary outcomes reflect an
underlying continuous normal construct. Contrast with PHI (distribution-free)
and COR/ZCOR (continuous r input). Same 2×2 inputs as OR/RR/PHI: a, b, c, d ≥ 0
with all four marginal totals &gt; 0.</p>`,
        citations: [
          "Kraemer, H. C. (1975). On estimation and hypothesis testing problems for correlation coefficients. <em>Psychometrika, 40</em>(4), 473–485.",
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
          "Pearson, K. (1900). Mathematical contributions to the theory of evolution. VII. On the correlation of characters not quantitatively measurable. <em>Philosophical Transactions of the Royal Society of London, Series A, 195</em>, 1–47.",
        ],
      },

      {
        id: "guide-r2",
        title: "R² transformations (R2 / ZR2)",
        body: `<p>Two effect types allow meta-analysis of explained variance (R²) from
regression models:</p>

<p><strong>R2</strong> — pools raw R² values directly on the [0, 1] scale.
Variance uses the metafor "LS" (large-sample) formula:</p>
<p style="margin-left:1.5em"><code>vi = 4R²(1−R²)² / n</code></p>
<p>Because R² is bounded and its variance is not constant across the scale,
pooling raw R² is most appropriate when effect sizes are moderate and sample
sizes are large.</p>

<p><strong>ZR2</strong> — applies the Fisher z-transformation to √R² before
pooling, analogous to the ZCOR transformation for correlations. The
transformation and its variance are:</p>
<p style="margin-left:1.5em"><code>yi = atanh(√R²),  vi = 1/n</code></p>
<p>The back-transformation is <code>R² = tanh(yi)²</code>. A confidence limit below 0 on the analysis scale is
shown as R² = 0, the lowest possible value. ZR2 is preferred over
R2 for heterogeneous sets because it variance-stabilises the effect and
linearises the scale. Note that vi = 1/n — not 1/(n−3) as with ZCOR —
because the sampling distribution differs.</p>

<p><strong>Inputs:</strong> Both types take r² (the raw R² value, 0–1) and n
(total sample size). The number of predictors does not enter the default
variance formula.</p>`,
        citations: [
          "Olkin, I., & Pratt, J. W. (1958). Unbiased estimation of certain correlation coefficients. <em>Annals of Mathematical Statistics, 29</em>(1), 201–211.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-proportions",
        title: "Proportion measures (PR, PLN, PLO, PAS, PFT)",
        body: `<p>Five transformations are available for single-group event proportions:</p>
<ul>
  <li><strong>PR</strong> — raw (0–1) scale; simple but variance depends on p,
  causing problems near 0 or 1.</li>
  <li><strong>PLN</strong> — log transformation; undefined when p = 0.</li>
  <li><strong>PLO</strong> — logit (log-odds); undefined at p = 0 or p = 1;
  most widely used.</li>
  <li><strong>PAS</strong> — arcsine √p; variance-stabilising across a wide
  range of p.</li>
  <li><strong>PFT</strong> — Freeman-Tukey double arcsine; best variance
  stabilisation near 0 and 1.</li>
</ul>
<p>PAS and PFT are transformed back with sin²(x). A confidence limit can be beyond the range of the arcsine, 0 to π/2:
it is then shown as 0 or 1, as in metafor (<code>transf.iarcsin</code>). For 0 of 20 events, PAS gives 0.000 [0.000, 0.047].</p>
<p><strong>When to use:</strong> PLO is the standard choice. Use PFT for very
rare (&lt;1%) or very common (&gt;99%) events where PLO boundary issues arise, or pool
PLO with a <a href="#guide-glmm">GLMM</a>, which needs no continuity correction.</p>`,
        citations: [
          "Freeman, M. F., & Tukey, J. W. (1950). Transformations related to the angular and the square root. <em>Annals of Mathematical Statistics, 21</em>(4), 607–611.",
          "Barendregt, J. J., Doi, S. A., Lee, Y. Y., Norman, R. E., & Vos, T. (2013). Meta-analysis of prevalence. <em>Journal of Epidemiology and Community Health, 67</em>(11), 974–978.",
        ],
      },

      {
        id: "guide-generic",
        title: "Generic effect size (yi / vi)",
        body: `<p>Accepts any pre-computed effect size yi and its variance vi directly.
No transformation is applied — pooling proceeds on the scale supplied.</p>
<p><strong>When to use:</strong> Your effect measure is not listed above, or
you have already computed the estimates (e.g. from specialised software such
as Comprehensive Meta-Analysis or R's metafor).</p>
<p><strong>When to avoid:</strong> When a dedicated effect-size type is
available — using a specific type enables correct variance estimation and
appropriate back-transformation.</p>`,
        citations: [],
      },
    ],
  },

  // ------------------------------------------------------------------ //
  // Heterogeneity                                                        //
  // ------------------------------------------------------------------ //
  {
    id: "heterogeneity",
    heading: "Heterogeneity",
    topics: [

      {
        id: "guide-het-overview",
        title: "Fixed-effects vs random-effects models",
        body: `<p>The <strong>fixed-effects</strong> (FE) model assumes all studies estimate
the same underlying true effect μ; differences between study estimates
are due solely to sampling error. The pooled estimate is the
precision-weighted mean.</p>
<p>The <strong>random-effects</strong> (RE) model assumes each study estimates
its own true effect θᵢ, drawn from a distribution with mean μ and
variance τ². The pooled estimate is the weighted average of the θᵢ
distribution's mean. This model is appropriate when studies differ in
populations, interventions, or outcome measurement.</p>
<p>In practice, the RE model is recommended for most meta-analyses in the
social and health sciences because true-effect heterogeneity is the norm
rather than the exception (Higgins et al. 2009).</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2010). A basic introduction to fixed-effect and random-effects models for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 97–111.",
          "Higgins, J. P. T., Thompson, S. G., & Spiegelhalter, D. J. (2009). A re-evaluation of random-effects meta-analysis. <em>Journal of the Royal Statistical Society A, 172</em>(1), 137–159.",
        ],
      },

      {
        id: "guide-cochran-q",
        title: "Cochran's Q",
        body: `<p>Weighted sum of squared deviations of individual study estimates from the
pooled mean. Under the null of homogeneity it follows a χ² distribution
with k − 1 degrees of freedom.</p>
<p><strong>Formula:</strong><br>
<code>Q = Σ wᵢ(yᵢ − ȳ)²</code> where <code>wᵢ = 1/vᵢ</code></p>
<p><strong>Interpretation:</strong> A significant Q (p &lt; .05) suggests
heterogeneity exceeding sampling error. However, Q has low power when k is
small (many true heterogeneous meta-analyses will not reach significance)
and is almost always significant for large k even when heterogeneity is
practically trivial. Use Q in conjunction with I² and τ².</p>
<p>With a <a href="#guide-glmm">GLMM</a>, Q is a likelihood ratio test instead of this weighted sum.</p>`,
        citations: [
          "Cochran, W. G. (1954). The combination of estimates from different experiments. <em>Biometrics, 10</em>(1), 101–129.",
        ],
      },

      {
        id: "guide-i2",
        title: "I²",
        body: `<p>Proportion of total variance attributable to between-study heterogeneity
rather than sampling error.</p>
<p><strong>Formula:</strong><br>
<code>I² = τ² / (τ² + s²)</code>, with <code>s² = (k − 1) / (Σwᵢ − Σwᵢ²/Σwᵢ)</code> and
<code>wᵢ = 1/vᵢ</code></p>
<p>s² is the typical within-study variance (Higgins &amp; Thompson 2002). I² therefore depends
on the τ² estimator. With DerSimonian-Laird it equals the well-known
<code>(Q − df) / Q</code>, or 0 if that is negative. Mantel-Haenszel and Peto do not estimate
τ², so they use that formula.</p>
<p><strong>Interpretation:</strong> Common benchmarks are 25% (low), 50%
(moderate), and 75% (high) — but these should not be applied mechanically.
I² depends on within-study precision: a meta-analysis of very large, precise
studies can show high I² even when τ² is small. τ² is more informative for
comparing heterogeneity across meta-analyses on the same scale.</p>`,
        citations: [
          "Higgins, J. P. T., & Thompson, S. G. (2002). Quantifying heterogeneity in a meta-analysis. <em>Statistics in Medicine, 21</em>(11), 1539–1558.",
          "Borenstein, M., Higgins, J. P. T., Hedges, L. V., & Rothstein, H. R. (2017). Basics of meta-analysis: I² is not an absolute measure of heterogeneity. <em>Research Synthesis Methods, 8</em>(1), 5–18.",
        ],
      },

      {
        id: "guide-tau2",
        title: "τ² (tau-squared)",
        body: `<p>The estimated between-study variance on the effect-size scale.
Unlike I², τ² does not depend on the average within-study precision,
making it more useful for comparisons across meta-analyses on the same
scale.</p>
<p>√τ² (tau) can be interpreted directly: ≈68% of true study effects lie
within μ ± τ (assuming normality), and it is used to construct the
prediction interval.</p>
<p>A τ of 0.2 for SMD data, for example, means that two-thirds of true
effects in the population lie within 0.2 SMD units of the pooled mean.</p>
<p>A profile likelihood plot for τ² — showing the full likelihood surface and
an LRT-based 95% CI — is available under <strong>Heterogeneity
Diagnostics</strong> when the τ² estimator is ML or REML. This CI differs
from the Q-profile CI shown in the summary table, which is moment-based; see
<a href="#guide-profile-lik-tau2">Profile likelihood for τ²</a> for
details.</p>`,
        citations: [
          "Viechtbauer, W. (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. <em>Journal of Educational and Behavioral Statistics, 30</em>(3), 261–293.",
        ],
      },

      {
        id: "guide-prediction-interval",
        title: "Prediction interval",
        body: `<p>Estimates the range within which the true effect of a new, comparable study
would fall with 95% probability. Unlike the confidence interval (uncertainty
about the pooled mean), the prediction interval also accounts for τ² and
therefore widens as studies differ more from one another.</p>
<p><strong>Formula (Higgins et al. 2009):</strong><br>
<code>PI = μ̂ ± c · √(SE² + τ̂²)</code><br>
where c and SE are those of the chosen CI method: the normal quantile for Wald,
and t(k − 1) for t and Knapp-Hartung (with the Knapp-Hartung SE).</p>
<p>Requires k ≥ 3. If the PI includes the null value even when the CI does
not, this is an important signal that the evidence base is heterogeneous and
the effect may not replicate in all settings.</p>`,
        citations: [
          "Higgins, J. P. T., Thompson, S. G., & Spiegelhalter, D. J. (2009). A re-evaluation of random-effects meta-analysis. <em>Journal of the Royal Statistical Society A, 172</em>(1), 137–159.",
          "IntHout, J., Ioannidis, J. P. A., Rovers, M. M., & Goeman, J. J. (2016). Plea for routinely presenting prediction intervals in meta-analysis. <em>BMJ Open, 6</em>, e010247.",
        ],
      },

      {
        id: "guide-cles",
        title: "Common Language Effect Size (CLES)",
        body: `<p>The Common Language Effect Size (also called the CL statistic or probability of
superiority) is the probability that a randomly selected individual from group 1
scores higher than a randomly selected individual from group 2, assuming
independent normal distributions with equal variance.</p>

<h4>Formula</h4>
<p style="margin-left:1em">
  <code>CLES = Φ(d / √2)</code>
</p>
<p>where d is the pooled standardised mean difference (Hedges' <em>g</em> or Cohen's
<em>d</em>) and Φ is the standard normal CDF.</p>

<h4>Confidence interval</h4>
<p>The CI for CLES is obtained by applying the same transformation to the lower
and upper limits of the RE confidence interval for d:</p>
<p style="margin-left:1em">
  <code>[Φ(lb / √2), Φ(ub / √2)]</code>
</p>

<h4>Interpretation</h4>
<ul>
  <li><strong>CLES = 0.50:</strong> d = 0; no difference between groups.</li>
  <li><strong>CLES &gt; 0.50:</strong> group 1 scores higher; CLES = 0.76 for d = 1.</li>
  <li><strong>CLES &lt; 0.50:</strong> group 2 scores higher; CLES = 0.24 for d = −1.</li>
  <li>Symmetry: CLES(−d) = 1 − CLES(d).</li>
</ul>

<h4>Applicability</h4>
<p>Shown for standardised mean difference types: SMD, SMDH, SMD_paired,
SMD1, and SMCC. Not shown for mean differences (MD), correlations,
or ratio-scale effects. The formula assumes normality and equal within-group
variances; these assumptions are inherited from the parent SMD effect size.</p>
<p>Verified against R (<code>pnorm(RE / sqrt(2))</code>) to ≤ 0.001.</p>`,
        citations: [
          "McGraw, K. O., & Wong, S. P. (1992). A common language effect size statistic. <em>Psychological Bulletin, 111</em>(2), 361–365.",
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ //
  // τ² Estimators                                                        //
  // ------------------------------------------------------------------ //
  {
    id: "tau-estimators",
    heading: "τ² Estimators",
    topics: [

      {
        id: "guide-tau-overview",
        title: "Choosing a τ² estimator",
        body: `<p>Several methods exist to estimate the between-study variance τ².
The choice matters most when k is small (&lt;20 studies) — with large k,
most estimators converge to similar values.</p>
<ul>
  <li><strong>REML</strong> is the current methodological recommendation for
  general use (Veroniki et al. 2016). Pair with Knapp-Hartung CIs.</li>
  <li><strong>DL</strong> is fast and simple but tends to underestimate τ²
  when k is small, inflating Type I error.</li>
  <li><strong>PM (Paule-Mandel)</strong> performs well with small k and is
  robust to non-normality.</li>
  <li><strong>ML</strong> is downward-biased for τ² and is rarely preferred
  over REML.</li>
  <li><strong>SJ, HS, HE, GENQ, SQGENQ, DLIT, HSk, EBLUP</strong> are
  available for sensitivity analysis and specialist applications.</li>
  <li><strong>GLMM</strong>, in the same list, is more than an estimator of τ²: it pools
  OR, IRR, PLO or IR from the event counts, and suits rare events and zero cells. See
  <a href="#guide-glmm">Generalized linear mixed model</a>.</li>
</ul>
<p>Use the Sensitivity → τ² estimator comparison table to inspect how
sensitive the pooled estimate is to estimator choice.</p>`,
        citations: [
          "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-reml",
        title: "Restricted Maximum Likelihood (REML)",
        body: `<p>An iterative estimator that maximises the restricted likelihood, accounting
for uncertainty in estimating the pooled mean. Generally outperforms DL in
simulation studies and is the current methodological recommendation.</p>
<p><strong>Key property:</strong> REML is unbiased for τ² because it
conditions out the fixed effects before estimation (hence "restricted"),
unlike ML which treats the fixed effects as known.</p>
<p>Pair with Knapp-Hartung CIs for small k to obtain well-calibrated
confidence intervals.</p>`,
        citations: [
          "Harville, D. A. (1977). Maximum likelihood approaches to variance component estimation and to related problems. <em>Journal of the American Statistical Association, 72</em>(358), 320–338.",
          "Veroniki, A. A., et al. (2016). Methods to estimate the between-study variance. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-dl",
        title: "DerSimonian-Laird (DL)",
        body: `<p>A closed-form moment estimator based on Cochran's Q statistic.
The most widely used estimator in published meta-analyses due to its
simplicity and speed.</p>
<p><strong>Formula:</strong><br>
<code>τ̂² = max(0, (Q − (k−1)) / (Σwᵢ − Σwᵢ²/Σwᵢ))</code></p>
<p><strong>Limitation:</strong> Tends to underestimate τ² when k is small,
which can inflate the Type I error of the pooled estimate. REML or PM is
preferred when k &lt; 20.</p>`,
        citations: [
          "DerSimonian, R., & Laird, N. (1986). Meta-analysis in clinical trials. <em>Controlled Clinical Trials, 7</em>(3), 177–188.",
        ],
      },

      {
        id: "guide-eb",
        title: "Empirical Bayes (EB)",
        body: `<p>An iterative moment estimator introduced by Morris (1983) in the
empirical Bayes literature. It is defined by steps for τ²:</p>
<p style="margin-left:1.5em">adj = (Q(τ²) · k / (k−1) − k) / W,&nbsp;&nbsp;τ² ← max(0, τ² + adj)</p>
<p>They end where the RE-weighted Q statistic satisfies Q(τ²) = k−1, which is
the PM estimate. So EB and PM are the same estimator, and FOSMA finds
both in the same way.</p>`,
        citations: [
          "Morris, C. N. (1983). Parametric empirical Bayes inference: Theory and applications. <em>Journal of the American Statistical Association, 78</em>(381), 47–55.",
        ],
      },

      {
        id: "guide-pm",
        title: "Paule-Mandel (PM)",
        body: `<p>An iterative moment estimator that solves for τ² such that the expected Q
equals its degrees of freedom. Performs well when k is small and the
normality assumption may not hold.</p>
<p>A good alternative to REML when model assumptions are uncertain or when
the data contain outliers that inflate Q.</p>`,
        citations: [
          "Paule, R. C., & Mandel, J. (1982). Consensus values and weighting factors. <em>Journal of Research of the National Bureau of Standards, 87</em>(5), 377–385.",
          "Veroniki, A. A., et al. (2016). Methods to estimate the between-study variance. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-pmm",
        title: "Paule-Mandel Median (PMM)",
        body: `<p>A median-unbiased variant of the PM estimator. Uses the same RE-weighted
Q(τ²) statistic as PM but sets the target to χ²₀.₅(k−1) — the median of
the chi-square distribution — instead of its mean k−1.</p>

<p>Because the chi-square median is slightly less than its mean, PMM typically
produces a slightly larger τ² than PM. This property makes PMM median-unbiased:
there is equal probability that the true heterogeneity lies above or below the
estimate.</p>

<p><strong>Implementation:</strong> Newton steps, as for PM, which are at the
solution in 3 to 15 iterations.</p>`,
        citations: [
          "Viechtbauer, W. (2005). Bias and efficiency of meta-analytic variance estimators in the random-effects model. <em>Journal of Educational and Behavioral Statistics, 30</em>(3), 261–293.",
          "Veroniki, A. A., et al. (2016). Methods to estimate the between-study variance. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-genqm",
        title: "Generalised Q Median (GENQM)",
        body: `<p>Median-unbiased τ² estimator based on the generalised Q statistic with
fixed inverse-variance weights aᵢ = 1/vᵢ. Finds the τ² such that the
observed FE Q-statistic Q<sub>FE</sub> equals the median of its distribution
under the random-effects model.</p>

<p><strong>How it differs from PMM:</strong> PMM approximates the distribution of
Q(τ²) as χ²(k−1). GENQM uses the true distribution, which is a weighted sum
of chi-squares Σλᵢ(τ²) χ²(1), where λᵢ are eigenvalues of the matrix
S(τ²)·P·S(τ²) (P = fixed FE projection, S = diag(√(vᵢ+τ²))). GENQM is
therefore more accurate for datasets with highly variable within-study
variances, at the cost of greater computation.</p>

<p><strong>Implementation:</strong> the distribution is computed exactly, by numerical
inversion of its Laplace transform. In a permutation test, PMM is used in place of
GENQM because solving GENQM for every permutation is too slow.</p>`,
        citations: [
          "Viechtbauer, W. (2007). Confidence intervals for the amount of heterogeneity. <em>Statistics in Medicine, 26</em>(1), 37–52.",
          "Veroniki, A. A., et al. (2016). Methods to estimate the between-study variance. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ //
  // Pooling Methods                                                      //
  // ------------------------------------------------------------------ //
  {
    id: "pooling-methods",
    heading: "Pooling Methods",
    topics: [

      {
        id: "guide-mantel-haenszel",
        title: "Mantel-Haenszel and Peto pooling",
        body: `<p>For 2×2 binary data (OR, RR, RD) the Mantel-Haenszel (M-H) and Peto methods
are fixed-effects estimators that pool raw cell counts directly, without
first converting each study to a log-scale effect size. They are standard
in clinical and epidemiological meta-analysis and are routinely required
by medical journal reviewers.</p>

<p><strong>Key properties shared by both methods:</strong></p>
<ul>
  <li>Fixed-effects only — no between-study variance τ² is estimated.</li>
  <li>Operate on raw 2×2 cell counts (a, b, c, d) rather than on
      per-study log-OR / log-RR / RD.</li>
  <li>Handle single-zero cells without a continuity correction, unlike
      the standard log-scale profiles which add 0.5 to every cell.</li>
</ul>

<h4>Mantel-Haenszel pooling</h4>
<p>Applicable to OR, RR, and RD. Each study contributes to a weighted
numerator and denominator; the pooled estimate is their ratio (OR, RR)
or weighted average (RD).</p>
<p><strong>MH-OR</strong> (Mantel &amp; Haenszel 1959; variance: Robins et al. 1986):<br>
<code>R_i = a_i d_i / N_i</code>,&ensp;
<code>S_i = b_i c_i / N_i</code><br>
<code>OR_MH = ΣR / ΣS</code></p>
<p><strong>MH-RR</strong> (Greenland &amp; Robins 1985):<br>
<code>R_i = a_i n₂ᵢ / N_i</code>,&ensp;
<code>S_i = c_i n₁ᵢ / N_i</code><br>
<code>RR_MH = ΣR / ΣS</code></p>
<p><strong>MH-RD</strong> (Greenland &amp; Robins 1985; variance: Sato et al. 1989):<br>
<code>w_i = n₁ᵢ n₂ᵢ / N_i</code>,&ensp;
<code>RD_i = a_i/n₁ᵢ − c_i/n₂ᵢ</code><br>
<code>RD_MH = Σ(wᵢ RD_i) / Σwᵢ</code></p>
<p>Heterogeneity Q is computed from inverse-variance weights against the
M-H estimate; I² is derived from Q in the usual way.</p>

<h4>Peto OR</h4>
<p>Applicable to OR only. A one-step estimator based on the difference
between observed and expected cell counts under the null:</p>
<p><code>E_i = n₁ᵢ (a_i+c_i) / N_i</code><br>
<code>V_i = n₁ᵢ n₂ᵢ (a_i+c_i)(b_i+d_i) / [N_i²(N_i−1)]</code><br>
<code>log OR_Peto = Σ(a_i − E_i) / ΣV_i</code></p>
<p>Heterogeneity Q for Peto uses the hypergeometric weights V_i:
<code>Q = Σ(a_i−E_i)²/V_i − (Σ(a_i−E_i))²/ΣV_i</code>.</p>

<h4>When to prefer M-H or Peto over inverse-variance</h4>
<ul>
  <li><strong>Sparse data / rare events:</strong> M-H and Peto avoid the
      finite-sample bias introduced by adding a continuity correction to
      zero cells. Both give valid estimates even when some cells are zero.</li>
  <li><strong>Small number of studies:</strong> M-H weights are less sensitive
      to extreme studies than IV weights when τ² is near zero.</li>
  <li><strong>Peto:</strong> most accurate when events are rare (&lt;10%
      event rate) and arm sizes are balanced. Can be substantially biased
      when events are common (&gt;20%) or arms are very unbalanced (n₁/n₂ &gt; 3);
      in those cases prefer M-H or an IV random-effects model.</li>
  <li><strong>Common events / high τ²:</strong> Inverse-variance random-effects
      models (REML, DL, PM) are more efficient and model genuine
      between-study heterogeneity explicitly.</li>
  <li><strong>Rare events with random effects:</strong> a <a href="#guide-glmm">GLMM</a> also works from the
      counts without a continuity correction and allows for heterogeneity. It is
      available for OR, not for RR or RD.</li>
</ul>

<p>Because M-H and Peto are fixed-effects methods, the results panel
omits the RE estimate, τ², and prediction interval when either is selected.
Sensitivity analyses (leave-one-out, estimator comparison) fall back to
DL inverse-variance weights and are labelled accordingly.</p>

<p><strong>Cochrane Handbook guidance:</strong> For binary outcomes, M-H is
the recommended default pooling method. Peto is reserved for rare-events
settings with balanced arms. Inverse-variance RE models are preferred when
τ² is substantial (I² &gt; 50%) regardless of event rate (Cochrane Handbook
§10.4, §16.3).</p>`,
        citations: [
          "Mantel, N., & Haenszel, W. (1959). Statistical aspects of the analysis of data from retrospective studies of disease. <em>Journal of the National Cancer Institute, 22</em>(4), 719–748.",
          "Greenland, S., & Robins, J. M. (1985). Estimation of a common effect parameter from sparse follow-up data. <em>Biometrics, 41</em>(1), 55–68.",
          "Robins, J. M., Breslow, N., & Greenland, S. (1986). Estimators of the Mantel-Haenszel variance consistent in both sparse data and large-strata limiting models. <em>Biometrics, 42</em>(2), 311–323.",
          "Yusuf, S., Peto, R., Lewis, J., Collins, R., & Sleight, P. (1985). Beta blockade during and after myocardial infarction: An overview of the randomized trials. <em>Progress in Cardiovascular Diseases, 27</em>(5), 335–371.",
          "Sato, T., Greenland, S., & Robins, J. M. (1989). On the variance estimator for the Mantel-Haenszel risk difference. <em>Biometrics, 45</em>(4), 1323–1324.",
          "Higgins, J. P. T., Thomas, J., Chandler, J., Cumpston, M., Li, T., Page, M. J., & Welch, V. A. (Eds.). (2023). <em>Cochrane Handbook for Systematic Reviews of Interventions</em> (version 6.4). Cochrane. §10.4 and §16.3.",
        ],
      },

      {
        id: "guide-glmm",
        title: "Generalized linear mixed model (GLMM)",
        body: `<p>A GLMM pools odds ratios (OR), incidence rate ratios (IRR), logit proportions
(PLO) or log incidence rates (IR) from the numbers of events themselves. Inverse-variance
pooling first calculates an estimate and a variance for each study, and then treats them
as normally distributed with a known variance. That is a poor approximation when events
are few. A GLMM uses the exact distribution of the counts instead, and needs no continuity
correction. To use it, choose <em>GLMM</em>, under
<em>Exact likelihood</em>, in the τ² list.</p>

<h4>When to use</h4>
<ul>
  <li>Events are rare, or some studies have zero cells (Stijnen et al. 2010).</li>
  <li>As a sensitivity analysis beside inverse-variance pooling.</li>
</ul>

<h4>The model</h4>
<p>The true effects of the studies are assumed to be normally distributed with mean μ
and variance τ², on the log scale (logit for PLO). μ and τ² are estimated by maximum
likelihood. Within a study the counts follow:</p>
<ul>
  <li><strong>OR:</strong> a noncentral hypergeometric distribution, given the size of
  each group and the total number of events.</li>
  <li><strong>IRR:</strong> a binomial distribution for the events in group 1, given the
  events in both groups together.</li>
  <li><strong>PLO:</strong> a binomial distribution.</li>
  <li><strong>IR:</strong> a Poisson distribution.</li>
</ul>
<p>In the R package metafor this is <code>rma.glmm()</code>, with
<code>model = "CM.EL"</code> for OR and IRR. metafor's default for OR and IRR is a
different model (with a separate baseline for each study), so its results differ from
the app's.</p>

<h4>Confidence interval and heterogeneity</h4>
<ul>
  <li>The CI can be normal (the default), t with k − 1 degrees of freedom, or profile
  likelihood. Knapp-Hartung is not available.</li>
  <li>If a few large studies dominate and τ² is estimated as 0, the normal interval can
  be far too narrow, and the profile likelihood interval much wider. Look at both.</li>
  <li>A profile likelihood interval can have no limit on a side (∞). It runs from the
  lowest to the highest value that the data do not reject, so in rare cases it includes
  values in between that they do reject.</li>
  <li><em>Q</em> is a likelihood ratio test, and the CI of τ² is a profile likelihood
  interval. <em>I</em>² uses the typical variance of the studies, which has a continuity
  correction where needed.</li>
</ul>

<h4>Studies and counts</h4>
<ul>
  <li>Studies that say nothing about the effect are left out of the pooled result: for OR,
  no events, or only events, in both groups, or an empty group; for IRR, no events in either
  group. For PLO
  and IR, studies without events are used. The results say how many were left out.</li>
  <li>The counts must be whole numbers.</li>
  <li>The estimate and CI of each study, in the table and forest plot, still have a
  continuity correction where needed. The pooled result does not use them.</li>
  <li>Studies get no weights. In the forest plot, larger markers mean more precise studies
  (1/variance, with a minimum size).</li>
</ul>

<h4>When there is no estimate</h4>
<ul>
  <li>The estimate is infinite: for example no events in the same group in every study
  (OR, IRR), or no events in any study (PLO, IR).</li>
  <li>Fewer than 2 studies say something about the effect.</li>
  <li>The model does not converge.</li>
</ul>

<h4>Other analyses</h4>
<ul>
  <li><strong>Also a GLMM:</strong> subgroups, leave-one-out, cumulative analysis and
  <a href="#guide-metaregression">meta-regression</a>. Each subgroup and each step has its own
  τ², and <em>Q</em><sub>between</sub> is a likelihood ratio test.</li>
  <li><strong>Inverse variance</strong>, because there is no GLMM version: influence
  diagnostics, the location-scale model (a meta-regression with scale moderators) and the τ² of
  the test of excess significance use ML; Baujat and GOSH plots are fixed-effect, as always;
  the estimator comparison shows every τ² estimator.</li>
  <li><strong>Unchanged</strong>, because they use each study's estimate and variance:
  the other bias tests, selection models, p-curve and p-uniform.</li>
  <li><strong>Not available:</strong> trim-and-fill, cluster-robust SE of the pooled result
  and of the meta-regression, RVE, three-level model, Bayesian analysis, radial plot, BLUPs,
  the τ² profile likelihood plot and the permutation test.</li>
</ul>

<h4>Advice for odds ratios</h4>
<p>Jackson et al. (2018) compared seven random-effects models for the OR, among them
inverse-variance pooling and the GLMM used here:</p>
<ul>
  <li>No single model is uniformly better than the others.</li>
  <li>The usual inverse-variance method was not markedly improved upon unless events were
  very rare (about 1% in the control group in their simulations), or, with the
  DerSimonian-Laird estimator, heterogeneity was extreme.</li>
  <li>Fit more than one model, as a sensitivity analysis, and choose the main one in
  advance.</li>
  <li>The GLMM used here performed well, but its computation could be fragile in the
  software they used. They therefore found it difficult to recommend for routine use, and
  a viable alternative only with statistical expertise. They also considered metafor's
  default model a viable alternative.</li>
  <li>τ² is hard to estimate with few studies or very rare events. They do not recommend
  any of their GLMMs unless at least 3 studies have an event. The app gives a result
  from 2 studies on.</li>
</ul>`,
        citations: [
          "Stijnen, T., Hamza, T. H., & Özdemir, P. (2010). Random effects meta-analysis of event outcome in the framework of the generalized linear mixed model with applications in sparse data. <em>Statistics in Medicine, 29</em>(29), 3046–3067.",
          "Jackson, D., Law, M., Stijnen, T., Viechtbauer, W., & White, I. R. (2018). A comparison of seven random-effects models for meta-analyses that estimate the summary odds ratio. <em>Statistics in Medicine, 37</em>(7), 1059–1085.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-cluster-robust",
        title: "Cluster-Robust Standard Errors",
        body: `<p>In education and psychology meta-analyses a single primary study often
contributes <em>multiple</em> effect sizes — for example, several outcomes,
subgroups, or follow-up time points. Treating those rows as independent
inflates the effective sample size and underestimates standard errors, because
within-study estimates share participants and thus share residual error.</p>

<p>The <strong>sandwich (cluster-robust) variance estimator</strong> corrects
for this dependency without requiring a full multivariate model. It replaces
the model-based SE with one that accumulates squared within-cluster weighted
residuals before combining them across clusters. The point estimate (pooled
effect μ̂) is unchanged; only the uncertainty estimate is affected.</p>

<h4>When clustering matters</h4>
<ul>
  <li>A single trial reports outcomes on multiple scales or subgroups and all
      rows appear in the same meta-analysis.</li>
  <li>Multiple papers from the same lab or cohort share participants.</li>
  <li>A dataset is constructed by selecting several contrasts from each study.</li>
</ul>
<p>If every row comes from a genuinely independent study, the cluster column
can be left blank and the usual model-based SE is used.</p>

<h4>How the sandwich estimator works</h4>
<p>Let <em>k</em> rows be grouped into <em>C</em> clusters. For a pooled-estimate
model (intercept only, design matrix <strong>X</strong> = <strong>1</strong><sub>k</sub>):</p>
<ol>
  <li>Fit the RE model as usual with weights w<sub>i</sub> = 1/(v<sub>i</sub> + τ²)
      to obtain μ̂ and residuals ê<sub>i</sub> = y<sub>i</sub> − μ̂.</li>
  <li>For each cluster c, compute the score contribution
      g<sub>c</sub> = Σ<sub>i∈c</sub> w<sub>i</sub> ê<sub>i</sub>.</li>
  <li>Meat: B = Σ<sub>c</sub> g<sub>c</sub>².</li>
  <li>Robust variance: V<sub>rob</sub> = B / W², where W = Σw<sub>i</sub>.</li>
  <li>Apply the small-sample correction: multiply by C / (C − 1).</li>
</ol>
<p>For meta-regression with a <em>p</em>-column design matrix, the formula
generalises to V<sub>rob</sub> = (X′WX)<sup>−1</sup> B (X′WX)<sup>−1</sup>
with g<sub>c</sub> a <em>p</em>-vector and B = Σ<sub>c</sub> g<sub>c</sub> g<sub>c</sub>′,
multiplied by C / (C − p), as in metafor's <code>robust()</code>. The CR1 estimator of
<code>clubSandwich</code> uses C / (C − 1) instead, so it is slightly smaller when p &gt; 1.</p>

<h4>Confidence intervals and degrees of freedom</h4>
<p>The robust CI and p-value use a t-distribution with C − p degrees of freedom
(p = 1 for the pooled estimate, p = number of regression coefficients for
meta-regression).</p>
<p>A robust SE can be missing (&ldquo;—&rdquo;). It is estimated from the residuals, so there is
none if the studies behind a coefficient have no residuals: all effects are equal, or the
reference category has only one study.</p>
<p><strong>Recommendation:</strong> prefer at least C ≥ 10 clusters. With
fewer clusters the t-correction may still under-cover; consider a sensitivity
analysis using Satterthwaite-corrected df from the
<code>clubSandwich</code> R package.</p>

<h4>All-singletons (HC-robust) case</h4>
<p>If every row has a distinct cluster ID the sandwich reduces to the HC1
heteroscedasticity-robust variance estimator. This is still valid and
slightly larger than the model-based SE when τ² &gt; 0. The results panel
labels this case explicitly as "HC-robust, not cluster-robust."</p>

<h4>Comparison with multivariate meta-analysis</h4>
<p>The sandwich estimator is a <em>marginal</em> correction: it does not model
the within-study covariance structure, so the point estimate is the same as
the standard RE model. Multivariate meta-analysis models the covariance
explicitly and can improve efficiency, but requires knowledge (or estimation)
of the within-study correlation matrix, which is rarely reported. The sandwich
approach requires no additional data and is robust to misspecification of the
covariance structure — a useful default when within-study correlations are
unknown.</p>

<h4>Limitations</h4>
<ul>
  <li>The point estimate μ̂ is unchanged by clustering; only the SE is
      corrected. If the clustering structure also biases the estimate
      (e.g. severe imbalance in cluster sizes), a multivariate model is
      more appropriate.</li>
  <li>With very few clusters (C &lt; 10) the t-correction may not fully
      restore nominal coverage; bootstrap methods or clubSandwich's
      Satterthwaite df are preferable in that regime.</li>
  <li>Not applicable to M-H/Peto methods, which do not use a WLS regression
      model. A note is shown in the results panel when these methods are
      selected alongside a cluster column.</li>
  <li>Not available for the pooled result or the meta-regression of a <a href="#guide-glmm">GLMM</a>.
      Tests that fit a regression of their own, such as Egger&rsquo;s test, still use the clusters.</li>
  <li>Bayesian analysis uses the posterior distribution directly and does
      not incorporate the sandwich correction.</li>
</ul>`,
        citations: [
          "Hedges, L. V., Tipton, E., & Johnson, M. C. (2010). Robust variance estimation in meta-regression with dependent effect size estimates. <em>Research Synthesis Methods, 1</em>(1), 39–65.",
          "Tipton, E. (2015). Small sample adjustments for robust variance estimation with meta-regression. <em>Psychological Methods, 20</em>(3), 375–393.",
          "Pustejovsky, J. E. (2022). <em>clubSandwich: Cluster-robust (sandwich) variance estimators with small-sample corrections</em>. R package version 0.5.10. https://CRAN.R-project.org/package=clubSandwich",
          "White, H. (1980). A heteroskedasticity-consistent covariance matrix estimator and a direct test for heteroskedasticity. <em>Econometrica, 48</em>(4), 817–838.",
        ],
      },

      {
        id: "guide-rve",
        title: "RVE (Robust Variance Estimation)",
        body: `<p><strong>Robust Variance Estimation (RVE)</strong> is a stand-alone pooled-effect
estimator for dependent effect sizes, proposed by Hedges, Tipton & Johnson (2010).
Unlike the cluster-robust SE (which post-hoc adjusts the standard error of a
conventional RE estimate), RVE uses a different WLS estimator whose weights are
derived from a working covariance model that explicitly represents the assumed
within-cluster correlation.</p>

<h4>Working covariance model</h4>
<p>For cluster <em>i</em> containing studies <em>j</em>, the working variance-covariance
matrix <strong>V</strong><sub>i</sub> has:</p>
<ul>
  <li>Diagonal: V<sub>i</sub>[j,j] = v<sub>j</sub> (sampling variance of study j)</li>
  <li>Off-diagonal: V<sub>i</sub>[j,k] = ρ · √(v<sub>j</sub> · v<sub>k</sub>)</li>
</ul>
<p>where ρ is the assumed within-cluster correlation (default 0.80, adjustable in
the RVE settings row). This is the <em>correlated effects</em> working model of
Hedges et al. (2010). The estimator is consistent regardless of whether this
model is correctly specified — the sandwich variance corrects for misspecification.</p>

<h4>Point estimator</h4>
<p>The Sherman-Morrison matrix-inversion identity gives a closed-form expression
for V<sub>i</sub><sup>−1</sup>. For cluster <em>i</em> with <em>k</em><sub>i</sub>
studies, define c<sub>i</sub> = (1 − ρ) + ρk<sub>i</sub> and w<sub>j</sub> = 1/v<sub>j</sub>:</p>
<pre>A<sub>i</sub> = (W<sub>i</sub> − ρS<sub>i</sub>²/c<sub>i</sub>) / (1 − ρ)     W<sub>i</sub> = Σw<sub>j</sub>,  S<sub>i</sub> = Σ√w<sub>j</sub>
b<sub>i</sub> = (WY<sub>i</sub> − ρS<sub>i</sub>·SY<sub>i</sub>/c<sub>i</sub>) / (1 − ρ)  WY<sub>i</sub> = Σw<sub>j</sub>y<sub>j</sub>, SY<sub>i</sub> = Σ√w<sub>j</sub>·y<sub>j</sub>
β̂  = Σb<sub>i</sub> / ΣA<sub>i</sub></pre>
<p>For meta-regression with <em>p</em> predictors, A<sub>i</sub> and b<sub>i</sub>
generalise to a p×p matrix and p-vector respectively, solved by matrix inversion.</p>

<h4>Sandwich (CR1) standard error</h4>
<p>The residual score for cluster <em>i</em> is
g<sub>i</sub> = (WXE<sub>i</sub> − ρ · S<sub>i</sub> · SE<sub>i</sub> / c<sub>i</sub>) / (1 − ρ),
where e<sub>j</sub> = y<sub>j</sub> − β̂ are residuals. The CR1 sandwich variance is:</p>
<pre>V̂(β̂) = m/(m−p) · Σg<sub>i</sub>² / (ΣA<sub>i</sub>)²</pre>
<p>Here m is the number of clusters and p the number of coefficients, so without moderators the factor is
m/(m−1). It is the factor of metafor's <code>robust()</code> and of robumeta.</p>
<p>df = m − p; a t-distribution with these degrees of freedom is used for the CI.
If all effects are equal there are no residuals, and so no SE (&ldquo;—&rdquo;).</p>

<h4>Comparison with cluster-robust SE</h4>
<table style="font-size:0.82rem;border-collapse:collapse;margin:8px 0">
  <tr><th style="text-align:left;padding:3px 10px 3px 0;border-bottom:1px solid var(--border)">Feature</th>
      <th style="padding:3px 10px;border-bottom:1px solid var(--border)">Cluster-robust SE</th>
      <th style="padding:3px 10px;border-bottom:1px solid var(--border)">RVE</th></tr>
  <tr><td style="padding:3px 10px 3px 0">Point estimate</td>
      <td style="padding:3px 10px">RE model (τ²-weighted)</td>
      <td style="padding:3px 10px">WLS with ρ-working weights</td></tr>
  <tr><td style="padding:3px 10px 3px 0">SE</td>
      <td style="padding:3px 10px">Post-hoc sandwich on RE</td>
      <td style="padding:3px 10px">Sandwich on RVE estimator</td></tr>
  <tr><td style="padding:3px 10px 3px 0">τ² required?</td>
      <td style="padding:3px 10px">Yes (REML/DL etc.)</td>
      <td style="padding:3px 10px">No</td></tr>
  <tr><td style="padding:3px 10px 3px 0">User parameter</td>
      <td style="padding:3px 10px">τ² method</td>
      <td style="padding:3px 10px">ρ (working correlation)</td></tr>
</table>

<h4>Sensitivity to ρ</h4>
<p>The point estimate and SE both depend on ρ. Hedges et al. (2010) recommend ρ = 0.80
as a conservative default. Run the analysis at several values (e.g. 0.20, 0.50, 0.80)
to assess sensitivity; if conclusions are stable across ρ, the choice is not critical.</p>

<h4>Meta-regression with RVE</h4>
<p>When moderator columns are present, RVE extends to meta-regression: the design
matrix X includes an intercept and all active moderators, and df = m − p where
p is the total number of coefficients. The results panel shows per-coefficient
estimates, SEs, t-statistics, and p-values under the RVE model.</p>
<p><strong>Limitation:</strong> only the CR1 small-sample correction is implemented.
The CR2 and CR3 corrections (Pustejovsky &amp; Tipton 2018) are not available; for
those, use the <em>clubSandwich</em> R package.</p>
<p>RVE is not available with a <a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Hedges, L. V., Tipton, E., & Johnson, M. C. (2010). Robust variance estimation in meta-regression with dependent effect size estimates. <em>Research Synthesis Methods, 1</em>(1), 39–65.",
          "Tipton, E. (2015). Small sample adjustments for robust variance estimation with meta-regression. <em>Psychological Methods, 20</em>(3), 375–393.",
        ],
      },

      {
        id: "guide-three-level",
        title: "Three-Level Meta-Analysis",
        body: `<p>The standard two-level random-effects model assumes all effect sizes are
independent. When a single primary study contributes multiple effect sizes
(e.g. several outcomes, time points, or subgroups), this assumption is violated
and estimates of heterogeneity can be inflated. <strong>Three-level meta-analysis</strong>
extends the model with an explicit variance component for within-study clustering,
separating heterogeneity into two sources.</p>

<h4>The three-level model</h4>
<p>Let <em>y</em><sub>ij</sub> denote the <em>j</em>-th observed effect in cluster
(study) <em>i</em>, and let <em>v</em><sub>ij</sub> be its known sampling variance.
The model is:</p>
<pre>y<sub>ij</sub> = μ + u<sub>i</sub> + e<sub>ij</sub> + ε<sub>ij</sub></pre>
<ul>
  <li><strong>μ</strong> — overall mean (the pooled estimate)</li>
  <li><strong>u<sub>i</sub></strong> ~ N(0, σ²<sub>between</sub>) — cluster-level random effect
      (level-3 variance: how much cluster means vary)</li>
  <li><strong>e<sub>ij</sub></strong> ~ N(0, σ²<sub>within</sub>) — within-cluster random effect
      (level-2 variance: how much true effects vary within a cluster)</li>
  <li><strong>ε<sub>ij</sub></strong> ~ N(0, v<sub>ij</sub>) — sampling error (known)</li>
</ul>
<p>The marginal covariance matrix for cluster <em>i</em> with
<em>k</em><sub>i</sub> studies is:</p>
<pre>Σ<sub>i</sub> = diag(v<sub>ij</sub> + σ²<sub>within</sub>) + σ²<sub>between</sub> · 1·1ᵀ</pre>
<p>This is a diagonal matrix plus a rank-1 update. The Sherman-Morrison identity
gives a closed-form inverse, so no matrix operations are required.</p>

<h4>Estimation (REML)</h4>
<p>Both variance components (σ²<sub>within</sub>, σ²<sub>between</sub>) are
estimated simultaneously by Restricted Maximum Likelihood (REML). The pooled
mean μ is concentrated out analytically (REML concentrated likelihood), reducing
optimisation to a 2-dimensional problem over (log σ²<sub>within</sub>,
log σ²<sub>between</sub>). BFGS is used for optimisation.</p>
<p>The pooled estimate μ̂ and its standard error then follow from the
estimated components, and inference uses a standard normal (z) distribution. The log-likelihood that is shown
has all its constants, as in metafor's <code>rma.mv()</code>. Do not compare one of REML with one of ML.</p>

<h4>Variance components and decomposed I²</h4>
<p>With a typical sampling variance v* = (k − 1) / (Σw − Σw² / Σw), where w = 1/v<sub>ij</sub> and k is the
number of effects (Higgins &amp; Thompson 2002). It is the same one as in the <a href="#guide-i2">ordinary I²</a>:</p>
<pre>I²<sub>within</sub>  = 100 · σ²<sub>within</sub>  / (σ²<sub>within</sub> + σ²<sub>between</sub> + v*)
I²<sub>between</sub> = 100 · σ²<sub>between</sub> / (σ²<sub>within</sub> + σ²<sub>between</sub> + v*)</pre>
<p>The remainder (100 − I²<sub>within</sub> − I²<sub>between</sub>) reflects
sampling error. A dominant I²<sub>between</sub> means cluster-mean differences
drive most heterogeneity; a dominant I²<sub>within</sub> means heterogeneity
is mainly within clusters.</p>

<h4>When to use three-level vs two-level</h4>
<table style="font-size:0.82rem;border-collapse:collapse;margin:8px 0">
  <tr><th style="text-align:left;padding:3px 10px 3px 0;border-bottom:1px solid var(--border)">Situation</th>
      <th style="padding:3px 10px;border-bottom:1px solid var(--border)">Recommended model</th></tr>
  <tr><td style="padding:3px 10px 3px 0">All effect sizes from independent studies</td>
      <td style="padding:3px 10px">Two-level RE (standard)</td></tr>
  <tr><td style="padding:3px 10px 3px 0">Multiple outcomes / time points per study; within-study correlation unknown</td>
      <td style="padding:3px 10px">Three-level or RVE</td></tr>
  <tr><td style="padding:3px 10px 3px 0">Multiple outcomes; within-study correlation known or estimable</td>
      <td style="padding:3px 10px">Multivariate meta-analysis</td></tr>
  <tr><td style="padding:3px 10px 3px 0">Correcting standard error only; point estimate unchanged</td>
      <td style="padding:3px 10px">Cluster-robust SE</td></tr>
</table>
<p>Three-level and RVE both handle dependent effects without requiring knowledge
of within-study correlations. Three-level explicitly models variance structure and
decomposes heterogeneity; RVE uses a working covariance and a sandwich SE, and can
accommodate meta-regression. Use three-level when the decomposition of I² is of
substantive interest.</p>

<h4>How to specify clusters</h4>
<p>Enter a <strong>Cluster ID</strong> for each study row in the input table.
Studies sharing the same non-blank Cluster ID are grouped into one cluster.
Studies with blank Cluster IDs are treated as singletons (their own cluster).
At least 3 studies in at least 2 clusters are required.</p>
<p>The Three-Level section appears automatically in the Results panel when any
study has a non-blank Cluster ID and the pooling method is not M-H/Peto or a
<a href="#guide-glmm">GLMM</a>.</p>

<h4>Limitations</h4>
<ul>
  <li>Inference is based on the z-distribution; with few clusters (&lt; 10)
      the t-distribution (as in RVE) may provide better small-sample coverage.</li>
  <li>The model assumes equal within-cluster variance across all clusters
      (homogeneous σ²<sub>within</sub>). Cluster-specific variances are not
      estimated.</li>
  <li>Not applicable to M-H/Peto pooling methods or a GLMM.</li>
</ul>`,
        citations: [
          "Van den Noortgate, W., López-López, J. A., Marín-Martínez, F., & Sánchez-Meca, J. (2013). Three-level meta-analysis of dependent effect sizes. <em>Behavior Research Methods, 45</em>(2), 576–594.",
          "Higgins, J. P. T., & Thompson, S. G. (2002). Quantifying heterogeneity in a meta-analysis. <em>Statistics in Medicine, 21</em>(11), 1539–1558.",
          "Cheung, M. W.-L. (2014). Modeling dependent effect sizes with three-level meta-analyses: A structural equation modeling approach. <em>Psychological Methods, 19</em>(2), 211–229.",
          "Konstantopoulos, S. (2011). Fixed effects and variance components estimation in three-level meta-analysis. <em>Research Synthesis Methods, 2</em>(1), 61–76.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

    ],
  },

  // ------------------------------------------------------------------ //
  // CI Methods                                                           //
  // ------------------------------------------------------------------ //
  {
    id: "ci-methods",
    heading: "Confidence Interval Methods",
    topics: [

      {
        id: "guide-ci-normal",
        title: "Normal (z) CI",
        body: `<p>Computes the confidence interval as estimate ± z* × SE, where z* is the
standard normal critical value (1.96 for 95% CI). Assumes the pooled
estimate is approximately normally distributed.</p>
<p><strong>Formula:</strong><br>
<code>CI = μ̂ ± 1.96 · SE</code></p>
<p>Valid for large k; can be anti-conservative (too narrow) when k is small
because uncertainty in τ² is not fully reflected.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-ci-kh",
        title: "Knapp-Hartung (KH) CI",
        body: `<p>Replaces the standard normal critical value with a t critical value
(df = k − 1) and rescales the standard error using the mean squared error
of the weighted regression. Produces wider, better-calibrated intervals
when k is small.</p>
<p><strong>Recommendation:</strong> Use KH when using REML and k &lt; 40.
Simulations consistently show better nominal coverage than the Normal (z) CI
for small k.</p>
<p><strong>Diagnostic:</strong> When KH is active, the model-fit line in the
meta-regression panel displays <em>s²</em>, the KH variance-inflation factor
(s² = RSS<sub>RE</sub> / df<sub>E</sub>). Values substantially above 1
indicate that observed residual variability exceeds what is expected under the
fitted model. Values below 1, which are common when τ² is estimated as 0, make the
standard errors smaller than those of the Normal (z) CI. As in metafor's
<code>test = "knha"</code>, s² is not raised to 1; compare with the Normal (z) CI
if s² is well below 1.</p>
<p>Not available with a <a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Knapp, G., & Hartung, J. (2003). Improved tests for a random effects meta-regression with a single covariate. <em>Statistics in Medicine, 22</em>(17), 2693–2710.",
          "IntHout, J., Ioannidis, J. P. A., & Borm, G. F. (2014). The Hartung-Knapp-Sidik-Jonkman method for random effects meta-analysis is straightforward and considerably outperforms the standard DerSimonian-Laird method. <em>BMC Medical Research Methodology, 14</em>, 25.",
        ],
      },

      {
        id: "guide-ci-t",
        title: "t-distribution CI",
        body: `<p>Uses a t-distribution with k − 1 degrees of freedom for the critical value
without the Knapp-Hartung SE rescaling. An intermediate option between
Normal and full KH adjustment.</p>
<p>Produces wider intervals than Normal (z) CI but narrower than KH.
Can be useful when you want to account for small-k degrees of freedom
without applying the full KH correction.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-ci-pl",
        title: "Profile Likelihood CI",
        body: `<p>Inverts the likelihood ratio test to find the set of μ values not rejected
at the 5% level. Produces asymmetric CIs that are better calibrated than
Wald CIs when k is small.</p>
<p><strong>Formula:</strong><br>
<code>{ μ : 2[L(μ̂, τ̂²) − L_p(μ)] ≤ 3.84 }</code><br>
where L_p(μ) is maximised over τ² for each fixed μ. Always uses ML
internally regardless of the selected τ² estimator.</p>
<p>Computationally more demanding but theoretically well-justified.
Appropriate when k is small and asymmetric evidence is expected.</p>
<p>Available with the REML and ML estimators and with a <a href="#guide-glmm">GLMM</a>. With a GLMM the
likelihood is that of the event counts, and a limit can be infinite (∞).</p>`,
        citations: [
          "Hardy, R. J., & Thompson, S. G. (1996). A likelihood approach to meta-analysis with random effects. <em>Statistics in Medicine, 15</em>(6), 619–629.",
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ //
  // Publication Bias                                                     //
  // ------------------------------------------------------------------ //
  {
    id: "pub-bias",
    heading: "Publication Bias",
    topics: [

      {
        id: "guide-funnel",
        title: "Funnel plot",
        body: `<p>A scatter plot of each study's effect size (x-axis) against a measure of
its precision (y-axis, typically SE or 1/SE). In the absence of bias,
studies should scatter symmetrically around the pooled estimate in an
inverted funnel shape — large, precise studies near the top and small,
imprecise studies forming the wide base.</p>
<p><strong>Interpreting asymmetry:</strong> A missing cluster of small studies
on one side suggests that small negative studies may be unpublished
(publication bias). However, funnel asymmetry can also arise from:</p>
<ul>
  <li>True heterogeneity (larger effects in smaller studies)</li>
  <li>Artefactual correlations between effect size and SE</li>
  <li>Selective reporting within studies</li>
  <li>Chance (especially for k &lt; 10)</li>
</ul>
<p>Formal tests (Egger, Begg, Harbord, Peters) supplement visual inspection.</p>`,
        citations: [
          "Sterne, J. A. C., Sutton, A. J., Ioannidis, J. P. A., Terrin, N., Jones, D. R., Lau, J., Carpenter, J., Rücker, G., Harbord, R. M., Schmid, C. H., Tetzlaff, J., Deeks, J. J., Peters, J., Macaskill, P., Schwarzer, G., Duval, S., Altman, D. G., Moher, D., & Higgins, J. P. T. (2011). Recommendations for examining and interpreting funnel plot asymmetry in meta-analyses of randomised controlled trials. <em>BMJ, 343</em>, d4002.",
        ],
      },

      {
        id: "guide-egger",
        title: "Egger's test",
        body: `<p>Regresses the standardised effect size (yᵢ/SEᵢ) on precision (1/SEᵢ).
A significant non-zero intercept indicates funnel-plot asymmetry.</p>
<p><strong>Formula:</strong><br>
<code>yᵢ/SEᵢ = a + b·(1/SEᵢ) + εᵢ</code><br>
The intercept a is tested against zero with a t-test (df = k − 2).</p>
<p><strong>Limitation:</strong> Has inflated Type I error for ratio measures
(OR, RR) because the effect size and SE share variance components. Use
Harbord's or Peters' test for binary outcomes.</p>
<p>Requires at least 10 studies for adequate power.</p>`,
        citations: [
          "Egger, M., Davey Smith, G., Schneider, M., & Minder, C. (1997). Bias in meta-analysis detected by a simple, graphical test. <em>BMJ, 315</em>(7109), 629–634.",
        ],
      },

      {
        id: "guide-binary-bias",
        title: "Binary-outcome regression tests (Harbord, Peters, Deeks, Rücker)",
        body: `<p>The standard Egger test has inflated Type I error for binary outcomes
(OR, RR) because the effect size and its standard error share variance
components — both depend on the same cell counts. Four specialised alternatives
address this.</p>

<h4>Harbord's test (Harbord et al., 2006)</h4>
<p>Score-based Egger variant for OR studies. For each 2×2 table (a, b, c, d),
computes the expected events E<sub>i</sub> = (a+b)(a+c)/N and the
hypergeometric variance V<sub>i</sub> = (a+b)(c+d)(a+c)(b+d) / (N²(N−1)),
then runs OLS regression:</p>
<p style="margin-left:1em"><code>z<sub>i</sub> = (a − E<sub>i</sub>) / √V<sub>i</sub> = α + β·√V<sub>i</sub> + ε<sub>i</sub></code></p>
<p>H₀: α = 0. A significant non-zero intercept indicates small-study effects.
Requires raw 2×2 cell counts.</p>

<h4>Peters' test (Peters et al., 2006)</h4>
<p>WLS regression of yᵢ on 1/N (inverse total sample size). For 2×2 tables the weights are
S·F/N, with S events and F non-events in both groups together; for other effect types they are 1/vᵢ:</p>
<p style="margin-left:1em"><code>yᵢ = α + β·(1/N<sub>i</sub>) + ε<sub>i</sub></code></p>
<p>H₀: β = 0: the slope is tested, because small-study effects make the effect depend on
sample size. The intercept α estimates the effect in a very large study, so it differs from 0 whenever
there is a real effect. Works with any effect type where N is available
(from a+b+c+d, n1+n2, or n). Preferred over Egger for OR and RR because
1/N is less correlated with yᵢ than 1/SE.</p>

<h4>Deeks' test (Deeks et al., 2005)</h4>
<p>Funnel-asymmetry test specifically for diagnostic accuracy (DOR) studies.
Uses the effective sample size ESS<sub>i</sub> = 4(a+c)(b+d)/N as the precision
surrogate, then runs weighted regression:</p>
<p style="margin-left:1em"><code>log(DOR<sub>i</sub>) = α + β·(1/√ESS<sub>i</sub>) + ε<sub>i</sub></code></p>
<p>with weights ESS<sub>i</sub>. H₀: β = 0: the slope is tested, and α estimates the
log DOR of a very large study. If any study has a zero cell, 0.5 is added to all cells
of all studies to calculate the DOR, as in the paper. Not appropriate for therapeutic OR/RR.</p>

<h4>Rücker's test (Rücker et al., 2008)</h4>
<p>Arcsine-based Egger variant. Applies the variance-stabilising arcsine
transformation to risk proportions, then runs OLS regression:</p>
<p style="margin-left:1em">
  y<sub>i</sub> = arcsin(√p<sub>1i</sub>) − arcsin(√p<sub>2i</sub>),&nbsp;
  se<sub>i</sub> = √(1/(4n<sub>1i</sub>) + 1/(4n<sub>2i</sub>))<br>
  <code>y<sub>i</sub>/se<sub>i</sub> = α + β·(1/se<sub>i</sub>) + ε<sub>i</sub></code>
</p>
<p>H₀: α = 0. Has better-controlled Type I error than Egger for binary outcomes
because the arcsine risk difference and its SE depend on different aspects
of the data than the log-OR. Requires raw 2×2 counts. Trials without events are included. This is the paper's
“AS-Egger” test.</p>
<p><strong>With τ² (“AS-Thompson”):</strong> the same effects, with a term for effects that vary between studies:</p>
<p style="margin-left:1em"><code>y<sub>i</sub> = α + β·se<sub>i</sub> + ε<sub>i</sub>, &nbsp;weights 1/(se<sub>i</sub>² + τ²)</code></p>
<p>H₀: β = 0, with a t distribution (k − 2 df). τ² is the moment estimator of Thompson &amp; Sharp (1999). The slope β
corresponds to the intercept α of AS-Egger. The authors prefer this version when effects vary, because AS-Egger then
finds asymmetry too often. Without heterogeneity it is too cautious, mostly with few studies. The two can differ a lot,
so choose one before looking at the results. Matches <code>regtest(model = "rma", method = "DL", test = "t")</code> in
metafor with arcsine effects, and <code>metabias(method.bias = "Thompson")</code> in the R package meta.</p>

<h4>Choosing a test</h4>
<ul>
  <li><strong>Therapeutic OR/RR studies:</strong> Harbord or Peters (both outperform Egger)</li>
  <li><strong>Diagnostic accuracy (DOR) studies:</strong> Deeks</li>
  <li><strong>General binary outcome, any scale:</strong> Rücker; with τ² if effects vary between studies</li>
  <li><strong>Cohort studies with very unequal groups:</strong> Egger, if effects are modest and events many; not Harbord</li>
  <li><strong>Non-binary effect types:</strong> Egger or FAT-PET</li>
</ul>
<p>With considerable heterogeneity most of these tests find asymmetry too often; Rücker's test with τ² holds up best in its
authors' simulations. Still look for the reasons
the results differ instead (Harbord et al., 2006).</p>
<p>All tests require k ≥ 3 valid studies with the necessary cell or sample-size
data. Harbord's test and Rücker's AS-Egger are on the intercept; Peters', Deeks' and AS-Thompson on the slope.</p>`,
        citations: [
          "Harbord, R. M., Egger, M., & Sterne, J. A. C. (2006). A modified test for small-study effects in meta-analyses of controlled trials with binary endpoints. <em>Statistics in Medicine, 25</em>(20), 3443–3457.",
          "Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., & Rushton, L. (2006). Comparison of two methods to detect publication bias in meta-analysis. <em>JAMA, 295</em>(6), 676–680.",
          "Deeks, J. J., Macaskill, P., & Irwig, L. (2005). The performance of tests of publication bias and other sample size effects in systematic reviews of diagnostic test accuracy was assessed. <em>Journal of Clinical Epidemiology, 58</em>(9), 882–893.",
          "Rücker, G., Schwarzer, G., & Carpenter, J. (2008). Arcsine test for publication bias in meta-analyses with binary outcomes. <em>Statistics in Medicine, 27</em>(5), 746–763.",
          "Thompson, S. G., & Sharp, S. J. (1999). Explaining heterogeneity in meta-analysis: A comparison of methods. <em>Statistics in Medicine, 18</em>(20), 2693–2708.",
        ],
      },

      {
        id: "guide-begg",
        title: "Begg's test",
        body: `<p>Rank correlation (Kendall's τ) between standardised effect sizes and their
variances. Tests whether small-study effects are correlated with effect
direction.</p>
<p>More conservative than Egger's test (lower power) but less sensitive to
outliers. Also requires at least 10 studies.</p>`,
        citations: [
          "Begg, C. B., & Mazumdar, M. (1994). Operating characteristics of a rank correlation test for publication bias. <em>Biometrics, 50</em>(4), 1088–1101.",
        ],
      },

      {
        id: "guide-trimfill",
        title: "Trim-and-Fill",
        body: `<p>Iteratively removes ('trims') asymmetric outlier studies from the funnel,
estimates the true effect centre, then imputes ('fills') the mirror-image
missing studies. Produces an adjusted pooled estimate.</p>
<p><strong>Algorithm:</strong> The asymmetric side is detected by regressing yi on
√vᵢ (a weighted Egger-type slope). Studies are sorted and k₀ are trimmed from
the larger side each iteration until k₀ stabilises. Filled studies are
mirror-images of the trimmed studies reflected across the converged centre.</p>
<p><strong>Three estimators for k₀</strong> (number of missing studies):</p>
<ul>
  <li><strong>L0</strong> (default) — Rank sum statistic:<br>
  Sᵣ = Σ positive signed ranks; k₀ = (4Sᵣ − k(k+1)) / (2k−1)</li>
  <li><strong>R0</strong> — Run test / gap statistic:<br>
  k₀ = (k − max rank on the smaller side) − 1.<br>
  Conservative: detects asymmetry only when the top ranks are entirely on
  one side with no gaps; often gives the smallest k₀.</li>
  <li><strong>Q0</strong> — Chi-square approximation:<br>
  k₀ = k − ½ − √(2k² − 4Sᵣ + ¼).<br>
  Uses the same Sᵣ as L0 but a different inversion; tends to give larger k₀.</li>
</ul>
<p>L0 and Q0 typically agree when asymmetry is moderate; R0 is more conservative.
All three are cross-validated against <code>metafor::trimfill()</code> 4.8-0.</p>
<p><strong>Important caveat:</strong> Trim-and-fill assumes asymmetry is caused
solely by publication bias. It may over-correct when asymmetry has other
causes (heterogeneous populations, outliers, or between-study design
differences). The adjusted estimate should be treated as a sensitivity
analysis, not as the primary estimate.</p>
<p>Not available with Mantel-Haenszel, Peto or a <a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Duval, S., & Tweedie, R. (2000). Trim and fill: A simple funnel-plot-based method of testing and adjusting for publication bias in meta-analysis. <em>Biometrics, 56</em>(2), 455–463.",
          "Duval, S. (2005). The trim and fill method. In H. R. Rothstein, A. J. Sutton, & M. Borenstein (Eds.), <em>Publication Bias in Meta-Analysis: Prevention, Assessment and Adjustments</em>. Wiley.",
        ],
      },

      {
        id: "guide-fatpet",
        title: "FAT-PET Regression",
        body: `<p>The Funnel Asymmetry Test (FAT) regresses the effect size on its standard
error; a significant slope indicates asymmetry. The Precision Effect Test
(PET) intercept estimates the effect corrected for small-study bias.</p>
<p><strong>Formula:</strong><br>
<code>yᵢ = β₀ + β₁·SEᵢ + εᵢ</code> (WLS, weights = 1/vᵢ)<br>
FAT: H₀: β₁ = 0. PET: the intercept β₀ at SEᵢ = 0.</p>
<p>Requires sufficient variation in study precision to be informative.
Closely related to Egger's test but uses unstandardised effect sizes.</p>`,
        citations: [
          "Stanley, T. D., & Doucouliagos, H. (2014). Meta-regression approximations to reduce publication selection bias. <em>Research Synthesis Methods, 5</em>(1), 60–78.",
        ],
      },

      {
        id: "guide-petpeese",
        title: "PET-PEESE",
        body: `<p>PET-PEESE is a two-stage bias-correction procedure. Stage 1 runs FAT-PET
(WLS of effect on SE). If PET is significant (its intercept, one-sided p &lt; .10), there is evidence of
a real effect, and Stage 2 — PEESE — replaces the predictor with variance (vᵢ):</p>
<p><strong>PEESE formula:</strong><br>
<code>yᵢ = γ₀ + γ₁·vᵢ + εᵢ</code> (WLS, weights = 1/vᵢ)<br>
The intercept γ₀ is the bias-corrected effect at infinite precision (vᵢ → 0).</p>
<p>When there is a real effect, PET corrects too much and PEESE is less biased. When PET is
not significant, the PET intercept is reported instead. FAT, the test for bias, plays no part in this choice.
The level is the one Stanley (2017) recommends. The one-sided p is half the PET p shown if PET points the same way as
the fixed-effect estimate. The funnel plot shows the FAT-PET line (orange)
and PEESE curve (green); the active estimate is highlighted.</p>
<p><strong>Limits</strong> (Stanley, 2017): not reliable when I² is above 80%, when all studies are small, or with
about 20 or fewer studies, where PET often misses a small real effect.</p>`,
        citations: [
          "Stanley, T. D., & Doucouliagos, H. (2014). Meta-regression approximations to reduce publication selection bias. <em>Research Synthesis Methods, 5</em>(1), 60–78.",
          "Stanley, T. D. (2017). Limitations of PET-PEESE and other meta-analysis methods. <em>Social Psychological and Personality Science, 8</em>(5), 581–591.",
          "Stanley, T. D. (2008). Meta-regression methods for detecting and estimating empirical effects in the presence of publication selection. <em>Oxford Bulletin of Economics and Statistics, 70</em>(1), 103–127.",
        ],
      },

      {
        id: "guide-fsn",
        title: "Fail-Safe N (Rosenthal)",
        body: `<p>The number of unpublished null-result studies that would be needed to
reduce the pooled p-value to non-significance (p &gt; .05). Rosenthal's
rule of thumb: FSN &gt; 5k + 10 suggests robustness.</p>
<p><strong>Limitation:</strong> Widely criticised for being too lenient —
FSN can be very large even when the evidence base is fragile. Trim-and-fill
and selection models are generally preferred as they also adjust the point
estimate.</p>
<p>The direction of the effect does not matter: Rosenthal's sum of z-values is squared, and Orwin's
fail-safe N uses the size of the effect. Studies in opposite directions do cancel out in both.</p>`,
        citations: [
          "Rosenthal, R. (1979). The file drawer problem and tolerance for null results. <em>Psychological Bulletin, 86</em>(3), 638–641.",
          "Becker, B. J. (2005). Failsafe N or file-drawer number. In H. R. Rothstein, A. J. Sutton, & M. Borenstein (Eds.), <em>Publication bias in meta-analysis</em> (pp. 111–125). Wiley.",
        ],
      },

      {
        id: "guide-tes",
        title: "Test of Excess Significance (TES)",
        body: `<p>Ioannidis &amp; Trikalinos (2007) test whether the number of statistically
significant studies (O) exceeds the number expected (E) from the power of the
studies.</p>

<h4>Expected power</h4>
<p>The true effects are assumed to follow a normal distribution with the fixed-effect
estimate μ̂<sub>FE</sub> as mean and the model's τ² as variance (Stanley et al., 2021).
With a <a href="#guide-glmm">GLMM</a>, τ² comes from inverse-variance pooling with ML.
The fixed-effect estimate is used because selective reporting inflates the
random-effects estimate more (Ioannidis, 2013). The expected power of a study with
standard error SEᵢ (two-tailed, α = 0.05) is then:</p>
<p style="margin-left:1em">
  <code>powerᵢ = Φ((μ̂ − 1.96·SEᵢ)/√(SEᵢ² + τ²)) + Φ((−μ̂ − 1.96·SEᵢ)/√(SEᵢ² + τ²))</code>
</p>
<p>E = Σ powerᵢ. With τ² = 0 this is the ordinary power to detect μ̂. The test is not
available for Mantel-Haenszel and Peto, which do not estimate τ².</p>

<h4>p-value</h4>
<p>p is the exact probability of at least O significant studies, given these powers.
It is one-sided (Francis, 2013). The original paper uses a χ² or binomial test with a
two-tailed p.</p>

<h4>Interpretation</h4>
<ul>
  <li><strong>p &lt; 0.10:</strong> more significant studies than expected, a warning
  sign of selective reporting or p-hacking.</li>
  <li><strong>p ≥ 0.10 does not rule out bias.</strong> Power is low with few studies.
  Bias also inflates μ̂ and τ², which raises E and can hide the excess, above all
  when the true effect is close to zero.</li>
  <li><strong>O = 0:</strong> the test says nothing.</li>
  <li><strong>Heterogeneity:</strong> explain it first, for example with subgroups.
  Averaging over τ² keeps ordinary heterogeneity from looking like bias, but assumes
  normally distributed true effects. With many studies of very different size, false
  alarms can slightly exceed 10%.</li>
</ul>
<p>Checked against <code>metafor::tes(yi, vi, theta, tau2, test="exact")</code> with the
fixed-effect estimate as <code>theta</code>. Given a random-effects model, metafor uses that
model's estimate instead, so its result differs.</p>`,
        citations: [
          "Ioannidis, J. P. A., & Trikalinos, T. A. (2007). An exploratory test for an excess of significant findings. <em>Clinical Trials, 4</em>(3), 245–253.",
          "Francis, G. (2013). Replication, statistical consistency, and publication bias. <em>Journal of Mathematical Psychology, 57</em>(5), 153–169.",
          "Ioannidis, J. P. A. (2013). Clarifications on the application and interpretation of the test for excess significance and its extensions. <em>Journal of Mathematical Psychology, 57</em>(5), 184–187.",
          "Stanley, T. D., Doucouliagos, H., Ioannidis, J. P. A., & Carter, E. C. (2021). Detecting publication selection bias through excess statistical significance. <em>Research Synthesis Methods, 12</em>(6), 776–795.",
        ],
      },

      {
        id: "guide-waap-wls",
        title: "WAAP-WLS",
        body: `<p>WAAP-WLS (Weighted Average of Adequately Powered studies; Stanley,
Doucouliagos &amp; Ioannidis 2017) is a publication-bias–corrected point estimate that
restricts pooling to studies with sufficient statistical power.</p>

<h4>Algorithm</h4>
<ol>
  <li><strong>WLS estimate (θ̂<sub>WLS</sub>):</strong> compute the standard
  fixed-effect (inverse-variance) pooled estimate using all k studies.</li>
  <li><strong>Power screen:</strong> for each study, compute the two-tailed
  power to detect |θ̂<sub>WLS</sub>| using the study's own standard error:
  <p style="margin-left:1em">
    <code>powerᵢ = Φ(|θ̂<sub>WLS</sub>|/SEᵢ − 1.96) + Φ(−1.96 − |θ̂<sub>WLS</sub>|/SEᵢ)</code>
  </p>
  Studies with power ≥ 80% are <em>adequately powered</em>.</li>
  <li><strong>WAAP:</strong> run WLS on the adequately powered subset. If fewer than
  two studies clear 80%, use all studies.</li>
</ol>
<p>Both steps use <em>unrestricted</em> weighted least squares: the estimate is the
inverse-variance mean, and its standard error is multiplied by √(Q / (k − 1)), so it
grows (or shrinks) with the observed spread of the effects. A fixed-effect standard error
would ignore heterogeneity and give intervals that are much too narrow.</p>

<h4>Displayed values</h4>
<ul>
  <li><strong>Estimate and CI:</strong> the WAAP point estimate and its interval from a
  t-distribution with one degree of freedom fewer than the number of studies used. When fallback
  applies, the estimate equals the FE estimate, but the interval is different.</li>
  <li><strong>k<sub>adequate</sub>:</strong> number of studies retained after
  the power filter. Shown as a fraction of k (e.g. "4/13").</li>
  <li><strong>(fallback)</strong> label appears when k<sub>adequate</sub> is 0 or 1.</li>
</ul>

<h4>Interpretation</h4>
<p>A WAAP estimate close to zero while the RE estimate is large suggests
publication bias is inflating the pooled effect: the high-power studies
(which are harder to suppress) support a weaker effect. When kAdequate is
2, the interval has only one degree of freedom and will be very wide.</p>
<p>Limitation: the power screen uses the WLS estimate itself as the
hypothesised effect — a circular dependency that may over-select studies
in the presence of heterogeneity. WAAP-WLS works best for a fixed true
effect with publication bias driven by significance thresholds.</p>
<p>Checked against R's <code>lm()</code> on the studies selected.</p>`,
        citations: [
          "Stanley, T. D., Doucouliagos, H., & Ioannidis, J. P. A. (2017). Finding the power to reduce publication bias. <em>Statistics in Medicine, 36</em>(10), 1580–1598.",
          "Stanley, T. D., & Doucouliagos, H. (2017). Neither fixed nor random: Weighted least squares meta-regression. <em>Research Synthesis Methods, 8</em>(1), 19–42.",
        ],
      },

      {
        id: "guide-hc",
        title: "Henmi-Copas Bias-Robust CI",
        body: `<p>Henmi &amp; Copas (2010) propose a confidence interval for the overall
effect that is robust to potential publication bias. Unlike the standard
random-effects CI (which assumes the observed studies are a representative
sample), the Henmi-Copas CI accounts for the possibility that studies are
selected on the basis of their statistical significance.</p>

<h4>How it works</h4>
<p>The method fixes τ² at the DerSimonian-Laird (DL) estimate and uses
fixed-effect weights wᵢ = 1/vᵢ. The point estimate is the fixed-effect
weighted mean μ̂<sub>FE</sub> — the same as the standard FE estimate.</p>
<p>The CI half-width is u₀ × SE where:</p>
<ul>
  <li><strong>SE</strong> = √[(τ²W₂ + 1)/W₁] — the RE-adjusted standard error</li>
  <li><strong>u₀ = SDR × t₀</strong> where SDR = √(1 + τ²W₂) and t₀ is solved
  by numerical integration over the conditional distribution of the
  heterogeneity statistic Q given the ratio R</li>
  <li><strong>W₁ = Σwᵢ, W₂ = Σwᵢ²/W₁</strong></li>
</ul>
<p>t₀ is found by solving:</p>
<p style="margin-left:1em">
  <code>∫<sub>t₀</sub><sup>∞</sup> P(F ≤ f(r/t₀)) · φ(r) dr = α/2</code>
</p>
<p>where F ~ Gamma(shape, scale) with parameters that depend on the
conditional moments of Q, φ is the standard normal density, and f is a
monotone function of the ratio r/t₀. This integral is computed
numerically (composite Simpson's rule).</p>

<h4>Key properties</h4>
<ul>
  <li><strong>Always uses DL τ²</strong> regardless of the selected τ²
  estimator — to match the method's original derivation.</li>
  <li><strong>Centred at FE estimate</strong>, not the RE estimate.</li>
  <li><strong>Wider than the standard RE CI</strong> when there is evidence
  of small-study effects (funnel asymmetry); approximately equal when
  the funnel is symmetric.</li>
  <li>t₀ &lt; z<sub>α/2</sub> (= 1.96 for 95% CI) when bias is suspected;
  the enlarged u₀ = SDR × t₀ compensates to widen the CI.</li>
</ul>

<h4>Interpretation</h4>
<p>If the HC CI excludes zero but the standard RE CI also excludes zero,
the result is robust to publication bias. If the HC CI includes zero
while the RE CI excludes it, publication bias may explain the apparent
effect. As a sensitivity analysis, it complements rather than replaces
the standard RE analysis.</p>
<p><strong>Output:</strong> The bias-robust point estimate, its CI, and the DL τ²
used internally are reported in the publication-bias table. The τ² value
reflects the heterogeneity assumption baked into the HC correction, not the
τ² from the main analysis estimator.</p>
<p>Matched against <code>metafor::hc()</code> to ≤ 0.005.</p>`,
        citations: [
          "Henmi, M., & Copas, J. B. (2010). Confidence intervals for random effects meta-analysis and robustness to publication bias. <em>Statistics in Medicine, 29</em>(29), 2969–2983.",
        ],
      },

      {
        id: "guide-pcurve",
        title: "P-curve",
        body: `<p>P-curve (Simonsohn, Nelson &amp; Simmons, 2014) examines the distribution
of statistically significant p-values (p &lt; .05) across studies. When studies
test a true effect, significant p-values should be right-skewed — concentrated
near zero. A flat or left-skewed distribution is consistent with p-hacking or
the absence of a true effect.</p>
<p><strong>What is plotted:</strong> The proportion of significant studies falling
in each 0.01-wide bin (0–.01, .01–.02, …, .04–.05), with two reference lines:</p>
<ul>
  <li><strong>Null line (20%)</strong> — expected proportion under the null
  hypothesis of no true effect (each bin equally likely).</li>
  <li><strong>33%-power line</strong> — expected distribution if studies have 33%
  power, used as the "low evidential value" benchmark.</li>
</ul>
<p><strong>Two formal tests</strong>, each on the full p-curve (p &lt; .05) and on the
half p-curve (p &lt; .025), combining studies with Stouffer's method:</p>
<ul>
  <li><strong>Right-skew test</strong> (H₀: no effect) — a negative Z means more
  right-skewed than expected with no effect, which suggests evidential value.</li>
  <li><strong>Flatness test</strong> (H₀: 33% power) — a negative Z means flatter than
  expected at 33% power, which suggests that evidential value is lacking.</li>
</ul>
<p>The half p-curve ignores results just below .05, so it is less easily fooled by
p-hacking. The binomial tests compare the share of p-values below .025 with the share
expected with no effect (50%) and at 33% power.</p>
<p><strong>Verdict</strong> (the first rule is from Simonsohn, Simmons &amp; Nelson, 2015, the second from the authors'
p-curve app, version 4):</p>
<ul>
  <li><strong>Evidential value</strong> — right-skew test p &lt; .05 for the half curve, or
  p &lt; .10 for both the half and the full curve. With no true effect this happens in about
  6% of cases.</li>
  <li><strong>No evidential value</strong> — flatness test p &lt; .05 for the full curve, or
  p &lt; .10 for both the half curve and the binomial test.</li>
  <li><strong>Inconclusive</strong> — neither. <strong>Insufficient data</strong> — fewer than
  3 significant studies.</li>
</ul>
<p><strong>P-values used:</strong> they come from each study's effect and standard error, using
the normal distribution and ignoring the sign of the effect. The authors' own app uses the
reported t, F or χ² statistics, so results can differ slightly for small studies.</p>
<p><strong>Important limitation:</strong> P-curve uses only significant studies;
studies with p ≥ .05 are excluded. If the literature is severely publication-biased,
the curve may still appear right-skewed even when the effect is inflated. Use
alongside other bias tests rather than in isolation.</p>`,
        citations: [
          "Simonsohn, U., Nelson, L. D., & Simmons, J. P. (2014). P-curve: A key to the file-drawer. <em>Journal of Experimental Psychology: General, 143</em>(2), 534–547.",
          "Simonsohn, U., Simmons, J. P., & Nelson, L. D. (2015). Better p-curves: Making p-curve analysis more robust to errors, fraud, and ambitious p-hacking, a reply to Ulrich and Miller (2015). <em>Journal of Experimental Psychology: General, 144</em>(6), 1146–1152.",
        ],
      },

      {
        id: "guide-puniform",
        title: "P-uniform",
        body: `<p>P-uniform (van Assen, van Aert &amp; Wicherts, 2015) estimates an effect size
corrected for publication bias. It uses the fact that the p-values of significant studies,
given that they are significant, are uniformly distributed at the true effect.</p>
<p>Results match the method "P" of the authors' R package <em>puniform</em>.</p>
<p><strong>Which studies are used:</strong> significant studies (p &lt; .05) with an effect in the
direction of the fixed-effect estimate. Significant results in the opposite direction are left
out, as the authors recommend, and their number is shown. If there are many, p-uniform is not
a good choice.</p>
<p><strong>Key quantities:</strong></p>
<ul>
  <li><strong>Estimate</strong> — the effect size at which the conditional p-values average
  0.5. It can be far from zero in the opposite direction when most p-values are just below .05;
  the authors suggest setting it to zero when the average significant p-value is above .025.</li>
  <li><strong>Confidence interval</strong> — the effect sizes for which the sum of the conditional
  p-values is within the central part (for example 95%) of its exact distribution. It follows the
  level chosen in the settings.</li>
  <li><strong>Significance test</strong> (H₀: no effect) — a small p means the corrected effect
  differs from zero.</li>
  <li><strong>Publication-bias test</strong> (H₀: the fixed-effect estimate of all studies is the
  true effect) — a small p means that estimate is inflated.</li>
</ul>
<p><strong>Comparison with p-curve:</strong> Both use only significant studies. P-uniform also
gives a corrected estimate and CI; p-curve only tests for evidential value.</p>
<p><strong>Limitations:</strong> It assumes one common true effect: with substantial heterogeneity
(I² of 50% or more; van Aert et al., 2016) it overestimates the average effect. It also assumes that all significant results are equally
likely to be published. Tests are flagged only with at least 3 significant studies. P-uniform* is
a different, later method that also uses non-significant studies; it is not available here.</p>`,
        citations: [
          "van Assen, M. A. L. M., van Aert, R. C. M., & Wicherts, J. M. (2015). Meta-analysis using effect size distributions of only statistically significant studies. <em>Psychological Methods, 20</em>(3), 293–309.",
          "van Aert, R. C. M., Wicherts, J. M., & van Assen, M. A. L. M. (2016). Conducting meta-analyses based on p values: Reservations and recommendations for applying p-uniform and p-curve. <em>Perspectives on Psychological Science, 11</em>(5), 713–729.",
        ],
      },

      {
        id: "guide-selection-model",
        title: "Selection model (Vevea-Hedges)",
        body: `<p>Selection models (Vevea &amp; Hedges, 1995) directly model the publication
process by assuming studies are selected with probability proportional to a
weight function ω(p) that depends on the study's p-value. Studies in the most
significant interval (p ≤ .025 for one-sided) receive weight ω = 1; less
significant studies receive relative weights ω &lt; 1.</p>
<p><strong>Two modes:</strong></p>
<ul>
  <li><strong>MLE mode</strong> — the ω weights are estimated jointly with μ and
  τ² by maximum likelihood (BFGS optimisation). A likelihood-ratio test (LRT)
  compares the selection model to an unweighted RE model. Requires at least
  k ≥ K + 2 studies, where K = 6 is the number of p-value intervals.</li>
  <li><strong>Sensitivity mode</strong> — ω is held fixed at a pattern you choose
  and only μ and τ² are estimated. Requires k ≥ 3.</li>
</ul>
<p><strong>Fixed weights:</strong> the app offers the four functions of Vevea &amp;
Woods (2005, Table 1): moderate and severe selection, each one- and two-sided.
The authors call them examples that "should not be regarded as canonical" and advise
trying several. With <em>Custom</em> you enter your own cutpoints and one weight per
interval; the first weight must be 1.</p>
<p><strong>Typing cutpoints and weights:</strong> separate the numbers with commas and
write decimals with a point. A last cutpoint of 1 may be left out. A list that cannot
be used is never shortened or corrected: the selection model then gives no results,
and the field, the panel and the reports say why.</p>
<p><strong>One- or two-sided:</strong> one-sided selection favours significant results
in one direction. By default this is the direction of the unadjusted pooled estimate;
set <em>Favoured effects</em> if you expect the opposite, for example when harmful
effects are more likely to be published. Two-sided selection favours significant
results in either direction. The authors state that most estimated weight functions
look one-sided.</p>
<p><strong>P-value intervals in MLE mode (default):</strong><br>
p ≤ .025, .025–.05, .05–.10, .10–.25, .25–.50, .50–1.0</p>
<p><strong>Interpretation with fixed weights:</strong> the weights are assumed, not
estimated, so a lower μ is not evidence of publication bias. Look at how much μ moves:
if it hardly changes under severe selection, bias of that kind is unlikely to explain
the result. The confidence interval holds only if the weights are correct; Vevea &amp;
Woods advise against reporting standard errors for these estimates.</p>
<p><strong>Interpretation in MLE mode:</strong> the LRT tests whether estimated
weights fit better than equal weights (no selection).</p>
<p><strong>Limitations:</strong> The model assumes the same selection function
operates across all studies and that p-values are the sole driver of publication
decisions. With small k the ω parameters may not be well-identified; use
sensitivity mode in that case.</p>`,
        citations: [
          "Vevea, J. L., & Hedges, L. V. (1995). A general linear model for estimating effect size in the presence of publication bias. <em>Psychometrika, 60</em>(3), 419–435.",
          "Vevea, J. L., & Woods, C. M. (2005). Publication bias in research synthesis: Sensitivity analysis using a priori weight functions. <em>Psychological Methods, 10</em>(4), 428–443.",
        ],
      },

      {
        id: "guide-sel-halfnorm",
        title: "Half-normal selection model",
        body: `<p>The half-normal selection model (Preston et al., 2004) lets the
probability of publication fall smoothly with the p-value:</p>
<p style="margin-left:1.5em"><em>w(p; δ) = e<sup>−δp²</sup></em></p>
<p>where δ ≥ 0 is estimated by maximum likelihood alongside μ and τ². This is
metafor's <code>type="halfnorm"</code>.</p>
<ul>
  <li><strong>δ = 0</strong> — no selection (reduces to the standard RE model).</li>
  <li><strong>δ &gt; 0</strong> — studies with larger p-values are less likely to
  be published. The curve is flat near p = 0, so small differences between
  significant p-values matter little.</li>
</ul>
<p><strong>Inference:</strong> a likelihood ratio test (LRT) against the
unweighted RE model (H₀: δ = 0) with χ²(1). The CI for μ̂ is ±z × SE, with z for
the chosen level (1.96 at 95%).</p>
<p><strong>If δ̂ = 0</strong>, the data show no selection of this kind and μ̂ equals
the unadjusted estimate. Its CI is wider, because δ is still uncertain.</p>
<p><strong>With few studies</strong> the likelihood can have several maxima. The app
searches widely and reports the highest, which other software may miss. An
estimate far from the data, with a very wide CI, means that the data cannot
separate selection from the true effect. Requires k ≥ 4, but many more are
needed for a useful estimate.</p>`,
        citations: [
          "Preston, C., Ashby, D., & Smyth, R. (2004). Adjusting for publication bias: Modelling the selection process. <em>Journal of Evaluation in Clinical Practice, 10</em>(2), 313–322.",
        ],
      },

      {
        id: "guide-sel-power",
        title: "Power selection model",
        body: `<p>The power selection model uses a simple polynomial weight function:</p>
<p style="margin-left:1.5em"><em>w(p; δ) = (1 − p)<sup>δ</sup></em></p>
<p>where δ ≥ 0 is estimated jointly with μ and τ² by ML (metafor
<code>type="power"</code>).</p>
<ul>
  <li><strong>δ = 0</strong> — uniform weight (no selection).</li>
  <li><strong>δ &gt; 0</strong> — less weight on studies with larger p-values;
  weight decreases as a power of (1 − p).</li>
</ul>
<p><strong>Interpretation:</strong> δ̂ reflects how steeply the probability of
being observed falls as p increases. A LRT against the unweighted RE model
(H₀: δ = 0) provides a formal test of selection. As in metafor, p-values are
kept between 0.00001 and 0.99999. Requires k ≥ 4.</p>`,
        citations: [
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-sel-negexp",
        title: "Negative exponential selection model",
        body: `<p>The negative exponential selection model uses an exponential weight
function in p directly:</p>
<p style="margin-left:1.5em"><em>w(p; δ) = e<sup>−δp</sup></em></p>
<p>where δ ≥ 0 (metafor <code>type="negexp"</code>).</p>
<ul>
  <li><strong>δ = 0</strong> — uniform weight.</li>
  <li><strong>δ &gt; 0</strong> — studies with small p-values (significant
  results) are relatively more likely to be published; the penalty for large
  p is exponential in p rather than in p² (cf. half-normal).</li>
</ul>
<p>LRT against the unweighted RE model (H₀: δ = 0) has χ²(1) distribution.
Requires k ≥ 4.</p>`,
        citations: [
          "Preston, C., Ashby, D., & Smyth, R. (2004). Adjusting for publication bias: Modelling the selection process. <em>Journal of Evaluation in Clinical Practice, 10</em>(2), 313–322.",
        ],
      },

      {
        id: "guide-sel-beta",
        title: "Beta selection model",
        body: `<p>The beta selection model uses an unnormalised beta density as the weight
function (metafor <code>type="beta"</code>):</p>
<p style="margin-left:1.5em"><em>w(p; a, b) = p<sup>a−1</sup>(1−p)<sup>b−1</sup></em></p>
<p>Both shape parameters a &gt; 0 and b &gt; 0 are estimated jointly with μ and
τ² by ML. This is the most flexible of the four continuous weight functions and
can represent a wider range of selection mechanisms.</p>
<ul>
  <li><strong>a = 1, b = 1</strong> — uniform weight (no selection).</li>
  <li><strong>a = 1, b &gt; 1</strong> — weight decreases with p (power-type
  selection favouring small p).</li>
  <li><strong>a &gt; 1, b = 1</strong> — weight increases with p (unusual;
  publication of null results preferred).</li>
</ul>
<p><strong>LRT</strong> against the unweighted RE model (H₀: a = 1, b = 1)
has χ²(2) distribution (two free parameters). SE of â and b̂ from the
numerical Hessian. As in metafor, p-values are kept between 0.00001 and 0.99999
and the shapes between 0.00001 and 100. Requires k ≥ 4.</p>
<p><strong>With few studies</strong> this model often has several maxima and can give
extreme estimates with very wide CIs. The app reports the highest maximum it
finds. Prefer a simpler model if that happens.</p>`,
        citations: [
          "Citkowicz, M., & Vevea, J. L. (2017). A parsimonious weight function for modeling publication bias. <em>Psychological Methods, 22</em>(1), 28–41.",
        ],
      },

    ],
  },

  // ------------------------------------------------------------------ //
  // Subgroup Analysis & Meta-regression                                  //
  // ------------------------------------------------------------------ //
  {
    id: "subgroup-regression",
    heading: "Subgroup Analysis & Meta-regression",
    topics: [

      {
        id: "guide-subgroup",
        title: "Subgroup analysis",
        body: `<p>Subgroup analysis partitions studies into named groups (entered in the
Group column of the data table) and fits a separate random-effects model
within each group. It addresses the question: does the average effect
differ across levels of a categorical study characteristic?</p>
<p><strong>Between-group test:</strong> Cochran's Q is decomposed into
within-group (Q<sub>within</sub>) and between-group (Q<sub>between</sub>)
components. Q<sub>between</sub> follows a χ² distribution with G − 1
degrees of freedom under the null of equal group means, where G is the
number of groups.</p>
<p><code>Q<sub>between</sub> = Q<sub>total</sub> − Σ Q<sub>g</sub></code><br>
(computed on the pooled study set, not re-pooling within groups)</p>
<p><strong>Interpretation:</strong> A significant Q<sub>between</sub>
(p &lt; .05) suggests the subgroup variable moderates the effect. However,
subgroup analyses are exploratory unless pre-registered; multiple comparisons
across many categorical variables inflate the Type I error rate.</p>
<p><strong>Limitation of assumed-common-τ² models:</strong> The
implementation fits separate τ² values per subgroup (separate RE models).
An alternative is to assume a common τ² across groups (as in
meta-regression with a categorical predictor), which has higher power but
requires the heterogeneity assumption to hold across groups.</p>
<p>With a <a href="#guide-glmm">GLMM</a>, each group is fitted with its own GLMM, and the Q values are
likelihood ratio tests. A group with one study keeps that study's own estimate, unless the
study is left out because it says nothing about the effect.</p>`,
        citations: [
          "Borenstein, M., & Higgins, J. P. T. (2013). Meta-analysis and subgroups. <em>Prevention Science, 14</em>(2), 134–143.",
          "Higgins, J. P. T., & Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. <em>Statistics in Medicine, 23</em>(11), 1663–1682.",
        ],
      },

      {
        id: "guide-metaregression",
        title: "Meta-regression",
        body: `<p>Meta-regression extends the random-effects model by including study-level
covariates (moderators) as predictors of the true effect size. It addresses
the question: does the average effect vary with a measurable study
characteristic?</p>
<p><strong>Model:</strong><br>
<code>yᵢ = β₀ + β₁x₁ᵢ + … + βₚxₚᵢ + uᵢ + εᵢ</code><br>
where uᵢ ~ N(0, τ²) is the residual between-study heterogeneity after
accounting for moderators, and εᵢ ~ N(0, vᵢ) is within-study error.
With a τ² estimator, coefficients are estimated by weighted least squares (WLS) using RE
weights wᵢ = 1/(vᵢ + τ²), with τ² estimated by REML or the selected estimator. With a GLMM the
model is different: see <em>With a GLMM</em> below.</p>
<p><strong>Moderator types:</strong></p>
<ul>
  <li><strong>Continuous</strong> — entered as numeric values. The slope
  β estimates the change in mean effect per unit increase in the moderator.
  A bubble plot shows the regression line with study bubbles sized by
  weight (with a GLMM, by precision).</li>
  <li><strong>Categorical</strong> — dummy-coded automatically (first
  level = reference). Coefficients are mean differences from the reference
  group.</li>
</ul>
<p><strong>Missing values:</strong> a study without a value for one of the moderators is left out
of the regression. Categories, the reference category, spline knots and centring then come from the
studies that are used.</p>
<p><strong>Key output:</strong></p>
<ul>
  <li><strong>Q<sub>M</sub></strong> — omnibus test for all moderators
  jointly (χ² with p − 1 df, or F with the t and Knapp-Hartung CI methods, where p is the number of predictors including
  the intercept).</li>
  <li><strong>Q<sub>E</sub></strong> — test of residual heterogeneity
  (χ² with k − p df). A significant Q<sub>E</sub> means the moderators do
  not fully explain the between-study variance.</li>
  <li><strong>R²</strong> — proportion of the original between-study
  variance explained by the moderators: (τ²₀ − τ²) / τ²₀. Negative values
  are set to 0 (— when τ²₀ = 0).</li>
  <li><strong>VIF</strong> — variance inflation factors; values &gt; 10
  indicate collinearity among predictors.</li>
  <li><strong>Per-moderator tests</strong> — when 2+ moderators are present,
  each moderator is tested individually. Two complementary statistics are shown:
  <ul>
    <li><strong>Wald QM</strong> — based on the estimated coefficients and their
    covariance matrix. Always available regardless of the τ² estimator.</li>
    <li><strong>LRT χ²</strong> — Likelihood Ratio Test: the full model (ML) is
    compared with a reduced model that omits that moderator's columns:
    <code>LRT = 2·(LL<sub>ML,full</sub> − LL<sub>ML,reduced</sub>) ~ χ²(df)</code>.
    With a τ² estimator, the LRT always uses ML internally, whichever estimator is
    selected for the main analysis (REML LL cannot be compared across different
    fixed-effect structures). Wald and LRT are asymptotically equivalent
    but can differ in small samples; LRT is generally preferred when k is
    small because Wald tests can be anti-conservative.</li>
  </ul></li>
  <li><strong>Coefficient covariance matrix (vcov)</strong> — when ≥ 2
  moderators are present, a <em>Download vcov CSV</em> button appears in the
  regression panel. The CSV contains the full p×p covariance matrix of the
  estimated coefficients (rows and columns labelled by predictor name).
  Off-diagonal entries are needed for linear contrasts and for replicating
  the app's own contrast-test calculations.</li>
</ul>
<h4>With a GLMM</h4>
<p>With a <a href="#guide-glmm">GLMM</a> selected (OR, IRR, PLO or IR), the meta-regression is
a GLMM too, in place of the weighted least squares above. The true effects are normally
distributed around β₀ + β₁x₁ᵢ + … + βₚxₚᵢ with residual variance τ², and the counts keep their
exact distribution. β and τ² are estimated by maximum likelihood (Stijnen et al. 2010),
without a continuity correction. In metafor this is <code>rma.glmm(mods = )</code>, with
<code>model = "CM.EL"</code> for OR and IRR.</p>
<p><strong>Studies used.</strong> Studies that say nothing about the effect (see the
<a href="#guide-glmm">GLMM</a> topic) and studies without a value for a moderator are left out,
and the two are counted separately. Category levels, the reference level, spline knots and
centring come from the studies used.</p>
<p><strong>What differs:</strong></p>
<ul>
  <li>Intervals and tests use z and χ² with the normal CI method, and t and F with k − p df with
  the t method. Knapp-Hartung is not available. With profile likelihood, the coefficients have
  normal intervals.</li>
  <li><em>Q</em><sub>E</sub> is a likelihood ratio test, with k − p df, of the model with τ² = 0
  against a model that gives each study its own effect (the saturated model).</li>
  <li><em>I</em>² compares τ² with the typical variance of the studies, which has a continuity
  correction where needed.</li>
  <li><em>R</em>² compares τ² with that of a GLMM without moderators on the same studies. It is
  — if that τ² is 0 or that model has no estimate. metafor gives no <em>R</em>² for
  <code>rma.glmm()</code>.</li>
  <li>The LRT of a moderator is against a GLMM on the same studies without its coefficients. It
  is — if that model has no estimate.</li>
  <li>LL, AIC and BIC are those of the numbers of events: compare them only between GLMM
  regressions on the same studies (see <a href="#guide-aic-bic">AIC / BIC</a>).</li>
  <li>Residuals are eᵢ = yᵢ − ŷᵢ, on the scale of yᵢ (log, or logit for PLO), where yᵢ is the
  estimate of each study by itself, with a continuity correction where needed. There are no
  standardized residuals.</li>
  <li>There is no cluster-robust SE and no permutation test.</li>
  <li>In the bubble plots, the line and band come from the GLMM, and only the studies used are
  shown. The area of a bubble is proportional to 1/vᵢ (with a minimum size): it shows precision,
  and is not a weight. The other moderators are held at their plain mean. With interactions, the
  partial residual plot has no band.</li>
</ul>
<p><strong>When there is no result,</strong> the panel and both reports say why and give no
numbers:</p>
<ul>
  <li>A coefficient would be infinite (separation), for example when no study of a category has
  an event. The message names the terms. Combine categories, or leave out the moderator or the
  interaction.</li>
  <li>Too few studies: the model needs at least one study more than it has coefficients. Use
  fewer moderators.</li>
  <li>Terms of the model are collinear: leave one out. For a spline with too few different
  values, use fewer knots or a linear term.</li>
  <li>The model does not converge, or cannot be computed because the numbers are too
  extreme.</li>
</ul>
<p>Scale moderators turn the analysis into a <a href="#guide-location-scale">location-scale
model</a>, which has no GLMM version: it uses inverse variance with ML.</p>
<p><strong>Cautionary notes:</strong></p>
<ul>
  <li>Meta-regression has low power unless k is large (≥ 10 studies per
  predictor is a common rule of thumb).</li>
  <li>Ecological fallacy: a moderator significant at the study level does
  not imply the same relationship within individual studies.</li>
  <li>Without pre-registration, meta-regression is exploratory; results
  should be clearly labelled as hypothesis-generating.</li>
</ul>`,
        citations: [
          "Knapp, G., & Hartung, J. (2003). Improved tests for a random effects meta-regression with a single covariate. <em>Statistics in Medicine, 22</em>(17), 2693–2710.",
          "Higgins, J. P. T., & Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. <em>Statistics in Medicine, 23</em>(11), 1663–1682.",
          "Thompson, S. G., & Higgins, J. P. T. (2002). How should meta-regression analyses be undertaken and interpreted? <em>Statistics in Medicine, 21</em>(11), 1559–1573.",
          "Stijnen, T., Hamza, T. H., & Özdemir, P. (2010). Random effects meta-analysis of event outcome in the framework of the generalized linear mixed model with applications in sparse data. <em>Statistics in Medicine, 29</em>(29), 3046–3067.",
        ],
      },

      {
        id: "guide-permutation-test",
        title: "Permutation tests (meta-regression)",
        body: `<p>Permutation tests provide non-parametric p-values for the omnibus
moderator test (Q<sub>M</sub>) in meta-regression. They are especially useful
when the number of studies k is small (< 20), where the chi-square and F
approximations used by the standard Wald test can be anti-conservative.</p>
<p><strong>How it works:</strong></p>
<ol>
  <li>Fit the meta-regression model and record the observed Q<sub>M</sub>.</li>
  <li>Shuffle the moderator values across studies (permuting rows of the design
  matrix X) while keeping each study's effect size y<sub>i</sub> and sampling
  variance v<sub>i</sub> together. Re-estimate τ² for the permuted data using
  the same method as the original model, then refit WLS.</li>
  <li>Repeat nPerm times to build the null distribution of Q<sub>M</sub> under
  H₀: no moderator relationship.</li>
  <li>Permutation p-value = #{Q<sub>M,perm</sub> ≥ Q<sub>M,obs</sub>} / nPerm. The observed order is
  one of the nPerm, so it counts once. Statistics that differ from Q<sub>M,obs</sub> by less than 1.5 × 10<sup>−8</sup>,
  so only by rounding error, count as equal, as in metafor.</li>
</ol>
<p><strong>Interpretation:</strong> The permutation p-value is exact (up to Monte
Carlo error) for the null hypothesis that there is no relationship between the
moderator and the true effects — regardless of sample size. A significant result
(p < 0.05) means the observed Q<sub>M</sub> is unusually large relative to what
would arise by chance under the null.</p>
<p>The permuted statistics are computed with the CI method of the analysis: F-statistics with the
Knapp-Hartung factor of each permuted fit for Knapp-Hartung, F-statistics for t, and
χ²-statistics otherwise.</p>
<p><strong>Limitations:</strong></p>
<ul>
  <li>Permuting moderator assignments assumes studies are exchangeable under the
  null — the effect sizes and sampling variances remain paired, only the
  moderator labels are shuffled.</li>
  <li>Very small k (< 5) limits the minimum achievable p-value:
  with k = 5 there are only 5! = 120 orders, so p cannot be below 1/120 = .008,
  and the limit is higher if studies share a moderator value.</li>
  <li>Re-estimating τ² per permutation matches the default behaviour of
  metafor's <code>permutest()</code> and gives exact inference under the
  random-effects model.</li>
</ul>
<p>Per-moderator permutation p-values (shown when 2+ moderators) test each
moderator's Q<sub>M</sub> contribution separately using the same permutation
draws.</p>
<p>Not available with a <a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Higgins, J. P. T., & Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. <em>Statistics in Medicine, 23</em>(11), 1663–1682.",
          "Follmann, D. A., & Proschan, M. A. (1999). Valid inference in random effects meta-analysis. <em>Biometrics, 55</em>(3), 732–737.",
        ],
      },

      {
        id: "guide-interactions",
        title: "Interaction terms",
        body: `<p>An <strong>interaction term</strong> A×B tests whether the slope of A differs
across levels of B (or equivalently, whether B's effect differs across values of A).</p>
<p><strong>How to add:</strong> once two or more moderators exist, the <em>Interaction
terms</em> row appears below the Moderators row. Select two moderators from the
dropdowns and click + Add. No extra data column is required — the columns are
computed automatically as the outer product of the parent moderators' design-matrix
columns.</p>
<p><strong>Design matrix columns produced:</strong></p>
<ul>
  <li><strong>Continuous × continuous</strong> — one column: x₁ · x₂.
    Coefficient β₃ in <code>y = β₀ + β₁x₁ + β₂x₂ + β₃(x₁·x₂)</code> is the
    change in the slope of x₁ per unit increase in x₂.</li>
  <li><strong>Continuous × categorical (k levels)</strong> — k−1 columns, one per
    non-reference level. Each coefficient is the difference in slope between that
    level and the reference level.</li>
  <li><strong>Categorical × categorical (j, k levels)</strong> — (j−1)×(k−1)
    columns.</li>
</ul>
<p><strong>Main effects must be included.</strong> An interaction is only
interpretable alongside the main effects of both terms. The app includes them
automatically when you add the interaction, but removing a main-effect moderator
will also remove any interaction that references it.</p>
<p><strong>Tests:</strong> each interaction term receives its own omnibus Wald test
(Q<sub>M</sub>) and Likelihood Ratio Test in the per-term table, using the same
logic as simple moderator tests.</p>
<p><strong>Power caution:</strong> interaction tests require substantially more
power than main-effect tests. With k &lt; 20 studies, interactions are usually
underpowered and results are exploratory.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to Meta-Analysis.</em> Wiley.",
          "Higgins, J. P. T., & Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. <em>Statistics in Medicine, 23</em>(11), 1663–1682.",
        ],
      },

      {
        id: "guide-custom-contrasts",
        title: "Custom contrasts",
        body: `<p>A <strong>custom contrast</strong> tests whether a specified linear
combination of regression coefficients differs from zero:</p>
<p><code>H₀: L·β = 0</code></p>
<p>where <strong>L</strong> is a weight vector you supply (one weight per model
term, including the intercept). The test statistic is</p>
<p><code>z = (L·β̂) / SE,    SE = √(L′VL)</code></p>
<p>where V is the full variance–covariance matrix of β̂.</p>
<p><strong>Common uses:</strong></p>
<ul>
  <li><strong>Compare two categorical levels</strong> — set the weight for
  level A to 1 and for level B to −1 (both relative to the same reference).
  This tests whether A and B differ, not just whether each differs from the
  reference.</li>
  <li><strong>Test a weighted average</strong> — e.g., weights [0, 0.5, 0.5]
  on two slopes tests whether their average is zero.</li>
  <li><strong>Test a specific value of a continuous moderator</strong> — set
  the intercept weight to 1 and the slope weight to the moderator value of
  interest (tests the fitted effect at that point).</li>
</ul>
<p><strong>How to use:</strong><br>
After running a meta-regression, expand the <em>Custom contrasts</em> panel.
Enter a weight for each listed term (terms not involved in the comparison
should have weight 0), then click <em>Test contrast</em>. The reference level
of any categorical moderator is not listed — its contribution is captured
through the intercept.</p>
<p><strong>Interpretation:</strong><br>
The output shows the estimated contrast, its standard error, test statistic,
two-tailed p-value, and confidence interval — all on the analysis scale (log
scale for OR/RR/HR; raw scale for MD/r).</p>
<p><strong>Cautionary notes:</strong></p>
<ul>
  <li>This is a post-hoc test. Multiplicity adjustment is not applied
  automatically; apply Bonferroni or other corrections if testing many
  contrasts.</li>
  <li>The inference is valid only when the regression model is correctly
  specified and the τ² estimator is consistent.</li>
</ul>`,
        citations: [
          "Higgins, J. P. T., & Thompson, S. G. (2004). Controlling the risk of spurious findings from meta-regression. <em>Statistics in Medicine, 23</em>(11), 1663–1682.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-nonlinear-reg",
        title: "Non-linear meta-regression",
        body: `<p>Standard meta-regression assumes a linear relationship between a
continuous moderator and the true effect. When the relationship may be curved,
<strong>polynomial</strong> or <strong>restricted cubic spline (RCS)</strong>
terms allow the fitted curve to flex while remaining fully estimable via the
same WLS framework.</p>

<p><strong>Polynomial terms</strong><br>
Adding x² and x³ to the design matrix captures quadratic or cubic curvature:
<code>ŷ = β₀ + β₁x + β₂x²</code> (quadratic) or
<code>ŷ = β₀ + β₁x + β₂x² + β₃x³</code> (cubic).
Select <em>Poly ²</em> or <em>Poly ³</em> from the transform menu when adding
the moderator. These are equivalent to metafor's <code>I(x^2)</code> syntax.
Because raw polynomial columns are correlated, VIF typically exceeds 5; this is
expected and does not affect estimates.</p>
<p><strong>Centring.</strong> A moderator whose values are far from 0 compared
with their spread, such as a publication year, is centred before its powers are
taken: x becomes x − c, with c close to the mean. This is done when the mean is
more than 50 SDs from 0, and the value of c is given below the table. The fitted
curve, Q<sub>M</sub>, τ² and the highest power do not change. The intercept and
the lower powers then describe a study at c instead of at 0 (the year 0).
Without centring the columns are almost collinear, and metafor refuses such a
model. To get the same coefficients there, use <code>I(x − c)</code> and
<code>I((x − c)^2)</code>.</p>

<p><strong>Restricted cubic splines (RCS)</strong><br>
RCS, also called natural splines, are piecewise cubic polynomials that are:
(a) cubic between interior knots, (b) linear beyond the outermost knots
(reducing extrapolation risk), and (c) constrained to join smoothly at knots.
With <em>k</em> knots the model uses <em>k</em> − 1 total regression columns
(one linear term plus <em>k</em> − 2 nonlinear terms).</p>

<p><strong>RCS formula (Harrell, 2015, eq. 2.5):</strong><br>
For knots t₁ &lt; … &lt; t<sub>k</sub>, the j-th nonlinear basis term is:</p>
<pre>φⱼ(x) = (x − tⱼ)³₊ − [(t<sub>k</sub>−tⱼ)/(t<sub>k</sub>−t<sub>k-1</sub>)]·(x−t<sub>k-1</sub>)³₊
                     + [(t<sub>k-1</sub>−tⱼ)/(t<sub>k</sub>−t<sub>k-1</sub>)]·(x−t<sub>k</sub>)³₊</pre>
<p>where (u)₊ = max(u, 0)³.</p>

<p><strong>Knot placement</strong><br>
Knots are placed at Harrell's recommended percentiles of the observed moderator
values:</p>
<table style="font-size:0.9em;border-collapse:collapse">
<tr><th style="padding:2px 8px">Knots</th><th style="padding:2px 8px">Percentiles</th></tr>
<tr><td style="padding:2px 8px">3</td><td style="padding:2px 8px">10, 50, 90</td></tr>
<tr><td style="padding:2px 8px">4</td><td style="padding:2px 8px">5, 35, 65, 95</td></tr>
<tr><td style="padding:2px 8px">5</td><td style="padding:2px 8px">5, 27.5, 50, 72.5, 95</td></tr>
</table>

<p><strong>Interpreting the output</strong><br>
The per-moderator Wald test (Q<sub>M</sub> with k−1 df) tests whether the
moderator as a whole (linear + nonlinear terms combined) is significant.
Individual coefficients for the nonlinear terms are not interpretable in
isolation — examine the fitted curve in the bubble plot instead.</p>

<p><strong>Model selection</strong><br>
Compare the linear, quadratic, and spline models using AIC/BIC (lower = better)
or a likelihood ratio test (fitted models must be nested, same τ² method).</p>

<p><strong>Cautionary notes:</strong></p>
<ul>
  <li>Non-linear terms increase VIF (expected, not a bug).</li>
  <li>With small k (e.g. &lt; 15 studies), cubic splines with 4–5 knots may
  be near-collinear or poorly identified.</li>
  <li>3-knot RCS is the recommended starting point for most meta-analyses.</li>
  <li>Polynomial models of degree ≥ 3 can produce extreme extrapolation
  outside the data range; the bubble plot shaded region shows the uncertainty.</li>
</ul>`,
        citations: [
          "Harrell, F. E., Jr. (2015). <em>Regression Modeling Strategies</em> (2nd ed.). Springer. Chapter 2.",
          "Stone, C. J., & Koo, C.-Y. (1985). Additive splines in statistics. <em>ASA Proceedings of the Statistical Computing Section, 45</em>, 45–48.",
        ],
      },

      {
        id: "guide-location-scale",
        title: "Location-scale model",
        body: `<p>Standard meta-regression models only the <em>mean</em> effect
(location): E[yᵢ] = Xᵢβ. The <strong>location-scale (LS) model</strong> fits
separate moderators for both the mean <em>and</em> the between-study
heterogeneity τ² simultaneously — answering "does covariate X predict not only
the effect size but also its variability?"</p>

<p><strong>Model formulation:</strong></p>
<ul>
  <li><strong>Location:</strong> E[yᵢ] = Xᵢβ — design matrix X with intercept
  plus location moderators.</li>
  <li><strong>Scale:</strong> log(τᵢ²) = Zᵢγ — design matrix Z with intercept
  plus scale moderators. The log link guarantees τᵢ² = exp(Zᵢγ) > 0 for all
  parameter values.</li>
  <li><strong>Total variance:</strong> σᵢ² = vᵢ + τᵢ² (within-study + study-specific heterogeneity).</li>
</ul>

<p><strong>Estimation (ML):</strong><br>
β is profiled out via weighted least squares at each γ:
β̂(γ) = (X′W(γ)X)⁻¹ X′W(γ)y, where W(γ) = diag(1/σᵢ²). The profile
log-likelihood over γ alone is then maximized by BFGS. Standard errors for
γ come from the numerical Hessian of the profile log-likelihood; SEs for β
come from (X′ŴX)⁻¹. Scale moderators are standardised during the search, so their units do not matter,
and the search starts from several points because the likelihood can have more than one maximum.</p>
<p><strong>&ldquo;Another solution fits the data better&rdquo;:</strong><br>
In a few percent of datasets the search ends at a maximum of the likelihood that is not the highest one. metafor then mostly gives the same estimates, so the app keeps them. But it also does
a wider search, and warns if that finds a solution with a log-likelihood that is at least 0.1 higher. That
solution is usually not one to report instead: often its scale coefficients are nearly infinite, with
τ² = 0 for all studies but one or a few. The warning means that these data do not determine the scale coefficients
well. Use fewer scale moderators, or see if one study causes it, by leaving out the studies with the most
extreme effects or moderator values. The LR test compares the solution shown with the model without
scale moderators, so with the better solution its χ² would be larger. With very small sampling variances
(about 1e-7 or less) there can be another cause: for the estimates, the app keeps τ² above 1e-8. Then enter the effects
in larger units, per 1,000 for example.</p>
<p><strong>Tests:</strong> z and χ² with the Normal (z) CI method. With t and Knapp-Hartung, t and F with
k − p degrees of freedom for location and k − q for scale coefficients; Knapp-Hartung also rescales the
SEs of β. As in metafor.</p>

<p><strong>Special cases:</strong></p>
<ul>
  <li>Intercept-only scale model (Z = [1]): τᵢ² = exp(γ₀) for all studies —
  equivalent to standard random-effects meta-analysis estimated by ML.</li>
  <li>Intercept-only scale + intercept-only location: equivalent to the classic
  RE model with a single τ².</li>
</ul>

<p><strong>Output panels:</strong></p>
<ul>
  <li><strong>Location table:</strong> β coefficients with SEs, z, p, and CIs.
  QM<sub>loc</sub> is the omnibus Wald test for location moderators (excluding
  intercept).</li>
  <li><strong>Scale table:</strong> γ coefficients with SEs, z, p, and CIs.
  The intercept column also shows eˣ = exp(γ₀), the τ² when all scale
  predictors are at zero. QM<sub>scale</sub> is the omnibus Wald test for scale
  moderators (excluding intercept).</li>
  <li><strong>LR test:</strong> Likelihood ratio test comparing the full scale
  model vs an intercept-only scale model. χ²(q−1) under H₀, where q is the
  number of scale parameters.</li>
  <li><strong>Fitted values table:</strong> Shows study-specific τ̂²ᵢ = exp(Zᵢγ̂).</li>
</ul>

<p><strong>Interpretation:</strong><br>
A significant scale coefficient γⱼ means moderator j predicts heterogeneity
magnitude (studies with higher z-values have systematically larger or smaller
τᵢ²). A non-significant γⱼ suggests the moderator doesn't explain between-study
variance, even if it explains mean effects (a significant β).</p>

<p><strong>How to use in the app:</strong></p>
<ol>
  <li>Add location moderators as usual in <em>Moderators</em>.</li>
  <li>Add one or more variable names in <em>Location-scale model moderators</em>.
  The same column name is reused — no separate data entry needed.</li>
  <li>Click <em>Run Analysis</em>. The Location-Scale Model panel replaces the
  Meta-Regression panel.</li>
</ol>
<p>A study without a value for one of the location or scale moderators is left out.</p>

<p><strong>Caution:</strong></p>
<ul>
  <li>The LS model uses ML (not REML) — comparable to metafor's <code>rma.ls()</code>.</li>
  <li>Scale coefficients can be poorly identified with small k; inspect SEs and
  check convergence before interpreting γ. If τ² is estimated as 0 for some or all studies, γ has no
  finite estimate; the app then shows a warning and no SEs for γ.</li>
  <li>Removing all scale moderators restores the standard meta-regression fit.</li>
</ul>`,
        citations: [
          "Viechtbauer, W., & López-López, J. A. (2022). Location-scale models for meta-analysis. <em>Research Synthesis Methods, 13</em>(6), 697–715.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-aic-bic",
        title: "AIC / BIC for model comparison",
        body: `<p>AIC and BIC are information criteria used to compare competing
meta-regression models. Both reward fit (via the log-likelihood) and penalise
complexity (via the number of parameters), but with different penalties.</p>

<p><strong>Formulas:</strong></p>
<ul>
  <li><strong>AIC</strong> = −2·LL + 2·npar</li>
  <li><strong>BIC</strong> = −2·LL + npar·log(n)</li>
</ul>
<p>where LL is the log-likelihood at the fitted parameters, npar = p + 1
(p fixed-effect coefficients + 1 variance component τ²), and n is the
effective sample size.</p>

<p><strong>With a <a href="#guide-glmm">GLMM</a></strong>, LL is the log-likelihood of the
numbers of events, with all constants (for OR and IRR, given the total number of events),
npar = p + 1 and n = k. These values can only be compared between GLMM regressions on the same
studies, not with those of an inverse-variance regression, because the data differ (counts, not
estimates). A moderator with missing values changes which studies are used.</p>

<p><strong>Effective sample size for BIC:</strong></p>
<ul>
  <li><strong>ML:</strong> n = k (number of studies). The ML likelihood
  uses all k observations.</li>
  <li><strong>REML:</strong> n = k − p (error contrasts). The REML
  likelihood is defined over the k − p residual degrees of freedom
  obtained after projecting out the p-dimensional column space of the
  design matrix X. Using k − p produces BIC values that penalise
  additional fixed-effect predictors more heavily when the sample is
  small — appropriate because adding a predictor simultaneously reduces
  the effective sample size for REML.</li>
</ul>
<p>This matches the convention in R's <code>metafor</code> package
(metafor 4.8.0, <code>AIC.rma()</code> / <code>BIC.rma()</code>).</p>

<p><strong>Log-likelihood (LL)</strong> with a τ² estimator:<br>
For ML: LL<sub>ML</sub> = −½ Σ[log(2π) + log(vᵢ+τ²) + (yᵢ−ŷᵢ)²/(vᵢ+τ²)]<br>
For REML: LL<sub>REML</sub> = LL<sub>ML</sub> + p/2·log(2π) + ½·log|X′X| − ½·log|X′WX|<br>
where W = diag(1/(vᵢ+τ²)) (Harville 1977).</p>

<p><strong>Interpreting differences:</strong></p>
<ul>
  <li>Lower AIC or BIC indicates a better balance of fit and parsimony.</li>
  <li>A commonly used rule of thumb (Burnham &amp; Anderson 2002):
    ΔAIC &lt; 2 = little evidence of difference; 4–7 = some evidence;
    &gt; 10 = decisive.</li>
  <li>BIC penalises complexity more than AIC when k &gt; 7 (since
    log(k) &gt; 2 for k ≥ 8), so BIC more often favours the simpler model.</li>
</ul>

<p><strong>Which estimator to use for model comparison?</strong></p>
<ul>
  <li><strong>REML AIC/BIC</strong> — can only compare models with
  <em>identical</em> fixed-effect predictors (same X matrix). Suitable
  for comparing τ² estimators or checking model diagnostics.</li>
  <li><strong>ML AIC/BIC</strong> — can compare models with different
  numbers or types of predictors. Switch to method = "ML" in the τ²
  estimator dropdown when performing formal model selection.</li>
</ul>`,
        citations: [
          "Akaike, H. (1974). A new look at the statistical model identification. <em>IEEE Transactions on Automatic Control, 19</em>(6), 716–723.",
          "Schwarz, G. (1978). Estimating the dimension of a model. <em>Annals of Statistics, 6</em>(2), 461–464.",
          "Burnham, K. P., & Anderson, D. R. (2002). <em>Model selection and multimodel inference: A practical information-theoretic approach</em> (2nd ed.). Springer.",
          "Harville, D. A. (1977). Maximum likelihood approaches to variance component estimation and to related problems. <em>Journal of the American Statistical Association, 72</em>(358), 320–338.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },
      {
        id: "guide-mcc",
        title: "Multiple comparison correction (Bonferroni / Holm)",
        body: `<p>When a meta-regression includes <em>m</em> moderators, conducting
<em>m</em> significance tests inflates the family-wise error rate (FWER): the
probability that at least one null result is declared significant by chance.
Multiple comparison correction controls FWER by adjusting the per-moderator
omnibus p-values. The adjustment applies to the per-moderator QM p-values
(one per moderator input), not to individual coefficient-level p-values within
a multi-level categorical moderator.</p>

<p><strong>Bonferroni correction</strong> (most conservative):</p>
<p style="text-align:center">p<sub>adj,i</sub> = min(1, m · p<sub>i</sub>)</p>
<p>Guarantees FWER ≤ α regardless of dependency structure between tests.
Easy to interpret but can be overly conservative when tests are correlated.</p>

<p><strong>Holm correction</strong> (step-down, less conservative):</p>
<ol>
  <li>Sort the m p-values in ascending order: p<sub>(1)</sub> ≤ … ≤ p<sub>(m)</sub></li>
  <li>Adjusted p<sub>(k)</sub> = min(1, p<sub>(k)</sub> · (m − k + 1))</li>
  <li>Enforce monotonicity: replace each adjusted p<sub>(k)</sub> with the
  running maximum of adjusted values up to rank k</li>
</ol>
<p>Holm controls FWER uniformly (without extra assumptions) and is
always at least as powerful as Bonferroni. R's <code>p.adjust(method="holm")</code>
uses the same algorithm.</p>

<p><strong>When to use correction:</strong></p>
<ul>
  <li>Use when the primary interest is whether <em>any</em> moderator is significant
  and you want to limit false discoveries across the full set of tests.</li>
  <li>With a single moderator (m = 1), all methods produce identical results.</li>
  <li>If hypotheses are pre-registered and not exploratory, MCC may not be necessary;
  if they are exploratory (many potential moderators), MCC is advisable.</li>
</ul>
<p>The correction is displayed in the per-moderator tests table alongside the
unadjusted p-values. The unadjusted individual-coefficient p-values in the main
coefficient table are not modified.</p>`,
        citations: [
          "Benjamini, Y., & Hochberg, Y. (1995). Controlling the false discovery rate: A practical and powerful approach to multiple testing. <em>Journal of the Royal Statistical Society, Series B, 57</em>(1), 289–300.",
          "Holm, S. (1979). A simple sequentially rejective multiple test procedure. <em>Scandinavian Journal of Statistics, 6</em>(2), 65–70.",
        ],
      },
    ],
  },   // end "Subgroup Analysis & Meta-regression" section

  // ------------------------------------------------------------------ //
  // Plots & Diagnostics                                                  //
  // ------------------------------------------------------------------ //
  {
    id: "plots",
    heading: "Plots & Diagnostics",
    topics: [

      {
        id: "guide-forest",
        title: "Forest plot",
        body: `<p>The standard display for a meta-analysis. Each row shows one study's
effect estimate with its confidence interval (horizontal line) and a square
whose area is proportional to the study's weight. The pooled estimate is
shown as a diamond whose width spans the confidence interval.</p>
<p>A <a href="#guide-glmm">GLMM</a> gives studies no weights: larger squares then mean more precise
studies (1/variance, with a minimum size).</p>
<p>In random-effects mode, a dashed line shows the prediction interval —
the range within which a new study's true effect is expected to fall with
95% probability. A wide prediction interval relative to the CI signals
substantial heterogeneity.</p>
<p>An axis shows only values that the measure can have, such as 0 to 1 for a proportion. An
interval that goes beyond them is cut off at the edge of the axis and has an arrow there, and the
title of the axis says so. For proportions (PR, PLN, PAS, PFT), R² (ZR2) and Cronbach's α (ABT, AHW) such a limit is
shown as 0 or 1, and the interval ends there without an arrow. A limit without end (∞) has an arrow too. This is the same in the other
plots of effects.</p>
<p>With groups, the studies stand under the name of their group, and the diamond is the pooled
estimate of all studies. The estimate of each group is in the subgroup table and the orchard plot.</p>`,
        citations: [
          "Lewis, S., & Clarke, M. (2001). Forest plots: Trying to see the wood and the trees. <em>BMJ, 322</em>(7300), 1479–1480.",
        ],
      },

      {
        id: "guide-plot-themes",
        title: "Plot style presets",
        body: `<p>The <strong>Plot style</strong> dropdown applies a visual theme to every plot — forest,
funnel, bubble, caterpillar, BLUP, Baujat, L'Abbé, GOSH, p-curve, p-uniform, orchard,
cumulative forest/funnel, influence, profile-likelihood, Bayesian posteriors, Q-Q, radial,
and risk-of-bias plots.</p>
<p><strong>Available presets:</strong></p>
<ul>
  <li><strong>App default</strong> — follows the light or dark mode of the app, also in SVG, PNG and TIFF
  files and in the HTML report. In a Word report and in Print / PDF the plots are always in light colours.</li>
  <li><strong>Cochrane</strong> — white background, Times New Roman, near-black data elements,
  mid-grey for structural chrome and the fixed-effects diamond. Matches the RevMan 5 output
  convention (Cochrane Handbook §I.2).</li>
  <li><strong>JAMA</strong> — white background, Arial/Helvetica, near-black data, lighter grey
  for chrome. Matches JAMA Network and most North American clinical journal figure
  guidelines.</li>
  <li><strong>Black &amp; white</strong> — strict monochrome for journals that prohibit colour
  and grey shading. Where colour carries categorical information (influence severity, groups,
  outliers, funnel contour regions), markers, line styles and hatch patterns are substituted.
  Risk-of-bias traffic-light colours (green/amber/red) are preserved across every preset,
  including Black &amp; white, because those colours are part of the published Cochrane
  RoB 2 / ROBINS-I convention (Sterne et al., 2019; Sterne et al., 2016).</li>
</ul>
<p>Changing the preset immediately redraws all cached plots. Plots without a cached result
(e.g., influence, Baujat, orchard) update on the next Run.</p>`,
        citations: [],
      },

      {
        id: "guide-influence",
        title: "Influence diagnostics",
        body: `<p>Quantitative per-study diagnostics that measure each study's impact on
the pooled estimate, heterogeneity, and model fit. Computed by re-running
the meta-analysis k times with one study removed each time (leave-one-out),
then comparing the leave-one-out result to the full-dataset result.</p>
<p>With a <a href="#guide-glmm">GLMM</a>, these diagnostics use inverse-variance pooling with ML. The
leave-one-out table under Sensitivity is still a GLMM.</p>
<p><strong>Diagnostics reported:</strong></p>
<ul>
  <li><strong>RE (loo)</strong> — pooled estimate when the study is omitted.
  Large deviations flag studies that anchor the conclusion.</li>
  <li><strong>Standardised residual</strong> — (yᵢ − μ̂) / √((vᵢ + τ²)(1 − hᵢ)).
  Values with |r| &gt; 2 are flagged as potential outliers.</li>
  <li><strong>DFBETA</strong> — standardised change in the RE estimate on
  study removal: (μ̂_full − μ̂_loo) / √(1 / Σⱼ 1/(vⱼ + τ²_loo)), with the sum over all k studies. |DFBETA| &gt; 1 flags
  disproportionate influence on the point estimate.</li>
  <li><strong>Hat value</strong> — h<sub>i</sub> = w<sub>i</sub> / Σw<sub>j</sub>,
  the fraction of total RE weight held by the study. h<sub>i</sub> &gt; 2/k
  flags high leverage.</li>
  <li><strong>Cook's distance</strong> — D<sub>i</sub> = (μ̂_full − μ̂_loo)²
  × Σw<sub>j</sub>. Measures the total shift of the pooled estimate on
  removal, scaled by model precision. D<sub>i</sub> &gt; 4/k is a common
  flag threshold (regression analogy).</li>
  <li><strong>Δτ²</strong> — change in the between-study variance on study
  removal. Negative values indicate the study inflates heterogeneity.</li>
</ul>
<p><strong>Influence plot:</strong> A scatter plot of hat value (x) vs.
Cook's distance (y) per study. Dashed lines mark the flag thresholds; flagged studies are named, and are
orange with one flag and red with both (other markers in the B&amp;W style).
Studies in the upper-right region are simultaneously high-leverage and
high-influence — the clearest candidates for sensitivity analysis.</p>
<p><strong>Baujat plot:</strong> See the separate Baujat entry for a
complementary visualisation of heterogeneity contribution vs. overall
influence.</p>
<p>All values equal those of metafor's <code>influence()</code> and <code>rstandard()</code>. With the
Knapp-Hartung method, the variances in DFBETA, DFFITS, Cook's distance and the covariance ratio include
the Knapp-Hartung factor of the model concerned.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Cook, R. D. (1977). Detection of influential observation in linear regression. <em>Technometrics, 19</em>(1), 15–18.",
        ],
      },

      {
        id: "guide-covratio",
        title: "Covariance ratio",
        body: `<p>The covariance ratio for study <em>i</em> is the ratio of the determinant
of the variance-covariance matrix of the model coefficients when study <em>i</em>
is removed to the determinant for the full dataset:</p>
<pre>covRatio_i = det(Var(μ̂_loo,i)) / det(Var(μ̂_full))</pre>
<p>For an intercept-only random-effects model with one parameter (μ̂_RE),
the covariance matrix is the scalar Var(μ̂_RE) = 1/W, so this reduces to:</p>
<pre>covRatio_i = W_full / W_loo,i</pre>
<p>where W_full = Σⱼ 1/(vⱼ + τ²_full) and W_loo,i = Σⱼ≠ᵢ 1/(vⱼ + τ²_loo,i).
The LOO τ² is re-estimated without study <em>i</em>.</p>
<p><strong>Interpretation:</strong></p>
<ul>
  <li><strong>covRatio &lt; 1</strong> — the pooled estimate is more precise without
  study <em>i</em>. This happens when the study adds heterogeneity: τ² is smaller without it.</li>
  <li><strong>covRatio = 1</strong> — removing the study does not change the precision.</li>
  <li><strong>covRatio &gt; 1</strong> — the pooled estimate is less precise without
  study <em>i</em>, as expected when a study is removed.</li>
</ul>
<p><strong>Flags:</strong> Hi-CovRatio above 1 + 1/k and Lo-CovRatio below 1 − 1/k.
metafor reports the ratio but does not flag it.</p>
<p>Note that covRatio differs from Cook's D and DFFITS: it measures changes in the
<em>precision</em> of the estimate rather than its location.</p>
<p>Checked against metafor's <code>influence()</code>.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Belsley, D. A., Kuh, E., & Welsch, R. E. (1980). <em>Regression Diagnostics: Identifying Influential Data and Sources of Collinearity</em>. Wiley.",
        ],
      },

      {
        id: "guide-dffits",
        title: "DFFITS",
        body: `<p>DFFITS (difference in fitted values, standardised) measures the
standardised change in the pooled random-effects estimate when study <em>i</em>
is removed:</p>
<pre>DFFITS_i = (μ̂_full − μ̂_loo,i) / √(h_i · (τ²_loo,i + v_i))</pre>
<p>where h<sub>i</sub> = w<sub>i</sub> / Σw<sub>j</sub> is the hat value
(leverage), τ²<sub>loo,i</sub> is the between-study variance re-estimated
without study <em>i</em>, and v<sub>i</sub> is the within-study variance.
The denominator is the leave-one-out standard error of the fitted value,
so DFFITS is on the same scale as a standard normal deviate.</p>
<p><strong>Relationship to other diagnostics:</strong></p>
<ul>
  <li><strong>DFBETA</strong> divides by the standard error of the pooled estimate at the
  LOO τ² — sensitive to changes in the pooled estimate.</li>
  <li><strong>DFFITS</strong> divides by the LOO SE of the <em>fitted value</em>,
  incorporating leverage — more sensitive to high-leverage studies.</li>
  <li><strong>Cook's D</strong> uses the full-model variance and is not
  studentised — best for omnibus model-fit comparisons.</li>
</ul>
<p><strong>Flag threshold</strong> (metafor convention):
|DFFITS<sub>i</sub>| &gt; 3 · √(1 / (k − 1))</p>
<p>This equals the regression threshold 3√(p / (k − p)) with p = 1
(intercept-only model). For k = 13 this is ≈ 0.87; for k = 5 it is ≈ 1.50.</p>
<p>Checked against metafor's <code>influence()</code>.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Belsley, D. A., Kuh, E., & Welsch, R. E. (1980). <em>Regression Diagnostics: Identifying Influential Data and Sources of Collinearity</em>. Wiley.",
        ],
      },

      {
        id: "guide-blup",
        title: "BLUPs (Empirical Bayes shrunken estimates)",
        body: `<p>In a random-effects model the <em>Best Linear Unbiased Prediction</em>
(BLUP) of the true effect in study <em>i</em> is:</p>
<pre>λᵢ = τ² / (τ² + vᵢ)
θ̂ᵢ = μ̂_RE + λᵢ · (yᵢ − μ̂_RE)</pre>
<p>where τ² is the between-study variance, vᵢ the within-study variance, and
μ̂_RE the pooled random-effects estimate.  λᵢ ∈ [0, 1] is the
<strong>shrinkage weight</strong>: λᵢ → 0 when the study is noisy relative to τ²
(full shrinkage to the mean); λᵢ → 1 when it is precise (stays near its
observed value).</p>
<p>The <strong>random effect</strong> ûᵢ = θ̂ᵢ − μ̂_RE = λᵢ(yᵢ − μ̂_RE) is the
study's estimated deviation from the grand mean.</p>
<p><strong>Uncertainty</strong> in the BLUP accounts for both the within-study sampling
error and the estimation error in μ̂_RE:</p>
<pre>Var(θ̂ᵢ) = λᵢ·vᵢ + (vᵢ/(τ²+vᵢ))² · Var(μ̂_RE)</pre>
<p>The CIs in the plot are based on this full variance.</p>
<p><strong>Reading the plot</strong></p>
<ul>
  <li>Gray segments: observed yi ± z · SE (unadjusted), z for the chosen level (1.96 at 95%)</li>
  <li>Accent segments: BLUP ± z · SE<sub>BLUP</sub> (shrunken)</li>
  <li>Dashed lines connecting gray and accent points show the direction and
  magnitude of shrinkage</li>
  <li>All BLUP estimates are pulled toward the vertical accent line (μ̂_RE)</li>
  <li>Studies with wider gray CIs (higher vᵢ) are shrunk more</li>
</ul>
<p>BLUPs are only shown when τ² > 0 (a pure fixed-effect model has τ² = 0 and
all BLUPs collapse to μ̂_FE, which is uninformative). They are not available with a
<a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Raudenbush, S. W. (1994). Random effects models. In H. Cooper & L. V. Hedges (Eds.), <em>The Handbook of Research Synthesis</em>. Russell Sage Foundation.",
          "Robinson, G. K. (1991). That BLUP is a good thing: The estimation of random effects. <em>Statistical Science, 6</em>(1), 15–32.",
        ],
      },

      {
        id: "guide-qqplot",
        title: "Normal Q-Q plot of standardised residuals",
        body: `<p>The normal quantile-quantile (Q-Q) plot assesses whether the internally
standardised residuals from the random-effects model follow a standard normal
distribution — the key distributional assumption of the RE model.</p>

<h4>Standardised residuals</h4>
<p>For each study <em>i</em>:</p>
<pre>  zᵢ = (yᵢ − μ̂_RE) / √((vᵢ + τ²)(1 − hᵢ))</pre>
<p>where hᵢ is the study's share of the total weight; 1 − hᵢ allows for the study's own effect on μ̂. Under the RE model, these should be approximately i.i.d. N(0, 1) if the
model is correctly specified. The same residuals are reported in the Influence
diagnostics table.</p>

<h4>Constructing the plot</h4>
<p>The residuals are sorted from smallest to largest. For the <em>i</em>-th
sorted value (out of <em>k</em>), the corresponding theoretical normal quantile
is computed using Blom's formula (which R's <code>qqnorm()</code> also uses for up to 10 values):</p>
<pre>  qᵢ = Φ⁻¹( (i − 0.375) / (k + 0.25) )</pre>
<p>Each study appears as a point at (qᵢ, z₍ᵢ₎). Points are coloured
orange when |z| > 2 (hollow in the B&amp;W style).</p>

<h4>Reference line</h4>
<p>The dashed reference line is fitted through the first and third quartile
of both the theoretical and sample distributions — matching R's
<code>qqline()</code> convention. Under perfect normality the line has slope 1
and intercept 0; departure of the slope from 1 indicates scale misspecification,
and a non-zero intercept indicates a location shift.</p>

<h4>Interpretation</h4>
<ul>
  <li><strong>Points near the line</strong> — normality assumption is
  plausible.</li>
  <li><strong>S-shaped curve</strong> — lighter tails than normal (platykurtic);
  common when studies are few or τ² is small.</li>
  <li><strong>Inverted-S / heavy tails</strong> — heavier tails than normal
  (leptokurtic); suggests outlying studies or model misspecification.</li>
  <li><strong>Single extreme point</strong> — a single outlying study;
  inspect the Influence table and consider a sensitivity analysis.</li>
</ul>
<p>With small <em>k</em> (< 10) even random samples from a normal distribution
can look non-linear; interpret with caution and focus on gross departures.</p>

<h4>Verification</h4>
<p>Equivalent to <code>qqnorm(rstandard(res))</code> in metafor, where
<code>res = rma(yi, vi, method = "REML")</code>. The standardised residuals
equal those of <code>rstandard()</code>.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
          "Blom, G. (1958). <em>Statistical Estimates and Transformed Beta-Variables</em>. Wiley.",
        ],
      },

      {
        id: "guide-radial",
        title: "Radial (Galbraith) plot",
        body: `<p>The radial plot (also called the Galbraith plot) is a scatter plot designed to
display study-level precision and standardised effects simultaneously, making
outliers and heterogeneity visually apparent.</p>

<h4>Axes</h4>
<p>For each study <em>i</em> with effect estimate yᵢ and standard error seᵢ:</p>
<pre>  x-axis:  xᵢ = 1/seᵢ   (precision)
  y-axis:  yᵢ = yᵢ/seᵢ  (standardised effect, or z-score)</pre>
<p>Larger, more precise studies plot further to the right; all studies should
cluster near a line through the origin if the fixed-effect model is appropriate.</p>

<h4>Regression line and ±2 band</h4>
<p>Under the fixed-effect model the expected standardised effect is:</p>
<pre>  E[yᵢ/seᵢ] = θ_FE · (1/seᵢ)</pre>
<p>so the <strong>solid regression line</strong> through the origin has slope equal
to the fixed-effect pooled estimate θ_FE (= Σwᵢyᵢ / Σwᵢ with wᵢ = 1/seᵢ²).</p>
<p>The <strong>dashed ±2 lines</strong> are:</p>
<pre>  y = θ_FE · x ± 2</pre>
<p>A study outside this band has a standardised deviation from the FE line greater
than 2, which is approximately a 95% reference interval under homogeneity.</p>

<h4>Right-axis effect-size scale</h4>
<p>The secondary axis on the right converts y back to the original effect-size
scale. At the right edge of the plot (x = x_max), any y value corresponds to an
effect θ = y / x_max. The right axis tick labels therefore show the effect size
that each horizontal position represents for the most precise study in the
sample.</p>

<h4>Outlier highlighting</h4>
<p>Studies with |yᵢ/seᵢ − θ_FE · xᵢ| > 2 are highlighted in orange
(hollow in the B&amp;W style). These studies deviate from the FE line by more than 2 standardised units and are
candidates for sensitivity analysis. The count of outliers appears in the plot
title.</p>

<h4>Interpretation</h4>
<ul>
  <li><strong>Points near the regression line</strong> — consistent with the
  fixed-effect model; little between-study heterogeneity.</li>
  <li><strong>Wide vertical scatter</strong> — substantial heterogeneity; the
  random-effects model is more appropriate.</li>
  <li><strong>Orange points (outliers)</strong> — studies whose effects are
  inconsistent with the overall FE estimate; investigate for methodological
  differences.</li>
  <li><strong>Funnel shape</strong> — expected: small studies (left) scatter
  more than large studies (right).</li>
</ul>
<p>The radial plot is most useful for identifying specific outlying studies and
for visualising the relationship between precision and effect size. It
complements the funnel plot but is less affected by asymmetry due to publication
bias (because both axes depend on seᵢ in the same direction).</p>

<h4>Note on the regression line</h4>
<p>The slope is the <em>fixed-effect</em> estimate regardless of which
heterogeneity estimator is selected for the main analysis. This is intentional:
the line serves as a reference for homogeneity, not as the primary pooled
estimate.</p>`,
        citations: [
          "Galbraith, R. F. (1988). Graphical display of estimates having differing standard errors. <em>Technometrics, 30</em>(3), 271–281.",
          "Galbraith, R. F. (1994). Some applications of radial plots. <em>Journal of the American Statistical Association, 89</em>(428), 1232–1242.",
        ],
      },

      {
        id: "guide-baujat",
        title: "Baujat plot",
        body: `<p>A scatter plot that simultaneously displays two per-study diagnostics:</p>
<ul>
  <li><strong>x-axis</strong> — each study's contribution to Cochran's Q statistic
  (heterogeneity influence)</li>
  <li><strong>y-axis</strong> — each study's overall influence on the pooled estimate,
  measured as the squared standardised change in the fixed-effect estimate when that
  study is removed</li>
</ul>
<p>Dashed reference lines at the means of each axis divide the plot into four
quadrants. Studies in the upper-right quadrant simultaneously inflate heterogeneity
and shift the pooled estimate — the most important candidates for sensitivity
analysis.</p>
<p>The plot is a quick visual screen before formal leave-one-out or Cook's-distance
analysis. It does not replace quantitative influence diagnostics but is useful for
communicating patterns to a broad audience.</p>`,
        citations: [
          "Baujat, B., Mahé, C., Pignon, J.-P., & Hill, C. (2002). A graphical method for exploring heterogeneity in meta-analyses: Application to a meta-analysis of 65 trials. <em>Statistics in Medicine, 21</em>(18), 2641–2652.",
        ],
      },

      {
        id: "guide-labbe",
        title: "L'Abbé plot",
        body: `<p>Available for binary outcomes (OR, RR, RD). Each study is plotted as a
bubble with:</p>
<ul>
  <li><strong>x-axis</strong> — control-group event rate: c / (c + d)</li>
  <li><strong>y-axis</strong> — treatment-group event rate: a / (a + b)</li>
  <li><strong>bubble size</strong> — proportional to √N (total sample size)</li>
</ul>
<p>Two reference lines are drawn:</p>
<ul>
  <li>The <strong>dashed diagonal</strong> y = x marks the line of no treatment effect
  (equal event rates in both groups).</li>
  <li>The <strong>solid curve</strong> shows the pooled random-effects estimate:
  for OR the isoOR curve y = (OR·x)/(1 − x + OR·x); for RR the line y = RR·x;
  for RD the shift y = x + RD.</li>
</ul>
<p>Interpreting the plot:</p>
<ul>
  <li>Points above the diagonal indicate the treatment arm has a higher event rate
  than control; points below indicate a protective effect.</li>
  <li>If the cloud is curved rather than parallel to the pooled-estimate line,
  a <em>treatment × baseline-risk interaction</em> may be present: the treatment
  is more (or less) effective in higher-risk populations.</li>
  <li>Colour indicates subgroup (when a group column is populated).</li>
</ul>`,
        citations: [
          "L'Abbé, K. A., Detsky, A. S., & O'Rourke, K. (1987). Meta-analysis in clinical research. <em>Annals of Internal Medicine, 107</em>(2), 224–233.",
        ],
      },

      {
        id: "guide-gosh",
        title: "GOSH plot (Graphical Display of Study Heterogeneity)",
        body: `<p>For every non-empty subset of the k studies the GOSH plot computes the
fixed-effects pooled estimate μ̂ and I². Plotting μ̂ against I² (or Q, or subset
size n) for all subsets creates a fingerprint of how heterogeneity is structured
across the evidence base.</p>
<p><strong>What to look for:</strong></p>
<ul>
  <li><strong>Fan-shaped or bimodal clusters</strong> indicate one or more studies
  whose inclusion or exclusion fundamentally changes the pooled estimate or
  heterogeneity — strong candidates for sensitivity analysis.</li>
  <li><strong>A single compact cloud</strong> suggests the evidence base is consistent
  and no single study dominates.</li>
  <li><strong>Outlier subsets</strong> at extreme μ̂ or I² values usually trace back
  to a single influential study; colour-coding by subset size (n) helps identify
  which study is responsible.</li>
</ul>
<p><strong>Enumeration vs. sampling:</strong> For k ≤ 15 all 2<sup>k</sup> − 1
subsets are computed exactly (at most 32 767). For k ≤ 30 a random sample of
subsets is drawn (default 50 000); the sampling seed is fixed for reproducibility.
k &gt; 30 is not supported.</p>
<p><strong>Coverage warning for large k:</strong> At the default 50 000 subsets,
sampling coverage drops steeply with k — approximately 5% at k = 20 and under
0.01% at k = 30. Influential-study patterns remain visible in a random sample,
but the plot becomes a sparse point cloud rather than a complete fingerprint.
If k ≥ 20, consider raising "Max subsets" to 200 000 or more to improve
coverage; computation runs off the main thread so the UI stays responsive.</p>
<p><strong>Note:</strong> The GOSH plot uses fixed-effects pooling within each
subset regardless of the main analysis model, because the between-study variance
cannot be estimated reliably from small subsets.</p>`,
        citations: [
          "Olkin, I., Dahabreh, I. J., & Trikalinos, T. A. (2012). GOSH — a graphical display of study heterogeneity. <em>Research Synthesis Methods, 3</em>(3), 214–223.",
          "Harbord, R. M., & Higgins, J. P. T. (2008). Meta-regression in Stata. <em>Stata Journal, 8</em>(4), 493–519.",
        ],
      },

      {
        id: "guide-profile-lik-tau2",
        title: "Profile likelihood for τ²",
        body: `<p>The profile log-likelihood for τ² is obtained by substituting the
closed-form RE mean μ̂(τ²) = Σwᵢyᵢ / Σwᵢ (where wᵢ = 1/(vᵢ + τ²)) at each
value of τ², so the curve is computed in a single O(k) pass per grid point
with no inner optimisation required.</p>
<p><strong>ML profile:</strong><br>
<code>Lₚ(τ²) = −½ Σ[log(vᵢ+τ²) + wᵢ(yᵢ−μ̂)²]</code></p>
<p><strong>REML profile</strong> adds one term to account for estimating μ:<br>
<code>L_REML(τ²) = Lₚ(τ²) − ½ log(Σwᵢ)</code></p>
<p>The curve is shifted so its peak is at 0; τ̂² appears as a vertical line at
the maximum. The 95% confidence interval is the set of τ² values where the
shifted curve exceeds −χ²(1, 0.95)/2 ≈ −1.921 (likelihood-ratio inversion).
The lower CI bound is clipped to 0 when the profile at τ² = 0 lies above the
threshold, which is common for datasets with low heterogeneity.</p>
<p><strong>Difference from the Q-profile CI:</strong> The τ² CI in the summary
table uses the Q-profile method, which inverts a χ² pivot based on Cochran's Q —
a moment-based approach. The profile likelihood CI is derived from the full
likelihood function. The two methods agree for large k but can differ noticeably
when k is small. Neither uniformly dominates; the profile likelihood CI is
generally preferred when ML or REML is used.</p>
<p>Only available when the τ² estimator is ML or REML. The section is hidden for
moment estimators (DL, PM, HS, etc.) that have no associated likelihood.</p>`,
        citations: [
          "Hardy, R. J., & Thompson, S. G. (1996). A likelihood approach to meta-analysis with random effects. <em>Statistics in Medicine, 15</em>(6), 619–629.",
          "Viechtbauer, W. (2007). Confidence intervals for the amount of heterogeneity in meta-analysis. <em>Statistics in Medicine, 26</em>(1), 37–52.",
        ],
      },

      {
        id: "guide-funnel-plot",
        title: "Funnel plot (publication-bias diagnostic)",
        body: `<p>See the <strong>Publication Bias → Funnel plot</strong> section above for
a full description. The funnel plot is the primary graphical tool for
detecting small-study effects and publication bias. Toggle between standard and
contour-enhanced modes; contour-enhanced shades regions by significance level
(α = .10, .05, .01) to help distinguish bias from genuine heterogeneity.</p>`,
        citations: [
          "Sterne, J. A. C., & Egger, M. (2001). Funnel plots for detecting bias in meta-analysis: Guidelines on choice of axis. <em>Journal of Clinical Epidemiology, 54</em>(10), 1046–1055.",
        ],
      },

      {
        id: "guide-orchard",
        title: "Orchard plot",
        body: `<p>An enhanced forest plot that overlays the raw study estimates on a
beeswarm distribution, scaled by precision. Provides a richer visual sense
of the distribution of effect sizes than the standard forest plot,
especially for large k.</p>
<p>The diamond and the dark band show the pooled estimate and its confidence
interval, the pale band the prediction interval. Study points are spread
vertically to avoid overlap, and are larger for a smaller SE.</p>
<p>With groups, each group has its own row, with its own estimate and
confidence interval from the subgroup analysis, and there is no prediction
interval. A group of one study has no estimate. Studies without a group and
studies imputed by trim-and-fill are in rows of their own, as they are not in
the estimate of any group.</p>`,
        citations: [
          "Nakagawa, S., Lagisz, M., O'Dea, R. E., Rutkowska, J., Yang, Y., Noble, D. W. A., & Senior, A. M. (2021). The orchard plot: Cultivating a forest plot for use in ecology, evolution, and beyond. <em>Research Synthesis Methods, 12</em>(1), 4–12.",
        ],
      },

      {
        id: "guide-caterpillar",
        title: "Caterpillar plot (ranked CI)",
        body: `<p>Studies sorted by effect size with their confidence intervals displayed
as horizontal lines. The ordering makes it easy to identify extreme studies
and to see whether the distribution of effects is approximately normal —
a key assumption of the random-effects model.</p>
<p>The solid vertical line is the pooled estimate; a dashed line marks no effect, if there is
such a value and it is near the studies. Colours show the groups, if there are any (line styles
and markers in the B&amp;W style). Wide intervals relative to adjacent studies indicate low-precision studies.</p>`,
        citations: [
          "Anzures-Cabrera, J., & Higgins, J. P. T. (2010). Graphical displays for meta-analysis: An overview with suggestions for practice. <em>Research Synthesis Methods, 1</em>(1), 66–80.",
        ],
      },

      {
        id: "guide-cumulative",
        title: "Cumulative meta-analysis",
        body: `<p>Re-runs the meta-analysis after each successive study is added (in a
specified order). Useful for seeing how the pooled estimate and its
precision evolved over time, and for detecting whether the evidence base
had already converged before the most recent studies were conducted.</p>
<p>Available ordering options: input order, most/least precise first,
effect ascending/descending.</p>
<p>For ratios (OR, RR, HR) the forest plot has a log axis, as the other plots.</p>
<p>With a <a href="#guide-glmm">GLMM</a>, each step is a GLMM of its own. The first step is that study's
own estimate, or empty if the study says nothing about the effect.</p>
<p>A <strong>cumulative funnel plot</strong> is also generated, showing the
funnel at each cumulative step. A slider controls which step is displayed,
making it possible to observe how the funnel shape and any apparent asymmetry
evolve as studies are added.</p>`,
        citations: [
          "Lau, J., Schmid, C. H., & Chalmers, T. C. (1995). Cumulative meta-analysis of clinical trials builds evidence for exemplary medical care. <em>Journal of Clinical Epidemiology, 48</em>(1), 45–57.",
        ],
      },

      {
        id: "guide-rob",
        title: "Risk-of-bias plots",
        body: `<p>Two complementary visualisations of risk-of-bias assessments entered in
the RoB panel:</p>
<ul>
  <li><strong>Traffic light plot:</strong> A study × domain grid showing each
  study's rating for each domain as a coloured symbol with a sign:
  + Low, − Some concerns, × High, ? No information; a dash where nothing was entered. Useful for identifying patterns: e.g. all studies
  have high RoB for a specific domain.</li>
  <li><strong>Summary bar chart:</strong> Stacked horizontal bars per domain
  showing the percentage of studies at each rating level. Provides a quick
  overall picture of where the evidence base is weakest.</li>
</ul>
<p>These plots follow the Cochrane RoB 2 visual conventions. The domains are user-defined.</p>`,
        citations: [
          "Sterne, J. A. C., Savović, J., Page, M. J., Elbers, R. G., Blencowe, N. S., Boutron, I., Cates, C. J., Cheng, H.-Y., Corbett, M. S., Eldridge, S. M., Emberson, J. R., Hernán, M. A., Hopewell, S., Hróbjartsson, A., Junqueira, D. R., Jüni, P., Kirkham, J. J., Lasserson, T., Li, T., McAleenan, A., … Higgins, J. P. T. (2019). RoB 2: A revised tool for assessing risk of bias in randomised trials. <em>BMJ, 366</em>, l4898.",
        ],
      },
    ],
  },

  {
    id: "bayes-meta",
    heading: "Bayesian Meta-Analysis",
    topics: [

      {
        id: "guide-bayes-meta",
        title: "Bayesian normal-normal model",
        body: `<p>The Bayesian meta-analysis fits a <strong>conjugate
normal-normal random-effects model</strong>:</p>
<ul>
  <li>Within-study: y<sub>i</sub> | θ<sub>i</sub> ~ N(θ<sub>i</sub>, v<sub>i</sub>)</li>
  <li>Between-study: θ<sub>i</sub> | μ, τ ~ N(μ, τ²)</li>
  <li>Prior on μ: N(μ₀, σ<sub>μ</sub>²) — conjugate, centred on <em>μ₀</em></li>
  <li>Prior on τ: HalfNormal(σ<sub>τ</sub>) — weakly informative, keeps τ ≥ 0</li>
</ul>
<p><strong>Computation:</strong> Because the prior on μ is conjugate
given τ, the posterior of μ|τ is analytic — a normal distribution with
mean m(τ) and variance V(τ) obtainable in closed form. Only τ has to be integrated
numerically. Each value of τ has a weight proportional to the marginal
likelihood p(y|τ) multiplied by the half-normal prior on τ. The app first finds the range of τ that
matters for these data, however small or large, and then uses Simpson's rule on 401 points in it.
Results agree with the R package <code>bayesmeta</code>.</p>
<p>The marginal posterior of μ is then a mixture of normals,
Σ<sub>g</sub> w<sub>g</sub> N(μ; m<sub>g</sub>, V<sub>g</sub>), giving
smooth posterior summaries without MCMC.</p>
<p><strong>Prior inputs:</strong></p>
<ul>
  <li><em>μ₀</em> — prior mean for the overall effect (default 0)</li>
  <li><em>σ<sub>μ</sub></em> — prior SD for the overall effect (default 1).
    Smaller values regularise more strongly toward μ₀.</li>
  <li><em>σ<sub>τ</sub></em> — scale of the HalfNormal prior on τ (default 0.5).
    Values around 0.3–1 are conventional for log-ratio scales;
    use a larger value for raw-mean-difference scales.</li>
</ul>
<p><strong>Bayes Factor BF<sub>10</sub>:</strong> The Bayes Factor quantifies
evidence for H<sub>1</sub> (μ ≠ 0) relative to H<sub>0</sub> (μ = 0)
without requiring a significance threshold. It is the ratio of the
marginal likelihoods, the probability of the data averaged over each model's prior:</p>
<p style="text-align:center">BF<sub>10</sub> = p(y | H<sub>1</sub>) / p(y | H<sub>0</sub>)</p>
<p>The prior on τ is the same in both models. This equals the Savage-Dickey density ratio, the prior
density of μ at 0 divided by its posterior density at 0, but stays accurate for very strong evidence.</p>
<p>Jeffreys (1961) interpretation scale:</p>
<table border="1" style="border-collapse:collapse;font-size:0.9em;margin:4px 0">
  <tr><th style="padding:2px 6px">BF<sub>10</sub></th><th style="padding:2px 6px">Evidence for H<sub>1</sub></th></tr>
  <tr><td>&gt; 100</td><td>Decisive</td></tr>
  <tr><td>30 – 100</td><td>Very strong</td></tr>
  <tr><td>10 – 30</td><td>Strong</td></tr>
  <tr><td>3 – 10</td><td>Moderate</td></tr>
  <tr><td>1 – 3</td><td>Anecdotal</td></tr>
  <tr><td>&lt; 1</td><td>Supports H<sub>0</sub></td></tr>
</table>
<p>BF<sub>01</sub> = 1 / BF<sub>10</sub> measures support for H<sub>0</sub>.
The log(BF<sub>10</sub>) is also reported on a natural-log scale.</p>
<p>Note: BF<sub>10</sub> depends on the prior. A wider prior on μ
(larger σ<sub>μ</sub>) penalises H<sub>1</sub> more heavily because
the prior spreads probability mass away from the data, reducing
BF<sub>10</sub>. Reporting σ<sub>μ</sub> alongside BF<sub>10</sub>
ensures reproducibility.</p>
<p><strong>Outputs:</strong></p>
<ul>
  <li>Posterior mean, posterior SD, and 95 % credible interval for μ (overall effect)</li>
  <li>Posterior mean, posterior SD, and 95 % credible interval for τ (heterogeneity SD)</li>
  <li>BF<sub>10</sub>, log(BF<sub>10</sub>), and Jeffreys-scale interpretation; BF<sub>01</sub> = 1/BF<sub>10</sub> is additionally shown when BF<sub>10</sub> &lt; 1 (evidence favouring the null)</li>
  <li>Plots of the marginal posterior densities for μ and τ</li>
</ul>
<p><strong>Prior inputs</strong> are accessible in the
<em>Bayesian Meta-Analysis</em> section of the Results tab.</p>
<p><strong>Diffuse priors:</strong> Setting σ<sub>μ</sub> and σ<sub>τ</sub>
to large values (e.g., 100) yields results close to the frequentist
random-effects estimate. The posterior mean of μ will approach the REML
pooled estimate when the prior is uninformative.</p>
<p><strong>Prior sensitivity:</strong> Bayesian conclusions can depend on prior
choices, especially with few studies or high heterogeneity. Recommended
practice is to re-run the analysis with at least two prior specifications
(e.g., the default σ<sub>τ</sub> = 0.5 and a more diffuse σ<sub>τ</sub> = 1 or
2) and check whether the posterior mean and CrI change substantially. If
results are robust across plausible priors, conclusions are more credible.
Turner et al. (2012) provide empirically derived prior distributions for τ
in medical research settings that can inform σ<sub>τ</sub> choice.</p>
<p><strong>Interpretation:</strong> Credible intervals (CrI) have a direct
probability interpretation — there is a 95 % posterior probability that μ
lies within the reported interval, given the data and prior. This differs from
the frequentist confidence interval, which is a statement about the procedure
rather than the specific interval.</p>`,
        citations: [
          "Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013). <em>Bayesian Data Analysis</em> (3rd ed.). CRC Press.",
          "Higgins, J. P. T., & Whitehead, A. (1996). Borrowing strength from external trials in a meta-analysis. <em>Statistics in Medicine, 15</em>(24), 2733–2749.",
          "Jeffreys, H. (1961). <em>Theory of Probability</em> (3rd ed.). Oxford University Press.",
          "Turner, R. M., Davey, J., Clarke, M. J., Thompson, S. G., & Higgins, J. P. T. (2012). Predicting the extent of heterogeneity in meta-analysis, using empirical data from the Cochrane Database of Systematic Reviews. <em>International Journal of Epidemiology, 41</em>(3), 818–827.",
          "Wagenmakers, E.-J., Lodewyckx, T., Kuriyal, H., & Grasman, R. (2010). Bayesian hypothesis testing for psychologists: A tutorial on the Savage-Dickey method. <em>Cognitive Psychology, 60</em>(3), 158–189.",
        ],
      },

      {
        id: "guide-prior-sensitivity",
        title: "Prior Sensitivity Analysis",
        body: `<p>Prior sensitivity analysis systematically checks how Bayesian
conclusions change across a range of prior specifications. Because a
single prior choice may not be universally defensible, running the same
model under multiple plausible priors reveals whether the posterior is
robust or prior-driven.</p>
<p><strong>Grid:</strong> The analysis loops <code>bayesMeta()</code>
over a 3 × 3 grid of prior pairs:</p>
<ul>
  <li>σ<sub>μ</sub> ∈ {0.5, 1, 2} — tight to diffuse prior on the
      pooled effect</li>
  <li>σ<sub>τ</sub> ∈ {0.25, 0.5, 1} — tight to diffuse prior on
      between-study SD</li>
</ul>
<p>The prior mean μ₀ is taken from the current Bayesian prior settings.
Each of the 9 combinations yields a posterior mean μ, credible interval,
and Bayes Factor BF<sub>10</sub>.</p>
<p><strong>Interpretation:</strong></p>
<ul>
  <li><strong>Robust</strong> — the posterior mean and CrI are stable
      across the grid; conclusions do not depend on the prior choice.</li>
  <li><strong>Prior-sensitive</strong> — the posterior mean shifts
      substantially as the prior narrows; the data are insufficient to
      overwhelm the prior. Interpret with caution and report the
      sensitivity table alongside the primary Bayesian result.</li>
</ul>
<p><strong>Diffuse-prior check:</strong> With σ<sub>μ</sub> = 2 and
σ<sub>τ</sub> = 1, the posterior mean should approach the frequentist
REML estimate (shown in the main Bayesian table as a comparison row).
Large disagreement may indicate prior-data conflict or a very small k.</p>
<p><strong>How to run:</strong> The sensitivity table runs automatically
alongside the main Bayesian analysis and appears immediately below the
primary Bayesian results. It is also included in HTML and DOCX reports
when exported.</p>`,
        citations: [
          "Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013). <em>Bayesian Data Analysis</em> (3rd ed.). CRC Press.",
          "Turner, R. M., Davey, J., Clarke, M. J., Thompson, S. G., & Higgins, J. P. T. (2012). Predicting the extent of heterogeneity in meta-analysis, using empirical data from the Cochrane Database of Systematic Reviews. <em>International Journal of Epidemiology, 41</em>(3), 818–827.",
        ],
      },

    ],
  },

  // ------------------------------------------------------------------ //
  // Data Entry                                                          //
  // ------------------------------------------------------------------ //
  {
    id: "data-entry",
    heading: "Data Entry",
    topics: [

      {
        id: "guide-keyboard-shortcuts",
        title: "Keyboard shortcuts",
        body: `<p>All shortcuts work while the Input tab is active.</p>
<table border="1" style="border-collapse:collapse">
  <thead><tr><th style="padding:4px 10px">Shortcut</th><th style="padding:4px 10px">Action</th></tr></thead>
  <tbody>
    <tr><td style="padding:3px 8px"><kbd>Ctrl+Enter</kbd> / <kbd>Cmd+Enter</kbd></td><td style="padding:3px 8px">Run analysis and switch to Results tab</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Ctrl+Shift+C</kbd> / <kbd>Cmd+Shift+C</kbd></td><td style="padding:3px 8px">Clear the table that is shown (can be undone)</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Alt+↑</kbd> / <kbd>Alt+↓</kbd></td><td style="padding:3px 8px">Move the focused row up or down (keyboard alternative to drag-reorder)</td></tr>
    <tr><td style="padding:3px 8px"><kbd>←</kbd> / <kbd>→</kbd></td><td style="padding:3px 8px">Navigate forest plot pages (when Results tab is active and focus is not in a text field)</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Escape</kbd></td><td style="padding:3px 8px">Close what is on top: the help, a settings panel or the import preview</td></tr>
  </tbody>
</table>`,
        citations: [],
      },

    ],
  },

  // ------------------------------------------------------------------ //
  {
    id: "reliability",
    heading: "Reliability (Cronbach's α)",
    topics: [
      {
        id: "guide-cronbach-alpha",
        title: "Cronbach's α — ARAW, ABT, AHW",
        body: `<p>Three variance-stabilising transformations for meta-analysing Cronbach's α (internal-consistency reliability). All require three inputs per study: <strong>α</strong> (observed reliability), <strong>k</strong> (number of scale items), and <strong>n</strong> (sample size).</p>

<table border="1" style="border-collapse:collapse;margin:0.5em 0">
  <thead><tr>
    <th style="padding:4px 8px">Type</th>
    <th style="padding:4px 8px">yi</th>
    <th style="padding:4px 8px">vi</th>
    <th style="padding:4px 8px">Display scale</th>
  </tr></thead>
  <tbody>
    <tr>
      <td style="padding:3px 8px"><strong>ARAW</strong></td>
      <td style="padding:3px 8px">α (raw)</td>
      <td style="padding:3px 8px">2k(1−α)² / [(k−1)(n−2)]</td>
      <td style="padding:3px 8px">α directly</td>
    </tr>
    <tr>
      <td style="padding:3px 8px"><strong>ABT</strong></td>
      <td style="padding:3px 8px">−ln(1−α)</td>
      <td style="padding:3px 8px">2k / [(k−1)(n−2)]</td>
      <td style="padding:3px 8px">Back-transformed to α = 1 − e<sup>−yi</sup></td>
    </tr>
    <tr>
      <td style="padding:3px 8px"><strong>AHW</strong></td>
      <td style="padding:3px 8px">1 − (1−α)<sup>1/3</sup></td>
      <td style="padding:3px 8px">18k(n−1)(1−α)<sup>2/3</sup> / [(k−1)(9n−11)²]</td>
      <td style="padding:3px 8px">Back-transformed to α = 1 − (1−yi)³</td>
    </tr>
  </tbody>
</table>

<p><strong>Choosing a transformation:</strong></p>
<ul>
  <li><strong>ARAW</strong> — simplest; works well for moderate α (0.6–0.9) and large n. Variance stabilisation is incomplete near 0 or 1.</li>
  <li><strong>ABT</strong> — Bonett's (2002) log transform gives better variance stabilisation across a wide range of α values and is generally preferred over ARAW. The pooled estimate is back-transformed to the α scale for display.</li>
  <li><strong>AHW</strong> — Hakstian &amp; Whalen's (1976) cube-root transform. Similar properties to ABT. The pooled estimate is back-transformed to the α scale for display.</li>
</ul>
<p>With ABT and AHW, a confidence limit that comes out below α = 0 is shown as 0, and with AHW one above 1 as 1, as in metafor
(<code>transf.iabt</code>, <code>transf.iahw</code>). For α = 0.05 with 3 items and 12 people, ABT gives 0.050 [0.000, 0.675]. ARAW has no
transformation, so its limits are shown as they are.</p>

<p>All three implementations match metafor's <code>escalc(measure="ARAW"/"ABT"/"AHW")</code> formulas.</p>`,
        citations: [
          "Feldt, L. S. (1965). The approximate sampling distribution of Kuder-Richardson reliability coefficient twenty. <em>Psychometrika</em>, 30(3), 357–370.",
          "Bonett, D. G. (2002). Sample size requirements for testing and estimating coefficient alpha. <em>Journal of Educational and Behavioral Statistics</em>, 27(4), 335–340.",
          "Hakstian, A. R., &amp; Whalen, T. E. (1976). A k-sample significance test for independent alpha coefficients. <em>Psychometrika</em>, 41(2), 219–231.",
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ //
  // Multivariate Meta-Analysis                                           //
  // ------------------------------------------------------------------ //
  {
    id: "multivariate-ma",
    heading: "Multivariate Meta-Analysis",
    topics: [

      {
        id: "guide-multivariate",
        title: "Multivariate Meta-Analysis (known within-study covariance)",
        body: `<p>Multivariate meta-analysis models multiple correlated outcomes from the same
set of studies jointly, explicitly accounting for their within-study and between-study
covariance. Treating correlated outcomes as independent (three-level or RVE) ignores
the sign and magnitude of those correlations; the multivariate model estimates them
from the data and produces correctly calibrated standard errors.</p>

<p><strong>Input layout:</strong> Switch to <em>Multivariate</em> mode using the tabs at the
top-left of the input panel. The settings strip then shows:</p>
<ul>
  <li><strong>Ψ</strong> — between-study covariance structure (CS / Diag / UN)</li>
  <li><strong>τ²</strong> — estimation method (REML / ML)</li>
  <li><strong>Variables ▾</strong> — add moderator columns to the data table</li>
  <li><strong>Settings ▾</strong> — slope specification, assumed within-study ρ, and CI width</li>
</ul>
<p>CI width is shared with Standard mode; changing it in either mode updates both.</p>

<p><strong>When to use:</strong> A study contributes two or more outcome types
(e.g. pain and function, anxiety and depression, two laboratory endpoints) and the
within-study covariance between those outcomes can be estimated from the reported
data or assumed from the literature.</p>

<p><strong>Model:</strong> Stack all observations from all studies into a single vector
<em>y</em> (length ≤ k·P, where k = studies, P = outcomes). The marginal covariance is</p>
<pre>  Ω = V + Z Ψ Zʹ</pre>
<p>where <strong>V</strong> is a known block-diagonal sampling covariance matrix (one
block per study), <strong>Z</strong> is the study indicator matrix, and <strong>Ψ</strong> is
the unknown P×P between-study covariance matrix estimated from the data.</p>

<p><strong>Estimation:</strong> REML (default) or ML via BFGS optimizer. REML is preferred
because it accounts for uncertainty in the fixed effects when estimating Ψ; ML is
required when comparing models with different fixed-effect structures (e.g. via LRT).</p>

<p><strong>Ψ structures:</strong></p>
<ul>
  <li><strong>CS (Compound Symmetric):</strong> Ψ = τ²[(1−ρ)I + ρ11ʹ]. All outcomes share
    a common variance τ² and a common between-study correlation ρ. Two parameters. ρ is at least
    −1/(P − 1), because Ψ is not a covariance matrix below that; metafor allows lower values, so results
    can differ when the estimate is at this limit. The
    most parsimonious and numerically stable choice; recommended when the number of studies
    is small relative to the number of outcomes.</li>
  <li><strong>Diagonal (Diag):</strong> Ψ = diag(τ²₁, …, τ²ₚ). Separate variances per
    outcome but zero between-study correlation. P parameters. Useful when outcomes are
    conceptually independent at the between-study level.</li>
  <li><strong>Unstructured (UN):</strong> Ψ = LLʹ (Cholesky parameterisation, P(P+1)/2
    parameters). Each variance and covariance is estimated freely. Most flexible but
    requires many studies to estimate reliably; can produce near-singular Ψ with sparse data.</li>
</ul>

<p><strong>Within-study covariance (vcalc):</strong> When raw individual-level data are
unavailable, the within-study covariance between outcomes j and k in study i is
estimated as</p>
<pre>  V_jk = ρ · √(v_j · v_k)</pre>
<p>where ρ is an assumed within-study correlation (typically obtained from the
literature or a sensitivity range) and v_j, v_k are the sampling variances. This is
the constant-ρ approximation implemented by metafor's <code>vcalc()</code> function
(Viechtbauer, 2010).</p>

<p><strong>Fixed effects (β):</strong> The pooled effect for each outcome is estimated by
generalised least squares: β̂ = (XʹΩ⁻¹X)⁻¹ XʹΩ⁻¹y, with standard errors from the
diagonal of (XʹΩ⁻¹X)⁻¹.</p>

<p><strong>Meta-regression:</strong> Continuous moderators may be added with either
common slopes (one β per moderator, shared across all outcomes) or separate slopes
(one β per moderator per outcome). In rma.mv() terms, common slopes correspond to
<code>mods = ~ outcome + x - 1</code> and separate slopes to
<code>mods = ~ outcome + outcome:x - 1</code>.</p>

<p><strong>Heterogeneity statistics:</strong></p>
<ul>
  <li><strong>Q<sub>E</sub></strong> — residual Cochran Q, evaluated at Ψ = 0 (V-only).
    Tests whether the observed spread of effects exceeds sampling error after accounting
    for fixed effects. df = n − q (n = observations, q = fixed-effect parameters).</li>
  <li><strong>I²</strong> — for each outcome j: τ²<sub>j</sub> / (τ²<sub>j</sub> + ṽ<sub>j</sub>), as on metafor's website
    (&ldquo;I² for Multilevel and Multivariate Models&rdquo;). The typical sampling variance ṽ<sub>j</sub> uses all studies and the
    correlations of their sampling errors, so I² also depends on the chosen ρ: ṽ<sub>j</sub> = (n<sub>j</sub> − 1) / Σdiag(P)<sub>j</sub>, with
    P = W − WX(XʹWX)⁻¹XʹW, W = V⁻¹ and n<sub>j</sub> the number of effects on outcome j. With moderators, n<sub>j</sub> − 1 becomes n<sub>j</sub> minus
    the coefficients of outcome j. A common slope counts for n<sub>j</sub> / n of a coefficient, where n is the number of effects on all outcomes
    in which the moderator varies. That division is a choice of this app: metafor's website has no formula per outcome for a model with moderators. An outcome with a single study has no I² (&ldquo;—&rdquo;).</li>
  <li><strong>Q<sub>M</sub></strong> — omnibus Wald test that all moderator coefficients are 0;
    χ²(m), where m is their number. The pooled effects are not part of the test. Shown only when moderators are present.
    Matches <code>anova(res, btt = ...)</code> in metafor with the moderator coefficients; the Q<sub>M</sub> that
    <code>rma.mv()</code> prints for a model without an intercept also tests the pooled effects.</li>
  <li><strong>AIC, BIC, AICc</strong> — count the fixed effects and the parameters of Ψ, as in metafor. With
    REML they can only be compared between models with the same fixed effects. A correlation between two outcomes
    that no study reports together cannot be estimated; it is shown as — and not counted.</li>
</ul>
<p>The likelihood can have several maxima, so the search starts from several values of Ψ and keeps the best.</p>

<p><strong>CI method:</strong> The CI dropdown in the settings strip controls how
confidence intervals and p-values are computed for the pooled effects.</p>
<ul>
  <li><strong>Normal (z):</strong> Wald CIs using the standard normal quantile (z = 1.96 for
    95%). Fast and invariant to sample size; appropriate when k is large. Matches
    <code>rma.mv(test = "z")</code> in metafor.</li>
  <li><strong>t-distribution:</strong> Uses a t-critical value with df = n − q (n = total
    observations, q = number of fixed-effect parameters) for both CIs and individual
    coefficient p-values. The omnibus Q<sub>M</sub> Wald statistic is divided by its
    degrees of freedom m and referred to an F(m, df) distribution. More conservative
    than the z-test; recommended when the number of studies is small. Matches
    <code>rma.mv(test = "t")</code> in metafor.</li>
</ul>
<p>CI width (the nominal coverage level, e.g. 95%) is shared between Standard and
Multivariate modes; changing it in one mode updates the other automatically.</p>

<p><strong>Caution on over-parameterisation:</strong> The UN structure requires
P(P+1)/2 parameters to estimate Ψ. As a rough guideline, each variance parameter
needs at least 3–5 studies to estimate reliably; the app will warn when the ratio
is unfavourable. The CS structure is a reasonable default when k is small.</p>`,
        citations: [
          "Berkey, C. S., Hoaglin, D. C., Antczak-Bouckoms, A., Mosteller, F., &amp; Colditz, G. A. (1998). Meta-analysis of multiple outcomes by regression with random effects. <em>Statistics in Medicine</em>, 17(22), 2537–2550.",
          "Jackson, D., Riley, R., &amp; White, I. R. (2011). Multivariate meta-analysis: Potential and promise. <em>Statistics in Medicine</em>, 30(20), 2481–2498.",
          "Riley, R. D., Abrams, K. R., Sutton, A. J., Lambert, P. C., &amp; Thompson, J. R. (2007). Bivariate random-effects meta-analysis and the estimation of between-study correlation. <em>BMC Medical Research Methodology</em>, 7, 3.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software</em>, 36(3), 1–48.",
        ],
      },

    ],
  },

];

// ------------------------------------------------------------------ //
// Cross-link map: help.js key → guide topic id                        //
// ------------------------------------------------------------------ //
export const HELP_TO_GUIDE = {
  "mv.model":         "guide-multivariate",
  "mv.ci":            "guide-multivariate",
  "mv.struct":        "guide-multivariate",
  "mv.forest":        "guide-multivariate",
  "mv.method":        "guide-multivariate",
  "mv.rho":           "guide-multivariate",
  "effect.SMD":       "guide-smd",
  "effect.SMDH":      "guide-smdh",
  "effect.SMD1":      "guide-smd1",
  "effect.MD":        "guide-md",
  "effect.MD_paired": "guide-md-paired",
  "effect.SMD_paired":"guide-smd-paired",
  "effect.SMCC":      "guide-smcc",
  "effect.ROM":       "guide-rom",
  "effect.CVR":       "guide-cvr",
  "effect.VR":        "guide-vr",
  "effect.OR":        "guide-or",
  "effect.RR":        "guide-rr",
  "effect.RD":        "guide-rd",
  "effect.AS":        "guide-as",
  "effect.YUQ":       "guide-yuq",
  "effect.YUY":       "guide-yuq",
  "effect.HR":        "guide-hr",
  "effect.IRR":       "guide-irr",
  "effect.IRD":       "guide-ird",
  "effect.IRSD":      "guide-ird",
  "effect.IR":        "guide-ir",
  "effect.MN":        "guide-mn",
  "effect.MNLN":      "guide-mnln",
  "effect.COR":       "guide-zcor",
  "effect.UCOR":      "guide-ucor",
  "effect.ZCOR":      "guide-zcor",
  "effect.PCOR":      "guide-zcor",
  "effect.ZPCOR":     "guide-zcor",
  "effect.RPB":       "guide-rpb",
  "effect.RBIS":      "guide-rpb",
  "effect.R2":        "guide-r2",
  "effect.ZR2":       "guide-r2",
  "effect.PHI":       "guide-proportions",
  "effect.RTET":      "guide-rpb",
  "effect.PR":        "guide-proportions",
  "effect.PLN":       "guide-proportions",
  "effect.PLO":       "guide-proportions",
  "effect.PAS":       "guide-proportions",
  "effect.PFT":       "guide-proportions",
  "effect.GOR":       "guide-yuq",
  "effect.GENERIC":   "guide-generic",
  "tau.DL":           "guide-dl",
  "tau.REML":         "guide-reml",
  "tau.EB":           "guide-eb",
  "tau.PM":           "guide-pm",
  "tau.ML":           "guide-reml",
  "tau.HS":           "guide-tau-overview",
  "tau.HE":           "guide-tau-overview",
  "tau.SJ":           "guide-tau-overview",
  "tau.GENQ":         "guide-tau-overview",
  "tau.SQGENQ":       "guide-tau-overview",
  "tau.DLIT":         "guide-dl",
  "tau.EBLUP":        "guide-reml",
  "tau.HSk":          "guide-tau-overview",
  "tau.PMM":          "guide-pmm",
  "tau.GENQM":        "guide-genqm",
  "ci.normal":        "guide-ci-normal",
  "ci.KH":            "guide-ci-kh",
  "ci.t":             "guide-ci-t",
  "ci.PL":            "guide-ci-pl",
  "ci.width":         "guide-ci-normal",
  "het.Q":            "guide-cochran-q",
  "het.I2":           "guide-i2",
  "het.tau2":         "guide-tau2",
  "het.H2":           "guide-i2",
  "het.pred":         "guide-prediction-interval",
  "pool.cles":        "guide-cles",
  "bias.egger":       "guide-egger",
  "bias.begg":        "guide-begg",
  "bias.trimfill":    "guide-trimfill",
  "bias.fsn":         "guide-fsn",
  "bias.tes":         "guide-tes",
  "bias.waap":        "guide-waap-wls",
  "bias.fatpet":      "guide-fatpet",
  "bias.petpeese":    "guide-petpeese",
  "bias.hc":          "guide-hc",
  "bias.harbord":     "guide-binary-bias",
  "bias.peters":      "guide-binary-bias",
  "bias.deeks":       "guide-binary-bias",
  "bias.ruecker":     "guide-binary-bias",
  "bias.rueckertau2": "guide-binary-bias",
  "cumorder.input":           "guide-cumulative",
  "cumorder.precision_desc":  "guide-cumulative",
  "cumorder.precision_asc":   "guide-cumulative",
  "cumorder.effect_asc":      "guide-cumulative",
  "cumorder.effect_desc":     "guide-cumulative",
  "sens.loo":         "guide-forest",
  "sens.estimator":   "guide-tau-overview",
  "bias.pcurve":      "guide-pcurve",
  "bias.puniform":    "guide-puniform",
  "sel.model":        "guide-selection-model",
  "sel.halfnorm":     "guide-sel-halfnorm",
  "sel.power":        "guide-sel-power",
  "sel.negexp":       "guide-sel-negexp",
  "sel.beta":         "guide-sel-beta",
  "diag.blup":        "guide-blup",
  "diag.baujat":      "guide-baujat",
  "diag.labbe":       "guide-labbe",
  "diag.gosh":        "guide-gosh",
  "diag.profileLik":  "guide-profile-lik-tau2",
  "diag.influence":   "guide-influence",
  "diag.dffits":      "guide-dffits",
  "diag.covratio":    "guide-covratio",
  "diag.subgroup":       "guide-subgroup",
  "diag.metaregression": "guide-metaregression",
  "mreg.lrt":            "guide-metaregression",
  "mreg.contrasts":      "guide-custom-contrasts",
  "perm.run":            "guide-permutation-test",
  "perm.iter":           "guide-permutation-test",
  "diag.locationscale":  "guide-location-scale",
  "input.scaleModerators": "guide-location-scale",
  "diag.qqplot":         "guide-qqplot",
  "diag.radial":         "guide-radial",
  "reg.aic":             "guide-aic-bic",
  "reg.mcc":             "guide-mcc",
  "input.moderators":    "guide-subgroup",
  "input.interactions":  "guide-interactions",
  "input.rob":           "guide-rob",
  "bayes.model":         "guide-bayes-meta",
  "bayes.tau":           "guide-bayes-meta",
  "bayes.sensitivity":   "guide-prior-sensitivity",
  "plot.theme":          "guide-plot-themes",
  "plot.forest":         "guide-forest",
  "plot.funnel":         "guide-funnel-plot",
  "plot.cumulative":     "guide-cumulative",
  "plot.orchard":        "guide-orchard",
  "plot.caterpillar":    "guide-caterpillar",
  "plot.rob":            "guide-rob",
  "tau.MH":              "guide-mantel-haenszel",
  "tau.Peto":            "guide-mantel-haenszel",
  "tau.GLMM":            "guide-glmm",
  "cluster.id":          "guide-cluster-robust",
  "cluster.robust":      "guide-cluster-robust",
  "rve.model":           "guide-rve",
  "threelevel.model":    "guide-three-level",
  "threelevel.tau2":     "guide-three-level",
  "threelevel.I2":       "guide-three-level",
  "keyboard.shortcuts":  "guide-keyboard-shortcuts",
  "effect.ARAW":         "guide-cronbach-alpha",
  "effect.ABT":          "guide-cronbach-alpha",
  "effect.AHW":          "guide-cronbach-alpha",
};

// ------------------------------------------------------------------ //
// DOM renderer                                                         //
// ------------------------------------------------------------------ //

let _rendered = false;

/**
 * Build the guide DOM inside `container` on first call; no-op thereafter.
 * Expected container structure after render:
 *
 *   <aside class="guide-sidebar">  (navigation links)
 *   <div class="guide-content">    (section + topic articles)
 *
 * Both children are expected to exist as the first two children of `container`.
 */
export function renderGuide(container) {
  if (_rendered) return;

  const sidebar = container.querySelector(".guide-sidebar");
  const content = container.querySelector(".guide-content");
  if (!sidebar || !content) return;

  _rendered = true;

  for (const section of GUIDE) {
    // --- Sidebar section heading ---
    const secLink = document.createElement("div");
    secLink.className = "guide-nav-section";
    secLink.textContent = section.heading;
    sidebar.appendChild(secLink);

    // --- Sidebar topic links ---
    for (const topic of section.topics) {
      const link = document.createElement("a");
      link.className = "guide-nav-link";
      link.href = `#${topic.id}`;
      link.textContent = topic.title;
      link.dataset.target = topic.id;
      sidebar.appendChild(link);
    }

    // --- Content section heading ---
    const secHeading = document.createElement("h2");
    secHeading.className = "guide-section-heading";
    secHeading.id = section.id;
    secHeading.textContent = section.heading;
    content.appendChild(secHeading);

    // --- Topic articles ---
    for (const topic of section.topics) {
      const article = document.createElement("article");
      article.className = "guide-topic";
      article.id = topic.id;

      const h3 = document.createElement("h3");
      h3.textContent = topic.title;
      article.appendChild(h3);

      const bodyDiv = document.createElement("div");
      bodyDiv.className = "guide-topic-body";
      bodyDiv.innerHTML = topic.body;
      article.appendChild(bodyDiv);

      if (topic.citations.length > 0) {
        const refHeading = document.createElement("p");
        refHeading.className = "guide-ref-heading";
        refHeading.textContent = "References";
        article.appendChild(refHeading);

        const ol = document.createElement("ol");
        ol.className = "guide-refs";
        for (const cite of topic.citations) {
          const li = document.createElement("li");
          li.innerHTML = cite;
          ol.appendChild(li);
        }
        article.appendChild(ol);
      }

      content.appendChild(article);
    }
  }

  // --- Active-link tracking via IntersectionObserver ---
  const navLinks = sidebar.querySelectorAll(".guide-nav-link");
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          navLinks.forEach(l => l.classList.toggle("active", l.dataset.target === id));
        }
      }
    },
    { root: content, rootMargin: "0px 0px -60% 0px", threshold: 0 }
  );
  content.querySelectorAll(".guide-topic").forEach(el => observer.observe(el));
}
