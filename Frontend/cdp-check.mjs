import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = 'http://localhost:5173/';
const PORT = 9222;

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=C:\\Users\\SkS\\AppData\\Local\\Temp\\cdp-profile',
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank',
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);

// find the page target
let target;
for (let i = 0; i < 10; i++) {
  try {
    const res = await fetch(`http://localhost:${PORT}/json`);
    const list = await res.json();
    target = list.find((t) => t.type === 'page');
    if (target) break;
  } catch {}
  await sleep(500);
}
if (!target) { console.log('NO TARGET'); chrome.kill(); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++id, method, params }));
const logs = [];

ws.on('open', () => {
  send('Runtime.enable');
  send('Log.enable');
  send('Page.enable');
  send('Network.enable');
  send('Runtime.consoleAPICalled');
  setTimeout(() => send('Page.navigate', { url: URL }), 300);
});

ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
    logs.push(`[console.${msg.params.type}] ${text}`);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const e = msg.params.exceptionDetails;
    logs.push(`[EXCEPTION] ${e.exception?.description || e.text} @ ${e.url || '?'}:${e.lineNumber}:${e.columnNumber}`);
  }
  if (msg.method === 'Log.entryAdded') {
    logs.push(`[log.${msg.params.entry.level}] ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
  }
  if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
    logs.push(`[HTTP ${msg.params.response.status}] ${msg.params.response.url}`);
  }
});

await sleep(5000);
// dump rendered DOM of app-root
const evalId = ++id;
ws.send(JSON.stringify({
  id: evalId,
  method: 'Runtime.evaluate',
  params: { expression: "document.querySelector('app-root') ? document.querySelector('app-root').innerHTML.slice(0,600) : 'NO app-root'", returnByValue: true },
}));

await new Promise((resolve) => {
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.id === evalId) {
      console.log('===== CONSOLE / ERRORS =====');
      console.log(logs.join('\n') || '(none captured)');
      console.log('\n===== app-root innerHTML (first 600 chars) =====');
      console.log(msg.result?.result?.value ?? '(none)');
      resolve();
    }
  });
});

chrome.kill();
process.exit(0);
