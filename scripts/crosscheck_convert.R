# =============================================================================
# crosscheck_convert.R — means and SDs from medians, quartiles, minimum and maximum (metafor's conv.fivenum()), and from SEs and CIs (t.test())
#
#   Rscript scripts/crosscheck_convert.R      writes js/tests/crosscheck_convert.json (needs metafor and jsonlite; a few seconds)
#
# Quantiles  conv.fivenum() with method "luo/wan/shi" (its default), for normal and log-normal data, with and without the test for skewness.
#            Where a study also reports a mean or an SD: with replace = "ifna", so that only the missing one is estimated.
# Widths     conv.fivenum() for studies that report only the width of the IQR, not q1 and q3: see "The width of the IQR" below.
# SE and CI  t.test() on raw data; the mean and SD that must come back are mean() and sd() of the same data.
# Studies    escalc() on these means and SDs, for each effect type that needs them.
# Pooled     rma() on such studies: on all of them, and on those without an estimated mean or SD.
#
# RULE: every number comes from one of these functions. Never copy a formula from the app.
# What the fields of the JSON file mean is in its `about`.
# =============================================================================
started <- Sys.time()
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(jsonlite) }))
set.seed(20261228)

about <- list(
  groups = "One entry per group. `values`: what the study reports (min, q1, med, q3, max, n, and mean or sd if they are reported too); what is not reported is left out. `kind`: \"random\" (`name` says from which data), \"reported\" (random, with a mean or SD, or without a median) or \"limit\" (picked by hand).",
  normal = "conv.fivenum(..., dist = \"norm\"). `lognormal`: dist = \"lnorm\", transf = TRUE; null if a value is not above 0: conv.fivenum() then stops. For values close together on the log scale its SD has fewer digits (see run-convert.mjs).",
  skew = "t, crit and significant: attributes \"tval\", \"crit\" and \"sig\", which do not depend on the argument `test`. t is null if R has none (n below 5, no median, 0/0, or a mix of values that is no case of its own).",
  tested = "mean and sd with test = TRUE: null if the test is significant, or if R cannot estimate them. `anyway`: the same with test = FALSE. A reported mean or SD is kept (replace = \"ifna\").",
  raw = "One entry per set of raw data (not kept): n, mean() and sd() of the data, the standard error of t.test(), and its confidence limits at 90, 95 and 99%.",
  studies = "Whole studies for each effect type that needs means and SDs. `inputs`: what is typed in the table; a mean or SD that is not reported is left out. `summary`: what is reported in place of it, by group (\"one\" for a type with one group). `means`: the mean and SD of each group from conv.fivenum(), or mean() and sd() of the raw data for an SE or CI. `yi` and `vi`: escalc(`measure`) with these. For SMD1, `measure` is SMN, which has 2n in the variance where the app has 2(n - 1); `vi0` is its variance without an effect, as in crosscheck.R.",
  widths = "Groups of which only the width of the IQR (iqr) is known, not q1 and q3; dist = \"norm\". `values` and `kind` as in `groups`. sd: conv.fivenum() with q1 and q3 that are iqr apart, around the median if they then lie between min and max. Without min and max, mean is from the same call, and there is no test (skew null: the made-up q1 and q3 say nothing about skewness). With min and max, mean and skew are those of conv.fivenum(min, median, max). `skew`, `tested` and `anyway` as in `groups`; tested has no sd either if the test is significant.",
  pooled = "One analysis for each effect type but SMD1 (whose variance differs, see `studies`), and a second one for SMD_paired, in which two studies have a typed post-test mean and a post-test SD from conv.fivenum(). `studies` as above, with `estimated`: is a mean or SD that the effect type uses from conv.fivenum()? VR uses no mean, and SMCR not the post-test SD. `method`, `ciMethod` (\"normal\", \"t\" or \"KH\": test = \"z\", \"t\" or \"knha\") and `level`: the settings. `all`: rma() on all studies; `without`: on those that are not estimated. est, se, lo and hi are on the scale of the analysis; `shown`: est, lo and hi as they are shown, exp() for a type on the log scale.")

# ---- conv.fivenum() ----
KEYS <- c("min", "q1", "med", "q3", "max", "n", "mean", "sd")
number <- function(x) { x <- as.numeric(x); if (is.finite(x)) x else NA }
estimate <- function(v, dist) {
  row <- as.data.frame(lapply(setNames(KEYS, KEYS), function(k) if (is.null(v[[k]])) NA_real_ else v[[k]]))
  run <- function(test) suppressWarnings(conv.fivenum(min = min, q1 = q1, median = med, q3 = q3, max = max, n = n, data = row, method = "luo/wan/shi", dist = dist, test = test, replace = "ifna"))
  a <- run(TRUE); b <- run(FALSE); at <- function(d, what) attr(d$mean, what)
  if (!identical(at(a, "tval"), at(b, "tval")) || !identical(at(a, "sig"), at(b, "sig"))) stop("the test depends on `test`")
  values <- function(d) list(mean = number(d$mean), sd = number(d$sd))
  list(skew = list(t = number(at(a, "tval")), crit = number(at(a, "crit")), significant = isTRUE(as.logical(at(a, "sig")))), tested = values(a), anyway = values(b))
}
groups <- list()
add <- function(..., kind, name) {                                            # after `...`: otherwise `n` would be read as `name`
  v <- Filter(function(x) !is.na(x), lapply(list(...), function(x) signif(as.numeric(x), 15)))    # the digits that the file keeps
  quantiles <- unlist(v[setdiff(names(v), c("n", "mean", "sd"))])
  groups[[length(groups) + 1]] <<- list(kind = kind, name = name, values = v, normal = estimate(v, "norm"), lognormal = if (all(quantiles > 0)) estimate(v, "lnorm") else NULL)
}
pick <- function(q, case) { q <- as.list(setNames(as.numeric(q), c("min", "q1", "med", "q3", "max"))); q[switch(case, range = c(1, 3, 5), quartiles = 2:4, all = 1:5)] }

# ---- Random groups: quantiles of raw data ----
SHAPES <- list(
  normal = function(n) rnorm(n, 50, 10), "normal, mean 0" = function(n) rnorm(n), "normal, negative" = function(n) rnorm(n, -200, 15),
  "log-normal, sigma 0.3" = function(n) rlnorm(n, 3, .3), "log-normal, sigma 0.6" = function(n) rlnorm(n, 2, .6), "log-normal, sigma 1.2" = function(n) rlnorm(n, 1, 1.2),
  exponential = function(n) rexp(n, .1), "skewed to the left" = function(n) 100 - rlnorm(n, 2, .8), "heavy tails" = function(n) 20 + 3 * rt(n, 3), uniform = function(n) runif(n, 5, 25))
CASES <- c("range", "quartiles", "all")
i <- 0
for (repeats in 1:12) for (shape in names(SHAPES)) for (case in CASES) {
  i <- i + 1
  n <- if (repeats == 1) sample(5:9, 1) else round(exp(runif(1, log(5), log(10000))))
  x <- SHAPES[[shape]](n) * c(1, 1, 1, 1e-4, 1e5)[1 + i %% 5]
  ties <- i %% 4 == 0
  if (ties) x <- signif(x, 2)
  q <- if (i %% 2) quantile(x, names = FALSE) else fivenum(x)
  do.call(add, c(kind = "random", name = paste0(shape, if (ties) ", ties"), pick(q, case), n = n))
}

# ---- A mean or SD is reported too, or the median is missing ----
for (repeats in 1:4) for (case in CASES) for (what in c("mean", "sd", "mean and sd", "no median", "mean, no median", "sd, no median")) {
  n <- round(exp(runif(1, log(5), log(500)))); x <- if (repeats %% 2) rnorm(n, 30, 6) else rlnorm(n, 3, .5)
  v <- c(pick(quantile(x, names = FALSE), case), n = n)
  if (grepl("^mean", what)) v$mean <- mean(x)
  if (grepl("sd", what)) v$sd <- sd(x)
  if (grepl("no median", what)) v$med <- NULL
  do.call(add, c(kind = "reported", name = paste0(case, ", ", what), v))
}

# ---- Limits, picked by hand ----
Q <- c(2, 4, 5, 7, 9)
for (case in CASES) {
  for (n in c(2, 4, 5)) do.call(add, c(kind = "limit", name = paste0(case, ", n = ", n), pick(Q, case), n = n))
  do.call(add, c(kind = "limit", name = paste0(case, ", no n"), pick(Q, case)))
  do.call(add, c(kind = "limit", name = paste0(case, ", all equal"), pick(rep(3, 5), case), n = 20))
  do.call(add, c(kind = "limit", name = paste0(case, ", symmetric about 0"), pick(c(-9, -3, 0, 3, 9), case), n = 40))
  do.call(add, c(kind = "limit", name = paste0(case, ", smallest value 0"), pick(c(0, 0, 1, 2, 4), case), n = 60))
  do.call(add, c(kind = "limit", name = paste0(case, ", far from 0"), pick(1e6 + c(-3, -1, 0, 1.1, 3.2), case), n = 60))
  do.call(add, c(kind = "limit", name = paste0(case, ", overflow in log-normal"), pick(10^c(-200, -150, 0, 150, 200), case), n = 20))
  do.call(add, c(kind = "limit", name = paste0(case, ", very small values"), pick(Q * 1e-12, case), n = 30))
  do.call(add, c(kind = "limit", name = paste0(case, ", very large n"), pick(c(-60, -7, 0, 7.001, 61), case), n = 1e6))
  # Just below and just above the critical value: the median at which the test value is that of R (crit) times 1 - 1e-9 and 1 + 1e-9
  for (n in c(8, 47, 900)) for (side in c(-1, 1)) {
    q <- c(10, 10, 50, 90, 90); crit <- estimate(c(pick(q, case), n = n), "norm")$skew$crit
    slope <- estimate(c(pick(replace(q, 3, 49), case), n = n), "norm")$skew$t     # the test value is proportional to 50 - median
    do.call(add, c(kind = "limit", name = paste0(case, ", n = ", n, ", ", if (side < 0) "just below" else "just above", " the critical value"), pick(replace(q, 3, 50 - crit / slope * (1 + side * 1e-9)), case), n = n))
  }
}
add(kind = "limit", name = "quartiles, exactly the critical value", q1 = 0, med = 3678, q3 = 10000, n = 100)                      # 0.2644
add(kind = "limit", name = "all, exactly the critical value", min = -50000, q1 = 0, med = 35002, q3 = 100000, max = 120004, n = 100)  # 0.29996
add(kind = "limit", name = "all, q1 = q3", min = 1, q1 = 5, med = 5, q3 = 5, max = 9, n = 30)
add(kind = "limit", name = "all, q1 = q3, very skewed", min = 1, q1 = 1, med = 1, q3 = 1, max = 100, n = 30)
add(kind = "limit", name = "all, min = q1 and q3 = max", min = 1, q1 = 1, med = 2, q3 = 3, max = 3, n = 30)
add(kind = "limit", name = "quartiles, q1 = median", q1 = 4, med = 4, q3 = 9, n = 12)
add(kind = "limit", name = "quartiles, q1 = q3, mean reported", q1 = 4, med = 4, q3 = 4, n = 12, mean = 4)
add(kind = "limit", name = "quartiles, q1 = q3, SD reported", q1 = 4, med = 4, q3 = 4, n = 12, sd = 1)
add(kind = "limit", name = "significant, mean reported", q1 = 4, med = 4.2, q3 = 9, n = 200, mean = 7)
add(kind = "limit", name = "significant, SD reported", min = 4, med = 4.2, max = 90, n = 200, sd = 9)
# Mixes that are no case: no estimate
add(kind = "limit", name = "median only", med = 5, n = 30)
add(kind = "limit", name = "median and minimum", min = 1, med = 5, n = 30)
add(kind = "limit", name = "median and q3", med = 5, q3 = 9, n = 30)
add(kind = "limit", name = "median, quartiles and maximum", q1 = 3, med = 5, q3 = 7, max = 12, n = 30)
add(kind = "limit", name = "median, range and q1", min = 1, q1 = 3, med = 5, max = 12, n = 30)

# ---- SE and CI: t.test() on raw data ----
raw <- list()
for (n in c(2, 2, 3, 3, 4, 5, 7, 10, 15, 22, 30, 48, 75, 120, 240, 500, 1500, 10000, 200000)) for (shape in c("normal", "normal, mean 0", "normal, negative", "log-normal, sigma 0.6")) {
  x <- SHAPES[[shape]](n) * sample(c(1, 1e-4, 1e5), 1)
  tests <- lapply(c(.9, .95, .99), function(level) t.test(x, conf.level = level))
  limits <- function(j) base::I(vapply(tests, function(r) r$conf.int[j], 0))
  raw[[length(raw) + 1]] <- list(name = shape, n = n, mean = mean(x), sd = sd(x), se = tests[[1]]$stderr, level = base::I(c(90, 95, 99)), lo = limits(1), hi = limits(2))
}

# ---- Whole studies: escalc() on the means and SDs ----
HOW <- c("range", "se", "quartiles", "ci95", "all", "mean, quartiles", "log-normal", "typed", "anyway", "ci90", "sd, all", "ci99", "log-normal, anyway")
# One group: what is typed in its cells, its summary, and its mean and SD
report <- function(n, how) repeat {
  x <- if (grepl("anyway", how)) rlnorm(n, 3, .9) else if (grepl("log-normal", how)) rlnorm(n, 3, .4) else rnorm(n, 40, 8)
  digits <- function(v) lapply(v, function(value) signif(as.numeric(value), 15))
  typed <- list(mean = signif(mean(x), 15), sd = signif(sd(x), 15))
  if (how == "typed") return(list(typed = typed, summary = NULL, mean = typed$mean, sd = typed$sd))
  if (how == "se") return(list(typed = typed["mean"], summary = digits(list(se = t.test(x)$stderr)), mean = typed$mean, sd = sd(x)))
  if (grepl("^ci", how)) {
    level <- as.numeric(substr(how, 3, 4)); limits <- t.test(x, conf.level = level / 100)$conf.int
    return(list(typed = list(), summary = c(digits(list(lo = limits[1], hi = limits[2])), if (level != 95) list(level = level)), mean = mean(x), sd = sd(x)))
  }
  typed <- typed[c("mean", "sd")[c(grepl("^mean", how), grepl("^sd", how))]]
  q <- digits(pick(quantile(x, names = FALSE), switch(how, range = "range", all = , "sd, all" = "all", "quartiles")))
  e <- estimate(c(q, typed, n = n), if (grepl("log-normal", how)) "lnorm" else "norm")
  anyway <- grepl("anyway", how)
  if (e$skew$significant != anyway) next                                      # another sample: the test decides if there is an estimate
  from <- if (anyway) e$anyway else e$tested
  return(list(typed = typed, summary = c(q, if (grepl("log-normal", how)) list(dist = "lognormal"), if (anyway) list(anyway = TRUE)), mean = from$mean, sd = from$sd))
}
# One study. hows: how each group is reported
one_study <- function(type, measure, columns, sizes, more, effect, hows) {
  keys <- names(columns); n <- if (sizes == 1) rep(sample(20:90, 1), length(keys)) else sample(20:90, length(keys))
  g <- lapply(seq_along(keys), function(j) report(n[j], hows[j]))
  inputs <- list()
  for (j in seq_along(keys)) {
    cells <- c(g[[j]]$typed, n = n[j]); cells <- cells[names(cells) %in% names(columns[[j]])]
    inputs[columns[[j]][names(cells)]] <- cells
  }
  names(g) <- names(n) <- keys
  extra <- more(); e <- suppressWarnings(effect(measure, lapply(g, `[[`, "mean"), lapply(g, `[[`, "sd"), as.list(n), extra))                    # it warns of effects above 2
  c(list(type = type, measure = measure, inputs = c(inputs, extra), summary = Filter(Negate(is.null), lapply(g, `[[`, "summary")),
    means = lapply(g, function(x) x[c("mean", "sd")]), yi = as.numeric(e$yi), vi = as.numeric(e$vi)), if (type == "SMD1") list(vi0 = as.numeric(escalc("SMN", mi = 0, sdi = g[[1]]$sd, ni = n[[1]])$vi)))
}
studies <- specs <- list()
study <- function(type, measure, columns, ...) {
  specs[[type]] <<- list(type, measure, columns, ...)
  for (i in seq_along(HOW)) studies[[length(studies) + 1]] <<- one_study(type, measure, columns, ..., hows = HOW[(i - 1 + 5 * (0:1)) %% length(HOW) + 1])
}
nothing <- function() list()
two <- list("1" = c(mean = "m1", sd = "sd1", n = "n1"), "2" = c(mean = "m2", sd = "sd2", n = "n2"))
for (m in c("MD", "SMD", "SMDH", "ROM", "CVR")) study(m, m, two, 2, nothing, function(m, mean, sd, n, x) escalc(m, m1i = mean$`1`, sd1i = sd$`1`, n1i = n$`1`, m2i = mean$`2`, sd2i = sd$`2`, n2i = n$`2`))
study("VR", "VR", lapply(two, `[`, c("sd", "n")), 2, nothing, function(m, mean, sd, n, x) escalc(m, sd1i = sd$`1`, n1i = n$`1`, sd2i = sd$`2`, n2i = n$`2`))
paired <- list(pre = c(mean = "m_pre", sd = "sd_pre", n = "n"), post = c(mean = "m_post", sd = "sd_post", n = "n")); r <- function() list(r = round(runif(1, .1, .9), 2))
for (m in c("MD_paired", "SMCC")) study(m, c(MD_paired = "MC", SMCC = "SMCC")[[m]], paired, 1, r, function(m, mean, sd, n, x) escalc(m, m1i = mean$post, m2i = mean$pre, sd1i = sd$post, sd2i = sd$pre, ni = n$pre, ri = x$r))
study("SMD_paired", "SMCR", paired, 1, r, function(m, mean, sd, n, x) escalc(m, m1i = mean$post, m2i = mean$pre, sd1i = sd$pre, ni = n$pre, ri = x$r))
# The one group has the key "" in the app. A list in R cannot have that name, so it is "one" here
one <- list(one = c(mean = "m", sd = "sd", n = "n"))
for (m in c("MN", "MNLN")) study(m, m, one, 1, nothing, function(m, mean, sd, n, x) escalc(m, mi = mean$one, sdi = sd$one, ni = n$one))
study("SMD1", "SMN", one, 1, function() list(ref = sample(20:35, 1)), function(m, mean, sd, n, x) escalc(m, mi = mean$one - x$ref, sdi = sd$one, ni = n$one))

# ---- Pooled: rma() with and without the studies that have estimated values ----
# How the groups of each study are reported; a type with one group has the first of each pair. VR uses no mean, so "sd, all" is no estimate there,
# and SMCR (SMD_paired) not the post-test SD, so "mean, quartiles" is none there for the second group
PAIRS <- list(c("se", "ci95"), c("quartiles", "typed"), c("typed", "typed"), c("log-normal", "se"), c("ci99", "typed"), c("typed", "anyway"), c("typed", "se"), c("sd, all", "ci90"), c("ci90", "se"))
SETTINGS <- list(c("REML", "normal", "95"), c("DL", "KH", "90"), c("ML", "t", "99"), c("PM", "normal", "90"), c("REML", "KH", "95"), c("HE", "t", "95"),
  c("DL", "normal", "99"), c("REML", "t", "90"), c("EB", "KH", "95"), c("SJ", "normal", "95"), c("REML", "KH", "99"))
pooled <- list()
analysis <- function(type, pairs, set) {
  spec <- specs[[type]]; groups_of <- length(spec[[3]])
  s <- lapply(pairs, function(p) {
    hows <- p[seq_len(groups_of)]
    not_used <- (type == "VR" & hows == "sd, all") | (type == "SMD_paired" & seq_along(hows) == 2 & hows %in% c("mean, quartiles", "mean, width"))
    c(do.call(one_study, c(spec, list(hows = hows))), list(estimated = any(!grepl("^(typed|se|ci[0-9]+)$", hows) & !not_used)))
  })
  yi <- vapply(s, `[[`, 0, "yi"); vi <- vapply(s, `[[`, 0, "vi"); estimated <- vapply(s, `[[`, TRUE, "estimated")
  pool <- function(use) {
    r <- rma(yi[use], vi[use], method = set[1], test = c(normal = "z", t = "t", KH = "knha")[[set[2]]], level = as.numeric(set[3]),
             control = if (set[1] %in% c("REML", "ML", "EB")) list(threshold = 1e-12, maxiter = 20000, stepadj = .5) else list(tol = 1e-12))
    p <- predict(r, transf = if (type %in% c("ROM", "CVR", "VR", "MNLN")) exp else NULL)
    list(k = r$k, est = r$beta[[1]], se = r$se, lo = r$ci.lb, hi = r$ci.ub, tau2 = r$tau2, shown = base::I(c(p$pred, p$ci.lb, p$ci.ub)))
  }
  pooled[[length(pooled) + 1]] <<- list(type = type, method = set[1], ciMethod = set[2], level = as.numeric(set[3]), all = pool(TRUE | estimated), without = pool(!estimated), studies = s)
}
for (type in setdiff(names(specs), "SMD1")) analysis(type, PAIRS, SETTINGS[[length(pooled) + 1]])
analysis("SMD_paired", c(PAIRS, list(c("typed", "mean, quartiles"), c("se", "mean, quartiles"))), c("PM", "KH", "95"))

# ---- The width of the IQR ----
# At the end, so that the random numbers of the others stay the same. Method, dist and replace as in estimate(). The SD from q1 and q3 does not depend on
# where they are, only on q3 - q1: they are put around the median, moved if that is outside minimum to maximum (conv.fivenum() stops then), and at both
# ends of where they can be, which must give the same SD. It is taken with test = FALSE, because a test of made-up quartiles means nothing.
estimate_width <- function(v) {
  none <- list(skew = list(t = NA, crit = NA, significant = FALSE)); med <- if (!is.null(v$med)) v$med else if (!is.null(v$min)) (v$min + v$max) / 2 else 0
  lowest <- max(med - v$iqr, v$min); highest <- min(med, if (is.null(v$max)) Inf else v$max - v$iqr)      # of q1
  at <- function(q1) { v$q1 <- max(q1, v$min); v$q3 <- min(max(q1 + v$iqr, med), v$max); v$iqr <- NULL; estimate(v, "norm")$anyway }
  e <- at(min(max(med - v$iqr / 2, lowest), highest))
  for (q1 in c(lowest, highest)) if (!isTRUE(all.equal(at(q1)$sd, e$sd, tolerance = 1e-8))) stop("the SD depends on where q1 and q3 are")
  if (is.null(v$min)) return(c(none, list(tested = e, anyway = e)))
  r <- estimate(v[names(v) != "iqr"], "norm")
  if (!is.na(r$tested$sd)) r$tested$sd <- e$sd                                  # NA if the test is significant; a reported SD is the same in both
  r$anyway$sd <- e$sd
  r
}
widths <- list()
add_width <- function(..., kind, name) {
  v <- Filter(function(x) !is.na(x), lapply(list(...), function(x) signif(as.numeric(x), 15)))
  widths[[length(widths) + 1]] <<- c(list(kind = kind, name = name, values = v), estimate_width(v))
}
for (repeats in 1:6) for (shape in names(SHAPES)) for (case in c("width", "range and width")) {
  i <- i + 1
  n <- if (repeats == 1) sample(5:9, 1) else round(exp(runif(1, log(5), log(10000))))
  q <- quantile(SHAPES[[shape]](n) * c(1, 1, 1, 1e-4, 1e5)[1 + i %% 5], names = FALSE)
  do.call(add_width, c(kind = "random", name = paste0(case, ", ", shape), if (case == "width") list(med = q[3]) else pick(q, "range"), iqr = q[4] - q[2], n = n))
}
for (repeats in 1:3) for (case in c("width", "range and width")) for (what in c("mean", "sd", "mean and sd", "no median", "mean, no median", "sd, no median")) {
  n <- round(exp(runif(1, log(5), log(500)))); x <- if (repeats %% 2) rnorm(n, 30, 6) else rlnorm(n, 3, .5); q <- quantile(x, names = FALSE)
  v <- c(if (case == "width") list(med = q[3]) else pick(q, "range"), iqr = q[4] - q[2], n = n)
  if (grepl("^mean", what)) v$mean <- mean(x)
  if (grepl("sd", what)) v$sd <- sd(x)
  if (grepl("no median", what)) v$med <- NULL
  do.call(add_width, c(kind = "reported", name = paste0(case, ", ", what), v))
}
for (n in c(2, 4, 5)) { add_width(kind = "limit", name = "width, small n", med = 5, iqr = 3, n = n); add_width(kind = "limit", name = "range and width, small n", min = 2, med = 5, max = 9, iqr = 3, n = n) }
add_width(kind = "limit", name = "width, no n", med = 5, iqr = 3)
add_width(kind = "limit", name = "range and width, no n", min = 2, med = 5, max = 9, iqr = 3)
add_width(kind = "limit", name = "width of 0", med = 5, iqr = 0, n = 20)
add_width(kind = "limit", name = "width of 0, SD reported", med = 5, iqr = 0, n = 20, sd = 1)
add_width(kind = "limit", name = "width of 0 with a range", min = 1, med = 5, max = 9, iqr = 0, n = 20)
add_width(kind = "limit", name = "all equal", min = 5, med = 5, max = 5, iqr = 0, n = 20)
add_width(kind = "limit", name = "all equal, SD reported", min = 5, med = 5, max = 5, iqr = 0, n = 20, sd = 1)
add_width(kind = "limit", name = "width as large as the range", min = 1, med = 5, max = 9, iqr = 8, n = 20)
add_width(kind = "limit", name = "width as large as the range, but for rounding", min = 0.1, med = 0.2, max = 0.3, iqr = 0.2, n = 20)
add_width(kind = "limit", name = "quartiles around the median would be below the minimum", min = 4, med = 5, max = 16, iqr = 6, n = 12)
add_width(kind = "limit", name = "quartiles around the median would be above the maximum", min = 4, med = 15, max = 16, iqr = 6, n = 12)
add_width(kind = "limit", name = "median = minimum", min = 4, med = 4, max = 16, iqr = 6, n = 9)
add_width(kind = "limit", name = "median = maximum", min = 4, med = 16, max = 16, iqr = 6, n = 9)
add_width(kind = "limit", name = "width, median 0", med = 0, iqr = 3, n = 40)
add_width(kind = "limit", name = "width, far from 0", med = 1e6, iqr = 2.1, n = 60)
add_width(kind = "limit", name = "range and width, far from 0", min = 1e6 - 3, med = 1e6, max = 1e6 + 3.2, iqr = 2.1, n = 60)
add_width(kind = "limit", name = "range and width, very small values", min = 2e-12, med = 5e-12, max = 9e-12, iqr = 3e-12, n = 30)
add_width(kind = "limit", name = "width, very large n", med = 5, iqr = 14, n = 1e6)
add_width(kind = "limit", name = "range and width, very large n", min = -60, med = 0, max = 61, iqr = 14, n = 1e6)
add_width(kind = "limit", name = "significant, mean reported", min = 4, med = 4.2, max = 90, iqr = 9, n = 200, mean = 7)
add_width(kind = "limit", name = "significant, SD reported", min = 4, med = 4.2, max = 90, iqr = 9, n = 200, sd = 9)
for (n in c(8, 47, 900)) for (side in c(-1, 1)) {                              # as for `groups`
  q <- list(min = 10, med = 50, max = 90); crit <- estimate(c(q, n = n), "norm")$skew$crit; q$med <- 49; slope <- estimate(c(q, n = n), "norm")$skew$t
  add_width(kind = "limit", name = paste0("range and width, n = ", n, ", ", if (side < 0) "just below" else "just above", " the critical value"), min = 10, med = 50 - crit / slope * (1 + side * 1e-9), max = 90, iqr = 30, n = n)
}

# ---- Studies and analyses with groups of which only the width of the IQR is known ----
# At the end, for the same reason. As `studies` and `pooled`, with groups from estimate_width(): report() gets the new kinds, so that one_study() and
# analysis() can be used as they are.
report_quantiles <- report
report <- function(n, how) {
  if (!grepl("width", how)) return(report_quantiles(n, how))
  digits <- function(v) lapply(v, function(value) signif(as.numeric(value), 15))
  repeat {
    anyway <- grepl("anyway", how)
    x <- if (anyway) rlnorm(n, 3, .9) else rnorm(n, 40, 8)
    q <- quantile(x, names = FALSE)
    v <- digits(c(if (grepl("range", how)) pick(q, "range") else list(med = q[3]), iqr = q[4] - q[2]))
    typed <- digits(list(mean = mean(x), sd = sd(x)))[c("mean", "sd")[c(grepl("^mean", how), grepl("^sd", how))]]
    se <- if (grepl("^se", how)) digits(list(se = t.test(x)$stderr))
    e <- estimate_width(c(v, typed, if (!is.null(se)) list(sd = sd(x)), n = n))
    if (e$skew$significant != anyway) next
    from <- if (anyway) e$anyway else e$tested
    return(list(typed = typed, summary = c(se, v, if (anyway) list(anyway = TRUE)), mean = from$mean, sd = from$sd))
  }
}
WIDTH_HOW <- c("width", "range and width", "sd, width", "mean, width", "se, width", "anyway, range and width")
WIDTH_PAIRS <- lapply(seq_along(WIDTH_HOW), function(i) WIDTH_HOW[c(i, i %% length(WIDTH_HOW) + 1)])
width_studies <- list()
for (type in names(specs)) for (hows in WIDTH_PAIRS) width_studies[[length(width_studies) + 1]] <- do.call(one_study, c(specs[[type]], list(hows = hows)))

# analysis() adds to `pooled`, so the analyses above are put aside meanwhile. A group with a width and a typed mean has an estimated SD only: none
# that is used in the post-test of SMCR
quartile_pooled <- pooled
pooled <- list()
for (type in setdiff(names(specs), "SMD1")) {
  pairs <- c(WIDTH_PAIRS, list(c("typed", "typed"), c("typed", "se"), c("typed", "typed")))
  analysis(type, pairs, SETTINGS[[length(pooled) + 1]])
  if (type == "SMD_paired") for (j in seq_along(pairs)) if (identical(pairs[[j]], c("typed", "mean, width"))) stop("not handled: an unused width alone")
}
width_pooled <- pooled
pooled <- quartile_pooled

# One study that reports "median 12 (IQR 5)" in group 1, added to the studies of the analysis of MD above, with its settings (REML, z, 95%)
md <- Filter(function(p) p$type == "MD", pooled)[[1]]
if (!identical(c(md$method, md$ciMethod, md$level), c("REML", "normal", "95"))) stop("other settings for MD")
e <- estimate_width(list(med = 12, iqr = 5, n = 40))$tested
effect <- escalc("MD", m1i = e$mean, sd1i = e$sd, n1i = 40, m2i = 14, sd2i = 4, n2i = 38)
twelve <- list(type = "MD", measure = "MD", inputs = list(n1 = 40, m2 = 14, sd2 = 4, n2 = 38), summary = list("1" = list(med = 12, iqr = 5)),
  means = list("1" = e, "2" = list(mean = 14, sd = 4)), yi = as.numeric(effect$yi), vi = as.numeric(effect$vi), estimated = TRUE)
with_twelve <- c(md$studies, list(twelve))
pool_of <- function(s) {
  r <- rma(vapply(s, `[[`, 0, "yi"), vapply(s, `[[`, 0, "vi"), method = "REML", control = list(threshold = 1e-12, maxiter = 20000, stepadj = .5))
  list(k = r$k, est = r$beta[[1]], se = r$se, lo = r$ci.lb, hi = r$ci.ub, tau2 = r$tau2, shown = base::I(c(r$beta[[1]], r$ci.lb, r$ci.ub)))
}
width_example <- list(study = twelve, all = pool_of(with_twelve), without = pool_of(Filter(function(s) !s$estimated, with_twelve)))

about$width_studies <- "As `studies`, for groups that report the width of the IQR (iqr) in place of q1 and q3, alone with the median or with the minimum and maximum. `means` as in `widths`, or typed, or the SD from the same raw data for an SE."
about$width_pooled <- "As `pooled`, one analysis for each effect type but SMD1, on studies as in `width_studies` and three without an estimate."
about$width_example <- "A study that reports median 12 (IQR 5) for group 1 (`study`), and rma() on it together with the studies of the analysis of MD in `pooled` (`all`) and on those of them that are not estimated (`without`); REML, z test, 95%."

out <- file.path("js", "tests", "crosscheck_convert.json")
write_json(list(meta = list(metafor = as.character(packageVersion("metafor")), R = paste(R.version$major, R.version$minor, sep = ".")), about = about, groups = groups, raw = raw, studies = studies, pooled = pooled, widths = widths, width_studies = width_studies, width_pooled = width_pooled, width_example = width_example),
           out, digits = base::I(15), na = "null", null = "null", auto_unbox = TRUE)
cat(sum(vapply(groups, function(g) g$kind == "random", TRUE)), "random groups,", length(groups), "in all;", length(widths), "with a width of the IQR;", length(raw), "sets of raw data;", length(studies), "studies;", length(pooled), "analyses;", length(width_studies), "studies and", length(width_pooled), "analyses with widths;",
    round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
