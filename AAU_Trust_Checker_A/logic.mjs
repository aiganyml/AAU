// Reusable dependency-free text helpers for Evidence Map.
export function extractClaims(answer) {
  const lines = answer.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const firstListIndex = lines.findIndex(line => /^(?:[-*•]\s*|\d+[.)]\s+)/.test(line));
  const content = firstListIndex > 0 && lines[firstListIndex - 1]?.endsWith(':')
    ? lines.slice(firstListIndex)
    : lines;
  const candidates = content
    .flatMap(line => line.split(/(?<=[.!?])\s+/))
    .map(text => text.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(text => text.length >= 25 && !/[?:]$/.test(text));
  return [...new Set(candidates)].slice(0, 10);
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
