// =============================================================================
// glmm-regression.js — The fit of a meta-regression with a generalized linear mixed model (GLMM)
// =============================================================================
// The models of glmm.js with a mean for each study (Stijnen, Hamza & Özdemir 2010, with covariates):
//   θᵢ ~ N(xᵢ′β, τ²),  log-likelihood = Σ log ∫ P(counts of study i | θ) · N(θ; xᵢ′β, τ²) dθ,  maximised over β and τ ≥ 0.
//
// Exports
// -------
//   glmmRegression(used, type, X, colNames)   the fit for one design matrix
//   testable(fit, cols)                        what a Wald test of some of its coefficients needs, without loss of digits
//   uncorrelated(X), independent(X)            uncorrelated columns with the same span as those of X
//   testRows(back, cols)                       the part of testable() that depends on the design matrix only
//   split(v, basis), spanOf(rows, tol)         orthonormal vectors
// Internal: analysis.js does not re-export them. metaRegression() in regression.js makes the full result.
//
// The design matrix is replaced by one with uncorrelated columns, Z = X·R⁻¹, and γ = Rβ is fitted. So the units of a moderator, or how far it is from 0
// (a year), do not matter. For a given τ the log-likelihood is concave in γ: Newton's method finds the only maximum. Over τ there can be several; the
// search is that of glmm.js.
//
// Dependencies: linalg.js, utils.js, glmm-core.js (likelihood and integral of one study, search over τ).
// =============================================================================

import { normalMills, normalSF, sum } from "../core/utils.js";
import { wls, cholFactor, cholSolveVec, cholInverse } from "../core/linalg.js";
import { MODELS, memo, studyId, likelihood, addStudy, finish, overTau, searchRange, MAX_ITER, NOISE } from "./glmm-core.js";

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const zeros = n => new Array(n).fill(0);

// ================= ORTHOGONAL VECTORS =================
// Takes from v its part along each of the orthonormal vectors `basis`: returns that part, and leaves the rest in v. Twice, because after once the
// rest of an almost dependent v is not orthogonal to them
export function split(v, basis) {
  const along = zeros(basis.length);
  for (let twice = 0; twice < 2; twice++) basis.forEach((q, j) => { const c = dot(q, v); along[j] += c; for (let i = 0; i < v.length; i++) v[i] -= c * q[i]; });
  return along;
}
// An orthonormal basis of all combinations of `rows`, the longest rest first. Rests up to `tol` are rounding errors
export function spanOf(rows, tol) {
  const basis = [];
  let rests = rows.map(r => r.slice());
  while (rests.length) {
    const sizes = rests.map(r => Math.sqrt(dot(r, r))), most = Math.max(...sizes);
    if (!(most > tol)) break;
    const q = rests[sizes.indexOf(most)].map(x => x / most);
    basis.push(q); rests.forEach(r => split(r, basis));
  }
  return basis;
}

// X = Z·R, with Z′Z = k·I. `back` is R⁻¹: β = back·γ. All arrays of rows. null if a column depends on those before it, by the limit of wls(): what is
// left of it is below 1e-7 (there 1e-14, for the square). wls() misses some: with a year and its interactions, its rounding errors can be above that limit
export function uncorrelated(X) {
  const k = X.length, p = X[0].length, basis = [], R = [];
  for (let j = 0; j < p; j++) {
    const scale = Math.max(...X.map(row => Math.abs(row[j]))), v = X.map(row => row[j] / scale), whole = Math.sqrt(dot(v, v)), along = split(v, basis), size = Math.sqrt(dot(v, v));
    if (!(size > 1e-7 * whole)) return null;
    basis.push(v.map(x => x / size));
    R.push([...along, size].map(x => x * scale / Math.sqrt(k)));             // column j of R
  }
  const back = Array.from({ length: p }, () => zeros(p));
  for (let j = 0; j < p; j++) for (let i = j; i >= 0; i--) {
    let s = i === j ? 1 : 0;
    for (let l = i + 1; l <= j; l++) s -= R[l][i] * back[l][j];
    back[i][j] = s / R[i][i];
  }
  return { Z: X.map((_, i) => basis.map(q => q[i] * Math.sqrt(k))), back };
}

// ================= SEPARATION =================
// A coefficient is infinite if there is a direction c ≠ 0 in which no study's likelihood falls: zᵢ′c = 0 for a study with a finite estimate of its own,
// ≥ 0 if its count is the highest possible, ≤ 0 if it is the lowest. This depends on the data only, not on τ.
//
// Let the conditions be bᵢ′c ≥ 0: for studies at an end, bᵢ = ±zᵢ without its part along the zᵢ of the other studies (c has no such part). Of the points
// t = −Σbᵢ − Σyᵢbᵢ with all yᵢ ≥ 0, the one nearest to 0 is found by non-negative least squares (Lawson & Hanson 1974). That settles it, with a proof
// either way (Farkas):
//   t = 0   then Σ(1 + yᵢ)bᵢ = 0. For any c with all bᵢ′c ≥ 0, a sum of terms ≥ 0 is then 0, so every bᵢ′c = 0: there is no direction
//   t ≠ 0   then c = −t is one: bᵢ′c ≥ 0 because more of bᵢ would not bring t closer to 0, and Σbᵢ′c = t′t > 0
// Conditions with bᵢ′c > 0 are then left out of the first sum, not of the second, and it is done again, until t = 0. That gives the conditions that have
// bᵢ′c = 0 in every direction (`fixed`). A coefficient can be infinite if it can be ≠ 0 in the space orthogonal to those.

// The nearest point to `target` that is a sum of `rows` with weights ≥ 0: the weights, and the difference; null if the search does not end
function nearest(target, rows, tol) {
  const y = zeros(rows.length);
  let active = [];
  const solveActive = () => {                         // least squares with these rows only, without a limit on the weights. `last`: how independent the last row is
    const basis = [], R = active.map(i => { const v = rows[i].slice(), along = split(v, basis), size = Math.sqrt(dot(v, v)); basis.push(v.map(x => x / size)); return [...along, size]; });
    const rest = target.slice(), along = split(rest, basis), s = zeros(active.length);
    for (let i = s.length - 1; i >= 0; i--) { s[i] = along[i]; for (let l = i + 1; l < s.length; l++) s[i] -= R[l][i] * s[l]; s[i] /= R[i][i]; }
    return { s, rest, last: R[R.length - 1]?.[R.length - 1] };
  };
  for (let round = 0, rest = target.slice(), refused = new Set(); round < 20 * (rows.length + 10); round++) {
    let enter = -1, most = tol;
    rows.forEach((b, i) => { const gain = dot(b, rest); if (gain > most && !refused.has(i) && !active.includes(i)) { enter = i; most = gain; } });
    if (enter < 0) return { y, rest };
    active.push(enter);
    let now = solveActive();
    if (!(now.last > 1e-10 && now.s[active.length - 1] > 0)) { active.pop(); refused.add(enter); continue; }         // its gain is a rounding error
    refused.clear();
    while (now.s.some(v => !(v > 0))) {               // go towards the solution as far as all weights stay ≥ 0
      const part = Math.min(...now.s.map((v, i) => v > 0 ? 1 : y[active[i]] / (y[active[i]] - v)));
      now.s.forEach((v, i) => { const at = active[i]; y[at] = v > 0 || y[at] / (y[at] - v) > part ? y[at] + part * (v - y[at]) : 0; });
      active = active.filter(i => y[i] > 0);
      now = solveActive();
    }
    active.forEach((i, j) => { y[i] = now.s[j]; });
    rest = now.rest;
  }
  return null;
}

// The columns whose coefficient is infinite (none: []), with a direction for β in which each of them changes, or { error }
function separation({ Z, back }, X, end) {
  const p = Z[0].length, unit = v => { const size = Math.sqrt(dot(v, v)); return v.map(x => x / size); };
  const size = X[0].map((_, j) => Math.sqrt(sum(X.map(row => row[j] ** 2)) / X.length));
  // Rounding errors in Z grow with the correlation between the columns of X
  const tol = 1e-10 + 1e-14 * Math.max(...back.map((row, j) => size[j] * Math.sqrt(dot(row, row))));
  const rows = Z.map((z, i) => unit(z).map(x => end[i] < 0 ? -x : x)), inner = rows.filter((_, i) => !end[i]), outer = rows.filter((_, i) => end[i]);
  const within = spanOf(inner, tol), B = outer.map(z => { const b = z.slice(); split(b, within); return b; });
  const total = weights => zeros(p).map((_, j) => sum(B.map((b, i) => weights[i] * b[j])));

  let fixed = B.map(() => true), direction = zeros(p);
  while (fixed.includes(true)) {
    const open = fixed.map(Number), found = nearest(total(open).map(x => -x), B, 1e-15 * B.length);
    if (!found) return { error: true };
    // The proof, from the weights only. They are large if conditions are almost the same or opposite, and so are the rounding errors then
    const sums = total(found.y.map((y, i) => y + open[i]));
    if (Math.sqrt(dot(sums, sums)) <= tol + 1e-14 * sum(found.y)) break;
    const c = unit(found.rest.map(x => -x)), gains = B.map(b => dot(b, c)), next = fixed.map((f, i) => f && !(gains[i] > tol));
    if (gains.some(g => g < -tol) || next.every((f, i) => f === fixed[i])) {         // too close to call: no study's mean would change by more than rounding errors
      if (fixed.includes(false)) break; else return { error: true };
    }
    fixed = next; direction = direction.map((x, j) => x + c[j]);
  }
  if (!fixed.includes(false)) return { infinite: [] };

  const others = spanOf([...inner, ...outer.filter((_, i) => fixed[i])], tol), infinite = [];
  back.forEach((row, j) => {
    if (row.every(x => x === 0)) return;              // only from provenSeparation()
    const free = unit(row); split(free, others);      // the direction that changes coefficient j most
    if (!(Math.sqrt(dot(free, free)) > tol)) return;
    infinite.push(j);
    if (Math.abs(dot(unit(row), direction)) > 1e-3 * Math.sqrt(dot(direction, direction))) return;
    const room = Math.min(...B.map((b, i) => fixed[i] ? Infinity : dot(b, direction) / Math.abs(dot(b, free))));
    direction = direction.map((x, i) => x + 0.37 * Math.min(room, 1e3) * free[i]);
  });
  if (!infinite.length) return { error: true };
  return { infinite: infinite.length > 1 ? infinite.filter(j => j > 0) : infinite, direction: back.map((row, j) => infinite.includes(j) ? dot(row, direction) : 0) };
}

// For a fit that failed: separation() can miss an infinite coefficient if the studies with a finite estimate determine a column of X only just, such as a spline
// of which they have the first part only. In Z their rounding errors are then as large as what the other studies say. Here every column of X is scaled by
// its values for those studies only, and `null` has the directions in which their means do not change at all: usually one column that is 0 for all of them.
// What the other studies say about these directions goes to separation(). Its answer counts only if the direction found proves itself with X. Otherwise null
function provenSeparation(X, end) {
  const p = X[0].length, inner = X.filter((_, i) => !end[i]), basis = [], R = [], cols = [], nulls = [];
  let least = 1;                                      // how independent the columns are for these studies: rounding errors grow with 1/least
  for (let j = 0; j < p; j++) {
    const v = inner.map(row => row[j]), scale = Math.max(0, ...v.map(Math.abs)), unscaled = scale || 1, w = v.map(x => x / unscaled), whole = Math.sqrt(dot(w, w));
    const along = split(w, basis), size = Math.sqrt(dot(w, w));
    if (scale > 0 && size > 1e-9 * whole) { least = Math.min(least, size / whole); basis.push(w.map(x => x / size)); R.push([...along, size].map(x => x * unscaled)); cols.push(j); continue; }
    const d = zeros(p);
    d[j] = 1;
    for (let again = 0; again < 3; again++) {         // takes from d what still changes their means. The first time that is column j, then rounding errors
      const part = split(inner.map(row => dot(row, d)), basis), s = zeros(cols.length);
      for (let i = cols.length - 1; i >= 0; i--) { s[i] = part[i]; for (let l = i + 1; l < cols.length; l++) s[i] -= R[l][i] * s[l]; s[i] /= R[i][i]; }
      s.forEach((v, i) => { d[cols[i]] -= v; });
    }
    nulls.push(d);
  }
  if (!nulls.length) return null;
  // x′d, or 0 if that is only rounding errors
  const times = (row, d) => { const terms = row.map((x, l) => x * d[l]), t = sum(terms); return Math.abs(t) > 1e-13 / least * sum(terms.map(Math.abs)) ? t : 0; };
  const said = X.map(row => nulls.map(d => times(row, d))), most = nulls.map((_, m) => Math.max(...said.map(row => Math.abs(row[m]))));
  if (!most.every(m => m > 0)) return null;
  const rows = said.map((row, i) => ({ z: row.map((x, m) => x / most[m]), x: X[i], end: end[i] })).filter(r => r.end && r.z.some(x => x !== 0));
  const found = separation({ Z: rows.map(r => r.z), back: zeros(p).map((_, l) => nulls.map((d, m) => d[l] / most[m])) }, rows.map(r => r.x), rows.map(r => r.end));
  if (found.error || !found.infinite.length) return null;
  const rise = X.map((row, i) => times(row, found.direction) * (end[i] || -1));
  return X.every((_, i) => end[i] ? rise[i] >= 0 : rise[i] === 0) && rise.some(r => r > 0) ? found : null;
}

// ================= MAXIMISATION =================
// Highest point of a concave function: Newton's method. at(g) gives ll, its gradient `grad`, minus its second derivatives `info`, and `g`. A step changes
// no study's mean by more than `reach`, which doubles each time that this was too careful (nearly separated data can have means of ±1000). It is shortened
// until the function does not fall. That it does not is certain if it still rises there in the direction of the step. Near the top (3e-5 standard errors)
// the gain is less than the rounding errors, and the whole step is taken.
// It stops when the next step would be below `tol` standard errors. Values above 0 are impossible: far from the data the integrals overflow.
const largest = (Z, step) => Math.max(...Z.map(z => Math.abs(dot(z, step))));
function climb(at, start, Z, reach, tol) {
  let r = at(start);
  for (let i = 0, before = Infinity; i < MAX_ITER; i++) {
    const L = cholFactor(r.info);
    if (!L) return null;
    let step = Array.from(cholSolveVec(L, r.grad));
    const size = Math.sqrt(dot(step, r.grad));
    if (size < tol || (size < 1e-6 && size > before / 2)) return { ...r, L };        // the second: only rounding errors are left
    if (!Number.isFinite(size)) return null;
    before = size;
    const most = largest(Z, step);
    const limited = most > reach;
    if (limited) step = step.map(x => x * reach / most);
    const rise = dot(step, r.grad);
    let part = 1, next;
    for (let half = 0; ; half++) {
      next = at(r.g.map((x, j) => x + part * step[j]));
      const slope = dot(next.grad, step);
      if (next.ll < NOISE && (size < 3e-5 || next.ll >= r.ll - (slope >= 0 ? 1e-9 * Math.abs(r.ll) : 0))) break;
      if (half === 60) return null;
      const guess = rise / (rise - slope);            // where the slope would be 0 if it changed evenly
      part *= guess > 0.1 && guess < 0.5 ? guess : guess <= 0.1 ? 0.1 : 0.5;
    }
    if (limited && part === 1) reach *= 2;
    r = next;
  }
  return null;
}

// Adds the parts of study i to the gradient and the information
function addTo(r, z, first, second) {
  for (let j = 0; j < z.length; j++) { r.grad[j] += first * z[j]; for (let l = 0; l < z.length; l++) r.info[j][l] -= second * z[j] * z[l]; }
}
const empty = (g, more) => ({ g, ll: 0, grad: zeros(g.length), info: g.map(() => zeros(g.length)), ...more });

// Log-likelihood of all studies, relative to the saturated model, and its derivatives with respect to γ and τ (t, tt, and `cross` for both)
function evaluate(fits, Z, g, tau) {
  const r = empty(g, { tau, t: 0, tt: 0, mm: 0, cross: zeros(g.length) });
  fits.forEach((f, i) => {
    const one = { ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0 };
    addStudy(f, dot(Z[i], g), tau, one);
    r.ll += one.ll; r.t += one.t; r.tt += one.tt; r.mm += one.mm;
    addTo(r, Z[i], one.m, one.mm);
    for (let j = 0; j < g.length; j++) r.cross[j] += one.mt * Z[i][j];
  });
  return finish(r);
}

// If every count is at an end of its range, the likelihood tends to a constant when γ = cτ and τ → ∞: Φ(±zᵢ′c) for each study. The highest over c
function farthest(Z, end) {
  const at = c => {
    const r = empty(c);
    Z.forEach((z, i) => {
      const u = end[i] * dot(z, c), upper = u >= 0 ? normalSF(u) : 0, log = u >= 0 ? Math.log1p(-upper) : Math.log(normalMills(-u) / Math.sqrt(2 * Math.PI)) - u * u / 2;
      const d = u >= 0 ? Math.exp(-u * u / 2) / Math.sqrt(2 * Math.PI) / (1 - upper) : 1 / normalMills(-u);         // φ(u)/Φ(u)
      r.ll += log; addTo(r, z, end[i] * d, -d * (u + d));
    });
    return r;
  };
  return climb(at, zeros(Z[0].length), Z, 2, 1e-9)?.ll ?? NaN;
}

function maximise(fits, X) {
  const r = highest(fits, X), proven = r.cause === "numerical" ? provenSeparation(X, fits.map(f => f.end)) : null;
  return proven ? { cause: "separated", ...proven } : r;
}

function highest(fits, X) {
  const k = X.length, p = X[0].length, end = fits.map(f => f.end);
  if (k < p + 1) return { cause: "insufficient_k", error: "Insufficient studies for regression" };
  const design = independent(X);
  if (!design) return { cause: "collinear", error: "Collinear moderators" };
  const { Z, back } = design, separated = separation(design, X, end);
  if (separated.error) return { cause: "numerical", error: "The likelihood could not be maximised: whether a coefficient is infinite cannot be decided." };
  if (separated.infinite.length) return { cause: "separated", ...separated };

  const { grid, bound } = searchRange(fits);
  const start = wls(Z, fits.map(f => f.home), fits.map(f => 1 / f.se ** 2)).beta;
  const failed = { cause: "numerical", error: "The likelihood could not be maximised: the numbers are too extreme." };
  if (!start.every(Number.isFinite)) return failed;
  let broken = false;
  const search = overTau((tau, near, exact) => {
    if (broken) return near;
    // The best γ for a given τ changes with τ by `turn`. Not too far: a mean that is far off on the wrong side has a likelihood that overflows
    const by = near && Math.min(tau - near.tau, (2 + 2 * tau) / largest(Z, near.turn)), from = near ? near.g.map((x, j) => x + near.turn[j] * by) : start;
    const best = (start, tol) => { const r = climb(g => evaluate(fits, Z, g, tau), start, Z, 2 + 2 * tau, tol); if (r) r.turn = Array.from(cholSolveVec(r.L, r.cross)); return r; };
    let r = best(from, exact ? 1e-9 : 1e-4);
    // The sign of the slope decides on which side of τ the maximum is. With γ off by 1e-4 standard errors, the slope can be off by this much
    if (r && !exact && Math.abs(r.t) <= 1e-4 * Math.sqrt(dot(r.cross, r.turn))) r = best(r.g, 1e-9);
    if (!r) { broken = true; return near ?? evaluate(fits, Z, from, tau); }
    r.curve = r.tt + dot(r.cross, r.turn);            // second derivative with respect to τ, with the best γ for each τ
    return r;
  }, grid, bound);
  if (broken || !search.best || !Number.isFinite(search.best.ll)) return failed;
  const limit = end.includes(0) ? -Infinity : farthest(Z, end);
  if (Number.isNaN(limit)) return failed;
  if (limit > search.best.ll + NOISE) Object.assign(search, { best: search.points[search.points.length - 1], edge: true });

  // Covariance: from the second derivatives for γ and τ; if τ² = 0, from those for γ alone. It is that for a fixed τ plus what the uncertainty in τ adds
  const { best, points: [zero], edge } = search, isTop = best.tau === 0 || best.curve < 0;
  const fixed = cholInverse(best.L), V = fixed.map((row, j) => row.map((v, l) => !isTop ? NaN : best.tau === 0 ? v : v - best.turn[j] * best.turn[l] / best.curve));
  const half = back.map(row => zeros(p).map((_, l) => sum(row.map((b, j) => b * V[j][l]))));
  const vcov = back.map((_, i) => back.map((row, j) => dot(half[Math.min(i, j)], back[Math.max(i, j)])));
  return {
    beta: back.map(row => dot(row, best.g)), se: vcov.map((row, j) => Math.sqrt(row[j])), vcov, tau2: best.tau ** 2,
    ll: best.ll + sum(fits.map(f => f.saturated)), QE: Math.max(0, -2 * zero.ll), inside: { back, gamma: best.g, vcov: V },
    convergence: { converged: !edge && isTop, iters: NaN, maxIters: NaN, reason: edge ? "tau_range" : isTop ? null : "no_se", source: "GLMM" },
  };
}

// ================= THE FIT =================
const REMEMBERED = 40;                                       // fits per first study: a run needs one per moderator and two more

/**
 * Fit θᵢ ~ N(xᵢ′β, τ²) by maximum likelihood, with the exact distribution of the counts.
 * @param {object[]} used      - studies with information about the effect, as `used` of select() gives them, without those that lack a moderator value
 * @param {string} type        - "OR", "IRR", "PLO" or "IR"
 * @param {number[][]} X       - one row per study in `used`, all numbers finite; the first column is the intercept
 * @param {string[]} colNames  - of X
 * @returns {object} k, p, colNames, and
 *   beta, se, vcov  on the scale of X
 *   tau2
 *   ll              log-likelihood with all constants; for OR and IRR conditional on the totals
 *   QE              likelihood ratio test of the model with τ² = 0 against the saturated model
 *   convergence     as in glmm(): converged is false if τ ran to the end of the search range (reason "tau_range": the numbers then have no meaning) or if
 *                   there is no SE ("no_se")
 *   inside          the fit in γ, with β = back·γ: for testable()
 *   or { error, cause, …NaN fields }. cause: "insufficient_k" (fewer than p + 1 studies), "collinear", "separated" or "numerical". If "separated":
 *   infinite        names of the columns with an infinite coefficient, without the intercept unless it is the only one
 *   direction       a change of β, with none of these 0, in which the likelihood does not fall
 * The result does not depend on the order of the studies.
 */
export function glmmRegression(used, type, X, colNames) {
  const k = used.length, p = colNames.length, none = zeros(p).fill(NaN);
  const r = k ? remember(used, type, X) : { cause: "insufficient_k", error: "Insufficient studies for regression" };
  if (!r.cause) return { ...r, k, p, colNames };
  const infinite = (r.infinite ?? []).map(j => colNames[j]);
  return {
    error: r.error ?? `Infinite coefficients: ${infinite.join(", ")}`, cause: r.cause, infinite, direction: r.direction ?? null,
    beta: none, se: none, vcov: none.map(() => none), tau2: NaN, ll: NaN, QE: NaN, convergence: null, k, p, colNames,
  };
}

function remember(used, type, X) {
  const fits = memo(used[0], "regression", () => new Map()), key = `${type}::${used.map(studyId)}::${X.map(row => row.join()).join(";")}`;
  const r = fits.get(key) ?? maximiseSorted(used, type, X);
  fits.delete(key); fits.set(key, r);                        // the last one used goes to the end
  if (fits.size > REMEMBERED) fits.delete(fits.keys().next().value);
  return r;
}

// Sums depend on the order of their terms in the last digits. So the studies are put in an order that depends only on their data
function maximiseSorted(used, type, X) {
  const rows = used.map((s, i) => { const f = likelihood(s, type); return { f, x: X[i], order: [...X[i], ...MODELS[type].counts.map(c => s[c]), f.home] }; });
  rows.sort((a, b) => { const j = a.order.findIndex((v, i) => v !== b.order[i]); return j < 0 ? 0 : a.order[j] - b.order[j]; });
  return maximise(rows.map(r => r.f), rows.map(r => r.x));
}

// uncorrelated(X), or null if wls() or uncorrelated() finds that a column depends on the others
export const independent = X => wls(X, zeros(X.length), X.map(() => 1)).rankDeficient ? null : uncorrelated(X);

// The combinations of testable(), each as a row of factors for γ. null if rounding errors hide how many of them there are
export function testRows(back, cols) {
  const basis = spanOf(cols.map(j => { const size = Math.sqrt(dot(back[j], back[j])); return back[j].map(x => x / size); }), 1e-13);
  return basis.length < cols.length ? null : basis;
}

/**
 * For a Wald test that the coefficients `cols` of a fit are all 0: as many combinations of them, with their covariance. The test statistic b′V⁻¹b is the
 * same for all combinations with the same span. From β and vcov themselves it can be wrong by a factor of 3 if columns of X are almost collinear, such as
 * a moderator of 10⁷ ± 10 and its interaction. The combinations here are orthogonal in γ, so that V is not close to singular.
 * @returns {{beta: number[], vcov: number[][]}|null}  null if rounding errors hide how many of them there are
 */
export function testable({ inside: { back, gamma, vcov } }, cols) {
  const basis = testRows(back, cols);
  if (!basis) return null;
  const half = basis.map(b => vcov.map(row => dot(row, b)));
  return { beta: basis.map(b => dot(b, gamma)), vcov: half.map(h => basis.map(b => dot(h, b))) };
}
