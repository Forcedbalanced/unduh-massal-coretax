// Render the Chrome Web Store images from store/screens and store/promo.html.
// Usage: BROWSER="/path/to/Chrome or Brave" node store/render.js
// Writes store/screenshot-1..5.png (1280x800) and store/promo-440x280.png. No dependencies.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const BROWSER = process.env.BROWSER || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9335, dir = __dirname, url = p => 'file://' + path.join(dir, p);
const JOBS = [
  ...[1, 2, 3, 5].map(n => [url('screens/output-tax/index.html') + '?s=' + n, 'screenshot-' + n + '.png', 1280, 800]),
  [url('screens/my-withholding/index.html') + '?s=4', 'screenshot-4.png', 1280, 800],
  [url('promo.html'), 'promo-440x280.png', 440, 280]
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'umc-store-'));
  const b = spawn(BROWSER, ['--headless=new', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  try {
    let page;
    for (let i = 0; i < 40 && !page; i++) { await sleep(250); try { page = (await (await fetch('http://localhost:' + PORT + '/json/list')).json()).find(t => t.type === 'page'); } catch (e) {} }
    if (!page) throw new Error('browser did not start: ' + BROWSER);
    const ws = new WebSocket(page.webSocketDebuggerUrl); let id = 0; const wait = {};
    const send = (method, params = {}) => new Promise(r => { const i = ++id; wait[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) wait[d.id](d.result || d.error); };
    await new Promise(r => ws.onopen = r);
    for (const [u, out, w, h] of JOBS) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: u });
      let ready = false;
      for (let i = 0; i < 40 && !ready; i++) { await sleep(150); ready = (await send('Runtime.evaluate', { expression: 'document.body && document.body.dataset.ready', returnByValue: true })).result.value === '1'; }
      if (!ready) throw new Error('page not ready: ' + u);
      await sleep(300);
      const s = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
      fs.writeFileSync(path.join(dir, out), Buffer.from(s.data, 'base64'));
      console.log(out);
    }
    ws.close();
  } finally {
    const gone = new Promise(r => b.once('exit', r));
    b.kill(); await gone;
    fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
