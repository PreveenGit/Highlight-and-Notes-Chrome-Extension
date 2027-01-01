// Service worker: handles the keyboard commands, the right-click menu for saving pictures
// and the icon's "OFF" badge, and keeps the copies of saved images (shared/pictures.js).
// Website sync, off until the user connects, is in sync/engine.js.
importScripts('shared/common.js', 'shared/rich.js', 'shared/pictures.js', 'library/data.js', 'sync/state.js', 'sync/diff.js', 'sync/engine.js');

const OPEN_SIDE_PANEL = 'open-side-panel'; // command name in manifest.json

// Chrome forgets the badge when it restarts, so set it each time this worker starts.
// The onStartup listener is also what starts the worker with the browser. The popup
// updates the badge when the switch is used.
HL.getSettings()
  .then(HL.showOnIcon)
  .catch((err) => console.warn('[Highlight] could not set the badge:', err));
chrome.runtime.onStartup.addListener(tidyPicturesSoon);

chrome.runtime.onInstalled.addListener(({ reason }) => {
  // 1.8 gave Learn more its own question; earlier versions saved it as the note.
  HL.migrateLearnQuestions()
    .catch((err) => console.warn('[Highlight] migration failed:', err))
    // Someone who just installed Highlight has nothing new to read about in the guide.
    // After the migration, since both save the settings.
    .then(() => reason === 'install' && HL.setSettings({ guideSeen: HL.featureVersion() }))
    .catch((err) => console.warn('[Highlight] could not save the settings:', err));
  // A first install opens the welcome page. Updates don't open anything: the
  // popup's "?" shows a "New" dot instead.
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') });
  createMenu().catch((err) => console.warn('[Highlight] could not add the menu:', err));
  // Chrome remembers this one too. An update sets it again, for the version in it.
  chrome.runtime.setUninstallURL(HL.goodbyeUrl()).catch((err) => console.warn('[Highlight] could not set the goodbye page:', err));
  tidyPicturesSoon();
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === OPEN_SIDE_PANEL) {
    // Must be called right away: opening the panel needs the command's user gesture.
    if (tab) chrome.sidePanel.open({ windowId: tab.windowId });
  } else if ([HL.MSG.HIGHLIGHT_SELECTION, HL.MSG.ADD_NOTE, HL.MSG.SAVE_AREA, HL.MSG.READER].includes(command)) {
    sendToPage(tab, command);
  }
});

// Forwards a shortcut or the menu to the page's content script. False when there is none:
// chrome:// pages, the Web Store, or a tab that was open before the extension was
// installed (reload it).
async function sendToPage(tab, type, details = {}) {
  if (!tab) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id === undefined) return false;
  try {
    await chrome.tabs.sendMessage(tab.id, { type, ...details });
    return true;
  } catch {
    return false;
  }
}

// ---- Saving images -----------------------------------------------------------------

// The right-click menu: "Save image" on a picture, "Save a screenshot" elsewhere. Never both,
// since Chrome would then put them in a submenu. Chrome remembers the menu, so it's only made
// when the extension is installed or updated. It's gone while highlighting is switched off.
const MENU = [
  { id: HL.MSG.SAVE_IMAGE, title: 'Save image to Highlight', contexts: ['image'] },
  { id: HL.MSG.SAVE_AREA, title: 'Save a screenshot to Highlight…', contexts: ['page', 'video'] }
];

async function createMenu() {
  const { enabled } = await HL.getSettings();
  await chrome.contextMenus.removeAll();
  for (const item of MENU) {
    chrome.contextMenus.create({ ...item, documentUrlPatterns: ['http://*/*', 'https://*/*', 'file:///*'], visible: enabled });
  }
}

chrome.contextMenus.onClicked.addListener(async ({ menuItemId, srcUrl }, tab) => {
  if (!MENU.some((item) => item.id === menuItemId)) return;
  if (await sendToPage(tab, menuItemId, { src: srcUrl })) return;
  // Nothing on the page can say so, so the icon does, until the page is reloaded.
  const { id: tabId } = tab;
  await chrome.action.setBadgeText({ tabId, text: '!' });
  await chrome.action.setTitle({ tabId, title: "Highlight can't save images on this page. Try reloading it." });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const job =
    msg && msg.type === HL.MSG.PUT_PICTURE ? putPicture(msg)
    : msg && msg.type === HL.MSG.CAPTURE_TAB ? captureTab(sender.tab)
    : null;
  if (!job) return false;
  job.then(sendResponse, (err) => {
    console.warn('[Highlight] could not save the image:', err);
    sendResponse({ ok: false });
  });
  return true; // respond asynchronously
});

async function putPicture({ id, data }) {
  const blob = HL.pictures.fromDataUrl(data);
  if (!blob || typeof id !== 'string') return { ok: false };
  await HL.pictures.put(id, blob);
  return { ok: true };
}

// Chrome allows this in a tab where the menu, the shortcut or the popup was just used (the
// activeTab permission).
async function captureTab(tab) {
  if (!tab || !tab.active) return { ok: false };
  return { ok: true, data: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }) };
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  const { [HL.SETTINGS_KEY]: settings, ...pages } = changes;
  if (settings) {
    const { enabled } = HL.cleanSettings(settings.newValue);
    for (const { id } of MENU) chrome.contextMenus.update(id, { visible: enabled }).catch(() => {}); // not made yet
  }
  const images = (page) => ((page && page.highlights) || []).filter((h) => h.image).map((h) => h.id);
  const removed = Object.values(pages).some(({ oldValue, newValue }) => {
    const kept = new Set(images(newValue));
    return images(oldValue).some((id) => !kept.has(id));
  });
  if (removed) tidyPicturesSoon();
});

// Deletes the copies of images that are no longer in the library. Not right away: the
// library can undo a delete for a few seconds, and an imported picture arrives just before
// its highlight. So only the ones not needed at two moments, some time apart, go.
const TIDY_MS = 12000; // two of these fit in the 30 seconds Chrome keeps an idle worker
let tidyTimer = null;

function tidyPicturesSoon() {
  clearTimeout(tidyTimer);
  tidyTimer = setTimeout(async () => {
    try {
      const unused = await unusedPictures();
      if (!unused.length) return;
      await new Promise((resolve) => setTimeout(resolve, TIDY_MS));
      const still = new Set(await unusedPictures());
      await HL.pictures.remove(unused.filter((id) => still.has(id)));
    } catch (err) {
      console.warn('[Highlight] could not tidy up saved images:', err);
    }
  }, TIDY_MS);
}

async function unusedPictures() {
  const ids = await HL.pictures.ids();
  if (!ids.length) return [];
  const used = new Set();
  for (const page of Object.values(await chrome.storage.local.get(null))) {
    if (page && Array.isArray(page.highlights)) page.highlights.forEach((h) => used.add(h.id));
  }
  return ids.filter((id) => !used.has(id));
}
