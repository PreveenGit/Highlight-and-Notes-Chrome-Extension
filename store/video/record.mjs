// Records the promo video (store/video/promo.html) frame by frame in headless Chrome
// and encodes it with ffmpeg: 1920x1080, 30 fps, H.264 MP4, no sound.
//
// Needs Node 22+, Chrome (or Edge) and ffmpeg on the PATH. Serve the project folder
// first, then run from the project folder:
//   python -m http.server 8000
//   node store/video/record.mjs
// Options:
//   --out <file>     the video (default dist/highlight-promo.mp4); "none" for stills only
//   --stills <dir>   also save a PNG every --every seconds (default 1) into <dir>
//   --to <seconds>   stop early (for a quick look at the start)
//   --port <n>       where the project is served (default 8000)
//
// The article is served as fieldnotes.example.com (mapped to the local server), so the
// library shows a believable site. Nothing is fetched from the internet.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const args = parseArgs(process.argv.slice(2));
const FPS = 30;
const PORT = Number(args.port || 8000);
const HOST = 'fieldnotes.example.com';
const OUT = args.out === 'none' ? null : resolve(args.out || 'dist/highlight-promo.mp4');
const STILLS = args.stills ? resolve(args.stills) : null;
const EVERY = Math.max(1, Math.round(Number(args.every || 1) * FPS));
const TO = args.to === undefined ? Infinity : Number(args.to);

function parseArgs(list) {
  const out = {};
  for (let i = 0; i < list.length; i++) {
    if (!list[i].startsWith('--')) continue;
    const key = list[i].slice(2);
    const next = list[i + 1];
    out[key] = next && !next.startsWith('--') ? (i++, next) : true;
  }
  return out;
}

function findBrowser() {
  const env = process.env;
  const candidates = [
    `${env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    `${env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
    `${env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    `${env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error('Chrome or Edge was not found.');
  return found;
}

// A minimal DevTools protocol client over Node's built-in WebSocket.
function connect(url) {
  const ws = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data || ''}`));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) || []) fn(msg.params);
    }
  });
  const client = {
    send(method, params = {}) {
      const id = nextId++;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    close: () => ws.close()
  };
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve(client));
    ws.addEventListener('error', () => reject(new Error(`Could not connect to ${url}`)));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  try {
    await fetch(`http://127.0.0.1:${PORT}/manifest.json`);
  } catch {
    throw new Error(`Nothing is serving the project on port ${PORT}. Run 'python -m http.server ${PORT}' in the project folder first.`);
  }

  const profile = mkdtempSync(join(tmpdir(), 'hl-promo-'));
  const chrome = spawn(
    findBrowser(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      `--host-resolver-rules=MAP ${HOST} 127.0.0.1:${PORT}`,
      '--no-proxy-server',
      // Otherwise Chrome tries https:// first for the mapped host and blocks the page.
      '--disable-features=HttpsUpgrades,HttpsFirstModeV2ForTypicallySecureUsers,HttpsFirstBalancedModeAutoEnable',
      '--hide-scrollbars',
      '--window-size=1440,810',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--mute-audio',
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  let ffmpeg = null;
  try {
    // Chrome writes the port it picked here.
    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').trim(); i++) {
      if (i > 200) throw new Error('Chrome did not start.');
      await sleep(50);
    }
    const devtoolsPort = readFileSync(portFile, 'utf8').split('\n')[0].trim();
    const targets = await (await fetch(`http://127.0.0.1:${devtoolsPort}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page');
    const cdp = await connect(page.webSocketDebuggerUrl);

    cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: d }) =>
      console.error('Page error:', (d.exception && d.exception.description) || d.text)
    );
    cdp.on('Runtime.consoleAPICalled', ({ type, args: a }) => {
      if (type === 'error' || type === 'warning') console.error(`console.${type}:`, a.map((x) => x.value ?? x.description).join(' '));
    });
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 810, deviceScaleFactor: 1920 / 1440, mobile: false });

    const evaluate = async (expression) => {
      const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (res.exceptionDetails) {
        const d = res.exceptionDetails;
        throw new Error((d.exception && d.exception.description) || d.text);
      }
      return res.result.value;
    };

    const loaded = new Promise((r) => cdp.on('Page.loadEventFired', r));
    await cdp.send('Page.navigate', { url: `http://${HOST}/store/video/promo.html` });
    await loaded;
    for (let i = 0; !(await evaluate('typeof __promo === "object"')); i++) {
      if (i > 100) {
        const where = await evaluate('location.href + " | " + document.title + " | " + document.body.innerText.slice(0, 200)');
        throw new Error(`The promo page did not load: ${where}`);
      }
      await sleep(50);
    }
    await evaluate('__promo.init()');

    if (OUT) {
      mkdirSync(dirname(OUT), { recursive: true });
      ffmpeg = spawn(
        'ffmpeg',
        [
          '-y', '-loglevel', 'error',
          '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
          '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p',
          '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-r', String(FPS),
          '-movflags', '+faststart',
          OUT
        ],
        { stdio: ['pipe', 'inherit', 'inherit'] }
      );
    }
    if (STILLS) mkdirSync(STILLS, { recursive: true });

    const started = Date.now();
    for (let i = 0; ; i++) {
      const t = i / FPS;
      if (t > TO) break;
      const { events, done, error } = await evaluate(`__promo.step(${t})`);
      if (error) throw new Error(`The promo script failed at ${t.toFixed(2)} s:\n${error}`);
      for (const ev of events) {
        if (ev.type === 'insertText') await cdp.send('Input.insertText', { text: ev.text });
        else await cdp.send('Input.dispatchMouseEvent', { ...ev, modifiers: 0 });
      }
      await evaluate('__promo.settle()');

      const still = STILLS && i % EVERY === 0;
      if (ffmpeg || still) {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        const png = Buffer.from(data, 'base64');
        if (ffmpeg && !ffmpeg.stdin.write(png)) await once(ffmpeg.stdin, 'drain');
        if (still) writeFileSync(join(STILLS, `t${t.toFixed(1).padStart(5, '0')}.png`), png);
      }
      if (i % (FPS * 5) === 0) console.log(`${t.toFixed(0).padStart(3)} s  (${((Date.now() - started) / 1000).toFixed(0)} s elapsed)`);
      if (done) {
        console.log(`Done: ${(t + 1 / FPS).toFixed(2)} s of video.`);
        break;
      }
    }
    cdp.close();

    if (ffmpeg) {
      ffmpeg.stdin.end();
      const [code] = await once(ffmpeg, 'exit');
      if (code !== 0) throw new Error(`ffmpeg exited with code ${code}.`);
      console.log(`Saved ${OUT}`);
    }
  } finally {
    if (ffmpeg && ffmpeg.exitCode === null) ffmpeg.kill();
    chrome.kill();
    await sleep(500);
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Chrome may still hold a file; the temp folder is cleaned up eventually.
    }
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
