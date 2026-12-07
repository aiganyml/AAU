import "./test-hook.mjs";
// Loaded by every side-panel page (chooser, Concept A, Concept B).
// Lets the "Verify this answer" button on chatgpt.com (launcher.js) know the panel
// is open, so the button hides while the panel is showing.
if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
  chrome.storage?.local?.set({ 'aau-trust-checker:hint-done': Date.now() }).catch(() => {});
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'aau-panel-open?') sendResponse(true);
  });
}
