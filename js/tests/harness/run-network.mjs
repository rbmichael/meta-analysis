// =============================================================================
// run-network.mjs — network meta-analysis: the app against netmeta and metafor's rma.mv(), and relations that must hold for any data
//
//   node js/tests/harness/run-network.mjs               (about 2 s, also part of run_tests.mjs)
//
// Reference values: js/tests/crosscheck_network.json, written by scripts/crosscheck_network.R. What its fields mean is in its `about`.
// =============================================================================
import { readFileSync } from "node:fs";
import { networkArms, networkMeta, networkComparison, studyContrasts, compute, meta, NETWORK_INPUTS } from "../../stats/analysis.js";
import { validateStudy } from "../../core/profiles.js";
import { MIN_VAR } from "../../core/constants.js";

const { networks, analyses } = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url), "utf8"));
const METHODS = ["REML", "ML", "DL", "PM"];
let checks = 0, failed = 0, shown = 0;
function claim(where, ok, got = "") {
  checks++;
  if (ok) return;
  failed++;
  if (shown++ < 40) console.log(`❌ ${where} ${got}`);
}
// The difference in units of `unit`: an SE for an effect, the value itself for an SE or a variance. A value that is missing (null) is never near
const near = (where, got, want, unit, tol) => claim(where, Number.isFinite(want) && Math.abs(got - want) <= tol * unit, `: app ${got}, expected ${want}`);
const same = (where, got, want) => claim(where, JSON.stringify(got) === JSON.stringify(want), `: app ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

const rowsOf = ({ rows }) => rows.study.map((_, i) => Object.fromEntries(Object.keys(rows).map(f => [f, rows[f][i]])));
const freeze = x => { if (x && typeof x === "object") { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
let seed = 11;
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const shuffled = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// Is everything there that is compared below? Otherwise a missing value would only mean fewer comparisons
const count = (list, n) => Array.isArray(list) && list.length === n && list.every(Number.isFinite), limitsOf = (x, n) => x?.length === 2 && x.every(l => count(l, n));
function complete(where, a, studies) {
  const t = a.treatments.length, all = t * (t - 1) / 2, tests = a.df > 0;
  claim(`${where}, reference: arms or SMDs`, a.measure === "SMD" ? a.arms === undefined && a.smd?.length === studies.length && a.smd.every(({ yi, V }, s) => { const m = studies[s].arms.length - 1; return count(yi, m) && V?.length === m && V.every(row => count(row, m)); })
    : a.smd === undefined && a.arms?.yi?.length === a.arms?.vi?.length && a.arms.yi.every((y, i) => (y === null) === (a.arms.vi[i] === null)));
  if (a.parts) return claim(`${where}, reference: parts`, a.parts.length > 1 && a.parts.flat().length === t && !a.fits);
  claim(`${where}, reference: pairs`, ["a", "b", "k"].every(f => count(a.pairs?.[f], all)) && new Set(a.pairs.a.map((x, i) => `${x} ${a.pairs.b[i]}`)).size === all && a.pairs.a.every((x, i) => x < a.pairs.b[i]));
  same(`${where}, reference: estimators`, Object.keys(a.fits).sort(), [...METHODS].sort());
  for (const method of METHODS) {
    const f = a.fits[method];
    claim(`${where}, ${method}, reference: estimates and SEs`, count(f.est, all) && count(f.se, all) && f.se.every(x => x > 0));
    for (const field of ["ci", "ci90", "ci99"]) {
      const c = f[field];
      if (field !== "ci" && method !== "REML") { claim(`${where}, ${method}, reference: ${field}`, c === undefined); continue; }
      claim(`${where}, ${method}, reference: ${field}`, limitsOf(c?.normal, t - 1) && (tests ? limitsOf(c.t, t - 1) && limitsOf(c.prediction, t - 1) : c.t === undefined && c.prediction === undefined));
      claim(`${where}, ${method}, reference: p of ${field}`, field === "ci" ? count(c?.p, t - 1) && (tests ? count(c.pT, t - 1) : c.pT === undefined) : c?.p === undefined && c?.pT === undefined);
    }
  }
}

// ---- Against R: arm values, studies left out, counts, Q, and for each estimator τ², I², all comparisons and the intervals ----
const REASON = { "events: none": "no_events", "events: all": "all_events" };
let compared = 0, exactP = 0;
for (const a of analyses) {
  const where = `${a.network}, ${a.measure}`, rows = freeze(rowsOf(networks.find(n => n.name === a.network))), data = freeze(networkArms(rows, a.measure));       // frozen: nothing may be changed later
  claim(`${where}: error of the arms`, data.error === null, data.error);
  complete(where, a, data.studies);
  same(`${where}: treatments`, [...data.treatments].sort((x, y) => x < y ? -1 : 1), a.treatments);
  if (a.arms) {
    data.arms.forEach((arm, i) => {
      claim(`${where}, row ${i}: used`, arm.used === (a.arms.yi[i] !== null) && !Object.keys(arm.errors).length, arm.used);
      if (arm.used) { near(`${where}, row ${i}: yi`, arm.yi, a.arms.yi[i], Math.sqrt(a.arms.vi[i]), 1e-9); near(`${where}, row ${i}: vi`, arm.vi, a.arms.vi[i], a.arms.vi[i], 1e-9); }
    });
    same(`${where}: studies with a zero cell`, data.zero, a.zero);
    same(`${where}: studies left out`, data.leftOut, a.leftOut.map(({ study, why }) => ({ study, reason: REASON[why] })));
  } else {
    same(`${where}: studies`, data.studies.map(s => s.study), a.smd.map(s => s.study));
    a.smd.forEach(({ study, yi, V }, s) => { const got = studyContrasts(data.studies[s]); yi.forEach((y, i) => {
      near(`${where}, ${study}: yi`, got.yi[i], y, Math.sqrt(V[i][i]), 1e-9);
      V[i].forEach((x, j) => near(`${where}, ${study}: V[${i}][${j}]`, got.V[i][j], x, Math.sqrt(V[i][i] * V[j][j]), 1e-9));
    }); });
  }

  if (a.parts) {
    const m = networkMeta(data.studies), byName = p => [...p].sort((x, y) => x < y ? -1 : 1);
    same(`${where}: parts`, m.parts.map(byName).sort(), a.parts.map(byName).sort());
    claim(`${where}: the message names all treatments`, m.error?.includes(`${m.parts.length} separate parts`) && a.parts.flat().every(t => m.error.includes(t)), m.error);
    claim(`${where}: numbers without a network`, Number.isNaN(m.tau2) && !m.est.length);
    continue;
  }
  compared++;
  for (const method of METHODS) {
    const at = `${where}, ${method}`, want = a.fits[method], m = networkMeta(data.studies, { method });
    claim(`${at}: error`, !m.error && m.convergence.converged && m.convergence.source === `tau2_${method}`, m.error ?? JSON.stringify(m.convergence));
    if (m.error) continue;
    const no = a.treatments.map(t => m.treatments.indexOf(t)), one = (res, i) => networkComparison(res, no[a.pairs.a[i]], no[a.pairs.b[i]]);
    same(`${at}: parts`, m.parts, [m.treatments]);
    for (const f of ["k", "effects", "df"]) claim(`${at}: ${f}`, m[f] === a[f], m[f]);
    const asText = (designs, name) => designs.map(d => `${d.treatments.map(name).sort((x, y) => x - y).join()}: ${d.k}`).sort();
    same(`${at}: designs`, asText(m.designs, i => no.indexOf(i)), asText(a.designs, i => i));
    same(`${at}: studies of the designs`, m.designs.flatMap(d => d.studies).sort((x, y) => x - y), data.studies.map((_, i) => i));
    claim(`${at}: studies of a design`, m.designs.every(d => d.studies.length === d.k && d.studies.every(i => data.studies[i].arms.map(arm => m.treatments.indexOf(arm.treatment)).sort((x, y) => x - y).join() === d.treatments.join())));
    near(`${at}: τ²`, m.tau2, want.tau2, want.tau2, 1e-5);
    if (a.df > 0) {
      near(`${at}: I²`, m.I2, want.I2, 100, 1e-6);
      near(`${at}: Q`, m.Q, a.Q.total.Q, Math.max(1, a.Q.total.Q), 1e-9); near(`${at}: p of Q`, m.Qp, a.Q.total.p, 1, 1e-9);
    } else claim(`${at}: df = 0`, m.Q === 0 && m.tau2 === 0 && m.tau2Boundary && [m.Qp, m.I2, m.typical, m.predCrit].every(Number.isNaN), JSON.stringify([m.Q, m.tau2, m.Qp, m.I2]));
    want.est.forEach((est, i) => {
      const c = one(m, i), pair = `${at}, ${a.treatments[a.pairs.a[i]]} against ${a.treatments[a.pairs.b[i]]}`;
      near(`${pair}: estimate`, c.est, est, want.se[i], 1e-6); near(`${pair}: SE`, c.se, want.se[i], want.se[i], 1e-6);
      claim(`${pair}: studies that compare them`, c.k === a.pairs.k[i], c.k);
    });
    // Treatment j minus the first one of the file
    for (const [level, field] of [[95, "ci"], [90, "ci90"], [99, "ci99"]]) if (want[field]) for (const ciMethod of ["normal", "t"]) {
      const r = networkMeta(data.studies, { method, ciMethod, alpha: 1 - level / 100 }), limits = want[field], own = limits[ciMethod] ?? limits.normal, name = `${at}, ${ciMethod}, ${level}%`;
      claim(`${name}: distribution`, r.dist === (ciMethod === "t" && a.df > 0 ? "t" : "z") && r.noT === (ciMethod === "t" && a.df === 0), `${r.dist} ${r.noT}`);
      for (let j = 1; j < a.treatments.length; j++) {
        const c = networkComparison(r, no[j], no[0]), se = want.se[j - 1], wide = Math.sqrt(se ** 2 + want.tau2);
        near(`${name}, ${j}: lower limit`, c.ciLow, own[0][j - 1], se, 1e-6); near(`${name}, ${j}: upper limit`, c.ciHigh, own[1][j - 1], se, 1e-6);
        if (a.df > 0) { near(`${name}, ${j}: lower prediction limit`, c.predLow, limits.prediction[0][j - 1], wide, 1e-6); near(`${name}, ${j}: upper prediction limit`, c.predHigh, limits.prediction[1][j - 1], wide, 1e-6); }
        else claim(`${name}, ${j}: a prediction interval with df = 0`, Number.isNaN(c.predLow) && Number.isNaN(c.predHigh));
        const p = ciMethod === "t" && a.df > 0 ? limits.pT : limits.p;
        if (level === 95) {
          near(`${name}, ${j}: p`, c.pval, p[j - 1], 1, 1e-7);
          // Also far in the tail: a difference of 1e-6 in the estimate and the SE changes ln p by up to 1e-6·(1 + z²)
          if (p[j - 1] > 0) { near(`${name}, ${j}: small p`, c.pval, p[j - 1], p[j - 1], 1e-6 * (1 + c.stat ** 2)); exactP += p[j - 1] < 1e-7; }
        }
      }
    }
    // The covariance matrix says the same as the SEs, and the independent effects have the model's variances
    for (let x = 0; x < m.theta.length; x++) for (let y = 0; y < x; y++) {
      near(`${at}: theta`, m.theta[x] - m.theta[y], m.est[x][y], m.se[x][y], 1e-6);
      near(`${at}: vcov`, m.vcov[x][x] + m.vcov[y][y] - 2 * m.vcov[x][y], m.se[x][y] ** 2, m.vcov[x][x] + m.vcov[y][y], 1e-9);
    }
  }
}
claim("networks compared with R", compared === 104 && analyses.length === 107, `${compared} of ${analyses.length}`);
claim("p-values below 1e-7", exactP > 100, exactP);

// ---- p-values far in the tail: R's 2*pnorm(-z) and 2*pt(-t, df) ----
{
  const p = (dist, df, stat) => networkComparison({ est: [[0, stat], [-stat, 0]], se: [[0, 1], [1, 0]], direct: [[0, 1], [1, 0]], tau2: 0, crit: 1, predCrit: 1, dist, df }, 0, 1).pval;
  const Z = [[0.5, 6.170750774519739e-01], [2, 4.550026389635842e-02], [5, 5.733031437583878e-07], [8, 1.244192114854357e-15], [12, 3.552964224155358e-33], [20, 5.507248237212467e-89], [30, 9.813427854296374e-198], [37, 1.145114244504915e-299]];
  const T = { 1: [[0.5, 7.048327646991336e-01], [5, 1.256659163780023e-01], [40, 1.591217982405162e-02], [1000, 6.366195601611177e-04], [1e6, 6.366197723673691e-07]],
    4: [[0.5, 6.433299631818633e-01], [5, 7.490433881274526e-03], [40, 2.334016322601269e-06], [1000, 5.999960000210015e-12], [1e6, 5.999999999959993e-24]],
    25: [[0.5, 6.214477851902287e-01], [5, 3.727107481445392e-05], [40, 3.469980277759170e-24], [1000, 4.707037820177951e-59], [1e6, 4.708454483957167e-134]], 200: [[0.5, 6.176247523164607e-01], [5, 1.250198127771539e-06], [40, 2.248739653520226e-97]] };
  for (const sign of [1, -1]) {
    for (const [z, want] of Z) near(`p of z = ${sign * z}`, p("z", 9, sign * z), want, want, 1e-9);
    for (const [df, list] of Object.entries(T)) for (const [t, want] of list) near(`p of t = ${sign * t}, ${df} df`, p("t", +df, sign * t), want, want, 1e-9);
  }
}

// ---- Variances from 1e-10 to 1e10: against integers with 600 binary digits after the point ----
// Written directly from the model, y ~ N(Xθ, V + τ²B), without transformation: with W = V⁻¹ and P = W − WX(X′WX)⁻¹X′W, Q = y′Py and, by the method of moments,
// τ² = (Q − df)/tr(PB) (DerSimonian & Laird), the typical variance is df/tr(PB); then θ and its covariance matrix (X′MX)⁻¹ with M = (V + τ²B)⁻¹
{
  const BITS = 600n, ONE = 1n << BITS, times = (a, b) => a * b >> BITS, over = (a, b) => (a << BITS) / b, number = a => Number(a) / 2 ** 600;
  const big = x => { let e = 0n; while (!Number.isInteger(x)) { x *= 2; e++; } return (BigInt(x) << BITS) >> e; };                    // exact
  const make = (m, n, f) => Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => f(i, j))), turned = A => make(A[0].length, A.length, (i, j) => A[j][i]);
  const product = (A, B) => make(A.length, B[0].length, (i, j) => A[i].reduce((s, a, l) => s + times(a, B[l][j]), 0n)), plus = (A, B, f = ONE) => make(A.length, A[0].length, (i, j) => A[i][j] + times(f, B[i][j]));
  const trace = A => A.reduce((s, row, i) => s + row[i], 0n);
  const inverse = A => {                                                     // Gauss-Jordan; A is positive definite
    const n = A.length, M = A.map((row, i) => [...row, ...row.map((_, j) => i === j ? ONE : 0n)]);
    for (let c = 0; c < n; c++) { const pivot = M[c][c]; M[c] = M[c].map(x => over(x, pivot)); for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; M[r] = M[r].map((x, j) => x - times(f, M[c][j])); } }
    return M.map(row => row.slice(n));
  };
  const exact = (rows, treatments) => {
    const t = treatments.length, sum = list => list.reduce((s, A) => plus(s, A));
    const studies = [...new Set(rows.map(r => r.study))].map(study => {
      const arms = rows.filter(r => r.study === study), v = arms.map(r => over(times(big(r.sd), big(r.sd)), big(r.n))), m = arms.length - 1;
      return { y: make(m, 1, i => big(arms[i + 1].mean) - big(arms[0].mean)), V: make(m, m, (i, j) => v[0] + (i === j ? v[i + 1] : 0n)), B: make(m, m, (i, j) => i === j ? ONE : ONE / 2n),
        X: make(m, t - 1, (i, j) => (arms[i + 1].treatment === treatments[j + 1] ? ONE : 0n) - (arms[0].treatment === treatments[j + 1] ? ONE : 0n)) };
    });
    const fit = tau2 => {
      const parts = studies.map(({ y, V, B, X }) => { const W = inverse(plus(V, B, tau2)), XW = product(turned(X), W); return { W, XWX: product(XW, X), XWy: product(XW, y), yWy: product(product(turned(y), W), y)[0][0], WB: trace(product(W, B)), XWBWX: product(product(XW, B), turned(XW)) }; });
      const vcov = inverse(sum(parts.map(p => p.XWX))), XWy = sum(parts.map(p => p.XWy)), theta = product(vcov, XWy);
      return { vcov, theta, Q: parts.reduce((s, p) => s + p.yWy, 0n) - product(turned(theta), XWy)[0][0], trPB: parts.reduce((s, p) => s + p.WB, 0n) - trace(product(vcov, sum(parts.map(p => p.XWBWX)))) };
    };
    const df = BigInt(rows.length - studies.length - t + 1), { Q, trPB } = fit(0n), typical = over(df * ONE, trPB), tau2 = Q > df * ONE ? over(Q - df * ONE, trPB) : 0n, { theta, vcov } = fit(tau2);
    const effect = [0n, ...theta.map(row => row[0])], cov = make(t, t, (i, j) => i && j ? vcov[i - 1][j - 1] : 0n);
    return { Q: number(Q), typical: number(typical), tau2: number(tau2), est: make(t, t, (a, b) => number(effect[a] - effect[b])), se: make(t, t, (a, b) => Math.sqrt(number(cov[a][a] + cov[b][b] - 2n * cov[a][b]))) };
  };

  let heterogeneous = 0, homogeneous = 0;
  // In every third network the first treatment has only imprecise arms, and in every third one only imprecise studies connect the first two treatments with the others: some
  // comparisons are then far more precise than what they have to be calculated from if everything is compared with one treatment. In the last ones the effects are large beside the SEs
  for (let i = 0; i < 60; i++) {
    const loose = i % 3, size = i < 45 ? 1 : 100, t = 3 + i % 4, k = t + 1 + i % 5, names = "ABCDEF".slice(0, t).split(""), rows = [];
    for (let s = 0; s < k; s++) {
      const set = new Set(s < t - 1 ? [names[s], names[s + 1]] : []), arms = Math.min(t, 2 + s % 3);
      for (const name of shuffled(names)) if (set.size < arms) set.add(name);
      // SDs from 1e-5 to 1e5, one participant; only one arm of a study below 1e-4, so that no variance has to be raised to 1e-8
      (s ? shuffled([...set]) : [...set]).forEach((treatment, j) => {
        const far = loose === 2 ? treatment === "A" : loose === 1 && "AB".includes(treatment) && [...set].some(name => !"AB".includes(name));
        const sd = 10 ** (far ? 4 + random() : (j ? -4 : -5) + (loose ? 3 : 9) * random());
        rows.push({ study: `S${s}`, treatment, mean: size * names.indexOf(treatment) + (i % 2 ? 4 : 1) * sd * (random() - 0.5), sd, n: 1 });
      });
    }
    const where = `variances from 1e-10 to 1e10, network ${i}`, data = networkArms(rows, "MD"), m = networkMeta(data.studies, { method: "DL" }), want = exact(rows, m.treatments);
    claim(`${where}: no variance raised`, !data.clamped.length && !m.error, m.error);
    if (m.error) continue;
    near(`${where}: typical variance`, m.typical, want.typical, want.typical, 1e-6);
    near(`${where}: Q`, m.Q, want.Q, Math.max(1, want.Q), 1e-9); near(`${where}: τ²`, m.tau2, want.tau2, want.tau2, 1e-5);
    for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) if (a !== b) { near(`${where}: estimate`, m.est[a][b], want.est[a][b], want.se[a][b], 1e-6); near(`${where}: SE`, m.se[a][b], want.se[a][b], want.se[a][b], 1e-6); }
    if (want.tau2 > 0) heterogeneous++; else homogeneous++;
  }
  claim("variances from 1e-10 to 1e10: networks with and without heterogeneity", heterogeneous >= 5 && homogeneous >= 5, `${heterogeneous} ${homogeneous}`);
}

// ---- Relations ----
// Are two results the same, treatments matched by name(treatment of the second)?
function sameResult(where, data, other, name = t => t, opts = {}) {
  const m = networkMeta(data.studies, opts), n = networkMeta(other.studies, opts);
  const text = (parts, of) => parts.map(p => p.map(of).sort().join()).sort();
  same(`${where}: parts`, text(n.parts, t => t), text(m.parts, name));
  claim(`${where}: error`, !m.error === !n.error && !m.error === (m.parts.length === 1), n.error);
  if (m.error || n.error) return;
  const no = m.treatments.map(t => n.treatments.indexOf(name(t)));
  claim(`${where}: treatments`, no.every(i => i >= 0) && n.treatments.length === no.length, n.treatments.join());
  for (const f of ["k", "effects", "df", "dist"]) claim(`${where}: ${f}`, m[f] === n[f], n[f]);
  same(`${where}: designs`, n.designs.map(d => d.k).sort(), m.designs.map(d => d.k).sort());
  near(`${where}: τ²`, n.tau2, m.tau2, m.tau2, 1e-6);
  near(`${where}: Q`, n.Q, m.Q, Math.max(1, m.Q), 1e-9);
  if (m.df > 0) near(`${where}: I²`, n.I2, m.I2, 100, 1e-6);
  no.forEach((i, a) => no.forEach((j, b) => { if (a !== b) { near(`${where}: estimate`, n.est[i][j], m.est[a][b], m.se[a][b], 1e-6); near(`${where}: SE`, n.se[i][j], m.se[a][b], m.se[a][b], 1e-6); claim(`${where}: direct`, n.direct[i][j] === m.direct[a][b]); } }));
}
for (const a of analyses) {
  const rows = rowsOf(networks.find(n => n.name === a.network)), data = networkArms(rows, a.measure), where = `${a.network}, ${a.measure}`;
  const names = new Map(shuffled([...new Set(rows.map(r => r.treatment))]).map((t, i) => [t, ["constructor", "__proto__", "toString", "2", "1", "a, b"][i] ?? `T${i}`]));
  for (const method of ["REML", "DL"]) {
    sameResult(`${where}, ${method}, other order of the rows`, data, networkArms(shuffled(rows), a.measure), undefined, { method });
    sameResult(`${where}, ${method}, reversed`, data, networkArms([...rows].reverse(), a.measure), undefined, { method });         // the last arm of every study is now the first
    sameResult(`${where}, ${method}, other names of treatments and studies`, data, networkArms(rows.map(r => ({ ...r, study: `hasOwnProperty ${r.study}`, treatment: names.get(r.treatment) })), a.measure), t => names.get(t), { method });
  }
}
{
  // The order of the treatments is that of the table, also if a study has its rows apart, and rows that cannot be used do not count
  const row = (study, treatment, mean = 1, n = 10) => ({ study, treatment, mean, sd: 1, n }), rows = [row("1", "z", 1, 0), row("2", "b"), row("1", "c"), row("2", "a"), row("1", "b", 2)];
  const d = networkArms(rows, "MD");
  same("order of the treatments", [d.treatments, networkMeta(d.studies).treatments, d.treatmentsLeftOut], [["b", "c", "a"], ["b", "c", "a"], ["z"]]);
}

// A study with two arms: the yi and vi of Standard mode
const TWO = {                                                                // the second arm against the first
  OR: (p, q) => ({ a: q.events, b: q.n - q.events, c: p.events, d: p.n - p.events }), IRR: (p, q) => ({ x1: q.events, t1: q.time, x2: p.events, t2: p.time }),
  MD: (p, q) => ({ m1: q.mean, sd1: q.sd, n1: q.n, m2: p.mean, sd2: p.sd, n2: p.n }),
};
TWO.RR = TWO.RD = TWO.OR; TWO.SMD = TWO.MD;
let pairs = 0;
for (const a of analyses) for (const s of networkArms(rowsOf(networks.find(n => n.name === a.network)), a.measure).studies) if (s.arms.length === 2) {
  const standard = compute(TWO[a.measure](...s.arms), a.measure), { yi: [yi], V: [[vi]] } = studyContrasts(s);
  pairs++;
  near(`${a.network}, ${a.measure}, ${s.study}: yi of Standard mode`, yi, standard.yi, standard.se, 1e-9); near(`${a.network}, ${a.measure}, ${s.study}: vi of Standard mode`, vi, standard.vi, standard.vi, 1e-9);
}
claim("studies with two arms", pairs > 1000, pairs);

// Two treatments: the same as meta(), whichever of the two is the first arm of a study
const someArm = type => type === "IRR" ? { events: Math.floor(20 * random()), time: 50 + 100 * random() } : NETWORK_INPUTS[type].includes("events") ? { events: 1 + Math.floor(15 * random()), n: 20 + Math.floor(30 * random()) }
  : { mean: 5 + 4 * random(), sd: 1 + 3 * random(), n: 5 + Math.floor(40 * random()) };
for (const type of Object.keys(NETWORK_INPUTS)) for (const k of [2, 3, 8, 20]) {
  const rows = Array.from({ length: k }, (_, i) => shuffled(["A", "B"]).map(treatment => ({ study: `S${i}`, treatment, ...someArm(type) }))).flat(), data = networkArms(rows, type);
  const studies = data.studies.map(({ arms }) => compute(TWO[type](arms.find(x => x.treatment === "A"), arms.find(x => x.treatment === "B")), type));
  for (const method of METHODS) for (const ciMethod of ["normal", "t"]) for (const alpha of [0.05, 0.1]) {
    const where = `two treatments, ${type}, k = ${k}, ${method}, ${ciMethod}, ${alpha}`, n = networkMeta(data.studies, { method, ciMethod, alpha }), m = meta(studies, method, ciMethod, alpha), c = networkComparison(n, n.treatments.indexOf("B"), n.treatments.indexOf("A"));
    near(`${where}: τ²`, n.tau2, m.tau2, Math.max(m.tau2, 1e-6 * n.typical), 1e-6); near(`${where}: I²`, n.I2, m.I2, 100, 1e-6); near(`${where}: Q`, n.Q, m.Q, Math.max(1, m.Q), 1e-9);
    claim(`${where}: df`, n.df === m.df && n.k === k && n.dist === m.dist);
    for (const [f, g] of [["est", "RE"], ["se", "seRE"], ["ciLow", "ciLow"], ["ciHigh", "ciHigh"], ...(ciMethod === "t" && k > 2 ? [["predLow", "predLow"], ["predHigh", "predHigh"]] : [])]) near(`${where}: ${f}`, c[f], m[g], m.seRE, 1e-6);
    near(`${where}: p`, c.pval, m.pval, 1, 1e-6);
  }
}

// ---- Arms that cannot be used: the rules of the effect types for the same inputs, and a reason for each ----
const VALUES = [0, 1, 2, 5, 5.5, 10, 0.5, -1, NaN, undefined, null, Infinity, -Infinity, "", "5"];
const PROFILE = {                                                            // profiles.js: the inputs there; for SMD, the other group is fine
  OR: ["PLO", (events, n) => ({ x: events, n })], RR: ["PLN", (events, n) => ({ x: events, n })], RD: ["PR", (events, n) => ({ x: events, n })], IRR: ["IR", (events, time) => ({ x: events, t: time })],
  MD: ["MN", (mean, sd, n) => ({ m: mean, sd, n })], SMD: ["SMD", (mean, sd, n) => ({ m1: mean, sd1: sd, n1: n, m2: 1, sd2: 1, n2: 9 })],
};
const FINE = { events: 4, n: 10, time: 10, mean: 1, sd: 1 }, fineArm = type => Object.fromEntries(NETWORK_INPUTS[type].map(f => [f, FINE[f]]));
for (const [type, inputs] of Object.entries(NETWORK_INPUTS)) {
  const combinations = inputs.reduce((all, f) => all.flatMap(o => VALUES.map(v => ({ ...o, [f]: v }))), [{}]);
  for (const arm of combinations) {
    const where = `${type}, ${Object.entries(arm).map(([f, v]) => `${f} ${JSON.stringify(v) ?? v}`).join(", ")}`, values = Object.values(arm), numbers = values.every(v => typeof v === "number");
    const d = networkArms([{ study: "1", treatment: "A", ...arm }, { study: "1", treatment: "B", ...fineArm(type) }, { study: "1", treatment: "C", ...fineArm(type) }], type), errors = d.arms[0].errors;
    // The profile takes only numbers from the table; an empty or a text cell is never a number here
    const [profile, asked] = PROFILE[type], ok = numbers && validateStudy(asked(...values), profile).valid;
    claim(`${where}: usable`, d.arms[0].used === ok && !Object.keys(errors).length === ok, JSON.stringify(errors));
    if (!ok) {
      claim(`${where}: the reason names an input`, Object.keys(errors).every(f => inputs.includes(f) && errors[f].startsWith(f)), JSON.stringify(errors));
      claim(`${where}: the other arms`, d.error === null && d.arms[1].used && d.arms[2].used && Number.isNaN(d.arms[0].yi) && Number.isNaN(d.arms[0].vi) && !d.leftOut.length && d.studies[0].arms.length === 2);
    }
  }
}
{
  const or = (study, treatment, events, n) => ({ study, treatment, events, n });
  const base = [or("1", "A", 3, 20), or("1", "B", 5, 20), or("2", "B", 6, 30), or("2", "C", 8, 30), or("3", "A", 2, 25), or("3", "C", 9, 25)];
  // A study with an arm that cannot be used goes on without it, and without its zero cell
  const bad = networkArms([...base, or("1", "C", 0, NaN), or("3", "B", 30, 20)], "OR");
  sameResult("arms that cannot be used", networkArms(base, "OR"), bad);
  claim("arms that cannot be used: zero cells and reasons", !bad.zero.length && !bad.leftOut.length && bad.arms[6].errors.n && bad.arms[7].errors.events === "events cannot exceed n", JSON.stringify(bad.arms.slice(6).map(a => a.errors)));
  // With fewer than two usable arms, a study is left out
  const few = networkArms([...base, or("4", "A", 3, 20), or("5", "A", 3, 20), or("5", "D", 3, 2), or("", "A", 1, 9), or("6", " ", 1, 9), or("6", "A", 1, 9), or("7", null, 1, 9), or(undefined, "A", 1, 9)], "OR");
  sameResult("studies with one arm", networkArms(base, "OR"), few);
  same("studies with one arm: left out", few.leftOut, ["4", "5", "6", "7"].map(study => ({ study, reason: "few_arms" })));
  same("treatments only in rows that are not used", [few.treatments, few.treatmentsLeftOut], [["A", "B", "C"], ["D"]]);
  same("rows without a name", few.arms.filter(a => a.errors.study || a.errors.treatment).map(a => [a.row, Object.keys(a.errors).join()]), [[9, "study"], [10, "treatment"], [12, "treatment"], [13, "study"]]);
  claim("one row per arm", few.arms.length === 14 && few.arms.every((a, i) => a.row === i));

  // The same treatment twice in one study, also if one of the two cannot be used
  for (const events of [4, NaN]) {
    const twice = networkArms([...base, or("2", "B", events, 30)], "OR");
    claim("a treatment twice in one study", twice.error?.includes('Study "2"') && twice.error.includes('treatment "B"') && !twice.studies.length, twice.error);
    same("a treatment twice in one study: which", twice.duplicates, [{ study: "2", treatment: "B" }]);
  }
  const [s] = networkArms(base, "OR").studies, direct = networkMeta([{ ...s, arms: [...s.arms, s.arms[1]] }]);
  claim("networkMeta() with a treatment twice in one study", direct.error?.includes('Study "1"') && direct.error.includes('treatment "B"'), direct.error);
  claim("networkMeta() with one arm", networkMeta([{ ...s, arms: [s.arms[0]] }]).error?.includes('Study "1"'));

  // No network at all
  const none = [["no rows", networkArms([], "OR"), "at least two treatments"], ["one treatment", networkArms([or("1", "A", 3, 20), or("2", "A", 3, 20)], "OR"), "at least two treatments"],
    ["one arm per study", networkArms([or("1", "A", 3, 20), or("2", "B", 3, 20)], "OR"), "at least two arms"], ["no events", networkArms([or("1", "A", 0, 20), or("1", "B", 0, 20)], "OR"), "No study can be used"], ["another measure", networkArms(base, "HR"), 'got "HR"'],
    ["a name of Object", networkArms(base, "constructor"), 'got "constructor"']];
  for (const [what, d, text] of none) { claim(`${what}: the reason`, d.error?.includes(text), d.error); claim(`${what}: networkMeta()`, typeof networkMeta(d.studies).error === "string"); }

  // Settings that do not exist: never another one instead. An error has the same fields as a result, without numbers
  const { studies } = networkArms(base, "OR"), result = networkMeta(studies);
  for (const opts of [{ method: "HE" }, { method: "GLMM" }, { method: "" }, { method: null }, { ciMethod: "KH" }, { ciMethod: "PL" }, { ciMethod: "T" }, { alpha: 0 }, { alpha: 1 }, { alpha: -0.05 }, { alpha: NaN }, { alpha: "0.05" }]) {
    const e = networkMeta(studies, opts), c = networkComparison(e, 0, 1);
    claim(`${JSON.stringify(opts)}: an error`, typeof e.error === "string" && Object.keys(result).every(f => e[f] !== undefined) && Object.values(e).every(x => typeof x !== "number" || Number.isNaN(x)) && Object.values(c).every(Number.isNaN), JSON.stringify(e));
  }
  same("the defaults", [result.method, result.ciMethod, result.alpha, result.dist], ["REML", "normal", 0.05, "z"]);
  claim("a treatment against itself", networkComparison(result, 1, 1).est === 0 && Number.isNaN(networkComparison(result, 1, 1).pval));
}

// ---- Variances at the limits ----
{
  // Below 1e-8: with two arms as in Standard mode; with more, no two arms have less together
  const md = (study, treatment, mean, sd, n = 10) => ({ study, treatment, mean, sd, n });
  const d = networkArms([md("1", "A", 1, 1e-6), md("1", "B", 1.1, 2e-5), md("2", "A", 1, 1e-7), md("2", "B", 1.2, 1e-7), md("2", "C", 1.3, 1), md("3", "B", 1, 1), md("3", "C", 1, 1)], "MD"), [one, two] = d.studies;
  const standard = compute(TWO.MD(...one.arms), "MD");
  near("a tiny variance: vi of Standard mode", studyContrasts(one).V[0][0], standard.vi, standard.vi, 1e-12); claim("a tiny variance: 1e-8", standard.vi === MIN_VAR);
  same("a tiny variance: which studies", d.clamped, ["1", "2"]);
  near("a tiny variance, three arms", two.arms[0].vi + two.arms[1].vi, MIN_VAR, MIN_VAR, 1e-12); near("a tiny variance, three arms: the third", two.arms[2].vi, 0.1, 0.1, 1e-7);
  // SMD: the variance of a study is raised, not a part of it. With d = 1 it is below 1e-8 and with d = 3 above it, although 1/n₁ + 1/n₂ is below in both
  for (const [d, raised] of [[1, true], [3, false]]) {
    const x = networkArms([md("1", "A", 0, 1, 3e8), md("1", "B", d, 1, 3e8)], "SMD"), g = compute(TWO.MD(...x.studies[0].arms), "SMD");
    near(`SMD, d = ${d}, a tiny variance: vi of Standard mode`, studyContrasts(x.studies[0]).V[0][0], g.vi, g.vi, 1e-9); claim(`SMD, d = ${d}, a tiny variance: raised`, x.studies[0].clamped === raised && (g.vi === MIN_VAR) === raised, g.vi);
  }
  // One study with numbers that are too extreme is left out, with that reason, and the others are analysed
  for (const [type, extreme] of [["MD", { mean: 1e200, sd: 1, n: 10 }], ["MD", { mean: 1, sd: 1e200, n: 10 }], ["SMD", { mean: 1e200, sd: 1, n: 10 }]]) {
    const good = [md("1", "A", 1, 1), md("1", "B", 2, 1), md("2", "B", 1, 1), md("2", "C", 3, 1), md("3", "A", 1, 1), md("3", "C", 4, 1)], x = networkArms([...good, md("4", "A", 1, 1), { study: "4", treatment: "B", ...extreme }], type), where = `${type}, one extreme study, ${JSON.stringify(extreme)}`;
    same(`${where}: left out`, x.leftOut, [{ study: "4", reason: "extreme" }]);
    claim(`${where}: its arms`, x.arms.slice(6).every(a => !a.used && Number.isNaN(a.yi) && Number.isNaN(a.vi) && !Object.keys(a.errors).length));
    sameResult(where, networkArms(good, type), x);
  }
  // τ² without convergence is said. tau2_metaReg() stops at once here with REML: t2 is in one study only, whose weight is just below the limit from which wls() takes special care of it, and 1 − its
  // leverage is a rounding error. If that function gets better, this needs other data
  const loop = networkArms([md("1", "A", 0.01, 5.1, 2), md("1", "B", 0.95, 0.067, 24), md("2", "B", -0.94, 0.007, 20), md("2", "C", 1.6, 0.027, 13), md("3", "A", 0.45, 29, 24), md("3", "B", -2.46, 0.016, 22)], "MD").studies;
  const stopped = networkMeta(loop).convergence, done = networkMeta(loop, { method: "ML" }).convergence;
  same("τ² without convergence", [stopped.converged, stopped.reason, stopped.source], [false, "max_iters", "tau2_REML"]); same("τ² with convergence", [done.converged, done.reason, done.source], [true, null, "tau2_ML"]);
  // Extreme numbers: a result or a reason
  for (const type of Object.keys(NETWORK_INPUTS)) for (const size of [1e-320, 1e-200, 1e-100, 1e-9, 1e9, 1e100, 1e200, 1e308]) for (const f of NETWORK_INPUTS[type]) {
    const rows = [["1", "A"], ["1", "B"], ["1", "C"], ["2", "A"], ["2", "B"], ["3", "B"], ["3", "C"], ["4", "A"], ["4", "C"]].map(([study, treatment], i) => { const arm = fineArm(type), first = NETWORK_INPUTS[type][0]; arm[first] += i % 3; return { study, treatment, ...arm, [f]: arm[f] * (i < 3 ? size : 1) }; });
    const x = networkArms(rows, type), m = x.error ? null : networkMeta(x.studies);
    claim(`${type}, ${f} × ${size}`, m === null || (m.error ? typeof m.error === "string" : [m.tau2, m.Q, m.Qp, m.I2, ...m.est.flat(), ...m.se.flat()].every(Number.isFinite)), JSON.stringify([x.leftOut, m?.error]));
  }
}

console.log(failed ? `→ FAIL: ${failed} of ${checks} checks of network meta-analysis failed` : `✅ Network meta-analysis: ${checks} comparisons with netmeta and metafor, and relations, agree`);
process.exit(failed ? 1 : 0);
