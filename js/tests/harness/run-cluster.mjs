// =============================================================================
// run-cluster.mjs — effects in clusters: the app against metafor's robust() and robumeta
//
//   node js/tests/harness/run-cluster.mjs               (under 1 s, also part of run_tests.mjs)
//
// Reference values: js/tests/crosscheck_cluster.json, written by scripts/crosscheck_cluster.R. What its fields mean is in its `about`.
// =============================================================================
import { readFileSync } from "node:fs";
import { rvePooled } from "../../stats/analysis.js";

const { datasets, skipped } = JSON.parse(readFileSync(new URL("../crosscheck_cluster.json", import.meta.url), "utf8"));
let checks = 0, failed = 0;
function compare(where, got, want, tol = 1e-6) {                             // relative; absolute for values below 1e-3
  if (want === null) return;
  checks++;
  if (Math.abs(got - want) <= tol * Math.max(Math.abs(want), 1e-3)) return;
  failed++;
  console.log(`❌ ${where}: app ${got}, R ${want}`);
}
const studiesOf = d => d.data.yi.map((yi, i) => {
  const vi = d.data.vi[i], mods = {};
  for (const name of ["x", "z", "g", "gb", "gc"]) if (d.data[name]) mods[name] = d.data[name][i];
  return { yi, vi, se: Math.sqrt(vi), w: 1 / vi, cluster: String(d.data.cluster[i]), mods };
});

// ---- RVE: τ², ω², estimates and the SEs of robu(small = FALSE) ----
for (const d of datasets) {
  const studies = studiesOf(d);
  for (const c of d.cases.filter(c => c.analysis === "rve")) {
    const where = `${d.name}, ${c.label}`, r = rvePooled(studies, { moderators: c.moderators, ...(c.weights === "HIER" ? { omega2: "MoM" } : { rho: c.rho }) });
    compare(`${where}, τ²`, r.tau2, c.tau2);
    if (c.weights === "HIER") compare(`${where}, ω²`, r.omega2, c.omega2);
    c.colNames.forEach((name, j) => {
      compare(`${where}, ${name}`, r.coefs?.[j].est, c.CR1.est[j]);
      if (!c.undetermined.includes(name)) for (const f of ["se", "p"]) compare(`${where}, ${f} of ${name}`, r.coefs?.[j][f], c.CR1[f][j]);
    });
  }
}

// ---- With one effect per cluster only τ² + ω² can be estimated: HIER is then the same as CORR, also where robu() stops ----
for (const d of datasets.filter(d => new Set(d.data.cluster).size === d.data.cluster.length)) {
  const studies = studiesOf(d);
  for (const moderators of [[], ["x"]]) {
    const where = `${d.name}, one effect per cluster, ${moderators[0] ?? "pooled"}`, hier = rvePooled(studies, { moderators, omega2: "MoM" }), corr = rvePooled(studies, { moderators });
    compare(`${where}, τ²`, hier.tau2, corr.tau2);
    compare(`${where}, ω²`, hier.omega2, 0);
    corr.coefs.forEach((c, j) => { compare(`${where}, ${c.name}`, hier.coefs[j].est, c.est); compare(`${where}, SE of ${c.name}`, hier.coefs[j].se, c.se); });
  }
}
if (!skipped.some(s => s.dataset === "bcg")) { failed++; console.log("❌ bcg is no longer among the cases where robu() stops"); }

console.log(failed ? `→ FAIL: ${failed} of ${checks} comparisons for effects in clusters differ` : `✅ Effects in clusters: ${checks} comparisons with metafor and robumeta agree`);
process.exit(failed ? 1 : 0);
