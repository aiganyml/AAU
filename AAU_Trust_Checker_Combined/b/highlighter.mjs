// Concept B — highlights inside the ChatGPT answer.
// These functions are injected into the chatgpt.com tab with
// chrome.scripting.executeScript, so each one must be completely
// self-contained (no imports, no outside variables).

// items: [{ claim, number, tier, label }]. Returns how many claims were highlighted.
export function pageHighlight(items) {
  const STYLE_ID = 'aau-b-style';
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .aau-b-mark { border-radius: 3px; padding: 1px 0; cursor: pointer; box-decoration-break: clone; -webkit-box-decoration-break: clone; transition: outline-color .2s; outline: 2px solid transparent; }
      .aau-b-mark[data-tier="check-first"] { background: #fde2e1; box-shadow: inset 0 -2px #d64541; }
      .aau-b-mark[data-tier="consider"] { background: #fff0cf; box-shadow: inset 0 -2px #e0a21b; }
      .aau-b-mark[data-tier="source-found"] { background: #e7f5ec; box-shadow: inset 0 -2px #3aa36a; }
      .aau-b-mark[data-tier="pending"] { background: #edf0f4; }
      .aau-b-mark:hover { filter: brightness(.96); }
      .aau-b-mark.aau-b-flash { outline: 3px solid #2864cd !important; outline-offset: 2px; background: #b9d8ff !important; box-shadow: 0 0 0 3px rgba(40,100,205,.20); }
      .aau-b-num { font-size: .68em; font-weight: 700; margin-left: 2px; padding: 0 4px; border-radius: 8px; color: #fff; vertical-align: super; line-height: 1; cursor: pointer; }
      .aau-b-num[data-tier="check-first"] { background: #d64541; }
      .aau-b-num[data-tier="consider"] { background: #b77d00; }
      .aau-b-num[data-tier="source-found"] { background: #2e8b57; }
      .aau-b-num[data-tier="pending"] { background: #8a94a6; }
      @media (prefers-color-scheme: dark) {
        .aau-b-mark[data-tier="check-first"] { background: rgba(214,69,65,.28); }
        .aau-b-mark[data-tier="consider"] { background: rgba(224,162,27,.25); }
        .aau-b-mark[data-tier="source-found"] { background: rgba(58,163,106,.25); }
        .aau-b-mark[data-tier="pending"] { background: rgba(138,148,166,.25); }
      }`;
    document.head.append(style);
  }
  // A/B switching: remove marks created by the other concept first.
  document.querySelectorAll('.aau-a-num').forEach(n => n.remove());
  document.querySelectorAll('.aau-a-mark').forEach(m => {
    const parent=m.parentNode; m.replaceWith(...m.childNodes); parent?.normalize();
  });
  // Remove earlier highlights first.
  document.querySelectorAll('.aau-b-num').forEach(n => n.remove());
  document.querySelectorAll('.aau-b-mark').forEach(m => {
    const parent = m.parentNode; m.replaceWith(...m.childNodes); parent?.normalize();
  });

  const messages = [...document.querySelectorAll('[data-markdown-text-style="assistant-message"], [data-message-author-role="assistant"]')];
  let root = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const md = messages[i].querySelector('[data-markdown-text-style="assistant-message"]') || messages[i];
    if (md.innerText?.trim()) { root = md; break; }
  }
  if (!root) return 0;

  const norm = ch => /\s/.test(ch) ? ' ' : ch.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').toLowerCase();
  const normalize = text => {
    let out = '';
    for (const ch of String(text)) { const c = norm(ch); if (c === ' ' && (out === '' || out.endsWith(' '))) continue; out += c; }
    return out.trim();
  };
  // Build one normalized string of the answer, remembering where each character came from.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = ''; const map = [];
  // Add a space only between different blocks (paragraph, list item, heading).
  // Bold/inline wrappers — including ChatGPT's display:contents spans — are not blocks.
  const blockOf = el => {
    for (; el && el !== root; el = el.parentElement) {
      const d = getComputedStyle(el).display;
      if (!d.startsWith('inline') && d !== 'contents') return el;
    }
    return root;
  };
  let lastBlock = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue;
    const block = blockOf(node.parentElement);
    if (lastBlock && block !== lastBlock && text && !text.endsWith(' ')) { text += ' '; map.push(null); }
    lastBlock = block;
    for (let i = 0; i < value.length; i++) {
      const c = norm(value[i]);
      if (c === ' ' && (text === '' || text.endsWith(' '))) continue;
      text += c; map.push({ node, offset: i });
    }
  }

  // 1) Find every claim first, before changing the page.
  const used = [];
  const matches = [];
  for (const item of items) {
    const full = normalize(item.claim);
    const target = normalize(item.highlightText || item.claim);
    const inside = full.indexOf(target);
    if (target.length < 10 || inside < 0) continue;
    // Locate the whole claim first. Never paint an approximate prefix match:
    // a stale or edited answer must not receive an unrelated colored span.
    const fullBegin = text.indexOf(full);
    if (fullBegin < 0) continue;
    const begin = fullBegin + inside, length = target.length;
    if (used.some(([a, b]) => begin < b && begin + length > a)) continue;
    used.push([begin, begin + length]);
    matches.push({ item, begin, end: begin + length });
  }
  // 2) Turn them into pieces of individual text nodes.
  const order = new Map(); let k = 0;
  for (const m of map) if (m && !order.has(m.node)) order.set(m.node, k++);
  const byNode = new Map();
  const lastNodeOf = new Map();
  for (const match of matches) {
    const pieces = new Map();
    for (let i = match.begin; i < match.end; i++) {
      const m = map[i]; if (!m) continue;
      const piece = pieces.get(m.node) || { from: m.offset, to: m.offset + 1 };
      piece.from = Math.min(piece.from, m.offset); piece.to = Math.max(piece.to, m.offset + 1);
      pieces.set(m.node, piece);
    }
    let lastNode = null;
    for (const [node, piece] of pieces) {
      if (!byNode.has(node)) byNode.set(node, []);
      byNode.get(node).push({ ...piece, item: match.item });
      if (!lastNode || order.get(node) > order.get(lastNode)) lastNode = node;
    }
    if (lastNode) lastNodeOf.set(match.item, lastNode);
  }
  // 3) Wrap each piece, working from the end of each text node so offsets stay valid.
  const lastMark = new Map();
  for (const [node, pieces] of byNode) {
    pieces.sort((a, b) => b.from - a.from);
    for (const { from, to, item } of pieces) {
      if (to < node.nodeValue.length) node.splitText(to);
      const middle = from > 0 ? node.splitText(from) : node;
      const mark = document.createElement('span');
      mark.className = 'aau-b-mark'; mark.dataset.tier = item.tier; mark.dataset.aauBNumber = String(item.number);
      mark.title = `${item.displayNumber||item.number} · ${item.label} — click to see why`;
      middle.replaceWith(mark); mark.append(middle);
      mark.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'aau-b-open-claim', number: item.number }));
      if (lastNodeOf.get(item) === node) lastMark.set(item, mark);
    }
  }
  // 4) Add the small number badge after each claim.
  let count = 0;
  for (const [item, mark] of lastMark) {
    const num = document.createElement('sup');
    num.className = 'aau-b-num'; num.dataset.tier = item.tier; const display=item.displayNumber||item.number;num.textContent = display>=1&&display<=20?String.fromCodePoint(0x2460+display-1):`(${display})`;
    num.title = `${item.label} — click to see why`;
    num.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'aau-b-open-claim', number: item.number }));
    mark.after(num);
    count++;
  }
  return { count, numbers: [...lastMark.keys()].map(item=>item.number) };
}

// Scroll the ChatGPT answer to one highlighted claim and flash it.
export function pageScrollTo(number) {
  // The ChatGPT answer may already be visible. Scroll AND clearly flash its text.
  const marks = [...document.querySelectorAll(`.aau-b-mark[data-aau-b-number="${number}"]`)];
  if (!marks.length) return false;
  const target = marks[0];
  target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  // Apply a temporary inline highlight, independent of old injected stylesheet
  // versions that may remain in the tab after an extension reload.
  marks.forEach(mark => {
    const previous = {
      outline: mark.style.getPropertyValue('outline'),
      outlinePriority: mark.style.getPropertyPriority('outline'),
      background: mark.style.getPropertyValue('background-color'),
      backgroundPriority: mark.style.getPropertyPriority('background-color'),
      shadow: mark.style.getPropertyValue('box-shadow'),
      shadowPriority: mark.style.getPropertyPriority('box-shadow'),
    };
    mark.style.setProperty('outline', '3px solid #145ac9', 'important');
    mark.style.setProperty('background-color', '#8ec5ff', 'important');
    mark.style.setProperty('box-shadow', '0 0 0 4px rgba(20,90,201,.28)', 'important');
    setTimeout(() => {
      if (!mark.isConnected) return;
      if (previous.outline) mark.style.setProperty('outline', previous.outline, previous.outlinePriority);
      else mark.style.removeProperty('outline');
      if (previous.background) mark.style.setProperty('background-color', previous.background, previous.backgroundPriority);
      else mark.style.removeProperty('background-color');
      if (previous.shadow) mark.style.setProperty('box-shadow', previous.shadow, previous.shadowPriority);
      else mark.style.removeProperty('box-shadow');
    }, 2500);
  });
  return true;
}

export function pageClear() {
  document.querySelectorAll('.aau-b-num').forEach(n => n.remove());
  document.querySelectorAll('.aau-b-mark').forEach(m => {
    const parent = m.parentNode; m.replaceWith(...m.childNodes); parent?.normalize();
  });
  return true;
}

