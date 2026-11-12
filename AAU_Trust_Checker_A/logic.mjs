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
    venue: work.primary_location?.source?.display_name || 'Unknown publication',
    url,
    abstract: reconstructAbstract(work.abstract_inverted_index).slice(0, 1600)
  };
}
export function hashClaim(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16);
}
export function assessmentKey(claim, sourceId) { return `${hashClaim(claim)}:${sourceId}`; }
export function storageKeyForChat(url) { return `aau-evidence-map-a:${new URL(url).pathname}`; }
