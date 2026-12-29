# =============================================================================
# ui_reference.R — numbers that the app must show on screen and in its reports
#
#   Rscript scripts/ui_reference.R      writes js/tests/ui_reference.json (a few seconds)
#
# js/tests/harness/run-ui-datasets.mjs types the data into the real page and compares the screen and both reports with
# these values, at 90%, 95% and 99%. The rule of crosscheck.R applies: every value comes from metafor, bayesmeta or
# base R, never from a copy of an app formula.
# =============================================================================
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(metadat); library(bayesmeta); library(jsonlite) }))
TIGHT  <- list(threshold = 1e-12, maxiter = 20000, stepadj = .5)
LEVELS <- c(90, 95, 99)
quiet  <- function(e) suppressWarnings(suppressMessages(e))
rows   <- function(...) unname(lapply(split(d <- data.frame(...), seq_len(nrow(d))), function(r) unname(as.list(r))))
by_level <- function(f) setNames(lapply(LEVELS, f), LEVELS)

# Everything about one pooled analysis at one level, on the analysis scale (log for ratios)
pooled <- function(yi, vi, level, test = "z") {
  f  <- function(...) quiet(rma(yi, vi, method = "REML", test = test, level = level, control = TIGHT, ...))
  r  <- f(); fe <- rma(yi, vi, method = "FE", level = level); p <- predict(r); ci <- confint(r, control = list(tau2.max = 1e5, tol = 1e-12))$random
  dl <- rma(yi, vi, method = "DL", test = test, level = level); l <- quiet(leave1out(r)); i <- quiet(influence(r)); s <- summary(escalc(yi = yi, vi = vi), level = level)
  h  <- hc(rma(yi, vi, method = "DL", level = level), control = list(tol = 1e-12)); e <- summary(lm(yi ~ sqrt(vi), weights = 1 / vi))$coefficients[2, ]; b <- quiet(ranktest(yi, vi)); bl <- blup(r)
  list(
    RE = c(r$beta, r$se, r$ci.lb, r$ci.ub), stat = r$zval, p = r$pval, PI = c(p$pi.lb, p$pi.ub), FE = c(fe$beta, fe$se, fe$ci.lb, fe$ci.ub),
    tau2 = c(r$tau2, ci["tau^2", 2:3]), I2 = c(r$I2, ci["I^2(%)", 2:3]), H2 = ci["H^2", 2:3], H2est = r$H2, Q = c(r$QE, r$k - 1, r$QEp),
    studies = rows(yi, s$ci.lb, s$ci.ub, sqrt(vi), weights(r), weights(fe)),
    loo = rows(l$estimate, l$ci.lb, l$ci.ub, l$I2, l$tau2, l$pval), DL = c(dl$beta, dl$ci.lb, dl$ci.ub, dl$tau2, dl$I2),
    influence = rows(l$estimate, rstandard(r)$z, i$inf$dffits, i$inf$cov.r, i$inf$hat, i$inf$cook.d),
    henmiCopas = c(h$beta, h$ci.lb, h$ci.ub), egger = c(e[[1]], e[[4]]), begg = c(b$tau, b$pval))
}
# The grid of the prior sensitivity table. Each prior is fitted once, for all levels, in its own process.
bayes <- function(yi, vi) {
  cl <- parallel::makeCluster(max(1, min(9, parallel::detectCores() - 2))); on.exit(parallel::stopCluster(cl))
  fits <- parallel::parLapplyLB(cl, 1:9, function(j, yi, vi, levels) {
    suppressWarnings(suppressPackageStartupMessages(library(bayesmeta)))
    sm <- c(.5, 1, 2)[(j - 1) %% 3 + 1]; st <- c(.25, .5, 1)[(j - 1) %/% 3 + 1]
    b <- suppressWarnings(suppressMessages(bayesmeta(y = yi, sigma = sqrt(vi), mu.prior = c(mean = 0, sd = sm), tau.prior = function(t) dhalfnormal(t, scale = st), delta = 1e-4, epsilon = 1e-6)))   # finer than the default grid
    ci <- lapply(levels, function(l) sapply(c((1 - l / 100) / 2, (1 + l / 100) / 2), function(q) b$qposterior(mu.p = q)))
    list(sigma = c(sm, st), mean = b$summary[["mean", "mu"]], ci = setNames(ci, levels), BF10 = 1 / b$bayesfactor[[1, "mu=0"]])
  }, yi = yi, vi = vi, levels = LEVELS, chunk.size = 1)
  fits
}

bcg <- dat.bcg
counts <- rows(bcg$tpos, bcg$tneg, bcg$cpos, bcg$cneg)
or <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = bcg)
rr <- escalc("RR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = bcg)
no <- escalc("MD", m1i = m1i, sd1i = sd1i, n1i = n1i, m2i = m2i, sd2i = sd2i, n2i = n2i, data = dat.normand1999)

# Konstantopoulos (2011): 56 schools in 11 districts
ko <- dat.konstantopoulos2011
clustered <- function(level) {
  m <- rma.mv(yi, vi, random = ~ 1 | district/school, data = ko, level = level, control = list(rel.tol = 1e-12, iter.max = 5000, eval.max = 5000))
  robustly <- function(...) { b <- robust(rma(yi, vi, data = ko, level = level, control = TIGHT), cluster = ko$district, ...); list(ci = c(b$ci.lb, b$ci.ub), se = b$se, t = b$zval, p = b$pval, df = b$dfs) }
  list(three = c(m$beta, m$se, m$ci.lb, m$ci.ub, m$zval), sigma2 = m$sigma2, CR2 = robustly(clubSandwich = TRUE), CR1 = robustly(adjust = TRUE))
}
regression <- function(level) {
  r <- rma(yi, vi, mods = ~ ablat + alloc, data = or, test = "knha", level = level, control = TIGHT)
  list(coef = rows(rownames(r$beta), as.numeric(r$beta), r$se, r$zval, r$pval, r$ci.lb, r$ci.ub), QM = c(r$QM, r$m, r$k - r$p, r$QMp), QE = c(r$QE, r$k - r$p, r$QEp),
       tau2 = r$tau2, R2 = r$R2, alloc = c(anova(r, btt = 3:4)$QM, anova(r, btt = 3:4)$QMp), fitted = rows(fitted(r), residuals(r), rstandard(r)$z))
}
# Estimate and limits after each study, in the order of the table
cumulative <- function(es) by_level(function(l) { s <- quiet(cumul(rma(yi, vi, data = es, method = "REML", level = l, control = TIGHT))); rows(s$estimate, s$ci.lb, s$ci.ub) })
be <- dat.berkey1998; be$x <- be$year - 1983
multivariate <- function(level) {
  V <- vcalc(vi, cluster = trial, obs = outcome, rho = .5, data = be)
  f <- function(mods, btt = NULL) {                         # the best of two optimizers, as in crosscheck_models.R
    fits <- lapply(list(list(rel.tol = 1e-10, iter.max = 5000, eval.max = 5000), list(optimizer = "optim", optmethod = "BFGS", reltol = 1e-14, maxit = 5000)), function(o)
      tryCatch(quiet(rma.mv(yi, V, mods = mods, btt = btt, random = ~ outcome | trial, struct = "UN", data = be, level = level, control = o)), error = function(e) NULL))
    fits <- Filter(Negate(is.null), fits); fits[[which.max(sapply(fits, function(r) as.numeric(logLik(r))))]]
  }
  out <- function(r) list(coef = rows(rownames(r$beta), as.numeric(r$beta), r$se, r$ci.lb, r$ci.ub, r$zval, r$pval), QE = c(r$QE, r$k - r$p, r$QEp), QM = c(r$QM, r$m, r$QMp),
                          tau2 = r$tau2, rho = r$rho, ll = as.numeric(logLik(r)))
  s <- summary(escalc(yi = be$yi, vi = be$vi), level = level)
  list(plain = out(f(~ outcome - 1)), year = out(f(~ outcome - 1 + outcome:x, btt = 3:4)), studies = rows(be$yi, be$vi, sqrt(be$vi), s$ci.lb, s$ci.ub))
}

# A location-scale model for which metafor's own search, like that of the app, does not find the highest likelihood. From other starting values metafor does:
# there τ² is 0 for all studies but one. Made-up data
other <- local({
  yi <- c(.45, .54, .17, .14, .51, 1.06, .04, .79, 1.57, .62); vi <- c(.028, .061, .04, .104, .099, .089, .132, .026, .151, .035); x <- c(8, 13, 8, 1, 18, 3, 17, 7, 19, 1)
  f <- function(...) quiet(rma(yi, vi, scale = ~ x, method = "ML", ...)); r <- f(); b <- f(control = list(alpha.init = c(-10 * 17.5, 10)))
  list(rows = rows(yi, vi, x), alpha = as.numeric(r$alpha), se = r$se.alpha, gain = as.numeric(logLik(b) - logLik(r)), zero = sum(b$tau2 < 1e-3 * vi))
})

out <- list(
  source  = paste0("metafor ", packageVersion("metafor"), ", metadat ", packageVersion("metadat"), ", bayesmeta ", packageVersion("bayesmeta"), ", R ", getRversion()),
  bcg     = list(counts = counts, ablat = bcg$ablat, alloc = bcg$alloc, OR = by_level(function(l) pooled(or$yi, or$vi, l)), RR = by_level(function(l) pooled(rr$yi, rr$vi, l)),
                 cum = list(OR = cumulative(or), RR = cumulative(rr)), bayes = bayes(or$yi, or$vi), regression = by_level(regression),
                 weights = c(lapply(c(OR = "OR", RR = "RR", RD = "RD"), function(m) unname(weights(rma.mh(measure = m, ai = tpos, bi = tneg, ci = cpos, di = cneg, data = bcg)))),
                             list(Peto = unname(weights(rma.peto(ai = tpos, bi = tneg, ci = cpos, di = cneg, data = bcg)))))),
  normand = list(rows = with(dat.normand1999, rows(m1i, sd1i, n1i, m2i, sd2i, n2i)), MD = by_level(function(l) pooled(no$yi, no$vi, l, "knha"))),
  konstantopoulos = list(rows = rows(ko$yi, ko$vi, ko$district), clustered = by_level(clustered)),
  otherSolution = other,
  berkey  = list(rows = rows(be$trial, as.character(be$outcome), be$yi, be$vi, be$x), multivariate = by_level(multivariate)))
writeLines(toJSON(out, digits = 10, auto_unbox = TRUE, na = "null"), "js/tests/ui_reference.json")
cat("written: js/tests/ui_reference.json\n")
