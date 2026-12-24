// =============================================================================
// glmm.js — Pooling with a generalized linear mixed model (GLMM)
// =============================================================================
// The counts have their exact distribution, and the true effects are normal:
//   θᵢ ~ N(μ, τ²),  log-likelihood = Σ log ∫ P(counts of study i | θ) · N(θ; μ, τ²) dθ,  maximised over μ and τ ≥ 0.
//
//   type  counts given θ (Stijnen, Hamza & Özdemir 2010)                      metafor's rma.glmm
//   OR    a ~ noncentral hypergeometric, given a + c and the group sizes (10)  measure="OR",   model="CM.EL"
//   IRR   x1 ~ binomial(x1 + x2, expit(θ + log(t1/t2)))                  (15)  measure="IRR",  model="CM.EL"
//   PLO   x ~ binomial(n, expit(θ))                                       (7)  measure="PLO"
//   IR    x ~ Poisson(t·exp(θ))                                          (13)  measure="IRLN"
//
// The raw counts enter the fit, without continuity correction. yi and vi are used only for I² (typical variance) and to
// recognise studies that failed validation (as in meta(), these are skipped and not counted).
//
// Exports
// -------
//   glmm(studies, type, ciMethod, alpha)        the fields of meta(), and isGLMM, type, k, kLeftOut
//   glmmSubset(studies, type, ciMethod, alpha)  the same for a part of the studies: a subgroup, leave-one-out, a cumulative step
//   glmmLogLik(studies, type, mu, tau2)         log-likelihood relative to the saturated model (each study at its own estimate)
//
// Numerical choices and the comparison with metafor: docs/benchmark-data.md, section "GLMM".
//
// Dependencies: utils.js, constants.js, quadrature.js, analysis.js (validStudies, meta; circular, but only called inside functions).
// =============================================================================

import { tCritical, normalCDF, normalQuantile, tCDF, chiSquareQuantile, sum } from "../core/utils.js";
import { MIN_VAR } from "../core/constants.js";
import { GH30_X, GH30_W, GL20_X, GL20_W } from "../core/quadrature.js";
import { meta, validStudies } from "./analysis.js";

const TAU_MAX = 100;                                  // end of the search for τ
const MAX_ITER = 100;
const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);
const NOISE = 1e-9;                                   // differences this small in the log-likelihood are not used to choose a maximum

// ================= LIKELIHOOD OF ONE STUDY =================
// Each function returns null if the study has no information about θ, otherwise
//   at(θ, out)  sets out to the log-likelihood (0 at its highest point) and its first two derivatives
//   end         −1 or 1 if the count is the lowest or highest possible, so that the study's own estimate is −∞ or ∞; otherwise 0
//   home        the study's own estimate; if that is infinite, about where the likelihood levels off

const xlogx = (x, n) => x > 0 ? x * Math.log(x / n) : 0;

function binomial(x, n, offset) {
  if (n === 0) return null;
  const end = x === 0 ? -1 : x === n ? 1 : 0, top = xlogx(x, n) + xlogx(n - x, n);
  return {
    end, home: (end ? end * Math.log(n) : Math.log(x / (n - x))) - offset,
    at(theta, out) {
      const e = theta + offset, p = 1 / (1 + Math.exp(-e)), q = 1 / (1 + Math.exp(e));
      // log(1 + eᵉ) = max(e, 0) + log(1 + e^−|e|) does not overflow
      const small = Math.log1p(Math.exp(-Math.abs(e)));
      out[0] = -(x > 0 ? x * (Math.max(-e, 0) + small) : 0) - (x < n ? (n - x) * (Math.max(e, 0) + small) : 0) - top;
      out[1] = x * q - (n - x) * p;
      out[2] = -n * p * q;
    },
  };
}

function poisson(x, t) {
  const home = Math.log(Math.max(x, 1) / t);
  return {
    end: x === 0 ? -1 : 0, home,
    at(theta, out) {
      const m = t * Math.exp(theta);
      out[0] = x > 0 ? x * (theta - home - Math.expm1(theta - home)) : -m;
      out[1] = x - m;
      out[2] = -m;
    },
  };
}

// log x! without x·log x − x + ½·log(2πx): Stirling's series, exact to 1e-14 from 16 on
const stirling = x => (1 / 12 - (1 / 360 - (1 / 1260 - 1 / (1680 * x * x)) / (x * x)) / (x * x)) / x;
const FACTORIAL = [0]; for (let x = 1; x < 16; x++) FACTORIAL.push(FACTORIAL[x - 1] + Math.log(x));           // log x!
const logFactorial = x => x < 16 ? FACTORIAL[x] : (x + 0.5) * Math.log(x) - x + LOG_SQRT_2PI + stirling(x);
// log((x + s)! / x!) − s·log(x) + s, without loss of digits when x is large (log(x) is taken as 0 for x = 0)
const change = (x, s) => x >= 16 && x + s >= 16 ? (x + s + 0.5) * Math.log1p(s / x) + stirling(x + s) - stirling(x)
  : logFactorial(x + s) - logFactorial(x) - (x > 0 ? s * Math.log(x) : 0) + s;

// a events of n1 and c of n2, given a + c. With w(j) = C(n1, j)·C(n2, t − j), P(a | θ) = w(a)e^(aθ) / Σⱼ w(j)e^(jθ).
// The sum starts at its largest term and stops where the terms no longer count, so its length depends on the SD, not on the counts.
// With an SD above 60 it takes only every h-th term, h = SD/2, times h: for a smooth bell shape that is wrong by a factor of about e^(−2π²·4).
function hypergeometric(a, n1, c, n2) {
  const t = a + c, lo = Math.max(0, t - n2), hi = Math.min(t, n1);
  if (lo === hi) return null;
  const step = j => (n1 - j) * (t - j) / ((j + 1) * (n2 - t + j + 1));      // w(j + 1) / w(j)
  const log0 = x => x > 0 ? Math.log(x) : 0;
  // log w(j)/w(i) + (j − i)·θ
  const logRatio = (i, j, theta) => {
    const s = j - i, x = n2 - t + i;
    return s * (log0(n1 - i) + log0(t - i) - log0(i) - log0(x) + theta) - change(i, s) - change(n1 - i, -s) - change(t - i, -s) - change(x, s);
  };
  const known = hi - lo < 1e4 ? new Float64Array(hi - lo + 1).fill(NaN) : null;
  const logW = j => {                                 // log w(j)/w(a)
    if (!known) return logRatio(a, j, 0);
    if (Number.isNaN(known[j - lo])) known[j - lo] = logRatio(a, j, 0);
    return known[j - lo];
  };
  let top = 0;
  const at = (theta, out) => {
    // The largest term: step(j − 1)·e^θ = 1 is a quadratic equation in j, here divided by max(1, e^θ)
    const u = Math.exp(Math.min(theta, 0)), v = Math.exp(-Math.max(theta, 0));
    const A = u - v, B = (n1 + t + 2) * u + (n2 - t) * v, C = (n1 + 1) * (t + 1) * u, root = Math.sqrt(Math.max(0, B * B - 4 * A * C));
    const m = Math.min(hi, Math.max(lo, Math.floor(B > 0 ? 2 * C / (B + root) : (B - root) / (2 * A))));
    const odds = Math.exp(theta), inverse = Math.exp(-theta);
    let S = 1, S1 = 0, S2 = 0;                        // sums of the terms, times 1, j − m and (j − m)²
    const variance = 1 / (1 / (m + 1) + 1 / (n1 - m + 1) + 1 / (t - m + 1) + 1 / (n2 - t + m + 1)), h = Math.floor(Math.sqrt(variance) / 2);
    if (h >= 30) {
      for (const d of [h, -h]) for (let s = d; ; s += d) { const r = Math.exp(logRatio(m, m + s, theta)); if (r < 1e-18) break; S += r; S1 += r * s; S2 += r * s * s; }
      S *= h; S1 *= h; S2 *= h;
    } else {
      for (let j = m, r = 1; j < hi;) { r *= step(j) * odds; j++; if (r < 1e-18 * S) break; S += r; S1 += r * (j - m); S2 += r * (j - m) ** 2; }
      for (let j = m, r = 1; j > lo;) { j--; r *= inverse / step(j); if (r < 1e-18 * S) break; S += r; S1 += r * (j - m); S2 += r * (j - m) ** 2; }
    }
    const mean = S1 / S;
    out[0] = -(logW(m) + (m - a) * theta + Math.log(S)) - top;
    out[1] = a - m - mean;
    out[2] = -(S2 / S - mean * mean);
  };
  if (a === lo) return { end: -1, home: -Math.log(step(lo)), at };
  if (a === hi) return { end: 1, home: -Math.log(step(hi - 1)), at };
  // Own estimate: the θ at which a is the expected count
  const out = [0, 0, 0];
  let home = Math.log((a + 0.5) * (n2 - c + 0.5) / ((n1 - a + 0.5) * (c + 0.5))), below = -Infinity, above = Infinity;
  for (let i = 0; i < MAX_ITER; i++) {
    at(home, out);
    if (out[1] > 0) below = home; else above = home;
    const step = Math.max(-2, Math.min(2, -out[1] / out[2])), next = home + step;
    if (Math.abs(step) < 1e-9) break;
    home = next > below && next < above ? next : (below + above) / 2;
  }
  at(home, out); top = out[0];
  return { end: 0, home, at };
}

// The counts of a study, by type. All must be whole numbers.
const MODELS = {
  OR:  { counts: ["a", "b", "c", "d"], study: s => hypergeometric(s.a, s.a + s.b, s.c, s.c + s.d), infinite: "for example, no events in one of the groups in any study" },
  IRR: { counts: ["x1", "x2"], study: s => binomial(s.x1, s.x1 + s.x2, Math.log(s.t1 / s.t2)), infinite: "no events in one of the groups in any study" },
  PLO: { counts: ["x", "n"], study: s => binomial(s.x, s.n, 0), infinite: "no events in any study, or only events" },
  IR:  { counts: ["x"], study: s => poisson(s.x, s.t), infinite: "no events in any study" },
};

// ================= MEMO =================
// Results are kept as long as their studies exist (so study objects must not be changed after compute()): the result of glmm() per studies array, as in
// meta(), and under that per set of studies, whatever their order. Leave-one-out, cumulative analysis and subgroups have subsets in common, and
// the screen and each report ask for them again; each is fitted once. The likelihood of a study, which can hold a long table, is shared by all of them.
const _cache = new WeakMap();
function memo(owner, key, make) {
  let m = _cache.get(owner);
  if (!m) _cache.set(owner, m = new Map());
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}
let _ids = 0;
const studyId = s => memo(s, "id", () => ++_ids);
const likelihood = (s, type) => memo(s, type, () => MODELS[type].study(s));      // null: no information

// ================= INTEGRAL OVER THE TRUE EFFECT =================
// Adds log ∫ P(counts | μ + τz) φ(z) dz of one study and its derivatives to `total`. With l the study's log-likelihood and the
// expectations over z given the counts, the derivatives are exact:
//   ∂μ = E[l′], ∂τ = E[z l′], ∂μμ = E[l″] + Var(l′), ∂μτ = E[z l″] + Cov(l′, z l′), ∂ττ = E[z² l″] + Var(z l′)
// For a study that is precise compared with τ, E[l″] and Var(l′) are large and nearly cancel, so rounding errors would count. There it uses the
// same derivatives taken of φ instead of P:
//   ∂μ = E[z]/τ, ∂τ = (E[z²] − 1)/τ, ∂μμ = (Var(z) − 1)/τ², ∂μτ = (Cov(z, z²) − 2E[z])/τ², ∂ττ = (Var(z²) − 3E[z²] + 1)/τ²
//
// Adaptive Gauss-Hermite with 30 points: centred at the highest point of the integrand and scaled by its curvature. That has an error
// below 1e-9 if τ ≤ 1 or the integrand is narrow. For a wide one, one-sided when a study has few events, it is not enough (1e-4 at τ = 3);
// there, Gauss-Legendre over intervals that become wider away from that highest point and from where the likelihood levels off (below 1e-10).
const out = new Float64Array(3);

function addStudy(study, mu, tau, total) {
  const { at, home } = study;
  at(mu, out);
  if (tau === 0) {
    total.ll += out[0]; total.m += out[1]; total.mm += out[2]; total.tt += out[2] + out[1] * out[1];
    return;
  }
  // Highest point of l(μ + τz) − z²/2, which is concave: it is between 0 and both τl′(μ) and the further one of `home` and τl′(home)
  const zHome = (home - mu) / tau, slope = tau * out[1];
  at(home, out);
  const info = -out[2] * tau * tau, zEnd = tau * out[1];
  let lo = slope < 0 ? Math.max(slope, Math.min(zHome, zEnd)) : 0, hi = slope < 0 ? 0 : Math.min(slope, Math.max(zHome, zEnd));
  let z0 = Math.min(hi, Math.max(lo, (zHome * info + zEnd) / (1 + info))), width = 1;
  for (let i = 0; i < MAX_ITER; i++) {
    at(mu + tau * z0, out);
    const g = tau * out[1] - z0, h = tau * tau * out[2] - 1;
    width = 1 / Math.sqrt(-h);
    if (g > 0) lo = z0; else hi = z0;
    if (Math.abs(g / h) < 1e-5 * width) break;
    const next = z0 - g / h;
    z0 = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  at(mu + tau * z0, out);
  const peak = out[0] - z0 * z0 / 2;
  let S = 0, l1 = 0, z1 = 0, l2 = 0, z2 = 0, zz2 = 0, l11 = 0, z11 = 0, zz11 = 0, last = 1;
  let u1 = 0, u2 = 0, u3 = 0, u4 = 0;                 // moments of z − z0
  const node = (z, w) => {
    at(mu + tau * z, out);
    const f = Math.exp(out[0] - z * z / 2 - peak), p = w * f;
    last = f;
    if (!(p > 0)) return;                             // also avoids 0 · ∞
    const d = out[1], dd = out[2];
    S += p; l1 += p * d; z1 += p * z * d; l2 += p * dd; z2 += p * z * dd; zz2 += p * z * z * dd;
    l11 += p * d * d; z11 += p * z * d * d; zz11 += p * z * z * d * d;
    const u = z - z0, uu = u * u;
    u1 += p * u; u2 += p * uu; u3 += p * uu * u; u4 += p * uu * uu;
  };
  if (tau <= 1 || tau * width <= 0.3) {
    const scale = Math.SQRT2 * width;
    for (let q = 0; q < GH30_X.length; q++) node(z0 + scale * GH30_X[q], scale * GH30_W[q] * Math.exp(GH30_X[q] ** 2));
  } else {
    const breaks = [];
    for (const [centre, first] of [[z0, 4 * width], [zHome, 5 / tau]]) {
      breaks.push(centre);
      for (let d = first, w = first; d < 100; w *= 2, d += w) breaks.push(centre - d, centre + d);
    }
    breaks.sort((x, y) => x - y);
    for (const side of [-1, 1]) {
      const ends = breaks.filter(x => side * (x - z0) > 0);
      if (side < 0) ends.reverse();
      last = 1;
      for (let i = 0, from = z0; i < ends.length && last > 1e-18; i++) {
        const parts = Math.ceil(Math.abs(ends[i] - from) / 5), half = Math.abs(ends[i] - from) / parts / 2;
        for (let part = 0; part < parts && last > 1e-18; part++) {        // the integrand has one peak, so it can stop once it is negligible
          const middle = from + side * half * (2 * part + 1);
          for (let q = 0; q < GL20_X.length; q++) node(middle + side * half * GL20_X[q], half * GL20_W[q]);
        }
        from = ends[i];
      }
    }
  }
  total.ll += peak + Math.log(S) - LOG_SQRT_2PI;
  if (width * width < 0.5) {
    u1 /= S; u2 /= S; u3 /= S; u4 /= S;
    const mean = z0 + u1, v = u2 - u1 * u1, c = u3 - u1 * u2, square = mean * mean + v, tt = tau * tau;       // c = Cov(u, u²)
    total.m += mean / tau; total.t += (square - 1) / tau;
    total.mm += (v - 1) / tt;
    total.mt += (2 * z0 * v + c - 2 * mean) / tt;
    total.tt += (4 * z0 * z0 * v + 4 * z0 * c + u4 - u2 * u2 - 3 * square + 1) / tt;
    return;
  }
  l1 /= S; z1 /= S;
  total.m += l1; total.t += z1;
  total.mm += (l2 + l11) / S - l1 * l1;
  total.mt += (z2 + z11) / S - l1 * z1;
  total.tt += (zz2 + zz11) / S - z1 * z1;
}

// Log-likelihood of all studies and its derivatives. `slope` is its derivative with respect to τ², which is not 0 at τ = 0 (that to τ is).
function evaluate(fits, mu, tau) {
  const r = { mu, tau, ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0 };
  for (const f of fits) addStudy(f, mu, tau, r);
  r.slope = tau > 0 ? r.t / (2 * tau) : r.tt / 2;
  // Exactly 0 is possible with whole numbers: then τ² = 0 must not depend on rounding errors
  if (tau === 0 && Math.abs(r.slope) < NOISE * -r.mm) r.slope = 0;
  return r;
}

// ================= MAXIMISATION =================
// Best μ for a given τ. The log-likelihood is concave in μ, so Newton's method cannot go to another maximum.
// It stops when the next step would be below `tol` standard errors. The error in the log-likelihood is about the square of that.
function bestMu(fits, tau, start, tol = 1e-9) {
  let mu = start, lo = -Infinity, hi = Infinity, r;
  for (let i = 0; i < MAX_ITER; i++) {
    r = evaluate(fits, mu, tau);
    if (r.m > 0) lo = mu; else hi = mu;
    const most = 2 + 2 * tau, step = Math.max(-most, Math.min(most, -r.m / r.mm));
    if (Math.abs(step) < tol / Math.sqrt(-r.mm)) break;
    mu = mu + step > lo && mu + step < hi ? mu + step : (lo + hi) / 2;
  }
  r.curve = r.tt - r.mt * r.mt / r.mm;                // second derivative with respect to τ, with the best μ for each τ
  return r;
}

// x between a, where f > 0, and b, where f < 0, with f(x) = 0: Newton's method, kept between the two.
// f(x) returns [value, derivative, result]; returns the last result.
function solve(f, a, b) {
  let x = (a + b) / 2, r;
  for (let i = 0; i < MAX_ITER; i++) {
    const [value, derivative, result] = f(x);
    r = result;
    if (value > 0) a = x; else b = x;
    const next = x - value / derivative, small = 1e-9 * Math.max(Math.abs(x), 1e-6);
    if (Math.abs(next - x) <= small || Math.abs(b - a) <= small) break;
    x = next > Math.min(a, b) && next < Math.max(a, b) ? next : (a + b) / 2;
  }
  return r;
}

// Highest point of a curve over τ on `grid` and at 0. at(τ, previous, exact) gives the log-likelihood there, with `slope` and `curve`.
// There can be several maxima, so it goes through the grid and refines each one it passes. It must not stop where the likelihood has become low:
// with several precise studies that agree it falls by hundreds before it rises to a higher maximum at a larger τ. It stops only when `bound`,
// above which the likelihood cannot be for this τ or a larger one, is far below the best so far.
// τ = 0 is a maximum if the likelihood falls from there; another one must then be higher by more than numerical noise (some data say nothing
// about τ, such as one person per study). `edge`: still rising at TAU_MAX.
function overTau(at, grid, bound = () => Infinity) {
  const zero = at(0, null, true), points = [zero];
  let best = zero.slope > 0 ? null : zero, before = zero;
  for (const tau of grid) {
    const p = at(tau, before, false);
    if (before.slope > 0 && p.slope <= 0) {
      const top = solve(t => { const r = at(t, before, true); return [r.slope, (r.curve - r.t / t) / (2 * t), r]; }, before.tau, tau);
      points.push(top);
      if (!best || top.ll > best.ll + NOISE) best = top;
    }
    points.push(p); before = p;
    if (best && bound(tau) < best.ll - 20) break;
  }
  const rising = before.slope > 0 && !(best && before.ll <= best.ll + NOISE);
  return { best: rising ? before : best, edge: rising && before.tau === TAU_MAX, points };
}

// Area under the likelihood of a study (1 at its highest point) over θ, in the units of √(2π); infinite if its count is at an end of its range
function area(study, se) {
  if (study.end) return Infinity;
  let total = 0;
  for (const side of [-1, 1])
    for (let from = 0, width = se, largest = 1; largest > 1e-18; from += width, width *= 1.5) {
      largest = 0;
      for (let q = 0; q < GL20_X.length; q++) {
        study.at(study.home + side * (from + width * (1 + GL20_X[q]) / 2), out);
        const f = Math.exp(out[0]);
        total += f * GL20_W[q] * width / 2; largest = Math.max(largest, f);
      }
    }
  return total / Math.sqrt(2 * Math.PI);
}

// The studies with information about the effect (`used`), always in the same order, and the number of other valid ones; or { error }.
// `key` identifies this set of studies.
function select(studies, type) {
  const model = MODELS[type], none = { used: [], kLeftOut: 0 };
  if (!model) return { error: `A GLMM is only available for OR, IRR, PLO and IR (got "${type}").`, ...none };
  const valid = validStudies(studies);
  if (valid.some(s => model.counts.some(c => !Number.isFinite(s[c])))) return { error: `A GLMM requires the raw counts (${model.counts.join(", ")}).`, ...none };
  if (valid.some(s => model.counts.some(c => !Number.isInteger(s[c])))) return { error: `A GLMM requires whole numbers of events and people (${model.counts.join(", ")}).`, ...none };
  const ids = new Map(valid.map(s => [s, studyId(s)]));
  const used = valid.filter(s => likelihood(s, type)).sort((a, b) => ids.get(a) - ids.get(b));
  return { used, kLeftOut: valid.length - used.length, key: `${type}::${used.map(s => ids.get(s))}` };
}

function fit({ error, used, key }, type) {
  if (error) return { error };
  if (used.length < 2) return { error: "A GLMM requires at least 2 studies with information about the effect." };
  return memo(used[0], key, () => maximise(used, type));
}

function maximise(used, type) {
  const fits = used.map(s => likelihood(s, type)), k = fits.length;
  if (fits[0].end && fits.every(f => f.end === fits[0].end)) return { error: `The estimate is infinite (${MODELS[type].infinite}).` };

  // The grid starts well below the smallest standard error of a study, because maxima can be as close together as that
  const own = [0, 0, 0], ses = fits.map(f => { f.at(f.home, own); return 1 / Math.sqrt(-own[2]); });
  const grid = [];
  for (let tau = Math.max(1e-5, Math.min(0.05, 0.3 * Math.min(...ses))); tau < TAU_MAX; tau *= 1.5) grid.push(tau);
  grid.push(TAU_MAX);
  const start = sum(fits.map((f, i) => f.home / ses[i] ** 2)) / sum(ses.map(s => 1 / s ** 2));
  // φ((θ − μ)/τ)/τ ≤ 1/(τ√(2π)), so for no μ can the likelihood of a study be above area/τ, nor above 1
  const areas = fits.map((f, i) => area(f, ses[i]));
  const search = overTau((tau, near, exact) =>
    bestMu(fits, tau, near ? near.mu - near.mt / near.mm * (tau - near.tau) : start, exact ? 1e-9 : 1e-4), grid,
    tau => sum(areas.map(a => Math.log(Math.min(1, a / tau)))));
  if (!search.best || ![search.best.mu, search.best.ll, search.best.mm].every(Number.isFinite)) return { error: "The likelihood could not be maximised: the numbers are too extreme." };
  // If every count is at an end of its range, the likelihood tends to a constant when μ = cτ and τ → ∞: Φ(c) for each study at the upper end and
  // Φ(−c) at the lower end. Its highest value over c > 0 (side 1) or c < 0 (side −1); −∞ if a study is not at an end
  const high = fits.filter(f => f.end > 0).length, low = k - high;
  const farthest = side => fits.some(f => !f.end) ? -Infinity : side * (high - low) > 0 ? xlogx(high, k) + xlogx(low, k) : k * Math.log(0.5);
  if (Math.max(farthest(-1), farthest(1)) > search.best.ll + NOISE) Object.assign(search, { best: search.points[search.points.length - 1], edge: true });
  return { fits, farthest, ...search, zero: search.points[0] };
}

// ================= PROFILE LIKELIHOOD INTERVALS =================
// From the lowest to the highest value with 2·(highest log-likelihood − log-likelihood) ≤ χ²(1), at the best value of the other parameter. If the
// likelihood has two maxima, there can be values in between for which that is not true. A limit is ±Infinity if the likelihood never falls that
// far (see `farthest`), or not before the end of the search for τ.

function profileTau2(f, cut) {
  const points = f.points.slice().sort((a, b) => a.tau - b.tau);
  const cross = (inside, outside) => solve(t => { const r = bestMu(f.fits, t, inside.mu); return [r.ll - cut, r.t, r]; }, inside.tau, outside.tau).tau ** 2;
  const first = points.findIndex(p => p.ll >= cut), last = points.findLastIndex(p => p.ll >= cut);
  return [first === 0 ? 0 : cross(points[first], points[first - 1]), last === points.length - 1 || Math.max(f.farthest(-1), f.farthest(1)) >= cut ? Infinity : cross(points[last], points[last + 1])];
}

// For a given τ the log-likelihood is concave in μ. So each separate piece of the region {(μ, τ): log-likelihood ≥ cut} contains a maximum over τ of
// the best μ for each τ, and those are among f.points. Beyond the outermost of the f.points in the region there is then one limit only.
function profileMu(f, se, cut, side) {
  if (f.farthest(side) >= cut) return side * Infinity;
  // Where the likelihood is below the cut for the best μ, it is for every μ: τ outside the range of the points in the region is not needed
  const points = f.points.slice().sort((a, b) => a.tau - b.tau);
  const from = points[Math.max(0, points.findIndex(p => p.ll >= cut) - 1)].tau, to = (points[points.findLastIndex(p => p.ll >= cut) + 1] ?? points[points.length - 1]).tau;
  const grid = points.map(p => p.tau).filter(tau => tau > 0 && tau >= from && tau <= to);
  const at = mu => overTau(tau => { const r = evaluate(f.fits, mu, tau); r.curve = r.tt; return r; }, grid);
  let inside = side * Math.max(...f.points.filter(p => p.ll >= cut).map(p => side * p.mu));
  for (let step = 2 * se; ; step *= 2) {
    const outside = inside + side * step, p = at(outside);
    if (p.best.ll < cut) {
      const limit = solve(mu => { const r = at(mu); return [r.best.ll - cut, r.best.m, r]; }, inside, outside);
      return limit.edge ? side * Infinity : limit.best.mu;            // at the edge, the limit would depend on TAU_MAX
    }
    if (p.edge) return side * Infinity;
    inside = outside;
  }
}

// ================= POOLING =================
/**
 * Pool studies with a GLMM, by maximum likelihood.
 * @param {object[]} studies  - from compute(): the raw counts, yi and vi
 * @param {string} type       - "OR", "IRR", "PLO" or "IR"
 * @param {string} [ciMethod] - "normal", "t" (k − 1 df) or "PL" (profile likelihood; the test stays Wald, as in meta())
 * @param {number} [alpha]
 * @returns {object} The fields of meta(). FE and seFE: the same likelihood with τ² = 0. Q: likelihood ratio test against the saturated model.
 *   tauCI: profile likelihood, whatever the CI method; I2CI and H2CI follow from it. Also isGLMM; type; k: number of studies used;
 *   kLeftOut: valid studies without information, such as no events in either group. There are no study weights.
 *   convergence.converged is false if τ ran to the end of the search range (reason "tau_range": the numbers then have no meaning) or if
 *   there is no SE ("no_se"). On error: { error, …NaN fields }.
 */
export function glmm(studies, type, ciMethod = "normal", alpha = 0.05) {
  const level = `${ciMethod}::${+alpha.toFixed(12)}`;      // the reports have 1 − 95/100, which is not exactly 0.05
  return memo(studies, `${type}::${level}`, () => {
    const chosen = select(studies, type), f = fit(chosen, type), n = { k: chosen.used.length, kLeftOut: chosen.kLeftOut };
    const error = f.error ?? (["normal", "t", "PL"].includes(ciMethod) ? null : `This confidence interval method is not available with a GLMM (got "${ciMethod}").`);
    if (error) return noEstimate(error, type, n);
    return { ...memo(chosen.used[0], `${chosen.key}::${level}`, () => pool(f, chosen.used, type, ciMethod, alpha)), ...n };
  });
}

const noEstimate = (error, type, n) => ({
  error, FE: NaN, seFE: NaN, RE: NaN, seRE: NaN, tau2: NaN, tau2Boundary: false, convergence: null, Q: NaN, df: NaN, I2: NaN,
  tauCI: [NaN, NaN], I2CI: [NaN, NaN], H2CI: [NaN, NaN], predLow: NaN, predHigh: NaN, ciLow: NaN, ciHigh: NaN,
  crit: NaN, stat: NaN, pval: NaN, dist: null, isGLMM: true, type, ...n,
});

function pool(f, used, type, ciMethod, alpha) {
  const { best, zero } = f, df = used.length - 1, RE = best.mu, tau2 = best.tau ** 2;
  // From the Hessian over μ and τ; if τ² = 0, from the information about μ alone
  const variance = best.tau === 0 ? -1 / best.mm : -best.tt / (best.mm * best.tt - best.mt * best.mt);
  const seRE = best.curve < 0 || best.tau === 0 ? Math.sqrt(variance) : NaN;

  const stat = RE / seRE, isT = ciMethod === "t";
  const crit = isT ? tCritical(df, alpha) : normalQuantile(1 - alpha / 2);
  const pval = isT ? 2 * tCDF(-Math.abs(stat), df) : 2 * (1 - normalCDF(Math.abs(stat)));
  const cut = best.ll - chiSquareQuantile(1 - alpha, 1) / 2;
  const [ciLow, ciHigh] = ciMethod === "PL" ? (seRE > 0 ? [-1, 1].map(side => profileMu(f, seRE, cut, side)) : [NaN, NaN]) : [RE - crit * seRE, RE + crit * seRE];
  const predCrit = used.length < 3 ? NaN : ciMethod === "normal" ? crit : tCritical(df, alpha);       // as in meta()
  const predHalf = predCrit * Math.sqrt(seRE * seRE + tau2);

  // Typical variance of the studies used, as in meta()
  const w = used.map(s => 1 / Math.max(s.vi, MIN_VAR)), W = sum(w), c = W - sum(w.map(x => x * x)) / W;
  const typical = c > 0 ? df / c : df / W;
  const toI2 = t => t === Infinity ? 100 : 100 * t / (t + typical), toH2 = t => t / typical + 1;
  const tauCI = profileTau2(f, cut);

  return {
    FE: zero.mu, seFE: 1 / Math.sqrt(-zero.mm),
    RE, seRE, tau2, tau2Boundary: tau2 === 0,
    convergence: { converged: !f.edge && seRE > 0, iters: NaN, maxIters: NaN, reason: f.edge ? "tau_range" : seRE > 0 ? null : "no_se", source: "GLMM" },
    Q: Math.max(0, -2 * zero.ll), df, I2: toI2(tau2),
    tauCI, I2CI: tauCI.map(toI2), H2CI: tauCI.map(toH2),
    predLow: RE - predHalf, predHigh: RE + predHalf, ciLow, ciHigh,
    crit, stat, pval, dist: isT ? "t" : "z",
    isGLMM: true, type,
  };
}

/**
 * glmm() for a part of the studies: a subgroup, all but one, or a cumulative step. Differences:
 *   one study with information: its own estimate, as meta() gives for one study (with the continuity correction, if it has one)
 *   the search did not converge: { error, …NaN fields }, because numbers in a table have no room for that warning
 */
export function glmmSubset(studies, type, ciMethod = "normal", alpha = 0.05) {
  const m = glmm(studies, type, ciMethod, alpha), n = { k: m.k, kLeftOut: m.kLeftOut };
  if (m.k === 1) return { ...meta(select(studies, type).used, "ML", ciMethod, alpha), isGLMM: true, type, ...n };
  return m.error || m.convergence.converged ? m : noEstimate("The model did not converge.", type, n);
}

/**
 * glmm() for the screen and the reports: if the search did not converge, the numbers are not a result, so they are all NaN, except k, kLeftOut and df.
 * `convergence` still gives the reason, and there is no `error`: the other analyses go on.
 */
export function glmmResult(studies, type, ciMethod = "normal", alpha = 0.05) {
  const m = glmm(studies, type, ciMethod, alpha);
  if (m.error || m.convergence.converged) return m;
  return { ...noEstimate(null, type, { k: m.k, kLeftOut: m.kLeftOut }), df: m.df, convergence: m.convergence };
}

export function glmmLogLik(studies, type, mu, tau2) {
  const f = fit(select(studies, type), type);
  return f.error ? NaN : evaluate(f.fits, mu, Math.sqrt(tau2)).ll;
}
