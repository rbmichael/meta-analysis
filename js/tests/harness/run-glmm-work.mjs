// =============================================================================
// run-glmm-work.mjs — leave-one-out and cumulative analysis with a GLMM: the right maximum in every row, and not too much work for it
//
//   node js/tests/harness/run-glmm-work.mjs           (about 6 s; also part of run_tests.mjs, as its own process)
//
// The rows share integrals and the search over τ uses interpolated values (js/stats/glmm-core.js, addRough()). Ways in which that could go wrong:
//   - a row keeps the maximum of the full set although another one is higher: compared with R
//   - the search passes over a maximum
//   - an interpolated value is taken where it is not exact enough: for the sign of a slope, or as a limit of a profile likelihood interval. Compared with R
//   - a row depends on what was calculated before it: each is compared with the same fit on new study objects, and with points around it
//   - it becomes slow again: the integrals are counted, so the speed of the computer does not matter
// =============================================================================
import { compute, glmm, glmmSubset, glmmLogLik, leaveOneOut, cumulativeMeta } from "../../stats/analysis.js";
import { likelihood, addStudy, addRough, overTau, select, work } from "../../stats/glmm-core.js";
import { glmmRegression } from "../../stats/glmm-regression.js";

let pass = 0, fail = 0;
const chk = (label, ok, got = "") => { console.log(`  ${ok ? "✅" : "❌"} ${label}${ok ? "" : `: ${got}`}`); if (ok) pass++; else fail++; };
const studies = (type, rows) => rows.map((r, i) => ({ ...compute(r, type), label: `S${i + 1}` }));
const plo = (x, n) => x.map((v, i) => ({ x: v, n: n[i] }));

// ── Two maxima: which one is higher depends on the studies ──────────────────
// [μ, τ²] from R by brute force: dbinom() summed over a fine grid of true effects, maximised by optim() from nine values of τ, and with τ = 0
const TWO = [
  { x: [6000, 17, 15, 12, 13, 23], n: [20000, 34, 27, 40, 61, 70], full: [-0.8448513, 0],
    without: [[-0.5718696, 0.1947941], [-0.8464493, 0], [-0.8464731, 0], [-0.8448464, 0], [-0.8435942, 0], [-0.8453147, 0]],
    first: [[-0.8456821, 0], [-0.334625, 0.1850957], [-0.4691326, 0.142418], [-0.8453147, 0], [-0.8448513, 0]] },
  { x: [6000, 16, 38, 30, 14], n: [20000, 37, 79, 51, 74], full: [-0.4767461, 0.3223441],
    without: [[-0.3618508, 0.3801985], [-0.517184, 0.4008701], [-0.577703, 0.3677374], [-0.6766953, 0.2042058], [-0.2692425, 0.1765715]],
    first: [[-0.8461336, 0], [-0.4811724, 0.1008545], [-0.2692425, 0.1765715], [-0.4767461, 0.3223441]] },
];
console.log("--- Two maxima (R) ---");
for (const [i, { x, n, full, without, first }] of TWO.entries()) {
  const s = studies("PLO", plo(x, n)), left = leaveOneOut(s, "GLMM", "normal", null, { type: "PLO" }), cumulative = cumulativeMeta(s, "GLMM", "normal", 0.05, "PLO").slice(1);
  const wrong = (rows, expected) => rows.map((r, j) => [r.RE ?? r.estimate, r.tau2, ...expected[j]]).filter(([mu, tau2, m, t]) => !(Math.abs(mu - m) < 5e-7 && Math.abs(tau2 - t) < 5e-7)).join(" / ");
  for (const [what, rows, expected] of [["all studies", [left.full], [full]], ["leave-one-out", left.rows, without], ["cumulative", cumulative, first]])
    chk(`dataset ${i + 1}, ${what}`, rows.length === expected.length && !wrong(rows, expected), wrong(rows, expected));
}
{
  // A maximum just beside a point of the former search grid, whose slope had the wrong sign because its μ was not exact: τ² was 0.2543244 (from R as above)
  const m = glmm(studies("PLO", plo([270, 12, 12], [1941, 30, 55])), "PLO");
  chk("maximum beside a point of the grid", Math.abs(m.RE + 1.2799921) < 5e-7 && Math.abs(m.tau2 - 0.254319) < 5e-7, `${m.RE}, ${m.tau2}`);
}

// ── Values from R, as above ─────────────────────────────────────────────────
console.log("--- Maxima, limits and integrals that need exact values (R) ---");
{
  const near = (label, got, expected, tol) => chk(label, got.length === expected.length && got.every((v, i) => Math.abs(v - expected[i]) <= tol * Math.max(1, Math.abs(expected[i]))), got);
  // The true maximum (τ² = 0.3243741) is just above a point of the grid (τ² = 0.3243658), where the interpolated slope has the wrong sign. isClear() must notice that
  // it is too close to 0, or the search ends at that point
  const m = glmm(studies("IR", [[0, 4.2818], [3, 4.7], [4, 4.7], [0, 2.7]].map(([x, t]) => ({ x, t }))), "IR");
  near("slope too close to 0 for interpolation: calculated exactly", [m.RE, m.tau2], [-1.0437488, 0.3243741], 5e-7);
  // The same for μ in a regression, here with an intercept only. With μ off by 1e-4 SE, τ² was 8.31314, a point of the grid
  const irr = studies("IRR", [[8, 405, 0, 9], [0, 18, 4, 69], [0, 15, 6, 180], [4, 261, 0, 24], [8, 66, 0, 21], [1, 180, 0, 15]].map(([x1, t1, x2, t2]) => ({ x1, t1, x2, t2 })));
  const z = glmmRegression(select(irr, "IRR").used, "IRR", irr.map(() => [1]), ["intercept"]);
  near("regression: maximum beside a point of the grid", [z.beta[0], z.tau2], [0.9753296, 8.3141244], 1e-6);
  // Profile likelihood limits of μ, from optimize() and uniroot(). Without the exact finish they are off by 1e-5 to 2e-4
  const s = studies("PLO", plo(TWO[1].x, TWO[1].n)), full = glmm(s, "PLO", "PL"), rows = leaveOneOut(s, "GLMM", "PL", null, { type: "PLO" }).rows;
  near("profile likelihood limits, all studies", [full.ciLow, full.ciHigh], [-1.1423823, 0.2043298], 5e-7);
  near("profile likelihood limits, leave-one-out", rows.flatMap(r => [r.lb, r.ub]), [-1.2301243, 0.4987542, -1.3818934, 0.3571451, -1.4144063, 0.2808112, -1.3368408, -0.0075548, -0.8281167, 0.3638952], 5e-7);
  // Very precise studies with few events, and studies with only events: μ is far from the data of some of them
  const only = (what, x, n, expected) => { const r = glmm(studies("PLO", plo(x, n)), "PLO"); near(`${what}: μ, SE, τ²`, [r.RE, r.seRE, r.tau2], expected, 1e-6); };
  only("one study with only events", [2503, 24707, 247, 2485, 962], [1e6, 1e7, 1e5, 1e6, 962], [-2.833548, 2.951764, 41.4044]);
  only("three studies with only events", [33, 3367, 3356, 750, 757, 27], [1e5, 1e7, 1e7, 750, 757, 27], [3.78036, 6.497717, 167.44171]);
}
{
  // μ up to 14 from the study's own estimate, against a sum over 40,001 values of z
  let most = 0, where = "";
  for (const [type, row] of [["PLO", { x: 0, n: 300 }], ["PLO", { x: 300, n: 300 }], ["PLO", { x: 3, n: 300 }], ["IRR", { x1: 48, t1: 1, x2: 0, t2: 1 }], ["OR", { a: 0, b: 300, c: 20, d: 280 }], ["OR", { a: 5, b: 295, c: 20, d: 280 }], ["IR", { x: 0, t: 300 }], ["IR", { x: 20, t: 300 }]]) {
    const f = likelihood(studies(type, [row])[0], type), out = [0, 0, 0];
    for (const tau of [0.2, 0.6, 2]) for (const far of [-14, -12.92, -7, -2, 2, 7, 12.92, 14]) {
      const mu = f.home + far, end = 40 + Math.abs(far) / tau, h = end / 20000, logs = [], total = { ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0 };
      for (let i = -20000; i <= 20000; i++) { f.at(mu + tau * i * h, out); logs.push(out[0] - (i * h) ** 2 / 2); }
      const top = logs.reduce((x, y) => Math.max(x, y)), dense = top + Math.log(logs.reduce((x, y) => x + Math.exp(y - top), 0) * h / Math.sqrt(2 * Math.PI));
      addStudy(f, mu, tau, total);
      const error = Math.abs(total.ll - dense) / (1 + Math.abs(dense));
      if (!(error <= most)) { most = error; where = `${type} ${JSON.stringify(row)}, τ = ${tau}, μ ${far} from its estimate: ${total.ll}, not ${dense}`; }
    }
  }
  chk("integrals far from the study's own estimate", most < 1e-8, where);
}

// ── A maximum between two points of the grid, with a slope below 0 at both ──
{
  // In x = log τ the slope is δ² − (x − c)², above 0 only from c − δ to c + δ, so the maximum is at c + δ
  const grid = [0.1, 0.15, 0.225, 0.3375], c = Math.log(0.18), d = 0.1;
  const at = tau => {
    if (tau === 0) return { tau, ll: -1, slope: -1, t: 0, curve: -2 };
    const x = Math.log(tau) - c, slope = d * d - x * x;                  // with respect to x
    return { tau, ll: d * d * x - x ** 3 / 3, slope: slope / (2 * tau * tau), t: slope / tau, curve: (-2 * x - slope) / (tau * tau) };
  };
  const { best } = overTau(at, grid);
  chk("a maximum that the slopes at the points of the grid do not show", Math.abs(Math.log(best.tau) - c - d) < 1e-6, best.tau);
}

// ── Random data ─────────────────────────────────────────────────────────────
let state = 1;
const random = () => { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()), between = (a, b) => a + (b - a) * random();
const events = (n, p) => { let x = 0; for (let i = 0; i < n; i++) if (random() < p) x++; return x; };
const expit = x => 1 / (1 + Math.exp(-x));
// `large`: the first studies have many people and agree, the others do not, so that there can be two maxima
function draw(type, k, large = 0) {
  return Array.from({ length: k }, (_, i) => {
    const n1 = Math.round(i < large ? between(5000, 20000) : Math.exp(between(Math.log(40), Math.log(300)))), n2 = Math.round(n1 * between(0.7, 1.4));
    const base = -2 + (i < large ? 0 : 0.4 * normal()), theta = i < large ? 0 : (large ? 1 : -0.3) + 0.4 * normal(), a = events(n1, expit(base + theta)), c = events(n2, expit(base));
    return { OR: { a, b: n1 - a, c, d: n2 - c }, IRR: { x1: a, t1: n1, x2: c, t2: n2 }, PLO: { x: a, n: n1 }, IR: { x: a, t: n1 } }[type];
  });
}

console.log("--- Rows do not depend on what was calculated before, and are maxima ---");
for (const type of ["OR", "IRR", "PLO", "IR"]) for (const large of [0, 3]) {
  const rows = draw(type, 8, large), all = studies(type, rows), what = `${type}${large ? ", three large studies" : ""}`;
  let apart = 0, higher = -Infinity;
  for (const ci of ["normal", "PL"]) {
    // In this order: the cumulative analysis fills in values far from those of the full set
    const cumulative = cumulativeMeta(all, "GLMM", ci, 0.05, type), left = leaveOneOut(all, "GLMM", ci, null, { type });
    const compare = (chosen, { RE, ciLow, ciHigh, tau2 }) => {
      const alone = glmmSubset(studies(type, chosen), type, ci), limit = (x, y) => x === y ? 0 : Math.abs(x - y);
      apart = Math.max(apart, ...[[RE, alone.RE], [ciLow, alone.ciLow], [ciHigh, alone.ciHigh]].map(([x, y]) => limit(x, y) / alone.seRE), Math.abs(tau2 - alone.tau2) / (alone.tau2 + alone.seRE ** 2));
      if (ci === "PL") return;
      // No higher likelihood close by, nor for a much larger or smaller τ
      const s = studies(type, chosen), top = glmmLogLik(s, type, RE, tau2), tau = Math.sqrt(tau2);
      for (const t of [0, 0.02, 0.05, 0.1, 0.2, 0.4, 0.7, 1.1, 1.6, 0.97 * tau, 1.03 * tau]) for (let j = -10; j <= 10; j++) higher = Math.max(higher, glmmLogLik(s, type, RE + j * 0.1, t * t) - top);
    };
    rows.forEach((_, i) => { const r = left.rows[i]; compare(rows.filter((_, j) => j !== i), { RE: r.estimate, ciLow: r.lb, ciHigh: r.ub, tau2: r.tau2 }); });
    for (let i = 2; i <= rows.length; i++) compare(rows.slice(0, i), cumulative[i - 1]);
  }
  chk(`${what}: as on new study objects`, apart < 1e-7, `${apart} SE apart`);
  chk(`${what}: no higher likelihood on a grid`, higher < 1e-9, `${higher} higher`);
}

// ── The interpolation ───────────────────────────────────────────────────────
console.log("--- Interpolated integrals ---");
for (const type of ["OR", "IRR", "PLO", "IR"]) {
  let ll = 0, t = 0;
  for (const s of studies(type, [...draw(type, 6), ...draw(type, 1, 1), { OR: { a: 0, b: 30, c: 4, d: 26 }, IRR: { x1: 0, t1: 30, x2: 4, t2: 26 }, PLO: { x: 0, n: 30 }, IR: { x: 0, t: 30 } }[type]])) {
    const f = likelihood(s, type), sum = () => ({ ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0, size: 0 });
    for (const tau of [0.05, 0.075, 0.3, 1.3, 9]) for (let j = -12; j <= 12; j++) {
      const exact = sum(), rough = sum(), mu = f.home + 0.21 * j * Math.hypot(tau, f.se);
      addStudy(f, mu, tau, exact); addRough(f, mu, tau, rough);
      ll = Math.max(ll, Math.abs(rough.ll - exact.ll) / (1 + Math.abs(exact.ll))); t = Math.max(t, Math.abs(rough.t - exact.t) / rough.size);
    }
  }
  chk(`${type}: log-likelihood and its derivative with respect to τ`, ll < 1e-7 && t < 1e-3, `relative errors ${ll} and ${t}`);
}
{
  const [s] = studies("PLO", draw("PLO", 1)), f = likelihood(s, "PLO"), total = { ll: 0, m: 0, t: 0, mm: 0, mt: 0, tt: 0, size: 0 };
  let most = 0;
  for (let i = 0; i < 6000; i++) { addRough(f, -1500 + 0.5 * i, 0.05 * 1.5 ** (i % 7), total); most = Math.max(most, [...f.kept.values()].reduce((n, row) => n + row.values.size, 0)); }
  chk("the number of values kept with a study has a limit", most > 1500 && most <= 2002, most);
}

// ── The amount of work ──────────────────────────────────────────────────────
// Integrals per study for the pooled result, leave-one-out and cumulative analysis together. `limit`: about 1.5 times the number when this was written.
// Before the rows shared their integrals it was ten times as much or more, which is the last number
console.log("--- Number of integrals ---");
for (const [type, k, ci, limit, before] of [["OR", 40, "normal", 360, 3400], ["OR", 40, "PL", 1000, 11800], ["PLO", 40, "normal", 450, 3600], ["IR", 100, "normal", 1000, 9300]]) {
  const all = studies(type, draw(type, k)), start = work.integrals;
  glmm(all, type, ci); cumulativeMeta(all, "GLMM", ci, 0.05, type); leaveOneOut(all, "GLMM", ci, null, { type });
  const per = (work.integrals - start) / k;
  chk(`${type}, ${k} studies, ${ci}: at most ${limit} integrals per study (${before} before)`, per > k && per <= limit, per);
  const again = work.integrals;
  leaveOneOut(all, "GLMM", ci, null, { type }); glmm(all, type, ci);
  chk("  and none when it is asked for again, as by the reports", work.integrals === again, work.integrals - again);
}

// With many studies the likelihood falls steeply on both sides of its maximum over τ. If the rough limits of a profile likelihood interval are then not exact enough, each
// is searched for again with exact integrals: 45 to 95 for each row and study. That is worst if τ is halfway between two points of the grid, as here (0.57 and 0.85)
for (const [type, k] of [["PLO", 200], ["IR", 400], ["OR", 400]]) {
  const rows = Array.from({ length: k }, () => {
    const n1 = Math.round(between(30, 230)), n2 = Math.round(between(30, 230)), base = -1 + 0.5 * normal(), theta = 0.3 + 0.7 * normal(), only = expit(-0.7 + 0.7 * normal());
    const a = events(n1, expit(base + theta)), c = events(n2, expit(base)), x = events(n1, only);
    return { OR: { a, b: n1 - a, c, d: n2 - c }, PLO: { x, n: n1 }, IR: { x, t: n1 } }[type];
  });
  const all = studies(type, rows), left = 8;
  glmmSubset(all, type, "PL");
  const start = work.integrals;
  for (let i = 0; i < left; i++) glmmSubset(all.filter((_, j) => j !== i), type, "PL");
  const per = (work.integrals - start) / k / left;
  chk(`${type}, ${k} studies, PL: at most 15 integrals per study for a row of leave-one-out`, per > 1 && per <= 15, per);
}

console.log(`\n${fail ? "FAILED" : "PASSED"} ${pass}/${pass + fail} checks of the GLMM's subsets`);
process.exit(fail ? 1 : 0);
