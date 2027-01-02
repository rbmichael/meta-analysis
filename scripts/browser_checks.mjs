// =============================================================================
// browser_checks.mjs — checks the app in a real browser, for what jsdom cannot see
//
//   node scripts/browser_checks.mjs                     all checks (npm run test:browser)
//   node scripts/browser_checks.mjs [name ...]          only these checks or parts
//   node scripts/browser_checks.mjs --list              the names of the parts and of their checks
//   node scripts/browser_checks.mjs --shots=DIR [...]   save a screenshot in DIR when a check fails
//   node scripts/browser_checks.mjs --firefox [...]     the same in Firefox (npm run test:firefox), without NOT_IN_FIREFOX: see firefox.mjs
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
import { findFirefox, firefoxBrowser } from "./firefox.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const FIREFOX = process.argv.includes("--firefox");
const PART_TIMEOUT = FIREFOX ? 240_000 : 150_000;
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
class ChromiumBrowser {
  static async launch(exe) {
    if (stopping) throw new Error("stopped");
    const b = new ChromiumBrowser();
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

const Browser = FIREFOX ? firefoxBrowser({ removeDir, killTree, cleanups, browsers, within, sleep }) : ChromiumBrowser;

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
// Firefox counts the thickness of the line in the box of a shape, and gives no place for one without a height: the box as Chromium gives it
const SHAPES_WITHOUT_LINES = `{
  const own = Element.prototype.getBoundingClientRect;
  SVGGeometryElement.prototype.getBoundingClientRect = function () {
    const m = this.getScreenCTM();
    if (!m) return own.call(this);
    const value = name => this[name].baseVal.value;
    const { x, y, width, height } = this instanceof SVGRectElement ? { x: value("x"), y: value("y"), width: value("width"), height: value("height") } : this.getBBox();
    const at = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([u, v]) => [m.a * u + m.c * v + m.e, m.b * u + m.d * v + m.f]);
    const xs = at.map(p => p[0]), ys = at.map(p => p[1]), left = Math.min(...xs), top = Math.min(...ys);
    return new DOMRect(left, top, Math.max(...xs) - left, Math.max(...ys) - top);
  };
}`;
const KEYS = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, Delete: 46, " ": 32, PageUp: 33, PageDown: 34, End: 35, Home: 36,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

class Page {
  errors = [];                                                           // console errors and uncaught exceptions, from before the page loads
  asked = 0;                                                             // how often the browser asked whether to leave the page
  requests = [];                                                         // every address that the page asked for

  // A tab in a new browser context, so with empty storage. With `context` of another page, a second tab beside it
  static async open(browser, url, { width = 1366, height = 900, scale = 1, scheme = "light", firstVisit = false, before = "", context } = {}) {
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
    await p.setViewport(width, height, scale);
    await p.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    await p.send("Page.addScriptToEvaluateOnNewDocument", { source: (firstVisit ? "" : NO_TOUR) + BEFORE_LOAD + (FIREFOX ? SHAPES_WITHOUT_LINES : "") + before });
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
    } else if (method === "Page.screencastFrame") {                      // see film()
      this.frames?.push({ at: params.metadata.timestamp * 1000, jpeg: params.data });
      this.send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {});
    }
  }
  // The pictures that the browser shows while action() runs, one for each change, also while the page is blocked: { at: ms since 1970, jpeg }
  async film(action) {
    const frames = this.frames = [];
    await this.send("Page.startScreencast", { format: "jpeg", quality: 90 });
    try { await action(); await sleep(150); } finally { await this.send("Page.stopScreencast"); this.frames = null; }
    return frames;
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

  // A scale above 1: a window that is zoomed in, so fewer CSS pixels on the same screen
  setViewport(width, height, scale = 1) {
    return this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: scale === 1 && width < 1000 });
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
  const { texts, outside } = await page.evaluate(allowed => {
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
        if (by > allowed) found.outside.push(`${svg.id || svg.parentElement.closest("[id]")?.id}: "${text.textContent.slice(0, 40)}" is ${by.toFixed(1)} px outside`);
      }
    }
    return found;
  }, FIREFOX ? 2.5 : 1);                                                 // Firefox gives a line of text a box that is up to 2 px higher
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
      await page.clickOn("#toggleInput");
      await fillNetwork(page);
      await page.run({ keys: true });
      await page.openSections();
      if (!await page.evaluate(() => document.querySelectorAll("#networkGraph circle").length > 22 && document.querySelector("#networkForestPlot text")
        && document.querySelectorAll("#outputSection .net-table").length >= 6)) throw new Error("no network results or no network plots");
      await page.clickOn("#toggleGuide");                                // a part of the app that is only loaded when it is needed
      await page.waitFor("the guide", () => document.querySelector("#guidePanel .guide-content").textContent.trim().length > 100);
    } catch (e) { await t.fail("offline-build", e.message, page); }
    await checkNoErrors(t, page, "console", "offline-build");
    for (const url of page.requests.filter(u => /^https?:/.test(u))) await t.fail("offline-build", `it asks the network for ${url}`, page);
    await page.close();
  } finally { remove(); }
}

// check "plots": every plot for data of many kinds (js/tests/plot-sheet.js), in each plot style: is a text cut off or over another, are the ticks different
// and the points inside the axes, and the points and lines where the numbers say?
async function checkPlotSheet(t) {
  await Promise.all(["default", "cochrane", "jama", "bw"].map(async theme => {
    const page = await Page.open(t.browser, t.url, { width: 1600, height: 1000 });
    try {
      const { plots, problems } = await page.evaluate(async theme => {
        const sheet = await import("/js/tests/plot-sheet.js");
        const failed = sheet.drawSheet(Object.keys(sheet.DATA), [theme]);
        return { plots: document.querySelectorAll("#plotSheet svg").length, problems: [...failed, ...sheet.auditSheet()] };
      }, theme);
      if (plots < 706) await t.fail("plots", `${theme}: only ${plots} plots were drawn`, page);
      for (const problem of problems.slice(0, 10)) await t.fail("plots", problem, page);
      if (problems.length > 10) await t.fail("plots", `${theme}: and ${problems.length - 10} more`);
    } catch (e) { await t.fail("plots", `${theme}: ${e.message}`, page); }
    await page.close();
  }));
}

// check "png": the PNG file of a plot says its resolution (pngWithDpi in js/io/png.js), and the browser can still read it
async function checkPNG(t) {
  const page = await Page.open(t.browser, t.url, {});
  try {
    for (const scale of [1, 3]) {
      const got = await page.evaluate(async scale => {
        const { exportPNG } = await import("/js/io/export.js");
        const host = document.createElement("div");
        host.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="50"><circle cx="60" cy="25" r="20" fill="red"/></svg>';
        document.body.append(host);
        const blob = await new Promise((yes, no) => {
          URL.createObjectURL = b => { yes(b); return "#"; };
          HTMLAnchorElement.prototype.click = () => {};
          setTimeout(() => no(new Error("no file after 10 s")), 10_000);
          exportPNG(host.firstChild, "plot.png", scale);
        });
        const bytes = new Uint8Array(await blob.arrayBuffer()), view = new DataView(bytes.buffer), image = await createImageBitmap(blob);
        return [blob.type, image.width, image.height, String.fromCharCode(...bytes.subarray(37, 41)), view.getUint32(41), view.getUint32(45), bytes[49]].join();
      }, scale);
      const perMetre = { 1: 3780, 3: 11339 }[scale], want = ["image/png", 120 * scale, 50 * scale, "pHYs", perMetre, perMetre, 1].join();   // 96 and 288 dpi
      if (got !== want) await t.fail("png", `scale ${scale}: ${got}, not ${want}`, page);
    }
    // The plots of Network mode, through their own buttons: a picture of 3 times their size, with something in it
    await fillNetwork(page);
    await page.run();
    for (const id of ["networkGraph", "networkForestPlot", "networkRankPlot", "networkFunnelPlot"]) {
      const got = await page.evaluate(async id => {
        let blob = null;
        URL.createObjectURL = b => { if (b.type === "image/png") blob = b; return "#"; };
        HTMLAnchorElement.prototype.click = function () {};
        document.querySelector(`.export-btn[data-target="${id}"][data-format="png"]`).click();
        for (let i = 0; i < 200 && !blob; i++) await new Promise(r => setTimeout(r, 50));
        if (!blob) return "no file after 10 s";
        const svg = document.getElementById(id), image = await createImageBitmap(blob), canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
        canvas.drawImage(image, 0, 0);
        const { data } = canvas.getImageData(0, 0, image.width, image.height), colours = new Set();
        for (let i = 0; i < data.length; i += 4 * 97) colours.add(data.slice(i, i + 4).join());
        const size = [image.width / svg.getAttribute("width"), image.height / svg.getAttribute("height")];
        return size.every(v => Math.abs(v - 3) < 0.02) && colours.size > 3 ? "" : `${image.width} by ${image.height} px, ${colours.size} colours`;
      }, id);
      if (got) await t.fail("png", `${id}: ${got}`, page);
    }
  } catch (e) { await t.fail("png", e.message, page); }
  await page.close();
}

// check "paper": Word reports and prints are for white paper. With the "App default" plot style they must be the same from a dark app as from a
// light one, colour by colour: every plot of the sheet, the printed report, and the pictures in the Word file. An HTML report saved from a dark
// app is dark on screen, but printed it has the colours of one from a light app
async function checkPaper(t) {
  const files = await Promise.all(["light", "dark"].map(async scheme => {
    const page = await Page.open(t.browser, t.url, { scheme, width: 1600, height: 1000 }), out = {};
    // The colours in a saved HTML report, opened on its own: [kind of element and its colours, how many], on screen and printed
    const saved = async part => {
      await page.evaluate(async () => {
        document.getElementById("savedReport")?.remove();
        let blob = null;
        URL.createObjectURL = b => { blob = b; return "#"; };
        HTMLAnchorElement.prototype.click = () => {};
        document.getElementById("exportReportHTML").click();
        for (let i = 0; i < 400 && !blob; i++) await new Promise(r => setTimeout(r, 50));
        const frame = Object.assign(document.createElement("iframe"), { id: "savedReport", width: 900, height: 900, srcdoc: await blob.text() });
        await new Promise(r => { frame.onload = r; document.body.append(frame); });
      });
      const colours = () => page.evaluate(() => {
        const { contentDocument: doc, contentWindow: win } = document.getElementById("savedReport"), count = new Map();
        for (const el of doc.querySelectorAll("body, body *")) {
          const css = win.getComputedStyle(el), drawing = !!el.closest("svg");
          const key = [el.localName, ...(drawing ? ["fill", "stroke", "color"] : ["color", "backgroundColor", "borderTopColor", "borderBottomColor"]).map(p => css[p])].join(" ");
          count.set(key, (count.get(key) ?? 0) + 1);
        }
        return { list: [...count].sort(([a], [b]) => a < b ? -1 : 1), paper: win.getComputedStyle(doc.body).backgroundColor };
      });
      const features = [{ name: "prefers-color-scheme", value: scheme }];
      out[`${part}Screen`] = await colours();
      await page.send("Emulation.setEmulatedMedia", { media: "print", features });
      out[`${part}Print`] = await colours();
      await page.send("Emulation.setEmulatedMedia", { media: "", features });
      await page.evaluate(() => document.getElementById("savedReport").remove());
    };
    try {
      const reports = async () => page.evaluate(async () => {
        const until = async test => { for (let i = 0; i < 400 && !test(); i++) await new Promise(r => setTimeout(r, 50)); };
        let html = "", word = null;
        window.open = () => ({ document: { open() {}, write: h => { html = h; }, close() {}, readyState: "loading" }, addEventListener() {} });
        URL.createObjectURL = blob => { word = blob; return "#"; };
        HTMLAnchorElement.prototype.click = () => {};
        document.getElementById("exportReportPDF").click();
        await until(() => html);
        document.getElementById("exportReportDOCX").click();
        await until(() => word);
        const zip = await window.JSZip.loadAsync(word), pictures = zip.file(/^word\/media\//).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
        const list = [["the style sheet", html.slice(0, html.indexOf("</style>"))]];
        for (const [i, svg] of (html.match(/<svg[\s\S]*?<\/svg>/g) ?? []).entries()) list.push([`printed plot ${i + 1}`, svg]);
        for (const file of pictures) {          // the mean colours of 32 × 32 fields: two drawings of a page can differ by 1 in a pixel
          const bitmap = await createImageBitmap(await file.async("blob")), { width: w, height: h } = bitmap, canvas = new OffscreenCanvas(w, h).getContext("2d");
          canvas.drawImage(bitmap, 0, 0);
          const { data } = canvas.getImageData(0, 0, w, h), sum = new Float64Array(32 * 32 * 3), n = new Float64Array(32 * 32);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const field = Math.floor(32 * y / h) * 32 + Math.floor(32 * x / w), at = 4 * (y * w + x);
            n[field]++;
            for (let c = 0; c < 3; c++) sum[3 * field + c] += data[at + c];
          }
          list.push([file.name, [...sum].map((v, i) => Math.round(v / n[Math.floor(i / 3)]))]);
        }
        return list;
      });
      out.sheet = await page.evaluate(async () => {
        const sheet = await import("/js/tests/plot-sheet.js");
        sheet.drawSheet(["groups", "imputed", "infinite"], ["default"]);
        const svgs = sheet.paperSheet();
        document.getElementById("plotSheet").remove();
        return svgs;
      });
      await fillEverything(page);
      await page.run();
      await page.openSections();
      await computeGosh(page);
      await page.clickOn('.funnel-mode-btn[data-mode="contour"]');
      out.standard = await reports();
      await saved("standard");
      await fillMultivariate(page);
      await page.run();
      out.multivariate = await reports();
      await saved("multivariate");
      await fillNetwork(page);
      await page.run();
      await page.openSections();
      out.network = await reports();
      await saved("network");
    } catch (e) { await t.fail("paper", `${scheme}: ${e.message}`, page); }
    await page.close();
    return out;
  }));
  const [light, dark] = files;
  for (const [part, least] of [["sheet", 60], ["standard", 30], ["multivariate", 3], ["network", 5]]) {
    if (!light[part] || !dark[part]) continue;
    if (light[part].length < least || light[part].length !== dark[part].length) await t.fail("paper", `${part}: ${light[part].length} and ${dark[part].length} plots`);
    for (const [i, [name, drawing]] of light[part].entries()) {
      const other = dark[part][i]?.[1] ?? "", text = typeof drawing === "string";
      if (text ? withoutMark(other) === withoutMark(drawing) : drawing.every((v, j) => Math.abs(v - other[j]) <= 1)) continue;
      const at = text ? [...drawing].findIndex((c, j) => c !== other[j]) : 0;
      await t.fail("paper", `${part}, ${name}: not the same from a dark app${text ? `: ${other.slice(Math.max(0, at - 60), at + 40)}` : ""}`);
    }
  }
  for (const part of ["standard", "multivariate", "network"]) {
    const [screen, print, lightPrint] = [dark[`${part}Screen`], dark[`${part}Print`], light[`${part}Print`]];
    if (!screen || !print || !lightPrint) continue;
    const bright = colour => { const [r, g, b, a = 1] = colour.match(/[\d.]+/g).map(Number); return a === 0 || r + g + b > 600; };
    if (bright(screen.paper)) await t.fail("paper", `the saved report (${part}) of a dark app is not dark on screen: ${screen.paper}`);
    if (!bright(lightPrint.paper)) await t.fail("paper", `the saved report (${part}) prints on ${lightPrint.paper}`);
    if (lightPrint.list.length < 10) await t.fail("paper", `the saved report (${part}) has only ${lightPrint.list.length} kinds of elements`);
    const expected = new Map(lightPrint.list), other = print.list.filter(([key, n]) => expected.get(key) !== n);
    if (other.length || print.paper !== lightPrint.paper) await t.fail("paper", `the saved report (${part}) of a dark app prints in other colours: ${other.slice(0, 4).map(([key, n]) => `${n} × ${key}`).join("; ")}`);
  }
}

// check "page-scroll": no page scrolls sideways (tables and plots may scroll inside their own boxes), and the plots that are scaled
// down for this keep their text inside.
// On a narrow screen a plot scrolls in its box: made as narrow as the screen, its text could not be read
async function checkPlotSize(t, page, label, check) {
  const small = await page.evaluate(() => [...document.querySelectorAll("svg[width]")].filter(svg => svg.checkVisibility() && svg.getAttribute("width") > 300)
    .map(svg => [svg.id || svg.parentElement.closest("[id]")?.id, svg.getBoundingClientRect().width / svg.getAttribute("width")]).filter(([, part]) => part < 0.79));
  for (const [plot, part] of small) await t.fail(check, `${label}: ${plot} is drawn at ${Math.round(100 * part)}% of its size`, page);
}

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
      await checkPlotSize(t, page, `${width} px, results`, "page-scroll");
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
      await checkPlotSize(t, page, `${width} px, multivariate results`, "page-scroll");
      await page.clickOn("#toggleInput");
      await fillNetwork(page);
      await look(page, width, "network input");
      await page.run();
      await page.openSections();
      await look(page, width, "network results");
      await checkSvgText(t, page, `${width} px, network results`, "page-scroll");
      await checkPlotSize(t, page, `${width} px, network results`, "page-scroll");
      // In a table that scrolls sideways, the names that stay in sight leave half of the box to what stands beside them
      const covered = await page.evaluate(() => [...document.querySelectorAll("#outputSection .net-scroll")]
        .filter(box => box.checkVisibility() && box.scrollWidth > box.clientWidth + 1)
        .map(box => [box.parentElement.id, Math.round(100 * box.querySelector("tbody tr th")?.getBoundingClientRect().width / box.clientWidth)]).filter(([, percent]) => percent > 50));
      for (const [id, percent] of covered) await t.fail("page-scroll", `${width} px, network results: the names take ${percent}% of the table in #${id}`, page);
      await page.clickOn("#toggleInput");
      await fillEffects(page);
      await look(page, width, "reported effects");
      await page.run();
      await page.openSections();
      await look(page, width, "results of reported effects");
      await checkSvgText(t, page, `${width} px, results of reported effects`, "page-scroll");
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
    if (!/Orwin \(trivial = 0\.5\)/.test(await results("pubBiasStats")) || !/N\(0, 0\.5²\)/.test(await results("bayesSummary")))
      throw new Error("0,5 was not used as 0.5");
    await page.clickOn("#toggleInput");
    await page.clickOn('[data-popover="advancedSettings"]');
    expect("text", await type("fsnTrivial", "abc"), "abc", "“abc” is not a number.");
    expect("nothing", await type("bayesSigmaMu", ""), "", "Enter a number.");
    await page.clickOn("#toggleInput");
    await page.run();
    await page.openSections();
    if (!(await results("pubBiasStats")).includes("Orwin): not calculated. Threshold: “abc” is not a number.")
      || !(await results("bayesSummary")).includes("Prior SD of μ, σ(μ): Enter a number.")) throw new Error("the panels do not say why there are no numbers");

    // Ctrl+Enter in a field that was typed in: its "change" comes when it loses the focus, after the run has used the value
    const stale = () => page.evaluate(() => document.getElementById("inputStaleBadge").checkVisibility() || document.getElementById("toggleResults").classList.contains("stale"));
    for (const [mode, id, panel, value, shows] of [["Standard", "fsnTrivial", "advancedSettings", "0.3", ["pubBiasStats", "trivial = 0.3"]], ["Standard", "selCuts", "advancedSettings", "0.05, 1", null],
      ["Multivariate", "mvRho", "mvSettings", "0.7", null]]) {
      await page.clickOn("#toggleInput");
      if (mode === "Multivariate") await fillMultivariate(page);
      if (id === "selCuts") { await page.setValue("#selMode", "mle"); await page.setValue("#selWeightFn", "stepfun"); }
      await page.run();
      await page.clickOn("#toggleInput");
      await page.clickOn(`[data-popover="${panel}"]`);
      await page.clickOn(`#${id}`);
      await page.evaluate(id => document.getElementById(id).select(), id);
      await page.send("Input.insertText", { text: value });
      if (!await stale()) throw new Error(`${id}: typing does not mark the results as out of date`);
      await page.evaluate(id => { window.__changed = 0; document.getElementById(id).addEventListener("change", () => { window.__changed++; }); }, id);
      await page.press("Enter", { ctrl: true });
      await page.waitFor("the run to end", () => !document.getElementById("run").disabled && document.getElementById("inputSection").style.display === "none");
      await page.clickOn("#toggleInput");
      await sleep(200);
      if (!await page.evaluate(() => window.__changed)) throw new Error(`${id}: the field was not left`);
      if (await stale()) throw new Error(`${id}: new results are marked as out of date after Ctrl+Enter`);
      if (shows && !(await results(shows[0])).includes(shows[1])) throw new Error(`${id}: the typed value was not used`);
    }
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
  // The four windows side by side, each with its own storage
  await Promise.all([[1366, 900, "light"], [1366, 900, "dark"], [390, 844, "light"], [390, 844, "dark"]].map(async ([width, height, scheme]) => {
    const label = `${width} px, ${scheme}`, check = "tour";
    const page = await Page.open(t.browser, t.url, { width, height, scheme, firstVisit: true });
    try {
      await openCard(page);
      if (t.wants("first-visit")) {
        const calm = await page.evaluate(() => {
          const hint = document.querySelector("#validationWarnings .input-hint");
          const modes = [...document.querySelectorAll("#analysisModeTabs button")].filter(b => b.checkVisibility())
            .map(b => `${b.textContent.trim()}${b.getAttribute("aria-pressed") === "true" ? " (chosen)" : ""}`).join(", ");
          return { modes, messages: document.querySelectorAll(".validation-block").length, red: document.querySelectorAll(".input-error, .row-error").length,
            badge: document.getElementById("inputStaleBadge").checkVisibility(), hint: hint?.checkVisibility() ? hint.textContent : "" };
        });
        if (calm.modes !== "Standard (chosen), Multivariate, Network" || calm.messages || calm.red || calm.badge || !/^Type one study per row.* Then click Run\.$/.test(calm.hint)) await t.fail("first-visit", `${label}: ${JSON.stringify(calm)}`, page);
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
        await page.clickOn("#toggleInput");
        await page.clickOn("#modeNetwork");
        await replayTour(page);                                            // from Network mode
        await walkTour(page, `${label}, started in Network mode`);
        await replayTour(page);
        await page.send("Input.insertText", { text: "abc" });              // typing while it is open
        await page.press("Enter", { ctrl: true });
        await settled();
        await gone(page, "Ctrl+Enter");
        await replayTour(page);
        await page.evaluate(() => document.getElementById("modeMultivariate").click());
        await gone(page, "a change of mode");
        await replayTour(page);
        await page.evaluate(() => document.getElementById("modeNetwork").click());
        await gone(page, "a change to Network mode");
      }
    } catch (e) { await t.fail(t.wants("tour") ? check : "first-visit", `${label}: ${e.message}`, page); }
    await checkNoErrors(t, page, `${label}, console`, t.wants("tour") ? check : "first-visit");
    await page.close();
  }));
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
  await checkNetworkFiles(t, dir);
}

// Network mode: a CSV file of one row for each arm, a session saved and read again, and markup in the names of a file
async function checkNetworkFiles(t, dir) {
  const page = await Page.open(t.browser, t.url);
  try {
    // In Standard mode the preview says where such a file goes
    await giveFile(page, "#csvFile", NETWORK_CSV);
    await page.waitFor("the import preview", () => document.getElementById("importPreview").style.display === "block");
    if (!await page.evaluate(() => document.getElementById("previewNetworkHint").checkVisibility())) throw new Error("no hint at Network mode");
    await page.clickOn("#previewCancel");
    await page.clickOn("#modeNetwork");
    await importFile(page, NETWORK_CSV);
    // Its fields, of which some are in quotation marks and hold a comma
    const lines = readFileSync(NETWORK_CSV, "utf8").trim().split(/\r?\n/).slice(1)
      .map(line => line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(field => field.replace(/^"|"$/g, "")).join("|"));
    sameAs("the network CSV file", await page.evaluate(readNetwork), lines);

    await page.setValue("#netMethod", "DL");
    await page.setValue("#netDirection", "large");
    const saved = await page.evaluate(async () => {
      let blob = null;
      URL.createObjectURL = b => { blob = b; return "#"; };
      HTMLAnchorElement.prototype.click = function () {};
      document.getElementById("saveSession").click();
      for (let i = 0; i < 100 && !blob; i++) await new Promise(r => setTimeout(r, 50));
      return blob.text();
    });
    const session = join(dir, "network.json");
    writeFileSync(session, saved);
    await page.press("C", { ctrl: true, shift: true });
    await page.setValue("#netMethod", "ML");
    await page.setValue("#netDirection", "");
    await page.clickOn("#modeStandard");
    await giveFile(page, "#sessionFile", session);
    await page.waitFor("the session", () => document.querySelectorAll("#netTableBody tr").length > 1);
    sameAs("the session of a network", await page.evaluate(() => [document.getElementById("modeNetwork").getAttribute("aria-pressed"),
      document.getElementById("netMethod").value, document.getElementById("netDirection").value]), ["true", "DL", "large"]);
    sameAs("  and its table", await page.evaluate(readNetwork), lines);

    const P = `<img src=x onerror=alert(1)>"><script>alert(2)</script>`, hostile = JSON.parse(saved);
    for (const row of hostile.network.rows) { row.study += P; row.treatment += P; }
    writeFileSync(session, JSON.stringify(hostile));
    await giveFile(page, "#sessionFile", session);
    await page.waitFor("the session", () => document.querySelector("#netTableBody input").value.includes("<img"));
    await page.run();
    await page.openSections();
    const made = await page.evaluate(async () => {
      const found = new Set(), tooltip = document.getElementById("tooltip");
      const bad = root => root.querySelectorAll("img, iframe, main script, [onerror]").length;
      const points = document.querySelectorAll("#networkSection svg [tabindex]");
      if (!points.length) return ["no points in the plots"];
      for (const el of points) for (const type of ["mousemove", "focus"]) {
        el.dispatchEvent(new MouseEvent(type));
        if (bad(tooltip)) { found.add(`tooltip of ${el.closest("[id]")?.id}`); tooltip.replaceChildren(); }
      }
      await new Promise(r => setTimeout(r, 100));
      if (bad(document.body)) found.add("the page");
      return [...found];
    });
    sameAs("markup in a network file", made, []);
  } catch (e) { await t.fail("files", `network: ${e.message}`, page); }
  await checkNoErrors(t, page, "network, console", "files");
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

  // Network mode: the table, its measure, the settings and the mode survive a reload, and a second tab does not overwrite them unasked
  page = await Page.open(t.browser, t.url);
  let other;
  try {
    const arms = ["A", "B", "C"].flatMap((treatment, i) => [1, 2].map(study => ({ study: `Study ${study}`, treatment, mean: `${i + study}.5`, sd: "1", n: "20" })));
    await fillNetwork(page, arms, { measure: "MD", direction: "large" });
    for (const [id, value] of [["netMethod", "DL"], ["netCiMethod", "t"], ["netCiLevel", "90"], ["netReference", "B"]]) await page.setValue(`#${id}`, value);
    const state = () => [document.getElementById("modeNetwork").getAttribute("aria-pressed"),
      ...["netMeasure", "netData", "netMethod", "netCiMethod", "netCiLevel", "netReference", "netDirection"].map(id => document.getElementById(id).value)];
    const before = [await page.evaluate(state), await page.evaluate(readNetwork)];
    sameAs("the network settings", before[0], ["true", "MD", "arms", "DL", "t", "90", "B", "large"]);
    await settle();
    await page.reload();
    await sleep(300);
    sameAs("a network after a reload", [await page.evaluate(state), await page.evaluate(readNetwork)], before);
    // Both kinds of data, with hazard ratios, for which the menu is locked
    await fillEffects(page, EFFECT_ROWS.slice(0, 3));
    const effects = [await page.evaluate(state), await page.evaluate(readNetwork)];
    await settle();
    await page.reload();
    await sleep(300);
    sameAs("reported effects after a reload", [await page.evaluate(state), await page.evaluate(readNetwork)], effects);
    sameAs("  with the menu locked", await page.evaluate(() => [document.getElementById("netData").disabled, document.getElementById("netDataLock").checkVisibility()]), [true, true]);
    for (const [id, value] of [["netMeasure", "MD"], ["netData", "arms"], ["netDirection", "large"]]) await page.setValue(`#${id}`, value);
    sameAs("  and the arms beside them", await page.evaluate(readNetwork), before[1]);
    await page.setValue("#netMethod", "PM");                              // this tab has work of its own again
    await settle();

    other = await Page.open(t.browser, t.url, { context: page.context });
    sameAs("the second tab restores the network", await other.evaluate(readNetwork), before[1]);
    await other.send("Page.bringToFront");
    await other.clickOn("#netTableBody tr:nth-child(1) input");
    await other.send("Input.insertText", { text: "x" });
    await settle();
    await page.waitFor("the notice in the first tab", () => !document.getElementById("saveNotice").hidden, { ms: 3000 });
  } catch (e) { await t.fail("saved-work", `network: ${e.message}`, page); }
  for (const p of [page, other].filter(Boolean)) await checkNoErrors(t, p, "network, console", "saved-work");
  if (other) await other.browser.send("Target.closeTarget", { targetId: other.target });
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

// check "busy": the overlay while the page is blocked (js/ui/ui-busy.js). The work is made slow by a wait put into it, not by much data.

// In the page: the next run, or the next report, keeps the page busy for ms, and then fails if asked to. A run writes into the convergence notice
// before anything else, a report writes its plots out with XMLSerializer. __work: when the last wait began and ended.
function slowDown(what, ms, fails = false) {
  const target = what === "run" ? document.getElementById("convergenceToast") : XMLSerializer.prototype;
  const real = what === "run" ? null : target.serializeToString;
  const restore = () => { if (real) target.serializeToString = real; else delete target.hidden; };
  const wait = () => {
    restore();
    window.__work = [Date.now()];
    // For the message if the overlay is not seen: had it been drawn when the work began?
    const animation = document.getElementById("busyOverlay").getAnimations()[0];
    window.__overlay = animation ? `${animation.pending ? "not drawn yet" : "drawn"}, ${window.__work[0] - window.__busy?.shown[0]} ms after it was put up` : "no overlay";
    while (Date.now() < window.__work[0] + ms);
    window.__work.push(Date.now());
    if (fails) throw new Error("put in by the check");
  };
  if (real) target.serializeToString = function (node) { wait(); return real.call(this, node); };
  else Object.defineProperty(target, "hidden", { configurable: true, get: () => target.hasAttribute("hidden"), set: v => { target.toggleAttribute("hidden", v); wait(); } });
}
// Before a run or report: notes when the overlay is put up, what is said, and how many runs begin
function watchBusy() {
  const overlay = document.getElementById("busyOverlay"), run = document.getElementById("run");
  window.__busy = { shown: [], said: [], runs: 0 };
  new MutationObserver(() => { if (!overlay.hidden) window.__busy.shown.push(Date.now()); }).observe(overlay, { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(() => window.__busy.said.push(document.getElementById("announcer").textContent)).observe(document.getElementById("announcer"), { childList: true });
  new MutationObserver(() => { if (run.disabled) window.__busy.runs++; }).observe(run, { attributes: true, attributeFilter: ["disabled"] });
}
// Where the spinner comes to stand, from the overlay as it is with this text
const spinnerPlace = (page, note = "") => page.evaluate(note => {
  const overlay = document.getElementById("busyOverlay");
  document.getElementById("busyNote").textContent = note;
  overlay.hidden = false;
  const r = document.querySelector(".busy-spinner").getBoundingClientRect();
  overlay.hidden = true;
  return { x: Math.floor(r.left) - 4, y: Math.floor(r.top) - 4, w: Math.ceil(r.width) + 8, h: Math.ceil(r.height) + 8 };
}, note);
// For each picture: how much of the accent colour there is in the place of the spinner, and a number that differs if anything there does
const readFrames = (page, frames, place) => page.evaluate(async (jpegs, { x, y, w, h }) => {
  const out = [];
  for (const jpeg of jpegs) {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${jpeg}`;
    await image.decode();
    const canvas = new OffscreenCanvas(w, h), context = canvas.getContext("2d");
    context.drawImage(image, x, y, w, h, 0, 0, w, h);
    const d = context.getImageData(0, 0, w, h).data;
    let accent = 0, sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 2] > 170 && d[i + 2] - d[i] > 70) accent++;
      sum = (sum * 31 + d[i] + 7 * d[i + 1] + 13 * d[i + 2]) % 1000000007;
    }
    out.push({ accent, sum });
  }
  return out;
}, frames.map(f => f.jpeg), place).then(read => read.map((r, i) => ({ ...r, at: frames[i].at, visible: r.accent > 30 })));

const overlayHidden = page => page.evaluate(() => document.getElementById("busyOverlay").hidden);
const startWith = (page, id) => page.evaluate(id => { setTimeout(() => document.getElementById(id).click(), 0); }, id);
const runEnded = page => page.waitFor("the run to end", () => !document.getElementById("run").disabled);

// A run or a report that is slow: the overlay is on screen during the wait and gone afterwards. moves: whether something must move (true),
// must not (false), or is not looked at
async function slowWork(t, page, label, { what, button, ms = 1600, moves, note = "" }) {
  const place = await spinnerPlace(page, note);
  await page.evaluate(() => { window.__work = null; window.__busy.shown.length = 0; });
  await page.evaluate(slowDown, what, ms);
  const frames = await page.film(async () => {
    await startWith(page, button);
    await page.waitFor("the work", () => window.__work?.length === 2);
    await page.waitFor("the overlay to go", () => document.getElementById("busyOverlay").hidden);
  });
  const { work, shown, overlay } = await page.evaluate(() => ({ work: window.__work, shown: window.__busy.shown[0], overlay: window.__overlay }));
  const read = await readFrames(page, frames, place);
  const during = read.filter(f => f.visible && f.at < work[1]);
  if (!during.length) return void await t.fail("busy", `${label}: the overlay is not on screen while the page is busy (when the work began it was ${overlay}; the work ended ${work[1] - shown} ms after that, pictures at ${read.map(f => `${Math.round(f.at - shown)}${f.visible ? " with it" : ""}`).join(", ")} ms)`, page);
  if (during[0].at - shown < 380) await t.fail("busy", `${label}: it shows ${Math.round(during[0].at - shown)} ms after the start, not after 0.4 s`, page);
  // Once it has faded in, only what moves changes. A busy computer gives few pictures, so two different ones are enough.
  const looks = new Set(during.filter(f => f.at > during[0].at + 200).map(f => f.sum)).size;
  if (moves === true && looks < 2) await t.fail("busy", `${label}: nothing moves while the page is busy (${during.length} pictures)`, page);
  if (moves === false && looks > 1) await t.fail("busy", `${label}: something moves although motion is to be reduced (${looks} different pictures)`, page);
  // Taken now: the last picture of the film may be from before the overlay went
  const { data } = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
  if ((await readFrames(page, [{ jpeg: data }], place))[0].visible) await t.fail("busy", `${label}: the overlay is still on screen afterwards`, page);
}

async function checkBusy(t) {
  const page = await Page.open(t.browser, t.url, { width: 1000, height: 700 });    // small pictures, so more of them
  try {
    await page.loadExample("SMD");
    await page.evaluate(watchBusy);

    // A fast run shows nothing. (On a busy computer a run can take long: then it is tried again.)
    const place = await spinnerPlace(page);
    for (let i = 0; ; i++) {
      await page.evaluate(() => document.getElementById("toggleInput").click());
      let took;
      const frames = await page.film(async () => {
        took = await page.evaluate(async () => {
          const start = Date.now(), run = document.getElementById("run");
          run.click();
          while (run.disabled) await new Promise(r => setTimeout(r, 5));
          return Date.now() - start;
        });
        await sleep(600);
      });
      if (took > 350) { if (i < 4) continue; await t.fail("busy", `no run of the example took under 350 ms (${took} ms)`, page); break; }
      if ((await readFrames(page, frames, place)).some(f => f.visible)) await t.fail("busy", `it flashes in a run of ${took} ms`, page);
      break;
    }

    // Nor does a new order of the cumulative plots, with a fast estimator
    await page.openSections();
    for (const [i, order] of ["effect_desc", "effect_asc", "precision_desc", "precision_asc"].entries()) {
      let took;
      const frames = await page.film(async () => {
        took = await page.evaluate(async order => {
          const start = Date.now(), overlay = document.getElementById("busyOverlay"), el = document.getElementById("cumulativeOrder");
          el.value = order;
          el.dispatchEvent(new Event("change", { bubbles: true }));
          if (overlay.hidden) return "no overlay";
          while (!overlay.hidden) await new Promise(r => setTimeout(r, 5));
          return Date.now() - start;
        }, order);
        await sleep(600);
      });
      if (took > 350 && i < 3) continue;
      if (!(took <= 350)) await t.fail("busy", `a new cumulative order: ${took} ms`, page);
      else if ((await readFrames(page, frames, place)).some(f => f.visible)) await t.fail("busy", `it flashes for a new cumulative order of ${took} ms`, page);
      break;
    }

    await page.evaluate(() => document.getElementById("toggleInput").click());
    await slowWork(t, page, "a slow run", { what: "run", button: "run", ms: 2200, moves: true });
    const said = await page.evaluate(() => window.__busy.said.join(" / "));
    if (!said.includes("Calculating…")) await t.fail("busy", `the run is not announced: ${said}`, page);
    for (const [what, button] of [["HTML report", "exportReportHTML"], ["Word report", "exportReportDOCX"], ["report to print", "exportReportPDF"]]) {
      await page.evaluate(() => { window.open = () => ({ document: { open() {}, write() {}, close() {}, readyState: "complete" }, print() {} }); });
      await slowWork(t, page, what, { what: "report", button });
    }

    // Not in print, even while it is up
    await page.send("Emulation.setEmulatedMedia", { media: "print" });
    if (await page.evaluate(() => {
      const overlay = document.getElementById("busyOverlay");
      overlay.hidden = false;
      const display = getComputedStyle(overlay).display;
      overlay.hidden = true;
      return display !== "none";
    })) await t.fail("busy", "it would be printed", page);
    await page.send("Emulation.setEmulatedMedia", { media: "" });

    // What is clicked and typed while the page is busy is thrown away. The run fails, so the table stays on screen.
    await page.evaluate(() => document.getElementById("toggleInput").click());
    await page.evaluate(() => {
      for (const row of [...document.getElementById("inputTable").rows].slice(1)) {
        const input = row.cells[2].querySelector("input");
        input.value = "-1";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await sleep(400);
    const table = () => page.evaluate(() => [...document.querySelectorAll("#inputTable input")].map(i => i.value).join("|"));
    const before = await table();
    const [add, run] = await page.evaluate(() => ["addStudy", "run"].map(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }));
    await page.evaluate(() => { window.__work = null; window.__busy.runs = 0; document.querySelector("#inputTable tr:nth-child(3) td:nth-child(2) input").focus(); });
    await page.evaluate(slowDown, "run", 1200);
    await startWith(page, "run");
    await sleep(500);                                                    // the page is busy now: these wait for their turn
    // Not waiting between them: what is sent only after the page is free again would be dated then, and would be taken
    const mouse = (type, at) => page.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    await Promise.all([page.press("Enter", { ctrl: true }), page.press("7"), mouse("mousePressed", add), mouse("mouseReleased", add),
      mouse("mousePressed", run), mouse("mouseReleased", run), page.press("Enter", { ctrl: true })]);
    await page.waitFor("the work", () => window.__work?.length === 2);
    await sleep(300);
    await runEnded(page);
    const after = await page.evaluate(() => ({ runs: window.__busy.runs, focus: document.activeElement.closest("td")?.cellIndex }));
    if (after.runs !== 1) await t.fail("busy", `Ctrl+Enter and a click on Run while the page is busy: ${after.runs} runs instead of 1`, page);
    if (await table() !== before) await t.fail("busy", "typing or a click on Add Study while the page is busy changed the table", page);
    if (after.focus !== 1) await t.fail("busy", "the focus left its cell", page);
    await page.press("7");                                               // and afterwards the page listens again
    if (await table() === before) await t.fail("busy", "after a run, typing is still thrown away", page);
    await checkNoErrors(t, page, "console", "busy");

    // An exception
    await page.evaluate(slowDown, "run", 600, true);
    await startWith(page, "run");
    await sleep(900);
    await runEnded(page);
    if (!await overlayHidden(page)) await t.fail("busy", "it stays after an exception", page);
    const errors = await page.takeErrors();
    if (!errors.some(e => e.includes("put in by the check"))) await t.fail("busy", `the exception did not come: ${errors.join("; ")}`, page);
    for (const e of errors.filter(e => !e.includes("put in by the check"))) await t.fail("busy", `console: ${e}`, page);
  } catch (e) { await t.fail("busy", e.message, page); }
  await page.close();

  // A narrow dark page with motion reduced, and the longer text of a GLMM with many studies
  const narrow = await Page.open(t.browser, t.url, { width: 390, height: 800, scheme: "dark" });
  try {
    await narrow.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }, { name: "prefers-reduced-motion", value: "reduce" }] });
    await narrow.loadExample("OR");
    await narrow.evaluate(() => {
      const table = document.getElementById("inputTable"), example = [...table.rows].slice(1).map(row => [...row.querySelectorAll("input")].map(i => i.value));
      for (let k = example.length; k < 100; k++) {
        document.getElementById("addStudy").click();
        table.rows[k + 1].querySelectorAll("input").forEach((input, i) => { input.value = i ? example[k % example.length][i] : `S${k}`; });
      }
    });
    await narrow.setValue("#tauMethod", "GLMM");
    await narrow.evaluate(watchBusy);
    await sleep(300);
    const note = "With a GLMM and this many studies, this can take a while.";
    await slowWork(t, narrow, "390 px, dark, reduced motion", { what: "run", button: "run", moves: false, note });
    await narrow.evaluate(colourTools);
    const seen = await narrow.evaluate(() => {
      const overlay = document.getElementById("busyOverlay"), { parse, over, ratio, behind } = window.auditColours;
      overlay.hidden = false;
      for (const animation of overlay.getAnimations()) animation.finish();
      const contrast = id => {
        const el = document.getElementById(id), colour = parse(getComputedStyle(el).color);
        return Math.min(...behind(el).map(ground => ratio(over(colour, ground, colour[3]), ground)));
      };
      const box = document.querySelector(".busy-box").getBoundingClientRect();
      const found = { note: document.getElementById("busyNote").textContent, text: contrast("busyText"), small: contrast("busyNote"),
        inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, sideways: document.documentElement.scrollWidth - innerWidth };
      overlay.hidden = true;
      return found;
    });
    if (seen.note !== note) await t.fail("busy", `100 studies with a GLMM: the note is “${seen.note}”`, narrow);
    if (seen.text < 4.5 || seen.small < 4.5) await t.fail("busy", `dark: contrast ${seen.text.toFixed(2)} and ${seen.small.toFixed(2)}, needs 4.5`, narrow);
    if (!seen.inside || seen.sideways > 0) await t.fail("busy", "390 px: the box does not fit", narrow);
  } catch (e) { await t.fail("busy", e.message, narrow); }
  await checkNoErrors(t, narrow, "390 px, console", "busy");
  await narrow.close();
}

// ── Parts ────────────────────────────────────────────────────────────────────
// ── Names, keyboard and contrast ─────────────────────────────────────────────
// These go over whatever the page shows, not over a list of known controls.

// Roles that must have a name of their own
const NAMED_ROLES = new Set(["button", "link", "textbox", "combobox", "listbox", "checkbox", "radio", "slider", "spinbutton",
  "DisclosureTriangle", "dialog", "image", "progressbar"]);

// In the page: marks every element with a number and returns what is to be seen of it
function describeElements() {
  const clean = s => (s ?? "").replace(/\s+/g, " ").trim();
  const textWithout = (el, skip) => { const c = el.cloneNode(true); c.querySelectorAll(skip).forEach(x => x.remove()); return clean(c.textContent); };
  return [...document.querySelectorAll("body *")].map((el, i) => {
    el.setAttribute("data-audit", i);
    const info = { tag: el.localName, where: `${el.localName}${el.id ? "#" + el.id : ""} in #${el.parentElement.closest("[id]")?.id ?? "body"}`,
      help: el.dataset?.help ?? el.dataset?.helpSelect ?? null, label: "", text: "", cell: null, focusable: false };
    if (el.labels?.length) info.label = [...el.labels].map(l => textWithout(l, "select, input, button, [aria-hidden=true], .field-problem")).join(" ");
    if (el.matches("button, summary, a[href]") && el.checkVisibility()) info.text = clean(el.matches("summary") ? "" : el.innerText);
    info.focusable = el.tabIndex >= 0 && el.matches("a[href], button, input, select, textarea, summary, [tabindex]") && !el.disabled
      && !el.closest("[inert]") && el.checkVisibility({ visibilityProperty: true });
    const table = el.closest("#inputTable, #mvTable, #netTable"), cell = el.closest("td");
    if (table && cell && el.matches("input, button") && !el.closest("tr").classList.contains("row-pending-delete")) {
      const row = el.closest("tr"), rows = [...table.querySelectorAll("tr")].slice(1).filter(r => !r.classList.contains("row-pending-delete"));
      const names = table.id === "inputTable" ? 1 : table.dataset.data === "effects" ? 3 : 2;   // the cells that say which row it is
      const ids = [...row.cells].slice(0, names).map(c => c.querySelector("input").value.trim()).filter(Boolean);
      const ownId = cell.cellIndex < names;
      info.cell = { column: el.matches("input") ? textWithout(table.querySelector("tr").cells[cell.cellIndex], "button") : "",
        row: !ownId && ids.length ? ids.join(" ") : `row ${rows.indexOf(row) + 1}` };
    }
    return info;
  });
}

// check "names": what the browser itself computes for the screen reader, for every control and picture that is on screen
async function auditNames(t, page, state) {
  const elements = await page.evaluate(describeElements);
  const { root } = await page.send("DOM.getDocument", { depth: -1 });
  const index = new Map();                                               // backend node → number of the element
  (function walk(node) {
    const a = node.attributes ?? [];
    for (let i = 0; i < a.length; i += 2) if (a[i] === "data-audit") index.set(node.backendNodeId, +a[i + 1]);
    node.children?.forEach(walk);
  })(root);
  const { nodes } = await page.send("Accessibility.getFullAXTree");
  await page.evaluate(() => document.querySelectorAll("[data-audit]").forEach(el => el.removeAttribute("data-audit")));
  const words = s => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const seen = new Map(), present = new Set(), problems = [];
  for (const node of nodes) {
    const i = index.get(node.backendDOMNodeId), el = elements[i];
    if (node.ignored || !el) continue;
    present.add(i);
    const role = node.role?.value, name = node.name?.value ?? "", description = node.description?.value ?? "";
    if (!NAMED_ROLES.has(role) && !el.focusable) continue;
    const at = `${role} ${el.where}`;
    if (!words(name)) { problems.push(`${at} has no name${name ? ` (only “${name}”)` : ""}`); continue; }
    for (const [what, visible] of [["label", el.label], ["text", el.text]])
      if (/\p{L}/u.test(visible) && !words(name).includes(words(visible))) problems.push(`${at}: the name “${name}” lacks its ${what} “${visible}”`);
    if (words(description) && ` ${words(name)} `.includes(` ${words(description)} `)) problems.push(`${at}: “${name}” is read twice (“${description}”)`);
    if (el.cell) for (const part of [el.cell.column, el.cell.row])
      if (!words(name).includes(words(part))) problems.push(`${at}: the name “${name}” of a table cell lacks “${part}”`);
    if (["circle", "rect", "polygon", "path"].includes(el.tag)) continue;       // points of different plots are alike
    const key = `${role} “${name}”`;
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key).push(el);
  }
  for (const [key, list] of seen) {
    const sameHelp = list.every(el => el.help && el.help === list[0].help);
    if (list.length > 1 && !sameHelp) problems.push(`${list.length} times ${key}: ${list.slice(0, 3).map(el => el.where).join(", ")}`);
  }
  elements.forEach((el, i) => { if (el.focusable && !present.has(i)) problems.push(`${el.where} takes the focus, but is not there for a screen reader`); });
  problems.push(...await page.evaluate(structureProblems));
  for (const problem of problems) await t.fail("names", `${state}: ${problem}`, page);
}

// Headings, states, live regions and header cells
function structureProblems() {
  const problems = [], seen = el => el.checkVisibility({ visibilityProperty: true });
  if (document.querySelectorAll("h1").length !== 1) problems.push(`${document.querySelectorAll("h1").length} h1 headings`);
  if (!document.documentElement.lang) problems.push("no lang");
  let level = 1;
  for (const h of [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(seen)) {
    const next = +h.tagName[1];
    if (next > level + 1) problems.push(`heading “${h.textContent.trim().slice(0, 30)}” is ${h.tagName} after level ${level}`);
    level = next;
  }
  // What appears is said by #announcer; other live regions are few and known
  for (const el of document.querySelectorAll("[aria-live], [role=status], [role=alert], [role=log]"))
    if (!["announcer", "settingsNote", "cumulativeBusy", "onbLive"].includes(el.id)) problems.push(`another live region: ${el.id || el.className}`);
  for (const b of document.querySelectorAll("#viewToggleGroup button, #analysisModeTabs button"))
    if (b.getAttribute("aria-pressed") !== String(b.classList.contains("active"))) problems.push(`#${b.id}: aria-pressed is ${b.getAttribute("aria-pressed")}`);
  for (const b of document.querySelectorAll("[data-popover]"))
    if (b.getAttribute("aria-expanded") !== String(!document.getElementById(b.dataset.popover).hidden)) problems.push(`#${b.id}: aria-expanded is wrong`);
  for (const th of document.querySelectorAll("table th")) if (seen(th) && !th.scope && !th.closest("#guideSection, #aboutSection, .preview-table"))
    problems.push(`a header cell without scope in #${th.closest("[id]").id}`);
  return problems;
}

// check "names", too: a click on the text of a label goes to its field, and never to the help
async function checkLabels(t, page, state) {
  const labels = await page.evaluate(() => [...document.querySelectorAll("label")].map((label, i) => {
    label.dataset.auditLabel = i;
    const field = label.control;
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT, { acceptNode: n =>
      n.textContent.trim() && !n.parentElement.closest("button, select, option, [aria-hidden=true]") ? 1 : 3 });
    return walker.nextNode() && label.checkVisibility() && !field?.disabled && !label.closest("[aria-disabled=true]")
      ? { i, text: walker.currentNode.textContent.trim(), tag: field?.localName ?? "nothing" } : null;
  }).filter(Boolean));
  for (const { i, text, tag } of labels) {
    if (!["input", "select", "textarea"].includes(tag)) { await t.fail("names", `${state}: the label “${text}” belongs to ${tag}, not to a field`, page); continue; }
    const at = await page.evaluate(i => {
      const label = document.querySelector(`[data-audit-label="${i}"]`);
      label.scrollIntoView({ block: "center", behavior: "instant" });
      document.activeElement?.blur();
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT, { acceptNode: n =>
        n.textContent.trim() && !n.parentElement.closest("button, select, option, [aria-hidden=true]") ? 1 : 3 });
      const range = document.createRange();
      range.selectNodeContents(walker.nextNode());
      const r = range.getClientRects()[0];
      if (!r) return null;
      const x = r.left + Math.min(r.width / 2, 8), y = r.top + r.height / 2;
      return label.contains(document.elementFromPoint(x, y)) ? { x, y, checked: label.control.checked } : null;
    }, i);
    if (!at) continue;                                                   // under something that is open
    await page.click(at.x, at.y);
    const result = await page.evaluate((i, checked) => {
      const field = document.querySelector(`[data-audit-label="${i}"]`).control;
      const toggled = field.type === "checkbox" && field.checked !== checked;
      if (toggled) field.click();
      return { focused: document.activeElement === field || toggled, help: document.getElementById("helpPopover").style.display === "block" };
    }, i, at.checked);
    if (!result.focused) await t.fail("names", `${state}: a click on the label “${text}” does not go to its field`, page);
    if (result.help) { await t.fail("names", `${state}: a click on the label “${text}” opens the help`, page); await page.press("Escape"); }
  }
}

// In the page: the colours of the browser, laid over each other with their transparency and that of the parents
function colourTools() {
  const parse = str => {
    let m = str.match(/^rgba?\(([^)]+)\)$/);
    if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
    m = str.match(/^color\(srgb ([^)]+)\)$/);
    if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
    return [0, 0, 0, 0];
  };
  const over = (f, b, a) => [0, 1, 2].map(i => f[i] * a + b[i] * (1 - a));
  const lum = c => { const l = c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const opacity = el => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const behind = el => {                                                 // several colours where a gradient lies behind
    const chain = []; for (let e = el; e; e = e.parentElement) chain.unshift(e);
    let colours = [[255, 255, 255]];
    for (const e of chain) {
      const s = getComputedStyle(e), o = opacity(e), bg = parse(s.backgroundColor);
      if (bg[3] > 0) colours = colours.map(c => over(bg, c, bg[3] * o));
      if (s.backgroundImage.includes("gradient")) {
        const stops = [...s.backgroundImage.matchAll(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)].map(m => parse(m[0]));
        colours = stops.flatMap(stop => colours.map(c => over(stop, c, stop[3] * o)));
      }
    }
    return colours;
  };
  window.auditColours = { parse, over, ratio, opacity, behind };
}

// In the page. check "contrast": text 4.5:1 (large 3:1); icons, and the border or ground that shows where a field is, 3:1
function lowContrast() {
  const { parse, over, ratio, opacity, behind } = window.auditColours;
  const worst = (fg, alpha, grounds) => Math.min(...grounds.map(bg => ratio(over(fg, bg, alpha), bg)));
  const problems = [];
  const report = (el, what, value, need) => { if (value < need) problems.push(`${what} ${value.toFixed(2)}:1 (needs ${need}) ${el.localName}${el.id ? "#" + el.id : ""}.${el.classList[0] ?? ""} in #${el.parentElement.closest("[id]")?.id ?? "body"}`); };
  for (const el of document.body.querySelectorAll("*")) {
    if (el.closest("svg, option, optgroup, script, style, [inert], .visually-hidden, :disabled, [aria-disabled=true]")) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.getBoundingClientRect().width <= 1) continue;
    const style = getComputedStyle(el), o = opacity(el);
    if (o === 0) continue;
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").trim();
    if (own && !el.matches("select, textarea")) {
      const fg = parse(style.color), size = parseFloat(style.fontSize), large = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700);
      const icon = !/[\p{L}\p{N}]/u.test(own) && own.length <= 2;
      const emoji = icon && /\p{Extended_Pictographic}/u.test(own) && !/[✖✓✗ℹ⚠☾☀⌨]/u.test(own);     // coloured by the font
      if (!emoji) report(el, `text “${own.slice(0, 30)}”`, worst(fg, fg[3] * o, behind(el)), icon || large ? 3 : 4.5);
    }
    if (el.matches("input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=hidden]), select, textarea")) {
      const fg = parse(style.color), inside = behind(el), outside = behind(el.parentElement)[0];
      if (el.matches("select") || el.value !== "") report(el, "value", worst(fg, fg[3] * o, inside), 4.5);
      else if (el.placeholder) { const p = parse(getComputedStyle(el, "::placeholder").color); report(el, "placeholder", worst(p, p[3] * o, inside), 4.5); }
      const edge = e => { const s = getComputedStyle(e); if (!parseFloat(s.borderTopWidth) || s.borderTopStyle === "none") return 1; const c = parse(s.borderTopColor); return ratio(over(c, outside, c[3] * o), outside); };
      const cell = el.matches("#inputTable input, #mvTable input, #netTable input") ? edge(el.parentElement) : 1;      // fills its cell
      report(el, "the boundary of a field", Math.max(edge(el), cell, ratio(inside[0], outside)), 3);
    }
  }
  return [...new Set(problems)];
}

// A filled analysis: groups, clusters, moderators, an interaction, a scale moderator, risk-of-bias domains
async function fillEverything(page) {
  await page.loadExample("SMD");
  await page.addModerator("year", [2001, 2005, 2010, 2012, 2020]);
  await page.addModerator("dose", [1, 2, 3, 5, 4]);
  await page.evaluate(() => {
    const type = (el, value) => { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); };
    const click = id => document.getElementById(id).click();
    [...document.querySelectorAll("#inputTable tr")].slice(1).forEach((row, i) => {
      type(row.querySelector(".group"), i % 2 ? "A" : "B");
      type(row.querySelector(".cluster"), String(i % 3));
    });
    document.getElementById("scaleModName").value = "size"; click("addScaleMod");
    document.querySelectorAll('#inputTable input[data-mod="size"]').forEach((el, i) => type(el, i + 1));
    for (const domain of ["Randomisation", "Blinding"]) { document.getElementById("robDomainInput").value = domain; click("addRobDomain"); }
    document.getElementById("interactTermA").value = "year"; document.getElementById("interactTermB").value = "dose"; click("addInteraction");
  });
}
async function addMVModerator(page) {
  await page.evaluate(() => {
    document.getElementById("mvModName").value = "year"; document.getElementById("mvAddMod").click();
    document.querySelectorAll(".mv-mod-cell").forEach((el, i) => { el.value = i % 3; el.dispatchEvent(new Event("input", { bubbles: true })); });
  });
}
async function fillMultivariate(page) {
  await page.evaluate(() => document.getElementById("modeMultivariate").click());
  await page.evaluate(() => {
    const rows = [["1", "PD", 0.47, 0.0075], ["1", "AL", -0.32, 0.0077], ["2", "PD", 0.2, 0.0057], ["2", "AL", -0.6, 0.0008],
      ["3", "PD", 0.4, 0.0021], ["3", "AL", -0.12, 0.0007], ["4", "PD", 0.26, 0.0029], ["4", "AL", -0.31, 0.0015]];
    document.getElementById("mvTableBody").innerHTML = "";
    for (const values of rows) {
      document.getElementById("mvAddRow").click();
      const inputs = document.querySelector("#mvTableBody tr:last-child").querySelectorAll("input");
      values.forEach((value, i) => { inputs[i].value = value; inputs[i].dispatchEvent(new Event("input", { bubbles: true })); });
    }
  });
}

// Goes through everything that the app shows, and calls look(name of the state). In two halves, so that they can run side by side
async function visitStates(page, csv, mode, look) {
  // Fades and transitions: a text that is still fading in has too little contrast, and on a busy computer 350 ms can be too short. Not the bar of Undo (5 s)
  const settle = async () => {
    await sleep(350);
    await page.waitFor("the end of the fades", () => document.getAnimations().every(a => a.playState !== "running" || a.effect.getComputedTiming().endTime > 1000));
  };
  const click = async selector => { await page.clickOn(selector); await settle(); };
  const popovers = async prefix => {
    for (const id of await page.evaluate(() => [...document.querySelectorAll("[data-popover]")].filter(b => b.checkVisibility()).map(b => b.id))) {
      await click(`#${id}`);
      await look(`${prefix}${id}`);
      await click(`#${id}`);
    }
  };
  await settle();
  if (mode === "multivariate") return visitMultivariate(page, popovers, click, look);
  if (mode === "network") return visitNetwork(page, popovers, click, look);
  await look("as loaded");
  await fillEverything(page);
  await settle();
  await look("input");
  await popovers("");
  await click("#advancedSettingsBtn");
  await page.setValue("#selMode", "mle"); await page.setValue("#selWeightFn", "stepfun"); await page.setValue("#selCuts", "zz");
  await settle();
  await look("settings with a problem");
  await page.setValue("#selCuts", "0.025");
  await click("#advancedSettingsBtn");
  await click('.help-btn[data-help="keyboard.shortcuts"]');
  await look("help");
  await page.press("Escape");
  await page.run();
  await page.openSections();
  await page.clickOn("#goshRun");
  await page.waitFor("the GOSH plot", () => document.getElementById("goshInfo").textContent.trim() !== "");
  await sleep(1200);
  await look("results");
  await page.evaluate(() => { document.getElementById("appLayout").scrollBy(0, 400); });
  await settle();
  await look("results, scrolled");
  await click("#toggleInput");
  await page.setValue("#inputTable tr:nth-child(3) td:nth-child(2) input", "zz");
  await settle();
  await look("a value that is wrong, results out of date");
  await click("#toggleResults");
  await look("stale results");
  await click("#toggleInput");
  await click("#inputTable tr:nth-child(2) .remove-btn");
  await look("a row removed");
  await giveFile(page, "#csvFile", csv);
  await page.waitFor("the preview", () => document.getElementById("importPreview").style.display !== "none");
  await settle();
  await look("import preview");
}
// The second half: Multivariate mode, and the pages that all modes share
async function visitMultivariate(page, popovers, click, look) {
  await click("#modeMultivariate");
  await fillMultivariate(page);
  await click("#mvVariablesPanelBtn"); await addMVModerator(page); await click("#mvVariablesPanelBtn");
  await look("multivariate input");
  await popovers("multivariate ");
  await page.run();
  await page.openSections();
  await sleep(800);
  await look("multivariate results");
  await click("#toggleGuide"); await sleep(600);
  await look("guide");
  await click("#toggleAbout");
  await look("about");
  await click("#replayTourLink"); await sleep(700);
  await look("tour");
}

// The third half: Network mode
async function visitNetwork(page, popovers, click, look) {
  await click("#modeNetwork");
  await fillNetwork(page);
  await look("network input");
  await popovers("network ");
  await click('.help-btn[data-help="net.direction"]');
  await look("network help");
  await page.press("Escape");
  await click("#netTableBody tr:nth-child(3) .remove-btn");
  await look("network row removed");
  // Not a real click: the bar stays for 5 s, and looking at a table of this size can take longer on a busy computer
  await page.evaluate(() => document.getElementById("undoToastBtn").click());
  await giveFile(page, "#csvFile", NETWORK_CSV);
  await page.waitFor("the preview", () => document.getElementById("importPreview").style.display !== "none");
  await sleep(350);
  await look("network import preview");
  await click("#previewCancel");
  await page.run();
  await page.openSections();
  await sleep(800);
  await look("network results");
  await page.evaluate(() => { document.getElementById("appLayout").scrollBy(0, 900); });
  await sleep(350);
  await look("network results, scrolled");
  await click("#toggleInput");
  await fillEffects(page);
  await look("network input, reported effects");
  await click('.help-btn[data-help="net.data"]');
  await look("network help on the data");
  await page.press("Escape");
  await page.run();
  await page.openSections();
  await sleep(800);
  await look("network results of reported effects");
}

const AUDIT_CSV = "study,m1,sd1,n1,m2,sd2,n2,year,note\nA,1,1,20,0,1,20,2001,x\nB,2,1,25,1,1,25,2002,y\n";

// check "names" (light theme) and check "contrast" (both themes), over the same states
async function checkNamesAndContrast(t, dir, modes) {
  const csv = join(dir, "audit.csv");
  writeFileSync(csv, AUDIT_CSV);
  // Each theme in two pages side by side, one for each half of the states
  await Promise.all(["light", "dark"].map(async scheme => {
    const found = new Set();
    await Promise.all(modes.map(async mode => {
      const page = await Page.open(t.browser, t.url, { scheme });
      await visitStates(page, csv, mode, async state => {
        if (t.wants("contrast")) await page.evaluate(colourTools);
        if (t.wants("contrast")) for (const problem of await page.evaluate(lowContrast)) {
          const key = problem.replace(/“.*”/, "").replace(/[\d.]+:1/, "");
          if (!found.has(key)) { found.add(key); await t.fail("contrast", `${scheme}, ${state}: ${problem}`, page); }
        }
        if (t.wants("names") && scheme === "light" && state !== "guide") {
          await auditNames(t, page, state);
          if (/input|Btn|settings|preview/.test(state)) await checkLabels(t, page, state);
          await page.takeErrors();
        }
      });
    }));
  }));
}

// ── Keyboard ─────────────────────────────────────────────────────────────────
// In the page: the element with the focus, and whether it is seen to have it. null: the page as a whole
function focusState() {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const { parse, over, ratio, behind } = window.auditColours;
  el.auditStop ??= (window.auditStops = (window.auditStops ?? 0) + 1);
  const s = getComputedStyle(el), r = el.getBoundingClientRect(), problems = [];
  if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !r.width || el.closest("[inert]")) problems.push("is not on screen");
  else if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) problems.push("is outside the window");
  else {
    const top = document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1));
    if (top && !(el.contains(top) || top.contains(el) || el.closest("label")?.contains(top)) && !(el instanceof SVGElement))
      problems.push(`is covered by ${top.id || top.localName}`);
  }
  if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) {
    if (s.outlineStyle !== "auto" && !(el instanceof SVGElement)) {
      const c = parse(s.outlineColor), inside = parseFloat(s.outlineOffset) < 0;
      const low = Math.min(...behind(inside ? el : el.parentElement).map(bg => ratio(over(c, bg, c[3]), bg)));
      if (low < 3) problems.push(`has a focus ring of ${low.toFixed(2)}:1`);
    }
  } else if (s.boxShadow === "none" || el.classList.contains("active")) problems.push("shows no focus ring");
  return { stop: el.auditStop, problems, what: `${el.localName}${el.id ? "#" + el.id : ""}.${el.classList[0] ?? ""} in #${el.parentElement.closest("[id]")?.id ?? "body"}` };
}

// Tab from the focused element until it comes round again, or until done()
async function tabThrough(t, page, label, seen, done) {
  await page.evaluate(colourTools);
  for (let i = 0, visited = new Set(); i < 500; i++) {
    await page.press("Tab");
    let state = await page.evaluate(focusState);
    if (state?.problems.length) { await sleep(400); state = await page.evaluate(focusState); }      // it may be fading in
    if (!state || visited.has(state.stop) || (done && await page.evaluate(done))) return visited.size;
    visited.add(state.stop);
    for (const problem of state.problems) {
      const key = `${state.what.replace(/-\d+/g, "")} ${problem.replace(/[\d.]+:1/, "")}`;
      if (!seen.has(key)) { seen.add(key); await t.fail("keyboard", `${label}: Tab to ${state.what}: it ${problem}`, page); }
    }
  }
  return 500;
}

// In the page: uses every control of the results as the keys do (focus, then click or change) and returns those
// after which the focus was lost. Controls that are made anew by one of these are found by their text
async function useEveryControl() {
  const selector = "#outputSection button, #outputSection select, #outputSection input, #outputSection [role=button]:not(circle, rect)";
  const controls = () => [...document.querySelectorAll(selector)].filter(el => el.checkVisibility() && !el.disabled && !el.matches(".help-btn, [id^=export], .export-btn"));
  const signature = el => [el.localName, el.id, el.className, el.localName === "select" ? "" : el.textContent.trim(), el.dataset.target].join(" ");
  const lost = [];
  for (const sig of new Set(controls().map(signature))) {
    const el = controls().find(el => signature(el) === sig);
    if (!el) continue;
    el.focus();
    if (el.localName === "select") {
      el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else el.click();
    await new Promise(resolve => setTimeout(resolve, 100));
    const now = document.activeElement;
    if (!now || now === document.body || !now.checkVisibility({ visibilityProperty: true }) || now.disabled || now.closest("[inert]"))
      lost.push(`${el.localName}${el.id ? "#" + el.id : ""} “${el.textContent.trim().slice(0, 30)}”`);
  }
  return lost;
}

// Steps of the keyboard check on one page
function keyboard(t, page) {
  const settle = () => sleep(120);
  const focus = selector => page.evaluate(selector => {
    const el = [...document.querySelectorAll(selector)].find(el => el.checkVisibility());
    if (!el) throw new Error(`no element ${selector} on screen`);
    el.focus();
    if (document.activeElement !== el) throw new Error(`${selector} does not take the focus`);
  }, selector);
  return {
    focus,
    settle,
    async key(selector, key = "Enter", modifiers) { await focus(selector); await page.press(key, modifiers); await settle(); },
    async press(key, modifiers) { await page.press(key, modifiers); await settle(); },
    async expect(what, selector) {
      const wrong = await page.evaluate(selector => {
        const el = document.activeElement;
        if (!el || el === document.body) return "the page as a whole";
        return el.checkVisibility({ visibilityProperty: true }) && !el.disabled && !el.closest("[inert]") && (!selector || el.matches(selector))
          ? null : el.outerHTML.slice(0, 90);
      }, selector ?? null);
      if (wrong) await t.fail("keyboard", `${what}: the focus is on ${wrong}${selector ? `, not on ${selector}` : ""}`, page);
    },
    async check(what, fn) { if (!await page.evaluate(fn)) await t.fail("keyboard", what, page); },
    async step(what, fn) { try { await fn(); } catch (e) { await t.fail("keyboard", `${what}: ${e.message}`, page); } },
  };
}

// Each plot with points is one Tab stop: one press passes it. On a point the arrow keys, Home and End go from point to
// point, the tooltip and the focus ring follow, and neither the page nor the forest plot moves
// What has points, what has pages (with its menu of the page size and its bar), and in which the arrow keys are tried
const STANDARD_PLOTS = { paged: "forestPlot", size: "forestPageSize", nav: "forestNav", needed: ["forestPlot", "funnelPlot", "caterpillarPlot"], walk: ["forestPlot", "caterpillarPlot"] };
const NETWORK_PLOTS = { paged: "networkForestPlot", size: "netForestPageSize", nav: "netForestNav", needed: ["networkGraph", "networkForestPlot", "networkRankPlot", "networkFunnelPlot"], walk: ["networkGraph", "networkForestPlot", "networkRankPlot", "networkFunnelPlot"] };

async function pointsByKeys(t, page, kb, { paged, size: sizeId, nav, needed, walk } = STANDARD_PLOTS) {
  await page.evaluate(colourTools);
  // Two pages, so that a key that also turns the forest plot is noticed: the step before this one changes every list
  const forestPage = await page.evaluate((sizeId, nav) => {
    const size = document.getElementById(sizeId);
    size.value = "20"; size.dispatchEvent(new Event("change", { bubbles: true }));
    return document.getElementById(nav).textContent.match(/Page \d+ of \d+/)?.[0];
  }, sizeId, nav);
  if (forestPage !== "Page 1 of 2") await t.fail("keyboard", `the forest plot shows ${forestPage}, not page 1 of 2`, page);
  const plots = await page.evaluate(() => [...document.querySelectorAll("#outputSection svg")]
    .filter(svg => svg.querySelector("[tabindex]") && svg.checkVisibility()).map(svg => svg.id));
  if (!needed.every(id => plots.includes(id))) await t.fail("keyboard", `plots with points: ${plots.join(" ")}`, page);
  for (const id of plots) {
    const stops = await page.evaluate(id => document.querySelectorAll(`#${id} [tabindex="0"]`).length, id);
    if (stops !== 1) { await t.fail("keyboard", `${id}: ${stops} Tab stops`, page); continue; }
    await kb.focus(`#${id} [tabindex="0"]`);
    await kb.press("Tab");
    if (await page.evaluate(id => !!document.activeElement.closest(`#${id}`), id)) await t.fail("keyboard", `${id}: Tab does not pass the plot`, page);
    await kb.press("Tab", { shift: true });
    await kb.expect(`${id}: Shift+Tab back to the plot`, `#${id} [tabindex="0"]`);
  }
  // Where the focus is among the points, what the tooltip says and what has scrolled
  const state = () => page.evaluate(nav => {
    const el = document.activeElement, points = [...el.ownerSVGElement?.querySelectorAll("[tabindex]") ?? []];      // none: the focus is lost
    const tt = document.getElementById("tooltip"), r = el.getBoundingClientRect(), tip = tt.getBoundingClientRect();
    const words = s => (s ?? "").replace(/[\s,]/g, "");
    const scrolled = [document.scrollingElement, document.getElementById("appLayout"), el.closest(".plot-scroll")].map(e => `${e?.scrollLeft} ${e?.scrollTop}`);
    return { at: points.indexOf(el), last: points.length - 1, stops: points.filter(p => p.tabIndex === 0).map(p => points.indexOf(p)).join(), scrolled: scrolled.join(),
      tip: tt.style.opacity === "1" && words(tt.textContent).startsWith(words(el.getAttribute("aria-label").split(",")[0])) && Math.abs(tip.top - r.top) < 120,
      page: document.getElementById(nav).textContent.match(/Page \d+/)?.[0] };
  }, nav);
  // A plot that is wider than its place: on its box ← and → scroll it, and do not turn the page, also at the end. Without the focus there they turn the page
  const box = () => page.evaluate((paged, nav) => { const b = document.getElementById(paged).parentElement;
    return { left: b.scrollLeft, end: b.scrollLeft >= b.scrollWidth - b.clientWidth - 1, stop: b.matches("[data-scrollbox]"), page: document.getElementById(nav).textContent.match(/Page \d+/)?.[0] }; }, paged, nav);
  await page.evaluate(paged => { document.getElementById(paged).parentElement.style.width = "400px"; }, paged);
  await page.waitFor("the box of the forest plot that scrolls", paged => document.getElementById(paged).parentElement.matches("[data-scrollbox]"), { args: [paged] });
  await kb.focus(`.plot-scroll:has(> #${paged})`);
  await kb.press("ArrowRight");
  await page.waitFor("the forest plot to scroll", paged => document.getElementById(paged).parentElement.scrollLeft > 0, { ms: 3000, args: [paged] }).catch(() => {});
  const scrolled = await box();
  if (!(scrolled.left > 0) || scrolled.page !== "Page 1") await t.fail("keyboard", `→ on the box of the forest plot: scrolled ${scrolled.left} px, ${scrolled.page}`, page);
  await page.evaluate(paged => { document.getElementById(paged).parentElement.scrollTo({ left: 1e4, behavior: "instant" }); }, paged);
  await kb.press("ArrowRight");
  await kb.settle();
  const atEnd = await box();
  if (!atEnd.end || atEnd.page !== "Page 1") await t.fail("keyboard", `→ at the end of the box of the forest plot: ${atEnd.page}`, page);
  await page.evaluate(paged => { const b = document.getElementById(paged).parentElement; b.style.width = ""; b.scrollTo({ left: 0, behavior: "instant" }); document.activeElement.blur(); }, paged);
  for (const [key, want] of [["ArrowRight", "Page 2"], ["ArrowLeft", "Page 1"]]) {
    await kb.press(key);
    const { page: now } = await box();
    if (now !== want) await t.fail("keyboard", `${key} without the focus on a plot: ${now}, not ${want}`, page);
  }
  for (const id of walk) {
    // Out of the way: where the page scrolls under a resting mouse, what it then stands on loses the pointer, and the tooltip goes
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    await page.evaluate(id => document.querySelector(`#${id} [tabindex="0"]`).scrollIntoView({ block: "center", behavior: "instant" }), id);
    await kb.focus(`#${id} [tabindex="0"]`);
    await kb.press("Home");
    const { last, page: shown } = await state();
    let before = (await state()).scrolled;
    for (const [key, at] of [["ArrowRight", 1], ["ArrowDown", 2], ["ArrowLeft", 1], ["ArrowUp", 0], ["ArrowUp", 0], ["ArrowLeft", 0], ["End", last], ["ArrowDown", last], ["ArrowRight", last], ["Home", 0], ["ArrowDown", 1]]) {
      await kb.press(key);
      const now = await state(), ring = (await page.evaluate(focusState))?.problems ?? ["is not on the page"];
      if (now.at !== at || now.stops !== String(at)) await t.fail("keyboard", `${id}: ${key} goes to point ${now.at}, the stop is ${now.stops}, not ${at}`, page);
      if (!now.tip) await t.fail("keyboard", `${id}: the tooltip does not follow ${key}`, page);
      if (ring.length) await t.fail("keyboard", `${id}: the point after ${key} ${ring.join(", ")}`, page);
      if (now.page !== shown) await t.fail("keyboard", `${id}: ${key} turns the forest plot to ${now.page}`, page);
      // End and Home may scroll to a point that is out of the window; a step between neighbours in view does not
      if (!["End", "Home"].includes(key) && before !== null && now.scrolled !== before) await t.fail("keyboard", `${id}: ${key} scrolls`, page);
      before = key === "End" || key === "Home" ? (await state()).scrolled : now.scrolled;
    }
    await kb.press("Escape");
    const hidden = await page.evaluate(id => document.getElementById("tooltip").style.opacity === "0" && !!document.activeElement.closest(`#${id}`), id);
    if (!hidden) await t.fail("keyboard", `${id}: Escape does not hide the tooltip of a point, or takes its focus`, page);
    await page.evaluate(id => document.querySelectorAll(`#${id} [tabindex]`)[4].setAttribute("data-probe", ""), id);
    await page.clickOn("[data-probe]");
    await kb.settle();
    await kb.expect(`${id}: a click on a point`, "[data-probe]");
    if ((await state()).stops !== "4") await t.fail("keyboard", `${id}: the point that was clicked is not the one stop`, page);
    await page.evaluate(() => document.querySelector("[data-probe]").removeAttribute("data-probe"));
  }
}

// Twenty-five studies, so that the plots have more than one page
async function manyStudies(page) {
  await page.chooseType("GENERIC");
  await page.evaluate(() => {
    const table = document.getElementById("inputTable");
    [...table.rows].slice(1).forEach(row => row.remove());
    for (let i = 1; i <= 25; i++) {
      document.getElementById("addStudy").click();
      const inputs = table.rows[table.rows.length - 1].querySelectorAll("input");
      [`Study ${i}`, ((i % 7) / 10).toFixed(2), "0.04"].forEach((value, j) => { inputs[j].value = value; inputs[j].dispatchEvent(new Event("input", { bubbles: true })); });
    }
  });
}

// check "keyboard": everything can be reached and used with the keys, the focus is seen and never lost
async function checkKeyboard(t, dir) {
  const csv = join(dir, "audit.csv");
  writeFileSync(csv, AUDIT_CSV);
  const page = await Page.open(t.browser, t.url);
  const k = keyboard(t, page), seen = new Set();
  await fillEverything(page);
  await sleep(300);

  // Pages of their own, side by side: each has its own storage and its own focus
  const onInput = async () => {
    await k.step("Tab through the input page", async () => {
      await k.focus(".skip-link");
      await tabThrough(t, page, "input", seen);
    });
    for (const id of ["robGridBtn", "variablesPanelBtn", "advancedSettingsBtn"]) await k.step(id, async () => {
      const panel = await page.evaluate(id => document.getElementById(id).dataset.popover, id);
      await k.key(`#${id}`);
      await k.expect(`${id} opened with Enter`, `#${panel} *`);
      await tabThrough(t, page, panel, seen, () => !document.activeElement.closest(".settings-popover"));
      await k.check(`${panel} stays open after the focus has left it with Tab`, () => !document.querySelector(".settings-popover:not([hidden])"));
      await k.key(`#${id}`);
      await k.press("Escape");
      await k.expect(`Escape in ${panel}`, `#${id}`);
    });
    await k.step("help", async () => {
      await k.key('[data-help="keyboard.shortcuts"]');
      await k.expect("the help opened", ".help-popover-close");
      await k.press("Escape");
      await k.expect("Escape in the help", '[data-help="keyboard.shortcuts"]');
      await k.key("#variablesPanelBtn");
      await k.key('#variablesPanel [data-help="input.moderators"]');
      await k.press("Escape");
      await k.check("Escape in the help closes the panel under it too", () => !document.getElementById("variablesPanel").hidden);
      await k.expect("Escape in the help over a panel", '[data-help="input.moderators"]');
      await k.press("Escape");
      await k.expect("Escape in the panel", "#variablesPanelBtn");
    });
    await k.step("Alt+arrows", async () => {
      await k.focus("#inputTable tr:nth-child(3) td:nth-child(2) input");
      for (const [key, row] of [["ArrowDown", 4], ["ArrowDown", 5], ["ArrowUp", 4], ["ArrowUp", 3]]) {
        await k.press(key, { alt: true });
        await k.expect(`Alt+${key}`, `#inputTable tr:nth-child(${row}) td:nth-child(2) input`);
      }
    });
    await k.step("effect type", async () => {
      await k.key("#effectType", "ArrowDown");
      await k.expect("another effect type", "#effectType");
      await page.chooseType("SMD");
    });
    await k.step("deleting rows", async () => {
      await k.key("#inputTable tr:nth-child(3) .remove-btn");
      await k.expect("a row removed with Enter", "#undoToastBtn");
    await k.check("the time bar of Undo runs on while the time waits", () => getComputedStyle(document.querySelector("#undoToast .undo-toast-bar")).animationPlayState === "paused");
      await k.press("Tab");
      await k.expect("Tab from Undo", "#inputTable .remove-btn");
      await k.key("#inputTable tr:nth-child(4) .remove-btn");
      await k.expect("another row removed", "#undoToastBtn");
      await sleep(5200);
      await k.check("Undo runs out while it has the focus", () => !document.getElementById("undoToast").hidden);
      await k.press("Enter");
      await k.expect("Undo", "#inputTable .remove-btn");
      await page.clickOn("#inputTable tr:nth-child(3) .remove-btn");
      await k.settle();
      await k.expect("a row removed with the mouse", "#inputTable .remove-btn");
      await k.key("#inputTable tr:nth-child(2) .clear-btn");
      await k.expect("a row cleared", "#undoToastBtn");
      await k.press("Escape");
      await k.expect("Escape on Undo", "#inputTable *");
      await k.key("#inputTable tr:nth-child(2) td:nth-child(2) input", "C", { ctrl: true, shift: true });
      await k.expect("the table cleared", "#undoToastBtn");
      await k.press("Enter");
      await k.expect("the table brought back", "#inputTable input");
    });
    await k.step("removing moderators", async () => {
      await k.key("#inputTable .remove-mod-btn");
      await k.expect("a column removed", "#undoToastBtn");
      await k.press("Enter");
      await k.expect("the column brought back");
      for (const tags of ["interactionTags", "scaleModTags", "modTags", "robDomainTags"]) {
        if (await page.evaluate(() => document.getElementById("variablesPanel").hidden)) await k.key("#variablesPanelBtn");
        await k.key(`#${tags} button`);
        if (await page.evaluate(() => document.activeElement.id === "undoToastBtn")) await k.press("Tab");
        await k.expect(`a tag removed from ${tags}`, "#variablesPanel *");
      }
      await k.press("Escape");
    });
    await k.step("run", async () => {
      await page.loadExample("SMD");
      await sleep(200);
      await k.key("#run");
      await page.waitFor("the run", () => !document.getElementById("run").disabled);
      await sleep(250);
      await k.expect("Enter on Run", "#outputSection .section-title");
      await k.check("the end of the run is not announced", () => document.getElementById("announcer").textContent.includes("Analysis complete"));
      await k.key("#toggleInput");
      await k.key("#inputTable td input", "Enter", { ctrl: true });
      await page.waitFor("the run", () => !document.getElementById("run").disabled);
      await sleep(250);
      await k.expect("Ctrl+Enter in a cell", "#outputSection .section-title");
    });
    await k.step("tour", async () => {
      await k.key("#toggleAbout");
      await k.key("#replayTourLink");
      await sleep(600);
      await k.expect("the tour started", ".onboarding-tip button");
      await k.press("Escape");
      await k.expect("the tour ended");
    });
    await k.step("import preview", async () => {
      for (const [button, key] of [["#previewCancel", "Enter"], ["#previewImport", "Escape"], ["#previewImport", "Enter"]]) {
        await giveFile(page, "#csvFile", csv);
        await page.waitFor("the preview", () => document.getElementById("importPreview").style.display !== "none");
        await k.key(button, key);
        await k.expect(`${key} on ${button}`);
      }
    });
    await k.step("draft banner", async () => {
      await sleep(1400);                                                    // saved 1.2 s after the last change
      await page.reload();
      await k.key("#draftDismiss");
      await k.expect("the draft banner closed");
    });
    await checkNoErrors(t, page, "keyboard", "keyboard");
    await page.close();
  };
  const onResults = async () => {
    const big = await Page.open(t.browser, t.url), kb = keyboard(t, big);
    await kb.step("results", async () => {
      await manyStudies(big);
      await big.setValue("#forestPageSize", "20");
      await big.run();
      await big.openSections();
      await sleep(600);
      await kb.focus(".skip-link");
      await tabThrough(t, big, "results", seen, () => !!document.activeElement.closest("circle, rect, .jump-pill-btn") && (window.auditPoints = (window.auditPoints ?? 0) + 1) > 40);
      await kb.focus(".skip-link");
      await kb.press("Tab");
      await kb.key("#forestNext");
      await kb.expect("the next page of the forest plot", "#forestNav button");
      await kb.key("#forestPrev");
      await kb.expect("the page before", "#forestNav button");
      await big.evaluate(() => { document.activeElement.blur(); document.getElementById("appLayout").scrollTo(0, 0); });
      await kb.press("ArrowDown");
      await sleep(300);
      await kb.check("the down arrow turns the page of the forest plot instead of scrolling", () => document.getElementById("forestNav").textContent.includes("Page 1"));
      await kb.key("#exportReportHTML");
      await big.waitFor("the report", () => !document.getElementById("exportReportHTML").disabled);
      await kb.settle();
      await kb.expect("Export HTML", "#exportReportHTML");
      await kb.key('.jump-pill-btn');
      await kb.expect("a button of the jump list", "summary");
      for (const lost of await big.evaluate(useEveryControl)) await t.fail("keyboard", `results: the focus is lost after ${lost}`, big);
    });
    await kb.step("points of the plots", () => pointsByKeys(t, big, kb));
    await kb.step("permutation test", async () => {
      await big.addModerator("year", Array.from({ length: 25 }, (_, i) => 2000 + i));
      await big.run();
      await big.openSections();
      await kb.key("#permRunBtn");
      await kb.expect("the permutation test started", "#permCancelBtn, #permRunBtn");
      await big.waitFor("the permutation test", () => document.getElementById("permResults").textContent.trim() !== "");
      await sleep(250);
      await kb.expect("the permutation test done", "#permRunBtn");
      await kb.check("the end of the permutation test is not announced", () => document.getElementById("announcer").textContent.includes("permutation test is done"));
    });
    await kb.step("GOSH", async () => {
      await kb.key("#goshRun");
      await big.waitFor("GOSH", () => document.getElementById("goshProgress").hidden);
      await kb.settle();
      await kb.expect("GOSH", "#goshRun");
    });
    await checkNoErrors(t, big, "keyboard", "keyboard, results");
    await big.close();
  };
  const onMultivariate = async () => {
    const full = await Page.open(t.browser, t.url, { scheme: "dark", before: `Storage.prototype.setItem = () => { throw new Error("full"); };` });
    const k2 = keyboard(t, full);
    await k2.step("save notice", async () => {
      await full.loadExample("SMD");
      await full.waitFor("the notice", () => !document.getElementById("saveNotice").hidden);
      await k2.key("#saveNoticeDismiss");
      await k2.expect("the save notice closed", "#saveSession");
    });
    await k2.step("multivariate", async () => {
      await k2.key("#modeMultivariate");
      await fillMultivariate(full);
      await k2.key("#mvVariablesPanelBtn");
      await addMVModerator(full);
      await k2.key("#mvModTags button");
      await k2.press("Tab");
      await k2.expect("a moderator removed", "#mvVariablesPanel *");
      await k2.press("Escape");
      await k2.expect("Escape in the panel", "#mvVariablesPanelBtn");
      await k2.key("#mvSettingsBtn");
      await k2.press("Escape");
      await k2.expect("Escape in the settings", "#mvSettingsBtn");
      await k2.focus(".skip-link");
      await tabThrough(t, full, "multivariate input, dark", seen);
      await k2.key("#mvTableBody tr:nth-child(2) .remove-btn");
      await k2.expect("a multivariate row removed", "#undoToastBtn");
      await k2.press("Enter");
      await k2.expect("Undo", "#mvTableBody .remove-btn");
      await k2.key("#run");
      await full.waitFor("the run", () => !document.getElementById("run").disabled);
      await sleep(250);
      await k2.expect("Enter on Run", "#outputSection .section-title");
      await full.openSections();
      await k2.focus(".skip-link");
      for (const lost of await full.evaluate(useEveryControl)) await t.fail("keyboard", `multivariate results: the focus is lost after ${lost}`, full);
      await tabThrough(t, full, "multivariate results, dark", seen, () => !!document.activeElement.closest("circle, rect") && (window.auditPoints = (window.auditPoints ?? 0) + 1) > 20);
    });
    await checkNoErrors(t, full, "keyboard", "keyboard, multivariate");
    await full.close();
  };
  const onNetwork = async () => {
    const net = await Page.open(t.browser, t.url), kn = keyboard(t, net);
    const cell = (row, column) => `#netTableBody tr:nth-child(${row}) td:nth-child(${column}) input`;
    await kn.step("network input", async () => {
      await fillNetwork(net, NETWORK_ARMS);
      await kn.focus(".skip-link");
      const visited = await tabThrough(t, net, "network input", seen);
      if (visited < 6 * NETWORK_ARMS.length) await t.fail("keyboard", `Tab reaches ${visited} stops on the network input page`, net);
      await kn.key("#netSettingsBtn");
      await kn.expect("the network settings opened with Enter", "#netSettings *");
      await tabThrough(t, net, "netSettings", seen, () => !document.activeElement.closest(".settings-popover"));
      await kn.check("netSettings stays open after the focus has left it with Tab", () => !document.querySelector(".settings-popover:not([hidden])"));
      await kn.key("#netSettingsBtn");
      await kn.press("Escape");
      await kn.expect("Escape in netSettings", "#netSettingsBtn");
      await kn.key("#netMeasure", "ArrowDown");
      await kn.expect("another measure", "#netMeasure");
      await net.setValue("#netMeasure", "OR");
    });
    await kn.step("network table", async () => {
      await kn.focus(cell(3, 3));
      for (const [key, row] of [["ArrowDown", 4], ["ArrowDown", 5], ["ArrowUp", 4], ["ArrowUp", 3]]) {
        await kn.press(key, { alt: true });
        await kn.expect(`network table, Alt+${key}`, cell(row, 3));
      }
      await kn.key("#netTableBody tr:nth-child(3) .remove-btn");
      await kn.expect("a network row removed with Enter", "#undoToastBtn");
      await kn.press("Tab");
      await kn.expect("Tab from Undo of a network row", "#netTableBody .remove-btn");
      await kn.key("#netTableBody tr:nth-child(4) .remove-btn");
      await kn.press("Enter");
      await kn.expect("Undo of a network row", "#netTableBody .remove-btn");
      await kn.key("#netTableBody tr:nth-child(2) .clear-btn");
      await kn.expect("a network row cleared", "#undoToastBtn");
      await kn.press("Escape");
      await kn.expect("Escape on Undo of a network row", "#netTable *");
      await kn.key(cell(2, 3), "C", { ctrl: true, shift: true });
      await kn.expect("the network table cleared", "#undoToastBtn");
      await kn.press("Enter");
      await kn.expect("the network table brought back", "#netTable input");
    });
    await kn.step("reported effects", async () => {
      await fillNetwork(net, NETWORK_ARMS);
      await kn.key("#netData", "ArrowDown");
      await kn.expect("the data changed with a key", "#netData");
      await fillEffects(net);
      await kn.focus("#netMeasure");
      await kn.press("Tab");
      await kn.press("Tab");
      await kn.check("Tab stops at the menu that hazard ratios lock", () => document.activeElement.id !== "netData" && document.getElementById("netData").disabled);
      await kn.focus(cell(3, 7));
      await kn.press("ArrowUp", { alt: true });
      await kn.expect("reported effects, Alt+ArrowUp", cell(2, 7));
      await kn.key("#netTableBody tr:nth-child(2) .remove-btn");
      await kn.expect("a comparison removed with Enter", "#undoToastBtn");
      await kn.press("Enter");
      await kn.expect("Undo of a comparison", "#netTableBody .remove-btn");
      await kn.focus("#netAddRow");
      const visited = await tabThrough(t, net, "reported effects", seen);
      if (visited < 9 * EFFECT_ROWS.length) await t.fail("keyboard", `Tab reaches ${visited} stops with reported effects`, net);
    });
    await kn.step("network results", async () => {
      await fillNetwork(net, NETWORK_ARMS);
      await kn.key("#run");
      await net.waitFor("the run", () => !document.getElementById("run").disabled);
      await sleep(250);
      await kn.expect("Enter on Run in Network mode", "#outputSection .section-title");
      for (const id of ["netLeagueSection", "netRankingSection", "netContributionSection", "netLeaveOneOutSection", "netInconsistencySection", "netStudySection"]) {
        const open = () => net.evaluate(id => document.getElementById(id).open, id);
        await kn.key(`#${id} > summary`);
        const first = await open();
        await kn.press("Enter");
        if (!first || await open()) await t.fail("keyboard", `${id}: Enter on its heading does not open and close it`, net);
      }
      await net.openSections();
      await sleep(300);
      await kn.focus(".skip-link");
      await tabThrough(t, net, "network results", seen);
      for (const lost of await net.evaluate(useEveryControl)) await t.fail("keyboard", `network results: the focus is lost after ${lost}`, net);
      // A table that is wider than its box: ← and → scroll it and leave the page of the forest plot
      await net.setValue("#netForestPageSize", "20");
      await net.evaluate(() => { document.querySelector("#netLeague .net-scroll").style.width = "400px"; });
      await net.waitFor("the box of the league table that scrolls", () => document.querySelector("#netLeague .net-scroll[data-scrollbox]"));
      await kn.focus("#netLeague .net-scroll");
      await kn.press("ArrowRight");
      await net.waitFor("the league table to scroll", () => document.querySelector("#netLeague .net-scroll").scrollLeft > 0, { ms: 3000 }).catch(() => {});
      await kn.check("→ on the box of the league table does not scroll it, or turns the page of the forest plot",
        () => document.querySelector("#netLeague .net-scroll").scrollLeft > 0 && document.getElementById("netForestNav").textContent.includes("Page 1 of 2"));
      await net.evaluate(() => { document.querySelector("#netLeague .net-scroll").style.width = ""; });
    });
    await kn.step("points of the network plots", () => pointsByKeys(t, net, kn, NETWORK_PLOTS));
    await checkNoErrors(t, net, "keyboard", "keyboard, network");
    await net.close();
  };
  await sideBySide([onInput, onResults, onMultivariate, onNetwork]);
}

// ── Fit ──────────────────────────────────────────────────────────────────────
// check "fit": at every window size nothing is cut off, lies on top of something else or is outside the window, over all
// elements of every page and panel. What is wider than its place may scroll in a box of its own, which then says so (it
// fades out on that side), takes the focus and has a name. check "target-size": below a wide window, what can be tapped
// is at least 24 by 24 px, or has that much room (WCAG 2.2, 2.5.8).

// In the page
function layoutProblems() {
  const problems = [], W = document.documentElement.clientWidth, H = window.innerHeight;
  const name = el => `${el.localName}${el.id ? "#" + el.id : ""}${el.classList[0] ? "." + el.classList[0] : ""} in #${el.parentElement?.closest("[id]")?.id ?? "body"}`;
  const said = el => (el.textContent || el.value || "").replace(/\s+/g, " ").trim().slice(0, 30);
  const shown = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // Not checked: what is only there for a screen reader, the skip link while it waits off screen, and what is inside a drawing
  const unseen = new Map(), hidden = el => !!el && (unseen.get(el) ?? unseen.set(el, css(el).clipPath === "inset(50%)" || hidden(el.parentElement)).get(el));
  const skip = el => el.closest(".visually-hidden, .onb-live, .skip-link:not(:focus), [inert]") || el.parentElement?.closest("svg") || hidden(el);
  const style = new Map(), css = el => style.get(el) ?? style.set(el, getComputedStyle(el)).get(el);
  const clips = o => o === "hidden" || o === "clip", scrolls = o => o === "auto" || o === "scroll";
  // The part of a rectangle of el that can be seen or scrolled to, what cuts it, and the layer it is painted in
  const place = (el, rect) => {
    let { left, right, top, bottom } = rect, cut = null, layer = null;
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const s = css(a);
      if (a !== el) {
        const b = a.getBoundingClientRect();
        if (clips(s.overflowX) && !cut && (left < b.left - 1.5 || right > b.right + 1.5)) cut = a;
        if (clips(s.overflowY) && !cut && (top < b.top - 1.5 || bottom > b.bottom + 1.5)) cut = a;
        if (s.overflowX !== "visible") { left = Math.max(left, b.left); right = Math.min(right, b.right); }
        if (s.overflowY !== "visible") { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); }
      }
      if (s.position === "fixed" || s.position === "sticky") { layer ??= a; if (s.position === "fixed") break; }
    }
    return { left, right, top, bottom, cut, layer, seen: right - left > 1 && bottom - top > 1 };
  };
  const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
  const items = [];                                                    // text and controls, to find what overlaps
  for (const el of document.body.querySelectorAll("*")) {
    if (skip(el) || el.closest("option, optgroup, script, style") || !shown(el)) continue;
    const s = css(el), r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const text = ownText(el), control = el.matches("button, input:not([type=hidden], [type=file]), select, textarea, summary");
    const at = () => `${name(el)} “${said(el)}”`;
    // Text that its own box cuts off, with an ellipsis or without. A field is cut off if even a short value does not fit
    if (el.matches("input[type=text], input:not([type])")) {
      if (el.value.length <= 8 && el.scrollWidth > el.clientWidth + 1) problems.push(`${at()} cuts off the value “${el.value}”`);
    } else if (!el.matches("select, textarea, svg, input") && el.textContent.trim()) {
      // A button of the jump list may be shortened: the heading of the section is on screen
      const elsewhere = el.matches(".jump-pill-btn") && [...document.querySelectorAll(".results-section > summary")].some(h => h.textContent.includes(el.textContent));
      if (!elsewhere && ((clips(s.overflowX) && el.scrollWidth > el.clientWidth + 1) || (clips(s.overflowY) && el.scrollHeight > el.clientHeight + 2)))
        problems.push(`${at()} cuts off its text`);
    }
    // Sideways scrolling: said, reachable and named
    if (scrolls(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && !el.matches("input, textarea, select, #appLayout, #jumpPill")) {
      if (el.tabIndex < 0 || !el.hasAttribute("tabindex")) problems.push(`${name(el)} scrolls sideways, but does not take the focus`);
      else if (!el.getAttribute("aria-label") || !["region", "group"].includes(el.getAttribute("role"))) problems.push(`${name(el)} scrolls sideways, but has no role and name`);
      if ((s.maskImage || s.webkitMaskImage) === "none") problems.push(`${name(el)} scrolls sideways, but nothing shows that there is more`);
    }
    // A panel that lies over the page is inside the window, and scrolls if it is higher than it
    if (s.position === "fixed" && el.textContent.trim()) {
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) problems.push(`${name(el)} reaches outside the window (${Math.round(r.left)}, ${Math.round(r.top)} to ${Math.round(r.right)}, ${Math.round(r.bottom)})`);
      if (el.scrollHeight > el.clientHeight + 2 && !scrolls(s.overflowY) && s.overflowY !== "visible") problems.push(`${name(el)} is higher than its box and does not scroll`);
    }
    if (!text.length && !control && !el.matches("table, svg, img")) continue;
    const p = place(el, r);
    if (p.cut) problems.push(`${at()} is cut off by ${name(p.cut)}`);
    else if (p.seen && (p.left < -1 || p.right > W + 1)) problems.push(`${at()} is outside the window`);
    if (control && p.seen && !el.matches("summary")) items.push({ el, ...p });
    for (const node of text) {
      if (el.matches("select, textarea")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        const q = place(el, rect);
        if (q.cut && !p.cut) problems.push(`${at()}: text is cut off by ${name(q.cut)}`);
        if (q.seen) items.push({ el, ...q });
      }
    }
  }
  items.sort((a, b) => a.top - b.top);
  const free = navigator.userAgent.includes("Firefox") ? 5.5 : 4;        // px of a box above and below its text
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length && items[j].top < items[i].bottom - free; j++) {
    const a = items[i], b = items[j];
    if (a.layer !== b.layer || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2.5 && Math.min(a.bottom, b.bottom) - b.top > free)
      problems.push(`${name(a.el)} “${said(a.el)}” and ${name(b.el)} “${said(b.el)}” overlap by ${(Math.min(a.bottom, b.bottom) - b.top).toFixed(1)} px`);
  }
  const layout = document.getElementById("appLayout");
  if (layout.scrollWidth > layout.clientWidth + 1 || document.documentElement.scrollWidth > W) problems.push("the page scrolls sideways");
  // What stays on screen must not cover Run or what has the focus
  const run = document.getElementById("run"), focus = document.activeElement;
  for (const id of ["undoToast", "saveNotice", "draftBanner", "csvWarning", "convergenceToast", "jumpPill"]) {
    const box = document.getElementById(id);
    if (!box || !shown(box)) continue;
    const b = box.getBoundingClientRect();
    for (const el of new Set([run, focus])) {
      if (!el || el === document.body || box.contains(el) || !shown(el)) continue;
      const q = place(el, el.getBoundingClientRect()), x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2;
      if (q.seen && x > b.left && x < b.right && y > b.top && y < b.bottom) problems.push(`#${id} covers ${name(el)}`);
    }
  }
  return [...new Set(problems)];
}

// In the page
function smallTargets() {
  const shown = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest("[inert]");
  const targets = [];
  for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden], [type=file]), select, textarea, summary")) {
    if (!shown(el) || el.closest("svg") || (el.matches("a") && getComputedStyle(el).display === "inline" && el.closest("p, li, td"))) continue;   // a link in a sentence
    const box = (el.matches("[type=checkbox]") && el.closest("label") ? el.closest("label") : el).getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    const by = el.matches(".help-btn") ? -(parseFloat(getComputedStyle(el, "::before").top) || 0) : 0;      // its area for a tap is larger
    const r = { left: box.left - by, right: box.right + by, top: box.top - by, bottom: box.bottom + by };
    // Only what can be tapped where it is: not under a panel, and not scrolled out of a box
    const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2, top = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y);
    if (top && (el.contains(top) || top.contains(el) || el.closest("label")?.contains(top))) targets.push({ el, r, x, y });
  }
  const small = r => r.right - r.left < 23.5 || r.bottom - r.top < 23.5;
  return targets.filter(t => small(t.r) && targets.some(o => o !== t && !o.el.contains(t.el) && !t.el.contains(o.el) && (
    Math.hypot(t.x - Math.max(o.r.left, Math.min(t.x, o.r.right)), t.y - Math.max(o.r.top, Math.min(t.y, o.r.bottom))) < 11.5
    || (small(o.r) && Math.hypot(t.x - o.x, t.y - o.y) < 23.5))))
    .map(({ el, r }) => `${el.localName}${el.id ? "#" + el.id : ""}.${el.classList[0] ?? ""} “${(el.textContent || el.ariaLabel || "").trim().slice(0, 25)}” in #${el.parentElement.closest("[id]")?.id} is ${Math.round(r.right - r.left)} by ${Math.round(r.bottom - r.top)} px with too little room`);
}

const LONG = {
  study: "Abdel-Rahman, Fernández-Castellanos & Vandenberghe-Oosterhuis (2019), multicentre trial, arm B",
  word: "Supercalifragilisticexpialidocious_trial_without_any_spaces_2021",
  groups: ["Specialist-delivered cognitive behavioural therapy in outpatient clinics", "Community-based psychosocial interventions delivered by lay health workers"],
  mods: ["baseline_symptom_severity_score_standardised", "publication_year_of_the_primary_report"],
};
const LONG_CSV = `study,a,b,c,d,group,a_very_long_moderator_column_name_from_the_file,note\n"${LONG.study}",1,19,2,18,${LONG.groups[1]},1234567.8901,a rather long note in free text\n${LONG.word},2,23,1,24,x,2,y\n`;

// ── Network mode ──
// A part of Linde 2016 (js/tests/crosscheck_network.json): as few studies as hold its 22 treatments in one network, and ten more, so that there are
// loops. Some names are long
const NETWORK_NAMES = {
  "Face-to-face CBT": "Face-to-face cognitive behavioural therapy delivered by specialists in outpatient clinics",
  "Face-to-face interpsy + SSRI": "Interpersonal_psychotherapy_together_with_a_selective_serotonin_reuptake_inhibitor",
  "Self-help CBT": "Self-help cognitive behavioural therapy with weekly telephone support",
  UC: "Usual care as provided by the general practitioner, with referral if needed",
};
const NETWORK_ARMS = (() => {
  const { rows } = JSON.parse(readFileSync(join(ROOT, "js/tests/crosscheck_network.json"), "utf8")).networks.find(n => n.name === "Linde 2016");
  const studies = new Map(), part = new Map(), top = x => part.has(x) ? top(part.get(x)) : x, chosen = [];
  rows.study.forEach((study, i) => studies.set(study, [...(studies.get(study) ?? []),
    { study, treatment: rows.treatment[i], events: String(rows.events[i]), n: String(rows.n[i]) }]));
  const seen = new Set();
  let more = 0;
  for (const arms of studies.values()) {
    const tops = new Set(arms.map(a => top(a.treatment)));
    if (!arms.some(a => !seen.has(a.treatment)) && tops.size < 2 && more++ >= 10) continue;
    chosen.push(arms);
    arms.forEach(a => seen.add(a.treatment));
    const [first, ...others] = tops;
    for (const other of others) part.set(other, first);
  }
  return chosen.flatMap((arms, i) => arms.map(a => ({ ...a, study: i ? a.study : LONG.study, treatment: NETWORK_NAMES[a.treatment] ?? a.treatment })));
})();
// With two arms that are left out, each with its message: a study with one arm, and a number that is none (the study goes on with its two other arms)
const NETWORK_ROWS = [...NETWORK_ARMS, { study: "A study with one arm", treatment: "Placebo", events: "3", n: "20" },
  ...["Placebo", "SSRI", "TCA"].map(treatment => ({ study: LONG.word, treatment, events: treatment === "TCA" ? "many" : "5", n: "20" }))];
const NETWORK_CSV = join(ROOT, "comparisons/data/network_data.csv");

// Reported effects: hazard ratios with a CI or an SE, long names, and every message about a study that is left out or does not fit
const EFFECT_ROWS = [
  [LONG.study, "A", "D", "0.72", "0.55", "0.94"], ["Two", "B", "D", "0.81", "0.64", "1.03"], ["Three", "A", "B", "0.90", "", "", "0.14"],
  ["Three arms", "A", "B", "0.95", "0.70", "1.29"], ["Three arms", "A", "C", "0.60", "0.44", "0.82"], ["Three arms", "B", "C", "1.10", "0.80", "1.51"],
  ["No upper limit", "C", "D", "1.05", "0.80"], ["Outside its CI", "C", "D", "0.90", "0.95", "1.30"], ["SE and CI differ", "B", "D", "0.80", "0.60", "1.07", "0.30"],
  ["A pair missing", "A", "B", "0.90", "0.70", "1.16"], ["A pair missing", "A", "D", "0.75", "0.58", "0.97"], [LONG.word, "A", "D", "-0.2", "", "", "0.1"],
  ["SEs that contradict", "A", "B", "0.9", "", "", "0.1"], ["SEs that contradict", "A", "C", "0.8", "", "", "0.9"], ["SEs that contradict", "B", "C", "0.9", "", "", "0.1"],
].map(([study, a, b, effect, ci_lo = "", ci_hi = "", se = ""]) => {
  const names = { A: Object.values(NETWORK_NAMES)[0], B: Object.values(NETWORK_NAMES)[1], C: "Drug C", D: "Placebo" };
  return { study, treat1: names[a], treat2: names[b], effect, ci_lo, ci_hi, se };
});

// Switches to Network mode and types these rows, { field: text }, into its table of study arms or of reported effects
const fillNetwork = (page, rows = NETWORK_ROWS, { measure = "OR", direction = "small" } = {}) => typeNetwork(page, "arms", rows, measure, direction);
const fillEffects = (page, rows = EFFECT_ROWS, { measure = "HR", direction = "small" } = {}) => typeNetwork(page, "effects", rows, measure, direction);
async function typeNetwork(page, data, rows, measure, direction) {
  await page.evaluate(() => document.getElementById("modeNetwork").click());
  await page.setValue("#netMeasure", measure);
  if (await page.evaluate(() => document.getElementById("netData").value) !== data) await page.setValue("#netData", data);
  await page.evaluate(rows => {
    const body = document.getElementById("netTableBody");
    body.replaceChildren();
    for (const values of rows) {
      document.getElementById("netAddRow").click();
      for (const [field, value] of Object.entries(values)) {
        const input = body.lastElementChild.querySelector(`input[data-field="${field}"]`);
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  }, rows);
  await page.setValue("#netDirection", direction);
  await sleep(300);                                                      // the messages wait for the typing to stop
}
// The rows of the network table as texts
const readNetwork = () => [...document.querySelectorAll("#netTableBody tr")].map(r => [...r.querySelectorAll("input")].map(i => i.value).join("|"));

// The OR example (results on the log scale) with long names, groups, clusters, two moderators and risk-of-bias domains
async function longData(page) {
  await page.loadExample("OR");
  await page.addModerator(LONG.mods[0], [1, 8, 4, 11, 7]);
  await page.addModerator(LONG.mods[1], [2000, 2001, 2004, 2005, 2009]);
  await page.evaluate(L => {
    const type = (el, value) => { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); };
    [...document.querySelectorAll("#inputTable tr")].slice(1).forEach((row, i) => {
      if (i < 2) type(row.querySelector("input"), [L.study, L.word][i]);
      type(row.querySelector(".group"), L.groups[i % 2]);
      type(row.querySelector(".cluster"), `Consortium ${i % 3}`);
    });
    for (const domain of ["Randomisation process", "Blinding of outcome assessment", "Selective reporting"]) {
      document.getElementById("robDomainInput").value = domain;
      document.getElementById("addRobDomain").click();
    }
  }, LONG);
}

// Every page and panel; calls look(name of the state)
async function visitPanels(page, csv, look) {
  const settle = () => sleep(200);
  const click = async selector => { await page.clickOn(selector); await settle(); };
  const toTop = () => page.evaluate(() => { for (const id of ["appLayout", "inputSection"]) document.getElementById(id).scrollTop = 0; });
  const popovers = async () => {
    for (const id of await page.evaluate(() => [...document.querySelectorAll("[data-popover]")].filter(b => b.checkVisibility()).map(b => b.id))) {
      await toTop();
      await click(`#${id}`);
      await look(id);
      await page.press("Escape");
    }
  };
  await settle();
  await look("as loaded");
  await longData(page);
  await settle();
  await look("input");
  await popovers();
  for (const help of ["input.session", "keyboard.shortcuts"]) {
    await toTop();
    await click(`.help-btn[data-help="${help}"]`);
    await look(`help ${help}`);
    await page.press("Escape");
  }
  await click("#inputTable tr:nth-child(3) .remove-btn");
  await look("a row removed");
  await click("#undoToastBtn");
  await page.setValue("#inputTable tr:nth-child(2) td:nth-child(2) input", "not a number");
  await sleep(300);
  await page.evaluate(() => document.getElementById("validationWarnings").scrollIntoView({ block: "end" }));
  await look("a value that is wrong");
  await page.setValue("#inputTable tr:nth-child(2) td:nth-child(2) input", "15");
  await toTop();
  await giveFile(page, "#csvFile", csv);
  await page.waitFor("the preview", () => document.getElementById("importPreview").style.display !== "none");
  await settle();
  await look("import preview");
  await page.press("Escape");
  await page.run();
  await page.openSections();
  await page.clickOn("#goshRun");
  await page.waitFor("the GOSH plot", () => document.getElementById("goshInfo").textContent.trim() !== "");
  await toTop();
  await look("results");
  // Further down, with the jump list and the section headings that stay at the top
  await page.evaluate(() => { document.getElementById("appLayout").scrollBy(0, 1500); });
  await sleep(350);
  await look("results, scrolled");
  await click("#toggleGuide");
  await page.waitFor("the guide", () => document.querySelector("#guidePanel .guide-content").textContent.trim().length > 100);
  await look("guide");
  await click("#toggleAbout");
  await look("about");
  await click("#replayTourLink");
  await openCard(page);
  for (const step of [1, 2, 3]) {
    await sleep(500);
    await look(`tour, step ${step}`);
    await click(".onb-btn-next");
  }
  await click("#toggleInput");
  await click("#modeMultivariate");
  await fillMultivariate(page);
  await click("#mvVariablesPanelBtn");
  await addMVModerator(page);
  await page.press("Escape");
  await page.evaluate(L => {
    for (const row of document.querySelectorAll("#mvTableBody tr")) {
      const [study, outcome] = row.querySelectorAll("input");
      for (const [el, value] of [[study, study.value === "1" ? L.study : study.value], [outcome, `${outcome.value === "PD" ? "Probing depth" : "Attachment level"} at twelve months`]]) {
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  }, LONG);
  await sleep(300);
  await look("multivariate input");
  await popovers();
  await page.run();
  await page.openSections();
  await toTop();
  await look("multivariate results");
  // A GLMM, with its notes
  await click("#toggleInput");
  await click("#modeStandard");
  await page.loadExample("OR");
  await page.setValue("#inputTable tr:nth-child(2) td:nth-child(1) input", LONG.study);
  await page.setValue("#tauMethod", "GLMM");
  await page.run();
  await page.openSections();
  await toTop();
  await look("results of a GLMM");
  // Network mode: 22 treatments, long names, and messages for arms that are left out
  await click("#toggleInput");
  await fillNetwork(page);
  await page.evaluate(() => document.getElementById("netValidationWarnings").scrollIntoView({ block: "end" }));
  await look("network input, the messages");
  await toTop();
  await popovers();
  await click('.help-btn[data-help="net.reference"]');
  await look("help net.reference");
  await page.press("Escape");
  await click("#netTableBody tr:nth-child(3) .remove-btn");
  await look("a network row removed");
  // Not a real click: the bar stays for 5 s, and looking at a table of this size can take longer on a busy computer
  await page.evaluate(() => document.getElementById("undoToastBtn").click());
  await toTop();
  await giveFile(page, "#csvFile", NETWORK_CSV);
  await page.waitFor("the preview", () => document.getElementById("importPreview").style.display !== "none");
  await settle();
  await look("network import preview");
  await page.press("Escape");
  await page.run();
  await page.openSections();
  await toTop();
  await look("network results");
  for (const [id, what] of [["netLeagueSection", "the league table"], ["netInconsistencySection", "inconsistency"]]) {
    await page.evaluate(id => document.getElementById(id).scrollIntoView({ block: "start", behavior: "instant" }), id);
    await sleep(350);
    await look(`network results, ${what}`);
  }
  await click("#toggleInput");
  await fillEffects(page);
  await toTop();
  await look("reported effects");
  await page.evaluate(() => document.getElementById("netValidationWarnings").scrollIntoView({ block: "end" }));
  await look("reported effects, the messages");
  await page.run();
  await page.openSections();
  await page.evaluate(() => document.getElementById("netStudySection").scrollIntoView({ block: "start", behavior: "instant" }));
  await sleep(350);
  await look("results of reported effects");
}

const SIZES = [
  [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 390, height: 600 }],
  // 683 by 384 at a scale of 2: a window of 1366 by 768 at 200% zoom
  [{ width: 1024, height: 768 }, { width: 1366, height: 768 }, { width: 844, height: 390 }, { width: 683, height: 384, scale: 2 }],
];

async function checkFit(t, dir, sizes) {
  const csv = join(dir, "long.csv");
  writeFileSync(csv, LONG_CSV);
  await Promise.all(sizes.map(async size => {
    const label = `${size.width}x${size.height}${size.scale ? " zoomed" : ""}`, found = new Set();
    const page = await Page.open(t.browser, t.url, size);
    const report = async (check, state, problems) => {
      for (const problem of problems) {
        const key = `${check} ${problem.replace(/“[^”]*”|\(.*\)|\d+/g, "")}`;
        if (!found.has(key)) { found.add(key); await t.fail(check, `${label}, ${state}: ${problem}`, page); }
      }
    };
    let state = "";
    try {
      await visitPanels(page, csv, async name => {
        state = name;
        if (t.wants("fit")) await report("fit", name, await page.evaluate(layoutProblems));
        if (t.wants("target-size") && size.width < 1366) await report("target-size", name, await page.evaluate(smallTargets));
      });
    } catch (e) { for (const check of ["fit", "target-size"].filter(t.wants)) await t.fail(check, `${label}, after ${state}: ${e.message}`, page); }
    await checkNoErrors(t, page, `${label}, console`, t.wants("fit") ? "fit" : "target-size");
    await page.close();
  }));
}

// check "large-text": the same, with every font twice as large, as "zoom text only" does: input and results
async function checkLargeText(t) {
  const views = [{ width: 390, height: 844 }, { width: 1366, height: 768 }].flatMap(size => [["", longData], ["network, ", fillNetwork], ["reported effects, ", fillEffects]].map(view => [size, ...view]));
  await Promise.all(views.map(async ([size, kind, fill]) => {
    const page = await Page.open(t.browser, t.url, size);
    const enlarge = () => page.evaluate(() => {
      const elements = [...document.querySelectorAll("body *")].filter(e => !e.dataset.enlarged);
      const sizes = elements.map(e => parseFloat(getComputedStyle(e).fontSize));   // all read before the first is changed
      elements.forEach((e, i) => { e.dataset.enlarged = 1; e.style.setProperty("font-size", `${2 * sizes[i]}px`, "important"); });
    });
    const look = async state => {
      await sleep(300);
      const problems = await page.evaluate(layoutProblems);
      if (problems.length) await t.fail("large-text", `${size.width} px, ${kind}${state}: ${problems.slice(0, 6).join("; ")}`, page);
    };
    await fill(page);
    await enlarge();
    await look("input");
    await page.run();
    await page.openSections();
    await enlarge();                                                      // what the run has made
    await look("results");
    await checkNoErrors(t, page, `${size.width} px, console`, "large-text");
    await page.close();
  }));
}

// check "tap": a finger on a point of a plot shows its tooltip inside the window, and it goes with the next swipe
async function checkTap(t) {
  const page = await Page.open(t.browser, t.url, { width: 390, height: 844 });
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await page.loadExample("SMD");
  await page.run();
  await page.openSections();
  const touch = (type, x, y) => page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const tooltip = () => page.evaluate(() => {
    const el = document.getElementById("tooltip"), r = el.getBoundingClientRect();
    return { shown: getComputedStyle(el).opacity === "1", text: el.textContent, left: r.left, right: r.right, width: innerWidth };
  });
  const points = async selectors => { for (const selector of selectors) {
    const at = await page.evaluate(selector => {
      const el = document.querySelector(selector);
      el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, selector);
    await sleep(200);
    await touch("touchStart", at.x, at.y);
    await touch("touchEnd");
    await sleep(350);
    const tapped = await tooltip();
    if (!tapped.shown || !tapped.text) await t.fail("tap", `${selector}: a tap shows no tooltip`, page);
    else if (tapped.left < 0 || tapped.right > tapped.width + 1) await t.fail("tap", `${selector}: the tooltip reaches out of the window (${Math.round(tapped.left)} to ${Math.round(tapped.right)} of ${tapped.width} px)`, page);
    await touch("touchStart", 200, 700);
    await touch("touchMove", 200, 500);
    await sleep(150);                                                    // at rest before the finger goes, or the page flings
    await touch("touchMove", 200, 500);
    await touch("touchEnd");
    await sleep(350);
    if ((await tooltip()).shown) await t.fail("tap", `${selector}: the tooltip stays after a swipe elsewhere`, page);
  } };
  await points(["#baujatPlot circle", "#influencePlot circle", "#qqPlot circle"]);
  await page.evaluate(() => document.getElementById("toggleInput").click());
  await fillNetwork(page);
  await page.run();
  await page.openSections();
  await points(["#networkGraph circle[tabindex]", "#networkForestPlot rect[tabindex]", "#networkRankPlot .rank-hit[tabindex]", "#networkFunnelPlot .funnel-point[tabindex]"]);
  await checkNoErrors(t, page, "console", "tap");
  await page.close();
}

// check "forced-colours": with the colours of the system, what is chosen can still be told from what is not
async function checkForcedColours(t) {
  const page = await Page.open(t.browser, t.url, { width: 1024, height: 768 });
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
  await page.loadExample("SMD");
  await page.run();
  await sleep(500);                                                      // the colours of a button change over a moment
  const alike = selectors => page.evaluate(selectors => selectors.filter(selector => {
    const chosen = document.querySelector(selector);
    const other = [...chosen.parentElement.children].find(e => e !== chosen && e.matches("button:not(.active)"));
    const probe = document.body.appendChild(document.createElement("div"));
    probe.style.background = "Canvas";
    const rgb = colour => colour.match(/[\d.]+/g).map(Number);
    const canvas = rgb(getComputedStyle(probe).backgroundColor);
    probe.remove();
    // What is seen: a background that lets the canvas through almost entirely is no difference
    const seen = e => { const [r, g, b, a = 1] = rgb(getComputedStyle(e).backgroundColor); return [r, g, b].map((v, i) => a * v + (1 - a) * canvas[i]); };
    return seen(chosen).reduce((sum, v, i) => sum + Math.abs(v - seen(other)[i]), 0) < 100;
  }), selectors);
  const same = await alike(["#toggleResults", "#modeStandard", ".forest-pool-btn.active"]);
  await page.evaluate(() => document.getElementById("toggleInput").click());
  await fillNetwork(page);
  await page.run();
  await sleep(500);
  same.push(...await alike(["#modeNetwork", "#toggleResults"]));
  for (const selector of same) await t.fail("forced-colours", `${selector} is chosen but looks like its neighbour`, page);
  await checkNoErrors(t, page, "console", "forced-colours");
  await page.close();
}

// check "headings": in the multivariate result tables, each heading is aligned as the cells below it
async function checkColumnHeadings(t) {
  const page = await Page.open(t.browser, t.url);
  await fillMultivariate(page);
  await page.evaluate(() => { const select = document.getElementById("mvStruct"); select.value = "UN"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.run();
  const apartIn = selector => page.evaluate(selector => {
    const align = cell => getComputedStyle(cell).textAlign.replace("start", "left").replace("end", "right");
    const tables = [...document.querySelectorAll(selector)];
    const apart = tables.flatMap(table => [...table.rows[0].cells].map((head, i) => {
      const cell = table.rows[1]?.cells[i];
      return cell && cell.colSpan === 1 && align(cell) !== align(head) ? `"${head.textContent.trim()}" is ${align(head)}, its column ${align(cell)}` : null;
    }).filter(Boolean));
    return { tables: tables.length, apart };
  }, selector);
  const look = async (mode, selector, least) => {
    const seen = await apartIn(selector);
    if (seen.tables < least) await t.fail("headings", `${mode}: only ${seen.tables} result tables`, page);
    if (seen.apart.length) await t.fail("headings", `${mode}: ${seen.apart.slice(0, 6).join("; ")}`, page);
  };
  await look("multivariate", "#results table", 3);
  await page.evaluate(() => document.getElementById("toggleInput").click());
  await fillNetwork(page);
  await page.run();
  await page.openSections();
  await look("network", "#outputSection .net-table", 6);
  await checkNoErrors(t, page, "console", "headings");
  await page.close();
}

// ── The window for a median, SE or CI ────────────────────────────────────────
// check "summary": the window and the cells that it fills fit a narrow window, also with large text; targets, contrast in both themes, names,
// the keyboard; and a calculated cell is told from a typed one by its shape, also in a row with an error
const Q = { q1: "3", med: "5", q3: "7.2" };
const mdRow = (study, summary, inputs) => ({ study, summary, inputs: { m1: "", sd1: "", n1: "30", m2: "8", sd2: "2", n2: "28", ...inputs } });
const SUMMARIES = { version: 1, settings: { effectType: "MD" }, moderators: [], studies: [
  mdRow("Reported", undefined, { m1: "10", sd1: "2" }),
  mdRow("Abdel-Rahman & Vandenberghe-Oosterhuis (2019)", { 1: Q, 2: { se: "0.4" } }, { sd2: "" }),
  mdRow("Skewed", { 1: { q1: "2", med: "4", q3: "9" } }, { n1: "100" }),
  mdRow("An error beside", { 1: Q }, { m2: "abc" }),
  mdRow("Only a width", { 1: { med: "5", iqr: "4" }, 2: { min: "2", med: "8", max: "15", iqr: "4" } }, { m2: "", sd2: "" }),
] };

// In the page: the calculated cells that only their colour tells from typed ones
const byColourAlone = () => [...document.querySelectorAll("#inputTable input[data-from]")].filter(input => {
  const s = getComputedStyle(input);
  return s.fontStyle !== "italic" || (s.borderBottomStyle !== "dotted" && !input.classList.contains("input-error"));
}).map(input => input.getAttribute("aria-label"));

// Three parts, which run beside each other: 1 the narrow window, 2 the wide one, 3 large text and the keyboard
const SUMMARY_SIZES = { 1: [390, 844], 2: [1366, 768] };
async function checkSummaryWindow(t, dir, part) {
  const session = join(dir, "summaries.json");
  writeFileSync(session, JSON.stringify(SUMMARIES));
  const open = async (size, scheme) => {
    const page = await Page.open(t.browser, t.url, { ...size, scheme });
    await giveFile(page, "#sessionFile", session);
    await page.waitFor("the session", () => document.querySelectorAll("#inputTable input[data-from]").length > 0);
    return page;
  };
  const rowButton = i => `#inputTable tr:nth-child(${i + 1}) .convert-btn`;
  const isOpen = () => !document.getElementById("convertWindow").hidden;
  const enter = (page, values) => page.evaluate(values => {
    for (const [id, value] of Object.entries(values)) {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, values);

  // A click once the element is in view and the page has come to rest: after a sideways scroll, ui-scroll.js marks the box, which moves the page
  const tap = async (page, selector) => {
    await page.evaluate(selector => {
      document.querySelector(selector).scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, selector);
    await page.clickOn(selector);
  };

  // The states of the window, and the table behind it: calls look(name)
  const visit = async (page, look) => {
    await look("table");
    const byColour = await page.evaluate(byColourAlone);
    if (byColour.length) await t.fail("summary", `only the colour tells that these are calculated: ${byColour.join("; ")}`, page);
    for (const [i, name] of [[1, "nothing to calculate"], [2, "a result"], [3, "a problem"]]) {
      await tap(page, rowButton(i));
      await page.waitFor(`the window of row ${i}`, isOpen);
      await look(name);
      await page.evaluate(() => { document.getElementById("convertWindow").scrollTop = 1e6; });
      await look(`${name}, the end`);
      await tap(page, "#convertCancel");
    }
    await tap(page, rowButton(1));
    await enter(page, { "conv-1-lo": "4", "conv-1-hi": "6", "conv-2-med": "x" });
    await page.evaluate(() => document.getElementById("conv-1-result").scrollIntoView({ block: "center" }));
    await look("a warning and a text that is no number");
    await tap(page, '#convertGroups [data-help="convert.assume"]');
    await page.waitFor("the help", () => document.getElementById("helpPopover").style.display === "block");
    const onTop = await page.evaluate(() => {
      const help = document.getElementById("helpPopover"), r = help.getBoundingClientRect();
      return help.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    if (!onTop) await t.fail("summary", "the help of a ? button is behind the window", page);
    await look("the help of Assume");
    await page.press("Escape");
    await tap(page, "#convertCancel");
    await page.chooseType("SMCC");
    await tap(page, rowButton(1));
    await look("a paired design");
    const sameLook = await page.evaluate(() => getComputedStyle(document.getElementById("convertRemove")).color === getComputedStyle(document.getElementById("convertCancel")).color);
    if (sameLook) await t.fail("summary", "Remove summary looks usable where there is nothing to remove", page);
    await page.press("Escape");
    await page.chooseType("MN");
    await tap(page, rowButton(1));
    await look("one group");
    await page.press("Escape");
  };

  for (const scheme of SUMMARY_SIZES[part] ? ["light", "dark"] : []) {
    const [width, height] = SUMMARY_SIZES[part];
    const label = `${width} px, ${scheme}`, found = new Set();
    const page = await open({ width, height }, scheme);
    const report = async (state, problems) => {
      for (const problem of problems) {
        const key = problem.replace(/“[^”]*”|\(.*\)|[\d.]+/g, "");
        if (!found.has(key)) { found.add(key); await t.fail("summary", `${label}, ${state}: ${problem}`, page); }
      }
    };
    try {
      await visit(page, async state => {
        await sleep(250);                                                // fades and transitions
        await page.evaluate(colourTools);
        await report(state, await page.evaluate(lowContrast));
        await report(state, await page.evaluate(layoutProblems));
        if (width < 1366) await report(state, await page.evaluate(smallTargets));
        if (!FIREFOX && scheme === "light") {
          await auditNames(t, page, state);
          if (state !== "table" && !/help/.test(state)) await checkLabels(t, page, state);
        }
      });
    } catch (e) { await t.fail("summary", `${label}: ${e.message}`, page); }
    await checkNoErrors(t, page, `${label}, console`, "summary");
    await page.close();
  }

  if (part !== 3) return;

  // Large text, as "zoom text only" gives it
  const large = await open({ width: 390, height: 844 }, "light");
  try {
    for (const i of [2, 3]) {
      await tap(large, rowButton(i));
      await large.evaluate(() => {
        const elements = [...document.querySelectorAll("#convertWindow *")].filter(e => !e.dataset.enlarged);
        const sizes = elements.map(e => parseFloat(getComputedStyle(e).fontSize));
        elements.forEach((e, i) => { e.dataset.enlarged = 1; e.style.setProperty("font-size", `${2 * sizes[i]}px`, "important"); });
      });
      await sleep(250);
      const problems = await large.evaluate(layoutProblems);
      if (problems.length) await t.fail("summary", `large text, row ${i}: ${problems.slice(0, 6).join("; ")}`, large);
      await large.press("Escape");
    }
  } catch (e) { await t.fail("summary", `large text: ${e.message}`, large); }
  await checkNoErrors(t, large, "large text, console", "summary");
  await large.close();

  // By keyboard alone
  for (const scheme of ["light", "dark"]) {
    const page = await open({ width: 390, height: 844 }, scheme), k = keyboard(t, page), seen = new Set();
    await k.step(`the window by keyboard, ${scheme}`, async () => {
      await page.send("Page.bringToFront");
      await k.key(rowButton(2));
      await k.check("Enter on the button of a row opens the window", () => !document.getElementById("convertWindow").hidden);
      await k.expect("opened", "#conv-1-n");
      const stops = await page.evaluate(() => [...document.querySelectorAll("#convertBox button, #convertBox input, #convertBox select")].filter(el => !el.disabled).length);
      const visited = await tabThrough(t, page, `the window, ${scheme}`, seen, () => !document.activeElement.closest("#convertWindow"));
      if (visited !== stops) await t.fail("keyboard", `Tab reaches ${visited} of the ${stops} controls of the window`, page);
      await k.press("Tab", { shift: true });
      await k.expect("Shift+Tab", "#convertWindow *");
      await k.key("#conv-1-q1", "Enter", { ctrl: true });
      await k.check("Ctrl+Enter does nothing", () => !document.getElementById("convertWindow").hidden && document.getElementById("outputSection").style.display === "none");
      await k.press("Escape");
      await k.expect("Escape", rowButton(2));
      await k.key("#inputTable tr:nth-child(3) td:nth-child(2) input");
      await k.check("Enter on a calculated cell opens the window", () => !document.getElementById("convertWindow").hidden);
      await page.evaluate(() => document.getElementById("conv-1-q1").select());
      await k.focus("#conv-1-q1");
      await page.send("Input.insertText", { text: "3.5" });
      await k.press("Enter");
      await k.check("Enter in a field applies", () => document.getElementById("convertWindow").hidden && !document.getElementById("undoToast").hidden);
      await k.expect("applied", "#undoToastBtn");
      await k.press("Tab");
      await k.expect("Tab from Undo", "#inputTable tr:nth-child(3) td:nth-child(2) input");
    });
    await checkNoErrors(t, page, `keyboard, ${scheme}`, "summary");
    await page.close();
  }
}

// Firefox puts a chunk "deBG" of its own, which differs each time, into the PNG of a canvas
function withoutMark(text) {
  return text.replace(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g, (_, base64) => {
    const bytes = Buffer.from(base64, "base64"), kept = [];
    for (let i = 8, size; i < bytes.length; i += size) {
      size = bytes.readUInt32BE(i) + 12;
      if (bytes.toString("latin1", i + 4, i + 8) !== "deBG") kept.push(bytes.subarray(i, i + size));
    }
    return Buffer.concat(kept).toString("base64");
  });
}
// Runs jobs side by side. In Firefox one after the other, if they need the focus: only one window at a time has it
const sideBySide = async jobs => { if (FIREFOX) for (const job of jobs) await job(); else await Promise.all(jobs.map(job => job())); };

// Without a counterpart in the protocol of Firefox: what a screen reader is told, and the pictures of a page that is blocked
const NOT_IN_FIREFOX = ["names", "busy"];
const TYPE_CHECKS = ["effect-types", "svg-text"];
const TYPES = Object.keys(effectProfiles);
// run(dir) with a folder of its own, which is removed afterwards
async function withFolder(run) {
  const dir = mkdtempSync(join(tmpdir(), "fosma-files-"));
  const remove = () => { if (removeDir(dir)) cleanups.delete(remove); };
  cleanups.add(remove);
  try { await run(dir); } finally { remove(); }
}

const PARTS = [
  ...[0, 1, 2].map(n => ({ name: `types-${n + 1}`, checks: TYPE_CHECKS, run: t => checkEffectTypes(t, TYPES.filter((_, i) => i % 3 === n)) })),
  { name: "workers", checks: ["gosh-worker", "permutation-worker"], run: async t => {
    if (t.wants("gosh-worker")) await checkGoshWorker(t);
    if (t.wants("permutation-worker")) await checkPermutationWorker(t);
  } },
  { name: "plots", checks: ["plots", "png", "paper"], run: async t => {
    await Promise.all([["plots", checkPlotSheet], ["png", checkPNG], ["paper", checkPaper]].filter(([check]) => t.wants(check)).map(([check, run]) => run(t).catch(e => t.fail(check, e.message))));
  } },
  { name: "offline", checks: ["offline-build"], run: checkOfflineBuild },
  { name: "settings", checks: ["typed-settings"], run: checkTypedSettings },
  { name: "layout", checks: ["page-scroll", "large-text", "tap", "forced-colours", "headings"], run: async t => {   // pages side by side
    const all = [["page-scroll", checkNoSidewaysScroll], ["large-text", checkLargeText], ["tap", checkTap], ["forced-colours", checkForcedColours], ["headings", checkColumnHeadings]];
    await sideBySide(all.filter(([check]) => t.wants(check)).map(([check, run]) => () => run(t).catch(e => t.fail(check, e.message))));
  } },
  ...SIZES.map((sizes, n) => ({ name: `fit-${n + 1}`, checks: ["fit", "target-size"], run: t => withFolder(dir => checkFit(t, dir, sizes)) })),
  { name: "visit", checks: ["first-visit", "tour"], run: checkFirstVisit },
  { name: "files", checks: ["files"], run: t => withFolder(dir => checkFiles(t, dir)) },
  { name: "saving", checks: ["saved-work"], run: checkSavedWork },
  { name: "busy", checks: ["busy"], run: checkBusy },
  { name: "names", checks: ["names", "contrast"], run: t => withFolder(dir => checkNamesAndContrast(t, dir, ["standard", "multivariate"])) },
  { name: "names-2", checks: ["names", "contrast"], run: t => withFolder(dir => checkNamesAndContrast(t, dir, ["network"])) },
  { name: "keyboard", checks: ["keyboard"], run: t => withFolder(dir => checkKeyboard(t, dir)) },
  ...[1, 2, 3].map(n => ({ name: `summary-${n}`, checks: ["summary"], run: t => withFolder(dir => checkSummaryWindow(t, dir, n)) })),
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
  const names = args.filter(a => !a.startsWith("--shots=") && a !== "--firefox");
  const known = new Set(PARTS.flatMap(p => [p.name, ...p.checks]));
  const unknown = names.filter(n => !known.has(n));
  if (unknown.length) throw new Error(`unknown: ${unknown.join(", ")}\nparts and checks: ${[...known].join(", ")}`);
  const missing = FIREFOX ? names.filter(n => NOT_IN_FIREFOX.includes(n) && !PARTS.some(p => p.name === n && p.checks.some(c => !NOT_IN_FIREFOX.includes(c)))) : [];
  if (missing.length) throw new Error(`not possible in Firefox: ${missing.join(", ")}`);
  if (typeof WebSocket !== "function") throw new Error(`Node 22 or later is needed: this Node (${process.version}) has no WebSocket`);

  const exe = FIREFOX ? findFirefox() : findBrowser();
  const server = await serve(ROOT);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const jobs = PARTS.map(part => [part, new Set(part.checks.filter(c => !names.length || names.includes(part.name) || names.includes(c)).filter(c => !FIREFOX || !NOT_IN_FIREFOX.includes(c)))])
    .filter(([, wanted]) => wanted.size);
  const started = Date.now();
  // Where only four run at a time, the slowest start first, or one of them would end long after the others
  const slow = part => [ "saving", "layout", "keyboard" ].indexOf(part.name);
  const queue = FIREFOX ? [...jobs].sort(([a], [b]) => slow(b) - slow(a)) : [...jobs];
  let failed = 0;
  const next = async () => { while (queue.length && !stopping) { const [part, wanted] = queue.shift(); if (await runPart(part, wanted, { exe, url, shots })) failed++; } };
  await Promise.all(Array.from({ length: FIREFOX ? 4 : jobs.length }, next));    // each Firefox has many processes
  server.closeAllConnections();
  server.close();
  if (stopping) return;
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (FIREFOX && !names.length) console.log(`\nnot possible in Firefox: ${NOT_IN_FIREFOX.join(", ")}`);
  console.log(failed ? `\nbrowser checks FAILED in ${failed} of ${jobs.length} parts (${seconds} s)` : `\nbrowser checks passed: ${jobs.length} parts (${seconds} s)`);
  if (failed) process.exitCode = 1;
}

main().catch(e => { console.error(`browser checks: ${e.message}`); process.exitCode = 1; });
