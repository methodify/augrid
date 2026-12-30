/** A small Chrome DevTools driver: enough to open a page, act on it, and capture it. No dependencies. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ chrome = process.env.CHROME ?? '/opt/google/chrome/chrome' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'au-shots-'));
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--hide-scrollbars=false', '--font-render-hinting=none', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, no) => {
    let out = '';
    proc.stderr.on('data', (d) => {
      out += d;
      const m = /ws:\/\/([^/]+)\//.exec(out);
      if (m) ok(m[1]);
    });
    proc.on('exit', () => no(new Error(out)));
  });
  return {
    page: (url, view) => openPage(ws, url, view),
    close: async () => {
      const gone = new Promise((r) => proc.once('exit', r));
      proc.kill();
      await gone;
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}

async function openPage(hostport, url, { width = 1280, height = 800, scale = 2, dark = false, mobile = false } = {}) {
  const t = await (await fetch(`http://${hostport}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  const errors = [];
  /** Set `page.listen.onEvent` to receive every protocol event. */
  const listen = {};
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) return waiting.get(m.id)?.(m), void waiting.delete(m.id);
    listen.onEvent?.(m);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) errors.push(`${m.params.response.status} ${m.params.response.url}`);
  };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; waiting.set(n, (d) => r(d.result ?? d)); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
  await send('Page.navigate', { url });
  const ev = async (e) => {
    const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed');
    return r.result?.value;
  };
  const at = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.left,r.top,r.width,r.height]})()`);
  const until = async (sel) => { for (let i = 0; i < 80; i++) { const p = await at(sel).catch(() => null); if (p) return p; await sleep(100); } throw new Error(`${url}: missing ${sel}`); };
  const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !o.buttons ? 'none' : 'left', clickCount: 1, ...o });
  const page = {
    ev, at, until, mouse, send, errors, listen,
    cell: (row, col) => `[data-au-row-id="${row}"] [data-au-col="${col}"]`,
    hover: async (sel) => { const p = await until(sel); await mouse('mouseMoved', p[0], p[1]); },
    /** Modifiers: 1 Alt, 2 Ctrl, 8 Shift. */
    click: async (sel, o) => { const p = await until(sel); await mouse('mouseMoved', p[0], p[1]); await mouse('mousePressed', p[0], p[1], o); await mouse('mouseReleased', p[0], p[1], o); },
    dblclick: async (sel) => { await page.click(sel); await page.click(sel, { clickCount: 2 }); },
    drag: async (a, b, { release = true, modifiers = 0 } = {}) => {
      const p = await until(a), q = await until(b);
      await mouse('mousePressed', p[0], p[1], { modifiers });
      for (const k of [0.3, 0.6, 1]) await mouse('mouseMoved', p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, { buttons: 1, modifiers });
      if (release) await mouse('mouseReleased', q[0], q[1], { modifiers });
    },
    type: (text) => send('Input.insertText', { text }),
    key: async (key, modifiers = 0) => { const vk = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key] ?? key.toUpperCase().charCodeAt(0); for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, windowsVirtualKeyCode: vk, modifiers }); },
    capture: async ({ clip, full, format = 'webp', quality = 86 } = {}) => Buffer.from((await send('Page.captureScreenshot', { format, ...(format !== 'png' && { quality }), captureBeyondViewport: !!full, ...(clip && { clip: { scale: 1, ...clip } }) })).data, 'base64'),
    close: async () => { await send('Page.close'); ws.close(); },
  };
  return page;
}
