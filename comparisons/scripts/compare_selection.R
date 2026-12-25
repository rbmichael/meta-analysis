#!/usr/bin/env Rscript
# AUDIT_EXEMPT: cross-validation script — intentionally implements app formulas in R for comparison; "match app" comments are expected and do not indicate drift.
# compare_selection.R -- Cross-validate selection models, trim-fill, p-curve, p-uniform
#
# Usage:
#   Rscript comparisons/compare_selection.R
#   Rscript comparisons/compare_selection.R --type vevea
#   Rscript comparisons/compare_selection.R --type halfnorm
#   Rscript comparisons/compare_selection.R --type power
#   Rscript comparisons/compare_selection.R --type negexp
#   Rscript comparisons/compare_selection.R --type beta
#   Rscript comparisons/compare_selection.R --type trimfill
#   Rscript comparisons/compare_selection.R --type pcurve
#   Rscript comparisons/compare_selection.R --type puniform
#
# Arguments (all optional):
#   --type    Model type: vevea|halfnorm|power|negexp|beta|trimfill|pcurve|puniform|all
#             Default: all — runs all sections, output: results_SELECTION.txt
#   --input   CSV with yi, vi columns (default: selection_data.csv in script dir)
#   --output  Output file path (default: results_{TYPE}.txt in script dir)
#
# Output validates against:
#   js/stats/selection.js  — veveaHedges, halfNormalSelModel, powerSelModel,
#                            negexpSelModel, betaSelModel, pCurve, pUniform
#   js/stats/trimfill.js   — trimFill
#
# Dataset: BCG vaccine (Colditz et al. 1994, dat.bcg) log risk ratio, k=13 studies.
# Same data used in js/tests/benchmarks.js VH_BENCHMARKS, HN/PWR/NEG/BETA benchmarks.
# selection_data.csv contains this dataset for loading in the app.

suppressPackageStartupMessages(library(metafor))

# ---------------------------------------------------------------------------
# Script directory detection
# ---------------------------------------------------------------------------
initial_args <- commandArgs(trailingOnly = FALSE)
file_flag    <- grep("^--file=", initial_args, value = TRUE)
script_dir   <- if (length(file_flag) > 0) {
  dirname(normalizePath(sub("^--file=", "", file_flag)))
} else "."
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

type_arg <- get_arg("--type", "all")
valid_types <- c("vevea","halfnorm","power","negexp","beta","trimfill","pcurve","puniform","all")
if (!type_arg %in% valid_types)
  stop("--type must be one of: ", paste(valid_types, collapse = " "))

type_label <- switch(type_arg,
  vevea    = "VH",
  halfnorm = "HALFNORM",
  power    = "POWER",
  negexp   = "NEGEXP",
  beta     = "BETA",
  trimfill = "TRIMFILL",
  pcurve   = "PCURVE",
  puniform = "PUNIFORM",
  all      = "SELECTION"
)
default_input  <- file.path(data_dir, "selection_data.csv")
default_output <- file.path(results_dir, paste0("results_", type_label, ".txt"))
input_file     <- get_arg("--input",  default_input)
output_file    <- get_arg("--output", default_output)

run <- function(sec) type_arg == "all" || type_arg == sec

# ---------------------------------------------------------------------------
# Output helpers
# ---------------------------------------------------------------------------
con <- file(output_file, open = "wt")
on.exit(close(con), add = TRUE)

lp  <- function(...) cat(paste0(...), "\n", file = con, sep = "")
fmt <- function(x, d = 4) {
  if (length(x) > 1) return(sapply(x, fmt, d = d))
  if (is.na(x) || !is.finite(x)) return("NA")
  formatC(round(x, d), format = "f", digits = d)
}
fmt_p <- function(p) {
  if (is.na(p) || !is.finite(p)) return("NA")
  if (p < 0.0001) "< 0.0001" else fmt(p, 4)
}
si <- function(x) as.character(as.integer(x))

# ---------------------------------------------------------------------------
# Dataset — BCG vaccine log risk ratio, 13 studies (Colditz et al. 1994)
# Identical to js/tests/benchmarks.js VH_BENCHMARKS[0..1] and HN/PWR/NEG/BETA benchmarks.
# ---------------------------------------------------------------------------
dat <- read.csv(input_file, stringsAsFactors = FALSE)
dat$yi <- as.numeric(dat$yi)
dat$vi <- as.numeric(dat$vi)
k  <- nrow(dat)
se <- sqrt(dat$vi)

# Base models used by selection-model sections
res_ml <- rma(yi, vi, method = "ML", data = dat)
res_dl <- rma(yi, vi, method = "DL", data = dat)

# Synthetic one-sided dataset (VH-C, from generate.R / js/tests/benchmarks.js VH_BENCHMARKS[2])
syn_yi <- c( 0.82, 1.10, 0.93, 0.70, 1.20, 0.55, 0.65, 0.90, 0.48, 0.40,
             0.30, 0.20, 0.10, 0.05, 0.15,-0.10,-0.20, 0.00,-0.15, 0.08)
syn_vi <- c( 0.04, 0.05, 0.04, 0.06, 0.04, 0.08, 0.09, 0.08, 0.10, 0.12,
             0.15, 0.20, 0.25, 0.30, 0.20, 0.25, 0.30, 0.35, 0.25, 0.30)
res_syn_ml <- rma(syn_yi, syn_vi, method = "ML")

# Half-normal, negative exponential and beta: metafor's default tolerance for the integrals (1.2e-4) is too coarse for 4 decimals
precise <- list(optimizer = "nlminb", intCtrl = list(subdivisions = 1000, rel.tol = 1e-9))

# Wrap selmodel() to silence warnings and catch errors
safe_sel <- function(expr) {
  tryCatch(
    withCallingHandlers(eval(expr),
      warning = function(w) invokeRestart("muffleWarning")),
    error = function(e) list(error = conditionMessage(e))
  )
}

# Helper: print a selmodel result
print_sel_result <- function(sel, label, steps = NULL, alt = NULL, note = NULL) {
  if (!is.null(note)) { lp("NOTE: ", note); lp("") }
  if (!is.null(steps)) lp("steps: [", paste(steps, collapse = ", "), "]  alternative: ", alt)

  if (!is.null(sel$error)) {
    lp("ERROR: ", sel$error); lp(""); return(invisible(NULL))
  }

  delta <- round(as.numeric(sel$delta), 8)
  lp("mu:       ", fmt(as.numeric(sel$b)))
  lp("se:       ", fmt(as.numeric(sel$se)))
  lp("tau2:     ", fmt(sel$tau2))
  lp("delta:    [", paste(fmt(delta), collapse = ", "), "]")
  lp("LRT:      ", fmt(as.numeric(sel$LRT)))
  lp("LRTdf:    ", si(sel$LRTdf))
  lp("LRTp:     ", fmt_p(as.numeric(sel$LRTp)))
  lp("LL_sel (R): ", fmt(as.numeric(sel$ll), 6))
  lp("LL_unsel (R): ", fmt(as.numeric(sel$ll0), 6))
  lp("")
}

# ---------------------------------------------------------------------------
# Header
# ---------------------------------------------------------------------------
lp("=== SELECTION MODEL CROSS-VALIDATION RESULTS ===")
lp("Script:    compare_selection.R")
lp("Input:     ", basename(input_file))
lp("Type:      ", type_arg)
lp("Generated: ", format(Sys.time(), "%Y-%m-%d %H:%M:%S"))
lp("")
lp("Dataset: BCG vaccine (Colditz et al. 1994), log risk ratio scale, k=", si(k), " studies.")
lp("Cross-validates js/stats/selection.js and js/stats/trimfill.js.")
lp("")

# ===========================================================================
# SECTION 1: VEVEA-HEDGES STEP FUNCTION SELECTION MODEL
# ===========================================================================
if (run("vevea")) {
  lp("=== SECTION 1: VEVEA-HEDGES STEP FUNCTION SELECTION MODEL ===")
  lp("(Cross-validates js/stats/selection.js veveaHedges — VH_BENCHMARKS)")
  lp("Base model: rma(yi, vi, method='ML', data=dat)")
  lp("selmodel(res_ml, type='stepfun', alternative=..., steps=...)")
  lp("")

  # --- Unselected baseline (shared across VH-A, VH-B) ---
  lp("--- UNSELECTED BASELINE (method=ML) ---")
  lp("RE (mu):   ", fmt(as.numeric(res_ml$b)))
  lp("SE:        ", fmt(as.numeric(res_ml$se)))
  lp("tau2:      ", fmt(res_ml$tau2))
  lp("")

  # --- VH-A: BCG OR, two-sided, 5 steps [0.025, 0.10, 0.25, 0.50, 1.0] ---
  lp("--- VH-A: two-sided, 5 steps [0.025, 0.10, 0.25, 0.50, 1.0] ---")
  lp("(Cross-validates VH_BENCHMARKS[0] / generate.R block 45)")
  steps_a <- c(0.025, 0.10, 0.25, 0.50, 1.0)
  sel_a   <- safe_sel(quote(selmodel(res_ml, type = "stepfun",
                                     alternative = "two.sided", steps = steps_a)))
  print_sel_result(sel_a, "VH-A", steps_a, "two.sided")

  # --- VH-B: BCG OR, two-sided, 3 steps [0.05, 0.50, 1.0] ---
  lp("--- VH-B: two-sided, 3 steps [0.05, 0.50, 1.0] ---")
  lp("(Cross-validates VH_BENCHMARKS[1] / generate.R block 46)")
  steps_b <- c(0.05, 0.50, 1.0)
  sel_b   <- safe_sel(quote(selmodel(res_ml, type = "stepfun",
                                     alternative = "two.sided", steps = steps_b)))
  print_sel_result(sel_b, "VH-B", steps_b, "two.sided")

  # --- VH-C: Synthetic, one-sided, 4 steps [0.025, 0.10, 0.50, 1.0] ---
  lp("--- VH-C: Synthetic, one-sided, 4 steps [0.025, 0.10, 0.50, 1.0] ---")
  lp("(Cross-validates VH_BENCHMARKS[2] / generate.R block 47)")
  steps_c   <- c(0.025, 0.10, 0.50, 1.0)
  sel_c_out <- capture.output(
    sel_c <- safe_sel(quote(selmodel(res_syn_ml, type = "stepfun",
                                     alternative = "greater", steps = steps_c)))
  )
  print_sel_result(sel_c, "VH-C", steps_c, "greater")
}

# ===========================================================================
# SECTION 2: HALF-NORMAL SELECTION MODEL
# ===========================================================================
if (run("halfnorm")) {
  lp("=== SECTION 2: HALF-NORMAL SELECTION MODEL ===")
  lp("(Cross-validates js/stats/selection.js halfNormalSelModel — HALFNORM_BENCHMARKS)")
  lp("w(p; δ) = exp(−δ · p²),  δ ≥ 0")
  lp("selmodel(res_ml, type='halfnorm', alternative='two.sided')")
  lp("")

  lp("--- HN-1: BCG, two-sided ---")
  lp("(Cross-validates HALFNORM_BENCHMARKS[0] / generate.R block HN-1)")
  sel_hn <- safe_sel(quote(selmodel(res_ml, type = "halfnorm",
                                    alternative = "two.sided", control = precise)))
  print_sel_result(sel_hn, "HN-1")
}

# ===========================================================================
# SECTION 3: POWER SELECTION MODEL
# ===========================================================================
if (run("power")) {
  lp("=== SECTION 3: POWER SELECTION MODEL ===")
  lp("(Cross-validates js/stats/selection.js powerSelModel — POWER_BENCHMARKS)")
  lp("w(p; δ) = (1 − p)^δ,  δ ≥ 0")
  lp("selmodel(res_ml, type='power', alternative='two.sided')")
  lp("")

  lp("--- PWR-1: BCG, two-sided ---")
  lp("(Cross-validates POWER_BENCHMARKS[0] / generate.R block PWR-1)")
  sel_pwr <- safe_sel(quote(selmodel(res_ml, type = "power",
                                     alternative = "two.sided")))
  print_sel_result(sel_pwr, "PWR-1")
}

# ===========================================================================
# SECTION 4: NEGATIVE EXPONENTIAL SELECTION MODEL
# ===========================================================================
if (run("negexp")) {
  lp("=== SECTION 4: NEGATIVE EXPONENTIAL SELECTION MODEL ===")
  lp("(Cross-validates js/stats/selection.js negexpSelModel — NEGEXP_BENCHMARKS)")
  lp("w(p; δ) = exp(−δ · p),  δ ≥ 0")
  lp("selmodel(res_ml, type='negexp', alternative='two.sided')")
  lp("")

  lp("--- NEG-1: BCG, two-sided ---")
  lp("(Cross-validates NEGEXP_BENCHMARKS[0] / generate.R block NEG-1)")
  sel_neg <- safe_sel(quote(selmodel(res_ml, type = "negexp",
                                     alternative = "two.sided", control = precise)))
  print_sel_result(sel_neg, "NEG-1")
}

# ===========================================================================
# SECTION 5: BETA SELECTION MODEL
# ===========================================================================
if (run("beta")) {
  lp("=== SECTION 5: BETA SELECTION MODEL ===")
  lp("(Cross-validates js/stats/selection.js betaSelModel — BETA_BENCHMARKS)")
  lp("w(p; a, b) = p^(a−1) · (1−p)^(b−1),  a > 0, b > 0")
  lp("selmodel(res_ml, type='beta', alternative='two.sided')")
  lp("")

  lp("--- BETA-1: BCG, two-sided ---")
  lp("(Cross-validates BETA_BENCHMARKS[0] / generate.R block BETA-1)")

  sel_beta <- safe_sel(quote(selmodel(res_ml, type = "beta",
                                      alternative = "two.sided", control = precise)))

  if (!is.null(sel_beta$error)) {
    lp("ERROR: ", sel_beta$error); lp("")
  } else {
    ab <- round(as.numeric(sel_beta$delta), 8)
    lp("mu:       ", fmt(as.numeric(sel_beta$b)))
    lp("se:       ", fmt(as.numeric(sel_beta$se)))
    lp("tau2:     ", fmt(sel_beta$tau2))
    lp("a:        ", fmt(ab[1]))
    lp("b:        ", fmt(ab[2]))
    lp("LRT:      ", fmt(as.numeric(sel_beta$LRT)))
    lp("LRTdf:    ", si(sel_beta$LRTdf))
    lp("LRTp:     ", fmt_p(as.numeric(sel_beta$LRTp)))
    lp("LL_sel (R): ", fmt(as.numeric(logLik(sel_beta)), 6))
    lp("LL_unsel (R): ", fmt(as.numeric(logLik(res_ml)), 6))
    lp("")
  }
}

# ===========================================================================
# SECTION 6: TRIM-AND-FILL
# ===========================================================================
if (run("trimfill")) {
  lp("=== SECTION 6: TRIM-AND-FILL ===")
  lp("(Cross-validates js/stats/trimfill.js trimFill)")
  lp("Duval & Tweedie (2000) iterative rank-based imputation.")
  lp("Base model: rma(yi, vi, method='DL', data=dat)")
  lp("")

  do_tf <- function(estimator) {
    lp("--- Estimator: ", estimator, " ---")
    tf <- tryCatch(
      trimfill(res_dl, estimator = estimator),
      error = function(e) list(error = conditionMessage(e))
    )
    if (!is.null(tf$error)) {
      lp("ERROR: ", tf$error); lp(""); return(invisible(NULL))
    }

    k0 <- tf$k0
    adj_mu  <- as.numeric(coef(tf))
    adj_se  <- as.numeric(tf$se)
    adj_tau2 <- tf$tau2
    adj_ci_lo <- adj_mu - qnorm(0.975) * adj_se
    adj_ci_hi <- adj_mu + qnorm(0.975) * adj_se

    lp("k0 (imputed studies): ", si(k0))
    lp("Side:                 ", tf$side)
    lp("Adjusted mu:          ", fmt(adj_mu))
    lp("Adjusted SE:          ", fmt(adj_se))
    lp("Adjusted CI:          [", fmt(adj_ci_lo), ", ", fmt(adj_ci_hi), "]")
    lp("Adjusted tau2:        ", fmt(adj_tau2))
    lp("")

    if (k0 > 0) {
      lp("--- Imputed studies (filled) ---")
      lp("(App trimFill() returns these; caller combines with originals)")
      filled_yi <- tf$yi[(k+1):(k+k0)]
      filled_vi <- tf$vi[(k+1):(k+k0)]
      for (i in seq_len(k0)) {
        lp("  filled[", i, "]  yi=", fmt(filled_yi[i]), "  vi=", fmt(filled_vi[i]))
      }
      lp("")
    }
  }

  lp("Unadjusted RE (DL):")
  lp("  mu:   ", fmt(as.numeric(res_dl$b)))
  lp("  tau2: ", fmt(res_dl$tau2))
  lp("")

  do_tf("L0")
  do_tf("R0")
  do_tf("Q0")
}

# ===========================================================================
# SECTION 7: P-CURVE
# ===========================================================================
print_all <- function(r) for (n in names(r)) lp("  ", formatC(n, width = -16), if (is.numeric(r[[n]])) format(r[[n]], digits = 6) else r[[n]])

if (run("pcurve")) {
  source(file.path(script_dir, "..", "..", "scripts", "pcurve.R"))
  lp("=== SECTION 7: P-CURVE ===")
  lp("(Cross-validates js/stats/selection.js pCurve)")
  lp("Reference: scripts/pcurve.R, which reproduces the p-curve printed by Simmons & Simonsohn (2017).")
  lp("")
  print_all(pcurve_z(dat$yi, dat$vi))
  lp("")
}

# ===========================================================================
# SECTION 8: P-UNIFORM
# ===========================================================================
if (run("puniform")) {
  source(file.path(script_dir, "..", "..", "scripts", "puniform_tight.R"))
  lp("=== SECTION 8: P-UNIFORM ===")
  lp("(Cross-validates js/stats/selection.js pUniform)")
  lp("Reference: the authors' R package puniform, method \"P\", side = direction of the fixed-effect estimate (fe).")
  lp("")
  print_all(puniform_ref(dat$yi, dat$vi))
  lp("")
}

# ===========================================================================
# KNOWN DIVERGENCES
# ===========================================================================
lp("=== KNOWN DIVERGENCES ===")
lp("All differences below are expected. None indicate computation errors.")
lp("")

lp("1. VH-C, BETWEEN-STUDY VARIANCE AT 0")
lp("   metafor stops just above tau2 = 0 (1e-5), the app at 0. So the app has the slightly higher")
lp("   log-likelihood (-4.6670 and -4.6678) and other third decimals: mu 0.9201 (metafor 0.9194),")
lp("   se 0.0845 (0.0842), the largest weight 88.67 (87.41), LRT 13.875 (13.873).")
lp("")

lp("2. POWER MODEL, METAFOR'S INTEGRALS")
lp("   With this data there is no selection (delta = 0). integrate() can miss a dip of the")
lp("   function at 0, so that metafor's se (0.1879 here) depends on its tolerance. An own")
lp("   calculation in R gives 0.1878, the app 0.1877. delta and the selected log-likelihood are")
lp("   off for the same reason: the app has delta = 0 and the unselected log-likelihood.")
lp("")

lp("3. TOLERANCE OF THE OTHER CONTINUOUS MODELS")
lp("   The half-normal, negative exponential and beta models are fitted here with a tighter")
lp("   tolerance for the integrals than metafor's default, with which the se of the beta")
lp("   model is 0.153 instead of 0.310 (docs/benchmark-data.md, F-33). The last decimal of")
lp("   b (beta) can still differ.")
lp("")

lp("4. DISPLAY PRECISION")
lp("   This script prints 4 decimal places; app displays 3.")
lp("")

lp("5. P-CURVE AND P-UNIFORM: NO METAFOR EQUIVALENT")
lp("   metafor's selmodel types pcurve and puni are different models. No difference from the app is expected.")
lp("")

lp("6. TRIM-AND-FILL, THE SIDE")
lp("   Both take the side from the slope of the effects on sqrt(vi). metafor fits that regression")
lp("   with the tau2 estimator of the model, the app with the weights 1/vi. The sides, and then")
lp("   all results of trim-and-fill, can differ. For this data they are the same.")
lp("")

lp("=== END OF RESULTS ===")

message("Written: ", output_file)
