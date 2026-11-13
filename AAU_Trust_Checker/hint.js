// First-time hint on chatgpt.com, adapted from Concept B's hint (D23).
// Points at the toolbar shield and offers a button that opens the side panel,
// so the user needs no instructions. Shown until the panel has been opened
// once or the hint is dismissed.
(() => {
  const KEY = 'aau-trust-checker:hint-done';
  if (window.__aauHint) return; window.__aauHint = true;
  chrome.storage.local.get(KEY).then(data => { if (!data[KEY]) show(); }).catch(() => {});

  function show() {
    const host = document.createElement('div');
    host.id = 'aau-hint-host';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .hint { position: fixed; top: 14px; right: 18px; z-index: 2147483647; width: 280px; padding: 14px 16px 14px;
          background: #2864cd; color: #fff; border-radius: 12px;
          box-shadow: 0 10px 30px rgba(23,38,60,.28); font: 13px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          animation: hint-in .25s ease-out; }
        .hint::before { content: ''; position: absolute; top: -6px; right: 34px; width: 13px; height: 13px; background: #2864cd;
          transform: rotate(45deg); border-radius: 2px; }
        .row { display: flex; gap: 10px; align-items: flex-start; }
        img { width: 30px; height: 30px; flex: none; padding: 3px; border-radius: 8px; background: #fff; }
        strong { display: block; font-size: 13px; margin-bottom: 2px; padding-right: 20px; }
        p { margin: 0; color: #e3ecfb; }
        small { display: block; margin-top: 8px; color: #cddcf6; font-size: 11px; }
        .actions { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
        button { font: inherit; cursor: pointer; }
        button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        .open { padding: 7px 14px; border: 0; border-radius: 8px; background: #fff; color: #2864cd; font-weight: 600; }
        .open:hover { background: #eef4ff; }
        .later { padding: 0; border: 0; background: transparent; color: #e3ecfb; text-decoration: underline; text-underline-offset: 2px; }
        .close { position: absolute; top: 8px; right: 8px; width: 24px; height: 24px; border: 0; border-radius: 6px;
          background: transparent; color: #d5e2f8; font-size: 16px; line-height: 1; }
        .close:hover { background: rgba(255,255,255,.16); color: #fff; }
        @keyframes hint-in { from { opacity: 0; transform: translateY(-4px); } }
        @media (prefers-reduced-motion: reduce) { .hint { animation: none; } }
      </style>
      <div class="hint" role="dialog" aria-label="AAU Trust Checker tip">
        <button class="close" type="button" aria-label="Dismiss tip">×</button>
        <div class="row">
          <img src="${chrome.runtime.getURL('assets/icons/shield-48.png')}" alt="">
          <div>
            <strong>Verify this AI answer</strong>
            <p>Click the blue shield in your toolbar, or the button below, to check the claims in this answer against research papers.</p>
            <div class="actions">
              <button class="open" type="button">Verify now</button>
              <button class="later" type="button">Not now</button>
            </div>
            <small>Can't see the shield? Click the puzzle-piece icon and pin "AAU Trust Checker".</small>
          </div>
        </div>
      </div>`;
    const done = () => { host.remove(); chrome.storage.local.set({ [KEY]: true }).catch(() => {}); };
    shadow.querySelector('.open').addEventListener('click', () => {
      // The panel's home screen records that the hint is done once it opens.
      chrome.runtime.sendMessage({ type: 'aau-open-panel' }).catch(() => {});
    });
    shadow.querySelector('.later').addEventListener('click', done);
    shadow.querySelector('.close').addEventListener('click', done);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEY]?.newValue) host.remove();
    });
    document.documentElement.append(host);
  }
})();
