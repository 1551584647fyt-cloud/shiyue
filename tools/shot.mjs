/* 本地自测用：headless Chrome + CDP 截手机尺寸的图，顺便可以在页面里跑一段 JS
   用法：node tools/shot.mjs <url> <out.png> [jsExpr] */
import { readFileSync, writeFileSync } from 'node:fs';

const [, , url, out, expr] = process.argv;
const PORT = process.env.CDP_PORT || 9339;
const base = `http://127.0.0.1:${PORT}`;

async function waitForChrome() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${base}/json/version`);
      if (r.ok) return await r.json();
    } catch {
      /* 还没起来 */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Chrome 调试端口没起来');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const version = await waitForChrome();
const target = await (await fetch(`${base}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});

let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Page.navigate', { url });
await sleep(2200);

let result = null;
if (expr) {
  const source = expr.startsWith('@') ? readFileSync(expr.slice(1), 'utf-8') : expr;
  const r = await send('Runtime.evaluate', {
    expression: source,
    awaitPromise: true,
    returnByValue: true,
  });
  result = r.result?.value ?? r.result?.description ?? null;
  await sleep(500);
}

const shot = await send('Page.captureScreenshot', { format: 'png' });
if (out) writeFileSync(out, Buffer.from(shot.data, 'base64'));

console.log(JSON.stringify({ chrome: version.Browser, out, result }, null, 2));
ws.close();
await fetch(`${base}/json/close/${target.id}`);
