# =============================================================================
# crosscheck_network_studies.R — independent results for what the studies and designs of a network do: the contribution of each study, Q without each design,
# the network without each study, and the probability of each rank
#
#   Rscript scripts/crosscheck_network_studies.R      writes js/tests/crosscheck_network_studies.json (needs metafor, netmeta 3.9-0, mvtnorm, metadat, clubSandwich and jsonlite)
#                                                     starts up to 10 R processes; about 3 min. Run scripts/crosscheck_network.R first if its networks change
#
# Networks        from js/tests/crosscheck_network.json, with the effects, covariance matrices and tau2 that are there. Two small ones are typed below (`cases`).
# Contributions   the information of one study is multiplied by 1 + e, and rma.mv() fits the network again, with the same tau2: the contribution is -d log Var / de. The matrices of
#                 Riley et al. (2018), equations 11 and 12, must give the same, otherwise this script stops.
# Designs         decomp.design() of netmeta (Q.het.design, Q.inc.detach); rma.mv() and lm() on the data of the other designs must give the same, and rma.mv() gives those that netmeta leaves out.
# Leave-one-out   rma.uni() on transformed data for tau2 (an own maximisation of the likelihood must agree), rma.mv() for the estimates (lm() must agree); netmeta for three studies of each network.
# Ranks           up to 5 treatments: exact, from mvtnorm, the sum over all orders of the treatments. Two larger networks: simulated, by rankogram() of netmeta and by rmvt() of mvtnorm.
#
# RULE: as in crosscheck_network.R, whose functions are used here. What the fields of the JSON file mean is in its `about`.
# =============================================================================
started <- Sys.time()
this_file <- if (!exists("file_studies")) normalizePath(sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE)[1]), "/") else file_studies
local({ s <- started; source(file.path(dirname(this_file), "crosscheck_network.R"), encoding = "UTF-8", local = globalenv()); started <<- s })
suppressWarnings(suppressPackageStartupMessages(library(mvtnorm)))
LIMIT <- 400                                                               # seconds for one part of the work

about <- list(
  networks = "One entry per network and measure. `from`: where its data are. \"analyses\" and \"contrasts\": the entry of crosscheck_network.json with this `network` and `measure` (there `network` or `name`), `cases`: in this file. `treatments`, `pairs` and `order` are those of that entry: `treatments` sorted by character code, everything else refers to them by position, counted from 0; `pairs`: the comparisons a - b in the order of a < b; `order`: the treatments in the order of the table. `studies`: the names of the studies that are used, in the order of the table; the other fields refer to them by position. `tau2`: of each estimator, from that file.",
  contributions = "Per estimator of tau2: one row per study, one value per comparison (the order of `pairs`), as a fraction. The share of the study in the information about the comparison: with M_s = V_s + tau2 B_s the covariance matrix of the effects of study s, the contribution is the derivative of -log Var(a - b) if M_s is divided by 1 + e, at e = 0, with the same tau2. From four fits of rma.mv() per study, e = +-0.002 and +-0.004 (an error of the order of e^4). The same as Riley et al. (2018), equations 11 and 12: the diagonal element of Var(b) I_s Var(b) / Var(b) for the comparison, in the regression in which b is the base (checked; `agreement`). The derivatives do not add up to 1 by construction; they do, but for 1e-9 (checked). Rounded to 11 decimals. NOT the contributions of netmeta's netcontrib() and of CINeMA, which follow the flow of evidence: a KNOWN DIFFERENCE.",
  designs = list(
    what = "One element per design, in the order of `designs` of crosscheck_network.json. `treatments`: positions. `k`: studies. `within`: Q of the studies of this design around their own estimate, df and p; null with df = 0 (Q is 0). `without`: Q between designs of the network without the studies of this design, at tau2 = 0: Q total minus Q within of what is left. Q is 0 and p null with df = 0.",
    same = "TRUE: df is the same without the design, so the design says nothing about inconsistency (and Q is the same too, checked). A design that is the only one is also `same`, and `without` is null.",
    parts = "Without the design, the network falls apart: the treatments of each part. Q and df of `without` are then the sums over the parts (each part is a network of its own here).",
    lost = "Treatments that are only in this design: they are not in the network without it.",
    netmeta = "Q from decomp.design() where it gives one, otherwise from rma.mv(); lm() gives the same for all (checked). Q.inc.detach leaves out every design without which the network loses a treatment or falls apart (checked), also if the df changes, so that there is something to test: a KNOWN DIFFERENCE. netmeta also gives rounding noise instead of 0 for Q with df = 0, and a Q of 0 with df = 0 without the only design."),
  leaveOneOut = list(
    what = "Per estimator of tau2 (REML; DL too for some networks), one element per study, in the order of `studies`: the analysis without this study, with the same estimator. `k`, `df`; `tau2` and `I2` (percent; null with df = 0, where tau2 = 0) as in crosscheck_network.json; `random`: the design-by-treatment test with random effects, as `Q$random` there (tau2 within designs by the method of moments, from the studies that are left; Q 0 and p null with df = 0).",
    tau2From = "\"own\": tau2 comes from an own maximisation of the likelihood of the untransformed data, as in crosscheck_network.json, because rma.uni() stops at a lower maximum or does not converge. `netmetaTau2`: a KNOWN DIFFERENCE, only looked for in the studies that are checked with netmeta: it stops at a lower maximum of the likelihood (checked).",
    lost = "Treatments that are only in this study. The results are for the others.",
    parts = "Without the study the network falls apart: the treatments of each part, and no results.",
    largest = "Of all comparisons of the treatments that are left, the one with the largest |change| / SE, where SE is that of the full network: `pair` (position in `pairs`), `from` and `to` (estimate of a - b in the full network and without the study), `seTo`, `change` = (to - from) / SE, with its sign. `second`: |change| / SE of the next one. Ties: see `ties`. A network with one study has no `leaveOneOut`.",
    ties = "Only if two or more comparisons have the largest |change| / SE (equal but for 1e-9; the script stops if two differ by more than that, but by less than 1e-5): their positions in `pairs`. `pair` is then the first in the order of the TABLE: the comparison of the first and the second treatment of `order`, first and third, ..., second and third, ..."),
  ranks = list(
    what = "The probability of each rank if the effects have the distribution N(estimates, covariance matrix) (`normal`) or the multivariate t distribution with the df of Q, those estimates and that scale matrix (`t`; not with df = 0), with tau2 by REML. One row per treatment, one value per rank. Rank 1 is the best if SMALL values are better; if large ones are better, the ranks are in reverse order. No `ranks` for networks of more than 5 treatments, except the two that are simulated.",
    exact = "TRUE: the sum over all orders of the treatments of the probability of that order, from pmvnorm() and pmvt() with TVPACK, which is exact (1e-14) up to 4 treatments; with 5, its integral over the first of the 4 differences between neighbours, by Gauss-Legendre quadrature (with 4 treatments this way gives the same; `agreement`). The mean rank gives the P-scores of netrank() in crosscheck_network.json (checked; `agreement`).",
    simulated = "`exact` FALSE: `normal` from rankogram() of netmeta and `t` from rmvt() of mvtnorm, each with `draws` draws. The standard error of a probability p is sqrt(p (1 - p) / draws)."),
  cases = "Two networks of reported effects that crosscheck_network.json does not have, typed by hand, with the fields of its `contrasts`: one that loses a treatment and falls apart without one study, by which the df changes too, and one with ties.")

# ---- A network of crosscheck_network.json: treatments of each study (sets, positions from 1) and blocks as in solve_network() ----
GROUPS <- c("REML", "DL")
matrix_of <- function(V) { V <- lapply(V, as.numeric); matrix(unlist(V), length(V), byrow = TRUE) }
load_network <- function(r, from, rows) {
  trts <- r$treatments
  if (from == "analyses") {
    study <- unique(rows$study); gone <- vapply(r$leftOut, `[[`, "", "study"); study <- study[!study %in% gone]
    sets <- lapply(study, function(s) match(rows$treatment[rows$study == s], trts))
    blocks <- if (!is.null(r$smd)) lapply(r$smd, function(s) list(yi = as.numeric(s$yi), V = matrix_of(s$V)))
      else lapply(study, function(s) { i <- which(rows$study == s); y <- r$arms$yi[i]; v <- r$arms$vi[i]; list(yi = y[-1] - y[1], V = diag(v[-1], length(i) - 1) + v[1]) })
    if (!is.null(r$smd)) stop_if(!identical(vapply(r$smd, `[[`, "", "study"), study), "the studies of `smd`")
  } else {
    study <- vapply(r$studies, `[[`, "", "study"); sets <- lapply(r$studies, function(s) s$arms + 1); blocks <- lapply(r$studies, function(s) list(yi = as.numeric(s$yi), V = matrix_of(s$V)))
  }
  stop_if(length(study) != r$k || sum(lengths(sets) - 1) != r$effects || anyNA(unlist(sets)) || anyNA(unlist(blocks)), r$network, ": the studies do not fit")
  name <- if (is.null(r$network)) r$name else r$network
  list(name = name, type = r$measure, from = from, treatments = trts, studies = study, sets = sets, blocks = blocks, order = r$order + 1, pairs = cbind(r$pairs$a, r$pairs$b) + 1,
       designs = lapply(r$designs, function(d) as.integer(sort(d$treatments + 1))), correlated = from != "analyses" && !identical(r$digits, "all"), fits = r$fits, Q = r$Q, df = r$df)
}
# Positions of treatments and studies become those of the network that is left. `kept`: the treatments of the full network
restrict <- function(net, keep) {
  kept <- sort(unique(unlist(net$sets[keep]))); net$studies <- net$studies[keep]; net$blocks <- net$blocks[keep]; net$sets <- lapply(net$sets[keep], match, kept); net$treatments <- net$treatments[kept]; net$kept <- kept; net
}
# The parts of a network: studies that share a treatment belong together
parts_of <- function(sets) { part <- seq_len(max(unlist(sets))); for (s in sets) part[part %in% part[s]] <- min(part[s]); part[setdiff(seq_along(part), unlist(sets))] <- NA; part }
model_of <- function(net) {
  t <- length(net$treatments); X <- incidence(net$sets, t)[, -1, drop = FALSE]
  y <- unlist(lapply(net$blocks, `[[`, "yi"), use.names = FALSE); V <- as.matrix(bldiag(lapply(net$blocks, `[[`, "V"))); B <- as.matrix(bldiag(lapply(net$sets, function(s) diag(.5, length(s) - 1) + .5))); dimnames(V) <- dimnames(B) <- NULL
  # Study by study: eigenvectors of the whole matrix lose digits if the variances are very unequal (1e-7 of tau2 in "random MD 3")
  study <- rep(seq_along(net$sets), lengths(net$sets) - 1); W <- 0 * V; v <- 0 * y
  for (s in seq_along(net$sets)) { i <- which(study == s); L <- t(chol(B[i, i, drop = FALSE])); E <- eigen(forwardsolve(L, t(forwardsolve(L, V[i, i, drop = FALSE]))), symmetric = TRUE); W[i, i] <- crossprod(E$vectors, forwardsolve(L, diag(length(i)))); v[i] <- E$values }
  list(y = y, V = V, B = B, X = X, W = W, z = drop(W %*% y), v = v, df = length(y) - ncol(X), study = study, arm = unlist(lapply(net$sets, `[`, -1)))
}
pair_matrix <- function(pairs, t) { M <- matrix(0, nrow(pairs), t); M[cbind(seq_len(nrow(pairs)), pairs[, 1])] <- 1; M[cbind(seq_len(nrow(pairs)), pairs[, 2])] <- -1; M }

# Coefficients and covariance matrix of rma.mv() in the order of the columns of X: it moves a column that is constant to the front, as the intercept (e.g. if every study has the same treatment)
in_order <- function(r, X) { at <- apply(X, 2, function(x) which(colSums(abs(unname(r$X) - x)) == 0)); stop_if(!is.integer(at) || length(at) != ncol(X) || anyDuplicated(at) > 0, "rma.mv() has other columns"); list(b = unname(coef(r))[at], V = unname(vcov(r))[at, at, drop = FALSE]) }

# ---- Contributions ----
contributions <- function(net, tau2) {
  m <- model_of(net); t <- length(net$treatments); M <- m$V + tau2 * m$B; L <- pair_matrix(net$pairs, t)[, -1, drop = FALSE]
  var_of <- function(M) rowSums((L %*% in_order(quiet(rma.mv(m$y, M, mods = m$X, intercept = FALSE, method = "FE", sparse = FALSE)), m$X)$V) * L)
  refit <- t(vapply(seq_along(net$sets), function(s) {
    i <- which(m$study == s); log_var <- function(e) { N <- M; N[i, i] <- M[i, i] / (1 + e); log(var_of(N)) }; slope <- function(e) (log_var(e) - log_var(-e)) / (2 * e)
    -(4 * slope(.002) - slope(.004)) / 3
  }, numeric(nrow(net$pairs)))); if (nrow(net$pairs) == 1) refit <- t(refit)
  # Riley et al. (2018), equations 10a, 11 and 12. The parameters of the regression are the effects against the base, so each comparison is a parameter of the regression in which its second treatment is the base
  H <- incidence(net$sets, t); paper <- matrix(NA, length(net$sets), nrow(net$pairs)); se <- numeric(nrow(net$pairs))
  for (b in unique(net$pairs[, 2])) {
    X <- H[, -b, drop = FALSE]; col <- match(net$pairs[, 1], seq_len(t)[-b]); at <- which(net$pairs[, 2] == b); I <- lapply(seq_along(net$sets), function(s) { i <- m$study == s; x <- X[i, , drop = FALSE]; crossprod(x, solve(M[i, i], x)) })
    V <- solve(Reduce(`+`, I)); for (s in seq_along(I)) paper[s, at] <- diag(V %*% I[[s]] %*% V)[col[at]] / diag(V)[col[at]]; se[at] <- sqrt(diag(V)[col[at]])
  }
  list(value = refit, tau2 = tau2, worst = c(paper = max(abs(refit - paper)), sum = max(abs(rowSums(t(refit)) - 1)), negative = max(0, -min(refit)), se = max(abs(sqrt(var_of(M)) / se - 1))))
}

# ---- Q at tau2 = 0 from rma.mv(), and with a known tau2 from rma.uni() on the transformed data ----
Q_0 <- function(m, X) { if (nrow(X) <= ncol(X)) return(0); quiet(rma.mv(m$y, m$V, mods = X, intercept = FALSE, method = "FE", sparse = FALSE))$QE }
Q_of <- function(m, X, tau2 = 0) { if (nrow(X) <= ncol(X)) return(0); rma_through_0(m$z, m$v + tau2, m$W %*% X, method = "FE")$QE }
design_of <- function(net) { s <- lapply(net$sets, function(x) as.integer(sort(x))); d <- unique(s); list(designs = d, of = vapply(s, function(x) which(vapply(d, identical, TRUE, x)), 1L)) }
design_matrix <- function(net, d = design_of(net)) {                       # one set of parameters per design
  cols <- cumsum(c(0, lengths(d$designs) - 1)); n <- lengths(net$sets) - 1; M <- matrix(0, sum(n), max(cols)); r <- 0
  for (s in seq_along(net$sets)) { D <- d$designs[[d$of[s]]]; H <- incidence(list(match(net$sets[[s]], D)), length(D))[, -1, drop = FALSE]; M[r + seq_len(n[s]), cols[d$of[s]] + seq_len(ncol(H))] <- H; r <- r + n[s] }
  M
}
between <- function(net) { m <- model_of(net); D <- design_matrix(net); list(Q = Q_0(m, m$X) - Q_0(m, D), df = ncol(D) - ncol(m$X)) }
test_of <- function(Q, df) list(Q = if (df == 0) 0 else max(0, Q), df = df, p = if (df == 0) NA else pchisq(max(0, Q), df, lower.tail = FALSE))
# The comparisons of all studies, for netmeta
for_netmeta <- function(net) { d <- comparisons(list(blocks = net$blocks, sets = net$sets)); if (net$correlated) d$multi <- rep(lengths(net$sets) > 2, choose(lengths(net$sets), 2)); d }

designs <- function(net) {
  d <- design_of(net); stop_if(!identical(d$designs, net$designs), net$name, ": the designs are not those of crosscheck_network.json"); all <- model_of(net); full <- between(net); stop_if(full$df != net$Q$between$df || off(full$Q, net$Q$between$Q, 1 + net$Q$total$Q) > 1e-9, net$name, ": Q between designs")
  worst <- c(within = 0, without = 0, same = 0, lm = 0); scale <- 1 + net$Q$total$Q; two <- length(net$treatments) == 2
  if (!two) { dd <- quiet(decomp.design(net_of(for_netmeta(net), net$type, tau.preset = 0))); row <- function(x, D) { i <- match(paste(sort(D), collapse = " "), vapply(strsplit(as.character(x$design), ":", fixed = TRUE), function(s) paste(sort(as.integer(substring(s, 2))), collapse = " "), "")); if (is.na(i)) NULL else x[i, ] } }
  value <- lapply(seq_along(d$designs), function(i) {
    D <- d$designs[[i]]; own <- restrict(net, which(d$of == i)); m <- model_of(own); w <- list(Q = Q_0(m, m$X), df = m$df); o <- list(treatments = base::I(D - 1), k = sum(d$of == i))
    if (!two) { h <- row(dd$Q.het.design, D); stop_if(is.null(h) || h$df != w$df, net$name, ": df within a design"); if (w$df > 0) { worst["within"] <<- max(worst["within"], off(h$Q, w$Q, scale)); w$Q <- h$Q } }
    o$within <- test_of(w$Q, w$df); rest <- which(d$of != i); x <- if (two) NULL else row(dd$Q.inc.detach, D)
    if (!length(rest)) return(c(o, list(without = NULL, same = TRUE)))
    left <- restrict(net, rest); part <- parts_of(left$sets); ids <- unique(part); b <- lapply(ids, function(p) between(restrict(left, which(vapply(left$sets, function(s) part[s[1]] == p, TRUE)))))
    Q <- sum(vapply(b, `[[`, 0, "Q")); df <- sum(vapply(b, `[[`, 0, "df")); same <- df == full$df; if (same) worst["same"] <<- max(worst["same"], abs(Q - full$Q) / scale)
    lost <- setdiff(seq_along(net$treatments), left$kept); whole <- length(ids) == 1 && !length(lost); gone <- all$study %in% which(d$of == i)
    # lm() on the data of the other designs, which drops the columns of X that they cannot estimate; minus the same for the model with a set of parameters per design
    lm_Q <- function(X) { h <- t(chol(all$V[!gone, !gone])); sum(resid(lm(forwardsolve(h, all$y[!gone]) ~ 0 + forwardsolve(h, X[!gone, , drop = FALSE])))^2) }; worst["lm"] <<- max(worst["lm"], abs(lm_Q(all$X) - lm_Q(design_matrix(net)) - Q) / scale)
    stop_if(whole == is.null(x) || whole && same, net$name, ": netmeta leaves out other designs")
    if (whole) { stop_if(x$df != df, net$name, ": df without a design, netmeta ", x$df, ", here ", df); worst["without"] <<- max(worst["without"], off(x$Q, Q, scale)); if (df > 0) Q <- x$Q }
    o$without <- test_of(Q, df); if (same) o$same <- TRUE
    if (length(ids) > 1) o$parts <- lapply(ids, function(p) base::I(left$kept[which(part == p)] - 1))
    if (length(lost)) o$lost <- base::I(lost - 1)
    o
  })
  list(value = value, worst = worst)
}

# ---- The network without one study ----
tau2_of <- function(m, method, typical, name) {
  control <- list(threshold = 1e-13 * typical, maxiter = 100000, stepadj = .5, tau2.max = 1e10 * typical, tol = 1e-14 * typical)
  r <- tryCatch(rma_through_0(m$z, m$v, m$W %*% m$X, method = method, control = control)$tau2, error = function(e) NA); if (method == "DL") return(r)
  o <- own_tau2(m$y, m$V, m$B, m$X, typical)[[method]]$tau2; o <- if (o < 1e-11 * typical) 0 else o
  ok <- !is.na(r) && abs(r - o) <= max(1e-7 * o, 1e-10 * typical); if (ok && o > 0) r else structure(o, own = !ok)
}
estimates <- function(m, tau2, L) {
  if (length(m$y) == 1) return(list(est = L[, 2] * m$y * m$X[1, 1], se = abs(L[, 2]) * sqrt(m$V[1, 1] + tau2)))    # one study with two arms: nothing to fit
  long <- data.frame(y = m$y, study = m$study, arm = factor(m$arm))
  r <- quiet(rma.mv(y, m$V, mods = m$X, intercept = FALSE, random = ~ arm | study, struct = "CS", rho = .5, tau2 = tau2, method = "ML", data = long, sparse = FALSE)); L <- L[, -1, drop = FALSE]
  r <- in_order(r, m$X); o <- list(est = drop(L %*% r$b), se = sqrt(rowSums((L %*% r$V) * L)))
  h <- t(chol(m$V + tau2 * m$B)); f <- lm(forwardsolve(h, m$y) ~ 0 + forwardsolve(h, m$X)); u <- summary(f)$cov.unscaled      # lm() on the data divided by the root of their covariance matrix
  stop_if(off(drop(L %*% coef(f)), o$est, pmax(o$se, 1e-300)) > 1e-8 || off(sqrt(rowSums((L %*% u) * L)), o$se, pmax(o$se, 1e-300)) > 1e-8, "rma.mv() and lm() differ"); o
}
one_left_out <- function(net, s, method, check) {
  left <- restrict(net, setdiff(seq_along(net$sets), s)); lost <- setdiff(seq_along(net$treatments), left$kept); o <- list(); worst <- c(est = 0, se = 0, tau2 = 0, estDL = 0, tau2DL = 0, p = 0)
  if (length(lost)) o$lost <- base::I(lost - 1); dat <- for_netmeta(left); part <- parts_of(left$sets); ids <- unique(part); stop_if(quiet(netconnection(dat$t1, dat$t2, dat$study))$n.subnets != length(ids), net$name, ": the parts without ", net$studies[s])
  if (length(ids) > 1) { o$parts <- lapply(ids, function(p) base::I(left$kept[which(part == p)] - 1)); return(list(value = o, worst = worst)) }
  m <- model_of(left); t <- length(left$treatments); at <- which(net$pairs[, 1] %in% left$kept & net$pairs[, 2] %in% left$kept); pairs <- matrix(match(net$pairs[at, ], left$kept), ncol = 2); L <- pair_matrix(pairs, t); o$k <- length(left$sets); o$df <- m$df; from <- "rma.uni"
  if (m$df > 0) {
    typical <- rma_through_0(m$z, m$v, m$W %*% m$X, method = "DL")$vt; tau2 <- tau2_of(m, method, typical, net$name); if (isTRUE(attr(tau2, "own"))) from <- "own"; tau2 <- as.numeric(tau2)
    o$tau2 <- tau2; o$I2 <- rma_through_0(m$z, m$v, m$W %*% m$X, method = "ML", tau2 = tau2)$I2
  } else { o$tau2 <- tau2 <- 0; o$I2 <- NA; typical <- median(m$v) }
  if (from == "own") o$tau2From <- "own"
  f <- estimates(m, tau2, L); full <- net$fits[[method]]
  # The design-by-treatment test with random effects
  D <- design_matrix(left); dfw <- length(m$y) - ncol(D); dfb <- m$df - dfw; tw <- if (dfw > 0) rma_through_0(m$z, m$v, m$W %*% D, method = "DL")$tau2 else 0
  o$random <- c(test_of(if (dfb > 0) Q_of(m, m$X, tw) - Q_of(m, D, tw) else 0, dfb), list(tau2 = tw))
  # The comparison that changes most
  change <- (f$est - full$est[at]) / full$se[at]; size <- abs(change); rank <- match(seq_along(net$treatments), net$order); key <- cbind(pmin(rank[net$pairs[at, 1]], rank[net$pairs[at, 2]]), pmax(rank[net$pairs[at, 1]], rank[net$pairs[at, 2]]))
  tie <- which(size >= max(size) - 1e-9); stop_if(any(size < max(size) - 1e-9 & size > max(size) - 1e-5), net$name, " without ", net$studies[s], ": the two largest changes are nearly equal"); i <- tie[order(key[tie, 1], key[tie, 2])][1]
  o$largest <- list(pair = at[i] - 1, from = full$est[at[i]], to = f$est[i], seTo = f$se[i], change = change[i], second = if (length(size) > 1) sort(size, decreasing = TRUE)[2] else NA); if (length(tie) > 1) o$ties <- base::I(at[tie] - 1)
  if (check) {
    look <- function(M) M[cbind(code(pairs[, 1]), code(pairs[, 2]))]
    if (m$df > 0) {
      n <- net_of(dat, net$type, method.tau = method); gap <- abs(n$tau^2 - tau2) / max(tau2, 1e-3 * typical)
      if (gap > 1e-3) {                                                    # rma.mv(), so netmeta too, can stop at a lower maximum of the likelihood
        ll <- function(t2) as.numeric(logLik(rma_through_0(m$z, m$v, m$W %*% m$X, method = method, tau2 = t2))); stop_if(ll(n$tau^2) > ll(tau2) - 1e-6, net$name, " without ", net$studies[s], ": netmeta's tau2 is ", n$tau^2, ", with a likelihood that is not lower"); o$netmetaTau2 <- n$tau^2
      } else worst["tau2"] <- gap
      n <- net_of(dat, net$type, tau.preset = sqrt(tau2)); worst["est"] <- off(look(n$TE.random), f$est, full$se[at]); worst["se"] <- off(look(n$seTE.random), f$se, f$se)
      g <- net_of(dat, net$type, method.tau = "DL"); t2 <- rma_through_0(m$z, m$v, m$W %*% m$X, method = "DL")$tau2; e <- estimates(m, t2, L); worst["tau2DL"] <- abs(g$tau^2 - t2) / max(t2, 1e-3 * typical); worst["estDL"] <- off(look(g$TE.random), e$est, full$se[at])
    } else { n <- net_of(dat, net$type); worst["est"] <- off(look(n$TE.random), f$est, full$se[at]) }
    if (t > 2 && dfw > 0 && dfb > 0) { q <- quiet(decomp.design(n))$Q.inc.random; stop_if(q$df != dfb, "df of the test with random effects"); worst["p"] <- abs(q$pval - o$random$p) }
  }
  list(value = o, worst = worst, checked = check)
}

# ---- Ranks ----
orders <- function(v) if (length(v) < 2) list(v) else unlist(lapply(seq_along(v), function(i) lapply(orders(v[-i]), function(p) c(v[i], p))), FALSE)
# Gauss-Legendre with 16 points in each of these parts of (0, 1): dense at the ends, where the quantiles change fast
QUAD <- local({ i <- 1:15; J <- matrix(0, 16, 16); J[cbind(i, i + 1)] <- J[cbind(i + 1, i)] <- i / sqrt(4 * i^2 - 1); e <- eigen(J, symmetric = TRUE)
  cut <- c(0, 1e-8, 1e-5, .001, .02, .15, .5, .85, .98, .999, 1 - 1e-5, 1 - 1e-8, 1); h <- diff(cut) / 2; list(x = c(outer(e$values, h) + rep(cut[-1] - h, each = 16)), w = c(outer(2 * e$vectors[1, ]^2, h))) })
# P(z < u) for z with the correlation matrix R and the multivariate t distribution with df (Inf: normal). TVPACK is exact (1e-14) up to three dimensions. With `split`, or four dimensions: given z1 = x
# the others have a t distribution with df + 1, mean R21 x and scale matrix (R22 - R21 R12) (df + x^2)/(df + 1), so the probability is an integral over the distribution of z1
below <- function(u, R, df, split = length(u) > 3) {
  if (df == Inf) { if (any(u < -9)) return(0); i <- which(u < 9); u <- u[i]; R <- R[i, i, drop = FALSE]; if (!length(u)) return(1); split <- split && length(u) > 2 }    # pnorm(-9) = 1e-19
  d <- length(u); if (d == 1) return(pt(u, df))
  if (!split) return(as.numeric(if (df == Inf) pmvnorm(upper = u, corr = R, algorithm = TVPACK(abseps = 1e-14)) else pmvt(upper = u, corr = R, df = df, algorithm = TVPACK(abseps = 1e-14))))
  r <- R[-1, 1]; S <- R[-1, -1] - outer(r, r); s <- sqrt(diag(S)); C <- S / outer(s, s); diag(C) <- 1; C <- (C + t(C)) / 2
  given <- function(p) vapply(p, function(q) { x <- qt(q, df); below((u[-1] - r * x) / s / (if (df == Inf) 1 else sqrt((df + x^2) / (df + 1))), C, df + 1) }, 0)
  top <- pt(u[1], df); if (top < 1e-15) 0 else top * sum(QUAD$w * given(top * QUAD$x))
}
exact_ranks <- function(est, V, df = Inf) {
  t <- length(est); P <- matrix(0, t, t); worst <- 0
  for (p in orders(seq_len(t))) {                                          # p[1] is the smallest, so the best: all differences of neighbours are positive
    D <- pair_matrix(cbind(p[-1], p[-t]), t); S <- D %*% V %*% t(D); s <- sqrt(diag(S)); R <- S / outer(s, s); diag(R) <- 1; R <- (R + t(R)) / 2; u <- drop(D %*% est) / s; pr <- below(u, R, df)
    if (t == 4) worst <- max(worst, abs(pr - below(u, R, df, TRUE)))
    P[cbind(p, seq_len(t))] <- P[cbind(p, seq_len(t))] + pr
  }
  structure(P, worst = worst)
}
ranks <- function(net, draws) {
  m <- model_of(net); t <- length(net$treatments); tau2 <- net$fits$REML$tau2; r <- quiet(rma.mv(m$y, m$V + tau2 * m$B, mods = m$X, intercept = FALSE, method = "FE", sparse = FALSE)); r <- in_order(r, m$X); V <- rbind(0, cbind(0, r$V)); est <- c(0, r$b)
  L <- pair_matrix(net$pairs, t); off_file <- max(off(drop(L %*% est), net$fits$REML$est, net$fits$REML$se), off(sqrt(rowSums((L %*% V) * L)), net$fits$REML$se, net$fits$REML$se)); score <- function(P) drop(1 - (P %*% seq_len(t) - 1) / (t - 1)); worst <- c(fit = off_file, sum = 0, pscore = 0, tvpack = 0); out <- list(exact = t <= 5)
  rows <- function(P) lapply(seq_len(t), function(i) vec(P[i, ]))
  if (t <= 5) for (k in c("normal", if (net$df > 0) "t")) { P <- exact_ranks(est, V, if (k == "t") net$df else Inf); worst["sum"] <- max(worst["sum"], abs(rowSums(P) - 1), abs(colSums(P) - 1)); worst["tvpack"] <- max(worst["tvpack"], attr(P, "worst"))
    worst["pscore"] <- max(worst["pscore"], off(score(P), as.numeric(net$fits$REML[[if (k == "t") "pscoreT" else "pscore"]]), 1)); out[[k]] <- rows(signif(P, 12)) }
  else {
    set.seed(20270102); n <- net_of(for_netmeta(net), net$type, tau.preset = sqrt(tau2)); g <- quiet(rankogram(n, nsim = draws, common = FALSE, random = TRUE, small.values = "desirable"))$ranking.matrix.random[code(seq_len(t)), ]
    x <- rmvt(draws, sigma = V[-1, -1], df = net$df); x <- cbind(0, sweep(x, 2, est[-1], `+`)); k <- matrix(0L, draws, t); for (i in seq_len(t)) for (j in seq_len(t)) if (i != j) k[, i] <- k[, i] + (x[, j] < x[, i]); tt <- t(apply(k, 2, function(r) tabulate(r + 1L, t))) / draws
    out$draws <- draws; worst["sum"] <- max(abs(c(rowSums(g), colSums(g), rowSums(tt), colSums(tt)) - 1))
    # The P-score within 5 standard errors of the mean rank
    for (q in list(list(g, "pscore"), list(tt, "pscoreT"))) { se <- sqrt(pmax(drop(q[[1]] %*% seq_len(t)^2) - drop(q[[1]] %*% seq_len(t))^2, 0) / draws) / (t - 1); stop_if(any(abs(score(q[[1]]) - as.numeric(net$fits$REML[[q[[2]]]])) > 5 * se + 1e-9), net$name, ": the simulated ranks do not give the P-scores") }
    out$normal <- rows(unname(g)); out$t <- rows(tt)
  }
  list(value = out, worst = worst)
}

# ---- Two networks typed by hand ----
case_networks <- function() {
  row <- function(study, treat1, treat2, effect, se) data.frame(study, treat1, treat2, effect, ci_lo = NA_real_, ci_hi = NA_real_, se); tri <- function(study, a, b, d) row(study, a[c(1, 1, 2)], a[c(2, 3, 3)], c(b, d, round(d - b, 2)), .3)
  add_effects("a bridge of four arms", "special", "without study 1, the only one of the design A-B-C-F, the network loses F and falls into A, B and C, D, E, and the df between designs goes from 2 to 1", rbind(
    row("Study 1", c("A", "A", "A", "B", "B", "C"), c("B", "C", "F", "C", "F", "F"), c(.2, .5, .1, .3, -.1, -.4), .3), row("Study 2", "A", "B", .6, .35), row("Study 3", "A", "B", -.1, .25), row("Study 4", "A", "B", .3, .2), row("Study 5", "C", "D", .4, .2), row("Study 6", "C", "D", .1, .3), row("Study 7", "D", "E", -.3, .25), row("Study 8", "C", "E", .5, .3)), "MD", 2)
  add_effects("ties", "special", "four three-arm studies with equal SEs; without study 1, or 3, the effects of C - A and B - A change equally much. In the table the order is C, B, A, so C - A comes first", rbind(
    tri("Study 1", c("C", "B", "A"), 0, .6), tri("Study 2", c("C", "B", "A"), .2, .3), tri("Study 3", c("C", "B", "A"), 0, .2), tri("Study 4", c("C", "B", "A"), -.2, .1)), "MD", 2)
  effect_networks
}

if (sys.nframe() == 0L) {
RNGkind("Mersenne-Twister", "Inversion", "Rejection")
J <- fromJSON(file.path("js", "tests", "crosscheck_network.json"), simplifyDataFrame = FALSE, simplifyMatrix = FALSE)
ARMS <- list("Senn 2013" = "MD", "Hasselblad 1998" = "OR", "Linde 2015" = "OR", "Dogliotti 2014" = "OR", "Franchini 2012" = "MD", "Stowe 2010" = "MD",
  "random MD 1" = "MD", "random MD 3" = "MD", "random MD 6" = "MD", "random MD 8" = "MD", "random SMD 1" = "SMD", "random SMD 3" = "SMD", "random SMD 5" = "SMD", "random OR 2" = "OR", "random OR 4" = "OR", "random OR 5" = "OR",
  "triangle between two loops" = "MD", "two triangles" = "MD", "tree with a triangle" = "OR", "treatment only in a multi-arm study" = "OR", "loop, one study each" = "MD", "tree, one study each" = "MD", "star" = "SMD", "one long loop" = "MD", "two treatments" = "OR",
  "one study, four arms" = "MD", "three-arm study with a branch" = "OR", "no heterogeneity" = "MD", "two maxima 960" = "MD", "zero cells" = "RR", "zero cells, person-time" = "IRR")
EFFECTS <- c("Senn 2013", "Stowe 2010, SE", "Woods 2010, CI", "hazard ratios, two decimals", "treatments not in alphabetical order", "one decimal, other data", "very unequal variances", "five arms", "studies left out")
WITH_DL <- c("Senn 2013 MD", "Hasselblad 1998 OR", "Stowe 2010 MD", "random SMD 3 SMD")      # DL as well, for contributions and leave-one-out
SIMULATED <- c("Senn 2013 MD", "Linde 2015 OR")
nets <- c(lapply(names(ARMS), function(n) load_network(Filter(function(r) r$network == n && r$measure == ARMS[[n]], J$analyses)[[1]], "analyses", Filter(function(x) x$name == n, J$networks)[[1]]$rows)),
          lapply(EFFECTS, function(n) load_network(Filter(function(r) r$name == n, J$contrasts)[[1]], "contrasts")))
effect_networks <- list(); typed <- case_networks()

cl <- makePSOCKcluster(min(10, max(1, detectCores() - 1)))
invisible(clusterCall(cl, function(f) { assign("file_studies", f, globalenv()); source(f, encoding = "UTF-8"); memoise_settings() }, this_file))
# Each job has a time limit; an error is returned as a text
run <- function(jobs, f) { r <- clusterApplyLB(cl, jobs, f); bad <- vapply(r, is.character, TRUE); if (any(bad)) { cat(unlist(r[bad]), sep = "\n"); stopCluster(cl); quit(status = 1) }; r }
cases <- run(typed, function(n) { setTimeLimit(elapsed = LIMIT); on.exit(setTimeLimit()); tryCatch(analyse_effects(n), error = function(e) paste0("ERROR ", n$name, ": ", conditionMessage(e))) })
cases <- lapply(cases, function(r) fromJSON(toJSON(r[c("name", "why", "measure", "digits", "rows", "studies", "treatments", "order", "k", "effects", "df", "designs", "pairs", "fits", "Q")], digits = base::I(15), na = "null", null = "null", auto_unbox = TRUE, dataframe = "columns"), simplifyDataFrame = FALSE, simplifyMatrix = FALSE))
nets <- c(nets, lapply(cases, load_network, "cases")); ids <- vapply(nets, function(n) paste(n$name, n$type), ""); arm <- vapply(nets, `[[`, "", "from") == "analyses"

jobs <- list(); add_job <- function(...) jobs[[length(jobs) + 1]] <<- list(...)
for (i in seq_along(nets)) {
  n <- nets[[i]]; size <- length(n$sets); methods <- if (arm[i] && ids[i] %in% WITH_DL) GROUPS else "REML"
  add_job(net = i, part = "designs", cost = 4 + size / 10); add_job(net = i, part = "ranks", cost = if (length(n$treatments) == 5) 60 else if (arm[i] && ids[i] %in% SIMULATED) 100 else 1)
  for (m in methods) {
    add_job(net = i, part = "contributions", method = m, cost = size^2 / 20)
    if (size > 1) { check <- unique(round(seq(1, size, length.out = 3))); for (s in seq_len(size)) add_job(net = i, part = "leaveOneOut", method = m, study = s, check = s %in% check, cost = size / 20 + if (s %in% check) size / 4 else 0) }
  }
}
jobs <- lapply(jobs, function(j) { j$name <- ids[j$net]; j$simulate <- arm[j$net] && ids[j$net] %in% SIMULATED; j })
clusterExport(cl, "nets"); first <- order(-vapply(jobs, `[[`, 0, "cost")); results <- vector("list", length(jobs))
results[first] <- run(jobs[first], function(j) { setTimeLimit(elapsed = LIMIT); on.exit(setTimeLimit()); n <- nets[[j$net]]; t0 <- proc.time()[[3]]
  tryCatch({ r <- switch(j$part, designs = designs(n), contributions = contributions(n, n$fits[[j$method]]$tau2), leaveOneOut = one_left_out(n, j$study, j$method, j$check),
    ranks = if (length(n$treatments) <= 5 || j$simulate) ranks(n, 400000L) else list(value = NULL, worst = NULL)); r$seconds <- proc.time()[[3]] - t0; r }, error = function(e) paste0("ERROR ", j$name, ", ", j$part, " ", j$study, ": ", conditionMessage(e))) })
stopCluster(cl)

# ---- The largest differences between the two ways ----
part <- vapply(jobs, `[[`, "", "part"); worst_of <- function(p) { w <- Filter(Negate(is.null), lapply(results[part == p], `[[`, "worst")); apply(do.call(rbind, w), 2, max) }
worst <- lapply(c(contributions = "contributions", designs = "designs", leaveOneOut = "leaveOneOut", ranks = "ranks"), worst_of)
limits <- list(contributions = c(paper = 1e-8, sum = 1e-8, negative = 1e-9, se = 1e-9), designs = c(within = 1e-10, without = 1e-10, same = 1e-10, lm = 1e-10), leaveOneOut = c(est = 2e-7, se = 1e-7, tau2 = 1e-4, estDL = 2e-7, tau2DL = 1e-7, p = 1e-7), ranks = c(fit = 1e-9, sum = 1e-7, pscore = 1e-7, tvpack = 1e-8))
for (p in names(worst)) { cat(p, ": ", paste(names(worst[[p]]), signif(worst[[p]], 3), collapse = ", "), "\n", sep = ""); bad <- names(worst[[p]])[!(worst[[p]] <= limits[[p]][names(worst[[p]])]) | is.na(worst[[p]])]
  if (length(bad)) { for (b in bad) { at <- Filter(function(i) !is.null(results[[i]]$worst) && !isTRUE(results[[i]]$worst[[b]] <= limits[[p]][[b]]), which(part == p)); cat("  too large, ", b, ": ", paste(vapply(at, function(i) paste0(jobs[[i]]$name, if (!is.null(jobs[[i]]$study)) paste0(" without ", jobs[[i]]$study), " ", jobs[[i]]$method, " ", signif(results[[i]]$worst[[b]], 3)), ""), collapse = "; "), "\n", sep = "") }; quit(status = 1) } }
checked <- sum(vapply(results[part == "leaveOneOut"], function(r) isTRUE(r$checked), TRUE)); stop_if(checked < 60, "few studies are checked with netmeta")
about$agreement <- c(list(note = paste0("The largest differences found by this script. contributions: `paper`: against equations 11 and 12 of Riley et al., `sum`: of the sum from 1, `negative`: the most negative one; `se`: rma.mv() against those matrices, relative. designs: decomp.design() against rma.mv(), relative to 1 + Q total; `same`: Q without a design by which df does not change; `lm`: lm() against Q without the design. ",
  "leaveOneOut: netmeta in ", checked, " analyses without a study, three for each network and estimator if they do not fall apart; tau2: of netmeta itself (rma.mv() inside it stops a little before the maximum), relative, or to 1/1000 of the typical variance if that is larger; est and se: netmeta at the tau2 of this file, in SEs of the full network and relative; tau2DL and estDL: all by netmeta, with DL; p: of the test with random effects, decomp.design(). ranks: `fit`: estimates and SEs against crosscheck_network.json; `sum`: rows and columns from 1; `pscore`: P-scores from the mean rank against netrank(); `tvpack`: with 4 treatments, the integral that is needed for 5 against TVPACK.")), lapply(worst, function(w) as.list(signif(w, 2))))

of <- function(i, p, m = NULL) { at <- which(part == p & vapply(jobs, function(j) j$net == i && (is.null(m) || identical(j$method, m)), TRUE)); lapply(results[at], `[[`, "value") }
out <- lapply(seq_along(nets), function(i) {
  n <- nets[[i]]; methods <- if (arm[i] && ids[i] %in% WITH_DL) GROUPS else "REML"; each <- function(f) lapply(setNames(methods, methods), f); r <- of(i, "ranks")[[1]]
  c(list(network = n$name, measure = n$type, from = n$from, treatments = base::I(n$treatments), studies = base::I(n$studies), tau2 = each(function(m) n$fits[[m]]$tau2),
    contributions = each(function(m) { x <- of(i, "contributions", m)[[1]]; lapply(seq_len(nrow(x)), function(s) vec(round(x[s, ], 11) + 0)) }), designs = of(i, "designs")[[1]]), if (length(n$sets) > 1) list(leaveOneOut = each(function(m) of(i, "leaveOneOut", m))), if (!is.null(r)) list(ranks = r))
})
# Is there an example of everything?
loo <- unlist(lapply(out, function(n) n$leaveOneOut$REML), recursive = FALSE); all_designs <- unlist(lapply(out, `[[`, "designs"), recursive = FALSE); has <- function(l, f) any(vapply(l, function(x) isTRUE(f(x)), TRUE))
is_there <- c(falls_apart = has(loo, function(x) !is.null(x$parts)), lost = has(loo, function(x) !is.null(x$lost) && !is.null(x$tau2)), lost_and_parts = has(loo, function(x) !is.null(x$lost) && !is.null(x$parts)), ties = has(loo, function(x) !is.null(x$ties)), df0 = has(loo, function(x) identical(as.numeric(x$df), 0)), tau2_0 = has(loo, function(x) isTRUE(x$tau2 == 0) && x$df > 0),
  design_same = has(all_designs, function(d) isTRUE(d$same)), design_parts_df = has(all_designs, function(d) !is.null(d$parts) && is.null(d$same)), design_parts = has(all_designs, function(d) !is.null(d$parts) && isTRUE(d$same)), design_lost = has(all_designs, function(d) !is.null(d$lost) && is.null(d$same)), design_df0 = has(all_designs, function(d) is.null(d$same) && d$without$df == 0), ranks_5 = has(out, function(n) isTRUE(n$ranks$exact) && length(n$treatments) == 5))
stop_if(!all(is_there), "no example of ", paste(names(is_there)[!is_there], collapse = ", "))

version <- function(p) as.character(packageVersion(p)); file <- file.path("js", "tests", "crosscheck_network_studies.json")
write_json(list(meta = list(netmeta = version("netmeta"), metafor = version("metafor"), mvtnorm = version("mvtnorm"), R = paste(R.version$major, R.version$minor, sep = ".")), about = about, networks = out, cases = lapply(cases, function(r) { r$fits <- r$fits["REML"]; for (v in c("treatments", "order")) r[[v]] <- base::I(r[[v]]); r })),
           file, digits = base::I(15), na = "null", null = "null", auto_unbox = TRUE, dataframe = "columns")
time <- tapply(vapply(results, `[[`, 0, "seconds"), part, sum); cat("seconds of work:", paste(names(time), round(time), collapse = ", "), "; longest job", round(max(vapply(results, `[[`, 0, "seconds"))), "\n")
cat(length(out), "networks,", length(loo), "analyses without a study (REML),", checked, "checked with netmeta;", round(file.size(file) / 1024), "KB;", round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
}
