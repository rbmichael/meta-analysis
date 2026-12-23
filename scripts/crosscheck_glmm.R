# =============================================================================
# crosscheck_glmm.R — independent results for pooling with a GLMM: metafor's rma.glmm on published, random and edge-case data
#
#   Rscript scripts/crosscheck_glmm.R      writes js/tests/crosscheck_glmm.json (needs lme4 and BiasedUrn)
#
# The model: the counts have their exact distribution, the true effects are normal with mean mu and variance tau2, fitted by maximum likelihood.
#   OR   rma.glmm(measure = "OR",  model = "CM.EL")    noncentral hypergeometric
#   IRR  rma.glmm(measure = "IRR", model = "CM.EL")    binomial, given the total number of events
#   PLO  rma.glmm(measure = "PLO")                     binomial
#   IR   rma.glmm(measure = "IRLN")                    Poisson
#
# RULE: every value comes from metafor or from lme4 (which metafor uses for IRR, PLO and IR). Never copy a formula from the app.
#
# metafor's OR fit cannot be trusted only because it returned something: it may stop with an error, stop short of the maximum, or give a wrong SE, because it
# integrates with a relative error of 1e-4 and takes a numerical Hessian in very small steps. With control = list(hessianCtrl = list(r = 4),
# intCtrl = list(rel.tol = 1e-9)) its SEs are those of `ml`. So each fit is done twice:
#   metafor  rma.glmm, with its defaults for OR, with 25 quadrature points and a tight optimizer for the other types
#   ml       the highest point of the same likelihood, by another optimizer started from several tau, tau = 0 included. The likelihood is metafor's own function
#            for OR (metafor:::.dnchg, with tight integration), and glmer's own for the others. The SE comes from its Hessian.
# `use` says which of the two is to be compared with: "metafor", unless it failed or differs from the maximum by more than LIMITS below. `why` gives the reason.
# What the fields of the JSON file mean is in its `about`.
# =============================================================================
started <- Sys.time()
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(metadat); library(jsonlite); library(parallel) }))
set.seed(20261224)

about <- list(
  rows = "One analysis each. `subsets`: the same fits to subsets of one dataset: `all` studies, and `parts`: one per subgroup (`group`), or without study `omit` (from 1).",
  data = "Raw counts, named as the app's inputs. PLO: x of n. IR: x events in time t.",
  kGiven = "Number of studies in `data`. `k`: number used. `leftOut`: positions (from 1) of studies that metafor leaves out because they carry no information.",
  metafor = "Result of rma.glmm; only `error` if it stopped. `ml`: highest point of the same likelihood, found independently. Both have the fields below.",
  est = "mu, on the log scale (logit for PLO). `se`: its standard error. `ll`: log-likelihood at (est, tau2), the same function for metafor and ml, so they can be compared.",
  I2 = "Percentage. `z`: 95% CI (lo, hi) and prediction interval (predLo, predHi) with test = \"z\"; `t`: the same with test = \"t\" (k - 1 df). metafor also gives a prediction interval for k = 2.",
  use = "\"metafor\" or \"ml\": which one to compare with. `why`: the reason, when it is ml.",
  Q = "Likelihood ratio test for heterogeneity (metafor's QE.LRT), `df` its degrees of freedom. `Qml`: the same from the independent maximum.",
  ee = "Fit with tau2 = 0 (method = \"EE\"): est and se, by metafor and by ml, and `use` as above (ml when metafor is further from it than `limits`: its SE is wrong there, for the reason in the script header).",
  limits = "Largest differences between metafor and ml for which `use` is metafor. se and tau2: relative (tau2abs: absolute, if that is larger); the rest absolute.",
  profile = "95% profile likelihood intervals of mu (profiled over tau2) and of tau2 (profiled over mu). A lower limit of tau2 = 0 means that 0 is inside. A limit is null when lme4 is not exact enough there (`why`). Exact to 1e-3; the upper limit of tau2 to 1e-3 relative, because the integrals are less exact when tau2 is very large.")

# ---- Functions that run in the worker processes ----
num   <- function(x) if (length(x) == 0 || !is.finite(x[1])) NA else as.numeric(x[1])
quiet <- function(expr) suppressWarnings(suppressMessages(expr))
LIMITS <- list(est = 1e-4, se = 1e-3, tau2 = 1e-3, tau2abs = 1e-4, I2 = .1, limit = 1e-3)     # se and tau2 relative, the rest absolute

glmCtl   <- list(epsilon = 1e-14, maxit = 200)
glmerCtl <- list(optimizer = "bobyqa", tolPwrss = 1e-10, optCtrl = list(rhobeg = .2, rhoend = 1e-8, maxfun = 1e5))

rmaGLMM <- function(type, d, ...) quiet(switch(type,
  OR  = rma.glmm(measure = "OR", model = "CM.EL", ai = d$a, bi = d$b, ci = d$c, di = d$d, ...),
  IRR = rma.glmm(measure = "IRR", model = "CM.EL", x1i = d$x1, t1i = d$t1, x2i = d$x2, t2i = d$t2, nAGQ = 25, control = list(glmCtrl = glmCtl, glmerCtrl = glmerCtl), ...),
  PLO = rma.glmm(measure = "PLO", xi = d$x, ni = d$n, nAGQ = 25, control = list(glmCtrl = glmCtl, glmerCtrl = glmerCtl), ...),
  IR  = rma.glmm(measure = "IRLN", xi = d$x, ti = d$t, nAGQ = 25, control = list(glmCtrl = glmCtl, glmerCtrl = glmerCtl), ...)))

# Model for glm() and glmer(): response, offset and family, as metafor sets them up
setup <- function(type, d) switch(type,
  IRR = list(y = cbind(d$x1, d$x2),      off = log(d$t1 / d$t2),       fam = binomial),
  PLO = list(y = cbind(d$x, d$n - d$x),  off = rep(0, length(d$x)),    fam = binomial),
  IR  = list(y = d$x,                    off = log(d$t),               fam = poisson))
glmerCall <- function(m, formula, off = m$off, nodes = 25, ...) {
  y <- m$y; study <- factor(seq_along(off)); environment(formula) <- environment()
  quiet(lme4::glmer(formula, offset = off, family = m$fam, nAGQ = nodes, control = do.call(lme4::glmerControl, glmerCtl), ...))
}

# BiasedUrn stops with "Parameter negative in LnFac function" when an odds ratio differs from 1 by about 1e-15
not1 <- function(theta) if (abs(theta) < 1e-9) 1e-9 else theta
# OR: log-likelihood of one study given its log odds ratio theta, and the theta where it is highest (20 or -20 if that is at infinity)
logdens <- function(d, i, theta) {
  v <- metafor:::.dnchgi(not1(theta), ai = d$a[i], bi = d$b[i], ci = d$c[i], di = d$d[i], random = FALSE, dnchgcalc = "dFNCHypergeo", dnchgprec = 1e-10)
  if (is.finite(v) && v > 0) log(v) else -1e4
}
peakOne <- function(d, i) {
  y <- as.numeric(escalc("OR", ai = d$a[i], bi = d$b[i], ci = d$c[i], di = d$d[i])$yi)
  top <- function(range) optimize(function(t) logdens(d, i, t), range, maximum = TRUE, tol = 1e-7)$maximum
  near <- top(y + c(-1, 1)); if (abs(near - y) < .9) near else top(c(-20, 20))
}
# Minus the log-likelihood as function(mu, tau)
negLL <- function(type, d, nodes = 25) {
  if (type != "OR") { f <- glmerCall(setup(type, d), y ~ 1 + (1 | study), nodes = nodes, devFunOnly = TRUE)
    return(function(mu, tau) tryCatch(f(c(tau, mu)) / 2, error = function(e) 1e10)) }        # far from the maximum glmer's inner iterations can fail
  k <- length(d$a)
  peak <- sapply(seq_len(k), function(i) peakOne(d, i))
  one <- function(i, mu, tau) {
    if (tau == 0) { lower <- upper <- 0 } else {      # the integrand has one peak, between mu and the study's own estimate, and is nowhere wider than tau
      top <- optimize(function(t) logdens(d, i, t) + dnorm(t, mu, tau, log = TRUE), range(mu, peak[i]), maximum = TRUE, tol = 1e-3 * tau)$maximum
      top <- not1(top); lower <- max(-27.6, top - 10 * tau); upper <- min(27.6, top + 10 * tau)      # .dnchg is wrong beyond log(1e12) = 27.63
    }
    metafor:::.dnchg(c(if (tau == 0) not1(mu) else mu, 2 * log(tau)), ai = d$a[i], bi = d$b[i], ci = d$c[i], di = d$d[i], X.fit = matrix(1), random = tau > 0,
                     dnchgcalc = "dFNCHypergeo", dnchgprec = 1e-10, intCtrl = list(lower = lower, upper = upper, rel.tol = 1e-9, subdivisions = 1000L))
  }
  function(mu, tau) sum(vapply(seq_len(k), one, 0, mu = mu, tau = tau))
}
overMu <- function(nll, tau, near) {                  # best mu for a given tau
  r <- optimize(nll, near + c(-3, 3), tau = tau, tol = 1e-6)
  if (abs(r$minimum - near) > 2.9) overMu(nll, tau, r$minimum) else r
}
# Gradient and Hessian of f(mu, tau), in steps for mu that suit its SE: numDeriv's own steps are a fraction of mu, so too small when mu is close to 0. That is
# also why some of metafor's SEs are wrong: it halves the steps 15 times, until only rounding error is left.
derivs <- function(f, p) {
  s <- .1; for (i in 1:2) s <- .3 / sqrt(max(1e-4, f(p + c(s, 0)[seq_along(p)]) + f(p - c(s, 0)[seq_along(p)]) - 2 * f(p)) / s^2)
  s <- 10 * s; x <- replace(p, 1, 1); g <- function(q) f(replace(q, 1, p[1] + s * (q[1] - 1)))
  scale <- replace(rep(1, length(p)), 1, s)
  list(g = numDeriv::grad(g, x) / scale, h = numDeriv::hessian(g, x) / outer(scale, scale))
}
# The highest point of the likelihood: from every local maximum on a grid of tau, and compared with tau = 0
maximise <- function(type, d) {
  nll <- negLL(type, d)
  start <- if (type == "OR") coef(glm(cbind(d$a, d$c) ~ 1, offset = log((d$a + d$b) / (d$c + d$d)), family = binomial)) else
    { m <- setup(type, d); coef(glm(m$y ~ 1, offset = m$off, family = m$fam, control = glmCtl)) }
  zero <- overMu(nll, 0, start)$minimum; D <- derivs(function(p) nll(p, 0), zero)
  b <- zero - D$g / D$h[1]                            # a Newton step makes the estimate exact
  ee <- list(est = b, se = 1 / sqrt(D$h[1]), ll = -nll(b, 0))
  taus <- c(0, .1, .3, .7, 1.5, 3); mus <- b; ll <- ee$ll
  for (i in 2:6) { r <- overMu(nll, taus[i], mus[i - 1]); mus[i] <- r$minimum; ll[i] <- -r$objective }
  best <- c(ee, list(tau2 = 0))
  for (i in 2:6) if (ll[i] >= ll[i - 1] || i == 2) if (i == 6 || ll[i] >= ll[i + 1]) {
    f <- function(p) nll(p[1], abs(p[2]))
    p <- quiet(nlminb(c(mus[i], taus[i]), f, lower = c(-Inf, 1e-3), control = list(rel.tol = 1e-13, x.tol = 1e-9)))$par
    if (p[2] < .005) next                             # ran to tau = 0
    for (step in 1:2) { D <- derivs(f, p); p <- p - solve(D$h, D$g) }
    if (-f(p) > best$ll + 1e-8) best <- list(est = p[1], se = sqrt(solve(D$h)[1, 1]), ll = -f(p), tau2 = p[2]^2)
  }
  # The saturated model: each study at its own maximum
  sat <- if (type != "OR") as.numeric(logLik(quiet(glm(m$y ~ factor(seq_along(m$off)), offset = m$off, family = m$fam, control = glmCtl)))) else
    sum(sapply(seq_along(d$a), function(i) max(logdens(d, i, -27), logdens(d, i, 27), logdens(d, i, peakOne(d, i)))))
  c(best, list(ee = ee, Qml = 2 * (sat - ee$ll)))
}

# I2, CI and prediction interval as metafor calculates them: its own object, with another estimate if one is given, and its predict()
derived <- function(r, v = NULL) {
  if (!is.null(v)) { r$beta[1] <- v$est; r$vb[1] <- v$se^2; r$se <- v$se; r$tau2 <- v$tau2 }
  r$method <- "ML"
  o <- list(est = num(r$beta), se = num(r$se), tau2 = num(r$tau2), I2 = num(100 * r$tau2 / (r$vt + r$tau2)))
  for (test in c("z", "t")) {
    r$test <- test; r$ddf <- r$dfs <- if (test == "t") r$k - r$p else NA
    p <- quiet(predict(r)); o[[test]] <- list(lo = num(p$ci.lb), hi = num(p$ci.ub), predLo = num(p$pi.lb), predHi = num(p$pi.ub))
  }
  o
}
# What each process does: one part of one analysis
jobs <- list(
  metafor = function(type, d, ...) { r <- try(rmaGLMM(type, d), silent = TRUE)
    if (inherits(r, "try-error")) list(error = trimws(gsub("\\s+", " ", sub("^Error *:? *", "", conditionMessage(attr(r, "condition")))))) else r },
  ee      = function(type, d, ...) rmaGLMM(type, d, method = "EE"),
  ml      = function(type, d, ...) maximise(type, d),
  muLo = function(type, d, v) steady(type, function(nodes) profileMu(type, d, v, -1, nodes)),
  muHi = function(type, d, v) steady(type, function(nodes) profileMu(type, d, v, 1, nodes)),
  tau2Lo = function(type, d, v) steady(type, function(nodes) profileTau2(type, d, v, -1, nodes)),
  tau2Hi = function(type, d, v) steady(type, function(nodes) profileTau2(type, d, v, 1, nodes), relative = TRUE))
# glmer's 25 points, its most, are too few for the very large tau2 at some limits: keep a limit only if 20 points give the same
steady <- function(type, limit, relative = FALSE) {
  a <- limit(25); if (type == "OR") return(a)
  if (abs(a - limit(20)) > LIMITS$limit * if (relative) a else 1) NA else a
}
profileMu <- function(type, d, v, side, nodes) {
  if (type == "OR") {
    nll <- negLL(type, d)
    best <- function(mu, most = 1.5 * sqrt(v$tau2) + 2) {
      r <- optimize(function(t) nll(mu, t), c(0, most), tol = 1e-5)
      if (r$minimum > .9 * most) best(mu, 2 * most) else min(nll(mu, 0), r$objective)
    }
  } else {
    m <- setup(type, d)                               # mu goes into the offset, so that glmer only fits tau
    best <- function(mu) -as.numeric(logLik(glmerCall(m, y ~ 0 + (1 | study), off = m$off + mu, nodes = nodes)))
  }
  dist <- function(mu) 2 * (best(mu) + v$ll) - qchisq(.95, 1)
  uniroot(dist, sort(v$est + side * c(0, 2.2 * v$se)), extendInt = if (side > 0) "upX" else "downX", tol = 1e-6)$root
}
profileTau2 <- function(type, d, v, side, nodes) {
  nll <- negLL(type, d, nodes); tau <- sqrt(v$tau2)
  dist <- function(t) 2 * (overMu(nll, t, v$est)$objective + v$ll) - qchisq(.95, 1)
  if (side > 0) uniroot(dist, c(tau, tau + .5), extendInt = "upX", tol = 1e-6)$root^2 else
    if (dist(0) <= 0) 0 else uniroot(dist, c(0, tau), tol = 1e-6)$root^2
}

# ---- Data ----
sets <- list()
add <- function(type, name, data, profile = type != "OR", ...) sets[[length(sets) + 1]] <<- list(type = type, name = name, data = as.list(data), profile = profile, ...)
w <- dat.nielweise2007; r <- dat.nielweise2008; n <- dat.nissen2007; b <- dat.bcg
w2x2 <- with(w, list(a = ai, b = n1i - ai, c = ci, d = n2i - ci))
add("OR", "nielweise2007", w2x2, TRUE)
add("OR", "bcg", with(b, list(a = tpos, b = tneg, c = cpos, d = cneg)))
add("OR", "nissen2007 infarction", with(n, list(a = treat.infarction, b = treat.total - treat.infarction, c = cont.infarction, d = cont.total - cont.infarction)))
add("OR", "nissen2007 death", with(n, list(a = treat.death, b = treat.total - treat.death, c = cont.death, d = cont.total - cont.death)))
add("PLO", "nielweise2007 control", list(x = w$ci, n = w$n2i))
add("PLO", "nielweise2007 treated", list(x = w$ai, n = w$n1i))
add("IR", "nielweise2008 control", list(x = r$x2i, t = r$t2i / 1000))
add("IR", "nielweise2008 treated", list(x = r$x1i, t = r$t1i / 1000))
add("IRR", "nielweise2008", list(x1 = r$x1i, t1 = r$t1i / 1000, x2 = r$x2i, t2 = r$t2i / 1000))

# Random data: k studies, events per person (or per unit of time) in the control group, mu, tau, and the size of arm 1 relative to arm 2
design <- data.frame(k = c(3, 4, 5, 6, 8, 10, 15, 20), rate = c(.2, .5, .05, .02, .3, .01, .04, .1), mu = c(.5, -.8, -.4, .7, 0, -.6, .3, -.2),
                     tau = c(.3, .6, .4, .8, .2, .5, .7, .35), ratio = c(1, 2, 1, 3, .5, 2, 1, .4))
arms <- function(k, ratio) { n2 <- round(exp(runif(k, log(40), log(400)))); list(n1 = pmax(10, round(n2 * ratio)), n2 = n2) }
draw <- function(type, k, rate, mu, tau, ratio = 1) {
  s <- arms(k, ratio); theta <- rnorm(k, mu, tau); base <- rnorm(k, 0, .4)
  if (type == "OR")  { x1 <- rbinom(k, s$n1, plogis(qlogis(rate) + base + theta)); x2 <- rbinom(k, s$n2, plogis(qlogis(rate) + base))
                       return(list(a = x1, b = s$n1 - x1, c = x2, d = s$n2 - x2)) }
  if (type == "PLO") return(list(x = rbinom(k, s$n2, plogis(qlogis(rate) + theta)), n = s$n2))
  if (type == "IR")  return(list(x = rpois(k, s$n2 * rate * exp(theta)), t = s$n2))
  list(x1 = rpois(k, s$n1 * rate * exp(base + theta)), t1 = s$n1, x2 = rpois(k, s$n2 * rate * exp(base)), t2 = s$n2)
}
for (type in c("OR", "IRR", "PLO", "IR")) for (i in seq_len(nrow(design))) {
  p <- design[i, ]
  add(type, sprintf("random, k = %d, rate %g", p$k, p$rate), do.call(draw, c(list(type), as.list(p))), type != "OR" || p$k %in% c(4, 6))
}
# Edge cases. (glmer cannot fit data in which every study has exactly the same proportion or rate, so the ones with tau2 = 0 differ a little.)
add("OR", "zero cells in one arm", list(a = c(0, 2, 0, 5, 1, 3), b = c(50, 78, 120, 95, 64, 40), c = c(4, 6, 1, 0, 3, 7), d = c(46, 74, 60, 90, 60, 35)), TRUE)
add("OR", "double zeros left out", list(a = c(0, 3, 40, 1, 6, 0, 2), b = c(60, 57, 0, 80, 44, 35, 98), c = c(0, 7, 35, 5, 8, 2, 9), d = c(55, 50, 0, 77, 42, 36, 91)))
add("OR", "tau2 = 0", list(a = c(10, 20, 15, 8, 12), b = c(90, 180, 135, 72, 108), c = c(15, 29, 23, 12, 17), d = c(85, 171, 127, 68, 103)), TRUE)
add("OR", "large tau2", list(a = c(30, 2, 12, 45, 1, 20, 8), b = c(20, 60, 38, 5, 49, 30, 72), c = c(5, 25, 14, 6, 20, 3, 30), d = c(45, 35, 36, 44, 30, 47, 50)))
add("OR", "k = 2", list(a = c(12, 5), b = c(88, 95), c = c(20, 22), d = c(80, 78)))
add("OR", "k = 2 after leaving one out", list(a = c(4, 0, 9), b = c(96, 50, 51), c = c(10, 0, 8), d = c(90, 50, 52)))
add("IRR", "zero events in one arm", list(x1 = c(0, 2, 0, 5, 1, 3), t1 = c(1.2, 3.4, 2.2, 5.1, .9, 1.7), x2 = c(4, 6, 1, 0, 3, 7), t2 = c(1.1, 3.5, 2, 4.8, 1, 1.6)))
add("IRR", "double zeros left out", list(x1 = c(0, 3, 0, 1, 6, 0, 2), t1 = c(120, 310, 95, 210, 400, 88, 150), x2 = c(0, 7, 0, 5, 8, 2, 9), t2 = c(115, 300, 99, 190, 410, 90, 160)))
add("IRR", "tau2 = 0", list(x1 = c(10, 20, 15, 8, 12), t1 = c(100, 200, 150, 80, 120), x2 = c(15, 29, 23, 12, 17), t2 = c(100, 200, 150, 80, 120)))
add("IRR", "large tau2", list(x1 = c(30, 2, 12, 45, 1, 20, 8), t1 = c(50, 62, 50, 50, 50, 50, 80), x2 = c(5, 25, 14, 6, 20, 3, 30), t2 = c(50, 60, 50, 50, 50, 50, 80)))
add("IRR", "k = 2", list(x1 = c(12, 5), t1 = c(10, 12.5), x2 = c(20, 22), t2 = c(9.5, 11)))
add("PLO", "zeros and all", list(x = c(0, 3, 9, 7, 1, 12, 11), n = c(12, 28, 9, 25, 18, 15, 40)))
add("PLO", "rare, mostly zeros", list(x = c(0, 0, 1, 0, 2, 0, 0, 1), n = c(120, 85, 240, 60, 310, 150, 75, 99)))
add("PLO", "tau2 = 0", list(x = c(11, 19, 15, 9, 12), n = c(100, 200, 150, 80, 120)))
add("PLO", "large tau2", list(x = c(1, 45, 10, 60, 2, 30), n = c(80, 50, 90, 62, 100, 60)))
add("PLO", "k = 2", list(x = c(12, 30), n = c(100, 110)))
add("IR", "zeros", list(x = c(0, 3, 0, 7, 1, 12), t = c(1.5, 2.2, .8, 3.1, 1.9, 4)))
add("IR", "rare, mostly zeros", list(x = c(0, 0, 1, 0, 2, 0, 0, 1), t = c(1200, 850, 2400, 600, 3100, 1500, 750, 990)))
add("IR", "tau2 = 0", list(x = c(11, 19, 15, 9, 12), t = c(100, 200, 150, 80, 120)))
add("IR", "large tau2", list(x = c(1, 145, 10, 260, 2, 30), t = c(80, 50, 90, 62, 100, 60)))
add("IR", "k = 2", list(x = c(12, 30), t = c(100, 110)))

# Subgroups and leave-one-out: rma.glmm on each subset
early <- ifelse(w$year < 1999, "before 1999", "1999 and later")
few <- list(a = c(3, 12, 5, 2, 14), b = c(97, 48, 75, 148, 46), c = c(12, 6, 16, 4, 5), d = c(88, 54, 64, 146, 55))
subsets <- list(list(analysis = "subgroup", type = "OR",  name = "nielweise2007", data = w2x2, group = early),
                list(analysis = "subgroup", type = "PLO", name = "nielweise2007 control", data = list(x = w$ci, n = w$n2i), group = early),
                list(analysis = "leaveoneout", type = "OR",  name = "small", data = few),
                list(analysis = "leaveoneout", type = "PLO", name = "nielweise2007 control", data = list(x = w$ci, n = w$n2i)))
for (s in seq_along(subsets)) {
  S <- subsets[[s]]; k <- length(S$data[[1]])
  parts <- if (S$analysis == "subgroup") split(seq_len(k), S$group) else setNames(lapply(seq_len(k), function(i) seq_len(k)[-i]), seq_len(k))
  for (p in c(list(all = seq_len(k)), parts)) add(S$type, "", lapply(S$data, `[`, p), FALSE, subset = s)
  subsets[[s]]$at <- which(sapply(sets, function(x) identical(x$subset, s))); names(subsets[[s]]$at) <- c("all", names(parts))
}

# ---- Fit: longest first, so that no process is left with a long one at the end ----
cl <- makePSOCKcluster(min(8, detectCores()))
invisible(clusterEvalQ(cl, suppressWarnings(suppressPackageStartupMessages(library(metafor)))))
clusterExport(cl, c("num", "quiet", "LIMITS", "glmCtl", "glmerCtl", "rmaGLMM", "setup", "glmerCall", "negLL", "logdens", "peakOne", "not1", "overMu", "derivs", "maximise", "derived", "jobs", "steady", "profileMu", "profileTau2"))
run <- function(todo) {                               # todo: job, set, v (start values)
  cost <- sapply(todo, function(j) { s <- sets[[j$set]]; if (s$type != "OR") 0 else length(s$data$a) * log(5 + max(s$data$a, s$data$c)) * switch(j$job, ee = .4, 1) })
  o <- order(-cost)
  out <- parLapplyLB(cl, lapply(todo[o], function(j) c(j[c("job", "v")], sets[[j$set]][c("type", "used")])), function(j) {
    t <- system.time(r <- try(jobs[[j$job]](j$type, j$used, j$v), silent = TRUE))[[3]]
    if (inherits(r, "try-error")) r <- list(error = as.character(r))
    list(r = r, seconds = t)
  }, chunk.size = 1)
  for (i in seq_along(o)) { j <- todo[[o[i]]]; sets[[j$set]]$fit[[j$job]] <<- out[[i]]$r; sets[[j$set]]$seconds[[j$job]] <<- out[[i]]$seconds }
}
tryCatch({
  ids <- seq_along(sets)
  for (i in ids) {                                    # metafor says which studies it uses
    u <- rmaGLMM(sets[[i]]$type, sets[[i]]$data, method = "EE", skiphet = TRUE)$not.na
    sets[[i]]$leftOut <- which(!u); sets[[i]]$used <- lapply(sets[[i]]$data, `[`, u)
  }
  run(unlist(lapply(ids, function(i) lapply(c("ee", "metafor", "ml"), function(j) list(job = j, set = i))), FALSE))
  run(unlist(lapply(ids[sapply(sets, `[[`, "profile")], function(i) lapply(c("muLo", "muHi", "tau2Lo", "tau2Hi"), function(j) list(job = j, set = i, v = sets[[i]]$fit$ml[c("est", "se", "tau2", "ll")]))), FALSE))
}, finally = stopCluster(cl))

# ---- Write ----
collect <- function(s) {
  f <- s$fit
  for (j in names(f)) if (j != "metafor" && !is.null(names(f[[j]])) && "error" %in% names(f[[j]])) stop(s$type, " ", s$name, ", ", j, ": ", f[[j]]$error)
  ml <- c(derived(f$ee, f$ml), list(ll = num(f$ml$ll)))
  why <- NA
  if (is.null(f$metafor$error)) {
    mf <- derived(f$metafor); mf$ll <- num(-negLL(s$type, s$used)(mf$est, sqrt(mf$tau2)))
    off <- function(x, y, lim) is.na(x) != is.na(y) || (!is.na(x) && abs(x - y) > lim)
    diff <- c(est = off(mf$est, ml$est, LIMITS$est), SE = off(mf$se, ml$se, LIMITS$se * ml$se), tau2 = off(mf$tau2, ml$tau2, max(LIMITS$tau2 * ml$tau2, LIMITS$tau2abs)),
              I2 = off(mf$I2, ml$I2, LIMITS$I2), intervals = any(mapply(off, unlist(mf[c("z", "t")]), unlist(ml[c("z", "t")]), LIMITS$limit)))
    if (any(diff)) why <- sprintf("metafor differs from the maximum in %s; its log-likelihood is %s", paste(names(diff)[diff], collapse = ", "),
                                  if (ml$ll - mf$ll < 1e-6) "the same" else paste(format(ml$ll - mf$ll, digits = 2), "lower"))
  } else { mf <- f$metafor; why <- paste("metafor stopped:", mf$error) }
  ee <- list(metafor = list(est = num(f$ee$beta), se = num(f$ee$se)), ml = list(est = num(f$ml$ee$est), se = num(f$ml$ee$se)))
  bad <- abs(ee$metafor$est - ee$ml$est) > LIMITS$est || abs(ee$metafor$se / ee$ml$se - 1) > LIMITS$se
  o <- list(kGiven = length(s$data[[1]]), k = length(s$used[[1]]), leftOut = I(s$leftOut), use = if (is.na(why)) "metafor" else "ml", why = why, metafor = mf, ml = ml,
            Q = num(f$ee$QE.LRT), df = num(f$ee$QE.df), Qml = num(f$ml$Qml), ee = c(list(use = if (bad) "ml" else "metafor"), ee))
  if (s$profile) {
    o$profile <- list(mu = c(num(f$muLo), num(f$muHi)), tau2 = c(num(f$tau2Lo), num(f$tau2Hi)))
    if (anyNA(unlist(o$profile))) o$profile$why <- "null: glmer has too few quadrature points for the very large tau2 at this limit"
  }
  o
}
fits <- lapply(sets, collect)
main <- which(sapply(sets, function(s) is.null(s$subset)))
rows <- lapply(main, function(i) c(sets[[i]][c("type", "name", "data")], fits[[i]]))
subs <- lapply(subsets, function(S) c(S[names(S) != "at"], list(all = fits[[S$at[["all"]]]], parts = unname(Map(function(i, n) c(if (S$analysis == "subgroup") list(group = n) else list(omit = as.numeric(n)), fits[[i]]), S$at[-1], names(S$at)[-1])))))
write_json(list(meta = list(metafor = as.character(packageVersion("metafor")), lme4 = as.character(packageVersion("lme4")), BiasedUrn = as.character(packageVersion("BiasedUrn")),
                            metadat = as.character(packageVersion("metadat")), R = paste(R.version$major, R.version$minor, sep = ".")),
                about = about, limits = LIMITS, rows = rows, subsets = subs),
           file.path("js", "tests", "crosscheck_glmm.json"), digits = I(13), na = "null", auto_unbox = TRUE)

ml <- which(sapply(fits, function(f) "ml" %in% c(f$use, f$ee$use)))
for (i in ml) cat(sets[[i]]$type, " ", if (is.null(sets[[i]]$subset)) sets[[i]]$name else paste("subset of", subsets[[sets[[i]]$subset]]$name), ": ", if (fits[[i]]$use == "ml") fits[[i]]$why,
                  if (fits[[i]]$ee$use == "ml") sprintf(" [EE: SE %.6f instead of %.6f]", fits[[i]]$ee$metafor$se, fits[[i]]$ee$ml$se), "\n", sep = "")
cat(length(rows), "analyses and", length(sets) - length(rows), "fits to subsets;",
    sum(sapply(fits, `[[`, "use") == "ml"), "compared with the maximum instead of metafor;", round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
