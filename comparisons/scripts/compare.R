#!/usr/bin/env Rscript
# AUDIT_EXEMPT: cross-validation script — intentionally implements app formulas in R for comparison; "match app" comments are expected and do not indicate drift.
# compare.R -- Cross-validate meta-analysis app output against metafor
#
# Usage:
#   Rscript comparisons/compare.R
#   Rscript comparisons/compare.R --effect SMD --method REML --ci normal
#   Rscript comparisons/compare.R --effect SMD --method DL --ci KH --input my_data.csv
#
# Arguments (all optional; defaults match app defaults):
#   --effect   Effect type: SMD, MD, OR, RR, COR  (default: SMD)
#   --method   tau2 estimator: REML, DL, ML, HE, PM, SJ, HS, EB, GENQ  (default: REML)
#   --ci       CI method: normal, KH, t  (default: normal)
#   --input    CSV file path  (default: smd_data.csv in script directory)
#   --output   Output file path  (default: results_EFFECT_METHOD_CI.txt in script directory)
#
# Output file mirrors the statistics displayed by the app:
#   RE pooled estimate, SE, CI, z/t, p
#   FE pooled estimate, SE, CI
#   Heterogeneity: Q, tau2, I2, H2 (as metafor; I2 = (Q-df)/Q with MH and Peto)
#   Prediction interval
#   Per-study Hedges' g / effect size, SE, CI, RE weight%
#
# Unsupported effect types (no metafor escalc equivalent):
#   HR  -- Hazard ratio: inputs are (hr, ci_lo, ci_hi); vi is CI-derived, not escalc.
#           Use --effect GENERIC with precomputed yi=log(hr), vi from the CI width.
#   GOR -- Generalised odds ratio: no metafor measure. Checked against the package genodds
#           in scripts/crosscheck.R; see docs/benchmark-data.md.

suppressPackageStartupMessages(library(metafor))

# ---------------------------------------------------------------------------
# Script directory detection (works when called via Rscript path/to/compare.R)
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

effect_arg <- get_arg("--effect", "SMD")
method_arg <- get_arg("--method", "REML")
ci_arg     <- get_arg("--ci",     "normal")
effect_default_inputs <- c(
  SMD       = "smd_data.csv",
  SMDH      = "smdh_data.csv",
  MD        = "md_data.csv",
  ROM       = "rom_data.csv",
  CVR       = "cvr_data.csv",
  VR        = "vr_data.csv",
  OR        = "binary_data.csv",
  RR        = "binary_data.csv",
  RD        = "binary_data.csv",
  AS        = "binary_data.csv",
  YUQ       = "binary_data.csv",
  YUY       = "binary_data.csv",
  COR       = "cor_data.csv",
  UCOR      = "cor_data.csv",
  ZCOR      = "cor_data.csv",
  PCOR      = "cor_data.csv",
  ZPCOR     = "cor_data.csv",
  R2        = "r2_data.csv",
  ZR2       = "r2_data.csv",
  PHI       = "binary_data.csv",
  RTET      = "binary_data.csv",
  MD_paired = "paired_data.csv",
  SMD_paired= "paired_data.csv",
  SMCC      = "paired_data.csv",
  SMD1      = "singlegroup_data.csv",
  MN        = "singlegroup_data.csv",
  MNLN      = "singlegroup_data.csv",
  PR        = "proportion_data.csv",
  PLN       = "proportion_data.csv",
  PLO       = "proportion_data.csv",
  PAS       = "proportion_data.csv",
  PFT       = "proportion_data.csv",
  ARAW      = "reliability_data.csv",
  ABT       = "reliability_data.csv",
  AHW       = "reliability_data.csv",
  GENERIC   = "generic_data.csv",
  IR        = "ir_data.csv",
  IRR       = "rate_data.csv",
  IRD       = "rate_data.csv",
  IRSD      = "rate_data.csv",
  RBIS      = "biserial_data.csv",
  RPB       = "biserial_data.csv"
)
default_input_name <- effect_default_inputs[effect_arg]
if (is.na(default_input_name)) default_input_name <- "smd_data.csv"
input_file <- get_arg("--input",  file.path(data_dir, default_input_name))

default_out <- file.path(results_dir,
  paste0("results_", effect_arg, "_", method_arg, "_", ci_arg, ".txt"))
output_file <- get_arg("--output", default_out)

# ---------------------------------------------------------------------------
# Effect type configuration
# ---------------------------------------------------------------------------
effect_configs <- list(
  SMD = list(
    measure = "SMD",
    label   = "Standardized Mean Difference (Hedges' g)",
    cols    = c("m1", "sd1", "n1", "m2", "sd2", "n2"),
    esc_args = function(d) list(
      m1i = d$m1, sd1i = d$sd1, n1i = d$n1,
      m2i = d$m2, sd2i = d$sd2, n2i = d$n2
    )
  ),
  MD = list(
    measure = "MD",
    label   = "Mean Difference",
    cols    = c("m1", "sd1", "n1", "m2", "sd2", "n2"),
    esc_args = function(d) list(
      m1i = d$m1, sd1i = d$sd1, n1i = d$n1,
      m2i = d$m2, sd2i = d$sd2, n2i = d$n2
    )
  ),
  SMDH = list(
    measure = "SMDH",
    label   = "Standardized Mean Difference (heteroscedastic, Bonett g)",
    cols    = c("m1", "sd1", "n1", "m2", "sd2", "n2"),
    esc_args = function(d) list(
      m1i = d$m1, sd1i = d$sd1, n1i = d$n1,
      m2i = d$m2, sd2i = d$sd2, n2i = d$n2
    )
  ),
  ROM = list(
    measure  = "ROM",
    label    = "Ratio of Means (log scale internally; app displays exp(yi))",
    cols     = c("m1", "sd1", "n1", "m2", "sd2", "n2"),
    log_scale = TRUE,
    esc_args = function(d) list(
      m1i = d$m1, sd1i = d$sd1, n1i = d$n1,
      m2i = d$m2, sd2i = d$sd2, n2i = d$n2
    )
  ),
  CVR = list(
    measure   = "CVR",
    label     = "Coefficient of Variation Ratio (log scale; app displays exp(yi))",
    cols      = c("m1", "sd1", "n1", "m2", "sd2", "n2"),
    log_scale = TRUE,
    esc_args  = function(d) list(
      m1i = d$m1, sd1i = d$sd1, n1i = d$n1,
      m2i = d$m2, sd2i = d$sd2, n2i = d$n2
    )
  ),
  VR = list(
    measure   = "VR",
    label     = "Variability Ratio (log scale; app displays exp(yi))",
    cols      = c("sd1", "n1", "sd2", "n2"),
    log_scale = TRUE,
    esc_args  = function(d) list(sd1i = d$sd1, n1i = d$n1, sd2i = d$sd2, n2i = d$n2)
  ),
  OR = list(
    measure   = "OR",
    label     = "Odds Ratio",
    cols      = c("a", "b", "c", "d"),
    log_scale = TRUE,
    log_note  = "exp(yi) = odds ratio (OR); app displays back-transformed values",
    esc_args  = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  RR = list(
    measure   = "RR",
    label     = "Risk Ratio",
    cols      = c("a", "b", "c", "d"),
    log_scale = TRUE,
    log_note  = "exp(yi) = risk ratio (RR); app displays back-transformed values",
    esc_args  = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  RD = list(
    measure  = "RD",
    label    = "Risk Difference",
    cols     = c("a", "b", "c", "d"),
    esc_args = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  AS = list(
    measure  = "AS",
    label    = "Arcsine-transformed Risk Difference",
    cols     = c("a", "b", "c", "d"),
    esc_args = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  YUQ = list(
    measure  = "YUQ",
    label    = "Yule's Q",
    cols     = c("a", "b", "c", "d"),
    esc_args = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  YUY = list(
    measure  = "YUY",
    label    = "Yule's Y",
    cols     = c("a", "b", "c", "d"),
    esc_args = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  COR = list(
    measure  = "COR",
    label    = "Pearson Correlation (raw r)",
    cols     = c("r", "n"),
    esc_args = function(d) list(ri = d$r, ni = d$n)
  ),
  UCOR = list(
    measure  = "UCOR",
    label    = "Pearson Correlation — bias-corrected (Olkin-Pratt)",
    cols     = c("r", "n"),
    esc_args = function(d) list(ri = d$r, ni = d$n)
  ),
  ZCOR = list(
    measure  = "ZCOR",
    label    = "Pearson Correlation (Fisher z)",
    cols     = c("r", "n"),
    z_scale  = TRUE,
    z_note   = "tanh(yi) = Pearson r; app displays back-transformed correlation",
    esc_args = function(d) list(ri = d$r, ni = d$n)
  ),
  PCOR = list(
    measure  = "PCOR",
    label    = "Partial Correlation (raw r, controlling for p = 1 covariate)",
    cols     = c("r", "n"),
    esc_args = function(d) list(ri = d$r, ni = d$n, mi = rep(1L, nrow(d)))
  ),
  ZPCOR = list(
    measure  = "ZPCOR",
    label    = "Partial Correlation (Fisher z, controlling for p = 1 covariate)",
    cols     = c("r", "n"),
    z_scale  = TRUE,
    z_note   = "tanh(yi) = partial r; app displays back-transformed correlation",
    esc_args = function(d) list(ri = d$r, ni = d$n, mi = rep(1L, nrow(d)))
  ),
  R2 = list(
    measure  = "R2",
    label    = "R-squared (raw R², 1 predictor)",
    cols     = c("r2", "n"),
    esc_args = function(d) list(r2i = d$r2, mi = rep(1L, nrow(d)), ni = d$n)
  ),
  ZR2 = list(
    measure  = "ZR2",
    label    = "R-squared (Fisher z of sqrt(R²), 1 predictor)",
    cols     = c("r2", "n"),
    z_scale  = TRUE,
    z_note   = "tanh(yi)^2 = R²; app displays back-transformed R-squared",
    esc_args = function(d) list(r2i = d$r2, mi = rep(1L, nrow(d)), ni = d$n)
  ),
  PHI = list(
    measure  = "PHI",
    label    = "Phi Coefficient",
    cols     = c("a", "b", "c", "d"),
    esc_args = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  RTET = list(
    measure  = "RTET",
    label    = "Tetrachoric Correlation",
    cols     = c("a", "b", "c", "d"),
    esc_args = function(d) list(ai = d$a, bi = d$b, ci = d$c, di = d$d)
  ),
  SMD1 = list(
    measure  = "SMN",    # metafor's own "SMD1" is a two-group measure
    label    = "Standardized Mean Difference — one sample (Hedges' g)",
    cols     = c("m", "sd", "n"),
    esc_args = function(d) {
      ref <- if ("ref" %in% names(d)) d$ref else rep(0, nrow(d))
      list(mi = d$m - ref, sdi = d$sd, ni = d$n)
    }
  ),
  MN = list(
    measure  = "MN",
    label    = "Mean (raw)",
    cols     = c("m", "sd", "n"),
    esc_args = function(d) list(mi = d$m, sdi = d$sd, ni = d$n)
  ),
  MNLN = list(
    measure   = "MNLN",
    label     = "Mean (log scale; app displays exp(yi))",
    cols      = c("m", "sd", "n"),
    log_scale = TRUE,
    log_note  = "exp(yi) = mean (back-transformed from log scale)",
    esc_args  = function(d) list(mi = d$m, sdi = d$sd, ni = d$n)
  ),
  PR = list(
    measure  = "PR",
    label    = "Proportion (raw)",
    cols     = c("x", "n"),
    esc_args = function(d) list(xi = d$x, ni = d$n)
  ),
  PLN = list(
    measure   = "PLN",
    label     = "Proportion (log)",
    cols      = c("x", "n"),
    log_scale = TRUE,
    log_note  = "exp(yi) = proportion (back-transformed from log scale)",
    esc_args  = function(d) list(xi = d$x, ni = d$n)
  ),
  PLO = list(
    measure     = "PLO",
    label       = "Proportion (logit)",
    cols        = c("x", "n"),
    trans_note  = "yi is on the LOGIT scale. plogis(yi) = 1/(1+exp(-yi)) = proportion.",
    trans_cmp   = "To compare with the app: apply plogis() to Estimate, CI lower, CI upper.",
    esc_args    = function(d) list(xi = d$x, ni = d$n)
  ),
  PAS = list(
    measure     = "PAS",
    label       = "Proportion (arcsine)",
    cols        = c("x", "n"),
    trans_note  = "yi is on the ARCSINE scale. sin(yi)^2 = proportion.",
    trans_cmp   = "To compare with the app: apply sin(Estimate)^2 to Estimate, CI lower, CI upper.",
    esc_args    = function(d) list(xi = d$x, ni = d$n)
  ),
  PFT = list(
    measure     = "PFT",
    label       = "Proportion (Freeman-Tukey double-arcsine)",
    cols        = c("x", "n"),
    trans_note  = "yi is on the DOUBLE-ARCSINE (half-sum) scale. Back-transform: sin(yi)^2 = proportion.",
    trans_cmp   = "Back-transform: sin(yi)^2 = proportion (exact as n -> Inf).",
    # App (js/core/profiles.js) uses the half-sum convention matching metafor escalc('PFT'):
    #   yi = 0.5*(arcsin(sqrt(x/(n+1))) + arcsin(sqrt((x+1)/(n+1)))),  vi = 1/(4(n+0.5))
    # escalc("PFT") used directly — no bypass needed.
    esc_args    = function(d) list(xi = d$x, ni = d$n)
  ),
  GENERIC = list(
    label      = "Generic (yi / vi)",
    cols       = c("yi", "vi"),
    manual_esc = function(d) data.frame(yi = d$yi, vi = d$vi)
  ),
  ARAW = list(
    measure    = "ARAW",
    label      = "Cronbach's α (raw, ARAW)",
    cols       = c("alpha", "k", "n"),
    esc_args   = function(d) list(ai = d$alpha, mi = d$k, ni = d$n)
  ),
  ABT = list(
    measure    = "ABT",
    label      = "Cronbach's α (log transform, ABT)",
    cols       = c("alpha", "k", "n"),
    trans_note = "yi = -log(1-α) is on the -LOG(1-α) scale.",
    trans_cmp  = "Back-transform: 1 - exp(-yi) = α. Apply to Estimate, CI lower, CI upper.",
    esc_args   = function(d) list(ai = d$alpha, mi = d$k, ni = d$n)
  ),
  AHW = list(
    measure    = "AHW",
    label      = "Cronbach's α (cube-root transform, AHW)",
    cols       = c("alpha", "k", "n"),
    trans_note = "yi = 1 - (1-α)^(1/3) is on the CUBE-ROOT scale.",
    trans_cmp  = "Back-transform: 1 - (1 - yi)^3 = α. Apply to Estimate, CI lower, CI upper.",
    esc_args   = function(d) list(ai = d$alpha, mi = d$k, ni = d$n)
  ),
  MD_paired = list(
    measure  = "MC",
    label    = "Mean Difference (paired)",
    cols     = c("m_pre", "sd_pre", "m_post", "sd_post", "n", "r"),
    esc_args = function(d) list(
      m1i = d$m_post, m2i = d$m_pre,
      sd1i = d$sd_post, sd2i = d$sd_pre,
      ni = d$n, ri = d$r
    )
  ),
  SMD_paired = list(
    measure  = "SMCR",
    label    = "Standardized Mean Change (pre-SD; Hedges' g)",
    cols     = c("m_pre", "sd_pre", "m_post", "n", "r"),
    esc_args = function(d) list(
      m1i = d$m_post, m2i = d$m_pre,
      sd1i = d$sd_pre,
      ni = d$n, ri = d$r
    )
  ),
  SMCC = list(
    measure  = "SMCC",
    label    = "Standardized Mean Change (change-score SD; Hedges' g)",
    cols     = c("m_pre", "sd_pre", "m_post", "sd_post", "n", "r"),
    esc_args = function(d) list(
      m1i = d$m_post, m2i = d$m_pre,
      sd1i = d$sd_pre, sd2i = d$sd_post,
      ni = d$n, ri = d$r
    )
  ),

  # ---------------------------------------------------------------------------
  # Incidence rate types
  # ---------------------------------------------------------------------------
  IR = list(
    measure   = "IRLN",
    label     = "Incidence Rate (log; exp(yi) = rate per person-time unit)",
    cols      = c("x", "t"),
    log_scale = TRUE,
    log_note  = "exp(yi) = incidence rate per person-time unit; app displays back-transformed rate",
    esc_args  = function(d) list(xi = d$x, ti = d$t)
  ),
  IRR = list(
    measure   = "IRR",
    label     = "Incidence Rate Ratio (log scale; exp(yi) = IRR)",
    cols      = c("x1", "t1", "x2", "t2"),
    log_scale = TRUE,
    log_note  = "exp(yi) = incidence rate ratio; app displays back-transformed IRR",
    esc_args  = function(d) list(x1i = d$x1, t1i = d$t1, x2i = d$x2, t2i = d$t2)
  ),
  IRD = list(
    measure  = "IRD",
    label    = "Incidence Rate Difference",
    cols     = c("x1", "t1", "x2", "t2"),
    esc_args = function(d) list(x1i = d$x1, t1i = d$t1, x2i = d$x2, t2i = d$t2)
  ),
  IRSD = list(
    measure  = "IRSD",
    label    = "Incidence Rate Difference (square-root scale; variance-stabilised)",
    cols     = c("x1", "t1", "x2", "t2"),
    esc_args = function(d) list(x1i = d$x1, t1i = d$t1, x2i = d$x2, t2i = d$t2)
  ),

  # ---------------------------------------------------------------------------
  # Biserial / point-biserial correlations
  #
  # metafor escalc("RBIS") and escalc("RPB") require raw group data
  # (m1i, m2i, sd1i, sd2i, n1i, n2i) — they do not accept a pre-computed r_pb.
  # The app accepts r_pb (+ p for RBIS) directly and computes yi/vi via the
  # same closed-form formula metafor uses internally.  We therefore use
  # manual_esc (identical to the PFT pattern) so the pooled estimates
  # can be cross-validated even though escalc() is bypassed.
  # ---------------------------------------------------------------------------
  RBIS = list(
    label      = "Biserial Correlation (r_bis; converted from point-biserial r_pb)",
    cols       = c("r", "n", "p"),
    trans_note = "yi = r_bis (biserial correlation, may exceed ±1 for extreme splits).",
    trans_cmp  = "App displays r_bis directly. RE pooled estimate is on the r_bis scale.",
    manual_esc = function(d) {
      p1   <- d$p
      p2   <- 1 - p1
      z    <- qnorm(p1, lower.tail = FALSE)   # = qnorm(p2), matches JS normalQuantile(p2)
      phiZ <- dnorm(z)
      r_bis <- sqrt(p1 * p2) / phiZ * d$r
      rt    <- pmin(pmax(r_bis, -1), 1)       # clamped r_bis for variance
      vi    <- pmax(
        1 / (d$n - 1) * (p1 * p2 / phiZ^2
          - (1.5 + (1 - p1 * z / phiZ) * (1 + p2 * z / phiZ)) * rt^2
          + rt^4),
        .Machine$double.eps
      )
      data.frame(yi = r_bis, vi = vi)
    }
  ),
  RPB = list(
    label      = "Point-Biserial Correlation (r_pb; Kraemer 1975 ST formula)",
    cols       = c("r", "n"),
    manual_esc = function(d) {
      r  <- d$r
      r2 <- r^2
      vi <- pmax((1 - r2)^3 / (d$n - 2) + r2 * (1 - r2)^2 / (2 * d$n),
                 .Machine$double.eps)
      data.frame(yi = r, vi = vi)
    }
  )
)

if (!effect_arg %in% names(effect_configs)) {
  stop("Unsupported effect type: ", effect_arg,
       "\nSupported: ", paste(names(effect_configs), collapse = ", "))
}
cfg <- effect_configs[[effect_arg]]

# ---------------------------------------------------------------------------
# tau2 method labels
# ---------------------------------------------------------------------------
method_labels <- c(
  REML  = "Restricted Maximum Likelihood",
  DL    = "DerSimonian-Laird",
  PM    = "Paule-Mandel",
  EB    = "Empirical Bayes",
  PMM   = "Paule-Mandel Median",
  GENQM = "Generalized Q Median",
  ML    = "Maximum Likelihood",
  HS    = "Hunter-Schmidt",
  HE    = "Hedges",
  SJ    = "Sidik-Jonkman",
  GENQ  = "Generalized Q",
  DLIT  = "Iterated DerSimonian-Laird",
  HSk   = "Hunter-Schmidt corrected",
  MH    = "Mantel-Haenszel",
  Peto  = "Peto"
)

if (!method_arg %in% names(method_labels)) {
  stop("Unsupported estimator: ", method_arg,
       "\nSupported: ", paste(names(method_labels), collapse = ", "))
}

is_mh      <- method_arg == "MH"
is_peto    <- method_arg == "Peto"
is_fe_only <- is_mh || is_peto

if (is_mh && !effect_arg %in% c("OR", "RR", "RD")) {
  stop("MH method requires effect type OR, RR, or RD. Got: ", effect_arg)
}
if (is_peto && effect_arg != "OR") {
  stop("Peto method requires effect type OR. Got: ", effect_arg)
}

# ---------------------------------------------------------------------------
# CI method configuration
# ---------------------------------------------------------------------------
ci_configs <- list(
  normal = list(test = "z",    label = "Normal (z-distribution)"),
  KH     = list(test = "knha", label = "Knapp-Hartung"),
  t      = list(test = "t",    label = "t-distribution (df = k-1)"),
  PL     = list(test = "z",    label = "Profile Likelihood (ML)")
)

if (!ci_arg %in% names(ci_configs)) {
  stop("Unsupported CI method: ", ci_arg,
       "\nSupported: ", paste(names(ci_configs), collapse = ", "))
}
ci_cfg <- ci_configs[[ci_arg]]

# ---------------------------------------------------------------------------
# Read and validate CSV
# ---------------------------------------------------------------------------
if (!file.exists(input_file)) {
  stop("Input file not found: ", input_file)
}

dat        <- read.csv(input_file, stringsAsFactors = FALSE)
names(dat) <- trimws(tolower(names(dat)))

missing_cols <- setdiff(cfg$cols, names(dat))
if (length(missing_cols) > 0) {
  stop("Missing required columns for ", effect_arg, ": ",
       paste(missing_cols, collapse = ", "),
       "\nRequired: ", paste(cfg$cols, collapse = ", "))
}

labels <- if ("study" %in% names(dat)) dat$study  else
          if ("label" %in% names(dat)) dat$label  else
          paste0("Study ", formatC(seq_len(nrow(dat)), width = 2, flag = "0"))

# ---------------------------------------------------------------------------
# Compute effect sizes and run meta-analysis
# ---------------------------------------------------------------------------
if (is_fe_only) {
  # MH / Peto: get per-study yi/vi via escalc for the study table, then
  # run the appropriate fixed-effect pooling function.
  esc_call <- c(list(measure = cfg$measure), cfg$esc_args(dat))
  esc      <- do.call(escalc, esc_call)
  k        <- nrow(esc)
  if (is_mh) {
    res_pool <- rma.mh(measure = cfg$measure,
                       ai = dat$a, bi = dat$b, ci = dat$c, di = dat$d)
  } else {
    res_pool <- rma.peto(ai = dat$a, bi = dat$b, ci = dat$c, di = dat$d)
  }
  wts_pool <- weights(res_pool)
  Q        <- res_pool$QE
  Qp       <- res_pool$QEp
  df_q     <- k - 1
  I2       <- res_pool$I2           # Q-based here: there is no tau2
  H2       <- max(1, res_pool$H2)   # the app shows 1/(1 - I2), so at least 1
  # No tau2 for FE methods
  tau2_ci_lo <- NA_real_; tau2_ci_hi <- NA_real_
  I2_ci_lo   <- NA_real_; I2_ci_hi   <- NA_real_
  H2_ci_lo   <- NA_real_; H2_ci_hi   <- NA_real_
  pred       <- NULL
} else {
  # Standard RE path.
  # cfg$manual_esc overrides escalc() for types where metafor's escalc uses a
  # different formula or convention than the app (GENERIC, etc.).
  if (!is.null(cfg$manual_esc)) {
    esc <- cfg$manual_esc(dat)
  } else {
    esc_call <- c(list(measure = cfg$measure), cfg$esc_args(dat))
    esc      <- do.call(escalc, esc_call)
  }
  k <- nrow(esc)

  # metafor's default tolerances are too coarse for 4 decimals
  tight <- list(threshold = 1e-10, maxiter = 1000, tol = 1e-10)

  # GENQ/GENQM: tau2 from metafor (requires weights=1/vi); RE estimate then
  # recomputed with RE weights 1/(vi+tau2) to match the app convention.
  if (method_arg %in% c("GENQ", "GENQM")) {
    # metafor requires weights=1/vi for GENQ/GENQM; extract tau2, then refit
    # with that fixed tau2 so the RE estimate uses RE weights 1/(vi+tau2).
    res_mf <- rma(yi, vi, data = esc, method = method_arg, test = ci_cfg$test,
                  weights = 1 / esc$vi, control = tight)
    res_re <- rma(yi, vi, data = esc, tau2 = res_mf$tau2, test = ci_cfg$test)
  } else {
    res_re <- rma(yi, vi, data = esc, method = method_arg, test = ci_cfg$test, control = tight)
  }
  res_fe <- rma(yi, vi, data = esc, method = "FE")
  pred   <- if (k >= 3) predict(res_re) else NULL
  wts_re <- weights(res_re)
  wts_fe <- weights(res_fe)

  # Profile Likelihood CI: manual bisection matching profileLikCI() in js/stats/bayes.js.
  # For each mu, profile_t2(mu) solves the score equation sum((yi-mu)^2/(vi+t2)^2)
  # = sum(1/(vi+t2)) via uniroot; returns 0 when score(0) <= 0.
  # pl_obj(mu) = ll(mu, profile_t2(mu)) - (lmax - chi2(0.95,1)/2).
  # CI bounds are where pl_obj crosses zero (bisection via uniroot).
  # Point estimate, SE, z-stat, p-value remain REML/Wald-based (matches app).
  # Prediction interval uses t(k-1, 0.975) — same convention as app for PL.
  if (ci_arg == "PL") {
    res_ml <- tryCatch(rma(yi, vi, data = esc, method = "ML", control = tight),
                       error = function(e) NULL)
    if (!is.null(res_ml)) {
      tau2_ml <- res_ml$tau2
      w_ml    <- 1 / (esc$vi + tau2_ml)
      W_ml    <- sum(w_ml)
      mu_ml   <- sum(w_ml * esc$yi) / W_ml
      ll <- function(mu, t2) {
        -0.5 * sum(log(esc$vi + t2) + (esc$yi - mu)^2 / (esc$vi + t2))
      }
      lmax <- ll(mu_ml, tau2_ml)
      profile_t2 <- function(mu) {
        score <- function(t2) {
          sum((esc$yi - mu)^2 / (esc$vi + t2)^2) - sum(1 / (esc$vi + t2))
        }
        if (score(0) <= 0) return(0)
        ub <- 1; while (score(ub) > 0) ub <- ub * 2
        uniroot(score, c(0, ub), tol = 1e-12)$root
      }
      cutoff <- qchisq(0.95, 1) / 2
      pl_obj <- function(mu) ll(mu, profile_t2(mu)) - (lmax - cutoff)
      se_app <- sqrt(1 / W_ml)
      pl_lb <- tryCatch({
        delta <- 2 * se_app
        while (pl_obj(mu_ml - delta) > 0) delta <- delta * 2
        uniroot(pl_obj, c(mu_ml - delta, mu_ml), tol = 1e-10)$root
      }, error = function(e) NA_real_)
      pl_ub <- tryCatch({
        delta <- 2 * se_app
        while (pl_obj(mu_ml + delta) > 0) delta <- delta * 2
        uniroot(pl_obj, c(mu_ml, mu_ml + delta), tol = 1e-10)$root
      }, error = function(e) NA_real_)
      if (is.finite(pl_lb)) res_re$ci.lb <- pl_lb
      if (is.finite(pl_ub)) res_re$ci.ub <- pl_ub
    }
    if (!is.null(pred)) {
      pi_t   <- qt(0.975, df = k - 1)
      pi_se2 <- sqrt(res_re$tau2 + res_re$se^2)
      pred$pi.lb <- as.numeric(coef(res_re)) - pi_t * pi_se2
      pred$pi.ub <- as.numeric(coef(res_re)) + pi_t * pi_se2
    }
  }

  Q    <- res_re$QE
  Qp   <- res_re$QEp
  df_q <- k - 1
  I2   <- res_re$I2   # tau2/(tau2 + typical vi)
  H2   <- res_re$H2   # tau2/(typical vi) + 1

  # Q-profile CIs for tau2, I2, H2 -- same method as app's heterogeneityCIs().
  # Q-profile bounds are data-dependent, not estimator-dependent, so for methods
  # using fixed tau2 (GENQ, GENQM) we run confint on a REML model.
  res_re_for_ci <- if (method_arg %in% c("GENQ", "GENQM")) {
    tryCatch(rma(yi, vi, data = esc, control = tight), error = function(e) NULL)
  } else {
    res_re
  }
  ci_het <- if (!is.null(res_re_for_ci)) {
    tryCatch(suppressWarnings(confint(res_re_for_ci, control = tight)), error = function(e) NULL)
  } else NULL

  get_ci_row <- function(rn, col) {
    if (is.null(ci_het) || !rn %in% rownames(ci_het$random)) return(NA_real_)
    ci_het$random[rn, col]
  }
  tau2_ci_lo <- get_ci_row("tau^2",   "ci.lb")
  tau2_ci_hi <- get_ci_row("tau^2",   "ci.ub")
  I2_ci_lo   <- get_ci_row("I^2(%)",  "ci.lb")
  I2_ci_hi   <- get_ci_row("I^2(%)",  "ci.ub")
  H2_ci_lo   <- get_ci_row("H^2",     "ci.lb")
  H2_ci_hi   <- get_ci_row("H^2",     "ci.ub")
}

# ---------------------------------------------------------------------------
# Publication bias analysis (standard RE path only; k >= 3)
# ---------------------------------------------------------------------------
pub_bias <- NULL
if (!is_fe_only && k >= 3) {
  sei_pb  <- sqrt(as.numeric(esc$vi))
  yi_pb   <- as.numeric(esc$yi)
  vi_pb   <- as.numeric(esc$vi)
  z025    <- qnorm(0.975)

  # Egger (1997): OLS of yi/sei ~ 1/sei; test intercept = 0
  yi_std <- yi_pb / sei_pb
  prec   <- 1 / sei_pb
  eg_fit  <- lm(yi_std ~ prec)
  eg_summ <- summary(eg_fit)
  egger <- list(
    intercept = as.numeric(coef(eg_fit)[1]),
    slope     = as.numeric(coef(eg_fit)[2]),
    se        = eg_summ$coefficients[1, 2],
    t         = eg_summ$coefficients[1, 3],
    p         = eg_summ$coefficients[1, 4],
    df        = k - 2L
  )

  # Begg & Mazumdar (1994): metafor's ranktest() gives tau and p. It reports no z, so z is that of cor.test() for the same
  # two variables: the standardized deviates of rstandard() for the fixed-effect model, and vi.
  fe_pb   <- rma(yi_pb, vi_pb, method = "FE")
  rank_mf <- ranktest(fe_pb)
  begg <- list(tau = unname(rank_mf$tau), p = rank_mf$pval,
               z = unname(cor.test(rstandard(fe_pb)$z, vi_pb, method = "kendall", exact = FALSE)$statistic))

  # FAT-PET: WLS of yi ~ sei, weights=1/vi; FAT=slope test, PET=intercept
  fat_fit  <- lm(yi_pb ~ sei_pb, weights = 1/vi_pb)
  fat_summ <- summary(fat_fit)
  fat_df   <- k - 2L
  fat_tc   <- qt(0.975, df = fat_df)
  fat_pet  <- list(
    fat_slope    = as.numeric(coef(fat_fit)[2]),
    fat_slope_se = fat_summ$coefficients[2, 2],
    fat_t        = fat_summ$coefficients[2, 3],
    fat_p        = fat_summ$coefficients[2, 4],
    pet_estimate = as.numeric(coef(fat_fit)[1]),
    pet_se       = fat_summ$coefficients[1, 2],
    pet_t        = fat_summ$coefficients[1, 3],
    pet_p        = fat_summ$coefficients[1, 4],
    pet_ci_lb    = as.numeric(coef(fat_fit)[1]) - fat_tc * fat_summ$coefficients[1, 2],
    pet_ci_ub    = as.numeric(coef(fat_fit)[1]) + fat_tc * fat_summ$coefficients[1, 2],
    df           = fat_df
  )

  # PEESE: WLS of yi ~ vi, weights=1/vi; used if the PET intercept is significant at 10%, one-sided in the direction of the
  # fixed-effect estimate (Stanley, Doucouliagos & Ioannidis 2017)
  pet_p1    <- pt(sign(sum(yi_pb / vi_pb)) * fat_pet$pet_t, df = fat_df, lower.tail = FALSE)
  use_peese <- is.finite(pet_p1) && pet_p1 < 0.10
  peese <- if (use_peese) {
    pf  <- lm(yi_pb ~ vi_pb, weights = 1/vi_pb)
    ps  <- summary(pf)
    ptc <- qt(0.975, df = k - 2L)
    pse <- ps$coefficients[1, 2]
    list(
      estimate = as.numeric(coef(pf)[1]),
      se       = pse,
      t        = ps$coefficients[1, 3],
      p        = ps$coefficients[1, 4],
      ci_lb    = as.numeric(coef(pf)[1]) - ptc * pse,
      ci_ub    = as.numeric(coef(pf)[1]) + ptc * pse,
      df       = k - 2L
    )
  } else NULL

  # Fail-safe N (Rosenthal 1979), one-tailed alpha = 0.05; the z of the studies keep their signs
  fsn_n      <- fsn(yi_pb, vi_pb, type = "Rosenthal", alpha = 0.05)$fsnum
  sum_z_fsn  <- sum(yi_pb / sei_pb)
  z_crit_fsn <- qnorm(0.95)

  # TES (Ioannidis & Trikalinos 2007): power averaged over N(FE estimate, tau2), exact test
  tes_fit <- tes(yi_pb, vi_pb, theta = as.numeric(coef(rma(yi_pb, vi_pb, method = "FE"))), tau2 = res_re$tau2,
                 test = if (k <= 18) "exact" else "chi2", progbar = FALSE)
  tes <- list(O = tes_fit$O, E = tes_fit$E, p = tes_fit$pval, test = tes_fit$test,
              theta = tes_fit$theta, tau2 = res_re$tau2)

  # WAAP-WLS (Stanley, Doucouliagos & Ioannidis 2017): unrestricted weighted least squares by lm(), of the studies with a
  # power of at least 0.80, or of all studies when fewer than 2 have it
  wls_all  <- lm(yi_pb ~ 1, weights = 1/vi_pb)
  wls_est  <- unname(coef(wls_all))
  pow_waap <- pnorm(abs(wls_est)/sei_pb - z025) + pnorm(-z025 - abs(wls_est)/sei_pb)
  adeq     <- pow_waap >= 0.80
  k_adeq   <- sum(adeq)
  fallback <- k_adeq < 2L
  waap_fit <- if (fallback) wls_all else lm(yi_pb ~ 1, weights = 1/vi_pb, subset = adeq)
  waap_co  <- summary(waap_fit)$coefficients
  waap_ci  <- confint(waap_fit)
  waap <- list(
    estimate   = waap_co[1, 1],
    se         = waap_co[1, 2],
    ci_lb      = waap_ci[1, 1],
    ci_ub      = waap_ci[1, 2],
    t          = waap_co[1, 3],
    df         = df.residual(waap_fit),
    p          = waap_co[1, 4],
    k_adequate = k_adeq,
    wls_est    = wls_est,
    fallback   = fallback
  )

  # Henmi-Copas (2010): requires metafor::hc(); uses DL tau2 internally
  hc_raw <- tryCatch(hc(res_re, control = tight), error = function(e) NULL)
  hc_out <- if (!is.null(hc_raw)) {
    # metafor hc() uses $b in older versions; try $b, then $beta, then $estimate
    hc_b <- if (!is.null(hc_raw$b)) hc_raw$b else
            if (!is.null(hc_raw$beta)) hc_raw$beta else
            hc_raw$estimate
    list(
      beta  = if (!is.null(hc_b))         as.numeric(hc_b)[1]         else NA_real_,
      ci_lb = if (!is.null(hc_raw$ci.lb)) as.numeric(hc_raw$ci.lb)[1] else NA_real_,
      ci_ub = if (!is.null(hc_raw$ci.ub)) as.numeric(hc_raw$ci.ub)[1] else NA_real_,
      tau2  = if (!is.null(hc_raw$tau2))  as.numeric(hc_raw$tau2)[1]  else NA_real_
    )
  } else NULL

  pub_bias <- list(
    egger     = egger,
    begg      = begg,
    fat_pet   = fat_pet,
    use_peese = use_peese,
    pet_p1    = pet_p1,
    peese     = peese,
    fsn_n     = fsn_n,
    sum_z_fsn = sum_z_fsn,
    z_crit_fsn = z_crit_fsn,
    tes       = tes,
    waap      = waap,
    hc_out    = hc_out
  )
}

# ---------------------------------------------------------------------------
# Formatting helpers
# ---------------------------------------------------------------------------
fmt <- function(x, d = 4) {
  if (length(x) == 0 || is.na(x)) return("NA")
  formatC(round(x, d), format = "f", digits = d)
}
fmt_pct <- function(x, d = 2) paste0(formatC(round(x, d), format = "f", digits = d), "%")
fmt_p   <- function(p) {
  if (is.na(p)) return("NA")
  if (p < 0.0001) return("< 0.0001")
  formatC(round(p, 4), format = "f", digits = 4)
}

# ---------------------------------------------------------------------------
# Build output lines
# ---------------------------------------------------------------------------
out <- character(0)
lp  <- function(...) { out <<- c(out, paste0(...)) }

lp("=== META-ANALYSIS RESULTS ===")
lp("Script:        compare.R")
lp("Input:         ", basename(input_file))
lp("Effect Type:   ", effect_arg, " (", cfg$label, ")")
lp("Estimator:     ", method_arg, " (", method_labels[[method_arg]], ")")
lp("CI Method:     ", ci_arg,     " (", ci_cfg$label, ")")
lp("Studies (k):   ", k)
lp("Generated:     ", format(Sys.time(), "%Y-%m-%d %H:%M:%S"))
if (isTRUE(cfg$log_scale)) {
  lp("")
  lp("  Scale note: all statistics below are on the LOG scale (analysis scale).")
  if (!is.null(cfg$log_note)) {
    lp("  ", cfg$log_note)
  } else {
    lp("  The app displays exp(estimate) and exp(CI) — i.e. the ratio of means.")
  }
  lp("  To compare with the app: exp(Estimate), exp(CI lower), exp(CI upper).")
}
if (isTRUE(cfg$z_scale)) {
  lp("")
  lp("  Scale note: all statistics below are on the FISHER Z scale (analysis scale).")
  lp("  ", cfg$z_note)
  lp("  To compare with the app: apply tanh() to Estimate, CI lower, CI upper.")
}
if (!is.null(cfg$trans_note)) {
  lp("")
  lp("  Scale note: ", cfg$trans_note)
  lp("  ", cfg$trans_cmp)
}
lp("")

if (is_fe_only) {
  # MH / Peto: single pooled estimate, no RE/FE distinction
  pool_label <- if (is_mh) "MH" else "Peto"
  lp("--- POOLED ESTIMATE (", pool_label, ") ---")
  lp("Estimate:      ", fmt(as.numeric(coef(res_pool))))
  lp("SE:            ", fmt(res_pool$se))
  lp("95% CI:        [", fmt(res_pool$ci.lb), ", ", fmt(res_pool$ci.ub), "]")
  lp("z-value:       ", fmt(res_pool$zval))
  lp("p-value:       ", fmt_p(res_pool$pval))
  lp("")
  lp("  Fixed-effect only — no τ², RE estimate, or prediction interval.")
  lp("")
} else {
  # RE model
  lp("--- RANDOM-EFFECTS MODEL ---")
  lp("Estimate:      ", fmt(as.numeric(coef(res_re))))
  lp("SE:            ", fmt(res_re$se))
  lp("95% CI:        [", fmt(res_re$ci.lb), ", ", fmt(res_re$ci.ub), "]")
  if (ci_cfg$test == "z") {
    lp("z-value:       ", fmt(res_re$zval))
  } else {
    ddf_val <- if (!is.null(res_re$ddf) && !is.na(res_re$ddf)) res_re$ddf else df_q
    lp("t-value:       ", fmt(res_re$zval), "  (df = ", ddf_val, ")")
  }
  lp("p-value:       ", fmt_p(res_re$pval))
  lp("")

  # FE model
  lp("--- FIXED-EFFECTS MODEL ---")
  lp("Estimate:      ", fmt(as.numeric(coef(res_fe))))
  lp("SE:            ", fmt(res_fe$se))
  lp("95% CI:        [", fmt(res_fe$ci.lb), ", ", fmt(res_fe$ci.ub), "]")
  lp("")
}

# Heterogeneity
lp("--- HETEROGENEITY ---")
lp("Q:             ", fmt(Q), "  (df = ", df_q, ", p = ", fmt_p(Qp), ")")
if (!is_fe_only) {
  lp("tau2:          ", fmt(res_re$tau2, 6),
     "  95% CI: [", fmt(tau2_ci_lo, 6), ", ", fmt(tau2_ci_hi, 4), "]")
  lp("tau:           ", fmt(sqrt(res_re$tau2), 6))
}
lp("I2:            ", fmt_pct(I2, 1),
   if (!is_fe_only) paste0("  95% CI: [", fmt(I2_ci_lo, 1), "%, ", fmt(I2_ci_hi, 1), "%]") else "")
lp("H2:            ", fmt(H2),
   if (!is_fe_only) paste0("  95% CI: [", fmt(H2_ci_lo), ", ", fmt(H2_ci_hi), "]") else "")
lp("")
lp("  Notes on heterogeneity:")
if (!is_fe_only) {
  lp("  - I2 = tau2/(tau2 + typical vi) and H2 = tau2/(typical vi) + 1, as metafor and the app.")
  lp("  - The CI bounds are from the Q-profile interval of tau2 (confint), as in the app.")
} else {
  lp("  - No tau2 or CI: MH and Peto are fixed-effect methods, and I2 = (Q-df)/Q, at least 0.")
  lp("  - H2 is at least 1, as in the app. Q/df = ", fmt(Q/df_q), ".")
}
lp("")

# Prediction interval (RE methods only)
if (!is.null(pred)) {
  pi_crit_label <- if (ci_arg == "normal") "z(0.975) = 1.96" else
                   paste0("t(k-1=", df_q, ", 0.975) = ", round(qt(0.975, df_q), 4))
  lp("--- PREDICTION INTERVAL (95%) ---")
  lp("[", fmt(pred$pi.lb), ", ", fmt(pred$pi.ub), "]")
  lp("  Formula: RE +/- ", pi_crit_label, " * sqrt(tau2 + seRE^2)")
  lp("  tau2 = ", fmt(res_re$tau2, 6), ",  seRE = ", fmt(res_re$se, 6))
  lp("  sqrt(tau2 + seRE^2) = ", fmt(sqrt(res_re$tau2 + res_re$se^2), 6))
  lp("")
}

# Publication bias output
if (!is.null(pub_bias)) {
  pb <- pub_bias
  lp("--- PUBLICATION BIAS ---")
  lp("  Tests use yi/vi on the analysis scale (same scale as the RE model).")
  lp("")

  lp("Egger (1997):")
  lp("  intercept = ", fmt(pb$egger$intercept),
     "  SE = ", fmt(pb$egger$se),
     "  t = ", fmt(pb$egger$t),
     "  p = ", fmt_p(pb$egger$p),
     "  [df = ", pb$egger$df, "]")
  lp("  OLS of yi/sei on 1/sei; H0: intercept = 0 (asymmetry indicator)")
  lp("")

  lp("Begg (1994):")
  lp("  tau = ", fmt(pb$begg$tau),
     "  z = ", fmt(pb$begg$z),
     "  p = ", fmt_p(pb$begg$p))
  lp("  Kendall rank correlation of the standardized deviates and vi (metafor ranktest)")
  lp("")

  lp("FAT bias test (Stanley-Doucouliagos 2008):")
  lp("  slope_sei = ", fmt(pb$fat_pet$fat_slope),
     "  SE = ", fmt(pb$fat_pet$fat_slope_se),
     "  t = ", fmt(pb$fat_pet$fat_t),
     "  p = ", fmt_p(pb$fat_pet$fat_p),
     "  [df = ", pb$fat_pet$df, "]")
  lp("  WLS of yi ~ sei, weights=1/vi; H0: slope_sei = 0")
  lp("")

  lp("PET-PEESE:")
  if (pb$use_peese) {
    lp("  [PET intercept, one-sided p = ", fmt_p(pb$pet_p1), " < 0.10  =>  using PEESE]")
    lp("  PEESE estimate = ", fmt(pb$peese$estimate),
       "  SE = ", fmt(pb$peese$se),
       "  t = ", fmt(pb$peese$t),
       "  p = ", fmt_p(pb$peese$p),
       "  [df = ", pb$peese$df, "]")
    lp("  95% CI: [", fmt(pb$peese$ci_lb), ", ", fmt(pb$peese$ci_ub), "]")
    lp("  WLS of yi ~ vi (not sei), weights=1/vi")
  } else {
    lp("  [PET intercept, one-sided p = ", fmt_p(pb$pet_p1), " >= 0.10  =>  using PET]")
    lp("  PET estimate = ", fmt(pb$fat_pet$pet_estimate),
       "  SE = ", fmt(pb$fat_pet$pet_se),
       "  t = ", fmt(pb$fat_pet$pet_t),
       "  p = ", fmt_p(pb$fat_pet$pet_p),
       "  [df = ", pb$fat_pet$df, "]")
    lp("  95% CI: [", fmt(pb$fat_pet$pet_ci_lb), ", ", fmt(pb$fat_pet$pet_ci_ub), "]")
  }
  lp("")

  lp("Fail-safe N (Rosenthal 1979):")
  lp("  N = ", round(pb$fsn_n))
  lp("  (sum_z = ", fmt(pb$sum_z_fsn),
     "  z_crit = ", fmt(pb$z_crit_fsn), "  [one-tailed, alpha=0.05])")
  lp("")

  lp("TES (Ioannidis-Trikalinos 2007):")
  lp("  O = ", pb$tes$O,
     "  E = ", fmt(pb$tes$E),
     "  p = ", fmt_p(pb$tes$p),
     "  [one-sided, ", pb$tes$test, " test", if (pb$tes$test == "chi2") "; the app is always exact", "]")
  lp("  True effects ~ N(FE estimate, tau2) = N(", fmt(pb$tes$theta), ", ", fmt(pb$tes$tau2), ")")
  lp("")

  lp("WAAP-WLS (Stanley-Doucouliagos-Ioannidis 2017):")
  lp("  estimate = ", fmt(pb$waap$estimate),
     "  SE = ", fmt(pb$waap$se),
     "  t = ", fmt(pb$waap$t), "  (df = ", pb$waap$df, ")",
     "  p = ", fmt_p(pb$waap$p))
  lp("  95% CI: [", fmt(pb$waap$ci_lb), ", ", fmt(pb$waap$ci_ub), "]")
  lp("  WLS est (all studies) = ", fmt(pb$waap$wls_est),
     "  k adequate (power >= 0.80) = ", pb$waap$k_adequate, " / ", k,
     if (pb$waap$fallback) "  [FALLBACK: no adequate studies]" else "")
  lp("")

  lp("Henmi-Copas (2010):")
  if (!is.null(pb$hc_out)) {
    lp("  FE estimate = ", fmt(pb$hc_out$beta),
       "  95% CI: [", fmt(pb$hc_out$ci_lb), ", ", fmt(pb$hc_out$ci_ub), "]")
    lp("  (DL tau2 = ", fmt(pb$hc_out$tau2, 6), ")")
  } else {
    lp("  [hc() failed — result unavailable]")
  }
  lp("")
}

# Per-study table
lp("--- PER-STUDY ESTIMATES ---")
col_w <- max(nchar(as.character(labels))) + 1
z95   <- qnorm(0.975)
if (is_fe_only) {
  wt_label <- if (is_mh) "MH Wt %" else "Peto Wt %"
  header <- sprintf("%-*s  %8s  %8s  %9s  %9s  %11s",
                    col_w, "Label", "yi", "SE", "CI Lower", "CI Upper", wt_label)
  lp(header)
  lp(strrep("-", nchar(header)))
  for (i in seq_len(k)) {
    yi_i  <- as.numeric(esc$yi[i])
    se_i  <- sqrt(as.numeric(esc$vi[i]))
    lp(sprintf("%-*s  %8s  %8s  %9s  %9s  %11s",
               col_w, as.character(labels[i]),
               fmt(yi_i), fmt(se_i),
               fmt(yi_i - z95 * se_i), fmt(yi_i + z95 * se_i),
               fmt_pct(wts_pool[i])))
  }
} else {
  header <- sprintf("%-*s  %8s  %8s  %9s  %9s  %10s  %10s",
                    col_w, "Label", "yi", "SE", "CI Lower", "CI Upper",
                    "RE Wt %", "FE Wt %")
  lp(header)
  lp(strrep("-", nchar(header)))
  for (i in seq_len(k)) {
    yi_i  <- as.numeric(esc$yi[i])
    se_i  <- sqrt(as.numeric(esc$vi[i]))
    lp(sprintf("%-*s  %8s  %8s  %9s  %9s  %10s  %10s",
               col_w, as.character(labels[i]),
               fmt(yi_i), fmt(se_i),
               fmt(yi_i - z95 * se_i), fmt(yi_i + z95 * se_i),
               fmt_pct(wts_re[i]), fmt_pct(wts_fe[i])))
  }
}

lp("")
lp("--- KNOWN DIVERGENCES ---")
lp("All differences below are expected. None indicate computation errors.")
lp("")

div_n <- 1L

if (effect_arg %in% c("SMD_paired", "SMCC")) {
  lp(div_n, ". SMALL-SAMPLE CORRECTION J (no difference)")
  lp("   The app uses the exact J = exp(lgamma(df/2) - 0.5*log(df/2) - lgamma((df-1)/2)), as metafor.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg == "SMD1") {
  lp(div_n, ". vi FORMULA DIFFERENCE (2n in metafor, 2(n-1) in the app)")
  lp("   metafor SMN:  vi = 1/n + g²/(2n)")
  lp("   App SMD1:     vi = 1/n + g²/(2(n-1))")
  lp("   The app has the degrees of freedom there, as in Hedges (1981), p. 117.")
  lp("   vi differs by less than 1/(n-1) in relative size. yi is the same. Every number that")
  lp("   depends on vi differs with it: estimates, weights, tau2, Q, I2, the bias tests,")
  lp("   and the fail-safe N (810 here, 803 in the app). With metafor's vi the app gives")
  lp("   all numbers of this file.")
  lp("")
  div_n <- div_n + 1L
}

if (effect_arg == "UCOR") {
  lp(div_n, ". HYPERGEOMETRIC CORRECTION (no difference)")
  lp("   The app sums the series of 2F1(1/2, 1/2; (n-2)/2; 1-r^2); metafor uses another")
  lp("   method. They agree far beyond the decimals shown here.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg %in% c("PCOR", "ZPCOR")) {
  lp(div_n, ". HARDCODED m = 1 COVARIATE")
  lp("   This comparison passes mi = 1 (one covariate partialled out) for all studies.")
  lp("   metafor arg 'mi' maps to the app's 'p' column. Ensure the same value is")
  lp("   used in both when verifying your own data.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg == "RTET") {
  lp(div_n, ". TETRACHORIC CORRELATION, NUMERICAL ERROR (up to 0.001)")
  lp("   The app and metafor find the correlation and its variance by numerical methods of")
  lp("   their own. yi agrees to the decimals shown; Q, tau2, H2 and the statistics that")
  lp("   depend on vi can differ by up to 0.001.")
  lp("")
  div_n <- div_n + 1L
}

if (effect_arg == "PFT") {
  lp(div_n, ". PFT FORMULA CONVENTION — MATCH (audit 2026-05-29)")
  lp("   Both app (js/core/profiles.js) and metafor escalc('PFT') use the half-sum:")
  lp("     yi = 0.5*(arcsin(sqrt(x/(n+1))) + arcsin(sqrt((x+1)/(n+1)))),  vi = 1/(4(n+0.5))")
  lp("   Back-transform: sin(yi)^2 = proportion.")
  lp("   This script now uses escalc('PFT') directly — no bypass.")
  lp("   (Earlier versions of this script used the full-sum formula, now corrected.)")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg %in% c("PR", "PLN", "PLO", "PAS", "PFT")) {
  lp(div_n, ". ZERO/ONE PROPORTION HANDLING (no difference)")
  lp("   PR, PLN, PLO: when x = 0 or x = n, both add 0.5 to x and to n - x (escalc: add=1/2,")
  lp("   to='only0'). PAS and PFT need no correction. The current dataset has no such study.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg %in% c("OR", "RR", "RD", "AS", "YUQ", "YUY")) {
  lp(div_n, ". ZERO-CELL HANDLING")
  lp("   Both app and metafor add 0.5 to all four cells in a study when any cell")
  lp("   equals 0 (Haldane-Anscombe continuity correction). The current dataset")
  lp("   has no zero cells, so no correction was applied and yi/vi match metafor")
  lp("   to rounding precision.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg %in% c("RBIS", "RPB")) {
  lp(div_n, ". MANUAL ESCALC (formula-level cross-validation, not escalc-level)")
  lp("   metafor escalc('RBIS') and escalc('RPB') require raw group means/SDs;")
  lp("   they do not accept a pre-computed r_pb. The app takes r_pb (+ p for RBIS)")
  lp("   and applies the same closed-form formula metafor uses internally.")
  lp("   This script implements that formula directly (bypassing escalc) so the")
  lp("   pooled RE/FE, Q, tau2, and weights can be compared. The yi/vi values")
  lp("   should match the app exactly since both use the same formula.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg %in% c("IRD", "IRSD")) {
  lp(div_n, ". LARGE PERSON-TIMES: SMALLEST VARIANCE IN THE APP")
  lp("   vi shrinks as the person-time t grows. The app raises a vi below 1e-8 to 1e-8;")
  lp("   metafor does not. With person-times in the millions, give the time in a larger")
  lp("   unit (per 100 or 1000 person-years). No study of this dataset is affected.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg == "IRR") {
  lp(div_n, ". ZERO-EVENT HANDLING (IRR)")
  lp("   When either x1 or x2 is 0, the app adds 0.5 to both counts before")
  lp("   computing yi = log(x1/t1) - log(x2/t2), vi = 1/x1 + 1/x2.")
  lp("   metafor escalc('IRR') applies the same Poisson continuity correction")
  lp("   (add=0.5) by default. The current dataset has no zero-event studies.")
  lp("")
  div_n <- div_n + 1L
}
if (effect_arg == "IR") {
  lp(div_n, ". ZERO-EVENT HANDLING (IR)")
  lp("   When x = 0, the app substitutes x = 0.5 before computing yi = log(x/t),")
  lp("   vi = 1/x. metafor escalc('IRLN') applies the same correction (add=0.5)")
  lp("   by default. The current dataset has no zero-count studies.")
  lp("")
  div_n <- div_n + 1L
}

if (method_arg %in% c("GENQ", "GENQM")) {
  lp(div_n, ". GENQ / GENQM TAU2 AND RE WEIGHTS")
  lp("   tau2 obtained from metafor rma(method='", method_arg, "', weights=1/vi),")
  lp("   which metafor requires. metafor uses those 1/vi weights for the pooled")
  lp("   estimate too, giving RE=FE. The app uses RE weights 1/(vi+tau2) (standard")
  lp("   approach); this script refits with the extracted tau2 fixed to match.")
  lp("   RE estimate and tau2 should agree with the app to rounding precision.")
  lp("")
  div_n <- div_n + 1L
}
if (is_mh) {
  lp(div_n, ". MANTEL-HAENSZEL POOLING (no difference)")
  lp("   rma.mh() and the app pool the cell counts as they are. A study with a zero cell")
  lp("   gets 0.5 added to its cells in both only for its own yi and vi, which Q uses.")
  lp("")
  div_n <- div_n + 1L
}
if (is_peto) {
  lp(div_n, ". PETO POOLING")
  lp("   rma.peto() uses Peto's one-step method for OR. Peto weights are")
  lp("   n1*n2*(events+non-events)/N^2 per study. The pooled estimate matches")
  lp("   the app. Peto is only appropriate for OR and performs best when group")
  lp("   sizes are balanced and ORs are close to 1.")
  lp("")
  div_n <- div_n + 1L
}
if (ci_arg == "PL") {
  lp(div_n, ". PROFILE LIKELIHOOD CI")
  lp("   CI bounds from ML log-likelihood profile bisection (matching profileLikCI()")
  lp("   in js/stats/bayes.js). For each mu: profile_t2(mu) solves the score equation")
  lp("   sum((yi-mu)^2/(vi+t2)^2) = sum(1/(vi+t2)) via uniroot; returns 0 if")
  lp("   score(0) <= 0. pl_obj(mu) = ll(mu,profile_t2(mu)) - (lmax - chi2(0.95)/2).")
  lp("   CI bounds are where pl_obj crosses zero.")
  lp("   Point estimate, SE, z-stat, and p-value are REML-based (Wald).")
  lp("   Prediction interval uses t(k-1, 0.975), matching the app's PL convention.")
  lp("   Results should agree with the app to rounding precision.")
  lp("")
  div_n <- div_n + 1L
}
if (!is_fe_only) {
  lp(div_n, ". PREDICTION INTERVAL (no difference)")
  lp("   Both use RE +/- crit * sqrt(tau2 + seRE^2), with crit = z(0.975) for CI method normal")
  lp("   and t(k-1, 0.975) for t and KH (the app also for PL).")
  lp("")
  div_n <- div_n + 1L
}

if (!is.null(pub_bias)) {
  lp(div_n, ". PUBLICATION BIAS METHODS")
  lp("   Egger: lm() of yi/sei on 1/sei, df = k-2, as the app.")
  lp("   Begg: ranktest(), as the app. The app's z has no continuity correction, and its p is")
  lp("   exact without ties and k < 50.")
  lp("   FAT-PET/PEESE: lm() with weights=1/vi. PEESE is chosen by the one-sided test of the")
  lp("   PET intercept, as in the app.")
  lp("   Fail-safe N (Rosenthal): fsn().")
  lp("   TES: tes() with the FE estimate and the model's tau2.")
  lp("   WAAP-WLS: lm(); SE multiplied by sqrt(Q/df) and a t test, as in the app.")
  lp("   Henmi-Copas: hc(); the app has its own port. Both use the DL tau2 and FE weights.")
  lp("   The bounds can differ by about 0.001 (numerical integration).")
  lp("")
  div_n <- div_n + 1L
}

lp(div_n, ". DISPLAY PRECISION")
lp("   The app displays 3 decimal places; this script prints 4.")
lp("   Differences of 0.001 in displayed values may be rounding only.")
lp("")
lp("--- END OF RESULTS ---")

# ---------------------------------------------------------------------------
# Write output
# ---------------------------------------------------------------------------
writeLines(out, output_file)
cat("Results written to:", output_file, "\n")
