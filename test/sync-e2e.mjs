// Website sync from end to end: this extension in a real Chrome (a temporary profile,
// headless), the Highlight website and quanta-service, with a database of their own.
//
//   node test/sync-e2e.mjs [folder for screenshots]
//
// Needs Chrome, Node 22+, MongoDB on this computer, and the dailyLife repo next to this
// one (or DAILY_LIFE=path) with quanta-service built (or QUANTA=path, another copy of it). Ports 4001 and 5184 must be free.
// The extension runs from a temporary copy that points at localhost instead of the website.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DAILY = resolve(process.env.DAILY_LIFE || join(ROOT, '../../dailyLife'));
const QUANTA = resolve(process.env.QUANTA || join(DAILY, 'quanta-service'));
const WEB = join(DAILY, 'highlight/web-frontend');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SITE = 'http://localhost:5184';
const EXTENSION_ID = 'liacochebilhgigkfdjfacplcgpiohdf'; // from "key" in manifest.json
const EXTENSION = `chrome-extension://${EXTENSION_ID}`;
const DB = `highlight_e2e_${process.pid}`;
const shots = process.argv[2];
const temp = mkdtempSync(join(tmpdir(), 'highlight-e2e-'));
const mongoose = createRequire(join(QUANTA, 'package.json'))('mongoose');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const children = [];
let log = '';

function start(command, args, options) {
  const child = spawn(command, args, options);
  children.push(child);
  for (const out of [child.stdout, child.stderr]) out?.on('data', (d) => (log += d));
  return child;
}
async function until(what, check, ms = 15000) {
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
    await sleep(100);
  }
  throw new Error(`timed out: ${what} (last: ${last instanceof Error ? last.message : JSON.stringify(last)})`);
}

// ---- The server, behind a proxy that notes the extension's requests and can go offline ----

const requests = [];
let offline = false;
const proxy = http.createServer((req, res) => {
  // Everything from Chrome but the website's own. Not by the extension's Origin: Chrome
  // leaves that out of some requests.
  if (/Chrome/.test(req.headers['user-agent']) && req.headers.origin !== SITE && req.method !== 'OPTIONS') requests.push(`${req.method} ${req.url}`);
  if (offline) return req.socket.destroy();
  const to = http.request({ port: 4097, path: req.url, method: req.method, headers: req.headers }, (from) => {
    res.writeHead(from.statusCode, from.headers);
    from.pipe(res);
  });
  to.on('error', () => res.destroy());
  req.pipe(to);
});

// ---- Chrome, over the DevTools protocol ---------------------------------------------------

let nextId = 1;
const waiting = new Map();
let chrome;
function send(method, params = {}, sessionId) {
  const id = nextId++;
  chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  return new Promise((ok, no) => waiting.set(id, { ok, no, method }));
}
function startChrome() {
  chrome = start(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${join(temp, 'profile')}`, '--no-first-run', '--no-default-browser-check', '--window-size=1100,900', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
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
}
class Page {
  static async attach(targetId) {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    return Object.assign(new Page(), { targetId, sessionId });
  }
  static async open(url) {
    const { targetId } = await send('Target.createTarget', { url });
    const page = await Page.attach(targetId);
    await until(`${url} to load`, () => page.run('document.readyState === "complete" && location.href !== "about:blank"'));
    return page;
  }
  async run(expression, more = {}) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true, ...more }, this.sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
  text = () => this.run('document.body.innerText');
  see = async (words, ms) => {
    let text;
    await until(`"${words}" on the page`, async () => (text = await this.text()).includes(words), ms).catch((err) => {
      throw new Error(`${err.message}\n--- the page says: ${text?.slice(0, 300)}`);
    });
  };
  click = (label) =>
    until(`a "${label}" button`, () =>
      this.run(`(() => { const b = [...document.querySelectorAll('button, a')].find((e) => e.textContent.trim() === ${JSON.stringify(label)} && e.checkVisibility() && !e.disabled); if (b) b.click(); return !!b; })()`));
  async shot(name, width = 900, height = 800) {
    if (!shots) return;
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, this.sessionId);
    await sleep(150);
    const { data } = await send('Page.captureScreenshot', {}, this.sessionId);
    writeFileSync(join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  }
  // A tab in the background doesn't redraw itself.
  front = () => send('Page.bringToFront', {}, this.sessionId);
  close = () => send('Target.closeTarget', { targetId: this.targetId });
}
const targets = async () => (await send('Target.getTargets')).targetInfos;

// ---- Checks -------------------------------------------------------------------------------

let passed = 0;
async function step(name, run) {
  const began = Date.now();
  await run();
  passed++;
  console.log(`ok   ${name} (${((Date.now() - began) / 1000).toFixed(1)}s)`);
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const made = (id, extra = {}) => ({ id, color: 'yellow', text: `Text of ${id}`, createdAt: Date.now(), position: { start: 0, end: 5 }, ...(extra.image ? {} : { quote: { exact: `Text of ${id}`, prefix: '', suffix: '' } }), ...extra });

async function main() {
  // A temporary copy of the extension, for localhost.
  const copy = join(temp, 'extension');
  for (const item of ['manifest.json', 'background.js', 'shared', 'content', 'popup', 'library', 'welcome', 'guide', 'sync', 'fonts', 'icons']) cpSync(join(ROOT, item), join(copy, item), { recursive: true });
  const edit = (file, from, to) => {
    const text = readFileSync(join(copy, file), 'utf8');
    assert.ok(text.includes(from), `${file}: ${from}`);
    writeFileSync(join(copy, file), text.replace(from, to));
  };
  edit('manifest.json', 'https://highlight.preveenchandran.in/*', 'http://localhost/*');
  edit('sync/state.js', "HL.SITE = 'https://highlight.preveenchandran.in'", `HL.SITE = '${SITE}'`);
  edit('sync/state.js', 'HL.API = `${HL.SITE}/api/highlights`', "HL.API = 'http://localhost:4001/api/highlights'");

  const db = (await mongoose.connect(`mongodb://127.0.0.1:27017/${DB}`)).connection.db;
  const items = () => db.collection('highlight_items');
  await new Promise((ok, no) => proxy.once('error', no).listen(4001, ok));
  start(process.execPath, ['dist/main.js'], {
    cwd: QUANTA,
    env: { ...process.env, MONGO_URI: `mongodb://127.0.0.1:27017/${DB}`, PORT: '4097', JWT_SECRET: randomUUID(), NODE_ENV: 'test', SMTP_HOST: '', HIGHLIGHT_PICTURES_DIR: join(temp, 'pictures'), CORS_ORIGINS: `${SITE},${EXTENSION}` }
  });
  start(process.execPath, ['node_modules/vite/bin/vite.js'], { cwd: WEB });
  startChrome();
  await Promise.all([
    until('the server', () => log.includes('listening on'), 150000),
    until('the website', async () => (await fetch(SITE)).ok, 150000),
    send('Extensions.loadUnpacked', { path: copy }).then(({ id }) => assert.equal(id, EXTENSION_ID))
  ]);

  const register = async () => {
    const email = `${randomUUID().slice(0, 8)}@example.com`;
    const res = await fetch('http://localhost:4001/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: randomUUID(), name: 'Test' }) });
    return { email, token: (await res.json()).token };
  };
  const user = await register();
  const site = (path) => Page.open(SITE + path);
  const home = await site('/');
  await home.run(`localStorage.setItem('token', ${JSON.stringify(user.token)})`);

  // An extension page: the way into chrome.storage and the saved pictures.
  let ext = await Page.open(`${EXTENSION}/sync/sync.html`);
  await ext.run("new Promise((ok) => { const s = document.createElement('script'); s.src = '../shared/pictures.js'; s.onload = () => ok(true); document.head.append(s); })");
  const change = (path, list) => ext.run(`HL.mutatePage(${JSON.stringify('hl:' + path)}, () => ${JSON.stringify(list)}, { url: ${JSON.stringify(path)}, title: 'A page' })`);
  const noError = async (page) => assert.equal(await page.run("document.getElementById('error').hidden"), true, 'an error on the sync page');
  const onServer = (id) => items().findOne({ hid: id, deleted: false });
  const account = () => ext.run('HL.syncState.get()');
  const A = 'https://site.test/a';

  // Opened on install. It runs the page script too, which must leave sync messages alone.
  await until('the welcome page', async () => (await targets()).some((t) => t.url.startsWith(`${EXTENSION}/welcome/`)));

  await step('unconnected: nothing is sent', async () => {
    await change(A, [made('a1', { note: 'n' }), made('a2')]);
    await change('https://site.test/pic', [made('pic', { image: { src: 'https://site.test/i.png', width: 1, height: 1 } })]);
    await change('file:///C:/Users/me/secret.html', [made('local')]);
    await ext.run(`HL.pictures.put('pic', HL.pictures.fromDataUrl('${PNG}'))`);
    const popup = await Page.open(`${EXTENSION}/popup/popup.html`);
    await sleep(3000);
    assert.deepEqual(requests, []);
    await popup.run("document.getElementById('openSettings').click()");
    await popup.see('Off. Your highlights stay on this computer.');
    await popup.shot('1-popup-off', 380, 640);
    await popup.close();
    await ext.shot('2-sync-off');
  });

  await step('unconnected: suggestions from the popup, the library and the guide', async () => {
    const version = await ext.run('chrome.runtime.getManifest().version');
    const sent = db.collection('highlight_suggestions');
    const ways = {
      popup: ['popup/popup.html', async (page) => { await page.run("document.getElementById('openSettings').click()"); await page.shot('popup-suggest', 380, 760); await page.run("document.getElementById('suggestLink').click()"); }],
      library: ['library/library.html', async (page) => { await page.run("document.getElementById('menuButton').click()"); await page.shot('library-suggest', 420, 760); await page.click('Suggest a feature'); }],
      guide: ['guide/guide.html', (page) => page.click('Suggest a feature or report a problem')]
    };
    for (const [name, [path, choose]] of Object.entries(ways)) {
      const page = await Page.open(`${EXTENSION}/${path}`);
      await choose(page);
      const { targetId } = await until(`the website, from the ${name}`, async () => (await targets()).find((t) => t.url === `${SITE}/suggest?v=${version}`));
      const form = await Page.attach(targetId);
      await form.see(`Your extension version (${version}) is sent too`);
      await form.run(`(() => { const e = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'From the ${name}'); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await form.click('Send');
      await form.see('Thank you');
      assert.equal((await sent.findOne({ message: `From the ${name}` })).version, version);
      await form.close();
      await page.close().catch(() => {}); // the popup closes itself
    }
    assert.deepEqual(requests, [], 'the extension itself sends nothing');
  });

  await step('connecting: shows what would be uploaded, and sends none of it', async () => {
    const connect = await site('/connect');
    await connect.see('Connect this browser');
    await connect.shot('3-website-connect');
    await connect.click('Connect');
    await connect.see('One step left');
    const { targetId } = await until('the sync page', async () => (await targets()).find((t) => t.url === `${EXTENSION}/sync/sync.html` && t.targetId !== ext.targetId));
    const pending = await Page.attach(targetId);
    await pending.see('Upload 3 highlights now?');
    await pending.see(user.email);
    await pending.see("1 highlight on files from this computer won't be uploaded.");
    await pending.shot('4-sync-consent');
    await change(A, [made('a1', { note: 'n' }), made('a2'), made('a3')]);
    await sleep(3000);
    assert.deepEqual([...new Set(requests)], ['GET /api/highlights/connection']);
    assert.equal(await items().countDocuments(), 0);
    assert.ok(!JSON.stringify(await ext.run('chrome.storage.local.get(null)')).includes('hlk_'), 'the key is not where web pages can reach it');
    await pending.click('Start sync');
    await pending.see('Up to date.');
    await noError(pending);
    await pending.shot('5-sync-on');
    await pending.close();
    await connect.close();
  });

  await step('first upload: all but local files and pictures', async () => {
    assert.deepEqual((await items().distinct('hid')).sort(), ['a1', 'a2', 'a3', 'pic']);
    assert.equal(await db.collection('highlight_pictures').countDocuments(), 0);
    assert.ok(!requests.some((r) => r.includes('/pictures/')));
  });

  await step('a highlight made on a real page arrives', async () => {
    const before = await items().countDocuments();
    await home.run("getSelection().selectAllChildren(document.querySelector('h1'))");
    const worker = await Page.attach((await until('the worker', async () => (await targets()).find((t) => t.type === 'service_worker' && t.url.startsWith(EXTENSION)))).targetId);
    await worker.run(`chrome.tabs.query({}).then(async (tabs) => { for (const t of tabs) await chrome.tabs.sendMessage(t.id, { type: 'highlight-selection' }).catch(() => {}); return true; })`);
    const began = Date.now();
    await until('it on the server', async () => (await items().countDocuments()) === before + 1);
    assert.ok(Date.now() - began < 10000);
  });

  await step('edits, learning state, delete and Undo', async () => {
    const a1 = made('a1', { note: 'changed', learn: true, question: 'why?' });
    await change(A, [a1, made('a2')]);
    await until('the edits', async () => (await onServer('a1'))?.data.question === 'why?' && !(await onServer('a3')));
    const { note: _n, learn: _l, ...rest } = a1;
    await change(A, [{ ...rest, learnedAt: 5 }, made('a2')]);
    await until('removed fields', async () => {
      const { data } = await onServer('a1');
      return data.learnedAt === 5 && data.question === 'why?' && !('note' in data) && !('learn' in data);
    });
    await change(A, [{ ...rest, learnedAt: 5 }, made('a2'), made('a3')]);
    await until('Undo', () => onServer('a3'));
  });

  await step('pictures only once asked for', async () => {
    await ext.run("document.getElementById('images').click()");
    const saved = await until('the picture', () => db.collection('highlight_pictures').findOne({ hid: 'pic' }));
    assert.equal(saved.size, Buffer.from(PNG.split(',')[1], 'base64').length);
    await until('settled', async () => !(await account()).unsent);
    const count = requests.length;
    await ext.click('Sync now');
    await sleep(1000);
    await noError(ext);
    assert.deepEqual([...new Set(requests.slice(count).map((r) => r.replace(/\d+/, 'N')))], ['GET /api/highlights/changes?since=N&limit=500&deleted=1'], 'with nothing new, it only asks');
  });

  // What the website or another browser does, straight to the server.
  const web = async (method, path, body, type = 'application/json') => {
    const res = await fetch(`http://localhost:4097/api/highlights${path}`, { method, headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': type }, body: type === 'application/json' ? JSON.stringify(body) : body });
    assert.ok(res.ok, `${method} ${path}: ${res.status}`);
    return res.status === 204 ? null : res.json();
  };
  const elsewhere = async (...changes) => {
    const { results } = await web('POST', '/sync', { changes });
    assert.ok(results.every((r) => r.status === 'ok'), JSON.stringify(results));
  };
  const put = (hid, path, { id: _id, ...data }, more = {}) => ({ op: 'put', hid, pageKey: `hl:${path}`, page: { url: path, title: 'From elsewhere' }, data, ...more });
  const here = async (path) => (await ext.run('chrome.storage.local.get(null)'))[`hl:${path}`];
  const local = async (path, id) => (await here(path))?.highlights.find((h) => h.id === id);
  const syncNow = async () => {
    await ext.run("chrome.runtime.sendMessage({ type: 'sync-now' })");
    await until('settled', async () => !(await account()).unsent);
    assert.equal((await account()).error, null);
  };
  const T = 'https://two.test/page';

  await step('changes made on the website reach Chrome', async () => {
    await change(T, [made('t1', { note: 'old', tags: ['x'] }), made('t2'), made('t3', { learn: true, question: 'q' })]);
    await until('them there', () => onServer('t3'));
    await until('settled', async () => !(await account()).unsent);
    await elsewhere(
      { op: 'patch', hid: 't1', set: { note: 'new', color: 'pink' }, unset: ['tags'] },
      { op: 'delete', hid: 't2' },
      { op: 'patch', hid: 't3', set: { question: 'q', learnedAt: 7, review: { due: 9e12, interval: 3, ease: 2.6 } }, unset: ['learn'] },
      put('t4', T, made('t4', { future: { kept: true } })),
      put('n1', 'https://new.test/', made('n1')),
      put('bad', 'https://new.test/', { color: 'red;x', text: '', position: null }),
      put('i1', 'https://new.test/', made('i1', { image: { src: 'https://new.test/i.png', width: 1, height: 1 } }))
    );
    await web('PUT', '/pictures/i1', Buffer.from(PNG.split(',')[1], 'base64'), 'image/png');
    // Opening the library is what asks for them.
    const library = await Page.open(`${EXTENSION}/library/library.html`);
    await until('the edit', async () => (await local(T, 't1'))?.note === 'new');
    const page = await here(T);
    assert.deepEqual(page.highlights.map((h) => h.id), ['t1', 't3', 't4']);
    assert.equal(page.title, 'From elsewhere');
    const [t1, t3, t4] = page.highlights;
    assert.equal(t1.color, 'pink');
    assert.ok(!('tags' in t1));
    assert.ok(!('learn' in t3) && t3.learnedAt === 7 && t3.review.interval === 3);
    assert.deepEqual(t4.future, { kept: true }, 'a field from a newer version is kept');
    await until('the new page', async () => (await here('https://new.test/'))?.highlights.length === 2);
    assert.equal(await ext.run("HL.pictures.get('i1').then((b) => b.type + b.size)"), `image/png${Buffer.from(PNG.split(',')[1], 'base64').length}`);
    await library.close();
    await syncNow();
    assert.ok(await onServer('bad'), 'what cannot be used here is left alone there');
  });

  await step('changed in both places: both survive, and a delete wins', async () => {
    offline = true;
    await change(T, [{ ...(await local(T, 't1')), color: 'green' }, { ...(await local(T, 't3')), note: 'mine' }, { ...(await local(T, 't4')), note: 'edited here' }]);
    await until('the error', async () => (await account()).error);
    await elsewhere({ op: 'patch', hid: 't1', set: { note: 'theirs', color: 'blue' } }, { op: 'patch', hid: 't3', set: { tags: ['theirs'] } }, { op: 'delete', hid: 't4' });
    offline = false;
    await syncNow();
    const [t1, t3, t4] = [await local(T, 't1'), await local(T, 't3'), await local(T, 't4')];
    assert.deepEqual([t1.color, t1.note], ['green', 'theirs'], 'same field: the last to sync; other field: kept');
    assert.deepEqual([t3.note, t3.tags], ['mine', ['theirs']]);
    assert.equal(t4, undefined);
    for (const h of [t1, t3]) {
      const { id, ...data } = h;
      assert.deepEqual((await onServer(id)).data, data, 'the same on both sides');
    }
    assert.equal(await onServer('t4'), null);
  });

  await step('Undo elsewhere, one bookmark a page, settings', async () => {
    const page = 'https://mark.test/';
    await change(page, [made('m1', { bookmark: true, createdAt: 1000 })]);
    await until('it there', () => onServer('m1'));
    await until('settled', async () => !(await account()).unsent);
    await elsewhere({ op: 'delete', hid: 't1' }, put('m2', page, made('m2', { bookmark: true, createdAt: 2000 })));
    await syncNow();
    assert.equal(await local(T, 't1'), undefined);
    assert.deepEqual((await here(page)).highlights.map((h) => h.id), ['m2'], 'the newest bookmark');
    await until('the older one to go there too', async () => !(await onServer('m1')));
    await elsewhere(put('t1', T, made('t1', { note: 'back' }), { restore: true }));
    await web('POST', '/sync', { changes: [], settings: { dailyGoal: 9, customColors: ['#123456'] } });
    await syncNow();
    assert.equal((await local(T, 't1')).note, 'back');
    const settings = await ext.run('HL.getSettings()');
    assert.deepEqual([settings.dailyGoal, settings.customColors], [9, ['#123456']]);
    // Everything here is there and the other way round, and it stays that way.
    await syncNow();
    const count = requests.length;
    await syncNow();
    assert.equal(requests.slice(count).filter((r) => !r.startsWith('GET /api/highlights/changes')).length, 0);
  });

  await step('updated from 1.20, which never received anything', async () => {
    await change(T, [...(await here(T)).highlights, made('u1'), made('u2')]);
    await until('them there', () => onServer('u2'));
    await until('settled', async () => !(await account()).unsent);
    await ext.run('HL.syncState.patch({ rev: undefined })'); // as 1.20 left it
    await elsewhere({ op: 'delete', hid: 'u1' }, { op: 'patch', hid: 'u2', set: { note: 'made meanwhile' } });
    await syncNow();
    assert.equal(await local(T, 'u1'), undefined);
    assert.equal((await local(T, 'u2')).note, 'made meanwhile');
  });

  await step('offline changes arrive later, also after Chrome stopped the worker', async () => {
    offline = true;
    await change('https://site.test/off', [made('off1')]);
    await until('the error', async () => (await account()).error);
    await ext.see("Can't reach the website.");
    const worker = (await targets()).find((t) => t.type === 'service_worker' && t.url.startsWith(EXTENSION));
    await send('Target.closeTarget', { targetId: worker.targetId });
    await until('the worker to stop', async () => !(await targets()).some((t) => t.targetId === worker.targetId));
    offline = false;
    const library = await Page.open(`${EXTENSION}/library/library.html`);
    await until('the offline highlight', () => onServer('off1'));
    await until('no error', async () => !(await account()).error);
    await library.close();
  });

  await step('web pages and content scripts have no say in sync', async () => {
    const { frameTree } = await send('Page.getFrameTree', {}, home.sessionId);
    assert.ok(frameTree.frame.id);
    // Contexts are announced as events, which this script drops, so try the first few ids.
    let tried = 0;
    for (let contextId = 1; contextId < 12; contextId++) {
      const answer = await home.run("typeof HL === 'object' && chrome.storage ? chrome.runtime.sendMessage({ type: 'sync-disconnect' }).then((a) => a ?? 'none', () => 'none') : null", { contextId }).catch(() => null);
      if (!answer) continue;
      tried++;
      assert.equal(answer, 'none');
    }
    assert.ok(tried, 'found the content script');
    assert.equal((await account()).status, 'on');
    const again = await home.run(`new Promise((ok) => chrome.runtime.sendMessage('${EXTENSION_ID}', { type: 'connect', key: 'hlk_${'x'.repeat(43)}' }, ok))`);
    assert.equal(again.ok, false, 'a connected browser is not switched to another account');
    assert.equal((await account()).email, user.email);
  });

  await step('5,000 highlights', async () => {
    const began = Date.now();
    await ext.run(`chrome.storage.local.set(Object.fromEntries(Array.from({ length: 250 }, (_, p) => ['hl:https://big.test/' + p, { url: 'https://big.test/' + p, title: 'Big ' + p, highlights: Array.from({ length: 20 }, (_, i) => ({ id: 'b' + p + '-' + i, color: 'blue', text: 'Lorem ipsum dolor sit amet '.repeat(6), quote: { exact: 'Lorem ipsum', prefix: '', suffix: '' }, createdAt: 1 })) }])))`);
    await until('all of them', async () => (await items().countDocuments({ hid: /^b\d/, deleted: false })) === 5000, 25000);
    await until('settled', async () => !(await account()).unsent);
    console.log(`     uploaded in ${((Date.now() - began) / 1000).toFixed(1)}s`);
    const one = Date.now();
    await change(A, [made('quick')]);
    await until('one more', () => onServer('quick'));
    console.log(`     one more took ${((Date.now() - one) / 1000).toFixed(1)}s`);
  });

  await step('a second browser gets the whole library, and keeps its own', async () => {
    // This one, connected as if for the first time: what it remembers of the website is gone.
    await until('settled', async () => !(await account()).unsent);
    const total = await items().countDocuments({ deleted: false });
    const [first] = await web('GET', '/devices');
    const { key } = await web('POST', '/devices', { name: 'Second' });
    await web('DELETE', `/devices/${first.id}`);
    await ext.run(`(async () => {
      const mine = { ${JSON.stringify('hl:' + T)}: { url: ${JSON.stringify(T)}, title: 'Mine', highlights: [${JSON.stringify(made('t1', { note: 'an old copy', color: 'orange', tags: ['kept'] }))}, ${JSON.stringify(made('t2', { note: 'deleted there before' }))}, ${JSON.stringify(made('own'))}] } };
      await HL.syncState.connect({ key: ${JSON.stringify(key)}, email: 'x', browser: 'Second', status: 'pending', images: false });
      await chrome.storage.local.clear();
      await chrome.storage.local.set(mine);
    })()`);
    await sleep(2500);
    assert.equal(await items().countDocuments({ deleted: false }), total, 'nothing before Start sync');
    const began = Date.now();
    await ext.run("chrome.runtime.sendMessage({ type: 'sync-start', images: false })");
    await until('settled', async () => (await account()).lastSyncAt && !(await account()).unsent, 40000);
    console.log(`     ${total} received in ${((Date.now() - began) / 1000).toFixed(1)}s`);
    const page = await here(T);
    const t1 = page.highlights.find((h) => h.id === 't1');
    assert.deepEqual([t1.note, t1.color, t1.tags], ['back', 'yellow', ['kept']], 'the website first, plus what only this browser had');
    assert.ok(page.highlights.some((h) => h.id === 't2'), 'connecting deletes nothing here');
    assert.equal(await onServer('t2'), null, 'and brings nothing deleted back there');
    assert.ok(await onServer('own'));
    const ids = Object.values(await ext.run('chrome.storage.local.get(null)')).flatMap((p) => (p.highlights ?? []).map((h) => h.id));
    const there = (await items().distinct('hid', { deleted: false })).filter((id) => !['bad'].includes(id));
    assert.deepEqual(there.filter((id) => !ids.includes(id)), []);
  });

  await step('disconnected on the website', async () => {
    const settings = await site('/settings');
    await settings.see('Last synced');
    await settings.shot('6-website-settings', 900, 1100);
    await settings.click('Disconnect');
    await settings.see('None yet.');
    await change(A, [made('quick'), made('late')]);
    await until('it to notice', async () => (await account())?.status === 'removed');
    await ext.front();
    await ext.see('This browser was disconnected on the website.');
    assert.equal(await onServer('late'), null);
    assert.ok((await ext.run('chrome.storage.local.get(null)'))[`hl:${A}`].highlights.length === 2, 'the library is untouched');
    const count = requests.length;
    await change(A, [made('quick')]);
    await sleep(3000);
    assert.equal(requests.length, count);
    await settings.close();
  });

  await step('disconnected in the extension, from another account', async () => {
    const other = await register();
    await home.run(`localStorage.setItem('token', ${JSON.stringify(other.token)})`);
    const connect = await site('/connect');
    await connect.see(other.email);
    await connect.click('Connect');
    await connect.see('One step left');
    await until('pending', async () => (await account())?.status === 'pending');
    assert.equal(await db.collection('highlight_devices').countDocuments(), 1);
    await ext.front();
    await ext.see('Connected to');
    await ext.click('Cancel');
    await until('the key to be gone', async () => (await db.collection('highlight_devices').countDocuments()) === 0);
    assert.equal(await account(), null);
    await ext.see('Sync is off');
    await noError(ext);
  });

  await step('removed: Chrome asks why, on the website', async () => {
    const version = await ext.run('chrome.runtime.getManifest().version');
    const count = requests.length;
    ext.run('chrome.management.uninstallSelf()').catch(() => {}); // the page goes away with it
    const { targetId } = await until('the goodbye page', async () => (await targets()).find((t) => t.url === `${SITE}/goodbye?v=${version}`));
    await until('the extension to be gone', async () => !(await targets()).some((t) => t.url.startsWith(EXTENSION))); // Chrome can open the page first
    const goodbye = await Page.attach(targetId);
    await goodbye.see('Sorry to see you go');
    await goodbye.see(`Your extension version (${version}) is sent too`);
    await goodbye.run("document.querySelector('input[value=switched]').click()");
    await goodbye.see('What does it do better?');
    await goodbye.click('Send');
    await goodbye.see('Your answer is on its way');
    const answer = await db.collection('highlight_suggestions').findOne({ kind: 'goodbye' });
    assert.deepEqual([answer.reason, answer.message, answer.version], ['switched', '', version]);
    assert.equal(requests.length, count, 'the extension itself sends nothing');
  });

  assert.ok(!log.includes('Unhandled error'), 'no server errors');
}

if (shots) mkdirSync(shots, { recursive: true });
let failed = null;
try {
  assert.ok(existsSync(join(QUANTA, 'dist/main.js')), 'build quanta-service first');
  await main();
} catch (err) {
  failed = err;
}
// Only what this script started, by its own process id.
for (const child of children) {
  if (child.exitCode !== null) continue;
  const gone = new Promise((r) => child.once('exit', r));
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  else child.kill();
  await gone;
}
proxy.close();
if (mongoose.connection.readyState === 1) await mongoose.connection.db.dropDatabase();
await mongoose.disconnect();
rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
if (failed) {
  console.error('FAIL', failed.stack, '\n--- log\n', log.slice(-2500), '\n--- requests\n', requests.slice(-15).join('\n'));
  process.exit(1);
}
console.log(`PASS ${passed}`);
process.exit(0);
