# =============================================================================
# pcurve.R — reference p-curve, used by generate.R, crosscheck.R, published.R
#            and comparisons/scripts/compare_selection.R
#
# There is no R package by the p-curve authors. This implements the method of their p-curve app 4
# (Simonsohn, Nelson & Simmons 2014; Simonsohn, Simmons & Nelson 2015) from test statistics,
# with noncentral F and chi-square distributions as they do. It was not derived from the app:
# the app works from normal tail probabilities.
#
# It is anchored to print: check_pcurve() stops unless it reproduces every p-curve statistic
# reported for the power-posing studies by Simmons & Simonsohn (2017, Psychol Sci 28:687).
# =============================================================================

# value: F or chi-square statistic; df2 = NA for chi-square. A t is F(1, df) = t^2, a z is chi2(1) = z^2.
pcurve_ref <- function(value, df1 = 1, df2 = NA) {
  n <- length(value); df1 <- rep_len(df1, n); df2 <- rep_len(df2, n)
  cdf  <- function(x, i, ncp = 0, ...) if (is.na(df2[i])) pchisq(x, df1[i], ncp, ...) else if (ncp == 0) pf(x, df1[i], df2[i], ...) else pf(x, df1[i], df2[i], ncp, ...)
  crit <- function(p, i) if (is.na(df2[i])) qchisq(p, df1[i], lower.tail = FALSE) else qf(p, df1[i], df2[i], lower.tail = FALSE)
  bound    <- function(p) pmin(pmax(p, 2.2e-16), 1 - 2.2e-16)
  stouffer <- function(pp) if (length(pp)) sum(qnorm(bound(pp))) / sqrt(length(pp)) else NA_real_
  p     <- bound(sapply(seq_len(n), function(i) cdf(value[i], i, lower.tail = FALSE)))
  full  <- which(p < .05); half <- which(p < .025)
  ncp33 <- sapply(seq_len(n), function(i) uniroot(function(d) cdf(crit(.05, i), i, d) - 2/3, c(1e-6, 50), tol = 1e-12)$root)
  prop25 <- sapply(seq_len(n), function(i) 3 * cdf(crit(.025, i), i, ncp33[i], lower.tail = FALSE))       # P(p < .025 | p < .05)
  # Flatness pp = 1 - more/share. qnorm(1 - x) = -qnorm(x), and keeping x avoids rounding when x is tiny.
  more  <- sapply(seq_len(n), function(i) cdf(value[i], i, ncp33[i], lower.tail = FALSE))
  z <- c(stouffer(p[full] / .05), stouffer(p[half] / .025),
         -stouffer(3 * more[full]), -stouffer(3 * more[half] / prop25[half]))
  dens <- 1                                                         # Poisson-binomial count of p < .025
  for (q in prop25[full]) dens <- c(dens * (1 - q), 0) + c(0, dens * q)
  pr <- pnorm(z); k <- length(full); kh <- length(half)
  r <- list(k = k, kHalf = kh,
       rightSkewZ = z[1], rightSkewP = pr[1], rightSkewHalfZ = z[2], rightSkewHalfP = pr[2],
       rightSkewBinomP = if (k == 0) NA else pbinom(kh - 1, k, .5, lower.tail = FALSE),
       flatnessZ = z[3], flatnessP = pr[3], flatnessHalfZ = z[4], flatnessHalfP = pr[4],
       flatnessBinomP = if (k == 0) NA else sum(dens[seq_len(kh + 1)]))
  yes <- function(x) isTRUE(x)
  r$verdict <- if (k < 3) "insufficient" else
    if (yes(pr[2] < .05) || yes(pr[2] < .1 && pr[1] < .1)) "evidential" else
    if (yes(pr[3] < .05) || yes(pr[4] < .1 && r$flatnessBinomP < .1)) "no-evidential" else "inconclusive"
  r
}
pcurve_z <- function(yi, vi) pcurve_ref(as.numeric(yi)^2 / as.numeric(vi))

# "Main P-Curve" column of the authors' disclosure table (osf.io/ujpyn), all with df1 = 1
power_posing <- data.frame(
  value = c(2.24^2, 1.78^2, 3.28^2, 1.99^2, 2.23^2, 9.91, 4.84, 4.29, 1.98^2, 1.91^2, 8.33, 2.30^2, 7.08, 5.28, 5.41, 5.08,
            3.78, 6.09, 4.02, 4.24, 5.13, 3.20, 4.94, 7.73, 2.03^2, 2.21^2, 1.26, 9.44, 13.0, 4.04, 4.12),
  df2   = c(83, 83, 40, 83, 26, 67, NA, 39, NA, NA, 60, 34, 73, NA, 53, 39, 28, 70, 101, 79, 37, 37, 18, 16, 18, 79, 87, 80, NA, 29, 66))

check_pcurve <- function() {
  r <- pcurve_ref(power_posing$value, 1, power_posing$df2)
  stopifnot(r$k == 24, r$kHalf == 10, r$verdict == "no-evidential",
            round(r$rightSkewZ, 2) == .32,       round(r$rightSkewP, 2) == .63,
            round(r$rightSkewHalfZ, 2) == -1.24, round(r$rightSkewHalfP, 2) == .11,
            round(r$flatnessZ, 2) == -2.95,      round(r$flatnessP, 4) == .0016)
}
check_pcurve()
