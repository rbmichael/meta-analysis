// =============================================================================
// run-convert.mjs — means and SDs from medians, SEs and CIs (js/core/convert.js) against metafor's conv.fivenum() and R's t.test()
//
//   node js/tests/harness/run-convert.mjs               (under a second, also part of run_tests.mjs)
//
// Reference values: js/tests/crosscheck_convert.json, written by scripts/crosscheck_convert.R. What its fields mean is in its `about`.
// The rest checks each reason, each warning, and that nothing that is typed is replaced.
// =============================================================================
import { readFileSync } from "node:fs";
import { convertGroup, SOURCES } from "../../core/convert.js";

const { groups, widths, raw } = JSON.parse(readFileSync(new URL("../crosscheck_convert.json", import.meta.url), "utf8"));
const TOL = 1e-6;
let checks = 0, failed = 0;
function claim(where, ok, got = "") {
  checks++;
  if (ok) return;
  failed++;
  console.log(`❌ ${where}: ${typeof got === "string" ? got : JSON.stringify(got)}`);
}
// Relative to the value from R, or to `scale` if that is larger: a mean near 0 is as exact as its SD, a test value near 0 as its critical value
const compare = (where, got, want, scale = 0) => claim(where, Math.abs(got - want) <= TOL * Math.max(Math.abs(want), scale), `app ${got}, R ${want}`);
const NONE = [undefined, null];

// ---- Quantiles: every group, both distributions, with and without the test ----
// The one place where R's own digits are not enough: for quantiles this close together on the log scale (1e6 ± 3), conv.fivenum() subtracts two nearly
// equal numbers for the SD, and is off by 8e-5 to 5e-4 of its value. These three SDs are the formulas of Shi et al. (2020b), eqs. 18, 22 and 26, calculated
// apart from the app with 60 and, by someone else, with 70 digits (Python's decimal): the two agree to 15 digits.
const EXACT = { "range, far from 0": 1.3241136281290096, "quartiles, far from 0": 1.574526743903114, "all, far from 0": 1.4429581313697102 };
const counts = { groups: 0, significant: 0, noTest: 0 }, untested = new Set();
for (const { name, kind, values, normal, lognormal } of groups) for (const [dist, want] of [["normal", normal], ["lognormal", lognormal]]) for (const anyway of [false, true]) {
  const where = `${kind}: ${name}, n = ${values.n}, ${dist}${anyway ? ", anyway" : ""}`, got = convertGroup({ ...values, dist, anyway });
  const typed = { mean: values.mean ?? NaN, sd: values.sd ?? NaN };
  const source = from => ["mean", "sd"].map(key => !Number.isNaN(typed[key]) ? "reported" : from);
  const nothing = why => claim(`${where}: ${why}, but`, got.problem && Object.is(got.mean, typed.mean) && Object.is(got.sd, typed.sd) && got.meanFrom === source(null)[0] && got.sdFrom === source(null)[1], got);
  if (!want) { nothing("log-normal with a value of 0 or less"); claim(`${where}: the reason`, /above 0/.test(got.problem), got); continue; }
  counts.groups++;
  // The test
  if (NONE.includes(want.skew.t)) { counts.noTest++; claim(`${where}: a test without one in R`, got.skew === null, got); }
  else if (want.skew.crit === null) claim(`${where}: a test without n`, got.skew === null && !("n" in values), got);
  else {
    if (!got.skew) { claim(`${where}: no test`, false, got); continue; }
    compare(`${where}, test value`, got.skew.t, want.skew.t, want.skew.crit);
    compare(`${where}, critical value`, got.skew.crit, want.skew.crit);
    claim(`${where}, significant`, got.skew.significant === want.skew.significant, got);
  }
  // Mean and SD. R gives an SD of 0 if the quantiles are equal, the app a reason
  const { mean, sd } = want[anyway ? "anyway" : "tested"], blocked = want.skew.significant && !anyway;
  if (sd === null || sd === 0 || blocked && (mean === null || sd === null)) {
    nothing(blocked ? "significant" : sd === 0 ? "an SD of 0" : "no SD in R");
    claim(`${where}: the reason`, /significantly skewed/.test(got.problem) === blocked && /so the SD would be 0/.test(got.problem) === (sd === 0), got);
    counts.significant += blocked;
    continue;
  }
  // No test because q1 = q3: R's numbers all the same, but with a warning
  const estimated = ["mean", "sd"].some(key => !(key in values) && want.anyway[key] !== null), noTest = estimated && NONE.includes(want.skew.t) && "med" in values;
  claim(`${where}: a problem`, got.problem === null, got);
  claim(`${where}: ${noTest ? "no" : "a"} warning`, noTest ? /^q1 and q3 are equal, so it could not be tested/.test(got.warning) : got.warning === null, got);
  if (noTest) untested.add(name);
  if (mean === null) claim(`${where}: a mean without one in R`, Number.isNaN(got.mean) && got.meanFrom === null && !("med" in values), got);
  else { compare(`${where}, mean`, got.mean, mean, sd); claim(`${where}, mean from`, got.meanFrom === source("quantiles")[0], got); }
  if (dist === "lognormal" && name in EXACT) {
    compare(`${where}, SD with 60 digits`, got.sd, EXACT[name]);
    claim(`${where}, SD to 3 digits`, Math.abs(got.sd / sd - 1) < 1e-3, `app ${got.sd}, R ${sd}`);
  } else compare(`${where}, SD`, got.sd, sd);
  claim(`${where}, SD from`, got.sdFrom === source("quantiles")[1], got);
}
claim("the file has groups of each kind", counts.groups > 1000 && counts.significant > 200 && counts.noTest > 40, counts);
claim("the groups without a test because q1 = q3", [...untested].sort().join("; ") === "all, q1 = q3; all, q1 = q3, very skewed; quartiles, q1 = q3, SD reported", [...untested]);
claim("the groups with SDs of 60 digits are in the file", Object.keys(EXACT).every(name => groups.some(g => g.name === name)));

// ---- SE and CI: the mean and SD of the raw data come back ----
for (const { name, n, mean, sd, se, level, lo, hi } of raw) {
  const where = `raw data, ${name}, n = ${n}`, fromSE = convertGroup({ mean, se, n });
  compare(`${where}, SD from the SE`, fromSE.sd, sd);
  claim(`${where}, SE`, fromSE.mean === mean && fromSE.meanFrom === "reported" && fromSE.sdFrom === "se" && fromSE.problem === null && fromSE.skew === null, fromSE);
  level.forEach((l, i) => {
    const got = convertGroup({ lo: lo[i], hi: hi[i], level: l, n }), typed = convertGroup({ mean, lo: lo[i], hi: hi[i], level: l, n });
    compare(`${where}, SD from the ${l}% CI`, got.sd, sd);
    compare(`${where}, mean from the ${l}% CI`, got.mean, mean, sd);
    claim(`${where}, ${l}% CI`, got.meanFrom === "ci" && got.sdFrom === "ci" && got.problem === null && got.warning === null, got);
    claim(`${where}, ${l}% CI beside the mean`, typed.mean === mean && typed.meanFrom === "reported" && typed.sd === got.sd && typed.problem === null && typed.warning === null, typed);
  });
}

// ---- What is typed is never replaced, and which value comes from where: every combination ----
// Unskewed quantiles, and an SE and a CI that would give another SD, so that each source can be told from the others
const PARTS = { mean: { mean: 10.1 }, sd: { sd: 2.5 }, se: { se: 0.4 }, ci: { lo: 9, hi: 11, level: 95 }, range: { min: 4, max: 16.2 }, quartiles: { q1: 8, q3: 12.1 }, median: { med: 10 } }, names = Object.keys(PARTS);
for (let bits = 0; bits < 2 ** names.length; bits++) for (const dist of ["normal", "lognormal"]) {
  const chosen = names.filter((_, i) => bits >> i & 1), on = part => chosen.includes(part), input = Object.assign({ n: 25, dist }, ...chosen.map(part => PARTS[part]));
  const got = convertGroup(input), where = `${chosen.join(" + ") || "nothing"}, ${dist}`;
  const spread = on("range") || on("quartiles"), quantiles = Object.assign({ n: 25, dist }, ...["range", "quartiles", "median"].filter(on).map(part => PARTS[part])), alone = convertGroup(quantiles);
  const wantsMean = !on("mean") && !on("ci"), wantsSD = !on("sd") && !on("se") && !on("ci");
  const fails = on("median") ? !spread && (wantsMean || wantsSD) : spread && wantsSD && dist === "lognormal";
  claim(`${where}: a problem`, !!got.problem === fails, got);
  const meanFrom = on("mean") ? "reported" : fails ? null : on("ci") ? "ci" : spread && on("median") ? "quantiles" : null;
  const sdFrom = on("sd") ? "reported" : fails ? null : on("se") ? "se" : on("ci") ? "ci" : spread ? "quantiles" : null;
  claim(`${where}: from`, got.meanFrom === meanFrom && got.sdFrom === sdFrom, got);
  claim(`${where}: the mean`, Object.is(got.mean, { reported: 10.1, ci: 10, quantiles: alone.mean, null: NaN }[meanFrom]), got);
  claim(`${where}: the SD`, Object.is(got.sd, { reported: 2.5, se: 2, ci: convertGroup({ ...PARTS.ci, n: 25 }).sd, quantiles: alone.sd, null: NaN }[sdFrom]), got);
  claim(`${where}: the test`, spread && on("median") ? got.skew.t === alone.skew.t && !got.skew.significant : got.skew === null, got);
}

// ---- Each reason. Without a problem elsewhere, and with nothing estimated ----
const reason = (what, input, text, keeps = {}) => {
  const got = convertGroup(input), { mean = NaN, sd = NaN } = keeps;
  claim(`${what}: the reason`, text.test(got.problem ?? ""), got);
  claim(`${what}: values`, Object.is(got.mean, mean) && Object.is(got.sd, sd) && got.meanFrom === ("mean" in keeps ? "reported" : null) && got.sdFrom === ("sd" in keeps ? "reported" : null) && got.warning === null, got);
};
const five = { min: 1, q1: 3, med: 5, q3: 7, max: 10, n: 40 }, quartiles = { q1: 3, med: 5, q3: 7, n: 40 }, ci = { lo: 4, hi: 6, level: 95, n: 40 }, without = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([key]) => !keys.includes(key)));
claim("the starting points of the next checks are fine", [five, quartiles, ci].every(x => convertGroup(x).problem === null));
for (const [change, name] of [[{ min: 3.1 }, "min > q1"], [{ q1: 5.1 }, "q1 > median"], [{ med: 7.1 }, "median > q3"], [{ q3: 10.1 }, "q3 > max"]]) reason(name, { ...five, ...change }, /in this order: minimum ≤ q1 ≤ median ≤ q3 ≤ maximum/);
reason("q1 > q3 without a median", { q1: 7, q3: 3, n: 40 }, /in this order/);
reason("min > median without quartiles", { min: 6, med: 5, max: 9, n: 40 }, /in this order/);
for (const key of ["min", "max"]) reason(`all without ${key}`, without(five, key), /both the minimum and the maximum/);
for (const key of ["q1", "q3"]) reason(`all without ${key}`, without(five, key), /both q1 and q3/);
for (const key of ["lo", "hi"]) reason(`CI without ${key}`, without(ci, key), /both limits of the CI/);
reason("median only", { med: 5, n: 40 }, /^The median alone is not enough: enter also q1 and q3 \(or only the width of the IQR\), or the minimum and maximum, or both\.$/);
reason("median only, mean typed", { med: 5, n: 40, mean: 5 }, /median alone is not enough/, { mean: 5 });
reason("CI: limits exchanged", { ...ci, lo: 6, hi: 4 }, /lower limit of the CI must be below/);
reason("CI: equal limits", { ...ci, lo: 6 }, /lower limit of the CI must be below/);
for (const level of [NaN, undefined, 0.95, 80, 100]) reason(`CI at ${level}%`, { ...ci, level }, /level of the CI must be 90, 95 or 99%/);
for (const se of [0, -1]) reason(`SE of ${se}`, { mean: 5, se, n: 40 }, /SE must be above 0/, { mean: 5 });
for (const mean of [3.9, 6.1]) reason(`mean ${mean} outside the CI`, { ...ci, mean }, /mean is outside its CI/, { mean });
for (const mean of [0.9, 10.1]) reason(`mean ${mean} outside min to max`, { ...five, mean }, /mean is not between the minimum and the maximum/, { mean });
reason("CI below the minimum", { ...ci, min: 6, max: 9 }, /middle of the CI is not between the minimum and the maximum/);
reason("CI above the maximum", { ...ci, min: 1, max: 4.5 }, /middle of the CI is not between the minimum and the maximum/);
reason("n = 1 with an SE", { mean: 5, se: 1, n: 1 }, /n must be 2 or more to calculate the SD from the SE/, { mean: 5 });
reason("n = 1 with a CI", { ...ci, n: 1 }, /n must be 2 or more to calculate the SD from the CI/);
reason("no n with an SE", { mean: 5, se: 1 }, /n is needed to calculate the SD from the SE/, { mean: 5 });
reason("no n with a CI", without(ci, "n"), /n is needed to calculate the SD from the CI/);
reason("no n with quartiles", without(quartiles, "n"), /n is needed to estimate/);
reason("n = 4 with quartiles", { ...quartiles, n: 4 }, /n must be 5 or more to estimate/);
reason("n = 4 with quartiles, SD typed", { ...quartiles, n: 4, sd: 2 }, /n must be 5 or more to estimate/, { sd: 2 });
reason("q1 = q3", { ...quartiles, q1: 5, q3: 5 }, /^q1 and q3 are equal, so the SD would be 0/);
reason("min = max", { min: 5, med: 5, max: 5, n: 40 }, /^The minimum and maximum are equal, so the SD would be 0/);
reason("min = max with quartiles", { min: 5, q1: 5, med: 5, q3: 5, max: 5, n: 40 }, /^The minimum and maximum are equal/);
reason("an SD of 0 on the log scale", { ...quartiles, q1: 5, q3: 5, dist: "lognormal" }, /^q1 and q3 are equal/);
reason("log-normal with 0", { ...quartiles, q1: 0, dist: "lognormal" }, /always above 0/);
reason("log-normal without a median", { q1: 3, q3: 7, n: 40, dist: "lognormal", mean: 5 }, /median is needed to estimate from log-normal data/, { mean: 5 });
reason("overflow in log-normal", { min: 1e-200, med: 1, max: 1e200, n: 20, dist: "lognormal" }, /No usable mean and SD/);
reason("overflow in normal", { min: -1.7e308, med: 0, max: 1.7e308, n: 20 }, /No usable mean and SD/);
reason("an unknown distribution", { ...quartiles, dist: "gamma" }, /“gamma” is not a distribution/);
for (const dist of [undefined, ""]) claim(`distribution ${JSON.stringify(dist)} is normal`, JSON.stringify(convertGroup({ ...quartiles, dist })) === JSON.stringify(convertGroup({ ...quartiles, dist: "normal" })));

// Significant: no estimate, also not the SD beside a reported mean, and the test is still there. What helps depends on the data
const skewed = { q1: 2, med: 4, q3: 9, n: 100 };                               // test value 0.43, of the logarithms 0.08; critical value 0.26
// Log-normal is advised only where it helps
const ANYWAY = "choose to estimate anyway, but the result can be far off\\.$", HELPS = new RegExp(`^The data are significantly skewed, so nothing is estimated\\. If log-normal data are plausible, assume that\\. You can also ${ANYWAY}`);
const NO_HELP = new RegExp(`^The data are significantly skewed, so nothing is estimated\\. You can ${ANYWAY}`), LOGS = new RegExp(`^The logarithms of the data are significantly skewed, so nothing is estimated\\. You can ${ANYWAY}`);
reason("significant", skewed, HELPS);
claim("significant: log-normal helps", convertGroup({ ...skewed, dist: "lognormal" }).problem === null);
reason("significant with a negative value", { q1: -1, med: -0.8, q3: 5, n: 100 }, NO_HELP);
for (const [what, input] of [["skewed to the left", { q1: 1, med: 7.8, q3: 9, n: 100 }], ["skewed to the right, also on the log scale", { q1: 3, med: 3.2, q3: 9, n: 100 }]]) {
  reason(what, input, NO_HELP);
  reason(`${what}, log-normal`, { ...input, dist: "lognormal" }, LOGS);
}
reason("significant beside a mean", { ...skewed, mean: 5 }, /significantly skewed/, { mean: 5 });
reason("significant beside an SD", { ...skewed, sd: 4 }, /significantly skewed/, { sd: 4 });
reason("significant beside an SE: no mean", { ...skewed, se: 0.4 }, /significantly skewed/);
claim("significant: the test is given", convertGroup(skewed).skew.significant && convertGroup({ ...skewed, anyway: true }).skew.significant && convertGroup({ ...skewed, anyway: true }).problem === null);
// It does not matter if nothing is needed from the quantiles
for (const [what, input, from] of [["mean and SD", { mean: 5, sd: 4 }, "reported"], ["mean and SE", { mean: 5, se: 0.4 }, "se"], ["CI", { lo: 4, hi: 6, level: 95 }, "ci"]]) {
  const got = convertGroup({ ...skewed, ...input });
  claim(`significant, but ${what} are there`, got.problem === null && got.sdFrom === from && got.mean === 5 && got.skew.significant, got);
}
// An effect type without means: no mean is estimated, so that none can fail
const onlySD = convertGroup({ ...skewed, se: 0.4, needsMean: false }), estimated = convertGroup({ ...quartiles, needsMean: false });
claim("only the SD is needed: from the SE beside skewed quartiles", onlySD.problem === null && onlySD.sd === 4 && Number.isNaN(onlySD.mean) && onlySD.meanFrom === null, onlySD);
claim("only the SD is needed: from the quartiles", estimated.problem === null && estimated.sd === convertGroup(quartiles).sd && Number.isNaN(estimated.mean), estimated);
claim("only the SD is needed: from skewed quartiles", /significantly skewed/.test(convertGroup({ ...skewed, needsMean: false }).problem));
// An SD that is not used (needsSD: false): the test does not stop it, unless the mean comes from the same quantiles
const unused = convertGroup({ ...skewed, mean: 5, needsSD: false }), asked = convertGroup({ ...skewed, mean: 5, anyway: true });
claim("an SD that is not used, beside a reported mean: estimated as it would be anyway", unused.problem === null && unused.mean === 5 && unused.meanFrom === "reported"
  && unused.sdFrom === "quantiles" && unused.sd > 0 && unused.sd === asked.sd && unused.skew.significant && unused.warning === null, unused);
const unusedLog = convertGroup({ q1: 3, med: 3.2, q3: 9, n: 100, mean: 5, dist: "lognormal", needsSD: false });
claim("  also with log-normal data", unusedLog.problem === null && unusedLog.sdFrom === "quantiles" && unusedLog.skew.significant && unusedLog.sd === convertGroup({ q1: 3, med: 3.2, q3: 9, n: 100, dist: "lognormal", anyway: true }).sd, unusedLog);
reason("an SD that is not used, but the mean would come from the skewed quantiles too", { ...skewed, needsSD: false }, /significantly skewed/);
reason("  also beside a typed SD", { ...skewed, sd: 4, needsSD: false }, /significantly skewed/, { sd: 4 });
reason("  also beside an SE", { ...skewed, se: 0.4, needsSD: false }, /significantly skewed/);
reason("an SD that is used, beside a reported mean", { ...skewed, mean: 5, needsSD: true }, /significantly skewed/, { mean: 5 });
// Nor does it stop the study if it cannot be estimated, unless the mean is to come from the same values
const NO_SD = [["only a median", { med: 4, n: 100 }], ["n below 5", { q1: 2, med: 4, q3: 9, n: 4 }], ["q1 = q3 alone", { q1: 5, med: 5, q3: 5, n: 100 }],
  ["all values equal", { min: 5, q1: 5, med: 5, q3: 5, max: 5, n: 100 }], ["no n", { q1: 2, med: 4, q3: 9 }], ["log-normal below 0", { q1: -1, med: 4, q3: 9, n: 100, dist: "lognormal" }],
  ["log-normal without a median", { q1: 2, q3: 9, n: 100, dist: "lognormal" }], ["log-normal too wide for a number", { q1: 1e-300, med: 1, q3: 1e300, n: 100, dist: "lognormal" }]];
for (const [what, values] of NO_SD) {
  for (const [from, beside] of [["a typed mean", { mean: 5 }], ["the mean of a CI", { lo: 4, hi: 6, level: 95, needsMean: true }]]) {
    if (from !== "a typed mean" && !(values.n >= 2)) continue;      // the SD of a CI needs n
    const got = convertGroup({ ...values, ...beside, needsSD: false });
    claim(`an SD that is not used, ${what}, beside ${from}: no problem`, got.problem === null && got.mean === 5
      && (from === "a typed mean" ? got.sdFrom === null && Number.isNaN(got.sd) : got.sdFrom === "ci" && got.sd > 0), got);
  }
  claim(`  but a problem for an SD that is used`, convertGroup({ ...values, mean: 5 }).problem !== null);
  claim(`  and if the mean is to come from the same values`, convertGroup({ ...values, needsSD: false }).problem !== null);
}
claim("an SD that is not used: values that contradict each other are still refused", /./.test(convertGroup({ q1: 9, med: 4, q3: 2, n: 100, mean: 5, needsSD: false }).problem ?? ""));

// ---- The warning: a mean more than 10% of the CI's width from its middle ----
for (const [mean, warns] of [[5, false], [5.19, false], [4.81, false], [5.21, true], [4.79, true]]) for (const extra of [{}, { sd: 3 }, { se: 0.5 }]) {
  const got = convertGroup({ ...ci, ...extra, mean });
  claim(`mean ${mean} in a CI from 4 to 6 ${JSON.stringify(extra)}`, got.problem === null && got.mean === mean && got.sd > 0 && (warns ? /not near the middle of its CI/.test(got.warning) : got.warning === null), got);
}

// ---- The other warning: q1 = q3, so no test for skewness, although something is estimated ----
const equal = { min: 1, q1: 2, med: 2, q3: 2, max: 30, n: 200 }, noTest = /^q1 and q3 are equal, so it could not be tested whether the data are skewed\. If they are, the estimate can be far off\.$/;
for (const [what, input, text] of [["both estimated", {}, noTest], ["anyway", { anyway: true }, noTest], ["log-normal", { dist: "lognormal" }, /whether the logarithms of the data are skewed/],
  ["mean typed", { mean: 3 }, noTest], ["SD typed", { sd: 3 }, noTest], ["mean from the quantiles beside an SE", { se: 0.2 }, noTest], ["only the SD needed", { needsMean: false }, noTest],
  ["mean and SD typed", { mean: 3, sd: 3 }, null], ["mean and SE typed", { mean: 3, se: 0.2 }, null], ["CI", { lo: 2, hi: 4, level: 95 }, null], ["only the SD needed, from the SE", { se: 0.2, needsMean: false }, null],
  ["CI with the mean far from its middle", { mean: 2.1, lo: 2, hi: 4, level: 95 }, /^The mean is not near the middle of its CI[^]*logarithms\.$/]]) {
  const got = convertGroup({ ...equal, ...input });
  claim(`q1 = q3, ${what}`, got.problem === null && got.skew === null && (text ? text.test(got.warning) : got.warning === null), got);
}
claim("q1 = q3 without a median: no test is expected", convertGroup({ min: 1, q1: 2, q3: 2, max: 30, n: 200, mean: 3 }).warning === null);
claim("all values equal: no warning", convertGroup({ min: 2, q1: 2, med: 2, q3: 2, max: 2, n: 200, sd: 3 }).warning === null);

// ---- The width of the IQR: against R, with and without the test ----
const TAIL = "so it could not be tested whether the data are skewed\\. If they are, the estimate can be far off", ONLY_WIDTH = new RegExp(`^Only the width of the IQR is known, ${TAIL}\\.$`);
const BY_MEDIAN = new RegExp(`^Only the width of the IQR is known, ${TAIL}: the median is taken as the mean, which is right only for symmetric data\\.$`), NO_MEDIAN = new RegExp(`^The median is not known, ${TAIL}\\.$`);
const seen = { estimated: 0, median: 0, significant: 0, none: 0 };
for (const { name, kind, values, skew, tested, anyway: all } of widths) for (const anyway of [false, true]) {
  const where = `width of the IQR, ${kind}: ${name}, n = ${values.n}${anyway ? ", anyway" : ""}`, got = convertGroup({ ...values, anyway });
  const range = "min" in values, blocked = skew.significant && !anyway && !("mean" in values && "sd" in values), { mean, sd } = (anyway ? all : tested);
  if (skew.t === null || skew.crit === null) claim(`${where}: a test without one in R`, got.skew === null, got);
  else if (!got.skew) claim(`${where}: no test`, false, got);
  else {
    compare(`${where}, test value`, got.skew.t, skew.t, skew.crit);
    compare(`${where}, critical value`, got.skew.crit, skew.crit);
    claim(`${where}, significant`, got.skew.significant === skew.significant && range, got);
  }
  if (sd === null || sd === 0 || blocked) {
    seen[blocked ? "significant" : "none"]++;
    claim(`${where}: the reason`, (blocked ? /significantly skewed/ : sd === 0 ? /so the SD would be 0\.$/ : /^n (is needed|must be 5 or more) to estimate/).test(got.problem), got);
    claim(`${where}: nothing estimated`, Object.is(got.mean, values.mean ?? NaN) && Object.is(got.sd, values.sd ?? NaN) && got.meanFrom === ("mean" in values ? "reported" : null) && got.sdFrom === ("sd" in values ? "reported" : null), got);
    continue;
  }
  const meanFrom = "mean" in values ? "reported" : !("med" in values) ? null : range ? "quantiles" : "median", sdFrom = "sd" in values ? "reported" : "quantiles";
  seen.estimated++; seen.median += meanFrom === "median";
  claim(`${where}: from`, got.problem === null && got.meanFrom === meanFrom && got.sdFrom === sdFrom, got);
  if (meanFrom) compare(`${where}, mean`, got.mean, mean, sd); else claim(`${where}: a mean without one in R`, Number.isNaN(got.mean) && mean === null, got);
  if (meanFrom === "median") claim(`${where}: the median itself`, got.mean === values.med, got);
  compare(`${where}, SD`, got.sd, sd);
  const warns = sdFrom === "reported" && [null, "reported"].includes(meanFrom) || name.startsWith("all equal") ? null : range ? "med" in values ? null : NO_MEDIAN : meanFrom === "median" ? BY_MEDIAN : ONLY_WIDTH;
  claim(`${where}: the warning`, warns ? warns.test(got.warning) : got.warning === null, got);
}
claim("the file has widths of each kind", seen.estimated > 280 && seen.median > 130 && seen.significant > 20 && seen.none > 8, seen);

// Which value comes from where, beside what else is reported: every combination, for used and unused means and SDs
const WIDTH = { iqr: 4 }, others = names.filter(name => name !== "quartiles");
const parts = { range: convertGroup({ ...PARTS.range, ...PARTS.median, ...WIDTH, n: 25 }), alone: convertGroup({ ...PARTS.median, ...WIDTH, n: 25 }) };
for (let bits = 0; bits < 2 ** others.length; bits++) for (const dist of ["normal", "lognormal"]) for (const needsMean of [true, false]) for (const needsSD of [true, false]) {
  const chosen = others.filter((_, i) => bits >> i & 1), on = part => chosen.includes(part), got = convertGroup(Object.assign({ n: 25, dist, needsMean, needsSD, ...WIDTH }, ...chosen.map(part => PARTS[part])));
  const where = `width + ${chosen.join(" + ") || "nothing"}, ${dist}${needsMean ? "" : ", no mean needed"}${needsSD ? "" : ", SD not used"}`;
  const wantsMean = !on("mean") && !on("ci") && needsMean && on("median"), wantsSD = !on("sd") && !on("se") && !on("ci"), log = dist === "lognormal";
  const fails = log && (wantsMean || wantsSD), unused = !needsSD && (on("mean") || on("ci") || !needsMean), stops = fails && !unused;
  claim(`${where}: a problem`, stops ? got.problem.startsWith("Log-normal data need q1 and q3 themselves, not only the width of the IQR.") && / You can also leave the width out\.$/.test(got.problem) === (on("range") && on("median")) : got.problem === null, got);
  const meanFrom = on("mean") ? "reported" : stops ? null : on("ci") ? "ci" : !wantsMean ? null : on("range") ? "quantiles" : "median";
  const sdFrom = on("sd") ? "reported" : stops ? null : on("se") ? "se" : on("ci") ? "ci" : fails ? null : "quantiles", from = parts[on("range") ? "range" : "alone"];
  claim(`${where}: from`, got.meanFrom === meanFrom && got.sdFrom === sdFrom, got);
  claim(`${where}: the mean`, Object.is(got.mean, { reported: 10.1, ci: 10, quantiles: parts.range.mean, median: 10, null: NaN }[meanFrom]), got);
  claim(`${where}: the SD`, Object.is(got.sd, { reported: 2.5, se: 2, ci: convertGroup({ ...PARTS.ci, n: 25 }).sd, quantiles: from.sd, null: NaN }[sdFrom]), got);
  claim(`${where}: the test`, on("range") && on("median") ? got.skew && !got.skew.significant : got.skew === null, got);
  const estimates = ["quantiles", "median"].includes(meanFrom) || needsSD && sdFrom === "quantiles";
  const warns = !estimates || on("range") && on("median") ? null : on("range") ? NO_MEDIAN : meanFrom === "median" ? BY_MEDIAN : ONLY_WIDTH;
  claim(`${where}: the warning`, warns ? warns.test(got.warning) : got.warning === null, got);
}

// The reasons. What contradicts itself is refused, also if nothing is needed from it
const width = { med: 5, iqr: 4, n: 40 }, five5 = { min: 1, med: 5, max: 10, iqr: 4, n: 40 }, ONE_ONLY = /^Enter both q1 and q3, or only the width of the IQR\.$/, OTHER_WIDTH = /^The width of the IQR is not q3 minus q1\. Correct it, or leave it out\.$/, TOO_WIDE = /^The width of the IQR cannot be above the maximum minus the minimum\.$/;
claim("the starting points of the next checks are fine", [width, five5].every(x => convertGroup(x).problem === null));
claim("the names of the sources", SOURCES.median === "the median, taken as the mean" && SOURCES.quantiles === "estimated from the median, quartiles or range", SOURCES);
for (const [extra, name, NOT_BOTH] of [[{ q1: 3, q3: 7.1 }, "another q1 and q3", OTHER_WIDTH], [{ q1: 3 }, "q1", ONE_ONLY], [{ q3: 7 }, "q3", ONE_ONLY]]) for (const base of [width, five5]) {
  reason(`a width beside ${name}`, { ...base, ...extra }, NOT_BOTH);
  reason(`  also with a typed mean and SD`, { ...base, ...extra, mean: 5, sd: 3 }, NOT_BOTH, { mean: 5, sd: 3 });
  reason(`  also for an SD that is not used`, { ...base, ...extra, mean: 5, needsSD: false }, NOT_BOTH, { mean: 5 });
}
reason("a width below 0 beside q1 and q3", { ...quartiles, iqr: -4 }, /^The width of the IQR cannot be below 0\.$/);
// A width that is q3 − q1 says nothing new: everything as without it, with log-normal data too. 7.2 − 3.1 is not 4.1 for a computer
let beside = 0;
for (const { name, values, normal } of groups) if ("q1" in values && "q3" in values && normal) for (const dist of ["normal", "lognormal"]) for (const anyway of [false, true]) {
  const input = { ...values, dist, anyway }, alone = convertGroup(input), got = convertGroup({ ...input, iqr: values.q3 - values.q1 });
  claim(`${name}, n = ${values.n}, ${dist}: the same with the width beside q1 and q3`, JSON.stringify(got) === JSON.stringify(alone), got);
  beside++;
}
claim("many groups with the width beside q1 and q3", beside > 1000, beside);
for (const [q1, q3, iqr] of [[3.1, 7.2, 4.1], [0.1, 0.3, 0.2], [100.1, 100.3, 0.2], [-0.3, -0.1, 0.2]]) claim(`${iqr} is ${q3} − ${q1}`, convertGroup({ q1, q3, iqr, n: 40 }).problem === null && convertGroup({ q1, q3, iqr: iqr + 0.0001, n: 40 }).problem !== null);
for (const base of [width, five5]) reason("a width below 0", { ...base, iqr: -4 }, /^The width of the IQR cannot be below 0\.$/);
reason("a width above maximum − minimum", { ...five5, iqr: 9.01 }, TOO_WIDE);
reason("  also with a typed mean and SD", { ...five5, iqr: 9.01, mean: 5, sd: 3 }, TOO_WIDE, { mean: 5, sd: 3 });
reason("  also without a median", { min: 1, max: 10, iqr: 9.01, n: 40 }, TOO_WIDE);
reason("  also far from 0", { min: 1e6, med: 1e6 + 1, max: 1e6 + 2, iqr: 2.000001, n: 40 }, TOO_WIDE);
for (const [min, max, iqr] of [[0.1, 0.3, 0.2], [1.1, 1.4, 0.3], [100.1, 100.3, 0.2], [-0.3, -0.1, 0.2], [1, 10, 9]])
  claim(`a width of ${iqr} from ${min} to ${max} is not above the range`, convertGroup({ min, med: (min + max) / 2, max, iqr, n: 40 }).problem === null);
for (const med of [1, 1.5, 9.5, 10]) claim(`a median of ${med} near the limits: no contradiction`, convertGroup({ ...five5, med, anyway: true }).sd === convertGroup(five5).sd);
reason("a median outside minimum to maximum", { ...five5, med: 11 }, /in this order/);
reason("a width of 0", { ...width, iqr: 0 }, /^The width of the IQR is 0, so the SD would be 0\.$/);
reason("  also beside a typed mean", { ...width, iqr: 0, mean: 5 }, /^The width of the IQR is 0/, { mean: 5 });
reason("no spread at all", { min: 5, med: 5, max: 5, iqr: 0, n: 40 }, /^The minimum and maximum are equal, so the SD would be 0/);
reason("a width without n", { med: 5, iqr: 4 }, /^n is needed to estimate/);
reason("a width with n = 4, SD typed", { ...width, n: 4, sd: 2 }, /^n must be 5 or more to estimate/, { sd: 2 });
reason("log-normal with a width, below 0", { med: -5, iqr: 4, n: 40, dist: "lognormal" }, /always above 0/);
reason("a width too large for a number", { med: 1e308, iqr: 1.7e308, n: 40, sd: NaN, min: -1e308, max: 1.7e308 }, /No usable mean and SD/);
claim("log-normal with a width, SD typed, no median: nothing to estimate", convertGroup({ iqr: 4, n: 40, sd: 2, dist: "lognormal" }).problem === null);

// Significant: the advice to assume log-normal data only where it helps, and then without the width, with which they are refused
const wide = { min: 1, med: 4, max: 20, iqr: 5, n: 100 }, { iqr: _, ...ranged } = wide;
reason("significant with a width", wide, new RegExp(`^The data are significantly skewed, so nothing is estimated\\. If log-normal data are plausible, assume that and leave the width of the IQR out\\. You can also ${ANYWAY}`));
claim("  the advice helps", convertGroup({ ...ranged, dist: "lognormal" }).problem === null && convertGroup({ ...wide, dist: "lognormal" }).problem !== null);
claim("  the reason for a report", convertGroup(wide).reason === "The data are significantly skewed in the test of Shi et al., 2023, so nothing is estimated.", convertGroup(wide));
reason("significant with a width, log-normal does not help", { min: 1, med: 18, max: 20, iqr: 5, n: 100 }, NO_HELP);
reason("significant with a width, beside a mean", { ...wide, mean: 5 }, /significantly skewed/, { mean: 5 });
reason("significant with a width, beside an SE: no mean", { ...wide, se: 0.4 }, /significantly skewed/);
const wideUnused = convertGroup({ ...wide, mean: 5, needsSD: false });
claim("significant with a width, for an SD that is not used", wideUnused.problem === null && wideUnused.sd === convertGroup({ ...wide, anyway: true }).sd && wideUnused.skew.significant && wideUnused.warning === null, wideUnused);

// An SD that is not used and cannot be estimated is no problem, unless the mean is to come from the same values
for (const [what, input] of [["a width of 0", { med: 5, iqr: 0, n: 40 }], ["n below 5", { med: 5, iqr: 4, n: 4 }], ["log-normal", { med: 5, iqr: 4, n: 40, dist: "lognormal" }]]) {
  const got = convertGroup({ ...input, mean: 6, needsSD: false });
  claim(`an SD that is not used, ${what}: no problem`, got.problem === null && got.mean === 6 && Number.isNaN(got.sd) && got.sdFrom === null && got.warning === null, got);
  claim("  but one if the mean is to come from the median", convertGroup({ ...input, needsSD: false }).problem !== null);
}

console.log(failed ? `→ FAIL: ${failed} of ${checks} checks of means and SDs from medians, SEs and CIs` : `✅ Means and SDs from medians, SEs and CIs: ${checks} checks, against metafor and t.test()`);
process.exit(failed ? 1 : 0);
