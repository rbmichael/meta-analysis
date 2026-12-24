# =============================================================================
# glmm_reference.R — shared by crosscheck_glmm.R (pooling) and crosscheck_glmm_reg.R (meta-regression), which source it from the root of the repository:
# metafor's rma.glmm() with the settings of both, and random data
# =============================================================================
num   <- function(x) if (length(x) == 0 || !is.finite(x[1])) NA else as.numeric(x[1])
quiet <- function(expr) suppressWarnings(suppressMessages(expr))

glmCtl   <- list(epsilon = 1e-14, maxit = 200)
glmerCtl <- list(optimizer = "bobyqa", tolPwrss = 1e-10, optCtrl = list(rhobeg = .2, rhoend = 1e-8, maxfun = 1e5))

rmaGLMM <- function(type, d, ...) quiet(switch(type,
  OR  = rma.glmm(measure = "OR", model = "CM.EL", ai = d$a, bi = d$b, ci = d$c, di = d$d, ...),
  IRR = rma.glmm(measure = "IRR", model = "CM.EL", x1i = d$x1, t1i = d$t1, x2i = d$x2, t2i = d$t2, nAGQ = 25, control = list(glmCtrl = glmCtl, glmerCtrl = glmerCtl), ...),
  PLO = rma.glmm(measure = "PLO", xi = d$x, ni = d$n, nAGQ = 25, control = list(glmCtrl = glmCtl, glmerCtrl = glmerCtl), ...),
  IR  = rma.glmm(measure = "IRLN", xi = d$x, ti = d$t, nAGQ = 25, control = list(glmCtrl = glmCtl, glmerCtrl = glmerCtl), ...)))

# Random data: k studies, events per person (or per unit of time) in the control group, mu (one value, or one per study), tau, and the size of arm 1 relative to arm 2
arms <- function(k, ratio) { n2 <- round(exp(runif(k, log(40), log(400)))); list(n1 = pmax(10, round(n2 * ratio)), n2 = n2) }
draw <- function(type, k, rate, mu, tau, ratio = 1) {
  s <- arms(k, ratio); theta <- rnorm(k, mu, tau); base <- rnorm(k, 0, .4)
  if (type == "OR")  { x1 <- rbinom(k, s$n1, plogis(qlogis(rate) + base + theta)); x2 <- rbinom(k, s$n2, plogis(qlogis(rate) + base))
                       return(list(a = x1, b = s$n1 - x1, c = x2, d = s$n2 - x2)) }
  if (type == "PLO") return(list(x = rbinom(k, s$n2, plogis(qlogis(rate) + theta)), n = s$n2))
  if (type == "IR")  return(list(x = rpois(k, s$n2 * rate * exp(theta)), t = s$n2))
  list(x1 = rpois(k, s$n1 * rate * exp(base + theta)), t1 = s$n1, x2 = rpois(k, s$n2 * rate * exp(base)), t2 = s$n2)
}
