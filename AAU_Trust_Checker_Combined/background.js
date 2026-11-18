chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Track panel visibility per Chrome window. Chrome 142+ provides real onOpened
// and onClosed events, so the page button can reappear without a page reload.
// Do not infer whether the panel is closed from whether its page can respond
// to a message: that context can outlive the visible panel.
const openWindowIds = new Set();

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

chrome.sidePanel.onOpened?.addListener(info => {
  openWindowIds.add(info.windowId);
  notifyLauncher(info.windowId, true);
});

chrome.sidePanel.onClosed?.addListener(info => {
  openWindowIds.delete(info.windowId);
  notifyLauncher(info.windowId, false);
});

// The page's button opens the side panel; other tabs can ask its current state.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'aau-panel-visibility?') {
    sendResponse(openWindowIds.has(sender.tab?.windowId));
    return;
  }
  if (message?.type !== 'aau-open-panel' || !sender.tab) return;
  // Open directly in the user's click handler to preserve user activation.
  chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
});
