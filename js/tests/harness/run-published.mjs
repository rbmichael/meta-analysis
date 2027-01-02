// =============================================================================
// run-published.mjs — does the app give the numbers printed in published meta-analyses?
//
//   node js/tests/harness/run-published.mjs             (also part of run_tests.mjs)
//
// Printed numbers: js/tests/published.js. Study data: js/tests/published_data.json, written by
// scripts/published.R. A result passes if it rounds to the printed number. Known differences
// must match an independent R value instead. If the study data are printed with few decimals
// (`rounded`), the app must match R and the printed number must be within the range the rounding allows.
// =============================================================================
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PUBLISHED } from "../published.js";
import { effectProfiles } from "../../core/profiles.js";
import { convertGroup } from "../../core/convert.js";
import { networkArms, networkContrasts, networkMeta, networkComparison, networkInconsistency, networkRanking, networkContributions, networkDesigns, meta, metaMH, metaPeto, glmm, meta3level, rvePooled, henmiCopas, profileLikTau2, vcalc, mvMeta, beggTest, eggerTest, petPeeseTest, tesTest, pCurve, pUniform, veveaHedges, selectionLogLik, continuousNLL, betaSelModel, halfNormalSelModel, negexpSelModel, bfgs, SELECTION_PRESETS } from "../../stats/analysis.js";
import { metaRegression, lsModel } from "../../stats/regression.js";
import { tCritical, chiSquareCDF, hedgesJ } from "../../core/utils.js";
import { trimFill } from "../../stats/trimfill.js";
import { robustTest } from "../../stats/robust.js";

const { exp } = Math;
const VW = { "moderate one-tailed": "moderate1", "severe one-tailed": "severe1", "moderate two-tailed": "moderate2", "severe two-tailed": "severe2" };

// A network meta-analysis as the two papers on netmeta ran it: DL for τ², normal intervals. Comparisons are asked for by the names of the treatments.
// read: networkArms() for arm data, networkContrasts() for reported effects
function network(rows, measure, smallIsGood, read = networkArms) {
  const table = read(rows, measure), res = networkMeta(table.studies, { method: "DL" }), inconsistency = networkInconsistency(res);
  const at = name => res.treatments.indexOf(name), { ranking } = networkRanking(res, smallIsGood);
  return {
    res, inconsistency,
    compare: (a, b) => networkComparison(res, at(a), at(b)),
    score: name => ranking.find(r => r.treatment === at(name))?.score,
    // The comparison a minus b of the direct and indirect evidence, which is kept with a and b in the order of the table
    split: (a, b) => {
      const i = at(a), j = at(b), c = inconsistency.comparisons.find(x => x.a === Math.min(i, j) && x.b === Math.max(i, j)), sign = i < j ? 1 : -1;
      return { k: c.k, share: c.share, direct: sign * c.direct, indirect: sign * c.indirect, diff: sign * c.diff, stat: sign * c.stat, pval: c.pval };
    },
    summary: () => ({
      "studies": res.k, "treatments": res.treatments.length, "designs": res.designs.length, "tau2": res.tau2, "tau": Math.sqrt(res.tau2), "I2": res.I2,
      "Q": res.Q, "Q df": res.df, "Q p": res.Qp,
      ...Object.fromEntries(["within", "between"].flatMap(k => [[`Q ${k}`, inconsistency[k].Q], [`Q ${k} df`, inconsistency[k].df], [`Q ${k} p`, inconsistency[k].p]])),
    }),
  };
}

// One function per publication; each returns the app's result for every name in published.js, or an array of such results, each with its own `from`, if the
// printed numbers are reached from more than one form of the data.
const ANALYSES = {
  nissen: s => {
    const mi = metaPeto(s("nissen_mi", "OR")), d = metaPeto(s("nissen_death", "OR"));
    return {
      "MI OR": exp(mi.FE), "MI lower": exp(mi.ciLow), "MI upper": exp(mi.ciHigh), "MI p": mi.pval,
      "death OR": exp(d.FE), "death lower": exp(d.ciLow), "death upper": exp(d.ciHigh), "death p": d.pval,
    };
  },
  hackshaw: s => {
    const m = meta(s("hackshaw", "HR"), "DL");
    return { "RR": exp(m.RE), "lower": exp(m.ciLow), "upper": exp(m.ciHigh) };
  },
  normand: s => {
    const rd = s("normand_rd", "RD"), md = s("normand_md", "MD");
    const f = meta(rd, "REML"), dl = meta(md, "DL"), re = meta(md, "REML");     // f: fixed-effect fields only
    return {
      "RD (points)": 100 * f.FE, "RD lower": 100 * (f.FE - 1.959964 * f.seFE), "RD upper": 100 * (f.FE + 1.959964 * f.seFE),
      "MD fixed": dl.FE, "SE MD fixed": dl.seFE, "MD fixed lower": dl.FE - 1.959964 * dl.seFE, "MD fixed upper": dl.FE + 1.959964 * dl.seFE, "MD Q": dl.Q,
      "MD DL": dl.RE, "MD DL lower": dl.ciLow, "MD DL upper": dl.ciHigh, "MD DL tau2": dl.tau2,
      "MD REML": re.RE, "SE MD REML": re.seRE, "MD REML lower": re.ciLow, "MD REML upper": re.ciHigh, "MD REML tau2": re.tau2,
    };
  },
  molloy: s => Object.fromEntries(["COR", "ZCOR"].flatMap(t => {               // the abstract does not say which was pooled
    const m = meta(s("molloy", t), "DL"), f = effectProfiles[t].transform;
    return [[`r (${t})`, f(m.RE)], [`lower (${t})`, f(m.ciLow)], [`upper (${t})`, f(m.ciHigh)]];
  })),
  stijnen: s => {
    const arm = (label, data, type) => {
      const m = meta(s(data, type), "REML");
      return { [label]: m.RE, [`SE ${label}`]: m.seRE, [`tau2 ${label}`]: m.tau2 };
    };
    const r = meta(s("stijnen_irr", "IRR"), "REML");
    const exact = (label, unit, group, data, type) => {                       // GLMM
      const m = glmm(s(data, type), type), f = effectProfiles[type].transform;
      return {
        [`GLMM ${label}${group}`]: m.RE, [`GLMM SE ${label}${group}`]: m.seRE, [`GLMM tau2 ${label}${group}`]: m.tau2, [`GLMM ${unit} tau${group}`]: Math.sqrt(m.tau2),
        [`GLMM ${unit}${group}`]: f(m.RE), [`GLMM ${unit} lower${group}`]: f(m.ciLow), [`GLMM ${unit} upper${group}`]: f(m.ciHigh),
      };
    };
    return {
      ...exact("logit", "risk", ", standard", "stijnen_ctl", "PLO"), ...exact("logit", "risk", ", treated", "stijnen_trt", "PLO"),
      ...exact("log OR", "OR", "", "stijnen_or", "OR"), ...exact("log IRR", "IRR", "", "stijnen_irr", "IRR"),
      ...exact("log rate", "rate", ", standard", "stijnen_rate_ctl", "IR"), ...exact("log rate", "rate", ", treated", "stijnen_rate_trt", "IR"),
      ...arm("logit, standard", "stijnen_ctl", "PLO"), ...arm("logit, treated", "stijnen_trt", "PLO"),
      ...arm("log rate, standard", "stijnen_rate_ctl", "IR"), ...arm("log rate, treated", "stijnen_rate_trt", "IR"),
      "log IRR": r.RE, "SE log IRR": r.seRE, "IRR tau": Math.sqrt(r.tau2), "IRR": exp(r.RE), "IRR lower": exp(r.ciLow), "IRR upper": exp(r.ciHigh),
    };
  },
  jackson: s => Object.fromEntries(["pneumonia", "diarrhoea", "otitis"].flatMap(o => {
    const m = glmm(s(`jackson_${o}`, "OR"), "OR");
    return [[`${o} log OR`, m.RE], [`${o} SE`, m.seRE], [`${o} tau2`, m.tau2]];
  })),
  bcg: s => {
    const d = s("bcg", "OR"), m = meta(d, "ML"), pl = meta(d, "ML", "PL");
    const g = metaRegression(d, [{ key: "ablat", type: "continuous" }], "ML");
    return {
      "fixed OR": exp(m.FE), "fixed lower": exp(m.FE - 1.959964 * m.seFE), "fixed upper": exp(m.FE + 1.959964 * m.seFE),
      "ML OR": exp(m.RE), "ML lower": exp(m.ciLow), "ML upper": exp(m.ciHigh), "ML tau2": m.tau2,
      "ML log OR": m.RE, "ML log lower": m.ciLow, "ML log upper": m.ciHigh,
      "profile lower": exp(pl.ciLow), "profile upper": exp(pl.ciHigh),
      "latitude intercept": g.beta[0], "SE intercept": g.se[0],
      "latitude slope": g.beta[1], "SE slope": g.se[1], "residual tau2": g.tau2,
    };
  },
  diuretics: s => {
    const d = s("diuretics", "OR"), q = meta(d, "DL").tauCI;
    const ml = profileLikTau2(d, { method: "ML" }), re = profileLikTau2(d, { method: "REML" });
    return {
      ...Object.fromEntries(["DL", "ML", "REML", "SJ"].map(e => [`tau2 ${e}`, meta(d, e).tau2])),
      "Q-profile lower": q[0], "Q-profile upper": q[1],
      "profile ML lower": ml.ciLow, "profile ML upper": ml.ciHigh,
      "profile REML lower": re.ciLow, "profile REML upper": re.ciHigh,
    };
  },
  lehmann: s => Object.fromEntries(["men", "women"].flatMap(g => {
    const m = meta(s(`lehmann_${g}`), "REML", "KH");
    return Object.entries({ d: m.RE, lower: m.ciLow, upper: m.ciHigh, p: m.pval, Q: m.Q, I2: m.I2, "I2 lower": m.I2CI[0], "I2 upper": m.I2CI[1] })
      .map(([k, v]) => [`${g} ${k}`, v]);
  })),
  henmi: s => {
    const d = s("henmi", "OR"), m = meta(d, "DL"), h = henmiCopas(d);
    return {
      "DL log OR": m.RE, "DL lower": m.ciLow, "DL upper": m.ciHigh, "DL tau2": m.tau2,
      "HC log OR": h.beta, "HC lower": h.ci[0], "HC upper": h.ci[1],
    };
  },
  assink: s => {
    const r = meta3level(s("assink"));
    return { "d": r.mu, "SE": r.se, "t": r.z, "variance between": r.tau2_between, "variance within": r.tau2_within, "Q": r.Q,
      "I2 within": r.I2_within, "I2 between": r.I2_between, "sampling variance (%)": 100 - r.I2_within - r.I2_between };
  },
  berkey: (_, rows) => {
    const d = rows("berkey").map(r => ({ ...r, vi: r.outcome_id === "PD" ? r.v1 : r.v2, y: r.year - 1983 }));
    // Each study has its own covariance (v2 of the PD row); vcalc() takes only one correlation.
    const V = vcalc(d, { rho: 0 });
    for (const b of V.blocks) b.matrix[0][1] = b.matrix[1][0] = b.rows.find(r => r.outcome_id === "PD").v2;
    const m = mvMeta(d, V, { struct: "UN", method: "ML", moderators: [{ key: "y", type: "continuous" }] });
    const { I2 } = mvMeta(d, V, { struct: "UN", method: "REML" });               // on metafor's website, without the moderator
    const at = name => m.betaNames.indexOf(name), PD = V.outcomeIds.indexOf("PD"), AL = V.outcomeIds.indexOf("AL");
    const coef = (label, name) => ({ [label]: m.beta[at(name)], [`SE ${label}`]: m.se[at(name)] });
    const eb = name => {                                                       // one outcome at a time, empirical Bayes
      const g = metaRegression(d.filter(r => r.outcome_id === name).map(r => ({ yi: r.yi, vi: r.vi, y: r.y })), [{ key: "y", type: "continuous" }], "EB");
      return { [`EB ${name}`]: g.beta[0], [`SE EB ${name}`]: g.se[0], [`EB ${name} year`]: g.beta[1], [`SE EB ${name} year`]: g.se[1], [`EB tau2 ${name}`]: g.tau2 };
    };
    return {
      ...eb("PD"), ...eb("AL"),
      ...coef("PD", "PD"), ...coef("AL", "AL"), ...coef("PD year", "PD:y"), ...coef("AL year", "AL:y"),
      "tau2 PD": m.Psi[PD][PD], "tau2 AL": m.Psi[AL][AL], "covariance": m.Psi[PD][AL], "I2 PD": I2[PD], "I2 AL": I2[AL],
    };
  },
  robumeta_hier: s => {
    const r = rvePooled(s("robumeta_hier"), { omega2: "MoM", moderators: ["followup_c", "followup_m", "binge"] });    // CR2, as with small = TRUE
    return { "omega2": r.omega2, "tau2": r.tau2, ...Object.fromEntries(r.coefs.flatMap(c => [[c.name, c.est],
      ...Object.entries({ SE: c.se, t: c.t, df: c.df, p: c.p, lower: c.ci[0], upper: c.ci[1] }).map(([k, v]) => [`${k} ${c.name}`, v])])) };
  },
  robumeta_corr: s => {
    const r = rvePooled(s("robumeta_corr"), { rho: 0.8 });
    return { "tau2": r.tau2, "estimate": r.est, "SE": r.se, "t": r.t, "df": r.df, "p": r.p, "lower": r.ci[0], "upper": r.ci[1],
      ...Object.fromEntries([0, 0.2, 0.4, 0.6, 0.8, 1].flatMap(rho => {
        const q = rvePooled(s("robumeta_corr"), { rho });
        return [[`estimate, rho ${rho}`, q.est], [`SE, rho ${rho}`, q.se], [`tau2, rho ${rho}`, q.tau2]];
      })) };
  },
  tipton: s => {
    const d = s("tipton"), opts = { rho: 0.8, moderators: ["personal", "perwhite", "wave_c", "wave_m"] };
    const mbbs = rvePooled(d, opts), htj = rvePooled(d, { ...opts, correction: "CR1" });
    return { "tau2": htj.tau2, ...Object.fromEntries(htj.coefs.flatMap((c, j) => {
      const m = mbbs.coefs[j];
      return [[c.name, c.est], [`SE ${c.name}`, c.se], [`ratio ${c.name}`, m.se / c.se], [`df ${c.name}`, m.df], [`p HTJ ${c.name}`, c.p], [`p MBBS ${c.name}`, m.p]];
    })) };
  },
  dropout: (s, rows) => {
    const out = {};
    const FACTORS = { "study design": "study_design", "outcome measure": "outcome", "evaluator independence": "evaluator_independence",
      "implementation quality": "implementation_quality", "program format": "program_site" };
    for (const [sample, name] of [["32 studies", "dropout_32"], ["152 studies", "dropout_152"]]) {
      const moderators = Object.keys(rows(name)[0]).filter(c => !["yi", "vi", "cluster"].includes(c));
      const { robustFit } = rvePooled(s(name), { omega2: "MoM", moderators });
      for (const [factor, prefix] of Object.entries(FACTORS)) {
        const t = robustTest(robustFit, moderators.flatMap((c, j) => c.startsWith(prefix) ? [robustFit.back[j + 1]] : []));   // + 1: the intercept
        Object.assign(out, { [`${sample}, ${factor} F`]: t.F, [`${sample}, ${factor} df`]: t.df2, [`${sample}, ${factor} p`]: t.p });
      }
    }
    return out;
  },
  hedges_reading: s => {
    const { tau2, coefs: [b0, b1] } = rvePooled(s("hedges_reading"), { rho: 0.8, moderators: ["phonics"], correction: "CR1" });
    return { tau2, "b0": b0.est, "SE b0": b0.se, "b1": b1.est, "SE b1": b1.se };
  },
  demir: s => {
    const m = meta(s("demir", "ABT"), "REML"), f = effectProfiles.ABT.transform;
    return { "alpha": f(m.RE), "lower": f(m.ciLow), "upper": f(m.ciHigh) };
  },
  michael: s => {
    const m = meta(s("michael", "MD"), "DL");
    return { "MD": m.RE, "lower": m.ciLow, "upper": m.ciHigh, "z": m.RE / m.seRE };
  },
  nrt: s => {
    const d = s("nrt"), { fat, peese } = petPeeseTest(d);
    return { "FAT slope": fat.slope, "FAT t": fat.slopeT, "PET": fat.intercept, "PET t": fat.interceptT, "PEESE": peese.intercept,
      "simple mean": d.reduce((a, x) => a + x.yi, 0) / d.length, "studies": d.length };
  },
  mccall: s => {
    const d = s("mccall", "ZCOR"), m = meta(d, "DL"), b = beggTest(d), { tanh } = Math;
    const r = (label, x) => ({ [`${label} z`]: x.FE, [`${label} r`]: tanh(x.FE), [`${label} lower`]: tanh(x.FE - 1.959964 * x.seFE), [`${label} upper`]: tanh(x.FE + 1.959964 * x.seFE) });
    const fill = e => {
      const { filled } = trimFill(d, "DL", e);
      return { [`${e} added`]: filled.length, ...r(e, meta([...d, ...filled], "DL")) };
    };
    return { ...r("fixed", m), "Q": m.Q, "Begg tau": b.tau, "Begg p": b.p, "TES chi2": tesTest(d, m).chi2, "significant": pUniform(d).k, ...fill("L0"), ...fill("R0") };
  },
  carter: s => {
    const all = s("carter"), out = {};
    for (const o of new Set(all.map(x => x.outcome))) {
      const d = all.filter(x => x.outcome === o), m = meta(d, "REML", "KH"), pp = petPeeseTest(d);
      const { filled } = trimFill(d, "REML", "L0"), t = filled.length ? meta([...d, ...filled], "REML") : m;   // as in the paper, a normal CI after filling
      Object.assign(out, Object.fromEntries(Object.entries({
        g: m.RE, lower: m.ciLow, upper: m.ciHigh, Q: m.Q, tau2: m.tau2, "tau2 lower": m.tauCI[0], "tau2 upper": m.tauCI[1], I2: m.I2,
        filled: filled.length, "filled g": t.RE, "filled lower": t.ciLow, "filled upper": t.ciHigh,
        PET: pp.fat.intercept, FAT: pp.fat.slope, PEESE: pp.peese.intercept,
      }).map(([k, v]) => [`${o} ${k}`, v])));
    }
    return out;
  },
  depletion: s => {
    const d = s("depletion"), m = meta(d, "DL"), t = tesTest(d, m);
    return { "fixed effect": m.FE, "tau2 (DL)": m.tau2, "excess (points)": 100 * (t.O - t.E) / t.k, "Z (PSST)": Math.sqrt(t.chi2) };
  },
  power_posing: s => {
    const r = pCurve(s("power_posing"));
    return {
      "significant": r.k, "p < .025": r.kHalf, "right-skew full z": r.rightSkewZ, "right-skew full p": r.rightSkewP,
      "right-skew half z": r.rightSkewHalfZ, "right-skew half p": r.rightSkewHalfP, "flatness z": r.flatnessZ, "flatness p": r.flatnessP,
    };
  },
  rabelo: s => {
    const d = s("rabelo"), m = meta(d, "DL"), u = pUniform(d);
    return {
      "fixed d": u.fe, "fixed lower": u.fe - 1.959964 * u.feSE, "fixed upper": u.fe + 1.959964 * u.feSE, "fixed z": u.fe / u.feSE, "random d": m.RE, "Q": m.Q,
      "estimate": u.estimate, "lower": u.ciLow, "upper": u.ciHigh, "effect z": u.Z_sig, "effect p": u.p_sig, "bias z": u.Z_bias,
    };
  },
  ratings: s => {
    const d = s("student_ratings", "ZCOR"), m = meta(d, "ML");
    const out = { "no selection": m.RE, "SE no selection": m.seRE, "tau2 no selection": m.tau2 };
    for (const [name, key] of Object.entries(VW)) {
      const p = SELECTION_PRESETS[key], r = veveaHedges(d, p.cuts, p.sides, p.omega, "auto");
      out[name] = r.mu; out[`tau2 ${name}`] = r.tau2;
    }
    return out;
  },
  teachers: s => {
    // The app has no selection model with a moderator or without τ². With one two-group moderator and
    // no τ² the model splits into one per group, so the app's likelihood is maximised for each group.
    const d = s("teachers"), out = {};
    const fit = (g, { cuts, sides, omega }) => bfgs(x => selectionLogLik([x[0], -40, ...omega.slice(1).map(Math.log)],
      g.map(r => r.yi), g.map(r => r.vi), cuts, sides), [0]).x[0];
    for (const [name, key] of [["none", null], ...Object.entries(VW)]) {
      const p = key ? SELECTION_PRESETS[key] : { cuts: [0.5, 1], sides: 1, omega: [1, 1] };
      const none = fit(d.filter(r => r.weeks <= 2), p), prior = fit(d.filter(r => r.weeks > 2), p);
      Object.assign(out, { [`${name}, intercept`]: none, [`${name}, no prior contact`]: none, [`${name}, difference`]: prior - none, [`${name}, prior contact`]: prior });
    }
    return out;
  },
  citkowicz: s => {
    const d = s("teachers"), m = meta(d, "ML"), best = betaSelModel(d, { sides: 1, direction: "positive" });
    // The likelihood has several maxima. The dissertation reports a lower one, reached here from a start near it.
    const nll = continuousNLL(d.map(r => r.yi), d.map(r => r.vi), 1, "beta");
    const o = bfgs(x => nll(x[0], exp(x[1]), [exp(x[2]), exp(x[3])]), [1, Math.log(0.3), Math.log(1.5), Math.log(1.5)]);
    return {
      "mean": m.RE, "tau2": m.tau2, "Q": m.Q, "df": m.df,
      "adjusted mean": o.x[0], "adjusted tau2": exp(o.x[1]), "a": exp(o.x[2]), "b": exp(o.x[3]), "LRT": 2 * (nll(m.RE, m.tau2, [1, 1]) - o.fval),
      "a, best fit": best.a, "b, best fit": best.b, "adjusted mean, best fit": best.mu, "LRT, best fit": best.LRT,
    };
  },
  francis: s => {
    const d = s("francis"), fixed = x => ({ FE: meta(x, "DL").FE, tau2: 0 }), t = tesTest(d, fixed(d));
    return { "pooled effect": t.theta, "exact p": t.p, "expected significant": t.E, "pooled effect, positive only": fixed(d.filter(r => r.yi >= 0)).FE };
  },
  preston: s => {
    const d = s("preston", "OR"), mh = metaMH(d, "OR");
    const fit = (name, f) => {
      const r = f(d, { sides: 1, direction: "negative" });
      return { [`${name} OR`]: exp(r.mu), [`${name} lower`]: exp(r.ci_mu[0]), [`${name} upper`]: exp(r.ci_mu[1]), [`${name} b`]: r.delta, [`${name} SE b`]: r.se_delta };
    };
    return {
      "MH OR": exp(mh.FE), "MH lower": exp(mh.ciLow), "MH upper": exp(mh.ciHigh), "Q": mh.Q, "df": mh.df,
      ...fit("half-normal", halfNormalSelModel), ...fit("neg. exponential", negexpSelModel),
    };
  },
  metafor: s => { const e = eggerTest(s("bcg", "RR")); return { "Egger t": e.t, "Egger df": e.df, "Egger p": e.p }; },
  stata: s => {
    const d = s("pupiliq"), e = eggerTest(d), g = metaRegression(d, [{ key: "se", type: "continuous" }], "REML"), half = tCritical(e.df, 0.05) * e.se;
    return {
      "Egger": e.intercept, "Egger SE": e.se, "Egger t": e.t, "Egger df": e.df, "Egger p": e.p, "Egger lower": e.intercept - half, "Egger upper": e.intercept + half,
      "limit": e.slope, "REML slope": g.beta[1], "REML SE": g.se[1], "REML z": g.beta[1] / g.se[1], "REML p": g.pval[1],
    };
  },
  bangert: s => {
    const d = s("bangert"), size = { key: "ni100", type: "continuous" }, subject = { key: "subject", type: "categorical" };
    const fit = (loc, scale, method = "REML", data = d) => lsModel(data, loc, scale, { method, ciMethod: "KH" });
    const MODELS = { "none": [[], []], "size": [[size], [size]], "subject": [[subject], [subject]], "both": [[size, subject], [size, subject]], "size/subject": [[size], [subject]] };
    const out = {};
    // Estimate, limits and p-value of coefficient j of the location or the scale part
    const coef = (label, f, part, j) => {
      const [est, ci, p] = part === "location" ? [f.beta, f.ci_beta, f.pval_beta] : [f.gamma, f.ci_gamma, f.pval_gamma];
      Object.assign(out, { [label]: est[j], [`${label} lower`]: ci[j][0], [`${label} upper`]: ci[j][1], [`${label} p`]: p[j] });
    };
    const coefs = (model, f, part, names) => names.forEach((name, j) => coef(`${model}: ${part} ${name}`, f, part, j));
    const test = (label, F, p) => Object.assign(out, { [label]: F, [`${label} p`]: p });
    for (const method of ["ML", "REML"])
      for (const [name, [loc, scale]] of Object.entries(MODELS)) {
        const f = fit(loc, scale, method);
        Object.assign(out, { [`${method} ${name} logLik`]: f.LL, [`${method} ${name} AIC`]: f.AIC, [`${method} ${name} BIC`]: f.BIC });
      }
    const none = fit(...MODELS.none), sized = fit(...MODELS.size), subj = fit(...MODELS.subject), both = fit(...MODELS.both), mixed = fit(...MODELS["size/subject"]);
    coefs("none", none, "location", ["intercept"]);
    coefs("none", none, "scale", ["intercept"]);
    Object.assign(out, { "none: scale intercept SE": none.se_gamma[0], "none: tau2": none.tau2_i[0], "none: tau2 lower": Math.exp(none.ci_gamma[0][0]), "none: tau2 upper": Math.exp(none.ci_gamma[0][1]) });
    coefs("size", sized, "location", ["intercept", "size"]);
    coefs("size", sized, "scale", ["intercept", "size"]);
    coefs("subject", subj, "location", ["math", "science", "social"]);
    // The mean of each group with its interval: the intercept when that group is the reference, i.e. first in the alphabet
    for (const group of ["Math", "Science", "Social"])
      coef(`subject: ${group.toLowerCase()}`, fit(...MODELS.subject, "REML", d.map(x => x.subject === group ? { ...x, subject: `0 ${group}` } : x)), "location", 0);
    test("subject: F location", subj.QM_loc, subj.QM_locP);
    for (const group of ["Math", "Science", "Social"]) out[`subject: tau2 ${group.toLowerCase()}`] = subj.tau2_i[subj.studiesUsed.findIndex(x => x.subject === group)];
    coefs("both", both, "location", ["intercept", "size", "science", "social"]);
    coefs("both", both, "scale", ["intercept", "size", "science", "social"]);
    test("both: F location", both.QM_loc, both.QM_locP);
    test("both: F scale", both.QM_scale, both.QM_scaleP);
    for (const [part, tests] of [["location", both.locModTests], ["scale", both.scaleModTests]]) {
      const t = tests.find(x => x.name === "subject");
      test(`both: F ${part} subject`, t.QM, t.QMp);
    }
    coefs("size/subject", mixed, "location", ["intercept", "size"]);
    coefs("size/subject", mixed, "scale", ["intercept", "science", "social"]);
    const X2 = 2 * (out["ML both logLik"] - out["ML size/subject logLik"]);
    return { ...out, "LRT": X2, "LRT p": 1 - chiSquareCDF(X2, 3) };
  },
  shi: (_, rows) => {
    const out = {}, used = [], round = x => Math.round(100 * Math.log(x)) / 100;
    for (const r of rows("shi")) {
      const groups = [1, 2].map(k => {
        const five = { q1: r[`q1_${k}`], med: r[`med_${k}`], q3: r[`q3_${k}`], n: r[`n${k}`] }, at = `${r.study} ${k}`;
        const original = convertGroup(five).skew, log = convertGroup({ ...five, dist: "lognormal" }).skew;
        const rounded = convertGroup({ q1: round(five.q1), med: round(five.med), q3: round(five.q3), n: five.n }).skew;
        Object.assign(out, { [`T2 ${at}`]: original.t, [`crit ${at}`]: original.crit, [`reject ${at}`]: +original.significant,
          [`log T2 ${at}`]: log.t, [`log reject ${at}`]: +log.significant, [`rounded log T2 ${at}`]: rounded.t });
        // Fig. 7b: Chen and Du log-normal, Zhou normal. Only Chen's survivors need "estimate anyway"
        const x = convertGroup({ ...five, dist: r.study === "Zhou" ? "normal" : "lognormal", anyway: at === "Chen 2" });
        Object.assign(out, { [`mean ${at}`]: x.mean, [`SD ${at}`]: x.sd });
        return x;
      });
      if (r.study === "Wang") continue;
      const [a, b] = groups, e = effectProfiles.SMD.compute({ m1: a.mean, sd1: a.sd, n1: r.n1, m2: b.mean, sd2: b.sd, n2: r.n2 });
      used.push({ ...e, se: Math.sqrt(e.vi), w: 1 / e.vi });
      Object.assign(out, { [`SMD ${r.study}`]: e.yi, [`${r.study} lower`]: e.yi - 1.959964 * Math.sqrt(e.vi), [`${r.study} upper`]: e.yi + 1.959964 * Math.sqrt(e.vi) });
    }
    const m = meta(used, "DL");
    return { ...out, "random": m.RE, "random lower": m.ciLow, "random upper": m.ciHigh, "tau2": m.tau2, "I2": m.I2, "Q p": 1 - chiSquareCDF(m.Q, m.df),
      "fixed": m.FE, "fixed lower": m.FE - 1.959964 * m.seFE, "fixed upper": m.FE + 1.959964 * m.seFE };
  },
  luo: (_, rows) => {
    // Every median study is estimated anyway, as in the paper (studies 1 and 2 are significantly skewed)
    const median = rows("luo_median").map(r => ({ n1: r.n1, n2: r.n2, groups: [1, 2].map(k =>
      convertGroup({ min: r[`min${k}`], med: r[`med${k}`], max: r[`max${k}`], n: r[`n${k}`], anyway: true })) }));
    const reported = rows("luo_reported").map(r => ({ n1: r.n1, n2: r.n2, groups: [1, 2].map(k => ({ mean: r[`m${k}`], sd: r[`sd${k}`] })) }));
    const range = rows("luo_range").map(r => ({ n1: r.n1, n2: r.n2, groups: [1, 2].map(k =>
      convertGroup({ mean: r[`m${k}`], min: r[`min${k}`], max: r[`max${k}`], n: r[`n${k}`] })) }));
    // The app gives Hedges' g = J·d
    const names = ["d 1", "d 2", "d 3", "d 4", "d 5", "d 7"];
    return Object.fromEntries([...median, ...reported, ...range].map(({ n1, n2, groups: [a, b] }, i) =>
      [names[i], effectProfiles.SMD.compute({ m1: a.mean, sd1: a.sd, n1, m2: b.mean, sd2: b.sd, n2 }).yi / hedgesJ(n1 + n2 - 2)]));
  },
  holgado: s => {
    const d = s("holgado"), m = meta(d, "REML"), g = metaRegression(d, [{ key: "se", type: "continuous" }], "REML");
    const v = veveaHedges(d, [0.025, 1], 1, null, "negative");                 // weightr's default: one step, one-sided
    return {
      "d": m.RE, "lower": m.ciLow, "upper": m.ciHigh, "Q": m.Q, "I2": m.I2,
      "Egger intercept": g.beta[0], "SE Egger intercept": g.se[0], "z Egger intercept": g.beta[0] / g.se[0], "p Egger intercept": g.pval[0],
      "Egger slope": g.beta[1], "SE Egger slope": g.se[1], "z Egger slope": g.beta[1] / g.se[1],
      "selection d": v.mu, "selection lower": v.ci_mu[0], "selection upper": v.ci_mu[1], "selection LRT": v.LRT, "selection LRT p": v.LRTp,
    };
  },
  senn: (_, rows) => [["arm data", "senn", networkArms], ["reported effects", "senn_effects", networkContrasts]].map(([from, data, read]) => {
    // The names in Table 2 of the paper
    const short = { acar: "acarbose", benf: "benfluorex", metf: "metformin", migl: "miglitol", piog: "pioglitazone", plac: "placebo", rosi: "rosiglitazone", sita: "sitagliptin", sulf: "sulfonylurea", vild: "vildagliptin" };
    const n = network(rows(data), "MD", true, read), treatments = Object.values(short).filter(t => t !== "placebo");
    const out = { from, "studies": n.res.k, "treatments": n.res.treatments.length, "tau2": n.res.tau2, ...Object.fromEntries([...treatments, "placebo"].map(t => [`P ${t}`, n.score(t)])) };
    for (const t of treatments) { const c = n.compare(t, "placebo"); Object.assign(out, { [t]: c.est, [`${t} lower`]: c.ciLow, [`${t} upper`]: c.ciHigh }); }
    // Table 2: one minus the one-sided p-value for "a is better than b", a small value being better
    for (const [a, first] of Object.entries(short)) for (const [b, second] of Object.entries(short)) if (a !== b) {
      const c = n.compare(first, second);
      out[`P ${a} > ${b}`] = c.est <= 0 ? 1 - c.pval / 2 : c.pval / 2;
    }
    return out;
  }),
  stowe: (_, rows) => {
    const n = network(rows("stowe"), "MD", true), { res, inconsistency: inc } = n, name = { DA: "Dopamine Agonist", placebo: "Placebo" }, of = x => name[x] ?? x;
    const out = { ...n.summary(), "comparisons with a test": inc.comparisons.filter(c => !c.reason).length };
    for (const t of ["COMTI", "DA", "MAOBI"]) {
      const c = n.compare(of(t), "Placebo");
      Object.assign(out, { [t]: c.est, [`${t} lower`]: c.ciLow, [`${t} upper`]: c.ciHigh, [`${t} z`]: c.stat });
    }
    for (const [a, b] of [["COMTI", "DA"], ["COMTI", "MAOBI"], ["DA", "MAOBI"]]) {
      const c = n.compare(of(a), of(b));
      Object.assign(out, { [`${a} vs ${b}`]: c.est, [`${a} vs ${b} lower`]: c.ciLow, [`${a} vs ${b} upper`]: c.ciHigh });
    }
    for (const [a, b] of [["COMTI", "DA"], ["COMTI", "MAOBI"], ["COMTI", "placebo"], ["DA", "MAOBI"], ["DA", "placebo"], ["MAOBI", "placebo"]]) {
      const s = n.split(of(a), of(b)), at = `${a} vs ${b}`;
      Object.assign(out, { [`${at} studies`]: s.k, [`share ${at}`]: s.share, [`direct ${at}`]: s.direct, [`indirect ${at}`]: s.indirect, [`diff ${at}`]: s.diff, [`z ${at}`]: s.stat, [`p ${at}`]: s.pval });
    }
    return { ...out, "Q random": inc.random.Q, "Q random df": inc.random.df, "Q random p": inc.random.p, "tau2 within": inc.random.tau2, "tau within": Math.sqrt(inc.random.tau2),
      ...Object.fromEntries(["DA", "MAOBI", "COMTI", "placebo"].map(t => [`P ${t}`, n.score(of(t))])) };
  },
  baker: (_, rows) => {
    const n = network(rows("baker"), "OR", true), out = n.summary();
    for (const t of n.res.treatments.filter(t => t !== "Placebo")) {
      const c = n.compare(t, "Placebo");
      Object.assign(out, { [t]: exp(c.est), [`${t} lower`]: exp(c.ciLow), [`${t} upper`]: exp(c.ciHigh), [`${t} z`]: c.stat, [`${t} p`]: c.pval, [`P ${t}`]: n.score(t) });
    }
    return { ...out, "P placebo": n.score("Placebo") };
  },
  riley: (_, rows) => {
    const res = networkMeta(networkArms(rows("riley"), "OR").studies, { method: "REML" }), { studies, share } = networkContributions(res), at = name => res.treatments.indexOf(name), out = { "tau2": res.tau2 };
    for (const t of res.treatments.filter(t => t !== "A")) {
      const c = networkComparison(res, at(t), at("A"));
      Object.assign(out, { [t]: c.est, [`SE ${t}`]: c.se, ...Object.fromEntries(studies.map((name, i) => [`${name} ${t}`, 100 * share[at(t)][at("A")][i]])) });
    }
    return out;
  },
  krahn: (_, rows) => {
    const { res, summary } = network(rows("senn"), "MD", true), out = summary(), { designs } = networkDesigns(res);
    for (const [label, ...names] of [["plac:benf", "placebo", "benfluorex"], ["plac:metf", "placebo", "metformin"], ["plac:migl", "placebo", "miglitol"], ["plac:rosi", "placebo", "rosiglitazone"], ["metf:rosi", "metformin", "rosiglitazone"]]) {
      const { k, within } = designs.find(d => d.treatments.length === 2 && names.every(name => d.treatments.includes(res.treatments.indexOf(name))));
      Object.assign(out, { [`studies ${label}`]: k, [`Q ${label}`]: within.Q, [`df ${label}`]: within.df, [`p ${label}`]: within.p });
    }
    return out;
  },
};

// Same number once rounded to the decimals printed (the tiny margin is for floating point only)
const decimals = s => (s.split(".")[1] ?? "").length;
export const rounds = (x, s) => Number.isFinite(x) && Math.abs(x - Number(s)) <= 0.5 * 10 ** -decimals(s) + 1e-9;

export function runPublished(log = console.log) {
  const { data, independent, ranges } = JSON.parse(readFileSync(new URL("../published_data.json", import.meta.url), "utf8"));
  const rows = name => {
    const cols = Object.entries(data[name]);
    return cols[0][1].map((_, i) => Object.fromEntries(cols.map(([k, v]) => [k, v[i]])));
  };
  const studies = (name, type = "GENERIC") => rows(name).map(r => {
    const e = effectProfiles[type].compute(r), s = { ...r, ...e, se: Math.sqrt(e.vi), w: 1 / e.vi };
    if ("cluster" in r) s.cluster = String(r.cluster);
    return s;
  });

  let pass = 0, fail = 0;
  for (const p of PUBLISHED) {
    const runs = [ANALYSES[p.id](studies, rows)].flat(), bad = [], differ = [];
    for (const got of runs) {
      const from = got.from ? `${got.from}, ` : "";
      for (const [what, s] of Object.entries(p.printed))
        if (p.rounded) {
          const [r, lo, hi] = ranges[p.id][what], half = 0.5 * 10 ** -decimals(s) + 1e-9;
          if (!(Math.abs(got[what] - r) <= 1e-4 * Math.max(1, Math.abs(r)))) bad.push(`${from}${what}: app ${got[what]}, independent R value ${r}`);
          if (!(Number(s) >= lo - half && Number(s) <= hi + half)) bad.push(`${from}${what}: printed ${s}, possible ${lo} to ${hi}`);
        } else if (!rounds(got[what], s)) bad.push(`${from}${what}: app ${got[what]}, printed ${s}`);
      for (const [what, { printed, key }] of Object.entries(p.differs ?? {})) {
        const x = got[what], r = independent[p.id][key];
        if (!(Math.abs(x - r) <= 1e-4 * Math.abs(r))) bad.push(`${from}${what}: app ${x}, independent R value ${r}`);
        else if (rounds(x, printed)) bad.push(`${from}${what}: now rounds to the printed ${printed}; move it from differs to printed`);
        else differ.push(`${what} ${x.toFixed(decimals(printed))} (printed ${printed})`);
      }
    }
    if (bad.length) fail++; else pass++;
    const n = Object.keys(p.printed).length, forms = runs.length > 1 ? `, from ${runs.map(r => r.from).join(" and from ")}` : "";
    log(`  ${bad.length ? "❌" : "✅"} ${p.source}: ${n} printed numbers checked${forms}${p.rounded ? " (rounded study data)" : ""} [${p.covers}]`);
    if (differ.length) log(`       known difference: ${differ.join(", ")}; ${p.note}`);
    bad.forEach(b => log(`       ${b}`));
  }
  log(`\nPASSED ${pass}/${pass + fail} published meta-analyses`);
  return { pass, fail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(runPublished().fail ? 1 : 0);
