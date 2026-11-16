// Concept B highlights claims inside the ChatGPT page. Remove them whenever
// the panel is showing the chooser or Concept A, so they never linger there.
import { pageClear } from './b/highlighter.mjs';

(async () => {
  try {
    if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return;
    let [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || new URL(tab.url).origin !== 'https://chatgpt.com') return;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageClear });
  } catch { /* tab closed or not a ChatGPT page */ }
})();
