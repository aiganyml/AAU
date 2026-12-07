chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Track panel visibility per Chrome window. Chrome 142+ provides real onOpened
// and onClosed events, so the page button can reappear without a page reload.
// Do not infer whether the panel is closed from whether its page can respond
// to a message: that context can outlive the visible panel.
// The MV3 service worker can sleep; keep the open windows in session storage.
const openWindowIds = new Set();
const ready = chrome.storage.session.get('aau-open-windows').then(data => {
  for (const id of data?.['aau-open-windows'] || []) openWindowIds.add(id);
}).catch(() => {});
function saveOpenWindows() {
  chrome.storage.session.set({ 'aau-open-windows': [...openWindowIds] }).catch(() => {});
}

function notifyLauncher(windowId, open) {
  chrome.tabs.query({ windowId }).then(tabs => {
    for (const tab of tabs) {
      if (tab.id == null) continue;
      chrome.tabs.sendMessage(tab.id, { type: 'aau-panel-visibility', open }).catch(() => {
        // Not every tab has the ChatGPT content script installed.
      });
    }
  }).catch(() => {});
}

chrome.sidePanel.onOpened?.addListener(async info => {
  await ready;
  openWindowIds.add(info.windowId);
  saveOpenWindows();
  notifyLauncher(info.windowId, true);
});

chrome.sidePanel.onClosed?.addListener(async info => {
  await ready;
  openWindowIds.delete(info.windowId);
  saveOpenWindows();
  notifyLauncher(info.windowId, false);
});

// The page's button opens the side panel; other tabs can ask its current state.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'aau-panel-visibility?') {
    ready.then(() => sendResponse(openWindowIds.has(sender.tab?.windowId)));
    return true;
  }
  if (message?.type === 'aau-test?') {
    // Developer test hook: on only when test-hook.local.json exists (git-ignored).
    fetch(chrome.runtime.getURL('test-hook.local.json')).then(r => sendResponse(r.ok)).catch(() => sendResponse(false));
    return true;
  }
  if (message?.type !== 'aau-open-panel' || !sender.tab) return;
  // Open directly in the user's click handler to preserve user activation.
  chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
});
