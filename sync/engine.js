// Website sync, in the service worker. Does nothing, and contacts nobody, until the user
// connects on the website and then clicks Start sync on the sync page.
//
// It compares the library with a copy of what the website already has (HL.syncState) and
// sends the differences. Nothing depends on having seen every change, so work done
// offline, or while Chrome had stopped this worker, is simply found the next time.
//
// One way for now: changes made elsewhere aren't brought back here.
(() => {
  const HL = globalThis.HL;
  const { MSG, syncState } = HL;

  const WAIT_MS = 2000; // after a change, so that a burst of them is sent together
  const RETRY_MS = 20000; // less than the 30 seconds Chrome keeps an idle worker
  const MAX_RETRIES = 5; // after that: the next change, or opening the popup or the library
  const MAX_CHANGES = 200; // in one request; the server's limit
  const MAX_BYTES = 900_000; // the server takes 1 MB
  const TIMEOUT_MS = 60000;
  // Always sent together: the server replaces them as one (see withLearnState).
  const LEARN_FIELDS = ['learn', 'question', 'learnedAt', 'answer', 'review'];

  let connection = 0; // goes up when the account changes, which stops a sync that's under way
  let running = null;
  let again = false;
  let timer = null;
  let retries = 0;
  let changesSeen = 0; // to tell whether something changed during a sync

  class SyncError extends Error {
    constructor(message, status = 0) {
      super(message);
      this.status = status;
    }
  }

  async function request(key, method, path, { body, type } = {}) {
    let res;
    try {
      res = await fetch(HL.API + path, {
        method,
        headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': type || 'application/json' } : {}) },
        body,
        credentials: 'omit',
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    } catch {
      throw new SyncError("Can't reach the website.");
    }
    if (!res.ok) throw new SyncError(`The website answered with an error (${res.status}).`, res.status);
    return res.status === 204 ? null : res.json();
  }

  // ---- What to send --------------------------------------------------------------

  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }

  // Only the fields that changed, so edits in two browsers both survive.
  function difference(before, after) {
    const names = new Set([...Object.keys(before), ...Object.keys(after)]);
    const changed = new Set([...names].filter((name) => !same(before[name], after[name])));
    if (LEARN_FIELDS.some((name) => changed.has(name))) LEARN_FIELDS.forEach((name) => names.has(name) && changed.add(name));
    const set = {};
    const unset = [];
    for (const name of changed) {
      if (Object.hasOwn(after, name)) set[name] = after[name];
      else unset.push(name);
    }
    return changed.size ? { set, unset } : null;
  }

  // The changes that bring the website up to date, each with what to remember once it's in.
  function plan(now, before) {
    const jobs = [];
    const newPages = new Map(); // changed page details nobody has carried yet
    for (const [key, page] of now.pages) if (!same(page, before.pages.get(key))) newPages.set(key, page);

    for (const [hid, old] of before.sent) {
      if (old.deleted || now.highlights.has(hid)) continue;
      jobs.push({ change: { op: 'delete', hid }, keep: { deleted: true }, image: !!old.data.image });
    }
    for (const [hid, { pageKey, data }] of now.highlights) {
      const old = before.sent.get(hid);
      const page = now.pages.get(pageKey);
      if (!old || old.deleted || old.rejected) {
        if (old && old.rejected && same(old.data, data)) continue;
        // Back after it was deleted here: Undo, or an imported backup.
        const restore = old && old.deleted ? { restore: true } : {};
        jobs.push({ change: { op: 'put', hid, pageKey, page, data, ...restore }, keep: { pageKey, data }, page: [pageKey, page] });
        newPages.delete(pageKey);
        continue;
      }
      if (old.gone) continue; // deleted from another browser
      const diff = difference(old.data, data);
      const carries = newPages.has(pageKey) && old.pageKey === pageKey;
      if (!diff && !carries) continue;
      if (carries) newPages.delete(pageKey);
      jobs.push({
        change: { op: 'patch', hid, ...diff, ...(carries ? { page } : {}) },
        keep: { ...old, data },
        whole: { op: 'put', hid, pageKey, page, data },
        page: carries ? [pageKey, page] : null
      });
    }
    return jobs;
  }

  const bytesOf = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

  function* batches(jobs) {
    let batch = [];
    let bytes = 0;
    for (const job of jobs) {
      const size = bytesOf(job.change) + 1;
      if (batch.length && (batch.length === MAX_CHANGES || bytes + size > MAX_BYTES)) {
        yield batch;
        batch = [];
        bytes = 0;
      }
      batch.push(job);
      bytes += size;
    }
    if (batch.length) yield batch;
  }

  // ---- Sending -------------------------------------------------------------------

  // Sends one batch and records the answers. Returns the ones to send again as a whole.
  async function sendBatch(key, jobs, still) {
    const tooBig = (job) => bytesOf(job.change) > MAX_BYTES;
    const sending = jobs.filter((job) => !tooBig(job));
    const results = sending.length
      ? (await request(key, 'POST', '/sync', { body: JSON.stringify({ changes: sending.map((job) => job.change) }) })).results
      : [];
    still();
    const record = { sent: [], pages: [] };
    const resend = [];
    const out = { resend, full: 0, freedPicture: false };
    const reject = ({ change, keep }) => record.sent.push([change.hid, { ...keep, rejected: true }]);
    jobs.filter(tooBig).forEach(reject);
    sending.forEach((job, i) => {
      const { status, needsPicture } = results[i] || {};
      const { hid, op } = job.change;
      if (status === 'ok') {
        // `picture`: true once the website has it. A patch says nothing about it.
        const picture = op === 'put' && job.keep.data.image ? { picture: !needsPicture } : {};
        record.sent.push([hid, { ...job.keep, ...picture }]);
        if (job.page) record.pages.push(job.page);
        if (op === 'delete' && job.image) out.freedPicture = true;
      } else if (status === 'deleted') {
        record.sent.push([hid, { ...job.keep, gone: true }]);
      } else if (status === 'unknown' && job.whole) {
        resend.push({ change: job.whole, keep: { pageKey: job.whole.pageKey, data: job.whole.data }, page: [job.whole.pageKey, job.whole.page] });
      } else if (status === 'full') {
        out.full++;
      } else {
        reject(job);
      }
    });
    await syncState.record(record);
    return out;
  }

  async function sendPictures(key, now, still) {
    const { sent } = await syncState.sent();
    for (const [hid, entry] of sent) {
      if (entry.deleted || entry.gone || entry.rejected || entry.picture || !entry.data.image || !now.highlights.has(hid)) continue;
      const blob = await HL.pictures.get(hid);
      if (!blob) continue; // not saved yet, or its copy is missing
      still();
      let picture = true;
      try {
        await request(key, 'PUT', `/pictures/${encodeURIComponent(hid)}`, { body: blob, type: blob.type });
      } catch (err) {
        if (err.status === 413) return true; // no room: the rest won't fit either
        if (err.status === 404) continue;
        if (err.status !== 400) throw err;
        picture = 'refused'; // not a picture the website takes; asking again won't help
      }
      still();
      await syncState.record({ sent: [[hid, { ...entry, picture }]] });
    }
    return false;
  }

  class Stopped extends Error {}

  async function syncOnce() {
    const account = await syncState.get();
    if (!account || account.status !== 'on') return;
    const mine = connection;
    const still = () => {
      if (mine !== connection) throw new Stopped();
    };
    const { key } = account;
    const seen = changesSeen;
    await syncState.patch({ unsent: true });
    const stored = await chrome.storage.local.get(null);
    const now = HL.syncable(stored);
    let full = 0;
    let { picturesFull } = account;

    let jobs = plan(now, await syncState.sent());
    for (let pass = 0; jobs.length && pass < 2; pass++) {
      const resend = [];
      for (const all of batches(jobs)) {
        still();
        // Once it's full, only what doesn't need room.
        const batch = full ? all.filter((job) => job.change.op !== 'put') : all;
        full += all.length - batch.length;
        if (!batch.length) continue;
        const result = await sendBatch(key, batch, still);
        resend.push(...result.resend);
        full += result.full;
        if (result.freedPicture) picturesFull = false;
      }
      jobs = resend;
    }

    const { dailyGoal, customColors } = HL.cleanSettings(stored[HL.SETTINGS_KEY]);
    const settings = { dailyGoal, customColors };
    if (!same(settings, account.settings)) {
      still();
      await request(key, 'POST', '/sync', { body: JSON.stringify({ changes: [], settings }) });
    }
    still();
    // Asked again here: the switch may have been turned off since.
    if ((await syncState.get()).images && !picturesFull) picturesFull = await sendPictures(key, now, still);
    still();
    const { sent } = await syncState.sent();
    const rejected = [...sent.values()].filter((entry) => entry.rejected).length;
    await syncState.patch({ settings, picturesFull, full, rejected, unsent: seen !== changesSeen, error: null, lastSyncAt: Date.now() });
  }

  // One sync at a time. A change that comes in meanwhile gets another one after it.
  function sync() {
    clearTimeout(timer);
    if (running) {
      again = true;
      return running;
    }
    // Chrome stops a worker that makes no extension calls for 30 seconds, even while it uploads.
    const awake = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
    running = (async () => {
      do {
        again = false;
        try {
          await syncOnce();
          retries = 0;
        } catch (err) {
          if (err instanceof Stopped) continue;
          await failed(err);
          return;
        }
      } while (again);
    })().finally(() => {
      clearInterval(awake);
      running = null;
    });
    return running;
  }

  async function failed(err) {
    if (err.status === 401) {
      // Removed on the website, or its account is gone. The key is no use any more.
      connection++;
      await syncState.connect({ status: 'removed' });
      return;
    }
    if (!(err instanceof SyncError)) console.warn('[Highlight] sync failed:', err);
    await syncState.patch({ error: err instanceof SyncError ? err.message : 'Something went wrong while syncing.' });
    if (retries++ < MAX_RETRIES) timer = setTimeout(sync, RETRY_MS);
  }

  async function syncSoon() {
    changesSeen++;
    const account = await syncState.get();
    if (!account || account.status !== 'on') return;
    if (!account.unsent) await syncState.patch({ unsent: true });
    retries = 0;
    clearTimeout(timer);
    timer = setTimeout(sync, WAIT_MS);
  }

  const quietly = (promise) => promise.catch((err) => console.warn('[Highlight] sync:', err));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (Object.keys(changes).some((key) => key.startsWith(HL.PAGE_KEY_PREFIX) || key === HL.SETTINGS_KEY)) quietly(syncSoon());
  });
  chrome.runtime.onStartup.addListener(() => quietly(syncSoon()));
  // This worker was stopped before it finished.
  quietly(syncState.get().then((account) => account && account.unsent && syncSoon()));

  // ---- From the extension's own pages ----------------------------------------------

  const ACTIONS = {
    async [MSG.SYNC_NOW]({ again: retryPictures }) {
      if (retryPictures) await syncState.patch({ picturesFull: false });
      retries = 0;
      await sync();
    },
    async [MSG.SYNC_START]({ images }) {
      await syncState.patch({ status: 'on', images: images === true, unsent: true });
      quietly(sync());
    },
    async [MSG.SYNC_IMAGES]({ images }) {
      await syncState.patch({ images: images === true, picturesFull: false });
      if (images) quietly(sync());
    },
    [MSG.SYNC_DISCONNECT]: disconnect
  };

  async function disconnect() {
    const account = await syncState.get();
    connection++;
    clearTimeout(timer);
    await syncState.clear();
    if (account && account.key) await forget(account.key);
  }

  // Makes a key useless. If that fails, it can still be removed in the website's Settings.
  const forget = (key) => request(key, 'DELETE', '/connection').catch(() => {});

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    const action = msg && Object.hasOwn(ACTIONS, msg.type) && ACTIONS[msg.type];
    if (!action) return false;
    // Content scripts can send messages too, and sync isn't theirs to control.
    if (!(sender.url || '').startsWith(chrome.runtime.getURL(''))) return false;
    action(msg).then(
      () => sendResponse({ ok: true }),
      (err) => {
        console.warn('[Highlight] sync:', err);
        sendResponse({ ok: false });
      }
    );
    return true; // respond asynchronously
  });

  // ---- From the website's Connect page ---------------------------------------------

  // The manifest lets only the website send these.
  //   { type: 'hello' }                  -> { ok, connected }: is the extension here?
  //   { type: 'connect', key, browser }  -> { ok }: the key the website made for this browser
  chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
    if (sender.origin !== HL.SITE || !msg) return false;
    const answer = msg.type === 'hello' ? hello() : msg.type === 'connect' ? connect(msg) : null;
    if (!answer) return false;
    answer.then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  });

  async function hello() {
    const account = await syncState.get();
    return { ok: true, connected: !!account && account.status === 'on' };
  }

  // Keeps the key and shows the sync page. Nothing is sent until Start sync is clicked there.
  async function connect({ key }) {
    if (typeof key !== 'string' || !/^hlk_[\w-]{20,100}$/.test(key)) return { ok: false };
    const old = await syncState.get();
    if (old && old.status === 'on') return { ok: false, connected: true };
    // From the server and not the message: it also shows that the key works.
    const { email, browser } = await request(key, 'GET', '/connection');
    connection++;
    await syncState.connect({ key, email, browser, status: 'pending', images: false });
    if (old && old.key) forget(old.key);
    await chrome.tabs.create({ url: chrome.runtime.getURL('sync/sync.html') });
    return { ok: true };
  }
})();
