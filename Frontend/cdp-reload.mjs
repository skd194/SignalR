import { spawn } from 'node:child_process';
import WebSocket from 'ws';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9224;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=C:\\Users\\SkS\\AppData\\Local\\Temp\\cdp-reload', '--no-first-run', 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
let target;
for (let i = 0; i < 10; i++) { try { target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((t) => t.type === 'page'); if (target) break; } catch {} await sleep(500); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
const cmd = (m, p = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
ws.on('message', (raw) => { const m = JSON.parse(raw.toString()); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } });
await new Promise((r) => ws.on('open', r));
await cmd('Runtime.enable');
const ev = async (e) => (await cmd('Runtime.evaluate', { expression: e, returnByValue: true })).result?.value;
// Deep-link directly to a route (simulating a refresh on a sub-route)
for (const url of ['http://localhost:5173/#/chat', 'http://localhost:5173/#/monitor', 'http://localhost:5173/#/register/#/dashboard']) {
  await cmd('Page.navigate', { url });
  await sleep(2500);
  const r = await ev(`(() => { const t=document.querySelector('app-root'); return t? t.innerText.replace(/\\s+/g,' ').slice(0,90):'EMPTY'; })()`);
  console.log(url, '=>', r);
}
chrome.kill(); process.exit(0);
