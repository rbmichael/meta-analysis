// =============================================================================
// run-ui-network-funnel.mjs — Network mode: the comparison-adjusted funnel plot and its test, on the page and in both reports
//
//   node js/tests/harness/run-ui-network-funnel.mjs        (also part of run_tests.mjs, as its own process)
//
// Every point and every number of the test is compared with R: `funnel` in js/tests/crosscheck_network.json, for both choices of the menu. Then each reason for no
// test, and what follows the menu: the plot, the note, the table, the reports, a session. The places in the plot: run-plot-tests.mjs and plot-sheet.js.
// =============================================================================
import { readFileSync } from "node:fs";
import { $, choose, fillNetwork, fillEffects, upload, run, download, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";
import { networkState } from "../../ui/ui-network.js";
import { agrees, all, backOf, shownTable } from "./network-screen.mjs";

const REF = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url)));
const rowsOf = ({ rows }, fields) => rows.study.map((_, i) => fields.map(f => rows[f]?.[i] ?? ""));
const EFFECT = ["study", "treat1", "treat2", "effect", "ci_lo", "ci_hi", "se"], RATIOS = ["OR", "RR", "IRR", "HR"];
// The limits of the intercept: est ± qt(1 − (1 − level)/2, df) · se in R, with est, se and df of the file
const CI = {
  "Senn 2013, reference": { 90: [-2.1476487, 2.4426138], 95: [-2.9602636, 3.2552286], 99: [-5.5763801, 5.8713451] },
  "Senn 2013, all": { 90: [-1.3203841, 1.3586340], 95: [-1.6673507, 1.7056006], 99: [-2.5350246, 2.5732745] },
  "hazard ratios, two decimals, reference": { 90: [-3.3683133, 12.3630134], 95: [-6.3244478, 15.3191480], 99: [-16.3076768, 25.3023769] },
  "hazard ratios, two decimals, all": { 90: [0.1360589, 5.6682380], 95: [-0.6107016, 6.4149985], 99: [-2.5421514, 8.3464483] },
  "Dogliotti 2014, reference": { 90: [-0.7403665, 0.6794027], 95: [-0.9019428, 0.8409790], 99: [-1.2655008, 1.2045370] },
  "Dogliotti 2014, all": { 90: [-0.4895688, 0.4732551], 95: [-0.5967009, 0.5803872], 99: [-0.8333512, 0.8170375] },
};
const REASONS = {
  few_studies: "it needs at least 3 studies, and only 2 have a point in this plot.",
  one_difference: "only one comparison has more than one study, and it has two.",
  equal_se: "all SEs are equal, so there are no small and large studies to compare.",
  undetermined: "without one of the studies all SEs would be equal, so the result would rest on that study alone.",
  uninformative: "with these SEs the p-value would be the same whatever the studies found.",
  no_variance: "all points are exactly on one line, so they do not show how uncertain it is.",
};
const sentence = ({ name, measure }, reason) => reason === "all_zero" ? (name === "identical effects" ? "all points are at 0: the studies of each comparison found the same." : `every comparison has only one study, so all points are at ${RATIOS.includes(measure) ? 1 : 0}, whatever the studies found.`) : REASONS[reason];

// The points that R has for this choice: x is for the treatment that comes later in the table minus the earlier one, or for the other one minus the reference
const pointsInR = (ref, comparisons, reference) => {
  const studies = [...new Set(ref.rows.study.filter(s => !ref.leftOut?.some(l => l.study === s)))], { funnel, pairs, order } = ref;
  return funnel.pair.flatMap((p, i) => {
    let [a, b] = [pairs.a[p], pairs.b[p]].sort((x, y) => order.indexOf(y) - order.indexOf(x)), x = funnel.x[i];
    if (comparisons === "reference") {
      if (![a, b].includes(reference)) return [];
      if (a === reference) [a, b, x] = [b, a, x ? -x : 0];
    }
    return [{ label: `${studies[funnel.study[i]]}, ${ref.treatments[a]} vs ${ref.treatments[b]}, `, x, se: funnel.se[i], alone: pairs.k[p] === 1 }];
  });
};
const drawn = () => [...document.querySelectorAll("#networkFunnelPlot .funnel-point")].map(e => e.getAttribute("aria-label"));
// The screen for one choice against R. What differs, as texts
function differs(ref, name, comparisons, { level = 95, reference = ref.order[0] } = {}) {
  const wrong = [], note = (what, got) => wrong.push(`${what}: ${got}`), want = pointsInR(ref, comparisons, reference), labels = drawn(), back = backOf(ref.measure), ratio = RATIOS.includes(ref.measure);
  if (labels.length !== want.length) note("points", `${labels.length}, R ${want.length}`);
  for (const p of want) {
    const label = labels.find(l => l.startsWith(p.label)), x = label?.match(ratio ? /Ratio of the two: ([^,]+)/ : /Difference: ([^,]+)/)?.[1], se = label?.match(/SE(?: \(log scale\))?: ([^,]+)/)?.[1];
    if (!label || !agrees(x, back(p.x)) || !agrees(se, p.se) || label.endsWith("Only study of this comparison") !== p.alone) note("point", `${label ?? p.label}, R ${back(p.x)} ${p.se}`);
  }
  const { rows, head } = shownTable("netFunnel"), said = screenText("netFunnel"), who = ref.treatments[reference], plot = $("networkFunnelPlot").textContent;
  if (!plot.includes(comparisons === "all" ? "All comparisons: the later treatment against the earlier one" : `Comparisons with ${who}: the other treatment against ${who}`)) note("the choice in the plot", plot.slice(0, 200));
  const test = reference === ref.order[0] || comparisons === "all" ? ref.funnel.tests[comparisons] : null, line = !!document.querySelector("#networkFunnelPlot .funnel-test");
  if (!test) return wrong;
  if (line !== !test.reason) note("the line of the test", line);
  const noted = screenText("networkFunnelNote");
  // How a row is turned round: only for reported effects, and only where the order counts
  const turn = ref.rows.treat1 && comparisons === "all" ? (ratio ? /replace the \S+ ratio and both limits of its CI by 1 divided by each; the lower/ : /change the sign of the (\S+ difference|SMD) and of both limits of its CI; the lower/) : null;
  if (turn ? !turn.test(noted) : noted.includes("turn a row round")) note("how to turn a row round", noted);
  if (noted.includes("The solid line is that of the test below.") !== !test.reason) note("the line of the test in the note", noted);
  if (test.reason) {
    const start = comparisons === "all" ? "All comparisons" : `Comparisons with ${who}`;
    if (rows.length || !said.includes(`${start}: there is no test, because ${sentence(ref, test.reason)}`)) note(`reason ${test.reason}`, said);
    return wrong;
  }
  const [what, est, ci, se, t, df, p, k, points] = rows[0] ?? [];
  if (rows.length !== 1 || what !== (comparisons === "all" ? "All" : `With ${who}`) || !agrees(est, test.est) || !agrees(se, test.se) || !agrees(t, test.t) || !agrees(df, test.df, 1) || !agrees(p, test.p) || +k !== test.k || +points !== test.points)
    note("test", `${rows[0]?.join(" | ")}, R ${JSON.stringify(test)}`);
  const limits = CI[`${name}, ${comparisons}`]?.[level];
  if (head[2] !== `${level}% CI` || (limits && !all([ci], limits))) note("CI", `${head[2]} ${ci}, R ${limits}`);
  if (said.includes("With fewer than 10 studies, here") !== test.k < 10) note("few studies", said);
  if (said.includes("The test of the intercept has fewer than 4 df") !== test.df < 4) note("few df", said);
  return wrong;
}
const shownAs = async (ref, name, where, reports = false) => {
  for (const comparisons of ["reference", "all"]) {
    choose("netFunnelComparisons", comparisons);
    const wrong = differs(ref, name, comparisons), { reason } = ref.funnel.tests[comparisons];
    chk(`${where}, ${comparisons}: ${reason ?? "the test"} and every point as in R`, !wrong.length, wrong.slice(0, 3).join("; "));
    if (reports) await inReports(`${where}, ${comparisons}`, ref, comparisons);
  }
};
// Both reports say what the screen says: the same row or reason, the choice, the same plot
async function inReports(where, ref, comparisons) {
  const html = await report(), word = await wordText(), { reason } = ref.funnel.tests[comparisons], first = ref.treatments[ref.order[0]];
  const wants = [`Comparison-adjusted funnel plot, ${comparisons === "all" ? "all comparisons" : `comparisons with ${first}`}`, "Chaimani, A.", "Asymmetry does not prove publication bias",
    comparisons === "all" ? "Shown are all comparisons, each as the effect of the treatment that comes later in the data" : `Shown are the comparisons with ${first}, each as the effect of the other treatment against ${first}.`,
    reason ? sentence(ref, reason) : `${shownTable("netFunnel").rows[0].join(" | ")} |`];
  const lacks = [["HTML", htmlText(html)], ["Word", word]].flatMap(([w, t]) => [...wants.filter(x => !t.includes(x)).map(x => `${w} lacks "${x}"`), ...(!!t.includes("Tipton, E. (2015)") === !reason && !!t.includes("Egger, M.") === !reason ? [] : [`${w}: references`]),
    ...(/Alt\+|under Reference|turn a row|: point at a study/.test(t) ? [`${w}: what to do on the page`] : [])]);
  const div = document.createElement("div");
  div.innerHTML = html;
  const svg = [...div.querySelectorAll("svg")].filter(s => s.textContent.includes("Comparison-adjusted funnel plot")), title = s => s.querySelector(".funnel-choice")?.textContent;
  if (svg.length !== 1 || title(svg[0]) !== title($("networkFunnelPlot")) || svg[0].querySelectorAll(".funnel-point").length !== drawn().length || !!svg[0].querySelector(".funnel-test") === !!reason) lacks.push("HTML: the plot");
  chk(`${where}: both reports have the plot, the choice and the test or the reason`, !lacks.length, lacks.slice(0, 3).join("; "));
}

console.log("--- Reported effects against R ---");
const IN_REPORTS = new Set(["Senn 2013", "Franchini 2012, CI", "loop, one study each", "equal SEs", "equal SEs but for one study", "two three-arm studies, two equal SEs", "points on a line", "identical effects"]), reached = new Set();
for (const ref of [...REF.contrasts.filter(c => c.funnel), ...REF.funnelCases]) {
  fillEffects(ref.measure, rowsOf(ref, EFFECT));
  await run();
  if (IN_REPORTS.has(ref.name)) for (const t of Object.values(ref.funnel.tests)) reached.add(t.reason ?? "test");
  await shownAs(ref, ref.name, `${ref.name}, ${ref.measure}`, IN_REPORTS.has(ref.name));
}
chk("every reason of the file is in the reports too", [...Object.keys(REASONS), "all_zero", "test"].every(r => reached.has(r)), [...reached].join());

console.log("--- Study arms against R ---");
const arms = (name, measure, fields) => { const { rows } = REF.networks.find(n => n.name === name); return { ...REF.analyses.find(a => a.network === name && a.measure === measure), rows, fields }; };
for (const [name, measure, fields] of [["Dogliotti 2014", "OR", ["events", "n"]], ["Linde 2016", "OR", ["events", "n"]], ["Senn 2013", "SMD", ["mean", "sd", "n"]], ["dietaryfat", "IRR", ["events", "time"]], ["tree, one study each", "MD", ["mean", "sd", "n"]]]) {
  const ref = arms(name, measure, fields);
  fillNetwork(measure, rowsOf(ref, ["study", "treatment", ...fields]));
  await run();
  await shownAs(ref, name === "Senn 2013" ? "Senn, SMD" : name, `${name}, ${measure}`, name === "Linde 2016");
}

console.log("--- The menu and the settings ---");
const senn = REF.contrasts.find(c => c.name === "Senn 2013"), ratios = REF.contrasts.find(c => c.name === "hazard ratios, two decimals"), both = arms("Dogliotti 2014", "OR");
for (const [ref, name] of [[senn, "Senn 2013"], [ratios, ratios.name], [both, "Dogliotti 2014"]]) {
  if (ref === both) fillNetwork("OR", rowsOf(both, ["study", "treatment", "events", "n"])); else fillEffects(ref.measure, rowsOf(ref, EFFECT));
  for (const level of [90, 99]) {
    choose("netCiLevel", String(level));
    await run();
    for (const comparisons of ["reference", "all"]) {
      choose("netFunnelComparisons", comparisons);
      const wrong = differs(ref, name, comparisons, { level }), z = { 90: "±1.64 SE (90%)", 99: "±2.58 SE (99%)" }[level];
      chk(`${name}, ${comparisons}, ${level}%: the interval as in R, and the sides of the funnel`, !wrong.length && $("networkFunnelPlot").textContent.includes(z), wrong.join("; "));
    }
  }
  choose("netCiLevel", "95");
}
fillEffects("MD", rowsOf(senn, EFFECT));
choose("netFunnelComparisons", "reference");
await run();
{
  const res = networkState.last.res, before = screenText("networkEstimates");
  choose("netFunnelComparisons", "all");
  chk("the menu changes the plot without a run: nothing else changes, and the results are not out of date", networkState.last.res === res && screenText("networkEstimates") === before && $("staleBanner").style.display !== "block" && !differs(senn, "Senn 2013", "all").length);
  chk("  the note says how to set the order", screenText("networkFunnelNote").includes("The order is that in which the treatments first appear in the table, in the studies that are used. To change it, move rows with Alt+↑ and Alt+↓ and click Run. In a row, treatment 1 comes before treatment 2. To turn a row round, swap the two and change the sign of the mean difference and of both limits of its CI; the lower limit then becomes the upper one."), screenText("networkFunnelNote"));
  choose("plotTheme", "bw");
  chk("another plot style keeps the choice", !differs(senn, "Senn 2013", "all").length && $("networkFunnelPlot").querySelector("rect").getAttribute("fill") === "#ffffff");
  await inReports("  and the reports after it", senn, "all");
  choose("netFunnelComparisons", "reference");
  chk("  a choice after it keeps the style", !differs(senn, "Senn 2013", "reference").length && $("networkFunnelPlot").querySelector("rect").getAttribute("fill") === "#ffffff");
  await inReports("  and the reports after that", senn, "reference");
  choose("plotTheme", "default");
  choose("netFunnelComparisons", "all");
  await run();
  chk("a run keeps the choice", !differs(senn, "Senn 2013", "all").length);

  // Another reference than the first treatment: R's points turned round, and the test of all comparisons does not change
  const placebo = senn.treatments.findIndex(t => /placebo/i.test(t));
  chk("  which the first treatment is not", placebo !== senn.order[0]);
  choose("netFunnelComparisons", "reference"); choose("netReference", senn.treatments[placebo]);
  await run();
  const wrong = differs(senn, "Senn 2013", "reference", { reference: placebo });
  chk("another reference: its comparisons, each against it, as in R", !wrong.length && drawn().length > 15 && shownTable("netFunnel").rows[0][0] === `With ${senn.treatments[placebo]}` && screenText("networkFunnelNote").includes("To change it, choose another treatment under Reference and click Run."), wrong.slice(0, 3).join("; "));
  choose("netReference", "");

  // A session has the choice; one without it, or one that cannot be used, gives the default
  choose("netFunnelComparisons", "all");
  const session = JSON.parse((await download("saveSession")).replace(/^\uFEFF/, "")), load = s => upload("sessionFile", "s.json", JSON.stringify(s));
  choose("netFunnelComparisons", "reference");
  await load(session);
  chk("a session keeps the choice", session.network.funnelComparisons === "all" && $("netFunnelComparisons").value === "all");
  await run();
  chk("  and a run uses it", !differs(senn, "Senn 2013", "all").length);
  const { funnelComparisons, ...older } = session.network;
  await load({ ...session, network: older });
  chk("  a session without it has the default", $("netFunnelComparisons").value === "reference" && $("csvWarning").style.display !== "block", screenText("csvWarning"));
  await run();
  choose("netFunnelComparisons", "all");
  $("resetNetwork").click();
  chk("Reset gives the default, and the plot follows", $("netFunnelComparisons").value === "reference" && $("networkFunnelPlot").textContent.includes("Comparisons with "));

  // What the note says about the order, done: no row has Placebo as treatment 1, so moving rows cannot make it the first. One row turned round, at the top, does
  const typed = rowsOf(senn, EFFECT), against = () => drawn().filter(l => l.includes(", Placebo vs ")).length, turned = ([study, a, b, effect, lo, hi, se]) => [study, b, a, -effect, hi === "" ? "" : -hi, lo === "" ? "" : -lo, se];
  choose("netFunnelComparisons", "all");
  for (const [what, rows, first] of [["moved rows", [...typed].reverse(), false], ["a row turned round", [turned(typed[0]), ...typed.slice(1)], true]]) {
    fillEffects("MD", rows);
    await run();
    chk(`the order of the treatments, ${what}: Placebo ${first ? "first" : "not first"}`, typed.every(row => row[1] !== "Placebo") && drawn().length === senn.funnel.pair.length && (networkState.last.res.treatments[0] === "Placebo") === first && (against() === 0) === first, `${networkState.last.res.treatments[0]}, ${against()}`);
  }

  // A run that fails leaves nothing of it
  $("netTableBody").replaceChildren(); $("netAddRow").click();
  await run();
  choose("netFunnelComparisons", "all"); choose("plotTheme", "jama"); choose("plotTheme", "default");
  chk("a run that fails leaves nothing of the plot and the test", !networkState.last && !$("networkFunnelPlot").childElementCount && !screenText("netFunnel") && !screenText("networkFunnelNote"));
}

finish("tests of the funnel plot of Network mode");
