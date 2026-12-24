# =============================================================================
# crosscheck_glmm_reg.R — independent results for meta-regression with a GLMM, on published, random and edge-case data
#
#   Rscript scripts/crosscheck_glmm_reg.R      writes js/tests/crosscheck_glmm_reg.json (needs metafor, lme4, BiasedUrn, numDeriv, boot)
#
# The model is that of crosscheck_glmm.R with mean x_i'beta for study i instead of mu: the counts have their exact distribution, the true effects are
# N(x_i'beta, tau2), fitted by maximum likelihood (Stijnen, Hamza & Ozdemir 2010, eq. 7, 10, 13 and 15, with covariates).
#
# RULE: never copy a formula, a table of constants or an algorithm from the app. Each fit is done twice:
#   metafor  rma.glmm(mods = ), with the settings of crosscheck_glmm.R. Its OR fits get LIMIT seconds; where tau2 is 0 or close to it, they stopped with an error, ran longer, or gave a wrong result.
#   ml       the highest point of the same likelihood, written here from its definition: dhyper() and the sum over all possible tables for OR, and the binomial
#            and Poisson probabilities. The integral over the true effect of a study is a sum over equally spaced points (the trapezoidal rule), which is exact to
#            rounding for a smooth function that vanishes at both ends. glmer's 25 points and metafor's integrate() are not exact enough for the tolerances.
# Checks of `ml` in every run. The script stops if one fails.
#   - found again from other starts, with points twice as close: within a tenth of TOL;
#   - log-likelihood and QE against integrate() with dbinom(), dpois() and BiasedUrn's noncentral hypergeometric distribution: 1e-6, and 1e-9 relative;
#   - standard errors against a numerical Hessian: 2e-6 relative (a tenth of TOL);
#   - separation: linear programming, twice (another formulation, or a proof if every study is at an end of its range). Data in `rows` have none, so they have one finite best beta for each tau;
#   - if every study is at an end of its range: the likelihood is compared with its limit for tau to infinity (see `unbounded` in `about`);
#   - the restricted cubic spline against splines::ns() with the same knots, which spans the same curves.
# What the fields of the JSON file mean is in its `about`.
# =============================================================================
started <- Sys.time()
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(metadat); library(jsonlite); library(parallel) }))
source("scripts/glmm_reference.R")
set.seed(20261225)
LIMIT  <- 60                                          # seconds for one fit by metafor
TOL    <- list(beta = 1e-5, se = 2e-5, tau2 = 1e-5, tau2abs = 1e-6, I2 = 1e-4, QE = 1e-8, QM = 1e-4, LRT = 1e-5, ll = 1e-5)      # app against ml
LIMITS <- list(beta = 1e-3, se = 1e-3, tau2 = 1e-3, tau2abs = 1e-4)                                                            # metafor against ml

about <- list(
  model = "theta_i ~ N(x_i'beta, tau2); the counts given theta_i have their exact distribution: OR noncentral hypergeometric given the totals, IRR binomial given x1 + x2, PLO binomial, IR Poisson. Maximum likelihood.",
  rows = "One regression each, all with a finite estimate. `separated`: data for which at least one coefficient is infinite; see below.",
  data = "Raw counts, named as the app's inputs. PLO: x of n. IR: x events in time t.",
  mods = "Value of each moderator for each study in `data`, as typed. null: missing (in the app's study objects that is NaN for a continuous moderator and \"\" for a categorical one, never null).",
  moderators = "In the form that metaRegression() takes: key, type, transform. `interactions`: its opts.interactions, with name, termA, termB.",
  studies = "kGiven: number in `data`. leftOut: positions (from 1) of studies without information about the effect (kLeftOut of them; those metafor leaves out). missing: positions of the other studies without a value for a moderator (kMissing). A study that is both counts in leftOut only. k: the number used. Levels, reference level, knots and centre come from the k studies used.",
  X = "Design matrix that R used, one row per study used, in the order of `data`; colNames as in buildDesignMatrix(). refLevels: first level in code-point order. knots: 10th, 50th and 90th percentile (quantile type 7). centres: subtracted before squaring if the mean is more than 50 SDs from 0: the mean rounded to ceil(2 - log10(SD)) decimals.",
  metafor = "Result of rma.glmm(mods = ), or only `error`: its own message, or that it was stopped after `timeLimit` seconds. `ml`: highest point of the same likelihood, found independently. Fields of both:",
  beta = "Coefficients on the log scale (logit for PLO), in the order of colNames, for the moderators as in X. se, vcov: from the Hessian over beta and tau; if tau2 = 0 from the information about beta alone (in ml; metafor always uses both, and stops at a tiny tau2).",
  I2 = "100 * tau2 / (tau2 + vt), with metafor's vt for the same X, from yi and vi of escalc(). ll: log-likelihood with all constants, for OR and IRR conditional on the totals. For metafor it is the likelihood of ml at metafor's estimates, because metafor's own is wrong for IRR, PLO and IR.",
  tests = "`z`: normal and chi-squared; `t`: t and F with k - p df. stat and p: per coefficient; lo and hi: 95% intervals. QM and QMp: all coefficients except the intercept; mods: the same per moderator and interaction, its Wald test. QM is chi-squared for z and F (chi-squared / df) for t. contrasts: L'beta for each row of `contrasts`, with est, se, stat, p, lo, hi.",
  terms = "Moderators, then interactions: name, cols (positions in colNames, from 0), df. lrt, lrtP: likelihood ratio test (ml) against the model without these columns, on the same studies. Other columns stay, also those of an interaction with this moderator.",
  QE = "Likelihood ratio test of the model with tau2 = 0 against the saturated model (each study its own effect), from ml, with QEdf = k - p and QEp. metafor$QE: its QE.LRT; compare with it only if QEuse is \"metafor\". If it is \"ml\", metafor stopped, or gives 0 or nothing because glm() diverges for its saturated model with the tight tolerance used here (with glm's default it gives the value of ml).",
  R2 = "max(0, (tau2_0 - tau2) / tau2_0), a proportion; null if tau2_0 = 0. tau2_0: tau2 of the model with an intercept only, on the same studies (ml). metafor does not give it.",
  AIC = "-2 ll + 2 (p + 1). BIC: -2 ll + (p + 1) log(k). From ml.",
  use = "\"metafor\" if it agrees with ml within `limits`, so that both can be compared with; otherwise \"ml\", and `why` gives the reason.",
  limits = "beta: in standard errors; se and tau2: relative (tau2abs: absolute, if that is larger). tolerances: the same for the app against ml, I2, LRT and ll absolute, QE and QM relative. ml itself was found again within a tenth of them.",
  separated = "infinite: every column that can go to infinity while the likelihood does not fall, without the intercept unless it is the only one. moderators: as above. Found by linear programming: a direction d other than 0 with x_i'd = 0 if the count of study i is not at an end of its range, >= 0 at the upper and <= 0 at the lower end (`end`: 0, 1, -1). direction: one such d. The finite coefficients are not given. metafor: what rma.glmm() gives, or its error; its numbers are no estimates, only where its search ended.",
  unbounded = "Data without a maximum, although no coefficient is separated: every study is at an end of its range (`end`), the two ends mixed over the moderator. With beta = c * tau and tau to infinity, the probability of the counts of study i goes to pnorm(x_i'c) at the upper and pnorm(-x_i'c) at the lower end. limit: the maximum over c of the sum of log pnorm(end * x_i'c), and c: where it is, in the order of colNames. The log-likelihood is on the scale of `ll`, with all constants; that is also relative to the saturated model (each study its own effect), whose log-likelihood is 0 here, because at an effect of plus or minus infinity these counts are certain. grid: for each tau the highest log-likelihood over beta; highest: the largest of these. All are below the limit and rise towards it, so there is no estimate. metafor: as in separated.",
  limit = "In `rows`, only if every study is at an end of its range: the same limit, with its c. ml$ll is above it, so these data do have an estimate.")

# ---- Functions that run in the worker processes ----
# The likelihood of one study as a function of its true effect theta: list(l = log-likelihood with all constants, s = its derivative, v = minus the second derivative)
studyLL <- function(type, d, i) {
  binom <- function(x, n, off) { const <- lchoose(n, x); function(theta) { e <- theta + off
    list(l = const + x * plogis(e, log.p = TRUE) + (n - x) * plogis(-e, log.p = TRUE), s = x * plogis(-e) - (n - x) * plogis(e), v = n * plogis(e) * plogis(-e)) } }
  switch(type,
    PLO = binom(d$x[i], d$n[i], 0),
    IRR = binom(d$x1[i], d$x1[i] + d$x2[i], log(d$t1[i] / d$t2[i])),
    IR  = { x <- d$x[i]; t <- d$t[i]; function(theta) { m <- t * exp(theta); list(l = x * (theta + log(t)) - m - lgamma(x + 1), s = x - m, v = m) } },
    OR  = { n1 <- d$a[i] + d$b[i]; n2 <- d$c[i] + d$d[i]; m <- d$a[i] + d$c[i]
            j <- max(0, m - n2):min(n1, m) - d$a[i]; w <- dhyper(j + d$a[i], n1, n2, m, log = TRUE); own <- w[j == 0]      # tables relative to the observed one
            function(theta) { e <- outer(theta, j) + rep(w, each = length(theta)); top <- e[cbind(seq_along(theta), max.col(e, "first"))]
              q <- exp(e - top); total <- rowSums(q); mean <- drop(q %*% j) / total
              list(l = own - top - log(total), s = -mean, v = rowSums(q * outer(-mean, j, `+`)^2) / total) } })
}
# Log of the integral of exp(l(theta)) N(theta; m, tau2), and its derivatives with respect to m and tau, from the moments of theta - m. The integrand is
# log-concave and falls at least as fast as a normal density with SD tau. `fine` = 1, or 2 for points twice as close over a wider range
integral <- function(f, m, tau, fine = 1) {
  g <- function(theta) { r <- f(theta); r$g <- r$l - (theta - m)^2 / (2 * tau^2); r }
  slope <- function(theta) f(theta)$s - (theta - m) / tau^2                       # falls with theta, so the peak is where it is 0
  s0 <- f(m)$s; far <- m + s0 * tau^2                                             # the peak is between m and far
  peak <- if (slope(far) * s0 >= 0) far else uniroot(slope, sort(c(m, far)), tol = 1e-3 * min(tau, 1))$root
  depth <- 40 * fine; lo <- peak - tau * sqrt(2 * depth); hi <- peak + tau * sqrt(2 * depth); top <- g(peak)$g
  repeat {                                            # narrow the range to where the integrand is above exp(-depth) of its peak
    theta <- seq(lo, hi, length.out = 41); low <- g(theta)$g < top - depth; width <- hi - lo
    lo <- max(lo, theta[low & theta < peak]); hi <- min(hi, theta[low & theta > peak]); if (hi - lo > width / 2) break
  }
  sharp <- max(g(seq(lo, hi, length.out = max(41, ceiling(2 * (hi - lo)))))$v)
  h <- min(.3, .7 / sqrt(sharp + 1 / tau^2)) / fine
  theta <- peak + h * (floor((lo - peak) / h):ceiling((hi - peak) / h)); r <- g(theta)
  most <- max(r$g); w <- exp(r$g - most); total <- sum(w); w <- w / total
  D <- theta - m; E1 <- sum(w * D); E2 <- sum(w * D^2)
  c(l = most + log(total * h) - log(tau) - .5 * log(2 * pi), m = E1 / tau^2, t = E2 / tau^3 - 1 / tau,
    mm = sum(w * (D - E1)^2) / tau^4 - 1 / tau^2, mt = sum(w * (D - E1) * (D^2 - E2)) / tau^5 - 2 * E1 / tau^3,
    tt = sum(w * (D^2 - E2)^2) / tau^6 - 3 * E2 / tau^4 + 1 / tau^2)
}
# Log-likelihood of all studies at (beta, tau), gradient and Hessian. At tau = 0: over beta only, and `slope`, the derivative with respect to tau2
total <- function(fs, X, beta, tau, fine = 1) {
  m <- drop(X %*% beta)
  if (tau == 0) {
    r <- sapply(seq_along(fs), function(i) unlist(fs[[i]](m[i])))
    return(list(ll = sum(r["l", ]), g = drop(crossprod(X, r["s", ])), h = -crossprod(X, r["v", ] * X), slope = sum(r["s", ]^2 - r["v", ]) / 2))
  }
  r <- sapply(seq_along(fs), function(i) integral(fs[[i]], m[i], tau, fine))
  mt <- crossprod(X, r["mt", ])
  list(ll = sum(r["l", ]), g = c(drop(crossprod(X, r["m", ])), sum(r["t", ])), h = rbind(cbind(crossprod(X, r["mm", ] * X), mt), c(mt, sum(r["tt", ]))))
}
climb <- function(at, p) {                            # Newton's method; near the maximum the step is not halved
  r <- at(p)
  for (i in 1:200) {
    step <- drop(solve(r$h, r$g)); size <- sqrt(max(0, -sum(step * r$g))); new <- at(p - step)
    if (size > 1e-3) while (!(is.finite(new$ll) && new$ll >= r$ll - 1e-10)) { step <- step / 2; new <- at(p - step) }
    p <- p - step; r <- new
    if (size < 1e-11) return(c(list(p = p, steps = i), r))
  }
  stop("Newton's method did not converge")
}
# The highest point of the likelihood, over beta and tau, from several tau. Two sets of starts; the second also has other betas and points twice as close
STARTS <- list(c(.02, .1, .3, .7, 1.5, 3), c(.05, .2, .5, 1, 2.2, 5))
maximise <- function(type, d, X, set = 1) {
  fs <- lapply(seq_len(nrow(X)), function(i) studyLL(type, d, i)); p <- ncol(X)
  Q <- qr(X); if (Q$rank < p) stop("columns that depend on each other")
  R <- qr.R(qr(X, LAPACK = FALSE)) / sqrt(nrow(X)); Z <- X %*% solve(R)              # Z: uncorrelated columns with mean square 1; beta = solve(R) %*% gamma
  yv <- escalcFor(type, d); w <- if (set == 1) 1 / yv$vi else rep(1, nrow(X))
  start <- drop(solve(crossprod(Z, w * Z), crossprod(Z, w * yv$yi)))
  zero <- climb(function(g) total(fs, Z, g, 0), start)
  best <- list(p = c(zero$p, 0), ll = zero$ll, h = zero$h)
  found <- numeric(0)
  for (tau in STARTS[[set]]) {
    memo <- NULL; at <- function(q) { if (!identical(memo$q, q)) memo <<- list(q = q, r = total(fs, Z, q[1:p], q[p + 1], set)); memo$r }
    r <- quiet(nlminb(c(if (set == 1) zero$p else start, tau), function(q) -at(q)$ll, function(q) -at(q)$g, function(q) -at(q)$h, lower = c(rep(-Inf, p), 1e-3),
                      control = list(iter.max = 500, eval.max = 1000, rel.tol = 1e-13, x.tol = 1e-9)))
    if (r$par[p + 1] <= .0011) next                   # tau went to 0
    if (r$par[p + 1] > 50) stop("tau goes to infinity")
    m <- climb(function(q) total(fs, Z, q[1:p], abs(q[p + 1]), set), r$par)
    if (max(eigen(m$h, TRUE, TRUE)$values) >= 0) stop("not a maximum")
    found <- c(found, m$p[p + 1]); if (m$ll > best$ll + 1e-10) best <- m
  }
  if (best$p[p + 1] == 0 && zero$slope > 0) stop("the likelihood rises from tau2 = 0, but no maximum above it was found")
  back <- solve(R); V <- solve(-best$h)[1:p, 1:p, drop = FALSE]
  tops <- sapply(fs, peakOf); sat <- sum(mapply(function(f, top) if (is.finite(top)) f(top)$l else 0, fs, tops))      # at infinity the count is certain
  if (!any(is.finite(tops)) && farthest(Z, sign(tops))$limit >= best$ll) stop("the likelihood is higher for tau to infinity")
  list(beta = drop(back %*% best$p[1:p]), vcov = back %*% V %*% t(back), tau2 = best$p[p + 1]^2, ll = best$ll, QE = 2 * (sat - zero$ll), beta0 = drop(back %*% zero$p), maxima = unique(round(found, 6)))
}
escalcFor <- function(type, d) switch(type,
  OR  = escalc("OR", ai = d$a, bi = d$b, ci = d$c, di = d$d),       IRR = escalc("IRR", x1i = d$x1, t1i = d$t1, x2i = d$x2, t2i = d$t2),
  PLO = escalc("PLO", xi = d$x, ni = d$n),                          IR  = escalc("IRLN", xi = d$x, ti = d$t))
peakOf <- function(f) {                               # theta where the likelihood of one study is highest, also -Inf or Inf
  s <- function(theta) f(theta)$s
  if (s(-30) <= 0) return(-Inf); if (s(30) >= 0) return(Inf)
  r <- uniroot(s, c(-30, 30), tol = 1e-12)$root; r - (-f(r)$s / f(r)$v)
}
# Every study at an end of its range: the limit of the log-likelihood for beta = c tau and tau to infinity, highest over c. It is the log-likelihood of a probit regression
farthest <- function(X, end) {
  at <- function(c) { e <- end * drop(X %*% c); q <- exp(dnorm(e, log = TRUE) - pnorm(e, log.p = TRUE))
    list(ll = sum(pnorm(e, log.p = TRUE)), g = drop(crossprod(X, end * q)), h = -crossprod(X, q * (q + e) * X)) }
  r <- climb(at, rep(0, ncol(X))); list(limit = r$ll, c = r$p)
}
# For data without a maximum: the highest log-likelihood over beta for each tau, and what it goes to
GRID <- c(0, .1, .3, 1, 3, 10, 30, 100, 300)
noMaximum <- function(type, d, X, end) {
  fs <- lapply(seq_len(nrow(X)), function(i) studyLL(type, d, i)); p <- ncol(X); R <- qr.R(qr(X)) / sqrt(nrow(X)); Z <- X %*% solve(R); far <- farthest(Z, end)
  fixed <- function(tau, start) climb(function(g) { r <- total(fs, Z, g, tau); list(ll = r$ll, g = r$g[1:p], h = r$h[1:p, 1:p, drop = FALSE]) }, start)
  best <- lapply(GRID, function(tau) fixed(tau, far$c * tau)); ll <- sapply(best, `[[`, "ll"); one <- which(GRID == 1); b <- drop(solve(R, best[[one]]$p))
  away <- function(tau) total(fs, Z, far$c * tau, tau)$ll                         # differs from the limit by terms in 1/tau and 1/tau^2, which cancel in (8 L(4 tau) - 6 L(2 tau) + L(tau)) / 3
  probit <- quiet(glm((end > 0) ~ 0 + X, family = binomial("probit"), control = glmCtl))
  c(far["limit"], list(c = drop(solve(R, far$c)), ll = ll, checks = c(probit = abs(as.numeric(logLik(probit)) - far$limit), extrapolated = abs((8 * away(4000) - 6 * away(2000) + away(1000)) / 3 - far$limit),
    integrate = abs(direct(type, d, X, b, 1, b, end)[["ll"]] - ll[one])), away = away(4000)))
}
# The log-likelihood and QE once more, with R's own densities and integrate(), and the SEs from a numerical Hessian
direct <- function(type, d, X, beta, tau, beta0, end) {
  m <- drop(X %*% beta)
  dens <- function(i, theta) switch(type, PLO = dbinom(d$x[i], d$n[i], plogis(theta)), IR = dpois(d$x[i], d$t[i] * exp(theta)),
    IRR = dbinom(d$x1[i], d$x1[i] + d$x2[i], d$t1[i] * exp(theta) / (d$t1[i] * exp(theta) + d$t2[i])),
    OR  = vapply(theta, function(q) BiasedUrn::dFNCHypergeo(d$a[i], d$a[i] + d$b[i], d$c[i] + d$d[i], d$a[i] + d$c[i], if (abs(q) < 1e-9) 1 + 1e-9 else exp(q), precision = 1e-12), 0))
  own <- escalcFor(type, d)$yi; zero <- drop(X %*% beta0)
  top <- sapply(seq_along(m), function(i) if (end[i] != 0) 0 else optimize(function(q) log(dens(i, q)), own[i] + c(-1, 1), maximum = TRUE, tol = 1e-8)$objective)
  c(QE = 2 * sum(top - sapply(seq_along(m), function(i) log(dens(i, zero[i])))), ll = sum(sapply(seq_along(m), function(i) {
    if (tau == 0) return(log(dens(i, m[i])))
    f <- function(theta) dens(i, theta) * dnorm(theta, m[i], tau)
    cuts <- seq(m[i] - 8.5 * tau, m[i] + 8.5 * tau, length.out = 18); if (type == "OR") cuts <- unique(pmin(27, pmax(-27, cuts)))
    log(sum(mapply(function(a, b) integrate(f, a, b, rel.tol = 1e-9, abs.tol = 0, subdivisions = 2000, stop.on.error = FALSE)$value, head(cuts, -1), cuts[-1])))
  })))
}
numericSE <- function(type, d, X, v) {
  fs <- lapply(seq_len(nrow(X)), function(i) studyLL(type, d, i)); p <- ncol(X); tau <- sqrt(v$tau2)
  L <- t(chol(v$vcov)); size <- c(rep(1, p), if (tau > 0) min(tau, .3))            # steps along uncorrelated directions, in standard errors
  f <- function(q) { q <- (q - 1) * size; total(fs, X, v$beta + drop(L %*% q[1:p]), if (tau > 0) tau + q[p + 1] else 0)$ll }
  H <- numDeriv::hessian(f, rep(1, length(size))) / outer(size, size)
  V <- solve(-H)[1:p, 1:p, drop = FALSE]; sqrt(diag(L %*% V %*% t(L)))
}
# What each process does. cols: the columns of X in the model
jobs <- list(
  metafor = function(s, j) {
    setTimeLimit(elapsed = LIMIT); on.exit(setTimeLimit(elapsed = Inf)); t <- system.time(r <- try(rmaGLMM(s$type, s$used, mods = s$X[, -1, drop = FALSE]), silent = TRUE))[[3]]
    if (t > LIMIT - .5) return(list(error = sprintf("no result after %d seconds", LIMIT)))
    if (inherits(r, "try-error")) list(error = trimws(gsub("\\s+", " ", sub("^Error *:? *", "", conditionMessage(attr(r, "condition")))))) else r },
  ml     = function(s, j) maximise(s$type, s$used, s$X[, j$cols, drop = FALSE], 1),
  again  = function(s, j) maximise(s$type, s$used, s$X[, j$cols, drop = FALSE], 2),
  ns     = function(s, j) maximise(s$type, s$used, cbind(1, unclass(splines::ns(s$X[, 2], knots = s$knots[[1]][2], Boundary.knots = s$knots[[1]][c(1, 3)])), s$X[, -(1:3), drop = FALSE]), 1),
  direct = function(s, j) direct(s$type, s$used, s$X, j$v$beta, sqrt(j$v$tau2), j$v$beta0, s$end),
  noMax  = function(s, j) noMaximum(s$type, s$used, s$X, s$end),
  numSE  = function(s, j) numericSE(s$type, s$used, s$X, j$v),
  llOf   = function(s, j) total(lapply(seq_len(nrow(s$X)), function(i) studyLL(s$type, s$used, i)), s$X, j$v$beta, sqrt(j$v$tau2), 2)$ll)

# ---- Data ----
sets <- list()
lin <- function(key, transform = "linear") list(key = key, type = "continuous", transform = transform)
fac <- function(key) list(key = key, type = "categorical", transform = "linear")
add <- function(type, name, data, mods, moderators, interactions = list(), separated = FALSE, unbounded = FALSE)
  sets[[length(sets) + 1]] <<- list(type = type, name = name, data = as.list(data), mods = as.list(mods), moderators = moderators, interactions = interactions, separated = separated, unbounded = unbounded)
inter <- function(a, b) list(list(name = paste0(a, "\u00d7", b), termA = a, termB = b))
w <- dat.nielweise2007; r <- dat.nielweise2008; b <- dat.bcg
bcg <- with(b, list(a = tpos, b = tneg, c = cpos, d = cneg)); rate <- list(x1 = r$x1i, t1 = r$t1i / 1000, x2 = r$x2i, t2 = r$t2i / 1000)
add("OR",  "bcg, latitude", bcg, list(latitude = b$ablat), list(lin("latitude")))
add("OR",  "bcg, latitude and allocation", bcg, list(latitude = b$ablat, allocation = b$alloc), list(lin("latitude"), fac("allocation")))
add("OR",  "bcg, year", bcg, list(year = b$year), list(lin("year")))
add("OR",  "nielweise2007, year", with(w, list(a = ai, b = n1i - ai, c = ci, d = n2i - ci)), list(year = w$year), list(lin("year")))
add("IRR", "nielweise2008, year", rate, list(year = r$year), list(lin("year")))
add("PLO", "nielweise2007 control, year", list(x = w$ci, n = w$n2i), list(year = w$year), list(lin("year")))
add("IR",  "nielweise2008 control, year", list(x = rate$x2, t = rate$t2), list(year = r$year), list(lin("year")))

letters3 <- function(k, of = c("a", "b", "c")) sample(rep_len(of, k))
dose <- function(k) round(runif(k, 0, 10), 1)
insert <- function(v, at, value) { for (i in seq_along(at)) v <- append(v, if (is.list(value)) value[[i]] else value[i], at[i] - 1); v }
x <- dose(12); add("OR", "random, continuous", draw("OR", 12, .15, -.8 + .12 * x, .4), list(dose = x), list(lin("dose")))
# Level "A" occurs only in a study that is not used; it would be the reference level
g <- letters3(11); o <- draw("OR", 11, .1, c(a = -.6, b = .2, c = .5)[g], .6)
o <- list(a = insert(o$a, c(2, 6, 9), c(0, 0, 7)), b = insert(o$b, c(2, 6, 9), c(60, 45, 80)), c = insert(o$c, c(2, 6, 9), c(0, 0, 9)), d = insert(o$d, c(2, 6, 9), c(58, 50, 77)))
add("OR", "random, categorical, no information, missing", o, list(group = insert(g, c(2, 6, 9), c("A", NA, NA))), list(fac("group")))
x <- dose(14); add("OR", "random, restricted cubic spline", draw("OR", 14, .2, sin(x / 2), .3), list(dose = x), list(lin("dose", "rcs3")))
add("OR", "tau2 = 0", list(a = c(10, 20, 15, 8, 12, 18), b = c(90, 180, 135, 72, 108, 160), c = c(15, 29, 23, 17, 24, 38), d = c(85, 171, 127, 63, 96, 140)),
    list(dose = c(1, 2, 3, 4, 5, 6.5), group = c("a", "b", "b", "a", "b", "a")), list(lin("dose"), fac("group")))
add("OR", "k = p + 1", list(a = c(12, 5, 21), b = c(88, 95, 60), c = c(20, 22, 19), d = c(80, 78, 66)), list(dose = c(1, 2.5, 4)), list(lin("dose")))

x <- dose(16); g <- letters3(16, c("a", "b")); add("IRR", "random, interaction", draw("IRR", 16, .06, ifelse(g == "a", -.7 + .05 * x, .5 - .1 * x), .6),
    list(dose = x, group = g), list(lin("dose"), fac("group")), inter("dose", "group"))
# The mean year of all 13 studies is not that of the 10 used
y <- c(1990, 1994, 1996, 1999, 2001, 2002, 2004, 2007, 2009, 2012); o <- draw("IRR", 10, .08, -.5 + .004 * (y - 2002)^2, .6); at <- c(1, 5, 13)
add("IRR", "random, quadratic year, no information, missing", list(x1 = insert(o$x1, at, c(0, 9, 0)), t1 = insert(o$t1, at, c(52, 130, 61)), x2 = insert(o$x2, at, c(0, 11, 0)), t2 = insert(o$t2, at, c(49, 128, 66))),
    list(year = insert(y, at, c(1950, NA, NA))), list(lin("year", "poly2")))
g <- letters3(14); x <- dose(14); add("IRR", "random, continuous and categorical, rare", draw("IRR", 14, .015, -.3 + .05 * x + c(a = 0, b = .5, c = -.4)[g], .5), list(dose = x, group = g), list(lin("dose"), fac("group")))
add("IRR", "large tau2", list(x1 = c(30, 2, 12, 45, 1, 20, 8, 15), t1 = c(50, 62, 50, 50, 50, 50, 80, 40), x2 = c(5, 25, 14, 6, 20, 3, 30, 9), t2 = c(50, 60, 50, 50, 50, 50, 80, 44)),
    list(dose = c(3, 1, 4, 2, 6, 5, 7, 8)), list(lin("dose")))
add("IRR", "k = p + 2", list(x1 = c(12, 5, 9, 16, 3), t1 = c(10, 12.5, 8, 14, 6), x2 = c(20, 22, 7, 11, 8), t2 = c(9.5, 11, 8.4, 13, 7)), list(dose = c(1, 2, 3, 4, 5), size = c(.31, .27, .12, .44, .2)), list(lin("dose"), lin("size")))

x <- dose(20); g <- letters3(20); add("PLO", "random, continuous and categorical", draw("PLO", 20, .15, .1 * x + c(a = 0, b = -.6, c = .4)[g], .4), list(dose = x, group = g), list(lin("dose"), fac("group")))
x <- dose(15); add("PLO", "random, restricted cubic spline", draw("PLO", 15, .1, cos(x / 2), .5), list(dose = x), list(lin("dose", "rcs3")))
g <- letters3(12); s <- letters3(12, c("east", "north", "West")); o <- draw("PLO", 12, .3, c(a = 0, b = .7, c = -.3)[g], .5); g[c(3, 8)] <- NA; s[c(5, 8)] <- NA
add("PLO", "two categorical, missing", o, list(group = g, region = s), list(fac("group"), fac("region")))
add("PLO", "tau2 = 0", list(x = c(9, 21, 19, 13, 20), n = c(100, 200, 150, 80, 100)), list(dose = c(1, 2, 3, 4.5, 6)), list(lin("dose")))
add("PLO", "large tau2, zeros and all", list(x = c(0, 45, 10, 62, 2, 30, 0, 38), n = c(80, 50, 90, 62, 100, 60, 45, 40)), list(dose = c(1, 2, 3, 4, 5, 6, 7, 8)), list(lin("dose")))

x <- dose(14); add("IR", "random, quadratic", draw("IR", 14, .04, .3 * x - .03 * x^2, .5), list(dose = x), list(lin("dose", "poly2")))
g <- letters3(15, c("a", "b")); s <- letters3(15, c("new", "old")); add("IR", "random, interaction of two groups", draw("IR", 15, .05, ifelse(g == "a", 0, .6) + ifelse(s == "old", .3, 0) - ifelse(g == "b" & s == "old", .8, 0), .35),
    list(group = g, method = s), list(fac("group"), fac("method")), inter("group", "method"))
x <- dose(10); x[7] <- NA; add("IR", "random, continuous, zeros, missing", draw("IR", 10, .01, .1 * replace(x, 7, 5), .6), list(dose = x), list(lin("dose")))
add("IR", "tau2 = 0", list(x = c(9, 21, 19, 13, 20, 11), t = c(100, 200, 150, 80, 100, 95)), list(dose = c(1, 2, 3, 4.5, 6, 2), group = c("a", "b", "a", "b", "a", "b")), list(lin("dose"), fac("group")))
add("IR", "k = p + 1", list(x = c(12, 30, 52, 41), t = c(100, 110, 95, 102)), list(group = c("a", "b", "a", "b"), dose = c(1, 2, 3, 5)), list(fac("group"), lin("dose")))

# Nearly separated: one event decides that there is an estimate
add("OR", "nearly separated, category", list(a = c(4, 7, 2, 0, 1, 0, 6), b = c(56, 73, 48, 50, 69, 40, 84), c = c(6, 5, 5, 4, 6, 3, 9), d = c(54, 75, 45, 46, 64, 37, 81)), list(group = c("a", "a", "a", "b", "b", "b", "a")), list(fac("group")))
add("PLO", "nearly separated, continuous", list(x = c(0, 0, 0, 1, 12, 25, 30), n = c(20, 25, 18, 22, 24, 25, 30)), list(dose = c(1, 2, 3, 4, 5, 6, 7)), list(lin("dose")))
add("IR", "nearly separated, two moderators", list(x = c(5, 29, 4, 0, 0, 1, 7, 0), t = c(90, 120, 60, 75, 100, 110, 85, 64)), list(group = c("a", "a", "a", "b", "b", "b", "a", "b"), dose = c(2, 5, 3, 4, 1, 6, 7, 3)), list(fac("group"), lin("dose")))

# A study without a value for one moderator, whose value of the other would change the matrix: the reference level, and the knots or the centre
add("PLO", "missing values that would change the levels and knots", list(x = c(9, 14, 22, 7, 31, 18, 12, 26, 5, 16, 11, 20, 8, 24), n = c(60, 75, 90, 52, 88, 64, 71, 80, 45, 58, 83, 77, 49, 95)),
    list(dose = c(1.2, 2.5, NA, 3.1, 4.4, 60, 5.2, 6.3, 6.9, 7.7, 8.4, 9.6, 2, 5.8), group = c("low", "mid", "all", "low", "mid", NA, "low", "mid", "low", "mid", "low", "low", "mid", "low")),
    list(lin("dose", "rcs3"), fac("group")))
add("IRR", "missing values that would change the levels and centre", list(x1 = c(12, 7, 31, 4, 15, 9, 22, 1, 13, 18, 17), t1 = c(110, 95, 160, 70, 120, 88, 175, 64, 105, 130, 142), x2 = c(20, 9, 14, 11, 16, 21, 25, 5, 24, 12, 13), t2 = c(108, 99, 150, 75, 125, 90, 180, 60, 100, 128, 140)),
    list(year = c(1991, 1950, 1994, 1997, 1999, NA, 2002, 2004, 2007, 2010, 2013), region = c("Europe", NA, "Asia", "Europe", "Asia", "Africa", "Europe", "Europe", "Asia", "Europe", "Asia")),
    list(lin("year", "poly2"), fac("region")))
# Every study at an end of its range, but the exposure times explain which end in all but the last study, so there is a maximum
add("IRR", "all studies at an end, with a maximum", list(x1 = c(5, 0, 4, 0, 6, 0, 3, 0, 0), t1 = c(180, 9, 150, 12, 210, 10, 160, 8, 225), x2 = c(0, 4, 0, 6, 0, 3, 0, 5, 3), t2 = c(12, 140, 10, 170, 9, 155, 11, 130, 9)), list(dose = c(1, 2, 3, 4, 5, 6, 7, 8, 9)), list(lin("dose")))

# No maximum
add("PLO", "all studies at an end", list(x = c(0, 12, 0, 20, 15, 0, 18, 9), n = c(14, 12, 25, 20, 15, 16, 18, 9)), list(dose = c(1, 2, 3, 4, 5, 6, 7, 8)), list(lin("dose")), unbounded = TRUE)
add("OR", "all studies at an end", list(a = c(4, 0, 6, 0, 5, 3, 0), b = c(46, 52, 41, 60, 45, 38, 55), c = c(0, 5, 0, 3, 0, 0, 6), d = c(51, 45, 48, 56, 49, 42, 50)), list(dose = c(2, 3.5, 1, 6, 5, 7, 4)), list(lin("dose")), unbounded = TRUE)

# Separated
sep <- function(...) add(..., separated = TRUE)
sep("OR", "no events in one group of a category", list(a = c(4, 7, 2, 0, 0, 0, 6), b = c(56, 73, 48, 50, 69, 40, 84), c = c(6, 5, 5, 4, 6, 3, 9), d = c(54, 75, 45, 46, 64, 37, 81)),
    list(group = c("a", "a", "a", "b", "b", "b", "c"), dose = c(1, 3, 2, 5, 4, 2, 3)), list(fac("group"), lin("dose")))
sep("OR", "everyone has the event in one group", list(a = c(20, 30, 25, 12, 14, 18), b = c(0, 0, 0, 9, 11, 7), c = c(15, 24, 19, 10, 16, 13), d = c(6, 5, 7, 10, 9, 8)),
    list(group = c("b", "b", "b", "a", "a", "a")), list(fac("group")))
sep("IRR", "continuous, events in one group only", list(x1 = c(0, 0, 0, 3, 5, 4, 2), t1 = c(12, 15, 10, 14, 16, 11, 9), x2 = c(4, 6, 3, 0, 0, 0, 0), t2 = c(12, 14, 11, 15, 15, 12, 8)), list(dose = c(1, 2, 3, 4, 5, 6, 7)), list(lin("dose")))
sep("PLO", "no events in the reference category", list(x = c(0, 0, 0, 5, 9, 3, 8, 6), n = c(40, 35, 60, 50, 44, 39, 52, 47)), list(group = c("a", "a", "a", "b", "b", "b", "c", "c")), list(fac("group")))
sep("PLO", "continuous, overlap in one value", list(x = c(0, 0, 7, 11, 30, 25), n = c(20, 25, 18, 22, 30, 25)), list(dose = c(1, 2, 3, 3, 4, 5)), list(lin("dose")))
sep("IR", "no events in one cell of two groups", list(x = c(5, 9, 4, 6, 7, 3, 0, 0), t = c(90, 120, 60, 75, 100, 110, 85, 64)), list(group = c("a", "a", "a", "a", "b", "b", "b", "b"), method = c("new", "new", "old", "old", "new", "new", "old", "old")),
    list(fac("group"), fac("method")), inter("group", "method"))
sep("IR", "two moderators together", list(x = c(0, 0, 0, 8, 5, 6, 0), t = c(90, 120, 60, 75, 100, 110, 85)), list(dose = c(1, 4, 2, 6, 3, 5, 1), size = c(3, 1, 2, 4, 7, 5, 5)), list(lin("dose"), lin("size")))

# ---- Studies used, and the design matrix ----
leaveOut <- function(type, d) if (type %in% c("PLO", "IR")) integer(0) else which(!rmaGLMM(type, d, method = "EE", skiphet = TRUE)$not.na)      # metafor says which
design <- function(s) {
  gone <- leaveOut(s$type, s$data); n <- length(s$data[[1]]); none <- Reduce(`|`, lapply(s$mods[sapply(s$moderators, `[[`, "key")], is.na))
  s$leftOut <- gone; s$missing <- setdiff(which(none), gone); keep <- setdiff(seq_len(n), c(gone, s$missing))
  s$used <- lapply(s$data, `[`, keep); X <- cbind(intercept = rep(1, length(keep))); cols <- list(); s$knots <- s$centres <- s$refLevels <- list()
  put <- function(term, M) { cols[[term]] <<- ncol(X) + seq_len(ncol(M)); X <<- cbind(X, M) }
  for (m in s$moderators) {
    key <- m$key; v <- s$mods[[key]][keep]
    if (m$type == "categorical") {
      levels <- sort(unique(v), method = "radix"); s$refLevels[[key]] <- levels[1]
      M <- sapply(levels[-1], function(l) as.numeric(v == l)); colnames(M) <- paste0(key, ":", levels[-1])
    } else if (m$transform == "poly2") {
      if (abs(mean(v)) > 50 * sd(v)) { s$centres[[key]] <- round(mean(v), ceiling(2 - log10(sd(v)))); v <- v - s$centres[[key]] }
      M <- cbind(v, v^2); colnames(M) <- paste0(key, c("", "\u00b2"))
    } else if (m$transform == "rcs3") {               # as MR-RCS3 in generate.R (Harrell)
      q <- unname(quantile(v, c(.1, .5, .9), type = 7)); s$knots[[key]] <- q; pos3 <- function(t) ifelse(v > t, (v - t)^3, 0)
      M <- cbind(v, pos3(q[1]) - (q[3] - q[1]) / (q[3] - q[2]) * pos3(q[2]) + (q[2] - q[1]) / (q[3] - q[2]) * pos3(q[3])); colnames(M) <- paste0(key, c("", "_rcs1"))
    } else { M <- cbind(v); colnames(M) <- key }
    put(key, M)
  }
  for (i in s$interactions) {
    pairs <- expand.grid(b = cols[[i$termB]], a = cols[[i$termA]]); M <- X[, pairs$a, drop = FALSE] * X[, pairs$b, drop = FALSE]
    colnames(M) <- paste0(colnames(X)[pairs$a], "\u00d7", colnames(X)[pairs$b]); put(i$name, M)
  }
  s$X <- X; s$cols <- cols; s$k <- nrow(X); s$p <- ncol(X); stopifnot(s$k > s$p, qr(X)$rank == s$p)
  s$end <- with(s$used, switch(s$type, OR = ends(a, pmax(0, a + c - (c + d)), pmin(a + b, a + c)), IRR = ends(x1, 0, x1 + x2), PLO = ends(x, 0, n), IR = ends(x, 0, Inf)))
  s
}
ends <- function(x, low, high) ifelse(x == low, -1, ifelse(x == high, 1, 0))
# Directions in which the likelihood does not fall: for each column the largest and smallest d[j], with -1 <= d <= 1, that meets the conditions in `about$separated`.
# simplex() wants variables >= 0: d = u - 1 (`way` 1) or d = u - v (`way` 2)
infinite <- function(X, end, way) {
  size <- apply(abs(X), 2, max); A <- sweep(X, 2, size, "/"); p <- ncol(X); inside <- A[end == 0, , drop = FALSE]; at <- (end * A)[end != 0, , drop = FALSE]       # at %*% d >= 0
  if (nrow(at) == 0) return(list(terms = integer(0)))                             # inside alone: d = 0, because the rank is p
  if (nrow(inside)) { Q <- qr(t(inside)); inside <- inside[Q$pivot[seq_len(Q$rank)], , drop = FALSE] }        # simplex() fails if conditions depend on each other
  if (nrow(inside) == p) return(list(terms = integer(0)))
  best <- NULL; terms <- c()
  for (j in seq_len(p)) for (side in c(-1, 1)) {
    aim <- side * (seq_len(p) == j)
    if (way == 1) {                                   # A u >= A 1 with the sign turned where A 1 < 0, u <= 2
      rhs <- rowSums(at); up <- rhs > 0; eq <- rowSums(inside); s <- ifelse(eq < 0, -1, 1)
      r <- boot::simplex(aim, rbind(diag(p), -at[!up, , drop = FALSE]), c(rep(2, p), -rhs[!up]), if (any(up)) at[up, , drop = FALSE], if (any(up)) rhs[up],
                         if (length(eq)) s * inside, if (length(eq)) s * eq, maxi = TRUE, n.iter = 1000)
      d <- r$soln[1:p] - 1
    } else {
      both <- function(M) cbind(M, -M)
      r <- boot::simplex(c(aim, -aim), rbind(diag(2 * p), both(-at)), c(rep(1, 2 * p), rep(0, nrow(at))), NULL, NULL, if (nrow(inside)) both(inside), if (nrow(inside)) rep(0, nrow(inside)), maxi = TRUE, n.iter = 1000)
      d <- r$soln[1:p] - r$soln[p + 1:p]
    }
    if (r$solved != 1) stop("simplex() found no solution")
    if (sum(aim * d) > 1e-7) {
      stopifnot(all(at %*% d > -1e-9), all(abs(inside %*% d) < 1e-9))             # proves that this coefficient has no finite estimate
      terms <- union(terms, j); if (is.null(best) || sum(abs(d) > 1e-9) < sum(abs(best) > 1e-9)) best <- d
    }
  }
  list(terms = sort(terms), direction = if (length(terms)) unname(best / size))
}
# Every study at an end, not separated: `way` 1 does not work, because simplex() fails if d = 0 is the only solution. Instead a proof: weights q > 0 with sum(q * end * x_i) = 0.
# For any d that meets the conditions, sum(q * end * x_i'd) = 0 is then a sum of terms >= 0, so each is 0, and d = 0. The best c of farthest() gives such weights
balanced <- function(X, end) {
  X <- sweep(X, 2, apply(abs(X), 2, max), "/"); e <- end * drop(X %*% farthest(X, end)$c); q <- dnorm(e) / pnorm(e)
  all(q > 0) && max(abs(colSums(q * end * X))) < 1e-9 * sum(q)
}
sets <- lapply(sets, design)
for (i in seq_along(sets)) {
  s <- sets[[i]]; two <- infinite(s$X, s$end, 2)
  one <- if (all(s$end != 0) && !s$separated) { stopifnot(balanced(s$X, s$end)); list(terms = integer(0)) } else infinite(s$X, s$end, 1)
  if (!setequal(one$terms, two$terms)) stop(s$name, ": the two linear programs differ")
  if ((length(one$terms) > 0) != s$separated) stop(s$type, " ", s$name, if (s$separated) ": not separated" else ": separated")
  sets[[i]]$infinite <- if (length(setdiff(one$terms, 1))) setdiff(one$terms, 1) else one$terms; sets[[i]]$direction <- one$direction
}

# ---- Fit: longest first ----
cl <- makePSOCKcluster(min(8, detectCores()))
invisible(clusterEvalQ(cl, suppressWarnings(suppressPackageStartupMessages(library(metafor)))))
clusterExport(cl, c("quiet", "glmCtl", "glmerCtl", "rmaGLMM", "LIMIT", "STARTS", "studyLL", "integral", "total", "climb", "maximise", "escalcFor", "peakOf", "farthest", "GRID", "noMaximum", "direct", "numericSE", "jobs"))
run <- function(todo) {                               # todo: job, set, name of the result, and what the job needs
  cost <- sapply(todo, function(j) { s <- sets[[j$set]]; if (s$type != "OR") return(if (j$job == "again") 1 else 0); sum(log(5 + s$used$a + s$used$c)) * switch(j$job, metafor = 1000, again = 20, direct = 15, ml = 10, 1) })
  o <- order(-cost)
  out <- parLapplyLB(cl, lapply(todo[o], function(j) list(j = j, s = sets[[j$set]][c("type", "used", "X", "knots", "end")])), function(q) {
    t <- system.time(r <- try(jobs[[q$j$job]](q$s, q$j), silent = TRUE))[[3]]
    list(r = if (inherits(r, "try-error")) list(error = as.character(r)) else r, seconds = t)
  }, chunk.size = 1)
  for (i in seq_along(o)) { j <- todo[[o[i]]]; r <- out[[i]]$r
    if (j$job != "metafor" && is.list(r) && !is.null(r$error)) stop(sets[[j$set]]$type, " ", sets[[j$set]]$name, ", ", j$name, ": ", r$error)
    sets[[j$set]]$fit[[j$name]] <<- r; sets[[j$set]]$seconds[[j$name]] <<- out[[i]]$seconds }
}
is <- function(what) which(sapply(sets, `[[`, what)); ids <- setdiff(seq_along(sets), c(is("separated"), is("unbounded")))
stopifnot(sapply(sets[is("unbounded")], function(s) all(s$end != 0)))
without <- function(s) c(list(all = seq_len(s$p), none = 1L), lapply(s$cols, function(c) setdiff(seq_len(s$p), c)))       # the models: names all, none, and the moderator left out
tryCatch({
  run(unlist(lapply(ids, function(i) { s <- sets[[i]]; models <- without(s); if (length(s$cols) == 1) models <- models[1:2]
    c(list(list(job = "metafor", set = i, name = "metafor")), if (length(s$knots)) list(list(job = "ns", set = i, name = "ns")),
      unlist(lapply(names(models), function(m) lapply(c("ml", "again"), function(j) list(job = j, set = i, name = paste(j, m), cols = models[[m]]))), FALSE)) }), FALSE))
  run(lapply(setdiff(seq_along(sets), ids), function(i) list(job = "metafor", set = i, name = "metafor")))
  run(lapply(is("unbounded"), function(i) list(job = "noMax", set = i, name = "noMax")))
  run(unlist(lapply(ids, function(i) { v <- sets[[i]]$fit[["ml all"]]; r <- sets[[i]]$fit$metafor
    c(lapply(c("direct", "numSE"), function(j) list(job = j, set = i, name = j, v = v)),
      if (is.null(r$error)) list(list(job = "llOf", set = i, name = "llMetafor", v = list(beta = drop(r$beta), tau2 = r$tau2)))) }), FALSE))
}, finally = stopCluster(cl))

# ---- Tests, intervals and derived values ----
wald <- function(b, V, cols, df2) { q <- sum(b[cols] * solve(scaled(V[cols, cols, drop = FALSE]), b[cols] / sqrt(diag(V)[cols])) / sqrt(diag(V)[cols])); m <- length(cols)
  if (is.na(df2)) c(q, pchisq(q, m, lower.tail = FALSE)) else c(q / m, pf(q / m, m, df2, lower.tail = FALSE)) }
scaled <- function(V) { s <- sqrt(diag(V)); V / outer(s, s) }                      # solve() refuses columns with very different units
derived <- function(s, b, V, tau2) {
  se <- sqrt(diag(V)); L <- contrasts(s); o <- list(beta = unname(b), se = unname(se), vcov = unname(V), tau2 = num(tau2), I2 = num(100 * tau2 / (tau2 + s$vt)))
  for (test in c("z", "t")) {
    df <- if (test == "t") s$k - s$p else NA; crit <- if (is.na(df)) qnorm(.975) else qt(.975, df); two <- function(q) if (is.na(df)) 2 * pnorm(-abs(q)) else 2 * pt(-abs(q), df)
    est <- drop(L %*% b); e <- sqrt(rowSums((L %*% V) * L)); all <- wald(b, V, 2:s$p, df)
    o[[test]] <- list(stat = unname(b / se), p = unname(two(b / se)), lo = unname(b - crit * se), hi = unname(b + crit * se), QM = all[1], QMp = all[2],
      mods = unname(Map(function(n, c) { w <- wald(b, V, c, df); list(name = n, QM = w[1], QMp = w[2]) }, names(s$cols), s$cols)),
      contrasts = lapply(1:2, function(i) list(est = est[i], se = e[i], stat = est[i] / e[i], p = two(est[i] / e[i]), lo = est[i] - crit * e[i], hi = est[i] + crit * e[i])))
  }
  o
}
# The first study's fitted value, and the difference of the first two coefficients (with one: twice that coefficient)
contrasts <- function(s) unname(rbind(s$X[1, ], if (s$p > 2) c(0, 1, -1, rep(0, s$p - 3)) else c(0, 2)))
rel <- function(x, y) abs(x - y) / abs(y)
tauDiff <- function(x, y, lim) abs(x - y) / max(lim$tau2 * y, lim$tau2abs)
table <- NULL; checks <- NULL
collect <- function(s) {
  f <- s$fit; v <- f[["ml all"]]; u <- f[["again all"]]; k <- s$k; p <- s$p
  yv <- escalcFor(s$type, s$used); s$vt <- quiet(rma(yv$yi, yv$vi, mods = scale(s$X[, -1, drop = FALSE]), method = "FE"))$vt
  lrt <- function(j) sapply(names(s$cols), function(n) max(0, 2 * (f[[paste(j, "all")]]$ll - f[[paste(j, if (length(s$cols) == 1) "none" else n)]]$ll)))
  ml <- c(derived(s, v$beta, v$vcov, v$tau2), list(ll = v$ll)); two <- derived(s, u$beta, u$vcov, u$tau2); zero <- f[["ml none"]]$tau2; df <- lengths(s$cols)
  QMs <- function(o) c(o$z$QM, sapply(o$z$mods, `[[`, "QM"))
  # The other starts, in units of the tolerances
  other <- c(beta = max(abs(two$beta - ml$beta) / ml$se) / TOL$beta, se = max(rel(two$se, ml$se)) / TOL$se, tau2 = tauDiff(u$tau2, v$tau2, TOL), tau2_0 = tauDiff(f[["again none"]]$tau2, zero, TOL), I2 = abs(two$I2 - ml$I2) / TOL$I2,
             QE = rel(u$QE, v$QE) / TOL$QE, QM = max(rel(QMs(two), QMs(ml))) / TOL$QM, LRT = max(abs(lrt("again") - lrt("ml"))) / TOL$LRT, ll = abs(u$ll - v$ll) / TOL$ll)
  ns <- if (!is.null(f$ns)) c(abs(f$ns$ll - v$ll) / TOL$ll, tauDiff(f$ns$tau2, v$tau2, TOL), rel(f$ns$QE, v$QE) / TOL$QE)
  check <- c(starts = max(other), integrate = max(abs(f$direct[["ll"]] - v$ll) / TOL$ll, rel(f$direct[["QE"]], v$QE) / TOL$QE), hessian = max(rel(f$numSE, ml$se)) / TOL$se, ns = if (is.null(ns)) NA else max(ns))
  why <- NA
  if (is.null(f$metafor$error)) {
    r <- f$metafor; mf <- c(derived(s, drop(r$beta), r$vb, r$tau2), list(ll = f$llMetafor, QE = num(r$QE.LRT)))
    stopifnot(rel(r$vt, s$vt) < 1e-8, max(abs(mf$z$p - r$pval), abs(mf$z$lo - r$ci.lb) / mf$se, abs(mf$z$hi - r$ci.ub) / mf$se) < 1e-10, rel(mf$z$QM, r$QM) < 1e-8, abs(mf$z$QMp - r$QMp) < 1e-8, is.na(r$QE.df) || r$QE.df == k - p)      # derived() is right
    diff <- c(beta = max(abs(mf$beta - ml$beta) / ml$se) / LIMITS$beta, SE = max(rel(mf$se, ml$se)) / LIMITS$se, tau2 = tauDiff(mf$tau2, ml$tau2, LIMITS))
    bad <- is.na(diff) | diff > 1
    if (any(bad)) why <- sprintf("metafor differs from the maximum in %s; its log-likelihood is %s", paste(names(diff)[bad], collapse = ", "), if (ml$ll - mf$ll < 1e-6) "the same" else paste(format(ml$ll - mf$ll, digits = 2), "lower"))
    if (mf$ll > ml$ll + 1e-7) stop(s$name, ": metafor found a higher likelihood")
    checks <<- rbind(checks, data.frame(set = paste(s$type, s$name), beta = diff[[1]], se = diff[[2]], tau2 = diff[[3]], QE.rel = rel(mf$QE, v$QE), QM.rel = max(rel(QMs(mf), QMs(ml))), I2.abs = abs(mf$I2 - ml$I2)))
  } else { mf <- f$metafor; why <- paste("metafor stopped:", mf$error) }
  table <<- rbind(table, data.frame(set = paste(s$type, s$name), k = k, p = p, tau2 = signif(v$tau2, 5), use = if (is.na(why)) "metafor" else "ml", metafor = if (is.na(why)) "ok" else if (is.null(mf$error)) "differs" else "stopped",
    starts = signif(check[["starts"]], 2), worst = names(other)[which.max(other)], integrate = signif(check[["integrate"]], 2), hessian = signif(check[["hessian"]], 2), ns = signif(check[["ns"]], 2),
    s.metafor = round(s$seconds$metafor, 1), s.ml = round(sum(unlist(s$seconds[grep("^ml", names(s$seconds))])), 1), maxima = paste(v$maxima, collapse = " ")))
  c(describe(s), list(use = if (is.na(why)) "metafor" else "ml", why = why, metafor = mf, ml = ml, QEuse = if (is.null(mf$error) && !is.na(mf$QE) && rel(mf$QE, v$QE) < 1e-6) "metafor" else "ml", QE = v$QE, QEdf = k - p, QEp = pchisq(v$QE, k - p, lower.tail = FALSE),
    tau2_0 = zero, R2 = if (zero > 0) max(0, (zero - v$tau2) / zero) else NA, AIC = -2 * v$ll + 2 * (p + 1), BIC = -2 * v$ll + (p + 1) * log(k),
    terms = unname(Map(function(n, c, l) list(name = n, cols = I(c - 1), df = length(c), lrt = l, lrtP = pchisq(l, length(c), lower.tail = FALSE)), names(s$cols), s$cols, lrt("ml"))), contrasts = contrasts(s)),
    if (all(s$end != 0)) list(end = s$end, limit = farthest(s$X, s$end)$limit, c = unname(farthest(s$X, s$end)$c)))
}
describe <- function(s) c(s[c("type", "name", "data", "mods", "moderators", "interactions")], list(kGiven = length(s$data[[1]]), kLeftOut = length(s$leftOut), kMissing = length(s$missing), leftOut = I(s$leftOut), missing = I(s$missing),
  k = s$k, p = s$p, colNames = I(colnames(s$X)), X = unname(s$X)), Filter(length, s[c("refLevels", "knots", "centres")]))
rows <- lapply(sets[ids], collect)
options(width = 250); print(table, row.names = FALSE, right = FALSE)
cat("\nmetafor against ml, in units of `limits` (beta, se, tau2); the rest relative or absolute\n"); print(format(checks, digits = 2), row.names = FALSE)
if (max(table$starts, table$integrate, table$hessian, table$ns, na.rm = TRUE) > .1) stop("ml is not exact to a tenth of the tolerances")

ended <- function(s) { m <- s$fit$metafor; if (is.null(m$error)) list(beta = unname(drop(m$beta)), se = m$se, tau2 = m$tau2) else m }
separated <- lapply(sets[is("separated")], function(s) c(describe(s), list(end = s$end, infinite = I(colnames(s$X)[s$infinite]), direction = s$direction, metafor = ended(s))))
unbounded <- lapply(sets[is("unbounded")], function(s) { u <- s$fit$noMax; top <- which.max(u$ll)
  cat("\n", s$type, " ", s$name, ": limit ", format(u$limit, digits = 10), " at c = ", paste(signif(unname(u$c), 5), collapse = ", "), "; highest log-likelihood for tau = ", paste(GRID, collapse = ", "), ": ", paste(format(u$ll, digits = 8), collapse = ", "),
      "\n  at beta = 4000 c, tau = 4000: ", format(u$away, digits = 10), "; differences: ", paste(names(u$checks), signif(u$checks, 2), collapse = ", "), "\n", sep = "")
  if (max(u$ll) >= u$limit || any(u$checks > TOL$ll / 10)) stop(s$name, ": the limit is not right")
  c(describe(s), list(end = s$end, limit = u$limit, c = unname(u$c), highest = list(tau = GRID[top], ll = u$ll[top]), grid = list(tau = GRID, ll = u$ll), metafor = ended(s))) })
cat("\n"); for (s in separated) cat(s$type, " ", s$name, ": ", paste(s$infinite, collapse = ", "), " infinite; metafor: ", if (is.null(s$metafor$error)) paste(signif(s$metafor$beta, 3), collapse = ", ") else s$metafor$error, "\n", sep = "")
version <- function(p) as.character(packageVersion(p))
write_json(list(meta = list(metafor = version("metafor"), lme4 = version("lme4"), BiasedUrn = version("BiasedUrn"), metadat = version("metadat"), boot = version("boot"), R = paste(R.version$major, R.version$minor, sep = ".")),
                about = about, limits = LIMITS, tolerances = TOL, timeLimit = LIMIT, rows = rows, separated = separated, unbounded = unbounded),
           file.path("js", "tests", "crosscheck_glmm_reg.json"), digits = I(14), na = "null", auto_unbox = TRUE)
cat(length(rows), "regressions,", sum(table$use == "ml"), "compared with the maximum only;", length(separated), "separated datasets and", length(unbounded), "without a maximum;", round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
