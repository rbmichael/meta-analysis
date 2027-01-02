// =============================================================================
// run-texts.mjs — the help texts (help.js), the methods guide (guide.js) and their links, against the page and the code;
//                 and the About tab and README.md, against the guide, the page and the code
//
//   node js/tests/harness/run-texts.mjs           (also part of run_tests.mjs, as its own process)
//
// A number in a text (a minimum number of studies, a default, a limit) is read from the text and compared with what the
// code does or what index.html holds, so that a change of one without the other fails here. The formulas in both, and
// what they say is added for a zero cell, are calculated as they are printed and compared with the results of the app.
// =============================================================================
import { readFileSync, readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { HELP } from "../../ui/help.js";
import { HELP_LABELS } from "../../ui/help-labels.js";
import { GUIDE, HELP_TO_GUIDE } from "../../ui/guide.js";
import { effectProfiles } from "../../core/profiles.js";
import { fmt } from "../../core/format.js";
import { bivariateNormalCDF, chiSquareQuantile, hedgesJ, logGamma, normalCDF, normalQuantile, tCritical } from "../../core/utils.js";
import * as A from "../../stats/analysis.js";
import { wls } from "../../core/linalg.js";
import { trimFill } from "../../stats/trimfill.js";
import { GOSH_DEFAULT_MAX_SUBSETS, GOSH_MAX_ENUM_K, GOSH_MAX_K, goshCompute } from "../../stats/gosh.js";
import { mvMeta, vcalc } from "../../stats/multivariate.js";
import { CITATIONS } from "../../io/citations.js";
import { NETWORK_FUNNEL_LOOKS } from "../../io/sections.js";
import { convertGroup } from "../../core/convert.js";
import { PUBLISHED } from "../published.js";
import { SUMMARY_COLUMNS, readDist, summaryColumn } from "../../io/csv.js";

let passed = 0, failed = 0;
const chk = (label, ok, got = "") => {
  if (ok) passed++; else failed++;
  if (!ok) console.log(`  ❌ ${label}${got === "" ? "" : ` — got ${got}`}`);
};
const none = (label, list) => chk(label, !list.length, [...new Set(list)].slice(0, 12).join("; "));

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const page = new JSDOM(read("../../../index.html")).window.document;
const topics = GUIDE.flatMap(section => section.topics);
const topic = id => topics.find(t => t.id === id);
const decode = html => html.replace(/&nbsp;|&ensp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&[lr]squo;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&amp;/g, "&");
const plain = html => decode(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ");
const text = id => HELP[id] ? HELP[id].body.replace(/\s+/g, " ") : topic(id) ? plain(topic(id).body) : "";
// The number that a text gives, where it says what the pattern describes
const says = (id, pattern) => { const m = text(id).match(pattern); return m ? Number(m[1].replace(/\s/g, "")) : `nothing like ${pattern}`; };
const agree = (what, code, ...places) => { for (const [id, pattern] of places) { const n = says(id, pattern); chk(`${id}: ${what} is ${code}`, n === code, n); } };
const value = id => page.getElementById(id).value;
const options = id => [...page.getElementById(id).options].map(o => o.value);

// ── Keys and links ───────────────────────────────────────────────────────────
console.log("--- Keys and links ---");
{
  const code = ["../../ui", "../../io", "../../plots"].flatMap(dir => readdirSync(new URL(dir + "/", import.meta.url))
    .filter(f => f.endsWith(".js") && !["help.js", "help-labels.js", "guide.js"].includes(f)).map(f => read(`${dir}/${f}`))).join("\n");
  const used = new Set();
  // A key opens a text only on a button with the class help-btn
  for (const el of page.querySelectorAll("[data-help], [data-help-select]")) {
    chk(`the key ${el.dataset.help ?? el.dataset.helpPrefix} is on a help button`, el.classList.contains("help-btn"), el.outerHTML.slice(0, 120));
    if (!el.classList.contains("help-btn")) continue;
    if (el.dataset.help) used.add(el.dataset.help);
  }
  for (const [, key] of code.replace(/\/\/.*$/gm, "").matchAll(/data-help="([\w.]+)"/g)) used.add(key);
  for (const [, key] of code.matchAll(/\b(?:hBtn|helpBtn|helpButton)\("([\w.]+)"\)/g)) used.add(key);
  // The keys that follow a menu
  const types = Object.keys(effectProfiles);
  const prefixes = { effect: types, tau: options("tauMethod"), ci: options("ciMethod"), cumorder: options("cumulativeOrder") };
  for (const el of page.querySelectorAll("[data-help-select]")) {
    const prefix = el.dataset.helpPrefix.replace(/\.$/, "");
    chk(`the menu of ${prefix}. is known here`, prefix in prefixes);
    for (const v of prefixes[prefix] ?? []) used.add(`${prefix}.${v}`);
  }
  for (const fn of ["model", ...options("selWeightFn").filter(v => `sel.${v}` in HELP)]) used.add(`sel.${fn}`);
  // Keys that the code gives to a function that makes the button, such as { key: "bias.harbord" }
  for (const key of Object.keys(HELP)) if (code.includes(`"${key}"`) || code.includes(`'${key}'`)) used.add(key);

  none("every key that is used has a text", [...used].filter(k => !(k in HELP)));
  none("every text is used", Object.keys(HELP).filter(k => !used.has(k)));
  none("every text has a guide topic", Object.keys(HELP).filter(k => !(k in HELP_TO_GUIDE)));
  none("every guide link is of an existing text", Object.keys(HELP_TO_GUIDE).filter(k => !(k in HELP)));
  none("every guide link goes to an existing topic", Object.entries(HELP_TO_GUIDE).filter(([, id]) => !topic(id)).map(String));
  none("every text has a label", Object.keys(HELP).filter(k => !HELP_LABELS[k] && !HELP_LABELS[k.split(".")[0]]));
  none("every label is used", Object.keys(HELP_LABELS).filter(k => !(k in HELP) && !(k in prefixes)));
  none("topic ids are unique", topics.map(t => t.id).filter((id, i, all) => all.indexOf(id) !== i));
  const links = topics.flatMap(t => [...t.body.matchAll(/href="([^"]*)"/g)].map(m => [t.id, m[1]]));
  none("every link in the guide goes to a topic", links.filter(([, href]) => !href.startsWith("#") || !topic(href.slice(1))).map(String));
  none("no topic links to itself", links.filter(([id, href]) => href === `#${id}`).map(String));
  const reached = new Set([...Object.values(HELP_TO_GUIDE), ...links.map(l => l[1].slice(1))]);
  none("every topic is reached from a text or another topic", topics.map(t => t.id).filter(id => !reached.has(id)));
  none("the topic of each effect type with means or SDs links to the topic on a median, SE or CI",
    types.filter(t => effectProfiles[t].groups && !links.some(([id, href]) => id === HELP_TO_GUIDE[`effect.${t}`] && href === "#guide-summaries")));
}

// ── Markup ───────────────────────────────────────────────────────────────────
console.log("--- Markup ---");
{
  // Names of columns, which have an underscore in the table too, and of options in R
  const names = new Set([...Object.keys(effectProfiles), ...Object.values(effectProfiles).flatMap(p => p.inputs),
    ...Object.values(effectProfiles).flatMap(p => p.groups ?? []).flatMap(group => Object.keys(SUMMARY_COLUMNS).map(field => summaryColumn(field, group)))]);
  const underscores = s => (s.replace(/[²³]/g, " ").match(/[\p{L}\p{N}\u0302\u0304)]+_[\p{L}\p{N}{(]+/gu) ?? []).filter(w => !names.has(w));
  for (const [key, { title, body }] of Object.entries(HELP)) {
    const s = `${title} ${body}`;
    none(`${key}: no underscore as subscript`, underscores(s));
    none(`${key}: no HTML, which a tooltip shows as text`, s.match(/<\/?[a-z]+[^>]*>|&\w+;|&#\d+;/gi) ?? []);
    none(`${key}: no character that cannot be shown`, s.match(/[\uFFFD\u0000-\u0009\u000B-\u001F]/g) ?? []);
    chk(`${key}: ends as a sentence`, /[.!?)]$/.test(body.trim()), body.slice(-30));
  }
  const VOID = new Set(["br", "hr"]);
  for (const t of topics) {
    for (const [what, html] of [["title", t.title], ["body", t.body], ...t.citations.map(c => ["reference", c])]) {
      const open = [], wrong = [];
      for (const [, end, tag] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^<>]*>/gi)) {
        if (VOID.has(tag)) continue;
        if (!end) open.push(tag); else if (open.pop() !== tag) wrong.push(`</${tag}>`);
      }
      none(`${t.id}, ${what}: balanced`, [...wrong, ...open]);
      const rest = html.replace(/<\/?[a-z][a-z0-9]*\b[^<>]*>/gi, "");
      none(`${t.id}, ${what}: < and > are written as &lt; and &gt;`, rest.match(/.{0,15}[<>].{0,15}/g) ?? []);
      if (what === "body") none(`${t.id}: & is written as &amp;`, rest.match(/&(?!#?\w+;).{0,15}/g) ?? []);
      none(`${t.id}, ${what}: no underscore as subscript`, underscores(plain(html).replace(/https?:\S+/g, "")));
      none(`${t.id}, ${what}: no character that cannot be shown`, html.match(/\uFFFD/g) ?? []);
    }
    // jsdom repairs wrong nesting, such as a list in a paragraph: the text must come back as it was written
    const box = page.createElement("div");
    box.innerHTML = t.body;
    const tags = s => (s.match(/<[a-z][a-z0-9]*/gi) ?? []).filter(x => x !== "<tbody").join();
    chk(`${t.id}: elements nested as HTML allows`, tags(box.innerHTML) === tags(t.body));
  }
  chk("line breaks in a tooltip are shown", /\.help-popover-body\s*\{[^}]*white-space:\s*pre-line/.test(read("../../../css/layout.css")));
}

// ── References ───────────────────────────────────────────────────────────────
console.log("--- References ---");
{
  const byWork = new Map();
  for (const t of topics) for (const c of t.citations) {
    const s = plain(c), [, first, year] = s.match(/^([^,.(]+).*?\((\d{4})\)/) ?? [];
    chk(`${t.id}: a reference has an author and a year`, !!year, s);
    chk(`${t.id}: a reference has a title in italics and ends as it should`, /<em>/.test(c) || /https?:/.test(c), s);
    const title = s.slice(s.indexOf(year) + 6).replace(/\W+/g, " ").trim().toLowerCase();
    // Tipton (2015) and Tipton & Pustejovsky (2015) are two works whose titles begin alike: these two need more of the title
    const work = `${first} ${year} ${title.slice(0, title.startsWith("small sample adjustments for ") ? 40 : 25)}`;
    if (!byWork.has(work)) byWork.set(work, new Set());
    byWork.get(work).add(c);
  }
  none("the same reference is written the same way everywhere", [...byWork].filter(([, forms]) => forms.size > 1).map(([work]) => work));
  // Author and year in the text: "Morris (1983)", "(Higgins et al. 2009)", "Knapp & Hartung, 2003"
  const missing = [];
  for (const t of topics) {
    const refs = t.citations.map(plain);
    for (const [, name, year] of plain(t.body).matchAll(/([A-ZÀ-Ž][\p{L}'-]+)(?:(?:,? (?:&|and) |, )[A-ZÀ-Ž][\p{L}'-]+)*(?: et al\.)?(?:'s)?,? \(?((?:19|20)\d\d)\b/gu))
      if (!refs.some(r => r.includes(name.replace(/'s$/, "").split("-")[0]) && r.includes(year)) && !/^(In|Since|January)$/.test(name)) missing.push(`${t.id}: ${name} ${year}`);
  }
  none("a work named in a topic is in its references", missing);
}

// ── About and README ─────────────────────────────────────────────────────────
console.log("--- About and README ---");
{
  const files = path => readdirSync(new URL(`../../../${path}`, import.meta.url)), file = path => read(`../../../${path}`).replace(/\r\n/g, "\n");
  const about = page.getElementById("aboutSection"), readme = file("README.md");
  const clean = s => s.replace(/\s+/g, " ").trim();
  // README as plain text: without marks for bold, italics, code and links
  const unmark = s => clean(decode(s.replace(/<\/?(?:sub|sup)>/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, "").replace(/(^|[^\w*])\*([^*\n]+)\*/g, "$1$2").replace(/\\([*_|])/g, "$1")));
  const [readmeText, readmeRefs] = readme.split("## Statistical references\n");
  const aboutText = (() => { const copy = about.cloneNode(true); copy.querySelector(".about-refs").remove(); return clean(copy.textContent); })();
  const texts = { About: aboutText, README: unmark(readmeText) };

  // The lists of references: those of the guide, written the same, in alphabetical order
  const list = [...about.querySelectorAll(".about-refs li")].map(li => clean(li.innerHTML.replace(/&amp;/g, "&")));
  const inReadme = readmeRefs.split("\n---")[0].match(/^- .*$/gm).map(r => clean(r.slice(2).replace(/\*([^*]+)\*/g, "<em>$1</em>")));
  const guide = [...new Set(topics.flatMap(t => t.citations))].map(c => clean(c.replace(/&amp;/g, "&").replace(/<\/?sub>/g, "")));
  none("a reference of the guide that is not in About", guide.filter(r => !list.includes(r)));
  none("a reference in About that the guide does not have", list.filter(r => !guide.includes(r)));
  // `:has()` in the style sheet of the report came in Firefox 121 and Safari 15.4 (caniuse.com/css-has); Safari 16.4 is for a regular expression in report.js
  chk("README: the oldest Firefox has :has(), which the report uses", !file("js/io/report.js").includes(":has(") || +readme.match(/Firefox (\d+)/)?.[1] >= 121, readme.match(/.*Firefox.*/)?.[0]);
  none("About and README: the same references", [...list.filter(r => !inReadme.includes(r)), ...inReadme.filter(r => !list.includes(r))]);
  for (const [where, refs] of [["About", list], ["README", inReadme]]) {
    none(`${where}: in alphabetical order, each once`, refs.filter((r, i) => i && plain(refs[i - 1]).localeCompare(plain(r), "en") >= 0));
    chk(`${where}: a list of references`, refs.length > 100, refs.length);
  }
  // Those of the reports are the same, with a link behind them
  const inReports = Object.entries(CITATIONS).map(([key, html]) => [key, clean(html.replace(/ <a href="([^"]*)">\1<\/a>/, "").replace(/&amp;/g, "&").replace(/<\/?sub>/g, "")), html]);
  none("a reference of the reports that the guide does not have", inReports.filter(([, ref]) => !guide.includes(ref)).map(([key]) => key));
  none("a link of the reports that is not a DOI", inReports.filter(([, , html]) => /<a /.test(html) && !/href="https:\/\/doi\.org\/10\.\d{4,}\/[^"\s]+"/.test(html)).map(([key]) => key));
  // Works named in the text
  for (const [where, text] of Object.entries(texts)) {
    const missing = [], refs = list.map(plain);
    for (const [, name, years] of text.matchAll(/([A-ZÀ-Ž][\p{L}'-]+)(?:(?:,? (?:&|and) |, )[A-ZÀ-Ž][\p{L}'-]+)*(?: et al\.)?,? \(?((?:(?:19|20)\d\d(?:, )?)+)\b/gu))
      for (const year of years.match(/\d{4}/g)) if (!refs.some(r => r.startsWith(name.split("-")[0]) || r.includes(` ${name},`) || r.includes(`${name}, `) ? r.includes(`(${year})`) && r.includes(name.split("-")[0]) : false)) missing.push(`${name} ${year}`);
    none(`${where}: every work named is in the list`, missing.filter(m => !/^Michael 2026/.test(m)));
    chk(`${where}: works are named`, /Henmi & Copas, 2010/.test(text));
  }

  // The lists of features: against the menus and against each other
  const rows = where => where === "About" ? [...about.querySelectorAll("tr")].map(r => [...r.cells].map(c => clean(c.textContent))) : [...readmeText.matchAll(/^\|(?!-)(.*)\|$/gm)].map(m => m[1].split("|").map(unmark));
  const menu = id => [...page.getElementById(id).options].map(o => [o.value, clean(o.textContent)]);
  const types = Object.keys(effectProfiles), POOLED = ["MH", "Peto", "GLMM"], estimators = menu("tauMethod").filter(([v]) => !POOLED.includes(v));
  for (const [where, text] of Object.entries(texts)) {
    const table = rows(where), start = table.findIndex(r => r[0] === "Category"), end = table.findIndex(r => r[0] === "Generic") + 1, categories = table.slice(start + 1, end);
    const named = categories.flatMap(r => [...r[1].matchAll(/\(([\w]+)\)/g)].map(m => m[1]));
    chk(`${where}: the effect types are those of the app`, [...named].sort().join() === [...types].sort().join(), [...named.filter(t => !types.includes(t)), ...types.filter(t => !named.includes(t))].join());
    if (where === "README") chk("README: number of effect types and categories", text.includes(`${types.length} effect measures across ${categories.length} categories`), `${types.length}, ${categories.length}`);

    const tau = text.match(/τ² estimators: (.*?) — (\d+) options/) ?? [], given = (tau[1] ?? "").replace(/–/g, "-");
    chk(`${where}: number of τ² estimators`, +tau[2] === estimators.length && given.split(", ").length === estimators.length, `${tau[2]}, in the menu ${estimators.length}`);
    none(`${where}: τ² estimators of the menu that are not named`, estimators.filter(([v, label]) => !given.includes(`(${v})`) && !given.startsWith(`${v} (`) && !given.toLowerCase().includes(label.replace(/^\S+ [–-] /, "").replace(/–/g, "-").replace(/ \(.*/, "").toLowerCase()) && !given.includes(`${v} (=`)).map(String));
    chk(`${where}: which estimator is the default`, value("tauMethod") === "REML" && given.startsWith("REML (default)"));
    chk(`${where}: the pooling methods`, POOLED.every(v => options("tauMethod").includes(v)) && /Mantel.Haenszel \(OR, RR, RD\) and Peto one-step \(OR only\)/.test(text) && /\(GLMM\)/.test(text));
    const CI = { normal: "Normal/Wald", KH: "Knapp-Hartung", t: "t-distribution", PL: "Profile Likelihood" }, ci = (text.match(/CI methods: (.*?); CI width/)?.[1] ?? "").replace(/–/g, "-");
    chk(`${where}: the CI methods`, options("ciMethod").every(v => ci.includes(CI[v])) && ci.split(", ").length - 1 === options("ciMethod").length, ci);
    chk(`${where}: the CI widths`, options("ciLevel").every(v => text.match(/CI width ([^–—]*?%[^–—]*?%[^–—]*?%)/)?.[1].includes(`${v}%`)), options("ciLevel").join());
    const PLOTS = { drawForest: "Forest plot", drawFunnel: "Funnel plot", drawInfluencePlot: "Influence plot", drawBlupPlot: "BLUPs", drawBaujatPlot: "Baujat plot", drawQQPlot: "Normal Q-Q plot", drawRadialPlot: "Radial (Galbraith) plot", drawLabbe: "L'Abbé plot",
      drawCumulativeForest: "Cumulative forest plot", drawCumulativeFunnel: "Cumulative funnel plot", drawOrchardPlot: "Orchard plot", drawCaterpillarPlot: "Caterpillar plot", drawPCurve: "P-curve", drawPUniform: "P-uniform", drawRoBTrafficLight: "RoB traffic light",
      drawRoBSummary: "RoB summary", drawGoshPlot: "GOSH plot", drawProfileLikTau2: "Profile likelihood (τ²)", drawBayesMuPosterior: "Bayesian posterior (μ)", drawBayesTauPosterior: "Bayesian posterior (τ)", drawBubble: "Bubble plots", drawPartialResidualBubble: "Bubble plots",
      drawNetworkGraph: "Network graph", drawNetworkForest: "Network forest plot", drawNetworkRanks: "Rankogram", drawNetworkFunnel: "Comparison-adjusted funnel plot" };
    const drawn = [...read("../../plots/plots.js").matchAll(/^export function (draw\w+)/gm)].map(m => m[1]);
    const plots = table.slice(table.findIndex(r => r[0] === "Plot") + 1).map(r => r[0]);
    none(`${where}: plots of the app that are not in the table`, drawn.filter(f => !plots.includes(PLOTS[f])));
    none(`${where}: plots in the table that the app does not have`, plots.filter(p => !Object.entries(PLOTS).some(([f, name]) => name === p && drawn.includes(f))));
    const themes = menu("plotTheme").map(([, label]) => label);
    chk(`${where}: the plot styles`, themes.every(t => text.includes(t)), themes.join());
    // Buttons and columns named in the text
    for (const button of ["Download vcov as CSV", "Run permutation test"]) chk(`${where}: the button “${button}”`, text.includes(button) && (page.body.innerHTML + read("../../ui/ui-render.js")).includes(`>${button}</button>`));
  }
  // The names in bold at the start of each item
  const HEADS = ["Publication bias", "P-value analyses", "Sensitivity and influence", "Data input"];
  const start = s => clean(s).replace(/–/g, "-").toLowerCase().split(/ — | \(|:/)[0];
  for (const head of HEADS) {
    const h2 = [...about.querySelectorAll("h2")].find(h => h.textContent === head);
    const a = [...(h2?.nextElementSibling?.children ?? [])].map(li => start(li.textContent)), r = (readme.split(new RegExp(`^#+ ${head}\n`, "m"))[1] ?? "").split(/^#/m)[0].match(/^- .*$/gm)?.map(s => start(unmark(s.slice(2)))) ?? [];
    const same = x => x.replace(/ table$/, "");
    none(`${head}: the same items in About and README`, [...a.filter(x => !r.some(y => same(y) === same(x))), ...r.filter(y => !a.some(x => same(y) === same(x)))]);
    chk(`${head}: there are items`, a.length > 1, a.length);
  }

  // Numbers: those of the help texts and the guide, which are compared with the code below
  const number = pattern => Object.entries(texts).map(([where, text]) => [where, text.match(pattern)?.slice(1).join(" ")]);
  const numbers = (what, right, pattern) => { for (const [where, n] of number(pattern)) chk(`${where}: ${what} is ${right}`, n === String(right), n); };
  numbers("GOSH, all subsets and a random sample", `${GOSH_MAX_ENUM_K} ${GOSH_MAX_ENUM_K + 1} ${GOSH_MAX_K} ${String(GOSH_DEFAULT_MAX_SUBSETS / 1000)}`, /all subsets for k ≤ (\d+), a random sample for k = (\d+) to (\d+) \(default (\d+).000 subsets\)/);
  numbers("GOSH in the table of plots", `${GOSH_MAX_ENUM_K} ${GOSH_MAX_ENUM_K + 1} ${GOSH_MAX_K}`, /All subsets for k ≤ (\d+), a random sample for k = (\d+) to (\d+)/);
  numbers("ρ of RVE", Number(value("rveRho")).toFixed(2), /correlation within a cluster \(default ([\d.]+)\)/);
  numbers("ρ of the multivariate model", value("mvRho"), /√vk, default ([\d.]+);/);
  numbers("numbers of permutations", options("permIter").join(" "), /Choose (\d+), (\d+) or (\d+) permutations/);
  numbers("fewest studies for a prediction interval", says("guide-prediction-interval", /(?:k ≥ |at least )(\d+)/), /prediction interval from (\d+) studies on/);
  numbers("studies for the selection model", `2 ${2 + A.SEL_CUTS_ONE_SIDED.length} 3`, /needs (\d+) studies more than intervals: (\d+) with the default ones.*?your own \(k ≥ (\d+)\)/);
  numbers("studies for the continuous models", says("guide-sel-halfnorm", /k ≥ (\d+)/), /[Cc]ontinuous selection models.*?k ≥ (\d+)/);
  numbers("priors of the sensitivity table", "0.5 1 2 0.25 0.5 1", /σμ ([\d.]+), ([\d.]+) or ([\d.]+); στ ([\d.]+), ([\d.]+) or ([\d.]+)\)/);
  numbers("limits of the PET and TES tests", ".10 .10", /one-sided p < (\.\d+).*?exact one-sided p; p < (\.\d+)/);
  for (const [where, text] of Object.entries(texts)) chk(`${where}: the presets of the priors`, menu("bayesPreset").slice(0, 3).every(([, name]) => text.match(/Presets: ([^;]*);/)?.[1].includes(name)));
  const empty = page.getElementById("goshEmptyState").textContent;
  chk("GOSH before it is made: what it will do", empty.includes(`up to ${GOSH_MAX_ENUM_K} studies`) && empty.includes(`with ${GOSH_MAX_ENUM_K + 1} to ${GOSH_MAX_K}`), empty);

  // README: what is in the repository
  const reference = JSON.parse(file("benchmark_reference.json")), blocks = Object.keys(reference).filter(k => k !== "__meta").length;
  chk("README: number of R blocks", +readme.match(/runs (\d+) named R/)?.[1] === blocks, blocks);
  const snapshots = files("comparisons/results").filter(f => f.endsWith(".txt")).length;
  chk("README: number of snapshots", +readme.match(/and (\d+) annotated result snapshots/)?.[1] === snapshots, snapshots);
  none("README: files that do not exist", [...readme.matchAll(/`((?:scripts|docs|js|comparisons)\/[\w./-]+)`|\]\(((?:docs|comparisons)[^)]*)\)/g)].map(m => m[1] ?? m[2]).filter(p => { try { files(p.replace(/[^/]*$/, "")); return !p.endsWith("/") && !files(p.replace(/[^/]*$/, "")).includes(p.replace(/.*\//, "")); } catch { return true; } }));
  const version = JSON.parse(file("package.json")).version;
  chk("the version in About, README and CITATION.cff", [aboutText, readmeText, readme, file("CITATION.cff")].filter(t => /[Vv]ersion:? \d/.test(t)).every(t => [...t.matchAll(/(?:\(Version |Version |^version: )(\d+\.\d+\.\d+)/gm)].every(m => m[1] === version)), version);

  // Statements that were wrong
  const underscores = s => (s.replace(/https?:\S+/g, "").match(/[\p{L}\p{N}\u0302\u0304)]+_[\p{L}\p{N}{(]+/gu) ?? []).filter(w => !types.includes(w));
  none("README: no underscore as subscript", underscores(readmeText.replace(/```[\s\S]*?```|`[^`]*`|\([^()\s]*\)/g, "")));
  none("About: no underscore as subscript", underscores(aboutText));
  for (const [where, text] of Object.entries(texts))
    for (const wrong of [/fixed-effects (?!struct|param)/i, /bias-robust/i, /robust to publication bias/i, /Profile-likelihood CIs/i, /t\(k ?− ?2\)|t_\{?k/, /preferred over Wald/i, /triggered by/i, /continuous moderator/i, /when ≥ 2 moderators/i, /REML via BFGS/, /Exact for k/i])
      chk(`${where}: not “${wrong.source}”`, !wrong.test(text), text.match(wrong)?.[0]);
  none("the Cochrane Handbook has no such section", readdirSync(new URL("../../plots/", import.meta.url)).filter(f => /Handbook §/.test(read(`../../plots/${f}`))));
}

// ── Formulas as printed ──────────────────────────────────────────────────────
console.log("--- Formulas ---");
// Calculates a formula from the guide: products without a sign, √, powers and fractions as they are printed
function calculate(html, scope) {
  const SUPER = { "²": 2, "³": 3, "⁴": 4 };
  const s = decode(html.replace(/<sub>(.*?)<\/sub>/g, "$1").replace(/<sup>(.*?)<\/sup>/g, "^($1)").replace(/<[^>]*>/g, ""))
    .replace(/[₀-₉]/g, c => c.charCodeAt(0) - 0x2080).replace(/½/g, "(1/2)").replace(/¼/g, "(1/4)").replace(/¾/g, "(3/4)").replace(/×/g, "·").replace(/−/g, "-").replace(/[[{]/g, "(").replace(/[\]}]/g, ")");
  scope = Object.fromEntries(Object.entries(scope).map(([name, x]) => [name.replace(/[₀-₉]/g, c => c.charCodeAt(0) - 0x2080).replace(/−/g, "-"), x]));
  const FUNCTIONS = ["sin²", "arcsin", "atanh", "tanh", "sin", "exp", "log", "ln", "Γ", "√", "Φ⁻¹", "Φ"], names = [...FUNCTIONS, ...Object.keys(scope)].sort((a, b) => b.length - a.length);
  const tokens = [];
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i), number = rest.match(/^\d+(\.\d+)?/)?.[0], name = names.find(n => rest.startsWith(n));
    if (/\s/.test(s[i])) { i++; continue; }
    const token = name ?? number ?? s[i];
    if (!name && !number && !"()+-*/·^²³⁴".includes(token)) throw new Error(`cannot read “${rest}” in ${s}`);
    tokens.push(token); i += token.length;
  }
  const VALUE = { "√": Math.sqrt, arcsin: Math.asin, atanh: Math.atanh, tanh: Math.tanh, sin: Math.sin, "sin²": x => Math.sin(x) ** 2, exp: Math.exp, log: Math.log, ln: Math.log,
    Γ: x => Math.exp(logGamma(x)), Φ: normalCDF, "Φ⁻¹": normalQuantile };
  let at = 0;
  const peek = () => tokens[at];
  const primary = () => { at++; const x = expr(); if (tokens[at++] !== ")") throw new Error(`a bracket is not closed: ${s}`); return x; };
  const factor = () => {
    let x, t = tokens[at++];
    if (t === "(") { at--; x = primary(); }
    else if (t === "-") return -factor();
    else if (FUNCTIONS.includes(t)) {
      // A power after a bracket is of the function: tanh(x)²
      const inBrackets = peek() === "(", arg = inBrackets ? primary() : factor();
      x = VALUE[t](arg);
      if (!inBrackets) return x;
    } else if (t in scope) x = scope[t];
    else if (/^\d/.test(t ?? "")) x = Number(t);
    else throw new Error(`no value at “${t}” in ${s}`);
    for (;;) {
      if (peek() in SUPER) x **= SUPER[tokens[at++]];
      else if (peek() === "^") { at++; x **= factor(); }
      else return x;
    }
  };
  // A product without a sign comes before a division: 1/2n is 1/(2n)
  const product = () => { let x = factor(); while (peek() !== undefined && !")+-*/·".includes(peek())) x *= factor(); return x; };
  const term = () => { let x = product(); while ("*/·".includes(peek() ?? "?")) x = tokens[at++] === "/" ? x / product() : x * product(); return x; };
  const expr = () => { let x = term(); while (peek() === "+" || peek() === "-") x = tokens[at++] === "+" ? x + term() : x - term(); return x; };
  const x = expr();
  if (at !== tokens.length) throw new Error(`not read to the end: ${s}`);
  return x;
}
{
  chk("the reader of formulas works", Math.abs(calculate("1/(2n) + ½[a² − √(b·4)] / 2a", { n: 5, a: 3, b: 1 }) - (0.1 + 0.5 * 7 / 6)) < 1e-12);
  // Names in the formulas for the columns of the table
  const NAMES = {
    guide: s => ({ m1: s.m1, m2: s.m2, s1: s.sd1, s2: s.sd2, n1: s.n1, n2: s.n2, J: hedgesJ(s.n1 + s.n2 - 2) }),
    paired: s => ({ mpre: s.m_pre, mpost: s.m_post, spre: s.sd_pre, spost: s.sd_post, r: s.r, n: s.n, J: hedgesJ(s.n - 1) }),
    cells: s => ({ a: s.a, b: s.b, c: s.c, d: s.d, p1: s.a / (s.a + s.b), p2: s.c / (s.c + s.d), n1: s.a + s.b, n2: s.c + s.d }),
    same: s => ({ ...s }),
  };
  const ALPHA = s => ({ α: s.alpha, k: s.k, n: s.n });
  // type, topic, names, and which of the formulas in the topic for this type (the n-th "vi =")
  const TYPES = [
    ["MD", "guide-md", "guide"], ["SMD", "guide-smd", "guide"], ["SMDH", "guide-smdh", "guide"], ["SMD1", "guide-smd1", "same"], ["MD_paired", "guide-md-paired", "paired"],
    ["SMD_paired", "guide-smd-paired", "paired"], ["SMCC", "guide-smcc", "paired"], ["ROM", "guide-rom", "guide"], ["CVR", "guide-cvr", "guide"], ["VR", "guide-vr", "guide"],
    ["OR", "guide-or", "cells"], ["RR", "guide-rr", "cells"], ["RD", "guide-rd", "cells"], ["AS", "guide-as", "cells"], ["YUQ", "guide-yuq", "cells", 0], ["YUY", "guide-yuq", "cells", 1],
    ["HR", "guide-hr", s => ({ HR: s.hr, lower: s.ci_lo, upper: s.ci_hi })], ["IRR", "guide-irr", "same"], ["IRD", "guide-ird", "same", 0], ["IRSD", "guide-ird", "same", 1],
    ["IR", "guide-ir", "same"], ["MN", "guide-mn", s => ({ "m̄": s.m, s: s.sd, n: s.n })], ["MNLN", "guide-mnln", s => ({ "m̄": s.m, s: s.sd, n: s.n })],
    ["ZCOR", "guide-zcor", "same"], ["RPB", "guide-rpb", "same", 0, "vi"], ["R2", "guide-r2", s => ({ "R²": s.r2, n: s.n }), 0, "vi"], ["ZR2", "guide-r2", s => ({ "R²": s.r2, n: s.n }), 1],
  ];
  const STEPS = ["df", "J", "sp", "sd", "schange", "d", "g", "OR", "RR", "IRR", "CV1", "CV2", "Q", "Y"];
  for (const [type, id, names, nth = 0, only] of TYPES) {
    const profile = effectProfiles[type];
    // From the body: "name = formula", up to the end of the line, a comma with a wide space, or the end of the code
    const lines = decode((topic(id)?.body ?? "").replace(/&ensp;|&nbsp;/g, "\n").replace(/<sub>(.*?)<\/sub>/g, "$1").replace(/<br>|<\/?(p|code|pre|td|li|strong|em|h4|a|ul)\b[^>]*>/g, "\n"))
      .split("\n").map(l => l.trim().replace(/,$/, "")).flatMap(l => l.split(/,\s*(?=\w+ = )/));
    const found = name => lines.filter(l => l.startsWith(`${name} = `)).map(l => l.slice(name.length + 3));
    for (const [i, row] of (profile?.exampleData ?? []).slice(0, 3).entries()) {
      const study = Object.fromEntries(profile.inputs.map((c, j) => [c, row[j + 1] === "" ? NaN : +row[j + 1]]));
      const got = A.compute(study, type);
      try {
        const scope = (typeof names === "function" ? names : NAMES[names])(study);
        if (type === "CVR") Object.assign(scope, { CV1: study.sd1 / study.m1, CV2: study.sd2 / study.m2 });
        for (const step of STEPS) {
          const f = found(step)[0];
          if (f && (step === "J" || !(step in scope)) && !/=/.test(f)) try { scope[step] = calculate(f, scope); } catch { /* a step of another type */ }
          else if (f && step === "OR") scope.OR = calculate(f.split(" = ")[0], scope);
        }
        const yi = only === "vi" ? got.yi : found("yi").length ? calculate(found("yi")[nth] ?? found("yi")[0], scope) : scope.g ?? (type === "RD" ? calculate(found("RD")[0], scope) : NaN);
        scope.yi = yi;
        if (type === "YUQ") scope.Q = yi;
        if (type === "YUY") scope.Y = yi;
        const vi = calculate(found("vi")[nth], scope);
        if (only !== "vi") chk(`${type}, example ${i + 1}: yi as in the guide`, Math.abs(yi - got.yi) < 1e-9 * Math.max(1, Math.abs(got.yi)), `${yi}, app ${got.yi}`);
        chk(`${type}, example ${i + 1}: vi as in the guide`, Math.abs(vi / got.vi - 1) < 1e-9, `${vi}, app ${got.vi}`);
      } catch (e) { chk(`${type}: formulas in the guide`, false, e.message); }
    }
  }
  // Phi, and the three types of Cronbach's alpha, which stand in a table
  const phi = { a: 30, b: 10, c: 10, d: 50 }, N = 100, F = Object.fromEntries([...(topic("guide-rpb")?.body ?? "").matchAll(/<code>(φ|vi) = (.*?)<\/code>/g)].map(m => [m[1], m[2]]));
  try {
    const φ = calculate(F["φ"], phi), app = A.compute(phi, "PHI");
    const vi = calculate(F.vi, { φ, N, p1: 0.4, p2: 0.6, q1: 0.4, q2: 0.6 });
    chk("PHI: yi and vi as in the guide", Math.abs(φ - app.yi) < 1e-12 && Math.abs(vi / app.vi - 1) < 1e-9, `${φ} ${vi}, app ${app.yi} ${app.vi}`);
  } catch (e) { chk("PHI: formulas in the guide", false, e.message); }
  const cells = [...(topic("guide-cronbach-alpha")?.body ?? "").matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => c[1]));
  for (const type of ["ARAW", "ABT", "AHW"]) {
    const s = { alpha: 0.7, k: 8, n: 60 }, app = A.compute(s, type), row = cells.find(c => c[0] && plain(c[0]).trim() === type);
    try {
      const yi = calculate(row[1].replace("(raw)", ""), ALPHA(s)), vi = calculate(row[2], ALPHA(s));
      chk(`${type}: yi and vi as in the guide`, Math.abs(yi - app.yi) < 1e-9 && Math.abs(vi / app.vi - 1) < 1e-9, `${yi} ${vi}, app ${app.yi} ${app.vi}`);
    } catch (e) { chk(`${type}: formulas in the guide`, false, e.message); }
  }
}

// ── The same for the help texts ──────────────────────────────────────────────
// A text with its superscripts as powers. printed() calculates what stands after "start", as far as it can be read as a formula
const source = id => HELP[id] ? text(id) : decode((topic(id)?.body ?? "").replace(/<sup>(.*?)<\/sup>/g, "^($1)").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ");
const LENGTHS = new Map();
function printed(id, start, scope, end) {
  const s = source(id), at = s.indexOf(start);
  if (at < 0) throw new Error(`“${start}” is not in the text`);
  let formula = s.slice(at + start.length, at + start.length + 200);
  if (end) formula = formula.split(end)[0];
  // How far it can be read depends on the names, not on their values
  const key = [id, start, end, ...Object.keys(scope)].join("|");
  if (LENGTHS.has(key)) return calculate(formula.slice(0, LENGTHS.get(key)), scope);
  // Not up to the middle of a word: the a of "and" is no factor
  for (let n = formula.length; n; n--) if (!/^[\p{L}\p{N}]{2}$/u.test(formula.slice(n - 1, n + 1))) try { const x = calculate(formula.slice(0, n), scope); LENGTHS.set(key, n); return x; } catch { /* shorter */ }
  throw new Error(`no formula after “${start}”`);
}
// The printed formula gives the value of the app
const same = (label, id, start, scope, expected, end) => {
  try {
    const x = printed(id, start, scope, end);
    chk(`${id}: ${label}`, Math.abs(x - expected) <= 1e-9 * Math.max(Math.abs(expected), 1e-3), `${x}, app ${expected}`);
  } catch (e) { chk(`${id}: ${label}`, false, e.message); }
};
console.log("--- Formulas in the help texts ---");
{
  const Z = p => normalQuantile(p), pdf = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  const two = s => ({ "m₁": s.m1, "m₂": s.m2, "sd₁": s.sd1, "sd₂": s.sd2, "n₁": s.n1, "n₂": s.n2, "CV₁": s.sd1 / s.m1, "CV₂": s.sd2 / s.m2 });
  const table = s => ({ a: s.a, b: s.b, c: s.c, d: s.d, N: s.a + s.b + s.c + s.d, "p₁": s.a / (s.a + s.b), "p₂": s.c / (s.c + s.d), "n₁": s.a + s.b, "n₂": s.c + s.d, OR: s.a * s.d / s.b / s.c });
  const counts = s => ({ "x₁": s.x1, "x₂": s.x2, "t₁": s.t1, "t₂": s.t2 });
  const alpha = s => ({ α: s.alpha, k: s.k, n: s.n, RE: A.compute(s, s.type).yi });
  const back = type => (s, app) => effectProfiles[type].transform(app.yi);
  // One study besides the examples, without equal values, in which no part of a formula drops out
  const OWN = { m1: 12, sd1: 3, n1: 25, m2: 9, sd2: 5, n2: 14, m_pre: 7, sd_pre: 2, m_post: 9, sd_post: 3, n: 21, r: 0.3, a: 9, b: 21, c: 14, d: 12, p: 0.35, r2: 0.4,
    x1: 7, t1: 90, x2: 12, t2: 130, x: 7, t: 90, m: 12, sd: 5, ref: 9, alpha: 0.75, k: 7, yi: 0.3, vi: 0.04 };
  // Type: names, then for each formula what stands before it and what it is in the app
  const yi = (s, app) => app.yi, vi = (s, app) => app.vi;
  const FORMULAS = {
    ROM: [two, ["yi = ", yi], ["vi = ", vi]], CVR: [two, ["vi = ", vi]], VR: [two, ["vi = ", vi]],
    SMDH: [s => { const S = Math.sqrt((s.sd1 ** 2 + s.sd2 ** 2) / 2); return { ...two(s), s: S, g: hedgesJ(s.n1 + s.n2 - 2) * (s.m1 - s.m2) / S }; },
      ["standardizer is s = ", s => Math.sqrt((s.sd1 ** 2 + s.sd2 ** 2) / 2)], ["vi = ", vi]],
    SMD1: [(s, app) => ({ ...s, J: hedgesJ(s.n - 1), d: (s.m - s.ref) / s.sd, yi: app.yi }), ["d = ", s => (s.m - s.ref) / s.sd], ["yi = ", yi], ["vi = ", vi]],
    SMD_paired: [(s, app) => ({ ...s, df: s.n - 1, g: app.yi, d: (s.m_post - s.m_pre) / s.sd_pre, J: hedgesJ(s.n - 1) }), ["df = ", s => s.n - 1], ["J = ", s => hedgesJ(s.n - 1)], ["g = ", yi], ["vi = ", vi]],
    SMCC: [(s, app) => ({ ...s, df: s.n - 1, g: app.yi, J: hedgesJ(s.n - 1), d: app.yi / hedgesJ(s.n - 1) }), ["change scores, which is ", (s, app) => (s.m_post - s.m_pre) * hedgesJ(s.n - 1) / app.yi],
      ["df = ", s => s.n - 1], ["J = ", s => hedgesJ(s.n - 1)], ["g = ", yi], ["vi = ", vi]],
    AS: [table, ["yi = ", yi], ["vi = ", vi]],
    YUQ: [(s, app) => ({ ...table(s), Q: app.yi }), ["yi = ", yi], ["by Q = ", yi], ["vi = ", vi]],
    YUY: [(s, app) => ({ ...table(s), Y: app.yi }), ["yi = ", yi], ["by Q = ", s => A.compute(s, "YUQ").yi], ["vi = ", vi]],
    IRD: [counts, ["yi = ", yi], ["vi = ", vi]], IRSD: [counts, ["yi = ", yi], ["vi = ", vi]],
    MN: [s => ({ "m̄": s.m, sd: s.sd, n: s.n }), ["yi = ", yi], ["vi = ", vi]], MNLN: [s => ({ "m̄": s.m, sd: s.sd, n: s.n }), ["yi = ", yi], ["vi = ", vi]],
    UCOR: [(s, app) => ({ yi: app.yi, n: s.n }), ["vi = ", vi]],
    ZCOR: [s => ({ r: s.r, n: s.n }), ["z = ", yi], ["approximately ", vi]],
    PCOR: [s => ({ r: s.r, n: s.n, p: s.p }), ["Variance: vi = ", vi], ["to COR: vi = ", s => A.compute(s, "COR").vi]],
    ZPCOR: [s => ({ r: s.r, n: s.n, p: s.p }), ["z = ", yi], ["atanh(r) = ", yi], ["Variance: vi = ", vi], ["to ZCOR: vi = ", s => A.compute(s, "ZCOR").vi]],
    RPB: [s => ({ r: s.r, n: s.n, t: s.r * Math.sqrt((s.n - 2) / (1 - s.r ** 2)) }), ["to r = ", yi], ["vi = ", vi]],
    RBIS: [s => ({ p: s.p, "φ(z)": pdf(Z(1 - s.p)), "point-biserial r": s.r }), ["biserial r = ", yi]],
    R2: [s => ({ "R²": s.r2, n: s.n }), ["vi = ", vi]], ZR2: [(s, app) => ({ "R²": s.r2, n: s.n, yi: app.yi }), ["yi = ", yi], ["vi = ", vi], ["R² = ", back("ZR2")]],
    PHI: [table, ["φ = ", yi]],
    PLO: [s => ({ p: s.x / s.n }), ["scale: ", yi]], PAS: [s => ({ p: s.x / s.n, x: A.compute(s, "PAS").yi }), ["transformation: ", yi], ["back with ", back("PAS")]],
    PFT: [s => ({ x: A.compute(s, "PFT").yi }), ["back with ", back("PFT")]],
    ARAW: [alpha, ["Variance: ", vi]], ABT: [alpha, ["yi = ", yi], ["Variance: ", vi], ["α scale (", back("ABT")]], AHW: [alpha, ["yi = ", yi], ["Variance: ", vi], ["α scale (", back("AHW")]],
  };
  for (const [type, [names, ...formulas]] of Object.entries(FORMULAS)) {
    const { inputs, exampleData } = effectProfiles[type];
    const examples = exampleData.slice(0, 3).map(row => Object.fromEntries(inputs.map((c, j) => [c, +row[j + 1]])));
    for (const s of [...examples, Object.fromEntries(inputs.map(c => [c, OWN[c]]))]) {
      s.type = type;
      const app = A.compute(s, type);
      for (const [start, expected] of formulas) same(`formula after “${start}”`, `effect.${type}`, start, names(s, app), expected(s, app));
    }
  }
  // A variance formula in a help text that is not in the list above
  none("every formula for vi in a help text is calculated", Object.keys(effectProfiles).filter(t => /vi = |Variance: \d/.test(text(`effect.${t}`)) && !FORMULAS[t]?.some(f => /vi = |Variance/.test(f[0]))));
  // The bias correction of VR stands after yi
  const vr = { sd1: 3, n1: 12, sd2: 5, n2: 9 };
  same("yi without the correction, plus the correction", "effect.VR", "bias correction, ", two(vr), A.compute(vr, "VR").yi - printed("effect.VR", "yi = ", two(vr)));
  // Tetrachoric correlation: the thresholds, and the value at 50/50
  const cut = { a: 45, b: 5, c: 10, d: 40 }, h = ["effect.RTET", "guide-rpb"].map(id => [printed(id, "h = ", table(cut)), printed(id, "k = ", table(cut))]);
  chk("RTET: the thresholds", h.every(([x, y]) => Math.abs(bivariateNormalCDF(x, y, A.compute(cut, "RTET").yi) - 0.45) < 1e-7), JSON.stringify(h));
  for (const [id, start] of [["effect.RTET", "marginals it is "], ["guide-rpb", "marginals ρtet = "]])
    chk(`${id}: ρ at 50/50`, Math.abs(printed(id, start, { φ: 0.6, π: Math.PI }) - A.compute({ a: 40, b: 10, c: 10, d: 40 }, "RTET").yi) < 1e-6);
  // Correlation types in the guide that TYPES does not have
  const c = { r: 0.3, n: 21, p: 0.35 }, u = A.compute(c, "UCOR"), t = c.r * Math.sqrt((c.n - 2) / (1 - c.r ** 2));
  same("vi of UCOR", "guide-ucor", "vi = ", { yi: u.yi, n: c.n }, u.vi);
  same("r from t", "guide-rpb", "rpb = ", { t, n: c.n }, c.r);
  same("r of RBIS", "guide-rpb", "rbis = ", { "p₁": c.p, "p₂": 1 - c.p, "φ(z)": pdf(Z(1 - c.p)), rpb: c.r }, A.compute(c, "RBIS").yi);
  for (const type of ["PAS", "PFT"]) same(`back-transformation of ${type}`, "guide-proportions", "transformed back with ", { x: A.compute({ x: 7, n: 30 }, type).yi }, effectProfiles[type].transform(A.compute({ x: 7, n: 30 }, type).yi));
}

// ── Zero cells ───────────────────────────────────────────────────────────────
console.log("--- Zero cells ---");
{
  // What a text says is added, applied by hand to a study with a zero, must give the values of the app
  const FOUR = ["a", "b", "c", "d"], RATES = ["x1", "x2"], add = (s, keys, x) => ({ ...s, ...Object.fromEntries(keys.map(key => [key, s[key] + x])) });
  const cells = [{ a: 0, b: 20, c: 5, d: 17 }, { a: 6, b: 0, c: 9, d: 13 }, { a: 7, b: 12, c: 0, d: 22 }, { a: 8, b: 14, c: 11, d: 0 }];
  const rates = [{ x1: 0, t1: 90, x2: 6, t2: 130 }, { x1: 4, t1: 90, x2: 0, t2: 130 }], prop = [{ x: 0, n: 20 }, { x: 20, n: 20 }];
  const toCells = [cells, (s, m) => add(s, FOUR, +m[1])], toRates = [rates, (s, m) => add(s, RATES, +m[1])], toProp = [prop, (s, m) => ({ x: s.x + +m[1], n: s.n + +m[2] })];
  // compute() refuses a proportion with a part of an event, so here the formulas are written out
  const PROPORTION = { PR: ({ x, n }) => ({ yi: x / n, vi: x / n * (1 - x / n) / n }), PLN: ({ x, n }) => ({ yi: Math.log(x / n), vi: 1 / x - 1 / n }), PLO: ({ x, n }) => ({ yi: Math.log(x / (n - x)), vi: 1 / x + 1 / (n - x) }) };
  const ALL = /([\d.]+) is added to all (?:four )?cells if any/, EITHER = /If either count is zero, ([\d.]+) is added to both/, BOTH = /([\d.]+) is (?:then )?added to x and ([\d.]+) to n/;
  const PLUS = /zero cell triggers a \+([\d.]+) continuity correction to all cells/, NONE = /No continuity correction is applied/;
  const ADDED = [
    ["OR", toCells, ["guide-or", ALL], ["guide-mantel-haenszel", /Inverse-variance pooling adds ([\d.]+) to every cell/]], ["RR", toCells, ["guide-rr", ALL]],
    ["RD", toCells, ["guide-rd", ALL], ["effect.RD", ALL]], ["YUQ", toCells, ["guide-yuq", ALL], ["effect.YUQ", ALL]], ["YUY", toCells, ["guide-yuq", ALL], ["effect.YUY", ALL]],
    ["RTET", toCells, ["guide-rpb", PLUS], ["effect.RTET", PLUS]], ["IRR", toRates, ["guide-irr", EITHER], ["effect.IRR", EITHER]], ["IRD", toRates, ["guide-ird", EITHER], ["effect.IRD", EITHER]],
    ["IR", [[{ x: 0, t: 40 }], (s, m) => ({ ...s, x: +m[1] })], ["guide-ir", /A count of 0 is replaced by ([\d.]+\d)/], ["effect.IR", /a count of 0 is replaced by ([\d.]+\d)/]],
    ...["PR", "PLN", "PLO"].map(type => [type, toProp, ["guide-proportions", BOTH], [`effect.${type}`, BOTH]]),
  ];
  for (const [type, [studies, correct], ...places] of ADDED) for (const [id, pattern] of places) for (const s of studies) {
    const m = text(id).match(pattern), app = A.compute(s, type), by = m ? (PROPORTION[type] ?? (x => A.compute(x, type)))(correct(s, m)) : {};
    chk(`${id}: what is added for ${type} at ${JSON.stringify(s)}`, m && isFinite(app.vi) && Math.abs(app.yi - by.yi) < 1e-9 && Math.abs(app.vi / by.vi - 1) < 1e-9, m ? `${m[0]}: ${by.yi} ${by.vi}, app ${app.yi} ${app.vi}` : `nothing like ${pattern}`);
  }
  // No correction: the formula holds for the zero cell itself
  const asin = (x, n) => Math.asin(Math.sqrt(x / n));
  const UNCHANGED = [
    ["AS", cells, s => asin(s.a, s.a + s.b) - asin(s.c, s.c + s.d), null], ["IRSD", rates, s => Math.sqrt(s.x1 / s.t1) - Math.sqrt(s.x2 / s.t2), ["effect.IRSD", /Variance is independent of event counts, so zero-event arms remain informative/]],
    ["PHI", cells, s => (s.a * s.d - s.b * s.c) / Math.sqrt((s.a + s.b) * (s.c + s.d) * (s.a + s.c) * (s.b + s.d)), ["effect.PHI", NONE], ["guide-rpb", NONE]],
    ["PAS", prop, s => asin(s.x, s.n), ["effect.PAS", /0 or n events need no correction/], ["guide-proportions", /PAS and PFT need no correction/]],
    ["PFT", prop, s => (asin(s.x, s.n + 1) + asin(s.x + 1, s.n + 1)) / 2, ["guide-proportions", /PAS and PFT need no correction/]],
  ];
  for (const [type, studies, f, ...places] of UNCHANGED) {
    for (const s of studies) chk(`${type}: no correction at ${JSON.stringify(s)}`, Math.abs(A.compute(s, type).yi - f(s)) < 1e-9, `${A.compute(s, type).yi}, without ${f(s)}`);
    for (const [id, pattern] of places.filter(Boolean)) chk(`${id}: says that ${type} needs no correction`, pattern.test(text(id)));
  }
  const handled = [...ADDED, ...UNCHANGED].map(row => row[0]);
  none("the zero cells of every type with counts are tested", Object.entries(effectProfiles).filter(([t, p]) => /^(a|x|x1)$/.test(p.inputs[0]) && !handled.includes(t)).map(([t]) => t));
  // Any other place that says that a number is added to cells or counts
  const known = new Set(ADDED.flatMap(([, , ...places]) => places.map(p => p[0])));
  none("every text that says how much is added for a zero is tested", [...Object.keys(HELP), ...topics.map(t => t.id)].filter(id => /[\d.]+ (is )?(then )?added to|adds [\d.]+ to|correction to all cells|replaced by [\d.]+/.test(text(id)) && !known.has(id) && !["bias.deeks", "guide-binary-bias", "guide-network"].includes(id)));   // the first two: below, with Deeks' test; the last: with the network
}

// ── Formulas of the analyses ─────────────────────────────────────────────────
console.log("--- Formulas of the analyses ---");
{
  // Eight tables whose effects differ, in four clusters
  const T = [[4, 119, 11, 128], [6, 300, 29, 274], [3, 228, 11, 209], [62, 13536, 248, 12619], [33, 5036, 47, 5761], [18, 136, 37, 107], [8, 253, 10, 61], [29, 747, 45, 723]];
  const make = (rows, type = "OR") => rows.map(([a, b, c, d], i) => ({ ...A.compute({ a, b, c, d }, type), a, b, c, d, label: `S${i}`, cluster: `C${i % 4}`, mods: { x: i * i % 7 } }));
  const studies = make(T), k = studies.length, near = (label, x, y, tol = 1e-9) => chk(label, Math.abs(x - y) <= tol * Math.max(Math.abs(y), 1e-3), `${x}, app ${y}`);
  const sum = (list, f = x => x) => list.reduce((t, x, i) => t + f(x, i), 0);
  const attempt = (label, f) => { try { f(); } catch (e) { chk(label, false, e.message); } };
  const m = A.meta(studies, "REML"), τ2 = m.tau2, w = studies.map(s => 1 / s.vi), W = studies.map(s => 1 / (s.vi + τ2)), sumW = sum(W);
  // Weighted regression of y on x: intercept and slope
  const line = (x, y, w = x.map(() => 1)) => { const S = sum(w), mx = sum(x, (v, i) => w[i] * v) / S, my = sum(y, (v, i) => w[i] * v) / S;
    const slope = sum(x, (v, i) => w[i] * (v - mx) * (y[i] - my)) / sum(x, (v, i) => w[i] * (v - mx) ** 2); return { slope, intercept: my - slope * mx }; };

  // Heterogeneity and prediction interval
  const Σ = { k, Q: m.Q, "Σwᵢ²": sum(w, x => x * x), "Σwᵢ": sum(w), "Σw²": sum(w, x => x * x), "Σw": sum(w), "wᵢ": 1 };
  const s2 = printed("guide-i2", "s² = ", Σ);
  for (const id of ["het.I2", "guide-i2"]) same("I²", id, "I² = ", { "τ²": τ2, "s²": s2 }, m.I2 / 100);
  same("H² from I²", "het.H2", "homogeneity; H² = ", { "I²": m.I2 / 100 }, (τ2 + s2) / s2);
  const half = (m.predHigh - m.predLow) / 2 / m.crit;
  same("half width of the prediction interval", "het.pred", "critical value · ", { "SE²": m.seRE ** 2, "τ²": τ2 }, half);
  same("half width of the prediction interval", "guide-prediction-interval", "± c · ", { "SE²": m.seRE ** 2, "τ̂²": τ2 }, half);
  for (const id of ["pool.cles", "guide-cles"]) same("CLES", id, "CLES = ", { d: 0.7 }, A.clES(0.7, [0, 1]).estimate);
  // τ²
  same("τ² of DerSimonian-Laird", "guide-dl", "max(0, ", Σ, A.meta(studies, "DL").tau2);
  same("τ² of Hunter-Schmidt", "tau.HS", "τ² = ", Σ, A.meta(studies, "HS").tau2);
  attempt("tau.HSk: factor", () => near("tau.HSk: the factor of Q", (m.Q * printed("tau.HSk", "multiplied by ", { k }) - k) / Σ["Σw"], A.meta(studies, "HSk").tau2));

  // Mantel-Haenszel and Peto
  const cell = s => ({ "aᵢ": s.a, "bᵢ": s.b, "cᵢ": s.c, "dᵢ": s.d, "n₁ᵢ": s.a + s.b, "n₂ᵢ": s.c + s.d, "Nᵢ": s.a + s.b + s.c + s.d });
  for (const id of ["tau.Peto", "guide-mantel-haenszel"]) attempt(`${id}: Peto`, () => {
    const E = studies.map(s => printed(id, "Eᵢ = ", cell(s))), V = studies.map(s => printed(id, "Vᵢ = ", cell(s)));
    near(`${id}: Peto's log OR`, printed(id, "log OR = ", { "Σ(aᵢ - Eᵢ)": sum(studies, (s, i) => s.a - E[i]), "ΣVᵢ": sum(V) }), A.metaPeto(studies).FE);
  });
  attempt("guide-mantel-haenszel", () => {
    const id = "guide-mantel-haenszel", s = source(id), parts = ["OR = ΣRᵢ", "RR = ΣRᵢ"].map(x => s.indexOf(x));
    chk(`${id}: the formulas for OR and RR`, parts[0] > 0 && parts[1] > parts[0], parts);
    const read = (name, nth) => { const from = [...s.matchAll(new RegExp(`${name}ᵢ = `, "g"))][nth].index + name.length + 4; return studies.map(x => {
      for (let n = 60; n; n--) try { return calculate(s.slice(from, from + n).split(/ [RSO]\S* = /)[0], cell(x)); } catch { /* shorter */ } throw new Error(`no formula for ${name}ᵢ`); }); };
    near(`${id}: OR`, sum(read("R", 0)) / sum(read("S", 0)), Math.exp(A.metaMH(studies, "OR").FE));
    near(`${id}: RR`, sum(read("R", 1)) / sum(read("S", 1)), Math.exp(A.metaMH(make(T, "RR"), "RR").FE));
    const weights = studies.map(x => printed(id, " wᵢ = ", cell(x))), RD = studies.map(x => printed(id, "RDᵢ = ", cell(x)));
    near(`${id}: RD`, sum(RD, (x, i) => x * weights[i]) / sum(weights), A.metaMH(make(T, "RD"), "RD").FE);
  });

  // Tests for tables. printed formulas give the points, a regression the slope and the intercept
  const four = s => ({ a: s.a, b: s.b, c: s.c, d: s.d, N: s.a + s.b + s.c + s.d });
  for (const [id, E, V, y] of [["bias.harbord", "Eᵢ", "Vᵢ", "regresses "], ["guide-binary-bias", "Ei", "Vi", "zi = "]]) attempt(`${id}: Harbord`, () => {
    const at = studies.map(s => { const v = printed(id, `${V} = `, four(s)); return { v, z: printed(id, y, { a: s.a, [E]: printed(id, `${E} = `, four(s)), [V]: v }) }; });
    near(`${id}: Harbord's intercept`, line(at.map(p => Math.sqrt(p.v)), at.map(p => p.z)).intercept, A.harbordTest(studies).intercept);
  });
  for (const [id, ess, x] of [["bias.deeks", "ESSᵢ", "log(DORᵢ) on "], ["guide-binary-bias", "ESSi", "log(DORi) = α + β·"]]) attempt(`${id}: Deeks`, () => {
    const E = studies.map(s => printed(id, `${ess} = `, four(s))), at = E.map(e => printed(id, x, { [ess]: e }));
    near(`${id}: Deeks' slope`, line(at, studies.map(s => Math.log(s.a * s.d / s.b / s.c)), E).slope, A.deeksTest(studies).slope);
    // With a zero cell the text says what is added to calculate the DOR; the ESS comes from the counts themselves
    const zero = studies.map((s, i) => i ? s : { ...s, a: 0 }), add = says(id, /zero cell, ([\d.]+) is added to all cells of all studies/), e = zero.map(s => printed(id, `${ess} = `, four(s)));
    near(`${id}: Deeks' slope with a zero cell`, line(e.map(v => 1 / Math.sqrt(v)), zero.map(s => Math.log((s.a + add) * (s.d + add) / (s.b + add) / (s.c + add))), e).slope, A.deeksTest(zero).slope);
  });
  attempt("bias.ruecker", () => {
    const at = studies.map(s => { const names = { "p₁": s.a / (s.a + s.b), "p₂": s.c / (s.c + s.d), "n₁": s.a + s.b, "n₂": s.c + s.d }; return { y: printed("bias.ruecker", "yᵢ = ", names), se: printed("bias.ruecker", "seᵢ = ", names) }; });
    near("bias.ruecker: intercept", line(at.map(p => 1 / p.se), at.map(p => p.y / p.se)).intercept, A.rueckerTest(studies).intercept);
    const at2 = studies.map(s => { const names = { "p1i": s.a / (s.a + s.b), "p2i": s.c / (s.c + s.d), "n1i": s.a + s.b, "n2i": s.c + s.d }; return { y: printed("guide-binary-bias", "yi = ", names), se: printed("guide-binary-bias", "sei = ", names) }; });
    near("guide-binary-bias: Rücker's intercept", line(at2.map(p => 1 / p.se), at2.map(p => p.y / p.se)).intercept, A.rueckerTest(studies).intercept);
    const t = A.rueckerTau2Test(studies);
    for (const [id, start, se] of [["bias.rueckertau2", "with weights ", "seᵢ"], ["guide-binary-bias", ", weights ", "sei"]])
      near(`${id}: slope with τ²`, line(at.map(p => p.se), at.map(p => p.y), at.map(p => printed(id, start, { [se]: p.se, "τ²": t.tau2 }))).slope, t.slope, 1e-7);
  });
  // Power: excess significance and WAAP
  const tes = A.tesTest(studies, m), fe = m.FE;
  attempt("guide-tes", () => near("guide-tes: expected number", sum(studies, s => printed("guide-tes", "powerᵢ = ", { "μ̂": fe, "SEᵢ": s.se, "τ²": τ2 })), tes.E, 1e-4));   // 1.96 is rounded
  for (const [id, θ] of [["bias.waap", "|θ̂|"], ["guide-waap-wls", "|θ̂WLS|"]]) attempt(id, () =>
    near(`${id}: studies with enough power`, studies.filter(s => printed(id, "powerᵢ = ", { [θ]: Math.abs(fe), "SEᵢ": s.se }) >= says(id, /power ≥ (\d+)%/) / 100).length, A.waapWls(studies).kAdequate));

  // Trim-and-fill: the number of studies, calculated from the ranks around the final centre, for sets with more and less asymmetry
  const effect = (i, set) => (set % 2 ? 1 : -1) * (0.12 * i * Math.abs(Math.sin(2.3 * i + set)) - 0.15 * Math.cos(7 * i + set));
  const sets = Array.from({ length: 40 }, (_, set) => Array.from({ length: 8 + set % 6 }, (_, i) => { const vi = 0.01 + 0.012 * i; return { label: `S${i}`, yi: effect(i, set), vi, se: Math.sqrt(vi), w: 1 / vi }; }));
  for (const est of ["L0", "R0", "Q0"]) attempt(`guide-trimfill: ${est}`, () => {
    const wrong = [], numbers = new Set();
    for (const set of sets) {
      const { filled, convergence } = trimFill(set, "DL", est), n = set.length;
      if (!convergence.converged) continue;
      // The side with too many studies, and the centre without the studies that were trimmed
      const { tau2 } = A.metaRegression(set.map(s => ({ ...s, mods: { se: s.se } })), [{ key: "se", type: "continuous" }], "DL");
      const side = line(set.map(s => s.se), set.map(s => s.yi), set.map(s => 1 / (s.vi + tau2))).slope < 0 ? -1 : 1, sorted = set.map(s => ({ ...s, yi: side * s.yi })).sort((a, b) => a.yi - b.yi);
      const centre = A.meta(sorted.slice(0, n - filled.length), "DL").RE, order = sorted.map(s => s.yi - centre).sort((a, b) => Math.abs(a) - Math.abs(b));
      const S = sum(order, (d, j) => d > 0 ? j + 1 : 0), other = Math.max(0, ...order.map((d, j) => d < 0 ? j + 1 : 0));
      const raw = printed("guide-trimfill", `${est}${est === "L0" ? " (default)" : ""}: k₀ = `, { k: n, S, "largest rank on the other side": other });
      numbers.add(filled.length);
      if (Math.max(0, Math.round(raw)) !== filled.length) wrong.push(`${raw} for ${filled.length}`);
    }
    none(`guide-trimfill: ${est} gives the number of studies that is filled`, wrong);
    chk("  for sets with several numbers", numbers.size >= 3, [...numbers].join());
  });

  // Henmi-Copas
  const hc = A.henmiCopas(studies);
  attempt("guide-hc", () => { const W1 = sum(w), W2 = printed("guide-hc", "W₂ = ", { "Σwᵢ²": sum(w, x => x * x), "W₁": W1 }, ", and"); near("guide-hc: SE", printed("guide-hc", "SE = ", { "τ²": hc.tau2, "W₁": W1, "W₂": W2 }), hc.se); });
  chk("guide-hc: W₁", source("guide-hc").includes("W₁ = Σwᵢ and"));

  // Diagnostics
  const loo = studies.map((_, i) => A.meta(studies.filter((_, j) => j !== i), "REML")), rows = A.influenceDiagnostics(studies, "REML");
  const blups = A.blupMeta(studies, m, 0.05).studies;
  for (const [i, s] of studies.entries()) {
    const names = { "yᵢ": s.yi, "vᵢ": s.vi, vi: s.vi, "μ̂": m.RE, "τ²": τ2, "hᵢ": W[i] / sumW, "hi": W[i] / sumW, "wi": W[i], "Σwj": sumW, "μ̂₍₋ᵢ₎": loo[i].RE, "μ̂(−i)": loo[i].RE, "τ²₍₋ᵢ₎": loo[i].tau2, "τ²(−i)": loo[i].tau2, k };
    const d = rows[i], label = `, study ${i + 1}`;
    names["λᵢ"] = blups[i].lambda; names["Var(μ̂)"] = m.seRE ** 2;
    for (const id of ["diag.blup", "guide-blup"]) same(`shrinkage weight${label}`, id, "λᵢ = ", names, blups[i].lambda, " θ̂ᵢ");
    same(`BLUP${label}`, "guide-blup", "θ̂ᵢ = ", names, blups[i].blup);
    same(`variance of the BLUP${label}`, "guide-blup", "Var(θ̂ᵢ) = ", names, blups[i].se_blup ** 2);
    for (const id of ["diag.qqplot", "guide-qqplot"]) same(`residual${label}`, id, "zᵢ = ", names, d.stdResidual);
    same(`residual${label}`, "guide-influence", "Standardised residual — ", names, d.stdResidual);
    for (const [id, start] of [["diag.dffits", "DFFITSᵢ = "], ["guide-dffits", "DFFITSi = "]]) same(`DFFITS${label}`, id, start, names, d.DFFITS);
    same(`DFBETA${label}`, "guide-influence", "study removal: ", { ...names, "Σⱼ 1/(vⱼ + τ²(−i))": sum(studies, x => 1 / (x.vi + loo[i].tau2)) }, d.DFBETA);
    same(`Cook's distance${label}`, "guide-influence", "Di = ", names, d.cookD);
    for (const id of ["guide-influence", "guide-dffits"]) same(`hat value${label}`, id, "hi = ", names, d.hat);
    // Which of the two variances is on top
    const v = { "Var(μ̂ without i)": loo[i].seRE ** 2, "Var(μ̂(−i))": loo[i].seRE ** 2, "Var(μ̂)": m.seRE ** 2, W: sumW, "W(−i)": sum(studies, (x, j) => j === i ? 0 : 1 / (x.vi + loo[i].tau2)) };
    same(`covariance ratio${label}`, "diag.covratio", "with all studies: ", v, d.covRatio);
    same(`covariance ratio${label}`, "guide-covratio", "covRatioi = ", v, d.covRatio, " = ");
    same(`covariance ratio from the weights${label}`, "guide-covratio", "Var(μ̂) = ", v, d.covRatio);
    const [, first, second] = text("guide-influence").match(/Δτ² — τ² (with all studies|without the study) minus τ² (with all studies|without the study)/) ?? [], side = { "with all studies": τ2, "without the study": loo[i].tau2 };
    chk(`guide-influence: Δτ²${label}`, Math.abs(side[first] - side[second] - d.deltaTau2) < 1e-9, `${first} minus ${second}, app ${d.deltaTau2}`);
  }
  chk("guide-influence, diag.influence: a positive Δτ² means more heterogeneity with the study", /Positive values mean that the study increases heterogeneity/.test(text("guide-influence")) && /Δτ², the change of τ², positive if the study increases heterogeneity/.test(text("diag.influence")));
  chk("covariance ratio: below 1 is more precise without the study", /Below 1 — the pooled estimate is more precise without/.test(text("guide-covratio")) && /Above 1 — the pooled estimate is less precise without/.test(text("guide-covratio"))
    && /Values below 1 mean that the pooled estimate is more precise without the study/.test(text("diag.covratio")) && /values above 1 mean that it is less precise without/.test(text("diag.covratio")));
  // Limits of the flags: each flag is set exactly where the value is beyond the printed limit
  const diagnosed = [studies, ...sets.slice(0, 5), ...Array.from({ length: 30 }, (_, i) => studies.slice(i % 3, 5 + i % 4).map((s, j) => ({ ...s, yi: s.yi + (j === i % 5 ? (i % 7) - 3 : 0) })))].map(set => [set.length, A.influenceDiagnostics(set, "REML")]);
  const flags = (id, start, flag, value) => attempt(id, () => { const wrong = diagnosed.flatMap(([n, list]) => { const limit = printed(id, start, { k: n }); return list.filter(d => isFinite(value(d, n)) && (value(d, n) > limit) !== d[flag]); });
    chk(`${id}: the limit after “${start}”`, !wrong.length, `${wrong.length} flags differ`); chk(`  is passed by some studies and not by others`, new Set(diagnosed.flatMap(([, list]) => list.map(d => d[flag]))).size === 2); });
  for (const id of ["diag.dffits", "guide-dffits"]) flags(id, id === "diag.dffits" ? "|DFFITS| > " : "|DFFITSi| > ", "highDffits", d => Math.abs(d.DFFITS));
  flags("diag.influence", "DFFITS (flagged if > ", "highDffits", d => Math.abs(d.DFFITS));
  flags("diag.influence", "|r| > ", "outlier", d => Math.abs(d.stdResidual)); flags("guide-influence", "|r| > ", "outlier", d => Math.abs(d.stdResidual));
  flags("diag.influence", "|DFBETA| > ", "influential", d => Math.abs(d.DFBETA)); flags("guide-influence", "|DFBETA| > ", "influential", d => Math.abs(d.DFBETA));
  flags("diag.influence", "weights; flagged if > ", "highLeverage", d => d.hat); flags("guide-influence", "hi > ", "highLeverage", d => d.hat);
  flags("diag.influence", "Cook's distance (flagged if > ", "highCookD", d => d.cookD); flags("guide-influence", "Di > ", "highCookD", d => d.cookD);
  flags("diag.influence", "covariance ratio (flagged outside 1 ± ", "highCovRatio", d => Math.abs(d.covRatio - 1)); flags("diag.covratio", "outside 1 ± ", "highCovRatio", d => Math.abs(d.covRatio - 1));

  // Clusters: the factors C/(C − 1) and C/(C − p), RVE
  const groups = [...new Set(studies.map(s => s.cluster))].map(c => studies.map((s, i) => i).filter(i => studies[i].cluster === c)), C = groups.length;
  const robust = A.robustMeta(studies, "REML", "normal", 0.05, "CR1"), meat = sum(groups, g => sum(g, i => W[i] * (studies[i].yi - m.RE)) ** 2) / sumW ** 2;
  same("factor of the pooled SE", "guide-cluster-robust", "correction: multiply by ", { C }, robust.robustSE ** 2 / meat);
  const reg = A.metaRegression(studies, [{ key: "x", type: "continuous" }], "REML", "normal", { correction: "CR1" }), x = studies.map(s => s.mods.x), Wr = studies.map(s => 1 / (s.vi + reg.tau2));
  const mean = sum(x, (v, i) => v * Wr[i]) / sum(Wr), slope = sum(groups, g => sum(g, i => Wr[i] * (x[i] - mean) * reg.residuals[i]) ** 2) / sum(x, (v, i) => Wr[i] * (v - mean) ** 2) ** 2;
  for (const [id, start] of [["cluster.robust", "small-sample correction "], ["guide-cluster-robust", "multiplied by "]]) {
    same("factor of the SEs of a regression", id, start, { C, p: 2 }, reg.robustSE[1] ** 2 / slope);
    same("the same for the pooled SE", id, start, { C, p: 1 }, robust.robustSE ** 2 / meat);
  }
  const ρ = 0.6, corr = A.rvePooled(studies, { rho: ρ, correction: "CR1" }), hier = A.rvePooled(studies, { omega2: "MoM", correction: "CR1" }), id = "guide-rve";
  const finish = (what, sums, r) => { const ΣA = sum(sums, s => s.A), β = sum(sums, s => s.b) / ΣA, Σg = sum(sums, s => printed(id, "is gi = ", { bi: s.b, Ai: s.A, "β̂": β }) ** 2);
    near(`${id}: estimate, ${what}`, β, r.est); near(`${id}: SE, ${what}`, printed(id, "V̂(β̂) = ", { m: C, "Σgi²": Σg, "ΣAi": ΣA }), r.se ** 2); };
  const inCluster = g => ({ ρ, ki: g.length, "v̄i": sum(g, i => studies[i].vi) / g.length }), effects = g => g.map(i => studies[i].yi);
  for (const [text, map] of [[id, {}], ["rve.model", { ki: "kᵢ", "v̄i": "v̄ᵢ" }]]) attempt(text, () => finish(`CORR with the weights of ${text}`, groups.map(g => {
    const names = Object.fromEntries(Object.entries({ ...inCluster(g), "τ²": corr.tau2 }).map(([n, v]) => [map[n] ?? n, v])), w = printed(text, "gets the weight ", names); return { A: w * g.length, b: sum(effects(g), v => w * v) }; }), corr));
  attempt(id, () => {
    const all = groups.map(g => { const names = inCluster(g); names.Wi = printed(id, "With Wi = ", names); return { ...names, w: printed(id, "the weights wi = ", names), y: effects(g) }; });
    const β0 = sum(all, c => sum(c.y, v => c.w * v)) / sum(all, c => c.w * c.ki), Q = sum(all, c => sum(c.y, v => c.w * (v - β0) ** 2)), ΣW = sum(all, c => c.Wi), R = sum(all, c => printed(id, "R = Σ", c));
    near(`${id}: τ² of CORR`, printed(id, "τ² = ", { Q, m: C, R, "ΣWi": ΣW, "ΣWi²": sum(all, c => c.Wi ** 2) }), corr.tau2);
    chk("  which is not 0 here, so that the formula is tested", corr.tau2 > 0, corr.tau2);
  });
  chk("  with sums that the text defines", source(id).includes("β̂ = Σbi / ΣAi") && /Q = Σwi\(yj − β₀\)²/.test(source(id)));
  for (const [text, start, v] of [[id, "has the weight ", "vj"], ["rve.model", "has the weight ", "vⱼ"]]) attempt(text, () => finish(`HIER with the weights of ${text}`, groups.map(g => {
    const weights = g.map(i => printed(text, start, { [v]: studies[i].vi, "τ²": hier.tau2, "ω²": hier.omega2 })); return { A: sum(weights), b: sum(weights, (x, j) => x * studies[g[j]].yi) }; }), hier));

  // Three-level model
  const three = A.meta3level(studies.map((s, i) => ({ ...s, cluster: `C${i >> 1}` })));
  for (const [text, names] of [["threelevel.I2", ["σ²(within)", "σ²(between)"]], ["guide-three-level", ["σ²within", "σ²between"]]]) {
    attempt(text, () => { const scope = { ...Σ, [names[0]]: three.tau2_within, [names[1]]: three.tau2_between };
      scope["v*"] = printed(text, "v* = ", Σ);
      const [within, between] = text === "threelevel.I2" ? ["I²(within) = ", "I²(between) = "] : ["I²within = ", "I²between = "];
      near(`${text}: I² within`, printed(text, within, scope), three.I2_within, 1e-7); near(`${text}: I² between`, printed(text, between, scope), three.I2_between, 1e-7); });
  }

  // Information criteria
  for (const [id, ...rest] of [["reg.aic", "With REML, n = ", "estimators, n = "], ["guide-aic-bic", "). REML: n = ", "except REML: n = "]]) for (const method of ["REML", "ML"]) {
    const r = A.metaRegression(studies, [{ key: "x", type: "continuous" }], method), p = 2;
    attempt(id, () => { const npar = printed(id, "npar = ", { p }), n = printed(id, method === "REML" ? rest[0] : rest[1], { k, p });
      near(`${id}: AIC with ${method}`, printed(id, "AIC = ", { LL: r.LL, npar }, " BIC"), r.AIC); near(`${id}: BIC with ${method}`, printed(id, "BIC = ", { LL: r.LL, npar, n }), r.BIC); });
  }

  // The same for a location-scale model, which has p + q parameters
  for (const [id, ...rest] of [["reg.aic", "With REML, n = ", "estimators, n = "], ["guide-aic-bic", "). REML: n = ", "except REML: n = "]]) for (const method of ["REML", "ML"]) {
    const x = [{ key: "x", type: "continuous" }], r = A.lsModel(studies, x, x, { method }), p = 2, q = 2;
    attempt(id, () => { const npar = printed(id, "location-scale model, npar = ", { p, q }), n = printed(id, method === "REML" ? rest[0] : rest[1], { k, p });
      near(`${id}: AIC of a location-scale model with ${method}`, printed(id, "AIC = ", { LL: r.LL, npar }, " BIC"), r.AIC); near(`${id}: BIC of a location-scale model with ${method}`, printed(id, "BIC = ", { LL: r.LL, npar, n }), r.BIC); });
  }

  // Selection models: the likelihood with the printed weight function, integrated here
  const vi = studies.map(s => s.vi).slice(0, 3), y = studies.map(s => -s.yi).slice(0, 3), μ = 0.7, t2 = 0.1;
  for (const [fn, shapes, names] of [["halfnorm", [2], { δ: 2 }], ["power", [2], { δ: 2 }], ["negexp", [2], { δ: 2 }], ["beta", [1.6, 2.4], { a: 1.6, b: 2.4 }]]) for (const id of [`sel.${fn}`, `guide-sel-${fn}`]) attempt(id, () => {
    const start = source(id).match(/w\(p; [^)]*\) = /)[0], weight = p => printed(id, start, { p, e: Math.E, ...names });
    const nll = sum(vi, (v, i) => {
      const total = v + t2, sd = Math.sqrt(total), n = 400;
      // Simpson's rule for the mean weight over the distribution of the effect
      const mean = sum(Array.from({ length: n + 1 }, (_, j) => { const u = -8 + 16 * j / n; return (j % n ? j % 2 ? 4 : 2 : 1) * Math.exp(-u * u / 2) * weight(normalCDF(-(μ + sd * u) / Math.sqrt(v))); })) * 16 / n / 3 / Math.sqrt(2 * Math.PI);
      return 0.5 * (Math.log(total) + (y[i] - μ) ** 2 / total) - Math.log(weight(normalCDF(-y[i] / Math.sqrt(v)))) + Math.log(mean);
    });
    near(`${id}: likelihood with the printed weights`, nll, A.continuousNLL(y, vi, 1, fn)(μ, t2, shapes), 1e-4);
  });
}

// ── Numbers in the texts against the code ────────────────────────────────────
console.log("--- Defaults and limits ---");
{
  // Studies that differ in effect, size and precision, so that only their number can be too small. All cells are filled.
  const table = i => ({ a: 12 + 5 * i, b: 88 + 7 * ((i * 3) % 5), c: 20 + 2 * ((i * 5) % 7), d: 90 + 11 * i });
  const studies = (k, extra = () => ({})) => Array.from({ length: k }, (_, i) => ({ ...A.compute({ ...table(i), label: `S${i}` }, "OR"), ...table(i), ...extra(i) }));
  const strong = k => Array.from({ length: k }, (_, i) => ({ label: `S${i}`, yi: 1 + 0.13 * ((i * 3) % 5), vi: 0.03 + 0.02 * i, se: Math.sqrt(0.03 + 0.02 * i), w: 1 / (0.03 + 0.02 * i) }));
  const number = x => typeof x === "number" && isFinite(x);
  // The smallest number of studies with which an analysis gives a result
  const least = (run, make = studies) => { for (let k = 1; k <= 12; k++) { let r = null; try { r = run(make(k)); } catch { /* no result */ } if (r) return k; } return "more than 12"; };
  const has = (f, field) => s => { const r = f(s); return r && !r.error && number(r[field]); };

  agree("fewest studies", least(s => { const m = A.meta(s, "REML"); return number(m.predLow); }), ["het.pred", /Requires k ≥ (\d+)/], ["guide-prediction-interval", /Requires k ≥ (\d+)/], ["plot.forest", /shown when k ≥ (\d+)/], ["guide-forest", /with (\d+) or more studies/]);
  agree("fewest studies", least(has(A.eggerTest, "p")), ["bias.egger", /from (\d+) studies on/], ["guide-egger", /from (\d+) studies on/]);
  agree("fewest studies", least(has(A.beggTest, "p")), ["bias.begg", /from (\d+) studies on/], ["guide-begg", /from (\d+) studies on/]);
  for (const [name, f, field] of [["Harbord", A.harbordTest], ["Peters", A.petersTest], ["Deeks", A.deeksTest], ["Rücker", A.rueckerTest], ["Rücker with τ²", A.rueckerTau2Test]]) {
    const k = least(s => Object.entries(f(s)).some(([key, v]) => /p$/i.test(key) && number(v)));
    chk(`guide-binary-bias: ${name} needs ${k} studies`, says("guide-binary-bias", /All tests require k ≥ (\d+)/) === k, says("guide-binary-bias", /All tests require k ≥ (\d+)/));
  }
  agree("fewest studies", least(has(A.henmiCopas, "u0")), ["bias.hc", /Requires k ≥ (\d+)/], ["guide-hc", /Needs at least (\d+) studies/]);
  agree("fewest studies", least(s => trimFill(s, "DL", "L0").convergence.iters > 0), ["bias.trimfill", /at least (\d+) studies/], ["guide-trimfill", /at least (\d+) studies/]);
  agree("fewest studies", least(s => { const r = A.leaveOneOut(s, "REML"); return r && !r.error && (r.rows ?? r).length > 0; }), ["sens.loo", /at least (\d+) studies/], ["guide-influence", /at least (\d+) studies/]);
  agree("fewest studies", least(s => { const r = A.bayesMeta(s); return !r.error && number(r.muMean); }), ["guide-bayes-meta", /needs at least (\d+) studies/]);
  agree("fewest studies", least(s => !goshCompute(s.map(x => x.yi), s.map(x => x.vi)).error), ["guide-gosh", /needs at least (\d+) studies/]);
  for (const [fn, f] of [["halfnorm", A.halfNormalSelModel], ["power", A.powerSelModel], ["negexp", A.negexpSelModel], ["beta", A.betaSelModel]])
    agree(`${fn}, fewest studies`, least(s => { const r = f(s); return r && !r.error && number(r.mu); }), [`sel.${fn}`, /Requires k ≥ (\d+)/], [`guide-sel-${fn}`, /Requires k ≥ (\d+)/]);
  const mle = least(s => { const r = A.veveaHedges(s); return r && !r.error && number(r.mu); });
  agree("fewest studies with estimated weights", mle, ["sel.model", /requires k ≥ (\d+) with the six default intervals/], ["guide-selection-model", /so (\d+) with the six default intervals/]);
  chk("the default has six intervals", A.SEL_CUTS_ONE_SIDED.length === 6, A.SEL_CUTS_ONE_SIDED.length);
  chk("guide-selection-model: studies more than intervals", says("guide-selection-model", /at least (\d+) studies more than there are p-value intervals/) === mle - 6);
  const fixed = Object.values(A.SELECTION_PRESETS).find(p => p.omega ?? p.weights);
  agree("fewest studies with fixed weights", least(s => { const r = A.veveaHedges(s, fixed.cuts, fixed.sides, fixed.omega ?? fixed.weights); return r && !r.error && number(r.mu); }),
    ["sel.model", /or your own \(requires k ≥ (\d+)\)/], ["guide-selection-model", /τ² are estimated\. Requires k ≥ (\d+)/]);
  agree("fewest studies", least(s => { const r = A.meta3level(s); return !r.error && number(r.mu); }, k => studies(k, i => ({ cluster: i ? "B" : "A" }))),
    ["threelevel.model", /at least (\d+) studies in/], ["guide-three-level", /At least (\d+) studies in/]);
  agree("fewest clusters", least(c => { const r = A.meta3level(c); return !r.error && number(r.mu); }, n => studies(6, i => ({ cluster: `C${i % n}` }))),
    ["threelevel.model", /studies in at least (\d+) clusters/], ["guide-three-level", /studies in at least (\d+) clusters/]);
  agree("fewest clusters", least(c => { const r = A.rvePooled(c); return !r.error && number((r.est ?? r.beta ?? [r.mu])[0] ?? r.est); }, n => studies(6, i => ({ cluster: `C${i % n}` }))), ["guide-rve", /at least 2 studies in (\d+) clusters/]);
  const mv = (k, P) => { const rows = Array.from({ length: k * P }, (_, i) => ({ study_id: `S${i / P | 0}`, outcome_id: `O${i % P}`, yi: 0.2 + 0.1 * ((i * 7) % 5), vi: 0.03 + 0.01 * (i % 4) })); return mvMeta(rows, vcalc(rows, { rho: 0.5 }), {}); };
  chk("a multivariate model with 3 studies and 2 outcomes gives a result", !mv(3, 2).error, mv(3, 2).error);
  // The page refuses fewer (ui-mv.js)
  const uiMV = read("../../ui/ui-mv.js"), limit = pattern => Number(uiMV.match(pattern)?.[1]);
  agree("fewest outcomes", limit(/outcomeIds\.length < (\d+)/), ["guide-multivariate", /At least (\d+) outcomes and/]);
  agree("fewest studies", limit(/studyIds\.length < (\d+)/), ["guide-multivariate", /outcomes and (\d+) studies are needed/]);
  agree("fewest significant studies", least(s => A.pUniform(s).significantEffect, strong), ["guide-puniform", /flagged only with at least (\d+) significant/], ["bias.puniform", /at least (\d+) significant/]);
  agree("fewest significant studies", least(s => A.pCurve(s).verdict !== "insufficient", strong), ["guide-pcurve", /fewer than (\d+) significant/]);

  // Defaults and limits of settings: index.html
  const bayes = ["bayesMu0", "bayesSigmaMu", "bayesSigmaTau"].map(id => Number(value(id)));
  agree("default of μ₀", bayes[0], ["bayes.model", /Defaults: μ₀ = ([\d.]+)/], ["guide-bayes-meta", /overall effect \(default ([\d.]+)\) σ/], ["guide-bayes-meta", /Default \(([\d.]+), [\d.]+, [\d.]+\)/]);
  agree("default of σ(μ)", bayes[1], ["bayes.model", /σ\(μ\) = ([\d.]+)/], ["guide-bayes-meta", /prior SD for the overall effect \(default ([\d.]+)\)/], ["guide-bayes-meta", /Default \([\d.]+, ([\d.]+), [\d.]+\)/]);
  agree("default of σ(τ)", bayes[2], ["bayes.model", /σ\(τ\) = ([\d.]*\d)/], ["guide-bayes-meta", /HalfNormal prior on τ \(default ([\d.]+)\)/], ["guide-bayes-meta", /Default \([\d.]+, [\d.]+, ([\d.]+)\)/]);
  agree("smallest prior SD", Number(page.getElementById("bayesSigmaMu").dataset.min), ["bayes.model", /must be ([\d.]+) or more/], ["guide-bayes-meta", /must be ([\d.]+) or more/]);
  const presets = read("../../ui/ui.js").match(/BAYES_PRESETS = \{[\s\S]*?\};/)?.[0] ?? "";
  for (const [name, ...v] of [["Weakly informative", 0, 2, 1], ["Sceptical", 0, 0.5, 0.25]]) {
    chk(`guide-bayes-meta: ${name} (${v.join(", ")})`, text("guide-bayes-meta").includes(`${name} (${v.join(", ")})`));
    chk(`  as in the settings`, new RegExp(`${name.split(" ")[0].toLowerCase()}: *\\{ mu0: ${v[0]}, +sigmaMu: ${v[1]}, +sigmaTau: ${v[2]}(\\.0)? `).test(presets), presets);
  }
  const grid = A.priorSensitivity(studies(5)), sds = field => [...new Set((grid.rows ?? grid.grid ?? grid).map(r => r[field]))].join(", ");
  for (const id of ["bayes.sensitivity", "guide-prior-sensitivity"]) {
    chk(`${id}: grid of σ(μ)`, text(id).includes(`{${sds("sigma_mu")}}`), sds("sigma_mu"));
    chk(`${id}: grid of σ(τ)`, text(id).includes(`{${sds("sigma_tau")}}`), sds("sigma_tau"));
  }
  const thousands = n => n.toLocaleString("en-US").replace(/,/g, " ");
  agree("default of the number of subsets", GOSH_DEFAULT_MAX_SUBSETS, ["diag.gosh", /\(default ([\d\s]+)\)/], ["guide-gosh", /\(default ([\d\s]+)\)/]);
  chk("  also on the page", Number(value("goshMaxSubsets")) === GOSH_DEFAULT_MAX_SUBSETS, value("goshMaxSubsets"));
  agree("most subsets", Math.max(...options("goshMaxSubsets").map(Number)), ["guide-gosh", /can be raised to ([\d\s]+)\./]);
  agree("most studies with all subsets", GOSH_MAX_ENUM_K, ["diag.gosh", /With (\d+) studies or fewer/], ["guide-gosh", /With (\d+) studies or fewer/]);
  agree("most studies", GOSH_MAX_K, ["diag.gosh", /with 16 to (\d+)/], ["diag.gosh", /More than (\d+) is not possible/], ["guide-gosh", /More than (\d+) studies are not possible/]);
  chk(`guide-gosh: at most ${thousands(2 ** GOSH_MAX_ENUM_K - 1)} subsets`, text("guide-gosh").includes(thousands(2 ** GOSH_MAX_ENUM_K - 1)));
  const perms = options("permIter").map(Number), listed = text("guide-permutation-test").match(/\((\d+), (\d+) or (\d+), chosen/)?.slice(1).map(Number) ?? [];
  chk("guide-permutation-test: numbers of permutations", String(listed) === String(perms), listed);
  chk("  and the smallest p-values", text("guide-permutation-test").includes(`${perms.map((n, i) => (1 / n).toFixed(i < 2 ? 3 : 4).replace(/^0/, "")).join(", ").replace(/, ([^,]*)$/, " or $1")}`));
  chk("perm.iter: the numbers named exist", (text("perm.iter").match(/nPerm = (\d+)/g) ?? ["x"]).every(m => perms.includes(Number(m.slice(8)))));
  const seed = Number(read("../../ui/ui.js").match(/seed:\s*(\d+)/)?.[1] ?? read("../../stats/perm.js").match(/seed\s*=\s*(\d+)/)?.[1]);
  agree("the random seed", seed, ["perm.run", /seed \((\d+)\)/]);
  agree("default of ρ in RVE", Number(value("rveRho")), ["rve.model", /\(default ([\d.]+)\)/], ["guide-rve", /correlation \(default ([\d.]+)\)/]);
  agree("default of ρ within studies", Number(value("mvRho")), ["mv.rho", /default, ([\d.]+),/], ["guide-multivariate", /outcomes \(default ([\d.]+)\)/]);
  agree("limit of ρ within studies", Number(page.getElementById("mvRho").dataset.max), ["mv.rho", /and ([\d.]+), and above/]);
  const orwin = page.getElementById("orwinTrivial") ?? [...page.querySelectorAll("input[data-min]")].find(i => /orwin|fsn/i.test(i.id));
  agree("default of Orwin's threshold", Number(orwin.value), ["bias.fsn", /\(default ([\d.]+) on/], ["guide-fsn", /\(default ([\d.]+)\)/]);
  agree("smallest threshold", Number(orwin.dataset.min), ["bias.fsn", /must be ([\d.]+) or more/], ["guide-fsn", /must be ([\d.]+) or more/]);
  agree("default confidence level", Number(value("ciLevel")), ["ci.width", /(\d+)% \(default\)/]);
  chk("ci.width: the levels", options("ciLevel").every(l => text("ci.width").includes(`${l}%`)), options("ciLevel"));
  chk("guide-tau-overview: the default estimator", text("guide-tau-overview").match(/(\w+) \(the default\)/)?.[1] === value("tauMethod"), value("tauMethod"));
  chk("trim-and-fill: the default estimator", ["bias.trimfill", "guide-trimfill"].every(id => text(id).includes(`${value("tfEstimator")} (default)`)), value("tfEstimator"));
  const compared = A.estimatorComparison(studies(5)), names = compared.map(r => r.method ?? r.estimator);
  agree("number of τ² estimators", compared.length, ["sens.estimator", /all (\d+) available/]);
  chk("sens.estimator: names them all", String([...names].sort()) === String((text("sens.estimator").match(/\(([^)]*)\)/)?.[1] ?? "").split(", ").sort()), names);

  // Knots of the splines: percentiles of the values 0 to 100
  const rows = [...(topic("guide-nonlinear-reg")?.body ?? "").matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => plain(c[1]).trim()));
  for (const n of [3, 4, 5]) {
    const knots = A.rcsKnots(Array.from({ length: 101 }, (_, i) => i), n).map(x => +x.toFixed(6)).join(", ");
    chk(`guide-nonlinear-reg: percentiles of ${n} knots`, rows.find(r => r[0] === String(n))?.[1] === knots, knots);
  }
  const types = Object.keys(effectProfiles).filter(t => /^SM/.test(t));
  chk("the CLES is shown for the types in the texts", types.every(t => ["pool.cles", "guide-cles"].every(id => text(id).includes(t.replace("_", " ")))), types);
}

// ── Worked examples ──────────────────────────────────────────────────────────
console.log("--- Examples ---");
{
  const shown = (type, study) => { const s = A.compute(study, type), t = effectProfiles[type].transform, z = normalQuantile(0.975) * s.se; return `${fmt(t(s.yi))} [${fmt(t(s.yi - z))}, ${fmt(t(s.yi + z))}]`; };
  const example = (id, s) => chk(`${id}: “${s}”`, text(id).includes(s));
  example("guide-proportions", `For 0 of 20 events, PAS gives ${shown("PAS", { x: 0, n: 20 })}`);
  example("guide-cronbach-alpha", `For α = 0.05 with 3 items and 12 people, ABT gives ${shown("ABT", { alpha: 0.05, k: 3, n: 12 })}`);
  const cles = d => { return A.clES(d, [d, d]).estimate.toFixed(2); };
  example("pool.cles", `d = 1 → CLES ≈ ${cles(1)}`);
  example("pool.cles", `d = −1 → CLES ≈ ${cles(-1)}`);
  example("guide-cles", `CLES = ${cles(1)} for d = 1`);
  example("guide-cles", `CLES = ${cles(-1)} for d = −1`);
  const dffits = k => (3 * Math.sqrt(1 / (k - 1))).toFixed(2);
  example("guide-dffits", `For k = 13 this is ${dffits(13)}; for k = 5 it is ${dffits(5)}`);
  const se = n => Math.sqrt(0.05 * 0.95 / n).toFixed(3);
  example("perm.iter", `with nPerm = 999 the Monte Carlo standard error of a p = 0.05 result is ≈ ${se(999)}; with nPerm = 4999 it is ≈ ${se(4999)}`);
  example("guide-permutation-test", `5! = 120`);
  example("guide-permutation-test", `1/120 = ${(1 / 120).toFixed(3).slice(1)}`);
  chk("guide-gosh: share of the subsets with 20 studies", Math.round(100 * GOSH_DEFAULT_MAX_SUBSETS / (2 ** 20 - 1)) === says("guide-gosh", /are about (\d+)% of them with 20 studies/));
  chk("  and with 30", 100 * GOSH_DEFAULT_MAX_SUBSETS / (2 ** 30 - 1) < says("guide-gosh", /less than ([\d.]+)% with 30/));
  // Tetrachoric correlation: a table with margins 50/50 and φ = 0.6 is 40, 10, 10, 40
  const tet = A.compute({ a: 40, b: 10, c: 10, d: 40 }, "RTET").yi.toFixed(2);
  example("effect.RTET", `φ = 0.6 goes with ${tet}`);
  example("guide-rpb", `φ = 0.6 goes with ρtet = ${tet}`);
  chk("  which is the bivariate normal probability of 40 in 100", Math.abs(bivariateNormalCDF(0, 0, Math.sin(0.3 * Math.PI)) - 0.4) < 1e-9);
  const bis = (A.compute({ r: 0.4, n: 50, p: 0.5 }, "RBIS").yi / 0.4).toFixed(2);
  example("guide-rpb", `For a 50/50 split, rbis ≈ ${bis}`);
  example("effect.RBIS", `${bis} times at a 50/50 split`);
  // Limits of the profile likelihood intervals, and the critical values of the tests
  const chi = [0.90, 0.95, 0.99].map(p => chiSquareQuantile(p, 1));
  example("guide-ci-pl", `≤ ${chi[1].toFixed(2)} where`);
  example("guide-ci-pl", `For 90% and 99% the limit is ${chi[0].toFixed(2)} and ${chi[2].toFixed(2)}`);
  example("ci.PL", `≤ ${chi[1].toFixed(2)} for a 95% interval`);
  const half = chi.map(x => `−${(x / 2).toFixed(2)}`);
  example("guide-profile-lik-tau2", `= ${half[1]}; for 90% and 99% it is ${half[0]} and ${half[2]}`);
  example("diag.profileLik", `${half[1]} for a 95% CI`);
  example("guide-fsn", `is ${normalQuantile(0.95).toFixed(3)} at a CI width of 95%`);
  // Rosenthal and Orwin as in the text, for five studies
  const s5 = [0.5, 0.3, 0.8, 0.1, 0.6].map((yi, i) => ({ yi, vi: 0.04 + 0.01 * i, se: Math.sqrt(0.04 + 0.01 * i), w: 1 / (0.04 + 0.01 * i) }));
  const f = A.failSafeN(s5), Z = s5.reduce((t, s) => t + s.yi / s.se, 0), FE = s5.reduce((t, s) => t + s.w * s.yi, 0) / s5.reduce((t, s) => t + s.w, 0);
  chk("guide-fsn: the formulas give what the app shows", f.rosenthal === Math.ceil(Z ** 2 / normalQuantile(0.95) ** 2 - 5) && f.orwin === Math.ceil(5 * (Math.abs(FE) - 0.1) / 0.1), JSON.stringify(f));
  example("guide-fsn", "N = (Σzᵢ)² / zα² − k");
  example("guide-fsn", "N = k · (|μ̂| − t) / t");
  // One-sample SMD: how much too small the variance is. E[vi] / Var[g] for a true effect of 0.5, from the noncentral t distribution
  const ratio = n => { const df = n - 1, J = Math.exp(logGamma(df / 2) - logGamma((df - 1) / 2)) / Math.sqrt(df / 2), δ = 0.5;
    const Ed2 = df / (df - 2) * (1 / n + δ ** 2), v = J ** 2 * Ed2 - δ ** 2; return (1 / n + J ** 2 * Ed2 / (2 * df)) / v; };
  example("guide-smd1", `${Math.round(100 * (1 - ratio(10)))}% too small at n = 10 and ${Math.round(100 * (1 - ratio(20)))}% at n = 20`);
  chk("guide-ucor: the correction is below 0.01 from 50 people on", [0.2, 0.45, 0.7].every(r => Math.abs(A.compute({ r, n: 50 }, "UCOR").yi - r) < 0.01));
  chk("guide-ucor: the approximation", [0.2, 0.5, 0.7].every(r => Math.abs(A.compute({ r, n: 50 }, "UCOR").yi - r * (1 + (1 - r * r) / (2 * 47))) < 2e-4));
  chk("guide-binary-bias and guide-tau2: 68% within one τ", Math.round(100 * (2 * normalCDF(1) - 1)) === says("guide-tau2", /≈(\d+)% of true/));
}

// ── Means and SDs from a median, SE or CI ────────────────────────────────────
console.log("--- Median, SE or CI ---");
{
  const id = "guide-summaries", body = topic(id)?.body ?? "";
  // The formulas of the topic by their left side, in the order in which they stand
  const F = {};
  for (const [, code] of body.matchAll(/<code>([\s\S]*?)<\/code>/g)) {
    const at = code.indexOf(" = ");
    if (at > 0) (F[plain(code.slice(0, at))] ??= []).push(code.slice(at + 3));
  }
  // The test value of the range and of the quartiles stands between bars
  const absolute = (formula, scope) => Math.abs(calculate(formula.replace(/\|([^|]*)\|/, "($1)"), scope));
  const same = (what, printed, app) => chk(`${id}: ${what}`, Math.abs(printed - app) <= 1e-9 * Math.abs(app), `${printed}, app ${app}`);
  try {
    // Quantiles with no two distances equal, so that no part of a formula drops out. n: small, so that the corrections count
    const five = { min: 4, q1: 9, med: 12, q3: 18, max: 31 }, n = 23, v = { ...five, n };
    const app = keys => convertGroup({ ...Object.fromEntries(keys.map(k => [k, five[k]])), n, anyway: true });
    const range = app(["min", "med", "max"]), quartiles = app(["q1", "med", "q3"]), all = app(["min", "q1", "med", "q3", "max"]);
    const [wr, wq, wa] = F.w, means = F.mean.slice(1), sds = F.SD.slice(2);
    same("mean from minimum, median, maximum", calculate(means[0], { ...v, w: calculate(wr, v) }), range.mean);
    same("mean from q1, median, q3", calculate(means[1], { ...v, w: calculate(wq, v) }), quartiles.mean);
    same("mean from all five", calculate(means[2], { ...v, w1: calculate(F.w1[0], v), w2: calculate(F.w2[0], v) }), all.mean);
    const spread = { ...v, "ξ": calculate(F["ξ"][0], v), "η": calculate(F["η"][0], v) };
    same("SD from minimum and maximum", calculate(sds[0], spread), range.sd);
    same("SD from q1 and q3", calculate(sds[1], spread), quartiles.sd);
    same("SD from all five", calculate(sds[2], { ...spread, w: calculate(wa, v) }), all.sd);
    const width = five.q3 - five.q1, alone = convertGroup({ med: five.med, iqr: width, n }), ranged = convertGroup({ min: five.min, med: five.med, max: five.max, iqr: width, n, anyway: true });
    same("SD from the width of the IQR", calculate(sds[3], { ...spread, width }), alone.sd);
    same("SD from the width of the IQR and the range", calculate(sds[4], { ...spread, width, w: calculate(wa, v) }), ranged.sd);
    chk(`${id}: the mean with the width of the IQR`, alone.mean === five.med && ranged.mean === range.mean, `${alone.mean} ${ranged.mean}`);
    const Tr = absolute(F.Tr[0], v), Tq = absolute(F.Tq[0], v), larger = body.match(/larger of <code>([\s\S]*?)<\/code>/)[1];
    same("test value of the range", Tr, range.skew.t);
    same("critical value of the range", calculate(F.cr[0], v), range.skew.crit);
    same("test value of the quartiles", Tq, quartiles.skew.t);
    same("critical value of the quartiles", calculate(F.cq[0], v), quartiles.skew.crit);
    same("test value of all five", Math.max(calculate(larger, { ...v, Tr, Tq }), Tq), all.skew.t);
    same("critical value of all five", calculate(F.c5[0], v), all.skew.crit);
    // SE and CI: t from R's qt(), as printed beside t.test() in crosscheck_convert.json
    const { raw } = JSON.parse(read("../crosscheck_convert.json")), r = raw.find(x => x.n === 10);
    same("SD from an SE", calculate(F.SD[0], { SE: r.se, n: r.n }), convertGroup({ mean: r.mean, se: r.se, n: r.n }).sd);
    const ci = { lower: r.lo[1], upper: r.hi[1], n: r.n }, fromCI = convertGroup({ lo: ci.lower, hi: ci.upper, level: 95, n: r.n });
    same("mean from a CI", calculate(F.mean[0], ci), fromCI.mean);
    same("SD from a CI", calculate(F.SD[1], { ...ci, t: 2.262157162798205 }), fromCI.sd);          // qt(0.975, 9) in R
  } catch (e) { chk(`${id}: formulas`, false, e.message); }

  const ex = body.match(/For example, with n = (\d+), q1 = (\d+), median (\d+) and q3 = (\d+) the mean is ([\d.]+) and the SD ([\d.]+)\./);
  if (!ex) chk(`${id}: the worked example`, false);
  else {
    const [n, q1, med, q3] = ex.slice(1, 5).map(Number), got = convertGroup({ n, q1, med, q3 });
    chk(`${id}: the worked example`, got.mean.toFixed(2) === ex[5] && got.sd.toFixed(2) === ex[6], `${got.mean} ${got.sd}`);
  }

  // Median 12, IQR 5, n 40 is `width_example` of crosscheck_convert.json: the SD is that of conv.fivenum()
  const wide = body.match(/For example, with n = (\d+), median (\d+) and an IQR (\d+) wide, the mean is (\d+) and the SD ([\d.]+)\./);
  const { width_example: E } = JSON.parse(read("../crosscheck_convert.json")), R = E.study.means["1"];
  chk(`${id}: the worked example with the width of the IQR`, !!wide && +wide[1] === E.study.inputs.n1 && +wide[2] === E.study.summary["1"].med
    && +wide[3] === E.study.summary["1"].iqr && +wide[4] === R.mean && wide[5] === R.sd.toFixed(2), wide?.[0]);

  // Limits and defaults
  const q = { q1: 2, med: 3, q3: 5 }, least = input => { for (let n = 1; n <= 20; n++) if (!convertGroup({ ...input, n }).problem) return n; return "none"; };
  agree("the smallest n for an estimate", least(q), [id, /n must be at least (\d+)\. Enter q1/], ["convert.window", /\(n of (\d+) or more\)/]);
  agree("the smallest n for the test", [1, 2, 3, 4, 5, 6].find(n => convertGroup({ ...q, mean: 3, sd: 1, n }).skew), [id, /n of at least (\d+), and quartiles/]);
  agree("the smallest n for an SE", least({ mean: 1, se: 1 }), [id, /n must be at least (\d+)\. The SE or CI must/]);
  const levels = [80, 90, 95, 98, 99].filter(level => !convertGroup({ lo: 1, hi: 2, level, n: 9 }).problem);
  chk(`${id}: the levels of a CI`, text(id).includes(`level of a CI (${levels.slice(0, -1).join(", ")} or ${levels.at(-1)}%)`), levels.join());
  // The page takes a blank level as 95: ui-state.js, convertTexts()
  agree("the level if blank", Number(read("../../ui/ui-state.js").match(/values\.level \?\?= (\d+)/)?.[1]), [id, /A blank level is (\d+)%/], [id, /\(blank = (\d+)\)/]);
  const warns = share => !!convertGroup({ lo: 0, hi: 100, level: 95, n: 9, mean: 50 + share }).warning;
  agree("the share of the CI's width that gives a warning", [...Array(50).keys()].find(x => warns(x + 0.01)), [id, /more than (\d+)% of the CI's width/]);

  // The effect types, and the columns of a CSV file
  const withGroups = Object.keys(effectProfiles).filter(t => effectProfiles[t].groups), list = text(id).match(/need means or SDs \(([^)]*)\)/)?.[1] ?? "";
  chk(`${id}: the effect types`, list.replace(/ paired/g, "_paired").split(/, | and /).sort().join() === withGroups.sort().join(), list);
  const codes = [...body.matchAll(/<code>([^<]*)<\/code>/g)].map(m => m[1]), columns = Object.values(SUMMARY_COLUMNS);
  none(`${id}: a column that the topic does not name`, columns.filter(c => !codes.includes(c)));
  const groups = [...new Set(withGroups.flatMap(t => effectProfiles[t].groups.map(g => g.key)))];
  none(`${id}: an ending that the topic does not name`, groups.filter(key => key && !codes.includes(`_${key}`)));
  none(`${id}: an example of a column that there is none of`, codes.filter(c => /^\w+_(1|pre)$/.test(c)).filter(c => !columns.some(f => groups.some(key => summaryColumn(Object.keys(SUMMARY_COLUMNS).find(k => SUMMARY_COLUMNS[k] === f), { key }) === c))));
  const words = codes.filter(c => /normal/.test(c));
  chk(`${id}: the words of the column dist`, words.join() === "normal,lognormal,normal anyway,lognormal anyway"
    && words.every(w => (readDist(w).dist ?? "normal") === w.split(" ")[0] && !!readDist(w).anyway === w.endsWith(" anyway")), words.join());
}

// ── Network meta-analysis ────────────────────────────────────────────────────
console.log("--- Network meta-analysis ---");
{
  // The numbers and formulas that the guide prints, read from it and compared with the app
  const num = s => Number(s.replace(/−/g, "-"));
  const found = (id, pattern) => { const m = text(id).match(pattern); chk(`${id}: has ${pattern}`, m); return m ? m.slice(1) : null; };
  const near = (printed, x) => { const d = printed.split(".")[1]?.length ?? 0; return Math.abs(num(printed) - x) <= 0.5 * 10 ** -d + 1e-9; };
  const run = (rows, type, options) => A.networkMeta(A.networkArms(rows, type).studies, options);
  const at = (res, t) => res.treatments.indexOf(t);

  const ex = found("guide-network", /against C give (−[\d.]+) with SE ([\d.]+), and studies of B against C give (−[\d.]+) with SE ([\d.]+)\. Then A against B is (−[\d.]+) − \((−[\d.]+)\) = (−[\d.]+), with SE √\(([\d.]+)² \+ ([\d.]+)²\) = ([\d.]+)\./);
  if (ex) {
    const [ac, seAC, bc, seBC, first, second, ab, s1, s2, seAB] = ex, n = 2 / num(seAC) ** 2;      // two arms of this size with SD 1
    const arm = (study, treatment, mean) => ({ study, treatment, mean, sd: 1, n });
    const res = run([arm("1", "C", 0), arm("1", "A", num(ac)), arm("2", "C", 0), arm("2", "B", num(bc))], "MD");
    const cmp = (a, b) => A.networkComparison(res, at(res, a), at(res, b));
    chk("the example: the studies have these estimates and SEs", [first, ac, s1, s2].join() === [ac, ac, seAC, seBC].join() && second === bc && near(ac, cmp("A", "C").est) && near(seAC, cmp("A", "C").se) && near(bc, cmp("B", "C").est) && near(seBC, cmp("B", "C").se), `${cmp("A", "C").se} ${cmp("B", "C").se}`);
    chk("the example: the indirect comparison", near(ab, cmp("A", "B").est) && near(seAB, cmp("A", "B").se), `${cmp("A", "B").est} ${cmp("A", "B").se}`);

    const scores = found("guide-network-ranking", /= ([\d.]+), that of B ([\d.]+) and that of C ([\d.]+)\./);
    const terms = found("guide-network-ranking", /the P-score of A is \[Φ\(([\d.]+)\/([\d.]+)\) \+ Φ\(([\d.]+)\/([\d.]+)\)\]\/2/);
    if (scores && terms) {
      const ranking = A.networkRanking(res, true).ranking, score = t => ranking.find(r => r.treatment === at(res, t)).score;
      chk("the example: the P-scores", ["A", "B", "C"].every((t, i) => near(scores[i], score(t))), ["A", "B", "C"].map(score).join());
      chk("the example: the P-score of A as printed", near(scores[0], (normalCDF(terms[0] / terms[1]) + normalCDF(terms[2] / terms[3])) / 2));
      chk("the mean of the P-scores is 0.5", text("guide-network-ranking").includes("the mean over all treatments is 0.5") && Math.abs(ranking.reduce((sum, r) => sum + r.score, 0) / 3 - 0.5) < 1e-12);
    }
  }

  // Zero cells: what the text says is added, added by hand, must give the effects of the app
  const added = found("guide-network", /nobody or everybody with the event \(rates: no events\), ([\d.]+) is added to all arms of that study: to the numbers with and without the event, for rates to the events\./);
  if (added) for (const [type, size, zero] of [["OR", "n", [0, 6]], ["RR", "n", [0, 6]], ["RD", "n", [30, 6]], ["IRR", "time", [0, 6]]]) {
    const x = +added[0], rows = zero.map((events, i) => ({ study: "1", treatment: "AB"[i], events, [size]: 30 }));
    const [a, b] = A.networkArms(rows, type).studies[0].arms;
    const yi = ({ events }) => {
      const e = events + x, total = type === "IRR" ? 30 : 30 + 2 * x;
      return { OR: Math.log(e / (total - e)), RR: Math.log(e / total), RD: e / total, IRR: Math.log(e / total) }[type];
    };
    chk(`${type}: what is added for a zero`, Math.abs((b.yi - a.yi) - (yi(rows[1]) - yi(rows[0]))) < 1e-9, `${b.yi - a.yi}, by the text ${yi(rows[1]) - yi(rows[0])}`);
  }

  // Degrees of freedom
  const dfText = found("guide-network-results", /df = Σ\(arms − 1\) − \(treatments − 1\).*three studies with two arms each and three treatments give df = (\d+)/);
  // A network with a loop, a study with three arms and heterogeneity
  const row = (study, treatment, mean) => ({ study, treatment, mean, sd: 2, n: 40 });
  const rows = [row("1", "A", 1), row("1", "B", 3), row("2", "B", 2), row("2", "C", 2.5), row("3", "A", 0), row("3", "C", 2.6), row("4", "A", 1), row("4", "B", 1.2), row("4", "C", 4), row("5", "A", 2), row("5", "B", 3.9)];
  if (dfText) {
    const three = run(rows.slice(0, 6), "MD"), all = run(rows, "MD");
    chk("df of three studies with two arms", three.df === +dfText[0], three.df);
    chk("df = sum of (arms − 1) − (treatments − 1)", all.df === 6 - 2, all.df);
    chk("I² as printed", text("guide-network-results").includes("I² = τ²/(τ² + typical variance within studies)") && all.tau2 > 0 && all.I2 > 0, `${all.tau2} ${all.I2}`);
  }

  // Reported effects: the SE of a CI, when an SE and a CI differ too much, and when effects do not fit together
  const typed = (treat1, treat2, effect, rest) => ({ study: "1", treat1, treat2, effect, ...rest }), readHR = rows => A.networkContrasts(rows, "HR");
  const ciText = found("guide-network-results", /\(CI high − CI low\) \/ \(2 × 1\.96\), for ratios with the logarithms of the limits\. For example, a hazard ratio with a 95% CI from ([\d.]+) to ([\d.]+) has SE = \(ln ([\d.]+) − ln ([\d.]+)\) \/ 3\.92 = ([\d.]+)\./);
  if (ciText) {
    const [lo, hi, hi2, lo2, se] = ciText, one = readHR([typed("A", "B", 0.75, { ci_lo: +lo, ci_hi: +hi })]).rows[0];
    chk("the example: the SE of a CI", lo === lo2 && hi === hi2 && near(se, one.sei), one.sei);
  }
  const apart = [["guide-network", /the SE and the CI differ by more than (\d+)%/], ["net.data", /left out if the two differ by more than (\d+)%/]].map(([id, pattern]) => found(id, pattern)?.[0]);
  const withSE = se => readHR([typed("A", "B", 0.75, { ci_lo: 0.6, ci_hi: 0.9, se })]).leftOut.length, seCI = Math.log(0.9 / 0.6) / (2 * normalQuantile(0.975));
  for (const p of apart) chk("an SE that differs from its CI by more than the texts say", withSE(seCI / (1 + (p - 0.1) / 100)) === 0 && withSE(seCI / (1 + (+p + 0.1) / 100)) === 1, p);
  const fits = [["guide-network", /do not fit together by more than ([\d.]+) SE/], ["guide-network-results", /differs from the one that is used by more than ([\d.]+) SE/], ["net.studies", /differs from the one that is used by more than ([\d.]+) SE/]].map(([id, pattern]) => found(id, pattern)?.[0]);
  // A loop of three differences with SE 1 that is `gap` from fitting together: each of them differs by a third of that from the one that is used
  const loop = gap => A.networkContrasts([typed("A", "B", 1, { se: 1 }), typed("B", "C", 1, { se: 1 }), typed("A", "C", 2 + gap, { se: 1 })], "MD").misfits.length;
  for (const x of fits) chk("the misfit that is marked", loop(3 * x - 0.01) === 0 && loop(3 * x + 0.01) === 1, x);

  // Prediction interval, also with normal confidence intervals
  chk("the formula of the prediction interval", text("guide-network-results").includes("estimate ± t × √(SE² + τ²), with t from the t-distribution with the df of Q"));
  for (const ciMethod of ["normal", "t"]) {
    const res = run(rows, "MD", { ciMethod }), c = A.networkComparison(res, 0, 1), half = tCritical(res.df, 0.05) * Math.sqrt(c.se ** 2 + res.tau2);
    chk(`prediction interval with ${ciMethod} intervals`, res.tau2 > 0 && Math.abs(c.predLow - (c.est - half)) < 1e-9 && Math.abs(c.predHigh - (c.est + half)) < 1e-9, `${c.predLow} ${c.predHigh}`);
    const crit = ciMethod === "t" ? tCritical(res.df, 0.05) : normalQuantile(0.975);
    chk(`confidence interval, ${ciMethod}`, Math.abs(c.ciHigh - (c.est + crit * c.se)) < 1e-9, c.ciHigh);
  }
  const none_ = run(rows.slice(0, 4), "MD", { ciMethod: "t" }), c0 = A.networkComparison(none_, 0, 1);
  chk("df = 0: τ² is 0, no I², no prediction interval, normal intervals", none_.df === 0 && none_.tau2 === 0 && !isFinite(none_.I2) && !isFinite(c0.predLow) && Math.abs(c0.ciHigh - (c0.est + normalQuantile(0.975) * c0.se)) < 1e-9, `${none_.tau2} ${none_.I2} ${c0.predLow}`);

  // Back-calculation and the test, as printed
  // The funnel plot: the example, the formula of the test and its line, and the limits
  const funnelText = found("guide-network-funnel", /give mean differences of (−[\d.]+) \(SE ([\d.]+)\) and (−[\d.]+) \(SE ([\d.]+)\)\. With τ² = (\d) the direct estimate is (−[\d.]+), and the two points are at ([\d.]+) and (−[\d.]+)\./);
  if (funnelText) {
    const n = funnelText.map(num), two = [[n[0], n[1]], [n[2], n[3]]].map(([effect, se], i) => ({ study: String(i), treat1: "A", treat2: "P", effect, se }));
    const res = A.networkMeta(A.networkContrasts(two, "MD").studies), { points, comparisons } = A.networkFunnel(res, { reference: 1 });
    chk("the example of the funnel plot", res.tau2 === n[4] && Math.abs(comparisons[0].direct - n[5]) < 1e-9 && points.every((p, i) => Math.abs(p.x - n[6 + i]) < 1e-9), `${comparisons[0].direct} ${points.map(p => p.x)}`);
  }
  {
    const rows5 = [[1, 0.1], [1.3, 0.2], [0.6, 0.3], [1.9, 0.4], [1.2, 0.5]].map(([effect, se], i) => ({ study: String(i), treat1: "A", treat2: "P", effect, se }));
    const { points, test } = A.networkFunnel(A.networkMeta(A.networkContrasts(rows5, "MD").studies), { reference: 1 }), line = wls(points.map(p => [1, 1 / p.se]), points.map(p => p.x / p.se), points.map(() => 1));
    chk("the formula of the test of the funnel plot, and of its line", text("guide-network-funnel").includes("x / SE = intercept + slope · (1 / SE) + error") && text("guide-network-funnel").includes("x = slope + intercept · SE")
      && Math.abs(line.beta[0] - test.est) < 1e-9 && Math.abs(line.beta[1] - test.slope) < 1e-9, `${line.beta} ${test.est} ${test.slope}`);
    const few = k => A.networkFunnel(A.networkMeta(A.networkContrasts(rows5.slice(0, k), "MD").studies), { reference: 1 }).test.reason;
    chk("  none with fewer than 3 studies", text("guide-network-funnel").includes("if there are fewer than 3 studies") && few(2) === "few_studies" && few(3) === null, `${few(2)} ${few(3)}`);
  }
  chk("looks for 16 comparisons", text("guide-network-funnel").includes(`With more than ${NETWORK_FUNNEL_LOOKS} comparisons all look the same`));
  const back = topic("guide-network-inconsistency").body.match(/<pre>([\s\S]*?)<\/pre>/)?.[1];
  chk("the formulas of the indirect estimate", plain(back ?? "") === "Vi = 1 / (1/Vn − 1/Vd) di = Vi · (dn/Vn − dd/Vd)", plain(back ?? ""));
  chk("the formulas of the test and the share", text("guide-network-inconsistency").includes("z = (dd − di) / √(Vd + Vi)") && text("guide-network-inconsistency").includes("share direct is Vn/Vd"));
  for (const method of ["REML", "DL"]) {
    const res = run(rows, "MD", { method }), tested = A.networkInconsistency(res).comparisons.filter(c => !c.reason);
    chk(`${method}: the example has tests`, tested.length > 0);
    for (const c of tested) {
      const Vn = res.se[c.a][c.b] ** 2, Vd = c.seDirect ** 2, dn = res.est[c.a][c.b], Vi = 1 / (1 / Vn - 1 / Vd), di = Vi * (dn / Vn - c.direct / Vd);
      chk(`${method}: indirect estimate, test and share of ${c.a}-${c.b}`, Math.abs(c.indirect - di) < 1e-8 && Math.abs(c.seIndirect - Math.sqrt(Vi)) < 1e-8
        && Math.abs(c.stat - (c.direct - di) / Math.sqrt(Vd + Vi)) < 1e-8 && Math.abs(c.share - Vn / Vd) < 1e-8, `${c.indirect} ${di}, ${c.stat}, ${c.share} ${Vn / Vd}`);
    }
  }

  // The count of published meta-analyses
  for (const path of ["../../../README.md", "../../../docs/published-results.md"]) {
    const n = read(path).match(/(\d+) published meta-analyses/)?.[1];
    chk(`${path.slice(9)}: the number of published meta-analyses`, +n === PUBLISHED.length, `${n}, published.js has ${PUBLISHED.length}`);
  }
}

console.log(`\n${failed ? "FAILED" : "PASSED"} ${passed}/${passed + failed} tests of the help texts, the guide, About and README`);
process.exit(failed ? 1 : 0);
