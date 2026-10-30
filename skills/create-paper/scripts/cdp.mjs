// Minimal headless-Chrome driver over the DevTools protocol, using Node's built-in WebSocket.
// Adapted from groundwork's qa-browser.mjs (MIT, Chief's). No dependencies; Node 22+.
import {spawn} from 'node:child_process';
import {mkdtempSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'create-paper-cdp-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--allow-file-access-from-files', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  let stderr = '';
  chrome.stderr.on('data', d => { stderr += d; });
  for (let i = 0; i < 100 && !existsSync(join(profile, 'DevToolsActivePort')); i++) await sleep(100);
  if (!existsSync(join(profile, 'DevToolsActivePort'))) throw new Error('Chrome did not open DevTools: ' + stderr.slice(-300));
  const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
  const target = (await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json())).find(t => t.type === 'page');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const consoleErrors = [];
  socket.onmessage = event => {
    const m = JSON.parse(event.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); reject(new Error('CDP timeout ' + method)); }, 30000);
    pending.set(n, {resolve: r => { clearTimeout(timer); resolve(r); }, reject: e => { clearTimeout(timer); reject(e); }});
    socket.send(JSON.stringify({id: n, method, params}));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  };
  const viewport = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: width < 700});
  const media = (features, type = '') => send('Emulation.setEmulatedMedia', {media: type, features});
  const open = async file => {
    await send('Page.navigate', {url: pathToFileURL(file).href});
    await sleep(300);
    await evaluate('document.fonts.ready.then(() => true)');
    await sleep(150);
  };
  const exited = new Promise(r => chrome.once('exit', r));
  const close = async () => {
    try { await send('Browser.close'); } catch (e) { /* already closed */ }
    chrome.kill();
    await Promise.race([exited, sleep(5000)]);
    // Chrome's helpers can write into the profile briefly after exit: remove, wait, confirm.
    for (let i = 0; i < 15; i++) {
      try { rmSync(profile, {recursive: true, force: true}); } catch (e) { /* busy; retry */ }
      await sleep(400);
      if (!existsSync(profile)) break;
      if (i === 14) console.error('could not remove Chrome profile ' + profile);
    }
  };
  return {send, evaluate, viewport, media, open, close, consoleErrors};
}
