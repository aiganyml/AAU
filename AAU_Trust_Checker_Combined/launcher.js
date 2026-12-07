// "Verify this answer" button shown on chatgpt.com.
// It sits inside the page, so the user does not have to find the toolbar shield:
// clicking it opens the side panel with the Concept A / Concept B choice.
// Visible when there is an answer and the side panel is closed; reappears on close without reloading.
(() => {
  if (window.__aauLauncher) return; window.__aauLauncher = true;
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

  const alive = () => { try { return Boolean(chrome.runtime?.id); } catch { return false; } };
  const hasAnswer = () => Boolean(document.querySelector(ANSWER)) || location.pathname.startsWith('/c/');
  let panelOpen = false;
  let gotVisibilityEvent = false;
  const update = () => { button.hidden = panelOpen || !hasAnswer(); };

  // Chrome 142+ emits a real onClosed event. The background forwards it to
  // this page so the launcher reappears immediately, without reloading ChatGPT.
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type !== 'aau-panel-visibility') return;
    gotVisibilityEvent = true;
    panelOpen = message.open === true;
    update();
  });

  // The background tracks the state per window; this handles new chat tabs.
  chrome.runtime.sendMessage({ type: 'aau-panel-visibility?' })
    .then(isOpen => { if (!gotVisibilityEvent) { panelOpen = isOpen === true; update(); } })
    .catch(() => { if (!gotVisibilityEvent) { panelOpen = false; update(); } });

  button.addEventListener('click', () => {
    if (!alive()) return;
    chrome.runtime.sendMessage({ type: 'aau-open-panel' }).catch(() => {});
  });

  // Show the button as soon as an answer appears in the conversation.
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return; queued = true;
    setTimeout(() => { queued = false; update(); }, 400);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.documentElement.append(host);
  update();

  // Developer test hook (dormant unless test-hook.local.json exists; see test-hook.mjs).
  // Lets an automated test on this page drive the side panel and read its log.
  chrome.runtime.sendMessage({ type: 'aau-test?' }).then(on => {
    if (on !== true) return;
    window.addEventListener('message', async event => {
      const msg = event.data;
      if (event.source !== window || !msg?.aauTest || msg.reply) return;
      let result;
      try {
        if (msg.action === 'log') result = await chrome.storage.local.get(['aau-test:log', 'aau-test:snap', 'aau-test:events']);
        else if (msg.action === 'clear-log') { await chrome.storage.local.remove(['aau-test:log', 'aau-test:events']); result = { ok: true }; }
        else result = await chrome.runtime.sendMessage({ ...msg, type: 'aau-test' });
      } catch (error) { result = { error: String(error?.message || error) }; }
      window.postMessage({ aauTest: true, reply: true, id: msg.id, result }, '*');
    });
    document.documentElement.dataset.aauTest = 'on';
  }).catch(() => {});
})();
