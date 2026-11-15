// Concept B — first-time hint on chatgpt.com (DECISIONS.md D23).
// Shows a small note pointing at the toolbar shield until the user opens
// the side panel once, or dismisses the note.
(() => {
  const KEY = 'aau-trust-checker-b:hint-done';
  if (window.__aauBHint) return; window.__aauBHint = true;
  chrome.storage.local.get(KEY).then(data => { if (!data[KEY]) show(); }).catch(() => {});

  function show() {
    const host = document.createElement('div');
    host.id = 'aau-b-hint-host';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .hint { position: fixed; top: 14px; right: 18px; z-index: 2147483647; width: 270px; padding: 14px 16px 12px;
          background: #fff; color: #17263c; border: 1px solid #c9d7ef; border-radius: 12px;
          box-shadow: 0 10px 30px rgba(23,38,60,.18); font: 13px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .hint::before { content: ''; position: absolute; top: -8px; right: 34px; width: 14px; height: 14px; background: #fff;
          border-left: 1px solid #c9d7ef; border-top: 1px solid #c9d7ef; transform: rotate(45deg); }
        .row { display: flex; gap: 10px; align-items: flex-start; }
        img { width: 28px; height: 28px; flex: none; }
        strong { display: block; font-size: 13px; margin-bottom: 2px; }
        p { margin: 0; color: #41546c; }
        small { display: block; margin-top: 8px; color: #617086; font-size: 11px; }
        button { margin-top: 10px; padding: 6px 14px; border: 0; border-radius: 7px; background: #2864cd; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
        button:hover { background: #1f53b0; }
      </style>
      <div class="hint" role="dialog" aria-label="AAU Trust Checker tip">
        <div class="row">
          <img src="${chrome.runtime.getURL('assets/icons/shield-48.png')}" alt="">
          <div>
            <strong>Check this answer</strong>
            <p>Click the blue shield in your toolbar, at the top right, to see which claims to check first.</p>
            <small>Can't see the shield? Click the puzzle-piece icon and pin "AAU Trust Checker-B".</small>
            <button type="button">Got it</button>
          </div>
        </div>
      </div>`;
    const done = () => { host.remove(); chrome.storage.local.set({ [KEY]: true }).catch(() => {}); };
    shadow.querySelector('button').addEventListener('click', done);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEY]?.newValue) host.remove();
    });
    document.documentElement.append(host);
  }
})();
