// The website sync page: connect, agree to what's uploaded, then see how it's going.
// The work itself is in the service worker (engine.js).
(() => {
  const HL = globalThis.HL;
  const { MSG, syncState } = HL;
  const $ = (id) => document.getElementById(id);
  const count = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

  $('siteName').textContent = new URL(HL.SITE).host;
  $('openSite').href = `${HL.SITE}/home`;

  async function render() {
    const account = await syncState.get();
    const section = !account || account.status === 'removed' ? 'off' : account.status;
    for (const id of ['off', 'pending', 'on']) $(id).hidden = id !== section;
    $('removed').hidden = !account || account.status !== 'removed';
    if (section === 'pending') await renderPending(account);
    if (section === 'on') renderOn(account);
  }

  async function renderPending({ email }) {
    const { highlights, images, skipped } = HL.syncable(await chrome.storage.local.get(null));
    $('pendingEmail').textContent = email;
    $('count').textContent = highlights.size ? `Upload ${count(highlights.size, 'highlight')} now?` : 'Start syncing the highlights you make?';
    $('pendingImagesText').textContent = images === 1 ? 'Also upload 1 image or screenshot' : `Also upload ${images ? images.toLocaleString() : 'saved'} images and screenshots`;
    $('skipped').hidden = !skipped;
    $('skipped').textContent = `${count(skipped, 'highlight')} on files from this computer won't be uploaded.`;
  }

  function renderOn({ email, browser, images, unsent, error, lastSyncAt, rejected, full, picturesFull }) {
    $('email').textContent = email;
    $('browser').textContent = `“${browser}”`;
    $('images').checked = images;
    $('status').textContent = error
      ? `${error} It will try again.`
      : unsent || !lastSyncAt
        ? 'Syncing…'
        : `Up to date. Last synced ${HL.ago(lastSyncAt)}.`;
    const problems = [
      full && `Your website library is full, so ${count(full, 'highlight')} couldn't be added.`,
      rejected && `${count(rejected, 'highlight')} couldn't be uploaded, usually because of its size.`,
      images && picturesFull && "There's no room left for more images on the website. Delete some, then click Sync now."
    ].filter(Boolean);
    $('problems').hidden = !problems.length;
    $('problems').replaceChildren(
      ...problems.map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      })
    );
  }

  // Sends one message to the service worker, with the button that did it switched off.
  async function act(button, type, details = {}) {
    button.disabled = true;
    $('error').hidden = true;
    const answer = await chrome.runtime.sendMessage({ type, ...details }).catch(() => null);
    button.disabled = false;
    if (!answer || !answer.ok) {
      $('error').textContent = "That didn't work. Try again.";
      $('error').hidden = false;
    }
    await render();
  }

  $('connect').addEventListener('click', () => chrome.tabs.create({ url: `${HL.SITE}/connect` }));
  $('start').addEventListener('click', (e) => act(e.target, MSG.SYNC_START, { images: $('pendingImages').checked }));
  $('cancel').addEventListener('click', (e) => act(e.target, MSG.SYNC_DISCONNECT));
  $('images').addEventListener('change', (e) => act(e.target, MSG.SYNC_IMAGES, { images: e.target.checked }));
  $('syncNow').addEventListener('click', (e) => act(e.target, MSG.SYNC_NOW, { again: true }));
  $('disconnect').addEventListener('click', (e) => act(e.target, MSG.SYNC_DISCONNECT));

  render();
  // IndexedDB has no change events, and this is one small read.
  setInterval(() => document.hidden || render(), 1500);
  document.addEventListener('visibilitychange', () => document.hidden || render());
})();
