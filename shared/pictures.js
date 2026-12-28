// The copies of saved images, in the extension's own IndexedDB: highlight id -> Blob.
//
// A saved image is a highlight with an `image` field (see content/store.js), kept with
// the others in chrome.storage.local. The picture itself is kept here instead, because
// the library and the popup read all of chrome.storage.local at once.
//
// Only the extension's own pages and its service worker can open this database. On a web
// page IndexedDB is the page's, so content scripts send the picture to background.js.
(() => {
  const HL = (globalThis.HL = globalThis.HL || {});
  const DB = 'highlight';
  const STORE = 'pictures';
  // Picture files that are kept as they are. No SVG: unlike these, it can hold scripts.
  const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];

  let opening = null;
  function open() {
    opening =
      opening ||
      new Promise((resolve, reject) => {
        const request = indexedDB.open(DB, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => {
          const db = request.result;
          // Closed by Chrome, or by a newer version of the extension: open it again next time.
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

  // Runs `work` on the store and resolves with its request's result once it's saved.
  async function run(mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request && request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  }

  // Blob -> "data:image/png;base64,…", for messages, backups and exported pages.
  function toDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // The other way round; null for anything that isn't one of TYPES.
  function fromDataUrl(url) {
    if (typeof url !== 'string') return null;
    const comma = url.indexOf(',');
    const type = TYPES.find((name) => url.slice(0, comma) === `data:${name};base64`);
    if (!type) return null;
    try {
      const data = atob(url.slice(comma + 1));
      const bytes = new Uint8Array(data.length);
      for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
      return bytes.length ? new Blob([bytes], { type }) : null;
    } catch {
      return null; // not base64
    }
  }

  // The saved images on these pages (HL.data.toPages): { highlight id: data: address }.
  async function dataUrlsOf(pages) {
    const out = {};
    for (const h of pages.flatMap((page) => page.highlights)) {
      const blob = h.image && (await HL.pictures.get(h.id));
      if (blob) out[h.id] = await toDataUrl(blob);
    }
    return out;
  }

  HL.pictures = {
    TYPES,
    put: (id, blob) => run('readwrite', (store) => store.put(blob, id)),
    get: async (id) => (await run('readonly', (store) => store.get(id))) || null,
    ids: () => run('readonly', (store) => store.getAllKeys()),
    // Bytes taken by all of them together. The pictures themselves aren't read for this.
    size: async () => (await run('readonly', (store) => store.getAll())).reduce((sum, blob) => sum + blob.size, 0),
    remove: (ids) =>
      run('readwrite', (store) => {
        ids.forEach((id) => store.delete(id));
      }),
    toDataUrl,
    fromDataUrl,
    dataUrlsOf
  };
})();
