// =============================================================================
// relations.mjs — relations that must hold, whatever the data. No reference values: the app is compared with itself on changed data
// =============================================================================
// Used by run-relations.mjs, for a fixed set and for random runs.
//
// How it works. A suite makes a random dataset, and has relations (a change of the data, and what it must do to the results) and analyses. Each result
// has a kind, which says how it changes with the effects yi → s·c·yi + b and vi → c²·vi:
//   loc   an effect:                        s·c·x + b          dif   a difference of effects, a slope:   s·c·x
//   se    a standard error:                 c·x                var   a variance (τ²):                    c²·x
//   sgn   a z or t value, a slope on SE:    s·x                per   a slope on vi:                      s·x/c
//   inv   the same: Q, p, a count, a label                     ll    a log-likelihood of n values:       x − n·log c   ("ll:n", n is another result: one number, or one per outcome)
//   gam   the intercept for log τ²:         x + 2·log c        pct   the same, in %: I²
// Written before the kind:  @  one value per study, so in the order of the studies     #  a set: the order does not matter
// Written after the kind:   CI an interval: turned round by s = −1, and it must grow with the confidence level
//                           0  a test of "the effect is 0", or a direction: it changes with b, so it is not compared then
//                           ~  depends on the confidence level, but is not an interval
// Everything else must be the same at 90%, 95% and 99%.
//
// Differences are relative: to the value plus a yardstick, the typical SE of the data (or its square, …). Every analysis has a tolerance with its reason.
// A relation that does not hold for an analysis is in `not`, with the reason; or [reason, fields], if it does not hold for some results only. Anything else
// that does not hold is a bug. `undetermined(result, unit, original)`: results that the data do not determine, with the reason; they are left out.
// `maximum`: the name of the log-likelihood; the difference between the two then sets how far the estimates can be apart (see APART).
// Two fits can end in different places if the app says that a search did not finish, `unfinished(result)`, or if the likelihood has several maxima: then
// `severalMaxima(huge)` is the difference between the log-likelihoods from which they count as different places, if it is also more than their tolerance.
// Such pairs are not compared but counted, and run-relations.mjs fails if there are many.
// =============================================================================
import { compute, meta, metaMH, metaPeto, glmm, robustMeta, profileLikTau2, bayesMeta, priorSensitivity, eggerTest, beggTest, fatPetTest, petPeeseTest, harbordTest, petersTest, deeksTest,
  rueckerTest, rueckerTau2Test, failSafeN, henmiCopas, tesTest, waapWls, pCurve, pUniform, veveaHedges, halfNormalSelModel, negexpSelModel, powerSelModel, betaSelModel, SELECTION_PRESETS,
  influenceDiagnostics, leaveOneOut, cumulativeMeta, estimatorComparison, baujat, blupMeta, subgroupAnalysis, metaRegression, testContrast, robustOf, lsModel, rvePooled, meta3level, vcalc, mvMeta, studyWeights } from "../../stats/analysis.js";
import { permutationDesign } from "../../stats/regression.js";
import { permTestSync } from "../../stats/perm.js";
import { goshCompute } from "../../stats/gosh.js";
import { trimFill } from "../../stats/trimfill.js";
import { effectProfiles } from "../../core/profiles.js";

// ================= RANDOM DATA =================
export function generator(seed) {
  let state = seed >>> 0;
  const random = () => { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const between = (a, b) => a + (b - a) * random(), whole = (a, b) => a + Math.floor(random() * (b - a + 1)), pick = a => a[Math.floor(random() * a.length)];
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const shuffle = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = whole(0, i); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const count = (n, p) => { let x = 0; for (let i = 0; i < n; i++) if (random() < p) x++; return x; };
  return { random, between, whole, pick, normal, shuffle, count, log: (a, b) => Math.exp(between(Math.log(a), Math.log(b))) };
}

// ================= COMPARISON =================
const SAME = { s: 1, c: 1, b: 0 };
const RULES = {
  loc: (x, t) => t.s * t.c * x + t.b, dif: (x, t) => t.s * t.c * x, se: (x, t) => t.c * x, var: (x, t) => t.c ** 2 * x,
  sgn: (x, t) => t.s * x, per: (x, t) => t.s * x / t.c, inv: x => x, pct: x => x, gam: (x, t) => x + 2 * Math.log(t.c),
};
const YARD = { loc: u => u, dif: u => u, se: u => u, var: u => u * u, per: u => 1 / u, pct: () => 100 };
const parse = kind => { const [, mark, rule, n, ci, zero, level] = /^([@#]?)(loc|dif|se|var|sgn|per|inv|gam|pct|ll)(?::(\w+))?(CI)?(0)?(~)?$/.exec(kind); return { mark, rule, n, ci: !!ci, zero: !!zero, level: !!level }; };

// What the result `x` of the original data must become
function expected(x, k, t, base) {
  if (x == null || typeof x === "string" || typeof x === "boolean") return x ?? NaN;
  if (typeof x === "number") {
    if (k.rule !== "ll") return RULES[k.rule](x, t);
    return x - (t.units ? t.units.reduce((sum, c, i) => sum + base[k.n][i] * Math.log(c), 0) : [base[k.n]].flat().reduce((a, b) => a + b, 0) * Math.log(t.c)) - (t.added ?? 0);
  }
  const values = Array.from(x);
  if (k.mark === "@" && t.order) { const inner = { ...k, mark: "" }; return t.order.map(i => expected(values[i], inner, t, base)); }
  if (k.ci && typeof values[0] === "number") { const r = values.map(v => RULES[k.rule](v, t)); return t.s < 0 && ["loc", "dif", "sgn"].includes(k.rule) ? r.reverse() : r; }
  return values.map((v, i) => expected(v, k, t.units ? { ...t, c: t.units[i] } : t, base));
}
// The largest relative difference; Infinity if the shapes differ or only one of the two has a number
function difference(a, b, yard, shift = 0) {
  if (Array.isArray(a) || ArrayBuffer.isView(a)) return b?.length === a.length ? Array.from(a).reduce((m, x, i) => Math.max(m, difference(x, b[i], yard, shift)), 0) : Infinity;
  if (typeof a !== "number") return (a ?? null) === (b ?? null) || (Number.isNaN(b) && a == null) ? 0 : Infinity;
  if (Object.is(a, b) || a === b || (Number.isNaN(a) && b == null)) return 0;
  return Number.isFinite(a) && Number.isFinite(b) ? Math.abs(a - b) / (yard + Math.abs(a - shift)) : Infinity;
}
const sorted = x => Array.from(x).sort((a, b) => a - b);

// For tolerances that depend on the data: the smallest variance, how far the effects are from 0 in typical SEs, and the difference between the two log-likelihoods
const context = (data, t, gap = 0) => ({ least: data.least * Math.min(1, t.c ** 2), far: abs(t.b) / data.unit, gap });
const tolerance = (x, c) => typeof x === "function" ? x(c) : x;
// Has it a value? A listed result that never has one would pass in silence, so run-relations.mjs fails then, except for NO_VALUE
const filled = x => x != null && (typeof x === "object" ? Array.from(x).some(filled) : !Number.isNaN(x));
export const NO_VALUE = { error: "only if there is no fit, which is rare; it is there to compare it with a fit that does have numbers" };
// Compares the results of the changed data with what they must be; calls report(name, difference, expected, got)
function compare(analysis, base, changed, t, data, gap, only, leave, seen, report) {
  for (const [name, kind] of Object.entries(analysis.kinds)) {
    const k = parse(kind);
    if ((only && !only.includes(name)) || (t.b && k.zero) || leave.includes(name)) continue;
    let want = expected(base[name], k, t, base), got = changed[name];
    if (filled(want)) seen.add(`${analysis.name}: ${name}`);
    if (k.mark === "#") { want = sorted(want); got = sorted(got); }
    const tol = tolerance(analysis.loose?.[name] ?? analysis.tol, context(data, t, gap)), d = difference(want, got, YARD[k.rule]?.(data.unit * (t.units ? Math.max(...t.units) : t.c)) ?? 1, k.rule === "loc" ? t.b : 0);
    if (!(d <= tol)) report(name, d, want, got);
  }
}
// 90% within 95% within 99%, and all else the same. An end that is a limit of the possible values (0 for τ² and I², 1 for H², 100%, ∞) may stay where it is
const LIMITS = new Set([0, 1, 100, Infinity, -Infinity]);
function nested(analysis, levels, unit, report) {
  const pairs = x => x == null ? [] : typeof x[0] === "number" ? [Array.from(x)] : Array.from(x).flatMap(pairs);
  for (const [name, kind] of Object.entries(analysis.kinds)) {
    const k = parse(kind);
    if (k.level) continue;
    if (!k.ci) { const d = difference(levels[1][name], levels[0][name], YARD[k.rule]?.(unit) ?? 1) + difference(levels[1][name], levels[2][name], YARD[k.rule]?.(unit) ?? 1); if (!(d <= 1e-12)) report(name, d, levels[1][name], levels[0][name]); continue; }
    const [a, b, c] = levels.map(l => pairs(l[name]));
    a.forEach((inner, i) => {
      for (const [x, y] of [[inner, b[i]], [b[i], c[i]]].map(p => p.map(ends => ends.map(e => Math.abs(e) < 1e-12 ? 0 : e)))) {      // 1e-17 is a rounded 0
        const lower = y[0] < x[0] || (y[0] === x[0] && LIMITS.has(x[0])) || (isNaN(x[0]) && isNaN(y[0])), upper = y[1] > x[1] || (y[1] === x[1] && LIMITS.has(x[1])) || (isNaN(x[1]) && isNaN(y[1]));
        if (!(lower && upper)) report(name, Infinity, x, y);
      }
    });
  }
}

// ================= EFFECT TYPES =================
// For each type: random input, and its symmetries: [name, changed input, yi afterwards, factor of vi]. `why`: relations that do not apply.
const { log, sqrt, abs, PI } = Math;
const minus = y => -y, same = y => y;
const two = g => { const m1 = g.between(5, 40), m2 = g.between(5, 40); return { m1, sd1: m1 * g.between(0.1, 0.6), n1: g.whole(5, 200), m2, sd2: m2 * g.between(0.1, 0.6), n2: g.whole(5, 200) }; };
const table = g => { const n1 = g.whole(8, 150), n2 = g.whole(8, 150), p = g.pick([0.02, 0.1, 0.4, 0.8]), a = g.count(n1, p), c = g.count(n2, Math.min(0.95, p * g.between(0.5, 1.8))); return { a, b: n1 - a, c, d: n2 - c }; };
const paired = g => ({ m_pre: g.between(10, 30), sd_pre: g.between(2, 9), m_post: g.between(10, 30), sd_post: g.between(2, 9), n: g.whole(5, 120), r: g.pick([g.between(-0.5, 0.95), 0, NaN]) });
const corr = g => ({ r: g.between(-0.95, 0.95), n: g.whole(8, 300) }), partial = g => ({ ...corr(g), n: g.whole(12, 300), p: g.pick([0, 1, 4, NaN]) });
const share = g => { const n = g.whole(5, 300); return { x: g.pick([0, n, g.whole(0, n), g.whole(1, n - 1)]), n }; };
const rates = g => ({ x1: g.pick([0, g.whole(1, 60)]), t1: g.between(20, 900), x2: g.pick([0, g.whole(1, 60)]), t2: g.between(20, 900) });
const alpha = g => ({ alpha: g.between(0.2, 0.97), k: g.whole(2, 40), n: g.whole(10, 500) });
const counts = g => Array.from({ length: 4 }, () => g.whole(1, 30));

const groups = s => ({ ...s, m1: s.m2, sd1: s.sd2, n1: s.n2, m2: s.m1, sd2: s.sd1, n2: s.n1 });
const linear = (f, a) => s => ({ ...s, ...Object.fromEntries(["m1", "m2", "m_pre", "m_post", "m", "ref"].filter(x => x in s).map(x => [x, f * s[x] + a])), ...Object.fromEntries(["sd1", "sd2", "sd_pre", "sd_post", "sd"].filter(x => x in s).map(x => [x, abs(f) * s[x]])) });
const F = -2.54, G = 0.0721, A = 13.7;                 // units: x → F·x + A turns the scale round (more is worse), x → G·x is for ratio scales
const prePost = s => ({ ...s, m_pre: s.m_post, sd_pre: s.sd_post, m_post: s.m_pre, sd_post: s.sd_pre });
const arms = s => ({ a: s.c, b: s.d, c: s.a, d: s.b }), events = s => ({ a: s.b, b: s.a, c: s.d, d: s.c }), turned = s => ({ a: s.a, b: s.c, c: s.b, d: s.d });
const noEvents = s => ({ ...s, x: s.n - s.x }), opposite = s => ({ ...s, r: -s.r });
const armsTime = s => ({ x1: s.x2, t1: s.t2, x2: s.x1, t2: s.t1 }), time = s => ({ ...s, ...Object.fromEntries(["t", "t1", "t2"].filter(x => x in s).map(x => [x, G * s[x]])) });
const cells = [["groups swapped", arms, minus], ["events and non-events swapped", events, minus]], both = [...cells, ["rows and columns exchanged", turned, same, 1, s => s.a + s.c && s.b + s.d ? s : null]];     // not without events: a group would be empty
const COUNTS = "counts have no unit", RATIO = "a ratio: the unit cannot be turned round or shifted, only multiplied";

export const EFFECTS = {
  MD:         { input: two, holds: [["groups swapped", groups, minus], ["units", linear(F, A), y => F * y, F * F]] },
  SMD:        { input: two, holds: [["groups swapped", groups, minus], ["units", linear(F, A), minus]] },
  SMDH:       { input: two, holds: [["groups swapped", groups, minus], ["units", linear(F, A), minus]] },
  MD_paired:  { input: paired, holds: [["before and after swapped", prePost, minus], ["units", linear(F, A), y => F * y, F * F]] },
  SMD_paired: { input: paired, holds: [["before and after swapped, equal SDs", prePost, minus, 1, s => ({ ...s, sd_post: s.sd_pre })], ["units", linear(F, A), minus]], why: "divided by the SD before: with other SDs, swapping gives another measure" },
  SMCC:       { input: paired, holds: [["before and after swapped", prePost, minus], ["units", linear(F, A), minus]] },
  ROM:        { input: two, holds: [["groups swapped", groups, minus], ["units", linear(G, 0), same]], why: RATIO },
  CVR:        { input: two, holds: [["groups swapped", groups, minus], ["units", linear(G, 0), same]], why: RATIO },
  VR:         { input: two, holds: [["groups swapped", groups, minus], ["units", linear(F, A), same]] },
  OR:         { input: table, holds: both, why: COUNTS },
  RR:         { input: table, holds: cells.slice(0, 1), why: "the risk ratio of the non-events is not the inverse" },
  RD:         { input: table, holds: cells, why: COUNTS },
  AS:         { input: table, holds: cells, why: COUNTS },
  YUQ:        { input: table, holds: both, why: COUNTS },
  YUY:        { input: table, holds: both, why: COUNTS },
  PHI:        { input: table, holds: both, why: COUNTS },
  RTET:       { input: table, holds: both, why: COUNTS },
  COR:        { input: corr, holds: [["one variable turned round", opposite, minus]], why: "a correlation has no unit" },
  UCOR:       { input: corr, holds: [["one variable turned round", opposite, minus]] },
  ZCOR:       { input: corr, holds: [["one variable turned round", opposite, minus]] },
  PCOR:       { input: partial, holds: [["one variable turned round", opposite, minus]] },
  ZPCOR:      { input: partial, holds: [["one variable turned round", opposite, minus]] },
  RPB:        { input: corr, holds: [["groups swapped", opposite, minus]] },
  RBIS:       { input: g => ({ ...corr(g), p: g.between(0.1, 0.9) }), holds: [["groups swapped", s => ({ ...opposite(s), p: 1 - s.p }), minus], ["variable turned round", opposite, minus]] },
  R2:         { input: g => ({ r2: g.between(0.01, 0.95), n: g.whole(10, 300) }), back: s => s.r2, why: "no sign, no unit" },
  ZR2:        { input: g => ({ r2: g.between(0.01, 0.95), n: g.whole(10, 300) }), back: s => s.r2, why: "no sign, no unit" },
  PR:         { input: share, holds: [["events and non-events swapped", noEvents, y => 1 - y]] },
  PLN:        { input: share, back: s => s.x > 0 && s.x < s.n ? s.x / s.n : (s.x + 0.5) / (s.n + 1), why: "the log of the share without the event is another measure" },
  PLO:        { input: share, holds: [["events and non-events swapped", noEvents, minus]] },
  PAS:        { input: share, holds: [["events and non-events swapped", noEvents, y => PI / 2 - y]] },
  PFT:        { input: share, holds: [["events and non-events swapped", noEvents, y => PI / 2 - y]] },
  GENERIC:    { input: g => ({ yi: g.normal(), vi: g.log(0.001, 1) }), holds: [["units", s => ({ yi: F * s.yi, vi: F * F * s.vi }), y => F * y, F * F]] },
  HR:         { input: g => { const y = g.normal(), h = g.between(0.1, 1); return { hr: Math.exp(y), ci_lo: Math.exp(y - h), ci_hi: Math.exp(y + h) }; }, holds: [["groups swapped", s => ({ hr: 1 / s.hr, ci_lo: 1 / s.ci_hi, ci_hi: 1 / s.ci_lo }), minus]], why: "a hazard ratio does not depend on the unit of time" },
  IRR:        { input: rates, holds: [["groups swapped", armsTime, minus], ["unit of time", time, same]] },
  IRD:        { input: rates, holds: [["groups swapped", armsTime, minus], ["unit of time", time, y => y / G, 1 / G ** 2]] },
  IRSD:       { input: rates, holds: [["groups swapped", armsTime, minus], ["unit of time", time, y => y / sqrt(G), 1 / G]] },
  IR:         { input: g => ({ x: g.pick([0, g.whole(1, 60)]), t: g.between(20, 900) }), holds: [["unit of time", time, y => y - log(G)]] },
  SMD1:       { input: g => ({ m: g.between(5, 30), sd: g.between(2, 9), n: g.whole(5, 200), ref: g.between(5, 30) }), holds: [["units", linear(F, A), minus]] },
  MN:         { input: g => ({ m: g.between(5, 30), sd: g.between(2, 9), n: g.whole(5, 200) }), holds: [["units", linear(F, A), y => F * y + A, F * F]] },
  MNLN:       { input: g => ({ m: g.between(5, 30), sd: g.between(2, 9), n: g.whole(5, 200) }), holds: [["units", linear(G, 0), y => y + log(G)]], why: RATIO },
  GOR:        { input: g => ({ counts1: counts(g).join(" "), counts2: counts(g).join(" ") }), holds: [["groups swapped", s => ({ counts1: s.counts2, counts2: s.counts1 }), minus],
                ["categories turned round", s => ({ counts1: s.counts1.split(" ").reverse().join(" "), counts2: s.counts2.split(" ").reverse().join(" ") }), minus]] },
  ARAW:       { input: alpha, back: s => s.alpha, why: "no sign, no unit" },
  ABT:        { input: alpha, back: s => s.alpha, why: "no sign, no unit" },
  AHW:        { input: alpha, back: s => s.alpha, why: "no sign, no unit" },
};

// The types without any symmetry (R2, PLN, α, …): the back-transformed effect must be the number that was typed in
function checkEffects(g, report) {
  let checks = 0;
  for (const type of new Set([...Object.keys(effectProfiles), ...Object.keys(EFFECTS)])) {
    const e = EFFECTS[type];
    if (!e || !effectProfiles[type]) { report("effect types", type, "", "not in both lists: EFFECTS in relations.mjs and the profiles", Infinity); continue; }
    const input = e.input(g), tol = e.tol ?? 1e-11;            // rounding errors
    for (const [name, change, y, factor = 1, prepare = same] of e.holds ?? []) {
      const s = prepare(input);
      if (!s) continue;
      const a = compute(s, type), b = compute(change(s), type);
      if (!Number.isFinite(a.yi) && !Number.isFinite(b.yi)) continue;                      // no effect in both: PHI without events, …
      checks++;
      const d = Math.max(difference(y(a.yi), b.yi, 1), difference(a.vi * factor, b.vi, 0));
      if (!(d <= tol)) report("effect types", type, name, JSON.stringify([s, [y(a.yi), a.vi * factor], [b.yi, b.vi]]), d);
    }
    if (e.back) { checks++; const d = difference(e.back(input), effectProfiles[type].transform(compute(input, type).yi), 0); if (!(d <= tol)) report("effect types", type, "back-transformed", JSON.stringify(input), d); }
  }
  return checks;
}

// ================= SUITES =================
const at = (list, f) => list.map(f);
const METHODS = ["REML", "ML", "EBLUP", "DL", "PM", "EB", "PMM", "GENQM", "DLIT", "HE", "HS", "HSk", "SJ", "GENQ", "SQGENQ"], CIS = ["normal", "t", "KH", "PL"];
const LIKELIHOOD = ["REML", "ML", "EBLUP"];
const withVi = (s, yi, vi) => ({ ...s, yi, vi, se: sqrt(vi), w: 1 / vi });

// ----- Studies with an effect, a group, a cluster and moderators -----
function drawStudies(g) {
  const k = g.whole(8, 20), tau = g.pick([0, 0.1, 0.3, 0.6]), mu = g.between(-0.6, 0.6), nGroups = g.whole(2, 3), nClusters = g.whole(4, 7);
  const ends = g.pick([[0.005, 0.3], [0.02, 0.06], [0.0005, 0.5]]), names = g.shuffle(["b", "10", "2", "A"]);
  const studies = Array.from({ length: k }, (_, i) => {
    const vi = g.random() < 0.1 ? ends[0] : g.log(...ends), x = g.between(1950, 2020), z = g.normal(), group = names[i < nGroups ? i : g.whole(0, nGroups - 1)];
    return { label: `Study ${i}`, some: i < 9, first: group === names[0], group, cluster: `c${i < nClusters ? i : g.whole(0, nClusters - 1)}`, mods: { x, z, cat: group }, ...withVi({}, mu + 0.004 * (x - 1985) + tau * g.normal() + sqrt(vi) * g.normal(), vi) };
  });
  const num = (key, transform = "linear") => ({ key, type: "continuous", transform }), cat = { key: "cat", type: "categorical" }, by = (a, b) => ({ name: `${a}×${b}`, termA: a, termB: b });
  const o = {
    method: g.pick(METHODS), ciMethod: g.pick(CIS), sides: g.pick([1, 2]), direction: g.pick(["auto", "positive"]), side: g.pick(["L0", "R0", "Q0"]), slope: g.between(0.05, 0.4), prior: [g.between(-0.3, 0.3), g.log(0.3, 3), g.log(0.1, 1)],
    preset: g.pick(Object.keys(SELECTION_PRESETS)), rho: g.pick([0, 0.5, 0.8]), form: g.pick(["REML", "ML"]),
    ...g.pick([
      { mods: [num("x")] }, { mods: [num("x"), num("z")] }, { mods: [num("x", "poly2")] }, { mods: [num("z", "poly3")] }, { mods: [num("x", "rcs3"), cat] }, { mods: [num("z", "rcs4")] }, { mods: [cat] },
      { mods: [num("x"), cat] }, { mods: [num("x"), num("z")], by: [by("x", "z")] }, { mods: [num("z"), cat], by: [by("z", "cat")] },
    ]),
    scale: g.pick([[num("x")], [num("z")], [cat], [num("x"), num("z")]]), nGroups,
  };
  return { studies, o, t: SAME, unit: sqrt(sorted(at(studies, s => s.vi))[k >> 1]) };
}
const changeStudies = (d, t, f) => ({ d: { ...d, studies: d.studies.map(f), t: { ...SAME, ...t } }, t: { ...SAME, ...t } });
const changeMods = (d, f) => changeStudies(d, { mods: true }, s => ({ ...s, mods: { ...s.mods, ...f(s.mods) } }));
const reorder = (d, g) => { const order = g.shuffle(d.studies.map((_, i) => i)), t = { ...SAME, order }; return { d: { ...d, studies: order.map(i => d.studies[i]), t }, t }; };
const STUDY_RELATIONS = {
  order:    reorder,
  labels:   d => changeStudies(d, {}, (s, i) => ({ ...s, label: String(d.studies.length - i) })),
  sign:     d => changeStudies(d, { s: -1 }, s => withVi(s, -s.yi, s.vi)),
  scale:    (d, g) => { const c = g.pick([g.log(0.05, 1), g.log(1, 1e5)]);      // not smaller, because of MIN_VAR = 1e-8: the app uses no variance below it
    return changeStudies(d, { c }, s => withVi(s, c * s.yi, c * c * s.vi)); },
  "very small scale": d => { const c = d.studies.length % 2 ? 0.01 : 0.001; return { ...changeStudies(d, { c }, s => withVi(s, c * s.yi, c * c * s.vi)), special: true }; },      // only for analyses that name it
  shift:    (d, g) => { const b = g.between(-10, 10); return changeStudies(d, { b }, s => withVi(s, s.yi + b, s.vi)); },
  clusters: d => { const ids = [...new Set(d.studies.map(s => s.cluster))]; return changeStudies(d, {}, s => ({ ...s, cluster: `z${ids.length - ids.indexOf(s.cluster)}` })); },
  "moderator shifted":  d => changeMods(d, m => ({ x: m.x - 1000, z: m.z + 3 })),
  "moderator rescaled": d => changeMods(d, m => ({ x: m.x / -365, z: m.z * 40 })),
  "reference category": d => changeMods(d, m => ({ cat: { b: "Z", 10: "Y", 2: "X", A: "W" }[m.cat] })),
  // A study without information. The likelihood of τ² then stays the same; estimators that count the studies (k − 1, or without weights) do change
  "huge variance": (d, g) => ({ d: { ...d, studies: [...d.studies, { ...withVi({}, d.studies[0].yi + 1, 1e11), label: "Huge", group: d.studies[0].group, cluster: "alone", mods: { ...d.studies[0].mods, x: g.between(1950, 2020), z: g.normal() } }] }, t: { ...SAME, added: log(2 * PI * 1e11) / 2 }, huge: true }),
};
const MODERATOR = ["moderator shifted", "moderator rescaled", "reference category"];

const metaFields = { FE: "loc", seFE: "se", RE: "loc", seRE: "se", tau2: "var", Q: "inv", df: "inv", I2: "pct", tauCI: "varCI", I2CI: "pctCI", H2CI: "invCI", ci: "locCI", pi: "locCI", crit: "inv~", stat: "sgn0", pval: "inv0", dist: "inv" };
const flat = m => ({ ...m, ci: [m.ciLow, m.ciHigh], pi: [m.predLow, m.predHigh] });
const testFields = { intercept: "sgn", interceptSE: "inv", interceptT: "sgn", interceptP: "inv", slope: "loc", robustInterceptSE: "inv", robustInterceptZ: "sgn", robustInterceptP: "inv", robustSlopeSE: "se", robustSlopeZ: "sgn0", robustSlopeP: "inv0", robustInterceptDf: "inv", robustSlopeDf: "inv" };
const selFields = { mu: "loc", se_mu: "se", ci_mu: "locCI", tau2: "var", LRT: "inv", LRTp: "inv", logLikSel: "ll:k", logLikUnsel: "ll:k", RE_unsel: "loc", tau2_unsel: "var", shape: "inv", k: "inv", error: "inv" };
const { LRT: _lrt, LRTp: _lrtP, ...withoutLRT } = selFields;                           // given weights: nothing to test
const selection = (name, fit, extra = {}) => ({ name, tol: 1e-4, not: { shift: "p-values change" }, kinds: selFields, unfinished: r => notDone(r),
  // An SE of many times the SE of a study: the likelihood hardly changes with μ, and rounding errors in its second differences matter: 0.7% at 12 times
  // And as in metafor, a τ² below 1e-4 counts as known for the SEs, whatever the units (then se_tau2 is NaN)
  undetermined: (r, unit, original) => r.se_mu > 10 * unit || isNaN(r.se_tau2) !== isNaN(original.se_tau2) ? ["se_mu", "ci_mu"] : [],
  loose: { se_mu: 1e-3, ci_mu: 1e-3 },            // from second differences of the log-likelihood
  run: (d, alpha) => {
  const direction = d.o.direction === "auto" ? "auto" : d.t.s < 0 ? "negative" : "positive", r = fit(d, { sides: d.o.sides, direction, alpha });
  return { ...r, shape: [r.delta, r.a, r.b, ...(r.omega ?? [])] };
}, ...extra });
const regression = (d, alpha, method = d.o.method) => metaRegression(d.studies, d.o.mods, method, d.o.ciMethod === "PL" ? "normal" : d.o.ciMethod, { alpha, interactions: d.o.by ?? [] });
// Tests of a term that is also in an interaction change with the zero point of the other moderator, and with the reference category: they test another hypothesis
const freeTerms = (o, tests, numbersOf = m => [m.QM, m.QMp, m.lrt]) => tests.filter(m => !(o.by ?? []).some(b => b.termA === m.name || b.termB === m.name)).map(numbersOf);
const numbers = test => test && [test.F, test.df1, test.df2, test.p, test.reason];       // of a cluster-robust test

// The iterations for τ² stop at a step of 1e-10 × max(1, typical variance): tau2Step() in tau2.js. Each step is at most about 0.95 of the one before: up to 20
// times that is left. Compared with the variances that is most in the smallest units, because the typical variance is below 1 before the change of units
// I² and R² compare τ² with the typical variance, which is at least the smallest vi
const LEFT = 2e-9, iterated = ({ least }) => 1e-8 + LEFT / least;
const none = (tau2, unit) => tau2 < LEFT * Math.max(1, unit ** 2);                 // no more than what the iterations can leave of a τ² of 0
// Whether they finished must not depend on the units, unless it was close: the limit is 100 iterations. Compared with the variances, the step can be up to 2000
// times as small in the other units, and then it takes up to half as many iterations more
const close = original => original.convergence?.iters > 60 ? ["converged"] : [];
// A search over several parameters ends within about 1e-7 of the highest log-likelihood, so with the estimates within √(2·1e-7) = 4.5e-4 of their SE.
// In other cases the difference between the two log-likelihoods (`gap`) says how far the estimates can be apart; an SE can be more than the yardstick
const SEARCH = 5e-4, APART = ({ gap }) => SEARCH + 5 * sqrt(2 * gap);
const notDone = r => r.convergence?.converged === false;
// The location-scale model with one location moderator. With REML the log-likelihood is a restricted one, of k − p values, and it has ½·log|X′X|
const locationModerator = d => d.o.mods.find(m => m.type === "categorical" || m.transform === "linear");
const fitScale = (d, method, more) => { const mod = locationModerator(d); return lsModel(d.studies, mod ? [mod] : [], d.o.scale, { method, ...more }); };
function halfLogXX(d) {
  const mod = locationModerator(d), values = d.studies.map(s => mod && s.mods[mod.key]);
  if (!mod) return log(d.studies.length) / 2;
  if (mod.type === "categorical") return [...new Set(values)].reduce((a, v) => a + log(values.filter(x => x === v).length) / 2, 0);      // |X′X| is the product of the group sizes
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  return (log(values.length) + log(values.reduce((a, v) => a + (v - mean) ** 2, 0))) / 2;
}
// Without SEs of the scale coefficients, γ often runs off to infinity. The search then stops where the log-likelihood practically does not rise any more, which can be at another point for the
// changed data, and that moves β by about 1e-4 of its SE. (In `run-relations.mjs 60 17`, dataset 10, it moves LL by 1e-5 too, and that is not tolerated: two studies have almost the same value
// of the scale moderator, γ is about −30,000, and with ML the search stops 0.0005 below the highest log-likelihood. The app gives no SEs of γ.) For a limit of an interval close to 0, that is much compared with the limit itself: 0.0353 or 0.0358, with an SE of 3
const nearZero = r => r.convergence?.reason === "singular_hessian" && r.ci_beta[0].some(x => Math.abs(x) < 0.02 * r.se_beta[0]);
const nearlyEqual = studies => { const same = studies.filter(s => s.first), mean = same.reduce((a, s) => a + s.yi, 0) / same.length; return studies.map(s => s.first ? { ...s, yi: mean + 0.02 * (s.yi - mean) } : s); };
function locationScale(method) {
  const reml = method === "REML", name = reml ? "location-scale, REML" : "location-scale";
  return [
    { name, tol: APART, moderators: true, maximum: "LL", severalMaxima: () => 1e-4, ...(reml ? { added: "halfLogXX" } : {}),
      // No SE of the scale coefficients, or a τ² so far below the sampling variances that other values fit as well
      // With REML, studies that alone determine location coefficients can leave γ undetermined (`flat`), and then those coefficients (two studies in a category) or their SEs (one study) too
      undetermined: r => [...(r.convergence?.converged && Math.min(...r.tau2_i) > 1e-3 * Math.min(...r.vi) ? [] : ["gam0", "gam", "se_gamma", "QM_scale", "freeScale", "ciScale0", "ciScale", "tau2_i"]),
        ...(nearZero(r) ? ["ci0"] : []),
        ...(r.convergence?.flat ? ["b0", "b", "se_beta", "seZ", "ci0", "ci", "fitted", "QM_loc", "free"] : [])],
      keep: ["fitted", "QM_loc", "QM_scale", "LL", "LRchi2", "tau2_i", "free", "freeScale", "gain"], huge: ["b0", "b", "seZ", "gam0", "gam", "se_gamma"], // The SEs of the scale coefficients come from second differences of the log-likelihood in steps of 1e-4, with rounding errors of up to 1e-7. An SE can be 100 or more:
      // then the second derivative is only 1e-4
      loose: { LL: 1e-7, LRchi2: 2e-4, se_gamma: x => 5e-3 + APART(x), ciScale0: x => 5e-3 + APART(x), ciScale: x => 5e-3 + APART(x) },
      kinds: { b0: "loc", b: "dif", se_beta: "se", seZ: "se", gam0: "gam", gam: "inv", se_gamma: "inv", tau2_i: "@var", QM_loc: "inv", QM_scale: "inv", LL: reml ? "ll:kp" : "ll:k", LRchi2: "inv", fitted: "@loc", ci0: "locCI", ci: "difCI", ciScale0: "gamCI", ciScale: "invCI", free: "inv", freeScale: "inv", gain: "inv" },
      run: (d, alpha) => { const r = fitScale(d, method, { ciMethod: d.o.ciMethod, alpha }); return { ...r, kp: r.k - r.p, halfLogXX: halfLogXX(d), gain: r.better?.gain ?? 0, seZ: at(r.se_beta, x => x / sqrt(r.s2)), b0: r.beta[0], b: r.beta.slice(1), gam0: r.gamma[0], gam: r.gamma.slice(1), ci0: r.ci_beta[0], ci: r.ci_beta.slice(1), ciScale0: r.ci_gamma[0], ciScale: r.ci_gamma.slice(1), free: r.locModTests?.map(m => m.QM), freeScale: r.scaleModTests?.map(m => m.QM) }; } },
    // Data in which some scale coefficients are infinite: the effects of the first category are made nearly equal, so its τ² is 0. Which coefficients have an SE (`has`) must not change, except
    // with another reference category: if that is the one with τ² = 0, no coefficient of its moderator is finite. The number beside it must keep its test
    { name: `${name}, infinite coefficients`, tol: x => 5e-3 + APART(x), moderators: true, maximum: "LL", severalMaxima: () => 1e-4, ...(reml ? { added: "halfLogXX" } : {}), loose: { LL: 1e-7 }, keep: ["LL", "hasSlope", "slope"],
      kinds: { has: "inv", hasSlope: "inv", names: "inv", se: "inv", slope: "inv", LL: reml ? "ll:kp" : "ll:k" },
      run: d => { const r = lsModel(nearlyEqual(d.studies), [], [{ key: "cat", type: "categorical" }, { key: "z", type: "continuous" }], { method }), has = r.se_gamma.map(Number.isFinite);
        return { ...r, kp: r.k - r.p, halfLogXX: halfLogXX({ studies: d.studies, o: { mods: [] } }), has, hasSlope: has.at(-1), names: r.convergence.withoutSE ?? null, se: r.se_gamma, slope: r.scaleModTests[1].QM }; } },
    // A better solution must exist in both units or in none. `level`: the log-likelihood made independent of the units
    { name: `${name}, better solution`, tol: 2e-3, only: ["very small scale"], kinds: { gain: "inv", level: "inv" },
      run: d => { const r = fitScale(d, method), part = reml ? (r.k - r.p) / r.k : 1; return { gain: r.better?.gain ?? 0, level: r.vi.reduce((a, v) => a + part * Math.log(v) / 2, r.LL) }; } },
  ];
}
// Fisher scoring for τ² stops after 100 iterations, as in metafor, and then says so: 1 in 3000 datasets with ML. An extra study then gives another τ²
const slow = (r, huge) => huge && notDone(r);
const STUDIES = [
  { name: "meta", tol: iterated, kinds: { ...metaFields, converged: "inv" }, undetermined: (r, unit, original) => close(original), run: (d, alpha) => { const m = meta(d.studies, d.o.method, d.o.ciMethod, alpha); return { ...flat(m), converged: m.convergence.converged }; } },
  { name: "all estimators", tol: iterated, kinds: { estimate: "loc", tau2: "var", i2: "pct", ci: "locCI" }, run: (d, alpha) => { const r = estimatorComparison(d.studies, d.o.ciMethod, alpha); return { estimate: at(r, m => m.estimate), tau2: at(r, m => m.tau2), i2: at(r, m => m.i2), ci: at(r, m => [m.lb, m.ub]) }; } },
  { name: "likelihood", tol: iterated, unfinished: slow, only: ["huge variance"], huge: ["RE", "seRE", "tau2", "FE", "seFE", "Q", "ci"], kinds: { RE: "loc", seRE: "se", tau2: "var", FE: "loc", seFE: "se", Q: "inv", ci: "locCI" }, run: (d, alpha) => flat(meta(d.studies, d.o.form, d.o.ciMethod === "PL" ? "PL" : "normal", alpha)) },
  { name: "profile of τ²", tol: iterated, unfinished: slow, kinds: { tau2hat: "var", ciLow: "var~", ciHigh: "var~", ci: "varCI", grid: "var~", ll: "inv~" }, huge: ["tau2hat", "ci"], run: (d, alpha) => { const r = profileLikTau2(d.studies, { method: d.o.form, alpha }); return { ...r, ci: [r.ciLow, r.ciHigh], convergence: meta(d.studies, d.o.form).convergence }; } },
  { name: "Bayesian", tol: 1e-7, kinds: { muMean: "loc", muSD: "se", muCI: "locCI", tauMean: "se", tauSD: "se", tauCI: "seCI", BF10: "inv0", muGrid: "#loc", tauGrid: "se0~", tauWeights: "inv0~" }, huge: ["muMean", "muSD", "muCI", "tauMean", "tauSD", "tauCI", "BF10"],
    // tauGrid, for the plot, ends at a point of the integration, and those depend on how far the effects are from 0
    // The priors are given in the units of the effect, so they change with them
    run: (d, alpha) => bayesMeta(d.studies, { mu0: RULES.loc(d.o.prior[0], d.t), sigma_mu: d.t.c * d.o.prior[1], sigma_tau: d.t.c * d.o.prior[2], alpha }) },
  { name: "Bayesian, other priors", tol: 1e-7, not: { scale: "fixed priors" }, kinds: { mean: "loc", ci: "locCI", BF: "inv0" }, run: (d, alpha) => { const r = priorSensitivity(d.studies, { mu0: RULES.loc(d.o.prior[0], d.t), alpha }); return { mean: at(r, x => x.muMean), ci: at(r, x => x.muCI), BF: at(r, x => x.BF10) }; } },
  { name: "trim-and-fill", tol: iterated, kinds: { filled: "#loc", RE: "loc", tau2: "var" }, run: d => { const { filled } = trimFill(d.studies, d.o.method, d.o.side), m = meta([...d.studies, ...filled], d.o.method); return { filled: at(filled, s => s.yi), RE: m.RE, tau2: m.tau2 }; } },
  { name: "Egger", tol: 1e-9, kinds: testFields, run: d => eggerTest(d.studies) },
  { name: "Egger, CR1", tol: 1e-9, kinds: testFields, run: d => eggerTest(d.studies, "CR1") },
  { name: "Begg", tol: 1e-9, kinds: { tau: "sgn", S: "sgn", z: "sgn", p: "inv" }, run: d => beggTest(d.studies) },
  { name: "PET-PEESE", tol: 1e-9, kinds: { a: "loc", aSE: "se", aT: "sgn0", aP: "inv0", b: "sgn", bSE: "inv", bP: "inv", c: "loc", cSE: "se", e: "per", eP: "inv", petP1: "inv0", usePeese: "inv0", robust: "inv" }, run: d => {
    const { fat, peese, petP1, usePeese } = petPeeseTest(d.studies);
    return { a: fat.intercept, aSE: fat.interceptSE, aT: fat.interceptT, aP: fat.interceptP, b: fat.slope, bSE: fat.slopeSE, bP: fat.slopeP, c: peese.intercept, cSE: peese.interceptSE, e: peese.slope, eP: peese.slopeP, petP1, usePeese, robust: fat.robustSlopeP };
  } },
  { name: "excess significance", tol: iterated, not: { shift: "significance changes" }, kinds: { O: "inv", E: "inv", chi2: "inv", p: "inv", powers: "@inv", sig: "@inv" }, run: d => tesTest(d.studies, meta(d.studies, d.o.method)) },
  { name: "WAAP", tol: 1e-7, not: { shift: "power changes" }, kinds: { estimate: "loc", se: "se", ci: "locCI", t: "sgn", p: "inv", kAdequate: "inv", wlsEstimate: "loc" }, run: (d, alpha) => waapWls(d.studies, alpha) },
  { name: "fail-safe N", tol: 1e-9, not: { shift: "significance changes" }, kinds: { rosenthal: "inv~", orwin: "inv", sumZ: "sgn" }, run: (d, alpha) => failSafeN(d.studies, alpha, d.t.c * d.o.slope) },
  { name: "Henmi-Copas", tol: 1e-7, kinds: { beta: "loc", se: "se", ci: "locCI", tau2: "var", error: "inv" }, run: (d, alpha) => henmiCopas(d.studies, alpha) },
  { name: "p-curve", tol: 1e-9, not: { shift: "p-values change" }, kinds: { k: "inv", kHalf: "inv", rightSkewZ: "inv", rightSkewP: "inv", rightSkewHalfZ: "inv", rightSkewBinomP: "inv", flatnessZ: "inv", flatnessHalfZ: "inv", flatnessBinomP: "inv", verdict: "inv" }, run: d => pCurve(d.studies) },
  { name: "p-uniform", tol: 1e-7, not: { shift: "p-values change" }, kinds: { k: "inv", kOpposite: "inv", estimate: "loc", ci: "locCI", fe: "loc", fixed: "locCI", Z_sig: "inv", p_sig: "inv", p_bias: "inv" }, run: (d, alpha) => { const r = pUniform(d.studies, alpha); return { ...r, ci: [r.ciLow, r.ciHigh], fixed: [r.feLow, r.feHigh] }; } },
  // Not with a huge variance. That study has no information on μ and τ², but it has a p-value, of about 0.5 (two-sided: 1), so it counts for the
  // weights that are estimated. With given weights it would not, but there the search starts from the mean variance: 10,000 times the others leads it to another maximum
  selection("selection, steps", (d, { sides, direction, alpha }) => veveaHedges(d.studies, sides === 1 ? [0.025, 0.5, 1] : [0.05, 0.5, 1], sides, null, direction, alpha), { kinds: { ...selFields, nPerInterval: "inv" } }),
  selection("selection, given weights", (d, { direction, alpha }) => { const p = SELECTION_PRESETS[d.o.preset]; return veveaHedges(d.studies, p.cuts, p.sides, p.omega, direction, alpha); }, { kinds: { ...withoutLRT, nPerInterval: "inv" } }),
  selection("selection, half-normal", (d, o) => halfNormalSelModel(d.studies, o)), selection("selection, negative exponential", (d, o) => negexpSelModel(d.studies, o)),
  selection("selection, power", (d, o) => powerSelModel(d.studies, o)), selection("selection, beta", (d, o) => betaSelModel(d.studies, o)),
  { name: "influence", tol: iterated, kinds: { label: "@inv", RE_loo: "@loc", tau2_loo: "@var", stdResidual: "@sgn", DFBETA: "@sgn", DFFITS: "@sgn", covRatio: "@inv", deltaTau2: "@var", hat: "@inv", cookD: "@inv" }, not: { labels: "it gives the labels" },
    run: (d, alpha) => { const r = influenceDiagnostics(d.studies, d.o.method, d.o.ciMethod, alpha); return Object.fromEntries(Object.keys(r[0]).map(f => [f, at(r, x => x[f])])); } },
  { name: "leave-one-out", tol: iterated, kinds: { estimate: "@loc", tau2: "@var", i2: "@pct", pval: "@inv0", ci: "@locCI" }, run: (d, alpha) => { const { rows } = leaveOneOut(d.studies, d.o.method, d.o.ciMethod, null, { alpha }); return { ...Object.fromEntries(["estimate", "tau2", "i2", "pval"].map(f => [f, at(rows, r => r[f])])), ci: at(rows, r => [r.lb, r.ub]) }; } },
  { name: "cumulative", tol: iterated, not: { order: ["it follows the order of the studies, but ends with all of them", ["RE", "seRE", "tau2", "I2", "ci"]] }, kinds: { last: "loc", RE: "loc", seRE: "se", tau2: "var", I2: "pct", ci: "locCI" }, run: (d, alpha) => { const r = cumulativeMeta(d.studies, d.o.method, d.o.ciMethod, alpha); return { last: r.at(-1).RE, ...Object.fromEntries(["RE", "seRE", "tau2", "I2"].map(f => [f, at(r, x => x[f])])), ci: at(r, x => [x.ciLow, x.ciHigh]) }; } },
  { name: "Baujat", tol: 1e-8, kinds: { x: "@inv", influence: "@inv", muFE: "loc", Q: "inv" }, run: d => { const b = baujat(d.studies); return { x: at(b.points, p => p.x), influence: at(b.points, p => p.influence), muFE: b.muFE, Q: b.Q }; } },
  { name: "BLUPs", tol: iterated, kinds: { blup: "@loc", se: "@se", ranef: "@dif", ci: "@locCI" }, undetermined: (r, unit) => none(r.tau2, unit) ? ["blup", "se", "ranef", "ci"] : [],       // there are none if τ² is 0
    run: (d, alpha) => { const m = meta(d.studies, d.o.method, d.o.ciMethod, alpha), r = blupMeta(d.studies, m, alpha)?.studies ?? []; return r.length ? { tau2: m.tau2, blup: at(r, x => x.blup), se: at(r, x => x.se_blup), ranef: at(r, x => x.ranef), ci: at(r, x => [x.ci_lb, x.ci_ub]) } : { tau2: 0 }; } },
  { name: "subgroups", tol: iterated, kinds: { y: "loc", se: "se", tau2: "var", I2: "pct", ci: "locCI", Qbetween: "inv", p: "inv", Qtotal: "inv" }, run: (d, alpha) => { const r = subgroupAnalysis(d.studies, d.o.method, d.o.ciMethod, alpha), all = r.groupNames.slice().sort().map(n => r.groups[n]); return { ...r, ...Object.fromEntries(["y", "se", "tau2", "I2"].map(f => [f, at(all, x => x[f])])), ci: at(all, x => [x.ci.lb, x.ci.ub]) }; } },
  { name: "weights", tol: iterated, kinds: { w: "@inv" }, run: d => ({ w: studyWeights(d.studies, meta(d.studies, d.o.method)) }) },
  { name: "cluster-robust", tol: iterated, kinds: { RE: "loc", robustSE: "se", ci: "locCI", robustPval: "inv0", robustDf: "inv" }, run: (d, alpha) => { const r = robustMeta(d.studies, d.o.method, "normal", alpha); return { ...r, ci: [r.robustCiLow, r.robustCiHigh] }; } },
  { name: "cluster-robust, CR1", tol: iterated, kinds: { robustSE: "se", ci: "locCI", robustPval: "inv0", robustDf: "inv" }, run: (d, alpha) => { const r = robustMeta(d.studies, d.o.method, "normal", alpha, "CR1"); return { ...r, ci: [r.robustCiLow, r.robustCiHigh] }; } },
  // The SE and df of the regression line at each study do not depend on the zero point and unit of a moderator, or on the reference category. With as many coefficients as clusters there
  // is an error instead. Nor does the joint test of all slopes, or that of a term that is not in an interaction
  ...["CR1", "CR2"].map(correction => ({ name: `meta-regression, ${correction}`, tol: iterated, moderators: true, keep: ["lineSE", "lineDf", "error", "joint", "free"], kinds: { se: "se", df: "inv", p: "inv", ci: "difCI", lineSE: "@se", lineDf: "@inv", error: "inv", joint: "inv", free: "inv", terms: "inv" }, run: (d, alpha) => {
    const r = metaRegression(d.studies, d.o.mods, d.o.method, "normal", { alpha, interactions: d.o.by ?? [], correction }), fit = r.robustFit, line = at(r.Xf ?? d.studies, x => fit ? robustOf(fit, fit.back[0].map((_, i) => x.reduce((s, l, j) => s + l * fit.back[j][i], 0))) : { se: NaN, df: NaN });
    return { error: r.robustError, se: r.robustSE, df: r.robustDf, p: r.robustP?.slice(1), ci: r.robustCi?.slice(1), lineSE: at(line, x => x.se), lineDf: at(line, x => x.df),
      joint: numbers(r.robustQM), free: freeTerms(d.o, r.modTests, m => numbers(m.robust)), terms: r.modTests.map(m => numbers(m.robust)) };
  } })),
  { name: "RVE, CR1", tol: 1e-8, kinds: { se: "se", ci: "locCI", p: "inv0", df: "inv" }, run: (d, alpha) => rvePooled(d.studies, { rho: d.o.rho, alpha, omega2: d.o.form === "ML" ? "MoM" : 0, correction: "CR1" }) },
  { name: "RVE", tol: 1e-8, kinds: { est: "loc", se: "se", ci: "locCI", p: "inv0", df: "inv", omega2: "var", tau2: "var" }, run: (d, alpha) => rvePooled(d.studies, { rho: d.o.rho, alpha, omega2: d.o.form === "ML" ? "MoM" : 0 }) },
  { name: "RVE with moderators", tol: 1e-6, relations: MODERATOR.slice(0, 2), kinds: { fitted: "@loc" }, run: d => { const r = rvePooled(d.studies, { rho: d.o.rho, moderators: ["x", "z"], omega2: d.o.form === "ML" ? "MoM" : 0 }); return { fitted: at(d.studies, s => r.coefs[0].est + r.coefs[1].est * s.mods.x + r.coefs[2].est * s.mods.z) }; }, keep: ["fitted"] },
  { name: "three levels", tol: SEARCH, kinds: { mu: "loc", se: "se", ci: "locCI", tau2_within: "var", tau2_between: "var", logLik: "ll:kLL", Q: "inv", I2_within: "pct", I2_between: "pct" }, huge: ["mu", "se", "tau2_within", "tau2_between"], loose: { logLik: 1e-6 }, run: (d, alpha) => { const r = meta3level(d.studies, { method: d.o.form, alpha }); return { ...r, kLL: d.o.form === "REML" ? r.k - 1 : r.k }; } },
  { name: "meta-regression", tol: iterated, moderators: true,
    undetermined: (r, unit, original) => [...(none(r.pooledTau2, unit) ? ["R2"] : []), ...close(original)],        // R²: 0/0
    keep: ["converged", "fitted", "QM", "QMp", "QE", "tau2", "I2", "R2", "LL_ML", "stdResiduals", "free", "error"],
    kinds: { b0: "loc", b: "dif", se: "se", robustSE: "se", ci0: "locCI", ci: "difCI", pval: "inv", QM: "inv", QMp: "inv", QE: "inv", tau2: "var", I2: "pct", R2: "inv", LL_ML: "ll:k", LL_REML: "ll:kp", vif: "inv", fitted: "@loc", residuals: "@dif", stdResiduals: "@sgn", tests: "inv", free: "inv", robust: "inv", robustCi0: "locCI", robustCi: "difCI", contrast: "dif", contrastCI: "difCI", error: "inv", converged: "inv" },
    run: (d, alpha) => {
      const r = regression(d, alpha), L = r.colNames.map((_, j) => j ? 1 + j / 2 : 0), c = r.rankDeficient ? {} : testContrast(r, L);
      return { ...r, converged: r.convergence?.converged, pooledTau2: meta(d.studies, d.o.method).tau2, kp: r.k - r.p, b0: r.beta[0], b: r.beta.slice(1), pval: r.pval.slice(1), ci0: r.ci[0], ci: r.ci.slice(1), tests: r.modTests.map(m => [m.QM, m.QMp, m.lrt, m.lrtP]), free: freeTerms(d.o, r.modTests), robust: r.robustP?.slice(1), robustCi0: r.robustCi?.[0], robustCi: r.robustCi?.slice(1), contrast: c.est, contrastCI: c.ci };
    } },
  { name: "regression, likelihood", tol: iterated, unfinished: slow, only: ["huge variance"], huge: ["tau2", "fitted", "QM"], kinds: { tau2: "var", fitted: "inv", QM: "inv" },
    undetermined: (r, unit, original) => original.error ? ["tau2", "fitted", "QM"] : [],        // too few studies without the extra one
    // The knots of a spline are percentiles, so every study counts for them
    run: (d, alpha) => { const r = d.o.mods.some(m => m.transform?.startsWith("rcs")) ? { error: "a spline" } : regression({ ...d, o: { ...d.o, ciMethod: "normal" } }, alpha, d.o.form); return { ...r, fitted: r.fitted?.filter((_, i) => r.studiesUsed[i].label !== "Huge") }; } },
  ...locationScale("ML"), ...locationScale("REML"),
  { name: "GOSH", tol: ({ far }) => 1e-5 + 2e-7 * far,       // single precision (Float32Array): 7 digits
     kinds: { mu: "#loc", Q: "#inv", I2: "#pct" }, run: d => { const s = d.studies.filter(x => x.some); return goshCompute(at(s, x => x.yi), at(s, x => x.vi)); } },
];

// ----- Permutation test -----
// The same random orders are used each time, so the whole distribution must be the same. With the studies in another order they are other ones; but with 4
// studies, 500 random orders contain all 24 (chance to miss one: 1e-8), and then the values that occur must be the same
const PERMUTATION = [
  { name: "permutation test", moderators: true, keep: ["QM", "terms"], tol: iterated, not: { order: "other random orders" }, kinds: { QM: "inv", terms: "inv" }, run: d => {
    const r = regression({ ...d, o: { ...d.o, by: undefined } }, 0.05), { X, modRows } = permutationDesign(r), p = permTestSync({ yi: r.yi, vi: r.vi, Xf: X, QM_obs: r.QM, nPerm: 30, method: r.method, test: r.test, modRows, modTests: r.modTests });
    return { QM: p.QM_dist, terms: p.modQM_dist };
  } },
  { name: "permutation test, all orders", moderators: true, keep: ["values", "p"], tol: x => 1e-5 + 10 * iterated(x),       // values that are closer than 1e-5 count as the same
     kinds: { values: "inv", p: "inv" }, run: d => {
    const r = metaRegression(d.studies.filter(s => s.four), d.o.mods.slice(0, 1), d.o.method, "normal"), { X } = permutationDesign(r), p = permTestSync({ yi: r.yi, vi: r.vi, Xf: X, QM_obs: r.QM, nPerm: 500, method: r.method });
    const values = sorted(p.QM_dist).filter((x, i, all) => i === 0 || x - all[i - 1] > 1e-5 * (1 + x));
    return { values, p: values.filter(x => x > r.QM * (1 - 1e-5) - 1e-5).length / values.length };
  } },
];
const drawPermutation = g => { const d = drawStudies(g); d.studies.forEach((s, i) => { s.four = i < 4; }); const x = { key: "x", type: "continuous", transform: "linear" }, z = { ...x, key: "z" }, cat = { key: "cat", type: "categorical" }; d.o.mods = g.pick([[d.o.scale[0]], [z], [x, z], [z, cat]]); return d; };

// ----- Multivariate: outcomes within studies -----
function drawMultivariate(g) {
  const names = g.shuffle(["pain", "2", "Sleep"]).slice(0, g.pick([2, 2, 3])), S = g.whole(7, 14), tau = g.pick([0.1, 0.3, 0.6]), scale = names.map(() => g.pick([1, 1, 3])), studies = [];
  for (let i = 0; i < S; i++) {
    const u = g.normal(), x = g.between(0, 10), vi = g.log(0.01, 0.1);
    names.forEach((name, j) => { if (i < 4 || g.random() < 0.8) studies.push({ study_id: `s${i}`, outcome_id: name, mods: { x }, ...withVi({}, scale[j] * (0.3 * j + tau * (0.7 * u + 0.7 * g.normal()) + sqrt(vi) * g.normal()), scale[j] ** 2 * vi * g.between(0.8, 1.2)) }); });
  }
  const order = [...new Set(studies.map(s => s.outcome_id))];
  return { studies, names: order, first: "s0", o: { struct: g.pick(["CS", "Diag", "UN"]), method: g.pick(["REML", "ML"]), ciMethod: g.pick(["normal", "t"]), rho: g.pick([0, 0.3, 0.6]), slopes: g.pick(["separate", "common"]), moderator: g.random() < 0.6 }, t: SAME, unit: sqrt(sorted(at(studies, s => s.vi))[studies.length >> 1]) };
}
const { order: orderRows, sign, scale, shift } = STUDY_RELATIONS;
// log|X′X|, a constant in the REML likelihood. Per outcome: the number of effects, and the sum of squares of the moderator around its mean
const logXX = (studies, { names, o }) => {
  const per = names.map(name => { const x = studies.filter(s => s.outcome_id === name).map(s => s.mods.x), mean = x.reduce((a, b) => a + b, 0) / x.length; return [x.length, x.reduce((a, b) => a + (b - mean) ** 2, 0)]; });
  const sum = f => per.reduce((a, p) => a + f(p), 0);
  return sum(([n]) => log(n)) + (!o.moderator ? 0 : o.slopes === "separate" ? sum(([, ss]) => log(ss)) : log(sum(([, ss]) => ss)));
};
const MULTIVARIATE_RELATIONS = {
  order: orderRows, sign, scale, shift, "moderator shifted": STUDY_RELATIONS["moderator shifted"], "moderator rescaled": STUDY_RELATIONS["moderator rescaled"],
  labels: d => { const c = changeStudies(d, {}, s => ({ ...s, study_id: `z${30 - s.study_id.slice(1)}`, outcome_id: `o${9 - d.names.indexOf(s.outcome_id)}` })); c.d.first = "z30"; c.d.names = d.names.map((_, i) => `o${9 - i}`); return c; },
  // Not with one τ² for all outcomes (CS), or one slope for all
  "units of one outcome": (d, g) => { if (d.o.struct === "CS" || (d.o.moderator && d.o.slopes === "common")) return null; const c = g.log(0.2, 5), units = d.names.map((_, i) => i ? 1 : c); return changeStudies(d, { units }, s => { const f = units[d.names.indexOf(s.outcome_id)]; return withVi(s, f * s.yi, f * f * s.vi); }); },
  // The log-likelihood changes by that of the added study, P variances of 1e11 with correlations ρ, and with REML by the constant ½·log|X′X|
  "huge variance": d => {
    const P = d.names.length, { rho, method } = d.o, studies = [...d.studies, ...d.names.map(name => ({ study_id: "huge", outcome_id: name, mods: { x: 5 }, ...withVi({}, 3, 1e11) }))];
    const added = (P * log(2 * PI * 1e11) + (P - 1) * log(1 - rho) + log(1 + (P - 1) * rho)) / 2, constant = method === "ML" ? 0 : (logXX(studies, d) - logXX(d.studies, d)) / 2;
    return { d: { ...d, studies }, t: { ...SAME, added: added - constant }, huge: true };
  },
};
const MULTIVARIATE = [{ name: "multivariate", tol: APART, maximum: "logLik",
  // The search starts, among others, from the mean variance. A huge one makes those starts useless, and then 1 in 100 ends at a lower log-likelihood
  severalMaxima: huge => huge && 1e-5, loose: { logLik: 1e-6 }, moderators: true, keep: ["fitted", "tau2", "logLik", "QM", "se"],
  // The correlation of the true effects when one of them has a τ² of about 0
  undetermined: r => Math.min(...r.tau2) < 1e-3 * r.least ? ["cor"] : [],
  kinds: { b: "loc", se: "se", ci: "locCI", slopes: "dif", ciSlopes: "difCI", fitted: "loc", tau2: "var", cor: "inv", QM: "inv", QE: "inv", I2: "pct", logLik: "ll:nLL" }, huge: ["b", "se", "slopes", "tau2", "cor", "logLik"],
  run: (d, alpha) => {
    const { o } = d, r = mvMeta(d.studies, vcalc(d.studies, { rho: o.rho }), { ...o, alpha, moderators: o.moderator ? [{ key: "x", type: "continuous" }] : [] }), P = d.names.length, idx = d.names.map(n => r.outcomeIds.indexOf(n));
    const own = f => idx.map(i => f[i]), many = o.moderator && o.slopes === "separate", rest = f => o.moderator ? (many ? idx.map(i => f[P + i]) : f.slice(P)) : [], x = d.studies.find(s => s.study_id === d.first).mods.x, slopes = rest(r.beta), b = own(r.beta);
    return { b, se: o.moderator ? [] : own(r.se), ci: own(r.ci), slopes, ciSlopes: rest(r.ci), fitted: o.moderator ? b.map((v, i) => v + x * slopes[many ? i : 0]) : b, tau2: own(r.tau2), least: Math.min(...d.studies.map(s => s.vi)), cor: idx.flatMap(i => idx.map(j => r.corPsi[i][j])), QM: o.moderator ? r.QM : null, QE: r.QE, I2: own(r.I2), logLik: r.logLik, nLL: d.names.map(n => d.studies.filter(s => s.outcome_id === n).length - (o.method === "ML" ? 0 : o.moderator && !many ? 1 + 1 / P : many ? 2 : 1)) };
  } }];

// ----- 2×2 tables -----
const drawTables = g => ({ studies: Array.from({ length: g.whole(6, 14) }, (_, i) => ({ label: `Study ${i}`, ...table(g) })), o: {}, t: SAME, unit: 0.3 });
const NO_EVENTS = d => ({ d: { ...d, studies: [...d.studies, { label: "None", a: 0, b: 60, c: 0, d: 45 }] }, t: SAME, huge: true });
const TABLE_RELATIONS = {
  order: orderRows, labels: STUDY_RELATIONS.labels, "no events at all": NO_EVENTS,
  "groups swapped": d => changeStudies(d, { s: -1 }, s => ({ ...s, ...arms(s) })), "events and non-events swapped": d => changeStudies(d, { s: -1 }, s => ({ ...s, ...events(s) })),
};
const withEffects = (d, type) => at(d.studies, s => compute(s, type)), pooled = { FE: "loc", seFE: "se", ci: "locCI", Q: "inv", I2: "pct", I2CI: "pctCI", H2CI: "invCI", tauCI: "varCI", stat: "sgn", pval: "inv", w: "@inv" };
const mh = (type, extra) => ({ name: `Mantel-Haenszel ${type}`, tol: 1e-9, kinds: pooled, run: (d, alpha) => { const s = withEffects(d, type), m = metaMH(s, type, alpha); return { ...flat(m), w: studyWeights(s, m) }; }, ...extra });
const tableTest = (name, f, extra = {}) => ({ name, tol: 1e-9, kinds: { intercept: "sgn", interceptSE: "inv", interceptT: "sgn", interceptP: "inv", slope: "sgn", slopeSE: "inv", slopeP: "inv", ...extra }, run: d => f(withEffects(d, "OR")) });
const CONTROL = ["the weights b·c/N and c·n1/N are those of an estimate with the second group as the reference", ["w"]];
const TABLES = [
  // Without events, only the risk difference has information: it is 0
  mh("OR", { huge: ["FE", "seFE"], not: { "groups swapped": CONTROL, "events and non-events swapped": CONTROL } }), mh("RR", { huge: ["FE", "seFE"], not: { "groups swapped": CONTROL, "events and non-events swapped": "another measure" } }), mh("RD"),
  { ...mh("OR"), name: "Peto", huge: ["FE", "seFE", "stat"], run: (d, alpha) => { const s = withEffects(d, "OR"), m = metaPeto(s, alpha); return { ...flat(m), w: studyWeights(s, m) }; } },
  tableTest("Harbord", harbordTest), tableTest("Peters", petersTest), tableTest("Deeks", deeksTest), tableTest("Rücker", rueckerTest), tableTest("Rücker with τ²", rueckerTau2Test, { tau2: "inv" }),
];

// ----- GLMM -----
function drawGLMM(g) {
  const type = g.pick(["OR", "IRR", "PLO", "IR"]), k = g.whole(5, 10), base = g.pick([0.03, 0.1, 0.3]), tau = g.pick([0, 0.3, 0.7]), names = ["b", "10", "A"];
  const studies = Array.from({ length: k }, (_, i) => {
    const z = g.normal(), theta = 0.3 * z + tau * g.normal(), group = names[i % (k > 7 ? 3 : 2)], mods = { x: g.between(1950, 2020), z, cat: group }, n1 = g.whole(20, 150), n2 = g.whole(20, 150), odds = base / (1 - base) * Math.exp(theta), p1 = odds / (1 + odds);
    const s = type === "OR" ? (() => { const a = g.count(n1, p1), c = g.count(n2, base); return { a, b: n1 - a, c, d: n2 - c }; })() : type === "IRR" ? { x1: g.count(n1 * 5, p1 / 5), t1: n1, x2: g.count(n2 * 5, base / 5), t2: n2 }
      : type === "PLO" ? { x: g.count(n1, p1), n: n1 } : { x: g.count(n1 * 5, p1 / 5), t: n1 };
    return { label: `Study ${i}`, group, mods, ...s };
  });
  const num = key => ({ key, type: "continuous", transform: "linear" }), cat = { key: "cat", type: "categorical" };
  return { studies, o: { type, ciMethod: g.pick(["normal", "t", "PL"]), ...g.pick([{ mods: [num("x")] }, { mods: [num("z")] }, { mods: [cat] }, { mods: [{ ...num("z"), transform: "poly2" }] }]) }, t: SAME, unit: 0.3 };
}
const GLMM_RELATIONS = {
  order: orderRows, labels: STUDY_RELATIONS.labels, ...Object.fromEntries(MODERATOR.map(r => [r, STUDY_RELATIONS[r]])),
  "groups, or events, swapped": d => { const f = { OR: arms, IRR: armsTime, PLO: noEvents }[d.o.type]; return f && changeStudies(d, { s: -1 }, s => ({ ...s, ...f(s) })); },
  "unit of time": d => d.o.type === "IRR" ? changeStudies(d, {}, time) : d.o.type === "IR" ? changeStudies(d, { b: -log(G) }, time) : null,
  "no events at all": d => d.o.type === "OR" ? NO_EVENTS(d) : d.o.type === "IRR" ? { d: { ...d, studies: [...d.studies, { label: "None", x1: 0, t1: 30, x2: 0, t2: 40, mods: d.studies[0].mods }] }, t: SAME, huge: true } : null,
};
const glmmEffects = d => withEffects(d, d.o.type), rowsOf = r => ({ RE: at(r, x => x.RE ?? x.estimate ?? x.y), tau2: at(r, x => x.tau2), ci: at(r, x => x.ci ? [x.ci.lb, x.ci.ub] : [x.ciLow ?? x.lb, x.ciHigh ?? x.ub]) });
const GLMMS = [
  { name: "GLMM", tol: 1e-6, kinds: metaFields, huge: ["RE", "seRE", "tau2", "FE", "Q", "df", "ci", "tauCI", "stat"], run: (d, alpha) => flat(glmm(glmmEffects(d), d.o.type, d.o.ciMethod, alpha)) },
  { name: "GLMM, leave-one-out", tol: 1e-6, kinds: { RE: "@loc", tau2: "@var", ci: "@locCI" }, run: (d, alpha) => rowsOf(leaveOneOut(glmmEffects(d), "GLMM", "normal", null, { alpha, type: d.o.type }).rows) },
  { name: "GLMM, cumulative", tol: 1e-6, not: { order: ["it follows the order of the studies, but ends with all of them", ["RE", "tau2", "ci"]] }, kinds: { last: "loc", RE: "loc", tau2: "var", ci: "locCI" }, run: (d, alpha) => { const r = rowsOf(cumulativeMeta(glmmEffects(d), "GLMM", "normal", alpha, d.o.type)); return { ...r, last: r.RE.at(-1) }; } },
  { name: "GLMM, subgroups", tol: 1e-6, kinds: { RE: "loc", tau2: "var", ci: "locCI", Qbetween: "inv", p: "inv" }, run: (d, alpha) => { const r = subgroupAnalysis(glmmEffects(d), "GLMM", "normal", alpha, d.o.type); return { ...r, ...rowsOf(r.groupNames.slice().sort().map(n => r.groups[n])) }; } },
  { name: "GLMM regression", tol: 1e-6, moderators: true,
    not: { "reference category": ["a category without events has an infinite coefficient; if it is the reference, those of the others are infinite", ["error"]] }, huge: ["b0", "b", "se", "tau2", "LL", "QM"], keep: ["fitted", "tau2", "LL", "QM", "QMp", "QE", "tests", "I2", "R2", "error", "fits"], kinds: { fits: "inv", b0: "loc", b: "dif", se: "se", ci0: "locCI", ci: "difCI", tau2: "var", LL: "inv", QM: "inv", QMp: "inv", QE: "inv", I2: "pct", R2: "inv", fitted: "@loc", tests: "inv", error: "inv" },
    run: (d, alpha) => { const r = metaRegression(glmmEffects(d), d.o.mods, "GLMM", d.o.ciMethod, { type: d.o.type, alpha }); return { ...r, fits: !r.error, b0: r.beta[0], b: r.beta.slice(1), ci0: r.ci[0], ci: r.ci.slice(1), tests: r.modTests.map(m => [m.QM, m.lrt]),
      fitted: at(d.studies, s => r.fitted?.[r.labels.indexOf(s.label)]) }; } },       // studies without information are not in the fit
];

const { labels: _labels, clusters: _clusters, "huge variance": _huge, "very small scale": _small, ...PERMUTATION_RELATIONS } = STUDY_RELATIONS;
export const SUITES = {
  studies: { draw: drawStudies, relations: STUDY_RELATIONS, analyses: STUDIES },
  permutation: { draw: drawPermutation, relations: PERMUTATION_RELATIONS, analyses: PERMUTATION },
  multivariate: { draw: drawMultivariate, relations: MULTIVARIATE_RELATIONS, analyses: MULTIVARIATE },
  tables: { draw: drawTables, relations: TABLE_RELATIONS, analyses: TABLES },
  GLMM: { draw: drawGLMM, relations: GLMM_RELATIONS, analyses: GLMMS },
};

// ================= RUN =================
// report(suite, analysis, relation, text, difference) is called for each relation that does not hold. `count`: { checks, pairs, ends, seen }: the number of
// checks, of pairs of fits that could end in different places and that did, and the results that were compared and had a value. `which(name)`: only these analyses
export function check(datasets, seed, report, { count = { checks: 0, pairs: 0, ends: 0, seen: new Set() }, suites = Object.keys(SUITES), which = () => true } = {}) {
  const g = generator(seed * 7919);
  for (let i = 0; i < datasets; i++) {
    count.checks += checkEffects(g, report);
    for (const name of suites) checkDataset(name, SUITES[name].draw(g), g, report, `seed ${seed}, dataset ${i}`, { count, which });
  }
  return count;
}
function checkDataset(name, d, g, report, where, { count, which }) {
  const { relations, analyses } = SUITES[name], changes = Object.entries(relations).map(([r, f]) => [r, f(d, g)]).filter(([, c]) => c);
  d.least = Math.min(...d.studies.map(s => s.vi ?? 1));
  for (const a of analyses.filter(x => which(x.name))) {
    const run = (x, alpha) => a.run({ ...x, studies: x.studies.slice() }, alpha), base = run(d, 0.05);       // a new array: meta() remembers results per array
    const say = relation => (field, diff, want, got) => report(name, a.name, relation, `${field}: ${short(want)} expected, ${short(got)} found (${where}, ${JSON.stringify(d.o)})`, diff);
    for (const [relation, { d: changed, t, huge, special }] of changes) {
      const not = a.not?.[relation], leave = Array.isArray(not) ? not[1].slice() : [];
      if ((not && !leave.length) || (a.only && !a.only.includes(relation)) || (huge && !a.huge) || (special && !a.only) || (a.relations && !a.relations.includes(relation)) || (t.mods && !a.moderators && !a.relations)) continue;
      const other = run(changed, 0.05);
      count.checks++;
      // `added`: the name of what an added study changes in the log-likelihood besides its own part
      const u = huge && a.added ? { ...t, added: t.added - (other[a.added] - base[a.added]) } : t;
      const compared = a.maximum && !leave.includes(a.maximum), gap = compared ? Math.abs(expected(base[a.maximum], parse(a.kinds[a.maximum]), u, base) - other[a.maximum]) : a.maximum ? 1e-6 : 0;       // 1e-6: about the most between two searches of the multivariate model
      const several = a.severalMaxima?.(huge);
      if (several || a.unfinished) {
        count.pairs++;
        if (a.unfinished?.(base, huge) || a.unfinished?.(other, huge) || (several && gap > Math.max(several, tolerance(a.loose[a.maximum], context(d, t))))) { count.ends++; continue; }
      }
      if (a.undetermined) leave.push(...a.undetermined(base, d.unit, base), ...a.undetermined(other, d.unit * t.c, base));
      compare(a, base, other, u, d, gap, huge ? a.huge : t.mods ? a.keep : null, leave, count.seen, say(relation));
    }
    if (!a.only && Object.values(a.kinds).some(k => parse(k).ci)) { nested(a, [run(d, 0.1), base, run(d, 0.01)], d.unit, say("levels")); count.checks++; }
  }
}
const short = x => { const s = JSON.stringify(ArrayBuffer.isView(x) ? Array.from(x) : x, (_, v) => typeof v === "number" ? (Number.isFinite(v) ? +v.toPrecision(9) : String(v)) : v) ?? "nothing"; return s.length > 300 ? s.slice(0, 300) + "…" : s; };
