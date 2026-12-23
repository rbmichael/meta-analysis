# =============================================================================
# puniform_tight.R — the authors' own p-uniform (R package puniform), converged tightly
#
# puniform stops its search once the error is below 1e-4, too coarse to compare with the app.
# This only lowers that tolerance; all formulas are the package's.
#
# The package has only 95% intervals: get_cv_P() holds the 2.5% points of a sum of k uniforms. For other levels
# only those points are replaced. They come from the characteristic function of the sum (the app uses a recurrence),
# and the script stops unless the same calculation gives the package's own table. Above k = 100, the package uses
# a normal approximation, here with the other level.
# =============================================================================
if (!requireNamespace("puniform", quietly = TRUE)) stop('needs install.packages("puniform")')
local({
  b <- get("bisect", asNamespace("puniform")); formals(b)$tol <- 1e-11
  utils::assignInNamespace("bisect", b, "puniform")
})
puniform_cv95 <- get("get_cv_P", asNamespace("puniform"))
uniform_sum_point <- function(k, p) {
  if (k == 1) return(p)
  if (k == 2) return(sqrt(2 * p))                      # a triangle; the integral below converges slowly for k = 2
  below <- function(x) .5 + integrate(function(t) sin(t * (x - k / 2)) * (sin(t / 2) / (t / 2))^k / t, 1e-12, if (k < 6) 2000 else 200,
                                      subdivisions = 20000, rel.tol = 1e-10, abs.tol = 1e-11)$value / pi
  uniroot(function(x) below(x) - p, c(0, k / 2), tol = 1e-11)$root
}
stopifnot(max(abs(sapply(1:100, uniform_sum_point, p = .025) - sapply(1:100, puniform_cv95))) < 1e-6)
# side: the direction of the fixed-effect estimate, as in the app
puniform_ref <- function(yi, vi, level = .95) {
  utils::assignInNamespace("get_cv_P", if (level == .95) puniform_cv95 else function(ksig) {
    p <- (1 - level) / 2
    if (ksig > 100) qnorm(p, ksig / 2, sqrt(ksig / 12)) else uniform_sum_point(ksig, p)
  }, "puniform")
  yi <- as.numeric(yi); vi <- as.numeric(vi)
  r <- puniform::puniform(yi = yi, vi = vi, side = if (sum(yi / vi) < 0) "left" else "right", method = "P", plot = FALSE)
  list(k = r$ksig, estimate = r$est, ciLow = r$ci.lb, ciHigh = r$ci.ub, Z_sig = r$L.0, p_sig = r$pval.0,
       Z_bias = r$L.pb, p_bias = r$pval.pb, fe = r$est.fe)
}
