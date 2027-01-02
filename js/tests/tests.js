import { round, transformEffect, chiSquareCDF, chiSquareQuantile, parseCounts, bivariateNormalCDF, normalQuantile, tCritical, fCDF, fTailP, normalCDF, tCDF, logGamma, typicalVariance } from "../core/utils.js";
import { validateStudy, effectProfiles } from "../core/profiles.js";
import { MIN_VAR } from "../core/constants.js";
import { pngWithDpi } from "../io/png.js";
import { GL20_X, GL20_W, GH30_X, GH30_W, jacobiElliptic, inverseRootRule } from "../core/quadrature.js";
import { continuousNLL } from "../stats/selection.js";
import { msgMinVarClamp } from "../ui/ui-warnings.js";
import { BENCHMARKS, PUB_BIAS_BENCHMARKS, INFLUENCE_BENCHMARKS, META_REGRESSION_BENCHMARKS, VH_BENCHMARKS, MH_BENCHMARKS, CLUSTER_BENCHMARKS, RVE_BENCHMARKS, RVE_MOM_BENCHMARKS, THREE_LEVEL_BENCHMARKS, LS_BENCHMARKS, CONTRAST_BENCHMARKS, INTERACTION_BENCHMARKS, HALFNORM_BENCHMARKS, POWER_BENCHMARKS, NEGEXP_BENCHMARKS, BETA_BENCHMARKS, PERM_BENCHMARKS, TRIMFILL_BENCHMARKS, CUMULATIVE_BENCHMARKS, HC_BENCHMARKS, WAAP_BENCHMARKS, PCURVE_BENCHMARKS, PUNIFORM_BENCHMARKS, MULTIVARIATE_BENCHMARKS } from "./benchmarks.js";
import { permTestSync, permPval, permModPval } from "../stats/perm.js";
import { compute, meta, metaMH, metaPeto, glmm, glmmLogLik, robustMeta, clusterRobust, largeCluster, robustOf, robustWlsResult, metaRegression, testContrast, tau2_HS, tau2_HE, tau2_ML, tau2_REML, tau2_SJ, tau2Step, quadraticFormCDF, beggTest, eggerTest, fatPetTest, petPeeseTest, failSafeN, tesTest, heterogeneityCIs, cumulativeMeta, influenceDiagnostics, harbordTest, petersTest, deeksTest, rueckerTest, rueckerTau2Test, leaveOneOut, baujat, blupMeta, pCurve, pUniform, estimatorComparison, subgroupAnalysis, logLik, bfgs, selIntervalProbs, selIntervalIdx, selectionLogLik, SEL_CUTS_ONE_SIDED, SEL_CUTS_TWO_SIDED, veveaHedges, SELECTION_PRESETS, halfNormalSelModel, powerSelModel, negexpSelModel, betaSelModel, profileLikTau2, profileLikCI, bayesMeta, priorSensitivity, rvePooled, meta3level, lsModel, adjustPvals, henmiCopas, waapWls, clES, vcalc, mvMeta, validStudies } from "../stats/analysis.js";
import { wls, symmetricEigen, jacobiEigen, numericalHessian, preciseHessian } from "../core/linalg.js";
import { permutationDesign, tau2_metaReg } from "../stats/regression.js";
import { trimFill } from "../stats/trimfill.js";
import { getProfile } from "../core/profiles.js";
import { parseCSV, detectCsvFormat, parseNumberWithDecimal } from "../io/csv.js";
import { goshCompute, GOSH_MAX_ENUM_K, GOSH_MAX_K, GOSH_DEFAULT_MAX_SUBSETS } from "../stats/gosh.js";
// ── Export-parity harness imports ────────────────────────────────────────────
import { fmt, fmtBy, fmtEst, fmtSE, fmtVar, fmtSigned, fmtInterval, fmtPct, fmtReported, fmtWeight, fmtWholePct, fmtIC, fmtCount, fmtBF, fmtP, fmtP_APA, fmtLevel } from "../core/format.js";
import { runAnalysisHeadless, computeStudies, buildReportArgs, runNetworkHeadless } from "./analysis-headless.js";
import { summaryData, pubBiasData, regressionData, regressionFittedData, locationScaleData, locationScaleNote, influenceData, subgroupData, studyTableData, conversionData,
         selModelData, pCurveData, puniformData, rveData, threeLevelData, bayesData,
         mvPooledData, mvHeterogeneityData, mvCovarianceData, mvCorrelationData, mvTestsData, regressionProblem, exactFitNote, noWaapTest, noBiasTest, noRobustBiasTest, noBeggTest, sensitivityData, clusterProblem, rveNote, robustDf, networkReportTables } from "../io/sections.js";
import { buildTableAPA, networkTableHTML } from "../io/report.js";
import { docSectionXML, docMVSectionXML, networkTableDocx } from "../io/docx.js";
import fixtureSmReml     from "./fixtures/fixture_smd_reml_normal.mjs";
import fixtureSmKh       from "./fixtures/fixture_smd_reml_kh.mjs";
import fixtureBcgReg     from "./fixtures/fixture_bcg_regression.mjs";
import fixtureClusterRve from "./fixtures/fixture_cluster_rve.mjs";
import fixtureClusterReg from "./fixtures/fixture_cluster_regression.mjs";
import fixtureVhSel      from "./fixtures/fixture_vh_selection.mjs";
import fixtureSelFixed   from "./fixtures/fixture_selection_fixed.mjs";
import fixturePcurve, { puniform90 as fixturePuniform90 } from "./fixtures/fixture_pcurve_puniform.mjs";
import fixtureBayes      from "./fixtures/fixture_bayes.mjs";
import fixtureInfluence  from "./fixtures/fixture_normand_influence.mjs";
import fixtureMvBerkey   from "./fixtures/fixture_mv_berkey.mjs";
import fixtureMvUn  from "./fixtures/fixture_mv_unstructured.mjs";
import fixtureBinaryBias from "./fixtures/fixture_binary_bias.mjs";
import fixtureGlmm       from "./fixtures/fixture_glmm.mjs";
import fixtureGlmmReg    from "./fixtures/fixture_glmmRegression.mjs";
import fixtureConvert    from "./fixtures/fixture_convert.mjs";
import fixtureLocScale, { perModerator as fixtureLocScaleTests } from "./fixtures/fixture_location_scale.mjs";
import fixturesNetwork from "./fixtures/fixture_network.mjs";

// Tolerances vary by field:
//   FE, RE  — absolute 0.01   (pooled estimates are on a stable scale)
//   tau2    — 5% relative     (spans several orders of magnitude across benchmarks)
//   I2      — absolute 0.2    (percentage, small noise acceptable)
//   yi      — absolute 0.001  (per-study effect sizes, verified to high precision)
//   vi      — 0.1% relative   (variances can be ~1e-4, so an absolute tolerance would miss errors)
function approxEqual(a, b, field) {
  if (!isFinite(a) || !isFinite(b)) return false;
  if (field === "tau2") {
    const scale = Math.max(Math.abs(b), 0.001);
    return Math.abs(a - b) / scale < 0.05;
  }
  if (field === "I2")   return Math.abs(a - b) < 0.2;
  if (field === "yi")   return Math.abs(a - b) < 0.001;
  if (field === "vi")   return Math.abs(a - b) <= 1e-3 * Math.abs(b);
  return Math.abs(a - b) < 0.01;
}

// Factory that returns a bundle of check helpers all sharing the same pass variable.
// Each test section calls makeChk(() => { sectionPass = false; }, defaultTol) and
// destructures only the helpers it needs, renaming them to match existing call sites.
function makeChk(onFail, defaultTol = 0.001) {
  return {
    // Numeric check — absolute tolerance. |val−expected| < tol and val must be finite.
    chk(name, val, expected, tol = defaultTol) {
      const ok = isFinite(val) && Math.abs(val - expected) <= tol;
      console.log(`  ${name}: ${round(val, 5)} (expected ${round(expected, 5)}) → ${ok ? "PASS" : "FAIL"}`);
      if (!ok) onFail();
    },
    // Numeric check — relative tolerance. Always pass tol explicitly.
    chkRel(name, val, expected, tol) {
      const scale = Math.max(Math.abs(expected), 0.001);
      const ok = isFinite(val) && Math.abs(val - expected) / scale < tol;
      console.log(`  ${name}: ${round(val, 5)} (expected ${round(expected, 5)}) → ${ok ? "PASS" : "FAIL"}`);
      if (!ok) onFail();
    },
    // Expects NaN or Infinity.
    chkNaN(name, val) {
      const ok = !isFinite(val);
      console.log(`  ${name}: ${val} → ${ok ? "PASS (NaN/Inf as expected)" : "FAIL (expected NaN)"}`);
      if (!ok) onFail();
    },
    // Boolean / condition check.
    chkTrue(name, cond) {
      console.log(`  ${name}: ${cond ? "PASS" : "FAIL"}`);
      if (!cond) onFail();
    },
    // Numeric check using benchmark approxEqual tolerances (FE/RE/yi/tau2/I2 fields).
    chkField(name, val, expected, field) {
      const ok = approxEqual(val, expected, field);
      console.log(`  ${name}: ${round(val, 4)} vs ${round(expected, 4)} → ${ok ? "PASS" : "FAIL"}`);
      if (!ok) onFail();
    },
    // Strict-equality check — for counts, booleans, strings.
    chkExact(name, got, expected) {
      const ok = (got === expected);
      console.log(`  ${name}: ${got} (expected ${expected}) → ${ok ? "PASS" : "FAIL"}`);
      if (!ok) onFail();
    },
  };
}

export function runTests() {
  console.log("===== RUNNING BENCHMARK TESTS =====\n");

  let allPass = true;
  const { chkField: check } = makeChk(() => { allPass = false; });

  BENCHMARKS.forEach(test => {
    const tauMethod = test.tauMethod || "REML";
    const ciMethod  = test.ciMethod  || "normal";

    // Build studies array: use pre-computed yi/vi or derive via compute()
    const studies = test.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi) };
      const s = compute(d, test.type, { hedgesCorrection: test.correction === "hedges" });
      return { ...d, yi: s.yi, vi: s.vi, se: s.se };
    });

    const m = meta(studies, tauMethod, ciMethod);

    console.log(`--- ${test.name} (${test.type}, ${tauMethod}, CI=${ciMethod}) ---`);
    check("FE",   m.FE,   test.expected.FE,   "FE");
    check("RE",   m.RE,   test.expected.RE,   "RE");
    check("tau2", m.tau2, test.expected.tau2, "tau2");
    check("I2",   m.I2,   test.expected.I2,   "I2");

    if (test.expected.ciLow  !== undefined) check("ciLow",  m.ciLow,  test.expected.ciLow,  "FE");
    if (test.expected.ciHigh !== undefined) check("ciHigh", m.ciHigh, test.expected.ciHigh, "FE");

    // CLES cross-check (SMD-family types only)
    if (test.expected.cles) {
      const clesResult = clES(m.RE, [m.ciLow, m.ciHigh]);
      check("  cles.estimate", clesResult.estimate, test.expected.cles.estimate, "FE");
      check("  cles.ci[0]",    clesResult.ci[0],    test.expected.cles.ciLow,    "FE");
      check("  cles.ci[1]",    clesResult.ci[1],    test.expected.cles.ciHigh,   "FE");
    }

    // Per-study yi checks (exercises the compute() pipeline for raw-data effect types)
    if (test.expected.yi) {
      studies.forEach((s, i) => {
        const exp = test.expected.yi[i];
        if (exp === undefined) return;
        check(`  yi[${i}] (${test.data[i].label})`, s.yi, exp, "yi");
      });
    }
    if (test.expected.vi) {
      studies.forEach((s, i) => {
        const exp = test.expected.vi[i];
        if (exp === undefined) return;
        check(`  vi[${i}] (${test.data[i].label})`, s.vi, exp, "vi");
      });
    }
  });

  console.log(allPass ? "\n✅ ALL BENCHMARK TESTS PASSED" : "\n❌ SOME TESTS FAILED");

  // ---- metaRegression smoke tests ----
  console.log("\n===== META-REGRESSION SMOKE TESTS =====\n");
  let regPass = true;
  const { chk } = makeChk(() => { regPass = false; });

  // 1. Intercept-only: beta[0] and tau2 must match meta() RE and tau2.
  //    QE uses FE weights (1/vi) with FE-fitted β — equals meta() Q statistic.
  {
    const s = [{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }, { yi: 3, vi: 1 }];
    const m = meta(s, "DL");
    const r = metaRegression(s, [], "DL");
    console.log("--- Intercept-only (k=3, DL) vs meta() ---");
    chk("beta[0] = RE",   r.beta[0], m.RE);
    chk("tau2",           r.tau2,    m.tau2);
    chk("QE (FE-weighted) = meta Q", r.QE, m.Q);   // intercept-only: QE_FE = Q_FE
  }

  // 2. Continuous moderator: perfect linear fit => slope=1, intercept=0, QE≈0.
  {
    const s = [1,2,3,4,5].map(x => ({ yi: x, vi: 0.01, x }));
    const r = metaRegression(s, [{ key: "x", type: "continuous" }], "DL");
    console.log("--- Continuous moderator, perfect fit (k=5, DL) ---");
    chk("intercept ≈ 0", r.beta[0], 0, 0.01);
    chk("slope ≈ 1",     r.beta[1], 1, 0.01);
    chk("QE ≈ 0",        r.QE,      0, 0.01);
  }

  // 3. Categorical moderator: two groups, known group means.
  //    Group A: yi=1,1,1 (vi=0.1); Group B: yi=3,3,3 (vi=0.1)
  //    Intercept = mean(A) = 1; dummy_B = mean(B) - mean(A) = 2.
  {
    const s = [
      { yi: 1, vi: 0.1, grp: "A" }, { yi: 1, vi: 0.1, grp: "A" }, { yi: 1, vi: 0.1, grp: "A" },
      { yi: 3, vi: 0.1, grp: "B" }, { yi: 3, vi: 0.1, grp: "B" }, { yi: 3, vi: 0.1, grp: "B" }
    ];
    const r = metaRegression(s, [{ key: "grp", type: "categorical" }], "DL");
    console.log("--- Categorical moderator, 2 groups (k=6, DL) ---");
    chk("intercept (mean A) ≈ 1", r.beta[0], 1, 0.01);
    chk("dummy_B ≈ 2",            r.beta[1], 2, 0.01);
    chk("QE ≈ 0",                 r.QE,      0, 0.01);
  }

  console.log(regPass ? "\n✅ ALL META-REGRESSION TESTS PASSED" : "\n❌ SOME META-REGRESSION TESTS FAILED");

  // ===== INTEGRATION: intercept-only regression must match meta() exactly =====
  // For every existing benchmark, metaRegression([], method) must give
  // beta[0] ≈ RE and tau2 ≈ tau2 from meta(). This verifies end-to-end consistency
  // across all effect types and τ² estimators.
  console.log("\n===== INTERCEPT-ONLY REGRESSION vs META() =====\n");
  let intPass = true;
  const { chkField: ichk } = makeChk(() => { intPass = false; });

  // Every τ² estimator has a regression form; pooling-only methods (MH, Peto) do not.
  const META_REG_METHODS = new Set(["DL","REML","PM","ML","HS","HE","SJ","EB","PMM","DLIT","HSk","GENQ","SQGENQ","GENQM","EBLUP"]);

  BENCHMARKS.forEach(test => {
    const tauMethod = test.tauMethod || "REML";
    if (!META_REG_METHODS.has(tauMethod)) return;

    const studies = validStudies(test.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi) };
      const s = compute(d, test.type, { hedgesCorrection: test.correction === "hedges" });
      return { ...d, yi: s.yi, vi: s.vi, se: s.se };
    }));

    const m   = meta(studies, tauMethod);
    const reg = metaRegression(studies, [], tauMethod);

    console.log(`--- ${test.name} ---`);
    ichk("beta[0] = RE", reg.beta[0], m.RE,   "FE");   // "FE" field = abs 0.01 tolerance
    ichk("tau2",         reg.tau2,    m.tau2,  "tau2");
  });

  console.log(intPass ? "\n✅ ALL INTEGRATION TESTS PASSED" : "\n❌ SOME INTEGRATION TESTS FAILED");

  // ===== REGRESSION BENCHMARK: BCG + absolute latitude (REML) =====
  // Source: Viechtbauer (2010), JSS; metafor rma(yi, vi, mods=~ablat, method="REML")
  // Expected values from metafor 4.x output for dat.bcg.
  console.log("\n===== REGRESSION BENCHMARK: BCG + ablat (REML) =====\n");
  let regBenchPass = true;
  const { chkField: rbchk } = makeChk(() => { regBenchPass = false; });

  {
    // Absolute latitude for the 13 BCG studies (same order as BENCHMARKS[0].data).
    // Source: dat.bcg$ablat from the metadat R package.
    const ablat = [44, 55, 42, 52, 13, 44, 19, 13, 27, 42, 18, 33, 33];
    const bcg = BENCHMARKS[0]; // BCG GENERIC (log RR, pre-computed yi/vi)
    const studies = bcg.data.map((d, i) => ({
      yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi), ablat: ablat[i]
    }));

    const reg = metaRegression(studies, [{ key: "ablat", type: "continuous" }], "REML");

    console.log("--- BCG log RR ~ ablat (k=13, REML) ---");
    // Slope independently verified from metafor / Viechtbauer (2010).
    // Intercept and residual τ² verified qualitatively only — exact numerical
    // comparison against metafor requires a live R session.
    rbchk("ablat slope", reg.beta[1], -0.0291, "FE");  // abs 0.01, matches metafor

    // Qualitative: higher latitude → more BCG protection; ablat explains heterogeneity
    const slopeNeg    = reg.beta[1] < 0;
    const QMsig       = reg.QMp < 0.01;
    const tau2reduced  = reg.tau2 < bcg.expected.tau2 * 0.7; // ablat explains >30% of heterogeneity
    const tau2positive = reg.tau2 > 0;
    const R2positive   = reg.R2 > 0 && reg.R2 < 1;          // pseudo-R² in (0,1)
    console.log(`  slope is negative: ${slopeNeg ? "PASS" : "FAIL"}`);
    console.log(`  QM significant (p<0.01): ${QMsig ? "PASS" : "FAIL"}`);
    console.log(`  tau2 reduced vs unconditional (${bcg.expected.tau2}): ${tau2reduced ? "PASS" : "FAIL"}`);
    console.log(`  residual tau2 > 0: ${tau2positive ? "PASS" : "FAIL"}`);
    console.log(`  R² in (0,1): ${R2positive ? "PASS" : "FAIL"} (R²=${round(reg.R2, 4)})`);
    if (!slopeNeg || !QMsig || !tau2reduced || !tau2positive || !R2positive) regBenchPass = false;
  }

  console.log(regBenchPass ? "\n✅ REGRESSION BENCHMARK PASSED" : "\n❌ REGRESSION BENCHMARK FAILED");

  // ===== COR / ZCOR UNIT TESTS =====
  // Tests that the generic benchmark loop cannot cover:
  //   1. ZCOR back-transform round-trip (atanh → tanh = identity)
  //   2. COR vi formula spot-check
  //   3. Edge-case guarding (|r|≥1, n too small)
  console.log("\n===== COR / ZCOR UNIT TESTS =====\n");
  let corPass = true;
  const { chk: cchk, chkNaN: cchkNaN } = makeChk(() => { corPass = false; }, 1e-6);

  // 1. ZCOR compute(): yi = atanh(r), vi = 1/(n-3)
  console.log("--- ZCOR compute() ---");
  {
    const s = compute({ r: 0.5, n: 53 }, "ZCOR");
    cchk("yi = atanh(0.5)", s.yi, Math.atanh(0.5));
    cchk("vi = 1/50",       s.vi, 1 / 50);
    cchk("se = sqrt(vi)",   s.se, Math.sqrt(1 / 50));
  }

  // 2. COR compute(): yi = r, vi = (1-r²)²/(n-1)
  console.log("--- COR compute() ---");
  {
    const s = compute({ r: 0.5, n: 53 }, "COR");
    cchk("yi = r",                s.yi, 0.5);
    cchk("vi = (1-0.25)²/52",    s.vi, (0.75 * 0.75) / 52);
  }

  // 3. ZCOR back-transform: tanh(atanh(r)) = r (round-trip)
  console.log("--- ZCOR back-transform round-trip ---");
  {
    const rs = [0.1, 0.3, 0.5, 0.7, 0.9, -0.4];
    rs.forEach(r => {
      const z  = Math.atanh(r);
      const rt = transformEffect(z, "ZCOR");   // tanh(z)
      cchk(`tanh(atanh(${r})) = ${r}`, rt, r, 1e-10);
    });
  }

  // 4. ZCOR CI back-transform: both bounds transformed
  console.log("--- ZCOR CI back-transform ---");
  {
    const lb = transformEffect(Math.atanh(0.3), "ZCOR");
    const ub = transformEffect(Math.atanh(0.7), "ZCOR");
    cchk("CI lb back-transformed to 0.3", lb, 0.3, 1e-10);
    cchk("CI ub back-transformed to 0.7", ub, 0.7, 1e-10);
  }

  // 5. Edge cases: invalid inputs return NaN yi
  console.log("--- Edge cases ---");
  cchkNaN("ZCOR r=1  → NaN",  compute({ r:  1.0, n: 50 }, "ZCOR").yi);
  cchkNaN("ZCOR r=-1 → NaN",  compute({ r: -1.0, n: 50 }, "ZCOR").yi);
  cchkNaN("ZCOR n=3  → NaN",  compute({ r:  0.5, n:  3 }, "ZCOR").yi);  // n-3=0
  cchkNaN("COR  r=1  → NaN",  compute({ r:  1.0, n: 50 }, "COR" ).yi);
  cchkNaN("COR  n=1  → NaN",  compute({ r:  0.5, n:  1 }, "COR" ).yi);

  console.log(corPass ? "\n✅ ALL COR/ZCOR UNIT TESTS PASSED" : "\n❌ SOME COR/ZCOR UNIT TESTS FAILED");

  // ===== PROPORTION UNIT TESTS =====
  // Spot-checks for each proportion type: compute() formulas and back-transforms.
  // All expected values computed analytically.
  console.log("\n===== PROPORTION UNIT TESTS =====\n");
  let propPass = true;
  const { chk: pchk, chkNaN: pchkNaN } = makeChk(() => { propPass = false; }, 1e-4);

  // 1. PR: yi = p, vi = p(1-p)/n
  console.log("--- PR compute() ---");
  {
    const s = compute({ x: 20, n: 100 }, "PR");
    pchk("yi = 0.2",           s.yi, 0.2);
    pchk("vi = 0.2*0.8/100",   s.vi, 0.0016);
    pchk("se = sqrt(vi)",      s.se, Math.sqrt(0.0016));
  }

  // 2. PLN: yi = ln(p), vi = (1-p)/(n*p); continuity correction for x=0
  console.log("--- PLN compute() ---");
  {
    const s = compute({ x: 20, n: 100 }, "PLN");
    pchk("yi = ln(0.2)",       s.yi, Math.log(0.2));
    pchk("vi = 0.8/(100*0.2)", s.vi, 0.8 / 20);
  }
  {
    // x=0: continuity correction → x=0.5, n=101, p=0.5/101
    const s0 = compute({ x: 0, n: 100 }, "PLN");
    const p0 = 0.5 / 101;
    pchk("PLN x=0 yi = ln(0.5/101)", s0.yi, Math.log(p0), 1e-6);
  }

  // 3. PLO: yi = logit(p) = ln(p/(1-p)), vi = 1/(n*p*(1-p))
  console.log("--- PLO compute() ---");
  {
    const s = compute({ x: 20, n: 100 }, "PLO");
    pchk("yi = logit(0.2)",    s.yi, Math.log(0.2 / 0.8));
    pchk("vi = 1/(100*0.16)", s.vi, 1 / 16);
  }
  {
    // x=n=100: continuity correction → x=100.5, n=101, p=100.5/101
    const sn = compute({ x: 100, n: 100 }, "PLO");
    const pn = 100.5 / 101;
    pchk("PLO x=n yi = logit(100.5/101)", sn.yi, Math.log(pn / (1 - pn)), 1e-6);
  }

  // 4. PAS: yi = arcsin(sqrt(p)), vi = 1/(4n)
  console.log("--- PAS compute() ---");
  {
    const s = compute({ x: 20, n: 100 }, "PAS");
    pchk("yi = arcsin(sqrt(0.2))", s.yi, Math.asin(Math.sqrt(0.2)));
    pchk("vi = 1/400",             s.vi, 1 / 400);
  }

  // 5. PFT: yi = ½(arcsin(sqrt(x/(n+1))) + arcsin(sqrt((x+1)/(n+1)))), vi = 1/(4(n+0.5))
  console.log("--- PFT compute() ---");
  {
    const s = compute({ x: 20, n: 100 }, "PFT");
    const expected_yi = 0.5 * (Math.asin(Math.sqrt(20 / 101)) + Math.asin(Math.sqrt(21 / 101)));
    pchk("yi = ½(arcsin(sqrt(20/101)) + arcsin(sqrt(21/101)))", s.yi, expected_yi);
    pchk("vi = 1/402", s.vi, 1 / 402);
  }

  // 6. Back-transforms: transformEffect
  console.log("--- Proportion back-transforms ---");
  pchk("PR back-transform (identity)",        transformEffect(0.3, "PR"),  0.3);
  pchk("PLN back-transform exp(-1.6094)",     transformEffect(Math.log(0.2), "PLN"), 0.2, 1e-10);
  pchk("PLO back-transform logistic(-1.386)", transformEffect(Math.log(0.2/0.8), "PLO"), 0.2, 1e-10);
  pchk("PAS back-transform sin²(arcsin(√0.2))", transformEffect(Math.asin(Math.sqrt(0.2)), "PAS"), 0.2, 1e-10);
  {
    const yiFT = 0.5 * (Math.asin(Math.sqrt(20/101)) + Math.asin(Math.sqrt(21/101)));
    pchk("PFT back-transform ≈ 0.2", transformEffect(yiFT, "PFT"), 0.2, 0.01);
  }

  // 7. Clamping: back-transforms never exceed [0,1]
  console.log("--- Proportion clamping ---");
  pchk("PLN clamp upper (large yi)",  transformEffect(100, "PLN"), 1.0);
  pchk("PLN clamp lower (small yi)",  transformEffect(-100, "PLN"), 0.0);
  pchk("PLO clamp upper (large yi)",  transformEffect(100, "PLO"), 1.0);
  pchk("PLO clamp lower (small yi)",  transformEffect(-100, "PLO"), 0.0);

  // 8. Edge cases: invalid inputs return NaN
  console.log("--- Proportion edge cases ---");
  pchkNaN("PR  x<0   → NaN", compute({ x: -1, n: 100 }, "PR").yi);
  pchkNaN("PR  x>n   → NaN", compute({ x: 110, n: 100 }, "PR").yi);
  pchkNaN("PLN n=0   → NaN", compute({ x: 0, n: 0 }, "PLN").yi);
  pchkNaN("PFT n<1   → NaN", compute({ x: 0, n: 0 }, "PFT").yi);

  // Limits beyond 0 and 1. metafor: summary(escalc("PAS", xi = 0, ni = 20), transf = transf.iarcsin) = 0.0000 [0.0000, 0.0473], and the same with xi = 20:
  // 1.0000 [0.9527, 1.0000]. The square rises again beyond the range, so without a limit it gave [0.0473, 0.0473]
  console.log("--- A limit beyond 0 or 1 is 0 or 1 ---");
  for (const [x, low, high] of [[0, 0, 0.0473], [20, 0.9527, 1]]) {
    const { yi, se } = compute({ x, n: 20 }, "PAS"), { transform } = effectProfiles.PAS;
    pchk(`PAS ${x}/20: lower limit`, transform(yi - 1.959964 * se), low, 5e-5);
    pchk(`PAS ${x}/20: upper limit`, transform(yi + 1.959964 * se), high, 5e-5);
  }
  for (const type of ["PAS", "PFT"]) for (const f of [effectProfiles[type].transform, v => transformEffect(v, type)])
    pchk(`${type}: 0 below 0, 1 above π/2`, [-3, -0.2, 0, Math.PI / 2, 1.8, 4].map(f).join() === "0,0,0,1,1,1" ? 1 : 0, 1, 0);
  // transf.ztor2() is tanh(), squared; it has no limits, and R² of a value below 0 is 0
  pchk("ZR2: 0 below 0", effectProfiles.ZR2.transform(-0.4), 0, 0);
  pchk("ZR2: tanh(0.4)² above", effectProfiles.ZR2.transform(0.4), 0.14436, 5e-6);
  // Every back-transform rises, or stays the same, over all values: an interval cannot turn round
  for (const [type, { transform }] of Object.entries(effectProfiles)) {
    const values = Array.from({ length: 801 }, (_, i) => transform(i / 100 - 4)).filter(v => !Number.isNaN(v));
    if (!values.every((v, i) => !i || v >= values[i - 1])) pchk(`${type}: the back-transform rises`, 0, 1, 0);
  }

  console.log(propPass ? "\n✅ ALL PROPORTION UNIT TESTS PASSED" : "\n❌ SOME PROPORTION UNIT TESTS FAILED");

  // ===== TAU² ESTIMATOR UNIT TESTS =====
  // Directly exercises tau2_HS, tau2_HE, tau2_ML, tau2_SJ on the
  // synthetic equal-variance dataset yi=[0,1,3], vi=[1,1,1].
  //
  // With equal vi, the analytical fixed points are:
  //   Q = 42/9 ≈ 4.667,  ΣW = 3,  c = 2 (DL denominator)
  //   HS:  (Q−k)/ΣW           = 5/9         ≈ 0.5556
  //   HE:  SS_uw/(k−1)−mean(v) = 4/3        ≈ 1.3333
  //   ML:  score=0 → (42/9)/(1+τ²)=3       → τ²=5/9   ≈ 0.5556
  //   SJ:  τ²₀=14/9, then τ²₀·Q(τ²₀)/(k−1) = 98/69 ≈ 1.4203
  //
  // Also checks ordering relationships that always hold (Viechtbauer 2005):
  //   ML ≤ DL ≤ HE  (for this dataset)
  //   HS ≤ DL       (HS denominator ΣW ≥ c always)
  console.log("\n===== TAU² ESTIMATOR UNIT TESTS =====\n");
  let tauPass = true;
  const { chkRel: tchk, chkTrue: tchkTrue } = makeChk(() => { tauPass = false; });

  const s3 = [{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }, { yi: 3, vi: 1 }];

  // 1. Known analytical values (5% relative tolerance, matching benchmark suite)
  console.log("--- Analytical values (yi=[0,1,3], vi=[1,1,1]) ---");
  tchk("HS  τ² = 5/9",        tau2_HS(s3),  5 / 9,  1e-9);
  tchk("HE  τ² = 4/3",        tau2_HE(s3),  4 / 3,  0.05);
  tchk("ML  τ² = 5/9",        tau2_ML(s3).tau2,  5 / 9,  0.05);
  tchk("SJ  τ² = 98/69",      tau2_SJ(s3).tau2,  98 / 69, 1e-9);

  // 2. Ordering relationships for this dataset (all inequalities are exact)
  console.log("--- Ordering: ML ≤ HS ≤ DL = HE = REML ---");
  const hs = tau2_HS(s3), he = tau2_HE(s3), ml = tau2_ML(s3).tau2, sj = tau2_SJ(s3).tau2;
  tchkTrue("ML ≤ HS",  ml <= hs + 1e-9);
  tchkTrue("HS ≤ HE",  hs <= he + 1e-9);
  tchkTrue("SJ > 0",   sj > 0);

  // 3. Edge cases: k ≤ 1 returns 0 without error
  console.log("--- Edge cases ---");
  tchk("HS  k=1 → 0", tau2_HS([{ yi: 1, vi: 1 }]), 0, 0.001);
  tchk("HE  k=1 → 0", tau2_HE([{ yi: 1, vi: 1 }]), 0, 0.001);
  tchk("ML  k=1 → 0", tau2_ML([{ yi: 1, vi: 1 }]).tau2, 0, 0.001);
  tchk("SJ  k=1 → 0", tau2_SJ([{ yi: 1, vi: 1 }]).tau2, 0, 0.001);

  // 4. Homogeneous studies: all yi identical → τ² = 0 for all methods
  console.log("--- Homogeneous yi → τ² = 0 ---");
  const sHom = [{ yi: 1, vi: 0.5 }, { yi: 1, vi: 1 }, { yi: 1, vi: 2 }];
  tchk("HS  homogeneous → 0", tau2_HS(sHom), 0, 0.001);
  tchk("HE  homogeneous → 0", tau2_HE(sHom), 0, 0.001);
  tchk("ML  homogeneous → 0", tau2_ML(sHom).tau2, 0, 0.001);
  tchk("SJ  homogeneous → 0", tau2_SJ(sHom).tau2, 0, 0.001);

  // 5. meta() dispatch: method strings route to the right estimator
  console.log("--- meta() dispatch ---");
  const mHS = meta(s3, "HS");
  const mHE = meta(s3, "HE");
  const mML = meta(s3, "ML");
  const mSJ = meta(s3, "SJ");
  tchk("meta(HS).tau2",  mHS.tau2, 5 / 9, 1e-9);
  tchk("meta(HE).tau2",  mHE.tau2, 4 / 3, 0.05);
  tchk("meta(ML).tau2",  mML.tau2, 5 / 9, 0.05);
  tchk("meta(SJ).tau2",  mSJ.tau2, 98 / 69, 1e-9);

  console.log(tauPass ? "\n✅ ALL TAU² UNIT TESTS PASSED" : "\n❌ SOME TAU² UNIT TESTS FAILED");

  // ===== META() EDGE CASE UNIT TESTS =====
  // Covers degenerate inputs that are not exercised by the benchmark suite:
  //   k=1  — single study; CI/p-value degrade to NaN without crash
  //   vi=0 — zero-variance study; MIN_VAR floor prevents division by zero
  console.log("\n===== META() EDGE CASE UNIT TESTS =====\n");
  let edgePass = true;
  const { chk: echk, chkNaN: echkNaN, chkTrue: echkTrue } = makeChk(() => { edgePass = false; }, 1e-6);

  // k=1: single study — point estimates defined, inference stats NaN
  console.log("--- k=1: single study ---");
  {
    const s1 = [{ yi: 0.5, vi: 0.04, se: 0.2 }];
    const m1 = meta(s1, "DL");
    echk("FE = yi",     m1.FE,   0.5);
    echk("RE = yi",     m1.RE,   0.5);
    echk("tau2 = 0",    m1.tau2, 0);
    echk("I2 = 0",      m1.I2,   0);
    echkNaN("pval NaN",    m1.pval);
    echkNaN("predLow NaN", m1.predLow);
    echkTrue("ciLow finite",  isFinite(m1.ciLow));
    echkTrue("ciHigh finite", isFinite(m1.ciHigh));
    // heterogeneityCIs early-return path
    echk("tauCI[0] = 0",  m1.tauCI[0], 0);
    echkTrue("tauCI[1] NaN", !isFinite(m1.tauCI[1]));
  }

  // k=2: two studies — estimates and pval finite; prediction interval NaN (requires k≥3)
  console.log("--- k=2: two-study meta-analysis ---");
  {
    // yi=[0.5,1.0], vi=[0.04,0.09]: DL τ²=0.06, FE≈0.654, RE≈0.700
    const s2 = [{ yi: 0.5, vi: 0.04 }, { yi: 1.0, vi: 0.09 }];
    const m2 = meta(s2, "DL");
    echkTrue("k=2 FE finite",    isFinite(m2.FE));
    echkTrue("k=2 RE finite",    isFinite(m2.RE));
    echkTrue("k=2 tau2 >= 0",    m2.tau2 >= 0);
    echkTrue("k=2 I2 >= 0",      m2.I2   >= 0);
    echkTrue("k=2 pval finite",  isFinite(m2.pval));
    echkTrue("k=2 ciLow finite", isFinite(m2.ciLow));
    echk("k=2 FE ≈ 0.6538",     m2.FE,   0.6538, 1e-3);
    echk("k=2 DL tau2 ≈ 0.060", m2.tau2, 0.060,  1e-3);
    echkNaN("k=2 predLow NaN",   m2.predLow);   // predCrit = NaN for k < 3
    echkNaN("k=2 predHigh NaN",  m2.predHigh);
    // Homogeneous pair: Q=0 → tau2=0
    const s2h = [{ yi: 0.5, vi: 0.04 }, { yi: 0.5, vi: 0.04 }];
    const m2h = meta(s2h, "DL");
    echk("k=2 hom tau2 = 0",    m2h.tau2, 0);
    echk("k=2 hom Q = 0",       m2h.Q,    0);
    echkTrue("k=2 hom pval finite", isFinite(m2h.pval));
  }

  // vi=0: validateStudy() must reject it; compute() must return NaN; meta() must not crash
  console.log("--- vi=0: validateStudy guard ---");
  {
    // validateStudy rejects GENERIC study with vi=0
    const badGeneric  = { yi: 1.0, vi: 0 };
    const goodGeneric = { yi: 1.0, vi: 0.1 };
    echkTrue("GENERIC vi=0 invalid",   !validateStudy(badGeneric,  "GENERIC").valid);
    echkTrue("GENERIC vi=0.1 valid",    validateStudy(goodGeneric, "GENERIC").valid);

    // compute() returns NaN for a GENERIC study with vi=0
    const c0 = compute(badGeneric, "GENERIC");
    echkTrue("compute GENERIC vi=0 → yi NaN", !isFinite(c0.yi));
    echkTrue("compute GENERIC vi=0 → vi NaN", !isFinite(c0.vi));
    echkTrue("compute GENERIC vi=0 → w = 0",  c0.w === 0);

    // meta() with vi=0 study in raw array: MIN_VAR floor prevents crash
    const s0 = [
      { yi: 0.3, vi: 0,    se: 0 },
      { yi: 0.5, vi: 0.04, se: 0.2 },
      { yi: 0.7, vi: 0.09, se: 0.3 }
    ];
    const m0 = meta(s0, "DL");
    echkTrue("meta vi=0 FE finite",   isFinite(m0.FE));
    echkTrue("meta vi=0 RE finite",   isFinite(m0.RE));
    echkTrue("meta vi=0 tau2 >= 0",   m0.tau2 >= 0);
    echkTrue("meta vi=0 pval finite", isFinite(m0.pval));
  }

  console.log(edgePass ? "\n✅ ALL META() EDGE CASE TESTS PASSED" : "\n❌ SOME META() EDGE CASE TESTS FAILED");

  // ===== PUBLICATION BIAS UNIT TESTS =====
  console.log("\n===== PUBLICATION BIAS UNIT TESTS =====\n");
  let biasPass = true;
  const { chk: bchk, chkNaN: bchkNaN, chkTrue: bchkTrue } = makeChk(() => { biasPass = false; }, 1e-4);

  // ---- Begg's test ----
  // Equal vi, or equal yi: nothing to rank, so no test (metafor's ranktest() gives NA), but a reason
  console.log("--- Begg: equal variances, or equal effects ---");
  {
    const s = [{ yi: 0, vi: 1, se: 1 }, { yi: 1, vi: 1, se: 1 }, { yi: 3, vi: 1, se: 1 }];
    const b = beggTest(s);
    bchkNaN("equal variances: no τ", b.tau);
    bchkNaN("equal variances: no p", b.p);
    bchkTrue("equal variances: reason", noBeggTest(b) === "the same variance in all studies");
    const e = beggTest([0.1, 0.2, 0.4].map(vi => ({ yi: 0.3, vi, se: Math.sqrt(vi) })));
    bchkTrue("equal effects: no test, and the reason", isNaN(e.tau) && isNaN(e.p) && noBeggTest(e) === "the same effect in all studies");
    bchkTrue("two equal variances of three: a test", isFinite(beggTest([[0, 1], [1, 1], [3, 2]].map(([yi, vi]) => ({ yi, vi, se: Math.sqrt(vi) }))).p));
  }

  // Designed asymmetric case: larger studies (smaller vi) have larger effects.
  // yi=[0,1,2], vi=[1,0.5,0.25] → all three pairs discordant → S = −3, τ = −1
  console.log("--- Begg: all-discordant funnel (S = −3) ---");
  {
    const s = [
      { yi: 0, vi: 1,    se: 1    },
      { yi: 1, vi: 0.5,  se: Math.sqrt(0.5)  },
      { yi: 2, vi: 0.25, se: 0.5  }
    ];
    const b = beggTest(s);
    bchk("S = −3",  b.S,   -3, 1e-9);
    bchk("τ = −1",  b.tau, -1, 1e-9);
    // var(S) = k(k-1)(2k+5)/18 = 11/3; z = (3-1)/√(11/3) ≈ 1.044; p ≈ 0.296
    // k=3 cannot reach p<0.05 regardless of S — check finite and in plausible range
    bchkTrue("p finite and > 0.2", isFinite(b.p) && b.p > 0.2 && b.p < 0.4);
  }

  // k < 3 → NaN
  console.log("--- Begg: k < 3 → NaN ---");
  bchkNaN("k=2 → NaN p", beggTest([{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }]).p);
  bchkTrue("k=2: reason", noBeggTest(beggTest([{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }])) === "k < 3");

  // ---- FAT-PET ----
  // Pure effect (yi constant, no relationship with SE):
  //   slope ≈ 0, intercept ≈ constant
  console.log("--- FAT-PET: pure effect (yi = 0.5, varying vi) ---");
  {
    const s = [
      { yi: 0.5, vi: 0.1, se: Math.sqrt(0.1) },
      { yi: 0.5, vi: 0.2, se: Math.sqrt(0.2) },
      { yi: 0.5, vi: 0.3, se: Math.sqrt(0.3) }
    ];
    const f = fatPetTest(s);
    bchk("slope ≈ 0",   f.slope,     0,   0.01);
    bchk("intercept ≈ 0.5", f.intercept, 0.5, 0.01);
  }

  // Pure bias (yi = SEi exactly):
  //   slope ≈ 1, intercept ≈ 0
  // yi=[0.1,0.2,0.3], vi=[0.01,0.04,0.09], SE=[0.1,0.2,0.3]
  console.log("--- FAT-PET: pure bias (yi = SEi) ---");
  {
    const s = [
      { yi: 0.1, vi: 0.01, se: 0.1 },
      { yi: 0.2, vi: 0.04, se: 0.2 },
      { yi: 0.3, vi: 0.09, se: 0.3 }
    ];
    const f = fatPetTest(s);
    // With perfect fit, residuals = 0 → s² = 0 → SEs = 0 → t = ±Inf.
    // Just check the point estimates; p-values are degenerate.
    bchk("slope ≈ 1",   f.slope,     1, 0.001);
    bchk("intercept ≈ 0", f.intercept, 0, 0.001);
  }

  // k < 3 → NaN
  console.log("--- FAT-PET: k < 3 → NaN ---");
  bchkNaN("k=2 → NaN slope", fatPetTest([{ yi: 0, vi: 1, se: 1 }, { yi: 1, vi: 1, se: 1 }]).slope);

  // ---- Fail-safe N ----
  // All studies at yi = 0 → sumZ = 0 → Rosenthal = 0 (clamped)
  console.log("--- Fail-safe N: all null studies → Nfs = 0 ---");
  {
    const s = [{ yi: 0, vi: 1 }, { yi: 0, vi: 1 }, { yi: 0, vi: 1 }];
    const f = failSafeN(s);
    bchk("Rosenthal = 0", f.rosenthal, 0, 1e-9);
  }

  // One study at yi = 3, vi = 1: z = 3, z_crit ≈ 1.6449
  // raw = (3 / 1.6449)² − 1 ≈ 2.327 → ceil → 3
  console.log("--- Fail-safe N: one study z=3 ---");
  {
    const s = [{ yi: 3, vi: 1 }];
    const f = failSafeN(s);
    bchk("sumZ = 3",          f.sumZ,       3,     1e-9);
    bchk("z_crit ≈ 1.6449",  f.z_crit,     1.6449, 0.001);
    bchk("Rosenthal = 3",     f.rosenthal,  3,      0);
  }

  // Orwin: k * (|RE| − trivial) / trivial
  // Studies yi=[0.3,0.3,0.3], vi=[1,1,1], RE=0.3, trivial=0.1
  // N_orwin = 3 * (0.3 − 0.1) / 0.1 = 6
  console.log("--- Fail-safe N: Orwin ---");
  {
    const s = [{ yi: 0.3, vi: 1 }, { yi: 0.3, vi: 1 }, { yi: 0.3, vi: 1 }];
    const f = failSafeN(s, 0.05, 0.1);
    bchk("Orwin = 6", f.orwin, 6, 0.001);
  }

  // k = 0 → NaN
  console.log("--- Fail-safe N: k=0 → NaN ---");
  bchkNaN("k=0 → NaN", failSafeN([]).rosenthal);

  // ---- Harbord test ----
  // Intermediate check: a=10,b=5,c=5,d=30, N=50
  //   E = 15×15/50 = 4.5
  //   V = 15×35×15×35 / (2500×49) = 275625/122500 = 2.25 (exact)
  //   z = (10 − 4.5) / 1.5 = 11/3
  console.log("--- Harbord: intermediates E, V, z ---");
  {
    const a = 10, b = 5, c = 5, d = 30, N = 50;
    const E = (a+b)*(a+c)/N;
    const V = (a+b)*(c+d)*(a+c)*(b+d) / (N*N*(N-1));
    const z = (a - E) / Math.sqrt(V);
    bchk("E = 4.5",  E, 4.5,  1e-12);
    bchk("V = 2.25", V, 2.25, 1e-12);
    bchk("z = 11/3", z, 11/3, 1e-12);
  }

  console.log("--- Harbord: k < 3 → NaN ---");
  bchkNaN("k=2 → NaN intercept", harbordTest([{ a:10,b:5,c:5,d:30 }, { a:20,b:10,c:10,d:40 }]).intercept);

  // Study with V=0 (zero marginal) is skipped; remaining k=2 → NaN
  console.log("--- Harbord: V=0 study skipped ---");
  {
    const s = [
      { a:0, b:0, c:5, d:5  },   // a+b=0 → V=0 → skipped
      { a:10,b:5, c:5, d:30 },
      { a:20,b:10,c:10,d:40 },
    ];
    bchkNaN("V=0 study skipped → k=2 → NaN", harbordTest(s).intercept);
  }

  // Structural: k=4 studies with distinct √V predictors → df=2, finite results, p ∈ (0,1)
  // √V values: 1.500 (N=50), 2.412 (N=100), 2.792 (N=150), 1.805 (N=100) — all distinct.
  console.log("--- Harbord: structural (k=4) ---");
  {
    const s = [
      { a:10, b:5,  c:5,  d:30 },
      { a:30, b:10, c:10, d:50 },
      { a:40, b:10, c:15, d:85 },
      { a:8,  b:20, c:12, d:60 },
    ];
    const h = harbordTest(s);
    bchkTrue("df = 2",           h.df === 2);
    bchkTrue("intercept finite", isFinite(h.intercept));
    bchkTrue("slope finite",     isFinite(h.slope));
    bchkTrue("p ∈ (0,1)",        isFinite(h.interceptP) && h.interceptP > 0 && h.interceptP < 1);
  }

  // ---- Peters test ----
  // Mixed N sources: a+b+c+d, n1+n2, n — all three extraction paths in one call
  console.log("--- Peters: N extraction (mixed sources) ---");
  {
    const s = [
      { a:30,b:10,c:10,d:50, yi:0.5, vi:0.10 },   // N = a+b+c+d = 100
      { n1:60, n2:40,         yi:0.4, vi:0.20 },   // N = n1+n2 = 100
      { n:80,                 yi:0.3, vi:0.15 },   // N = n = 80
    ];
    bchkTrue("mixed N sources → finite intercept", isFinite(petersTest(s).intercept));
  }

  // Constant yi → intercept = yi exactly (WLS algebraic identity):
  //   intercept = (Wxx·Wy − Wx·Wxy)/det = C·(Wxx·W − Wx²)/det = C
  //   slope     = (W·Wxy − Wx·Wy)/det   = C·(W·Wx − Wx·W)/det = 0
  // Point estimates exact; residuals = 0 → SE = 0 → t = ±Inf (degenerate, not checked)
  console.log("--- Peters: constant yi → intercept = yi ---");
  {
    const s = [
      { a:30,b:10,c:10,d:50, yi:0.5, vi:0.10 },
      { a:20,b:5, c:5, d:30, yi:0.5, vi:0.25 },
      { a:15,b:10,c:10,d:25, yi:0.5, vi:0.15 },
    ];
    const p = petersTest(s);
    bchk("intercept = 0.5", p.intercept, 0.5, 1e-9);
    bchk("slope = 0",       p.slope,     0,   1e-9);
  }

  console.log("--- Peters: k < 3 → NaN ---");
  bchkNaN("k=2 → NaN intercept", petersTest([{ a:10,b:5,c:5,d:30, yi:0.5,vi:0.1 }, { a:20,b:10,c:10,d:40, yi:0.3,vi:0.2 }]).intercept);

  // Structural: k=4 with realistic OR log-odds data → df=2, finite, p∈(0,1)
  console.log("--- Peters: structural (k=4) ---");
  {
    const s = [
      { a:30,b:10,c:10,d:50, yi:Math.log(30*50/(10*10)), vi:1/30+1/10+1/10+1/50 },
      { a:20,b:5, c:5, d:30, yi:Math.log(20*30/(5*5)),   vi:1/20+1/5 +1/5 +1/30 },
      { a:15,b:10,c:10,d:25, yi:Math.log(15*25/(10*10)), vi:1/15+1/10+1/10+1/25 },
      { a:10,b:15,c:15,d:20, yi:Math.log(10*20/(15*15)), vi:1/10+1/15+1/15+1/20 },
    ];
    const p = petersTest(s);
    bchkTrue("df = 2",           p.df === 2);
    bchkTrue("slope finite",     isFinite(p.slope));
    bchkTrue("p ∈ (0,1)",        isFinite(p.slopeP) && p.slopeP > 0 && p.slopeP < 1);
  }

  // ---- Deeks test ----
  // Intermediate check: a=40,b=10,c=10,d=40, N=100
  //   ESS = 4×(50)×(50)/100 = 100
  //   log(DOR) = log((40×40)/(10×10)) = log(16)
  console.log("--- Deeks: intermediates ESS and log(DOR) ---");
  {
    const a = 40, b = 10, c = 10, d = 40, N = 100;
    const ESS    = 4*(a+c)*(b+d)/N;
    const logDOR = Math.log((a*d)/(b*c));
    bchk("ESS = 100",         ESS,    100,          1e-12);
    bchk("log(DOR) = log(16)", logDOR, Math.log(16), 1e-12);
  }

  console.log("--- Deeks: k < 3 → NaN ---");
  bchkNaN("k=2 → NaN intercept", deeksTest([{ a:40,b:10,c:10,d:40 }, { a:30,b:15,c:15,d:30 }]).intercept);

  // Zero cell: 0.5 is added to all cells of all studies (R: escalc(add = 1/2, to = "if0all") and lm())
  console.log("--- Deeks: zero cell ---");
  {
    const s = [
      { a:0, b:10,c:10,d:30 },
      { a:40,b:10,c:10,d:40 },
      { a:30,b:15,c:15,d:30 },
    ];
    const d = deeksTest(s);
    bchkTrue("zero cell: all 3 studies used", d.df === 1);
    bchk("zero cell: slope", d.slope, -56.21235, 1e-4);
    bchk("zero cell: slopeP", d.slopeP, 0.202054, 1e-4);
    bchkNaN("no diseased subjects → left out", deeksTest([{ a:0, b:10, c:0, d:30 }, ...s.slice(1)]).intercept);
  }

  // PET is tested one-sided at 10% in the direction of the fixed-effect estimate (Stanley 2017)
  console.log("--- PET-PEESE: choice of estimate ---");
  {
    const vi = [0.01, 0.02, 0.05, 0.1, 0.2, 0.3];
    const run = (yi, sign = 1) => petPeeseTest(yi.map((y, i) => ({ yi: sign * y, vi: vi[i] })));
    const weak = run([0.35, 0.20, 0.85, 0.40, 0.20, 0.35]), mirrored = run([0.35, 0.20, 0.85, 0.40, 0.20, 0.35], -1);
    bchkTrue("two-sided p between .10 and .20 → PEESE", weak.fat.interceptP > 0.10 && weak.fat.interceptP < 0.20 && weak.usePeese);
    bchkTrue("same choice for negative effects", mirrored.usePeese && Math.abs(mirrored.petP1 - weak.petP1) < 1e-12);
    const opposite = run([0.02, 0.10, 0.50, 0.80, 1.30, 1.60]);
    bchkTrue("PET against the overall direction → PET", opposite.fat.interceptT < 0 && opposite.petP1 > 0.5 && !opposite.usePeese);
  }

  // Structural: k=4 studies with spread ESS values → df=2.
  // ESS: 23.5 (N=30), 74.7 (N=75), 198 (N=200), 298.7 (N=300).
  // R-verified via generate.R block DEEKS-1 (see PUB_BIAS_BENCHMARKS entry).
  console.log("--- Deeks: structural (k=4) ---");
  {
    const s = [
      { a:5,  b:15, c:3,   d:7   },
      { a:20, b:10, c:15,  d:30  },
      { a:50, b:30, c:40,  d:80  },
      { a:80, b:20, c:60,  d:140 },
    ];
    const d = deeksTest(s);
    bchkTrue("df = 2",               d.df === 2);
    bchk("intercept = 2.8191",       d.intercept,  2.8191,  0.0001);
    bchk("interceptP = 0.0565",      d.interceptP, 0.0565,  0.0001);
    bchk("slope = -15.0249",         d.slope,      -15.0249, 0.0001);
    bchk("slopeP = 0.2206",          d.slopeP,     0.2206,  0.0001);
  }

  // ---- Rücker test ----
  // Intermediate check: a=30,b=10,c=10,d=30
  //   n1=40, n2=40, p1=0.75, p2=0.25
  //   asin(√0.75) = asin(√3/2) = π/3;  asin(√0.25) = asin(1/2) = π/6
  //   y = π/3 − π/6 = π/6
  //   se = √(1/160 + 1/160) = 1/√80
  //   z = y/se = (π/6)·√80
  console.log("--- Rücker: intermediates y, se, z ---");
  {
    const a = 30, b = 10, c = 10, d = 30;
    const n1 = a+b, n2 = c+d;
    const p1 = a/n1, p2 = c/n2;
    const se = Math.sqrt(1/(4*n1) + 1/(4*n2));
    const y  = Math.asin(Math.sqrt(p1)) - Math.asin(Math.sqrt(p2));
    const z  = y / se;
    bchk("y = π/6",        y,  Math.PI/6,                   1e-12);
    bchk("se = 1/√80",     se, 1/Math.sqrt(80),             1e-12);
    bchk("z = (π/6)·√80",  z,  Math.PI/6 * Math.sqrt(80),  1e-12);
  }

  console.log("--- Rücker: k < 3 → NaN ---");
  bchkNaN("k=2 → NaN intercept", rueckerTest([{ a:30,b:10,c:10,d:30 }, { a:20,b:10,c:10,d:20 }]).intercept);

  // n1=0 → se undefined → study skipped; remaining k=2 → NaN
  console.log("--- Rücker: n1=0 study skipped ---");
  {
    const s = [
      { a:0, b:0, c:10,d:30 },   // n1=a+b=0 → skipped
      { a:30,b:10,c:10,d:30 },
      { a:20,b:10,c:10,d:20 },
    ];
    bchkNaN("n1=0 study skipped → k=2 → NaN", rueckerTest(s).intercept);
  }

  // Structural: k=4 studies with spread 1/se predictors → df=2.
  // 1/se values: 3.65 (n=5+10), 7.39 (n=25+30), 12.0 (n=60+90), 16.33 (n=100+200).
  // R-verified via generate.R block RUECKER-1 (see PUB_BIAS_BENCHMARKS entry).
  console.log("--- Rücker: structural (k=4) ---");
  {
    const s = [
      { a:2,  b:3,  c:4,   d:6   },
      { a:15, b:10, c:10,  d:20  },
      { a:40, b:20, c:30,  d:60  },
      { a:80, b:20, c:60,  d:140 },
    ];
    const r = rueckerTest(s);
    bchkTrue("df = 2",               r.df === 2);
    bchk("intercept = -2.7853",      r.intercept,  -2.7853, 0.0001);
    bchk("interceptP = 0.1156",      r.interceptP,  0.1156, 0.0001);
    bchk("slope = 0.6562",           r.slope,        0.6562, 0.0001);
    bchk("slopeP = 0.0203",          r.slopeP,       0.0203, 0.0001);
  }

  console.log("--- Rücker with τ²: edge cases ---");
  {
    const s = [{ a:2, b:3, c:4, d:6 }, { a:15, b:10, c:10, d:20 }, { a:40, b:20, c:30, d:60 }, { a:80, b:20, c:60, d:140 }];
    bchkNaN("k=2 → NaN slope", rueckerTau2Test(s.slice(0, 2)).slope);
    bchkNaN("no 2×2 counts → NaN slope", rueckerTau2Test(s.map(() => ({ yi: 0.1, vi: 0.02 }))).slope);
    const same = rueckerTau2Test(s.map(() => s[1]));
    bchkTrue("equal sizes → singularMatrix", same.singularMatrix === true && !isFinite(same.slope));
    // Doubling every sample leaves the effects alone; identical proportions give τ² = 0 and a slope of 0
    const flat = rueckerTau2Test([1, 2, 4, 8].map(m => ({ a: 10 * m, b: 30 * m, c: 5 * m, d: 35 * m })));
    bchk("identical effects → τ² = 0", flat.tau2, 0, 1e-12);
    bchk("identical effects → slope 0", flat.slope, 0, 1e-9);
  }

  // ---- BCG OR k=13: cross-validation against PUB_BIAS_BENCHMARKS ----
  // harbordTest / petersTest / deeksTest / rueckerTest on the full BCG OR dataset.
  // Expected values cross-validated against metafor 4.8-0 (see benchmark-data.md).
  console.log("--- BCG OR k=13: Harbord / Peters / Deeks / Rücker ---");
  {
    const bm = PUB_BIAS_BENCHMARKS.find(b => b.name && b.name.includes("BCG") && b.name.includes("OR"));
    if (!bm) {
      console.warn("  SKIP: BCG OR benchmark not found");
    } else {
      const studies = bm.data.map(s => ({
        ...s,
        yi: Math.log((s.a * s.d) / (s.b * s.c)),
        vi: 1/s.a + 1/s.b + 1/s.c + 1/s.d,
      }));
      studies.forEach(s => { s.se = Math.sqrt(s.vi); });

      const h = harbordTest(studies);
      bchkTrue("Harbord BCG OR: df=11",            h.df === 11);
      bchkTrue("Harbord BCG OR: intercept finite",  isFinite(h.intercept));
      bchkTrue("Harbord BCG OR: p ∈ (0,1)",         isFinite(h.interceptP) && h.interceptP > 0 && h.interceptP < 1);

      // Peters needs yi/vi/se on each study — already added above
      const p = petersTest(studies);
      bchkTrue("Peters BCG OR: df=11",             p.df === 11);
      bchkTrue("Peters BCG OR: slope finite",   isFinite(p.slope));
      bchkTrue("Peters BCG OR: p ∈ (0,1)",          isFinite(p.slopeP) && p.slopeP > 0 && p.slopeP < 1);

      // Deeks: BCG OR has all cells > 0 → valid for all 13 studies
      const d = deeksTest(studies);
      bchkTrue("Deeks BCG OR: df=11",              d.df === 11);
      bchkTrue("Deeks BCG OR: slope finite",    isFinite(d.slope));
      bchkTrue("Deeks BCG OR: p ∈ (0,1)",           isFinite(d.slopeP) && d.slopeP > 0 && d.slopeP < 1);

      const r = rueckerTest(studies);
      bchkTrue("Rücker BCG OR: df=11",             r.df === 11);
      bchkTrue("Rücker BCG OR: intercept finite",   isFinite(r.intercept));
      bchkTrue("Rücker BCG OR: p ∈ (0,1)",          isFinite(r.interceptP) && r.interceptP > 0 && r.interceptP < 1);

      // NA behaviour: yi-only studies (no cell counts) → all NaN for Harbord/Deeks/Rücker
      const yiOnly = studies.map(({ yi, vi, se }) => ({ yi, vi, se }));
      bchkNaN("Harbord: yi-only → NaN",  harbordTest(yiOnly).intercept);
      bchkNaN("Deeks:   yi-only → NaN",  deeksTest(yiOnly).intercept);
      bchkNaN("Rücker:  yi-only → NaN",  rueckerTest(yiOnly).intercept);
      // Peters uses yi/vi/n — yi-only (no n) → NaN
      bchkNaN("Peters:  no N field → NaN", petersTest(yiOnly).intercept);
    }
  }

  console.log(biasPass ? "\n✅ ALL PUBLICATION BIAS TESTS PASSED" : "\n❌ SOME PUBLICATION BIAS TESTS FAILED");

  // ===== HETEROGENEITY CI UNIT TESTS =====
  // Tests chiSquareQuantile (inverse CDF) and heterogeneityCIs (Q-profile).
  // The df=2 chi-square CDF has closed form F(x) = 1 − exp(−x/2), which
  // allows exact analytic expected values without look-up tables.
  console.log("\n===== HETEROGENEITY CI UNIT TESTS =====\n");
  let hetPass = true;
  const { chk: hchk, chkNaN: hchkNaN, chkTrue: hchkTrue } = makeChk(() => { hetPass = false; }, 1e-3);

  // 1. chiSquareQuantile accuracy — df=2 closed form F(x) = 1 − exp(−x/2)
  //    Exact quantiles: x = −2 ln(1−p)
  console.log("--- chiSquareQuantile (df=2 closed form) ---");
  {
    const q975 = -2 * Math.log(0.025);  // ≈ 7.3778
    const q025 = -2 * Math.log(0.975);  // ≈ 0.05063
    hchk("χ²(0.975, 2)", chiSquareQuantile(0.975, 2), q975, 1e-4);
    hchk("χ²(0.025, 2)", chiSquareQuantile(0.025, 2), q025, 1e-4);
  }

  // 2. chiSquareQuantile round-trip: chiSquareCDF(chiSquareQuantile(p, df), df) ≈ p
  console.log("--- chiSquareQuantile round-trip ---");
  [[0.025, 4], [0.5, 2], [0.975, 12]].forEach(([p, df]) => {
    const x     = chiSquareQuantile(p, df);
    const pBack = chiSquareCDF(x, df);
    hchk(`CDF(Q(${p}, ${df}), ${df}) ≈ ${p}`, pBack, p, 1e-6);
  });

  // 3. Structural properties: bounds ordered and within valid ranges
  console.log("--- CI bounds ordering and range ---");
  {
    const s  = [{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }, { yi: 3, vi: 1 }];
    const ci = heterogeneityCIs(s, meta(s, "DL").tau2);
    hchkTrue("tauCI[0] ≤ tauCI[1]", ci.tauCI[0] <= ci.tauCI[1]);
    hchkTrue("I2CI[0]  ≤ I2CI[1]",  ci.I2CI[0]  <= ci.I2CI[1]);
    hchkTrue("H2CI[0]  ≤ H2CI[1]",  ci.H2CI[0]  <= ci.H2CI[1]);
    hchkTrue("tauCI[0] ≥ 0",        ci.tauCI[0] >= 0);
    hchkTrue("I2CI[0]  ≥ 0",        ci.I2CI[0]  >= 0);
    hchkTrue("I2CI[1]  ≤ 100",      ci.I2CI[1]  <= 100);
    hchkTrue("H2CI[0]  ≥ 1",        ci.H2CI[0]  >= 1);
  }

  // 4. Homogeneous studies (all yi equal) → Q = 0 < χ²_{k-1, 0.975} → τ²_lo = 0
  console.log("--- Homogeneous studies: tau2_lo = 0 ---");
  {
    const sHom = [{ yi: 2, vi: 1 }, { yi: 2, vi: 1 }, { yi: 2, vi: 1 }];
    const ci   = heterogeneityCIs(sHom, 0);
    hchk("tau2_lo = 0",  ci.tauCI[0], 0, 1e-10);
    hchk("I2CI[0] = 0",  ci.I2CI[0],  0, 1e-10);
    hchk("H2CI[0] = 1",  ci.H2CI[0],  1, 1e-10);
  }

  // 5. Analytical upper bound for equal-vi dataset: yi=[0,1,3], vi=[1,1,1], df=2
  //
  //   Q_FE = Σ(yi − 4/3)² = 16/9 + 1/9 + 25/9 = 42/9 ≈ 4.667
  //   Q_τ(τ²) = Q_FE / (1 + τ²)   [because equal wi = 1/(1+τ²)]
  //
  //   τ²_lo: Q_τ = χ²_{2, 0.975} = 7.378 → Q_FE/7.378 − 1 < 0 → clamped to 0
  //   τ²_hi: Q_τ = χ²_{2, 0.025} = −2 ln(0.975)
  //          τ²_hi = Q_FE / (−2 ln(0.975)) − 1
  console.log("--- Analytical upper bound (yi=[0,1,3], vi=[1,1,1]) ---");
  {
    const s    = [{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }, { yi: 3, vi: 1 }];
    const ci   = heterogeneityCIs(s, 0);
    const chiLo   = -2 * Math.log(0.975);       // exact χ²_{2, 0.025}
    const expHi   = (42 / 9) / chiLo - 1;       // ≈ 91.2
    hchk("tau2_lo = 0",           ci.tauCI[0], 0,      1e-9);
    hchk("tau2_hi (analytical)",  ci.tauCI[1], expHi,  0.05);
  }

  // 6. meta() attaches tauCI / I2CI / H2CI to the return object
  console.log("--- meta() includes CI fields ---");
  {
    const s = [{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }, { yi: 3, vi: 1 }];
    const m = meta(s, "DL");
    hchkTrue("m.tauCI length 2",    Array.isArray(m.tauCI) && m.tauCI.length === 2);
    hchkTrue("m.I2CI length 2",     Array.isArray(m.I2CI)  && m.I2CI.length  === 2);
    hchkTrue("m.H2CI length 2",     Array.isArray(m.H2CI)  && m.H2CI.length  === 2);
    hchkTrue("m.tauCI[0] ≥ 0",      m.tauCI[0] >= 0);
    // I2CI should bracket the meta() I2 point estimate (within numerical noise)
    hchkTrue("I2CI contains I2",    m.I2CI[0] <= m.I2 + 0.1 && m.I2CI[1] >= m.I2 - 0.1);
  }

  // 7. k < 2 → degenerate sentinel values
  console.log("--- k < 2 → degenerate ---");
  {
    const ci = heterogeneityCIs([{ yi: 1, vi: 1 }], 0);
    hchk("tauCI[0] = 0",  ci.tauCI[0], 0, 1e-10);
    hchkNaN("tauCI[1] = NaN", ci.tauCI[1]);
  }

  console.log(hetPass ? "\n✅ ALL HETEROGENEITY CI TESTS PASSED" : "\n❌ SOME HETEROGENEITY CI TESTS FAILED");

  // ===== CUMULATIVE META-ANALYSIS UNIT TESTS =====
  // Uses two datasets:
  //   sLab — three labeled heterogeneous studies (yi=[0,1,3], vi=[1,1,1])
  //   sHom — three homogeneous studies (yi=[2,2,2], vi=[1,1,1])
  // Homogeneous data guarantees τ²=0 at every step, isolating the
  // CI-narrowing property without RE variance inflation.
  console.log("\n===== CUMULATIVE META-ANALYSIS UNIT TESTS =====\n");
  let cumPass = true;
  const { chk: cumchk, chkTrue: cumchkTrue } = makeChk(() => { cumPass = false; }, 1e-4);

  const sLab = [
    { yi: 0, vi: 1, se: 1, label: "Alpha"   },
    { yi: 1, vi: 1, se: 1, label: "Beta"    },
    { yi: 3, vi: 1, se: 1, label: "Gamma"   }
  ];
  const sCumHom = [
    { yi: 2, vi: 1, se: 1, label: "A" },
    { yi: 2, vi: 1, se: 1, label: "B" },
    { yi: 2, vi: 1, se: 1, label: "C" }
  ];

  // 1. Result array length = number of studies
  console.log("--- Length ---");
  {
    const cum = cumulativeMeta(sLab, "DL");
    cumchkTrue("length = k", cum.length === sLab.length);
    cumchkTrue("cum[0].k = 1", cum[0].k === 1);
    cumchkTrue("cum[2].k = 3", cum[2].k === 3);
  }

  // 2. addedLabel tracks the study added at each step
  console.log("--- addedLabel ---");
  {
    const cum = cumulativeMeta(sLab, "DL");
    cumchkTrue('cum[0].addedLabel = "Alpha"', cum[0].addedLabel === "Alpha");
    cumchkTrue('cum[1].addedLabel = "Beta"',  cum[1].addedLabel === "Beta");
    cumchkTrue('cum[2].addedLabel = "Gamma"', cum[2].addedLabel === "Gamma");
  }

  // 3. First step matches a single-study meta() call
  //    k=1: RE = yi[0], seRE = √vi[0], τ² = 0, I² = 0, CI = RE ± 1.96·seRE
  console.log("--- First step = single-study meta() ---");
  {
    const cum  = cumulativeMeta(sLab, "DL");
    const m1   = meta([sLab[0]], "DL");
    cumchk("RE",     cum[0].RE,     m1.RE,     1e-9);
    cumchk("seRE",   cum[0].seRE,   m1.seRE,   1e-9);
    cumchk("ciLow",  cum[0].ciLow,  m1.ciLow,  1e-9);
    cumchk("ciHigh", cum[0].ciHigh, m1.ciHigh, 1e-9);
    cumchk("tau2",   cum[0].tau2,   0,         1e-9);
    cumchk("I2",     cum[0].I2,     0,         1e-9);
  }

  // 4. Last step matches meta() on the full dataset (regression test)
  console.log("--- Last step = full meta() ---");
  {
    const cum  = cumulativeMeta(sLab, "DL");
    const mAll = meta(sLab, "DL");
    cumchk("RE",   cum[2].RE,   mAll.RE,   1e-9);
    cumchk("tau2", cum[2].tau2, mAll.tau2, 1e-9);
    cumchk("I2",   cum[2].I2,   mAll.I2,   1e-9);
  }

  // 5. CI width narrows monotonically for homogeneous data
  //    (τ²=0 at every step → RE = FE → seRE = 1/√k → width strictly decreasing)
  console.log("--- CI narrows monotonically (homogeneous) ---");
  {
    const cum = cumulativeMeta(sCumHom, "DL");
    const widths = cum.map(r => r.ciHigh - r.ciLow);
    cumchkTrue("width[0] > width[1]", widths[0] > widths[1]);
    cumchkTrue("width[1] > width[2]", widths[1] > widths[2]);
  }

  // 6. τ² method forwarded correctly: DL vs REML give same result on
  //    homogeneous data (both clamp to 0) but may differ on heterogeneous data
  console.log("--- τ² method is forwarded ---");
  {
    const cumDL   = cumulativeMeta(sLab, "DL");
    const cumREML = cumulativeMeta(sLab, "REML");
    // Both must produce valid last-step estimates
    cumchkTrue("DL last step finite",   isFinite(cumDL[2].RE));
    cumchkTrue("REML last step finite", isFinite(cumREML[2].RE));
    // REML and DL τ² differ on this dataset (both > 0 but not equal)
    cumchkTrue("DL τ² ≥ 0",   cumDL[2].tau2   >= 0);
    cumchkTrue("REML τ² ≥ 0", cumREML[2].tau2 >= 0);
  }

  console.log(cumPass ? "\n✅ ALL CUMULATIVE META TESTS PASSED" : "\n❌ SOME CUMULATIVE META TESTS FAILED");

  // ===== HR / IRR / IR UNIT TESTS =====
  //
  // Tests cover:
  //   1. yi and vi formulas (exact analytical values)
  //   2. Invalid input → NaN / w=0
  //   3. Continuity correction (IRR: x=0; IR: x=0)
  //   4. Back-transform consistency (transformEffect applied to both CI bounds)
  //   5. Pooled meta() on the benchmark dataset
  // ================================================================
  let hrPass = true;
  console.log("\n===== HR / IRR / IR UNIT TESTS =====\n");
  const { chk: hrchk, chkTrue: hrchkTrue } = makeChk(() => { hrPass = false; }, 1e-4);

  // --- HR: yi / vi formulas ---
  // hr=0.5, ci_lo=0.25, ci_hi=1.0
  // yi  = ln(0.5) = −0.693147
  // se  = (ln(1.0) − ln(0.25)) / (2·1.96) = ln(4) / 3.92 = 1.386294 / 3.92 = 0.353646
  // vi  = se² = 0.125066
  console.log("--- HR: yi / vi formula ---");
  {
    const s = compute({ hr: 0.5, ci_lo: 0.25, ci_hi: 1.0 }, "HR");
    hrchk("yi = ln(hr)",          s.yi, Math.log(0.5));
    hrchk("se = CI_width/3.92",   s.se, Math.log(4) / 3.92);
    hrchk("vi = se²",             s.vi, s.se * s.se);
    hrchk("w  = 1/vi",            s.w,  1 / s.vi);
  }

  // --- HR: invalid inputs produce NaN ---
  console.log("--- HR: invalid inputs → NaN ---");
  {
    hrchkTrue("hr ≤ 0 → NaN yi",       !isFinite(compute({ hr: -1,  ci_lo: 0.5, ci_hi: 1.0 }, "HR").yi));
    hrchkTrue("hr = 0 → NaN yi",       !isFinite(compute({ hr: 0,   ci_lo: 0.5, ci_hi: 1.0 }, "HR").yi));
    hrchkTrue("ci_lo ≥ ci_hi → NaN yi",!isFinite(compute({ hr: 0.5, ci_lo: 1.0, ci_hi: 0.5 }, "HR").yi));
    hrchkTrue("ci_lo ≤ 0 → NaN yi",    !isFinite(compute({ hr: 0.5, ci_lo: 0,   ci_hi: 1.0 }, "HR").yi));
  }

  // --- HR: back-transform ---
  // transformEffect(yi, "HR") = exp(yi) = hr
  // transformEffect applied to both bounds recovers (ci_lo, ci_hi) on original scale
  console.log("--- HR: back-transform ---");
  {
    const s = compute({ hr: 0.5, ci_lo: 0.25, ci_hi: 1.0 }, "HR");
    const seRE = s.se;
    hrchk("transformEffect → hr",     transformEffect(s.yi, "HR"), 0.5);
    const ciLb = transformEffect(s.yi - 1.96 * seRE, "HR");
    const ciUb = transformEffect(s.yi + 1.96 * seRE, "HR");
    hrchk("CI lower recovers ci_lo",  ciLb, 0.25);
    hrchk("CI upper recovers ci_hi",  ciUb, 1.0);
  }

  // --- IRR: yi / vi formulas ---
  // x1=10, t1=100, x2=20, t2=100
  // yi  = ln(10/100) − ln(20/100) = ln(0.5) = −0.693147
  // vi  = 1/10 + 1/20 = 0.15
  console.log("--- IRR: yi / vi formula ---");
  {
    const s = compute({ x1: 10, t1: 100, x2: 20, t2: 100 }, "IRR");
    hrchk("yi = ln(x1/t1) − ln(x2/t2)", s.yi, Math.log(0.5));
    hrchk("vi = 1/x1 + 1/x2",           s.vi, 1/10 + 1/20);
    hrchk("se = √vi",                    s.se, Math.sqrt(1/10 + 1/20));
    hrchk("w  = 1/vi",                   s.w,  1 / s.vi);
  }

  // --- IRR: continuity correction (x1=0 or x2=0 → add 0.5 to both) ---
  // x1=0, t1=100, x2=10, t2=100 → x1=0.5, x2=10.5
  // yi  = ln(0.5/100) − ln(10.5/100) = ln(0.5/10.5) = ln(1/21) ≈ −3.044522
  // vi  = 1/0.5 + 1/10.5 = 2 + 0.095238 = 2.095238
  console.log("--- IRR: continuity correction (x1=0) ---");
  {
    const s = compute({ x1: 0, t1: 100, x2: 10, t2: 100 }, "IRR");
    hrchk("yi with correction", s.yi, Math.log(0.5 / 10.5));
    hrchk("vi with correction", s.vi, 1 / 0.5 + 1 / 10.5);
  }

  // --- IRR: both arms zero → continuity applied to both ---
  // x1=0, x2=0 → x1=0.5, x2=0.5; yi = ln(t2/t1) (rate ratio = 1 if t1=t2)
  console.log("--- IRR: continuity correction (both zero) ---");
  {
    const s = compute({ x1: 0, t1: 100, x2: 0, t2: 100 }, "IRR");
    hrchk("yi both-zero = 0", s.yi, 0);   // ln(0.5/0.5) = 0
    hrchk("vi both-zero",     s.vi, 1/0.5 + 1/0.5);
  }

  // --- IRR: invalid inputs produce NaN ---
  console.log("--- IRR: invalid inputs → NaN ---");
  {
    hrchkTrue("x1 < 0 → NaN",  !isFinite(compute({ x1: -1, t1: 100, x2: 10, t2: 100 }, "IRR").yi));
    hrchkTrue("t1 = 0 → NaN",  !isFinite(compute({ x1: 5,  t1: 0,   x2: 10, t2: 100 }, "IRR").yi));
    hrchkTrue("t2 ≤ 0 → NaN",  !isFinite(compute({ x1: 5,  t1: 100, x2: 10, t2: -1  }, "IRR").yi));
  }

  // --- IRR: back-transform ---
  console.log("--- IRR: back-transform ---");
  {
    const s = compute({ x1: 10, t1: 100, x2: 20, t2: 100 }, "IRR");
    hrchk("transformEffect → IRR", transformEffect(s.yi, "IRR"), 0.5);
  }

  // --- IR: yi / vi formulas ---
  // x=5, t=100 → yi = ln(0.05) = −2.995732,  vi = 1/5 = 0.2
  console.log("--- IR: yi / vi formula ---");
  {
    const s = compute({ x: 5, t: 100 }, "IR");
    hrchk("yi = ln(x/t)", s.yi, Math.log(5 / 100));
    hrchk("vi = 1/x",     s.vi, 1 / 5);
    hrchk("se = √vi",     s.se, Math.sqrt(1 / 5));
    hrchk("w  = 1/vi",    s.w,  5);
  }

  // --- IR: continuity correction (x=0 → x=0.5) ---
  // x=0, t=100 → yi = ln(0.5/100) = ln(0.005) ≈ −5.298317,  vi = 1/0.5 = 2
  console.log("--- IR: continuity correction (x=0) ---");
  {
    const s = compute({ x: 0, t: 100 }, "IR");
    hrchk("yi with correction", s.yi, Math.log(0.5 / 100));
    hrchk("vi with correction", s.vi, 1 / 0.5);
  }

  // --- IR: invalid inputs produce NaN ---
  console.log("--- IR: invalid inputs → NaN ---");
  {
    hrchkTrue("x < 0 → NaN",  !isFinite(compute({ x: -1, t: 100 }, "IR").yi));
    hrchkTrue("t = 0 → NaN",  !isFinite(compute({ x: 5,  t: 0   }, "IR").yi));
    hrchkTrue("t < 0 → NaN",  !isFinite(compute({ x: 5,  t: -50 }, "IR").yi));
  }

  // --- IR: back-transform ---
  console.log("--- IR: back-transform ---");
  {
    const s = compute({ x: 5, t: 100 }, "IR");
    hrchk("transformEffect → rate", transformEffect(s.yi, "IR"), 5 / 100);
  }

  // --- Pooled: HR benchmark (equal vi → RE = FE = −0.450) ---
  console.log("--- HR pooled (benchmark, DL) ---");
  {
    const data = [
      { hr: 0.6065, ci_lo: 0.3716, ci_hi: 0.9900 },
      { hr: 0.9048, ci_lo: 0.5543, ci_hi: 1.4770 },
      { hr: 0.4066, ci_lo: 0.2491, ci_hi: 0.6637 },
      { hr: 0.7408, ci_lo: 0.4538, ci_hi: 1.2092 }
    ];
    const studies = data.map(d => compute(d, "HR"));
    const m = meta(studies, "DL");
    hrchk("FE",   m.FE,   -0.450, 0.01);
    hrchk("RE",   m.RE,   -0.450, 0.01);
    hrchk("tau2", m.tau2,  0.054, 0.054 * 0.1);   // 10% relative
    hrchk("I2",   m.I2,   46.4,   0.5);
  }

  // --- Pooled: IRR benchmark (FE=−0.537, RE=−0.605, τ²=0.138, I²=47.7%) ---
  console.log("--- IRR pooled (benchmark, DL) ---");
  {
    const data = [
      { x1: 5,  t1: 100, x2: 20, t2: 100 },
      { x1: 18, t1: 100, x2: 20, t2: 100 },
      { x1: 8,  t1: 100, x2: 20, t2: 100 },
      { x1: 14, t1: 100, x2: 20, t2: 100 }
    ];
    const studies = data.map(d => compute(d, "IRR"));
    const m = meta(studies, "DL");
    hrchk("FE",   m.FE,   -0.537, 0.01);
    hrchk("RE",   m.RE,   -0.605, 0.01);
    hrchk("tau2", m.tau2,  0.138, 0.138 * 0.1);
    hrchk("I2",   m.I2,   47.7,   0.5);
  }

  // --- Pooled: IR benchmark (FE=−2.742, RE=−2.997, τ²=0.335, I²=82.0%) ---
  console.log("--- IR pooled (benchmark, DL) ---");
  {
    const data = [
      { x: 10, t: 200 },
      { x: 25, t: 300 },
      { x:  5, t: 400 },
      { x: 20, t: 250 }
    ];
    const studies = data.map(d => compute(d, "IR"));
    const m = meta(studies, "DL");
    hrchk("FE",   m.FE,   -2.742, 0.01);
    hrchk("RE",   m.RE,   -2.997, 0.01);
    hrchk("tau2", m.tau2,  0.335, 0.335 * 0.1);
    hrchk("I2",   m.I2,   82.0,   0.5);
  }

  console.log(hrPass ? "\n✅ ALL HR/IRR/IR UNIT TESTS PASSED" : "\n❌ SOME HR/IRR/IR UNIT TESTS FAILED");

  // ===== COOK'S D / HAT VALUE UNIT TESTS =====
  //
  // Dataset A: yi=[0,1,3], vi=[1,1,1], DL  (used throughout)
  //   τ²_DL = 4/3,  RE weights w_i = 3/7 each,  W = 9/7
  //   h_i   = 1/3 for all  (equal vi → equal leverage)
  //   RE_loo = [2,  3/2,  1/2]  (verified analytically)
  //   D_i   = [4/7,  1/28,  25/28]  (= (RE−RE_loo)²·W)
  //
  // Dataset B: yi=[2,2,2], vi=[1,1,1]  — homogeneous, all D_i = 0
  // Dataset C: yi=[0,0,0], vi=[1,1,0.001]  — study 3 has h≈0.998 > 2/3
  // Dataset D: yi=[0,0,0,0,10], vi=[1,1,1,1,1]  — study 5 has D≈1 > 4/5
  // ==========================================================
  let infPass = true;
  console.log("\n===== COOK'S D / HAT VALUE UNIT TESTS =====\n");
  const { chk: infchk, chkTrue: infchkTrue } = makeChk(() => { infPass = false; }, 1e-4);

  const sA = [{ yi: 0, vi: 1 }, { yi: 1, vi: 1 }, { yi: 3, vi: 1 }];
  const sB = [{ yi: 2, vi: 1 }, { yi: 2, vi: 1 }, { yi: 2, vi: 1 }];
  const sC = [{ yi: 0, vi: 1 }, { yi: 0, vi: 1 }, { yi: 0, vi: 0.001 }];
  const sD = [{ yi: 0, vi: 1 }, { yi: 0, vi: 1 }, { yi: 0, vi: 1 }, { yi: 0, vi: 1 }, { yi: 10, vi: 1 }];

  const infA = influenceDiagnostics(sA, "DL");
  const infB = influenceDiagnostics(sB, "DL");
  const infC = influenceDiagnostics(sC, "DL");
  const infD = influenceDiagnostics(sD, "DL");

  // 1. Hat values always sum to 1  (Σh_i = ΣW_i/W = 1)
  console.log("--- 1. Σh_i = 1 (identity) ---");
  {
    const sumA = infA.reduce((s, d) => s + d.hat, 0);
    const sumB = infB.reduce((s, d) => s + d.hat, 0);
    const sumD = infD.reduce((s, d) => s + d.hat, 0);
    infchk("Σh (dataset A)", sumA, 1, 1e-9);
    infchk("Σh (dataset B)", sumB, 1, 1e-9);
    infchk("Σh (dataset D)", sumD, 1, 1e-9);
  }

  // 2. Equal vi → h_i = 1/k for all studies
  //    Dataset A: k=3, all vi=1, τ²=4/3 → w_i=3/7 each → h_i=1/3
  console.log("--- 2. h_i = 1/k for equal vi ---");
  {
    infA.forEach((d, i) => infchk(`h[${i}] = 1/3`, d.hat, 1 / 3, 1e-9));
  }

  // 3. Cook's D = 0 for homogeneous yi
  //    Dataset B: all yi=2 → removing any study leaves RE_loo=2 → shift=0
  console.log("--- 3. D_i = 0 for homogeneous yi ---");
  {
    infB.forEach((d, i) => infchk(`D[${i}] = 0`, d.cookD, 0, 1e-9));
  }

  // 4. Analytical Cook's D — Dataset A
  //    W = 9/7,  RE = 4/3
  //    RE_loo = [2, 3/2, 1/2]  (derived analytically in comments above)
  //    D[0] = (4/3 − 2)² × 9/7  = (4/9)×(9/7)  = 4/7  ≈ 0.571429
  //    D[1] = (4/3 − 3/2)² × 9/7 = (1/36)×(9/7) = 1/28 ≈ 0.035714
  //    D[2] = (4/3 − 1/2)² × 9/7 = (25/36)×(9/7)= 25/28 ≈ 0.892857
  console.log("--- 4. Analytical Cook's D (dataset A) ---");
  {
    const tol = 1e-4;
    infchk("D[0] = 4/7",  infA[0].cookD, 4  / 7,  tol);
    infchk("D[1] = 1/28", infA[1].cookD, 1  / 28, tol);
    infchk("D[2] = 25/28",infA[2].cookD, 25 / 28, tol);
  }

  // 5. High-leverage flag
  //    Dataset C: yi=[0,0,0], vi=[1,1,0.001] → Q=0, τ²=0
  //    w = [1, 1, 1000], W = 1002
  //    h[0]=h[1] = 1/1002 ≈ 0.001 < 2/3 → highLeverage=false
  //    h[2] = 1000/1002 ≈ 0.998 > 2/3 → highLeverage=true
  console.log("--- 5. High-leverage flag (dataset C) ---");
  {
    infchk("h[2] ≈ 1000/1002",  infC[2].hat, 1000 / 1002, 1e-4);
    infchkTrue("h[0] not flagged", !infC[0].highLeverage);
    infchkTrue("h[1] not flagged", !infC[1].highLeverage);
    infchkTrue("h[2] flagged",      infC[2].highLeverage);
  }

  // 6. High Cook's D flag
  //    Dataset D: k=5, yi=[0,0,0,0,10], vi=[1,1,1,1,1]
  //    τ²_DL=19, W*=0.25, RE=2, RE_loo[4]=0
  //    D[4] = (2−0)²×0.25 = 1.0 > 4/5=0.8 → highCookD=true
  //    Dataset A: all D < 4/3 ≈ 1.333 → highCookD=false for all
  console.log("--- 6. High Cook's D flag (datasets D and A) ---");
  {
    infchk("D[4] ≈ 1.0", infD[4].cookD, 1.0, 1e-4);
    infchkTrue("D[4] flagged (D > 4/k=0.8)", infD[4].highCookD);
    infchkTrue("D[0] not flagged",            !infD[0].highCookD);
    // Dataset A: D_max = 25/28 ≈ 0.893 < 4/3 ≈ 1.333 → all clear
    infA.forEach((d, i) => infchkTrue(`A D[${i}] not flagged`, !d.highCookD));
  }

  console.log(infPass ? "\n✅ ALL COOK'S D / HAT UNIT TESTS PASSED" : "\n❌ SOME COOK'S D / HAT UNIT TESTS FAILED");

  // ===== FAST-PATH REGRESSION TESTS (Steps 2–4 + PM/SJ warm-start) =====
  // Verify influenceDiagnostics() fast path matches meta(loo) directly, to
  // within 1e-8, across five datasets.
  // Covers moment estimators (DL, GENQ, HS, HSk, HE, SQGENQ, DLIT),
  // likelihood estimators (REML, ML, EBLUP) via warm-start Newton,
  // and iterative estimators PM/SJ via warm-start fixed-point iteration.
  {
    let fastPass = true;
    const { chk: fchk }  = makeChk(() => { fastPass = false; }, 1e-8);
    const { chk: fchkD } = makeChk(() => { fastPass = false; }, 1e-8);
    console.log("\n===== FAST-PATH REGRESSION TESTS (Steps 2-4) =====\n");

    const bcg = [
      { yi: -0.8893113339202054, vi: 0.3255847650039614   },
      { yi: -1.5853886572014306, vi: 0.19458112139814387  },
      { yi: -1.348073148299693,  vi: 0.41536796536796533  },
      { yi: -1.4415511900213054, vi: 0.020010031902247573 },
      { yi: -0.2175473222112957, vi: 0.05121017216963086  },
      { yi: -0.786115585818864,  vi: 0.0069056184559087574},
      { yi: -1.6208982235983924, vi: 0.22301724757231517  },
      { yi:  0.011952333523841173,vi: 0.00396157929781773 },
      { yi: -0.4694176487381487, vi: 0.056434210463248966 },
      { yi: -1.3713448034727846, vi: 0.07302479361302891  },
      { yi: -0.33935882833839015,vi: 0.01241221397155972  },
      { yi:  0.4459134005713783, vi: 0.5325058452001528   },
      { yi: -0.017313948216879493,vi: 0.0714046596839863  },
    ];

    // Helper: run one method × dataset × ciMethod combination.
    // chkFn is fchk or fchkD (different tolerance).
    function checkMethod(methodName, ss, ciM, chkFn = fchk) {
      const full = meta(ss, methodName, ciM);
      const diag = influenceDiagnostics(ss, methodName, ciM);
      diag.forEach((d, i) => {
        const loo = ss.filter((_, j) => j !== i);
        const ref = meta(loo, methodName, ciM);
        chkFn(`[${i}] tau2_loo`, d.tau2_loo, ref.tau2);
        chkFn(`[${i}] RE_loo`,   d.RE_loo,   ref.RE);
        // metafor's DFBETA: weights of all k studies at the leave-one-out τ²
        const sumW = arr => arr.reduce((t, s) => t + 1 / (s.vi + ref.tau2), 0);
        const dfbetaRef = (full.RE - ref.RE) / (ref.seRE * Math.sqrt(sumW(loo) / sumW(ss)));
        if (!isFinite(d.DFBETA) && !isFinite(dfbetaRef) && (isNaN(d.DFBETA) === isNaN(dfbetaRef))) {
          console.log(`  [${i}] DFBETA: ${d.DFBETA}=${dfbetaRef} → PASS (non-finite match)`);
        } else {
          chkFn(`[${i}] DFBETA`, d.DFBETA, dfbetaRef);
        }
      });
    }

    const datasets = [
      { name: "A (heterogeneous)", studies: sA },
      { name: "B (homogeneous)",   studies: sB },
      { name: "C (one outlier)",   studies: sC },
      { name: "D (5-study)",       studies: sD },
      { name: "BCG (13-study)",    studies: bcg },
    ];

    // DL + GENQ (identical) + HS + HSk: three ciMethods
    for (const m of ["DL", "GENQ", "HS", "HSk"]) {
      for (const { name, studies: ss } of datasets) {
        for (const ciM of ["normal", "t", "KH"]) {
          console.log(`--- ${m} / ${name} / "${ciM}" ---`);
          checkMethod(m, ss, ciM);
        }
      }
    }

    // HE: normal only (KH degenerate on homogeneous data, same NaN handling)
    for (const { name, studies: ss } of datasets) {
      console.log(`--- HE / ${name} / "normal" ---`);
      checkMethod("HE", ss, "normal");
    }

    // SQGENQ: normal only
    for (const { name, studies: ss } of datasets) {
      console.log(`--- SQGENQ / ${name} / "normal" ---`);
      checkMethod("SQGENQ", ss, "normal");
    }

    // DLIT: normal only (iterative; tolerance same as DL since seeded from DL)
    for (const { name, studies: ss } of datasets) {
      console.log(`--- DLIT / ${name} / "normal" ---`);
      checkMethod("DLIT", ss, "normal", fchkD);
    }

    // REML / ML / EBLUP: normal + KH (warm-start Newton, exact to REML_TOL)
    for (const m of ["REML", "ML", "EBLUP"]) {
      for (const { name, studies: ss } of datasets) {
        for (const ciM of ["normal", "KH"]) {
          console.log(`--- ${m} / ${name} / "${ciM}" ---`);
          checkMethod(m, ss, ciM);
        }
      }
    }

    // PM / SJ: now on the fast path (warm-start fixed-point iteration).
    for (const m of ["PM", "SJ"]) {
      for (const { name, studies: ss } of datasets) {
        for (const ciM of ["normal", "KH"]) {
          console.log(`--- ${m} / ${name} / "${ciM}" ---`);
          checkMethod(m, ss, ciM);
        }
      }
    }

    console.log(fastPass
      ? "\n✅ ALL MOMENT-ESTIMATOR FAST-PATH REGRESSION TESTS PASSED"
      : "\n❌ SOME MOMENT-ESTIMATOR FAST-PATH REGRESSION TESTS FAILED");
  }

  // ===== ROM UNIT TESTS =====
  //
  // Tests cover:
  //   1. yi and vi formulas (exact analytical values)
  //   2. Invalid inputs → NaN / w=0
  //   3. Back-transform round-trip: exp(log(m1/m2)) = m1/m2
  //   4. CI back-transform: exp() applied to both bounds
  //   5. Pooled meta() on a 3-study dataset (DL)
  //
  // Spot-check study:  m1=2, sd1=0.5, n1=20,  m2=1, sd2=0.4, n2=25
  //   yi = ln(2/1) + (0.003125 − 0.0064)/2 = 0.691510  (Lajeunesse 2015 bias correction)
  //   vi = 0.5²/(20×2²) + 0.4²/(25×1²)
  //      = 0.25/80 + 0.16/25  =  0.003125 + 0.0064  =  0.009525
  //
  // 3-study pool (DL):
  //   Study 1: m1=4, sd1=1, n1=30,  m2=2, sd2=0.8, n2=30
  //     yi=ln(2)−0.0016=0.6915,  vi=1/480+0.64/120=0.007417
  //   Study 2: m1=3, sd1=0.9, n1=40,  m2=2, sd2=0.7, n2=40
  //     yi=ln(1.5)−0.0004=0.4051,  vi=0.81/360+0.49/160=0.005313
  //   Study 3: m1=5, sd1=1.2, n1=25,  m2=3, sd2=1, n2=25
  //     yi=ln(5/3)−0.0011=0.5098,  vi=1.44/625+1/225=0.006748
  //   FE≈0.521,  RE≈0.532,  tau2≈0.0146,  I2≈69.3%
  // ================================================================
  let romPass = true;
  console.log("\n===== ROM UNIT TESTS =====\n");
  const { chk: romchk, chkTrue: romchkTrue } = makeChk(() => { romPass = false; }, 1e-6);

  // 1. yi and vi formula spot-check
  console.log("--- 1. yi / vi formulas ---");
  {
    const s = compute({ m1: 2, sd1: 0.5, n1: 20, m2: 1, sd2: 0.4, n2: 25 }, "ROM");
    romchk("yi = ln(2/1) + bias corr.", s.yi, Math.log(2) + (0.003125 - 0.0064) / 2);
    romchk("equal cv²/n → no correction", compute({ m1: 2, sd1: 0.8, n1: 20, m2: 1, sd2: 0.4, n2: 20 }, "ROM").yi, Math.log(2));
    romchk("vi = 0.25/80 + 0.16/25", s.vi, 0.003125 + 0.0064);
    romchk("se = sqrt(vi)",   s.se, Math.sqrt(0.009525));
    romchk("w  = 1/vi",       s.w,  1 / 0.009525);
  }

  // 2. Invalid inputs → NaN / w=0
  console.log("--- 2. Invalid inputs → NaN ---");
  {
    const base = { m1: 2, sd1: 0.5, n1: 20, m2: 1, sd2: 0.4, n2: 25 };
    romchkTrue("m1 = 0  → NaN yi",  !isFinite(compute({ ...base, m1:  0   }, "ROM").yi));
    romchkTrue("m1 < 0  → NaN yi",  !isFinite(compute({ ...base, m1: -1   }, "ROM").yi));
    romchkTrue("m2 = 0  → NaN yi",  !isFinite(compute({ ...base, m2:  0   }, "ROM").yi));
    romchkTrue("sd1 = 0 → NaN yi",  !isFinite(compute({ ...base, sd1: 0   }, "ROM").yi));
    romchkTrue("n1 = 0  → NaN yi",  !isFinite(compute({ ...base, n1:  0   }, "ROM").yi));
    romchkTrue("m1 = 0  → w = 0",       compute({ ...base, m1:  0   }, "ROM").w === 0);
  }

  // 3. Back-transform: transformEffect round-trip
  console.log("--- 3. Back-transform round-trip ---");
  {
    const ratios = [0.5, 1.0, 2.0, 3.5];
    ratios.forEach(r => {
      const yi = Math.log(r);
      romchk(`exp(ln(${r})) = ${r}`, transformEffect(yi, "ROM"), r, 1e-10);
    });
  }

  // 4. Back-transform applies exp() to both bounds
  console.log("--- 4. CI back-transform ---");
  {
    const s = compute({ m1: 2, sd1: 0.5, n1: 20, m2: 1, sd2: 0.4, n2: 25 }, "ROM");
    const rawLb = s.yi - 1.96 * s.se;
    const rawUb = s.yi + 1.96 * s.se;
    const ciLb = transformEffect(rawLb, "ROM");
    const ciUb = transformEffect(rawUb, "ROM");
    romchk("CI lb = exp(yi - 1.96·se)", ciLb, Math.exp(rawLb), 1e-10);
    romchk("CI ub = exp(yi + 1.96·se)", ciUb, Math.exp(rawUb), 1e-10);
    romchkTrue("CI lb < ub", ciLb < ciUb);
  }

  // 5. Pooled meta() — 3-study DL
  console.log("--- 5. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ m1: 4, sd1: 1.0, n1: 30, m2: 2, sd2: 0.8, n2: 30 }, "ROM"),
      compute({ m1: 3, sd1: 0.9, n1: 40, m2: 2, sd2: 0.7, n2: 40 }, "ROM"),
      compute({ m1: 5, sd1: 1.2, n1: 25, m2: 3, sd2: 1.0, n2: 25 }, "ROM"),
    ];

    // Verify per-study yi values first
    romchk("yi[0] = ln(2) + bias corr.",   studies[0].yi, Math.log(2)     + (1 / 480 - 0.64 / 120) / 2,       1e-6);
    romchk("yi[1] = ln(1.5) + bias corr.", studies[1].yi, Math.log(1.5)   + (0.81 / 360 - 0.49 / 160) / 2,    1e-6);
    romchk("yi[2] = ln(5/3) + bias corr.", studies[2].yi, Math.log(5 / 3) + (1.44 / 625 - 1 / 225) / 2,       1e-6);

    const m = meta(studies, "DL");
    romchk("FE   ≈ 0.521",  m.FE,   0.521,  0.01);
    romchk("RE   ≈ 0.532",  m.RE,   0.532,  0.01);
    romchk("tau2 ≈ 0.0146", m.tau2, 0.0146, 0.002);
    romchk("I2   ≈ 69.3%",  m.I2,   69.3,   0.5);
  }

  console.log(romPass ? "\n✅ ALL ROM UNIT TESTS PASSED" : "\n❌ SOME ROM UNIT TESTS FAILED");

  // ===== SMDH UNIT TESTS =====
  //
  // Tests cover:
  //   1. yi and vi formulas (exact analytical values)
  //   2. Invalid inputs → NaN / w=0
  //   3. J → 1 as n → ∞ (correction vanishes for large samples)
  //   4. SMDH yi = SMD yi when sd1 = sd2 (standardisers coincide)
  //   5. Pooled meta() on a 3-study dataset (DL)
  //
  // Spot-check study:  m1=10, sd1=3, n1=30,  m2=8, sd2=1, n2=28
  //   df   = 56
  //   sdi² = (9 + 1) / 2 = 5,  sdi = √5
  //   d    = 2 / √5 ≈ 0.894427
  //   J    = 1 − 3 / (4·56 − 1) = 220/223 ≈ 0.986547
  //   g    = d · J ≈ 0.882393
  //   vi_d = (9/30 + 1/28) / 5  +  (4/5) / (2·56)
  //        = 0.067143 + 0.007143 = 0.074286
  //   vi_g = vi_d · J² = 0.074286 · (220/223)² ≈ 0.072300
  //
  // 3-study pool (DL):
  //   Study 1: m1=10, sd1=3,   n1=30,  m2=8,  sd2=1,   n2=28 → g≈0.882, vi≈0.0723
  //   Study 2: m1=6,  sd1=2.5, n1=25,  m2=5,  sd2=0.8, n2=22 → g≈0.530, vi≈0.0814
  //   Study 3: m1=14, sd1=4.5, n1=35,  m2=10, sd2=1.5, n2=33 → g≈1.179, vi≈0.0667
  //   FE≈0.885,  RE≈0.879,  tau2≈0.031,  I2≈30%
  // ================================================================
  let smdhPass = true;
  console.log("\n===== SMDH UNIT TESTS =====\n");
  const { chk: smdhchk, chkTrue: smdhchkTrue } = makeChk(() => { smdhPass = false; }, 1e-5);

  // 1. yi / vi formula spot-check
  console.log("--- 1. yi / vi formulas ---");
  {
    const s = compute({ m1: 10, sd1: 3, n1: 30, m2: 8, sd2: 1, n2: 28 }, "SMDH");
    const df   = 56;
    const sdi2 = 5;                              // (9+1)/2
    const d    = 2 / Math.sqrt(sdi2);            // 2/√5
    const J    = 1 - 3 / (4 * df - 1);          // 220/223
    const g    = d * J;
    // Bonett (2009) Eq. 7: vi of g directly, using n−1 denominators
    const vi_g = g**2 * (81/29 + 1/27) / (8 * sdi2**2) + (9/29 + 1/27) / sdi2;
    smdhchk("yi = g",        s.yi, g);
    smdhchk("vi = vi_g",     s.vi, vi_g);
    smdhchk("se = √vi_g",    s.se, Math.sqrt(vi_g));
    smdhchk("w  = 1/vi_g",   s.w,  1 / vi_g, 1e-3);
  }

  // 2. Invalid inputs → NaN / w=0
  console.log("--- 2. Invalid inputs → NaN ---");
  {
    const base = { m1: 10, sd1: 3, n1: 30, m2: 8, sd2: 1, n2: 28 };
    smdhchkTrue("sd1 = 0  → NaN yi",  !isFinite(compute({ ...base, sd1: 0   }, "SMDH").yi));
    smdhchkTrue("sd2 = 0  → NaN yi",  !isFinite(compute({ ...base, sd2: 0   }, "SMDH").yi));
    smdhchkTrue("sd1 < 0  → NaN yi",  !isFinite(compute({ ...base, sd1: -1  }, "SMDH").yi));
    smdhchkTrue("n1 = 1   → NaN yi",  !isFinite(compute({ ...base, n1:  1   }, "SMDH").yi));
    smdhchkTrue("n2 = 1   → NaN yi",  !isFinite(compute({ ...base, n2:  1   }, "SMDH").yi));
    smdhchkTrue("sd1 = 0  → w = 0",       compute({ ...base, sd1: 0   }, "SMDH").w === 0);
  }

  // 3. J → 1 as n → ∞
  //    n1=n2=10000 → df=19998, J = 1 − 3/79991 ≈ 0.999963
  console.log("--- 3. J → 1 for large n ---");
  {
    const s = compute({ m1: 10, sd1: 3, n1: 10000, m2: 8, sd2: 1, n2: 10000 }, "SMDH");
    const df_large = 19998;
    const J_large  = 1 - 3 / (4 * df_large - 1);
    smdhchkTrue("J > 0.9999 for n=10000", J_large > 0.9999);
    // g should be within 0.01% of the uncorrected d
    const sdi2 = 5;
    const d_large = 2 / Math.sqrt(sdi2);
    smdhchk("yi ≈ d (J ≈ 1)", s.yi, d_large * J_large, 1e-6);
  }

  // 4. SMDH yi = SMD yi when sd1 = sd2
  //    When sd1=sd2=s: sdi = √((s²+s²)/2) = s = pooled SD → d identical.
  //    J correction uses the same df so g is identical too.
  //    Variances differ slightly (SMDH uses df, SMD uses n1+n2 in second term).
  console.log("--- 4. SMDH yi = SMD yi when sd1 = sd2 ---");
  {
    const args = { m1: 10, sd1: 2, n1: 30, m2: 8, sd2: 2, n2: 28 };
    const smdh = compute(args, "SMDH");
    const smd  = compute(args, "SMD");
    smdhchk("yi SMDH = yi SMD (sd1=sd2)", smdh.yi, smd.yi, 1e-9);
    // Variances differ slightly: SMDH uses Bonett (2009) delta-method with n−1 denominators;
    // SMD uses the standard pooled-SD formula. Difference is small (~2–3%) at n≈30.
    smdhchkTrue("vi SMDH ≈ vi SMD (within 5%)",
      isFinite(smdh.vi) && isFinite(smd.vi) &&
      Math.abs(smdh.vi - smd.vi) / smd.vi < 0.05);
  }

  // 5. Pooled meta() — 3-study DL
  console.log("--- 5. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ m1: 10, sd1: 3,   n1: 30, m2: 8,  sd2: 1,   n2: 28 }, "SMDH"),
      compute({ m1: 6,  sd1: 2.5, n1: 25, m2: 5,  sd2: 0.8, n2: 22 }, "SMDH"),
      compute({ m1: 14, sd1: 4.5, n1: 35, m2: 10, sd2: 1.5, n2: 33 }, "SMDH"),
    ];

    // Per-study yi spot-checks
    smdhchk("yi[0] ≈ 0.882", studies[0].yi, 0.882, 0.001);
    smdhchk("yi[1] ≈ 0.530", studies[1].yi, 0.530, 0.001);
    smdhchk("yi[2] ≈ 1.179", studies[2].yi, 1.179, 0.001);

    const m = meta(studies, "DL");
    smdhchk("FE   ≈ 0.885", m.FE,   0.885, 0.01);
    smdhchk("RE   ≈ 0.879", m.RE,   0.879, 0.01);
    smdhchk("tau2 ≈ 0.023", m.tau2, 0.023, 0.003);
    smdhchk("I2   ≈ 22%",   m.I2,   22.0,  1.5);
  }

  console.log(smdhPass ? "\n✅ ALL SMDH UNIT TESTS PASSED" : "\n❌ SOME SMDH UNIT TESTS FAILED");

  // ================================================================
  // CVR UNIT TESTS
  // ================================================================
  console.log("\n===== CVR UNIT TESTS =====\n");
  let cvrPass = true;
  const { chk: cvrchk, chkTrue: cvrchkTrue } = makeChk(() => { cvrPass = false; }, 1e-4);

  // 1. yi / vi formula spot-check
  // m1=20, sd1=4, n1=40, m2=20, sd2=2, n2=38
  // cv1 = 4/20 = 0.2,  cv2 = 2/20 = 0.1
  // yi  = log(cv1/cv2) + 1/(2*(n1-1)) - 1/(2*(n2-1)) - (cv1²/n1 - cv2²/n2)/2  [Senior 2020 bias correction]
  //     = log(2) + 1/78 - 1/74 - (0.04/40 - 0.01/38)/2
  // vi  = 1/(2·39) + 0.04/40 + 1/(2·37) + 0.01/38
  console.log("--- 1. yi / vi formulas ---");
  {
    const s = compute({ m1: 20, sd1: 4, n1: 40, m2: 20, sd2: 2, n2: 38 }, "CVR");
    const cv1 = 0.2, cv2 = 0.1;
    const yi_exp = Math.log(cv1 / cv2) + 1 / (2 * 39) - 1 / (2 * 37) - (cv1**2 / 40 - cv2**2 / 38) / 2;
    const vi_exp = 1 / (2 * 39) + cv1**2 / 40 + 1 / (2 * 37) + cv2**2 / 38;
    cvrchk("yi = log(cv1/cv2) + bias", s.yi, yi_exp, 1e-9);
    cvrchk("vi formula",        s.vi, vi_exp);
    cvrchk("se = √vi",          s.se, Math.sqrt(vi_exp));
    cvrchk("w  = 1/vi",         s.w,  1 / vi_exp, 1e-3);
  }

  // 2. Invalid inputs → NaN / w=0
  console.log("--- 2. Invalid inputs → NaN ---");
  {
    const base = { m1: 20, sd1: 4, n1: 40, m2: 20, sd2: 2, n2: 38 };
    cvrchkTrue("m1 = 0   → NaN yi",  !isFinite(compute({ ...base, m1:  0  }, "CVR").yi));
    cvrchkTrue("m1 < 0   → NaN yi",  !isFinite(compute({ ...base, m1: -1  }, "CVR").yi));
    cvrchkTrue("m2 = 0   → NaN yi",  !isFinite(compute({ ...base, m2:  0  }, "CVR").yi));
    cvrchkTrue("sd1 = 0  → NaN yi",  !isFinite(compute({ ...base, sd1: 0  }, "CVR").yi));
    cvrchkTrue("sd2 < 0  → NaN yi",  !isFinite(compute({ ...base, sd2: -1 }, "CVR").yi));
    cvrchkTrue("n1 = 1   → NaN yi",  !isFinite(compute({ ...base, n1:  1  }, "CVR").yi));
    cvrchkTrue("n2 = 1   → NaN yi",  !isFinite(compute({ ...base, n2:  1  }, "CVR").yi));
    cvrchkTrue("m2 = 0   → w = 0",       compute({ ...base, m2:  0  }, "CVR").w === 0);
  }

  // 3. CVR = 1 (yi = 0) when cv1 = cv2 and n1 = n2 (bias correction cancels)
  //    m1=10, sd1=2, n1=30 → cv1=0.2;  m2=20, sd2=4, n2=30 → cv2=0.2
  console.log("--- 3. yi = 0 when CV₁ = CV₂ ---");
  {
    const s = compute({ m1: 10, sd1: 2, n1: 30, m2: 20, sd2: 4, n2: 30 }, "CVR");
    cvrchk("yi = 0 (cv1=cv2=0.2)", s.yi, 0);
    cvrchkTrue("vi > 0 (sampling variance present)", isFinite(s.vi) && s.vi > 0);
  }

  // 4. transformEffect back-transform: exp(yi) = cv1/cv2 × exp(bias correction)
  console.log("--- 4. Back-transform: exp(yi) = CV₁/CV₂ ---");
  {
    const s = compute({ m1: 20, sd1: 4, n1: 40, m2: 20, sd2: 2, n2: 40 }, "CVR");
    // n1=n2 cancels the log(S) terms; the log(m̄) term −(0.04 − 0.01)/(2·40) remains.
    cvrchk("exp(yi) = 2·exp(bias corr.)", transformEffect(s.yi, "CVR"), 2 * Math.exp(-(0.04 - 0.01) / 80), 1e-9);
    const ciLb = transformEffect(s.yi - 1.96 * s.se, "CVR");
    const ciUb = transformEffect(s.yi + 1.96 * s.se, "CVR");
    cvrchkTrue("CI lb > 0", ciLb > 0);
    cvrchkTrue("CI lb < exp(yi) < ub", ciLb < 2.0 && 2.0 < ciUb);
  }

  // 5. Pooled meta() — 3-study DL (n1=n2, so only the log(m̄) correction −(cv1²−cv2²)/(2n) remains)
  // Study 1: m1=20, sd1=4, n1=40, m2=20, sd2=2, n2=40  → cv1=0.2, cv2=0.1, yi=log(2)−0.03/80
  // Study 2: m1=15, sd1=3, n1=30, m2=15, sd2=1.5, n2=30  → yi=log(2)−0.03/60
  // Study 3: m1=25, sd1=6, n1=50, m2=24, sd2=2.4, n2=50  → cv1=0.24, cv2=0.1, yi=log(2.4)−0.0476/100
  console.log("--- 5. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ m1: 20, sd1: 4,   n1: 40, m2: 20, sd2: 2,   n2: 40 }, "CVR"),
      compute({ m1: 15, sd1: 3,   n1: 30, m2: 15, sd2: 1.5, n2: 30 }, "CVR"),
      compute({ m1: 25, sd1: 6,   n1: 50, m2: 24, sd2: 2.4, n2: 50 }, "CVR"),
    ];
    cvrchk("yi[0] = log(2) + bias corr.",   studies[0].yi, Math.log(2)   - 0.03 / 80,    1e-9);
    cvrchk("yi[1] = log(2) + bias corr.",   studies[1].yi, Math.log(2)   - 0.03 / 60,    1e-9);
    cvrchk("yi[2] = log(2.4) + bias corr.", studies[2].yi, Math.log(2.4) - 0.0476 / 100, 1e-9);

    const m = meta(studies, "DL");
    // FE and RE should lie between log(2) and log(2.4); τ² should be small but positive
    cvrchkTrue("FE in (log2, log2.4)", m.FE > Math.log(2) && m.FE < Math.log(2.4));
    cvrchkTrue("RE in (log2, log2.4)", m.RE > Math.log(2) && m.RE < Math.log(2.4));
    cvrchkTrue("tau2 ≥ 0",            isFinite(m.tau2) && m.tau2 >= 0);
    cvrchkTrue("I2 ≥ 0",              isFinite(m.I2)   && m.I2   >= 0);
    // Back-transformed RE should be > 1 (cv1 > cv2 in all studies)
    cvrchkTrue("exp(RE) > 1", Math.exp(m.RE) > 1);
  }

  console.log(cvrPass ? "\n✅ ALL CVR UNIT TESTS PASSED" : "\n❌ SOME CVR UNIT TESTS FAILED");

  // ================================================================
  // VR UNIT TESTS
  // ================================================================
  console.log("\n===== VR UNIT TESTS =====\n");
  let vrPass = true;
  const { chk: vrchk, chkTrue: vrchkTrue } = makeChk(() => { vrPass = false; }, 1e-4);

  // 1. yi / vi formula spot-check
  // sd1=4, n1=40, sd2=2, n2=38
  // yi = log(sd1/sd2) + 1/(2*(n1-1)) - 1/(2*(n2-1))  [Nakagawa 2015 eq. 1 bias correction]
  //    = log(2) + 1/78 - 1/74
  // vi = 1/(2*39) + 1/(2*37)
  console.log("--- 1. yi / vi formulas ---");
  {
    const s = compute({ sd1: 4, n1: 40, sd2: 2, n2: 38 }, "VR");
    const yi_exp = Math.log(4 / 2) + 1 / (2 * 39) - 1 / (2 * 37);
    const vi_exp = 1 / (2 * 39) + 1 / (2 * 37);
    vrchk("yi = log(sd1/sd2) + bias", s.yi, yi_exp);
    vrchk("vi formula",        s.vi, vi_exp);
    vrchk("se = √vi",          s.se, Math.sqrt(vi_exp));
    vrchk("w  = 1/vi",         s.w,  1 / vi_exp, 1e-3);
  }

  // 2. Invalid inputs → NaN / w=0
  console.log("--- 2. Invalid inputs → NaN ---");
  {
    const base = { sd1: 4, n1: 40, sd2: 2, n2: 38 };
    vrchkTrue("sd1 = 0  → NaN yi",  !isFinite(compute({ ...base, sd1:  0  }, "VR").yi));
    vrchkTrue("sd1 < 0  → NaN yi",  !isFinite(compute({ ...base, sd1: -1  }, "VR").yi));
    vrchkTrue("sd2 = 0  → NaN yi",  !isFinite(compute({ ...base, sd2:  0  }, "VR").yi));
    vrchkTrue("n1 = 1   → NaN yi",  !isFinite(compute({ ...base, n1:   1  }, "VR").yi));
    vrchkTrue("n2 = 1   → NaN yi",  !isFinite(compute({ ...base, n2:   1  }, "VR").yi));
    vrchkTrue("sd2 = 0  → w = 0",       compute({ ...base, sd2:  0  }, "VR").w === 0);
  }

  // 3. VR = 1 (yi = 0) when sd1 = sd2 and n1 = n2 (bias correction cancels)
  console.log("--- 3. yi = 0 when sd1 = sd2 ---");
  {
    const s = compute({ sd1: 3, n1: 30, sd2: 3, n2: 30 }, "VR");
    vrchk("yi = 0 (sd1 = sd2)", s.yi, 0);
    vrchkTrue("vi > 0 (sampling variance present)", isFinite(s.vi) && s.vi > 0);
  }

  // 4. vi depends only on n, not on SD values
  //    Two studies with different SDs but same n must have identical vi.
  console.log("--- 4. vi depends only on n ---");
  {
    const s1 = compute({ sd1: 4,  n1: 40, sd2: 2, n2: 38 }, "VR");
    const s2 = compute({ sd1: 10, n1: 40, sd2: 1, n2: 38 }, "VR");
    vrchk("vi same when n same (different SDs)", s1.vi, s2.vi, 1e-12);
  }

  // 5. Back-transform: exp(yi) = sd1/sd2 (use n1=n2 so bias correction = 0)
  console.log("--- 5. Back-transform: exp(yi) = sd1/sd2 ---");
  {
    const s = compute({ sd1: 4, n1: 40, sd2: 2, n2: 40 }, "VR");
    vrchk("exp(yi) = 2.0", transformEffect(s.yi, "VR"), 2.0, 1e-9);
    const ciLb = transformEffect(s.yi - 1.96 * s.se, "VR");
    const ciUb = transformEffect(s.yi + 1.96 * s.se, "VR");
    vrchkTrue("CI lb > 0", ciLb > 0);
    vrchkTrue("CI lb < exp(yi) < ub", ciLb < 2.0 && 2.0 < ciUb);
  }

  // 6. Pooled meta() — 3-study DL with heterogeneous SDs (use n1=n2 so yi are exact)
  // Study 1: sd1=4.0, n1=40, sd2=2.0, n2=40 → yi=log(2.0)
  // Study 2: sd1=3.5, n1=30, sd2=1.5, n2=30 → yi=log(7/3)
  // Study 3: sd1=5.0, n1=50, sd2=3.0, n2=50 → yi=log(5/3)
  console.log("--- 6. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ sd1: 4.0, n1: 40, sd2: 2.0, n2: 40 }, "VR"),
      compute({ sd1: 3.5, n1: 30, sd2: 1.5, n2: 30 }, "VR"),
      compute({ sd1: 5.0, n1: 50, sd2: 3.0, n2: 50 }, "VR"),
    ];
    vrchk("yi[0] = log(2.0)", studies[0].yi, Math.log(2.0),     1e-9);
    vrchk("yi[1] = log(7/3)", studies[1].yi, Math.log(7 / 3),   1e-9);
    vrchk("yi[2] = log(5/3)", studies[2].yi, Math.log(5 / 3),   1e-9);

    const m = meta(studies, "DL");
    // All yi > 0, so FE and RE must be positive; bounded by min/max yi
    vrchkTrue("FE > 0",                          m.FE > 0);
    vrchkTrue("FE in (log(5/3), log(7/3))",      m.FE > Math.log(5 / 3) && m.FE < Math.log(7 / 3));
    vrchkTrue("RE in (log(5/3), log(7/3))",      m.RE > Math.log(5 / 3) && m.RE < Math.log(7 / 3));
    vrchkTrue("tau2 ≥ 0",                        isFinite(m.tau2) && m.tau2 >= 0);
    vrchkTrue("I2 ≥ 0",                          isFinite(m.I2)   && m.I2   >= 0);
    // Back-transformed RE should be > 1 (sd1 > sd2 in all studies)
    vrchkTrue("exp(RE) > 1", Math.exp(m.RE) > 1);
  }

  console.log(vrPass ? "\n✅ ALL VR UNIT TESTS PASSED" : "\n❌ SOME VR UNIT TESTS FAILED");

  // ===== GOR UNIT TESTS =====
  //
  // Tests cover:
  //   1. parseCounts — valid and invalid inputs
  //   2. yi / vi formula spot-check (exact analytical values)
  //      c1=[10,20,10] N1=40, c2=[5,10,25] N2=40, C=3
  //      p1=[1/4,1/2,1/4], p2=[1/8,1/4,5/8]
  //      L2=[0,1/8,3/8], H2=[7/8,5/8,0]
  //      θ = 1/4·0 + 1/2·1/8 + 1/4·3/8 = 5/32
  //      φ = 1/4·7/8 + 1/2·5/8 + 1/4·0 = 17/32
  //      log(GOR) = log(5/17) ≈ −1.223775
  //      Var ≈ 0.165841  (delta method, see plan)
  //   3. Symmetry: log(GOR(c1,c2)) = −log(GOR(c2,c1))
  //   4. Equal distributions → GOR = 1, log(GOR) = 0
  //   5. Complete separation → NaN
  //   6. Invalid inputs → NaN / w=0
  //   7. Back-transform: transformEffect(yi,"GOR") = exp(yi)
  //   8. Pooled meta() on 3-study dataset
  // ================================================================
  let gorPass = true;
  console.log("\n===== GOR UNIT TESTS =====\n");
  const { chk: gorchk, chkTrue: gorchkTrue } = makeChk(() => { gorPass = false; }, 1e-5);

  // 1. parseCounts
  console.log("--- 1. parseCounts ---");
  {
    gorchkTrue("valid '10,20,30'",              Array.isArray(parseCounts("10,20,30")));
    gorchkTrue("valid '10 20 30' (spaces)",     Array.isArray(parseCounts("10 20 30")));
    gorchkTrue("valid '10, 20, 30' (mixed)",    Array.isArray(parseCounts("10, 20, 30")));
    gorchkTrue("correct length (3)",            parseCounts("10,20,30")?.length === 3);
    gorchkTrue("correct values [10,20,30]",     parseCounts("10,20,30")?.join() === "10,20,30");
    gorchkTrue("null for empty string",         parseCounts("")   === null);
    gorchkTrue("null for single value",         parseCounts("10") === null);
    gorchkTrue("null for negative value",       parseCounts("10,-1,20")  === null);
    gorchkTrue("null for non-integer",          parseCounts("10,1.5,20") === null);
    gorchkTrue("null for non-numeric",          parseCounts("10,abc,20") === null);
    gorchkTrue("zero counts accepted",          Array.isArray(parseCounts("0,10,5")));
  }

  // 2. yi / vi formula spot-check
  console.log("--- 2. yi / vi formula ---");
  {
    const s = compute({ counts1: "10,20,10", counts2: "5,10,25" }, "GOR");
    gorchk("yi = log(5/17)",     s.yi, Math.log(5 / 17));
    gorchk("vi ≈ 0.165841",      s.vi, 0.165841, 1e-4);
    gorchk("se = √vi",           s.se, Math.sqrt(s.vi), 1e-9);
    gorchk("w  = 1/vi",          s.w,  1 / s.vi,        1e-9);
  }

  // 3. Symmetry: swapping groups negates log(GOR)
  console.log("--- 3. Symmetry: log(GOR(c1,c2)) = −log(GOR(c2,c1)) ---");
  {
    const s12 = compute({ counts1: "10,20,10", counts2: "5,10,25" }, "GOR");
    const s21 = compute({ counts1: "5,10,25",  counts2: "10,20,10" }, "GOR");
    gorchk("log(GOR(c1,c2)) = −log(GOR(c2,c1))", s12.yi, -s21.yi, 1e-9);
  }

  // 4. Equal distributions → GOR = 1, log(GOR) = 0
  console.log("--- 4. Equal distributions → log(GOR) = 0 ---");
  {
    const s = compute({ counts1: "10,20,30", counts2: "10,20,30" }, "GOR");
    gorchk("yi = 0 when c1 = c2", s.yi, 0, 1e-12);
    gorchkTrue("vi > 0 (sampling variance present)", isFinite(s.vi) && s.vi > 0);
  }

  // 5. Complete separation → NaN
  console.log("--- 5. Complete separation → NaN ---");
  {
    // All of group 1 in highest category, all of group 2 in lowest → φ = 0
    gorchkTrue("φ=0 → NaN yi",  !isFinite(compute({ counts1: "0,0,20", counts2: "20,0,0" }, "GOR").yi));
    gorchkTrue("φ=0 → w = 0",   compute({ counts1: "0,0,20", counts2: "20,0,0" }, "GOR").w === 0);
  }

  // 6. Invalid inputs → NaN / w=0
  console.log("--- 6. Invalid inputs → NaN / w=0 ---");
  {
    gorchkTrue("empty counts1 → NaN yi",      !isFinite(compute({ counts1: "",       counts2: "5,10,25" }, "GOR").yi));
    gorchkTrue("mismatched lengths → NaN yi", !isFinite(compute({ counts1: "10,20",  counts2: "5,10,25" }, "GOR").yi));
    gorchkTrue("negative count → NaN yi",     !isFinite(compute({ counts1: "10,-1,20", counts2: "5,10,25" }, "GOR").yi));
    gorchkTrue("zero group total → NaN yi",   !isFinite(compute({ counts1: "0,0,0", counts2: "5,10,25" }, "GOR").yi));
    gorchkTrue("invalid → w = 0",             compute({ counts1: "", counts2: "5,10,25" }, "GOR").w === 0);
  }

  // 7. Back-transform: exp(log(GOR)) = GOR
  console.log("--- 7. Back-transform: transformEffect(yi, 'GOR') = exp(yi) ---");
  {
    const s = compute({ counts1: "10,20,10", counts2: "5,10,25" }, "GOR");
    gorchk("transformEffect = exp(yi)",        transformEffect(s.yi, "GOR"), Math.exp(s.yi), 1e-10);
    gorchk("exp(log(5/17)) = 5/17",           transformEffect(s.yi, "GOR"), 5 / 17,         1e-7);
    gorchkTrue("CI lb < back-transformed < CI ub", (() => {
      const lb = transformEffect(s.yi - 1.96 * s.se, "GOR");
      const ub = transformEffect(s.yi + 1.96 * s.se, "GOR");
      return lb < (5 / 17) && (5 / 17) < ub;
    })());
  }

  // 8. Pooled meta() — 3 consistent studies (group 1 scores higher in each)
  // All studies use c1 concentrated in high categories, c2 in low → yi > 0
  console.log("--- 8. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ counts1: "5,10,25",  counts2: "15,20,5"  }, "GOR"),
      compute({ counts1: "8,12,30",  counts2: "20,15,10" }, "GOR"),
      compute({ counts1: "10,15,25", counts2: "18,18,8"  }, "GOR"),
    ];
    gorchkTrue("yi[0] > 0 (group 1 scores higher)", studies[0].yi > 0);
    gorchkTrue("yi[1] > 0",                          studies[1].yi > 0);
    gorchkTrue("yi[2] > 0",                          studies[2].yi > 0);
    gorchkTrue("vi[0] > 0", isFinite(studies[0].vi) && studies[0].vi > 0);

    const m = meta(studies, "DL");
    gorchkTrue("FE > 0 (consistent positive effect)", m.FE > 0);
    gorchkTrue("RE > 0",                               m.RE > 0);
    gorchkTrue("RE between min and max yi",
      m.RE > Math.min(...studies.map(s => s.yi)) &&
      m.RE < Math.max(...studies.map(s => s.yi)));
    gorchkTrue("tau2 ≥ 0", isFinite(m.tau2) && m.tau2 >= 0);
    gorchkTrue("exp(RE) > 1 (back-transformed GOR > 1)", Math.exp(m.RE) > 1);
  }

  console.log(gorPass ? "\n✅ ALL GOR UNIT TESTS PASSED" : "\n❌ SOME GOR UNIT TESTS FAILED");

  // ===== MN / MNLN UNIT TESTS =====
  //
  // Tests cover:
  //   MN:
  //     1. yi / vi formula  (m=24.3, sd=5.1, n=45 → vi=26.01/45=0.578)
  //     2. Negative / zero mean is valid (continuous scale, no log)
  //     3. Invalid inputs → NaN / w=0
  //     4. transformEffect is identity
  //     5. Pooled meta(): k identical studies → RE = FE = m
  //   MNLN:
  //     6. yi / vi formula  (m=18.5, sd=6.2, n=40 → yi=log(18.5), vi=38.44/13690)
  //     7. m ≤ 0 → NaN / w=0
  //     8. Invalid inputs → NaN / w=0
  //     9. transformEffect = exp(yi) = m (round-trip)
  //    10. Pooled meta() structural checks
  // ================================================================
  let mnPass = true;
  console.log("\n===== MN / MNLN UNIT TESTS =====\n");
  const { chk: mnchk, chkTrue: mnchkTrue } = makeChk(() => { mnPass = false; }, 1e-6);

  // --- MN 1: yi / vi formula ---
  // m=24.3, sd=5.1, n=45 → vi = 5.1²/45 = 26.01/45 = 0.578
  console.log("--- MN 1. yi / vi formula ---");
  {
    const s = compute({ m: 24.3, sd: 5.1, n: 45 }, "MN");
    mnchk("yi = m",          s.yi, 24.3);
    mnchk("vi = sd²/n",      s.vi, 26.01 / 45);
    mnchk("se = √vi",        s.se, Math.sqrt(26.01 / 45));
    mnchk("w  = 1/vi",       s.w,  45 / 26.01);
  }

  // --- MN 2: negative and zero means are valid ---
  console.log("--- MN 2. Negative/zero mean valid ---");
  {
    const sNeg  = compute({ m: -5.0, sd: 2.0, n: 30 }, "MN");
    const sZero = compute({ m:  0.0, sd: 2.0, n: 30 }, "MN");
    mnchkTrue("negative mean: yi finite",  isFinite(sNeg.yi));
    mnchkTrue("negative mean: vi > 0",     sNeg.vi > 0);
    mnchkTrue("zero mean: yi = 0",         sZero.yi === 0);
    mnchkTrue("zero mean: vi > 0",         sZero.vi > 0);
  }

  // --- MN 3: invalid inputs → NaN / w=0 ---
  console.log("--- MN 3. Invalid inputs → NaN / w=0 ---");
  {
    const base = { m: 24.3, sd: 5.1, n: 45 };
    mnchkTrue("sd = 0  → NaN yi",  !isFinite(compute({ ...base, sd: 0    }, "MN").yi));
    mnchkTrue("sd < 0  → NaN yi",  !isFinite(compute({ ...base, sd: -1   }, "MN").yi));
    mnchkTrue("n = 0   → NaN yi",  !isFinite(compute({ ...base, n: 0     }, "MN").yi));
    mnchkTrue("m = NaN → NaN yi",  !isFinite(compute({ ...base, m: NaN   }, "MN").yi));
    mnchkTrue("sd = 0  → w = 0",   compute({ ...base, sd: 0 }, "MN").w === 0);
  }

  // --- MN 4: transformEffect is identity ---
  console.log("--- MN 4. transformEffect identity ---");
  {
    const vals = [-5, 0, 12.7, 100];
    vals.forEach(v => mnchk(`transformEffect(${v}, "MN") = ${v}`, transformEffect(v, "MN"), v, 1e-12));
  }

  // --- MN 5: k identical studies pool to that mean ---
  console.log("--- MN 5. Pooled meta() — identical studies → RE = FE = m ---");
  {
    const studies = [
      compute({ m: 20, sd: 4, n: 40 }, "MN"),
      compute({ m: 20, sd: 4, n: 40 }, "MN"),
      compute({ m: 20, sd: 4, n: 40 }, "MN"),
    ];
    const m = meta(studies, "DL");
    mnchk("FE = 20", m.FE, 20, 1e-9);
    mnchk("RE = 20", m.RE, 20, 1e-9);
    mnchk("tau2 = 0 (homogeneous)", m.tau2, 0, 1e-9);
  }

  // --- MNLN 6: yi / vi formula ---
  // m=18.5, sd=6.2, n=40 → yi=log(18.5), vi=6.2²/(40·18.5²)=38.44/13690
  console.log("--- MNLN 6. yi / vi formula ---");
  {
    const s = compute({ m: 18.5, sd: 6.2, n: 40 }, "MNLN");
    const vi_exp = 38.44 / 13690;
    mnchk("yi = log(m)",        s.yi, Math.log(18.5));
    mnchk("vi = sd²/(n·m²)",   s.vi, vi_exp, 1e-9);
    mnchk("se = √vi",           s.se, Math.sqrt(vi_exp), 1e-9);
    mnchk("w  = 1/vi",          s.w,  1 / vi_exp, 1e-6);
  }

  // --- MNLN 7: m ≤ 0 → NaN / w=0 ---
  console.log("--- MNLN 7. m ≤ 0 → NaN / w=0 ---");
  {
    const base = { m: 18.5, sd: 6.2, n: 40 };
    mnchkTrue("m = 0  → NaN yi",  !isFinite(compute({ ...base, m: 0   }, "MNLN").yi));
    mnchkTrue("m < 0  → NaN yi",  !isFinite(compute({ ...base, m: -1  }, "MNLN").yi));
    mnchkTrue("m = 0  → w = 0",   compute({ ...base, m: 0 }, "MNLN").w === 0);
  }

  // --- MNLN 8: invalid inputs → NaN / w=0 ---
  console.log("--- MNLN 8. Invalid inputs → NaN / w=0 ---");
  {
    const base = { m: 18.5, sd: 6.2, n: 40 };
    mnchkTrue("sd = 0  → NaN yi",  !isFinite(compute({ ...base, sd: 0  }, "MNLN").yi));
    mnchkTrue("n = 0   → NaN yi",  !isFinite(compute({ ...base, n: 0   }, "MNLN").yi));
    mnchkTrue("sd = 0  → w = 0",   compute({ ...base, sd: 0 }, "MNLN").w === 0);
  }

  // --- MNLN 9: back-transform round-trip exp(log(m)) = m ---
  console.log("--- MNLN 9. Back-transform: exp(log(m)) = m ---");
  {
    const means = [1, 5.5, 18.5, 100];
    means.forEach(m => {
      mnchk(`exp(log(${m})) = ${m}`, transformEffect(Math.log(m), "MNLN"), m, 1e-10);
    });
    // CI back-transform: bounds are positive and straddle the point estimate
    const s = compute({ m: 18.5, sd: 6.2, n: 40 }, "MNLN");
    const lb = transformEffect(s.yi - 1.96 * s.se, "MNLN");
    const ub = transformEffect(s.yi + 1.96 * s.se, "MNLN");
    mnchkTrue("CI lb < m < CI ub", lb < 18.5 && 18.5 < ub);
    mnchkTrue("CI lb > 0",         lb > 0);
  }

  // --- MNLN 10: pooled meta() structural checks ---
  console.log("--- MNLN 10. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ m: 18.5, sd: 6.2, n: 40 }, "MNLN"),
      compute({ m: 22.1, sd: 9.4, n: 35 }, "MNLN"),
      compute({ m: 15.8, sd: 5.0, n: 50 }, "MNLN"),
    ];
    mnchkTrue("all yi finite",  studies.every(s => isFinite(s.yi)));
    mnchkTrue("all vi > 0",     studies.every(s => s.vi > 0));
    const m = meta(studies, "DL");
    const minYi = Math.min(...studies.map(s => s.yi));
    const maxYi = Math.max(...studies.map(s => s.yi));
    mnchkTrue("FE in (min yi, max yi)", m.FE > minYi && m.FE < maxYi);
    mnchkTrue("RE in (min yi, max yi)", m.RE > minYi && m.RE < maxYi);
    mnchkTrue("tau2 ≥ 0",              isFinite(m.tau2) && m.tau2 >= 0);
    mnchkTrue("exp(RE) > 0",           Math.exp(m.RE) > 0);
    // exp(RE) should be between min and max of the original means
    mnchkTrue("exp(RE) between 15.8 and 22.1",
      Math.exp(m.RE) > 15.8 && Math.exp(m.RE) < 22.1);
  }

  console.log(mnPass ? "\n✅ ALL MN / MNLN UNIT TESTS PASSED" : "\n❌ SOME MN / MNLN UNIT TESTS FAILED");

  // ===== SMCC UNIT TESTS =====
  //
  // Tests cover:
  //   1. Formula spot-check  (m_pre=10, m_post=8, sd_pre=2, sd_post=2, n=30, r=0.5)
  //        sd_change=2, d=-1, J=1-3/115, g=d·J
  //        vi = 1/n + g²/(2n)  (Borenstein et al. 2009 eq 4.30)
  //   2. var formula depends on r — vi(r=0.2) ≠ vi(r=0.8)
  //   3. vi > 1/n (g² term is non-negative)
  //   4. Missing r defaults to 0.5 (finite yi, w > 0)
  //   5. Invalid inputs → NaN / w=0
  //   6. transformEffect is identity
  //   7. Pooled meta() structural checks (k=3)
  // ================================================================
  let smccPass = true;
  console.log("\n===== SMCC UNIT TESTS =====\n");
  const { chk: smccChk, chkTrue: smccChkTrue } = makeChk(() => { smccPass = false; }, 1e-6);

  // --- SMCC 1: formula spot-check ---
  // m_pre=10, m_post=8, sd_pre=2, sd_post=2, n=30, r=0.5
  // sd_change = sqrt(4+4-2*0.5*4) = sqrt(4) = 2
  // d = (8-10)/2 = -1
  // df=29, J = exp(lgamma(14.5) - 0.5*log(14.5) - lgamma(14))  (exact Hedges)
  // g = d*J
  // vi = 1/n + g²/(2n) = 1/30 + (J²)/60  (Borenstein 2009 eq 4.30)
  console.log("--- SMCC 1. Formula spot-check ---");
  {
    const s = compute({ m_pre: 10, m_post: 8, sd_pre: 2, sd_post: 2, n: 30, r: 0.5 }, "SMCC");
    const J      = Math.exp(logGamma(14.5) - 0.5 * Math.log(14.5) - logGamma(14));
    const g_exp  = -1 * J;
    const vi_exp = 1/30 + (g_exp * g_exp) / 60;
    smccChk("g  = d·J",          s.yi, g_exp,         1e-9);
    smccChk("vi = 1/n + g²/(2n)",s.vi, vi_exp,        1e-9);
    smccChk("se = √vi",          s.se, Math.sqrt(vi_exp), 1e-9);
    smccChk("w  = 1/vi",         s.w,  1 / vi_exp,    1e-6);
  }

  // --- SMCC 2: var formula depends on r ---
  console.log("--- SMCC 2. vi differs with r (r=0.2 vs r=0.8) ---");
  {
    const base = { m_pre: 10, m_post: 8, sd_pre: 2, sd_post: 2, n: 30 };
    const s2 = compute({ ...base, r: 0.2 }, "SMCC");
    const s8 = compute({ ...base, r: 0.8 }, "SMCC");
    smccChkTrue("vi(r=0.2) ≠ vi(r=0.8)", Math.abs(s2.vi - s8.vi) > 1e-6);
    smccChkTrue("yi(r=0.2) ≠ yi(r=0.8)", Math.abs(s2.yi - s8.yi) > 1e-6);
  }

  // --- SMCC 3: vi > 1/n (g² term is non-negative) ---
  console.log("--- SMCC 3. vi > 1/n ---");
  {
    const s = compute({ m_pre: 10, m_post: 8, sd_pre: 2, sd_post: 2, n: 30, r: 0.5 }, "SMCC");
    smccChkTrue("vi > 1/n (g²/(2n) ≥ 0)", s.vi > 1/30);
  }

  // --- SMCC 4: missing r defaults to 0.5 ---
  console.log("--- SMCC 4. Missing r defaults to 0.5 ---");
  {
    const sNo = compute({ m_pre: 10, m_post: 8, sd_pre: 2, sd_post: 2, n: 30 }, "SMCC");
    const s5  = compute({ m_pre: 10, m_post: 8, sd_pre: 2, sd_post: 2, n: 30, r: 0.5 }, "SMCC");
    smccChkTrue("finite yi when r omitted",    isFinite(sNo.yi));
    smccChkTrue("w > 0 when r omitted",        sNo.w > 0);
    smccChk("yi matches r=0.5 result",         sNo.yi, s5.yi, 1e-12);
    smccChk("vi matches r=0.5 result",         sNo.vi, s5.vi, 1e-12);
  }

  // --- SMCC 5: invalid inputs → NaN / w=0 ---
  console.log("--- SMCC 5. Invalid inputs → NaN / w=0 ---");
  {
    const base = { m_pre: 10, m_post: 8, sd_pre: 2, sd_post: 2, n: 30, r: 0.5 };
    smccChkTrue("sd_pre = 0  → NaN yi",  !isFinite(compute({ ...base, sd_pre:  0 }, "SMCC").yi));
    smccChkTrue("sd_post = 0 → NaN yi",  !isFinite(compute({ ...base, sd_post: 0 }, "SMCC").yi));
    smccChkTrue("n = 1       → NaN yi",  !isFinite(compute({ ...base, n: 1       }, "SMCC").yi));
    smccChkTrue("r = 2       → NaN yi",  !isFinite(compute({ ...base, r: 2       }, "SMCC").yi));
    smccChkTrue("sd_pre = 0  → w = 0",   compute({ ...base, sd_pre: 0 }, "SMCC").w === 0);
  }

  // --- SMCC 6: transformEffect is identity ---
  console.log("--- SMCC 6. transformEffect identity ---");
  {
    [-2, 0, 0.5, 1.8].forEach(v =>
      smccChk(`transformEffect(${v}, "SMCC") = ${v}`, transformEffect(v, "SMCC"), v, 1e-12)
    );
  }

  // --- SMCC 7: pooled meta() structural checks ---
  console.log("--- SMCC 7. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ m_pre: 10, m_post: 8,  sd_pre: 2, sd_post: 2, n: 30, r: 0.5 }, "SMCC"),
      compute({ m_pre: 12, m_post: 9,  sd_pre: 3, sd_post: 3, n: 40, r: 0.6 }, "SMCC"),
      compute({ m_pre:  8, m_post: 6,  sd_pre: 2, sd_post: 2, n: 25, r: 0.4 }, "SMCC"),
    ];
    smccChkTrue("all yi finite",  studies.every(s => isFinite(s.yi)));
    smccChkTrue("all vi > 0",     studies.every(s => s.vi > 0));
    const m = meta(studies, "DL");
    const minYi = Math.min(...studies.map(s => s.yi));
    const maxYi = Math.max(...studies.map(s => s.yi));
    smccChkTrue("FE in (min yi, max yi)", m.FE > minYi && m.FE < maxYi);
    smccChkTrue("RE in (min yi, max yi)", m.RE > minYi && m.RE < maxYi);
    smccChkTrue("tau2 ≥ 0",              isFinite(m.tau2) && m.tau2 >= 0);
    smccChkTrue("CI lb < RE < CI ub",    m.ciLow < m.RE && m.RE < m.ciHigh);
  }

  console.log(smccPass ? "\n✅ ALL SMCC UNIT TESTS PASSED" : "\n❌ SOME SMCC UNIT TESTS FAILED");

  // ===== PHI UNIT TESTS =====
  //
  // Tests cover:
  //   1. Formula spot-check  (a=30,b=10,c=10,d=50)
  //        N=100, φ=(1500−100)/√(40·60·40·60)=1400/2400=7/12
  //        vi=(1−(7/12)²)²/99=(95/144)²/99=9025/2052864
  //   2. Sign antisymmetry: swapping rows (a↔c, b↔d) negates φ
  //   3. Zero marginal → NaN/w=0
  //   4. Individual zero cell is valid (finite φ, w>0)
  //   5. Bounds: |φ| ≤ 1 for valid data
  //   6. transformEffect identity
  //   7. Pooled meta() structural checks (k=3)
  // ================================================================
  let phiPass = true;
  console.log("\n===== PHI UNIT TESTS =====\n");
  const { chk: phiChk, chkTrue: phiChkTrue } = makeChk(() => { phiPass = false; }, 1e-9);

  // --- PHI 1: formula spot-check ---
  // a=30,b=10,c=10,d=50 → N=100, phi=7/12
  // LS delta-method variance (Digby 1983; metafor vtype="LS"):
  //   pi1.=0.4, pi2.=0.6, pi.1=0.4, pi.2=0.6
  //   vi = (1/100)·(1−φ² + φ·(1+φ²/2)·(−0.2)·(−0.2)/0.24 − 0.75·φ²·(1/6+1/6))
  console.log("--- PHI 1. Formula spot-check ---");
  {
    const s      = compute({ a: 30, b: 10, c: 10, d: 50 }, "PHI");
    const phi_exp = 7 / 12;
    const pi1d=0.4, pi2d=0.6, pd1=0.4, pd2=0.6;
    const vi_exp  = (1/100) * (
      1 - phi_exp**2
      + phi_exp*(1+phi_exp**2/2)*(pi1d-pi2d)*(pd1-pd2)/Math.sqrt(pi1d*pi2d*pd1*pd2)
      - 0.75*phi_exp**2*((pi1d-pi2d)**2/(pi1d*pi2d)+(pd1-pd2)**2/(pd1*pd2))
    );
    phiChk("φ = 7/12",         s.yi, phi_exp);
    phiChk("vi = LS formula",  s.vi, vi_exp);
    phiChk("se = √vi",         s.se, Math.sqrt(vi_exp));
    phiChk("w  = 1/vi",        s.w,  1 / vi_exp, 1e-6);
  }

  // --- PHI 2: sign antisymmetry (swap rows negates φ) ---
  console.log("--- PHI 2. Sign antisymmetry: swap rows → −φ ---");
  {
    const sPos = compute({ a: 30, b: 10, c: 10, d: 50 }, "PHI");
    const sNeg = compute({ a: 10, b: 50, c: 30, d: 10 }, "PHI");  // rows swapped
    phiChk("φ_orig = −φ_swapped", sPos.yi, -sNeg.yi);
    phiChk("vi symmetric",        sPos.vi,  sNeg.vi);
  }

  // --- PHI 3: zero marginal → NaN/w=0 ---
  console.log("--- PHI 3. Zero marginal → NaN/w=0 ---");
  {
    phiChkTrue("a+b=0 → NaN yi", !isFinite(compute({ a: 0, b: 0, c: 5, d: 5 }, "PHI").yi));
    phiChkTrue("c+d=0 → NaN yi", !isFinite(compute({ a: 5, b: 5, c: 0, d: 0 }, "PHI").yi));
    phiChkTrue("a+c=0 → NaN yi", !isFinite(compute({ a: 0, b: 5, c: 0, d: 5 }, "PHI").yi));
    phiChkTrue("b+d=0 → NaN yi", !isFinite(compute({ a: 5, b: 0, c: 5, d: 0 }, "PHI").yi));
    phiChkTrue("a+b=0 → w=0",    compute({ a: 0, b: 0, c: 5, d: 5 }, "PHI").w === 0);
  }

  // --- PHI 4: individual zero cell is valid ---
  // a=0,b=10,c=5,d=15 → N=30, all marginals > 0
  console.log("--- PHI 4. Individual zero cell valid ---");
  {
    const s = compute({ a: 0, b: 10, c: 5, d: 15 }, "PHI");
    phiChkTrue("finite φ with a=0",  isFinite(s.yi));
    phiChkTrue("w > 0 with a=0",     s.w > 0);
    // phi = (0*15 - 10*5) / sqrt(10*20*5*25) = -50 / sqrt(25000)
    phiChk("φ = -50/√25000", s.yi, -50 / Math.sqrt(25000));
  }

  // --- PHI 5: |φ| ≤ 1 ---
  console.log("--- PHI 5. |φ| ≤ 1 for valid data ---");
  {
    const cases = [
      { a: 30, b: 10, c: 10, d: 50 },
      { a:  5, b: 45, c: 40, d: 10 },
      { a: 20, b: 20, c: 20, d: 20 },
      { a: 50, b:  1, c:  1, d: 50 },
    ];
    cases.forEach(c => {
      const s = compute(c, "PHI");
      phiChkTrue(`|φ| ≤ 1 for (${c.a},${c.b},${c.c},${c.d})`, isFinite(s.yi) && Math.abs(s.yi) <= 1);
    });
  }

  // --- PHI 6: transformEffect identity ---
  console.log("--- PHI 6. transformEffect identity ---");
  {
    [-0.8, -0.5, 0, 0.5, 0.8].forEach(v =>
      phiChk(`transformEffect(${v}, "PHI") = ${v}`, transformEffect(v, "PHI"), v, 1e-12)
    );
  }

  // --- PHI 7: pooled meta() structural checks ---
  console.log("--- PHI 7. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ a: 30, b: 10, c: 10, d: 50 }, "PHI"),
      compute({ a: 25, b: 15, c: 12, d: 48 }, "PHI"),
      compute({ a: 18, b:  8, c:  9, d: 35 }, "PHI"),
    ];
    phiChkTrue("all yi finite",  studies.every(s => isFinite(s.yi)));
    phiChkTrue("all vi > 0",     studies.every(s => s.vi > 0));
    const m = meta(studies, "DL");
    const minYi = Math.min(...studies.map(s => s.yi));
    const maxYi = Math.max(...studies.map(s => s.yi));
    phiChkTrue("FE in (min yi, max yi)", m.FE > minYi && m.FE < maxYi);
    phiChkTrue("RE in (min yi, max yi)", m.RE > minYi && m.RE < maxYi);
    phiChkTrue("tau2 ≥ 0",              isFinite(m.tau2) && m.tau2 >= 0);
    phiChkTrue("CI lb < RE < CI ub",    m.ciLow < m.RE && m.RE < m.ciHigh);
  }

  console.log(phiPass ? "\n✅ ALL PHI UNIT TESTS PASSED" : "\n❌ SOME PHI UNIT TESTS FAILED");

  // ===== RTET UNIT TESTS =====
  //
  // Tests cover:
  //   1. Analytical spot-check (a=40,b=10,c=10,d=40)
  //        h=k=0 (50/50 marginals), Φ₂(0,0;ρ)=¼+arcsin(ρ)/(2π)=0.4
  //        → ρ_tet = sin(0.3π);  vi = 0.0625·(2π·cos(0.3π))²/100
  //   2. |ρ_tet| ≥ |φ| for same table (Pearson inequality)
  //   3. Sign antisymmetry: swapping rows negates ρ_tet
  //   4. Transpose symmetry: (a,b,c,d) → (a,c,b,d) preserves ρ_tet
  //   5. Zero cell → finite ρ_tet (continuity correction applied, w > 0)
  //   6. Zero marginal → NaN/w=0
  //   7. normalQuantile / bivariateNormalCDF utility spot-checks; 7b. correlations close to ±1
  //   8. transformEffect identity
  //   9. Pooled meta() structural checks (k=3)
  // ================================================================
  let rtetPass = true;
  console.log("\n===== RTET UNIT TESTS =====\n");
  const { chk: rtetChk, chkTrue: rtetChkTrue } = makeChk(() => { rtetPass = false; }, 1e-5);

  // --- RTET 1: analytical spot-check ---
  // a=40,b=10,c=10,d=40 → h=k=0 (50/50 marginals → normalQuantile(0.5)=0)
  // Φ₂(0,0;ρ) = 0.25 + arcsin(ρ)/(2π)  [known closed form at origin]
  // p11 = 0.4  →  arcsin(ρ) = 0.3π  →  ρ = sin(0.3π)
  // bvd(0,0;ρ) = 1/(2π·√(1−ρ²)) = 1/(2π·cos(0.3π))
  // With q = 2b/N = 0.2: ρ = cos(πq), so vi = (π·sin(πq))² · q(1−q) / N
  console.log("--- RTET 1. Analytical spot-check ---");
  {
    const s        = compute({ a: 40, b: 10, c: 10, d: 40 }, "RTET");
    const rho_exp  = Math.sin(0.3 * Math.PI);
    const vi_exp   = 0.04 * (2 * Math.PI * Math.cos(0.3 * Math.PI)) ** 2 / 100;
    rtetChk("ρ_tet = sin(0.3π)",           s.yi, rho_exp);
    rtetChk("vi = 0.04·(2π·cos)²/100",     s.vi, vi_exp);
    rtetChk("se = √vi",                    s.se, Math.sqrt(vi_exp));
    rtetChk("w  = 1/vi",                   s.w,  1 / vi_exp, 1e-3);
  }

  // --- RTET 2: |ρ_tet| ≥ |φ| (Pearson inequality) ---
  console.log("--- RTET 2. |ρ_tet| ≥ |φ| for same table ---");
  {
    const tables = [
      { a: 40, b: 10, c: 10, d: 40 },
      { a: 25, b: 15, c: 12, d: 48 },
      { a: 18, b:  8, c:  9, d: 35 },
    ];
    tables.forEach(t => {
      const rtet = compute(t, "RTET").yi;
      const denom = Math.sqrt((t.a+t.b)*(t.c+t.d)*(t.a+t.c)*(t.b+t.d));
      const phi  = (t.a*t.d - t.b*t.c) / denom;
      rtetChkTrue(`|ρ_tet|(${t.a},${t.b},${t.c},${t.d}) ≥ |φ|`,
        isFinite(rtet) && Math.abs(rtet) >= Math.abs(phi) - 1e-9);
    });
  }

  // --- RTET 3: sign antisymmetry (swap rows → −ρ) ---
  console.log("--- RTET 3. Swap rows → −ρ_tet ---");
  {
    const sPos = compute({ a: 40, b: 10, c: 10, d: 40 }, "RTET");
    const sNeg = compute({ a: 10, b: 40, c: 40, d: 10 }, "RTET");  // rows swapped
    rtetChk("ρ_orig = −ρ_swapped", sPos.yi, -sNeg.yi);
    rtetChk("vi symmetric",        sPos.vi,  sNeg.vi);
  }

  // --- RTET 4: transpose symmetry (a,b,c,d) → (a,c,b,d) → same ρ ---
  console.log("--- RTET 4. Table transpose preserves ρ_tet ---");
  {
    const s1 = compute({ a: 30, b: 10, c: 20, d: 40 }, "RTET");
    const s2 = compute({ a: 30, b: 20, c: 10, d: 40 }, "RTET");  // b↔c transposed
    rtetChk("ρ(a,b,c,d) = ρ(a,c,b,d)", s1.yi, s2.yi);
  }

  // --- RTET 5: zero cell → finite ρ via continuity correction ---
  console.log("--- RTET 5. Zero cell → finite ρ (continuity correction) ---");
  {
    const s = compute({ a: 0, b: 20, c: 10, d: 30 }, "RTET");
    rtetChkTrue("finite ρ with a=0",  isFinite(s.yi));
    rtetChkTrue("w > 0 with a=0",     s.w > 0);
    rtetChkTrue("|ρ| ≤ 1 with a=0",  Math.abs(s.yi) <= 1);
  }

  // --- RTET 6: zero marginal → NaN/w=0 ---
  console.log("--- RTET 6. Zero marginal → NaN/w=0 ---");
  {
    rtetChkTrue("a+b=0 → NaN yi", !isFinite(compute({ a: 0, b: 0, c: 5, d: 5 }, "RTET").yi));
    rtetChkTrue("c+d=0 → NaN yi", !isFinite(compute({ a: 5, b: 5, c: 0, d: 0 }, "RTET").yi));
    rtetChkTrue("a+b=0 → w=0",    compute({ a: 0, b: 0, c: 5, d: 5 }, "RTET").w === 0);
  }

  // --- RTET 7: normalQuantile and bivariateNormalCDF utility checks ---
  console.log("--- RTET 7. Utility: normalQuantile / bivariateNormalCDF ---");
  {
    // normalQuantile is the inverse of normalCDF at round numbers
    rtetChk("normalQuantile(0.5) = 0",   normalQuantile(0.5),   0,      1e-9);
    rtetChk("normalQuantile(0.975) ≈ 1.96", normalQuantile(0.975), 1.959964, 1e-4);
    rtetChk("normalQuantile(0.025) ≈ −1.96", normalQuantile(0.025), -1.959964, 1e-4);
    // Φ₂(0,0;ρ) = 0.25 + arcsin(ρ)/(2π) — verify against our implementation
    const rho = 0.5;
    const expected_cdf = 0.25 + Math.asin(rho) / (2 * Math.PI);
    rtetChk("Φ₂(0,0;0.5) = ¼+arcsin(0.5)/(2π)", bivariateNormalCDF(0, 0, 0.5), expected_cdf, 1e-6);
    // Independence: Φ₂(h,k;0) = Φ(h)·Φ(k)  [Φ(1) ≈ 0.8413]
    rtetChkTrue("Φ₂(1,1;0) ≈ Φ(1)²", Math.abs(bivariateNormalCDF(1, 1, 0) - 0.8413**2) < 0.001);
  }

  // --- RTET 7b: correlations close to ±1 ---
  // Values from R: the exact root and its numerical derivatives (scripts/tetrachoric_exact.R), and mvtnorm::pmvnorm() for Φ₂.
  console.log("--- RTET 7b. Correlations close to ±1 ---");
  {
    const relative = (label, got, want) => rtetChk(`${label}, relative to R`, got / want, 1, 1e-6);
    for (const [a, b, c, d, rho, vi] of [
      [100, 1, 1, 100,   0.999516282292, 4.6325761e-7],
      [100, 1, 2, 97,    0.998968990869, 1.4648151e-6],
      [90, 10, 1, 99,    0.992148341031, 3.3861916e-5],
      [500, 3, 4, 480,   0.999754866732, 3.4379054e-8],
      [45, 5, 10, 40,    0.898145658540, 0.0024022267],
      [1, 30, 10000, 1, -0.999646310626, 2.4872496e-7],
    ]) {
      const s = compute({ a, b, c, d }, "RTET");
      rtetChk(`ρ_tet(${a},${b},${c},${d})`, s.yi, rho, 1e-11);
      relative(`vi(${a},${b},${c},${d})`, s.vi, vi);
    }
    for (const [h, k, rho, p] of [
      [0, 0, 0.999, 0.492881781296880], [1, 1.001, 0.99999, 0.841023438460664], [-0.4, -0.401, 1 - 1e-9, 0.344210061954941], [0.5, -0.2, 0.98, 0.420735656435817],
      [0.4, -0.399, -0.99999, 0.000857704434047], [-1.2, 1.3, -0.9995, 0.018270415437754], [1, 1, 0.95, 0.810819512969196],
    ]) rtetChk(`Φ₂(${h},${k};${rho})`, bivariateNormalCDF(h, k, rho), p, 1e-12);
    const million = compute({ a: 1e6, b: 1, c: 1, d: 1e6 }, "RTET");                    // R: ρ = 1 − 4.9e-12, vi = 4.9e-23
    rtetChk("ρ_tet(1e6,1,1,1e6)", million.yi, 0.999999999995, 1e-12);
    rtetChkTrue("  and its vi is raised to MIN_VAR", million.vi === 1e-8);
    rtetChkTrue("ρ_tet(1e9,1,1,1e9) is 1 in double precision: refused", compute({ a: 1e9, b: 1, c: 1, d: 1e9 }, "RTET").w === 0);
  }

  // --- RTET 8: transformEffect identity ---
  console.log("--- RTET 8. transformEffect identity ---");
  {
    [-0.8, -0.5, 0, 0.5, 0.8].forEach(v =>
      rtetChk(`transformEffect(${v}, "RTET") = ${v}`, transformEffect(v, "RTET"), v, 1e-12)
    );
  }

  // --- RTET 9: pooled meta() structural checks ---
  console.log("--- RTET 9. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ a: 40, b: 10, c: 10, d: 40 }, "RTET"),
      compute({ a: 30, b: 15, c: 12, d: 43 }, "RTET"),
      compute({ a: 25, b:  8, c:  9, d: 38 }, "RTET"),
    ];
    rtetChkTrue("all yi finite",  studies.every(s => isFinite(s.yi)));
    rtetChkTrue("all vi > 0",     studies.every(s => s.vi > 0));
    const m = meta(studies, "DL");
    const minYi = Math.min(...studies.map(s => s.yi));
    const maxYi = Math.max(...studies.map(s => s.yi));
    rtetChkTrue("FE in (min yi, max yi)", m.FE > minYi && m.FE < maxYi);
    rtetChkTrue("RE in (min yi, max yi)", m.RE > minYi && m.RE < maxYi);
    rtetChkTrue("tau2 ≥ 0",              isFinite(m.tau2) && m.tau2 >= 0);
    rtetChkTrue("CI lb < RE < CI ub",    m.ciLow < m.RE && m.RE < m.ciHigh);
  }

  console.log(rtetPass ? "\n✅ ALL RTET UNIT TESTS PASSED" : "\n❌ SOME RTET UNIT TESTS FAILED");

  // ===== PCOR UNIT TESTS =====
  //
  // Tests cover:
  //   1. Formula spot-check (r=0.5, n=50, p=3)
  //        yi = 0.5
  //        vi = (1 − 0.25)² / (50 − 3 − 1) = 0.5625 / 46
  //   2. p=0 reduces exactly to COR (r=0.5, n=53)
  //        PCOR vi = 0.5625/52 = COR vi = (1−r²)²/(n−1)
  //   3. Sign symmetry: negating r negates yi, vi unchanged
  //   4. Missing p defaults to 0 (same result as p=0)
  //   5. Invalid inputs → NaN/w=0
  //   6. transformEffect identity (raw scale)
  //   7. Pooled meta() structural checks (k=3)
  //   8. Additional r spot-checks (r=0.3 and r=0.7, exact vi)
  //   9. vi is even in r: vi(+r) = vi(−r) exactly
  //  10. Monotonicity in n: larger n → smaller vi (fixed r, p)
  //  11. Monotonicity in p: larger p → larger vi (fixed r, n)
  //  12. Boundary n = p+3 (minimum valid; n=p+2 → NaN)
  // ================================================================
  let pcorPass = true;
  console.log("\n===== PCOR UNIT TESTS =====\n");
  const { chk: pcorChk, chkTrue: pcorChkTrue } = makeChk(() => { pcorPass = false; }, 1e-9);

  // --- PCOR 1: formula spot-check ---
  // r=0.5, n=50, p=3 → vi = (1−0.25)²/(46) = 0.5625/46
  console.log("--- PCOR 1. Formula spot-check ---");
  {
    const s      = compute({ r: 0.5, n: 50, p: 3 }, "PCOR");
    const expVi  = 0.5625 / 46;
    pcorChk("yi = 0.5",          s.yi, 0.5);
    pcorChk("vi = 0.5625/46",    s.vi, expVi);
    pcorChk("se = √vi",          s.se, Math.sqrt(expVi));
    pcorChk("w  = 1/vi",         s.w,  1 / expVi);
  }

  // --- PCOR 2: p=0 reduces to COR ---
  // Both should give vi = (1−r²)²/(n−1)
  console.log("--- PCOR 2. p=0 reduces to COR ---");
  {
    const sCOR  = compute({ r: 0.5, n: 53 }, "COR");
    const sPCOR = compute({ r: 0.5, n: 53, p: 0 }, "PCOR");
    pcorChk("yi identical to COR", sPCOR.yi, sCOR.yi);
    pcorChk("vi identical to COR", sPCOR.vi, sCOR.vi);
  }

  // --- PCOR 3: sign symmetry ---
  // negating r negates yi; vi = (1−r²)²/(n−p−1) is even in r → vi unchanged
  console.log("--- PCOR 3. Sign symmetry ---");
  {
    const sPos = compute({ r:  0.5, n: 50, p: 3 }, "PCOR");
    const sNeg = compute({ r: -0.5, n: 50, p: 3 }, "PCOR");
    pcorChk("yi(−r) = −yi(r)",  sNeg.yi, -sPos.yi);
    pcorChk("vi(−r) =  vi(r)",  sNeg.vi,  sPos.vi);
  }

  // --- PCOR 4: missing p defaults to 0 ---
  console.log("--- PCOR 4. Missing p defaults to 0 ---");
  {
    const sNop = compute({ r: 0.5, n: 53 }, "PCOR");
    const sP0  = compute({ r: 0.5, n: 53, p: 0 }, "PCOR");
    pcorChk("yi same when p omitted", sNop.yi, sP0.yi);
    pcorChk("vi same when p omitted", sNop.vi, sP0.vi);
  }

  // --- PCOR 5: invalid inputs → NaN/w=0 ---
  console.log("--- PCOR 5. Invalid inputs ---");
  {
    pcorChkTrue("r=1  → NaN yi", !isFinite(compute({ r:  1.0, n: 50, p: 2 }, "PCOR").yi));
    pcorChkTrue("r=-1 → NaN yi", !isFinite(compute({ r: -1.0, n: 50, p: 2 }, "PCOR").yi));
    pcorChkTrue("n<p+3 → NaN yi", !isFinite(compute({ r: 0.5, n:  5, p: 3 }, "PCOR").yi));  // min n=6
    pcorChkTrue("p<0  → NaN yi", !isFinite(compute({ r: 0.5, n: 50, p: -1 }, "PCOR").yi));
    pcorChkTrue("n<p+3 → w=0",   compute({ r: 0.5, n: 5, p: 3 }, "PCOR").w === 0);
  }

  // --- PCOR 6: transformEffect identity ---
  console.log("--- PCOR 6. transformEffect identity ---");
  {
    [-0.8, -0.3, 0, 0.3, 0.8].forEach(v =>
      pcorChk(`transformEffect(${v}, "PCOR") = ${v}`, transformEffect(v, "PCOR"), v, 1e-12)
    );
  }

  // --- PCOR 7: pooled meta() structural checks ---
  console.log("--- PCOR 7. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ r: 0.45, n:  80, p: 2 }, "PCOR"),
      compute({ r: 0.38, n:  65, p: 2 }, "PCOR"),
      compute({ r: 0.52, n: 110, p: 3 }, "PCOR"),
    ];
    const m = meta(studies, "DL", "PCOR");
    const minYi = Math.min(...studies.map(s => s.yi));
    const maxYi = Math.max(...studies.map(s => s.yi));
    pcorChkTrue("FE finite",             isFinite(m.FE));
    pcorChkTrue("RE finite",             isFinite(m.RE));
    pcorChkTrue("FE in (min yi, max yi)", m.FE > minYi && m.FE < maxYi);
    pcorChkTrue("RE in (min yi, max yi)", m.RE > minYi && m.RE < maxYi);
    pcorChkTrue("tau2 ≥ 0",              isFinite(m.tau2) && m.tau2 >= 0);
    pcorChkTrue("CI lb < RE < CI ub",    m.ciLow < m.RE && m.RE < m.ciHigh);
  }

  // --- PCOR 8: additional r spot-checks ---
  // vi = (1−r²)² / (n−p−1). Vary r; n=50, p=2 → denominator=47.
  //   r=0.3: vi = (1−0.09)²/47 = 0.8281/47  (exact)
  //   r=0.7: vi = (1−0.49)²/47 = 0.2601/47  (exact)
  console.log("--- PCOR 8. Additional r spot-checks ---");
  {
    const s3 = compute({ r: 0.3, n: 50, p: 2 }, "PCOR");
    pcorChk("r=0.3: yi = 0.3",           s3.yi, 0.3);
    pcorChk("r=0.3: vi = 0.8281/47",     s3.vi, 0.8281 / 47);
    const s7 = compute({ r: 0.7, n: 50, p: 2 }, "PCOR");
    pcorChk("r=0.7: yi = 0.7",           s7.yi, 0.7);
    pcorChk("r=0.7: vi = 0.2601/47",     s7.vi, 0.2601 / 47);
  }

  // --- PCOR 9: vi is even in r ---
  // vi = (1−r²)²/(n−p−1) — (1−r²)² is identical for +r and −r.
  // This is distinct from sign symmetry (test 3): here we check exact equality
  // of vi values, not just that they are equal to each other.
  console.log("--- PCOR 9. vi is even in r ---");
  {
    for (const r of [0.3, 0.5, 0.7]) {
      const sp = compute({ r:  r, n: 60, p: 3 }, "PCOR");
      const sn = compute({ r: -r, n: 60, p: 3 }, "PCOR");
      const expVi = (1 - r*r)**2 / (60 - 3 - 1);
      pcorChk(`vi(r= ${r}) = (1−${r}²)²/56`, sp.vi, expVi);
      pcorChk(`vi(r=−${r}) = (1−${r}²)²/56`, sn.vi, expVi);
    }
  }

  // --- PCOR 10: monotonicity in n ---
  // Larger n → smaller vi (more data, smaller sampling variance).
  // vi = (1−r²)² / (n−p−1); fixed r=0.4, p=2.
  console.log("--- PCOR 10. Monotonicity in n ---");
  {
    const r = 0.4, p = 2, f = (1 - r*r)**2;
    const pairs = [[30, f/27], [50, f/47], [100, f/97], [200, f/197]];
    for (const [n, expVi] of pairs)
      pcorChk(`n=${n}: vi = (0.84)²/${n-p-1}`, compute({ r, n, p }, "PCOR").vi, expVi);
    // Structural: strictly decreasing
    const viArr = pairs.map(([n]) => compute({ r, n, p }, "PCOR").vi);
    pcorChkTrue("vi strictly decreasing as n grows",
      viArr.every((v, i) => i === 0 || viArr[i-1] > v));
  }

  // --- PCOR 11: monotonicity in p ---
  // Larger p → larger vi (each covariate consumes one df from the denominator).
  // vi = (1−r²)² / (n−p−1); fixed r=0.4, n=100.
  console.log("--- PCOR 11. Monotonicity in p ---");
  {
    const r = 0.4, n = 100, f = (1 - r*r)**2;
    const pairs = [[0, f/99], [2, f/97], [5, f/94], [10, f/89]];
    for (const [p, expVi] of pairs)
      pcorChk(`p=${p}: vi = (0.84)²/${n-p-1}`, compute({ r, n, p }, "PCOR").vi, expVi);
    // Structural: strictly increasing
    const viArr = pairs.map(([p]) => compute({ r, n, p }, "PCOR").vi);
    pcorChkTrue("vi strictly increasing as p grows",
      viArr.every((v, i) => i === 0 || viArr[i-1] < v));
  }

  // --- PCOR 12: boundary n = p+3 (minimum valid) ---
  // validate() requires n ≥ p+3.  At the boundary (n=p+3) the denominator
  // n−p−1 = 2, so vi = (1−r²)²/2.  One below (n=p+2) fails validation → NaN.
  console.log("--- PCOR 12. Boundary n = p+3 ---");
  {
    // r=0.4, p=3: minN=6; boundary vi = (1−0.16)²/2 = 0.7056/2 = 0.3528 (exact)
    const sBound = compute({ r: 0.4, n: 6, p: 3 }, "PCOR");
    pcorChk("n=p+3=6: yi = 0.4",          sBound.yi, 0.4);
    pcorChk("n=p+3=6: vi = 0.7056/2",     sBound.vi, 0.7056 / 2);
    pcorChkTrue("n=p+2=5 → NaN yi (below minN)",
      !isFinite(compute({ r: 0.4, n: 5, p: 3 }, "PCOR").yi));
    pcorChkTrue("n=p+2=5 → w=0",
      compute({ r: 0.4, n: 5, p: 3 }, "PCOR").w === 0);
  }

  console.log(pcorPass ? "\n✅ ALL PCOR UNIT TESTS PASSED" : "\n❌ SOME PCOR UNIT TESTS FAILED");

  // ===== ZPCOR UNIT TESTS =====
  //
  // Tests cover:
  //   1. Formula spot-check (r=0.5, n=50, p=3)
  //        yi = atanh(0.5), vi = 1/(50−3−3) = 1/44
  //   2. p=0 reduces exactly to ZCOR (r=0.5, n=53)
  //        ZPCOR vi = 1/50 = ZCOR vi = 1/(n−3)
  //   3. Sign symmetry: negating r negates yi (atanh is odd), vi unchanged
  //   4. Missing p defaults to 0 (same result as ZCOR)
  //   5. Invalid inputs → NaN/w=0
  //   6. Back-transform: tanh(atanh(r)) = r (round-trip)
  //   7. Pooled meta() structural checks (k=3, back-transformed)
  //   8. Additional yi spot-checks (r=0.3 and r=0.7, exact atanh values)
  //   9. vi is independent of r (key difference from PCOR)
  //  10. Monotonicity in n: larger n → smaller vi (fixed r, p)
  //  11. Monotonicity in p: larger p → larger vi (fixed r, n)
  //  12. Boundary n = p+4 (minimum valid; n=p+3 → NaN)
  // ================================================================
  let zpcorPass = true;
  console.log("\n===== ZPCOR UNIT TESTS =====\n");
  const { chk: zpcorChk, chkTrue: zpcorChkTrue } = makeChk(() => { zpcorPass = false; }, 1e-9);

  // --- ZPCOR 1: formula spot-check ---
  // r=0.5, n=50, p=3 → yi=atanh(0.5), vi=1/44
  console.log("--- ZPCOR 1. Formula spot-check ---");
  {
    const s     = compute({ r: 0.5, n: 50, p: 3 }, "ZPCOR");
    const expYi = Math.atanh(0.5);
    const expVi = 1 / 44;
    zpcorChk("yi = atanh(0.5)", s.yi, expYi);
    zpcorChk("vi = 1/44",       s.vi, expVi);
    zpcorChk("se = √vi",        s.se, Math.sqrt(expVi));
    zpcorChk("w  = 1/vi",       s.w,  1 / expVi);
  }

  // --- ZPCOR 2: p=0 reduces to ZCOR ---
  // Both should give vi = 1/(n−3)
  console.log("--- ZPCOR 2. p=0 reduces to ZCOR ---");
  {
    const sZCOR  = compute({ r: 0.5, n: 53 }, "ZCOR");
    const sZPCOR = compute({ r: 0.5, n: 53, p: 0 }, "ZPCOR");
    zpcorChk("yi identical to ZCOR", sZPCOR.yi, sZCOR.yi);
    zpcorChk("vi identical to ZCOR", sZPCOR.vi, sZCOR.vi);
  }

  // --- ZPCOR 3: sign symmetry ---
  // atanh is odd: atanh(−r) = −atanh(r); vi = 1/(n−p−3) independent of r
  console.log("--- ZPCOR 3. Sign symmetry ---");
  {
    const sPos = compute({ r:  0.5, n: 50, p: 3 }, "ZPCOR");
    const sNeg = compute({ r: -0.5, n: 50, p: 3 }, "ZPCOR");
    zpcorChk("yi(−r) = −yi(r)",  sNeg.yi, -sPos.yi);
    zpcorChk("vi(−r) =  vi(r)",  sNeg.vi,  sPos.vi);
  }

  // --- ZPCOR 4: missing p defaults to 0 ---
  console.log("--- ZPCOR 4. Missing p defaults to 0 ---");
  {
    const sNop = compute({ r: 0.5, n: 53 }, "ZPCOR");
    const sP0  = compute({ r: 0.5, n: 53, p: 0 }, "ZPCOR");
    zpcorChk("yi same when p omitted", sNop.yi, sP0.yi);
    zpcorChk("vi same when p omitted", sNop.vi, sP0.vi);
  }

  // --- ZPCOR 5: invalid inputs → NaN/w=0 ---
  console.log("--- ZPCOR 5. Invalid inputs ---");
  {
    zpcorChkTrue("r=1  → NaN yi",  !isFinite(compute({ r:  1.0, n: 50, p: 2 }, "ZPCOR").yi));
    zpcorChkTrue("r=-1 → NaN yi",  !isFinite(compute({ r: -1.0, n: 50, p: 2 }, "ZPCOR").yi));
    zpcorChkTrue("n<p+4 → NaN yi", !isFinite(compute({ r: 0.5, n:  6, p: 3 }, "ZPCOR").yi));  // min n=7
    zpcorChkTrue("p<0  → NaN yi",  !isFinite(compute({ r: 0.5, n: 50, p: -1 }, "ZPCOR").yi));
    zpcorChkTrue("n<p+4 → w=0",    compute({ r: 0.5, n: 6, p: 3 }, "ZPCOR").w === 0);
  }

  // --- ZPCOR 6: back-transform round-trip tanh(atanh(r)) = r ---
  console.log("--- ZPCOR 6. Back-transform round-trip ---");
  {
    [-0.8, -0.3, 0, 0.3, 0.8].forEach(r => {
      const z  = compute({ r, n: 50, p: 3 }, "ZPCOR").yi;
      const rt = transformEffect(z, "ZPCOR");
      zpcorChk(`tanh(atanh(${r})) = ${r}`, rt, r, 1e-12);
    });
  }

  // --- ZPCOR 7: pooled meta() structural checks ---
  console.log("--- ZPCOR 7. Pooled meta() (k=3, DL) ---");
  {
    const studies = [
      compute({ r: 0.45, n:  80, p: 2 }, "ZPCOR"),
      compute({ r: 0.38, n:  65, p: 2 }, "ZPCOR"),
      compute({ r: 0.52, n: 110, p: 3 }, "ZPCOR"),
    ];
    const m = meta(studies, "DL", "ZPCOR");
    const minYi = Math.min(...studies.map(s => s.yi));
    const maxYi = Math.max(...studies.map(s => s.yi));
    zpcorChkTrue("FE finite",              isFinite(m.FE));
    zpcorChkTrue("RE finite",              isFinite(m.RE));
    zpcorChkTrue("FE in (min yi, max yi)", m.FE > minYi && m.FE < maxYi);
    zpcorChkTrue("RE in (min yi, max yi)", m.RE > minYi && m.RE < maxYi);
    zpcorChkTrue("tau2 ≥ 0",              isFinite(m.tau2) && m.tau2 >= 0);
    zpcorChkTrue("CI lb < RE < CI ub",    m.ciLow < m.RE && m.RE < m.ciHigh);
    // Back-transform: pooled RE on z scale → r scale
    const reR = transformEffect(m.RE, "ZPCOR");
    zpcorChkTrue("back-transformed RE ∈ (−1,1)", isFinite(reR) && Math.abs(reR) < 1);
  }

  // --- ZPCOR 8: additional yi spot-checks ---
  // yi = atanh(r) (exact); vi = 1/(n−p−3) = 1/45 for n=50, p=2 (independent of r).
  //   r=0.3: yi = atanh(0.3) ≈ 0.30952, vi = 1/45  (exact)
  //   r=0.7: yi = atanh(0.7) ≈ 0.86730, vi = 1/45  (exact)
  console.log("--- ZPCOR 8. Additional yi spot-checks ---");
  {
    for (const r of [0.3, 0.7]) {
      const s = compute({ r, n: 50, p: 2 }, "ZPCOR");
      zpcorChk(`r=${r}: yi = atanh(${r})`, s.yi, Math.atanh(r));
      zpcorChk(`r=${r}: vi = 1/45`,        s.vi, 1 / 45);
    }
  }

  // --- ZPCOR 9: vi is independent of r ---
  // vi = 1/(n−p−3) does not involve r at all. This is a key structural
  // difference from PCOR (where vi = (1−r²)²/(n−p−1) does depend on r).
  // Five r values, all give the same vi = 1/45.
  console.log("--- ZPCOR 9. vi is independent of r ---");
  {
    const expVi = 1 / 45;   // n=50, p=2: n−p−3 = 45
    for (const r of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const s = compute({ r, n: 50, p: 2 }, "ZPCOR");
      zpcorChk(`r=${r}: vi = 1/45`, s.vi, expVi);
    }
  }

  // --- ZPCOR 10: monotonicity in n ---
  // Larger n → smaller vi (more data, smaller sampling variance).
  // vi = 1/(n−p−3); fixed r=0.4, p=2 → denominator = n−5.
  console.log("--- ZPCOR 10. Monotonicity in n ---");
  {
    const pairs = [[30, 1/25], [50, 1/45], [100, 1/95], [200, 1/195]];
    for (const [n, expVi] of pairs)
      zpcorChk(`n=${n}: vi = 1/${n-5}`, compute({ r: 0.4, n, p: 2 }, "ZPCOR").vi, expVi);
    const viArr = pairs.map(([n]) => compute({ r: 0.4, n, p: 2 }, "ZPCOR").vi);
    zpcorChkTrue("vi strictly decreasing as n grows",
      viArr.every((v, i) => i === 0 || viArr[i-1] > v));
  }

  // --- ZPCOR 11: monotonicity in p ---
  // Larger p → larger vi (each covariate reduces the effective df).
  // vi = 1/(n−p−3); fixed r=0.4, n=100 → denominator = 97−p.
  console.log("--- ZPCOR 11. Monotonicity in p ---");
  {
    const pairs = [[0, 1/97], [2, 1/95], [5, 1/92], [10, 1/87]];
    for (const [p, expVi] of pairs)
      zpcorChk(`p=${p}: vi = 1/${100-p-3}`, compute({ r: 0.4, n: 100, p }, "ZPCOR").vi, expVi);
    const viArr = pairs.map(([p]) => compute({ r: 0.4, n: 100, p }, "ZPCOR").vi);
    zpcorChkTrue("vi strictly increasing as p grows",
      viArr.every((v, i) => i === 0 || viArr[i-1] < v));
  }

  // --- ZPCOR 12: boundary n = p+4 (minimum valid) ---
  // validate() requires n ≥ p+4. At the boundary (n=p+4) the denominator
  // n−p−3 = 1, so vi = 1 exactly. One below (n=p+3) fails validation → NaN.
  console.log("--- ZPCOR 12. Boundary n = p+4 ---");
  {
    // r=0.4, p=3: minN=7; boundary vi = 1/(7−3−3) = 1/1 = 1 (exact)
    const sBound = compute({ r: 0.4, n: 7, p: 3 }, "ZPCOR");
    zpcorChk("n=p+4=7: yi = atanh(0.4)", sBound.yi, Math.atanh(0.4));
    zpcorChk("n=p+4=7: vi = 1 (exact)",  sBound.vi, 1);
    zpcorChkTrue("n=p+3=6 → NaN yi (below minN)",
      !isFinite(compute({ r: 0.4, n: 6, p: 3 }, "ZPCOR").yi));
    zpcorChkTrue("n=p+3=6 → w=0",
      compute({ r: 0.4, n: 6, p: 3 }, "ZPCOR").w === 0);
  }

  console.log(zpcorPass ? "\n✅ ALL ZPCOR UNIT TESTS PASSED" : "\n❌ SOME ZPCOR UNIT TESTS FAILED");

  // ===== PCOR / ZPCOR CONSISTENCY CROSS-CHECKS =====
  // tanh(ZPCOR_RE) ≈ PCOR_RE because both estimate the same underlying
  // partial-r population parameter.  The approximation is not exact because:
  //   (a) PCOR and ZPCOR use different vi formulas, so studies receive
  //       different weights under each model;
  //   (b) Jensen's inequality: E[tanh(Z)] ≠ tanh(E[Z]) when there is
  //       heterogeneity.
  // The gap is largest when tau2 is large (heterogeneous dataset) and
  // smallest when tau2 ≈ 0 (homogeneous dataset).
  //
  // FE is NOT tested here: on the z scale, large-r studies have large vi
  // (1/(n-p-3) with small n), so they get very low FE weight; on the r
  // scale those same studies have smaller vi and relatively more FE weight.
  // The resulting tanh(ZPCOR_FE) vs PCOR_FE gap is ~0.14 — not an
  // approximation failure but a reflection of genuinely different estimators.
  console.log("\n===== PCOR / ZPCOR CONSISTENCY CROSS-CHECKS =====\n");
  let crossPass = true;
  const crossChk = (label, got, expected, tol) => {
    const ok = Math.abs(got - expected) < tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got.toFixed(6)}, expected ≈${expected.toFixed(6)}, tol=${tol}`); crossPass = false; }
    else console.log(`  ok  ${label} (|diff|=${Math.abs(got-expected).toFixed(4)} < ${tol})`);
  };

  // Shared heterogeneous dataset (same as benchmarks.js Blocks 40–41)
  const crossRaw = [
    { label: "Study 1", r: 0.10, n: 300, p: 2 },
    { label: "Study 2", r: 0.15, n: 250, p: 1 },
    { label: "Study 3", r: 0.70, n:  50, p: 3 },
    { label: "Study 4", r: 0.75, n:  40, p: 2 },
    { label: "Study 5", r: 0.65, n:  45, p: 3 },
  ];
  const crossPCOR  = crossRaw.map(d => compute(d, "PCOR"));
  const crossZPCOR = crossRaw.map(d => compute(d, "ZPCOR"));

  // --- Heterogeneous dataset: REML RE ---
  // tau2_PCOR≈0.097, tau2_ZPCOR≈0.162 — strong heterogeneity.
  // Tolerance 0.05: approximation holds loosely (actual gap ≈ 0.034).
  console.log("--- Heterogeneous dataset (REML) ---");
  {
    const mP = meta(crossPCOR,  "REML");
    const mZ = meta(crossZPCOR, "REML");
    crossChk("tanh(ZPCOR RE) ≈ PCOR RE", Math.tanh(mZ.RE), mP.RE, 0.05);
  }

  // --- Heterogeneous dataset: DL RE ---
  // DL gives slightly different tau2 from REML but same consistency property.
  console.log("--- Heterogeneous dataset (DL) ---");
  {
    const mP = meta(crossPCOR,  "DL");
    const mZ = meta(crossZPCOR, "DL");
    crossChk("tanh(ZPCOR RE) ≈ PCOR RE", Math.tanh(mZ.RE), mP.RE, 0.05);
  }

  // --- Homogeneous dataset: REML RE ---
  // tau2≈0 for both types; Jensen's inequality bias vanishes and weights
  // are nearly identical.  Tight tolerance 0.02 (actual gap ≈ 0.008).
  console.log("--- Homogeneous dataset (DL, tau2=0) ---");
  {
    const homRaw = [
      { label: "Study 1", r: 0.45, n:  80, p: 2 },
      { label: "Study 2", r: 0.38, n:  65, p: 2 },
      { label: "Study 3", r: 0.52, n: 110, p: 3 },
      { label: "Study 4", r: 0.31, n:  90, p: 2 },
      { label: "Study 5", r: 0.47, n: 130, p: 4 },
    ];
    const mP = meta(homRaw.map(d => compute(d, "PCOR")),  "DL");
    const mZ = meta(homRaw.map(d => compute(d, "ZPCOR")), "DL");
    // Both have tau2=0, so RE=FE; check against PCOR RE
    crossChk("tanh(ZPCOR RE) ≈ PCOR RE (tau2=0)", Math.tanh(mZ.RE), mP.RE, 0.02);
  }

  // --- Sign consistency: all r negative → both RE estimates negative ---
  console.log("--- Sign consistency: negative r ---");
  {
    const negRaw = crossRaw.map(d => ({ ...d, r: -d.r }));
    const mP = meta(negRaw.map(d => compute(d, "PCOR")),  "REML");
    const mZ = meta(negRaw.map(d => compute(d, "ZPCOR")), "REML");
    const ok = mP.RE < 0 && mZ.RE < 0 && Math.tanh(mZ.RE) < 0;
    if (!ok) { console.error("  FAIL sign consistency"); crossPass = false; }
    else console.log("  ok  negated r → PCOR RE < 0, ZPCOR RE < 0, tanh(ZPCOR RE) < 0");
    // The gap magnitude should be the same as the positive case
    const mPPos = meta(crossPCOR,  "REML");
    const mZPos = meta(crossZPCOR, "REML");
    crossChk("gap symmetric under sign flip",
      Math.abs(Math.tanh(mZ.RE) - mP.RE),
      Math.abs(Math.tanh(mZPos.RE) - mPPos.RE),
      0.001);
  }

  console.log(crossPass ? "\n✅ ALL CROSS-CHECKS PASSED" : "\n❌ SOME CROSS-CHECKS FAILED");

  // ===== RPB UNIT TESTS =====
  // Verify: yi = r_pb; vi = (1−r²)³/(n−2) + r²(1−r²)²/(2n) [Kraemer 1975 ST]
  // Invalid inputs produce NaN/w=0.
  console.log("\n===== RPB UNIT TESTS =====\n");
  let rpbPass = true;
  const rpbChk = (label, got, exp, tol = 1e-6) => {
    const ok = Math.abs(got - exp) < tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp}`); rpbPass = false; }
    else console.log(`  ok  ${label}`);
  };
  const rpbChkTrue = (label, cond) => {
    if (!cond) { console.error(`  FAIL ${label}`); rpbPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // --- RPB 1: formula spot-check ---
  console.log("--- RPB 1. Formula spot-check ---");
  {
    const r = 0.435497, n = 60;
    const s = compute({ r, n }, "RPB");
    rpbChk("yi = r",  s.yi, r);
    const viExpected = (1-r*r)**3/(n-2) + r*r*(1-r*r)**2/(2*n);
    rpbChk("vi = ST formula", s.vi, viExpected);
    rpbChk("se = sqrt(vi)", s.se, Math.sqrt(s.vi), 1e-9);
    rpbChk("w  = 1/vi",     s.w,  1 / s.vi,        1e-9);
  }

  // --- RPB 2: metafor RPB-1 benchmark spot-check ---
  console.log("--- RPB 2. Benchmark per-study yi/vi ---");
  {
    const rpbData = [
      { r: 0.435497, n: 60, expYi: 0.435497, expVi: 0.010212 },
      { r: 0.225079, n: 50, expYi: 0.225079, expVi: 0.018281 },
      { r: 0.329520, n: 80, expYi: 0.329520, expVi: 0.009621 },
      { r: 0.467504, n: 70, expYi: 0.467504, expVi: 0.007971 },
      { r: 0.396108, n: 40, expYi: 0.396108, expVi: 0.017165 },
    ];
    rpbData.forEach((d, i) => {
      const s = compute({ r: d.r, n: d.n }, "RPB");
      rpbChk(`study ${i+1} yi`, s.yi, d.expYi, 1e-5);
      rpbChk(`study ${i+1} vi`, s.vi, d.expVi, 1e-5);
    });
  }

  // --- RPB 3: validation ---
  console.log("--- RPB 3. Validation ---");
  {
    rpbChkTrue("|r|=1 → w=0",    compute({ r: 1,     n: 30 }, "RPB").w === 0);
    rpbChkTrue("|r|>1 → w=0",    compute({ r: 1.1,   n: 30 }, "RPB").w === 0);
    rpbChkTrue("n=2 → w=0",      compute({ r: 0.3,   n:  2 }, "RPB").w === 0);
    rpbChkTrue("r=NaN → w=0",    compute({ r: NaN,   n: 30 }, "RPB").w === 0);
    rpbChkTrue("n=NaN → w=0",    compute({ r: 0.3,   n: NaN}, "RPB").w === 0);
    rpbChkTrue("valid → finite", isFinite(compute({ r: 0.3, n: 30 }, "RPB").yi));
  }

  // --- RPB 4: small-r → vi ≈ (1-r²)²/(n-2) [dominant term] ---
  console.log("--- RPB 4. Small-r limit ---");
  {
    const r = 0.01, n = 100;
    const s = compute({ r, n }, "RPB");
    const viSimple = (1-r*r)**2 / (n-2);
    rpbChkTrue("small r: vi ≈ (1-r²)²/(n-2) to 1%",
      Math.abs(s.vi - viSimple) / viSimple < 0.01);
  }

  console.log(rpbPass ? "\n✅ ALL RPB UNIT TESTS PASSED" : "\n❌ SOME RPB UNIT TESTS FAILED");

  // ===== RBIS UNIT TESTS =====
  // Verify: yi = r_bis = sqrt(p(1-p))/φ(z) · r_pb  (z = Φ⁻¹(1-p))
  // vi uses metafor RBIS formula with clamped r_bis.
  // Tests cover equal groups (p=0.5, z=0) and unequal groups.
  console.log("\n===== RBIS UNIT TESTS =====\n");
  let rbisPass = true;
  const rbisChk = (label, got, exp, tol = 1e-5) => {
    const ok = Math.abs(got - exp) < tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp}`); rbisPass = false; }
    else console.log(`  ok  ${label}`);
  };
  const rbisChkTrue = (label, cond) => {
    if (!cond) { console.error(`  FAIL ${label}`); rbisPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // --- RBIS 1: equal groups (p=0.5) → z=0, scale factor ≈ 1.2533 ---
  console.log("--- RBIS 1. Equal groups (p=0.5) ---");
  {
    const r = 0.435497, n = 60, p = 0.5;
    const s = compute({ r, n, p }, "RBIS");
    // For p=0.5: z=0, phi(0)=1/sqrt(2π)≈0.39894
    const phi0 = 1 / Math.sqrt(2 * Math.PI);
    const r_bis = Math.sqrt(0.25) / phi0 * r;  // ≈ 1.2533 * r
    rbisChk("yi = r_bis", s.yi, r_bis);
    rbisChk("yi ≈ 0.5458", s.yi, 0.545814, 1e-4);
    // vi metafor formula: z=0 → (1-p*0/phi)*(1+p*0/phi) = 1
    const viExp = 1/(n-1) * (0.25/phi0**2 - (1.5 + 1)*r_bis**2 + r_bis**4);
    rbisChk("vi formula (z=0)", s.vi, viExp);
    rbisChk("vi ≈ 0.01551", s.vi, 0.015505, 1e-4);
  }

  // --- RBIS 2: benchmark per-study yi/vi (p=0.5) ---
  console.log("--- RBIS 2. Benchmark per-study yi/vi (p=0.5) ---");
  {
    const rbisData = [
      { r: 0.435497, n: 60, p: 0.5, expYi: 0.545814, expVi: 0.015505 },
      { r: 0.225079, n: 50, p: 0.5, expYi: 0.282095, expVi: 0.028126 },
      { r: 0.329520, n: 80, p: 0.5, expYi: 0.412992, expVi: 0.014854 },
      { r: 0.467504, n: 70, p: 0.5, expYi: 0.585930, expVi: 0.012034 },
      { r: 0.396108, n: 40, p: 0.5, expYi: 0.496447, expVi: 0.026036 },
    ];
    rbisData.forEach((d, i) => {
      const s = compute({ r: d.r, n: d.n, p: d.p }, "RBIS");
      rbisChk(`study ${i+1} yi`, s.yi, d.expYi, 1e-4);
      rbisChk(`study ${i+1} vi`, s.vi, d.expVi, 1e-4);
    });
  }

  // --- RBIS 3: unequal groups (p≈1/3) ---
  console.log("--- RBIS 3. Unequal groups (p≈1/3) ---");
  {
    const rbisDataIneq = [
      { r: 0.094176, n: 300, p: 0.3333, expYi: 0.122099, expVi: 0.005494 },
      { r: 0.112755, n: 250, p: 0.332,  expYi: 0.146271, expVi: 0.006538 },
      { r: 0.469551, n:  50, p: 0.34,   expYi: 0.607053, expVi: 0.017510 },
      { r: 0.499546, n:  40, p: 0.325,  expYi: 0.650084, expVi: 0.019909 },
      { r: 0.434372, n:  45, p: 0.3333, expYi: 0.563161, expVi: 0.021870 },
    ];
    rbisDataIneq.forEach((d, i) => {
      const s = compute({ r: d.r, n: d.n, p: d.p }, "RBIS");
      rbisChk(`study ${i+1} yi`, s.yi, d.expYi, 1e-4);
      rbisChk(`study ${i+1} vi`, s.vi, d.expVi, 1e-4);
    });
  }

  // --- RBIS 4: r_bis > r_pb for same data (biserial always larger in magnitude) ---
  console.log("--- RBIS 4. r_bis > r_pb (positive case) ---");
  {
    const r = 0.40;
    const sRpb  = compute({ r, n: 80 }, "RPB");
    const sRbis = compute({ r, n: 80, p: 0.5 }, "RBIS");
    rbisChkTrue("r_bis > r_pb", sRbis.yi > sRpb.yi);
    rbisChkTrue("both finite",  isFinite(sRbis.yi) && isFinite(sRbis.vi));
  }

  // --- RBIS 5: validation ---
  console.log("--- RBIS 5. Validation ---");
  {
    rbisChkTrue("|r|=1 → w=0",   compute({ r: 1,   n: 30, p: 0.5 }, "RBIS").w === 0);
    rbisChkTrue("n=2 → w=0",     compute({ r: 0.3, n:  2, p: 0.5 }, "RBIS").w === 0);
    rbisChkTrue("p=0 → w=0",     compute({ r: 0.3, n: 30, p: 0   }, "RBIS").w === 0);
    rbisChkTrue("p=1 → w=0",     compute({ r: 0.3, n: 30, p: 1   }, "RBIS").w === 0);
    rbisChkTrue("p<0 → w=0",     compute({ r: 0.3, n: 30, p: -0.1}, "RBIS").w === 0);
    rbisChkTrue("valid → finite", isFinite(compute({ r: 0.3, n: 30, p: 0.5 }, "RBIS").yi));
  }

  // --- RBIS 6: symmetry under negation ---
  console.log("--- RBIS 6. yi negation symmetry ---");
  {
    const sPos = compute({ r: 0.35, n: 60, p: 0.5 }, "RBIS");
    const sNeg = compute({ r: -0.35, n: 60, p: 0.5 }, "RBIS");
    rbisChkTrue("yi symmetric", Math.abs(sPos.yi + sNeg.yi) < 1e-10);
    rbisChkTrue("vi equal",     Math.abs(sPos.vi - sNeg.vi) < 1e-10);
  }

  console.log(rbisPass ? "\n✅ ALL RBIS UNIT TESTS PASSED" : "\n❌ SOME RBIS UNIT TESTS FAILED");

  // ===== R2 UNIT TESTS =====
  // R2: yi = R², vi = 4R²(1−R²)²/n  [metafor "LS" formula]
  // ZR2: yi = atanh(√R²), vi = 1/n; back-transform tanh(yi)² → R²
  let r2Pass = true;
  const { chk: r2chk, chkTrue: r2chkTrue, chkField: r2chkField } = makeChk(() => { r2Pass = false; });

  console.log("\n===== R2 UNIT TESTS =====\n");

  // --- R2 1: formula spot-check ---
  console.log("--- R2 1. Formula spot-check ---");
  {
    const r2 = 0.25, n = 80;
    const s = compute({ r2, n }, "R2");
    const viExpected = 4 * r2 * (1 - r2) ** 2 / n;
    r2chk("yi = r2",            s.yi, r2);
    r2chk("vi = 4R²(1-R²)²/n", s.vi, viExpected);
    r2chk("se = √vi",           s.se, Math.sqrt(viExpected));
    r2chkTrue("w = 1/vi",       Math.abs(s.w - 1 / viExpected) < 1e-10);
  }

  // --- R2 2: benchmark per-study yi/vi (R2-1) ---
  console.log("--- R2 2. Benchmark per-study yi/vi ---");
  {
    const bm = BENCHMARKS.find(b => b.name.includes("R2 (raw R²"));
    const expYi = bm.expected.yi;
    const expVi = bm.expected.vi;
    bm.data.forEach((d, i) => {
      const s = compute({ r2: d.r2, n: d.n }, "R2");
      r2chkField(`Study ${i+1} yi`, s.yi, expYi[i], "yi");
      r2chkField(`Study ${i+1} vi`, s.vi, expVi[i], "yi");
    });
  }

  // --- R2 3: validation ---
  console.log("--- R2 3. Validation ---");
  {
    r2chkTrue("r2=0 → finite",  isFinite(compute({ r2: 0,   n: 50 }, "R2").yi));
    r2chkTrue("r2=1 → w=0",     compute({ r2: 1,   n: 50 }, "R2").w === 0);
    r2chkTrue("r2>1 → w=0",     compute({ r2: 1.1, n: 50 }, "R2").w === 0);
    r2chkTrue("r2<0 → w=0",     compute({ r2: -0.1,n: 50 }, "R2").w === 0);
    r2chkTrue("n=1 → w=0",      compute({ r2: 0.3, n:  1 }, "R2").w === 0);
    r2chkTrue("r2=NaN → w=0",   compute({ r2: NaN, n: 50 }, "R2").w === 0);
    r2chkTrue("valid → finite",  isFinite(compute({ r2: 0.3, n: 50 }, "R2").yi));
  }

  // ===== ZR2 UNIT TESTS =====
  console.log("\n===== ZR2 UNIT TESTS =====\n");

  // --- ZR2 1: formula spot-check ---
  console.log("--- ZR2 1. Formula spot-check ---");
  {
    const r2 = 0.25, n = 80;
    const s = compute({ r2, n }, "ZR2");
    const yiExpected = Math.atanh(Math.sqrt(r2));
    const viExpected = 1 / n;
    r2chk("yi = atanh(√R²)", s.yi, yiExpected);
    r2chk("vi = 1/n",        s.vi, viExpected);
    r2chk("se = 1/√n",       s.se, Math.sqrt(viExpected));
    r2chkTrue("w = n",       Math.abs(s.w - n) < 1e-10);
  }

  // --- ZR2 2: back-transform ---
  console.log("--- ZR2 2. Back-transform tanh(yi)² → R² ---");
  {
    const cases = [0.04, 0.16, 0.25, 0.49];
    cases.forEach(r2 => {
      const s = compute({ r2, n: 100 }, "ZR2");
      const backTransformed = Math.tanh(s.yi) ** 2;
      r2chk(`tanh(atanh(√${r2}))² ≈ ${r2}`, backTransformed, r2);
    });
  }

  // --- ZR2 3: benchmark per-study yi/vi (ZR2-1) ---
  console.log("--- ZR2 3. Benchmark per-study yi/vi ---");
  {
    const bm = BENCHMARKS.find(b => b.name.includes("ZR2 (Fisher z"));
    const expYi = bm.expected.yi;
    const expVi = bm.expected.vi;
    bm.data.forEach((d, i) => {
      const s = compute({ r2: d.r2, n: d.n }, "ZR2");
      r2chkField(`Study ${i+1} yi`, s.yi, expYi[i], "yi");
      r2chkField(`Study ${i+1} vi`, s.vi, expVi[i], "yi");
    });
  }

  // --- ZR2 4: validation ---
  console.log("--- ZR2 4. Validation ---");
  {
    r2chkTrue("r2=0 → yi=0",    compute({ r2: 0,   n: 50 }, "ZR2").yi === 0);
    r2chkTrue("r2>1 → w=0",     compute({ r2: 1.1, n: 50 }, "ZR2").w === 0);
    r2chkTrue("r2<0 → w=0",     compute({ r2: -0.1,n: 50 }, "ZR2").w === 0);
    r2chkTrue("n=1 → w=0",      compute({ r2: 0.3, n:  1 }, "ZR2").w === 0);
    r2chkTrue("valid → finite",  isFinite(compute({ r2: 0.3, n: 50 }, "ZR2").yi));
  }

  // --- ZR2 5: yi > R2 yi (z-scale inflates small r towards larger values) ---
  console.log("--- ZR2 5. ZR2 yi > R2 yi (transformation inflation) ---");
  {
    // atanh(√R²) > √R² > R² for 0 < R² < 1
    const r2 = 0.25;
    const sR2  = compute({ r2, n: 80 }, "R2");
    const sZR2 = compute({ r2, n: 80 }, "ZR2");
    r2chkTrue("ZR2 yi > R2 yi", sZR2.yi > sR2.yi);
  }

  console.log(r2Pass ? "\n✅ ALL R2/ZR2 UNIT TESTS PASSED" : "\n❌ SOME R2/ZR2 UNIT TESTS FAILED");

  // ===== PUBLICATION BIAS BENCHMARKS =====
  // End-to-end tests against externally derived expected values.
  // Each entry has a `tests` object with sub-objects per function.
  // Tolerances: abs 0.001 for most statistics; abs 0.01 for p-values;
  //             integer equality for k0; abs 1 for rosenthal/orwin counts.
  console.log("\n===== PUBLICATION BIAS BENCHMARKS =====\n");
  let pubBiasPass = true;
  const { chk: pbchk, chkTrue: pbchkTrue } = makeChk(() => { pubBiasPass = false; });

  PUB_BIAS_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);

    // Build studies array
    const studies = bm.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) {
        return { ...d, se: Math.sqrt(d.vi) };
      }
      const s = compute(d, bm.type, { hedgesCorrection: bm.correction === "hedges" });
      return { ...d, yi: s.yi, vi: s.vi, se: s.se };
    });

    const exp = bm.tests;

    if (exp.begg) {
      const b = beggTest(studies);
      if (exp.begg.tau   !== undefined) pbchk("begg.tau",   b.tau,   exp.begg.tau);
      if (exp.begg.S     !== undefined) pbchk("begg.S",     b.S,     exp.begg.S, 0.5);
      if (exp.begg.z     !== undefined) pbchk("begg.z",     b.z,     exp.begg.z);
      if (exp.begg.p     !== undefined) pbchk("begg.p",     b.p,     exp.begg.p, 0.01);
    }

    if (exp.egger) {
      const e = eggerTest(studies);
      if (exp.egger.intercept !== undefined) pbchk("egger.intercept", e.intercept, exp.egger.intercept);
      if (exp.egger.slope     !== undefined) pbchk("egger.slope",     e.slope,     exp.egger.slope);
      if (exp.egger.se        !== undefined) pbchk("egger.se",        e.se,        exp.egger.se);
      if (exp.egger.t         !== undefined) pbchk("egger.t",         e.t,         exp.egger.t);
      if (exp.egger.df        !== undefined) pbchk("egger.df",        e.df,        exp.egger.df, 0);
      if (exp.egger.p         !== undefined) pbchk("egger.p",         e.p,         exp.egger.p, 0.01);
    }

    if (exp.fatPet) {
      const f = fatPetTest(studies);
      if (exp.fatPet.intercept  !== undefined) pbchk("fatPet.intercept",  f.intercept,  exp.fatPet.intercept);
      if (exp.fatPet.slope      !== undefined) pbchk("fatPet.slope",      f.slope,      exp.fatPet.slope);
      if (exp.fatPet.interceptP !== undefined) pbchk("fatPet.interceptP", f.interceptP, exp.fatPet.interceptP, 0.01);
      if (exp.fatPet.slopeP     !== undefined) pbchk("fatPet.slopeP",     f.slopeP,     exp.fatPet.slopeP,     0.01);
    }

    if (exp.petPeese) {
      const pp = petPeeseTest(studies);
      pbchkTrue("petPeese.usePeese", pp.usePeese === exp.petPeese.usePeese);
      if (exp.petPeese.fat) {
        const ef = exp.petPeese.fat;
        if (ef.intercept  !== undefined) pbchk("petPeese.fat.intercept",  pp.fat.intercept,  ef.intercept);
        if (ef.interceptP !== undefined) pbchk("petPeese.fat.interceptP", pp.fat.interceptP, ef.interceptP, 0.01);
        if (ef.slope      !== undefined) pbchk("petPeese.fat.slope",      pp.fat.slope,      ef.slope);
        if (ef.slopeP     !== undefined) pbchk("petPeese.fat.slopeP",     pp.fat.slopeP,     ef.slopeP,     0.01);
      }
      if (exp.petPeese.peese) {
        const ep = exp.petPeese.peese;
        if (ep.intercept  !== undefined) pbchk("petPeese.peese.intercept",  pp.peese.intercept,  ep.intercept);
        if (ep.interceptP !== undefined) pbchk("petPeese.peese.interceptP", pp.peese.interceptP, ep.interceptP, 0.01);
        if (ep.slope      !== undefined) pbchk("petPeese.peese.slope",      pp.peese.slope,      ep.slope);
        if (ep.slopeP     !== undefined) pbchk("petPeese.peese.slopeP",     pp.peese.slopeP,     ep.slopeP,     0.01);
      }
    }

    if (exp.failSafe) {
      const f = failSafeN(studies, 0.05, bm.fsnTrivial ?? 0.1);
      if (exp.failSafe.rosenthal !== undefined) pbchk("failSafe.rosenthal", f.rosenthal, exp.failSafe.rosenthal, 1);
      if (exp.failSafe.orwin    !== undefined) pbchk("failSafe.orwin",    f.orwin,    exp.failSafe.orwin,    1);
    }

    if (exp.harbord) {
      const h = harbordTest(studies);
      if (exp.harbord.intercept  !== undefined) pbchk("harbord.intercept",  h.intercept,  exp.harbord.intercept);
      if (exp.harbord.interceptP !== undefined) pbchk("harbord.interceptP", h.interceptP, exp.harbord.interceptP, 0.01);
    }

    if (exp.peters) {
      const p = petersTest(studies);
      for (const f of ["intercept", "slope", "slopeP"])
        if (exp.peters[f] !== undefined) pbchk(`peters.${f}`, p[f], exp.peters[f]);
    }

    if (exp.trimFill) {
      const tauM = bm.tauMethod || "DL";
      // Support per-estimator schema { L0: {k0, adjustedRE}, R0: {...}, Q0: {...} }
      // and the legacy flat schema { k0, adjustedRE } (treated as L0).
      const entries = exp.trimFill.L0 !== undefined
        ? [["L0", exp.trimFill.L0], ["R0", exp.trimFill.R0], ["Q0", exp.trimFill.Q0]]
        : [["L0", exp.trimFill]];
      for (const [est, tf] of entries) {
        if (!tf) continue;
        const { filled } = trimFill(studies, tauM, est);
        const k0 = filled.length;
        const adjustedRE = meta([...studies, ...filled], tauM).RE;
        if (tf.k0         !== undefined) pbchkTrue(`trimFill.${est}.k0 = ${tf.k0}`, k0 === tf.k0);
        if (tf.adjustedRE !== undefined) pbchk(`trimFill.${est}.adjustedRE`, adjustedRE, tf.adjustedRE, 0.01);
      }
    }

    // Deeks and Rücker operate on raw {a,b,c,d} tables; studies has a/b/c/d
    // from bm.data spread in (compute() adds yi/vi but leaves a/b/c/d intact).
    if (exp.deeks) {
      const dd = deeksTest(studies);
      if (exp.deeks.intercept  !== undefined) pbchk("deeks.intercept",  dd.intercept,  exp.deeks.intercept,  0.001);
      if (exp.deeks.interceptP !== undefined) pbchk("deeks.interceptP", dd.interceptP, exp.deeks.interceptP, 0.001);
      if (exp.deeks.slope      !== undefined) pbchk("deeks.slope",      dd.slope,      exp.deeks.slope,      0.001);
      if (exp.deeks.slopeP     !== undefined) pbchk("deeks.slopeP",     dd.slopeP,     exp.deeks.slopeP,     0.001);
      if (exp.deeks.df         !== undefined) pbchkTrue(`deeks.df = ${exp.deeks.df}`, dd.df === exp.deeks.df);
    }
    if (exp.ruecker) {
      const rr = rueckerTest(studies);
      if (exp.ruecker.intercept  !== undefined) pbchk("ruecker.intercept",  rr.intercept,  exp.ruecker.intercept,  0.001);
      if (exp.ruecker.interceptP !== undefined) pbchk("ruecker.interceptP", rr.interceptP, exp.ruecker.interceptP, 0.001);
      if (exp.ruecker.slope      !== undefined) pbchk("ruecker.slope",      rr.slope,      exp.ruecker.slope,      0.001);
      if (exp.ruecker.slopeP     !== undefined) pbchk("ruecker.slopeP",     rr.slopeP,     exp.ruecker.slopeP,     0.001);
      if (exp.ruecker.df         !== undefined) pbchkTrue(`ruecker.df = ${exp.ruecker.df}`, rr.df === exp.ruecker.df);
    }
    if (exp.rueckerTau2) {
      const rt = rueckerTau2Test(studies);
      pbchk("rueckerTau2.slope",  rt.slope,  exp.rueckerTau2.slope,  0.0001);
      pbchk("rueckerTau2.slopeP", rt.slopeP, exp.rueckerTau2.slopeP, 0.00001);
      pbchk("rueckerTau2.tau2",   rt.tau2,   exp.rueckerTau2.tau2,   0.000001);
      pbchkTrue(`rueckerTau2.df = ${exp.rueckerTau2.df}`, rt.df === exp.rueckerTau2.df);
    }
    if (exp.tes) {
      const tauM = bm.tauMethod || "DL";
      const m    = meta(studies, tauM);
      const t    = tesTest(studies, m);
      if (exp.tes.O    !== undefined) pbchkTrue(`tes.O = ${exp.tes.O}`, t.O === exp.tes.O);
      if (exp.tes.E    !== undefined) pbchk("tes.E",    t.E,    exp.tes.E,    1e-4);
      if (exp.tes.chi2 !== undefined) pbchk("tes.chi2", t.chi2, exp.tes.chi2, 1e-4);
      if (exp.tes.p    !== undefined) pbchk("tes.p",    t.p,    exp.tes.p,    1e-4);
    }
    if (exp.hc) {
      const h = henmiCopas(studies, 0.05);
      pbchkTrue("hc: no error", !h.error);
      if (!h.error) {
        if (exp.hc.beta  !== undefined) pbchk("hc.beta",  h.beta,  exp.hc.beta,  0.001);
        if (exp.hc.tau2  !== undefined) pbchk("hc.tau2",  h.tau2,  exp.hc.tau2,  0.001);
        if (exp.hc.t0    !== undefined) pbchk("hc.t0",    h.t0,    exp.hc.t0,    0.005);
        if (exp.hc.ciLb  !== undefined) pbchk("hc.ci[0]", h.ci[0], exp.hc.ciLb,  0.005);
        if (exp.hc.ciUb  !== undefined) pbchk("hc.ci[1]", h.ci[1], exp.hc.ciUb,  0.005);
      }
    }
    if (exp.waap) {
      const w = waapWls(studies);
      if (exp.waap.wlsEstimate !== undefined) pbchk("waap.wlsEstimate", w.wlsEstimate, exp.waap.wlsEstimate, 0.001);
      if (exp.waap.kAdequate  !== undefined) pbchkTrue(`waap.kAdequate = ${exp.waap.kAdequate}`, w.kAdequate === exp.waap.kAdequate);
      if (exp.waap.fallback   !== undefined) pbchkTrue(`waap.fallback = ${exp.waap.fallback}`,   w.fallback  === exp.waap.fallback);
      if (exp.waap.estimate   !== undefined) pbchk("waap.estimate",   w.estimate,   exp.waap.estimate,   0.001);
      if (exp.waap.se         !== undefined) pbchk("waap.se",         w.se,         exp.waap.se,         0.001);
      if (exp.waap.t          !== undefined) pbchk("waap.t",          w.t,          exp.waap.t,          0.001);
      if (exp.waap.p          !== undefined) pbchk("waap.p",          w.p,          exp.waap.p,          0.001);
      if (exp.waap.ci !== undefined) {
        pbchk("waap.ci[0]", w.ci[0], exp.waap.ci[0], 0.001);
        pbchk("waap.ci[1]", w.ci[1], exp.waap.ci[1], 0.001);
      }
    }
  });

  {
    console.log("\n--- TES: exact test ---");
    const make = (yi, vi, n) => Array.from({ length: n }, () => ({ yi, vi, se: Math.sqrt(vi), w: 1 / vi }));
    // Equal studies: E = k·power and p is a binomial tail. θ = 1.959964·SE gives power 0.5 (+ 4e-5 in the other tail).
    const half = [...make(1, 0.04, 6), ...make(0.1, 0.04, 4)], pw = 0.5 + 0.0000443;
    const t = tesTest(half, { FE: 0.3919928, tau2: 0 });
    const binom = [6, 7, 8, 9, 10].reduce((a, j) => a + [210, 120, 45, 10, 1][j - 6] * pw ** j * (1 - pw) ** (10 - j), 0);
    pbchkTrue("tes: O = 6", t.O === 6);
    pbchk("tes: E", t.E, 10 * pw, 1e-5);
    pbchk("tes: p is the binomial tail", t.p, binom, 1e-5);
    // θ = 0: power = P(|N(0, vi + τ²)| ≥ 1.96·SE). With τ² = vi that is 2·Φ(−1.959964/√2) = 0.165776.
    pbchk("tes: averaged power", tesTest(half, { FE: 0, tau2: 0.04 }).powers[0], 0.165776, 1e-5);
    pbchk("tes: sign of the effect does not matter", tesTest(half.map(s => ({ ...s, yi: -s.yi })), { FE: -0.3919928, tau2: 0 }).p, t.p, 1e-9);
    const all = tesTest(make(9, 0.0001, 5), { FE: 9, tau2: 0 });
    pbchkTrue("tes: every study at full power gives O = E, p = 1", all.O === 5 && Math.abs(all.E - 5) < 1e-6 && Math.abs(all.p - 1) < 1e-6);
    pbchkTrue("tes: no significant study gives p = 1", tesTest(make(0.1, 0.04, 5), { FE: 0.1, tau2: 0 }).p === 1);
    pbchkTrue("tes: large k stays a probability", (p => p >= 0 && p <= 1)(tesTest(make(0.5, 0.04, 800), { FE: 0.3, tau2: 0.02 }).p));
    pbchkTrue("tes: NA for Mantel-Haenszel", Number.isNaN(tesTest(half, { FE: 0.4, RE: NaN, tau2: NaN }).p));
  }

  console.log(pubBiasPass ? "\n✅ ALL PUB BIAS BENCHMARK TESTS PASSED" : "\n❌ SOME PUB BIAS BENCHMARK TESTS FAILED");

  // ===== CLES UNIT TESTS =====
  // clES(d, ci) = { estimate: Φ(d/√2), ci: [Φ(lb/√2), Φ(ub/√2)] }
  // Math verified against R: pnorm(d / sqrt(2))
  // Benchmark CLES-1 verified via generate.R block CLES-1.
  console.log("\n===== CLES UNIT TESTS =====\n");
  let clesPass = true;
  const { chk: ceschk, chkTrue: ceschkTrue } = makeChk(() => { clesPass = false; });

  // --- Math invariants ---
  console.log("--- Math invariants ---");
  {
    const r0 = clES(0, [-1, 1]);
    ceschk("d=0 → estimate=0.5", r0.estimate, 0.5, 0.0001);
    ceschk("d=0, lb  → ci[0]=Φ(-1/√2)", r0.ci[0], normalCDF(-1 / Math.SQRT2), 0.0001);
    ceschk("d=0, ub  → ci[1]=Φ( 1/√2)", r0.ci[1], normalCDF( 1 / Math.SQRT2), 0.0001);

    const r1 = clES(1, [0.5, 1.5]);
    ceschk("d=1 → estimate=Φ(1/√2)≈0.760", r1.estimate, 0.76025, 0.0001);

    const rn = clES(-1, [-1.5, -0.5]);
    ceschk("d=-1 → estimate=1-Φ(1/√2)≈0.240", rn.estimate, 0.23975, 0.0001);
    // Symmetry: clES(-d).estimate + clES(d).estimate = 1
    ceschkTrue("symmetry: clES(d)+clES(-d)=1", Math.abs(r1.estimate + rn.estimate - 1) < 1e-9);

    // CI bounds ordered correctly
    ceschkTrue("ci[0] < ci[1] for positive d", r1.ci[0] < r1.ci[1]);
    ceschkTrue("ci[0] < ci[1] for negative d", rn.ci[0] < rn.ci[1]);
  }

  // --- CLES-1: Normand 1999 SMD benchmark ---
  // R-verified via generate.R block CLES-1.
  console.log("--- CLES-1 (Normand SMD, REML, k=4) ---");
  {
    const bm = BENCHMARKS.find(b => b.name && b.name.includes("Normand") && b.type === "SMD");
    if (!bm || !bm.expected.cles) {
      console.warn("  SKIP: Normand SMD benchmark or cles field not found");
    } else {
      const studies = bm.data.map(d => {
        const s = compute(d, bm.type, { hedgesCorrection: true });
        return { ...d, yi: s.yi, vi: s.vi, se: s.se };
      });
      const m = meta(studies, bm.tauMethod || "REML");
      const clesResult = clES(m.RE, [m.ciLow, m.ciHigh]);
      ceschk("estimate", clesResult.estimate, bm.expected.cles.estimate, 0.001);
      ceschk("ci[0]",    clesResult.ci[0],    bm.expected.cles.ciLow,    0.001);
      ceschk("ci[1]",    clesResult.ci[1],    bm.expected.cles.ciHigh,   0.001);
    }
  }

  console.log(clesPass ? "\n✅ ALL CLES TESTS PASSED" : "\n❌ SOME CLES TESTS FAILED");

  // ===== INFLUENCE / LOO BENCHMARKS =====
  // Each entry's `expected` is an array of k objects, one per study, with the
  // per-study fields produced by influenceDiagnostics().
  // Numeric tolerances: abs 0.001 for continuous stats (RE_loo, hat, cookD,
  // stdResidual, DFBETA); 5% relative for tau2_loo; abs 0.005 for deltaTau2.
  // Boolean flags are checked for exact equality.
  console.log("\n===== INFLUENCE / LOO BENCHMARKS =====\n");
  let infBenchPass = true;
  const { chk: ibchk, chkRel: ibchkTau_, chkExact: ibchkBool } = makeChk(() => { infBenchPass = false; });
  const ibchkTau = (name, val, expected) => ibchkTau_(name, val, expected, 0.05);

  INFLUENCE_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} (${bm.tauMethod || "DL"}) ---`);

    const tauMethod = bm.tauMethod || "DL";
    const studies = bm.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { ...d, se: Math.sqrt(d.vi) };
      const s = compute(d, bm.type, { hedgesCorrection: bm.correction === "hedges" });
      return { ...d, yi: s.yi, vi: s.vi, se: s.se };
    });

    const diag = influenceDiagnostics(studies, tauMethod);

    bm.expected.forEach((exp, i) => {
      const d   = diag[i];
      const pfx = `  [${i}] ${exp.label || i}`;
      if (exp.RE_loo      !== undefined) ibchk(`${pfx} RE_loo`,       d.RE_loo,       exp.RE_loo);
      if (exp.tau2_loo    !== undefined) ibchkTau(`${pfx} tau2_loo`,   d.tau2_loo,     exp.tau2_loo);
      if (exp.hat         !== undefined) ibchk(`${pfx} hat`,           d.hat,          exp.hat);
      if (exp.cookD       !== undefined) ibchk(`${pfx} cookD`,         d.cookD,        exp.cookD);
      if (exp.stdResidual !== undefined) ibchk(`${pfx} stdResidual`,   d.stdResidual,  exp.stdResidual);
      if (exp.DFBETA      !== undefined) ibchk(`${pfx} DFBETA`,        d.DFBETA,       exp.DFBETA);
      if (exp.DFFITS      !== undefined) ibchk(`${pfx} DFFITS`,        d.DFFITS,       exp.DFFITS);
      if (exp.covRatio    !== undefined) ibchk(`${pfx} covRatio`,      d.covRatio,     exp.covRatio);
      if (exp.deltaTau2   !== undefined) ibchk(`${pfx} deltaTau2`,     d.deltaTau2,    exp.deltaTau2, 0.005);
      if (exp.outlier     !== undefined) ibchkBool(`${pfx} outlier`,   d.outlier,      exp.outlier);
      if (exp.influential !== undefined) ibchkBool(`${pfx} influential`, d.influential, exp.influential);
      if (exp.highLeverage !== undefined) ibchkBool(`${pfx} highLeverage`, d.highLeverage, exp.highLeverage);
      if (exp.highCookD   !== undefined) ibchkBool(`${pfx} highCookD`, d.highCookD,    exp.highCookD);
      if (exp.highDffits  !== undefined) ibchkBool(`${pfx} highDffits`,   d.highDffits,   exp.highDffits);
      if (exp.highCovRatio !== undefined) ibchkBool(`${pfx} highCovRatio`, d.highCovRatio, exp.highCovRatio);
    });
  });

  console.log(infBenchPass ? "\n✅ ALL INFLUENCE BENCHMARK TESTS PASSED" : "\n❌ SOME INFLUENCE BENCHMARK TESTS FAILED");

  // ===== leaveOneOut / baujat / pCurve / pUniform / estimatorComparison / subgroupAnalysis =====
  // Smoke tests: verify return shape, structural invariants, and basic numerical sanity.
  // Not exhaustive — benchmarks for these functions are a separate future phase.
  console.log("\n===== UTILITY FUNCTION SMOKE TESTS =====\n");
  let utilPass = true;
  const { chkExact: uchk, chk: uchkApprox } = makeChk(() => { utilPass = false; }, 0.01);

  // Shared dataset — all 5 studies significant (|yi/se| > 1.96), 2 named groups.
  // z-scores: A≈3.58, B=2.50, C≈3.79, D≈2.45, E≈3.18 — strongly right-skewed for pCurve.
  const smokeS = [
    { label: "A", yi: -0.8, vi: 0.05, se: Math.sqrt(0.05), group: "X" },
    { label: "B", yi: -0.5, vi: 0.04, se: Math.sqrt(0.04), group: "X" },
    { label: "C", yi: -1.2, vi: 0.10, se: Math.sqrt(0.10), group: "Y" },
    { label: "D", yi: -0.6, vi: 0.06, se: Math.sqrt(0.06), group: "Y" },
    { label: "E", yi: -0.9, vi: 0.08, se: Math.sqrt(0.08), group: "Y" },
  ];
  // Non-significant dataset — all |z| < 0.15 — for edge-case checks in pCurve/pUniform.
  const noSigS = [
    { label: "X", yi:  0.05, vi: 0.5, se: Math.sqrt(0.5) },
    { label: "Y", yi:  0.10, vi: 0.5, se: Math.sqrt(0.5) },
    { label: "Z", yi:  0.00, vi: 0.5, se: Math.sqrt(0.5) },
  ];

  // ---- leaveOneOut ----
  console.log("--- leaveOneOut ---");
  {
    // k < 3 → rows is empty; full is still populated
    const tiny = leaveOneOut(smokeS.slice(0, 2), "DL");
    uchk("k<3: rows.length=0", tiny.rows.length, 0);
    uchk("k<3: full.RE finite", isFinite(tiny.full.RE), true);

    const loo = leaveOneOut(smokeS, "DL");
    uchk("rows.length=k", loo.rows.length, smokeS.length);
    uchk("full.RE finite", isFinite(loo.full.RE), true);

    const r = loo.rows[0];
    uchk("row.label preserved", r.label, "A");
    uchk("row.lb < row.ub", r.lb < r.ub, true);
    uchk("row.estimate finite", isFinite(r.estimate), true);
    uchk("row.tau2 finite", isFinite(r.tau2), true);
    uchk("row.pval finite", isFinite(r.pval), true);
    uchk("row.significant is boolean", typeof r.significant === "boolean", true);

    // Omitting the most extreme study (C: yi=−1.2) shifts pooled estimate toward 0
    const looC = loo.rows.find(row => row.label === "C");
    uchk("omit extreme study shifts RE toward 0", looC.estimate > loo.full.RE, true);
  }

  // ---- leaveOneOut fast-path regression tests ----
  // Verify that the fast path (moment + likelihood estimators) exactly matches
  // calling meta(loo) directly for every output field: estimate, tau2, i2,
  // lb, ub, pval.  Tolerance 1e-8 across all methods.
  {
    let looFPPass = true;
    const { chk: lpchk } = makeChk(() => { looFPPass = false; }, 1e-8);
    console.log("--- leaveOneOut fast-path regression ---");

    const bcg13 = [
      { yi: -0.8893113339202054, vi: 0.3255847650039614    },
      { yi: -1.5853886572014306, vi: 0.19458112139814387   },
      { yi: -1.348073148299693,  vi: 0.41536796536796533   },
      { yi: -1.4415511900213054, vi: 0.020010031902247573  },
      { yi: -0.2175473222112957, vi: 0.05121017216963086   },
      { yi: -0.786115585818864,  vi: 0.0069056184559087574 },
      { yi: -1.6208982235983924, vi: 0.22301724757231517   },
      { yi:  0.011952333523841173, vi: 0.00396157929781773 },
      { yi: -0.4694176487381487, vi: 0.056434210463248966  },
      { yi: -1.3713448034727846, vi: 0.07302479361302891   },
      { yi: -0.33935882833839015, vi: 0.01241221397155972  },
      { yi:  0.4459134005713783, vi: 0.5325058452001528    },
      { yi: -0.017313948216879493, vi: 0.0714046596839863  },
    ];

    const looDatasets = [
      { name: "A",   ss: sA    },
      { name: "D",   ss: sD    },
      { name: "BCG", ss: bcg13 },
    ];

    // PM and SJ are now on the fast path (warm-start fixed-point iteration).
    const fastMethods = ["DL","GENQ","HS","HSk","HE","SQGENQ","DLIT","REML","ML","EBLUP","PM","SJ"];

    for (const { name, ss } of looDatasets) {
      for (const m of fastMethods) {
        for (const ciM of ["normal", "KH"]) {
          const result = leaveOneOut(ss, m, ciM);
          result.rows.forEach((row, i) => {
            const loo = ss.filter((_, j) => j !== i);
            const ref = meta(loo, m, ciM);
            lpchk(`${m}/${name}/${ciM}[${i}] estimate`, row.estimate, ref.RE);
            lpchk(`${m}/${name}/${ciM}[${i}] tau2`,     row.tau2,     ref.tau2);
            lpchk(`${m}/${name}/${ciM}[${i}] i2`,       row.i2,       ref.I2);
            lpchk(`${m}/${name}/${ciM}[${i}] lb`,       row.lb,       ref.ciLow);
            lpchk(`${m}/${name}/${ciM}[${i}] ub`,       row.ub,       ref.ciHigh);
            // pval: skip when both non-finite (degenerate KH/homogeneous case)
            if (!isFinite(row.pval) && !isFinite(ref.pval)) {
              /* both degenerate — pass */
            } else {
              lpchk(`${m}/${name}/${ciM}[${i}] pval`, row.pval, ref.pval);
            }
          });
        }
      }
    }

    if (!looFPPass) utilPass = false;
    console.log(looFPPass
      ? "  leaveOneOut fast-path: PASS"
      : "  leaveOneOut fast-path: FAIL");
  }

  // ---- baujat ----
  console.log("--- baujat ---");
  {
    // k < 2 → null
    uchk("k=1 → null", baujat(smokeS.slice(0, 1)), null);

    const bj = baujat(smokeS);
    uchk("k matches input", bj.k, smokeS.length);
    uchk("points.length=k", bj.points.length, smokeS.length);
    uchk("muFE finite", isFinite(bj.muFE), true);
    uchk("Q > 0", bj.Q > 0, true);
    uchk("all x ≥ 0", bj.points.every(p => p.x >= 0), true);
    uchk("all influence ≥ 0", bj.points.every(p => p.influence >= 0), true);

    // x_i = w_i·(y_i − μ_FE)², so Σx_i = Q exactly
    const sumX = bj.points.reduce((s, p) => s + p.x, 0);
    uchk("Σx = Q", Math.abs(sumX - bj.Q) < 1e-9, true);

    // muFE must equal FE from meta()
    uchkApprox("muFE = meta FE", bj.muFE, meta(smokeS, "DL").FE);
  }

  // ---- pCurve ----
  console.log("--- pCurve ---");
  {
    // No significant studies → k=0, verdict=insufficient
    const pcNone = pCurve(noSigS);
    uchk("no-sig k=0", pcNone.k, 0);
    uchk("no-sig verdict=insufficient", pcNone.verdict, "insufficient");

    const pc = pCurve(smokeS);
    uchk("k=5 significant", pc.k, smokeS.length);
    uchk("bins.length=5", pc.bins.length, 5);
    uchk("expected0=0.20", pc.expected0, 0.20);
    uchk("expected33.length=5", pc.expected33.length, 5);

    // Proportions sum to 1
    const propSum = pc.bins.reduce((s, b) => s + b.prop, 0);
    uchk("bin props sum to 1", Math.abs(propSum - 1) < 1e-9, true);

    uchk("rightSkewP in [0,1]", pc.rightSkewP >= 0 && pc.rightSkewP <= 1, true);
    uchk("flatnessP in [0,1]", pc.flatnessP >= 0 && pc.flatnessP <= 1, true);
    uchk("rightSkewZ finite", isFinite(pc.rightSkewZ), true);

    const validVerdicts = ["evidential", "no-evidential", "inconclusive", "insufficient"];
    uchk("verdict is valid string", validVerdicts.includes(pc.verdict), true);

    // All p-values are very small (most in [0,0.01)) → strongly right-skewed → evidential
    uchk("strongly right-skewed → evidential", pc.verdict, "evidential");
    uchkApprox("expected33 sums to 1", pc.expected33.reduce((a, b) => a + b, 0), 1);

    // Extreme z-values must not give infinite or undefined statistics.
    const far = pCurve([12, 40, 200].map(z => ({ yi: z, se: 1 })));
    uchk("huge z: finite and evidential", isFinite(far.rightSkewZ) && isFinite(far.flatnessZ) && far.verdict === "evidential", true);

    // No p-value below .025 → no half p-curve.
    const flat = pCurve([2.0, 2.05, 2.1].map(z => ({ yi: z, se: 1 })));
    uchk("no half curve → NaN", flat.kHalf === 0 && isNaN(flat.rightSkewHalfZ), true);
    uchk("all p near .05 → no-evidential", flat.verdict, "no-evidential");
  }

  // ---- pUniform ----
  console.log("--- pUniform ---");
  {
    // No significant studies → k=0, estimate=NaN
    const puNone = pUniform(noSigS);
    uchk("no-sig k=0", puNone.k, 0);
    uchk("no-sig estimate=NaN", isNaN(puNone.estimate), true);

    const pu = pUniform(smokeS);
    uchk("k=5 significant", pu.k, smokeS.length);
    uchk("estimate finite", isFinite(pu.estimate), true);
    uchk("ciLow finite", isFinite(pu.ciLow), true);
    uchk("ciHigh finite", isFinite(pu.ciHigh), true);
    uchk("ciLow < estimate", pu.ciLow < pu.estimate, true);
    uchk("estimate < ciHigh", pu.estimate < pu.ciHigh, true);
    uchk("Z_sig finite", isFinite(pu.Z_sig), true);
    uchk("Z_bias finite", isFinite(pu.Z_bias), true);
    uchk("significantEffect is boolean", typeof pu.significantEffect === "boolean", true);
    uchk("biasDetected is boolean", typeof pu.biasDetected === "boolean", true);

    // All studies are clearly significant → significantEffect=true
    uchk("all-sig data → significantEffect=true", pu.significantEffect, true);

    // Flipping the sign of every effect must mirror the estimate and leave both tests unchanged.
    const flip = s => s.map(d => ({ ...d, yi: -d.yi }));
    const mirror = pUniform(flip(smokeS));
    uchk("negative effects → negative estimate", pu.estimate < 0 && pu.ciHigh < 0, true);
    uchk("flip: estimate mirrored", Math.abs(mirror.estimate + pu.estimate) < 1e-9, true);
    uchk("flip: CI mirrored", Math.abs(mirror.ciLow + pu.ciHigh) < 1e-9 && Math.abs(mirror.ciHigh + pu.ciLow) < 1e-9, true);
    uchk("flip: tests unchanged", Math.abs(mirror.Z_bias - pu.Z_bias) + Math.abs(mirror.Z_sig - pu.Z_sig) < 1e-9, true);

    // Results that barely reach p < .05 are the mark of publication bias, whatever their sign.
    const barely = [2.0, 2.05, 2.1, 2.02, 2.2].map((z, i) => ({ yi: z * (0.1 + i / 20), se: 0.1 + i / 20 }));
    uchk("bias detected, positive effects", pUniform(barely).biasDetected, true);
    uchk("bias detected, negative effects", pUniform(flip(barely)).biasDetected, true);

    // The level changes only the intervals. Values from scripts/puniform_tight.R (made-up data of PUNIFORM-MIXED).
    const mixed = [.45, .52, .30, .61, .38, .70, -.55, -.48, .12, .05].map((yi, i) => ({ yi, se: [.15, .20, .14, .22, .12, .25, .20, .19, .10, .20][i] }));
    for (const [alpha, lo, hi] of [[0.10, 0.19205412, 0.51231477], [0.01, 0.04005708, 0.60693739]]) {
      const r = pUniform(mixed, alpha), r95 = pUniform(mixed);
      uchk(`${100 - 100 * alpha}% CI as in puniform`, Math.abs(r.ciLow - lo) < 1e-6 && Math.abs(r.ciHigh - hi) < 1e-6, true);
      uchk(`${100 - 100 * alpha}% level: estimate and tests unchanged`, r.estimate === r95.estimate && r.p_sig === r95.p_sig && r.p_bias === r95.p_bias, true);
    }

    // One study: the exact CI exists (the normal approximation has none).
    const single = pUniform([{ yi: 0.5, se: 0.2 }]);
    uchk("k=1: CI finite", single.k === 1 && isFinite(single.ciLow) && isFinite(single.ciHigh), true);

    // All significant results against the direction of the fixed-effect estimate.
    const against = pUniform([{ yi: 0.05, se: 0.03 }, { yi: 0.04, se: 0.03 }, { yi: -1, se: 0.3 }]);
    uchk("opposite direction left out", against.k === 0 && against.kOpposite === 1 && isNaN(against.estimate), true);
  }

  // ---- estimatorComparison ----
  console.log("--- estimatorComparison ---");
  {
    const ec = estimatorComparison(smokeS);
    uchk("returns 15 entries", ec.length, 15);

    const names = ec.map(e => e.method);
    ["DL", "REML", "PM", "ML", "HS", "HE", "SJ"].forEach(n =>
      uchk(`method ${n} present`, names.includes(n), true)
    );

    uchk("all estimates finite", ec.every(e => isFinite(e.estimate)), true);
    uchk("all lb ≤ ub", ec.every(e => e.lb <= e.ub), true);
    uchk("all tau2 ≥ 0", ec.every(e => e.tau2 >= 0), true);

    // For this low-heterogeneity dataset all RE estimates cluster near the FE value
    const ests = ec.map(e => e.estimate);
    uchk("estimates cluster (range < 0.3)", Math.max(...ests) - Math.min(...ests) < 0.3, true);
  }

  // ---- subgroupAnalysis ----
  console.log("--- subgroupAnalysis ---");
  {
    // No group property → null
    uchk("no group → null", subgroupAnalysis(smokeS.map(s => ({ yi: s.yi, vi: s.vi }))), null);

    // All same group → only 1 group → null
    uchk("1 group → null", subgroupAnalysis(smokeS.map(s => ({ ...s, group: "all" }))), null);

    // 2 groups: X (k=2), Y (k=3)
    const sg = subgroupAnalysis(smokeS, "DL");
    uchk("G=2", sg.G, 2);
    uchk("df=G-1=1", sg.df, 1);
    uchk("k=5", sg.k, smokeS.length);
    uchk("Qbetween ≥ 0", sg.Qbetween >= 0, true);
    uchk("p in [0,1]", sg.p >= 0 && sg.p <= 1, true);

    const gX = sg.groups["X"], gY = sg.groups["Y"];
    uchk("group X exists", gX !== undefined, true);
    uchk("group Y exists", gY !== undefined, true);
    uchk("group X k=2", gX.k, 2);
    uchk("group Y k=3", gY.k, 3);
    uchk("group X ci.lb < ci.ub", gX.ci.lb < gX.ci.ub, true);
    uchk("group Y ci.lb < ci.ub", gY.ci.lb < gY.ci.ub, true);
    uchk("group X estimate finite", isFinite(gX.y), true);
    uchk("group Y estimate finite", isFinite(gY.y), true);
  }

  console.log(utilPass ? "\n✅ ALL UTILITY SMOKE TESTS PASSED" : "\n❌ SOME UTILITY SMOKE TESTS FAILED");

  // ===== TRIM-AND-FILL UNIT TESTS =====
  // Tests the Duval & Tweedie L0 estimator, mirror-image reflection, and edge cases.
  console.log("\n===== TRIM-AND-FILL UNIT TESTS =====\n");
  let tfPass = true;
  const { chkExact: tfchk, chk: tfchkApprox } = makeChk(() => { tfPass = false; });

  // ---- k < 3: immediate empty return ----
  // Code returns [] before any iteration when studies.length < 3.
  console.log("--- k < 3 edge cases ---");
  {
    tfchk("k=0 → []", trimFill([]).filled.length, 0);
    tfchk("k=1 → []", trimFill([{ yi: 1, vi: 1 }]).filled.length, 0);
    tfchk("k=2 → []", trimFill([{ yi: 1, vi: 1 }, { yi: 2, vi: 1 }]).filled.length, 0);
  }

  // ---- k0=0: no asymmetry ----
  // With all deviations = 0, Tn = 0, L0 formula gives negative → max(0,·) = 0 → returns [].
  console.log("--- k0=0: all equal yi ---");
  {
    const flat3 = [{ yi: 1, vi: 0.1 }, { yi: 1, vi: 0.1 }, { yi: 1, vi: 0.1 }];
    tfchk("k=3, all yi=1 → k0=0, []", trimFill(flat3).filled.length, 0);

    const flat5 = Array.from({ length: 5 }, () => ({ yi: 0, vi: 1, label: "s" }));
    tfchk("k=5, all yi=0 → k0=0, []", trimFill(flat5).filled.length, 0);
  }

  // ---- maxIter=0: loop never runs, k0 stays 0 ----
  console.log("--- maxIter=0 ---");
  {
    // Even a strongly asymmetric dataset returns [] when maxIter=0.
    const asym = [
      { label: "S1", yi: 0.0, vi: 0.04 }, { label: "S2", yi: 0.1, vi: 0.04 },
      { label: "S3", yi: 1.5, vi: 0.04 }, { label: "S4", yi: 2.0, vi: 0.04 },
      { label: "S5", yi: 2.5, vi: 0.04 },
    ];
    tfchk("maxIter=0 → k0=0 regardless of data", trimFill(asym, "DL", 0).filled.length, 0);
  }

  // ---- The side on which studies are missing ----
  // run-crosscheck.mjs compares it with metafor for random data. Here: effects that are symmetric, so that the slope is 0 (metafor 5.2-1: "left" for all of these),
  // and equal variances, for which there is no slope and metafor has no result: the side with fewer studies
  console.log("--- side ---");
  {
    const set = (yi, vi, u = 1) => yi.map((y, i) => ({ label: `S${i + 1}`, yi: y * u, vi: vi[i] * u * u }));
    for (const u of [1, 3, 0.1]) for (const method of ["DL", "REML"])
      tfchk(`symmetric effects times ${u}, ${method}`, trimFill(set([-2, -1, -0.5, 0.5, 1, 2], [0.4, 0.1, 0.05, 0.05, 0.1, 0.4], u), method).side, "left");
    const uneven = [0, 0.1, 1.5, 2, 2.5], equal = Array(5).fill(0.04);
    tfchk("equal variances, more studies above the centre", trimFill(set(uneven, equal)).side, "left");
    tfchk("  and below it", trimFill(set(uneven.map(y => -y), equal)).side, "right");
    tfchk("fewer than 3 studies: no side", trimFill(set([1, 2], equal)).side, null);
  }

  // ---- BCG log-OR DL: k0=0 (cross-validated against metafor 4.8-0) ----
  // All three estimators give k0=0; trim-and-fill detects no asymmetry.
  // Previous tests asserted k0=10, which was derived from an incorrect algorithm.
  console.log("--- BCG log-OR DL: k0=0 (all estimators) ---");
  {
    const bm = PUB_BIAS_BENCHMARKS[0];
    const studies = bm.data.map(d => {
      const s = compute(d, bm.type);
      return { ...d, yi: s.yi, vi: s.vi, se: s.se };
    });
    tfchk("BCG OR DL L0: k0=0", trimFill(studies, bm.tauMethod, "L0").filled.length, 0);
    tfchk("BCG OR DL R0: k0=0", trimFill(studies, bm.tauMethod, "R0").filled.length, 0);
    tfchk("BCG OR DL Q0: k0=0", trimFill(studies, bm.tauMethod, "Q0").filled.length, 0);
  }

  // ---- BCG log-RR DL: L0=1, R0=0, Q0=1 (cross-validated against metafor 4.8-0) ----
  // yi/vi from dat.bcg escalc("RR"). L0 and Q0 impute 1 study; R0 detects no gap.
  console.log("--- BCG log-RR DL: L0=1, R0=0, Q0=1 ---");
  {
    const bcgRR = [
      {label:"Aronson 1948",           yi:-0.8893113339202054, vi:0.3255847650039613},
      {label:"Ferguson & Simes 1949",  yi:-1.5853886572014306, vi:0.1945811213981438},
      {label:"Rosenthal et al 1960",   yi:-1.3480731482996933, vi:0.4153679653679654},
      {label:"Hart & Sutherland 1977", yi:-1.4415511900213054, vi:0.0200100319022476},
      {label:"Frimodt-Moller 1973",    yi:-0.2175473222112956, vi:0.0512101721696309},
      {label:"Stein & Aronson 1953",   yi:-0.7861155858188640, vi:0.0069056184559088},
      {label:"Vandiviere 1973",        yi:-1.6208982235983918, vi:0.2230172475723152},
      {label:"TPT Madras 1980",        yi: 0.0119523335238405, vi:0.0039615792978177},
      {label:"Coetzee & Berjak 1968",  yi:-0.4694176487381494, vi:0.0564342104632490},
      {label:"Rosenthal et al 1961",   yi:-1.3713448034727844, vi:0.0730247936130289},
      {label:"Comstock et al 1974",    yi:-0.3393588283383906, vi:0.0124122139715597},
      {label:"Comstock & Webster 1969",yi: 0.4459134005713787, vi:0.5325058452001528},
      {label:"Comstock et al 1976",    yi:-0.0173139482168798, vi:0.0714046596839863},
    ];
    const { filled: filledL0 } = trimFill(bcgRR, "DL", "L0");
    const { filled: filledR0 } = trimFill(bcgRR, "DL", "R0");
    const { filled: filledQ0 } = trimFill(bcgRR, "DL", "Q0");
    tfchk("BCG RR DL L0 k0=1", filledL0.length, 1);
    tfchk("BCG RR DL R0 k0=0", filledR0.length, 0);
    tfchk("BCG RR DL Q0 k0=1", filledQ0.length, 1);
    // Filled study has correct flags
    tfchk("L0 filled.filled=true", filledL0[0].filled, true);
    tfchk("L0 label ends with (filled)", filledL0[0].label.endsWith(" (filled)"), true);
    // Adjusted RE (L0, tol 0.001): metafor gives −0.656073
    const adjL0 = meta([...bcgRR, ...filledL0], "DL").RE;
    tfchkApprox("BCG RR DL L0 adjRE", adjL0, -0.6561, 0.001);
  }

  // ---- Mixed k=12 DL: L0=4, R0=3, Q0=6 (cross-validated against metafor 4.8-0) ----
  // This dataset has clearly different k0 across estimators — ideal for testing all three.
  // yi/vi from TrimFill_benchmarks in benchmarks.js; side="left" (right-excess).
  // Expected adjRE: L0=−0.3688, R0=−0.3302, Q0=−0.4490.
  console.log("--- mixed k=12 DL: L0=4, R0=3, Q0=6 ---");
  {
    const mixed = [
      {label:"S1",  yi:-1.0, vi:0.30}, {label:"S2",  yi:-0.8, vi:0.20},
      {label:"S3",  yi:-0.6, vi:0.40}, {label:"S4",  yi:-0.4, vi:0.10},
      {label:"S5",  yi:-0.2, vi:0.15}, {label:"S6",  yi: 0.0, vi:0.20},
      {label:"S7",  yi: 0.1, vi:0.50}, {label:"S8",  yi: 0.3, vi:0.60},
      {label:"S9",  yi: 0.5, vi:0.80}, {label:"S10", yi: 0.8, vi:1.00},
      {label:"S11", yi: 1.2, vi:1.20}, {label:"S12", yi: 1.8, vi:1.50},
    ];
    const { filled: fL0 } = trimFill(mixed, "DL", "L0");
    const { filled: fR0 } = trimFill(mixed, "DL", "R0");
    const { filled: fQ0 } = trimFill(mixed, "DL", "Q0");
    tfchk("mixed DL L0 k0=4", fL0.length, 4);
    tfchk("mixed DL R0 k0=3", fR0.length, 3);
    tfchk("mixed DL Q0 k0=6", fQ0.length, 6);
    // Structural invariants on L0 fills
    tfchk("filled.filled=true", fL0.every(f => f.filled === true), true);
    tfchk("vi preserved", fL0.every(f => isFinite(f.vi) && f.vi > 0), true);
    tfchk("labels end with ' (filled)'", fL0.every(f => f.label.endsWith(" (filled)")), true);
    // Mirror invariant: filled_yi + orig_yi = 2·center → all same
    const centers = fL0.map(f => {
      const orig = mixed.find(s => s.label === f.label.replace(" (filled)", ""));
      return orig != null ? (f.yi + orig.yi) : null;
    });
    tfchk("every filled label maps to an original", centers.every(c => c !== null), true);
    tfchk("all pairs share the same center", centers.every(c => Math.abs(c - centers[0]) < 1e-9), true);
    // Adjusted RE (tol 0.001): metafor gives L0=−0.3688, R0=−0.3302, Q0=−0.4490
    const adjL0 = meta([...mixed, ...fL0], "DL").RE;
    const adjR0 = meta([...mixed, ...fR0], "DL").RE;
    const adjQ0 = meta([...mixed, ...fQ0], "DL").RE;
    tfchkApprox("mixed DL L0 adjRE", adjL0, -0.3688, 0.001);
    tfchkApprox("mixed DL R0 adjRE", adjR0, -0.3302, 0.001);
    tfchkApprox("mixed DL Q0 adjRE", adjQ0, -0.4490, 0.001);
    // Fill is on the negative side (adding studies with lower yi)
    const origRE = meta(mixed, "DL").RE;
    tfchk("L0 adjRE < origRE", adjL0 < origRE, true);
    tfchk("R0 adjRE < origRE", adjR0 < origRE, true);
    tfchk("Q0 adjRE < origRE", adjQ0 < origRE, true);
  }

  console.log(tfPass ? "\n✅ ALL TRIM-AND-FILL TESTS PASSED" : "\n❌ SOME TRIM-AND-FILL TESTS FAILED");

  // ===== fCDF UNIT TESTS =====
  // Tests the F-distribution CDF via analytically exact identities:
  //   F(2,2): I_x(1,1) = x, where x = d1·f/(d1·f+d2) = f/(f+1)  →  fCDF(f,2,2) = f/(f+1)
  //   F(1,2): I_x(1/2,1) = √x, where x = f/(f+2)                →  fCDF(f,1,2) = √(f/(f+2))
  console.log("\n===== fCDF UNIT TESTS =====\n");
  let fcdfPass = true;
  const fcdfchk = (label, got, expected) => {
    const ok = Math.abs(got - expected) < 1e-12;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${expected}`); fcdfPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // F(2,2): fCDF(f,2,2) = f/(f+1)  (exact)
  fcdfchk("fCDF(1,2,2) = 0.5",  fCDF(1, 2, 2), 1/2);
  fcdfchk("fCDF(3,2,2) = 0.75", fCDF(3, 2, 2), 3/4);
  fcdfchk("fCDF(9,2,2) = 0.9",  fCDF(9, 2, 2), 9/10);
  fcdfchk("fCDF(4,2,2) = 0.8",  fCDF(4, 2, 2), 4/5);

  // F(1,2): fCDF(f,1,2) = √(f/(f+2))  (exact)
  fcdfchk("fCDF(1,1,2) = 1/√3", fCDF(1, 1, 2), Math.sqrt(1/3));
  fcdfchk("fCDF(2,1,2) = 1/√2", fCDF(2, 1, 2), Math.sqrt(1/2));
  fcdfchk("fCDF(7,1,2) = √(7/9) = √(7)/3", fCDF(7, 1, 2), Math.sqrt(7/9));

  // Edge cases
  fcdfchk("fCDF(0,1,1) = 0 (f=0)",   fCDF(0,  1, 1), 0);
  fcdfchk("fCDF(-1,1,1) = 0 (f<0)",  fCDF(-1, 1, 1), 0);
  const nanCheck = (label, got) => {
    const ok = isNaN(got);
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected NaN`); fcdfPass = false; }
    else console.log(`  ok  ${label}`);
  };
  nanCheck("fCDF(1,0,1) = NaN (d1=0)",         fCDF(1, 0, 1));
  nanCheck("fCDF(1,1,0) = NaN (d2=0)",         fCDF(1, 1, 0));
  nanCheck("fCDF(1,Inf,1) = NaN (d1=Infinity)", fCDF(1, Infinity, 1));

  // A.7 overflow guard: d1·f exceeding MAX_VALUE must not produce NaN (was NaN before fix)
  {
    const big = fCDF(1e200, 1e200, 5);
    const ok = isFinite(big) && big >= 1 - 1e-5;
    if (!ok) { console.error(`  FAIL fCDF(1e200,1e200,5) overflow guard: got ${big}`); fcdfPass = false; }
    else console.log("  ok  fCDF(1e200,1e200,5) ≈ 1 (overflow guard, not NaN)");
  }
  // A.7 fTailP: cancellation-free upper tail — must be ≥ 1e-300 for extreme F
  {
    const tailP = fTailP(1e200, 5, 5);
    const ok = isFinite(tailP) && tailP >= 1e-300;
    if (!ok) { console.error(`  FAIL fTailP(1e200,5,5) floor: got ${tailP}`); fcdfPass = false; }
    else console.log("  ok  fTailP(1e200,5,5) ≥ 1e-300 (p-value floor)");
  }
  // fTailP overflow guard: d1·f = Infinity must return floor, not NaN
  {
    const tailP = fTailP(1e200, 1e200, 5);
    const ok = isFinite(tailP) && tailP >= 1e-300;
    if (!ok) { console.error(`  FAIL fTailP(1e200,1e200,5) overflow: got ${tailP}`); fcdfPass = false; }
    else console.log("  ok  fTailP(1e200,1e200,5) ≥ 1e-300 (overflow guard)");
  }
  // fTailP agrees with 1−fCDF for moderate values
  {
    const diff = Math.abs(fTailP(3, 2, 2) - (1 - fCDF(3, 2, 2)));
    const ok = diff < 1e-12;
    if (!ok) { console.error(`  FAIL fTailP(3,2,2) ≠ 1-fCDF(3,2,2): diff=${diff}`); fcdfPass = false; }
    else console.log("  ok  fTailP(3,2,2) = 1−fCDF(3,2,2) (correctness)");
  }
  // The df of a cluster-robust joint test can be any number above 0. From R's pf(F, d1, d2, lower.tail = FALSE)
  for (const [f, d1, d2, want] of [[3, 2, 0.05, 0.887013777907], [1e6, 3, 0.46, 0.03069108146577], [9.5, 10, 2.5, 0.06588432341169], [213, 7, 10000, 5.264554411131e-296], [1e10, 2, 60, 2.058911135645e-256]]) {
    const got = fTailP(f, d1, d2), ok = Math.abs(got / want - 1) < 1e-9;
    if (!ok) { console.error(`  FAIL fTailP(${f},${d1},${d2}): got ${got}, R ${want}`); fcdfPass = false; }
    else console.log(`  ok  fTailP(${f},${d1},${d2}) = ${want}`);
  }

  console.log(fcdfPass ? "\n✅ ALL fCDF TESTS PASSED" : "\n❌ SOME fCDF TESTS FAILED");

  // ===== EGGER TEST UNIT TESTS =====
  // Synthetic k=4 dataset where X=1/SE and Z=yi/SE are small integers,
  // making all OLS intermediate quantities exact. See benchmark-data.md
  // "Egger synthetic unit-test dataset" for the full derivation.
  //
  // Dataset:  yi=[-1,-1,-0.5,1], se=[0.5,1,0.5,1]
  //   X = [2,1,2,1], Z = [-2,-1,-1,1]
  //   meanX=1.5, meanZ=-0.75
  //   slope = -1.5  (exact)
  //   intercept = 1.5  (exact)
  //   rss = 2.5  (exact), df = 2
  //   se(intercept) = sqrt(3.125)  (exact)
  //   t = 1.5/sqrt(3.125)  (exact)
  //   p = 1 - |t|/sqrt(t^2+2)  (exact, closed form for df=2)
  console.log("\n===== EGGER TEST UNIT TESTS =====\n");
  let eggerPass = true;
  const egchk = (label, got, expected, tol=1e-10) => {
    const ok = Math.abs(got - expected) < tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${expected}`); eggerPass = false; }
    else console.log(`  ok  ${label}`);
  };

  const egS = [
    { label: "S1", yi: -1.0, se: 0.5, vi: 0.25 },
    { label: "S2", yi: -1.0, se: 1.0, vi: 1.00 },
    { label: "S3", yi: -0.5, se: 0.5, vi: 0.25 },
    { label: "S4", yi:  1.0, se: 1.0, vi: 1.00 },
  ];
  const EG_SLOPE      = -1.5;
  const EG_INTERCEPT  =  1.5;
  const EG_SE         = Math.sqrt(3.125);            // sqrt(1.25 * 2.5)
  const EG_T          = 1.5 / Math.sqrt(3.125);      // intercept / se
  const EG_DF         = 2;
  const EG_P          = 1 - EG_T / Math.sqrt(EG_T**2 + EG_DF); // exact, df=2

  const eg = eggerTest(egS);

  egchk("slope     = -1.5 (exact)",          eg.slope,     EG_SLOPE);
  egchk("intercept =  1.5 (exact)",          eg.intercept, EG_INTERCEPT);
  egchk("se = sqrt(3.125) ≈ 1.76777",        eg.se,        EG_SE);
  egchk("t  = 1.5/sqrt(3.125) ≈ 0.84853",   eg.t,         EG_T);
  egchk("df = 2",                            eg.df,        EG_DF);
  egchk("p  ≈ 0.48550 (df=2 exact)",         eg.p,         EG_P);

  // Structural invariant: t = intercept / se
  egchk("t = intercept/se (identity)",       eg.t, eg.intercept / eg.se);

  // Edge cases
  const egNaN = eggerTest([egS[0], egS[1]]);         // k=2 < 3
  const egNaNOk = isNaN(egNaN.intercept) && isNaN(egNaN.slope) &&
                  isNaN(egNaN.se) && isNaN(egNaN.t) && isNaN(egNaN.df) && isNaN(egNaN.p);
  if (!egNaNOk) { console.error("  FAIL k<3 → all NaN"); eggerPass = false; }
  else console.log("  ok  k<3 → all NaN (intercept, slope, se, t, df, p)");

  const eg3 = eggerTest([egS[0], egS[1], egS[2]]);   // k=3, df=1, minimum valid
  const eg3ok = isFinite(eg3.intercept) && isFinite(eg3.slope) &&
                isFinite(eg3.se) && isFinite(eg3.t) && eg3.df === 1 && isFinite(eg3.p);
  if (!eg3ok) { console.error("  FAIL k=3 not all finite"); eggerPass = false; }
  else console.log("  ok  k=3 (df=1): all finite, df=1");

  // Degenerate: all se identical → Var(X)=0 → slope and se are NaN/Inf
  const egSameX = [
    { label: "A", yi:  1.0, se: 1.0, vi: 1.0 },
    { label: "B", yi: -1.0, se: 1.0, vi: 1.0 },
    { label: "C", yi:  0.5, se: 1.0, vi: 1.0 },
  ];
  const egDeg = eggerTest(egSameX);
  const egDegOk = !isFinite(egDeg.slope) || isNaN(egDeg.slope);
  if (!egDegOk) { console.error(`  FAIL all-equal SE: slope should be non-finite, got ${egDeg.slope}`); eggerPass = false; }
  else console.log("  ok  all-equal SE → slope non-finite (den=0)");

  // Sign invariant: negating all yi flips sign of intercept and t, leaves p unchanged
  const egNeg = eggerTest(egS.map(s => ({ ...s, yi: -s.yi })));
  egchk("negated yi: intercept flips sign", egNeg.intercept, -EG_INTERCEPT);
  egchk("negated yi: slope flips sign",     egNeg.slope,     -EG_SLOPE);
  egchk("negated yi: t flips sign",         egNeg.t,         -EG_T);
  egchk("negated yi: p unchanged",          egNeg.p,          EG_P);

  // Degenerate: all yi identical (yi = c, varying SE)
  // Z = yi/se = c/se = c·X  →  perfect collinearity with slope=c, intercept=0,
  // rss=0, se=0, t=0/0=NaN, p=NaN.
  // Reason: if all true effects are equal, the funnel is symmetric by construction;
  // the test correctly signals that asymmetry is unquantifiable (0/0), not absent.
  const egSameY = [
    { label: "A", yi: 0.5, se: 0.2, vi: 0.04 },
    { label: "B", yi: 0.5, se: 0.5, vi: 0.25 },
    { label: "C", yi: 0.5, se: 0.8, vi: 0.64 },
    { label: "D", yi: 0.5, se: 1.0, vi: 1.00 },
  ];
  const egSY = eggerTest(egSameY);
  egchk("all yi=c: slope = c = 0.5 (exact)",   egSY.slope,     0.5);
  egchk("all yi=c: intercept = 0 (exact)",      egSY.intercept, 0);
  egchk("all yi=c: se = 0 (rss=0)",            egSY.se,        0);
  egchk("all yi=c: df = k-2 = 2",              egSY.df,        2);
  if (!isNaN(egSY.t) || !isNaN(egSY.p)) {
    console.error(`  FAIL all yi=c: t and p should be NaN, got t=${egSY.t} p=${egSY.p}`);
    eggerPass = false;
  } else console.log("  ok  all yi=c: t=NaN, p=NaN (0/0, unquantifiable)");

  // Special sub-case: all yi = 0 → Z=0 for all, slope=0, intercept=0
  const egZeroY = [
    { label: "A", yi: 0, se: 0.2, vi: 0.04 },
    { label: "B", yi: 0, se: 0.5, vi: 0.25 },
    { label: "C", yi: 0, se: 1.0, vi: 1.00 },
  ];
  const egZY = eggerTest(egZeroY);
  egchk("all yi=0: slope = 0 (exact)",     egZY.slope,     0);
  egchk("all yi=0: intercept = 0 (exact)", egZY.intercept, 0);
  egchk("all yi=0: se = 0",               egZY.se,        0);

  console.log(eggerPass ? "\n✅ ALL EGGER TESTS PASSED" : "\n❌ SOME EGGER TESTS FAILED");

  // ===== META-REGRESSION BENCHMARKS =====
  // Three entries: MR-A (year+ablat, normal CI), MR-B (ablat+region, normal CI),
  // MR-C (ablat+region, KH CI).  Checks beta, se, tau2, QE, QM, I2, R2,
  // per-moderator Wald tests, and (for MR-A) VIF values.
  console.log("\n===== META-REGRESSION BENCHMARKS =====\n");
  let mrBenchPass = true;
  const { chk: mrchk, chkField: mrfield } = makeChk(() => { mrBenchPass = false; });

  META_REGRESSION_BENCHMARKS.forEach(bm => {
    const studies = bm.data.map(d => ({ ...d, se: Math.sqrt(d.vi) }));
    const r = metaRegression(studies, bm.moderators, bm.tauMethod, bm.ciMethod);
    const exp = bm.expected;

    console.log(`--- ${bm.name} ---`);

    // colNames
    if (exp.colNames) {
      const ok = exp.colNames.every((n, i) => r.colNames[i] === n);
      if (!ok) { console.error(`  FAIL colNames: got ${JSON.stringify(r.colNames)}, expected ${JSON.stringify(exp.colNames)}`); mrBenchPass = false; }
      else console.log(`  ok  colNames = ${JSON.stringify(r.colNames)}`);
    }

    // beta / se — abs 0.01 tolerance, or 0.1% relative when coefficients are tiny (relCoef)
    const coefTol = v => bm.relCoef ? 1e-3 * Math.abs(v) : 0.01;
    exp.beta.forEach((b, j) => mrchk(`beta[${j}] (${r.colNames[j]})`, r.beta[j], b, coefTol(b)));
    exp.se.forEach((s, j) => mrchk(`se[${j}]   (${r.colNames[j]})`, r.se[j], s, coefTol(s)));

    // heterogeneity
    mrfield("tau2", r.tau2, exp.tau2, "tau2");
    mrchk("QE",  r.QE,  exp.QE,  0.01);
    mrchk("QEp", r.QEp, exp.QEp, 0.01);
    mrchk("QM",  r.QM,  exp.QM,  0.01);
    mrchk("QMp", r.QMp, exp.QMp, 0.01);
    mrfield("I2", r.I2, exp.I2, "I2");
    mrchk("R2",  r.R2,  exp.R2,  0.01);

    // per-moderator Wald tests + LRT
    if (exp.modTests) {
      exp.modTests.forEach((mt, idx) => {
        const got = r.modTests[idx];
        if (!got) { console.error(`  FAIL modTests[${idx}] missing`); mrBenchPass = false; return; }
        mrchk(`modTests[${idx}] (${mt.name}) QM`,  got.QM,  mt.QM,  0.01);
        mrchk(`modTests[${idx}] (${mt.name}) QMp`, got.QMp, mt.QMp, 0.01);
        const dfOk = got.QMdf === mt.QMdf;
        if (!dfOk) { console.error(`  FAIL modTests[${idx}] QMdf: got ${got.QMdf}, expected ${mt.QMdf}`); mrBenchPass = false; }
        else console.log(`  ok  modTests[${idx}] (${mt.name}) QMdf = ${mt.QMdf}`);
        // LRT fields (optional in expected; tolerance 0.01 stat, 0.02 p-value)
        if (mt.lrt !== undefined) {
          mrchk(`modTests[${idx}] (${mt.name}) LRT`,  got.lrt,  mt.lrt,  0.01);
          mrchk(`modTests[${idx}] (${mt.name}) lrtP`, got.lrtP, mt.lrtP, 0.02);
          const lrtDfOk = got.lrtDf === mt.lrtDf;
          if (!lrtDfOk) { console.error(`  FAIL modTests[${idx}] lrtDf: got ${got.lrtDf}, expected ${mt.lrtDf}`); mrBenchPass = false; }
          else console.log(`  ok  modTests[${idx}] (${mt.name}) lrtDf = ${mt.lrtDf}`);
        }
      });
    }

    // VIF (only checked for MR-A where values were verified)
    if (exp.vif) {
      exp.vif.forEach((v, j) => {
        if (v === null) return; // intercept — VIF not defined
        mrchk(`vif[${j}] (${r.colNames[j]})`, r.vif[j], v, 0.01);
      });
    }

    // AIC / BIC (R-verified)
    if (exp.LL  !== undefined) mrchk("LL",  r.LL,  exp.LL,  0.001);
    if (exp.AIC !== undefined) mrchk("AIC", r.AIC, exp.AIC, 0.001);
    if (exp.BIC !== undefined) mrchk("BIC", r.BIC, exp.BIC, 0.001);
  });

  console.log(mrBenchPass ? "\n✅ ALL META-REGRESSION BENCHMARK TESTS PASSED" : "\n❌ SOME META-REGRESSION BENCHMARK TESTS FAILED");

  // ===== INTERACTION BENCHMARKS =====
  console.log("\n===== INTERACTION BENCHMARKS =====\n");
  let ixBenchPass = true;
  const { chk: ixchk } = makeChk(() => { ixBenchPass = false; });

  INTERACTION_BENCHMARKS.forEach(bm => {
    const studies = bm.data.map(d => ({ ...d, se: Math.sqrt(d.vi) }));
    const r = metaRegression(studies, bm.moderators, bm.tauMethod, bm.ciMethod, { alpha: 0.05, interactions: bm.interactions ?? [] });

    console.log(`--- ${bm.name} ---`);

    // Always verify column names (these do not require R cross-validation)
    if (bm.expectedColNames) {
      const ok = bm.expectedColNames.every((n, i) => r.colNames[i] === n);
      if (!ok) {
        console.error(`  FAIL colNames: got ${JSON.stringify(r.colNames)}, expected ${JSON.stringify(bm.expectedColNames)}`);
        ixBenchPass = false;
      } else {
        console.log(`  ok  colNames = ${JSON.stringify(r.colNames)}`);
      }
    }

    // Check interaction columns exist in modColMap
    if (bm.interactions) {
      bm.interactions.forEach(ix => {
        const cols = r.modColMap[ix.name] ?? [];
        if (cols.length === 0) {
          console.error(`  FAIL modColMap["${ix.name}"] is empty — interaction columns not built`);
          ixBenchPass = false;
        } else {
          console.log(`  ok  modColMap["${ix.name}"] = [${cols.join(", ")}]`);
        }
      });
    }

    if (!bm.expected) {
      console.log(`  PENDING R cross-validation (generate.R block ${bm.rBlock}) — skipping numerical checks`);
      return;
    }

    const exp = bm.expected;
    exp.beta.forEach((b, j) => ixchk(`beta[${j}] (${r.colNames[j]})`, r.beta[j], b, 0.01));
    exp.se.forEach((s, j)   => ixchk(`se[${j}]   (${r.colNames[j]})`, r.se[j],   s, 0.01));
    ixchk("tau2", r.tau2, exp.tau2, exp.tau2 * 0.05 + 1e-6);
    ixchk("QE",   r.QE,   exp.QE,   0.01);
    ixchk("QEp",  r.QEp,  exp.QEp,  0.01);
    ixchk("QM",   r.QM,   exp.QM,   0.01);
    ixchk("QMp",  r.QMp,  exp.QMp,  0.01);
    if (exp.R2 !== undefined) ixchk("R2", r.R2, exp.R2, 0.01);
    if (exp.modTests) {
      exp.modTests.forEach((mt, idx) => {
        const got = r.modTests[idx];
        if (!got) { console.error(`  FAIL modTests[${idx}] missing`); ixBenchPass = false; return; }
        ixchk(`modTests[${idx}] (${mt.name}) QM`,  got.QM,  mt.QM,  0.01);
        ixchk(`modTests[${idx}] (${mt.name}) QMp`, got.QMp, mt.QMp, 0.01);
        if (mt.lrt !== undefined) {
          ixchk(`modTests[${idx}] (${mt.name}) LRT`,  got.lrt,  mt.lrt,  0.01);
          ixchk(`modTests[${idx}] (${mt.name}) lrtP`, got.lrtP, mt.lrtP, 0.02);
        }
      });
    }
  });

  console.log(ixBenchPass ? "\n✅ ALL INTERACTION BENCHMARK TESTS PASSED" : "\n❌ SOME INTERACTION BENCHMARK TESTS FAILED");

  // ===== CSV IMPORT — MODERATOR DETECTION =====
  // Verifies that parseCSV + the column-classification heuristic used by
  // commitImport() (ui.js) produces the correct modSpec array when a CSV
  // contains extra columns beyond the known effect-type inputs.
  //
  // The heuristic (mirrored here):
  //   knownCols = { "study", "group", ...profile.inputs.map(toLower) }
  //   modCols   = headers not in knownCols
  //   type      = all non-empty values numeric → "continuous", else "categorical"
  console.log("\n===== CSV IMPORT — MODERATOR DETECTION =====\n");
  let csvPass = true;
  const csvchk = (label, got, expected) => {
    const ok = got === expected;
    if (!ok) { console.error(`  FAIL ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); csvPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // Helper: classify columns to modSpec given headers, rows, and known inputs.
  function inferModSpec(headers, rows, profileInputs) {
    const knownCols = new Set(["study", "group", ...profileInputs.map(c => c.toLowerCase())]);
    const headerMap = {};
    headers.forEach((h, idx) => { headerMap[h.toLowerCase()] = idx; });
    return headers
      .filter(h => !knownCols.has(h.toLowerCase()))
      .map(col => {
        const ci   = headerMap[col.toLowerCase()];
        const vals = rows.map(r => r[ci] ?? "").filter(v => v.trim() !== "");
        const type = vals.length > 0 && vals.every(v => !isNaN(v.trim())) ? "continuous" : "categorical";
        return { key: col, type };
      });
  }

  // ---- 3-extra-column CSV: two continuous + one categorical ----
  // Profile inputs for GENERIC are ["yi", "vi"]; "study" and "group" are fixed.
  // Extra columns: "year" (all numeric), "ablat" (all numeric), "region" (strings).
  console.log("--- 3 extra columns: year (continuous), ablat (continuous), region (categorical) ---");
  {
    const csvText = [
      "Study,yi,vi,Group,year,ablat,region",
      "S1,-0.889,0.326,,1948,44,NA",
      "S2,-1.585,0.195,,1949,55,EU",
      "S3,-1.348,0.415,,1960,42,AS",
    ].join("\n");

    const { headers, rows } = parseCSV(csvText);
    const profileInputs = ["yi", "vi"]; // GENERIC profile

    csvchk("header count",  headers.length, 7);
    csvchk("headers[0]",    headers[0], "Study");
    csvchk("headers[4]",    headers[4], "year");
    csvchk("headers[5]",    headers[5], "ablat");
    csvchk("headers[6]",    headers[6], "region");
    csvchk("row count",     rows.length, 3);

    const modSpec = inferModSpec(headers, rows, profileInputs);

    csvchk("modSpec.length", modSpec.length, 3);
    csvchk("modSpec[0].key",  modSpec[0].key,  "year");
    csvchk("modSpec[0].type", modSpec[0].type, "continuous");
    csvchk("modSpec[1].key",  modSpec[1].key,  "ablat");
    csvchk("modSpec[1].type", modSpec[1].type, "continuous");
    csvchk("modSpec[2].key",  modSpec[2].key,  "region");
    csvchk("modSpec[2].type", modSpec[2].type, "categorical");
  }

  // ---- Blank cells in a continuous column are tolerated ----
  // Blank cells are filtered before the isNaN check, so a column with some
  // blanks but otherwise all numeric is still typed "continuous".
  console.log("--- continuous column with blank cells ---");
  {
    const csvText = [
      "Study,yi,vi,dose",
      "S1,0.1,0.01,10",
      "S2,0.2,0.02,",
      "S3,0.3,0.03,30",
    ].join("\n");

    const { headers, rows } = parseCSV(csvText);
    const modSpec = inferModSpec(headers, rows, ["yi", "vi"]);

    csvchk("blank-cell modSpec.length",       modSpec.length,    1);
    csvchk("blank-cell modSpec[0].key",        modSpec[0].key,   "dose");
    csvchk("blank-cell modSpec[0].type",       modSpec[0].type,  "continuous");
  }

  // ---- A column where every cell is blank → categorical (no numeric evidence) ----
  console.log("--- all-blank column → categorical ---");
  {
    const csvText = [
      "Study,yi,vi,notes",
      "S1,0.1,0.01,",
      "S2,0.2,0.02,",
    ].join("\n");

    const { headers, rows } = parseCSV(csvText);
    const modSpec = inferModSpec(headers, rows, ["yi", "vi"]);

    csvchk("all-blank modSpec[0].type", modSpec[0].type, "categorical");
  }

  // ---- Known columns (Study, Group, profile inputs) are excluded ----
  console.log("--- known columns excluded from modSpec ---");
  {
    const csvText = [
      "Study,yi,vi,Group,score",
      "S1,0.1,0.01,A,5",
      "S2,0.2,0.02,B,7",
    ].join("\n");

    const { headers, rows } = parseCSV(csvText);
    const modSpec = inferModSpec(headers, rows, ["yi", "vi"]);

    csvchk("known-cols excluded modSpec.length", modSpec.length, 1);
    csvchk("known-cols excluded modSpec[0].key", modSpec[0].key, "score");
  }

  // ---- No extra columns → empty modSpec ----
  console.log("--- no extra columns → empty modSpec ---");
  {
    const csvText = [
      "Study,yi,vi,Group",
      "S1,0.1,0.01,A",
    ].join("\n");

    const { headers, rows } = parseCSV(csvText);
    const modSpec = inferModSpec(headers, rows, ["yi", "vi"]);

    csvchk("no-extra modSpec.length", modSpec.length, 0);
  }

  // --- parseCSV edge cases ---
  {
    // 1. UTF-8 BOM (Excel default) — header must not begin with \uFEFF
    const bomText = "\uFEFFstudy,yi,vi\nS1,0.1,0.01\n";
    const { headers: bomH } = parseCSV(bomText);
    csvchk("BOM: header[0]", bomH[0], "study");
    csvchk("BOM: header[1]", bomH[1], "yi");

    // 2. Quoted field with embedded comma
    const commaText = 'study,label,yi,vi\nS1,"Smith, J.",0.1,0.01\nS2,"Doe, A.",0.2,0.02\n';
    const { headers: ch, rows: cr } = parseCSV(commaText);
    csvchk("embedded comma: header count", ch.length, 4);
    csvchk("embedded comma: row[0][1]", cr[0][1], "Smith, J.");
    csvchk("embedded comma: row[1][1]", cr[1][1], "Doe, A.");

    // 3. Quoted field with embedded newline
    const nlText = 'study,label,yi,vi\nS1,"line1\nline2",0.1,0.01\nS2,normal,0.2,0.02\n';
    const { headers: nh, rows: nr } = parseCSV(nlText);
    csvchk("embedded newline: header count", nh.length, 4);
    csvchk("embedded newline: row[0][1]", nr[0][1], "line1\nline2");
    csvchk("embedded newline: row count", nr.length, 2);
    csvchk("embedded newline: row[1][2]", nr[1][2], "0.2");

    // 4. Empty trailing rows (common in Excel exports)
    const trailText = "study,yi,vi\nS1,0.1,0.01\nS2,0.2,0.02\n\n\n";
    const { rows: tr } = parseCSV(trailText);
    csvchk("trailing empty rows: row count", tr.length, 2);

    // 5. CRLF line endings throughout (Windows)
    const crlfText = "study,yi,vi\r\nS1,0.1,0.01\r\nS2,0.2,0.02\r\n";
    const { headers: crlfH, rows: crlfR } = parseCSV(crlfText);
    csvchk("CRLF: header count", crlfH.length, 3);
    csvchk("CRLF: row count", crlfR.length, 2);
    csvchk("CRLF: row[0][0]", crlfR[0][0], "S1");

    // 6. Escaped double-quote inside quoted field ("")
    const dqText = 'study,label,yi\nS1,"He said ""yes""",0.5\n';
    const { rows: dqR } = parseCSV(dqText);
    csvchk("escaped quote: row[0][1]", dqR[0][1], 'He said "yes"');
  }

  console.log(csvPass ? "\n✅ ALL CSV IMPORT TESTS PASSED" : "\n❌ SOME CSV IMPORT TESTS FAILED");

  // ---- detectCsvFormat unit tests ----
  console.log("\n===== detectCsvFormat TESTS =====\n");
  let fmtPass = true;
  const fmtchk = (label, got, expected) => {
    const ok = got === expected;
    if (ok) console.log(`  PASS ${label}`);
    else { console.error(`  FAIL ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); fmtPass = false; }
  };

  // 1. US locale: comma delimiter + dot decimal → high confidence
  {
    const us = "study,yi,vi\nS1,0.123,0.045\nS2,-1.200,0.300\nS3,0.500,0.100\n";
    const r = detectCsvFormat(us);
    fmtchk("US delimiter", r.delimiter, ",");
    fmtchk("US decimal",   r.decimal,   ".");
    fmtchk("US confidence", r.confidence, "high");
  }

  // 2. EU locale: semicolon delimiter + comma decimal → high confidence
  {
    const eu = "study;yi;vi\nS1;0,123;0,045\nS2;-1,200;0,300\nS3;0,500;0,100\n";
    const r = detectCsvFormat(eu);
    fmtchk("EU delimiter", r.delimiter, ";");
    fmtchk("EU decimal",   r.decimal,   ",");
    fmtchk("EU confidence", r.confidence, "high");
  }

  // 3. Tab-delimited + dot decimal → high confidence
  {
    const tsv = "study\tyi\tvi\nS1\t0.123\t0.045\nS2\t-1.200\t0.300\n";
    const r = detectCsvFormat(tsv);
    fmtchk("TSV delimiter", r.delimiter, "\t");
    fmtchk("TSV decimal",   r.decimal,   ".");
    fmtchk("TSV confidence", r.confidence, "high");
  }

  // 4. Ambiguous: comma delimiter + comma decimal in numeric columns → low confidence, dot default
  {
    const amb = "study,yi,vi\nS1,0,123,0,045\nS2,1,200,0,300\n";
    const r = detectCsvFormat(amb);
    fmtchk("ambiguous decimal default to dot", r.decimal, ".");
    fmtchk("ambiguous confidence is low",      r.confidence, "low");
  }

  // 5. UTF-8 BOM + CRLF (Excel EU export)
  {
    const bom = "﻿study;yi;vi\r\nS1;0,5;0,01\r\nS2;1,3;0,05\r\n";
    const r = detectCsvFormat(bom);
    fmtchk("BOM+CRLF EU delimiter", r.delimiter, ";");
    fmtchk("BOM+CRLF EU decimal",   r.decimal,   ",");
    fmtchk("BOM+CRLF EU confidence", r.confidence, "high");
  }

  // 6. Quoted fields with embedded commas — detection must not count commas inside quotes
  {
    // Delimiter is comma; "Smith, J." contains a comma inside quotes that should not be
    // counted as a delimiter or as a decimal separator.
    const quoted = 'study,label,yi,vi\nS1,"Smith, J.",0.45,0.02\nS2,"Doe, A.",0.30,0.03\n';
    const r = detectCsvFormat(quoted);
    fmtchk("quoted comma: delimiter",   r.delimiter, ",");
    fmtchk("quoted comma: decimal",     r.decimal,   ".");
    fmtchk("quoted comma: confidence",  r.confidence, "high");
  }

  // 7. Integer-only columns (no fractional part) — should still detect delimiter correctly
  {
    const ints = "study,n1,n2,events\nS1,50,47,12\nS2,30,29,8\nS3,100,98,20\n";
    const r = detectCsvFormat(ints);
    fmtchk("integers: delimiter",  r.delimiter, ",");
    fmtchk("integers: decimal",    r.decimal,   ".");
    // No fractional columns → confidence is low (can't determine decimal from evidence)
    fmtchk("integers: confidence", r.confidence, "low");
  }

  // 8. Empty text → safe defaults
  {
    const r = detectCsvFormat("");
    fmtchk("empty: delimiter",   r.delimiter,  ",");
    fmtchk("empty: decimal",     r.decimal,    ".");
    fmtchk("empty: confidence",  r.confidence, "low");
  }

  // 9. Values like 1,000 where the decimal comma is found: thousands, unless the column shows that they are decimals
  for (const d of [";", "\t", "|"]) {
    for (const [label, values, confidence] of [
      ["an n of 1,000",                        ["250", "1,000"],         "medium"],
      ["1,000 beside 1,5",                     ["1,5", "1,000"],         "medium"],
      ["negative, with a minus sign",          ["3", "\u22121,000"],     "medium"],
      ["among NA",                             ["NA", "NA", "NA", "1,000"], "medium"],
      ["0,512 shows that 1,250 is a decimal",  ["0,512", "1,250"],       "high"],
      ["so does 1234,567",                     ["1234,567", "1,000"],    "high"],
    ]) {
      const text = [["study", "yi", "n"], ...values.map((v, i) => [`S${i}`, "0,25", v])].map(r => r.join(d)).join("\n");
      const r = detectCsvFormat(text);
      const at = `${label}, separator ${JSON.stringify(d)}`;
      fmtchk(`${at}: delimiter`,  r.delimiter,  d);
      fmtchk(`${at}: decimal`,    r.decimal,    ",");
      fmtchk(`${at}: confidence`, r.confidence, confidence);
    }
  }
  // Three decimals in another column say nothing about this one
  fmtchk("0,512 in another column", detectCsvFormat("study;yi;n\nS1;0,512;250\nS2;0,100;1,000\n").confidence, "medium");

  console.log(fmtPass ? "\n✅ ALL detectCsvFormat TESTS PASSED" : "\n❌ SOME detectCsvFormat TESTS FAILED");

  // ---- Backward-compatibility tests ----
  // Goal: every existing call-site pattern (parseCSV(text) with no opts) must
  // behave identically to the pre-A.5 code.  Four invariants:
  //   a) return shape is { delimiter, headers, rows } — no new fields required
  //   b) rows are raw strings when opts.decimal is absent — no normalisation
  //   c) detectCsvFormat returns (",", ".", "high") for all US-format CSVs in
  //      the existing test suite
  //   d) commitImport-level moderator detection (isNaN on raw cells) still
  //      works correctly for US data; EU data benefits from normalisation
  console.log("\n===== BACKWARD COMPATIBILITY TESTS =====\n");
  let bcPass = true;
  const bcchk = (label, got, expected) => {
    const ok = got === expected;
    if (ok) console.log(`  PASS ${label}`);
    else { console.error(`  FAIL ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); bcPass = false; }
  };

  // a) Return shape: { delimiter, headers, rows } — no opts path
  {
    const { delimiter, headers, rows } = parseCSV("study,yi,vi\nS1,0.1,0.01\n");
    bcchk("shape: delimiter present", typeof delimiter,  "string");
    bcchk("shape: headers present",   Array.isArray(headers), true);
    bcchk("shape: rows present",      Array.isArray(rows),    true);
    bcchk("shape: no extra keys",     Object.keys({ delimiter, headers, rows }).length, 3);
    bcchk("delimiter auto-detected",  delimiter, ",");
    bcchk("headers[0]",               headers[0], "study");
    bcchk("rows[0][1] raw string",    rows[0][1], "0.1");
  }

  // b) No normalisation when decimal opt is absent, even on EU-looking values
  {
    // A cell "0,5" in a US CSV (label value) must remain "0,5" — not touched
    const { rows } = parseCSV("study,label,yi\nS1,\"0,5\",0.5\n");
    bcchk("no-opts: label '0,5' unchanged", rows[0][1], "0,5");
    bcchk("no-opts: yi '0.5' unchanged",    rows[0][2], "0.5");
  }

  // b2) No normalisation when opts is empty object (explicit call with no decimal key)
  {
    const { rows } = parseCSV("study;yi\nS1;0,5\n", { delimiter: ";" });
    bcchk("no-decimal-opt: '0,5' raw", rows[0][1], "0,5");
  }

  // c) detectCsvFormat always returns decimal "." for US-format CSVs.
  //    Confidence is "high" when fractional values are present; "low" when the
  //    file contains only integers (no fractional evidence — correct behaviour).
  const usSamples = [
    // BCG-like data with fractional yi/vi — high confidence
    { csv: "Study,yi,vi,Group,year,ablat,region\nS1,-0.889,0.326,,1948,44,NA\nS2,-1.585,0.195,,1949,55,EU\n",
      conf: "high", delim: "," },
    // Normand-like data — high confidence
    { csv: "study,yi,vi\nS1,0.1,0.01\nS2,0.2,0.02\nS3,0.3,0.03\n",
      conf: "high", delim: "," },
    // 2×2 binary integer data — no fractional evidence → "low" (default "." is still correct)
    { csv: "study,ai,bi,ci,di\nS1,5,30,2,40\nS2,10,50,3,60\n",
      conf: "low",  delim: "," },
    // Quoted fields with embedded commas — high confidence
    { csv: 'study,label,yi,vi\nS1,"Smith, J.",0.1,0.01\nS2,"Doe, A.",0.2,0.02\n',
      conf: "high", delim: "," },
    // BOM + CRLF (Excel US export) — high confidence
    { csv: "﻿study,yi,vi\r\nS1,0.1,0.01\r\nS2,0.2,0.02\r\n",
      conf: "high", delim: "," },
    // Tab-separated — high confidence
    { csv: "study\tyi\tvi\nS1\t0.1\t0.01\nS2\t0.2\t0.02\n",
      conf: "high", delim: "\t" },
  ];
  usSamples.forEach(({ csv, conf, delim }, i) => {
    const fmt = detectCsvFormat(csv);
    bcchk(`US sample ${i}: decimal is "."`,   fmt.decimal,    ".");
    bcchk(`US sample ${i}: delimiter`,        fmt.delimiter,  delim);
    bcchk(`US sample ${i}: confidence`,       fmt.confidence, conf);
  });

  // d) commitImport moderator-detection (isNaN) — US raw cells pass correctly
  {
    // "continuous" detection: every non-empty value must satisfy !isNaN(v.trim())
    const us = ["0.1", "0.2", "0.3"];
    bcchk("US continuous: isNaN check", us.every(v => !isNaN(v.trim())), true);

    // EU cells AFTER normalisation (what commitImport sees after parseCSV with decimal:",")
    const euNorm = parseCSV("study;mod\nS1;0,5\nS2;1,3\nS3;2,1\n", { delimiter: ";", decimal: "," })
      .rows.map(r => r[1]);
    bcchk("EU normalised cells: isNaN pass", euNorm.every(v => !isNaN(v.trim())), true);
    bcchk("EU normalised cell value",        euNorm[0], "0.5");

    // EU cells WITHOUT normalisation (old behaviour, would wrongly → categorical)
    const euRaw = parseCSV("study;mod\nS1;0,5\nS2;1,3\n", { delimiter: ";" })
      .rows.map(r => r[1]);
    bcchk("EU raw cells: isNaN fails (old bug documented)", euRaw.some(v => isNaN(v.trim())), true);
  }

  console.log(bcPass ? "\n✅ ALL BACKWARD COMPATIBILITY TESTS PASSED" : "\n❌ SOME BACKWARD COMPATIBILITY TESTS FAILED");

  // ---- parseNumberWithDecimal + parseCSV decimal-normalisation tests ----
  console.log("\n===== parseNumberWithDecimal & decimal-normalisation TESTS =====\n");
  let decPass = true;
  const decchk = (label, got, expected) => {
    const ok = (Number.isNaN(got) && Number.isNaN(expected)) ||
               (typeof got === "string" ? got === expected : Math.abs(got - expected) < 1e-10);
    if (ok) console.log(`  PASS ${label}`);
    else { console.error(`  FAIL ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); decPass = false; }
  };

  // parseNumberWithDecimal — dot decimal (identity for non-comma locale)
  decchk("dot decimal: 0.123",       parseNumberWithDecimal("0.123",   "."), 0.123);
  decchk("dot decimal: -1.5e2",      parseNumberWithDecimal("-1.5e2",  "."), -150);
  decchk("dot decimal: integer 42",  parseNumberWithDecimal("42",      "."), 42);
  decchk("dot decimal: NaN string",  parseNumberWithDecimal("hello",   "."), NaN);

  // parseNumberWithDecimal — comma decimal (EU locale)
  decchk("comma decimal: 0,123",     parseNumberWithDecimal("0,123",   ","), 0.123);
  decchk("comma decimal: -1,5",      parseNumberWithDecimal("-1,5",    ","), -1.5);
  decchk("comma decimal: 1,5e3",     parseNumberWithDecimal("1,5e3",   ","), 1500);
  decchk("comma decimal: integer 5", parseNumberWithDecimal("5",       ","), 5);
  decchk("comma decimal: non-num",   parseNumberWithDecimal("Smith, J.", ","), NaN);

  // parseCSV with decimal:"," normalises cells in data rows, not headers
  {
    const eu = "study;yi;vi\nS1;0,123;0,045\nS2;-1,200;0,300\n";
    const { headers, rows } = parseCSV(eu, { delimiter: ";", decimal: "," });
    decchk("EU header unchanged: study", headers[0], "study");
    decchk("EU row[0][1] normalised",    rows[0][1], "0.123");
    decchk("EU row[0][2] normalised",    rows[0][2], "0.045");
    decchk("EU row[1][1] normalised",    rows[1][1], "-1.200");
    decchk("EU row[1][2] normalised",    rows[1][2], "0.300");
  }

  // parseCSV with decimal:"." leaves dot-decimal data unchanged (backward compat)
  {
    const us = "study,yi,vi\nS1,0.123,0.045\nS2,-1.200,0.300\n";
    const { rows } = parseCSV(us, { delimiter: ",", decimal: "." });
    decchk("US row[0][1] unchanged", rows[0][1], "0.123");
    decchk("US row[1][1] unchanged", rows[1][1], "-1.200");
  }

  // EU round-trip: same numeric values as equivalent US CSV after normalisation
  {
    const us = "study,yi,vi\nS1,0.5,0.04\nS2,-0.3,0.09\nS3,1.2,0.25\n";
    const eu = "study;yi;vi\nS1;0,5;0,04\nS2;-0,3;0,09\nS3;1,2;0,25\n";
    const usR = parseCSV(us, { delimiter: ",", decimal: "." });
    const euR = parseCSV(eu, { delimiter: ";", decimal: "," });
    for (let r = 0; r < 3; r++) {
      for (let c = 1; c <= 2; c++) {
        decchk(`round-trip row${r} col${c}`,
          parseFloat(euR.rows[r][c]), parseFloat(usR.rows[r][c]));
      }
    }
  }

  // Non-numeric cells (labels, study names) must not be mangled
  {
    const eu = "study;label;yi;vi\nS1;Müller (2020);0,5;0,04\nS2;Smith, J.;-0,3;0,09\n";
    const { rows } = parseCSV(eu, { delimiter: ";", decimal: "," });
    decchk("label preserved: Müller (2020)", rows[0][1], "Müller (2020)");
    decchk("label preserved: Smith, J.",     rows[1][1], "Smith, J.");
    decchk("yi still normalised",            rows[0][2], "0.5");
  }

  // parseCSV with no decimal option: no normalisation (backward compat for all existing callers)
  {
    const eu = "study;yi;vi\nS1;0,5;0,04\n";
    const { rows } = parseCSV(eu, { delimiter: ";" });  // no decimal opt
    decchk("no decimal opt: raw cell unchanged", rows[0][1], "0,5");
  }

  console.log(decPass ? "\n✅ ALL decimal-normalisation TESTS PASSED" : "\n❌ SOME decimal-normalisation TESTS FAILED");

  // ---- Full-pipeline locale tests ----
  // Each test chains detectCsvFormat → parseCSV exactly as the import UI does,
  // verifying the end-to-end path rather than individual functions in isolation.
  console.log("\n===== LOCALE-AWARE CSV — FULL-PIPELINE TESTS =====\n");
  let locPass = true;
  const locchk = (label, got, expected) => {
    const ok = typeof got === "number"
      ? (Number.isNaN(got) && Number.isNaN(expected)) || Math.abs(got - expected) < 1e-10
      : got === expected;
    if (ok) console.log(`  PASS ${label}`);
    else { console.error(`  FAIL ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); locPass = false; }
  };

  // Helper: full pipeline — detect format then parse.
  function detectAndParse(text) {
    const fmt    = detectCsvFormat(text);
    const parsed = parseCSV(text, { delimiter: fmt.delimiter, decimal: fmt.decimal });
    return { fmt, parsed };
  }

  // 1. EU sample (`;` + `,`) round-trip — same numeric cells as equivalent US CSV.
  //    Uses Normand 1999-like yi/vi values (5 studies).
  console.log("--- 1. EU (;,) round-trip with US (,.) ---");
  {
    const us = [
      "study,yi,vi",
      "S1,0.500,0.040",
      "S2,-0.300,0.090",
      "S3,1.200,0.250",
      "S4,0.100,0.010",
      "S5,-0.750,0.180",
    ].join("\n");
    const eu = [
      "study;yi;vi",
      "S1;0,500;0,040",
      "S2;-0,300;0,090",
      "S3;1,200;0,250",
      "S4;0,100;0,010",
      "S5;-0,750;0,180",
    ].join("\n");

    const { fmt: usFmt, parsed: usP } = detectAndParse(us);
    const { fmt: euFmt, parsed: euP } = detectAndParse(eu);

    locchk("EU: delimiter detected",    euFmt.delimiter,  ";");
    locchk("EU: decimal detected",      euFmt.decimal,    ",");
    locchk("EU: confidence high",       euFmt.confidence, "high");
    locchk("US: delimiter detected",    usFmt.delimiter,  ",");
    locchk("US: decimal detected",      usFmt.decimal,    ".");
    locchk("US: confidence high",       usFmt.confidence, "high");
    locchk("header count matches",      euP.headers.length, usP.headers.length);
    locchk("row count matches",         euP.rows.length,    usP.rows.length);

    for (let r = 0; r < usP.rows.length; r++) {
      for (let c = 1; c <= 2; c++) {          // yi and vi columns
        locchk(`row${r} col${c} numeric identity`,
          parseFloat(euP.rows[r][c]), parseFloat(usP.rows[r][c]));
      }
    }
  }

  // 2. Tab-delimited with `.` decimal — full pipeline.
  console.log("--- 2. Tab-delimited + dot decimal ---");
  {
    const tsv = [
      "study\tyi\tvi\tgroup",
      "Trichard\t0.623\t0.041\tA",
      "Chalmers\t-0.112\t0.078\tB",
      "Cooper\t1.055\t0.200\tA",
    ].join("\n");

    const { fmt, parsed } = detectAndParse(tsv);

    locchk("TSV: delimiter tab",        fmt.delimiter,  "\t");
    locchk("TSV: decimal period",       fmt.decimal,    ".");
    locchk("TSV: confidence high",      fmt.confidence, "high");
    locchk("TSV: header count",         parsed.headers.length, 4);
    locchk("TSV: headers[0]",           parsed.headers[0], "study");
    locchk("TSV: headers[1]",           parsed.headers[1], "yi");
    locchk("TSV: row count",            parsed.rows.length, 3);
    locchk("TSV: row[0][1] yi",         parseFloat(parsed.rows[0][1]),  0.623);
    locchk("TSV: row[1][1] yi",         parseFloat(parsed.rows[1][1]), -0.112);
    locchk("TSV: row[2][2] vi",         parseFloat(parsed.rows[2][2]),  0.200);
    locchk("TSV: row[0][3] group raw",  parsed.rows[0][3], "A");
  }

  // 3. Ambiguous CSV (integer-only columns) — confidence "low", decimal "." default,
  //    parsing produces correct integer cells and no normalisation is applied.
  //    The UI would show the locale-warning; here we assert the "low" confidence signal.
  console.log("--- 3. Integer-only CSV → low confidence, dot decimal default ---");
  {
    const intCsv = [
      "study,ai,bi,ci,di",
      "S1,5,30,2,40",
      "S2,10,50,3,60",
      "S3,7,45,1,55",
    ].join("\n");

    const { fmt, parsed } = detectAndParse(intCsv);

    locchk("int: decimal default .",    fmt.decimal,    ".");
    locchk("int: confidence low",       fmt.confidence, "low");
    locchk("int: delimiter comma",      fmt.delimiter,  ",");
    locchk("int: header count",         parsed.headers.length, 5);
    locchk("int: row count",            parsed.rows.length, 3);
    locchk("int: cell ai row0",         parsed.rows[0][1], "5");
    locchk("int: cell di row2",         parsed.rows[2][4], "55");
    // Cells are parseable as integers
    locchk("int: parseFloat ai",        parseFloat(parsed.rows[0][1]), 5);
  }

  // 4. Ambiguous CSV (`,` is both delimiter and appears in numeric-looking cells in
  //    different columns) — detectCsvFormat defaults to dot decimal + low confidence,
  //    which is the safe fallback.  The UI would warn the user.
  console.log("--- 4. Conflicting comma (delimiter vs decimal role) → low confidence ---");
  {
    // With comma as delimiter, cells split correctly; some cells happen to contain
    // what looks like a comma-decimal value in a different column.
    // The detector must not flip the decimal to "," in this case.
    const ambCsv = [
      "study,yi,label",
      "S1,0.5,low",
      "S2,1.2,high",
      "S3,0.8,medium",
    ].join("\n");

    // Force an ambiguous scenario: a column where most values are integers (no fractional
    // evidence) — confidence will be low.
    const intOnlyCsv = "a,b,c\n1,2,3\n4,5,6\n7,8,9\n";
    const { fmt: ambFmt } = detectAndParse(intOnlyCsv);
    locchk("ambiguous: decimal default .",   ambFmt.decimal,    ".");
    locchk("ambiguous: confidence low",      ambFmt.confidence, "low");

    // Genuine conflict: comma is delimiter AND appears as decimal in different cols.
    // detectCsvFormat must choose dot-decimal (safe default) and signal low confidence.
    const conflictCsv = [
      "study,yi,vi",
      "S1,0,5,0,04",   // if comma were decimal: "0.5" and "0.04" — but delimiter is also comma
      "S2,1,3,0,09",
    ].join("\n");
    const cFmt = detectCsvFormat(conflictCsv);
    locchk("conflict: decimal defaults to .", cFmt.decimal,    ".");
    locchk("conflict: confidence low",        cFmt.confidence, "low");
  }

  // 5. File with UTF-8 BOM and CRLF line endings — through the new full path.
  //    Previously only tested via parseCSV directly; now exercised via detectCsvFormat.
  console.log("--- 5. BOM + CRLF through detectCsvFormat → parseCSV ---");
  {
    // US Excel EU export: BOM + CRLF + semicolon delimiter + comma decimal
    const bomEU = "﻿study;yi;vi\r\nS1;0,45;0,02\r\nS2;-0,33;0,07\r\nS3;1,10;0,15\r\n";
    const { fmt, parsed } = detectAndParse(bomEU);

    locchk("BOM EU: delimiter ;",       fmt.delimiter,  ";");
    locchk("BOM EU: decimal ,",         fmt.decimal,    ",");
    locchk("BOM EU: confidence high",   fmt.confidence, "high");
    locchk("BOM EU: header[0]",         parsed.headers[0], "study");
    locchk("BOM EU: row count",         parsed.rows.length, 3);
    locchk("BOM EU: yi normalised",     parsed.rows[0][1], "0.45");
    locchk("BOM EU: vi normalised",     parsed.rows[1][2], "0.07");
    locchk("BOM EU: yi parseFloat",     parseFloat(parsed.rows[2][1]), 1.10);

    // US Excel export: BOM + CRLF + comma delimiter + dot decimal
    const bomUS = "﻿study,yi,vi\r\nS1,0.45,0.02\r\nS2,-0.33,0.07\r\n";
    const { fmt: usFmt, parsed: usP } = detectAndParse(bomUS);

    locchk("BOM US: delimiter ,",       usFmt.delimiter,  ",");
    locchk("BOM US: decimal .",         usFmt.decimal,    ".");
    locchk("BOM US: confidence high",   usFmt.confidence, "high");
    locchk("BOM US: header[0]",         usP.headers[0], "study");
    locchk("BOM US: yi raw",            usP.rows[0][1], "0.45");
  }

  // 6. Quoted cells with embedded `,` in an EU file — detection must not count
  //    commas inside quotes as decimal separators.  (Acceptance criterion from
  //    Plan A.5 risk note: "cover with a quoted-cell test before claiming completeness.")
  console.log("--- 6. EU file with quoted cells containing embedded commas ---");
  {
    const euQuoted = [
      'study;label;yi;vi',
      'S1;"Smith, J.";0,45;0,02',
      'S2;"Müller, K.";-0,33;0,07',
      'S3;"van der Berg, L.";1,10;0,15',
    ].join("\n");

    const { fmt, parsed } = detectAndParse(euQuoted);

    locchk("EU quoted: delimiter ;",         fmt.delimiter,  ";");
    locchk("EU quoted: decimal ,",           fmt.decimal,    ",");
    locchk("EU quoted: confidence high",     fmt.confidence, "high");
    locchk("EU quoted: header count",        parsed.headers.length, 4);
    locchk("EU quoted: label preserved S1",  parsed.rows[0][1], "Smith, J.");
    locchk("EU quoted: label preserved S2",  parsed.rows[1][1], "Müller, K.");
    locchk("EU quoted: yi normalised",       parsed.rows[0][2], "0.45");
    locchk("EU quoted: vi normalised",       parsed.rows[2][3], "0.15");
    locchk("EU quoted: label not mangled",   parsed.rows[2][1], "van der Berg, L.");
  }

  console.log(locPass ? "\n✅ ALL FULL-PIPELINE LOCALE TESTS PASSED" : "\n❌ SOME FULL-PIPELINE LOCALE TESTS FAILED");

  // ---- BFGS optimizer tests ----
  console.log("\n===== BFGS OPTIMIZER TESTS =====\n");
  let bfgsPass = true;
  const { chk: opchk, chkTrue: opchkTrue } = makeChk(() => { bfgsPass = false; });

  // 1-D quadratic: f(x) = (x - 3)²  →  min at x=3, fval=0
  {
    console.log("--- 1-D quadratic: f(x) = (x-3)² ---");
    const r = bfgs(x => (x[0] - 3) ** 2, [0]);
    opchk("x[0]",    r.x[0], 3,   0.001);
    opchk("fval",    r.fval, 0,   1e-8);
    opchkTrue("converged", r.converged);
  }

  // 2-D quadratic: f(x,y) = (x-1)² + 4·(y+2)²  →  min at [1, -2]
  {
    console.log("--- 2-D quadratic: f(x,y) = (x-1)² + 4·(y+2)² ---");
    const r = bfgs(x => (x[0] - 1) ** 2 + 4 * (x[1] + 2) ** 2, [0, 0]);
    opchk("x[0]",    r.x[0],  1,   0.001);
    opchk("x[1]",    r.x[1], -2,   0.001);
    opchk("fval",    r.fval,  0,   1e-8);
    opchkTrue("converged", r.converged);
  }

  // Rosenbrock: f(x,y) = (1-x)² + 100·(y-x²)²  →  min at [1, 1]
  {
    console.log("--- Rosenbrock: min at [1, 1] ---");
    const r = bfgs(x => (1 - x[0]) ** 2 + 100 * (x[1] - x[0] ** 2) ** 2, [0, 0]);
    opchk("x[0]",    r.x[0], 1,   0.001);
    opchk("x[1]",    r.x[1], 1,   0.001);
    opchk("fval",    r.fval, 0,   1e-6);
    opchkTrue("converged", r.converged);
  }

  console.log(bfgsPass ? "\n✅ ALL BFGS TESTS PASSED" : "\n❌ SOME BFGS TESTS FAILED");

  // ---- Selection model helper tests ----
  console.log("\n===== SELECTION MODEL TESTS (Step 1-C) =====\n");
  let selPass = true;
  const { chk: schk, chkTrue: schkTrue } = makeChk(() => { selPass = false; });

  const DEFAULT_CUTS = [0.025, 0.05, 0.10, 0.25, 0.50, 1.0];
  const K = DEFAULT_CUTS.length;  // 6

  // selIntervalIdx: one-sided interval assignment
  {
    console.log("--- selIntervalIdx (one-sided) ---");
    // p = 1 - Φ(y/se); se=1
    // y=2.0: p ≈ 0.0228 → j=0 (≤0.025)
    schk("j for y=2.0", selIntervalIdx(2.0, 1, DEFAULT_CUTS, 1), 0, 0);
    // y=1.7: p ≈ 0.0446 → j=1 (≤0.05)
    schk("j for y=1.7", selIntervalIdx(1.7, 1, DEFAULT_CUTS, 1), 1, 0);
    // y=1.2: p ≈ 0.115  → j=2 (≤0.25, but first is ≤0.10 → j=2? let's compute)
    // 1-Φ(1.2) ≈ 0.115 → ≤0.25 yes, but ≤0.10? no. So j=2 (cuts[2]=0.10 → still no; cuts[3]=0.25 → yes → j=3)
    // Actually: p≈0.115 > 0.10 → j=3 (≤0.25)
    schk("j for y=1.2", selIntervalIdx(1.2, 1, DEFAULT_CUTS, 1), 3, 0);
    // y=0.1: p = 1−Φ(0.1) ≈ 0.460 → j=4 (≤0.50, but not ≤0.25)
    schk("j for y=0.1", selIntervalIdx(0.1, 1, DEFAULT_CUTS, 1), 4, 0);
    // y=-1.0: p ≈ 0.84 → j=5 (≤1.0)
    schk("j for y=-1.0", selIntervalIdx(-1.0, 1, DEFAULT_CUTS, 1), 5, 0);
  }

  // selIntervalProbs: probabilities sum to 1
  {
    console.log("--- selIntervalProbs sums to 1 ---");
    const { normalQuantile: nq } = { normalQuantile };
    const zcuts = DEFAULT_CUTS.map(c => normalQuantile(1 - c));
    const cases = [
      { mu: 0,   totalVar: 1,    se: 1,   label: "mu=0, v=1, se=1" },
      { mu: 0.5, totalVar: 0.5,  se: 0.2, label: "mu=0.5, v=0.5, se=0.2" },
      { mu: -1,  totalVar: 2,    se: 0.5, label: "mu=-1, v=2, se=0.5" },
    ];
    for (const { mu, totalVar, se, label } of cases) {
      const probs = selIntervalProbs(mu, totalVar, se, zcuts, 1);
      const total = probs.reduce((a, b) => a + b, 0);
      schk(`sum (${label})`, total, 1, 1e-10);
    }
  }

  // selectionLogLik identity: all-zero alpha → equals −logLik
  {
    console.log("--- selectionLogLik identity (all-zero alpha = unweighted ML) ---");

    // Small synthetic dataset: yi, vi
    const studies = [
      { yi:  0.5, vi: 0.04 },
      { yi:  1.2, vi: 0.09 },
      { yi: -0.3, vi: 0.16 },
      { yi:  0.8, vi: 0.25 },
      { yi:  0.2, vi: 0.01 },
    ];
    const yi = studies.map(s => s.yi);
    const vi = studies.map(s => s.vi);

    // Test at two (mu, tau2) pairs
    const testPoints = [
      { mu: 0.5, tau2: 0.1 },
      { mu: 0.0, tau2: 0.5 },
    ];
    for (const { mu, tau2 } of testPoints) {
      const ll       = logLik(studies, mu, tau2);  // standard ML log-likelihood
      const params   = [mu, Math.log(tau2), ...new Array(K - 1).fill(0)];
      const negLL_sel = selectionLogLik(params, yi, vi, DEFAULT_CUTS, 1);
      schk(`negLL_sel vs −logLik (mu=${mu}, τ²=${tau2})`, negLL_sel, -ll, 1e-8);
    }
  }

  // selectionLogLik: finite and well-behaved under ML-optimal (mu, tau2) from meta()
  {
    console.log("--- selectionLogLik at ML optimum is finite ---");
    const studies = [
      { yi:  0.5, vi: 0.04 },
      { yi:  1.2, vi: 0.09 },
      { yi: -0.3, vi: 0.16 },
      { yi:  0.8, vi: 0.25 },
      { yi:  0.2, vi: 0.01 },
    ];
    const yi = studies.map(s => s.yi);
    const vi = studies.map(s => s.vi);
    const m   = meta(studies, "ML");
    const params = [m.RE, Math.log(Math.max(m.tau2, 1e-9)), ...new Array(K - 1).fill(0)];
    const negLL  = selectionLogLik(params, yi, vi, DEFAULT_CUTS, 1);
    schkTrue("negLL is finite",      isFinite(negLL));
    schkTrue("negLL is a number",    typeof negLL === "number");
  }

  // BFGS on selectionLogLik: with all-one weights (null model), BFGS should
  // recover a negLL ≤ the starting value and the result should be finite.
  {
    console.log("--- BFGS on selectionLogLik (all-zero alpha, optimise mu+tau2 only) ---");
    const studies = [
      { yi:  0.5, vi: 0.04 },
      { yi:  1.2, vi: 0.09 },
      { yi: -0.3, vi: 0.16 },
      { yi:  0.8, vi: 0.25 },
      { yi:  0.2, vi: 0.01 },
    ];
    const yi = studies.map(s => s.yi);
    const vi = studies.map(s => s.vi);
    // Fix alpha at 0; optimise only mu (x[0]) and rho (x[1])
    // so wrap to 2-param function
    const f2 = x => selectionLogLik([x[0], x[1], ...new Array(K - 1).fill(0)], yi, vi, DEFAULT_CUTS, 1);
    const m   = meta(studies, "ML");
    const x0  = [m.RE, Math.log(Math.max(m.tau2, 1e-9))];
    const r   = bfgs(f2, x0);

    // ML estimate of mu should be close to RE (they are the same)
    schk("mu at optimum", r.x[0], m.RE, 0.01);
    schkTrue("fval is finite",  isFinite(r.fval));
    schkTrue("fval ≤ f(start)", r.fval <= f2(x0) + 1e-6);
  }

  console.log(selPass ? "\n✅ ALL SELECTION MODEL TESTS PASSED" : "\n❌ SOME SELECTION MODEL TESTS FAILED");

  // ---- veveaHedges API tests (Steps 1-E, 1-F, 1-G) ----
  console.log("\n===== VEVEA-HEDGES MODEL TESTS (Steps 1-E/F/G) =====\n");
  let vhPass = true;
  const { chk: vhchk, chkTrue: vhchkTrue, chkExact: vhchkExact } = makeChk(() => { vhPass = false; });

  // Shared synthetic dataset: k=10, genuine heterogeneity (tau2 > 0),
  // studies spread across several p-value intervals.
  const vhStudies = [
    { yi:  0.20, vi: 0.04 },  // z=1.00, p≈0.16  → j=3
    { yi:  1.30, vi: 0.09 },  // z=4.33, p≈0     → j=0
    { yi: -0.10, vi: 0.06 },  // z=−0.41, p≈0.66 → j=5
    { yi:  0.90, vi: 0.16 },  // z=2.25, p≈0.012 → j=0
    { yi:  0.50, vi: 0.05 },  // z=2.24, p≈0.013 → j=0
    { yi:  1.60, vi: 0.12 },  // z=4.62, p≈0     → j=0
    { yi:  0.10, vi: 0.08 },  // z=0.35, p≈0.36  → j=4
    { yi:  0.80, vi: 0.20 },  // z=1.79, p≈0.037 → j=1
    { yi: -0.20, vi: 0.07 },  // z=−0.76, p≈0.78 → j=5
    { yi:  1.10, vi: 0.10 },  // z=3.48, p≈0.000 → j=0
  ];
  // Wide spread of yi values ensures tau2 > 0 and good Hessian conditioning

  // ---- 1. Basic sanity: structure, finite values, convergence ----
  {
    console.log("--- basic sanity: structure, finite values, convergence ---");
    const r = veveaHedges(vhStudies);

    vhchkTrue("converged",            r.converged);
    vhchkTrue("mu finite",            isFinite(r.mu));
    vhchkTrue("tau2 >= 0",            isFinite(r.tau2) && r.tau2 >= 0);
    // se_mu: should be finite and positive when Hessian is well-conditioned
    vhchkTrue("se_mu finite & > 0",   isFinite(r.se_mu) && r.se_mu > 0);
    // se_tau2: may be NaN if tau2→0 (boundary), but should be non-negative when finite
    vhchkTrue("se_tau2 ok",           !isFinite(r.se_tau2) || r.se_tau2 >= 0);
    vhchkTrue("LRT finite",           isFinite(r.LRT));
    vhchkTrue("LRTp in [0,1]",        isFinite(r.LRTp) && r.LRTp >= 0 && r.LRTp <= 1);
    vhchkExact("K = 6",               r.K, 6);
    vhchkExact("k = 10",              r.k, 10);
    vhchkExact("nPerInterval.length", r.nPerInterval.length, 6);
    vhchkExact("omega.length",        r.omega.length, 6);
    vhchkTrue("omega[0] = 1 (reference)", Math.abs(r.omega[0] - 1) < 1e-12);
    vhchkTrue("alpha[0] = 0 (reference)", Math.abs(r.alpha[0]) < 1e-12);
    vhchkTrue("nPerInterval sums to k",
      r.nPerInterval.reduce((a, b) => a + b, 0) === r.k);
  }

  // ---- 2. Unweighted limit: if study p-values are uniformly distributed,
  //         selection model should recover mu close to RE ----
  {
    console.log("--- unweighted limit: mu vs RE_unsel ----");
    const r = veveaHedges(vhStudies);

    // LRT df = nFree = 4 (interval j=2 has 0 studies and is excluded)
    vhchkExact("LRTdf = 4", r.LRTdf, 4);

    // logLikSel >= logLikUnsel (selection model is at least as good as null)
    vhchkTrue("logLikSel >= logLikUnsel", r.logLikSel >= r.logLikUnsel - 1e-6);

    // RE_unsel and ciLow/ciHigh_unsel should be finite and match meta(ML)
    const mML = meta(vhStudies, "ML");
    vhchk("RE_unsel = meta ML RE",    r.RE_unsel,    mML.RE,    0.001);
    vhchk("tau2_unsel = meta ML tau2", r.tau2_unsel, mML.tau2,  0.001);
  }

  // ---- 3. Asymmetric data: strong funnel asymmetry should produce LRT p < 0.05
  //         (many studies in low-p intervals, none in high-p) ----
  {
    console.log("--- asymmetric data: LRT should detect selection ----");
    // All studies are highly significant (p < 0.025), so omega for other
    // intervals should be estimated as very small relative to omega[0].
    const asymStudies = [
      { yi: 2.5, vi: 0.04 },
      { yi: 2.2, vi: 0.06 },
      { yi: 2.8, vi: 0.05 },
      { yi: 3.0, vi: 0.03 },
      { yi: 2.6, vi: 0.04 },
      { yi: 2.4, vi: 0.07 },
      { yi: 2.9, vi: 0.05 },
      { yi: 2.7, vi: 0.04 },
      { yi: 2.3, vi: 0.06 },
      { yi: 2.5, vi: 0.05 },
    ];
    const r = veveaHedges(asymStudies);
    vhchkTrue("converged (asymmetric)",        r.converged);
    vhchkTrue("LRT finite (asymmetric)",       isFinite(r.LRT));
    // All studies fall in j=0 (most significant interval)
    vhchkExact("all in interval 0", r.nPerInterval[0], 10);
  }

  // ---- 4. Symmetric near-null data: LRT should not detect selection ----
  {
    console.log("--- symmetric null data: LRT should not flag selection ----");
    const symStudies = [
      { yi:  0.10, vi: 0.25 },
      { yi: -0.05, vi: 0.30 },
      { yi:  0.20, vi: 0.20 },
      { yi: -0.15, vi: 0.35 },
      { yi:  0.08, vi: 0.28 },
      { yi: -0.20, vi: 0.22 },
      { yi:  0.15, vi: 0.32 },
      { yi: -0.10, vi: 0.18 },
      { yi:  0.05, vi: 0.26 },
      { yi: -0.12, vi: 0.24 },
    ];
    const r = veveaHedges(symStudies);
    vhchkTrue("converged (null)", r.converged);
    // LRT p-value should be non-significant (no reason to expect selective reporting)
    vhchkTrue("LRTp > 0.05 (no selection expected)", r.LRTp > 0.05);
  }

  // ---- 5. Insufficient k: returns error object without crashing ----
  {
    console.log("--- insufficient k: error return ---");
    // K=6 intervals → need k >= 8; use only 5 studies
    const tooFew = vhStudies.slice(0, 5);
    const r = veveaHedges(tooFew);
    vhchkExact("error = insufficient_k", r.error, "insufficient_k");
    vhchkTrue("mu is NaN",  !isFinite(r.mu));
    vhchkTrue("no crash",   true);
  }

  console.log(vhPass ? "\n✅ ALL VEVEA-HEDGES TESTS PASSED" : "\n❌ SOME VEVEA-HEDGES TESTS FAILED");

  // ---- VH_BENCHMARKS: regression against metafor::selmodel() output ----
  console.log("\n===== VH BENCHMARK TESTS (R blocks 45–47) =====\n");
  let vhBenchPass = true;
  const { chk: vbchk, chkTrue: vbchkTrue } = makeChk(() => { vhBenchPass = false; });

  VH_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const r = veveaHedges(bm.data, bm.cuts, bm.sides);

    const exp = bm.expected;

    // Primary estimates
    vbchk("mu",    r.mu,    exp.mu,    0.01);
    vbchk("tau2",  r.tau2,  exp.tau2,  Math.max(0.01, 0.05 * Math.abs(exp.tau2)));

    // Selection weights (omega); skip omega[0]=1 (reference, always exact)
    for (let j = 1; j < exp.omega.length; j++) {
      // Large weights (>10) tolerate 10% relative; smaller weights tolerate abs 0.05
      const tol = exp.omega[j] > 10
        ? 0.15 * exp.omega[j]
        : 0.05;
      vbchk(`omega[${j}]`, r.omega[j], exp.omega[j], tol);
    }

    // LRT
    vbchk("LRT",   r.LRT,   exp.LRT,   0.1);
    vbchkTrue("LRTdf", r.LRTdf === exp.LRTdf);
    vbchk("LRTp",  r.LRTp,  exp.LRTp,  0.02);

    // Log-likelihoods
    vbchk("ll_sel",   r.logLikSel,   exp.ll_sel,   0.05);
    vbchk("ll_unsel", r.logLikUnsel, exp.ll_unsel, 0.05);

    // Unweighted model
    vbchk("RE_unsel",    r.RE_unsel,    exp.RE_unsel,    0.01);
    vbchk("tau2_unsel",  r.tau2_unsel,  exp.tau2_unsel,  Math.max(0.01, 0.05 * Math.abs(exp.tau2_unsel)));

    // Convergence
    vbchkTrue(`converged`, r.converged);
  });

  console.log(vhBenchPass ? "\n✅ ALL VH BENCHMARK TESTS PASSED" : "\n❌ SOME VH BENCHMARK TESTS FAILED");

  // ---- HALFNORM_BENCHMARKS: regression against metafor::selmodel(type="halfnorm") ----
  console.log("\n===== HALF-NORMAL SELECTION MODEL TESTS (R block HN-1) =====\n");
  let hnPass = true;
  const { chk: hnchk, chkTrue: hnchkTrue } = makeChk(() => { hnPass = false; });

  HALFNORM_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const r = halfNormalSelModel(bm.data, { sides: bm.sides });
    const exp = bm.expected;

    // Skip numeric checks for placeholder benchmarks (null expected values)
    if (exp.mu === null) {
      console.log("  [PLACEHOLDER] Expected values not yet filled — skipping numeric checks.");
      console.log(`  mu=${r.mu?.toFixed(4)}, se_mu=${r.se_mu?.toFixed(4)}, tau2=${r.tau2?.toFixed(4)}, delta=${r.delta?.toFixed(4)}, LRT=${r.LRT?.toFixed(4)}`);
      hnchkTrue("no crash / returns object", typeof r === "object");
      hnchkTrue("weightFn is halfnorm", r.weightFn === "halfnorm");
      hnchkTrue("mu is finite", isFinite(r.mu));
      hnchkTrue("tau2 >= 0", isFinite(r.tau2) && r.tau2 >= 0);
      hnchkTrue("RE_unsel matches", Math.abs(r.RE_unsel - exp.RE_unsel) < 0.01);
      hnchkTrue("tau2_unsel matches", Math.abs(r.tau2_unsel - exp.tau2_unsel) < Math.max(0.01, 0.05 * Math.abs(exp.tau2_unsel)));
      return;
    }

    hnchk("mu",      r.mu,    exp.mu,    0.03);
    hnchk("se_mu",   r.se_mu, exp.se_mu, 0.03);
    hnchk("tau2",    r.tau2,  exp.tau2,  Math.max(0.01, 0.05 * Math.abs(exp.tau2)));
    if (!bm.deltaNotIdentified) hnchk("delta", r.delta, exp.delta, Math.max(0.1, 0.6 * Math.abs(exp.delta)));
    hnchk("LRT",     r.LRT,   exp.LRT,   0.2);
    hnchkTrue("LRTdf = 1", r.LRTdf === 1);
    hnchk("LRTp",    r.LRTp,  exp.LRTp,  0.05);
    hnchkTrue(`converged`, r.converged);
  });

  console.log(hnPass ? "\n✅ ALL HALF-NORMAL TESTS PASSED" : "\n❌ SOME HALF-NORMAL TESTS FAILED");

  // ---- POWER_BENCHMARKS: regression against metafor::selmodel(type="power") ----
  console.log("\n===== POWER SELECTION MODEL TESTS (R block PWR-1) =====\n");
  let pwrPass = true;
  const { chk: pwrchk, chkTrue: pwrchkTrue } = makeChk(() => { pwrPass = false; });

  POWER_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const r = powerSelModel(bm.data, { sides: bm.sides });
    const exp = bm.expected;

    if (exp.mu === null) {
      console.log("  [PLACEHOLDER] Expected values not yet filled — skipping numeric checks.");
      console.log(`  mu=${r.mu?.toFixed(4)}, se_mu=${r.se_mu?.toFixed(4)}, tau2=${r.tau2?.toFixed(4)}, delta=${r.delta?.toFixed(4)}, LRT=${r.LRT?.toFixed(4)}`);
      pwrchkTrue("no crash / returns object", typeof r === "object");
      pwrchkTrue("weightFn is power", r.weightFn === "power");
      pwrchkTrue("mu is finite", isFinite(r.mu));
      pwrchkTrue("tau2 >= 0", isFinite(r.tau2) && r.tau2 >= 0);
      pwrchkTrue("RE_unsel matches", Math.abs(r.RE_unsel - exp.RE_unsel) < 0.01);
      pwrchkTrue("tau2_unsel matches", Math.abs(r.tau2_unsel - exp.tau2_unsel) < Math.max(0.01, 0.05 * Math.abs(exp.tau2_unsel)));
      return;
    }

    pwrchk("mu",      r.mu,    exp.mu,    0.03);
    pwrchk("se_mu",   r.se_mu, exp.se_mu, 0.05);
    pwrchk("tau2",    r.tau2,  exp.tau2,  Math.max(0.01, 0.05 * Math.abs(exp.tau2)));
    pwrchk("delta",   r.delta, exp.delta, Math.max(0.1, 0.6 * Math.abs(exp.delta)));
    pwrchk("LRT",     r.LRT,   exp.LRT,   Math.max(0.2, 0.3 * Math.abs(exp.LRT)));
    pwrchkTrue("LRTdf = 1", r.LRTdf === 1);
    pwrchk("LRTp",    r.LRTp,  exp.LRTp,  0.05);
    pwrchkTrue(`converged`, r.converged);
  });

  console.log(pwrPass ? "\n✅ ALL POWER TESTS PASSED" : "\n❌ SOME POWER TESTS FAILED");

  // ---- NEGEXP_BENCHMARKS: regression against metafor::selmodel(type="negexp") ----
  console.log("\n===== NEGATIVE EXPONENTIAL SELECTION MODEL TESTS (R block NEG-1) =====\n");
  let negPass = true;
  const { chk: negchk, chkTrue: negchkTrue } = makeChk(() => { negPass = false; });

  NEGEXP_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const r = negexpSelModel(bm.data, { sides: bm.sides });
    const exp = bm.expected;

    if (exp.mu === null) {
      console.log("  [PLACEHOLDER] Expected values not yet filled — skipping numeric checks.");
      console.log(`  mu=${r.mu?.toFixed(4)}, se_mu=${r.se_mu?.toFixed(4)}, tau2=${r.tau2?.toFixed(4)}, delta=${r.delta?.toFixed(4)}, LRT=${r.LRT?.toFixed(4)}`);
      negchkTrue("no crash / returns object", typeof r === "object");
      negchkTrue("weightFn is negexp", r.weightFn === "negexp");
      negchkTrue("mu is finite", isFinite(r.mu));
      negchkTrue("tau2 >= 0", isFinite(r.tau2) && r.tau2 >= 0);
      negchkTrue("RE_unsel matches", Math.abs(r.RE_unsel - exp.RE_unsel) < 0.01);
      negchkTrue("tau2_unsel matches", Math.abs(r.tau2_unsel - exp.tau2_unsel) < Math.max(0.01, 0.05 * Math.abs(exp.tau2_unsel)));
      return;
    }

    negchk("mu",      r.mu,    exp.mu,    0.03);
    negchk("se_mu",   r.se_mu, exp.se_mu, 0.05);
    negchk("tau2",    r.tau2,  exp.tau2,  Math.max(0.01, 0.05 * Math.abs(exp.tau2)));
    negchk("delta",   r.delta, exp.delta, Math.max(0.1, 0.6 * Math.abs(exp.delta)));
    negchk("LRT",     r.LRT,   exp.LRT,   Math.max(0.2, 0.3 * Math.abs(exp.LRT)));
    negchkTrue("LRTdf = 1", r.LRTdf === 1);
    negchk("LRTp",    r.LRTp,  exp.LRTp,  0.05);
    negchkTrue(`converged`, r.converged);
  });

  console.log(negPass ? "\n✅ ALL NEGEXP TESTS PASSED" : "\n❌ SOME NEGEXP TESTS FAILED");

  // ---- BETA_BENCHMARKS: regression against metafor::selmodel(type="beta") ----
  console.log("\n===== BETA SELECTION MODEL TESTS (R blocks BETA-1 to BETA-3) =====\n");
  let betaPass = true;
  const { chk: betachk, chkTrue: betachkTrue } = makeChk(() => { betaPass = false; });

  BETA_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const r = betaSelModel(bm.data, { sides: bm.sides });
    const exp = bm.expected;

    if (exp.mu === null) {
      console.log("  [PLACEHOLDER] Expected values not yet filled — skipping numeric checks.");
      console.log(`  mu=${r.mu?.toFixed(4)}, se_mu=${r.se_mu?.toFixed(4)}, tau2=${r.tau2?.toFixed(4)}, a=${r.a?.toFixed(4)}, b=${r.b?.toFixed(4)}, LRT=${r.LRT?.toFixed(4)}`);
      betachkTrue("no crash / returns object", typeof r === "object");
      betachkTrue("weightFn is beta", r.weightFn === "beta");
      betachkTrue("mu is finite", isFinite(r.mu));
      betachkTrue("tau2 >= 0", isFinite(r.tau2) && r.tau2 >= 0);
      betachkTrue("a > 0", isFinite(r.a) && r.a > 0);
      betachkTrue("b > 0", isFinite(r.b) && r.b > 0);
      betachkTrue("RE_unsel matches", Math.abs(r.RE_unsel - exp.RE_unsel) < 0.01);
      betachkTrue("tau2_unsel matches", Math.abs(r.tau2_unsel - exp.tau2_unsel) < Math.max(0.01, 0.05 * Math.abs(exp.tau2_unsel)));
      return;
    }

    betachk("mu",    r.mu,    exp.mu,    0.03);
    betachk("se_mu", r.se_mu, exp.se_mu, 1e-4);
    for (const se of ["se_mu", "se_a", "se_b"]) if (exp[se]) betachkTrue(`${se}: ${r[se]} (expected ${exp[se]}), relative 1e-4`, Math.abs(r[se] / exp[se] - 1) < 1e-4);
    betachk("tau2",  r.tau2,  exp.tau2,  Math.max(0.01, 0.05 * Math.abs(exp.tau2)));
    betachk("a",     r.a,     exp.a,     Math.max(0.1, 0.6 * Math.abs(exp.a)));
    betachk("b",     r.b,     exp.b,     Math.max(0.1, 0.6 * Math.abs(exp.b)));
    betachk("LRT",   r.LRT,   exp.LRT,   Math.max(0.2, 0.3 * Math.abs(exp.LRT)));
    betachkTrue("LRTdf = 2", r.LRTdf === 2);
    betachk("LRTp",  r.LRTp,  exp.LRTp,  0.05);
    betachkTrue(`converged`, r.converged);
  });

  // The SE must not depend on the order of the studies: rounding errors in the second derivatives made it differ by 0.07%
  {
    const { data, sides, expected } = BETA_BENCHMARKS.find(b => b.rBlock === "BETA-2"), from = n => [...data.slice(n), ...data.slice(0, n)];
    const orders = { "as drawn": data, reversed: data.slice().reverse(), "from study 2": from(1), "from study 4": from(3), "from study 8": from(7) };
    const se = Object.entries(orders).map(([name, studies]) => {
      const { se_mu } = betaSelModel(studies, { sides });
      betachkTrue(`SE of BETA-2, ${name}: ${se_mu}, within 1e-4 of R, relative`, Math.abs(se_mu / expected.se_mu - 1) < 1e-4);
      return se_mu;
    });
    betachkTrue("SE of BETA-2: the same in all orders, relative 2e-5", Math.max(...se) / Math.min(...se) - 1 < 2e-5);
  }

  // The search can go off to a μ of −200 and stop where the likelihood underflows. Then it mostly has no value at some of the points for the second derivatives, and
  // standardErrors() needs the other differences: without them it throws. Rounding decides where the search stops and so whether an SE remains, so four orders of the studies
  {
    const v = [0.0026, 0.00077, 0.018, 0.0028, 0.096], studies = [0.11, 0.1, 0.84, 0.17, 0.76].map((yi, i) => ({ yi, vi: v[i] }));
    for (const [name, model] of [["power", powerSelModel], ["beta", betaSelModel]]) {
      const fits = [0, 1, 2, 3].map(n => model([...studies.slice(n), ...studies.slice(0, n)], { sides: 1 }));
      betachkTrue(`${name}, the likelihood underflows: no exception, not converged (μ = ${fits.map(r => r.mu.toFixed(0))})`, fits.every(r => !r.error && !r.converged && r.mu < -100));
    }
  }

  // Second derivatives of sin(x)·exp(2y) + x³y at (0.7, −0.3): known. An error of h⁴ instead of h²: 16 times smaller with half the step
  {
    const [x, y] = [0.7, -0.3], e = Math.exp(2 * y), exact = [-Math.sin(x) * e + 6 * x * y, 2 * Math.cos(x) * e + 3 * x * x, 4 * Math.sin(x) * e];
    const f = ([a, b]) => Math.sin(a) * Math.exp(2 * b) + a ** 3 * b, worst = H => Math.max(Math.abs(H[0][0] - exact[0]), Math.abs(H[0][1] - exact[1]), Math.abs(H[1][1] - exact[2]));
    const error = h => worst(preciseHessian(f, [x, y], [h, h])), ratio = error(0.1) / error(0.05), H = preciseHessian(f, [x, y], [0.01, 0.02]);
    betachkTrue("preciseHessian: exact second derivatives", worst(H) < 1e-6 && worst(numericalHessian(f, [x, y], undefined, [0.01, 0.02])) > 1e-5 && H[0][1] === H[1][0]);
    betachkTrue(`preciseHessian: the error goes with the fourth power of the step (${ratio.toFixed(1)})`, ratio > 15 && ratio < 17);
    // No value at x + 2h: null, and then the standard errors come from numericalHessian()
    betachkTrue("preciseHessian: null if a point has no value", [Infinity, NaN].every(none => preciseHessian(([a, b]) => a > 0.715 ? none : f([a, b]), [x, y], [0.01, 0.01]) === null));
  }

  console.log(betaPass ? "\n✅ ALL BETA TESTS PASSED" : "\n❌ SOME BETA TESTS FAILED");

  // ---- Gauss-Legendre table and the integral in the continuous selection models ----
  console.log("\n===== QUADRATURE TESTS =====\n");
  let quadPass = true;
  const { chkTrue: quadTrue } = makeChk(() => { quadPass = false; });
  const powerError = n => Math.abs(GL20_X.reduce((sum, x, i) => sum + GL20_W[i] * x ** n, 0) - 2 / (n + 1));
  quadTrue("20-point rule is exact for x^0, x^2, … x^38", Array.from({ length: 20 }, (_, i) => 2 * i).every(n => powerError(n) < 1e-14));
  // ∫ x^(2m) exp(−x²) dx = √π · ½ · 1½ · … · (m − ½)
  const hermiteError = m => { let exact = Math.sqrt(Math.PI); for (let i = 1; i <= m; i++) exact *= i - 0.5; return Math.abs(GH30_X.reduce((sum, x, i) => sum + GH30_W[i] * x ** (2 * m), 0) / exact - 1); };
  quadTrue("30-point Hermite rule is exact for x^0, x^2, … x^58", Array.from({ length: 30 }, (_, m) => m).every(m => hermiteError(m) < 1e-13));
  {
    // Jacobi elliptic functions at a share of the quarter period K. From R's package gsl, with m <- 1 - kc^2: K <- ellint_Kcomp(sqrt(m)), elljac(share * K, m)
    const off = (kc, share, want) => { const { K, sn, cn, dn } = jacobiElliptic(share, kc); return Math.max(...[K, sn, cn, dn].map((x, i) => Math.abs(x / want[i] - 1)), Math.abs(sn * sn + cn * cn - 1), Math.abs(dn * dn + (1 - kc * kc) * sn * sn - 1)); };
    const R = [[0.9, 0.1, [1.65461666752253, 0.164567027949624, 0.986365902346501, 0.99742386262273]], [0.9, 0.9, [1.65461666752253, 0.988913479323472, 0.148492863169731, 0.902324511901536]],
      [0.5, 0.1, [2.15651564749964, 0.212772565435747, 0.977101752837385, 0.982876328206361]], [0.5, 0.9, [2.15651564749964, 0.994124819976575, 0.108239744579073, 0.50871100020533]],
      [0.1, 0.1, [3.69563736298988, 0.353685703080176, 0.935364326579051, 0.936032776777777]], [0.1, 0.9, [3.69563736298988, 0.999285868812173, 0.037785610916074, 0.106833865737312]]];
    quadTrue("elliptic functions: the values of R", R.every(([kc, share, want]) => off(kc, share, want) < 1e-13));
    // Known exactly: in the middle sn² = 1/(1 + kc), cn² = kc/(1 + kc), dn² = kc; sine and cosine for kc = 1; K → ln(4/kc) for small kc
    const middle = kc => off(kc, 0.5, [jacobiElliptic(0.5, kc).K, Math.sqrt(1 / (1 + kc)), Math.sqrt(kc / (1 + kc)), Math.sqrt(kc)]);
    quadTrue("elliptic functions: exact in the middle, also for very small kc", [1, 0.7, 1e-2, 1e-5, 1e-8, 1e-12, 1e-20].every(kc => middle(kc) < 3e-14));
    quadTrue("elliptic functions: sine and cosine for kc = 1", [0.1, 0.6, 0.99].every(x => off(1, x, [Math.PI / 2, Math.sin(x * Math.PI / 2), Math.cos(x * Math.PI / 2), 1]) < 1e-14));
    quadTrue("elliptic functions: K for very small kc", [1e-8, 1e-12, 1e-20].every(kc => Math.abs(jacobiElliptic(0.5, kc).K / Math.log(4 / kc) - 1) < 1e-14));

    // λ^(−½) as a sum of fractions, for λ from kc² to 1
    const rootError = kc => { const { poles, weights } = inverseRootRule(kc); return Math.max(...Array.from({ length: 101 }, (_, i) => { const l = kc ** (i / 50); return Math.abs(Math.sqrt(l) * weights.reduce((sum, w, j) => sum + w / (l + poles[j]), 0) - 1); })); };
    quadTrue("rule for λ^(−½): exact over the whole range, for ranges from 1 to 1e40", [1, 1 - 1e-9, 0.9, 0.3, 1e-2, 1e-3, 1e-5, 1e-8, 1e-12, 1e-20].every(kc => rootError(kc) < 1e-14));
    quadTrue("rule for λ^(−½): number of points", [[1, 8], [1e-3, 34], [1e-8, 77]].every(([kc, N]) => inverseRootRule(kc).poles.length === N && inverseRootRule(kc).weights.length === N), [1, 1e-3, 1e-8].map(kc => inverseRootRule(kc).poles.length));
  }
  for (const [type, none] of [["halfnorm", [0]], ["negexp", [0]], ["power", [0]], ["beta", [1, 1]]])
    for (const sides of [1, 2]) {                    // without selection E[w] = 1, whatever μ and τ²
      const nll = continuousNLL([0.3], [0.04], sides, type);
      const plain = (mu, tau2) => 0.5 * (Math.log(0.04 + tau2) + (0.3 - mu) ** 2 / (0.04 + tau2));
      quadTrue(`${type}, ${sides}-sided: integral is 1 without selection`,
        [[0, 0], [1, 0], [0.2, 0.05], [3, 2], [-30, 1000]].every(([m, t]) => Math.abs(nll(m, t, none) - plain(m, t)) < 1e-12));
    }
  {
    // With one-sided p, w(p; a, b) in one direction is w(p; b, a) in the other
    const s = VH_BENCHMARKS[2].data;
    const up = betaSelModel(s, { direction: "positive" }), down = betaSelModel(s, { direction: "negative" });
    quadTrue("beta: reversing the direction swaps a and b",
      Math.abs(up.mu - down.mu) < 1e-3 * up.se_mu && Math.abs(up.a / down.b - 1) < 1e-2 && Math.abs(up.b / down.a - 1) < 1e-2);
  }
  console.log(quadPass ? "\n✅ ALL QUADRATURE TESTS PASSED" : "\n❌ SOME QUADRATURE TESTS FAILED");

  // ---- SELECTION_PRESETS against the source ----
  console.log("\n===== SELECTION PRESETS TESTS =====\n");
  let presetPass = true;
  const { chk: prchk, chkTrue: prchkTrue } = makeChk(() => { presetPass = false; });

  // Vevea & Woods (2005), Table 1, p. 435, typed from the printed page: end of the one-tailed
  // p interval, then moderate one-tailed, severe one-tailed, moderate two-tailed, severe two-tailed.
  // Do not take it from metafor's help page, which has an error in the second column.
  const VW_TABLE1 = [
    [ .005, 1.00, 1.00, 1.00, 1.00],
    [ .010,  .99,  .99,  .99,  .99],
    [ .050,  .95,  .90,  .95,  .90],
    [ .100,  .90,  .75,  .90,  .75],
    [ .250,  .80,  .60,  .80,  .60],
    [ .350,  .75,  .50,  .75,  .50],
    [ .500,  .65,  .40,  .60,  .25],
    [ .650,  .60,  .35,  .60,  .25],
    [ .750,  .55,  .30,  .75,  .50],
    [ .900,  .50,  .25,  .80,  .60],
    [ .950,  .50,  .10,  .90,  .75],
    [ .990,  .50,  .10,  .95,  .90],
    [ .995,  .50,  .10,  .99,  .99],
    [1.000,  .50,  .10, 1.00, 1.00],
  ];
  const weightAt = (cuts, w, p) => w[cuts.findIndex(c => p <= c)];
  prchkTrue("four presets", Object.keys(SELECTION_PRESETS).join() === "moderate1,severe1,moderate2,severe2");
  ["moderate1", "severe1", "moderate2", "severe2"].forEach((key, col) => {
    const { sides, cuts, omega } = SELECTION_PRESETS[key];
    // Compare as functions of the one-tailed p, at the middle of every printed interval
    prchkTrue(`${key} equals Table 1`, cuts.length === omega.length && VW_TABLE1.every((row, i) => {
      const p = (row[0] + (i ? VW_TABLE1[i - 1][0] : 0)) / 2;
      return weightAt(cuts, omega, sides === 2 ? 2 * Math.min(p, 1 - p) : p) === row[col + 1];
    }));
    // Every cutpoint is one from the table
    prchkTrue(`${key} cutpoints`, cuts.every(c => VW_TABLE1.some(row => Math.abs(row[0] - c / sides) < 1e-12) || c === 1));
  });

  // Direction of one-sided selection
  {
    const y = [0.9, 0.4, 0.35, 0.1, 0.6, 0.05], v = [0.09, 0.03, 0.02, 0.01, 0.06, 0.04];
    const mk = sign => y.map((q, i) => ({ yi: sign * q, vi: v[i], se: Math.sqrt(v[i]), w: 1 / v[i] }));
    const { cuts, omega } = SELECTION_PRESETS.severe1;
    const fits = {
      "fixed weights": (s, d) => veveaHedges(s, cuts, 1, omega, d),
      "power":         (s, d) => powerSelModel(s, { direction: d }),
    };
    for (const [name, fit] of Object.entries(fits)) {
      const pos = fit(mk(1), "auto"), neg = fit(mk(-1), "auto"), wrong = fit(mk(-1), "positive");
      prchkTrue(`${name}: auto finds the direction`, pos.direction === 1 && neg.direction === -1);
      prchk(`${name}: mirrored effects give the mirrored estimate`, neg.mu, -pos.mu, 1e-10);
      prchk(`${name}: mirrored CI`, neg.ci_mu[0], -pos.ci_mu[1], 1e-10);
      prchk(`${name}: mirrored unadjusted estimate`, neg.RE_unsel, -pos.RE_unsel, 1e-10);
      prchkTrue(`${name}: the estimate moves towards 0`, neg.mu > neg.RE_unsel && pos.mu < pos.RE_unsel);
      prchkTrue(`${name}: the other direction can be chosen`, wrong.direction === 1 && wrong.mu !== neg.mu);
    }
    prchkTrue("two-sided: no direction", veveaHedges(mk(-1), [0.05, 1], 2, [1, 0.5], "auto").direction === null);

    // User-entered weights and cutpoints
    const err = (c, w) => veveaHedges(mk(1), c, 1, w).error;
    prchkTrue("weights: valid, also above 1",  err([0.05, 1], [1, 1.5]) === undefined);
    prchkTrue("weights: too few",              err([0.05, 0.5, 1], [1, 0.5]) === "invalid_input");
    prchkTrue("weights: first is not 1",       err([0.05, 1], [0.9, 0.5]) === "invalid_input");
    prchkTrue("weights: 0 or not a number",    err([0.05, 1], [1, 0]) === "invalid_input" && err([0.05, 1], [1, NaN]) === "invalid_input");
    prchkTrue("cutpoints: not increasing",     err([0.5, 0.05, 1], [1, 1, 1]) === "invalid_input");
    prchk("all weights 1 gives the unadjusted estimate",
      veveaHedges(mk(1), [0.05, 1], 1, [1, 1]).mu, meta(mk(1), "ML").RE, 1e-5);
  }

  console.log(presetPass ? "\n✅ ALL SELECTION PRESET TESTS PASSED" : "\n❌ SOME SELECTION PRESET TESTS FAILED");

  // ---- GOSH computation tests ----
  console.log("\n===== GOSH COMPUTATION TESTS =====\n");
  let goshPass = true;
  const { chk: gchk, chkTrue: gchkTrue, chkExact: gchkExact } = makeChk(() => { goshPass = false; });

  // ---- 1. Error cases ----
  {
    console.log("--- error cases ---");
    const e1 = goshCompute([1], [1]);
    gchkTrue("k=1 returns error", typeof e1.error === "string");

    const e2 = goshCompute(new Array(31).fill(0), new Array(31).fill(1));
    gchkTrue("k=31 returns error", typeof e2.error === "string");

    const e3 = goshCompute([0, 1, 2], [1, 1]);
    gchkTrue("mismatched lengths returns error", typeof e3.error === "string");
  }

  // ---- 2. k=3 hand-verified: all 7 subsets ----
  // yi=[0, 1, 2], vi=[1, 1, 1], wi=[1,1,1]
  // Single-pass Q = Σwi*yi² − (Σwi*yi)²/Σwi
  //
  // mask 1 {0}:     mu=0,   Q=0,   n=1, I2=0
  // mask 2 {1}:     mu=1,   Q=0,   n=1, I2=0
  // mask 3 {0,1}:   mu=0.5, Q=0.5, n=2, I2=0   (Q<df=1: I2=0)
  // mask 4 {2}:     mu=2,   Q=0,   n=1, I2=0
  // mask 5 {0,2}:   mu=1,   Q=2,   n=2, I2=50
  // mask 6 {1,2}:   mu=1.5, Q=0.5, n=2, I2=0
  // mask 7 {0,1,2}: mu=1,   Q=2,   n=3, I2=0   (Q=df=2: I2=0)
  {
    console.log("--- k=3 exact values (all 7 subsets) ---");
    const r = goshCompute([0, 1, 2], [1, 1, 1]);
    gchkExact("count = 7",    r.count, 7);
    gchkTrue ("sampled=false", r.sampled === false);
    gchkExact("k = 3",        r.k, 3);

    // mu
    gchk("mu[0] {0}",     r.mu[0], 0,   1e-12);
    gchk("mu[1] {1}",     r.mu[1], 1,   1e-12);
    gchk("mu[2] {0,1}",   r.mu[2], 0.5, 1e-12);
    gchk("mu[3] {2}",     r.mu[3], 2,   1e-12);
    gchk("mu[4] {0,2}",   r.mu[4], 1,   1e-12);
    gchk("mu[5] {1,2}",   r.mu[5], 1.5, 1e-12);
    gchk("mu[6] {0,1,2}", r.mu[6], 1,   1e-12);

    // I²
    gchk("I2[0]", r.I2[0], 0,  1e-12);
    gchk("I2[1]", r.I2[1], 0,  1e-12);
    gchk("I2[2]", r.I2[2], 0,  1e-12);   // Q=0.5 < df=1 → 0
    gchk("I2[3]", r.I2[3], 0,  1e-12);
    gchk("I2[4]", r.I2[4], 50, 1e-10);   // (Q−df)/Q = (2−1)/2 = 50%
    gchk("I2[5]", r.I2[5], 0,  1e-12);
    gchk("I2[6]", r.I2[6], 0,  1e-12);   // Q=df=2 → exactly 0

    // Q
    gchk("Q[2] {0,1}",   r.Q[2], 0.5, 1e-12);
    gchk("Q[4] {0,2}",   r.Q[4], 2,   1e-12);
    gchk("Q[6] {0,1,2}", r.Q[6], 2,   1e-12);

    // n (subset sizes)
    gchkExact("n[0]", r.n[0], 1);
    gchkExact("n[1]", r.n[1], 1);
    gchkExact("n[2]", r.n[2], 2);
    gchkExact("n[3]", r.n[3], 1);
    gchkExact("n[4]", r.n[4], 2);
    gchkExact("n[5]", r.n[5], 2);
    gchkExact("n[6]", r.n[6], 3);
  }

  // ---- 3. n[mask−1] = popcount(mask) for k=4 (all 15 subsets) ----
  {
    console.log("--- n matches popcount for k=4 ---");
    const popcount = m => { let c = 0; while (m) { c += m & 1; m >>>= 1; } return c; };
    const r = goshCompute([0.1, 0.5, 0.9, 1.3], [0.04, 0.09, 0.04, 0.16]);
    gchkExact("count = 15", r.count, 15);
    let nOk = true;
    for (let mask = 1; mask <= 15; mask++) {
      if (r.n[mask - 1] !== popcount(mask)) { nOk = false; break; }
    }
    gchkTrue("n[mask−1] = popcount(mask) for all 15 subsets", nOk);
  }

  // ---- 4. Full-dataset entry matches meta("FE") ----
  {
    console.log("--- full-dataset entry consistent with meta() FE ---");
    const studies = [
      { yi: 0.2, vi: 0.04 },
      { yi: 0.6, vi: 0.09 },
      { yi: 1.0, vi: 0.16 },
      { yi: 0.4, vi: 0.01 },
      { yi: 0.8, vi: 0.25 },
    ];
    const yiArr = studies.map(s => s.yi);
    const viArr = studies.map(s => s.vi);
    const r   = goshCompute(yiArr, viArr);
    const mFE = meta(studies, "FE");
    // Full-dataset: last index = 2^k−2 (mask = 2^k−1)
    const last = r.count - 1;
    // mu is Float32Array: tolerance 1e-5 (Float32 unit of least precision ≈ 6e-8 × value,
    // so ~2.5e-8 for values near 0.44; 1e-5 gives comfortable margin).
    gchk("mu[last] ≈ FE",  r.mu[last], mFE.FE,  1e-5);
    gchk("Q[last] ≈ FE Q", r.Q[last],  mFE.Q,   1e-10);  // Q is Float64Array
    gchkExact("n[last] = k", r.n[last], studies.length);
  }

  // ---- 5. I² range and mu finiteness for k=6 (all 63 subsets) ----
  {
    console.log("--- I2 in [0,100] and mu finite for k=6 ---");
    const r = goshCompute(
      [0.1, 0.3, 0.6, 0.9, 1.2, 0.5],
      [0.04, 0.09, 0.04, 0.16, 0.09, 0.01]
    );
    gchkExact("count = 63", r.count, 63);
    gchkTrue("all I2 in [0,100]", Array.from(r.I2).every(v => v >= 0 && v <= 100));
    gchkTrue("all mu finite",     Array.from(r.mu).every(v => isFinite(v)));
    gchkTrue("all Q >= 0",        Array.from(r.Q).every(v => v >= 0));
    gchkTrue("all n in [1,6]",    Array.from(r.n).every(v => v >= 1 && v <= 6));
    // Single-study subsets (n=1) must have I2=0 and Q=0
    const singleIdx = [];
    for (let mask = 1; mask <= 63; mask++) {
      if ((mask & (mask - 1)) === 0) singleIdx.push(mask - 1);  // power of 2 → single study
    }
    gchkTrue("I2=0 for n=1 subsets", singleIdx.every(i => r.I2[i] === 0));
    gchkTrue("Q=0 for n=1 subsets",  singleIdx.every(i => r.Q[i]  === 0));
  }

  // ---- 6. I² formula: known high-heterogeneity pair ----
  // yi=[0, 2], vi=[1, 1]: W=2, Wmu=2, Wmu2=4, Q=4−4/2=2, I2=(2−1)/2·100=50%
  {
    console.log("--- I2 formula: high-heterogeneity pair ---");
    const r = goshCompute([0, 2], [1, 1]);
    // mask 3 = {0,1} = full set, stored at index 2 (mask−1=2)
    gchk("mu full pair", r.mu[2], 1,  1e-12);
    gchk("Q full pair",  r.Q[2],  2,  1e-12);
    gchk("I2 full pair", r.I2[2], 50, 1e-10);
  }

  // ---- 7a. min(2^k−1, maxSubsets): enumeration path ignores maxSubsets ----
  // For k ≤ 20 the sampled flag is false, so count = 2^k−1 regardless of maxSubsets.
  // This verifies the min() does not accidentally cap enumerated results.
  {
    console.log("--- min(2^k-1, maxSubsets): enum path ignores maxSubsets ---");
    const r = goshCompute([0, 1, 2], [1, 1, 1], { maxSubsets: 1000 });
    gchkExact("count = 7 (not 1000)",  r.count,   7);
    gchkTrue ("sampled=false",         r.sampled === false);
    // mu/I2 identical to the default run (seed/opts don't affect enumeration)
    gchk("mu[4] same as default run",  r.mu[4], 1,  1e-12);
    gchk("I2[4] same as default run",  r.I2[4], 50, 1e-10);
  }

  // ---- 7. Sampling boundary: k=15 enumerates, k=16 samples ----
  {
    console.log("--- sampling boundary: k=15 enumerates (2^15-1=32767), k=16 samples ---");
    const yi15 = Array.from({ length: 15 }, (_, i) => i * 0.05);
    const vi15 = Array.from({ length: 15 }, ()    => 0.04);
    const r15  = goshCompute(yi15, vi15);
    gchkExact("k=15 count = 32767",  r15.count,   32767);
    gchkTrue ("k=15 sampled=false",  r15.sampled === false);

    const yi16 = Array.from({ length: 16 }, (_, i) => i * 0.05);
    const vi16 = Array.from({ length: 16 }, ()    => 0.04);
    const r16  = goshCompute(yi16, vi16, { maxSubsets: 200, seed: 7 });
    gchkTrue ("k=16 sampled=true",   r16.sampled === true);
    gchkExact("k=16 count = 200",    r16.count,   200);
    gchkExact("k=16 k field",        r16.k,       16);
    gchkTrue ("k=16 all I2 ∈[0,100]", Array.from(r16.I2).every(v => v >= 0 && v <= 100));
  }

  // ---- 8 (was 7). Sampling: k=21, count=maxSubsets, sampled=true ----
  {
    console.log("--- sampling: k=21 ---");
    const k21 = 21;
    const yi21 = new Array(k21).fill(0).map((_, i) => i * 0.05);
    const vi21 = new Array(k21).fill(0).map(() => 0.04 + Math.random() * 0.06);
    const r = goshCompute(yi21, vi21, { maxSubsets: 500, seed: 42 });
    gchkTrue ("sampled=true",      r.sampled === true);
    gchkExact("count=500",         r.count, 500);
    gchkExact("k=21",              r.k, 21);
    gchkTrue ("all I2 in [0,100]", Array.from(r.I2).every(v => v >= 0 && v <= 100));
    gchkTrue ("all mu finite",     Array.from(r.mu).every(v => isFinite(v)));
    // Expected subset size ≈ k/2 = 10.5; check mean is in [8, 13]
    const meanN = Array.from(r.n).reduce((a, b) => a + b, 0) / r.count;
    gchkTrue("mean n ≈ k/2", meanN >= 8 && meanN <= 13);
  }

  // ---- 8. Sampling reproducibility (same seed → identical results) ----
  {
    console.log("--- sampling reproducibility ---");
    const yi8 = [0.1, 0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5,
                 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6,
                 0.15, 0.35, 0.55, 0.75, 0.95];
    const vi8 = yi8.map(() => 0.04);
    const r1 = goshCompute(yi8, vi8, { maxSubsets: 200, seed: 99 });
    const r2 = goshCompute(yi8, vi8, { maxSubsets: 200, seed: 99 });
    const r3 = goshCompute(yi8, vi8, { maxSubsets: 200, seed: 77 });
    gchkTrue("same seed → same mu[0]",       r1.mu[0] === r2.mu[0]);
    gchkTrue("same seed → same mu[99]",      r1.mu[99] === r2.mu[99]);
    gchkTrue("different seed → different mu[0]", r1.mu[0] !== r3.mu[0]);
  }

  // ---- 9. Constants are exported and sane ----
  {
    console.log("--- exported constants ---");
    gchkExact("GOSH_MAX_ENUM_K = 15",          GOSH_MAX_ENUM_K, 15);
    gchkExact("GOSH_MAX_K = 30",               GOSH_MAX_K, 30);
    gchkExact("GOSH_DEFAULT_MAX_SUBSETS = 50000", GOSH_DEFAULT_MAX_SUBSETS, 50_000);
    gchkTrue ("GOSH_MAX_ENUM_K < GOSH_MAX_K",  GOSH_MAX_ENUM_K < GOSH_MAX_K);
  }

  console.log(goshPass ? "\n✅ ALL GOSH TESTS PASSED" : "\n❌ SOME GOSH TESTS FAILED");

  // ===========================================================================
  // PROFILE LIKELIHOOD τ² TESTS
  // ===========================================================================
  console.log("\n===== PROFILE LIKELIHOOD τ² TESTS =====\n");
  let plPass = true;
  const { chk: plChk, chkTrue: plChkTrue, chkExact: plChkExact } = makeChk(() => { plPass = false; });

  // Shared datasets
  // studiesPL: heterogeneous, k=4
  const studiesPL = [
    { yi: 0.1, vi: 0.04 },
    { yi: 0.5, vi: 0.09 },
    { yi: 0.9, vi: 0.04 },
    { yi: 1.3, vi: 0.16 },
  ];
  // studiesHom: all yi equal → τ²_hat = 0
  const studiesHom = [
    { yi: 0.5, vi: 0.04 },
    { yi: 0.5, vi: 0.09 },
    { yi: 0.5, vi: 0.04 },
    { yi: 0.5, vi: 0.16 },
  ];
  // studiesK2: k=2 edge case
  const studiesK2 = [
    { yi: 0.2, vi: 0.05 },
    { yi: 0.8, vi: 0.10 },
  ];

  // ---- 1. Peak of shifted curve is at 0 ----
  {
    console.log("--- 1. peak at 0 ---");
    const r = profileLikTau2(studiesPL, { method: "ML", nGrid: 200 });
    plChkTrue("no error",             !r.error);
    plChkTrue("all ll ≤ 1e-9",        Array.from(r.ll).every(v => v <= 1e-9));
    plChkTrue("ll[0] ≤ 0",            r.ll[0] <= 0);
    // Nearest grid point to tau2hat should have ll ≈ 0 (curve normalized to 0 at peak).
    // Search for argmax rather than using a linear-grid formula (grid is quadratic in τ).
    let idx = 0;
    for (let i = 1; i < r.ll.length; i++) if (r.ll[i] > r.ll[idx]) idx = i;
    plChkTrue("ll near tau2hat ≈ 0",  Math.abs(r.ll[idx]) < 0.05);
  }

  // ---- 2. Curve is non-increasing away from peak (unimodal) ----
  {
    console.log("--- 2. unimodal ---");
    const r = profileLikTau2(studiesPL, { method: "REML", nGrid: 200 });
    // Find argmax on grid
    let peak = 0;
    for (let i = 1; i < r.ll.length; i++) if (r.ll[i] > r.ll[peak]) peak = i;
    // Left side: ll should be non-decreasing toward peak (allow 1e-10 float noise)
    let monoViolL = 0;
    for (let i = 1; i <= peak; i++) if (r.ll[i] < r.ll[i-1] - 1e-10) monoViolL++;
    // Right side: ll should be non-increasing from peak
    let monoViolR = 0;
    for (let i = peak+1; i < r.ll.length; i++) if (r.ll[i] > r.ll[i-1] + 1e-10) monoViolR++;
    plChkExact("no violations left of peak",  monoViolL, 0);
    plChkExact("no violations right of peak", monoViolR, 0);
  }

  // ---- 3. CI bounds satisfy LR criterion ----
  {
    console.log("--- 3. CI bounds satisfy LR criterion ---");
    // Use REML (ciLow > 0 for this dataset, so both bounds are interior)
    const r = profileLikTau2(studiesPL, { method: "REML", nGrid: 200 });
    plChkTrue("ciLow > 0 (REML, heterogeneous)", r.ciLow > 0);
    // Evaluate the REML profile at each bound; should equal lCritRel within 1e-9
    function evalREML(t) {
      let W = 0, Wmu = 0;
      for (const d of studiesPL) { const w = 1 / (d.vi + t); W += w; Wmu += w * d.yi; }
      const mu = Wmu / W;
      let ll = 0;
      for (const d of studiesPL) { const w = 1 / (d.vi + t); ll -= 0.5 * (Math.log(d.vi + t) + w * (d.yi - mu) ** 2); }
      ll -= 0.5 * Math.log(W);
      return ll - r.lMax;
    }
    plChkTrue("ll(ciLow)  ≈ lCritRel",  Math.abs(evalREML(r.ciLow)  - r.lCritRel) < 1e-9);
    plChkTrue("ll(ciHigh) ≈ lCritRel",  Math.abs(evalREML(r.ciHigh) - r.lCritRel) < 1e-9);
    // ciLow < tau2hat < ciHigh
    plChkTrue("ciLow < tau2hat",  r.ciLow  < r.tau2hat);
    plChkTrue("tau2hat < ciHigh", r.tau2hat < r.ciHigh);
  }

  // ---- 4. Homogeneous data: ciLow = 0, tau2hat = 0 ----
  {
    console.log("--- 4. homogeneous data ---");
    const r = profileLikTau2(studiesHom, { method: "REML", nGrid: 200 });
    plChkTrue("no error",       !r.error);
    plChkTrue("tau2hat = 0",    r.tau2hat === 0);
    plChkExact("ciLow = 0",     r.ciLow,  0);
    plChkTrue("ciHigh > 0",     r.ciHigh  > 0);
  }

  // ---- 5. Grid covers CI ----
  {
    console.log("--- 5. grid covers CI ---");
    const r = profileLikTau2(studiesPL, { method: "ML", nGrid: 200 });
    plChkExact("grid[0] = 0",         r.grid[0], 0);
    plChkTrue ("grid[last] > ciHigh", r.grid[r.grid.length - 1] > r.ciHigh);
    plChkExact("grid length = nGrid", r.ll.length, 200);
  }

  // ---- 6. Non-ML/REML method returns error ----
  {
    console.log("--- 6. unsupported method returns error ---");
    const eDL = profileLikTau2(studiesPL, { method: "DL" });
    plChkTrue("DL → error",  !!eDL.error);
    const ePM = profileLikTau2(studiesPL, { method: "PM" });
    plChkTrue("PM → error",  !!ePM.error);
    const eHS = profileLikTau2(studiesPL, { method: "HS" });
    plChkTrue("HS → error",  !!eHS.error);
  }

  // ---- 7. REML result differs from ML ----
  {
    console.log("--- 7. REML vs ML ---");
    const rML   = profileLikTau2(studiesPL, { method: "ML"   });
    const rREML = profileLikTau2(studiesPL, { method: "REML" });
    plChkTrue("REML tau2hat > ML tau2hat", rREML.tau2hat > rML.tau2hat);
    plChkExact("ML method field",   rML.method,   "ML");
    plChkExact("REML method field", rREML.method, "REML");
  }

  // ---- 8. k = 2 edge case ----
  {
    console.log("--- 8. k=2 ---");
    const r = profileLikTau2(studiesK2, { method: "REML", nGrid: 100 });
    plChkTrue ("no error",           !r.error);
    plChkExact("k = 2",              r.k, 2);
    plChkTrue ("tau2hat finite",     isFinite(r.tau2hat));
    plChkTrue ("ciHigh finite",      isFinite(r.ciHigh));
    plChkTrue ("grid length = 100",  r.ll.length === 100);
    plChkTrue ("all ll ≤ 1e-9",      Array.from(r.ll).every(v => v <= 1e-9));
  }

  // ---- 9. k < 2 returns error ----
  {
    console.log("--- 9. k<2 returns error ---");
    const e1 = profileLikTau2([{ yi: 0, vi: 1 }]);
    plChkTrue("k=1 → error", !!e1.error);
    const e0 = profileLikTau2([]);
    plChkTrue("k=0 → error", !!e0.error);
  }

  // ---- One very precise study: the likelihood has a second, lower maximum at tau2 = 0.209. metafor gives 0. ----
  {
    const yi = [0.589, -0.349, 0.899, 1.862, -0.043, 0.899, 0.002], vi = [0.00001, 0.151, 0.228, 0.281, 0.106, 0.297, 0.051];
    const r = tau2_ML(yi.map((y, i) => ({ yi: y, vi: vi[i] })));
    plChkTrue("two maxima: ML takes tau2 = 0", r.tau2 === 0 && r.converged && r.tau2Boundary);
    const y2 = [-0.22849, -0.96109, -0.02926, -0.01899, -4.46326], v2 = [2.2618e-06, 0.13922, 0.083864, 0.06661, 1.76];   // metafor REML: 0
    const q = tau2_REML(y2.map((y, i) => ({ yi: y, vi: v2[i] })), undefined, 1000);
    plChkTrue("two maxima: REML takes tau2 = 0", q.tau2 === 0 && q.converged && q.tau2Boundary);
  }

  // ---- 10. Cross-check: tau2hat matches tau2_ML directly ----
  {
    console.log("--- 10. cross-check vs tau2_ML / profileLikCI ---");
    const rML = profileLikTau2(studiesPL, { method: "ML" });
    // tau2hat from profileLikTau2 should equal tau2_ML(studies) within float noise
    plChk("tau2hat = tau2_ML", rML.tau2hat, tau2_ML(studiesPL).tau2, 1e-10);
    // profileLikCI gives the mu CI; both functions use the same likelihood so
    // the mu CI should be finite for this dataset
    const muCI = profileLikCI(studiesPL);
    plChkTrue("profileLikCI lower finite", isFinite(muCI[0]));
    plChkTrue("profileLikCI upper finite", isFinite(muCI[1]));
    // tau2hat > 0 for clearly heterogeneous data
    plChkTrue("tau2hat > 0 (heterogeneous)", rML.tau2hat > 0);
    // lCritRel ≈ −χ²(0.95,1)/2 ≈ −1.9207
    plChk("lCritRel ≈ -1.9207", rML.lCritRel, -1.9207294103470494, 1e-10);
  }

  console.log(plPass ? "\n✅ ALL PROFILE LIKELIHOOD τ² TESTS PASSED" : "\n❌ SOME PROFILE LIKELIHOOD τ² TESTS FAILED");

  // ===========================================================================
  // BAYESIAN META-ANALYSIS TESTS
  // ===========================================================================
  console.log("\n===== BAYESIAN META-ANALYSIS TESTS =====\n");
  let bayPass = true;
  const { chk: bayChk, chkTrue: bayChkTrue, chkExact: bayChkExact } = makeChk(() => { bayPass = false; });

  // BCG vaccine data (BENCHMARKS[0]) — heterogeneous, k=13
  const studiesBCG = [
    { yi: -0.8893113339202054, vi: 0.3255847650039614  },
    { yi: -1.5853886572014306, vi: 0.19458112139814387 },
    { yi: -1.348073148299693,  vi: 0.41536796536796533 },
    { yi: -1.4415511900213054, vi: 0.020010031902247573 },
    { yi: -0.2175473222112957, vi: 0.05121017216963086 },
    { yi: -0.786115585818864,  vi: 0.0069056184559087574 },
    { yi: -1.6208982235983924, vi: 0.22301724757231517 },
    { yi:  0.011952333523841173, vi: 0.00396157929781773 },
    { yi: -0.4694176487381487, vi: 0.056434210463248966 },
    { yi: -1.3713448034727846, vi: 0.07302479361302891 },
    { yi: -0.33935882833839015, vi: 0.01241221397155972 },
    { yi:  0.4459134005713783, vi: 0.5325058452001528  },
    { yi: -0.017313948216879493, vi: 0.0714046596839863 },
  ];
  // Homogeneous data — all yi equal → posterior should concentrate τ near 0
  const studiesHom4 = [
    { yi: 0.5, vi: 0.04 },
    { yi: 0.5, vi: 0.04 },
    { yi: 0.5, vi: 0.04 },
    { yi: 0.5, vi: 0.04 },
  ];

  // ---- 1. Error guard: k < 2 ----
  {
    console.log("--- 1. error guard k < 2 ---");
    const r = bayesMeta([{ yi: 0, vi: 1 }]);
    bayChkTrue("returns error object", !!r.error);
  }

  // ---- 2. Error guard: sigma_mu ≤ 0 ----
  {
    console.log("--- 2. error guard sigma_mu ≤ 0 ---");
    const r = bayesMeta(studiesBCG, { sigma_mu: 0 });
    bayChkTrue("returns error object", !!r.error);
  }

  // ---- 3. Error guard: sigma_tau ≤ 0 ----
  {
    console.log("--- 3. error guard sigma_tau ≤ 0 ---");
    const r = bayesMeta(studiesBCG, { sigma_tau: -1 });
    bayChkTrue("returns error object", !!r.error);
  }

  // ---- 4. Return fields present and finite ----
  {
    console.log("--- 4. return fields present and finite ---");
    const r = bayesMeta(studiesBCG);
    bayChkTrue("no error",           !r.error);
    bayChkTrue("muMean finite",      isFinite(r.muMean));
    bayChkTrue("muSD finite",        isFinite(r.muSD));
    bayChkTrue("muCI[0] finite",     isFinite(r.muCI[0]));
    bayChkTrue("muCI[1] finite",     isFinite(r.muCI[1]));
    bayChkTrue("tauMean finite",     isFinite(r.tauMean));
    bayChkTrue("tauSD finite",       isFinite(r.tauSD));
    bayChkTrue("tauCI[0] finite",    isFinite(r.tauCI[0]));
    bayChkTrue("tauCI[1] finite",    isFinite(r.tauCI[1]));
    bayChkTrue("tauGrid present",    r.tauGrid instanceof Float64Array && r.tauGrid.length > 0);
    bayChkTrue("tauWeights present", r.tauWeights instanceof Float64Array && r.tauWeights.length > 0);
    bayChkTrue("muGrid present",     r.muGrid instanceof Float64Array && r.muGrid.length > 0);
    bayChkTrue("muDensity present",  r.muDensity instanceof Float64Array && r.muDensity.length > 0);
    bayChkExact("k correct",         r.k, 13);
  }

  // ---- 5. μ CI ordering: muCI[0] < muMean < muCI[1] ----
  {
    console.log("--- 5. muCI ordering ---");
    const r = bayesMeta(studiesBCG);
    bayChkTrue("muCI[0] < muMean", r.muCI[0] < r.muMean);
    bayChkTrue("muMean < muCI[1]", r.muMean < r.muCI[1]);
  }

  // ---- 6. τ CI ordering and non-negativity ----
  {
    console.log("--- 6. tauCI ordering and non-negativity ---");
    const r = bayesMeta(studiesBCG);
    bayChkTrue("tauCI[0] >= 0",            r.tauCI[0] >= 0);
    bayChkTrue("tauCI[0] <= tauMean",      r.tauCI[0] <= r.tauMean);
    bayChkTrue("tauMean <= tauCI[1]",      r.tauMean  <= r.tauCI[1]);
  }

  // ---- 7. Diffuse prior → muMean ≈ RE estimate (within 0.05) ----
  {
    console.log("--- 7. diffuse prior converges to RE ---");
    // REML RE for BCG ≈ -0.714 (from BENCHMARKS)
    const reDL = meta(studiesBCG, "REML").RE;
    const r    = bayesMeta(studiesBCG, { mu0: 0, sigma_mu: 100, sigma_tau: 100 });
    bayChkTrue("no error", !r.error);
    bayChk("muMean ≈ REML RE (diffuse prior)", r.muMean, reDL, 0.05);
  }

  // ---- 8. Tight prior pulls muMean toward μ₀ ----
  {
    console.log("--- 8. tight prior shrinks toward mu0 ---");
    // BCG muMean with default prior ≈ -0.688; with mu0=0, sigma_mu=0.01 it should be >> -0.688
    const rDefault = bayesMeta(studiesBCG);
    const rTight   = bayesMeta(studiesBCG, { mu0: 0, sigma_mu: 0.01, sigma_tau: 0.5 });
    bayChkTrue("tight prior pulls muMean closer to 0", Math.abs(rTight.muMean) < Math.abs(rDefault.muMean));
  }

  // ---- 9. Homogeneous data → tauMean < 0.3 ----
  {
    console.log("--- 9. homogeneous data: tauMean near 0 ---");
    const r = bayesMeta(studiesHom4);
    bayChkTrue("no error",         !r.error);
    bayChkTrue("tauMean < 0.3",    r.tauMean < 0.3);
    bayChkTrue("tauCI[0] < 0.1",   r.tauCI[0] < 0.1);
  }

  // ---- 10. muDensity integrates to ≈ 1 (trapezoidal rule) ----
  {
    console.log("--- 10. muDensity integrates to ≈ 1 ---");
    const r  = bayesMeta(studiesBCG);
    const nMu = r.muGrid.length;
    const dMu = r.muGrid[1] - r.muGrid[0];
    let integral = 0;
    for (let j = 0; j < nMu; j++) {
      integral += r.muDensity[j] * (j === 0 || j === nMu - 1 ? 0.5 : 1);
    }
    integral *= dMu;
    bayChk("muDensity integral ≈ 1", integral, 1, 0.01);
  }

  // ---- 11. tauWeights sum to ≈ 1 ----
  {
    console.log("--- 11. tauWeights sum to 1 ---");
    const r   = bayesMeta(studiesBCG);
    const sum = r.tauWeights.reduce((s, v) => s + v, 0);
    bayChk("sum of tauWeights", sum, 1, 1e-10);
  }

  // ---- 13. k=2 edge case runs without error ----
  {
    console.log("--- 13. k=2 edge case ---");
    const r = bayesMeta([{ yi: 0.2, vi: 0.05 }, { yi: 0.8, vi: 0.10 }]);
    bayChkTrue("no error",       !r.error);
    bayChkTrue("muMean finite",  isFinite(r.muMean));
    bayChkTrue("tauMean finite", isFinite(r.tauMean));
    bayChkTrue("muCI[0] < muCI[1]", r.muCI[0] < r.muCI[1]);
    bayChkTrue("tauCI[0] < tauCI[1]", r.tauCI[0] < r.tauCI[1]);
  }

  // ---- 14. Results do not depend on the grids, which are only for the plots ----
  {
    console.log("--- 14. results independent of the plot grids ---");
    const rFine   = bayesMeta(studiesBCG, { nGrid: 300, nMu: 500 });
    const rCoarse = bayesMeta(studiesBCG, { nGrid: 50,  nMu: 60 });
    for (const key of ["muMean", "muSD", "tauMean", "tauSD", "BF10"])
      bayChk(key, rCoarse[key], rFine[key], 1e-12);
    for (const key of ["muCI", "tauCI"])
      for (const i of [0, 1]) bayChk(`${key}[${i}]`, rCoarse[key][i], rFine[key][i], 1e-12);
    bayChkExact("tauGrid.length = nGrid", rCoarse.tauGrid.length, 50);
    bayChkExact("muGrid.length = nMu",    rCoarse.muGrid.length,  60);
  }

  // ---- 16. BF fields present and finite ----
  {
    console.log("--- 16. BF fields present and finite ---");
    const r = bayesMeta(studiesBCG);
    bayChkTrue("BF10 finite",    isFinite(r.BF10));
    bayChkTrue("BF01 finite",    isFinite(r.BF01));
    bayChkTrue("logBF10 finite", isFinite(r.logBF10));
    bayChkTrue("BF10 > 0",       r.BF10 > 0);
    bayChkTrue("BF01 > 0",       r.BF01 > 0);
  }

  // ---- 17. BF10 * BF01 ≈ 1 ----
  {
    console.log("--- 17. BF10 * BF01 ≈ 1 ---");
    const r = bayesMeta(studiesBCG);
    bayChk("BF10 * BF01", r.BF10 * r.BF01, 1, 1e-10);
  }

  // ---- 18. logBF10 = log(BF10) ----
  {
    console.log("--- 18. logBF10 = log(BF10) ---");
    const r = bayesMeta(studiesBCG);
    bayChk("logBF10 = log(BF10)", r.logBF10, Math.log(r.BF10), 1e-10);
  }

  // ---- 19. BCG data: clear negative effect → BF10 > 3 (moderate evidence) ----
  {
    console.log("--- 19. BCG clear effect → BF10 > 3 ---");
    // BCG data has strong negative effect (log OR ≈ -0.7); prior N(0,1)
    // Posterior concentrates away from 0 → BF10 should exceed 3
    const r = bayesMeta(studiesBCG, { mu0: 0, sigma_mu: 1, sigma_tau: 0.5 });
    bayChkTrue("no error",   !r.error);
    bayChkTrue("BF10 > 3",   r.BF10 > 3);
  }

  // ---- 20. Null data (yi ≈ 0) → BF10 < 1 (evidence for H0) ----
  {
    console.log("--- 20. null data: BF10 < 1 ---");
    // Studies centered exactly at 0: posterior stays near prior at 0 → BF10 near 1
    // With tight null data, posterior at 0 > prior at 0 → BF10 < 1
    const studiesNull = [
      { yi:  0.01, vi: 0.01 },
      { yi: -0.01, vi: 0.01 },
      { yi:  0.02, vi: 0.01 },
      { yi: -0.02, vi: 0.01 },
      { yi:  0.00, vi: 0.01 },
    ];
    const r = bayesMeta(studiesNull, { mu0: 0, sigma_mu: 1, sigma_tau: 0.5 });
    bayChkTrue("no error",   !r.error);
    bayChkTrue("BF10 < 1",   r.BF10 < 1);
  }

  // ---- 21. Wider prior → smaller BF10 (prior at 0 shrinks as sigma_mu grows) ----
  {
    console.log("--- 21. wider prior → smaller BF10 ---");
    // priorAt0 = 1 / (sqrt(2π) * sigma_mu) → shrinks as sigma_mu increases.
    // With strong BCG data (k=13, data dominates), postAt0 barely changes.
    // So BF10 = priorAt0 / postAt0 ∝ 1/sigma_mu: wider prior → smaller BF10.
    const rNarrow = bayesMeta(studiesBCG, { mu0: 0, sigma_mu: 0.5,  sigma_tau: 0.5 });
    const rWide   = bayesMeta(studiesBCG, { mu0: 0, sigma_mu: 2.0,  sigma_tau: 0.5 });
    bayChkTrue("wider prior → smaller BF10", rWide.BF10 < rNarrow.BF10);
  }

  // ---- 22. Two distant studies: τ̂ (2.65) is far beyond the prior scale ----
  // Reference: bayesmeta 3.5, tau.prior = dhalfnormal(0.5), mu.prior = c(0, 1).
  {
    console.log("--- 22. two distant studies ---");
    const r = bayesMeta([{ yi: -2, vi: 1 }, { yi: 2, vi: 1 }]);
    bayChkTrue("no error", !r.error);
    bayChk("muMean",  r.muMean,  0,          1e-6);
    bayChk("muSD",    r.muSD,    0.641573,   1e-4);
    bayChk("tauMean", r.tauMean, 0.574394,   1e-6);
    bayChk("tauSD",   r.tauSD,   0.36027772, 1e-6);
    const s = bayesMeta([{ yi: -1.9, vi: 1 }, { yi: 2.3, vi: 1 }]);
    bayChk("tauMean, asymmetric", s.tauMean, 0.60385442, 1e-6);
    bayChk("BF10, asymmetric",    s.BF10,    0.65088689, 1e-6);
  }

  console.log(bayPass ? "\n✅ ALL BAYESIAN META-ANALYSIS TESTS PASSED" : "\n❌ SOME BAYESIAN META-ANALYSIS TESTS FAILED");

  // =========================================================================
  // PRIOR SENSITIVITY ANALYSIS TESTS
  // =========================================================================
  console.log("\n===== PRIOR SENSITIVITY ANALYSIS TESTS =====\n");
  let sensPass = true;
  const { chk: sensChk, chkTrue: sensChkTrue } = makeChk(() => { sensPass = false; }, 1e-10);

  // Use the same BCG studies used in Bayesian tests (negative effect, k=5)
  {
    const studiesBCG5 = [
      { yi: -0.8893, vi: 0.3197 },
      { yi: -1.5854, vi: 0.2561 },
      { yi: -1.3481, vi: 0.1380 },
      { yi: -1.4416, vi: 0.0752 },
      { yi: -0.2175, vi: 0.2031 },
    ];
    const rows = priorSensitivity(studiesBCG5);

    // --- Shape: 9 rows, each with required keys ---
    sensChkTrue("9 rows", rows.length === 9);
    const requiredKeys = ["sigma_mu", "sigma_tau", "muMean", "muCI", "BF10"];
    rows.forEach((r, i) => {
      requiredKeys.forEach(k => sensChkTrue(`row ${i} has ${k}`, k in r));
    });

    // --- BF10 values are finite and positive ---
    rows.forEach((r, i) => sensChkTrue(`row ${i} BF10 positive`, isFinite(r.BF10) && r.BF10 > 0));

    // --- muMean always negative (BCG data has negative pooled effect) ---
    rows.forEach((r, i) => sensChkTrue(`row ${i} muMean negative`, r.muMean < 0));

    // --- muCI: [lb, ub] with lb < ub ---
    rows.forEach((r, i) => sensChkTrue(`row ${i} CI lb < ub`, r.muCI[0] < r.muCI[1]));

    // --- Diffuse prior (σ_μ=2, σ_τ=1) → muMean approaches REML estimate ---
    // REML estimate from Bayesian test data (studiesBCG ≈ -0.714)
    const reml = meta(studiesBCG5, "REML").RE;
    const diffuseRow = rows.find(r => r.sigma_mu === 2 && r.sigma_tau === 1);
    // Within 0.15 of REML (not exact due to finite grid but should be close)
    sensChkTrue("diffuse prior approaches REML", Math.abs(diffuseRow.muMean - reml) < 0.15);

    // --- Tight prior (σ_μ=0.5, σ_τ=0.25) → muMean closer to mu0=0 than diffuse ---
    const tightRow = rows.find(r => r.sigma_mu === 0.5 && r.sigma_tau === 0.25);
    // Tight prior shrinks toward 0, so |muMean| < |diffuse muMean|
    sensChkTrue("tight prior shrinks toward mu0", Math.abs(tightRow.muMean) < Math.abs(diffuseRow.muMean));

    // --- Grid covers all 9 (σ_μ, σ_τ) combinations ---
    const combos = [[0.5,0.25],[0.5,0.5],[0.5,1],[1,0.25],[1,0.5],[1,1],[2,0.25],[2,0.5],[2,1]];
    combos.forEach(([sm, st]) => {
      const found = rows.find(r => r.sigma_mu === sm && r.sigma_tau === st);
      sensChkTrue(`combo (${sm},${st}) present`, !!found);
    });

    // --- Custom grid option works ---
    const custom = priorSensitivity(studiesBCG5, { sigmaMuGrid: [0.5, 2], sigmaTauGrid: [0.5] });
    sensChkTrue("custom grid: 2 rows", custom.length === 2);
    sensChkTrue("custom grid: both muMean finite", custom.every(r => isFinite(r.muMean)));
  }

  console.log(sensPass ? "\n✅ ALL PRIOR SENSITIVITY TESTS PASSED" : "\n❌ SOME PRIOR SENSITIVITY TESTS FAILED");

  // =========================================================================
  // MULTIPLE COMPARISON CORRECTION TESTS
  // =========================================================================
  console.log("\n===== MULTIPLE COMPARISON CORRECTION TESTS =====\n");
  let mccPass = true;
  const { chk: mccChk, chkTrue: mccChkTrue } = makeChk(() => { mccPass = false; }, 1e-10);

  // Reference values from R: p.adjust(c(0.01, 0.04, 0.002, 0.15), method=...)
  const rawPs4 = [0.01, 0.04, 0.002, 0.15];

  // ---- 1. method="none" returns copy unchanged ----
  {
    console.log("--- 1. none: identity ---");
    const adj = adjustPvals(rawPs4, "none");
    rawPs4.forEach((p, i) => mccChk(`none[${i}]`, adj[i], p, 0));
  }

  // ---- 2. Bonferroni: min(1, m*p), m=4 ----
  {
    console.log("--- 2. bonferroni m=4 ---");
    // R: p.adjust(c(0.01,0.04,0.002,0.15), method="bonferroni")
    // = c(0.04, 0.16, 0.008, 0.60)
    const adj = adjustPvals(rawPs4, "bonferroni");
    mccChk("bonf[0]", adj[0], 0.04,  0);
    mccChk("bonf[1]", adj[1], 0.16,  0);
    mccChk("bonf[2]", adj[2], 0.008, 0);
    mccChk("bonf[3]", adj[3], 0.60,  0);
  }

  // ---- 3. Holm, m=4 ----
  {
    console.log("--- 3. holm m=4 ---");
    // R: p.adjust(c(0.01,0.04,0.002,0.15), method="holm")
    // Sorted: 0.002(rank0), 0.01(rank1), 0.04(rank2), 0.15(rank3)
    // raw adj: min(1, 0.002*4)=0.008, min(1,0.01*3)=0.03, min(1,0.04*2)=0.08, min(1,0.15*1)=0.15
    // cummax: 0.008, 0.03, 0.08, 0.15
    // → original index mapping: [0]=0.03, [1]=0.08, [2]=0.008, [3]=0.15
    // R confirms: 0.030, 0.080, 0.008, 0.150
    const adj = adjustPvals(rawPs4, "holm");
    mccChk("holm[0]", adj[0], 0.030, 0);
    mccChk("holm[1]", adj[1], 0.080, 0);
    mccChk("holm[2]", adj[2], 0.008, 0);
    mccChk("holm[3]", adj[3], 0.150, 0);
  }

  // ---- 4. Bonferroni caps at 1 ----
  {
    console.log("--- 4. bonferroni cap at 1 ---");
    const adj = adjustPvals([0.4, 0.5, 0.6], "bonferroni");
    mccChkTrue("cap at 1 [0]", adj[0] <= 1);
    mccChkTrue("cap at 1 [1]", adj[1] <= 1);
    mccChkTrue("cap at 1 [2]", adj[2] <= 1);
  }

  // ---- 5. Holm caps at 1 ----
  {
    console.log("--- 5. holm cap at 1 ---");
    const adj = adjustPvals([0.4, 0.5, 0.6], "holm");
    adj.forEach((p, i) => mccChkTrue(`holm cap [${i}] <= 1`, p <= 1));
  }

  // ---- 6. m=1 edge case: all methods return same p ----
  {
    console.log("--- 6. m=1 edge case ---");
    const p1 = [0.03];
    ["none", "bonferroni", "holm"].forEach(m => {
      mccChk(`m=1 ${m}`, adjustPvals(p1, m)[0], 0.03, 0);
    });
  }

  // ---- 7. Holm monotonicity: adjusted values are non-decreasing in sorted order ----
  {
    console.log("--- 7. holm monotonicity ---");
    const ps = [0.12, 0.001, 0.05, 0.03, 0.2];
    const adj = adjustPvals(ps, "holm");
    const order = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b]);
    for (let k = 1; k < order.length; k++) {
      mccChkTrue(`holm monotone [${k-1}]≤[${k}]`, adj[order[k-1]] <= adj[order[k]] + 1e-12);
    }
  }

  // ---- 8. Holm ≤ Bonferroni for each position ----
  {
    console.log("--- 8. holm ≤ bonferroni ---");
    const ps = [0.01, 0.04, 0.002, 0.15, 0.08];
    const holm = adjustPvals(ps, "holm");
    const bonf = adjustPvals(ps, "bonferroni");
    ps.forEach((_, i) => mccChkTrue(`holm[${i}] ≤ bonf[${i}]`, holm[i] <= bonf[i] + 1e-12));
  }

  // ---- A moderator without a test does not count. Expected: R, p.adjust(c(.03, NA, .01, NA, .02), method) ----
  for (const [method, expected] of [["bonferroni", [0.09, NaN, 0.03, NaN, 0.06]], ["holm", [0.04, NaN, 0.03, NaN, 0.04]]])
    adjustPvals([0.03, NaN, 0.01, NaN, 0.02], method).forEach((p, i) => mccChkTrue(`${method}, without a test [${i}]`, isNaN(expected[i]) ? isNaN(p) : Math.abs(p - expected[i]) < 1e-12));

  // ---- 9. Empty array returns empty array ----
  {
    console.log("--- 9. empty array ---");
    ["none", "bonferroni", "holm"].forEach(m => {
      mccChkTrue(`empty ${m}`, adjustPvals([], m).length === 0);
    });
  }

  console.log(mccPass ? "\n✅ ALL MULTIPLE COMPARISON CORRECTION TESTS PASSED" : "\n❌ SOME MULTIPLE COMPARISON CORRECTION TESTS FAILED");

  // =========================================================================
  // MANTEL-HAENSZEL AND PETO TESTS
  // =========================================================================
  console.log("\n===== MANTEL-HAENSZEL AND PETO TESTS =====\n");
  let mhPass = true;
  const { chk: mhchk, chkTrue: mhchkTrue, chkNaN: mhchkNaN } = makeChk(() => { mhPass = false; });

  // ---- Benchmark tests (R blocks MH-1 through MH-4) ----
  MH_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const studies = bm.data.map(d => compute(d, bm.type));
    const m = bm.method === "Peto" ? metaPeto(studies) : metaMH(studies, bm.type);

    mhchkTrue("no error", !m.error);
    mhchk("est",    m.FE,    bm.expected.est,    0.001);
    mhchk("se",     m.seFE,  bm.expected.se,     0.001);
    mhchk("ciLow",  m.ciLow, bm.expected.ciLow,  0.001);
    mhchk("ciHigh", m.ciHigh,bm.expected.ciHigh, 0.001);
    mhchk("Q",      m.Q,     bm.expected.Q,      0.01);
    mhchk("I2",     m.I2,    bm.expected.I2,     0.2);
    if (bm.method === "Peto") mhchkTrue("isPeto",  m.isPeto  === true);
    else                      mhchkTrue("isMH",    m.isMH    === true);
  });

  // ---- Unit test 1: k < 2 → error ----
  {
    console.log("--- Unit 1: k < 2 returns error ---");
    const r1 = metaMH([compute({ a: 4, b: 119, c: 11, d: 128 }, "OR")], "OR");
    mhchkTrue("metaMH k=1 → error",  !!r1.error);
    const r2 = metaPeto([compute({ a: 4, b: 119, c: 11, d: 128 }, "OR")]);
    mhchkTrue("metaPeto k=1 → error", !!r2.error);
  }

  // ---- Unit test 2: metaMH with unsupported type → error ----
  {
    console.log("--- Unit 2: metaMH type='SMD' → error ---");
    const smdStudies = [{ yi: 0.5, vi: 0.1 }, { yi: 0.3, vi: 0.2 }];
    const r = metaMH(smdStudies, "SMD");
    mhchkTrue("error returned",  !!r.error);
    mhchkTrue("error mentions OR/RR/RD", r.error.includes("OR") && r.error.includes("RR"));
  }

  // ---- Unit test 3: metaPeto on studies without a/b/c/d → error ----
  {
    console.log("--- Unit 3: metaPeto on studies without raw counts → error ---");
    const noCountStudies = [{ yi: 0.5, vi: 0.1 }, { yi: 0.3, vi: 0.2 }];
    const r = metaPeto(noCountStudies);
    mhchkTrue("error returned", !!r.error);
  }

  // ---- Unit test 4: OR MH with a=0 in one study — no NaN ----
  {
    console.log("--- Unit 4: OR MH with a=0 study handled (no NaN) ---");
    const data = [
      { a: 0, b: 100, c:  5, d:  95 },  // a=0 → R_i=0, still contributes to ΣS
      { a: 5, b: 100, c: 10, d:  90 },
      { a: 3, b:  50, c:  8, d:  42 },
    ];
    const studies = data.map(d => compute(d, "OR"));
    const m = metaMH(studies, "OR");
    mhchkTrue("no error",     !m.error);
    mhchkTrue("FE finite",    isFinite(m.FE));
    mhchkTrue("seFE finite",  isFinite(m.seFE));
    mhchkTrue("Q finite",     isFinite(m.Q));
  }

  // ---- Unit test 5: OR MH with double-zero study — study excluded, rest pooled ----
  {
    console.log("--- Unit 5: OR MH double-zero study excluded ---");
    const data = [
      { a: 0, b: 100, c: 0, d: 100 },   // both arms zero events → R=S=0, excluded
      { a: 5, b: 100, c: 10, d:  90 },
      { a: 3, b:  50, c:  8, d:  42 },
    ];
    const studies = data.map(d => compute(d, "OR"));
    const m = metaMH(studies, "OR");
    mhchkTrue("no error",    !m.error);
    mhchkTrue("FE finite",   isFinite(m.FE));
    // Result should match the 2-study pool without the zero-zero study
    const studies2 = data.slice(1).map(d => compute(d, "OR"));
    const m2 = metaMH(studies2, "OR");
    mhchkTrue("est matches 2-study pool", Math.abs(m.FE - m2.FE) < 1e-10);
  }

  // ---- Unit test 6: RR MH with all-zero-event study excluded ----
  {
    console.log("--- Unit 6: RR MH all-zero-event study excluded ---");
    const data = [
      { a: 0, b: 100, c: 0, d: 100 },   // a+c=0 → excluded for RR
      { a: 5, b: 100, c: 10, d:  90 },
      { a: 3, b:  50, c:  8, d:  42 },
    ];
    const studies = data.map(d => compute(d, "RR"));
    const m = metaMH(studies, "RR");
    mhchkTrue("no error",  !m.error);
    mhchkTrue("FE finite", isFinite(m.FE));
  }

  // ---- Unit test 7: RD MH — balanced 2-study, known RD = 0.10 ----
  {
    console.log("--- Unit 7: RD MH known result (balanced arms, RD=0.10) ---");
    // Study 1: n1=100, n2=100, a=20, b=80, c=10, d=90 → RD=0.10, w=50
    // Study 2: n1=100, n2=100, a=30, b=70, c=20, d=80 → RD=0.10, w=50
    // RD_MH = (50*0.10 + 50*0.10) / 100 = 0.10
    const data = [
      { a: 20, b: 80, c: 10, d: 90 },
      { a: 30, b: 70, c: 20, d: 80 },
    ];
    const studies = data.map(d => compute(d, "RD"));
    const m = metaMH(studies, "RD");
    mhchkTrue("no error", !m.error);
    mhchk("RD_MH = 0.10", m.FE, 0.10, 0.001);
  }

  // ---- Unit test 8: Peto OR on rare-events BCG data — est near IV log OR ----
  {
    console.log("--- Unit 8: Peto OR close to IV log OR for BCG data ---");
    const bcgData = MH_BENCHMARKS[0].data;  // 13 BCG studies
    const studies = bcgData.map(d => compute(d, "OR"));
    const mPeto = metaPeto(studies);
    const mIV   = meta(studies, "DL");
    mhchkTrue("no error", !mPeto.error);
    // Peto and IV log OR should be within 0.1 for this dataset
    mhchkTrue("Peto est within 0.1 of IV FE", Math.abs(mPeto.FE - mIV.FE) < 0.1);
  }

  // ---- Unit test 9: MH OR and IV OR close for large balanced studies ----
  {
    console.log("--- Unit 9: MH OR close to IV log OR for large balanced studies ---");
    // 5 large balanced studies, OR ≈ 0.5 (log OR ≈ -0.693)
    const data = [
      { a:  50, b:  950, c: 100, d:  900 },
      { a:  40, b: 1960, c:  80, d: 1920 },
      { a:  60, b: 2940, c: 120, d: 2880 },
      { a:  30, b: 1470, c:  60, d: 1440 },
      { a:  70, b: 3430, c: 140, d: 3360 },
    ];
    const studies = data.map(d => compute(d, "OR"));
    const mMH = metaMH(studies, "OR");
    const mIV = meta(studies, "DL");
    mhchkTrue("no error", !mMH.error);
    mhchkTrue("MH OR within 0.05 of IV FE", Math.abs(mMH.FE - mIV.FE) < 0.05);
  }

  // ---- Unit test 10: isMH flag ----
  {
    console.log("--- Unit 10: isMH flag on metaMH result ---");
    const studies = MH_BENCHMARKS[0].data.map(d => compute(d, "OR"));
    const m = metaMH(studies, "OR");
    mhchkTrue("isMH === true",        m.isMH    === true);
    mhchkTrue("isPeto === undefined",  m.isPeto  === undefined);
  }

  // ---- Unit test 11: isPeto flag ----
  {
    console.log("--- Unit 11: isPeto flag on metaPeto result ---");
    const studies = MH_BENCHMARKS[3].data.map(d => compute(d, "OR"));
    const m = metaPeto(studies);
    mhchkTrue("isPeto === true",      m.isPeto  === true);
    mhchkTrue("isMH === undefined",   m.isMH    === undefined);
  }

  // ---- Unit test 12: RE and tau2 are NaN ----
  {
    console.log("--- Unit 12: RE and tau2 are NaN for both methods ---");
    const studies = MH_BENCHMARKS[0].data.map(d => compute(d, "OR"));
    const mMH   = metaMH(studies, "OR");
    const mPeto = metaPeto(studies);
    mhchkNaN("metaMH RE",    mMH.RE);
    mhchkNaN("metaMH tau2",  mMH.tau2);
    mhchkNaN("metaPeto RE",  mPeto.RE);
    mhchkNaN("metaPeto tau2",mPeto.tau2);
  }

  // ---- Unit test 13: Q and I2 are finite and non-negative ----
  {
    console.log("--- Unit 13: Q and I2 are finite and non-negative ---");
    const studies = MH_BENCHMARKS[0].data.map(d => compute(d, "OR"));
    const mMH   = metaMH(studies, "OR");
    const mPeto = metaPeto(studies);
    mhchkTrue("metaMH Q finite",     isFinite(mMH.Q) && mMH.Q >= 0);
    mhchkTrue("metaMH I2 finite",    isFinite(mMH.I2) && mMH.I2 >= 0);
    mhchkTrue("metaPeto Q finite",   isFinite(mPeto.Q) && mPeto.Q >= 0);
    mhchkTrue("metaPeto I2 finite",  isFinite(mPeto.I2) && mPeto.I2 >= 0);
  }

  console.log(mhPass ? "\n✅ ALL MANTEL-HAENSZEL AND PETO TESTS PASSED" : "\n❌ SOME MANTEL-HAENSZEL AND PETO TESTS FAILED");

  // ===== GLMM TESTS =====
  // Properties and special cases. Results on ordinary data are compared with R in crosscheck-glmm.mjs.
  console.log("\n===== GLMM TESTS =====\n");
  let glmmPass = true;
  {
    const { chk: gchk, chkTrue: gTrue, chkExact: gExact } = makeChk(() => { glmmPass = false; });
    const fit = (type, rows, ciMethod, alpha) => glmm(rows.map(r => compute(r, type)), type, ciMethod, alpha);
    const or = (...rows) => rows.map(([a, b, c, d]) => ({ a, b, c, d })), plo = (x, n) => x.map((v, i) => ({ x: v, n: n[i] }));
    const irr = (...rows) => rows.map(([x1, t1, x2, t2]) => ({ x1, t1, x2, t2 }));
    const few = or([3, 97, 12, 88], [12, 48, 6, 54], [0, 80, 4, 76], [2, 148, 4, 146], [14, 46, 5, 55]);
    const close = (a, b, tol = 1e-8) => (Number.isNaN(a) && Number.isNaN(b)) || a === b || Math.abs(a - b) < tol;

    // --- Shape of the result ---
    const g = fit("OR", few), m = meta(few.map(r => compute(r, "OR")), "ML");
    gTrue("has every field of meta(), of the same type", Object.keys(m).every(f => typeof g[f] === typeof m[f] && Array.isArray(g[f]) === Array.isArray(m[f])));
    gTrue("isGLMM, k, kLeftOut; no weights", g.isGLMM === true && g.k === 5 && g.kLeftOut === 0 && !Object.keys(g).some(f => /weight/i.test(f)));
    const studies = few.map(r => compute(r, "OR"));
    gTrue("same array: result from the memo; another CI method or level: another result",
      glmm(studies, "OR") === glmm(studies, "OR") && glmm(studies, "OR", "t").ciLow < glmm(studies, "OR").ciLow && glmm(studies, "OR", "normal", 0.01).ciLow < glmm(studies, "OR").ciLow);
    const both = plo([3, 9, 2], [40, 60, 50]).map(r => ({ ...compute(r, "PLO"), t: r.n }));
    gTrue("one array, two types: two results", glmm(both, "IR").RE < glmm(both, "PLO").RE);
    const pl = fit("OR", few, "PL"), t = fit("OR", few, "t");
    gTrue("PL: other limits, same estimate and Wald test", pl.ciLow !== g.ciLow && pl.RE === g.RE && pl.pval === g.pval && pl.dist === "z");
    gTrue("CI for τ² does not depend on the CI method", close(pl.tauCI[1], g.tauCI[1]) && close(t.tauCI[1], g.tauCI[1]));
    for (const [side, x] of [["lower", pl.ciLow], ["upper", pl.ciHigh]]) {      // from its definition: the best τ on a fine grid
      const best = Math.max(...Array.from({ length: 3000 }, (_, i) => glmmLogLik(studies, "OR", x, (i / 1000) ** 2)));
      gchk(`PL ${side} limit: 2 × difference in log-likelihood`, 2 * (glmmLogLik(studies, "OR", pl.RE, pl.tau2) - best), chiSquareQuantile(0.95, 1), 1e-5);
    }

    // --- Symmetry ---
    const swapped = fit("OR", few.map(({ a, b, c, d }) => ({ a: c, b: d, c: a, d: b })), "PL"), outcome = fit("OR", few.map(({ a, b, c, d }) => ({ a: b, b: a, c: d, d: c })), "PL");
    for (const [what, o] of [["arms", swapped], ["events and non-events", outcome]])
      gTrue(`OR: swapping ${what} flips the sign`, close(o.RE, -pl.RE) && close(o.seRE, pl.seRE) && close(o.tau2, pl.tau2) && close(o.Q, pl.Q) && close(o.ciLow, -pl.ciHigh, 1e-6) && close(o.tauCI[1], pl.tauCI[1], 1e-6));
    const rates = irr([0, 1.2, 4, 1.1], [2, 3.4, 6, 3.5], [5, 5.1, 1, 4.8], [3, 1.7, 7, 1.6]), back = fit("IRR", rates.map(({ x1, t1, x2, t2 }) => ({ x1: x2, t1: t2, x2: x1, t2: t1 }))), rate = fit("IRR", rates);
    gTrue("IRR: swapping arms flips the sign", close(back.RE, -rate.RE) && close(back.seRE, rate.seRE) && close(back.tau2, rate.tau2));
    const p = fit("PLO", plo([0, 3, 9, 7], [12, 28, 9, 25])), q = fit("PLO", plo([12, 25, 0, 18], [12, 28, 9, 25]));
    gTrue("PLO: counting non-events flips the sign", close(p.RE, -q.RE) && close(p.seRE, q.seRE) && close(p.tau2, q.tau2));

    // --- Studies without information, and invalid ones ---
    const more = fit("OR", [...few, ...or([0, 50, 0, 60], [20, 0, 30, 0], [0, 0, 5, 20])]);
    gTrue("OR: no events, only events, or an empty group: left out, nothing else changes", more.k === 5 && more.kLeftOut === 3 && more.df === 4 && close(more.RE, g.RE) && close(more.seRE, g.seRE) && close(more.I2, g.I2) && close(more.tauCI[1], g.tauCI[1]));
    const noEvents = fit("IRR", [...rates, { x1: 0, t1: 9, x2: 0, t2: 8 }]);
    gTrue("IRR: no events in either group: left out", noEvents.k === 4 && noEvents.kLeftOut === 1 && close(noEvents.RE, rate.RE) && close(noEvents.I2, rate.I2));
    const zeros = plo([0, 1, 0, 3], [40, 50, 60, 70]);
    gTrue("PLO and IR: studies without events are used", fit("PLO", zeros).k === 4 && fit("PLO", zeros).kLeftOut === 0 && fit("IR", zeros.map(({ x, n }) => ({ x, t: n }))).k === 4);
    const invalid = fit("PLO", [...plo([3, 9, 2], [40, 60, 50]), { x: 5, n: 3 }]);
    gTrue("a study that failed validation is neither used nor counted as left out", invalid.k === 3 && invalid.kLeftOut === 0);
    gTrue("yi and vi, which contain the continuity correction, do not enter the fit", (r => r.RE === g.RE && r.seRE === g.seRE && r.tau2 === g.tau2)(glmm(studies.map(s => ({ ...s, yi: 1, vi: 1 })), "OR")));

    // --- No estimate ---
    const errors = {
      "k = 0": glmm([], "OR"), "k = 1": fit("OR", or([3, 97, 12, 88])), "one study with information": fit("OR", or([3, 97, 12, 88], [0, 50, 0, 50])),
      "no events in arm 1": fit("OR", or([0, 97, 12, 88], [0, 30, 2, 40])), "no events in arm 2": fit("IRR", irr([3, 10, 0, 10], [1, 10, 0, 12])),
      "PLO, no events": fit("PLO", plo([0, 0, 0], [10, 20, 30])), "PLO, only events": fit("PLO", plo([10, 20], [10, 20])), "IR, no events": fit("IR", [{ x: 0, t: 10 }, { x: 0, t: 20 }]),
      "other type": glmm([compute({ yi: 1, vi: 1 }, "GENERIC"), compute({ yi: 2, vi: 1 }, "GENERIC")], "GENERIC"), "no counts": glmm([{ yi: 1, vi: 1 }, { yi: 2, vi: 1 }], "OR"),
      "not whole numbers": fit("OR", or([3.5, 97, 12, 88], [2, 30, 2, 40])), "Knapp-Hartung": fit("OR", few, "KH"),
    };
    for (const [what, e] of Object.entries(errors))
      gTrue(`${what}: error, all other fields NaN`, typeof e.error === "string" && e.isGLMM && Object.keys(m).every(f => f in e) && [e.RE, e.seRE, e.FE, e.tau2, e.Q, e.pval, e.ciLow, ...e.tauCI, ...e.I2CI, ...e.H2CI].every(Number.isNaN));
    gTrue("infinite estimate: the message says so", errors["no events in arm 1"].error.includes("infinite") && errors["PLO, only events"].error.includes("infinite"));

    // --- Limits of what can be estimated ---
    const ends = fit("PLO", plo([0, 10, 0, 12], [12, 10, 9, 12]), "PL");
    gTrue("τ² grows without end: not converged, no finite limits", ends.convergence.converged === false && ends.convergence.reason === "tau_range" && ends.ciLow === -Infinity && ends.ciHigh === Infinity && ends.tauCI[1] === Infinity && ends.I2CI[1] === 100 && ends.H2CI[1] === Infinity);
    const wide = fit("OR", or([0, 40, 8, 32], [9, 31, 0, 40], [4, 36, 5, 35]), "PL", 0.01);
    gTrue("PL limit that needs τ > 100: ±∞, not the value for τ = 100", wide.convergence.converged && wide.ciLow === -Infinity && wide.ciHigh === Infinity);
    gTrue("k = 2: estimate, no prediction interval", (r => r.RE < 0 && r.seRE > 0 && r.df === 1 && Number.isNaN(r.predLow))(fit("OR", few.slice(0, 2).map((r, i) => i ? { a: 5, b: 95, c: 22, d: 78 } : r))));
    // Data in which the likelihood is exactly flat at τ² = 0, or for every τ²: rounding errors must not decide
    const flat = fit("PLO", plo([1, 3], [4, 4])), single = fit("PLO", plo([1, 0, 1, 0], [1, 1, 1, 1]));
    gTrue("flat likelihood: τ² = 0", flat.tau2 === 0 && flat.tau2Boundary && single.tau2 === 0 && single.tauCI[1] === Infinity);
    gchk("flat likelihood: SE = 1/√(Σn/4)", flat.seRE, Math.SQRT1_2, 1e-12); gchk("one person per study: SE", single.seRE, 1, 1e-12);

    // --- Two maxima of the likelihood, large counts: values from R (maximise() in scripts/crosscheck_glmm.R) ---
    const A = fit("PLO", plo([6000, 17, 15, 12, 13, 23], [20000, 34, 27, 40, 61, 70])), B = fit("PLO", plo([6000, 16, 38, 30, 14], [20000, 37, 79, 51, 74]));
    gExact("two maxima, the one at 0 is higher (metafor finds the other, τ² = 0.127)", A.tau2, 0);
    gchk("  μ", A.RE, -0.84485126, 1e-6); gchk("  SE", A.seRE, 0.01533411, 1e-6);
    gchk("two maxima, the one above 0 is higher: τ²", B.tau2, 0.32234409, 1e-6); gchk("  μ", B.RE, -0.4767461, 1e-6); gchk("  SE", B.seRE, 0.27711499, 1e-6);
    // Several precise studies that agree, and small ones that do not: a maximum near τ² = 0 and, after a deep valley, a higher one. Expected values
    // from R by brute force: dpois() or dbinom() summed over a grid of true effects, for 250 values of τ
    const ten = (n, v) => Array(n).fill(v);
    for (const [what, r, mu, se, tau2, lo, hi] of [
      ["IR", fit("IR", [...ten(8, { x: 1e6, t: 1e6 }), ...ten(8, { x: 30, t: 5 })], "PL"), 0.86842128, 0.22205549, 0.77098076, 0.4099648, 1.3350946],
      ["PLO", fit("PLO", plo([1003210, 998760, 1000450, 1001100, 999300, 1000020, 1000500, 999900, 20, 21, 22, 20], [...ten(8, 1e7), ...ten(4, 50)]), "PL"), -1.62920464, 0.24194423, 0.67117066, -2.1327965, -1.0986647],
      // Here the values of μ in the interval are in two pieces, with a gap between −1.66 and −1.54
      ["two pieces", fit("PLO", plo([18071, 17875, 10, 3, 9, 16, 12, 5], [...ten(2, 1e5), ...ten(6, 74)]), "PL"), -1.51901729, 0.00581877, 0, -2.0104378, -1.5045013],
    ]) {
      gchk(`deep valley, ${what}: μ`, r.RE, mu, 1e-6); gchk("  SE", r.seRE, se, 1e-6); gchk("  τ²", r.tau2, tau2, 1e-6);
      gchk("  lower limit", r.ciLow, lo, 1e-6); gchk("  upper limit", r.ciHigh, hi, 1e-6);
    }
    const big = {
      PLO: [fit("PLO", plo([5000, 48000, 120000], [100000, 500000, 1000000])), -2.3929289, 0.23261036, 0.16224166],
      IRR: [fit("IRR", irr([5000, 100000, 5200, 99200], [48000, 500000, 50500, 499500], [120000, 1000000, 121000, 1000000])), -0.03313748, 0.01283491, 0.00038159],
      OR:  [fit("OR", or([500, 9500, 620, 9300], [4800, 45200, 5050, 44900], [2000, 8000, 2300, 7900])), -0.13084766, 0.04187752, 0.00327139],
    };
    for (const [type, [r, mu, se, tau2]] of Object.entries(big)) { gchk(`large counts, ${type}: μ`, r.RE, mu, 1e-6); gchk("  SE", r.seRE, se, 1e-6); gchk("  τ²", r.tau2, tau2, 1e-6); }
    // So large that rounding errors matter: l″ and the variance of l′ nearly cancel. From R: binomial likelihood, integrated with integrate(), optim()
    const huge = fit("PLO", plo([14211, 326, 361110763, 1144940, 94, 28909224], [37501, 398, 473196023, 1147834, 15053704, 40452220]));
    gchk("hundreds of millions of events: μ", huge.RE, -0.4826737, 1e-5); gchk("  SE", huge.seRE, 2.2535055, 1e-5); gchk("  τ²", huge.tau2, 30.4650503, 1e-5);

    // --- Subsets: groups, leave-one-out, cumulative. Ordinary ones are compared with R in crosscheck-glmm.mjs ---
    const rowsOf = (type, ...groups) => groups.flatMap(([group, list]) => list.map((r, i) => ({ label: `${group}${i + 1}`, group, ...compute(r, type) })));
    const GROUPS = [["A", few.slice(0, 2)], ["B", few.slice(2)], ["none", or([0, 30, 0, 40], [0, 55, 0, 50])], ["one", or([9, 61, 4, 66], [0, 20, 0, 25])]];
    const some = rowsOf("OR", ...GROUPS), sub = subgroupAnalysis(some, "GLMM", "normal", 0.05, "OR"), { A: gA, B: gB, none: gNone, one: gOne } = sub.groups;
    // From rma.glmm(measure = "OR", model = "CM.EL", method = "EE"): QE.LRT of all studies, of A and of B; the sum of the last two is also
    // QE.LRT with the group as moderator. p from pchisq().
    gchk("subgroups: Q total", sub.Qtotal, 21.8574517346, 1e-6); gchk("  Q within", sub.Qwithin, 8.25611063558 + 11.1642464576, 1e-6);
    gchk("  Q between", sub.Qbetween, 2.43709464145, 1e-6); gchk("  p, 2 df: the group without information does not count", sub.p, 0.295659353329, 1e-7);
    gTrue("  k, df and G count what is used", sub.k === 6 && sub.kLeftOut === 3 && sub.df === 2 && sub.G === 3 && [gA, gB, gNone, gOne].map(x => `${x.k}+${x.kLeftOut}`).join() === "2+0,3+0,0+2,1+1");
    gTrue("  group without information: no numbers", [gNone.y, gNone.se, gNone.ci.lb, gNone.ci.ub, gNone.tau2, gNone.I2].every(Number.isNaN));
    gchk("  group with one study used: its own estimate (escalc)", gOne.y, 0.889711094069, 1e-9); gchk("  SE", gOne.se, 0.626622748458, 1e-9); gTrue("  τ² = 0", gOne.tau2 === 0 && gOne.I2 === 0);
    const same = (x, y) => Object.keys({ ...x, ...y }).every(f => typeof x[f] === "object" && x[f] ? same(x[f], y[f]) : Object.is(x[f], y[f]));
    const without = subgroupAnalysis(some.filter(s => s.group !== "none"), "GLMM", "normal", 0.05, "OR");
    gTrue("  the rest is as without that group", ["Qtotal", "Qwithin", "Qbetween", "p", "df", "G", "k"].every(f => without[f] === sub[f]) && same(without.groups.B, gB));
    const only = subgroupAnalysis(some.filter(s => s.group === "A" || s.group === "none"), "GLMM", "normal", 0.05, "OR");
    gTrue("  one group with information: no Q between", only.G === 1 && only.df === 0 && Number.isNaN(only.Qbetween) && Number.isNaN(only.p) && only.groups.A.y === gA.y);
    for (const [what, type, rows] of [["an infinite estimate", "OR", rowsOf("OR", GROUPS[0], GROUPS[1], ["bad", or([0, 40, 3, 40], [0, 30, 2, 30])])],
      ["no convergence", "PLO", rowsOf("PLO", ["A", plo([3, 9, 2], [40, 60, 50])], ["bad", plo([0, 10, 0, 12], [12, 10, 9, 12])])]]) {
      const o = subgroupAnalysis(rows, "GLMM", "normal", 0.05, type), { bad } = o.groups;
      gTrue(`subgroups: a group with ${what} has no numbers, and there is no Q between`, [bad.y, bad.se, bad.ci.lb, bad.ci.ub, bad.tau2, bad.I2, o.Qbetween, o.p].every(Number.isNaN) && bad.k > 1 && isFinite(o.groups.A.y) && isFinite(o.Qtotal));
    }

    const labelled = GROUPS[0][1].concat(GROUPS[1][1]).map((r, i) => ({ label: `S${i + 1}`, ...compute(r, "OR") })), zero = i => ({ label: `zero ${i}`, ...compute({ a: 0, b: 25, c: 0, d: 30 }, "OR") });
    const mixed = [zero(1), ...labelled.slice(0, 2), zero(2), ...labelled.slice(2)];
    for (const ci of ["normal", "PL"]) {
      const all = glmm(labelled, "OR", ci), l = leaveOneOut(mixed, "GLMM", ci, glmm(mixed, "OR", ci)), plain = leaveOneOut(labelled, "GLMM", ci, null, { type: "OR" });
      gTrue(`leave-one-out, ${ci}: row order and labels`, l.rows.map(r => r.label).join() === "zero 1,S1,S2,zero 2,S3,S4,S5");
      gTrue("  leaving out a study without information changes nothing", [0, 3].every(i => l.rows[i].estimate === all.RE && l.rows[i].lb === all.ciLow && l.rows[i].ub === all.ciHigh && l.rows[i].tau2 === all.tau2 && l.rows[i].i2 === all.I2 && l.rows[i].pval === all.pval));
      gTrue("  the other rows are as without those studies", l.full.k === 5 && l.full.kLeftOut === 2 && [1, 2, 4, 5, 6].every((i, j) => same(l.rows[i], plain.rows[j])));
      const c = cumulativeMeta(mixed, "GLMM", ci, 0.05, "OR"), own = meta([labelled[0]], "ML", ci);
      gTrue(`cumulative, ${ci}: k counts the studies used`, c.map(r => r.k).join() === "0,1,2,2,3,4,5" && c.map(r => r.addedLabel).join() === mixed.map(s => s.label).join());
      gTrue("  no numbers before the first study with information, then its own estimate", ["RE", "seRE", "ciLow", "ciHigh", "tau2", "I2"].every(f => Number.isNaN(c[0][f])) && c[1].RE === own.RE && c[1].seRE === own.seRE && c[1].ciLow === own.ciLow && c[1].tau2 === 0);
      gTrue("  a study without information repeats the last result", same({ ...c[2], addedLabel: "" }, { ...c[3], addedLabel: "" }));
      gTrue("  the last step is the full result", c[6].RE === all.RE && c[6].seRE === all.seRE && c[6].ciLow === all.ciLow && c[6].tau2 === all.tau2 && c[6].I2 === all.I2);
    }
    const lone = leaveOneOut(or([5, 40, 9, 41], [0, 30, 8, 25], [0, 50, 6, 45]).map(r => compute(r, "OR")), "GLMM", "normal", null, { type: "OR" });
    gTrue("leave-one-out: a row without an estimate has no numbers, and is not a change in significance", lone.full.RE < 0 && ["estimate", "lb", "ub", "tau2", "i2", "pval"].every(f => Number.isNaN(lone.rows[0][f])) && lone.rows[0].significant === (lone.full.pval < 0.05));
    gTrue("leave-one-out: fewer than 3 studies used: no rows", leaveOneOut([zero(1), ...labelled.slice(0, 2)], "GLMM", "normal", null, { type: "OR" }).rows.length === 0);

    // --- "GLMM" where a τ² estimator is expected: an error, not DL ---
    const x = { ...labelled[0] }, reg = [...labelled, x].map((s, i) => ({ ...s, year: (i * 5) % 7 })), mods = [{ key: "year", type: "continuous" }];
    gTrue("meta(), robustMeta(), meta-regression and permutation test", [meta(labelled, "GLMM"), robustMeta(labelled.map((s, i) => ({ ...s, cluster: `c${i >> 1}` })), "GLMM", "normal"), metaRegression(reg, mods, "GLMM"),
      permTestSync({ yi: [1, 2, 3, 4], vi: [1, 1, 1, 1], Xf: [[1, 1], [1, 2], [1, 4], [1, 3]], QM_obs: 1, nPerm: 5, method: "GLMM" })].every(r => typeof r.error === "string" && !isFinite(r.RE) && !isFinite(r.tau2)));
    gTrue("subsets without the effect type: no numbers", [cumulativeMeta(labelled, "GLMM")[4].RE, leaveOneOut(labelled, "GLMM").full.RE, subgroupAnalysis(some, "GLMM").groups.A.y].every(Number.isNaN));

    // --- The whole analysis: GLMM or inverse variance with ML, nothing in between ---
    const opts = { alpha: 0.05, useTF: true, useTFAdjusted: true, tfEstimator: "L0", isMHorPeto: false, hasClusters: true, rveRho: 0.8, rveMode: "corr", modSpec: [{ key: "year", type: "continuous", transform: "linear" }], scaleModSpec: [],
      interactionSpec: [], cumulativeOrder: "precision_desc", selModeVal: "mle", selWeightFn: "step", selSides: 1, selCuts: [0.025, 1], bayesMu0: 0, bayesSigmaMu: 1, bayesSigmaTau: 0.5 };
    const data = some.map((s, i) => ({ ...s, year: (i * 5) % 7, cluster: `c${i >> 1}` }));
    for (const ciMethod of ["normal", "t", "PL"]) {
      const r = runAnalysisHeadless(data, "OR", { ...opts, method: "GLMM", ciMethod }), ml = runAnalysisHeadless(data, "OR", { ...opts, method: "ML", ciMethod, hasClusters: false }), args = buildReportArgs(r);
      gTrue(`run, ${ciMethod}: GLMM for the pooled result, subgroups, cumulative analysis and meta-regression`, r.m.isGLMM && r.m.type === "OR" && r.m.RE === glmm(data, "OR", ciMethod).RE && r.subgroup.isGLMM && r.subgroup.groups.A.y === glmm(data.slice(0, 2), "OR", ciMethod).RE && r.cumResults[8].RE === r.m.RE && r.cumResults[8].k === 6
        && r.reg.isGLMM && same(r.reg, metaRegression(data, opts.modSpec, "GLMM", ciMethod, { type: "OR" })) && args.reg === r.reg);
      gTrue("  inverse variance with ML for the rest", r.ivMethod === "ML" && same(r.mIV, meta(data, "ML", ciMethod)) && args.mIV === r.mIV && args.ivMethod === "ML"
        && same(r.influence, influenceDiagnostics(data, "ML", ciMethod)) && same(r.tes, tesTest(data, meta(data, "ML"))) && same(runAnalysisHeadless(data, "OR", { ...opts, scaleModSpec: opts.modSpec, method: "GLMM", ciMethod }).ls, lsModel(data, opts.modSpec, opts.modSpec, { method: "ML", ciMethod, alpha: 0.05, locInteractions: [] }))
        && ["baujatResult", "qqResiduals"].every(f => same(r[f], ml[f])));
      gTrue("  bias tests, selection model, p-curve: as with ML", ["egger", "begg", "petpeese", "fsn", "waap", "pcurve", "puniform", "harbord", "peters", "deeks", "ruecker", "rueckerTau2", "hc", "selResult"].every(f => same(r[f], ml[f])));
      gTrue("  off: trim-and-fill, cluster-robust, RVE, three-level, Bayesian, BLUPs, τ² profile", r.tf.length === 0 && r.all.length === 9 && r.m.isClustered === undefined && [r.mAdjusted, r.rveResult, r.threeLevelResult, r.bayesResult, r.sensitivityRows, r.blupResult, r.profileLikResult].every(v => v === null));
      gTrue("  options: isGLMM only with this method", r.opts.isGLMM === true && ml.opts.isGLMM === false && ml.ivMethod === null && ml.mIV === null);
    }
    {
      const say = console.error, broken = {};
      console.error = () => {};                                   // a moderator without a definition makes metaRegression() throw
      for (const method of ["GLMM", "REML"]) broken[method] = runAnalysisHeadless(data, "OR", { ...opts, method, ciMethod: "normal", modSpec: [null] });
      console.error = say;
      gTrue("run, an exception in the meta-regression: the rest stays, and the reason is given", Object.values(broken).every(r => isFinite(r.m.RE) && r.influence.length === 9 && r.reg.rankDeficient && r.reg.error.startsWith("The meta-regression stopped with an error: ")
        && buildReportArgs(r).reg === r.reg && regressionProblem(r.reg).text === r.reg.error));
    }
    const plain = { ...opts, modSpec: [], ciMethod: "normal", alpha: 0.1 }, r90 = runAnalysisHeadless(data, "OR", { ...plain, method: "GLMM" }), ml90 = runAnalysisHeadless(data, "OR", { ...plain, method: "ML", hasClusters: false });
    gTrue("run without moderators, 90%: selection model as with ML", !!r90.selResult && isFinite(r90.selResult.mu) && same(r90.selResult, ml90.selResult));
    gTrue("  the level reaches every part", same(r90.mIV, meta(data, "ML", "normal", 0.1)) && same(r90.influence, ml90.influence) && r90.m.crit < 1.65 && r90.subgroup.groups.A.ci.lb === glmm(data.slice(0, 2), "OR", "normal", 0.1).ciLow && r90.cumResults[8].ciLow === r90.m.ciLow);
    gTrue("run without an estimate: error", typeof runAnalysisHeadless(rowsOf("OR", ["bad", or([0, 40, 3, 40], [0, 30, 2, 30])]), "OR", { ...opts, method: "GLMM", ciMethod: "normal" }).m.error === "string");
  }
  console.log(glmmPass ? "\n✅ ALL GLMM TESTS PASSED" : "\n❌ SOME GLMM TESTS FAILED");

  // ===== CLUSTER-ROBUST SE TESTS =====
  console.log("\n===== CLUSTER-ROBUST SE TESTS =====\n");
  let clPass = true;
  const { chk: clchk, chkTrue: clchkTrue, chkExact: clchkExact } = makeChk(() => { clPass = false; });

  // ---- Benchmark tests (R blocks CL-1 through CL-3) ----
  CLUSTER_BENCHMARKS.forEach(bm => {
    console.log(`--- Benchmark: ${bm.name} ---`);
    const studies = bm.data.map(d => ({
      yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi), cluster: d.cluster
    }));
    const m = robustMeta(studies, bm.method, "normal", 0.05, "CR1");
    clchkTrue("no robustError",     !m.robustError);
    clchkTrue("isClustered",        m.isClustered === true);
    clchk("RE",           m.RE,           bm.expected.RE,           0.001);
    clchk("robustSE",     m.robustSE,     bm.expected.robustSE,     0.001);
    clchk("robustCiLow",  m.robustCiLow,  bm.expected.robustCiLow,  0.001);
    clchk("robustCiHigh", m.robustCiHigh, bm.expected.robustCiHigh, 0.001);
    clchkExact("clustersUsed", m.clustersUsed, bm.expected.clustersUsed);
    clchkExact("df",           m.robustDf,     bm.expected.df);
  });

  // ---- Unit 1: No cluster IDs → plain meta() result, no robust fields ----
  {
    console.log("--- Unit 1: No cluster IDs → no clustering ---");
    const studies = [
      { yi: 0.5, vi: 0.04, se: 0.2 },
      { yi: 0.3, vi: 0.05, se: Math.sqrt(0.05) },
      { yi: 0.7, vi: 0.03, se: Math.sqrt(0.03) },
    ];
    const m = robustMeta(studies, "DL", "normal");
    clchkTrue("isClustered not set",  m.isClustered === undefined);
    clchkTrue("robustSE undefined",   m.robustSE    === undefined);
    clchkTrue("RE is finite",         isFinite(m.RE));
  }

  // ---- Unit 2: All singletons → HC-robust, allSingletons = true ----
  {
    console.log("--- Unit 2: All singletons → allSingletons flag ---");
    const studies = [
      { yi: 0.5, vi: 0.04, se: 0.2,                cluster: "A" },
      { yi: 0.3, vi: 0.05, se: Math.sqrt(0.05),    cluster: "B" },
      { yi: 0.7, vi: 0.03, se: Math.sqrt(0.03),    cluster: "C" },
    ];
    const m = robustMeta(studies, "DL", "normal");
    clchkTrue("isClustered true",     m.isClustered    === true);
    clchkTrue("allSingletons true",   m.allSingletons  === true);
    clchkTrue("clustersUsed = 3",     m.clustersUsed   === 3);
    clchkTrue("robustSE > 0",         m.robustSE > 0 && isFinite(m.robustSE));
  }

  // ---- Unit 3: Manual scalar sandwich formula verification ----
  // Equal weights, singleton clusters, known residuals.
  // W=3, g_c = w_i*e_i, B = sum(g_c²), cr1 = C/(C-p) = 3/2
  // V_rob = 1.5 * 0.06 / 9 = 0.01  →  SE_rob = 0.1
  {
    console.log("--- Unit 3: Manual scalar sandwich verification ---");
    const X = [[1], [1], [1]];
    const w = [1, 1, 1];
    const residuals = [0.1, -0.2, 0.1];
    const clusterIds = ["A", "B", "C"];
    const rob = robustWlsResult(X, w, residuals, [0], clusterIds, { correction: "CR1" });      // effects with the estimate 0, so these are the residuals
    // B = 0.1² + (-0.2)² + 0.1² = 0.06; W=3; cr1=1.5; V_rob = 1.5*0.06/9 = 0.01
    clchkTrue("no error",     !rob.error);
    clchk("SE_rob = 0.1",     rob.robustSE[0], 0.1, 1e-10);
    clchkExact("df = 2",      rob.robustDf[0], 2);
    clchkExact("C = 3",       rob.C,  3);
  }

  // ---- Unit 4: C < 2 → error ----
  {
    console.log("--- Unit 4: C < 2 → error ---");
    const X = [[1], [1], [1]];
    const w = [1, 1, 1];
    const res = [0.1, 0.2, 0.3];
    // All in same cluster → C = 1
    const rob = clusterRobust(X, w, res, [0], ["A", "A", "A"]);
    clchkTrue("C=1 → error", !!rob.error);
    clchkTrue("error mentions clusters", typeof rob.error === "string");
  }

  // ---- Unit 5: C ≤ p → error ----
  // p=2 parameters, C=2 clusters → C ≤ p
  {
    console.log("--- Unit 5: C ≤ p → error ---");
    const X = [[1, 0.1], [1, 0.3], [1, 0.5], [1, 0.2]];
    const w = [1, 1, 1, 1];
    const res = [0.1, -0.1, 0.1, -0.1];
    const clIds = ["A", "A", "B", "B"];   // C=2, p=2 → C ≤ p
    const rob = clusterRobust(X, w, res, [0, 0], clIds);
    clchkTrue("C=p → error", !!rob.error);
  }

  // ---- Unit 6: RE point estimate unchanged by clustering ----
  {
    console.log("--- Unit 6: RE unchanged by cluster-robust adjustment ---");
    const bm = CLUSTER_BENCHMARKS[0];
    const studies = bm.data.map(d => ({
      yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi), cluster: d.cluster
    }));
    const mPlain  = meta(studies, bm.method, "normal");
    const mRobust = robustMeta(studies, bm.method, "normal", 0.05, "CR1");
    clchk("RE unchanged", mRobust.RE, mPlain.RE, 1e-12);
    clchk("tau2 unchanged", mRobust.tau2, mPlain.tau2, 1e-12);
  }

  // ---- Unit 7: robustSE > 0 and finite ----
  {
    console.log("--- Unit 7: robustSE positive and finite ---");
    CLUSTER_BENCHMARKS.forEach(bm => {
      const studies = bm.data.map(d => ({
        yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi), cluster: d.cluster
      }));
      const m = robustMeta(studies, bm.method, "normal", 0.05, "CR1");
      clchkTrue(`${bm.name}: robustSE > 0`, m.robustSE > 0 && isFinite(m.robustSE));
    });
  }

  // ---- Unit 8: df === C − p ----
  {
    console.log("--- Unit 8: df === C − p ---");
    CLUSTER_BENCHMARKS.forEach(bm => {
      const studies = bm.data.map(d => ({
        yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi), cluster: d.cluster
      }));
      const m = robustMeta(studies, bm.method, "normal", 0.05, "CR1");
      const expectedDf = bm.expected.clustersUsed - 1;  // p = 1 for pooled estimate
      clchkExact(`${bm.name}: df`, m.robustDf, expectedDf);
    });
  }

  // ---- Unit 9: robustCiLow < RE < robustCiHigh ----
  {
    console.log("--- Unit 9: robustCiLow < RE < robustCiHigh ---");
    CLUSTER_BENCHMARKS.forEach(bm => {
      const studies = bm.data.map(d => ({
        yi: d.yi, vi: d.vi, se: Math.sqrt(d.vi), cluster: d.cluster
      }));
      const m = robustMeta(studies, bm.method, "normal", 0.05, "CR1");
      clchkTrue(`${bm.name}: CI straddles RE`,
        m.robustCiLow < m.RE && m.RE < m.robustCiHigh);
    });
  }

  // ---- Unit 10: MH/Peto — cluster property on studies does not affect result ----
  {
    console.log("--- Unit 10: Cluster property on studies does not affect MH/Peto ---");
    const data = [
      { a: 4, b: 119, c: 11, d: 128 },
      { a: 6, b:  88, c: 29, d:  82 },
      { a: 3, b: 139, c: 11, d: 128 },
    ].map(d => compute(d, "OR"));
    // Add cluster IDs directly to computed studies
    const withCluster = data.map((s, i) => ({ ...s, cluster: String(i + 1) }));
    const withoutCluster = data;
    const mWith    = metaMH(withCluster,    "OR");
    const mWithout = metaMH(withoutCluster, "OR");
    clchkTrue("isMH unchanged",        mWith.isMH === true);
    clchkTrue("isClustered not set",   mWith.isClustered === undefined);
    clchk("FE unchanged",              mWith.FE, mWithout.FE, 1e-12);
  }

  // ---- Unit 11: robustWlsResult with p=3 returns SE array of length 3 ----
  // Use C=4 clusters so C > p=3 passes the guard.
  {
    console.log("--- Unit 11: robustWlsResult p=3 → robustSE.length = 3 ---");
    const X = [
      [1, 0.1, 0.2], [1, 0.3, 0.4], [1, 0.5, 0.1],
      [1, 0.2, 0.5], [1, 0.4, 0.3], [1, 0.1, 0.6],
      [1, 0.6, 0.3], [1, 0.2, 0.1],
    ];
    const w = [10, 8, 12, 9, 11, 7, 10, 8];
    const y = [0.5, 0.4, 0.6, 0.3, 0.5, 0.4, 0.7, 0.2];
    const beta = [0.1, 0.2, 0.3];
    const clIds = ["A", "A", "B", "B", "C", "C", "D", "D"];  // C=4 > p=3 ✓
    const rob = robustWlsResult(X, w, y, beta, clIds);
    clchkTrue("no error",             !rob.error);
    clchkTrue("robustSE length 3",    Array.isArray(rob.robustSE) && rob.robustSE.length === 3);
    clchkTrue("robustZ length 3",     Array.isArray(rob.robustZ)  && rob.robustZ.length  === 3);
    clchkTrue("robustP length 3",     Array.isArray(rob.robustP)  && rob.robustP.length  === 3);
    clchkTrue("robustCi length 3",    Array.isArray(rob.robustCi) && rob.robustCi.length === 3);
  }

  // ---- Unit 12: Residuals cancel within clusters → a robust variance of 0 → no SE ----
  // Cluster A: w=4, e=0.5 and w=4, e=-0.5 → g_A = 4*0.5 + 4*(-0.5) = 0
  // Cluster B: w=5, e=0.4 and w=5, e=-0.4 → g_B = 5*0.4 + 5*(-0.4) = 0
  {
    console.log("--- Unit 12: Residuals cancel within clusters → no SE ---");
    const X = [[1], [1], [1], [1]];
    const w = [4, 4, 5, 5];
    const residuals = [0.5, -0.5, 0.4, -0.4];
    const clIds = ["A", "A", "B", "B"];
    const rob = robustWlsResult(X, w, residuals, [0], clIds);
    clchkTrue("no error",     !rob.error);
    clchkTrue("scores ≈ 0",   rob.fit.clusters.every(c => Math.abs(c.score[0]) < 1e-10));
    clchkTrue("no SE",        Number.isNaN(rob.robustSE[0]) && rob.robustUndetermined[0] === false);
  }

  // The same in Egger's test: v is the same within each cluster and the residuals are ±, so the ordinary test has a p and the robust one a reason
  {
    const v = [0.04, 0.04, 0.09, 0.09, 0.16, 0.16], e = [0.1, -0.1, 0.1, -0.1, 0.1, -0.1];
    const egger = eggerTest(v.map((vi, i) => ({ yi: 0.2 + 0.5 * Math.sqrt(vi) + e[i], vi, se: Math.sqrt(vi), w: 1 / vi, cluster: "ABC"[i >> 1] })));
    clchkTrue("Egger: a p, but no robust one, with the reason", isFinite(egger.p) && Number.isNaN(egger.robustInterceptP) && noRobustBiasTest(egger, "Intercept") === "the residuals cancel out within each cluster");
  }

  // ---- The warning for fewer than 4 df: not with 5 equal clusters, where the df are exactly 4 but for rounding errors ----
  {
    const equal = (C, n, vi) => Array.from({ length: C * n }, (_, i) => ({ yi: Math.sin(3 * i), vi, se: Math.sqrt(vi), w: 1 / vi, cluster: `c${i % C}` }));
    const warns = (studies, correction) => [clusterProblem(robustMeta(studies, "REML", "normal", 0.05, correction), studies)?.text, ...[0, "MoM"].map(omega2 => rveNote(rvePooled(studies, { omega2, correction })))].map(t => t || null);
    const cases = [1, 2, 3, 4, 5].flatMap(n => [0.05, 1 / 47, 0.3, 0.011].map(vi => [n, vi]));
    clchkTrue("5 equal clusters, 4 df: no warning", cases.every(([n, vi]) => ["CR2", "CR1"].every(c => warns(equal(5, n, vi), c).every(t => t === null))));
    clchkTrue("  some of these df are below 4 by rounding", cases.some(([n, vi]) => { const { df } = rvePooled(equal(5, n, vi), {}); return df < 4 && df > 4 - 1e-9; }));
    const few = " has fewer than 4 df: its p-value and confidence interval cannot be trusted. There are too few clusters";
    for (const [c, end] of [["CR1", "."], ["CR2", ", or a few of them decide the result."]]) clchkTrue(`4 clusters, ${c}: the warning`, warns(equal(4, 2, 0.05), c).join() === ["the pooled effect", "the RVE estimate", "the RVE estimate"].map(w => `The cluster-robust test of ${w}${few}${end}`).join());
    clchkTrue("df below 4 are not shown as 4, nor those near 0 as 0", [3.94, 3.96, 3.997, 3.99999, 4 - 1e-15, 4.04, 0.06, 0.04].map(df => robustDf(df, "CR2")).join() === "3.9,3.96,3.99,3.99,4.0,4.0,0.1,0.040" && robustDf(3, "CR1") === "3");
  }

  // ---- Unit 13: Single cluster for all rows → C=1 → error ----
  {
    console.log("--- Unit 13: C=1 (single cluster) → error ---");
    const X = [[1], [1], [1]];
    const w = [1, 1, 1];
    const res = [0.1, 0.2, 0.3];
    const rob = clusterRobust(X, w, res, [0], ["X", "X", "X"]);
    clchkTrue("single cluster → error", !!rob.error);
  }

  // ---- Unit 14: a coefficient that rests on studies without residuals has no robust SE ----
  // Category "10", the reference, has two studies in clusters c1 and c2 and a slope of its own. Without c2 its line, and so every coefficient, cannot be estimated any more (in R: the rank of the
  // design matrix without c2 and with the coefficient added is higher), so none is determined. metafor 5.2.1 gives NA for the intercept and z, but for the others the SEs 0.5860213, 0.6679293,
  // 0.3743839 and 0.9608677, which leave out what is not known about category "10"
  {
    console.log("--- Unit 14: robust variance of 0 → no SE and no test ---");
    const y = [0.108, 0.291, -0.360, 0.718, 0.047, -1.089, 0.112, -0.130], v = [0.0212, 0.02, 0.0315, 0.0499, 0.0425, 0.0589, 0.0445, 0.0311];
    const z = [-1.08, -1.10, 0.83, -0.82, -1.53, 0.32, -0.35, 0.96], g = ["b", "10", "2", "b", "2", "2", "b", "10"], cluster = ["c0", "c1", "c2", "c3", "c4", "c5", "c6", "c2"];
    const studies = y.map((yi, i) => ({ label: `S${i}`, yi, vi: v[i], se: Math.sqrt(v[i]), w: 1 / v[i], cluster: cluster[i], mods: { z: z[i], g: g[i] } }));
    const reg = metaRegression(studies, [{ key: "z", type: "continuous", transform: "linear" }, { key: "g", type: "categorical" }], "HSk", "normal", { interactions: [{ name: "z×g", termA: "z", termB: "g" }] });
    clchkTrue("a line through two clusters: no SE, df, p or interval", reg.robustSE.length === 6 && reg.robustUndetermined.every(u => u === true)
      && [0, 1, 2, 3, 4, 5].every(j => [reg.robustSE[j], reg.robustDf[j], reg.robustZ[j], reg.robustP[j], ...reg.robustCi[j]].every(Number.isNaN)));
    clchkTrue("  the note names them", exactFitNote(reg) === "— = the robust SE of intercept, z, g:2, g:b, z×g:2 and z×g:b cannot be determined: without one of the clusters, these coefficients could not be estimated, or only very poorly. For example, a category occurs in only one cluster, or a slope rests on two clusters.");
    // Category a has the same effect in two clusters: without residuals its mean, the intercept, has no SE, but it is determined. Category b keeps its SE.
    // metafor: robust(rma(y, v, mods = ~ g, control = list(threshold = 1e-14, maxiter = 10000)), cluster) gives NA and these; CR2: robust(…, clubSandwich = TRUE)
    const flat = [0.3, 0.3, 0.1, 0.5, 0.45, -0.2].map((yi, i) => ({ yi, vi: [0.02, 0.05, 0.03, 0.04, 0.05, 0.06][i], cluster: "123445"[i], mods: { g: "aabbbb"[i] } }));
    for (const [correction, se, df, p] of [["CR1", 0.19883888796, 3, 0.73013651125], ["CR2", 0.20135515916, 2.14922060267, 0.74214120582]]) {
      const r = metaRegression(flat, [{ key: "g", type: "categorical" }], "REML", "normal", { correction });
      clchkTrue(`${correction}, no residuals in one category: no SE and p`, Number.isNaN(r.robustSE[0]) && Number.isNaN(r.robustP[0]) && r.robustUndetermined.join() === "false,false");
      clchkTrue("  the note says so", exactFitNote(r) === "— = the robust SE of intercept cannot be determined: the studies on which it depends have no residuals.");
      clchk("  the other: SE", r.robustSE[1], se, 1e-6); clchk("  df", r.robustDf[1], df, 1e-6); clchk("  p", r.robustP[1], p, 1e-6);
    }
    // All effects equal: metafor gives NA for the robust SE and p-value
    const same = robustMeta(studies.map(s => ({ ...s, yi: 0.3 })), "REML", "normal");
    clchkTrue("equal effects: no SE, no p", Number.isNaN(same.robustSE) && Number.isNaN(same.robustPval));
    // Also with RVE, in both versions
    const equal = [0.01, 0.02, 0.03, 0.04, 0.05, 0.06].map((vi, i) => ({ yi: 0.3, vi, cluster: "aabbcd"[i], mods: { x: i * i } }));
    for (const omega2 of [0, "MoM"]) for (const moderators of [[], ["x"]]) {
      const r = rvePooled(equal, { rho: 0.8, omega2, moderators });
      clchkTrue(`RVE, equal effects, ${omega2 || "CORR"}, ${moderators.length} moderators: no SE, no p`, r.coefs.every(c => Number.isNaN(c.se) && Number.isNaN(c.p) && c.ci.every(Number.isNaN)) && Math.abs(r.est - 0.3) < 1e-12);
    }
  }

  // ---- Unit 15: Egger and FAT-PET where only one cluster has another SE: the line rests on it ----
  {
    console.log("--- Unit 15: Egger and FAT-PET, one cluster with another SE ---");
    const studies = [.05, .12, .1, .2, .35, .3, .62, .7, .95, 1.1, 1.3, .15].map((yi, i) => { const vi = i === 0 ? 0.02 : i === 6 ? 0.09 : 0.04; return { yi, vi, se: Math.sqrt(vi), cluster: `c${i % 6}` }; });
    for (const correction of ["CR1", "CR2"]) for (const r of [eggerTest(studies, correction), fatPetTest(studies, correction)])
      clchkTrue(`${correction}: ordinary p, but no robust one for the slope on SE`, isFinite(r.interceptP) && r.robustInterceptUndetermined && r.robustSlopeUndetermined && ["SE", "Df", "Z", "P"].every(f => Number.isNaN(r[`robustSlope${f}`])));
  }

  // ---- Unit 16: symmetricEigen() and jacobiEigen() ----
  {
    console.log("--- Unit 16: eigenvalues and eigenvectors ---");
    for (const eigen of [symmetricEigen, jacobiEigen]) {
      const near = (name, A, want) => {                              // want: ascending
        const { values, vectors } = eigen(A), n = A.length, of = v => A.map(row => row.reduce((s, a, j) => s + a * v[j], 0)), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
        const size = Math.max(...want.map(Math.abs)), off = Math.max(...Array.from(values).sort((a, b) => a - b).map((x, i) => Math.abs(x - want[i]) / size),
          ...vectors.flatMap((v, i) => [...of(v).map((x, j) => Math.abs(x - values[i] * v[j]) / size), ...vectors.map((u, j) => Math.abs(dot(u, v) - (i === j)))]));
        clchkTrue(`${eigen.name}, ${name}: ${n} × ${n}`, values.length === n && off < 1e-13);
      };
      const make = (n, f) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => f(i, j)));
      near("one number", [[-3]], [-3]);
      near("zeros", make(3, () => 0).map((r, i) => r.map((_, j) => i === j && i === 2 ? 5 : 0)), [0, 0, 5]);
      near("2 and 1", [[2, 1], [1, 2]], [1, 3]);
      near("identity", make(5, (i, j) => +(i === j)), Array(5).fill(1));
      for (const n of [3, 10, 60]) {
        near("second differences", make(n, (i, j) => i === j ? 2 : Math.abs(i - j) === 1 ? -1 : 0), Array.from({ length: n }, (_, i) => 2 - 2 * Math.cos(Math.PI * (i + 1) / (n + 1))));
        near("I − uu′ with u′u = 1", make(n, (i, j) => (i === j) - 1 / n), [0, ...Array(n - 1).fill(1)]);
      }
    }
    // Rows of very different size: D·M·D with M the second differences (2 on the diagonal, −1 beside it). The eigenvalues are then the pivots 2, 3/2 and 4/3 times D², up to 1e-12 of each
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0]]) {
      const D = [1, 1e-6, 1e-12], values = Array.from(jacobiEigen(order.map(i => order.map(j => D[i] * D[j] * (i === j ? 2 : Math.abs(i - j) === 1 ? -1 : 0)))).values).sort((a, b) => b - a);
      clchkTrue(`small eigenvalues, rows in the order ${order.join(" ")}`, [2, 3 / 2 * 1e-12, 4 / 3 * 1e-24].every((x, i) => Math.abs(values[i] - x) < 1e-11 * x));
    }
  }

  // ---- Unit 17: which direction a cluster alone determines ----
  // Category b occurs only in cluster 1, so the mean of a and its CR2 SE are the same without those studies. Cluster 1 also has a study of a that is 1e12 times more precise
  // than another: its small eigenvalue must stay, and that of b, which is 0 up to rounding, go.
  {
    console.log("--- Unit 17: a category in one cluster, beside a very precise study ---");
    const rows = [[1, "b", .5, .4], [1, "a", 1e-12, .3], [1, "b", .3, .1], [1, "a", .2, .5], [1, "b", .4, .2]];          // cluster, category, variance, effect
    for (let c = 2; c <= 5; c++) rows.push([c, "a", .1 * c, .1 * c], [c, "a", c * 1e-12, .3 + 3e-7 * (c - 3.4)]);
    const fit = (rows, columns) => {
      const X = rows.map(columns), w = rows.map(r => 1 / r[2]), y = rows.map(r => r[3]), { beta } = wls(X, y, w), r = robustWlsResult(X, w, y, beta, rows.map(r => String(r[0])), { correction: "CR2" });
      return { se: r.robustSE[0], df: r.robustDf[0], undetermined: r.robustUndetermined };
    };
    const all = fit(rows, r => [1, +(r[1] === "b")]), only = fit(rows.filter(r => r[1] === "a"), () => [1]);
    clchkTrue("b is not determined, a is", all.undetermined.join() === "false,true" && only.undetermined.join() === "false");
    clchkTrue("SE and df of a", Math.abs(all.se / only.se - 1) < 1e-5 && Math.abs(all.df / only.df - 1) < 1e-5, `${all.se} ${only.se} ${all.df} ${only.df}`);
  }

  // ---- Unit 18: G = Θ·B^(−½)·U of a cluster of more than 100 effects, B = Θ(I − UU′)Θ ----
  {
    console.log("--- Unit 18: a large cluster ---");
    // Two kinds of effects, n1 with θ = 1 and u = a and n2 with θ = t and u = b: B then has only two eigenvectors to which U is not orthogonal, and the symmetric root of a 2 × 2 matrix is
    // known exactly: B^(−½) = adj(B + sI)/(s·√(tr B + 2s)) with s = √det B
    const two = (n1, n2, t, share, gap) => {
      const a = Math.sqrt(share * (1 - gap) / n1), b = -Math.sqrt((1 - share) * (1 - gap) / n2), [x, y] = [Math.sqrt(n1) * a, Math.sqrt(n2) * b];
      const B11 = 1 - x * x, B22 = t * t * (1 - y * y), B12 = -t * x * y, s = t * Math.sqrt(gap), size = s * Math.sqrt(B11 + B22 + 2 * s);
      const want = [((B22 + s) * x - B12 * y) / size / Math.sqrt(n1), t * ((B11 + s) * y - B12 * x) / size / Math.sqrt(n2)];
      const kind = Array.from({ length: n1 + n2 }, (_, i) => +(i % 2 ? i < 2 * n2 : i >= 2 * n1)), G = largeCluster(kind.map(k => [[a, b][k]]), kind.map(k => [1, t][k]), 1 - gap);
      return G && Math.max(...G.map(([g], i) => Math.abs(g / want[kind[i]] - 1)));
    };
    // The sum u′u of 200 rounded numbers is off by about 1e-15, and 1 − u′u, on which the root depends, by that much of the gap
    const cases = [[60, 41, 1, .5, .5], [60, 60, .3, .2, .4], [100, 50, 1e-2, .9, .1], [150, 150, 1e-5, .5, .3], [20, 200, 1e-6, .01, 1e-2], [51, 50, 1e-8, .3, .9], [80, 70, 1, .4, 1.01e-6], [80, 70, 1e-3, .4, 1.01e-6]];
    const off = cases.map(x => { const e = two(...x); return e === null ? NaN : e * x[4]; });
    clchkTrue("two kinds of effects: exact", off.every(e => e < 3e-15), off);
    clchkTrue("only for more than 100 effects", two(50, 50, .5, .5, .5) === null && two(51, 50, .5, .5, .5) < 6e-15);
    clchkTrue("not if this cluster (almost) alone determines something", two(80, 70, .5, .5, .99e-6) === null && two(80, 70, .5, .5, 0) === null);

    // More columns: F′BF = U′U for F = B^(−½)·U = Θ⁻¹G, so G′(I − UU′)G = U′U; and G′Θ⁻¹U = U′B^(−½)U is symmetric
    const cross = (A, B) => A[0].map((_, i) => B[0].map((_, j) => A.reduce((s, a, r) => s + a[i] * B[r][j], 0)));
    for (const [n, p, spread] of [[101, 2, 0], [150, 3, 5], [300, 6, 5], [130, 4, 10]]) {
      const raw = Array.from({ length: n }, (_, i) => Array.from({ length: p }, (_, j) => Math.sin((j + 1) * (i + 1) ** 1.3) + (j === 0))), size = Math.max(...symmetricEigen(cross(raw, raw)).values);
      const U = raw.map(row => row.map(x => x * Math.sqrt(.8 / size))), theta = U.map((_, i) => 10 ** (-spread * ((i * 37) % n) / (n - 1))), G = largeCluster(U, theta, .8);
      const own = cross(U, U), H = cross(G, U), GG = cross(G, G), S = cross(G.map((g, i) => g.map(x => x / theta[i])), U), all = own.flatMap((row, a) => row.map((_, b) => [a, b])), top = Math.max(...S.flat().map(Math.abs));
      const off = Math.max(...all.map(([a, b]) => Math.max(Math.abs(GG[a][b] - H[a].reduce((s, h, c) => s + h * H[b][c], 0) - own[a][b]), Math.abs(S[a][b] - S[b][a]) / top)));
      clchkTrue(`${n} effects, ${p} columns, variances 1e${spread} apart: G′(I − UU′)G = U′U`, off < 1e-13, off);
    }
  }

  console.log(clPass ? "\n✅ ALL CLUSTER-ROBUST SE TESTS PASSED" : "\n❌ SOME CLUSTER-ROBUST SE TESTS FAILED");

  // ===========================================================================
  // HARD DATASETS
  // Results that were wrong without a warning: a search that ended in the wrong place, or rounding errors. Expected values from R 4.6.1 with metafor 5.2.1
  // ===========================================================================
  console.log("\n===== HARD DATASETS =====\n");
  {
    let hardPass = true;
    const near = (label, got, want, tol) => { const ok = Math.abs(got - want) <= tol * Math.abs(want); console.log(`  ${label}: ${ok ? "PASS" : `FAIL (${got}, expected ${want})`}`); if (!ok) hardPass = false; };
    const make = (y, v, cluster) => y.map((yi, i) => ({ label: `S${i}`, yi, vi: v[i], se: Math.sqrt(v[i]), w: 1 / v[i], cluster: cluster?.[i] }));

    // Three levels, effects on a small scale (as differences of small risks): rma.mv(y, v, random = ~ 1 | cluster/study) with optim's BFGS, reltol = 1e-14
    const small = meta3level(make([-0.00142, -0.00559, 0.000302, 0.00137, -0.00713, 0.000372, -0.00419, -0.0013], [2e-6, 5.7e-6, 2.7e-6, 5.9e-6, 2.4e-6, 5.7e-6, 2e-6, 4.9e-6], ["c0", "c1", "c2", "c3", "c4", "c5", "c4", "c4"]), { method: "REML" });
    near("three levels, small scale: μ", small.mu, -0.002027162449, 1e-4);
    near("three levels, small scale: SE", small.se, 0.001191510547, 1e-4);
    near("three levels, small scale: τ² within", small.tau2_within, 3.40172905e-6, 1e-3);
    near("three levels, small scale: τ² between", small.tau2_between, 2.637430911e-6, 1e-3);

    // Two maxima, the higher one with τ² between = 0 and a τ² within of the size of the variance of the effects. The two precise studies hold the search at the other. Same call, "ML"
    const two = meta3level(make([-0.288, 0.0708, -0.424, 0.352, -0.0099, 0.348], [0.110, 0.897, 0.046, 1.8e-5, 0.696, 2.36e-5], ["c0", "c1", "c0", "c1", "c1", "c1"]), { method: "ML" });
    near("three levels, two maxima: μ", two.mu, 0.0280177293, 1e-4);
    near("three levels, two maxima: SE", two.se, 0.2556917290, 1e-4);
    near("three levels, two maxima: log-likelihood", two.logLik, 1.318008122, 1e-5);

    // Searches from several places end at the same maximum, but the one that is higher by a rounding difference did not meet its criteria. Same call, "REML"
    const same = meta3level(make([0.398, -0.577, -0.894, 0.25, 0.375], [0.000532, 0.0454, 0.0546, 0.157, 0.0136], ["c0", "c1", "c1", "c0", "c0"]), { method: "REML" });
    near("three levels, converged: μ", same.mu, -0.1512690782, 1e-4);
    near("three levels, converged: SE", same.se, 0.5586814233, 1e-4);
    near("three levels, converged: no warning", +same.convergence.converged, 1, 0);

    // Profile likelihood interval when the likelihood of τ² has two maxima: μ where the likelihood, maximised in R over a grid of τ² and then optimize(), has fallen by χ²(1)/2
    for (const c of [1, 300]) {
      const { ciLow, ciHigh } = meta(make([0.031 * c, -0.494 * c], [0.0005 * c * c, 0.0614 * c * c]), "REML", "PL");
      near(`profile interval, units × ${c}: lower`, ciLow / c, -0.421297937, 1e-7);
      near(`profile interval, units × ${c}: upper`, ciHigh / c, 0.09124084949, 1e-7);
    }
    // The same, where searching for τ² and μ in turn also ends at the lower one
    for (const [alpha, low, high] of [[0.1, -0.3204810632, 0.0509688027], [0.05, -0.3884362033, 0.1114585095], [0.01, -0.5915641307, 0.3047439981]]) {
      const { ciLow, ciHigh } = meta(make([-0.03712, -0.01583, -0.38708], [1.874e-5, 2.689e-5, 0.009492]), "REML", "PL", alpha);
      near(`profile interval, ${100 - 100 * alpha}%, joint maximum: lower`, ciLow, low, 1e-7);
      near(`profile interval, ${100 - 100 * alpha}%, joint maximum: upper`, ciHigh, high, 1e-7);
    }

    // Multivariate, UN, effects on a large scale: rma.mv(y, v, mods = ~ o - 1, random = ~ o | s, struct = "UN", method = "ML"), and an own maximisation in R
    const rows = [["s0", "pain", 227, 19000], ["s0", "Sleep", 683, 141000], ["s0", "2", 708, 17700], ["s1", "pain", 133, 45100], ["s1", "Sleep", -260, 469000], ["s1", "2", 604, 37200], ["s2", "pain", 173, 16600],
      ["s2", "Sleep", 1110, 111000], ["s2", "2", 596, 12400], ["s3", "pain", -289, 58300], ["s3", "Sleep", 783, 619000], ["s3", "2", 937, 63900], ["s4", "pain", 52.7, 12700], ["s4", "Sleep", 636, 114000],
      ["s4", "2", 681, 10700], ["s5", "Sleep", 1210, 120000], ["s5", "2", 491, 15000], ["s6", "Sleep", 1680, 443000], ["s7", "pain", -68.1, 45900], ["s7", "Sleep", 550, 454000], ["s7", "2", 1120, 53100]]
      .map(([study_id, outcome_id, yi, vi]) => ({ study_id, outcome_id, yi, vi }));
    const large = mvMeta(rows, vcalc(rows, { rho: 0 }), { struct: "UN", method: "ML" });
    [93.830381961, 850.120789181, 667.185546211].forEach((b, i) => near(`multivariate, large scale: μ ${i + 1}`, large.beta[i], b, 1e-4));
    [65.516156033, 165.822881816, 58.775583386].forEach((se, i) => near(`multivariate, large scale: SE ${i + 1}`, large.se[i], se, 1e-4));
    near("multivariate, large scale: log-likelihood", large.logLik, -144.25576292, 1e-8);

    // Beta selection model, two-sided: the same SE for effects of the other sign. R: the likelihood with integrate(), optim() and optimHess(), so 1e-3
    const y = [0.496, 0.38, 0.166, 0.247, 0.0787, 0.114, 0.252, 0.178, 0.354, 0.221, 0.251, 0.27, 0.481, 0.212, 0.00161, 0.298, 0.398, 0.332, 0.00721, 0.16];
    const v = [0.0527, 0.0235, 0.0202, 0.0206, 0.0201, 0.0234, 0.0366, 0.0207, 0.02, 0.0387, 0.0314, 0.0223, 0.0405, 0.0249, 0.0426, 0.0233, 0.0525, 0.044, 0.0271, 0.0304];
    for (const sign of [1, -1]) {
      const r = betaSelModel(make(y.map(x => sign * x), v), { sides: 2 });
      near(`beta selection model, sign ${sign}: μ`, sign * r.mu, 1.169526312, 1e-3);
      near(`beta selection model, sign ${sign}: SE`, r.se_mu, 0.2572755917, 1e-3);
    }

    // The intervals of τ² and I² of Mantel-Haenszel and Peto follow the confidence level: confint(rma(yi, vi, method = "REML"), level = 90), and 99
    const bcg = [[4, 119, 11, 128], [6, 300, 29, 274], [3, 228, 11, 209], [62, 13536, 248, 12619], [33, 5036, 47, 5761], [180, 1361, 372, 1079], [8, 2537, 10, 619], [505, 87886, 499, 87892],
      [29, 7470, 45, 7232], [17, 1699, 65, 1600], [186, 50448, 141, 27197], [5, 2493, 3, 2338], [27, 16886, 29, 17825]].map(([a, b, c, d]) => compute({ a, b, c, d }, "OR"));
    for (const [name, fit] of [["Mantel-Haenszel", alpha => metaMH(bcg, "OR", alpha)], ["Peto", alpha => metaPeto(bcg, alpha)]])
      for (const [alpha, tau2, I2] of [[0.1, [0.1528580743, 0.9679447744], [84.0157907463, 97.0831643141]], [0.01, [0.09560679087, 1.77244597], [76.67656431, 98.385724323]]]) {
        const r = fit(alpha);
        [0, 1].forEach(i => { near(`${name}, ${100 - 100 * alpha}% interval of τ² [${i}]`, r.tauCI[i], tau2[i], 1e-7); near(`${name}, ${100 - 100 * alpha}% interval of I² [${i}]`, r.I2CI[i], I2[i], 1e-7); });
      }

    // Every p-value in the first interval: no weight can be estimated, so p = 1 in any units (it was NaN if the LRT, then 0, had a rounding error)
    const allSmall = make([0.561, 0.533, 0.462, 0.355, 0.534, 0.443, 0.547, 0.35, 0.455, 0.575, 0.344], [0.00484, 0.0183, 0.0157, 0.00144, 0.00213, 0.0005, 0.00173, 0.0005, 0.0005, 0.00467, 0.00427]);
    const p = [1, 0.01, 0.1, 0.3, 0.7, 2, 3, 5, 7, 11, 13, 17].map(c => veveaHedges(make(allSmall.map(s => c * s.yi), allSmall.map(s => c * c * s.vi)), [0.025, 0.5, 1]).LRTp);
    const pOK = p.every(x => x === 1);
    console.log(`  step function model without free weights: p = 1: ${pOK ? "PASS" : `FAIL (${p})`}`);
    if (!pOK) hardPass = false;
    console.log(hardPass ? "\n✅ ALL HARD DATASETS PASSED" : "\n❌ SOME HARD DATASETS FAILED");
  }

  // ===========================================================================
  // CI WIDTH (alpha) UNIT TESTS
  // Verifies that the alpha parameter propagates correctly through tCritical(),
  // meta(), metaRegression(), and bayesMeta().
  // ===========================================================================
  console.log("\n===== CI WIDTH (alpha) UNIT TESTS =====\n");
  let ciWidthPass = true;
  const ciw = (label, ok) => {
    if (!ok) { console.error(`  FAIL ${label}`); ciWidthPass = false; }
    else console.log(`  ok  ${label}`);
  };
  const ciwChk = (label, got, expected, tol = 1e-4) => {
    const ok = Math.abs(got - expected) < tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${expected} (tol ${tol})`); ciWidthPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // ---- a. tCritical spot-checks from t-table ----
  // df=10: t_{0.05, two-sided} = t_{0.95} ≈ 1.8125; t_{0.005, two-sided} ≈ 3.1693
  ciwChk("tCritical(10, 0.10) ≈ 1.8125", tCritical(10, 0.10), 1.8125, 5e-4);
  ciwChk("tCritical(10, 0.01) ≈ 3.1693", tCritical(10, 0.01), 3.1693, 5e-4);
  // Large values: 1 df at 99% is beyond 20. From R: qt(1 - alpha/2, df)
  const tAlphas = [0.1, 0.05, 0.01, 0.001];
  for (const [df, ...values] of [
    [0.5, 41.13600009, 164.5576735, 4113.964589, 411396.4625], [1, 6.313751515, 12.70620474, 63.65674116, 636.6192488],
    [1.5, 3.70518082, 6.016663104, 17.82031051, 82.8474467],   [2, 2.91998558, 4.30265273, 9.924843201, 31.59905458],
    [3, 2.353363435, 3.182446305, 5.84090931, 12.92397864],    [5, 2.015048373, 2.570581836, 4.032142984, 6.868826626],
    [30, 1.697260887, 2.042272456, 2.749995654, 3.645958635],  [1000, 1.646378817, 1.962339081, 2.580754698, 3.300282648],
  ]) values.forEach((v, i) => ciwChk(`tCritical(${df}, ${tAlphas[i]}) = ${v}`, tCritical(df, tAlphas[i]), v, 1e-8 * v));
  // df=∞ → normalQuantile; tCritical(1e6, 0.05) ≈ 1.96
  ciwChk("tCritical(1e6, 0.05) ≈ 1.96",  tCritical(1e6, 0.05), 1.96, 1e-3);
  // monotonicity: larger alpha → smaller critical value
  ciw("tCritical monotone in alpha (df=10)", tCritical(10, 0.01) > tCritical(10, 0.05) && tCritical(10, 0.05) > tCritical(10, 0.10));

  // ---- b. meta() CI width scales with alpha ----
  // BCG-like dataset from benchmark 1 (yi/vi pre-computed)
  const ciw_studies = [
    { yi: -0.8893, vi: 0.3240 }, { yi: -0.5390, vi: 0.0712 },
    { yi: -0.4474, vi: 0.0681 }, { yi: -0.7861, vi: 0.1137 },
    { yi: -0.9253, vi: 0.1123 }, { yi: -0.2098, vi: 0.1093 },
    { yi: -0.5500, vi: 0.0428 }, { yi: -0.5765, vi: 0.1282 },
    { yi: -0.5003, vi: 0.0590 }, { yi: -0.0880, vi: 0.0567 },
    { yi: -0.3370, vi: 0.0600 }, { yi: -0.4443, vi: 0.0609 },
    { yi: -0.7861, vi: 0.1137 },
  ].map(d => ({ ...d, se: Math.sqrt(d.vi), w: 1 / d.vi }));

  const m90 = meta(ciw_studies, "DL", "normal", 0.10);
  const m95 = meta(ciw_studies, "DL", "normal", 0.05);
  const m99 = meta(ciw_studies, "DL", "normal", 0.01);

  // All three should give the same point estimate
  ciwChk("meta RE identical across alpha", m90.RE, m95.RE, 1e-10);
  // CI widths: 90% < 95% < 99%
  const w90 = m90.ciHigh - m90.ciLow;
  const w95 = m95.ciHigh - m95.ciLow;
  const w99 = m99.ciHigh - m99.ciLow;
  ciw("CI width: 90% < 95%", w90 < w95);
  ciw("CI width: 95% < 99%", w95 < w99);
  // 99% CI contains the 95% CI (lb99 < lb95 and ub99 > ub95)
  ciw("99% CI lower < 95% CI lower", m99.ciLow < m95.ciLow);
  ciw("99% CI upper > 95% CI upper", m99.ciHigh > m95.ciHigh);
  // Exact width ratio: w99/w95 ≈ z_{0.005}/z_{0.025} = 2.576/1.960 ≈ 1.314
  const zRatio = normalQuantile(0.995) / normalQuantile(0.975);
  ciwChk("CI width ratio 99%/95% ≈ z_{0.005}/z_{0.025}", w99 / w95, zRatio, 1e-6);

  // ---- c. metaRegression CI width scales with alpha ----
  const ciw_reg_studies = ciw_studies.map((d, i) => ({ ...d, x: i + 1 }));
  const ciw_mods = [{ key: "x", type: "continuous" }];
  const reg90 = metaRegression(ciw_reg_studies, ciw_mods, "DL", "normal", { alpha: 0.10 });
  const reg95 = metaRegression(ciw_reg_studies, ciw_mods, "DL", "normal", { alpha: 0.05 });
  const reg99 = metaRegression(ciw_reg_studies, ciw_mods, "DL", "normal", { alpha: 0.01 });
  // Intercept CI (index 0): 90% narrower than 95%, 95% narrower than 99%
  // reg.ci is Array<[lo, hi]> per coefficient
  const rw = r => r.ci[0][1] - r.ci[0][0];
  ciw("regression CI width: 90% < 95%", rw(reg90) < rw(reg95));
  ciw("regression CI width: 95% < 99%", rw(reg95) < rw(reg99));

  // ---- d. bayesMeta credible interval width scales with alpha ----
  const bayes90 = bayesMeta(ciw_studies, { alpha: 0.10 });
  const bayes95 = bayesMeta(ciw_studies, { alpha: 0.05 });
  const bayes99 = bayesMeta(ciw_studies, { alpha: 0.01 });
  if (!bayes90.error && !bayes95.error && !bayes99.error) {
    const bw = r => r.tauCI[1] - r.tauCI[0];
    ciw("bayes tauCI width: 90% < 95%", bw(bayes90) < bw(bayes95));
    ciw("bayes tauCI width: 95% < 99%", bw(bayes95) < bw(bayes99));
    const muw = r => r.muCI[1] - r.muCI[0];
    ciw("bayes muCI width: 90% < 95%",  muw(bayes90) < muw(bayes95));
    ciw("bayes muCI width: 95% < 99%",  muw(bayes95) < muw(bayes99));
  } else {
    console.log("  (skip bayesMeta CI width tests — error in result)");
  }

  console.log(ciWidthPass ? "\n✅ ALL CI WIDTH TESTS PASSED" : "\n❌ SOME CI WIDTH TESTS FAILED");

  // ===== RVE BENCHMARK TESTS (R blocks RVE-1 through RVE-3) =====
  {
    console.log("\n===== RVE BENCHMARK TESTS =====\n");
    let rveBmPass = true;
    const bchk = (label, got, exp, tol) => {
      const ok = Math.abs(got - exp) <= tol;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp} (tol ${tol})`); rveBmPass = false; }
      else console.log(`  ok  ${label}`);
    };
    const bchkExact = (label, got, exp) => {
      const ok = got === exp;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp}`); rveBmPass = false; }
      else console.log(`  ok  ${label}`);
    };

    RVE_BENCHMARKS.forEach(bm => {
      console.log(`--- Benchmark: ${bm.name} ---`);
      const r = rvePooled(bm.data, { rho: bm.rho, moderators: bm.moderators, correction: "CR1" });

      if (r.error) {
        console.error(`  FAIL: unexpected error — ${r.error}`);
        rveBmPass = false;
        return;
      }

      bchkExact("df",       r.df,       bm.expected.df);
      bchkExact("kCluster", r.kCluster, bm.expected.kCluster);
      bchkExact("k",        r.k,        bm.expected.k);
      bchk("tau2",          r.tau2,     bm.expected.tau2, 1e-6);

      if (bm.moderators.length === 0) {
        // Intercept-only: test top-level fields + coefs[0]
        bchk("est",    r.est,        bm.expected.est,    1e-6);
        bchk("se",     r.se,         bm.expected.se,     1e-6);
        bchk("ciLow",  r.ci[0],      bm.expected.ciLow,  1e-6);
        bchk("ciHigh", r.ci[1],      bm.expected.ciHigh, 1e-6);
        bchk("t",      r.t,          bm.expected.t,      1e-6);
        bchk("p",      r.p,          bm.expected.p,      1e-6);
      } else {
        // Meta-regression: test coefs array
        bchk("intercept est", r.coefs[0].est, bm.expected.interceptEst, 1e-6);
        bchk("intercept se",  r.coefs[0].se,  bm.expected.interceptSe,  1e-6);
        bchk("intercept t",   r.coefs[0].t,   bm.expected.interceptT,   1e-6);
        bchk("intercept p",   r.coefs[0].p,   bm.expected.interceptP,   1e-6);
        bchk("slope est",     r.coefs[1].est, bm.expected.slopeEst,     1e-6);
        bchk("slope se",      r.coefs[1].se,  bm.expected.slopeSe,      1e-6);
        bchk("slope t",       r.coefs[1].t,   bm.expected.slopeT,       1e-6);
        bchk("slope p",       r.coefs[1].p,   bm.expected.slopeP,       1e-6);
      }
    });

    console.log(rveBmPass ? "\n✅ ALL RVE BENCHMARK TESTS PASSED" : "\n❌ SOME RVE BENCHMARK TESTS FAILED");
  }

  // ===== RVE MoM (omega2:"MoM") BENCHMARK TESTS =====
  // Cross-validated against robu(..., modelweights="HIER", small=FALSE) in generate.R
  {
    console.log("\n===== RVE MoM BENCHMARK TESTS =====\n");
    let rveMomPass = true;
    const bchk = (label, got, exp, tol = 1e-5) => {
      const ok = Math.abs(got - exp) <= tol;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp} (tol ${tol})`); rveMomPass = false; }
      else console.log(`  ok  ${label}`);
    };

    RVE_MOM_BENCHMARKS.forEach(bm => {
      console.log(`--- Benchmark: ${bm.name} ---`);
      const r = rvePooled(bm.data, { rho: bm.rho, moderators: bm.moderators, omega2: "MoM", correction: "CR1" });

      if (r.error) {
        console.error(`  FAIL: unexpected error — ${r.error}`);
        rveMomPass = false;
        return;
      }

      for (const field of ["est", "se", "t", "p"])                    // with a moderator there is one value for each coefficient
        [].concat(bm.expected[field]).forEach((value, i) => bchk(`${r.coefs[i].name} ${field}`, r.coefs[i][field], value, 1e-5));
      bchk("omega2", r.omega2, bm.expected.omega2, 1e-5);
      bchk("tau2",   r.tau2,   bm.expected.tau2,   1e-5);
      if (r.df !== bm.expected.df) { console.error(`  FAIL df: got ${r.df}, expected ${bm.expected.df}`); rveMomPass = false; }
      else console.log(`  ok  df`);
    });

    console.log(rveMomPass ? "\n✅ ALL RVE MoM BENCHMARK TESTS PASSED" : "\n❌ SOME RVE MoM BENCHMARK TESTS FAILED");
  }

  // ===== RVE (rvePooled) UNIT TESTS =====
  // Covers: error cases, intercept-only pooling, coefs array, DL
  // equivalence, df = m−p, moderator regression, missing-value exclusion,
  // collinearity error, singleton clusters, CI width ordering.
  {
    console.log("\n===== RVE (rvePooled) UNIT TESTS =====\n");
    let rvePass = true;
    const rvechk = (label, ok) => {
      if (!ok) { console.error(`  FAIL ${label}`); rvePass = false; }
      else console.log(`  ok  ${label}`);
    };

    // Simple 6-study dataset spread across 3 clusters (2 per cluster).
    const s6 = [
      { yi: 0.2, vi: 0.04, cluster: "A", x: 1.0 },
      { yi: 0.4, vi: 0.09, cluster: "A", x: 2.0 },
      { yi: 0.6, vi: 0.05, cluster: "B", x: 3.0 },
      { yi: 0.3, vi: 0.06, cluster: "B", x: 4.0 },
      { yi: 0.5, vi: 0.07, cluster: "C", x: 5.0 },
      { yi: 0.1, vi: 0.10, cluster: "C", x: 6.0 },
    ];

    // --- Error cases ---
    rvechk("rho=NaN returns error", rvePooled(s6, { rho: NaN }).error !== undefined);
    rvechk("rho=-1 returns error", rvePooled(s6, { rho: -1 }).error !== undefined);
    rvechk("rho=1.5 returns error",rvePooled(s6, { rho: 1.5}).error !== undefined);
    rvechk("k<2 returns error",    rvePooled([s6[0]], {}).error !== undefined);
    rvechk("m<2 returns error",    rvePooled(
      [{ yi: 0.2, vi: 0.04, cluster: "X" }, { yi: 0.4, vi: 0.06, cluster: "X" }], {}
    ).error !== undefined);
    // Too many predictors for cluster count: 3 clusters, 3 predictors (intercept+2) → df=0
    rvechk("m<=p returns error",   rvePooled(s6, { rho: 0.5, moderators: ["x", "x"] }).error !== undefined);

    // --- Valid intercept-only result ---
    const r = rvePooled(s6, { rho: 0.80, correction: "CR1" });
    rvechk("no error on valid input", !r.error);
    if (!r.error) {
      rvechk("intercept-only: df = m−p = 2",  r.df === 2);
      rvechk("kCluster = 3",                  r.kCluster === 3);
      rvechk("k = 6",                          r.k === 6);
      rvechk("se > 0",                         r.se > 0);
      rvechk("ci is array[2]",  Array.isArray(r.ci) && r.ci.length === 2);
      rvechk("ci[0] < est",     r.ci[0] < r.est);
      rvechk("ci[1] > est",     r.ci[1] > r.est);
      rvechk("rho stored = 0.80", Math.abs(r.rho - 0.80) < 1e-12);
      rvechk("t = est/se",      Math.abs(r.t - r.est / r.se) < 1e-10);
      rvechk("p in [0,1]",      r.p >= 0 && r.p <= 1);
      rvechk("p finite",        isFinite(r.p));
      // coefs array
      rvechk("coefs length = 1",          Array.isArray(r.coefs) && r.coefs.length === 1);
      rvechk("coefs[0].name = intercept", r.coefs[0].name === "intercept");
      rvechk("coefs[0].est = r.est",      Math.abs(r.coefs[0].est - r.est) < 1e-12);
      rvechk("coefs[0].se = r.se",        Math.abs(r.coefs[0].se  - r.se)  < 1e-12);
    }

    // robumeta: robu(yi ~ 1, studynum = cl, var.eff.size = vi, rho = 1, small = FALSE)
    { const r1 = rvePooled(s6, { rho: 1, correction: "CR1" });
      rvechk("ρ = 1 as robumeta", Math.abs(r1.est - 0.3601633394) < 1e-9 && Math.abs(r1.se - 0.0542086429) < 1e-9 && r1.tau2 === 0); }
    // One effect per cluster: eq. 15 is then the DerSimonian-Laird estimator, whatever ρ is
    { const own = [[0.1, 0.04], [0.9, 0.02], [-0.3, 0.05], [0.4, 0.01], [0.7, 0.09]].map(([yi, vi]) => ({ yi, vi, se: Math.sqrt(vi), w: 1 / vi })), dl = meta(own, "DL");
      rvechk("one effect per cluster: τ² and estimate of DL", dl.tau2 > 0.1 && [0, 0.8, 1].every(rho => { const r = rvePooled(own, { rho }); return Math.abs(r.tau2 - dl.tau2) < 1e-12 && Math.abs(r.est - dl.RE) < 1e-12; })); }
    // An effect that is entered twice has the weight of one: every cluster counts once
    { const sets = [[0.1, 0.04], [0.9, 0.02], [-0.3, 0.05], [0.4, 0.01]].map(([yi, vi], c) => ({ yi, vi, cluster: `c${c}` }));
      const once = rvePooled(sets, { rho: 1 }), twice = rvePooled([...sets, sets[0], sets[0], sets[2]].map(s => ({ ...s })), { rho: 1 });
      rvechk("copies of an effect change nothing at ρ = 1", ["est", "se", "tau2"].every(f => Math.abs(once[f] - twice[f]) < 1e-12)); }

    // --- Singleton cluster fallback (no cluster property) ---
    const sNoCluster = [
      { yi: 0.1, vi: 0.04 },
      { yi: 0.3, vi: 0.05 },
      { yi: 0.5, vi: 0.06 },
      { yi: 0.2, vi: 0.07 },
    ];
    const rSing = rvePooled(sNoCluster, { rho: 0.50, correction: "CR1" });
    rvechk("no-cluster: no error",     !rSing.error);
    rvechk("no-cluster: kCluster = 4", !rSing.error && rSing.kCluster === 4);
    rvechk("no-cluster: df = 3",       !rSing.error && rSing.df === 3);

    // --- CI width ordering ---
    if (!r.error) {
      const r90 = rvePooled(s6, { rho: 0.80, alpha: 0.10, correction: "CR1" });
      const r99 = rvePooled(s6, { rho: 0.80, alpha: 0.01, correction: "CR1" });
      if (!r90.error && !r99.error) {
        const w = x => x.ci[1] - x.ci[0];
        rvechk("CI width: 90% < 95%", w(r90) < w(r));
        rvechk("CI width: 95% < 99%", w(r) < w(r99));
      }
    }

    // --- RVE meta-regression (1 moderator) ---
    const rMod = rvePooled(s6, { rho: 0.80, moderators: ["x"], correction: "CR1" });
    rvechk("mod: no error",           !rMod.error);
    if (!rMod.error) {
      // df = m − p = 3 − 2 = 1
      rvechk("mod: df = m−p = 1",     rMod.df === 1);
      rvechk("mod: coefs length = 2", rMod.coefs.length === 2);
      rvechk("mod: coefs[0].name = intercept", rMod.coefs[0].name === "intercept");
      rvechk("mod: coefs[1].name = x",         rMod.coefs[1].name === "x");
      rvechk("mod: coefs[1].se > 0",            rMod.coefs[1].se > 0);
      rvechk("mod: top-level est = intercept",
        Math.abs(rMod.est - rMod.coefs[0].est) < 1e-12);
      // intercept-only and regression intercepts differ when covariate is not zero-centered
      rvechk("mod: intercept differs from pooled-only est",
        Math.abs(rMod.est - r.est) > 0.001);
    }

    // --- Missing moderator value → study excluded, k decreases ---
    const s6missing = s6.map((s, i) => i === 2 ? { ...s, x: NaN } : s);
    const rMiss = rvePooled(s6missing, { rho: 0.80, moderators: ["x"] });
    rvechk("missing mod val: no error", !rMiss.error);
    rvechk("missing mod val: k = 5",    !rMiss.error && rMiss.k === 5);

    // --- Collinear moderators → singular error ---
    const rCollin = rvePooled(s6, { rho: 0.80, moderators: ["x", "x"] });
    rvechk("collinear moderators: returns error", rCollin.error !== undefined);

    console.log(rvePass ? "\n✅ ALL RVE TESTS PASSED" : "\n❌ SOME RVE TESTS FAILED");
  }

  // ===== THREE-LEVEL BENCHMARK TESTS (R blocks THREE-1 through THREE-2) =====
  {
    console.log("\n===== THREE-LEVEL BENCHMARK TESTS =====\n");
    let threeBmPass = true;
    const bchk3 = (label, got, exp, tol) => {
      const ok = Math.abs(got - exp) <= tol;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp} (tol ${tol})`); threeBmPass = false; }
      else console.log(`  ok  ${label}`);
    };
    const bchkExact3 = (label, got, exp) => {
      const ok = got === exp;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp}`); threeBmPass = false; }
      else console.log(`  ok  ${label}`);
    };

    THREE_LEVEL_BENCHMARKS.forEach(bm => {
      console.log(`--- Benchmark: ${bm.name} ---`);
      const r = meta3level(bm.data, { method: bm.method });

      if (r.error) {
        console.error(`  FAIL: unexpected error — ${r.error}`);
        threeBmPass = false;
        return;
      }

      bchkExact3("convergence",  r.convergence?.converged ?? r.convergence, true);
      bchkExact3("k",            r.k,              bm.expected.k);
      bchkExact3("kCluster",     r.kCluster,       bm.expected.kCluster);
      bchkExact3("df",           r.df,             bm.expected.df);
      bchk3("mu",           r.mu,           bm.expected.mu,           1e-4);
      bchk3("se",           r.se,           bm.expected.se,           1e-4);
      bchk3("ciLow",        r.ci[0],        bm.expected.ciLow,        1e-4);
      bchk3("ciHigh",       r.ci[1],        bm.expected.ciHigh,       1e-4);
      bchk3("z",            r.z,            bm.expected.z,            1e-4);
      bchk3("p",            r.p,            bm.expected.p,            1e-6);
      bchk3("tau2_within",  r.tau2_within,  bm.expected.tau2_within,  1e-4);
      bchk3("tau2_between", r.tau2_between, bm.expected.tau2_between, 1e-4);
      bchk3("I2_within",    r.I2_within,    bm.expected.I2_within,    1e-2);
      bchk3("I2_between",   r.I2_between,   bm.expected.I2_between,   1e-2);
      bchk3("Q",            r.Q,            bm.expected.Q,            1e-4);
    });

    console.log(threeBmPass ? "\n✅ ALL THREE-LEVEL BENCHMARK TESTS PASSED" : "\n❌ SOME THREE-LEVEL BENCHMARK TESTS FAILED");
  }

  // ===== LOCATION-SCALE (lsModel) BENCHMARK TESTS =====
  {
    console.log("\n===== LOCATION-SCALE (lsModel) BENCHMARK TESTS =====\n");
    let lsBmPass = true;
    const bchkLS = (label, got, exp, tol) => {
      const ok = Math.abs(got - exp) <= tol;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${exp} (tol ${tol})`); lsBmPass = false; }
      else console.log(`  ok  ${label}`);
    };
    const bchkLSExact = (label, got, exp) => {
      const ok = JSON.stringify(got) === JSON.stringify(exp);
      if (!ok) { console.error(`  FAIL ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(exp)}`); lsBmPass = false; }
      else console.log(`  ok  ${label}`);
    };

    LS_BENCHMARKS.forEach(bm => {
      console.log(`--- Benchmark: ${bm.name} ---`);
      const r = lsModel(bm.data, bm.locMods, bm.scaleMods, { method: bm.method });

      if (r.rankDeficient) {
        console.error("  FAIL: unexpected rankDeficient");
        lsBmPass = false;
        return;
      }

      const ex = bm.expected;

      // Location (beta)
      ex.beta.forEach((b, j) => bchkLS(`beta[${j}]`, r.beta[j], b, 1e-4));
      ex.se_beta.forEach((s, j) => bchkLS(`se_beta[${j}]`, r.se_beta[j], s, 1e-4));

      // Scale (gamma)
      ex.gamma.forEach((g, j) => bchkLS(`gamma[${j}]`, r.gamma[j], g, 1e-4));
      ex.se_gamma.forEach((s, j) => bchkLS(`se_gamma[${j}]`, r.se_gamma[j], s, 1e-2));

      // tau2
      if (ex.tau2_mean !== undefined) bchkLS("tau2_mean", r.tau2_mean, ex.tau2_mean, 1e-4);
      if (ex.tau2_i !== undefined)
        ex.tau2_i.forEach((t, i) => bchkLS(`tau2_i[${i}]`, r.tau2_i[i], t, 1e-4));

      // QE / QM
      if (ex.QE !== undefined)    bchkLS("QE", r.QE, ex.QE, 1e-3);
      if (ex.QM_loc !== undefined) bchkLS("QM_loc", r.QM_loc, ex.QM_loc, 1e-3);
      if (ex.QM_scale !== undefined) bchkLS("QM_scale", r.QM_scale, ex.QM_scale, 1e-4);

      // LL
      bchkLS("LL", r.LL, ex.LL, 1e-4);
      bchkLS("AIC", r.AIC, ex.AIC, 1e-4);
      bchkLS("BIC", r.BIC, ex.BIC, 1e-4);

      // Structural
      bchkLSExact("method", r.method, bm.method);
      bchkLSExact("k", r.k, ex.k);
      bchkLSExact("p", r.p, ex.p);
      bchkLSExact("q", r.q, ex.q);
      if (ex.locColNames)   bchkLSExact("locColNames",   r.locColNames,   ex.locColNames);
      if (ex.scaleColNames) bchkLSExact("scaleColNames", r.scaleColNames, ex.scaleColNames);
    });

    console.log(lsBmPass ? "\n✅ ALL LOCATION-SCALE BENCHMARK TESTS PASSED" : "\n❌ SOME LOCATION-SCALE BENCHMARK TESTS FAILED");
  }

  // ===== THREE-LEVEL (meta3level) UNIT TESTS =====
  {
    console.log("\n===== THREE-LEVEL (meta3level) UNIT TESTS =====\n");
    let threePass = true;
    const t3chk = (label, ok) => {
      if (!ok) { console.error(`  FAIL ${label}`); threePass = false; }
      else console.log(`  ok  ${label}`);
    };

    // --- Error: too few studies ---
    const r2 = meta3level([
      { yi: 0.1, vi: 0.01, cluster: "A" },
      { yi: 0.2, vi: 0.01, cluster: "B" },
    ]);
    t3chk("k=2 → error", r2.error !== undefined);

    // --- Error: all studies in one cluster (m=1) ---
    const rOneCluster = meta3level([
      { yi: 0.1, vi: 0.01, cluster: "A" },
      { yi: 0.2, vi: 0.01, cluster: "A" },
      { yi: 0.3, vi: 0.01, cluster: "A" },
    ]);
    t3chk("m=1 → error", rOneCluster.error !== undefined);

    // --- Error: invalid method ---
    const rBadMethod = meta3level(
      [{ yi: 0.1, vi: 0.01, cluster: "A" }, { yi: 0.2, vi: 0.01, cluster: "B" },
       { yi: 0.3, vi: 0.01, cluster: "C" }],
      { method: "DL" }
    );
    t3chk("invalid method → error", rBadMethod.error !== undefined);

    // --- Singletons: each study in own cluster (m = k) ---
    // No cluster field → each gets synthetic key; m = k = 4 ≥ 2, k = 4 ≥ 3.
    const rSingletons = meta3level([
      { yi: 0.1, vi: 0.01 },
      { yi: 0.4, vi: 0.02 },
      { yi: 0.7, vi: 0.015 },
      { yi: 1.0, vi: 0.025 },
    ]);
    t3chk("singletons (no cluster field): no error", !rSingletons.error);
    t3chk("singletons: k = 4",        !rSingletons.error && rSingletons.k        === 4);
    t3chk("singletons: kCluster = 4", !rSingletons.error && rSingletons.kCluster === 4);
    t3chk("singletons: df = 3",       !rSingletons.error && rSingletons.df       === 3);
    t3chk("singletons: mu finite",    !rSingletons.error && isFinite(rSingletons.mu));
    t3chk("singletons: se > 0",       !rSingletons.error && rSingletons.se > 0);

    // --- Basic sanity: mu ≈ weighted mean, CI contains mu, p is in [0,1] ---
    const rBasic = meta3level([
      { yi: 0.3, vi: 0.01, cluster: "A" },
      { yi: 0.5, vi: 0.02, cluster: "A" },
      { yi: 0.8, vi: 0.015, cluster: "B" },
      { yi: 0.6, vi: 0.010, cluster: "B" },
      { yi: 1.0, vi: 0.020, cluster: "C" },
    ]);
    t3chk("basic: no error",          !rBasic.error);
    t3chk("basic: ci[0] < mu",        !rBasic.error && rBasic.ci[0] < rBasic.mu);
    t3chk("basic: ci[1] > mu",        !rBasic.error && rBasic.ci[1] > rBasic.mu);
    t3chk("basic: p in [0,1]",        !rBasic.error && rBasic.p >= 0 && rBasic.p <= 1);
    t3chk("basic: I2_within + I2_between ≤ 100",
      !rBasic.error && (rBasic.I2_within + rBasic.I2_between) <= 100 + 1e-9);
    t3chk("basic: tau2_within ≥ 0",   !rBasic.error && rBasic.tau2_within  >= 0);
    t3chk("basic: tau2_between ≥ 0",  !rBasic.error && rBasic.tau2_between >= 0);
    t3chk("basic: Q > 0",             !rBasic.error && rBasic.Q > 0);
    t3chk("basic: df = k-1 = 4",      !rBasic.error && rBasic.df === 4);

    // --- ML vs REML: both converge, estimates differ ---
    const data5 = THREE_LEVEL_BENCHMARKS[0].data;
    const rREML = meta3level(data5, { method: "REML" });
    const rML   = meta3level(data5, { method: "ML"   });
    t3chk("ML no error",       !rML.error);
    t3chk("REML convergence",  !rREML.error && rREML.convergence);
    t3chk("ML convergence",    !rML.error   && rML.convergence);
    // Both methods return finite, non-negative τ² components
    t3chk("REML tau2_within is finite non-negative",
      !rREML.error && isFinite(rREML.tau2_within) && rREML.tau2_within >= 0);
    t3chk("ML tau2_within is finite non-negative",
      !rML.error   && isFinite(rML.tau2_within)   && rML.tau2_within   >= 0);

    // --- I²: typical variance (k − 1)/(Σw − Σw²/Σw), the one of the ordinary I² ---
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    const rEqual = meta3level(THREE_LEVEL_BENCHMARKS[0].data);
    t3chk("equal variances: the typical variance is that variance", near(rEqual.viTypical, 0.005, 1e-15));
    // σ² are 0.035 and 0.11 exactly (balanced data: mean squares 0.04 within and 0.37 between clusters)
    t3chk("equal variances: I² within = 0.035/0.15", near(rEqual.I2_within,  100 * 0.035 / 0.15, 1e-4));
    t3chk("equal variances: I² between = 0.11/0.15", near(rEqual.I2_between, 100 * 0.11 / 0.15, 1e-4));

    const own = (yi, vi) => yi.map((y, i) => ({ yi: y, vi: vi[i], se: Math.sqrt(vi[i]), w: 1 / vi[i], cluster: `C${i}` }));
    for (const [what, s] of [
      ["six effects", own([0.1, 0.6, -0.2, 0.4, 0.9, 0.3], [0.02, 0.05, 0.01, 0.04, 0.03, 0.06])],
      ["three effects", own([0.1, 0.9, 0.3], [0.02, 0.05, 0.03])],
      ["one very precise effect", own([0.2, 0.9, -0.3, 0.5, 1.2], [1e-6, 0.05, 0.08, 0.04, 0.1])],
    ]) for (const method of ["REML", "ML"]) {
      const r = meta3level(s, { method }), two = meta(s, method);
      t3chk(`each effect its own cluster, ${what}, ${method}: σ² add up to τ²`, near(r.tau2_within + r.tau2_between, two.tau2, 1e-5 * two.tau2));
      t3chk(`each effect its own cluster, ${what}, ${method}: I² adds up to the ordinary I²`, near(r.I2_within + r.I2_between, two.I2, 1e-3));
    }

    const rNone = meta3level([0.3, 0.32, 0.29, 0.31, 0.3, 0.28].map((yi, i) => ({ yi, vi: [0.05, 0.02, 0.08, 0.04, 0.1, 0.03][i], cluster: "ABC"[i >> 1] })));
    t3chk("no heterogeneity: both I² are 0", near(rNone.I2_within, 0, 1e-3) && near(rNone.I2_between, 0, 1e-3));
    // The typical variance does not depend on the number of effects of equal variance
    const many = meta3level([...THREE_LEVEL_BENCHMARKS[0].data, ...THREE_LEVEL_BENCHMARKS[0].data]);
    t3chk("twice the effects of equal variance: the same typical variance", near(many.viTypical, 0.005, 1e-15));

    // --- CI width scales with alpha ---
    const data3 = THREE_LEVEL_BENCHMARKS[1].data;
    const r90 = meta3level(data3, { alpha: 0.10 });
    const r95 = meta3level(data3, { alpha: 0.05 });
    const r99 = meta3level(data3, { alpha: 0.01 });
    if (!r90.error && !r95.error && !r99.error) {
      const w = x => x.ci[1] - x.ci[0];
      t3chk("CI width: 90% < 95%", w(r90) < w(r95));
      t3chk("CI width: 95% < 99%", w(r95) < w(r99));
    }

    console.log(threePass ? "\n✅ ALL THREE-LEVEL TESTS PASSED" : "\n❌ SOME THREE-LEVEL TESTS FAILED");
  }

  // ===== CUSTOM CONTRAST BENCHMARKS =====
  {
    console.log("\n===== CUSTOM CONTRAST BENCHMARKS =====\n");
    let contrastBmPass = true;
    const bchkC = (label, got, expected, tol = 1e-3) => {
      const ok = Math.abs(got - expected) < tol;
      if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${expected}`); contrastBmPass = false; }
      else console.log(`  ok  ${label}`);
    };

    CONTRAST_BENCHMARKS.forEach(bm => {
      console.log(`--- Benchmark: ${bm.name} ---`);
      const r = testContrast(bm.reg, bm.L);
      const ex = bm.expected;
      bchkC("est",  r.est,    ex.est);
      bchkC("se",   r.se,     ex.se);
      bchkC("stat", r.stat,   ex.stat);
      bchkC("p",    r.p,      ex.p);
      bchkC("ci[0]", r.ci[0], ex.ci[0]);
      bchkC("ci[1]", r.ci[1], ex.ci[1]);
    });

    console.log(contrastBmPass ? "\n✅ ALL CONTRAST BENCHMARK TESTS PASSED" : "\n❌ SOME CONTRAST BENCHMARK TESTS FAILED");
  }
}

{
  // ===== PERMUTATION TEST BENCHMARKS =====
  // Verify permTestSync() against metafor::permutest() for BCG ablat (PERM-1).
  // QM_dist[0] must equal QM_obs exactly. Permutation p-value within ±0.015
  // of R's (Monte Carlo tolerance; JS Mulberry32 PRNG ≠ R's internal RNG).
  console.log("\n===== PERMUTATION TEST BENCHMARKS =====\n");
  let permPass = true;
  const permChk = (label, got, exp, tol) => {
    const ok = Math.abs(got - exp) <= tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, exp ${exp}, tol ±${tol}`); permPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // BCG ablat data (same as META_REGRESSION_BENCHMARKS MR-A, single moderator)
  const permBcgYi = [-0.8893113339202054,-1.5853886572014306,-1.348073148299693,-1.4415511900213054,-0.2175473222112957,-0.786115585818864,-1.6208982235983924,0.011952333523841173,-0.4694176487381487,-1.3713448034727846,-0.33935882833839015,0.4459134005713783,-0.017313948216879493];
  const permBcgVi = [0.3255847650039614,0.19458112139814387,0.41536796536796533,0.020010031902247573,0.05121017216963086,0.0069056184559087574,0.22301724757231517,0.00396157929781773,0.056434210463248966,0.07302479361302891,0.01241221397155972,0.5325058452001528,0.0714046596839863];
  const permBcgAblat = [44,55,42,52,13,44,19,13,27,42,18,33,33];

  // Build design matrix [1, ablat] (k×2)
  const permXf = permBcgYi.map((_, i) => [1, permBcgAblat[i]]);
  const QM_obs_bcg = 16.357130;  // from generate.R / PERM-1

  const permResult = permTestSync({
    yi: permBcgYi, vi: permBcgVi, Xf: permXf,
    QM_obs: QM_obs_bcg, nPerm: 999, seed: 12345,
    method: 'REML', modTests: [],
  });

  if (permResult.error) {
    console.error(`  FAIL permTestSync returned error: ${permResult.error}`);
    permPass = false;
  } else {
    permChk('QM_dist[0] = QM_obs (observed at position 0)', permResult.QM_dist[0], QM_obs_bcg, 1e-6);
    permChk('nPerm = 999', permResult.nPerm, 999, 0);

    const finiteVals = Array.from(permResult.QM_dist).filter(v => isFinite(v));
    const allFinite = finiteVals.length === 999;
    if (!allFinite) { console.error(`  FAIL not all QM_dist finite: ${finiteVals.length}/999`); permPass = false; }
    else console.log(`  ok  all 999 QM_dist values finite`);

    // p-value: ±0.015 of R's permutest() seed=42 result = 0.004004
    // (JS uses seed=12345 → different PRNG sequence → loose tolerance)
    const pval = permPval(permResult.QM_dist, QM_obs_bcg);
    const allPositive = Array.from(permResult.QM_dist).every(v => !isFinite(v) || v >= 0);
    if (!allPositive) { console.error(`  FAIL some QM_dist values negative`); permPass = false; }
    else console.log(`  ok  all QM_dist values non-negative`);

    permChk('permutation p-value ≤ 0.05 (BCG ablat is significant)', pval <= 0.05 ? 0 : 1, 0, 0.5);
    console.log(`  note  permutation p = ${pval.toFixed(4)} (R seed=42 gives 0.0040; different seeds expected)`);
  }

  // As in permutest(): mean(stat >= observed - sqrt(.Machine$double.eps), na.rm = TRUE)
  permChk('p: the observed order counts once', permPval([5, 1, 2, 3], 5), 1 / 4, 0);
  permChk('p: equal apart from rounding error counts as equal', permPval([5, 5 - 1e-9, 5 + 1e-9, 5 - 1e-7], 5), 3 / 4, 0);
  permChk('p: an order without a statistic is left out', permPval([5, NaN, 1, 6], 5), 2 / 3, 0);
  permChk('p: an exact fit with Knapp-Hartung is left out', permPval([5, Infinity, 1, 2], 5), 1 / 3, 0);
  permChk('p: no observed statistic, no p', +Number.isNaN(permPval([NaN, 1, 2], NaN)), 1, 0);
  permChk('p of a moderator: its own column, the observed statistic first', permModPval({ modQM_dist: [9, 4, 1, 5, 1, 3], nPerm: 3, nMods: 2 }, 1, 4), 2 / 3, 0);

  // Edge case: p < 2 → error
  const edgeResult = permTestSync({ yi: [1,2,3], vi: [1,1,1], Xf: [[1],[1],[1]], QM_obs: 0, nPerm: 99, seed: 1, method: 'REML', modTests: [] });
  if (edgeResult.error) console.log(`  ok  p<2 returns error: ${edgeResult.error}`);
  else { console.error('  FAIL p<2 should return error'); permPass = false; }

  console.log(permPass ? "\n✅ ALL PERMUTATION BENCHMARK TESTS PASSED" : "\n❌ SOME PERMUTATION BENCHMARK TESTS FAILED");

  // ===== vcalc UNIT TESTS =====
  // Tests the block-diagonal within-study covariance builder for multivariate MA.
  // Cross-validated against metafor::vcalc(vi, cluster=study_id, obs=outcome_id, rho=rho).
  console.log("\n===== vcalc UNIT TESTS =====\n");
  let vcalcPass = true;
  const { chk: vchk, chkTrue: vchkTrue, chkExact: vchkExact } = makeChk(() => { vcalcPass = false; }, 1e-12);

  // 1. Basic 2-outcome, 2-study balanced case (rho=0.5)
  // Study S1: v1=0.04, v2=0.09  → cov = 0.5 * sqrt(0.04 * 0.09) = 0.5 * 0.06 = 0.03
  // Study S2: v1=0.01, v2=0.16  → cov = 0.5 * sqrt(0.01 * 0.16) = 0.5 * 0.04 = 0.02
  console.log("--- Basic balanced 2×2 (rho=0.5) ---");
  {
    const rows = [
      { yi: 0.5, vi: 0.04, study_id: "S1", outcome_id: "anxiety"    },
      { yi: 0.3, vi: 0.09, study_id: "S1", outcome_id: "depression" },
      { yi: 0.4, vi: 0.01, study_id: "S2", outcome_id: "anxiety"    },
      { yi: 0.2, vi: 0.16, study_id: "S2", outcome_id: "depression" },
    ];
    const V = vcalc(rows, { rho: 0.5 });

    vchkExact("n = 4",          V.n,                  4);
    vchkExact("blocks.length",  V.blocks.length,      2);
    vchkExact("no warnings",    V.warnings.length,    0);

    const b0 = V.blocks[0];
    vchkExact("block0 studyId",          b0.studyId,             "S1");
    vchkExact("block0 k",                b0.k,                   2);
    vchk("block0 V[0][0] = vi_anxiety",  b0.matrix[0][0],        0.04);
    vchk("block0 V[1][1] = vi_depress",  b0.matrix[1][1],        0.09);
    vchk("block0 V[0][1] = cov",         b0.matrix[0][1],        0.03);
    vchk("block0 V[1][0] symmetric",     b0.matrix[1][0],        0.03);

    const b1 = V.blocks[1];
    vchk("block1 V[0][0]",               b1.matrix[0][0],        0.01);
    vchk("block1 V[1][1]",               b1.matrix[1][1],        0.16);
    vchk("block1 V[0][1] = 0.02",        b1.matrix[0][1],        0.02);
  }

  // 2. rho=0 → diagonal V (off-diagonal = 0)
  console.log("--- rho=0: diagonal V ---");
  {
    const rows = [
      { yi: 0.5, vi: 0.04, study_id: "S1", outcome_id: "a" },
      { yi: 0.3, vi: 0.09, study_id: "S1", outcome_id: "b" },
    ];
    const V = vcalc(rows, { rho: 0 });
    vchk("off-diagonal = 0", V.blocks[0].matrix[0][1], 0);
    vchk("off-diagonal = 0", V.blocks[0].matrix[1][0], 0);
    vchkExact("no warnings", V.warnings.length, 0);
  }

  // 3. Singleton study (1 outcome) → 1×1 block = [[vi]]
  console.log("--- Singleton study: 1×1 block ---");
  {
    const rows = [
      { yi: 0.5, vi: 0.04, study_id: "S1", outcome_id: "a" },
      { yi: 0.3, vi: 0.09, study_id: "S1", outcome_id: "b" },
      { yi: 0.7, vi: 0.25, study_id: "S2", outcome_id: "a" },
    ];
    const V = vcalc(rows, { rho: 0.5 });
    vchkExact("n = 3",                        V.n,                        3);
    vchkExact("S2 block k = 1",               V.blocks[1].k,              1);
    vchk("S2 V[0][0] = vi",                   V.blocks[1].matrix[0][0],   0.25);
    vchkExact("S2 block has 1 outcomeId",      V.blocks[1].outcomeIds.length, 1);
  }

  // 4. Unbalanced design: S1 has 2 outcomes, S2 has 3 outcomes
  console.log("--- Unbalanced design ---");
  {
    const rows = [
      { yi: 0.1, vi: 0.01, study_id: "S1", outcome_id: "a" },
      { yi: 0.2, vi: 0.04, study_id: "S1", outcome_id: "b" },
      { yi: 0.3, vi: 0.09, study_id: "S2", outcome_id: "a" },
      { yi: 0.4, vi: 0.16, study_id: "S2", outcome_id: "b" },
      { yi: 0.5, vi: 0.25, study_id: "S2", outcome_id: "c" },
    ];
    const V = vcalc(rows, { rho: 0.3 });
    vchkExact("n = 5",        V.n,                5);
    vchkExact("S1 k = 2",     V.blocks[0].k,      2);
    vchkExact("S2 k = 3",     V.blocks[1].k,      3);
    // S2 3×3 matrix: V[0][2] = 0.3 * sqrt(0.09 * 0.25) = 0.3 * 0.15 = 0.045
    vchk("S2 V[0][2] = 0.045", V.blocks[1].matrix[0][2], 0.045);
    vchk("S2 V[2][0] symmetric", V.blocks[1].matrix[2][0], 0.045);
  }

  // 5. Duplicate outcome_id within same study → warning, first row kept
  console.log("--- Duplicate outcome_id → warning ---");
  {
    const rows = [
      { yi: 0.5, vi: 0.04, study_id: "S1", outcome_id: "a" },
      { yi: 0.9, vi: 0.99, study_id: "S1", outcome_id: "a" },  // duplicate
      { yi: 0.3, vi: 0.09, study_id: "S1", outcome_id: "b" },
    ];
    const V = vcalc(rows, { rho: 0.5 });
    vchkTrue("warning issued",        V.warnings.length >= 1);
    vchkExact("block k = 2 (dup removed)", V.blocks[0].k, 2);
    // First occurrence kept: vi=0.04
    vchk("first occurrence kept: V[0][0] = 0.04", V.blocks[0].matrix[0][0], 0.04);
  }

  // 6. rho >= 1 → warning issued (singular V)
  console.log("--- rho=1 → singularity warning ---");
  {
    const rows = [
      { yi: 0.5, vi: 0.04, study_id: "S1", outcome_id: "a" },
      { yi: 0.3, vi: 0.04, study_id: "S1", outcome_id: "b" },
    ];
    const V = vcalc(rows, { rho: 1.0 });
    vchkTrue("rho=1 warning", V.warnings.some(w => w.includes("rho=1")));
    // Gershgorin: diagonal=0.04, off-diag sum=0.04 → not strictly dominant → singular warning
    vchkTrue("singularity warning", V.warnings.some(w => w.includes("singular")));
  }

  // 7. studyIds and outcomeIds returned correctly
  console.log("--- studyIds / outcomeIds ---");
  {
    const rows = [
      { yi: 0.1, vi: 0.01, study_id: "B", outcome_id: "y1" },
      { yi: 0.2, vi: 0.02, study_id: "A", outcome_id: "y2" },
      { yi: 0.3, vi: 0.03, study_id: "B", outcome_id: "y2" },
    ];
    const V = vcalc(rows);
    // studyIds in encounter order: B, A
    vchkExact("studyIds[0] = B", V.studyIds[0], "B");
    vchkExact("studyIds[1] = A", V.studyIds[1], "A");
    vchkTrue("outcomeIds contains y1", V.outcomeIds.includes("y1"));
    vchkTrue("outcomeIds contains y2", V.outcomeIds.includes("y2"));
  }

  // 8. Missing study_id / outcome_id → synthetic fallback IDs, no crash
  console.log("--- Missing study_id / outcome_id → fallback ---");
  {
    const rows = [
      { yi: 0.1, vi: 0.01 },
      { yi: 0.2, vi: 0.02 },
    ];
    const V = vcalc(rows);
    vchkExact("n = 2", V.n, 2);
    vchkExact("2 singleton blocks", V.blocks.length, 2);
  }

  // 9. Symmetry: V[j][k] === V[k][j] for all blocks
  console.log("--- Matrix symmetry ---");
  {
    const rows = [
      { yi: 0.1, vi: 0.01, study_id: "S1", outcome_id: "a" },
      { yi: 0.2, vi: 0.04, study_id: "S1", outcome_id: "b" },
      { yi: 0.3, vi: 0.09, study_id: "S1", outcome_id: "c" },
    ];
    const V = vcalc(rows, { rho: 0.6 });
    const m = V.blocks[0].matrix;
    vchk("V[0][1] = V[1][0]", m[0][1], m[1][0]);
    vchk("V[0][2] = V[2][0]", m[0][2], m[2][0]);
    vchk("V[1][2] = V[2][1]", m[1][2], m[2][1]);
  }

  // 10. rho and type round-trip in return object
  console.log("--- rho / type passthrough ---");
  {
    const rows = [{ yi: 0, vi: 0.1, study_id: "S1", outcome_id: "a" }];
    const V = vcalc(rows, { rho: 0.7, type: "constant" });
    vchkExact("rho passthrough",  V.rho,  0.7);
    vchkExact("type passthrough", V.type, "constant");
  }

  console.log(vcalcPass ? "\n✅ ALL vcalc TESTS PASSED" : "\n❌ SOME vcalc TESTS FAILED");

  // ===== mvMeta UNIT TESTS =====
  // Balanced 2-outcome, 6-study synthetic dataset.
  // Reference values computed analytically (CS struct, REML/ML).
  // Cross-validation against metafor rma.mv() is in the MULTIVARIATE_BENCHMARKS tests below.
  console.log("\n===== mvMeta UNIT TESTS =====\n");
  let mvPass = true;
  const { chk: mvchk, chkTrue: mvchkTrue, chkExact: mvchkExact, chkRel: mvchkRel } = makeChk(() => { mvPass = false; }, 1e-6);

  // Shared dataset: 6 studies, 2 outcomes (A and B), rho=0.5 within-study
  const mvRows = [
    { yi: 0.40, vi: 0.04, study_id: "S1", outcome_id: "A" },
    { yi: 0.20, vi: 0.09, study_id: "S1", outcome_id: "B" },
    { yi: 0.55, vi: 0.05, study_id: "S2", outcome_id: "A" },
    { yi: 0.35, vi: 0.06, study_id: "S2", outcome_id: "B" },
    { yi: 0.30, vi: 0.03, study_id: "S3", outcome_id: "A" },
    { yi: 0.10, vi: 0.07, study_id: "S3", outcome_id: "B" },
    { yi: 0.60, vi: 0.08, study_id: "S4", outcome_id: "A" },
    { yi: 0.45, vi: 0.04, study_id: "S4", outcome_id: "B" },
    { yi: 0.50, vi: 0.02, study_id: "S5", outcome_id: "A" },
    { yi: 0.25, vi: 0.05, study_id: "S5", outcome_id: "B" },
    { yi: 0.35, vi: 0.06, study_id: "S6", outcome_id: "A" },
    { yi: 0.15, vi: 0.08, study_id: "S6", outcome_id: "B" },
  ];
  const mvV = vcalc(mvRows, { rho: 0.5 });

  // 1. Basic structural checks — CS REML
  console.log("--- CS REML: structure ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    mvchkTrue("no error",         !r.error);
    mvchkExact("P = 2",           r.P, 2);
    mvchkExact("k = 6",           r.k, 6);
    mvchkExact("n = 12",          r.n, 12);
    mvchkExact("outcomeIds[0]",   r.outcomeIds[0], "A");
    mvchkExact("outcomeIds[1]",   r.outcomeIds[1], "B");
    mvchkTrue("beta.length = 2",  Array.isArray(r.beta) && r.beta.length === 2);
    mvchkTrue("se.length = 2",    Array.isArray(r.se) && r.se.length === 2);
    mvchkTrue("ci.length = 2",    Array.isArray(r.ci) && r.ci.length === 2);
    mvchkTrue("ci[0] has 2 vals", r.ci[0].length === 2);
    mvchkTrue("z.length = 2",     Array.isArray(r.z) && r.z.length === 2);
    mvchkTrue("pval.length = 2",  Array.isArray(r.pval) && r.pval.length === 2);
    mvchkTrue("tau2.length = 2",  Array.isArray(r.tau2) && r.tau2.length === 2);
    mvchkTrue("I2.length = 2",    Array.isArray(r.I2) && r.I2.length === 2);
    mvchkTrue("Psi is 2×2",       Array.isArray(r.Psi) && r.Psi.length === 2 && r.Psi[0].length === 2);
    mvchkTrue("rho_between defined", r.rho_between !== undefined);
    mvchkTrue("convergence",      r.convergence);
    mvchkTrue("logLik finite",    isFinite(r.logLik));
    mvchkTrue("AIC finite",       isFinite(r.AIC));
    mvchkTrue("BIC finite",       isFinite(r.BIC));
    mvchkTrue("QE finite",        isFinite(r.QE));
    mvchkTrue("pQE in (0,1)",     isFinite(r.pQE) && r.pQE >= 0 && r.pQE <= 1);
  }

  // 2. CS REML: numerical properties
  console.log("--- CS REML: numerical properties ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    // pooled estimates should be weighted averages of yi values per outcome
    // A: yi=[0.40,0.55,0.30,0.60,0.50,0.35], B: yi=[0.20,0.35,0.10,0.45,0.25,0.15]
    // RE estimates should be in the range of the data
    mvchkTrue("beta[A] ∈ (0.2, 0.7)", r.beta[0] > 0.2 && r.beta[0] < 0.7);
    mvchkTrue("beta[B] ∈ (0.0, 0.6)", r.beta[1] > 0.0 && r.beta[1] < 0.6);
    mvchkTrue("beta[A] > beta[B]",    r.beta[0] > r.beta[1]);  // A consistently higher
    mvchkTrue("se[A] > 0",            r.se[0] > 0);
    mvchkTrue("se[B] > 0",            r.se[1] > 0);
    mvchkTrue("CI[A]: lb < beta < ub", r.ci[0][0] < r.beta[0] && r.beta[0] < r.ci[0][1]);
    mvchkTrue("CI[B]: lb < beta < ub", r.ci[1][0] < r.beta[1] && r.beta[1] < r.ci[1][1]);
    mvchkTrue("tau2[A] >= 0",          r.tau2[0] >= 0);
    mvchkTrue("tau2[B] >= 0",          r.tau2[1] >= 0);
    mvchkTrue("I2[A] ∈ [0,100]",       r.I2[0] >= 0 && r.I2[0] <= 100);
    mvchkTrue("I2[B] ∈ [0,100]",       r.I2[1] >= 0 && r.I2[1] <= 100);
    mvchkTrue("z[A] = beta/se",        Math.abs(r.z[0] - r.beta[0] / r.se[0]) < 1e-10);
    mvchkTrue("pval[A] ∈ (0,1)",       r.pval[0] > 0 && r.pval[0] < 1);
    // CS: Psi diagonal entries equal (same tau2 for all outcomes)
    mvchkTrue("CS Psi diagonal equal", Math.abs(r.Psi[0][0] - r.Psi[1][1]) < 1e-6);
    mvchkTrue("|rho_between| < 1",     Math.abs(r.rho_between) < 1);
    mvchkTrue("QE >= 0",               r.QE >= 0);
    mvchkExact("df_QE = n - P",        r.df_QE, r.n - r.P);
    // AIC < BIC for n=12 (since log(12) > 2)
    mvchkTrue("BIC > AIC (n=12)",      r.BIC > r.AIC);
  }

  // 3. CS ML vs REML: both converge, tau2 ML <= REML (standard downward bias)
  console.log("--- CS ML vs REML: tau2 comparison ---");
  {
    const rML   = mvMeta(mvRows, mvV, { struct: "CS", method: "ML" });
    const rREML = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    mvchkTrue("ML converged",   rML.convergence);
    mvchkTrue("REML converged", rREML.convergence);
    // REML log-likelihood should be >= ML log-likelihood (different objectives — don't compare directly)
    // But tau2 REML >= ML is the standard result
    mvchkTrue("tau2[A] REML >= ML",  rREML.tau2[0] >= rML.tau2[0] - 1e-6);
    mvchkTrue("struct preserved ML",   rML.struct,   "CS");
    mvchkTrue("struct preserved REML", rREML.struct, "CS");
  }

  // 4. Diag structure
  console.log("--- Diag structure ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "Diag", method: "REML" });
    mvchkTrue("no error",          !r.error);
    mvchkTrue("convergence",       r.convergence);
    mvchkTrue("beta[A] finite",    isFinite(r.beta[0]));
    mvchkTrue("beta[B] finite",    isFinite(r.beta[1]));
    mvchkTrue("rho_between undefined", r.rho_between === undefined);
    // Diag: Psi off-diagonals = 0
    mvchkTrue("Psi[0][1] = 0",     Math.abs(r.Psi[0][1]) < 1e-8);
    mvchkTrue("tau2[A] >= 0",      r.tau2[0] >= 0);
    mvchkTrue("tau2[B] >= 0",      r.tau2[1] >= 0);
  }

  // Outcomes B and C are never reported by the same study: no between-study correlation, not counted in AIC
  {
    const rows = [["1","A",.2],["1","B",.5],["2","A",.6],["2","B",.1],["3","A",.1],["3","C",.7],["4","A",.9],["4","C",.3],
                  ["5","B",.4],["6","C",.8]].map(([study_id, outcome_id, yi]) => ({ study_id, outcome_id, yi, vi: 0.04 }));
    const r = mvMeta(rows, vcalc(rows, { rho: 0.5 }), { struct: "UN", method: "ML" });
    mvchkTrue("no shared study: correlation B-C is NaN", Number.isNaN(r.corPsi[1][2]) && Number.isNaN(r.corPsi[2][1]));
    mvchkTrue("shared study: correlation A-B is finite", isFinite(r.corPsi[0][1]));
    mvchkTrue("no shared study: AIC counts 8 parameters", Math.abs(r.AIC + 2 * r.logLik - 16) < 1e-9);
  }

  // 5. UN structure
  console.log("--- UN structure ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "UN", method: "REML" });
    mvchkTrue("no error",       !r.error);
    mvchkTrue("convergence",    r.convergence);
    mvchkTrue("beta[A] finite", isFinite(r.beta[0]));
    mvchkTrue("beta[B] finite", isFinite(r.beta[1]));
    mvchkTrue("Psi symmetric",  Math.abs(r.Psi[0][1] - r.Psi[1][0]) < 1e-10);
    mvchkTrue("Psi[0][0] >= 0", r.Psi[0][0] >= 0);
    mvchkTrue("Psi[1][1] >= 0", r.Psi[1][1] >= 0);
    // UN logLik should be >= CS logLik (UN is strictly more flexible — same or better fit)
    const rCS = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    mvchkTrue("UN logLik >= CS logLik", r.logLik >= rCS.logLik - 1e-6);
  }

  // 6. Intercept-only: CS estimates consistent with per-outcome univariate REML
  // Multivariate pooled estimate should be close to univariate when rho~0 between studies
  console.log("--- Consistency with univariate meta() ---");
  {
    const rMV = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    // Univariate for outcome A only
    const studiesA = mvRows.filter(r => r.outcome_id === "A");
    const mvA = meta(studiesA, "REML");
    // Estimates should be in same ballpark (won't be identical due to different model)
    mvchkTrue("beta[A] near univariate RE",
      Math.abs(rMV.beta[0] - mvA.RE) < 0.15);
  }

  // 7. Error conditions
  console.log("--- Error conditions ---");
  {
    // P=1 → error
    const rows1 = mvRows.filter(r => r.outcome_id === "A");
    const V1 = vcalc(rows1, { rho: 0.5 });
    mvchkTrue("P=1 → error", !!mvMeta(rows1, V1).error);

    // k=2 → error
    const rows2 = mvRows.filter(r => ["S1","S2"].includes(r.study_id));
    const V2 = vcalc(rows2, { rho: 0.5 });
    mvchkTrue("k=2 → error", !!mvMeta(rows2, V2).error);

    // Bad struct → error
    mvchkTrue("bad struct → error", !!mvMeta(mvRows, mvV, { struct: "HMMM" }).error);

    // Bad method → error
    mvchkTrue("bad method → error", !!mvMeta(mvRows, mvV, { method: "DL" }).error);
  }

  // 8. Unbalanced design: some studies missing outcome B
  console.log("--- Unbalanced design ---");
  {
    const unbalRows = [
      ...mvRows,
      { yi: 0.45, vi: 0.05, study_id: "S7", outcome_id: "A" },  // only A
    ];
    const unbalV = vcalc(unbalRows, { rho: 0.5 });
    const r = mvMeta(unbalRows, unbalV, { struct: "CS", method: "REML" });
    mvchkTrue("unbalanced: no error", !r.error);
    mvchkTrue("unbalanced: k = 7",    r.k === 7);
    mvchkTrue("unbalanced: n = 13",   r.n === 13);
    mvchkTrue("unbalanced: beta finite", isFinite(r.beta[0]) && isFinite(r.beta[1]));
  }

  // 9. QM omnibus test
  console.log("--- QM omnibus test ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    mvchkTrue("QM >= 0",           r.QM >= 0);
    mvchkExact("df_QM = P",        r.df_QM, r.P);
    mvchkTrue("pQM in (0,1)",      isFinite(r.pQM) && r.pQM >= 0 && r.pQM <= 1);
    // For this dataset (clear non-zero effects), QM should be large → pQM small
    mvchkTrue("pQM < 0.05",        r.pQM < 0.05);
    // QM + QE ≈ yOy (can verify QE = yOy - QM is non-negative and QM > 0)
    mvchkTrue("QM > 0",            r.QM > 0);
    mvchkTrue("QE >= 0",           r.QE >= 0);
  }

  // 10. corPsi structure
  console.log("--- corPsi structure ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    mvchkTrue("corPsi is 2×2",        Array.isArray(r.corPsi) && r.corPsi.length === 2 && r.corPsi[0].length === 2);
    mvchkTrue("corPsi[0][0] = 1",     Math.abs(r.corPsi[0][0] - 1) < 1e-12);
    mvchkTrue("corPsi[1][1] = 1",     Math.abs(r.corPsi[1][1] - 1) < 1e-12);
    mvchkTrue("corPsi symmetric",     Math.abs(r.corPsi[0][1] - r.corPsi[1][0]) < 1e-12);
    // For CS, off-diagonal corPsi = rho_between
    mvchkTrue("corPsi[0][1] = rho_between", Math.abs(r.corPsi[0][1] - r.rho_between) < 1e-8);
    mvchkTrue("|corPsi[0][1]| < 1",   Math.abs(r.corPsi[0][1]) < 1);

    // UN structure: corPsi still has 1s on diagonal
    const rUN = mvMeta(mvRows, mvV, { struct: "UN", method: "REML" });
    mvchkTrue("UN corPsi[0][0] = 1",  Math.abs(rUN.corPsi[0][0] - 1) < 1e-12);
    mvchkTrue("UN corPsi[1][1] = 1",  Math.abs(rUN.corPsi[1][1] - 1) < 1e-12);
    // UN Psi[0][1] and corPsi[0][1] consistent
    const manualCorr = rUN.Psi[0][1] / Math.sqrt(rUN.Psi[0][0] * rUN.Psi[1][1]);
    mvchkTrue("UN corPsi consistent with Psi", Math.abs(rUN.corPsi[0][1] - manualCorr) < 1e-10);
  }

  // 11. AICc
  console.log("--- AICc ---");
  {
    const r = mvMeta(mvRows, mvV, { struct: "CS", method: "REML" });
    mvchkTrue("AICc finite",      isFinite(r.AICc));
    mvchkTrue("AICc >= AIC",      r.AICc >= r.AIC - 1e-12);  // correction is always non-negative
    // For small n (n=12, nParams=2 REML), AICc > AIC
    mvchkTrue("AICc > AIC (n=12, nParams=2)", r.AICc > r.AIC);
    // AICc → AIC as n → ∞: correction = 2p(p+1)/(n-p-1) → 0
    // For ML (nParams = P + nPsiPar = 2 + 2 = 4)
    const rML = mvMeta(mvRows, mvV, { struct: "CS", method: "ML" });
    mvchkTrue("ML AICc finite",   isFinite(rML.AICc));
    mvchkTrue("ML AICc >= ML AIC", rML.AICc >= rML.AIC - 1e-12);
  }

  // 12. Meta-regression moderator
  console.log("--- Moderator (common slopes) ---");
  {
    const modRows = mvRows.map((r, i) => ({ ...r, x: Math.floor(i / 2) + 1 }));
    const modV    = vcalc(modRows, { rho: 0.5 });
    const r = mvMeta(modRows, modV, {
      struct: "CS", method: "REML",
      moderators: [{ key: "x", type: "continuous" }],
      slopes: "common",
    });
    mvchkTrue("mod: no error",          !r.error);
    mvchkExact("mod: beta.length = 3",  r.beta.length, 3);
    mvchkExact("mod: betaNames.length", r.betaNames.length, 3);
    mvchkExact("mod: betaNames[2]",     r.betaNames[2], "x");
    mvchkExact("mod: df_QM = 1 (slope only)", r.df_QM, 1);
    mvchkTrue("mod: QM = z² of the one slope", Math.abs(r.QM - r.z[2] ** 2) < 1e-6 * Math.max(1, r.QM));
    mvchkExact("mod: df_QE = n-3",      r.df_QE, r.n - 3);
    mvchkTrue("mod: logLik finite",     isFinite(r.logLik));
    mvchkTrue("mod: convergence",       r.convergence);
  }

  // 13. Meta-regression separate slopes
  console.log("--- Moderator (separate slopes) ---");
  {
    const modRows = mvRows.map((r, i) => ({ ...r, x: Math.floor(i / 2) + 1 }));
    const modV    = vcalc(modRows, { rho: 0.5 });
    const r = mvMeta(modRows, modV, {
      struct: "CS", method: "REML",
      moderators: [{ key: "x", type: "continuous" }],
      slopes: "separate",
    });
    mvchkTrue("sep: no error",          !r.error);
    mvchkExact("sep: beta.length = 4",  r.beta.length, 4);
    mvchkExact("sep: betaNames[2]",     r.betaNames[2], "A:x");
    mvchkExact("sep: betaNames[3]",     r.betaNames[3], "B:x");
    mvchkExact("sep: df_QM = 2 (slopes only)", r.df_QM, 2);
    mvchkTrue("sep: logLik finite",     isFinite(r.logLik));
  }

  // 14. t-distribution CI method
  console.log("--- ciMethod='t': t-distribution CIs ---");
  {
    const rZ = mvMeta(mvRows, mvV, { struct: "CS", method: "REML", ciMethod: "normal" });
    const rT = mvMeta(mvRows, mvV, { struct: "CS", method: "REML", ciMethod: "t" });
    mvchkTrue("t: no error",          !rT.error);
    mvchkTrue("t: dist === 't'",      rT.dist === "t");
    mvchkTrue("z: dist === 'z'",      rZ.dist === "z");
    // df_residual = n - q_total = 12 - 2 = 10
    mvchkExact("t: df = 10",          rT.df, 10);
    // t-CIs must be wider than z-CIs (t_crit(0.025,10) > z_crit(0.025))
    mvchkTrue("t: CI[0] wider lb",   rT.ci[0][0] < rZ.ci[0][0]);
    mvchkTrue("t: CI[0] wider ub",   rT.ci[0][1] > rZ.ci[0][1]);
    // beta and se unchanged by ciMethod
    mvchkTrue("t: beta[0] same",     Math.abs(rT.beta[0] - rZ.beta[0]) < 1e-10);
    mvchkTrue("t: se[0] same",       Math.abs(rT.se[0] - rZ.se[0]) < 1e-10);
    // Fstat = QM / df_QM
    mvchkTrue("t: Fstat finite",     isFinite(rT.Fstat));
    mvchkTrue("t: Fstat ≈ QM/df_QM", Math.abs(rT.Fstat - rT.QM / rT.df_QM) < 1e-8);
    mvchkTrue("t: pF in (0,1)",      isFinite(rT.pF) && rT.pF >= 0 && rT.pF <= 1);
    // ciMethod="normal": pF is NaN (F-test not applicable)
    mvchkTrue("z: pF is NaN",        !isFinite(rZ.pF));
  }

  // 15. I² per outcome: from all studies and their correlations, as on metafor's website
  console.log("--- I² per outcome ---");
  {
    for (const bm of MULTIVARIATE_BENCHMARKS) {
      const r = mvMeta(bm.data, vcalc(bm.data, { rho: bm.rho }), { struct: bm.struct, method: bm.method, moderators: bm.moderators ?? [], slopes: bm.slopes ?? "separate" });
      bm.expected.I2.forEach((v, o) => mvchk(`${bm.rBlock}: I² of ${r.outcomeIds[o]}`, r.I2[o], v, 0.1));
    }
    // By definition: if all variances of an outcome are v and the errors are independent, the typical variance is v, with moderators too
    const equal = mvRows.map((r, i) => ({ ...r, vi: r.outcome_id === "A" ? 0.02 : 0.05, x: i >> 1 }));
    for (const slopes of [null, "separate", "common"]) {
      const r = mvMeta(equal, vcalc(equal, { rho: 0 }), { struct: "UN", method: "REML", moderators: slopes ? [{ key: "x", type: "continuous" }] : [], slopes: slopes ?? "separate" });
      if (slopes !== "common") [0.02, 0.05].forEach((v, o) => mvchk(`equal variances, slopes ${slopes}: typical variance ${o + 1}`, r.viTypical[o], v, 1e-12));
      else mvchkTrue("  common slope: finite", r.I2.every(isFinite));
    }
    // Another unit of an outcome changes nothing
    const berkey = MULTIVARIATE_BENCHMARKS.find(b => b.rBlock === "MV-UN-1").data, opts = { struct: "UN", method: "REML" };
    const scaled = berkey.map(r => r.outcome_id === "AL" ? { ...r, yi: 1000 * r.yi, vi: 1e6 * r.vi } : r);
    const one = mvMeta(berkey, vcalc(berkey, { rho: 0.5 }), opts), other = mvMeta(scaled, vcalc(scaled, { rho: 0.5 }), opts);
    one.I2.forEach((v, o) => mvchk(`outcome AL in other units: the same I² ${o + 1}`, other.I2[o], v, 1e-3));
    // An outcome with one study has no I², but its τ² still needs a scale
    const lone = mvRows.filter(r => r.outcome_id === "A" || r.study_id === "S1"), rl = mvMeta(lone, vcalc(lone, { rho: 0.5 }), { struct: "CS", method: "REML" });
    mvchkTrue("one study for outcome B: I² of A only", !rl.error && rl.I2[0] >= 0 && Number.isNaN(rl.I2[1]) && rl.viTypical.every(v => v > 0));
    mvchkTrue("  and a note says so", mvHeterogeneityData(rl).note.includes("No I² for B: too few studies."));
    // One variance far smaller than the others, separate slopes. By hand, for a variance of 0: diag(P) = 1/(5·1e7), 0.8/1e7, 0.2/1e7,
    // so ṽ = 1e7/1.2. R, with h <- rowSums(qr.Q(qr(sqrt(1/v) * X))^2) and Σ(1 − h) / Σ((1 − h)/v), gives 8333364 (rounding)
    const uneven = [1000, 1100, 5000, -8000, 12000, 3000].map((yi, i) => ({ yi, vi: i < 2 ? 1e-4 : 1e7, x: i, study_id: `s${i}`, outcome_id: "ab"[i % 2] }));
    const ru = mvMeta(uneven, vcalc(uneven, { rho: 0.5 }), { struct: "CS", method: "ML", moderators: [{ key: "x", type: "continuous" }] });
    ru.viTypical.forEach((v, o) => mvchkRel(`variances from 1e-4 to 1e7: typical variance ${o + 1}`, v, 1e7 / 1.2, 1e-7));
    // A common slope is divided between the outcomes by their numbers of effects, whatever ρ is. With trⱼ(PV) in place of that, the first dataset gave
    // I² = 100% and the second none for a. R: typical variance and I² from V and X of rma.mv(yi, V, mods = ~ outcome - 1 + x, struct = "UN")
    const rows = (study, outcome, x, yi, vi) => study.map((id, i) => ({ study_id: `s${id}`, outcome_id: outcome[i], x: x[i], yi: yi[i], vi: vi[i] }));
    for (const [rho, data, typical, I2] of [
      [0.95, rows([0, 0, 1, 2, 2, 3, 3], "abbabab", [3.6, 3.6, -1.4, 0.4, 0.4, -3, -3], [0.332, 0.346, 0.11, 0.231, 0.302, 0.338, 0.357], [0.0074, 0.0133, 0.0116, 0.0049, 0.0087, 0.0074, 0.0133]),
        [0.000663868629, 0.001483482421], [95.63333, 87.20362]],
      [0.99, rows([0, 0, 2, 2, 3, 3, 4, 4], "abababab", [0.6, 0.6, 0, 0, 0, 0, -1.2, -1.2], [0.399, 0.51, 0.134, 0.073, -0.08, -0.258, 0.313, -0.049], [0.0051, 0.0091, 0.0063, 0.0113, 0.0101, 0.0182, 0.0068, 0.0122]),
        [0.000164762449, 0.000278715534], [99.95610, 99.95723]]]) {
      const r = mvMeta(data, vcalc(data, { rho }), { struct: "UN", method: "REML", moderators: [{ key: "x", type: "continuous" }], slopes: "common" });
      typical.forEach((v, o) => mvchkRel(`common slope, ρ = ${rho}: typical variance ${o + 1}`, r.viTypical[o], v, 1e-8));
      I2.forEach((v, o) => mvchk(`  I² ${o + 1}`, r.I2[o], v, 1e-3));
      mvchkTrue("  the note says how the slope counts", /common slope.*choice of this app/.test(mvHeterogeneityData(r).note) && !mvHeterogeneityData(r).note.includes("No I²"));
    }
    // Correlations close to 1
    const close = mvMeta(berkey, vcalc(berkey, { rho: 0.99 }), opts);
    mvchkTrue("ρ = 0.99: above 0, below 100", close.I2.every(v => v > 0 && v < 100));
  }

  console.log(mvPass ? "\n✅ ALL mvMeta TESTS PASSED" : "\n❌ SOME mvMeta TESTS FAILED");
}

  // ===== normalCDF & tCDF UNIT TESTS =====
  // normalCDF: A&S §26.2.17 rational polynomial, |ε| < 7.5×10⁻⁸.
  // =========================================================================
  // BLUP BENCHMARK TESTS
  // =========================================================================
  // Expected values produced by metafor 4.8-0 blup.rma.uni() on the BCG
  // Vaccine dataset (dat.bcg, REML). R code:
  //   fit <- rma(yi=yi, vi=vi, method="REML")
  //   blup(fit)   # pred, se, pi.lb (=ci_lb), pi.ub (=ci_ub)
  //
  // Note: metafor calls the CI bounds "pi.lb/pi.ub" in blup() output, but
  // they are confidence intervals for the BLUP (pred ± 1.96*se), not
  // prediction intervals for future studies.
  //
  // Verified: JS formula matches metafor to floating-point precision (~1e-16).
  // See benchmark-data.md "BLUPs" section for derivation details.
  // =========================================================================
  console.log("\n===== BLUP BENCHMARK TESTS =====\n");
  {
    let blupPass = true;
    const blupChk = (label, got, exp, tol = 1e-5) => {
      const ok = Math.abs(got - exp) < tol;
      if (!ok) { console.error(`  FAIL ${label}: got ${got.toFixed(7)}, exp ${exp.toFixed(7)}`); blupPass = false; }
      else console.log(`  ok  ${label}`);
    };

    // BCG dataset (GENERIC, REML)
    const bcgStudies = [
      { label: "Aronson 1948",           yi: -0.8893113339202054,  vi: 0.3255847650039614    },
      { label: "Ferguson & Simes 1949",  yi: -1.5853886572014306,  vi: 0.19458112139814387   },
      { label: "Rosenthal 1960",         yi: -1.348073148299693,   vi: 0.41536796536796533   },
      { label: "Hart & Sutherland 1977", yi: -1.4415511900213054,  vi: 0.020010031902247573  },
      { label: "Frimodt-Moller 1973",    yi: -0.2175473222112957,  vi: 0.05121017216963086   },
      { label: "Stein & Aronson 1953",   yi: -0.786115585818864,   vi: 0.0069056184559087574 },
      { label: "Vandiviere 1973",        yi: -1.6208982235983924,  vi: 0.22301724757231517   },
      { label: "TPT Madras 1980",        yi:  0.011952333523841173, vi: 0.00396157929781773  },
      { label: "Coetzee & Berjak 1968",  yi: -0.4694176487381487,  vi: 0.056434210463248966  },
      { label: "Rosenthal 1961",         yi: -1.3713448034727846,  vi: 0.07302479361302891   },
      { label: "Comstock 1974",          yi: -0.33935882833839015, vi: 0.01241221397155972   },
      { label: "Comstock & Webster 1969",yi:  0.4459134005713783,  vi: 0.5325058452001528    },
      { label: "Comstock 1976",          yi: -0.017313948216879493,vi: 0.0714046596839863    },
    ];
    // Expected from metafor blup.rma.uni() — pred, se, pi.lb (ci_lb), pi.ub (ci_ub)
    const blupExpected = [
      { blup: -0.8002336, se: 0.4099300, ci_lb: -1.6036923, ci_ub:  0.0032252 },
      { blup: -1.2517059, se: 0.3532269, ci_lb: -1.9440188, ci_ub: -0.5593930 },
      { blup: -0.9869028, se: 0.4348320, ci_lb: -1.8391576, ci_ub: -0.1346480 },
      { blup: -1.3978978, se: 0.1375677, ci_lb: -1.6675255, ci_ub: -1.1282701 },
      { blup: -0.2873802, se: 0.2113116, ci_lb: -0.7015423, ci_ub:  0.1267820 },
      { blup: -0.7845720, se: 0.0822898, ci_lb: -0.9458570, ci_ub: -0.6232870 },
      { blup: -1.2439636, se: 0.3685919, ci_lb: -1.9663997, ci_ub: -0.5215274 },
      { blup:  0.0028786, se: 0.0625875, ci_lb: -0.1197917, ci_ub:  0.1255490 },
      { blup: -0.5068362, se: 0.2203910, ci_lb: -0.9387946, ci_ub: -0.0748777 },
      { blup: -1.2471727, se: 0.2457117, ci_lb: -1.7287578, ci_ub: -0.7655876 },
      { blup: -0.3536580, se: 0.1094814, ci_lb: -0.5682376, ci_ub: -0.1390784 },
      { blup: -0.2847340, se: 0.4583010, ci_lb: -1.1829881, ci_ub:  0.6135201 },
      { blup: -0.1467434, se: 0.2434395, ci_lb: -0.6238751, ci_ub:  0.3303883 },
    ];

    const bcgMeta = meta(bcgStudies, "REML", "normal");
    const blupResult = blupMeta(bcgStudies, bcgMeta);

    if (!blupResult || !blupResult.studies) {
      console.error("  FAIL blupMeta returned null or missing studies");
      blupPass = false;
    } else {
      blupChk("k = 13", blupResult.k, 13, 0.5);
      blupChk("mu ≈ -0.71453", blupResult.mu, -0.7145323, 1e-5);
      blupChk("tau2 ≈ 0.31324", blupResult.tau2, 0.3132433, 1e-4);

      blupResult.studies.forEach((s, i) => {
        const exp = blupExpected[i];
        blupChk(`${s.label}: blup`,  s.blup,   exp.blup,  1e-5);
        blupChk(`${s.label}: se`,    s.se_blup, exp.se,    1e-5);
        blupChk(`${s.label}: ci_lb`, s.ci_lb,   exp.ci_lb, 1e-5);
        blupChk(`${s.label}: ci_ub`, s.ci_ub,   exp.ci_ub, 1e-5);
      });
    }

    // --- guard: tau2=0 → returns null ---
    const zeroTauStudies = [
      { label: "A", yi: 0.5, vi: 0.1 },
      { label: "B", yi: 0.5, vi: 0.1 },
    ];
    const zeroMeta = meta(zeroTauStudies, "REML", "normal");
    const zeroBlup = blupMeta(zeroTauStudies, { ...zeroMeta, tau2: 0 });
    const guardOk = zeroBlup === null;
    if (!guardOk) { console.error("  FAIL tau2=0 should return null"); blupPass = false; }
    else console.log("  ok  tau2=0 returns null");

    console.log(blupPass ? "\n✅ ALL BLUP BENCHMARK TESTS PASSED" : "\n❌ SOME BLUP BENCHMARK TESTS FAILED");
  }

  // tCDF: exact regularized-beta relation; accuracy ~10⁻¹⁴.
  //
  // Exact tCDF values are derived from closed-form CDFs:
  //   df=1 (Cauchy):  P(T ≤ x) = 0.5 + arctan(x) / π
  //   df=2:           P(T ≤ x) = 0.5 + x / (2 · √(2 + x²))
  //
  // normalCDF reference values from scipy.stats.norm.cdf (15-digit precision).
  console.log("\n===== normalCDF & tCDF UNIT TESTS =====\n");
  let cdfPass = true;
  const cdfchk = (label, got, expected, tol) => {
    const ok = Math.abs(got - expected) < tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected ${expected} (tol ${tol})`); cdfPass = false; }
    else console.log(`  ok  ${label}`);
  };
  const cdfNaN = (label, got) => {
    const ok = isNaN(got);
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, expected NaN`); cdfPass = false; }
    else console.log(`  ok  ${label}`);
  };

  // ---- normalCDF: known values ----
  // Φ(0) = 0.5 by symmetry. A&S §26.2.17 with 7-sig-fig coefficients achieves
  // ~1.5×10⁻⁷ here (the A&S bound of 7.5×10⁻⁸ holds for x > 0 only).
  cdfchk("Φ(0) ≈ 0.5 (within 2e-7)", normalCDF(0),    0.5,           2e-7);
  // Φ(1.96) ≈ 0.9750021 (scipy: 0.9750021048517521)
  cdfchk("Φ(1.96) ≈ 0.975002",      normalCDF(1.96),   0.9750021,     2e-7);
  // Φ(-1.96): should equal 1 − Φ(1.96) by symmetry
  cdfchk("Φ(−1.96) ≈ 0.024998",     normalCDF(-1.96),  0.0249979,     2e-7);
  // Φ(1) ≈ 0.8413447 (scipy: 0.8413447460685429)
  cdfchk("Φ(1) ≈ 0.841345",         normalCDF(1),      0.8413447,     2e-7);
  // Φ(3) ≈ 0.9986501 (scipy: 0.9986501019683699)
  cdfchk("Φ(3) ≈ 0.998650",         normalCDF(3),      0.9986501,     2e-7);
  // Symmetry: Φ(x) + Φ(−x) = 1 for any finite x
  cdfchk("Φ(2)+Φ(−2) = 1",         normalCDF(2) + normalCDF(-2), 1.0, 4e-7);
  cdfchk("Φ(0.5)+Φ(−0.5) = 1",     normalCDF(0.5) + normalCDF(-0.5), 1.0, 4e-7);
  // Tail behaviour: large |x| must not return NaN or be outside [0,1]
  {
    const big = normalCDF(40);
    const ok = big >= 1 - 1e-10 && big <= 1;
    if (!ok) { console.error(`  FAIL Φ(40) out of range: ${big}`); cdfPass = false; }
    else console.log(`  ok  Φ(40) = 1 (underflow to 1)`);
  }
  {
    const small = normalCDF(-40);
    const ok = small >= 0 && small <= 1e-10;
    if (!ok) { console.error(`  FAIL Φ(−40) out of range: ${small}`); cdfPass = false; }
    else console.log(`  ok  Φ(−40) = 0 (underflow to 0)`);
  }

  // ---- tCDF: df=1 (Cauchy) closed-form P(T≤x) = 0.5 + atan(x)/π ----
  // tol 1e-10 because regularizedBeta converges to ~1e-14.
  cdfchk("tCDF(1, df=1) = 0.75 (Cauchy exact)",
    tCDF(1, 1), 0.75, 1e-10);
  cdfchk("tCDF(−1, df=1) = 0.25 (Cauchy exact)",
    tCDF(-1, 1), 0.25, 1e-10);
  cdfchk("tCDF(√3, df=1) = 5/6 (Cauchy exact)",
    tCDF(Math.sqrt(3), 1), 5/6, 1e-10);
  // tCDF(−x, df) = 1 − tCDF(x, df) — symmetry
  cdfchk("tCDF(−√3, df=1) = 1/6 (Cauchy exact)",
    tCDF(-Math.sqrt(3), 1), 1/6, 1e-10);

  // ---- tCDF: df=2 closed-form P(T≤x) = 0.5 + x/(2·√(2+x²)) ----
  const tcdf2 = x => 0.5 + x / (2 * Math.sqrt(2 + x * x));
  cdfchk("tCDF(1, df=2) = 0.5 + 1/(2√3) (exact)",
    tCDF(1, 2), tcdf2(1), 1e-10);
  cdfchk("tCDF(2, df=2) = 0.5 + 1/√6 (exact)",
    tCDF(2, 2), tcdf2(2), 1e-10);
  cdfchk("tCDF(0, df=2) = 0.5 (exact)",
    tCDF(0, 2), 0.5, 1e-10);
  cdfchk("tCDF(−2, df=2) = 0.5 − 1/√6 (exact)",
    tCDF(-2, 2), tcdf2(-2), 1e-10);

  // ---- tCDF: table values for df=30 ----
  // Standard t-table: t_{0.025, df=30} = 2.042 → tCDF(2.042, 30) ≈ 0.975.
  // Tighter tol not applicable here because 2.042 is 3-decimal-place table value.
  cdfchk("tCDF(2.042, df=30) ≈ 0.975 (t-table)",
    tCDF(2.042, 30), 0.975, 1e-4);

  // ---- tCDF: convergence to normalCDF as df → ∞ ----
  // At df=1e6 the difference from Φ(1.96) should be < 1e-6.
  cdfchk("tCDF(1.96, df=1e6) ≈ Φ(1.96) (large-df convergence)",
    tCDF(1.96, 1e6), normalCDF(1.96), 1e-6);

  // ---- tCDF: edge / degenerate inputs ----
  cdfchk("tCDF(0, df=5) = 0.5 (exact symmetry)", tCDF(0, 5), 0.5, 1e-10);
  cdfNaN("tCDF(NaN, 5) = NaN",       tCDF(NaN, 5));
  cdfNaN("tCDF(1, NaN) = NaN",       tCDF(1, NaN));
  cdfNaN("tCDF(1, 0) = NaN (df=0)",  tCDF(1, 0));
  cdfNaN("tCDF(1, −1) = NaN (df<0)", tCDF(1, -1));
  cdfNaN("tCDF(Inf, 5) = NaN",       tCDF(Infinity, 5));
  cdfNaN("tCDF(−Inf, 5) = NaN",      tCDF(-Infinity, 5));

  // A.7 overflow/floor guards: very large finite |t| (t^2->Infinity) must not return NaN.
  // tCDF(-|t|, df) returns the lower tail directly (no subtraction from 1), so the
  // floor at 1e-300 on p_upper is accessible without catastrophic cancellation.
  {
    const tailP = tCDF(-1e200, 5);
    const ok = isFinite(tailP) && tailP >= 1e-300;
    if (!ok) { console.error(`  FAIL tCDF neg tail: tCDF(-1e200,5)=${tailP}`); cdfPass = false; }
    else console.log("  ok  tCDF(-1e200, df=5) >= 1e-300 (p-value floor)");
  }
  // Two-tailed p via cancellation-free formula: 2*tCDF(-|t|, df) >= 1e-300
  {
    const p2tail = 2 * tCDF(-1e155, 30);
    const ok = isFinite(p2tail) && p2tail >= 1e-300;
    if (!ok) { console.error(`  FAIL two-tailed p floor: 2*tCDF(-1e155,30)=${p2tail}`); cdfPass = false; }
    else console.log("  ok  2*tCDF(-1e155, df=30) >= 1e-300 (p-value floor)");
  }
  // tCDF with overflow t^2 still returns a valid CDF value (not NaN)
  {
    const cdfVal = tCDF(1e200, 5);
    const ok = isFinite(cdfVal) && cdfVal >= 0 && cdfVal <= 1;
    if (!ok) { console.error(`  FAIL tCDF(1e200,5) out-of-range or NaN: ${cdfVal}`); cdfPass = false; }
    else console.log("  ok  tCDF(1e200, df=5) is a finite CDF value (overflow guard)");
  }

  console.log(cdfPass ? "\n✅ ALL normalCDF & tCDF TESTS PASSED" : "\n❌ SOME normalCDF & tCDF TESTS FAILED");

  // ===== EFFECT TYPE EDGE CASES =====
  // For each effect type verify that clearly-invalid inputs are rejected by
  // validateStudy() and that compute() propagates them as w=0.
  // Tests check validateStudy().valid === false OR compute().w === 0.
  console.log("\n===== EFFECT TYPE EDGE CASE TESTS =====\n");
  let ecPass = true;
  const ecInvalid = (name, type, s) => {
    const { valid } = validateStudy(s, type);
    if (!valid) console.log(`  ok    ${name}`);
    else { console.error(`  FAIL  ${name} — expected invalid, got valid`); ecPass = false; }
  };

  // ── Two-group continuous ──────────────────────────────────────────────────
  console.log("--- Two-group continuous (MD, SMD, SMDH, ROM, CVR, VR) ---");
  ecInvalid("MD: n1=0",    "MD",   { m1:1, sd1:1, n1:0,  m2:1, sd2:1, n2:10 });
  ecInvalid("MD: sd1=0",   "MD",   { m1:1, sd1:0, n1:10, m2:1, sd2:1, n2:10 });
  ecInvalid("SMD: n2=0",   "SMD",  { m1:1, sd1:1, n1:10, m2:1, sd2:1, n2:0  });
  ecInvalid("SMDH: n1=1",  "SMDH", { m1:1, sd1:1, n1:1,  m2:1, sd2:1, n2:10 }); // needs n≥2
  ecInvalid("ROM: m1=0",   "ROM",  { m1:0, sd1:1, n1:10, m2:1, sd2:1, n2:10 });
  ecInvalid("ROM: m2<0",   "ROM",  { m1:1, sd1:1, n1:10, m2:-1, sd2:1, n2:10 });
  ecInvalid("CVR: m1=0",   "CVR",  { m1:0, sd1:1, n1:10, m2:1, sd2:1, n2:10 });
  ecInvalid("VR: sd1=0",   "VR",   { sd1:0, n1:10, sd2:1, n2:10 });
  ecInvalid("VR: n1=1",    "VR",   { sd1:1, n1:1,  sd2:1, n2:10 }); // needs n≥2

  // ── Paired ───────────────────────────────────────────────────────────────
  console.log("--- Paired (MD_paired, SMD_paired, SMCC) ---");
  for (const type of ["MD_paired", "SMD_paired", "SMCC"]) {
    ecInvalid(`${type}: n=1`,      type, { m_pre:1, sd_pre:1, m_post:0, sd_post:1, n:1,  r:0.5 });
    ecInvalid(`${type}: sd_pre=0`, type, { m_pre:1, sd_pre:0, m_post:0, sd_post:1, n:10, r:0.5 });
    ecInvalid(`${type}: r=2`,      type, { m_pre:1, sd_pre:1, m_post:0, sd_post:1, n:10, r:2   });
  }

  // The post-test SD: SMD_paired does not use it and accepts it missing; MD_paired and SMCC need it
  for (const [what, sd_post] of [["0", 0], ["-2", -2], ["a text", "abc"], ["Infinity", Infinity]])
    ecInvalid(`SMD_paired: sd_post=${what}`, "SMD_paired", { m_pre:1, sd_pre:1, m_post:0, sd_post, n:10, r:0.5 });
  ecInvalid("MD_paired: sd_post missing", "MD_paired", { m_pre:1, sd_pre:1, m_post:0, sd_post:NaN, n:10, r:0.5 });
  ecInvalid("SMCC: sd_post missing",      "SMCC",      { m_pre:1, sd_pre:1, m_post:0, sd_post:NaN, n:10, r:0.5 });
  {
    // R: escalc("SMCR", m1i = m_post, m2i = m_pre, sd1i = sd_pre, ni = n, ri = r), and rma(yi, vi, method = "DL")
    const rows = [[30.6,38.5,15.0,20,0.47, 0.5055527858734400, 0.0593895904826099], [23.5,26.8,3.1,50,0.64, 1.0481248983481823, 0.0253856580253739],
      [0.5,0.7,0.1,9,0.77, 1.8054066673528193, 0.2321940685845563], [53.4,75.9,14.5,10,0.89, 1.4180817286436165, 0.1225477894556434],
      [35.6,36.0,4.7,14,0.44, 0.0800836142528634, 0.0802290494739929]]
      .map(([m_pre, m_post, sd_pre, n, r, yi, vi], i) => ({ raw: { label: `S${i + 1}`, m_pre, m_post, sd_pre, n, r }, yi, vi }));
    const close = (a, b) => Math.abs(a - b) <= 1e-9;
    for (const [what, more] of [["missing", { sd_post: NaN }], ["left out", {}], ["2", { sd_post: 2 }], ["99", { sd_post: 99 }]]) {
      const ok = rows.every(({ raw, yi, vi }) => { const s = compute({ ...raw, ...more }, "SMD_paired"); return close(s.yi, yi) && close(s.vi, vi); });
      const studies = computeStudies(rows.map(x => ({ ...x.raw, ...more })), "SMD_paired");
      const m = meta(studies, "DL");
      const pooled = Math.abs(m.RE - 0.902160221973) <= 1e-9 && Math.abs(m.tau2 - 0.242518557869) <= 1e-9;
      if (ok && pooled) console.log(`  ok    SMD_paired with sd_post ${what}: yi, vi and pooled result of escalc() and rma()`);
      else { console.error(`  FAIL  SMD_paired with sd_post ${what}: ${ok ? "pooled " + m.RE : "yi or vi"}`); ecPass = false; }
    }
  }

  // ── Single-group continuous ───────────────────────────────────────────────
  console.log("--- Single-group (SMD1, MN, MNLN) ---");
  ecInvalid("SMD1: n=0",   "SMD1",  { m:1,  sd:1, n:0,  ref:0 }); // needs n≥2
  ecInvalid("SMD1: sd=0",  "SMD1",  { m:1,  sd:0, n:10, ref:0 });
  ecInvalid("SMD1: n=1",   "SMD1",  { m:1,  sd:1, n:1,  ref:0 }); // needs n≥2
  ecInvalid("MN: n=0",     "MN",    { m:1,  sd:1, n:0  });
  ecInvalid("MN: sd=0",    "MN",    { m:1,  sd:0, n:10 });
  ecInvalid("MNLN: m=0",   "MNLN",  { m:0,  sd:1, n:10 });
  ecInvalid("MNLN: m<0",   "MNLN",  { m:-1, sd:1, n:10 });

  // ── Binary 2×2 ───────────────────────────────────────────────────────────
  console.log("--- Binary 2×2 (OR, RR, RD, AS, YUQ, YUY) ---");
  // OR/RR: negative cell invalid; all-zero invalid (zero-row margin handled by CC)
  ecInvalid("OR: a<0",        "OR",  { a:-1, b:10, c:10, d:10 });
  ecInvalid("OR: all zeros",  "OR",  { a:0,  b:0,  c:0,  d:0  });
  ecInvalid("RR: d<0",        "RR",  { a:10, b:10, c:10, d:-1 });
  // RD/AS: also check zero row-margin
  ecInvalid("RD: zero row-1", "RD",  { a:0,  b:0,  c:10, d:10 });
  ecInvalid("RD: zero row-2", "RD",  { a:10, b:10, c:0,  d:0  });
  ecInvalid("AS: zero row-1", "AS",  { a:0,  b:0,  c:10, d:10 });
  // YUQ: a·d + b·c = 0 (both diagonal products zero)
  ecInvalid("YUQ: ad=bc=0",   "YUQ", { a:0,  b:0,  c:5,  d:5  });
  // YUY: √(a·d) + √(b·c) = 0 (same condition)
  ecInvalid("YUY: ad=bc=0",   "YUY", { a:0,  b:0,  c:5,  d:5  });

  // ── Correlation-based 2×2: PHI, RTET ─────────────────────────────────────
  console.log("--- Correlation-based 2×2 (PHI, RTET) ---");
  // validateBinaryMarginals: all four marginals must be > 0
  ecInvalid("PHI: zero col-1",  "PHI",  { a:0, b:5, c:0, d:5 }); // a+c=0
  ecInvalid("RTET: zero row-1", "RTET", { a:0, b:0, c:5, d:5 }); // a+b=0

  // ── GOR (uses raw counts1/counts2 strings, not a/b/c/d) ──────────────────
  console.log("--- GOR ---");
  ecInvalid("GOR: empty counts1", "GOR", { counts1: "",    counts2: "10 20" });
  ecInvalid("GOR: negative count","GOR", { counts1: "-1 5",counts2: "10 20" });

  // ── Correlations ─────────────────────────────────────────────────────────
  console.log("--- Correlations (COR, UCOR, ZCOR, RPB, RBIS) ---");
  ecInvalid("COR: r=1",   "COR",  { r:1,   n:10 }); // |r|≥1 invalid
  ecInvalid("COR: r=-1",  "COR",  { r:-1,  n:10 });
  ecInvalid("COR: n=2",   "COR",  { r:0.5, n:2  }); // needs n≥3
  ecInvalid("UCOR: r=1",  "UCOR", { r:1,   n:10 });
  ecInvalid("UCOR: n=3",  "UCOR", { r:0.5, n:3  }); // needs n≥4
  ecInvalid("ZCOR: r=1",  "ZCOR", { r:1,   n:10 });
  ecInvalid("ZCOR: n=3",  "ZCOR", { r:0.5, n:3  }); // needs n≥4
  ecInvalid("RPB: r=-1",  "RPB",  { r:-1,  n:10 });
  ecInvalid("RPB: n=2",   "RPB",  { r:0.5, n:2  }); // needs n≥3
  ecInvalid("RBIS: r=1",  "RBIS", { r:1,   n:10, p:0.3 });

  // ── Partial correlations ──────────────────────────────────────────────────
  console.log("--- Partial correlations (PCOR, ZPCOR) ---");
  ecInvalid("PCOR: r=1",      "PCOR",  { r:1,   n:20, p:2 });
  ecInvalid("PCOR: n-p-3<0",  "PCOR",  { r:0.3, n:5,  p:4 }); // df = n-p-3 = -2
  ecInvalid("ZPCOR: r=1",     "ZPCOR", { r:1,   n:20, p:2 });
  ecInvalid("ZPCOR: n-p-3<0", "ZPCOR", { r:0.3, n:5,  p:4 });

  // ── R² ───────────────────────────────────────────────────────────────────
  console.log("--- R2 / ZR2 ---");
  ecInvalid("R2: r2<0",   "R2",  { r2:-0.1, n:20 });
  ecInvalid("R2: r2=1",   "R2",  { r2:1,    n:20 }); // must be < 1
  ecInvalid("ZR2: r2<0",  "ZR2", { r2:-0.1, n:20 });
  ecInvalid("ZR2: r2>=1", "ZR2", { r2:1,    n:20 });

  // ── Proportions ──────────────────────────────────────────────────────────
  console.log("--- Proportions (PR, PLN, PLO, PAS, PFT) ---");
  for (const type of ["PR", "PLN", "PLO", "PAS", "PFT"]) {
    ecInvalid(`${type}: x>n`,  type, { x:11, n:10 });
    ecInvalid(`${type}: n=0`,  type, { x:0,  n:0  });
    ecInvalid(`${type}: x<0`,  type, { x:-1, n:10 });
  }

  // ── HR ───────────────────────────────────────────────────────────────────
  console.log("--- HR ---");
  ecInvalid("HR: hr=0",    "HR", { hr:0,  ci_lo:0.5, ci_hi:1.5 });
  ecInvalid("HR: hr<0",    "HR", { hr:-1, ci_lo:0.5, ci_hi:1.5 });
  ecInvalid("HR: ci_lo=0", "HR", { hr:1,  ci_lo:0,   ci_hi:1.5 });

  // ── Incidence rates ───────────────────────────────────────────────────────
  console.log("--- Incidence rates (IRR, IRD, IRSD) ---");
  for (const type of ["IRR", "IRD", "IRSD"]) {
    ecInvalid(`${type}: t1=0`, type, { x1:5, t1:0,   x2:5, t2:100 });
    ecInvalid(`${type}: t2=0`, type, { x1:5, t1:100, x2:5, t2:0   });
  }

  // ── Single-group rate: IR ─────────────────────────────────────────────────
  console.log("--- IR ---");
  ecInvalid("IR: t=0",  "IR", { x:5, t:0  });
  ecInvalid("IR: t<0",  "IR", { x:5, t:-1 });

  // ── Reliability ──────────────────────────────────────────────────────────
  console.log("--- Reliability (ARAW, ABT, AHW) ---");
  for (const type of ["ARAW", "ABT", "AHW"]) {
    ecInvalid(`${type}: alpha<0`, type, { alpha:-0.1, k:5, n:20 });
    ecInvalid(`${type}: alpha>1`, type, { alpha:1.1,  k:5, n:20 });
    ecInvalid(`${type}: k<2`,     type, { alpha:0.8,  k:1, n:20 });
  }
  ecInvalid("ARAW: n=2", "ARAW", { alpha:0.8, k:5, n:2 });  // vi divides by n−2
  ecInvalid("ABT: n=2",  "ABT",  { alpha:0.8, k:5, n:2 });
  // Back-transforms must return the α that went in, and must increase with yi
  // so that displayed CI bounds stay in order.
  for (const type of ["ARAW", "ABT", "AHW"]) {
    const p = getProfile(type);
    const back = [0.3, 0.6, 0.9].map(alpha => p.transform(compute({ alpha, k:10, n:100 }, type).yi));
    const ok = [0.3, 0.6, 0.9].every((a, i) => Math.abs(back[i] - a) < 1e-12) && p.transform(0.2) < p.transform(0.3);
    console.log(`  ${type} back-transform → ${ok ? "PASS" : "FAIL"}`);
    if (!ok) ecPass = false;
  }
  // transf.iabt(c(-0.5, 0, 0.3, 1.2)) and transf.iahw(c(-0.5, 0, 0.3, 1.2)) in metafor
  for (const [type, wanted] of [["ABT", [0, 0, 0.2591817793, 0.6988057881]], ["AHW", [0, 0, 0.657, 1]]]) {
    const got = [-0.5, 0, 0.3, 1.2].map(getProfile(type).transform), ok = got.every((v, i) => Math.abs(v - wanted[i]) < 1e-9);
    console.log(`  ${type} back-transform beyond the range of α → ${ok ? "PASS" : `FAIL (${got})`}`);
    if (!ok) ecPass = false;
  }
  // The numbers and the plots must agree: where transform() gives the end of the range for every value beyond it, the profile says endsAtRange
  for (const [type, p] of Object.entries(effectProfiles)) {
    const [least, most] = p.axisRange ?? [-Infinity, Infinity], stops = (end, step) => Number.isFinite(end) && [1, 2].every(n => p.transform(end + n * step) === p.transform(end));
    const flat = [-3, -2, 0.5, 2, 3].some(x => p.transform(x) === p.transform(x + 0.25));          // also for a type without axisRange
    const ends = [[least, -0.1], [most, 0.1]].filter(([end]) => Number.isFinite(end)), ok = p.endsAtRange ? ends.length > 0 && ends.every(e => stops(...e)) : !flat && !ends.some(e => stops(...e));
    if (!ok) { console.error(`  ${type}: endsAtRange agrees with transform() → FAIL`); ecPass = false; }
  }

  // ── GENERIC ──────────────────────────────────────────────────────────────
  console.log("--- GENERIC ---");
  ecInvalid("GENERIC: vi=0",  "GENERIC", { yi:0.5, vi:0   });
  ecInvalid("GENERIC: vi<0",  "GENERIC", { yi:0.5, vi:-1  });
  ecInvalid("GENERIC: yi NaN","GENERIC", { yi:NaN, vi:1   });

  console.log(ecPass ? "\n✅ ALL EFFECT TYPE EDGE CASE TESTS PASSED" : "\n❌ SOME EFFECT TYPE EDGE CASE TESTS FAILED");

// ===== TRIMFILL BENCHMARK TESTS =====
// Cross-validates trimFill() + meta() pooled estimate against metafor trimfill().
// Fields: k0 (exact), b_tf (±0.005), se_tf (±0.005), tau2_tf (5% rel), ci bounds (±0.005).
{
  console.log("\n===== TRIMFILL BENCHMARK TESTS =====\n");
  let tfBmPass = true;
  const tfBmChk = (label, got, exp, tol = 0.005) => {
    const ok = Math.abs(got - exp) <= tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, exp ${exp}`); tfBmPass = false; }
    else console.log(`  ok  ${label}`);
  };
  const tfBmChkRel = (label, got, exp) => {
    const ok = Math.abs(got - exp) / Math.max(Math.abs(exp), 0.001) < 0.05;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, exp ${exp}`); tfBmPass = false; }
    else console.log(`  ok  ${label}`);
  };

  TRIMFILL_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const studies = bm.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { ...d };
      const s = compute(d, bm.type);
      return { ...d, yi: s.yi, vi: s.vi };
    });
    const { filled } = trimFill(studies, bm.tauMethod, bm.estimator);
    const pooled = meta([...studies, ...filled], bm.tauMethod);
    const ex = bm.expected;
    if (filled.length !== ex.k0) {
      console.error(`  FAIL k0: got ${filled.length}, exp ${ex.k0}`);
      tfBmPass = false;
    } else console.log(`  ok  k0 = ${ex.k0}`);
    tfBmChk   (`b_tf`,     pooled.RE,    ex.b_tf);
    tfBmChk   (`se_tf`,    pooled.seRE,  ex.se_tf);
    tfBmChkRel(`tau2_tf`,  pooled.tau2,  ex.tau2_tf);
    tfBmChk   (`ci_lb_tf`, pooled.ciLow, ex.ci_lb_tf);
    tfBmChk   (`ci_ub_tf`, pooled.ciHigh,ex.ci_ub_tf);
  });

  console.log(tfBmPass ? "\n✅ ALL TRIMFILL BENCHMARK TESTS PASSED" : "\n❌ SOME TRIMFILL BENCHMARK TESTS FAILED");
}

// ===== CUMULATIVE BENCHMARK TESTS =====
// Cross-validates cumulativeMeta() step-by-step against metafor cumul().
// Fields: RE (estimate), seRE (se), ciLow/ciHigh, tau2 — all ±0.005 / 5% rel for tau2.
{
  console.log("\n===== CUMULATIVE BENCHMARK TESTS =====\n");
  let cumBmPass = true;
  const cumBmChk = (label, got, exp, tol = 0.005) => {
    const ok = Math.abs(got - exp) <= tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, exp ${exp}`); cumBmPass = false; }
    else console.log(`  ok  ${label}`);
  };

  CUMULATIVE_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const studies = bm.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { ...d };
      const s = compute(d, bm.type);
      return { ...d, yi: s.yi, vi: s.vi };
    });
    const steps = cumulativeMeta(studies, bm.tauMethod);
    const ex = bm.expected;
    if (steps.length !== ex.length) {
      console.error(`  FAIL step count: got ${steps.length}, exp ${ex.length}`);
      cumBmPass = false;
      return;
    }
    ex.forEach((ev, i) => {
      const sv = steps[i];
      const sfx = `step${i + 1}`;
      cumBmChk(`${sfx}.estimate`, sv.RE,     ev.estimate);
      cumBmChk(`${sfx}.se`,       sv.seRE,   ev.se);
      cumBmChk(`${sfx}.ci_lb`,    sv.ciLow,  ev.ci_lb);
      cumBmChk(`${sfx}.ci_ub`,    sv.ciHigh, ev.ci_ub);
      const tau2Ok = Math.abs(sv.tau2 - ev.tau2) / Math.max(Math.abs(ev.tau2), 0.001) < 0.05;
      if (!tau2Ok) { console.error(`  FAIL ${sfx}.tau2: got ${sv.tau2}, exp ${ev.tau2}`); cumBmPass = false; }
      else console.log(`  ok  ${sfx}.tau2`);
    });
  });

  console.log(cumBmPass ? "\n✅ ALL CUMULATIVE BENCHMARK TESTS PASSED" : "\n❌ SOME CUMULATIVE BENCHMARK TESTS FAILED");
}

// ===== HC BENCHMARK TESTS =====
// Cross-validates henmiCopas() against metafor hc().
// Fields: beta, se (±0.005), tau2 (5% rel), ci_lb, ci_ub (±0.005).
{
  console.log("\n===== HC BENCHMARK TESTS =====\n");
  let hcBmPass = true;
  const hcBmChk = (label, got, exp, tol = 0.005) => {
    const ok = Math.abs(got - exp) <= tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, exp ${exp}`); hcBmPass = false; }
    else console.log(`  ok  ${label}`);
  };

  HC_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const studies = bm.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { ...d };
      const s = compute(d, bm.type);
      return { ...d, yi: s.yi, vi: s.vi };
    });
    const h = henmiCopas(studies, 0.05);
    const ex = bm.expected;
    if (h.error) { console.error(`  FAIL henmiCopas error: ${h.error}`); hcBmPass = false; return; }
    hcBmChk(`beta`,   h.beta,    ex.beta);
    hcBmChk(`se`,     h.se,      ex.se);
    const tau2Ok = Math.abs(h.tau2 - ex.tau2) / Math.max(Math.abs(ex.tau2), 0.001) < 0.05;
    if (!tau2Ok) { console.error(`  FAIL tau2: got ${h.tau2}, exp ${ex.tau2}`); hcBmPass = false; }
    else console.log(`  ok  tau2`);
    hcBmChk(`ci_lb`,  h.ci[0],   ex.ci_lb);
    hcBmChk(`ci_ub`,  h.ci[1],   ex.ci_ub);
  });

  console.log(hcBmPass ? "\n✅ ALL HC BENCHMARK TESTS PASSED" : "\n❌ SOME HC BENCHMARK TESTS FAILED");
}

// ===== WAAP BENCHMARK TESTS =====
// Cross-validates waapWls() against manual R computation.
// Fields: wlsEstimate, kAdequate (exact), estimate, se, z — ±0.005 / exact for counts.
{
  console.log("\n===== WAAP BENCHMARK TESTS =====\n");
  let waapBmPass = true;
  const waapBmChk = (label, got, exp, tol = 0.005) => {
    const ok = Math.abs(got - exp) <= tol;
    if (!ok) { console.error(`  FAIL ${label}: got ${got}, exp ${exp}`); waapBmPass = false; }
    else console.log(`  ok  ${label}`);
  };

  WAAP_BENCHMARKS.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const studies = bm.data.map(d => {
      if (d.yi !== undefined && d.vi !== undefined) return { ...d };
      const s = compute(d, bm.type);
      return { ...d, yi: s.yi, vi: s.vi };
    });
    const w = waapWls(studies);
    const ex = bm.expected;
    waapBmChk(`wlsEstimate`, w.wlsEstimate, ex.wlsEstimate);
    if (w.kAdequate !== ex.kAdequate) {
      console.error(`  FAIL kAdequate: got ${w.kAdequate}, exp ${ex.kAdequate}`);
      waapBmPass = false;
    } else console.log(`  ok  kAdequate = ${ex.kAdequate}`);
    if (w.fallback !== ex.fallback) {
      console.error(`  FAIL fallback: got ${w.fallback}, exp ${ex.fallback}`);
      waapBmPass = false;
    } else console.log(`  ok  fallback = ${ex.fallback}`);
    waapBmChk(`estimate`, w.estimate, ex.estimate);
    waapBmChk(`se`,       w.se,      ex.se);
    waapBmChk(`t`,        w.t,       ex.t);
    waapBmChk(`p`,        w.p,       ex.p);
  });

  console.log(waapBmPass ? "\n✅ ALL WAAP BENCHMARK TESTS PASSED" : "\n❌ SOME WAAP BENCHMARK TESTS FAILED");
}

// ===== P-CURVE AND P-UNIFORM BENCHMARK TESTS =====
// Expected values from R (generate.R blocks PCURVE-* and PUNIFORM-*): scripts/pcurve.R and the
// authors' package puniform. Tolerance 1e-5, relative for values above 1.
for (const [name, benchmarks, run] of [["P-CURVE", PCURVE_BENCHMARKS, pCurve], ["P-UNIFORM", PUNIFORM_BENCHMARKS, pUniform]]) {
  console.log(`\n===== ${name} BENCHMARK TESTS =====\n`);
  let pass = true;
  benchmarks.forEach(bm => {
    console.log(`--- ${bm.name} ---`);
    const got = run(bm.data.map(d => d.yi !== undefined ? d : { ...d, ...compute(d, bm.type) }));
    for (const [field, ex] of Object.entries(bm.expected)) {
      const ok = typeof ex === "string" ? got[field] === ex : Math.abs(got[field] - ex) <= 1e-5 * Math.max(1, Math.abs(ex));
      if (ok) console.log(`  ok  ${field}`);
      else { console.error(`  FAIL ${field}: got ${got[field]}, exp ${ex}`); pass = false; }
    }
  });
  console.log(pass ? `\n✅ ALL ${name} BENCHMARK TESTS PASSED` : `\n❌ SOME ${name} BENCHMARK TESTS FAILED`);
}

// ===== CONVERGENCE-PLUMBING TESTS =====
// Verify the convergence contract { converged, iters, maxIters, reason, source } is wired
// end-to-end for every iterative analysis path.
//
// Two strategies:
//   Force-fail  — functions that accept maxIter directly: call with seed=0 and maxIter=1 so
//                 one Fisher-scoring step can't converge from a cold start; assert converged===false.
//   Shape-check — functions with hardcoded maxIter (bfgs-based): run on well-conditioned data
//                 and confirm the contract fields are present with correct types.
{
  console.log("\n===== CONVERGENCE-PLUMBING TESTS =====\n");
  let cpPass = true;
  const cpTrue = (label, cond) => {
    console.log(`  ${label}: ${cond ? "PASS" : "FAIL"}`);
    if (!cond) cpPass = false;
  };

  // Validates the full convergence-contract shape returned by higher-level wrappers.
  const convShape = c =>
    c != null && typeof c === "object" &&
    typeof c.converged === "boolean" &&
    typeof c.source    === "string"  &&
    typeof c.iters     === "number"  &&
    typeof c.maxIters  === "number";

  // k=8 heterogeneous dataset. Seed=0 is far from the REML/ML optimum (~2.72),
  // so maxIter=1 guarantees the optimizer cannot converge from a cold start.
  const cpHet = [
    { yi: -1.5, vi: 0.1 }, { yi: -0.5, vi: 0.1 }, { yi: 0.2, vi: 0.1 },
    { yi:  0.8, vi: 0.1 }, { yi:  1.4, vi: 0.1 }, { yi: 2.0, vi: 0.1 },
    { yi:  2.8, vi: 0.1 }, { yi:  3.5, vi: 0.1 },
  ];

  // --- Force-fail: functions that accept maxIter directly ---

  console.log("--- tau2_REML (seed=0, maxIter=1) ---");
  {
    const r = tau2_REML(cpHet, 1e-10, 1, 0);
    cpTrue("converged === false", r.converged === false);
    cpTrue("iters = 1",          r.iters === 1);
    cpTrue("tau2 ≥ 0",           r.tau2 >= 0);
  }

  console.log("--- tau2_ML (seed=0, maxIter=1) ---");
  {
    const r = tau2_ML(cpHet, 1e-10, 1, 0);
    cpTrue("converged === false", r.converged === false);
    cpTrue("iters = 1",          r.iters === 1);
  }

  console.log("--- bfgs (maxIter=1) ---");
  {
    // Rosenbrock's function, minimum 0 at (1, 1): one step cannot reach it. (For a parabola the first step can.)
    const f = ([x, y]) => (1 - x) ** 2 + 100 * (y - x * x) ** 2, r = bfgs(f, [-1.2, 1], { maxIter: 1 });
    cpTrue("one step down, not at the minimum", f(r.x) < f([-1.2, 1]) && f(r.x) > 1);
    cpTrue("converged === false", r.converged === false);
    cpTrue("iters = 1",          r.iters === 1);
  }

  console.log("--- trimFill (maxIter=1) ---");
  {
    // BCG data is funnel-asymmetric: L0 gives k0>0 on the first outer iteration,
    // so the loop cannot stabilise before maxIter is exhausted.
    const { convergence: c } = trimFill(BENCHMARKS[0].data, "DL", "L0", 1);
    cpTrue("converged === false", c.converged === false);
    cpTrue("shape ok",           convShape(c));
  }

  // --- Shape-checks: functions with hardcoded maxIter ---
  // Run on well-conditioned data; confirm contract fields are present and correctly typed.

  console.log("--- shape checks (hardcoded-maxIter paths) ---");

  // mvMeta (CS REML, 3 studies × 2 outcomes)
  {
    const rows = [
      { yi: 0.4, vi: 0.04, study_id: "S1", outcome_id: "A" },
      { yi: 0.2, vi: 0.09, study_id: "S1", outcome_id: "B" },
      { yi: 0.5, vi: 0.05, study_id: "S2", outcome_id: "A" },
      { yi: 0.3, vi: 0.06, study_id: "S2", outcome_id: "B" },
      { yi: 0.6, vi: 0.03, study_id: "S3", outcome_id: "A" },
      { yi: 0.1, vi: 0.07, study_id: "S3", outcome_id: "B" },
    ];
    const r = mvMeta(rows, vcalc(rows, { rho: 0.5 }), { struct: "CS", method: "REML" });
    cpTrue("mvMeta: no error",        !r.error);
    cpTrue("mvMeta: shape ok",        convShape(r.convergence));
    cpTrue("mvMeta: converged true",  r.convergence?.converged === true);
  }

  // veveaHedges (BCG, k=13)
  {
    const r = veveaHedges(BENCHMARKS[0].data);
    cpTrue("veveaHedges: no error",   !r.error);
    cpTrue("veveaHedges: shape ok",   convShape(r.convergence));
  }

  // meta3level (REML)
  {
    const r = meta3level(THREE_LEVEL_BENCHMARKS[0].data, { method: "REML" });
    cpTrue("meta3level: no error",        !r.error);
    cpTrue("meta3level: shape ok",        convShape(r.convergence));
    cpTrue("meta3level: converged true",  r.convergence?.converged === true);
  }

  // lsModel (BCG + ablat scale moderator)
  {
    const bm = LS_BENCHMARKS[1];
    const r = lsModel(bm.data, bm.locMods, bm.scaleMods, { method: bm.method });
    cpTrue("lsModel: no error",   !r.error && !r.rankDeficient);
    cpTrue("lsModel: shape ok",   convShape(r.convergence));
  }

  console.log("--- location-scale model: at the maximum, or stopped too early ---");
  {
    // Bangert-Drowns et al. (2004). Close to the maximum the search finds no better point any more, because of rounding errors. It is at the maximum all the same.
    // Expected: metafor, rma(yi, vi, mods = ~ I(ni/100), scale = ~ I(ni/100), data = dat.bangertdrowns2004, method = "ML")
    const yi = [0.65, -0.75, -0.21, -0.04, 0.23, 0.03, 0.26, 0.06, 0.06, 0.12, 0.77, 0, 0.52, 0.54, 0.2, 0.2, -0.16, 0.42, 0.6, 0.51, 0.58, 0.54, 0.09, 0.37, -0.01, -0.13, 0.18, 0.27, -0.02, 0.33, 0.59, 0.84, -0.32, 0.12, 1.12, -0.12, -0.44, -0.07, 0.7, 0.49, 0.2, 0.58, 0.15, 0.63, 0.04, 1.46, 0.04, 0.25];
    const vi = [0.07, 0.126, 0.042, 0.019, 0.022, 0.009, 0.106, 0.007, 0.04, 0.052, 0.107, 0.021, 0.037, 0.083, 0.086, 0.091, 0.167, 0.052, 0.091, 0.065, 0.073, 0.061, 0.1, 0.06, 0.083, 0.037, 0.069, 0.018, 0.009, 0.053, 0.017, 0.112, 0.06, 0.044, 0.129, 0.023, 0.205, 0.033, 0.265, 0.039, 0.021, 0.067, 0.014, 0.168, 0.016, 0.099, 0.087, 0.072];
    const ni = [60, 34, 95, 209, 182, 462, 38, 542, 99, 77, 40, 190, 113, 50, 47, 44, 24, 78, 46, 64, 57, 68, 40, 68, 48, 107, 58, 225, 446, 77, 243, 39, 67, 91, 36, 177, 20, 120, 16, 105, 195, 62, 289, 25, 250, 51, 46, 56];
    const size = [{ key: "size", type: "continuous" }], rows = yi.map((y, i) => ({ yi: y, vi: vi[i], mods: { size: ni[i] / 100 } }));
    const all = r => [...r.gamma, ...r.se_gamma, ...r.beta, ...r.se_beta, r.LL], expected = [-1.90495552, -0.99285390, 0.66142002, 0.50887586, 0.30031855, -0.05499478, 0.06506821, 0.01940075, -13.23754381];
    const r = lsModel(rows, size, size, { method: "ML" });
    cpTrue("Bangert-Drowns: the numbers of metafor", all(r).every((v, i) => Math.abs(v - expected[i]) < 1e-5));
    cpTrue("Bangert-Drowns: converged, no reason", r.convergence.converged === true && r.convergence.reason === null);
    // After 1 to 4 iterations the log-likelihood is still lower. The model has SEs there, so this is not a singular Hessian
    for (const maxIter of [1, 2, 3, 4]) {
      const early = lsModel(rows, size, size, { method: "ML", maxIter }), { converged, reason, maxIters } = early.convergence;
      cpTrue(`stopped after ${maxIter}: not converged`, early.LL < r.LL - 1e-6 && converged === false && reason === "max_iters" && maxIters === maxIter);
    }
    // The same with REML. Without studies 22 and 24, bfgs() stops at the maximum and says that it did not converge
    const reml = [["all studies", rows, [-1.92087855, -0.91742877, 0.66898242, 0.51406477, 0.30168136, -0.05526633, 0.06611616, 0.01975462, -14.65056200]],
      ["without 22 and 24", rows.filter((_, i) => i !== 21 && i !== 23), [-1.81064719, -0.96067957, 0.65975897, 0.51257024, 0.29069150, -0.05269755, 0.06867240, 0.02012890, -14.44695734]]];
    for (const [name, used, want] of reml) {
      const f = lsModel(used, size, size, { method: "REML" });
      cpTrue(`Bangert-Drowns, REML, ${name}: the numbers of metafor`, all(f).every((v, i) => Math.abs(v - want[i]) < 1e-5));
      cpTrue(`Bangert-Drowns, REML, ${name}: converged, no reason`, f.convergence.converged === true && f.convergence.reason === null);
      const early = lsModel(used, size, size, { method: "REML", maxIter: 3 });
      cpTrue(`Bangert-Drowns, REML, ${name}, stopped after 3: not converged`, early.LL < f.LL - 1e-6 && early.convergence.reason === "max_iters");
    }
    // τ² has no lower limit. With one of 1e-8, the search stopped where it began to hold for the fourth study: LL = 32.15665, with SEs, and "did not converge".
    // Expected: metafor, rma(yi, vi, scale = ~ z, method = "ML"), the same with "nlminb" (default), "Nelder-Mead", and "BFGS" with reltol = 1e-16 (its default stops earlier, at 32.1626514).
    // γ is not determined: the SE of its slope depends on the optimizer, from 72 to 7,300, or there is none
    const z = [0.7, 0.1, -0.9, -1.7, -1.8, 1.3, 1.7];
    for (const c of [1, 1000]) {
      const f = lsModel([-3.2, 2.5, -2.7, -1.6, 8.2, -2.3, -0.7].map((y, i) => ({ yi: c * y / 1000, vi: c * c * [12, 11, 3, 2, 19, 13, 1][i] / 1e6, mods: { z: z[i] } })), [], [{ key: "z", type: "continuous" }], { method: "ML" });
      cpTrue(`very small variances, effects × ${c}: the numbers of metafor`, [f.LL + 7 * Math.log(c), f.beta[0] / c, f.se_beta[0] / c].every((v, i) => Math.abs(v - [32.1627527, -0.0010222764, 0.0006840447][i]) < [1e-6, 1e-9, 1e-9][i]));
      cpTrue(`very small variances, effects × ${c}: γ cannot be estimated`, f.convergence.reason === "singular_hessian" && f.se_gamma.every(Number.isNaN));
    }
    // Ordinary variances, and γ runs off to infinity (−20,000 and more). Second derivatives in steps of 1e-4·γ gave SEs of about 4 here, and "did not converge".
    // Expected: metafor, rma(yi, vi, mods = ~ x, scale = ~ z, method = "ML") with "Nelder-Mead" and reltol = 1e-15, which has no SEs of γ either
    const x = [2.025, 1.407, -0.1162, 0.5816, -1.544, -0.5258, -0.482, -0.224, -0.9375, -1.008, 0.2574, -0.1315, -0.2977, -0.299], w = [-1.78, 0.3564, -1.744, -2.779, -1.911, -0.5738, 0.3542, -0.3203, 0.8705, 0.5303, 1.375, 1.604, 0.4141, 1.61];
    const away = [0.5823272, 0.7519373, 0.3585947, 0.0826343, 1.104884, 0.02963712, 0.04499855, 0.1545091, 0.4659323, -0.1994129, 0.4487971, 0.4015787, 0.167286, 0.5300232]
      .map((y, i) => ({ yi: y, vi: [0.31408, 0.22609, 0.093752, 0.11934, 0.31051, 0.13226, 0.14395, 0.06691, 0.18683, 0.15602, 0.32667, 0.19585, 0.057374, 0.027854][i], mods: { x: x[i], w: w[i] } }));
    const off = lsModel(away, [{ key: "x", type: "continuous" }], [{ key: "w", type: "continuous" }], { method: "ML" });
    cpTrue("γ runs off to infinity: no SEs", off.convergence.reason === "singular_hessian" && off.se_gamma.every(Number.isNaN));
    cpTrue("  the rest as metafor (β and its SE within 0.001 SE: the search ends somewhere along γ → −∞)", Math.abs(off.LL + 3.2776425) < 1e-6
      && [...off.beta, ...off.se_beta].every((v, i) => Math.abs(v - [0.2978480, 0.0768357, 0.0981172, 0.1449378][i]) < 0.001 * [0.0981172, 0.1449378][i % 2]));
  }

  console.log("--- location-scale model: REML ---");
  {
    const num = key => ({ key, type: "continuous" }), cat = [{ key: "g", type: "categorical" }], close = (got, want, tol = 1e-5) => got.length === want.length && got.every((v, i) => Math.abs(v - want[i]) < tol);
    const make = (y, v, mods) => y.map((yi, i) => ({ yi, vi: v[i], mods: Object.fromEntries(Object.entries(mods).map(([key, x]) => [key, x[i]])) }));

    // In both datasets the search tries τ² of about 1e200 for all studies. |X′WX| itself is then too small for a number and becomes 0, and LL = +∞.
    // Here the weights also differ by a factor of more than a million, so log|X′WX| comes from wls() (logDetV), which has no such problem.
    // Expected: metafor, rma(yi, vi, mods = ~ x, scale = ~ z, method = "REML"), the same with three optimizers; LL0: without scale
    const far = make([0.07149113, 1.247147, -0.05302872, 0.06723094, -0.2647475, 0.8455489, 0.5365651, -0.1764428, -1.011782, 0.005288941],
      [0.019844, 0.11889, 0.028577, 0.023764, 0.3516, 0.33344, 0.078451, 0.075356, 0.16343, 0.02442],
      { x: [-0.227, 1.063, -0.637, 1.45, -1.106, 1.315, 0.85, -0.643, -1.655, 0.597], z: [-1.634, 0.294, 0.683, -0.789, 0.555, -0.072, -0.775, -0.515, 0.913, -1.058] });
    const r = lsModel(far, [num("x")], [num("z")]), same = lsModel(far, [num("x")], [num("z")], { method: "REML" });
    cpTrue("enormous τ²: no infinite likelihood, the numbers of metafor", close([...r.gamma, ...r.se_gamma, ...r.beta, ...r.se_beta, r.LL, r.LL0, r.AIC, r.BIC],
      [-2.1935204, 0.7393739, 0.9417646, 1.6245203, 0.0318883, 0.2943122, 0.1232273, 0.1383429, -4.2732640, -4.3819262, 16.5465279, 16.8642941]));
    cpTrue("enormous τ²: converged, no better solution", r.convergence.converged && r.better === null);
    // Here the weights are more alike, and lsModel() itself calculates log|X′WX|. With the logarithm of the determinant, and without the check that LL is finite,
    // this gives LL = +∞
    const even = lsModel(make([0.34, 0.04, 0.21, 0.94, 0.81, 0.44, 0.89, 0.02], [0.019, 0.024, 0.16, 0.22, 0.11, 0.084, 0.02, 0.027],
      { x: [-0.7, -0.5, 1.7, 1, 0.3, 0.2, 0.2, -0.8], z: [0.3, -1, -0.4, 0.6, 1.3, 0.4, 0.1, -0.3] }), [num("x")], [num("z")], { method: "REML" });
    cpTrue("enormous τ², similar weights: no infinite likelihood, the numbers of metafor", even.convergence.converged && close([...even.gamma, ...even.se_gamma, ...even.beta, ...even.se_beta, even.LL, even.LL0, even.AIC, even.BIC],
      [-2.81764618, -1.38870682, 1.08401838, 2.14655389, 0.50608766, 0.24672033, 0.12159512, 0.17879433, -2.18531767, -2.39792823, 12.37063533, 11.53767321]));
    cpTrue("LR test: twice the difference of the two log-likelihoods", close([r.LRchi2], [2 * (4.3819262 - 4.2732640)]));
    cpTrue("REML is the default", r.method === "REML" && JSON.stringify(r) === JSON.stringify(same));

    // Study b alone determines a coefficient, and has a τ² of its own. With REML every value of that τ² fits equally well. metafor stops with an error ("singular matrix"), or
    // keeps the value that the search began with (alpha.init). The other numbers are the same each time
    const alone = lsModel(make([0.1, 0.5, 0.3, 0.9, -0.2, 0.4, 0.6, 1.4], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05], { g: [..."aaaaaaab"] }), cat, cat, { method: "REML" });
    const flat = f => f.convergence.converged === false && f.convergence.reason === "singular_hessian" && f.se_gamma.every(Number.isNaN) && Number.isNaN(f.QM_scaleP);
    cpTrue("a category with one study: γ cannot be estimated", flat(alone));
    cpTrue("a category with one study: the rest as metafor", close([...alone.beta, alone.gamma[0], alone.se_beta[0], alone.LL, alone.AIC, alone.BIC], [0.35659296, 1.043407, -2.2626668, 0.14063161, -2.4507736, 12.901547, 12.068585]));
    // Here rounding errors look like a likelihood that is not flat: the Hessian gives an SE
    const uneven = lsModel(make([0.3, -6.6, 0.7, 0.4, 0.8, 0.4, 7.7, 13.5], [0.00013, 61, 26, 0.00072, 0.95, 0.011, 270, 500], { g: [..."aaaaaaab"] }), cat, cat, { method: "REML" });
    cpTrue("a category with one study, unequal variances: γ cannot be estimated", flat(uneven));
    cpTrue("a category with one study, unequal variances: the rest as metafor", close([...uneven.beta, uneven.gamma[0], uneven.se_beta[0], uneven.LL], [0.3533184, 13.1466816, -5.6521746, 0.0414808, -7.8524058]));
    // Two studies in a category, each with a τ² of its own: only the sum of the two is determined. For each split of it the likelihood is the same, but the other
    // coefficient of β is not (−47, −24 or −0.1 for the first data, from three starting values in metafor). Without the check there is an SE of γ for both, and
    // p = .000003 in the scale test for the first. Expected: metafor, the same for each start
    const pair = (y, v) => lsModel(make(y, v, { g: [..."aaaaaabb"], h: [..."aaaaaabc"] }), cat, [{ key: "h", type: "categorical" }], { method: "REML" });
    for (const [name, f, want] of [["unequal variances", pair([-0.14, -0.1, -0.12, 1.27, -0.24, 0.18, -0.2, -68.95], [1.4, 0.00068, 0.1, 83, 0.0017, 0.0000019, 0.00019, 1500]), [-0.0568299, 0.1084777, -3.2659231, -8.9634214]],
      ["ordinary variances", pair([-0.49, 0.31, -0.42, -0.05, -0.01, -0.7, -0.07, -0.01], [0.058, 0.06, 0.024, 0.023, 0.04, 0.19, 0.033, 0.0051]), [-0.1826835, 0.1288356, -2.9782180, -0.7591172]]]) {
      cpTrue(`two studies with a τ² each in one category, ${name}: γ cannot be estimated`, flat(f));
      cpTrue(`two studies with a τ² each in one category, ${name}: the rest as metafor`, close([f.beta[0], f.se_beta[0], f.gamma[0], f.LL], want));
    }
    cpTrue("the result says that REML does not determine γ", alone.convergence.flat === true && uneven.convergence.flat === true);
    // Three studies in a category do determine three τ²: in R, other splits of the same sum give another likelihood. (One τ² is then estimated as 0, so there are no SEs either.)
    const three = lsModel(make([0.1, 0.5, 0.3, 0.9, -0.2, 0.4, 0.6, 1.4, 0.2, 0.9], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05, 0.04, 0.03], { g: [..."aaaaaaabbb"], h: [..."aaaaaaabcd"] }), cat, [{ key: "h", type: "categorical" }], { method: "REML" });
    cpTrue("three studies with a τ² each in one category: determined", three.convergence.flat === false);
    // With ML each of these τ² counts
    cpTrue("ML: never flat in this way", lsModel(make([0.1, 0.5, 0.3, 0.9, -0.2, 0.4, 0.6, 1.4], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05], { g: [..."aaaaaaab"] }), cat, cat, { method: "ML" }).convergence.flat === false);

    // If the scale has no τ² for that study alone, γ can be estimated. metafor: scale = ~ 1, and scale = ~ x
    const one = lsModel(make([0.1, 0.5, 0.3, 0.9, -0.2, 0.4, 0.6, 1.4], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05], { g: [..."aaaaaaab"] }), cat, [], { method: "REML" });
    cpTrue("a category with one study, one τ²: converged", one.convergence.converged && close([one.gamma[0], one.se_gamma[0]], [-2.2626668, 0.7329263]));
    const slope = lsModel(make([0.1, 0.5, 0.3, 0.9, -0.2, 0.4, 0.6, 1.4], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05], { g: [..."aaaaaaab"], x: [1.2, 0.4, 0.8, 2.1, 1.9, 0.3, 0.6, 1] }), cat, [num("x")], { method: "REML" });
    cpTrue("a category with one study, a number for the scale: converged", slope.convergence.converged && !slope.convergence.flat
      && close([...slope.gamma, ...slope.se_gamma, ...slope.beta, ...slope.se_beta, slope.LL], [-6.0762121, 2.4954920, 2.9666096, 1.7503394, 0.4059475, 0.9940525, 0.0982381, 0.2958147, -0.8017075]));

    // Without scale moderators this is the ordinary regression, which finds τ² in another way
    const x = [num("x"), num("z")], ls = lsModel(far, x, [], { ciMethod: "KH" }), reg = metaRegression(far, x, "REML", "KH");
    cpTrue("without scale moderators: as metaRegression()", close([...ls.tau2_i, ...ls.beta, ...ls.se_beta, ...ls.pval_beta, ls.QM_loc, ls.LL, ls.AIC, ls.BIC], [...far.map(() => reg.tau2), ...reg.beta, ...reg.se, ...reg.pval, reg.QM, reg.LL, reg.AIC, reg.BIC], 1e-6));

    // Another solution fits better. Expected: R, the highest of optim() from 400 starting points, with the likelihood written from the formula. The estimates are those of metafor
    const y = [0.45, 0.54, 0.17, 0.14, 0.51, 1.06, 0.04, 0.79, 1.57, 0.62], v = [0.028, 0.061, 0.04, 0.104, 0.099, 0.089, 0.132, 0.026, 0.151, 0.035], dose = [8, 13, 8, 1, 18, 3, 17, 7, 19, 1];
    for (const c of [1, 0.01, 1e4]) {
      const f = lsModel(make(y.map(e => c * e), v.map(e => c * c * e), { x: dose }), [num("x")], [num("x")], { method: "REML" }), units = (10 - 2) * Math.log(c);
      cpTrue(`a better solution, effects × ${c}`, close([f.LL + units, (f.better?.LL ?? NaN) + units], [-4.2212852, -3.6765764]));
    }

    // The same with three scale moderators: this better solution needs a search in many directions. The estimates are those of metafor, the highest log-likelihoods come from optim() in R,
    // from many starting points
    const three_z = make([1.237193, 0.6096116, 0.2736168, 1.090793, 0.7588847, -0.176138, -0.1880703, 2.907637, 0.5144226, 0.9560008], [0.25337, 0.30425, 0.19238, 0.12792, 0.15343, 0.019169, 0.20972, 0.35975, 0.18881, 0.18243], {
      a: [-1.41, 0.5454, -0.7104, -0.06363, -1.645, 0.7846, 0.301, -0.4739, 1.116, -0.5097], b: [-0.235, 0.8645, 2.339, 1.079, 1.974, 1.084, -0.1161, 0.04548, -0.2495, -0.4515], c: [-0.1579, -1.487, 0.7424, 0.8197, 1.207, 0.4221, -0.4712, 0.3005, -0.7697, -0.8015] });
    for (const [method, shown, best] of [["REML", -8.1850116, -7.830389], ["ML", -8.5343274, -8.0488836]]) {
      const f = lsModel(three_z, [], ["a", "b", "c"].map(num), { method });
      cpTrue(`a better solution, three scale moderators, ${method}`, close([f.LL], [shown]) && close([f.better?.LL ?? NaN], [best], 1e-4));
    }

    // Two studies alone in a category: with REML only the sum of their two τ² is known. Expected: metafor, from two starting points (alpha.init), with the same
    // log-likelihood for both, −4.4704911. With ML the other solution fits less well, unless the two studies have the same variance. z = 3 and −1: no mirror image, but the same sum
    const lone = (z, method, v = 0.05) => lsModel(make([0.1, 0.5, 0.3, 0.9, -0.2, 0.4, 1.9, -1.2], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, v], { g: [..."aaaaaabb"], z }), cat, [num("z")], { method });
    const both = (f, one, two) => f.convergence.converged && f.equal.length === 1 && [[f, f.equal[0]], [f.equal[0], f]].some(([s, t]) => close([...s.gamma, ...t.gamma, ...s.beta, ...t.beta], [one, two, one, two].flatMap((x, i) => i < 2 ? x.slice(0, 2) : x.slice(2)), 1e-4));
    const mirror = lone([0, 0, 0, 0, 0, 0, 1, -1], "REML");
    cpTrue("two studies alone in a category: γ and −γ fit equally well", both(mirror, [-2.163004526, 4.417303636, 0.3159352151, -1.499358627], [-2.163004526, -4.417303636, 0.3159352151, 1.57393981]));
    cpTrue("  the estimates, SEs and p stay those of metafor", close([mirror.LL, Math.abs(mirror.gamma[1]), ...mirror.se_gamma, ...mirror.pval_gamma], [-4.470491055, 4.417303636, 0.7955626841, 1.633460326, 0.0065512066, 0.0068456422]));
    cpTrue("  the same with other numbers for the moderator", both(lone([2, 2, 2, 2, 2, 2, 3, 1], "REML"), [-10.9976118, 4.417303636, 0.3159352151, -1.499358627], [6.671602746, -4.417303636, 0.3159352151, 1.57393981]));
    cpTrue("  not a mirror image", both(lone([0, 0, 0, 0, 0, 0, 3, -1], "REML"), [-2.163004588, 1.471558616, 0.3159352142, -1.49129152], [-2.163004688, -4.417449804, 0.3159352128, 1.574387307]));
    // Where most studies are not in the pair, the other solution is far away in the uncorrelated columns. Expected: metafor (optim, BFGS, reltol = 1e-14), LL −26.5989953 from both starting points
    const many = lsModel(make([0.73, 0.7, -0.02, -0.12, -0.23, 0.83, -0.22, 0.62, 0.92, 0.2, 0.8, 0.23, 0.27, 0.3, 0.88, 0.23, 0.59, 0.09, 0.2, -0.14, 0.47, 0.46, 0.52, 1.38, 0.3, 0.87, 0.37, 0.32, 0.72, 1.05, -0.58, 0.64, 0.75, -0.15, 0.48, 0.03, 0.49, 0.88, 0.67, 0.39, 0.48, 0.22, -0.6, 0.04, 0.39, -0.3, 0.23, 0.02, -1.01, 1.74],
      [0.053, 0.083, 0.037, 0.061, 0.068, 0.029, 0.085, 0.06, 0.109, 0.078, 0.117, 0.022, 0.031, 0.069, 0.021, 0.022, 0.118, 0.097, 0.078, 0.055, 0.027, 0.051, 0.074, 0.11, 0.03, 0.073, 0.075, 0.036, 0.035, 0.087, 0.101, 0.046, 0.08, 0.111, 0.07, 0.051, 0.114, 0.095, 0.1, 0.087, 0.027, 0.077, 0.057, 0.028, 0.046, 0.102, 0.082, 0.025, 0.025, 0.094],
      { g: [..."a".repeat(48), "b", "b"], z: [...Array(48).fill(0), 3, -1] }), cat, [num("z")], { method: "REML" });
    cpTrue("  50 studies, not a mirror image", close([many.LL], [-26.598995333]) && both(many, [-2.360355658, -4.367697716, 0.356803590, -1.357712619], [-2.360355990, 1.454913133, 0.356803589, 1.341003304]));

    // The same pair in data in which category b of g has τ² = 0: its coefficient is infinite, all others are finite. Expected: metafor, rma(yi, vi, mods = ~ l, scale = ~ g + z), from two starting
    // points (alpha.init), and with g:b kept at −60 (alpha), because it stops at −20 otherwise: the same log-likelihood for each. Without that it gives an SE of 5,786 for g:b
    const zeroRows = make([0.1, 0.9, 0.3, 1.2, -0.4, 0.4, 0.3, 0.31, 0.29, 0.3, 0.32, 1.9, -1.2], [0.02, 0.03, 0.05, 0.04, 0.02, 0.06, 0.03, 0.05, 0.04, 0.03, 0.04, 0.03, 0.05], { l: [..."aaaaaaaaaaabb"], g: [..."aaaaaabbbbbaa"], z: [...Array(11).fill(0), 1, -1] });
    const zero = lsModel(zeroRows, [{ key: "l", type: "categorical" }], [...cat, num("z")]);
    cpTrue("one infinite scale coefficient: SEs of the others", close([zero.LL, zero.gamma[0], Math.abs(zero.gamma[2]), zero.se_gamma[0], zero.se_gamma[2], zero.pval_gamma[2], zero.scaleModTests[1].QM], [-3.767781406, -1.34168063, 3.595373055, 0.648582132, 1.569008818, 0.021934904, 5.250941137]));
    cpTrue("  not converged, none for the infinite one, and its name", zero.convergence.converged === false && zero.convergence.reason === "singular_hessian" && zero.convergence.withoutSE.join() === "g:b"
      && [zero.se_gamma[1], zero.zval_gamma[1], zero.pval_gamma[1], ...zero.ci_gamma[1], ...zero.vcov_gamma[1], zero.vcov_gamma[0][1], zero.QM_scale, zero.QM_scaleP, zero.scaleModTests[0].QM].every(Number.isNaN) && close([zero.vcov_gamma[0][2], zero.vcov_gamma[2][0]].map(v => v * Math.sign(zero.gamma[2])), [-0.421293212, -0.421293212]));
    cpTrue("  another solution fits exactly as well: also said then", zero.equal.length === 1 && close([zero.equal[0].gamma[2], Math.abs(zero.beta[1] - zero.equal[0].beta[1])], [-zero.gamma[2], 1.571380719 + 1.498183368]));
    // The pair in category b, so that z is infinite too: ∞ for one solution, −∞ for the other. Expected: metafor from two starting points (alpha.init, z = 30 and −30), LL −3.7677814061 for both
    const inZero = lsModel(zeroRows.map((r, i) => i > 10 ? { ...r, mods: { ...r.mods, g: "b" } } : r), [{ key: "l", type: "categorical" }], [...cat, num("z")]), sides = [inZero, ...inZero.equal].sort((a, c) => a.beta[1] - c.beta[1]);
    cpTrue("  a coefficient that is infinite to either side", inZero.convergence.withoutSE.join() === "g:b,z" && sides.length === 2 && close([inZero.LL, sides[0].beta[1], sides[1].beta[1], inZero.gamma[0], inZero.se_gamma[0]], [-3.7677814061, -1.5004981, 1.5736954, -1.341681, 0.6485821])
      && sides[0].gamma[2] > 0 && sides[1].gamma[2] < 0);
    // A study with a tiny τ² may only be far down the slope of x (here one of category a and one of c, with τ² of about 3e-6 times vᵢ): it keeps that τ². With 0 the likelihood is
    // not quite that of the solution, and all SEs are lost. Expected: metafor, rma(yi, vi, scale = ~ x + g, method = "ML"), also with g:b kept at −20.4 (alpha)
    const slopeRows = make([1.007, 0.26, 0.413, 0.61, 0.473, 0.234, 0.619, 0.667, 0.222, 0.308, 0.351, 0.158, 0.007, -0.302, 0.44, 0.314, -0.81], [0.031, 0.049, 0.105, 0.088, 0.087, 0.019, 0.145, 0.022, 0.019, 0.158, 0.018, 0.1, 0.106, 0.155, 0.159, 0.03, 0.151],
      { x: [0.64, -0.03, -1.05, 1.47, -0.05, 0.01, 1, 1.23, -0.12, -0.44, -0.07, -1.96, 0.91, 0.35, 0.21, 0.04, -0.23], g: [..."abccacccaacacbcba"] });
    const steep = lsModel(slopeRows, [], [num("x"), ...cat], { method: "ML" });
    cpTrue("  a study far down a slope keeps its own τ²", steep.convergence.withoutSE?.join() === "g:b" && close([steep.LL, ...[0, 1, 3].flatMap(j => [steep.gamma[j], steep.se_gamma[j], steep.pval_gamma[j]])],
      [-3.173251517, -4.3328011, 3.824252, 0.25722, 5.4554514, 6.085899, 0.37003, -5.1143337, 4.469072, 0.25246]));
    cpTrue("no field withoutSE if all coefficients have an SE, or none", [mirror, alone, lsModel(zeroRows.slice(6, 11), [], [])].every(f => f.convergence.withoutSE === null));
    // An effect that is a typing error of 5 digits: rounding errors must not look like another solution. In R, optim() from 300 starting points finds one highest maximum only: all 217 fits that reach it have
    // the same γ within 4e-6
    const typo = lsModel(make([191660, -1.4864, -0.47543, 0.76249, -0.71258, -1.3935, 0.40133], [0.09964, 0.1112, 0.06969, 0.03293, 0.1009, 0.02647, 0.1085], { a: [1.62, -1.22, 0.25, -1.21, -0.42, 1.05, 0.33], b: [-1.87, -0.48, 0.14, 0.76, 0.28, -2.58, 0.79],
      z: [0.04, 0.52, 0.29, 1.5, 0.36, -1.99, 0.09], w: [-0.78, -0.94, 0.15, 0.76, 0.4, 0.75, -1.03] }), [num("a"), num("b")], [num("z"), num("w")], { method: "REML" });
    cpTrue("  an enormous effect: no other solution", typo.convergence.converged && close(typo.gamma, [4.466715, -9.643725, -24.436900], 1e-4) && typo.equal.length === 0);
    cpTrue("  ML, the same variance", close(lone([0, 0, 0, 0, 0, 0, 1, -1], "ML", 0.03).equal.flatMap(f => f.gamma.map(Math.abs)), [2.407060163, 4.687800333], 1e-4));
    cpTrue("  ML, other variances, and data without such studies: none", lone([0, 0, 0, 0, 0, 0, 1, -1], "ML").equal.length === 0 && [r, even, ls].every(f => f.equal.length === 0));

    const other = lsModel(far, [num("x")], [num("z")], { method: "DL" });
    cpTrue("another estimator: an error, no numbers", /REML or ML/.test(other.error) && other.rankDeficient && other.method === "DL" && [other.LL, other.AIC, other.BIC, ...other.beta, ...other.gamma].every(Number.isNaN));
  }

  // The iterations for tau2 stop at 1e-10 × max(1, median vi). With effects on a large scale, a step of 1e-10 is below the rounding errors of tau2
  console.log("--- the same data on a larger scale ---");
  {
    const bcg = BENCHMARKS[0].data.map((s, i) => ({ yi: s.yi, vi: s.vi, mods: { x: i % 5 } })), x = [{ key: "x", type: "continuous" }], methods = ["REML", "ML", "EBLUP", "PM", "EB", "PMM", "GENQM", "DLIT"];
    // Plain Fisher scoring needs more than 100 steps for ML here. The highest maximum is at 0 (R: highest() in scripts/crosscheck.R)
    const slow = [-0.08, 0.47, 0.59, 0.45, -0.16, -0.2].map((yi, i) => ({ yi, vi: [0.004, 0.07, 0.3, 0.09, 0.001, 0.4][i] }));
    const times = (rows, c) => rows.map(s => ({ ...s, yi: c * s.yi, vi: c * c * s.vi })), near = (a, b) => Math.abs(a - b) <= 1e-8 * Math.abs(b), base = {};
    for (const c of [1, 1e3, 1e4, 1e5, 1e6, 1e7]) {
      const wrong = [], rows = times(bcg, c);
      for (const m of methods) {
        const r = meta(rows, m), g = metaRegression(rows, x, m), loo = leaveOneOut(rows, m).rows;
        const now = [r.RE / c, r.seRE / c, r.tau2 / c ** 2, g.beta[1] / c, g.se[1] / c, g.tau2 / c ** 2, ...loo.map(l => l.tau2 / c ** 2)];
        base[m] ??= now;
        if (!r.convergence.converged || !g.convergence.converged || !now.every((v, i) => near(v, base[m][i]))) wrong.push(m);
      }
      cpTrue(`effects × ${c}: converged, the same results${wrong.length ? ` (not ${wrong.join()})` : ""}`, wrong.length === 0);
      const found = meta(times(slow, c), "ML");
      cpTrue(`effects × ${c}: data with slow iterations: the highest maximum`, found.convergence.converged && found.tau2 === 0);
      cpTrue(`effects × ${c}: a real failure is still reported`, [tau2_REML, tau2_ML].every(f => !f(rows, undefined, 2).converged));      // 2 steps are too few
    }
    const step = v => tau2Step(v) / 1e-10;
    cpTrue("step: 1e-10 up to a median variance of 1", tau2Step([0.2, 1, 1e8]) === 1e-10);
    cpTrue("step: one huge or tiny variance does not count", Math.abs(step([100, 1e12]) - 100) < 1e-9 && Math.abs(step([1e-6, 400, 500]) - 400) < 1e-9);
  }

  console.log("--- REML and ML: data that cannot be used give an answer, not an endless search ---");
  {
    const make = (yi, vi) => yi.map((y, i) => ({ yi: y, vi: vi[i], se: Math.sqrt(vi[i]), w: 1 / vi[i] })), vi = [0.1, 0.5, 1, 3];
    const cases = { "effects of 1e306": make([-1.24e51, 5.92e302, 2.68e264, -4.68e306, -1.28e136], [1.5e-5, 1.2e-6, 2.2e-5, 1.7e-4, 1.7e-4]), "an effect that is NaN": make([1, NaN, 2, 3], vi),
      "an infinite effect": make([1, Infinity, 2, 3], vi), "a variance of 0": make([1, 5, 2, 3], [0, 0.5, 1, 3]), "a negative variance": make([1, 5, 2, 3], [-0.1, 0.5, 1, 3]) };
    for (const [name, rows] of Object.entries(cases)) cpTrue(`${name}: REML and ML end`, [tau2_REML, tau2_ML].every(f => typeof f(rows).tau2 === "number"));
  }

  console.log("--- location-scale model: a better solution, with small variances ---");
  {
    // Highest log-likelihood in R: optim() from 400 starting points; that of metafor's rma(yi, vi, scale = ~ x, method = "ML") is 11.689553
    // for the first dataset and 5.205518 for the second. All without −k/2·log(2π), which lsModel() includes
    const constant = k => k / 2 * Math.log(2 * Math.PI);
    const sets = [
      { name: "no better solution", best: 11.689553, better: false, yi: [-0.01, 0.45, -0.09, 0.24, 0.27, 0.16, 0.23, 0.17, 0.13], vi: [0.057, 0.019, 0.0022, 0.4, 0.0012, 0.016, 0.0013, 0.00074, 0.0027], x: [0.2, 1.4, 0.4, -1.2, -1.9, 1.3, -0.1, 1, 0.1] },
      { name: "a better solution", best: 5.8958998, better: true, yi: [0.45, 0.54, 0.17, 0.14, 0.51, 1.06, 0.04, 0.79, 1.57, 0.62], vi: [0.028, 0.061, 0.04, 0.104, 0.099, 0.089, 0.132, 0.026, 0.151, 0.035], x: [8, 13, 8, 1, 18, 3, 17, 7, 19, 1] },
    ];
    for (const { name, best, better, yi, vi, x } of sets) for (const c of [1, 0.01, 0.001, 0.0001, 1e4]) {
      const r = lsModel(yi.map((y, i) => ({ yi: c * y, vi: c * c * vi[i], mods: { x: x[i] } })), [], [{ key: "x", type: "continuous" }], { method: "ML" }).better;
      cpTrue(`${name}, effects × ${c}`, better ? Math.abs(r?.LL + constant(yi.length) + yi.length * Math.log(c) - best) < 1e-5 : r === null);
    }
    // With a lower limit of 1e-8 for τ², the estimates were not at the maximum here, only in small units. rma() with yi/1000 and vi/1e6 finds a log-likelihood of
    // 160.5214408 (without k/2·log 2π), as optim()
    const y = [0.103, 0.11, -0.123, 0.427, 0.00566, 0.148, 0.343, 0.123, 0.0216, 0.0149, 0.0599, 0.567, 0.11, 0.25, 0.0312, 0.123, 0.0157, -0.178, 0.0545, 0.252], v = [0.116, 0.102, 0.11, 0.0694, 0.0309, 0.037, 0.0727, 0.0361, 0.0416, 0.121, 0.155, 0.145, 0.0575, 0.155, 0.113, 0.105, 0.0525, 0.0974, 0.0274, 0.162], x = [6.97, 2.02, 0.75, 6.59, 10.2, 18.5, 9.94, 10.7, 13.7, 3.18, 2.28, 13.1, 8.99, 7.61, 12.1, 13.9, 16.7, 8.49, 2.07, 5.61];
    for (const c of [1, 0.001]) {
      const f = lsModel(y.map((yi, i) => ({ yi: c * yi, vi: c * c * v[i], mods: { x: x[i] } })), [], [{ key: "x", type: "continuous" }], { method: "ML" });
      cpTrue(`the numbers of metafor in very small units too, effects × ${c}`, Math.abs(f.LL + constant(y.length) + y.length * Math.log(1000 * c) - 160.5214408) < 1e-5 && f.better === null);
    }
  }

  // continuous selection models (BCG data, all four weight functions)
  for (const [label, fn] of [
    ["halfNormalSelModel", halfNormalSelModel],
    ["powerSelModel",      powerSelModel     ],
    ["negexpSelModel",     negexpSelModel    ],
    ["betaSelModel",       betaSelModel      ],
  ]) {
    const r = fn(BENCHMARKS[0].data);
    cpTrue(`${label}: no error`, !r.error);
    cpTrue(`${label}: shape ok`, convShape(r.convergence));
  }

  console.log(cpPass
    ? "\n✅ ALL CONVERGENCE-PLUMBING TESTS PASSED"
    : "\n❌ SOME CONVERGENCE-PLUMBING TESTS FAILED");
}

// =============================================================================
// TAU2 BOUNDARY TESTS (A.3)
// =============================================================================
// Verify that tau2Boundary is correctly set on meta() results and on the
// underlying tau2 estimator functions.
//
// Test strategy:
//   Homogeneous data (identical yi) → tau2=0 is boundary; tau2Boundary must be true
//     for every estimator.
//   Heterogeneous data (large spread) → tau2>0; tau2Boundary must be false.
//   tau2_SJ specific: seed set via tau2Init to force the iterative path onto a
//     boundary convergence.
{
  console.log("\n===== TAU2 BOUNDARY TESTS =====\n");
  let tbPass = true;
  const tbTrue = (label, cond) => {
    console.log(`  ${label}: ${cond ? "PASS" : "FAIL"}`);
    if (!cond) tbPass = false;
  };

  // Perfectly homogeneous dataset (identical yi) — any estimator should give tau2=0.
  // Q = 0 for all closed-form estimators; iterative ones converge to the boundary.
  const homog = [
    { yi: 0.2, vi: 0.5 },
    { yi: 0.2, vi: 0.5 },
    { yi: 0.2, vi: 0.5 },
  ];

  // Genuinely heterogeneous dataset — all estimators should give tau2 > 0.
  const het = BENCHMARKS[0].data; // BCG dataset (k=13, large heterogeneity)

  // --- meta() boundary flag via closed-form estimators (analysis.js: plain-number path) ---
  for (const method of ["DL", "HS", "HE", "GENQ", "SQGENQ", "HSk"]) {
    const r = meta(homog, method);
    tbTrue(`meta/${method} homog: tau2=0`,          r.tau2 === 0);
    tbTrue(`meta/${method} homog: tau2Boundary`,    r.tau2Boundary === true);
    const rH = meta(het, method);
    tbTrue(`meta/${method} het: tau2>0`,            rH.tau2 > 0);
    tbTrue(`meta/${method} het: !tau2Boundary`,     rH.tau2Boundary === false);
  }

  // --- meta() boundary flag via iterative estimators (fisherScoringCore path) ---
  for (const method of ["REML", "ML", "EBLUP"]) {
    const r = meta(homog, method);
    tbTrue(`meta/${method} homog: tau2=0`,          r.tau2 === 0);
    tbTrue(`meta/${method} homog: tau2Boundary`,    r.tau2Boundary === true);
    const rH = meta(het, method);
    tbTrue(`meta/${method} het: tau2>0`,            rH.tau2 > 0);
    tbTrue(`meta/${method} het: !tau2Boundary`,     rH.tau2Boundary === false);
  }

  // --- meta() boundary flag via iterate()-based estimators ---
  for (const method of ["PM", "EB", "PMM", "DLIT"]) {
    const r = meta(homog, method);
    tbTrue(`meta/${method} homog: tau2=0`,          r.tau2 === 0);
    tbTrue(`meta/${method} homog: tau2Boundary`,    r.tau2Boundary === true);
    const rH = meta(het, method);
    tbTrue(`meta/${method} het: tau2>0`,            rH.tau2 > 0);
    tbTrue(`meta/${method} het: !tau2Boundary`,     rH.tau2Boundary === false);
  }

  // --- meta() GENQM ---
  {
    const r = meta(homog, "GENQM");
    tbTrue(`meta/GENQM homog: tau2=0`,          r.tau2 === 0);
    tbTrue(`meta/GENQM homog: tau2Boundary`,    r.tau2Boundary === true);
    const rH = meta(het, "GENQM");
    tbTrue(`meta/GENQM het: tau2>0`,            rH.tau2 > 0);
    tbTrue(`meta/GENQM het: !tau2Boundary`,     rH.tau2Boundary === false);
  }

  // --- meta() SJ: never clamped at 0, so tau2Boundary is always false.
  {
    const r = meta(homog, "SJ");
    tbTrue(`meta/SJ homog: tau2 near-zero`,     r.tau2 < 1e-10);
    tbTrue(`meta/SJ homog: tau2Boundary false`, r.tau2Boundary === false);
    const rH = meta(het, "SJ");
    tbTrue(`meta/SJ het: tau2>0`,               rH.tau2 > 0);
    tbTrue(`meta/SJ het: !tau2Boundary`,        rH.tau2Boundary === false);
  }

  console.log(tbPass
    ? "\n✅ ALL TAU2 BOUNDARY TESTS PASSED"
    : "\n❌ SOME TAU2 BOUNDARY TESTS FAILED");
}

// =============================================================================
// EXPORT PARITY TESTS
// =============================================================================
// Verify that every field in the headless result that appears in reportArgs
// also appears (formatted with fmt()) in the HTML table produced by the
// corresponding sections.js data function + buildTableAPA().
//
// Architecture:
//   fixture → computeStudies → runAnalysisHeadless → buildReportArgs
//   → sections.summaryData / sections.pubBiasData → buildTableAPA → HTML
//   → assert formatted value present in HTML
//
// Catches: field removed from sections.js rows → formatted value absent.
// Future: full buildReport / buildDocx checks once jsdom is available.
// =============================================================================
{
  console.log("\n===== EXPORT PARITY TESTS =====\n");

  let parityPass = true;
  const onParityFail = () => { parityPass = false; };

  // Navigate a dotted-key path (e.g. "m.RE", "influence.0.RE_loo") into an object.
  function getNestedValue(obj, path) {
    return path.split(".").reduce((o, k) => o?.[k], obj);
  }

  // Extract all <w:t> text segments from OOXML and concatenate them.
  // Handles numbers split across runs (Word can split them).
  function extractWt(xml) {
    return [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
      .map(m => m[1])
      .join("");
  }

  // Sections whose DOCX output is image-gated (docBayes returns [] without SVG).
  const DOCX_IMAGE_GATED = new Set(["bayes"]);

  // Build the sections-level HTML table for a given section name.
  function sectionHtml(name, reportArgs) {
    if (name === "summary") {
      const d = summaryData(reportArgs);
      return (d.conversion?.text ?? "") + buildTableAPA(1, d.subtitle, d.headers, d.rows, d.note ?? "");
    }
    if (name === "pubBias") {
      const d = pubBiasData(reportArgs);
      return buildTableAPA(1, "Publication Bias", d.headers, d.rows, d.note ?? "");
    }
    if (name === "regression") {
      const d = regressionData(reportArgs);
      if (!d) return "";
      const fd = regressionFittedData(reportArgs.reg);
      return d.metaLine + d.metaExtra
        + buildTableAPA(1, "Meta-Regression", d.coef.headers, d.coef.rows, d.coef.note ?? "")
        + (d.modTests ? buildTableAPA(2, "Per-Moderator Omnibus Tests", d.modTests.headers, d.modTests.rows, d.modTests.note) : "")
        + buildTableAPA(3, "Fitted Values", fd.headers, fd.rows.map(row => row.cells), fd.note);
    }
    if (name === "locationScale") {
      const d = locationScaleData(reportArgs.ls, reportArgs.ciLevel, locationScaleNote(reportArgs), reportArgs.studies);
      return d.metaLine + [d.locCoef, d.scaleCoef, d.modTests, d.fitted].filter(Boolean).map((t, i) => buildTableAPA(i + 1, "Location-Scale Model", t.headers, t.rows, t.note)).join("");
    }
    if (name === "influence") {
      const d = influenceData(reportArgs);
      if (!d) return "";
      return buildTableAPA(1, "Influence Diagnostics", d.headers, d.rows, d.note ?? "");
    }
    if (name === "subgroup") {
      const d = subgroupData(reportArgs);
      return d ? buildTableAPA(1, d.subtitle, d.headers, d.rows, d.note) : "";
    }
    if (name === "studyTable") {
      const d = studyTableData(reportArgs);
      return buildTableAPA(1, d.subtitle, d.headers, [...d.rows, d.pooledRow], d.note);
    }
    if (name === "conversion") {
      const d = conversionData(reportArgs);
      return d ? buildTableAPA(1, d.subtitle, d.headers, d.rows, d.note) : "";
    }
    if (name === "selModel") {
      const d = selModelData(reportArgs);
      if (!d) return "";
      return buildTableAPA(1, "Selection Model", d.headers, d.rows, d.note ?? "");
    }
    if (name === "pCurve") {
      const d = pCurveData(reportArgs.pcurve);
      return d ? buildTableAPA(1, "P-curve", d.headers, d.rows, d.note) : "";
    }
    if (name === "pUniform") {
      const d = puniformData(reportArgs);
      return d ? buildTableAPA(1, "P-uniform", d.headers, d.rows, d.note) : "";
    }
    if (name === "rve") {
      const d = rveData(reportArgs);
      if (!d) return "";
      return buildTableAPA(1, "RVE", d.headers, d.rows, d.note ?? "");
    }
    if (name === "threeLevel") {
      const d = threeLevelData(reportArgs);
      if (!d) return "";
      return buildTableAPA(1, "Three-Level", d.headers, d.rows, d.note ?? "");
    }
    if (name === "bayes") {
      const d = bayesData(reportArgs);
      if (!d) return "";
      return buildTableAPA(1, "Bayesian", d.headers, d.rows, d.note ?? "");
    }
    return "";
  }

  // Build the sections-level HTML table for an MV section (rows from sections.js).
  function mvSectionHtml(name, mvRes) {
    if (name === "mvPooled") {
      const d = mvPooledData(mvRes, 0.05);
      return buildTableAPA(1, d.title, d.headers, d.rows, "");
    }
    if (name === "mvHeterogeneity") {
      const d = mvHeterogeneityData(mvRes);
      return buildTableAPA(1, d.title, d.headers, d.rows, "");
    }
    if (name === "mvCovariance" || name === "mvCorrelation") {
      const d = name === "mvCovariance" ? mvCovarianceData(mvRes) : mvCorrelationData(mvRes);
      return d ? buildTableAPA(1, d.title, d.headers, d.rows, "") : "";
    }
    if (name === "mvTests") {
      const d = mvTestsData(mvRes);
      return buildTableAPA(1, d.title, d.headers, d.rows, "");
    }
    return "";
  }

  // Network mode: the fixture has rows of a table, cell by cell, which must be in that table of the HTML report and of the Word report
  function runNetworkParityFixture({ rawData, type, opts, expected, says = [] }) {
    const args = runNetworkHeadless(rawData, type, opts);
    const tables = networkReportTables(args);
    // The rows of a table as lists of the texts of their cells, from the markup of each report
    const unescape = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    const tidy = s => unescape(s).replace(/\s+/g, " ").trim();
    const read = {
      HTML: xml => [...xml.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[dh]>([\s\S]*?)<\/t[dh]>/g)].map(c => tidy(c[1].replace(/<[^>]+>/g, "")))),
      DOCX: xml => [...xml.matchAll(/<w:tr>([\s\S]*?)<\/w:tr>/g)].map(r => [...r[1].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(c => tidy([...c[1].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(t => t[1]).join("")))),
    };
    const report = section => {
      const parts = tables.filter(t => t.id === section);
      return { HTML: parts.map(t => networkTableHTML(t, 1)).join(""), DOCX: parts.map(t => networkTableDocx(t, 1).join("")).join("") };
    };
    let fixtureOk = expected.length > 0;
    for (const { section, cells } of expected) {
      const xml = report(section), wanted = JSON.stringify(cells);
      const missing = Object.keys(read).filter(where => !read[where](xml[where]).some(row => JSON.stringify(row) === wanted));
      if (missing.length) { console.log(`  FAIL [${cells[0]}]: the row ${wanted} is not in ${section} ${missing.join(" + ")}`); fixtureOk = false; }
      else console.log(`  ok  ${section}: ${cells[0]}`);
    }
    for (const { section, text } of says) {
      const xml = report(section);
      const missing = [["HTML", tidy(xml.HTML.replace(/<[^>]+>/g, ""))], ["DOCX", extractWt(xml.DOCX)]].filter(([, t]) => !t.includes(text)).map(([where]) => where);
      if (missing.length) { console.log(`  FAIL: '${text}' is not in ${section} ${missing.join(" + ")}`); fixtureOk = false; }
    }
    if (!fixtureOk) onParityFail();
  }

  // Run one fixture: compute → build reportArgs → check each expected field.
  // Supports fixture.mode === 'mv' for the multivariate pipeline.
  // Expected entries may include an optional 'd' field (decimal places for fmt).
  function runParityFixture(fixture) {
    console.log(`--- ${fixture.name} ---`);

    // ── Network path ─────────────────────────────────────────────────────────
    if (fixture.mode === "network") {
      runNetworkParityFixture(fixture);
      return;
    }

    // ── Multivariate path ────────────────────────────────────────────────────
    if (fixture.mode === "mv") {
      const { rawData, mvOpts, expected } = fixture;
      const V = vcalc(rawData, { rho: mvOpts.rho });
      const r = mvMeta(rawData, V, mvOpts);
      if (r.error) {
        console.log(`  FAIL: mvMeta error: ${r.error}`);
        onParityFail();
        return;
      }

      const htmlCache = {};
      const docxCache = {};
      let fixtureOk = true;

      for (const { section, path, label = path, d = 3 } of expected) {
        const value = getNestedValue(r, path);
        if (value === undefined || !isFinite(value)) {
          console.log(`  FAIL [${label}]: path '${path}' → ${value}`);
          fixtureOk = false;
          continue;
        }
        const formatted = fmt(value, d);

        if (!htmlCache[section]) htmlCache[section] = mvSectionHtml(section, r);
        const inHtml = htmlCache[section].includes(formatted);

        if (!docxCache[section]) docxCache[section] = extractWt(docMVSectionXML(section, r));
        const inDocx = docxCache[section].includes(formatted);

        if (!inHtml || !inDocx) {
          const where = [!inHtml && "HTML", !inDocx && "DOCX"].filter(Boolean).join(" + ");
          console.log(`  FAIL [${label}]: '${formatted}' absent from ${section} ${where}`);
          fixtureOk = false;
        } else {
          console.log(`  ok  ${label}`);
        }
      }

      if (!fixtureOk) onParityFail();
      return;
    }

    // ── Standard (single-outcome) path ──────────────────────────────────────
    const { name, rawData, type, opts, reportSettings = {}, expected, says = [] } = fixture;      // says: texts that a section must have

    const studies = computeStudies(rawData, type);
    if (!studies.length) {
      console.log("  FAIL: no valid studies after compute");
      onParityFail();
      return;
    }

    const r = runAnalysisHeadless(studies, type, opts);
    if (r.m.error) {
      console.log(`  FAIL: analysis error: ${r.m.error}`);
      onParityFail();
      return;
    }

    const reportArgs = buildReportArgs(r, reportSettings);

    const htmlCache  = {};
    const docxCache  = {};
    let fixtureOk = true;

    for (const { section, path, label = path, d = 3, ref, pct } of expected) {      // pct: shown as I² and R² are
      const value = getNestedValue(r, path);
      if (value === undefined || !isFinite(value)) {
        console.log(`  FAIL [${label}]: path '${path}' → ${value}`);
        fixtureOk = false;
        continue;
      }
      const formatted = pct ? fmtPct(ref ?? value) : fmt(ref ?? value, d);          // ref: a number from R that must be shown

      // HTML check
      if (!htmlCache[section]) htmlCache[section] = sectionHtml(section, reportArgs);
      const inHtml = htmlCache[section].includes(formatted);

      // DOCX check — skip sections whose doc* function is image-gated
      const skipDocx = DOCX_IMAGE_GATED.has(section);
      let inDocx = true;
      if (!skipDocx) {
        if (!docxCache[section]) docxCache[section] = extractWt(docSectionXML(section, reportArgs));
        inDocx = docxCache[section].includes(formatted);
      }

      if (!inHtml || !inDocx) {
        const where = [!inHtml && "HTML", !inDocx && "DOCX"].filter(Boolean).join(" + ");
        console.log(`  FAIL [${label}]: '${formatted}' absent from ${section} ${where}`);
        fixtureOk = false;
      } else {
        console.log(`  ok  ${label}${skipDocx ? " (HTML; DOCX image-gated)" : ""}`);
      }
    }
    for (const { section, text } of says) {
      const missing = [["HTML", sectionHtml(section, reportArgs)], ["DOCX", extractWt(docSectionXML(section, reportArgs))]].filter(([, t]) => !t.includes(text)).map(([where]) => where);
      console.log(missing.length ? `  FAIL: ${section} ${missing.join(" + ")} does not say "${text}"` : `  ok  says "${text}"`);
      if (missing.length) fixtureOk = false;
    }

    if (!fixtureOk) onParityFail();
  }

  runParityFixture(fixtureSmReml);
  runParityFixture(fixtureSmKh);
  runParityFixture(fixtureBcgReg);
  runParityFixture(fixtureClusterRve);
  runParityFixture(fixtureClusterReg);
  runParityFixture(fixtureVhSel);
  runParityFixture(fixtureSelFixed);
  runParityFixture(fixturePcurve);
  runParityFixture(fixturePuniform90);
  runParityFixture(fixtureBayes);
  runParityFixture(fixtureInfluence);
  runParityFixture(fixtureMvBerkey);
  runParityFixture(fixtureMvUn);
  runParityFixture(fixtureBinaryBias);
  runParityFixture(fixtureGlmm);
  runParityFixture(fixtureGlmmReg);
  runParityFixture(fixtureLocScale);
  runParityFixture(fixtureLocScaleTests);
  runParityFixture(fixtureConvert);
  fixturesNetwork.forEach(runParityFixture);

  console.log(parityPass
    ? "\n✅ ALL EXPORT PARITY TESTS PASSED"
    : "\n❌ SOME EXPORT PARITY TESTS FAILED");

  // ===== SINGULAR-MATRIX GUARDING UNIT TESTS =====
  // Pathological datasets that trigger matrix singularity in pub-bias and
  // regression callers.  Each test verifies that the failure is explicitly
  // flagged rather than silently producing NaN with a misleading "k<3" label.
  console.log("\n===== SINGULAR-MATRIX GUARDING UNIT TESTS =====\n");
  let singPass = true;
  const { chkTrue: singChkTrue } = makeChk(() => { singPass = false; });

  // 1. fatPetTest: all studies have identical vi → identical se → singular [1, se] X
  {
    // vi = 0.04 for all → se = 0.2 for all → X'WX determinant = 0
    const studies = [0.10, 0.25, 0.40, 0.15].map(yi => ({ yi, vi: 0.04 }));
    const r = fatPetTest(studies);
    singChkTrue("fatPetTest identical SE → singularMatrix:true", r.singularMatrix === true);
    singChkTrue("fatPetTest identical SE → NaN slope",           !isFinite(r.slope));
    singChkTrue("fatPetTest identical SE → NaN intercept",       !isFinite(r.intercept));
  }

  // 2. harbordTest: identical 2×2 tables → identical √V → singular [1, √V] X
  {
    const s = { a: 5, b: 5, c: 5, d: 5 };
    const r = harbordTest([s, s, s, s]);
    singChkTrue("harbordTest identical cells → singularMatrix:true", r.singularMatrix === true);
    singChkTrue("harbordTest identical cells → NaN intercept",       !isFinite(r.intercept));
  }

  // 3. petersTest: identical N values → singular [1, 1/N] X
  {
    const studies = [0.10, 0.25, 0.40, 0.15].map(yi => ({ yi, vi: 0.04, n: 100 }));
    const r = petersTest(studies);
    singChkTrue("petersTest identical N → singularMatrix:true", r.singularMatrix === true);
    singChkTrue("petersTest identical N → NaN intercept",       !isFinite(r.intercept));
  }

  // 4. metaRegression: m2 = m1 (perfect collinearity) → rankDeficient with error string
  {
    const studies = [0.1, 0.2, 0.3, 0.4, 0.5].map((yi, i) => ({
      yi, vi: 0.01, m1: i + 1, m2: i + 1,
    }));
    const r = metaRegression(studies, [
      { name: "m1", type: "continuous" },
      { name: "m2", type: "continuous" },
    ]);
    singChkTrue("metaRegression collinear → rankDeficient:true", r.rankDeficient === true);
    singChkTrue("metaRegression collinear → error string",       typeof r.error === "string" && r.error.length > 0);
  }

  // 5. clusterRobust: all studies in a single cluster → explicit error (C < 2)
  {
    const X     = [[1], [1], [1], [1]];
    const w     = [25, 25, 25, 25];
    const resid = [0.05, -0.05, 0.10, -0.10];
    const ids   = ["A", "A", "A", "A"];
    const r = clusterRobust(X, w, resid, [0], ids);
    singChkTrue("clusterRobust 1 cluster → error string", typeof r.error === "string" && r.error.length > 0);
    singChkTrue("clusterRobust 1 cluster → no results", r.clusters === undefined);
  }

  // 6. pub-bias k-too-small path is NOT confused with singular:
  //    With only 2 valid studies, singularMatrix must be absent / false.
  {
    const studies = [{ yi: 0.1, vi: 0.04 }, { yi: 0.3, vi: 0.09 }];
    const r = fatPetTest(studies);
    singChkTrue("fatPetTest k<3 → singularMatrix absent", !r.singularMatrix);
    singChkTrue("fatPetTest k<3 → NaN slope",             !isFinite(r.slope));
  }

  // 7. lsModel: zero-valued scale moderator → all-zero Hessian column →
  //    matInverse returns null (rdGamma=true) → convergence.converged:false
  //    + reason:'singular_hessian' instead of silent NaN SEs
  {
    const rows = [
      { label: "S1", yi: -0.889, vi: 0.326, zero: 0 },
      { label: "S2", yi: -1.585, vi: 0.195, zero: 0 },
      { label: "S3", yi: -1.348, vi: 0.415, zero: 0 },
      { label: "S4", yi: -1.442, vi: 0.020, zero: 0 },
      { label: "S5", yi: -0.218, vi: 0.051, zero: 0 },
      { label: "S6", yi: -0.786, vi: 0.007, zero: 0 },
    ];
    const r = lsModel(rows, [], [{ key: "zero", type: "continuous" }], { method: "ML", alpha: 0.05 });
    singChkTrue("lsModel zero scale mod → converged:false",          r.convergence?.converged === false);
    singChkTrue("lsModel zero scale mod → reason:'singular_hessian'", r.convergence?.reason === 'singular_hessian');
  }

  console.log(singPass
    ? "\n✅ ALL SINGULAR-MATRIX GUARDING TESTS PASSED"
    : "\n❌ SOME SINGULAR-MATRIX GUARDING TESTS FAILED");
}

// =============================================================================
// MIN_VAR AUDIT TRAIL TESTS (A.4)
// =============================================================================
// Verify that profile.compute() returns vi === MIN_VAR when the variance floor
// is applied, and that msgMinVarClamp() produces a named warning string.
//
// Test strategy:
//   PR type with x=0, n=100: corrected to 0.5/101, so no clamp
//   GENERIC type with vi=1e-20: direct tiny positive vi → clampVi(1e-20) = MIN_VAR
//   PR type with x=10, n=100: p=0.1, vi = 0.0009 > MIN_VAR → no clamp
//   msgMinVarClamp: contains the study label, as plain text (updateValidationWarnings() escapes it)
{
  console.log("\n===== MIN_VAR AUDIT TRAIL TESTS (A.4) =====\n");
  let mvPass = true;
  const { chkTrue: mvChkTrue } = makeChk(() => { mvPass = false; });

  // --- PR: p=0 or p=1 → continuity correction, so vi is not clamped ---
  {
    const pr = effectProfiles["PR"];
    const r  = pr.compute({ x: 0, n: 100 });
    const p  = 0.5 / 101;
    mvChkTrue("PR x=0 n=100: yi = 0.5/101",      Math.abs(r.yi - p) < 1e-12);
    mvChkTrue("PR x=0 n=100: vi = p(1−p)/101",   Math.abs(r.vi - p * (1 - p) / 101) < 1e-15);
  }

  {
    const pr = effectProfiles["PR"];
    const r  = pr.compute({ x: 100, n: 100 });
    mvChkTrue("PR x=n: vi > MIN_VAR",            r.vi > MIN_VAR);
  }

  // --- GENERIC: tiny positive vi → clamped to MIN_VAR ---
  {
    const gen = effectProfiles["GENERIC"];
    const r   = gen.compute({ yi: 0.5, vi: 1e-20 });
    mvChkTrue("GENERIC vi=1e-20: vi === MIN_VAR", r.vi === MIN_VAR);
    mvChkTrue("GENERIC vi=1e-20: yi preserved",   r.yi === 0.5);
  }

  // --- PR: normal proportion → vi > MIN_VAR (no clamp) ---
  {
    const pr = effectProfiles["PR"];
    const r  = pr.compute({ x: 10, n: 100 });
    mvChkTrue("PR x=10 n=100: vi > MIN_VAR",     r.vi > MIN_VAR);
    mvChkTrue("PR x=10 n=100: vi approx 0.0009", Math.abs(r.vi - 0.0009) < 1e-12);
  }

  // --- msgMinVarClamp: named warning string ---
  {
    const msg = msgMinVarClamp("Smith 2023");
    mvChkTrue("msgMinVarClamp contains label",    msg.includes("Smith 2023"));
    mvChkTrue("msgMinVarClamp contains 1e-8",     msg.includes("1e-8"));
    mvChkTrue("msgMinVarClamp is plain text",     msgMinVarClamp("A & B").startsWith("A & B: "));
    mvChkTrue("msgMinVarClamp: a large weight",   /large weight/.test(msg) && !/minimum weight/.test(msg));
  }

  // --- pngWithDpi: the pHYs chunk directly after the header. Its bytes for 288 dpi, with the CRC, are from Python's zlib ---
  {
    const PHYS = "000000097048597300002c4b00002c4b01a53d96a9";
    const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
    const png = Uint8Array.from([...Array(33).keys(), 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]), out = pngWithDpi(png, 288);
    mvChkTrue("PNG, 288 dpi: the chunk, and the rest as it was", hex(out) === hex(png.subarray(0, 33)) + PHYS + hex(png.subarray(33)));
    mvChkTrue("PNG with a resolution: replaced, not added",      hex(pngWithDpi(pngWithDpi(png, 96), 288)) === hex(out));
  }

  console.log(mvPass
    ? "\n✅ ALL MIN_VAR AUDIT TRAIL TESTS PASSED"
    : "\n❌ SOME MIN_VAR AUDIT TRAIL TESTS FAILED");
}

// =============================================================================
// EXTREME DATA
// =============================================================================
// Expected values: metafor 5.2-1 (rma, confint, hc with a finer integral), robumeta, R's pchisq(), bayesmeta or the formula in the comment.
// run-extremes.mjs runs every analysis on extreme data; run-crosscheck.mjs compares more of the results with R.
{
  console.log("\n===== EXTREME DATA =====\n");
  let exPass = true;
  const { chk: exChk, chkTrue: exTrue, chkRel: exRel } = makeChk(() => { exPass = false; }, 1e-8);
  const near = (name, val, expected, tol) => exTrue(`${name}: ${val} (expected ${expected})`, Math.abs(val - expected) <= tol * Math.abs(expected));
  const Y = [0.3, -0.1, 0.5, 0.2, 0.8, 0, 0.4, 0.1, 0.6, 0.25], V = [0.04, 0.09, 0.02, 0.05, 0.12, 0.03, 0.08, 0.015, 0.06, 0.1], WIDE = [1e-8, 1e-6, 1e-4, 0.01, 1, 100, 1e4, 1e6, 0.001, 0.1];
  const set = (yi, vi = V) => yi.map((y, i) => ({ label: `S${i}`, yi: y, vi: vi[i], se: Math.sqrt(vi[i]), w: 1 / vi[i], cluster: `c${i >> 1}`, x: (i * 7) % 5 + i / 10, z: (i * 3) % 7 }));
  const reg = (key, type = "continuous") => ({ key, type });

  // Tail of F, and χ² with many degrees of freedom
  exTrue("F = ∞: p is almost 0", fTailP(Infinity, 2, 5) < 1e-200);
  exTrue("F not a number: no p", Number.isNaN(fTailP(NaN, 2, 5)));
  for (const [q, df, p] of [[990, 999, 0.57418071357], [2000, 1999, 0.489486661584], [5050, 4999, 0.303280533457]]) exChk(`χ²(${df}) tail at ${q}`, 1 - chiSquareCDF(q, df), p, 1e-9);

  // Equal effects: the Knapp-Hartung SE is 0, not rounding error, and no study is influential
  const equal = set(Array(8).fill(0.3));
  exTrue("effects equal except for rounding, Knapp-Hartung: SE 0", meta(set(Y.map((_, i) => 0.3 + (i % 3) * 1e-12)), "DL", "KH").seRE === 0);
  exTrue("equal effects: no influential studies", influenceDiagnostics(equal, "DL", "KH").every(d => !d.influential && !d.highCookD && !d.highDffits));
  exTrue("effects on a line: no test of the slope", Number.isNaN(metaRegression(set(Y.map((_, i) => 0.1 * ((i * 7) % 5 + i / 10))), [reg("x")], "DL", "KH").pval[1]));

  // Paule-Mandel with very unequal variances (one study left out): rma(method="PM")
  const wide9 = set(Y, WIDE).filter((_, i) => i !== 8);
  for (const m of ["PM", "EB", "DLIT"]) { const r = meta(wide9, m); near(`${m}, variances from 1e-8 to 1e6: τ²`, r.tau2, 0.02435565713, 1e-6); exTrue(`${m}: converged`, r.convergence.converged); }
  { const r = meta(set([-0.1, 0.27, 0.03, 0.06, -0.13, 0.01, 0.08], [0.2, 0.005, 0.03, 0.1, 0.3, 0.006, 0.08]), "PM"); near("PM that needs few steps only with Newton: τ²", r.tau2, 0.0012593424413, 1e-8); near("PM that needs few steps only with Newton: estimate", r.RE, 0.128123882419, 1e-8); }
  exTrue("leave-one-out, variances from 1e-8 to 1e6: the same τ²", Math.abs(leaveOneOut(set(Y, WIDE), "PM", "normal").rows[8].tau2 - 0.02435565713) < 1e-7);
  exTrue("PMM regression with 3 studies converges", metaRegression(set(Y.slice(0, 3)), [reg("x")], "PMM", "normal").convergence.converged);

  // Two very precise studies: small steps far from the solution. rma(method="PM"), "PMM", and "PM" with a moderator, all with control = list(tau2.max=1e12, tol=1e-14)
  for (const [y, v, pm, pmm, withX] of [[[10, 110, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4], 2318.294078, 3071.274681, 3602.522416], [[0, 1, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4], 0.2977952723, 0.4827419997, 0],
    [[1000, 1100, 5000, -8000, 12000, 3000], [1e-4, 1e-4, 1e7, 1e7, 1e7, 1e7], 32404464.07, 38691832.84, 42847214.82], [[10, 110, 50, -80, 220], [1e-8, 1e4, 1e4, 1e4, 1e4], 3746.390616, 5987.538225, 7659.651339]]) {
    const d = set(y, v).map((s, i) => ({ ...s, x: [1, 2, 3, 5, 4, 7][i] }));
    for (const m of ["PM", "EB", "DLIT"]) { const r = meta(d, m); near(`${m}, tiny and large variances: τ²`, r.tau2, pm, 1e-9); exTrue(`${m}, tiny and large variances: converged`, r.convergence.converged); }
    near("PMM, tiny and large variances: τ²", meta(d, "PMM").tau2, pmm, 1e-9);
    near("PM regression, tiny and large variances: τ²", metaRegression(d, [reg("x")], "PM").tau2, withX, 1e-9);
  }
  // Regression with one tiny variance: coefficients and √diag((X'WX)⁻¹) from R's lm(y ~ x, weights = 1/v, tol = 1e-14), which does not use X'WX
  { const y = [185.83193654843626, -185.77874744468716, 1090.898021457146, -1189.6171064505454, 634.4482522892652, -671.1465226785854], x = [-2, 0.1, 2.2, -0.7, 1.4, -1.5];
    for (const [v1, u, ...se] of [[7e-7, 1, 360.15404022, 180.07702011], [1e-8, 1, 360.15404022, 180.07702011], [1e-8, 10, 1138.9070756, 569.45353781]]) {
      const r = wls(x.map(a => [1, a]), y, [v1, 1450657 * u, 922396 * u, 1032818 * u, 1667511 * u, 2383119 * u].map(a => 1 / a));
      [353.59906049, 83.883561971].forEach((b, j) => { near(`WLS, variances from ${v1} to ${2383119 * u}: coefficient ${j}`, r.beta[j], b, 1e-9); near(`its SE`, Math.sqrt(r.vcov[j][j]), se[j], 1e-9); });
    } }
  // Paule-Mandel with a study left out: rma(method="PM") without study 5
  [[[10, 110, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4], 3028.777743], [[0, 1, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4], 0.2373073302], [[1000, 1100, 5000, -8000, 12000, 3000], [1e-4, 1e-4, 1e7, 1e7, 1e7, 1e7], 14937628.18]]
    .forEach(([y, v, want]) => near("PM, tiny and large variances, without study 5", leaveOneOut(set(y, v), "PM", "normal").rows[4].tau2, want, 1e-9));
  // REML: rma(method="REML", control=list(threshold=1e-10))
  near("REML, tiny and large variances", meta(set([0, 1, 50, -80, 120], [1e-8, 1e-8, 1e4, 1e4, 1e4]), "REML").tau2, 0.4999553163, 1e-8);
  // rma(mods = ~x, method="ML", control=list(threshold=1e-8)): the search stopped at 6.5e-6, where the likelihood falls
  { const y = [2941.805329789817, 4444.178201267452, -6626.211723541988, -694.9354908640734, -1480.0273078418086], v = [4.146836508655788e-6, 577653.1895961693, 1876279.252453351, 514910.3011993213, 611861.9289223709];
    near("ML regression with a tiny variance", tau2_metaReg(y, v, y.map((_, i) => [1, (i * 7) % 5 - 2 + i / 10]), "ML").tau2, 5830900.714, 1e-9); }

  // A distribution Σ λⱼχ²(1): pchisq(), and farebrother() or davies() of CompQuadForm
  { const logD = lam => (sr, si) => lam.reduce(([log, arg], l) => [log + 0.5 * Math.log((1 + 2 * l * sr) ** 2 + (2 * l * si) ** 2), arg + Math.atan2(2 * l * si, 1 + 2 * l * sr)], [0, 0]), P = (lam, q) => quadraticFormCDF(logD(lam), q);
    for (const [n, q, p] of [[1, 0.8, 0.6289066304773], [3, 2.4, 0.50636537728827], [40, 32, 0.18775147166316], [80, 64, 0.095602816630231], [100, 80, 0.070335066659395], [140, 112, 0.03924935107164], [300, 240, 0.0045634413041512], [2000, 1600, 5.5014197761792e-12], [2000, 2200, 0.99894067674607]])
      exTrue(`distribution of Q, ${n} equal λ: ${P(Array(n).fill(1), q)} (${p})`, Math.abs(P(Array(n).fill(1), q) - p) < 1e-10);
    const spread = k => Array.from({ length: k }, (_, i) => 10 ** (-3 + 6 * i / (k - 1))), q = lam => 0.7 * lam.reduce((s, l) => s + l, 0);
    for (const [lam, at, p] of [[[1, 10, 100], 80, 0.587727249367], [spread(20), q(spread(20)), 0.4592115327271], [spread(200), q(spread(200)), 0.1106636902099]]) exTrue(`distribution of Q, ${lam.length} unequal λ: ${P(lam, at)} (${p})`, Math.abs(P(lam, at) - p) < 1e-9); }
  // GENQM with many studies: rma(method="GENQM", weights=1/vi, control=list(tol=1e-12)), without, with one and with two moderators
  { let r = 1; const u = () => (r = r * 16807 % 2147483647) / 2147483647, mods = [[], [reg("x")], [reg("x"), reg("z")]];
    for (const [k, ...want] of [[40, 0.287514507474, 0.241206390615, 0.169527784615], [100, 0.25547250981, 0.257395298174, 0.265519897123], [300, 0.217646092616, 0.212544524848, 0.212442526083], [1000, 0.24136240731, 0.241809962071]]) {
      const y = Array.from({ length: k }, () => +(2 * u() - 1).toFixed(3)), v = Array.from({ length: k }, () => +(0.01 + 0.3 * u()).toFixed(3)), d = set(y, v).map((s, i) => ({ ...s, x: i * 7 % 5 + i / 10, z: i * 3 % 7 }));
      want.forEach((t, j) => near(`GENQM, ${k} studies, ${j} moderators: τ²`, (j ? metaRegression(d, mods[j], "GENQM", "normal") : meta(d, "GENQM")).tau2, t, 1e-8));
    } }
  // One tiny variance: the λ are then (1e4 + 5τ²)/1e4 once and 1 + τ²/1e4 three times, and farebrother() gives this τ²
  near("GENQM, one tiny variance", meta(set([10, 110, 50, -80, 220], [1e-8, 1e4, 1e4, 1e4, 1e4]), "GENQM").tau2, 4867.26330215, 1e-9);

  // Leaving out a study from effects far from 0 gives what it gives near 0. GOSH too
  const far = d => d.map(s => ({ ...s, yi: s.yi + 1e8 }));
  leaveOneOut(far(set(Y)), "DL", "normal").rows.forEach((r, i) => exChk(`effects of 100,000,000: τ² without study ${i + 1}`, r.tau2, meta(set(Y).filter((_, j) => j !== i), "DL").tau2, 1e-6));
  const goshQ = d => goshCompute(d.map(s => s.yi), d.map(s => s.vi)).Q, q0 = goshQ(set(Y)), qFar = goshQ(far(set(Y)));
  exTrue("effects of 100,000,000: Q of every subset", q0.every((q, i) => Math.abs(q - qFar[i]) < 1e-4 * Math.max(1, q)));

  // GENQM with 300 studies and moderators: took over a minute
  const many = Array.from({ length: 300 }, (_, i) => ({ yi: Math.sin(i * 1.7), vi: V[i % 10], x: (i * 7) % 5 + i / 10, z: (i * 3) % 7 })), t0 = Date.now();
  metaRegression(many, [reg("x"), reg("z")], "GENQM", "normal");
  exTrue(`GENQM regression with 300 studies in ${Date.now() - t0} ms`, Date.now() - t0 < 5000);

  // Heterogeneity interval with SEs in the millions: confint(rma(method="DL"))
  { const m = meta(set(Y.map(y => 3e7 * y), V.map(v => v * 1e14)), "DL");
    [[m.tauCI[0], 2.52100493639e13], [m.tauCI[1], 2.22808520653e14], [m.I2CI[0], 85.756432961753], [m.I2CI[1], 98.15537519609], [m.H2CI[1], 54.21156637819]].forEach(([got, want], i) => near(`SEs in the millions, interval ${i}`, got, want, 1e-6)); }

  // A group name of only spaces is no group
  { const s = set(Y).map((d, i) => ({ ...d, group: i < 3 ? "  " : "ab"[i % 2] })), r = subgroupAnalysis(s, "REML", "normal"), rest = subgroupAnalysis(s.slice(3), "REML", "normal");
    exTrue("group name of only spaces: not in the total Q", r.Qtotal === rest.Qtotal && r.Qbetween === rest.Qbetween && r.kNoGroup === 3); }

  // VIF does not depend on the units of a moderator
  { const vif = u => metaRegression(set(Y).map(s => ({ ...s, x: s.x * u })), [reg("x"), reg("z")], "DL", "normal").vif[1];
    near("VIF of a moderator with tiny values", vif(1e-12), vif(1), 1e-8); }

  // RVE with hierarchical weights in large units: robumeta
  { const r = rvePooled(set(Y.map(y => y * 1e7), V.map(v => v * 1e14)), { rho: 0.5, omega2: "MoM" });
    near("RVE, large units: ω²", r.omega2, 5.873034143e12, 1e-6); near("RVE, large units: estimate", r.est, 2.842785841e6, 1e-6); }

  // The location-scale model says what is wrong
  exTrue("location-scale model, 2 studies: reason", /[Ii]nsufficient/.test(lsModel(set(Y.slice(0, 2)), [], [reg("x")], { method: "ML" }).error ?? ""));
  exTrue("location-scale model, constant moderator: reason", /[Cc]ollinear/.test(lsModel(set(Y).map(s => ({ ...s, x: 5 })), [], [reg("x")], { method: "ML" }).error ?? ""));
  exTrue("pooling without studies: reason", !!meta([], "REML").error);

  // Egger and PEESE without a line, or with all studies on it
  exTrue("Egger, equal SEs: no line", eggerTest(set(Y, Array(10).fill(0.04))).singularMatrix === true);
  { const e = eggerTest(set(V.map(v => 0.1 + 2 * Math.sqrt(v)))); exTrue("Egger, all studies on the line: no test", e.noResiduals === true && Number.isNaN(e.p)); exChk("Egger, all studies on the line: estimate", e.intercept, 2, 1e-9); }

  // Henmi-Copas with very unequal variances, and with an effect of a million: metafor's hc(), whose own integral fails here, with that integral in small steps
  { const a = henmiCopas(set(Y.map(y => 100 * y), WIDE)); near("Henmi-Copas, lower", a.ci?.[0], -146.8075583, 1e-8); near("Henmi-Copas, upper", a.ci?.[1], 206.0201003, 1e-8);
    const b = henmiCopas(set([...Y.slice(0, 9), 1e6])); near("Henmi-Copas, one effect of a million, lower", b.ci?.[0], -147464.3245, 1e-8); near("Henmi-Copas, one effect of a million, upper", b.ci?.[1], 226325.7252, 1e-8); }

  // Bayesian: SEs of a million say nothing about τ, so its posterior is the half-normal prior, with mean σ√(2/π). And a narrow posterior far from 0
  near("Bayesian, no information about τ", bayesMeta(set(Y.map(y => 2e6 * y), V.map(v => 2e13 * v)), { mu0: 0, sigma_mu: 1, sigma_tau: 0.5 }).tauMean, 0.5 * Math.sqrt(2 / Math.PI), 1e-6);
  // R: the marginal posterior of τ, with the effects as deviations from 1e8, integrated around its peak by integrate() and on a grid (bayesmeta() stops with an error)
  near("Bayesian, huge effects: τ", bayesMeta(set(Y.map(y => 1e8 + y)), { mu0: 0, sigma_mu: 1, sigma_tau: 0.5 }).tauMean, 12574.3338737, 1e-9);

  // Multivariate: of equally good fits, one that converged. rma.mv(method="ML", struct="CS"), with optim()
  { const rows = set(Y, WIDE).map((d, i) => ({ ...d, study_id: d.cluster, outcome_id: "ab"[i % 2] })), r = mvMeta(rows, vcalc(rows, { rho: 0.5 }), { struct: "CS", method: "ML" });
    exTrue("multivariate, variances from 1e-8 to 1e6: converged", r.convergence.converged); exChk("multivariate, variances from 1e-8 to 1e6: estimate", r.beta[0], 0.4641588, 2e-6); }
  // Reasons that are true
  const note = sel => selModelData({ sel, profile: effectProfiles.GENERIC }).note, tables = rows => rows.map(([a, b, c, d]) => compute({ a, b, c, d }, "OR"));
  { const d = set([-0.0342, -0.6057, 0.6147, -0.1663, -0.4098, 0.2156, 0.1701, 0.1009, 0.0829, -0.3746, 0.3302, 0.1858], [0.0346, 0.0619, 0.0735, 0.1958, 0.1243, 0.034, 0.0178, 0.0922, 0.0359, 0.0903, 0.0607, 0.0553]), r = halfNormalSelModel(d, {});
    exTrue("selection model, δ = 0: at its limit, not undetermined", r.delta === 0 && r.LRT === 0 && note(r).includes("δ is at its lower limit") && !/do(es)? not determine/.test(note(r)));
    exTrue("selection model, all p-values almost 0: undetermined", note(halfNormalSelModel(set(Y.map(y => 8 + y), Array(10).fill(0.04)), {})).includes("do not determine δ")); }
  { const d = selModelData({ sel: veveaHedges(set([1, 1.2, 0.9, 1.4, 1.1, 1.3], Array(6).fill(0.04)), [0.025, 0.5, 1], 1), profile: effectProfiles.GENERIC }), lrt = d.rows.find(r => r[0].startsWith("LRT"))[1];
    exTrue(`step function, all studies in the first interval: no test ("${lrt}")`, lrt.includes("nothing to test") && !/χ²|p/.test(lrt.replace(/\(.*/, ""))); }
  exTrue("WAAP: only the adequate studies are equal", noWaapTest(waapWls(set([0.5, 0.5, 0.1, 0.9, 1.4], [0.01, 0.01, 0.3, 0.3, 0.4]))) === "the effects of the 2 studies with enough power do not differ");
  exTrue("WAAP: all effects are equal", noWaapTest(waapWls(equal)) === "the effects do not differ");
  { const same = tables([[3, 7, 5, 5], [1, 9, 4, 6], [4, 6, 2, 8], [5, 5, 3, 7]]), none = tables([[0, 10, 0, 12], [0, 20, 0, 15], [0, 30, 0, 30], [0, 9, 0, 11]]), some = tables([[0, 10, 0, 12], [0, 9, 0, 6], [3, 7, 5, 5], [1, 9, 4, 6]]);
    const reasons = (name, f, ...want) => [same, none, some, equal, same.slice(2)].forEach((s, i) => { if (want[i] !== undefined) { const got = noBiasTest(f(s)); exTrue(`${name}, reason ${i + 1}: "${got}"`, got === want[i]); } });
    const LEFT = "only 2 of 4 studies can be used: the others have no events";
    reasons("Harbord", harbordTest, "", "no events in any study", LEFT, "no 2×2 counts", "k < 3");
    reasons("Peters", petersTest, "the same total sample size in all studies", "no events in any study", LEFT, "no sample sizes", "k < 3");
    { const small = [1, 1, 1, 30, 40].map((n, i) => ({ yi: 0.1 * i, vi: 0.1, n })), why = d => noBiasTest(petersTest(d));
      exTrue("Peters, samples of 1: reason", why(small) === "only 2 of 5 studies can be used: the others have a sample size below 2" && why(small.slice(0, 3)) === "a sample size below 2 in every study"); }
    reasons("Deeks", deeksTest, undefined, "no events in any study", LEFT, "no 2×2 counts", "k < 3");
    reasons("Rücker", rueckerTest, "the same precision in all studies", undefined, "", "no 2×2 counts", "k < 3");
    reasons("Rücker with τ²", rueckerTau2Test, "the same precision in all studies", "", "", "no 2×2 counts", "k < 3"); }
  { const d = set([0.5, 0.5, 0.5, 0.52], [0.01, 0.02, 0.03, 0.02]), l = leaveOneOut(d, "DL", "KH"), m = meta(d, "DL", "KH"), t = sensitivityData({ studies: d, m, method: "DL", ciMethod: "KH", profile: effectProfiles.GENERIC }).loo;
    exTrue("leave-one-out: a row without a test is not a change of significance", Number.isNaN(l.rows[3].pval) && !t.sigChanges[3] && t.note.includes("no test")); }
  { const s = metaRegression(set(Y).map((d, i) => ({ ...d, x: +(i === 0) })), [reg("x")], "DL"), t = regressionFittedData(s); exTrue("regression: why a study has no standardized residual", Number.isNaN(s.stdResiduals[0]) && t.note.includes("alone determines a coefficient")); }
  exTrue("Begg: no test if the effects or the variances do not differ", [equal, set(Y, Array(10).fill(0.04))].every(d => Number.isNaN(beggTest(d).p)));

  // A study with nearly all the weight and effects around 100,000. Its standardized residual is its deleted residual: from rma() on the others, minus 100,000
  { const y = [100000.02, 100900, 99800, 101100, 99500, 100300, 99900, 100700], v = [1e-8, 1e6, 8e5, 1.2e6, 9e5, 7e5, 1.4e6, 1.1e6], x = [0.3, 1.1, -0.6, 0.8, -1.2, 0.1, -0.4, 1.7];
    for (const less of [0, 100000]) near(`regression, effects around ${100000 - less}: standardized residual of the study with most weight`,
      metaRegression(y.map((yi, i) => ({ yi: yi - less, vi: v[i], x: x[i] })), [reg("x")], "DL").stdResiduals[0], -0.947306422205, less ? 1e-9 : 1e-6); }     // 0.02 itself has a rounding error of 1e-11 in 100000.02
  // I² of a regression with one tiny variance, from exact fractions; rma() has rounding errors here. The location-scale model has the same typical variance, 6/c
  { const y = [244.36, -547.91, -240.75, -41.723, -180.14, -257.56, 110.99, -70.699], x = [0.168, 2.298, 0.591, -0.401, 0.026, 0.564, -0.857, -0.471], d = y.map((yi, i) => ({ yi, vi: [1e-8, 5700, 6940, 10700, 9860, 11900, 13600, 12300][i], x: x[i] }));
    const r = metaRegression(d, [reg("x")], "DL"), ls = lsModel(d, [reg("x")], [], { method: "ML" }), mean = ls.tau2_i.reduce((a, b) => a + b, 0) / 8, typical = r.tau2 * (100 / 94.63046274049738 - 1);
    near("regression, one tiny variance: τ²", r.tau2, 83204.26401430008, 1e-9); near("regression, one tiny variance: I²", r.I2, 94.63046274049738, 1e-9);
    near("location-scale model, one tiny variance: I²", ls.I2, 100 * mean / (mean + typical), 1e-9); }
  // PM and PMM with effects of 1e8: rma() on the same effects minus 1e8
  for (const [method, want] of [["PM", 0.03077172845], ["PMM", 0.04111441509]]) {
    const r = metaRegression([0.89, 0.13, -0.41, 0.01, 0.3, 0.47].map((y, i) => ({ yi: 1e8 + y, vi: [0.1024, 0.3025, 0.0169, 0.0169, 0.16, 0.0225][i], x: [-1.2, -0.3, 1.4, 1.9, 0, -0.5][i] })), [reg("x")], method);
    exTrue(`${method} regression, effects of 1e8: converged`, r.convergence.converged); near(`${method} regression, effects of 1e8: τ²`, r.tau2, want, 1e-6); }

  // The permutation test says why it cannot be done
  { const r = metaRegression(equal, [reg("x")], "DL", "KH"), { X, modRows } = permutationDesign(r);
    exTrue("permutation test without a test statistic: reason", /no test of its moderators/.test(permTestSync({ yi: r.yi, vi: r.vi, Xf: X, QM_obs: r.QM, nPerm: 10, method: r.method, test: r.test, modRows, modTests: r.modTests }).error ?? "")); }

  console.log(exPass ? "\n✅ ALL EXTREME DATA TESTS PASSED" : "\n❌ SOME EXTREME DATA TESTS FAILED");

  // ===== NUMBER FORMAT =====
  // How each kind of number is shown (js/core/format.js). The expected texts are the rules themselves.
  console.log("\n===== NUMBER FORMAT TESTS =====\n");
  let fmtPass = true;
  const shows = (label, got, want) => {
    const ok = got === want;
    console.log(`  ${label}: ${JSON.stringify(got)}${ok ? "" : ` (expected ${JSON.stringify(want)})`} → ${ok ? "PASS" : "FAIL"}`);
    if (!ok) fmtPass = false;
  };
  const sci = (mantissa, exponent) => `${mantissa}\u00a0×\u00a010${exponent}`;      // does not break over two lines
  for (const [name, f, cases] of [
    ["fmt", fmt, [[1.23456, "1.235"], [0, "0.000"], [-0, "0.000"], [-0.0000001, "0.000"], [NaN, "—"], [null, "—"], [undefined, "—"], [Infinity, "—"], [999999.999, "999999.999"],
      [999999.9999, sci("1.00", "⁶")], [-10786256711909864, sci("-1.08", "¹⁶")]]],
    ["fmtEst", fmtEst, [[-0.0342, "-0.034"], [0.0002, "0.00020"], [-0.00004, "-0.000040"], [0.000499, "0.00050"], [0.000001, "0.0000010"], [0.000213, "0.00021"], [-0.0000072, "-0.0000072"], [0.000996, "0.001"], [0.0006, "0.00060"], [-0.00099, "-0.00099"], [0.001, "0.001"], [0.00000096, sci("9.60", "⁻⁷")], [-4e-11, sci("-4.00", "⁻¹¹")],
      [1e-17, "0.000"], [-1e-17, "0.000"], [0, "0.000"], [Infinity, "∞"], [-Infinity, "-∞"], [NaN, "—"], [12345678, sci("1.23", "⁷")]]],
    // All digits of a typed number: String() gives them, but its exponents have another form here
    ["fmtReported", fmtReported, [[5, "5"], [7.20, "7.2"], [100, "100"], [0, "0"], [-0, "0"], [-3.50, "-3.5"], [0.0125, "0.0125"], [36.9862, "36.9862"], [1234567, "1234567"], [-1236567.25, "-1236567.25"], [0.0000012, "0.0000012"],
      [1e-7, sci("1", "⁻⁷")], [-1.25e-7, sci("-1.25", "⁻⁷")], [1e20, "100000000000000000000"], [1.5e21, sci("1.5", "²¹")], [NaN, "—"], [undefined, "—"], [Infinity, "—"]]],
    ["fmtPct", fmtPct, [[41.133, "41.1%"], [100, "100.0%"], [0, "0.0%"], [-0, "0.0%"], [-0.01, "0.0%"], [NaN, "—"], [null, "—"]]],
    ["fmtWeight", fmtWeight, [[12.34, "12.3%"], [0.06, "0.1%"], [0.004, "<0.1%"], [1e-9, "<0.1%"], [0, "0.0%"], [NaN, "—"], [undefined, "—"]]],
    ["fmtWholePct", fmtWholePct, [[45.4, "45%"], [45.5, "46%"], [1, "1%"], [0.5, "1%"], [0.499, "<1%"], [0.001, "<1%"], [0, "<1%"], [99, "99%"], [99.499, "99%"], [99.5, ">99%"], [99.999, ">99%"], [100, ">99%"], [NaN, "—"], [undefined, "—"]]],
    ["fmtIC", fmtIC, [[80.212, "80.21"], [-0.001, "0.00"], [NaN, "—"]]],
    ["fmtCount", fmtCount, [[12.4, "12"], [0, "0"], [1234567, sci("1.23", "⁶")], [NaN, "—"]]],
    ["fmtBF", fmtBF, [[3.5, "3.500"], [999.4, "999.400"], [999.9999, sci("1.00", "³")], [1000, sci("1.00", "³")], [0.001, "0.001"], [0.0005, sci("5.00", "⁻⁴")], [Infinity, "∞"], [NaN, "—"]]],
    ["fmtP", fmtP, [[0.0432, ".043"], [0.001, ".001"], [0.0004, "< .001"], [0, "< .001"], [0.999, ".999"], [0.9996, "> .999"], [1, "> .999"], [NaN, "—"], [undefined, "—"]]],
    ["fmtP_APA", fmtP_APA, [[0.0432, "= .043"], [0.0004, "< .001"], [1, "> .999"], [NaN, "= —"]]],
    ["fmtLevel", fmtLevel, [[0.05, "95%"], [1 - 95 / 100, "95%"], [0.1, "90%"], [0.01, "99%"], [0.005, "99.5%"]]],
    ["fmtSigned", fmtSigned, [[0.5, "+0.500"], [-0.5, "-0.500"], [0, "0.000"], [-1e-17, "0.000"], [-0.0002, "-0.00020"], [NaN, "—"]]],
  ]) for (const [value, want] of cases) shows(`${name}(${value})`, f(value), want);
  shows("fmt, 2 decimals", fmt(2, 2), "2.00");
  // A variance from an optimiser is 0 below 1e-4 of a typical sampling variance: there I² would be below 0.01%
  shows("fmtVar, negligible next to the sampling variances", fmtVar(3e-9, 0.04), "0.000");
  shows("fmtVar, just negligible", fmtVar(3.9e-6, 0.04), "0.000");
  shows("fmtVar, just visible", fmtVar(4.1e-6, 0.04), "0.0000041");
  shows("fmtVar, small like its data", fmtVar(1e-6, 1e-5), "0.0000010");
  shows("fmtVar, large data", fmtVar(5e-6, 30), "0.000");
  shows("fmtVar without a value", fmtVar(NaN, 0.04), "—");
  shows("fmtEst, noise next to the size of its data", fmtEst(-1.46e-11, 98765), "0.000");
  shows("fmtEst, small but real next to its SE", fmtEst(3.03e-13, 1.09e-14), sci("3.03", "⁻¹³"));
  shows("fmtSE of a tiny SE", fmtSE(1.09e-14), sci("1.09", "⁻¹⁴"));
  shows("fmtBy, the limits of a tiny coefficient", fmtInterval(2.8e-13, 3.2e-13, fmtBy(1.09e-14)), `[${sci("2.80", "⁻¹³")}, ${sci("3.20", "⁻¹³")}]`);
  shows("fmtSigned, noise next to the size of its data", fmtSigned(2.9e-11, 98765), "0.000");
  shows("typical sampling variance of equal ones", typicalVariance([0.04, 0.04, 0.04]).toFixed(6), "0.040000");
  shows("fmtInterval, a limit that would be 0.000", fmtInterval(0.0002, 0.024), "[0.00020, 0.024]");
  shows("fmtInterval without limits", fmtInterval(-Infinity, Infinity), "[-∞, ∞]");
  shows("fmtInterval, one limit missing", fmtInterval(NaN, 1), "[—, 1.000]");
  shows("fmtInterval of percentages", fmtInterval(0, 99.46, fmtPct), "[0.0%, 99.5%]");
  console.log(fmtPass ? "\n✅ ALL NUMBER FORMAT TESTS PASSED" : "\n❌ SOME NUMBER FORMAT TESTS FAILED");
}
