# =============================================================================
# tetrachoric_exact.R — tetrachoric correlation of a 2x2 table without the limits of metafor's optimiser
#
# escalc("RTET") finds rho with optim(), to about 3e-5, and its variance from second differences with a step of 0.001 in rho. That step
# is too large near rho = -1 or 1: the variance can then be tens of times too large (or too small, or missing). So here:
#   rho       the root of P(X < h, Y > k) = b/N. The probability is the integral over x of the conditional probability of y.
#   variance  the multinomial delta method, with the derivatives of that root to the four counts taken numerically. No formula for them.
# All in the angle arccos(rho), because 1 - rho loses its digits near 1. Counts must be above 0. Used by crosscheck.R.
# =============================================================================
tet_corner <- function(h, k, angle) {                                  # P(X < h, Y > k), correlation cos(angle)
  s <- sin(angle)
  f <- function(u) s * dnorm(h - s * u) * pnorm(-((k - h) / s + h * tan(angle / 2) + cos(angle) * u))   # x = h - s u
  ends <- c(0, .5, 1, 2, 4, 8, 16, 32, 64); ends <- c(ends[ends < 40 / s], 40 / s)
  sum(mapply(function(from, to) integrate(f, from, to, rel.tol = 1e-12, abs.tol = 0, subdivisions = 2000, stop.on.error = FALSE)$value,
             head(ends, -1), tail(ends, -1)))
}
tet_angle <- function(n) {                                             # n = a, b, c, d with ad >= bc, or just below that
  N <- sum(n); if (n[2] > n[3]) n <- n[c(1, 3, 2, 4)]
  q <- function(lower, upper) if (lower < upper) qnorm(lower / N) else qnorm(upper / N, lower.tail = FALSE)
  h <- q(n[1] + n[2], n[3] + n[4]); k <- q(n[1] + n[3], n[2] + n[4])
  f <- function(l) log(tet_corner(h, k, exp(l))) - log(n[2] / N)
  hi <- log(3); lo <- log(pi / 2)                                      # beyond pi/2, so that the derivatives at independence are right too
  while (f(lo) > 0) lo <- lo - 1
  while (!is.finite(f(lo))) lo <- (lo + hi) / 2                        # the probability was 0
  if (f(lo) > 0) stop("no bracket for the tetrachoric correlation")
  exp(uniroot(f, c(lo, hi), tol = 1e-15, maxiter = 500)$root)
}
tet_exact <- function(a, b, c, d) {
  n <- c(a, b, c, d); sign <- if (a * d < b * c) -1 else 1
  if (sign < 0) n <- n[c(2, 1, 4, 3)]
  angle <- tet_angle(n)
  slope <- function(i, e) (tet_angle(replace(n, i, n[i] * (1 + e))) - tet_angle(replace(n, i, n[i] * (1 - e)))) / (2 * n[i] * e)
  g <- -sin(angle) * sapply(1:4, function(i) (4 * slope(i, 5e-4) - slope(i, 1e-3)) / 3)
  c(rho = sign * cos(angle), vi = sum(n * g^2) - sum(n * g)^2 / sum(n))
}
