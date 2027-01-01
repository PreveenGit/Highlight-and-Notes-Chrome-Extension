// A real headless Chrome with a copy of this extension, over the DevTools protocol, for
// end-to-end tests. Needs Chrome and Node 22+.
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function until(what, check, ms = 10000) {
  ms *= Number(process.env.SLOW) || 1; // SLOW=4 waits four times as long, for a busy computer
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await check();
      if (last) return last;
    } catch (err) {
      last = err;
    }
    await sleep(60);
  }
  throw new Error(`timed out: ${what} (last: ${last instanceof Error ? last.message : JSON.stringify(last)})`);
}

export async function startChrome({ width = 1100, height = 900 } = {}) {
  const temp = mkdtempSync(join(tmpdir(), 'highlight-chrome-'));
  const copy = join(temp, 'extension');
  for (const item of ['manifest.json', 'background.js', 'shared', 'content', 'popup', 'library', 'welcome', 'guide', 'sync', 'fonts', 'icons']) cpSync(join(ROOT, item), join(copy, item), { recursive: true });
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${join(temp, 'profile')}`, '--no-first-run', '--no-default-browser-check', `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let nextId = 1;
  const waiting = new Map();
  let buffer = '';
  chrome.stdio[4].on('data', (data) => {
    buffer += data;
    const parts = buffer.split('\0');
    buffer = parts.pop();
    for (const part of parts) {
      const { id, result, error } = JSON.parse(part);
      const wait = waiting.get(id);
      if (!wait) continue;
      waiting.delete(id);
      if (error) wait.no(new Error(`${wait.method}: ${error.message}`));
      else wait.ok(result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      const id = nextId++;
      waiting.set(id, { ok, no, method });
      chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });

  class Page {
    async run(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, this.sessionId);
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    text = () => this.run('document.body.innerText');
    async size(width, height, colorScheme) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, this.sessionId);
      if (colorScheme) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: colorScheme }] }, this.sessionId);
    }
    async click(x, y, count = 1) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: count }, this.sessionId);
    }
    async drag(x1, y1, x2, y2) {
      const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 }, this.sessionId);
      await mouse('mousePressed', x1, y1);
      await mouse('mouseMoved', (x1 + x2) / 2, (y1 + y2) / 2);
      await mouse('mouseMoved', x2, y2);
      await mouse('mouseReleased', x2, y2);
    }
    async key(key) {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: key === 'Escape' ? 27 : 0 }, this.sessionId);
    }
    async shot(file) {
      const { data } = await send('Page.captureScreenshot', {}, this.sessionId);
      writeFileSync(file, Buffer.from(data, 'base64'));
    }
    front = () => send('Page.bringToFront', {}, this.sessionId);
    close = () => send('Target.closeTarget', { targetId: this.targetId });
  }
  async function open(url, ms = 15000) {
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = Object.assign(new Page(), { targetId, sessionId });
    await until(`${url} to load`, () => page.run('document.readyState === "complete" && location.href !== "about:blank"'), ms);
    return page;
  }

  const { id } = await send('Extensions.loadUnpacked', { path: copy });
  const ext = await open(`chrome-extension://${id}/library/library.html`);
  return {
    open,
    ext, // a page of the extension, to use chrome.* from
    // Sends a message to the content script of the page at `url`, like the popup does.
    tell: (url, msg) =>
      ext.run(`(async () => {
        for (const t of await chrome.tabs.query({})) {
          try { const page = await chrome.tabs.sendMessage(t.id, { type: 'list' }); if (page && page.url.startsWith(${JSON.stringify(url)})) return await chrome.tabs.sendMessage(t.id, ${JSON.stringify(msg)}); } catch {}
        }
        throw new Error('no page at ' + ${JSON.stringify(url)});
      })()`),
    async stop() {
      await send('Browser.close').catch(() => {});
      await sleep(300);
      chrome.kill();
      try { rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
    }
  };
}
