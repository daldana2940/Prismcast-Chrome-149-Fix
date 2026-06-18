"use strict";
/* ============================================================================
 * PATCHED FILE - puppeteer-stream/dist/PuppeteerStream.js
 * ----------------------------------------------------------------------------
 * This is a hand-patched copy of puppeteer-stream's compiled output, modified
 * to keep its bundled video-capture extension working on Chrome ~133+ (first
 * observed breaking on Chrome 149 against PrismCast).
 *
 * Root cause: Chrome now disables unpacked/sideloaded extensions (which is how
 * puppeteer-stream loads its capture extension via opts.enableExtensions) unless
 * "Developer mode" is turned on for that Chrome profile. Toggling it by hand in
 * a running browser also triggers a one-time "this extension has not been
 * reviewed" Keep/Remove confirmation dialog, which can steal OS-level keyboard
 * focus and break the synthetic Ctrl/Cmd+Shift+Y activeTab-grant shortcut below.
 *
 * Fix: write extensions.ui.developer_mode = true directly into the profile's
 * Preferences file BEFORE Chrome ever launches (see ensureDeveloperMode()).
 * Because the profile comes up already trusted, Chrome never fires the toggle
 * event that triggers the confirmation dialog in the first place.
 *
 * Verified: Developer mode persists across PrismCast's scheduled browser
 * restarts, no confirmation dialog appears, video capture and streaming work.
 *
 * MAINTENANCE WARNING: this file lives under node_modules and will be silently
 * overwritten the next time you run `npm install`, `prismcast upgrade`, or
 * anything else that reinstalls puppeteer-stream. Keep a copy of this file
 * outside node_modules, or better, manage this as a patch via a tool like
 * patch-package, so it gets reapplied automatically instead of forgotten.
 * ==========================================================================*/
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getStream = exports.getExtensionPage = exports.launch = exports.wss = void 0;
const puppeteer_core_1 = require("puppeteer-core");
const path = __importStar(require("path"));
const fs = require("fs"); // PATCH: needed to write the Preferences file (Chrome 149 dev-mode fix)
const stream_1 = require("stream");
const ws_1 = __importStar(require("ws"));
const extensionId = "jjndjgheafjngoipoacpjgeicjeomjli";
let currentIndex = 0;
let port;
exports.wss = (async () => {
    for (let i = 55200; i <= 65535; i++) {
        const ws = new ws_1.WebSocketServer({ port: i });
        const promise = await Promise.race([
            new Promise((resolve) => {
                ws.on("error", (e) => {
                    resolve(!e.message.includes("EADDRINUSE"));
                });
            }),
            new Promise((resolve) => {
                ws.on("listening", () => {
                    resolve(true);
                });
            }),
        ]);
        if (promise) {
            port = i;
            return ws;
        }
    }
})();
// PATCH (Chrome 149 dev-mode fix): pre-seed Developer mode in the profile's
// Preferences file before Chrome starts, so the extension stays enabled and
// no confirmation dialog ever has a reason to appear. Only touches the one
// extensions.ui.developer_mode key; leaves the rest of an existing
// Preferences file untouched, and no-ops if it's already set.
function ensureDeveloperMode(opts) {
    try {
        let userDataDir = opts.userDataDir;
        if (!userDataDir && Array.isArray(opts.args)) {
            const match = opts.args.find((a) => a.startsWith("--user-data-dir="));
            if (match)
                userDataDir = match.split("=").slice(1).join("=");
        }
        if (!userDataDir) {
            console.warn("[puppeteer-stream] No userDataDir configured - cannot pre-set Developer mode. " +
                "On Chrome 133+ the capture extension will be disabled unless Developer mode is already on for this profile.");
            return;
        }
        const profileDir = path.join(userDataDir, "Default");
        const prefsPath = path.join(profileDir, "Preferences");
        fs.mkdirSync(profileDir, { recursive: true });
        let prefs = {};
        if (fs.existsSync(prefsPath)) {
            try {
                prefs = JSON.parse(fs.readFileSync(prefsPath, "utf8"));
            }
            catch (e) {
                console.warn("[puppeteer-stream] Existing Preferences file could not be parsed, leaving it untouched:", e.message);
                return;
            }
        }
        if (!prefs.extensions || typeof prefs.extensions !== "object")
            prefs.extensions = {};
        if (!prefs.extensions.ui || typeof prefs.extensions.ui !== "object")
            prefs.extensions.ui = {};
        if (prefs.extensions.ui.developer_mode === true)
            return; // already set, nothing to do
        prefs.extensions.ui.developer_mode = true;
        fs.writeFileSync(prefsPath, JSON.stringify(prefs));
    }
    catch (e) {
        console.warn("[puppeteer-stream] Failed to pre-set Developer mode in Preferences:", e.message);
    }
}
async function launch(arg1, opts) {
    var _a, _b;
    //if puppeteer library is not passed as first argument, then first argument is options
    // @ts-ignore
    if (typeof arg1.launch != "function")
        opts = arg1;
    if (!opts)
        opts = {};
    if (!opts.args)
        opts.args = [];
    function addToArgs(arg, value) {
        if (!value) {
            if (opts.args.includes(arg))
                return;
            return opts.args.push(arg);
        }
        let found = false;
        opts.args = opts.args.map((x) => {
            if (x.includes(arg)) {
                found = true;
                return x + "," + value;
            }
            return x;
        });
        if (!found)
            opts.args.push(arg + value);
    }
    if (!Array.isArray(opts.enableExtensions))
        opts.enableExtensions = [];
    opts.enableExtensions.push(path.join(__dirname, "..", "extension"));
    opts.pipe = true;
    addToArgs("--autoplay-policy=no-user-gesture-required");
    addToArgs("--auto-accept-this-tab-capture");
    if (((_a = opts.defaultViewport) === null || _a === void 0 ? void 0 : _a.width) && ((_b = opts.defaultViewport) === null || _b === void 0 ? void 0 : _b.height)) {
        opts.args.push(`--window-size=${opts.defaultViewport.width},${opts.defaultViewport.height}`);
        opts.args.push(`--ozone-override-screen-size=${opts.defaultViewport.width},${opts.defaultViewport.height}`);
    }
    // @ts-ignore
    opts.headless = opts.headless === "new" ? "new" : false;
    if (opts.headless) {
        if (!opts.ignoreDefaultArgs)
            opts.ignoreDefaultArgs = [];
        if (Array.isArray(opts.ignoreDefaultArgs) && !opts.ignoreDefaultArgs.includes("--mute-audio"))
            opts.ignoreDefaultArgs.push("--mute-audio");
        if (!opts.args.includes("--headless=new"))
            opts.args.push("--headless=new");
    }
    ensureDeveloperMode(opts); // PATCH (Chrome 149): set dev mode before Chrome starts
    let browser;
    // @ts-ignore
    if (typeof arg1.launch == "function") {
        // @ts-ignore
        browser = await arg1.launch(opts);
    }
    else {
        browser = await (0, puppeteer_core_1.launch)(opts);
    }
    // Delay to let Chrome load the extension
    await new Promise((r) => setTimeout(r, opts.startDelay || 250));
    if (opts.allowIncognito) {
        const settings = await browser.newPage();
        await settings.goto(`chrome://extensions/?id=${extensionId}`);
        await settings.evaluate(() => {
            document
                .querySelector("extensions-manager")
                .shadowRoot.querySelector("#viewManager > extensions-detail-view.active")
                .shadowRoot.querySelector("div#container.page-container > div.page-content > div#options-section extensions-toggle-row#allow-incognito")
                .shadowRoot.querySelector("label#label input")
                .click();
        });
        await settings.close();
    }
    // PATCH: this navigation is fire-and-forget by design (we don't need to wait on it),
    // but if the extension got disabled/removed it rejects with ERR_BLOCKED_BY_CLIENT and
    // used to surface as an unhandled promise rejection. Swallow that here; getExtensionPage()
    // below is what actually surfaces a real, catchable error if the extension never loads.
    (await browser.newPage()).goto(`chrome-extension://${extensionId}/options.html#${port}`).catch(() => { });
    const old_browser_close = browser.close;
    browser.close = async () => {
        for (const page of await browser.pages()) {
            if (!page.url().startsWith(`chrome-extension://${extensionId}/options.html`)) {
                await page.close();
            }
        }
        const extension = await getExtensionPage(browser);
        await extension.evaluate(async () => {
            return chrome.tabs.query({});
        });
        if (opts.closeDelay) {
            await new Promise((r) => setTimeout(r, opts.closeDelay));
        }
        await old_browser_close.call(browser);
    };
    return browser;
}
exports.launch = launch;
async function getExtensionPage(browser) {
    const extensionTarget = await browser.waitForTarget((target) => {
        return target.type() === "page" && target.url().startsWith(`chrome-extension://${extensionId}/options.html`);
    });
    if (!extensionTarget)
        throw new Error("cannot load extension");
    const videoCaptureExtension = await extensionTarget.page();
    if (!videoCaptureExtension)
        throw new Error("cannot get page of extension");
    return videoCaptureExtension;
}
exports.getExtensionPage = getExtensionPage;
let mutex = false;
let queue = [];
function lock() {
    return new Promise((res) => {
        if (!mutex) {
            mutex = true;
            return res(null);
        }
        queue.push(res);
    });
}
function unlock() {
    if (queue.length)
        queue.shift()();
    else
        mutex = false;
}
async function getStream(page, opts) {
    var _a;
    if (!opts.audio && !opts.video)
        throw new Error("At least audio or video must be true");
    if (!opts.mimeType) {
        if (opts.video)
            opts.mimeType = "video/webm";
        else if (opts.audio)
            opts.mimeType = "audio/webm";
    }
    if (!opts.frameSize)
        opts.frameSize = 20;
    const retryPolicy = Object.assign({}, { each: 20, times: 3 }, opts.retry);
    const extension = await getExtensionPage(page.browser());
    const highWaterMarkMB = ((_a = opts.streamConfig) === null || _a === void 0 ? void 0 : _a.highWaterMarkMB) || 8;
    const index = currentIndex++;
    await lock();
    await page.bringToFront();
    const [tab] = await extension.evaluate(async (x) => {
        // @ts-ignore
        return chrome.tabs.query(x);
    }, opts.tabQuery || {
        active: true,
    });
    unlock();
    if (!tab)
        throw new Error("Cannot find tab, try providing your own tabQuery to getStream options");
    const stream = new stream_1.Transform({
        highWaterMark: 1024 * 1024 * highWaterMarkMB,
        transform(chunk, encoding, callback) {
            callback(null, chunk);
        },
    });
    function onConnection(ws, req) {
        const url = new URL(`http://localhost:${port}${req.url}`);
        if (url.searchParams.get("index") != index.toString())
            return;
        async function close() {
            var _a, _b;
            if (!stream.readableEnded && !stream.writableEnded)
                stream.end();
            if (!extension.isClosed() && extension.browser().isConnected()) {
                // @ts-ignore
                extension.evaluate((index) => STOP_RECORDING(index), index);
            }
            if (ws.readyState != ws_1.default.CLOSED) {
                setTimeout(() => {
                    // await pending messages to be sent and then close the socket
                    if (ws.readyState != ws_1.default.CLOSED)
                        ws.close();
                }, (_b = (_a = opts.streamConfig) === null || _a === void 0 ? void 0 : _a.closeTimeout) !== null && _b !== void 0 ? _b : 5000);
            }
            (await exports.wss).off("connection", onConnection);
        }
        ws.on("message", (data) => {
            stream.write(data);
        });
        ws.on("close", close);
        page.on("close", close);
        stream.on("close", close);
    }
    (await exports.wss).on("connection", onConnection);
    await lock();
    await page.bringToFront();
    await assertExtensionLoaded(extension, retryPolicy);
    // Invoke extension via keyboard command to grant activeTab (Ctrl/Command+Shift+Y)
    const isMac = process.platform === 'darwin';
    await page.keyboard.down(isMac ? 'Meta' : 'Control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyY');
    await page.keyboard.up('Shift');
    await page.keyboard.up(isMac ? 'Meta' : 'Control');
    // Small delay to let Chrome register the invocation
    await new Promise((r) => setTimeout(r, 100));
    await extension.evaluate(
    // @ts-ignore
    (settings) => START_RECORDING(settings), Object.assign(Object.assign({}, opts), { index, tabId: tab.id }));
    unlock();
    return stream;
}
exports.getStream = getStream;
async function assertExtensionLoaded(ext, opt) {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    for (let currentTick = 0; currentTick < opt.times; currentTick++) {
        // @ts-ignore
        if (await ext.evaluate(() => typeof START_RECORDING === "function"))
            return;
        await wait(Math.pow(opt.each, currentTick));
    }
    throw new Error("Could not find START_RECORDING function in the browser context");
}
