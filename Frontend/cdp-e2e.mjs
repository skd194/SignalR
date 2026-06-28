import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9223;
const user = 'uiuser' + Date.now().toString().slice(-5);

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=C:\\Users\\SkS\\AppData\\Local\\Temp\\cdp-e2e',
  '--no-first-run', '--no-default-browser-check', 'about:blank',
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);

let target;
for (let i = 0; i < 10; i++) {
  try { target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((t) => t.type === 'page'); if (target) break; } catch {}
  await sleep(500);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
const cmd = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const logs = [];
ws.on('message', (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') logs.push('[EXCEPTION] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
});
await new Promise((r) => ws.on('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');

const evalExpr = async (expression) => (await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

await cmd('Page.navigate', { url: 'http://localhost:5173/#/register' });
await sleep(3000);

// Fill and submit the register form by setting bound values and dispatching events, then click.
const reg = await evalExpr(`(async () => {
  const setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const inputs = document.querySelectorAll('section.card input');
  if (inputs.length < 3) return 'NO_FORM len=' + inputs.length;
  setVal(inputs[0], '${user}'); setVal(inputs[1], '${user}@test.com'); setVal(inputs[2], 'secret123');
  await new Promise(r => setTimeout(r, 100));
  document.querySelector('button[type=submit]').click();
  return 'submitted';
})()`);
console.log('register action:', reg);

await sleep(4000); // allow auth + signalr connect + route to dashboard

const state = await evalExpr(`(() => {
  const t = document.querySelector('app-root').innerText;
  return JSON.stringify({
    hash: location.hash,
    hasLogout: !!Array.from(document.querySelectorAll('button')).find(b => /logout/i.test(b.textContent)),
    showsUser: t.includes('${user}'),
    connText: (t.match(/connection state:?\\s*\\w+/i) || t.match(/state:?\\s*\\w+/i) || [''])[0],
    snippet: t.replace(/\\s+/g,' ').slice(0, 240)
  });
})()`);
console.log('AUTHED STATE:', state);
console.log('EXCEPTIONS:', logs.join(' | ') || '(none)');

chrome.kill(); process.exit(0);
