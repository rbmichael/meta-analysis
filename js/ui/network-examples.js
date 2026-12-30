// =============================================================================
// network-examples.js — the example data of Network mode, one row per study arm (leaf module)
//
// The studies are those of the R package metadat, with the names as they are written there. run-ui-network.mjs compares them with
// js/tests/crosscheck_network.json, which R wrote.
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

const table = (rows, names) => rows.map(row => Object.fromEntries(names.map((name, i) => [name, row[i]])));

/** The rows of the example for this measure; none for IRR */
export function networkExample(measure) {
  if (["OR", "RR", "RD"].includes(measure)) return table(DOGLIOTTI, ["study", "treatment", "events", "n"]);
  if (["MD", "SMD"].includes(measure)) return table(SENN, ["study", "treatment", "mean", "sd", "n"]);
  return [];
}
