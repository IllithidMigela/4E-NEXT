// 通过 CDP 驱动 Edge：连接、求值、等待、截图。用于给宣传图取网页真实状态。
import { setTimeout as sleep } from "node:timers/promises";

export async function connect(port = 9223) {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
        return makeClient(ws);
      }
    } catch { /* 浏览器还没起来 */ }
    await sleep(400);
  }
  throw new Error("找不到可调试的页面目标");
}

function makeClient(ws) {
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, no } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? no(new Error(JSON.stringify(msg.error))) : ok(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const mid = ++id;
    pending.set(mid, { ok, no });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  return { ws, send };
}

export async function evaluate(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("页面内异常: " + JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails));
  return r.result.value;
}

export async function waitFor(cdp, expression, { timeout = 40000, label = expression } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try { if (await evaluate(cdp, expression)) return true; } catch { /* 加载中 */ }
    await sleep(200);
  }
  throw new Error("等待条件超时: " + label);
}

export async function screenshot(cdp, file, { full = false } = {}) {
  const r = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: full,
    fromSurface: true,
    optimizeForSpeed: false,
  });
  const { writeFile } = await import("node:fs/promises");
  await writeFile(file, Buffer.from(r.data, "base64"));
  return file;
}

export { sleep };
