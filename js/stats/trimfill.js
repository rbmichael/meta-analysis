// =============================================================================
// trimfill.js — Trim-and-Fill publication bias correction
// =============================================================================
// Implements the Duval & Tweedie (2000) Trim and Fill method using three
// rank-based estimators for the number of missing studies (k0):
//
//   L0 — Rank sum: k0 = (4·Sr − k(k+1)) / (2k−1)
//   R0 — Run test: k0 = (k − max_rank_on_smaller_side) − 1
//   Q0 — Chi-square: k0 = k − ½ − √(2k² − 4·Sr + ¼)
//
// Same algorithm as trimfill() for rma.uni() objects in metafor 5.2-1: the side, the ranks, k0 and the imputed effects. js/tests/harness/run-crosscheck.mjs
// compares them for random data and every τ² estimator except GENQ, SQGENQ and GENQM, with which metafor also pools by the custom weights.
// If all vi are equal, metafor stops with an error; here the side is counted (detectSide).
// As in metafor there is no result with fewer than 3 studies, if k0 does not settle, if the number under the root in Q0 is negative, or if R0 finds no effect on
// the smaller side: then filled is empty, convergence.converged is false and convergence.reason says why. trimFillProblem() in sections.js has the sentences.
//
// Exports
// -------
//   trimFill(studies, method, estimator, maxIter) → { filled, side, convergence }
//     studies   — array of { yi, vi, label } objects
//     method    — τ² estimator passed to meta() (default "DL")
//     estimator — "L0" | "R0" | "Q0" (default "L0")
//     maxIter   — convergence iteration cap (default 100)
//     filled holds the imputed studies only; the caller combines them with the
//     originals to form the augmented dataset.
//     side: where studies are missing, "left" or "right"; null if it was not determined
//
// Dependencies
// ------------
//   analysis.js    meta()
//   regression.js  metaRegression()

import { meta } from "./analysis.js";
import { metaRegression } from "./regression.js";

// ---------------------------------------------------------------------------
// Internal helper: stable argsort (ascending yi)
// ---------------------------------------------------------------------------
function argsort(arr) {
  return arr.map((v, i) => i).sort((a, b) => arr[a] - arr[b]);
}

// ---------------------------------------------------------------------------
// Internal helper: rank absolute values, ties broken by first occurrence
// (matches R's rank(ties.method="first"))
// ---------------------------------------------------------------------------
function rankAbs(absVals) {
  const k = absVals.length;
  const order = absVals.map((v, i) => i).sort((a, b) => absVals[a] - absVals[b]);
  const ranks = new Array(k);
  order.forEach((origIdx, ri) => { ranks[origIdx] = ri + 1; });
  return ranks;
}

// ---------------------------------------------------------------------------
// Internal helper: the side on which studies are missing, as in metafor: "right" if the effects fall with their standard errors, otherwise "left".
// The slope is that of the random-effects regression yi ~ 1 + sqrt(vi) with the chosen τ² estimator, not Egger's (weights 1/vi).
// If τ² did not converge, the slope at its last value counts. If all standard errors are equal there is no slope, and metafor stops with an error:
// here the side of the centre with more studies has too many.
// ---------------------------------------------------------------------------
function detectSide(studies, method, center) {
  const { beta: [, slope], se: [, error] } = metaRegression(studies.map(({ yi, vi }) => ({ yi, vi, mods: { se: Math.sqrt(vi) } })), [{ key: "se", type: "continuous" }], method);
  if (isFinite(slope)) return slope < -1e-10 * error ? "right" : "left";      // a slope of 0 has rounding errors, for effects that are symmetric
  const above = studies.filter(s => s.yi > center).length, below = studies.filter(s => s.yi < center).length;
  return above >= below ? "left" : "right";
}

// ---------------------------------------------------------------------------
// Duval & Tweedie (2000) Trim and Fill — L0, R0, Q0 estimators.
// See the top of the file for the differences from metafor.
// ---------------------------------------------------------------------------
export function trimFill(studies, method = "DL", estimator = "L0", maxIter = 100) {
  const noResult = (reason, side = null, iters = 0) => ({ filled: [], side, convergence: { converged: false, iters, maxIters: maxIter, reason, source: 'trimFill_' + estimator } });
  if (studies.length < 3) return noResult('few_studies');

  const k = studies.length;

  // ---- Initial center for side detection ----
  const initCenter = meta(studies, method).RE;
  if (!isFinite(initCenter)) return noResult('no_fit');

  // ---- Side detection ----
  const side = detectSide(studies, method, initCenter);
  const flip = side === "right" ? -1 : 1;   // negate if side="right"

  // ---- Work in flipped scale; sort ascending ----
  const flippedYi = studies.map(s => flip * s.yi);
  const sortedIdx = argsort(flippedYi);
  const yiSorted  = sortedIdx.map(i => flippedYi[i]);
  const viSorted  = sortedIdx.map(i => studies[i].vi);
  const stSorted  = sortedIdx.map(i => studies[i]);

  // ---- Iterative k0 estimation ----
  let k0       = 0;
  let center   = 0;   // center in the flipped scale
  let tau2Warm = null; // warm-start seed: previous iteration's converged τ²
  let tfIters  = 0;
  let settled  = false;

  for (; tfIters < maxIter; tfIters++) {
    const k0Prev = k0;

    // Trim k0 from the right end (largest values in flipped scale).
    const yiTrim = yiSorted.slice(0, k - k0);
    const viTrim = viSorted.slice(0, k - k0);
    const trimStudies = yiTrim.map((yi, i) => ({ yi, vi: viTrim[i] }));

    // tau2Warm passes the previous iteration's converged τ² as the starting
    // seed.  Between iterations only one study is removed/added, so the
    // solution barely moves — typically 1–3 Newton/fixed-point steps suffice
    // instead of the 50–100 cold-start iterations for REML/ML/PM/SJ.
    const m = meta(trimStudies, method, "normal", 0.05, tau2Warm);
    if (!isFinite(m.RE)) return noResult('no_fit', side, tfIters);
    tau2Warm = m.tau2;   // capture for next iteration
    center = m.RE;

    // Signed ranks of ALL k studies from the converged center.
    const deviations  = yiSorted.map(y => y - center);
    const absDevs     = deviations.map(d => Math.abs(d));
    const ranks       = rankAbs(absDevs);
    const signedRanks = deviations.map((d, i) => Math.sign(d) * ranks[i]);

    // Estimate k0 from signed ranks.
    let k0Raw;
    if (estimator === "L0") {
      const Sr = signedRanks.reduce((acc, r) => r > 0 ? acc + r : acc, 0);
      k0Raw = (4 * Sr - k * (k + 1)) / (2 * k - 1);
    } else if (estimator === "R0") {
      // Find the largest rank among the smaller (negative-deviation) side.
      // k0 = (k − that_rank) − 1.
      const negRanks = signedRanks.filter(r => r < 0).map(r => -r);
      if (negRanks.length === 0) return noResult('r0_one_side', side, tfIters);
      k0Raw = (k - Math.max(...negRanks)) - 1;
    } else {  // Q0
      const Sr = signedRanks.reduce((acc, r) => r > 0 ? acc + r : acc, 0);
      const disc = 2 * k * k - 4 * Sr + 0.25;
      if (disc < 0) return noResult('q0_disc_negative', side, tfIters);
      k0Raw = k - 0.5 - Math.sqrt(disc);
    }

    k0 = Math.max(0, Math.round(k0Raw));
    if (k0 === k0Prev) { settled = true; tfIters++; break; }
  }

  if (!settled) return noResult('max_iters', side, tfIters);
  const convergence = { converged: true, iters: tfIters, maxIters: maxIter, reason: null, source: 'trimFill_' + estimator };

  if (k0 === 0) return { filled: [], side, convergence };

  // ---- Build filled (mirror-image) studies ----
  // The k0 rightmost in the sorted-flipped scale are the trimmed excess.
  // Their mirrors are: filled_yi_flipped = 2·center − orig_yi_flipped.
  // Un-flip: filled_yi = flip * filled_yi_flipped.
  const toFill = stSorted.slice(k - k0);
  return {
    filled: toFill.map(orig => {
      const origFlipped   = flip * orig.yi;
      const filledFlipped = 2 * center - origFlipped;
      const yi = flip * filledFlipped;
      return { ...orig, yi, md: yi, label: orig.label + " (filled)", filled: true };
    }),
    side,
    convergence,
  };
}
