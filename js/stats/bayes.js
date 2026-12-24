// =============================================================================
// bayes.js — Profile likelihood and Bayesian meta-analysis
// =============================================================================
// Extracted from analysis.js.  analysis.js re-exports everything via:
//   export * from "./bayes.js";
//
// Exports
// -------
//   profileLikCI(studies, alpha)
//   profileLikTau2(studies, opts)
//   bayesMeta(studies, opts)
//   priorSensitivity(studies, opts)
//
// Dependencies
// ------------
//   tau2.js      logLik(), tau2_REML(), tau2_ML(), tau2Step()  [no circular dep]
//   utils.js     chiSquareQuantile, normalCDF, sum, bisect
//   constants.js BISECTION_ITERS, MIN_VAR

import { logLik, tau2_REML, tau2_ML, tau2Step } from "./tau2.js";
import { chiSquareQuantile, normalCDF, sum, bisect } from "../core/utils.js";
import { BISECTION_ITERS, MIN_VAR } from "../core/constants.js";

// ================= PROFILE TAU² =================
// For a fixed pooled mean μ, find τ² ≥ 0 that maximises L(μ, τ²).
// Solves the 1-D score equation via bisection:
//   score(τ²) = ½ Σ [(yᵢ−μ)²/(vᵢ+τ²)² − 1/(vᵢ+τ²)] = 0
// With very unequal variances L can have several maxima, so the score is followed from 0 to where it stays negative: beyond the largest (yᵢ−μ)² − vᵢ.
// Every term changes slowly in log(vᵢ + τ²), so steps of a factor 1.5 in min(v) + τ² are small enough. Of all maxima the highest is taken.
function profileTau2(studies, mu, tol) {
  let least = Infinity, end = 0;
  for (const d of studies) { least = Math.min(least, Math.max(d.vi, MIN_VAR)); end = Math.max(end, (d.yi - mu) ** 2 - d.vi); }
  function score(t2) {
    let s = 0;
    for (const d of studies) {
      const v = d.vi + t2;
      s += (d.yi - mu) ** 2 / (v * v) - 1 / v;
    }
    return s;
  }

  const maxima = [];
  let from = 0, rising = score(0) > 0;
  if (!rising) maxima.push(0);
  while (from < end) {
    const to = Math.min(end, 1.5 * (least + from) - least), up = to < end && score(to) > 0;
    if (rising && !up) {
      let lo = from, hi = to;
      for (let i = 0; i < BISECTION_ITERS && hi - lo >= Math.min(tol, 1e-6 * (lo + least)); i++) {
        const mid = (lo + hi) / 2;
        if (score(mid) > 0) lo = mid; else hi = mid;
      }
      maxima.push((lo + hi) / 2);
    }
    from = to; rising = up;
  }
  return maxima.length === 1 ? maxima[0] : maxima.reduce((a, b) => logLik(studies, mu, b) > logLik(studies, mu, a) ? b : a);
}

// ================= PROFILE LIKELIHOOD CI =================
// CI for the pooled mean μ by inverting the likelihood ratio test:
//   { μ : 2[L(μ̂,τ̂²) − L_p(μ)] ≤ χ²_{1,1−α} }
// where L_p(μ) = L(μ, profileTau2(μ)).
// Always uses ML internally regardless of the selected τ² estimator.
// Hardy & Thompson (1996) Stat Med 15:619–629.
// Returns [lower, upper].
export function profileLikCI(studies, alpha = 0.05) {
  const k = studies.length;
  if (k <= 1) return [NaN, NaN];
  const tol = tau2Step(studies.map(d => d.vi));

  // The maximum. tau2_ML() can end in the lower of two maxima, so start from the best of its τ² and a series of others: 0 to the squared range of the
  // effects, beyond which the likelihood falls, in steps of a factor 1.5 in min(v) + τ². Then go on as long as another τ² fits better
  const atTau2 = t2 => {
    const w = studies.map(d => 1 / (d.vi + t2)), W = sum(w), mu = studies.reduce((acc, d, i) => acc + w[i] * d.yi, 0) / W;
    return { W, mu, ll: logLik(studies, mu, t2) };
  };
  const [lowest, highest, least] = studies.reduce(([a, b, v], d) => [Math.min(a, d.yi), Math.max(b, d.yi), Math.min(v, d.vi)], [Infinity, -Infinity, Infinity]);
  let tau2ml = tau2_ML(studies).tau2, best = atTau2(tau2ml).ll, W, muHat, lMax;
  for (let v = Math.max(least, MIN_VAR), t2 = 0; t2 < (highest - lowest) ** 2; v *= 1.5, t2 = v - Math.max(least, MIN_VAR)) {
    const { ll } = atTau2(t2);
    if (ll > best + 1e-9) { best = ll; tau2ml = t2; }
  }
  for (let i = 0; i < 100; i++) {
    ({ W, mu: muHat, ll: lMax } = atTau2(tau2ml));
    const better = profileTau2(studies, muHat, tol);
    if (!(logLik(studies, muHat, better) > lMax + 1e-9)) break;
    tau2ml = better;
  }
  const cutoff = chiSquareQuantile(1 - alpha, 1) / 2;  // ½ χ²_{1,1−α}

  // plObj(mu) > 0 inside the CI, < 0 outside.
  function plObj(mu) {
    return logLik(studies, mu, profileTau2(studies, mu, tol)) - (lMax - cutoff);
  }

  // Half-width of the search bracket: start at the Wald SE and expand if needed.
  const seApprox = Math.sqrt(1 / W);
  function findBound(sign) {
    let delta = 2 * seApprox;
    while (plObj(muHat + sign * delta) > 0) delta *= 2;
    let lo = 0, hi = delta;
    for (let i = 0; i < BISECTION_ITERS; i++) {
      const mid = (lo + hi) / 2;
      if (plObj(muHat + sign * mid) > 0) lo = mid; else hi = mid;
    }
    return muHat + sign * (lo + hi) / 2;
  }

  return [findBound(-1), findBound(+1)];
}

// ================= PROFILE LIKELIHOOD FOR τ² =================
// Computes the profile log-likelihood curve L_p(τ²) by substituting the
// closed-form RE mean μ̂(τ²) = Σwᵢyᵢ / Σwᵢ (wᵢ = 1/(vᵢ+τ²)) at each τ².
//
// For ML:   L_p(τ²) = −½ Σ[log(vᵢ+τ²) + (yᵢ−μ̂)²/(vᵢ+τ²)]
// For REML: L_p(τ²) = L_ML(τ²) − ½ log(Σwᵢ)
//
// The 95% CI for τ² is the set where 2(lMax − L_p(τ²)) ≤ χ²(1, 0.95),
// found by bisection. The lower bound is clipped to 0.
export function profileLikTau2(studies, opts = {}) {
  const k      = studies.length;
  const method = opts.method ?? "REML";
  const nGrid  = opts.nGrid  ?? 200;
  const alpha  = opts.alpha  ?? 0.05;

  if (k < 2)
    return { error: "Profile likelihood requires at least 2 studies (got " + k + ")" };
  if (method !== "ML" && method !== "REML")
    return { error: 'method must be "ML" or "REML" (got "' + method + '")' };

  function evalProfile(tau2) {
    let W = 0, Wmu = 0;
    for (const d of studies) {
      const w = 1 / (d.vi + tau2);
      W   += w;
      Wmu += w * d.yi;
    }
    const mu = Wmu / W;
    let ll = logLik(studies, mu, tau2);
    if (method === "REML") ll -= 0.5 * Math.log(W);
    return ll;
  }

  const tau2hat = (method === "REML" ? tau2_REML(studies) : tau2_ML(studies)).tau2;
  const lMax    = evalProfile(tau2hat);
  const chi2thresh = chiSquareQuantile(1 - alpha, 1);
  const lCrit   = lMax - chi2thresh / 2;

  // ---- Find upper bracket, also the end of the plot: double until well below lCrit. The start is in the units of the data ----
  let hi = Math.max(tau2hat * 4, studies.reduce((a, d) => Math.min(a, d.vi), Infinity));
  while (evalProfile(hi) > lCrit - 4) hi *= 2;

  // ---- CI lower bound ----
  let ciLow;
  if (evalProfile(0) >= lCrit) {
    ciLow = 0;
  } else {
    ciLow = bisect(mid => lCrit - evalProfile(mid), 0, tau2hat);
  }

  // ---- CI upper bound: bisect on [tau2hat, hi] ----
  const ciHigh = bisect(mid => evalProfile(mid) - lCrit, tau2hat, hi);

  // ---- Build grid from 0 to hi, compute shifted log-likelihood ----
  // Uniform spacing in τ = √τ² so the curve is equally smooth in both display
  // modes: in τ-space the points are evenly spread; in τ²-space the quadratic
  // spacing provides finer resolution near 0 where the function is steepest.
  const grid = new Float64Array(nGrid);
  const ll   = new Float64Array(nGrid);
  const stepTau = Math.sqrt(hi) / (nGrid - 1);
  for (let i = 0; i < nGrid; i++) {
    const tau = i * stepTau;
    const t   = tau * tau;
    grid[i]  = t;
    ll[i]    = evalProfile(t) - lMax;   // shifted so peak = 0
  }

  return {
    grid,
    ll,
    tau2hat,
    lMax,
    lCrit,
    lCritRel: lCrit - lMax,             // ≈ −1.921 for 95%
    ciLow,
    ciHigh,
    alpha,
    method,
    k,
    alpha,
  };
}

// ================= BAYESIAN META-ANALYSIS =================
// Normal-normal random-effects model. Given τ, μ has a normal posterior, so only a
// 1-D integral over τ is left; no MCMC is needed.
//
// Prior:    μ ~ N(μ₀, σ_μ²)      τ ~ HalfNormal(σ_τ)
//
// Given τ, with wᵢ = 1/(vᵢ+τ²):
//   p(μ | τ, y) = N(m, V),   1/V = 1/σ_μ² + Σ wᵢ,   m = V·[μ₀/σ_μ² + Σ wᵢyᵢ]
//   log p(τ | y) = ½[log V + Σ log wᵢ − Σ wᵢyᵢ² + m²/V] − τ²/(2σ_τ²) + const
//
// The posterior of τ can be much narrower than its prior or sit against 0, with a long tail. So
// the integral runs over u, with τ = c·sinh(u): even steps near 0, growing steps further out.
// A scan finds the range that holds the posterior, then Simpson's rule is used on that range.
// c is the SE of a typical study, so results do not depend on the units of the effect.
//
// The marginal posterior of μ is the mixture ∫ N(μ; m, V) p(τ | y) dτ.
const BAYES_SCAN  = 400;    // points in the scan
const BAYES_NODES = 401;    // Simpson nodes, odd
const BAYES_DROP  = 40;     // ignore τ where the log posterior is this far below its maximum

export function bayesMeta(studies, opts = {}) {
  const k         = studies.length;
  const mu0       = opts.mu0       ?? 0;
  const sigma_mu  = opts.sigma_mu  ?? 1;
  const sigma_tau = opts.sigma_tau ?? 0.5;
  const alpha     = opts.alpha     ?? 0.05;
  // Points of the density curves for the plots; they do not affect the estimates.
  const nGrid = opts.nGrid ?? 300;
  const nMu   = opts.nMu   ?? 300;

  if (k < 2)         return { error: "Bayesian meta-analysis requires at least 2 studies." };
  if (sigma_mu  <= 0) return { error: "sigma_mu must be positive." };
  if (sigma_tau <= 0) return { error: "sigma_tau must be positive." };

  const ys = studies.map(d => d.yi);
  const vs = studies.map(d => Math.max(d.vi, MIN_VAR));
  const precMu = 1 / (sigma_mu * sigma_mu);

  // Posterior of μ given τ, and log[p(y | τ) p(τ)] up to a constant. Also the same with μ = 0,
  // for the Bayes factor. Effects are taken relative to μ₀, which avoids cancellation.
  function atTau(tau) {
    const tau2 = tau * tau;
    let P = precMu, S = 0, SS = 0, SS0 = 0, logDetV = 0;
    for (let i = 0; i < k; i++) {
      const w = 1 / (vs[i] + tau2), d = ys[i] - mu0;
      P += w; S += w * d; SS += w * d * d; SS0 += w * ys[i] * ys[i]; logDetV -= Math.log(w);
    }
    const prior = -tau2 / (2 * sigma_tau * sigma_tau);
    return { m: mu0 + S / P, V: 1 / P,
             logp:  -0.5 * (Math.log(P / precMu) + logDetV + SS - S * S / P) + prior,
             logp0: -0.5 * (logDetV + SS0) + prior };
  }

  // Above the SD of the effects the likelihood falls, so the posterior falls at least as fast as
  // the prior: beyond √(SD² + 80σ_τ²) it is below e⁻⁴⁰ of its maximum.
  const c     = 1 / Math.sqrt(vs.reduce((s, v) => s + 1 / v, 0) / k);
  const yMean = sum(ys) / k;
  const spread2 = [yMean, mu0, 0].reduce((a, m) => Math.max(a, ys.reduce((s, y) => s + (y - m) ** 2, 0)), 0);
  const uTop  = Math.asinh(Math.sqrt(spread2 + 2 * BAYES_DROP * sigma_tau * sigma_tau) / c);

  // Integrates exp(atTau(τ)[key]) over τ: range from a scan, then Simpson. Node fields:
  // d = density of u, w = weight (both scaled to a total of 1); h = step in u.
  function integrate(key) {
    const at = u => { const a = atTau(c * Math.sinh(u)); a.logd = a[key] + Math.log(Math.cosh(u)); return a; };
    // Again on the range found, as long as it has only a few points of the scan: with effects far beyond the prior the peak is narrower than one step
    let uLo = 0, uHi = uTop, points = 0;
    for (let pass = 0; pass < 10 && points < 10; pass++) {
      const from = uLo, step = (uHi - uLo) / (BAYES_SCAN - 1);
      const scan = Array.from({ length: BAYES_SCAN }, (_, i) => at(from + step * i).logd);
      const top  = scan.reduce((a, b) => Math.max(a, b), -Infinity);
      const inside = scan.map(l => l > top - BAYES_DROP), first = inside.indexOf(true), last = inside.lastIndexOf(true);
      points = last - first + 1;
      uLo = from + step * Math.max(0, first - 1);
      uHi = from + step * Math.min(BAYES_SCAN - 1, last + 1);
    }
    const h   = (uHi - uLo) / (BAYES_NODES - 1);
    const nodes = Array.from({ length: BAYES_NODES }, (_, i) => {
      const u = uLo + i * h;
      return { ...at(u), tau: c * Math.sinh(u) };
    });
    const peak = nodes.reduce((a, n) => Math.max(a, n.logd), -Infinity);
    let total = 0;
    nodes.forEach((n, i) => {
      n.d = Math.exp(n.logd - peak);
      n.w = n.d * (i === 0 || i === BAYES_NODES - 1 ? 1 : i % 2 ? 4 : 2) * h / 3;
      total += n.w;
    });
    nodes.forEach(n => { n.w /= total; n.d /= total; });
    return { nodes, h, uLo, logTotal: peak + Math.log(total) };
  }
  const { nodes, h, uLo, logTotal } = integrate("logp");
  const mean = f => nodes.reduce((s, n) => s + n.w * f(n), 0);

  // ---- Marginal posterior of τ ----
  const tauMean = mean(n => n.tau);
  const tauSD   = Math.sqrt(mean(n => (n.tau - tauMean) ** 2));

  // CDF over pairs of steps by Simpson, inside a pair by integrating its parabola.
  const quantileTau = p => {
    let F = 0;
    for (let i = 0; i + 2 < BAYES_NODES; i += 2) {
      const [a, b, e] = [nodes[i].d, nodes[i + 1].d, nodes[i + 2].d];
      const step = (a + 4 * b + e) * h / 3;
      if (F + step >= p || i + 3 === BAYES_NODES) {
        const part = x => h * (a * x + (4 * b - 3 * a - e) * x * x / 4 + (a - 2 * b + e) * x ** 3 / 6);
        const x = bisect(x => p - F - part(x), 0, 2);
        return c * Math.sinh(uLo + (i + x) * h);
      }
      F += step;
    }
  };
  const tauCI = [quantileTau(alpha / 2), quantileTau(1 - alpha / 2)];

  // ---- Marginal posterior of μ ----
  const muMean = mean(n => n.m);
  const muSD   = Math.sqrt(mean(n => n.V + (n.m - muMean) ** 2));   // law of total variance
  const muCDF  = x => mean(n => normalCDF((x - n.m) / Math.sqrt(n.V)));
  const quantileMu = p => {
    let lo = muMean - 2 * muSD, hi = muMean + 2 * muSD;
    while (muCDF(lo) > p) lo -= 2 * muSD;
    while (muCDF(hi) < p) hi += 2 * muSD;
    return bisect(x => p - muCDF(x), lo, hi);
  };
  const muCI = [quantileMu(alpha / 2), quantileMu(1 - alpha / 2)];

  // With a prior far too extreme, the numbers overflow, or the posterior of μ is narrower than the steps between the numbers
  // that the computer has around it: then nothing below would be right
  const lost = ![muMean, muSD, ...muCI, tauMean, tauSD, ...tauCI].every(isFinite)
    || Math.sqrt(nodes.reduce((a, n) => Math.min(a, n.V), Infinity)) < 100 * Number.EPSILON * Math.abs(muMean);
  if (lost) return { error: "invalid_input", message: "The posterior cannot be calculated with these priors: the numbers are too extreme." };

  // ---- Bayes factor BF₁₀ (H₁: μ ~ prior vs H₀: μ = 0) ----
  // p(y | H₁) / p(y | H₀), with the same prior for τ. Equal to the Savage-Dickey ratio (prior over
  // posterior density at μ = 0), but also accurate when the posterior density at 0 is tiny.
  const logBF10  = logTotal - integrate("logp0").logTotal;
  const BF10     = Math.exp(logBF10);
  const BF01     = Math.exp(-logBF10);

  // ---- Density curves for the plots ----
  // τ: even steps from 0 to where the density is below 1/1000 of its maximum, or only over the peak if
  // that is narrow and far from 0. tauWeights are probabilities per step and add up to 1.
  const logDens = nodes.map(n => n.logd - Math.log(Math.hypot(1, n.tau / c)));
  const dMax    = logDens.reduce((a, b) => Math.max(a, b), -Infinity);
  let last = BAYES_NODES - 1;
  while (last > 1 && logDens[last - 1] < dMax - Math.log(1000)) last--;
  const tauMax  = Math.max(nodes[last].tau, 1.05 * tauCI[1]);
  let first = 0;
  while (first < last - 1 && logDens[first + 1] < dMax - Math.log(1000)) first++;
  const narrow  = tauMax - nodes[first].tau < 0.1 * tauMax;
  const tauMin  = narrow ? Math.min(nodes[first].tau, tauCI[0]) : 0;
  const tauGrid = Float64Array.from({ length: nGrid }, (_, g) => tauMin + ((narrow ? nodes[last].tau : tauMax) - tauMin) * g / (nGrid - 1));
  const raw     = tauGrid.map(tau => Math.exp(atTau(tau).logp - dMax));
  const rawSum  = raw.reduce((a, b) => a + b, 0);
  const tauWeights = raw.map(r => r / rawSum);

  const muGrid    = Float64Array.from({ length: nMu }, (_, j) => muMean + muSD * 12 * (j / (nMu - 1) - 0.5));
  const muDensity = muGrid.map(x => mean(n => Math.exp(-0.5 * (x - n.m) ** 2 / n.V) / Math.sqrt(2 * Math.PI * n.V)));

  return {
    mu0, sigma_mu, sigma_tau, alpha,
    muMean, muSD, muCI,
    tauMean, tauSD, tauCI,
    tauGrid, tauWeights,
    muGrid, muDensity,
    k,
    BF10, BF01, logBF10,
    convergence: { converged: true, iters: 0, maxIters: 0, reason: null, source: 'bayesMeta' },
  };
}

// ---------------------------------------------------------------------------
// priorSensitivity(studies, opts) → array of rows
// ---------------------------------------------------------------------------
// Runs bayesMeta() over a grid of (sigma_mu, sigma_tau) pairs and returns a
// summary row for each combination. No new math — wraps bayesMeta().
//
// opts:
//   mu0          — prior mean for μ (default 0)
//   sigmaMuGrid  — array of σ_μ values (default [0.5, 1, 2])
//   sigmaTauGrid — array of σ_τ values (default [0.25, 0.5, 1])
//   alpha        — credible interval width (default 0.05)
//
// Returns: array of { sigma_mu, sigma_tau, muMean, muCI, BF10 }
//   (one object per grid cell, ordered σ_τ outer / σ_μ inner)
// ---------------------------------------------------------------------------
export function priorSensitivity(studies, opts = {}) {
  const {
    mu0          = 0,
    sigmaMuGrid  = [0.5, 1, 2],    // deliberate fixed grid — not exposed in UI
    sigmaTauGrid = [0.25, 0.5, 1], // deliberate fixed grid — not exposed in UI
    alpha        = 0.05,
  } = opts;
  const rows = [];
  for (const sigma_tau of sigmaTauGrid) {
    for (const sigma_mu of sigmaMuGrid) {
      const r = bayesMeta(studies, { mu0, sigma_mu, sigma_tau, alpha });
      rows.push({
        sigma_mu,
        sigma_tau,
        muMean: r.error ? NaN : r.muMean,
        muCI:   r.error ? [NaN, NaN] : r.muCI,
        BF10:   r.error ? NaN : r.BF10,
      });
    }
  }
  return rows;
}
