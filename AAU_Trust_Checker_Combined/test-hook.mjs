// Developer test hook for automated end-to-end runs on a real ChatGPT page.
// Dormant unless the file test-hook.local.json exists in the extension folder
// (it is git-ignored and never part of the study build). When enabled, a test
// script on chatgpt.com can click buttons in this panel and read its text; every
// change of the panel's status line, every OpenAlex request and every on-device
// AI call is logged with timestamps so the test can measure each stage.
const LOG = 'aau-test:log', SNAP = 'aau-test:snap', EVENTS = 'aau-test:events';
const PIN = 'aau-test:tab', ON = 'aau-test:on';
const hasChrome = typeof chrome !== 'undefined' && chrome.runtime?.getURL;
const ls = (() => { try { return globalThis.localStorage || null; } catch { return null; } })();

// The ChatGPT tab that drives the test is pinned (for 2 hours) so a page that
// starts checking on load reads that tab. Both flags are cleared as soon as the
// hook is found to be off, so the study build behaves normally.
let wasOn = false;
try {
  const pin = JSON.parse(ls?.getItem(PIN) || 'null');
  if (pin && Date.now() - pin.at < 2 * 3600e3) globalThis.aauTestTabId = pin.id;
  wasOn = ls?.getItem(ON) === '1';
} catch { /* no storage */ }

// Timing events, buffered and flushed to chrome.storage.local.
const pending = [];
let flushQueued = false;
let hookOn = true;
function event(kind, detail) {
  if (!hookOn) return;
  pending.push({t: Date.now(), page: location.pathname, kind, detail: String(detail ?? '').slice(0, 300)});
  if (flushQueued) return;
  flushQueued = true;
  setTimeout(async () => {
    flushQueued = false;
    const batch = pending.splice(0);
    try {
      const list = (await chrome.storage.local.get(EVENTS))[EVENTS] || [];
      await chrome.storage.local.set({[EVENTS]: [...list, ...batch].slice(-600)});
    } catch { /* ignore */ }
  }, 200);
}

// Instrument fetch (OpenAlex) and the on-device model only while the hook is on.
if (wasOn && hasChrome) {
  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url || input);
    if (!url.includes('api.openalex.org')) return realFetch(input, init);
    const q = (() => { try { const u = new URL(url); return `${u.searchParams.get('search') || ''} rerank=${u.searchParams.get('rerank') || 'no'}`; } catch { return url; } })();
    event('openalex-start', q);
    try {
      const res = await realFetch(input, init);
      event('openalex-end', `${res.status} ${q}`);
      return res;
    } catch (error) { event('openalex-error', `${error?.message || error} ${q}`); throw error; }
  };
  const LM = globalThis.LanguageModel;
  if (LM?.create) {
    const realCreate = LM.create.bind(LM);
    const wrap = session => {
      const realPrompt = session.prompt.bind(session);
      session.prompt = async (text, options) => {
        const kind = /Evidence triage/.test(text) ? 'judge' : /fact-check against research papers/.test(text) ? 'plan' : 'prompt';
        const n = kind === 'judge' ? (String(text).match(/"id":/g) || []).length : '';
        event(`ai-${kind}-start`, n ? `${n} sources` : '');
        try {
          const out = await realPrompt(text, options);
          event(`ai-${kind}-end`, String(out).slice(0, 300));
          return out;
        } catch (error) { event(`ai-${kind}-error`, error?.message || error); throw error; }
      };
      if (typeof session.clone === 'function') {
        const realClone = session.clone.bind(session);
        session.clone = async (...args) => wrap(await realClone(...args));
      }
      return session;
    };
    LM.create = async (...args) => { event('ai-create-start'); const s = await realCreate(...args); event('ai-create-end'); return wrap(s); };
  }
}

async function enabled() {
  if (!hasChrome) return false;
  try { return (await fetch(chrome.runtime.getURL('test-hook.local.json'))).ok; } catch { return false; }
}

function statusText() {
  const parts = [...document.querySelectorAll('h1, [role="status"], .evidence-message')]
    .map(n => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return [...new Set(parts)].join(' | ').slice(0, 600);
}

const visibleText = () => document.body.innerText.slice(0, 60000);

enabled().then(on => {
  if (!on) {
    hookOn = false;
    try { ls?.removeItem(PIN); ls?.removeItem(ON); } catch { /* ignore */ }
    globalThis.aauTestTabId = undefined;
    return;
  }
  try { ls?.setItem(ON, '1'); } catch { /* ignore */ }
  // Status changes are stamped in the observer callback itself (a microtask), so
  // the times stay right even when a hidden or minimized window throttles timers;
  // only the storage write waits for a timer.
  let last = '', queued = false, changes = [], doneAt = 0;
  const note = () => {
    const s = statusText();
    if (s && s !== last) {
      last = s; changes.push({t: Date.now(), page: location.pathname, s});
      if (!/Checking your answer|Analyzing…|Preparing the check|Assessing…|Finding claim…/.test(s)) doneAt = Date.now();
    }
  };
  const record = async () => {
    queued = false;
    const batch = changes.splice(0);
    const snap = {t: Date.now(), url: location.pathname, text: visibleText(), changedAt: doneAt};
    const store = chrome.storage.local;
    try {
      if (batch.length) {
        const log = (await store.get(LOG))[LOG] || [];
        await store.set({[LOG]: [...log, ...batch].slice(-300)});
      }
      await store.set({[SNAP]: snap});
    } catch { /* storage unavailable */ }
  };
  new MutationObserver(() => { note(); if (!queued) { queued = true; setTimeout(record, 150); } })
    .observe(document.documentElement, {childList: true, subtree: true, characterData: true});
  document.addEventListener('visibilitychange', () => event('visibility', document.visibilityState));
  note(); record();
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== 'aau-test') return;
    // Check the ChatGPT tab that drives the test, even if another tab is active.
    if (sender?.tab?.id != null) {
      globalThis.aauTestTabId = sender.tab.id;
      try { ls?.setItem(PIN, JSON.stringify({id: sender.tab.id, at: Date.now()})); } catch { /* ignore */ }
    }
    const label = node => node.textContent.replace(/\s+/g, ' ').trim();
    if (message.action === 'click') {
      const want = String(message.text || '').toLowerCase();
      const target = [...document.querySelectorAll('button, a, summary')]
        .find(b => !b.disabled && label(b).toLowerCase().includes(want));
      if (target) target.click();
      sendResponse({ok: Boolean(target), page: location.pathname, label: target ? label(target) : null});
      return;
    }
    if (message.action === 'expand') {
      // Open every collapsed card and details block so the dump shows all evidence.
      let opened = 0;
      for (const d of document.querySelectorAll('details:not([open])')) { d.open = true; opened++; }
      for (const b of document.querySelectorAll('button[aria-expanded="false"]')) { b.click(); opened++; }
      setTimeout(() => {
        for (const d of document.querySelectorAll('details:not([open])')) { d.open = true; opened++; }
        sendResponse({ok: true, opened});
      }, 400);
      return true;
    }
    if (message.action === 'info') {
      sendResponse({ok: true, version: 3, page: location.pathname, pinned: globalThis.aauTestTabId ?? null, instrumented: wasOn});
      return;
    }
    if (message.action === 'cache') {
      // Saved results for the requesting tab's own chat only (never other chats, settings or keys).
      let path = '';
      try { path = new URL(sender?.tab?.url || '').pathname; } catch { /* no tab */ }
      chrome.storage.local.get(null).then(all => {
        const out = {};
        for (const [k, v] of Object.entries(all)) {
          if (path.length > 3 && k.startsWith('aau-trust-checker:shared:') && k.includes(`:${path}:`)) out[k] = v;
        }
        sendResponse({ok: true, cache: out});
      }).catch(error => sendResponse({ok: false, error: String(error)}));
      return true;
    }
    if (message.action === 'go') {
      sendResponse({ok: true});
      setTimeout(() => { location.href = chrome.runtime.getURL(message.path); }, 50);
      return;
    }
    if (message.action === 'dump') {
      sendResponse({ok: true, page: location.pathname, text: visibleText(),
        buttons: [...document.querySelectorAll('button, a')].map(label).filter(Boolean)});
    }
  });
});
