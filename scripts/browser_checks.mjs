// =============================================================================
// browser_checks.mjs — checks the app in a real browser, for what jsdom cannot see
//
//   node scripts/browser_checks.mjs                     all checks (npm run test:browser)
//   node scripts/browser_checks.mjs [name ...]          only these checks or parts
//   node scripts/browser_checks.mjs --list              the names of the parts and of their checks
//   node scripts/browser_checks.mjs --shots=DIR [...]   save a screenshot in DIR when a check fails
//
// Needs Node 22 or later (for its WebSocket), Edge or Chrome, and the network (the page takes d3 and JSZip from a CDN). The browser is looked
// for in the usual places; FOSMA_BROWSER=<path to the program> overrides that. No dependency: the DevTools protocol is spoken directly.
//
// Each part runs in a headless browser of its own with a temporary profile, and the parts run side by side. Downloads are blocked, and the
// browsers and profiles are removed at the end, also after an error, a time-out or Ctrl+C. Exit code 1 if a check fails, 130 if stopped.
// Not part of run_tests.mjs or CI.
//
// A new check is a function that drives a Page and reports with t.fail(check, message, page); add it to PARTS, below.
// =============================================================================
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { effectProfiles } from "../js/core/profiles.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PART_TIMEOUT = 150_000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The value of the promise, or an error after ms. The timer is cleared, or it would keep Node running after the checks have ended.
function within(promise, ms, message) {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
}

// ── Clean-up ─────────────────────────────────────────────────────────────────
// Synchronous functions, run on every way out. Each removes itself when it has done its work.
const cleanups = new Set();
let stopping = false;
const cleanUp = () => { for (const f of [...cleanups]) f(); };
process.on("exit", cleanUp);
const browsers = new Set();
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(signal, async () => {
  if (stopping) process.exit(130);                                       // the second time: at once
  stopping = true;
  console.error(`\n${signal}: closing the browsers`);
  await Promise.allSettled([...browsers].map(b => b.close()));
  process.exit(130);
});

// Only a process that this script started, and its children. Never by the name of the program: the user's browser may be open.
function killTree(child) {
  if (!child.pid) return;
  if (process.platform !== "win32") { try { process.kill(-child.pid, "SIGKILL"); } catch { /* the group has ended */ } return; }
  if (child.exitCode !== null || child.signalCode !== null) return;       // gone: its id may be another process's by now
  spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
}
// Windows keeps files locked for a moment after a process has ended: try for 5 s. (The retries of rmSync do not cover this.)
function removeDir(dir) {
  for (let i = 0; ; i++) {
    try { rmSync(dir, { recursive: true, force: true }); return true; }
    catch (e) {
      if (i === 50) { console.error(`could not delete ${dir}: ${e.message}`); process.exitCode = 1; return false; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);   // a pause that also works while Node is exiting
    }
  }
}

// ── Static server ────────────────────────────────────────────────────────────
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png" };
function serve(root) {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      if (path === "/favicon.ico") return void res.writeHead(204).end(); // the app has none; a 404 would be a console error
      const file = resolve(root, "." + (path.endsWith("/") ? `${path}index.html` : path));
      if (!file.startsWith(root + sep)) return void res.writeHead(403).end();
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": `${MIME[extname(file)] ?? "application/octet-stream"}; charset=utf-8`, "Cache-Control": "no-store" }).end(body);
    } catch { res.writeHead(404).end("not found"); }
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r(server)));
}

// ── Browser ──────────────────────────────────────────────────────────────────
function findBrowser() {
  const given = process.env.FOSMA_BROWSER;
  if (given) {
    if (existsSync(given)) return given;
    throw new Error(`FOSMA_BROWSER is ${given}, which does not exist`);
  }
  let places;
  if (process.platform === "win32") {
    places = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
      .flatMap(base => [join(base, "Microsoft/Edge/Application/msedge.exe"), join(base, "Google/Chrome/Application/chrome.exe")]);
  } else if (process.platform === "darwin") {
    places = ["", homedir()].flatMap(base => ["Microsoft Edge", "Google Chrome", "Chromium"].map(n => `${base}/Applications/${n}.app/Contents/MacOS/${n}`));
  } else {
    const names = ["microsoft-edge", "microsoft-edge-stable", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
    places = [...(process.env.PATH ?? "").split(delimiter), "/snap/bin"].flatMap(dir => names.map(n => join(dir, n)));
  }
  const found = places.find(existsSync);
  if (!found) throw new Error("no Edge or Chrome found; set FOSMA_BROWSER to the path of the program");
  return found;
}

// Since version 153, Chromium (also Edge and Chrome) checks at its first start with a new profile whether the Windows password is blank, by
// logging on with an empty one. Windows counts that as a wrong password, and 10 of those in 10 minutes lock the user out of the computer:
// https://issues.chromium.org/issues/562403601. Two things prevent it, each enough by itself: the features that ask for the check are off,
// and the profile already has the answer. (The number must be a string, or Chromium ignores it.) Keep both.
const NO_LOGON_CHECK = "--disable-features=AutofillAiWalletPrivatePasses,AutofillAmbientAutofill";
const LOCAL_STATE = JSON.stringify({ password_manager: { os_password_blank: false, os_password_last_changed: "9223372036854775807" } });

// One headless browser with a temporary profile, and the DevTools connection to it
class Browser {
  static async launch(exe) {
    if (stopping) throw new Error("stopped");
    const b = new Browser();
    const profile = mkdtempSync(join(tmpdir(), "fosma-browser-"));
    writeFileSync(join(profile, "Local State"), LOCAL_STATE);
    b.child = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
      "--disable-extensions", "--disable-sync", "--disable-background-networking", "--disable-component-update", "--mute-audio", NO_LOGON_CHECK,
      ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "about:blank"], { stdio: "ignore", detached: process.platform !== "win32" });
    b.destroy = () => { killTree(b.child); if (removeDir(profile)) cleanups.delete(b.destroy); };
    cleanups.add(b.destroy);
    browsers.add(b);
    let failed = null;
    b.exited = new Promise(r => { b.child.once("exit", r); b.child.once("error", e => { failed = e; r(); }); });
    try {
      // The browser writes its port and the path of its socket here
      const portFile = join(profile, "DevToolsActivePort");
      for (let i = 0; ; i++) {
        const [port, path] = existsSync(portFile) ? readFileSync(portFile, "utf8").split("\n") : [];
        if (path) { await b.connect(`ws://127.0.0.1:${port}${path.trim()}`); break; }
        if (failed || b.child.exitCode !== null) throw new Error(`the browser ${exe} did not start (${failed?.message ?? `exit code ${b.child.exitCode}`})`);
        if (i > 300) throw new Error(`the browser ${exe} did not open its DevTools port in 30 s`);
        await sleep(100);
      }
      await b.send("Browser.setDownloadBehavior", { behavior: "deny" });
    } catch (e) { await b.close(); throw e; }
    return b;
  }
  pending = new Map(); sessions = new Map(); nextId = 0;
  async connect(url) {
    this.ws = new WebSocket(url);
    await new Promise((ok, no) => { this.ws.onopen = ok; this.ws.onerror = () => no(new Error("no connection to the browser")); });
    this.ws.onmessage = ({ data }) => {
      const { id, result, error, method, params, sessionId } = JSON.parse(data);
      if (id === undefined) return void this.sessions.get(sessionId)?.(method, params);
      const call = this.pending.get(id);
      this.pending.delete(id);
      if (error) call?.no(new Error(`${call.method}: ${error.message}`)); else call?.ok(result);
    };
    this.ws.onclose = () => { for (const call of this.pending.values()) call.no(new Error("the browser is gone")); this.pending.clear(); };
  }
  send(method, params = {}, sessionId, ms = 30_000) {
    if (this.ws?.readyState !== WebSocket.OPEN) return Promise.reject(new Error("the browser is gone"));
    const id = ++this.nextId;
    return new Promise((ok, no) => {
      const timer = setTimeout(() => { this.pending.delete(id); no(new Error(`${method}: no answer in ${ms / 1000} s (is the page blocked?)`)); }, ms);
      this.pending.set(id, { method, ok: v => { clearTimeout(timer); ok(v); }, no: e => { clearTimeout(timer); no(e); } });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  async close() {
    this.closing ??= (async () => {
      try { await this.send("Browser.close", {}, undefined, 3000); } catch { /* it may close before it answers */ }
      await within(this.exited, 5000, "the browser did not close").catch(() => { /* destroy() kills it */ });
      this.ws?.close();
      this.destroy();
      browsers.delete(this);
    })();
    return this.closing;
  }
}

// ── Page ─────────────────────────────────────────────────────────────────────
// Runs before the scripts of the page: a record of the workers that the page starts and of what they send back
const NO_TOUR = `localStorage.setItem("fosma-onboarding-seen", "1");`;       // left out for a first visit
const BEFORE_LOAD = `
  window.__workers = [];
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      const record = { url: String(url), messages: [], error: null };
      window.__workers.push(record);
      this.addEventListener("message", e => record.messages.push(e.data?.type));
      this.addEventListener("error", e => { record.error = e.message || "it did not load"; });
    }
  };
`;
const KEYS = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, Delete: 46, " ": 32, PageUp: 33, PageDown: 34, End: 35, Home: 36,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

class Page {
  errors = [];                                                           // console errors and uncaught exceptions, from before the page loads
  asked = 0;                                                             // how often the browser asked whether to leave the page
  requests = [];                                                         // every address that the page asked for

  // A tab in a new browser context, so with empty storage. With `context` of another page, a second tab beside it
  static async open(browser, url, { width = 1366, height = 900, scheme = "light", firstVisit = false, before = "", context } = {}) {
    const p = new Page();
    p.browser = browser;
    const browserContextId = context ?? (await browser.send("Target.createBrowserContext", { disposeOnDetach: true })).browserContextId;
    p.context = browserContextId;
    await browser.send("Browser.setDownloadBehavior", { behavior: "deny", browserContextId });
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
    p.target = targetId;
    p.session = (await browser.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    let loaded;
    const load = new Promise(r => { loaded = r; });
    browser.sessions.set(p.session, (method, params) => { if (method === "Page.loadEventFired") { loaded(); p.onLoad?.(); } else p.event(method, params); });
    for (const domain of ["Page", "Runtime", "Log", "Network", "Inspector"]) await p.send(`${domain}.enable`);
    await p.setViewport(width, height);
    await p.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    await p.send("Page.addScriptToEvaluateOnNewDocument", { source: (firstVisit ? "" : NO_TOUR) + BEFORE_LOAD + before });
    await p.send("Page.navigate", { url });
    await within(load, 30_000, `${url} did not load in 30 s (is the CDN reachable?)`);
    const state = await p.evaluate(() => ({ d3: typeof window.d3, JSZip: typeof window.JSZip, types: document.querySelectorAll("#effectType option").length }));
    for (const lib of ["d3", "JSZip"]) if (state[lib] === "undefined")
      throw new Error(`${lib} did not load (the page takes it from cdnjs.cloudflare.com: is there a network?)\n${p.errors.join("\n")}`);
    if (!state.types) throw new Error(`the app did not start\n${p.errors.join("\n")}`);
    return p;
  }
  // Loads the page again and waits until the app has started
  async reload() {
    const load = new Promise(r => { this.onLoad = r; });
    await this.send("Page.reload");
    await within(load, 30_000, "the page did not load again");
    await this.waitFor("the app", () => document.querySelectorAll("#inputTable tr").length > 1 && typeof window.onload === "function");
  }
  close() { this.browser.sessions.delete(this.session); return this.browser.send("Target.disposeBrowserContext", { browserContextId: this.context }); }
  send(method, params) { return this.browser.send(method, params, this.session); }

  event(method, params) {
    if (method === "Runtime.exceptionThrown") {
      const d = params.exceptionDetails;
      this.errors.push(`uncaught ${d.exception?.description ?? d.exception?.value ?? d.text}`);
    } else if (method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(params.type)) {
      this.errors.push(`console.${params.type}: ${params.args.map(a => a.value ?? a.description).join(" ")}`);
    } else if (method === "Log.entryAdded" && params.entry.level === "error") {
      const { source, text, url = "" } = params.entry;
      if (!/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url)) this.errors.push(`${source}: ${text} ${url}`);   // a missing font is no fault of the app
    } else if (method === "Inspector.targetCrashed") {
      this.errors.push("the page crashed");
    } else if (method === "Page.javascriptDialogOpening" && params.type === "beforeunload") {
      this.asked++;                                                      // whether to leave the page: see leave()
      this.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    } else if (method === "Page.javascriptDialogOpening") {
      this.errors.push(`a dialog opened: ${params.message}`);
      this.send("Page.handleJavaScriptDialog", { accept: false }).catch(() => {});
    } else if (method === "Network.requestWillBeSent") {
      this.requests.push(params.request.url);
    }
  }
  // The errors since the last call
  async takeErrors() {
    await this.evaluate(() => new Promise(r => setTimeout(r, 0)));
    return this.errors.splice(0);
  }

  // Calls fn(...args) in the page; args and the result must survive JSON
  async evaluate(fn, ...args) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate",
      { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(`in the page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  }
  async waitFor(what, fn, { ms = 30_000, args = [] } = {}) {
    for (const end = Date.now() + ms; !(await this.evaluate(fn, ...args)); await sleep(50))
      if (Date.now() > end) throw new Error(`waited ${ms / 1000} s for ${what}`);
  }

  setViewport(width, height) {
    return this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 1000 });
  }
  setValue(selector, value) {
    return this.evaluate((selector, value) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`no element ${selector}`);
      el.value = value;
      if (el.value !== value) throw new Error(`${selector} cannot be set to ${value}`);
      for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
    }, selector, String(value));
  }
  chooseType(type) { return this.setValue("#effectType", type); }
  // Chooses the type and types its example into the table, which must be on screen or not: the values are set directly
  async loadExample(type) {
    await this.chooseType(type);
    await this.evaluate(rows => {
      const table = document.getElementById("inputTable");
      [...table.rows].slice(1).forEach(row => row.remove());
      for (const values of rows) {
        document.getElementById("addStudy").click();
        const inputs = table.rows[table.rows.length - 1].querySelectorAll("input");
        values.forEach((value, i) => {
          inputs[i].value = value;
          inputs[i].dispatchEvent(new Event("input", { bubbles: true }));
        });
      }
      if (table.rows.length !== rows.length + 1) throw new Error("the table was not filled");
    }, effectProfiles[type].exampleData);
  }
  async addModerator(name, values) {
    await this.setValue("#modName", name);
    await this.evaluate((name, values) => {
      document.getElementById("addMod").click();
      const table = document.getElementById("inputTable");
      values.forEach((value, i) => {
        const input = table.rows[i + 1].querySelector(`input[data-mod="${name}"]`);
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }, name, values.map(String));
  }

  async click(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    for (const type of ["mousePressed", "mouseReleased"]) await this.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  }
  // A real click in the middle of an element, which fails if something else is on top of it
  async clickOn(selector) {
    const at = await this.evaluate(selector => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`no element ${selector}`);
      el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (!r.width || !(top === el || el.contains(top))) throw new Error(`${selector} cannot be clicked: ${top ? top.id || top.tagName : "it is off the screen"}`);
      return { x, y };
    }, selector);
    await this.click(at.x, at.y);
  }
  // A real key press, e.g. press("Enter", { ctrl: true })
  async press(key, { ctrl = false, shift = false, alt = false } = {}) {
    const code = KEYS[key] ?? key.toUpperCase().charCodeAt(0);
    const text = ctrl || alt ? undefined : key === "Enter" ? "\r" : key.length === 1 ? key : undefined;
    const event = { key, code: key === " " ? "Space" : key.length === 1 ? `Key${key.toUpperCase()}` : key,
      windowsVirtualKeyCode: code, modifiers: (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0) };
    await this.send("Input.dispatchKeyEvent", { ...event, type: text ? "keyDown" : "rawKeyDown", text });
    await this.send("Input.dispatchKeyEvent", { ...event, type: "keyUp" });
  }

  // Runs the analysis with a click on Run (or Ctrl+Enter) and waits for the results
  async run({ keys = false } = {}) {
    await sleep(200);                                                    // the table marks results as old 150 ms after the last typing
    await this.evaluate(() => document.getElementById("toggleInput").click());
    if (keys) await this.press("Enter", { ctrl: true }); else await this.clickOn("#run");
    await this.waitFor("the run to end", () => !document.getElementById("run").disabled);
    const problem = await this.evaluate(() => {
      const placeholder = document.getElementById("outputPlaceholder");
      if (getComputedStyle(document.getElementById("outputSection")).display !== "none" && placeholder.style.display === "none") return null;
      return placeholder.textContent.trim() || "they are not shown";
    });
    if (problem) throw new Error(`no results: ${problem}`);
  }
  // Opens every section of the results: many plots are drawn only then
  openSections() {
    return this.evaluate(async () => {
      for (const d of document.querySelectorAll("#outputSection details:not([open])")) if (d.checkVisibility()) d.querySelector(":scope > summary").click();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
  }
  async screenshot(dir, name) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    mkdirSync(dir, { recursive: true });
    const file = join(resolve(dir), `${name.replace(/[^\w.-]+/g, "_")}.png`);
    writeFileSync(file, Buffer.from(data, "base64"));
    return file;
  }
}

// ── Checks ───────────────────────────────────────────────────────────────────

// check "effect-types": no console error and no uncaught exception
async function checkNoErrors(t, page, label, check = "effect-types") {
  for (const error of await page.takeErrors()) await t.fail(check, `${label}: ${error}`, page);
}

// check "svg-text": no text of a plot reaches outside its SVG
async function checkSvgText(t, page, label, check = "svg-text") {
  const { texts, outside } = await page.evaluate(() => {
    const found = { texts: 0, outside: [] };
    for (const svg of document.querySelectorAll("svg")) {
      if (svg.ownerSVGElement || !svg.checkVisibility()) continue;
      const box = svg.getBoundingClientRect();
      for (const text of svg.querySelectorAll("text")) {
        if (!text.textContent.trim() || !text.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const r = text.getBoundingClientRect();
        if (!r.width) continue;
        found.texts++;
        const by = Math.max(box.left - r.left, r.right - box.right, box.top - r.top, r.bottom - box.bottom);
        if (by > 1) found.outside.push(`${svg.id || svg.parentElement.closest("[id]")?.id}: "${text.textContent.slice(0, 40)}" is ${by.toFixed(1)} px outside`);
      }
    }
    return found;
  });
  if (!texts) await t.fail(check, `${label}: no text found in any plot`, page);
  for (const problem of outside) await t.fail(check, `${label}: ${problem}`, page);
}

// checks "effect-types" and "svg-text", which share the runs: each type runs its example, and every section of the results is opened
async function checkEffectTypes(t, types) {
  const page = await Page.open(t.browser, t.url);
  if (t.wants("effect-types")) await checkNoErrors(t, page, "when the page loads");
  for (const type of types) {
    try {
      await page.loadExample(type);
      await page.run();
      await page.openSections();
      if (t.wants("svg-text")) await checkSvgText(t, page, type);
    } catch (e) {
      for (const check of ["effect-types", "svg-text"].filter(t.wants)) await t.fail(check, `${type}: ${e.message}`, page);
    }
    if (t.wants("effect-types")) await checkNoErrors(t, page, type); else await page.takeErrors();
    t.count++;
  }
}

// The SMD example with a moderator: what GOSH and the permutation test need
async function moderatorExample(page) {
  await page.loadExample("SMD");
  await page.addModerator("year", [2001, 2005, 2010, 2012, 2020]);
}
// Computes the GOSH plot, resp. the permutation test, and waits for something to show: the result, or an error
async function computeGosh(page) {
  await page.clickOn("#goshRun");
  await page.waitFor("the GOSH result", () => document.getElementById("goshInfo").textContent.trim() !== "");
  const shown = await page.evaluate(() => ({
    info: document.getElementById("goshInfo").textContent.trim(),
    plot: document.getElementById("goshPlot").checkVisibility() && document.querySelectorAll("#goshPlot image, #goshPlot circle").length,
  }));
  if (!/31 non-empty subsets/.test(shown.info) || !shown.plot) throw new Error(`the GOSH result is not on screen (${shown.info || "no text"}, ${shown.plot} marks)`);
}
async function computePermutation(page) {
  await page.clickOn("#permRunBtn");
  await page.waitFor("the permutation result", () => document.getElementById("permResults").textContent.trim() !== "");
  const shown = await page.evaluate(() => document.getElementById("permResults").checkVisibility() && document.getElementById("permResults").textContent);
  if (!shown || !/999 permutations/.test(shown)) throw new Error(`the permutation result is not on screen (${String(shown).trim() || "hidden"})`);
}
// The result came from the worker, not from the fallback on the main thread: a worker of this file said "done" and raised no error
async function expectWorker(page, file) {
  const workers = await page.evaluate(() => window.__workers);
  const used = workers.filter(w => w.url.endsWith(file));
  if (!used.some(w => w.messages.includes("done") && !w.error))
    throw new Error(`${file} was not used: ${used.length ? used.map(w => w.error ?? `messages ${w.messages.join(", ") || "none"}`).join("; ") : "it was never started"}`);
}

async function checkWorker(t, check, file, compute) {
  const page = await Page.open(t.browser, t.url);
  try {
    await moderatorExample(page);
    await page.run();
    await page.openSections();
    await compute(page);
    await expectWorker(page, file);
    await checkSvgText(t, page, "with a moderator", check);              // bubble plots and GOSH, which no example draws
  } catch (e) { await t.fail(check, e.message, page); }
  await checkNoErrors(t, page, "console", check);
  await page.close();
}
// check "gosh-worker"
const checkGoshWorker = t => checkWorker(t, "gosh-worker", "gosh.worker.js", computeGosh);
// check "permutation-worker"
const checkPermutationWorker = t => checkWorker(t, "permutation-worker", "perm.worker.js", computePermutation);

// check "offline-build": built into a temporary folder, the offline version opens as a file, asks the network for nothing, and runs
async function checkOfflineBuild(t) {
  const out = mkdtempSync(join(tmpdir(), "fosma-offline-"));
  let build;
  const remove = () => { if (build) killTree(build); if (removeDir(out)) cleanups.delete(remove); };
  cleanups.add(remove);
  try {
    let log = "";
    build = spawn(process.execPath, [join(ROOT, "build-offline.mjs"), "--out", out], { stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
    for (const stream of [build.stdout, build.stderr]) stream.on("data", d => { log += d; });
    const status = await new Promise((ok, no) => { build.once("close", ok); build.once("error", no); });
    if (status !== 0) return await t.fail("offline-build", `build-offline.mjs failed (exit code ${status}):\n${log.trim()}`);

    const page = await Page.open(t.browser, pathToFileURL(join(out, "index.html")).href);
    try {
      await moderatorExample(page);
      await page.run({ keys: true });
      await page.openSections();
      if (!await page.evaluate(() => document.querySelector("#forestPlot text") && /95% CI/.test(document.getElementById("results").textContent)))
        throw new Error("no results or no forest plot");
      await computeGosh(page);                                           // on the main thread: a file has no workers
      await computePermutation(page);
      await page.clickOn("#toggleGuide");                                // a part of the app that is only loaded when it is needed
      await page.waitFor("the guide", () => document.querySelector("#guidePanel .guide-content").textContent.trim().length > 100);
    } catch (e) { await t.fail("offline-build", e.message, page); }
    await checkNoErrors(t, page, "console", "offline-build");
    for (const url of page.requests.filter(u => /^https?:/.test(u))) await t.fail("offline-build", `it asks the network for ${url}`, page);
    await page.close();
  } finally { remove(); }
}

// check "page-scroll": no page scrolls sideways (tables and plots may scroll inside their own boxes), and the plots that are scaled
// down for this keep their text inside
async function checkNoSidewaysScroll(t) {
  const look = async (page, width, label) => {
    const problem = await page.evaluate(width => {
      const layout = document.getElementById("appLayout");
      const extra = Math.max(document.documentElement.scrollWidth - width, window.innerWidth - width,
        /auto|scroll/.test(getComputedStyle(layout).overflowX) ? layout.scrollWidth - layout.clientWidth : 0);
      if (extra <= 0) return null;
      // To name a cause: the element that reaches farthest to the right, outside every box that scrolls or clips
      const boxed = el => { for (let p = el.parentElement; p && p !== layout && p !== document.body; p = p.parentElement)
        if (getComputedStyle(p).overflowX !== "visible") return true; return false; };
      let widest, right = 0;
      for (const el of document.body.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.width && r.right > right && el !== layout && !boxed(el)) { widest = el; right = r.right; }
      }
      return `${extra} px too wide (${widest?.id || widest?.className || widest?.tagName} ends at ${Math.round(right)} px)`;
    }, width);
    if (problem) await t.fail("page-scroll", `${width} px, ${label}: ${problem}`, page);
  };
  for (const [width, height] of [[1366, 900], [768, 1024], [390, 844]]) {
    const page = await Page.open(t.browser, t.url, { width, height });
    try {
      await moderatorExample(page);
      await look(page, width, "input");
      await page.run();
      await page.openSections();
      await look(page, width, "results");
      await checkSvgText(t, page, `${width} px, results`, "page-scroll");
      for (const [button, label] of [["#toggleGuide", "guide"], ["#toggleAbout", "about"]]) {
        await page.clickOn(button);
        if (label === "guide") await page.waitFor("the guide", () => document.querySelector("#guidePanel .guide-content").textContent.trim().length > 100);
        await look(page, width, label);
      }
      await page.clickOn("#toggleInput");
      await page.clickOn("#modeMultivariate");
      await page.evaluate(() => {
        const rows = [1, 2, 3, 4].flatMap(s => [[s, "a", s / 10, .02], [s, "b", s / 8, .03]]);
        const body = document.getElementById("mvTableBody");
        body.replaceChildren();
        for (const values of rows) {
          document.getElementById("mvAddRow").click();
          const inputs = body.lastElementChild.querySelectorAll("input");
          values.forEach((v, i) => { inputs[i].value = v; inputs[i].dispatchEvent(new Event("input", { bubbles: true })); });
        }
      });
      await look(page, width, "multivariate input");
      await page.run();
      await page.openSections();
      await look(page, width, "multivariate results");
      await checkSvgText(t, page, `${width} px, multivariate results`, "page-scroll");
    } catch (e) { await t.fail("page-scroll", `${width} px: ${e.message}`, page); }
    await checkNoErrors(t, page, `${width} px, console`, "page-scroll");
    await page.close();
  }
}

// check "typed-settings": number settings typed with real input. A number field of the browser gives "" for text that it does not take, such
// as a decimal comma in some languages, and keeps showing it, which jsdom does not do; so these fields must be text fields that give what
// is shown. A value that cannot be used stays, with a message on screen.
async function checkTypedSettings(t) {
  const page = await Page.open(t.browser, t.url);
  // Replaces the text of a field as typing would, and leaves the field
  const type = async (id, text) => {
    await page.clickOn(`#${id}`);
    await page.evaluate(id => document.getElementById(id).select(), id);
    await page.send("Input.insertText", { text });
    await page.press("Tab");
    return page.evaluate(id => {
      const el = document.getElementById(id), note = document.getElementById(el.getAttribute("aria-describedby") ?? "");
      return { value: el.value, type: el.type, invalid: el.getAttribute("aria-invalid"), message: note?.checkVisibility() ? note.textContent : "" };
    }, id);
  };
  const expect = (label, got, value, message) => {
    if (got.type !== "text" || got.value !== value || got.message !== message || got.invalid !== (message ? "true" : null))
      throw new Error(`${label}: ${JSON.stringify(got)}`);
  };
  const results = id => page.evaluate(id => document.getElementById(id).textContent.replace(/\s+/g, " "), id);
  try {
    await page.loadExample("SMD");
    await page.clickOn('[data-popover="advancedSettings"]');
    expect("a decimal comma", await type("fsnTrivial", "0,5"), "0,5", "");
    expect("a decimal comma", await type("bayesSigmaMu", "0,5"), "0,5", "");
    await page.clickOn("#toggleInput");
    await page.run();
    await page.openSections();
    if (!/Orwin \(trivial=0\.5,/.test(await results("pubBiasStats")) || !/N\(0, 0\.5²\)/.test(await results("bayesSummary")))
      throw new Error("0,5 was not used as 0.5");
    await page.clickOn("#toggleInput");
    await page.clickOn('[data-popover="advancedSettings"]');
    expect("text", await type("fsnTrivial", "abc"), "abc", "“abc” is not a number.");
    expect("nothing", await type("bayesSigmaMu", ""), "", "Enter a number.");
    await page.clickOn("#toggleInput");
    await page.run();
    await page.openSections();
    if (!(await results("pubBiasStats")).includes("Orwin): not calculated. Threshold: “abc” is not a number.")
      || !(await results("bayesSummary")).includes("Prior SD of μ (σ_μ): Enter a number.")) throw new Error("the panels do not say why there are no numbers");
  } catch (e) { await t.fail("typed-settings", e.message, page); }
  await checkNoErrors(t, page, "console", "typed-settings");
  await page.close();
}

// checks "first-visit" and "tour": a new visitor sees no messages, and the tour points at things that can be seen, can be left and
// started again, and does not break when the page is used while it is open
const TOUR = [["Pick an effect type", "#effectType"], ["Fill the columns", "#inputTable tr"], ["Run the analysis", "#run"]];
const settled = () => sleep(500);                                         // the card and the ring move for 150 ms, a scroll takes 400
const tourParts = page => page.evaluate(() => document.querySelectorAll(".onboarding-tip, #onboardingSpotlight, #onboardingBlock").length);
const gone = async (page, what) => { const left = await tourParts(page); if (left) throw new Error(`${what}: ${left} parts of the tour are left`); };
async function walkTour(page, label) {
  for (const [i, [title, anchor]] of TOUR.entries()) {
    await settled();
    const seen = await page.evaluate(anchor => {
      const box = el => el.getBoundingClientRect(), el = document.querySelector(anchor), tip = document.querySelector(".onboarding-tip");
      const ring = document.getElementById("onboardingSpotlight");
      if (!tip || !ring) return null;
      const a = box(el), t = box(tip), r = box(ring);
      return { title: document.getElementById("onbTitle").textContent, visible: el.checkVisibility() && a.width > 0 && a.height > 0
          && a.right > 0 && a.bottom > 0 && a.left < window.innerWidth && a.top < window.innerHeight,
        ringed: Math.abs(r.left - a.left) <= 6 && Math.abs(r.top - a.top) <= 6 && r.right <= window.innerWidth,
        inside: t.left >= 0 && t.top >= 0 && t.right <= window.innerWidth + 1 && t.bottom <= window.innerHeight + 1,
        covers: t.left < a.right - 1 && t.right > a.left + 1 && t.top < a.bottom - 1 && t.bottom > a.top + 1,
        focus: tip.contains(document.activeElement) };
    }, anchor);
    const problem = !seen ? "there is no card" : seen.title !== title ? `its title is “${seen.title}”` : !seen.visible ? `${anchor} cannot be seen`
      : !seen.ringed ? `the ring is not around ${anchor}` : !seen.inside ? "the card reaches outside the window" : seen.covers ? `the card covers ${anchor}`
      : !seen.focus ? "the focus is not in the card" : "";
    if (problem) throw new Error(`${label}, step ${i + 1}: ${problem}`);
    await page.clickOn(".onb-btn-next");
  }
  await gone(page, `${label}, Done`);
}
const openCard = page => page.waitFor("the tour", () => document.querySelector(".onboarding-tip")?.checkVisibility());
async function replayTour(page) {
  await page.clickOn("#toggleAbout");
  await page.clickOn("#replayTourLink");
  await openCard(page);
}

async function checkFirstVisit(t) {
  for (const [width, height, scheme] of [[1366, 900, "light"], [1366, 900, "dark"], [390, 844, "light"], [390, 844, "dark"]]) {
    const label = `${width} px, ${scheme}`, check = "tour";
    const page = await Page.open(t.browser, t.url, { width, height, scheme, firstVisit: true });
    try {
      await openCard(page);
      if (t.wants("first-visit")) {
        const calm = await page.evaluate(() => {
          const hint = document.querySelector("#validationWarnings .input-hint");
          return { messages: document.querySelectorAll(".validation-block").length, red: document.querySelectorAll(".input-error, .row-error").length,
            badge: document.getElementById("inputStaleBadge").checkVisibility(), hint: hint?.checkVisibility() ? hint.textContent : "" };
        });
        if (calm.messages || calm.red || calm.badge || !/^Type one study per row.* Then click Run\.$/.test(calm.hint)) await t.fail("first-visit", `${label}: ${JSON.stringify(calm)}`, page);
      }
      if (t.wants("tour")) {
        await walkTour(page, label);
        await replayTour(page);
        await page.click(5, 5);                                            // the page behind is not to be used
        if (!await tourParts(page)) throw new Error("a click beside the card ends the tour");
        await page.press("Escape");
        await gone(page, "Escape");
        await replayTour(page);
        await page.clickOn(".onb-btn-skip");
        await gone(page, "Skip");
        await replayTour(page);
        await page.press("Escape");                                        // at once, also while the page may still scroll
        await settled();
        await gone(page, "Escape at once");
        await page.clickOn("#toggleInput");
        await page.clickOn("#modeMultivariate");
        await replayTour(page);                                            // from Multivariate mode
        await walkTour(page, `${label}, started in Multivariate mode`);
        await replayTour(page);
        await page.send("Input.insertText", { text: "abc" });              // typing while it is open
        await page.press("Enter", { ctrl: true });
        await settled();
        await gone(page, "Ctrl+Enter");
        await replayTour(page);
        await page.evaluate(() => document.getElementById("modeMultivariate").click());
        await gone(page, "a change of mode");
      }
    } catch (e) { await t.fail(t.wants("tour") ? check : "first-visit", `${label}: ${e.message}`, page); }
    await checkNoErrors(t, page, `${label}, console`, t.wants("tour") ? check : "first-visit");
    await page.close();
  }
  if (!t.wants("tour")) return;
  // The tour must cope with a browser that refuses to remember it
  const page = await Page.open(t.browser, t.url, { firstVisit: true, before: `
    for (const name of ["getItem", "setItem"]) {
      const real = Storage.prototype[name];
      Storage.prototype[name] = function (key, ...rest) { if (key === "fosma-onboarding-seen") throw new DOMException("blocked", "SecurityError"); return real.call(this, key, ...rest); };
    }` });
  try {
    await sleep(1000);
    await gone(page, "with blocked storage it starts by itself");
    for (const button of [".onb-btn-skip", ".onb-btn-next"]) {
      await replayTour(page);
      for (let i = 0; i < (button === ".onb-btn-next" ? 3 : 1); i++) { await settled(); await page.clickOn(button); }
      await gone(page, `with blocked storage, ${button}`);
    }
  } catch (e) { await t.fail("tour", `blocked storage: ${e.message}`, page); }
  await checkNoErrors(t, page, "blocked storage, console", "tour");
  await page.close();
}

// checks "files" and "saved-work": real files are read as they are written, the work survives a reload, the page says
// when it cannot save, one tab does not overwrite another's work, and markup in a file stays text
const readTable = () => [...document.querySelectorAll("#inputTable tr")].slice(1).map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|"));
const sameAs = (label, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${label}: ${JSON.stringify(got).slice(0, 250)}`); };
// Chooses a file on disk in a file input, as the file picker would
async function giveFile(page, selector, path) {
  const { root } = await page.send("DOM.getDocument");
  const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  await page.send("DOM.setFileInputFiles", { files: [path], nodeId });
}
async function importFile(page, path) {
  await giveFile(page, "#csvFile", path);
  await page.waitFor("the import preview", () => document.getElementById("importPreview").style.display === "block");
  await page.clickOn("#previewImport");
}
// Types into a cell as a user does, which lets the browser ask before the page is left
async function typeCell(page, row, column, text) {
  const selector = `#inputTable tr:nth-child(${row + 1}) td:nth-child(${column + 1}) input`;
  await page.send("Page.bringToFront");                                   // input to a tab in the background is slow
  await page.clickOn(selector);
  await page.evaluate(selector => document.querySelector(selector).select(), selector);
  await page.send("Input.insertText", { text });
}
const saveNotice = () => document.getElementById("saveNotice").hidden ? "" : document.getElementById("saveNoticeText").textContent;
const draftLabels = page => page.evaluate(() => JSON.parse(localStorage.getItem("meta-analysis-draft") ?? "null")?.studies.map(s => s.study) ?? null);
const settle = () => sleep(1600);                                         // the autosave waits 1.2 s

async function checkFiles(t, dir) {
  const file = (name, content) => { const path = join(dir, name); writeFileSync(path, content); return path; };
  const page = await Page.open(t.browser, t.url);
  try {
    await page.chooseType("GENERIC");
    const rows = ["Müller|0.1|0.04||", "René|0.5|0.05||"];
    await importFile(page, file("ansi.csv", Buffer.from("Study;yi;vi\r\nMüller;0,1;0,04\r\nRené;0,5;0,05\r\n", "latin1")));
    sameAs("Windows-1252", await page.evaluate(readTable), rows);
    await importFile(page, file("utf16.csv", Buffer.from("\uFEFFStudy\tyi\tvi\r\nMüller\t0.1\t0.04\r\nRené\t0.5\t0.05\r\nÅsa\t0.2\t0.02\r\n", "utf16le")));
    sameAs("UTF-16", await page.evaluate(readTable), [...rows, "Åsa|0.2|0.02||"]);
    await page.clickOn("#undoToastBtn");                                   // the offer is on screen and can be clicked
    sameAs("Undo after an import", await page.evaluate(readTable), rows);

    // A file that was refused, corrected and chosen again under the same name
    const again = file("again.csv", 'Study,yi,vi\n"a,0.1,0.04\n');
    await giveFile(page, "#csvFile", again);
    await page.waitFor("the refusal", () => document.getElementById("previewImport").disabled);
    writeFileSync(again, "Study,yi,vi\na,0.1,0.04\n");
    await giveFile(page, "#csvFile", again);
    await page.waitFor("the corrected file to be read", () => !document.getElementById("previewImport").disabled, { ms: 3000 });
    await page.clickOn("#previewImport");
    sameAs("the corrected file", await page.evaluate(readTable), ["a|0.1|0.04||"]);

    const many = Array.from({ length: 1000 }, (_, i) => `Study ${i + 1},${(i % 17) / 10},0.0${1 + (i % 8)}`);
    const path = file("many.csv", `Study,yi,vi\n${many.join("\n")}\n`);
    await giveFile(page, "#csvFile", path);
    await page.waitFor("the import preview", () => document.getElementById("importPreview").style.display === "block");
    const took = await page.evaluate(async () => {
      const start = performance.now();
      document.getElementById("previewImport").click();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));    // until it is painted
      return performance.now() - start;
    });
    const got = await page.evaluate(readTable);
    sameAs("1,000 rows", [got.length, got[0], got[999]], [1000, "Study 1|0|0.01||", "Study 1000|1.3|0.08||"]);
    if (took > 2000) throw new Error(`1,000 rows took ${(took / 1000).toFixed(1)} s to import`);
    if (process.env.FOSMA_TIMES) console.log(`      1,000 rows imported in ${(took / 1000).toFixed(2)} s`);

    const P = `<img src=x onerror=alert(1)>"><script>alert(2)</script>`;
    await giveFile(page, "#sessionFile", file("hostile.json", JSON.stringify({ version: 1, settings: { effectType: "GENERIC" },
      moderators: [{ name: `M${P}`, type: "categorical" }],
      studies: [-0.1, 0.62, 0.35, -0.2, 0.9, 0.41].map((yi, i) => ({ study: `S${i} ${P}`, inputs: { yi: String(yi), vi: "0.04" }, group: `g${i % 2}${P}`,
        cluster: `c${i % 3}${P}`, moderators: { [`M${P}`]: `${i % 3 ? "a" : "b"}${P}` } })),
      rob: { domains: [`D${P}`], data: { [`S0 ${P}`]: { [`D${P}`]: "Low" } } } })));
    await page.waitFor("the session", () => document.querySelector("#inputTable input")?.value.startsWith("S0"));
    await page.run();
    await page.openSections();
    const made = await page.evaluate(async () => {
      const found = new Set(), tooltip = document.getElementById("tooltip");
      const bad = root => root.querySelectorAll("img, iframe, main script, [onerror]").length;
      for (const el of document.querySelectorAll("svg circle, svg rect, svg path")) for (const type of ["mousemove", "focus"]) {
        el.dispatchEvent(new MouseEvent(type));
        if (bad(tooltip)) { found.add(`tooltip of ${el.closest("[id]")?.id}`); tooltip.replaceChildren(); }
      }
      await new Promise(r => setTimeout(r, 100));                          // an injected image would fail to load now
      if (bad(document.body)) found.add("the page");
      return [...found];
    });
    sameAs("markup in a file", made, []);
  } catch (e) { await t.fail("files", e.message, page); }
  await checkNoErrors(t, page, "console", "files");
  await page.close();
}

async function checkSavedWork(t) {
  // What was typed survives a reload; a cleared table stays cleared
  let page = await Page.open(t.browser, t.url);
  try {
    await typeCell(page, 1, 0, "mine");
    await settle();
    await page.reload();
    sameAs("after a reload", (await page.evaluate(readTable))[0].split("|")[0], "mine");
    await page.press("C", { ctrl: true, shift: true });
    await settle();
    await page.reload();
    sameAs("a cleared table after a reload", await page.evaluate(readTable), ["|||||||||".slice(0, 8)]);
    // A draft that cannot be read: said, and the app works
    await page.evaluate(() => localStorage.setItem("meta-analysis-draft", '{"version":1,"settings":{"effectType":"SMD"},"studies":[null]}'));
    await page.evaluate(() => { window.addEventListener("beforeunload", () => localStorage.setItem("meta-analysis-draft", '{"version":1,"settings":{"effectType":"SMD"},"studies":[null]}')); });
    await page.reload();
    const said = await page.evaluate(() => document.getElementById("csvWarning").textContent);
    if (!said.includes("could not be read")) throw new Error(`a damaged draft: ${said}`);
    await page.loadExample("SMD");
    await page.run();
    sameAs("leaving a page whose work is saved asks nothing", page.asked, 0);
  } catch (e) { await t.fail("saved-work", e.message, page); }
  await checkNoErrors(t, page, "console", "saved-work");
  await page.close();

  // Storage that is blocked: in some privacy modes the property itself throws
  page = await Page.open(t.browser, t.url, { before: `
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });` });
  try {
    const text = await page.evaluate(saveNotice);
    if (!/not saved automatically.*Save Session/.test(text)) throw new Error(`blocked storage, the notice: “${text}”`);
    await page.clickOn("#saveNoticeDismiss");
    await page.clickOn("#themeToggle");
    await page.reload();
    sameAs("leaving an untouched page asks nothing", page.asked, 0);
    await page.clickOn("#saveNoticeDismiss");
    await typeCell(page, 1, 0, "mine");
    await typeCell(page, 1, 1, "0.5");
    await settle();
    sameAs("the notice is shown once", await page.evaluate(saveNotice), "");
    await page.clickOn("#run");
    await page.waitFor("the run to end", () => !document.getElementById("run").disabled);
    await page.reload();
    sameAs("leaving with unsaved work asks", page.asked, 1);
  } catch (e) { await t.fail("saved-work", `blocked storage: ${e.message}`, page); }
  await checkNoErrors(t, page, "blocked storage, console", "saved-work");
  await page.close();

  // Two tabs
  const first = await Page.open(t.browser, t.url);
  let second, idle;
  try {
    await typeCell(first, 1, 0, "first");
    await settle();
    second = await Page.open(t.browser, t.url, { context: first.context });
    sameAs("the second tab restores the work", (await second.evaluate(readTable))[0].split("|")[0], "first");
    await typeCell(second, 1, 0, "second");
    await settle();
    await first.waitFor("the notice in the first tab", () => !document.getElementById("saveNotice").hidden, { ms: 3000 });
    await typeCell(first, 1, 0, "first again");
    await settle();
    sameAs("the first tab does not overwrite the second's work", await draftLabels(first), ["second"]);
    await first.reload();
    sameAs("  and asks before it is left", first.asked, 1);
    sameAs("  and gets the saved work", (await first.evaluate(readTable))[0].split("|")[0], "second");
    await typeCell(first, 1, 0, "third");
    await settle();
    await typeCell(second, 1, 0, "fourth");
    await settle();
    sameAs("nor the second the first's", await draftLabels(first), ["third"]);
    await second.send("Page.bringToFront");
    await second.clickOn("#saveTakeOver");
    sameAs("Save this tab instead", await draftLabels(first), ["fourth"]);
    idle = await Page.open(t.browser, t.url, { context: first.context });
    await idle.clickOn("#themeToggle");                                     // the browser asks only after a click
    await typeCell(second, 1, 0, "fifth");
    await settle();
    await idle.reload();
    sameAs("a tab in which nothing was changed is left without a question", idle.asked, 0);
    sameAs("  and does not write its old copy", await draftLabels(first), ["fifth"]);
  } catch (e) { await t.fail("saved-work", `two tabs: ${e.message}`, first); }
  for (const p of [first, second, idle].filter(Boolean)) await checkNoErrors(t, p, "two tabs, console", "saved-work");
  for (const p of [second, idle].filter(Boolean)) await p.browser.send("Target.closeTarget", { targetId: p.target });
  await first.close();
}

// ── Parts ────────────────────────────────────────────────────────────────────
const TYPE_CHECKS = ["effect-types", "svg-text"];
const TYPES = Object.keys(effectProfiles);
const PARTS = [
  ...[0, 1, 2].map(n => ({ name: `types-${n + 1}`, checks: TYPE_CHECKS, run: t => checkEffectTypes(t, TYPES.filter((_, i) => i % 3 === n)) })),
  { name: "workers", checks: ["gosh-worker", "permutation-worker"], run: async t => {
    if (t.wants("gosh-worker")) await checkGoshWorker(t);
    if (t.wants("permutation-worker")) await checkPermutationWorker(t);
  } },
  { name: "offline", checks: ["offline-build"], run: checkOfflineBuild },
  { name: "settings", checks: ["typed-settings"], run: checkTypedSettings },
  { name: "layout", checks: ["page-scroll"], run: checkNoSidewaysScroll },
  { name: "visit", checks: ["first-visit", "tour"], run: checkFirstVisit },
  { name: "files", checks: ["files"], run: async t => {
    const dir = mkdtempSync(join(tmpdir(), "fosma-files-"));
    const remove = () => { if (removeDir(dir)) cleanups.delete(remove); };
    cleanups.add(remove);
    try { await checkFiles(t, dir); } finally { remove(); }
  } },
  { name: "saving", checks: ["saved-work"], run: checkSavedWork },
];

async function runPart(part, wanted, { exe, url, shots }) {
  const started = Date.now();
  const failures = new Map();                                            // check → messages
  const t = {
    url, count: 0,
    wants: check => wanted.has(check),
    async fail(check, message, page) {
      if (t.ended) return;                                               // a part that timed out runs on until it notices
      if (!failures.has(check)) failures.set(check, []);
      const list = failures.get(check);
      list.push(message.length > 400 ? `${message.slice(0, 400)}...` : message);
      if (shots && page && list.length <= 3) {
        try { list.push(`screenshot: ${await page.screenshot(shots, `${part.name}-${check}-${list.length}`)}`); } catch { /* the page is gone */ }
      }
    },
  };
  try {
    t.browser = await Browser.launch(exe);
    await within(part.run(t), PART_TIMEOUT, `the part took more than ${PART_TIMEOUT / 1000} s`);
  } catch (e) {
    for (const check of wanted) await t.fail(check, e.message);
    t.ended = true;
  } finally {
    await t.browser?.close();
  }
  if (stopping) return true;
  const types = t.count ? `, ${t.count} types` : "";
  console.log(`${failures.size ? "FAIL" : "ok  "}  ${part.name.padEnd(8)} ${[...wanted].join(", ")}${types}  (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  for (const [check, list] of failures) {
    for (const message of list.slice(0, 12)) console.log(`      ${check}: ${message.replace(/\n/g, "\n        ")}`);
    if (list.length > 12) console.log(`      ${check}: and ${list.length - 12} more`);
  }
  return failures.size > 0;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--list")) return void PARTS.forEach(p => console.log(`${p.name.padEnd(8)} ${p.checks.join(", ")}`));
  const shots = args.find(a => a.startsWith("--shots="))?.slice(8);
  const names = args.filter(a => !a.startsWith("--shots="));
  const known = new Set(PARTS.flatMap(p => [p.name, ...p.checks]));
  const unknown = names.filter(n => !known.has(n));
  if (unknown.length) throw new Error(`unknown: ${unknown.join(", ")}\nparts and checks: ${[...known].join(", ")}`);
  if (typeof WebSocket !== "function") throw new Error(`Node 22 or later is needed: this Node (${process.version}) has no WebSocket`);

  const exe = findBrowser();
  const server = await serve(ROOT);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const jobs = PARTS.map(part => [part, new Set(part.checks.filter(c => !names.length || names.includes(part.name) || names.includes(c)))])
    .filter(([, wanted]) => wanted.size);
  const started = Date.now();
  const failed = (await Promise.all(jobs.map(([part, wanted]) => runPart(part, wanted, { exe, url, shots })))).filter(Boolean).length;
  server.closeAllConnections();
  server.close();
  if (stopping) return;
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  console.log(failed ? `\nbrowser checks FAILED in ${failed} of ${jobs.length} parts (${seconds} s)` : `\nbrowser checks passed: ${jobs.length} parts (${seconds} s)`);
  if (failed) process.exitCode = 1;
}

main().catch(e => { console.error(`browser checks: ${e.message}`); process.exitCode = 1; });
