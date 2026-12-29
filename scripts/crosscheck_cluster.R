# =============================================================================
# crosscheck_cluster.R — independent results for effects in clusters: clubSandwich (CR2 with Satterthwaite df, HTZ),
# metafor's robust() (CR1) and robumeta, on random and published data
#
#   Rscript scripts/crosscheck_cluster.R      writes js/tests/crosscheck_cluster.json (needs metafor, metadat, clubSandwich and robumeta)
#
# CR2  clubSandwich (vcovCR, coef_test, conf_int, Wald_test with HTZ, linear_contrast) on the rma() or robu() fit. For a pooled effect and a
#      regression, metafor's robust(clubSandwich = TRUE) is the same; this is checked here.
# CR1  metafor's robust() with its default: factor C/(C - p), t with C - p df; joint tests with anova(): F = Q/q with q and C - p df.
#      For RVE it is robu(small = FALSE); its joint tests come from robust() of an rma() fit with robu's final weights, checked to be the same fit.
#
#      Where metafor gives no number for a determined quantity (it blanks rows when another coefficient has no variance), CR1 comes from
#      clubSandwich's "CR1p" with "naive-tp", which is the same correction; that the two agree is checked wherever both give a number.
#
# RULE: every number comes from one of these packages. Never copy a formula from the app.
# What the fields of the JSON file mean is in its `about`.
# =============================================================================
started <- Sys.time()
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(metadat); library(clubSandwich); library(robumeta); library(jsonlite) }))
set.seed(20261227)

about <- list(
  datasets = "One entry per dataset. `data`: yi, vi, cluster (rows of a cluster are together) and the moderators: x (number), g (category), z (a second number; only where a level is in one cluster), gb and gc (0/1: g is its second, its third level). `levels`: of g, the first is the reference level (also the first in the app, which sorts them). `source`: what x, g and cluster are.",
  app = "Study objects of the app: {yi, vi, se: sqrt(vi), w: 1/vi, cluster: String(cluster), mods: {x, z, g}}. metaRegression(studies, moderators, \"REML\", \"normal\", {interactions}); rvePooled() takes gb and gc as numbers.",
  lonely = "Level of g that occurs in only one cluster (null: none). Known from how the set is made. Levels in two clusters also matter for x×g: see `undetermined`.",
  cases = "analysis: \"pooled\" (rma, REML; app: robustMeta), \"fat\" (rma(mods = ~ sqrt(vi), method = \"FE\"): weights 1/vi; coefficients intercept and sqrt(vi). This is the FAT-PET regression. Egger's z on 1/se is the same fit: its intercept is the coefficient of sqrt(vi) here, its slope the intercept), \"regression\" (rma, REML), \"rve\" (robu, weights CORR with `rho`, or HIER).",
  moderators = "`moderators` and `interactions` are the arguments of metaRegression() (rve: the names of the moderators). `colNames`: the coefficients in the order of all vectors and of the contrasts, named as the app names them.",
  tau2 = "tau2 of the fit, whose weights are 1/(vi + tau2) (REML). rve CORR: tau2; HIER: tau2 and omega2. C: clusters; p: coefficients.",
  CR2 = "CR1 and CR2: per coefficient est, se, df, t, p and the limits of the 95% and 90% confidence intervals. null: R gives no number, or only rounding noise; `why` says why. Noise: the robust SE is below 1e-6 of the model-based SE (se, df, t, p and limits are null); a joint test is null if the robust variance of one of its directions is below 1e-12 of the model-based variance.",
  CR1 = "From metafor's robust() (rve: robu(small = FALSE), with robust() for joint tests and 90% limits). Where that gives no number for a determined quantity, because another coefficient has no variance, from clubSandwich's CR1p with naive-tp (joint tests: Naive-Fp): the same correction, checked to agree wherever both give a number. `fromClubSandwich` marks these: coefficient names, or true.",
  tests = "Joint tests. `terms`: the coefficients that are tested to be 0 (all slopes for QM). F, df1, df2, p: CR2 = HTZ, CR1 = F = Q/q. null with `why`: R gives no test.",
  contrasts = "L in the order of colNames: estimate, SE, df, t, p and limits of L'beta.",
  undetermined = "Coefficients, contrasts and tests that cannot be estimated any more without some cluster, so that the robust variance leaves out part of the uncertainty. The numbers beside them are what R gives, and are too small; the app gives none. They are marked from how the data are made. (1) A level of g in only one cluster: all that depends on the mean (or slope) of that level, in the models with g. (2) x×g only: a level in exactly two clusters, with one value of x within each: its line goes through both, so all that depends on its intercept or slope. x×g is collinear and left out if x has only one value within a level.",
  refused = "C <= p: the app gives no robust results. metafor's CR1 gives none either; clubSandwich's CR2 values, where there are any, are kept.",
  robumeta = "rve only: robu(small = TRUE), robumeta's own small-sample correction. CR2 here is clubSandwich on the robu fit. The two agree for every fit, CORR and HIER, except the df of `assink2016, deltype` CORR x+gb+gc (undetermined coefficients).",
  oneEach = "rve HIER with one effect per cluster: robu()'s two moment equations have the same coefficients (A1 = B1, A2 = B2), so the denominator of omega.sq1 is exactly 0, and omega.sq1 is +Inf or -Inf by the sign of the numerator. -Inf: omega2 = 0 and tau2 = max(0, (Qe - C2)/A2), as CORR: these cases are here. +Inf: omega2 = Inf, all weights 0, and robu() stops (see `skipped`).",
  skipped = "Cases that are not in the file, and why.")

# ---- Helpers ----
NUMS <- c("est", "se", "df", "t", "p", "lo95", "hi95", "lo90", "hi90")
clean <- function(x) { x <- as.numeric(x); x[!is.finite(x)] <- NA; x }
block <- function(..., why = NULL) {                                       # a list of vectors, one element per coefficient
  o <- lapply(setNames(list(...), NUMS), function(x) base::I(clean(x)))
  if (!is.null(why)) o$why <- why else if (any(vapply(o, anyNA, TRUE))) o$why <- "R gives no number (NaN, Inf or NA)"
  o
}
attempt <- function(expr) tryCatch(list(value = suppressWarnings(suppressMessages(expr))), error = function(e) list(why = gsub("\\s+", " ", conditionMessage(e))))
same <- function(a, b, what, tol = 1e-8) {
  a <- clean(a); b <- clean(b); ok <- !is.na(a) & !is.na(b)
  if (any(abs(a[ok] - b[ok]) > tol * pmax(abs(b[ok]), 1))) stop("not the same: ", what, " ", paste(signif(a, 8), collapse = " "), " / ", paste(signif(b, 8), collapse = " "))
}
rma_fit <- function(y, v, mods, method = "REML") {
  if (is.null(mods)) rma(y, v, method = method, control = list(threshold = 1e-11, maxiter = 20000, stepadj = .5))
  else rma(y, v, mods = mods, method = method, control = list(threshold = 1e-11, maxiter = 20000, stepadj = .5))
}
# robust() looks up the expression that is given as `cluster`, and can find another object of that name: so it gets the values
robust_of <- function(r, cluster, ...) do.call(robust, list(r, cluster = cluster, ...))
unit <- function(p, i) { L <- matrix(0, length(i), p); L[cbind(seq_along(i), i)] <- 1; L }

# CR2: coefficients, joint tests and contrasts of a fit that clubSandwich knows (rma or robu)
cr2_coefs <- function(V, fit) {
  a <- coef_test(fit, vcov = V, test = "Satterthwaite"); l95 <- conf_int(fit, vcov = V, level = .95, test = "Satterthwaite"); l90 <- conf_int(fit, vcov = V, level = .9, test = "Satterthwaite")
  block(a$beta, a$SE, a$df_Satt, a$tstat, a$p_Satt, l95$CI_L, l95$CI_U, l90$CI_L, l90$CI_U)
}
cr2_test <- function(V, fit, idx) {
  w <- attempt(Wald_test(fit, constraints = constrain_zero(idx), vcov = V, test = "HTZ"))
  if (!is.null(w$why)) return(list(F = NA, df1 = length(idx), df2 = NA, p = NA, why = w$why))
  w <- w$value; o <- list(F = clean(w$Fstat), df1 = w$df_num, df2 = clean(w$df_denom), p = clean(w$p_val))
  if (is.na(o$p)) { o$F <- NA; o$why <- paste0("HTZ is not possible: df2 = ", signif(w$df_denom, 4)) }
  o
}
cr2_contrast <- function(V, fit, L) {
  a <- linear_contrast(fit, vcov = V, contrasts = matrix(L, 1), level = .95, p_values = TRUE); b <- linear_contrast(fit, vcov = V, contrasts = matrix(L, 1), level = .9)
  block(a$Est, a$SE, a$df, a$Est / a$SE, a$p_val, a$CI_L, a$CI_U, b$CI_L, b$CI_U)
}

# CR1: the same from metafor's robust() of an rma fit
cr1_coefs <- function(rob) {
  p <- rob$p; l <- function(level) if (p == 1) predict(rob, level = level) else predict(rob, newmods = diag(p), level = level)
  l95 <- l(95); l90 <- l(90); same(l95$ci.lb, rob$ci.lb, "CR1 limits")
  block(rob$beta, rob$se, rep(rob$ddf, p), rob$zval, rob$pval, l95$ci.lb, l95$ci.ub, l90$ci.lb, l90$ci.ub)
}
cr1_test <- function(rob, idx) {
  a <- attempt(anova(rob, btt = idx))
  if (!is.null(a$why)) return(list(F = NA, df1 = length(idx), df2 = rob$ddf, p = NA, why = a$why))
  a <- a$value; o <- list(F = clean(a$QM), df1 = a$QMdf[1], df2 = a$QMdf[2], p = clean(a$QMp))
  if (is.na(o$p)) o$why <- "anova() of robust() gives no test"
  o
}
cr1_contrast <- function(rob, L) {
  a <- attempt(anova(rob, X = matrix(L, 1)))
  if (!is.null(a$why)) { na <- NA; return(block(na, na, rob$ddf, na, na, na, na, na, na, why = a$why)) }
  a <- a$value; l95 <- predict(rob, newmods = matrix(L, 1), level = 95); l90 <- predict(rob, newmods = matrix(L, 1), level = 90)
  same(l95$se, a$se, "CR1 contrast SE")
  block(a$Xb, a$se, rob$ddf, a$zval, a$pval, l95$ci.lb, l95$ci.ub, l90$ci.lb, l90$ci.ub)
}

# CR1 from clubSandwich: factor C/(C - p) and C - p df, as robust()
cr1p_coefs <- function(V, fit) {
  a <- coef_test(fit, vcov = V, test = "naive-tp"); l95 <- conf_int(fit, vcov = V, level = .95, test = "naive-tp"); l90 <- conf_int(fit, vcov = V, level = .9, test = "naive-tp")
  block(a$beta, a$SE, a$df_tp, a$tstat, a$p_tp, l95$CI_L, l95$CI_U, l90$CI_L, l90$CI_U)
}
cr1p_contrast <- function(V, fit, L) {
  a <- linear_contrast(fit, vcov = V, contrasts = matrix(L, 1), level = .95, test = "naive-tp", p_values = TRUE); b <- linear_contrast(fit, vcov = V, contrasts = matrix(L, 1), level = .9, test = "naive-tp")
  block(a$Est, a$SE, a$df, a$Est / a$SE, a$p_val, a$CI_L, a$CI_U, b$CI_L, b$CI_U)
}
cr1p_test <- function(V, fit, idx) {
  w <- attempt(Wald_test(fit, constraints = constrain_zero(idx), vcov = V, test = "Naive-Fp"))
  if (!is.null(w$why)) return(list(F = NA, df1 = length(idx), df2 = NA, p = NA, why = w$why))
  w <- w$value; list(F = clean(w$Fstat), df1 = w$df_num, df2 = clean(w$df_denom), p = clean(w$p_val))
}
# Elements of a block (`main`) that metafor leaves null although the quantity is determined are taken from `other`. Both must agree where both have a number
merge_blocks <- function(main, other, determined, what) {
  for (f in NUMS) same(main[[f]][determined], other[[f]][determined], paste(what, "CR1,", f))
  take <- determined & (is.na(main$se) | is.na(main$lo90)) & !is.na(other$se)
  for (f in NUMS) main[[f]][take] <- other[[f]][take]
  if (!anyNA(unlist(main[NUMS]))) main$why <- NULL
  list(block = main, taken = which(take))
}
merge_test <- function(main, other, determined, what) {
  if (!determined) return(main)
  if (!is.na(main$F)) { for (f in c("F", "df1", "df2", "p")) same(main[[f]], other[[f]], paste(what, "CR1 test,", f)); return(main) }
  if (is.na(other$F)) main else c(other, list(fromClubSandwich = TRUE))
}
# Rounding noise: what is left of a robust variance that is 0. It can differ from computer to computer, so it is not stored
NOISE <- "the robust variance is only rounding noise beside the model-based one"
denoise <- function(b, L, Vmodel) {                                        # one row of L per element of the block
  model <- sqrt(rowSums((L %*% Vmodel) * L))
  noise <- !is.na(b$se) & b$se < 1e-6 * model
  if (any(noise)) { for (f in setdiff(NUMS, "est")) b[[f]][noise] <- NA; b$why <- NOISE }
  b
}
denoise_test <- function(t, idx, Vrob, Vmodel) {
  if (is.na(t$F)) return(t)
  C <- unit(ncol(Vmodel), idx); R <- chol(C %*% Vmodel %*% t(C)); Ri <- solve(R)
  least <- min(eigen(t(Ri) %*% (C %*% as.matrix(Vrob) %*% t(C)) %*% Ri, symmetric = TRUE, only.values = TRUE)$values)
  if (least < 1e-12) { t$F <- NA; t$p <- NA; t$df2 <- NA; t$why <- NOISE }
  t
}

# ---- Which quantities are undetermined? By construction, from the names of the coefficients ----
# `weak`: the levels of g without which some cluster's data leave them unestimated (see weak_levels). L'beta has weight on the cell of level m:
# for a level other than the reference, the coefficients g:m and x×g:m; for the reference level, the weight of the intercept that the other
# levels do not take back (and likewise for its slope, if there is an interaction).
rests_on <- function(L, names, weak, levels) {
  if (!any(startsWith(names, "g:"))) return(FALSE)                                # nothing is weak in a model without g
  at <- function(n) sum(L[names == n])
  any(vapply(weak, function(m) {
    if (m != levels[1]) return(at(paste0("g:", m)) != 0 || at(paste0("x×g:", m)) != 0)
    a <- abs(at("intercept") - sum(L[startsWith(names, "g:")])) > 1e-12
    b <- any(startsWith(names, "x×g:")) && abs(at("x") - sum(L[startsWith(names, "x×g:")])) > 1e-12
    a || b
  }, TRUE))
}
# A level in one cluster; with an interaction also a level in two clusters, each with one value of x: both clusters are needed for its line
weak_levels <- function(d, levels, interaction) Filter(function(l) {
  at <- d$g == l; C <- length(unique(d$cluster[at]))
  C == 1 || (interaction && C == 2 && all(tapply(d$x[at], d$cluster[at], function(v) length(unique(v)) == 1)))
}, levels)

# ---- The cases of one dataset ----
skipped <- list()
skip <- function(set, what, why) skipped[[length(skipped) + 1]] <<- list(dataset = set, case = what, why = why)

# pooled, fat and regression. `mods`: a formula for rma(), or NULL. `tests`: named list of coefficient positions. `contrasts`: list of L
rma_case <- function(set, label, analysis, d, mods, colNames, tests = list(), contrasts = list(), method = "REML", extra = list(), levels = NULL) {
  got <- attempt(rma_fit(d$yi, d$vi, if (is.null(mods)) NULL else model.matrix(mods, d)[, -1, drop = FALSE], method))
  if (!is.null(got$why)) return(skip(set, label, paste("rma() stops:", got$why)))
  r <- got$value; C <- length(unique(d$cluster)); p <- r$p
  if (p != length(colNames)) return(skip(set, label, "rma() drops coefficients: the columns are collinear"))
  V <- attempt(vcovCR(r, cluster = d$cluster, type = "CR2"))
  if (!is.null(V$why)) return(skip(set, label, paste("vcovCR() stops:", V$why)))
  V <- V$value
  rob <- attempt(robust_of(r, d$cluster))
  cs <- attempt(robust_of(r, d$cluster, clubSandwich = TRUE))
  if (!is.null(cs$why) && C > p) stop(set, " ", label, ": robust(clubSandwich = TRUE) stops: ", cs$why)
  CR2 <- cr2_coefs(V, r)
  if (is.null(cs$why)) { same(cs$value$se, CR2$se, "robust(clubSandwich = TRUE) SE"); same(cs$value$dfs, CR2$df, "robust(clubSandwich = TRUE) df") }
  none <- rep(NA, p)
  weak <- if (is.null(levels)) character() else weak_levels(d, levels, any(startsWith(colNames, "x×g:")))
  un <- function(L) rests_on(L, colNames, weak, levels)
  undet <- vapply(seq_len(p), function(j) un(unit(p, j)), TRUE)
  V1 <- if (C > p) vcovCR(r, cluster = d$cluster, type = "CR1p")
  CR1 <- if (!is.null(rob$why)) block(none, none, none, none, none, none, none, none, none, why = rob$why) else cr1_coefs(rob$value)
  taken <- integer()
  if (!is.null(V1)) { m <- merge_blocks(CR1, cr1p_coefs(V1, r), !undet, paste(set, label)); CR1 <- m$block; taken <- m$taken }
  if (length(taken)) CR1$fromClubSandwich <- base::I(colNames[taken])
  o <- c(list(analysis = analysis, label = label), extra, list(method = method, colNames = base::I(colNames), tau2 = r$tau2, C = C, p = p))
  if (C <= p) o$refused <- "C <= p"
  o$undetermined <- base::I(colNames[undet])
  o$CR2 <- denoise(CR2, diag(p), r$vb); o$CR1 <- denoise(CR1, diag(p), r$vb)
  o$tests <- lapply(names(tests), function(n) {
    idx <- tests[[n]]; determined <- !any(vapply(idx, function(j) un(unit(p, j)), TRUE))
    two <- cr2_test(V, r, idx)
    if (n == "QM" && is.null(cs$why) && !is.na(two$p)) same(cs$value$QM, two$F, "robust(clubSandwich = TRUE) QM")
    one <- if (!is.null(rob$why)) list(F = NA, df1 = length(idx), df2 = NA, p = NA, why = rob$why) else cr1_test(rob$value, idx)
    if (n == "QM" && is.null(rob$why) && !is.na(one$F)) same(rob$value$QM, one$F, "CR1 QM")
    if (!is.null(V1)) { one <- merge_test(one, cr1p_test(V1, r, idx), determined, paste(set, label, n)); one <- denoise_test(one, idx, V1, r$vb) }
    list(name = n, terms = base::I(colNames[idx]), undetermined = !determined, CR2 = denoise_test(two, idx, V, r$vb), CR1 = one)
  })
  o$contrasts <- lapply(contrasts, function(L) {
    one <- if (!is.null(rob$why)) block(NA, NA, NA, NA, NA, NA, NA, NA, NA, why = rob$why) else cr1_contrast(rob$value, L)
    from <- FALSE
    if (!is.null(V1)) { m <- merge_blocks(one, cr1p_contrast(V1, r, L), !un(L), paste(set, label, "contrast")); one <- m$block; from <- length(m$taken) > 0 }
    if (from) one$fromClubSandwich <- TRUE
    list(L = base::I(L), undetermined = un(L), CR2 = denoise(cr2_contrast(V, r, L), matrix(L, 1), r$vb), CR1 = denoise(one, matrix(L, 1), r$vb))
  })
  o
}

# RVE with robumeta. `vars`: moderator columns (numbers); `colNames` in the same order, with the intercept
rve_case <- function(set, d, model, vars, rho, levels) {
  label <- paste("rve", model, if (length(vars)) paste(vars, collapse = "+") else "1")
  colNames <- c("intercept", vars); p <- length(colNames); C <- length(unique(d$cluster))
  if (C <= p) return(skip(set, label, "C <= p: robu() needs more studies than coefficients"))
  d$study <- as.integer(factor(d$cluster, levels = unique(d$cluster)))
  f <- reformulate(if (length(vars)) vars else "1", "yi")
  fit <- function(small) attempt(robu(f, data = d, studynum = study, var.eff.size = vi, modelweights = model, rho = rho, small = small))
  big <- fit(FALSE); small <- fit(TRUE)
  cause <- if (model == "HIER" && !anyDuplicated(d$cluster)) "one effect per cluster: the denominator of omega.sq1 is exactly 0 and the numerator positive, so omega2 = Inf and all weights are 0. "
  if (!is.null(big$why)) return(skip(set, label, paste0(cause, "robu() stops: ", big$why)))
  if (!is.null(small$why)) return(skip(set, label, paste("robu(small = TRUE) stops:", small$why)))
  big <- big$value; small <- small$value
  V <- attempt(vcovCR(small, type = "CR2"))
  if (!is.null(V$why)) return(skip(set, label, paste("vcovCR() stops:", V$why)))
  V <- V$value
  w <- big$data.full$r.weights
  X <- if (length(vars)) model.matrix(reformulate(vars), d)[, -1, drop = FALSE] else NULL
  r <- if (is.null(X)) rma.uni(d$yi, d$vi, weights = w, method = "FE") else rma.uni(d$yi, d$vi, mods = X, weights = w, method = "FE")
  same(r$beta, big$b.r, paste(set, label, "weighted fit"))
  rob <- attempt(robust_of(r, d$cluster))
  t <- big$reg_table
  none <- rep(NA, p)
  map <- setNames(paste0("g:", levels[2:3]), c("gb", "gc")); named <- ifelse(colNames %in% names(map), map[colNames], colNames)
  weak <- weak_levels(d, levels, FALSE)
  un <- function(L) rests_on(L, named, weak, levels)
  undet <- vapply(seq_len(p), function(j) un(unit(p, j)), TRUE)
  if (is.null(rob$why)) {
    same(rob$value$se, t$SE, paste(set, label, "robust() and robu(small = FALSE)"))
    l90 <- if (p == 1) predict(rob$value, level = 90) else predict(rob$value, newmods = diag(p), level = 90)
    CR1 <- block(t$b.r, t$SE, t$dfs, t$t, t$prob, t$CI.L, t$CI.U, l90$ci.lb, l90$ci.ub)
  } else CR1 <- block(t$b.r, t$SE, t$dfs, t$t, t$prob, t$CI.L, t$CI.U, none, none, why = paste("no 90% limits:", rob$why))
  V1 <- vcovCR(big, type = "CR1p")
  m <- merge_blocks(CR1, cr1p_coefs(V1, big), !undet, paste(set, label)); CR1 <- m$block
  if (length(m$taken)) CR1$fromClubSandwich <- base::I(colNames[m$taken])
  CR2 <- denoise(cr2_coefs(V, small), diag(p), r$vb)
  s <- small$reg_table
  o <- list(analysis = "rve", label = label, weights = model, moderators = base::I(vars), rho = if (model == "CORR") rho else NULL, colNames = base::I(colNames),
            tau2 = as.numeric(big$mod_info$tau.sq), omega2 = if (model == "HIER") as.numeric(big$mod_info$omega.sq) else NULL, C = C, p = p,
            undetermined = base::I(colNames[undet]), CR2 = CR2, CR1 = denoise(CR1, diag(p), r$vb),
            robumeta = denoise(block(s$b.r, s$SE, s$dfs, s$t, s$prob, s$CI.L, s$CI.U, none, none, why = "robu() gives 95% limits only"), diag(p), r$vb))
  tests <- list()
  if (p > 1) tests$QM <- 2:p
  if (p > 2) tests$g <- which(colNames %in% c("gb", "gc"))
  if (length(tests$g) == 0) tests$g <- NULL
  if (model == "HIER" && !anyDuplicated(d$cluster)) o$oneEach <- TRUE
  o$tests <- lapply(names(tests), function(n) {
    idx <- tests[[n]]; determined <- !any(vapply(idx, function(j) un(unit(p, j)), TRUE))
    one <- if (!is.null(rob$why)) list(F = NA, df1 = length(idx), df2 = NA, p = NA, why = rob$why) else cr1_test(rob$value, idx)
    one <- denoise_test(merge_test(one, cr1p_test(V1, big, idx), determined, paste(set, label, n)), idx, V1, r$vb)
    list(name = n, terms = base::I(colNames[idx]), undetermined = !determined, CR2 = denoise_test(cr2_test(V, small, idx), idx, V, r$vb), CR1 = one)
  })
  o$contrasts <- list()
  o[!vapply(o, is.null, TRUE)]
}

# The regressions of a dataset: x, g, x + g and x × g, each with its joint tests and contrasts
regressions <- function(set, d, levels, lonely, noInteraction = NULL, z = FALSE) {
  L <- length(levels); gn <- paste0("g:", levels[-1]); g2 <- gn[1]; g3 <- gn[L - 1]; second <- levels[2]; d$g <- factor(d$g, levels = levels)
  num <- list(key = "x", type = "continuous"); cat_ <- list(key = "g", type = "categorical")
  con <- function(colNames, ...) {
    spec <- list(...)
    lapply(spec, function(s) { v <- setNames(numeric(length(colNames)), colNames); v[names(s)] <- s; unname(v) })
  }
  level <- function(l, extra = c()) c(intercept = 1, if (l != levels[1]) setNames(1, paste0("g:", l)), extra)
  one <- function(label, mods, moderators, interactions, colNames, tests, contrasts)
    rma_case(set, label, "regression", d, mods, colNames, tests, contrasts, extra = list(moderators = moderators, interactions = interactions), levels = levels)
  res <- list()

  cn <- c("intercept", "x")
  res$x <- one("x", ~ x, list(num), list(), cn, list(QM = 2, x = 2), con(cn, c(intercept = 1, x = 1.5), c(intercept = 1, x = -1)))

  cn <- c("intercept", gn)
  k <- if (L == 3) con(cn, setNames(c(1, -1), c(g3, g2)), level(second)) else con(cn, level(second), c(intercept = 1, setNames(.5, g2)))
  if (!is.null(lonely)) k <- c(k, con(cn, c(intercept = 1)))
  res$g <- one("g", ~ g, list(cat_), list(), cn, list(QM = 2:L, g = 2:L), k)

  cn <- c("intercept", "x", gn)
  k <- if (L == 3) con(cn, setNames(c(1, -1), c(g3, g2)), level(second, c(x = .5))) else con(cn, level(second, c(x = .5)), c(intercept = 1, x = .5, setNames(.5, g2)))
  if (!is.null(lonely)) k <- c(k, con(cn, c(intercept = 1, x = .5)))
  res$both <- one("x+g", ~ x + g, list(num, cat_), list(), cn, list(QM = 2:(L + 1), x = 2, g = 3:(L + 1)), k)

  # A second number: x and z together are determined beside a level in one cluster, a joint test of two in a model that also has such a level
  if (z) {
    cn <- c("intercept", "x", "z", gn)
    res$z <- one("x+z+g", ~ x + z + g, list(num, list(key = "z", type = "continuous"), cat_), list(), cn,
      list(QM = 2:(L + 2), x = 2, z = 3, g = 4:(L + 2), "x,z" = 2:3), con(cn, c(x = 1, z = -1), c(intercept = 1, x = .5, z = .5)))
  }

  if (!is.null(noInteraction)) skip(set, "x×g", noInteraction) else {
    xg <- paste0("x×g:", levels[-1]); h2 <- xg[1]; h3 <- xg[L - 1]; cn <- c("intercept", "x", gn, xg)
    slope <- c(x = .5, setNames(.5, h2))
    k <- if (L == 3) con(cn, setNames(c(1, -1, .5, -.5), c(g3, g2, h3, h2)), level(second, slope))
         else con(cn, setNames(c(1, .5), c(g2, h2)), level(second, slope))
    if (!is.null(lonely)) k <- c(k, con(cn, c(intercept = 1, x = .5)))
    res$inter <- one("x×g", ~ x + g + x:g, list(num, cat_), list(list(name = "x×g", termA = "x", termB = "g")), cn,
      list(QM = 2:(2 * L), x = 2, g = 2 + seq_len(L - 1), "x×g" = L + 1 + seq_len(L - 1)), k)
  }
  unname(res[!vapply(res, is.null, TRUE)])
}

datasets <- list()
dataset <- function(name, kind, source, d, levels, lonely = NULL, noInteraction = NULL, dummies = character(), rho = .8, design = NULL, regression = TRUE) {
  d <- d[order(match(d$cluster, unique(d$cluster))), ]                                       # rows of a cluster together
  pooled <- rma_case(name, "pooled", "pooled", d, NULL, "intercept")
  fat <- if (length(unique(d$vi)) > 1) rma_case(name, "fat", "fat", d, ~ sqrt(vi), c("intercept", "sqrt(vi)"), method = "FE") else skip(name, "fat", "all vi are equal")
  cases <- list(pooled, fat)
  if (regression) cases <- c(cases, regressions(name, d, levels, lonely, noInteraction, z = !is.null(d$z)))
  mods <- list(character(), "x")
  if (length(dummies)) mods <- c(mods, list(c("x", dummies)))
  for (model in c("CORR", "HIER")) for (m in mods) cases <- c(cases, list(rve_case(name, d, model, m, rho, levels)))
  cases <- Filter(function(x) !is.null(x) && !is.null(x$analysis), cases)
  datasets[[length(datasets) + 1]] <<- c(list(name = name, kind = kind, source = source, design = design, levels = base::I(levels), lonely = lonely,
                                              data = as.list(d), cases = cases))
}

# ---- Random data ----
# C clusters; sizes "equal", "unequal", "large" (one very large cluster) or "ones" (all of size 1); variances within a cluster "equal" or "unequal"
# (over several orders of magnitude). x and g belong to the cluster (within = FALSE) or vary within clusters (within = TRUE).
make <- function(C, size, variance, within, L, lonely = NULL, lonelyAt = NULL, lonelyMixed = FALSE, n = NULL) {
  if (is.null(n)) n <- switch(size, equal = rep(sample(2:4, 1), C), unequal = { repeat { m <- sample(1:8, C, TRUE); if (length(unique(m)) > 1) break }; m }, large = replace(sample(1:3, C, TRUE), sample(C, 1), sample(30:45, 1)), ones = rep(1, C))
  cl <- rep(seq_len(C), n); k <- length(cl)
  vi <- signif(if (variance == "equal") exp(runif(C, -5, -1))[cl] else 10^runif(k, -4, -.5), 6)
  x <- round(if (within) rnorm(C)[cl] / 2 + rnorm(k) else rnorm(C)[cl], 4)
  lv <- letters[seq_len(L)]; common <- setdiff(lv, lonely)
  if (within && is.null(lonely)) {
    repeat { g <- sample(lv, k, TRUE); if (all(vapply(lv, function(l) length(unique(cl[g == l])) >= 3, TRUE))) break }
  } else {
    free <- setdiff(seq_len(C), lonelyAt)
    repeat {
      if (lonelyMixed) g <- sample(common, k, TRUE)
      else { of <- character(C); of[free] <- sample(rep(common, length.out = length(free))); if (!is.null(lonely)) of[lonelyAt] <- lonely; g <- of[cl] }
      if (lonelyMixed) g[which(cl == lonelyAt)[1:3]] <- lonely
      if (all(vapply(common, function(l) length(unique(cl[g == l])) >= 3 || length(free) < 3 * length(common), TRUE))) break
    }
  }
  yi <- signif(.3 + .2 * x + .25 * (g == "b") - .2 * (g == "c") + rnorm(C, 0, sample(c(0, .1, .4), 1))[cl] + rnorm(k, 0, sample(c(0, .15), 1)) + rnorm(k, 0, sqrt(vi)), 8)
  data.frame(cluster = cl, yi = yi, vi = vi, x = x, g = g, gb = as.integer(g == "b"), gc = as.integer(g == "c"))
}

# 36 sets: sizes (3) x variances (2) x moderators (2), each of the 12 combinations once with few, with some and with many clusters. Which of the 12 gets
# which number was chosen by a search, so that the numbers of clusters are about alike for each size, variance and kind of moderator. And 4 sets with all
# clusters of size 1, where only the variances differ.
cells <- expand.grid(size = c("equal", "unequal", "large"), variance = c("equal", "unequal"), within = c(FALSE, TRUE), stringsAsFactors = FALSE)
design <- rbind(
  data.frame(C = c(4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8), cells[c(7, 5, 9, 3, 10, 4, 2, 11, 12, 6, 8, 1), ]),
  data.frame(C = c(8, 10, 10, 10, 10, 12, 12, 12, 12, 15, 15, 15), cells[c(4, 1, 10, 12, 11, 7, 2, 5, 6, 8, 3, 9), ]),
  data.frame(C = c(15, 20, 20, 20, 25, 25, 30, 30, 40, 40, 40, 40), cells[c(8, 3, 6, 1, 11, 2, 9, 12, 5, 7, 10, 4), ]),
  data.frame(C = c(5, 10, 20, 40), size = "ones", variance = c("equal", "unequal", "equal", "unequal"), within = FALSE))
design <- design[order(design$C), ]
for (i in seq_len(nrow(design))) {
  C <- design$C[i]; size <- design$size[i]; variance <- design$variance[i]; within <- design$within[i]; L <- if (C >= 9) 3 else 2
  d <- make(C, size, variance, within, L)
  dataset(sprintf("random %02d", i), "random", "made by this script", d, letters[1:L], dummies = c("gb", "gc")[seq_len(L - 1)], rho = if (i %% 9 == 0) .3 else .8,
          design = list(clusters = C, sizes = size, variances = variance, moderators = if (size == "ones") "one effect per cluster" else if (within) "within clusters" else "between clusters"))
}

# ---- A level of g in only one cluster ----
alone <- function(name, what, C, L, lonely, at, n, mixed = FALSE, noInteraction = NULL, variance = "unequal") {
  d <- make(C, "given", variance, within = TRUE, L = L, lonely = lonely, lonelyAt = at, lonelyMixed = mixed, n = n)
  d$z <- round(rnorm(nrow(d)), 4)
  dataset(name, "one category in one cluster", what, d, letters[1:L], lonely = lonely, noInteraction = noInteraction, dummies = c("gb", "gc")[seq_len(L - 1)],
          design = list(clusters = C, sizes = "see data", variances = variance))
}
alone("lonely 1", "level b only in cluster 3", 10, 2, "b", 3, replace(sample(2:5, 10, TRUE), 3, 4))
alone("lonely 2", "level c of 3 only in cluster 5", 12, 3, "c", 5, replace(sample(2:5, 12, TRUE), 5, 4))
alone("lonely 3", "the reference level a only in cluster 2", 8, 2, "a", 2, replace(sample(2:5, 8, TRUE), 2, 5), variance = "equal")
alone("lonely 4", "level c only in cluster 4, which also has the other levels", 15, 3, "c", 4, replace(sample(2:4, 15, TRUE), 4, 8), mixed = TRUE)
alone("lonely 5", "level b only in cluster 1, which is much larger than the others", 7, 2, "b", 1, replace(sample(1:3, 7, TRUE), 1, 30))
alone("lonely 6", "level b only in cluster 7; all clusters of size 1", 20, 2, "b", 7, rep(1, 20), noInteraction = "the lonely level has one study: the columns are collinear")
alone("lonely 7", "the reference level a of 3 only in cluster 6", 9, 3, "a", 6, replace(sample(2:4, 9, TRUE), 6, 4), variance = "equal")

# ---- Published data ----
real <- function(name, source, cluster, yi, vi, x, g, lonely = NULL, noInteraction = NULL, regression = TRUE) {
  d <- data.frame(cluster = as.integer(factor(cluster, levels = unique(cluster))), yi = signif(as.numeric(yi), 12), vi = signif(as.numeric(vi), 12), x = as.numeric(x), g = as.character(g))
  levels <- sort(unique(d$g), method = "radix")
  d$gb <- as.integer(match(d$g, levels) == 2); if (length(levels) > 2) d$gc <- as.integer(match(d$g, levels) == 3)
  spread <- vapply(levels, function(l) length(unique(d$cluster[d$g == l])), 1L)
  stopifnot(if (is.null(lonely)) all(spread >= 2) else spread[[lonely]] == 1)
  dataset(name, "published", source, d, levels, lonely = lonely, noInteraction = noInteraction, dummies = c("gb", "gc")[seq_len(length(levels) - 1)])
}
ass <- dat.assink2016
real("assink2016", "cluster: study; x: year; g: published (yes) or not (no)", ass$study, ass$yi, ass$vi, ass$year, ifelse(ass$pubstatus == 1, "yes", "no"))
real("assink2016, deltype", "cluster: study; x: year; g: deltype, whose level covert is in one study only", ass$study, ass$yi, ass$vi, ass$year, ass$deltype, lonely = "covert",
     noInteraction = "all covert effects are of one year: the columns are collinear")
kon <- dat.konstantopoulos2011
real("konstantopoulos2011", "cluster: district; x: year - 1990; g: early (before 1995) or late", kon$district, kon$yi, kon$vi, kon$year - 1990, ifelse(kon$year < 1995, "early", "late"))
bcg <- escalc("RR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.bcg)
real("bcg", "each trial its own cluster; yi: log RR; x: ablat; g: alloc", bcg$trial, bcg$yi, bcg$vi, bcg$ablat, bcg$alloc)
real("bcg, random or not", "each trial its own cluster; yi: log RR; x: ablat; g: random allocation or other", bcg$trial, bcg$yi, bcg$vi, bcg$ablat, ifelse(bcg$alloc == "random", "random", "other"))
data(hierdat); data(corrdat)
real("hierdat", "robumeta; cluster: studyid; x: followup; g: sreport (yes, no)", hierdat$studyid, hierdat$effectsize, hierdat$var, hierdat$followup, ifelse(hierdat$sreport == 1, "yes", "no"))
real("corrdat", "robumeta; cluster: studyid; x: males; g: college (yes, no)", corrdat$studyid, corrdat$effectsize, corrdat$var, corrdat$males, ifelse(corrdat$college == 1, "yes", "no"))

# ---- One study far more precise than the other in its cluster ----
# B = Theta_c - X_c M X_c' then has a very small eigenvalue that is not 0. Only pooled and FAT-PET. The effects are drawn until tau2 = 0, so that the weights
# of the pooled effect are 1/vi: with a larger tau2 they are about equal.
for (precise in c(5e-6, 1e-6, 1e-10)) {
  repeat {
    d <- data.frame(cluster = rep(1:10, each = 2), vi = as.vector(vapply(1:10, function(c) if (c %% 2) c(precise, .5) else c(.5, precise), c(0, 0))))
    d$yi <- signif(.3 + rnorm(20, 0, sqrt(d$vi)), 12); d <- d[c("cluster", "yi", "vi")]
    if (rma_fit(d$yi, d$vi, NULL)$tau2 == 0) break
  }
  name <- paste("one precise study,", format(precise))
  datasets[[length(datasets) + 1]] <- list(name = name, kind = "very unequal variances in a cluster", source = "made by this script", design = NULL, levels = NULL, lonely = NULL, data = as.list(d),
    cases = c(if (precise >= 1e-8) list(rma_case(name, "pooled", "pooled", d, NULL, "intercept")),
              list(rma_case(name, "fat", "fat", d, ~ sqrt(vi), c("intercept", "sqrt(vi)"), method = "FE"))))
  if (precise < 1e-8) skip(name, "pooled", "the app pools with weights of at most 1e8 (MIN_VAR in js/core/constants.js), rma() with 1/vi: not the same model")
}

# And one in which a cluster almost alone determines the slope (nearly the same x in all the others): the small eigenvalue needs all its digits. Found by a search
# with random data for a case in which clubSandwich still has them, checked with 70 digits.
d <- data.frame(cluster = c(1, 1, 2, 2, 3, 4, 4), yi = c(.2942, .3013, .2083, .3289, .4561, .3128, .3011), vi = c(.0018199, 2.0548e-6, .015631, .0021784, .033731, 1.6992e-5, 1.6758e-4),
                x = c(.136604, -.077995, 1.000071, .999971, .999789, .999534, 1.000685))
name <- "one cluster far from the others"
datasets[[length(datasets) + 1]] <- list(name = name, kind = "very unequal variances in a cluster", source = "made by a search", design = NULL, levels = NULL, lonely = NULL, data = as.list(d),
  cases = list(rma_case(name, "x", "regression", d, ~ x, c("intercept", "x"), list(QM = 2), extra = list(moderators = list(list(key = "x", type = "continuous")), interactions = list()))))

# ---- One very large cluster ----
# The app calculates CR2 in another way for a cluster of more than 100 effects, if it does not (almost) alone determine a coefficient: largeCluster() in js/stats/robust.js.
# "150": variances up to 1e5 times apart, and tau2 = 0 for the pooled effect (drawn until it is), so that its weights are too. "300": up to 3e3 times apart, with heterogeneity.
large <- function(C, n, L, orders, tau2) {
  repeat {
    d <- make(C, "given", "unequal", within = TRUE, L = L, n = replace(sample(1:4, C, TRUE), 2, n))
    d$vi <- signif(10^runif(nrow(d), -.5 - orders, -.5), 6)
    d$yi <- signif(.3 + rnorm(C, 0, if (tau2) .3 else 0)[d$cluster] + rnorm(nrow(d), 0, sqrt(d$vi)), 8)
    if ((rma_fit(d$yi, d$vi, NULL)$tau2 > 0) == tau2) return(d)
  }
}
dataset("large cluster, 150", "one very large cluster", "made by this script", large(10, 150, 2, 5, FALSE), letters[1:2], dummies = "gb")
dataset("large cluster, 300", "one very large cluster", "made by this script", large(16, 300, 3, 3.5, TRUE), letters[1:3], dummies = c("gb", "gc"))
# Here the app must not go that way: level b occurs in the large cluster only (cases with g), and the large cluster almost alone determines the slope of x, which is nearly the
# same in all others (cases with x)
alone("large cluster, lonely", "level b only in cluster 4, which has 150 effects", 9, 2, "b", 4, replace(sample(1:4, 9, TRUE), 4, 150))
d <- large(10, 150, 2, 2, TRUE); d$x <- ifelse(d$cluster == 2, d$x, round(1 + rnorm(nrow(d), 0, 1e-3), 6))
name <- "large cluster far from the others"
datasets[[length(datasets) + 1]] <- list(name = name, kind = "one very large cluster", source = "made by this script", design = NULL, levels = NULL, lonely = NULL, data = as.list(d[c("cluster", "yi", "vi", "x")]),
  cases = list(rma_case(name, "x", "regression", d, ~ x, c("intercept", "x"), list(QM = 2), extra = list(moderators = list(list(key = "x", type = "continuous")), interactions = list()))))

out <- file.path("js", "tests", "crosscheck_cluster.json")
write_json(list(meta = list(clubSandwich = as.character(packageVersion("clubSandwich")), robumeta = as.character(packageVersion("robumeta")),
                            metafor = as.character(packageVersion("metafor")), metadat = as.character(packageVersion("metadat")),
                            R = paste(R.version$major, R.version$minor, sep = ".")),
                about = about, datasets = datasets, skipped = skipped),
           out, digits = base::I(13), na = "null", null = "null", auto_unbox = TRUE, dataframe = "columns")
cat(length(datasets), "datasets,", sum(vapply(datasets, function(s) length(s$cases), 1L)), "cases,", length(skipped), "cases left out;",
    round(as.numeric(difftime(Sys.time(), started, units = "secs"))), "seconds\n")
