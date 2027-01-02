# =============================================================================
# published.R — study data for the published meta-analyses the app must reproduce
#
#   Rscript scripts/published.R      writes js/tests/published_data.json
#
# The study data come from the packages metadat, robumeta, clubSandwich, puniform and netmeta, or are copied from the
# paper where noted (Carter et al. 2015: scripts/carter2015.csv; Hedges et al. 2010: scripts/hedges2010.csv; Jackson et al. 2018: below), or are the authors' own file (scripts/holgado2020.csv). The results printed in each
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

data(oswald2013.ex1, package = "robumeta")            # section 6.1 of the robumeta paper
# Tipton 2015, Table 6: the wave of measurement divided into the mean of the study and the difference from it
data(corrdat.sm, package = "robumeta")
corrdat.sm$wave_m <- group.mean(corrdat.sm$wave, corrdat.sm$studynum)
corrdat.sm$wave_c <- group.center(corrdat.sm$wave, corrdat.sm$studynum)
# Tipton & Pustejovsky 2015, Table 1: the categories as columns of 0 and 1, for all studies and for the subset of 32. A category
# without studies is dropped first: in the subset that is the first level of evaluator_independence
data(dropoutPrevention, package = "clubSandwich")
dropout_columns <- function(d) {
  d <- droplevels(d)
  X <- model.matrix(~ study_design + attrition + group_equivalence + adjusted + outcome + evaluator_independence + male_pct +
    white_pct + average_age + implementation_quality + program_site + duration + service_hrs, d)[, -1]
  colnames(X) <- make.names(colnames(X))
  data.frame(yi = d$LOR1, vi = d$varLOR, cluster = as.character(d$studyID), X)
}
dropout_32  <- dropout_columns(subset(dropoutPrevention, big_study))
dropout_152 <- dropout_columns(dropoutPrevention)
stopifnot(nrow(dropout_152) == 385, length(unique(dropout_32$cluster)) == 32, ncol(dropout_32) == 23, ncol(dropout_152) == 24)

# Normand used one pooled SD per study; the app (like metafor) uses the two SDs separately
nm <- dat.normand1999
nm$sdp <- with(nm, sqrt(((n1i - 1) * sd1i^2 + (n2i - 1) * sd2i^2) / (n1i + n2i - 2)))

source("scripts/pcurve.R"); source("scripts/puniform_tight.R")
data(data.mccall93, package = "puniform")
# Each power-posing result as the z with the same two-tailed p, because the app takes an effect and its SE
pp_p <- with(power_posing, ifelse(is.na(df2), pchisq(value, 1, lower.tail = FALSE), pf(value, 1, df2, lower.tail = FALSE)))
# Table B1 of van Aert et al. 2016: n1, n2, t. Hedges' g and its variance as the authors' package computes them
rab <- as.data.frame(matrix(c(26,28,2.016, 21,22,1.867, 30,30,2.554, 50,50,2.113, 50,50,2.390, 30,30,2.042, 20,20,2.245,
  22,28,2.081, 25,24,2.191, 20,20,2.294, 45,45,3.049, 15,15,2.020, 27,27,2.184, 26,25,2.307, 35,36,2.308, 20,20,3.268,
  25.5,25.5,2.306, 31,31,2.278, 48.5,48.5,2.053, 30,30,2.452, 31,31,2.139, 18,18,2.284, 35,35,2.382, 39,39,1.994, 40,40,2.530),
  ncol = 3, byrow = TRUE))
rab <- puniform:::escompute(tobs = rab$V3, n1i = rab$V1, n2i = rab$V2, alpha = .025, side = "right", measure = "MDT")

red <- dat.lehmann2018; nw7 <- dat.nielweise2007; nw8 <- dat.nielweise2008
brain <- dat.michael2013
# Stanley & Doucouliagos 2014, Table A1: log risk ratio, SE of 42 trials of nicotine patches (Stead et al. 2008)
nrt <- as.data.frame(matrix(c(
  0.517974,0.173580, 1.321756,0.532291, 0.379032,0.288775, 1.252763,0.779194, 1.212758,0.530483,
  0.467009,0.100209, 0.530899,0.534102, 0.355630,0.121645, 0.721681,0.304625, 0.591664,0.188984,
  0.123060,0.245511, 0.418471,0.337193, 1.163151,0.616329, 2.104759,0.732925, 1.551034,0.769624,
  0.362814,0.172201, 0.287682,0.476603, 0.070068,0.303622, 1.666596,0.746123, 0.880573,0.560602,
  1.233715,0.507001, 0.807430,0.287888, 0.558835,0.377398, 0.975060,0.342810, 0.377294,0.245931,
  1.379374,0.441013, 0.425268,0.360044, -0.051293,0.364186, 0.090972,0.285768, 0.376273,0.344040,
  0.723919,0.296337, 0.367725,0.390282, 0.663294,0.269184, 0.668636,0.432090, -0.239248,0.224243,
  0.538997,0.404587, 0.451707,0.302754, -0.201751,0.237075, 0.510826,0.363763, 0.363618,0.408670,
  0.882389,0.304657, 0.706219,0.248734), ncol = 2, byrow = TRUE, dimnames = list(NULL, c("yi", "se"))))

# Carter et al. 2015, Table 1: g and its variance, printed with 2 decimals. Not used: "tests" and "imp_anagrams",
# whose printed data do not give the paper's results (docs/published-results.md).
carter  <- read.csv("scripts/carter2015.csv")
# Hedges, Tipton & Johnson 2010, Table A1: d and total sample size of 179 effects in 66 studies. Variance: the usual one for two equal groups, which gives those
# printed in their Appendix B (0.028872, 0.028602, 0.027971, 0.025249; 0.041439, 0.038993)
reading <- read.csv("scripts/hedges2010.csv"); reading$v <- with(reading, 4 / n + d^2 / (2 * (n - 2)))
stopifnot(nrow(reading) == 179, max(reading$study) == 66, round(reading$v[1:6], 6) == c(.028872, .028602, .027971, .025249, .041439, .038993))
outcomes <- c("food", "grip", "puzzles", "anagrams", "stroop", "memory")
# Two experiments are in the table twice; Stanley et al. 2021 use 116 effects, so theirs are averaged
depletion <- do.call(rbind, lapply(split(carter, factor(carter$experiment, unique(carter$experiment))), function(d) {
  twice <- d$experiment[1] %in% c("BarberR 1 2011", "MuravenS 4 2005"); if (twice) data.frame(yi = mean(d$g), vi = mean(d$v)) else data.frame(yi = d$g, vi = d$v) }))
# Holgado et al. 2020, endurance performance: t and n from the authors' file (https://osf.io/s5tz6/), negative = worse
# with mental fatigue. The sign of Filipas et al. 2018 is inverted, as their correction (10.5334/joc.178) says.
# Cohen's dz and its variance as in the authors' script.
holgado <- with(read.csv("scripts/holgado2020.csv"), data.frame(yi = t / sqrt(n), vi = 1 / n + (t / sqrt(n))^2 / (2 * n)))
# Stata's example data for `meta bias` (https://www.stata-press.com/data/r19/pupiliqset.dta). metadat has the same studies,
# but with rounded variances instead of these SEs.
pupiliq <- data.frame(yi = c(.03, .12, -.14, 1.18, .26, -.06, -.02, -.32, .27, .80, .54, .18, -.02, .23, -.18, -.06, .30, .07, -.07),
  vi = c(.125, .147, .167, .373, .369, .103, .103, .220, .164, .251, .302, .223, .289, .290, .159, .167, .139, .094, .174)^2)
# Francis 2012, Table 2 (experiments of Meissner & Brigham 2001): group sizes and the difference of the arcsine square-root
# proportions times 2 (Cohen's h), whose variance is 1/n1 + 1/n2
francis <- as.data.frame(matrix(c(39,39,.453, 33,34,.498, 28,28,.644, 44,44,.526, 35,35,.692, 23,27,-.675, 80,80,.102, 60,60,.479,
  30,30,.175, 30,30,.182, 20,20,.339, 40,40,.245, 27,32,.320, 97,68,.307, 25,29,.659, 30,30,-.403, 30,30,.000, 30,30,.711),
  ncol = 3, byrow = TRUE))
francis <- with(francis, data.frame(yi = V3, vi = 1 / V1 + 1 / V2))
# Jackson et al. 2018, Table 3: outcomes 1, 2 and 4 (antibiotic: event, no event; no antibiotic: event, no event)
cells <- function(...) setNames(as.data.frame(matrix(c(...), ncol = 4, byrow = TRUE)), c("a", "b", "c", "d"))
jackson_pneumonia <- cells(1,155,12,69, 0,89,3,40, 1,43,6,32, 13,64,27,53, 2,157,5,165, 4,43,6,43, 6,76,0,148)
jackson_diarrhoea <- cells(5,45,12,38, 2,42,5,32, 8,151,7,163, 0,175,1,80)
jackson_otitis    <- cells(3,57,7,52, 1,43,2,35, 0,195,0,180, 5,154,12,158, 1,85,0,38)
# Viechtbauer & López-López 2022: the total sample size in hundreds, and the subjects in the three groups that give the paper's numbers of studies
maths    <- c("Algebra", "Calculus", "Math", "Math in Science", "Statistics")
sciences <- c("Biology", "Chemistry", "Comp Science and Chemistry", "Earth Science", "Natural Resources", "Nursing", "Science")
bangert  <- with(dat.bangertdrowns2004, data.frame(yi = as.numeric(yi), vi = vi, ni100 = ni / 100,
  subject = ifelse(subject %in% maths, "Math", ifelse(subject %in% sciences, "Science", "Social"))))
# Shi et al. 2023, Table 2: median (q1-q3) and group size of the ALT level, 1 = nonsurvivors, 2 = survivors
shi <- data.frame(study = c("Chen", "Du", "Wang", "Zhou"),
  q1_1 = c(18, 20, 19, 24), med_1 = c(28, 27, 24, 40), q3_1 = c(47, 37, 49, 51), n1 = c(113, 21, 65, 54),
  q1_2 = c(14.8, 14, 17, 15), med_2 = c(20, 22, 28, 27), q3_2 = c(32, 40.5, 43, 40), n2 = c(161, 158, 274, 135))
# Luo et al. 2018, Table 1: serum vitamin D, 1 = controls, 2 = cases, so that the effect is positive as in Table 3. Studies 1 to 3 report
# median and range, 4 and 5 mean and SD, 7 mean and range (6 reports an odds ratio only). The sizes of study 5 are 24 and 24 in Table 1
# but 22 and 23 in Tables 2 and 3, and only the latter give its printed d
luo_median <- data.frame(min1 = c(9, 48.5, 26.25), med1 = c(27.25, 69.5, 65.5), max1 = c(132.5, 125, 114.75), n1 = c(40, 38, 15),
  min2 = c(2.25, 43.75, 16.75), med2 = c(16, 65.75, 39.75), max2 = c(74.25, 130.5, 89.25), n2 = c(40, 40, 15))
luo_reported <- data.frame(m1 = c(95.5, 52.25), sd1 = c(29.25, 15.75), n1 = c(51, 23), m2 = c(69.5, 46.5), sd2 = c(24.5, 18.5), n2 = c(51, 22))
luo_range <- data.frame(m1 = 48.5, min1 = 22.5, max1 = 145, n1 = 16, m2 = 26.75, min2 = 2.5, max2 = 75, n2 = 35)
# Network meta-analyses, one row per study arm. Balduzzi et al. 2023 use netmeta's Stowe2010 and Baker2009, the same tables as metadat's. Rücker & Schwarzer
# 2015 use netmeta's Senn2013, which has one row per comparison (effect and SE, rounded to 4 decimals). The app is run on it and also on the arms of
# dat.senn2013, whose differences and SEs are the same
senn  <- with(dat.senn2013, data.frame(study, treatment, mean = mi, sd = sdi, n = ni))
data(Senn2013, package = "netmeta")
senn_effects <- with(Senn2013, data.frame(study = studlab, treat1 = tolower(treat1.long), treat2 = tolower(treat2.long), effect = TE, se = seTE))
stowe <- do.call(rbind, lapply(1:3, function(i) { at <- function(v) dat.stowe2010[[paste0(v, i)]]
  data.frame(study = dat.stowe2010$study, id = dat.stowe2010$id, treatment = at("t"), mean = at("y"), sd = at("sd"), n = at("n")) }))
stowe <- stowe[order(stowe$id), ]; stowe <- stowe[stowe$treatment != "", names(stowe) != "id"]
baker <- with(dat.baker2009, data.frame(study = paste(study, year), treatment, events = exac, n = total))
# Riley et al. 2018, Table 3: deaths and patients per arm of 28 trials of thrombolytic drugs
riley <- do.call(rbind, lapply(strsplit(c("ABD 1472 20173 652 10344 723 10328", "ACH 1455 13780 1418 13746 1448 13773", "AC 9 130 6 123", "AC 5 63 2 59", "AC 3 65 3 64", "AC 887 10396 929 10372",
  "AC 7 85 4 86", "AC 12 147 7 143", "AC 10 135 5 135", "AD 4 107 6 109", "AF 285 2992 270 2994", "AG 10 203 7 198", "AH 3 58 2 52", "AH 3 86 6 89", "AH 3 58 2 58", "AH 13 182 11 188",
  "BE 522 8488 523 8461", "BF 356 4921 757 10138", "BF 13 155 7 169", "BG 2 26 7 54", "BG 12 268 16 350", "BH 5 210 17 211", "BH 3 138 13 147", "CG 8 132 4 66", "CG 10 164 6 166", "CG 6 124 5 121",
  "CH 13 164 10 161", "CH 7 93 5 90"), " "), function(x) { v <- matrix(as.numeric(x[-1]), 2); data.frame(treatment = strsplit(x[1], "")[[1]], events = v[1, ], n = v[2, ]) }) |> (\(l) Map(function(d, i) cbind(study = paste("Study", i), d), l, seq_along(l)))())
stopifnot(nrow(riley) == 58, nrow(senn) == 53, nrow(senn_effects) == 28, nrow(stowe) == 59, nrow(baker) == 94)
stopifnot(nrow(francis) == 18, nrow(carter) == 118, nrow(depletion) == 116, table(bangert$subject) == c(28, 9, 11))

out <- list(
  carter         = data.frame(outcome = carter$outcome, yi = carter$g, vi = carter$v)[carter$outcome %in% outcomes, ],
  depletion      = depletion,
  holgado        = holgado,
  pupiliq        = pupiliq,
  francis        = francis,
  preston        = tab(subset(dat.hahn2001, ai + ci > 0), "ai", "n1i", "ci", "n2i"),   # as in the paper, without the 3 trials that had no events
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
  stijnen_or     = tab(nw7, "ai", "n1i", "ci", "n2i"),
  jackson_pneumonia = jackson_pneumonia, jackson_diarrhoea = jackson_diarrhoea, jackson_otitis = jackson_otitis,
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
  robumeta_corr  = pick(oswald2013.ex1, yi = "effect.size", vi = "var.eff.size", cluster = "Study"),
  tipton         = pick(corrdat.sm, yi = "effect.size", vi = "var.eff.size", cluster = "studynum",
                        personal = "personal", perwhite = "perwhite", wave_c = "wave_c", wave_m = "wave_m"),
  dropout_32     = dropout_32,
  dropout_152    = dropout_152,
  hedges_reading = pick(reading, yi = "d", vi = "v", cluster = "study", phonics = "phonics"),
  demir          = pick(dat.demir2022, alpha = "alpha", k = "items", n = "n"),
  michael        = pick(brain, m1 = "Brain_m", sd1 = "Brain_s", n1 = "Brain_n", m2 = "No_brain_m", sd2 = "No_brain_s", n2 = "No_brain_n"),
  mccall         = pick(data.mccall93, r = "ri", n = "ni"),
  nrt            = data.frame(yi = nrt$yi, vi = nrt$se^2),
  power_posing   = data.frame(yi = qnorm(pp_p / 2, lower.tail = FALSE), vi = 1),
  rabelo         = pick(rab, yv),
  student_ratings = pick(dat.cohen1981, r = "ri", n = "ni"),
  teachers       = pick(dat.raudenbush1985, yv, weeks = "weeks"),
  bangert        = bangert,
  shi            = shi,
  luo_median     = luo_median, luo_reported = luo_reported, luo_range = luo_range,
  senn           = senn, senn_effects = senn_effects, stowe = stowe, baker = baker, riley = riley
)

# ---- Independent values for the known differences ----
bounds <- function(r, tr = identity) { p <- predict(r); list(est = tr(p$pred), lo = tr(p$ci.lb), hi = tr(p$ci.ub)) }
demir <- rma(measure = "ABT", ai = alpha, mi = items, ni = n, data = dat.demir2022)
# Profile-likelihood CI for mu, by direct optimisation of the normal likelihood
bcg <- escalc("OR", ai = tpos, bi = tneg, ci = cpos, di = cneg, data = dat.colditz1994)
dev <- function(mu) optimize(function(t2) -2 * sum(dnorm(bcg$yi, mu, sqrt(bcg$vi + t2), log = TRUE)), c(0, 10), tol = 1e-12)$objective
best <- optimize(dev, c(-3, 2), tol = 1e-10)
edge <- function(a, b) uniroot(function(mu) dev(mu) - best$objective - qchisq(.95, 1), c(a, b), tol = 1e-10)$root
mccall <- rma(measure = "ZCOR", ri = ri, ni = ni, data = data.mccall93, method = "FE")
# Vevea & Woods 2005: the weights are typed from Table 1 of the paper
vw <- list(steps = c(.005, .01, .05, .10, .25, .35, .50, .65, .75, .90, .95, .99, .995, 1),
  moderate1 = c(1, .99, .95, .90, .80, .75, .65, .60, .55, .50, .50, .50, .50, .50),
  severe1   = c(1, .99, .90, .75, .60, .50, .40, .35, .30, .25, .10, .10, .10, .10),
  moderate2 = c(1, .99, .95, .90, .80, .75, .60, .60, .75, .80, .90, .95, .99, 1),
  severe2   = c(1, .99, .90, .75, .60, .50, .25, .25, .50, .60, .75, .90, .99, 1))
ratings <- rma(measure = "ZCOR", ri = ri, ni = ni, data = dat.cohen1981, method = "ML", control = list(threshold = 1e-11, maxiter = 20000))
teach   <- rma(yi, vi, mods = ~ I(weeks > 2), data = dat.raudenbush1985, method = "FE")
sel     <- function(r, w) selmodel(r, type = "stepfun", steps = vw$steps, delta = vw[[w]])
sel_vw  <- lapply(c(moderate1 = "moderate1", severe1 = "severe1", moderate2 = "moderate2", severe2 = "severe2"), function(w) sel(ratings, w))
nrt_fat <- lm(yi ~ se, nrt, weights = 1 / se^2)
hol_ml  <- selmodel(rma(yi, vi, data = holgado, method = "ML"), type = "stepfun", steps = .025, alternative = "less")
cit     <- suppressWarnings(selmodel(rma(yi, vi, data = dat.raudenbush1985, method = "ML"), type = "beta", alternative = "greater", control = list(optimizer = "nlminb")))
# Preston et al. 2004: tau2 is 0, so metafor's equal-effects model gives the same with better convergence
pre_mh  <- rma.mh(ai = a, bi = b, ci = c, di = d, data = out$preston, measure = "OR")
pre_iv  <- rma(measure = "OR", ai = a, bi = b, ci = c, di = d, data = out$preston, method = "EE")
pre_sel <- function(type) { s <- selmodel(pre_iv, type = type, alternative = "less")
  list(or = exp(s$b[1]), lower = exp(s$ci.lb), upper = exp(s$ci.ub), se = s$se.delta) }
# GLMMs. For the odds ratio metafor needs BiasedUrn, for the rates lme4. For Jackson's otitis data metafor's ML fit does not converge with its default
# optimizer; others stop at tau2 = 3e-5, with the same likelihood as tau2 = 0, which is the equal-effects model
glmm_or <- function(d, ...) rma.glmm(measure = "OR", model = "CM.EL", ai = a, bi = b, ci = c, di = d, data = d, ...)
glmm_ir <- function(d) rma.glmm(measure = "IRLN", xi = x, ti = t, data = d, nAGQ = 25, control = list(glmerCtrl = list(optimizer = "bobyqa", tolPwrss = 1e-10, optCtrl = list(rhobeg = .2, rhoend = 1e-8))))
rate_trt <- glmm_ir(out$stijnen_rate_trt); otitis <- glmm_or(out$jackson_otitis, method = "EE")
# Tipton 2015, Table 6: MBBS is small = TRUE, HTJ small = FALSE
tipton <- function(small) robu(effect.size ~ personal + perwhite + wave_c + wave_m, data = corrdat.sm, studynum = studynum,
  var.eff.size = var.eff.size, rho = .8, small = small)$reg_table
mbbs <- tipton(TRUE); htj <- tipton(FALSE)
# Shi et al. 2023 with metafor's conv.fivenum() on the values as printed. Log-normal for Chen and Du (test = FALSE: with exact
# logarithms Chen's survivors are significantly skewed), normal for Zhou, Wang left out. The paper's means and SD of the nonsurvivors
# differ (docs/published-results.md), and its Chen CI, pooled results and tau2 with them
five <- function(group, dist) do.call(rbind, lapply(seq_len(nrow(shi)), function(i) {
  x <- conv.fivenum(q1 = shi[[paste0("q1_", group)]][i], median = shi[[paste0("med_", group)]][i], q3 = shi[[paste0("q3_", group)]][i],
    n = shi[[paste0("n", group)]][i], dist = dist, test = FALSE)
  data.frame(mean = as.numeric(x$mean), sd = as.numeric(x$sd), t = attr(x$mean, "tval"), reject = as.numeric(attr(x$mean, "sig"))) }))
log1 <- five(1, "lnorm"); log2 <- five(2, "lnorm")
used <- c(1, 2, 4)                                                  # Chen, Du, Zhou
m1 <- rbind(log1[1:2, ], five(1, "norm")[4, ]); m2 <- rbind(log2[1:2, ], five(2, "norm")[4, ])
g <- escalc("SMD", m1i = m1$mean, sd1i = m1$sd, n1i = shi$n1[used], m2i = m2$mean, sd2i = m2$sd, n2i = shi$n2[used])
chen <- summary(g)[1, ]
pooled <- rma(yi, vi, data = g, method = "DL")
# Riley et al. 2018, Table 4: the weights of a network by their equations 10a, 11 and 12, with V and tau2 from rma.mv(). Log odds ratios of the other arms against the first of each study
riley_weights <- local({
  e <- do.call(rbind, lapply(split(riley, factor(riley$study, unique(riley$study))), function(d) { y <- escalc("PLO", xi = events, ni = n, data = d)
    data.frame(study = d$study[1], a = d$treatment[-1], b = d$treatment[1], y = as.numeric(y$yi)[-1] - y$yi[1], v = y$vi[-1], v1 = y$vi[1]) }))
  S <- diag(e$v) + outer(e$study, e$study, `==`) * e$v1; X <- outer(e$a, LETTERS[2:8], `==`) - outer(e$b, LETTERS[2:8], `==`)
  r <- rma.mv(y, S, mods = X, intercept = FALSE, random = ~ a | study, struct = "CS", rho = .5, data = e, sparse = FALSE); V <- unname(vcov(r)); M <- S + r$tau2 * outer(e$study, e$study, `==`) * (diag(.5, nrow(e)) + .5)
  w <- lapply(unique(e$study), function(s) { i <- e$study == s; W <- V %*% t(X[i, , drop = FALSE]) %*% solve(M[i, i], X[i, , drop = FALSE]) %*% V; setNames(100 * diag(W) / diag(V), paste(s, LETTERS[2:8])) })
  as.list(unlist(w)[c("Study 2 B", "Study 2 E", "Study 2 G", "Study 21 G")])
})
independent <- list(
  riley = riley_weights,
  shi = list(t_chen1 = log1$t[1], t_chen2 = log2$t[1], reject_chen2 = log2$reject[1], t_du1 = log1$t[2], t_du2 = log2$t[2], t_wang1 = log1$t[3],
    mean_chen1 = m1$mean[1], mean_du1 = m1$mean[2], sd_du1 = m1$sd[2], chen_lower = chen$ci.lb, chen_upper = chen$ci.ub,
    re = pooled$b[1], tau2 = pooled$tau2, fe = rma(yi, vi, data = g, method = "EE")$b[1]),
  tipton = c(list(intercept = htj$b.r[1], p = mbbs$prob[1]), setNames(as.list(mbbs$SE / htj$SE), paste("ratio", c("intercept", "personal", "perwhite", "wave_c", "wave_m")))),
  jackson = list(tau2 = glmm_or(out$jackson_pneumonia)$tau2, est = otitis$beta[1], zero = otitis$tau2),
  preston = c(list(mhLo = exp(pre_mh$ci.lb), mhUp = exp(pre_mh$ci.ub), Q = pre_mh$QE), hn = pre_sel("halfnorm"), ne = pre_sel("negexp")),
  citkowicz = list(a = cit$delta[1], b = cit$delta[2], mu = cit$b[1], lrt = cit$LRT),
  francis = list(E = with(francis, tes(yi, vi, theta = rma(yi, vi, method = "FE")$b[1], test = "chi2"))$E),
  holgado = list(lower = rma(yi, vi, data = holgado)$ci.lb, intercept = rma(yi, vi, mods = ~ sqrt(vi), data = holgado)$b[1], sel = hol_ml$b[1], lrtp = hol_ml$LRTp),
  normand = with(out$normand_md, { e <- escalc("MD", m1i = m1, sd1i = sd1, n1i = n1, m2i = m2, sd2i = sd2, n2i = n2)
    list(feUp = rma(yi, vi, data = e, method = "FE")$ci.ub, reLo = rma(yi, vi, data = e, method = "REML")$ci.lb) }),
  stijnen = c(with(rma(measure = "IRR", x1i = x1, t1i = t1, x2i = x2, t2i = t2, data = out$stijnen_irr, control = list(threshold = 1e-10)), list(se = se, upper = exp(ci.ub))),
              list(or = exp(glmm_or(out$stijnen_or)$beta[1]), tau2 = glmm_ir(out$stijnen_rate_ctl)$tau2, rate = rate_trt$beta[1], rateLo = exp(rate_trt$ci.lb))),
  henmi   = list(lower = rma(measure = "OR", ai = a, bi = b, ci = c, di = d, data = out$henmi, method = "DL")$ci.lb),
  nrt     = list(slope = unname(coef(nrt_fat)[2]), t = summary(nrt_fat)$coef[2, 3]),
  ratings = c(list(se = ratings$se), sapply(sel_vw, function(s) s$beta[1]), sapply(sel_vw, function(s) s$tau2) |> (\(x) setNames(x, paste("tau2", names(x))))()) |> as.list(),
  teachers = list(prior_moderate2 = sum(sel(teach, "moderate2")$beta), none_severe2 = sel(teach, "severe2")$beta[1]),
  mccall  = list(tes = tes(mccall, test = "chi2")$X2),
  power_posing = pcurve_z(out$power_posing$yi, out$power_posing$vi)[c("flatnessZ", "flatnessP")],
  rabelo  = puniform_ref(rab$yi, rab$vi),
  demir   = bounds(demir, transf.iabt),
  michael = list(z = rma(yi, vi, data = dat.michael2013, method = "DL")$zval),
  assink  = with(rma.mv(yi, vi, random = ~ 1 | study/esid, data = dat.assink2016), {   # I2 as on metafor's website, from the P matrix; rma.mv() has none
    W <- solve(as.matrix(V)); P <- W - W %*% X %*% solve(t(X) %*% W %*% X) %*% t(X) %*% W; I2 <- 100 * sigma2 / (sum(sigma2) + (k - p) / sum(diag(P)))
    list(Q = QE, I2between = I2[1], I2within = I2[2]) }),
  bcg     = list(feUp = exp(rma(measure = "OR", ai = a, bi = b, ci = c, di = d, data = out$bcg, method = "FE")$ci.ub), plLo = exp(edge(-3, best$minimum)), plHi = exp(edge(best$minimum, 2)))
)

# Study data printed with few decimals: the result is given with the range it can have because of the rounding.
# The app must equal the result, and the printed number must be possible, i.e. within the range.
rounding_range <- function(f, yi, vi, unit = .01, n = 50) {
  r <- suppressWarnings(replicate(n, f(yi + runif(length(yi), -unit / 2, unit / 2), pmax(vi + runif(length(vi), -unit / 2, unit / 2), unit / 10))))
  x <- f(yi, vi); as.list(as.data.frame(rbind(x, apply(r, 1, min), apply(r, 1, max)), optional = TRUE)) }
carter_stats <- function(yi, vi) {
  r <- rma(yi, vi, test = "knha"); cc <- confint(r)$random; t <- trimfill(r, estimator = "L0"); se <- sqrt(vi)
  pet <- unname(coef(lm(yi ~ se, weights = 1 / vi)))
  c(g = r$b[1], lower = r$ci.lb, upper = r$ci.ub, Q = r$QE, tau2 = r$tau2, "tau2 lower" = cc[1, 2], "tau2 upper" = cc[1, 3], I2 = r$I2,
    filled = t$k0, "filled g" = t$b[1], "filled lower" = t$ci.lb, "filled upper" = t$ci.ub,
    PET = pet[1], FAT = pet[2], PEESE = unname(coef(lm(yi ~ vi, weights = 1 / vi))[1])) }
depletion_stats <- function(yi, vi) {
  fe <- rma(yi, vi, method = "FE")$b[1]; t2 <- rma(yi, vi, method = "DL")$tau2; t <- tes(yi, vi, theta = fe, tau2 = t2, test = "chi2")
  c("fixed effect" = fe, "tau2 (DL)" = t2, "excess (points)" = 100 * (t$O - t$E) / length(yi), "Z (PSST)" = sqrt(t$X2)) }
set.seed(2015)
ranges <- list(
  carter = do.call(c, lapply(outcomes, function(o) { d <- carter[carter$outcome == o, ]; r <- rounding_range(carter_stats, d$g, d$v); setNames(r, paste(o, names(r))) })),
  depletion = rounding_range(depletion_stats, depletion$yi, depletion$vi))

write_json(list(meta = list(metafor = as.character(packageVersion("metafor")), metadat = as.character(packageVersion("metadat")), robumeta = as.character(packageVersion("robumeta")), clubSandwich = as.character(packageVersion("clubSandwich")), puniform = as.character(packageVersion("puniform"))),
                data = out, independent = independent, ranges = ranges),
           file.path("js", "tests", "published_data.json"), digits = I(13), auto_unbox = TRUE, dataframe = "columns")
cat(paste0(names(out), "=", sapply(out, nrow), collapse = "  "), "\n")
