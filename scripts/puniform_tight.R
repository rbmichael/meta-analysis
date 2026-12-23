# =============================================================================
# puniform_tight.R — the authors' own p-uniform (R package puniform), converged tightly
#
# puniform stops its search once the error is below 1e-4, too coarse to compare with the app.
# This only lowers that tolerance; all formulas are the package's.
# =============================================================================
if (!requireNamespace("puniform", quietly = TRUE)) stop('needs install.packages("puniform")')
local({
  b <- get("bisect", asNamespace("puniform")); formals(b)$tol <- 1e-11
  utils::assignInNamespace("bisect", b, "puniform")
})
# side: the direction of the fixed-effect estimate, as in the app
puniform_ref <- function(yi, vi) {
  yi <- as.numeric(yi); vi <- as.numeric(vi)
  r <- puniform::puniform(yi = yi, vi = vi, side = if (sum(yi / vi) < 0) "left" else "right", method = "P", plot = FALSE)
  list(k = r$ksig, estimate = r$est, ciLow = r$ci.lb, ciHigh = r$ci.ub, Z_sig = r$L.0, p_sig = r$pval.0,
       Z_bias = r$L.pb, p_bias = r$pval.pb, fe = r$est.fe)
}
