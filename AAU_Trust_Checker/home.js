// Home screen: lets the user pick Concept A or Concept B, then shows that
// concept's own page (unchanged) in a frame with a "Back to options" bar.
import { pageClear } from './concept-b/highlighter.mjs';

const CONCEPTS = {
  a: { name: 'Concept A — Evidence Map', page: 'concept-a/index.html' },
  b: { name: 'Concept B — Verification Priority', page: 'concept-b/index.html' }
};
const home = document.querySelector('#home');
const concept = document.querySelector('#concept');
const frame = document.querySelector('#concept-frame');
const conceptName = document.querySelector('#concept-name');
let current = null;

function openConcept(id) {
  current = id;
  conceptName.textContent = CONCEPTS[id].name;
  frame.src = CONCEPTS[id].page;
  home.hidden = true;
  concept.hidden = false;
  document.querySelector('#back').focus();
}

// Concept B colors the claims inside the ChatGPT answer. Remove those marks
// when leaving it, so they are not left behind under Concept A.
async function clearHighlights() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url || new URL(tab.url).origin !== 'https://chatgpt.com') return;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageClear });
  } catch { /* tab closed or not running as an extension */ }
}

function backToOptions() {
  const leaving = current;
  current = null;
  frame.src = 'about:blank';
  concept.hidden = true;
  home.hidden = false;
  if (leaving === 'b') clearHighlights();
  document.querySelector(`[data-concept="${leaving}"]`)?.focus();
}

document.querySelectorAll('[data-concept]').forEach(button => {
  button.addEventListener('click', () => openConcept(button.dataset.concept));
});
document.querySelector('#back').addEventListener('click', backToOptions);

// Opening the panel once means the user found the extension: hide the hint on chatgpt.com.
try { chrome.storage?.local?.set({ 'aau-trust-checker:hint-done': true }); } catch { /* not running as an extension */ }
