// Clear either concept's highlights when entering chooser or changing views.
import { pageClear as clearB } from './b/highlighter.mjs';
import { pageClear as clearA } from './a/highlighter.mjs';

(async () => {
  try {
    if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return;
    let [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || new URL(tab.url).origin !== 'https://chatgpt.com') return;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: clearB });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: clearA });
  } catch { /* tab closed or not a ChatGPT page */ }
})();
