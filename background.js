// Service worker: handles the keyboard commands and the icon's "OFF" badge.
importScripts('shared/common.js');

const OPEN_SIDE_PANEL = 'open-side-panel'; // command name in manifest.json

// Chrome forgets the badge when it restarts, so set it each time this worker starts.
// The onStartup listener does nothing itself: having one is what starts the worker
// with the browser. The popup updates the badge when the switch is used.
HL.getSettings()
  .then(HL.showOnIcon)
  .catch((err) => console.warn('[Highlight] could not set the badge:', err));
chrome.runtime.onStartup.addListener(() => {});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  // 1.8 gave Learn more its own question; earlier versions saved it as the note.
  HL.migrateLearnQuestions().catch((err) => console.warn('[Highlight] migration failed:', err));
  // A first install opens the guide as a welcome. Updates don't open anything: the
  // popup's "?" shows a "New" dot instead.
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('guide/guide.html#welcome') });
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === OPEN_SIDE_PANEL) {
    // Must be called right away: opening the panel needs the command's user gesture.
    if (tab) chrome.sidePanel.open({ windowId: tab.windowId });
  } else if (command === HL.MSG.HIGHLIGHT_SELECTION || command === HL.MSG.ADD_NOTE) {
    sendToPage(tab, command);
  }
});

// Forwards a shortcut to the page's content script.
async function sendToPage(tab, type) {
  if (!tab) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id === undefined) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type });
  } catch {
    // No content script here: chrome:// pages, the Web Store, or a tab that was
    // open before the extension was installed (reload it).
  }
}
