// "Verify this answer" button shown on chatgpt.com.
// It sits inside the page, so the user does not have to find the toolbar shield:
// clicking it opens the side panel with the Concept A / Concept B choice.
// Visible whenever the conversation has an answer and the side panel is closed.
(() => {
  if (window.__aauLauncher) return; window.__aauLauncher = true;
  const OPENED_KEY = 'aau-trust-checker:hint-done'; // written by panel-open.mjs each time the panel opens
  const ANSWER = '[data-markdown-text-style="assistant-message"], [data-message-author-role="assistant"]';

  const host = document.createElement('div');
  host.id = 'aau-launcher-host';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      button { position: fixed; right: 24px; bottom: 132px; z-index: 2147483647; display: flex; align-items: center; gap: 10px;
        padding: 8px 18px 8px 8px; border: 0; border-radius: 999px; background: #2864cd; color: #fff; cursor: pointer; text-align: left;
        box-shadow: 0 8px 24px rgba(23,38,60,.28); font: 13px/1.3 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        animation: pulse 1.8s ease-out 4; }
      button[hidden] { display: none; }
      button:hover { background: #1f53b0; }
      button:focus-visible { outline: 3px solid #9dbbee; outline-offset: 2px; }
      .shield { flex: none; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%; background: #fff; }
      .shield img { width: 24px; height: 24px; display: block; }
      strong { display: block; font-size: 14px; font-weight: 600; }
      small { display: block; margin-top: 1px; font-size: 11px; color: #dbe6fa; }
      @keyframes pulse { 0% { box-shadow: 0 8px 24px rgba(23,38,60,.28), 0 0 0 0 rgba(40,100,205,.55); }
        100% { box-shadow: 0 8px 24px rgba(23,38,60,.28), 0 0 0 16px rgba(40,100,205,0); } }
      @media (prefers-reduced-motion: reduce) { button { animation: none; } }
    </style>
    <button type="button" hidden aria-label="Verify this answer with AAU Trust Checker">
      <span class="shield"><img src="${chrome.runtime.getURL('assets/icons/shield-48.png')}" alt=""></span>
      <span><strong>Verify this answer</strong><small>Check its claims and sources</small></span>
    </button>`;
  const button = shadow.querySelector('button');

  let panelOpen = false;
  const alive = () => { try { return Boolean(chrome.runtime?.id); } catch { return false; } };
  const hasAnswer = () => Boolean(document.querySelector(ANSWER)) || location.pathname.startsWith('/c/');
  const update = () => { button.hidden = panelOpen || !hasAnswer(); };

  button.addEventListener('click', () => {
    if (!alive()) return;
    chrome.runtime.sendMessage({ type: 'aau-open-panel' }).catch(() => {});
    panelOpen = true; update();
  });

  // Ask the side panel whether it is open (panel-open.mjs answers; no answer means closed).
  async function checkPanel() {
    if (!alive()) { clearInterval(timer); observer.disconnect(); host.remove(); return; } // extension was reloaded
    if (document.visibilityState !== 'visible') return;
    try { panelOpen = (await chrome.runtime.sendMessage({ type: 'aau-panel-open?' })) === true; }
    catch { panelOpen = false; }
    update();
  }
  const timer = setInterval(checkPanel, 1500);
  document.addEventListener('visibilitychange', checkPanel);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[OPENED_KEY]) { panelOpen = true; update(); }
  });

  // Show the button as soon as an answer appears in the conversation.
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return; queued = true;
    setTimeout(() => { queued = false; update(); }, 400);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.documentElement.append(host);
  checkPanel();
})();
