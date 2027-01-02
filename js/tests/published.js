// =============================================================================
// published.js — results reported by published meta-analyses
//
// Numbers are strings, copied with the decimals shown by the source: the app passes if its
// result rounds to the same number. Compared by js/tests/harness/run-published.mjs.
// Details and explanations: docs/published-results.md
//
//   url       the paper; every number was read in the paper or its abstract
//   rounded   the study data are printed with few decimals, so the results cannot be reproduced to the digit.
//             The app must equal R, and the printed number must be possible given the rounding
//   differs   printed numbers the app does not reproduce, with the reason. The app must match
//             the independent R value (scripts/published.R) instead.
//
// RULE: never add a number computed by the app or by R here.
// =============================================================================

// A typed table with a treatment per row and column, "-" on the diagonal: { "P acar > benf": "0.62", ... }
function matrixOf(names, table) {
  const columns = names.split(" "), out = {};
  for (const line of table.trim().split("\n")) {
    const [row, ...values] = line.trim().split(/\s+/);
    values.forEach((v, i) => { if (v !== "-") out[`P ${row} > ${columns[i]}`] = v; });
  }
  return out;
}

// A typed table with a study per row: { "Study 1 B": "81.14", ... }. A weight printed as 0 is one that rounds to 0.00, like all others with two decimals
function weightsOf(names, table) {
  const columns = names.split(" "), out = {};
  for (const line of table.trim().split("\n")) {
    const [study, ...values] = line.trim().split(/\s+/);
    values.forEach((v, i) => { if (v !== "*") out[`Study ${study} ${columns[i]}`] = v === "0" ? "0.00" : v; });
  }
  return out;
}

export const PUBLISHED = [
  {
    id: "nissen", covers: "OR, Peto, rare events",
    source: "Nissen & Wolski 2007, N Engl J Med 356:2457", where: "abstract",
    url: "https://doi.org/10.1056/NEJMoa072761",
    printed: {
      "MI OR": "1.43", "MI lower": "1.03", "MI upper": "1.98", "MI p": "0.03",
      "death OR": "1.64", "death lower": "0.98", "death upper": "2.74", "death p": "0.06",
    },
  },
  {
    id: "hackshaw", covers: "ratio with CI (HR type), DL",
    source: "Hackshaw, Law & Wald 1997, BMJ 315:980", where: "abstract",
    url: "https://doi.org/10.1136/bmj.315.7114.980",
    printed: { "RR": "1.24", "lower": "1.13", "upper": "1.36" },
  },
  {
    id: "normand", covers: "RD (fixed), MD (fixed, DL and REML)",
    source: "Normand 1999, Stat Med 18:321", where: "Tables VII, VIII and X, pp. 355-356",
    url: "https://doi.org/10.1002/(SICI)1097-0258(19990215)18:3%3C321::AID-SIM28%3E3.0.CO;2-P",
    printed: {
      "RD (points)": "2.94", "RD lower": "0.4", "RD upper": "5.5",
      "MD fixed": "-3.494", "SE MD fixed": "0.78", "MD fixed lower": "-5", "MD Q": "241.059",
      "MD DL": "-14", "MD DL lower": "-24", "MD DL upper": "-4", "MD DL tau2": "219",
      "MD REML": "-15.12", "SE MD REML": "8.954", "MD REML upper": "2", "MD REML tau2": "685",
    },
    differs: { "MD fixed upper": { printed: "-1", key: "feUp" }, "MD REML lower": { printed: "-32", key: "reLo" } },
    note: "the limits are -1.96 and -32.67, cut off instead of rounded",
  },
  {
    id: "molloy", covers: "COR and ZCOR, DL",
    source: "Molloy, O'Carroll & Ferguson 2014, Ann Behav Med 47:92", where: "abstract",
    url: "https://doi.org/10.1007/s12160-013-9524-4",
    printed: {
      "r (COR)": "0.15", "lower (COR)": "0.09", "upper (COR)": "0.21",
      "r (ZCOR)": "0.15", "lower (ZCOR)": "0.09", "upper (ZCOR)": "0.21",
    },
  },
  {
    id: "stijnen", covers: "PLO, IR, IRR, REML, zero events; GLMM for PLO, OR, IR, IRR",
    source: "Stijnen, Hamza & Ozdemir 2010, Stat Med 29:3046", where: "Tables II, III, VII and VIII",
    url: "https://doi.org/10.1002/sim.4040",
    printed: {
      "logit, standard": "-3.30", "SE logit, standard": "0.24", "tau2 logit, standard": "0.663",
      "logit, treated": "-4.26", "SE logit, treated": "0.26", "tau2 logit, treated": "0.393",
      "log rate, standard": "1.468", "SE log rate, standard": "0.243", "tau2 log rate, standard": "0.370",
      "log rate, treated": "0.981", "SE log rate, treated": "0.326", "tau2 log rate, treated": "0.639",
      "log IRR": "-0.396", "IRR": "0.67", "IRR lower": "0.43", "IRR tau": "0.31",
      // GLMM: "BN" in Tables II and VIII, "HN" in Table III, "PN" in Table VII
      "GLMM logit, standard": "-3.50", "GLMM SE logit, standard": "0.26", "GLMM tau2 logit, standard": "0.81",
      "GLMM risk, standard": "0.029", "GLMM risk lower, standard": "0.018", "GLMM risk upper, standard": "0.048",
      "GLMM logit, treated": "-4.81", "GLMM SE logit, treated": "0.36", "GLMM tau2 logit, treated": "0.83",
      "GLMM risk, treated": "0.008", "GLMM risk lower, treated": "0.004", "GLMM risk upper, treated": "0.016",
      "GLMM log OR": "-1.353", "GLMM SE log OR": "0.351", "GLMM OR lower": "0.13", "GLMM OR upper": "0.51", "GLMM OR tau": "0.83",
      "GLMM log rate, standard": "1.401", "GLMM SE log rate, standard": "0.231",
      "GLMM rate, standard": "4.06", "GLMM rate lower, standard": "2.58", "GLMM rate upper, standard": "6.38",
      "GLMM SE log rate, treated": "0.330", "GLMM tau2 log rate, treated": "0.654", "GLMM rate, treated": "2.34", "GLMM rate upper, treated": "4.47",
      "GLMM log IRR": "-0.476", "GLMM SE log IRR": "0.238", "GLMM IRR": "0.62", "GLMM IRR lower": "0.39", "GLMM IRR upper": "0.99", "GLMM IRR tau": "0.35",
    },
    differs: {
      "SE log IRR": { printed: "0.223", key: "se" }, "IRR upper": { printed: "1.04", key: "upper" },
      "GLMM OR": { printed: "0.25", key: "or" }, "GLMM tau2 log rate, standard": { printed: "0.316", key: "tau2" },
      "GLMM log rate, treated": { printed: "0.850", key: "rate" }, "GLMM rate lower, treated": { printed: "1.23", key: "rateLo" },
    },
    note: "metafor gives the app's values; the OR (0.258) and τ² (0.3165) were probably cut off, the other causes are unknown",
  },
  {
    id: "jackson", covers: "GLMM for OR, few events, no events in one study",
    source: "Jackson et al. 2018, Stat Med 37:1059 (antibiotics for children with measles)", where: "Table 4, model 7",
    url: "https://doi.org/10.1002/sim.7588",
    printed: {
      "pneumonia log OR": "-1.143", "pneumonia SE": "0.888",
      "diarrhoea log OR": "-0.635", "diarrhoea SE": "0.416", "diarrhoea tau2": "0.099",
      "otitis SE": "0.395",
    },
    differs: {
      "pneumonia tau2": { printed: "4.341", key: "tau2" },
      "otitis log OR": { printed: "-0.793", key: "est" }, "otitis tau2": { printed: "0.001", key: "zero" },
    },
    note: "metafor gives the app's values; pneumonia: τ² is 4.3416, cut off; otitis: the authors loosened the optimizer's tolerance to 1e-4, and the likelihood is higher at the app's values",
  },
  {
    id: "bcg", covers: "OR, ML, profile likelihood CI, meta-regression",
    source: "van Houwelingen, Arends & Stijnen 2002, Stat Med 21:589", where: "pp. 595–598 and 608",
    url: "https://doi.org/10.1002/sim.1040",
    printed: {
      "fixed OR": "0.647", "fixed lower": "0.595", 
      "ML OR": "0.476", "ML lower": "0.336", "ML upper": "0.675", "ML tau2": "0.302",
      "ML log OR": "-0.742", "ML log lower": "-1.091", "ML log upper": "-0.393",
      // the SAS output has 0.37108745 and 0.10596655; metafor with strict convergence and the app give 0.37107 and 0.10597
      "latitude intercept": "0.3711", "SE intercept": "0.1060",
      "latitude slope": "-0.0327", "SE slope": "0.0034", "residual tau2": "0.0040",
    },
    differs: {
      "fixed upper": { printed: "0.703", key: "feUp" },
      "profile lower": { printed: "0.323", key: "plLo" },
      "profile upper": { printed: "0.691", key: "plHi" },
    },
    note: "0.703 was calculated from the rounded log limit; the printed profile limits are slightly off the 95% cut-off; direct optimisation agrees with the app",
  },
  {
    id: "diuretics", covers: "τ² estimators, Q-profile and profile likelihood CIs",
    source: "Viechtbauer 2007, Stat Med 26:37", where: "Table II and pp. 48-49",
    url: "https://doi.org/10.1002/sim.2514",
    printed: {
      "tau2 DL": "0.23", "tau2 ML": "0.24", "tau2 REML": "0.30", "tau2 SJ": "0.46",
      "Q-profile lower": "0.07", "Q-profile upper": "2.20",
      "profile ML lower": "0.03", "profile ML upper": "1.13",
      "profile REML lower": "0.04", "profile REML upper": "1.47",
    },
  },
  {
    id: "lehmann", covers: "REML with Knapp-Hartung, CI for I²",
    source: "Lehmann, Elliot & Calin-Jageman 2018, Evol Psychol 16(4)", where: "abstract",
    url: "https://doi.org/10.1177/1474704918802412",
    printed: {
      "men d": "0.26", "men lower": "0.12", "men upper": "0.40", "men p": "0.0004",
      "men Q": "172.5", "men I2": "89", "men I2 lower": "82", "men I2 upper": "94",
      "women d": "0.13", "women lower": "0.01", "women upper": "0.25", "women p": "0.03",
      "women Q": "73.0", "women I2": "53", "women I2 lower": "33", "women I2 upper": "80",
    },
  },
  {
    id: "henmi", covers: "OR, DL, Henmi-Copas CI",
    source: "Henmi & Copas 2010, Stat Med 29:2969", where: "p. 2978",
    url: "https://doi.org/10.1002/sim.4029",
    printed: {
      "DL log OR": "-0.68", "DL upper": "-0.29", "DL tau2": "0.33",
      "HC lower": "-1.00", "HC upper": "-0.03",
    },
    differs: { "DL lower": { printed: "-1.06", key: "lower" } },
    note: "the limit is -1.066, cut off instead of rounded",
  },
  {
    id: "assink", covers: "three-level model, REML",
    source: "Assink & Wibbelink 2016, Quant Methods Psychol 12:154", where: "overall model output, p. 160; Output 4 (I2), p. 164",
    url: "https://doi.org/10.20982/tqmp.12.3.p154",
    printed: { "d": "0.427", "SE": "0.118", "t": "3.604", "variance between": "0.188", "variance within": "0.112", "sampling variance (%)": "6.94" },
    differs: { "Q": { printed: "808.848", key: "Q" }, "I2 within": { printed: "34.75388", key: "I2within" }, "I2 between": { printed: "58.30339", key: "I2between" } },
    note: "the metadat copy of the data gives a slightly different Q and I2 in metafor too, probably from rounding",
  },
  {
    id: "berkey", covers: "multivariate, ML, unstructured, moderator, I² per outcome; meta-regression, EB",
    source: "Berkey et al. 1998, Stat Med 17:2537", where: "Table II; I2 per outcome: metafor's website, I^2 for Multilevel and Multivariate Models",
    url: "https://doi.org/10.1002/(SICI)1097-0258(19981130)17:22%3C2537::AID-SIM953%3E3.0.CO;2-C",
    printed: {
      "PD": "0.348", "SE PD": "0.052", "AL": "-0.335", "SE AL": "0.079",
      "PD year": "0.001", "SE PD year": "0.015", "AL year": "-0.011", "SE AL year": "0.024",
      "tau2 PD": "0.008", "tau2 AL": "0.025", "covariance": "0.009",
      "EB PD": "0.363", "SE EB PD": "0.073", "EB PD year": "0.005", "SE EB PD year": "0.022", "EB tau2 PD": "0.020",
      "EB AL": "-0.340", "SE EB AL": "0.092", "EB AL year": "-0.014", "SE EB AL year": "0.028", "EB tau2 AL": "0.036",
      "I2 AL": "94.8571", "I2 PD": "75.1876",
    },
  },
  {
    id: "robumeta_hier", covers: "robust variance, hierarchical weights, moderators",
    source: "Fisher & Tipton 2015, arXiv:1503.02220", where: "section 6.7",
    url: "https://arxiv.org/abs/1503.02220",
    printed: {
      "omega2": "0.1650524", "tau2": "0.02479249", "intercept": "-0.154226",
      "followup_c": "-0.000162", "followup_m": "0.003467", "binge": "0.666645",
      "SE intercept": "0.147671", "t intercept": "-1.044", "df intercept": "6.07", "p intercept": "0.3361", "lower intercept": "-0.51461", "upper intercept": "0.20615",
      "SE followup_c": "0.000695", "t followup_c": "-0.233", "df followup_c": "1.30", "p followup_c": "0.8470", "lower followup_c": "-0.00534", "upper followup_c": "0.00502",
      "SE followup_m": "0.002320", "t followup_m": "1.495", "df followup_m": "3.28", "p followup_m": "0.2243", "lower followup_m": "-0.00357", "upper followup_m": "0.01050",
      "SE binge": "0.115623", "t binge": "5.766", "df binge": "4.33", "p binge": "0.0035", "lower binge": "0.35514", "upper binge": "0.97815",
    },
  },
  {
    id: "robumeta_corr", covers: "robust variance, correlated effects, CR2 with Satterthwaite df",
    source: "Fisher & Tipton 2015, arXiv:1503.02220 (data of Oswald et al. 2013)", where: "sections 6.2, 6.3",
    url: "https://arxiv.org/abs/1503.02220",
    printed: { "tau2": "0.1849812", "estimate": "0.277", "SE": "0.181", "t": "1.53", "df": "7.84", "p": "0.164", "lower": "-0.141", "upper": "0.695",
      "estimate, rho 0": "0.277", "estimate, rho 0.2": "0.277", "estimate, rho 0.4": "0.277", "estimate, rho 0.6": "0.277", "estimate, rho 0.8": "0.277", "estimate, rho 1": "0.277",
      "SE, rho 0": "0.181", "SE, rho 0.2": "0.181", "SE, rho 0.4": "0.181", "SE, rho 0.6": "0.181", "SE, rho 0.8": "0.181", "SE, rho 1": "0.181",
      "tau2, rho 0": "0.184", "tau2, rho 0.2": "0.184", "tau2, rho 0.4": "0.184", "tau2, rho 0.6": "0.185", "tau2, rho 0.8": "0.185", "tau2, rho 1": "0.185",
    },
  },
  {
    // HTJ: the estimator of Hedges et al. with the factor m/(m − p) and m − p df (CR1 in the app). MBBS: CR2 with Satterthwaite df
    id: "tipton", covers: "robust variance, correlated effects, meta-regression, CR1 and CR2",
    source: "Tipton 2015, Psychol Methods 20:375 (brief alcohol interventions)", where: "Table 6",
    url: "https://doi.org/10.1037/met0000011",
    printed: {
      "tau2": "0.023",
      "personal": "0.177", "perwhite": "-0.950", "wave_c": "-0.060", "wave_m": "0.067",
      "SE intercept": "0.320", "SE personal": "0.104", "SE perwhite": "0.389", "SE wave_c": "0.025", "SE wave_m": "0.106",
      "ratio perwhite": "1.051",
      "df intercept": "8.8", "df personal": "2.8", "df perwhite": "3.5", "df wave_c": "6.3", "df wave_m": "13.2",
      "p HTJ intercept": ".030", "p HTJ personal": ".103", "p HTJ perwhite": ".023", "p HTJ wave_c": ".023", "p HTJ wave_m": ".531",
      "p MBBS personal": ".223", "p MBBS perwhite": ".089", "p MBBS wave_c": ".039", "p MBBS wave_m": ".530",
    },
    differs: {
      "intercept": { printed: "0.704", key: "intercept" }, "p MBBS intercept": { printed: ".055", key: "p" },
      "ratio intercept": { printed: "1.044", key: "ratio intercept" }, "ratio personal": { printed: "1.087", key: "ratio personal" },
      "ratio wave_c": { printed: "0.920", key: "ratio wave_c" }, "ratio wave_m": { printed: "0.991", key: "ratio wave_m" },
    },
    note: "the intercept is a misprint for 0.740 (its SE and p-value); the ratios are those of the rounded SEs, and p = .055 (.05445) was probably rounded twice",
  },
  {
    // Table 1, column AHZ Test. The naive F-test (CR2 with m − p df) is not in the app
    id: "dropout", covers: "robust variance, hierarchical weights, joint tests (HTZ)",
    source: "Tipton & Pustejovsky 2015, J Educ Behav Stat 40:604 (dropout prevention, data of Wilson et al. 2011)", where: "Table 1",
    url: "https://doi.org/10.3102/1076998615606099",
    printed: {
      "32 studies, study design F": "2.93", "32 studies, study design df": "11.0", "32 studies, study design p": ".096",
      "32 studies, outcome measure F": "0.84", "32 studies, outcome measure df": "7.7", "32 studies, outcome measure p": ".512",
      "32 studies, evaluator independence F": "0.26", "32 studies, evaluator independence df": "4.6", "32 studies, evaluator independence p": ".781",
      "32 studies, implementation quality F": "3.69", "32 studies, implementation quality df": "11.0", "32 studies, implementation quality p": ".059",
      "32 studies, program format F": "0.98", "32 studies, program format df": "9.1", "32 studies, program format p": ".444",
      "152 studies, study design F": "0.22", "152 studies, study design df": "42.9", "152 studies, study design p": ".800",
      "152 studies, outcome measure F": "0.84", "152 studies, outcome measure df": "21.5", "152 studies, outcome measure p": ".488",
      "152 studies, evaluator independence F": "2.78", "152 studies, evaluator independence df": "16.8", "152 studies, evaluator independence p": ".073",
      "152 studies, implementation quality F": "13.78", "152 studies, implementation quality df": "36.9",
      "152 studies, program format F": "3.65", "152 studies, program format df": "37.5", "152 studies, program format p": ".021",
    },
  },
  {
    id: "hedges_reading", covers: "robust variance, correlated effects, moderator",
    source: "Hedges, Tipton & Johnson 2010, Res Synth Methods 1:39", where: "Table IV, last row",
    url: "https://doi.org/10.1002/jrsm.5",
    printed: { "tau2": "0.140", "b0": "0.277", "SE b0": "0.057", "b1": "0.277", "SE b1": "0.097" },
  },
  {
    id: "demir", covers: "Cronbach's α (ABT)",
    source: "Demir et al. 2024, Psychol Rep 127:447", where: "abstract",
    url: "https://doi.org/10.1177/00332941221114413",
    printed: {},
    differs: {
      "alpha": { printed: "0.73", key: "est" }, "lower": { printed: "0.68", key: "lo" }, "upper": { printed: "0.77", key: "hi" },
    },
    note: "metafor gives 0.74 (0.69–0.78) from the same data; cause unknown",
  },
  {
    id: "michael", covers: "MD, DL",
    source: "Michael et al. 2013, Psychon Bull Rev 20:720", where: "Results",
    url: "https://doi.org/10.3758/s13423-013-0391-6",
    printed: { "MD": "0.07", "lower": "0.00", "upper": "0.14" },
    differs: { "z": { printed: "1.84", key: "z" } },
    note: "metafor gives z = 1.94 from the same data; the paper used ESCI, cause unknown",
  },
  {
    id: "mccall", covers: "ZCOR (fixed), Begg, trim-and-fill, TES",
    source: "van Assen et al. 2015, Psychol Methods 20:293 (data of McCall & Carriger 1993)", where: "pp. 304-305",
    url: "https://doi.org/10.1037/met0000025",
    printed: {
      "fixed z": "0.41", "fixed r": "0.39", "fixed lower": "0.31", "fixed upper": "0.47", "Q": "6.74", "significant": "11",
      "Begg tau": "0.636", "Begg p": "0.003",
      "L0 added": "6", "L0 z": "0.35", "L0 r": "0.34", "L0 lower": "0.26", "L0 upper": "0.41",
      "R0 added": "9", "R0 z": "0.31", "R0 r": "0.30", "R0 lower": "0.23", "R0 upper": "0.37",
    },
    differs: { "TES chi2": { printed: "6.22", key: "tes" } },
    note: "metafor gives 6.21 too; rounding the expected count to 6.71 gives 6.22",
  },
  {
    id: "power_posing", covers: "p-curve",
    source: "Simmons & Simonsohn 2017, Psychol Sci 28:687", where: "Results and Fig. 1",
    url: "https://doi.org/10.1177/0956797616658563",
    printed: {
      "significant": "24", "p < .025": "10", "right-skew full z": "0.32", "right-skew full p": "0.63",
      "right-skew half z": "-1.24", "right-skew half p": "0.11",
    },
    differs: { "flatness z": { printed: "-2.95", key: "flatnessZ" }, "flatness p": { printed: "0.0016", key: "flatnessP" } },
    note: "the paper uses each study's t, F or chi-square distribution, the app a normal one",
  },
  {
    id: "rabelo", covers: "p-uniform",
    source: "van Aert et al. 2016, Perspect Psychol Sci 11:713 (data of Rabelo et al. 2015)", where: "Table 2",
    url: "https://doi.org/10.1177/1745691616650874",
    printed: { "fixed d": "0.571", "fixed lower": "0.468", "fixed upper": "0.673", "fixed z": "10.904", "random d": "0.571", "Q": "4.55" },
    differs: {
      "estimate": { printed: "-0.179", key: "estimate" }, "lower": { printed: "-0.676", key: "ciLow" }, "upper": { printed: "0.160", key: "ciHigh" },
      "effect z": { printed: "0.959", key: "Z_sig" }, "effect p": { printed: "0.831", key: "p_sig" }, "bias z": { printed: "5.058", key: "Z_bias" },
    },
    note: "the paper uses each study's t-test (23 significant), the app effect/SE (21); puniform gives the app's values from the same effects and SEs",
  },
  {
    id: "ratings", covers: "selection model with fixed weights, ML",
    source: "Vevea & Woods 2005, Psychol Methods 10:428 (student ratings, data of Cohen 1981)", where: "Table 2",
    url: "https://doi.org/10.1037/1082-989X.10.4.428",
    printed: { "no selection": "0.38", "tau2 no selection": "0.001", "severe one-tailed": "0.32" },
    differs: {
      "SE no selection": { printed: "0.044", key: "se" },
      "moderate one-tailed": { printed: "0.35", key: "moderate1" }, "moderate two-tailed": { printed: "0.35", key: "moderate2" },
      "severe two-tailed": { printed: "0.32", key: "severe2" },
      "tau2 moderate one-tailed": { printed: "0.002", key: "tau2 moderate1" }, "tau2 severe one-tailed": { printed: "0.005", key: "tau2 severe1" },
      "tau2 moderate two-tailed": { printed: "0.002", key: "tau2 moderate2" }, "tau2 severe two-tailed": { printed: "0.004", key: "tau2 severe2" },
    },
    note: "metafor gives the app's values; cause unknown",
  },
  {
    id: "teachers", covers: "selection model with fixed weights, no heterogeneity (function level)",
    source: "Vevea & Woods 2005, Psychol Methods 10:428 (teacher expectancy, data of Raudenbush 1984)", where: "Table 3",
    url: "https://doi.org/10.1037/1082-989X.10.4.428",
    printed: {
      "none, intercept": "0.20", "none, difference": "-0.26", "none, prior contact": "-0.06",
      "moderate one-tailed, intercept": "0.17", "moderate one-tailed, difference": "-0.26", "moderate one-tailed, prior contact": "-0.09",
      "severe one-tailed, intercept": "0.14", "severe one-tailed, difference": "-0.28", "severe one-tailed, prior contact": "-0.14",
      "moderate two-tailed, intercept": "0.18", "moderate two-tailed, difference": "-0.24",
      "severe two-tailed, intercept": "0.16", "severe two-tailed, difference": "-0.20", "severe two-tailed, prior contact": "-0.04",
    },
    differs: {
      "moderate two-tailed, prior contact": { printed: "-0.06", key: "prior_moderate2" },
      "severe two-tailed, no prior contact": { printed: "0.18", key: "none_severe2" },
    },
    note: "the first is the sum of the rounded coefficients, the second contradicts the printed intercept",
  },
  {
    id: "nrt", covers: "FAT-PET and PEESE",
    source: "Stanley & Doucouliagos 2014, Res Synth Methods 5:60 (nicotine patches, data of Stead et al. 2008)", where: "Table 9, column 3",
    url: "https://doi.org/10.1002/jrsm.1095",
    printed: {
      "PET": "0.197", "PET t": "2.00", "PEESE": "0.314", "simple mean": "0.657", "studies": "42",
    },
    differs: { "FAT slope": { printed: "1.09", key: "slope" }, "FAT t": { printed: "2.38", key: "t" } },
    note: "the slope is cut off, not rounded; the printed t uses robust (HC3) standard errors, unlike the t of PET",
  },
  {
    id: "carter", covers: "REML with Knapp-Hartung, Q-profile CI, trim-and-fill, FAT-PET, PEESE", rounded: true,
    source: "Carter et al. 2015, J Exp Psychol Gen 144:796 (ego depletion, 6 outcomes)", where: "Tables 3, 6 and 7",
    url: "https://doi.org/10.1037/xge0000083",
    printed: {
      "food g": "0.44", "food lower": "-0.01", "food upper": "0.89", "food Q": "96.75", "food tau2": "0.52", "food tau2 lower": "0.24", "food tau2 upper": "1.51", "food I2": "88.54",
      "food filled": "0", "food filled g": "0.44", "food filled lower": "-0.01", "food filled upper": "0.89", "food PET": "-0.21", "food FAT": "2.38", "food PEESE": "-0.01",
      "grip g": "0.56", "grip lower": "0.31", "grip upper": "0.81", "grip Q": "26.85", "grip tau2": "0.09", "grip tau2 lower": "0.01", "grip tau2 upper": "0.39", "grip I2": "55.73",
      "grip filled": "4", "grip filled g": "0.36", "grip filled lower": "0.09", "grip filled upper": "0.63", "grip PET": "-0.76", "grip FAT": "4.76", "grip PEESE": "-0.11",
      "puzzles g": "0.79", "puzzles lower": "0.56", "puzzles upper": "1.02", "puzzles Q": "40.71", "puzzles tau2": "0.12", "puzzles tau2 lower": "0.02", "puzzles tau2 upper": "0.31", "puzzles I2": "57.16",
      "puzzles filled": "5", "puzzles filled g": "0.62", "puzzles filled lower": "0.39", "puzzles filled upper": "0.84", "puzzles PET": "-0.16", "puzzles FAT": "3.02", "puzzles PEESE": "0.22",
      "anagrams g": "0.24", "anagrams lower": "-0.07", "anagrams upper": "0.56", "anagrams Q": "33.13", "anagrams tau2": "0.16", "anagrams tau2 lower": "0.04", "anagrams tau2 upper": "0.69", "anagrams I2": "69.26",
      "anagrams filled": "1", "anagrams filled g": "0.20", "anagrams filled lower": "-0.07", "anagrams filled upper": "0.47", "anagrams PET": "-0.71", "anagrams FAT": "3.50", "anagrams PEESE": "-0.23",
      "stroop g": "0.24", "stroop lower": "0.07", "stroop upper": "0.41", "stroop Q": "27.87", "stroop tau2": "0.04", "stroop tau2 lower": "0.00", "stroop tau2 upper": "0.21", "stroop I2": "46.81",
      "stroop filled": "5", "stroop filled g": "0.11", "stroop filled lower": "-0.07", "stroop filled upper": "0.29", "stroop PET": "-0.27", "stroop FAT": "2.35", "stroop PEESE": "-0.07",
      "memory g": "0.32", "memory lower": "0.08", "memory upper": "0.56", "memory Q": "25.58", "memory tau2": "0.07", "memory tau2 lower": "0.01", "memory tau2 upper": "0.39", "memory I2": "51.69",
      "memory filled": "0", "memory filled g": "0.32", "memory filled lower": "0.08", "memory filled upper": "0.56", "memory PET": "-0.15", "memory FAT": "1.79", "memory PEESE": "0.09",
    },
  },
  {
    id: "depletion", covers: "excess significance (TES) with heterogeneity, DL", rounded: true,
    source: "Stanley et al. 2021, Res Synth Methods 12:776 (ego depletion, data of Carter et al. 2015)", where: "section 5",
    url: "https://doi.org/10.1002/jrsm.1512",
    printed: { "fixed effect": "0.347", "tau2 (DL)": "0.1464", "excess (points)": "10.7", "Z (PSST)": "2.43" },
  },
  {
    id: "citkowicz", covers: "beta selection model, ML",
    source: "Citkowicz 2012, dissertation, UC Merced (teacher expectancy, data of Raudenbush 1984)", where: "chapter 6, pp. 115-116",
    url: "https://escholarship.org/uc/item/9hw610q5",
    printed: {
      "mean": "0.08", "tau2": "0.01", "Q": "35.83", "df": "18",
      "a": "1.61", "b": "1.53", "adjusted mean": "1.33", "adjusted tau2": "0.53", "LRT": "5.82",
    },
    differs: {
      "a, best fit": { printed: "1.61", key: "a" }, "b, best fit": { printed: "1.53", key: "b" },
      "adjusted mean, best fit": { printed: "1.33", key: "mu" }, "LRT, best fit": { printed: "5.82", key: "lrt" },
    },
    note: "the likelihood has several maxima and the dissertation reports a lower one; metafor finds the app's",
  },
  {
    id: "francis", covers: "excess significance (TES), exact p",
    source: "Francis 2012, Psychon Bull Rev 19:151 (verbal overshadowing, data of Meissner & Brigham 2001)", where: "Table 2, pp. 153-154",
    url: "https://doi.org/10.3758/s13423-012-0227-9",
    printed: { "pooled effect": "0.301", "exact p": ".022", "pooled effect, positive only": "0.373" },
    differs: { "expected significant": { printed: "4.65", key: "E" } },
    note: "the paper uses the t distribution for power, the app and metafor the normal one",
  },
  {
    id: "preston", covers: "half-normal and negative exponential selection models, MH",
    source: "Preston, Ashby & Smyth 2004, J Eval Clin Pract 10:313 (oral rehydration solution, data of Hahn et al. 2001)", where: "Figs. 2 and 7, Table 1",
    url: "https://doi.org/10.1111/j.1365-2753.2003.00457.x",
    printed: { "MH OR": "0.61", "df": "8", "half-normal OR": "0.71", "half-normal b": "3.16", "neg. exponential b": "2.66" },
    differs: {
      "MH lower": { printed: "0.47", key: "mhLo" }, "MH upper": { printed: "0.81", key: "mhUp" }, "Q": { printed: "6.52", key: "Q" },
      "half-normal lower": { printed: "0.45", key: "hn.lower" }, "half-normal upper": { printed: "1.13", key: "hn.upper" }, "half-normal SE b": { printed: "3.23", key: "hn.se" },
      "neg. exponential OR": { printed: "0.75", key: "ne.or" }, "neg. exponential lower": { printed: "0.41", key: "ne.lower" },
      "neg. exponential upper": { printed: "1.4", key: "ne.upper" }, "neg. exponential SE b": { printed: "2.65", key: "ne.se" },
    },
    note: "the paper's SEs count τ² = 0 as estimated, the app and metafor as known",
  },
  {
    id: "metafor", covers: "Egger's test, RR",
    source: "Viechtbauer 2010, J Stat Softw 36(3) (BCG data)", where: "p. 30",
    url: "https://doi.org/10.18637/jss.v036.i03",
    printed: { "Egger t": "-1.4013", "Egger df": "11", "Egger p": "0.1887" },
  },
  {
    id: "holgado", covers: "REML, Egger's test as a mixed-effects model, selection model with estimated weights",
    source: "Holgado et al. 2020, J Cogn 3:38, corrected in J Cogn 4 (mental fatigue, endurance performance)", where: "correction, results",
    url: "https://doi.org/10.5334/joc.178",
    printed: {
      "d": "-0.53", "upper": "-0.28", "Q": "72.53", "I2": "72.88",
      "Egger slope": "-4.25", "SE Egger slope": "1.26", "z Egger slope": "-3.37",
      "SE Egger intercept": "0.41", "z Egger intercept": "2.03", "p Egger intercept": "0.04",
      "selection LRT": "6.22", "selection lower": "-0.46", "selection upper": "0.16",
    },
    differs: {
      "lower": { printed: "-0.76", key: "lower" }, "Egger intercept": { printed: "0.83", key: "intercept" },
      "selection d": { printed: "-0.14", key: "sel" }, "selection LRT p": { printed: "0.012", key: "lrtp" },
    },
    note: "cut off instead of rounded",
  },
  {
    id: "stata", covers: "Egger's test, classic and as a mixed-effects model",
    source: "Stata 19 Meta-Analysis Reference Manual, meta bias (teacher expectancy, data of Raudenbush 1984)", where: "Examples 1 and 2",
    url: "https://www.stata.com/manuals/metametabias.pdf",
    printed: {
      "Egger": "1.627717", "Egger SE": ".7975212", "Egger t": "2.04", "Egger df": "17", "Egger p": "0.057", "Egger lower": "-.0549052", "Egger upper": "3.31034",
      "limit": "-.1797108", "REML slope": "1.83", "REML SE": "0.724", "REML z": "2.53", "REML p": "0.0115",
    },
  },
  {
    id: "bangert", covers: "location-scale model, REML and ML, Knapp-Hartung, AIC, BIC, LR test",
    source: "Viechtbauer & López-López 2022, Res Synth Methods (school-based writing-to-learn, data of Bangert-Drowns et al. 2004)",
    where: "section 3, pp. 9-14, Tables 1-3",
    url: "https://doi.org/10.1002/jrsm.1562",
    // "location" is b (the size of the effects), "scale" is the log of τ². The F test of the scale part for the subject model (F = 3.32, p = .045, p. 11)
    // is not here: a scale coefficient of that model is infinite, and then the app gives no tests of the scale part.
    printed: {
      // p. 9: without moderators. The mean effect, the log of τ² with its SE, and τ² with its limits
      "none: location intercept": "0.22", "none: location intercept lower": "0.12", "none: location intercept upper": "0.32",
      "none: scale intercept": "-2.997", "none: scale intercept SE": "0.4603", "none: tau2": "0.050", "none: tau2 lower": "0.020", "none: tau2 upper": "0.126",
      // p. 10: sample size / 100 for both parts
      "size: location size": "-0.055", "size: location size lower": "-0.095", "size: location size upper": "-0.015", "size: location size p": ".008",
      "size: scale size": "-0.917", "size: scale size lower": "-1.952", "size: scale size upper": "0.117", "size: scale size p": "0.081",
      // p. 11: subject for both parts. Mean effect of each group, social science against math, and the F test of the location part
      "subject: math": "0.25", "subject: math lower": "0.14", "subject: math upper": "0.36",
      "subject: science": "0.22", "subject: science lower": "-0.22", "subject: science upper": "0.67", "subject: science p": "0.31",
      "subject: social": "0.08", "subject: social lower": "-0.04", "subject: social upper": "0.19", "subject: social p": "0.18",
      "subject: location social": "-0.17", "subject: location social lower": "-0.33", "subject: location social upper": "-0.01", "subject: location social p": "0.034",
      "subject: F location": "2.43", "subject: F location p": "0.099",
      "subject: tau2 math": "0.030", "subject: tau2 science": "0.306", "subject: tau2 social": "0.000",
      // Table 1, p. 12: sample size and subject for both parts
      "both: location intercept": "0.344", "both: location intercept lower": "0.210", "both: location intercept upper": "0.478",
      "both: location size": "-0.058", "both: location size lower": "-0.099", "both: location size upper": "-0.018",
      "both: location science": "-0.080", "both: location science lower": "-0.487", "both: location science upper": "0.327",
      "both: location social": "-0.109", "both: location social lower": "-0.274", "both: location social upper": "0.057",
      "both: scale intercept": "-3.102", "both: scale intercept lower": "-5.100", "both: scale intercept upper": "-1.105",
      "both: scale size": "-0.539", "both: scale size lower": "-1.682", "both: scale size upper": "0.604",
      "both: scale science": "2.233", "both: scale science lower": "0.122", "both: scale science upper": "4.344",
      "both: scale social": "0.401", "both: scale social lower": "-2.425", "both: scale social upper": "3.227",
      // p. 13: the same model, p-values and F tests
      "both: location size p": "0.006", "both: scale size p": "0.35", "both: scale science p": "0.039",
      "both: F location": "3.44", "both: F location p": "0.025", "both: F scale": "2.70", "both: F scale p": "0.057",
      "both: F location subject": "0.91", "both: F location subject p": "0.41", "both: F scale subject": "2.39", "both: F scale subject p": "0.10",
      // Table 2, p. 13: sample size for location, subject for scale
      "size/subject: location intercept": "0.319", "size/subject: location intercept lower": "0.190", "size/subject: location intercept upper": "0.448",
      "size/subject: location size": "-0.062", "size/subject: location size lower": "-0.116", "size/subject: location size upper": "-0.008", "size/subject: location size p": "0.026",
      "size/subject: scale intercept": "-3.957", "size/subject: scale intercept lower": "-5.511", "size/subject: scale intercept upper": "-2.402",
      "size/subject: scale science": "2.597", "size/subject: scale science lower": "0.529", "size/subject: scale science upper": "4.666", "size/subject: scale science p": "0.015",
      "size/subject: scale social": "0.520", "size/subject: scale social lower": "-2.739", "size/subject: scale social upper": "3.779", "size/subject: scale social p": "0.75",
      // p. 14: likelihood ratio test (3 df) of the model with both in both parts against the one before, fitted with ML
      "LRT": "4.83", "LRT p": "0.18",
      // Table 3, p. 14: the five models, fitted with ML and with REML
      "ML none logLik": "-18.26", "ML none AIC": "40.52", "ML none BIC": "44.27",
      "ML size logLik": "-13.24", "ML size AIC": "34.48", "ML size BIC": "41.96",
      "ML subject logLik": "-13.20", "ML subject AIC": "38.40", "ML subject BIC": "49.62",
      "ML both logLik": "-10.08", "ML both AIC": "36.16", "ML both BIC": "51.13",
      "ML size/subject logLik": "-12.50", "ML size/subject AIC": "35.00", "ML size/subject BIC": "44.35",
      "REML none logLik": "-18.49", "REML none AIC": "40.99", "REML none BIC": "44.69",
      "REML size logLik": "-14.65", "REML size AIC": "37.30", "REML size BIC": "44.62",
      "REML subject logLik": "-13.99", "REML subject AIC": "39.97", "REML subject BIC": "50.81",
      "REML both logLik": "-11.89", "REML both AIC": "39.78", "REML both BIC": "54.06",
      "REML size/subject logLik": "-13.55", "REML size/subject AIC": "37.10", "REML size/subject BIC": "46.24",
    },
  },
  {
    id: "shi", covers: "skewness test; means and SDs from quartiles, normal and log-normal; SMD, DL",
    source: "Shi et al. 2023, Stat Methods Med Res (ALT level in COVID-19, data of Wu and Yang)", where: "Table 2 (p. 7), Table 3 and Fig. 7b (pp. 22-23) of arXiv 2010.05749v2",
    url: "https://doi.org/10.1177/09622802231172043",
    // 1 = nonsurvivors, 2 = survivors. "reject" is the decision of Table 3 (1 = Reject). "log" is the test on the logarithms, "rounded log"
    // the same test on logarithms rounded to 2 decimals, which is what the paper calculated
    printed: {
      // Table 3a: original data
      "T2 Chen 1": "0.310", "crit Chen 1": "0.249", "reject Chen 1": "1", "T2 Chen 2": "0.395", "crit Chen 2": "0.209", "reject Chen 2": "1",
      "T2 Du 1": "0.176", "crit Du 1": "0.565", "reject Du 1": "0", "T2 Du 2": "0.396", "crit Du 2": "0.211", "reject Du 2": "1",
      "T2 Wang 1": "0.667", "crit Wang 1": "0.327", "reject Wang 1": "1", "T2 Wang 2": "0.154", "crit Wang 2": "0.160", "reject Wang 2": "0",
      "T2 Zhou 1": "0.185", "crit Zhou 1": "0.359", "reject Zhou 1": "0", "T2 Zhou 2": "0.04", "crit Zhou 2": "0.228", "reject Zhou 2": "0",
      // Table 3b: log scale
      "rounded log T2 Chen 1": "0.083", "rounded log T2 Chen 2": "0.205", "rounded log T2 Du 1": "0.016",
      "rounded log T2 Du 2": "0.151", "rounded log T2 Wang 1": "0.495", "rounded log T2 Wang 2": "0.075",
      "log reject Chen 1": "0", "log reject Du 1": "0", "log reject Du 2": "0", "log reject Wang 1": "1", "log reject Wang 2": "0",
      // Fig. 7b: Chen and Du log-normal, Zhou normal, Wang left out
      "SD Chen 1": "29.4", "mean Chen 2": "25.0", "SD Chen 2": "15.4", "mean Du 2": "31.7", "SD Du 2": "28.7",
      "mean Zhou 1": "38.2", "SD Zhou 1": "20.6", "mean Zhou 2": "27.4", "SD Zhou 2": "18.7",
      "SMD Chen": "0.54", "SMD Du": "-0.06", "Du lower": "-0.51", "Du upper": "0.40", "SMD Zhou": "0.56", "Zhou lower": "0.24", "Zhou upper": "0.88",
      "random lower": "0.07", "random upper": "0.72", "fixed lower": "0.28", "fixed upper": "0.63", "I2": "65", "Q p": "0.06",
    },
    differs: {
      "log T2 Chen 1": { printed: "0.083", key: "t_chen1" }, "log T2 Chen 2": { printed: "0.205", key: "t_chen2" },
      "log reject Chen 2": { printed: "0", key: "reject_chen2" }, "log T2 Du 1": { printed: "0.016", key: "t_du1" },
      "log T2 Du 2": { printed: "0.151", key: "t_du2" }, "log T2 Wang 1": { printed: "0.495", key: "t_wang1" },
      "mean Chen 1": { printed: "37.1", key: "mean_chen1" }, "mean Du 1": { printed: "30.2", key: "mean_du1" }, "SD Du 1": { printed: "14.2", key: "sd_du1" },
      "Chen lower": { printed: "0.30", key: "chen_lower" }, "Chen upper": { printed: "0.79", key: "chen_upper" },
      "random": { printed: "0.40", key: "re" }, "fixed": { printed: "0.46", key: "fe" }, "tau2": { printed: "0.0527", key: "tau2" },
    },
    note: "the paper's log-scale tests used logarithms rounded to 2 decimals; its means and SD of the nonsurvivors differ, probably by slips in two correction terms (a reconstruction), and Chen's CI, the pooled results and tau2 follow from them",
  },
  {
    id: "luo", covers: "means and SDs from median and range, SD from mean and range; Cohen's d",
    source: "Luo et al. 2018, Stat Methods Med Res 27:1785 (vitamin D and tuberculosis, data of Nnoaham and Clarke)", where: "Tables 1 and 3",
    url: "https://doi.org/10.1177/0962280216669183",
    // Cohen's d of studies 1 to 5 and 7; study 6 reports an odds ratio only
    printed: { "d 1": "0.6622", "d 2": "0.1588", "d 3": "0.9852", "d 4": "0.9637", "d 5": "0.3353", "d 7": "0.9084" },
  },
  {
    id: "senn", covers: "network meta-analysis: mean differences, from arm data and from the reported effects, DL, confidence intervals, P-scores",
    source: "Rücker & Schwarzer 2015, BMC Med Res Methodol 15:58 (treatments for type 2 diabetes, data of Senn et al. 2013)",
    where: "Table 3, p. 7 (netmeta columns); Table 2, p. 6; CIs and τ²: Fig. 4, p. 5; numbers of studies and treatments: p. 2",
    url: "https://doi.org/10.1186/s12874-015-0060-8",
    // Each estimate is the treatment against placebo; P-scores: lower HbA1c is better. "P a > b": how certain it is that a is better than b
    printed: {
      "studies": "26", "treatments": "10",
      "rosiglitazone lower": "-1.48", "rosiglitazone upper": "-0.98", "pioglitazone lower": "-1.56", "pioglitazone upper": "-0.70",
      "metformin lower": "-1.43", "metformin upper": "-0.82", "miglitol lower": "-1.40", "miglitol upper": "-0.50",
      "acarbose lower": "-1.32", "acarbose upper": "-0.36", "benfluorex lower": "-1.29", "benfluorex upper": "-0.17",
      "vildagliptin lower": "-1.39", "vildagliptin upper": "-0.01", "sitagliptin lower": "-1.26", "sitagliptin upper": "0.12",
      "sulfonylurea lower": "-0.89", "sulfonylurea upper": "0.06",
      ...matrixOf("acar benf metf migl piog plac rosi sita sulf vild", `
        acar  -     0.62  0.13  0.37  0.18  1.00  0.07  0.74  0.95  0.63
        benf  0.38  -     0.11  0.28  0.13  0.99  0.05  0.64  0.80  0.53
        metf  0.87  0.89  -     0.74  0.50  1.00  0.26  0.93  1.00  0.87
        migl  0.63  0.72  0.26  -     0.29  1.00  0.14  0.82  0.94  0.72
        piog  0.82  0.87  0.50  0.71  -     1.00  0.32  0.91  0.99  0.85
        plac  0.00  0.01  0.00  0.00  0.00  -     0.00  0.05  0.04  0.02
        rosi  0.93  0.95  0.74  0.86  0.68  1.00  -     0.96  1.00  0.92
        sita  0.26  0.36  0.07  0.18  0.09  0.95  0.04  -     0.64  0.40
        sulf  0.05  0.20  0.00  0.06  0.01  0.96  0.00  0.36  -     0.25
        vild  0.37  0.47  0.13  0.28  0.15  0.98  0.08  0.60  0.75  -
      `),
      "tau2": "0.1087",
      "rosiglitazone": "-1.23", "metformin": "-1.13", "pioglitazone": "-1.13", "miglitol": "-0.95", "acarbose": "-0.84",
      "benfluorex": "-0.73", "vildagliptin": "-0.70", "sitagliptin": "-0.57", "sulfonylurea": "-0.42",
      "P rosiglitazone": "0.893", "P metformin": "0.782", "P pioglitazone": "0.775", "P miglitol": "0.614", "P acarbose": "0.520",
      "P benfluorex": "0.436", "P vildagliptin": "0.423", "P sitagliptin": "0.333", "P sulfonylurea": "0.210", "P placebo": "0.014",
    },
  },
  {
    id: "stowe", covers: "network meta-analysis: mean differences, a three-arm study, Q within and between designs, direct against indirect evidence, P-scores",
    source: "Balduzzi et al. 2023, J Stat Softw 106(2) (adjuvant treatments in Parkinson's disease, data of Stowe et al. 2010)", where: "section 5.1, pp. 19, 22, 24 and 25",
    url: "https://doi.org/10.18637/jss.v106.i02",
    // "A vs B" is the effect of A minus that of B. DA = dopamine agonist. P-scores: less off-time is better. "share" is the column "prop" of netsplit()
    printed: {
      "studies": "29", "treatments": "4", "designs": "4",
      "COMTI": "-0.95", "COMTI lower": "-1.27", "COMTI upper": "-0.63", "COMTI z": "-5.79",
      "DA": "-1.49", "DA lower": "-1.86", "DA upper": "-1.12", "DA z": "-7.88",
      "MAOBI": "-1.03", "MAOBI lower": "-1.56", "MAOBI upper": "-0.50", "MAOBI z": "-3.81",
      "COMTI vs DA": "0.55", "COMTI vs DA lower": "0.06", "COMTI vs DA upper": "1.04",
      "COMTI vs MAOBI": "0.09", "COMTI vs MAOBI lower": "-0.49", "COMTI vs MAOBI upper": "0.67",
      "DA vs MAOBI": "-0.46", "DA vs MAOBI lower": "-1.11", "DA vs MAOBI upper": "0.19",
      "tau2": "0.1518", "tau": "0.3896", "I2": "43.9",
      "Q": "48.15", "Q df": "27", "Q p": "0.0074", "Q within": "46.91", "Q within df": "25", "Q within p": "0.0050",
      "Q between": "1.24", "Q between df": "2", "Q between p": "0.5376",
      "Q random": "0.45", "Q random df": "2", "Q random p": "0.7968", "tau2 within": "0.2067", "tau within": "0.4547",
      "P DA": "0.9677", "P MAOBI": "0.5664", "P COMTI": "0.4659", "P placebo": "0.0000",
      "comparisons with a test": "3",
      "COMTI vs DA studies": "0", "COMTI vs MAOBI studies": "1", "COMTI vs placebo studies": "12", "DA vs MAOBI studies": "0",
      "DA vs placebo studies": "15", "MAOBI vs placebo studies": "3",
      "direct DA vs placebo": "-1.49", "share DA vs placebo": "1.00",
      "share COMTI vs MAOBI": "0.44", "direct COMTI vs MAOBI": "-0.02", "indirect COMTI vs MAOBI": "0.17", "diff COMTI vs MAOBI": "-0.19", "z COMTI vs MAOBI": "-0.33", "p COMTI vs MAOBI": "0.7450",
      "share COMTI vs placebo": "0.98", "direct COMTI vs placebo": "-0.93", "indirect COMTI vs placebo": "-1.65", "diff COMTI vs placebo": "0.72", "z COMTI vs placebo": "0.66", "p COMTI vs placebo": "0.5071",
      "share MAOBI vs placebo": "0.90", "direct MAOBI vs placebo": "-1.03", "indirect MAOBI vs placebo": "-1.08", "diff MAOBI vs placebo": "0.05", "z MAOBI vs placebo": "0.06", "p MAOBI vs placebo": "0.9544",
    },
  },
  {
    id: "baker", covers: "network meta-analysis: odds ratios, multi-arm studies, a study with an event in everybody, Q within and between designs, P-scores",
    source: "Balduzzi et al. 2023, J Stat Softw 106(2) (drugs for chronic obstructive pulmonary disease, data of Baker et al. 2009)", where: "section 5.3, pp. 31 and 34",
    url: "https://doi.org/10.18637/jss.v106.i02",
    // Odds ratios against placebo, z of the log odds ratio. P-scores: fewer exacerbations are better
    printed: {
      "studies": "38", "treatments": "8", "designs": "13",
      "Budesonide": "0.80", "Budesonide lower": "0.59", "Budesonide upper": "1.10", "Budesonide z": "-1.37", "Budesonide p": "0.1702",
      "Budesonide+Formoterol": "0.67", "Budesonide+Formoterol lower": "0.49", "Budesonide+Formoterol upper": "0.90", "Budesonide+Formoterol z": "-2.63", "Budesonide+Formoterol p": "0.0086",
      "Fluticasone": "0.86", "Fluticasone lower": "0.75", "Fluticasone upper": "0.99", "Fluticasone z": "-2.05", "Fluticasone p": "0.0406",
      "Fluticasone+Salmeterol": "0.75", "Fluticasone+Salmeterol lower": "0.66", "Fluticasone+Salmeterol upper": "0.86", "Fluticasone+Salmeterol z": "-4.17",
      "Formoterol": "1.00", "Formoterol lower": "0.80", "Formoterol upper": "1.25", "Formoterol z": "-0.00", "Formoterol p": "1.0000",
      "Salmeterol": "0.80", "Salmeterol lower": "0.72", "Salmeterol upper": "0.89", "Salmeterol z": "-4.06",
      "Tiotropium": "0.69", "Tiotropium lower": "0.61", "Tiotropium upper": "0.77", "Tiotropium z": "-6.39",
      "tau2": "0.0111", "tau": "0.1055", "I2": "24.4",
      "Q": "60.86", "Q df": "46", "Q p": "0.0700", "Q within": "43.20", "Q within df": "34", "Q within p": "0.1340",
      "Q between": "17.66", "Q between df": "12", "Q between p": "0.1264",
      "P Tiotropium": "0.8719", "P Budesonide+Formoterol": "0.8539", "P Fluticasone+Salmeterol": "0.6856", "P Budesonide": "0.5199",
      "P Salmeterol": "0.5162", "P Fluticasone": "0.3523", "P Formoterol": "0.1132", "P placebo": "0.0871",
    },
  },
];

// Typed, but NOT COMPARED: the app does not calculate these results yet. To compare one, move it to the end of PUBLISHED and give it a function with the same name in
// ANALYSES (run-published.mjs), which returns a number for every name in `printed` and `differs`. The counts in README.md and docs/published-results.md go up by one each.
// The study data are in published_data.json: `riley` and `senn`, both one row per arm; the R values for `differs` are in its `independent`.
export const NOT_COMPARED_YET = [
  {
    id: "riley", covers: "network meta-analysis: contribution of each study, REML, odds ratios, three-arm studies",
    source: "Riley et al. 2018, Stat Methods Med Res 27:2885 (28 trials of thrombolytic drugs, data of Lu & Ades 2006)",
    where: "Table 4, p. 15 of the version published online: two-stage columns; study data: Table 3, p. 13",
    url: "https://doi.org/10.1177/0962280216688033",
    // "Study 1 B": weight in percent of study 1 in the comparison of B with A. "B": its log odds ratio. Left out (*): the four under `differs`
    printed: {
      "tau2": "0.000231",
      "B": "-0.161", "SE B": "0.046", "C": "0.002", "SE C": "0.032", "D": "-0.044", "SE D": "0.049", "E": "-0.156", "SE E": "0.080",
      "F": "-0.113", "SE F": "0.062", "G": "-0.197", "SE G": "0.222", "H": "0.014", "SE H": "0.039",
      ...weightsOf("B C D E F G H", `
        1   81.14  0.01   97.70  26.67  18.44  0.53   0.01
        2   *      58.05  0      *      0      *      90.34
        3   0      0.35   0      0      0      0      0.06
        4   0      0.14   0      0      0      0      0.02
        5   0      0.15   0      0      0      0      0.02
        6   0      39.18  0      0      0      0.15   6.33
        7   0      0.25   0      0      0      0      0.04
        8   0      0.43   0      0      0      0      0.07
        9   0      0.33   0      0      0      0      0.05
        10  0.05   0      0.55   0.02   0.01   0      0
        11  10.58  0      0.99   3.48   46.54  0.07   0
        12  0.13   0.07   0.01   0.04   0.03   19.36  0.01
        13  0      0.03   0      0      0      0      0.18
        14  0      0.05   0      0      0      0      0.29
        15  0      0.03   0      0      0      0      0.18
        16  0      0.14   0      0      0      0      0.86
        17  0      0      0      67.13  0      0      0
        18  5.82   0      0.54   1.91   33.80  0.04   0
        19  0.12   0      0.01   0.04   0.68   0      0
        20  0.11   0.03   0.01   0.04   0.03   6.72   0
        21  0.51   0.12   0.05   0.17   0.12   *      0.02
        22  0.77   0.09   0.07   0.25   0.17   0      0.56
        23  0.49   0.06   0.05   0.16   0.11   0      0.35
        24  0.08   0.09   0.01   0.03   0.02   12.07  0.01
        25  0.11   0.12   0.01   0.04   0.03   17.24  0.02
        26  0.08   0.09   0.01   0.03   0.02   12.55  0.01
        27  0      0.14   0      0      0      0      0.36
        28  0      0.07   0      0      0      0      0.19
      `),
    },
    differs: {
      "Study 2 B": { printed: "0.02", key: "Study 2 B" },
      "Study 2 E": { printed: "0.01", key: "Study 2 E" },
      "Study 2 G": { printed: "0.23", key: "Study 2 G" },
      "Study 21 G": { printed: "31.02", key: "Study 21 G" },
    },
    note: "the cause is not known; the R values (0.0147, 0.0048, 0.2236 and 31.0271) differ from the printed ones by 0.005 to 0.007 points, and the other 192 weights round to what is printed",
  },
  {
    id: "krahn", covers: "network meta-analysis: Q within each design",
    source: "Krahn, Binder & König 2013, BMC Med Res Methodol 13:35 (treatments for type 2 diabetes, data of Senn et al. 2013)", where: "Table 3, p. 12",
    url: "https://doi.org/10.1186/1471-2288-13-35",
    // From `senn`, the arms: these are the printed numbers. The reported effects (`senn_effects`) have SEs rounded to 4 decimals, which gives 96.99 and 74.46 for Q and Q within.
    // Names of the designs as printed: the first four letters of the treatments, here in lower case. The p-values of Q, Q within and plac:metf are printed as "< 0.001" and not typed.
    // All other designs have one study. Page 11 names the designs that say nothing about inconsistency: plac:benf, plac:migl, plac:sita and plac:vild
    printed: {
      "studies": "26", "Q": "96.98", "Q df": "18", "Q between": "22.53", "Q between df": "7", "Q between p": "0.002", "Q within": "74.45", "Q within df": "11",
      "Q plac:benf": "4.38", "studies plac:benf": "2", "df plac:benf": "1", "p plac:benf": "0.036",
      "Q plac:metf": "42.16", "studies plac:metf": "3", "df plac:metf": "2",
      "Q plac:migl": "6.45", "studies plac:migl": "3", "df plac:migl": "2", "p plac:migl": "0.040",
      "Q plac:rosi": "21.27", "studies plac:rosi": "6", "df plac:rosi": "5", "p plac:rosi": "0.001",
      "Q metf:rosi": "0.19", "studies metf:rosi": "2", "df metf:rosi": "1", "p metf:rosi": "0.665",
    },
  },
];
