// One cache namespace for A/B, invalidated when context/evidence rules change.
export const RESEARCH_VERSION = 'context-evidence-v8';
export function researchStorageKey(url, answer, hash) {
  return `aau-trust-checker:shared:${RESEARCH_VERSION}:${new URL(url).pathname}:${hash(answer)}`;
}
export function pendingResearch(claims, cache, hash) {
  return claims.filter(claim => !Object.prototype.hasOwnProperty.call(cache.sources, hash(claim)));
}
// Injected into ChatGPT; self-contained and independent of the active concept.
export function cleanAnswerText(md) {
  const copy=md.cloneNode(true);
  copy.querySelectorAll('.aau-a-num,.aau-b-num').forEach(node=>node.remove());
  return (copy.textContent || '').replace(/\s+/g,' ').trim();
}

