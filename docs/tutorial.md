# Tutorial: Running and verifying a meta-analysis in FOSMA

This walkthrough takes approximately 10 minutes. It uses the 12-study binary dataset bundled in
`comparisons/data/binary_data.csv` and ends with a concrete check: the values FOSMA displays
should match the metafor output in `comparisons/results/results_OR_REML_normal.txt`. You find both
files in the [repository](https://github.com/rbmichael/meta-analysis).

---

## 1. Open the app

Visit **https://rbmichael.github.io/meta-analysis/** or run a local server:

```bash
python -m http.server 8080
# open http://localhost:8080
```

---

## 2. Set the effect type

At the top of the **Input** tab, open the **Effect** list and select **Odds Ratio (OR)**. The
table then has the columns **Study**, **a**, **b**, **c** and **d**: events and non-events in the
treatment group (a, b) and in the control group (c, d). The columns **Group** and **Cluster** can
stay empty.

Leave **τ²** at **REML – Restricted Maximum Likelihood** and **CI** at **Normal (z)**.

---

## 3. Enter the data

Enter the 12 studies below, one row per study. Click **Add Study** for each new row. A study name
is optional but helps when reading the forest plot.

| Study    |  a |   b |  c |   d |
|----------|----|-----|----|-----|
| Study 01 | 25 |  75 | 10 |  90 |
| Study 02 | 14 |  36 |  8 |  42 |
| Study 03 | 18 |  82 | 22 |  78 |
| Study 04 | 10 |  40 |  6 |  44 |
| Study 05 | 35 |  45 | 25 |  55 |
| Study 06 |  8 |  72 |  5 |  75 |
| Study 07 | 20 |  30 | 12 |  38 |
| Study 08 | 45 | 155 | 30 | 170 |
| Study 09 |  7 |  63 |  4 |  66 |
| Study 10 | 22 |  58 | 15 |  65 |
| Study 11 | 30 |  70 | 35 |  65 |
| Study 12 | 50 | 150 | 40 | 160 |

**Shortcut:** click **Import CSV** and choose `comparisons/data/binary_data.csv`. A preview shows
how the columns are read. It chooses Odds Ratio (OR) and says that the same columns also fit other
effect types, such as RR and RD. It also asks you to check the separators: a comma between the
fields and a period in the decimals are right here. Click
**Import to Standard Table** in the preview.

Below the table are two messages: Study 06 and Study 09 have few events, so their own estimates
are unstable. They are only a warning; both studies are used.

---

## 4. Run the analysis

Click **Run** (or press **Ctrl+Enter**). The **Results** tab opens with the pooled result at the
top and the forest plot below it. The other sections are closed; click a heading to open one.

---

## 5. Check the results

The values you see should match `comparisons/results/results_OR_REML_normal.txt`.

> **Note:** the reference file has the estimate and its limits on the log scale (log-OR). FOSMA
> shows odds ratios, and the values on the log scale in small print below them. `exp(log-OR)` gives
> the odds ratio.

### Pooled estimate

| Statistic | Reference file (log scale) | App display (OR scale) |
|---|---|---|
| Pooled RE estimate | 0.3954 | **1.485** |
| 95% CI lower | 0.1571 | **1.170** |
| 95% CI upper | 0.6336 | **1.884** |
| z-value | 3.2528 | 3.253 |
| p-value | 0.0011 | .001 |

### Heterogeneity

| Statistic | Reference file | App display |
|---|---|---|
| Q(11) | 12.4892 | 12.489 |
| p for Q | 0.3280 | .328 |
| τ² | 0.034959 | 0.035 |
| I² | 20.3% | 20.3% |

I² is the one based on τ², in the app as in the reference file. That is the I² of metafor's
`rma()`, which also gives 20.3%.

### Prediction interval (OR scale)

The 95% prediction interval on the log scale is [-0.042, 0.832] ([-0.0417, 0.8325] in the
reference file). As odds ratios it is **[0.959, 2.299]**.

The app shows 3 decimals and the reference file 4, so if you round or back-transform the values of
the file, the last decimal can differ by 1.

---

## 6. Cross-check with R (optional)

If you have R and metafor installed, run the reference script to reproduce the ground-truth
values yourself:

```bash
Rscript comparisons/scripts/compare.R --effect OR --method REML --ci normal
```

This writes the results to `comparisons/results/results_OR_REML_normal.txt` (it replaces the file
that is there). The section `KNOWN DIVERGENCES` at the end of the file explains where small
differences could come from. For these data the pooled estimate, its interval, Q, τ² and the
prediction interval agree with the app to 3 decimals.

---

## 7. Explore further

From here you can:

- **Publication bias** — open the section **Publication Bias** to see Egger's test (p = .240) and
  others, and the funnel plot. Trim-and-fill is off by default: turn it on under **Settings** in
  the Input tab and run again.
- **Influence** — the section **Sensitivity Analysis** shows the result without each study, and
  with each τ² estimator. **Diagnostics** has the influence plot and the table with Cook's distance.
- **Export** — click **Export HTML**, **Export Word** or **Export PDF** at the top of the results
  for a report with all tables, plots and references.
- **Save your work** — click **Save Session** in the Input tab to save the data and all settings in
  a file. **Load Session** opens it again.

---

## 8. Network meta-analysis

This part is separate from the steps above. It compares eight treatments to prevent stroke in
people with atrial fibrillation, from 20 studies (data of Dogliotti et al., 2014, as in the R package
metadat). The data are in `comparisons/data/network_data.csv`, with one row per arm of a study:
the study, the treatment, the number of people with a stroke (events) and the number in the arm (n).

1. At the top of the **Input** tab, click **Network**. Leave **Measure** at **Odds ratio (OR)**, **τ²**
   at REML and **CI** at normal.
2. Click **Import CSV**, choose the file, and click **Import to Network Table** in the preview. A
   message below the table says that the study WASPO, 2007 is left out: nobody in it had a stroke.
3. Open the list **Better** and choose **Small values**, because fewer strokes are better. Without
   this choice the treatments are not ranked.
4. Click **Run**.

The first section says 19 studies, 8 treatments and τ² = 0.023, with I² = 22.5% and
Q = 18.757 (df = 16), p = .281. Below it, **Estimates against VKAs** compares each treatment with
the first one of the table, VKAs (vitamin K antagonists). An odds ratio below 1 means fewer
strokes than with VKAs. The P-scores are in the section **Ranking**.

| Treatment            | Odds ratio | 95% CI         | P-score |
|----------------------|------------|----------------|---------|
| Dabigatran 150mg     | 0.647      | [0.444, 0.940] | 0.934   |
| Rivaroxaban          | 0.778      | [0.547, 1.108] | 0.779   |
| Apixaban             | 0.805      | [0.604, 1.074] | 0.753   |
| Dabigatran 110mg     | 0.923      | [0.642, 1.327] | 0.600   |
| VKAs                 | —          | —              | 0.498   |
| Aspirin+Clopidogtrel | 1.444      | [1.072, 1.945] | 0.286   |
| Aspirin              | 1.843      | [1.492, 2.278] | 0.146   |
| Placebo/Control      | 2.425      | [1.832, 3.210] | 0.003   |

The names are those of the data. Rivaroxaban ranks second, although its interval against VKAs
includes 1: a rank alone does not say how sure a difference is.

The section **Inconsistency** tests whether direct and indirect evidence agree. The
design-by-treatment test gives Q = 3.118 (df = 5), p = .682. For Aspirin against VKAs, for example,
the direct studies give an odds ratio of 1.702 and the rest of the network 2.140 (p = .313). No
test finds a conflict. That does not show that there is none; see the guide on network
meta-analysis.

### Where the results come from

Other sections of the same results say what the estimates rest on.

- Open **Study contributions**. Each column is one treatment against VKAs, each row a study, and a cell is the share of the study in that estimate. In the column of Aspirin+Clopidogtrel, ACTIVE (W) 2006 has 46.0% and ACTIVE (A) 2006 has 36.7%, although ACTIVE (A) 2006 did not use VKAs: it counts through Aspirin. RE-LY 2009 has 100.0% of Dabigatran 150mg. A large share says that the estimate rests on that study, not that the study is good.
- Open **Leave-one-out**. The largest change is without ACTIVE (A) 2006, the only study that compares Aspirin+Clopidogtrel with Aspirin directly: the odds ratio of the two goes from 0.783 to 0.990, which is 1.661 standard errors of the analysis with all studies. Look at such a study; do not leave it out for this reason.
- In **Inconsistency**, the table **Designs: heterogeneity and inconsistency** has Q between designs without each design. With all designs it is 5.592 (df = 5). Without the five studies of VKAs against Aspirin alone it is 2.019 (df = 4), p = .732. That design takes part in what little inconsistency there is; with p = .348 for all designs there is no clear conflict to explain.
- In **Ranking**, the table **Probability of each rank** says that Dabigatran 150mg is first with a probability of 67%, and no other treatment with more than 20%. In the **Rankogram** below it, Placebo/Control has one tall bar at the last rank, 98%, while the bars of Dabigatran 110mg spread over the second to the fifth rank: its rank is much less certain.

---

## 9. Reported effects: hazard ratios and the funnel plot

Studies of survival usually report a hazard ratio with its confidence interval, and the numbers of
events per arm do not give it. So each comparison of two treatments has a row of its own. The numbers
below are made up: they show how the app works, not how any drug works.

1. Click **Network** if you are not in that mode. Set **Measure** to **Hazard ratio (HR)**. **Data**
   changes to **Reported effects** and cannot be changed, because hazard ratios are always reported
   effects. If you did step 8, its study arms are kept, but not shown.
2. Enter the 14 comparisons below, one row each. Click **Add Comparison** for each new row. Type the
   hazard ratio and the limits of its 95% CI as they are. A study that reports a standard error
   instead of a CI gets it in **SE**, as the SE of the log hazard ratio (Study 07). Study 10 has
   three treatments, so it needs a row for each of its three pairs. Leave the other cells empty.

| Study    | Treatment 1 | Treatment 2 | HR   | CI low | CI high | SE   |
|----------|-------------|-------------|------|--------|---------|------|
| Study 01 | Drug A      | Placebo     | 0.86 | 0.72   | 1.03    |      |
| Study 02 | Drug A      | Placebo     | 0.66 | 0.49   | 0.89    |      |
| Study 03 | Drug A      | Placebo     | 0.58 | 0.35   | 0.97    |      |
| Study 04 | Drug B      | Placebo     | 0.80 | 0.68   | 0.95    |      |
| Study 05 | Drug B      | Placebo     | 0.70 | 0.48   | 1.02    |      |
| Study 06 | Drug C      | Placebo     | 0.98 | 0.84   | 1.14    |      |
| Study 07 | Drug C      | Placebo     | 0.62 |        |         | 0.22 |
| Study 08 | Drug A      | Drug B      | 1.15 | 0.93   | 1.42    |      |
| Study 09 | Drug C      | Drug B      | 1.28 | 1.00   | 1.64    |      |
| Study 10 | Drug A      | Placebo     | 0.76 | 0.62   | 0.93    |      |
| Study 10 | Drug B      | Placebo     | 0.66 | 0.54   | 0.81    |      |
| Study 10 | Drug A      | Drug B      | 1.14 | 0.93   | 1.40    |      |
| Study 11 | Drug A      | Placebo     | 0.90 | 0.76   | 1.07    |      |
| Study 12 | Drug B      | Placebo     | 0.62 | 0.41   | 0.94    |      |

3. Under **Reference** choose **Placebo**. Under **Better** choose **Small values**, because a lower
   hazard is better. Click **Run**.

The first section says 12 studies, 4 treatments and τ² = 0.00041, with the 95% CI [0.000, 0.058], and
I² = 2.7%, with the 95% CI [0.0%, 79.9%]. The intervals are wide: 12 studies say little about the
differences between studies. Q = 11.909 (df = 10), p = .291. Below it, **Estimates against Placebo**
compares each drug with the placebo. A hazard ratio below 1 means a lower hazard with the drug.

| Treatment | Hazard ratio | 95% CI         | P-score |
|-----------|--------------|----------------|---------|
| Drug B    | 0.727        | [0.658, 0.803] | 0.994   |
| Drug A    | 0.821        | [0.748, 0.900] | 0.653   |
| Drug C    | 0.929        | [0.816, 1.058] | 0.308   |
| Placebo   | —            | —              | 0.045   |

The section **Funnel plot** asks whether small studies give other results than large ones. Each point
is one comparison of a drug with the placebo in one study, divided by the direct estimate of that
comparison, which pools all studies that compare the two. **Comparisons** is at **With the reference**,
so Study 08 and Study 09, which compare two drugs, have no point. The test below the plot is Egger's
regression. Here it gives an intercept of -2.408 (95% CI [-3.687, -1.129]), t = -4.885, df = 4.9,
p = .005, from 10 studies and 11 points. An intercept below 0 means that small studies give lower hazard
ratios against the placebo than large ones: in these made-up numbers the small studies favour the
drugs.

A small p-value does not prove publication bias. Small studies can differ from large ones for other
reasons, and by chance. The plot means something only because the reference is a placebo, so that small
studies can be expected to favour the drugs. **All comparisons** also takes the comparisons between
drugs. It fits treatments in a meaningful order, such as from the oldest to the newest, which these
are not.

---

## Further reading

- `comparisons/scripts/README.md` — full coverage table for all six cross-validation scripts.
- `docs/benchmark-data.md` — documented divergences between FOSMA and metafor, with bounded
  tolerances and rationale for each.
- `README.md` — full feature list, statistical references, and citation instructions.
