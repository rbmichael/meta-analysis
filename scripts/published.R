# =============================================================================
# published.R — study data for the published meta-analyses the app must reproduce
#
#   Rscript scripts/published.R      writes js/tests/published_data.json
#
# The study data come from the packages metadat and robumeta. The results printed in each
# paper are typed by hand in js/tests/published.js, and js/tests/harness/run-published.mjs
# compares the app with them. Sources and known differences: docs/published-results.md
#
# `independent` holds R results only for the few printed numbers the app does not reproduce,
# so that a known difference cannot hide a bug: there the app must match R instead.
#
# RULE: never put a result computed by R or by the app into published.js as if a paper had
# printed it, and never copy an app formula into this script.
# =============================================================================
suppressWarnings(suppressPackageStartupMessages({ library(metafor); library(metadat); library(robumeta); library(jsonlite) }))
pick <- function(.data, ...) { m <- c(...); r <- as.data.frame(.data)[m]; names(r) <- names(m); r[stats::complete.cases(r), , drop = FALSE] }
# 2x2 table from events and group sizes
tab  <- function(d, a, n1, c, n2) data.frame(a = d[[a]], b = d[[n1]] - d[[a]], c = d[[c]], d = d[[n2]] - d[[c]])
yv   <- c(yi = "yi", vi = "vi")

data(hierdat, package = "robumeta")                   # prepared as in section 6.6 of the robumeta paper
hierdat$followup_m <- group.mean(hierdat$followup, hierdat$studyid)
hierdat$followup_c <- group.center(hierdat$followup, hierdat$studyid)

# Normand used one pooled SD per study; the app (like metafor) uses the two SDs separately
nm <- dat.normand1999
nm$sdp <- with(nm, sqrt(((n1i - 1) * sd1i^2 + (n2i - 1) * sd2i^2) / (n1i + n2i - 2)))

red <- dat.lehmann2018; nw7 <- dat.nielweise2007; nw8 <- dat.nielweise2008
brain <- dat.michael2013
out <- list(
  nissen_mi      = tab(dat.nissen2007, "treat.infarction", "treat.total", "cont.infarction", "cont.total"),
  nissen_death   = tab(dat.nissen2007, "treat.death", "treat.total", "cont.death", "cont.total"),
  hackshaw       = pick(dat.hackshaw1998, hr = "or", ci_lo = "or.lb", ci_hi = "or.ub"),
  normand_rd     = tab(dat.hine1989, "ai", "n1i", "ci", "n2i"),
  normand_md     = pick(nm, m1 = "m1i", sd1 = "sdp", n1 = "n1i", m2 = "m2i", sd2 = "sdp", n2 = "n2i"),
  molloy         = pick(dat.molloy2014, r = "ri", n = "ni"),
  stijnen_ctl    = pick(nw7, x = "ci", n = "n2i"),
  stijnen_trt    = pick(nw7, x = "ai", n = "n1i"),
  stijnen_rate_ctl = transform(pick(nw8, x = "x2i", t = "t2i"), t = t / 1000),   # per 1000 catheter days
  stijnen_rate_trt = transform(pick(nw8, x = "x1i", t = "t1i"), t = t / 1000),
  stijnen_irr    = pick(nw8, x1 = "x1i", t1 = "t1i", x2 = "x2i", t2 = "t2i"),
  bcg            = pick(dat.colditz1994, a = "tpos", b = "tneg", c = "cpos", d = "cneg", ablat = "ablat"),
  diuretics      = tab(dat.collins1985b, "pre.xti", "pre.nti", "pre.xci", "pre.nci"),
  lehmann_men    = pick(red[red$Gender == "Males", ], yv),
  lehmann_women  = pick(red[red$Gender == "Females", ], yv),
  henmi          = tab(dat.lee2004, "ai", "n1i", "ci", "n2i"),
  assink         = pick(dat.assink2016, yv, cluster = "study"),
  berkey         = pick(dat.berkey1998, study_id = "trial", outcome_id = "outcome", yi = "yi", v1 = "v1i", v2 = "v2i", year = "year"),
  robumeta_hier  = pick(hierdat, yi = "effectsize", vi = "var", cluster = "studyid",
                        followup_c = "followup_c", followup_m = "followup_m", binge = "binge"),
  demir          = pick(dat.demir2022, alpha = "alpha", k = "items", n = "n"),
  michael        = pick(brain, m1 = "Brain_m", sd1 = "Brain_s", n1 = "Brain_n", m2 = "No_brain_m", sd2 = "No_brain_s", n2 = "No_brain_n")
)

# ---- Independent values for the known differences ----
bounds <- function(r, tr = identity) { p <- predict(r); list(est = tr(p$pred), lo = tr(p$ci.lb), hi = tr(p$ci.ub)) }
demir <- rma(measure = "ABT", ai = alpha, mi = items, ni = n, data = dat.demir2022)
# Profile-likelihood CI for mu, by direct optimisation of the normal likelihood
bcg <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.colditz1994)
dev <- function(mu) optimize(function(t2) -2 * sum(dnorm(bcg$yi, mu, sqrt(bcg$vi + t2), log = TRUE)), c(0, 10), tol = 1e-12)$objective
best <- optimize(dev, c(-3, 2), tol = 1e-10)
edge <- function(a, b) uniroot(function(mu) dev(mu) - best$objective - qchisq(.95, 1), c(a, b), tol = 1e-10)$root
independent <- list(
  demir   = bounds(demir, transf.iabt),
  michael = list(z = rma(yi, vi, data = dat.michael2013, method = "DL")$zval),
  assink  = list(Q = rma.mv(yi, vi, random = ~ 1 | study/esid, data = dat.assink2016)$QE),
  bcg     = list(plLo = exp(edge(-3, best$minimum)), plHi = exp(edge(best$minimum, 2)))
)

write_json(list(meta = list(metafor = as.character(packageVersion("metafor")), metadat = as.character(packageVersion("metadat")), robumeta = as.character(packageVersion("robumeta"))),
                data = out, independent = independent),
           file.path("js", "tests", "published_data.json"), digits = I(13), auto_unbox = TRUE, dataframe = "columns")
cat(paste0(names(out), "=", sapply(out, nrow), collapse = "  "), "\n")
