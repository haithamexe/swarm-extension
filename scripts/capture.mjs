#!/usr/bin/env node
// Makes the pictures used by the README and the Chrome Web Store listing.
// It runs the real extension script on demo/index.html in headless Chrome.
//
//   node scripts/capture.mjs shots        README screenshots (docs/images) + store screenshots (store/)
//   node scripts/capture.mjs promo        store promo tile + marquee, README banner (from store/promo.html)
//   node scripts/capture.mjs gif          docs/images/demo.gif (needs ffmpeg)
//   node scripts/capture.mjs probe 2000,4000 [outDir]   screenshots at those times (ms), for picking frames
//   node scripts/capture.mjs all          shots + promo + gif
//
// Needs Chrome (set CHROME_PATH if it is not in a standard place). Randomness is
// seeded so a rerun gives nearly the same frames.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const IMG = path.join(ROOT, 'docs', 'images');
const STORE = path.join(ROOT, 'store');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (m) => { console.error(m); process.exit(1); };

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || fail('Chrome not found. Set CHROME_PATH to its executable.');
}

// Same numbers every run.
const SEED = `(() => { let a = 0x5eed1234; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

async function openBrowser(width, height) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-capture-'));
  const port = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(findChrome(), ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
    if (!page) await sleep(250);
  }
  if (!page) { proc.kill(); fail('Could not start Chrome.'); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') console.warn('page error:', m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  });
  const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; waiting.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  const shot = async (format = 'png', extra = {}) => Buffer.from((await send('Page.captureScreenshot', { format, ...extra })).result.data, 'base64');
  const close = async () => { ws.close(); proc.kill(); await sleep(400); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* chrome still closing */ } };
  return { send, evaluate, shot, close };
}

// Opens the demo page and starts the swarm. Returns the time it started.
async function startDemo(b, base, keys = []) {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: SEED });
  await b.send('Page.navigate', { url: `${base}/demo/index.html` });
  for (let i = 0; i < 60 && (await b.evaluate('document.readyState')) !== 'complete'; i++) await sleep(100);
  await sleep(300);
  await b.evaluate(`(() => { const s = document.createElement('script'); s.src = '/extension/swarm.js'; document.body.appendChild(s); })()`);
  const t0 = Date.now();
  if (keys.length) {
    await sleep(900);
    for (const k of keys) await b.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)} }))`);
  }
  return t0;
}

const waitFor = async (b, expr, timeout = 60000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await b.evaluate(expr)) return true; await sleep(150); }
  return false;
};

const write = (dir, name, buf) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), buf); console.log('wrote', path.relative(ROOT, path.join(dir, name))); };

// ---- jobs ----

// Moments picked from probe runs. Times are ms after the swarm starts, speed 1x.
const SHOTS = [
  { name: 'build-start', at: 1500 },
  { name: 'option-drag', at: 2600 },
  { name: 'skeletons', at: 3600 },
  { name: 'typing', at: 4600 },
];

async function shots(base) {
  const b = await openBrowser(1280, 800);
  const t0 = await startDemo(b, base);
  let n = 0;
  for (const s of SHOTS.slice().sort((x, y) => x.at - y.at)) {
    await sleep(Math.max(0, s.at - (Date.now() - t0)));
    const png = await b.shot('png');
    n++;
    write(IMG, `${s.name}.png`, png);
    write(STORE, `screenshot-${n}-${s.name}.png`, png);
  }
  await b.close();

  // Finished page, cursors flocking to the mouse. Run fast with tour so it ends quickly.
  const b2 = await openBrowser(1280, 800);
  await startDemo(b2, base, ['3', 't']);
  const done = await waitFor(b2, `window.__swarmExtension && window.__swarmExtension.state.phase === 'done'`, 90000);
  if (!done) console.warn('the run did not finish in time; capturing anyway');
  await b2.evaluate(`window.scrollTo(0, 0)`);
  await b2.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 760, y: 300 });
  await sleep(1800);
  const png = await b2.shot('png');
  write(IMG, 'finished.png', png);
  write(STORE, `screenshot-${n + 1}-finished.png`, png);
  await b2.close();
}

async function promo(base) {
  const jobs = [
    { v: 'marquee', w: 1400, h: 560, files: [[STORE, 'marquee-1400x560.png'], [IMG, 'banner.png']] },
    { v: 'tile', w: 440, h: 280, files: [[STORE, 'promo-tile-440x280.png']] },
  ];
  for (const j of jobs) {
    const b = await openBrowser(j.w, j.h);
    await b.send('Page.navigate', { url: `${base}/store/promo.html?v=${j.v}` });
    await waitFor(b, `document.readyState === 'complete'`);
    await sleep(500);
    const png = await b.shot('png');
    for (const [dir, name] of j.files) write(dir, name, png);
    await b.close();
  }
}

async function gif(base) {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) fail('ffmpeg is needed for the gif (https://ffmpeg.org).');
  const W = 960;
  const b = await openBrowser(1280, 800);
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-frames-'));
  const t0 = await startDemo(b, base);
  const times = [];
  let i = 0;
  const limit = Number(process.env.GIF_SECONDS) || 7.3; // normal speed, first screenful (it finishes building around 6.5s)
  let doneAt = 0;
  while ((Date.now() - t0) / 1000 < limit) {
    const jpg = await b.shot('jpeg', { quality: 70, clip: { x: 0, y: 0, width: 1280, height: 800, scale: W / 1280 } });
    fs.writeFileSync(path.join(frames, `f${String(i).padStart(5, '0')}.jpg`), jpg);
    times.push(Date.now());
    i++;
    if (await b.evaluate(`window.__swarmExtension.state.phase === 'done'`)) {
      // Finished: wiggle the mouse so the cursors flock, hold for a moment, then stop.
      await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + 80 * Math.sin(i / 6), y: 380 + 60 * Math.cos(i / 6) });
      doneAt ||= Date.now();
      if (Date.now() - doneAt > 2500) break;
    }
  }
  await b.close();
  const list = times.map((t, k) => `file 'f${String(k).padStart(5, '0')}.jpg'\nduration ${((times[k + 1] ?? t + 1800) - t) / 1000}`).join('\n') + `\nfile 'f${String(times.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(path.join(frames, 'list.txt'), list);
  fs.mkdirSync(IMG, { recursive: true });
  const out = path.join(IMG, 'demo.gif');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(frames, 'list.txt'),
    '-vf', `fps=10,scale=${W}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=112:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, '-loop', '0', out], { stdio: 'inherit' });
  try { fs.rmSync(frames, { recursive: true, force: true }); } catch { /* temp folder, harmless */ }
  if (r.status !== 0) fail('ffmpeg failed');
  console.log('wrote', path.relative(ROOT, out), `(${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${times.length} frames)`);
}

async function probe(base, times, outDir) {
  const b = await openBrowser(1280, 800);
  const t0 = await startDemo(b, base);
  for (const t of times) {
    await sleep(Math.max(0, t - (Date.now() - t0)));
    write(outDir, `probe-${t}.png`, await b.shot('png'));
  }
  await b.close();
}

const [mode = 'all', arg, dir] = process.argv.slice(2);
const server = await serve(ROOT, 0);
const base = `http://127.0.0.1:${server.address().port}`;
try {
  if (mode === 'probe') await probe(base, (arg || '2000,4000').split(',').map(Number), dir || path.join(os.tmpdir(), 'swarm-probe'));
  else {
    if (mode === 'shots' || mode === 'all') await shots(base);
    if (mode === 'promo' || mode === 'all') await promo(base);
    if (mode === 'gif' || mode === 'all') await gif(base);
  }
} finally { server.close(); }
process.exit(0);
