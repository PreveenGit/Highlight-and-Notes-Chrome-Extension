// What the website sync remembers, for the service worker, the popup and the sync page.
//
// It's in an IndexedDB of its own rather than chrome.storage.local, because content
// scripts can read all of chrome.storage.local, and the sync key opens the user's synced
// highlights. Nothing is here until the user connects.
//
//   state  one record, "account":
//            key, email, browser    from connecting on the website
//            status                 'pending' (connected, not started) or 'on'
//            images                 also send images and screenshots
//            unsent                 something may have changed since the last full sync
//            lastSyncAt, error      for the sync page
//            rejected, full         highlights the website couldn't take; `full`: it's at its limit
//            picturesFull           no room for more pictures
//            settings               the settings as last sent or received
//            rev                    the website's change counter: everything up to it is here
//   sent   highlight id -> what the website has: { pageKey, data, picture }, or
//          { deleted: true } for one that was deleted, here or there. `gone`: deleted there
//          before this browser connected, so it stays here and isn't sent
//   pages  page key -> { url, title } as last sent or received
(() => {
  const HL = (globalThis.HL = globalThis.HL || {});

  // The website, and its server. Sync is the only part of the extension that talks to them.
  HL.SITE = 'https://highlight.preveenchandran.in';
  HL.API = `${HL.SITE}/api/highlights`;

  // The website's page for sending an idea or a problem. The version goes along in the
  // address, so an answer can fit what they have; the page says so.
  HL.suggestUrl = () => `${HL.SITE}/suggest?v=${chrome.runtime.getManifest().version}`;
  // And the one Chrome opens when the extension is removed, which asks why.
  HL.goodbyeUrl = () => `${HL.SITE}/goodbye?v=${chrome.runtime.getManifest().version}`;

  const STORES = ['state', 'sent', 'pages'];
  let opening = null;
  function open() {
    opening =
      opening ||
      new Promise((resolve, reject) => {
        const request = indexedDB.open('highlight-sync', 1);
        request.onupgradeneeded = () => STORES.forEach((name) => request.result.createObjectStore(name));
        request.onsuccess = () => {
          const db = request.result;
          db.onclose = () => (opening = null);
          db.onversionchange = () => {
            db.close();
            opening = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          opening = null;
          reject(request.error);
        };
      });
    return opening;
  }

  // One transaction over all three stores: everything in `work` is saved, or nothing is.
  async function run(mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORES, mode);
      const out = work(Object.fromEntries(STORES.map((name) => [name, transaction.objectStore(name)])));
      transaction.oncomplete = () => resolve(out);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  }

  function readMap(store) {
    const map = new Map();
    store.openCursor().onsuccess = ({ target: { result: cursor } }) => {
      if (!cursor) return;
      map.set(cursor.key, cursor.value);
      cursor.continue();
    };
    return map;
  }

  HL.syncState = {
    // The account record, or null when this browser isn't connected.
    async get() {
      const request = await run('readonly', ({ state }) => state.get('account'));
      return request.result || null;
    },
    // Merges `patch` into the account. Does nothing once disconnected.
    patch: (patch) =>
      run('readwrite', ({ state }) => {
        const request = state.get('account');
        request.onsuccess = () => request.result && state.put({ ...request.result, ...patch }, 'account');
      }),
    // A newly connected account. Everything about the one before it is dropped.
    connect: (account) =>
      run('readwrite', (stores) => {
        STORES.forEach((name) => stores[name].clear());
        stores.state.put(account, 'account');
      }),
    clear: () => run('readwrite', (stores) => STORES.forEach((name) => stores[name].clear())),
    // What the website has: { sent, pages }, both Maps.
    sent: () => run('readonly', ({ sent, pages }) => ({ sent: readMap(sent), pages: readMap(pages) })),
    // Records what was just sent or received: lists of [key, value].
    record: ({ sent = [], pages = [] }) =>
      run('readwrite', (stores) => {
        sent.forEach(([id, value]) => (value ? stores.sent.put(value, id) : stores.sent.delete(id)));
        pages.forEach(([key, value]) => (value ? stores.pages.put(value, key) : stores.pages.delete(key)));
      })
  };

  // What could be synced: highlights on web pages. Not file:// pages, whose addresses
  // show folder names from this computer.
  HL.syncable = function syncable(stored) {
    const highlights = new Map(); // id -> { pageKey, data }
    const pages = new Map(); // page key -> { url, title }
    let skipped = 0;
    let images = 0;
    for (const [pageKey, page] of Object.entries(stored)) {
      if (!pageKey.startsWith(HL.PAGE_KEY_PREFIX) || !page || !Array.isArray(page.highlights)) continue;
      if (!/^hl:https?:/i.test(pageKey) || !/^https?:/i.test(page.url)) {
        skipped += page.highlights.length;
        continue;
      }
      pages.set(pageKey, { url: page.url, title: String(page.title || '').slice(0, 1000) });
      for (const { id, ...data } of page.highlights) {
        if (highlights.has(id)) continue;
        highlights.set(id, { pageKey, data });
        if (data.image) images++;
      }
    }
    return { highlights, pages, skipped, images };
  };
})();
