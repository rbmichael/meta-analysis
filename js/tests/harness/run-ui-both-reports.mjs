// =============================================================================
// run-ui-both-reports.mjs — the HTML and the Word report say the same, and cite the methods used
//
//   node js/tests/harness/run-ui-both-reports.mjs [part]        (1, 2 or 3; run_tests.mjs runs each part as its own process)
//
// 1: estimators of τ². 2: other pooling methods, intervals, few studies. 3: publication bias, clusters, subgroups, regression, Multivariate and Network mode.
// For analyses with other settings each time, the whole text of both reports is compared, in its order and without the plots themselves.
// The list of references must have exactly the works that are given by hand for the analysis. At the end: can the colours of the text be read?
// =============================================================================
import { readFileSync } from "node:fs";
import { $, window, until, choose, fill, fillMV, fillNetwork, fillEffects, addModerator, removeTag, upload, run, report, screenText, htmlText, wordText, chk, finish } from "./ui-test-env.mjs";

const REF = JSON.parse(readFileSync(new URL("../ui_reference.json", import.meta.url)));
const bcg = (group = () => "", cluster = () => "") => REF.bcg.counts.map((c, i) => [`T${i + 1}`, ...c, group(i), cluster(i)]);
const generic = list => list.map(([y, v], i) => [`S${i + 1}`, y, v, "", ""]);
const SMALL_STUDIES = [[.05, .01], [.12, .012], [.1, .015], [.2, .02], [.35, .04], [.3, .05], [.62, .08], [.7, .1], [.95, .14], [1.1, .2], [1.3, .25], [.15, .013]];
const set = (id, on) => { if ($(id).checked !== on) { $(id).checked = on; $(id).dispatchEvent(new window.Event("change", { bubbles: true })); } };
const noModerators = () => ["modTags", "scaleModTags"].forEach(id => { for (let b; (b = $(id).querySelector("button"));) b.click(); });

// Without the title of the report and the line under it, which only the HTML report has in full
const parts = text => text.slice(text.search(/\| (ℹ|⚠|Summary \||Table 1 \|)/)).split("|").map(t => t.replace(/\s+/g, " ").trim()).filter(Boolean);
const around = (list, at) => list.slice(Math.max(0, at - 1), at + 3).map(t => t.length > 200 ? `${t.slice(0, 100)} … ${t.slice(-90)}` : t).join(" | ");

// The works, by a short name for what they are cited for: all authors and the year, as in the list of references
const WORKS = {
  MH: "Mantel, N., & Haenszel, W. (1959)",
  MH_OR: "Robins, J. M., Breslow, N., & Greenland, S. (1986)",
  MH_RR: "Greenland, S., & Robins, J. M. (1985)",
  MH_RD: "Sato, T., Greenland, S., & Robins, J. M. (1989)",
  PETO: "Yusuf, S., Peto, R., Lewis, J., Collins, R., & Sleight, P. (1985)",
  GLMM: "Stijnen, T., Hamza, T. H., & Özdemir, P. (2010)",
  REML: "Viechtbauer, W. (2005)",
  DL: "DerSimonian, R., & Laird, N. (1986)",
  PM: "Paule, R. C., & Mandel, J. (1982)",
  EB: "Morris, C. N. (1983)",
  MEDIAN: "Viechtbauer, W. (2021)",
  HE: "Hedges, L. V. (1983)",
  HS: "Hunter, J. E., & Schmidt, F. L. (2004)",
  HSk: "Brannick, M. T., Potter, S. M., Benitez, B., & Morris, S. B. (2019)",
  SJ: "Sidik, K., & Jonkman, J. N. (2005)",
  GENQ: "DerSimonian, R., & Kacker, R. (2007)",
  TAU2: "Veroniki, A. A., Jackson, D., Viechtbauer, W., Bender, R., Bowden, J., Knapp, G., Kuss, O., Higgins, J. P. T., Langan, D., & Salanti, G. (2016)",
  KH: "Knapp, G., & Hartung, J. (2003)",
  T: "Follmann, D. A., & Proschan, M. A. (1999)",
  PL: "Hardy, R. J., & Thompson, S. G. (1996)",
  PI: "Higgins, J. P. T., Thompson, S. G., & Spiegelhalter, D. J. (2009)",
  Q: "Cochran, W. G. (1954)",
  I2: "Higgins, J. P. T., & Thompson, S. G. (2002)",
  QPROFILE: "Viechtbauer, W. (2007)",
  CLES: "McGraw, K. O., & Wong, S. P. (1992)",
  LUO: "Luo, D., Wan, X., Liu, J., & Tong, T. (2018)",
  WAN: "Wan, X., Wang, W., Liu, J., & Tong, T. (2014)",
  SHI_SD: "Shi, J., Luo, D., Weng, H., Zeng, X.-T., Lin, L., Chu, H., & Tong, T. (2020)",
  SHI_LOG: "Shi, J., Tong, T., Wang, Y., & Genton, M. G. (2020)",
  SHI_TEST: "Shi, J., Luo, D., Wan, X., Liu, Y., Liu, J., Bian, Z., & Tong, T. (2023)",
  RVE: "Hedges, L. V., Tipton, E., & Johnson, M. C. (2010)",
  CR2: "Tipton, E. (2015)",
  HTZ: "Tipton, E., & Pustejovsky, J. E. (2015)",
  THREE: "Cheung, M. W.-L. (2014)",
  THREE2: "Konstantopoulos, S. (2011)",
  EGGER: "Egger, M., Davey Smith, G., Schneider, M., & Minder, C. (1997)",
  BEGG: "Begg, C. B., & Mazumdar, M. (1994)",
  FAT: "Stanley, T. D. (2005)",
  FATPET: "Stanley, T. D., & Doucouliagos, H. (2014)",
  PET10: "Stanley, T. D. (2017)",
  FSN_R: "Rosenthal, R. (1979)",
  FSN_O: "Orwin, R. G. (1983)",
  TF: "Duval, S., & Tweedie, R. (2000)",
  TES: "Ioannidis, J. P. A., & Trikalinos, T. A. (2007)",
  TES2: "Stanley, T. D., Doucouliagos, H., Ioannidis, J. P. A., & Carter, E. C. (2021)",
  TES3: "Francis, G. (2013)",
  WAAP: "Stanley, T. D., Doucouliagos, H., & Ioannidis, J. P. A. (2017)",
  WLS: "Stanley, T. D., & Doucouliagos, H. (2017)",
  HC: "Henmi, M., & Copas, J. B. (2010)",
  HARBORD: "Harbord, R. M., Egger, M., & Sterne, J. A. C. (2006)",
  PETERS: "Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., & Rushton, L. (2006)",
  DEEKS: "Deeks, J. J., Macaskill, P., & Irwig, L. (2005)",
  RUECKER: "Rücker, G., Schwarzer, G., & Carpenter, J. (2008)",
  THOMPSON_SHARP: "Thompson, S. G., & Sharp, S. J. (1999)",
  CONTOUR: "Peters, J. L., Sutton, A. J., Jones, D. R., Abrams, K. R., & Rushton, L. (2008)",
  PCURVE: "Simonsohn, U., Nelson, L. D., & Simmons, J. P. (2014)",
  PCURVE2: "Simonsohn, U., Simmons, J. P., & Nelson, L. D. (2015)",
  PUNIF: "van Assen, M. A. L. M., van Aert, R. C. M., & Wicherts, J. M. (2015)",
  VH: "Vevea, J. L., & Hedges, L. V. (1995)",
  VW: "Vevea, J. L., & Woods, C. M. (2005)",
  PRESTON: "Preston, C., Ashby, D., & Smyth, R. (2004)",
  BETA: "Citkowicz, M., & Vevea, J. L. (2017)",
  METAFOR: "Viechtbauer, W. (2010)",
  SUBGROUP: "Borenstein, M., & Higgins, J. P. T. (2013)",
  REG: "Thompson, S. G., & Higgins, J. P. T. (2002)",
  SPLINE: "Harrell, F. E., Jr. (2015)",
  AIC: "Akaike, H. (1974)",
  BIC: "Schwarz, G. (1978)",
  HOLM: "Holm, S. (1979)",
  PERM: "Higgins, J. P. T., & Thompson, S. G. (2004)",
  LS: "Viechtbauer, W., & López-López, J. A. (2022)",
  INFL: "Viechtbauer, W., & Cheung, M. W.-L. (2010)",
  BLUP: "Raudenbush, S. W. (1994)",
  BAUJAT: "Baujat, B., Mahé, C., Pignon, J.-P., & Hill, C. (2002)",
  RADIAL: "Galbraith, R. F. (1988)",
  LABBE: "L'Abbé, K. A., Detsky, A. S., & O'Rourke, K. (1987)",
  CUMULATIVE: "Lau, J., Schmid, C. H., & Chalmers, T. C. (1995)",
  ORCHARD: "Nakagawa, S., Lagisz, M., O'Dea, R. E., Rutkowska, J., Yang, Y., Noble, D. W. A., & Senior, A. M. (2021)",
  GOSH: "Olkin, I., Dahabreh, I. J., & Trikalinos, T. A. (2012)",
  BAYES: "Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013)",
  BAYES_PRIOR: "Friede, T., Röver, C., Wandel, S., & Neuenschwander, B. (2017)",
  BF: "Wagenmakers, E.-J., Lodewyckx, T., Kuriyal, H., & Grasman, R. (2010)",
  MV: "Berkey, C. S., Hoaglin, D. C., Antczak-Bouckoms, A., Mosteller, F., & Colditz, G. A. (1998)",
  MV2: "Jackson, D., Riley, R., & White, I. R. (2011)",
  MV3: "Riley, R. D., Abrams, K. R., Sutton, A. J., Lambert, P. C., & Thompson, J. R. (2007)",
  NET: "Rücker, G. (2012)",
  NET_MULTIARM: "Rücker, G., & Schwarzer, G. (2014)",
  NET_RANK: "Rücker, G., & Schwarzer, G. (2015)",
  NET_PROB: "Salanti, G., Ades, A. E., & Ioannidis, J. P. A. (2011)",
  NET_DL: "Jackson, D., White, I. R., & Riley, R. D. (2013)",
  NET_Q: "Krahn, U., Binder, H., & König, J. (2013)",
  NET_DESIGN: "Higgins, J. P. T., Jackson, D., Barrett, J. K., Lu, G., Ades, A. E., & White, I. R. (2012)",
  NET_SPLIT: "Dias, S., Welton, N. J., Caldwell, D. M., & Ades, A. E. (2010)",
  NET_FUNNEL: "Chaimani, A., Higgins, J. P. T., Mavridis, D., Spyridonos, P., & Salanti, G. (2013)",
  NET_SHARE: "König, J., Krahn, U., & Binder, H. (2013)",
  RILEY: "Riley, R. D., Ensor, J., Jackson, D., & Burke, D. L. (2018)",
};
// What an analysis of independent studies with inverse variance cites, in groups; k ≥ 3 and results that are not all the same
const POOLED = "I2 Q QPROFILE PI TAU2", BIAS = "EGGER BEGG FAT FATPET PET10 FSN_R FSN_O TES TES2 TES3 WAAP WLS HC", BINARY = "HARBORD PETERS DEEKS RUECKER THOMPSON_SHARP LABBE",
  PVALUES = "PCURVE PCURVE2 PUNIF", PLOTS = "INFL BLUP BAUJAT RADIAL CUMULATIVE ORCHARD", BAYES = "BAYES BAYES_PRIOR BF", CLUSTERS = "RVE CR2 THREE THREE2", FIXED_WEIGHTS = "VH VW", REGRESSION = "REG AIC BIC";
const GENERIC = `${POOLED} ${BIAS} ${PVALUES} ${PLOTS} ${BAYES}`, ODDS = `${GENERIC} ${BINARY}`;      // and the estimator of τ² with its plot, and a selection model
const REML = "REML PL";                                       // PL: the profile likelihood plot of τ², also with ML

// Works named in a text, such as "Vevea & Woods (2005)", "(van Assen et al., 2015)" or "(Hedges, Tipton & Johnson, 2010)": [names, year]
const SURNAME = "(?:van |Van den )?[A-ZÀ-Ž][\\p{L}'’-]+", named = text => [...text.matchAll(new RegExp(`(${SURNAME}(?:(?:, | & |, & | and )${SURNAME})*)(?: et al\\.)?,? \\(?((?:19|20)\\d\\d)\\b`, "gu"))].map(m => [m[1].split(/, & |, | & | and /), m[2]]);

// cites: exactly the works that the analysis uses, in both reports. Returns the text of each report
const { document } = window;
const savedReports = new Map();         // some of the HTML reports, for their colours
const seen = new Map(Object.keys(WORKS).map(key => [key, new Set()]));
async function compare(name, cites) {
  const html = await report();
  if (["REML", "one cluster", "trim-and-fill, clusters, contours", "two moderators, Holm, permutation", "multivariate, CS", "network, with loops and studies of three arms"].includes(name)) savedReports.set(name, html);
  const [a, b] = [parts(htmlText(html.replaceAll("</li>", " | </li>"))), parts(await wordText())];
  const at = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find(i => a[i] !== b[i]) ?? -1;
  chk(`${name}: the same text in both reports`, a.length > 20 && at < 0, `${a.length} and ${b.length} parts; at ${at}:\n  HTML: ${around(a, at)}\n  Word: ${around(b, at)}`);
  const end = a.lastIndexOf("References"), before = a.slice(0, end), refs = a.slice(end + 1), expected = new Set(cites.split(/\s+/).filter(Boolean));
  const said = before.filter(t => t.length > 10 && t.includes(": ") && !/^(Note\.|[-\d])/.test(t)), twice = said.filter((t, i) => said.some((u, j) => j !== i && u.includes(t)));
  chk(`${name}: a line is not repeated in another`, !twice.length, twice.join("; "));
  const found = Object.keys(WORKS).filter(key => refs.some(r => r.startsWith(`${WORKS[key]}. `)));
  for (const key of seen.keys()) seen.get(key).add(expected.has(key));
  const wrong = [...[...expected].filter(key => !found.includes(key)).map(key => `${key} is missing`), ...found.filter(key => !expected.has(key)).map(key => `${key} is there`),
    ...refs.filter(r => !Object.values(WORKS).some(w => r.startsWith(`${w}. `))).map(r => `unknown: ${r}`)];
  chk(`${name}: the works of the methods used and no others`, !wrong.length && refs.length === expected.size, wrong.join("; "));
  chk(`${name}: the references are in order, each once`, refs.every((r, i) => !i || refs[i - 1].localeCompare(r, "en") < 0));
  const unlisted = named(before.join(" | ")).filter(([names, year]) => !refs.some(r => r.includes(`(${year})`) && r.startsWith(names[0]) && names.every(n => r.includes(n))));
  chk(`${name}: a work named in the text is in the references`, !unlisted.length, unlisted.map(([names, year]) => `${names.join(", ")} ${year}`).join("; "));
  return [a.join(" | "), b.join(" | ")];
}

// These have no prediction interval, TES, BLUPs, radial plot or Bayesian analysis (a GLMM has the first two); the other analyses beside them use
// inverse variance with DL, with a GLMM ML. There, Q is a likelihood ratio test, and the interval of τ² a profile likelihood one
const without = (works, not) => works.split(" ").filter(w => !not.split(" ").includes(w)).join(" ");
const NO_IV = "BLUP RADIAL BAYES BAYES_PRIOR BF", FIXED = `${without(ODDS, `${NO_IV} PI TES TES2 TES3`)} DL ${FIXED_WEIGHTS}`, MIXED = `${without(ODDS, `${NO_IV} Q QPROFILE`)} ${REML} GLMM`;

// What the screen says in one place, and both reports in theirs
const says = (name, reports, id, onScreen, inReport = onScreen) => chk(`${name}: "${inReport}" on screen and in both reports`,
  screenText(id).replace(/\u00a0/g, " ").includes(onScreen) && reports.every(t => t.includes(inReport)), `screen: ${screenText(id).slice(0, 700)}\n  report: ${reports[0].slice(0, 1500)}`);

const PART = process.argv[2];
if (!PART || PART === "1") {
console.log("--- Pooling, τ² and intervals ---");
fill("OR", bcg());
await run();
const first = await compare("REML", `${ODDS} ${REML} ${FIXED_WEIGHTS}`);
chk("works named in the texts are found", [["Higgins", "2009"], ["Stanley,Doucouliagos", "2014"], ["Simonsohn", "2015"], ["van Assen", "2015"], ["Vevea,Woods", "2005"]].every(([n, y]) => named(first[0].split("| References |")[0]).some(([names, year]) => names.join() === n && year === y)), JSON.stringify(named(first[0].split("| References |")[0])));
const ESTIMATORS = { DL: "DL", ML: REML, PM: "PM", DLIT: "PM", EB: "EB", PMM: "MEDIAN", GENQM: "MEDIAN", HE: "HE", HS: "HS", HSk: "HSk", SJ: "SJ", GENQ: "GENQ", SQGENQ: "GENQ", EBLUP: "REML" };
for (const [method, works] of Object.entries(ESTIMATORS)) {
  choose("tauMethod", method);
  await run();
  await compare(method, `${ODDS} ${works} ${FIXED_WEIGHTS}`);
}
choose("tauMethod", "REML");
}

if (!PART || PART === "2") {
console.log("--- Other pooling methods and intervals ---");
for (const [method, type, works] of [["MH", "OR", `${FIXED} MH MH_OR`], ["MH", "RR", `${FIXED} MH MH_RR`], ["MH", "RD", `${FIXED} MH MH_RR MH_RD`],
  ["Peto", "OR", `${FIXED} PETO`], ["GLMM", "OR", `${MIXED} ${FIXED_WEIGHTS}`]]) {
  fill(type, bcg());
  choose("tauMethod", method);
  await run();
  await compare(`${method}, ${type}`, works);
}
fill("OR", bcg());
choose("tauMethod", "REML");
for (const [method, works] of [["KH", "KH"], ["t", "T"], ["PL", ""]]) {
  choose("ciMethod", method);
  await run();
  const both = await compare(`CI: ${method}`, `${ODDS} ${REML} ${FIXED_WEIGHTS} ${works}`);
  if (method === "KH") says("CI: KH", both, "results", "t(12) = ", "t(12)-statistic | ");
}
choose("ciMethod", "normal");

fill("SMD");
await run();
{
  const ROUGH = "(only rough: the formula is for two independent groups)", EXCEEDS = "a randomly drawn score from group 1 exceeds group 2";
  const both = await compare("standardised mean differences", `${GENERIC} ${REML} PETERS SUBGROUP ${FIXED_WEIGHTS} CLES`);
  chk("CLES of two groups: no caution", screenText("results").includes("CLES: ") && !screenText("results").includes(ROUGH) && both.every(t => t.includes(EXCEEDS) && !t.includes(ROUGH)));
  for (const type of ["SMD_paired", "SMD1", "SMCC"]) {
    fill(type);
    await run();
    const texts = [htmlText(await report()), await wordText()];
    chk(`CLES of ${type}: only rough, on screen and in both reports`, screenText("results").includes(ROUGH) && texts.every(t => t.includes(ROUGH) && !t.includes(EXCEEDS)), screenText("results").slice(0, 500));
  }
}

console.log("--- Means and SDs from medians, SEs and CIs ---");
for (const [name, summary, works, note] of [
  ["quartiles", { q1: "3", med: "5", q3: "7.2" }, "LUO WAN SHI_TEST", "⚠ Means or SDs estimated from the median, quartiles or range: S1."],
  ["quartiles and range, log-normal", { min: "1.5", q1: "3", med: "5", q3: "8.3", max: "17", dist: "lognormal" }, "LUO SHI_SD SHI_LOG SHI_TEST", "⚠ Means or SDs estimated from the median, quartiles or range: S1."],
  ["skewed, estimated anyway", { q1: "3", med: "3.3", q3: "7.2", anyway: true }, "LUO WAN SHI_TEST", "Estimated although the skewness test is significant, so the result can be far off: S1."],
  ["width of the IQR", { med: "5", iqr: "4.2" }, "WAN", "⚠ Means or SDs estimated from the median, quartiles or range: S1."],
  ["width of the IQR, minimum and maximum", { min: "1.5", med: "5", max: "11", iqr: "4.2" }, "LUO SHI_SD SHI_TEST", "⚠ Means or SDs estimated from the median, quartiles or range: S1."],
  ["CI", { lo: "4", hi: "6.1", level: "90" }, "", "ℹ Means or SDs calculated from the SE or CI, which is exact: S1."],
]) {
  const typed = [[5.5, 4], [5.1, 4.6], [6.2, 5], [5, 4.9], [5.9, 4.2]].map(([m1, m2], i) => ({ study: `S${i + 2}`, inputs: { m1: String(m1), sd1: "2", n1: String(30 + 9 * i), m2: String(m2), sd2: "2.2", n2: String(28 + 7 * i) } }));
  await upload("sessionFile", "session.json", JSON.stringify({ version: 1, settings: { effectType: "MD" }, moderators: [],
    studies: [{ study: "S1", inputs: { m1: "", sd1: "", n1: "40", m2: "4", sd2: "2", n2: "38" }, summary: { 1: summary } }, ...typed] }));
  await run();
  const both = await compare(name, `${GENERIC} ${REML} PETERS ${FIXED_WEIGHTS} ${works}`);
  says(name, both, "results", note);
  if (summary.iqr && !summary.min) says(name, both, "results", "Median taken as the mean, which assumes symmetric data, and skewness could not be tested: S1 (group 1).");
  const line = screenText("results").replace(/\u00a0/g, " ").match(/RE without the studies with estimated values: (.*? k = 5 of 6)/)?.[1];
  chk(`${name}: the result without S1`, works ? line && both.every(t => t.includes(`RE without the studies with estimated values | ${line} |`)) : !line && both.every(t => !t.includes("RE without")), line);
}

console.log("--- Few studies: why an analysis has no result, on screen and in both reports ---");
for (const [name, rows, pcurve, puniform, selection, cites] of [
  ["1 study", [[.5, .04]], "Insufficient data: p-curve needs at least 3 significant results (p < .05), and there is 1.", "Insufficient data: p-uniform needs at least 3 significant results (p < .05) in the direction of the fixed-effect estimate, and there is 1.", "Insufficient studies: need at least 3 (have 1).",
    "REML Q I2 FSN_R FSN_O WAAP WLS PCURVE PUNIF CUMULATIVE ORCHARD"],
  ["2 studies, none significant", [[.1, .04], [.2, .05]], "needs at least 3 significant results (p < .05), and there are none.", "in the direction of the fixed-effect estimate, and there are none.", "need at least 3 (have 2).",
    `${REML} TAU2 Q I2 QPROFILE FSN_R FSN_O TES TES2 TES3 WAAP WLS PCURVE PUNIF INFL BAUJAT RADIAL CUMULATIVE ORCHARD ${BAYES}`],
]) {
  fill("GENERIC", generic(rows));
  await run();
  const texts = [["pCurvePanel", "P-curve (Simonsohn et al., 2014)", pcurve], ["pUniformPanel", "P-uniform (van Assen et al., 2015)", puniform], ["selectionModelPanel", "Step-Function Selection Model", selection]];
  const both = await compare(name, cites);
  says(name, both, "results", "— (k < 3)", "Prediction interval (PI) | — (k < 3)");
  for (const [panel, heading, text] of texts) {
    const sentence = both[0].split(`${heading} | ℹ`)[1]?.split(" | ")[0].trim() ?? "";
    chk(`${name}: ${heading}`, sentence.includes(text) && screenText(panel).includes(sentence) && both.every(t => t.includes(`${heading} | ℹ`)), `report: ${sentence}; screen: ${screenText(panel)}`);
  }
}
fill("GENERIC", generic([[-.9, .001], [.5, .04], [.6, .05], [.55, .04], [.52, .05]]));
choose("selMode", "mle");
await run();
const opposite = await compare("effects of both signs", `${GENERIC} ${REML}`);
const SIGN = "Insufficient data: p-uniform needs at least 3 significant results (p < .05) in the direction of the fixed-effect estimate, and there is 1.";
chk("p-uniform: significant results of the opposite sign do not count", screenText("pUniformPanel").includes(SIGN) && opposite.every(t => t.includes(SIGN)), screenText("pUniformPanel"));
const TOO_FEW = "Insufficient studies: need at least 8 (have 5).";
chk("selection model with estimated weights: too few studies", screenText("selectionModelPanel").includes(TOO_FEW) && opposite.every(t => t.includes(TOO_FEW)), screenText("selectionModelPanel"));

// All studies in one cluster: neither model has a result
fill("OR", bcg(() => "", () => "A"));
choose("selMode", "sensitivity");
await run();
{
  const both = await compare("one cluster", `${ODDS} ${REML} ${FIXED_WEIGHTS}`);
  for (const [id, heading] of [["rveSummary", "Robust Variance Estimation (RVE)"], ["threeLevelSummary", "Three-Level Meta-Analysis"]]) {
    const sentence = both[0].split(`${heading} | ⚠`)[1]?.split(" | ")[0].trim() ?? "";
    chk(`one cluster: ${heading}, why there is no result`, sentence.length > 20 && screenText(id).includes(sentence) && both.every(t => t.includes(`${heading} | ⚠`)), `report: ${sentence}; screen: ${screenText(id)}`);
  }
}
// Equal effects with equal variances: no Egger, Begg or FAT-PET, so their papers are not named either
fill("GENERIC", generic([[.5, .04], [.5, .04], [.5, .04], [.5, .04]]));
await run();
const EQUAL = `${without(GENERIC, "EGGER BEGG FAT FATPET PET10 BLUP")} ${REML} ${FIXED_WEIGHTS}`;
await compare("equal effects", EQUAL);
choose("ciMethod", "KH");
await run();
says("equal effects, KH", await compare("equal effects, KH", `${EQUAL} KH`), "results", "The effects do not differ at all, so the Knapp-Hartung SE is 0");
choose("ciMethod", "normal");
// Each study in a cluster of its own
fill("GENERIC", generic(SMALL_STUDIES).map((r, i) => [...r.slice(0, -1), `c${i}`]));
await run();
says("a cluster for each study", await compare("a cluster for each study", `${GENERIC} ${REML} ${CLUSTERS} ${FIXED_WEIGHTS}`), "results", "all singletons (HC-robust)");
choose("selMode", "mle");
}

if (!PART || PART === "3") {
console.log("--- Publication bias ---");
choose("selMode", "mle");
fill("GENERIC", generic(SMALL_STUDIES).map((r, i) => [...r.slice(0, -1), `c${i % 5}`]));
choose("selCuts", "0.025, 0.5, 1");
set("useTrimFill", true); set("useTFAdjusted", true);
await run();
document.querySelector('.funnel-mode-btn[data-mode="contour"]').click();
{
  const both = await compare("trim-and-fill, clusters, contours", `${GENERIC} ${REML} ${CLUSTERS} TF CONTOUR VH`);
  const [, re, word] = screenText("rveSummary").replace(/\u00a0/g, " ").match(/RE \(cluster-robust\): (\S+) · (RVE estimate is (?:higher|lower|equal))/) ?? [];
  says("RVE beside RE", both, "rveSummary", `${re} · ${word}`);
  const rve = both[0].match(/\| RVE Pooled Estimate \|.*?(-?\d*\.\d{3})/)?.[1];
  chk("RVE beside RE: higher or lower, by the numbers", rve && rve !== re && word === `RVE estimate is ${+rve > +re ? "higher" : "lower"}`, `RVE ${rve}, RE ${re}, ${word}: ${both[0].match(/RVE Pooled Estimate.{300}/)?.[0]}`);
}
document.querySelector('.funnel-mode-btn[data-mode="classic"], .funnel-mode-btn:not([data-mode="contour"])').click();
set("useTFAdjusted", false); set("useTrimFill", false);
for (const [fn, work] of [["halfnorm", "PRESTON"], ["negexp", "PRESTON"], ["power", "METAFOR"], ["beta", "BETA"]]) {
  choose("selWeightFn", fn);
  await run();
  await compare(`selection model: ${fn}`, `${GENERIC} ${REML} ${CLUSTERS} ${work}`);
}
choose("selWeightFn", "stepfun"); choose("selMode", "sensitivity");
choose("rveWeighting", "hier"); choose("threeLevelMethod", "ML");
$("goshRun").click();
await until("GOSH", () => $("goshPlotBlock").style.display !== "none");
await compare("GOSH", `${GENERIC} ${REML} ${CLUSTERS} BETA GOSH`);                 // the selection model of the run before
await run();
await compare("RVE with hierarchical weights, three-level model with ML", `${GENERIC} ${REML} ${CLUSTERS} ${FIXED_WEIGHTS} GOSH`);
choose("rveWeighting", "corr"); choose("threeLevelMethod", "REML");
choose("clusterCorrection", "CR1");
await run();
await compare("cluster-robust SEs with CR1", `${GENERIC} ${REML} ${without(CLUSTERS, "CR2")} ${FIXED_WEIGHTS} GOSH`);
choose("clusterCorrection", "CR2");
// The robust tests of a meta-regression: with CR2 they are HTZ tests, and their paper is cited
fill("OR", bcg(() => "", i => `c${i % 5}`));
addModerator("ablat", REF.bcg.ablat); addModerator("size", REF.bcg.counts.map(([a, b]) => Math.round(Math.log(a + b) * 100) / 100));
for (const [correction, works] of [["CR2", `${CLUSTERS} HTZ`], ["CR1", without(CLUSTERS, "CR2")]]) {
  choose("clusterCorrection", correction);
  await run();
  await compare(`meta-regression with clusters, ${correction}`, `${ODDS} ${REML} ${REGRESSION} ${works}`);
}
choose("clusterCorrection", "CR2");
noModerators();

console.log("--- Subgroups and regression ---");
const NAME = "Mean dose (mg) & é";
fill("OR", bcg(i => "ab"[i % 2]));
addModerator(NAME, REF.bcg.ablat); addModerator("size", REF.bcg.counts.map(([a, b]) => Math.round(Math.log(a + b) * 100) / 100));
choose("mccMethod", "holm");
await run();
$("permRunBtn").click();
await until("permutation test", () => /\d+ permutations/.test($("permResults").textContent));
await compare("two moderators, Holm, permutation", `${ODDS} ${REML} ${REGRESSION} SUBGROUP HOLM PERM`);
{
  // The headings of the HTML report are in capitals, but a name stays as the user typed it
  const page = document.createElement("div"), html = await report();
  page.innerHTML = html.slice(html.indexOf("<body>"));
  const css = html.match(/<style>([^]*?)<\/style>/)[1], headings = [...page.querySelectorAll("h1, h2, h3, h4")].filter(h => h.textContent.includes(NAME));
  chk("the name of a moderator in a heading keeps its small letters", headings.length === 1 && headings.every(h => h.querySelector(".as-typed")?.textContent === NAME) && /\.as-typed { text-transform: none; }/.test(css), headings.map(h => h.innerHTML).join());
}
choose("mccMethod", "none");
choose("tauMethod", "GLMM");
await run();
await compare("regression with a GLMM", `${MIXED} SUBGROUP ${REGRESSION}`);
choose("tauMethod", "REML");
noModerators();
$("modType").value = "rcs3"; addModerator("x", REF.bcg.ablat); $("modType").value = "linear";
addModerator("w", REF.bcg.ablat, "scaleMod");
await run();
await compare("spline and location-scale model", `${ODDS} ${REML} SUBGROUP SPLINE LS AIC BIC`);
// Tests per moderator, one that cannot be done, and a study left out
$("scaleModType").value = "categorical"; addModerator("site", REF.bcg.ablat.map((_, i) => i ? "a" : ""), "scaleMod"); $("scaleModType").value = "linear";
await run();
{
  const both = await compare("location-scale model, tests per moderator", `${ODDS} ${REML} SUBGROUP SPLINE LS AIC BIC`);
  says("tests per moderator", both, "regressionPanel", "Scalesiteno test: only one category in the studies used", "| Scale | site | no test: only one category in the studies used |");
  says("a study left out", both, "regressionPanel", "1 study left out of the location-scale model, because it has no usable value for a moderator.");
}
removeTag("scaleModTags", "site");
// REML is cited for this model also where the pooling uses another estimator. Its note is not said twice: "a line is not repeated in another"
const MODEL = "Location-Scale Model | k = 13 · REML ·";
for (const [method, works, note, start = MODEL] of [
  ["DL", `${ODDS} DL REML`, "This model can be estimated only with REML or ML. It uses REML, not DL."],
  ["MH", `${without(FIXED, FIXED_WEIGHTS)} REML MH MH_OR`, "This analysis has no Mantel-Haenszel version. It uses inverse-variance pooling with REML, with a continuity correction where needed."],
  ["GLMM", MIXED, "This analysis has no GLMM version. It uses inverse-variance pooling with ML, with a continuity correction where needed.", MODEL.replace("REML", "ML")],
]) {
  choose("tauMethod", method);
  await run();
  const both = await compare(`location-scale model, ${method}`, `${works} SUBGROUP SPLINE LS AIC BIC`);
  says(`location-scale model, ${method}`, both, "regressionPanel", note);
  chk(`location-scale model, ${method}: its estimator`, both.every(t => t.includes(start)), both[0].match(/Location-Scale Model \| .{60}/)?.[0]);
}
choose("tauMethod", "REML");
noModerators();
// Three studies: τ² = 0, so no BLUPs, and fewer than three significant results
const FEW = `${without(ODDS, "BLUP PCURVE2")} ${REML}`;
fill("OR", bcg().slice(0, 3));
addModerator("a", [1, 2, 3]); addModerator("b", [1, 0, 1]);
await run();
await compare("regression without a result", FEW);
noModerators();
$("modType").value = "rcs3"; addModerator("x", [1, 2, 3]); $("modType").value = "linear";
await run();
await compare("a spline that cannot be fitted", FEW);
noModerators();

console.log("--- Multivariate ---");
fillMV(REF.berkey.rows, ["x"]);
for (const [name, change] of [["CS", () => {}], ["UN, ML and t", () => { choose("mvStruct", "UN"); choose("mvMethod", "ML"); choose("mvCiMethod", "t"); }]]) {
  change();
  await run();
  await compare(`multivariate, ${name}`, "MV MV2 MV3 Q I2 REML AIC BIC");
}

console.log("--- Network ---");
// Networks of crosscheck_network.json. The studies get neutral names: "BAATAF 1990" would be read as a work that a text names
const NETWORKS = JSON.parse(readFileSync(new URL("../crosscheck_network.json", import.meta.url))).networks;
const arms = (network, columns) => {
  const { rows } = NETWORKS.find(n => n.name === network), studies = [...new Set(rows.study)];
  return rows.study.map((study, i) => [`s${studies.indexOf(study) + 1}`, rows.treatment[i], ...columns.map(column => rows[column][i])]);
};
const EVENTS = ["events", "n"], MEANS = ["mean", "sd", "n"];
for (const [name, measure, rows, settings, works, ...said] of [
  // Loops and studies of three arms: every test is made. The study without events is left out
  ["with loops and studies of three arms", "OR", arms("Dogliotti 2014", EVENTS), { netDirection: "small" },
    "NET RILEY NET_MULTIARM REML Q I2 QPROFILE PI NET_Q NET_DESIGN DL NET_DL NET_SPLIT NET_SHARE NET_RANK NET_PROB NET_FUNNEL EGGER CR2", "⚠ s20: no arm has events", "Ranking by P-score (equal to SUCRA) | Rank | Treatment | P-score", "Probability of each rank | Treatment | Rank 1 | Rank 2", "Leave-one-out | Without study | τ² | I² | p inconsistency"],
  ["the same, not ranked, DL and t intervals", "OR", arms("Dogliotti 2014", EVENTS), { netMethod: "DL", netCiMethod: "t", netDirection: "" },
    "NET RILEY NET_MULTIARM DL NET_DL Q I2 QPROFILE PI T NET_Q NET_DESIGN NET_SPLIT NET_SHARE NET_FUNNEL EGGER CR2", "The treatments are not ranked, because it was not said whether small or large values are better.", "95% CI, t-distribution (df = 16)"],
  // Two treatments: a test within the one design, nothing else to compare
  ["two treatments", "OR", arms("two treatments", EVENTS), { netMethod: "PM", netCiMethod: "normal", netDirection: "large" },
    "NET RILEY PM Q I2 QPROFILE PI NET_Q NET_RANK NET_PROB NET_FUNNEL EGGER CR2", "The network has only two treatments, so this is an ordinary meta-analysis."],
  // As many studies as treatments less one: no degrees of freedom, so no estimator, no test and no interval of prediction
  ["no degrees of freedom", "MD", arms("tree, one study each", MEANS), { netMethod: "REML", netDirection: "" }, "NET RILEY NET_FUNNEL", "The network has no degrees of freedom left"],
]) {
  fillNetwork(measure, rows);
  for (const [id, value] of Object.entries(settings)) choose(id, value);
  await run();
  const both = await compare(`network, ${name}`, works);
  for (const text of said) chk(`network, ${name}: "${text}" in both reports`, both.every(t => t.includes(text)), both[0].slice(0, 1500));
  chk(`network, ${name}: nothing that says what to do on the page`, both.every(t => !/click Run|This row is left out|Standard mode has more|until you choose|Alt\+|point at a study/.test(t)));
}
// The messages that say on the page what to do say only what is so in a report: a name written two ways, a number that is none, a reference treatment that is gone
fillNetwork("OR", [["s1", "A", 4, 50], ["s1", "B", 9, 50], ["s2", "a ", 3, 40], ["s2", "B", 8, 40], ["s3", "A", 5, 60], ["s3", "B", 9, 60], ["s3", "C", "five", 60], ["s4", "C", 4, 30], ["s4", "B", 7, 30]]);
choose("netDirection", "small");
await run();
{
  const both = await compare("network, messages", "NET RILEY REML Q I2 QPROFILE PI NET_Q NET_RANK NET_PROB NET_FUNNEL");
  const page = screenText("netValidationWarnings");
  chk("network, messages: the page says what to do", /This row is left out\./.test(page) && page.includes("If they are the same, write them the same way."), page);
  chk("network, messages: the reports say what happened", both.every(t => t.includes("⚠ s3 / C: Events: “five” is not a number. This arm is left out.")
    && t.includes("names differ only in capitals or spaces. |") && !/This row is left out|write them the same way/.test(t)), both[0].slice(0, 1500));
}

// Reported effects. Two studies of three treatments, one with effects that do not fit together; CIs, SEs and both; two studies left out
const HR = [["s1", "A", "P", 0.72, 0.55, 0.94, null], ["s2", "B", "P", 0.58, 0.46, 0.73, null], ["s3", "A", "B", 0.9, null, null, 0.14], ["s4", "A", "P", 0.68, 0.5, 0.92, null], ["s4", "B", "P", 0.79, 0.59, 1.06, null],
  ["s4", "A", "B", 0.86, 0.62, 1.19, null], ["s5", "B", "P", 0.85, 0.65, 1.11, null], ["s5", "C", "P", 0.6, 0.45, 0.8, null], ["s5", "B", "C", 1.3, 0.96, 1.76, null], ["s6", "C", "P", 0.66, 0.48, 0.91, 0.16],
  ["s7", "B", "P", 0.8, 0.6, 1.07, 0.3], ["s8", "A", "P", 1.12, 0.87, 1.44, null], ["s9", "A", "C", 1.2, 0.8, 1.8, null], ["s9", "A", "P", 0.8, 0.6, 1.07, null]];
const WHY = "the SE and the 95% CI of B vs P differ by more than 10%: the SE is 0.3, but the CI (0.6 to 1.07) gives an SE of 0.148 for the logarithm of the HR";
for (const [name, measure, rows, settings, works, said, not] of [
  // What the SEs of all pairs say about the covariance: Rücker & Schwarzer (2014), section 3.3.2. So a study of three treatments cites it, as with study arms
  ["hazard ratios, with two studies left out", "HR", HR, { netMethod: "REML", netDirection: "small", netReference: "P" },
    "NET RILEY NET_MULTIARM REML Q I2 QPROFILE PI NET_Q NET_DESIGN DL NET_DL NET_SPLIT NET_SHARE NET_RANK NET_PROB NET_FUNNEL EGGER CR2",
    ["Data | Reported effects (11 comparisons from 7 studies)", "A study with three treatments or more counts in the line of each pair",
      `⚠ s7: ${WHY}. This study is left out. |`, `Left out: s7 (${WHY}); s9 (there is no row for C vs P, and a study needs a row for every pair of its treatments).`, "* In this study a reported effect differs by more than 0.15 SE from the one that is used: s5, up to 0.210 SE.",
      "s5 * | B vs C | 1.3 | 95% CI [0.96, 1.76] | [0.960, 1.760]", "s6 | C vs P | 0.66 | SE 0.16, 95% CI [0.48, 0.91] | [0.482, 0.903]", "a lower hazard of the event with the treatment than with P, above 1 a higher hazard"], ["clear one of the two"]],
  // Only studies of two treatments with an SE: nothing about CIs, or about studies of three treatments
  ["a loop of reported mean differences", "MD", [["s1", "A", "B", 1, null, null, 0.3], ["s2", "B", "C", 0.5, null, null, 0.3], ["s3", "A", "C", 2.5, null, null, 0.4]], { netMethod: "REML", netDirection: "" },
    "NET RILEY REML Q I2 QPROFILE PI NET_Q NET_DESIGN NET_SPLIT NET_SHARE NET_FUNNEL", ["Data | Reported effects (3 comparisons from 3 studies)", "Study | Comparison | Reported MD | Reported SE | Calculated 95% CI", "s2 | B vs C | 0.5 | 0.3 | [-0.088, 1.088]"],
    ["2 × 1.96", "logarithm", "three treatments or more", "In this study", "Left out"]],
]) {
  fillEffects(measure, rows);
  for (const [id, value] of Object.entries(settings)) choose(id, value);
  await run();
  const both = await compare(`network, ${name}`, works), page = screenText("netStudies").match(/The (hazard ratio|mean difference) of the treatment named first against the second.*?with the normal distribution\./)?.[0];
  for (const text of said) chk(`network, ${name}: "${text.slice(0, 90)}" in both reports`, both.every(t => t.includes(text)), both[0].slice(0, 2500));
  chk(`network, ${name}: nothing that does not belong in these reports`, both.every(t => ![...not, "click Run", "until you choose", "Alt+", "Participants", " arms"].some(text => t.slice(0, t.lastIndexOf("References")).includes(text))), not.join());
  chk(`network, ${name}: the note of the study table is that of the screen`, page && both.every(t => t.includes(page)), page);
}
}

console.log("--- Colours of the HTML report ---");
// The contrast of WCAG 2.1 (https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio), at least 4.5 for text (criterion 1.4.3, level AA)
const luminance = hex => {
  const h = hex.length === 4 ? hex.replace(/[^#]/g, "$&$&") : hex, [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (hi + 0.05) / (lo + 0.05); };
// The numbers of the standard: 21 for black on white, and #767676 is the lightest grey with 4.5 on white
if (!PART || PART === "3") chk("contrast: 21 and 4.54", contrast("#000", "#fff").toFixed(2) === "21.00" && contrast("#767676", "#ffffff").toFixed(2) === "4.54", [contrast("#000", "#fff"), contrast("#767676", "#fff")]);

// Every class of the style sheet, in every place where it can stand; the saved reports below have only some of the combinations
const ROWS = ["", "", "imputed", "imputed", "pooled", "pooled", "intercept", "intercept", "flagged", "flagged", "imputed flagged", "intercept flagged"].map(c => `<tr class="${c}"><td>1</td><td>2</td></tr>`).join("");
const EVERYTHING = ["stat-table", "stat-table study-tbl", "apa-table"].map(c => `<table class="${c}"><thead><tr><th>a</th><th>b</th></tr></thead><tbody>${ROWS}</tbody><tfoot><tr><td colspan="2"><span class="apa-note">n</span></td></tr></tfoot></table>`).join("")
  + ["meta-line", "note", "report-meta", "report-warning", "convergence-warning", "apa-table-title", "apa-table-subtitle", "apa-figure-num", "apa-figure-title", "apa-figure-note", ""].map(c => `<p class="${c}">t</p>`).join("")
  + `<h1>1</h1><h2>2</h2><h3>3</h3><ol class="apa-references"><li>r <a href="#">l</a></li></ol>`;
if (!PART || PART === "3") savedReports.set("every class", `<body>${EVERYTHING}<section>${EVERYTHING}</section></body>`);

const specificity = s => [/#[\w-]+/g, /\.[\w-]+|\[[^\]]*\]|:(?!not|has|:)[\w-]+(\([^)]*\))?/g, /(^|[\s>+~(])[a-z][\w-]*/g].reduce((sum, re) => sum * 100 + (s.match(re) ?? []).length, 0);
function lowContrast(css, html, paper) {
  const page = new window.DOMParser().parseFromString(html.replace(/<style[^]*?<\/style>|<svg[^]*?<\/svg>/g, ""), "text/html");
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  const rules = [...style.sheet.cssRules].flatMap(r => !r.media ? [r] : r.media.mediaText === "print" && paper ? [...r.cssRules] : []);
  style.remove();
  const variables = {}, given = { color: new Map(), background: new Map() };       // element → [weight, value]
  for (const rule of rules) for (const selector of rule.selectorText.split(/,(?![^(]*\))/).map(s => s.trim())) {
    if (selector === ":root") for (const [, name, value] of rule.cssText.matchAll(/(--[\w-]+):\s*([^;]+);/g)) variables[name] = value.trim();
    if (/::|^svg|^:root/.test(selector)) continue;
    for (const prop of ["color", "background"]) {
      const value = rule.style.getPropertyValue(prop);
      if (!value) continue;
      const weight = specificity(selector) + (rule.style.getPropertyPriority(prop) ? 1e9 : 0);
      for (const el of page.querySelectorAll(selector)) if (weight >= (given[prop].get(el)?.[0] ?? -1)) given[prop].set(el, [weight, value]);
    }
  }
  for (const el of page.querySelectorAll("[style]")) for (const prop of ["color", "background"]) if (el.style.getPropertyValue(prop)) given[prop].set(el, [1e8, el.style.getPropertyValue(prop)]);
  const valueOf = (prop, el) => {
    for (let e = el; e; e = e.parentElement) {
      const v = given[prop].get(e)?.[1].replace(/var\((--[\w-]+)\)/, (_, name) => variables[name]);
      if (v && !["none", "inherit", "transparent"].includes(v)) return v.startsWith("rgb") ? "#" + v.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, "0")).join("") : v;
    }
  };
  const pairs = new Map();
  for (const el of page.body.querySelectorAll("*")) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const pair = [valueOf("color", el), valueOf("background", el)].join(" on ");
    if (!pairs.has(pair)) pairs.set(pair, `${el.closest("tr")?.className ?? ""} ${el.tagName.toLowerCase()}.${el.className}`.trim());
  }
  return { n: pairs.size, low: [...pairs].filter(([pair]) => !(contrast(...pair.split(" on ")) >= 4.5)).map(([pair, where]) => `${pair} = ${contrast(...pair.split(" on ")).toFixed(2)} (${where})`) };
}
for (const theme of ["light", "dark"]) {
  if ((document.documentElement.dataset.theme === "light") !== (theme === "light")) $("themeToggle").click();
  const css = (await report()).match(/<style>([^]*?)<\/style>/)[1];
  for (const [name, html] of savedReports) for (const paper of [false, true]) {
    const { n, low } = lowContrast(css, html, paper);
    chk(`${theme} app, ${paper ? "on paper" : "on screen"}, ${name}: the contrast of the text is 4.5 or more`, n > 3 && !low.length, `${n} pairs; ${low.join("; ")}`);
  }
}

// I² is in every report; each other work must be expected in at least one analysis above, and in at least one not. Each part does this for the works named here,
// part 3 for all others: a new work must be in one of its analyses, or be named here
const CITED = { 1: "REML PM EB MEDIAN HE HS HSk SJ GENQ PL DL", 2: "MH MH_OR MH_RR MH_RD PETO GLMM KH T CLES LUO WAN SHI_SD SHI_LOG SHI_TEST" }, elsewhere = Object.values(CITED).join(" ").split(" ");
for (const [key, set] of seen) if (!PART || (CITED[PART] ? CITED[PART].split(" ").includes(key) : !elsewhere.includes(key)))
  chk(`${key} is cited in some analyses${key === "I2" ? "" : " and not in others"}`, set.has(true) && (key === "I2" || set.has(false)), [...set]);

finish(`comparisons of the two reports${PART ? `, part ${PART}` : ""}`);
