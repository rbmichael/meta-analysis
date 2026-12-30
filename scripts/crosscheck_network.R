# =============================================================================
# crosscheck_network.R — independent results for network meta-analysis from arm data: netmeta and metafor's rma.mv() and rma.uni(),
# on published data, special networks and random ones
#
#   Rscript scripts/crosscheck_network.R      writes js/tests/crosscheck_network.json (needs netmeta 3.9-0, metafor, metadat, igraph and jsonlite)
#                                             starts up to 10 R processes; about 2 min
#
# Arm values      escalc() for one arm (PLO, PLN, PR, IRLN, MN), so netmeta's own rules for zero cells play no part: it gets TE and seTE.
# Estimates, SEs  rma.mv() at the tau2 of each estimator; netmeta at the same tau2 must agree, otherwise this script stops.
# tau2            rma.uni() on transformed data for all four estimators; netmeta for DL, rma.mv() for REML and ML, and an own maximisation of the
#                 likelihood of the untransformed data must agree. Where they do not, `tau2From` says where the value comes from.
# Tests           decomp.design(), netsplit() and netrank() of netmeta.
#
# RULE: every number comes from one of these packages. The only exception is the covariance matrix of SMDs (smd_study).
# What the fields of the JSON file mean, and the known differences from netmeta, is in its `about`.
# =============================================================================
started <- Sys.time()
suppressWarnings(suppressPackageStartupMessages({ library(netmeta); library(metafor); library(metadat); library(jsonlite); library(parallel) }))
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
off <- function(a, b, scale) max(0, abs(a - b) / scale, na.rm = TRUE)
stop_if <- function(bad, ...) if (isTRUE(bad)) stop(..., call. = FALSE)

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
  list(rows = d, arms = arms, blocks = blocks, treatments = trts, sets = lapply(split(match(d$treatment, trts), study), identity))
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

# ---- One network and measure ----
analyse <- function(net, type) {
  name <- paste(net$name, type)
  p <- prepare(net$rows, type); t <- length(p$treatments); out <- list(network = net$name, measure = type, treatments = base::I(p$treatments))
  if (!is.null(p$arms)) {
    out$arms <- list(yi = vec(p$arms$yi), vi = vec(p$arms$vi)); out$zero <- base::I(as.character(p$arms$zero)); out$leftOut <- p$arms$leftOut
  } else out$smd <- unname(Map(function(s, b) list(study = s, yi = vec(b$yi), V = lapply(seq_along(b$yi), function(i) vec(b$V[i, ]))), names(p$blocks), p$blocks))
  dat <- comparisons(p)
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
  nma <- function(t2, ...) quiet(netmeta(TE, seTE, t1, t2, study, data = dat, sm = type, reference.group = "", tau.preset = sqrt(t2), warn = FALSE, ...))
  net_at <- function(t2) { key <- format(t2, digits = 17); if (is.null(nets[[key]])) nets[[key]] <<- nma(t2); nets[[key]] }
  ij <- t(combn(t, 2)); lookup <- function(M) M[cbind(code(ij[, 1]), code(ij[, 2]))]
  if (df > 0) {
    dl <- quiet(netmeta(TE, seTE, t1, t2, study, data = dat, sm = type, reference.group = "", method.tau = "DL", warn = FALSE))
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
  split_of <- function(m) {                                                # comparison t01:t02 or t02:t01, in the order of `pairs`
    s <- quiet(netsplit(m, tol.direct = 0, baseline.reference = FALSE, reference.group = "")); at <- strsplit(s$comparison, ":", fixed = TRUE)
    a <- vapply(at, `[`, "", 1); b <- vapply(at, `[`, "", 2); row <- match(paste(code(ij[, 1]), code(ij[, 2])), ifelse(a < b, paste(a, b), paste(b, a))); g <- ifelse(a < b, 1, -1)[row]
    lapply(list(dir = g * s$direct.random$TE[row], seDir = s$direct.random$seTE[row], ind = g * s$indirect.random$TE[row], seInd = s$indirect.random$seTE[row],
                diff = g * s$compare.random$TE[row], seDiff = s$compare.random$seTE[row], z = g * s$compare.random$statistic[row], p = s$compare.random$p[row]), function(x) clean(x)[direct])
  }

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
      worst["est"] <<- max(worst["est"], off(nt$lower.random[-1, 1], o$ci$t[[1]], s1), off(nt$pval.random[-1, 1], o$ci$pT, 1)); splits$t <<- split_of(nt)
    }
    if (m %in% c("REML", "DL")) splits[[m]] <<- split_of(n)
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
  out$checks <- worst
  out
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
jobs <- unlist(lapply(networks, function(n) lapply(n$measures, function(m) list(net = n, type = m))), recursive = FALSE)
first <- order(-vapply(jobs, function(j) nrow(j$net$rows), 1L))            # the slowest first
cl <- makePSOCKcluster(min(10, max(1, detectCores() - 1), length(jobs)))
file <- normalizePath(sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE)[1]))
results <- vector("list", length(jobs))
results[first] <- tryCatch({
  clusterExport(cl, "file"); invisible(clusterEvalQ(cl, { source(file, encoding = "UTF-8"); memoise_settings() }))
  clusterApplyLB(cl, jobs[first], function(j) tryCatch(analyse(j$net, j$type), error = function(e) paste0("ERROR ", j$net$name, " ", j$type, ": ", conditionMessage(e))))
}, finally = stopCluster(cl))
bad <- vapply(results, is.character, TRUE)
if (any(bad)) { cat(unlist(results[bad]), sep = "\n"); quit(status = 1) }
stop_if(any(vapply(results, function(r) startsWith(r$network, "two maxima") && is.null(r$fits$REML$maxima), TRUE)), "a network without two maxima")
printed <- check_printed(results)

# The largest differences between the packages
done <- Filter(function(r) !is.null(r$checks), results); worst <- apply(vapply(done, function(r) r$checks[c("est", "se", "tau2", "Q")], numeric(4)), 1, max)
stop_if(any(worst > c(1e-8, 1e-8, 1e-5, 1e-8)), "netmeta and metafor differ: ", paste(names(worst), signif(worst, 3), collapse = ", "))
about$agreement <- list(note = "The largest differences found by this script. est: estimates and limits of rma.mv() and netmeta at the same tau2, in SEs; se: their SEs, relative; tau2: rma.mv() against rma.uni() for REML and ML, relative to tau2 or to 1/1000 of the typical variance; Q: rma.uni() on the transformed data against decomp.design(), relative to Q total.",
  est = signif(worst[["est"]], 2), se = signif(worst[["se"]], 2), tau2 = signif(worst[["tau2"]], 2), Q = signif(worst[["Q"]], 2))
about$printed <- paste0("The script checks ", printed, " numbers printed by Rücker & Schwarzer (2015, Table 3: Senn) and Balduzzi et al. (2023, sections 5.1 and 5.3: Stowe and Baker), and the printed variances and covariance of Gleser & Olkin's example (study 1, metafor's page analyses:gleser2009).")
results <- lapply(results, function(r) { r$checks <- NULL; r })
networks <- lapply(networks, function(n) { n$rows <- as.list(n$rows); n$measures <- base::I(n$measures); n })
version <- function(p) as.character(packageVersion(p))
out <- file.path("js", "tests", "crosscheck_network.json")
write_json(list(meta = list(netmeta = version("netmeta"), meta = version("meta"), metafor = version("metafor"), metadat = version("metadat"), igraph = version("igraph"), R = paste(R.version$major, R.version$minor, sep = ".")),
                about = about, networks = networks, analyses = results),
           out, digits = base::I(15), na = "null", null = "null", auto_unbox = TRUE, dataframe = "columns")
cat(length(networks), "networks,", length(results), "analyses,", printed, "printed numbers;", round(file.size(out) / 1024), "KB; largest differences", paste(names(worst), signif(worst, 2), collapse = ", "), ";", round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
}
