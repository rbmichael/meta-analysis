# Contributing to FOSMA

Bug reports, cross-validation discrepancies, and pull requests are welcome.

---

## Dev setup

The app has no build step. Clone the repo and start a local server:

```bash
git clone https://github.com/rbmichael/meta-analysis.git
cd meta-analysis
python -m http.server 8080
# open http://localhost:8080
```

Node.js alternative: `npx serve .`

> Browsers block ES module imports over `file://`, so opening `index.html` directly will not work — a local server is required.

---

## Running the tests

Install dev dependencies once (jsdom + d3, used by the plot smoke tests):

```bash
npm ci
```

Run the full test suite:

```bash
node scripts/run_tests.mjs
```

This runs the benchmark and unit tests, export and plot tests, comparisons with metafor and published results, the tests of the page, and a check that the offline version can be built. Must exit 0 before any commit that touches computation files.

After a change to a calculation, also check on random data that the results change as they should when the data do (other order, units, sign, reference category, confidence level):

```bash
for s in 1 2 3 4 5 6; do node js/tests/harness/run-relations.mjs 12 $s & done; wait   # 12 datasets of each kind per seed, about 1 min; without arguments: the small set of the test suite
```

Check the app in a real browser, after a change to the page, the styles, the plots or the workers:

```bash
npm run test:browser                               # all checks in Edge or Chrome, about 1 min
npm run test:firefox                               # the same in Firefox, about 1 min
node scripts/browser_checks.mjs layout --shots=DIR # one part, with screenshots of what fails
```

This needs Node 22 or later, an installed Edge or Chrome (or `FOSMA_BROWSER=<path>`), for the second Firefox (or `FOSMA_FIREFOX=<path>`), and a network connection. It starts headless browsers with temporary profiles, saves nothing to Downloads, and is not part of the test suite or CI. Two checks are not possible in Firefox: the names for screen readers, and the box that is shown while the page calculates. A script of your own that starts Edge or Chrome on Windows must take over `NO_LOGON_CHECK` and `LOCAL_STATE` from `scripts/browser_checks.mjs`: otherwise every start counts as a wrong Windows password, and ten lock you out.

Run the benchmark diff against R ground truth:

```bash
node scripts/diff_benchmarks.mjs
```

Exit 0 means all `benchmark_reference.json` blocks match `js/tests/benchmarks.js` within documented tolerances. MISMATCH lines are explained in `docs/benchmark-data.md`.

---

## Regenerating benchmark_reference.json

R with `metafor` ≥ 5.0-1 and the other packages listed at the top of `scripts/generate.R` are required:

```bash
Rscript scripts/generate.R
```

Regenerate whenever you change a computation file (`js/core/profiles.js`, `js/stats/tau2.js`, `js/stats/analysis.js`, `js/core/linalg.js`, `js/stats/binary.js`, `js/stats/robust.js`, or related). Commit `benchmark_reference.json` and `js/tests/benchmarks.js` together.

---

## Cross-validation scripts

`comparisons/scripts/` contains six R scripts covering all major analysis paths. Run them to spot-check a new effect type, CI method, or analysis path against metafor:

```bash
Rscript comparisons/scripts/compare.R
Rscript comparisons/scripts/compare_regression.R
# etc.
```

See `comparisons/scripts/README.md` for the full coverage table.

---

## Releasing

Releases are automatic. In one commit on `main`:

1. Set the new version in `package.json`, `CITATION.cff` (and `date-released`), `README.md` and `index.html`.
2. Add a `## [x.y.z] — YYYY-MM-DD` section to `CHANGELOG.md`. It becomes the release notes.

On push, `.github/workflows/release.yml` runs the tests, tags the commit, builds the offline zip and publishes the release as Latest. It stops if a version reference or the changelog section is missing. Zenodo then archives the release under a new, permanent DOI.

---

## Adding a new effect type

1. Add an entry to `js/core/profiles.js` (`compute`, `validate`, `transform`, `inputs`, `exampleData`).
2. Add a named block to `scripts/generate.R` and regenerate `benchmark_reference.json`.
3. Add a corresponding entry to `js/tests/benchmarks.js` with an `rBlock` field matching the R block ID.
4. Run `node scripts/diff_benchmarks.mjs` — review any MISMATCH lines.
5. Run `node scripts/run_tests.mjs` — must exit 0.
6. Update `js/ui/guide.js`, `index.html#aboutSection`, and `README.md` per the conventions in `CLAUDE.md`.

---

## Reporting a computational discrepancy

If a result from FOSMA differs from metafor or another reference implementation, please open an issue with:

- Effect type and τ² estimator used.
- The dataset (or a minimal reproducible example).
- The FOSMA output and the reference output side by side.
- The R code that produces the reference value (ideally a `metafor::rma(...)` call).

Known divergences are documented in `docs/benchmark-data.md`. Check there first — some differences are intentional formula choices, not bugs. The papers behind the formulas are listed with DOIs in `docs/references/README.md`; the files themselves are not in the repository.

---

## Code style

- No build step, no transpilation — plain ES2020 modules.
- No comments explaining *what* the code does; only add one when the *why* is non-obvious.
- No new dependencies in `index.html` without discussion; the no-CDN offline build must remain viable.
