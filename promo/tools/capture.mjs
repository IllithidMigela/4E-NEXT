// 12 张页面截图 × 12 个全局种子色（TonalSpot 明色）。
// 用法：
//   node capture.mjs --launch            启动无头 Edge 后退出（浏览器留在后台）
//   node capture.mjs --only 1,9          只截指定序号
//   node capture.mjs                     截全部
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const APP = "http://127.0.0.1:5280/";
const PORT = 9223;
const PROFILE = "D:/4e KCC/.dsh-shots/edge-profile";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const palette = JSON.parse(readFileSync("D:/4e KCC/promo/palette/palette.json", "utf8"));
const OUT = process.env.OUT || "D:/4e KCC/promo/screenshots";
const W = Number(process.env.W || 1920);
const H = Number(process.env.H || 1080);
const DSF = Number(process.env.DSF || 2);

const argv = process.argv.slice(2);
const launchOnly = argv.includes("--launch");
const onlyArg = argv[argv.indexOf("--only") + 1];
const only = argv.includes("--only") ? new Set(onlyArg.split(",").map(Number)) : null;

function launch() {
  mkdirSync(PROFILE, { recursive: true });
  const child = spawn(
    EDGE,
    [
      "--headless=new",
      "--remote-debugging-port=" + PORT,
      "--user-data-dir=" + PROFILE,
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--disable-extensions",
      "--disable-sync",
      "--window-size=" + W + "," + H,
      "about:blank",
    ],
    { detached: true, stdio: "ignore" },
  );
  child.unref();
  console.log("edge launched pid=" + child.pid);
}

async function connect() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return wsClient(page.webSocketDebuggerUrl);
    } catch { /* 等浏览器起来 */ }
    await sleep(400);
  }
  throw new Error("连不上 CDP");
}

function wsClient(url) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { ok: done, no: fail } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? fail(new Error(JSON.stringify(msg.error))) : done(msg.result);
      }
    };
    ws.onopen = () => {
      const send = (method, params = {}) => new Promise((res, rej) => {
        const mid = ++id;
        pending.set(mid, { ok: res, no: rej });
        ws.send(JSON.stringify({ id: mid, method, params }));
      });
      const evaluate = async (expression) => {
        const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error("页面异常: " + JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails));
        return r.result.value;
      };
      ok({ ws, send, evaluate });
    };
    ws.onerror = no;
  });
}

async function waitFor(evaluate, expression, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await evaluate(expression)) return true; } catch { /* 刷新中 */ }
    await sleep(150);
  }
  throw new Error("等待超时: " + expression);
}

if (launchOnly) {
  launch();
  process.exit(0);
}

const cdp = await connect();
await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DSF, mobile: false, screenWidth: W, screenHeight: H });
await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "no-preference" }] });
mkdirSync(OUT, { recursive: true });

const NOANIM = `(() => { if (document.getElementById('shot-noanim')) return 'already'; const s = document.createElement('style'); s.id='shot-noanim'; s.textContent='*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}'; document.head.appendChild(s); return 'ok'; })()`;

const items = palette.items.filter((it) => !only || only.has(it.index));
const report = [];

// 先到一次同源页面，确保 localStorage 可写
await cdp.send("Page.navigate", { url: APP });
await sleep(1500);

for (const it of items) {
  const settings = {
    seedMode: "picker",
    seedHex: it.seed,
    presetHex: it.seed,
    variant: "tonal-spot",
    isDark: false,
    bgMode: "off",
    bgBlur: 2,
    bgFeather: 55,
    fontMode: "serif",
    labMode: "off",
    skinId: "marathon",
    skinPrefs: {},
  };
  await cdp.evaluate(`localStorage.setItem('4enext.tutorialSeen.v1','4'); localStorage.setItem('4enext.settings.v1', ${JSON.stringify(JSON.stringify(settings))}); 'ok'`);
  await cdp.send("Page.reload");
  await waitFor(cdp.evaluate, "document.readyState === 'complete' && !!document.querySelector('.side-bar')");
  await waitFor(cdp.evaluate, `(document.querySelector('[id="4e-boot"]') === null)`);
  await waitFor(cdp.evaluate, `getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim() === ${JSON.stringify(it.roles.primary)}`, 20000);
  await cdp.evaluate(NOANIM);
  await sleep(700);

  // 导航到对应页面
  if (["monsters", "story", "review"].includes(it.key)) {
    await cdp.evaluate(`document.querySelector('[data-tour="rail-gm"]').click(); 'ok'`);
    await sleep(350);
  }
  const sel = `[data-tour="nav-${it.key}"]`;
  const clicked = await cdp.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`);
  if (!clicked) throw new Error("找不到导航: " + sel);
  await sleep(1100);
  if (it.click) {
    const okClick = await cdp.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(it.click)}); if (!el) return false; el.click(); return true; })()`);
    if (!okClick) console.log("!! 点击失败:", it.click);
    await sleep(800);
  }
  if (it.clickText) {
    const okText = await cdp.evaluate(`(() => { const el = [...document.querySelectorAll('button,md-filled-button,md-outlined-button,md-text-button')].find(b => (b.textContent||'').trim() === ${JSON.stringify(it.clickText)}); if (!el) return false; el.click(); return true; })()`);
    if (!okText) console.log("!! 文本点击失败:", it.clickText);
    await sleep(900);
  }
  await cdp.evaluate(`window.scrollTo(0, ${Number(it.scroll || 0)}); 'ok'`);
  await cdp.evaluate("document.fonts.ready.then(() => true)");
  await sleep(450);

  const shot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
  const file = OUT + "/" + String(it.index).padStart(2, "0") + "-" + it.en + ".png";
  writeFileSync(file, Buffer.from(shot.data, "base64"));

  const info = await cdp.evaluate(`(() => { const cs = getComputedStyle(document.documentElement); return {
    primary: cs.getPropertyValue('--md-sys-color-primary').trim(),
    surface: cs.getPropertyValue('--md-sys-color-surface').trim(),
    title: document.title,
    scrollH: document.documentElement.scrollHeight,
    view: document.querySelector('.side-btn.active')?.getAttribute('data-tour') || '',
    tour: !!document.querySelector('.tour-root'),
  }; })()`);
  report.push({ ...it.roles, index: it.index, page: it.label, seed: it.seed, file, ...info });
  console.log(`[${String(it.index).padStart(2, "0")}] ${it.label.padEnd(4)} seed=${it.seed} -> file=${file.split("/").pop()} primary=${info.primary} view=${info.view} tour=${info.tour} scrollH=${info.scrollH}`);
}

writeFileSync(OUT + "/report.json", JSON.stringify(report, null, 2));
cdp.ws.close();
console.log("done");
