# =============================================================================
# crosscheck_convert.R — means and SDs from medians, quartiles, minimum and maximum (metafor's conv.fivenum()), and from SEs and CIs (t.test())
#
#   Rscript scripts/crosscheck_convert.R      writes js/tests/crosscheck_convert.json (needs metafor and jsonlite; a few seconds)
#
# Quantiles  conv.fivenum() with method "luo/wan/shi" (its default), for normal and log-normal data, with and without the test for skewness.
#            Where a study also reports a mean or an SD: with replace = "ifna", so that only the missing one is estimated.
# SE and CI  t.test() on raw data; the mean and SD that must come back are mean() and sd() of the same data.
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
  raw = "One entry per set of raw data (not kept): n, mean() and sd() of the data, the standard error of t.test(), and its confidence limits at 90, 95 and 99%.")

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

out <- file.path("js", "tests", "crosscheck_convert.json")
write_json(list(meta = list(metafor = as.character(packageVersion("metafor")), R = paste(R.version$major, R.version$minor, sep = ".")), about = about, groups = groups, raw = raw),
           out, digits = base::I(15), na = "null", null = "null", auto_unbox = TRUE)
cat(sum(vapply(groups, function(g) g$kind == "random", TRUE)), "random groups,", length(groups), "in all;", length(raw), "sets of raw data;",
    round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
