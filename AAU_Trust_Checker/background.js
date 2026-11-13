chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// The hint on chatgpt.com has a "Verify now" button. Chrome only lets the
// side panel open from the background script, in response to that click.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'aau-open-panel' || !sender.tab?.id) return;
  chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
});
