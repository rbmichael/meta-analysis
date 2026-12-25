#!/usr/bin/env Rscript
# AUDIT_EXEMPT: cross-validation script; it says where metafor's numbers and those of the app are to be compared.
# compare_influence.R -- Cross-validate influence diagnostics app output against metafor
#
# Usage:
#   Rscript comparisons/compare_influence.R
#   Rscript comparisons/compare_influence.R --method REML --ci normal
#   Rscript comparisons/compare_influence.R --input my_data.csv --output out.txt
#
# Arguments (all optional; defaults match app defaults):
#   --method   tau2 estimator: REML, DL, ML, ...  (default: REML)
#   --ci       CI method: normal, KH, t            (default: normal)
#   --input    CSV file path (default: smd_data.csv in script directory)
#   --output   Output file path (default: results_INFLUENCE.txt in script directory)
#
# Dataset: smd_data.csv — k=12 SMD studies (study, m1, sd1, n1, m2, sd2, n2).
#
# Sections covered:
#   0. Full RE model (baseline)
#   1. Leave-one-out
#   2. Influence diagnostics (influence() and rstandard())
#   3. Baujat coordinates
#   4. Cumulative meta-analysis (two orderings)
#   5. BLUP
#   6. Known divergences

suppressPackageStartupMessages(library(metafor))

# ---------------------------------------------------------------------------
# Script directory detection (works when called via Rscript path/to/compare_influence.R)
# ---------------------------------------------------------------------------
initial_args <- commandArgs(trailingOnly = FALSE)
file_flag    <- grep("^--file=", initial_args, value = TRUE)
script_dir   <- if (length(file_flag) > 0) {
  dirname(normalizePath(sub("^--file=", "", file_flag)))
} else {
  "."
}
data_dir    <- file.path(script_dir, "..", "data")
results_dir <- file.path(script_dir, "..", "results")


# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
args <- commandArgs(trailingOnly = TRUE)

get_arg <- function(key, default) {
  idx <- which(args == key)
  if (length(idx) > 0 && idx[1] < length(args)) args[idx[1] + 1] else default
}

method_arg  <- get_arg("--method", "REML")
ci_arg      <- get_arg("--ci",     "normal")
input_file  <- get_arg("--input",  file.path(data_dir, "smd_data.csv"))
output_file <- get_arg("--output", file.path(results_dir, "results_INFLUENCE.txt"))

# ---------------------------------------------------------------------------
# CI method -> test argument for rma()
# ---------------------------------------------------------------------------
ci_configs <- list(
  normal = list(test = "z",    label = "Normal (z-distribution)"),
  KH     = list(test = "knha", label = "Knapp-Hartung"),
  t      = list(test = "t",    label = "t-distribution (df = k-1)")
)
if (!ci_arg %in% names(ci_configs)) {
  stop("Unsupported CI method: ", ci_arg,
       "\nSupported: ", paste(names(ci_configs), collapse = ", "))
}
ci_cfg  <- ci_configs[[ci_arg]]
test_arg <- ci_cfg$test

# ---------------------------------------------------------------------------
# Read CSV and compute effect sizes
# ---------------------------------------------------------------------------
if (!file.exists(input_file)) stop("Input file not found: ", input_file)
dat        <- read.csv(input_file, stringsAsFactors = FALSE)
names(dat) <- trimws(tolower(names(dat)))

dat_esc <- escalc("SMD",
                  m1i  = dat$m1, sd1i = dat$sd1, n1i = dat$n1,
                  m2i  = dat$m2, sd2i = dat$sd2, n2i = dat$n2,
                  data = dat)

k      <- nrow(dat_esc)
labels <- if ("study" %in% names(dat_esc)) dat_esc$study else paste0("Study ", seq_len(k))

# ---------------------------------------------------------------------------
# Output helpers — write to file via con
# ---------------------------------------------------------------------------
con <- file(output_file, open = "w")
lp  <- function(...) cat(paste0(...), "\n", sep = "", file = con)

fmt <- function(x, d = 4) {
  if (length(x) == 0) return("NA")
  sapply(x, function(xi) {
    if (is.na(xi)) "NA" else formatC(round(xi, d), format = "f", digits = d)
  })
}
fmt_p <- function(p) {
  if (is.na(p)) return("NA")
  if (p < 0.0001) return("< 0.0001")
  formatC(round(p, 4), format = "f", digits = 4)
}

# ---------------------------------------------------------------------------
# Header
# ---------------------------------------------------------------------------
lp("=== INFLUENCE DIAGNOSTICS CROSS-VALIDATION RESULTS ===")
lp("Script:        compare_influence.R")
lp("Input:         ", basename(input_file))
lp("Effect Type:   SMD (Hedges' g via metafor escalc)")
lp("Estimator:     ", method_arg)
lp("CI Method:     ", ci_arg, " (", ci_cfg$label, ")")
lp("Studies (k):   ", k)
lp("Generated:     ", format(Sys.time(), "%Y-%m-%d %H:%M:%S"))
lp("")
lp("Dataset: smd_data.csv — 12 two-group SMD studies (m1,sd1,n1,m2,sd2,n2).")
lp("yi/vi computed via escalc('SMD', ...) — Hedges' g with small-sample correction.")
lp("")

# ===========================================================================
# SECTION 0: Full RE model (baseline)
# ===========================================================================
lp("=== SECTION 0: FULL RE MODEL (BASELINE) ===")
lp("res <- rma(yi, vi, data=dat_esc, method=\"", method_arg, "\", test=\"", test_arg, "\")")
lp("")

res <- rma(yi, vi, data = dat_esc, method = method_arg, test = test_arg)

RE_full  <- as.numeric(coef(res))
tau2_f   <- res$tau2
Q_full   <- res$QE
Qp_full  <- res$QEp
I2_full  <- res$I2

lp("--- POOLED ESTIMATE ---")
lp("mu:            ", fmt(RE_full))
lp("SE:            ", fmt(res$se))
lp("95% CI:        [", fmt(res$ci.lb), ", ", fmt(res$ci.ub), "]")
if (test_arg == "z") {
  lp("z-value:       ", fmt(res$zval))
} else {
  ddf_val <- if (!is.null(res$ddf) && !is.na(res$ddf)) res$ddf else k - 1
  lp("t-value:       ", fmt(res$zval), "  (df = ", ddf_val, ")")
}
lp("p-value:       ", fmt_p(res$pval))
lp("")
lp("--- HETEROGENEITY ---")
lp("tau2:          ", fmt(tau2_f, 6))
lp("tau:           ", fmt(sqrt(tau2_f), 6))
lp("I2:            ", fmt(I2_full, 4), "%")
lp("Q:             ", fmt(Q_full), "  (df = ", k - 1, ", p = ", fmt_p(Qp_full), ")")
lp("")

# ===========================================================================
# SECTION 1: Leave-one-out
# ===========================================================================
lp("=== SECTION 1: LEAVE-ONE-OUT ===")
lp("loo_res <- leave1out(res)")
lp("Cross-validates js/stats/influence.js leaveOneOut()")
lp("")

loo_res <- leave1out(res)  # inherits test= from the fitted res object

lp("Per-study leave-one-out results:")
hdr <- sprintf("%-12s  %8s  %8s  %10s  %9s  %9s  %8s  %8s",
               "Study", "estimate", "se", "tau2", "ci.lb", "ci.ub", "pval", "I2")
lp(hdr)
lp(strrep("-", nchar(hdr)))
for (i in seq_len(k)) {
  lp(sprintf("%-12s  %8s  %8s  %10s  %9s  %9s  %8s  %8s",
             as.character(labels[i]),
             fmt(loo_res$estimate[i]),
             fmt(loo_res$se[i]),
             fmt(loo_res$tau2[i], 6),
             fmt(loo_res$ci.lb[i]),
             fmt(loo_res$ci.ub[i]),
             fmt_p(loo_res$pval[i]),
             fmt(loo_res$I2[i], 2)))
}
lp("")
lp("Note: leave1out() uses same test= argument as the full model.")
lp("")

# ===========================================================================
# SECTION 2: Influence diagnostics
# ===========================================================================
lp("=== SECTION 2: INFLUENCE DIAGNOSTICS ===")
lp("Cross-validates js/stats/influence.js influenceDiagnostics()")
lp("inf <- influence(res); rstandard(res)")
lp("")

inf_obj  <- influence(res)
hat      <- inf_obj$inf$hat
stdResid <- rstandard(res)$z
cookD    <- inf_obj$inf$cook.d
DFBETA   <- as.numeric(inf_obj$dfbs$intrcpt)
DFFITS   <- inf_obj$inf$dffits
covRatio <- inf_obj$inf$cov.r
tau2_loo <- inf_obj$inf$tau2.del
deltaTau2 <- tau2_f - tau2_loo

# The flags are those of the app (metafor marks influential studies by other rules)
dffits_thresh   <- 3 * sqrt(1 / (k - 1))
outlier         <- abs(stdResid) > 2
influential     <- abs(DFBETA) > 1
highLeverage    <- hat > 2 / k
highCookD       <- cookD > 4 / k
highDffits      <- abs(DFFITS) > dffits_thresh
highCovRatio    <- covRatio > 1 + 1 / k | covRatio < 1 - 1 / k

lp("Thresholds (of the app):")
lp("  outlier:      |stdResid| > 2")
lp("  influential:  |DFBETA| > 1")
lp("  highLeverage: hat > 2/k = ", fmt(2/k))
lp("  highCookD:    cookD > 4/k = ", fmt(4/k))
lp("  highDffits:   |DFFITS| > 3*sqrt(1/(k-1)) = ", fmt(dffits_thresh))
lp("  highCovRatio: covRatio > 1+1/k = ", fmt(1 + 1/k), " or < 1-1/k = ", fmt(1 - 1/k))
lp("")

lp("--- CONTINUOUS DIAGNOSTICS ---")
hdr2 <- sprintf("%-12s  %8s  %8s  %8s  %8s  %8s  %8s  %8s  %8s",
                "Study", "hat", "stdResid", "cookD", "DFBETA", "DFFITS", "covRatio",
                "dTau2", "tau2_loo")
lp(hdr2)
lp(strrep("-", nchar(hdr2)))
for (i in seq_len(k)) {
  lp(sprintf("%-12s  %8s  %8s  %8s  %8s  %8s  %8s  %8s  %8s",
             as.character(labels[i]),
             fmt(hat[i]),
             fmt(stdResid[i]),
             fmt(cookD[i]),
             fmt(DFBETA[i]),
             fmt(DFFITS[i]),
             fmt(covRatio[i]),
             fmt(deltaTau2[i], 6),
             fmt(tau2_loo[i], 6)))
}
lp("")

lp("--- FLAGS ---")
hdr3 <- sprintf("%-12s  %9s  %11s  %12s  %9s  %10s  %12s",
                "Study", "outlier", "influential", "highLeverage", "highCookD",
                "highDffits", "highCovRatio")
lp(hdr3)
lp(strrep("-", nchar(hdr3)))
for (i in seq_len(k)) {
  lp(sprintf("%-12s  %9s  %11s  %12s  %9s  %10s  %12s",
             as.character(labels[i]),
             as.character(outlier[i]),
             as.character(influential[i]),
             as.character(highLeverage[i]),
             as.character(highCookD[i]),
             as.character(highDffits[i]),
             as.character(highCovRatio[i])))
}
lp("")
# ===========================================================================
# SECTION 3: Baujat coordinates
# ===========================================================================
lp("=== SECTION 3: BAUJAT COORDINATES ===")
lp("Cross-validates js/stats/influence.js baujat()")
lp("")
lp("res_fe <- rma(yi, vi, data=dat_esc, method='FE'); baujat(res_fe)")
lp("")

res_fe  <- rma(yi, vi, data = dat_esc, method = "FE")
FE_mu   <- as.numeric(coef(res_fe))
grDevices::pdf(NULL)   # baujat() draws the plot; only its numbers are wanted
bj      <- baujat(res_fe)
invisible(grDevices::dev.off())
bj      <- bj[order(bj$ids), ]
bj_x    <- bj$x
bj_infl <- bj$y
Q_total <- res_fe$QE

lp("FE_mu (pooled FE estimate):  ", fmt(FE_mu))
lp("Q_total:                     ", fmt(Q_total))
lp("")

hdr4 <- sprintf("%-12s  %10s  %12s  %8s  %8s",
                "Study", "x (Q contrib)", "influence", "yi", "vi")
lp(hdr4)
lp(strrep("-", nchar(hdr4)))
for (i in seq_len(k)) {
  lp(sprintf("%-12s  %10s  %12s  %8s  %8s",
             as.character(labels[i]),
             fmt(bj_x[i]),
             fmt(bj_infl[i]),
             fmt(dat_esc$yi[i]),
             fmt(dat_esc$vi[i])))
}
lp("")

# ===========================================================================
# SECTION 4: Cumulative meta-analysis (two orderings)
# ===========================================================================
lp("=== SECTION 4: CUMULATIVE META-ANALYSIS ===")
lp("Cross-validates js/stats/influence.js cumulativeMeta()")
lp("")

cumul_section <- function(ord, ord_label) {
  lp("--- Ordering: ", ord_label, " ---")
  lp("cum_res <- cumul(res, order = ", deparse(ord), ")")
  lp("")

  cum_res <- cumul(res, order = ord)  # inherits test= from the fitted res object
  ordered_labels <- labels[ord]

  hdr5 <- sprintf("%-4s  %-12s  %8s  %8s  %9s  %9s  %10s  %8s",
                  "k", "added", "estimate", "se", "ci.lb", "ci.ub", "tau2", "I2")
  lp(hdr5)
  lp(strrep("-", nchar(hdr5)))
  for (i in seq_len(k)) {
    lp(sprintf("%-4d  %-12s  %8s  %8s  %9s  %9s  %10s  %8s",
               i,
               as.character(ordered_labels[i]),
               fmt(cum_res$estimate[i]),
               fmt(cum_res$se[i]),
               fmt(cum_res$ci.lb[i]),
               fmt(cum_res$ci.ub[i]),
               fmt(cum_res$tau2[i], 6),
               fmt(cum_res$I2[i], 2)))
  }
  lp("")
}

# (a) Effect ascending: order(dat_esc$yi)
ord_effect_asc <- order(dat_esc$yi)
cumul_section(ord_effect_asc, "effect ascending (order(yi))")

# (b) Precision descending: order(dat_esc$vi) — most precise (smallest vi) first
ord_prec_desc <- order(dat_esc$vi)
cumul_section(ord_prec_desc, "precision descending (order(vi), smallest vi first)")

# ===========================================================================
# SECTION 5: BLUP
# ===========================================================================
lp("=== SECTION 5: BLUP ===")
lp("Cross-validates js/stats/influence.js blupMeta()")
lp("")

blup_mf <- blup(res)
tau2    <- tau2_f
lam     <- tau2 / (tau2 + dat_esc$vi)
ranef_mf <- ranef(res)

# blup() gives prediction intervals only; the app's interval is that of the BLUP: pred +/- quantile * se, with the quantile of the CI method
crit <- if (test_arg == "z") qnorm(0.975) else qt(0.975, k - 1)

lp("lb, ub: blup +/- ", fmt(crit), " * se")
lp("")
hdr6 <- sprintf("%-12s  %8s  %8s  %8s  %8s  %8s",
                "Study", "blup", "se", "lb", "ub", "ranef")
lp(hdr6)
lp(strrep("-", nchar(hdr6)))
for (i in seq_len(k)) {
  lp(sprintf("%-12s  %8s  %8s  %8s  %8s  %8s",
             as.character(labels[i]),
             fmt(blup_mf$pred[i]),
             fmt(blup_mf$se[i]),
             fmt(blup_mf$pred[i] - crit * blup_mf$se[i]),
             fmt(blup_mf$pred[i] + crit * blup_mf$se[i]),
             fmt(ranef_mf$pred[i])))
}
lp("")

lp("--- LAMBDA (shrinkage weights) ---")
hdr7 <- sprintf("%-12s  %8s  %8s", "Study", "lambda", "vi")
lp(hdr7)
lp(strrep("-", nchar(hdr7)))
for (i in seq_len(k)) {
  lp(sprintf("%-12s  %8s  %8s", as.character(labels[i]), fmt(lam[i]), fmt(dat_esc$vi[i])))
}
lp("")

# ===========================================================================
# SECTION 6: Known divergences
# ===========================================================================
lp("=== SECTION 6: KNOWN DIVERGENCES ===")
lp("All differences below are expected. None indicate computation errors.")
lp("")

lp("1. rstandard(), NOT rstudent")
lp("   The app's standardised residual is the internally standardised one of rstandard().")
lp("   influence() prints the externally standardised rstudent, which the app does not show.")
lp("")

lp("2. FLAGS")
lp("   The app marks studies by its own rules (Section 2); metafor's inf column uses others.")
lp("")

lp("3. DISPLAY PRECISION")
lp("   This script prints 4 decimal places; the app displays 3.")
lp("   Differences of 0.001 in displayed values may be rounding only.")
lp("")
lp("=== END OF RESULTS ===")

close(con)
message("Results written to: ", output_file)
