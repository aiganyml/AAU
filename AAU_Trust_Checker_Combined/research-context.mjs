// Research context is separate from the original text used for numbering/highlights.
const DEPENDENT = /^(?:it|this|that|they|these|those)\b/i;
const VERB = /\s+(?:can|may|might|could|will|does|do|is|are|was|were|has|have|helps?|improv\w*|reduc\w*|increas\w*|support\w*|affect\w*|impair\w*|prevent\w*|regulat\w*|lower\w*|benefit\w*|promot\w*|disrupt\w*|strengthen\w*|enhanc\w*|play\w*|form\w*|bind\w*|slow\w*)\b/i;

export function withoutLabel(claim) {
  return String(claim || '').replace(/^[^.!?:]{2,40}:\s+/, '').trim();
}
export function claimSubject(claim) {
  const text = withoutLabel(claim);
  const boundary = text.search(VERB);
  if (boundary < 0) return '';
  const subject = text.slice(0, boundary).trim();
  // Do not guess the referent of ambiguous or compound subjects.
  if (subject.length > 100 || /\b(?:and|or)\b/i.test(subject) || DEPENDENT.test(subject)) return '';
  return subject;
}
export function researchClaim(claim, claims) {
  const text = withoutLabel(claim);
  if (!DEPENDENT.test(text)) return text;
  const index = claims.indexOf(claim);
  if (index <= 0) return null;
  const previous = researchClaim(claims[index - 1], claims.slice(0, index));
  const subject = previous && claimSubject(previous);
  return subject ? text.replace(DEPENDENT, subject) : null;
}

// Conservative lexical guard; it never establishes support or contradiction.
export function conceptWords(text) {
  return [...new Set(String(text || '').toLowerCase()
    .replace(/physical activity|physical activities/g, 'exercise')
    .replace(/insomnia/g, 'sleep')
    .match(/[a-z]{3,}/g) || [])]
    .map(w => w.replace(/ies$/, 'y').replace(/(?:ing|ed|s)$/, ''));
}
const SUBJECT_STOP = new Set('the a an regular consistent adequate insufficient poor good enough more less most some all every daily adults adult people person'.split(' '));
export function subjectMatches(claim, text) {
  const subject = claimSubject(claim);
  const words = conceptWords(subject).filter(w => !SUBJECT_STOP.has(w));
  if (!words.length) return false;
  const sourceWords = new Set(conceptWords(text));
  // The final content word normally names the subject; modifiers alone cannot match it.
  return sourceWords.has(words[words.length - 1]);
}
