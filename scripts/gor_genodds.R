# =============================================================================
# gor_genodds.R — log generalised odds ratio and its variance, from the R package genodds
#
# metafor has no such measure. genodds gives the estimate of Agresti (1980) with ties = "drop"; its default,
# ties = "split", is another quantity (ties count half for each group). It compares the second group with the
# first, so group 2 of the app is put first here. NA if one group always scores at least as high as the other
# (the ratio is then 0 or infinite).
# =============================================================================
if (!requireNamespace("genodds", quietly = TRUE)) stop('needs install.packages("genodds")')
gor_genodds <- function(c1, c2) {
  stopifnot(length(c1) == length(c2))
  category <- c(rep(seq_along(c1), c1), rep(seq_along(c2), c2))
  group    <- factor(rep(c("1", "2"), c(sum(c1), sum(c2))), levels = c("2", "1"))
  r  <- genodds::genodds(category, group, ties = "drop")$results[[1]]
  yi <- log(r$odds); vi <- (r$SEodds / r$odds)^2
  if (is.finite(yi) && is.finite(vi)) c(yi = yi, vi = vi) else c(yi = NA_real_, vi = NA_real_)
}
