import { researchStorageKey } from '../research-state.mjs';
// Reusable dependency-free text helpers for Evidence Map.
export function extractClaims(answer) {
  const lines = String(answer || '').split(/\n+/).map(line => line.trim()).filter(Boolean);
  const bulletLine = /^(?:[-*•]\s+|\d{1,2}[.)]\s+)/;
  // When the answer uses a list of factual points, the list items are the
  // claims. Do not split an introductory paragraph or "et al." into cards.
  const listItems = lines
    .filter(line => bulletLine.test(line))
    .map(line => line.replace(bulletLine, '').trim())
    .filter(isCandidateClaim);
  if (listItems.length >= 2) return [...new Set(listItems)].slice(0, 10);

  // For prose answers, separate sentences conservatively. A period followed
  // by a lower-case word ("et al. used") is not a sentence boundary.
  // DOI strings and URLs contain punctuation but no whitespace boundaries.
  const sentences = lines
    .filter(line => !/^(?:#{1,6}\s*)?(?:references|sources|bibliography)\s*:?\s*$/i.test(line))
    .flatMap(line => line.split(/(?<=[.!?])\s+(?=[A-Z“"‘(])/u))
    .map(line => line.replace(bulletLine, '').trim())
    .filter(isCandidateClaim);
  return [...new Set(sentences)].slice(0, 10);
}

function isCandidateClaim(text) {
  if (text.length < 25 || /[?:]$/.test(text)) return false;
  // Bibliographic identifiers are sources, not factual claims.
  if (/^(?:DOI\s*:?\s*)?10\.\d{4,9}\/\S+[.!?]?$/i.test(text)) return false;
  if (/^https?:\/\/\S+$/i.test(text)) return false;
  return true;
}

export function reconstructAbstract(index) {
  if (!index || typeof index !== 'object') return '';
  return Object.entries(index)
    .flatMap(([word, positions]) => (Array.isArray(positions) ? positions : []).map(position => ({ word, position })))
    .sort((a, b) => a.position - b.position).map(({ word }) => word).join(' ');
}
export function normalizeWork(work) {
  if (!work?.id) return null;
  const fallback = work.id.startsWith('https://') ? work.id : 'https://openalex.org';
  let url = fallback;
  try {
    const candidate = new URL(work.doi || fallback);
    if (candidate.protocol === 'https:') url = candidate.href;
  } catch { /* use OpenAlex landing page */ }
  return {
    id: work.id,
    title: work.display_name || 'Untitled publication',
    authors: (work.authorships || []).slice(0, 3).map(item => item.author?.display_name).filter(Boolean).join(', '),
    year: work.publication_year ?? null,
    cited: Number(work.cited_by_count) || 0,
    venue: work.primary_location?.source?.display_name || 'Unknown publication',
    url,
    abstract: reconstructAbstract(work.abstract_inverted_index).slice(0, 6000)
  };
}
export function hashClaim(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16);
}
export function assessmentKey(claim, sourceId) { return `${hashClaim(claim)}:${sourceId}`; }
export function storageKeyForChat(url, answer = '') { return researchStorageKey(url, answer, hashClaim); }

// Shared between A and B (DECISIONS.md D24): claims from the answer's structure.
// blocks = text of each paragraph, list item and table row in the ChatGPT
// answer, with headings and source chips already left out by the page reader.
const TRAILING_CHIP = /([.!?])\s+[A-Z][\w .,&()'’-]{0,40}?(?:\s*\+\d+)?\s*$/;
export function extractClaimsFromBlocks(blocks, limit = 10) {
  const out = [];
  for (const raw of blocks || []) {
    let text = String(raw || '').replace(/\s+/g, ' ').trim();
    // Remove leftover source-chip text after the last sentence ("… recovery. NHLBI, NIH +1").
    for (let i = 0; i < 2; i++) text = text.replace(TRAILING_CHIP, '$1').trim();
    const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z“"‘(])/u)
      .map(t => t.trim())
      .filter(t => isCandidateClaim(t) && !/^\d{1,2}[.)]\s/.test(t));
    for (const sentence of sentences) if (!out.includes(sentence)) out.push(sentence);
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

// Same importance formula as Concept B's priority.mjs (D5).
// Used here only to select which claims get researched first; A does not rank the UI.
const QUESTION_STOP = new Set(('a an and are as at be been being but by can could did do does for from had has have how if in into is it its may might more most of on or our should so than that the their them then there these they this those to too was were what when where which while who why will with would you your about also both each other some such very just only much many make makes made help helps get gets').split(' '));
function questionWords(text) {
  return (String(text || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [])
    .map(w => w.replace(/'s$/, '').replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, ''))
    .filter(w => w.length > 2 && !QUESTION_STOP.has(w));
}
export function importanceScore(claim, question) {
  const q = [...new Set(questionWords(question))];
  const c = new Set(questionWords(claim));
  let score = 0.5;
  let overlap = 0;
  if (q.length) {
    overlap = q.filter(w => c.has(w)).length / q.length;
    score += 0.4 * overlap;
  }
  const hasNumber = /\d/.test(claim);
  if (hasNumber) score += 0.1;
  return { score: Math.min(1, +score.toFixed(3)), overlap: +overlap.toFixed(3), hasNumber };
}
// Deterministic shared selection order: same as Concept B's first eight.
export function selectClaimsForSearch(claims, question, limit = 8) {
  return claims.map((claim,i)=>({claim,i,score:importanceScore(claim,question).score}))
    .sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,limit).map(x=>x.claim);
}

