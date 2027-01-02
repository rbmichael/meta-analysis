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
<code>d = (m₁ − m₂) / s<sub>p</sub></code><br>
where <code>s<sub>p</sub> = √[((n₁−1)s₁² + (n₂−1)s₂²) / df]</code>, <code>df = n₁ + n₂ − 2</code>,
and the corrected <code>g = d · J</code>, with
<code>J = Γ(df/2) / (√(df/2) · Γ((df−1)/2))</code>, about 1 − 3 / (4·df − 1).<br>
Variance: <code>vi = (n₁+n₂)/(n₁·n₂) + g²/(2(n₁+n₂))</code>.</p>
<p><strong>When to use:</strong> Studies report means and SDs on different but
comparable scales (e.g. different anxiety questionnaires). In each study the two
groups should have about the same variance.</p>
<p><strong>When to avoid:</strong> When intervention is expected to change
outcome variance as well as the mean (consider SMDH); when all studies
use the same scale (use MD instead to preserve interpretability).</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
<code>s<sub>d</sub> = √((s₁² + s₂²) / 2)</code> — the square root of the average
group variance. The same Hedges J correction is applied.</p>
<p><strong>Formula:</strong><br>
<code>d = (m₁ − m₂) / s<sub>d</sub></code>,&ensp;
<code>g = d · J</code>, with J for <code>df = n₁ + n₂ − 2</code><br>
Variance: <code>vi = [s₁²/(n₁−1) + s₂²/(n₂−1)] / s<sub>d</sub>² + g² · [s₁⁴/(n₁−1) + s₂⁴/(n₂−1)] / (8·s<sub>d</sub>⁴)</code></p>
<p><strong>When to use:</strong> When the intervention is expected to both
shift and narrow (or widen) the distribution, making the equal-variance
assumption of the pooled SD implausible.</p>
<p><strong>When to avoid:</strong> When <code>s₁ ≈ s₂</code>, in which case
SMDH and SMD agree closely and SMD is more widely understood.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
or SMDH instead, which use the data of both groups. Avoid when the
reference value is itself an uncertain estimate.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
use SMD instead.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-md-paired",
        title: "Mean Difference — Paired (MD paired)",
        body: `<p>Raw mean difference for pre/post or matched-pairs designs.
The within-person correlation <em>r</em> is needed to compute the correct
variance. When r is positive, the formula for independent groups gives a standard
error that is too large.</p>
<p><strong>Formula:</strong><br>
<code>yi = m<sub>post</sub> − m<sub>pre</sub></code><br>
<code>vi = (s<sub>pre</sub>² + s<sub>post</sub>² − 2r·s<sub>pre</sub>·s<sub>post</sub>) / n</code></p>
<p>A blank r is taken as 0.5, with a warning.</p>
<p><strong>When to use:</strong> Studies report pre and post means with SDs
from the same participants (within-subjects design).</p>
<p><strong>When to avoid:</strong> Parallel-group (between-subjects) designs;
use MD or SMD instead.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
        citations: [
          "Morris, S. B., & DeShon, R. P. (2002). Combining effect size estimates in meta-analysis with repeated measures and independent-groups designs. <em>Psychological Methods, 7</em>(1), 105–125.",
        ],
      },

      {
        id: "guide-smd-paired",
        title: "Standardised Mean Change — pre-test SD (SMD paired / SMCR)",
        body: `<p>The pre-post mean difference standardised by the pre-measurement SD
(s<sub>pre</sub>). Same as metafor's SMCR (Morris 2008).
Hedges' correction J is applied, with n − 1 degrees of freedom.</p>
<p><strong>Formula:</strong><br>
<code>d = (m<sub>post</sub> − m<sub>pre</sub>) / s<sub>pre</sub></code>,&ensp;
<code>g = d · J</code><br>
<code>vi = 2(1−r)/n + g²/(2n)</code></p>
<p>s<sub>post</sub> does not change the result and may be left empty; a number that is typed must be above 0.
A blank r is taken as 0.5, with a warning.</p>
<p><strong>When to use:</strong> The spread before the treatment is a meaningful
yardstick, for example because the treatment may change the spread.</p>
<p><strong>When to avoid:</strong> When you want to compare the change with how much
the change itself varies between people; use SMCC instead.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
        citations: [
          "Morris, S. B. (2008). Estimating effect sizes from pretest-posttest-control group designs. <em>Organizational Research Methods, 11</em>(2), 364–386.",
        ],
      },

      {
        id: "guide-smcc",
        title: "Standardised Mean Change — change-score SD (SMCC)",
        body: `<p>The pre-post mean difference standardised by the SD of the change scores:
<code>s<sub>change</sub> = √(s<sub>pre</sub>² + s<sub>post</sub>² − 2r·s<sub>pre</sub>·s<sub>post</sub>)</code>.
Hedges' correction J is applied, with n − 1 degrees of freedom.</p>
<p><strong>Formula:</strong><br>
<code>d = (m<sub>post</sub> − m<sub>pre</sub>) / s<sub>change</sub></code>,&ensp;
<code>g = d · J</code><br>
<code>vi = 1/n + g²/(2n)</code></p>
<p>A blank r is taken as 0.5, with a warning. If a study reports the SD of the change scores itself, enter it as
both SDs, with r = 0.5: s<sub>change</sub> is then that SD.</p>
<p><strong>When to use:</strong> You want to compare the change with how much
the change varies between people, rather than with the spread before the treatment.</p>
<p><strong>When to avoid:</strong> When the correlation r is unknown: the effect
itself depends on it. With SMCR (SMD paired) only the variance does.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
variance approximation becomes unreliable.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
<p><strong>When to avoid:</strong> When CVs exceed 1 (very skewed data), because
the variance formula is then a poor approximation. For absolute spread, use VR.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
to control for that; use CVR instead.</p>
<p>A study that reports an SE, a CI or a median in place of an SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
        citations: [
          "Nakagawa, S., Poulin, R., Mengersen, K., Reinhold, K., Engqvist, L., Lagisz, M., & Senior, A. M. (2015). Meta-analysis of variation: Ecological and evolutionary applications and beyond. <em>Methods in Ecology and Evolution, 6</em>(2), 143–152.",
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
<code>vi = 1/a + 1/b + 1/c + 1/d</code><br>
0.5 is added to all cells if any is zero.</p>
<p><strong>When to use:</strong> Case-control studies where RR cannot be
estimated; when rare events make OR ≈ RR.</p>
<p><strong>When to avoid:</strong> With common events (above about 10%) the OR is further
from 1 than the risk ratio, and is easily misread as one. Prefer RR for prospective and experimental
studies then.</p>`,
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
<code>vi = 1/a − 1/(a+b) + 1/c − 1/(c+d)</code><br>
0.5 is added to all cells if any is zero.</p>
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
<code>vi = p₁(1−p₁)/(a+b) + p₂(1−p₂)/(c+d)</code>,&ensp;with p₁ and p₂ the two proportions<br>
0.5 is added to all cells if any is zero.</p>
<p><strong>When to use:</strong> When absolute risk differences are the
clinically relevant quantity (e.g. NNT calculations in systematic reviews
informing clinical guidelines).</p>
<p><strong>When to avoid:</strong> When baseline risk varies widely across
studies: the possible size of an RD depends on it, and RDs then tend to vary more between studies
than ratio measures (Deeks 2002).</p>`,
        citations: [
          "Deeks, J. J. (2002). Issues in the selection of a summary statistic for meta-analysis of clinical trials with binary outcomes. <em>Statistics in Medicine, 21</em>(11), 1575–1600.",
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
var(p̂) = p(1−p)/n. Near 0 or 1 this approaches 0, so that
inverse-variance weights become unreliable. The arcsine transformation is the
variance-stabilising transformation for a binomial proportion: var(arcsin(√p̂)) ≈ 1/(4n),
which is independent of p.</p>

<h4>When to use</h4>
<ul>
  <li>Events are rare or very common in some studies, or some cells are zero: the measure
  needs no continuity correction and also uses studies without events (Rücker et al., 2009).</li>
  <li>You want a transformation with approximately equal variance regardless
  of baseline risk.</li>
</ul>

<h4>When to avoid</h4>
<ul>
  <li>Results are difficult to communicate to clinical audiences — the arcsine
  scale has no direct clinical interpretation.</li>
  <li>All event rates are moderate (10%–90%) and far from boundary — in that
  range it has little advantage, and plain RD is easier to interpret.</li>
</ul>

<h4>Back-transformation</h4>
<p>The app shows results on the arcsine scale: a difference of two
arcsine values cannot be turned into a risk difference by itself. You can calculate one for a
reference risk p₀ in group 2 that you choose, as
<code>sin²(μ̂ + arcsin(√p₀)) − p₀</code>, but the answer depends on that choice.</p>`,
        citations: [
          "Rücker, G., Schwarzer, G., Carpenter, J., & Olkin, I. (2009). Why add anything to nothing? The arcsine difference as a measure of treatment effect in meta-analysis with zero cells. <em>Statistics in Medicine, 28</em>(5), 721–738.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-yuq",
        title: "Yule's Q, Yule's Y, and Generalised Odds Ratio (GOR)",
        body: `<p>GOR compares two groups on an outcome with ordered categories. Yule's Q and Yule's Y measure the
association in a 2×2 table.</p>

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
<p><strong>When there is no value:</strong> when no one in group 1 scores above anyone in group 2, or no one
below. The study is then left out, with a message.</p>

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
so they put studies in the same order. Y is always closer to 0 than Q.</p>

<h4>Relationship to the odds ratio</h4>
<p>Let OR = a·d/(b·c). Then Q = (OR−1)/(OR+1) and Y = (√OR−1)/(√OR+1).
Both turn the OR into a measure between −1 and +1.</p>

<h4>Zero cells</h4>
<p>0.5 is added to all four cells if any of them is zero, as in metafor, and a warning is shown.</p>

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
  <li>When zero cells are common: the 0.5 that is added then matters. Consider the
  odds ratio (OR) with Peto or a <a href="#guide-glmm">GLMM</a> instead.</li>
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
proportional-hazards model. No 2×2 table is needed.</p>
<p><strong>Input:</strong> the HR and the lower and upper limit of its 95% CI, as reported (not their logs).<br>
<code>yi = log(HR)</code>,&ensp;
<code>vi = [(log(upper) − log(lower)) / (2 · 1.96)]²</code></p>
<p>The interval must be a 95% one, also if you choose another CI width for the results.</p>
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
<p>If either count is zero, 0.5 is added to both. A <a href="#guide-glmm">GLMM</a> needs no such correction.</p>
<p><strong>When to use:</strong> Rates expressed as events per person-year or
per 1000 person-hours where person-time denominators differ across studies.</p>
<p><strong>When to avoid:</strong> When the Poisson assumption is violated by
overdispersion; consider negative-binomial models in that case.</p>`,
        citations: [
          "Rothman, K. J., Greenland, S., & Lash, T. L. (2008). <em>Modern epidemiology</em> (3rd ed.). Lippincott Williams & Wilkins.",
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
<p>The result is a number of events per unit of person-time, which is easy to interpret.
If either count is zero, 0.5 is added to both, as for the IRR. vi depends on the counts:
if they are small by chance, the variance is too small as well.</p>

<p><strong>IRSD — square-root variance-stabilised difference:</strong></p>
<p><code>yi = √(x₁/t₁) − √(x₂/t₂)</code></p>
<p><code>vi = 1/(4t₁) + 1/(4t₂)</code> &ensp;(delta method; independent of event counts)</p>
<p>The square-root transformation stabilises the variance under Poisson sampling
(analogous to the arcsine transform for proportions). Because vi depends only
on person-time and not on event counts, studies with zero events remain
informative, and no continuity correction is needed. The results stay on the square-root scale: like a difference of arcsines, a
difference of square roots cannot be turned into a rate difference without choosing a reference rate.</p>

<p><strong>When to use IRD:</strong> When absolute effects are the primary
interest and most studies have more than a few events.</p>

<p><strong>When to use IRSD:</strong> When some studies have very low event
counts or no events in one arm.</p>

<p><strong>Inputs:</strong> x₁, t₁ (events and person-time, arm 1);
x₂, t₂ (events and person-time, arm 2). Both t values must be strictly
positive; event counts must be ≥ 0.</p>`,
        citations: [
          "Rothman, K. J., Greenland, S., & Lash, T. L. (2008). <em>Modern epidemiology</em> (3rd ed.). Lippincott Williams & Wilkins.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

      {
        id: "guide-ir",
        title: "Incidence Rate — log (IR)",
        body: `<p>Single-group incidence rate modelled on the log scale.
Use for studies with one group.</p>
<p><strong>Formula:</strong><br>
<code>yi = log(x/t)</code>,&ensp;
<code>vi = 1/x</code></p>
<p>A count of 0 is replaced by 0.5. A <a href="#guide-glmm">GLMM</a> needs no such correction.</p>
<p><strong>When to use:</strong> Single-arm designs with event count and
person-time denominator.</p>
<p><strong>Correspondence with metafor:</strong> This effect type corresponds
to <code>escalc("IRLN")</code> in metafor (log incidence rate). metafor's
<code>"IR"</code> measure returns the raw rate, not the log.</p>`,
        citations: [
          "Rothman, K. J., Greenland, S., & Lash, T. L. (2008). <em>Modern epidemiology</em> (3rd ed.). Lippincott Williams & Wilkins.",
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
right-skewed — consider MNLN.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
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
exceeds 0.5, the delta-method approximation is less accurate.</p>
<p>A study that reports an SE, a CI or a median in place of a mean or SD can be entered with it: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
        ],
      },

      {
        id: "guide-ucor",
        title: "Bias-corrected correlation (UCOR)",
        body: `<p>The Pearson correlation r is a biased estimator of the true population
correlation ρ: in small samples it is on average a little too close to 0. UCOR applies
the exact Olkin-Pratt (1958) correction to remove this bias.</p>

<h4>Formula</h4>
<pre>  yi = r · ₂F₁(1/2, 1/2; (n−2)/2; 1−r²)
  vi = (1 − yi²)² / (n − 1)</pre>
<p>where ₂F₁ is the Gauss hypergeometric function. The variance is computed
from the bias-corrected r (yi), not the raw r. Requires n ≥ 4.</p>

<h4>How large is the bias?</h4>
<p>The first-order approximation of the correction is
<code>yi ≈ r · [1 + (1−r²) / (2(n−3))]</code>.
For large n (≥ 50) and moderate |r| (0.2–0.7) the correction is typically
&lt; 0.01; it matters more for small n.</p>

<h4>When to use</h4>
<ul>
  <li>Small-sample studies (n &lt; 30) where bias in r is non-trivial.</li>
  <li>Sensitivity analysis alongside COR or ZCOR.</li>
</ul>

<h4>When to avoid</h4>
<ul>
  <li>When Fisher's z (ZCOR) is adequate — ZCOR is the standard for pooling
  correlations. UCOR is appropriate when you specifically want results on
  the r scale with bias correction.</li>
  <li>Very large studies (n ≥ 200) where the correction is negligible.</li>
</ul>
<p>Same as <code>escalc("UCOR")</code> in metafor, except with n = 4: metafor then gives no result.</p>`,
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
        title: "Point-biserial, biserial, tetrachoric and phi correlations (RPB / RBIS / RTET / PHI)",
        body: `<p><strong>Point-biserial (RPB)</strong> is the Pearson correlation between a
continuous variable and a binary grouping variable. Computed from an
independent-samples t-test as r<sub>pb</sub> = t / √(t² + n−2). Unlike the standard
COR formula, its variance uses the Kraemer (1975) "ST" estimator:</p>
<p style="margin-left:1.5em"><code>vi = (1−r²)³/(n−2) + r²(1−r²)²/(2n)</code></p>
<p>This is the default variance formula in metafor's <code>escalc("RPB")</code>.</p>

<p><strong>Biserial (RBIS)</strong> converts r<sub>pb</sub> to an estimate of the
correlation that there would be if the binary variable were a normally distributed
continuous variable, cut in two. The conversion requires the group proportion p₁ = n₁/n:</p>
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
proportions; the tetrachoric ρ is then the solution of Φ₂(h, k; ρ) = a/N, with Φ₂ the bivariate normal distribution function.
Variance uses the delta method with estimated thresholds (Brown &amp; Benedetti 1977).
A zero cell triggers a +0.5 continuity correction to all cells before estimation.</p>
<p>Key properties: |ρ<sub>tet</sub>| ≥ |φ| for the same table; with 50/50
marginals ρ<sub>tet</sub> = sin(πφ/2), so φ = 0.6 goes with ρ<sub>tet</sub> = 0.81. Appropriate when binary outcomes reflect an
underlying continuous normal construct. Same 2×2 inputs as OR/RR/PHI: a, b, c, d ≥ 0
with all four marginal totals &gt; 0.</p>

<p><strong>Phi (PHI)</strong> is the Pearson correlation between two binary variables, from the same 2×2 table. It assumes
nothing about underlying continuous variables:</p>
<p style="margin-left:1.5em"><code>φ = (ad − bc) / √((a+b)(c+d)(a+c)(b+d))</code></p>
<p>With the row proportions p₁ = (a+b)/N and p₂ = 1 − p₁ and the column proportions q₁ = (a+c)/N and q₂ = 1 − q₁, its variance is</p>
<p style="margin-left:1.5em"><code>vi = (1/N) · { 1 − φ² + φ(1 + φ²/2)(p₁−p₂)(q₁−q₂)/√(p₁p₂q₁q₂) − ¾φ²[(p₁−p₂)²/(p₁p₂) + (q₁−q₂)²/(q₁q₂)] }</code></p>
<p>This is <code>escalc("PHI", vtype = "LS")</code> in metafor. No continuity correction is applied.</p>`,
        citations: [
          "Kraemer, H. C. (1975). On estimation and hypothesis testing problems for correlation coefficients. <em>Psychometrika, 40</em>(4), 473–485.",
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
          "Pearson, K. (1900). Mathematical contributions to the theory of evolution. VII. On the correlation of characters not quantitatively measurable. <em>Philosophical Transactions of the Royal Society of London, Series A, 195</em>, 1–47.",
          "Brown, M. B., & Benedetti, J. K. (1977). On the mean and variance of the tetrachoric correlation coefficient. <em>Psychometrika, 42</em>(3), 347–355.",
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
shown as R² = 0, the lowest possible value. The variance of ZR2 does not depend on R², which is why it is often
preferred over R2. Note that vi = 1/n, not 1/(n−3) as with ZCOR.</p>

<p><strong>Inputs:</strong> Both types take R² (0 or more, and below 1) and n
(total sample size, at least 3). The number of predictors does not enter the default
variance formula.</p>`,
        citations: [
          "Olkin, I., & Finn, J. D. (1995). Correlations redux. <em>Psychological Bulletin, 118</em>(1), 155–164.",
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
  <li><strong>PLN</strong> — log transformation.</li>
  <li><strong>PLO</strong> — logit (log-odds); most widely used.</li>
  <li><strong>PAS</strong> — arcsine √p; variance-stabilising across a wide
  range of p.</li>
  <li><strong>PFT</strong> — Freeman-Tukey double arcsine; keeps the variance more
  constant than PAS near 0 and 1.</li>
</ul>
<p>With PR, PLN and PLO, 0.5 is added to x and 1 to n in a study with 0 or n events, as in metafor. PAS and PFT need no
correction.</p>
<p>PAS and PFT are transformed back with sin²(x). A confidence limit can be beyond the range of the arcsine, 0 to π/2:
it is then shown as 0 or 1, as in metafor (<code>transf.iarcsin</code>). For 0 of 20 events, PAS gives 0.000 [0.000, 0.047].</p>
<p>For PFT, metafor also has another back-transformation, <code>transf.ipft</code>. It needs a sample size, and for a pooled result there is
no single right one: the result depends on the one chosen. The app does not use it, so results that were transformed back with it can differ a little.</p>
<p><strong>When to use:</strong> PLO is the standard choice. With very rare or very common events the correction of PLO matters: then use PFT or PAS, or pool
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
        title: "Fixed-effect vs random-effects models",
        body: `<p>The <strong>fixed-effect</strong> (FE) model assumes all studies estimate
the same underlying true effect μ; differences between study estimates
are due solely to sampling error. The pooled estimate is the
precision-weighted mean.</p>
<p>The <strong>random-effects</strong> (RE) model assumes each study estimates
its own true effect θᵢ, drawn from a distribution with mean μ and
variance τ². The pooled estimate is an estimate of μ, the average true effect.
This model is appropriate when studies differ in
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
small (real heterogeneity is then often not significant)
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
<p>A profile likelihood plot for τ² — showing the likelihood of each value and
a CI based on it — is available under <strong>Heterogeneity
Diagnostics</strong> when the τ² estimator is ML or REML. This CI differs
from the Q-profile CI in the summary; see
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
would fall with 95% probability, or the other level chosen under CI width. Unlike the confidence interval (uncertainty
about the pooled mean), the prediction interval also accounts for τ² and
therefore widens as studies differ more from one another.</p>
<p><strong>Formula:</strong><br>
<code>PI = μ̂ ± c · √(SE² + τ̂²)</code><br>
where c and SE are those of the chosen CI method: the normal quantile for Normal (z),
and t(k − 1) for t, Knapp-Hartung (with the Knapp-Hartung SE) and Profile Likelihood. This is the
interval of metafor. Higgins et al. (2009) proposed t(k − 2), which gives a wider interval, much wider with 3 or 4 studies.</p>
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
<p>where d is the pooled standardised mean difference and Φ is the standard normal CDF.</p>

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
<p>Shown for standardised mean differences: SMD, SMDH, SMD paired,
SMD1, and SMCC. Not shown for mean differences (MD), correlations,
or ratio-scale effects. The formula assumes normality and equal within-group
variances, and two independent groups. SMD paired, SMD1 and SMCC do not compare two independent groups, so there
the CLES is only a rough translation of d. The results and the reports say so.</p>`,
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
  <li><strong>REML</strong> (the default) and <strong>PM (Paule-Mandel)</strong> are the usual recommendations: a
  review of simulation studies prefers PM for binary and continuous data, and REML for continuous data
  (Veroniki et al. 2016). With few studies, combine them with Knapp-Hartung CIs.</li>
  <li><strong>DL</strong> is fast and simple but tends to underestimate τ²
  when k is small, inflating Type I error.</li>
  <li><strong>ML</strong> is downward-biased for τ² and is rarely preferred
  over REML.</li>
  <li><strong>PMM and GENQM</strong> are median-unbiased variants of PM and DL (Viechtbauer, 2021).</li>
  <li><strong>HE</strong> (Hedges, 1983), <strong>HS</strong> (Hunter &amp; Schmidt, 2004), <strong>HSk</strong> (HS with a
  correction for few studies; Brannick et al., 2019), <strong>SJ</strong> (Sidik &amp; Jonkman, 2005) and <strong>SQGENQ</strong>
  (GENQ with other weights; see DerSimonian &amp; Kacker, 2007) are mainly for sensitivity analysis, or to repeat an earlier analysis.</li>
  <li><strong>The same under another name:</strong> EB and DLIT give the results of PM, GENQ those of DL, and EBLUP
  those of REML.</li>
  <li><strong>GLMM</strong>, in the same list, is more than an estimator of τ²: it pools
  OR, IRR, PLO or IR from the event counts, and suits rare events and zero cells. See
  <a href="#guide-glmm">Generalized linear mixed model</a>.</li>
</ul>
<p>The table of τ² estimators under <em>Sensitivity Analysis</em> in the results shows how much the
pooled estimate depends on the choice.</p>`,
        citations: [
          "Brannick, M. T., Potter, S. M., Benitez, B., & Morris, S. B. (2019). Bias and precision of alternate estimators in meta-analysis: Benefits of blending Schmidt-Hunter and Hedges approaches. <em>Organizational Research Methods, 22</em>(2), 490–514.",
          "DerSimonian, R., & Kacker, R. (2007). Random-effects model for meta-analysis of clinical trials: An update. <em>Contemporary Clinical Trials, 28</em>(2), 105–114.",
          "Hedges, L. V. (1983). A random effects model for effect sizes. <em>Psychological Bulletin, 93</em>(2), 388–395.",
          "Hunter, J. E., & Schmidt, F. L. (2004). <em>Methods of meta-analysis: Correcting error and bias in research findings</em> (2nd ed.). SAGE.",
          "Sidik, K., & Jonkman, J. N. (2005). Simple heterogeneity variance estimation for meta-analysis. <em>Journal of the Royal Statistical Society: Series C (Applied Statistics), 54</em>(2), 367–384.",
          "Viechtbauer, W. (2021). Median-unbiased estimators for the amount of heterogeneity in meta-analysis. European Congress of Methodology, Valencia, Spain. https://www.wvbauer.com/lib/exe/fetch.php/talks:2021_viechtbauer_eam_median_tau2.pdf",
          "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-reml",
        title: "Restricted Maximum Likelihood (REML)",
        body: `<p>An iterative estimator that maximises the restricted likelihood, accounting
for uncertainty in estimating the pooled mean. Generally outperforms DL in
simulation studies and is the current methodological recommendation.</p>
<p><strong>Key property:</strong> REML allows for the fact that the pooled mean is estimated from the
same data. ML does not, and so gives a τ² that is on average too small. REML is
nearly unbiased.</p>
<p>With few studies, combine it with Knapp-Hartung CIs.</p>`,
        citations: [
          "Harville, D. A. (1977). Maximum likelihood approaches to variance component estimation and to related problems. <em>Journal of the American Statistical Association, 72</em>(358), 320–338.",
          "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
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
which can inflate the Type I error of the pooled estimate. With few studies, prefer REML or PM.</p>`,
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
        body: `<p>An iterative moment estimator. It finds the τ² at which Q, calculated with the random-effects
weights 1/(vᵢ + τ²), equals its expected value k − 1. It performs well when k is small, and does not
assume normally distributed effects, so it is a good alternative to REML.</p>
<p>DLIT, the DerSimonian-Laird formula repeated with the weights of the last τ², ends at the same value.</p>`,
        citations: [
          "Paule, R. C., & Mandel, J. (1982). Consensus values and weighting factors. <em>Journal of Research of the National Bureau of Standards, 87</em>(5), 377–385.",
          "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-pmm",
        title: "Paule-Mandel Median (PMM)",
        body: `<p>A median-unbiased variant of the PM estimator. Uses the same RE-weighted
Q(τ²) statistic as PM but sets the target to χ²₀.₅(k−1) — the median of
the chi-square distribution — instead of its mean k−1.</p>

<p>The chi-square median is a little less than its mean, so PMM gives
a slightly larger τ² than PM (or 0 with both). PMM is median-unbiased:
the true τ² is as likely to lie above the estimate as below it.</p>`,
        citations: [
          "Viechtbauer, W. (2021). Median-unbiased estimators for the amount of heterogeneity in meta-analysis. European Congress of Methodology, Valencia, Spain. https://www.wvbauer.com/lib/exe/fetch.php/talks:2021_viechtbauer_eam_median_tau2.pdf",
          "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
        ],
      },

      {
        id: "guide-genqm",
        title: "Generalised Q Median (GENQM)",
        body: `<p>Median-unbiased τ² estimator based on the generalised Q statistic with
fixed inverse-variance weights aᵢ = 1/vᵢ. Finds the τ² such that the
observed FE Q-statistic Q<sub>FE</sub> equals the median of its distribution
under the random-effects model.</p>

<p><strong>How it differs from PMM:</strong> both are median-unbiased, but they weight the studies
differently. PMM uses the random-effects weights 1/(vᵢ + τ²), and GENQM the fixed-effect weights 1/vᵢ of
DerSimonian-Laird. So PMM is to PM what GENQM is to DL.</p>

<p>With fixed weights Q follows a weighted sum of chi-square distributions under the random-effects model. The app
calculates its median numerically. That takes too long for a permutation test, which uses PMM instead.</p>`,
        citations: [
          "Viechtbauer, W. (2021). Median-unbiased estimators for the amount of heterogeneity in meta-analysis. European Congress of Methodology, Valencia, Spain. https://www.wvbauer.com/lib/exe/fetch.php/talks:2021_viechtbauer_eam_median_tau2.pdf",
          "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016). Methods to estimate the between-study variance and its uncertainty in meta-analysis. <em>Research Synthesis Methods, 7</em>(1), 55–79.",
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
are fixed-effect methods that pool the cell counts directly, without
first calculating an effect for each study. They are widely used
in clinical and epidemiological meta-analysis.</p>

<p><strong>Key properties shared by both methods:</strong></p>
<ul>
  <li>Fixed-effect only — no between-study variance τ² is estimated.</li>
  <li>Operate on raw 2×2 cell counts (a, b, c, d) rather than on
      per-study log-OR / log-RR / RD.</li>
  <li>Need no continuity correction for a zero cell. Inverse-variance pooling adds 0.5 to every cell of
      such a study.</li>
</ul>

<h4>Mantel-Haenszel pooling</h4>
<p>Applicable to OR, RR, and RD. Each study contributes to a weighted
numerator and denominator; the pooled estimate is their ratio (OR, RR)
or weighted average (RD).</p>
<p><strong>MH-OR</strong> (Mantel &amp; Haenszel 1959; variance: Robins et al. 1986):<br>
<code>Rᵢ = aᵢdᵢ / Nᵢ</code>,&ensp;
<code>Sᵢ = bᵢcᵢ / Nᵢ</code><br>
<code>OR = ΣRᵢ / ΣSᵢ</code></p>
<p><strong>MH-RR</strong> (Greenland &amp; Robins 1985):<br>
<code>Rᵢ = aᵢn₂ᵢ / Nᵢ</code>,&ensp;
<code>Sᵢ = cᵢn₁ᵢ / Nᵢ</code><br>
<code>RR = ΣRᵢ / ΣSᵢ</code></p>
<p><strong>MH-RD</strong> (Greenland &amp; Robins 1985; variance: Sato et al. 1989):<br>
<code>wᵢ = n₁ᵢn₂ᵢ / Nᵢ</code>,&ensp;
<code>RDᵢ = aᵢ/n₁ᵢ − cᵢ/n₂ᵢ</code><br>
<code>RD = Σ(wᵢ·RDᵢ) / Σwᵢ</code></p>
<p>Here aᵢ to dᵢ are the cells of study i, n₁ᵢ and n₂ᵢ the sizes of its groups, and Nᵢ its total.</p>
<p>Heterogeneity Q is computed from inverse-variance weights against the
M-H estimate; I² is derived from Q in the usual way.</p>

<h4>Peto OR</h4>
<p>Applicable to OR only. A one-step estimator based on the difference
between observed and expected cell counts under the null:</p>
<p><code>Eᵢ = n₁ᵢ(aᵢ+cᵢ) / Nᵢ</code><br>
<code>Vᵢ = n₁ᵢn₂ᵢ(aᵢ+cᵢ)(bᵢ+dᵢ) / [Nᵢ²(Nᵢ−1)]</code><br>
<code>log OR = Σ(aᵢ − Eᵢ) / ΣVᵢ</code></p>
<p>Heterogeneity Q for Peto uses the variances Vᵢ:
<code>Q = Σ(aᵢ−Eᵢ)²/Vᵢ − (Σ(aᵢ−Eᵢ))²/ΣVᵢ</code>.</p>

<h4>When to prefer M-H or Peto over inverse-variance</h4>
<ul>
  <li><strong>Few events, zero cells:</strong> M-H and Peto avoid the
      bias that a continuity correction can cause.</li>
  <li><strong>Peto:</strong> works well when events are rare, the two groups are of similar size
      and the effect is not large. In the simulations that the Cochrane Handbook describes it was the best method
      with event rates below 1%. Otherwise it can be biased: prefer M-H or a random-effects model.</li>
  <li><strong>The true effects differ between studies:</strong> M-H and Peto ignore this. Use a
      <a href="#guide-het-overview">random-effects model</a>.</li>
  <li><strong>Rare events with random effects:</strong> a <a href="#guide-glmm">GLMM</a> also works from the
      counts without a continuity correction and allows for heterogeneity. It is
      available for OR, not for RR or RD.</li>
</ul>

<p>With either method the results have no random-effects estimate, τ² or prediction interval.
Leave-one-out and the estimator comparison then use inverse-variance pooling
with DerSimonian-Laird, and say so.</p>

<p><strong>Cochrane Handbook:</strong> among fixed-effect methods, M-H is generally preferable to
inverse variance (section 10.4.1). Peto's method is not recommended as a default (section 10.4.2), but performed
best for very rare events (section 10.4.4).</p>`,
        citations: [
          "Mantel, N., & Haenszel, W. (1959). Statistical aspects of the analysis of data from retrospective studies of disease. <em>Journal of the National Cancer Institute, 22</em>(4), 719–748.",
          "Greenland, S., & Robins, J. M. (1985). Estimation of a common effect parameter from sparse follow-up data. <em>Biometrics, 41</em>(1), 55–68.",
          "Robins, J. M., Breslow, N., & Greenland, S. (1986). Estimators of the Mantel-Haenszel variance consistent in both sparse data and large-strata limiting models. <em>Biometrics, 42</em>(2), 311–323.",
          "Yusuf, S., Peto, R., Lewis, J., Collins, R., & Sleight, P. (1985). Beta blockade during and after myocardial infarction: An overview of the randomized trials. <em>Progress in Cardiovascular Diseases, 27</em>(5), 335–371.",
          "Sato, T., Greenland, S., & Robins, J. M. (1989). On the variance estimator for the Mantel-Haenszel risk difference. <em>Biometrics, 45</em>(4), 1323–1324.",
          "Higgins, J. P. T., Thomas, J., Chandler, J., Cumpston, M., Li, T., Page, M. J., & Welch, V. A. (Eds.). (2023). <em>Cochrane handbook for systematic reviews of interventions</em> (version 6.4). Cochrane. Chapter 10.",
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
counts the same participants more than once, and mostly gives standard errors that are too
small.</p>

<p>The <strong>sandwich (cluster-robust) variance estimator</strong> corrects
for this without a full multivariate model. It adds up the weighted
residuals within each cluster, and calculates the SE from how much these sums vary between clusters. The point estimate (pooled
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
  <li>Sum of squares: B = Σ<sub>c</sub> g<sub>c</sub>².</li>
  <li>Robust variance: V<sub>rob</sub> = B / W², where W = Σw<sub>i</sub>.</li>
  <li>With CR1, apply the small-sample correction: multiply by C / (C − 1).</li>
</ol>
<p>For meta-regression with a <em>p</em>-column design matrix, the formula
generalises to V<sub>rob</sub> = (X′WX)<sup>−1</sup> B (X′WX)<sup>−1</sup>
with g<sub>c</sub> a <em>p</em>-vector and B = Σ<sub>c</sub> g<sub>c</sub> g<sub>c</sub>′,
with CR1 multiplied by C / (C − p), as in metafor's <code>robust()</code>. The CR1 estimator of
<code>clubSandwich</code> uses C / (C − 1) instead, so it is slightly smaller when p &gt; 1.</p>

<h4>CR2 or CR1</h4>
<p>The fit is pulled towards each cluster, so the residuals of a cluster are on average too small, and so is the SE calculated from them. This matters
most with few clusters, and for a cluster with much of the weight. Choose the correction in the settings, under <em>Clusters</em>:</p>
<ul>
  <li><strong>CR2</strong> (default; bias-reduced linearization, Tipton, 2015) adjusts the residuals of each cluster before step 2, the more so the more that
  cluster has determined the fit (its <em>leverage</em>). For this it assumes a simple working model: independent effects with the variances 1/w<sub>i</sub>.
  The SE comes from the residuals, so it does not rely on that model being right. This is <code>robust(..., clubSandwich = TRUE)</code> in metafor.</li>
  <li><strong>CR1</strong> only multiplies the variance by C / (C − p) (step 5), the same for every coefficient and cluster. It is enough with many clusters of
  similar size. With fewer than about 40 clusters its intervals are often too narrow, above all for moderators (Tipton, 2015). Choose it to compare with the
  default of metafor's <code>robust()</code> or with an older paper.</li>
</ul>
<p>The correction is used for the pooled effect, the meta-regression, RVE, and the cluster-robust versions of Egger&rsquo;s test, FAT and PET. The estimates
do not change. The three-level model does not use it.</p>

<h4>Confidence intervals and degrees of freedom</h4>
<p>The robust CI and p-value use a t-distribution. Its degrees of freedom (df) say how much information the robust SE rests on: the fewer df, the more
uncertain the SE, and the wider the interval. With CR1 they are C − p for every coefficient (p = 1 for the pooled estimate, p = number of regression
coefficients for meta-regression). With CR2 they are Satterthwaite df, estimated for each coefficient from the weights and the clusters. For the pooled
effect with C equal clusters they are C − 1. They are lower, sometimes much lower, if a few clusters decide the result: if clusters differ much in weight,
or a moderator separates only a few clusters from the others. So they can be low even with many clusters.</p>
<p>With fewer than 4 df, do not trust the p-value and the CI (Tipton, 2015). The app then shows a warning that names the coefficients and tests.</p>

<h4>When there is no robust SE (&ldquo;—&rdquo;)</h4>
<ul>
  <li><strong>A coefficient cannot be estimated without one of the clusters</strong>, for example because a category occurs in only one cluster, or because
  a slope rests on two clusters. The other clusters then show nothing about how much this coefficient would differ between clusters. It has no robust SE and no
  robust test, with CR2 and with CR1. The other coefficients are not affected.</li>
  <li><strong>The studies behind it have no residuals,</strong> for example because all effects are equal. The same if the residuals cancel out within each cluster.</li>
  <li>There must be at least 2 clusters, and more clusters than coefficients.</li>
</ul>

<h4>Tests of moderators</h4>
<p>A meta-regression with Cluster IDs also tests the moderators with the cluster-robust SEs: all of them together (Robust Q<sub>M</sub>), each one
(Rob. F) and, on screen, a <a href="#guide-custom-contrasts">custom contrast</a>. With CR2, a test of several coefficients is the HTZ test (Tipton &amp; Pustejovsky, 2015), an F test whose
denominator degrees of freedom are estimated from the clusters. With CR1 it is the Wald statistic divided by the number of coefficients, with C − p
denominator df. The ordinary Q<sub>M</sub>, the ordinary tests, the likelihood ratio tests and the permutation test ignore the clusters.
&ldquo;—&rdquo; means that there is no test; the reason is given.</p>
<p>The HTZ test of several coefficients does not give too many false positives, even with few df (Tipton &amp; Pustejovsky, 2015, p. 628), so the app gives no warning for it.
But with few df it has very little power: a result that is not significant then says next to nothing. The warning for fewer than 4 df is for tests of one
coefficient.</p>

<h4>If every row has its own cluster ID</h4>
<p>There is then no dependence to correct for. The SE is still robust to wrong variances (White, 1980; the HC2 estimator with CR2, HC1 with CR1), and can be somewhat larger or smaller than the model-based SE. The results say
that it is HC-robust, not cluster-robust.</p>

<h4>Comparison with multivariate meta-analysis</h4>
<p>The sandwich estimator is a <em>marginal</em> correction: it does not model
the within-study covariance structure, so the point estimate is the same as
the standard RE model. Multivariate meta-analysis models the covariance
explicitly and can improve efficiency, but requires knowledge (or estimation)
of the within-study correlations, which are rarely reported. The sandwich
estimator does not need them.</p>

<h4>Limitations</h4>
<ul>
  <li>The point estimate μ̂ is unchanged by clustering; only the SE is
      corrected. If the clustering structure also biases the estimate
      (e.g. severe imbalance in cluster sizes), a multivariate model is
      more appropriate.</li>
  <li>With few clusters no correction makes up for the missing information: with CR2, look at the df.</li>
  <li>Subgroup analysis, trim-and-fill, leave-one-out, the permutation test, and the multivariate and location-scale models do not use
      cluster-robust SEs.</li>
  <li>Not available for the pooled result of M-H/Peto methods, which do not use a WLS regression
      model (the meta-regression and the tests for bias still use the clusters). A note is shown in the results panel when these methods are
      selected alongside a cluster column.</li>
  <li>Not available for the pooled result or the meta-regression of a <a href="#guide-glmm">GLMM</a>.
      Tests that fit a regression of their own, such as Egger&rsquo;s test, still use the clusters.</li>
  <li>Bayesian analysis uses the posterior distribution directly and does
      not incorporate the sandwich correction.</li>
</ul>`,
        citations: [
          "Hedges, L. V., Tipton, E., & Johnson, M. C. (2010). Robust variance estimation in meta-regression with dependent effect size estimates. <em>Research Synthesis Methods, 1</em>(1), 39–65.",
          "Tipton, E. (2015). Small sample adjustments for robust variance estimation with meta-regression. <em>Psychological Methods, 20</em>(3), 375–393.",
          "Tipton, E., & Pustejovsky, J. E. (2015). Small-sample adjustments for tests of moderators and model fit using robust variance estimation in meta-regression. <em>Journal of Educational and Behavioral Statistics, 40</em>(6), 604–634.",
          "Pustejovsky, J. E. (2026). <em>clubSandwich: Cluster-robust (sandwich) variance estimators with small-sample corrections</em>. R package. https://CRAN.R-project.org/package=clubSandwich",
          "White, H. (1980). A heteroskedasticity-consistent covariance matrix estimator and a direct test for heteroskedasticity. <em>Econometrica, 48</em>(4), 817–838.",
        ],
      },

      {
        id: "guide-rve",
        title: "RVE (Robust Variance Estimation)",
        body: `<p><strong>Robust Variance Estimation (RVE)</strong> is a stand-alone pooled-effect
estimator for dependent effect sizes, proposed by Hedges, Tipton &amp; Johnson (2010).
The cluster-robust SE keeps the random-effects estimate and changes only its standard error. RVE has an estimate of
its own, with weights from a <em>working model</em> of how the effects in a cluster depend on each other. Its standard
error comes from the residuals of the clusters, so it also holds if the working model is wrong, provided there are enough
clusters.</p>
<p>Choose the working model under <em>RVE</em> in the settings, which appear once there are Cluster IDs. The results need
at least 2 studies in 2 clusters.</p>

<h4>CORR (default): correlated sampling errors</h4>
<p>For several effects from the same people, such as several outcomes of one study. The effects in cluster <em>i</em> have the same weight:
each of its k<sub>i</sub> effects gets the weight 1/(k<sub>i</sub> · (v̄<sub>i</sub> + τ²)), where v̄<sub>i</sub> is the mean of their variances.
A cluster does not count more because it has more effects.</p>
<p>τ² is the variance of the true effects between clusters. It is estimated with the method of moments, for which you choose ρ, the assumed
correlation (default 0.80) of the sampling errors within a cluster. With W<sub>i</sub> = 1/v̄<sub>i</sub>, <em>m</em> the number of clusters, and β₀ the mean of all effects with
the weights w<sub>i</sub> = W<sub>i</sub>/k<sub>i</sub>:</p>
<pre>Q  = Σw<sub>i</sub>(y<sub>j</sub> − β₀)²
R  = ΣW<sub>i</sub> · (1 + ρ(k<sub>i</sub> − 1))/k<sub>i</sub>
τ² = (Q − m + R/ΣW<sub>i</sub>) / (ΣW<sub>i</sub> − ΣW<sub>i</sub>²/ΣW<sub>i</sub>), or 0 if this is negative</pre>
<p>This is the method that Hedges, Tipton &amp; Johnson recommend, and <code>robu(..., modelweights = "CORR")</code> in the R package robumeta.</p>
<h4>HIER MoM: true effects that vary between and within clusters</h4>
<p>For example for clusters of several studies by the same laboratory. The true effects vary between clusters (variance τ²) and between the effects within a cluster (variance ω²). Both are estimated with the
method of moments, and study j has the weight 1/(v<sub>j</sub> + τ² + ω²). ρ is not used. This is
<code>robu(..., modelweights = "HIER")</code> in robumeta. If every cluster has only one effect, the two cannot be told apart: τ² is then their sum, and ω² is 0.</p>

<h4>Standard error</h4>
<p>The estimate is β̂ = Σb<sub>i</sub> / ΣA<sub>i</sub>, where A<sub>i</sub> is the sum of the weights in cluster <em>i</em> and b<sub>i</sub> that of the
weighted effects. The sum of the weighted residuals of the cluster is g<sub>i</sub> = b<sub>i</sub> − β̂·A<sub>i</sub>. With the correction CR1:</p>
<pre>V̂(β̂) = m/(m−1) · Σg<sub>i</sub>² / (ΣA<sub>i</sub>)²</pre>
<p>where m is the number of clusters. The factor m/(m−1) is that of metafor's <code>robust()</code> and of robumeta with <code>small = FALSE</code>.
The CI then uses a t-distribution with m − 1 degrees of freedom. By default the app uses CR2 with Satterthwaite degrees of freedom instead, as robumeta does: the residuals of each cluster are adjusted for its leverage, with
the final weights as the working model (see <a href="#guide-cluster-robust">Cluster-robust standard errors</a>). Choose the correction in the settings, under <em>Clusters</em>.
If all effects are equal there are no residuals, and so no SE (&ldquo;—&rdquo;).</p>

<h4>Comparison with cluster-robust SE</h4>
<table style="font-size:0.82rem;border-collapse:collapse;margin:8px 0">
  <tr><th style="text-align:left;padding:3px 10px 3px 0;border-bottom:1px solid var(--border)">Feature</th>
      <th style="padding:3px 10px;border-bottom:1px solid var(--border)">Cluster-robust SE</th>
      <th style="padding:3px 10px;border-bottom:1px solid var(--border)">RVE</th></tr>
  <tr><td style="padding:3px 10px 3px 0">Point estimate</td>
      <td style="padding:3px 10px">RE model (τ²-weighted)</td>
      <td style="padding:3px 10px">Weights from the working model</td></tr>
  <tr><td style="padding:3px 10px 3px 0">SE</td>
      <td style="padding:3px 10px">Sandwich, for the RE estimate</td>
      <td style="padding:3px 10px">Sandwich, for the RVE estimate</td></tr>
  <tr><td style="padding:3px 10px 3px 0">Heterogeneity</td>
      <td style="padding:3px 10px">τ² of the RE model</td>
      <td style="padding:3px 10px">Its own estimate: τ² with CORR, τ² and ω² with HIER</td></tr>
  <tr><td style="padding:3px 10px 3px 0">Your choice</td>
      <td style="padding:3px 10px">τ² estimator</td>
      <td style="padding:3px 10px">CORR (with ρ) or HIER</td></tr>
</table>

<h4>Sensitivity to ρ</h4>
<p>With CORR, ρ is only used to estimate τ², and the effect on the results is usually very small, also because the SE does not rely on ρ.
The default of 0.80 is also that of robumeta. To check, run the analysis with several values (e.g. 0.20, 0.50, 0.80).</p>

<h4>Limitations</h4>
<ul>
  <li>RVE gives one pooled effect. It does not use moderators: with moderators, use the cluster-robust SEs of the
  <a href="#guide-metaregression">meta-regression</a>.</li>
  <li>With few clusters the CI of CR1 is often too narrow. Use CR2, and do not trust its CI and p-value with fewer than 4 df (Tipton, 2015); the app then shows a warning.</li>
  <li>Not available with Mantel-Haenszel, Peto or a <a href="#guide-glmm">GLMM</a>.</li>
</ul>`,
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
(e.g. several outcomes, time points, or subgroups), this assumption is violated,
and the standard error is mostly too small. <strong>Three-level meta-analysis</strong>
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

<h4>Estimation</h4>
<p>Both variances (σ²<sub>within</sub>, σ²<sub>between</sub>) are
estimated together, with REML (the default) or ML. Choose it under <em>Three-level model</em> in the settings, which
appears once there are Cluster IDs.</p>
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
<p>Three-level and RVE both handle dependent effects when the within-study correlations are
unknown. Use the three-level model if you want to know how much the effects vary between and within clusters.
It assumes that the sampling errors in a cluster are independent; RVE does not rely on that. Neither
uses moderators in this app.</p>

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
  <li>Inference is based on the z-distribution, which ignores how uncertain the estimates of σ² are. With few clusters
      the interval can be too narrow.</li>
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
of the weighted regression. With few studies the interval is usually wider than the Normal (z) one, and
simulations show that it then holds the true mean about as often as it should (IntHout et al., 2014), which
the Normal (z) interval does not.</p>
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
without the Knapp-Hartung SE rescaling.</p>
<p>Always wider than the Normal (z) interval, but hardly so with many studies. The Knapp-Hartung interval can be wider or
narrower than this one, depending on how much the effects vary.</p>`,
        citations: [
          "Follmann, D. A., & Proschan, M. A. (1999). Valid inference in random effects meta-analysis. <em>Biometrics, 55</em>(3), 732–737.",
        ],
      },

      {
        id: "guide-ci-pl",
        title: "Profile Likelihood CI",
        body: `<p>The interval holds all values of μ that a likelihood ratio test does not reject. It need not be symmetric around the
estimate, and with few studies it is often better than the Normal (z) interval.</p>
<p><strong>Formula</strong> for a 95% interval:<br>
<code>2 · [L(μ̂, τ̂²) − L(μ)] ≤ 3.84</code><br>
where L(μ) is the highest log-likelihood with this μ, over all values of τ². For 90% and 99% the limit is 2.71 and 6.63.</p>
<p>It always uses ML, also when τ² is estimated with REML. The pooled estimate is still that of the selected τ² estimator,
and its p-value that of a z test, so the interval and the p-value can disagree in a close case.</p>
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
its standard error (y-axis, 0 at the top). Without bias or heterogeneity,
studies should scatter symmetrically around the pooled estimate in an
inverted funnel shape — large, precise studies near the top and small,
imprecise studies forming the wide base.</p>
<p><strong>Interpreting asymmetry:</strong> A missing cluster of small studies
on one side suggests that small negative studies may be unpublished
(publication bias). However, funnel asymmetry can also arise from:</p>
<ul>
  <li>True heterogeneity (larger effects in smaller studies)</li>
  <li>Effect measures whose value and SE are related by calculation, such as the log OR</li>
  <li>Selective reporting within studies</li>
  <li>Chance (especially for k &lt; 10)</li>
</ul>
<p>The tests in the same section of the results (Egger, Begg and others) supplement the visual check.</p>`,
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
The intercept a is tested against zero with a t-test (df = k − 2). With Cluster IDs a <a href="#guide-cluster-robust">cluster-robust</a> version is shown beside it, with the correction
chosen under <em>Clusters</em>.</p>
<p><strong>Limitation:</strong> Has inflated Type I error for ratio measures
(OR, RR) because the effect size and SE share variance components. Use
Harbord's or Peters' test for binary outcomes.</p>
<p>The app gives a result from 3 studies on, but with fewer than about 10 the test has little power.</p>`,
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
variances. It tests whether small studies have systematically larger or smaller effects than
large ones.</p>
<p>It usually has less power than Egger's test, but one extreme study matters less. The app gives a result from
3 studies on, but the test has little power with few studies. The p-value is exact with fewer than 50 studies and
no ties, and otherwise uses the normal distribution. If all effects or all variances are equal, there is nothing to rank, and so no test.</p>`,
        citations: [
          "Begg, C. B., & Mazumdar, M. (1994). Operating characteristics of a rank correlation test for publication bias. <em>Biometrics, 50</em>(4), 1088–1101.",
        ],
      },

      {
        id: "guide-trimfill",
        title: "Trim-and-Fill",
        body: `<p>Removes ('trims') the most extreme studies on one side of the funnel, step by step,
estimates the centre of the others, then imputes ('fills') the mirror-image
missing studies. Produces an adjusted pooled estimate.</p>
<p><strong>Algorithm:</strong> A meta-regression of yᵢ on √vᵢ with the chosen τ² estimator
gives the side: if its slope is negative, studies are missing on the right of the funnel, otherwise on the left. Its weights are
1/(vᵢ + τ²), those of Egger's test 1/vᵢ, so the two can point to different sides. If all vᵢ are equal,
studies are missing where there are fewer. Studies are sorted and k₀ are trimmed from
the larger side each iteration until k₀ stabilises. Filled studies are
mirror-images of the trimmed studies reflected across the converged centre.</p>
<p><strong>Three estimators for k₀</strong> (number of missing studies):</p>
<ul>
  <li><strong>L0</strong> (default): k₀ = (4S − k(k+1)) / (2k−1). The studies are ranked by their distance from the
  centre, and S is the sum of the ranks on the side with too many studies.</li>
  <li><strong>R0</strong>: k₀ = (k − largest rank on the other side) − 1. It counts how many of the most distant
  studies are all on the same side.</li>
  <li><strong>Q0</strong>: k₀ = k − ½ − √(2k² − 4S + ¼). It uses the same S as L0 in another formula.</li>
</ul>
<p>k₀ is rounded, and is 0 if negative. metafor's documentation recommends L0 and R0. k₀, the imputed studies and the adjusted
estimate are those of <code>trimfill()</code> in metafor. The interval of the adjusted estimate uses the CI method chosen
in the settings; that of <code>trimfill()</code> is always a normal (Wald) interval.</p>
<p><strong>No result:</strong> for some data an estimator gives no k₀, and the app says why: k₀ keeps changing and does not settle, the
number under the root in Q0 is negative, or R0 finds no effects on one side of the centre. metafor stops with an error there.
Another estimator may have a result.</p>
<p><strong>Important caveat:</strong> Trim-and-fill assumes asymmetry is caused
solely by publication bias. It may over-correct when asymmetry has other
causes (heterogeneous populations, outliers, or between-study design
differences). The adjusted estimate should be treated as a sensitivity
analysis, not as the primary estimate.</p>
<p>Needs at least 3 studies. Not available with Mantel-Haenszel, Peto or a <a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Duval, S., & Tweedie, R. (2000). Trim and fill: A simple funnel-plot-based method of testing and adjusting for publication bias in meta-analysis. <em>Biometrics, 56</em>(2), 455–463.",
          "Duval, S. (2005). The trim and fill method. In H. R. Rothstein, A. J. Sutton, & M. Borenstein (Eds.), <em>Publication bias in meta-analysis: Prevention, assessment and adjustments</em> (pp. 127–144). Wiley.",
        ],
      },

      {
        id: "guide-fatpet",
        title: "FAT-PET Regression",
        body: `<p>The Funnel Asymmetry Test (FAT; Stanley, 2005) regresses the effect size on its standard
error; a significant slope indicates asymmetry. The Precision Effect Test
(PET) intercept estimates the effect corrected for small-study bias.</p>
<p><strong>Formula:</strong><br>
<code>yᵢ = β₀ + β₁·SEᵢ + εᵢ</code> (WLS, weights = 1/vᵢ)<br>
FAT: H₀: β₁ = 0. PET: the intercept β₀ at SEᵢ = 0.</p>
<p>Requires sufficient variation in study precision to be informative.
This is Egger's test in another form: the FAT slope β₁ is Egger's intercept,
and the PET intercept β₀ is Egger's slope.</p>`,
        citations: [
          "Stanley, T. D. (2005). Beyond publication bias. <em>Journal of Economic Surveys, 19</em>(3), 309–345.",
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
        title: "Fail-Safe N (Rosenthal and Orwin)",
        body: `<p>How many unpublished studies would change the conclusion? Two answers are given, rounded up.</p>
<p><strong>Rosenthal:</strong> the number of missing studies with an average z of 0 that would make the combined
result no longer significant:<br>
<code>N = (Σzᵢ)² / z<sub>α</sub>² − k</code>,&ensp;with <code>zᵢ = yᵢ/SEᵢ</code><br>
The test is one-sided. z<sub>α</sub> is 1.645 at a CI width of 95%, and follows that setting.
Rosenthal's rule of thumb: N &gt; 5k + 10 suggests robustness.</p>
<p><strong>Orwin:</strong> the number of missing studies with an effect of 0 that would bring the fixed-effect estimate
down to a trivial size:<br>
<code>N = k · (|μ̂| − t) / t</code><br>
t is the <em>Orwin trivial threshold</em> in the settings, on the analysis scale (default 0.1). It must be 0.001 or more.</p>
<p><strong>Limitation:</strong> Both are widely criticised as too lenient:
they can be very large even when the evidence is weak. Trim-and-fill
and selection models say more, as they also adjust the
estimate.</p>
<p>The direction of the effect does not matter: Rosenthal's sum of z-values is squared, and Orwin's
fail-safe N uses the size of the effect. Studies in opposite directions do cancel out in both.</p>`,
        citations: [
          "Rosenthal, R. (1979). The file drawer problem and tolerance for null results. <em>Psychological Bulletin, 86</em>(3), 638–641.",
          "Orwin, R. G. (1983). A fail-safe N for effect size in meta-analysis. <em>Journal of Educational Statistics, 8</em>(2), 157–159.",
          "Becker, B. J. (2005). Failsafe N or file-drawer number. In H. R. Rothstein, A. J. Sutton, & M. Borenstein (Eds.), <em>Publication bias in meta-analysis: Prevention, assessment and adjustments</em> (pp. 111–125). Wiley.",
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
(which are harder to suppress) support a weaker effect. When only
2 studies are used, the interval has only one degree of freedom and will be very wide.</p>
<p>Limitation: the power screen uses the WLS estimate itself as the
hypothesised effect — which publication bias may already have made too large, so that too
many studies seem to have enough power. WAAP-WLS works best for a fixed true
effect with publication bias driven by significance thresholds.</p>
<p>Checked against R's <code>lm()</code> on the studies selected.</p>`,
        citations: [
          "Stanley, T. D., Doucouliagos, H., & Ioannidis, J. P. A. (2017). Finding the power to reduce publication bias. <em>Statistics in Medicine, 36</em>(10), 1580–1598.",
          "Stanley, T. D., & Doucouliagos, H. (2017). Neither fixed nor random: Weighted least squares meta-regression. <em>Research Synthesis Methods, 8</em>(1), 19–42.",
        ],
      },

      {
        id: "guide-hc",
        title: "Henmi-Copas CI",
        body: `<p>Henmi &amp; Copas (2010) propose a confidence interval for the overall
effect that is less sensitive to publication bias than the usual
random-effects interval. It does not correct for bias.</p>

<h4>The idea</h4>
<p>Publication bias mostly concerns small studies. The random-effects estimate gives small studies almost
the same weight as large ones when heterogeneity is large, so bias has much effect on it. The fixed-effect estimate gives
them little weight. The method therefore takes the fixed-effect estimate as the centre, but a standard error that allows
for heterogeneity.</p>

<h4>How it is calculated</h4>
<p>With weights wᵢ = 1/vᵢ, W₁ = Σwᵢ and W₂ = Σwᵢ²/W₁, and with the τ² of DerSimonian-Laird:</p>
<ul>
  <li><strong>Centre:</strong> μ̂ = Σwᵢyᵢ/W₁, the fixed-effect estimate</li>
  <li><strong>Standard error:</strong> SE = √[(τ²W₂ + 1)/W₁]</li>
  <li><strong>Interval:</strong> μ̂ ± u₀ · SE. The critical value u₀ replaces 1.96. It is found by numerical
  integration, so that the interval allows for the uncertainty in τ².</li>
</ul>
<p>It always uses the DerSimonian-Laird τ², whatever estimator you select, because the method was
derived for it. The table shows the value.</p>

<h4>Interpretation</h4>
<p>Compare it with the random-effects interval. If both lead to the same conclusion, that conclusion does not
depend much on the small studies. If they do not, look for the reason: publication bias, or
small studies that differ in another way. With much heterogeneity the interval is often wider than the
random-effects one, also without bias. The authors call it a good overall choice, especially when publication bias is
suspected.</p>
<p>Needs at least 3 studies. Same as <code>hc()</code> in metafor.</p>`,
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
the curve can still be right-skewed although the average effect is much too large. Use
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
<p><strong>P-values used:</strong> they come from each study's effect and standard error, using
the normal distribution. If a paper decides by each study's t-test which results are significant,
its results can differ from the app's, mainly with small studies.</p>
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
significant interval (one-sided p ≤ .025 by default) receive weight ω = 1; less
significant studies receive relative weights ω &lt; 1.</p>
<p><strong>Two modes</strong>, chosen under <em>Selection model</em> in the settings. The model is not fitted when there are
moderators.</p>
<ul>
  <li><strong>MLE mode</strong> — the ω weights are estimated jointly with μ and
  τ² by maximum likelihood. A likelihood ratio test (LRT)
  compares the selection model with the random-effects model without selection. Requires at least
  2 studies more than there are p-value intervals, so 8 with the six default intervals.</li>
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
applies to all studies, and that publication depends on the p-value
only. With few studies the weights ω cannot be estimated well; use
sensitivity mode then.</p>`,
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
        body: `<p>The power selection model uses this weight function:</p>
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
<p>where δ ≥ 0 (metafor <code>type="negexp"</code>) is estimated jointly with μ and τ² by maximum likelihood.</p>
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
has χ²(2) distribution (two free parameters). As in metafor, p-values are kept between 0.00001 and 0.99999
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
degrees of freedom if the groups do not differ, where G is the
number of groups.</p>
<p><code>Q<sub>between</sub> = Q<sub>total</sub> − Σ Q<sub>g</sub></code><br>
Both Q<sub>total</sub> and the Q<sub>g</sub> of the groups use fixed-effect weights, so the test does not allow for
heterogeneity within the groups. If there is much, it finds differences too often: a <a href="#guide-metaregression">meta-regression</a>
with the group as a categorical moderator does allow for it.</p>
<p>Studies without a group are left out of this analysis. At least 2 groups are needed.</p>
<p><strong>Interpretation:</strong> A significant Q<sub>between</sub>
(p &lt; .05) suggests the subgroup variable moderates the effect. However,
subgroup analyses are exploratory unless pre-registered; multiple comparisons
across many categorical variables inflate the Type I error rate.</p>
<p><strong>τ² per group:</strong> each group has its own τ², which is hard to estimate in a small group.
Meta-regression with a categorical moderator uses one τ² for all groups instead. That is
better with small groups, but assumes that the effects vary equally much in each group.</p>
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
<code>yᵢ = β₀ + β₁x₁ᵢ + β₂x₂ᵢ + … + uᵢ + εᵢ</code><br>
where uᵢ ~ N(0, τ²) is the residual between-study heterogeneity after
accounting for moderators, and εᵢ ~ N(0, vᵢ) is within-study error.
With a τ² estimator, coefficients are estimated by weighted least squares (WLS) using RE
weights wᵢ = 1/(vᵢ + τ²), with τ² estimated by REML or the selected estimator. With a GLMM the
model is different: see <em>With a GLMM</em> below.</p>
<p><strong>Moderator types:</strong></p>
<ul>
  <li><strong>Numeric</strong> — Linear, or a curve: Quadratic, Cubic or RCS (see <a href="#guide-nonlinear-reg">Non-linear
  meta-regression</a>). With Linear, the slope
  β estimates the change in mean effect per unit increase in the moderator.
  A bubble plot shows the regression line with study bubbles sized by
  weight (with a GLMM, by precision). The band is the confidence interval of the mean effect at each value of the moderator: single
  studies can be outside it. With more than one moderator the points are partial residuals (the residual of a study plus the effect of this
  moderator), and the band is that with the other moderators at their weighted mean (with a GLMM, their plain mean). With interactions there is no
  band. It is never cluster-robust.</li>
  <li><strong>Categorical</strong> — compared with a reference category, the first in alphabetical
  order. Coefficients are mean differences from the reference
  group.</li>
</ul>
<p><strong>Missing values:</strong> a study without a value for one of the moderators is left out
of the regression, and a note says how many. Categories, the reference category, spline knots and centring then come from the
studies that are used.</p>
<p><strong>Key output:</strong></p>
<ul>
  <li><strong>Q<sub>M</sub></strong> — omnibus test for all moderators
  jointly (χ² with p − 1 df, or F with the t and Knapp-Hartung CI methods, where p is the number of coefficients including
  the intercept).</li>
  <li><strong>Q<sub>E</sub></strong> — test of residual heterogeneity
  (χ² with k − p df). A significant Q<sub>E</sub> means the moderators do
  not fully explain the between-study variance.</li>
  <li><strong>R²</strong> — proportion of the original between-study
  variance explained by the moderators: (τ²₀ − τ²) / τ²₀. Negative values
  are set to 0 (— when τ²₀ = 0).</li>
  <li><strong>VIF</strong> — variance inflation factors; above 10 the app warns that moderators overlap so much
  that their coefficients are uncertain. With curves and interactions this is normal.</li>
  <li><strong>Per-moderator tests</strong> — when 2+ moderators are present,
  each moderator is tested individually. A categorical moderator has no test if all studies used are in one
  category; the table says so. Two complementary statistics are shown:
  <ul>
    <li><strong>Wald QM</strong> — based on the estimated coefficients and their
    covariance matrix. Always available regardless of the τ² estimator.</li>
    <li><strong>LRT χ²</strong> — Likelihood Ratio Test: the full model (ML) is
    compared with a reduced model that omits that moderator's columns:
    <code>LRT = 2·(LL<sub>ML,full</sub> − LL<sub>ML,reduced</sub>) ~ χ²(df)</code>.
    With a τ² estimator, the LRT always uses ML internally, whichever estimator is
    selected for the main analysis (REML LL cannot be compared across different
    fixed-effect structures). With many studies the two give nearly the same result, with few studies
    they can differ.</li>
  </ul></li>
  <li><strong>Coefficient covariance matrix (vcov)</strong> — the
  <em>Download vcov as CSV</em> button gives the variances and covariances of the
  estimated coefficients, for calculations of your own. With Cluster IDs these are still the model-based ones.</li>
  <li><strong>With Cluster IDs</strong> — a cluster-robust SE, df, test and CI of each coefficient, and robust tests of the moderators, beside the ordinary
  results (see <a href="#guide-cluster-robust">Cluster-robust standard errors</a>).</li>
</ul>
<h4>With a GLMM</h4>
<p>With a <a href="#guide-glmm">GLMM</a> selected (OR, IRR, PLO or IR), the meta-regression is
a GLMM too, in place of the weighted least squares above. The true effects are normally
distributed around β₀ + β₁x₁ᵢ + β₂x₂ᵢ + … with residual variance τ², and the counts keep their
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
  <li>Meta-regression has low power unless there are many studies. A common rule of thumb is at least 10 studies per
  moderator.</li>
  <li>A relationship between studies need not hold for the people within them (ecological
  fallacy).</li>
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
with few studies (fewer than about 20), when the p-values of the usual tests can be
too small.</p>
<p><strong>How it works:</strong></p>
<ol>
  <li>Fit the meta-regression model and record the observed Q<sub>M</sub>.</li>
  <li>Shuffle the moderator values across studies (if there are several moderators, their values stay together) while keeping each study's effect size y<sub>i</sub> and sampling
  variance v<sub>i</sub> together. Re-estimate τ² for the permuted data using
  the same method as the original model, and calculate Q<sub>M</sub> again.</li>
  <li>Repeat this until there are nPerm orders (99, 999 or 4999, chosen in the panel), the observed one included, to build the null distribution of Q<sub>M</sub> under
  H₀: no moderator relationship.</li>
  <li>Permutation p-value = #{Q<sub>M,perm</sub> ≥ Q<sub>M,obs</sub>} / nPerm. The observed order is
  one of the nPerm, so it counts once. Statistics that differ from Q<sub>M,obs</sub> by less than 1.5 × 10<sup>−8</sup>,
  so only by rounding error, count as equal, as in metafor.</li>
</ol>
<p><strong>Interpretation:</strong> The permutation p-value is exact (up to Monte
Carlo error) for the null hypothesis that there is no relationship between the
moderator and the true effects — regardless of sample size. A significant result
(p &lt; .05) means the observed Q<sub>M</sub> is unusually large relative to what
would arise by chance under the null.</p>
<p>The permuted statistics are computed with the CI method of the analysis: F-statistics with the
Knapp-Hartung factor of each permuted fit for Knapp-Hartung, F-statistics for t, and
χ²-statistics otherwise.</p>
<p><strong>Limitations:</strong></p>
<ul>
  <li>The test assumes that, without a relationship, every order of the moderator values is equally
  likely.</li>
  <li>It ignores Cluster IDs and treats all effects as independent. With several effects per study, use the
  <a href="#guide-cluster-robust">cluster-robust tests</a> instead.</li>
  <li>The smallest possible p-value is 1/nPerm: .010, .001 or .0002.</li>
  <li>With very few studies there are few different orders. With k = 5 there are only 5! = 120, so p stays at about
  1/120 = .008 or more, and the limit is higher if studies share a moderator value.</li>
</ul>
<p>Per-moderator permutation p-values (shown when 2+ moderators) test each
moderator's Q<sub>M</sub> contribution separately using the same permutation
orders. The orders are drawn at random but always the same (a fixed seed), so the result can be repeated.</p>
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
<p><strong>How to add:</strong> once there are two or more moderators, <em>Interaction
terms</em> appears below them under <em>Variables</em>. Select two moderators
and click + Add. No extra data column is needed: the app multiplies the columns of the two
moderators.</p>
<p><strong>Coefficients:</strong></p>
<ul>
  <li><strong>Linear × linear</strong> — one: the product x₁ · x₂.
    Coefficient β₃ in <code>y = β₀ + β₁x₁ + β₂x₂ + β₃(x₁·x₂)</code> is the
    change in the slope of x₁ per unit increase in x₂.</li>
  <li><strong>Linear × categorical (k levels)</strong> — k − 1, one per
    level other than the reference. Each coefficient is the difference in slope between that
    level and the reference level.</li>
  <li><strong>Categorical × categorical (j, k levels)</strong> — (j − 1)×(k − 1).</li>
</ul>
<p><strong>Main effects must be included.</strong> An interaction is only
interpretable alongside the main effects of both terms. The app takes care of this:
an interaction is made from moderators in the model, and removing one of them also removes the interaction.</p>
<p><strong>Tests:</strong> each interaction term receives its own omnibus Wald test
(Q<sub>M</sub>) and likelihood ratio test in the table of tests per moderator.</p>
<p><strong>Power caution:</strong> interaction tests require substantially more
power than main-effect tests. With k &lt; 20 studies, interactions are usually
underpowered and results are exploratory.</p>`,
        citations: [
          "Borenstein, M., Hedges, L. V., Higgins, J. P. T., & Rothstein, H. R. (2009). <em>Introduction to meta-analysis</em>. Wiley.",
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
<p>where V is the variance–covariance matrix of β̂. With the t and Knapp-Hartung methods it is a t-test with k − p degrees of
freedom, where p is the number of coefficients.</p>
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
Enter a weight for each term (0 for terms that are not in the comparison), then click <em>Test contrast</em>. The reference level
of any categorical moderator is not listed: its effect is the
intercept.</p>
<p><strong>Interpretation:</strong><br>
The output shows the estimated contrast, its standard error, test statistic,
two-tailed p-value, and confidence interval — all on the analysis scale (log
scale for OR/RR/HR; raw scale for MD/r).</p>
<p><strong>With Cluster IDs</strong> a second line, Robust, tests the same combination with the <a href="#guide-cluster-robust">cluster-robust</a> SE: a t-test
with its own Satterthwaite df (CR2), or with C − p df (CR1). With fewer than 4 df a warning is shown. The line shows &ldquo;—&rdquo; and the reason if there is
no robust test, for example if the combination cannot be estimated without one of the clusters.</p>
<p><strong>Cautionary notes:</strong></p>
<ul>
  <li>The p-value is not corrected for the number of contrasts you try. Correct it yourself, for example with
  Bonferroni, if you test several.</li>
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
terms let the regression line bend.</p>

<p><strong>Polynomial terms</strong><br>
Adding x², or x² and x³, to the model gives a quadratic or cubic curve:
<code>ŷ = β₀ + β₁x + β₂x²</code> (quadratic) or
<code>ŷ = β₀ + β₁x + β₂x² + β₃x³</code> (cubic).
Choose <em>Quadratic (x²)</em> or <em>Cubic (x², x³)</em> as the type when you add
the moderator. These are equivalent to metafor's <code>I(x^2)</code> syntax.
x and its powers are strongly related, so their VIFs are often high. That is
expected, and no problem for the curve.</p>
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
RCS, also called natural splines, are smooth curves made of pieces that join at points called knots. They are cubic
between the knots and straight lines beyond the outermost knots, so they behave better than polynomials at the ends of the data.
With <em>m</em> knots the curve has <em>m</em> − 1 coefficients: one for x and <em>m</em> − 2 for the bends.</p>

<p><strong>RCS formula (Harrell, 2015, section 2.4.5):</strong><br>
For knots t₁ &lt; … &lt; t<sub>m</sub>, the terms after x are, for j = 1 to m − 2:</p>
<pre>φⱼ(x) = (x − tⱼ)³₊ − [(t<sub>m</sub>−tⱼ)/(t<sub>m</sub>−t<sub>m−1</sub>)]·(x−t<sub>m−1</sub>)³₊
                     + [(t<sub>m−1</sub>−tⱼ)/(t<sub>m</sub>−t<sub>m−1</sub>)]·(x−t<sub>m</sub>)³₊</pre>
<p>where (u)³₊ is u³ if u is above 0, and 0 otherwise.</p>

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
The Wald test per moderator (Q<sub>M</sub>, with m − 1 df for m knots) tests the
moderator as a whole.
The separate coefficients of a curve have no simple meaning: look at the
curve in the bubble plot instead.</p>

<p><strong>Model selection</strong><br>
Compare the linear, quadratic, and spline models using AIC/BIC (lower = better)
with ML as the τ² estimator; see <a href="#guide-aic-bic">AIC / BIC</a>. The studies must be the same in all models.</p>

<p><strong>Cautionary notes:</strong></p>
<ul>
  <li>Every bend needs data. With fewer than about 30 observations Harrell advises 3 knots.</li>
  <li>Polynomials can go up or down steeply just outside the data. The band
  in the bubble plot shows the uncertainty.</li>
</ul>`,
        citations: [
          "Harrell, F. E., Jr. (2015). <em>Regression modeling strategies</em> (2nd ed.). Springer.",
          "Stone, C. J., & Koo, C.-Y. (1985). Additive splines in statistics. <em>Proceedings of the Statistical Computing Section</em> (pp. 45–48). American Statistical Association.",
        ],
      },

      {
        id: "guide-location-scale",
        title: "Location-scale model",
        body: `<p>Standard meta-regression models only the <em>mean</em> effect
(location): E[yᵢ] = Xᵢβ. The <strong>location-scale (LS) model</strong> fits
moderators for the mean <em>and</em> for the between-study
heterogeneity τ². It answers the question: do some kinds of study not only have larger effects, but also effects that vary more?</p>

<p><strong>Model formulation:</strong></p>
<ul>
  <li><strong>Location:</strong> E[yᵢ] = Xᵢβ — design matrix X with intercept
  plus location moderators.</li>
  <li><strong>Scale:</strong> log(τᵢ²) = Zᵢγ — design matrix Z with intercept
  plus scale moderators. With the logarithm, τᵢ² = exp(Zᵢγ) is always positive.</li>
  <li><strong>Total variance:</strong> σᵢ² = vᵢ + τᵢ² (within-study + study-specific heterogeneity).</li>
</ul>

<p><strong>Estimation (REML or ML):</strong><br>
The model is fitted with REML. It uses ML if ML is the chosen τ² estimator, or a GLMM (then with inverse-variance
effects, because this model has no GLMM version). It has only these two: with every other estimator, such as DL or PM,
and with Mantel-Haenszel and Peto, it uses REML, and a note says so (not with EBLUP, which is REML). (metafor stops with an error for them.) REML is
preferred because ML estimates of variances are too low on average (Viechtbauer &amp; López-López, 2022, section 2.4).
In metafor it is <code>rma(yi, vi, mods = ~ ..., scale = ~ ..., method = "REML")</code>, or <code>method = "ML"</code>.</p>
<p>The app searches for the γ with the highest likelihood (with REML, the restricted likelihood). For each γ, β follows
from weighted least squares with weights 1/σᵢ². Scale moderators are standardised during the search, so their units do
not matter, and the search starts from several points because the likelihood can have more than one maximum.</p>
<p><strong>&ldquo;Another solution fits the data better&rdquo;:</strong><br>
In a few percent of datasets the search ends at a maximum of the likelihood that is not the highest one. metafor then mostly gives the same estimates, so the app keeps them. But it also does
a wider search, and warns if that finds a solution with a log-likelihood that is at least 0.1 higher. That
solution is usually not one to report instead: often its scale coefficients are nearly infinite, with
τ² = 0 for all studies but one or a few. The warning means that these data do not determine the scale coefficients
well. Use fewer scale moderators, or see if one study causes it, by leaving out the studies with the most
extreme effects or moderator values. The LR test compares the solution shown with the model without
scale moderators, so with the better solution its χ² would be larger.</p>
<p>No warning does not prove that there is no better solution: no search can promise that. A better one can be missed above all
with a spline or several scale moderators.</p>
<p><strong>&ldquo;The scale coefficients cannot be estimated reliably&rdquo;, or &ldquo;There is no SE for the scale coefficient ...&rdquo;:</strong><br>
Usually τ² is estimated as 0 for some or all studies. As log τ² has no lowest value, a scale coefficient then runs off to infinity: the search stops somewhere
on the way, and there is no SE. If no scale coefficient has an SE and τ² is 0 for some studies only,
the other τ² can still change a little on that way, so I² and the largest τ² are then only approximate.</p>
<p>If τ² is 0 for some studies only, such as those of one category, the other scale coefficients can be finite. These have an SE, a test and a confidence interval, and
the warning names those that do not. If τ² is 0 in the reference category, the intercept and all other categories of that moderator have no SE, because each category is compared with
the reference. metafor also gives an SE for an infinite coefficient, often of 1,000 or more. That number means nothing, so the app leaves it out.
If it is not certain which coefficients are finite, none has an SE.</p>
<p><strong>&ldquo;Another solution fits the data exactly as well&rdquo;:</strong><br>
Two different sets of scale coefficients can have the same likelihood. The usual cause is a category of a location
moderator with only two studies. With REML, these two mostly tell only how large the sum of their two τ² is, not which of the
two is larger. If a scale moderator is +1 and −1 for these two, and 0 for all other studies, then γ and −γ fit exactly
equally well. The p-value can be very small all the same, in the app and in metafor. The app shows one of the
solutions and names the coefficients that are different in the other one. If some scale coefficients are infinite, it names them without
their values there. Do not draw conclusions from what it names. Combine categories, or
leave out this scale moderator. With ML this is rare: the two studies must also have the same standard error.</p>
<p><strong>Tests:</strong> z and χ² with the Normal (z) CI method. With t and Knapp-Hartung, t and F with
k − p degrees of freedom for location and k − q for scale coefficients; Knapp-Hartung also rescales the
SEs of β. As in metafor.</p>

<p><strong>Special cases:</strong></p>
<ul>
  <li>Without scale moderators, τ² = exp(γ₀) is the same for all studies: this is the ordinary
  meta-regression with the same estimator (REML or ML).</li>
  <li>Without location moderators either, it is the ordinary random-effects model with that estimator.</li>
</ul>

<p><strong>Output panels:</strong></p>
<ul>
  <li><strong>Location table:</strong> β coefficients with SEs, z, p, and CIs.
  QM<sub>loc</sub> is the omnibus Wald test for location moderators (excluding
  intercept).</li>
  <li><strong>Scale table:</strong> γ coefficients with SEs, z, p, and CIs.
  The row of the intercept also shows exp(γ₀), as e<sup>x</sup>: the τ² of a study with 0 on all scale
  moderators. QM<sub>scale</sub> is the omnibus Wald test for scale
  moderators (excluding intercept). It is shown only if all their coefficients have an SE.</li>
  <li><strong>LR test:</strong> Likelihood ratio test comparing the model with and
  without scale moderators, both with the same estimator and location moderators. χ²(q−1) under H₀, where q is the
  number of scale parameters.</li>
  <li><strong>Per-moderator tests:</strong> a Wald test for each moderator, shown when the location or the scale model has two or
  more. A moderator without a test is always shown, with the reason: all studies used are in one category, or a scale coefficient of it has no SE.</li>
  <li><strong>AIC, BIC and LL:</strong> see <a href="#guide-aic-bic">AIC / BIC</a>.</li>
  <li><strong>Fitted values table:</strong> Shows study-specific τ̂²ᵢ = exp(Zᵢγ̂).</li>
</ul>

<p><strong>Interpretation:</strong><br>
A significant scale coefficient γⱼ means that moderator j predicts heterogeneity
(studies with higher values of it have a larger or smaller
τᵢ²). A moderator can be related to the mean effect (β), to the heterogeneity (γ), to both or to neither.</p>

<p><strong>How to use in the app:</strong></p>
<ol>
  <li>Under <em>Variables</em>, add location moderators as usual in <em>Moderators</em>.</li>
  <li>Add one or more in <em>Location-scale model moderators</em>.
  With the name of an existing moderator its column is used; with a new name a column is added to the table.</li>
  <li>Click <em>Run</em>. The Location-Scale Model panel replaces the
  Meta-Regression panel.</li>
</ol>
<p>A study without a value for one of the location or scale moderators is left out, and a note says how many.</p>

<p><strong>Caution:</strong></p>
<ul>
  <li>Compare AIC, BIC and LL only between fits with the same estimator and the same studies. With REML, AIC, BIC and
  the LR test are meant for models with the same location moderators. Viechtbauer &amp; López-López (2022, section 2.9)
  note that AIC and BIC may still work when these differ, although strictly speaking that is not valid.</li>
  <li>With REML, the scale coefficients can be undetermined, usually when a category has only one or two studies that
  each have a τ² of their own. One study alone says nothing about its own τ², and two only about the sum of the two.
  Then γ has no SEs or tests, and a warning says what else is not valid. Combine categories, or use fewer
  moderators.</li>
  <li>With few studies scale coefficients are very uncertain: look at their SEs and at warnings
  before you interpret γ. If τ² is estimated as 0 for some or all studies, some or
  all scale coefficients have no finite estimate. The app then shows a warning, and no SEs for those.</li>
  <li>Removing all scale moderators restores the standard meta-regression.</li>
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
meta-regression and location-scale models. Both reward fit (via the log-likelihood) and penalise
complexity (via the number of parameters), but with different penalties.</p>

<p><strong>Formulas:</strong></p>
<ul>
  <li><strong>AIC</strong> = −2·LL + 2·npar</li>
  <li><strong>BIC</strong> = −2·LL + npar·log(n)</li>
</ul>
<p>where LL is the log-likelihood at the fitted parameters, npar = p + 1
(p fixed-effect coefficients + 1 variance component τ²), and n is the
effective sample size.</p>

<p>In a <a href="#guide-location-scale">location-scale model</a>, npar = p + q (p location and q scale coefficients,
intercepts included), and each study has its own τᵢ² in place of τ² in LL. This model is fitted with REML or ML only;
n follows from that, as below.</p>

<p><strong>With a <a href="#guide-glmm">GLMM</a></strong>, LL is the log-likelihood of the
numbers of events, with all constants (for OR and IRR, given the total number of events),
npar = p + 1 and n = k. These values can only be compared between GLMM regressions on the same
studies, not with those of an inverse-variance regression, because the data differ (counts, not
estimates). A moderator with missing values changes which studies are used.</p>

<p><strong>Effective sample size for BIC:</strong></p>
<ul>
  <li><strong>ML, and all estimators except REML:</strong> n = k (number of studies).</li>
  <li><strong>REML:</strong> n = k − p. The REML likelihood uses the data after the p
  coefficients have been taken out, which leaves k − p pieces of information.</li>
</ul>
<p>This is the same as in metafor.</p>

<p><strong>Log-likelihood (LL)</strong> with a τ² estimator:<br>
For ML, and all estimators except REML: LL<sub>ML</sub> = −½ Σ[log(2π) + log(vᵢ+τ²) + (yᵢ−ŷᵢ)²/(vᵢ+τ²)]<br>
For REML: LL<sub>REML</sub> = LL<sub>ML</sub> + p/2·log(2π) + ½·log|X′X| − ½·log|X′WX|<br>
where W = diag(1/(vᵢ+τ²)) (Harville 1977).</p>

<p><strong>Interpreting differences:</strong></p>
<ul>
  <li>Lower AIC or BIC indicates a better balance of fit and parsimony.</li>
  <li>A rule of thumb for how much higher the AIC of a model is than that of the best one (Burnham &amp; Anderson
    2002): 0–2 = still substantial support, 4–7 = considerably less, &gt; 10 = essentially none.</li>
  <li>BIC penalises complexity more than AIC when k &gt; 7 (since
    log(k) &gt; 2 for k ≥ 8), so BIC more often favours the simpler model.</li>
</ul>

<p><strong>Which estimator to use for model comparison?</strong></p>
<ul>
  <li><strong>REML AIC/BIC</strong> — strictly, can only compare models with the <em>same</em> moderators, so use ML
  to choose moderators. In a location-scale model the location moderators must be the same; the scale moderators may
  differ. Viechtbauer &amp; López-López (2022) note that REML AIC/BIC may still work when the location moderators
  differ.</li>
  <li><strong>ML AIC/BIC</strong> — can compare models with different
  moderators, on the same studies. Select ML as the τ² estimator for this.</li>
  <li><strong>AIC/BIC with another estimator</strong> (DL, PM, SJ, HE, …) — only approximate. LL is then calculated with
  a τ² that does not give the highest LL, so a difference in AIC also depends on the estimator. For example, one more
  coefficient can raise AIC by more than 2, which is impossible with ML. metafor gives the same values. Select ML to
  compare models.</li>
  <li>Compare only fits with the same estimator and the same studies.</li>
</ul>`,
        citations: [
          "Akaike, H. (1974). A new look at the statistical model identification. <em>IEEE Transactions on Automatic Control, 19</em>(6), 716–723.",
          "Schwarz, G. (1978). Estimating the dimension of a model. <em>Annals of Statistics, 6</em>(2), 461–464.",
          "Burnham, K. P., & Anderson, D. R. (2002). <em>Model selection and multimodel inference: A practical information-theoretic approach</em> (2nd ed.). Springer.",
          "Viechtbauer, W., & López-López, J. A. (2022). Location-scale models for meta-analysis. <em>Research Synthesis Methods, 13</em>(6), 697–715.",
          "Harville, D. A. (1977). Maximum likelihood approaches to variance component estimation and to related problems. <em>Journal of the American Statistical Association, 72</em>(358), 320–338.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },
      {
        id: "guide-mcc",
        title: "Multiple comparison correction (Bonferroni / Holm)",
        body: `<p>When a meta-regression includes <em>m</em> moderators, conducting
<em>m</em> significance tests raises the family-wise error rate (FWER): the
probability that at least one of them is significant by chance.
The correction limits it by adjusting the Q<sub>M</sub> p-value of each
moderator. The p-values of the separate coefficients are not adjusted. Choose the method under
<em>Multiple-test correction</em> in the settings. A moderator without a test, because it has only one
category, does not count in <em>m</em>.</p>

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
  and you want to limit false positives in the whole set of tests.</li>
  <li>With a single moderator there is nothing to correct.</li>
  <li>It matters most when you try many possible moderators without a hypothesis for each.</li>
</ul>
<p>The table of tests per moderator shows the adjusted p-values beside the
unadjusted ones. With Cluster IDs, the cluster-robust p-values are adjusted too, on their own: a moderator without
a robust test does not count among them.</p>`,
        citations: [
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
<p>In random-effects mode and with 3 or more studies, a dashed line shows the prediction interval —
the range within which a new study's true effect is expected to lie, with the probability set under CI width. A wide prediction interval relative to the CI signals
substantial heterogeneity.</p>
<p>An axis shows only values that the measure can have, such as 0 to 1 for a proportion. An
interval that goes beyond them is cut off at the edge of the axis and has an arrow there, and the
title of the axis says so. For proportions (PR, PLN, PAS, PFT), R² (ZR2) and Cronbach's α (ABT, AHW) such a limit is
shown as 0 or 1, and the interval ends there without an arrow. A limit without end (∞) has an arrow too. This is the same in the other
plots of effects.</p>
<p>A dagger (†) after the name of a study says that its mean or SD (with VR, its SD) is
<a href="#guide-summaries">estimated from the median, quartiles or range</a>. A line below the plot says so too, on each page that
has such a study. A median that is <a href="#guide-summaries">taken as the mean</a>, as happens if only the width of the IQR is known
beside it, is marked too, and the line then says that symmetry is assumed. A value calculated from an SE or CI is exact and gets no
mark.</p>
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
  mid-grey for lines and the fixed-effect diamond, in the style of Cochrane reviews.</li>
  <li><strong>JAMA</strong> — white background, Arial/Helvetica, near-black data, lighter grey
  lines, in the style of JAMA. Check the journal's own instructions for figures.</li>
  <li><strong>Black &amp; white</strong> — black, white and some greys, for journals that do not print
  colour. Where colour carries categorical information (influence severity, groups,
  outliers, funnel contour regions), markers, line styles and hatch patterns are substituted.
  Risk-of-bias traffic-light colours (green/amber/red) are preserved across every preset,
  including Black &amp; white, because readers know them from RoB 2 (Sterne et al., 2019) and ROBINS-I.</li>
</ul>
<p>Changing the preset redraws all plots at once.</p>`,
        citations: [
          "Sterne, J. A. C., Savović, J., Page, M. J., Elbers, R. G., Blencowe, N. S., Boutron, I., Cates, C. J., Cheng, H.-Y., Corbett, M. S., Eldridge, S. M., Emberson, J. R., Hernán, M. A., Hopewell, S., Hróbjartsson, A., Junqueira, D. R., Jüni, P., Kirkham, J. J., Lasserson, T., Li, T., McAleenan, A., … Higgins, J. P. T. (2019). RoB 2: A revised tool for assessing risk of bias in randomised trials. <em>BMJ, 366</em>, l4898.",
        ],
      },

      {
        id: "guide-influence",
        title: "Influence diagnostics",
        body: `<p>Numbers that show how much each study matters for
the pooled estimate and the heterogeneity. The app repeats
the meta-analysis without each study in turn (leave-one-out)
and compares the result with that of all studies.</p>
<p>The table under <em>Sensitivity Analysis</em> also shows the result without each study, and marks the studies whose removal
moves the p-value across .05. It needs at least 3 studies.</p>
<p>With a <a href="#guide-glmm">GLMM</a>, these diagnostics use inverse-variance pooling with ML. The
leave-one-out table under <em>Sensitivity Analysis</em> is still a GLMM.</p>
<p><strong>Diagnostics reported:</strong></p>
<ul>
  <li><strong>RE (loo)</strong> — pooled estimate when the study is omitted.
  Large deviations flag studies that anchor the conclusion.</li>
  <li><strong>Standardised residual</strong> — (yᵢ − μ̂) / √((vᵢ + τ²)(1 − hᵢ)).
  Values with |r| &gt; 2 are flagged as potential outliers.</li>
  <li><strong>DFBETA</strong> — standardised change in the RE estimate on
  study removal: (μ̂ − μ̂<sub>(−i)</sub>) / √(1 / Σⱼ 1/(vⱼ + τ²<sub>(−i)</sub>)), with the sum over all k studies.
  Here (−i) means without study i. |DFBETA| &gt; 1 flags
  disproportionate influence on the point estimate.</li>
  <li><strong>DFFITS</strong> — the same change, in standard errors of the study's fitted value. See
  <a href="#guide-dffits">DFFITS</a>.</li>
  <li><strong>Covariance ratio</strong> — how the precision of the pooled estimate changes. See
  <a href="#guide-covratio">Covariance ratio</a>.</li>
  <li><strong>Hat value</strong> — h<sub>i</sub> = w<sub>i</sub> / Σw<sub>j</sub>,
  the fraction of total RE weight held by the study. h<sub>i</sub> &gt; 2/k
  flags high leverage.</li>
  <li><strong>Cook's distance</strong> — D<sub>i</sub> = (μ̂ − μ̂<sub>(−i)</sub>)²
  × Σw<sub>j</sub>, the squared change of the pooled estimate in standard errors.
  D<sub>i</sub> &gt; 4/k is flagged, a rule of thumb from ordinary regression. metafor uses other limits for
  Cook's distance and the hat values.</li>
  <li><strong>Δτ²</strong> — τ² with all studies minus τ² without the study.
  Positive values mean that the study increases heterogeneity.</li>
</ul>
<p><strong>Influence plot:</strong> A scatter plot of hat value (x) vs.
Cook's distance (y) per study. Dashed lines mark the flag thresholds; flagged studies are named, and are
orange with one of these two flags and red with both (other markers in the B&amp;W style).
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
        body: `<p>The covariance ratio of study <em>i</em> is the variance of the pooled estimate without
the study, divided by the variance with all studies:</p>
<pre>covRatio<sub>i</sub> = Var(μ̂<sub>(−i)</sub>) / Var(μ̂) = W / W<sub>(−i)</sub></pre>
<p>where W = Σⱼ 1/(vⱼ + τ²), and W<sub>(−i)</sub> is the same sum without study <em>i</em>, with the τ² estimated without it.
The name comes from regression, where it is a ratio of covariance matrices.</p>
<p><strong>Interpretation:</strong></p>
<ul>
  <li><strong>Below 1</strong> — the pooled estimate is more precise without
  study <em>i</em>. This happens when the study adds heterogeneity: τ² is smaller without it.</li>
  <li><strong>Equal to 1</strong> — removing the study does not change the precision.</li>
  <li><strong>Above 1</strong> — the pooled estimate is less precise without
  study <em>i</em>, as expected when a study is removed.</li>
</ul>
<p><strong>Flags:</strong> Hi-CovRatio above 1 + 1/k and Lo-CovRatio below 1 − 1/k.
metafor reports the ratio but does not flag it.</p>
<p>Cook's distance and DFFITS show how much the estimate itself moves; the covariance ratio shows the change in its
<em>precision</em>. All three are those of metafor's <code>influence()</code>.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Belsley, D. A., Kuh, E., & Welsch, R. E. (1980). <em>Regression diagnostics: Identifying influential data and sources of collinearity</em>. Wiley.",
        ],
      },

      {
        id: "guide-dffits",
        title: "DFFITS",
        body: `<p>DFFITS (difference in fitted values, standardised) is the change
of the pooled random-effects estimate when study <em>i</em>
is removed, in standard errors:</p>
<pre>DFFITS<sub>i</sub> = (μ̂ − μ̂<sub>(−i)</sub>) / √(h<sub>i</sub> · (τ²<sub>(−i)</sub> + v<sub>i</sub>))</pre>
<p>where h<sub>i</sub> = w<sub>i</sub> / Σw<sub>j</sub> is the hat value
(its share of the weights), μ̂<sub>(−i)</sub> and τ²<sub>(−i)</sub> are the pooled estimate and the between-study variance
without study <em>i</em>, and v<sub>i</sub> is the variance of the study.</p>
<p><strong>Relationship to other diagnostics:</strong></p>
<ul>
  <li><strong>DFBETA</strong> divides the same change by the standard error of the pooled estimate, calculated
  with τ²<sub>(−i)</sub> for all studies. Without moderators the two are usually close.</li>
  <li><strong>Cook's distance</strong> is the squared change, divided by the variance of the pooled estimate with all
  studies.</li>
</ul>
<p><strong>Flag threshold</strong> (as in metafor):
|DFFITS<sub>i</sub>| &gt; 3 · √(1 / (k − 1)).
For k = 13 this is 0.87; for k = 5 it is 1.50.</p>
<p>The values are those of metafor's <code>influence()</code>.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Belsley, D. A., Kuh, E., & Welsch, R. E. (1980). <em>Regression diagnostics: Identifying influential data and sources of collinearity</em>. Wiley.",
        ],
      },

      {
        id: "guide-blup",
        title: "BLUPs (Empirical Bayes shrunken estimates)",
        body: `<p>In a random-effects model the <em>Best Linear Unbiased Prediction</em>
(BLUP) of the true effect in study <em>i</em> is:</p>
<pre>λᵢ = τ² / (τ² + vᵢ)
θ̂ᵢ = μ̂ + λᵢ · (yᵢ − μ̂)</pre>
<p>where τ² is the between-study variance, vᵢ the within-study variance, and
μ̂ the pooled random-effects estimate. λᵢ ∈ [0, 1] is the
<strong>shrinkage weight</strong>: λᵢ → 0 when the study is noisy relative to τ²
(full shrinkage to the mean); λᵢ → 1 when it is precise (stays near its
observed value).</p>
<p>The <strong>random effect</strong> ûᵢ = θ̂ᵢ − μ̂ = λᵢ(yᵢ − μ̂) is the
study's estimated deviation from the average effect.</p>
<p><strong>Uncertainty</strong> in the BLUP accounts for both the within-study sampling
error and the uncertainty in μ̂:</p>
<pre>Var(θ̂ᵢ) = λᵢ·vᵢ + (1 − λᵢ)² · Var(μ̂)</pre>
<p><strong>Reading the plot</strong></p>
<ul>
  <li>Grey: the observed effect yᵢ ± z · SE, with z for the chosen CI width (1.96 at 95%)</li>
  <li>Coloured (black in the journal styles): the BLUP ± critical value · its SE. The critical value is z, or that of a t-distribution with
  k − 1 df with the t and Knapp-Hartung methods</li>
  <li>The dashed line between the two shows how far the study is pulled toward the solid vertical line, μ̂</li>
  <li>Studies with wider grey CIs (higher vᵢ) are pulled more</li>
</ul>
<p>BLUPs are only shown when τ² &gt; 0: with τ² = 0 they all equal μ̂. They are not available with a
<a href="#guide-glmm">GLMM</a>.</p>`,
        citations: [
          "Raudenbush, S. W. (1994). Random effects models. In H. Cooper & L. V. Hedges (Eds.), <em>The handbook of research synthesis</em> (pp. 301–321). Russell Sage Foundation.",
          "Robinson, G. K. (1991). That BLUP is a good thing: The estimation of random effects. <em>Statistical Science, 6</em>(1), 15–32.",
        ],
      },

      {
        id: "guide-qqplot",
        title: "Normal Q-Q plot of standardised residuals",
        body: `<p>The normal quantile-quantile (Q-Q) plot shows whether the
standardised residuals of the random-effects model follow a standard normal
distribution, as the model assumes.</p>

<h4>Standardised residuals</h4>
<p>For each study <em>i</em>:</p>
<pre>  zᵢ = (yᵢ − μ̂) / √((vᵢ + τ²)(1 − hᵢ))</pre>
<p>where hᵢ is the study's share of the total weight; 1 − hᵢ allows for the study's own effect on μ̂. Under the RE model, these are approximately standard normal if the
model is right. The same residuals are reported in the Influence
diagnostics table.</p>

<h4>Constructing the plot</h4>
<p>The residuals are sorted from smallest to largest. For the <em>i</em>-th
sorted value (out of <em>k</em>), the corresponding theoretical normal quantile
is computed using Blom's formula (which R's <code>qqnorm()</code> also uses for up to 10 values):</p>
<pre>  qᵢ = Φ⁻¹( (i − 0.375) / (k + 0.25) )</pre>
<p>Each study appears as a point at (qᵢ, z₍ᵢ₎). Points are coloured
orange when |z| &gt; 2 (hollow in the B&amp;W style).</p>

<h4>Reference line</h4>
<p>The dashed reference line is fitted through the first and third quartile
of both the theoretical and sample distributions — matching R's
<code>qqline()</code> convention. Under perfect normality the line has a slope of about 1
and an intercept of about 0. A steeper line means that the effects vary more than the model says, a flatter one that they
vary less.</p>

<h4>Interpretation</h4>
<ul>
  <li><strong>Points near the line</strong> — normality assumption is
  plausible.</li>
  <li><strong>S-shaped curve</strong> — fewer extreme values than in a normal
  distribution.</li>
  <li><strong>Inverted S</strong> (points below the line on the left and above it on the right) — more extreme values
  than in a normal distribution; look for outlying studies.</li>
  <li><strong>Single extreme point</strong> — a single outlying study;
  inspect the Influence table and consider a sensitivity analysis.</li>
</ul>
<p>With small <em>k</em> (&lt; 10) even samples from a normal distribution
often do not lie on a line: look only at large deviations.</p>

<h4>In R</h4>
<p>With <code>res &lt;- rma(yi, vi)</code> from metafor, <code>qqnorm(rstandard(res)$z)</code> gives the same plot. For more
than 10 studies R places the points at slightly different quantiles.</p>`,
        citations: [
          "Viechtbauer, W., & Cheung, M. W.-L. (2010). Outlier and influence diagnostics for meta-analysis. <em>Research Synthesis Methods, 1</em>(2), 112–125.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
          "Blom, G. (1958). <em>Statistical estimates and transformed beta-variables</em>. Wiley.",
        ],
      },

      {
        id: "guide-radial",
        title: "Radial (Galbraith) plot",
        body: `<p>The radial plot, also called the Galbraith plot, shows the precision and the standardised effect
of each study, so that outliers and heterogeneity are easy to see.</p>

<h4>Axes</h4>
<p>For each study <em>i</em> with effect estimate yᵢ and standard error seᵢ:</p>
<pre>  x-axis:  xᵢ = 1/seᵢ   (precision)
  y-axis:  yᵢ/seᵢ        (standardised effect, or z-value)</pre>
<p>Larger, more precise studies plot further to the right; all studies should
cluster near a line through the origin if the fixed-effect model is appropriate.</p>

<h4>Regression line and ±2 band</h4>
<p>Under the fixed-effect model the expected standardised effect is:</p>
<pre>  E[yᵢ/seᵢ] = μ · (1/seᵢ)</pre>
<p>so the <strong>solid regression line</strong> through the origin has slope equal
to the fixed-effect estimate μ̂ (= Σwᵢyᵢ / Σwᵢ with wᵢ = 1/seᵢ²).</p>
<p>The <strong>dashed ±2 lines</strong> are:</p>
<pre>  y = μ̂ · x ± 2</pre>
<p>If all studies have the same true effect, about 95% of them lie within this band.</p>

<h4>Right-axis effect-size scale</h4>
<p>The secondary axis on the right converts y back to the original effect-size
scale. At the right edge of the plot (x = x<sub>max</sub>) the value y belongs to the
effect y / x<sub>max</sub>. Draw a line from the origin through a study to the right axis to read its effect.</p>

<h4>Outlier highlighting</h4>
<p>Studies outside the band are orange
(hollow in the B&amp;W style): candidates for sensitivity analysis. The title of the plot gives their
number.</p>

<h4>Interpretation</h4>
<ul>
  <li><strong>Points near the regression line</strong> — consistent with the
  fixed-effect model; little between-study heterogeneity.</li>
  <li><strong>Many points outside the band</strong> — heterogeneity: a
  random-effects model is more appropriate.</li>
  <li><strong>Orange points (outliers)</strong> — studies whose effects are
  inconsistent with the overall FE estimate; investigate for methodological
  differences.</li>
</ul>
<p>Unlike in a funnel plot, the points should scatter equally around the line everywhere: small studies (left) no
more than large ones (right), because each effect is divided by its own standard error.</p>

<h4>Note on the regression line</h4>
<p>The slope is always the <em>fixed-effect</em> estimate, because the plot shows what to expect without
heterogeneity. It is not the main result. The plot is not available with
Mantel-Haenszel, Peto or a <a href="#guide-glmm">GLMM</a>.</p>`,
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
analysis.</p>`,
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
  <li><strong>bubble size</strong> — the area is proportional to the total sample size N</li>
</ul>
<p>Two reference lines are drawn:</p>
<ul>
  <li>The <strong>dashed diagonal</strong> y = x marks the line of no treatment effect
  (equal event rates in both groups).</li>
  <li>The <strong>solid curve</strong> shows the pooled estimate:
  for OR the curve y = (OR·x)/(1 − x + OR·x); for RR the line y = RR·x;
  for RD the shift y = x + RD.</li>
</ul>
<p>Interpreting the plot:</p>
<ul>
  <li>Points above the diagonal indicate the treatment arm has a higher event rate
  than control, points below a lower one.</li>
  <li>If the studies follow another pattern than the solid curve, the effect of the treatment may
  depend on the risk in the control group.</li>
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
fixed-effect pooled estimate μ̂ and I². Plotting μ̂ against I² (or Q, or subset
size n) for all subsets shows how much the result depends on which studies are included.</p>
<p><strong>What to look for:</strong></p>
<ul>
  <li><strong>Two or more separate clouds, or a fan shape,</strong> mean that one or a few studies change the pooled estimate or
  the heterogeneity very much: candidates for sensitivity analysis.</li>
  <li><strong>A single compact cloud</strong> suggests that no single study dominates.</li>
  <li><strong>Outlier subsets</strong> at extreme μ̂ or I² values often contain
  or lack the same influential study. The leave-one-out table can show which.</li>
</ul>
<p><strong>Enumeration vs. sampling:</strong> With 15 studies or fewer all 2<sup>k</sup> − 1
subsets are used (at most 32 767). With 16 to 30 studies the app draws a random sample of
subsets (default 50 000), the same one each time.
More than 30 studies are not possible.</p>
<p><strong>With many studies</strong> the sample is a small part of all subsets: 50 000 are about 5% of them with 20 studies
and less than 0.01% with 30. The influence of a single study is still visible, but rare combinations can be missing.
<em>Max subsets</em> can be raised to 100 000.</p>
<p><strong>Note:</strong> The GOSH plot uses fixed-effect pooling within each
subset, whatever model you select, and I² = (Q − df) / Q. It needs at least 2 studies.</p>`,
        citations: [
          "Olkin, I., Dahabreh, I. J., & Trikalinos, T. A. (2012). GOSH — a graphical display of study heterogeneity. <em>Research Synthesis Methods, 3</em>(3), 214–223.",
        ],
      },

      {
        id: "guide-profile-lik-tau2",
        title: "Profile likelihood for τ²",
        body: `<p>The plot shows how well each value of τ² fits the data: the log-likelihood, with the pooled mean that
is best for that τ², μ̂(τ²) = Σwᵢyᵢ / Σwᵢ with wᵢ = 1/(vᵢ + τ²).</p>
<p><strong>ML profile:</strong><br>
<code>L<sub>ML</sub>(τ²) = −½ Σ[log(vᵢ+τ²) + wᵢ(yᵢ−μ̂)²]</code></p>
<p><strong>REML profile</strong> adds one term to account for estimating μ:<br>
<code>L<sub>REML</sub>(τ²) = L<sub>ML</sub>(τ²) − ½ log(Σwᵢ)</code></p>
<p>The curve is shifted so that its peak is at 0; τ̂² is a vertical line at
the peak. The confidence interval holds all values of τ² for which the
curve is above the threshold. For a 95% interval that is −3.84/2 = −1.92; for 90% and 99% it is −1.35 and −3.32.
The lower limit is 0 if the curve is still above the threshold at τ² = 0.</p>
<p><strong>Difference from the Q-profile CI:</strong> The τ² CI in the summary
table uses the Q-profile method, which is based on the Q statistic (Viechtbauer, 2007).
With few studies the two can differ clearly. Neither is always better.</p>
<p>Only available when the τ² estimator is ML or REML. The other estimators are not
based on a likelihood.</p>`,
        citations: [
          "Hardy, R. J., & Thompson, S. G. (1996). A likelihood approach to meta-analysis with random effects. <em>Statistics in Medicine, 15</em>(6), 619–629.",
          "Viechtbauer, W. (2007). Confidence intervals for the amount of heterogeneity in meta-analysis. <em>Statistics in Medicine, 26</em>(1), 37–52.",
        ],
      },

      {
        id: "guide-funnel-plot",
        title: "Funnel plot: standard and contour-enhanced",
        body: `<p><a href="#guide-funnel">Funnel plot</a> explains how to read the plot. This topic is about its two modes.</p>
<ul>
  <li><strong>Standard:</strong> a funnel around the pooled estimate, in which about 95% of the studies should lie without
  bias and heterogeneity.</li>
  <li><strong>Contour-enhanced:</strong> shaded regions around no effect, for p-values above .10, .05 to .10,
  .01 to .05 and below .01. If studies seem to be missing where results are not significant, publication bias is a likely reason.
  If they are missing where results are significant, another reason is more likely.</li>
</ul>`,
        citations: [
          "Sterne, J. A. C., & Egger, M. (2001). Funnel plots for detecting bias in meta-analysis: Guidelines on choice of axis. <em>Journal of Clinical Epidemiology, 54</em>(10), 1046–1055.",
          "Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., & Rushton, L. (2008). Contour-enhanced meta-analysis funnel plots help distinguish publication bias from other causes of asymmetry. <em>Journal of Clinical Epidemiology, 61</em>(10), 991–996.",
        ],
      },

      {
        id: "guide-orchard",
        title: "Orchard plot",
        body: `<p>Shows all study estimates as points in one row, together with the pooled result. With many studies it
takes less space than a forest plot and shows the spread of the effects better.</p>
<p>The diamond and the dark band show the pooled estimate and its confidence
interval, the pale band the prediction interval. Points are larger for a smaller SE. Their height within
the row has no meaning: it only keeps them apart.</p>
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
        body: `<p>Studies sorted by effect size, with their confidence intervals
as horizontal lines. The order makes it easy to find extreme studies
and to see how much the effects differ. To check whether they are normally distributed, use the
<a href="#guide-qqplot">Q-Q plot</a>.</p>
<p>The solid vertical line is the pooled estimate; a dashed line marks no effect, if there is
such a value and it is near the studies. Colours show the groups, if there are any (line styles
and markers in the B&amp;W style).</p>`,
        citations: [
          "Anzures-Cabrera, J., & Higgins, J. P. T. (2010). Graphical displays for meta-analysis: An overview with suggestions for practice. <em>Research Synthesis Methods, 1</em>(1), 66–80.",
        ],
      },

      {
        id: "guide-cumulative",
        title: "Cumulative meta-analysis",
        body: `<p>Re-runs the meta-analysis after each successive study is added (in a
specified order). Useful for seeing how the pooled estimate and its
precision developed, and whether the last studies still changed the result. For
development over time, put the studies in the table in order of their date.</p>
<p><em>Sort by</em> has five orders: input order (as in the table), most or least precise first,
and effect ascending or descending.</p>
<p>At the right of each step the forest plot prints the estimate and its CI, at the chosen confidence level.
For ratios (OR, RR, HR) it has a log axis, as the other plots.</p>
<p>With a <a href="#guide-glmm">GLMM</a>, each step is a GLMM of its own. The first step is that study's
own estimate, or empty if the study says nothing about the effect.</p>
<p>A <strong>cumulative funnel plot</strong> is also generated, with a
slider to choose the step.</p>`,
        citations: [
          "Lau, J., Schmid, C. H., & Chalmers, T. C. (1995). Cumulative meta-analysis of clinical trials builds evidence for exemplary medical care. <em>Journal of Clinical Epidemiology, 48</em>(1), 45–57.",
        ],
      },

      {
        id: "guide-rob",
        title: "Risk-of-bias plots",
        body: `<p>Two plots of the risk-of-bias ratings that you enter in
the grid that the <em>RoB</em> button opens. The button appears once there is a domain; add domains under
<em>Variables</em>.</p>
<ul>
  <li><strong>Traffic light plot:</strong> A study × domain grid showing each
  study's rating for each domain as a coloured symbol with a sign:
  + Low, − Some concerns, × High, ? No information; a dash where nothing was entered. Useful for identifying patterns: e.g. all studies
  have high RoB for a specific domain. A page shows up to 30 studies, in the order of the table, with the domain names
  and the legend on each; the buttons below the plot turn the pages. <em>Studies per page</em> changes the number. Both reports include all
  pages; an exported image file holds the page that is shown, so choose <em>All</em> there for one image of all studies.</li>
  <li><strong>Summary bar chart:</strong> Stacked horizontal bars per domain
  showing the percentage of studies at each rating level. It shows
  where the evidence is weakest.</li>
</ul>
<p>The ratings and colours are those of Cochrane's RoB 2 tool. You choose the domains yourself.</p>`,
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
        body: `<p>The Bayesian meta-analysis uses the same <strong>random-effects
model</strong>, with a prior distribution for the two unknown values:</p>
<ul>
  <li>Within-study: y<sub>i</sub> | θ<sub>i</sub> ~ N(θ<sub>i</sub>, v<sub>i</sub>)</li>
  <li>Between-study: θ<sub>i</sub> | μ, τ ~ N(μ, τ²)</li>
  <li>Prior on μ: a normal distribution, N(μ₀, σ<sub>μ</sub>²)</li>
  <li>Prior on τ: HalfNormal(σ<sub>τ</sub>), a normal distribution cut off at 0, as τ cannot be negative</li>
</ul>
<p><strong>Computation:</strong> For a given τ, the posterior of μ is a normal distribution with
a known mean and variance. Only τ needs numerical integration: each value of τ gets a weight proportional to its likelihood
times its prior. The app first finds the range of τ that
matters for these data, however small or large, and then uses Simpson's rule on 401 points in it.
Results agree with the R package <code>bayesmeta</code>.</p>
<p>There is no simulation (MCMC), so the results are the same every time.</p>
<p><strong>Priors</strong>, under <em>Bayesian priors</em> in the settings. Choose a preset or your own values:</p>
<ul>
  <li><em>μ₀</em> — prior mean for the overall effect (default 0)</li>
  <li><em>σ<sub>μ</sub></em> — prior SD for the overall effect (default 1).
    With smaller values the result is pulled more toward μ₀.</li>
  <li><em>σ<sub>τ</sub></em> — scale of the HalfNormal prior on τ (default 0.5). For log odds ratios
    with few studies, 0.5 or 1 is recommended (Friede et al., 2017). Röver et al. (2021) explain how to choose it for other effects.</li>
</ul>
<p>The presets are Default (0, 1, 0.5), Weakly informative (0, 2, 1) and Sceptical (0, 0.5, 0.25), for μ₀, σ<sub>μ</sub> and
σ<sub>τ</sub>. They suit log ratios and standardised mean differences. For effects in larger units, such as a mean difference in
mm Hg, choose larger values. Both SDs must be 0.01 or more.</p>
<p><strong>Bayes Factor BF<sub>10</sub>:</strong> The Bayes Factor quantifies
evidence for H<sub>1</sub> (μ ≠ 0) relative to H<sub>0</sub> (μ = 0). It is the ratio of the
marginal likelihoods: the probability of the data averaged over each model's prior:</p>
<p style="text-align:center">BF<sub>10</sub> = p(y | H<sub>1</sub>) / p(y | H<sub>0</sub>)</p>
<p>The prior on τ is the same in both models. This equals the Savage-Dickey density ratio, the prior
density of μ at 0 divided by its posterior density at 0, but stays accurate for very strong evidence.</p>
<p>The labels are based on the scale of Jeffreys (1961). “Anecdotal” and “moderate” are newer names for his
“not worth more than a bare mention” and “substantial” (Lee &amp; Wagenmakers, 2013):</p>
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
The natural logarithm of BF<sub>10</sub> is also reported.</p>
<p>Note: BF<sub>10</sub> depends on the prior. A wider prior on μ
(larger σ<sub>μ</sub>) mostly lowers it, because H<sub>1</sub> then also predicts large effects that
did not occur. Always report the priors together with BF<sub>10</sub>.</p>
<p><strong>Outputs:</strong></p>
<ul>
  <li>Posterior mean, posterior SD, and credible interval for μ (overall effect), at the level set under CI width</li>
  <li>Posterior mean, posterior SD, and credible interval for τ (heterogeneity SD)</li>
  <li>BF<sub>10</sub>, log(BF<sub>10</sub>), and its label; also BF<sub>01</sub> when BF<sub>10</sub> &lt; 1 (evidence for H<sub>0</sub>)</li>
  <li>Plots of the marginal posterior densities for μ and τ</li>
</ul>
<p><strong>Very wide priors</strong> (for example 100 for both SDs) give a posterior mean of μ close to the
ordinary random-effects estimate, if there are more than a few studies. The Bayes factor then has no useful meaning: it
depends on the prior and favours H<sub>0</sub> more and more.</p>
<p>The analysis needs at least 2 studies and is not available with Mantel-Haenszel, Peto or a <a href="#guide-glmm">GLMM</a>.</p>
<p><strong>Prior sensitivity:</strong> Bayesian conclusions can depend on prior
choices, especially with few studies or high heterogeneity. Recommended
practice is to re-run the analysis with at least two prior specifications
(e.g., the default σ<sub>τ</sub> = 0.5 and a more diffuse σ<sub>τ</sub> = 1 or
2) and check whether the posterior mean and CrI change substantially. If
results are robust across plausible priors, conclusions are more credible.
Turner et al. (2012) provide empirically derived prior distributions for τ
in medical research settings that can inform σ<sub>τ</sub> choice.</p>
<p><strong>Interpretation:</strong> Credible intervals (CrI) have a direct
probability interpretation — given the data and the prior, μ lies in a 95% interval with
a probability of 95%. This differs from
the frequentist confidence interval, which is a statement about the procedure
rather than about this interval.</p>`,
        citations: [
          "Friede, T., Röver, C., Wandel, S., & Neuenschwander, B. (2017). Meta-analysis of few small studies in orphan diseases. <em>Research Synthesis Methods, 8</em>(1), 79–91.",
          "Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013). <em>Bayesian data analysis</em> (3rd ed.). CRC Press.",
          "Higgins, J. P. T., & Whitehead, A. (1996). Borrowing strength from external trials in a meta-analysis. <em>Statistics in Medicine, 15</em>(24), 2733–2749.",
          "Jeffreys, H. (1961). <em>Theory of probability</em> (3rd ed.). Oxford University Press.",
          "Lee, M. D., & Wagenmakers, E.-J. (2013). <em>Bayesian cognitive modeling: A practical course</em>. Cambridge University Press.",
          "Röver, C., Bender, R., Dias, S., Schmid, C. H., Schmidli, H., Sturtz, S., Weber, S., & Friede, T. (2021). On weakly informative prior distributions for the heterogeneity parameter in Bayesian random-effects meta-analysis. <em>Research Synthesis Methods, 12</em>(4), 448–474.",
          "Turner, R. M., Davey, J., Clarke, M. J., Thompson, S. G., & Higgins, J. P. T. (2012). Predicting the extent of heterogeneity in meta-analysis, using empirical data from the Cochrane Database of Systematic Reviews. <em>International Journal of Epidemiology, 41</em>(3), 818–827.",
          "Wagenmakers, E.-J., Lodewyckx, T., Kuriyal, H., & Grasman, R. (2010). Bayesian hypothesis testing for psychologists: A tutorial on the Savage-Dickey method. <em>Cognitive Psychology, 60</em>(3), 158–189.",
        ],
      },

      {
        id: "guide-prior-sensitivity",
        title: "Prior Sensitivity Analysis",
        body: `<p>Others may choose another prior than you. This analysis repeats the model with several priors, and so shows whether the
conclusion depends on the choice.</p>
<p><strong>Grid:</strong> 3 × 3 combinations of the two prior SDs:</p>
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
  <li><strong>Prior-sensitive</strong> — the results change clearly with the prior: there are too few data to
      outweigh it. Report the
      sensitivity table together with the main Bayesian result.</li>
</ul>
<p>BF<sub>10</sub> always depends more on the prior than the posterior mean does.</p>
<p>The table is made automatically with the main Bayesian analysis, below its results, and is also
in the reports.</p>`,
        citations: [
          "Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013). <em>Bayesian data analysis</em> (3rd ed.). CRC Press.",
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
        id: "guide-files",
        title: "CSV files, sessions and saved work",
        body: `<p>There are two kinds of file:</p>
<ul>
  <li><strong>CSV</strong> — only the data in the table, to exchange with a spreadsheet or another program.</li>
  <li><strong>Session</strong> (JSON) — everything: data, settings, moderators and risk-of-bias ratings, in all
  modes. Load it to go on where you stopped, or to give an analysis to someone else.</li>
</ul>
<p><strong>Import CSV:</strong> the first row must hold the column names. In Network mode, a file has one row per study arm or one per comparison
(see <a href="#guide-network">Network Meta-Analysis</a>). In Standard mode the app chooses the effect type that
fits these names (e.g. m1, sd1, n1, m2, sd2, n2 for MD). Columns named Study, Group and Cluster
are recognised, and every other column with a name becomes a moderator. Before anything changes, a preview shows how the columns were
matched. There you can choose another effect type. Columns for a median, SE or CI are the exception: see
<a href="#guide-summaries">Means and SDs from a median, SE or CI</a>.</p>
<p>Importing a file or loading a session replaces the data and removes the old results. It can be undone. Click
<em>Run</em> afterwards.</p>
<p><strong>Saved work:</strong> the app also keeps your work in this browser and restores it when you open the page again. If
you clear the data of the browser it is gone, so save a session of work that matters. Nothing is sent to a
server.</p>`,
        citations: [],
      },

      {
        id: "guide-summaries",
        title: "Means and SDs from a median, SE or CI",
        body: `<p>Some studies do not report a mean or SD, but an SE, a confidence interval (CI), or a median with quartiles
(or only the width of the interquartile range, IQR) or with the minimum and maximum. For the effect types that need means or SDs (MD, SMD, SMDH, ROM, CVR, VR, MD paired,
SMD paired, SMCC, SMD1, MN and MNLN) the app can calculate them from these values. Multivariate and Network mode have no such entry.</p>

<h4>Entry</h4>
<p>Open the window with the <strong>±</strong> button of a row. It holds, for each group (for paired designs: pre and post):
n, Mean, SD, SE, the limits and level of a CI (90, 95 or 99%), Minimum, q1, Median, q3, Width of the IQR and Maximum. <em>Assume</em> says whether the
data are taken to be normal (default) or log-normal. Below each group the window shows the result and where it comes from, or why
there is none. <em>Apply</em> keeps the values with the row, <em>Remove summary</em> takes them away (both can be undone), and <em>Cancel</em> leaves the
row as it was. A calculated mean or SD appears in its cell in italics, with a dotted line, and cannot be typed over. Click it, or
press Enter on it, to open the window.</p>
<p>What you type is never replaced. The SD is the typed one, else it comes from the SE, else from the CI, else from the median,
quartiles or range. The mean is the typed one, else the middle of the CI, else it is estimated from the median, quartiles or range.
So a study with a mean and quartiles gets only an SD. The width of the IQR takes the place of quartiles for a study that does not report
q1 and q3 (see below).</p>

<h4>From an SE or a CI (exact)</h4>
<p><code>SD = SE·√n</code><br>
<code>mean = (lower + upper) / 2</code><br>
<code>SD = √n·(upper − lower) / 2t</code></p>
<p>Here t is the quantile of the t distribution with n − 1 degrees of freedom at the level of the CI (for 95%, the 0.975
quantile). A blank level is 95%. n must be at least 2. The SE or CI must be that of
one group's mean, on the scale of the data: not of a difference between groups, and in a paired design not of the change. If a CI was made with 1.96
in place of t, the SD comes out too low in a small group (13% at n = 10).
A typed mean that is more than 10% of the CI's width from its middle gives a warning.</p>

<h4>From a median, quartiles or range (estimates)</h4>
<p>n must be at least 5. Enter q1 and q3, the minimum and maximum, or all four. An estimate of the mean also needs the median. The
mean is that of Luo et al. (2018):</p>
<p>Median, minimum and maximum:<br>
<code>w = 4 / (4 + n<sup>0.75</sup>)</code><br>
<code>mean = w(min + max)/2 + (1 − w)·med</code></p>
<p>Median, q1 and q3:<br>
<code>w = 0.7 + 0.39/n</code><br>
<code>mean = w(q1 + q3)/2 + (1 − w)·med</code></p>
<p>All five values:<br>
<code>w<sub>1</sub> = 2.2 / (2.2 + n<sup>0.75</sup>)</code><br>
<code>w<sub>2</sub> = 0.7 − 0.72/n<sup>0.55</sup></code><br>
<code>mean = w<sub>1</sub>(min + max)/2 + w<sub>2</sub>(q1 + q3)/2 + (1 − w<sub>1</sub> − w<sub>2</sub>)·med</code></p>
<p>The SD is that of Wan et al. (2014) for the range or the quartiles, and of Shi, Luo et al. (2020) for all five values.
Φ⁻¹ is the quantile function of the standard normal distribution.</p>
<p><code>ξ = 2Φ⁻¹((n − 0.375) / (n + 0.25))</code><br>
<code>η = 2Φ⁻¹((0.75n − 0.125) / (n + 0.25))</code></p>
<p>Minimum and maximum: <code>SD = (max − min) / ξ</code><br>
q1 and q3: <code>SD = (q3 − q1) / η</code><br>
All five values: <code>w = 1 / (1 + 0.07n<sup>0.6</sup>)</code>, <code>SD = w(max − min)/ξ + (1 − w)(q3 − q1)/η</code></p>
<p>For example, with n = 50, q1 = 10, median 14 and q3 = 20 the mean is 14.71 and the SD 7.63.</p>

<h4>Only the width of the IQR</h4>
<p>Some studies give the IQR as one number, as in "median 12 (IQR 5)", without q1 and q3. Enter it as <em>Width of the IQR</em>: it is
q3 − q1. If a study reports q1 and q3 (an IQR written as two numbers), enter those instead. They show where the median lies between
them, so the mean does not have to assume symmetry, there is a test for skewness, and log-normal data can be assumed. With q1
and q3 the width is not needed; if it is there too, it must be q3 − q1, and changes nothing.</p>
<p>The SD is that of Wan et al. (2014), which uses only q3 − q1, and with the minimum and maximum too that for all five values, which
uses only the two widths:</p>
<p>Width of the IQR: <code>SD = width / η</code><br>
With minimum and maximum: <code>SD = w(max − min)/ξ + (1 − w)·width/η</code></p>
<p>The mean:</p>
<ul>
  <li><strong>Median and width:</strong> the median is taken as the mean. The formula of Luo et al. for q1, median and q3 gives exactly
  this if q1 and q3 are equally far from the median, so <strong>symmetric data are assumed</strong>. Skewness cannot be tested, and the
  estimate comes with a warning.</li>
  <li><strong>Minimum, median, maximum and width:</strong> the mean and the test for skewness are those for the minimum, median and
  maximum.</li>
  <li><strong>Without a median</strong> there is an SD but no mean.</li>
</ul>
<p>For example, with n = 40, median 12 and an IQR 5 wide, the mean is 12 and the SD 3.84.</p>

<h4>Log-normal data</h4>
<p>For values that are all above 0, with a long tail to the right, choose log-normal. The logarithms of the values are used to
estimate the mean and SD of the logarithms, which are then transformed back to the mean and SD of the data (Shi, Tong et al.
2020), with corrections for small samples. All values must be above 0, and the median is needed. The width of the IQR cannot be used:
the logarithms need q1 and q3 themselves. With the minimum, median and maximum as well, you can leave the width out.</p>

<h4>The test for skewness</h4>
<p>The formulas above assume normal data (or, with log-normal, normal logarithms). With a median, n of at least 5, and quartiles
or a range, the app tests this assumption for skewness (Shi et al. 2023), at the 5% level:</p>
<p>Minimum and maximum: <code>T<sub>r</sub> = |min + max − 2·med| / (max − min)</code>, critical value
<code>c<sub>r</sub> = 1/ln(n + 9) + 2.5/(n + 1)</code><br>
q1 and q3: <code>T<sub>q</sub> = |q1 + q3 − 2·med| / (q3 − q1)</code>, critical value
<code>c<sub>q</sub> = 2.65/√n − 6/n²</code><br>
All five values: the value is the larger of <code>(2.65·ln(0.6n)/√n)·T<sub>r</sub></code> and T<sub>q</sub>, with critical value
<code>c<sub>5</sub> = 3/√n − 40/n³</code></p>
<p><strong>Significant</strong> means that the test value is at least the critical value: the values are more lopsided than
normal data would usually give. Then nothing is estimated from these values, also not an SD beside a reported mean. If a mean
or SD had to come from them, the study is left out, with the reason in the messages below the table. You can assume log-normal data if that is plausible (they have their own test),
or tick <em>Estimate also if the test is significant</em>. The result can then be far off.</p>
<p>One SD is an exception: that of the post-test in <a href="#guide-smd-paired">SMD paired</a>, which changes no result. It is
estimated also if the test is significant, so the study is not left out for it, and the window says that the SD changes no result.
Nor is the study left out if the values give no such SD (only a median, n below 5, no spread): the cell then stays empty.
If the post-test mean has to come from the same values, all this stops both, as for any other group.</p>
<p>A test that is <strong>not</strong> significant does <em>not</em> show that the assumed distribution is right. In a small group
it often misses clear skewness. Without a median there is no test, and the window and the table in the results say so. If q1 equals q3
there is none either, and an estimate comes with a warning. With only the width of the IQR and no minimum and maximum there is no test, and
an estimate comes with a warning.</p>

<h4>How good are the estimates?</h4>
<p>They are least reliable when the data are not what is assumed. In a simulation of log-normal data (σ = 0.6 for the logarithms,
n = 30, quartiles and median only), assuming normal data gave a mean that was on average 11% too low and an SD 21% too low, and
the test noticed this in only 10% of the datasets. With the log-normal choice the mean was right on average and the SD 7% too
low (in half of the datasets more than 11% too low).</p>

<h4>Precision of the effect</h4>
<p>The variance of an effect is calculated as usual, as if the mean and SD had been reported. It does not include the uncertainty
of the estimates, so it is usually too small. In simulations of normal data, the real variance of an estimated mean was about the
same as the usual s²/n at n = 10. At n = 100 it was about 1.1 times as large with quartiles or all five values, and 1.4 times with
minimum, median and maximum but no quartiles. It was largest with only the median and the width of the IQR: 1.2 times at n = 10 and
1.5 times at n = 100. Values calculated from an SE or CI have no such extra uncertainty.</p>
<p><strong>For VR and CVR the error is much larger,</strong> because they compare the SDs themselves. In the same kind of simulation, with
both SDs estimated from quartiles or the width of the IQR, the real variance was almost 3 times the one that is used, and a 95% CI of such a study contained the
true value in only 75 to 80% of the cases, whatever the n. With only minimum, median and maximum the error grows with n: 3 times at
n = 100 and 5 times at n = 300 (a 95% CI then contains the true value in about 60% of the cases). With all five values, or minimum, maximum and the width of the
IQR, it was about 1.6 times at n = 100 and 1.9 times at n = 300. For these two types, rely on the result without the estimated studies.</p>

<h4>What stops a result</h4>
<p>Mistakes in what is entered leave the study out, also if its mean and SD are both typed: values in the wrong order
(minimum ≤ q1 ≤ median ≤ q3 ≤ maximum), only one of minimum and maximum, of q1 and q3 or of the two CI limits, a width of the IQR
that is below 0, above maximum − minimum or not q3 − q1, an SE of 0 or
less, a lower limit that is not below the upper one, or a mean outside the CI or the range. There is also no result if a mean or
SD is needed and the n is too small, only the median is given, or the SD would be 0.</p>

<h4>In the results and reports</h4>
<ul>
  <li>A note names the studies with estimated values, says that their variances are usually too small, and names those calculated
  from an SE or CI. It also says for which groups the median is taken as the mean, which assumes symmetric data.</li>
  <li>With estimated values, a line gives the random-effects result without those studies, with the same settings. With clusters it
  is not cluster-robust.</li>
  <li>A table lists what each of these studies reports, the n, mean and SD that are used, and how they were found. It stands with
  the table of the studies.</li>
</ul>
<p>Both reports name each study that is left out, with the reason, in the note of the study table.</p>
<p>The <a href="#guide-forest">forest plot</a>, also in the reports and in exported files, has a dagger (†) after the name of each study
with an estimated value that the effect type uses (a median taken as the mean is one), and a line below the plot that explains it. Studies added by trim-and-fill and values
calculated from an SE or CI get no mark. The other plots do not mark these studies.</p>

<h4>Sessions and CSV files</h4>
<p>Sessions and the saved work keep what you entered. A CSV file has a column for each value: <code>min</code>, <code>q1</code>,
<code>med</code>, <code>q3</code>, <code>iqr</code> (the width of the IQR), <code>max</code>, <code>se</code>, <code>cilo</code>, <code>cihi</code>, <code>cilevel</code>
(blank = 95) and <code>dist</code> (blank or <code>normal</code>, <code>lognormal</code>, <code>normal anyway</code>,
<code>lognormal anyway</code>). For two groups the names end in <code>_1</code> and <code>_2</code>, for paired designs in
<code>_pre</code> and <code>_post</code>: <code>q1_1</code>, <code>med_pre</code>. With one group there is no ending. Export writes
only the columns that hold something, and leaves calculated means and SDs blank, so that no estimate passes as a reported value.
On import such a column is read as a summary only if at least one row lacks a mean or SD that the effect type asks for. Otherwise it
becomes a moderator.</p>`,
        citations: [
          "Luo, D., Wan, X., Liu, J., & Tong, T. (2018). Optimally estimating the sample mean from the sample size, median, mid-range, and/or mid-quartile range. <em>Statistical Methods in Medical Research, 27</em>(6), 1785–1805.",
          "Shi, J., Luo, D., Wan, X., Liu, Y., Liu, J., Bian, Z., & Tong, T. (2023). Detecting the skewness of data from the five-number summary and its application in meta-analysis. <em>Statistical Methods in Medical Research, 32</em>(7), 1338–1360.",
          "Shi, J., Luo, D., Weng, H., Zeng, X.-T., Lin, L., Chu, H., & Tong, T. (2020). Optimally estimating the sample standard deviation from the five-number summary. <em>Research Synthesis Methods, 11</em>(5), 641–654.",
          "Shi, J., Tong, T., Wang, Y., & Genton, M. G. (2020). Estimating the mean and variance from the five-number summary of a log-normal distribution. <em>Statistics and Its Interface, 13</em>(4), 519–531.",
          "Wan, X., Wang, W., Liu, J., & Tong, T. (2014). Estimating the sample mean and standard deviation from the sample size, median, range and/or interquartile range. <em>BMC Medical Research Methodology, 14</em>, 135.",
        ],
      },

      {
        id: "guide-keyboard-shortcuts",
        title: "Keyboard shortcuts",
        body: `<p>On a Mac, use Cmd instead of Ctrl.</p>
<table border="1" style="border-collapse:collapse">
  <thead><tr><th style="padding:4px 10px">Shortcut</th><th style="padding:4px 10px">Action</th></tr></thead>
  <tbody>
    <tr><td style="padding:3px 8px"><kbd>Ctrl+Enter</kbd> / <kbd>Cmd+Enter</kbd></td><td style="padding:3px 8px">Run analysis and switch to Results tab</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Ctrl+Shift+C</kbd> / <kbd>Cmd+Shift+C</kbd></td><td style="padding:3px 8px">Clear the table that is shown (can be undone)</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Alt+↑</kbd> / <kbd>Alt+↓</kbd></td><td style="padding:3px 8px">Move the focused row up or down (keyboard alternative to drag-reorder)</td></tr>
    <tr><td style="padding:3px 8px"><kbd>←</kbd> / <kbd>→</kbd></td><td style="padding:3px 8px">Navigate forest plot pages (when the Results tab is active and the focus is not in a field or on a point of a plot)</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Tab</kbd></td><td style="padding:3px 8px">Each plot with points is one stop: the focus goes to the point that was visited last, at first the first one. A plot that is wider than its place has a stop before that, the box that scrolls it: there ← and → scroll the plot</td></tr>
    <tr><td style="padding:3px 8px"><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>Home</kbd>, <kbd>End</kbd></td><td style="padding:3px 8px">On a point of a plot: → and ↓ go to the next point, ← and ↑ to the one before, Home and End to the first and last. The tooltip goes with the focus</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Enter</kbd></td><td style="padding:3px 8px">On a calculated mean or SD: open the window for a median, SE or CI. In a field of that window: apply</td></tr>
    <tr><td style="padding:3px 8px"><kbd>Escape</kbd></td><td style="padding:3px 8px">Close what is on top: the help, the window for a median, SE or CI, a settings panel or the import preview</td></tr>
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
        body: `<p>Three ways to pool Cronbach's α (internal-consistency reliability): as it is, or after one of two transformations that make its variance less dependent on α. All require three inputs per study: <strong>α</strong> (observed reliability), <strong>k</strong> (number of scale items), and <strong>n</strong> (sample size).</p>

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
  <li><strong>ARAW</strong> — simplest. The variance depends strongly on α itself, so studies with a high α get too much weight, above all with small n.</li>
  <li><strong>ABT</strong> — Bonett's (2002) log transform. Its variance does not depend on α, which is why it is generally preferred over ARAW. The pooled estimate is back-transformed to the α scale for display.</li>
  <li><strong>AHW</strong> — Hakstian &amp; Whalen's (1976) cube-root transform. Similar properties to ABT. The pooled estimate is back-transformed to the α scale for display.</li>
</ul>
<p>With ABT and AHW, a confidence limit that comes out below α = 0 is shown as 0, and with AHW one above 1 as 1, as in metafor
(<code>transf.iabt</code>, <code>transf.iahw</code>). For α = 0.05 with 3 items and 12 people, ABT gives 0.050 [0.000, 0.675]. ARAW has no
transformation, so its limits are shown as they are.</p>

<p>All three are the same as in metafor's <code>escalc()</code>, but the app leaves out a study with an α of 0 or below, which metafor accepts.
Such an α means that the items do not measure the same thing, or that some of them were not reversed before scoring.</p>`,
        citations: [
          "Feldt, L. S. (1965). The approximate sampling distribution of Kuder-Richardson reliability coefficient twenty. <em>Psychometrika, 30</em>(3), 357–370.",
          "Bonett, D. G. (2002). Sample size requirements for testing and estimating coefficient alpha. <em>Journal of Educational and Behavioral Statistics, 27</em>(4), 335–340.",
          "Hakstian, A. R., & Whalen, T. E. (1976). A k-sample significance test for independent alpha coefficients. <em>Psychometrika, 41</em>(2), 219–231.",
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
covariance. The covariance between studies is estimated from the data. The correlation within studies is not: you
set it, as ρ.</p>

<p><strong>Input layout:</strong> Switch to <em>Multivariate</em> mode with the buttons
<em>Standard</em>, <em>Multivariate</em> and <em>Network</em> at the top of the input panel. The settings are then:</p>
<ul>
  <li><strong>Ψ</strong> — between-study covariance structure (CS / Diag / UN)</li>
  <li><strong>τ²</strong> — estimation method (REML / ML)</li>
  <li><strong>CI</strong> — Normal (z) or t-distribution</li>
  <li><strong>Variables ▾</strong> — add moderator columns to the data table</li>
  <li><strong>Settings ▾</strong> — slopes, within-study ρ, and CI width (shared with Standard mode)</li>
</ul>
<p>At least 2 outcomes and 3 studies are needed.</p>

<p><strong>When to use:</strong> A study contributes two or more outcome types
(e.g. pain and function, anxiety and depression, two laboratory endpoints) and the
within-study covariance between those outcomes can be estimated from the reported
data or assumed from the literature.</p>

<p><strong>Model:</strong> Stack all observations from all studies into a single vector
<em>y</em> (length ≤ k·P, where k = studies, P = outcomes). The marginal covariance is</p>
<pre>  Ω = V + Z Ψ Zʹ</pre>
<p>where <strong>V</strong> is a known block-diagonal sampling covariance matrix (one
block per study), <strong>Z</strong> is the study indicator matrix, and <strong>Ψ</strong> is
the unknown P×P between-study covariance matrix, which is estimated from the data.</p>

<p><strong>Estimation:</strong> REML (default) or ML. REML is preferred
because it allows for the uncertainty in the pooled effects when estimating Ψ; ML is
needed to compare models with different moderators.</p>

<p><strong>Ψ structures:</strong></p>
<ul>
  <li><strong>CS (Compound Symmetric):</strong> Ψ = τ²[(1−ρ)I + ρ11ʹ]. All outcomes share
    a common variance τ² and a common between-study correlation ρ. Two parameters. ρ is at least
    −1/(P − 1), because Ψ is not a covariance matrix below that; metafor allows lower values, so results
    can differ when the estimate is at this limit. The
    simplest structure that allows for correlation, and the best choice with few studies.</li>
  <li><strong>Diagonal (Diag):</strong> Ψ = diag(τ²₁, …, τ²ₚ). Separate variances per
    outcome but zero between-study correlation. P parameters. For outcomes whose
    true effects are not related.</li>
  <li><strong>Unstructured (UN):</strong> a variance for each outcome and a correlation for each pair, P(P+1)/2
    parameters. The most flexible structure, but it needs many studies. With few, a correlation is often estimated as
    −1 or +1.</li>
</ul>

<p><strong>Within-study covariance:</strong> The covariance of the sampling errors of outcomes j and k in a study is
calculated as</p>
<pre>  V<sub>jk</sub> = ρ · √(v<sub>j</sub> · v<sub>k</sub>)</pre>
<p>where v<sub>j</sub> and v<sub>k</sub> are the sampling variances and ρ is the within-study correlation that you set, the same for all
studies and pairs of outcomes (default 0.5). Take it from the
literature if you can, and try other values. This is the same as metafor's <code>vcalc()</code> with one
<code>rho</code>.</p>

<p><strong>Fixed effects (β):</strong> The pooled effect for each outcome is estimated by
generalised least squares: β̂ = (XʹΩ⁻¹X)⁻¹ XʹΩ⁻¹y, with standard errors from the
diagonal of (XʹΩ⁻¹X)⁻¹.</p>

<p><strong>Meta-regression:</strong> Numeric moderators can be added with either
common slopes (one β per moderator, shared across all outcomes) or separate slopes
(one β per moderator per outcome). In <code>rma.mv()</code> of metafor, common slopes correspond to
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

<p><strong>CI method:</strong> how
confidence intervals and p-values are calculated for the pooled effects.</p>
<ul>
  <li><strong>Normal (z):</strong> uses the normal distribution (z = 1.96 for
    95%). For many studies. Same as
    <code>rma.mv(test = "z")</code> in metafor.</li>
  <li><strong>t-distribution:</strong> Uses a t-critical value with df = n − q (n = total
    observations, q = number of fixed-effect parameters) for both CIs and individual
    coefficient p-values. The omnibus Q<sub>M</sub> Wald statistic is divided by its
    degrees of freedom m and referred to an F(m, df) distribution. Wider intervals
    than with z; better when the number of studies is small. Same as
    <code>rma.mv(test = "t")</code> in metafor.</li>
</ul>

<p><strong>Too many parameters:</strong> the app warns if there are fewer than 3 studies per parameter of Ψ. Use a simpler
structure then.</p>`,
        citations: [
          "Berkey, C. S., Hoaglin, D. C., Antczak-Bouckoms, A., Mosteller, F., & Colditz, G. A. (1998). Meta-analysis of multiple outcomes by regression with random effects. <em>Statistics in Medicine, 17</em>(22), 2537–2550.",
          "Jackson, D., Riley, R., & White, I. R. (2011). Multivariate meta-analysis: Potential and promise. <em>Statistics in Medicine, 30</em>(20), 2481–2498.",
          "Riley, R. D., Abrams, K. R., Sutton, A. J., Lambert, P. C., & Thompson, J. R. (2007). Bivariate random-effects meta-analysis and the estimation of between-study correlation. <em>BMC Medical Research Methodology, 7</em>, 3.",
          "Viechtbauer, W. (2010). Conducting meta-analyses in R with the metafor package. <em>Journal of Statistical Software, 36</em>(3), 1–48.",
        ],
      },

    ],
  },

  // ------------------------------------------------------------------ //
  {
    id: "network-ma",
    heading: "Network Meta-Analysis",
    topics: [

      {
        id: "guide-network",
        title: "Network Meta-Analysis",
        body: `<p>A network meta-analysis compares three or more treatments in one model (Rücker, 2012). It uses the direct
comparisons within studies and the indirect ones: if some studies compare A with C and others compare B with C, they also
say something about A and B.</p>

<p><strong>When it fits:</strong> several treatments for the same problem, studied with the same outcome, and studies that
connect all of them to one another. It is meant for randomized studies, and it rests on an assumption that the numbers
cannot check: read <a href="#guide-network-assumptions">transitivity</a> first.</p>

<p><strong>An indirect comparison</strong> (with the mean difference): studies of A against C give −1.0 with SE 0.2, and
studies of B against C give −0.6 with SE 0.2. Then A against B is −1.0 − (−0.6) = −0.4, with SE √(0.2² + 0.2²) = 0.283. An
indirect comparison is less precise than a direct one from studies of the same size.</p>

<p><strong>Input layout:</strong> Switch to <em>Network</em> mode with the buttons at the top of the input panel. The
table has one row for each arm of a study: the study, the treatment, and the numbers of that arm. The columns follow the
measure: events and n (OR, RR, RD), mean, SD and n (MD, SMD), or events and person-time (rate ratio).</p>

<ul>
  <li>Write the name of a study the same way in all its rows, and the name of a treatment the same way in all studies.
  Spaces at the ends of a name are ignored; names that differ only in capitals or spaces are read as different, with a warning.</li>
  <li>A study can have three arms or more. The comparisons of such a study share an arm, so they are correlated, and the
  model allows for that (Rücker &amp; Schwarzer, 2014). The same treatment twice in one study is an error.</li>
  <li>For the SMD, one SD is pooled over all arms of a study, and the correction for small samples is applied
  (Hedges' <em>g</em>).</li>
  <li>If an arm of a study has nobody or everybody with the event (rates: no events), 0.5 is added to all arms of that
  study: to the numbers with and without the event, for rates to the events.</li>
  <li>Left out, with the reason: a study with fewer than two usable arms; with the OR, a study in which nobody or
  everybody has the event; with the RR and the rate ratio, a study without any event.</li>
</ul>

<p><strong>Reported effects:</strong> if the studies report only effects, choose <em>Reported effects</em> under
<em>Data</em>. This is the only way for hazard ratios. The table then has one row for each comparison: the study,
treatment 1, treatment 2, the effect of treatment 1 against treatment 2, and its 95% CI or its SE. Ratios (HR, OR, RR,
IRR) and their CIs are typed as ratios, and their SE is that of the logarithm. The SE is used if both are given.</p>

<ul>
  <li>A study with three treatments or more needs a row for every pair of them: three for three treatments, six for four.
  The reported numbers then give the correlation of the comparisons, so nothing has to be assumed.</li>
  <li>Left out, with the reason: a study in which a comparison is missing or cannot be read, an effect is outside its CI,
  the SE and the CI differ by more than 10%, or the SEs contradict each other.</li>
  <li>If the effects of a study with three treatments or more do not fit together by more than 0.15 SE, the study is used,
  with a message that asks to check it.</li>
</ul>

<h4>CSV files</h4>
<p>A CSV file can be imported in this mode. The first row holds the column names; other columns are not used, and the preview names them.
The file replaces the rows of its own kind of data, and the rows of the other kind are kept. The preview names the measure, and says if <em>Data</em>
changes, if rows that are not shown are replaced, and which measure to choose again for the rows of the other kind. The import can be undone.</p>
<ul>
  <li><strong>One row per arm:</strong> study, treatment, and the columns of the measure: events and n; mean, sd and n; or events and time.</li>
  <li><strong>One row per comparison:</strong> study, treat1 and treat2 (or treatment1 and treatment2, or t1 and t2), a column with the effect of
  treatment 1 against treatment 2, and se or seTE (with both, seTE is read), or both ci_lo and ci_hi (or lower and upper, or lower CI and upper CI).
  Capitals, spaces, points and underscores in these names do not count. t1 and t2 are also the person-times of rates: they are not read as treatments
  in a file with x1 or x2, or if they hold only numbers.</li>
  <li><strong>The column of the effect:</strong> a name such as hr, or, rr, rd, md, smd or irr sets the measure. With a column named effect the measure
  of the menu stays. Columns named te or yi are read only for differences (RD, MD, SMD): for ratios such columns hold logarithms, and the table needs
  the ratio itself. If a file has several of these columns, the preview says which one is used.</li>
</ul>
<p><em>Export CSV</em> writes the table in the same form; for reported effects the column of the effect has the name of the measure.</p>

<p>The studies must connect all treatments. If the network has separate parts, there are no results, and a
message below the table names the parts.</p>

<p><strong>Settings:</strong> the measure, the kind of data, the τ² estimator (<a href="#guide-network-assumptions">one τ² for all
comparisons</a>), the CI method and CI width, the reference treatment, and whether small or large values are better, which
is needed only to <a href="#guide-network-ranking">rank the treatments</a>. See also
<a href="#guide-network-results">reading the results</a>, <a href="#guide-network-contributions">contributions of studies</a>,
<a href="#guide-network-leave-one-out">leave-one-out</a>, <a href="#guide-network-inconsistency">direct and indirect evidence</a> and the <a href="#guide-network-funnel">funnel plot</a>.</p>

<p><strong>The network graph</strong> shows which treatments have been compared: a circle for each treatment, with an
area according to its participants (for rate ratios and reported effects, its studies), and a line for each pair that at least one study
compares, with a width according to the number of studies.</p>

<p><strong>Limits of this version:</strong> study arms and reported effects cannot be combined in one network, and medians
cannot be used; random effects only,
without a common-effect, Mantel-Haenszel or GLMM model; no network meta-regression or components; no net
heat plot.</p>`,
        citations: [
          "Dias, S., Welton, N. J., Caldwell, D. M., &amp; Ades, A. E. (2010). Checking consistency in mixed treatment comparison meta-analysis. <em>Statistics in Medicine, 29</em>(7–8), 932–944.",
          "Rücker, G. (2012). Network meta-analysis, electrical networks and graph theory. <em>Research Synthesis Methods, 3</em>(4), 312–324.",
          "Rücker, G., &amp; Schwarzer, G. (2014). Reduce dimension or reduce weights? Comparing two approaches to multi-arm studies in network meta-analysis. <em>Statistics in Medicine, 33</em>(25), 4353–4369.",
        ],
      },
      {
        id: "guide-network-assumptions",
        title: "Network meta-analysis: transitivity and one τ²",
        body: `<p><strong>Transitivity.</strong> An indirect comparison of A and B through C is fair only if the studies of A against C
and of B against C are alike in everything that changes how much a treatment helps (Balduzzi et al., 2023; Higgins et al.,
2012). For example, suppose that the trials of drug A against placebo had patients with mild disease and the trials of drug B
against placebo patients with severe disease, and that a drug helps more in severe disease. Then the comparison of A and B
through placebo mixes the effect of the drugs with that of severity. A difference between the trials that changes only the
outcome with placebo, and not how much each drug helps on the chosen measure, does no harm. "C" must also be the same thing in both sets of
studies, for example the same dose.</p>

<p><strong>The app cannot test this.</strong> Before you run the analysis, compare the studies of the different comparisons:
patients, dose, length of follow-up, how the outcome was measured, and when. The tests of
<a href="#guide-network-inconsistency">inconsistency</a> can show a conflict where the network has a loop, but their
silence does not show that the assumption holds.</p>

<p><strong>One τ² for all comparisons.</strong> The model has random effects: the true effect of a comparison varies between
studies, with the variance τ². This τ² is assumed to be the same for every comparison (Dias et al., 2010; Balduzzi et al.,
2023). So a comparison with only one study gets its τ² from the others. If some comparisons vary much more between studies
than others, one τ² cannot describe both. In a study with several arms, the effects against its first arm have a
correlation of ½ in the true effects (Dias et al., 2010).</p>

<p><strong>Estimators:</strong> REML (default), ML, DL (DerSimonian-Laird, in the generalized form of Jackson et al.,
2013) and PM (Paule-Mandel). The R package netmeta uses DL unless you
ask for another estimator: choose DL here, or <code>method.tau = "REML"</code> there, to compare.</p>`,
        citations: [
          "Balduzzi, S., Rücker, G., Nikolakopoulou, A., Papakonstantinou, T., Salanti, G., Efthimiou, O., &amp; Schwarzer, G. (2023). netmeta: An R package for network meta-analysis using frequentist methods. <em>Journal of Statistical Software, 106</em>(2), 1–40.",
          "Dias, S., Welton, N. J., Caldwell, D. M., &amp; Ades, A. E. (2010). Checking consistency in mixed treatment comparison meta-analysis. <em>Statistics in Medicine, 29</em>(7–8), 932–944.",
          "Higgins, J. P. T., Jackson, D., Barrett, J. K., Lu, G., Ades, A. E., &amp; White, I. R. (2012). Consistency and inconsistency in network meta-analysis: Concepts and models for multi-arm studies. <em>Research Synthesis Methods, 3</em>(2), 98–110.",
          "Jackson, D., White, I. R., &amp; Riley, R. D. (2013). A matrix-based method of moments for fitting the multivariate random effects model for meta-analysis and meta-regression. <em>Biometrical Journal, 55</em>(2), 231–245.",
        ],
      },
      {
        id: "guide-network-results",
        title: "Network meta-analysis: reading the results",
        body: `<p><strong>Summary.</strong> Numbers of studies, treatments and designs (a design is the set of treatments that one study
compares), τ², I² and Q. The degrees of freedom of Q are df = Σ(arms − 1) − (treatments − 1): the number of effects in the
studies, less the number needed to describe the treatments. For example, three studies with two arms each and three
treatments give df = 1. I² = τ²/(τ² + typical variance within studies), in %, as elsewhere in the app.</p>

<p><strong>Intervals of τ² and I².</strong> They have the level chosen under CI width, and come from the Q-profile method, as in
Standard mode (Viechtbauer, 2007). The interval of τ² holds the values for which Q, calculated with that τ² in the weights,
lies between the two quantiles of the χ² distribution with df degrees of freedom (for 95%, the 2.5% and the 97.5% quantile).
The limits of I² are those of τ² put into the formula above. The interval does not depend on the estimator of τ², so the
estimate of REML, ML or DL can lie outside it. If Q is already below the lower quantile with τ² = 0, no value fits: the
studies differ less than chance would make expected, and both limits are 0. If df = 0, or if
the estimate of τ² did not converge, there is no interval.</p>

<p><strong>Estimates against the reference.</strong> Each row is one treatment against the reference, from all the evidence.
Odds, risk, rate and hazard ratios are shown as ratios (1 = no difference), differences as differences (0 = no difference). The
results of each comparison are the same with any reference. But the <a href="#guide-network-funnel">funnel plot and its
test</a> use, unless you choose <em>All comparisons</em> there, only the comparisons with the reference, so choose it before
you look at them. The forest plot shows the same numbers, and the
<strong>league table</strong> every treatment against every other: below the diagonal the network estimates, above it the
direct ones, from the studies that compare the two. A comparison without direct evidence has only the network estimate,
which is then entirely indirect.</p>

<p><strong>Intervals.</strong> Confidence intervals and p-values use the normal distribution, or, with the t-distribution
setting, t with the df of Q, also for the tests of direct against indirect evidence, the P-scores and the rank probabilities. A
<strong>prediction interval</strong> is where the effect in a new study is expected to lie:
estimate ± t × √(SE² + τ²), with t from the t-distribution with the df of Q. This uses t also when the confidence
intervals are normal. Standard mode differs: it uses z for the prediction interval with the normal CI method, and t with
k − 1 df otherwise.</p>

<p><strong>No degrees of freedom.</strong> If df = 0, there is only as much evidence as it takes to estimate the effects.
Then τ² cannot be estimated and is taken as 0, which is not a finding: there is no I², no Q test and no prediction
interval, and t intervals are then normal ones.</p>

<p><strong>Study data.</strong> The last table has the numbers of the studies as they were typed, and names what was left out, with
the reason. With study arms it also has the effect of each arm against the first arm of its study. With
<strong>reported effects</strong> it has one row for each comparison: the effect, the CI or SE that the study reports, and the
CI at the chosen width, calculated from the SE that the analysis uses. That is the reported SE or, without one, the SE
of the reported 95% CI: (CI high − CI low) / (2 × 1.96), for ratios with the logarithms of the limits. For example, a hazard
ratio with a 95% CI from 0.60 to 0.90 has SE = (ln 0.90 − ln 0.60) / 3.92 = 0.103.</p>

<p>The reported effects of a study with three treatments or more need not fit together exactly, for example because they were
rounded. The analysis uses the effects that fit together and are closest to the reported ones: the effects are the differences
between one value for each treatment, found by least squares. The SEs of all comparisons of the study give the correlation
between them (Rücker &amp; Schwarzer, 2014). A star in the table marks a study in which an effect differs from the one that is
used by more than 0.15 SE: check its values.</p>`,
        citations: [
          "Balduzzi, S., Rücker, G., Nikolakopoulou, A., Papakonstantinou, T., Salanti, G., Efthimiou, O., &amp; Schwarzer, G. (2023). netmeta: An R package for network meta-analysis using frequentist methods. <em>Journal of Statistical Software, 106</em>(2), 1–40.",
          "Rücker, G., &amp; Schwarzer, G. (2014). Reduce dimension or reduce weights? Comparing two approaches to multi-arm studies in network meta-analysis. <em>Statistics in Medicine, 33</em>(25), 4353–4369.",
          "Viechtbauer, W. (2007). Confidence intervals for the amount of heterogeneity in meta-analysis. <em>Statistics in Medicine, 26</em>(1), 37–52.",
        ],
      },
      {
        id: "guide-network-ranking",
        title: "Network meta-analysis: ranking the treatments",
        body: `<p>A <strong>P-score</strong> ranks the treatments (Rücker &amp; Schwarzer, 2015). For one treatment, take the
certainty that it is better than each other one, which is one minus the one-sided p-value, and average these values. It
lies between 0 (certainly the worst) and 1 (certainly the best), and the mean over all treatments is 0.5. It equals
SUCRA, the surface under the cumulative ranking curve, and needs no simulation (Rücker &amp; Schwarzer, 2015).</p>

<p>If small values are better, the certainty that A is better than B is Φ(−d/SE), with d the estimate of A minus B and Φ
the normal distribution function. In the <a href="#guide-network">example</a> with A against C −1.0, B against C −0.6 and
SE 0.2 each, the P-score of A is [Φ(1.0/0.2) + Φ(0.4/0.283)]/2 = 0.96, that of B 0.54 and that of C 0.001. With t intervals
the t-distribution is used.</p>

<h4>Rank probabilities</h4>
<p>The table <em>Probability of each rank</em> gives, for each treatment, the probability that it is first (the best),
second, and so on to last (Salanti et al., 2011). The app draws all effects together 100,000 times from the normal
distribution of the estimates, or with t intervals from the multivariate t-distribution with the df of Q, ranks the
treatments in each draw, and counts. The seed is fixed, so a repeated run gives the same numbers, and a value can be
about 0.3 points from the exact one before it is rounded. Like the P-scores, the ranks are shown only once you have chosen which values are
better.</p>

<p>The mean rank of a treatment and its P-score carry the same information: with n treatments and mean rank r, the
P-score is (n − r)/(n − 1). SUCRA is the mean, over the ranks 1 to n − 1, of the probability of that rank or a better one,
which is the same number.</p>

<p>The <strong>rankogram</strong> below the table shows the same probabilities as a plot (Salanti et al., 2011): one panel for
each treatment, in the order of the P-scores, with a bar for each rank and the same axis from 0 to 100% in every panel. One
tall bar means that the rank is clear; several bars of similar height mean that it is uncertain. With more than 24 treatments
the plot has pages, turned with the buttons below it, and the reports have every page.</p>

<p><strong>How to read it.</strong></p>
<ul>
  <li>Choose first whether small or large values are better. There is no default, and until you choose, the treatments are
  not ranked. The estimates do not depend on it.</li>
  <li>A P-score is about certainty, not size. A treatment can rank first although the differences are small and uncertain.</li>
  <li>Small differences between P-scores mean little. If all are near 0.5, the treatments look alike.</li>
  <li>P-scores follow the estimates closely and add little to the estimates with their intervals, which you should always
  report (Rücker &amp; Schwarzer, 2015).</li>
  <li>The probability of being best alone can mislead: a treatment with few data or wide intervals can have a high
  probability of being first, and also of being last. Look at all its ranks, and at the estimates.</li>
  <li>Ranks say nothing about the size of the differences: the first and the second treatment can be almost equally good.</li>
</ul>`,
        citations: [
          "Rücker, G., &amp; Schwarzer, G. (2015). Ranking treatments in frequentist network meta-analysis works without resampling methods. <em>BMC Medical Research Methodology, 15</em>, 58.",
          "Salanti, G., Ades, A. E., &amp; Ioannidis, J. P. A. (2011). Graphical methods and numerical summaries for presenting results from multiple-treatment meta-analysis: An overview and tutorial. <em>Journal of Clinical Epidemiology, 64</em>(2), 163–171.",
        ],
      },
      {
        id: "guide-network-contributions",
        title: "Network meta-analysis: contributions of studies",
        body: `<p>The <strong>contribution</strong> of a study to a network estimate is its weight in that estimate: its share of the variance of the
estimate (Riley et al., 2018). The shares for one comparison add up to 100%. With only two treatments they are the ordinary weights of a
random-effects meta-analysis. With more treatments a study can also count for a comparison that it does not include, through the indirect
evidence.</p>

<p>For the comparison c of two treatments, with the estimates θ̂ of all treatments:</p>
<pre>share of study s = Σ<sub>i</sub> w<sub>i</sub> (x<sub>i</sub>′g)² / Var(c′θ̂)
g = Var(θ̂) c,  w<sub>i</sub> = 1 / (v<sub>i</sub> + τ²)</pre>
<p>Here i runs over the effects of study s: those of a study with several arms are first combined into independent ones. v<sub>i</sub> is
the variance of effect i, x<sub>i</sub> says which treatments it compares, and τ² is that of the network.</p>

<p><strong>What the app shows.</strong> The table <em>Study contributions</em> has a row for each study and a column for each treatment against
the reference. The button above it saves every comparison of two treatments as a CSV file, in percent.</p>

<p><strong>How to read it.</strong></p>
<ul>
  <li>A large share means that the estimate rests much on that study. It is not a sign that the study is good: check its quality, and whether
  it is like the others (<a href="#guide-network-assumptions">transitivity</a>).</li>
  <li>The shares depend on τ² and on the whole network. A change of the estimator, or a study more or less, can change the shares of
  all the others.</li>
  <li>CINeMA and the function <code>netcontrib()</code> of the R package netmeta give other numbers. They follow the flow of evidence through
  the network, which can be split up in more than one way. Do not mix the two.</li>
</ul>`,
        citations: [
          "Riley, R. D., Ensor, J., Jackson, D., &amp; Burke, D. L. (2018). Deriving percentage study weights in multi-parameter meta-analysis models: With application to meta-regression, network meta-analysis and one-stage individual participant data models. <em>Statistical Methods in Medical Research, 27</em>(10), 2885–2905.",
        ],
      },
      {
        id: "guide-network-leave-one-out",
        title: "Network meta-analysis: leave-one-out",
        body: `<p>The table <em>Leave-one-out</em> repeats the analysis without each study in turn, with the same settings: τ² is
estimated again. Each row gives τ², I², the p-value of the test of inconsistency (that of the
<a href="#guide-network-inconsistency">design-by-treatment interaction model</a>, Higgins et al., 2012) and, of all
comparisons, the one whose estimate moves the most. The move is measured in standard errors of the analysis with all studies:</p>
<pre>change = (estimate without the study − estimate with all studies) / SE with all studies</pre>
<p>Ratios are compared on the log scale. The line below the table gives the values with all studies.</p>

<p><strong>How to read it.</strong></p>
<ul>
  <li>A large change is a reason to look at the study: its data, its quality, and whether it is like the others
  (<a href="#guide-network-assumptions">transitivity</a>). It is not a reason to leave it out.</li>
  <li>With many studies, some of them are expected to move an estimate noticeably by chance.</li>
  <li>Removing a study can also remove a treatment, or the only study of a design and with it a loop. The p-value of the
  test is then about another set of comparisons, so a higher p-value does not show that the study caused the
  inconsistency.</li>
  <li>Without a study the network can fall into parts, or τ² can fail to converge: the row then has no numbers, and a note
  says why.</li>
  <li>Only the comparison that moves the most is named. A study can also move others.</li>
</ul>`,
        citations: [
          "Higgins, J. P. T., Jackson, D., Barrett, J. K., Lu, G., Ades, A. E., &amp; White, I. R. (2012). Consistency and inconsistency in network meta-analysis: Concepts and models for multi-arm studies. <em>Research Synthesis Methods, 3</em>(2), 98–110.",
        ],
      },
      {
        id: "guide-network-inconsistency",
        title: "Network meta-analysis: direct and indirect evidence",
        body: `<p>Where a network has a loop, one comparison has evidence from more than one side. <strong>Inconsistency</strong> means
that these sides disagree by more than chance (Higgins et al., 2012).</p>

<p><strong>Tests for the whole network.</strong> The Q statistic is split into Q within designs (heterogeneity: studies of
the same set of treatments differ) and Q between designs (inconsistency: the designs disagree), as in Krahn et al. (2013).
Both are calculated with τ² = 0. The last row is the test of the design-by-treatment interaction model (Higgins et al.,
2012), which allows for heterogeneity within designs. Its τ² is estimated by the method of moments (Jackson et al., 2013),
whatever estimator is chosen.</p>

<p><strong>By design.</strong> The table <em>Designs: heterogeneity and inconsistency</em> has a row for each design: Q within it, with its df
and p, and the Q between designs that is left when the design is taken out (Krahn et al., 2013), both with τ² = 0. Compare the second with
Q between designs of all designs, in the table above it. Taking out a design also takes away degrees of freedom, so read Q together with
df: if Q falls much more than df, that design takes part in the inconsistency. Look at its studies, and also at those of the designs in the
same loop, as the conflict is between them. A small p without a design speaks not against that design, but for inconsistency among the
others. With many designs, some large falls are expected by chance.</p>

<p>The last three columns are — if Q and df stay the same, because the design is part of no loop and says nothing about inconsistency. If no
inconsistency is left to test without a design, df is 0, and Q and p are —. If the other designs fall into parts, Q and df are the sums over
the parts. Q within a design with only one study cannot be calculated.</p>

<p><strong>Direct against indirect evidence</strong> for each comparison with direct evidence. The direct estimate
d<sub>d</sub>, with variance V<sub>d</sub>, pools the studies that compare the two, with the τ² of the network. The indirect
one comes from all other evidence. It equals what is left of the network estimate d<sub>n</sub> when the direct one is taken
out (Dias et al., 2010, "back-calculation"; König et al., 2013):</p>
<pre>V<sub>i</sub> = 1 / (1/V<sub>n</sub> − 1/V<sub>d</sub>)
d<sub>i</sub> = V<sub>i</sub> · (d<sub>n</sub>/V<sub>n</sub> − d<sub>d</sub>/V<sub>d</sub>)</pre>
<p>The test is z = (d<sub>d</sub> − d<sub>i</sub>) / √(V<sub>d</sub> + V<sub>i</sub>), with the normal or t-distribution.
The <em>share direct</em> is V<sub>n</sub>/V<sub>d</sub>: the part of the evidence behind the network estimate that is
direct.</p>

<p><strong>How to read it.</strong> A small p-value says that direct and indirect evidence disagree, so that the network
estimate mixes evidence that does not fit together. Look for a difference between the studies
(<a href="#guide-network-assumptions">transitivity</a>). With many comparisons, some small p-values are expected by chance.</p>

<p><strong>A missing test</strong> does not mean that the evidence is consistent. Mostly it means that there is nothing to compare:</p>
<ul>
  <li><strong>No direct evidence:</strong> no study compares the two.</li>
  <li><strong>No independent indirect evidence:</strong> all evidence comes from studies that compare the same set of
  treatments, or the other studies say nothing about the difference between the two. Within one study with several arms
  there can be no inconsistency (Dias et al., 2010; Higgins et al., 2012). A network without a loop of different designs
  therefore has no tests of inconsistency at all.</li>
</ul>
<p>Where a treatment occurs only in studies with several arms, a test can still be made, and then shows a conflict between
designs (König et al., 2013). And a test that finds nothing does not show consistency either: its power may be
small (Krahn et al., 2013).</p>`,
        citations: [
          "Dias, S., Welton, N. J., Caldwell, D. M., &amp; Ades, A. E. (2010). Checking consistency in mixed treatment comparison meta-analysis. <em>Statistics in Medicine, 29</em>(7–8), 932–944.",
          "Higgins, J. P. T., Jackson, D., Barrett, J. K., Lu, G., Ades, A. E., &amp; White, I. R. (2012). Consistency and inconsistency in network meta-analysis: Concepts and models for multi-arm studies. <em>Research Synthesis Methods, 3</em>(2), 98–110.",
          "Jackson, D., White, I. R., &amp; Riley, R. D. (2013). A matrix-based method of moments for fitting the multivariate random effects model for meta-analysis and meta-regression. <em>Biometrical Journal, 55</em>(2), 231–245.",
          "Krahn, U., Binder, H., &amp; König, J. (2013). A graphical tool for locating inconsistency in network meta-analyses. <em>BMC Medical Research Methodology, 13</em>, 35.",
          "König, J., Krahn, U., &amp; Binder, H. (2013). Visualizing the flow of evidence in network meta-analysis and characterizing mixed treatment comparisons. <em>Statistics in Medicine, 32</em>(30), 5414–5429.",
        ],
      },
      {
        id: "guide-network-funnel",
        title: "Network meta-analysis: funnel plot and small-study effects",
        body: `<p>Small studies can give other results than large ones, for example because small studies without an effect were not
published. In a network each comparison has an effect of its own, so an ordinary funnel plot would mix them. The
<strong>comparison-adjusted funnel plot</strong> (Chaimani et al., 2013) shows every comparison of a study relative to the
direct estimate of that comparison:</p>
<pre>x = effect in the study − direct estimate of the comparison
y = SE of the effect in the study</pre>
<p>The direct estimate pools all studies that compare the two, with the τ² of the network, as in the table of
<a href="#guide-network-inconsistency">direct and indirect evidence</a>. For ratios, x is a difference of logarithms, and the axis
shows the ratio of the two. For example, two studies of A against P give mean differences of −1.0 (SE 0.2) and −1.4 (SE 0.4). With
τ² = 0 the direct estimate is −1.08, and the two points are at 0.08 and −0.32.</p>

<p>Without small-study effects the points lie evenly on both sides of the middle line. A study with three treatments or more has a
point for each pair of them. The only study of a comparison is always exactly on the middle line, whatever it found, and is drawn
smaller and paler. With more than 16 comparisons all look the same.</p>

<p><strong>Choose the comparisons first.</strong> Every point needs a direction, and the plot means something only if that direction
stands for an assumption about which treatments small studies favour (Chaimani et al., 2013).</p>
<ul>
  <li><strong>With the reference</strong> (default): only the comparisons with the reference treatment, as the effect of the other
  treatment against it. This fits if the reference is a placebo, no treatment or the old treatment. Another one can be chosen
  under <em>Reference</em>.</li>
  <li><strong>All comparisons:</strong> each as the effect of the treatment that comes later in the table against the earlier
  one. This fits if the treatments are in a meaningful order, such as from the oldest to the newest. The order is that in which
  they first appear in the table, from the top, in the studies that are used: move rows to change it. With reported effects,
  treatment 1 of a row comes before treatment 2. So a placebo that is always treatment 2 cannot come first by moving rows: turn
  one row round and move it to the top. Swap its two treatments, change the sign of the effect and of both limits of its CI (for a
  ratio: 1 divided by each), and swap the limits. The SE stays the same.</li>
</ul>

<p><strong>The test</strong> is Egger's regression (Egger et al., 1997) of these points, on the scale of the analysis (logarithms for
ratios):</p>
<pre>x / SE = intercept + slope · (1 / SE) + error</pre>
<p>In the plot this is the line x = slope + intercept · SE. An intercept above 0 means that x is higher in small studies, one below 0 that
it is lower. Whether higher is better depends on the outcome. The points of one study are not independent, so the SE of the intercept
is a robust one, with a study as a cluster (CR2, with Satterthwaite df; Tipton, 2015). The R package netmeta counts
every point as a study of its own, so its p-value differs.</p>

<p><strong>No test</strong> is made, and the page says why, if there are fewer than 3 studies, if all points are on the middle line, if all
SEs are equal or would be without one of the studies, or if all points are exactly on one line. There is none either if the p-value would be
the same whatever the studies found, as when only one comparison has more than one study, and it has two.</p>

<p><strong>How to read it.</strong></p>
<ul>
  <li>Asymmetry, or a small p-value, does not prove publication bias (Chaimani et al., 2013). Small studies can differ from large ones in
  their patients, dose or quality, and chance can do it too.</li>
  <li>With fewer than 10 studies the test often misses small-study effects, and with fewer than 4 df its p-value cannot be trusted.</li>
  <li>A test that finds nothing does not show that there is no bias.</li>
</ul>`,
        citations: [
          "Chaimani, A., Higgins, J. P. T., Mavridis, D., Spyridonos, P., &amp; Salanti, G. (2013). Graphical tools for network meta-analysis in STATA. <em>PLoS ONE, 8</em>(10), e76654.",
          "Egger, M., Davey Smith, G., Schneider, M., & Minder, C. (1997). Bias in meta-analysis detected by a simple, graphical test. <em>BMJ, 315</em>(7109), 629–634.",
          "Tipton, E. (2015). Small sample adjustments for robust variance estimation with meta-regression. <em>Psychological Methods, 20</em>(3), 375–393.",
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
  "mv.slopes":        "guide-multivariate",
  "net.measure":      "guide-network",
  "net.data":         "guide-network",
  "net.method":       "guide-network-assumptions",
  "net.ci":           "guide-network-results",
  "net.reference":    "guide-network-results",
  "net.direction":    "guide-network-ranking",
  "net.summary":      "guide-network-results",
  "net.estimates":    "guide-network-results",
  "net.graph":        "guide-network",
  "net.forest":       "guide-network-results",
  "net.league":       "guide-network-results",
  "net.ranking":      "guide-network-ranking",
  "net.ranks":        "guide-network-ranking",
  "net.rankogram":    "guide-network-ranking",
  "net.contributions": "guide-network-contributions",
  "net.leaveOneOut":  "guide-network-leave-one-out",
  "net.designs":      "guide-network-inconsistency",
  "net.tests":        "guide-network-inconsistency",
  "net.split":        "guide-network-inconsistency",
  "net.funnel":       "guide-network-funnel",
  "net.studies":      "guide-network-results",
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
  "effect.PHI":       "guide-rpb",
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
  "tau.DLIT":         "guide-pm",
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
  "sens.loo":         "guide-influence",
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
  "mreg.robust":         "guide-cluster-robust",
  "perm.run":            "guide-permutation-test",
  "perm.iter":           "guide-permutation-test",
  "diag.locationscale":  "guide-location-scale",
  "input.scaleModerators": "guide-location-scale",
  "diag.qqplot":         "guide-qqplot",
  "diag.radial":         "guide-radial",
  "reg.aic":             "guide-aic-bic",
  "reg.mcc":             "guide-mcc",
  "input.moderators":    "guide-metaregression",
  "input.group":         "guide-subgroup",
  "input.csv":           "guide-files",
  "input.session":       "guide-files",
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
  "cluster.correction":  "guide-cluster-robust",
  "rve.model":           "guide-rve",
  "threelevel.model":    "guide-three-level",
  "threelevel.tau2":     "guide-three-level",
  "threelevel.I2":       "guide-three-level",
  "keyboard.shortcuts":  "guide-keyboard-shortcuts",
  "convert.window":      "guide-summaries",
  "convert.assume":      "guide-summaries",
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
