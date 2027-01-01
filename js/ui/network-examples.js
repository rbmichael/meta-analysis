// =============================================================================
// network-examples.js — the example data of Network mode (leaf module)
//
// One row per study arm: studies of the R package metadat, with the names as they are written there. One row per comparison: Senn2013 of the R package netmeta.
// run-ui-network.mjs and run-ui-network-files.mjs compare them with js/tests/crosscheck_network.json, which R wrote.
// =============================================================================

// Dogliotti et al. (2014): prevention of stroke in atrial fibrillation (dat.dogliotti2014). study, treatment, events (strokes), n
const DOGLIOTTI = [
  ["AFASAK-I 1989", "VKAs", 9, 335], ["AFASAK-I 1989", "Aspirin", 16, 336], ["AFASAK-I 1989", "Placebo/Control", 19, 336], ["BAATAF 1990", "VKAs", 3, 212],
  ["BAATAF 1990", "Placebo/Control", 13, 208], ["CAFA 1991", "VKAs", 6, 187], ["CAFA 1991", "Placebo/Control", 9, 191], ["SPAF-I 1991", "VKAs", 8, 210],
  ["SPAF-I 1991", "Aspirin", 24, 552], ["SPAF-I 1991", "Placebo/Control", 42, 568], ["SPINAF 1992", "VKAs", 7, 260], ["SPINAF 1992", "Placebo/Control", 23, 265],
  ["EAFT 1993", "VKAs", 20, 225], ["EAFT 1993", "Aspirin", 88, 404], ["EAFT 1993", "Placebo/Control", 90, 378], ["SPAF-II 1994", "VKAs", 39, 555],
  ["SPAF-II 1994", "Aspirin", 42, 545], ["AFASAK-II 1998", "VKAs", 10, 170], ["AFASAK-II 1998", "Aspirin", 9, 169], ["PATAF 1999", "VKAs", 3, 131],
  ["PATAF 1999", "Aspirin", 22, 319], ["LASAF 1999", "Aspirin", 5, 194], ["LASAF 1999", "Placebo/Control", 3, 91], ["ACTIVE (W) 2006", "VKAs", 59, 3371],
  ["ACTIVE (W) 2006", "Aspirin+Clopidogtrel", 100, 3335], ["JAST 2006", "Aspirin", 17, 426], ["JAST 2006", "Placebo/Control", 18, 445],
  ["ACTIVE (A) 2006", "Aspirin+Clopidogtrel", 296, 3772], ["ACTIVE (A) 2006", "Aspirin", 408, 3782], ["Chinese/ATAFS 2006", "VKAs", 9, 335],
  ["Chinese/ATAFS 2006", "Aspirin", 17, 369], ["BAFTA 2007", "VKAs", 21, 488], ["BAFTA 2007", "Aspirin", 44, 485], ["RE-LY 2009", "Dabigatran 110mg", 171, 6015],
  ["RE-LY 2009", "Dabigatran 150mg", 122, 6076], ["RE-LY 2009", "VKAs", 185, 6022], ["ROCKET 2011", "Rivaroxaban", 188, 7081], ["ROCKET 2011", "VKAs", 240, 7090],
  ["ARISTOTLE 2011", "Apixaban", 197, 9120], ["ARISTOTLE 2011", "VKAs", 248, 9081], ["AVERROES 2011", "Apixaban", 49, 2808], ["AVERROES 2011", "Aspirin", 105, 2791],
  ["WASPO, 2007", "VKAs", 0, 36], ["WASPO, 2007", "Aspirin", 0, 39],
];

// Senn et al. (2013): treatments for diabetes added to a sulfonylurea, HbA1c in %, in most studies its change (dat.senn2013). study, treatment, mean, sd, n
const SENN = [
  ["De Fronzo (1995)", "metformin", -1.7, 1.459, 213], ["De Fronzo (1995)", "placebo", 0.2, 1.446, 209], ["Lewin (2007)", "metformin", -0.74, 1.106, 431],
  ["Lewin (2007)", "placebo", 0.08, 1.004, 144], ["Willms (1999)", "metformin", -2.5, 0.862, 29], ["Willms (1999)", "acarbose", -2.3, 1.782, 31],
  ["Willms (1999)", "placebo", -1.3, 1.831, 29], ["Davidson (2007)", "rosiglitazone", -1.2, 1.097, 117], ["Davidson (2007)", "placebo", 0.14, 1.093, 116],
  ["Wolffenbuttel (1999)", "rosiglitazone", -0.9, 1.1, 183], ["Wolffenbuttel (1999)", "placebo", 0.2, 1.11, 192], ["Kipnes (2001)", "pioglitazone", -1.2, 1.369, 182],
  ["Kipnes (2001)", "placebo", 0.1, 1.024, 181], ["Kerenyi (2004)", "rosiglitazone", -0.91, 0.99, 160], ["Kerenyi (2004)", "placebo", -0.14, 0.92, 154],
  ["Hanefeld (2004)", "pioglitazone", 7.61, 1.072, 319], ["Hanefeld (2004)", "metformin", 7.45, 1.073, 320], ["Derosa (2004)", "pioglitazone", 6.8, 0.8, 45],
  ["Derosa (2004)", "rosiglitazone", 6.7, 0.9, 42], ["Baksi (2004)", "rosiglitazone", -1.2, 1.112, 218], ["Baksi (2004)", "placebo", 0.1, 1.036, 233],
  ["Rosenstock (2008)", "rosiglitazone", -1.17, 1.229, 59], ["Rosenstock (2008)", "placebo", -0.08, 1.208, 57], ["Zhu (2003)", "rosiglitazone", -1.9, 1.47, 210],
  ["Zhu (2003)", "placebo", -0.4, 1.3, 105], ["Yang (2003)", "rosiglitazone", -1.09, 1.65, 102], ["Yang (2003)", "metformin", -0.95, 1.5, 96],
  ["Vongthavaravat (2002)", "rosiglitazone", -1.1, 1.559, 164], ["Vongthavaravat (2002)", "sulfonylurea", 0.1, 0.992, 170],
  ["Oyama (2008)", "acarbose", -0.7, 0.8, 41], ["Oyama (2008)", "sulfonylurea", -0.3, 0.6, 43], ["Costa (1997)", "acarbose", -1.1, 0.36, 36],
  ["Costa (1997)", "placebo", -0.3, 0.7, 29], ["Hermansen (2007)", "sitagliptin", -0.3, 0.94, 106], ["Hermansen (2007)", "placebo", 0.27, 0.94, 106],
  ["Garber (2008)", "vildagliptin", -0.63, 1.034, 132], ["Garber (2008)", "placebo", 0.07, 1.08, 144], ["Alex (1998)", "metformin", 0.13, 1.428, 291],
  ["Alex (1998)", "sulfonylurea", 0.5, 1.45, 300], ["Johnston (1994)", "miglitol", -0.41, 1.072, 68], ["Johnston (1994)", "placebo", 0.33, 1.032, 63],
  ["Johnston (1998a)", "miglitol", -0.43, 0.954, 91], ["Johnston (1998a)", "placebo", 0.98, 1.311, 43], ["Kim (2007)", "rosiglitazone", -1.1, 1.341, 57],
  ["Kim (2007)", "metformin", -1.1, 1.139, 56], ["Johnston (1998b)", "miglitol", -0.12, 1.4, 49], ["Johnston (1998b)", "placebo", 0.56, 1.166, 34],
  ["Gonzalez-Ortiz (2004)", "metformin", -1.3, 1.861, 34], ["Gonzalez-Ortiz (2004)", "placebo", -0.9, 1.803, 37], ["Stucci (1996)", "benfluorex", 8.03, 1.29, 28],
  ["Stucci (1996)", "placebo", 8.26, 1.35, 30], ["Moulin (2006)", "benfluorex", -0.82, 1.028, 161], ["Moulin (2006)", "placebo", 0.19, 1.374, 156],
];

// Senn et al. (2013), the same treatments as reported effects: mean differences of HbA1c with their SEs (netmeta::Senn2013, in its order, with the treatments
// written in full). Willms1999 has three arms and so three rows. study, treatment 1, treatment 2, effect, SE
const SENN_COMPARISONS = [
  ["DeFronzo1995", "Metformin", "Placebo", -1.9, 0.1414], ["Lewin2007", "Metformin", "Placebo", -0.82, 0.0992],
  ["Willms1999", "Metformin", "Acarbose", -0.2, 0.3579], ["Davidson2007", "Rosiglitazone", "Placebo", -1.34, 0.1435],
  ["Wolffenbuttel1999", "Rosiglitazone", "Placebo", -1.1, 0.1141], ["Kipnes2001", "Pioglitazone", "Placebo", -1.3, 0.1268],
  ["Kerenyi2004", "Rosiglitazone", "Placebo", -0.77, 0.1078], ["Hanefeld2004", "Pioglitazone", "Metformin", 0.16, 0.0849],
  ["Derosa2004", "Pioglitazone", "Rosiglitazone", 0.1, 0.1831], ["Baksi2004", "Rosiglitazone", "Placebo", -1.3, 0.1014],
  ["Rosenstock2008", "Rosiglitazone", "Placebo", -1.09, 0.2263], ["Zhu2003", "Rosiglitazone", "Placebo", -1.5, 0.1624],
  ["Yang2003", "Rosiglitazone", "Metformin", -0.14, 0.2239], ["Vongthavaravat2002", "Rosiglitazone", "Sulfonylurea", -1.2, 0.1436],
  ["Oyama2008", "Acarbose", "Sulfonylurea", -0.4, 0.1549], ["Costa1997", "Acarbose", "Placebo", -0.8, 0.1432],
  ["Hermansen2007", "Sitagliptin", "Placebo", -0.57, 0.1291], ["Garber2008", "Vildagliptin", "Placebo", -0.7, 0.1273],
  ["Alex1998", "Metformin", "Sulfonylurea", -0.37, 0.1184], ["Johnston1994", "Miglitol", "Placebo", -0.74, 0.1839],
  ["Johnston1998a", "Miglitol", "Placebo", -1.41, 0.2235], ["Kim2007", "Rosiglitazone", "Metformin", 0, 0.2339],
  ["Johnston1998b", "Miglitol", "Placebo", -0.68, 0.2828], ["Gonzalez-Ortiz2004", "Metformin", "Placebo", -0.4, 0.4356],
  ["Stucci1996", "Benfluorex", "Placebo", -0.23, 0.3467], ["Moulin2006", "Benfluorex", "Placebo", -1.01, 0.1366],
  ["Willms1999", "Metformin", "Placebo", -1.2, 0.3758], ["Willms1999", "Acarbose", "Placebo", -1, 0.4669],
];

const table = (rows, names) => rows.map(row => Object.fromEntries(names.map((name, i) => [name, row[i]])));

/** The rows of the example of a measure, of study arms or of reported effects. None for IRR, and of reported effects only for MD */
export function networkExample(measure, data = "arms") {
  if (data === "effects") return measure === "MD" ? table(SENN_COMPARISONS, ["study", "treat1", "treat2", "effect", "se"]) : [];
  if (["OR", "RR", "RD"].includes(measure)) return table(DOGLIOTTI, ["study", "treatment", "events", "n"]);
  if (["MD", "SMD"].includes(measure)) return table(SENN, ["study", "treatment", "mean", "sd", "n"]);
  return [];
}
