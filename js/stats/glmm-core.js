// =============================================================================
// glmm-core.js — What the generalized linear mixed models (GLMM) share
// =============================================================================
// For one study: the likelihood of its counts given the true effect θ (the models: see glmm.js), and the integral of that over a normal
// distribution of θ. For a set of studies: which of them have information about θ, and the search over τ. Internal to the GLMM modules:
// analysis.js does not re-export it.
//
// Exports
// -------
//   MODELS                             by type (OR, IRR, PLO, IR): counts, study(s) (its likelihood, or null), infinite (part of an error text)
//   likelihood(s, type)                MODELS[type].study(s), made once per study, with the SE of the study's own estimate (se)
//   memo(owner, key, make)             make(), once per owner and key, kept as long as the owner exists
//   studyId(s)                         a number for each study object
//   addStudy(study, mu, tau, total)    adds the log of the integral of one study, and its derivatives, to `total`
//   addRough(study, mu, tau, total)    the same by interpolation between values that are kept with the study, for the search over τ
//   isClear(total)                     is the interpolation precise enough for the sign of its derivative with respect to τ?
//   work                               number of integrals so far, for the tests
//   advance(x, step, lo, hi, last)     where Newton's method goes from x
//   solve(f, a, b, start)              Newton's method for the root of f between a and b; returns what f gives as its third element there
//   finish(total)                      adds `slope`, the derivative with respect to τ², to the sum that addStudy() made
//   overTau(at, grid, bound, refine)   highest point of a curve over τ
//   topBetween(a, b)                   about where its slope is 0 between two points: [τ, log-likelihood]
//   searchRange(fits)                  the grid and the bound for overTau()
//   select(studies, type)              the studies with information about θ, or { error }
//   xlogx(x, n), TAU_MAX, MAX_ITER, NOISE
//
// Dependencies: utils.js, quadrature.js, analysis.js (validStudies; circular, but only called inside functions).
// =============================================================================

import { sum } from "../core/utils.js";
import { GH30_X, GH30_W, GL20_X, GL20_W } from "../core/quadrature.js";
import { validStudies } from "./analysis.js";

export const TAU_MAX = 100;                                  // end of the search for τ
export const MAX_ITER = 100;
const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);
export const NOISE = 1e-9;                                   // differences this small in the log-likelihood are not used to choose a maximum

// The next point of Newton's method for a root between lo and hi: x + step, or halfway between lo and hi if that is outside, or if the step is not below half of the last one.
// Without the second it can jump to and fro around the root while lo and hi hardly change: far from the data a likelihood is nearly straight on one side and steep on the other
export function advance(x, step, lo, hi, last) {
  const next = x + step;
  return next > lo && next < hi && !(Math.abs(step) > last / 2 && hi - lo < Infinity) ? next : (lo + hi) / 2;
}

// ================= LIKELIHOOD OF ONE STUDY =================
// Each function returns null if the study has no information about θ, otherwise
//   at(θ, out)  sets out to the log-likelihood (0 at its highest point) and its first two derivatives
//   end         −1 or 1 if the count is the lowest or highest possible, so that the study's own estimate is −∞ or ∞; otherwise 0
//   home        the study's own estimate; if that is infinite, about where the likelihood levels off
//   saturated   the log-probability of the counts at the study's own estimate, with all constants (0 at an infinite one, where the counts are
//               certain): add it to get the full log-likelihood

export const xlogx = (x, n) => x > 0 ? x * Math.log(x / n) : 0;

function binomial(x, n, offset) {
  if (n === 0) return null;
  const end = x === 0 ? -1 : x === n ? 1 : 0, top = xlogx(x, n) + xlogx(n - x, n);
  return {
    saturated: excess(n) - excess(x) - excess(n - x),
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
    saturated: -excess(x), end: x === 0 ? -1 : 0, home,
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
// log x! − x·log x + x: with these, the constants of large counts, which nearly cancel, need not be subtracted
const excess = x => x < 16 ? logFactorial(x) - xlogx(x, 1) + x : 0.5 * Math.log(x) + LOG_SQRT_2PI + stirling(x);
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
  // The ratios are used again and again; for a long range, in which few of them are, they are not stored
  const ratios = known ? Float64Array.from({ length: hi - lo }, (_, i) => step(lo + i)) : null;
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
    } else if (ratios) {
      for (let j = m, r = 1; j < hi;) { r *= ratios[j - lo] * odds; j++; if (r < 1e-18 * S) break; const d = j - m; S += r; S1 += r * d; S2 += r * d * d; }
      for (let j = m, r = 1; j > lo;) { j--; r *= inverse / ratios[j - lo]; if (r < 1e-18 * S) break; const d = j - m; S += r; S1 += r * d; S2 += r * d * d; }
    } else {
      for (let j = m, r = 1; j < hi;) { r *= step(j) * odds; j++; if (r < 1e-18 * S) break; S += r; S1 += r * (j - m); S2 += r * (j - m) ** 2; }
      for (let j = m, r = 1; j > lo;) { j--; r *= inverse / step(j); if (r < 1e-18 * S) break; S += r; S1 += r * (j - m); S2 += r * (j - m) ** 2; }
    }
    const mean = S1 / S;
    out[0] = -(logW(m) + (m - a) * theta + Math.log(S)) - top;
    out[1] = a - m - mean;
    out[2] = -(S2 / S - mean * mean);
  };
  if (a === lo) return { saturated: 0, end: -1, home: -Math.log(step(lo)), at };
  if (a === hi) return { saturated: 0, end: 1, home: -Math.log(step(hi - 1)), at };
  // Own estimate: the θ at which a is the expected count
  const out = [0, 0, 0];
  let home = Math.log((a + 0.5) * (n2 - c + 0.5) / ((n1 - a + 0.5) * (c + 0.5))), below = -Infinity, above = Infinity, last = Infinity;
  for (let i = 0; i < MAX_ITER; i++) {
    at(home, out);
    if (out[1] > 0) below = home; else above = home;
    const step = Math.max(-2, Math.min(2, -out[1] / out[2])), next = advance(home, step, below, above, last);
    if (Math.abs(step) < 1e-9) break;
    last = Math.abs(next - home); home = next;
  }
  at(home, out); top = out[0];
  return { saturated: top, end: 0, home, at };
}

// The counts of a study, by type. All must be whole numbers.
export const MODELS = {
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
export function memo(owner, key, make) {
  let m = _cache.get(owner);
  if (!m) _cache.set(owner, m = new Map());
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}
let _ids = 0;
export const studyId = s => memo(s, "id", () => ++_ids);
export const likelihood = (s, type) => memo(s, type, () => {                            // null: no information
  const study = MODELS[type].study(s), own = [0, 0, 0];
  if (!study) return null;
  study.at(study.home, own);
  return { ...study, se: 1 / Math.sqrt(-own[2]), kept: new Map(), size: 0 };            // kept, size: see addRough()
});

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
export const work = { integrals: 0 };

export function addStudy(study, mu, tau, total) {
  const { at, home } = study;
  at(mu, out);
  if (tau === 0) {
    total.ll += out[0]; total.m += out[1]; total.mm += out[2]; total.tt += out[2] + out[1] * out[1];
    return;
  }
  work.integrals++;
  // Highest point of l(μ + τz) − z²/2, which is concave: it is between 0 and both τl′(μ) and the further one of `home` and τl′(home)
  const zHome = (home - mu) / tau, slope = tau * out[1];
  at(home, out);
  const info = -out[2] * tau * tau, zEnd = tau * out[1];
  let lo = slope < 0 ? Math.max(slope, Math.min(zHome, zEnd)) : 0, hi = slope < 0 ? 0 : Math.min(slope, Math.max(zHome, zEnd));
  let z0 = Math.min(hi, Math.max(lo, (zHome * info + zEnd) / (1 + info))), width = 1, before = Infinity;
  for (let i = 0; i < MAX_ITER; i++) {
    at(mu + tau * z0, out);
    const g = tau * out[1] - z0, h = tau * tau * out[2] - 1;
    width = 1 / Math.sqrt(-h);
    if (g > 0) lo = z0; else hi = z0;
    if (Math.abs(g / h) < 1e-5 * width) break;
    const next = advance(z0, -g / h, lo, hi, before);
    before = Math.abs(next - z0); z0 = next;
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

// ================= THE SAME, ROUGHLY =================
// For a run with leave-one-out and cumulative analysis the likelihood is maximised for hundreds of sets of studies, at nearly the same μ for each τ of the
// grid. What a study adds does not depend on the other studies. So for each τ it is calculated at equally spaced values of μ only, when they are first
// needed, and interpolated between them: the log-likelihood from its value and two derivatives at both sides (error below 1e-7 of its size), that with
// respect to τ from its value and one derivative (error below 1e-3 of `size`). The search over τ needs no more; every result is then calculated with addStudy().
const SPACING = 0.25;                                 // in units of √(τ² + SE²), the scale on which the integral changes
const KEPT = 2000;                                    // values per study; then it starts again

function keptAt(row, study, j, tau) {
  let v = row.values.get(j);
  if (v) return v;
  const r = { ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0 };
  addStudy(study, j * row.h, tau, r);
  v = Float64Array.of(r.ll, r.m, r.mm, r.t, r.mt, r.tt);
  row.values.set(j, v); study.size++;
  return v;
}

export function addRough(study, mu, tau, total) {
  if (tau === 0) return addStudy(study, mu, tau, total);
  if (study.size > KEPT) { study.kept.clear(); study.size = 0; }
  let row = study.kept.get(tau);
  if (!row) study.kept.set(tau, row = { h: SPACING * Math.sqrt(tau * tau + study.se * study.se), values: new Map() });
  const { h } = row, j = Math.floor(mu / h), u = mu / h - j, a = keptAt(row, study, j, tau), b = keptAt(row, study, j + 1, tau);
  quintic(a[0], a[1] * h, a[2] * h * h, b[0], b[1] * h, b[2] * h * h, u, out);
  total.ll += out[0]; total.m += out[1] / h; total.mm += out[2] / (h * h);
  const t0 = a[3], d0 = a[4] * h, D = b[3] - t0 - d0, E = b[4] * h - d0, c = 3 * D - E, d = E - 2 * D;               // t0 + d0·u + c·u² + d·u³
  const t = t0 + u * (d0 + u * (c + u * d)), tt = a[5] + u * (b[5] - a[5]);
  total.t += t; total.mt += (d0 + u * (2 * c + u * 3 * d)) / h; total.tt += tt;
  total.size += Math.abs(t) + tau * Math.abs(out[2]) / (h * h);
}
// The limit 1e-3 is measured, not proven: in 0.9 million random cases (all types, rare events, μ far from the data) the error of `t` was at most 6e-4 of `size`
export const isClear = r => Number.isFinite(r.ll + r.mm + r.tt) && Math.abs(r.t) > 1e-3 * r.size;

// The polynomial of degree 5 with these values, first and second derivatives at 0 (p, p1, p2) and at 1 (q, q1, q2): its value at u and two derivatives
function quintic(p, p1, p2, q, q1, q2, u, result) {
  const A = q - p - p1 - p2 / 2, B = q1 - p1 - p2, C = q2 - p2, c3 = 10 * A - 4 * B + C / 2, c4 = -15 * A + 7 * B - C, c5 = 6 * A - 3 * B + C / 2;
  result[0] = p + u * (p1 + u * (p2 / 2 + u * (c3 + u * (c4 + u * c5))));
  result[1] = p1 + u * (p2 + u * (3 * c3 + u * (4 * c4 + u * 5 * c5)));
  result[2] = p2 + u * (6 * c3 + u * (12 * c4 + u * 20 * c5));
}

// ================= MAXIMISATION =================
// x between a, where f > 0, and b, where f < 0, with f(x) = 0: Newton's method, kept between the two.
// f(x) returns [value, derivative, result]; returns the last result.
export function solve(f, a, b, start = (a + b) / 2) {
  let x = start, last = Infinity, r;
  for (let i = 0; i < MAX_ITER; i++) {
    const [value, derivative, result] = f(x);
    r = result;
    if (value > 0) a = x; else b = x;
    const next = x - value / derivative, small = 1e-9 * Math.max(Math.abs(x), 1e-6);
    if (Math.abs(next - x) <= small || Math.abs(b - a) <= small) break;
    const to = advance(x, next - x, Math.min(a, b), Math.max(a, b), last);
    last = Math.abs(to - x); x = to;
  }
  return r;
}

// `slope` is the derivative of the log-likelihood with respect to τ², which is not 0 at τ = 0 (that to τ is)
export function finish(r) {
  r.slope = r.tau > 0 ? r.t / (2 * r.tau) : r.tt / 2;
  // Exactly 0 is possible with whole numbers: then τ² = 0 must not depend on rounding errors
  if (r.tau === 0 && Math.abs(r.slope) < NOISE * -r.mm) r.slope = 0;
  return r;
}

// A curve over τ between two of its points a and b, with `slope`, `curve` and `t` = dll/dτ: a polynomial with the same values and derivatives. at(x), for x from 0 to 1,
// gives [log-likelihood, a number with the sign of its slope]. It is a polynomial in log τ, or in τ² if a is at τ = 0, where only the slope is known.
function between(a, b) {
  const v = b.tau ** 2;
  if (a.tau === 0) {
    const s0 = a.slope * v, s1 = b.slope * v, d1 = (b.curve - b.t / b.tau) / 4 * v, c2 = d1 - s1 + s0, c1 = d1 - 2 * c2;                  // slope = s0 + c1·x + c2·x²
    return { at: x => [a.ll + x * (s0 + x * (c1 / 2 + x * c2 / 3)), s0 + x * (c1 + x * c2)], tau: x => b.tau * Math.sqrt(x) };
  }
  const width = Math.log(b.tau / a.tau), result = [0, 0, 0], ends = [a, b].flatMap(p => [p.ll, p.tau * p.t * width, (p.tau * p.tau * p.curve + p.tau * p.t) * width * width]);
  return { at: x => { quintic(...ends, x, result); return [result[0], result[1]]; }, tau: x => a.tau * Math.exp(width * x) };
}
// Where the slope is 0, if it is above 0 at a and not at b: [τ, log-likelihood]
export function topBetween(a, b) {
  const curve = between(a, b);
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const x = (lo + hi) / 2; if (curve.at(x)[1] > 0) lo = x; else hi = x; }
  return [curve.tau((lo + hi) / 2), curve.at((lo + hi) / 2)[0]];
}
// Can there be more maxima between a and b than the signs of their slopes say? If the slope changes sign more often there, or comes closer to 0 than at a and b
function hides(a, b) {
  if (a.tau === 0) return false;
  const curve = between(a, b), slopes = Array.from({ length: 9 }, (_, i) => curve.at(i / 8)[1]), up = slopes.map(s => s > 0);
  if (Math.max(...slopes.map(Math.abs)) < NOISE) return false;           // the data say nothing about τ here: only rounding errors
  const changes = up.filter((u, i) => i && u !== up[i - 1]).length;
  return up[0] === up[8] ? changes > 0 || Math.min(...slopes.map(Math.abs)) < 0.5 * Math.min(Math.abs(slopes[0]), Math.abs(slopes[8])) : changes > 1;
}

// Highest point of a curve over τ on `grid` and at 0. at(τ, previous, exact) gives the log-likelihood there, with `slope`, `curve` and `t`.
// There can be several maxima, so it goes through the grid and refines each one it passes. It must not stop where the likelihood has become low:
// with several precise studies that agree it falls by hundreds before it rises to a higher maximum at a larger τ. It stops only when `bound`,
// above which the likelihood cannot be for this τ or a larger one, is far below the best so far.
// τ = 0 is a maximum if the likelihood falls from there; another one must then be higher by more than numerical noise (some data say nothing
// about τ, such as one person per study). `edge`: still rising at TAU_MAX.
// The points of the grid may be rough. The maximum between two of them is refine(a, b), or if that has none, found by Newton's method with exact ones.
export function overTau(at, grid, bound = () => Infinity, refine = () => null) {
  const zero = at(0, null, true), points = [zero];
  let best = zero.slope > 0 ? null : zero, before = zero;
  const search = (a, b, depth) => {
    if (depth < 3 && hides(a, b)) {
      const middle = at(Math.sqrt(a.tau * b.tau), a, false);
      search(a, middle, depth + 1); points.push(middle); search(middle, b, depth + 1);
    } else if (a.slope > 0 && b.slope <= 0) {
      const top = refine(a, b) ?? solve(t => { const r = at(t, a, true); return [r.slope, (r.curve - r.t / t) / (2 * t), r]; }, a.tau, b.tau, topBetween(a, b)[0]);
      top.isTop = true;
      points.push(top);
      if (!best || top.ll > best.ll + NOISE) best = top;
    }
  };
  for (const tau of grid) {
    let p = at(tau, before, false);
    if (tau === TAU_MAX && p.slope > 0) p = at(tau, before, true);
    search(before, p, 0);
    points.push(p); before = p;
    if (best && bound(tau) < best.ll - 20) break;
  }
  const rising = before.slope > 0 && !(best && before.ll <= best.ll + NOISE);
  return { best: rising ? before : best, edge: rising && before.tau === TAU_MAX, points };
}

// Area under the likelihood of a study (1 at its highest point) over θ, in the units of √(2π); infinite if its count is at an end of its range
function area(study) {
  if (study.end) return Infinity;
  const { se } = study;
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

// For overTau()
export function searchRange(fits) {
  // The grid starts well below the smallest standard error of a study, because maxima can be as close together as that. It has the same values of τ for
  // all sets of studies, so that they can share the integrals: 0.05·1.5ⁿ
  const start = Math.max(1e-5, Math.min(0.05, 0.3 * Math.min(...fits.map(f => f.se))));
  const grid = [];
  for (let n = Math.floor(Math.log(start / 0.05) / Math.log(1.5) + 1e-9); 0.05 * 1.5 ** n < TAU_MAX; n++) grid.push(0.05 * 1.5 ** n);
  grid.push(TAU_MAX);
  // φ((θ − μ)/τ)/τ ≤ 1/(τ√(2π)), so for no μ can the likelihood of a study be above area/τ, nor above 1
  const areas = fits.map(f => f.area ??= area(f));
  return { grid, bound: tau => sum(areas.map(a => Math.log(Math.min(1, a / tau)))) };
}

// The studies with information about the effect (`used`), always in the same order, and the number of other valid ones; or { error }.
// `key` identifies this set of studies.
export function select(studies, type) {
  const model = MODELS[type], none = { used: [], kLeftOut: 0 };
  if (!model) return { error: `A GLMM is only available for OR, IRR, PLO and IR (got "${type}").`, ...none };
  const valid = validStudies(studies);
  if (valid.some(s => model.counts.some(c => !Number.isFinite(s[c])))) return { error: `A GLMM requires the raw counts (${model.counts.join(", ")}).`, ...none };
  if (valid.some(s => model.counts.some(c => !Number.isInteger(s[c])))) return { error: `A GLMM requires whole numbers of events and people (${model.counts.join(", ")}).`, ...none };
  const ids = new Map(valid.map(s => [s, studyId(s)]));
  const used = valid.filter(s => likelihood(s, type)).sort((a, b) => ids.get(a) - ids.get(b));
  return { used, kLeftOut: valid.length - used.length, key: `${type}::${used.map(s => ids.get(s))}` };
}
