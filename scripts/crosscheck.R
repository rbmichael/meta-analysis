# =============================================================================
# crosscheck.R — independent metafor results on random and published data
#
#   Rscript scripts/crosscheck.R      writes js/tests/crosscheck_reference.json
#
# js/tests/harness/run-crosscheck.mjs runs the app on the same data and compares.
# generate.R checks chosen examples; this checks many random ones, plus edge cases
# (zero cells, tiny n, extreme r), so an error that a chosen example hides shows up.
#
# RULE: every value here must come from metafor, or from another independent source: bayesmeta for the
# Bayesian analysis, genodds for the generalised odds ratio, puniform for p-uniform, scripts/pcurve.R for p-curve, scripts/tetrachoric_exact.R for extreme tetrachoric correlations, and R's own lm() with the
# regression described in the paper for Peters, Deeks, PET-PEESE and WAAP. Never copy a formula from
# the app: a copy agrees with the app even when both are wrong.
# =============================================================================
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(metadat); library(jsonlite) }))
source("scripts/pcurve.R"); source("scripts/puniform_tight.R"); source("scripts/gor_genodds.R"); source("scripts/tetrachoric_exact.R")
set.seed(20261223)
num  <- function(x) if (length(x) == 0 || !is.finite(x[1])) NA else as.numeric(x[1])
quiet <- function(expr) suppressWarnings(suppressMessages(expr))

# ---- 1. Effect sizes: yi and vi for every type with a metafor measure ----
N <- 60
U <- function(a, b, n = N) round(runif(n, a, b), 4)
I <- function(a, b, n = N) sample(a:b, n, TRUE)
effects <- list()
add <- function(type, rows, measure, ...) {
  e <- quiet(do.call(escalc, list(measure = measure, ...)))
  effects[[length(effects) + 1]] <<- list(type = type, measure = measure, rows = rows,
                                          yi = as.numeric(e$yi), vi = as.numeric(e$vi))
}

two <- rbind(data.frame(m1 = U(-20, 40), sd1 = U(.5, 12), n1 = I(4, 150), m2 = U(-20, 40), sd2 = U(.5, 12), n2 = I(4, 150)),
             data.frame(m1 = c(5, 5, 5, 0), sd1 = c(1, 2, 3, 1), n1 = c(2, 3, 2, 500), m2 = c(5, 4, 1, .1), sd2 = c(1, 1, 2, 1), n2 = c(2, 2, 40, 3)))
pos <- transform(two, m1 = abs(m1) + 1, m2 = abs(m2) + 1)
for (m in c("MD", "SMD", "SMDH")) add(m, two, m, m1i = two$m1, sd1i = two$sd1, n1i = two$n1, m2i = two$m2, sd2i = two$sd2, n2i = two$n2)
for (m in c("ROM", "CVR"))        add(m, pos, m, m1i = pos$m1, sd1i = pos$sd1, n1i = pos$n1, m2i = pos$m2, sd2i = pos$sd2, n2i = pos$n2)
add("VR", two, "VR", sd1i = two$sd1, n1i = two$n1, sd2i = two$sd2, n2i = two$n2)

pre <- data.frame(m_pre = U(-5, 30), sd_pre = U(1, 9), m_post = U(-5, 30), sd_post = U(1, 9), n = I(4, 120), r = U(-.6, .95))
add("MD_paired",  pre, "MC",   m1i = pre$m_post, m2i = pre$m_pre, sd1i = pre$sd_post, sd2i = pre$sd_pre, ni = pre$n, ri = pre$r)
add("SMD_paired", pre, "SMCR", m1i = pre$m_post, m2i = pre$m_pre, sd1i = pre$sd_pre, ni = pre$n, ri = pre$r)
add("SMCC",       pre, "SMCC", m1i = pre$m_post, m2i = pre$m_pre, sd1i = pre$sd_post, sd2i = pre$sd_pre, ni = pre$n, ri = pre$r)

tab  <- data.frame(a = I(1, 60), b = I(1, 60), c = I(1, 60), d = I(1, 60))
zero <- data.frame(a = c(0, 5, 0, 10, 12, 3), b = c(10, 0, 12, 0, 9, 7), c = c(5, 5, 0, 6, 0, 0), d = c(10, 8, 9, 0, 14, 9))
tz   <- rbind(tab, zero)
for (m in c("OR", "RR", "RD", "AS", "YUQ", "YUY", "PHI")) add(m, tz, m, ai = tz$a, bi = tz$b, ci = tz$c, di = tz$d)
t20 <- tab[1:20, ]                                    # slow; the app corrects zero cells, metafor does not
add("RTET", t20, "RTET", ai = t20$a, bi = t20$b, ci = t20$c, di = t20$d)

co <- data.frame(r = c(U(-.97, .97), 0, .999, -.999, .5), n = c(I(7, 250), 20, 30, 30, 5))
for (m in c("COR", "UCOR", "ZCOR")) add(m, co, m, ri = co$r, ni = co$n)
pc <- data.frame(r = U(-.97, .97), n = I(12, 250), p = I(1, 5))   # p = variables controlled for; metafor's mi = p + 1
for (m in c("PCOR", "ZPCOR")) add(m, pc, m, ri = pc$r, ni = pc$n, mi = pc$p + 1)
rs <- data.frame(r2 = c(U(.001, .97), .0001, .999), n = I(5, 250, N + 2))
for (m in c("R2", "ZR2")) add(m, rs, m, r2i = rs$r2, ni = rs$n, mi = rep(1, nrow(rs)))
# (Point-)biserial: build two-group data that has exactly the wanted r.
for (m in c("RPB", "RBIS")) {
  n1 <- I(5, 100); n2 <- I(5, 100); r <- U(-.9, .9)
  M <- n1 + n2 - 2; d <- r * sqrt(M / n1 + M / n2) / sqrt(1 - r^2); one <- rep(1, N)
  add(m, data.frame(r = r, n = n1 + n2, p = n1 / (n1 + n2)), m, m1i = d, m2i = 0 * d, sd1i = one, sd2i = one, n1i = n1, n2i = n2)
}

px <- data.frame(x = 0, n = I(3, 200)); px$x <- sapply(px$n, function(n) sample(0:n, 1))
px <- rbind(px, data.frame(x = c(0, 10, 1, 50), n = c(10, 10, 1, 50)))
for (m in c("PR", "PLN", "PLO", "PAS", "PFT")) add(m, px, m, xi = px$x, ni = px$n)

ir <- data.frame(x1 = c(I(1, 60), 0, 0, 5), t1 = U(20, 2000, N + 3), x2 = c(I(1, 60), 5, 0, 0), t2 = U(20, 2000, N + 3))
for (m in c("IRR", "IRD", "IRSD")) add(m, ir, m, x1i = ir$x1, t1i = ir$t1, x2i = ir$x2, t2i = ir$t2)
i1 <- data.frame(x = c(I(1, 60), 0), t = U(20, 2000, N + 1)); add("IR", i1, "IRLN", xi = i1$x, ti = i1$t)

mn <- data.frame(m = U(1, 40), sd = U(.5, 12), n = I(3, 150))
for (m in c("MN", "MNLN")) add(m, mn, m, mi = mn$m, sdi = mn$sd, ni = mn$n)
# One-sample SMD against a reference value: SMN. metafor has 2n in the variance where the app has 2(n - 1), as in Hedges (1981), p. 117. vi0 is metafor's vi
# without an effect, so that run-crosscheck.mjs can multiply only the rest by n/(n - 1).
one <- cbind(mn, ref = rep(c(0, 5, 20), length.out = N)); z <- 0 * one$m
add("SMD1", one, "SMN", mi = one$m - one$ref, sdi = one$sd, ni = one$n)
effects[[length(effects)]]$vi0 <- as.numeric(escalc("SMN", mi = z, sdi = one$sd, ni = one$n)$vi)
# The exact variance of the corrected effect g, by integration over the noncentral t distribution of sqrt(n) d.
# The app's vi is linear in d^2, so its mean over all samples is its value at d = sqrt(E d^2).
exact <- expand.grid(n = c(5, 10, 15, 20, 30, 60, 120), delta = c(.2, .5, 1, 2))
exact[c("Ed2", "var")] <- t(mapply(function(n, delta) {
  mom <- function(p) integrate(function(t) quiet(t^p * dt(t, n - 1, sqrt(n) * delta)), -Inf, Inf, rel.tol = 1e-9, subdivisions = 2000)$value / n^(p / 2)
  c(mom(2), mom(2) * (delta / mom(1))^2 - delta^2)               # delta / E d is the correction that makes g unbiased
}, exact$n, exact$delta))
al <- data.frame(alpha = U(.05, .97), k = I(2, 40), n = I(5, 400))
for (m in c("ARAW", "ABT", "AHW")) add(m, al, m, ai = al$alpha, mi = al$k, ni = al$n)

# ---- 2. Pooling and meta-regression: every tau^2 estimator ----
METHODS <- c("DL", "HE", "HS", "HSk", "SJ", "ML", "REML", "EB", "PM", "PMM", "DLIT", "GENQ", "SQGENQ", "GENQM")
fit <- function(yi, vi, method, test = "z", mods = NULL) {
  tight <- if (method %in% c("PM", "PMM", "GENQM")) list(tau2.max = 1000, tol = 1e-12)
           else list(threshold = 1e-11, maxiter = 20000, stepadj = if (method %in% c("REML", "ML", "EB")) 0.5 else 1)
  a <- list(yi = yi, vi = vi, method = if (method == "SQGENQ") "GENQ" else method, test = test, control = tight)
  if (!is.null(mods)) a$mods <- mods
  if (method %in% c("GENQ", "GENQM")) a$weights <- 1 / vi
  if (method == "SQGENQ") a$weights <- sqrt(1 / vi)
  quiet(do.call(rma, a))
}
summ <- function(r) {
  o <- list(tau2 = num(r$tau2), I2 = num(r$I2), Q = num(r$QE))
  # With GENQ/GENQM metafor also pools with the custom weights; the app always pools with 1/(vi + tau2).
  if (r$method %in% c("GENQ", "GENQM")) return(o)
  p <- quiet(predict(r))
  c(o, list(est = num(r$beta), se = num(r$se), lo = num(r$ci.lb), hi = num(r$ci.ub), p = num(r$pval),
            predLo = num(p$pi.lb), predHi = num(p$pi.ub)))
}
rnd <- function(k, slope = 0) {
  vi <- signif(exp(runif(k, -5, 0)), 6); x <- round(rnorm(k), 4); z <- round(runif(k), 4)
  tau <- sample(c(0, .05, .3, 1), 1)
  list(yi = signif(rnorm(k, .3 + slope * x, sqrt(vi + tau^2)), 8), vi = vi, x = x, z = z)
}
pool <- lapply(c(2, 3, 3, 4, 4, 5, 6, 6, 8, 10, 10, 15, 20, 20, 40), function(k) {
  d <- rnd(k); if (k == 8) d$vi <- rep(c(.05, .2), 4)          # tied variances
  fits <- list()
  for (m in METHODS) for (t in if (m %in% c("DL", "REML")) c("z", "t", "knha") else "z")
    fits[[length(fits) + 1]] <- c(list(method = m, test = t), summ(fit(d$yi, d$vi, m, t)))
  ci <- quiet(confint(fit(d$yi, d$vi, "REML"), control = list(tau2.max = 1e5, tol = 1e-10)))$random
  c(d, list(fits = fits, tau2CI = c(num(ci[1, 2]), num(ci[1, 3]))))
})
reg <- lapply(c(6, 6, 8, 10, 10, 15, 20, 40), function(k) {
  d <- rnd(k, .3)
  c(d, list(fits = lapply(METHODS, function(m) {
    r <- fit(d$yi, d$vi, m, mods = cbind(d$x, d$z))
    o <- list(method = m, tau2 = num(r$tau2), QE = num(r$QE))
    if (!grepl("GENQ", m)) o <- c(o, list(beta = as.numeric(r$beta), se = as.numeric(r$se), QM = num(r$QM)))
    o
  })))
})

# ---- 3. Published datasets (package metadat) ----
pub <- list()
real <- function(name, type, cols, ...) {
  d <- get(name); rows <- as.data.frame(lapply(cols, function(x) as.numeric(d[[x]])))
  keep <- stats::complete.cases(rows); rows <- rows[keep, , drop = FALSE]
  g <- function(x) rows[[x]]
  e <- quiet(switch(type,
    OR = , RR = , RD = escalc(type, ai = g("a"), bi = g("b"), ci = g("c"), di = g("d")),
    MD = , SMD = , ROM = escalc(type, m1i = g("m1"), sd1i = g("sd1"), n1i = g("n1"), m2i = g("m2"), sd2i = g("sd2"), n2i = g("n2")),
    ZCOR = , UCOR = , COR = escalc(type, ri = g("r"), ni = g("n")),
    IRR = escalc(type, x1i = g("x1"), t1i = g("t1"), x2i = g("x2"), t2i = g("t2")),
    PR = , PLO = , PAS = , PFT = escalc(type, xi = g("x"), ni = g("n")),
    ARAW = , ABT = , AHW = escalc(type, ai = g("alpha"), mi = g("k"), ni = g("n")),
    GENERIC = data.frame(yi = g("yi"), vi = g("vi"))))
  yi <- as.numeric(e$yi); vi <- as.numeric(e$vi)
  fits <- lapply(c("REML", "DL", "PM", "ML", "SJ", "HS"), function(m) c(list(method = m, test = "z"), summ(fit(yi, vi, m))))
  fits[[7]] <- c(list(method = "REML", test = "knha"), summ(fit(yi, vi, "REML", "knha")))
  pub[[length(pub) + 1]] <<- list(name = name, type = type, rows = rows, yi = yi, vi = vi, fits = fits)
}
tbl <- function(name, a, n1, c, n2) { d <- get(name); d$.b <- d[[n1]] - d[[a]]; d$.d <- d[[n2]] - d[[c]]; assign(name, d, envir = globalenv()); c(a = a, b = ".b", c = c, d = ".d") }
abcd <- c(a = "tpos", b = "tneg", c = "cpos", d = "cneg")
for (t in c("RR", "OR", "RD")) real("dat.bcg", t, abcd)
for (s in list(c("dat.collins1985a", "b.xti", "nti", "b.xci", "nci"), c("dat.nielweise2007", "ai", "n1i", "ci", "n2i"),
               c("dat.li2007", "ai", "n1i", "ci", "n2i"), c("dat.egger2001", "ai", "n1i", "ci", "n2i"),
               c("dat.yusuf1985", "ai", "n1i", "ci", "n2i"), c("dat.hine1989", "ai", "n1i", "ci", "n2i"))) {
  cols <- tbl(s[1], s[2], s[3], s[4], s[5]); for (t in c("OR", "RD")) real(s[1], t, cols)
}
g2 <- c(m1 = "m1i", sd1 = "sd1i", n1 = "n1i", m2 = "m2i", sd2 = "sd2i", n2 = "n2i")
real("dat.normand1999", "MD", g2); real("dat.normand1999", "SMD", g2); real("dat.curtis1998", "ROM", g2)
real("dat.gibson2002", "SMD", g2)
rn <- c(r = "ri", n = "ni")
for (n in c("dat.mcdaniel1994", "dat.molloy2014", "dat.cohen1981")) for (t in c("ZCOR", "UCOR", "COR")) real(n, t, rn)
xt <- c(x1 = "x1i", t1 = "t1i", x2 = "x2i", t2 = "t2i"); real("dat.hart1999", "IRR", xt); real("dat.nielweise2008", "IRR", xt)
xn <- c(x = "xi", n = "ni")
for (n in c("dat.pritz1997", "dat.debruin2009")) for (t in c("PR", "PLO", "PAS", "PFT")) if (all(c("xi", "ni") %in% names(get(n)))) real(n, t, xn)
for (t in c("ARAW", "ABT", "AHW")) real("dat.bonett2010", t, c(alpha = "ai", k = "mi", n = "ni"))
yv <- c(yi = "yi", vi = "vi")
for (n in c("dat.hackshaw1998", "dat.raudenbush1985", "dat.bangertdrowns2004", "dat.konstantopoulos2011", "dat.begg1989"))
  if (all(yv %in% names(get(n)))) real(n, "GENERIC", yv)

# ---- 4. Other analyses on random data ----
other <- list()
rec <- function(kind, data, ...) other[[length(other) + 1]] <<- list(kind = kind, data = data, expected = list(...))
for (i in 1:8) {                                             # 2x2 pooling; odd i has zero cells, even i none
  k <- sample(3:15, 1); lo <- i %% 2
  t2 <- data.frame(a = sample((1 - lo):12, k, TRUE), c = sample((1 - lo):12, k, TRUE)); t2$b <- sample(15:80, k, TRUE); t2$d <- sample(15:80, k, TRUE)
  for (m in c("OR", "RR", "RD")) { r <- quiet(rma.mh(measure = m, ai = t2$a, bi = t2$b, ci = t2$c, di = t2$d, correct = FALSE)); rec(paste0("MH-", m), t2, est = num(r$beta), se = num(r$se), p = num(r$pval)) }
  r <- quiet(rma.peto(ai = t2$a, bi = t2$b, ci = t2$c, di = t2$d)); rec("Peto", t2, est = num(r$beta), se = num(r$se), Q = num(r$QE), p = num(r$pval))
}
three_level <- function(d, method = "REML") quiet(rma.mv(yi, vi, random = ~ 1 | cluster/id, data = d, method = method, control = list(rel.tol = 1e-10, iter.max = 2000, eval.max = 4000)))
mv_I2 <- function(r) {                                       # rma.mv() has no I2: metafor's website, "I^2 for Multilevel and Multivariate Models"
  W <- solve(as.matrix(r$V)); X <- model.matrix(r); P <- W - W %*% X %*% solve(t(X) %*% W %*% X) %*% t(X) %*% W
  100 * r$sigma2 / (sum(r$sigma2) + (r$k - r$p) / sum(diag(P)))
}
rve <- function(f, d, weights) {                             # robumeta; each effect of a study is one row
  d$study <- as.integer(factor(d$cluster)); r <- robumeta::robu(f, data = d, studynum = study, var.eff.size = vi, modelweights = weights, rho = .8, small = FALSE); t <- r$reg_table
  c(list(est = num(t$b.r), se = num(t$SE), lo = num(t$CI.L), hi = num(t$CI.U), p = num(t$prob), tau2 = num(r$mod_info$tau.sq)), if (weights == "HIER") list(omega2 = num(r$mod_info$omega.sq)))
}
for (i in 1:8) {                                             # clustered effects
  m <- sample(4:15, 1); cl <- rep(1:m, sample(1:5, m, TRUE)); k <- length(cl)
  d <- data.frame(cluster = cl, id = 1:k, vi = signif(exp(runif(k, -4, -1)), 6))
  d$yi <- signif(.3 + rnorm(m, 0, .3)[cl] + rnorm(k, 0, .15) + rnorm(k, 0, sqrt(d$vi)), 8)
  for (w in c("CORR", "HIER")) do.call(rec, c(list(paste("RVE", w), d), rve(yi ~ 1, d, w)))
  r <- three_level(d)
  rec("Three-level", d, est = num(r$beta), se = num(r$se), between = num(r$sigma2[1]), within = num(r$sigma2[2]), I2between = mv_I2(r)[1], I2within = mv_I2(r)[2],
      ll = num(logLik(r)), llML = num(logLik(three_level(d, "ML"))))
}
clustered <- function(yi, vi, cluster) data.frame(cluster = as.integer(factor(cluster)), id = seq_along(yi), vi = as.numeric(vi), yi = as.numeric(yi))
kon <- dat.konstantopoulos2011; ass <- dat.assink2016; ber <- dat.berkey1998
I2_sets <- list(                                             # I2 of the three-level model: published data, then edge cases
  "konstantopoulos2011" = clustered(kon$yi, kon$vi, kon$district), "assink2016" = clustered(ass$yi, ass$vi, ass$study), "berkey1998" = clustered(ber$yi, ber$vi, ber$trial),
  "equal variances" = clustered(c(0, .4, .2, .6, 1, .8, .1, .5, .3, .7, 1.1, .9), rep(.02, 12), rep(1:4, each = 3)),
  "three effects" = clustered(c(.1, .9, .3), c(.02, .05, .03), c(1, 1, 2)),
  "no heterogeneity" = clustered(c(.3, .32, .29, .31, .3, .28, .33, .3), c(.05, .02, .08, .04, .1, .03, .06, .02), rep(1:4, each = 2)),
  "one very precise effect" = clustered(c(.2, .9, -.3, .5, 1.2, .1, .4), c(1e-6, .05, .08, .04, .1, .03, .06), c(1, 1, 2, 2, 3, 3, 4)),
  "each effect its own cluster" = clustered(c(.1, .6, -.2, .4, .9, .3), c(.02, .05, .01, .04, .03, .06), 1:6),
  "each effect its own cluster, one very precise" = clustered(c(.2, .9, -.3, .5, 1.2), c(1e-6, .05, .08, .04, .1), 1:5))
for (n in names(I2_sets)) {
  d <- I2_sets[[n]]; own <- !anyDuplicated(d$cluster)        # own cluster: one variance only, and I2 of rma()
  I2 <- if (own) num(rma(yi, vi, data = d, method = "REML", control = list(threshold = 1e-12, maxiter = 1000))$I2) else mv_I2(three_level(d))
  do.call(rec, c(list("Three-level I2", c(list(name = rep(n, nrow(d))), d), I2 = sum(I2)), if (!own) list(I2between = I2[1], I2within = I2[2])))
}
rve_sets <- list(                                            # RVE with moderators: published data, few clusters, clusters of one effect
  data.frame(cluster = kon$district, x = kon$year - 1990, z = kon$school, yi = as.numeric(kon$yi), vi = as.numeric(kon$vi)),
  data.frame(cluster = ass$study, x = ass$year, z = ass$pubstatus, yi = as.numeric(ass$yi), vi = as.numeric(ass$vi)),
  data.frame(cluster = ber$trial, x = ber$year - 1983, z = as.integer(ber$outcome == "PD"), yi = as.numeric(ber$yi), vi = as.numeric(ber$vi)),
  data.frame(cluster = c(1, 1, 2, 2, 3, 3, 4, 4), x = c(1, 2, 3, 4, 2, 5, 3, 6), z = c(0, 1, 1, 0, 1, 1, 0, 0), yi = c(.1, .3, .5, .7, .2, .8, .4, .6), vi = c(.04, .05, .03, .06, .04, .05, .03, .04)),
  data.frame(cluster = 1:7, x = c(3, 1, 4, 1, 5, 9, 2), z = c(0, 0, 1, 1, 0, 1, 0), yi = c(.2, .1, .5, -.1, .4, .9, .3), vi = c(.02, .05, .01, .04, .03, .06, .02)))
for (d in rve_sets) for (f in c(~ x, ~ x + z)) {
  for (w in c("CORR", "HIER")) do.call(rec, c(list(paste0("RVE ", w, if (length(all.vars(f)) == 1) ", moderator" else ", two moderators"), d), rve(update(f, yi ~ .), d, w)))
}
shares <- list(                                              # limits beyond 0 and 1, on the scale that is shown
  list(xi = c(0, 1, 0), ni = c(20, 30, 25)), list(xi = c(20, 29, 38, 15, 55), ni = c(20, 30, 40, 15, 60)), list(xi = c(0, 4, 2, 5), ni = c(6, 5, 7, 5)), list(xi = c(15, 40, 5), ni = c(80, 120, 60)))
shown <- function(type, e, f) {
  r <- fit(as.numeric(e$yi), as.numeric(e$vi), "REML"); p <- predict(r, transf = f); s <- summary(e, transf = f)
  rec(paste("Shown", type), list(yi = as.numeric(e$yi), vi = as.numeric(e$vi)), est = p$pred, lo = p$ci.lb, hi = p$ci.ub, piLo = p$pi.lb, piHi = p$pi.ub, study = s$yi, studyLo = s$ci.lb, studyHi = s$ci.ub)
}
for (d in shares) for (type in c("PAS", "PFT")) shown(type, escalc(type, xi = d$xi, ni = d$ni), transf.iarcsin)
# transf.ztor2() squares a negative limit too; R² is 0 there
for (d in list(list(r2 = c(.001, .02, .15, .05), n = c(20, 30, 40, 25)), list(r2 = c(.9, .98, .7), n = c(6, 5, 7)))) shown("ZR2", escalc("ZR2", r2i = d$r2, ni = d$n, mi = rep(1, length(d$n))), function(x) transf.ztor2(pmax(x, 0)))
for (d in list(list(alpha = c(.05, .3, .12, .5), k = c(3, 5, 4, 6), n = c(12, 30, 15, 20)), list(alpha = c(.9, .99, .6, .97), k = c(2, 3, 2, 4), n = c(3, 4, 3, 5)), list(alpha = c(.7, .85, .8), k = c(10, 8, 12), n = c(100, 80, 150))))
  for (type in c("ABT", "AHW")) shown(type, escalc(type, ai = d$alpha, mi = d$k, ni = d$n), if (type == "ABT") transf.iabt else transf.iahw)
for (d in pool[sapply(pool, function(d) length(d$yi) >= 5)]) {  # bias tests, trim-and-fill, leave-one-out
  dd <- list(yi = d$yi, vi = d$vi); r <- fit(d$yi, d$vi, "DL")
  e <- regtest(d$yi, d$vi, model = "lm"); b <- quiet(ranktest(d$yi, d$vi))
  rec("Egger", dd, t = num(e$zval), p = num(e$pval))
  for (m in c("FE", "DL", "REML", "PM")) {                   # excess significance: fixed-effect mean, tau2 from the model
    a <- list(d$yi, d$vi, theta = num(fit(d$yi, d$vi, "FE")$beta), tau2 = fit(d$yi, d$vi, m)$tau2, rel.tol = 1e-10)
    x <- quiet(do.call(tes, c(a, test = "chi2")))
    out <- list(O = num(x$O), E = num(x$E), chi2 = num(x$X2), powers = x$power)
    if (length(d$yi) <= 15) out$p <- num(quiet(do.call(tes, c(a, test = "exact", progbar = FALSE)))$pval)   # too slow for more studies
    do.call(rec, c(list(paste0("TES ", m), dd), out))
  }
  rec("Begg", dd, tau = num(b$tau), p = num(b$pval))
  for (s in c("L0", "R0")) { f <- quiet(trimfill(r, estimator = s)); rec(paste0("Trim-and-fill ", s), dd, k0 = num(f$k0), est = num(f$beta), se = num(f$se)) }
  for (m in c("REML", "SJ", "HSk", "GENQM")) rec(paste0("Leave-one-out ", m), dd,
    tau2 = sapply(seq_along(d$yi), function(j) num(fit(d$yi[-j], d$vi[-j], m)$tau2)))
}

for (i in 1:40) {                                            # p-uniform and p-curve, with and without publication bias
  k <- sample(c(3:12, 20, 40, 120), 1); mu <- sample(c(-.6, -.2, 0, .2, .6), 1); keep <- sample(c(0, .2, 1), 1)
  d <- list(yi = numeric(), vi = numeric())
  while (length(d$yi) < k) {
    v <- signif(runif(1, .1, .5)^2, 6); y <- signif(rnorm(1, mu, sqrt(v)), 8)
    if (abs(y / sqrt(v)) > qnorm(.975) || runif(1) < keep) { d$yi <- c(d$yi, y); d$vi <- c(d$vi, v) }
  }
  r <- tryCatch(puniform_ref(d$yi, d$vi), error = function(e) NULL)      # error: nothing significant on that side
  if (!is.null(r)) do.call(rec, c(list(kind = "p-uniform", data = d), r))
  if (!is.null(r)) for (level in c(90, 99)) {                            # the fixed-effect interval is in the same report table
    q <- puniform_ref(d$yi, d$vi, level / 100); f <- rma(d$yi, d$vi, method = "FE", level = level)
    rec(paste0("p-uniform ", level), d, ciLow = q$ciLow, ciHigh = q$ciHigh, feLow = f$ci.lb, feHigh = f$ci.ub)
  }
  r <- pcurve_z(d$yi, d$vi); r$verdict <- match(r$verdict, c("insufficient", "evidential", "no-evidential", "inconclusive"))
  do.call(rec, c(list(kind = "p-curve", data = d), lapply(r, num)))
}

# Step-function selection models. The weights are Table 1 of Vevea & Woods (2005), typed from the paper
# (not from metafor's help page, which has an error in the moderate one-tailed column). The two-tailed
# functions are fitted here as printed, on one-tailed p-values; the app uses two-sided ones.
vw <- list(steps = c(.005, .01, .05, .10, .25, .35, .50, .65, .75, .90, .95, .99, .995, 1),
  moderate1 = c(1, .99, .95, .90, .80, .75, .65, .60, .55, .50, .50, .50, .50, .50),
  severe1   = c(1, .99, .90, .75, .60, .50, .40, .35, .30, .25, .10, .10, .10, .10),
  moderate2 = c(1, .99, .95, .90, .80, .75, .60, .60, .75, .80, .90, .95, .99, 1),
  severe2   = c(1, .99, .90, .75, .60, .50, .25, .25, .50, .60, .75, .90, .99, 1))
sel_data <- lapply(rep(c(5, 6, 8, 10), 2), function(k) {     # first half positive effects, second half negative
  v <- signif(runif(k, .1, .5)^2, 6); list(yi = signif(rnorm(k, .3, sqrt(v + .04)), 8), vi = v) })
for (i in 5:8) sel_data[[i]]$yi <- -sel_data[[i]]$yi
sel_fit <- function(d) {
  suppressPackageStartupMessages(library(metafor))
  r <- rma(yi, vi, data = d, method = "ML", control = list(threshold = 1e-11, maxiter = 20000))
  same <- if (r$beta[1] < 0) "less" else "greater"; other <- if (same == "less") "greater" else "less"
  one <- function(kind, ...) {
    s <- suppressWarnings(selmodel(r, type = "stepfun", control = list(rel.tol = 1e-15, x.tol = 1e-12, iter.max = 5000, eval.max = 5000), ...))
    list(kind = kind, est = s$beta[1], se = s$se[1], tau2 = s$tau2)
  }
  c(lapply(c("moderate1", "severe1"), function(w) one(paste("Fixed weights,", w), steps = vw$steps, delta = vw[[w]], alternative = same)),
    lapply(c("moderate2", "severe2"), function(w) one(paste("Fixed weights,", w), steps = vw$steps, delta = vw[[w]])),
    list(one("Fixed weights, opposite direction", steps = vw$steps, delta = vw$severe1, alternative = other),
         one("Fixed weights, custom one-sided", steps = c(.025, .5, 1), delta = c(1, .6, 1.3), alternative = same),
         one("Fixed weights, custom two-sided", steps = c(.05, .3, 1), delta = c(1, .5, .2), alternative = "two.sided")))
}
cl <- parallel::makeCluster(max(1, parallel::detectCores() - 2))   # selmodel() is slow
parallel::clusterExport(cl, "vw")
fits <- parallel::parLapplyLB(cl, sel_data, sel_fit)

# Continuous selection models. metafor's default integration is too coarse for the likelihood and for the
# standard errors, so it is tightened here, with the integral cut at y = -8 and 8 for the check of the SE.
# The SE is kept only if two settings agree within 0.5%, and not for the two-sided power model: its log(1 - p)
# has a sharp dip at y = 0 that integrate() can miss at every setting. Fits that do not converge are left out.
cont_data <- c(list(                                         # the slowest first; Hackshaw (k = 37) in one direction only
  with(dat.hackshaw1998, list(yi = as.numeric(yi), vi = as.numeric(vi), alts = "greater")),
  with(escalc("RR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg), list(yi = as.numeric(yi), vi = as.numeric(vi)))),
  sel_data[c(1, 3, 4, 6, 7)])
cont_jobs <- list()
for (d in cont_data) for (type in c("halfnorm", "negexp", "power", "beta")) for (alt in if (is.null(d$alts)) c("greater", "less", "two.sided") else d$alts)
  cont_jobs[[length(cont_jobs) + 1]] <- list(type = type, alt = alt, yi = d$yi, vi = d$vi)
cont_fit <- function(j) {
  suppressPackageStartupMessages(library(metafor))
  r <- rma(j$yi, j$vi, method = "ML", control = list(threshold = 1e-11, maxiter = 20000))
  fit <- function(int, ...) tryCatch(suppressWarnings(selmodel(r, type = j$type, alternative = j$alt,
    control = c(list(optimizer = "nlminb", intCtrl = c(list(subdivisions = 1000), int)), list(...)))), error = function(e) NULL)
  s <- fit(list(rel.tol = 1e-8)); if (is.null(s)) return(NULL)
  s2 <- fit(list(rel.tol = 1e-9, lower = -8, upper = 8), beta.init = s$beta[1], tau2.init = max(s$tau2, 1e-6), delta.init = pmin(pmax(s$delta, 1e-4), 99))
  ok <- !(j$type == "power" && j$alt == "two.sided") && !is.null(s2) && isTRUE(abs(s2$se / s$se - 1) < .005)
  c(j, list(ll = as.numeric(logLik(s)), mu = s$beta[1], se = if (ok) s$se else NA, tau2 = s$tau2, shape = I(as.numeric(s$delta))))
}
cont <- Filter(Negate(is.null), parallel::parLapplyLB(cl, cont_jobs, cont_fit, chunk.size = 1))
for (i in seq_along(fits)) for (f in fits[[i]]) rec(f$kind, sel_data[[i]], est = f$est, se = f$se, tau2 = f$tau2)

# ---- 5. Analyses that depend on an optimizer, and everything computed from a fit ----
# Fits are repeated with several optimizers and tight settings, and the one with the highest likelihood is kept.
source("scripts/crosscheck_models.R")
more <- crosscheck_models(cl)
parallel::stopCluster(cl)

# ---- 6. Generalised odds ratio (package genodds; last, so that the random data above stay the same) ----
gor <- function(rows) {
  e <- mapply(function(a, b) gor_genodds(a, b), rows$c1, rows$c2)
  text <- function(x) vapply(x, paste, "", collapse = ",")
  list(rows = data.frame(counts1 = text(rows$c1), counts2 = text(rows$c2)), yi = e["yi", ], vi = e["vi", ])
}
k <- I(2, 7); top <- sample(c(3, 10, 60), N, TRUE)              # few or many per category, so also zeros
draw <- function(i) { x <- sample(0:top[i], k[i], TRUE); if (sum(x) == 0) x[1] <- 1; x }
g <- gor(list(c1 = c(lapply(1:N, draw), list(c(0, 0, 20), c(20, 0, 0), c(0, 5, 0), c(12, 30))),     # 2 without overlap,
              c2 = c(lapply(1:N, draw), list(c(20, 0, 0), c(0, 0, 20), c(4, 0, 4), c(25, 18)))))    # one group all in the middle
effects[[length(effects) + 1]] <- c(list(type = "GOR", measure = "genodds"), g)
# With two categories it is the odds ratio, so metafor can check it: highest category = event
tab <- data.frame(a = I(1, 60), b = I(1, 60), c = I(1, 60), d = I(1, 60))
e <- escalc("OR", ai = a, bi = b, ci = c, di = d, data = tab)
effects[[length(effects) + 1]] <- list(type = "GOR", measure = "OR", yi = as.numeric(e$yi), vi = as.numeric(e$vi),
  rows = data.frame(counts1 = paste(tab$b, tab$a, sep = ","), counts2 = paste(tab$d, tab$c, sep = ",")))
# Lees et al. (2010): modified Rankin Scale after stroke, alteplase and placebo, by time to treatment
lees <- table(genodds::alteplase$mRS, genodds::alteplase$treat, genodds::alteplase$time)
g <- gor(list(c1 = lapply(1:4, function(i) lees[, "Alteplase", i]), c2 = lapply(1:4, function(i) lees[, "Placebo", i])))
pub[[length(pub) + 1]] <- c(list(name = "alteplase (genodds)", type = "GOR"), g, list(fits =
  lapply(c("REML", "DL", "PM", "ML", "SJ", "HS"), function(m) c(list(method = m, test = "z"), summ(fit(g$yi, g$vi, m))))))

# ---- 7. Curved moderators on a large scale, and selection models at other levels (no random data) ----
# Fitted here on (x - mean)/SD, where rma() has no numerical trouble; the omnibus test, tau2, QE and the coefficient of the
# highest power (times SD^power) do not depend on that. A restricted cubic spline and ns() span the same curves.
bcg <- escalc("RR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg)
bcg$size <- with(bcg, tpos + tneg + cpos + cneg)
for (x in c("year", "size")) for (curve in c("poly2", "poly3", "rcs3", "rcs4", "rcs5")) for (test in c("z", "knha")) {
  v <- bcg[[x]]; z <- (v - mean(v)) / sd(v); power <- if (curve == "poly3") 3 else 2
  rcs <- startsWith(curve, "rcs"); q <- if (rcs) quantile(v, list(rcs3 = c(.1, .5, .9), rcs4 = c(.05, .35, .65, .95), rcs5 = c(.05, .275, .5, .725, .95))[[curve]])   # Harrell's positions
  M <- if (rcs) unclass(splines::ns(v, knots = q[-c(1, length(q))], Boundary.knots = range(q))) else outer(z, 1:power, `^`)
  r <- rma(bcg$yi, bcg$vi, mods = M, test = test, control = list(threshold = 1e-11, maxiter = 20000))
  e <- list(QM = num(r$QM), QMp = num(r$QMp), tau2 = num(r$tau2), QE = num(r$QE))
  if (!rcs) e$top <- num(tail(r$beta, 1)) / sd(v)^power
  do.call(rec, c(list(paste("Curve", curve, x, test), list(yi = as.numeric(bcg$yi), vi = as.numeric(bcg$vi), x = v)), e))
}
for (level in c(90, 99)) {
  r <- rma(yi, vi, data = bcg, method = "ML", level = level, control = list(threshold = 1e-11, maxiter = 20000))
  s <- list(step = selmodel(r, type = "stepfun", steps = .025, alternative = "less"),
            fixed = selmodel(r, type = "stepfun", steps = c(.025, .5, 1), delta = c(1, .6, 1.3), alternative = "less"),
            halfnorm = selmodel(r, type = "halfnorm", alternative = "less"))
  for (type in names(s)) rec(paste("Selection interval", type, level), list(yi = as.numeric(bcg$yi), vi = as.numeric(bcg$vi)),
    lo = num(s[[type]]$ci.lb), hi = num(s[[type]]$ci.ub), se = num(s[[type]]$se))
}

# ---- 8. Tetrachoric correlations over the whole range, to -1 and 1 (no random data) ----
# metafor's values, and the exact root with its variance: see tetrachoric_exact.R.
tet <- as.data.frame(matrix(c(
  100, 1, 1, 100,        100, 1, 2, 97,         90, 10, 1, 99,         500, 3, 4, 480,        45, 5, 10, 40,
  1, 30, 10000, 1,       1, 100, 100, 1,        1000, 1, 1, 1000,      30, 1, 40, 30,         2, 400, 1, 3,
  5000, 1, 60, 5000,     2, 1, 1, 5,            1, 1, 1, 1,            1, 1, 1, 1e6,          1e6, 1, 1, 1e6,
  1e6, 3, 9e5, 40,       2e5, 7e5, 12, 9e5,     999000, 900, 90, 10,   1, 1e6, 1e6, 1e6,      1e5, 40, 7, 1e6,
  20, 10, 10, 5,         37, 41, 52, 48,        3, 60, 45, 8,          300, 2, 30, 4,         12, 1, 700, 900,
  150, 9, 11, 170,       8000, 90, 70, 9000,    6, 2500, 2300, 15,     1, 7, 30, 2000,        60000, 3e5, 2e5, 4e5),
  ncol = 4, byrow = TRUE, dimnames = list(NULL, c("a", "b", "c", "d"))))
e <- quiet(escalc("RTET", ai = a, bi = b, ci = c, di = d, data = tet))
tet <- data.frame(tet, metaforYi = as.numeric(e$yi), metaforVi = as.numeric(e$vi), t(mapply(tet_exact, tet$a, tet$b, tet$c, tet$d)))

# ---- 9. Trim-and-fill with every tau^2 estimator, and the side on which studies are missing ----
# The side follows from the slope of a regression with the estimator of the model. A fixed-effect regression gives another side in only about 5% of random
# datasets, so 8 of the 12 datasets for each estimator are chosen because it does. (At the end, with a seed of its own, so that the data above stay the same.)
# trimfill() makes its last fit without the control settings of the model, so it is repeated here with those of fit().
set.seed(20261226)
filled <- function(r, method, est) tryCatch({
  f <- quiet(trimfill(r, estimator = est)); g <- fit(as.numeric(f$yi), as.numeric(f$vi), method)
  c(right = if (f$side == "right") 1 else 0, k0 = num(f$k0), est = num(g$beta), se = num(g$se))
}, error = function(e) if (grepl("Trim and fill algorithm|missing value where", conditionMessage(e))) c(right = NA, k0 = NA, est = NA, se = NA) else stop(e))   # no result: Q0 is not defined, or k0 goes round in circles
for (m in METHODS[!grepl("GENQ", METHODS)]) {                # with GENQ and GENQM metafor also pools with the custom weights
  wanted <- c(other = 8, same = 4)
  while (any(wanted > 0)) {
    d <- rnd(sample(5:20, 1)); if (runif(1) < .3) d$yi <- round(d$yi, 1)      # equal effects
    x <- tryCatch(fit(d$yi, d$vi, m, mods = sqrt(d$vi)), error = function(e) NULL)
    if (is.null(x)) next                                     # metafor did not converge
    what <- if ((coef(lm(yi ~ sqrt(vi), d, weights = 1 / vi))[2] < 0) == (x$beta[2] < 0)) "same" else "other"      # lm(): the slope with fixed-effect weights
    if (wanted[[what]] == 0) next
    r <- tryCatch(fit(d$yi, d$vi, m), error = function(e) NULL); if (is.null(r)) next
    f <- tryCatch(sapply(c("L0", "R0", "Q0"), function(s) filled(r, m, s)), error = function(e) NULL)
    if (is.null(f) || is.na(f["right", "L0"]) || (what == "other" && f["k0", "L0"] == 0)) next      # those with another side have something to fill in
    wanted[[what]] <- wanted[[what]] - 1
    rec(paste("Trim-and-fill,", m), list(yi = d$yi, vi = d$vi), right = f[["right", "L0"]], k0 = unname(f["k0", ]), est = unname(f["est", ]), se = unname(f["se", ]))
  }
}

# ---- 10. REML and ML: the highest maximum of the likelihood (no random data) ----
# In these data the likelihood has two maxima, or Fisher scoring takes steps that are far too long or too short, so that rma() can stop with an error or at the lower maximum.
# So the reference is an own search: the log-likelihood in 4000 steps up to far above the squared range of the effects, then the root of its derivative next to the best one.
highest <- function(yi, vi, X, reml) {
  at <- function(t2) {
    w <- 1 / (vi + t2); XWX <- crossprod(X, w * X); P <- diag(w) - (w * X) %*% solve(XWX, t(w * X)); r <- drop(P %*% yi)
    c(ll = (sum(log(w)) - sum(yi * r) - if (reml) as.numeric(determinant(XWX)$modulus) else 0) / 2, slope = sum(r^2) - if (reml) sum(diag(P)) else sum(w))
  }
  t2 <- c(0, exp(seq(log(min(vi) / 1e4), log(10 * diff(range(yi))^2), length.out = 4000))); i <- which.max(sapply(t2, function(t) at(t)["ll"]))
  if (i == 1) 0 else uniroot(function(t) at(t)["slope"], t2[c(i - 1, i + 1)], tol = 1e-15)$root
}
for (d in list(
  list("REML", yi = c(-.0955, -.353, -.0427, .303, .336, -.127, .078, .03), vi = c(.295, .00584, .0649, .00327, .233, .157, .204, .129)),
  list("REML", yi = c(.387, .667, .398, .503, .369, .416, .193, .352), vi = c(.12, .223, .0901, .015, .0719, .0954, .00711, .0466)),
  list("REML", yi = c(-1.5, .242, .279), vi = c(.259, .00138, .00157)),
  list("REML", yi = c(.326, 1.51, .135, -2.86), vi = c(.00759, .93, .000918, .876)),
  list("ML", yi = c(-.133, -3.5, .071, .323), vi = c(.022, .779, .000783, .00763)),
  list("ML", yi = c(.282, -.599, .197, 1.46, .431, -.111, .359, .116, .171), vi = c(.00106, .0836, .00068, .105, .0204, .741, .000346, .0221, .294)),
  list("ML", yi = c(2.6, -.383, -.609), vi = c(.718, .00825, .000977)),
  list("ML", yi = c(.102, -.00258, -.306, .389, -1.94, -.133, 2.18), vi = c(.00373, .00238, .186, .231, .298, .00503, .419)),
  list("REML", yi = c(.649, .0248, .0949, .182, .446, .347, .997, .494, .387), vi = c(.0673, .00846, .115, .149, .287, .0249, .0483, .245, .142), a = c(1.86, .17, -.27, -.5, -.3, -.64, 2.68, .38, .27)),
  list("REML", yi = c(.159, 2.74, .613, .274), vi = c(.000543, .829, .00387, .00834), a = c(-1.28, .45, 1.34, .64)),
  list("REML", yi = c(1.46, .411, .0704, 1.81, .524), vi = c(.577, .0005, .022, .0167, .00263), a = c(1.02, .78, -.99, -.48, .42), b = c(2.7, .58, 1.76, -1.11, .48)),
  list("REML", yi = c(.209, .0229, 1.15, .153, .812, -.294), vi = c(.0248, .00473, .00924, .0103, .0105, .197), a = c(1.27, -2.38, -.82, -.3, .35, .98), b = c(-.33, .19, 1.65, 1.07, -1.71, -.41), c = c(-.73, -.5, 1.17, -.16, -.78, -.31)),
  list("ML", yi = c(-3.43, -.526, .506, 2.06, .338, .107, .229), vi = c(.299, .00226, .103, .369, .00138, .000558, .000342), a = c(-.66, -1.51, .38, .37, .43, -.44, -.38), b = c(-.74, -2.13, 1.75, .15, -1.14, -.11, 1)),
  list("ML", yi = c(.691, -.212, .164, .602, 1.67, .413), vi = c(.155, .0477, .00552, .00264, .102, .00122), a = c(.8, -1.3, -.27, 1.23, .52, .06)))) {
  data <- d[-1]; X <- do.call(cbind, c(list(rep(1, length(d$yi))), data[-(1:2)])); t2 <- highest(d$yi, d$vi, X, d[[1]] == "REML")
  rec(paste("Highest maximum,", d[[1]]), data, tau2 = t2, worker = t2, converged = 1)
}

out <- file.path("js", "tests", "crosscheck_reference.json")
write_json(list(meta = list(metafor = as.character(packageVersion("metafor")), metadat = as.character(packageVersion("metadat")),
                            R = paste(R.version$major, R.version$minor, sep = ".")),
                effects = effects, smdExact = exact, pool = pool, reg = reg, published = pub, other = other, selmodel = cont, more = more, tetrachoric = tet),
           out, digits = base::I(13), na = "null", auto_unbox = TRUE, dataframe = "columns")
cat(length(unique(sapply(effects, `[[`, "type"))), "effect types,", length(pool), "pooling,", length(other), "other and", length(reg), "regression datasets,", length(cont), "continuous selection models,", length(more), "other models,",
    length(pub), "analyses of", length(unique(sapply(pub, `[[`, "name"))), "published datasets\n")
