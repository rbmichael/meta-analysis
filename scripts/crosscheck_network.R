# =============================================================================
# crosscheck_network.R — independent results for network meta-analysis from arm data and from reported effects: netmeta and metafor's rma.mv() and
# rma.uni(), on published data, special networks and random ones
#
#   Rscript scripts/crosscheck_network.R      writes js/tests/crosscheck_network.json (needs netmeta 3.9-0, metafor, metadat, clubSandwich, igraph and jsonlite)
#                                             starts up to 10 R processes; about 3.5 min
#
# Arm values      escalc() for one arm (PLO, PLN, PR, IRLN, MN), so netmeta's own rules for zero cells play no part: it gets TE and seTE.
# Estimates, SEs  rma.mv() at the tau2 of each estimator; netmeta at the same tau2 must agree, otherwise this script stops.
# tau2            rma.uni() on transformed data for all four estimators; netmeta for DL, rma.mv() for REML and ML, and an own maximisation of the
#                 likelihood of the untransformed data must agree. Where they do not, `tau2From` says where the value comes from.
# Tests           decomp.design(), netsplit() and netrank() of netmeta.
# Interval of tau2  confint() of metafor on the transformed data; the solutions of Q(tau2) = quantile for the untransformed data must agree.
# Funnel plot     the points that netmeta's funnel() returns; the test of small-study effects: lm() with clubSandwich, clustered by study.
# Reported effects  conv.wald() for the SE from a CI, lm() for the arm effects, linear equations for the covariance matrix of a study (checked with netmeta's
#                 covar_study()); from there on the same as for arm data. See about$contrasts.
#
# RULE: every number comes from one of these packages. The only exceptions are the covariance matrix of SMDs (smd_study) and which studies are used (study_effects).
# What the fields of the JSON file mean, and the known differences from netmeta, is in its `about`.
# =============================================================================
started <- Sys.time()
suppressWarnings(suppressPackageStartupMessages({ library(netmeta); library(metafor); library(metadat); library(clubSandwich); library(jsonlite); library(parallel) }))
METHODS <- c("REML", "ML", "DL", "PM")

about <- list(
  networks = "One entry per network. `rows`: the arm data, one element per arm, in the order in which they are typed: study, treatment, and events and n (OR, RR, RD), mean, sd and n (MD, SMD), or events and time (IRR). `kind`: published, special or random. `why`: what the network is for.",
  analyses = "One entry per network and measure. `treatments`: those of the studies that are used, sorted by character code. Everything else refers to them by position, counted from 0. A comparison (a, b) is always the effect of treatment a MINUS that of treatment b, and a < b. OR, RR and IRR are logarithms.",
  arms = "One element per row of the network: yi and vi from escalc() for one arm (PLO, PLN, PR, IRLN, MN); null for the arms of a study that is left out. SMD has none.",
  zero = "Studies with a zero cell (OR, RR, RD: an arm without events or with only events; IRR: an arm without events), in which 0.5 is added to the events and the non-events (IRR: to the events) of ALL arms. For studies with two arms, the difference of the arm values is checked to be escalc()'s yi and vi for OR, RR, RD, IRR and MD.",
  leftOut = "Studies that are left out, and why: `events: none` (OR, RR, IRR: no arm has events) or `events: all` (OR: in every arm everybody has the event). RD, MD and SMD leave out none. For OR and RR netmeta's pairwise() leaves out the same studies (checked). For IRR it keeps them, with 0.5 added: a KNOWN DIFFERENCE. metafor and Standard mode of the app keep such a study with two arms, with 0.5 added.",
  smd = "SMD only, one element per study: the contrasts of arms 2, 3, ... with the first arm of the study (yi) and their covariance matrix V, by rows. One SD per study, pooled over all its arms. For two arms equal to escalc(measure = \"SMD\") (checked).",
  counts = "k: studies used; effects: sum of (arms - 1); df: effects - (treatments - 1). `designs`: the sets of treatments that were compared, with the number of studies.",
  Q = "From decomp.design(): total, within and between designs at tau2 = 0. With df = 0, Q is 0 and p is null. `random`: the between-designs test under the design-by-treatment model with `tau2` = tau2.within, by the method of moments, whatever the estimator of the analysis is. The same is calculated with rma.uni() on the transformed data and must agree. If no design has df left (df of `within` = 0), tau2.within is 0/0: netmeta then gives 0 or rounding noise divided by rounding noise. Here it is 0, and the test comes from rma.uni() (`noise: true` where netmeta gives something else; no network of this file at present).",
  fits = "One per estimator of tau2: REML, ML, DL, PM. `est` and `se`: all comparisons, in the order of `pairs`, from rma.mv() at this tau2 (netmeta agrees; about.agreement). I2: rma.uni() on the transformed data, tau2/(tau2 + typical variance). With DL this is netmeta's (Q - df)/Q; with the others netmeta prints that same (Q - df)/Q, a known difference. With df = 0: tau2 = 0 and no I2.",
  tau2From = "Where tau2 comes from. \"rma.uni\": method = REML, ML, PM or DL on the transformed data (see `transformed`); an own maximisation of the likelihood of the untransformed data, or for PM the solution of Q(tau2) = df on them, gives the same (1e-7 relative). For DL, netmeta gives the same. \"own\": that own calculation, because rma.uni() stops at a lower maximum or does not converge. `rmamv` (REML, ML): what rma.mv() gives, which netmeta uses for these two; only where it is off by more than 1e-5 relative (or 1e-8 of the typical variance). `maxima`: the likelihood has more than one maximum; tau2 is the highest.",
  transformed = "The model is y ~ N(X theta, V + tau2 B), B = 1 on the diagonal and 1/2 beside it for each study. With B = LL' and the eigenvectors U of L^-1 V L^-T, U'L^-1 y has independent elements with variances D + tau2: data for rma.uni().",
  pairs = "The first elements (`a`) and second elements (`b`) of all comparisons, and `k`: the number of studies that compare the two directly.",
  ci = "Limits for the comparisons of every other treatment WITH THE FIRST one (treatment j minus treatment 0, j = 1, 2, ...; note the sign: in `pairs` it is 0 minus j). `normal`; `t`: t with the df of Q; `prediction`: t with the df of Q and sqrt(se^2 + tau2). 95% for all estimators; 90% and 99% (`ci90`, `ci99`) for REML. p, pT: two-sided p-values with the normal and the t distribution. From meta's ci(), with which netmeta calculates all its intervals; those at 95% are checked with netmeta's. With df = 0 there is no t and no prediction interval (the fields are absent, as `pscoreT`); for t, netmeta then silently uses the normal distribution.",
  pscore = "netrank(), if small values are better; if large values are better, it is 1 - pscore (checked). `pscoreT` (REML): the same after netmeta(method.random.ci = \"t-dist\"): netrank() then uses the p-values of the t distribution, so the P-scores change with the kind of interval.",
  splits = "Only comparisons with direct evidence: `direct` lists their positions in `pairs`. netsplit(), back-calculation, with the tau2 of the network, for REML and DL: `dir`, `seDir`, `ind`, `seInd`, `diff` (direct minus indirect), `seDiff`, `z`, `p` (normal). `pT` (REML): p after netmeta(method.random.ci = \"t-dist\"), t with the df of Q. netsplit() was told not to blank a comparison because nearly all evidence is direct (tol.direct = 0; its default hides the indirect estimate if that has less than 0.05% of the weight). For a comparison without direct evidence the indirect estimate is the network estimate.",
  tested = "Is there evidence about this comparison from another design? If false, the app gives no indirect estimate and no test; ind, seInd, diff, seDiff, z, p and pT are null here. netmeta gives numbers in some of these cases: a KNOWN DIFFERENCE, kept in `netmetaP` (null: netmeta gives none either). How the label is made, without looking for blocks of the graph: take away all studies of one design that contains both treatments. If any two of its treatments are still connected by the other studies, there is evidence from another design (true). If they all fall apart, every estimate within that design comes from that design alone (false). Whether they are connected is decided by the rank of the design matrix. That this is the same as the rule with blocks (biconnected components without df: sum of arms - 1 over the designs = treatments - 1) is checked with igraph for every comparison.",
  noIndirect = "Positions in `pairs` of comparisons with `tested` = true for which there is still no indirect evidence: V_net = V_dir exactly, so 1/V_ind = 0. The other design says something about other treatments of the study, but nothing about these two. Examples: only one study has treatment C, with arms A, B and C, and all others compare A with B: then all evidence on A-B is direct. Or a study with arms A, B, C and D and others with A-B: C-D is independent of A-B. netsplit() gives no indirect estimate there either (it blanks |V_net/V_dir - 1| < 1.5e-8). Here |1 - V_net/V_dir| is below 1e-10 for them, and above 1e-6 for all other comparisons with a test (checked).",
  netmetaOwn = "What netmeta gives from the same arm data with its own pairwise(), with DL: tau2 and the estimates of every other treatment minus the first. Only where that is a KNOWN DIFFERENCE, and not with df = 0: RR with zero cells and RD with zero cells (netmeta adds 0.5 in another way) and SMD (netmeta takes Cohen's d, without the correction J for small samples; the SD, pooled over all arms of the study, and the formula of the variance are the same). For OR, IRR and MD, and for RR and RD without zero cells, pairwise() gives the same TE and seTE as here (checked).",
  parts = "Only for a network that falls apart: the treatments of each part (netconnection()). Such a network has no results.",
  order = "The treatments in the order of the table, as positions in `treatments` (studies that are left out do not count). In `analyses` and in `contrasts`. The first one is the reference of the funnel plot.",
  interval = "Of tau2 and I2 (percent), at 90%, 95% and 99%: `tau2` and `I2`, each [lower, upper] per level; in `analyses` and in `contrasts`, only with df > 0. Q-profile: the tau2 at which Q(tau2) of the network is the upper and the lower quantile of the chi-square distribution with the df of Q (as in Q$total). It does not depend on the estimator of tau2 (so with DL, REML or ML the estimate can be outside). From metafor's confint() on the transformed data (`transformed`), with tol = 1e-14 of the typical variance and tau2.max = 1e8 of it: its defaults (1.2e-4 and 100, absolute) are no good for all units. The roots of Q for the untransformed data agree. I2 = 100 tau2/(tau2 + typical), `typical` = df/trace(P B) with the weights at tau2 = 0: the typical variance that also gives the I2 of `fits`. If Q(0) is below the upper quantile, the lower limit is 0. If Q(0) is below the LOWER quantile, no tau2 >= 0 fits: metafor then gives [0, 0] with a remark that the interval is empty (`ci.null`), and so it is here. heterogeneityCIs() of the app gives 0 and the middle of the last interval of its bisection, e.g. 2.7e-20. Q(tau2) falls to 0, so the upper limit is always finite: up to 290,000 typical variances (99%, df = 2) in this file.",
  funnel = list(
    points = "Comparison-adjusted funnel plot (Chaimani & Salanti 2012), in `analyses` and in `contrasts`, also with df = 0. One point per pair of arms of a study that is used, so 3 for a study with three arms: `study` (counted from 0, over the studies that are used, in the order of the table), `pair` (position in `pairs`), `x`, `se`. From the data frame that netmeta's funnel(pooled = \"random\") returns, with tau2 of REML. x = the effect in the study minus the direct estimate of the comparison: the mean with the weights 1/(se^2 + tau2) of all studies that compare the two, multi-arm studies too (checked; it is also `dir` of `splits$REML`). se: of the pair, without tau2. For reported effects the effect is a_i - a_j, not the one that was typed.",
    direction = "x is for the effect of the treatment that comes LATER in the table (`order`) minus the earlier one. So NOT always a minus b of `pairs`: turn the sign if a comes before b in `order`. netmeta's own convention is the opposite, the treatment that comes first in its argument `order` minus the other one: funnel() got the reverse of `order` here. In the plot \"with the reference\" (order = the reference only) netmeta takes the other treatment minus the reference, so its points are exactly the points of \"all\" whose pair contains the first treatment (checked), and they are not repeated here.",
    zero = "Comparisons with one study have x = 0, exactly 0 in this file (netmeta: also 0, or the rounding noise of a difference).",
    tests = "Small-study effects, `reference` and `all`: lm(x/se ~ 1/se) without weights, and clubSandwich: vcovCR(type = \"CR2\", cluster = study), coef_test(test = \"Satterthwaite\"). `k`: studies with a point, `points`; `est`, `se`, `t`, `df`, `p` (two-sided): the intercept. Positive: small studies favour larger x. `netmetaP`: a KNOWN DIFFERENCE, the p of netmeta's metabias(), the same regression with every pair as a study of its own and the t distribution with points - 2 df (checked with lm()).",
    reason = "There is no test, and nothing but k and points, if, in this order: `few_studies`: fewer than 3 studies; `all_zero`: every |x| below 1e-10 SEs; `one_difference`: only one comparison of the plot has more than one study, and it has exactly two (the sum of studies - 1 over its comparisons is 1; decided from this, not from x). All other points are 0 by construction and these two are d w2/(w1 + w2) and -d w1/(w1 + w2), with d the difference between the two studies and w = 1/(se^2 + tau2): |t|, df and p are the same for every d, they show only the SEs (and, in the weights, tau2). The script checks that with other values of d, and clubSandwich and netmeta give a p nevertheless: a KNOWN DIFFERENCE; `equal_se`: all SEs are equal (relative spread of 1/se below 1e-12), so that intercept and slope cannot be told apart: lm() then drops the slope, and clubSandwich gives the intercept 0 with p = 1; `undetermined`: without one of the studies all SEs are equal, so the intercept rests on that study, whose residuals do not show how uncertain it is: clubSandwich gives a number without a warning, once an SE four times smaller than that of lm(); `uninformative`: with any other effects in the same studies, the same SEs and the same tau2, |t|, df and p would be the same, so they say nothing about the effects: the general form of `one_difference`. For example if the SEs are equal within every comparison with more than one study (the intercept is always 0 and p = 1). Decided by clubSandwich's |t| for four sets of random effects: it is the same but for 1e-9, or differs by more than 1e-3 (relative if |t| is above 1; checked). clubSandwich and netmeta give a p nevertheless: a KNOWN DIFFERENCE; `no_variance`: all points on a line, so SE 0 but for rounding: clubSandwich gives a warning and p near 0. `undetermined` and `no_variance` are also names of robustTest() of the app, but not its rules: there, `undetermined` is an eigenvalue of at least 1 - 1e-10 for a cluster, and `no_variance` a robust variance of at most 100 times the machine epsilon relative to that of the model. For points that are all 0 it would also say `no_variance`. No network is near a limit: 1/se differs by a factor of 1 +- 1e-12, or by more than 0.1%.",
    df = "The df can be close to 1 (1.00 in this file) although there are three studies or more; clubSandwich gives p then too."),
  funnelCases = "Small networks of reported effects, typed by hand, for each reason of no test that no other network has. `rows` as in `contrasts`; treatments, order, pairs and funnel as above. \"equal widths of the CIs\": the SEs from the CIs differ by rounding noise (about 1e-16), which is lost in `funnel$se`, written with 15 digits; so a test in JavaScript must start from `rows`.",
  contrasts = list(
    what = "The part `contrasts`: networks in which each study reports effects per comparison. One entry per network, with its rows, what is read from them, and the results. Fields that are not described here (treatments, parts, k, effects, df, designs, pairs, fits, Q, splits) are those of `analyses`, made by the same code. `digits`: decimals of what is typed; \"all\": 12 significant digits, or as published.",
    rows = "As typed, one element per comparison, in any order and direction: study, treat1, treat2, effect (treat1 against treat2), ci_lo and ci_hi (95%, normal), se. null: not reported. HR, OR, RR and IRR: effect and CI are ratios, but the SE is that of the logarithm.",
    input = "yi and sei of each row on the scale of the analysis (ratios: logarithms). sei is the SE as typed, or else from the CI: (high - low)/(2 * 1.959964), by metafor's conv.wald(). With both, the SE is used.",
    leftOut = "Studies that are left out, in the order of the table, and why. The first reason that applies: `effect outside CI`: a row (`rows`: the positions of all such rows, counted from 0) whose effect is outside its CI, with or without an SE; `SE and CI differ`: a row with both, by more than 10%, relative to the SE as typed; `missing comparison`: not every pair of its arms is reported (`missing`: the pairs); `SEs contradict each other`: see `rule`. `arms` and `missing` hold NAMES of treatments here (they can be treatments without a study that is used), while the `arms` of `studies` are positions.",
    twice = "No network of this file has a study with the same pair of treatments twice, in either direction: the app gives no network for such data, only a message, as for a treatment twice in a study of arm data.",
    studies = "The studies that are used. `arms`: positions in `treatments`, in the order in which the rows name them. `effects`: of the arms, with sum 0, from lm() on the pairs without weights; the study then has the effects a_i - a_j. `yi`: arms 2, 3, ... minus the first arm; `V`: their covariance matrix, by rows: the only one that gives every pair its SE as typed (solved as linear equations, equal to netmeta's covar_study(correlated = TRUE)). `misfit`: the largest |y_ij - (a_i - a_j)|/SE_ij. Above 0.15 the app asks to check the study, but uses it.",
    rule = "Three arms or more. `armVar`: v, the least-squares solution of v_i + v_j = SE_ij^2 (netmeta's arm variances), in the order of `arms`. V0: the covariance matrix they imply for the contrasts. `lambda`: the smallest eigenvalue of V0^-1 V (null if not all v > 1e-10 of the largest SE^2). S: the matrix of the SE_ij^2, J = I - 11'/m. `eigen`: the smallest of the m - 1 eigenvalues of -JSJ/2 other than that of the vector 1, divided by their mean. A study is used by `route` A if lambda >= 0.25, or else B if eigen >= 0.05. No study of this file is within 2% of a limit that decides something, nor of the 0.15 of the misfit; an arm variance is exactly 0 (below 1e-13 of the largest SE^2) or above 1e-6 of it.",
    order = "The treatments in the order of the table (treat1, then treat2 of each row; studies that are left out do not count), as positions in `treatments`.",
    netmeta = "Networks with `digits` \"all\": netmeta gets the effects and SEs as typed and calculates in its ordinary way, with its default tolerances. The others: netmeta(correlated = <rows of multi-arm studies>), which takes the full covariance matrix of the pairs. With the effects as typed and the same tau2 it gives the same network as rma.mv() (checked for every network, with the tau2 of REML), and with DL the same tau2; netsplit() and decomp.design() read the pairs one by one, so for these it gets the effects a_i - a_j. That `correlated` adds tau2 in the right way (1 on the diagonal, 1/2 beside it) and changes nothing for exact data is checked on random networks: see `agreement`.",
    netmetaREML = "A KNOWN DIFFERENCE: tau2 of netmeta(correlated = , method.tau = \"REML\") from the effects as typed. For REML and ML netmeta gives rma.mv() the typed effects against ONE arm of each study (the reference group, or else the last arm by name) and ignores the other effects, so this tau2 depends on the arm if the effects do not fit together. Here without a reference group; with A as the reference it is 0.1928 instead of 0.1803 for \"one decimal, other data\" (`fits`: 0.1799). From the effects a_i - a_j netmeta gives the tau2 of `fits`. `fits` are for the effects a_i - a_j, which use all rows. Only for networks with a multi-arm study with a misfit, and df > 0.",
    netmetaRefuses = "KNOWN DIFFERENCES from netmeta without `correlated`, only for networks with `digits` other than \"all\" and a multi-arm study. What it says to the data as typed: `effects`: a misfit above its tol.multiarm = 0.001; `SEs`: a negative arm variance (also rounding noise around 0). If it is told to accept every misfit, its SEs are the same, but it weights the pairs of a study whose effects do not fit together, so the estimates differ (`agreement`, estOwn); and with arm variances of 0 it can divide by 0 (a study with the SEs .3 .5 .5 .4 .4 .5 for 1-2, 1-3, 1-4, 2-3, 2-4, 3-4: the variance of a comparison is infinite), which also changes the SEs. decomp.design(), with `correlated` too, gives a wrong tau2 within designs if a covariance in V is exactly 0 (the arm that it takes as the reference of a study has a variance of 0): it then adds tau2 as if the study were two. No network of this file has that."),
  oneDesign = "netmeta gives Q within and between only if there are two designs or more; here they always come from decomp.design(). With two treatments decomp.design() refuses: then Q within is Q total, and there is nothing between.")

# ---- netmeta reads its settings again for every number: 80% of its time. Here each setting is read once. The calculations are untouched ----
memoise_settings <- function() {
  old <- get("gs", asNamespace("meta")); seen <- new.env()
  new <- function(x = NULL, unname = NULL) {
    key <- paste(c(paste(x, collapse = ","), unname), collapse = "|")
    if (is.null(seen[[key]])) assign(key, list(old(x, unname)), envir = seen)
    seen[[key]][[1]]
  }
  for (p in intersect(c("meta", "netmeta", "metabook"), loadedNamespaces())) for (e in list(asNamespace(p), parent.env(asNamespace(p)))) if (exists("gs", envir = e, inherits = FALSE)) {
    locked <- bindingIsLocked("gs", e); if (locked) unlockBinding("gs", e)
    assign("gs", new, envir = e); if (locked) lockBinding("gs", e)
  }
}
quiet <- function(expr) { r <- NULL; utils::capture.output(r <- suppressWarnings(suppressMessages(expr))); r }
clean <- function(x) { x <- as.numeric(x); x[!is.finite(x)] <- NA; x }
vec <- function(x) base::I(clean(x))
off <- function(a, b, scale) { d <- abs(a - b) / scale; stop_if(!length(d) || anyNA(d), "a missing value in a comparison of two results"); max(d) }
stop_if <- function(bad, ...) if (!isFALSE(bad)) stop(..., call. = FALSE)       # also if it cannot be said (NA, nothing)

# ---- SMD: the only formula that is written down here ----
# Contrasts of arms 2, 3, ... with arm 1, standardised by one SD per study, and their covariance matrix (Gleser & Olkin 2009; large-sample variances as escalc()'s vtype = "LS").
# Checked for every study: two arms, escalc(measure = "SMD"); without the correction J, the TE and seTE of netmeta's pairwise() for all pairs of arms.
# AUDITED: V of standardised mean differences that share an arm, var = 1/ni + 1/n1 + gi^2/(2N), cov = 1/n1 + gi gj/(2N) (2026-12-30); Gleser & Olkin (2009) is canonical, checked below against the example on metafor's page; see docs/benchmark-data.md §"SMDs of a study with more than two arms"
smd_study <- function(mean, sd, n, corrected = TRUE) {
  N <- sum(n); m <- length(n)
  pooled <- sqrt(sum((n - 1) * sd^2) / (N - m))
  g <- (mean[-1] - mean[1]) / pooled * if (corrected) metafor:::cmicalc(N - m) else 1
  list(yi = g, V = diag(1 / n[-1], m - 1) + 1 / n[1] + outer(g, g) / (2 * N))
}
check_smd <- function() {                                                  # https://www.metafor-project.org/doku.php/analyses:gleser2009, Table 19.3, study 1 (printed values)
  s <- smd_study(c(-1.36, 7.87, 4.35), rep(4.2593, 3), c(25, 25, 22), corrected = FALSE)
  stop_if(any(abs(s$yi - c(2.167023, 1.340596)) > 5e-7) || any(abs(diag(s$V) - c(0.11261102, 0.09793508)) > 5e-9) || abs(s$V[1, 2] - 0.06017432) > 5e-9, "the covariance matrix of Gleser & Olkin's example is not reproduced")
}

# ---- From the arm data to contrasts with the first arm of each study ----
ARM <- c(OR = "PLO", RR = "PLN", RD = "PR", IRR = "IRLN", MD = "MN")
arm_values <- function(rows, type) {
  s <- factor(rows$study, unique(rows$study)); k <- nrow(rows); yi <- vi <- rep(NA_real_, k); zero <- leftOut <- list()
  for (l in levels(s)) {
    i <- which(s == l); r <- rows[i, ]
    if (type == "MD") e <- escalc("MN", mi = r$mean, sdi = r$sd, ni = r$n)
    else {
      full <- if (type == "IRR") rep(FALSE, length(i)) else r$events == r$n
      why <- if (type != "RD" && all(r$events == 0)) "events: none" else if (type == "OR" && all(full)) "events: all"
      if (!is.null(why)) { leftOut[[length(leftOut) + 1]] <- list(study = l, why = why); next }
      add <- if (any(r$events == 0 | full)) { zero[[length(zero) + 1]] <- l; .5 } else 0
      e <- if (type == "IRR") escalc("IRLN", xi = r$events, ti = r$time, add = add, to = "all") else escalc(ARM[[type]], xi = r$events, ni = r$n, add = add, to = "all")
    }
    yi[i] <- e$yi; vi[i] <- e$vi
    if (length(i) == 2) {                                                  # as escalc() for two arms
      two <- switch(type, MD = escalc("MD", m1i = r$mean[2], sd1i = r$sd[2], n1i = r$n[2], m2i = r$mean[1], sd2i = r$sd[1], n2i = r$n[1]),
        IRR = escalc("IRR", x1i = r$events[2], t1i = r$time[2], x2i = r$events[1], t2i = r$time[1]),
        escalc(type, ai = r$events[2], n1i = r$n[2], ci = r$events[1], n2i = r$n[1]))
      stop_if(off(yi[i[2]] - yi[i[1]], two$yi, sqrt(two$vi)) > 1e-12 || off(sum(vi[i]), two$vi, two$vi) > 1e-12, type, ", ", l, ": the arm values are not escalc()'s for two arms")
    }
  }
  list(yi = yi, vi = vi, zero = unlist(zero), leftOut = leftOut)
}
prepare <- function(rows, type) {
  if (type == "SMD") {
    s <- factor(rows$study, unique(rows$study)); used <- rep(TRUE, nrow(rows)); arms <- NULL
    blocks <- lapply(split(rows, s), function(r) {
      b <- smd_study(r$mean, r$sd, r$n)
      if (nrow(r) == 2) { e <- escalc("SMD", m1i = r$mean[2], sd1i = r$sd[2], n1i = r$n[2], m2i = r$mean[1], sd2i = r$sd[1], n2i = r$n[1]); stop_if(off(b$yi, e$yi, sqrt(e$vi)) > 1e-12 || off(b$V, e$vi, e$vi) > 1e-12, "SMD is not escalc()'s for two arms") }
      b
    })
  } else {
    arms <- arm_values(rows, type); used <- !is.na(arms$yi)
    d <- cbind(rows, yi = arms$yi, vi = arms$vi)[used, ]
    blocks <- lapply(split(d, factor(d$study, unique(d$study))), function(r) list(yi = r$yi[-1] - r$yi[1], V = diag(r$vi[-1], nrow(r) - 1) + r$vi[1]))
  }
  d <- rows[used, ]; study <- factor(d$study, unique(d$study)); trts <- sort(unique(d$treatment), method = "radix")
  list(rows = d, arms = arms, blocks = blocks, treatments = trts, sets = lapply(split(match(d$treatment, trts), study), identity), order = match(unique(d$treatment), trts))
}
# All comparisons of all studies, for netmeta: TE = treat1 minus treat2
code <- function(i) sprintf("t%02d", i)
comparisons <- function(p) do.call(rbind, lapply(seq_along(p$blocks), function(s) {
  b <- p$blocks[[s]]; t <- p$sets[[s]]; y <- c(0, b$yi); V <- rbind(0, cbind(0, b$V)); ij <- combn(length(t), 2)
  data.frame(study = sprintf("s%03d", s), t1 = code(t[ij[1, ]]), t2 = code(t[ij[2, ]]), TE = y[ij[1, ]] - y[ij[2, ]],
             seTE = sqrt(diag(V)[ij[1, ]] + diag(V)[ij[2, ]] - 2 * V[cbind(ij[1, ], ij[2, ])]))
}))

# rma.uni() without an intercept. metafor 5.2.1 subtracts the mean of y first, which changes the residuals (so QE and tau2) unless the columns of X can make a constant. y - Xb has the same
# residuals as y for every b, so b is chosen to make its mean 0; then nothing is subtracted. (Coefficients are never taken from here.)
rma_through_0 <- function(y, v, X, ...) {
  s <- if (abs(sum(y)) > 0) ifelse(X[, which.max(colSums(abs(X)))] < 0, -1, 1) else 1; y <- s * y; X <- s * X    # the sign of a transformed effect is arbitrary; this keeps the sums away from 0
  total <- colSums(X); y <- y - drop(X %*% total) * sum(y) / sum(total^2)
  quiet(rma.uni(y, v, mods = X, intercept = FALSE, ...))
}

# ---- tau2 from the likelihood of the untransformed data ----
own_tau2 <- function(y, V, B, X, typical) {
  at <- function(t2) {
    Mi <- chol2inv(chol(V + t2 * B)); A <- crossprod(X, Mi %*% X); P <- Mi - Mi %*% X %*% solve(A, crossprod(X, Mi)); Py <- drop(P %*% y)
    list(Q = sum(y * Py), REML = .5 * (sum(Py * (B %*% Py)) - sum(P * B)), ML = .5 * (sum(Py * (B %*% Py)) - sum(Mi * B)), ld = -as.numeric(determinant(Mi)$modulus), lA = as.numeric(determinant(A)$modulus))
  }
  grid <- c(0, typical * 10^seq(-9, 9, .1)); vals <- lapply(grid, at)
  highest <- function(m) {
    ll <- function(t2) { a <- at(t2); -.5 * (a$ld + a$Q + if (m == "REML") a$lA else 0) }
    s <- vapply(vals, `[[`, 0, m); up <- which(s[-length(s)] > 0 & s[-1] <= 0)
    tops <- c(if (s[1] <= 0) 0, vapply(up, function(i) uniroot(function(x) at(exp(x))[[m]], log(c(max(grid[i], 1e-12 * typical), grid[i + 1])), tol = 1e-14, maxiter = 500)$root, 0) |> exp())
    stop_if(s[length(s)] > 0, "tau2 is above the grid")
    l <- vapply(tops, ll, 0)
    list(tau2 = tops[which.max(l)], maxima = length(tops))
  }
  df <- length(y) - ncol(X)
  Q <- vapply(vals, `[[`, 0, "Q"); i <- which(Q > df)
  pm <- if (!length(i)) 0 else { i <- max(i); exp(uniroot(function(x) at(exp(x))$Q - df, log(c(max(grid[i], 1e-12 * typical), grid[i + 1])), tol = 1e-14, maxiter = 500)$root) }
  list(REML = highest("REML"), ML = highest("ML"), PM = list(tau2 = pm, maxima = 1))
}

# ---- Interval of tau2: Q-profile ----
LEVELS <- c("90" = .9, "95" = .95, "99" = .99)
# From confint() on the transformed data (fit), and from Q of the untransformed data, y ~ N(X theta, V + tau2 B). `tol` is absolute; the default (1.2e-4) and the largest tau2 (100) are no good for all scales
tau2_interval <- function(fit, y, V, B, X, name, tol = 1e-14) {
  Q <- function(t2) { r <- backsolve(chol(V + t2 * B), cbind(y, X), transpose = TRUE); sum(qr.resid(qr(r[, -1, drop = FALSE]), r[, 1])^2) }
  R <- chol(V); H <- qr.Q(qr(backsolve(R, X, transpose = TRUE))); BB <- backsolve(R, t(backsolve(R, B, transpose = TRUE)), transpose = TRUE)
  df <- length(y) - ncol(X); typical <- df / (sum(diag(BB)) - sum(H * (BB %*% H)))    # df / trace(P B)
  stop_if(off(fit$vt, typical, typical) > 1e-7, name, ": the typical variance"); worst <- 0; Q0 <- Q(0)
  root <- function(target) { if (Q0 <= target) return(0); hi <- log(typical); while (Q(exp(hi)) > target) hi <- hi + 2; lo <- hi - 2; while (Q(exp(lo)) < target) { lo <- lo - 2; if (lo < log(typical) - 40) return(0) }
    exp(uniroot(function(x) Q(exp(x)) - target, c(lo, hi), tol = 1e-13, maxiter = 500)$root) }
  o <- lapply(LEVELS, function(level) {
    ci <- quiet(confint(fit, level = 100 * level, control = list(tau2.min = 0, tau2.max = 1e8 * typical, tol = tol * typical, maxiter = 10000))); r <- unname(ci$random[, c("ci.lb", "ci.ub")])
    own <- c(root(qchisq((1 - level) / 2, df, lower.tail = FALSE)), root(qchisq((1 - level) / 2, df)))
    stop_if(anyNA(r) || ci$lb.sign == ">" || ci$ub.sign == ">" || ci$ci.null != (own[2] == 0), name, ": no limits of tau2")
    worst <<- max(worst, off(r[1, ], own, pmax(own, 1e-6 * typical)), off(r[3, ], 100 * own / (own + typical), 100)); list(tau2 = r[1, ], I2 = r[3, ])
  })
  list(interval = list(typical = typical, tau2 = lapply(o, function(l) vec(l$tau2)), I2 = lapply(o, function(l) vec(l$I2))), worst = worst)
}

# ---- Funnel plot and test of small-study effects ----
# n: netmeta() with the tau2 of REML; sets: the treatments of each study; order: the treatments in the order of the table. Codes of treatments are their positions
funnel_of <- function(n, dat, ij, pairs_k, sets, order, sm, name, splits) {
  first <- order[1]; rank <- match(seq_along(order), order); s_of <- function(x) as.integer(substring(x, 2)); worst <- c(centre = 0, test = 0)
  points <- function(...) {                                                  # as funnel() returns them: the treatment that comes first in ITS order minus the other
    pdf(NULL); on.exit(dev.off()); f <- quiet(funnel(n, pooled = "random", legend = FALSE, ...)); a <- s_of(f$treat1); b <- s_of(f$treat2)
    f <- data.frame(study = s_of(f$studlab), a, b, pair = match(paste(pmin(a, b), pmax(a, b)), paste(ij[, 1], ij[, 2])), x = f$TE.adj, se = f$seTE, centre = f$TE.direct); f[order(f$study, f$pair), ]
  }
  all <- points(order = code(rev(order))); ref <- points(order = code(first))
  # Is everything there, and turned as described?
  stop_if(nrow(all) != sum(choose(lengths(sets), 2)) || anyNA(all) || any(rank[all$a] < rank[all$b]) || any(ref$b != first), name, ": the points of funnel()")
  sub <- all[all$b == first, ]; stop_if(!identical(paste(sub$study, sub$a, sub$pair), paste(ref$study, ref$a, ref$pair)) || off(sub$x, ref$x, ref$se) > 1e-12, name, ": the points with the first treatment are not the same in both plots")
  # The centre: netsplit()'s direct estimate, and the mean with the weights 1/(se^2 + tau2)
  g <- ifelse(all$a == ij[all$pair, 1], 1, -1); y <- dat$TE * ifelse(rank[s_of(dat$t1)] > rank[s_of(dat$t2)], 1, -1); at <- match(paste(all$study, all$pair), paste(s_of(dat$study), match(paste(pmin(s_of(dat$t1), s_of(dat$t2)), pmax(s_of(dat$t1), s_of(dat$t2))), paste(ij[, 1], ij[, 2]))))
  w <- 1 / (dat$seTE[at]^2 + n$tau^2); mean <- ave(w * y[at], all$pair, FUN = sum) / ave(w, all$pair, FUN = sum)
  worst["centre"] <- max(off(all$centre, g * as.numeric(splits$REML$dir)[match(all$pair - 1, splits$direct)], all$se), off(all$x, y[at] - mean, all$se), off(all$se, dat$seTE[at], all$se))
  all$x[pairs_k[all$pair] == 1] <- 0; ref$x <- all$x[all$b == first]          # rounding noise of the difference of two equal numbers
  test <- function(d, ...) { r <- small_study_test(d$study, d$pair, d$x, d$se, name, d$a, d$b, n$tau^2); worst["test"] <<- max(worst["test"], r$worst); r$worst <- NULL
    if (!is.null(r[["p"]])) { m <- quiet(meta::metabias(n, pooled = "random", k.min = 3, ...)); r$netmetaP <- clean(m$pval)
      worst["test"] <<- max(worst["test"], off(m$pval, coef(summary(lm(I(x / se) ~ I(1 / se), d)))[1, 4], 1)) }
    r }
  list(funnel = list(study = base::I(all$study - 1), pair = base::I(all$pair - 1), x = vec(all$x), se = vec(all$se), tests = list(reference = test(ref, order = code(first)), all = test(all, order = code(rev(order))))), worst = worst)
}
# Egger's regression, z = x/se on 1/se, with CR2 and Satterthwaite's df: the intercept. Or the reason why there is no test
egger_cr2 <- function(study, x, p) { z <- x / attr(p, "se"); p <- as.numeric(p); f <- lm(z ~ p)
  as.numeric(as.data.frame(coef_test(f, vcovCR(f, cluster = study, type = "CR2"), test = "Satterthwaite"))[1, c("beta", "SE", "tstat", "df_Satt", "p_Satt")]) }
# Is |t| the same for any effects? For random values of the arms, centred like the points. The random numbers of the networks stay as they are
uninformative <- function(study, pair, a, b, se, tau2, name) {
  old <- get0(".Random.seed", globalenv()); on.exit(if (is.null(old)) rm(".Random.seed", envir = globalenv()) else assign(".Random.seed", old, globalenv())); set.seed(4711)
  w <- 1 / (se^2 + tau2); arms <- unique(c(paste(study, a), paste(study, b))); size <- tapply(se, study, mean)[sub(" .*", "", arms)]
  t <- replicate(4, { value <- setNames(rnorm(length(arms)) * size, arms); y <- unname(value[paste(study, a)] - value[paste(study, b)]); x <- y - ave(w * y, pair, FUN = sum) / ave(w, pair, FUN = sum)
    x[ave(study, pair, FUN = length) == 1] <- 0; abs(egger_cr2(study, x, structure(1 / se, se = se))[3]) })
  d <- max(abs(t - t[1])) / max(1, t[1]); stop_if(is.na(d) || d > 1e-9 && d < 1e-3, name, ": does the test depend on the effects? ", signif(d, 2)); structure(d <= 1e-9, t = t[1])
}
small_study_test <- function(study, pair, x, se, name, a, b, tau2) {
  p <- 1 / se / mean(1 / se); z <- x / se; k <- length(unique(study)); counts <- list(k = k, points = length(x)); no <- function(reason) c(counts, list(reason = reason, worst = 0))
  spread <- function(p) if (length(p)) diff(range(p)) / mean(p) else 0; without <- vapply(unique(study), function(s) spread(p[study != s]), 0)
  stop_if(any(c(spread(p), without) > 1e-12 & c(spread(p), without) < 1e-3), name, ": are the standard errors equal?")
  if (k < 3) return(no("few_studies"))
  if (max(abs(z)) < 1e-10) return(no("all_zero"))
  if (sum(tapply(study, pair, function(s) length(unique(s)) - 1)) == 1) return(no("one_difference"))      # from the structure, not from x
  if (spread(p) < 1e-12) return(no("equal_se"))
  if (min(without) < 1e-12) return(no("undetermined"))
  on_a_line <- sum(resid(lm(z ~ p))^2) < 1e-20 * sum(z^2); same <- uninformative(study, pair, a, b, se, tau2, name)
  if (same) { if (!on_a_line) stop_if(off(abs(egger_cr2(study, x, structure(p, se = se))[3]), attr(same, "t"), max(1, attr(same, "t"))) > 1e-9, name, ": uninformative, but t is another one"); return(no("uninformative")) }
  if (on_a_line) return(no("no_variance"))
  r <- egger_cr2(study, x, structure(p, se = se)); again <- egger_cr2(study, x, structure(1 / se, se = se)); stop_if(anyNA(r) || r[2] <= 0, name, ": no test")
  c(counts, list(est = r[1], se = r[2], t = r[3], df = r[4], p = r[5], worst = off(r, again, c(r[2], r[2], 1 + abs(r[3]), r[4], 1))))
}

# `one_difference`: the points have x = d w2/(w1 + w2) and -d w1/(w1 + w2) for one difference d, and 0. Other values of d must give the same |t|, df and p at the same tau2
check_one_difference <- function(r) {
  u <- r$funnel; study <- as.numeric(u$study); pair <- as.numeric(u$pair); x <- as.numeric(u$x); se <- as.numeric(u$se); keep <- (r$pairs$a == r$order[1] | r$pairs$b == r$order[1])[pair + 1]
  stop_if(!identical(u$tests$reference$reason, "one_difference"), "not a network with one difference"); study <- study[keep]; pair <- pair[keep]; x <- x[keep]; se <- se[keep]
  at <- which(pair == pair[duplicated(pair)]); stop_if(length(at) != 2, "not one difference"); w <- 1 / (se[at]^2 + r$fits$REML$tau2)
  test <- function(d) { new <- replace(0 * x, at, d * c(w[2], -w[1]) / sum(w)); list(x = new, r = egger_cr2(study, new, structure(1 / se, se = se))) }
  d <- x[at[1]] - x[at[2]]; now <- test(d); stop_if(off(now$x, x, se) > 1e-10, "one difference: these are not the points")
  max(vapply(c(-100, .01, 3) * d, function(e) { o <- test(e)$r; stop_if(off(o[1:2], c(e / d, abs(e / d)) * now$r[1:2], abs(e / d) * now$r[2]) > 1e-10, "one difference: the intercept is not proportional to it"); off(c(abs(o[3]), o[4:5]), c(abs(now$r[3]), now$r[4:5]), 1) }, 0))
}

# ---- Is there evidence from another design? ----
incidence <- function(sets, t) do.call(rbind, lapply(sets, function(s) { M <- matrix(0, length(s) - 1, t); for (j in seq_along(s)[-1]) { M[j - 1, s[j]] <- 1; M[j - 1, s[1]] <- -1 }; M }))
connected <- function(sets, pair, t) { if (!length(sets)) return(FALSE); M <- incidence(sets, t); e <- numeric(t); e[pair] <- c(1, -1); qr(rbind(M, e))$rank == qr(M)$rank }
has_test <- function(designs, a, b, t) {
  with_both <- which(vapply(designs, function(d) all(c(a, b) %in% d), TRUE))
  each <- vapply(with_both, function(i) any(combn(designs[[i]], 2, function(p) connected(designs[-i], p, t))), TRUE)
  stop_if(length(unique(each)) != 1, "the rule gives two answers for one comparison"); each[1]
}
has_test_blocks <- function(designs, a, b, t) {
  e <- unique(do.call(rbind, lapply(designs, function(d) t(combn(sort(d), 2))))); g <- igraph::graph_from_edgelist(e, directed = FALSE)
  block <- Filter(function(v) all(c(a, b) %in% v), lapply(igraph::biconnected_components(g)$components, as.integer))
  stop_if(length(block) != 1, "a comparison is not in one block")
  inside <- Filter(function(d) all(d %in% block[[1]]), designs)
  sum(lengths(inside) - 1) - (length(block[[1]]) - 1) > 0
}

# netmeta() with the comparisons of all studies. `multi`, only for reported effects: the rows of multi-arm studies, for which netmeta then takes the full covariance matrix
net_of <- function(dat, type, ...) {
  if (is.null(dat$multi)) quiet(netmeta(TE, seTE, t1, t2, study, data = dat, sm = type, reference.group = "", warn = FALSE, ...))
  else quiet(netmeta(TE, seTE, t1, t2, study, data = dat, sm = type, reference.group = "", warn = FALSE, correlated = multi, ...))
}
# All comparisons with direct evidence (`direct`: positions in ij), split by netsplit(): t01:t02 or t02:t01, in the order of ij
split_of <- function(m, ij, direct) {
  s <- quiet(netsplit(m, tol.direct = 0, baseline.reference = FALSE, reference.group = "")); at <- strsplit(s$comparison, ":", fixed = TRUE)
  a <- vapply(at, `[`, "", 1); b <- vapply(at, `[`, "", 2); row <- match(paste(code(ij[, 1]), code(ij[, 2])), ifelse(a < b, paste(a, b), paste(b, a))); g <- ifelse(a < b, 1, -1)[row]
  lapply(list(dir = g * s$direct.random$TE[row], seDir = s$direct.random$seTE[row], ind = g * s$indirect.random$TE[row], seInd = s$indirect.random$seTE[row],
              diff = g * s$compare.random$TE[row], seDiff = s$compare.random$seTE[row], z = g * s$compare.random$statistic[row], p = s$compare.random$p[row]), function(x) clean(x)[direct])
}

# ---- The analysis, from arm data or from reported effects. p: treatments, sets and blocks; dat: the same for netmeta; the results are added to `out` ----
solve_network <- function(name, type, p, dat, out) {
  t <- length(p$treatments)
  nc <- quiet(netconnection(dat$t1, dat$t2, dat$study))
  if (nc$n.subnets > 1) {
    D <- nc$D.matrix[code(seq_len(t)), code(seq_len(t))]                    # by name: netconnection() has an order of its own
    part <- function(i) base::I(p$treatments[is.finite(D[, i])])
    sub <- unique(lapply(seq_len(t), part)); stop_if(length(sub) != nc$n.subnets || !identical(sort(unlist(sub)), sort(p$treatments)) || !all(vapply(p$sets, function(d) any(vapply(sub, function(x) all(p$treatments[d] %in% x), TRUE)), TRUE)), name, ": the parts do not fit the studies"); out$parts <- sub
    return(out)
  }
  sets <- p$sets; X <- incidence(sets, t)[, -1, drop = FALSE]
  y <- unlist(lapply(p$blocks, `[[`, "yi"), use.names = FALSE); V <- as.matrix(bldiag(lapply(p$blocks, `[[`, "V"))); B <- as.matrix(bldiag(lapply(sets, function(s) diag(.5, length(s) - 1) + .5)))
  dimnames(V) <- dimnames(B) <- NULL
  long <- data.frame(y = y, study = rep(seq_along(sets), lengths(sets) - 1), arm = factor(unlist(lapply(sets, function(s) s[-1]))))
  df <- length(y) - (t - 1)
  # The transformed data, for rma.uni()
  L <- t(chol(B)); E <- eigen(forwardsolve(L, t(forwardsolve(L, V))), symmetric = TRUE); W <- crossprod(E$vectors, forwardsolve(L, diag(length(y))))
  z <- list(y = drop(W %*% y), v = E$values, X = W %*% X); stop_if(min(z$v) <= 0, name, ": V is not positive definite")
  uni <- function(..., X = z$X, tau2.known = 0) rma_through_0(z$y, z$v + tau2.known, X, ...)
  mv <- function(method, tau2, control = list()) quiet(rma.mv(y, V, mods = X, intercept = FALSE, random = ~ arm | study, struct = "CS", rho = .5, tau2 = tau2, method = method, data = long, control = control, sparse = FALSE))
  designs <- unique(lapply(sets, sort)); d_of <- vapply(sets, function(s) which(vapply(designs, identical, TRUE, sort(s))), 1L)
  out$k <- length(sets); out$effects <- length(y); out$df <- df
  out$designs <- lapply(seq_along(designs), function(i) list(treatments = base::I(designs[[i]] - 1), k = sum(d_of == i)))
  worst <- c(est = 0, se = 0, tau2 = 0, Q = 0)

  # tau2
  typical <- if (df > 0) { f <- uni(method = "DL"); f$vt } else median(z$v)
  if (df > 0) {
    own <- own_tau2(y, V, B, X, typical)
    control <- list(threshold = 1e-13 * typical, maxiter = 100000, stepadj = .5, tau2.max = 1e10 * typical, tol = 1e-14 * typical)
    tau2 <- lapply(setNames(METHODS, METHODS), function(m) {
      r <- tryCatch(uni(method = m, control = control)$tau2, error = function(e) NA)
      if (m == "DL") return(list(tau2 = r, from = "rma.uni"))
      o <- own[[m]]$tau2; o <- if (o < 1e-11 * typical) 0 else o
      ok <- !is.na(r) && abs(r - o) <= max(1e-7 * o, 1e-10 * typical)
      list(tau2 = if (!ok || o == 0) o else r, from = if (ok) "rma.uni" else "own", maxima = own[[m]]$maxima)
    })
  } else tau2 <- lapply(setNames(METHODS, METHODS), function(m) list(tau2 = 0, from = "df = 0"))

  # netmeta at each tau2; the same tau2 is calculated once
  nets <- list(); splits <- list()
  nma <- function(t2, ...) net_of(dat, type, tau.preset = sqrt(t2), ...)
  net_at <- function(t2) { key <- format(t2, digits = 17); if (is.null(nets[[key]])) nets[[key]] <<- nma(t2); nets[[key]] }
  ij <- t(combn(t, 2)); lookup <- function(M) M[cbind(code(ij[, 1]), code(ij[, 2]))]
  if (df > 0) {
    dl <- net_of(dat, type, method.tau = "DL")
    stop_if(off(dl$tau^2, tau2$DL$tau2, max(tau2$DL$tau2, 1e-4 * typical)) > 1e-6, name, ": tau2 (DL) of netmeta is ", dl$tau^2, ", rma.uni() gives ", tau2$DL$tau2)
    stop_if(dl$df.Q != df, name, ": df of netmeta")
    I2_dl <- 100 * clean(dl$I2); nets[[format(tau2$DL$tau2, digits = 17)]] <- dl
  }
  n0 <- net_at(tau2$DL$tau2); ref <- cbind(0, -diag(t - 1))                # comparisons j minus 0
  pair_L <- { M <- matrix(0, nrow(ij), t); M[cbind(seq_len(nrow(ij)), ij[, 1])] <- 1; M[cbind(seq_len(nrow(ij)), ij[, 2])] <- -1; M[, -1, drop = FALSE] }
  out$pairs <- list(a = base::I(ij[, 1] - 1), b = base::I(ij[, 2] - 1), k = base::I(as.integer(lookup(n0$A.matrix))))
  limits <- function(est, se, level, t2) {
    n <- meta::ci(est, se, level); o <- list(normal = list(vec(n$lower), vec(n$upper)))
    if (df > 0) { tt <- meta::ci(est, se, level, df); pi <- meta::ci(est, sqrt(se^2 + t2), level, df); o$t <- list(vec(tt$lower), vec(tt$upper)); o$prediction <- list(vec(pi$lower), vec(pi$upper)) }
    c(o, if (level == .95) c(list(p = vec(n$p)), if (df > 0) list(pT = vec(tt$p))))
  }

  # Which comparisons have a test?
  direct <- which(out$pairs$k > 0)
  tested <- vapply(direct, function(i) { a <- has_test(designs, ij[i, 1], ij[i, 2], t); stop_if(a != has_test_blocks(designs, ij[i, 1], ij[i, 2], t), name, ": the two rules for `tested` differ"); a }, TRUE)

  out$fits <- lapply(setNames(METHODS, METHODS), function(m) {
    t2 <- tau2[[m]]$tau2; r <- mv("ML", t2); est <- drop(pair_L %*% coef(r)); se <- sqrt(rowSums((pair_L %*% vcov(r)) * pair_L)); n <- net_at(t2)
    worst["est"] <<- max(worst["est"], off(lookup(n$TE.random), est, se)); worst["se"] <<- max(worst["se"], off(lookup(n$seTE.random), se, se))
    o <- list(tau2 = t2, tau2From = tau2[[m]]$from)
    if (isTRUE(tau2[[m]]$maxima > 1)) o$maxima <- tau2[[m]]$maxima
    if (df > 0) {
      o$I2 <- uni(method = "ML", tau2 = t2)$I2
      if (m == "DL") stop_if(abs(o$I2 - I2_dl) > 1e-6, name, ": I2 with DL is not netmeta's")
      if (m %in% c("REML", "ML")) {
        full <- tryCatch(mv(m, NA)$tau2, error = function(e) NA)              # with its default limits, as in netmeta; tighter ones often stop with "did not achieve convergence"
        gap <- abs(full - t2) / max(t2, 1e-3 * typical)
        if (is.na(gap) || gap > 1e-5) o$rmamv <- clean(full) else worst["tau2"] <<- max(worst["tau2"], gap)
      }
    }
    o$est <- vec(est); o$se <- vec(se)
    e1 <- -est[seq_len(t - 1)]; s1 <- se[seq_len(t - 1)]
    o$ci <- limits(e1, s1, .95, t2)
    for (x in list(c("normal", "random"), if (df > 0) c("prediction", "predict"))) if (!is.null(x)) worst["est"] <<- max(worst["est"], off(n[[paste0("lower.", x[2])]][-1, 1], o$ci[[x[1]]][[1]], s1), off(n[[paste0("upper.", x[2])]][-1, 1], o$ci[[x[1]]][[2]], s1))
    if (m == "REML") { o$ci90 <- limits(e1, s1, .9, t2); o$ci99 <- limits(e1, s1, .99, t2) }
    small <- netrank(n, small.values = "desirable")$ranking.random; large <- netrank(n, small.values = "undesirable")$ranking.random
    stop_if(off(small + large, 1, 1) > 1e-12, name, ": P-scores of small and large values do not add up to 1")
    o$pscore <- vec(small)
    if (m == "REML" && df > 0) {
      nt <- nma(t2, method.random.ci = "t-dist"); o$pscoreT <- vec(netrank(nt, small.values = "desirable")$ranking.random)
      worst["est"] <<- max(worst["est"], off(nt$lower.random[-1, 1], o$ci$t[[1]], s1), off(nt$pval.random[-1, 1], o$ci$pT, 1)); splits$t <<- split_of(nt, ij, direct)
    }
    if (m %in% c("REML", "DL")) splits[[m]] <<- split_of(n, ij, direct)
    o
  })

  # Q
  Q3 <- function(Q, df) list(Q = if (df == 0) 0 else Q, df = df, p = if (df == 0) NA else pchisq(Q, df, lower.tail = FALSE))
  Xd <- local({ cols <- cumsum(c(0, lengths(designs) - 1)); M <- matrix(0, length(y), max(cols)); r <- 0
    for (s in seq_along(sets)) { d <- designs[[d_of[s]]]; H <- incidence(list(match(sets[[s]], d)), length(d))[, -1, drop = FALSE]; M[r + seq_len(nrow(H)), cols[d_of[s]] + seq_len(ncol(H))] <- H; r <- r + nrow(H) }; M })
  within <- function(X, tau2) uni(method = "FE", X = W %*% X, tau2.known = tau2)$QE
  dfw <- length(y) - ncol(Xd); dfb <- df - dfw
  tau2w <- if (dfw > 0) uni(method = "DL", X = W %*% Xd)$tau2 else 0
  mine <- c(total = if (df > 0) within(X, 0) else 0, within = if (dfw > 0) within(Xd, 0) else 0, random = if (dfb > 0) within(X, tau2w) - (if (dfw > 0) within(Xd, tau2w) else 0) else 0)
  if (t > 2) {
    dd <- quiet(decomp.design(n0)); q <- dd$Q.decomp; same <- function(a, b) worst["Q"] <<- max(worst["Q"], off(a, b, max(mine["total"], 1)))
    stop_if(!identical(as.numeric(q$df), as.numeric(c(df, dfw, dfb))), name, ": df of decomp.design() are ", paste(q$df, collapse = " "))
    if (df > 0) same(q$Q[1], mine[["total"]]); if (dfw > 0) same(q$Q[2], mine[["within"]])
    Qi <- dd$Q.inc.random; tw <- Qi$tau.within^2; noisy <- dfw == 0 && dfb > 0 && !(tw <= 1e-9 * typical)
    if (dfw > 0) { stop_if(off(tw, tau2w, max(tau2w, 1e-4 * typical)) > 1e-6, name, ": tau2 within of netmeta is ", tw, ", rma.uni() gives ", tau2w); if (dfb > 0) same(Qi$Q, mine[["random"]]) }
    if (dfw > 0) out$Q <- list(total = Q3(q$Q[1], df), within = Q3(q$Q[2], dfw), between = Q3(max(0, q$Q[3]), dfb), random = c(Q3(Qi$Q, dfb), list(tau2 = tau2w)))
    else out$Q <- list(total = Q3(q$Q[1], df), within = Q3(0, 0), between = Q3(q$Q[3], dfb), random = c(Q3(mine[["random"]], dfb), list(tau2 = 0), if (noisy) list(noise = TRUE)))
  } else out$Q <- list(total = Q3(mine[["total"]], df), within = Q3(mine[["within"]], dfw), between = Q3(0, 0), random = c(Q3(0, 0), list(tau2 = tau2w)))

  # Direct against indirect
  s <- list(direct = base::I(direct - 1), tested = base::I(tested)); blank <- c("ind", "seInd", "diff", "seDiff", "z", "p")
  if (!is.null(splits$REML)) s$netmetaP <- vec(ifelse(tested, NA, splits$REML$p))
  for (m in c("REML", "DL")) {
    v <- splits[[m]]; if (m == "REML" && !is.null(splits$t)) v$pT <- splits$t$p
    none <- which(tested & is.na(v$p)); if (is.null(s$noIndirect)) s$noIndirect <- base::I(direct[none] - 1) else stop_if(!identical(as.numeric(s$noIndirect), as.numeric(direct[none] - 1)), name, ": `noIndirect` depends on tau2")
    share <- (out$fits[[m]]$se[direct] / v$seDir)^2; stop_if(any(abs(1 - share[none]) > 1e-10) || any((1 - share)[setdiff(which(tested), none)] < 1e-6), name, ": is there indirect evidence? 1 - share: ", paste(signif(1 - share[tested], 3), collapse = " "))
    v[intersect(c(blank, "pT"), names(v))] <- lapply(v[intersect(c(blank, "pT"), names(v))], function(x) { x[!tested] <- NA; x })
    s[[m]] <- lapply(v, vec)
  }
  out$splits <- s
  lapply(out$fits, function(f) stop_if(anyNA(unlist(f[c("tau2", "est", "se", "ci", "ci90", "ci99", "pscore", "pscoreT", if (df > 0) "I2")])), name, ": a missing value in the fits"))
  blank_ok <- !tested | (direct - 1) %in% s$noIndirect                     # missing exactly where there is no test
  for (m in c("REML", "DL")) for (v in names(s[[m]])) stop_if(!identical(is.na(as.numeric(s[[m]][[v]])), if (v %in% c("dir", "seDir")) rep(FALSE, length(direct)) else blank_ok), name, ": missing values in the splits, ", v)
  for (q in out$Q) stop_if(is.na(q$Q) || is.na(q$p) != (q$df == 0), name, ": a missing value in Q")

  # Interval of tau2 (from here on: nothing that changes the fields above)
  later <- c(interval = 0, centre = 0, test = 0)
  if (df > 0) { i <- tau2_interval(f, y, V, B, X, name); out$interval <- i$interval; later["interval"] <- i$worst }
  # Funnel plot
  order <- if (is.null(out$order)) p$order else as.numeric(out$order) + 1; if (is.null(out$order)) out$order <- base::I(order - 1)
  u <- funnel_of(net_at(out$fits$REML$tau2), dat, ij, out$pairs$k, sets, order, type, name, s); out$funnel <- u$funnel; later[c("centre", "test")] <- u$worst

  out$checks <- worst; out$later <- later
  out
}

# ---- One network and measure, from arm data ----
analyse <- function(net, type) {
  name <- paste(net$name, type)
  p <- prepare(net$rows, type); t <- length(p$treatments); out <- list(network = net$name, measure = type, treatments = base::I(p$treatments))
  if (!is.null(p$arms)) {
    out$arms <- list(yi = vec(p$arms$yi), vi = vec(p$arms$vi)); out$zero <- base::I(as.character(p$arms$zero)); out$leftOut <- p$arms$leftOut
  } else out$smd <- unname(Map(function(s, b) list(study = s, yi = vec(b$yi), V = lapply(seq_along(b$yi), function(i) vec(b$V[i, ]))), names(p$blocks), p$blocks))
  dat <- comparisons(p); out <- solve_network(name, type, p, dat, out); df <- out$df
  if (!is.null(out$parts)) return(out)

  # netmeta's own way from the arm data
  own_pairs <- function(all) {
    pw <- quiet(switch(type, OR = , RR = , RD = pairwise(treatment, event = events, n = n, studlab = study, data = net$rows, sm = type, allstudies = all),
      IRR = pairwise(treatment, event = events, time = time, studlab = study, data = net$rows, sm = type), pairwise(treatment, mean = mean, sd = sd, n = n, studlab = study, data = net$rows, sm = type)))
    data.frame(study = pw$studlab, t1 = pw$treat1, t2 = pw$treat2, TE = pw$TE, seTE = pw$seTE)
  }
  if (type %in% BINARY) {
    pw <- own_pairs(FALSE); gone <- Filter(function(s) all(is.na(pw$TE[pw$study == s])), unique(pw$study))
    stop_if(!setequal(gone, vapply(p$arms$leftOut, `[[`, "", "study")), name, ": netmeta leaves out ", paste(gone, collapse = ", "))
  }
  if (type == "SMD") {                                                     # netmeta: the same SD and variances, but Cohen's d (without J)
    q <- p; q$blocks <- lapply(split(net$rows, factor(net$rows$study, unique(net$rows$study))), function(r) smd_study(r$mean, r$sd, r$n, corrected = FALSE)); same_as <- comparisons(q)
  } else same_as <- dat
  pw <- own_pairs(TRUE); pw <- pw[pw$study %in% names(p$blocks), ]; key <- function(s, a, b) paste(s, pmin(a, b), pmax(a, b))
  sid <- setNames(sprintf("s%03d", seq_along(p$blocks)), names(p$blocks)); a <- code(match(pw$t1, p$treatments)); b <- code(match(pw$t2, p$treatments)); at <- match(key(sid[pw$study], a, b), key(dat$study, dat$t1, dat$t2))
  apart <- max(off(ifelse(a == dat$t1[at], 1, -1) * pw$TE, same_as$TE[at], same_as$seTE[at]), off(pw$seTE, same_as$seTE[at], same_as$seTE[at])); stop_if(anyNA(at), name, ": pairwise() has other comparisons")
  if (apart > 1e-9) stop_if(!(type %in% c("RR", "RD") && length(p$arms$zero)), name, ": pairwise() gives other effects or SEs, by ", signif(apart, 3))
  if (apart > 1e-9 || type == "SMD") {
    if (df > 0) { g <- quiet(netmeta(TE, seTE, t1, t2, study, data = data.frame(study = pw$study, t1 = a, t2 = b, TE = pw$TE, seTE = pw$seTE), sm = type, method.tau = "DL", reference.group = "", warn = FALSE, tol.multiarm = 1, tol.multiarm.se = 1))
      out$netmetaOwn <- list(tau2 = g$tau^2, est = vec(g$TE.random[-1, 1])) }
  }
  out
}

# ---- Reported effects: from the rows as typed to the effects and the covariance matrix of a study ----
RATIOS <- c("HR", "OR", "RR", "IRR")
REASONS <- c("effect outside CI", "SE and CI differ", "missing comparison", "SEs contradict each other")   # why a study is left out: the first one that applies
LIMITS <- list(zero = 1e-10, lambda = .25, eigen = .05, misfit = .15, se = .1)   # `about` says what they are
# Effect and SE of each row on the scale of the analysis. metafor's conv.wald() gets the SE from the 95% CI, with the normal distribution
read_effects <- function(rows, type) {
  tr <- if (type %in% RATIOS) log else identity; y <- tr(rows$effect); ci <- !is.na(rows$ci_lo); seCI <- rep(NA_real_, nrow(rows)); why <- rep(NA_character_, nrow(rows))
  stop_if(any(ci != !is.na(rows$ci_hi)) || any(is.na(rows$se) & !ci) || any(!is.finite(y)) || any(rows$se <= 0, na.rm = TRUE) || any(rows$ci_lo >= rows$ci_hi, na.rm = TRUE), "a row that cannot be read")
  if (any(ci)) seCI[ci] <- sqrt(as.data.frame(conv.wald(out = rows$effect[ci], ci.lb = rows$ci_lo[ci], ci.ub = rows$ci_hi[ci], transf = tr))$vi)
  both <- which(ci & !is.na(rows$se)); apart <- abs(seCI[both] / rows$se[both] - 1)
  stop_if(any(abs(apart - LIMITS$se) < .02), "an SE and a CI that differ by nearly 10%")
  why[both[apart > LIMITS$se]] <- "SE and CI differ"; why[ci & (rows$effect < rows$ci_lo | rows$effect > rows$ci_hi)] <- REASONS[1]
  list(yi = y, sei = ifelse(is.na(rows$se), seCI, rows$se), why = why)
}
# One study: a comparison of arm i with arm j per element (effect y, SE se). None of it uses the closed formulas for the arm effects and for V that are in the app
study_effects <- function(y, se, i, j) {
  m <- max(i, j); r <- seq_along(y); S <- se^2; stop_if(length(y) != choose(m, 2) || anyDuplicated(paste(pmin(i, j), pmax(i, j))), "a study without every pair")
  if (m == 2) return(list(arms = c(1, -1) * (if (i == 1) 1 else -1) * y / 2, yi = if (i == 1) -y else y, V = matrix(S), misfit = 0, used = TRUE))
  C <- matrix(0, length(y), m); C[cbind(r, i)] <- 1; C[cbind(r, j)] <- -1
  a <- c(0, unname(coef(lm(y ~ 0 + C[, -1])))); fit <- a[i] - a[j]             # the arm effects: least squares
  u <- which(upper.tri(diag(m - 1), diag = TRUE), arr.ind = TRUE); K <- C[, -1]   # V: the matrix with Var(contrast of i and j) = SE^2 for every pair, as many equations as elements
  V <- matrix(0, m - 1, m - 1); V[u] <- qr.solve(K[, u[, 1]] * K[, u[, 2]] * rep(ifelse(u[, 1] == u[, 2], 1, 2), each = length(y)), S); V[lower.tri(V)] <- t(V)[lower.tri(V)]
  o <- order(pmin(i, j), pmax(i, j)); theirs <- netmeta:::covar_study(S[o], "", TRUE)$Cov[seq_len(m - 1), seq_len(m - 1)]
  stop_if(off(V, theirs, max(S)) > 1e-12, "V is not that of netmeta's covar_study()")
  # Do the SEs fit together?
  v <- unname(coef(lm(S ~ 0 + abs(C)))); H <- contr.helmert(m); H <- sweep(H, 2, sqrt(colSums(H^2)), "/")    # H: orthonormal, and at right angles to the vector 1
  full <- matrix(0, m, m); full[cbind(i, j)] <- S; full <- full + t(full); e <- eigen(crossprod(H, -.5 * full %*% H), symmetric = TRUE, only.values = TRUE)$values
  zero <- min(v) / max(S); eig <- min(e) / mean(e); lambda <- NA
  if (zero > LIMITS$zero) { L <- t(chol(diag(v[-1]) + v[1])); lambda <- min(eigen(forwardsolve(L, t(forwardsolve(L, V))), symmetric = TRUE, only.values = TRUE)$values) }
  route <- if (isTRUE(lambda >= LIMITS$lambda)) "A" else if (eig >= LIMITS$eigen) "B" else "none"
  # How far is the nearest limit that decides something? Relative to the limit; for a variance of 0: is it 0 (rounding noise) or clearly not?
  near <- c(if (!is.na(lambda)) abs(lambda / LIMITS$lambda - 1), if (route != "A") abs(eig / LIMITS$eigen - 1)); noise <- abs(zero) > 1e-13 && abs(zero) < 1e-6
  stop_if(route != "none" && min(eigen(V, symmetric = TRUE, only.values = TRUE)$values) <= 0, "a study is used although V is not positive definite")
  list(arms = a - mean(a), yi = a[-1] - a[1], V = V, misfit = max(abs(y - fit) / se), used = route != "none", route = route, armVar = v, lambda = lambda, eigen = eig, near = if (noise) 0 else min(near))
}

# ---- One network of reported effects ----
# net$exact: typed with all digits. netmeta then gets the effects as typed and calculates with its arm variances, as for arm data. Otherwise it gets the fitted effects of a multi-arm study (netsplit() and
# decomp.design() read them pair by pair) and `correlated`; with the effects as typed, `correlated` must give the same network (checked below)
analyse_effects <- function(net) {
  name <- paste(net$name, net$measure); type <- net$measure; rows <- net$rows; e <- read_effects(rows, type); out <- net[c("name", "kind", "why", "source", "measure", "digits")]
  out$rows <- as.list(rows); out$input <- list(yi = vec(e$yi), sei = vec(e$sei)); studies <- list(); leftOut <- list(); near <- Inf; dat <- NULL
  for (s in unique(rows$study)) {
    at <- which(rows$study == s); a <- rows$treat1[at]; b <- rows$treat2[at]; arms <- unique(c(rbind(a, b))); i <- match(a, arms); j <- match(b, arms); m <- length(arms); pairs <- t(combn(m, 2))
    gone <- pairs[!(paste(pairs[, 1], pairs[, 2]) %in% paste(pmin(i, j), pmax(i, j))), , drop = FALSE]; bad <- at[!is.na(e$why[at])]
    leave <- function(why, ...) leftOut[[length(leftOut) + 1]] <<- list(study = s, why = why, ...)
    if (length(bad)) { why <- REASONS[min(match(e$why[bad], REASONS))]; leave(why, rows = base::I(bad[e$why[bad] == why] - 1)); next }
    if (nrow(gone)) { leave("missing comparison", missing = lapply(seq_len(nrow(gone)), function(g) arms[gone[g, ]])); next }
    f <- study_effects(e$yi[at], e$sei[at], i, j); rule <- if (m > 2) list(armVar = vec(f$armVar), lambda = clean(f$lambda), eigen = f$eigen)
    near <- min(near, f$near, if (m > 2) abs(f$misfit / LIMITS$misfit - 1))
    if (!f$used) { leave("SEs contradict each other", arms = arms, rule = rule); next }
    studies[[s]] <- c(list(study = s, arms = arms, effects = vec(f$arms), yi = base::I(f$yi), V = f$V, misfit = f$misfit), if (m > 2) list(route = f$route, rule = rule))
    dat <- rbind(dat, data.frame(study = s, a, b, typed = e$yi[at], TE = f$arms[i] - f$arms[j], seTE = e$sei[at], multi = m > 2))
  }
  stop_if(near < .02, name, ": a study is too near a limit, ", signif(near, 2))
  used <- names(studies); typed <- rows[rows$study %in% used, ]; trts <- sort(unique(c(typed$treat1, typed$treat2)), method = "radix")
  p <- list(treatments = trts, sets = lapply(studies, function(s) match(s$arms, trts)), blocks = lapply(studies, function(s) list(yi = as.numeric(s$yi), V = s$V)))
  out$leftOut <- leftOut; out$studies <- unname(lapply(studies, function(s) { s$V <- lapply(seq_len(nrow(s$V)), function(i) vec(s$V[i, ])); s$arms <- base::I(match(s$arms, trts) - 1); s }))
  out$treatments <- base::I(trts); out$order <- base::I(match(unique(c(rbind(typed$treat1, typed$treat2))), trts) - 1)
  dat <- data.frame(study = sprintf("s%03d", match(dat$study, used)), t1 = code(match(dat$a, trts)), t2 = code(match(dat$b, trts)), dat[c("typed", "TE", "seTE", "multi")])
  as_typed <- transform(dat, TE = typed); arm_variances <- as_typed[names(as_typed) != "multi"]
  out <- solve_network(name, type, p, if (net$exact) arm_variances else dat, out)
  out$near <- near; if (!is.null(out$parts)) return(out)
  # The other way through netmeta
  t2 <- out$fits$REML$tau2; f <- out$fits$REML; ij <- cbind(out$pairs$a, out$pairs$b) + 1; lookup <- function(M) M[cbind(code(ij[, 1]), code(ij[, 2]))]
  n <- net_of(as_typed, type, tau.preset = sqrt(t2), tol.multiarm = 1e6)
  out$checks[c("est", "se")] <- pmax(out$checks[c("est", "se")], c(off(lookup(n$TE.random), f$est, f$se), off(lookup(n$seTE.random), f$se, f$se)))
  stop_if(anyNA(unlist(lapply(out$fits, `[[`, "rmamv"))), name, ": rma.mv() does not converge")
  if (!net$exact && any(dat$multi)) {                                      # what netmeta says to the data as typed
    if (max(vapply(studies, `[[`, 0, "misfit")) > 1e-9 && out$df > 0) { r <- net_of(as_typed, type, method.tau = "REML", tol.multiarm = 1e6)$tau^2; stop_if(is.na(r), name, ": netmeta gives no tau2"); out$netmetaREML <- r
      stop_if(off(net_of(as_typed, type, method.tau = "DL", tol.multiarm = 1e6)$tau^2, out$fits$DL$tau2, max(out$fits$DL$tau2, 1e-6)) > 1e-6, name, ": tau2 (DL) from the effects as typed") }
    own <- tryCatch({ net_of(arm_variances, type, tau.preset = sqrt(t2)); NULL }, error = function(e) conditionMessage(e))
    out$netmetaRefuses <- base::I(as.character(c(if (any(grepl("inconsistent treatment estimates", own))) "effects", if (any(grepl("negative treatment arm variance", own))) "SEs"))); stop_if(length(own) && !length(out$netmetaRefuses), name, ": ", own)
  }
  out
}

# ---- netmeta(correlated = ) against rma.mv() and against ordinary netmeta: small random networks ----
# One network with 3 or 4 treatments, two or three multi-arm studies and three two-arm ones. digits: 12 significant ones, or 2 or 1 decimals. Heterogeneity 0 and .04
agreement <- function(seed) {
  set.seed(seed); digits <- c(12, 2, 1)[seed %% 3 + 1]; typed <- function(x) if (digits == 12) signif(x, 12) else round(x, digits); t <- sample(3:4, 1)
  sets <- c(list(sample(t, 3), sample(t, t)), if (t == 4) list(sample(t, 3)), lapply(seq_len(t - 1), function(i) sample(c(i, i + 1)))); theta <- rnorm(t, 0, .5); dat <- NULL; blocks <- list()
  for (s in seq_along(sets)) repeat {
    a <- sets[[s]]; m <- length(a); ij <- t(combn(m, 2)); i <- ij[, 1]; j <- ij[, 2]; v <- 10^runif(m, -.7, .7); v <- v / mean(v) * runif(1, .2, .6)^2 / 2
    e <- theta[a] + rnorm(m, 0, sqrt(v + .02)); y <- typed(e[i] - e[j]); se <- typed(sqrt(v[i] + v[j])); if (any(se == 0)) next
    f <- study_effects(y, se, i, j); if (!f$used) next
    blocks[[s]] <- f[c("yi", "V")]; dat <- rbind(dat, data.frame(study = sprintf("s%03d", s), t1 = code(a[i]), t2 = code(a[j]), TE = y, seTE = se, multi = m > 2, fit = f$arms[i] - f$arms[j], negative = m > 2 && min(f$armVar) < -1e-12)); break
  }
  y <- unlist(lapply(blocks, `[[`, "yi")); V <- as.matrix(bldiag(lapply(blocks, `[[`, "V"))); X <- incidence(sets, t)[, -1]; long <- data.frame(study = rep(seq_along(sets), lengths(sets) - 1), arm = factor(unlist(lapply(sets, `[`, -1))))
  P <- { ij <- t(combn(t, 2)); M <- matrix(0, nrow(ij), t); M[cbind(seq_len(nrow(ij)), ij[, 1])] <- 1; M[cbind(seq_len(nrow(ij)), ij[, 2])] <- -1; M[, -1] }; look <- function(M) M[cbind(code(ij[, 1]), code(ij[, 2]))]
  mv <- lapply(c(0, .04), function(t2) { r <- quiet(rma.mv(y, V, mods = X, intercept = FALSE, random = ~ arm | study, struct = "CS", rho = .5, tau2 = t2, method = "ML", data = long, sparse = FALSE)); list(est = drop(P %*% coef(r)), se = sqrt(rowSums((P %*% vcov(r)) * P))) })
  gap <- function(n) c(max(off(look(n$TE.common), mv[[1]]$est, mv[[1]]$se), off(look(n$TE.random), mv[[2]]$est, mv[[2]]$se)), max(off(look(n$seTE.common), mv[[1]]$se, mv[[1]]$se), off(look(n$seTE.random), mv[[2]]$se, mv[[2]]$se)))
  run <- function(dat) net_of(dat, "MD", tau.preset = .2, tol.multiarm = if (digits == 12) .001 else 1e6)
  with <- run(dat); without <- tryCatch(run(dat[names(dat) != "multi"]), error = function(e) if (grepl("negative treatment arm variance", conditionMessage(e))) NULL else stop(e))
  a <- gap(with); b <- if (is.null(without)) c(NA, NA) else gap(without); parts <- NA
  if (digits == 12) {                                                      # exact: everything that is taken from netmeta, both ways
    direct <- which(look(with$A.matrix) > 0); q <- lapply(list(with, without), decomp.design); s <- lapply(list(with, without), split_of, ij, direct); r <- lapply(list(with, without), function(n) netrank(n, small.values = "desirable")$ranking.random)
    unlike <- function(x, y) { stop_if(!identical(is.na(x), is.na(y)), "a value is missing in one of the two"); off(x[!is.na(x)], y[!is.na(y)], 1 + abs(y[!is.na(y)])) }
    parts <- max(unlike(r[[1]], r[[2]]), unlike(unlist(s[[1]]), unlist(s[[2]])), unlike(unlist(q[[1]]$Q.decomp), unlist(q[[2]]$Q.decomp)), unlike(unlist(q[[1]]$Q.inc.random), unlist(q[[2]]$Q.inc.random)))
  }
  data.frame(digits, est = a[1], se = a[2], refused = is.null(without), negative = any(dat$negative), estOwn = b[1], seOwn = b[2], parts, misfit = max(abs(dat$TE - dat$fit) / dat$seTE))
}

# ---- Networks ----
networks <- list()
add_network <- function(name, kind, why, rows, measures, source = NULL) {
  rows$study <- as.character(rows$study); rows$treatment <- as.character(rows$treatment); rownames(rows) <- NULL
  stop_if(anyDuplicated(rows[c("study", "treatment")]) > 0 || min(table(rows$study)) < 2, name, ": a treatment twice in a study, or a study with one arm")
  networks[[length(networks) + 1]] <<- list(name = name, kind = kind, why = why, source = source, measures = measures, rows = rows)
}
BINARY <- c("OR", "RR", "RD"); MEANS <- c("MD", "SMD")
wide <- function(d, study, columns) {                                      # columns: list(treatment = c("t1", "t2", "t3"), ...)
  r <- do.call(rbind, lapply(seq_along(columns[[1]]), function(a) data.frame(study = study, order = a, lapply(columns, function(cc) d[[cc[a]]]))))
  r <- r[order(match(r$study, unique(study)), r$order), ]; r$treatment <- trimws(r$treatment); r[!is.na(r$treatment) & r$treatment != "", names(r) != "order"]
}
published <- function() {
  d <- dat.senn2013; add_network("Senn 2013", "published", "Rücker & Schwarzer (2015), Table 3; two raw scales beside changes", data.frame(study = d$study, treatment = d$treatment, mean = d$mi, sd = d$sdi, n = d$ni), MEANS, "metadat dat.senn2013")
  three <- function(x) paste0(x, 1:3)
  d <- dat.stowe2010; add_network("Stowe 2010", "published", "Balduzzi et al. (2023), example 1", wide(d, d$study, list(treatment = three("t"), mean = three("y"), sd = three("sd"), n = three("n"))), MEANS, "metadat dat.stowe2010")
  d <- dat.franchini2012; add_network("Franchini 2012", "published", "few studies", wide(d, d$Study, list(treatment = three("Treatment"), mean = three("y"), sd = three("sd"), n = three("n"))), MEANS, "metadat dat.franchini2012 (netmeta: parkinson)")
  d <- dat.baker2009; add_network("Baker 2009", "published", "Balduzzi et al. (2023), example 3; one study in which everybody has the event", data.frame(study = paste(d$study, d$year), treatment = d$treatment, events = d$exac, n = d$total), BINARY, "metadat dat.baker2009")
  d <- dat.dogliotti2014; add_network("Dogliotti 2014", "published", "Balduzzi et al. (2023), example 2; one study without events", data.frame(study = d$study, treatment = d$treatment, events = d$stroke, n = d$total), BINARY, "metadat dat.dogliotti2014")
  d <- dat.dong2013; add_network("Dong 2013", "published", "rare events, studies without any", data.frame(study = d$id, treatment = d$treatment, events = d$death, n = d$randomized), BINARY, "metadat dat.dong2013")
  d <- dat.gurusamy2011; add_network("Gurusamy 2011", "published", "rare events; a treatment that is only in a study without events", data.frame(study = d$study, treatment = d$treatment, events = d$death, n = d$n), BINARY, "metadat dat.gurusamy2011")
  d <- dat.hasselblad1998; add_network("Hasselblad 1998", "published", "large heterogeneity", data.frame(study = d$study, treatment = d$trt, events = d$xi, n = d$ni), BINARY, "metadat dat.hasselblad1998 (netmeta: smokingcessation)")
  d <- dat.pagliaro1992; add_network("Pagliaro 1992", "published", "three treatments", data.frame(study = d$study, treatment = d$trt, events = d$xi, n = d$ni), BINARY, "metadat dat.pagliaro1992")
  d <- dat.woods2010; add_network("Woods 2010", "published", "three studies, one with four arms", data.frame(study = d$author, treatment = d$treatment, events = d$r, n = d$N), BINARY, "metadat dat.woods2010")
  d <- dat.linde2015; add_network("Linde 2015", "published", "depression, response", local({ r <- wide(d, paste(d$id, d$author, d$year), list(treatment = three("treatment"), events = three("resp"), n = three("n"))); r[!is.na(r$events), ] }), BINARY, "metadat dat.linde2015")
  d <- dat.linde2016; add_network("Linde 2016", "published", "22 treatments", data.frame(study = d$id, treatment = d$int, events = d$resp, n = d$n), "OR", "metadat dat.linde2016")
  data(dietaryfat, package = "netmeta", envir = environment()); d <- dietaryfat
  add_network("dietaryfat", "published", "events and person-years", wide(d, d$ID, list(treatment = three("treat"), events = three("d"), time = three("years"))), "IRR", "netmeta dietaryfat")
}

# Data for given designs. `spread`: the SDs (MD) or the sizes of the arms differ by up to this power of 10; tau: heterogeneity
make <- function(sets, type, tau, spread = .5, base = NULL) {
  trts <- sort(unique(unlist(sets))); theta <- setNames(round(rnorm(length(trts), 0, .5), 2), trts)
  do.call(rbind, lapply(seq_along(sets), function(s) {
    a <- sets[[s]]; m <- length(a); e <- theta[a] + rnorm(m, 0, tau / sqrt(2)); n <- pmax(4, round(10^runif(m, 1.6 - spread / 2, 1.6 + spread / 2)))
    r <- data.frame(study = paste("Study", s), treatment = a)
    if (type == "MD") { sd <- signif(10^runif(m, -spread, spread), 3); r$mean <- signif(rnorm(1) + e + rnorm(m, 0, sd / sqrt(n)), 6); r$sd <- sd; r$n <- n }
    else if (type == "SMD") { sd <- 10^runif(1, -1, 2); r$mean <- signif(sd * (rnorm(1) + e + rnorm(m) / sqrt(n)), 6); r$sd <- signif(sd * runif(m, .8, 1.25), 4); r$n <- n }
    else if (type == "IRR") { r$time <- signif(n * 10^runif(m, 0, spread), 4); r$events <- rpois(m, r$time * exp((if (is.null(base)) -1.5 else base) + rnorm(1, 0, .4) + e)) }
    else { r$events <- rbinom(m, n, plogis((if (is.null(base)) runif(1, -2, 1) else base) + e)); r$n <- n }
    r
  }))
}
times <- function(...) { a <- list(...); unlist(lapply(a, function(x) rep(list(x[[1]]), x[[2]])), recursive = FALSE) }
S <- function(x) strsplit(x, "")[[1]]                                      # "ABC": the arms A, B and C
special <- function() {
  sp <- function(name, why, sets, measures = "MD", type = measures[1], tau = .3, ...) add_network(name, "special", why, make(sets, type, tau, ...), measures)
  tri <- S("ABC")
  sp("one design", "only three-arm studies of one design: no test anywhere, although netmeta gives numbers", times(list(tri, 6)), MEANS)
  sp("one design, four arms", "only four-arm studies of one design", times(list(S("BDAC"), 5)), "OR")
  sp("triangle beside a loop", "a three-arm block (A, B, C) that shares only treatment C with a loop (C, D, E) of two-arm studies: tests in the loop, none in the block", times(list(tri, 4), list(S("CD"), 3), list(S("DE"), 2), list(S("EC"), 3)), c("MD", "SMD"))
  sp("triangle beside a loop, binary", "the same with counts", times(list(S("BCA"), 5), list(S("CD"), 3), list(S("ED"), 3), list(S("EC"), 2)), BINARY)
  sp("two triangles", "two three-arm blocks that share one treatment: no test anywhere, two designs", times(list(tri, 3), list(S("CDE"), 3)))
  sp("triangle between two loops", "a three-arm design whose treatments A and C each belong to a loop of their own (A, F, G and C, D, E): the block itself has no test", times(list(tri, 3), list(S("CD"), 2), list(S("DE"), 2), list(S("CE"), 2), list(S("AF"), 2), list(S("FG"), 2), list(S("AG"), 2)))
  sp("triangle with one two-arm design", "A-B is compared in three-arm and in two-arm studies, so also A-C and B-C have a test, although C is only in three-arm studies (König et al. 2013, section 3.4.2)", times(list(tri, 3), list(S("AB"), 4)), MEANS)
  sp("multi-arm studies of several designs", "no two-arm study", times(list(tri, 2), list(S("BCD"), 2), list(S("ADE"), 2), list(S("ABCE"), 1)), "OR")
  sp("treatment only in a multi-arm study", "similar to the example of Dias et al. (2010), where treatment 4 is only in one three-arm study: here it is only in one four-arm study", times(list(S("1234"), 1), list(S("12"), 3), list(S("13"), 3), list(S("23"), 2)), "OR")
  sp("star", "a tree: every treatment against A, no loop and no test", times(list(S("AB"), 4), list(S("AC"), 3), list(S("AD"), 2), list(S("AE"), 1)), c("MD", "SMD"))
  sp("chain", "a tree without a common comparator", times(list(S("AB"), 2), list(S("CB"), 3), list(S("DC"), 2)), "IRR")
  sp("tree with a triangle", "a three-arm design with two branches: no test", times(list(tri, 2), list(S("CD"), 2), list(S("BE"), 3)), "OR")
  sp("tree, one study each", "df = 0: tau2 = 0, no Q test, no prediction interval", times(list(S("AB"), 1), list(S("AC"), 1), list(S("CD"), 1)), MEANS)
  sp("one study, four arms", "df = 0 from one study", list(S("CABD")), MEANS)
  sp("three-arm study with a branch", "df = 0 with a multi-arm study", list(tri, S("CD")), "OR")
  sp("loop, one study each", "df = 1, all between designs: tau2 within designs is 0/0", list(S("AB"), S("BC"), S("CA")), MEANS)
  sp("two loops, one study each", "df = 2, all between designs, one design with three arms", list(tri, S("BD"), S("CD"), S("AD")), "OR")
  sp("no heterogeneity", "generated without heterogeneity: tau2 = 0 with DL and PM, small with REML and ML", times(list(S("AB"), 5), list(S("BC"), 5), list(S("AC"), 4), list(tri, 2)), "MD", tau = 0, spread = .3)
  sp("two treatments", "an ordinary meta-analysis", times(list(S("AB"), 5), list(S("BA"), 2)), "OR")
  sp("one long loop", "six treatments in a ring", times(list(S("AB"), 2), list(S("BC"), 2), list(S("CD"), 2), list(S("DE"), 2), list(S("EF"), 2), list(S("FA"), 2)))
  sp("zero cells", "rare events: studies with zero cells, with three arms too", times(list(tri, 4), list(S("AB"), 5), list(S("BD"), 4), list(S("AD"), 4)), BINARY, base = -3.6)
  sp("only events", "frequent events: arms in which everybody has the event", times(list(tri, 3), list(S("AB"), 5), list(S("CD"), 4), list(S("AD"), 3)), BINARY, base = 3)
  sp("zero cells, person-time", "arms and whole studies without events", times(list(tri, 3), list(S("AB"), 5), list(S("CD"), 4), list(S("AD"), 3)), "IRR", base = -4.5)
  sp("two parts", "A, B and C are never compared with D and E: no results", times(list(S("AB"), 2), list(S("BC"), 2), list(S("DE"), 2)))
  broken <- make(times(list(S("AB"), 3), list(S("BC"), 1), list(S("CD"), 2)), "OR", .2, base = 0); broken$events[broken$study == "Study 4"] <- 0
  add_network("two parts without the study without events", "special", "connected as typed, but the only study that compares B and C has no events: left out for OR and RR, not for RD", broken, BINARY)
}
random_sets <- function(t, k) {                                            # connected: every treatment but the first is compared with an earlier one once
  trts <- LETTERS[seq_len(t)]
  first <- lapply(2:t, function(i) sample(c(trts[i], trts[sample.int(i - 1, 1)])))
  sample(c(first, replicate(max(0, k - t + 1), sample(trts, min(t, sample(c(2, 2, 2, 3, 4), 1))), simplify = FALSE)))
}
random <- function() {
  plan <- list(MD = 9, SMD = 5, OR = 6, RR = 3, RD = 3, IRR = 4)
  for (type in names(plan)) for (i in seq_len(plan[[type]])) {
    t <- sample(4:8, 1); k <- t + sample(3:12, 1); spread <- if (type %in% MEANS) c(.3, 1, 2)[(i - 1) %% 3 + 1] else c(.6, 1.5)[(i - 1) %% 2 + 1]; tau <- c(.1, .4, 1)[(i %/% 2) %% 3 + 1]
    add_network(paste("random", type, i), "random", paste0(t, " treatments, ", k, " studies", if (spread >= 1.5) ", very unequal variances" else if (spread == 1) ", unequal variances", ", tau ", tau), make(random_sets(t, k), type, tau, spread), type)
  }
  # The restricted likelihood can have two maxima: these seeds (found by trying 2,400) give such data; checked below
  for (seed in c(683, 783, 960, 1736, 1952)) {
    set.seed(seed); t <- sample(3:5, 1)
    add_network(paste("two maxima", seed), "random", "the restricted likelihood has two maxima; tau2 is the highest", make(random_sets(t, t + sample(1:4, 1)), "MD", .5, 1.5), "MD")
  }
}

# ---- Networks of reported effects ----
effect_networks <- list()
add_effects <- function(name, kind, why, rows, measure, digits, source = NULL) {
  rownames(rows) <- NULL; rows <- rows[c("study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se")]; stop_if(name %in% vapply(effect_networks, `[[`, "", "name"), name, ": twice")
  effect_networks[[length(effect_networks) + 1]] <<- list(name = name, kind = kind, why = why, source = source, measure = measure, digits = digits, exact = digits == "all", rows = rows)
}
# Rows as somebody types them. d: study, treat1, treat2, y and s on the scale of the analysis; form: "se", "ci", "both" or "any" (one of the three for each study)
type_rows <- function(d, measure, digits, form) {
  r <- if (digits == "all") function(x) signif(x, 12) else function(x) round(x, digits); to <- if (measure %in% RATIOS) exp else identity; z <- qnorm(.975)
  f <- if (form == "any") c("se", "ci", "both")[match(d$study, unique(d$study)) %% 3 + 1] else rep(form, nrow(d)); no <- function(x, gone) ifelse(gone, NA, x)
  data.frame(study = d$study, treat1 = d$treat1, treat2 = d$treat2, effect = r(to(d$y)), ci_lo = no(r(to(d$y - z * d$s)), f == "se"), ci_hi = no(r(to(d$y + z * d$s)), f == "se"), se = no(r(d$s), f == "ci"))
}
# Studies of given designs. size: the range of the SE of an effect; spread: the variances of the arms of a study differ by up to this power of 10. Every row in a random direction, all rows in a random order
make_effects <- function(sets, tau, size = c(.15, .5), spread = 1, shuffle = TRUE) {
  trts <- sort(unique(unlist(sets))); theta <- setNames(rnorm(length(trts), 0, .4), trts)
  d <- do.call(rbind, lapply(seq_along(sets), function(s) {
    a <- sets[[s]]; m <- length(a); v <- 10^runif(m, -spread / 2, spread / 2); v <- v / mean(v) * exp(runif(1, log(size[1]), log(size[2])))^2 / 2; e <- theta[a] + rnorm(m, 0, tau / sqrt(2)) + rnorm(m, 0, sqrt(v))
    ij <- t(combn(m, 2)); turn <- shuffle & runif(nrow(ij)) < .5; i <- ifelse(turn, ij[, 2], ij[, 1]); j <- ifelse(turn, ij[, 1], ij[, 2])
    data.frame(study = paste("Study", s), treat1 = a[i], treat2 = a[j], y = unname(e[i] - e[j]), s = sqrt(v[i] + v[j]))
  }))
  if (shuffle) d[sample(nrow(d)), ] else d
}
effects <- function() {
  # Published
  data(Senn2013, package = "netmeta", envir = environment()); d <- Senn2013
  add_effects("Senn 2013", "published", "the contrasts of netmeta's own example, with a three-arm study (Willms 1999)", data.frame(study = d$studlab, treat1 = d$treat1.long, treat2 = d$treat2.long, effect = d$TE, ci_lo = NA, ci_hi = NA, se = d$seTE), "MD", "all", "netmeta Senn2013")
  data(Linde2016, package = "netmeta", envir = environment()); d <- Linde2016
  add_effects("Linde 2016", "published", "22 treatments, log odds ratios with SEs", data.frame(study = paste(d$id, d$author, d$year), treat1 = d$treat1, treat2 = d$treat2, effect = signif(exp(d$lnOR), 12), ci_lo = NA, ci_hi = NA, se = signif(d$selnOR, 12)), "OR", "all", "netmeta Linde2016")
  d <- dat.steurer2006
  add_effects("Steurer 2006", "published", "hazard ratios with CI and SE, two treatments: an ordinary meta-analysis", data.frame(study = paste(d$author, d$year), treat1 = "Purine antagonist", treat2 = "Alkylator-based", effect = d$HR, ci_lo = d$lowHR, ci_hi = d$uppHR, se = d$selnHR), "HR", 4, "metadat dat.steurer2006")
  # Published arm data, as an article would report their effects: escalc(), rounded
  printed <- function(from, measure, digits, form, why) {
    net <- Filter(function(n) n$name == from, networks)[[1]]; p <- prepare(net$rows, measure); d <- comparisons(p); name <- function(x) p$treatments[as.integer(substring(x, 2))]
    add_effects(paste0(from, ", ", if (form == "ci") "CI" else "SE"), "published", paste0(why, "; calculated from the arm data and rounded"), type_rows(data.frame(study = names(p$blocks)[as.integer(substring(d$study, 2))], treat1 = name(d$t1), treat2 = name(d$t2), y = d$TE, s = d$seTE), measure, digits, form), measure, digits, net$source)
  }
  printed("Woods 2010", "OR", 2, "ci", "three studies, one with four arms"); printed("Dogliotti 2014", "RR", 2, "ci", "ratios with wide and narrow CIs"); printed("Stowe 2010", "MD", 2, "se", "three-arm studies")
  printed("Franchini 2012", "SMD", 2, "ci", "few studies"); printed("dietaryfat", "IRR", 3, "ci", "very different sizes"); printed("Pagliaro 1992", "RD", 3, "se", "three treatments")

  # Special and random
  set.seed(20270101); tri <- S("ABC"); sp <- function(name, why, sets, measure, digits, form, kind = "special", tau = .2, ...) add_effects(name, kind, why, type_rows(make_effects(sets, tau, ...), measure, digits, form), measure, digits)
  mixed <- c(times(list(tri, 2), list(S("ABD"), 1), list(S("BCDE"), 2), list(S("AB"), 2), list(S("CE"), 2), list(S("DA"), 2)))
  sp("hazard ratios, all digits", "SEs; two to four arms", mixed, "HR", "all", "se", "random")
  first <- effect_networks[[length(effect_networks)]]$rows; turned <- first[rev(seq_len(nrow(first))), ]; i <- seq_len(nrow(turned)) %% 2 == 0
  turned[i, c("treat1", "treat2")] <- turned[i, c("treat2", "treat1")]; turned$effect[i] <- signif(1 / turned$effect[i], 12)
  add_effects("hazard ratios, other order and directions", "random", "the network before, with its rows in the reverse order and every second one turned round: the same results", turned, "HR", "all")
  sp("hazard ratios, two decimals", "SE, CI or both", mixed, "HR", 2, "any", "random")
  d <- make_effects(c(list(S("ZMAQ")), times(list(S("ZM"), 2), list(S("QZ"), 2), list(S("AM"), 2), list(S("ZQA"), 1))), .2, shuffle = FALSE)
  add_effects("treatments not in alphabetical order", "special", "the first treatment of the table is the last of the alphabet, and the rows of the multi-arm studies are in order", type_rows(d, "HR", 2, "ci"), "HR", 2)
  sp("odds ratios, one decimal", "CIs rounded to one decimal", mixed, "OR", 1, "ci", "random", size = c(.2, .5))
  sp("one decimal", "effects and SEs rounded to one decimal: misfits up to 0.125, no negative arm variance", c(mixed, list(S("ACDE")), list(S("ACE"))), "MD", 1, "se", "random", size = c(.25, .7), spread = 1.4)
  sp("one decimal, other data", "the same with other data, and a negative arm variance", c(mixed, list(S("ABDE")), list(S("BDE"))), "SMD", 1, "se", "random", size = c(.25, .7), spread = 1.4)
  sp("very unequal variances", "the variances of the arms differ up to 10,000 times: used by route A only", mixed, "MD", "all", "se", "random", spread = 4)
  sp("five arms", "studies with five and three arms, two decimals", c(list(S("ACBED")), times(list(tri, 2), list(S("DE"), 2), list(S("AE"), 2))), "RR", 2, "se")
  sp("only two-arm studies", "no multi-arm study, CIs with two decimals", times(list(S("AB"), 3), list(S("BC"), 3), list(S("CD"), 2), list(S("AD"), 2)), "IRR", 2, "ci")
  sp("loop, one study each", "df = 1, all between designs", list(S("AB"), S("BC"), S("CA")), "HR", 2, "ci")
  sp("df = 0", "a three-arm study with a branch", list(tri, S("CD")), "HR", 2, "ci")
  sp("one design", "only three-arm studies of one design: no test of direct against indirect evidence", times(list(tri, 5)), "RD", 3, "se", size = c(.05, .2), tau = .05)

  set.seed(8); sp("one decimal, large misfits", "effects and SEs rounded to one decimal, with misfits above 0.15 and a four-arm study with a negative arm variance that is used", c(mixed, list(S("ACDE"))), "HR", 1, "se", "random", size = c(.2, .5), spread = 1.4)

  # Typed by hand
  h <- function(...) { d <- data.frame(...); d }; row <- function(study, treat1, treat2, effect, se = NA, ci_lo = NA, ci_hi = NA) h(study = study, treat1 = treat1, treat2 = treat2, effect = effect, ci_lo = ci_lo, ci_hi = ci_hi, se = se)
  four <- c("A", "A", "A", "B", "B", "C"); four2 <- c("B", "C", "D", "C", "D", "D"); cycle <- function(study, effect, se) row(study, c("A", "B", "C"), c("B", "C", "A"), effect, se)
  base <- rbind(row("Good 1", "A", "B", .8, .21), row("Good 2", "B", "C", 1.1, .18), row("Good 3", "A", "C", .7, .25), row("Good 4", "B", "A", 1.4, .3), row("Good 5", "C", "D", .9, .2), row("Good 6", "D", "A", 1.3, .24))
  add_effects("studies left out", "special", "studies for each reason to leave a study out, and one with three faults (the first reason counts); treatments F and G are only in such studies. Good 7: SE and CI differ by less than 10%", rbind(base, row("Good 7", "B", "D", .76, .2, .52, 1.13), cycle("Good 8", c(.8, 1.1, 1.14), c(.21, .2, .24)),
    row("One pair missing", c("A", "C"), c("B", "B"), c(.8, .9), .2), row("Two pairs missing", c("A", "F", "C", "F"), c("B", "B", "D", "A"), c(.9, 1.2, .8, .7), .25),
    row("SE and CI differ", "A", "B", .8, .2, .44, 1.44), row("Outside its CI", c("A", "B", "C"), c("B", "C", "A"), c(1.1, 2.9, .8), c(.2, .2, .2), c(NA, .6, NA), c(NA, 1.31, NA)), row("Outside its CI, two arms", "A", "G", 1.8, .2, 1.1, 1.75), row("Outside its CI, no SE", "A", "B", 8, NA, .6, 1.1),
    row("Three faults", c("A", "B"), c("B", "C"), c(.8, 2.9), .2, c(.44, .6), c(1.44, 1.31)),
    row("SEs, four arms", four, four2, c(.8, .9, 1.1, 1.13, 1.38, 1.22), c(.2, .29, .2, .2, .29, .2)), cycle("SEs, three arms", c(.8, 1.1, 1.14), c(.1, .1, .5)), row("SEs, an arm variance of 0", four, four2, 1, c(.1, .2, .1, .1, .1, .1))), "HR", 2)
  add_effects("the limits of the rule", "special", "an arm variance of exactly 0 (SEs .3, .4 and .5) and a small negative one, both used by route B only; consistent SEs of very different arms, used by route A only; and four arms with SEs 1 and 1.41, nearly singular: left out", rbind(base,
    row("Zero", c("C", "C", "A"), c("A", "B", "B"), c(-.2, .1, .3), c(.3, .4, .5)), cycle("Negative", c(.1, .2, -.3), c(.1, .15, .1)), row("Very unequal", c("B", "D", "C"), c("C", "B", "D"), c(.3, -.1, -.2), signif(sqrt(c(.0002, .2501, .2501)), 12)),
    row("Square", four, four2, c(.1, .2, .1, .1, 0, -.1), c(1, 1.41, 1, 1, 1.41, 1))), "MD", 2)
  five <- t(combn(5, 2)); arm <- c(0, .1, -.2, .3, -.1); near <- function(study, se) { at <- if (length(se) == 6) t(combn(4, 2)) else five; row(study, LETTERS[at[, 1]], LETTERS[at[, 2]], round(arm[at[, 1]] - arm[at[, 2]], 1), se) }
  add_effects("near the limits of the rule", "special", "SEs found by trying random ones: a study on either side of each limit, with four and (lambda) with five arms. lambda is 0.267 and 0.258 for those used by A, 0.242 and 0.242 for those left out, all four with eigen below 0.05; eigen is 0.052 for the one used by B and 0.046 for the one left out, both with a negative arm variance",
    rbind(base, near("lambda above, 4 arms", c(.9, .2, 1, .9, 1.2, 1)), near("lambda below, 4 arms", c(.5, .6, .9, .2, .8, .7)), near("lambda above, 5 arms", c(.8, .8, 1.2, 1.1, .2, .9, 1, .9, 1, 1.2)), near("lambda below, 5 arms", c(.9, .9, .2, .2, 1.3, .9, 1, .9, .8, .2)),
      near("eigen above", c(.8, .7, .6, .5, .4, .2)), near("eigen below", c(.6, .1, .2, .6, .7, .2))), "MD", 2)
  add_effects("a typing error", "special", "one effect of a three-arm study has the wrong sign: a large misfit, but the study is used", rbind(base, cycle("Wrong sign", c(.3, .2, .5), c(.2, .25, .22)), cycle("Fits", c(.3, .2, -.5), c(.2, .25, .22))), "MD", 2)
  add_effects("two parts", "special", "A, B and C are never compared with D and E", rbind(base[1:4, ], row("Other", "D", "E", 1.2, .2)), "HR", 2)
  add_effects("two parts without the study left out", "special", "connected as typed, but the only study that compares C and D is left out", rbind(base[1:4, ], row("Left out", c("C", "C"), c("D", "E"), 1.1, .2), row("Other", "D", "E", 1.2, .2, .81, 1.78)), "HR", 2)
}

# For the test of small-study effects: a network for each reason that no other network gives
funnel_cases <- function() {
  add <- function(name, why, a, b, effect, se = NA, ci_lo = NA, ci_hi = NA, study = paste("Study", seq_along(effect))) add_effects(name, "special", why, data.frame(study = study, treat1 = b, treat2 = a, effect = effect, ci_lo = ci_lo, ci_hi = ci_hi, se = se), "MD", 2)
  y <- c(.1, .5, .3, .7, .2, .6)
  add("equal SEs", "intercept and slope cannot be told apart", "A", rep(c("B", "C"), each = 3), y, .2)
  half <- c(.35, .36, .41); lo <- round(outer(y, half, `-`), 2); hi <- round(outer(y, half, `+`), 2); as_read <- function(x) fromJSON(toJSON(c(x), digits = base::I(15))); noisy <- function(j, i) length(unique(as_read(hi[i, j]) - as_read(lo[i, j]))) > 1
  j <- which(vapply(1:3, function(j) noisy(j, 1:3) && noisy(j, 4:6), TRUE))[1]; stop_if(is.na(j), "equal widths of the CIs: no rounding noise in the values of the JSON file")
  add("equal widths of the CIs", "the same, but the SEs calculated from the CIs differ by rounding noise", "A", rep(c("B", "C"), each = 3), y, ci_lo = lo[, j], ci_hi = hi[, j])
  add("equal SEs but for one study", "without study 7 the intercept cannot be estimated", "A", c(rep(c("B", "C"), each = 3), "B"), c(y, .9), c(rep(.2, 6), .5))
  add("equal SEs but for one three-arm study", "the same with a study of three points", c(rep("A", 8), "B"), c(rep(c("B", "C"), each = 3), "B", "C", "C"), c(y, .9, .4, -.5), c(rep(.2, 6), .5, .4, .45), study = paste("Study", c(1:7, 7, 7)))
  # The treatments are the other way round here, so that A is the first one, and the reference
  add("equal SEs within every comparison", "t = 0 and p = 1 whatever the effects are", rep(c("B", "C"), each = 3), "A", c(.1, .7, .4, 1.1, .2, .6), rep(c(.2, .3), each = 3))
  tri <- function(...) add(..., a = c("B", "C", "C", "B", "C", "C", "D", "E", "F"), b = c("A", "A", "B", "A", "A", "B", "A", "A", "A"), effect = c(.3, .7, .4, .5, .2, -.3, .6, .1, .4), study = paste("Study", c(1, 1, 1, 2, 2, 2, 3:5)))
  tri("two three-arm studies, equal SEs", "p is the same whatever the effects are, although two comparisons (or three) have two studies", se = c(.2, .2, .2, .3, .3, .3, .4, .5, .25))
  tri("two three-arm studies, two equal SEs", "the same with the reference if only two of the three SEs of each study are equal; not with all comparisons: these have a test", se = c(.2, .2, .25, .3, .3, .35, .4, .5, .25))
  add("points on a line", "every effect is 0.1 + 2 SE: no residuals", "A", "B", c(.3, .5, .9, .6), c(.1, .2, .4, .25))
  add("identical effects", "every point stands at 0, although the comparison has four studies", "A", "B", rep(.3, 4), c(.1, .2, .4, .25))
}

# ---- Printed results, typed by hand from the papers: this script stops if a result differs after rounding ----
check_printed <- function(results) {
  of <- function(network, measure) Filter(function(r) r$network == network && r$measure == measure, results)[[1]]
  n <- 0
  same <- function(what, value, printed, digits) {
    n <<- n + length(printed); bad <- abs(value - printed) > .5 * 10^-digits + 1e-9
    stop_if(length(value) != length(printed) || anyNA(bad) || any(bad), "not the printed value, ", what, ": ", paste(signif(value, 6), collapse = " "), " / ", paste(printed, collapse = " "))
  }
  against <- function(r, base) {                                           # every treatment minus `base`: estimate, SE, limits (DL)
    f <- r$fits$DL; b <- match(base, r$treatments) - 1; o <- setdiff(seq_along(r$treatments) - 1, b)
    at <- vapply(o, function(i) which((r$pairs$a == i & r$pairs$b == b) | (r$pairs$a == b & r$pairs$b == i)), 1L); est <- ifelse(r$pairs$b[at] == b, 1, -1) * f$est[at]
    list(name = r$treatments[o + 1], est = est, se = f$se[at], lo = est - qnorm(.975) * f$se[at], hi = est + qnorm(.975) * f$se[at])
  }
  score <- function(r, names) r$fits$DL$pscore[match(names, r$treatments)]

  # Rücker & Schwarzer (2015), Table 3 (column "Frequentist, netmeta" and P-score) and the tau2 in the legend of the diabetes figure
  r <- of("Senn 2013", "MD"); a <- against(r, "placebo"); names <- c("rosiglitazone", "metformin", "pioglitazone", "miglitol", "acarbose", "benfluorex", "vildagliptin", "sitagliptin", "sulfonylurea")
  same("Senn, tau2", r$fits$DL$tau2, .1087, 4)
  same("Senn, estimates", a$est[match(names, a$name)], c(-1.23, -1.13, -1.13, -.95, -.84, -.73, -.70, -.57, -.42), 2)
  same("Senn, P-scores", score(r, c(names, "placebo")), c(.893, .782, .775, .614, .520, .436, .423, .333, .210, .014), 3)

  # Balduzzi et al. (2023), section 5.1: print(net1), netrank(net1), decomp.design(net1), netsplit(net1)
  r <- of("Stowe 2010", "MD"); a <- against(r, "Placebo"); f <- r$fits$DL; Q <- r$Q
  stop_if(!identical(as.character(a$name), c("COMTI", "Dopamine Agonist", "MAOBI")), "Stowe: names")
  same("Stowe, estimates", a$est, c(-.95, -1.49, -1.03), 2); same("Stowe, lower", a$lo, c(-1.27, -1.86, -1.56), 2); same("Stowe, upper", a$hi, c(-.63, -1.12, -.50), 2)
  same("Stowe, z", a$est / a$se, c(-5.79, -7.88, -3.81), 2)
  same("Stowe, studies, designs, tau2, tau", c(r$k, length(r$designs), f$tau2, sqrt(f$tau2)), c(29, 4, .1518, .3896), 4); same("Stowe, I2", f$I2, 43.9, 1)
  same("Stowe, Q", c(Q$total$Q, Q$within$Q, Q$between$Q, Q$random$Q), c(48.15, 46.91, 1.24, .45), 2); same("Stowe, df", c(Q$total$df, Q$within$df, Q$between$df, Q$random$df), c(27, 25, 2, 2), 0)
  same("Stowe, p of Q", c(Q$total$p, Q$within$p, Q$between$p, Q$random$p, Q$random$tau2, sqrt(Q$random$tau2)), c(.0074, .0050, .5376, .7968, .2067, .4547), 4)
  same("Stowe, P-scores", score(r, c("Dopamine Agonist", "MAOBI", "COMTI", "Placebo")), c(.9677, .5664, .4659, 0), 4)
  s <- r$splits; v <- s$DL; stop_if(!identical(as.numeric(s$direct), c(1, 2, 4, 5)) || !identical(as.logical(s$tested), c(TRUE, TRUE, FALSE, TRUE)), "Stowe: comparisons with a test")
  same("Stowe, studies per comparison", r$pairs$k, c(0, 1, 12, 0, 15, 3), 0)
  same("Stowe, direct", v$dir, c(-.02, -.93, -1.49, -1.03), 2); t3 <- c(1, 2, 4)
  same("Stowe, share of direct evidence", (f$se[c(2, 3, 5, 6)] / v$seDir)^2, c(.44, .98, 1, .90), 2)
  same("Stowe, indirect", v$ind[t3], c(.17, -1.65, -1.08), 2); same("Stowe, difference", v$diff[t3], c(-.19, .72, .05), 2); same("Stowe, z of the split", v$z[t3], c(-.33, .66, .06), 2); same("Stowe, p of the split", v$p[t3], c(.7450, .5071, .9544), 4)

  # Balduzzi et al. (2023), section 5.3: print(net3), netrank(net3)
  r <- of("Baker 2009", "OR"); a <- against(r, "Placebo"); f <- r$fits$DL; Q <- r$Q
  stop_if(!identical(as.character(a$name), c("Budesonide", "Budesonide+Formoterol", "Fluticasone", "Fluticasone+Salmeterol", "Formoterol", "Salmeterol", "Tiotropium")), "Baker: names")
  same("Baker, OR", exp(a$est), c(.80, .67, .86, .75, 1, .80, .69), 2); same("Baker, lower", exp(a$lo), c(.59, .49, .75, .66, .80, .72, .61), 2); same("Baker, upper", exp(a$hi), c(1.10, .90, .99, .86, 1.25, .89, .77), 2)
  same("Baker, z", a$est / a$se, c(-1.37, -2.63, -2.05, -4.17, 0, -4.06, -6.39), 2)
  same("Baker, studies, designs, tau2, tau", c(r$k, length(r$designs), f$tau2, sqrt(f$tau2)), c(38, 13, .0111, .1055), 4); same("Baker, I2", f$I2, 24.4, 1)
  same("Baker, Q", c(Q$total$Q, Q$within$Q, Q$between$Q), c(60.86, 43.20, 17.66), 2); same("Baker, df", c(Q$total$df, Q$within$df, Q$between$df), c(46, 34, 12), 0); same("Baker, p of Q", c(Q$total$p, Q$within$p, Q$between$p), c(.0700, .1340, .1264), 4)
  same("Baker, P-scores", score(r, c("Tiotropium", "Budesonide+Formoterol", "Fluticasone+Salmeterol", "Budesonide", "Salmeterol", "Fluticasone", "Formoterol", "Placebo")), c(.8719, .8539, .6856, .5199, .5162, .3523, .1132, .0871), 4)
  n
}

if (sys.nframe() == 0L) {
RNGkind("Mersenne-Twister", "Inversion", "Rejection"); set.seed(20261230)
check_smd(); published(); special(); random()
effects(); contrast_count <- length(effect_networks); funnel_cases()
jobs <- unlist(lapply(networks, function(n) lapply(n$measures, function(m) list(net = n, type = m))), recursive = FALSE); arm_jobs <- length(jobs)
jobs <- c(jobs, lapply(effect_networks, function(n) list(net = n)), lapply(seq_len(240), function(i) list(seed = i)))
first <- order(-vapply(jobs, function(j) if (is.null(j$net)) 0L else nrow(j$net$rows), 1L))    # the slowest first
cl <- makePSOCKcluster(min(10, max(1, detectCores() - 1), length(jobs)))
file <- normalizePath(sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE)[1]))
results <- vector("list", length(jobs))
results[first] <- tryCatch({
  clusterExport(cl, "file"); invisible(clusterEvalQ(cl, { source(file, encoding = "UTF-8"); memoise_settings() }))
  clusterApplyLB(cl, jobs[first], function(j) tryCatch(if (!is.null(j$seed)) agreement(j$seed) else if (is.null(j$type)) analyse_effects(j$net) else analyse(j$net, j$type),
    error = function(e) paste0("ERROR ", j$net$name, " ", j$type, j$seed, ": ", conditionMessage(e))))
}, finally = stopCluster(cl))
bad <- vapply(results, is.character, TRUE)
if (any(bad)) { cat(unlist(results[bad]), sep = "\n"); quit(status = 1) }
contrasts <- results[arm_jobs + seq_len(contrast_count)]; funnelCases <- results[arm_jobs + (contrast_count + 1):length(effect_networks)]; random_effects <- do.call(rbind, results[-seq_len(arm_jobs + length(effect_networks))]); results <- results[seq_len(arm_jobs)]
stop_if(any(vapply(results, function(r) startsWith(r$network, "two maxima") && is.null(r$fits$REML$maxima), TRUE)), "a network without two maxima")
printed <- check_printed(results)

# The largest differences between the packages
largest <- function(results) {
  done <- Filter(function(r) !is.null(r$checks), results); worst <- apply(vapply(done, function(r) r$checks[c("est", "se", "tau2", "Q")], numeric(4)), 1, max)
  stop_if(any(worst > c(1e-8, 1e-8, 1e-5, 1e-8)), "netmeta and metafor differ: ", paste(names(worst), signif(worst, 3), collapse = ", ")); worst
}
worst <- largest(results)
about$agreement <- list(note = "The largest differences found by this script. est: estimates and limits of rma.mv() and netmeta at the same tau2, in SEs; se: their SEs, relative; tau2: rma.mv() against rma.uni() for REML and ML, relative to tau2 or to 1/1000 of the typical variance; Q: rma.uni() on the transformed data against decomp.design(), relative to Q total.",
  est = signif(worst[["est"]], 2), se = signif(worst[["se"]], 2), tau2 = signif(worst[["tau2"]], 2), Q = signif(worst[["Q"]], 2))
about$printed <- paste0("The script checks ", printed, " numbers printed by Rücker & Schwarzer (2015, Table 3: Senn) and Balduzzi et al. (2023, sections 5.1 and 5.3: Stowe and Baker), and the printed variances and covariance of Gleser & Olkin's example (study 1, metafor's page analyses:gleser2009).")
results_later <- lapply(results, `[[`, "later"); results <- lapply(results, function(r) { r$checks <- r$later <- NULL; r })

# Reported effects: are all kinds of studies there, and how large are the differences?
worst2 <- largest(contrasts); studies <- unlist(lapply(contrasts, `[[`, "studies"), recursive = FALSE); multi <- Filter(function(s) !is.null(s$route), studies); left <- unlist(lapply(contrasts, `[[`, "leftOut"), recursive = FALSE); against <- Filter(function(s) !is.null(s$rule), left)
is_there <- c(A_only = any(vapply(multi, function(s) s$route == "A" && s$rule$eigen < LIMITS$eigen, TRUE)), B_only = any(vapply(multi, function(s) s$route == "B" && min(s$rule$armVar) < -1e-6, TRUE)),
  B_four = any(vapply(multi, function(s) s$route == "B" && length(s$arms) > 3 && s$rule$eigen < 1.2 * LIMITS$eigen, TRUE)),
  A_near = any(vapply(multi, function(s) s$route == "A" && s$rule$lambda < 1.2 * LIMITS$lambda && s$rule$eigen < LIMITS$eigen, TRUE)),
  not_A_near = any(vapply(against, function(s) isTRUE(s$rule$lambda > .8 * LIMITS$lambda), TRUE)), not_B_near = any(vapply(against, function(s) s$rule$eigen > .8 * LIMITS$eigen, TRUE)),
  zero = any(vapply(multi, function(s) s$route == "B" && min(abs(s$rule$armVar)) < 1e-13, TRUE)), five = any(lengths(lapply(multi, `[[`, "arms")) == 5), misfit = any(vapply(multi, `[[`, 0, "misfit") > LIMITS$misfit),
  reasons = setequal(vapply(left, `[[`, "", "why"), REASONS), refused = setequal(unlist(lapply(contrasts, `[[`, "netmetaRefuses")), c("effects", "SEs")))
stop_if(!all(is_there), "reported effects: no example of ", paste(names(is_there)[!is_there], collapse = ", "))
stop_if(max(netmeta:::multiarm(c(.3, .5, .5, .4, .4, .5)^2, "")$v) < 1e10, "netmeta does not divide by 0 any more: change `about`")
r <- random_effects; stop_if(max(r$est, r$se, r$parts[r$digits == 12]) > 1e-8 || any(r$refused & !r$negative) || any(r$digits == 12 & r$refused) || max(r$estOwn[r$digits == 12], r$seOwn[r$digits == 12]) > 1e-8, "reported effects, random networks: netmeta and rma.mv() differ")
about$contrasts$agreement <- c(list(note = paste("As in `agreement`, for the networks of this part. `nearest`: how far the nearest study is from a limit that decides something (relative to that limit).",
    "`random`: small random networks with 3 or 4 treatments that are not in this file, 80 each with effects and SEs typed with 12 significant digits, with 2 and with 1 decimals, at tau2 = 0 and 0.04. est, se: netmeta(correlated = ) with the effects as typed against rma.mv(), in SEs and relative;",
    "parts: all numbers of netsplit(), decomp.design() and netrank() with and without `correlated`, relative to 1 + the value. Then what netmeta gives WITHOUT `correlated`, if it is told to accept every misfit: `refused`: networks it refuses because of a negative arm variance;",
    "estOwn: the largest and the 95% quantile of the difference of its estimates, in SEs; seDiffers: networks in which its SEs differ by more than 1e-8 relative; misfit: the largest.")), as.list(signif(worst2, 2)), list(nearest = signif(min(vapply(contrasts, `[[`, 0, "near")), 2)),
  list(random = lapply(split(r, -r$digits), function(d) list(digits = if (d$digits[1] == 12) "all" else d$digits[1], networks = nrow(d), est = signif(max(d$est), 2), se = signif(max(d$se), 2), parts = if (d$digits[1] == 12) signif(max(d$parts), 2), refused = sum(d$refused),
    estOwn = signif(max(d$estOwn, na.rm = TRUE), 2), estOwn95 = signif(unname(quantile(d$estOwn, .95, na.rm = TRUE)), 2), seDiffers = sum(d$seOwn > 1e-8, na.rm = TRUE), misfit = signif(max(d$misfit), 2))) |> unname()))
# Interval and funnel plot: agreement, and is there a network for each reason?
everything <- c(results_later, lapply(c(contrasts, funnelCases), `[[`, "later")); later <- apply(do.call(rbind, everything), 2, max)
stop_if(any(later > c(1e-8, 1e-10, 1e-8)), "interval or funnel plot: ", paste(names(later), signif(later, 3), collapse = ", "))
about$agreementLater <- c(list(note = "The largest differences for `interval` and `funnel`. interval: limits of confint() against the roots of Q of the untransformed data, relative (tau2; at least 1e-6 of the typical variance) or relative to 100 (I2); centre: funnel() against `dir` of the splits and against the weighted means, in SEs; test: clubSandwich with 1/se as it is and divided by its mean, and p of metabias() against that of lm()."), as.list(signif(later, 2)))
reasons <- function(l) unlist(lapply(l, function(r) lapply(r$funnel$tests, `[[`, "reason")))
stop_if(!setequal(reasons(c(results, contrasts, funnelCases)), c("few_studies", "all_zero", "one_difference", "equal_se", "undetermined", "uninformative", "no_variance")) || any(vapply(funnelCases, function(r) !length(reasons(list(r))), TRUE)), "a reason of no test without an example")
one <- Filter(function(r) identical(r$funnel$tests$reference$reason, "one_difference"), c(results, contrasts)); same_t <- max(vapply(one, check_one_difference, 0)); stop_if(!length(one) || same_t > 1e-10, "one difference: the test depends on it, by ", same_t)
all_intervals <- Filter(Negate(is.null), lapply(c(results, contrasts), `[[`, "interval")); stop_if(!any(vapply(all_intervals, function(i) i$tau2[["95"]][2] == 0, TRUE)), "no empty interval")
funnelCases <- lapply(funnelCases, function(r) r[c("name", "why", "measure", "rows", "treatments", "order", "pairs", "funnel")])
contrasts <- lapply(contrasts, function(r) { r$checks <- r$near <- r$later <- NULL; r })
networks <- lapply(networks, function(n) { n$rows <- as.list(n$rows); n$measures <- base::I(n$measures); n })
version <- function(p) as.character(packageVersion(p))
out <- file.path("js", "tests", "crosscheck_network.json")
write_json(list(meta = list(netmeta = version("netmeta"), meta = version("meta"), metafor = version("metafor"), metadat = version("metadat"), clubSandwich = version("clubSandwich"), igraph = version("igraph"), R = paste(R.version$major, R.version$minor, sep = ".")),
                about = about, networks = networks, analyses = results, contrasts = contrasts, funnelCases = funnelCases),
           out, digits = base::I(15), na = "null", null = "null", auto_unbox = TRUE, dataframe = "columns")
cat(length(contrasts), "networks of reported effects; largest differences", paste(names(worst2), signif(worst2, 2), collapse = ", "), "\n"); print(as.data.frame(do.call(rbind, about$contrasts$agreement$random)))
cat("Interval and funnel plot, largest differences:", paste(names(later), signif(later, 2), collapse = ", "), "\n"); print(table(reasons(c(results, contrasts, funnelCases))))
cat(length(networks), "networks,", length(results), "analyses,", printed, "printed numbers;", round(file.size(out) / 1024), "KB; largest differences", paste(names(worst), signif(worst, 2), collapse = ", "), ";", round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
}
