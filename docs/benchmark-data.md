# Benchmark Reference Data

Raw data and expected meta-analytic values sourced from the metafor R package
(wviechtb.github.io/metafor) and metadat package test files. Used to populate
benchmarks.js for testing each effect type.

---

## BCG Vaccine Dataset (dat.bcg)

Source: Colditz et al. (1994). Colditz GA, Brewer TF, Berkey CS, et al. Efficacy
of BCG vaccine in the prevention of tuberculosis. *JAMA*, **271**(9), 698–702.
Verified against metafor test files.

2x2 table columns:
- a = tpos (TB cases in BCG group)
- b = tneg (no TB in BCG group)
- c = cpos (TB cases in control group)
- d = cneg (no TB in control group)

| Label                    |    a |     b |   c |     d |
|--------------------------|------|-------|-----|-------|
| Aronson 1948             |    4 |   119 |  11 |   128 |
| Ferguson & Simes 1949    |    6 |   300 |  29 |   274 |
| Rosenthal et al 1960     |    3 |   228 |  11 |   209 |
| Hart & Sutherland 1977   |   62 | 13536 | 248 | 12619 |
| Frimodt-Moller 1973      |   33 |  5036 |  47 |  5761 |
| Stein & Aronson 1953     |  180 |  1361 | 372 |  1079 |
| Vandiviere et al 1973    |    8 |  2537 |  10 |   619 |
| TPT Madras 1980          |  505 | 87886 | 499 | 87892 |
| Coetzee & Berjak 1968    |   29 |  7470 |  45 |  7232 |
| Rosenthal et al 1961     |   17 |  1699 |  65 |  1600 |
| Comstock et al 1974      |  186 | 50448 | 141 | 27197 |
| Comstock & Webster 1969  |    5 |  2493 |   3 |  2338 |
| Comstock et al 1976      |   27 | 16886 |  29 | 17825 |

### BCG as OR (log odds ratio) — metafor rma(..., measure="OR")

- FE:   -0.4361  (SE=0.0423, z=-10.319)
- RE (DL):  -0.7474, τ²=0.3663, I²=92.65%
- RE (REML): -0.7452, τ²=0.3378, I²=92.65%
- Q(df=12) = 163.1649, p < .0001
- Note: REML τ² value not confirmed directly from metafor test file;
  DL and ML (τ²=0.3025) are confirmed. Use DL for OR benchmark.

### BCG as RR (log risk ratio) — metafor rma(..., measure="RR")

Confirmed directly from metadat HTML documentation.

- FE:   -0.4303  (SE=0.0405, z=-10.625)
- RE (REML): -0.7145, τ²=0.3132, I²=92.22%
- RE (DL):   -0.7141, τ²=0.3088, I²=92.12%
- Q(df=12) = 152.2330, p < .0001

### BCG as RD (risk difference) — metafor rma(..., measure="RD")

- FE:   -0.0009  (z=-4.0448)
- RE (DL): -0.0071, τ²≈0.000050, I²=95.66%
- Q(df=12) = 276.4737

Note: REML τ² for RD not confirmed from source; use DL for RD benchmark.

### BCG as PHI (phi coefficient) — app formula

App formula: phi = (a·d − b·c) / √((a+b)(c+d)(a+c)(b+d)),  vi = (1−φ²)² / (N−1),  N = a+b+c+d

Per-study phi values (computed analytically):

| Label                    |     phi |
|--------------------------|--------:|
| Aronson 1948             | -0.1001 |
| Ferguson & Simes 1949    | -0.1635 |
| Rosenthal et al 1960     | -0.1067 |
| Hart & Sutherland 1977   | -0.0684 |
| Frimodt-Moller 1973      | -0.0092 |
| Stein & Aronson 1953     | -0.1798 |
| Vandiviere et al 1973    | -0.0677 |
| TPT Madras 1980          | +0.0005 |
| Coetzee & Berjak 1968    | -0.0164 |
| Rosenthal et al 1961     | -0.0947 |
| Comstock et al 1974      | -0.0110 |
| Comstock & Webster 1969  | +0.0089 |
| Comstock et al 1976      | -0.0003 |

- FE:     -0.012
- RE (DL): -0.048, τ²=0.001, I²=95.5%

Note: τ² is small in absolute terms (~0.001) but I² is high because the large-N
studies produce very small vi, so between-study variance dominates. Relative error
τ²_computed/τ²_expected ≈ 1.9% < 5% tolerance.

### BCG as meta-regression moderator: absolute latitude (ablat)

Used in step-4 regression benchmark. Absolute latitude values from dat.bcg$ablat
(metadat package). Same study order as the table above.

| Label                    | ablat |
|--------------------------|------:|
| Aronson 1948             |    44 |
| Ferguson & Simes 1949    |    55 |
| Rosenthal et al 1960     |    42 |
| Hart & Sutherland 1977   |    52 |
| Frimodt-Moller 1973      |    13 |
| Stein & Aronson 1953     |    44 |
| Vandiviere et al 1973    |    19 |
| TPT Madras 1980          |    13 |
| Coetzee & Berjak 1968    |    27 |
| Rosenthal et al 1961     |    42 |
| Comstock et al 1974      |    18 |
| Comstock & Webster 1969  |    33 |
| Comstock et al 1976      |    33 |

Expected from metafor rma(yi, vi, mods=~ablat, data=dat.bcg, method="REML"):
- intrcpt = -0.5769 (se=0.2312)
- ablat   = -0.0291 (se=0.0073)
- τ²    =  0.1012 (residual, vs 0.313 unconditional)
- QE(df=11) = 49.2071, p < .0001
- QM(df=1)  = 15.9024, p < .0001

---

## Normand 1999 Dataset (dat.normand1999)

Source: Normand SL (1999). Meta-analysis: Formulating, evaluating, combining,
and reporting. *Statistics in Medicine*, **18**(3), 321–359.
Data: stroke rehabilitation (specialist vs routine care). m1=specialist, m2=routine.
yi = m1 - m2 (negative = specialist better).

| Label              | n1  | m1  | sd1 | n2  | m2  | sd2 |
|--------------------|-----|-----|-----|-----|-----|-----|
| Edinburgh          | 155 |  55 |  47 | 156 |  75 |  64 |
| Orpington-Mild     |  31 |  27 |   7 |  32 |  29 |   4 |
| Orpington-Moderate |  75 |  64 |  17 |  71 | 119 |  29 |
| Orpington-Severe   |  18 |  66 |  20 |  18 | 137 |  48 |
| Montreal-Home      |   8 |  14 |   8 |  13 |  18 |  11 |
| Montreal-Transfer  |  57 |  19 |   7 |  52 |  18 |   4 |
| Newcastle          |  34 |  52 |  45 |  33 |  41 |  34 |
| Umea               | 110 |  21 |  16 | 183 |  31 |  27 |
| Uppsala            |  60 |  30 |  27 |  52 |  23 |  20 |

App formula: vi = sd1²/n1 + sd2²/n2

### Normand 1999 as MD — metafor rma(..., measure="MD")

Using app formula vi = sd1²/n1 + sd2²/n2 (matches metadat HTML doc, Q=238.9158):

- FE:   -3.4636  (SE=0.7648, CI=[-4.9627, -1.9646])
- RE (REML): -15.1060, τ²=684.6462, I²=96.65%
- RE (DL):   -13.9817, τ²=205.4094
- Q(df=8) = 238.9158

Note: The pooled-SD formula (as in the original paper) gives slightly different
Q=241.0590 and τ²=685.1965 but is NOT what the app uses.

### Normand 1999 as SMD (Hedges' g) — metafor rma(..., measure="SMD")

Per-study g values (confirmed within tolerance from metafor):

| Label              |       g |
|--------------------|---------|
| Edinburgh          | -0.3552 |
| Orpington-Mild     | -0.3479 |
| Orpington-Moderate | -2.3176 |
| Orpington-Severe   | -1.8880 |
| Montreal-Home      | -0.3840 |
| Montreal-Transfer  | +0.1721 |
| Newcastle          | +0.2721 |
| Umea               | -0.4246 |
| Uppsala            | +0.2896 |

Full 9-study REML pooled SMD: not confirmed from a single metafor test.
Confirmed: first 4 studies REML τ²=1.0090 (from metafor test file).

### Normand 1999 as SMDH (heteroscedastic Hedges' g) — app formula

App formula: sdi = √((sd1²+sd2²)/2),  d = (m1−m2)/sdi,  g = d·J,  df = n1+n2−2,  J = 1−3/(4·df−1)
  vi = J²·[(sd1²/n1 + sd2²/n2)/sdi² + d²/(2·df)]

Per-study g values (computed analytically):

| Label              |       g |
|--------------------|--------:|
| Edinburgh          | -0.3553 |
| Orpington-Mild     | -0.3465 |
| Orpington-Moderate | -2.3018 |
| Orpington-Severe   | -1.8880 |
| Montreal-Home      | -0.3993 |
| Montreal-Transfer  | +0.1742 |
| Newcastle          | +0.2726 |
| Umea               | -0.4494 |
| Uppsala            | +0.2926 |

- FE:      -0.411
- RE (REML): -0.538, τ²=0.782, I²=93.5%

REML τ² derived via Fisher-scoring (analysis.js algorithm, verified against Brent's method).

### Normand 1999 as ROM (log ratio of means) — app formula

App formula: yi = log(m1/m2) + ½[sd1²/(n1·m1²) − sd2²/(n2·m2²)],  vi = sd1²/(n1·m1²) + sd2²/(n2·m2²)
(see "ROM and CVR bias corrections" below)

Per-study yi values:

| Label              |      yi |
|--------------------|--------:|
| Edinburgh          | -0.3101 |
| Orpington-Mild     | -0.0707 |
| Orpington-Moderate | -0.6202 |
| Orpington-Severe   | -0.7312 |
| Montreal-Home      | -0.2453 |
| Montreal-Transfer  | +0.0548 |
| Newcastle          | +0.2383 |
| Umea               | -0.3889 |
| Uppsala            | +0.2652 |

- FE:      -0.3024
- RE (REML): -0.2177, τ²=0.1082, I²=94.4%

R-verified (metafor 5.2.1, generate.R block 23).

### ROM and CVR bias corrections (adopted 2026-12-23)

The app follows metafor ≥ 5.0-1, which applies these corrections by default. Before
this, ROM was the plain log ratio and CVR corrected only the log-SD bias, as in
metafor 4.8.0.

- **ROM:** E[log m̄] ≈ log μ − σ²/(2nμ²), so ½[sd1²/(n1·m1²) − sd2²/(n2·m2²)] is added
  (Lajeunesse 2015, appendix eq. A.8).
- **CVR:** the log-SD correction 1/(2(n1−1)) − 1/(2(n2−1)) is kept and the same mean term
  is subtracted. Senior, Viechtbauer & Nakagawa (2020) recommend this estimator and note
  that the Nakagawa et al. (2015) version omitted the mean term.
- Variances are unchanged (metafor `vtype="LS"`).

**Checked by simulation (normal data, 2×10⁶ draws):** for a single study the correction
removes most of the bias, e.g. CV 0.5/0.2, n 10/40: ROM −0.012 → 0.001, CVR 0.010 → −0.003.
It is unstable when a mean is within a few standard errors of zero.

**Limitation:** it does not always reduce bias in the *pooled* estimate, because the
weights 1/vi are correlated with yi. With 10 studies per meta-analysis, the corrected
pooled ROM was closer to the truth for lognormal data but often further away for normal
data. The corrected pooled CVR was usually further away for both. Shifts were at most about 0.03 on the log scale, in the smallest and most variable
designs. This is a property of inverse-variance weighting and applies equally to metafor.

---

## Morris (2008) Paired Dataset

Source: Morris SB (2008). Estimating effect sizes from pretest-posttest-control
group designs. *Organizational Research Methods*, **11**(2), 364–386.
Treatment arm only. r = pre-post correlation within each study.

| Label   | m_pre | m_post | sd_pre | sd_post |  n |    r |
|---------|-------|--------|--------|---------|---:|------|
| Study 1 | −0.5027 | 0.3298 | 0.2030 | 0.0176 | −0.3111 | −0.1170 | −0.0913 |
| Study 2 | −0.6244 | 0.3283 | 0.2096 | 0.1199 | 0.6343 | 0.3063 | −0.0898 |
| Study 3 | −0.3679 | 0.1542 | 0.1863 | 0.4390 | −1.3479 | −0.7711 | 0.0843 |
| Study 4 | −0.7251 | 0.0958 | 0.2096 | 0.5507 | 1.5380 | 0.9944 | 0.1427 |
| Study 5 | −0.4658 | 0.2881 | 0.1915 | 0.0770 | −0.5951 | −0.2584 | −0.0496 |

App formula for MD_paired: sd_change = sqrt(sd_pre²+sd_post²-2*r*sd_pre*sd_post), vi = sd_change²/n
App formula for SMD_paired (SMCR): d = (m_post−m_pre)/sd_pre,  g = d·J(df),  df = n−1,  J = 1−3/(4·df−1)
  vi = J²·[2(1−r)/n + d²/(2·df)]

### Morris (2008) as MD_paired

Per-study values:

| Label   |    yi | sd_change |      vi |
|---------|------:|----------:|--------:|
| Study 1 | 7.900 |   14.0000 |  9.8000 |
| Study 2 | 3.300 |    3.1861 |  0.2030 |
| Study 3 | 0.200 |    0.0678 |  0.0005 |
| Study 4 | 22.50 |   10.7725 | 11.6046 |
| Study 5 | 0.400 |    4.9218 |  1.7303 |

Pooled (REML): beta=6.4162, τ²=73.57, I²=95.84%
Pooled (FE):   beta=0.2092  (SE=0.0226, CI=[0.1650, 0.2535], Q=96.09)

### Morris (2008) as SMD_paired

Per-study values (SMCR — pre-test SD standardisation; matched to metafor block "8", exact J):

| Label   |      d  |       g |      vi |
|---------|--------:|--------:|--------:|
| Study 1 |  0.5267 |  0.5056 | 0.05557 |
| Study 2 |  1.0645 |  1.0481 | 0.02518 |
| Study 3 |  2.0000 |  1.8054 | 0.24527 |
| Study 4 |  1.5517 |  1.4181 | 0.13009 |
| Study 5 |  0.0851 |  0.0801 | 0.07112 |

Pooled (DL, from metafor block "8"):
- FE:  0.8643
- RE:  0.9022,  τ² = 0.2425,  I² = 77.1%

metafor verification:
```r
esc <- escalc("SMCR", m1i=c(38.5,26.8,0.7,75.9,36.0), m2i=c(30.6,23.5,0.5,53.4,35.6),
              sd1i=c(15.0,3.1,0.1,14.5,4.7), ni=c(20,50,9,10,14),
              ri=c(0.47,0.64,0.77,0.89,0.44))
rma(yi, vi, data=esc, method="DL")
```

Note: SMCC (change-score SD standardisation) is a separate effect type in the app
and uses a different formula — see generate.R block 24.

### Morris (2008) as SMD_paired (SMCC)

App formula: sd_change = √(sd_pre²+sd_post²−2·r·sd_pre·sd_post),  d = (m_post−m_pre)/sd_change
  g = d·J,  df = n−1,  J = Γ(df/2)/(√(df/2)·Γ((df−1)/2)) (exact),  vi = 1/n + g²/(2n)

Per-study values (matched to metafor block "24"):

| Label   | sd_change |       d |       g |
|---------|----------:|--------:|--------:|
| Study 1 |  14.0000  |  0.5643 |  0.5417 |
| Study 2 |   3.1860  |  1.0358 |  1.0198 |
| Study 3 |   0.0678  |  2.9488 |  2.6619 |
| Study 4 |  10.7736  |  2.0884 |  1.9088 |
| Study 5 |   4.9182  |  0.0813 |  0.0765 |

Pooled (DL, from metafor block "24"):
- FE:  0.8035
- RE:  1.0177, τ²=0.3682, I²=81.2%

Note: SMCC yi values differ from SMD_paired (SMCR) because the standardiser is
sd_change rather than sd_pre. For Study 3 especially, sd_pre=sd_post=0.1 and
r=0.77 gives sd_change=0.068 << sd_pre, inflating d and g substantially.

---

## Synthetic Correlation Dataset (ZCOR and COR benchmarks)

Synthetic 5-study dataset used to benchmark Fisher's z (ZCOR) and raw
correlation (COR) effect types. All expected values computed analytically;
no external software required for verification.

| Label   |    r |   n |
|---------|-----:|----:|
| Study 1 | 0.50 |  53 |
| Study 2 | 0.30 | 103 |
| Study 3 | 0.60 |  43 |
| Study 4 | 0.40 |  78 |
| Study 5 | 0.25 | 123 |

### ZCOR — Fisher's z transform

App formula: yi = atanh(r),  vi = 1/(n−3),  wi = n−3

Per-study z values:

| Label   |      yi (z) |    vi |
|---------|------------:|------:|
| Study 1 |     0.54931 | 1/50  |
| Study 2 |     0.30952 | 1/100 |
| Study 3 |     0.69315 | 1/40  |
| Study 4 |     0.42365 | 1/75  |
| Study 5 |     0.25541 | 1/120 |

Pooled (DL, z scale):
- W = 385, Σwi·zi = 148.567 → FE_z = 0.3859
- Q = 7.847, df = 4, c = 296.36 → τ² = 0.01298
- I² = (Q−df)/Q × 100 = 49.0%
- RE_z = 0.4130

Back-transformed to r: FE_r = tanh(0.3859) ≈ 0.368, RE_r = tanh(0.4130) ≈ 0.392

### COR — Raw correlation

App formula: yi = r,  vi = (1−r²)²/(n−1)

Per-study values:

| Label   |   yi |       vi |
|---------|-----:|---------:|
| Study 1 | 0.50 | 0.010817 |
| Study 2 | 0.30 | 0.008119 |
| Study 3 | 0.60 | 0.009752 |
| Study 4 | 0.40 | 0.009164 |
| Study 5 | 0.25 | 0.007204 |

Pooled (DL):
- W = 566.10, FE_r = 0.394
- Q = 9.361, df = 4, c = 468.22 → τ² = 0.01145
- I² = 57.3%
- RE_r = 0.403

---

## Synthetic Proportion Dataset (PR, PLO, PAS, PFT, PLN)

Synthetic 4-study dataset used to benchmark all single-proportion effect types.
All expected values computed analytically; no external software required.

| Label   |  x |   n |    p |
|---------|---:|----:|-----:|
| Study 1 | 10 | 100 | 0.10 |
| Study 2 | 30 | 100 | 0.30 |
| Study 3 | 20 | 100 | 0.20 |
| Study 4 | 40 | 100 | 0.40 |

### PR — Raw proportion

App formula: yi = p = x/n,  vi = p(1−p)/n

| Label   |   yi |      vi |
|---------|-----:|--------:|
| Study 1 | 0.10 | 0.00090 |
| Study 2 | 0.30 | 0.00210 |
| Study 3 | 0.20 | 0.00160 |
| Study 4 | 0.40 | 0.00240 |

Pooled (DL): FE=0.208, RE=0.246, τ²=0.01581, I²=90.7%

### PLO — Logit proportion

App formula: yi = logit(p) = log(p/(1−p)),  vi = 1/(n·p·(1−p))

| Label   |      yi |      vi |
|---------|--------:|--------:|
| Study 1 | -2.1972 |  0.1111 |
| Study 2 | -0.8473 |  0.0476 |
| Study 3 | -1.3863 |  0.0625 |
| Study 4 | -0.4055 |  0.0417 |

Pooled (DL): FE=−0.993, RE=−1.174, τ²=0.4197, I²=87.6%

### PAS — Arcsine square-root

App formula: yi = arcsin(√p),  vi = 1/(4n)  (equal for equal n)

| Label   |    yi |     vi |
|---------|------:|-------:|
| Study 1 | 0.322 | 0.0025 |
| Study 2 | 0.580 | 0.0025 |
| Study 3 | 0.464 | 0.0025 |
| Study 4 | 0.685 | 0.0025 |

Equal vi → RE = FE = 0.513. Pooled (DL): τ²=0.02186, I²=89.7%

### PFT — Freeman-Tukey double-arcsine

App formula (half-sum, matches metafor `escalc("PFT")`):
yi = ½(arcsin(√(x/(n+1))) + arcsin(√((x+1)/(n+1)))),  vi = 1/(4(n+0.5))

Back-transform: sin²(yi), for PAS and PFT. metafor also has Miller's inversion for PFT (`transf.ipft(x, n)`), which needs a sample size; the app does not use it.

**A limit beyond the range (corrected 2026-12-25).** sin²(x) rises again below 0 and falls above π/2. Before, a limit there was mirrored back into the range: 0 of 20 with PAS gave
0.000 [0.047, 0.047]. It is now 0 or 1, as in metafor's `transf.iarcsin()`: 0.000 [0.000, 0.047]. The same holds for ZR2, whose tanh² rises again below 0. metafor's `transf.ztor2()`
is tanh² without a limit and still mirrors, so its reference values are `transf.ztor2(pmax(x, 0))`. `run-crosscheck.mjs` ("Shown PAS", "Shown PFT", "Shown ZR2") and `run-ui-numbers.mjs`
compare the shown limits. The back-transforms of all other types rise, or stay the same, everywhere; `tests.js` checks this.

| Label   |      yi |       vi |
|---------|--------:|---------:|
| Study 1 |  0.3282 | 0.002488 |
| Study 2 |  0.5818 | 0.002488 |
| Study 3 |  0.4673 | 0.002488 |
| Study 4 |  0.6857 | 0.002488 |

Equal vi → RE = FE = 0.5158. Pooled (DL): τ²=0.02110, I²=89.5%

Note: FE/RE/τ² = full-sum-values/2 or /4 algebraically; I² is scale-invariant.
Stripe 3 fix: previously used full-sum formula (yi doubled, vi ×4); generate.R block 12
now uses `escalc("PFT")` to cross-validate.

### PLN — Log proportion

App formula: yi = log(p) = log(x/n),  vi = (1−p)/(n·p)

| Label   |      yi |      vi |
|---------|--------:|--------:|
| Study 1 | -2.3026 | 0.09000 |
| Study 2 | -1.2040 | 0.02333 |
| Study 3 | -1.6094 | 0.04000 |
| Study 4 | -0.9163 | 0.01500 |

Pooled (DL): FE=−1.226, RE=−1.452, τ²=0.2051, I²=86.9%

---

## Synthetic τ² Estimator Test Dataset

Synthetic k=3 dataset with equal variances used to isolate each τ² estimator
formula. Because all vi are equal, RE = FE for any τ² value.

| Label   | yi | vi |
|---------|---:|---:|
| Study 1 |  0 |  1 |
| Study 2 |  1 |  1 |
| Study 3 |  3 |  1 |

Derived quantities (shared by all methods):
- FE = RE = (0+1+3)/3 = 4/3 ≈ 1.333
- Q = Σwi·(yi−4/3)² = (4/3)²+(1/3)²+(5/3)² = 42/9 ≈ 4.667
- df = k−1 = 2,  I² = (Q−df)/Q = 57.1%
- ΣW = 3,  c = ΣW − ΣW²/ΣW = 2  (DL denominator)

τ² per estimator (all derived analytically):

| Method | Formula                                        | τ²     |
|--------|------------------------------------------------|--------|
| DL     | (Q−df)/c = (4.667−2)/2                         | 1.333  |
| HS     | (Q−k)/ΣW = (4.667−3)/3                         | 0.5556 |
| HE     | SS_uw/(k−1) − mean(vi) = (42/9)/2 − 1         | 1.3333 |
| ML     | fixed pt: Q/(1+τ²)² = k/(1+τ²) → τ²=5/9      | 0.5556 |
| SJ     | τ²₀ = 14/9, then τ²₀·Q(τ²₀)/(k−1) = 98/69     | 1.4203 |
| REML   | Fisher scoring (analysis.js)                   | 1.333  |

Note: DL and REML give the same τ² for this equal-vi dataset.

**PM note**: For equal vi, the PM fixed-point condition Q(τ\*) = k−1 reduces to
τ\* = Σ(yi−ȳ)²/(k−1) − v = HE. A separate unequal-vi dataset is used for the PM benchmark.

---

## Synthetic τ² Test — PM (Paule-Mandel, unequal vi)

Dataset: yi=[0,1,3], vi=[0.25,0.50,1.00] (k=3, unequal vi so PM ≠ HE).

| Label   | yi | vi   |
|---------|---:|-----:|
| Study 1 |  0 | 0.25 |
| Study 2 |  1 | 0.50 |
| Study 3 |  3 | 1.00 |

Fixed-weight quantities:
- w\_FE = [4, 2, 1], W = 7
- FE = (0·4 + 1·2 + 3·1)/7 = 5/7 ≈ **0.714**
- Q = 4·(5/7)² + 2·(2/7)² + 1·(16/7)² = (100+8+256)/49 = 364/49 ≈ 7.429
- df = 2,  I² = (7.429−2)/7.429 × 100 ≈ **73.1%**

τ²\_PM — Paule-Mandel iterative estimator:

The algorithm starts at τ²=0 and updates:

> τ²\_new = max(0, τ² + (Q(τ²) − (k−1)) / W(τ²))

where weights w\_i = 1/(v\_i + τ²). The fixed point satisfies Q(τ\*) = k−1 = 2. With the unequal
variances above, this gives τ\* ≈ **1.648** (RE ≈ **1.167**). Convergence verified to tol=1e-10
in both Python and JS, and cross-checked against `metafor::rma(method="PM")`.

For the equal-vi dataset (vi=1), PM = HE = 4/3. Because that result is already covered by the
HE benchmark, a distinct dataset is required here to exercise the iterative convergence path.

---

## Synthetic Hazard Ratio Dataset (HR)

Synthetic 4-study dataset. yi = log(HR), derived from reported HR and 95% CI.
All studies have se=0.25 (vi=0.0625) by design, so RE = FE for any τ².

App formula: yi = log(hr),  vi = (log(ci_hi)−log(ci_lo))² / (2·1.96)²

| Label   |     hr | ci_lo  | ci_hi  |   yi (log) |     vi |
|---------|-------:|-------:|-------:|-----------:|-------:|
| Study 1 | 0.6065 | 0.3716 | 0.9900 |     -0.500 | 0.0625 |
| Study 2 | 0.9048 | 0.5543 | 1.4770 |     -0.100 | 0.0625 |
| Study 3 | 0.4066 | 0.2491 | 0.6637 |     -0.900 | 0.0625 |
| Study 4 | 0.7408 | 0.4538 | 1.2092 |     -0.300 | 0.0625 |

Design: yi = [−0.5, −0.1, −0.9, −0.3]; hr = exp(yi); ci_lo/hi = exp(yi ∓ 1.96·0.25)

Pooled (DL):
- FE = RE = (−0.5−0.1−0.9−0.3)/4 = −0.450  (equal vi → RE = FE)
- Q  = 16·(0.05²+0.35²+0.45²+0.15²) = 5.600
- c  = 64 − 16 = 48
- τ² = (5.6−3)/48 = 0.054,  I² = (5.6−3)/5.6 = 46.4%

---

## Synthetic Incidence Rate Datasets (IRR and IR)

### IRR — Incidence rate ratio

Synthetic 4-study dataset. t1=t2=100 for all studies so yi = log(x1/x2).

App formula: yi = log((x1/t1)/(x2/t2)),  vi = 1/x1 + 1/x2

| Label   |  x1 |  t1 |  x2 |  t2 |      yi |      vi |
|---------|----:|----:|----:|----:|--------:|--------:|
| Study 1 |   5 | 100 |  20 | 100 | -1.3863 | 0.25000 |
| Study 2 |  18 | 100 |  20 | 100 | -0.1054 | 0.10556 |
| Study 3 |   8 | 100 |  20 | 100 | -0.9163 | 0.17500 |
| Study 4 |  14 | 100 |  20 | 100 | -0.3567 | 0.12143 |

Pooled (DL): FE=−0.537, RE=−0.605, τ²=0.138, I²=47.7%

### IR — Incidence rate (log)

Synthetic 4-study dataset with varying exposure times.

App formula: yi = log(x/t),  vi = 1/x

| Label   |   x |   t |      yi |    vi |
|---------|----:|----:|--------:|------:|
| Study 1 |  10 | 200 | -2.9957 | 0.100 |
| Study 2 |  25 | 300 | -2.4849 | 0.040 |
| Study 3 |   5 | 400 | -4.3820 | 0.200 |
| Study 4 |  20 | 250 | -2.5257 | 0.050 |

Pooled (DL): FE=−2.742, RE=−2.997, τ²=0.335, I²=82.0%

---

## Normand 1999 Specialist Arm (MN and MNLN benchmarks)

Single-group data reused from the two-group Normand 1999 dataset above.
The specialist-arm columns (m1i, sd1i, n1i) are treated as a single-group
measurement to benchmark the MN (raw mean) and MNLN (log mean) effect types.

| Label              |  m  |  sd |   n |
|--------------------|----:|----:|----:|
| Edinburgh          |  55 |  47 | 155 |
| Orpington-Mild     |  27 |   7 |  31 |
| Orpington-Moderate |  64 |  17 |  75 |
| Orpington-Severe   |  66 |  20 |  18 |
| Montreal-Home      |  14 |   8 |   8 |
| Montreal-Transfer  |  19 |   7 |  57 |
| Newcastle          |  52 |  45 |  34 |
| Umea               |  21 |  16 | 110 |
| Uppsala            |  30 |  27 |  60 |

### Specialist arm as MN (raw mean)

App formula: yi = m,  vi = sd²/n

| Label              |    yi |      vi |
|--------------------|------:|--------:|
| Edinburgh          |  55.0 | 14.2516 |
| Orpington-Mild     |  27.0 |  1.5806 |
| Orpington-Moderate |  64.0 |  3.8533 |
| Orpington-Severe   |  66.0 | 22.2222 |
| Montreal-Home      |  14.0 |  8.0000 |
| Montreal-Transfer  |  19.0 |  0.8596 |
| Newcastle          |  52.0 | 59.5588 |
| Umea               |  21.0 |  2.3273 |
| Uppsala            |  30.0 | 12.1500 |

Pooled (REML): FE=27.170, RE=38.325, τ²=408.928, I²=98.67%

Note: The very large τ² reflects genuine heterogeneity in stroke severity and
patient mix across the nine specialist units, not a computation error.
Montreal-Home (n=8) has the smallest weight and triggers a soft warning (n < 10)
but is not excluded.

### Specialist arm as MNLN (log mean)

App formula: yi = log(m),  vi = sd²/(n·m²)   [delta method for log(μ)]

| Label              |      yi |      vi |
|--------------------|--------:|--------:|
| Edinburgh          |  4.0073 | 0.00471 |
| Orpington-Mild     |  3.2958 | 0.00217 |
| Orpington-Moderate |  4.1589 | 0.00094 |
| Orpington-Severe   |  4.1897 | 0.00510 |
| Montreal-Home      |  2.6391 | 0.04082 |
| Montreal-Transfer  |  2.9444 | 0.00238 |
| Newcastle          |  3.9512 | 0.02203 |
| Umea               |  3.0445 | 0.00528 |
| Uppsala            |  3.4012 | 0.01350 |

Pooled (REML): FE=3.694, RE=3.523, τ²=0.316, I²=98.90%

Back-transformed RE: exp(3.523) ≈ 33.9 days (geometric mean length of stay).

---

## Synthetic Variability Dataset (CVR and VR benchmarks)

Synthetic 5-study dataset matching the profiles.js exampleData for the CVR and
VR effect types. All studies satisfy the soft-warning thresholds (n ≥ 28, CV < 1,
SD ratio < 4, means > 0).

| Label   |   m1 |  sd1 |  n1 |   m2 |  sd2 |  n2 |
|---------|-----:|-----:|----:|-----:|-----:|----:|
| Study 1 | 25.0 |  6.2 |  40 | 24.8 |  3.5 |  38 |
| Study 2 | 30.1 |  9.0 |  55 | 29.7 |  4.8 |  52 |
| Study 3 | 18.5 |  5.1 |  30 | 19.0 |  3.0 |  28 |
| Study 4 | 42.0 | 11.5 |  70 | 40.5 |  6.2 |  68 |
| Study 5 | 22.3 |  7.8 |  45 | 23.1 |  4.9 |  43 |

### CVR — Coefficient of variation ratio (log scale)

App formula: cv1 = sd1/m1,  cv2 = sd2/m2
yi = log(cv1/cv2) + 1/(2(n1−1)) − 1/(2(n2−1)) − ½[cv1²/n1 − cv2²/n2]
vi = 1/(2(n1−1)) + cv1²/n1 + 1/(2(n2−1)) + cv2²/n2

| Label   |  cv1   |  cv2   |      yi |      vi |
|---------|-------:|-------:|--------:|--------:|
| Study 1 | 0.2480 | 0.1411 |  0.5626 | 0.02840 |
| Study 2 | 0.2990 | 0.1616 |  0.6141 | 0.02119 |
| Study 3 | 0.2757 | 0.1579 |  0.5552 | 0.03918 |
| Study 4 | 0.2738 | 0.1531 |  0.5809 | 0.01613 |
| Study 5 | 0.3498 | 0.2121 |  0.4988 | 0.02703 |

Pooled (DL): FE=RE=0.567, τ²=0.000, I²=0.0%

Back-transformed: exp(0.567) ≈ 1.76 — group 1 has ~76% higher CV than group 2.
τ²=0 because all five log-CVR values cluster tightly around 0.57.

### VR — Variability ratio (log SD ratio)

The VR benchmark uses the separate profiles.js VR exampleData, which differs
from the CVR table above (only sd and n are needed; means are irrelevant for VR).

App formula: yi = log(sd1/sd2),  vi = 1/(2(n1−1)) + 1/(2(n2−1))

| Label   |  sd1 |  n1 |  sd2 |  n2 |      yi |      vi |
|---------|-----:|----:|-----:|----:|--------:|--------:|
| Study 1 |  4.2 |  40 |  2.8 |  38 |  0.4055 | 0.02633 |
| Study 2 |  5.5 |  55 |  3.2 |  52 |  0.5416 | 0.01906 |
| Study 3 |  3.8 |  30 |  2.5 |  28 |  0.4187 | 0.03576 |
| Study 4 |  6.1 |  70 |  4.0 |  68 |  0.4220 | 0.01471 |
| Study 5 |  4.9 |  45 |  3.5 |  43 |  0.3365 | 0.02327 |

Pooled (DL): FE=RE=0.430, τ²=0.000, I²=0.0%

Note: vi_VR = vi_CVR − cv1²/n1 − cv2²/n2; the CV² terms drop out when means
are not part of the formula. The n values (40/38, 55/52, 30/28, 70/68, 45/43)
are shared between the two exampleData tables.

---

## Synthetic Generalised Odds Ratio Dataset (GOR benchmark)

Synthetic 4-study dataset with 3 ordered categories per study.
Group 1 (treatment) skews toward higher categories; group 2 (control) skews
toward lower categories, producing a consistent positive log-GOR.

| Label   | counts1 (group 1) | counts2 (group 2) |
|---------|-------------------|-------------------|
| Study 1 | 15, 20, 35        | 30, 25, 15        |
| Study 2 | 10, 25, 40        | 25, 30, 20        |
| Study 3 | 20, 30, 30        | 35, 30, 15        |
| Study 4 | 12, 18, 40        | 28, 32, 20        |

### GOR algorithm (gorFromCounts in utils.js)

Let p1[j] = c1[j]/N1 and p2[j] = c2[j]/N2 where N1=Σc1, N2=Σc2.

Define:
- L2[j] = P(Y₂ < j) = Σ_{i<j} p2[i]   (strict left CDF of group 2)
- H2[j] = P(Y₂ > j) = Σ_{i>j} p2[i]   (strict right tail of group 2)

Concordant and discordant probabilities:
- θ = P(Y₁ > Y₂) = Σⱼ p1[j]·L2[j]
- φ = P(Y₁ < Y₂) = Σⱼ p1[j]·H2[j]

Effect size: yi = log(θ/φ)

Variance (delta method):
- Group 1 contribution: V1θ = Σⱼ p1[j]·(L2[j]−θ)²/N1 ;  V1φ, Cov1 similarly
- Group 2 contribution: V2θ = Σₖ p2[k]·(P1gt[k]−θ)²/N2 ;  V2φ, Cov2 similarly
  where P1gt[k] = P(Y₁ > k) = Σ_{i>k} p1[i]
- vi = (V1θ+V2θ)/θ² + (V1φ+V2φ)/φ² − 2(Cov1+Cov2)/(θ·φ)

**Independent check (2026-12-23).** metafor has no such measure, so yi and vi are compared with the R package `genodds`
(`scripts/gor_genodds.R`; block 31 and `crosscheck.R`). They agree within rounding error on random tables with 2 to 7 categories.

- `genodds` treats the whole table as one multinomial sample, the app each group as its own. The variance of log(θ/φ) is the same
  either way, because the mean of L2/θ − H2/φ is 0 within each group.
- `ties = "drop"` is this ratio (Agresti 1980). The default of `genodds`, `"split"`, counts ties half for each group, which gives
  a ratio closer to 1. Such published values are not comparable.
- `genodds` compares its second group with its first; the app group 1 with group 2.
- With two categories the ratio is the odds ratio, and yi and vi are those of metafor's `escalc("OR")`.
- If θ or φ is 0, the app excludes the study; no correction is applied.

### Per-study GOR values

| Label   |    θ    |    φ    |      yi |      vi |
|---------|--------:|--------:|--------:|--------:|
| Study 1 | 0.5153  | 0.1837  |  1.0316 | 0.08381 |
| Study 2 | 0.5022  | 0.1778  |  1.0385 | 0.08152 |
| Study 3 | 0.4688  | 0.2109  |  0.7985 | 0.07159 |
| Study 4 | 0.5186  | 0.1757  |  1.0822 | 0.08248 |

Pooled (DL): FE=RE=0.981, τ²=0.000, I²=0.0%

Back-transformed: exp(0.981) ≈ 2.67 — the treatment group has about 2.7× higher
odds of scoring in a higher category than the control group.
τ²=0 because the log-GOR values are highly consistent across the four studies.

---

## Synthetic Partial Correlation Dataset (PCOR and ZPCOR benchmarks)

Synthetic 5-study dataset matching the profiles.js exampleData for both PCOR
and ZPCOR (the two types share identical input rows). All studies satisfy the
minimum-n requirements (n ≥ p+3 for PCOR, n ≥ p+4 for ZPCOR).

| Label   |    r |   n | p |
|---------|-----:|----:|---|
| Study 1 | 0.45 |  80 | 2 |
| Study 2 | 0.38 |  65 | 2 |
| Study 3 | 0.52 | 110 | 3 |
| Study 4 | 0.31 |  90 | 2 |
| Study 5 | 0.47 | 130 | 4 |

### PCOR — Raw partial correlation

App formula: yi = r,  vi = (1−r²)² / (n−p−1)

The denominator n−p−1 generalises the COR formula (which uses n−1) by
subtracting the number of covariates p. When p=0 the two formulas are
identical up to a factor of (n−1) vs (n−1), so PCOR reduces to COR exactly.

| Label   |   yi   |      vi |
|---------|-------:|--------:|
| Study 1 | 0.4500 | 0.00826 |
| Study 2 | 0.3800 | 0.01181 |
| Study 3 | 0.5200 | 0.00502 |
| Study 4 | 0.3100 | 0.00939 |
| Study 5 | 0.4700 | 0.00486 |

Pooled (DL): FE=RE=0.446, τ²=0.000, I²=0.0%

Note: Q=3.55 < df=4 so DL τ² floors to zero. The studies are deliberately
homogeneous — all partial correlations cluster near 0.43–0.52.

### ZPCOR — Fisher-z partial correlation

App formula: yi = atanh(r),  vi = 1/(n−p−3)

The denominator n−p−3 generalises the ZCOR formula (which uses n−3). When
p=0, ZPCOR reduces to ZCOR exactly. Back-transform: tanh(yi) → r scale.

| Label   | yi (z) |      vi |
|---------|-------:|--------:|
| Study 1 | 0.4847 | 0.01333 |
| Study 2 | 0.4001 | 0.01667 |
| Study 3 | 0.5763 | 0.00962 |
| Study 4 | 0.3205 | 0.01176 |
| Study 5 | 0.5101 | 0.00813 |

Pooled (DL): FE=RE=0.4704, τ²=0.000, I²=0.0%

Back-transformed pooled RE: tanh(0.4704) ≈ 0.4385

Note: vi = 1/(n−p−3) values:
- Study 1: 1/(80−2−3) = 1/75
- Study 2: 1/(65−2−3) = 1/60
- Study 3: 1/(110−3−3) = 1/104
- Study 4: 1/(90−2−3) = 1/85
- Study 5: 1/(130−4−3) = 1/123

---

## Heterogeneous Partial Correlation Dataset (Blocks 40–41, PCOR/ZPCOR, τ²>0)

A second 5-study dataset designed to produce τ²>0 with clear separation between FE
and RE estimates. Large-n studies have small r (precise, low effect); small-n studies
have large r (imprecise, high effect). This anti-correlation between precision and
effect size is a common pattern in publication-biased literatures and ensures the two
estimators diverge.

| Label   |    r |   n | p |
|---------|-----:|----:|---|
| Study 1 | 0.10 | 300 | 2 |
| Study 2 | 0.15 | 250 | 1 |
| Study 3 | 0.70 |  50 | 3 |
| Study 4 | 0.75 |  40 | 2 |
| Study 5 | 0.65 |  45 | 3 |

### Block 40 — PCOR heterogeneous (REML)

yi = r,  vi = (1−r²)² / (n−p−1)

| Label   |     yi |       vi |
|---------|-------:|---------:|
| Study 1 | 0.1000 | 0.003300 |
| Study 2 | 0.1500 | 0.003853 |
| Study 3 | 0.7000 | 0.005654 |
| Study 4 | 0.7500 | 0.005173 |
| Study 5 | 0.6500 | 0.008134 |

Pooled (REML): FE=0.396, RE=0.467, τ²=0.0970, I²=95.6%

RE (0.467) > FE (0.396) because REML down-weights the large-n precise studies
(which drive FE toward small r) and up-weights the small-n imprecise studies (which
have large r). Both estimates remain on the raw r scale.

### Block 41 — ZPCOR heterogeneous (REML)

yi = atanh(r),  vi = 1/(n−p−3)

| Label   |   yi (z) |       vi |
|---------|---------:|---------:|
| Study 1 |   0.1003 | 0.003390 |
| Study 2 |   0.1511 | 0.004065 |
| Study 3 |   0.8673 | 0.022727 |
| Study 4 |   0.9730 | 0.028571 |
| Study 5 |   0.7753 | 0.025641 |

Pooled (REML): FE=0.257, RE=0.551, τ²=0.1624, I²=92.7%

The Fisher-z transformation amplifies the FE/RE gap relative to raw PCOR
(|RE−FE|=0.294 vs 0.071) because z-scale vi values grow rapidly with |r|,
giving the large-r small-n studies even less FE weight on the z scale.
Back-transform of RE: tanh(0.551) ≈ 0.503.

`generate.R` Blocks 40–41 reproduce these values via `rma(method="REML")` in metafor.

---

## Synthetic Tetrachoric Correlation Dataset (RTET benchmark)

Synthetic 4-study dataset matching the profiles.js RTET exampleData. Each
study contributes a 2×2 contingency table of binary traits. All four tables
show a strong positive latent correlation (rho ≈ 0.65–0.81) with no zero
cells, so no continuity correction is applied.

| Label   |  a |  b |  c |  d |   N |
|---------|----|----|----|----|----|
| Study 1 | 40 | 10 | 10 | 40 | 100 |
| Study 2 | 30 | 15 | 12 | 43 | 100 |
| Study 3 | 25 |  8 |  9 | 38 |  80 |
| Study 4 | 35 | 12 | 11 | 42 | 100 |

### Tetrachoric correlation algorithm (tetrachoricFromCounts in utils.js)

The tetrachoric correlation ρ is the latent Pearson correlation that would
produce the observed 2×2 table under a bivariate normal model.

**Step 1 — Marginal thresholds**

Let N = a+b+c+d, p_row = (a+b)/N, p_col = (a+c)/N, p11 = a/N.
Convert marginal proportions to normal quantiles:
h = Φ⁻¹(p_row),  k = Φ⁻¹(p_col)

**Step 2 — Solve for ρ**

Find ρ ∈ (−1, 1) such that:  Φ₂(h, k; ρ) = p11

where Φ₂(h,k;ρ) is the standard bivariate normal CDF. Rows and columns are first exchanged so that ρ ≥ 0 and b ≤ c. The equation is
then the same as P(X < h, Y > k) = b/N, which is Pearson's integral from ρ to 1. With t = cos θ:

    P(X < h, Y > k) = (1/2π) ∫₀^arccos ρ exp(−(k−h)²/(2 sin²θ) − hk/(1 + cos θ)) dθ

The integrand is evaluated with 20-point Gauss-Legendre on pieces that become shorter towards θ = 0, and the root is found for the angle
arccos ρ. Φ and Φ⁻¹ are to about 1e-15 here. Every table with counts above 0 has one solution.

**Step 3 — Delta-method variance**

Let φ₂ be the bivariate normal density at (h, k; ρ), A = Φ((k − ρh)/√(1−ρ²)), B = Φ((h − ρk)/√(1−ρ²)),
and g₁₁ = 1 − A − B, g₁₂ = −A, g₂₁ = −B, g₂₂ = 0. Then

    vi = [Σ pᵢⱼgᵢⱼ² − (Σ pᵢⱼgᵢⱼ)²] / (N · φ₂²)

This is the variance of the maximum-likelihood estimate with estimated thresholds, as in metafor.

**Bug fixed 2026-12-23.** The app used √(p₁₁p₁₂p₂₁p₂₂) / (N·φ₂²), which is not the delta-method variance
and was up to 2.1 times too large. The formula used before 2026-05-25 was also wrong.

**Bug fixed 2026-12-25: |ρ| close to 1.** Φ₂ came from 20 points on [0, ρ], which miss the peak of the density near ±1, and from an
approximation of Φ with an error of 1.5e-7. The equations have not changed. The exact root and the variance come from
`scripts/tetrachoric_exact.R` (another integral; the variance from numerical derivatives of the root, without a formula):

| a, b, c, d | ρ before | ρ now = exact | ρ metafor | vi before | vi now = exact | vi metafor |
|---|---:|---:|---:|---:|---:|---:|
| 100, 1, 1, 100 | .999952 | .999516282 | .999516259 | 4.6e-8 | 4.633e-7 | 2.855e-6 |
| 100, 1, 2, 97 | .999222 | .998968991 | .998969409 | 1.126e-6 | 1.465e-6 | 2.349e-5 |
| 90, 10, 1, 99 | .992140 | .992148341 | .992148728 | 3.388e-5 | 3.386e-5 | 3.204e-5 |
| 500, 3, 4, 480 | left out | .999754867 | .999755301 | left out | 3.438e-8 | 5.655e-7 |
| 45, 5, 10, 40 | .898146 | .898145659 | .898147649 | 2.4022e-3 | 2.4022e-3 | 2.4015e-3 |

In 2026 random tables (N = 10 to 1e6, |ρ| up to .9999) the app is within 2e-12 of the exact ρ and within 5e-9 of the exact variance
(relative). Before, ρ was off by more than 0.1 SE in 78 of them, the variance by more than 10% in 60, and 34 were left out.

**metafor differs near ±1.** Its ρ comes from an optimiser and was within 4e-5 of the exact root up to |ρ| = .999. Above that it can be
wrong (1.0565 for 343, 1, 3, 431, where the exact ρ is .999889), because its likelihood is cut off. Its
variance comes from second differences with a step of 0.001 in ρ, which is too large if 1 − |ρ| is not much larger than that. In the same random tables:

| \|ρ\| | metafor's vi / exact vi |
|---|---|
| below .9 | .9995 to 1.0005 |
| .9 to .97 | .996 to 1.0002 |
| .97 to .99 | .97 to .999 |
| .99 to .999 | .18 to 1.6, sometimes missing |
| .999 to .9999 | 1.8 to 35, sometimes missing |

With steps of 2% of 1 − |ρ|, metafor's own likelihood gives the app's variance: 4.628e-7 for the first table, 3.434e-8 for the fourth.

**Limits.** A variance below 1e-8 is raised to 1e-8 (`MIN_VAR`), as for every effect type. That happens here if 2(1 − |ρ|)/√(b + c) is below about 1e-4
(for ρ > 0 and equal margins), such as 1e6, 1, 1, 1e6. A table is refused only if the nearest number to ρ is ±1, such as 1e9, 1, 1, 1e9.

The four studies of the benchmark:

| Label   | p_row  | p_col  |      h |      k |      rho |       vi |
|---------|-------:|-------:|-------:|-------:|---------:|---------:|
| Study 1 | 0.5000 | 0.5000 |  0.000 |  0.000 | 0.809018 | 0.005455 |
| Study 2 | 0.4500 | 0.4200 | -0.126 | -0.202 | 0.654514 | 0.011386 |
| Study 3 | 0.4125 | 0.4250 | -0.221 | -0.189 | 0.776541 | 0.008517 |
| Study 4 | 0.4700 | 0.4600 | -0.075 | -0.100 | 0.748453 | 0.007741 |

Pooled (DL): FE=RE=0.760, τ²=0.000, I²=0.0%

Back-transformed: identity (RTET is already on the correlation scale).
τ²=0 because all four studies show consistent strong latent correlation.

---

## CI Method Benchmarks

Three alternative CI methods — Knapp-Hartung (KH), t-distribution (t), and
profile likelihood (PL) — are benchmarked against the same 5-study synthetic
log-RR dataset. The normal/Wald CI (the implicit default for all earlier
benchmarks) is shown for reference but is not a separate benchmark entry.

### Synthetic CI Benchmark Dataset (5 studies, log-RR)

2×2 table columns: a/b = events/non-events in group 1; c/d = events/non-events in group 2.

| Label   |  a |  b |  c |  d |
|---------|----|----|----|-----|
| Study 1 | 15 | 85 | 30 | 70 |
| Study 2 | 20 | 80 | 25 | 75 |
| Study 3 | 10 | 90 | 35 | 65 |
| Study 4 | 25 | 75 | 20 | 80 |
| Study 5 | 12 | 88 | 28 | 72 |

**Per-study log-RR** (yi = log(p₁/p₂), vi = 1/a − 1/n₁ + 1/c − 1/n₂)

| Label   |      yi |      vi |
|---------|--------:|--------:|
| Study 1 | −0.6931 |  0.0800 |
| Study 2 | −0.2231 |  0.0700 |
| Study 3 | −1.2528 |  0.1086 |
| Study 4 | +0.2231 |  0.0700 |
| Study 5 | −0.8473 |  0.0990 |

Fixed-effect pooled: FE = −0.476, Q = 15.39, df = 4, I² = 74.1%

---

### Benchmark 35 — KH (Knapp-Hartung, DL)

**Method**: DL τ², Knapp-Hartung variance adjustment, t_{k−1} critical value.

**Algorithm**
1. Compute DL τ²: c = W − Σwᵢ²/W, τ² = max(0, (Q−(k−1))/c)
2. RE weights: wᵢ = 1/(vᵢ + τ²), W = Σwᵢ, RE = Σwᵢyᵢ/W
3. KH variance: varKH = Σwᵢ(yᵢ−RE)² / ((k−1)·W)
4. seRE = √varKH (replaces the standard √(1/W))
5. crit = t_{k−1, 0.975} = t_{4, 0.975} = 2.7764
6. CI = RE ± crit · seRE

**Computed values**

| Quantity   | Value     |
|------------|----------:|
| τ² (DL)  |   0.2385  |
| RE         |  −0.5364  |
| seRE (KH)  |   0.2552  |
| seRE (base)|   0.2543  |
| crit       |   2.7764  |
| ciLow      |  −1.245   |
| ciHigh     |   0.172   |

R reference: `rma(yi, vi, data=esc, method="DL", test="knha")`

---

### Benchmark 36 — t (t-distribution, DL)

**Method**: DL τ², standard seRE = √(1/W), t_{k−1} critical value (no KH variance inflation).

**Algorithm**
Steps 1–2 identical to KH. Then:

3. seRE = √(1/W)  (standard, not KH-adjusted)
4. crit = t_{k−1, 0.975} = 2.7764
5. CI = RE ± crit · seRE

**Computed values**

| Quantity   | Value     |
|------------|----------:|
| τ² (DL)  |   0.2385  |
| RE         |  −0.5364  |
| seRE       |   0.2543  |
| crit       |   2.7764  |
| ciLow      |  −1.242   |
| ciHigh     |   0.170   |

**Contrast with KH**: seRE_KH = 0.2552 vs seRE_base = 0.2543 — nearly equal here
because this dataset's weighted residuals happen to be close to the standard error.
The KH adjustment will differ more when studies are highly discrepant.

R reference: `rma(yi, vi, data=esc, method="DL", test="t")`

---

### Benchmark 37 — PL (Profile Likelihood, REML)

**Method**: REML τ² for point estimate; CI bounds invert the profile log-likelihood
using ML internally (Wald seRE/stat/pval remain REML-based).

**Algorithm**
1. Compute REML τ² (Fisher scoring with leverage correction) → τ²_REML
2. RE point estimate uses REML weights (as normal)
3. For CI bounds, compute ML τ² and muHat_ML separately:
   - logLik(μ, τ²) = −½ Σ[log(2π(vᵢ+τ²)) + (yᵢ−μ)²/(vᵢ+τ²)]
   - lMax = logLik(muHat_ML, τ²_ML)
   - cutoff = χ²_{1, 0.95}/2 = 3.8415/2 = 1.9207
   - profileTau2(μ): bisect τ² satisfying Σ(yᵢ−μ)²/(vᵢ+τ²)² = Σ1/(vᵢ+τ²)
   - Bisect μ where logLik(μ, profileTau2(μ)) = lMax − cutoff

**Computed values**

| Quantity         | Value     |
|------------------|----------:|
| τ² (REML)      |   0.2405  |
| RE (REML)        |  −0.5365  |
| τ² (ML)        |   0.1751  |
| muHat (ML)       |  −0.5310  |
| lMax             |  −3.7343  |
| cutoff           |   1.9207  |
| ciLow  (PL)      |  −1.095   |
| ciHigh (PL)      |   0.003   |

**Contrast with t/KH**: PL bounds are asymmetric relative to RE (lower bound is
−0.558 from RE; upper bound is +0.540 from RE) compared to the symmetric ±0.706
of the t CI. This reflects the asymmetric likelihood surface when τ² is near zero
on one side of the mean.

R reference: `rma(yi, vi, data=esc, method="REML")` then `confint(res)`
(metafor's `confint` returns profile likelihood CIs for the overall mean).

---

### CI comparison across methods (same dataset)

| Method  | tauMethod | RE     | seRE   | crit  | ciLow  | ciHigh | Width  |
|---------|-----------|-------:|-------:|------:|-------:|-------:|-------:|
| normal  | DL        | −0.536 | 0.2543 | 1.960 | −1.035 | −0.038 | 0.997  |
| t       | DL        | −0.536 | 0.2543 | 2.776 | −1.242 |  0.170 | 1.412  |
| KH      | DL        | −0.536 | 0.2552 | 2.776 | −1.245 |  0.172 | 1.417  |
| PL      | REML      | −0.537 | 0.2551 | 1.960 | −1.095 |  0.003 | 1.098  |

The normal CI excludes zero (upper bound −0.038) while t, KH, and PL all include
zero. PL is narrower than t/KH because the profile likelihood accounts for
uncertainty in τ² directly rather than multiplying seRE by a larger critical value.

---

## Publication Bias Benchmarks (Phase 6)

One benchmark entry: BCG Vaccine, 13 studies, log OR (DL). All seven publication
bias / small-study-effects tests are exercised on this single dataset.

### Dataset: BCG Vaccine log OR (13 studies)

Source: Colditz et al. (1994) JAMA 271:698–702. `dat.bcg` in metafor.
Same 13 two-by-two tables used in the OR, RR, and RD benchmarks above.
Effect measure: log(OR) = ln(ad/bc),  vi = 1/a + 1/b + 1/c + 1/d.

| Study                    |   a |      b |   c |      d |      yi |      vi |
|--------------------------|----:|-------:|----:|-------:|--------:|--------:|
| Aronson 1948             |   4 |    119 |  11 |    128 | −0.9387 | 0.35713 |
| Ferguson & Simes 1949    |   6 |    300 |  29 |    274 | −1.6662 | 0.20813 |
| Rosenthal 1960           |   3 |    228 |  11 |    209 | −1.3863 | 0.43341 |
| Hart & Sutherland 1977   |  62 |  13536 | 248 |  12619 | −1.4564 | 0.02031 |
| Frimodt-Moller 1973      |  33 |   5036 |  47 |   5761 | −0.2191 | 0.05195 |
| Stein & Aronson 1953     | 180 |   1361 | 372 |   1079 | −0.9581 | 0.00991 |
| Vandiviere 1973          |   8 |   2537 |  10 |    619 | −1.6338 | 0.22701 |
| TPT Madras 1980          | 505 |  87886 | 499 |  87892 |  0.0120 | 0.00401 |
| Coetzee & Berjak 1968    |  29 |   7470 |  45 |   7232 | −0.4717 | 0.05698 |
| Rosenthal 1961           |  17 |   1699 |  65 |   1600 | −1.4012 | 0.07542 |
| Comstock 1974            | 186 |  50448 | 141 |  27197 | −0.3408 | 0.01253 |
| Comstock & Webster 1969  |   5 |   2493 |   3 |   2338 |  0.4466 | 0.53416 |
| Comstock 1976            |  27 |  16886 |  29 |  17825 | −0.0173 | 0.07164 |

Pooled (DL): FE = −0.436, RE = −0.436, τ² = 0.269, I² = 92.3%.

---

### Benchmark PB-1: Begg's rank correlation test

**Algorithm** (Begg & Mazumdar 1994):
1. Standardise each effect: tᵢ = (yᵢ − μ̂_FE) / √(vᵢ − 1/Σwⱼ)
2. S = Σ_{i<j} sign(tᵢ − tⱼ) · sign(vᵢ − vⱼ);  τ_b = S / (k(k−1)/2) without ties
3. p is exact (Kendall's distribution) without ties and k < 50, otherwise from z = S / √Var(S)

Reference: metafor `ranktest()`. For the 13 BCG studies: S = 2, τ_b = 0.0256, z = 0.122, p = 0.952.

**Bug fixed 2026-12-23.** The app ranked raw yᵢ, on the argument that the adjustment cancels in every
pairwise comparison. Only the centring cancels; dividing by each study's own SE changes the ranking. It
gave τ_b = −0.128, p = 0.583 here.

-----------|--------:|
| S         | −10     |
| τ_b       | −0.128  |
| z         | −0.549  |
| p         |  0.583  |

---

### Benchmark PB-2: Egger's test

**Algorithm** (Egger et al. 1997):
OLS regression of Zᵢ = yᵢ/SEᵢ on Xᵢ = 1/SEᵢ (precision).

- slope     = Cov(X,Z)/Var(X)
- intercept = mean(Z) − slope·mean(X)
- s² = RSS/(k−2),  SE(intercept) = s·√(1/k + mean(X)²/Σ(Xᵢ−mean(X))²)
- t = intercept / SE(intercept),  p = 2·t_{k−2}(−|t|)

**Derivation** (k=13, df=11):

mean(X) = 12.038,  mean(Z) = −2.475

Cov(X,Z) = −23.90 / 169.65 = −0.1409  (slope denominator Σ(Xᵢ−mean(X))²)

Wait — computed directly:
slope = −0.1571,  intercept = −2.3453

RSS = 56.33,  s = √(56.33/11) = 2.262
SE(intercept) = 2.262·√(1/13 + 12.038²/169.65) = 1.557
t = −2.3453/1.557 = −1.507,  p = 0.160  (df=11)

| Statistic | Value   |
|-----------|--------:|
| intercept | −2.345  |
| slope     | −0.157  |
| t         | −1.507  |
| p         |  0.160  |

The intercept (−2.345) measures funnel asymmetry; a non-zero intercept suggests
small-study effects. Here p=0.160 does not reach the conventional 0.10 threshold.

---

### Egger synthetic unit-test dataset (k=4)

A minimal hand-calculable dataset where **all OLS intermediate quantities are exact**
(no rounding at any step). Designed so that X = 1/SE and Z = yi/SE are small integers.

| Study | yi   | SE  | X = 1/SE | Z = yi/SE |
|-------|------|-----|----------|-----------|
| S1    | −1.0 | 0.5 | 2        | −2        |
| S2    | −1.0 | 1.0 | 1        | −1        |
| S3    | −0.5 | 0.5 | 2        | −1        |
| S4    |  1.0 | 1.0 | 1        |  1        |

**OLS derivation (exact):**

- mean(X) = 1.5,  mean(Z) = −0.75
- num = Σ(Xᵢ−1.5)(Zᵢ+0.75) = (0.5)(−1.25) + (−0.5)(−0.25) + (0.5)(−0.25) + (−0.5)(1.75) = **−1.5**
- den = Σ(Xᵢ−1.5)² = 0.25+0.25+0.25+0.25 = **1.0**
- **slope** = −1.5 / 1.0 = **−1.5** (exact)
- **intercept** = −0.75 − (−1.5)(1.5) = **1.5** (exact)
- Fitted values: [−1.5, 0, −1.5, 0] for X=[2,1,2,1]
- Residuals: [−0.5, −1, 0.5, 1]
- RSS = 0.25 + 1 + 0.25 + 1 = **2.5** (exact),  df = 2
- σ² = 2.5/2 = 1.25
- SE(intercept) = √(1.25 · (1/4 + 1.5²/1.0)) = √(1.25 · 2.5) = **√3.125** ≈ 1.76777
- **t** = 1.5 / √3.125 = 3/(2√3.125) ≈ **0.84853**,  df = 2
- **p** = 2·(1 − t₂(|t|)) ≈ **0.48550** (exact via closed form for df=2: p = 1 − |t|/√(t²+2))

All values confirmed against `eggerTest()` to floating-point precision (< 2×10⁻¹⁶).
Note: this dataset is **symmetric** (p≈0.49 ≫ 0.10) — it tests the regression mechanics,
not asymmetry detection. The BCG benchmark (p=0.160) remains the primary asymmetry test.

---

### Synthetic asymmetric funnel (k=6, PUB_BIAS_BENCHMARKS entry 2)

A second benchmark designed to exercise the **significant-asymmetry path** (p < 0.05).
Data follow a small-study-effect pattern: imprecise studies have disproportionately large
effects, as expected under publication bias.

| Study | yi   | vi     | SE   |
|-------|------|--------|------|
| S1    | −0.1 | 0.0400 | 0.20 |
| S2    |  0.3 | 0.0900 | 0.30 |
| S3    |  0.1 | 0.0225 | 0.15 |
| S4    |  0.9 | 0.3600 | 0.60 |
| S5    |  1.4 | 0.6400 | 0.80 |
| S6    |  0.5 | 0.1600 | 0.40 |

**Egger test output** (verified by `eggerTest()` to floating-point precision):

| Statistic | Value    |
|-----------|--------:|
| intercept |  1.917  |
| slope     | −0.286  |
| se        |  0.504  |
| t         |  3.804  |
| df        |  4      |
| p         |  0.019  |

The intercept (1.917) is substantially positive and statistically significant (p=0.019 < 0.05),
confirming asymmetry. The `generate.R` Block 39 (`regtest(rma(..., method="FE"), model="lm")`)
will reproduce these values when R/metafor is available.

---

### Benchmark PB-3: FAT-PET test

**Algorithm** (Stanley & Doucouliagos 2014 / Egger family):
WLS regression of yᵢ on SEᵢ with weights wᵢ = 1/vᵢ.

- PET (Precision Effect Test): intercept β₀ ≈ true effect size (at SE=0)
- FAT (Funnel Asymmetry Test): slope β₁ ≈ bias indicator

This is a re-parametrisation of Egger's regression:
FAT-PET intercept = Egger slope = −0.157 (PET estimate)
FAT-PET slope     = Egger intercept = −2.345 (FAT / bias)

**Derivation** (k=13, df=11):

WLS design: X = [1, SEᵢ], w = 1/vᵢ

intercept = −0.1571  (PET; p = 0.521 → effect not significant)
slope     = −2.3453  (FAT; p = 0.160 → asymmetry not significant)

| Statistic    | Value   |
|--------------|--------:|
| intercept    | −0.157  |
| interceptP   |  0.521  |
| slope        | −2.345  |
| slopeP       |  0.160  |

---

### Benchmark PB-3b: PET-PEESE (petPeeseTest)

**Algorithm** (Stanley & Doucouliagos 2014; Stanley 2008):

Stage 1 — FAT-PET (identical to `fatPetTest`): WLS of yᵢ on SEᵢ, weights 1/vᵢ.
If the intercept (PET) is significant at 10% one-sided → `usePeese = true`. This is the rule recommended by Stanley, Doucouliagos & Ioannidis
(2017, section 3) and Stanley (2017, Soc Psychol Personal Sci 8:581: H₀: β₀ ≤ 0 at 10%). They assume positive effects; the app tests in the
direction of the fixed-effect estimate. **Changed 2026-12-23**, before it was 10% two-sided. The example of Stanley & Doucouliagos (2014) uses 5%
two-sided.

Stage 2 — PEESE: WLS of yᵢ on vᵢ (not SEᵢ), weights 1/vᵢ:
  `yᵢ = γ₀ + γ₁·vᵢ + εᵢ`
  Intercept γ₀ = bias-corrected effect at vᵢ → 0.

**BCG dataset (k=13, df=11):**

`usePeese = false` (PET interceptP = 0.521 ≥ 0.10)

| Stage | Statistic  | Value  |
|-------|------------|-------:|
| FAT   | intercept  | −0.157 |
| FAT   | interceptP |  0.521 |
| PEESE | intercept  | −0.379 |
| PEESE | interceptP |  0.048 |

**Synthetic funnel (k=6, df=4):**

`usePeese = false`: PET (−0.286) points against the fixed-effect estimate (0.144), one-sided p = 0.954

| Stage | Statistic  | Value  |
|-------|------------|-------:|
| FAT   | intercept  | −0.286 |
| FAT   | interceptP |  0.092 |
| PEESE | intercept  | −0.017 |
| PEESE | interceptP |  0.819 |

Values derived from `petPeeseTest()` (JS) and cross-verified against base R
`lm(yi ~ se, weights=1/vi)` / `lm(yi ~ vi, weights=1/vi)` in `generate.R`
block PET-PEESE-1.

---

### Benchmark PB-4: Fail-safe N (Rosenthal & Orwin)

**Algorithm:**

*Rosenthal (1979)*: How many null studies (yᵢ = 0) are needed to push the
combined effect to non-significance?

  sumZ = Σ yᵢ/SEᵢ  (with sign: studies in opposite directions cancel out, as in metafor's fsn(); the sign of the sum is squared away)
  N_fs = (sumZ / z_{α})² − k,  z_{α} = Φ⁻¹(0.95) = 1.6449

*Orwin (1983)*: How many null studies to reduce |RE_FE| below a trivial threshold?

  N_orwin = k · (|FE| − trivial) / trivial  (default trivial = 0.1)

**Derivation** (k=13):

sumZ = Σzᵢ = −40.953
N_Rosenthal = (−40.953/1.6449)² − 13 = 619.9 − 13 = 606.9 ≈ 607

FE = −0.436
N_Orwin = 13 · (0.436 − 0.1) / 0.1 = 13 · 3.36 = 43.7 ≈ 44

| Statistic  | Value |
|------------|------:|
| rosenthal  |   607 |
| orwin      |    44 |

---

### Benchmark PB-5: Harbord test

**Algorithm** (Harbord et al. 2006, Stat Med):
Modified Egger test for OR studies. For each 2×2 table:

  Eᵢ = (aᵢ+bᵢ)(aᵢ+cᵢ)/Nᵢ  (expected events under H₀)
  Vᵢ = (aᵢ+bᵢ)(cᵢ+dᵢ)(aᵢ+cᵢ)(bᵢ+dᵢ) / (Nᵢ²(Nᵢ−1))
  zᵢ = (aᵢ − Eᵢ) / √Vᵢ

OLS regression of zᵢ on √Vᵢ; test H₀: intercept = 0.

Avoids the artefactual correlation between log(OR) and SE that inflates
Egger's test for odds ratio outcomes.

**Derivation** (k=13, df=11): Verified with base R `lm()` (pb56_check.R). Note: cells
must be cast to `as.numeric()` before computing Vᵢ to avoid integer overflow.

| Statistic    | Value     |
|--------------|----------:|
| intercept    | −2.0930   |
| interceptSE  |  1.6658   |
| interceptT   | −1.2565   |
| interceptP   |  0.2350   |
| slope        | −0.2308   |
| slopeP       |  0.3648   |

p = 0.235 — not significant; no strong evidence of asymmetry by this test.

---

### Benchmark PB-6: Peters test

**Algorithm** (Peters et al. 2006, JAMA): WLS regression of yᵢ on 1/Nᵢ. For 2×2 tables the weights are SᵢFᵢ/Nᵢ, with
Sᵢ = aᵢ+cᵢ events and Fᵢ = bᵢ+dᵢ non-events; for other effect types, where the paper gives none, 1/vᵢ.
The test is on the **slope**, with df = k − 2. The intercept estimates the effect in a very large study.

`meta::metabias(method.bias = "Peters")` does the same. metafor's `regtest(predictor = "ninv")` has the same predictor and
also tests the slope, but weights by 1/vᵢ.

**Changed 2026-12-23.** The app showed the p-value of the intercept, which is small whenever there is a real effect, and
weighted by 1/vᵢ. Simulated without publication bias (k = 15), the intercept was significant in 87% of meta-analyses
at OR = 0.5 and 40% at OR = 0.7; the slope in 4.8% of both.

BCG OR, k = 13 (base R `lm()`, generate.R block PB-6): intercept −0.4293, slope −563.6882, p of the slope 0.2003.

---

### Benchmark PB-8: Deeks test (BCG OR, k=13)

**Algorithm** (Deeks et al. 2005, J Clin Epidemiol 58:882–893): WLS regression of log(DORᵢ) on 1/√ESSᵢ with weights
ESSᵢ = 4(aᵢ+cᵢ)(bᵢ+dᵢ)/Nᵢ and DORᵢ = aᵢdᵢ/(bᵢcᵢ). The test is on the **slope**, df = k − 2. If any
study has a zero cell, 0.5 is added to all cells of all studies to calculate DORᵢ, as in the paper (section 4) and as in `escalc(add = 1/2,
to = "if0all")`; ESSᵢ uses the observed counts. Until 2026-12-23 studies with a zero cell were left out, often the most accurate ones.

**Changed 2026-12-23.** The app showed the p-value of the intercept (significant in 41% of simulated meta-analyses without
bias at OR = 0.5; the slope 5.3%), and used 2 instead of 4 in ESS. The factor changes the slope by √2, not its p-value.

BCG OR, k = 13 (generate.R block PB-8, printed only): intercept −0.2492, slope −9.0141, p of the slope 0.2514.

---

### Benchmark PB-9: Rücker test (BCG OR, k=13)

**Algorithm** (Rücker et al. 2008, Stat Med 27:746–763):
Arcsine-based Egger variant for binary outcomes. Applies the variance-stabilising
arcsine transformation so that effect size and precision are decorrelated, reducing
artefactual type-I error inflation.

For each 2×2 table (a=tpos, b=tneg, c=cpos, d=cneg):

  n1 = a+b,  n2 = c+d
  p1 = a/n1,  p2 = c/n2
  y_i  = asin(√p1) − asin(√p2)       (arcsine risk difference)
  se_i = √(1/(4n1) + 1/(4n2))
  z_i  = y_i / se_i                   (standardised statistic)

OLS regression (uniform weights) of z_i on 1/se_i (precision); test H₀: intercept = 0.
df = k − 2.

**Dataset:** BCG OR k=13 (all n1 > 0 and n2 > 0; full k=13 eligible).

**Derivation:** R code in generate.R block PB-9. Verified with base R `lm()`.

| Statistic    | Value     |
|--------------|----------:|
| k            | 13        |
| df           | 11        |
| intercept    | −4.2127   |
| interceptSE  |  1.5534   |
| interceptT   | −2.7120   |
| interceptP   |  0.0202   |
| slope        |  0.0069   |
| slopeP       |  0.4832   |

p = 0.020 — significant at 5%; Rücker detects asymmetry while Harbord and Egger do not.
This is plausible: the arcsine transformation extracts a different signal than log-OR.

### Rücker's test with τ² ("AS-Thompson"), added 2026-12-23

`rueckerTau2Test()`: y_i on se_i with weights 1/(se_i² + τ²), test of the slope, t with k − 2 df. τ² is the moment
estimator of Thompson & Sharp (1999), as the paper says (section 2). Reference: `regtest(yi, vi, model = "rma",
method = "DL", test = "t")` on `escalc("AS")` effects, in generate.R block RUECKER-2 and on 20 random sets of tables in
`scripts/crosscheck_models.R`. BCG: slope −3.0774, p = .0016, τ² = 0.00071.

**Scaling of the standard error.** The paper says only that the t distribution is used. The weights can be treated as known,
or the SE can be multiplied by the residual SD, as in AS-Egger. For BCG that gives p = .0016 or .023. The app treats them as
known, for two reasons:

- The authors' R package `meta` does. Version 0.9-15 (2008) divides the SE of `lm` by the residual SD (`metabias.R`,
  method "mm"); version 9.0-0 calls `regtest()` with `test = "t"`.
- The paper reports that the test is too conservative without heterogeneity, mostly with few studies. Only this
  version is. Share of 4000 simulated meta-analyses with p < .10 in the paper's design, without bias (OR = 0.5):

| τ² | k | AS-Egger | known weights, z | known weights, t (app) | rescaled, t |
|---|---|---|---|---|---|
| 0 | 5 | .092 | .084 | .017 | .092 |
| 0 | 10 | .112 | .098 | .065 | .110 |
| 0 | 50 | .106 | .100 | .094 | .103 |
| 0.2 | 5 | .102 | .145 | .049 | .102 |
| 0.2 | 10 | .133 | .146 | .105 | .115 |
| 0.2 | 50 | .181 | .112 | .107 | .107 |

Table II of the paper has p-values for both tests, but the study data (Cochrane review CD004125) are not public.

---

### Benchmark PB-7: Trim-and-fill (L0, R0, Q0 estimators)

**Algorithm** (Duval & Tweedie 2000; as in metafor 5.2-1):

Side detection: random-effects regression yᵢ ~ [1, √vᵢ] with the τ² estimator of
the model, so with weights 1/(vᵢ + τ²). Slope < 0 → side="right" (imputed studies
are on the right; all yᵢ are negated), otherwise side="left". Until 2026-12 the app
used the weights 1/vᵢ of Egger's test, which gives another side in about 5% of random
datasets. A published example is Konstantopoulos (2011, `dat.konstantopoulos2011`,
k = 56, REML, L0): metafor imputes 11 studies on the right, pooled 0.206 instead of 0.128;
the fixed-effect slope has the other sign, and the app imputed none.

If all vᵢ are equal there is no slope, and metafor stops with an error. The app then
counts the studies on both sides of the pooled estimate, and fills in on the side
with fewer. A slope below 1e-10 of its SE counts as 0 (side="left"): it is the rounding
error of effects that are symmetric.

Working-scale convention: after optional negation all further calculations treat
the excess side as the right (largest) end of the sorted array.

Iterative algorithm (same structure for L0, R0, Q0):
1. Sort yᵢ ascending (in working scale). Initialise k0 = 0.
2. Trim k0 largest values; fit RE model on trimmed set → center β̂.
3. Compute signed ranks of all k studies from β̂:
   - dᵢ = yᵢ − β̂; rank |dᵢ| (1 = smallest)
   - signed rank rᵢ = rank_i × sign(dᵢ)
4. Estimate k0 from the signed ranks using the chosen formula:
   - **L0**: Sr = Σ rᵢ for rᵢ > 0;  k0 = (4·Sr − k(k+1)) / (2k−1)
   - **R0**: negRanks = {−rᵢ : rᵢ < 0};  k0 = k − max(negRanks) − 1
   - **Q0**: Sr same as L0;  k0 = k − ½ − √(2k² − 4·Sr + ¼)
5. k0 = max(0, round(k0)). If k0 changed, return to step 2.
6. Fill: mirror the k0 rightmost sorted studies across β̂ (yᵢ_filled = 2β̂ − yᵢ);
   negate back if side was "right".

**Note on previous (incorrect) values** — prior to this implementation the L0
formula used `k(k+1)/2` instead of `k(k+1)` and a different algorithm structure,
producing k0=10 for BCG log-OR DL. This value was derived from a Python prototype
and was never verified against metafor. The correct metafor result is k0=0.

---

**PB-7a: BCG vaccine (k=13, log-OR, DL)**

R code (metafor 4.8-0):
```r
library(metafor)
dat <- escalc("OR", ai=tpos, bi=tneg, ci=cpos, di=cneg, data=dat.bcg)
res <- rma(yi, vi, data=dat, method="DL")
tf_L0 <- trimfill(res, estimator="L0")
tf_R0 <- trimfill(res, estimator="R0")
tf_Q0 <- trimfill(res, estimator="Q0")
tf_L0$k0; tf_R0$k0; tf_Q0$k0
predict(tf_L0)$pred; predict(tf_R0)$pred; predict(tf_Q0)$pred
```

The BCG log-OR dataset has mild asymmetry in the OR scale. All three estimators
agree: no missing studies detected.

| Estimator | k0 | adjustedRE |
|-----------|---:|-----------:|
| L0        |  0 |   −0.747   |
| R0        |  0 |   −0.747   |
| Q0        |  0 |   −0.747   |

(adjustedRE = original RE pooled estimate, unchanged when k0=0)

---

**PB-7b: BCG vaccine (k=13, log-RR, DL)**

R code:
```r
res_rr <- rma(yi, vi, data=dat, method="DL")   # dat already log-RR from escalc("RR",...)
tf_L0 <- trimfill(res_rr, estimator="L0")
tf_R0 <- trimfill(res_rr, estimator="R0")
tf_Q0 <- trimfill(res_rr, estimator="Q0")
```

| Estimator | k0 | adjustedRE  |
|-----------|---:|------------:|
| L0        |  1 |   −0.6561   |
| R0        |  0 |   −0.7145   |
| Q0        |  1 |   −0.6561   |

---

**PB-7c: Mixed synthetic dataset (k=12, DL) — primary cross-validation benchmark**

This dataset was constructed to produce clearly different k0 values across the
three estimators (L0=4, R0=3, Q0=6), making it ideal for unit-testing all paths.
Side detection: side="left" (positive slope, not negated); filling adds studies on the
left (negative yi) side.

Data:
```
yi:  −1.0  −0.8  −0.6  −0.4  −0.2   0.0   0.1   0.3   0.5   0.8   1.2   1.8
vi:   0.30  0.20  0.40  0.10  0.15  0.20  0.50  0.60  0.80  1.00  1.20  1.50
```

R code (metafor 5.2-1):
```r
library(metafor)
yi <- c(-1.0,-0.8,-0.6,-0.4,-0.2, 0.0, 0.1, 0.3, 0.5, 0.8, 1.2, 1.8)
vi <- c( 0.30,0.20,0.40,0.10,0.15,0.20,0.50,0.60,0.80,1.00,1.20,1.50)
res <- rma(yi, vi, method="DL")
for (est in c("L0","R0","Q0")) {
  tf <- trimfill(res, estimator=est)
  cat(est, "k0=", tf$k0, "adjRE=", predict(tf)$pred, "\n")
}
```

| Estimator | k0 | adjustedRE |
|-----------|---:|-----------:|
| L0        |  4 |  −0.3688   |
| R0        |  3 |  −0.3302   |
| Q0        |  6 |  −0.4490   |

All values verified against metafor 5.2-1 (tolerance 0.001).

---

**TF-Q0-SYNTH: Synthetic asymmetric funnel (k=6, DL) — Q0 discriminant failure**

Dataset (same as PB-synth / HC-2 / WAAP-2):
```
yi:  −0.1   0.3   0.1   0.9   1.4   0.5
vi:   0.04  0.09  0.0225 0.36  0.64  0.16
```

R: `trimfill(rma(yi, vi, method="DL"), estimator="Q0")` throws:
```
Warning: NaNs produced
Error in if (k0.new < 0) ... : missing value where TRUE/FALSE needed
```

The discriminant `2k² − 4·Sr + ¼` is negative for the centre of the trimmed data, so Q0 has no value.

**Trim-and-fill has no result** in the app where `trimfill()` stops with an error:

| Case | `convergence.reason` | metafor 5.2-1 |
|---|---|---|
| fewer than 3 studies | `few_studies` | error |
| k0 does not settle in 100 rounds | `max_iters` | "Trim and fill algorithm did not converge." |
| negative number under the root of Q0 | `q0_disc_negative` | the error above |
| R0, and all effects are on one side of the centre or at it | `r0_one_side` | "argument must be coercible to non-negative integer" |

`trimFill()` then returns no filled studies. The screen and both reports give the reason (`trimFillProblem()` in `sections.js`), and no k0 or adjusted estimate.
Before, they said "k₀ = 0", or gave the last k0 with an adjusted estimate. The one exception is data with equal vᵢ, where metafor has no slope for the side and the app counts (see PB-7).
The interval of the adjusted estimate uses the chosen CI method; metafor's is always the normal one.

**Expected in the benchmark (no filled studies, so the pooled result of the 6 studies, DL):**

| Field   | Value       |
|---------|-------------|
| filled  | 0           |
| b_tf    | 0.19309212  |
| se_tf   | 0.13800816  |
| tau2_tf | 0.02782229  |
| ci_lb   | −0.07739889 |
| ci_ub   | 0.46358314  |

No `rBlock` in `js/benchmarks.js` — R cannot produce a reference value.
Entry serves as a regression-guard for the JS `disc<0` code path (2026-05-30).

---

---

## Influence / LOO Benchmarks (Phase 7)

One benchmark entry: 5-study synthetic log-RR dataset (same data as CI-method
benchmarks 35–37). `tauMethod = "DL"`.

### Algorithms

All statistics mirror the `influenceDiagnostics()` implementation in
`js/analysis.js`. Full-model quantities (RE, τ², W) are computed once; then for
each study i the leave-one-out (LOO) model is run on the remaining k−1 studies.

**Full-model RE weights**

  wᵢ = 1 / (vᵢ + τ²_full)
  W  = Σ wᵢ

**Hat value** (leverage; fraction of total RE weight held by study i)

  hᵢ = wᵢ / W

**Standardised residual**

  rᵢ = (yᵢ − RE_full) / √((vᵢ + τ²_full)(1 − hᵢ))

**LOO RE and seRE** — run `meta(studies \ {i}, tauMethod)`; yields RE_loo, τ²_loo, seRE_loo.

**DFBETA** (standardised shift in pooled estimate on study removal)

  DFBETAᵢ = (RE_full − RE_loo) / √(1 / Σⱼ 1/(vⱼ + τ²_loo))      sum over all k studies

With Knapp-Hartung, the variances in DFBETA, DFFITS, Cook's distance and the covariance ratio are multiplied by the
Knapp-Hartung factor s² of the model concerned.

**ΔTau²**

  Δτ²ᵢ = τ²_full − τ²_loo

**Cook's distance** (squared shift in RE relative to its variance)

  Dᵢ = (RE_full − RE_loo)² × W

**Flag thresholds** (regression-analogy conventions, k = number of studies)

| Flag           | Criterion         |
|----------------|-------------------|
| `outlier`      | \|rᵢ\| > 2       |
| `influential`  | \|DFBETAᵢ\| > 1  |
| `highLeverage` | hᵢ > 2/k         |
| `highCookD`    | Dᵢ > 4/k         |

---

### Dataset: 5-study synthetic log-RR

| Study   |  a |  b |  c |  d |      yᵢ |      vᵢ |
|---------|---:|---:|---:|---:|--------:|--------:|
| Study 1 | 15 | 85 | 30 | 70 | −0.6931 | 0.08000 |
| Study 2 | 20 | 80 | 25 | 75 | −0.2231 | 0.07000 |
| Study 3 | 10 | 90 | 35 | 65 | −1.2528 | 0.10857 |
| Study 4 | 25 | 75 | 20 | 80 |  0.2231 | 0.07000 |
| Study 5 | 12 | 88 | 28 | 72 | −0.8473 | 0.09905 |

Full DL meta: **FE = −0.476, RE = −0.536, τ² = 0.239, I² = 74.1%**

W = 15.4646, seRE = 0.2543

Flag thresholds (k=5): highLeverage > 0.400, highCookD > 0.800

---

### Derivation table

| Study   | RE\_loo | τ²\_loo |   hat  | Cook's D |    r    | DFBETA  |  Δτ²   |
|---------|--------:|--------:|-------:|---------:|--------:|--------:|-------:|
| Study 1 | −0.5027 |  0.3298 | 0.2030 |   0.0176 | −0.2778 | −0.1045 | −0.0913|
| Study 2 | −0.6244 |  0.3283 | 0.2096 |   0.1199 |  0.5639 |  0.2727 | −0.0898|
| Study 3 | −0.3679 |  0.1542 | 0.1863 |   0.4390 | −1.2159 | −0.6975 |  0.0843|
| Study 4 | −0.7251 |  0.0958 | 0.2096 |   0.5507 |  1.3674 |  0.8799 |  0.1427|
| Study 5 | −0.4658 |  0.2881 | 0.1915 |   0.0770 | −0.5351 | −0.2322 | −0.0496|

All boolean flags are **false** for every study on this dataset — no study
clears any threshold. This is by design: the flag logic is already exercised by
purpose-built unit tests in the Cook's D / hat value section of `tests.js`
(datasets C and D). The benchmark focuses on numerical accuracy of the
continuous statistics.

**Notable observations:**

- **Study 3** (most extreme negative effect, yi=−1.253): removing it raises RE
  from −0.536 to −0.368 and drops τ² by 0.084 — it pulls the pooled estimate
  negative and inflates heterogeneity.
- **Study 4** (sole positive effect, yi=+0.223): removing it drops RE to −0.725
  and reduces τ² by 0.143 (largest Δτ²). Cook's D=0.551 and DFBETA=0.994 are
  the highest in the set, just below the influential threshold.
- **Studies 2 & 4** share identical vi (0.070) and therefore identical hat values
  (0.2096) and identical RE weights.

---

### Tolerances

| Field          | Tolerance               | Rationale                                   |
|----------------|-------------------------|---------------------------------------------|
| `RE_loo`       | abs 0.001               | Pooled estimates on a stable log scale      |
| `tau2_loo`     | 5% relative             | Spans a wide range (0.096 – 0.330)          |
| `hat`          | abs 0.001               | Fractions summing to 1; stable              |
| `cookD`        | abs 0.001               | Squared shift; small values need abs tol    |
| `stdResidual`  | abs 0.001               | Dimensionless; stable                       |
| `DFBETA`       | abs 0.001               | Dimensionless; stable                       |
| `deltaTau2`    | abs 0.005               | Difference of two τ² estimates; noisier     |
| boolean flags  | exact equality          | Deterministic threshold comparisons         |

### Note: QQ plot uses the same standardised residuals

The Normal Q-Q plot (`drawQQPlot` in `plots.js`) is built directly from the
`stdResidual` values already produced by `influenceDiagnostics()`:

```
zᵢ = (yᵢ − RE_full) / √((vᵢ + τ²_full)(1 − hᵢ))
```

This matches metafor's `rstandard.rma.uni()` (internally standardised residuals,
not externally studentised). The `stdResidual` values are verified to abs 0.001
in INFLUENCE_BENCHMARKS — no additional benchmark entries are needed for the
QQ plot itself.

**Theoretical quantiles** use Blom's formula (same as R's `qqnorm()`):
```
qᵢ = Φ⁻¹( (i − 0.375) / (k + 0.25) )   for i = 1, …, k (after sorting)
```

**Reference line** matches R's `qqline()`: slope/intercept fit through the first
and third quartile of both the theoretical and sample distributions.

---

### Metafor `influence()` and `rstandard()` (changed 2026-12-23)

All fields now equal metafor's: `influence()` for hat, DFFITS, covariance ratio, Cook's distance and DFBETA, `rstandard()` for the
standardised residual. Before:

- The standardised residual lacked the factor (1 − hᵢ), so it was too small, most of all for heavily weighted studies,
  although the documentation called it equal to `rstandard()`.
- DFBETA was divided by the standard error of the leave-one-out estimate. An earlier version of this section said metafor
  divides by the full-model standard error; its source uses the weights of all k studies at the leave-one-out τ².
- The Knapp-Hartung factor was ignored.

metafor's `influence()` also reports the externally studentised residual (`rstudent`), which the app does not have.

**References:**
- Viechtbauer, W. & Cheung, M.W. (2010). Outlier and influence diagnostics for meta-analysis.
  *Research Synthesis Methods*, 1(2), 112–125.

---

## Multi-Moderator Meta-Regression Benchmarks (Phase 8)

Three benchmark entries (MR-A, MR-B, MR-C) use the BCG vaccine dataset
(`dat.bcg`, 13 studies, log risk ratio) from Colditz et al. (1994) with
additional moderators taken from `metafor::dat.bcg`:
`year` (year of publication), `ablat` (absolute latitude of trial),
`region` (categorical: "NA" = North America, "EU" = Europe, "AS" = Asia).

### Dataset: BCG vaccine log RR with moderators

Pre-computed `yi`/`vi` are identical to BENCHMARKS[0] (GENERIC entry).
Moderator values (`year`, `ablat`, `region`) are from `metafor::dat.bcg`.

```
Label                   yi       vi        year  ablat  region
Aronson 1948         -0.8893  0.3256   1948     44    NA
Ferguson&Simes 1949  -1.5854  0.1946   1949     55    EU
Rosenthal 1960       -1.3481  0.4154   1960     42    AS
Hart&Sutherland 1977 -1.4416  0.0200   1977     52    EU
Frimodt-Moller 1973  -0.2175  0.0512   1973     13    AS
Stein&Aronson 1953   -0.7861  0.0069   1953     44    NA
Vandiviere 1973      -1.6209  0.2230   1973     19    AS
TPT Madras 1980       0.0120  0.0040   1980     13    AS
Coetzee&Berjak 1968  -0.4694  0.0564   1968     27    NA
Rosenthal 1961       -1.3713  0.0730   1961     42    NA
Comstock 1974        -0.3394  0.0124   1974     18    NA
Comstock&Webster'69   0.4459  0.5325   1969     33    NA
Comstock 1976        -0.0173  0.0714   1976     33    NA
```

### Model and design matrix conventions

The JS implementation (`buildDesignMatrix` in `analysis.js`) and the Python
re-implementation (`_meta_reg_design_matrix`) use identical conventions:
- Column 0 is always the intercept (value 1).
- Continuous moderators are appended in declaration order, raw numeric.
- Categorical moderators use dummy coding; reference level = alphabetically
  first sorted level. For `region` the levels in sorted order are AS < EU < NA,
  so "AS" is the reference, yielding columns `region:EU` and `region:NA`.
- `modColMap` maps each moderator key to its column index/indices for
  per-moderator Wald tests.

### MR-A: year + ablat (REML, normal CI)

R code: `rma(yi, vi, mods=~year+ablat, method="REML")`

| Field   | Value                           |
|---------|-------------------------------|
| colNames | [intercept, year, ablat]      |
| beta    | [−3.5454, 0.0019, −0.0280]    |
| se      | [29.0956, 0.0147, 0.0102]     |
| τ²    | 0.1108                         |
| QE      | 12.2907 (df=10, p=0.2661)     |
| QM      | 12.2045 (df=2, p=0.0022)      |
| I²      | 71.97%                         |
| R²      | 64.63%                         |
| VIF     | [NaN, 1.7846, 1.7846]          |
| LL      | −8.106874 (REML)               |
| AIC     | 24.213748                       |
| BIC     | 25.424088 (k−p = 13−3 = 10)    |

Per-moderator Wald tests (1-df chi-squared):

| Moderator | QM     | df | p      |
|-----------|--------|----|--------|
| year      | 0.0169 |  1 | 0.8966 |
| ablat     | 7.4917 |  1 | 0.0062 |

VIF formula: VIF_j = 1/(1 − R²_j) from unweighted OLS of column j on all
other columns of the design matrix. Modest collinearity (VIF ≈ 1.78) between
`year` and `ablat` (both tend to be larger for trials in higher-latitude
temperate countries).

### MR-B: ablat + region (REML, normal CI)

R code: `rma(yi, vi, mods=~ablat+factor(region), method="REML")`

colNames: `[intercept, ablat, region:EU, region:NA]` (reference = "AS")

| Field   | Value                                      |
|---------|-------------------------------------------|
| beta    | [0.1024, −0.0330, 0.1598, 0.4339]         |
| se      | [0.3369, 0.0143, 0.6491, 0.3733]          |
| τ²    | 0.1239                                     |
| QE      | 9.5924 (df=9, p=0.3845)                   |
| QM      | 13.2389 (df=3, p=0.0041)                  |
| I²      | 65.50%                                     |
| R²      | 60.43%                                     |
| LL      | −6.767674 (REML)                           |
| AIC     | 23.535348                                  |
| BIC     | 24.521471 (k−p = 13−4 = 9)                |

Per-moderator Wald tests:

| Moderator | QM     | df | p      |
|-----------|--------|----|--------|
| ablat     | 5.3003 |  1 | 0.0213 |
| region    | 2.1225 |  2 | 0.3460 |

### MR-C: ablat + region (REML, KH CI)

R code: `rma(yi, vi, mods=~ablat+factor(region), method="REML", test="knha")`

Same beta as MR-B (KH does not alter point estimates), but SE inflated by
√s² where s² = QE/QEdf at the estimated τ² = 1.0658. QM becomes an F-statistic. Until 2026-12-23 the app raised s² to at
least 1 in meta-regression, unlike metafor and unlike its own pooled analysis; here it is above 1, so this block did not show it.

| Field   | Value                                      |
|---------|-------------------------------------------|
| se (KH) | [0.3478, 0.0148, 0.6701, 0.3854]          |
| s²      | 1.0658                                     |
| QE      | 9.5924 (df=9, p=0.3845) — unchanged       |
| QM      | 4.1404 F (df=3/9, p=0.0423)               |

Per-moderator F-tests (numerator df = moderator dof, denominator df = QEdf = 9):

| Moderator | F      | df    | p      |
|-----------|--------|-------|--------|
| ablat     | 4.9729 | 1/9   | 0.0527 |
| region    | 0.9957 | 2/9   | 0.4068 |

### I² formula (regression context)

I² in a meta-regression model is computed differently from the intercept-only
case. The JS implementation and Python re-implementation use:

```
c = Σᵢ w₀ᵢ (1 − hᵢ)      where w₀ᵢ = 1/vᵢ (FE weight), hᵢ = w₀ᵢ xᵢ' (X'W₀X)⁻¹ xᵢ
typical_vi = QEdf / c
I² = τ² / (τ² + typical_vi) × 100
```

This matches the leverage-corrected formula in metafor (`rma$I2`). Note: this
differs from the naive formula `(Q−df)/Q × 100` used for the intercept-only
model.

### R² formula

R² = max(0, (τ²₀ − τ²) / τ²₀) where τ²₀ is the DL estimate from the
intercept-only (no moderators) model using FE weights 1/vᵢ.

### AIC / BIC for meta-regression

**ML log-likelihood** (full Gaussian, at fitted β̂, τ²):

```
LL_ML = −½ Σᵢ [ log(2π) + log(vᵢ + τ²) + (yᵢ − xᵢ′β̂)² / (vᵢ + τ²) ]
```

**REML log-likelihood** (Harville 1977, REMLf=TRUE — metafor default):

```
LL_REML = LL_ML + (p/2)·log(2π) + ½·log|X′X| − ½·log|X′WX|
```

where X is the k×p design matrix, W = diag(1/(vᵢ+τ²)), and log|·| is computed
via partial-pivoting Gaussian elimination (`logDet()` in analysis.js).

**Number of parameters**: npar = p + 1 for **both** ML and REML (p fixed-effect
coefficients + 1 variance component τ²). Matches `parms` in metafor
`AIC.rma()`/`BIC.rma()`.

**AIC**: −2·LL + 2·npar

**BIC**: −2·LL + npar·log(n), where:
- ML: n = k (number of studies)
- REML: n = k − p (error contrasts; metafor `BIC.rma()` uses `k-p`)

**Other estimators** (DL, PM, SJ, HE, ..., not a GLMM): LL_ML at a τ² that does not maximise it, as in metafor. So AIC and BIC are only
approximate, and the app says so. metafor 5.2-1, BCG data (log RR), AIC of `~ ablat + year` minus that of `~ ablat`: ML 1.92, DL 2.27, PM 2.56,
SJ 2.35, HE 2.46. With ML, one more coefficient can never raise AIC by more than 2.

**Verification** (R, metafor 4.8.0):

```r
library(metafor)
bcg_yi <- c(-0.8893, -0.6062, -0.4425, -0.0173, -0.4581,
            -0.2190, -1.3480, 0.0218, -0.3394, -0.1557,
            -1.4416, -0.4671, -0.1924)
bcg_vi <- c(0.3256, 0.0385, 0.0149, 0.0020, 0.0219,
            0.0716, 0.0861, 0.0007, 0.0423, 0.0309,
            0.0131, 0.0453, 0.0211)
bcg_year  <- c(1948,1949,1960,1977,1973,1953,1973,1980,1968,1961,1974,1969,1976)
bcg_ablat <- c(44,55,42,52,13,44,19,13,27,42,18,33,33)

# MR-A: REML, year + ablat
res_a <- rma(bcg_yi, bcg_vi, mods=~bcg_year+bcg_ablat, method="REML")
AIC(res_a)  # 24.213748
BIC(res_a)  # 25.424088

# MR-B/C: REML, ablat + region
bcg_region <- c("AS","BS","EU","NA","AS","EU","AS","AS","AS","EU","NA","EU","NA")
# ... rma(bcg_yi, bcg_vi, mods=~bcg_ablat+factor(bcg_region), method="REML")
# AIC = 23.535348, BIC = 24.521471
```

**Key finding**: metafor uses REMLf=TRUE by default, which includes the
`+p/2·log(2π) + ½·log|X′X|` correction term from Harville (1977). Omitting
this gives LL ≈ −19 instead of −8, producing wrong AIC/BIC. The `logDet()`
helper uses partial-pivoting Gaussian elimination to compute log|det| stably.

### INTERACTION_BENCHMARKS — INT-1 and INT-2

#### Reference-level convention (categorical × continuous interaction)

The app's `buildDesignMatrix` collects unique values for a categorical moderator,
sorts them alphabetically, and uses the first as the reference level (dropped dummy).
For region ∈ {AS, EU, NA} the reference is "AS" (alphabetically first). R's
`factor(region)` default also alphabetically orders levels, giving the same
reference. generate.R uses `relevel(factor(region), ref="AS")` which is
redundant but explicit documentation of the same choice. Both JS and metafor
produce identical beta[], se[], tau2, QE, QEp, QM, QMp — confirmed by
diff_benchmarks.mjs (no mismatches).

#### Per-term LRT convention (Type-III vs sequential)

The app computes per-term partial likelihood-ratio tests using a **Type-III**
approach: for each term, fit a reduced ML model that drops only that term's own
columns from the design matrix (regardless of interaction hierarchy). This differs
from metafor's `anova.rma()` default which uses sequential (Type-I) testing.

generate.R block INT-1 (lines 2993–3015) uses the same Type-III manual
column-dropping approach for the LRT prints, to match JS output for
verification. Those values are NOT stored in `BENCH[["INT-1"]]` and are
therefore not in `benchmark_reference.json`.

**Citation**: Type-III ("partial") LRTs are the standard for interpretation
of interaction models; see Fox (2016) *Applied Regression Analysis and
Generalized Linear Models*, §8.2.

## R-verification status (audit April 2026)

Run against R metafor 4.8.0 + clubSandwich. All generate.R blocks were executed
and outputs compared to `benchmarks.js` expected values.

### MH_BENCHMARKS — fully R-verified ✓

Blocks MH-1 through MH-4 (`rma.mh` / `rma.peto`). All values match
`benchmarks.js` to 7 decimal places: est, se, ciLow, ciHigh, OR/RR (4 dp), Q, I².

### CLUSTER_BENCHMARKS — fully R-verified ✓

Blocks CL-1 through CL-3 (REML/DL + metafor `robust()`). All values match
to 7 decimal places: RE, tau2, robustSE, robustCiLow, robustCiHigh. df and
clustersUsed are exact integers. These blocks are for CR1, which was the only correction until CR2 became the default (next section).

**Changed 2026-12-23.** As in metafor's `robust()`, the correction is C/(C − p) and tests use a t-distribution with C − p df.
Before, the app used C/(C − 1), the CR1 of clubSandwich, which is smaller with moderators, and a normal distribution from
30 df. Without moderators and below 30 df nothing changes.

**Known difference with Knapp-Hartung:** given a Knapp-Hartung fit, `robust()` starts from a coefficient matrix that already contains
s², so its robust standard errors are s² times larger. The app does not do this. For BCG OR with ablat and year (s² = 1.284) the SE of
ablat is 0.00838 in the app and in clubSandwich (`CR1p`, for either fit), and 0.01077 from `robust()` on the Knapp-Hartung fit.
The cross-check therefore uses fits with normal tests.

### Cluster-robust inference: CR2, Satterthwaite df, HTZ and CR1

One function (`js/stats/robust.js`) serves the pooled effect, the meta-regression, RVE (CORR and HIER), Egger's test and FAT-PET. CR2 is the default, CR1 can be
chosen. CR2 because in a simulation of a pooled effect with unequal clusters the 95% intervals of CR1 covered 85% with 4 to 6 clusters, 87% with 10 and 93% with 40,
those of CR2 94 to 96%. Papers: Tipton (2015), Tipton & Pustejovsky (2015; "T&P").

**Working model** of each analysis: Θ = W⁻¹, independent effects with variance 1/w, where w are the weights of the fit: 1/(vᵢ + τ²) for the pooled effect and the
regression (no Knapp-Hartung factor), the final weights for RVE CORR and HIER, 1/vᵢ for Egger and FAT-PET. X is the design matrix, M = (X′WX)⁻¹, e the residuals,
c a cluster.

**Egger and FAT-PET** use the weighted form for both, y on se with w = 1/v, as `robust(rma(yi, vi, mods = ~ sqrt(vi), method = "FE"), clubSandwich = TRUE)`.
So Egger's intercept and the FAT slope have the same robust SE, df and p. Egger's unweighted form (z on 1/se) is the same fit, but CR2 then has another working model
and gives slightly different SEs (1% for `dat.assink2016`). With CR1 the two forms give the same.

**CR2** (T&P eq. 4):

```
V  = M · (Σ_c X_c′W_cA_c e_c e_c′A_cW_cX_c) · M
A_c = D · [D(Θ_c − X_c M X_c′)D]^(−1/2) · D,  D = Θ_c^(1/2)
```

with the symmetric root of the pseudo-inverse. **Not** the shorter p × p form (I − G_c)^(−1/2): it is another root if the variances within a cluster differ, and
differs from R by up to 3%.

**Which eigenvalues the pseudo-inverse leaves out.** As many as cluster c alone determines: with Q = W^(1/2)X in orthonormal columns, the number of eigenvalues 1 of
Q_c′Q_c. The first rule, a limit of 1e-10 times the largest entry of Θ_c², was wrong: a study far more precise than others in its cluster has a small eigenvalue too
(about its variance squared), and was dropped. With v = .5 and 5e-6 in a cluster the SE was 200 times too small. clubSandwich agrees with the present rule.

**Large clusters.** The eigenvectors of B = D(Θ_c − X_c M X_c′)D take a time that grows with the cube of the number of effects n. In a cluster of more than 100 effects
the app calculates the same matrix without them: only another numerical way, no other formula. B^(−1/2) = Σ_j w_j (B + z_j I)⁻¹, "Method 3" of Hale, Higham & Trefethen
(2008, SIAM J. Numer. Anal. 46, 2505–2523, eqs. 4.3 to 4.5, without their factor A, which gives the inverse root), with

```
z_j = m (sn/cn)²,  w_j = 2K′√m/(πN) · dn/cn²   at u_j = (j − ½)K′/N, parameter 1 − m/M,  j = 1 … N
M = max θ²,  m = min θ² · (1 − largest eigenvalue of Q_c′Q_c)        (B has its eigenvalues between m and M)
N from exp(−2π²N/(ln(M/m) + 3)) ≤ 1e-16 (eq. 4.7), plus 2: 8 for M/m = 1, 77 for 1e16
```

As the paper warns, the elliptic functions lose digits for M/m above 1e6 if they are given 1 − m/M: `jacobiElliptic()` in `js/core/quadrature.js` takes √(m/M)
(Bulirsch 1965). The error of the sum is about 1e-15 for M/m up to 1e40. B is a diagonal matrix minus one of rank p, so each term needs a p × p system only (Woodbury).
Not used if an eigenvalue of Q_c′Q_c is above 1 − 1e-6: only the eigenvectors can leave out a direction. Old and new way in 1,770 random sets (101 to 400 effects,
p = 1 to 6, variances up to 1e6 times apart): df within 4e-11; SEs within 1e-8 except in 7 sets, by at most 4e-8. For three of these a calculation with 45 digits showed
that the new way is the exact one (error of G_c at most 4e-11, against 9e-10 to 2e-8 with the eigenvectors), for the others the identity F′BF = Q_c′Q_c, F = B^(−1/2)Q_c, did. A fit
with 400 effects in one cluster takes 2 to 10 ms, before 0.1 to 0.9 s.

**Satterthwaite df** of l′β (T&P eqs. 5 and 8):

```
g_c  = l′M X_c′W_cA_c
P_cd = δ_cd · g_cΘ_cg_c′ − g_cX_c M X_d′g_d′
df   = (tr P)² / Σ_cd P_cd²
```

**CR1:** V = C/(C − p) · M(Σ_c X_c′W_c e_c e_c′W_cX_c)M, with C − p df, as metafor's `robust()`.

**Joint tests** of q coefficients or contrasts, Q = b′V⁻¹b. CR2: HTZ (T&P eqs. 6 to 10 and 14): η = q(q + 1)/Σ_st Var(d_st), F = (η − q + 1)/(ηq) · Q with q and
η − q + 1 df; for q = 1 it is the t test squared. Ω, by which d is standardised, is the expected value of C V C′ under the working model, as in clubSandwich, not
C M C′: they differ if the pseudo-inverse left out a direction (3% in one case). CR1: F = Q/q with q and C − p df, as `anova()` of metafor's `robust()`.
There is no test if df2 = η − q + 1 ≤ 1e-6 (it can be exactly 0 but for rounding).

**When a coefficient is undetermined.** l′β is not determined if there is a cluster without which it cannot be estimated any more (l is not in the row space of X
without cluster c): a category in one cluster, but also a slope that rests on two clusters. In the columns of Q: the eigenvectors a of Q_c′Q_c with an eigenvalue
≥ 1 − 1e-10 span what only cluster c determines, and l′β is not determined if Σ_c Σ_a (l′a)²/(l′l) > 1e-6. No SE, df, test or interval then, with CR2 and with CR1,
also for a joint test with such a combination in it. The first rule, tr P/(l′Ml) < 1 − 1e-6, was wrong: it also refused determined coefficients when the variances
differ within the lonely cluster (95% of 2,000 random sets).

**Fewer than 4 df** in a t test or a test of one contrast: the numbers are shown with a warning (Tipton 2015). Not for q > 1, where HTZ keeps its level (T&P p. 628).

**C ≤ p** (p coefficients): no robust results, although clubSandwich gives CR2 values for some such fits.

#### R calls

| Result | CR2 | CR1 |
|---|---|---|
| Fit | `rma()`; `robu(small = TRUE)` for RVE | `rma()`; `robu(small = FALSE)` |
| Variance | `vcovCR(fit, cluster, type = "CR2")`, or `robust(fit, cluster, clubSandwich = TRUE)` | `robust(fit, cluster)` |
| Coefficients, intervals | `coef_test(test = "Satterthwaite")`, `conf_int()` | from `robust()` |
| Joint tests | `Wald_test(constraints = constrain_zero(i), vcov = V, test = "HTZ")` | `anova(rob, btt = i)` |
| Contrasts | `linear_contrast(contrasts = L)` | `anova(rob, X = L)`, `predict()` |

For RVE, `robu(small = TRUE)` itself gives the same as clubSandwich on that fit, except the df of one fit with undetermined coefficients. Where metafor gives no number
for a determined quantity, because another coefficient has no variance, the CR1 reference is clubSandwich's `CR1p` with `naive-tp`.

**References:** `scripts/crosscheck_cluster.R` (needs metafor, metadat, clubSandwich, robumeta) writes `js/tests/crosscheck_cluster.json`; `js/tests/harness/run-cluster.mjs`
compares the app with it. All numbers come from the packages. Published results: `docs/published-results.md`.

#### Known differences from R

- **Undetermined coefficients:** R gives a number, the app none. The number is far too small: in 300 simulated datasets without a difference, p < .05 in 50%.
- **Very unequal variances in a cluster** (by 1e7 or more): clubSandwich itself is up to about 18 times off, as found with a calculation to 70 digits.
  The app's worst error against that calculation, in 6,000 random sets, was 1e-7.
- **Robust variance of 0** (CR1, a combination whose cluster scores cancel out): `anova()` of `robust()` gives F around 1e15, the app no test.
- **HTZ with df2 ≤ 1e-6:** no test.
- **CR1 with Knapp-Hartung:** see above.

### VH_BENCHMARKS — R-verified

Blocks 45–47. VH-A and VH-B: mu, se, zval, pval, tau2, delta, LRT, LRTdf, LRTp
all match metafor `selmodel()` exactly to 6–8 significant figures.

**ll_sel / ll_unsel normalization difference**: R reports full Gaussian
log-likelihood (includes `−½ log(2π vᵢ)` terms). JS uses the reduced form
(omits the constant). Values differ by Σᵢ `½ log(2π vᵢ)` ≈ 11.95 for the BCG
dataset. LRT = 2(ll_sel − ll_unsel) is identical under both normalizations and
matches R exactly (VH-A: 1.8074, VH-B: 1.1927).

**VH-C (synthetic, one-sided).** Until 2026-12-23 the app gave μ = 0.9366 and a log-likelihood of −3.124, against
0.9194 and −4.668 in metafor, and this file blamed metafor's optimizer (F-26). That was wrong. One study has an
effect of exactly 0, so its one-sided p is .5, which is a cutpoint. `normalCDF()` has an error of about 1e-7 and gave
p = .50000015, so the study was counted in the next interval. With the exact p both programs fit the same model:

| | mu | omega[3] | tau2 | ll_sel |
|---|---|---|---|---|
| App | 0.9201 | 88.67 | 2e-11 | −4.6670 |
| metafor | 0.9194 | 87.41 | 1e-5 | −4.6678 |

The small difference that is left is metafor stopping just above τ² = 0.

### Step-function selection model: weights, precision and direction (2026-12-23)

**Source of the fixed weights.** `SELECTION_PRESETS` holds the four functions of Vevea & Woods (2005), Table 1,
read in the printed paper. Up to version 1.1.2 the app had other weights (Mild, Moderate, Severe on six intervals)
credited to that paper and to JASP. Neither has them, and no other source was found, so they were removed. They were
also much stronger: "Mild" moved the estimate more than the paper's "Moderate" on all datasets tried, and "Severe"
reversed its sign on all eight.

**metafor's help page has an error.** `?selmodel` (metafor 5.2.1, and still in the development version 5.3-7 of 2026-12-21) reproduces Table 1, but its `delta.mod.1` lacks the
.90 for p = .05–.10, so the later weights are one row too high. The paper's Table 3 (teacher expectancy, moderate
one-tailed: 0.17, −0.26, −0.09) follows from the printed weights (0.174, −0.260, −0.086) and not from those on the help
page (0.171, −0.252, −0.081). Never copy the weights from the help page.

**Two-tailed functions.** The paper gives them on one-tailed p-values with weights symmetric around .5. The app uses
two-sided p-values with doubled cutpoints and half the intervals. This is the same model: estimates agree within
3e-6 on eight datasets, and `scripts/crosscheck.R` fits the printed form.

**Precision.** Interval probabilities and p-values use `normalSF()`, not `normalCDF()`. The latter's error of 1e-7, with
a jump at 0, was magnified by the numerical Hessian: `se_mu` was 1.4% off in one of 56 cross-check fits.

**Direction.** One-sided selection used to favour positive effects always. The app now takes the sign of the unadjusted ML
estimate unless the user chooses, and mirrors the effects, which equals metafor's `alternative = "less"`. JASP uses the
sign of the median effect. The functions themselves default to `"positive"`, like metafor.

### I² formula convention (F-29)

`meta()` and metafor use the **same τ²-based I² formula** for every τ² estimator:

    I² = τ² / (τ² + ṽ) × 100

- ṽ = typical within-study variance = (k−1) / (Σwᵢ − Σwᵢ²/Σwᵢ), with FE weights wᵢ = 1/vᵢ.
- For DL, when Q > k−1, this is algebraically identical to the Q-based formula
  `(Q − (k−1)) / Q × 100`. For other estimators the two can differ widely (by up
  to ~21 pp for the ML benchmark), because τ² is no longer the DL estimate.
- `metaMH()` / `metaPeto()` (binary.js) and GOSH (gosh.js) are fixed-effect
  paths with no τ², and use the Q-based formula.

**Observed agreement:** computing I² with `meta()` for every benchmark that has a
stored R value (DL, REML, ML, HE, PM, HS, SJ) gives a largest difference of
0.004 pp.

**diff_benchmarks.mjs tolerance:** `I2` uses `approxEqual(..., 'I2')` with an
absolute tolerance of ±0.1 (pp). A mismatch is a real difference, not a formula
convention, and should be investigated.

**Citation:** Higgins & Thompson (2002) *Statistics in Medicine* 21:1539–1558,
eqs. (6) and (9).

### Continuous selection models (rewritten 2026-12-23)

Half-normal exp(−δp²), negative exponential exp(−δp), power (1−p)^δ and beta, with metafor's formulas and limits.
Earlier versions had four faults, none visible in the benchmarks above, which are all two-sided with little selection:

- **Half-normal** used Φ(Φ⁻¹(1−p)·δ), which is not metafor's function, and the guide and README gave a third formula.
- **The integral** in the likelihood used 20 fixed points and was too coarse. On `dat.hackshaw1998` (one-sided beta) this
  gave μ = 5.3 and τ² = 57,639; correct is 0.94 and 0.10.
- **The Gauss-Legendre table** had a mistyped node (0.7463062 for 0.7463319). It is also used for the tetrachoric
  correlation, where the effect was below 1e-7. `tests.js` now checks that the rule is exact.
- **The search** missed maxima, and could not leave τ² = 0. It now starts from a coarse grid of μ, τ² and δ.

**Agreement with metafor** (`scripts/crosscheck.R`, 70 fits): the likelihoods at metafor's solution agree within 1e-4 and
the app always finds one at least as high. Where both find the same maximum, estimates and standard errors agree within
1% of the SE. In a few small datasets the app finds a higher maximum elsewhere, sometimes with an extreme estimate.

**metafor's defaults are not precise enough for this check.** They use an integration tolerance of 1.2e-4. The standard
error of one fit was 0.58, 0.83 or 0.62 depending on the tolerance; the app gives 0.62. For the two-sided power model
`integrate()` can miss a dip at y = 0: with BCG data metafor gives 0.1879 or 0.1728, direct integration 0.1878, the app 0.1877.

**HN-EDGE-HIGH:** every p is below .001, where the function is 1 for any δ. metafor returns its starting value δ = 1. The
app returns the model without selection (δ = 0) whenever that fits as well.

### BETA selection model se_mu Hessian divergence (F-33)

The app gives se_mu = 0.310 for BETA-1 (BCG, risk ratios, two-sided) and metafor 0.153, with the same estimates and
likelihood. metafor's value is an artefact of its integration tolerance, see the section above.

`generate.R` therefore takes se_mu, z and p of BETA-1 from an own maximisation of the same likelihood, with `integrate()` on
pieces between the points where the weights are not smooth: SE 0.310096, z −3.17942, p .001476. The app gives the
same numbers. `diff_benchmarks.mjs` compares them with the default tolerance (±0.0001). The other values of the block are metafor's.

**Impact on inference:** the app's confidence interval for μ is about twice as wide
as metafor's on this dataset, which can change conclusions. Do not adjust the app's
value to match metafor's.

**Second derivatives (2026-12-29).** The SEs of the four continuous models (of μ, τ² and the shapes) come from numerical second derivatives of the log-likelihood at the maximum. Up to version 1.12.0 these were second-order
central differences with steps of 0.001 (for μ: 0.001 times se₀, the SE of the model without selection). The log-likelihood has rounding errors of about 1e-12 (beta, two-sided: the integral can be small beside the largest weight),
and they were divided by the square of these steps. If the parameters are strongly correlated, this showed in the SE: 0.63428 for BETA-2 (10 random effects; μ correlates 0.81 with a and 0.58 with log τ²), and 0.6338 to 0.6343 in
other orders of the studies, with the same μ to 1e-6. Now `preciseHessian()` in `linalg.js` takes fourth-order differences, with points at one and two steps, and the step for μ is larger. The order alone would not help, because
the error was rounding.

*The step for μ* is 0.007 / √Σ 1/(vᵢ + τ²), with the τ² of the selection model. The likelihood changes with μ over distances of √(vᵢ + τ²), and this step is at most 0.007 times the smallest of them. The other steps are as before.
A step that follows se₀ is wrong if one study is very precise and the two models differ in τ²:

- *too large:* BETA-3 (six studies with SEs of 0.16 to 0.39 and one of 0.003). Without selection τ² is 0.048 and se₀ is 0.116; with selection τ² is 0 and the SE is 0.002814, 41 times smaller. A step of 0.01·se₀ gives 0.003082.
- *too small:* without selection τ² is 0 and the precise study has all the weight; with selection τ² is above 0. In one random dataset se₀ was 1,200 times too small, and the SE 0.011 instead of 0.362.

Of about 30 combinations of steps, 0.005 to 0.01 for μ with the others as before had the smallest largest errors. If the matrix is not positive definite, the differences of before are not tried instead: in 6,910 random fits they never had an SE where
the new ones had none, while the new ones had one in 8 fits where those of before had none, each time rightly. If the likelihood has no value at one of the points, the differences of before are used. That was seen only where a search
with power or beta went off to a μ of −40 to −500 and stopped, not converged, where the likelihood underflows. An SE there means nothing.

*Reference:* `numDeriv::hessian()` in R, with `integrate()` for the likelihood. BETA-2 and BETA-3 are own maximisations in `generate.R`. BETA-2: SE 0.634022, the app 0.634020 to 0.634021 in five orders (`tests.js`). BETA-3: 0.00281426, the app
too. For the 70 fits of the cross-check, with the derivatives taken at the app's estimates (64 fits; in the other 6 they have no inverse unless a parameter at its limit is held fixed), the largest relative differences from R were:

| Model | Fits | SE of μ, before | now | SEs of the shapes, before | now |
|---|---|---|---|---|---|
| Half-normal | 17 | 7.5e-7 | 8.8e-7 | 9.2e-7 | 1.1e-6 |
| Negative exponential | 16 | 2.4e-5 | 6.1e-7 | 2.4e-5 | 9.3e-7 |
| Power | 16 | 3.0e-5 | 2.6e-6 | 3.5e-5 | 2.0e-6 |
| Beta | 15 | 2.1e-3 | 1.5e-6 | 2.1e-3 | 2.5e-6 |

metafor's own SEs differ from this reference by up to 0.15% (beta) in fits that the cross-check compares, because of its integration tolerance.

*Small and ill-conditioned datasets.* On other random data, the SE of μ was compared with the analytic second derivatives at the same estimates (checked against R for BETA-1 to BETA-3). Fits with an SE of less than 10 times that of a typical study:

| Data | Fits | Off by more than 0.01%, before | now | More than 1%, before | now | No SE, before | now |
|---|---|---|---|---|---|---|---|
| 4 to 12 studies, one very precise (SE 0.00003 to 0.05) | 1,823 | 26 | 6 | 11 | 1 | 1 | 0 |
| 4 to 6 studies, variances 0.0005 to 0.3 | 921 | 15 | 2 | 3 | 0 | 0 | 0 |
| 4 to 12 studies, one with a variance of 1e-12 | 927 | 74 | 2 | 7 | 2 | 4 | 0 |

The largest errors now are 2.6%, 0.03% and 7.8%, before 47%, 5.8% and 91%. If the SE is larger still, it can be further off, also now.

### META_REGRESSION_BENCHMARKS — R-verified with one documented QE difference

Blocks 42–44. The following fields match R exactly: beta, se, tau2, QM, QMp,
I², R², modTests (QM, QMdf, QMp per moderator).

**QE formula difference**: metafor computes QE using FE weights (1/vᵢ) and the
FE regression beta:

    QE_R = Σᵢ (1/vᵢ) · (yᵢ − Xᵢ′ b_FE)²

This tests H₀: τ²=0 (no residual heterogeneity under fixed effects) and has an
exact chi-squared(k−p) distribution under the null.

The JS implementation uses RE weights and RE betas:

    QE_JS = Σᵢ (1/(vᵢ+τ²)) · (yᵢ − Xᵢ′ b_RE)²

R values (metafor 4.8.0): MR-A QE=28.3251 (p=0.0016), MR-B/C QE=23.8904 (p=0.0045).
JS values (RE-weighted): MR-A QE=12.2907 (p=0.2661), MR-B/C QE=9.5924 (p=0.3845).

The benchmark `QE` and `QEp` entries are set to the JS (RE-weighted) values.
Changing to metafor's formula is a behavioral change outside the audit scope;
logged here for future resolution. Note: metafor 4.8.0 no longer stores `QEdf`
in the result object (it is `NULL`), though the p-value is still computed with
df = k − p internally.

---

## RVE_BENCHMARKS (rvePooled) — derivation notes

Six benchmark entries covering `rvePooled()` in `regression.js`: RVE-1 through RVE-3 (CORR, the default) and RVE-MoM-1 through RVE-MoM-3 (HIER, `omega2: "MoM"`).
Both models are those of Hedges, Tipton & Johnson (2010, *Research Synthesis Methods* 1:39–65) and give the same results as `robu()` in robumeta.

### Landscape of RVE approaches

| Approach | WLS weights | Variance components | Sandwich scale with CR1 | Same as, with CR1 |
|----------|------------|---------------------|----|---------|
| **CORR** (default), eqs. 13–17 | 1/(kᵢ(v̄ᵢ + τ²)) | τ², method of moments with an assumed ρ | m/(m−p) | `robu(modelweights = "CORR", small = FALSE)` |
| **HIER** (`omega2:"MoM"`), eqs. 18–20 | 1/(vᵢⱼ + τ² + ω²) | τ² (between clusters) and ω² (within), method of moments | m/(m−p) | `robu(modelweights = "HIER", small = FALSE)` |
| **Cluster-robust SE** (not RVE in the app) | 1/(vᵢⱼ + τ²) | τ² of the RE model | m/(m−p) | metafor `robust(rma())` |

The factor m/(m−p) and the t distribution with m−p degrees of freedom are eqs. 7 to 9. p counts the intercept: robumeta's `sqrt(N/(N−(p+1)))`, with p without the intercept, is the same.

That is CR1. The default is CR2 with Satterthwaite df, with the final weights as the working model (see "Cluster-robust inference" above): the same as `robu(small = TRUE)`.
The formulas and benchmarks below are for CR1.

### Changed 2026-12-26: CORR is now the model of the paper

Until 1.8.0 CORR was generalised least squares with the working covariance Vᵢ[j,k] = ρ√(vⱼvₖ) and without a τ² (`rma.mv(yi, V)` with V of `vcalc()`, then `robust()`; the app did
calculate that correctly). This file called it the version most faithful to the paper, without the paper at hand. It is not: the paper gives all effects in a cluster the same weight,
because the covariances are not known, and includes τ² (p. 44–46). The old model has two weaknesses:

- Without τ², large studies dominate when the true effects differ.
- With a high ρ and unequal variances, less precise effects in a cluster get **negative** weights, so the estimate can be outside the range of the effects.

| Data (effects, clusters) | CORR before (ρ = 0.8) | Effects with a negative weight | CORR now, robumeta |
|---|---|---|---|
| Hedges et al. 2010, Table A1 (179, 66) | 0.332 [0.254, 0.409] | 5 | 0.418 [0.315, 0.520] |
| `dat.assink2016` (100, 17) | 0.123 [0.001, 0.246] | 43 | 0.359 [0.169, 0.549] |
| `corrdat` (172, 39) | 0.096 [−0.014, 0.206] | 21 | 0.232 [0.106, 0.359] |
| `hierdat` (68, 15) | −0.183 [−0.645, 0.280] | 32 | 0.286 [0.076, 0.496] |

The app now gives the paper's own example, Table IV (`docs/published-results.md`). ρ, from 0 to 1, is only used for τ²; between 0.2 and 0.8 the estimates above change by 0.0003 or less.

### CORR formula

m clusters; cluster i has kᵢ effects with the mean variance v̄ᵢ; Xᵢ is its design matrix, J a matrix of ones.

```
wᵢ  = 1/(kᵢ·v̄ᵢ)                       the same for all effects of a cluster (eq. 13)
V   = (Σ wᵢXᵢ'Xᵢ)⁻¹,  Q_E = Σ wᵢ·eᵢⱼ²  WLS with these weights
τ²  = [Q_E − m + tr(V·Σ(wᵢ/kᵢ)Xᵢ'Xᵢ) + ρ·tr(V·Σ(wᵢ/kᵢ)(Xᵢ'JXᵢ − Xᵢ'Xᵢ))] / [Σkᵢwᵢ − tr(V·Σwᵢ²Xᵢ'JXᵢ)], or 0 if negative (eq. 15)
β̂   = WLS with the weights 1/(kᵢ(v̄ᵢ + τ²)) (eq. 17)
V̂(β̂) = m/(m−p) · V·(Σgᵢgᵢ')·V,  gᵢ = Xᵢ'Wᵢeᵢ, with V and W from the final weights
```

With one effect per cluster τ² is the DerSimonian-Laird estimator, whatever ρ is (tested in `tests.js`). The program in Appendix B of the paper uses the products √(vⱼvₖ) of the
single variances instead of v̄ᵢ; robumeta and the app follow eq. 15.

### MoM mode formula (omega2:"MoM")

When `opts.omega2 === "MoM"`, `_rveHIERMoM()` runs the robumeta HIER two-step algorithm. ρ is not used.

**Step 1 — initial 1/vᵢⱼ WLS:** β₀ = (ΣXᵢ'WᵢXᵢ)⁻¹ ΣXᵢ'Wᵢyᵢ, Wᵢ = diag(1/vᵢⱼ). Let Q₀ = (ΣXᵢ'WᵢXᵢ)⁻¹.

**Step 2 — MoM variance components** (robu HIER formula):
```
Qe = Σᵢⱼ eᵢⱼ²/vᵢⱼ           weighted residual SS
Qa = Σᵢ (Σⱼ eᵢⱼ)²            squared cluster-sum of residuals

A1 = Σkᵢ² − 2·tr(Q₀·sumXWJJX) + tr(Q₀·sumXJX·Q₀·sumXWJWX)
B1 = k    − 2·tr(Q₀·sumXWJX)  + tr(Q₀·sumXJX·Q₀·sumXWWX)
C1 = Σvᵢⱼ − tr(Q₀·sumXJX)
A2 = Σ(1/vᵢⱼ) − tr(Q₀·sumXWJWX)
B2 = Σ(1/vᵢⱼ) − tr(Q₀·sumXWWX)
C2 = k − p

ω² = max(0, ((Qa−C1)·A2 − (Qe−C2)·A1) / (B1·A2 − B2·A1))
τ² = max(0, (Qe−C2)/A2 − ω²·B2/A2)
```

where `sumXJX = Σᵢ sumXᵢ·sumXᵢ'`, `sumXWJWX = Σᵢ SXᵢ·SXᵢ'`, `sumXWJX = Σᵢ SXᵢ·sumXᵢ'`, etc., with SXᵢ = Σⱼ(1/vᵢⱼ)xᵢⱼ and sumXᵢ = Σⱼ xᵢⱼ. Traces of rank-1 products exploit `tr(Q·u·v') = v'·Q·u`.

**One effect per cluster:** then A1 = B1 and A2 = B2, so the denominator is 0 and only the sum τ² + ω² can be estimated. The app takes ω² = 0 and τ² = max(0, (Qe−C2)/A2), which is the τ² of CORR.
`robu()` divides by 0: if the numerator is negative it gives the same as the app, if it is positive ω² is infinite and it stops ("system is exactly singular"), as for `dat.bcg`. Until 2026-12-27 the app set
both to 0, and so ignored the heterogeneity: −0.430 instead of −0.714 for `dat.bcg`. Checked by `run-cluster.mjs`.

**Step 3 — updated weights:** wᵢⱼ = 1/(vᵢⱼ + τ² + ω²); second WLS → β̂ᵣ.

**Step 4 — sandwich SE:** V̂(β̂ᵣ) = m/(m−p) · Qᵣ · (Σgᵢgᵢ') · Qᵣ, where gᵢ = Σⱼ wᵢⱼ·xᵢⱼ·eᵣᵢⱼ and eᵣᵢⱼ are second-pass residuals. Scale m/(m−p) matches `robu(..., small=FALSE)` exactly.

### R reference code

`generate.R` blocks RVE-1 through RVE-3 use `robu(..., modelweights="CORR", rho=0.80, small=FALSE)`. The app agrees to 7 d.p.

Blocks RVE-MoM-1 through RVE-MoM-3 use `robu(..., modelweights="HIER", small=FALSE)` from the `robumeta` package for the MoM mode. Requires `install.packages("robumeta")`.

### Benchmark entries

| Entry | Dataset | Moderators | ρ | m | k | df | omega2 mode |
|-------|---------|-----------|---|---|---|---|---|
| RVE-1 | 3-cluster 6-study (same as CL-1 data) | none | 0.80 | 3 | 6 | 2 | CORR: τ²=0.0511 |
| RVE-2 | 4-cluster 8-study heterogeneous sizes (same as CL-2 data) | none | 0.80 | 4 | 8 | 3 | CORR: τ²=0.0650 |
| RVE-3 | 4-cluster 8-study | `x` (continuous) | 0.80 | 4 | 8 | 2 | CORR: τ²=0.0000 |
| RVE-MoM-1 | same as RVE-1 | none | n/a | 3 | 6 | 2 | MoM: ω²=0.0224, τ²=0.0094 |
| RVE-MoM-2 | same as RVE-2 | none | n/a | 4 | 8 | 3 | MoM: ω²=0.0323, τ²=0.0258 |
| RVE-MoM-3 | 6-cluster 12-study | `x` (continuous) | n/a | 6 | 12 | 4 | MoM: ω²=0.0076, τ²=0.2082 |

### I² in RVE output (F-06)

`rvePooled()` does not compute an I². The I² shown in the results comes from the
standard `meta()` fit on the same studies, which uses the τ²-based formula
(see "I² formula convention (F-29)" above) and ignores clustering.

It is therefore comparable to `res$I2` from a plain `rma()` fit with the same τ²
estimator, but it is not an RVE-specific statistic. The `generate.R` RVE blocks
do not store `I2` in `BENCH`, so `diff_benchmarks.mjs` does not compare it.

---

## THREE_LEVEL_BENCHMARKS (meta3level) — derivation notes

### Model

Studies nested within clusters. Marginal covariance for cluster i (kᵢ studies):

```
Σᵢ = diag(vᵢⱼ + σ²ᵤ) + σ²ₜ · 1·1'
```

- σ²ᵤ = `tau2_within`  (between-study-within-cluster)
- σ²ₜ = `tau2_between` (between-cluster)

Inverted via Sherman-Morrison (see `meta3level()` in analysis.js).  
REML log-likelihood concentrated over μ analytically; optimised with BFGS in log-τ² space.

### I² formula

```
ṽ          = (k − 1) / (Σw − Σw²/Σw),  w = 1/vᵢ
I²_within  = 100 · σ²ᵤ / (σ²ᵤ + σ²ₜ + ṽ)
I²_between = 100 · σ²ₜ / (σ²ᵤ + σ²ₜ + ṽ)
```

ṽ is the typical variance of Higgins & Thompson (2002, eq. 9), the same as in the I² of `meta()` (F-29 above). Cheung (2014, eq. 14)
uses it for the three-level model, and Assink & Wibbelink (2016, Listing 10) print it as R code, with a worked example.

`rma.mv()` gives no I². metafor's website ("I² for Multilevel and Multivariate Models") calculates it with ṽ = (k − p)/tr(P),
P = W − WX(X′WX)⁻¹X′W, W = V⁻¹. Without moderators and with independent sampling errors that is the formula above. `generate.R`, `crosscheck.R`,
`published.R` and `compare_robust.R` calculate P from V and X of the fitted model.

**Corrected 2026-12-25.** Before, the app used 1/Σ(1/vᵢ), which leaves out the number of effects. That is about 1/k of ṽ, so I² was too high.
`generate.R` had a copy of the same formula, so the benchmarks agreed, and `diff_benchmarks.mjs` did not compare I² at all. Total I² (within + between), REML:

| Data | Effects | metafor's website | App before | App now |
|------|---------|-------------------|------------|---------|
| `dat.konstantopoulos2011`, schools in districts | 56 | 95.187 | 99.914 | 95.187 |
| `dat.assink2016` | 100 | 93.063 | 99.927 | 93.063 |
| `dat.berkey1998`, outcomes in trials, as if independent | 10 | 98.311 | 99.845 | 98.311 |
| random, 21 effects | 21 | 25.290 | 87.950 | 25.290 |

`crosscheck.R` compares both parts on these, seven more random datasets and edge cases ("Three-level", "Three-level I2"): equal variances, three effects, σ² = 0, one very
precise effect. If each effect is its own cluster, the data cannot separate the two parts, but their sum is the I² of `rma()`.

Estimates, SEs, intervals, σ² and the likelihood have not changed.

### R cross-validation

`generate.R` blocks **THREE-1** to **THREE-4** call
`rma.mv(yi, vi, random=~1|cluster/study)`, with REML (1, 2) and ML (3, 4).

In metafor's sigma2 vector: `sigma2[1]` = between-cluster (= `tau2_between`),
`sigma2[2]` = within-cluster (= `tau2_within`).  
`logLik` is metafor's, with all constants (since 2026-12-25). The search itself leaves out −(k − 1)/2·log(2π) + ½·log|X′X| with REML, where |X′X| = k, and
−k/2·log(2π) with ML; `meta3level()` adds them. Before, the app left out ½·log(k) with REML: −9.971 instead of −7.959 for `dat.konstantopoulos2011` (k = 56).
Estimates did not change. `diff_benchmarks.mjs` and `run-crosscheck.mjs` compare it, with REML and ML.

Agreement with R (metafor 4.8.0):

| Entry    | Δ(mu)    | Δ(se)    | Δ(τ²_within) | Δ(τ²_between) | Δ(I²_within) |
|----------|----------|----------|--------------|---------------|--------------|
| THREE-1  | < 1e-9   | < 1e-9   | < 1e-9       | < 1e-9        | < 1e-7       |
| THREE-2  | < 5e-9   | < 3e-8   | < 3e-8       | < 5e-9        | < 9e-6       |

### Datasets

| Entry   | Clusters | Studies | Structure               | Notes                        |
|---------|----------|---------|-------------------------|------------------------------|
| THREE-1 | 4        | 12      | 4×3 balanced, vi=0.005  | Both τ² non-zero: ≈0.035/0.110 |
| THREE-2 | 5        | 14      | A=3,B=2,C=4,D=2,E=3     | Both τ² non-zero: ≈0.078/0.027 |

---

## Multivariate meta-analysis (mvMeta)

Compared with `rma.mv()` on 180 fits in the session of 2026-12-23, 44 of which are in `scripts/crosscheck_models.R`.

- **I² per outcome (corrected 2026-12-25):** see below.
- **AIC, BIC, AICc (F-09, resolved 2026-12-23):** now equal to metafor's, for REML and ML. They count the fixed effects and the
  parameters of Ψ; BIC uses n − q observations for REML. Before, REML left out the fixed effects.
- **Several maxima:** the app searched from one starting point and could stop at a lower maximum. It now starts from several
  τ² and correlations and keeps the best.
- **CS with three or more outcomes:** ρ is limited to at least −1/(P − 1). Below it Ψ has a negative eigenvalue. metafor
  only requires ρ > −1, so it can report a slightly higher likelihood at an impossible ρ. This is the only known difference.
- **Outcomes never reported by the same study:** the data say nothing about their between-study correlation. As in metafor, it is
  not counted in AIC, BIC and AICc. The app shows it as not available, metafor as 0.
- **Omnibus test (changed 2026-12-23):** with moderators, QM tests only their coefficients, `rma.mv(..., btt = <slopes>)`. Before, it
  tested all coefficients, including the pooled effects, which is metafor's default for a model without an intercept
  (`mods = ~ outcome + x - 1`), although the app calls it a test of moderators. In MV-4 QM was 30.25 (df = 3, p < .001) and is
  now 3.49 (df = 1, p = .062). Without moderators QM still tests all pooled effects.

### I² per outcome

```
I²ⱼ = 100 · τ²ⱼ / (τ²ⱼ + ṽⱼ),   ṽⱼ = (nⱼ − 1) / trⱼ(P),   P = W − WX(X′WX)⁻¹X′W,   W = V⁻¹
```

trⱼ sums the diagonal elements of the effects on outcome j. This is the formula of metafor's website ("I² for Multilevel and Multivariate Models") for a model with one mean per outcome.

**With moderators** nⱼ − 1 becomes nⱼ − pⱼ, where pⱼ counts the coefficients of outcome j:

- its intercept and its separate slopes count as 1 each;
- a common slope counts as nⱼ / n, where n is the number of effects on the outcomes that share it. An outcome in which the moderator has one value has no part in the slope.

**This is a choice of the app.** metafor's website has no formula per outcome for a model with moderators, and no example. The rule depends only on the design, not on ρ or the variances, and nⱼ − pⱼ always adds up
to n − p, the number that the website uses for the whole model. It is nⱼ − 1 without moderators. With a common slope the app shows a note below the table.

trⱼ(PV) is no substitute, where PV = I − WX(X′WX)⁻¹X′ takes the fixed effects out. It is the same without a common slope. But PV is not symmetric, and with a common slope and ρ near 1 the part of one outcome in
the slope can be below 0 or above 1. In two small datasets (in `tests.js`) the parts were −1.04 and 2.04 (ρ = .95), and −3.02 and 4.02 (ρ = .99).

`generate.R` (MV-4) and `crosscheck_models.R` calculate nⱼ − pⱼ from X and trⱼ(P) from V and X of the fitted `rma.mv()` object. The cross-check has common slopes with ρ from 0 to .99, a moderator with three categories
(two columns), missing outcomes, and a moderator that does not vary within one outcome.

**No I²** ("—", with a note) if nⱼ − pⱼ is 0 or less, such as for an outcome with one study.

**Calculation:** V is block-diagonal, so P comes from the Cholesky factor of each study's V and an orthonormal basis of the whitened X; no n×n matrix is inverted. The fit is about as fast as before.

**When is τ² shown as 0.000?** Below 0.01% of ṽⱼ (`viTypical`). For an outcome with one study that is the harmonic mean of its variances, here its only variance.
ṽⱼ is the right scale, because it is what τ² is compared with in I²: with ρ near 1 it is far below the variances, and a limit relative to them would call a τ² with an I² above 1% zero.

**Before,** the app used the median sampling variance of the outcome. That ignores very precise studies and the correlations, and gave a lower I² in 5 of the 6 cases that were looked at. REML, UN:

| Data | Outcome | App before | metafor's website, app now |
|------|---------|------------|----------------------------|
| `dat.berkey1998`, its own covariances | AL | 95.6 | 94.9 |
| | PD | 67.3 | 75.2 |
| `dat.berkey1998`, ρ = 0.5 | AL | 95.6 | 95.3 |
| | PD | 69.2 | 78.6 |
| `dat.riley2003`, ρ = 0.5 | DFS | 59.3 | 67.3 |
| | OS | 44.3 | 63.5 |
| `dat.kalaian1996`, ρ = 0.66 | math | 11.5 | 34.2 |
| | verbal | 3.5 | 8.6 |

The website prints 94.86 and 75.19 for the first; `published.js` has these. `run-crosscheck.mjs` ("Multivariate") compares I² of 77 fits, 62 of them with moderators. Estimates, SEs, intervals, Ψ and the likelihood have not changed.

---

## Less common τ² estimators

Four τ² estimators are available in the UI dropdown alongside the main estimators.
They are included for sensitivity analysis, specialist applications, and replication
of older software output.

| Method    | Location in `analysis.js`  | What it does                                                                                       | Why retained                                                                                                                        |
|-----------|----------------------------|----------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------|
| `DLIT`    | `tau2_DLIT()` (~line 494)  | Fixed-point iteration of the DL moment formula: after each τ² estimate, weights are updated as 1/(vᵢ+τ²) and the formula is re-applied until convergence. Converges in ~10–20 iterations. | Occasionally cited as a robustness check on DL. Rarely preferred over REML in practice, but useful for replicating older software output that used iterated DL. |
| `HSk`     | `tau2_HSk()` (~line 521)   | Hunter-Schmidt estimate multiplied by k/(k−1) to reduce downward bias in small samples. Reduces to plain HS as k → ∞.                                               | Niche use in psychometric meta-analysis traditions. Retained so datasets analysed under HSk conventions can be replicated exactly.  |
| `SQGENQ`  | `tau2_SQGENQ()` (~line 815) | Generalised Q estimator with square-root weights aᵢ = √(1/vᵢ) instead of the standard inverse-variance weights aᵢ = 1/vᵢ used by DL. Down-weights large precise studies, producing larger τ² estimates. | Included in `estimatorComparison()` for completeness. Accessible via `meta(studies, "SQGENQ")`. Rarely preferred over DL or GENQ.  |
| `EBLUP`   | alias in `meta()` (~line 1517) | Empirical Best Linear Unbiased Predictor. In the univariate random-effects model, EBLUP is numerically identical to REML (Harville 1977; Raudenbush 2009). Dispatches to `tau2_REML()`. | Some software (e.g., older metafor output) reports τ² under the "EBLUP" label. The alias ensures datasets using that terminology can be dispatched and replicated without code changes. |

No formula changes are needed — the implementations are complete and tested via
`estimatorComparison()` smoke tests in `js/tests.js`.

### HS, SJ, HSk, DLIT, GENQM and HE — bugs fixed 2026-12-23 (F-14, F-15)

All τ² estimators now match metafor in pooling and in meta-regression. Before, the `HS-1` and `SJ-1` blocks
in `generate.R` were copies of the app's formulas, and the mismatch with metafor was recorded as "different
algorithms". It was not a convention difference:

| Estimator | Was | Now (as metafor) |
|---|---|---|
| SJ | fixed point of Σ vᵢrᵢ²/(vᵢ+τ²)/k. Averaged 0.13 when the true τ² was 1 (vᵢ = 0.02, k = 30) | τ²₀ = Σ(yᵢ−ȳ)²/k, then τ² = τ²₀·Q(τ²₀)/(k−1) |
| HS | (Q − (k−1)) / Σw | (Q − k) / Σw |
| HSk | HS·k/(k−1), after truncation at 0 | (Q·k/(k−1) − k) / Σw |
| DLIT | subtracted k−1 at every step, giving too small a τ² | subtracts tr(PV); converges to PM |
| GENQM | integral cut into too few pieces when k is small (e.g. 1.96 instead of 0.21), and tied variances dropped eigenvalues | Laplace inversion, all eigenvalues |
| HE, meta-regression only | subtracted the mean vᵢ | subtracts Σvᵢ(1 − hᵢ)/(k − p) |

Meta-regression used DL, without saying so, for EB, PMM, GENQM, HSk, DLIT, SQGENQ and EBLUP. It now uses
the chosen estimator. Permutation tests do too, except that GENQM uses PMM, for speed.

---

## BLUPs (Empirical Bayes shrunken estimates)

**Dataset:** BCG Vaccine (dat.bcg, 13 studies, GENERIC yi/vi as in benchmark entry 1)  
**Method:** REML  
**R version:** metafor 4.8-0  

**R code used:**
```r
library(metafor)
fit <- rma(yi=yi, vi=vi, method="REML")
b   <- blup(fit)
# b$pred  = BLUP estimate
# b$se    = full-uncertainty SE
# b$pi.lb = BLUP CI lower (metafor names it pi.lb but it is pred - 1.96*se)
# b$pi.ub = BLUP CI upper (pred + 1.96*se)
```

**Formula (matches metafor exactly).** With Knapp-Hartung, 1/WRE is multiplied by s², and with Knapp-Hartung and t the
critical value is that of a t-distribution with k − 1 df (both since 2026-12-23):
```
lambda_i  = tau2 / (tau2 + vi)
blup_i    = mu_RE + lambda_i * (yi - mu_RE)
WRE       = sum(1 / (vi + tau2))
varBlup_i = lambda_i * vi + (vi / (tau2 + vi))^2 / WRE
se_blup_i = sqrt(varBlup_i)
ci_lb_i   = blup_i - 1.96 * se_blup_i
ci_ub_i   = blup_i + 1.96 * se_blup_i
```

**Model summary:** mu = -0.7145323, tau2 = 0.3132433, seRE = 0.1797815

**Expected BLUP values (from metafor):**

| Study                    | blup       | se_blup    | ci_lb      | ci_ub      |
|--------------------------|------------|------------|------------|------------|
| Aronson 1948             | -0.8002336 |  0.4099300 | -1.6036923 |  0.0032252 |
| Ferguson & Simes 1949    | -1.2517059 |  0.3532269 | -1.9440188 | -0.5593930 |
| Rosenthal 1960           | -0.9869028 |  0.4348320 | -1.8391576 | -0.1346480 |
| Hart & Sutherland 1977   | -1.3978978 |  0.1375677 | -1.6675255 | -1.1282701 |
| Frimodt-Moller 1973      | -0.2873802 |  0.2113116 | -0.7015423 |  0.1267820 |
| Stein & Aronson 1953     | -0.7845720 |  0.0822898 | -0.9458570 | -0.6232870 |
| Vandiviere 1973          | -1.2439636 |  0.3685919 | -1.9663997 | -0.5215274 |
| TPT Madras 1980          |  0.0028786 |  0.0625875 | -0.1197917 |  0.1255490 |
| Coetzee & Berjak 1968    | -0.5068362 |  0.2203910 | -0.9387946 | -0.0748777 |
| Rosenthal 1961           | -1.2471727 |  0.2457117 | -1.7287578 | -0.7655876 |
| Comstock 1974            | -0.3536580 |  0.1094814 | -0.5682376 | -0.1390784 |
| Comstock & Webster 1969  | -0.2847340 |  0.4583010 | -1.1829881 |  0.6135201 |
| Comstock 1976            | -0.1467434 |  0.2434395 | -0.6238751 |  0.3303883 |

**Verification:** JS values match metafor to floating-point precision (~1e-16 max diff).  
See `verify_blup.R` for the full verification script.

---

## DFFITS

**Source:** `metafor::influence.rma.uni()` (metafor 4.8-0), BCG dataset, DL method.

**Formula (from metafor source):**
```
dffits[i] = (pred.full[i] - delpred[i]) / sqrt(s2w * hat[i] * (tau2.del[i] + vi[i]))
```
With s2w = 1 for random-effects models (rma.uni):
```
DFFITS_i = (μ̂_full − μ̂_loo,i) / √(h_i · (τ²_loo,i + v_i))
```

**Flag threshold:** |DFFITS_i| > 3·√(1/(k−1))  
(= 3·√(p/(k−p)) with p=1 for intercept-only model)

**R code used:**
```r
library(metafor)
dat <- escalc(measure="RR", ai=tpos, bi=tneg, ci=cpos, di=cneg, data=dat.bcg, append=TRUE)
res <- rma(yi, vi, data=dat, method="DL")
inf <- influence(res)
print(inf$inf$dffits)
```

**Expected DFFITS values (BCG, DL, k=13):**

| Study                    | DFFITS      | Flagged |
|--------------------------|-------------|---------|
| Aronson 1948             | −0.0501725  | No      |
| Ferguson & Simes 1949    | −0.3363976  | No      |
| Rosenthal et al 1960     | −0.1638125  | No      |
| Hart & Sutherland 1977   | −0.6291024  | No      |
| Frimodt-Moller et al 1973|  0.2727445  | No      |
| Stein & Aronson 1953     | −0.0069973  | No      |
| Vandiviere et al 1973    | −0.3294041  | No      |
| TPT Madras 1980          |  0.5127745  | No      |
| Coetzee & Berjak 1968    |  0.1373670  | No      |
| Rosenthal et al 1961     | −0.3507962  | No      |
| Comstock et al 1974      |  0.2334335  | No      |
| Comstock & Webster 1969  |  0.2566754  | No      |
| Comstock et al 1976      |  0.3583792  | No      |

Threshold: 3·√(1/12) ≈ 0.866. No study exceeds it on this dataset.

**Verification:** All 13 studies match metafor to ≤ 3 × 10⁻¹⁷ (floating-point precision).

---

## Covariance ratio

**Source:** `metafor::influence.rma.uni()` (`cov.r` column), metafor 4.8-0, BCG dataset, DL method.

**Formula (from metafor source):**
```
covratio[i] = det(vcov(res.loo[[i]])) / det(vcov(res.full))
```
For p = 1 (intercept-only model), vcov is the scalar Var(μ̂_RE) = 1/W:
```
covRatio_i = W_full / W_loo,i
```
where W_loo,i = Σⱼ≠ᵢ 1/(vⱼ + τ²_loo,i) uses the leave-one-out τ².

**Flag threshold:** covRatio_i > (1 + p/k)^p = 1 + 1/k for p = 1

**R code used:**
```r
library(metafor)
dat <- escalc(measure="RR", ai=tpos, bi=tneg, ci=cpos, di=cneg, data=dat.bcg, append=TRUE)
res <- rma(yi, vi, data=dat, method="DL")
inf <- influence(res)
print(as.numeric(inf$inf[["cov.r"]]))
```

**Expected covRatio values (BCG, DL, k=13, threshold = 1+1/13 ≈ 1.077):**

| Study                     | covRatio   | Flagged |
|---------------------------|------------|---------|
| Aronson 1948              | 1.0625800  | No      |
| Ferguson & Simes 1949     | 1.0429284  | No      |
| Rosenthal et al 1960      | 1.0455078  | No      |
| Hart & Sutherland 1977    | 0.8425990  | No      |
| Frimodt-Moller et al 1973 | 1.1467962  | Yes     |
| Stein & Aronson 1953      | 1.3202119  | Yes     |
| Vandiviere et al 1973     | 1.0408079  | No      |
| TPT Madras 1980           | 0.8324774  | No      |
| Coetzee & Berjak 1968     | 1.1464091  | Yes     |
| Rosenthal et al 1961      | 1.0511511  | No      |
| Comstock et al 1974       | 1.3318039  | Yes     |
| Comstock & Webster 1969   | 1.0411904  | No      |
| Comstock et al 1976       | 1.1171108  | Yes     |

**Verification:** All 13 studies match metafor to ≤ 1.78 × 10⁻¹⁵ (floating-point precision).

---

## Test of Excess Significance (TES)

**Changed 2026-12-23.** The app gives the same result as metafor's
`tes(yi, vi, theta = FE estimate, tau2 = model's tau2, test = "exact")`. `tes(model)` differs: it uses the model's
random-effects estimate, and χ² instead of the exact test above about 20 studies.

| | Before | Now |
|---|---|---|
| Power of study i | at the single value μ̂_RE | averaged over N(μ̂_FE, τ²) |
| p-value | one-sided, χ² approximation | one-sided, exact |

**Formula.** Averaged over the true effects, yi ~ N(μ̂_FE, SE_i² + τ²), so the average has a closed form:

```
power_i = Φ((μ̂_FE − z·SE_i)/√(SE_i² + τ²)) + Φ((−μ̂_FE − z·SE_i)/√(SE_i² + τ²)),   z = 1.959964
E = Σ power_i
O = number of studies with |yi| ≥ z·SE_i
p = P(at least O significant studies), from the exact distribution given the power_i
```

`tesTest()` also returns χ² = (O − E)²/[E(1 − E/k)] with 1 df. The app does not show it. It is only compared with
metafor and with published results.

**What the sources say** (all four read in full or in the relevant parts).

- **Ioannidis & Trikalinos (2007)** allow the fixed or the random-effects summary when there is no notable heterogeneity,
  and use the DL random-effects one. Ignoring genuine heterogeneity is "ill-advised"; averaging power over a
  distribution of effects is one of their variants. χ² with 1 df or a binomial test ("preferable with small numbers"),
  "two-tailed P ≤ 0.10", but one-tailed is "equally straightforward".
- **Ioannidis (2013)**: the fixed-effect estimate is "a natural choice", a random-effects one "might seem reasonable" with
  substantial heterogeneity but is "a poor choice" when small studies are reported selectively. Then the result of the
  largest study is best.
- **Stanley et al. (2021)**: the formula above with the fixed-effect mean, but only significant results in the expected
  direction and a normal test at one-tailed .05 (PSST).
- **Francis (2013)**, eq. 4: the exact test, threshold .10. With a random-effects model it is "extremely conservative".

**Why this version.** Own simulation with the effect sizes, sample sizes and selection of Stanley et al. (true mean ~
Beta(1, 3), n = 15–200 per group; "uneven": lognormal, 8–20,000). % flagged, k = 20, τ = 0.2, 4,000 runs:

| Method | no bias, similar sizes | no bias, uneven | half selected, similar | half selected, uneven |
|---|---|---|---|---|
| Before | 33 | 28 | 54 | 69 |
| RE mean + τ² | 2 | 2 | 56 | 75 |
| **FE mean + τ² (now)** | 3 | 5 | 69 | 86 |
| Largest study + τ² | 32 | 12 | 94 | 80 |

Over all settings (k = 10, 20, 80; τ = 0 to 0.5) the most false positives were 11% for the FE mean (k = 80, uneven
sizes), 6% for the RE mean, 73% for the largest study and 74% for the old version. The FE mean detected bias up to 17
points more often than the RE mean. Counting only one direction made no clear difference. The simulation was checked
against Stanley et al., Tables 1 and 2: same pattern, similar numbers (their test, k = 20, half selected: 52% average
power, 56% in the paper).

**Limits.** Power is low with few studies. With a true mean near 0, selection looks like heterogeneity and can be missed.

**Checks.** `scripts/crosscheck.R` compares O, E, each study's power, χ² and, up to 15 studies, the exact p with
metafor for the τ² of DL, REML and PM, and for τ² = 0. χ² has a tolerance of 1e-4 there because metafor integrates
only to ±5τ.

### Benchmarks (generate.R blocks TES-A and TES-B)

Both call `metafor::tes()` with the DL τ². Before 2026-12-23 they used `js_tes()`, a copy of the app's formula.

| | O | E | χ² | p |
|---|---|---|---|---|
| A: BCG, log OR, 13 studies | 8 | 6.557838 | 0.639999 | 0.275201 |
| B: synthetic asymmetric funnel, 6 studies | 0 | 0.791524 | 0.911811 | 1 |

---

## Non-linear Meta-regression Benchmarks (MR-POLY2, MR-RCS3)

Added in `META_REGRESSION_BENCHMARKS[3]` and `[4]`.

### MR-POLY2 — Polynomial quadratic (BCG ablat + ablat², REML)

**Equivalent R code:**
```r
library(metafor)
res <- rma(yi, vi, mods = ~ ablat + I(ablat^2), data=dat.bcg, method="REML")
```

Corresponds to `META_REGRESSION_BENCHMARKS[3]`. R-verified (metafor 5.2.1, generate.R block MR-POLY2).

**Expected values:**

| Field | Value |
|-------|-------|
| beta  | [−0.3889, 0.0218, −0.0008] |
| se    | [0.6285, 0.0464, 0.0007] |
| τ²  | 0.0806 |
| QE    | 28.4961 (df=10, p=0.0015) |
| QM    | 16.9158 (df=2, p=0.0002) |
| I²    | 66.62% |
| R²    | 0.7426 |

**R-verified** (metafor 5.2.1, generate.R block MR-POLY2). All values match exactly.

### MR-RCS3 — Restricted cubic spline (BCG ablat, 3 knots, REML)

**Knot placement:** 10th/50th/90th percentiles of `ablat` (sorted: 13,13,18,19,27,33,33,42,42,44,44,52,55):
- 10th pct: idx=1.2 → 13+0.2×(18−13) = **14**
- 50th pct: idx=6 → sorted[6] = **33**
- 90th pct: idx=10.8 → 44+0.8×(52−44) = **50.4**

**Harrell RCS basis formula (one nonlinear column for 3 knots):**
```
phi1(x) = (x−14)³₊ − (50.4−14)/(50.4−33)·(x−33)³₊ + (33−14)/(50.4−33)·(x−50.4)³₊
```

**Equivalent R code:**
```r
library(metafor)
knots <- quantile(dat.bcg$ablat, c(0.10, 0.50, 0.90), type=7)  # 14, 33, 50.4
t1 <- knots[1]; tk1 <- knots[2]; tk <- knots[3]; denom <- tk - tk1
pos3 <- function(x, t) ifelse(x > t, (x-t)^3, 0)
phi1 <- pos3(dat.bcg$ablat, t1) - ((tk-t1)/denom)*pos3(dat.bcg$ablat,tk1) +
        ((tk1-t1)/denom)*pos3(dat.bcg$ablat, tk)
res  <- rma(dat.bcg$yi, dat.bcg$vi, mods = ~ dat.bcg$ablat + phi1, method="REML")
```

**Expected values:**

| Field | Value |
|-------|-------|
| beta  | [−0.2099, −0.0029, −0.0000264] |
| se    | [0.4384, 0.0217, 0.0000206] |
| τ²  | 0.0766 |
| QE    | 27.9911 (df=10, p=0.0018) |
| QM    | 17.9533 (df=2, p=0.0001) |
| I²    | 65.96% |
| R²    | 0.7555 |

**R-verified** (metafor 5.2.1, generate.R block MR-RCS3). The block also fits `splines::ns()` with the same
knots, which spans the same space, and stops if the two fits differ.

**Tolerance:** 0.1% relative for beta/se (`relCoef`), because an absolute tolerance cannot check a
coefficient of about 1e-5.

The very small nonlinear coefficient (−0.0000264) with se ~0.0000206 (z≈−1.28) indicates no significant nonlinearity in the BCG ablat data — expected for a 13-study dataset.

### Curved moderators on a large scale (year, sample size)

**Singularity check.** `matInverse()` used to compare pivots with 1e-14 times the largest entry, or with 1e-14 if that was below 1. So the result
depended on units: the variance of the coefficient of a squared sample size is about 1e-20, and was taken for a singular matrix. With the
sample size of the BCG trials (log RR, quadratic, REML) QM was NaN; metafor gives 4.2996. The matrix is now scaled to a diagonal of ones first,
also in `logDet()` and in the permutation worker. Exactly collinear columns are still found (20,000 random designs of five kinds).

**Centring.** `polyCentre()` in `regression.js` subtracts a rounded mean before taking powers if the mean is more than 50 SDs from 0. metafor
stops with "Model matrix not of full rank" from about 100 SDs for a quadratic term, less for a cubic one; it depends on the units.
The fit is the same as `rma(yi, vi, mods = ~ I(x - c) + I((x - c)^2))`. Only the intercept and the lower powers depend on c.

Checked by the "Curve …" groups of `run-crosscheck.mjs`, where metafor is fitted on (x − mean)/SD.

### Moderators with missing values, or far from 0

**Studies used (corrected 2026-12-24).** Studies without a value for a moderator are left out before the design matrix is made, as in metafor. Before, it was made first, from all
studies. So a category, the reference category, a knot of a spline or the centre of a polynomial could come from a study that was not in the model: the BCG trials with
`alloc` and a year, where only a study without a year has some category, gave "collinear". The location-scale model had the same error, for both sets of moderators.

**Uncorrelated columns (corrected 2026-12-24).** Regression, location-scale model, multivariate model and permutation test replace the columns of X by uncorrelated ones, Z = X·R⁻¹,
as the GLMM regression did already, and convert the coefficients back (β = R⁻¹γ). τ², QE, I² and the likelihood are the same for X and Z. A Wald test of some coefficients uses combinations
of γ that span the same hypothesis. Before, sums over X′WX lost digits when a moderator is far from 0 and its product with another one is in the model:

| Model (x + m in place of x, which changes nothing) | m | QM before | QM |
|---|---|---|---|
| Regression, BCG, year × latitude | 1e7 | 12.6914 | 12.7068 |
| Location-scale, x, z and xz for the scale (made-up data) | 2000 | 408.46 | 5.5022 |
| Multivariate, common slopes (made-up data) | 1e7 | 2.5295 | 8.2078 |

If a column differs from a combination of the others by less than 1e-7 of its size, the moderators are called collinear. This refuses designs that were accepted before with an SE in the millions.

metafor stops with "Model matrix not of full rank" for such an x, so the reference is its fit with m = 0: only the intercept and the coefficient of z depend on m, by −m times other coefficients.
Checked by the groups "… missing values" and "… moderator far from 0" (`moderator_checks()` in `scripts/crosscheck_models.R`), with m up to 1e7.

### MR-D convergence

MR-D is the ML model with year + ablat, including likelihood-ratio tests. metafor's default τ² convergence
threshold (1e-5) stops slightly early here: τ² = 0.026897 and QM = 33.919, against 0.026873 and 33.938 when
the likelihood is maximized directly. The app gives the latter. The MR-D, MR-POLY2 and MR-RCS3 blocks
therefore set `control=list(threshold=1e-10)`.

---

## WAAP-WLS benchmarks

**Method** (Stanley, Doucouliagos & Ioannidis 2017, Stat Med 36:1580–1598). The WLS estimate of all studies is Σ(yᵢ/vᵢ)/Σ(1/vᵢ).
A study is adequately powered if Φ(|θ_wls|/SEᵢ − z₀.₀₂₅) + Φ(−z₀.₀₂₅ − |θ_wls|/SEᵢ) ≥ 0.80. WAAP is WLS on those studies, or on
all studies if "one or fewer" are adequately powered (their wording). WLS is *unrestricted*: SE² = Q/(k−1) / Σ(1/vᵢ) over
the studies used, with a t-distribution on k − 1 df, which is what `lm(y ~ 1, weights = 1/vi)` gives.

**Changed 2026-12-23.** The app used the fixed-effect standard error, and one powered study was enough. In simulations without
bias (k = 15), its 95% interval covered the true effect in 95%, 73% and 47% of meta-analyses for τ = 0, 0.1 and 0.2.

### WAAP-1 — BCG Vaccine log-OR (dat.bcg, k=13)

**Data:** same 13 2×2 tables as the BCG pub-bias benchmark (OR measure, no continuity corrections needed).

**Derivation:**

WLS estimate = Σ(yᵢ/vᵢ) / Σ(1/vᵢ) = **−0.4361** (identical to FE pooled estimate).

Power check at |θ_wls| = 0.4361, z₀.₀₂₅ = 1.96:

| Study | vi | SE | ncp | power | adequate |
|---|---|---|---|---|---|
| Aronson 1948 | 0.3571 | 0.5976 | 0.730 | 11.3% | No |
| Ferguson & Simes 1949 | 0.2081 | 0.4562 | 0.956 | 16.0% | No |
| Rosenthal 1960 | 0.4334 | 0.6583 | 0.662 | 10.1% | No |
| Hart & Sutherland 1977 | 0.0203 | 0.1425 | 3.061 | 86.4% | **Yes** |
| Frimodt-Moller 1973 | 0.0520 | 0.2279 | 1.913 | 48.1% | No |
| Stein & Aronson 1953 | 0.0099 | 0.0995 | 4.379 | 99.2% | **Yes** |
| Vandiviere 1973 | 0.2270 | 0.4764 | 0.915 | 14.8% | No |
| TPT Madras 1980 | 0.0040 | 0.0633 | 6.888 | ≈100% | **Yes** |
| Coetzee & Berjak 1968 | 0.0570 | 0.2387 | 1.827 | 44.7% | No |
| Rosenthal 1961 | 0.0754 | 0.2747 | 1.588 | 35.5% | No |
| Comstock 1974 | 0.0125 | 0.1119 | 3.897 | 97.4% | **Yes** |
| Comstock & Webster 1969 | 0.5342 | 0.7309 | 0.597 | 8.2% | No |
| Comstock 1976 | 0.0716 | 0.2676 | 1.630 | 36.8% | No |

kAdequate = 4. WAAP = WLS on {Hart, Stein, TPT Madras, Comstock 1974}:

Σ(1/vᵢ) = 49.23 + 100.95 + 249.56 + 79.84 = 479.58  
Σ(yᵢ/vᵢ) = −71.66 − 96.74 + 3.05 − 27.19 = −192.54  
waap = −192.54 / 479.58 = **−0.4017**  
se = **0.2995**, t = −1.341 on 3 df, p = 0.2723, CI = [−1.3547, 0.5514] (R `lm()`, generate.R block WAAP−1).

**Stored in `benchmarks.js`:** `PUB_BIAS_BENCHMARKS[0].tests.waap`

---

### WAAP-2 — Synthetic asymmetric funnel (k=6)

**Data:** yi = [−0.1, 0.3, 0.1, 0.9, 1.4, 0.5], vi = [0.04, 0.09, 0.0225, 0.36, 0.64, 0.16].

WLS estimate = **0.1436**. All 6 studies have power < 80% at |θ_wls| = 0.1436 (small effect, large SEs). kAdequate = 0 → fallback = true.

WAAP = WLS on all studies = **0.1436**, se = **0.1212**, t = 1.185 on 5 df, p = 0.2891, CI = [−0.1678, 0.4551] (generate.R block WAAP−2).

**Stored in `benchmarks.js`:** `PUB_BIAS_BENCHMARKS[1].tests.waap`

---

## P-curve and p-uniform benchmarks

Until 2026-12-23 both references were R copies of the app's formulas, which hid several errors (listed below).
They are now independent:

- **p-uniform:** the authors' R package `puniform`, method `"P"`. `scripts/puniform_tight.R` only lowers its
  convergence tolerance (from 1e-4), so results can be compared closely. `side` is the direction of the
  fixed-effect estimate.
- **p-curve:** `scripts/pcurve.R`. The authors have no package, and their app takes test statistics. The script
  uses noncentral F and χ² distributions as they do, and stops unless it reproduces every statistic printed by
  Simmons & Simonsohn (2017): full Z = 0.32, half Z = −1.24, flatness Z = −2.95.

| Blocks | Data | Why |
|---|---|---|
| `PCURVE-BCG-OR`, `PUNIFORM-BCG-OR` | dat.bcg log OR, k = 13 | all effects negative |
| `PCURVE-NORMAND-MD`, `PUNIFORM-NORMAND-MD` | dat.normand1999 MD, k = 9 | large scale, few significant studies |
| `PCURVE-NEAR05`, `PUNIFORM-NEAR05` | made-up, k = 7 | p-values just below .05, far tail |
| `PCURVE-MIXED`, `PUNIFORM-MIXED` | made-up, k = 10 | significant results in both directions |

Expected values are in `PCURVE_BENCHMARKS` and `PUNIFORM_BENCHMARKS`. The app agrees within 1e-5, and also on 40
random datasets in `scripts/crosscheck.R`. `metafor::selmodel()` types `"pcurve"` and `"puni"` are different
models (Kim & Viechtbauer 2022; van Aert & van Assen 2023).

**Errors fixed 2026-12-23**

- **p-uniform ignored signs.** The estimate was always positive: OR 2.79 instead of 0.36 for BCG. The bias test
  compared unsigned results with a signed estimate, so with negative effects it practically never detected bias
  (0% of simulated biased datasets, against 55% with the correct test).
- **p-uniform pooled both directions.** Van Aert et al. (2016, footnote 5) leave out effects of opposite sign.
  With no true effect, CI coverage was 92.7% instead of 96.4% in simulation.
- **The bias test used the random-effects estimate.** The method uses the fixed-effect estimate of all studies.
- **A floor of 1e-10 on the denominator** gave wrong results when p-values were just below .05. For z = 2.0, 2.05
  and 2.1 (SE 0.1, 0.2, 0.3) the estimate was −0.46 instead of −1.15.
- **The p-uniform CI** used a normal approximation. It is now exact up to 100 studies, as in `puniform`.
- **The p-uniform CI was always 95%**, also with 90% or 99% chosen (fixed after 1.3.0). `puniform` has only 95% intervals, because it reads the 2.5% points of the
  sum of k uniforms from a table (`get_cv_P()`). For 90% and 99%, `scripts/puniform_tight.R` replaces only those points. It calculates them from
  the characteristic function of the sum, not with the app's recurrence, and stops unless the same calculation reproduces the package's table.
- **p-curve combined studies by the mean of the pp-values.** The authors use Stouffer's method (Fisher's in 2014).
  The old test was valid but weaker: 39% against 44% power with 5 studies at 33% power. The half curve and the
  binomial test were missing, so the verdict could differ. The flatness Z had the opposite sign.
- **Verdict, sources.** "Evidential value" is the rule of Simonsohn et al. (2015). That paper has no rule for "no evidential value". The one
  used here (full curve p < .05, or half curve and binomial both p < .10) is from the authors' p-curve app 4, as also stated in the R package
  dmetar (`pcurve2.R`) and in a published analysis made with the app (PeerJ 6318). Simmons & Simonsohn (2017, note 6) word the second part
  differently: *full* curve and binomial both p < .10.
- **33% power:** the noncentrality is 1.5286 for a power of exactly 1/3. The value 0.8406 given here before has 13%
  power. The code used 1.519 (power 0.33), so only the text was wrong.

---

## EB benchmark

### EB-1 — BCG Vaccine log-RR (GENERIC, k=13)

**Method:** Morris (1983) Empirical Bayes τ² estimator, defined by the steps

adj = (Q(τ²) · k/(k−1) − k) / W,  τ² ← max(0, τ² + adj)

where W = Σ wᵢ = Σ 1/(vᵢ+τ²). They end at Q(τ²) = k−1, the solution of PM, so since 2026-12-25 the app finds both with the same Newton steps; see "Data at the limits".

**R (generate.R block EB-1):**
- tau2 = 0.318069, RE = −0.714968

**Stored in `benchmarks.js`:** "BCG Vaccine – GENERIC (log RR, EB)" entry. Expected tau2 = 0.318.

---

## PMM and GENQM benchmarks

### PMM-1 — BCG Vaccine log-RR (GENERIC, k=13)

**Method:** Paule-Mandel Median (PMM). Like PM, uses RE weights wᵢ = 1/(vᵢ + τ²), but finds τ² where Q(τ²) = χ²₀.₅(k−1) (the median of chi-square(k−1)) rather than its mean (k−1). Implemented with the steps of PM; see "Data at the limits".

Because χ²₀.₅(k−1) < k−1 for k > 2, the iteration target is smaller than PM's, resulting in a slightly larger τ² (more conservative). Gives a median-unbiased τ² estimate.

**Data:** BCG log-RR pre-computed yi/vi (same 13 studies as BENCHMARKS[0] REML entry).

**R (generate.R block PMM-1):**
- tau2 = 0.343409, RE = −0.717085 (RE weights), I2 = 92.86 (τ²-based)

**Stored in `benchmarks.js`:** "BCG Vaccine – GENERIC (log RR, PMM)" entry. Expected tau2 = 0.343.

---

### GENQM-1 — BCG Vaccine log-RR (GENERIC, k=13)

**Method:** Generalised-Q Median (GENQM), FE weights (aᵢ = 1/vᵢ). Finds τ² such that the observed FE Q-statistic lies at the median of its distribution under the RE model with heterogeneity τ².

Under H(τ²): Q_FE ~ Σᵢ λᵢ(τ²) χ²(1), where λᵢ(τ²) are the k−1 positive eigenvalues of S·P·S:
- P = diag(1/vᵢ) − (1/vᵢ)(1/vᵢ)ᵀ / W  (FE P matrix, fixed)
- S = diag(√(vᵢ + τ²))  (depends on τ²)

**CDF method:** numerical inversion of the Laplace transform (1/s)·Π(1 + 2λⱼs)^(−1/2) on a hyperbola through the saddle point of the integrand, which depends on the λⱼ and on q (see `quadraticFormCDF()`); about 40 to 90 terms. Checked with:

| λⱼ | q | Reference | Largest difference |
|---|---|---|---|
| all 1, 29 values of n from 1 to 2000 | 0.3n to 3n | `pchisq()` | 5e-14 |
| 104 sets of 2 to 500, ratio of largest to smallest up to 1e13 | 0.4 to 1.5 times Σλ, or the median | `davies()`, `farebrother()` and `imhof()` (`CompQuadForm`), where two of these agree to 1e-10 | 7e-11, not more than these differ from each other |

Until 2026-12-25 the path was Talbot's contour (Weideman 2006) with 24 nodes, the same for all λⱼ. That loses its digits with many λⱼ: for λⱼ = 1 and q = 0.8n the error was 7e-6 for n = 40, 0.01 for 80, 0.07 for 100 and 1 for 140.
**So τ² with GENQM was wrong for many studies.** Random data (yᵢ uniform on −1 to 1, vᵢ uniform on 0.01 to 0.31; `rma(method="GENQM", weights=1/vi)`, tolerance 1e-12):

| Studies | Moderators | metafor | App before | App now |
|---|---|---|---|---|
| 40 | 0 | 0.2875145 | 0.2875145 | 0.2875145 |
| 100 | 0 | 0.2554725 | 0.2554722 | 0.2554725 |
| 300 | 0 | 0.2176461 | 1.6338188 | 0.2176461 |
| 300 | 1 | 0.2125445 | 0.5061118 | 0.2125445 |
| 1000 | 0 | 0.2413624 | 3.5928768 | 0.2413624 |

The eigenvalues themselves are not calculated. Their product is a determinant, which the matrix determinant lemma gives in k steps, also with moderators (design matrix X):

Πⱼ(1 + 2λⱼs) = Πᵢ eᵢ · det(X′AE⁻¹X) / det(X′AX), with eᵢ = 1 + 2s(vᵢ+τ²)/vᵢ, E = diag(eᵢ) and A = diag(1/vᵢ)

**Pooled estimate convention:** metafor GENQM uses FE weights for the pooled estimate; the app uses RE weights 1/(vᵢ+τ²), consistent with all other estimators. Expected RE in the benchmark is the app's RE value.

**R (generate.R block GENQM-1):**
- tau2 (exact) = 0.382788, RE (app convention, 1/(vi+tau2) weights) = −0.719884

**Stored in `benchmarks.js`:** "BCG Vaccine – GENERIC (log RR, GENQM)" entry. Expected tau2 = 0.383.

---

## RPB and RBIS benchmarks

### RPB-1 — 5 synthetic studies, equal groups (DL, τ²=0)

**Method:** Point-biserial correlation. yi = r_pb (identity). Variance:
vi = (1−r²)³/(n−2) + r²(1−r²)²/(2n)  [Kraemer 1975, metafor "ST" formula]

**Data:** 5 synthetic studies with equal group sizes (n1=n2):
- m1=[55,40,70,62,48], sd1=[10,12,15,11,9], n1=[30,25,40,35,20]
- m2=[45,35,60,50,40], sd2=[11,10,14,12,10], n2=[30,25,40,35,20]

**R (generate.R block RPB-1):**
- r_pb: 0.435497, 0.225079, 0.329520, 0.467504, 0.396108
- vi:   0.010212, 0.018281, 0.009621, 0.007971, 0.017165
- FE: 0.388244, RE: 0.388244, tau2: 0, I2: 0

**Stored in `benchmarks.js`:** "Synthetic – RPB (point-biserial, DL)" entry.

---

### RPB-2 — Heterogeneous (REML, τ²>0)

**Data:** Low r in large-n studies, high r in small-n studies. Equal groups (n1=n2=n/2). Target r_pb ≈ [0.10, 0.12, 0.55, 0.60, 0.50], n=[300,250,50,40,45].

**R (generate.R block RPB-2):**
- r_pb: 0.099834, 0.119618, 0.489494, 0.524222, 0.455383
- vi:   0.003273, 0.003889, 0.010545, 0.011843, 0.013028
- FE: 0.228287, RE: 0.321316, tau2: 0.038473, I2: 84.557

**Stored in `benchmarks.js`:** "Synthetic – RPB heterogeneous (REML, τ²>0)" entry.

---

### RBIS-1 — Biserial, equal groups p=0.5 (DL, τ²=0)

**Method:** Biserial correlation. For p=0.5: z=Φ⁻¹(0.5)=0, φ(0)=1/√(2π)≈0.3989, scale factor ≈ 1.2533.
- r_bis = √(0.25)/0.3989 × r_pb ≈ 1.2533 × r_pb
- Variance: vi = 1/(n−1) × [0.25/φ(0)² − (3/2 + 1)×r_bis² + r_bis⁴]  (z=0 → cross-terms = 1)

**Data:** Same 5 studies as RPB-1.

**R (generate.R block RBIS-1):**
- r_bis: 0.545814, 0.282095, 0.412992, 0.585930, 0.496447
- vi:    0.015505, 0.028126, 0.014854, 0.012034, 0.026036
- FE: 0.487378, RE: 0.487378, tau2: 0, I2: 0

**Stored in `benchmarks.js`:** "Synthetic – RBIS (biserial, DL, p=0.5)" entry.

---

### RBIS-2 — Biserial, heterogeneous (REML), unequal groups (p≈1/3)

**Data:** Same underlying m1/m2/sd as RPB-2, with n1=round(n/3), n2=n−n1.
p1 ≈ [0.333, 0.332, 0.340, 0.325, 0.333]. z = Φ⁻¹(1−p1) ≈ 0.431, φ(z) ≈ 0.365, factor ≈ 1.297.

**R (generate.R block RBIS-2):**
- r_pb:  0.094176, 0.112755, 0.469551, 0.499546, 0.434372
- r_bis: 0.122099, 0.146271, 0.607053, 0.650084, 0.563161
- vi:    0.005494, 0.006538, 0.017510, 0.019909, 0.021870
- FE: 0.282086, RE: 0.395761, tau2: 0.058787, I2: 83.2816

**Stored in `benchmarks.js`:** "Synthetic – RBIS heterogeneous (REML, unequal groups)" entry.

---

## R² benchmarks

### R2-1 — R-squared (raw), homogeneous (DL, τ²=0)

**Formula:** yi = R², vi = 4R²(1−R²)²/n (metafor "LS" formula). The `mi` argument is required by metafor's escalc but does not affect the variance.

**Data:** 5 synthetic studies with similar R² values so Q < df → τ²=0.
r2 = [0.25, 0.22, 0.28, 0.24, 0.26], n = [80, 100, 60, 120, 90].

**R (generate.R block R2-1):**
- yi: 0.25, 0.22, 0.28, 0.24, 0.26
- vi: 0.007031, 0.005354, 0.009677, 0.004621, 0.006328
- FE: 0.246174, RE: 0.246174, tau2: 0, I2: 0

**Stored in `benchmarks.js`:** "Synthetic – R2 (raw R², DL)" entry.

---

### R2-2 — R-squared (raw), heterogeneous (REML, τ²>0)

**Formula:** same as R2-1.

**Data:** 5 synthetic studies — low R² in large-n, high R² in small-n.
r2 = [0.04, 0.09, 0.49, 0.36, 0.25], n = [200, 150, 50, 80, 100].

**R (generate.R block R2-2):**
- yi: 0.04, 0.09, 0.49, 0.36, 0.25
- vi: 0.000737, 0.001987, 0.010196, 0.007373, 0.005625
- FE: 0.106064, RE: 0.229216, tau2: 0.029087, I2: 87.8553

**Stored in `benchmarks.js`:** "Synthetic – R2 heterogeneous (REML, τ²>0)" entry.

---

### ZR2-1 — Fisher-z R² (ZR2), homogeneous (DL, τ²=0)

**Formula:** yi = atanh(√R²), vi = 1/n. Back-transform: R² = tanh(yi)². Note vi = 1/n, not 1/(n−3).

**Data:** Same 5 studies as R2-1.

**R (generate.R block ZR2-1):**
- yi: 0.549306, 0.508841, 0.588964, 0.535926, 0.562597
- vi: 0.012500, 0.010000, 0.016667, 0.008333, 0.011111
- FE: 0.544692, RE: 0.544692, tau2: 0, I2: 0

**Stored in `benchmarks.js`:** "Synthetic – ZR2 (Fisher z of √R², DL)" entry.

---

### ZR2-2 — Fisher-z R² (ZR2), heterogeneous (REML, τ²>0)

**Formula:** same as ZR2-1.

**Data:** Same 5 studies as R2-2.

**R (generate.R block ZR2-2):**
- yi: 0.202733, 0.309520, 0.867301, 0.693147, 0.549306
- vi: 0.005000, 0.006667, 0.020000, 0.012500, 0.010000
- FE: 0.415038, RE: 0.507818, tau2: 0.061579
- RE back-transformed: tanh(0.507818)² ≈ 0.219

**Stored in `benchmarks.js`:** "Synthetic – ZR2 heterogeneous (REML, τ²>0)" entry.

---

## CLES benchmark

### CLES-1 — Normand 1999 SMD (REML, k=4)

**Method:** Common Language Effect Size (McGraw & Wong, 1992). CLES = Φ(d / √2), where d is the RE pooled SMD and Φ is the standard normal CDF. CI endpoints are transformed through the same function: CI = [Φ(lb/√2), Φ(ub/√2)].

**Data:** same 4 studies as the Normand 1999 SMD benchmark (`BENCHMARKS` entry "Normand 1999 – SMD Hedges' g, 4 studies (REML)").

**Derivation:**

From metafor (REML):
- RE = −1.2074, 95% CI = [−2.2245, −0.1902]

CLES = Φ(−1.2074 / √2) = Φ(−0.8537) = **0.1966**  
CI = [Φ(−2.2245 / √2), Φ(−0.1902 / √2)] = [Φ(−1.5727), Φ(−0.1345)] = [**0.0579**, **0.4465**]

**R verification (generate.R block CLES-1):** all values match to 4 decimal places.

**Stored in `benchmarks.js`:** `BENCHMARKS[0].expected.cles` (Normand SMD entry).


---

## Cronbach's α benchmarks

Blocks ALPHA-1 (ARAW), ALPHA-2 (ABT) and ALPHA-3 (AHW) pool alpha = [0.60, 0.85, 0.90] with 10 items and
n = 100 per study, using DL. yi and vi come from metafor `escalc()`, and the app uses the same formulas:

| Type | yi | vi | Back-transform |
|------|----|----|----------------|
| ARAW | α | 2k(1−α)² / [(k−1)(n−2)] | none |
| ABT | −ln(1−α) | 2k / [(k−1)(n−2)] | 1 − exp(−yi), 0 below yi = 0 |
| AHW | 1 − (1−α)^(1/3) | 18k(n−1)(1−α)^(2/3) / [(k−1)(9n−11)²] | 1 − (1−yi)³, 0 below yi = 0 and 1 above yi = 1 |

**Limits beyond 0 and 1 (changed 2026-12-25).** As in metafor's `transf.iabt()` and `transf.iahw()`. Before, a confidence or prediction limit could be shown below 0, and with AHW above 1:
α = 0.05 with 3 items and 12 people was 0.050 [−1.779, 0.675] with ABT and is now 0.050 [0.000, 0.675]. An observed α is never below 0, so only limits and estimates of models change.
`run-crosscheck.mjs` ("Shown ABT", "Shown AHW") and `run-ui-numbers.mjs` compare the shown values. ARAW is not transformed: its limits are shown as they are, as in metafor.

**Bug fixed 2026-12-23.** The app had k² instead of k in the ARAW and AHW variances, so they were too
large by a factor of about k. The benchmarks missed it because `generate.R` and `compare.R` used copies of
the app's formulas instead of calling `escalc()`. A simulation of parallel items (20,000 replicates)
confirmed metafor's values: for k=10, n=100, α=0.60 the variance of α̂ is 0.0039; metafor gives 0.0036
and the old app formula gave 0.0356.

---

## One-sample SMD

Blocks SMD1-1 and SMD1-2, DL and REML, 5 synthetic studies.

metafor's `SMD1` is a two-group measure. Its nearest measure is `escalc("SMN")`, the single-group standardized mean. yi matches
exactly. The variance is 1/n + yi² / (2(n−1)) in the app, and 1/n + yi² / (2n) in metafor.

**SMD1H was removed in 1.5.0.** It was the same effect with the variance J² · (1/n + d² / (2(n−1))), which is further below the
exact one (last column of the table). Its name suggested unequal variances, but there is only one group.

**Source (checked 2026-12-23).** Hedges (1981), p. 117, treats the corrected effect as normal with variance 1/ñ + δ²/(2m),
where m is the degrees of freedom of the SD. The paper is about two groups, but the derivation only needs a noncentral t; with one
group ñ = n and m = n−1, which is SMD1. The app used to cite Hedges & Olkin (1985) and metafor's SMD1 instead.

**Accuracy.** Mean of the variance over all samples, compared with the exact variance (noncentral t):

| n | δ | SMD1 | metafor SMN | SMD1H |
|---|---|---|---|---|
| 10 | 0.2 | −1.8% | −2.6% | −16.7% |
| 10 | 0.5 | −3.9% | −5.6% | −17.0% |
| 10 | 1 | −8.6% | −12.2% | −17.7% |
| 20 | 0.2 | −0.5% | −0.7% | −7.9% |
| 20 | 0.5 | −1.4% | −2.1% | −8.1% |
| 20 | 1 | −3.5% | −5.3% | −8.4% |
| 40 | 0.5 | −0.6% | −0.9% | −3.9% |
| 100 | 0.5 | −0.2% | −0.3% | −1.5% |

SMD1 is the closest in every case tried (n 5–200, δ 0–3), so its formula is kept although metafor has 2n. In pooled results the choice matters little: in a simulation (12 studies, DL) the coverage of the 95% interval
differed by at most 0.5 points between SMD1 and SMN, and was up to 1.8 points lower with SMD1H (n = 8–20; at most 0.5 points for n = 15–40).

SMCC is the same effect on change scores, but has 2n, as in metafor. So SMD1 on change scores gives a slightly larger
variance than SMCC.

**Tests.** The blocks and `scripts/crosscheck.R` take yi and vi from metafor and multiply only the part of vi that depends on the effect by
n/(n−1). `run-crosscheck.mjs` also compares the variance with the exact one.

---

## Effect types promoted from cat()-only to automated BENCH coverage (F-18, F-19, F-24)

**Resolved 2026-05-30.** These effect types originally had generate.R blocks that produced
human-readable output via `cat()` but did not store results in the `BENCH` list. They are
now fully promoted: each block writes to `BENCH[["<ID>"]]`, `benchmark_reference.json`
contains the R ground truth, and `diff_benchmarks.mjs` compares JS against R automatically.

### Promoted blocks

| Audit finding | Effect type(s) | generate.R block IDs | Verification status |
|---------------|---------------|----------------------|---------------------|
| F-24 | UCOR (uncorrected correlation) | UCOR-1, UCOR-2 | BENCH added 2026-05-30; rBlock in benchmarks.js; diff passes |
| F-18 | IRD (incidence rate difference), IRSD (incidence rate SD) | IRD-1, IRD-2, IRSD-1, IRSD-2 | BENCH added 2026-05-30; rBlock in benchmarks.js; diff passes |
| F-19 | YUQ (Yule's Q), YUY (Yule's Y) | YUQ-1, YUQ-2, YUY-1, YUY-2 | BENCH added 2026-05-30; rBlock in benchmarks.js; diff passes |
| F-20 | SMD1 | SMD1-1, SMD1-2 | Added 2026-12-23; see "One-sample SMD" |
| F-25 | ARAW, ABT, AHW (Cronbach's α) | ALPHA-1, ALPHA-2, ALPHA-3 | Added 2026-12-23; exposed and fixed a variance bug |
| — | AS, RPB, RBIS, R2, ZR2 | AS-1/2, RPB-1/2, RBIS-1/2, R2-1/2, ZR2-1/2 | Added 2026-12-23 |
| — | EB, PMM, GENQM (τ² estimators) | EB-1, PMM-1, GENQM-1 | Added 2026-12-23 |
| — | Quadratic, spline and ML meta-regression | MR-POLY2, MR-RCS3, MR-D | Added 2026-12-23 |

These blocks all use `BENCH[["ID"]] <- list(...)` (top-level `<-`, not `<<-` which fails outside a function),
pass `node diff_benchmarks.mjs`, and are included in `benchmark_reference.json`.

---

## Random-data cross-check (scripts/crosscheck.R)

`scripts/crosscheck.R` runs metafor on random data, edge cases and published datasets from metadat, and
writes `js/tests/crosscheck_reference.json`. `js/tests/harness/run-crosscheck.mjs` (part of
`run_tests.mjs`) runs the app on the same data. It never copies an app formula. Differences it allows for:

- **UCOR:** metafor's ₂F₁ (package gsl) is off by up to about 5e-4 of yi when r is near 0. For r = −0.04,
  n = 12, direct integration gives −0.0425673, as the app does; metafor gives −0.0425900.
- **RTET:** metafor fits it numerically, so agreement is to about 2e-4. With a zero cell the app adds 0.5;
  metafor does not. Near ±1 metafor's variance is wrong: 30 tables up to there are compared with the exact root; see "Tetrachoric correlation algorithm".
- **GENQ, SQGENQ, GENQM:** metafor also pools with the custom weights; the app pools with 1/(vᵢ+τ²).
- **TES:** χ² agrees to 1e-4 only, because metafor cuts its integral over the true effects at ±5τ. The exact p is
  compared up to 15 studies, beyond that metafor is too slow.
- **Prediction interval:** not given by the app for k = 2.
- **GOR** is compared with the package `genodds`, and for two categories with metafor's OR.
- **SMD1:** metafor has 2n in the variance where the app has 2(n−1); see "One-sample SMD". It is also compared with
  the exact variance.
- **p-uniform and p-curve** are compared with `puniform` and `scripts/pcurve.R` instead of metafor.

### Models, diagnostics, intervals and bias tests (added 2026-12-23)

`scripts/crosscheck_models.R` and `js/tests/harness/crosscheck-models.mjs` add multivariate, location-scale and step-function
selection models, influence diagnostics, BLUPs, cumulative, subgroups, contrasts, cluster-robust SEs, Henmi-Copas, τ² confidence
intervals, bias tests, permutation tests and the Bayesian analysis. References: metafor; `bayesmeta` (Röver 2020) for the Bayesian
analysis; R's `lm()` for PET-PEESE, Peters, Deeks and WAAP, because metafor has no equivalent or uses other weights.
`meta::metabias()` would be a second check of Peters and Deeks; the package `meta` is not installed here.

The location-scale model is compared with ML and REML, on the same data, with AIC and BIC; the scale moderator is a number or a category.

Fitted models can have several maxima. Each metafor fit is repeated with several optimizers and tight settings. The app must reach a
likelihood at least as high; estimates are compared if both found the same maximum. Differences allowed for:

- **Location-scale, τ² = 0 for some or all studies:** the scale coefficients go to minus infinity or are not identified. metafor
  prints whatever values its search stopped at. The app reports no standard errors and says why.
- **Step function:** metafor stops weights at 100, the app does not.
- **Orwin's N** equals metafor's with `weighted = TRUE`.

**Two maxima of the likelihood (ML and REML).** With one study far more precise than the others, the likelihood of τ² can have a maximum at 0
and another above it, and Fisher scoring stops at the nearest one. Since 2026-12-23 the app, like metafor, uses τ² = 0 if its likelihood is higher.
Example (ML): yᵢ = (0.589, −0.349, 0.899, 1.862, −0.043, 0.899, 0.002), vᵢ = (0.00001, 0.151, 0.228, 0.281, 0.106, 0.297, 0.051): τ² was 0.209, now 0.
Checked with 900 random datasets made to cause this (k = 3 to 14, one very precise study in two thirds, with and without a moderator) against a grid
search of the likelihood. τ² = 0 was better than the app's estimate in 130 with ML and 1 with REML before, and in none after. With ML, metafor is
still below the best likelihood in 79.

**REML and ML find the highest maximum (2026-12-26).** Plain Fisher scoring can step to and fro over the maximum ("did not converge", with a τ² that can be far off), or stop at the lower of two maxima, also if that is not at 0.
`highestTau2()` in `tau2.js` corrects a step when the last two show that it is far too long or too short, and then looks for other maxima; it explains why it can stop looking at max(vᵢ) − 2·min(vᵢ). The worker of the permutation test has a copy.
The tolerance and the largest number of iterations are the same. Checked against a dense search of the likelihood (k = 3 to 23, SEs from 0.02 to 1, τ from 0 to 1):

| Random data | | below the highest maximum | not converged | mean iterations |
|---|---|---|---|---|
| 2.6 million, pooled | REML | 890 → 5 | 863 → 0 | 11.2 → 8.1 |
| | ML | 784 → 49 | 4608 → 0 | 10.0 → 7.0 |
| 174,000, 1 to 3 moderators | REML | 125 → 1 | 652 → 0 | 11.5 → 8.1 |
| | ML | 28 → 1 | 382 → 0 | 10.4 → 5.7 |

- Where the old result had converged at the highest maximum, τ² is the same to 1e-9 (in one dataset it now is at a higher maximum, which the dense search had missed).
- **What is left** is a very narrow maximum close to 0, where the other one is: the log-likelihood is then less than 0.01 below the highest one, and τ² is 0 instead of about 0.0001 to 0.002. That is about 2 in a million datasets with REML and 2 in 100,000 with ML.
  Rarer still, two maxima lie within one step of the search; the difference in log-likelihood was then below 0.01 too.
- With 1 to 3 variances of 1e-8 to 1e-4 next to much larger ones, no result for 78,000 datasets was below the highest maximum, and all converged (before, 2.5% did not in regressions with REML).
- **metafor** 5.2-1 mostly stops with an error where Fisher scoring steps to and fro, and reaches the maximum with `control = list(stepadj = .5, maxiter = 1000)`. With two maxima it can also stop at the lower one.
- So "Highest maximum" in `crosscheck.R` compares 14 of these datasets (page and worker) with an own maximisation in R, not with `rma()`.
- The three-level and multivariate models have searches of their own, from several starting points; the location-scale model is described below.

**The iterations for τ² stop at a step of 1e-10 × max(1, typical variance) (2026-12-25).** It was 1e-10, whatever the units. If the variances are about 1e6 or more, that is below the rounding errors of τ²,
and the app said "did not converge" although the results were right. The typical variance is the median, which one study with a very large or very small variance does not change. Share of 500 random datasets
(k = 5 to 24, vi = 0.01 to 0.3, effects and SEs multiplied by a factor) that were flagged, before and after:

| Factor | REML | ML | PM | EB | REML, regression | PM, regression |
|---|---|---|---|---|---|---|
| 1 to 100 | 0% → 0% | 0% → 0% | 0.2% → 0.2% | 0.2% → 0.2% | 0.2% → 0.2% | 0% → 0% |
| 1,000 | 0.6% → 0% | 1.2% → 0% | 2.6% → 0.2% | 3.6% → 0.2% | 1.6% → 0.2% | 1.2% → 0% |
| 10,000 | 36% → 0% | 35% → 0% | 16% → 0.2% | 21% → 0.2% | 31% → 0.2% | 14% → 0% |
| 1,000,000 | 37% → 0% | 36% → 0% | 22% → 0.2% | 27% → 0.2% | 32% → 0.2% | 18% → 0% |

What is left in this table are searches that do not finish on any scale. A step of 1e-12·τ² or less also counts, because of the rounding errors of a τ² far larger than the variances: without that, the app said "did not converge" for
15 to 35% of random datasets with an SD between studies of 10,000 times the typical SE, and now for none of 400. The pooled estimate and its SE differ from before by at most about 1e-9 SE, and not at all if the median variance is at most 1.

**Location-scale model: log-likelihood (2026-12-25).** It now has −k/2·log(2π), as metafor's `logLik()`: −12.665 instead of −0.719 for benchmark LS-A (k = 13).
Tests and estimates did not change, because the constant cancels out.

**Location-scale model: a better solution elsewhere (2026-12-26).** The likelihood can have several maxima, and the search can end in one that is not the highest. The estimates stay as they are, in line with
metafor, but the app does a wider search and warns if it finds a log-likelihood that is at least 0.1 higher (`otherScaleFits()`). In most of these solutions τ² is about 0 for all studies but one to five: these are beyond a cut in some direction
of the space of the scale moderators. So the search tries, in up to 100 directions, the cuts that leave 1, 2, 4, 8, ... studies, and goes on from the best starting points, up to 150 (fewer directions and points if k > 100). An example with metafor's numbers is in
`scripts/ui_reference.R` (`otherSolution`).

Checked on 6660 new random datasets that were not used to choose the directions and starting points (k = 8 to 100; half with one location and one scale moderator and k up to 50, half with 0 to 3 location and 1 to 3 scale moderators, other
units, skewed moderators and coarse data), against a much denser search with an own likelihood: 160 BFGS searches from the best and from random ones of several thousand starting points.

| New random data, 6658 fits each | a better solution exists | warned, rightly | warned, wrongly | missed |
|---|---|---|---|---|
| REML | 91 | 91 | 0 | 0 |
| ML | 109 | 109 | 0 | 0 |

R, with the likelihood written from the formula, confirmed all 200 warnings at the solutions of the app. The denser search itself had missed 2 of them. In 600 of these fits (seeds 50001 to 50300), `optim()` in R from 60 starting points found the 2 better solutions that the app warned of, and no other.
The search before this one (20 starting points, 12 cuts in the directions of the moderators and their sums and differences) misses 7 of 89 with REML and 7 of 105 with ML in the same data. In the 10,260 datasets that the new search was tuned on (20,520 fits), it
misses 1 of 329: k = 8, with two location and three scale moderators. The whole model takes 15 ms at the median and 31 ms on average for the new data (5 and 13 ms before), 0.1 s with three scale moderators and k from 60 to 100, and 1.5 s with nine location and nine scale moderators and k = 100 (0.9 s before). With k = 1,000 it takes as long as before with up to three moderators of each kind (0.07 to 0.5 s), and less with more.
With more than three scale moderators the search has been checked for time only. These data have no splines. In 2798 other fits, a part of them with a spline as scale moderator, 56 have a better solution and the app missed one (gain 0.43): τ² is clearly above 0
there only for the studies in a narrow band of the moderator, not beyond a cut.

**Location-scale model: no lower limit for τ² (2026-12-26).** τᵢ² = exp(zᵢ′γ), as in metafor. Before, `lsModel()` kept it at 1e-8 or more (`MIN_VAR`), whatever the units. That put a kink in the likelihood. With standard errors below about
0.005 the log-likelihood could be too low (for 20 studies with vᵢ from 2e-6 to 3.4e-5, three categories and ML: 73.67244 against 73.67322), a right result could be called "did not converge", and γ could have SEs that mean nothing. The results
no longer depend on the units. Compared for 20,520 fits (10,260 random datasets, each with REML and ML), before and after:

- **"Did not converge":** 42 before, none after. Two changes did this: no limit, and steps of at most 0.001 for the second derivatives. Where γ runs off to infinity, longer steps gave an SE that is not there.
- **SEs of γ:** with second derivatives from the exact gradient, 18,894 of 18,895 fits that should have SEs have them, within 0.6% (99.9% within 0.08%), and none of the 1,625 others. Before, 77 fits had SEs that they should not have, and 141 should have had them but were refused or called "did not converge".
- **The estimates:** in 18,228 fits with a typical standard error of 0.005 or more, 4 ended at another maximum of the likelihood: 3 lower (by 0.06, 0.36 and 2.40; all three now have the warning that another solution fits better) and 1 higher (by 0.30). All others have the same log-likelihood within 0.00013.
  80 have no SEs of γ any more, because γ runs off to infinity. In 25 of the 16,793 with SEs before and after, γ or an SE moved by more than 0.1% of the SE, 8 of them by more than 1%: these have a slope that is almost undetermined, or one of the other maxima.
  In 2292 fits with smaller standard errors, 4 ended elsewhere: 14.48 higher, and 0.46, 0.26 and 0.06 lower. The last one has no warning, because the best solution is only 0.064 higher. metafor with its default optimizer ends at the lower maximum too in four of these six (in the others it stopped with an error or ended higher).
- **Against metafor:** 400 other random datasets, each with REML and ML, and six fits of metafor for each (three optimizers, two starting points). The best of the six has the same log-likelihood (within 1e-6) in 791 of 800, and a lower one in 3.
  In 3 it is higher by 2e-6, in 1 by 0.058 (below the threshold of 0.1 for a warning), and in 1 dataset by 0.65 with REML and 1.06 with ML: the app warns there, and its own search found 0.65 and 1.18. In the 741 with the same likelihood and SEs in both, β and γ agree within 3e-5 SE and the SEs of β within 1e-6.
  The SE of γ differs by more than 1% in 11, by up to 77%: there the app agrees within 1e-5 with second derivatives from the exact gradient in R, and metafor's numerical ones are off. In 51 only metafor gives SEs of γ: in all of them the likelihood is almost flat in some direction
  (least eigenvalue of the information below 3e-5 in uncorrelated columns; the app gives no SEs below 1e-4).

**Location-scale model: infinite scale coefficients (2026-12-27).** If τ² is estimated as 0 for some studies, such as those of one category, a scale coefficient runs off to −∞ or ∞. metafor shows an SE for it that depends on where its search stopped, often 1,000 to 60,000, or no SEs at all.
The app shows none for that coefficient. For the others it gives the SE, test and interval, as metafor (`finiteScale()` in `regression.js`; the names of those without are in `convergence.withoutSE`). A test of a moderator, or of all scale moderators, is given only if all its coefficients have an SE; metafor also gives a test with
the SE of 30,000. So QM of the scale part is missing in the app.

- **Method:** τᵢ² counts as 0 below 1e-5·vᵢ. In the limit those are exactly 0, and the likelihood depends only on zᵢ′γ of the other studies. A coefficient is finite if it is a combination of these zᵢ′γ. The SEs come from the Hessian for that smaller problem. If zᵢ of a study with a tiny τ² is itself such a combination, as far down
  a slope, the study keeps its own τ². The number 1e-5 is in a gap: in the 1808 fits below, only 289 of 40,111 studies have a τᵢ²/vᵢ between 1e-7 and 1e-4.
- **Only if it is certain:** the limit must have the same log-likelihood as the solution shown (within 1e-6), it must be a maximum (the log-likelihood can rise by at most 1e-8), its Hessian must pass the limit for SEs of the ordinary case, and REML must determine the smaller problem too. Otherwise no scale coefficient has an SE, as before.
  Of the 1808 fits below, 1522 got as far as the first check: 5 differ by more than 1e-7 in log-likelihood, and one of these by more than 1e-6 (3.4e-6: its search stopped early).
- **Checked** on 4,200 random datasets (REML or ML; z, t or Knapp-Hartung; k = 9 to 40; one to three scale moderators, among them a year and a sample size up to 100,000; effects × 1, 1000 or 0.001). In 1808 no scale coefficient had an SE before; 1512 of these now have some. The other 2392 results are the same to the last bit.
  For each of the 1512, metafor was also run with the infinite coefficients kept at the values of the app (`alpha =`): the same log-likelihood in all 1512, and 3,525 of 3,529 SEs within 1% (3,464 within 0.01%). The other 4, each in another dataset, differ by up to 9%: there second derivatives of the log-likelihood in R
  agree with the app within 2e-6. The cause is metafor's step for a derivative, which depends on the coefficient. In three of them a coefficient is nearly 0: with a larger step (`hessianCtrl = list(d = .5)`) metafor comes to within 0.6% of the app. In the fourth a scale moderator is the year: with the year minus its mean metafor gives the SE of the app.
- **Without that help,** metafor has the same log-likelihood in 1667 of the 1808, a lower one in 106, a higher one in 8 and no fit in 27. Of the 1667, 59 have some SEs in the app and none at all in metafor. metafor's SE is below 1,000 for 169 coefficients without one in the app.
  For most of these the search of metafor stopped early on the way to infinity (SE above 90, and another γ). In a few fits all coefficients are finite, but one of them has an SE above 100 in uncorrelated columns: the app then gives none, as before, although metafor's SEs of the others are fine.
- **I² and the largest τ²** are not called approximate if some coefficients have an SE: the log-likelihood can then rise by at most 1e-8, so log τ² of the other studies would change by less than 2e-4 of its SE. If none has an SE, the warning still says it.
- **Reference values:** a study far down a slope has a test of its own in `tests.js` (without its own τ² the SEs are lost; in 26 of 2033 other random fits with some SEs). For the rest see `infinite_scale_checks()` in `scripts/crosscheck_models.R`, 20 fits.

**Location-scale model: another solution that fits exactly as well (2026-12-26).** With REML, two studies that are alone in a category say something about the sum of their two τ² only. If a scale moderator is 1 and −1 for these two and 0 for all others, γ and −γ
have the same likelihood, but the p-value can be very small. y = 0.1, 0.5, 0.3, 0.9, −0.2, 0.4, 1.9, −1.2 and v = 0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05, with the last two studies in a category of their own: metafor gives γ = 4.417 or −4.417
(SE 1.633, p = .007), depending on the starting point, with the same log-likelihood (−4.4704911), and −1.499 or 1.574 for the location coefficient of that category. The app keeps the estimates, SEs and p-values, as metafor, but says that they are arbitrary (`equal`, `equalSolutionNote()`).

- **How it is found:** for each scale moderator the app calculates the likelihood along a line: only the slope of that moderator changes, and τ² at its median stays the same (0 in the example, so only the two studies change). The other solution is on this line, whatever the two values are.
  The line has 297 slopes, in steps of 7%, up to a change of 1000 in log τ² for the study farthest from the median. A search starts from each maximum on it, and from the mirror image in the uncorrelated columns. All solutions of the wider search count too.
  A solution is equal if its log-likelihood is within 1e-6, if the likelihood is lower halfway between the two (by more than 1e-6), and if vᵢ + τᵢ² differs by more than 1% for some study. So the app does not look at the design, and also finds other forms: 3 and 1 with 2 for all others,
  3 and −1 (the other solution is then not the mirror image: 1.472 and −4.417), several such categories, a second scale moderator, and ML if the two studies have the same variance.
- **Checked** on 11,000 random datasets with such a pair (REML; 100 for each of eleven designs and k = 8, 10, 12, 16, 25, 40, 50, 60, 100 and 200). The other solution was calculated from the sum of the two τ². The designs: 1 and −1, 3 and −1, 1 and −3, 5 and −0.2, 20 and −0.1, 3 and 1 with 2 for all others;
  the first, second and fourth also with a second scale moderator; and two pairs, with the same moderator or one each. 8439 have another solution, and the app found it in all but one. There the two slopes are −0.31 and −0.24, and the likelihood between them is lower by 6e-7 only, so they count as one.
  In 2277 there is no other one, and no warning: the best sum of the two τ² is about the lowest one that the model can have (for 1 and −1 the slope is then 0; p = 1). 284 have no SEs of γ.
  With starts at mirror images only, 231 of the 8439 were missed, nearly all with k of 40 or more and a pair that is no mirror image: up to a third with k = 200. An example with k = 50 and metafor's numbers is in `tests.js`.
- **Ordinary data:** no such warning in 33,836 fits (the 20,520 and the 13,316 above). Nor in 3000 fits of 1500 small random datasets with one effect that is 10,000 to 2,000,000 (`tests.js` has an example): the residuals there are those of the fit shown. With residuals of an unweighted fit, rounding errors looked like another solution in 35.
- **With infinite scale coefficients:** the note gives no values of the other solution. A coefficient can be finite in one solution and infinite in the other, and the number at which the search stopped then means nothing. The note names the scale coefficients with an SE
  that differ, those without an SE that have the opposite sign there, and the location coefficients that differ: these can have p < .001 with an arbitrary sign. Example with metafor's numbers in `tests.js`: −1.500 or 1.574. If it can name none, it warns about the τ² of single studies. In 2951 random fits of this kind there was always a note, and it named the location coefficient whenever that differed by more than 0.01 SE.
- **Not found:** a solution to which neither these lines nor the wider search lead. And nothing is said if no scale coefficient has an SE, because another warning then says that they cannot be estimated. A category with a τ² for each of its two studies is another matter: γ is then undetermined along a curve (`convergence.flat`, below).

**Location-scale model: REML (2026-12-26).** `lsModel()` can use REML or ML (`method`). The app uses ML if ML or a GLMM is chosen, and REML otherwise: also with DL, PM, MH, Peto and so on, with a note, where metafor stops with an error. The formula is eq. 9 of Viechtbauer & López-López (2022), with metafor's default `REMLf = TRUE`; wᵢ = 1/(vᵢ + τᵢ²), and p and q count the coefficients with the intercepts:

LL = −(k − p)/2·log(2π) + ½·log|X′X| − ½·Σ log(vᵢ + τᵢ²) − ½·log|X′WX| − ½·Σ wᵢ(yᵢ − xᵢ′β̂)²

- **LR test of the scale moderators:** twice the difference of the two restricted log-likelihoods. X is the same in both models (section 2.5.3 of the paper).
- **AIC and BIC:** p + q parameters, and for BIC k studies with ML, k − p with REML (eqs. 19 and 20).
- **Benchmarks:** LS-A, LS-B and LS-C are `rma(yi, vi, mods = , scale = , method = "ML")` for the BCG data, without a moderator, with `ablat` for the scale, and with `ablat` for both. LS-D, LS-E and LS-F are the same three with
  `method = "REML"`. All numbers come from metafor (`logLik()`, `AIC()`, `BIC()`), none from own R code.
- **300 random datasets** (k = 8 to 50, one location and one scale moderator) against the best of six fits of metafor (three optimizers, two starting points). In 285 both had SEs for γ and the same likelihood (within 1e-6): β and γ within 1e-6 SE, the SE of β within 1e-7 of its size.
  The SE of γ was within 0.01%, except in two datasets, where metafor's numerical Hessian was off by 0.5% and 0.3%
  (checked for the first with the exact gradient: the app has the right one to 7 digits). In 12 γ could not be estimated; the likelihood was the same. In two metafor had a higher likelihood (by 0.25 and 0.16), and the app warned for both that another solution fits better. In one the app had the higher one.
- **τ² of about 1e200.** The search can try such values. |X′WX| is then too small for a number, becomes 0, and its logarithm gives LL = +∞, although in fact LL goes to −∞. The app adds logarithms (`logDet()`), which has no such limit, and never uses a likelihood that is not finite.
  Either of the two is enough. With the plain determinant and no such check, about 1 in 200 random datasets with k = 8 to 11 ended with an infinite likelihood (1 in 90 if `wls()` did the same for very unequal weights).
- **Scale coefficients that REML cannot determine.** The restricted likelihood depends on the variances only through Σᵢ (vᵢ + τᵢ²)·mᵢmᵢ′, where mᵢ is column i of M = I − X(X′X)⁻¹X′. If γ can move along a line or curve without changing this sum, every γ on it fits equally well, whatever the data are. Two examples:
  - A study that alone determines a location coefficient, such as the only one of its category (mᵢ = 0), and that has a scale coefficient of its own. Nothing is known about its τ².
  - Two studies in a category, each with a scale coefficient of its own. Only the sum of the two τ² is known. Three studies in a category do determine three τ².

  The app then gives no SEs or tests of γ (`convergence.flat` is true). It looks at the design only (`scaleDetermined()`), not at the estimates, because rounding errors can look like a finite SE. In 18,000 random datasets of these two kinds (SD of log vᵢ 0.5 to 6) all were found; without this check 37 had SEs or "did not converge".
  In 4,500 datasets of 18 other kinds no result with SEs was refused, and of the designs with up to 45 studies (4,317) R gave the same answer for each (rank of the matrix of these sums).
  The expected information at the estimates found the 18,000 too, but refused sound fits: when a scale moderator is +1 and −1 for two studies in a category, for example, the maximum is often at a slope of 0, where the expected information is 0 but the likelihood does fall on both sides.
- **metafor in these cases** stops with an error ("singular matrix"), or keeps what its search began with, sometimes with an SE. y = 0.1, 0.5, 0.3, 0.9, −0.2, 0.4, 0.6, 1.4 and v = 0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05, with the last study in a category of its own: the start values −3, 3 and 10 give
  the same log-likelihood (−2.4507736) and SEs of 0.27, 1.47 and 47.9 for the location coefficient of that category. With another study in that category (y = 0.2, v = 0.04) and a τ² for each, three starts give the same log-likelihood (−3.7054601), but −0.11, 0.44 and 0.99 for that coefficient, with SEs of 0.27, 0.62 and 0.28.
  So with two studies the estimate itself is arbitrary, not only its SE. This is so in the app too. The coefficients of the other categories do not depend on it.
- **A better solution elsewhere, with REML:** see above.

### Data at the limits (2026-12-25)

`js/tests/harness/run-extremes.mjs` runs every analysis on data at the limits: 1 to 3 studies, equal effects, variances from 1e-8 to 1e6 in one dataset, empty cells, one cluster, collinear moderators. Each result must be finite or have a
reason. The finite ones are compared with metafor on a sample of these data: "Table of estimators", "Leave-one-out, extreme data" and "Baujat" in `crosscheck_models.R`. Differences from metafor that remain:

- **Knapp-Hartung if the effects do not differ at all**, or a regression fits every study: the SE is 0. metafor then prints t = Inf and p < .0001; the app gives the interval without width, but no t or p, and says why. As in metafor, a weighted
  residual sum of squares of at most 2.2e-16 counts as 0.
- **Begg's test with equal effects or equal variances:** as metafor, the app gives no τ and no p, and says why. (Until 1.9.0 it gave τ = 0 and p = 1.)
- **Henmi-Copas with very unequal variances:** metafor's `hc()` stops with an error or uses an integral that is too coarse. With that integral cut into small steps, metafor's own code gives the interval of the app to 9 digits.
- **GENQM with very unequal variances:** `rma()` stops with an error, so there is no comparison.

**Paule-Mandel, EB, PMM and DLIT** used steps of (Q − df)/W, which can be very small. After 100 or 200 of them the app gave what it had, with a warning: for yᵢ = (−0.10, 0.27, 0.03, 0.06, −0.13, 0.01, 0.08), vᵢ = (0.2, 0.005, 0.03, 0.1,
0.3, 0.006, 0.08) τ² = 0, but it is 0.00125934 (metafor, PM). Newton steps for 1/Q(τ²) = 1/df need 3 to 6 for ordinary data (4000 random datasets with variances of 0.01 to 0.3 per estimator: τ² within 1e-9 of the former value wherever that had converged), and up to 15 for the data in the next paragraph.

**One to three tiny variances next to large ones.** Near the smallest variance, every step of these searches, and of Fisher scoring for REML and ML, is about as small as min(vᵢ) + τ², however far away the solution is. A step below the stopping step says nothing
there: with yᵢ = (10, 110, 50, −80, 220), vᵢ = (1e-8, 1e4, 1e4, 1e4, 1e4) the search stopped at τ² = 2.4e-8, without a warning, but Q(τ²) = k − 1 is at 3746.391 (metafor, PM). So a step only counts if it is also at most 1e-6·(min(vᵢ) + τ²).
Results for 1000 random datasets with 1 to 3 variances of 1e-8 to 1e-4 and the others 1 to 1e7 (k = 4 to 13), checked with exact fractions:

- **PM and PMM**, with and without a moderator (EB and DLIT use the same function): τ² was the solution of its equation in all. Before, it was not in about 15%, mostly without a warning.
- **REML and ML:** every result without a warning was a stationary point of the likelihood, or 0. Before, 2 to 6% had
  another value without a warning. Of several maxima the highest is now taken, and all converge (see "REML and ML find the highest maximum" above): for yᵢ = (1000, 1100, 5000, −8000, 12000, 3000), vᵢ = (1e-4, 1e-4, 1e7, 1e7, 1e7, 1e7) REML gave 5048.8 (restricted log-likelihood −48.40
  without the constant), and now, as metafor, 28368413 (−47.07).

**Regression with such weights.** If a study has more than a million times the weight of another, X′WX loses the contribution of the other studies in rounding, and from a ratio of 1e14 a regression was called collinear. The columns of X are then combined so that
the studies with the most weight are apart (`separateHeavy()` in `linalg.js`). Other data are calculated as before. For these studies 1 − h, the residual and log|(X′WX)⁻¹|
are also calculated from the fit without them: as differences they would be rounding errors, and the residual is part of the steps of Fisher scoring near τ² = 0. The typical variance in I² uses the same 1 − h: for the eight studies below, I² (DL) was 0%, and is 94.63% (exact fractions).

The permutation test uses all this both on the page (`perm.js`) and in its worker, which has copies. Until they were there, the observed QM came from the exact calculation and the permuted ones of the worker did not: p = .906 instead of .107 for eight
studies with a variance of 1e-8 next to about 1e4 (DL). In 240 random datasets (1 to 3 variances 1e5 to 1e14 times smaller than the others, or none; four models, 15 estimators, three tests, 25 permutations) QM and the QM of each moderator were
the same on the page and in the worker to 3e-5 relative, and to 3e-14 without such variances. For one dataset the statistics and the number of permutations above the observed QM were checked with R (`run-crosscheck.mjs`).
With two or three such studies and a ratio above about 1e11, QM itself has a relative error of up to 0.001 (checked with 70 digits), and the REML log-likelihood of up to 0.002.

**Effects that are large compared with their SE.** The fit of a meta-regression, its τ² and the permutation test use the effects minus a typical one (`fromTypical()`), which is added to the intercept again. Before, residuals had a rounding error of
1e-16 times the effect: PM and PMM did not reach the stopping step in about 5% of random regressions with effects of 1e8 and an SE of 0.1 to 0.55, and REML and ML in 6 to 8%. Now PM and PMM always do, and REML and ML as often as without the 1e8.

**Changes made after this comparison (2026-12-23):** Peters and Deeks (PB-6, PB-8), WAAP, multivariate, cluster-robust SEs,
influence diagnostics and BLUPs: see their sections. Also:

- **Location-scale model:** scale moderators far from 0, such as a publication year, made the search fail, and the likelihood
  ratio test used a wrong null model. Moderators are now standardised during the search, which starts from several points.
  The t and Knapp-Hartung methods, which were ignored, now work as in metafor.
- **Meta-regression:** Knapp-Hartung without raising s² to 1, and t and F tests with the t method, as in metafor. Residuals include the
  leverage, as in `rstandard()`.
- **Permutation test:** with Knapp-Hartung, the observed F was compared with permuted χ² values. Both now use the same statistic.
  Since 2026-12-25 the p-value is counted as in `permutest()`: the share of all statistics, the observed one included, that are at least the observed one − 1.5e-8 (`comptol`). Before, the
  page and the reports used (1 + number)/(N + 1), which counts the observed order twice, and rounding decided about orders with the same statistic. `run-crosscheck.mjs` ("Permutation test")
  gives the app all orders and compares with `permutest(exact = TRUE)`. Two differences are left: metafor itself changes to all orders when there are no more of them than permutations
  asked for, while the app always draws at random; and metafor draws again if an order gives no statistic (collinear columns), while the app leaves it out, as metafor does with all orders.
  An order that the model fits exactly has no statistic with Knapp-Hartung, in both.
- **Step-function selection model:** standard errors when τ² = 0, and data in very small or large units.
- **Confidence level:** profile likelihood, BLUPs, WAAP and the estimator comparison were always 95%.

**Zero events, fixed 2026-12-23.** PR with 0 or n events, and RD and IRD with no events in either arm, had
vi = 0, floored at 1e-8, so one such study took nearly all the weight. The app now adds 0.5 as metafor does.
YUQ and YUY also add 0.5 instead of excluding the study.

**Prediction interval, fixed 2026-12-23.** With Knapp-Hartung it now uses the Knapp-Hartung SE, as metafor does.

## GLMM

`glmm()` in `js/stats/glmm.js` pools OR, IRR, PLO and IR with a generalized linear mixed model (Stijnen, Hamza & Özdemir 2010): the counts have
their exact distribution, the true effects are normal, θᵢ ~ N(μ, τ²), and μ and τ² are fitted by maximum likelihood.

| Type | Counts, given θᵢ | Stijnen | metafor |
|---|---|---|---|
| OR | a: noncentral hypergeometric, given a + c and the group sizes | eq. 10 | `rma.glmm(measure="OR", model="CM.EL")` |
| IRR | x₁: binomial(x₁ + x₂, expit(θᵢ + log(t₁/t₂))) | eq. 15 | `rma.glmm(measure="IRR", model="CM.EL")` |
| PLO | x: binomial(n, expit(θᵢ)) | eq. 7 | `rma.glmm(measure="PLO")` |
| IR | x: Poisson(t·exp(θᵢ)) | eq. 13 | `rma.glmm(measure="IRLN")` |

metafor's default for OR and IRR is another model (`UM.FS`, a fixed intercept for each study), so its results differ from the app's.

### Choices

- **Raw counts**, without continuity correction. They must be whole numbers.
- **Studies without information** are left out, and do not count in k or the df: OR if there are no events, only events, or an empty group; IRR if
  there are no events in either group. metafor does the same (`drop00`). PLO and IR studies without events are used.
- **τ² = 0** is chosen if the likelihood is highest there. The SE of μ then comes from the information about μ alone, otherwise from the Hessian over μ
  and τ, as in metafor. The SE therefore jumps when τ² goes to 0. Example, from the reference data (IRR, "random, k = 5"): the
  maximum is at τ² = 0.00007 with SE 0.2548; at τ² = 0 the SE would be 0.2345. So a small τ² is not rounded to 0.
- **FE** is the same likelihood with τ² = 0 (metafor `method="EE"`).
- **Q** is the likelihood ratio test against the saturated model, in which each study has its own effect (metafor `QE.LRT`). metafor also gives a Wald
  version, which is unreliable with zero cells.
- **Intervals:** for μ, z, t with k − 1 df, or profile likelihood (over τ²). For τ² always profile likelihood; the intervals for I² and H² follow from it.
  With two maxima the values that are not rejected can be in two pieces; the interval then runs from the lowest to the highest one, so it includes the gap.
  A limit is ±∞ if the likelihood never falls far enough. That can happen if in every study the
  count is at one end of its range, for example all events in one group. It is also ±∞ if it would need τ above 100, where the search ends.
- **I²** = τ²/(τ² + ṽ), with ṽ the typical variance calculated from yᵢ and vᵢ of the studies used, as in metafor. Only here the continuity correction plays a part.
- **Prediction interval:** as in `meta()`: normal with the normal method, otherwise t with k − 1 df, and none for k = 2.
- **No estimate:** fewer than 2 studies with information, or μ infinite because every study is at the same end of its range (no events in one
  group anywhere). If every study is at an end, but not the same one, the likelihood often keeps rising with τ²: `convergence.converged` is then false,
  and the numbers have no meaning.

### Numerical integration

Adaptive Gauss-Hermite with 30 points, centred at the highest point of the integrand and scaled by its curvature. Compared with integration on a dense grid,
the log-likelihood of one study is off by at most 3e-10 if τ ≤ 1 or if the integrand's SD is below 0.3, whatever the counts. For wide integrands
30 points are not enough: one that is one-sided, because a study has few events, is off by 6e-7 at τ = 2, 5e-5 at τ = 3 and 3e-3 at τ = 5. There the app uses Gauss-Legendre with 20
points on each of a number of intervals, short near the highest point and where the likelihood of the study levels off, longer further away: about 160 points in all,
with an error below 1e-10 up to τ = 100. This matters: for x = (0, 3, 20, 7, 0, 25, 11), n = (30, 28, 20, 25, 18, 25, 40), exact
integration and the app give μ = −0.73043, SE 2.42125, τ² = 34.3460; 25 points give −0.73019, 2.41551 and 34.1846.

The first and second derivatives with respect to μ and τ come from the same points, so the SE does not depend on the steps of a numerical
derivative. For a study that is precise compared with τ they are calculated from the moments of θᵢ instead of those of the score: with 1e8 events the latter
lose all their digits. For each τ the log-likelihood is concave in μ, so the best μ is found by Newton's method, as is the highest point of each integrand.
Where a step is not below half of the last one, it takes the middle of the interval that contains the solution (`advance()`): otherwise it can jump to and fro around it, for example for 0 of 300 at a μ 13 above that study's level. Over τ there can be several maxima. The search
goes through a grid, from below the smallest standard error of a study to 100 in steps of 50%, and refines each maximum between two points. Between two points it also looks for
maxima that the signs of the slopes there do not show: if the polynomial in log τ with the same log-likelihood, slope and second derivative at both comes near a slope of 0, it adds a point halfway. It does not stop where the
likelihood is low, because several large studies that agree and small ones that do not give a maximum near τ = 0, a deep valley, and a higher maximum. It stops early only when
no larger τ can matter: the likelihood of a study is at most A/(τ√(2π)), with A the area under it as a function of θ.

The limits of the profile interval for μ are searched outwards from the outermost point (μ̂(τ), τ) that is not rejected. That is enough to find all pieces: for a given τ
the log-likelihood is concave in μ, so each piece of the region in (μ, τ) contains such a point.

For OR the sum over all possible tables is taken in steps of half its SD if that SD is above 60, which is exact to 13 digits for a smooth bell shape. The time then does not
depend on the counts. Measured in Node, the fit and the extra time for the profile interval of μ: about 15 + 10 ms for BCG (OR, k = 13), 40 + 6 ms for the infarctions in `dat.nissen2007` (OR, k = 38), 6 + 5 ms for the IRR of `dat.nielweise2008`, and 50 + 85 ms for 5 studies with 1e8 people per arm (OR).

### Subgroups, leave-one-out and cumulative analysis

Each subset is fitted with its own GLMM (`glmmSubset()`), so with its own τ². k and the df count only the studies used.

- **Q between** = Q total − ΣQ within, all likelihood ratio tests, with df = number of groups with information − 1. It is the likelihood ratio test for the group as a
  moderator in a model with τ² = 0: `rma.glmm(..., mods = ~ group, method = "EE")` gives ΣQ within as `QE.LRT`.
- **One study with information** in a group or cumulative step: its own estimate and SE, from yᵢ and vᵢ (so with the continuity correction, if it has one), τ² = 0 and Q = 0, as with the other methods.
- **No study with information:** no numbers. Such a group has k = 0 and does not count in the df, because its studies are not in Q total either.
- **No estimate** (infinite, or not converged) for a group with 2 or more studies used: no numbers for that group, and no Q between.
- **Speed.** What a study adds to the log-likelihood at a given μ and τ does not depend on the other studies, and the grid has the same values of τ (0.05·1.5ⁿ) for every subset. So for the
  search over τ each study keeps its exact values at equally spaced μ, ¼·√(τ² + SEᵢ²) apart, and `addRough()` interpolates between them: the log-likelihood with a polynomial of degree 5 (relative error below 1e-7), its derivative
  with respect to τ with one of degree 3. Where that derivative is too close to 0 for its sign to be certain, the grid point is calculated exactly. Every maximum and every limit is then found by Newton's method with exact integrals. With
  many studies the likelihood falls steeply on both sides of its maximum over τ; for a limit the search then goes halfway between two points of the grid, until they are within 2 units of log-likelihood. Rows
  have no intervals for τ², I² and H², so `glmmSubset()` gives NaN for these. Compared with a full search for each subset on 2,160 random datasets (43,503 subsets) and the 66 of
  `crosscheck_glmm.json`: estimates and SEs within 4e-8 SE, limits within 5e-6 SE (up to 5e-4 SE with counts of 1e7 to 1e9, where the old limits were exact to about 1e-9·|μ| only), and no maximum missed; 28 low ones found that the full search had passed over. One subset differed by more (2e-5 SE):
  there the full search had stopped at a point of its grid, because μ was not exact enough for the sign of the slope, and R gives the new value. `js/tests/harness/run-glmm-work.mjs` checks the rows, and counts the integrals so that a slowdown is noticed.
- **Leave-one-out** needs 3 studies used. Leaving out a study without information gives the full result, and a cumulative step that adds one repeats the previous result.

Everything else in a run that needs an estimator of τ² uses inverse variance with ML, on all studies, also those that the GLMM leaves out: influence diagnostics,
the location-scale model, TES. (Baujat and GOSH plots are fixed-effect and need none.) `metaRegression()` with method "GLMM" is a GLMM (below). `meta()` and the permutation test
give an error for method "GLMM"; for other unknown names `meta()` falls back to DL, which the analyses that go with Mantel-Haenszel and Peto rely on.

### Meta-regression

`metaRegression(…, "GLMM", ciMethod, { type })` in `js/stats/regression.js` fits the models above with a mean for each study, θᵢ ~ N(xᵢ′β, τ²) (Stijnen et al. 2010
extends them to covariates); the fit is `glmmRegression()` in `js/stats/glmm-regression.js`. It is `rma.glmm(mods = )` in metafor, with `model="CM.EL"` for OR and IRR.

- **Studies.** First those without information and then those without a value for a moderator are left out (`kLeftOut`, `kMissing`), and only then is the design matrix made,
  so levels, reference level, knots and centre come from the studies used. At least p + 1 studies.
- **Maximisation.** The columns of X are replaced by uncorrelated ones (β = back·γ), so the units of a moderator do not matter. For a given τ the log-likelihood is concave in γ
  (damped Newton); over τ there can be several maxima, searched as for pooling. If every count is at an end of its range, the highest value found is compared with the limit for
  τ → ∞, the maximum over c of Σ log Φ(±xᵢ′c): if the limit is higher, there is no maximum ("no convergence").
- **SE** from the second derivatives over β and τ; if τ² = 0, over β alone.
- **Separation** (an infinite coefficient) is decided from the data before the fit: a direction d ≠ 0 with xᵢ′d = 0 for each study with a finite estimate of its own, ≥ 0 if its count
  is the highest possible and ≤ 0 if it is the lowest. It is found by non-negative least squares, which proves the answer either way (Farkas). The infinite columns are named.
  Rounding errors can hide a direction if the studies with a finite estimate only just determine the columns, for example a spline of which they have one end only. The fit then fails, and
  the directions that leave these studies unchanged are worked out from X itself (`provenSeparation()`). The answer changes only if the direction found meets the conditions. In random
  datasets of this kind, every changed answer was the same as in exact fractions.
- **Tests:** Wald for each coefficient, overall and per term (z and χ², or t and F with k − p df; profile likelihood gives normal intervals for the coefficients; no Knapp-Hartung).
  LRT per term against a GLMM on the same studies without those columns. No overall LRT.
- **QE:** likelihood ratio test of the model with τ² = 0 against the saturated model, k − p df (metafor `QE.LRT`).
- **I²** = τ²/(τ² + ṽ), ṽ the typical variance for the same X from vᵢ (as metafor's `vt`). **R²** = max(0, (τ²₀ − τ²)/τ²₀), τ²₀ from a GLMM without moderators on the same
  studies; none if τ²₀ = 0 or that model has no estimate. metafor gives no R².
- **LL** with all constants (for OR and IRR conditional on the totals), AIC and BIC with p + 1 parameters and k. Not comparable with those of an inverse-variance regression: the data differ.

#### Comparison with R

`scripts/crosscheck_glmm_reg.R` (about 85 s; shares `scripts/glmm_reference.R` with the pooling script) writes `js/tests/crosscheck_glmm_reg.json`: 33 regressions with an estimate,
7 datasets with an infinite coefficient (found there by linear programming) and 2 without a maximum. Each regression is fitted by metafor and by an independent maximisation of the
same likelihood in R (`ml`: several starts, a trapezoidal rule for the integrals, a numerical Hessian as check). `js/tests/harness/crosscheck-glmm-reg.mjs` (part of
`run-crosscheck.mjs`) compares `glmmRegression()` and `metaRegression()` with them. Where the file says `use: "metafor"` (27 regressions), the app is compared with both.

Tolerances against `ml`: β 1e-5 SE; SE 2e-5 relative; τ² 1e-5 relative (absolute 1e-6 below 0.1); I² 1e-4 (percentage points); QE 1e-8 relative; QM 1e-4 relative; LRT and LL 1e-5 absolute.
Against metafor: β 1e-3 SE; SE and τ² 1e-3 relative (τ² absolute 1e-4 below 0.1). Largest differences:

| | β, in SE | SE, relative | τ², relative (absolute if below 0.1) | QM, relative |
|---|---|---|---|---|
| against `ml` | 2e-10 | 1e-10 | 6e-10 | 4e-10 |
| against metafor | 1e-6 | 1e-4 | 8e-6 | 3e-4 |

Where metafor stops short (5.2.1, with lme4 2.1.0):

- **OR, the fit stops or does not finish** in 4 of the 10 OR regressions: "did not achieve convergence" (3), no result after 60 s (1).
- **A lower maximum or other SE** in 2 regressions: "nearly separated, category" (OR; β, SE and τ² differ, log-likelihood 0.017 lower) and "large tau2, zeros and all" (PLO; SE and τ²).
- **QE** is compared with `ml` only where metafor stopped, or gives 0 or nothing because its saturated `glm()` diverges with the tight tolerance used in the script.
- Its log-likelihood is wrong for IRR, PLO and IR (as above), so LL, AIC and BIC are compared with `ml` only.
- For separated data it stops with an error or returns where its search ended.

`node scripts/glmm_robustness.mjs 500 <seed> regression` (not part of the test suite) fits random datasets with moderators: it looks for a higher likelihood on a grid of τ and from
other starts, and checks each infinite coefficient against linear programming in whole numbers. With seeds 1 to 8 (4000 datasets) no check failed: 2574 fits were compared with the grid
(its highest log-likelihood was at most 4e-9 above the app's), and 831 datasets had an infinite coefficient.

### Comparison with R

`scripts/crosscheck_glmm.R` writes `js/tests/crosscheck_glmm.json`: 62 datasets and 27 subsets of them (subgroups, or one study left out), each fitted by metafor and by an independent maximisation of the same
likelihood in R (`ml`). `js/tests/harness/crosscheck-glmm.mjs` (part of `run-crosscheck.mjs`) compares the app with both, and the 27 subsets also with the rows of `subgroupAnalysis()`, `leaveOneOut()` and `cumulativeMeta()`. Largest differences:

| | OR | IRR | PLO | IR | tolerance |
|---|---|---|---|---|---|
| μ, against `ml` | 4e-10 | 3e-8 | 1e-6 | 1e-7 | 2e-6 |
| SE, relative, against `ml` | 9e-9 | 2e-5 | 3e-6 | 2e-7 | 2e-5 |
| τ², relative (absolute if below 0.1), against `ml` | 2e-9 | 5e-7 | 5e-6 | 3e-7 | 1e-5 (1e-6) |
| Q, relative | 5e-12 | 4e-13 | 2e-13 | 2e-13 | 1e-8 |
| μ, against metafor | 2e-6 | 3e-8 | 1e-6 | 4e-8 | 1e-4 |
| SE, relative, against metafor | 4e-4 | 2e-5 | 3e-6 | 8e-7 | 1e-3 |
| Profile limits of μ | 4e-7 | 2e-4 | 6e-5 | 5e-6 | 5e-4 |
| Profile limits of τ², relative | 1e-4 | 2e-4 | 6e-4 | 5e-5 | 1e-3 |

The larger differences in the profile limits are lme4's: it has at most 25 quadrature points. Where τ² is about 30 or more, the limits are also compared
with exact integration, and agree to 7 digits.

`node scripts/glmm_robustness.mjs` (not part of the test suite, about 15 minutes) fits 1000 random datasets: two thirds with rare events, one third with 1 to 8 large studies that agree
and small ones. It looks for a higher likelihood on a grid, and for values outside the profile interval of μ that should be inside, with the likelihood calculated in
another way. With seed 1: 951 have an estimate and SE, 20 an infinite estimate, 14 fewer than 2 studies with information, and 15
(OR and IRR) are reported as not converged, because τ grows without end. In all 951 the grid agreed with the app: its highest log-likelihood was never higher by more than 1e-7, and
at the limits of μ the log-likelihood was within 2e-6 of the value it must have. In 10 the interval has a gap. Seeds 2 and 3 gave no errors either.
In 18 datasets the profile interval is more than 6 times as wide as the Wald interval: when large studies dominate and τ² = 0, the SE says
nothing about the uncertainty in τ².

### Where metafor's results differ (5.2.1, with lme4 2.1.0)

- **OR, the fit stops** with an error, usually "did not achieve convergence", in 5 of the 18 OR datasets, all with τ² = 0.
- **OR, wrong standard errors.** metafor takes a numerical Hessian in very small steps (it halves them 15 times), so small that the error of the integrals counts.
  Example: 0.00012 instead of 0.352 ("double zeros left out"), and 0.152 instead of 0.146 ("random, k = 20"). With
  `control = list(hessianCtrl = list(r = 4), intCtrl = list(rel.tol = 1e-9))` metafor gives the app's SEs. Jackson et al. 2018 (section 6.4) also report unreliable SEs with this model, most of them far too small.
- **τ² = 0:** metafor stops slightly above it (up to about 1e-4).
- **Two maxima.** With one very precise study the likelihood can have one at τ² = 0 and another above it. For PLO with
  x = (6000, 17, 15, 12, 13, 23), n = (20000, 34, 27, 40, 61, 70) metafor gives μ = −0.652, τ² = 0.127; the log-likelihood is 0.59 higher at τ² = 0, μ = −0.845, which the app gives.
- **Log-likelihood and AIC** of `rma.glmm()` are wrong for IRR, PLO and IR with these versions: −29.58 for the control groups of `dat.nielweise2007`; `glmer()` itself and
  direct integration give −48.23. The estimates are right.
- **k = 2:** metafor gives a prediction interval, the app does not.

### Published results

The GLMM results in Tables II, III, VII and VIII of Stijnen et al. 2010 and those of model 7 in Table 4 of Jackson et al. 2018 are part of
`js/tests/published.js`; differences are in `docs/published-results.md`. For Jackson's outcome 4 (otitis media) the paper has −0.793 with τ² = 0.001, the app
−0.798 with τ² = 0. The log-likelihood is −4.33273 at the app's values and −4.33584 at the printed ones (calculated in R with metafor's own
likelihood). The authors had loosened the optimizer's tolerance to 1e-4 to make it converge (section 5.2); with those settings metafor now stops
at −0.801.
Stijnen's P-values for heterogeneity are not compared. For the hypergeometric model (0.06) a likelihood ratio test of τ² = 0 against χ²(1) fits (0.063), but for the
binomial approximation in the same table (0.11) it does not (0.094), so it is not clear which test they are.

---

## SMDs of a study with more than two arms

For network meta-analysis from arm data (`scripts/crosscheck_network.R`, function `smd_study()`, and its result `js/tests/crosscheck_network.json`). The contrasts of arms 2, 3, … with arm 1 of the same study share arm 1, so they are correlated:

- One SD for the study, pooled over all its *m* arms: s² = Σ(nᵢ − 1)sᵢ² / (N − m), N = Σnᵢ.
- gᵢ = J(N − m)·(x̄ᵢ − x̄₁)/s, with the exact J (gamma functions).
- var(gᵢ) = 1/nᵢ + 1/n₁ + gᵢ²/(2N); cov(gᵢ, gⱼ) = 1/n₁ + gᵢgⱼ/(2N).

**Source.** Gleser & Olkin (2009). The chapter is not in `docs/references/`; metafor's page [analyses:gleser2009](https://www.metafor-project.org/doku.php/analyses:gleser2009) recalculates its example, with N = all participants of the study and d without J.

**What it is checked against** (by the script, which stops at a difference; 2026-12-30, metafor 5.2.1, netmeta 3.9-0):

- without J, the printed values of that example, study 1: variances 0.11261102 and 0.09793508, covariance 0.06017432;
- two arms: `escalc(measure = "SMD")`;
- without J, the effects and SEs of all pairs of arms that netmeta's `pairwise(sm = "SMD")` gives, for every study of the file.

**Known difference from netmeta:** netmeta pools the SD over all arms and uses the same variances, but its `pairwise()` leaves out J (Cohen's d), so its effects are a little larger in small studies. With J a study with two arms has the same effect as in Standard mode.

---

## Network meta-analysis

`js/stats/network.js` estimates every treatment against every other, with random effects and one τ² for all comparisons. The data are study arms (OR, RR, RD, MD, SMD, IRR) or reported effects, one row per comparison (HR, OR, RR, RD, IRR, MD, SMD).

**References.** `Rscript scripts/crosscheck_network.R` writes `js/tests/crosscheck_network.json`: netmeta, `rma.mv()`, `rma.uni()` on the data transformed to independent effects, `confint()`, clubSandwich, and own calculations in R (a maximisation of the likelihood, and the roots of Q). It holds 73 networks from arm data (published, special and random), 29 networks of reported effects (part `contrasts`) and 9 small networks for special cases of the funnel plot and its test (`funnelCases`). The script stops if its own methods disagree, or if one of the numbers that it checks of Rücker & Schwarzer (2015) and Balduzzi et al. (2023) is not reproduced. The field `about` of the file says what each value is. `js/tests/harness/run-network.mjs` compares the app with it. Numbers that the two papers print are also checked in `js/tests/published.js` ([published-results.md](published-results.md)), those of Senn 2013 from arm data and from the reported effects.

**Tolerances** of `run-network.mjs`, for arm data and reported effects: estimates, SEs, CI and prediction limits and the direct and indirect evidence 1e-6 (in SEs), τ² 1e-5 relative, Q 1e-9, I² 1e-4 (in %), p-values of Q 1e-9, of comparisons and splits and P-scores 1e-7; limits of the intervals of τ² and I² 1e-6 relative; points of the funnel plot 1e-6 (in SEs) and its test 1e-6. **Measured:** against R, no difference of the app is more than one seventh of its tolerance (the largest: a p-value of a comparison of arm data, 1.3e-8). The R methods differ among themselves by at most 7e-6 in τ² and 7e-10 elsewhere.

### Reported effects

A row has the study, treatment 1, treatment 2, the effect of treatment 1 against treatment 2, and its 95% CI, its SE or both. Ratios and their CIs are typed as ratios and analyzed as logarithms; the SE is that of the logarithm. Without an SE it comes from the CI, SE = (high − low) / (2 × 1.959964) (the logarithms of the limits for ratios; metafor's `conv.wald()`). With both, the SE is used. A study cannot have two rows for the same pair of treatments, in either direction: there is then no network, only a message.

A study is left out, and named with the reason, by the first of these rules that applies:

1. A row cannot be read: a name or the effect is missing, a treatment is compared with itself, a value is not a number, a ratio, limit of a ratio or SE is not above 0, only one limit of the CI is typed, there is neither CI nor SE, or the lower limit is not below the upper one.
2. An effect is outside its CI.
3. A row has both, and the SE from the CI differs from the typed one by more than 10% of the typed one.
4. A pair of its treatments has no row: a study with m treatments needs all m(m − 1)/2.
5. Three treatments or more: its SEs contradict each other (below).
6. Its numbers are too large or too small to calculate with.

**Three treatments or more.** Nothing is assumed about correlations: the SEs of all pairs give them. The effects of a study need not fit together, for example because they were rounded. The app uses the effects that fit together and are closest to the reported ones: one value per treatment, the mean of its differences from the others, which is the least-squares solution of aᵢ − aⱼ = yᵢⱼ. The **misfit** of a study is the largest |yᵢⱼ − (aᵢ − aⱼ)| / SEᵢⱼ; above 0.15 the study is used, with a message that asks to check it. Rounding to two decimals explains a misfit of up to about 0.12 SE (99.9% of simulated studies), rounding to one decimal up to about 1.6.

The only covariance matrix that gives every pair its own SE is, with S = SE², Cov(p − q, r − s) = (S_ps + S_qr − S_pr − S_qs) / 2. It need not be positive definite, and near that limit a study would get an absurd weight. The study is used if

- **A:** the arm variances v, the least-squares solution of vᵢ + vⱼ = Sᵢⱼ, are all above 1e-10 of the largest S, and the smallest eigenvalue of V₀⁻¹V is at least 0.25 (V: the matrix above, V₀: the one that follows from v; with consistent SEs it is 1, however unequal they are, up to about 100,000 times); or else
- **B:** the smallest eigenvalue of −½JSJ, with J = I − 11′/m, other than that of the vector 1 is at least 0.05 of their mean.

Rule B keeps studies whose rounded SEs give an arm variance of 0 or below, which with one decimal are 19% of the studies with three treatments and 47% of those with four in simulations. With two decimals, rules A and B still leave out up to 4% (three treatments) and 7% (four) of the studies with very unequal arms. A value that is exactly at one of the limits (10%, 0.15, 0.25, 0.05) counts as within it. The 10% rule is strict for coarse numbers: with the SE and both limits typed with one decimal it leaves out about half of such studies (with two decimals none); clearing one of the two helps.

### Confidence intervals of τ² and I²

Q-profile intervals (Viechtbauer, 2007) at the level of CI width: the values of τ² at which Q(τ²), with the weights 1/(v + τ²) on the independent effects, lies between the two quantiles of χ² with the df of Q. I² at each limit is τ² / (τ² + typical variance), with typical variance = df / trace(P) at τ² = 0. The interval does not depend on the estimator of τ², so the DL, ML or REML estimate can lie outside it. If Q(0) is below the lower quantile, no τ² ≥ 0 fits and both limits are 0 (metafor: the same, with a remark that the interval is empty). There is no interval with df = 0 or if τ² did not converge. The reference is `confint()` of metafor with `tol` of 1e-14 of the typical variance: its defaults are absolute (tolerance about 1.2e-4, upper bound 100) and are too coarse or too narrow for some units.

### Comparison-adjusted funnel plot and its test

One point per pair of treatments of every study (Chaimani et al., 2013): x = effect in the study − direct estimate of that comparison (all studies that compare the two, weights 1/(SE² + τ²)), y = SE of the pair without τ². With reported effects the effect is that of the fitted values, not the typed one. Shown are the comparisons with the reference (the other treatment minus the reference) or all of them (the treatment that comes later in the table minus the earlier one). netmeta's `funnel()` takes the opposite direction, the treatment that comes first in `order` minus the other.

The test is Egger's regression of the points without weights, x/SE = intercept + slope · (1/SE), with the study as a cluster: CR2 SE and Satterthwaite df for the intercept, two-sided p from t. It is the line x = slope + intercept · SE in the plot. As a regression of x on SE with the weights 1/SE² it would be the same fit, but CR2 would give another SE for a study with several points: Standard mode's cluster-robust Egger test uses that weighted form (1% apart for `dat.assink2016`).

There is no test, and the reason is shown, if one of these applies (in this order):

| Reason | Condition | What R gives |
|---|---|---|
| `few_studies` | fewer than 3 studies with a point | a p-value with 3 points or more |
| `all_zero` | every x is 0 up to rounding | |
| `one_difference` | only one comparison has more than one study, and it has two: the points are d·w₂/(w₁ + w₂) and −d·w₁/(w₁ + w₂), all others 0, so \|t\|, df and p are the same for every difference d | a p-value |
| `equal_se` | all SEs are equal: intercept and slope cannot be told apart | `lm()` drops the slope; clubSandwich gives intercept 0 with p = 1 |
| `undetermined` | without one of the studies the intercept could not be estimated, as with equal SEs in all others | clubSandwich gives a number without a warning |
| `uninformative` | \|t\|, df and p would be the same for any other effects in the same studies, with the same SEs and τ² (the general form of `one_difference`), for example if the SEs are equal within every comparison with more than one study. The app tries three fixed sets of random effects; \|t\| must differ by more than 1e-6 (relative if above 1) | a p-value |
| `no_variance` | all points are on a line: no residuals | a warning, p near 0 |
| `extreme` | the numbers are too extreme to calculate with | |

**netmeta's p-value** (`metabias()`) is another one: the same regression with every point as a study of its own, and t with points − 2 df. The points of a study with several treatments depend on each other, so in simulations without small-study effects, with 20 studies of which half had three or four arms, netmeta's test rejected at the 5% level in 7 to 8% and 12 to 13% of the networks, and the app's in 3 to 6% (also with 10 and 40 studies, and with only the comparisons with the reference). In single very small networks the app's test can reject too often as well (28% in the worst case found, with 4 studies); the notes for fewer than 10 studies and fewer than 4 df cover that.

### Known differences

**From netmeta** (version 3.9-0), arm data and reported effects:

- **τ² estimator.** netmeta uses DL unless told otherwise; the app uses REML by default. To compare, choose DL in the app or `method.tau = "REML"` in netmeta.
- **I².** The app calculates τ²/(τ² + typical variance within studies) with the τ² of the chosen estimator, as elsewhere in the app. netmeta prints (Q − df)/Q with every estimator. The two agree with DL.
- **Two maxima, REML and ML.** Where the likelihood has more than one maximum, the app takes the highest. `rma.mv()`, which netmeta uses, and `rma.uni()` can stop at a lower one; the reference is then the own maximisation (fields `tau2From` and `maxima`).
- **SMD.** netmeta's `pairwise()` leaves out the correction J for small samples (see [SMDs of a study with more than two arms](#smds-of-a-study-with-more-than-two-arms)).
- **Zero cells.** For RR and RD, netmeta's `pairwise()` adds 0.5 in another way than the app, which adds it to the events and non-events of all arms of the study. For OR the two agree.
- **Rate ratio, study without events.** netmeta keeps it, with 0.5 added; the app leaves it out, as it does for OR and RR.
- **No test of direct against indirect evidence without evidence from another design.** For example, a loop that only studies with the same three arms make. netsplit() gives an indirect estimate and a test in some of these cases; the app gives the reason instead (Dias et al., 2010, §2; Higgins et al., 2012, §2.5).
- **Nearly all evidence direct.** By default netsplit() gives no indirect estimate if the indirect evidence has less than 0.05% of the weight. The app gives one wherever another design says something about the comparison. The reference is netsplit() with `tol.direct = 0`.
- **How the indirect estimate is calculated.** The app takes it from the independent evidence, not as a difference 1/V_net − 1/V_dir, which loses digits when nearly all evidence is direct. The value is that of netsplit()'s back-calculation.

**From netmeta**, reported effects of studies with three treatments or more:

- netmeta without its argument `correlated` takes an arm variance from each study. It refuses effects that do not fit together by more than 0.001 (`tol.multiarm`) and a negative arm variance: 17 of 80 small random networks typed with one decimal. Told to accept every misfit it has the same SEs, but weights the pairs of such a study, so its estimates differ by up to 0.018 SE (two decimals) and 0.23 SE (one). The reference is `netmeta(correlated = )`, which takes the full covariance matrix, and `rma.mv()`.
- With `correlated` and REML or ML, netmeta estimates τ² from the typed effects against one arm of each study only, so the value depends on that arm if the effects do not fit together (0.193 or 0.180 instead of 0.180 in one network).
- `decomp.design()` gives a wrong τ² within designs if a covariance of a study is exactly 0.

netmeta and metadat have no network of hazard ratios: those of the reference are random ones.

**From Standard mode:** the z of a 95% CI is 1.959964 in full precision in Network mode, and 1.96 in the effect type Hazard Ratio of Standard mode, so the SE from the same CI differs by 0.002%.

**The same as netmeta, but not as Standard mode:**

- The prediction interval uses the t-distribution with the df of Q, also with normal confidence intervals (netmeta's `method.predict = "V"`). Standard mode uses z with normal intervals and k − 1 df otherwise.
- With t intervals, the tests of direct against indirect evidence and the P-scores use t too. So do the rank probabilities, unlike those of netmeta (see [Rank probabilities](#rank-probabilities)).
- With df = 0, τ² is 0, there is no I² and no prediction interval, and t intervals are normal ones.
- With the OR and RR, a study without events in any arm is left out (OR: also with events in everybody).

**Limit of the app:** no effect has a variance below 1e-8, as in Standard mode: if the difference of two arms has less, the variances of that study are raised, and a message names the study.

**Not in the app:** arm data and reported effects in one network, and medians; common-effect, Mantel-Haenszel and GLMM models; network meta-regression and components; net heat plot (the table of [Q without each design](#q-of-each-design-and-without-it) is in its place); evidence-flow contributions and netmeta's `netimpact()` (see [Contributions of studies](#contributions-of-studies)).

### Where the results of a network come from

Contributions of studies, Q of each design and without it, leave-one-out and rank probabilities have a reference file of their own. `Rscript scripts/crosscheck_network_studies.R` (about 3 min, starts up to 10 R processes; run `crosscheck_network.R` first if its networks change) writes `js/tests/crosscheck_network_studies.json`: metafor, netmeta and mvtnorm for 42 networks, 31 from arm data and 9 of reported effects taken from `crosscheck_network.json`, and 2 typed by hand. The script stops if its own two ways disagree. The field `about` of the file says what each value is. `node js/tests/harness/run-network-studies.mjs [1|2|3]` compares the app with it (1), and checks random and special networks against exact numbers and under changes of order, names and units (2 and 3). The printed numbers of Riley et al. (2018) and Krahn et al. (2013) are checked in `js/tests/published.js`.

### Contributions of studies

The contribution of a study to the estimate of a comparison c is its share of the variance of that estimate (Riley et al., 2018, eqs. 11 and 12). With g = Var(θ̂)c,

share of study s = Σᵢ wᵢ(xᵢ′g)² / Var(c′θ̂),  wᵢ = 1/(vᵢ + τ²),

where i runs over the independent effects of the study (a study with several arms is first transformed, see above). The shares are never negative, add up to 1, and with two treatments are the ordinary weights wᵢ/Σw. They depend on τ² and so on its estimator. A share below 1e-15 is shown as 0 (a rounding error). If the shares do not add up to 1 within 1e-6 (SDs over some 16 decades), there is a message instead of numbers.

**Reference:** not the app's formula. The information of study s is multiplied by 1 ± ε with τ² fixed, and `rma.mv()` is fitted again: the contribution is −d log Var / dε. The matrices of eqs. 11 and 12, typed in R, give the same (the largest difference: 5.1e-11). **Tolerance:** 1e-6 as a fraction against R; the printed weights of Riley et al. (Table 4) are given to 0.01 points, so they must round to them (0.005 points). 192 of the 196 printed weights do. The other four (studies 2 and 21) differ by 0.005 to 0.007 points, also when calculated from eqs. 11 and 12 in R; the reason was not found ([published-results.md](published-results.md)).

**Other definitions give other numbers:**

- **CINeMA and netmeta's `netcontrib()`** follow the flow of evidence: they give the contribution of each direct comparison to each network estimate, from the paths of evidence between the two treatments. With `study = TRUE` (shortest paths) netmeta splits that among the studies of the comparison by their inverse variances. The flow can be split into paths in more than one way: with the treatments of Linde 2015 renamed at random, the shortest-path contributions moved by up to 1.2 points (netmeta 3.9-0, 10 renamings).
- **netmeta's `netimpact()`** gives, for each study, 1 − Var(all studies) / Var(without the study): the loss of precision if it is left out, with the τ of all studies. Those values do not add up to 1.

### Q of each design, and without it

For each design (set of treatments of a study) the app gives Q within it, and the Q between designs of the network without its studies, both with τ² = 0 as in the tests for the whole network (Krahn et al., 2013). If the other designs fall into parts, Q and df are the sums over the parts. The last three columns are "—" if df does not change without the design, because it then says nothing about inconsistency (the Q does not change either), or if there is no other design. If no inconsistency is left to test without it, df is 0 and Q and p are "—".

**Reference:** netmeta's `decomp.design()` (`Q.het.design` and `Q.inc.detach`), and `rma.mv()` and `lm()` on the data of the other designs. **Known difference:** `Q.inc.detach` leaves out every design without which the network splits or loses a treatment, also if df changes; the app shows a value there (reference from `rma.mv()`). **Tolerance:** Q 1e-9 (relative above 1), p 1e-9. Table 3 of Krahn et al. (Senn 2013) is compared with the app's results from the arm data of `dat.senn2013`, which give the printed numbers; the reported effects, whose SEs are rounded to 4 decimals, give Q = 96.99 instead of 96.98.

### Leave-one-out

For each study the analysis is repeated without it, with the same estimator of τ² and the same settings. Shown are τ², I², the p-value of the design-by-treatment test and, of all comparisons that are left, the one with the largest |estimate without − estimate with all studies| / SE with all studies (ratios on the log scale), with both estimates. Changes that differ by less than 1e-7 SE (relative above 1 SE) are equal, and the first comparison in the order of the data is shown; a change below 1e-7 SE is "No estimate changes". A lost treatment is named; if the network falls apart, τ² does not converge or the numbers are too extreme, the row has a reason instead.

The repeated analyses give all estimates from one regression and the SE only of the comparison that is shown; τ², I² and Q are those of a full analysis to the last digit. With weights that differ by more than about a million it is slower (a few seconds with 22 treatments and 93 studies, half a minute with 60 treatments and 78 studies).

**Reference:** `rma.mv()` or `rma.uni()` for every study (an own maximisation of the likelihood where these stop at a lower maximum or do not converge), `lm()` for the estimates, and netmeta for three studies of each network (132 analyses). **Tolerances** against R: τ² 1e-5 relative, I² 3e-4 points, change, estimates and SE 1e-6 (in SEs of all studies), Q and p of the test with random effects 1e-9. The app's own full analysis of the same studies agrees within 1e-9, or 5e-8 if two variances plus τ² differ by more than a million times. **Known difference:** in "random MD 3" (very unequal variances) the Q with random effects that R gives without study 11 is 1.1e-8 too small, relative; there the limit is 2e-8, and against exact integer arithmetic the app is within 1e-9.

### Rank probabilities

The probability of each rank of each treatment (Salanti et al., 2011), from 100,000 draws of all effects together from N(θ̂, Var(θ̂)), or with t intervals from the multivariate t-distribution with the df of Q, with the same centre and scale matrix (mulberry32, fixed seed, so a repeated run gives the same numbers). A value can be about 0.3 points from the exact one (two SEs of a probability of 50%). The mean rank r of a treatment gives its P-score, (n − r)/(n − 1), which is SUCRA (Rücker & Schwarzer, 2015), so SUCRA is not simulated. If one SE is so much larger than another that rounding hides the difference between two treatments, there are no probabilities.

**Reference:** exact probabilities from mvtnorm, as the sum over all orders of the treatments, for 29 networks of up to 5 treatments (normal and t); for Senn 2013 and Linde 2015, netmeta's `rankogram()` and `rmvt()` with 400,000 draws each. **Known difference:** netmeta's `rankogram()` always draws from the normal distribution; with t intervals the app uses t, so its probabilities differ. SUCRA from the probabilities in Table 1 of Salanti et al. is the printed one, and the mean rank gives the P-score. **Tolerance:** 5 SEs of the simulation (those of the app and of R, and at least one draw).

---

## Means and SDs from medians, SEs and CIs

`js/core/convert.js` calculates the mean and SD of a group that a study does not report, for the 12 effect types that need them (MD, SMD, SMDH, ROM, CVR, VR, MD_paired, SMD_paired, SMCC, SMD1, MN, MNLN).

- **SE and CI:** SD = SE·√n; SD = √n·(upper − lower) / (2·t(n − 1)); mean = middle of the CI. Exact (Cochrane Handbook, section 6.5.2.2). CI level 90, 95 or 99%, blank = 95; n of 2 or more.
- **Median, quartiles, range:** metafor's `conv.fivenum()` with its default `method = "luo/wan/shi"`: mean from Luo et al. (2018), eqs. 7, 11, 15; SD from Wan et al. (2014), eqs. 9, 16, and Shi et al. (2020a), eq. 10; log-normal data from Shi et al. (2020b), back-transformed as `transf = TRUE`; skewness test from Shi et al. (2023). n of 5 or more.
- **Width of the IQR** (q3 − q1) without q1 and q3: SD = width / η(n) (Wan et al., eq. 16), and with minimum and maximum the formula for all five values (Shi et al. 2020a, eq. 10); both use only the widths. Mean: with minimum, median and maximum that of Luo et al., eq. 7 (the range), with its skewness test; otherwise the median, which is what eq. 11 gives if q1 and q3 are equally far from the median, so symmetry is assumed, and there is no test. Without a median there is no mean. A typed mean, or one from a CI, comes first. n of 5 or more. Normal data only.

### What it is checked against

`Rscript scripts/crosscheck_convert.R` writes `js/tests/crosscheck_convert.json`. Every number in it comes from R (`conv.fivenum()`, `t.test()`, `escalc()`, `rma()`), never from a copy of an app formula.

| Part of the file | Content | Compared by |
|---|---|---|
| `groups` | random and hand-picked groups of quantiles: `conv.fivenum()` for `dist = "norm"` and `"lnorm"`, with `test = TRUE` and `FALSE`; test value, critical value, decision | `run-convert.mjs`, `run-ui-convert.mjs` (window) |
| `raw` | SE and CIs at 90, 95 and 99% from `t.test()` on raw data, whose `mean()` and `sd()` must come back | `run-convert.mjs`, `run-ui-convert.mjs` |
| `studies` | yi and vi of `escalc()` on the converted means and SDs, for each of the 12 effect types | `run-ui-convert.mjs` |
| `pooled` | `rma()` on all studies and on those without an estimated mean or SD | `run-ui-convert.mjs` |
| `widths` | as `groups`, for groups with only the width of the IQR (`dist = "norm"`) | `run-convert.mjs`, `run-ui-convert.mjs` (window) |
| `width_studies`, `width_pooled` | as `studies` and `pooled`, with such groups | `run-ui-convert.mjs` |
| `width_example` | one such study, median 12, IQR 5, n 40, and `rma()` with it | `run-ui-convert.mjs`, fixture `convert` |

`conv.fivenum()` has no input for a width. The reference SD is that of `conv.fivenum()` with a q1 and q3 that are the width apart (around the median, or moved to lie between minimum and maximum; the script stops if the SD depends on where they are). Without minimum and maximum the mean is from the same call. With them, mean and skewness test are those of `conv.fivenum(min, median, max)`.

**Tolerance:** 1e-6, relative to the value of R. A mean is compared relative to the SD if that is larger, and a test value relative to the critical value (both can be near 0). The app's normal and t quantiles agree with R's far more closely than that.

For SMD1, `escalc()` has no measure with the app's variance, so the file holds SMN and the variance without an effect (see "One-sample SMD").

### Where the app differs from metafor

- **Log-normal SD of quantiles very close together** (such as 1,000,000 ± 3): `conv.fivenum()` subtracts two nearly equal numbers and is off by 8e-5 to 5e-4 of the value. These three SDs are compared with values calculated with 60 digits (`EXACT` in `run-convert.mjs`).
- **q1 = q3** (with minimum and maximum): the test is 0/0 and there is no decision. The app keeps the estimate, as metafor does, and warns that skewness could not be tested.
- **SD of 0** (q1 = q3, or minimum = maximum): metafor returns 0, the app gives no result and says why.

Deliberately stricter than, or outside, `conv.fivenum()`:

- A width of the IQR (see above) is refused if it is below 0 or above maximum − minimum, beside only one of q1 and q3, and beside both if it is not q3 − q1 (apart from the rounding of the computer). If it is, it is not used: the results are those of q1 and q3, also with log-normal data. A width of 0 without minimum and maximum gives no SD. Without q1 and q3, log-normal data are refused with a width if anything would have to be estimated, as their logarithms need q1 and q3 themselves.
- What is typed is checked even where no result needs it: an incomplete pair (only one of minimum and maximum, of q1 and q3, or of the CI limits), a mean outside its CI or outside minimum to maximum, the middle of a CI outside that range, an SE of 0 or less. The study is then left out, also if its mean and SD are both typed.
- If the test is significant, nothing is estimated from the quantiles, also not an SD beside a reported mean, unless the user asks for it. The exception is the post-test SD of SMD_paired, which changes no result (`needsSD: false`): it is estimated all the same, unless the post-test mean is estimated from the quantiles too. Nor is it a problem if that SD cannot be estimated (only a median, n below 5, a spread of 0, log-normal data with values of 0 or below): it is then left empty, and `validate()` of SMD_paired accepts an empty `sd_post` (`optional` in `profiles.js`). A typed `sd_post` of 0 or below, or a text, is still refused, although it changes no result. With the mean estimated from the quantiles, each of these is a problem, as for any other group.
- A typed mean more than 10% of the CI's width from its middle gives a warning.
- For VR, which uses no mean, no mean is estimated. For SMD_paired, an estimate of the post-test SD, which changes no result, does not count as an estimated value in the notes and in the result without the estimated studies.

### Variances

The variances of the effects are the usual ones, as with metafor: they do not count the uncertainty of an estimated mean or SD. The app says so, and gives the pooled result without the studies with estimated values. No bootstrap or corrected variances.

How far they are off, simulated with `conv.fivenum()` and `escalc()` (normal data, equal groups, both estimated; 20,000 datasets, 8,000 for n = 300 and 1000): real variance of the effect / mean of the variance used, and coverage of the usual 95% CI.

| Known values | n per group | VR | CVR | SMD | MD | ROM |
|---|---|---|---|---|---|---|
| quartiles | 10 | 2.76 (77%) | 2.61 (79%) | 1.20 (94%) | 0.97 (92%) | 0.96 (92%) |
| quartiles | 100 | 2.73 (76%) | 2.62 (78%) | 1.21 (92%) | 1.14 (93%) | 1.14 (93%) |
| quartiles | 300 | 2.71 (76%) | 2.62 (77%) | 1.19 (93%) | 1.15 (93%) | 1.15 (93%) |
| minimum, median, maximum | 10 | 1.29 (91%) | 1.25 (92%) | 1.07 (95%) | 1.04 (93%) | 1.03 (93%) |
| minimum, median, maximum | 100 | 2.85 (75%) | 2.75 (76%) | 1.47 (90%) | 1.41 (90%) | 1.40 (90%) |
| minimum, median, maximum | 300 | 5.21 (61%) | 4.96 (62%) | 1.64 (87%) | 1.49 (89%) | 1.49 (89%) |
| minimum, median, maximum | 1000 | 11.63 (45%) | 10.95 (45%) | 1.85 (85%) | 1.50 (89%) | 1.50 (89%) |
| all five | 10 | 1.16 (93%) | 1.13 (93%) | 0.98 (96%) | 0.96 (94%) | 0.95 (94%) |
| all five | 100 | 1.57 (88%) | 1.53 (88%) | 1.12 (94%) | 1.10 (94%) | 1.10 (93%) |
| all five | 300 | 1.90 (84%) | 1.87 (85%) | 1.15 (93%) | 1.13 (94%) | 1.13 (94%) |
| median, width of the IQR | 10 | 2.75 (77%) | 2.61 (78%) | 1.36 (92%) | 1.22 (89%) | 1.20 (90%) |
| median, width of the IQR | 100 | 2.73 (77%) | 2.64 (77%) | 1.52 (89%) | 1.50 (89%) | 1.50 (89%) |
| median, width of the IQR | 300 | 2.77 (76%) | 2.67 (77%) | 1.55 (88%) | 1.54 (88%) | 1.54 (88%) |
| median, width of the IQR | 1000 | 2.77 (76%) | 2.66 (77%) | 1.58 (88%) | 1.58 (88%) | 1.58 (88%) |
| minimum, median, maximum, width of the IQR | 10 | 1.17 (93%) | 1.15 (93%) | 1.05 (95%) | 1.05 (93%) | 1.04 (93%) |
| minimum, median, maximum, width of the IQR | 100 | 1.56 (88%) | 1.54 (89%) | 1.39 (90%) | 1.39 (90%) | 1.39 (90%) |
| minimum, median, maximum, width of the IQR | 300 | 1.92 (84%) | 1.89 (85%) | 1.48 (89%) | 1.48 (89%) | 1.48 (89%) |
| minimum, median, maximum, width of the IQR | 1000 | 2.34 (80%) | 2.27 (81%) | 1.55 (88%) | 1.55 (88%) | 1.55 (88%) |

The rows with the width of the IQR are from a second simulation (no difference between the groups, mean 10, SD 2; 40,000 datasets, 20,000 for n = 300 and 8,000 for n = 1000), with the
formulas above, checked against `conv.fivenum()`. For quartiles and all five values it gave the numbers of the table within 0.07. With only the median and the width, the mean is the
sample median, whose variance is π/2 = 1.57 times that of the mean in large samples of normal data.

### Published results

Shi et al. (2023), Tables 2 and 3 and Fig. 7b, and Luo et al. (2018), Tables 1 and 3, are in `js/tests/published.js`; the known differences are in [`published-results.md`](published-results.md).

---

## Every value of the reference

The sections of `diff_benchmarks.mjs` need a line for each value and an expected value in `benchmarks.js`, so values could be left out without notice: ci limits of 41 blocks, I² of MH, Peto and the
interactions, ρ, QMp and QEp of the multivariate blocks, z and p of the selection models. Its last section therefore compares the app itself (`scripts/benchmark_app.mjs`) with every value of every
block. It fails if a value is compared with nothing, if a block has no entry in `benchmarks.js`, and if an exception is not needed. Three lists hold the exceptions: `NOT_COMPARED`, `EMPTY`
(values that are null, "NA" or {} in the reference; they are printed) and `KNOWN`, the largest difference that is allowed.

`EMPTY` has 10 values: `QEdf` of INT-1 and INT-2, which `rma()` does not return, and the second df of the χ² tests (`QMdf`) of INT-1, INT-2 and the six multivariate blocks, which does not exist.

| Block | Largest difference | Why |
|---|---|---|
| MR-A, INT-2, PERM-1 (QM) | 0.0013 | metafor stops looking for τ² at a step of 1e-5. With `control = list(threshold = 1e-14)` it gives the app's values |
| CONTRAST-1 | 0.0002 | The coefficients and covariances are typed with 4 and 8 decimals in `benchmarks.js` |
| 47 | 0.0006 in μ, 0.024 in z | metafor stops just above τ² = 0, see "VH-C" |
| HN-1, NEG-1, PWR-1 | 0.0006 in z, 0.004 for PWR-1 | metafor's integration tolerance. An own calculation in R with an exact integral gives SE 0.189614, 0.203403 and 0.18773, the app 0.189614, 0.203403 and 0.187737 |
| HN-EDGE-HIGH | 1 in δ | δ is not identified, see "Continuous selection models" |
| BETA-1 | 0.0004 in μ | The same tolerance. An own maximisation in R gives μ = −0.985925, the app −0.985926. SE, z and p are compared with that maximisation (F-33) |
| PERM-1 (p, distribution) | 0.001 in p | Random orders: R and the app draw other ones |

Block 37 is compared with the app's Wald interval: its limits are those of `rma()`, because metafor has no profile likelihood interval for μ. The profile interval of the app is checked in the
published results and in `tests.js`.

---

## Analyses without entries in benchmarks.js

The GOSH plot has no complete R comparison. The Bayesian analysis has no entry in `js/tests/benchmarks.js`, but is compared with `bayesmeta` in the cross-check.

---

### Bayesian Meta-Analysis (`bayesMeta` / `priorSensitivity`)

**Source file:** `js/stats/bayes.js`

**Method summary:** Conjugate normal-normal random-effects model with numerical integration over τ. At each point τ_g the conditional posterior of μ is analytically
tractable (conjugate normal); the marginal posterior of μ is a Gaussian mixture:

```
Prior:   μ | μ₀, σ_μ  ~ N(μ₀, σ_μ²)
         τ             ~ HalfNormal(0, σ_τ)

Posterior: p(μ|y) = Σ_g w_g · N(μ; m_g, V_g)
  where  P_g = 1/σ_μ² + Σ 1/(vᵢ+τ_g²)
         m_g = [μ₀/σ_μ² + Σ yᵢ/(vᵢ+τ_g²)] / P_g
         V_g = 1 / P_g
         w_g ∝ exp(logML_g − τ_g²/(2σ_τ²))
```

The points are 401 Simpson nodes in u, with τ = c·sinh(u), over the range where the posterior is not negligible, which a scan finds
first. The density grids (300 points each) are only for the plots. The Bayes factor BF₁₀ is the ratio of the marginal likelihoods
under H₁ and H₀, which equals the Savage-Dickey density ratio but does not need a density far in the tail.
`priorSensitivity()` wraps `bayesMeta()` over a 3×3 grid of (σ_μ, σ_τ) pairs.

**Changed 2026-12-23.** The fixed grid (100–300 points up to at least τ = 3) was too coarse for data in small or large units and for precise
studies, and the credible interval for τ was wrong when the posterior was concentrated near 0 (upper limit up to 3.0).

**R check:** `bayesmeta` 3.5 with the same priors, on 19 datasets in `scripts/crosscheck_models.R`. Means, SDs and log BF₁₀ agree to 3 or
more digits. Its quantiles of μ have an error of about 0.001 posterior SDs of their own.

**Self-tests in `js/tests.js` (Bayesian section):**

These check internal consistency and known mathematical properties.

| Test | Description | Tolerance |
|------|-------------|-----------|
| 1–3 | Input guards: k<2, σ_μ≤0, σ_τ≤0 → error object | exact |
| 4 | All return fields present and finite (BCG k=13) | exact |
| 5 | μ CI ordering: muCI[0] < muMean < muCI[1] | exact |
| 6 | τ CI non-negativity and ordering | exact |
| 7 | **Diffuse prior → muMean ≈ REML RE estimate** (σ_μ=100, σ_τ=100 on BCG; tolerance 0.05) | ±0.05 |
| 8 | **Tight prior shrinks toward μ₀:** |muMean_tight| < |muMean_default| | exact |
| 9 | **Homogeneous data → tauMean < 0.3, tauCI[0] < 0.1** (all-equal yi) | exact |
| 10 | **muDensity integrates to ≈ 1** (trapezoidal rule over muGrid) | ±0.01 |
| 11 | **tauWeights sum to 1** | ±1e-10 |
| 13 | k=2 edge case: finite outputs, CI ordering preserved | exact |
| 14 | Results do not depend on the plot grids | ±1e-12 |
| 16 | BF10, BF01, logBF10 all finite and positive | exact |
| 17 | **BF10 × BF01 ≈ 1** (reciprocal identity) | ±1e-10 |
| 18 | **logBF10 = log(BF10)** | ±1e-10 |
| 19 | **BCG data (strong negative effect) → BF10 > 3** (moderate evidence for H₁) | exact |
| 20 | **Null data (yi ≈ 0) → BF10 < 1** (evidence for H₀) | exact |
| 21 | **Wider σ_μ → smaller BF10** (prior density at 0 ∝ 1/σ_μ; data dominates postAt0) | exact |
| 22 | Two distant studies, τ̂ far beyond the prior scale: equal to `bayesmeta` | ±1e-6 (SD of μ 1e-4) |

Tests 7–9 together constitute the key behavioural validation: Bayesian inference converges to
frequentist RE under diffuse priors, regularises toward the prior under tight priors, and
correctly identifies near-zero heterogeneity in homogeneous data. Tests 10–11 verify that the
quadrature grid is properly normalised. Tests 17–21 verify the Bayes factor
against known-direction predictions.

**`priorSensitivity` tests (separate suite):** Runs a 3×3 prior grid on a 5-study BCG subset
and checks: correct number of output rows (9), all fields present and finite, monotone
shrinkage of muMean toward μ₀ as σ_μ decreases, custom grid respects user-supplied arrays.

---

### GOSH Plot (`goshCompute`)

**Source files:** `js/gosh.js`, `js/gosh.worker.js`

**Method summary:** Graphical Display of Study Heterogeneity (Harbord & Higgins 2008). For
every non-empty subset of the k studies, compute the fixed-effects pooled estimate and I²;
scatter-plotting these reveals influential studies and heterogeneity patterns invisible in
leave-one-out.

Enumeration strategy:

| k | Strategy | Max subsets |
|---|----------|-------------|
| ≤ 15 (`GOSH_MAX_ENUM_K`) | Full enumeration (all 2^k−1 subsets) | 32 767 |
| 16–30 (`GOSH_MAX_K`) | Random sample without replacement (Mulberry32 PRNG, seedable) | `maxSubsets` (default 50 000) |
| > 30 | Error | — |

For enumeration the index mapping is deterministic: subset with bitmask `m` is stored at
`m−1`, so the full-dataset entry (mask = 2^k−1) is always last.

Per-subset Q uses a single-pass formula: `Q = Σ(wᵢyᵢ²) − (Σwᵢyᵢ)²/Σwᵢ`, equivalent to
the standard `Σwᵢ(yᵢ−μ̂)²` but avoids a second loop. I² = max(0, (Q−(n−1))/Q)·100 for n>1,
0 otherwise.

**Why no R cross-validation (exhaustive enumeration output):** metafor's `gosh.rma()` produces
an identical plot, but its output is a matrix of (pooled estimate, I²) pairs — one row per
subset — not a summarised scalar. Comparing all 2^k−1 subset rows programmatically is
feasible for small k but requires exporting the full matrix from R and sorting both outputs
identically (since enumeration order differs between implementations). This per-subset
comparison has not been wired into the automated pipeline. The JS Q and I² formulas are
identical to the standard FE formulas benchmarked elsewhere (BENCHMARKS suite), so the
per-subset arithmetic is indirectly validated by the main benchmark suite.

**Self-tests in `js/tests.js` (GOSH section, 9 test groups):**

| Test | Description | Tolerance |
|------|-------------|-----------|
| 1 | Input guards: k=1, k=31, mismatched lengths → error object | exact |
| 2 | **k=3 hand-verified exact values for all 7 subsets:** mu, I², Q, n for every bitmask | ±1e-10 |
| 3 | **n[mask−1] = popcount(mask)** for all 15 subsets of k=4 | exact |
| 4 | **Full-dataset entry matches `meta("FE")`:** mu ±1e-5 (Float32 precision), Q ±1e-10 | ±1e-5 |
| 5 | I² ∈ [0, 100] and mu finite for all 63 subsets of k=6; n=1 subsets have I²=0, Q=0 | exact |
| 6 | **I² formula on known pair:** yi=[0,2], vi=[1,1] → Q=2, I²=50% | ±1e-10 |
| 7a | Enumeration path ignores `maxSubsets`: k=3, maxSubsets=1000 → count=7 | exact |
| 7 | **Sampling boundary:** k=15 enumerates (count=32 767, sampled=false); k=16 samples (count=200, sampled=true) | exact |
| 8 | **Reproducibility:** same seed → identical mu[0] and mu[99]; different seed → different mu[0] | exact |
| 9 | Exported constants: GOSH_MAX_ENUM_K=15, GOSH_MAX_K=30, GOSH_DEFAULT_MAX_SUBSETS=50 000 | exact |

Test 2 is the most critical: all 7 subsets of a k=3 dataset are computed by hand using the
single-pass Q formula and compared at floating-point precision, providing an independent
derivation check on the core loop. Test 4 ties the GOSH full-dataset entry to the
`meta("FE")` result already benchmarked against metafor, giving an indirect R connection
without requiring per-subset enumeration from R.

**How to add R cross-validation in future:** For the BCG dataset (k=13) with full enumeration,
run in R:

```r
library(metafor)
res <- rma(yi, vi, data=dat.bcg, measure="OR", method="FE")
g   <- gosh(res, progbar=FALSE)
out <- data.frame(mu=g$b, I2=g$I2)
out_sorted <- out[order(out$mu, out$I2), ]
write.csv(out_sorted, "gosh_bcg_fe.csv", row.names=FALSE)
```

Compare against the JS output sorted the same way (all 32 767 rows, Float64 mu). Add a
`GOSH_BENCHMARKS` array in `js/benchmarks.js` keyed by `rBlock: "GOSH-BCG-1"` and a
`GOSH-*` diff section in `diff_benchmarks.mjs`. Tolerance: ±1e-6 on mu (same FE formula),
±0.01 on I² (possible formula variant in metafor for very small Q).
