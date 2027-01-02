// =============================================================================
// network-screen.mjs — the result tables of Network mode on the screen against the numbers of R, for run-ui-network.mjs and run-ui-network-effects.mjs
//
// Expected values are entries of js/tests/crosscheck_network.json: `analyses` (study arms) or `contrasts` (reported effects), which have the same fields.
// Contributions of studies, designs, leave-one-out and rank probabilities: js/tests/crosscheck_network_studies.json, for the networks that it has.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, screenText, chk } from "./ui-test-env.mjs";
import { networkState } from "../../ui/ui-network.js";
import { networkRanks } from "../../stats/analysis.js";

export const AREAS = ["networkSummary", "networkEstimates", "netLeague", "netRanking", "netContributions", "netLeaveOneOut", "netInconsistency", "networkFunnelNote", "netFunnel", "netStudies"];
export const STUDIES = JSON.parse(readFileSync(new URL("../crosscheck_network_studies.json", import.meta.url)));
export const studiesOf = (ref, measure) => STUDIES.networks.find(n => n.network === (ref.network ?? ref.name) && n.measure === measure && n.from === (ref.network ? "analyses" : "contrasts"));
export const checked = { contributions: 0, designs: 0, leaveOneOut: 0, ranks: 0, simulated: 0 };          // how many screens had their numbers compared
export const allText = () => AREAS.map(screenText).join(" ");
// The n-th table of an area as texts
export const shownTable = (id, n = 0) => {
  const t = $(id).querySelectorAll("table")[n];
  return t ? { head: [...t.tHead.rows[0].cells].map(c => c.textContent), rows: [...t.tBodies[0].rows].map(r => [...r.cells].map(c => c.textContent)) } : { head: [], rows: [] };
};
// Is this what R's x looks like? As many decimals as the app promises, and within half a unit of the last one (and R's own accuracy)
export const agrees = (shown, x, digits = 3) => {
  if (x === null || Number.isNaN(x)) return shown === "—";
  const power = /^(-?\d\.\d\d)\u00a0×\u00a010(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(shown);      // 2.58 × 10⁻⁷: three significant digits
  if (power) {
    const exponent = (power[2] ? -1 : 1) * Number([...power[3]].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).join(""));
    return Math.abs(Number(power[1]) - x / 10 ** exponent) <= 0.005 + 1e-6 * Math.abs(x / 10 ** exponent);
  }
  if (shown === "< .001") return x < 0.001 + 1e-9;
  if (shown === "> .999") return x > 0.999;
  const m = /^-?\d*\.?(\d*)%?$/.exec(shown);
  return !!m && m[1].length >= (shown.endsWith("%") ? 1 : digits) && Math.abs(parseFloat(shown) - x) <= 0.5 * 10 ** -m[1].length + 1e-6 * Math.max(1, Math.abs(x));
};
// The numbers of "0.831 [0.496, 1.390]", of a cell or of several
export const parts = (...cells) => cells.join(" ").replace(/[[\]]/g, "").split(/,? /).filter(Boolean);
export const all = (cells, values) => { const shown = parts(...cells); return shown.length === values.length && shown.every((s, i) => agrees(s, values[i])); };
const wrongList = list => list.slice(0, 4).join("; ");

// "0.100, 95% CI [0.042, 0.255]" after `before` (and `after`, between the number and its interval): are the number and the limits R's?
export const withInterval = (text, before, after, level, values, digits) => {
  const m = text.match(new RegExp(`${before}([^,|(]+?)${after}, ${level}% CI \\[([^,\\]]+), ([^\\]]+)\\]`));
  return !!m && m.slice(1).every((shown, i) => agrees(shown, values[i], digits));
};

// What R has for one comparison, a − b, by names. ci: the limits of each interval, "normal" or "t" with the quantile of the file
export function inR(ref, { method = "REML", level = 95, t = false } = {}) {
  const fit = ref.fits[method], at = name => ref.treatments.indexOf(name), n = ref.treatments.length;
  const pair = (a, b) => { const [i, j] = [at(a), at(b)].sort((x, y) => x - y); return { p: ref.pairs.a.findIndex((x, p) => x === i && ref.pairs.b[p] === j), sign: at(a) < at(b) ? 1 : -1 }; };
  const limits = fit[level === 95 ? "ci" : `ci${level}`];
  const crit = (limits[t ? "t" : "normal"][1][0] + fit.est[0]) / fit.se[0];            // of the first treatment against the first other one
  return {
    fit, crit, at, n,
    est: (a, b) => { const { p, sign } = pair(a, b); return sign * fit.est[p]; },
    se: (a, b) => fit.se[pair(a, b).p],
    k: (a, b) => ref.pairs.k[pair(a, b).p],
    pair, limits,
  };
}
export const backOf = measure => ["OR", "RR", "IRR", "HR"].includes(measure) ? Math.exp : x => x;

// A share as the screen shows it, against R's fraction, which is rounded to 11 decimals: a share of 0 is no "<0.1%"
export const agreesShare = (shown, x) => shown === "<0.1%" ? x > 0 && x < 0.0005 + 1e-9 : shown === "0.0%" ? Math.abs(x) <= 1e-9 : /^\d+\.\d%$/.test(shown) && Math.abs(parseFloat(shown) - 100 * x) <= 0.05 + 1e-7;

// The table of contributions against the reference, and that of the designs. entry: studiesOf()
function checkStudyTables(note, entry, ref, r, method, reference, order) {
  const shares = entry.contributions[method];
  if (shares) {
    checked.contributions++;
    const table = shownTable("netContributions"), others = order.filter(x => x !== reference);
    if (table.head.join() !== ["Study", ...others.map(x => `${x} vs ${reference}`)].join()) note("contributions, header", table.head);
    if (table.rows.map(x => x[0]).join() !== entry.studies.join()) note("contributions, studies", table.rows.map(x => x[0]));
    table.rows.forEach(([study, ...cells], s) => cells.forEach((shown, j) => {
      const x = shares[s]?.[r.pair(others[j], reference).p];
      if (x === undefined || !agreesShare(shown, x)) note(`contribution of ${study} to ${others[j]}`, `${shown}, R ${x}`);
    }));
  }
  checked.designs++;
  const designs = shownTable("netInconsistency", 2).rows, key = names => [...names].sort().join(" | ");
  if (designs.length !== entry.designs.length) note("designs, rows", `${designs.length}, R ${entry.designs.length}`);
  for (const d of entry.designs) {
    const names = d.treatments.map(i => entry.treatments[i]);
    const row = designs.find(x => key(x[0].replace(/\u00a0[ᵃᵇᶜᵈᵉ]+$/, "").split(" vs ")) === key(names));
    if (!row) { note("design", `${key(names)} is not there`); continue; }
    const [, k, q, df, p, q2, df2, p2] = row;
    if (+k !== d.k) note(`design ${key(names)}, studies`, k);
    if (d.within?.df ? !(agrees(q, d.within.Q) && +df === d.within.df && agrees(p, d.within.p)) : [q, df, p].join() !== "—,0,—") note(`design ${key(names)}, within`, `${q} ${df} ${p}, R ${JSON.stringify(d.within)}`);
    const w = d.without;
    if (d.same ? [q2, df2, p2].join() !== "—,—,—" : w.df === 0 ? [q2, df2, p2].join() !== "—,0,—" : !(agrees(q2, w.Q) && +df2 === w.df && agrees(p2, w.p))) note(`design ${key(names)}, without it`, `${q2} ${df2} ${p2}, R ${JSON.stringify(w)}`);
    // A letter on the name, and its line below the table, where the Q between designs needs a word. Without any design to locate, one sentence instead
    const testable = entry.designs.some(x => !x.same), said = !testable ? []
      : d.same ? ["says nothing about inconsistency"] : w.df === 0 ? ["no inconsistency is left to test"] : [...d.parts ? ["falls into parts"] : [], ...d.lost ? ["at least one treatment is in no study"] : []];
    const letters = [...(row[0].match(/\u00a0([ᵃᵇᶜᵈᵉ]+)$/)?.[1] ?? "")];
    const lines = $("netInconsistency").querySelectorAll(".reg-note"), below = lines[lines.length - 1].innerHTML.split("<br>");
    if (letters.length !== said.length || !said.every((words, i) => below.some(line => line.startsWith(`${letters[i]} `) && line.includes(words)))) note(`design ${key(names)}, notes`, `${row[0]}: ${letters} for ${said}; ${below}`);
  }
}

// The leave-one-out table against R, which has the values of the full network too
function checkLeaveOneOut(note, entry, ref, r, method, reference, order, back) {
  const list = entry.leaveOneOut?.[method];
  if (!list) return;
  checked.leaveOneOut++;
  const table = shownTable("netLeaveOneOut"), lines = ($("netLeaveOneOut").querySelector(".reg-note")?.innerHTML ?? "").split("<br>");
  if (table.head.join() !== "Without study,τ²,I²,p inconsistency,Comparison that changes most,With all studies,Without it,Change in SEs") note("leave-one-out, header", table.head);
  if (table.rows.length !== list.length) note("leave-one-out, rows", `${table.rows.length}, R ${list.length}`);
  // The full network, above the notes
  const full = lines[0], tau2 = full.match(/τ² = ([^,]+),/)?.[1], I2 = full.match(/I² = ([^,]+?%)/)?.[1], p = full.match(/p of inconsistency (?:= )?((?:&lt; |&gt; )?[\d.]+?)\.(?: |$)/)?.[1]?.replace("&lt;", "<").replace("&gt;", ">");
  if (ref.df > 0 ? !agrees(tau2 ?? "", r.fit.tau2) || !agrees(I2 ?? "", r.fit.I2, 1) || (ref.Q.random.df ? !agrees(p ?? "", ref.Q.random.p) : p !== undefined) : !full.includes("no degrees of freedom")) note("leave-one-out, all studies", full);
  list.forEach((x, s) => {
    const row = table.rows[s];
    if (!row) return;
    const [label, ...cells] = row, study = label.replace(/\u00a0[ᵃᵇᶜᵈᵉᶠᵍ]+$/, ""), letters = [...(label.match(/\u00a0([ᵃᵇᶜᵈᵉᶠᵍ]+)$/)?.[1] ?? "")], where = `without ${study}`;
    const marked = words => letters.some(letter => lines.some(line => line.startsWith(`${letter} `) && line.includes(words)));
    if (study !== entry.studies[s]) note("leave-one-out, study", `${study}, R ${entry.studies[s]}`);
    const gone = (x.lost ?? []).map(i => entry.treatments[i]);
    if (x.parts) {
      if (cells.some(c => c !== "—") || !marked("fall into parts") || !lines.some(line => line.includes(`${study} (part 1: `)) || !gone.every(name => lines.some(line => line.includes(name)))) note(where, `parts: ${row}`);
      return;
    }
    const [t2, i2, pShown, comparison, before, after, change] = cells;
    if (x.df > 0 ? !agrees(t2, x.tau2) || !agrees(i2, x.I2, 1) : t2 !== "—" || i2 !== "—" || !marked("no degrees of freedom")) note(`${where}, τ² and I²`, `${t2} ${i2}, R ${x.tau2} ${x.I2}`);
    if (x.random.p === null ? pShown !== "—" : !agrees(pShown, x.random.p)) note(`${where}, p`, `${pShown}, R ${x.random.p}`);
    if (gone.length ? !marked("in no other study") || !lines.some(line => line.includes(`${study} (`) && gone.every(name => line.includes(name))) : marked("in no other study")) note(`${where}, lost`, `${label}, R ${gone}`);
    if (Math.abs(x.largest.change) < 1e-7) {
      if ([comparison, before, after, change].join() !== "No estimate changes,—,—,0.000") note(`${where}, nothing changes`, [comparison, before, after, change]);
      return;
    }
    const names = p => [ref.treatments[ref.pairs.a[p]], ref.treatments[ref.pairs.b[p]]], [one, other] = comparison.split(" vs ");
    const [a, b] = names(x.largest.pair), sign = one === a && other === b ? 1 : one === b && other === a ? -1 : 0;
    if (!sign) { note(`${where}, comparison`, `${comparison}, R ${a} and ${b}`); return; }
    // The reference second, otherwise the treatment listed first
    if (a === reference || b === reference ? other !== reference : order.indexOf(one) > order.indexOf(other)) note(`${where}, direction`, comparison);
    if (!agrees(before, back(sign * x.largest.from)) || !agrees(after, back(sign * x.largest.to)) || !agrees(change.replace(/^\+/, ""), sign * x.largest.change)) note(`${where}, estimates`, `${before} ${after} ${change}, R ${sign * x.largest.from} ${sign * x.largest.to} ${sign * x.largest.change}`);
    if ((sign * x.largest.change > 0) !== change.startsWith("+")) note(`${where}, sign`, change);
  });
}

// A probability as the screen shows it: a whole percent, never 0% or 100%
const wholePercent = p => Math.round(100 * p) < 1 ? "<1%" : Math.round(100 * p) > 99 ? ">99%" : `${Math.round(100 * p)}%`;
// The rank probabilities: every cell as networkRanks() has it, and against R, whose ranks (with REML) are exact or from another simulation
function checkRanks(note, entry, ref, method, t, better, order) {
  const tables = $("netRanking").querySelectorAll("table").length;
  if (!better) { if (tables > 1 || $("netRanking").querySelectorAll("h4").length !== 1) note("ranks", "there are some, without a direction"); return; }
  const table = shownTable("netRanking", 1), { res } = networkState.last, own = networkRanks(res, better === "small").ranks;
  if (table.head.join() !== ["Treatment", ...order.map((_, i) => `Rank ${i + 1}`)].join() || table.rows.map(x => x[0]).join() !== order.join()) { note("ranks, header or order", `${table.head} / ${table.rows.map(x => x[0])}`); return; }
  checked.ranks++;
  for (const [name, ...cells] of table.rows) cells.forEach((shown, i) => { if (shown !== wholePercent(own[res.treatments.indexOf(name)][i])) note(`rank ${i + 1} of ${name}`, `${shown}, the function ${own[res.treatments.indexOf(name)][i]}`); });
  const R = method === "REML" ? entry?.ranks : null, want = R?.[res.dist === "t" ? "t" : "normal"];
  if (!want) return;
  checked.simulated++;
  for (const [name, ...cells] of table.rows) cells.forEach((shown, i) => {
    // R's ranks take small values as better
    const p = want[entry.treatments.indexOf(name)][better === "small" ? i : order.length - 1 - i], slack = 500 * Math.sqrt(p * (1 - p) * (1 / 1e5 + (R.exact ? 0 : 1 / R.draws))) + 1e-3;
    const ok = shown === "<1%" ? 100 * p < 0.5 + slack : shown === ">99%" ? 100 * p > 99.5 - slack : Math.abs(parseFloat(shown) - 100 * p) <= 0.5 + slack;
    if (!ok) note(`rank ${i + 1} of ${name} in R`, `${shown}, R ${100 * p}`);
  });
}

// Every table of the screen against R, except that of the studies: that is for checkStudies(note, settings). ref: the entry of crosscheck_network.json; settings: of the run; reference: a name. The file has the splits for REML and DL only: for the others, the
// direct estimates are not compared
export function checkScreen(name, ref, measure, { method = "REML", level = 95, t = false, better = "small", reference }, checkStudies) {
  const r = inR(ref, { method, level, t }), back = backOf(measure), names = ref.treatments;
  const what = `${name}, ${measure}, ${method}, ${level}% ${t ? "t" : "z"}, ${better}`;
  const scores = (t ? r.fit.pscoreT : r.fit.pscore).map(s => better === "small" ? s : 1 - s);
  const order = better ? names.map((_, i) => i).sort((a, b) => scores[b] - scores[a]).map(i => names[i]) : networkState.last.res.treatments;
  const wrong = [];
  const note = (where, got) => wrong.push(`${where}: ${got}`);

  // Summary
  const summary = screenText("networkSummary"), line = label => (summary.match(new RegExp(`${label}: (.*?)(?= (?:[A-Z]|I²|Q|τ)[^:]*:|$)`)) ?? [])[1] ?? "";
  const tau2 = r.fit.tau2, head = summary.match(/(\d+) stud(?:y|ies) · (\d+) treatments · (?:τ² = (\S+) \((\w+)\)|(τ² cannot be estimated))/);
  if (!head || +head[1] !== ref.k || +head[2] !== r.n || (ref.df > 0 ? !agrees(head[3] ?? "", tau2) || head[4] !== method : !head[5])) note("headline", summary.slice(0, 120));
  if (ref.df > 0) {
    // With their intervals, which are the same for every estimator: τ² stands above the rows
    if (!withInterval(summary, "τ² = ", ` \\(${method}\\)`, level, [tau2, ...ref.interval.tau2[level]])) note("interval of τ²", summary.slice(0, 160));
    if (!withInterval(summary, "I²: ", "", level, [r.fit.I2, ...ref.interval.I2[level]], 1)) note("I² and its interval", line("I²"));
    if (!agrees(line("τ").split(" ")[0], Math.sqrt(tau2))) note("τ", line("τ"));
    const q = summary.match(/Q \(heterogeneity and inconsistency\): (\S+) \(df = (\d+)\), p ([=<>]) (\S+)/);
    if (!q || !agrees(q[1], ref.Q.total.Q) || +q[2] !== ref.Q.total.df || !agrees(q[3] === "=" ? q[4] : `${q[3]} ${q[4]}`, ref.Q.total.p)) note("Q", q?.[0]);
  }
  if (!summary.includes(`Designs: ${ref.designs.length}`)) note("designs", summary);
  if (!summary.includes(`Comparisons with direct evidence: ${ref.pairs.k.filter(Boolean).length} of ${r.n * (r.n - 1) / 2}`)) note("direct comparisons", summary);

  // Estimates against the reference
  const estimates = shownTable("networkEstimates");
  const others = order.filter(x => x !== reference);
  if (estimates.rows.map(x => x[0]).join() !== others.map(x => `${x} vs ${reference}`).join()) note("estimates, order", estimates.rows.map(x => x[0]));
  if (estimates.head[3] !== `${level}% CI`) note("estimates, header", estimates.head);
  estimates.rows.forEach(([, k, est, ci, p, pi], i) => {
    const a = others[i], e = r.est(a, reference), se = r.se(a, reference), lo = e - r.crit * se, hi = e + r.crit * se;
    const pValue = reference === names[0] ? r.limits === r.fit.ci ? r.fit.ci[t ? "pT" : "p"][r.at(a) - 1] : null : null;
    if (+k !== r.k(a, reference) || !all([est, ci], [back(e), back(lo), back(hi)])) note(`estimate ${a}`, `${k} ${est} ${ci}, R ${back(e)} ${back(lo)} ${back(hi)}`);
    if (pValue !== null && !agrees(p, pValue)) note(`p ${a}`, `${p}, R ${pValue}`);
    if (reference === names[0]) {                             // the file has the limits against the first treatment
      const j = r.at(a) - 1, L = r.limits[t ? "t" : "normal"], P = r.limits.prediction;
      if (!all([ci], [back(L[0][j]), back(L[1][j])])) note(`CI in R ${a}`, `${ci}, R ${back(L[0][j])} ${back(L[1][j])}`);
      if (ref.df > 0 ? !all([pi], [back(P[0][j]), back(P[1][j])]) : pi !== "—") note(`PI ${a}`, `${pi}, R ${back(P?.[0][j])} ${back(P?.[1][j])}`);
    }
  });

  // League table: names, then both triangles
  const league = shownTable("netLeague"), split = ref.splits[method];
  if (league.head.slice(1).join() !== order.join() || league.rows.map(x => x[0]).join() !== order.join()) note("league, order", league.head);
  const directOf = (a, b) => {                              // a − b from the studies of both, or null
    const { p, sign } = r.pair(a, b), i = ref.splits.direct.indexOf(p);
    return i < 0 ? null : { est: split && sign * split.dir[i], se: split?.seDir[i], i, sign };
  };
  league.rows.forEach((row, i) => order.forEach((column, j) => {
    const shown = row[j + 1], own = order[i];
    if (i === j) { if (shown !== own) note("league, diagonal", shown); return; }
    if (i > j) {                                              // the column treatment against the row treatment
      const e = r.est(column, own), se = r.se(column, own);
      if (!all([shown], [back(e), back(e - r.crit * se), back(e + r.crit * se)])) note(`league ${own} / ${column}`, `${shown}, R ${back(e)}`);
    } else {                                                  // the row treatment against the column treatment, direct
      const d = directOf(own, column);
      if (d && !split) return;
      if (d ? !all([shown], [back(d.est), back(d.est - r.crit * d.se), back(d.est + r.crit * d.se)]) : shown !== "—") note(`league ${own} / ${column}, direct`, `${shown}, R ${d && back(d.est)}`);
    }
  }));

  // Ranking
  const ranking = shownTable("netRanking");
  if (!better) { if (ranking.rows.length) note("ranking", "there is one"); }
  else if (ranking.rows.map(x => x[1]).join() !== order.join() || !ranking.rows.every(([rank, name, score], i) => +rank === i + 1 && agrees(score, scores[r.at(name)]))) note("P-scores", JSON.stringify(ranking.rows));

  // Heterogeneity and inconsistency
  const tests = shownTable("netInconsistency").rows, Q = [ref.Q.total, ref.Q.within, ref.Q.between, ref.Q.random];
  tests.forEach(([source, q, df, p], i) => {
    const none = !Q[i].df;
    if (+df !== Q[i].df || (none ? q !== "—" || p !== "—" : !agrees(q, Q[i].Q) || !agrees(p, Q[i].p))) note(source, `${q} ${df} ${p}, R ${Q[i].Q} ${Q[i].df} ${Q[i].p}`);
  });
  if (tests.length !== 4) note("tests", tests.length);
  if (ref.Q.within.df > 0 && ref.Q.between.df > 0) {
    const said = screenText("netInconsistency").match(/τ² = (\S+) within designs/)?.[1];
    if (!said || !agrees(said, ref.Q.random.tau2)) note("τ² within designs", said);
  }

  // Direct against indirect evidence
  const rows = shownTable("netInconsistency", 1).rows;
  if (rows.length !== ref.splits.direct.length) note("split, rows", `${rows.length}, R ${ref.splits.direct.length}`);
  for (const [label, k, direct, indirect, network_, share, diff, ci, p] of split ? rows : []) {
    const [a, b] = label.replace(/\s[ᵃᵇᶜ]$/, "").split(" vs "), d = directOf(a, b), mark = /\s[ᵃᵇᶜ]$/.test(label);
    if (!d) { note("split", `${label} not in R`); continue; }
    const { p: at } = r.pair(a, b), tested = ref.splits.tested[d.i] && !ref.splits.noIndirect.includes(at), se = r.se(a, b);
    const diffR = tested ? d.sign * split.diff[d.i] : NaN, seDiff = split.seDiff[d.i];
    const shareR = !ref.splits.tested[d.i] ? NaN : 100 * (se / split.seDir[d.i]) ** 2;
    const bad = [+k !== r.k(a, b), !agrees(direct, back(d.est)), !agrees(network_, back(r.est(a, b))), !agrees(indirect, tested ? back(d.sign * split.ind[d.i]) : NaN),
      ref.splits.tested[d.i] ? !agrees(share, shareR, 1) : share !== "—", !agrees(diff, tested ? back(diffR) : NaN), tested ? !all([ci], [back(diffR - r.crit * seDiff), back(diffR + r.crit * seDiff)]) : ci !== "—",
      !agrees(p, tested ? split[t ? "pT" : "p"][d.i] : NaN), mark === tested].findIndex(x => x);
    if (bad >= 0) note(`split ${label}, field ${bad}`, [k, direct, indirect, network_, share, diff, ci, p].join(" | "));
  }

  checkStudies(note, { method, level });
  const entry = studiesOf(ref, measure);
  if (entry) {
    checkStudyTables(note, entry, ref, r, method, reference, order);
    checkLeaveOneOut(note, entry, ref, r, method, reference, order, back);
  }
  checkRanks(note, entry, ref, method, t, better, order);

  const words = AREAS.map(id => $(id).innerHTML.replace(/<[^>]*>/g, " ") + [...$(id).querySelectorAll("*")].map(e => [...e.attributes].map(x => x.value).join(" ")).join(" ")).join(" ");
  const bad = words.match(/undefined|\bNaN\b|\[object/)?.[0];
  if (bad) note("text", bad);
  chk(`${what}: every table as in R`, !wrong.length, wrongList(wrong));
}
