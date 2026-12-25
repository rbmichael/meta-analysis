// =============================================================================
// run-relations.mjs — do the results change as they should when the data change? (other order, units, sign, labels, confidence level, …)
//
//   node js/tests/harness/run-relations.mjs                       a small fixed set, about 7 s, also part of run_tests.mjs
//   node js/tests/harness/run-relations.mjs <datasets> <seed>     that many random datasets of each kind; 12 take about a minute
//
// Another seed gives other datasets, so parts can run side by side: for s in 1 2 3 4 5 6; do node js/tests/harness/run-relations.mjs 12 $s & done; wait
// Run it after a change in js/stats or js/core. The relations, their tolerances and their exceptions are in relations.mjs.
//
// After a failure: `seed` and `dataset` in the message give the same data again. Find the cause before anything else: the app is wrong, or the relation
// does not hold for that method (then say why in relations.mjs). Never just a wider tolerance.
// =============================================================================
import { check, SUITES, NO_VALUE } from "./relations.mjs";

const [datasets, seed] = process.argv.slice(2).map(Number), fixed = !process.argv[2];
if (!fixed && !(datasets > 0 && Number.isInteger(seed))) { console.log("Usage: run-relations.mjs [datasets seed]"); process.exit(1); }

// The fixed set has fewer datasets for what takes long
const SLOW = /half-normal|negative exponential|power|beta|other priors/;
const PARTS = fixed
  ? [["tables", 60], ["studies", 3, name => !SLOW.test(name)], ["studies", 1, name => SLOW.test(name)], ["multivariate", 2], ["GLMM", 3], ["permutation", 2]]
  : [["studies", datasets], ["multivariate", datasets], ["GLMM", datasets], ["permutation", datasets], ["tables", 20 * datasets]];

const count = { checks: 0, pairs: 0, ends: 0, seen: new Set() }, failures = new Map(), start = performance.now();
for (const [suite, n, which] of PARTS)
  check(n, fixed ? 23 : seed, (kind, analysis, relation, text, difference) => {
    const key = `${analysis}, ${relation}`, e = failures.get(key) ?? { n: 0, worst: -1 };
    e.n++;
    if (difference > e.worst) Object.assign(e, { worst: difference, text });
    failures.set(key, e);
  }, { count, suites: [suite], which });

for (const [key, { n, worst, text }] of failures) console.log(`❌ ${key}: ${n} result${n > 1 ? "s" : ""}; largest difference ${worst.toPrecision(2)}: ${text}`);

// Some searches end in another place for the changed data: a likelihood with several maxima, or a search that says it did not finish. That is rare: 0.1% of the
// pairs of fits with these models, and none in the fixed set. If there are more, a search has become worse
const many = count.ends > (fixed ? 0 : 3 + 0.005 * count.pairs);
if (many) console.log(`❌ ${count.ends} of ${count.pairs} pairs of fits ended in different places`);

// A result that never had a value was not checked: a name that does not exist (any more), or an analysis that gives nothing. That fails in the fixed set, which has
// all analyses and always the same data. In a random run it can be chance, such as trim-and-fill without any study to fill in, so there it is only said
const empty = Object.values(SUITES).flatMap(s => s.analyses).flatMap(a => Object.keys(a.kinds).filter(f => !NO_VALUE[f] && !count.seen.has(`${a.name}: ${f}`)).map(f => `${a.name}: ${f}`));
const unchecked = fixed && empty.length > 0;
if (empty.length) console.log(`${unchecked ? "❌" : "Note:"} never a value, so not checked: ${empty.join("; ")}`);

const failed = failures.size > 0 || many || unchecked;
console.log(`${failed ? "❌ SOME RELATIONS DO NOT HOLD → FAIL" : "✅ ALL RELATIONS HOLD"}: ${count.checks} checks${fixed ? "" : `, seed ${seed}`}, ${((performance.now() - start) / 1000).toFixed(0)} s`
  + (count.ends ? `; ${count.ends} of ${count.pairs} pairs of fits ended in different places and were not compared` : ""));
process.exit(failed ? 1 : 0);
