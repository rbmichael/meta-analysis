// =============================================================================
// run-network-studies.mjs — where the results of a network come from: the contribution of each study, what each design says about inconsistency, what changes without
// each study, and the probabilities of the ranks
//
//   node js/tests/harness/run-network-studies.mjs [1|2|3]     1: against R (about 5 s), 2: random networks of arm data, against exact numbers and in other forms (about 10 s), 3: reported effects, SMD, two
//                                                             treatments and special cases (about 6 s), none: all. Also part of run_tests.mjs
//
// Reference values: js/tests/crosscheck_network_studies.json, written by scripts/crosscheck_network_studies.R; its `about` says what the fields mean. The results of the networks
// themselves are compared in run-network.mjs, and the printed numbers of Riley et al. (2018) and Krahn et al. (2013) in run-published.mjs.
// =============================================================================
import { readFileSync } from "node:fs";
import { networkArms, networkContrasts, networkMeta, networkInconsistency, networkContributions, networkDesigns, networkLeaveOneOut, networkRanks, networkRanking, networkWork, compute, meta, leaveOneOut } from "../../stats/analysis.js";

const read = name => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"));
const known = read("crosscheck_network.json"), { networks, cases } = read("crosscheck_network_studies.json");
const PART = process.argv[2], is = part => !PART || PART === part;
let checks = 0, failed = 0, shown = 0;
function claim(where, ok, got = "") {
  checks++;
  if (ok) return;
  failed++;
  if (shown++ < 40) console.log(`❌ ${where} ${got}`);
}
// Within `tol`; a number that is missing is never near. kind: what the largest difference is reported for
const worst = {};
function near(where, got, want, tol, kind) {
  const off = Math.abs(got - want);
  if (kind) worst[kind] = Math.max(worst[kind] ?? 0, off);
  claim(where, Number.isFinite(want) && off <= tol, `: app ${got}, expected ${want}`);
}
const same = (where, got, want) => claim(where, JSON.stringify(got) === JSON.stringify(want), `: app ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
const upTo = n => Array.from({ length: n }, (_, i) => i), sum = list => list.reduce((s, x) => s + x, 0), sorted = list => [...list].sort((x, y) => x - y);
const freeze = x => { if (x && typeof x === "object") { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
const rowsOf = ({ rows }) => rows.study.map((_, i) => Object.fromEntries(Object.keys(rows).map(f => [f, rows[f][i]])));
let seed = 5;
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const shuffled = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// The limits. Q relative to the larger of 1 and Q
const SHARE = 1e-6, SUM = 1e-8, Q = 1e-9, Q_UNEVEN = 1e-7;
// Leave-one-out: change, in SEs of the full network, τ² and SE, relative, and I², in points: a τ² that is wrong by 1e-5 changes it by up to 0.00025
const CHANGE = 1e-6, TAU2 = 1e-5, I2 = 3e-4;
// Leave-one-out against networkMeta() for the other studies. Both are right, but the estimates and the SE come from other regressions, so their last digits differ. The change in SEs (relative above 1)
// and the SE, relative. If a variance + τ² is more than a million times another, both are up to 1e-8 away from the exact change with SDs over 8 decades
const REFIT = 1e-9, REFIT_UNEVEN = 5e-8;
// Q of the test with random effects, of the networks for which rma.mv() is less exact than 1e-9: without study 11, R's Q of "random MD 3" (very unequal variances) is 1.1e-8 too small, relative. Against
// exact integers the app is within 1e-9 there too (againstExactWithout())
const Q_OF_R = { "random MD 3": 2e-8 };
// Ranks: 5 standard errors of the simulation, here and in R, and of at least one draw: a probability of 1e-7 is 0 in most simulations, and 1e-5 in some
const DRAWS = 1e5, rankLimit = (p, draws = Infinity) => 5 * Math.sqrt(Math.max(0, p * (1 - p)) * (1 / DRAWS + 1 / draws) + 1 / DRAWS ** 2);

// ---- What holds for every network: a number for everything, or a reason ----
const numbers = ({ Q, df, p }) => [Q, df, p].every(Number.isFinite), noNumbers = ({ Q, df, p }) => [Q, df, p].every(Number.isNaN), nothing = ({ Q, df, p }) => Q === 0 && df === 0 && Number.isNaN(p);
function whole(where, m, studies) {
  freeze(m);
  const c = networkContributions(m), d = networkDesigns(m), t = m.treatments.length, inc = networkInconsistency(m);
  claim(`${where}: an error`, !c.error && !d.error && !inc.error, c.error ?? d.error ?? inc.error);
  if (c.error || d.error || inc.error) return null;
  same(`${where}: names of the studies`, c.studies, studies.map(s => s.study));
  claim(`${where}: size`, c.share.length === t && c.share.every(row => row.length === t && row.every(list => list.length === m.k)));
  for (const a of upTo(t)) for (const b of upTo(t)) {
    const list = c.share[a][b];
    if (a === b) { claim(`${where}: a treatment against itself`, list.every(Number.isNaN)); continue; }
    claim(`${where}, ${a} ${b}: from 0 to 1`, list.every(x => x >= 0 && x <= 1 + SUM), Math.min(...list));
    near(`${where}, ${a} ${b}: sum`, sum(list), 1, SUM, "sum of the shares");
    same(`${where}, ${a} ${b}: the other way round`, list, c.share[b][a]);
  }
  same(`${where}: designs`, d.designs.map(x => [x.treatments, x.k]), m.designs.map(x => [x.treatments, x.k]));
  for (const { within, without, k, lost, parts } of d.designs) {
    claim(`${where}: Q within a design`, k === 1 ? within.reason === "one_study" && nothing(within) : within.reason === null && numbers(within) && within.df > 0, JSON.stringify(within));
    const ok = { nothing_left: nothing, same_df: noNumbers, only_design: noNumbers }[without.reason] ?? (x => x.reason === null && numbers(x) && x.df > 0 && x.df < inc.between.df);
    claim(`${where}: Q without a design`, ok(without), JSON.stringify(without));
    same(`${where}: treatments without the design`, sorted([...lost, ...parts.flat()]), without.reason === "only_design" ? sorted(lost) : upTo(t));
  }
  const all = d.designs.map(x => x.within);
  near(`${where}: sum of Q within`, sum(all.map(x => x.Q)), inc.within.Q, Q * Math.max(1, inc.within.Q)); claim(`${where}: sum of the df within`, sum(all.map(x => x.df)) === inc.within.df);
  return { c, d, inc, l: wholeWithout(where, m, studies) };
}
// Without each study: what networkMeta() and networkInconsistency() give for the other studies, to the last digit, except for the estimate and the SE of the largest change (REFIT): only what is shown
// is calculated, and not with one regression per treatment
const wanted = { results: 0, parts: 0, lost: 0, oneStudy: 0, noDf: 0, otherOrder: 0, noChange: 0, uneven: 0 };
function wholeWithout(where, m, studies) {
  const l = networkLeaveOneOut(m, studies), names = list => list.map(i => m.treatments[i]);
  claim(`${where}: leave-one-out, an error`, !l.error, l.error); if (l.error) return null;
  if (studies.length === 1) { wanted.oneStudy++; same(`${where}: without the only study`, l, { reason: "one_study", studies: [] }); return l; }
  claim(`${where}: leave-one-out, studies`, l.reason === null && l.studies.length === studies.length);
  l.studies.forEach((got, i) => {
    const at = `${where}, without study ${i + 1}`, rest = studies.filter((_, j) => j !== i), n = networkMeta(rest, { method: m.method, ciMethod: m.ciMethod, alpha: m.alpha }), left = new Set(rest.flatMap(s => s.arms.map(a => a.treatment)));
    same(`${at}: name and number of studies`, [got.study, got.k], [studies[i].study, rest.length]);
    same(`${at}: lost treatments`, names(got.lost), m.treatments.filter(x => !left.has(x))); wanted.lost += got.lost.length > 0;
    same(`${at}: parts`, got.parts.map(names).map(p => p.sort()).sort(), n.parts.map(p => [...p].sort()).sort());
    const reason = n.parts.length > 1 ? "parts" : n.error ? "extreme" : n.convergence.converged ? null : "no_convergence";
    claim(`${at}: reason`, got.reason === reason, `${got.reason}, not ${reason}`);
    if (reason) {
      wanted.parts += reason === "parts";
      claim(`${at}: no numbers`, [got.tau2, got.I2, got.random.Q, got.random.df, got.random.p, got.random.tau2, got.largest.from, got.largest.to, got.largest.seTo, got.largest.change].every(Number.isNaN) && got.largest.a === null && got.largest.b === null, JSON.stringify(got));
      return;
    }
    wanted.results++; wanted.noDf += n.df === 0; wanted.otherOrder += n.treatments.join("|") !== m.treatments.filter(x => left.has(x)).join("|");
    claim(`${at}: τ², I² and df`, got.tau2 === n.tau2 && Object.is(got.I2, n.I2) && got.df === n.df && Number.isNaN(got.I2) === (n.df === 0), `: ${got.tau2}, ${n.tau2}`);
    const { random } = networkInconsistency(n); claim(`${at}: test of inconsistency`, Object.keys(random).every(f => Object.is(got.random[f], f === "reason" && Number.isNaN(random.Q) ? "extreme" : random[f])), JSON.stringify([got.random, random]));
    // The largest change, in the order of the table, looked for by name
    let most = 0; const list = [];
    for (const a of m.treatments) for (const b of m.treatments) if (m.treatments.indexOf(a) < m.treatments.indexOf(b) && left.has(a) && left.has(b)) {
      const full = [a, b].map(x => m.treatments.indexOf(x)), other = [a, b].map(x => n.treatments.indexOf(x)), from = m.est[full[0]][full[1]], to = n.est[other[0]][other[1]];
      list.push({ a: full[0], b: full[1], from, to, seTo: n.se[other[0]][other[1]], change: (to - from) / m.se[full[0]][full[1]] }); most = Math.max(most, Math.abs(list.at(-1).change));
    }
    const want = list.find(x => most - Math.abs(x.change) <= 1e-7 * Math.max(1, most)), v = n.blocks.flatMap(b => b.v).map(x => x + n.tau2), uneven = Math.max(...v) > 1e6 * Math.min(...v), limit = uneven ? REFIT_UNEVEN : REFIT, kind = `leave-one-out and networkMeta()${uneven ? ", very unequal variances" : ""}`;
    same(`${at}: largest change, which`, [got.largest.a, got.largest.b, got.largest.from], [want.a, want.b, want.from]); wanted.noChange += most < 1e-9; wanted.uneven += uneven;
    near(`${at}: largest change`, got.largest.change / Math.max(1, most), want.change / Math.max(1, most), limit, `change, ${kind}`);
    near(`${at}: largest change, estimate`, got.largest.to / m.se[want.a][want.b] / Math.max(1, most), want.to / m.se[want.a][want.b] / Math.max(1, most), limit); near(`${at}: largest change, SE`, got.largest.seTo / want.seTo, 1, limit, `SE, ${kind}`);
  });
  return l;
}

// ---- Against R ----
const dataOf = ({ network, measure, from }) => {
  if (from === "analyses") return networkArms(rowsOf(known.networks.find(n => n.name === network)), measure);
  return networkContrasts(rowsOf((from === "cases" ? cases : known.contrasts).find(c => c.name === network && c.measure === measure)), measure);
};
const compared = { shares: 0, designs: 0, without: 0, same: 0, parts: 0, lost: 0, zero: 0 };
// no: the numbers that the app gives to the treatments of the file
function againstContributions(where, want, { c }, entry, no) {
  claim(`${where}, reference: contributions`, want.length === entry.studies.length && want.every(row => row.length === entry.pairs.a.length && row.every(Number.isFinite)));
  want.forEach((row, s) => row.forEach((x, i) => { compared.shares++; near(`${where}, ${entry.studies[s]}, comparison ${i}`, c.share[no[entry.pairs.a[i]]][no[entry.pairs.b[i]]][s], x, SHARE, "contributions against R"); }));
}
function againstDesigns(where, want, { d, inc }, no) {
  claim(`${where}, reference: designs`, want.length === d.designs.length);
  const names = list => sorted(list.map(i => no[i])), key = list => sorted(list).join();
  const test = (at, got, ref, kind) => {
    near(`${at}: Q`, got.Q, ref.Q, Q * Math.max(1, ref.Q)); worst[kind] = Math.max(worst[kind] ?? 0, Math.abs(got.Q - ref.Q) / Math.max(1, ref.Q)); claim(`${at}: df`, got.df === ref.df, got.df);
    if (ref.p === null) claim(`${at}: no p`, Number.isNaN(got.p) && ref.df === 0); else near(`${at}: p`, got.p, ref.p, 1e-9);
  };
  for (const ref of want) {
    const at = `${where}, design ${ref.treatments}`, got = d.designs.find(x => key(x.treatments) === key(names(ref.treatments)));
    claim(`${at}: studies`, got?.k === ref.k); if (!got) continue;
    compared.designs++;
    test(`${at}, within`, got.within, ref.within, "Q within a design against R");
    same(`${at}: lost`, sorted(got.lost), names(ref.without ? ref.lost ?? [] : ref.treatments)); compared.lost += !!ref.lost;
    if (ref.parts) { compared.parts++; same(`${at}: parts`, got.parts.map(key).sort(), ref.parts.map(p => key(names(p))).sort()); } else claim(`${at}: in one part`, got.parts.length === (ref.without ? 1 : 0), JSON.stringify(got.parts));
    const reason = ref.without === null ? "only_design" : ref.same ? "same_df" : ref.without.df === 0 ? "nothing_left" : null;
    claim(`${at}: reason`, got.without.reason === reason, got.without.reason);
    compared.same += reason === "same_df"; compared.zero += reason === "nothing_left";
    if (reason === null || reason === "nothing_left") { compared.without++; test(`${at}, without`, got.without, ref.without, "Q without a design against R"); }
    // The same Q as with the design
    if (reason === "same_df") { near(`${at}, reference: the same Q`, inc.between.Q, ref.without.Q, Q * Math.max(1, ref.without.Q)); claim(`${at}, reference: the same df`, ref.without.df === inc.between.df); }
  }
}
const without = { results: 0, parts: 0, lost: 0, ties: 0, noChange: 0, noTau2: 0 };
function againstWithout(where, want, { l }, m, entry, no) {
  claim(`${where}, reference: leave-one-out`, want.length === entry.studies.length && l.studies.length === want.length);
  const names = list => sorted((list ?? []).map(i => no[i])), key = list => sorted(list).join();
  want.forEach((ref, s) => {
    const at = `${where}, without ${entry.studies[s]}`, got = l.studies[s];
    same(`${at}: lost`, got.lost, names(ref.lost)); without.lost += !!ref.lost;
    if (ref.parts) { without.parts++; claim(`${at}: falls apart`, got.reason === "parts"); same(`${at}: parts`, got.parts.map(key).sort(), ref.parts.map(p => key(names(p))).sort()); return; }
    claim(`${at}: k, df, reason`, got.k === ref.k && got.df === ref.df && got.reason === null && got.parts.length === 1, JSON.stringify(got));
    without.results++; without.noTau2 += ref.tau2 === 0;
    near(`${at}: τ²`, got.tau2, ref.tau2, TAU2 * ref.tau2); if (ref.tau2) worst["τ² without a study against R, relative"] = Math.max(worst["τ² without a study against R, relative"] ?? 0, Math.abs(got.tau2 / ref.tau2 - 1));
    if (ref.df) near(`${at}: I²`, got.I2, ref.I2, I2, "its I², points"); else claim(`${at}: no I²`, Number.isNaN(got.I2) && ref.I2 === null);
    near(`${at}: Q, random effects`, got.random.Q, ref.random.Q, (Q_OF_R[entry.network] ?? Q) * Math.max(1, ref.random.Q), entry.network in Q_OF_R ? `its Q (random effects) in ${entry.network}` : "its Q (random effects)");
    claim(`${at}: df of it`, got.random.df === ref.random.df && got.random.reason === (ref.random.df ? null : "one_design")); near(`${at}: τ² within designs`, got.random.tau2, ref.random.tau2, 1e-9 * ref.random.tau2);
    if (ref.random.p === null) claim(`${at}: no p`, Number.isNaN(got.random.p)); else near(`${at}: p`, got.random.p, ref.random.p, Q_OF_R[entry.network] ?? Q, "its p");
    // The comparison of the file is a minus b by character code, that of the app by the order of the table
    const { largest } = ref, p = no[entry.pairs.a[largest.pair]], q = no[entry.pairs.b[largest.pair]], sign = p < q ? 1 : -1, se = m.se[p][q];
    same(`${at}: comparison that changes most`, [got.largest.a, got.largest.b], [Math.min(p, q), Math.max(p, q)]); if (got.largest.a !== Math.min(p, q) || got.largest.b !== Math.max(p, q)) return;
    without.ties += !!ref.ties && Math.abs(largest.change) > 1e-3; without.noChange += Math.abs(largest.change) < 1e-9;
    near(`${at}: change`, got.largest.change, sign * largest.change, CHANGE, "largest change, SEs");
    near(`${at}: before`, got.largest.from, sign * largest.from, CHANGE * se); near(`${at}: after`, got.largest.to, sign * largest.to, CHANGE * se); near(`${at}: SE after`, got.largest.seTo, largest.seTo, CHANGE * largest.seTo);
  });
}

// ---- Ranks ----
// SUCRA as Salanti et al. (2011, section 3.3) define it: the sum of the cumulative probabilities of the ranks but the last, divided by their number
const sucra = row => row.slice(0, -1).reduce(([total, cumulative], p) => [total + cumulative + p, cumulative + p], [0, 0])[0] / (row.length - 1);
// Their Table 1: the probabilities of the ranks 1 to 4 of A, B, C and D, and the SUCRA printed below them, in %
for (const [name, row, printed] of [["A", [0.25, 0.25, 0.25, 0.25], 50], ["B", [0.5, 0.25, 0.25, 0], 75], ["C", [0.25, 0.5, 0.25, 0], 67], ["D", [0, 0, 0.25, 0.75], 8]]) claim(`Salanti et al., Table 1, SUCRA of ${name}`, Math.round(100 * sucra(row)) === printed, sucra(row));
const ranked = { exact: 0, simulated: 0, t: 0, scores: 0 };
// Each row and column adds up to 1, the other direction turns the ranks round, and SUCRA is the P-score, which does not come from the draws
function wholeRanks(where, m) {
  freeze(m);
  const r = networkRanks(m, true), t = m.treatments.length;
  claim(`${where}: ranks, an error`, !r.error && r.draws === DRAWS && r.smallIsGood === true, r.error); if (r.error) return null;
  claim(`${where}: ranks, size`, r.ranks.length === t && r.ranks.every(row => row.length === t && row.every(p => p >= 0 && p <= 1)));
  for (const i of upTo(t)) { near(`${where}: row ${i} of the ranks`, sum(r.ranks[i]), 1, 1e-12); near(`${where}: column ${i} of the ranks`, sum(r.ranks.map(row => row[i])), 1, 1e-12); }
  for (const { treatment, score } of networkRanking(m, true).ranking) {
    const row = r.ranks[treatment], mean = sum(row.map((p, i) => p * i)), se = Math.sqrt(sum(row.map((p, i) => p * (i - mean) ** 2)) / DRAWS + 1 / DRAWS ** 2) / (t - 1), off = Math.abs(sucra(row) - score) / se;
    ranked.scores++; claim(`${where}: SUCRA and P-score of ${m.treatments[treatment]}`, off <= 5, `: ${sucra(row)}, ${score}`); worst["SUCRA against P-score, simulation SEs"] = Math.max(worst["SUCRA against P-score, simulation SEs"] ?? 0, off);
  }
  return r.ranks;
}
function sameRanks(where, got, want, draws, kind) {
  got.forEach((row, a) => row.forEach((p, i) => {
    const limit = rankLimit(want[a][i], draws); near(`${where}, treatment ${a}, rank ${i + 1}`, p, want[a][i], limit); worst[kind] = Math.max(worst[kind] ?? 0, 5 * Math.abs(p - want[a][i]) / limit);
  }));
}
function againstRanks(where, entry, fit, no) {
  for (const ciMethod of ["normal", "t"]) {
    const m = fit({ ciMethod }), got = wholeRanks(`${where}, ${ciMethod}`, m), { ranks } = entry; if (!got || !ranks) continue;
    const want = ranks[m.dist === "t" ? "t" : "normal"], at = `${where}, ranks, ${ciMethod}`;            // with df = 0 there is only the normal distribution
    claim(`${at}, reference`, want?.length === entry.treatments.length && want.every(row => row.length === want.length));
    sameRanks(at, entry.treatments.map((_, i) => got[no[i]]), want, ranks.exact ? Infinity : ranks.draws, ranks.exact ? "ranks against exact ones, simulation SEs" : "ranks against netmeta and mvtnorm, simulation SEs");
    ranked[ranks.exact ? "exact" : "simulated"]++; ranked.t += m.dist === "t";
  }
}
if (is("1")) for (const entry of networks) {
  const { network, measure, from } = entry, data = freeze(dataOf(entry)), name = `${network}, ${measure}, ${from}`;
  claim(`${name}: error`, !data.error, data.error);
  same(`${name}: studies`, data.studies.map(s => s.study), entry.studies);
  entry.pairs = (from === "analyses" ? known.analyses.find(a => a.network === network && a.measure === measure) : (from === "cases" ? cases : known.contrasts).find(c => c.name === network && c.measure === measure)).pairs;
  claim(`${name}, reference: an estimator`, Object.keys(entry.contributions).includes("REML"));
  for (const [method, shares] of Object.entries(entry.contributions)) {
    const where = `${name}, ${method}`, m = networkMeta(data.studies, { method }), result = whole(where, m, data.studies), no = entry.treatments.map(t => m.treatments.indexOf(t));
    if (!result) continue;
    againstContributions(where, shares, result, entry, no);
    againstDesigns(where, entry.designs, result, no);
    if (entry.leaveOneOut?.[method]) againstWithout(where, entry.leaveOneOut[method], result, m, entry, no); else claim(`${where}, reference: leave-one-out`, m.k === 1);
    if (method === "REML") againstRanks(where, entry, opts => networkMeta(data.studies, { method, ...opts }), no);
  }
}
if (is("1")) {
  claim("leave-one-out compared with R", without.results > 600 && without.parts >= 2 && without.lost > 15 && without.ties >= 4 && without.noChange > 10 && without.noTau2 > 50, JSON.stringify(without));
  claim("ranks compared with R", ranked.exact >= 50 && ranked.simulated === 4 && ranked.t >= 25 && ranked.scores > 400, JSON.stringify(ranked));
  claim("compared with R", networks.length === 42 && compared.shares > 5000 && compared.designs > 250 && compared.without > 100 && compared.same > 30 && compared.parts >= 4 && compared.lost > 20 && compared.zero > 10, JSON.stringify(compared));
}

// ---- The same network in another form ----
// Arms of the table in the other order, studies in another one, other names, another treatment first, other units: the same shares and the same Q.
// place: study i of the first is study place(i) of the second; name: the name of a treatment in the second. uneven: with SDs over 8 decades Q has the limit of run-network.mjs for such data
function sameOrigins(where, m, n, { place = i => i, name = x => x, uneven = false, studies } = {}) {
  if (m.error || n.error) return claim(`${where}: error`, false, m.error ?? n.error);
  const c = networkContributions(m), d = networkContributions(n), no = m.treatments.map(x => n.treatments.indexOf(name(x))), key = list => sorted(list).join();
  claim(`${where}: error`, !c.error && !d.error && no.every(i => i >= 0)); if (c.error || d.error) return;
  for (const a of upTo(no.length)) for (const b of upTo(no.length)) if (a !== b) c.share[a][b].forEach((x, s) => near(`${where}, study ${s}, ${a} ${b}`, d.share[no[a]][no[b]][place(s)], x, SHARE, "contributions, other order, names or units"));
  const p = networkDesigns(m), q = networkDesigns(n);
  claim(`${where}: number of designs`, p.designs.length === q.designs.length);
  for (const x of p.designs) {
    const y = q.designs.find(y => key(y.treatments) === key(x.treatments.map(i => no[i]))), at = `${where}, design ${x.treatments}`;
    for (const f of ["within", "without"]) {
      same(`${at}, ${f}: df and reason`, [y[f].df, y[f].reason], [x[f].df, x[f].reason]);
      if (!Number.isNaN(x[f].Q)) near(`${at}, ${f}: Q`, y[f].Q, x[f].Q, (uneven ? Q_UNEVEN : Q) * Math.max(1, x[f].Q));
    }
    same(`${at}: lost and parts`, [sorted(y.lost), y.parts.map(key).sort()], [sorted(x.lost.map(i => no[i])), x.parts.map(part => key(part.map(i => no[i]))).sort()]);
  }
  // Without each study. If several comparisons change equally, the first of the table is another one
  const l = networkLeaveOneOut(m, studies[0]), o = networkLeaveOneOut(n, studies[1]);
  claim(`${where}: leave-one-out`, !l.error && !o.error && l.studies.length === o.studies.length); if (l.error || o.error) return;
  const unit = Math.max(...n.se.flat()) / Math.max(...m.se.flat());
  l.studies.forEach((x, s) => {
    const y = o.studies[place(s)], at = `${where}, without study ${s}`, { largest: p } = x, { largest: q } = y;
    same(`${at}: df, reasons, lost and parts`, [y.k, y.df, y.reason, y.random.df, y.random.reason, sorted(y.lost), y.parts.map(key).sort()], [x.k, x.df, x.reason, x.random.df, x.random.reason, sorted(x.lost.map(i => no[i])), x.parts.map(part => key(part.map(i => no[i]))).sort()]);
    if (x.reason) return;
    if (x.df) near(`${at}: I²`, y.I2, x.I2, I2, "I² without a study, other order, names or units"); if (!x.random.reason) near(`${at}: Q`, y.random.Q, x.random.Q, (uneven ? Q_UNEVEN : Q) * Math.max(1, x.random.Q));
    const sign = no[p.a] < no[p.b] ? 1 : -1, equal = q.a === Math.min(no[p.a], no[p.b]) && q.b === Math.max(no[p.a], no[p.b]), limit = CHANGE * Math.max(1, Math.abs(p.change));
    near(`${at}: size of the largest change`, Math.abs(q.change), Math.abs(p.change), limit); if (!equal) { tied.other++; return; }
    tied.same++; near(`${at}: largest change`, q.change, sign * p.change, limit, "largest change, other order, names or units"); near(`${at}: after`, q.to / unit / m.se[p.a][p.b], sign * p.to / m.se[p.a][p.b], limit);
  });
}
const tied = { same: 0, other: 0 };
const withFirst = (studies, name) => studies.map(s => ({ ...s, arms: s.arms.map(arm => arm.treatment === name ? { ...arm, place: -1, row: -1 } : arm) }));
const inUnits = (studies, unit) => studies.map(x => ({ ...x, arms: x.arms.map(arm => ({ ...arm, yi: unit * arm.yi, ...(x.variances ? {} : { vi: unit ** 2 * arm.vi }) })), variances: x.variances?.map(row => row.map(v => unit ** 2 * v)) }));
function relations(where, rows, readRows, method, uneven) {
  const { studies } = readRows(rows), fit = studies => networkMeta(studies, { method }), m = fit(studies), related = (at, others, more) => sameOrigins(`${where}, ${at}`, m, fit(others), { uneven, studies: [studies, others], ...more }), fields = rows[0].treatment === undefined ? ["treat1", "treat2"] : ["treatment"];
  const names = new Map(shuffled(m.treatments).map((x, i) => [x, ["constructor", "__proto__", "2", "1", "a, b"][i] ?? `T${i}`])), back = readRows([...rows].reverse()).studies, order = shuffled(upTo(m.k));
  related("reversed", back, { place: i => back.findIndex(s => s.study === studies[i].study) });                      // so b − a comes from the regression against the other treatment
  related("other order of the studies", order.map(i => studies[i]), { place: i => order.indexOf(i) });
  related("other names", readRows(rows.map(r => ({ ...r, study: `toString ${r.study}`, ...Object.fromEntries(fields.map(f => [f, names.get(r[f])])) }))).studies, { name: x => names.get(x) });
  for (const name of m.treatments) { const others = withFirst(studies, name); claim(`${where}, ${name} first`, fit(others).treatments[0] === name); related(`${name} first`, others); }
  for (const unit of [1e-30, 1e30]) related(`times ${unit}`, inUnits(studies, unit));
}

// Without a design: the same as the analysis of the other studies, each part of the network alone
function againstRefit(where, m, studies, uneven) {
  const { designs } = networkDesigns(m), between = networkInconsistency(m).between, fit = studies => networkMeta(studies, { method: "DL" });
  designs.forEach((d, i) => {
    const rest = studies.filter((_, s) => !m.designs[i].studies.includes(s)), at = `${where}, without design ${d.treatments}`, names = list => list.map(x => m.treatments[x]).sort();
    if (!rest.length) return claim(`${at}: no other`, d.without.reason === "only_design" && d.parts.length === 0);
    const { parts } = fit(rest), alone = parts.map(part => networkInconsistency(fit(rest.filter(s => part.includes(s.arms[0].treatment)))).between), Qs = sum(alone.map(x => x.Q)), df = sum(alone.map(x => x.df));
    same(`${at}: parts`, d.parts.map(names).sort(), parts.map(p => [...p].sort()).sort()); same(`${at}: lost`, names(d.lost), m.treatments.filter(x => !parts.flat().includes(x)).sort());
    const [gotQ, gotDf] = d.without.reason === "same_df" ? [between.Q, between.df] : [d.without.Q, d.without.df];                 // what the reason says: nothing changes
    claim(`${at}: df`, gotDf === df, gotDf); near(`${at}: Q`, gotQ, Qs, (uneven ? Q_UNEVEN : Q) * Math.max(1, Qs));
  });
}

// ---- Against integers with 600 binary digits after the point ----
// From the model itself, without independent effects: with W = (V + τ²B)⁻¹ of a study, X its contrasts, and g = (ΣX′WX)⁻¹c, the share of the study is (Xg)′W(Xg)/c′(ΣX′WX)⁻¹c (Riley et al. 2018,
// eqs. 11 and 12). Q = Σ(y − Xθ)′W(y − Xθ) at τ² = 0, and without a design Q of the other studies, of each part alone, minus Q of their designs. τ² and the values of the arms are taken as exact
const BITS = 600n, ONE = 1n << BITS, times = (a, b) => a * b >> BITS, number = a => Number(a) / 2 ** 600;
const big = x => { let e = 0n; while (!Number.isInteger(x)) { x *= 2; e++; } return (BigInt(x) << BITS) >> e; };
const make = (m, n, f) => Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => f(i, j))), turned = A => make(A[0].length, A.length, (i, j) => A[j][i]);
const product = (A, B) => make(A.length, B[0].length, (i, j) => A[i].reduce((s, a, l) => s + times(a, B[l][j]), 0n)), addAll = list => list.reduce((A, B) => make(A.length, A[0].length, (i, j) => A[i][j] + B[i][j]));
const inverse = A => {                                                       // Gauss-Jordan; A is positive definite
  const n = A.length, M = A.map((row, i) => [...row, ...row.map((_, j) => i === j ? ONE : 0n)]);
  for (let c = 0; c < n; c++) { const pivot = M[c][c]; M[c] = M[c].map(x => (x << BITS) / pivot); for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; M[r] = M[r].map((x, j) => x - times(f, M[c][j])); } }
  return M.map(row => row.slice(n));
};
const trace = A => A.reduce((sum, row, i) => sum + row[i], 0n), over = (a, b) => (a << BITS) / b, whole1 = x => BigInt(x) * ONE, atLeast0 = x => x > 0n ? x : 0n;
// C: ΣW − (what the fit takes), the derivative of the expected value of Q with respect to τ²: tr(W·B) − tr(Var(θ̂)·X′W·B·WX), so that τ² of DerSimonian & Laird is (Q − df)/C
function exactFit(studies, treatments, tau2) {                               // all effects against the first treatment
  const own = studies.map(({ arms, shared = 0, variances }) => {
    const m = arms.length - 1, y = make(m, 1, i => big(arms[i + 1].yi) - big(arms[0].yi)), S = (p, q) => big(variances[p.index][q.index]);
    const B = make(m, m, (i, j) => i === j ? ONE : ONE / 2n), M = make(m, m, (i, j) => times(tau2, B[i][j]) + (variances ? (S(arms[0], arms[i + 1]) + S(arms[0], arms[j + 1]) - S(arms[i + 1], arms[j + 1])) / 2n : big(arms[0].vi) + (i === j ? big(arms[i + 1].vi) : 0n) + times(big(shared), times(y[i][0], y[j][0]))));
    const at = (arm, j) => arm.treatment === treatments[j + 1] ? ONE : 0n, X = make(m, treatments.length - 1, (i, j) => at(arms[i + 1], j) - at(arms[0], j)), W = inverse(M), XW = product(turned(X), W);
    return { X, W, B, y, XW, XWX: product(XW, X), XWy: product(XW, y) };
  });
  const vcov = inverse(addAll(own.map(s => s.XWX))), theta = product(vcov, addAll(own.map(s => s.XWy))), square = (v, W) => product(product(turned(v), W), v)[0][0];
  const of = a => a ? theta[a - 1][0] : 0n, cov = (a, b) => a && b ? vcov[a - 1][b - 1] : 0n;
  return {
    est: (a, b) => of(a) - of(b), variance: (a, b) => cov(a, a) + cov(b, b) - 2n * cov(a, b),
    C: () => own.reduce((sum, { W, B }) => sum + trace(product(W, B)), 0n) - trace(product(vcov, addAll(own.map(({ XW, B }) => product(product(XW, B), turned(XW)))))),
    Q: own.reduce((sum, { X, W, y }) => { const fit = product(X, theta); return sum + square(y.map(([x], i) => [x - fit[i][0]]), W); }, 0n),
    share: (a, b) => { const c = make(treatments.length - 1, 1, i => (i + 1 === a ? ONE : 0n) - (i + 1 === b ? ONE : 0n)), g = product(vcov, c), all = product(turned(c), g)[0][0]; return own.map(({ X, W }) => number((square(product(X, g), W) << BITS) / all)); },
  };
}
function againstExact(where, m, studies) {
  const { share } = networkContributions(m), { designs } = networkDesigns(m), exact = exactFit(studies, m.treatments, big(m.tau2)), t = m.treatments.length;
  for (let a = 0; a < t; a++) for (let b = 0; b < a; b++) exact.share(a, b).forEach((x, s) => near(`${where}, study ${s}, ${a} ${b}: exact`, share[a][b][s], x, SHARE, "contributions against exact ones, SDs over 8 decades"));
  const inside = (d, part) => part.includes(d.treatments[0]), names = list => list.map(i => m.treatments[i]), of = d => d.studies.map(i => studies[i]);
  const own = m.designs.map(d => exactFit(of(d), names(d.treatments), 0n).Q);
  designs.forEach((d, i) => {
    const at = `${where}, design ${d.treatments}: exact`, limit = x => Q_UNEVEN * Math.max(1, x), within = number(own[i]);
    near(`${at} Q within`, d.within.Q, within, limit(within));
    if (d.without.reason) return;
    const others = m.designs.map((x, j) => [x, own[j]]).filter((_, j) => j !== i), total = d.parts.reduce((sum, part) => sum + exactFit(others.filter(([x]) => inside(x, part)).flatMap(([x]) => of(x)), names(part), 0n).Q, 0n);
    const want = number(total - others.reduce((sum, [, x]) => sum + x, 0n)); near(`${at} Q without`, d.without.Q, want, limit(want));
  });
}

// Without each study, with τ² of DerSimonian & Laird, which has a formula, or the one of the app. That of the test with random effects always has it
function againstExactWithout(where, m, studies, dl = true) {
  const l = networkLeaveOneOut(m, studies), full = exactFit(studies, m.treatments, big(m.tau2)), kind = "without a study against exact values";
  l.studies.forEach((got, s) => {
    if (got.reason) return;
    const at = `${where}, without study ${s}: exact`, rest = studies.filter((_, i) => i !== s), numbers = upTo(m.treatments.length).filter(i => !got.lost.includes(i)), names = numbers.map(i => m.treatments[i]), at0 = exactFit(rest, names, 0n), moments = (Q, df, C) => df ? atLeast0(over(Q - whole1(df), C)) : 0n;
    const tau2 = dl ? moments(at0.Q, got.df, at0.C()) : big(got.tau2), typical = got.df ? over(whole1(got.df), at0.C()) : 0n, exact = exactFit(rest, names, tau2);
    if (got.df) { near(`${at} τ²`, got.tau2, number(tau2), TAU2 * number(tau2 + typical / 1000n)); near(`${at} I²`, got.I2, 100 * number(over(tau2, tau2 + typical)), I2, `I² ${kind}`); }
    const groups = new Map(); for (const study of rest) { const set = names.filter(x => study.arms.some(a => a.treatment === x)), id = set.join("|"); if (!groups.has(id)) groups.set(id, { set, own: [] }); groups.get(id).own.push(study); }
    const designs = [...groups.values()].map(({ set, own }) => ({ set, own, df: (own.length - 1) * (set.length - 1) })), dfWithin = sum(designs.map(d => d.df)), fits = designs.filter(d => d.df).map(d => exactFit(d.own, d.set, 0n)), add = list => list.reduce((a, x) => a + x, 0n);
    const within = moments(add(fits.map(f => f.Q)), dfWithin, dfWithin ? add(fits.map(f => f.C())) : ONE), wantQ = got.df > dfWithin ? number(exactFit(rest, names, within).Q - add(designs.filter(d => d.df).map(d => exactFit(d.own, d.set, within).Q))) : 0;
    claim(`${at} df of Q`, got.random.df === got.df - dfWithin); near(`${at} Q, random effects`, got.random.Q, wantQ, (dl ? Q_UNEVEN : Q) * Math.max(1, wantQ)); worst[`Q (random effects) ${kind}, relative`] = Math.max(worst[`Q (random effects) ${kind}, relative`] ?? 0, Math.abs(got.random.Q - wantQ) / Math.max(1, wantQ));
    const changes = numbers.flatMap((a, x) => numbers.slice(x + 1).map((b, y) => ({ a, b, change: number(exact.est(x, x + 1 + y) - full.est(a, b)) / Math.sqrt(number(full.variance(a, b))) }))), own = changes.find(c => c.a === got.largest.a && c.b === got.largest.b), most = Math.max(...changes.map(c => Math.abs(c.change))), limit = CHANGE * Math.max(1, most);
    claim(`${at} largest change`, Math.abs(own.change) >= most - limit, `: ${own.change} of ${most}`); near(`${at} change`, got.largest.change, own.change, limit); worst[`change ${kind}, SEs`] = Math.max(worst[`change ${kind}, SEs`] ?? 0, Math.abs(got.largest.change - own.change) / Math.max(1, most));
  });
}
if (is("2")) {
  const entry = networks.find(n => n.network === "random MD 3"), { studies } = dataOf(entry), m = networkMeta(studies);
  againstExactWithout("random MD 3", m, studies, false);
  // That R is the one that is off: its Q without study 11 is not within 1e-9 of the exact one, with which the app has just been compared
  const got = networkLeaveOneOut(m, studies).studies[10].random.Q, ref = entry.leaveOneOut.REML[10].random.Q; claim("random MD 3, without study 11: Q of R", ref / got - 1 < -1e-9 && ref / got - 1 > -2e-8, ref / got - 1);
}

// ---- Random networks ----
// A chain of studies connects the treatments; the others have 2 to 4 arms. Every third study repeats the design of another one. In every fourth network the others are only among A, B and C or
// among D, E and F, and a study of B, C, D and E connects the two groups: without it the network falls apart, with inconsistency in both parts and a smaller df. SDs over `decades`, one participant per arm. loose: A has only imprecise arms, so that
// the comparisons of the others are far more precise than those with A, the first treatment
function randomRows(i, decades, loose = false) {
  const t = 3 + i % 4, k = t + 1 + i % 5 + (i % 4 === 3 ? 3 : 0), names = "ABCDEF".slice(0, t).split(""), sets = [], spread = i % 2 ? 6 : 1;
  for (let s = 0; s < k; s++) {
    const inChain = s < t - 1, half = i % 4 === 3, set = new Set(half && s === 2 ? ["B", "C", "D", "E"] : inChain ? [names[s], names[s + 1]] : []), arms = half ? (inChain ? 2 : 2 + s % 2) : Math.min(t, 2 + s % 3);
    for (const name of shuffled(half ? names.slice(...(s % 2 ? [0, 3] : [3, 6])) : names)) if (set.size < arms) set.add(name);
    sets.push(s >= t && s % 3 === 0 ? sets[Math.floor(random() * s)] : shuffled([...set]));
  }
  return sets.flatMap((set, s) => set.map(treatment => { const sd = loose ? 10 ** (treatment === "A" ? 4 : -4 + random()) : 10 ** (decades * (random() - 0.5)); return { study: `S${s}`, treatment, mean: names.indexOf(treatment) + spread * sd * (random() - 0.5), sd, n: 1 }; }));
}
const seen = { tau2: 0, noTau2: 0, multi: 0, parts: 0, bothParts: 0, uneven: 0 };
if (is("2")) for (let i = 0; i < 60; i++) {
  const uneven = i >= 20, rows = randomRows(i, uneven ? 8 : 1, uneven && i % 5 === 0), readRows = rows => networkArms(rows, "MD"), { studies, clamped } = readRows(rows), where = `random network ${i}${uneven ? ", SDs over 8 decades" : ""}`, m = networkMeta(studies, { method: "DL" });
  const result = whole(where, m, studies), v = studies.flatMap(s => s.arms.map(a => a.vi));
  claim(`${where}: no variance raised`, !clamped.length);
  if (!result) continue;
  seen[m.tau2 > 0 ? "tau2" : "noTau2"]++; seen.multi += studies.some(s => s.arms.length > 2); seen.parts += result.d.designs.some(d => d.parts.length > 1); seen.bothParts += result.d.designs.some(d => d.parts.length > 1 && d.without.df > 1); seen.uneven += Math.max(...v) > 1e14 * Math.min(...v);
  relations(where, rows, readRows, "DL", uneven); againstRefit(where, m, studies, uneven); againstExact(where, m, studies);
  if (i % 3 === 0) againstExactWithout(where, m, studies);
  if (i % 2 === 0) wholeRanks(where, networkMeta(studies, { method: "DL", ciMethod: i % 4 ? "normal" : "t" }));
}
if (is("2")) claim("random networks of all kinds", seen.tau2 > 10 && seen.noTau2 > 10 && seen.multi > 30 && seen.parts > 5 && seen.bothParts > 5 && seen.uneven > 10, JSON.stringify(seen));
// Two groups of treatments with precise studies, which imprecise ones connect: the differences within the group without the base of the regressions are far smaller than their errors against this base
if (is("2")) for (const link of [300, 1e5, 1e7]) for (const method of ["DL", "REML"]) {
  const sets = ["AB", "BC", "AC", "ABC", "DE", "EF", "FG", "DG", "DEF", "AD", "CG", "BEF"], rows = sets.flatMap((set, s) => set.split("").map(treatment => { const sd = (s < 9 ? 1 : link) * (0.8 + 0.4 * random()); return { study: `S${s}`, treatment, mean: "ABCDEFG".indexOf(treatment) + (treatment > "C" ? link : 0) + 4 * sd * (random() - 0.5), sd, n: 1 }; }));
  const { studies } = networkArms(rows, "MD"), m = networkMeta(studies, { method }), where = `two precise groups, links with SD ${link}, ${method}`;
  if (wholeWithout(where, m, studies)) againstExactWithout(where, m, studies, method === "DL");
}
// Reported effects with three arms or more, and SMDs, whose arms are not independent
if (is("3")) for (let i = 0; i < 12; i++) {
  const arms = randomRows(i, 2), effects = [...new Set(arms.map(r => r.study))].flatMap(study => { const own = arms.filter(r => r.study === study); return own.flatMap((p, x) => own.slice(x + 1).map(q => ({ study, treat1: p.treatment, treat2: q.treatment, effect: p.mean - q.mean, se: Math.hypot(p.sd, q.sd) }))); });
  const smd = arms.map(r => ({ ...r, mean: 3 * random(), sd: 1, n: 5 + Math.round(80 * random()) }));
  for (const [what, rows, readRows] of [["reported effects", effects, rows => networkContrasts(rows, "MD")], ["SMD", smd, rows => networkArms(rows, "SMD")]]) {
    const { studies, leftOut } = readRows(rows), m = networkMeta(studies, { method: "DL" }), where = `${what}, random network ${i}`;
    claim(`${where}: all studies`, !leftOut.length);
    if (!whole(where, m, studies)) continue;
    relations(where, rows, readRows, "DL", false); againstRefit(where, m, studies, false); againstExact(where, m, studies); if (i % 3 === 0) againstExactWithout(where, m, studies);
  }
}

// ---- Leave-one-out must stay fast for networks with many treatments ----
// It runs in every analysis, on the page. The work is counted (networkWork: p³ for a p × p matrix), because the time depends on the computer. With τ² of DerSimonian & Laird a refit needs a few matrices:
// τ², Q, the estimates, the SE and the two fits of the test of inconsistency. One regression per treatment would be 30 more. Every treatment is compared with the first one; the other studies repeat this
if (is("3")) for (const [kind, decades, limit] of [["", 0.6, 7], [", very unequal variances", 8, 7]]) {
  const t = 30, rows = upTo(45).flatMap(s => [0, 1 + s % (t - 1)].map(a => { const sd = 10 ** (decades * (random() - 0.5)); return { study: `${s}`, treatment: `T${a}`, mean: a % 5 + sd * random(), sd, n: 20 }; }));
  const { studies } = networkArms(rows, "MD"), perRefit = method => { const m = networkMeta(studies, { method }), before = networkWork.size; networkLeaveOneOut(m, studies); return (networkWork.size - before) / studies.length / (t - 1) ** 3; };
  const moments = perRefit("DL"); claim(`work of leave-one-out${kind}`, moments > 2 && moments <= limit, `: ${moments.toFixed(1)} matrices per study`);
  // The search of τ² is counted only if it leaves out the zeros of the design matrix; tau2_metaReg(), which does not, takes most of the time of a large network
  if (!kind) { const search = perRefit("REML"); claim("work of leave-one-out: the search of τ²", search > moments + 2 && search < 40, `: ${search.toFixed(1)} matrices per study`); }
  console.log(`   Leave-one-out with ${t} treatments${kind}: ${moments.toFixed(1)} matrices per study`);
}

// ---- Two treatments: the weights of Standard mode, 1/(v + τ²) of all, and its leave-one-out ----
let standardRows = 0;
if (is("3")) for (let i = 0; i < 20; i++) for (const method of ["REML", "ML", "DL", "PM"]) {
  const pairs = Array.from({ length: 2 + i % 6 }, () => [0, 1].map(() => ({ mean: 2 * random(), sd: 10 ** random(), n: 10 + Math.round(90 * random()) }))), where = `two treatments ${i}, ${method}`;
  const standard = pairs.map(([p, q]) => compute({ m1: q.mean, sd1: q.sd, n1: q.n, m2: p.mean, sd2: p.sd, n2: p.n }, "MD")), { tau2 } = meta(standard, method), w = standard.map(s => 1 / (s.vi + tau2));
  const { studies } = networkArms(pairs.flatMap((pair, s) => pair.map((arm, j) => ({ study: `S${s}`, treatment: "AB"[j], ...arm }))), "MD"), result = whole(where, networkMeta(studies, { method }), studies);
  result?.c.share[1][0].forEach((x, s) => near(`${where}, study ${s}`, x, w[s] / sum(w), SHARE, "weights of meta()"));
  // The effects are A minus B here, and those of Standard mode B minus A. It has no table for fewer than 3 studies
  const { rows } = leaveOneOut(standard, method), [full] = [meta(standard, method)];
  if (standard.length > 2) rows.forEach((row, s) => {
    const { tau2, I2: i2, largest } = result.l.studies[s], se = (row.ub - row.lb) / (2 * 1.959963984540054); standardRows++;
    near(`${where}, without study ${s}: τ²`, tau2, row.tau2, TAU2 * row.tau2 + 1e-9); near(`${where}, without study ${s}: I²`, i2, row.i2, I2); same(`${where}, without study ${s}: comparison`, [largest.a, largest.b], [0, 1]);
    near(`${where}, without study ${s}: after`, -largest.to, row.estimate, CHANGE * full.seRE, "without a study, against Standard mode"); near(`${where}, without study ${s}: before`, -largest.from, full.RE, CHANGE * full.seRE); near(`${where}, without study ${s}: SE`, largest.seTo, se, CHANGE * se);
    near(`${where}, without study ${s}: change`, largest.change, (full.RE - row.estimate) / full.seRE, CHANGE);
  });
}
if (is("3")) claim("two treatments: leave-one-out of Standard mode", standardRows > 200, standardRows);

// ---- By hand ----
const effect = (study, treat1, treat2, effect, se) => ({ study, treat1, treat2, effect, se }), fitEffects = (rows, opts) => { const { studies } = networkContrasts(rows, "MD"); return [networkMeta(studies, opts), studies]; };
const reasons = d => d.designs.map(x => x.without.reason);

// Two treatments, one study with an SE up to 1e12 times smaller than the others: nearly all the weight, so that 1 minus its leverage is lost as a difference. In large units, because a variance is at least 1e-8
if (is("3")) for (const decades of [0, 3, 4, 6, 8, 10, 12]) for (let i = 0; i < 4; i++) {
  const unit = 10 ** decades, rows = upTo(3 + i).map(s => effect(`S${s}`, "A", "B", unit * 4 * (random() - 0.5), s === i % 3 ? 1 : unit * (0.1 + 0.3 * random()))), [m, studies] = fitEffects(rows, { method: "DL" });
  const where = `two treatments, SEs over ${decades} decades, ${i}`, { Q: exactQ, C } = exactFit(studies, m.treatments, 0n), c = C(), tau2 = atLeast0(over(exactQ - whole1(m.df), c)), typical = over(whole1(m.df), c);
  near(`${where}: Q`, m.Q, number(exactQ), Q_UNEVEN * Math.max(1, number(exactQ))); near(`${where}: τ²`, m.tau2, number(tau2), 1e-9 * number(tau2 + typical / 1000n));
  near(`${where}: I²`, m.I2, 100 * number(over(tau2, tau2 + typical)), I2); againstExactWithout(where, m, studies);
}
if (is("3")) {
  // A loop with one study for each comparison, τ² = 0: A − B has the variance v₁ directly and v₂ + v₃ over C. So the shares are V/v₁, and of the rest v₂/(v₂ + v₃) and v₃/(v₂ + v₃)
  const [v1, v2, v3] = [1, 4, 12], rows = [effect("1", "A", "B", 1, 1), effect("2", "A", "C", 2, 2), effect("3", "C", "B", 0, Math.sqrt(12))], [m, studies] = fitEffects(rows), r = whole("a loop", m, studies), V = 1 / (1 / v1 + 1 / (v2 + v3)), direct = V / v1;
  claim("a loop: τ²", m.tau2 === 0);
  [direct, (1 - direct) * v2 / (v2 + v3), (1 - direct) * v3 / (v2 + v3)].forEach((x, s) => near(`a loop, study ${s}`, r.c.share[0][1][s], x, 1e-12));
  same("a loop: without one of its designs there is nothing to test", reasons(r.d), ["nothing_left", "nothing_left", "nothing_left"]);
  // Two studies of A and B with the same data have the same share; together the one of a study with half the variance
  const [twice, both] = fitEffects([...rows.slice(1), effect("1a", "A", "B", 1, Math.SQRT2), effect("1b", "A", "B", 1, Math.SQRT2)]), x = whole("the same data twice", twice, both).c.share;
  claim("the same data twice: τ²", twice.tau2 === 0);
  for (const a of upTo(3)) for (const b of upTo(a)) { near(`the same data twice, ${a} ${b}`, x[a][b][2], x[a][b][3], 1e-14); near(`the same data twice, ${a} ${b}: together`, x[a][b][2] + x[a][b][3], r.c.share[m.treatments.indexOf(twice.treatments[a])][m.treatments.indexOf(twice.treatments[b])][0], 1e-12); }
  const [half, two] = fitEffects([effect("1", "A", "B", 1, 0.3), effect("2", "A", "B", 1, 0.3)]), h = whole("two studies with the same data", half, two);
  same("two studies with the same data: half each", h.c.share[0][1].map(x => Math.round(1e12 * x) / 1e12), [0.5, 0.5]); same("two studies with the same data: the only design", reasons(h.d), ["only_design"]);

  // A chain: the variances of the steps are added up, and a study that is not on the way has nothing. No inconsistency at all
  const [chain, steps] = fitEffects([effect("1", "A", "B", 1, 1), effect("2", "B", "C", 1, 2), effect("3", "C", "D", 1, 3)]), c = whole("a chain", chain, steps);
  for (const [a, b, want] of [[0, 3, [1 / 14, 4 / 14, 9 / 14]], [0, 2, [0.2, 0.8, 0]], [1, 2, [0, 1, 0]]]) want.forEach((x, s) => near(`a chain, ${a} ${b}, study ${s}`, c.c.share[a][b][s], x, 1e-12));
  same("a chain: nothing to test", reasons(c.d), ["same_df", "same_df", "same_df"]); claim("a chain: df = 0", chain.df === 0);
  same("a chain: without the design in the middle", [c.d.designs[1].parts, c.d.designs[1].lost], [[[0, 1], [2, 3]], []]); same("a chain: without the last design", [c.d.designs[2].parts, c.d.designs[2].lost], [[[0, 1, 2]], [3]]);

  // One study: everything comes from it
  for (const names of ["AB", "ABC", "ABCD"]) {
    const { studies } = networkArms(names.split("").map((treatment, i) => ({ study: "1", treatment, mean: i, sd: 1 + i, n: 9 })), "MD"), r = whole(`one study, ${names.length} arms`, networkMeta(studies), studies);
    for (const a of upTo(names.length)) for (const b of upTo(a)) near(`one study, ${names.length} arms, ${a} ${b}`, r.c.share[a][b][0], 1, 1e-12);
    same(`one study, ${names.length} arms: designs`, [r.d.designs[0].within.reason, r.d.designs[0].without.reason, r.d.designs[0].lost.length, r.d.designs[0].parts], ["one_study", "only_design", names.length, []]);
  }
}

// ---- Leave-one-out by hand ----
if (is("3")) {
  const rowOf = (rows, i, opts) => { const [m, studies] = fitEffects(rows, opts); return [whole("leave-one-out by hand", m, studies).l.studies[i], m]; };
  // A loop, τ² = 0: without A − B, its estimate is the indirect one over C, 2 − 0.3, with the variances 4 + 12 added up. V = 16/17 in the full network, which gives (16·1 + 1.7)/17
  const loop = [effect("1", "A", "B", 1, 1), effect("2", "A", "C", 2, 2), effect("3", "C", "B", -0.3, Math.sqrt(12))], [first, m] = rowOf(loop, 0);
  claim("a loop: τ² of all", m.tau2 === 0); same("a loop without A − B", [first.k, first.df, first.tau2, first.I2, first.random.df, first.random.reason, first.lost, first.parts, first.largest.a, first.largest.b, first.reason], [2, 0, 0, NaN, 0, "one_design", [], [[0, 1, 2]], 0, 1, null]);
  near("a loop without A − B: before", first.largest.from, 17.7 / 17, 1e-12); near("a loop without A − B: after", first.largest.to, 1.7, 1e-12); near("a loop without A − B: SE after", first.largest.seTo, 4, 1e-12); near("a loop without A − B: change", first.largest.change, (1.7 - 17.7 / 17) / Math.sqrt(16 / 17), 1e-12);
  // A tie: two studies with the same three arms, one of which finds that treatment `far` differs from the two others, by 1 each. Without it, both comparisons with `far` change equally. The first in
  // the order of the table counts, whatever the names are
  for (const names of [["A", "B", "C"], ["C", "B", "A"], ["B", "C", "A"]]) for (const [far, want] of [[0, [0, 1]], [1, [0, 1]], [2, [0, 2]]]) {
    const pairs = [[0, 1], [0, 2], [1, 2]], [one, m] = rowOf([...pairs.map(([a, b]) => effect("1", names[a], names[b], (a === far) - (b === far), 1)), ...pairs.map(([a, b]) => effect("2", names[a], names[b], 0, 1))], 0);
    same(`ties, ${names}: order of the table`, m.treatments, names); same(`ties, ${names}, ${far}`, [one.largest.a, one.largest.b], want); near(`ties, ${names}, ${far}: change`, Math.abs(one.largest.change), 0.5 / Math.SQRT1_2, 1e-12);
  }
  // A chain of designs: the one in the middle holds it together, and the last one is the only one with D
  const chain = [effect("1", "A", "B", 1, 1), effect("2", "B", "C", 1, 2), effect("3", "C", "D", 1, 3)], [middle] = rowOf(chain, 1), [end] = rowOf(chain, 2);
  same("a chain without the middle", [middle.reason, middle.parts, middle.lost, middle.largest.a], ["parts", [[0, 1], [2, 3]], [], null]); same("a chain without the end", [end.reason, end.parts, end.lost, [end.largest.a, end.largest.b]], [null, [[0, 1, 2]], [3], [0, 1]]);
  near("a chain without the end: no change", end.largest.change, 0, 1e-12);
  const [both] = rowOf([effect("1", "A", "B", 1, 1), ...[["A", "C", 2], ["A", "D", 3], ["C", "D", 1]].map(([a, b, y]) => effect("2", a, b, y, 1)), effect("3", "D", "E", 1, 1), effect("4", "B", "F", 1, 1)], 1);
  same("a treatment lost and the others in parts", [both.reason, both.lost, both.parts.map(p => p.length)], ["parts", [2], [3, 2]]);
  // Two studies: one is left
  const [left] = rowOf([effect("1", "A", "B", 1, 1), effect("2", "A", "B", 3, 1)], 0); same("one of two studies", [left.k, left.df, left.tau2, left.I2, left.largest.to], [1, 0, 0, NaN, 3]);
  // The estimator of the full network, and no matter which distribution or level
  const spread = [effect("1", "A", "B", 1, 0.1), effect("2", "A", "C", 2, 0.2), effect("3", "C", "B", 0, 0.3), effect("4", "A", "B", 3, 0.1), effect("5", "A", "C", 1, 0.2)], estimators = ["REML", "ML", "DL", "PM"].map(method => rowOf(spread, 0, { method })[0].tau2);
  claim("the estimator of the full network", new Set(estimators).size === 4 && estimators.every(x => x > 0), estimators); same("t intervals at 90%", rowOf(spread, 0, { ciMethod: "t", alpha: 0.1 })[0], rowOf(spread, 0)[0]);

  // No convergence without the last study (the data of run-network.mjs; see there): no numbers, and with another estimator there are. And if τ² of all did not converge, but it does without a study
  const arm = (study, treatment, mean, sd, n) => ({ study, treatment, mean, sd, n }), rows = [arm("1", "A", 0.01, 5.1, 2), arm("1", "B", 0.95, 0.067, 24), arm("2", "B", -0.94, 0.007, 20), arm("2", "C", 1.6, 0.027, 13), arm("3", "A", 0.45, 29, 24), arm("3", "B", -2.46, 0.016, 22)];
  const four = networkArms([...rows, arm("4", "B", 0, 1, 20), arm("4", "C", 1, 1, 20)], "MD").studies, three = networkArms(rows, "MD").studies, fit = (studies, method) => networkMeta(studies, { method });
  claim("no convergence: of all", fit(four, "REML").convergence.converged && !fit(three, "REML").convergence.converged);
  same("no convergence without a study", [wholeWithout("no convergence", fit(four, "REML"), four).studies[3].reason, wholeWithout("no convergence, ML", fit(four, "ML"), four).studies[3].reason], ["no_convergence", null]);
  const unsettled = wholeWithout("no convergence of all", fit(three, "REML"), three).studies; claim("no convergence of all, but without a study", unsettled.some(x => x.reason === null && Number.isFinite(x.largest.change)), JSON.stringify(unsettled.map(x => x.reason)));
}

// ---- Ranks: relations and special cases ----
if (is("3")) {
  const { studies } = dataOf(networks.find(n => n.network === "random MD 1")), fit = (studies, opts) => networkMeta(studies, { ciMethod: "t", ...opts }), m = fit(studies), first = networkRanks(m, true);
  for (let i = 0; i < 7; i++) Math.random(); networkRanks(fit(studies.slice(1)), false);
  same("ranks: the same again", networkRanks(m, true), first);
  same("ranks: large values are better", networkRanks(m, false).ranks.map(row => [...row].reverse()), first.ranks); claim("ranks: the direction", networkRanks(m, false).smallIsGood === false);
  // The same data in another order: other draws of the same distribution. Both are off by their own error
  for (const name of m.treatments) { const other = fit(withFirst(shuffled(studies), name)), { ranks } = networkRanks(other, true); sameRanks(`ranks, ${name} first`, m.treatments.map(x => ranks[other.treatments.indexOf(x)]), first.ranks, DRAWS, "ranks in another order, simulation SEs"); }
  for (const unit of [1e-30, 1e30]) sameRanks(`ranks, times ${unit}`, networkRanks(fit(inUnits(studies, unit)), true).ranks, first.ranks, DRAWS, "ranks in other units, simulation SEs");
  // Two treatments with t = −1 and df = 1, where P(T < −1) = 1/4; with the normal distribution Φ(−1) = 0.158655
  const two = (dist, df) => ({ ...networkMeta(networkContrasts([effect("1", "A", "B", -1, 1)], "MD").studies), dist, df }), p = (dist, df) => networkRanks(two(dist, df), true).ranks[1][0];
  near("ranks: normal", p("z", 0), 0.158655254, rankLimit(0.1587)); for (const [df, want] of [[1, 0.25], [2, 0.211324865], [3, 0.195501109], [30, 0.162654307]]) near(`ranks: t with ${df} df`, p("t", df), want, rankLimit(want));      // R: pt(-1, df)
  // The effects of B and C against A are drawn with an SE so large that rounding hides the small difference between them: no ranks rather than wrong ones (B first: 0.27 instead of 0.38)
  const hidden = big => networkRanks(networkMeta(networkContrasts([effect("1", "A", "B", 0, big), effect("2", "B", "C", -0.001, 1e-3)], "MD").studies), true);
  claim("ranks: a difference lost by rounding", [1e12, 1e13, 1e15].every(big => /too extreme/.test(hidden(big).error) && !hidden(big).ranks.length), hidden(1e13).ranks); claim("ranks: a difference that is not lost", [1e3, 1e6, 1e10].every(big => !hidden(big).error));
  // With very unequal variances: B is certainly before C, and A, about which little is known, is before or after both
  const rows = [["1", "A", 0, 1e8], ["1", "B", 5, 1e8], ["2", "B", 0, 1e-4], ["2", "C", 1, 1e-4]].map(([study, treatment, mean, sd]) => ({ study, treatment, mean, sd, n: 100 })), far = networkMeta(networkArms(rows, "MD").studies), { ranks } = networkRanks(far, true);
  claim("ranks: B always before C", Math.abs(ranks[1][0] - 0.5) < 0.01 && ranks[1][2] === 0 && ranks[0][1] === 0 && ranks[2][0] === 0, JSON.stringify(ranks)); wholeRanks("ranks, very unequal variances", far);
  // No result: no direction, no network, or numbers that are too extreme
  for (const direction of [undefined, null, "small", 1]) { const r = networkRanks(m, direction); same("ranks: no direction", r, { error: networkRanking(m, direction).error, smallIsGood: null, draws: 0, ranks: [] }); claim("ranks: no direction, the reason", /Choose whether/.test(r.error)); }
  const none = networkMeta([]); same("ranks: no network", networkRanks(none, true), { error: none.error, smallIsGood: true, draws: 0, ranks: [] });
  const bent = networkRanks({ ...m, se: m.se.map(row => row.map(x => 1.00001 * x)) }, true); claim("ranks: draws that do not have the SEs of the network", /too extreme/.test(bent.error) && !bent.ranks.length);
  const moved = networkRanks({ ...m, est: m.est.map((row, a) => row.map((x, b) => x + (a - b) * 1e-4 * m.se[1][0])) }, true); claim("ranks: nor its estimates", /too extreme/.test(moved.error) && !moved.ranks.length);
  const stopped = { ...m, convergence: { ...m.convergence, converged: false } }; same("ranks without convergence of τ²", networkRanks(stopped, true), first);
}

// ---- Without a result, without convergence, and extreme numbers ----
if (is("3")) {
  const parts = networkMeta(networkContrasts([effect("1", "A", "B", 1, 1), effect("2", "C", "D", 1, 1)], "MD").studies), none = networkMeta([]);
  for (const res of [parts, none]) { claim("no network", !!res.error); same("no network: contributions", networkContributions(res), { error: res.error, studies: [], share: [] }); same("no network: designs", networkDesigns(res), { error: res.error, designs: [] }); same("no network: leave-one-out", networkLeaveOneOut(res, []), { error: res.error, reason: null, studies: [] }); }
  // Without convergence of τ² the shares are those of the last step, and Q does not depend on τ²
  const [m] = fitEffects([effect("1", "A", "B", 1, 0.1), effect("2", "A", "C", 2, 0.2), effect("3", "C", "B", 0, 0.3), effect("4", "A", "B", 3, 0.1), effect("5", "A", "C", 1, 0.2)]), stopped = { ...m, convergence: { ...m.convergence, converged: false, reason: "max_iters" } };
  const others = networkContrasts([effect("1", "A", "B", 1, 0.1), effect("2", "A", "C", 2, 0.2), effect("3", "C", "B", 0, 0.3), effect("6", "A", "B", 3, 0.1), effect("5", "A", "C", 1, 0.2)], "MD").studies;
  for (const wrong of [others, others.slice(1), []]) { const l = networkLeaveOneOut(m, wrong); claim("leave-one-out with other studies", /not the studies/.test(l.error) && l.reason === null && !l.studies.length, JSON.stringify(l)); }
  claim("no convergence: τ²", m.tau2 > 0); same("no convergence: contributions", networkContributions(stopped), networkContributions(m)); same("no convergence: designs", networkDesigns(stopped), networkDesigns(m));
  // SDs over 16 decades: rounding errors gave a study 254% of F against E, all of which comes from another one. No share is better than a wrong one
  const arm = (study, treatment, sd) => ({ study, treatment, mean: 0, sd, n: 5 }), apart = networkMeta(networkArms([arm("0", "D", 1.28e9), arm("0", "A", 2.26), arm("0", "B", 7.9e11), arm("1", "E", 3500), arm("1", "F", 1.82e14),
    arm("2", "A", 0.00162), arm("2", "D", 0.00595), arm("2", "F", 0.0123), arm("2", "B", 8), arm("3", "A", 2.85e7), arm("3", "B", 2.21)], "MD").studies, { method: "DL" }), far = networkContributions(apart);
  claim("shares that do not add up to 1", !apart.error && /too extreme/.test(far.error) && !far.share.length, far.error ?? Math.max(...far.share.flat(2).filter(Number.isFinite)));
  // Numbers that cannot be calculated with: a reason, never half a result
  const broken = networkContributions({ ...m, cov: m.cov.map(row => row.map(g => g.map(() => Infinity))) }); claim("contributions that are not finite", /too extreme/.test(broken.error) && !broken.share.length && !broken.studies.length);
  const useless = (m, list) => ({ ...m, blocks: m.blocks.map((b, s) => list.includes(s) ? { ...b, v: b.v.map(() => Infinity) } : b) });
  const all = networkDesigns(useless(m, [0, 3])); claim("a design that cannot be fitted", /too extreme/.test(all.error) && !all.designs.length);
  const noQ = networkDesigns({ ...m, blocks: m.blocks.map((b, s) => s === 0 ? { ...b, y: [1e200] } : b) }); claim("a design whose Q is not finite", /too extreme/.test(noQ.error) && !noQ.designs.length);
  const [four] = fitEffects([["A", "B"], ["A", "C"], ["C", "B"], ["A", "D"], ["B", "D"]].map(([a, b], i) => effect(`${i}`, a, b, i, 1))), q = networkDesigns(useless(four, [3, 4])).designs;
  same("Q without a design that cannot be calculated", [q[0].without.reason, Number.isNaN(q[0].without.Q), Number.isNaN(q[0].without.df)], ["extreme", true, true]);
  // Sizes up to the limits of the numbers
  let results = 0;
  for (const unit of [1e-150, 1e-100, 1e-9, 1e9, 1e100, 1e150]) for (const only of [false, true]) {
    const { studies } = networkArms([["1", "A"], ["1", "B"], ["1", "C"], ["2", "A"], ["2", "B"], ["3", "B"], ["3", "C"], ["4", "A"], ["4", "C"]].map(([study, treatment], i) => ({ study, treatment, mean: i % 3 * (!only || i < 3 ? unit : 1), sd: !only || i < 3 ? unit : 1, n: 10 })), "MD"), m = networkMeta(studies), where = `times ${unit}${only ? ", one study" : ""}`;
    if (!m.error) {
      for (const x of networkLeaveOneOut(m, studies).studies) claim(`${where}, leave-one-out: numbers or a reason`, x.reason === null ? [x.tau2, x.largest.from, x.largest.to, x.largest.seTo, x.largest.change].every(Number.isFinite) && (x.random.reason === "extreme" || Number.isFinite(x.random.Q)) : ["extreme", "no_convergence"].includes(x.reason) && Number.isNaN(x.tau2), JSON.stringify(x));
      const r = networkRanks(m, true); if (!r.error) wholeRanks(where, m); else claim(`${where}: no ranks`, !r.ranks.length && /too extreme/.test(r.error), r.error);
    }
    if (!m.error) { results++; const c = networkContributions(m), d = networkDesigns(m); if (!c.error && !d.error) whole(where, m, studies); else claim(where, (!c.error || typeof c.error === "string" && !c.share.length) && (!d.error || typeof d.error === "string" && !d.designs.length)); }
  }
  claim("sizes up to the limits: results", results >= 8, results);
}

if (is("2")) claim("leave-one-out of random networks", wanted.results > 400 && wanted.parts > 8 && wanted.lost > 2 && wanted.otherOrder > 40 && wanted.uneven > 100 && tied.same > 2000, JSON.stringify([wanted, tied]));
if (is("3")) claim("leave-one-out of other kinds", wanted.results > 400 && wanted.parts > 3 && wanted.lost > 5 && wanted.oneStudy >= 3 && wanted.noDf > 20 && wanted.noChange > 5 && tied.same > 500, JSON.stringify([wanted, tied]));
const largest = Object.entries(worst).map(([kind, x]) => `${kind} ${x.toExponential(1)}`).join("; ");
console.log(failed ? `→ FAIL: ${failed} of ${checks} checks failed` : `✅ Contributions of studies and designs, leave-one-out and ranks: ${checks} comparisons with R and with exact numbers, and relations, agree`);
console.log(`   Largest differences: ${largest}`);
process.exit(failed ? 1 : 0);
