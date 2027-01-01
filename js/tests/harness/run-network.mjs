// =============================================================================
// run-network.mjs — network meta-analysis: the app against netmeta and metafor's rma.mv(), and relations that must hold for any data
//
//   node js/tests/harness/run-network.mjs               (about 15 s, also part of run_tests.mjs)
//
// Reference values: js/tests/crosscheck_network.json, written by scripts/crosscheck_network.R. What its fields mean is in its `about`.
// =============================================================================
import { readFileSync } from "node:fs";
import { networkArms, networkContrasts, networkMeta, networkComparison, networkInconsistency, networkRanking, networkFunnel, studyContrasts, compute, meta, eggerTest, robustWlsResult, NETWORK_INPUTS, NETWORK_EFFECTS, NETWORK_RATIOS } from "../../stats/analysis.js";
import { validateStudy } from "../../core/profiles.js";
import { MIN_VAR } from "../../core/constants.js";
import { runNetworkHeadless } from "../analysis-headless.js";

const { networks, analyses, contrasts, funnelCases } = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url), "utf8"));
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

// Which comparisons have evidence from more than one design? The rule: take the block (biconnected component) of the graph that contains the comparison, and the designs in it.
// They have more effects than it takes to estimate its treatments: Σ(arms − 1) > treatments − 1. Returns a function of a and b
function blockRule(designs, t) {
  const next = Array.from({ length: t }, () => new Set()), depth = Array(t).fill(0), low = Array(t).fill(0), stack = [], blocks = [];
  for (const d of designs) for (const a of d) for (const b of d) if (a !== b) next[a].add(b);
  const visit = (a, from, level) => {                                          // Hopcroft & Tarjan (1973)
    depth[a] = low[a] = level; stack.push(a);
    for (const b of next[a]) if (b !== from) {
      if (depth[b]) { low[a] = Math.min(low[a], depth[b]); continue; }
      visit(b, a, level + 1); low[a] = Math.min(low[a], low[b]);
      if (low[b] >= depth[a]) blocks.push(new Set([a, ...stack.splice(stack.indexOf(b))]));
    }
  };
  for (let a = 0; a < t; a++) if (!depth[a]) { visit(a, -1, 1); stack.length = 0; }
  const tested = blocks.map(block => designs.filter(d => d.every(x => block.has(x))).reduce((sum, d) => sum + d.length - 1, 0) > block.size - 1);
  return (a, b) => tested[blocks.findIndex(block => block.has(a) && block.has(b))];
}

// Is everything there that is compared below? Otherwise a missing value would only mean fewer comparisons
const count = (list, n) => Array.isArray(list) && list.length === n && list.every(Number.isFinite), limitsOf = (x, n) => x?.length === 2 && x.every(l => count(l, n));
function complete(where, a, studies) {
  const t = a.treatments.length, all = t * (t - 1) / 2, tests = a.df > 0;
  if (a.kind) claim(`${where}, reference: studies`, a.arms === undefined && a.smd === undefined && a.studies.length === studies.length);         // from reported effects
  else claim(`${where}, reference: arms or SMDs`, a.measure === "SMD" ? a.arms === undefined && a.smd?.length === studies.length && a.smd.every(({ yi, V }, s) => { const m = studies[s].arms.length - 1; return count(yi, m) && V?.length === m && V.every(row => count(row, m)); })
    : a.smd === undefined && a.arms?.yi?.length === a.arms?.vi?.length && a.arms.yi.every((y, i) => (y === null) === (a.arms.vi[i] === null)));
  if (a.parts) return claim(`${where}, reference: parts`, a.parts.length > 1 && a.parts.flat().length === t && !a.fits && !a.Q && !a.splits);
  claim(`${where}, reference: interval`, tests ? ["tau2", "I2"].every(f => LEVELS.every(level => count(a.interval?.[f][level], 2))) : a.interval === undefined);
  // Q and p are there, and p is null exactly without df
  const { total, within, between, random } = a.Q, test = q => Number.isFinite(q?.Q) && Number.isInteger(q.df) && q.df >= 0 && (q.df ? Number.isFinite(q.p) : q.p === null && q.Q === 0);
  claim(`${where}, reference: Q`, [total, within, between, random].every(test) && total.df === a.df && within.df + between.df === a.df && random.df === between.df && Number.isFinite(random.tau2) && (within.df || random.tau2 === 0));
  // The splits: of all comparisons with direct evidence, and without numbers exactly where there is no test
  const { splits } = a, { direct, tested, noIndirect } = splits, no = tested.map((x, i) => !x || noIndirect.includes(direct[i])), rule = blockRule(a.designs.map(d => d.treatments), t);
  same(`${where}, reference: direct`, direct, a.pairs.k.flatMap((k, i) => k > 0 ? [i] : []));
  claim(`${where}, reference: tested`, tested.length === direct.length && direct.every((i, j) => tested[j] === rule(a.pairs.a[i], a.pairs.b[i])) && noIndirect.every(i => tested[direct.indexOf(i)]));
  claim(`${where}, reference: p of netmeta`, splits.netmetaP.length === direct.length && splits.netmetaP.every((p, i) => p === null || Number.isFinite(p) && !tested[i]));
  same(`${where}, reference: estimators of the splits`, Object.keys(splits).sort(), ["DL", "REML", "direct", "netmetaP", "noIndirect", "tested"]);
  for (const method of ["REML", "DL"]) {
    same(`${where}, ${method}, reference: fields of the splits`, Object.keys(splits[method]).sort(), ["dir", "seDir", "ind", "seInd", "diff", "seDiff", "z", "p", ...(method === "REML" && tests ? ["pT"] : [])].sort());
    for (const [field, list] of Object.entries(splits[method])) claim(`${where}, ${method}, reference: ${field}`, field.endsWith("ir") ? count(list, direct.length) : list.length === direct.length && list.every((x, i) => no[i] ? x === null : Number.isFinite(x)));
  }
  claim(`${where}, reference: pairs`, ["a", "b", "k"].every(f => count(a.pairs?.[f], all)) && new Set(a.pairs.a.map((x, i) => `${x} ${a.pairs.b[i]}`)).size === all && a.pairs.a.every((x, i) => x < a.pairs.b[i]));
  same(`${where}, reference: estimators`, Object.keys(a.fits).sort(), [...METHODS].sort());
  for (const method of METHODS) {
    const f = a.fits[method];
    claim(`${where}, ${method}, reference: P-scores`, count(f.pscore, t) && (method === "REML" && tests ? count(f.pscoreT, t) : f.pscoreT === undefined));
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
const splitsSeen = { tested: 0, untested: 0, noIndirect: 0, onlyNetmeta: 0 };
// The other treatment of a comparison first: a row of networkInconsistency() from x to y, where a must be x
const from = (inc, x, y) => { const c = inc.comparisons.find(c => c.a === Math.min(x, y) && c.b === Math.max(x, y)); return x < y ? c : { ...c, a: x, b: y, est: -c.est, direct: -c.direct, indirect: -c.indirect, diff: -c.diff, stat: -c.stat }; };
const NO_TEST = ["indirect", "seIndirect", "diff", "seDiff", "stat", "pval"];
// Q within and between, all splits and the P-scores. m: of networkMeta(); no: its numbers of the treatments of the file
function againstDecomposition(at, a, m, no) {
  const { method, dist } = m, inc = freeze(networkInconsistency(freeze(m))), want = a.splits[method], t = no.length;
  claim(`${at}: inconsistency`, !inc.error && inc.comparisons.length === t * (t - 1) / 2 && inc.comparisons.every(c => c.a < c.b), inc.error);
  if (inc.error) return;
  for (const f of ["within", "between", "random"]) {
    const got = inc[f], q = a.Q[f];
    near(`${at}: Q ${f}`, got.Q, q.Q, Math.max(1, q.Q), 1e-9); claim(`${at}: df ${f}`, got.df === q.df, got.df);
    if (q.df) near(`${at}: p ${f}`, got.p, q.p, 1, 1e-9); else claim(`${at}: p ${f}, df = 0`, Number.isNaN(got.p) && got.Q === 0);
    claim(`${at}: reason ${f}`, got.reason === (q.df ? null : f === "within" ? "one_study" : "one_design"), got.reason);
  }
  near(`${at}: τ² within designs`, inc.random.tau2, a.Q.random.tau2, a.Q.random.tau2, 1e-5);
  near(`${at}: Q within + Q between`, inc.within.Q + inc.between.Q, m.Q, Math.max(1, m.Q), 1e-12);
  a.pairs.k.forEach((k, i) => {
    const c = from(inc, no[a.pairs.a[i]], no[a.pairs.b[i]]), pair = `${at}, split ${a.treatments[a.pairs.a[i]]} against ${a.treatments[a.pairs.b[i]]}`, j = a.splits.direct.indexOf(i), fit = a.fits[method];
    near(`${pair}: network estimate`, c.est, fit.est[i], fit.se[i], 1e-6); near(`${pair}: SE of the network`, c.se, fit.se[i], fit.se[i], 1e-6); claim(`${pair}: studies`, c.k === k, c.k);
    if (j < 0) return claim(`${pair}: no direct evidence`, c.reason === "no_direct" && c.indirect === c.est && c.seIndirect === c.se && c.share === 0 && [c.direct, c.seDirect, c.diff, c.seDiff, c.stat, c.pval].every(Number.isNaN), JSON.stringify(c));
    const reason = !a.splits.tested[j] ? "one_design" : a.splits.noIndirect.includes(i) ? "no_indirect" : null;
    claim(`${pair}: reason`, c.reason === reason, c.reason);
    if (reason) claim(`${pair}: numbers without a test`, NO_TEST.every(f => Number.isNaN(c[f])), JSON.stringify(c));
    if (!want) return;                                                       // ML and PM: no splits in the file
    near(`${pair}: direct`, c.direct, want.dir[j], want.seDir[j], 1e-6); near(`${pair}: SE direct`, c.seDirect, want.seDir[j], want.seDir[j], 1e-6);
    near(`${pair}: share`, c.share, (fit.se[i] / want.seDir[j]) ** 2, 1, 1e-6);
    splitsSeen[reason === null ? "tested" : reason === "one_design" ? "untested" : "noIndirect"]++;
    if (reason) { splitsSeen.onlyNetmeta += a.splits.netmetaP[j] !== null; return; }
    near(`${pair}: indirect`, c.indirect, want.ind[j], want.seInd[j], 1e-6); near(`${pair}: SE indirect`, c.seIndirect, want.seInd[j], want.seInd[j], 1e-6);
    near(`${pair}: difference`, c.diff, want.diff[j], want.seDiff[j], 1e-6); near(`${pair}: SE of the difference`, c.seDiff, want.seDiff[j], want.seDiff[j], 1e-6); near(`${pair}: statistic`, c.stat, want.z[j], 1 + Math.abs(want.z[j]), 1e-6);
    const p = (dist === "t" ? want.pT : want.p)[j];
    near(`${pair}: p of the split`, c.pval, p, 1, 1e-7);
    near(`${pair}: small p of the split`, c.pval, p, p, 2e-6 * (1 + c.stat ** 2));
  });
  const pscore = dist === "t" ? a.fits[method].pscoreT : a.fits[method].pscore, small = networkRanking(m, true), large = networkRanking(m, false), score = (r, i) => r.ranking.find(x => x.treatment === no[i]).score;
  if (pscore) pscore.forEach((p, i) => { near(`${at}: P-score of ${a.treatments[i]}, small is good`, score(small, i), p, 1, 1e-7); near(`${at}: P-score of ${a.treatments[i]}, large is good`, score(large, i), 1 - p, 1, 1e-7); });
  for (const r of [small, large]) {
    claim(`${at}: ranking`, !r.error && r.ranking.length === t && r.smallIsGood === (r === small) && r.ranking.every((x, i) => i === 0 || x.score <= r.ranking[i - 1].score + 1e-12));
    near(`${at}: mean of the P-scores`, r.ranking.reduce((sum, x) => sum + x.score, 0) / t, 0.5, 1, 1e-12);
  }
}
// The intervals of τ² (Q-profile) and I²: see about.interval of the file. 0 where R has 0, exactly; without df there are none
const LEVELS = [90, 95, 99], intervals = { zero: 0, fromZero: 0, above: 0, outside: 0 };
function againstInterval(at, a, m, level) {
  if (a.df === 0) return claim(`${at}, ${level}%: an interval with df = 0`, [...m.tauCI, ...m.I2CI].every(Number.isNaN), JSON.stringify([m.tauCI, m.I2CI]));
  const { tau2, I2 } = a.interval, [low, high] = tau2[level];
  tau2[level].forEach((want, i) => near(`${at}, ${level}%: τ² limit ${i}`, m.tauCI[i], want, want, 1e-6));
  I2[level].forEach((want, i) => near(`${at}, ${level}%: I² limit ${i}`, m.I2CI[i], want, want && 100, 1e-6));
  intervals[high === 0 ? "zero" : low === 0 ? "fromZero" : "above"]++;
  if (m.tau2 < low * (1 - 1e-6) || m.tau2 > high * (1 + 1e-6)) intervals.outside++;
}
// ---- The funnel plot and its test: see about.funnel and about.order of the file ----
const CHOICES = ["reference", "all"], TEST = ["est", "se", "t", "df", "p", "slope"], funnels = { points: 0, multi: 0, tests: 0, turned: 0 };
const noNumbers = test => TEST.every(f => Number.isNaN(test[f]));
// What holds for every plot: what it says of its points and comparisons fits together, and there is either a test or a reason
function wholeFunnel(at, f, m, studies) {
  claim(`${at}: error`, f.error === undefined, f.error); if (f.error) return;
  const { points, comparisons, counts, test } = f, arms = m.blocks.map(b => b.arms.map(x => x.t)), wanted = (a, b) => f.choice === "all" ? a > b : a !== b && b === f.reference;
  same(`${at}: a point for each pair of arms`, points.map(p => [p.study, p.a, p.b].join()).sort(), arms.flatMap((set, i) => set.flatMap(a => set.filter(b => wanted(a, b)).map(b => [i, a, b].join()))).sort());
  claim(`${at}: points`, points.every(p => { const c = comparisons.find(c => c.a === p.a && c.b === p.b); return p.name === studies[p.study].study && p.x === p.effect - p.centre && p.se > 0 && (c.alone ? p.x === 0 : p.centre === c.direct); }));
  claim(`${at}: comparisons`, comparisons.every(c => c.k === m.direct[c.a][c.b] && c.k === points.filter(p => p.a === c.a && p.b === c.b).length && c.alone === (c.k === 1) && c.seDirect > 0) && new Set(comparisons.map(c => `${c.a} ${c.b}`)).size === comparisons.length);
  same(`${at}: counts`, [counts, test.k, test.points], [{ studies: new Set(points.map(p => p.study)).size, points: points.length, comparisons: comparisons.length, alone: comparisons.filter(c => c.k === 1).length }, counts.studies, counts.points]);
  claim(`${at}: a test or a reason`, test.reason === null ? TEST.every(x => Number.isFinite(test[x])) && test.se > 0 && test.df > 0 && test.p >= 0 && test.p <= 1 : typeof test.reason === "string" && noNumbers(test), JSON.stringify(test));
}
function againstFunnel(where, a, data) {
  const m = networkMeta(data.studies), at = `${where}, funnel`, name = i => a.treatments[i], { study, pair, x, se, tests } = a.funnel, rank = i => a.order.indexOf(i), first = a.order[0];
  same(`${at}: order of the treatments`, m.treatments, a.order.map(name));
  claim(`${at}, reference: points`, pair.length === study.length && count(x, study.length) && count(se, study.length) && study.length === data.studies.reduce((n, s) => n + s.arms.length * (s.arms.length - 1) / 2, 0));
  for (const choice of CHOICES) {
    const f = networkFunnel(m, { comparisons: choice }), want = tests[choice], here = `${at}, ${choice}`; wholeFunnel(here, f, m, data.studies);
    const own = pair.flatMap((p, i) => choice === "all" || a.pairs.a[p] === first || a.pairs.b[p] === first ? [i] : []);
    claim(`${here}: number of points`, f.points.length === own.length && f.test.points === want.points && f.test.k === want.k, `${f.points.length} ${own.length}`);
    for (const i of own) {
      const [later, earlier] = [a.pairs.a[pair[i]], a.pairs.b[pair[i]]].sort((p, q) => rank(q) - rank(p)), point = f.points.find(p => p.study === study[i] && m.treatments[p.a] === name(later) && m.treatments[p.b] === name(earlier));
      near(`${here}, point ${i}: x`, point?.x, x[i], se[i], 1e-6); near(`${here}, point ${i}: SE`, point?.se, se[i], se[i], 1e-6);
      funnels.points++; funnels.turned += later < earlier; if (a.pairs.k[pair[i]] === 1) claim(`${here}, point ${i}: alone`, point?.x === 0 && x[i] === 0, point?.x);
    }
    claim(`${here}: reason`, f.test.reason === (want.reason ?? null), `: app ${f.test.reason}, expected ${want.reason ?? null}`);
    funnels[f.test.reason ?? "tests"] = (funnels[f.test.reason ?? "tests"] ?? 0) + 1;
    if (want.reason) continue;
    funnels.multi += want.points > want.k;
    near(`${here}: intercept`, f.test.est, want.est, want.se, 1e-6); near(`${here}: SE`, f.test.se, want.se, want.se, 1e-6); near(`${here}: t`, f.test.t, want.t, Math.max(1, Math.abs(want.t)), 1e-6);
    near(`${here}: df`, f.test.df, want.df, want.df, 1e-6); near(`${here}: p`, f.test.p, want.p, 1, 1e-6);
  }
  if (!a.splits) return;
  // Around the direct estimates with the τ² of the chosen estimator, from netsplit()
  for (const method of ["REML", "DL"]) for (const c of networkFunnel(networkMeta(data.studies, { method }), { comparisons: "all" }).comparisons) {
    const [p, q] = [c.a, c.b].map(i => a.treatments.indexOf(m.treatments[i])), i = a.pairs.a.findIndex((v, j) => v === Math.min(p, q) && a.pairs.b[j] === Math.max(p, q)), j = a.splits.direct.indexOf(i), { dir, seDir } = a.splits[method];
    near(`${at}, ${method}: direct estimate`, c.direct, p < q ? dir[j] : -dir[j], seDir[j], 1e-6); near(`${at}, ${method}: its SE`, c.seDirect, seDir[j], seDir[j], 1e-6);
  }
}
// Is it the same plot in another form? g: the effects times `unit` (negative: also turned round), study i at position place(i)
function sameFunnel(where, f, g, unit = 1, place = i => i) {
  const size = Math.abs(unit); let ok = f.points.length === g.points.length && !g.error;
  for (const p of f.points) { const q = g.points.find(q => q.study === place(p.study) && q.a === p.a && q.b === p.b); ok &&= !!q && Math.abs(q.x / unit - p.x) <= 1e-6 * p.se && Math.abs(q.se / size - p.se) <= 1e-9 * p.se && q.name === p.name; }
  claim(`${where}: points`, ok, g.error); same(`${where}: reason`, [g.test.reason, g.counts], [f.test.reason, f.counts]);
  if (!f.test.reason) sameTest(where, g.test, f.test, Math.sign(unit));
}
function sameTest(where, got, want, sign = 1) {
  near(`${where}: intercept`, got.est, sign * want.est, want.se, 1e-6); near(`${where}: t`, got.t, sign * want.t, Math.max(1, Math.abs(want.t)), 1e-6);
  for (const [f, unit] of [["se", want.se], ["df", want.df], ["p", 1]]) near(`${where}: ${f}`, got[f], want[f], unit, 1e-6);
}
// Units, sign, order of the studies, and another reference. With DL, whose τ² is a formula: REML stops at a τ² that is off by up to 3e-7 in other units, which moves a point with a small SE by
// more than 1e-6 SE. The random numbers of the other checks stay as they are
const inUnits = (studies, unit) => studies.map(x => ({ ...x, arms: x.arms.map(arm => ({ ...arm, yi: unit * arm.yi, ...(x.variances ? {} : { vi: unit ** 2 * arm.vi }) })), shared: x.shared, variances: x.variances?.map(row => row.map(v => unit ** 2 * v)) }));
function funnelRelations(where, studies) {
  const before = seed, at = `${where}, funnel`, meta = studies => networkMeta(studies, { method: "DL" }), m = meta(studies), plots = CHOICES.map(comparisons => networkFunnel(m, { comparisons })), order = shuffled(studies.map((_, i) => i));
  seed = before;
  for (const [what, changed, unit, place] of [...[1e-30, 1e-3, 1e3, 1e30, -1].map(unit => [`times ${unit}`, inUnits(studies, unit), unit]), ["other order of the studies", order.map(i => studies[i]), 1, i => order.indexOf(i)]]) {
    const other = meta(changed);
    CHOICES.forEach((comparisons, i) => sameFunnel(`${at}, ${what}, ${comparisons}`, plots[i], networkFunnel(other, { comparisons }), unit, place));
  }
  // Another reference: the points of "all" with this treatment, turned round where the reference is the later one. And the same as if it were the first treatment in the table
  const key = p => `${p.study} ${p.a} ${p.b}`, all = new Map(plots[1].points.map(p => [key(p), p]));
  m.treatments.forEach((name, r) => {
    const f = networkFunnel(m, { reference: r }); wholeFunnel(`${at}, reference ${name}`, f, m, studies);
    claim(`${at}, reference ${name}: points`, f.points.every(p => { const later = p.a > r, q = all.get(later ? key(p) : key({ ...p, a: r, b: p.a })); return p.b === r && Math.abs(p.x - (later ? q?.x : -q?.x)) <= 1e-9 * p.se && p.se === q.se; }));
    if (r === 0 || r > 3) return;
    const first = meta(studies.map(s => ({ ...s, arms: s.arms.map(arm => arm.treatment === name ? { ...arm, place: -1, row: -1 } : arm) }))), g = networkFunnel(first), known = networkFunnel(first, { comparisons: "all" }).points.filter(p => p.b === 0);
    claim(`${at}, ${name} first in the table`, first.treatments[0] === name && known.length === f.points.length && known.every(p => { const q = f.points.find(q => q.study === p.study && m.treatments[q.a] === first.treatments[p.a]); return Math.abs(p.x - q?.x) <= 1e-6 * p.se; }));
    claim(`${at}, ${name} first in the table: reason`, g.test.reason === f.test.reason); if (!f.test.reason) sameTest(`${at}, ${name} first in the table`, g.test, f.test);
  });
}
// The network itself, for the four estimators. data: from networkArms() or networkContrasts()
function againstR(where, a, data) {
  if (a.parts) {
    const m = networkMeta(data.studies), byName = p => [...p].sort((x, y) => x < y ? -1 : 1);
    same(`${where}: parts`, m.parts.map(byName).sort(), a.parts.map(byName).sort());
    claim(`${where}: the message names all treatments`, m.error?.includes(`${m.parts.length} separate parts`) && a.parts.flat().every(t => m.error.includes(t)), m.error);
    claim(`${where}: numbers without a network`, Number.isNaN(m.tau2) && !m.est.length);
    return;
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
    againstInterval(at, a, m, 95);                                             // the file has one interval for all estimators
    if (a.df > 0) {
      near(`${at}: I²`, m.I2, want.I2, 100, 1e-6);
      near(`${at}: Q`, m.Q, a.Q.total.Q, Math.max(1, a.Q.total.Q), 1e-9); near(`${at}: p of Q`, m.Qp, a.Q.total.p, 1, 1e-9);
    } else claim(`${at}: df = 0`, m.Q === 0 && m.tau2 === 0 && m.tau2Boundary && [m.Qp, m.I2, m.typical, m.predCrit].every(Number.isNaN), JSON.stringify([m.Q, m.tau2, m.Qp, m.I2]));
    want.est.forEach((est, i) => {
      const c = one(m, i), pair = `${at}, ${a.treatments[a.pairs.a[i]]} against ${a.treatments[a.pairs.b[i]]}`;
      near(`${pair}: estimate`, c.est, est, want.se[i], 1e-6); near(`${pair}: SE`, c.se, want.se[i], want.se[i], 1e-6);
      claim(`${pair}: studies that compare them`, c.k === a.pairs.k[i], c.k);
    });
    againstDecomposition(at, a, m, no);
    if (method === "REML" && a.df > 0) againstDecomposition(`${at}, t`, a, networkMeta(data.studies, { method, ciMethod: "t" }), no);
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
  againstFunnel(where, a, data); funnelRelations(where, data.studies);
  for (const level of [90, 99]) againstInterval(where, a, networkMeta(data.studies, { alpha: 1 - level / 100 }), level);
  // In other units, so with effects and SEs times `unit`: the limits of τ² times unit², those of I² as before
  const m = networkMeta(data.studies);
  for (const unit of [1e-30, 1e-3, 1e3, 1e30]) {
    const other = networkMeta(data.studies.map(x => ({ ...x, arms: x.arms.map(arm => ({ ...arm, yi: unit * arm.yi, vi: unit ** 2 * arm.vi })), variances: x.variances?.map(row => row.map(v => unit ** 2 * v)) })));
    if (a.df === 0) { claim(`${where}, times ${unit}: an interval with df = 0`, [...other.tauCI, ...other.I2CI].every(Number.isNaN)); continue; }
    m.tauCI.forEach((x, i) => near(`${where}, times ${unit}: τ² limit ${i}`, other.tauCI[i], unit ** 2 * x, unit ** 2 * x, 1e-6));
    m.I2CI.forEach((x, i) => near(`${where}, times ${unit}: I² limit ${i}`, other.I2CI[i], x, x && 100, 1e-6));
  }
}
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

  againstR(where, a, data);
}
claim("networks compared with R", compared === 104 && analyses.length === 107, `${compared} of ${analyses.length}`);
claim("p-values below 1e-7", exactP > 100, exactP);
claim("intervals: of all kinds", intervals.zero > 3 && intervals.fromZero > 3 && intervals.above > 100 && intervals.outside > 3, JSON.stringify(intervals));
claim("splits compared with netsplit()", splitsSeen.tested > 2000 && splitsSeen.untested > 200 && splitsSeen.noIndirect === 21 && splitsSeen.onlyNetmeta > 100, JSON.stringify(splitsSeen));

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
// τ² = (Q − df)/tr(PB) (DerSimonian & Laird), the typical variance is df/tr(PB); then θ and its covariance matrix (X′MX)⁻¹ with M = (V + τ²B)⁻¹.
// Q within designs is the sum of Q of the studies of each design alone; τ² within in the same way. The splits by back-calculation: 1/V_ind = 1/V_net − 1/V_dir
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
  // studies: { arms: [{ t: treatment, y, v }], shared }, as big integers. With reported effects { arms: [{ t, y, i }], S }, S[i][j] being the variance of arm i against arm j
  const between = ({ S, shared }, p, q) => S ? S[p.i][q.i] : p.v + q.v + times(shared, times(p.y - q.y, p.y - q.y));
  const exact = (studies, treatments) => {
    const t = treatments.length, sum = list => list.reduce((s, A) => plus(s, A)), total = list => list.reduce((s, x) => s + x, 0n);
    const fit = (studies, treatments, tau2) => {                               // treatments: the first one is what the others are compared with
      const parts = studies.map(({ arms, shared, S }) => {
        const m = arms.length - 1, diff = arms.slice(1).map(x => x.y - arms[0].y), y = make(m, 1, i => diff[i]), V = S ? make(m, m, (i, j) => (S[0][i + 1] + S[0][j + 1] - S[i + 1][j + 1]) / 2n) : make(m, m, (i, j) => arms[0].v + (i === j ? arms[i + 1].v : 0n) + times(shared, times(diff[i], diff[j]))), B = make(m, m, (i, j) => i === j ? ONE : ONE / 2n);
        const X = make(m, treatments.length - 1, (i, j) => (arms[i + 1].t === treatments[j + 1] ? ONE : 0n) - (arms[0].t === treatments[j + 1] ? ONE : 0n));
        const W = inverse(plus(V, B, tau2)), XW = product(turned(X), W); return { W, XWX: product(XW, X), XWy: product(XW, y), yWy: product(product(turned(y), W), y)[0][0], WB: trace(product(W, B)), XWBWX: product(product(XW, B), turned(XW)) };
      });
      const vcov = inverse(sum(parts.map(p => p.XWX))), XWy = sum(parts.map(p => p.XWy)), theta = product(vcov, XWy);
      return { vcov, theta, Q: parts.reduce((s, p) => s + p.yWy, 0n) - product(turned(theta), XWy)[0][0], trPB: parts.reduce((s, p) => s + p.WB, 0n) - trace(product(vcov, sum(parts.map(p => p.XWBWX)))) };
    };
    const moments = (Q, df, trPB) => df > 0n && Q > df * ONE ? over(Q - df * ONE, trPB) : 0n, effects = studies.reduce((s, x) => s + x.arms.length - 1, 0);
    const df = BigInt(effects - t + 1), { Q, trPB } = fit(studies, treatments, 0n), tau2 = moments(Q, df, trPB), { theta, vcov } = fit(studies, treatments, tau2);
    const effect = [0n, ...theta.map(row => row[0])], cov = make(t, t, (i, j) => i && j ? vcov[i - 1][j - 1] : 0n);
    const result = { Q: number(Q), typical: number(over(df * ONE, trPB)), tau2: number(tau2), est: make(t, t, (a, b) => number(effect[a] - effect[b])), se: make(t, t, (a, b) => Math.sqrt(number(cov[a][a] + cov[b][b] - 2n * cov[a][b]))) };

    const designs = new Map();
    for (const x of studies) { const key = x.arms.map(arm => treatments.indexOf(arm.t)).sort().join(); designs.set(key, [...designs.get(key) ?? [], x]); }
    const own = [...designs].map(([key, list]) => ({ list, of: key.split(",").map(i => treatments[i]) })), within = tau2 => own.map(({ list, of }) => fit(list, of, tau2)), fixed = within(0n);
    const dfWithin = BigInt(effects - own.reduce((s, d) => s + d.of.length - 1, 0)), Qwithin = total(fixed.map(x => x.Q)), tau2Within = moments(Qwithin, dfWithin, total(fixed.map(x => x.trPB)));
    result.inconsistency = { dfWithin: Number(dfWithin), dfBetween: Number(df - dfWithin), within: number(Qwithin), between: number(Q - Qwithin), tau2: number(tau2Within), random: number(fit(studies, treatments, tau2Within).Q - total(within(tau2Within).map(x => x.Q))) };

    result.split = (a, b) => {                                                 // null without direct evidence; indirect: the share of the indirect evidence, 1 − V_net/V_dir
      const of = name => x => x.t === treatments[name], pairs = studies.flatMap(x => { const p = x.arms.find(of(a)), q = x.arms.find(of(b)); return p && q ? [{ y: p.y - q.y, v: between(x, p, q) + tau2 }] : []; });
      if (!pairs.length) return null;
      const precision = total(pairs.map(p => over(ONE, p.v))), direct = over(total(pairs.map(p => over(p.y, p.v))), precision), net = cov[a][a] + cov[b][b] - 2n * cov[a][b], left = over(ONE, net) - precision, indirect = times(left, net);
      if (indirect < ONE >> 300n) return { direct: number(direct), seDirect: Math.sqrt(number(over(ONE, precision))), indirect: 0 };
      const other = over(over(effect[a] - effect[b], net) - times(direct, precision), left), vDiff = over(ONE, precision) + over(ONE, left);
      return { direct: number(direct), seDirect: Math.sqrt(number(over(ONE, precision))), other: number(other), seOther: Math.sqrt(number(over(ONE, left))), diff: number(direct - other), seDiff: Math.sqrt(number(vDiff)), indirect: number(indirect) };
    };
    return result;
  };
  const LEAST = 2 ** -26, splitsHere = { tested: 0, tiny: 0, noIndirect: 0, small: 0, oneDesign: 0, within: 0, noWithin: 0, noBetween: 0, tau2Within: 0 };
  function compareExact(where, m, want) {
    if (m.error) return claim(`${where}: error`, false, m.error);
    const t = m.treatments.length, W = want.inconsistency, inc = networkInconsistency(m), rule = blockRule(m.designs.map(d => d.treatments), t);
    near(`${where}: typical variance`, m.typical, want.typical, want.typical, 1e-6);
    near(`${where}: Q`, m.Q, want.Q, Math.max(1, want.Q), 1e-9); near(`${where}: τ²`, m.tau2, want.tau2, want.tau2, 1e-5);
    for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) if (a !== b) { near(`${where}: estimate`, m.est[a][b], want.est[a][b], want.se[a][b], 1e-6); near(`${where}: SE`, m.se[a][b], want.se[a][b], want.se[a][b], 1e-6); }
    claim(`${where}: inconsistency`, !inc.error && inc.within.df === W.dfWithin && inc.between.df === W.dfBetween && inc.random.df === W.dfBetween, inc.error);
    if (inc.error) return;
    // 1e-7: with variance ratios above 1e16 in one study, the independent effects of networkMeta() themselves are only good to about 1e-8 (12,000 of these networks: 2.1e-8 at most)
    near(`${where}: Q within`, inc.within.Q, W.within, Math.max(1, W.within), 1e-7); near(`${where}: Q between`, inc.between.Q, W.between, Math.max(1, W.between), 1e-7);
    near(`${where}: τ² within`, inc.random.tau2, W.tau2, W.tau2, 1e-5); near(`${where}: Q between, random effects`, inc.random.Q, W.random, Math.max(1, W.random), 1e-6);
    splitsHere[W.dfWithin ? "within" : "noWithin"]++; if (!W.dfBetween) splitsHere.noBetween++; if (W.tau2 > 0) splitsHere.tau2Within++;
    for (const c of inc.comparisons) {
      const x = want.split(c.a, c.b), at = `${where}, split ${c.a} ${c.b}`;
      if (!x) { claim(`${at}: no direct evidence`, c.reason === "no_direct"); continue; }
      near(`${at}: direct`, c.direct, x.direct, x.seDirect, 1e-6); near(`${at}: SE direct`, c.seDirect, x.seDirect, x.seDirect, 1e-6);
      if (!rule(c.a, c.b)) { claim(`${at}: one design`, c.reason === "one_design", c.reason); splitsHere.oneDesign++; continue; }
      // No evidence at all, exactly; or so little that it may be left out, but not if there are only studies with two arms
      if (x.indirect === 0) { claim(`${at}: no indirect evidence`, c.reason === "no_indirect" && c.share === 1, `${c.reason} ${c.share}`); splitsHere.noIndirect++; continue; }
      if (c.reason === "no_indirect") { claim(`${at}: hardly any indirect evidence`, x.indirect < LEAST && m.blocks.some(s => s.set.length > 2), x.indirect); splitsHere.small++; continue; }
      claim(`${at}: a test`, c.reason === null, c.reason);
      near(`${at}: share of the indirect evidence`, 1 - c.share, x.indirect, 1, 1e-6);
      near(`${at}: indirect`, c.indirect, x.other, x.seOther, 1e-6); near(`${at}: SE indirect (${x.indirect})`, c.seIndirect, x.seOther, x.seOther, 1e-6);
      near(`${at}: difference`, c.diff, x.diff, x.seDiff, 1e-6); near(`${at}: SE of the difference`, c.seDiff, x.seDiff, x.seDiff, 1e-6);
      splitsHere.tested++; if (x.indirect < 1e-7) splitsHere.tiny++;
    }
  }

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
    const where = `variances from 1e-10 to 1e10, network ${i}`, data = networkArms(rows, "MD"), m = networkMeta(data.studies, { method: "DL" });
    const want = exact([...new Set(rows.map(r => r.study))].map(study => ({ shared: 0n, arms: rows.filter(r => r.study === study).map(r => ({ t: r.treatment, y: big(r.mean), v: over(times(big(r.sd), big(r.sd)), big(r.n)) })) })), m.treatments);
    claim(`${where}: no variance raised`, !data.clamped.length);
    compareExact(where, m, want);
    if (want.tau2 > 0) heterogeneous++; else homogeneous++;
  }
  claim("variances from 1e-10 to 1e10: networks with and without heterogeneity", heterogeneous >= 5 && homogeneous >= 5, `${heterogeneous} ${homogeneous}`);

  // Networks in which a comparison has no indirect evidence, or only because the weights differ from study to study; SMDs, whose covariances also depend on the effects.
  // `equal`: the arms of all studies are equally precise, so that the weights are the same. The numbers of networkArms() are taken as exact here
  const asExact = studies => studies.map(x => ({ shared: big(x.shared), arms: x.arms.map(arm => ({ t: arm.treatment, y: big(arm.yi), v: big(arm.vi) })) }));
  const DESIGNS = { "one study has C": ["ABC", "AB", "AB", "AB"], "three studies have C": ["ABC", "CAB", "BCA", "AB", "AB"], "C and D in one study": ["ABCD", "AB", "AB", "BA"], "C and D in two studies": ["ABCD", "DCBA", "AB", "BA"], "a group behind two studies": ["ABC", "BAD", "CD", "CDE", "EC", "AB"],
    "a triangle beside a loop": ["ABC", "CBA", "CD", "DE", "EC", "CE"], "one design": ["ABC", "ABC", "CAB"], "all evidence from other weights": ["ABC", "ABD", "CD", "ABC"], "a loop": ["AB", "BC", "CA", "AB"] }, seedBefore = seed;
  for (const [name, sets] of Object.entries(DESIGNS)) for (const type of ["MD", "SMD"]) for (const equal of [false, true]) for (let i = 0; i < 6; i++) {
    const wide = i % 3, rows = sets.flatMap((set, s) => set.split("").map(treatment => {
      const n = equal ? 50 : type === "SMD" ? Math.round(4 * 10 ** ((1 + 2 * wide) * random())) : 10, sd = equal || type === "SMD" ? 1 : 10 ** ((1 + 4 * wide) * (random() - 0.5));
      return { study: `S${s}`, treatment, mean: (type === "SMD" ? 1 + 4 * wide : 1) * (random() + "ABCDE".indexOf(treatment) / 5), sd, n };
    }));
    const data = networkArms(rows, type), m = networkMeta(data.studies, { method: "DL" }), where = `${name}, ${type}, ${equal ? "equal" : "unequal"} weights ${i}`;
    compareExact(where, m, exact(asExact(data.studies), m.treatments));
  }
  // Two kinds of networks that need care in the model with effects for each design. The first treatment has only imprecise arms, so that everything else is a small difference of what
  // is estimated against it. And studies of one design that disagree completely (Q within above 1e10), beside which Q between must keep its digits
  for (let i = 0; i < 12; i++) {
    const poor = i % 2 === 0, sets = poor ? ["ABC", "ACB", "ABC", "CA", "BA", "BCD", "BCD"] : ["AB", "AB", "BC", "CA", "CA", "BCD"];
    const rows = sets.flatMap((set, s) => set.split("").map(treatment => {
      const sd = 10 ** (poor && treatment === "A" ? 4 + random() : -2 - random()), apart = !poor && s < 2 && treatment === "B" ? [2000, -2000][s] : 0;
      return { study: `S${s}`, treatment, mean: "ABCD".indexOf(treatment) + apart + 2 * sd * (random() - 0.5), sd: !poor && s < 2 ? 0.01 : sd, n: 1 };
    }));
    const data = networkArms(rows, "MD"), m = networkMeta(data.studies, { method: "DL" }), want = exact(asExact(data.studies), m.treatments);
    compareExact(`${poor ? "a poor first treatment" : "studies that disagree"} ${i}`, m, want);
    if (!poor) claim(`studies that disagree ${i}: Q`, want.inconsistency.within > 1e10 && want.inconsistency.between < 100, `${want.inconsistency.within} ${want.inconsistency.between}`);
  }
  // Reported effects: SEs from 1e-4 to 1e5, those of the pairs of a study up to 30,000 times as large as each other, some of them and all effects not fitting together. The numbers that
  // networkContrasts() gives to the arms and the pairs are taken as exact
  const routes = { A: 0, B: 0 }, ofEffects = studies => studies.map(x => ({ S: x.variances.map(row => row.map(big)), arms: x.arms.map((arm, i) => ({ t: arm.treatment, y: big(arm.yi), i })) }));
  for (let i = 0; i < 60; i++) {
    const t = 3 + i % 4, names = "ABCDEF".slice(0, t).split(""), rough = i % 3 === 2, rows = [];
    for (let s = 0; s < t + 2 + i % 5; s++) {
      const set = new Set(s < t - 1 ? [names[s], names[s + 1]] : []), size = Math.min(t, 2 + s % 4), wide = rough ? 0.5 : 4.5, unit = 10 ** (-3.8 + (8.3 - wide) * random());
      for (const name of shuffled(names)) if (set.size < size) set.add(name);
      const arms = [...set].map(name => ({ name, sd: unit * 10 ** (wide * random()), y: names.indexOf(name) + 2 * unit * random() }));
      arms.forEach((p, a) => arms.slice(a + 1).forEach(q => {
        const se = Math.hypot(p.sd, q.sd) * (rough ? 0.85 + 0.3 * random() : 1);
        rows.push({ study: `S${s}`, treat1: p.name, treat2: q.name, effect: p.y - q.y + 0.1 * se * (random() - 0.5), se });
      }));
    }
    const where = `reported effects, SEs from 1e-4 to 1e5, network ${i}`, data = networkContrasts(rows, "MD"), m = networkMeta(data.studies, { method: "DL" });
    for (const x of data.studies) if (x.route) routes[x.route]++;
    claim(`${where}: studies`, !data.clamped.length && data.leftOut.every(x => rough && x.reason === "contradictory"), JSON.stringify(data.leftOut));
    if (m.parts.length === 1) compareExact(where, m, exact(ofEffects(data.studies), m.treatments));
  }
  claim("reported effects, exact networks: both routes", routes.A > 100 && routes.B > 5, JSON.stringify(routes));
  // Networks in which a comparison has no indirect evidence, as for arm data; the measure plays no part from here on, so MD is enough
  for (const [name, sets] of Object.entries(DESIGNS)) for (const kind of ["the same SE everywhere", "SEs that fit together", "rounded SEs"]) for (let i = 0; i < 4; i++) {
    const rows = sets.flatMap((set, s) => { const sd = set.split("").map(() => 0.2 + 0.5 * random()); return [...set].flatMap((p, a) => [...set].slice(a + 1).map((q, b) => { const se = Math.hypot(sd[a], sd[a + 1 + b]);
      return { study: `S${s}`, treat1: p, treat2: q, effect: random(), se: kind === "the same SE everywhere" ? 0.3 : kind === "rounded SEs" ? Math.round(10 * se) / 10 : se }; })); });
    const data = networkContrasts(rows, "MD"), m = networkMeta(data.studies, { method: "DL" }), where = `reported effects, ${name}, ${kind} ${i}`;
    if (m.parts.length === 1) compareExact(where, m, exact(ofEffects(data.studies), m.treatments));
  }
  seed = seedBefore;                                                         // the random data below stay the same whatever is tested here
  claim("exact networks: all kinds of splits", splitsHere.tested > 1000 && ["tiny", "noIndirect", "small", "oneDesign", "within", "noWithin", "noBetween", "tau2Within"].every(x => splitsHere[x] >= 3), JSON.stringify(splitsHere));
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
  // Inconsistency and ranking. A comparison has the other sign if its treatments change places
  const p = networkInconsistency(m), q = networkInconsistency(n);
  for (const f of ["within", "between", "random"]) { near(`${where}: Q ${f}`, q[f].Q, p[f].Q, Math.max(1, p[f].Q), 1e-9); claim(`${where}: reason ${f}`, q[f].df === p[f].df && q[f].reason === p[f].reason && Number.isNaN(q[f].p) === (p[f].df === 0)); if (p[f].df) near(`${where}: p ${f}`, q[f].p, p[f].p, 1, 1e-9); }
  for (const c of p.comparisons) {
    const d = from(q, no[c.a], no[c.b]), at = `${where}, split`;
    claim(`${at}: reason`, d.reason === c.reason && d.k === c.k, `${c.reason} ${d.reason}`); near(`${at}: share`, d.share, c.share, 1, 1e-6);
    for (const [f, unit] of [["direct", "seDirect"], ["indirect", "seIndirect"], ["diff", "seDiff"], ["seDirect", "seDirect"], ["seIndirect", "seIndirect"], ["seDiff", "seDiff"]]) if (!Number.isNaN(c[f])) near(`${at}: ${f}`, d[f], c[f], c[unit], 1e-6); else claim(`${at}: ${f}`, Number.isNaN(d[f]));
    if (c.reason === null) near(`${at}: p`, d.pval, c.pval, 1, 1e-6);
  }
  for (const smallIsGood of [true, false]) {
    const x = networkRanking(m, smallIsGood).ranking, y = networkRanking(n, smallIsGood).ranking;
    for (const { treatment, score } of x) near(`${where}: P-score`, y.find(r => r.treatment === no[treatment]).score, score, 1, 1e-6);
  }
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

// Two treatments: an ordinary funnel plot, whose centre does not change the test. So it is Egger's test of Standard mode with each study as a cluster
{
  const before = seed; let compared = 0;
  for (const type of Object.keys(NETWORK_INPUTS)) for (const k of [2, 3, 4, 10, 40]) for (let i = 0; i < 5; i++) {
    const data = networkArms(Array.from({ length: k }, (_, i) => shuffled(["A", "B"]).map(treatment => ({ study: `S${i}`, treatment, ...someArm(type) }))).flat(), type), n = networkMeta(data.studies), [first, second] = n.treatments, where = `two treatments, ${type}, k = ${k}, funnel`;
    const studies = data.studies.map(({ study, arms }) => ({ ...compute(TWO[type](...[first, second].map(name => arms.find(x => x.treatment === name))), type), cluster: study })), egger = eggerTest(studies), centre = networkComparison(n, 1, 0).est;
    for (const comparisons of CHOICES) {
      const f = networkFunnel(n, { comparisons }), { test } = f; wholeFunnel(where, f, n, data.studies);
      f.points.forEach((p, i) => { near(`${where}: x`, p.x, studies[i].yi - centre, p.se, 1e-6); near(`${where}: SE`, p.se, studies[i].se, p.se, 1e-9); });
      if (k < 3) { claim(`${where}: too few studies`, test.reason === "few_studies"); continue; }
      compared++; claim(`${where}: reason`, test.reason === null, test.reason);
      sameTest(where, test, { est: egger.robustInterceptSE * egger.robustInterceptZ, se: egger.robustInterceptSE, t: egger.robustInterceptZ, df: egger.robustInterceptDf, p: egger.robustInterceptP });
      near(`${where}: intercept without clusters`, test.est, egger.intercept, test.se, 1e-6); near(`${where}: the line`, test.slope, egger.slope - centre, networkComparison(n, 1, 0).se, 1e-6);
    }
  }
  claim("two treatments: tests compared with Egger's test", compared === 240, compared); seed = before;
}

// ---- Inconsistency: relations and results by hand ----
{
  const md = (study, treatment, mean, v) => ({ study, treatment, mean, sd: Math.sqrt(v), n: 1 }), net = (rows, opts) => { const m = networkMeta(networkArms(rows, "MD").studies, opts); return { ...m, tau2: 0, dist: "z" }; };
  const find = (m, inc, x, y) => from(inc, m.treatments.indexOf(x), m.treatments.indexOf(y));
  // A loop of three studies with two arms (Bucher et al. 1997). A − B: direct 1 (variance 1); A − C = 3 (variance 3) and B − C = −2 (variance 5), so indirect 5 (variance 8). Difference −4, variance 9
  const rows = [md("1", "A", 1, 0.5), md("1", "B", 0, 0.5), md("2", "C", 0, 2), md("2", "A", 3, 1), md("3", "B", 1, 4), md("3", "C", 3, 1)], bucher = net(rows, { method: "DL" }), inc = networkInconsistency(bucher);
  for (const [x, y, direct, vDirect, indirect] of [["A", "B", 1, 1, 5], ["A", "C", 3, 3, -1], ["C", "B", 2, 5, -2]]) for (const [p, q, sign] of [[x, y, 1], [y, x, -1]]) {
    const c = find(bucher, inc, p, q), at = `three studies in a loop, ${p} against ${q}`;
    claim(`${at}: a test`, c.reason === null && c.k === 1);
    for (const [f, want] of Object.entries({ direct: sign * direct, seDirect: Math.sqrt(vDirect), indirect: sign * indirect, seIndirect: Math.sqrt(9 - vDirect), diff: sign * (direct - indirect), seDiff: 3, stat: sign * Math.sign(direct - indirect) * 4 / 3, share: (9 - vDirect) / 9 })) near(`${at}: ${f}`, c[f], want, 1, 1e-12);
    near(`${at}: p`, c.pval, 0.1824224, 1, 1e-7);                           // R: 2*pnorm(-4/3)
  }
  near("three studies in a loop: Q between", inc.between.Q, 16 / 9, 1, 1e-12); claim("three studies in a loop: Q within", inc.within.Q === 0 && inc.within.reason === "one_study" && inc.random.tau2 === 0 && inc.random.Q === inc.between.Q);
  // The same loop if one study is far more precise than the others: still one test, although the indirect evidence is only 1e-12 of all evidence. Also if the precise study has a third arm
  const uneven = networkInconsistency(net([md("1", "A", 1, 5e-7), md("1", "B", 0, 5e-7), md("2", "C", 0, 2e5), md("2", "A", 3000, 3e5), md("3", "B", 1000, 3e5), md("3", "C", 0, 2e5)], { method: "DL" }));
  claim("a loop with one precise study", uneven.comparisons.every(c => c.reason === null)); for (const c of uneven.comparisons) near("a loop with one precise study: statistic", Math.abs(c.stat), 1999 / 1e3, 1, 1e-9);
  for (const [third, reason] of [["C", null], ["D", "no_indirect"]]) {              // D is in no other study: it says nothing about A and B
    const m = net([md("1", "A", 1, 5e-7), md("1", "B", 0, 5e-7), md("1", third, 5, 1e5), md("2", "C", 0, 2e5), md("2", "A", 3000, 3e5), md("3", "A", 2, 1), md("3", "B", 0, 1)], { method: "DL" });
    same(`a precise study with a third arm, ${third}`, find(m, networkInconsistency(m), "A", "B").reason, reason);
  }
  // p far in the tail, in the split and in the P-score: R's 2*pnorm(-z), 2*pt(-t, 4) and the halves of them
  for (const [dist, stat, p] of [["z", 8, 1.244192114854357e-15], ["z", 30, 9.813427854296374e-198], ["t", 1000, 5.999960000210015e-12]]) for (const sign of [1, -1]) {
    const far = { ...net([md("1", "A", 3 * sign * stat, 0.5), md("1", "B", 0, 0.5), md("2", "A", 0, 2), md("2", "C", 0, 2), md("3", "B", 0, 2), md("3", "C", 0, 2)], { method: "DL" }), dist, df: 4 };
    for (const c of networkInconsistency(far).comparisons) near(`p of a split, ${dist} = ${sign * stat}`, c.pval, p, p, 1e-9);
    const two = { ...net([md("1", "A", sign * stat, 0.5), md("1", "B", 0, 0.5)], {}), dist, df: 4 };
    for (const smallIsGood of [true, false]) { const { ranking } = networkRanking(two, smallIsGood), best = smallIsGood === (sign < 0) ? 0 : 1; same("the best of two treatments", ranking.map(x => x.treatment), [best, 1 - best]); near(`P-score of the worst, ${dist} = ${stat}`, ranking[1].score, p / 2, p / 2, 1e-9); }
  }

  // One loop of studies with two arms, however long: direct and indirect evidence of all its comparisons say the same, and so does the test between designs, at the same τ²
  for (let size = 3; size <= 7; size++) for (let i = 0; i < 6; i++) {
    const names = shuffled("ABCDEFG".slice(0, size).split("")), rows = names.flatMap((name, j) => Array.from({ length: 1 + Math.floor(3 * random()) }, (_, r) => shuffled([name, names[(j + 1) % size]]).map(treatment => ({ study: `${j}.${r}`, treatment, mean: 3 * random(), sd: 10 ** (random() * (i % 3)), n: 5 }))).flat());
    if (i > 2) rows.push(...["A", "Y"].map(treatment => ({ study: "a branch", treatment, mean: random(), sd: 1, n: 5 })));
    const m = networkMeta(networkArms(rows, "MD").studies), tau2 = networkInconsistency(m).random.tau2, inc = networkInconsistency({ ...m, tau2 }), loop = inc.comparisons.filter(c => c.k && !(i > 2 && m.treatments[c.a] === "Y" || m.treatments[c.b] === "Y")), where = `a loop of ${size}, ${i}`;
    claim(`${where}: tests`, loop.length === size && loop.every(c => c.reason === null) && inc.between.df === 1);
    for (const c of loop) { near(`${where}: p`, c.pval, inc.random.p, 1, 1e-9); near(`${where}: statistic`, c.stat ** 2, inc.random.Q, Math.max(1, inc.random.Q), 1e-9); near(`${where}: SE of the difference`, c.seDiff, loop[0].seDiff, c.seDiff, 1e-9); }
    if (i > 2) claim(`${where}: the branch`, inc.comparisons.filter(c => m.treatments[c.a] === "Y" || m.treatments[c.b] === "Y").every(c => c.reason === (c.k ? "one_design" : "no_direct")));
  }

  // The design ABC beside the loop CDE: netmeta tests the comparisons within ABC too, from nothing but the unequal weights of its studies
  const a = analyses.find(x => x.network === "triangle beside a loop" && x.measure === "MD"), m = networkMeta(networkArms(rowsOf(networks.find(n => n.name === a.network)), "MD").studies), split = networkInconsistency(m);
  for (const [x, y] of ["AB", "AC", "BC"]) { const c = find(m, split, x, y); claim(`a triangle beside a loop, ${x} against ${y}`, c.reason === "one_design" && c.k === 4 && NO_TEST.every(f => Number.isNaN(c[f])), JSON.stringify(c)); }
  for (const [x, y] of ["CD", "DE", "CE"]) { const c = find(m, split, x, y); claim(`a triangle beside a loop, ${x} against ${y}`, c.reason === null && c.pval > 0 && c.pval < 1); }
  near("a triangle beside a loop: netmeta's p for A against B", a.splits.netmetaP[0], 0.7219147, 1, 1e-6);

  // Any graph: a comparison is tested only if its block has more effects than it takes, see blockRule()
  let without = 0, withLoop = 0, connected = 0;
  for (let i = 0; i < 600; i++) {
    const t = 2 + Math.floor(7 * random()), names = "ABCDEFGH".slice(0, t).split(""), sets = Array.from({ length: Math.max(1, t - 2 + Math.floor(4 * random())) }, () => shuffled(names).slice(0, Math.min(t, 2 + Math.floor(3 * random() ** 2))));
    const rows = sets.flatMap((set, s) => set.map(treatment => ({ study: `${s}`, treatment, mean: random(), sd: 0.5 + random(), n: 5 }))), m = networkMeta(networkArms(rows, "MD").studies, { method: "DL" });
    if (m.error) { claim(`graph ${i}: separate parts`, m.parts.length > 1, m.error); continue; }
    connected++;
    const inc = networkInconsistency(m), designs = sets.map(set => set.map(x => m.treatments.indexOf(x)).sort((x, y) => x - y)), rule = blockRule([...new Map(designs.map(d => [d.join(), d])).values()], m.treatments.length);
    for (const c of inc.comparisons) if (c.k) { const tested = rule(c.a, c.b); tested ? withLoop++ : without++; claim(`graph ${i}, ${sets.map(x => x.join("")).join(" ")}: ${m.treatments[c.a]} against ${m.treatments[c.b]}`, (c.reason !== "one_design") === tested, c.reason); }
    claim(`graph ${i}: a test between designs only with a loop`, (inc.between.df > 0) === inc.comparisons.some(c => c.k && rule(c.a, c.b)) && inc.within.df + inc.between.df === m.df);
  }
  claim("graphs: with and without a loop", connected > 200 && without > 300 && withLoop > 1000, `${connected} ${without} ${withLoop}`);

  // Two treatments: everything is within the one design
  const pair = networkInconsistency(networkMeta(networkArms(rowsOf(networks.find(n => n.name === "two treatments")), "OR").studies));
  claim("two treatments", pair.between.df === 0 && pair.within.df === 6 && pair.comparisons.length === 1 && pair.comparisons[0].reason === "one_design" && Math.abs(pair.comparisons[0].share - 1) < 1e-12);
}

// ---- Ranking ----
{
  const md = (study, treatment, mean) => ({ study, treatment, mean, sd: 1, n: 10 }), { studies } = networkArms([md("1", "b", 2), md("1", "a", 1), md("1", "c", 2), md("1", "d", 0)], "MD"), m = networkMeta(studies);
  // b and c have the same data: in the order of the table, in both directions
  same("ranking, small is good", networkRanking(m, true).ranking.map(x => m.treatments[x.treatment]).join(""), "dabc"); same("ranking, large is good", networkRanking(m, false).ranking.map(x => m.treatments[x.treatment]).join(""), "bcad");
  // The same score, but for a rounding error
  const tie = { treatments: ["x", "y", "z"], est: [[0, 1e-16, 0], [-1e-16, 0, 0], [0, 0, 0]], se: [[0, 1, 1], [1, 0, 1], [1, 1, 0]], dist: "z", df: 1 };
  for (const smallIsGood of [true, false]) same("ties", networkRanking(tie, smallIsGood).ranking.map(x => x.treatment), [0, 1, 2]);
  // No direction, no ranking
  for (const direction of [undefined, null, "", "small", "true", 0, 1, NaN]) { const r = networkRanking(m, direction); claim(`ranking, ${direction}: an error`, typeof r.error === "string" && r.smallIsGood === null && r.ranking.length === 0, JSON.stringify(r)); }
}

// ---- Without a network there is no inconsistency and no ranking either ----
{
  const [good, parts] = ["Senn 2013", "two parts"].map(name => networkArms(rowsOf(networks.find(n => n.name === name)), "MD").studies), whole = networkInconsistency(networkMeta(good));
  for (const bad of [networkMeta(parts), networkMeta(good, { method: "HE" }), networkMeta([])]) {
    const inc = networkInconsistency(bad), r = networkRanking(bad, true), empty = x => Object.values(x).every(v => v === null || Number.isNaN(v));
    claim("inconsistency without a network", inc.error === bad.error && inc.comparisons.length === 0 && ["within", "between", "random"].every(f => empty(inc[f]) && Object.keys(inc[f]).sort().join() === Object.keys(whole[f]).sort().join()) && Object.keys(whole).every(f => f in inc), JSON.stringify(inc));
    const f = networkFunnel(bad), fine = networkFunnel(networkMeta(good));
    claim("funnel plot without a network", f.error === bad.error && !f.points.length && !f.comparisons.length && noNumbers(f.test) && f.test.reason === null && Object.values(f.counts).every(Number.isNaN) && ["test", "counts"].every(x => Object.keys(f[x]).join() === Object.keys(fine[x]).join()) && Object.keys(fine).every(x => x in f), JSON.stringify(f));
    claim("ranking without a network", r.error === bad.error && r.smallIsGood === true && r.ranking.length === 0, JSON.stringify(r));
  }
  for (const opts of [{ comparisons: "both" }, { comparisons: null }, { reference: -1 }, { reference: 10 }, { reference: 0.5 }, { reference: "plac" }, { reference: NaN }]) { const f = networkFunnel(networkMeta(good), opts); claim(`funnel plot with ${JSON.stringify(opts)}`, typeof f.error === "string" && !f.points.length && noNumbers(f.test), f.error); }
  claim("funnel plot: the reference does not count for all comparisons", networkFunnel(networkMeta(good), { comparisons: "all", reference: -1 }).reference === null);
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
  const { tauCI, I2CI } = networkMeta(loop), withML = networkMeta(loop, { method: "ML" });
  claim("an interval without convergence", [...tauCI, ...I2CI].every(Number.isNaN) && [...withML.tauCI, ...withML.I2CI].every(Number.isFinite), JSON.stringify([tauCI, I2CI, withML.tauCI]));
  for (const comparisons of CHOICES) wholeFunnel("funnel plot without convergence", networkFunnel(networkMeta(loop), { comparisons }), networkMeta(loop), loop);
  // Extreme numbers: a result or a reason
  for (const type of Object.keys(NETWORK_INPUTS)) for (const size of [1e-320, 1e-200, 1e-100, 1e-9, 1e9, 1e100, 1e200, 1e308]) for (const f of NETWORK_INPUTS[type]) {
    const rows = [["1", "A"], ["1", "B"], ["1", "C"], ["2", "A"], ["2", "B"], ["3", "B"], ["3", "C"], ["4", "A"], ["4", "C"]].map(([study, treatment], i) => { const arm = fineArm(type), first = NETWORK_INPUTS[type][0]; arm[first] += i % 3; return { study, treatment, ...arm, [f]: arm[f] * (i < 3 ? size : 1) }; });
    const x = networkArms(rows, type), m = x.error ? null : networkMeta(x.studies);
    claim(`${type}, ${f} × ${size}`, m === null || (m.error ? typeof m.error === "string" : [m.tau2, m.Q, m.Qp, m.I2, ...m.est.flat(), ...m.se.flat()].every(Number.isFinite)), JSON.stringify([x.leftOut, m?.error]));
    if (!m || m.error) continue;
    claim(`${type}, ${f} × ${size}: interval`, m.tauCI.every(Number.isNaN) || 0 <= m.tauCI[0] && m.tauCI[0] <= m.tauCI[1] && m.tauCI[1] < Infinity && m.I2CI.every(x => x >= 0 && x <= 100), JSON.stringify([m.tauCI, m.I2CI]));
    for (const comparisons of CHOICES) wholeFunnel(`${type}, ${f} × ${size}: funnel, ${comparisons}`, networkFunnel(m, { comparisons }), m, x.studies);
    const inc = networkInconsistency(m), { ranking } = networkRanking(m, true);
    claim(`${type}, ${f} × ${size}: inconsistency`, inc.error ? typeof inc.error === "string" : [inc.within.Q, inc.between.p, inc.random.tau2, inc.random.Q, inc.random.p].every(Number.isFinite) && inc.comparisons.every(c => c.reason === "extreme" || ["direct", "seDirect", "indirect", "seIndirect", "diff", "seDiff", "stat", "pval"].every(x => Number.isFinite(c[x]))), JSON.stringify(inc));
    claim(`${type}, ${f} × ${size}: ranking`, ranking.length === 3 && ranking.every(x => x.score >= 0 && x.score <= 1), JSON.stringify(ranking));
  }
}

// ================= REPORTED EFFECTS =================
const WHY = { "effect outside CI": "outside_ci", "SE and CI differ": "se_differs", "missing comparison": "missing_pair", "SEs contradict each other": "contradictory" };
const isRatio = type => NETWORK_RATIOS.includes(type), alphabetical = list => [...list].sort((x, y) => x < y ? -1 : 1);
// Rows turned round: treatment 2 against treatment 1. every: of all rows, or of about half of them
const turned = (rows, type, every = false) => rows.map(r => {
  const other = x => x === null || x === undefined ? x : isRatio(type) ? 1 / x : -x;
  return every || random() < 0.5 ? { ...r, treat1: r.treat2, treat2: r.treat1, effect: other(r.effect), ci_lo: other(r.ci_hi), ci_hi: other(r.ci_lo) } : r;
});
// Two results of networkContrasts() for the same studies in another order
function sameStudies(where, x, y, name = t => t, study = s => s) {
  const text = d => JSON.stringify([d.error === null, d.misfits, d.clamped, d.treatments].map(l => Array.isArray(l) ? alphabetical(l) : l)), renamed = { ...x, misfits: x.misfits.map(study), clamped: x.clamped.map(study), treatments: x.treatments.map(name) };
  same(`${where}: which studies`, text(y), text(renamed));
  same(`${where}: left out`, alphabetical(y.leftOut.map(l => JSON.stringify([l.study, l.reason, l.missing?.length]))), alphabetical(x.leftOut.map(l => JSON.stringify([study(l.study), l.reason, l.missing?.length]))));
  for (const s of x.studies) { const other = y.studies.find(o => o.study === study(s.study)); near(`${where}, ${s.study}: misfit`, other?.misfit, s.misfit, 1, 1e-9); claim(`${where}, ${s.study}: route`, other?.route === s.route); }
}

// ---- Against R: what is read, which studies are left out and why, effects, covariances and misfit of every study, then the network as for arm data ----
let used = 0, multi = 0;
for (const c of contrasts) {
  const where = `reported effects: ${c.name}, ${c.measure}`, rows = freeze(rowsOf(c)), data = freeze(networkContrasts(rows, c.measure)), names = c.treatments;
  claim(`${where}: error`, data.error === null && data.data === "effects" && data.type === c.measure && !data.duplicates.length && !data.clamped.length, data.error);
  if (data.studies.length === c.studies.length) complete(where, c, data.studies);
  claim(`${where}, reference: rows`, c.input.yi.length === rows.length && c.input.sei.length === rows.length && data.rows.length === rows.length && c.studies.length + c.leftOut.length === new Set(rows.map(r => r.study)).size);
  data.rows.forEach((r, i) => {
    const at = `${where}, row ${i}`, sei = c.input.sei[i], both = rows[i].se !== null && rows[i].ci_lo !== null, study = c.studies.find(s => s.study === r.study);
    claim(`${at}: read`, r.row === i && !Object.keys(r.errors).length && r.source === (rows[i].se === null ? "ci" : "se") && Number.isNaN(r.seCI) === (rows[i].ci_lo === null) && (both || rows[i].se !== null || r.seCI === r.sei), JSON.stringify(r));
    near(`${at}: effect`, r.yi, c.input.yi[i], sei, 1e-9); near(`${at}: SE`, r.sei, sei, sei, 1e-9);
    claim(`${at}: used`, r.used === !!study && [r.vi, r.fitted, r.misfit].every(x => Number.isNaN(x) !== r.used), JSON.stringify(r));
    if (!study) return;
    const [p, q] = [r.treat1, r.treat2].map(t => study.effects[study.arms.indexOf(names.indexOf(t))]);
    near(`${at}: variance`, r.vi, sei ** 2, sei ** 2, 1e-9); near(`${at}: fitted effect`, r.fitted, p - q, sei, 1e-9); near(`${at}: misfit`, r.misfit, Math.abs(c.input.yi[i] - (p - q)) / sei, 1, 1e-9);
  });
  const ofRule = (at, got, want, scale) => { if (want.lambda === null) claim(`${at}: no lambda`, Number.isNaN(got.lambda), got.lambda); else near(`${at}: lambda`, got.lambda, want.lambda, 1, 1e-9);
    near(`${at}: eigen`, got.eigen, want.eigen, 1, 1e-9); claim(`${at}: arm variances`, got.armVar.length === want.armVar.length); want.armVar.forEach((v, i) => near(`${at}: arm variance ${i}`, got.armVar[i], v, scale, 1e-9)); };
  const largest = study => Math.max(...c.input.sei.filter((_, i) => rows[i].study === study)) ** 2;
  same(`${where}: left out, and why`, data.leftOut.map(l => [l.study, l.reason, l.rows, l.missing, l.arms]), c.leftOut.map(l => [l.study, WHY[l.why], l.rows, l.missing, l.arms]));
  c.leftOut.forEach((l, i) => { if (l.rule) ofRule(`${where}, ${l.study}`, data.leftOut[i].rule, l.rule, largest(l.study)); });
  same(`${where}: studies and their arms`, data.studies.map(s => [s.study, s.arms.map(a => a.treatment), s.route]), c.studies.map(s => [s.study, s.arms.map(i => names[i]), s.route ?? null]));
  if (data.studies.length !== c.studies.length) continue;                     // said above
  c.studies.forEach((s, i) => {
    const got = data.studies[i], at = `${where}, ${s.study}`, { yi, V } = studyContrasts(got), se = Math.sqrt(largest(s.study));
    used++; multi += s.arms.length > 2;
    s.effects.forEach((y, a) => near(`${at}: effect of arm ${a}`, got.arms[a].yi, y, Math.min(...s.V.map((row, j) => Math.sqrt(row[j]))), 1e-9));
    s.yi.forEach((y, a) => { near(`${at}: yi`, yi[a], y, Math.sqrt(s.V[a][a]), 1e-9); s.V[a].forEach((x, b) => near(`${at}: V[${a}][${b}]`, V[a][b], x, Math.sqrt(s.V[a][a] * s.V[b][b]), 1e-9)); });
    claim(`${at}: size of V`, V.length === s.V.length && yi.length === s.yi.length && s.arms.length === V.length + 1);
    near(`${at}: misfit`, got.misfit, s.misfit, 1, 1e-9); claim(`${at}: the misfit is that of its rows`, got.misfit === Math.max(...got.rows.map(r => r.misfit)) && got.rows.every(r => r.study === s.study) && (s.arms.length > 2 || got.misfit === 0));
    if (s.rule) ofRule(at, got.rule, s.rule, se ** 2); else claim(`${at}: no rule`, got.rule === null);
  });
  same(`${where}: studies to check`, data.misfits, c.studies.filter(s => s.misfit > 0.15).map(s => s.study));
  same(`${where}: treatments`, [data.treatments, alphabetical(data.treatments)], [c.order.map(i => names[i]), names]);
  same(`${where}: treatments left out`, data.treatmentsLeftOut, [...new Set(rows.flatMap(r => [r.treat1, r.treat2]))].filter(t => !names.includes(t)));
  againstR(where, c, data);

  // The order of the rows, their direction and the names do not matter
  const other = new Map(shuffled([...new Set(rows.flatMap(r => [r.treat1, r.treat2]))]).map((t, i) => [t, ["constructor", "__proto__", "toString", "2", "1", "a, b"][i] ?? `T${i}`]));
  for (const [what, changed, name, study] of [["other order", shuffled(rows)], ["reversed", [...rows].reverse()], ["other directions", turned(rows, c.measure)], ["all turned round", turned(rows, c.measure, true)], ["other order and directions", shuffled(turned(rows, c.measure))],
    ["other names", shuffled(rows).map(r => ({ ...r, study: `hasOwnProperty ${r.study}`, treat1: other.get(r.treat1), treat2: other.get(r.treat2) })), t => other.get(t), s => `hasOwnProperty ${s}`]]) {
    const d = networkContrasts(changed, c.measure);
    sameStudies(`${where}, ${what}`, data, d, name, study);
    for (const method of ["REML", "DL"]) sameResult(`${where}, ${method}, ${what}`, data, d, name, { method });
  }
}
claim("reported effects: networks and studies compared with R", contrasts.length === 29 && compared === 104 + 27 && used > 350 && multi > 60, `${contrasts.length} ${compared} ${used} ${multi}`);

// The reasons for no test that no other network has. From the rows, because the SEs from equal CIs are only equal but for rounding errors
for (const c of funnelCases) { const data = networkContrasts(rowsOf(c), c.measure), where = `funnel plot: ${c.name}`; claim(`${where}: error`, !data.error && !data.leftOut.length); againstFunnel(where, c, data); funnelRelations(where, data.studies); }
claim("funnel plots compared with R", funnelCases.length === 9 && funnels.points > 4500 && funnels.turned > 2000 && funnels.tests === 231 && funnels.multi > 100
  && funnels.few_studies === 20 && funnels.all_zero === 8 && funnels.one_difference === 6 && funnels.equal_se === 4 && funnels.undetermined === 4 && funnels.uninformative === 5 && funnels.no_variance === 2, JSON.stringify(funnels));
// Is there a test exactly where other effects, with the same SEs and τ², would give another |t|? In small networks with few different SEs this is often not so; with SEs that all differ it always
// is, but for one difference (0.2 and 0.3: some SEs per study, or one per comparison). |t| is calculated here for the points of the plot with other effects
{
  const before = seed, seen = { tests: 0, uninformative: 0, ordinary: 0 };
  const tOf = points => { const { intercept, slope } = eggerTest(points.map(p => ({ yi: p.x, se: p.se }))); return Math.abs(robustWlsResult(points.map(p => [1, 1 / p.se]), points.map(() => 1), points.map(p => p.x / p.se), [intercept, slope], points.map(p => `${p.study}`)).robustZ[0]); };
  for (let i = 0; i < 900; i++) {
    const names = ["A", "B", "C", "D"].slice(0, 2 + Math.floor(3 * random())), few = i % 3 > 0, one = () => few ? [0.2, 0.3][Math.floor(2 * random())] : 0.2 + 0.1 * random(), rows = [], fixed = new Map();
    const ofPair = (a, b) => { const pair = [a, b].sort().join(); if (!fixed.has(pair)) fixed.set(pair, one()); return fixed.get(pair); };     // the same SE in every study
    for (let study = 0; study < 3 + i % 4; study++) {
      const set = shuffled(names).slice(0, 2 + Math.floor((names.length - 1) * random())), y = set.map(random), equal = few && random() < 0.6 && one();
      set.forEach((treat1, p) => set.slice(p + 1).forEach((treat2, q) => rows.push({ study: `${study}`, treat1, treat2, effect: y[p] - y[p + 1 + q], se: i % 3 === 2 ? ofPair(treat1, treat2) : equal || one() })));
    }
    const m = networkMeta(networkContrasts(rows, "MD").studies);
    if (!m.error) for (const comparisons of CHOICES) {
      const { reason } = networkFunnel(m, { comparisons }).test;
      if (reason !== null && reason !== "uninformative") continue;
      const others = [0, 1, 2].map(() => tOf(networkFunnel({ ...m, blocks: m.blocks.map(b => ({ ...b, arms: b.arms.map(arm => ({ ...arm, yi: random() })) })) }, { comparisons }).points)), change = Math.max(...others) - Math.min(...others);
      claim(`does the test depend on the effects? Network ${i}, ${comparisons}`, reason ? few && change < 1e-9 * Math.max(1, ...others) : change > 1e-3, `${reason} ${others}`);
      seen[reason ?? (few ? "tests" : "ordinary")]++;
    }
  }
  claim("tests that depend on the effects, and tests that would not", seen.tests > 100 && seen.uninformative > 20 && seen.ordinary > 100, JSON.stringify(seen)); seed = before;
}
// Identical differences between large means: what the subtraction leaves is not a point beside 0
for (const se of [1e-2, 1e-3, 1.5e-4]) for (const [size, digits] of [[1, 1], [1000, 1], [1e6, 1]]) {
  const rows = [0.1, 0.3, 0.7, 0.9, 1.3].flatMap((x, i) => [["A", size + x], ["B", size + x + 0.3]].map(([treatment, mean]) => ({ study: `${i}`, treatment, mean: +mean.toFixed(digits), sd: se * (1 + i % 3), n: 2 })));
  same(`identical effects, means of ${size}, SE ${se}`, networkFunnel(networkMeta(networkArms(rows, "MD").studies)).test.reason, "all_zero");
}
// One difference: only the comparisons of the plot count, and as soon as one of them has another study there is a test
{
  const row = (study, treat1, treat2, effect, se) => ({ study, treat1, treat2, effect, se }), rows = [row("1", "A", "B", 0.1, 0.2), row("2", "B", "A", 0.9, 0.3), row("3", "C", "A", 0.4, 0.25), row("4", "C", "B", 0.3, 0.4)], of = (more, opts) => networkFunnel(networkMeta(networkContrasts([...rows, ...more], "MD").studies), opts).test.reason;
  same("one difference", [of([]), of([], { comparisons: "all" }), of([row("5", "C", "B", 0.8, 0.35)]), of([row("5", "C", "B", 0.8, 0.35)], { comparisons: "all" }), of([row("5", "B", "A", 0.4, 0.35)])], ["one_difference", "one_difference", "one_difference", null, null]);
}

// ---- Arm data entered as effects, with all digits: the results of the arm data. For SMD the variances of the pairs are not sums of variances of arms ----
// from: rows of effects from the studies of networkArms(), or of networkContrasts()
const asEffects = (studies, type, form = "se") => studies.flatMap(s => s.arms.flatMap((p, i) => s.arms.slice(i + 1).map(q => {
  const [a, b] = random() < 0.5 ? [p, q] : [q, p], y = a.yi - b.yi, se = Math.sqrt(a.vi + b.vi + s.shared * y ** 2), scale = isRatio(type) ? Math.exp : x => x, ci = [y - 1.959963984540054 * se, y + 1.959963984540054 * se].map(scale);
  return { study: s.study, treat1: a.treatment, treat2: b.treatment, effect: scale(y), ...(form === "se" ? { se } : { ci_lo: ci[0], ci_hi: ci[1], ...(form === "both" ? { se } : {}) }) };
})));
{
  const seen = {};
  analyses.forEach((a, i) => {
    const where = `${a.network}, ${a.measure}, as effects`, data = networkArms(rowsOf(networks.find(n => n.name === a.network)), a.measure), form = ["se", "ci", "both"][i % 3], rows = shuffled(asEffects(data.studies, a.measure, form)), effects = networkContrasts(rows, a.measure);
    claim(`${where}: every study is used`, effects.error === null && effects.studies.length === data.studies.length && !effects.misfits.length && effects.studies.every(s => s.misfit < 1e-6), JSON.stringify(effects.leftOut));
    seen[a.measure] = (seen[a.measure] ?? 0) + effects.studies.filter(s => s.arms.length > 2).length;
    for (const method of ["REML", "DL"]) sameResult(`${where}, ${method}`, data, effects, undefined, { method });
    // A hazard ratio is calculated as any other ratio
    if (a.measure === "OR") sameResult(`${where}, HR`, effects, networkContrasts(rows, "HR"));
  });
  claim("arm data as effects: multi-arm studies of every measure", Object.keys(NETWORK_INPUTS).every(type => seen[type] > 10), JSON.stringify(seen));
}
for (const type of NETWORK_EFFECTS) {                                          // the scale of each measure
  const rows = [["1", "A", "B"], ["2", "B", "C"], ["3", "A", "C"]].map(([study, treat1, treat2]) => ({ study, treat1, treat2, effect: 0.5, ci_lo: 0.25, ci_hi: 1 })), r = networkContrasts(rows, type).rows[0];
  near(`${type}: effect`, r.yi, isRatio(type) ? -0.6931471805599453 : 0.5, 1, 1e-15); near(`${type}: SE`, r.sei, isRatio(type) ? 0.3536530192 : 0.1913300463, 1, 1e-9);     // R: log(4)/(2*qnorm(.975)) and .75/(2*qnorm(.975))
}
same("the measures for reported effects", [alphabetical(NETWORK_EFFECTS), alphabetical(NETWORK_RATIOS)], [["HR", "IRR", "MD", "OR", "RD", "RR", "SMD"], ["HR", "IRR", "OR", "RR"]]);
claim("no hazard ratios from arm data", !("HR" in NETWORK_INPUTS));

// ---- Rows with an error, pairs reported twice, and no network ----
{
  const row = (study, treat1, treat2, effect, se, ci_lo, ci_hi) => ({ study, treat1, treat2, effect, se, ci_lo, ci_hi }), base = [row("1", "A", "B", 0.8, 0.2), row("2", "B", "C", 1.1, 0.2), row("3", "A", "C", 0.7, 0.3)];
  const empty = NaN, any = NETWORK_EFFECTS, ratios = NETWORK_RATIOS, differences = NETWORK_EFFECTS.filter(type => !isRatio(type));
  const WRONG = [
    ["no treatment 1", any, row("4", " ", "B", 1, 0.2), ["treat1"]], ["no treatment 2", any, row("4", "A", null, 1, 0.2), ["treat2"]], ["no treatments", any, row("4", undefined, "", 1, 0.2), ["treat1", "treat2"]], ["the same treatment", any, row("4", "A", "A", 1, 0.2), ["treat2"]],
    ["no effect", any, row("4", "A", "B", empty, 0.2), ["effect"], /missing/], ["no effect, null", any, row("4", "A", "B", null, 0.2, 0.5, 2), ["effect"], /missing/], ["an effect that is a text", any, row("4", "A", "B", "1", 0.2), ["effect"], /numeric/], ["an infinite effect", any, row("4", "A", "B", Infinity, 0.2), ["effect"], /numeric/],
    ["effect 0", ratios, row("4", "A", "B", 0, 0.2), ["effect"], /> 0/], ["a negative effect", ratios, row("4", "A", "B", -1, 0.2), ["effect"], /> 0/], ["effect 0", differences, row("4", "A", "B", 0, 0.2), []], ["a negative effect", differences, row("4", "A", "B", -1, 0.2), []],
    ["CI from 0", ratios, row("4", "A", "B", 1, empty, 0, 2), ["ci_lo"], /> 0/], ["CI from 0, with an SE", ratios, row("4", "A", "B", 1, 0.2, 0, 2), ["ci_lo"], /> 0/], ["CI below 0", ratios, row("4", "A", "B", 1, empty, -2, -1), ["ci_hi", "ci_lo"], /> 0/], ["CI from below 0", differences, row("4", "A", "B", 0.5, empty, -1, 2), []],
    ["only the lower limit", any, row("4", "A", "B", 1, empty, 0.5, empty), ["ci_hi"], /missing/], ["only the upper limit", any, row("4", "A", "B", 1, null, undefined, 2), ["ci_lo"], /missing/], ["only the upper limit, with an SE", any, row("4", "A", "B", 1, 0.2, empty, 1.5), ["ci_lo"], /missing/],
    ["neither CI nor SE", any, row("4", "A", "B", 1), ["se"], /CI or an SE/], ["SE 0", any, row("4", "A", "B", 1, 0), ["se"], /> 0/], ["a negative SE", any, row("4", "A", "B", 1, -0.2), ["se"], /> 0/], ["SE 0, with a CI", any, row("4", "A", "B", 1, 0, 0.5, 2), ["se"], /> 0/], ["an infinite SE", any, row("4", "A", "B", 1, Infinity), ["se"], /numeric/],
    ["a CI the wrong way round", any, row("4", "A", "B", 1, empty, 2, 0.5), ["ci_lo"], /below/], ["a CI without width", any, row("4", "A", "B", 1, 0.2, 1, 1), ["ci_lo"], /below/], ["an infinite limit", any, row("4", "A", "B", 1, 0.2, 0.5, Infinity), ["ci_hi"], /numeric/],
    ["everything", ratios, row("4", "A", "B", -1, 0, 0, -2), ["ci_hi", "ci_lo", "effect", "se"]],
  ];
  for (const [what, types, bad, fields, text = /./] of WRONG) for (const type of types) {
    // The study has a second row without a fault: it is left out as a whole. That reason comes before the others: a pair is missing too, and one effect is outside its CI
    const where = `a row with an error, ${what}, ${type}`, d = networkContrasts([...base, bad, row("4", "B", "C", 3, empty, 1, 2)], type), r = d.rows[3];
    same(`${where}: which fields`, Object.keys(r.errors).sort(), fields);
    claim(`${where}: the message`, Object.values(r.errors).every(m => text.test(m)), JSON.stringify(r.errors));
    claim(`${where}: the other row`, !Object.keys(d.rows[4].errors).length && !d.rows[4].used);
    same(`${where}: left out`, d.leftOut, [fields.length ? { study: "4", reason: "bad_row", rows: [3] } : { study: "4", reason: "outside_ci", rows: [4] }]);
    claim(`${where}: numbers`, !r.used && [r.vi, r.fitted, r.misfit].every(Number.isNaN) && (!fields.length || [r.yi, r.sei, r.seCI].every(Number.isNaN) && r.source === null), JSON.stringify(r));
    sameResult(where, networkContrasts(base, type), d);
  }
  const anonymous = networkContrasts([...base, row("", "A", "D", 1, 0.2), row(null, "A", "B", 1, 0.2)], "HR");
  claim("a row without a study", anonymous.rows.slice(3).every(r => Object.keys(r.errors).join() === "study") && !anonymous.leftOut.length && anonymous.treatmentsLeftOut.join() === "D"); sameResult("a row without a study", networkContrasts(base, "HR"), anonymous);

  // The order of the reasons: each study has the faults from one reason on. And a study whose only fault is the last one
  const four = (study, se, effect = 1) => [["A", "B"], ["A", "C"], ["A", "D"], ["B", "C"], ["B", "D"], ["C", "D"]].map(([a, b], i) => row(study, a, b, effect, se[i])), square = [1, 1.41, 1, 1, 1.41, 1];
  const order = networkContrasts([...base, ...four("contradictory", square, 1e200), ...four("extreme", Array(6).fill(1), 1e200), row("SE", "A", "B", 1, 0.2, 0.5, 2), row("SE", "B", "C", 1, 0.2), row("missing", "A", "B", 1e200, 0.2), row("missing", "B", "C", 1, 0.2), row("SE, extreme", "A", "B", 1, 1e200)], "MD");
  same("the order of the reasons", order.leftOut.map(l => [l.study, l.reason]), [["contradictory", "contradictory"], ["extreme", "extreme"], ["SE", "se_differs"], ["missing", "missing_pair"], ["SE, extreme", "extreme"]]);
  same("extreme: which rows", [order.leftOut[1].rows, order.leftOut[4].rows], [[9, 10, 11, 12, 13, 14], [19]]);
  // The effect at a limit of its CI is not outside
  for (const effect of [0.5, 2]) same(`an effect at a limit, ${effect}`, networkContrasts([row("1", "A", "B", effect, empty, 0.5, 2)], "HR").leftOut, []);
  // 10%: relative to the SE as typed. CI ±0.2·1.96, so the SE from it is 0.2
  for (const [se, ok] of [[0.1819, true], [0.1817, false], [0.2221, true], [0.2223, false]]) same(`SE ${se} with a CI that gives 0.2`, networkContrasts([row("1", "A", "B", 0, se, -0.3919927969, 0.3919927969)], "MD").leftOut.map(l => l.reason), ok ? [] : ["se_differs"]);

  // The same pair twice, in either direction, also if one of the rows has an error: no network
  for (const [what, second] of [["the same direction", row("2", "B", "C", 1.2, 0.2)], ["the other direction", row("2", "C", "B", 0.9, 0.2)], ["with an error", row("2", "C", "B", empty, empty)]]) for (const type of any) {
    const d = networkContrasts([...base, second], type);
    claim(`a pair twice, ${what}, ${type}`, d.error?.includes('Study "2"') && d.error.includes('"B"') && d.error.includes('"C"') && !d.studies.length && !d.treatments.length, d.error); same(`a pair twice, ${what}, ${type}: which`, d.duplicates, [{ study: "2", treat1: "B", treat2: "C", rows: [1, 3] }]);
  }
  claim("a pair twice in different studies", networkContrasts([...base, row("4", "A", "B", 1, 0.2)], "HR").error === null); claim("names that look like the same pair", networkContrasts([...base, row("4", "a", "b,c", 1, 0.2), row("4", "a,b", "c", 1, 0.2)], "HR").duplicates.length === 0);
  claim("a treatment against itself, twice", networkContrasts([...base, row("4", "A", "A", 1, 0.2), row("4", "A", "A", 1, 0.2)], "HR").leftOut[0].reason === "bad_row");

  // No network at all. An error has the same fields
  const none = [["no rows", networkContrasts([], "HR"), "at least two treatments"], ["one pair missing", networkContrasts([row("1", "A", "B", 1, 0.2), row("1", "B", "C", 1, 0.2)], "HR"), "every pair"], ["only errors", networkContrasts([row("1", "A", "B", 1)], "HR"), "every pair"],
    ["another measure", networkContrasts(base, "GOR"), 'got "GOR"'], ["a name of Object", networkContrasts(base, "constructor"), 'got "constructor"']];
  for (const [what, d, text] of none) { claim(`reported effects, ${what}: the reason`, d.error?.includes(text), d.error); claim(`reported effects, ${what}: networkMeta()`, typeof networkMeta(d.studies).error === "string"); same(`reported effects, ${what}: fields`, Object.keys(d).sort(), Object.keys(networkContrasts(base, "HR")).sort()); }
  claim("the fields of arm data", Object.keys(networkArms([], "OR")).every(f => f === "arms" || f in none[0][1]));
  const [s] = networkContrasts(base, "HR").studies;
  for (const v of [0, -1, NaN, Infinity]) claim(`networkMeta() with a variance of ${v}`, networkMeta([{ ...s, variances: [[0, v], [v, 0]] }]).error?.includes('Study "1"'));

  // ---- Variances below 1e-8, and numbers at the limits ----
  const three = (study, ...se) => [["A", "B"], ["A", "C"], ["B", "C"]].map(([a, b], i) => row(study, a, b, [0.1, 0.3, 0.2][i], se[i]));
  const tiny = networkContrasts([row("two", "A", "B", 1, 1e-6), ...three("three", 3e-5, 4e-5, 5e-5), ...three("large", 1, 1, 1), row("zero", "A", "B", 1, 1e-200)], "MD"), [two, small, large, zero] = tiny.studies;
  same("a tiny variance: which studies", tiny.clamped, ["two", "three", "zero"]); claim("a tiny variance: the studies", [two, small, zero].every(x => x.clamped) && !large.clamped);
  for (const x of [two, zero]) near(`a tiny variance, ${x.study}`, studyContrasts(x).V[0][0], MIN_VAR, MIN_VAR, 1e-12);
  // SEs of 3, 4 and 5 (times 1e-5): the variances 9, 16 and 25 (times 1e-10) all get 91. The rule sees them as typed: a right angle, so the arm A has the variance 0
  for (const [p, q, v] of [[0, 1, 100], [0, 2, 107], [1, 2, 116]]) near(`a tiny variance, three arms, ${p} ${q}`, small.variances[p][q], v * 1e-10, 1e-8, 1e-12);
  same("a tiny variance, three arms: the rule", small.route, "B"); near("a tiny variance, three arms: the arm variance", small.rule.armVar[0], 0, 25e-10, 1e-12);
  same("a tiny variance: the rows", small.rows.map(r => [r.sei, r.vi === small.variances[small.arms.findIndex(a => a.treatment === r.treat1)][small.arms.findIndex(a => a.treatment === r.treat2)]]), [[3e-5, true], [4e-5, true], [5e-5, true]]);
  // The same as arm data in which every arm gets the half
  const arm = (study, treatment, mean, v) => ({ study, treatment, mean, sd: Math.sqrt(v), n: 1 }), tinyArms = networkArms([arm("1", "A", 0, 1e-10), arm("1", "B", 1e-4, 2e-10), arm("1", "C", 3e-4, 5e-9), arm("2", "A", 0, 1e-8), arm("2", "C", 1e-4, 1e-8)], "MD");
  const tinyEffects = networkContrasts([row("1", "B", "A", 1e-4, Math.sqrt(3e-10)), row("1", "C", "A", 3e-4, Math.sqrt(5.1e-9)), row("1", "C", "B", 2e-4, Math.sqrt(5.2e-9)), row("2", "C", "A", 1e-4, Math.sqrt(2e-8))], "MD");
  same("tiny variances as arm data", [tinyArms.clamped, tinyEffects.clamped], [["1"], ["1"]]); sameResult("tiny variances as arm data", tinyArms, tinyEffects);

  // The rule does not depend on the unit. SEs and effects times any power of 10
  for (const c of contrasts.filter(c => /limits of the rule/.test(c.name))) for (const unit of [1e-120, 1e-3, 1e3, 1e120]) {
    const rows = rowsOf(c), d = networkContrasts(rows.map(r => ({ ...r, effect: unit * r.effect, se: unit * r.se })), c.measure), x = networkContrasts(rows, c.measure);
    same(`${c.name}, times ${unit}`, [d.studies.map(s => [s.study, s.route]), d.leftOut.map(l => [l.study, l.reason])], [x.studies.map(s => [s.study, s.route]), x.leftOut.map(l => [l.study, l.reason])]);
  }
  // A misfit of exactly 0.15 is not above it, in any order of the rows: one of six effects is off by 0.3, half of which stays, with an SE of 1
  for (let i = 0; i < 40; i++) for (const [off, check] of [[0.3, false], [0.301, true]]) {
    const y = [0.7, 0.1, 0.4, -0.2], d = networkContrasts(shuffled(turned([[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(([p, q], j) => row("1", "ABCD"[p], "ABCD"[q], y[p] - y[q] + (j ? 0 : off), 1)), "MD")), "MD");
    near(`a misfit at its limit, ${off}`, d.studies[0].misfit, off / 2, 1, 1e-12); same(`a misfit at its limit, ${off}: to be checked`, d.misfits, check ? ["1"] : []);
  }
  // Extreme numbers: a result or a reason
  for (const type of any) for (const size of [1e-320, 1e-200, 1e-100, 1e-9, 1e9, 1e100, 1e200, 1e307]) for (const f of ["effect", "se", "ci"]) for (const arms of [2, 3]) {
    const rows = [...(arms === 2 ? [["1", "A", "B"]] : [["1", "A", "B"], ["1", "A", "C"], ["1", "B", "C"]]), ["2", "A", "B"], ["3", "B", "C"], ["4", "A", "C"]].map(([study, treat1, treat2], i) => {
      const times = study === "1" ? size : 1, effect = 1 + i % 3; return { study, treat1, treat2, effect: f === "se" ? effect : effect * times, ...(f === "ci" ? isRatio(type) ? { ci_lo: 0.5 * effect * times, ci_hi: 2 * effect * times } : { ci_lo: (effect - 1) * times, ci_hi: (effect + 1) * times } : { se: f === "se" ? times : 1 }) }; });
    const d = networkContrasts(rows, type), m = networkMeta(d.studies), where = `reported effects, ${type}, ${f} × ${size}, ${arms} arms`;
    claim(where, !d.error && (m.error ? typeof m.error === "string" : [m.tau2, m.Q, m.Qp, m.I2, ...m.est.flat(), ...m.se.flat()].every(Number.isFinite)), JSON.stringify([d.leftOut, m.error]));
    claim(`${where}: studies`, d.leftOut.every(l => l.reason === "extreme") && d.studies.every(s => Number.isFinite(s.misfit) && s.variances.flat().every(Number.isFinite)), JSON.stringify(d.leftOut));
    if (m.error) continue;
    for (const comparisons of CHOICES) wholeFunnel(`${where}: funnel, ${comparisons}`, networkFunnel(m, { comparisons }), m, d.studies);
    const inc = networkInconsistency(m); claim(`${where}: inconsistency`, inc.error ? typeof inc.error === "string" : inc.comparisons.every(c => c.reason === "extreme" || ["direct", "seDirect", "indirect", "seIndirect", "diff", "seDiff", "stat", "pval"].every(x => Number.isFinite(c[x]))), JSON.stringify(inc));
  }

  // ---- The run without a page ----
  const run = runNetworkHeadless(base, "HR", { data: "effects", smallIsGood: true, reference: "B" }), res = networkMeta(networkContrasts(base, "HR").studies);
  claim("runNetworkHeadless() with effects", run.data === "effects" && run.measure === "HR" && run.reference === 1 && run.arms.data === "effects" && run.ranking.ranking.length === 3); same("runNetworkHeadless() with effects: numbers", [run.res.est, run.res.se, run.inconsistency], [res.est, res.se, networkInconsistency(res)]);
  same("runNetworkHeadless(): funnel plot", [run.funnel, runNetworkHeadless(base, "HR", { data: "effects", comparisons: "all" }).funnel], [networkFunnel(res, { reference: 1 }), networkFunnel(res, { comparisons: "all" })]);
  claim("runNetworkHeadless() with an error", /got "GOR"/.test(runNetworkHeadless(base, "GOR", { data: "effects" }).error) && /got "rows"/.test(runNetworkHeadless(base, "HR", { data: "rows" }).error) && /got "HR"/.test(runNetworkHeadless(base, "HR").error));
  const arms = rowsOf(networks.find(n => n.name === "Senn 2013")); claim("runNetworkHeadless() with arms, the default", runNetworkHeadless(arms, "MD").data === "arms"); same("runNetworkHeadless() with arms", runNetworkHeadless(arms, "MD", { data: "arms" }), runNetworkHeadless(arms, "MD"));
}

console.log(failed ? `→ FAIL: ${failed} of ${checks} checks of network meta-analysis failed` : `✅ Network meta-analysis: ${checks} comparisons with netmeta and metafor, and relations, agree`);
process.exit(failed ? 1 : 0);
