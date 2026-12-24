// =============================================================================
// glmm_robustness.mjs — does glmm() find the highest likelihood, and the whole profile interval, on random datasets?
//
//   node scripts/glmm_robustness.mjs [datasets] [seed]        default 1000 and 1; takes about 15 minutes. Not part of the test suite.
//
// Datasets of another seed are independent, so parts can run side by side, about 2 minutes for eight:
//   for s in 1 2 3 4 5 6 7 8; do node scripts/glmm_robustness.mjs 125 $s & done; wait
//
// Run it after a change in js/stats/glmm.js or glmm-core.js. Two thirds of the datasets have rare events; one third has 1 to 8 large studies (up to 1e7 people, for OR 1e6)
// that agree, and 2 to 8 small ones: the likelihood can then have two maxima, and the profile interval of μ two pieces. Checked:
//   - each dataset gives an estimate and SE, or a reason
//   - no point of a grid (60 values of τ up to 100, and 0; the best μ for each; its maxima refined) has a higher likelihood than the estimate
//   - at each limit of μ the likelihood, at the best τ, has fallen by χ²(1)/2, and at 40 values further out by more
// The likelihood is calculated here in another way than in the app: the probability of the counts from its definition, summed over equally spaced true
// effects. It also lists results that look odd: no convergence (τ goes to infinity if every study has all its events in one arm, but not always the
// same one), and profile intervals much wider than the Wald interval. Exit code 1 if a check fails.
// =============================================================================
import { compute, glmm } from "../js/stats/analysis.js";
import { logGamma, chiSquareQuantile } from "../js/core/utils.js";

const [count = 1000, seed = 1] = process.argv.slice(2).map(Number);
let state = seed;
const random = () => { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(random() * a.length)], between = (a, b) => a + (b - a) * random(), whole = (a, b) => a + Math.floor(random() * (b - a + 1));
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const expit = x => 1 / (1 + Math.exp(-x));
const about = (mean, sd, max) => Math.min(max, Math.max(0, Math.round(mean + sd * normal())));                // for large counts
const binomial = (n, p) => { if (n * p * (1 - p) > 1000) return about(n * p, Math.sqrt(n * p * (1 - p)), n); let x = 0; for (let i = 0; i < n; i++) if (random() < p) x++; return x; };
const poisson = m => { if (m > 700) return about(m, Math.sqrt(m), Infinity); let x = 0, p = Math.exp(-m); for (let u = random(), c = p; u > c && x < 1000; c += p) p *= m / ++x; return x; };

function counts(type, n1, n2, b, theta) {
  if (type === "OR") { const a = binomial(n1, expit(b + theta)), c = binomial(n2, expit(b)); return { a, b: n1 - a, c, d: n2 - c }; }
  if (type === "IRR") return { x1: poisson(n1 * Math.exp(b + theta)), t1: n1, x2: poisson(n2 * Math.exp(b)), t2: n2 };
  if (type === "PLO") return { x: binomial(n2, expit(b + theta)), n: n2 };
  return { x: poisson(n2 * Math.exp(b + theta)), t: n2 };
}

function drawRare(type) {
  const k = whole(3, 20), tau = pick([0, 0.2, 0.5, 1, 2]), mu = between(-1.5, 1.5), base = Math.log(pick([0.002, 0.01, 0.03, 0.1])), ratio = pick([0.3, 1, 1, 3]);
  const big = random() < 0.15 ? whole(0, k - 1) : -1;                  // sometimes one study is far more precise
  return Array.from({ length: k }, (_, i) => {
    const n2 = Math.round(Math.exp(between(Math.log(20), Math.log(400)))) * (i === big ? 50 : 1), n1 = Math.max(5, Math.round(n2 * ratio));
    return counts(type, n1, n2, base + 0.4 * normal(), mu + tau * normal());
  });
}

function drawLarge(type) {
  // `valley`: many very large studies and clearly different small ones, so that the likelihood falls by more than 20 between two maxima
  const valley = random() < 0.25, large = valley ? whole(4, 8) : pick([1, 2, 3, whole(4, 8)]), small = valley ? whole(4, 8) : whole(2, 8), mu = between(-1, 1);
  const base = Math.log(valley ? 0.2 : pick([0.02, 0.1, 0.3])), shift = valley ? pick([-1, 1]) * between(1, 2.5) : between(-2, 2), tau = pick([0, 0.1, 0.3, 0.6]);
  const most = type === "OR" ? 1e6 : 1e7, size = Math.exp(between(Math.log(valley ? most / 10 : 1e4), Math.log(most)));
  return Array.from({ length: large + small }, (_, i) => {
    const n = Math.round((i < large ? size : valley ? between(100, 300) : between(15, 200)) * between(0.7, 1.3));
    return counts(type, n, n, base, i < large ? mu + (valley ? 0 : pick([0, 0, 0.003])) * normal() : mu + shift + tau * normal());
  });
}

// Log-probability of the counts given θ, from the definition of each distribution; the constant is left out where it does not depend on θ
const choose = (n, x) => logGamma(n + 1) - logGamma(x + 1) - logGamma(n - x + 1);
const logP = {
  OR(s) {
    const n1 = s.a + s.b, n2 = s.c + s.d, t = s.a + s.c, lo = Math.max(0, t - n2), w = [];
    for (let j = lo; j <= Math.min(t, n1); j++) w.push(choose(n1, j) + choose(n2, t - j));
    return theta => {
      let i = 0, k = w.length - 1;                    // the largest term, found by bisection: the terms rise and then fall
      while (i < k) { const m = (i + k) >> 1; if (w[m + 1] - w[m] + theta > 0) i = m + 1; else k = m; }
      const top = w[i] + i * theta;
      let S = 0;
      for (let j = i; j < w.length; j++) { const v = w[j] + j * theta - top; if (v < -45) break; S += Math.exp(v); }
      for (let j = i - 1; j >= 0; j--) { const v = w[j] + j * theta - top; if (v < -45) break; S += Math.exp(v); }
      return w[s.a - lo] + (s.a - lo) * theta - top - Math.log(S);
    };
  },
  IRR: s => theta => { const e = theta + Math.log(s.t1 / s.t2); return -(s.x1 && s.x1 * Math.log1p(Math.exp(-e))) - (s.x2 && s.x2 * Math.log1p(Math.exp(e))); },
  PLO: s => theta => -(s.x && s.x * Math.log1p(Math.exp(-theta))) - (s.n - s.x && (s.n - s.x) * Math.log1p(Math.exp(theta))),
  IR:  s => theta => s.x * (theta + Math.log(s.t)) - s.t * Math.exp(theta),
};
const ownEstimate = {                                 // with ½ added to the counts: only used to place the grids. Returns [estimate, SE]
  OR: s => [Math.log((s.a + 0.5) * (s.d + 0.5) / ((s.b + 0.5) * (s.c + 0.5))), Math.sqrt(1 / (s.a + 0.5) + 1 / (s.b + 0.5) + 1 / (s.c + 0.5) + 1 / (s.d + 0.5))],
  IRR: s => [Math.log((s.x1 + 0.5) / s.t1 / ((s.x2 + 0.5) / s.t2)), Math.sqrt(1 / (s.x1 + 0.5) + 1 / (s.x2 + 0.5))],
  PLO: s => [Math.log((s.x + 0.5) / (s.n - s.x + 0.5)), Math.sqrt(1 / (s.x + 0.5) + 1 / (s.n - s.x + 0.5))],
  IR: s => [Math.log((s.x + 0.5) / s.t), Math.sqrt(1 / (s.x + 0.5))],
};

// Log-likelihood of one study as a function of (μ, τ): the trapezoidal rule, which is exact to about 1e-13 for smooth bell shapes when the step is
// small compared with the width. Its points are fixed effects, with the probabilities calculated once, or μ + τz if τ is small.
function integrated(f, [home, se]) {
  const h = Math.min(se / 3, 0.25), known = new Map();
  const l = i => { let v = known.get(i); if (v === undefined) known.set(i, v = f(home + i * h)); return v; };
  let top = l(0), first = 0, last = 0;                // the points where the probability counts: no limit if it levels off
  for (const d of [1, -1]) for (let i = d; Math.abs(i * h) < 2500; i += d) { top = Math.max(top, l(i)); if (l(i) < top - 200) break; if (d > 0) last = i; else first = i; }
  const values = Float64Array.from({ length: last - first + 1 }, (_, i) => l(first + i)), buffer = new Float64Array(values.length);
  return (mu, tau) => {
    if (tau === 0) return f(mu);
    if (tau < 2 * h) {
      const v = []; for (let z = -9; z < 9.1; z += 0.4) v.push(f(mu + tau * z) - z * z / 2);
      const m = Math.max(...v); return m + Math.log(v.reduce((x, y) => x + Math.exp(y - m), 0) * 0.4 / Math.sqrt(2 * Math.PI));
    }
    const middle = Math.min(last, Math.max(first, (mu - home) / h)), from = Math.max(first, Math.ceil(middle - 20 * tau / h)), to = Math.min(last, Math.floor(middle + 20 * tau / h));
    let m = -Infinity, S = 0;
    for (let i = from; i <= to; i++) { const x = buffer[i - from] = values[i - first] - ((home + i * h - mu) / tau) ** 2 / 2; if (x > m) m = x; }
    for (let i = to - from; i >= 0; i--) if (buffer[i] > m - 45) S += Math.exp(buffer[i] - m);
    return m + Math.log(S * h / tau / Math.sqrt(2 * Math.PI));
  };
}

// Largest value of a function with one maximum between a and b
function golden(f, a, b, steps) {
  const g = (Math.sqrt(5) - 1) / 2; let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d);
  for (let i = 0; i < steps; i++) if (fc > fd) { b = d; d = c; fd = fc; fc = f(c = b - g * (b - a)); } else { a = c; c = d; fc = fd; fd = f(d = a + g * (b - a)); }
  return fc > fd ? [fc, c] : [fd, d];
}

function check(type, studies, m) {
  const own = studies.map(ownEstimate[type]), parts = studies.map((s, i) => integrated(logP[type](s), own[i])), tauHat = Math.sqrt(m.tau2);
  const ll = (mu, tau) => { let sum = 0; for (const f of parts) sum += f(mu, tau); return sum; };
  const lowest = 0.1 * Math.min(...own.map(o => o[1])), taus = [0, ...Array.from({ length: 60 }, (_, i) => lowest * (100 / lowest) ** (i / 59))];
  const app = ll(m.RE, tauHat), a = Math.min(m.RE, ...own.map(o => o[0])) - 2 - 2 * tauHat, b = Math.max(m.RE, ...own.map(o => o[0])) + 2 + 2 * tauHat, failures = [];
  const highest = (tau, from, to) => golden(x => ll(x, tau), from, to, 34), ridge = taus.map(tau => highest(tau, a - 2 * tau, b + 2 * tau));
  let best = -Infinity, at;
  ridge.forEach(([v, mu], i) => {
    let tau = taus[i], next = ridge[i + 1];
    if (next && i > 0 && v >= next[0] && v >= ridge[i - 1][0] && v > app - 0.5) {      // a maximum between points of the grid
      const near = [Math.min(mu, next[1], ridge[i - 1][1]) - 0.1, Math.max(mu, next[1], ridge[i - 1][1]) + 0.1];
      [v, tau] = golden(t => highest(t, ...near)[0], taus[i - 1], taus[i + 1], 20); mu = highest(tau, ...near)[1];
    }
    if (v > best) { best = v; at = [mu, tau * tau]; }
  });
  if (best > app + 1e-6) failures.push(`higher likelihood (+${(best - app).toExponential(1)}) at ${at}`);

  const cut = app - chiSquareQuantile(0.95, 1) / 2, profile = mu => Math.max(...taus.map(tau => ll(mu, tau))), width = Math.min(m.ciHigh, b) - Math.max(m.ciLow, a);
  let error = 0;
  for (const [side, limit] of [[-1, m.ciLow], [1, m.ciHigh]]) {
    if (!Number.isFinite(limit)) continue;
    const values = taus.map(tau => ll(limit, tau)), i = values.indexOf(Math.max(...values));
    const there = Math.max(values[i], golden(tau => ll(limit, tau), taus[Math.max(0, i - 1)], taus[Math.min(60, i + 1)], 30)[0]);
    error = Math.max(error, Math.abs(there - cut));
    if (Math.abs(there - cut) > 1e-5) failures.push(`limit ${limit}: likelihood ${(there - cut).toExponential(1)} above the cut`);
    for (let j = 0; j < 40; j++) {
      const mu = limit + side * 0.01 * width * (Math.max(10, 10 * width) / (0.01 * width)) ** (j / 39), v = profile(mu);
      if (v > cut + 1e-6) { failures.push(`${mu} is outside the interval, but its likelihood is ${(v - cut).toExponential(1)} above the cut`); break; }
    }
  }
  let gap = false;                                    // is there a value inside the interval that is not in the region?
  for (let j = 1; j < 40 && !gap; j++) gap = profile(Math.max(m.ciLow, a) + width * j / 40) < cut - 0.01;
  return { failures, difference: best - app, error, gap };
}

const outcomes = {}, odd = [], failed = [], differences = [], errors = [];           // differences: highest point of the grid minus the app's
let slowest = 0;
const add = (kind, what) => { outcomes[what] ??= {}; outcomes[what][kind] = (outcomes[what][kind] ?? 0) + 1; };
for (let i = 0; i < count; i++) {
  const type = ["OR", "IRR", "PLO", "IR"][i % 4], large = i % 12 >= 8, raw = (large ? drawLarge : drawRare)(type), studies = raw.map(s => compute(s, type)), kind = type + (large ? " large" : " rare");
  const t0 = performance.now(), m = glmm(studies, type, "PL");
  slowest = Math.max(slowest, performance.now() - t0);
  const show = () => `${type} #${i}: ${JSON.stringify(m.error ?? { mu: m.RE, se: m.seRE, tau2: m.tau2, ci: [m.ciLow, m.ciHigh], reason: m.convergence.reason })} ${JSON.stringify(raw)}`;
  if (m.error) { add(kind, "error: " + m.error); continue; }
  if (!m.convergence.converged) { add(kind, "not converged: " + m.convergence.reason); odd.push(show()); continue; }
  if (![m.RE, m.seRE, m.tau2, m.Q, m.I2].every(Number.isFinite) || [m.ciLow, m.ciHigh, ...m.tauCI].some(Number.isNaN) || !(m.ciLow < m.RE && m.ciHigh > m.RE)) { add(kind, "NO REASON"); failed.push(show()); continue; }
  add(kind, m.tau2 === 0 ? "estimate, tau2 = 0" : "estimate, tau2 > 0");
  if (m.ciLow === -Infinity || m.ciHigh === Infinity) add(kind, "  of these, an unbounded profile interval of mu");
  if (m.tauCI[1] === Infinity) add(kind, "  of these, an unbounded interval of tau2");
  // A sanity check of the SE: half the width of the profile interval in SEs is 1.96 for a quadratic likelihood
  const ratio = (m.ciHigh - m.ciLow) / (2 * m.crit * m.seRE);
  if (ratio < 0.8 || (Number.isFinite(ratio) && ratio > 6)) { add(kind, "  of these, a profile interval over 6 times the Wald interval"); if (!large || ratio < 0.8) odd.push(`profile interval ${ratio.toFixed(2)} times the Wald interval, ${show()}`); }
  if (m.tau2 > 100) { add(kind, "  of these, too large a tau2 for the grid"); continue; }
  const informative = studies.filter(s => type === "OR" ? s.a + s.c > 0 && s.b + s.d > 0 : type === "IRR" ? s.x1 + s.x2 > 0 : true);
  const r = check(type, informative, m);
  differences.push(r.difference); errors.push(r.error);
  if (r.gap) add(kind, "  of these, a profile interval of mu with a gap");
  r.failures.forEach(f => failed.push(`${f}, ${show()}`));
}
console.table(outcomes);
differences.sort((x, y) => y - x);
console.log(`Compared in ${differences.length} datasets. Log-likelihood, highest on the grid minus the app's: ${differences[0]?.toExponential(1)} at most, ` +
  `${differences[differences.length >> 1]?.toExponential(1)} median. At the limits of μ: at most ${Math.max(...errors).toExponential(1)} from the cut. ` +
  `Slowest fit with profile interval: ${slowest.toFixed(0)} ms.`);
console.log(`Failed checks: ${failed.length}`); failed.slice(0, 20).forEach(x => console.log("  " + x));
console.log(`Odd: ${odd.length}`); odd.slice(0, 40).forEach(x => console.log("  " + x));
process.exit(failed.length ? 1 : 0);
