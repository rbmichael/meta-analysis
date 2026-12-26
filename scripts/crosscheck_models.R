# =============================================================================
# crosscheck_models.R — section 5 of crosscheck.R (sourced by it, not run on its own)
#
# Multivariate, location-scale and step-function selection models, influence diagnostics, BLUPs,
# cumulative meta-analysis, subgroups, contrasts, cluster-robust SEs, Henmi-Copas, confidence intervals
# for tau2, regression tests for bias, fail-safe N, WAAP, permutation tests and the Bayesian analysis.
# The rule in crosscheck.R applies: no copies of app formulas.
# =============================================================================
num1 <- function(x) if (length(x) == 0 || !is.finite(x[1])) NA else as.numeric(x[1])
try0 <- function(e) tryCatch(suppressWarnings(suppressMessages(e)), error = function(err) NULL)
TIGHT <- list(threshold = 1e-12, maxiter = 20000, stepadj = .5)

# Random datasets plus edge cases: tau2 = 0, negative, very unequal variances, large, huge and tiny units, ties
edge_sets <- function() {
  L <- list(); a <- function(name, yi, vi) L[[length(L) + 1]] <<- list(name = name, yi = signif(yi, 8), vi = signif(vi, 6))
  for (k in c(3, 4, 5, 6, 8, 10, 15, 30)) { v <- exp(runif(k, -5, 0)); tau <- sample(c(0, .1, .3, 1), 1)
    a(paste0("random k=", k, " tau=", tau), rnorm(k, sample(c(-.4, 0, .4), 1), sqrt(v + tau^2)), v) }
  v <- exp(runif(8, -4, -1));      a("tau2=0", .3 + rnorm(8, 0, sqrt(v)) * .3, v)
  v <- exp(runif(10, -4, -1));     a("negative", rnorm(10, -.8, sqrt(v + .05)), v)
  v <- 10^runif(10, -5, 1);        a("very unequal v", rnorm(10, .3, sqrt(v + .04)), v)
  v <- c(1e-5, runif(6, .05, .3)); a("one dominant", rnorm(7, .3, sqrt(v + .04)), v)
  v <- runif(9, 100, 5000);        a("large units", rnorm(9, 250, sqrt(v + 2500)), v)
  v <- runif(9, 1e4, 1e6);         a("huge units", rnorm(9, -3000, sqrt(v + 4e5)), v)
  v <- runif(9, 1e-7, 1e-5);       a("tiny units", rnorm(9, .002, sqrt(v + 4e-6)), v)
  a("tied v", rnorm(8, .2, .4), rep(c(.05, .2), 4)); a("equal v", rnorm(8, .2, .4), rep(.05, 8))
  L
}

# ---- jobs for the worker processes ----
job_mv <- function(j) {
  suppressPackageStartupMessages(library(metafor)); d <- j$rows; P <- length(unique(d$outcome))
  V <- vcalc(vi, cluster = study, obs = outcome, rho = j$rho, data = d)
  if (j$mod == "levels") d <- cbind(d, g2 = as.numeric(d$x == 2), g3 = as.numeric(d$x == 3))                                    # a moderator with three categories
  mods <- switch(j$mod, levels = ~ outcome - 1 + g2 + g3, none = ~ outcome - 1, separate = ~ outcome - 1 + outcome:x, common = ~ outcome - 1 + x)
  btt <- if (j$mod != "none") (P + 1):(P + switch(j$mod, separate = P, levels = 2, 1))   # QM tests the moderator only
  fit <- function(o) try0(rma.mv(yi, V, mods = mods, btt = btt, random = ~ outcome | study, struct = c(CS = "CS", Diag = "DIAG", UN = "UN")[[j$struct]],
    method = j$method, data = d, test = j$test, control = o))
  fits <- Filter(Negate(is.null), lapply(list(
    list(optimizer = "nlminb", rel.tol = 1e-13, iter.max = 5000, eval.max = 5000),
    list(optimizer = "optim", optmethod = "BFGS", reltol = 1e-14, maxit = 5000),
    list(optimizer = "optim", optmethod = "Nelder-Mead", reltol = 1e-14, maxit = 20000)), fit))
  if (!length(fits)) return(NULL)
  f <- fits[[which.max(sapply(fits, function(f) as.numeric(logLik(f))))]]
  # Near rho = 1 all three can stop short of the maximum: once more from the best values
  again <- fit(c(list(optimizer = "optim", optmethod = "Nelder-Mead", reltol = 1e-12, maxit = 20000, tau2.init = f$tau2), if (j$struct != "Diag") list(rho.init = f$rho)))
  if (!is.null(again) && as.numeric(logLik(again)) > as.numeric(logLik(f)) + 1e-7) f <- again
  # metafor's CS allows rho down to -1, where the 3 x 3 matrix is not a covariance matrix
  if (j$struct == "CS" && f$rho < -1 / (P - 1) + 1e-3) return(NULL)
  # I2 per outcome from V and X of the fitted model: 100 tau2 / (tau2 + left / tr(P)), as on metafor's website ("I^2 for Multilevel and Multivariate
  # Models"), where left is the number of effects minus 1. The website has no formula per outcome with moderators. The app's rule: the number of effects
  # minus the coefficients of that outcome alone, minus a part of each shared slope: n / (number of effects on the outcomes in which its column varies)
  W <- solve(as.matrix(f$V)); X <- model.matrix(f); Pm <- W - W %*% X %*% solve(t(X) %*% W %*% X) %*% t(X) %*% W
  n <- as.vector(table(d$outcome)); left <- n
  for (i in seq_len(ncol(X))) {
    shares <- as.vector(tapply(X[, i], d$outcome, function(v) any(v != v[1]))); if (!any(shares)) shares <- as.vector(tapply(X[, i], d$outcome, function(v) any(v != 0)))
    left <- left - shares * n / sum(n[shares])
  }
  I2 <- 100 * f$tau2 / (f$tau2 + left / as.vector(tapply(diag(Pm), d$outcome, sum)))
  list(kind = "Multivariate", data = j, expected = list(I2 = I(ifelse(left > 1e-8, I2, NA)), outcomes = I(sort(unique(d$outcome))), ll = as.numeric(logLik(f)), names = I(rownames(f$beta)), beta = I(as.numeric(f$beta)),
    se = I(as.numeric(f$se)), lo = I(as.numeric(f$ci.lb)), p = I(as.numeric(f$pval)), QE = f$QE, QM = f$QM, QMp = f$QMp,
    AIC = num1(AIC(f)), BIC = num1(BIC(f)), AICc = num1(AIC(f, correct = TRUE))))
}
job_ls <- function(j) {
  suppressPackageStartupMessages(library(metafor))
  a <- list(yi = j$yi, vi = j$vi, method = if (is.null(j$method)) "ML" else j$method, test = j$test); if (j$loc) a$mods <- cbind(x = j$x)
  r0 <- try0(do.call(rma, c(a, list(control = TIGHT)))); if (is.null(r0)) r0 <- try0(do.call(rma, a)); fits <- list()
  if (is.null(j$group)) { a$scale <- ~ z; a$data <- data.frame(z = j$z) } else { a$scale <- ~ group; a$data <- data.frame(group = j$group) }      # numbers, or categories
  start <- c(log(mean(j$vi)), rep(.3, if (is.null(j$group)) 1 else length(unique(j$group)) - 1))
  for (o in list(list(optimizer = "nlminb"), list(optimizer = "optim", optmethod = "BFGS", maxit = 5000, reltol = 1e-14),
                 list(optimizer = "optim", optmethod = "Nelder-Mead", maxit = 3000, reltol = 1e-13)))
    for (st in list(NULL, start)) { o$alpha.init <- st; f <- try0(do.call(rma, c(a, list(control = o)))); if (!is.null(f)) fits <- c(fits, list(f)) }
  if (!length(fits)) return(NULL)
  f <- fits[[which.max(sapply(fits, function(f) as.numeric(logLik(f))))]]
  list(kind = "Location-scale", data = j, expected = list(ll = as.numeric(logLik(f)), ll0 = if (is.null(r0)) NA else as.numeric(logLik(r0)),
    beta = I(as.numeric(f$beta)), se = I(as.numeric(f$se)), p = I(as.numeric(f$pval)), alpha = I(as.numeric(f$alpha)), sealpha = I(as.numeric(f$se.alpha)),
    palpha = I(as.numeric(f$pval.alpha)), QE = f$QE, QM = num1(f$QM), QMp = num1(f$QMp), QS = num1(f$QS), QSp = num1(f$QSp), AIC = num1(AIC(f)), BIC = num1(BIC(f))))
}
job_step <- function(j) {
  suppressPackageStartupMessages(library(metafor)); r <- rma(j$yi, j$vi, method = "ML", control = TIGHT)
  st <- c(j$steps, 1); z <- j$yi / sqrt(j$vi)
  p <- switch(j$alt, greater = pnorm(z, lower.tail = FALSE), less = pnorm(z), two.sided = 2 * pnorm(-abs(z)))
  n <- as.numeric(table(cut(p, c(0, st), include.lowest = TRUE))); if (n[1] == 0 || all(n[-1] == 0)) return(NULL)
  d <- ifelse(n == 0, 1, NA); d[1] <- 1                       # the weight of an empty interval cannot be estimated
  fits <- Filter(Negate(is.null), lapply(list(list(optimizer = "nlminb", rel.tol = 1e-14, iter.max = 5000, eval.max = 5000),
    list(optimizer = "optim", optmethod = "BFGS", reltol = 1e-14, maxit = 5000)), function(o)
      try0(selmodel(r, type = "stepfun", steps = st, delta = d, alternative = j$alt, control = o))))
  if (!length(fits)) return(NULL)
  f <- fits[[which.max(sapply(fits, function(f) as.numeric(logLik(f))))]]
  list(kind = "Step function", data = j, expected = list(ll = as.numeric(logLik(f)), mu = num1(f$beta), se = num1(f$se), tau2 = f$tau2,
    delta = I(as.numeric(f$delta)), LRT = num1(f$LRT), LRTdf = num1(f$LRTdf), LRTp = num1(f$LRTp)))
}
job_bayes <- function(j) {
  suppressWarnings(suppressPackageStartupMessages(library(bayesmeta)))
  b <- try0(bayesmeta(y = j$yi, sigma = sqrt(j$vi), mu.prior = c(mean = j$prior[1], sd = j$prior[2]),
                      tau.prior = function(t) dhalfnormal(t, scale = j$prior[3]))); if (is.null(b)) return(NULL)
  q <- c(.025, .975)
  list(kind = "Bayesian", data = j, expected = list(mu = b$summary[c("mean", "sd"), "mu"], tau = b$summary[c("mean", "sd"), "tau"],
    muCI = sapply(q, function(p) b$qposterior(mu.p = p)), tauCI = sapply(q, function(p) b$qposterior(tau.p = p)), logBF = -log(b$bayesfactor[1, "mu=0"])))
}
job_perm <- function(j) {                                     # all orders of 6 studies
  suppressPackageStartupMessages(library(metafor)); r <- rma(j$yi, j$vi, mods = cbind(j$x, j$z), method = "DL", test = j$test)
  p <- permutest(r, exact = TRUE, progbar = FALSE)
  list(kind = "Permutation test", data = list(yi = j$yi, vi = j$vi, mods = list(x = j$x, z = j$z), transform = c("linear", "linear"), method = "DL", test = j$test), expected = list(orders = length(p$QM.perm), QMp = p$QMp))
}
# The same for each moderator too (as btt). Equal groups or equal effects: many orders have the same statistic (no random data)
perm_jobs <- function() {
  y <- c(.31, -.12, .45, .08, .62, .27, -.35, .5); v <- c(.04, .09, .02, .05, .12, .03, .08, .015); g4 <- rep(c("a", "b"), 4); half <- rep(c("a", "b"), each = 4)
  sets <- list(list(yi = y, vi = v, mods = list(g = half)), list(yi = y, vi = v, mods = list(g = g4)), list(yi = y, vi = rep(.05, 8), mods = list(g = half)), list(yi = c(.1, .1, .4, .4, .1, .4, .7, .7), vi = rep(.02, 8), mods = list(g = g4)),
               list(yi = 1000 * y, vi = 1e6 * v, mods = list(g = half)), list(yi = y[1:7], vi = v[1:7], mods = list(g = c("a", "b", "c", "a", "b", "c", "a"))), list(yi = y[1:6], vi = v[1:6], mods = list(g = g4[1:6], x = c(1, 2, 2, 5, 3, 3))),
               list(yi = y[1:6], vi = v[1:6], mods = list(x = c(-1, 0, 1, -1, 0, 1))), list(yi = y[1:6], vi = rep(.05, 6), mods = list(x = c(1, 2, 3, 4, 5, 6), g = g4[1:6])))
  unlist(lapply(sets, function(d) lapply(c("REML", "DL"), function(m) lapply(c("z", "knha", "t"), function(test) list(job = "orders", data = c(d, list(method = m, test = test)))))), recursive = FALSE) |> unlist(recursive = FALSE)
}
job_orders <- function(j) {
  suppressPackageStartupMessages(library(metafor)); d <- j$data; X <- model.matrix(~ ., as.data.frame(d$mods)); terms <- attr(X, "assign")
  tight <- replace(TIGHT, "threshold", TIGHT$threshold * max(1, median(d$vi)))         # in units of vi: else REML fails for some orders, and permutest() leaves those out
  p <- function(btt) permutest(rma(d$yi, d$vi, mods = X, intercept = FALSE, btt = btt, method = d$method, test = d$test, control = tight), exact = TRUE, progbar = FALSE)
  a <- p(which(terms > 0)); each <- if (max(terms) == 1) a$QMp else sapply(1:max(terms), function(t) p(which(terms == t))$QMp)
  list(kind = "Permutation test", data = c(d, list(transform = I(ifelse(names(d$mods) == "g", "group", "linear")))), expected = list(orders = sum(!is.na(a$QM.perm)), QMp = a$QMp, terms = I(each)))
}
job_quick <- function(j) { suppressPackageStartupMessages(library(metafor)); set.seed(j$seed); quick_checks() }
run_job <- function(j) switch(j$job, mv = job_mv(j), ls = job_ls(j), step = job_step(j), bayes = job_bayes(j), perm = job_perm(j), orders = job_orders(j), quick = job_quick(j))

model_jobs <- function() {
  jobs <- list(); add <- function(...) jobs[[length(jobs) + 1]] <<- list(...)
  # multivariate: K studies, P outcomes, a share of the outcomes missing
  mv <- function(name, K, P, tau, miss = .25, units = 1, uneq = FALSE, mu = rnorm(P, 0, .4)) {
    i <- mvn <<- mvn + 1
    repeat {
      d <- expand.grid(outcome = letters[1:P], study = 1:K, stringsAsFactors = FALSE)[, 2:1]; v <- if (uneq) 10^runif(K * P, -4, 1) else exp(runif(K * P, -4, -1))
      x <- round(rnorm(K), 3)[d$study]; u <- rnorm(K, 0, tau * sqrt(.5))[d$study] + rnorm(K * P, 0, tau * sqrt(.5))
      d$x <- x; d$vi <- signif(v * units^2, 6); d$yi <- signif((mu[match(d$outcome, letters)] + .2 * x + u + sqrt(v) * (sqrt(.5) * rnorm(K)[d$study] + sqrt(.5) * rnorm(K * P))) * units, 8)
      d <- d[runif(nrow(d)) > miss, ]; if (length(unique(d$outcome)) == P && all(table(d$outcome) >= 2)) break
    }
    for (s in c("CS", "Diag", "UN")) add(job = "mv", name = name, rows = d, struct = s, method = if (i %% 2) "REML" else "ML",
      rho = c(.5, .8, 0, -.2)[i %% 4 + 1], mod = c("none", "separate", "common")[i %% 3 + 1], test = if (i %% 4 == 0) "t" else "z")
  }
  mvn <- 0
  for (K in c(5, 12, 25)) for (P in 2:3) mv(sprintf("K%d P%d", K, P), K, P, sample(c(0, .3), 1))
  mv("tau 0", 10, 2, 0); mv("large units", 10, 2, .3, units = 300); mv("huge units", 10, 2, .3, units = 3000); mv("tiny units", 10, 2, .3, units = .01)
  mv("unequal v", 12, 2, .3, uneq = TRUE); mv("negative", 10, 2, .2, mu = c(-1, -.5)); mv("few studies", 4, 2, .2, miss = 0); mv("sparse", 12, 3, .3, miss = .5); mv("P4", 15, 4, .3)
  # A common slope: two small datasets with rho near 1, rho from 0 to .99, a moderator with three categories, missing outcomes, and a moderator that does not
  # vary within one outcome
  common <- function(name, study, outcome, x, yi, vi, rho, struct = "UN", mod = "common", method = "REML") for (r in rho) for (s in struct)
    add(job = "mv", name = name, rows = data.frame(study = study, outcome = outcome, x = x, vi = vi, yi = yi), struct = s, method = method, rho = r, mod = mod, test = "z")
  common("common slope, rho .95", c(1, 1, 2, 3, 3, 4, 4), c("a", "b", "b", "a", "b", "a", "b"), c(3.6, 3.6, -1.4, .4, .4, -3, -3), c(.332, .346, .11, .231, .302, .338, .357),
    c(.0074, .0133, .0116, .0049, .0087, .0074, .0133), .95)
  common("common slope, rho .99", rep(1:4, each = 2), rep(c("a", "b"), 4), rep(c(.6, 0, 0, -1.2), each = 2), c(.399, .51, .134, .073, -.08, -.258, .313, -.049),
    c(.0051, .0091, .0063, .0113, .0101, .0182, .0068, .0122), .99)
  i <- 1:36; all <- data.frame(study = rep(1:12, each = 3), outcome = rep(c("a", "b", "c"), 12)); all$x <- round(2 * sin(1.7 * all$study), 2)
  all$vi <- round(.004 + .02 * (cos(2.3 * i) + 1), 4); all$yi <- round(.3 + .1 * all$x + .25 * sin(2.9 * all$study) + .15 * cos(5.1 * i), 3)
  some <- all[!(i %in% c(2, 6, 9, 11, 14, 18, 21, 24, 27, 30, 33)), ]                                          # 12 effects on a, 9 on b, 4 on c
  for (d in list(all, some)) { name <- if (nrow(d) == 36) "common slope" else "common slope, missing outcomes"
    common(name, d$study, d$outcome, d$x, d$yi, d$vi, c(0, .3, .6, .9, .99), c("UN", "Diag"))
    common(paste0(name, ", three categories"), d$study, d$outcome, d$study %% 3 + 1, d$yi, d$vi, c(0, .5, .95), c("UN", "CS"), mod = "levels", method = "ML") }
  common("common slope, x constant in b", some$study, some$outcome, ifelse(some$outcome == "b", 1, some$x), some$yi, some$vi, .5)
  # location-scale: ML, and REML for the same data
  ls <- function(name, k, tau, units = 1, z = round(rnorm(k), 3), mu = .3) {
    v <- exp(runif(k, -4, -1)); x <- round(rnorm(k), 3); t2 <- exp(tau[1] + tau[2] * as.numeric(scale(z)))
    d <- list(yi = signif((mu + .2 * x + rnorm(k, 0, sqrt(v + t2))) * units, 8), vi = signif(v * units^2, 6))
    both <- function(...) { add(job = "ls", name = name, yi = d$yi, vi = d$vi, x = x, ...); add(job = "ls", name = name, yi = d$yi, vi = d$vi, x = x, ..., method = "REML") }
    for (loc in c(FALSE, TRUE)) { lsn <<- lsn + 1; both(z = z, loc = loc, test = c("z", "knha", "t")[lsn %% 3 + 1]) }
    # A categorical scale moderator: the thirds of z, so that nothing more is drawn
    if (k >= 12) { cats <<- cats + 1; both(group = c("a", "b", "c")[ceiling(rank(z, ties.method = "first") * 3 / k)], loc = cats %% 2 == 0, test = c("z", "knha", "t")[cats %% 3 + 1]) }
  }
  lsn <- cats <- 0
  for (k in c(8, 10, 15, 20, 30, 50)) ls(paste0("k", k), k, c(-1.5, sample(c(0, 1), 1)))
  ls("tau2=0", 12, c(-Inf, 0)); ls("large units", 15, c(-1.5, .7), 300); ls("huge units", 20, c(-1.5, .7), 3000); ls("tiny units", 20, c(-1.5, .7), .01)
  ls("year", 25, c(-1.5, .7), z = sample(1980:2020, 25, TRUE)); ls("sample size", 25, c(-1.5, -.7), z = sample(20:3000, 25))
  ls("small z", 20, c(-1.5, .7), z = signif(runif(20, 0, .002), 3)); ls("binary z", 20, c(-1.5, .7), z = rep(0:1, 10)); ls("negative", 20, c(-1.5, .5), mu = -1)
  # step-function selection models, data with publication bias
  stp <- 0
  step <- function(name, k, mu, tau, keep, units = 1, yi = NULL, vi = NULL) {
    if (is.null(yi)) { yi <- vi <- numeric(); while (length(yi) < k) { v <- runif(1, .08, .5)^2; e <- rnorm(1, mu, sqrt(v + tau^2)); if (e / sqrt(v) > 1.96 || runif(1) < keep) { yi <- c(yi, e); vi <- c(vi, v) } } }
    for (s in list(.025, c(.025, .5), c(.025, .05, .1, .25, .5))) if (length(yi) >= length(s) + 3) { stp <<- stp + 1
      add(job = "step", name = name, yi = signif(yi * units, 8), vi = signif(vi * units^2, 6), steps = base::I(s), alt = c("greater", "two.sided", "less", "greater")[stp %% 4 + 1]) }
  }
  for (k in c(8, 12, 20, 30)) for (tau in c(0, .2)) step(sprintf("k%d tau%g", k, tau), k, sample(c(.1, .4), 1), tau, .2)
  step("large units", 20, .3, .2, .3, 300); step("huge units", 25, .3, .2, .3, 3000); step("hackshaw", yi = as.numeric(dat.hackshaw1998$yi), vi = as.numeric(dat.hackshaw1998$vi))
  # Bayesian
  byn <- 0
  for (d in c(edge_sets(), list(list(name = "k=2", yi = c(.1, .5), vi = c(.03, .05)), list(name = "k=2 far apart", yi = c(-1, 3), vi = c(.03, .05))))) {
    u <- switch(d$name, "large units" = 300, "huge units" = 3000, "tiny units" = .01, 1)
    byn <- byn + 1                                            # slow, so one prior per dataset
    add(job = "bayes", name = d$name, yi = d$yi, vi = d$vi, prior = (if (byn %% 2) c(0, 1, .5) else c(.2, 2, 1)) * u)
  }
  for (t in c("z", "knha", "t")) add(job = "perm", yi = signif(rnorm(6, .3, .4), 6), vi = signif(exp(runif(6, -4, -1)), 6), x = round(rnorm(6), 3), z = round(rnorm(6), 3), test = t)
  jobs[order(sapply(jobs, `[[`, "job") != "bayes")]          # slowest first
}

# ---- quick analyses ----
quick_checks <- function() {
  out <- list(); rec <- function(kind, data, ...) out[[length(out) + 1]] <<- list(kind = kind, data = data, expected = list(...))
  fit <- function(d, m, t = "z", ...) try0(rma(d$yi, d$vi, method = m, test = t, control = if (m == "PM") list(tau2.max = 1e9, tol = 1e-12) else TIGHT, ...))
  co  <- function(m, i, cols = 1:4) { s <- summary(m)$coefficients; if (nrow(s) < i) rep(NA, length(cols)) else as.numeric(s[i, cols]) }
  for (d in edge_sets()) {
    k <- length(d$yi); se <- sqrt(d$vi); x <- round(rnorm(k), 3)
    # influence, BLUP, cumulative
    if (k >= 4) for (mt in list(c("REML", "z"), c("DL", "knha"), c("PM", "t"))) {
      dd <- c(d, list(method = mt[1], test = mt[2])); r <- fit(d, mt[1], mt[2]); if (is.null(r)) next
      i <- try0(influence(r)); rs <- try0(rstandard(r)); b <- try0(blup(r)); cu <- try0(cumul(r))
      if (!is.null(i) && !is.null(rs) && !anyNA(i$inf$dffits)) rec("Influence diagnostics", dd, stdResidual = rs$z, DFFITS = i$inf$dffits, cookD = i$inf$cook.d, covRatio = i$inf$cov.r, hat = i$inf$hat, DFBETA = as.numeric(i$dfbs[[1]]))
      if (!is.null(b) && r$tau2 > mean(d$vi) / 1000) rec("BLUP", dd, blup = b$pred, se_blup = b$se, ci_lb = b$pi.lb, ci_ub = b$pi.ub)
      if (!is.null(cu) && !anyNA(cu$estimate)) rec("Cumulative", dd, RE = cu$estimate[-1], seRE = cu$se[-1], ciLow = cu$ci.lb[-1], ciHigh = cu$ci.ub[-1])
    }
    # subgroups, contrasts, residuals and fit statistics of a regression
    if (k >= 8) { g <- sample(rep(c("a", "b", "c"), length.out = k)); m <- factor(g); f <- rma(d$yi, d$vi, mods = ~ m, method = "FE")
      for (t in c("z", "knha")) { gs <- lapply(levels(m), function(l) fit(list(yi = d$yi[g == l], vi = d$vi[g == l]), "REML", t))
        if (!any(sapply(gs, is.null))) rec("Subgroups", c(d, list(group = g, test = t)), QB = num1(f$QM), p = num1(f$QMp), QW = num1(f$QE), est = sapply(gs, function(r) num1(r$beta)), se = sapply(gs, function(r) num1(r$se)), lo = sapply(gs, function(r) num1(r$ci.lb))) }
      for (t in c("z", "knha", "t")) for (me in c("REML", "DL")) { r <- fit(d, me, t, mods = ~ m + x); if (is.null(r)) next
        L <- if (me == "DL") c(0, 1, -1, 0) else c(1, 1, 0, .5); a <- anova(r, X = rbind(L)); rs <- try0(rstandard(r)); b <- anova(r, btt = 2:3)
        rec("Meta-regression, contrasts", c(d, list(group = g, x = x, test = t, method = me, L = L)), est = num1(a$Xb), se = num1(a$se), p = num1(a$pval), seb = as.numeric(r$se), QM = num1(r$QM), QMp = num1(r$QMp),
            groupP = num1(b$QMp), resid = if (is.null(rs)) NA else rs$z, I2 = num1(r$I2), AIC = num1(AIC(r)), BIC = num1(BIC(r))) } }
    # intervals
    h <- try0(hc(rma(d$yi, d$vi, method = "DL"))); if (!is.null(h)) rec("Henmi-Copas", d, beta = num1(h$beta), se = num1(h$se), lo = num1(h$ci.lb), hi = num1(h$ci.ub))
    for (a in c(95, 90)) { r <- try0(rma(d$yi, d$vi, method = "REML", level = a, control = TIGHT)); if (is.null(r)) next
      cc <- try0(confint(r, control = list(tau2.max = 1e9, tol = 1e-12))$random); if (!is.null(cc)) rec("Q-profile CIs", c(d, list(alpha = 1 - a / 100)), tau2 = as.numeric(cc[1, 2:3]), I2 = as.numeric(cc[3, 2:3]), H2 = as.numeric(cc[4, 2:3]))
      for (m in c("ML", "REML")) { r <- try0(rma(d$yi, d$vi, method = m, level = a, control = TIGHT)); cc <- if (!is.null(r)) try0(confint(r, type = "PL", control = list(tau2.max = 1e9, tol = 1e-12))$random); if (!is.null(cc)) rec("Profile likelihood CI", c(d, list(alpha = 1 - a / 100, method = m)), tau2 = as.numeric(cc[1, 2:3]), est = r$tau2) } }
    # cluster-robust: nearly all studies on their own, or a few larger clusters
    if (k >= 5) for (cl in list(c(1:(k - 1), 1), sample(rep(1:max(3, ceiling(k / 2)), length.out = k)))) for (p in 1:2) { if (length(unique(cl)) <= p + 1) next
      r <- if (p == 1) fit(d, "REML") else fit(d, "REML", mods = ~ x); if (is.null(r)) next; b <- robust(r, cluster = cl, adjust = TRUE)
      rec(if (p == 1) "Cluster-robust" else "Cluster-robust regression", c(d, list(cluster = cl, x = x)), est = as.numeric(b$beta), se = as.numeric(b$se), lo = as.numeric(b$ci.lb), hi = as.numeric(b$ci.ub), p = as.numeric(b$pval)) }
    # bias
    if (length(unique(d$vi)) > 1) rec("PET-PEESE", d, pet = co(lm(d$yi ~ se, weights = 1 / d$vi), 1), fat = co(lm(d$yi ~ se, weights = 1 / d$vi), 2), peese = co(lm(d$yi ~ d$vi, weights = 1 / d$vi), 1),
      petP1 = pt(sign(coef(lm(d$yi ~ 1, weights = 1 / d$vi))) * co(lm(d$yi ~ se, weights = 1 / d$vi), 1)[3], k - 2, lower.tail = FALSE))
    o <- try0(fsn(d$yi, d$vi, type = "Orwin", target = .1, weighted = TRUE)); rec("Fail-safe N", d, rosenthal = num1(try0(fsn(d$yi, d$vi, type = "Rosenthal"))$fsnum), orwin = if (is.null(o)) NA else num1(o$fsnum))
    w <- function(s) { m <- lm(d$yi[s] ~ 1, weights = 1 / d$vi[s]); c(co(m, 1), as.numeric(confint(m))) }
    all <- w(rep(TRUE, k)); ad <- pnorm(abs(all[1]) / se - qnorm(.975)) + pnorm(-abs(all[1]) / se - qnorm(.975)) >= .8
    rec("WAAP-WLS", d, kAdequate = sum(ad), all = if (sum(ad) >= 2) w(ad) else all)
  }
  for (i in 1:20) {                                           # 2x2 tables: 4 and 9 have a zero cell, every fifth is large
    k <- c(3, 4, 5, 8, 12, 20, 40)[i %% 7 + 1]; n1 <- round(exp(runif(k, 3.5, 7))); n2 <- round(n1 * exp(runif(k, -.7, .7))); if (i %% 5 == 0) { n1 <- n1 * 200; n2 <- n2 * 200 }
    p2 <- runif(k, .1, .5); t2 <- data.frame(a = rbinom(k, n1, plogis(qlogis(p2) + rnorm(k, sample(c(-.6, 0, .6), 1), .3))), c = rbinom(k, n2, p2)); t2$b <- n1 - t2$a; t2$d <- n2 - t2$c; if (i %in% c(4, 9)) t2$a[1] <- 0
    N <- rowSums(t2); S <- t2$a + t2$c; e <- escalc("OR", ai = a, bi = b, ci = c, di = d, data = t2); ess <- 4 * (t2$a + t2$c) * (t2$b + t2$d) / N
    pt <- escalc("PETO", ai = a, bi = b, ci = c, di = d, data = t2, add = 0, to = "none", drop00 = FALSE); as <- escalc("AS", ai = a, bi = b, ci = c, di = d, data = t2)
    tp <- function(r) c(num1(r$zval), num1(r$pval)); dor <- escalc("OR", ai = a, bi = b, ci = c, di = d, data = t2, add = 1/2, to = "if0all")$yi
    rec("Harbord, Peters, Deeks, Ruecker", t2, harbord = tp(regtest(pt$yi, pt$vi, model = "lm")), ruecker = tp(regtest(as$yi, as$vi, model = "lm")),
        rueckerTau2 = { r <- regtest(as$yi, as$vi, model = "rma", method = "DL", test = "t"); c(tp(r), r$fit$tau2) },
        peters = co(lm(e$yi ~ I(1 / N), weights = S * (N - S) / N), 2, 3:4), deeks = co(lm(dor ~ I(1 / sqrt(ess)), weights = ess), 2, 3:4))
  }
  out
}

# Moderators with missing values, and moderators far from 0 (no random data)
moderator_checks <- function() {
  out <- list(); rec <- function(kind, data, ...) out[[length(out) + 1]] <<- list(kind = kind, data = data, expected = list(...))
  n1 <- function(x) as.numeric(x); tests <- function(r, btt) lapply(btt, function(b) num1(anova(r, btt = b)$QM))
  rcs3 <- function(x) { q <- quantile(x, c(.1, .5, .9)); unclass(splines::ns(x, knots = q[2], Boundary.knots = q[c(1, 3)])) }
  # 1. metafor leaves out studies without a value for a moderator, and then makes the categories and curves. In BCG, study 7 is given the only "a_new", which
  #    would come first, and no year. dat.bangertdrowns2004 has missing values of its own
  b <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg)
  b <- data.frame(yi = signif(n1(b$yi), 10), vi = signif(n1(b$vi), 10), lat = b$ablat, year = b$year, alloc = replace(b$alloc, 7, "a_new")); b$year[c(1, 7)] <- NA
  s <- dat.bangertdrowns2004; s <- data.frame(yi = n1(s$yi), vi = n1(s$vi), length = s$length, wic = s$wic, meta = s$meta, grade = paste0("g", s$grade))
  s$grade[is.na(s$meta)] <- "a_new"; s$length[which(is.na(s$meta))[1]] <- 200
  used <- function(d, v) d[complete.cases(d[v]), ]
  for (m in list(list(b, c("alloc", "year"), c("group", "linear"), ~ alloc + year, list(2:3, 4)), list(b, c("lat", "year"), c("rcs3", "linear"), ~ rcs3(lat) + year, list(2:3, 4)),
                 list(b, c("lat", "year"), c("poly2", "linear"), ~ base::I(lat - 30) + base::I((lat - 30)^2) + year, list(2:3, 4)),
                 list(s, c("grade", "length", "meta"), c("group", "rcs3", "linear"), ~ grade + rcs3(length) + meta, list(2:4, 5:6, 7)))) for (test in c("z", "knha")) {
    u <- used(m[[1]], m[[2]]); X <- model.matrix(m[[4]], u)[, -1]; r <- rma(u$yi, u$vi, mods = X, test = test, control = TIGHT)
    rec("Regression, missing values", c(as.list(m[[1]][c("yi", "vi")]), list(mods = as.list(m[[1]][m[[2]]]), transform = m[[3]], test = test)), studies = r$k, QM = num1(r$QM), QMp = num1(r$QMp),
        tau2 = num1(r$tau2), QE = num1(r$QE), I2 = num1(r$I2), ll = num1(logLik(r)), terms = n1(tests(r, m[[5]])))
  }
  u <- used(s, c("grade", "length", "meta", "wic")); X <- model.matrix(~ grade + rcs3(length), u)[, -1]
  ls <- function(X, Z, d, method) { f <- lapply(list(list(optimizer = "nlminb"), list(optimizer = "optim", optmethod = "BFGS", maxit = 5000, reltol = 1e-14), list(optimizer = "optim", optmethod = "Nelder-Mead", maxit = 20000, reltol = 1e-15)),
      function(o) try0(rma(yi, vi, mods = X, scale = Z, data = d, method = method, control = o))); f <- Filter(Negate(is.null), f); f[[which.max(sapply(f, function(r) as.numeric(logLik(r))))]] }
  reml <- function(method) if (method == "REML") list(method = method)               # in the data of a record; without it: ML
  for (me in c("ML", "REML")) { r <- ls(X, ~ meta + wic, u, me)
    rec("Location-scale, missing values", c(as.list(s[c("yi", "vi")]), list(mods = as.list(s[c("grade", "length", "meta", "wic")])), reml(me)), studies = r$k, ll = num1(logLik(r)), QE = num1(r$QE), QM = num1(r$QM), QS = num1(r$QS),
        alpha = n1(r$alpha), terms = n1(tests(r, list(2:4, 5:6))), AIC = num1(AIC(r)), BIC = num1(BIC(r))) }

  # 2. x + m in place of x, with the product of x and z in the model. metafor stops, or loses digits, if m is large. But it is the same model:
  #    only the intercept and the coefficient of z differ, by -m times the coefficients of x and x*z. So the values are those of the model with x
  b <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg); b <- data.frame(yi = signif(n1(b$yi), 10), vi = signif(n1(b$vi), 10), x = b$year - 1960, z = b$ablat)
  s <- used(dat.bangertdrowns2004, "wic"); s <- data.frame(yi = n1(s$yi), vi = n1(s$vi), x = s$year - 1985, z = s$wic)
  o <- data.frame(yi = c(.47, -.32, .20, -.60, .40, -.12, .26, -.31, .56, -.39, .31, -.25, .12, -.44), vi = c(.0075, .0077, .0057, .0008, .0021, .0014, .0029, .0015, .0148, .0304, .0061, .0050, .0040, .0030),
    study = rep(1:7, each = 2), outcome = rep(c("a", "b"), 7), x = rep(c(-4, -1, -10, 2, 5, -3, 4), each = 2), z = rep(c(3, 9, 1, 4, 8, 2, 5), each = 2))
  at <- function(r, m, p, ix) { L <- diag(p); L[ix$first, ix$x] <- -m; L[ix$z, ix$xz] <- -m; list(beta = n1(L %*% r$beta), se = sqrt(diag(L %*% r$vb %*% t(L)))) }
  ix <- list(first = 1, x = 2, z = 3, xz = 4)
  for (m in c(0, 1960, 1e5, 1e7)) {
    for (test in c("z", "knha")) { r <- rma(yi, vi, mods = ~ x * z, data = b, test = test, control = TIGHT); a <- at(r, m, 4, ix)
      rec("Regression, moderator far from 0", c(as.list(b), list(m = m, test = test)), beta = a$beta, se = a$se, QM = num1(r$QM), QMp = num1(r$QMp), tau2 = num1(r$tau2), QE = num1(r$QE), I2 = num1(r$I2),
          ll = num1(logLik(r)), terms = c(num1(anova(r, btt = 2)$QM), num1(anova(r, X = rbind(c(0, 0, 1, -m)))$QM), num1(anova(r, btt = 4)$QM))) }
    X <- cbind(s$x, s$z, s$x * s$z); L <- diag(4); L[1, 2] <- -m; L[3, 4] <- -m
    for (me in c("ML", "REML")) { r <- ls(X, ~ x * z, s, me); a <- at(r, m, 4, ix)
      rec("Location-scale, moderator far from 0", c(as.list(s), list(m = m), reml(me)), ll = num1(logLik(r)), beta = a$beta, se = a$se, QM = num1(r$QM), QE = num1(r$QE), QS = num1(r$QS),
          alpha = n1(L %*% r$alpha), sealpha = sqrt(diag(L %*% r$va %*% t(L))), AIC = num1(AIC(r)), BIC = num1(BIC(r))) }
    V <- vcalc(vi, cluster = study, obs = outcome, rho = .5, data = o); r <- rma.mv(yi, V, mods = ~ outcome + x * z - 1, btt = 3:5, random = ~ outcome | study, struct = "CS", data = o, control = list(optimizer = "optim", optmethod = "BFGS", reltol = 1e-14, maxit = 5000))
    a <- at(r, m, 5, list(first = 1:2, x = 3, z = 4, xz = 5))
    rec("Multivariate, moderator far from 0", c(as.list(o), list(m = m)), ll = num1(logLik(r)), beta = a$beta, se = a$se, QM = num1(r$QM), QE = num1(r$QE))
  }
  out
}

# Small functions that no other check covers, and data at the limits of what numbers can hold (no random data)
helper_checks <- function() {
  out <- list(); rec <- function(kind, data, ...) out[[length(out) + 1]] <<- list(kind = kind, data = data, expected = list(...))
  n1 <- function(x) as.numeric(x)
  b <- escalc("RR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg); bcg <- list(name = "BCG", yi = signif(n1(b$yi), 10), vi = signif(n1(b$vi), 10))
  y <- c(.3, -.1, .5, .2, .8, 0, .4, .1, .6, .25); v <- c(.04, .09, .02, .05, .12, .03, .08, .015, .06, .1); wide <- c(1e-8, 1e-6, 1e-4, .01, 1, 100, 1e4, 1e6, .001, .1)
  sets <- list(bcg, list(name = "variances from 1e-8 to 1e6", yi = y, vi = wide), list(name = "the same, large effects", yi = 100 * y, vi = wide), list(name = "costs, SE in the millions", yi = 2e6 * y, vi = 2e13 * v),
               list(name = "one tiny variance", yi = y, vi = c(1e-8, v[-1])), list(name = "one huge variance", yi = y, vi = c(1e6, v[-1])), list(name = "tiny units", yi = 1e-2 * y, vi = 1e-4 * v), list(name = "3 studies", yi = y[1:3], vi = v[1:3]))

  p <- list(c(.01, .04, .002, .15), c(.03, .03, .03), c(.5, .4, .9, .7, .6), c(0, 1, .05), .2, c(.012, .011, .013, .049, .001, .25, .02))
  for (x in p) rec("Adjusted p-values", list(p = base::I(x)), holm = p.adjust(x, "holm"), bonferroni = p.adjust(x, "bonferroni"))
  d <- c(-6, -1, -.2, 0, .35, 1, 2.5, 8); rec("Probability of superiority", list(d = d), estimate = transf.dtocles(d))

  # GENQM is left out where rma() needs half a minute and then stops with an error.
  # The nine priors of the table "other priors"
  g <- expand.grid(mu = c(.5, 1, 2), tau = c(.25, .5, 1)); f <- lapply(1:9, function(i) bayesmeta::bayesmeta(y = bcg$yi, sigma = sqrt(bcg$vi), mu.prior = c(mean = 0, sd = g$mu[i]), tau.prior = function(t) bayesmeta::dhalfnormal(t, scale = g$tau[i])))
  rec("Bayesian, other priors", c(bcg, list(sigma_mu = g$mu, sigma_tau = g$tau)), mean = sapply(f, function(b) b$summary["mean", "mu"]), sd = sapply(f, function(b) b$summary["sd", "mu"]),
      lo = sapply(f, function(b) b$qposterior(mu.p = .025)), hi = sapply(f, function(b) b$qposterior(mu.p = .975)), logBF = sapply(f, function(b) -log(b$bayesfactor[1, "mu=0"])))
  # Every estimator, as in the table of estimators. The weights of GENQ are those of the app; the estimate is the one with weights 1/(vi + tau2)
  one <- function(d, m, test, mods = NULL) { m0 <- if (m == "SQGENQ") "GENQ" else if (m == "EBLUP") "REML" else m
    a <- list(yi = d$yi, vi = d$vi, method = m0, control = if (m %in% c("PM", "PMM", "GENQM")) list(tau2.max = 1e6 * max(d$vi), tol = 1e-13 * max(1, median(d$vi))) else TIGHT)
    if (m %in% c("GENQ", "GENQM")) a$weights <- 1 / d$vi; if (m == "SQGENQ") a$weights <- sqrt(1 / d$vi); if (!is.null(mods)) a$mods <- mods
    r <- try0(do.call(rma, a)); if (is.null(r)) return(NULL)
    a <- list(yi = d$yi, vi = d$vi, tau2 = r$tau2, test = test); if (!is.null(mods)) a$mods <- mods
    f <- do.call(rma, a); list(tau2 = r$tau2, est = n1(f$beta), se = n1(f$se), lo = n1(f$ci.lb), hi = n1(f$ci.ub), I2 = f$I2, QE = f$QE, QM = num1(f$QM)) }
  for (d in sets) for (test in c("z", "knha")) { M <- c("REML", "DL", "PM", "ML", "EB", "HE", "HS", "SJ", "GENQ", "DLIT", "PMM", "GENQM", "SQGENQ", "HSk", "EBLUP"); if (max(d$vi) / min(d$vi) > 1e10) M <- setdiff(M, "GENQM"); r <- lapply(M, function(m) one(d, m, test)); ok <- !sapply(r, is.null)
    pick <- function(x) sapply(r[ok], function(f) f[[x]])
    rec("Table of estimators", c(d, list(test = test, methods = M[ok])), tau2 = pick("tau2"), est = pick("est"), lo = pick("lo"), hi = pick("hi"), I2 = pick("I2")) }

  # Few studies, and many: GENQM with moderators
  k <- 60; i <- 1:k; big <- list(name = "60 studies", yi = round(.2 + .3 * sin(i) + .001 * (i %% 17), 6), vi = round(.01 + .09 * (cos(3 * i) + 1), 6), x = i %% 17, z = (i * 7) %% 11)
  few <- list(name = "3 studies", yi = y[1:3], vi = v[1:3], x = c(1, 2, 4)); mid <- list(name = "10 studies", yi = y, vi = v, x = c(1, 5, 2, 8, 3, 9, 4, 7, 6, 10), z = c(2, 7, 1, 8, 2, 8, 1, 8, 2, 8))
  for (d in list(few, mid, big)) for (m in c("GENQM", "PMM", "PM")) { r <- one(d, m, "z", cbind(d$x, d$z)); if (!is.null(r)) rec("Regression, few and many studies", c(d, list(method = m)), tau2 = r$tau2, beta = r$est, se = r$se, QE = r$QE, QM = r$QM) }
  d <- mid; d$vi <- rep(.05, 10)       # equal variances: the app's VIF is that of an unweighted regression, metafor's of the weighted one
  for (u in c(1, 1e-5, 1e5)) { r <- rma(d$yi, d$vi, mods = cbind(x = d$x, z = d$z), method = "DL"); rec("Variance inflation", c(d, list(units = u)), vif = n1(sapply(vif(r)$vif, function(a) a$vif))) }

  for (d in sets) {
    pdf(NULL); a <- baujat(rma(d$yi, d$vi, method = "EE")); dev.off(); rec("Baujat", d, x = a$x, influence = a$y)
    r <- try0(confint(rma(d$yi, d$vi, method = "DL"), control = list(tau2.max = 1e8 * max(d$vi), tol = 1e-13 * max(d$vi)))$random); if (!is.null(r)) rec("Q-profile CIs", c(d, list(alpha = .05)), tau2 = n1(r[1, 2:3]), I2 = n1(r[3, 2:3]), H2 = n1(r[4, 2:3]))
    if (length(d$yi) > 3) for (m in c("DL", "HE", "PM")) { l <- lapply(seq_along(d$yi), function(j) one(list(yi = d$yi[-j], vi = d$vi[-j]), m, "knha"))
      rec("Leave-one-out, extreme data", c(d, list(method = m)), est = sapply(l, function(r) r$est), se = sapply(l, function(r) r$se), tau2 = sapply(l, function(r) r$tau2), I2 = sapply(l, function(r) r$I2)) }
  }
  out
}

# Location-scale models in which some scale coefficients are infinite, because the effects of one or two categories are too equal for a tau2 above 0 (no random data).
# metafor gives an SE of 1,000 or much more for an infinite coefficient, or no SEs at all. So one infinite coefficient per such category (hold) is kept at a fixed value, with
# alpha =. The log-likelihood must stay that of the free fit, and the SEs of the finite coefficients are then those of metafor without trouble.
# none: the coefficients without a finite value. If the reference category (the intercept) has tau2 = 0, these are all coefficients of its moderator.
infinite_scale_checks <- function() {
  out <- list(); i <- 1:30; wave <- function(x) sin(2.3 * x) + cos(4.1 * x)
  base <- data.frame(g = rep(c("a", "b", "c"), 10), h = rep(c("u", "v", "v", "u", "u"), 6), x = round(2 * sin(1.9 * i), 2), n = round(20 * exp(8.5 * ((11 * i) %% 30) / 30)), vi = round(.02 + .015 * cos(3.7 * i), 4))
  cases <- list(
    list("category b", zero = "b", scale = ~ g, hold = "gb"),
    list("category c, and a number", zero = "c", scale = ~ g + x, hold = "gc"),
    list("category b, and sample size", zero = "b", scale = ~ g + n, hold = "gb"),
    list("reference category, and a number", zero = "a", scale = ~ g + x, hold = "intrcpt", none = c("intrcpt", "gb", "gc")),
    list("reference category, and another category", zero = "a", scale = ~ h + g, hold = "intrcpt", none = c("intrcpt", "gb", "gc")),
    list("category b, and another with a test", zero = "b", scale = ~ h + g + x, hold = "gb"),
    list("a category of h, and the 3 categories of g", zero = "v", scale = ~ h + g, hold = "hv"),
    list("two categories, and a number", zero = c("b", "c"), scale = ~ g + x, hold = c("gb", "gc")),
    list("reference category only", zero = "a", scale = ~ g, hold = "intrcpt", none = c("intrcpt", "gb", "gc")),
    list("all studies", zero = c("a", "b", "c"), scale = ~ g, hold = "intrcpt", none = c("intrcpt", "gb", "gc")))
  run <- 0
  for (case in cases) for (method in c("REML", "ML")) {
    run <- run + 1; units <- c(1, 1000, .001)[run %% 5 %% 3 + 1]; test <- c("z", "t", "knha")[run %% 3 + 1]; loc <- run %% 4 > 1; d <- base; q <- ncol(model.matrix(case$scale, d))
    d$yi <- signif(units * round(.3 + loc * .1 * d$x + ifelse(d$g %in% case$zero | d$h %in% case$zero, .1 * sqrt(d$vi), .35) * wave(i), 3), 8); d$vi <- signif(units^2 * d$vi, 8)
    names <- sub("(Intercept)", "intrcpt", colnames(model.matrix(case$scale, d)), fixed = TRUE); level <- log(mean(d$vi)); none <- if (is.null(case$none)) case$hold else case$none
    fit <- function(alpha, start, ...) { f <- Filter(Negate(is.null), lapply(c(-1, 1), function(more) try0(rma(yi, vi, mods = if (loc) ~ x else ~ 1, scale = case$scale, data = transform(d, n = n / 1e4), method = method, test = test,
      alpha = alpha, control = list(alpha.init = start + more * (names == names[!(names %in% case$hold)][1]), ...))))); f[[which.max(sapply(f, function(r) as.numeric(logLik(r))))]] }
    free <- held <- fit(NA, ifelse(names == "intrcpt", level, 0))
    if (length(none) < q) {                                   # metafor searches better with n in units of 10,000
      at <- if (case$hold[1] == "intrcpt") ifelse(names == "intrcpt", level - 25, ifelse(names %in% none, 25, 0)) else ifelse(names == "intrcpt", level, ifelse(names %in% none, -25, 0))
      held <- fit(ifelse(names %in% case$hold, at, NA), at, optimizer = "optim", optmethod = "BFGS", maxit = 5000, reltol = 1e-15); stopifnot(abs(as.numeric(logLik(held)) - as.numeric(logLik(free))) < 1e-5) }
    terms <- attr(model.matrix(case$scale, d), "assign"); ok <- !(names %in% none); whole <- sapply(seq_len(max(terms)), function(t) all(ok[terms == t]))
    tests <- lapply(seq_len(max(terms)), function(t) if (whole[t]) anova(held, att = which(terms == t)) else NULL); num <- function(x) ifelse(ok, as.numeric(x) / ifelse(names == "n", 1e4, 1), NA)
    out[[run]] <- list(kind = "Location-scale, infinite coefficients", data = list(name = case[[1]], yi = d$yi, vi = d$vi, mods = as.list(d[c("g", "h", "x", "n")]), scale = base::I(all.vars(case$scale)), loc = loc, method = method, test = test),
      expected = list(ll = as.numeric(logLik(free)), beta = base::I(as.numeric(free$beta)), se = base::I(as.numeric(free$se)), none = base::I(as.numeric(!ok)), alpha = base::I(num(held$alpha)), sealpha = base::I(num(held$se.alpha)), palpha = base::I(ifelse(ok, held$pval.alpha, NA)),
        lo = base::I(num(held$ci.lb.alpha)), terms = base::I(sapply(tests, function(t) if (is.null(t)) NA else num1(t$QS))), termsP = base::I(sapply(tests, function(t) if (is.null(t)) NA else num1(t$QSp)))))
  }
  out
}

crosscheck_models <- function(cl) {
  parallel::clusterExport(cl, c("num1", "try0", "TIGHT", "job_mv", "job_ls", "job_step", "job_bayes", "job_perm", "job_orders", "job_quick", "quick_checks", "edge_sets"))
  # The quick analyses are one job; each job returns a list of records or one record.
  jobs <- c(list(list(job = "quick", seed = sample.int(1e6, 1))), model_jobs(), perm_jobs())
  res <- unlist(lapply(parallel::parLapplyLB(cl, jobs, run_job, chunk.size = 1), function(r) if (is.null(r) || is.null(r$kind)) r else list(r)), recursive = FALSE)
  res <- c(res, moderator_checks(), helper_checks(), infinite_scale_checks())
  rapply(res, function(x) { x[] <- signif(x, 10); x }, classes = "numeric", how = "replace")   # keeps the file small
}
