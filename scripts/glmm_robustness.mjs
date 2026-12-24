// =============================================================================
// glmm_robustness.mjs — do glmm() and glmmRegression() find the highest likelihood, and glmm() the whole profile interval, on random datasets?
//
//   node scripts/glmm_robustness.mjs [datasets] [seed]                default 1000 and 1; takes about 15 minutes. Not part of the test suite.
//   node scripts/glmm_robustness.mjs [datasets] [seed] regression     with moderators: see "Regression" below; 500 datasets take about half a minute
//
// Datasets of another seed are independent, so parts can run side by side, about 2 minutes for eight:
//   for s in 1 2 3 4 5 6 7 8; do node scripts/glmm_robustness.mjs 125 $s & done; wait
//
// Run it after a change in js/stats/glmm.js, glmm-core.js or (regression) glmm-regression.js.
//
// Pooling. Two thirds of the datasets have rare events; one third has 1 to 8 large studies (up to 1e7 people, for OR 1e6)
// that agree, and 2 to 8 small ones: the likelihood can then have two maxima, and the profile interval of μ two pieces. Checked:
//   - each dataset gives an estimate and SE, or a reason
//   - no point of a grid (60 values of τ up to 100, and 0; the best μ for each; its maxima refined) has a higher likelihood than the estimate
//   - at each limit of μ the likelihood, at the best τ, has fallen by χ²(1)/2, and at 40 values further out by more
// The likelihood is calculated here in another way than in the app: the probability of the counts from its definition, summed over equally spaced true
// effects. It also lists results that look odd: no convergence (τ goes to infinity if every study has all its events in one arm, but not always the
// same one), and profile intervals much wider than the Wald interval. Exit code 1 if a check fails.
//
// Regression. Kinds of data: rare events; large studies with small ones; `strong`: moderators that decide almost everything, so that many are separated or nearly;
// `ends`: every count at an end of its range. Moderators: a year (not centred), a dose (linear, quadratic or spline), 2 or 3 groups, an interaction. Checked:
//   - each dataset gives an estimate and SEs, or a reason
//   - no point of a grid (45 values of τ up to 100, and 0; its maxima refined) has a higher likelihood than the estimate, with the best β for each τ
//     found from the previous one and from another start
//   - infinite coefficients: exactly those that can go to infinity according to linear programming in whole numbers (BigInt), so without rounding errors;
//     and the direction that the app gives meets the conditions
//   - every count at an end: the limit of the likelihood for τ to infinity is below an estimate, and above the grid if the app says that there is none
// =============================================================================
import { compute, glmm } from "../js/stats/analysis.js";
import { buildDesignMatrix } from "../js/stats/regression.js";
import { select } from "../js/stats/glmm-core.js";
import { glmmRegression } from "../js/stats/glmm-regression.js";
import { logGamma, chiSquareQuantile } from "../js/core/utils.js";

const [count = 1000, seed = 1] = process.argv.slice(2, 4).map(Number), regression = process.argv[4] === "regression";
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
  IR:  s => { const own = Math.log(s.x / s.t); return s.x ? theta => s.x * (theta - own) - s.x * Math.expm1(theta - own) : theta => -s.t * Math.exp(theta); },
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

function pooling() {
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
}

// ================= REGRESSION =================
const REGRESSIONS = [                                 // moderators and interactions, as buildDesignMatrix() takes them
  [["year"]], [["dose"]], [["group"]], [["dose"], ["group"]], [["year"], ["group"]], [["dose", "poly2"]], [["year", "poly2"]], [["dose", "rcs3"]], [["year", "rcs3"]],
  [["dose"], ["group"], "×"], [["year"], ["group"], "×"], [["dose"], ["size"]], [["year"], ["dose"], ["group"]],
];
function drawRegression(type, kind) {
  const chosen = pick(REGRESSIONS), moderators = chosen.filter(m => m !== "×").map(([key, transform = "linear"]) => ({ key, transform, type: key === "group" ? "categorical" : "continuous" }));
  const interactions = chosen.includes("×") ? [{ name: "both", termA: moderators[0].key, termB: "group" }] : [];
  const k = whole(4, kind === "ends" ? 24 : 18), groups = pick([2, 2, 3]), few = random() < 0.3, uneven = random() < 0.6;       // `few`: many studies with the same dose; `uneven`: see below
  const strength = kind === "strong" ? pick([2, 4, 8]) : pick([0, 0.3, 1]), effect = [strength * normal(), strength * normal(), 0.7 * strength * normal(), strength * normal()];
  const tau = kind === "strong" ? pick([0, 0, 0.3]) : pick([0, 0.2, 0.5, 1, 2]), mu = between(-1.5, 1.5), base = Math.log(pick(kind === "large" ? [0.02, 0.1, 0.3] : [0.002, 0.01, 0.03, 0.1])), ratio = pick([0.3, 1, 1, 3]);
  return { moderators, interactions, raw: Array.from({ length: k }, () => {
    const mods = { year: whole(1948, 2024), dose: few ? whole(1, 4) : whole(0, 60), size: whole(1, 9), group: pick(["a", "b", "c"].slice(0, groups)) };
    const z = (few ? mods.dose - 2.5 : (mods.dose - 30) / 17), y = (mods.year - 1986) / 22, theta = mu + effect[0] * (moderators.some(m => m.key === "dose") ? z : y) + effect[1] * (mods.group === "b") + effect[2] * z * z * (few ? 0.3 : 1) + tau * normal();
    if (kind === "ends") {
      // With the events in the larger group, an effect of 0 is not unlikely, and there can be a finite estimate
      const x = whole(1, 8), up = random() < expit(theta), more = uneven ? whole(5, 20) : 1, n1 = whole(2, 30) * (up ? more : 1), n2 = whole(2, 30) * (up ? 1 : more);
      if (type === "OR") return { mods, ...(up ? { a: Math.min(x, n1), b: n1 - Math.min(x, n1), c: 0, d: n2 } : { a: 0, b: n1, c: Math.min(x, n2), d: n2 - Math.min(x, n2) }) };
      if (type === "IRR") return { mods, x1: up ? x : 0, t1: n1, x2: up ? 0 : x, t2: n2 };
      return { mods, x: up ? n1 : 0, n: n1 };
    }
    const n2 = Math.round(Math.exp(kind === "large" && random() < 0.4 ? between(Math.log(1e4), Math.log(type === "OR" ? 1e5 : 1e7)) : between(Math.log(20), Math.log(400)))), n1 = Math.max(5, Math.round(n2 * ratio));
    return { mods, ...counts(type, n1, n2, base + 0.4 * normal(), Math.max(-9, Math.min(9, theta))) };
  }) };
}

// The numbers of a column of doubles as whole numbers, all times the same power of 2: exact
function wholeNumbers(column) {
  let shift = 0;
  while (column.some(x => !Number.isInteger(x * 2 ** shift))) shift++;
  return column.map(x => BigInt(x * 2 ** shift));
}
// Which columns of X can have d ≠ 0 with xᵢ′d = 0 (end 0), ≥ 0 (end 1) and ≤ 0 (end −1)? For each the highest ±d[j] with −1 ≤ d ≤ 1 (after scaling a column), by the simplex method
// with Bland's rule, from d = 0. All numbers are whole: the table is that of the usual method times `den`, so each division is exact.
function canBeInfinite(X, end) {
  const p = X[0].length, columns = X[0].map((_, j) => wholeNumbers(X.map(row => row[j]))), rows = [];
  end.forEach((e, i) => { const x = columns.map(c => c[i]); if (e <= 0) rows.push(x); if (e >= 0) rows.push(x.map(v => -v)); });
  const found = [];
  for (let j = 0; j < p; j++) for (const sign of [1n, -1n]) {
    if (found.includes(j)) continue;
    // d = v − w, v and w ≥ 0; the last column is the right-hand side, the last row the aim
    const T = [...rows.map(x => [...x, ...x.map(v => -v), 0n]), ...Array.from({ length: 2 * p }, (_, i) => Array.from({ length: 2 * p + 1 }, (_, l) => l === i || l === 2 * p ? 1n : 0n)),
      Array.from({ length: 2 * p + 1 }, (_, l) => l === j ? sign : l === j + p ? -sign : 0n)];
    const m = T.length - 1, n = 2 * p, basic = T.slice(0, m).map((_, i) => n + i), free = Array.from({ length: n }, (_, l) => l);
    let den = 1n;
    for (;;) {
      if (T[m][n] !== 0n) { found.push(j); break; }   // the aim is above 0 (this cell is minus the aim)
      let c = -1, r = -1;
      for (let l = 0; l < n; l++) if (T[m][l] > 0n && (c < 0 || free[l] < free[c])) c = l;
      if (c < 0) break;
      for (let i = 0; i < m; i++) if (T[i][c] > 0n) { const d = r < 0 ? -1n : T[i][n] * T[r][c] - T[r][n] * T[i][c]; if (d < 0n || (d === 0n && basic[i] < basic[r])) r = i; }
      const pivot = T[r][c];
      for (let i = 0; i <= m; i++) if (i !== r) { const f = T[i][c]; for (let l = 0; l <= n; l++) T[i][l] = l === c ? -f : (T[i][l] * pivot - f * T[r][l]) / den; }
      T[r][c] = den; den = pivot;
      [basic[r], free[c]] = [free[c], basic[r]];
    }
  }
  return found.sort((a, b) => a - b);
}

// log Φ(u), as a sum over the normal density left of u (0 to 16 digits from 9 on)
const logPhi = x => { let S = 0; const u = Math.min(x, 9), top = u > 0 ? 0 : u; for (let i = 0; i <= 4000; i++) { const z = u - i * 0.01, v = Math.exp((top * top - z * z) / 2); S += v * (i === 0 ? 1 : i % 2 ? 4 : 2); if (z < top && v < 1e-18) break; } return Math.log(S * 0.01 / 3 / Math.sqrt(2 * Math.PI)) - top * top / 2; };

// Highest point over g of Σ part[i](zᵢ′g), all concave: Newton's method with differences. `width`: about the distance over which each part changes
function highestPoint(parts, Z, start, width) {
  const p = start.length, value = g => { let s = 0; parts.forEach((f, i) => { s += f(Z[i].reduce((t, z, j) => t + z * g[j], 0)); }); return s; };
  let g = start, now = value(g), reach = 3;
  for (let round = 0; round < 300; round++) {
    const M = Array.from({ length: p }, (_, j) => Array.from({ length: p + 1 }, (_, l) => l === j ? 1e-10 : 0));
    parts.forEach((f, i) => {
      const at = Z[i].reduce((t, z, j) => t + z * g[j], 0), h = 1e-3 * width[i], a = f(at - h), b = f(at), c = f(at + h), first = (c - a) / 2 / h, second = Math.max(0, (2 * b - a - c) / h / h);
      for (let j = 0; j < p; j++) { M[j][p] += first * Z[i][j]; for (let l = 0; l < p; l++) M[j][l] += second * Z[i][j] * Z[i][l]; }
    });
    const slope = M.map(row => row[p]);
    for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) if (i !== j) { const f = M[i][j] / M[j][j]; for (let l = j; l <= p; l++) M[i][l] -= f * M[j][l]; }
    let step = M.map((row, j) => row[p] / row[j]);
    const gain = step.reduce((s, x, j) => s + x * slope[j], 0), most = Math.max(...Z.map((z, i) => Math.abs(z.reduce((t, x, j) => t + x * step[j], 0)) / Math.max(1, width[i])));
    if (!(gain > 1e-12)) break;
    if (most > reach) { step = step.map(x => x * reach / most); reach *= 2; }
    let next = value(g.map((x, j) => x + step[j])), half = 0;
    while (!(next >= now) && half++ < 40) { step = step.map(x => x / 2); next = value(g.map((x, j) => x + step[j])); }
    if (!(next > now)) break;
    g = g.map((x, j) => x + step[j]); now = next;
    if (gain < 1e-10) break;
  }
  return [now, g];
}

function checkRegression(type, used, X, end, z) {
  const own = used.map(ownEstimate[type]), parts = used.map((s, i) => integrated(logP[type](s), own[i])), p = X[0].length, k = X.length, failures = [];
  // Other columns than the app's: centred and divided by their SD, so not uncorrelated
  const means = X[0].map((_, j) => j && X.reduce((s, row) => s + row[j], 0) / k), sds = X[0].map((_, j) => j ? Math.sqrt(X.reduce((s, row) => s + (row[j] - means[j]) ** 2, 0) / k) : 1), Z = X.map(row => row.map((x, j) => (x - means[j]) / sds[j]));
  const best = (tau, start) => highestPoint(parts.map(f => mu => f(mu, tau)), Z, start, own.map(o => Math.hypot(o[1], tau)));
  const flat = [own.reduce((s, o) => s + o[0], 0) / k, ...Array(p - 1).fill(0)], lowest = 0.1 * Math.min(...own.map(o => o[1])), taus = [0, ...Array.from({ length: 45 }, (_, i) => lowest * (100 / lowest) ** (i / 44))], ridge = [];
  taus.forEach((tau, i) => {
    let b = best(tau, i ? ridge[i - 1][1] : flat);
    if (i % 5 === 3) { const other = best(tau, flat.map((x, j) => j ? pick([-1, 1]) * between(0, 2) : x)); if (Math.abs(other[0] - b[0]) > 1e-6) failures.push(`the check found two maxima over β for τ = ${tau}: ${b[0]}, ${other[0]}`); if (other[0] > b[0]) b = other; }
    ridge.push(b);
  });
  const none = z.convergence.reason === "tau_range", tauHat = Math.sqrt(z.tau2), app = none ? null : parts.reduce((s, f, i) => s + f(X[i].reduce((t, x, j) => t + x * z.beta[j], 0), tauHat), 0);
  let top = -Infinity, at;
  ridge.forEach(([v, g], i) => {
    let tau = taus[i];
    if (i > 0 && i < 45 && v >= ridge[i - 1][0] && v >= ridge[i + 1][0] && (none || v > app - 2)) [v, tau] = golden(t => best(t, g)[0], taus[i - 1], taus[i + 1], 25);
    if (v > top) { top = v; at = tau; }
  });
  const limit = end.includes(0) ? -Infinity : highestPoint(end.map(e => u => logPhi(e * u)), Z, Array(p).fill(0), Array(k).fill(1))[0];
  if (none) {
    if (top > limit + 1e-6) failures.push(`the app says that τ goes to infinity, but the likelihood is ${(top - limit).toExponential(1)} above the limit at τ = ${at}`);
    return { failures, limit };
  }
  if (top > app + 1e-6) failures.push(`higher likelihood (+${(top - app).toExponential(1)}) at τ = ${at}`);
  if (limit > app + 1e-6) failures.push(`the limit for τ to infinity is ${(limit - app).toExponential(1)} above the estimate`);
  return { failures, difference: top - app, limit };
}

function regressions() {
  let separated = 0, slowestK, total = 0;
  for (let i = 0; i < count; i++) {
    const kind = pick(["rare", "large", "strong", "strong", "ends"]), type = pick(kind === "ends" ? ["OR", "IRR", "PLO"] : ["OR", "IRR", "PLO", "IR"]), { moderators, interactions, raw } = drawRegression(type, kind), where = `${type} ${kind}`;
    const { used } = select(raw.map(s => ({ ...compute(s, type), mods: s.mods })), type);
    let d;
    try { d = buildDesignMatrix(used, moderators, interactions); } catch { add(where, "no spline: too few values"); continue; }
    const t0 = performance.now(), z = glmmRegression(used, type, d.X, d.colNames), time = performance.now() - t0;
    total += time; if (time > slowest) { slowest = time; slowestK = `${type}, k = ${used.length}, p = ${d.p}`; }
    const show = () => `${where} #${i}: ${JSON.stringify(z.error ? { error: z.error, direction: z.direction } : { beta: z.beta, se: z.se, tau2: z.tau2, reason: z.convergence.reason })} ${JSON.stringify(moderators.map(m => [m.key, m.transform]))} ${JSON.stringify(raw)}`;
    if (z.cause === "insufficient_k" || z.cause === "collinear") { add(where, z.error); continue; }
    const range = { OR: s => [Math.max(0, s.a + s.c - s.c - s.d), s.a, Math.min(s.a + s.c, s.a + s.b)], IRR: s => [0, s.x1, s.x1 + s.x2], PLO: s => [0, s.x, s.n], IR: s => [0, s.x, Infinity] };
    const end = used.map(s => { const [lo, x, hi] = range[type](s); return x === lo ? -1 : x === hi ? 1 : 0; });
    const infinite = canBeInfinite(d.X, end), names = (infinite.length > 1 ? infinite.filter(j => j > 0) : infinite).map(j => d.colNames[j]), ends = !end.includes(0);
    if (names.join() !== (z.infinite ?? []).join()) failed.push(`infinite according to linear programming: ${names.join(", ") || "none"}, ${show()}`);
    if (z.cause === "separated") {
      separated++; add(where, "infinite coefficient");
      const size = d.X[0].map((_, j) => Math.max(...d.X.map(row => Math.abs(row[j] * z.direction[j])))), up = d.X.map(row => row.reduce((s, x, j) => s + x * z.direction[j], 0) / Math.max(...size)), most = Math.max(...up.map(Math.abs));
      if (up.some((u, i) => (end[i] ? -u * end[i] : Math.abs(u)) > 1e-9 * most) || !(most > 0) || z.infinite.some(name => !z.direction[d.colNames.indexOf(name)])) failed.push(`the direction does not meet the conditions (${up}), ${show()}`);
      continue;
    }
    if (z.error) { add(where, z.error); failed.push(show()); continue; }
    if (!z.convergence.converged && z.convergence.reason !== "tau_range") { add(where, "not converged: " + z.convergence.reason); odd.push(show()); }
    else if (![...z.beta, ...z.vcov.flat(), z.tau2, z.ll, z.QE].every(Number.isFinite) || !z.se.every(v => v > 0)) { add(where, "NO REASON"); failed.push(show()); continue; }
    else add(where, (ends ? "every count at an end: " : "") + (!z.convergence.converged ? "τ goes to infinity" : z.tau2 === 0 ? "estimate, tau2 = 0" : "estimate, tau2 > 0"));
    if (Math.max(...z.se.slice(1).map((s, j) => s * Math.sqrt(d.X.reduce((t, row) => t + (row[j + 1] - d.X[0][j + 1]) ** 2, 0) / d.X.length))) > 20) add(where, "  of these, a very large SE");
    const r = checkRegression(type, used, d.X, end, z);
    if (r.difference !== undefined) differences.push(r.difference);
    r.failures.forEach(f => failed.push(`${f}, ${show()}`));
  }
  console.table(outcomes);
  differences.sort((x, y) => y - x);
  console.log(`Infinite coefficients in ${separated} datasets. Compared with the grid: ${differences.length}. Log-likelihood, highest on the grid minus the app's: from ` +
    `${differences[differences.length - 1]?.toExponential(1)} to ${differences[0]?.toExponential(1)}. The app's fits took ${(total / count).toFixed(1)} ms on average, at most ${slowest.toFixed(0)} ms (${slowestK}).`);
}

(regression ? regressions : pooling)();
console.log(`Failed checks: ${failed.length}`); failed.slice(0, 20).forEach(x => console.log("  " + x));
console.log(`Odd: ${odd.length}`); odd.slice(0, 40).forEach(x => console.log("  " + x));
process.exit(failed.length ? 1 : 0);
