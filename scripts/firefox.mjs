// =============================================================================
// firefox.mjs — lets browser_checks.mjs drive Firefox (npm run test:firefox)
//
// The checks speak the DevTools protocol, which Firefox does not have. This Browser takes the same commands and gives the same events, and
// translates them to WebDriver BiDi: https://w3c.github.io/webdriver-bidi/. A command without a counterpart fails with "UNSUPPORTED".
// Colour schemes, print, forced colours and touch are switched in the browser itself, as Firefox's own developer tools do.
//
// Firefox runs headless with a temporary profile and beside a Firefox that is open. Only the process that is started here is ever ended.
// =============================================================================
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawn } from "node:child_process";
import { delimiter, join } from "node:path";
import { homedir, tmpdir } from "node:os";

export function findFirefox() {
  const given = process.env.FOSMA_FIREFOX;
  if (given && !existsSync(given)) throw new Error(`FOSMA_FIREFOX is ${given}, which does not exist`);
  const places = process.platform === "win32" ? [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean).map(base => join(base, "Mozilla Firefox/firefox.exe"))
    : process.platform === "darwin" ? ["", homedir()].map(base => `${base}/Applications/Firefox.app/Contents/MacOS/firefox`)
    : [...(process.env.PATH ?? "").split(delimiter), "/snap/bin"].map(dir => join(dir, "firefox"));
  const found = given ?? places.find(existsSync);
  if (!found) throw new Error("no Firefox found; set FOSMA_FIREFOX to the path of the program");
  return found;
}

// Firefox makes no test of the Windows password, as Chromium does (see browser_checks.mjs), and ignores this flag. It is here in case the
// path that was given is another browser's.
const NO_LOGON_CHECK = "--disable-features=AutofillAiWalletPrivatePasses,AutofillAmbientAutofill";
const K = { Enter: "\uE006", Escape: "\uE00C", Tab: "\uE004", Backspace: "\uE003", Delete: "\uE017", PageUp: "\uE00E", PageDown: "\uE00F", End: "\uE010", Home: "\uE011",
  ArrowLeft: "\uE012", ArrowUp: "\uE013", ArrowRight: "\uE014", ArrowDown: "\uE015" };
const PREFS = { "browser.shell.checkDefaultBrowser": false, "app.update.enabled": false, "datareporting.policy.dataSubmissionEnabled": false, "toolkit.telemetry.enabled": false,
  "browser.aboutwelcome.enabled": false, "browser.download.folderList": 2, "focusmanager.testmode": true, "widget.windows.window_occlusion_tracking.enabled": false,
  "signon.rememberSignons": false, "dom.disable_beforeunload": false };

// The tools are those of browser_checks.mjs
export function firefoxBrowser({ removeDir, killTree, cleanups, browsers, within, sleep }) {
  return class Browser {
    pending = new Map(); sessions = new Map(); nextId = 0;
    static async launch(exe) {
      const b = new Browser(), profile = mkdtempSync(join(tmpdir(), "fosma-ff-"));
      writeFileSync(join(profile, "user.js"), Object.entries({ ...PREFS, "browser.download.dir": join(profile, "dl") })
        .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("\n"));
      b.child = spawn(exe, ["--headless", "--no-remote", ...(process.platform === "win32" ? ["--wait-for-browser"] : []), "--profile", profile,
        "--remote-debugging-port", "0", "--remote-allow-system-access", NO_LOGON_CHECK, "about:blank"],
        { stdio: "ignore", detached: process.platform !== "win32", env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" } });
      b.destroy = () => { killTree(b.child); if (removeDir(profile)) cleanups.delete(b.destroy); };
      cleanups.add(b.destroy);
      browsers.add(b);
      b.exited = new Promise(r => { b.child.once("exit", r); b.child.once("error", r); });
      try {
        const f = join(profile, "WebDriverBiDiServer.json");
        let port;
        for (let i = 0; !port; i++) {
          try { if (existsSync(f)) port = JSON.parse(readFileSync(f, "utf8")).ws_port; } catch { /* being written */ }
          if (i > 400) throw new Error("Firefox did not start");
          await sleep(100);
        }
        b.ws = new WebSocket(`ws://127.0.0.1:${port}/session`);
        await new Promise((ok, no) => { b.ws.onopen = ok; b.ws.onerror = () => no(new Error("no connection")); });
        b.ws.onmessage = e => b.message(JSON.parse(e.data));
        b.ws.onclose = () => { for (const c of b.pending.values()) c.no(new Error("the browser is gone")); b.pending.clear(); };
        await b.bidi("session.new", { capabilities: { alwaysMatch: { unhandledPromptBehavior: { default: "ignore" } } } });
        await b.bidi("session.subscribe", { events: ["log.entryAdded", "browsingContext.load", "browsingContext.userPromptOpened", "network.beforeRequestSent",
          "network.fetchError", "network.responseCompleted"] });
        try { b.inner = (await b.bidi("browsingContext.getTree", { "moz:scope": "chrome" })).contexts[0].context; } catch (e) { b.noInner = e.message; }
        await b.bidi("browser.setDownloadBehavior", { downloadBehavior: { type: "denied" } });
      } catch (e) { await b.close(); throw e; }
      return b;
    }
    bidi(method, params = {}, ms = 30_000) {
      if (this.ws?.readyState !== WebSocket.OPEN) return Promise.reject(new Error("the browser is gone"));
      const id = ++this.nextId;
      return new Promise((ok, no) => {
        const timer = setTimeout(() => { this.pending.delete(id); no(new Error(`${method}: no answer in ${ms / 1000} s`)); }, ms);
        this.pending.set(id, { ok: v => { clearTimeout(timer); ok(v); }, no: e => { clearTimeout(timer); no(e); } });
        this.ws.send(JSON.stringify({ id, method, params }));
      });
    }
    message(m) {
      if (m.id) {
        const c = this.pending.get(m.id);
        this.pending.delete(m.id);
        return void (m.type === "error" ? c?.no(new Error(`${m.error}: ${m.message}`)) : c?.ok(m.result));
      }
      const p = m.params, to = this.sessions.get(p.context ?? p.source?.context);
      if (!to) return;
      const failed = text => to("Log.entryAdded", { entry: { level: "error", source: "network", text, url: p.request.url } });
      if (m.method === "browsingContext.load") { if (p.url !== "about:blank") to("Page.loadEventFired", {}); }
      else if (m.method === "browsingContext.userPromptOpened") to("Page.javascriptDialogOpening", { type: p.type, message: p.message });
      else if (m.method === "log.entryAdded") {
        const at = p.stackTrace?.callFrames?.[0];
        if (p.type === "javascript" && p.level === "error") to("Runtime.exceptionThrown", { exceptionDetails: { text: `${p.text} (${at?.url ?? ""}:${at?.lineNumber ?? ""})` } });
        else if (p.type === "console") to("Runtime.consoleAPICalled", { type: p.method, args: [{ value: p.text }] });
      }
      else if (m.method === "network.beforeRequestSent") to("Network.requestWillBeSent", { request: { url: p.request.url } });
      else if (m.method === "network.fetchError") { if (!/ABORTED/.test(p.errorText)) failed(p.errorText); }
      else if (m.method === "network.responseCompleted" && p.response.status >= 400) failed(String(p.response.status));
    }
    // Runs code in the browser itself, where Firefox's own developer tools switch colour schemes, print and touch
    async emulate(context, code) {
      if (!this.inner) throw new Error(`UNSUPPORTED: emulation (${this.noInner})`);
      const r = await this.bidi("script.evaluate", { target: { context: this.inner }, awaitPromise: true, expression: `(async () => {
        const { NavigableManager } = ChromeUtils.importESModule("chrome://remote/content/shared/NavigableManager.sys.mjs");
        const bc = NavigableManager.getBrowsingContextById(${JSON.stringify(context)}); ${code} })()` });
      if (r.type === "exception") throw new Error(`UNSUPPORTED: emulation (${r.exceptionDetails.text})`);
      await sleep(50);
      return {};
    }
    act(context, id, type, actions, extra = {}) { return this.bidi("input.performActions", { context, actions: [{ type, id, actions, ...extra }] }); }
    async send(method, a = {}, s) {
      if (/^(Page|Runtime|Log|Network|Inspector)\.enable$/.test(method) || method === "Browser.setDownloadBehavior") return {};
      switch (method) {
        case "Target.createBrowserContext": return { browserContextId: (await this.bidi("browser.createUserContext")).userContext };
        case "Target.createTarget": return { targetId: (await this.bidi("browsingContext.create", { type: "window", userContext: a.browserContextId })).context };
        case "Target.attachToTarget": return { sessionId: a.targetId };
        case "Target.closeTarget": return this.bidi("browsingContext.close", { context: a.targetId });
        case "Target.disposeBrowserContext": return this.bidi("browser.removeUserContext", { userContext: a.browserContextId });
        case "Emulation.setDeviceMetricsOverride":
          return this.bidi("browsingContext.setViewport", { context: s, viewport: { width: a.width, height: a.height }, devicePixelRatio: a.deviceScaleFactor || 1 });
        case "Emulation.setEmulatedMedia": {
          const f = Object.fromEntries((a.features ?? []).map(x => [x.name, x.value])), set = [];
          for (const [name, field] of [["prefers-color-scheme", "prefersColorSchemeOverride"], ["forced-colors", "forcedColorsOverride"], ["prefers-reduced-motion", "prefersReducedMotionOverride"]])
            if (name in f) set.push(`bc.${field} = ${JSON.stringify(f[name] || "none")};`);
          if ("media" in a) set.push(`bc.mediumOverride = ${JSON.stringify(a.media)};`);
          return this.emulate(s, set.join(" "));
        }
        case "Emulation.setTouchEmulationEnabled": return this.emulate(s, `bc.touchEventsOverride = "enabled";`);
        case "Page.addScriptToEvaluateOnNewDocument":
          return this.bidi("script.addPreloadScript", { functionDeclaration: `() => { if (!/^(http|file)/.test(location.protocol)) return; ${a.source} }`, contexts: [s] });
        case "Page.navigate": return this.bidi("browsingContext.navigate", { context: s, url: a.url, wait: "none" });
        case "Page.reload": return this.bidi("browsingContext.reload", { context: s, wait: "none" });
        case "Page.bringToFront": return this.bidi("browsingContext.activate", { context: s });
        case "Page.handleJavaScriptDialog": return this.bidi("browsingContext.handleUserPrompt", { context: s, accept: a.accept });
        case "Runtime.evaluate": {
          const r = await this.bidi("script.evaluate", { target: { context: s }, awaitPromise: true, expression: `(async () => JSON.stringify(await (${a.expression})))()` });
          if (r.type === "exception") return { exceptionDetails: { text: r.exceptionDetails.text } };
          return { result: { value: r.result.type === "undefined" ? undefined : JSON.parse(r.result.value) } };
        }
        case "Input.dispatchMouseEvent": {
          const move = { type: "pointerMove", x: Math.round(a.x), y: Math.round(a.y) };
          return this.act(s, "mouse", "pointer", a.type === "mouseMoved" ? [move] : [move, { type: a.type === "mousePressed" ? "pointerDown" : "pointerUp", button: 0 }],
            { parameters: { pointerType: "mouse" } });
        }
        case "Input.dispatchTouchEvent": {
          const p = a.touchPoints[0], move = p && { type: "pointerMove", x: Math.round(p.x), y: Math.round(p.y) };
          return this.act(s, "finger", "pointer", a.type === "touchEnd" ? [{ type: "pointerUp", button: 0 }] : a.type === "touchStart" ? [move, { type: "pointerDown", button: 0 }] : [move],
            { parameters: { pointerType: "touch" } });
        }
        case "Input.dispatchKeyEvent": {
          // After the last element, Tab goes on to the toolbar of the browser: keys for the page need the page to have the focus
          if (a.type !== "keyUp" && a.key !== "Tab") await this.emulate(s, `if (bc.topChromeWindow.document.activeElement !== bc.top.embedderElement) { bc.top.embedderElement.focus(); }`);
          const mods = [[2, "\uE009"], [8, "\uE008"], [1, "\uE00A"]].filter(([bit]) => a.modifiers & bit).map(([, v]) => v), value = K[a.key] ?? a.key;
          return this.act(s, "keyboard", "key", a.type === "keyUp" ? [{ type: "keyUp", value }, ...mods.map(v => ({ type: "keyUp", value: v }))]
            : [...mods.map(v => ({ type: "keyDown", value: v })), { type: "keyDown", value }]);
        }
        case "Input.insertText": if (!a.text) return this.act(s, "keyboard", "key", [{ type: "keyDown", value: K.Delete }, { type: "keyUp", value: K.Delete }]);
          return this.act(s, "keyboard", "key", [...a.text].flatMap(value => [{ type: "keyDown", value }, { type: "keyUp", value }]));
        case "Page.captureScreenshot":
          return this.bidi("browsingContext.captureScreenshot", { context: s, ...(a.format === "jpeg" ? { format: { type: "image/jpeg", quality: a.quality / 100 } } : {}) });
        case "DOM.getDocument": if (a.depth === -1) throw new Error("UNSUPPORTED: accessibility tree"); return { root: { nodeId: 0 } };
        case "DOM.querySelector":
          return { nodeId: (await this.bidi("script.evaluate", { target: { context: s }, awaitPromise: false, expression: `document.querySelector(${JSON.stringify(a.selector)})` })).result.sharedId };
        case "DOM.setFileInputFiles": return this.bidi("input.setFiles", { context: s, element: { sharedId: a.nodeId }, files: a.files });
        case "Browser.close": return this.bidi("browser.close", {}, 3000);
        default: throw new Error(`UNSUPPORTED: ${method}`);
      }
    }
    async close() {
      this.closing ??= (async () => {
        try { await this.send("Browser.close"); } catch { /* it may close before it answers */ }
        await within(this.exited, 8000, "").catch(() => { /* destroy() kills it */ });
        this.ws?.close();
        this.destroy();
        browsers.delete(this);
      })();
      return this.closing;
    }
  };
}
