chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// The "Verify this answer" button on chatgpt.com (launcher.js) asks to open the side panel.
// sidePanel.open must run directly inside this handler: it needs the user's click.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'aau-open-panel' || !sender.tab) return;
  chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
});
