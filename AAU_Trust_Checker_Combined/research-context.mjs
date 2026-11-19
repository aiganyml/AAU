// Research context is separate from the original text used for numbering/highlights.
const DEPENDENT = /^(?:it|this|that|they|these|those)\b/i;
const VERB = /\s+(?:can|may|might|could|will|does|do|is|are|was|were|has|have|helps?|improv\w*|reduc\w*|increas\w*|support\w*|affect\w*|impair\w*|prevent\w*|regulat\w*|lower\w*|benefit\w*|promot\w*|disrupt\w*|strengthen\w*|enhanc\w*|play\w*|form\w*|bind\w*|slow\w*|produc\w*)\b/i;

export function withoutLabel(claim) {
  let text=String(claim || '').replace(/^[^.!?:]{2,40}:\s+/, '').trim()
    .replace(/^(?:for example|for instance|e\.g\.)[,\s]*/i,'');
  // Attribution is metadata, not the intervention to search. Preserve the
  // original displayed sentence in the calling app.
  const attributed=text.match(/^(.{1,180}?)\b(?:found|shows?|reported|suggests?)\s+that\s+(.+)$/i);
  if(attributed && /\b(?:research|study|studies|trial|trials|meta-analysis|meta-analyses)\b/i.test(attributed[1]))text=attributed[2];
  return text;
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
    .replace(/insomnia/g, 'sleep').replace(/fibre/g,'fiber')
    .match(/[a-z]{3,}/g) || [])]
    .map(w => w.replace(/ies$/, 'y').replace(/(?:ing|ed|s)$/, ''));
}
const SUBJECT_STOP = new Set('the a an regular regularly consistent adequate insufficient poor good enough more less most some all every each additional daily day per adults adult people person gram grams milligram milligrams consuming getting of dietary approximately about roughly intake consumption dose doses'.split(' '));
export function subjectTerms(claim) {
  return [...new Set((claimSubject(claim).toLowerCase().replace(/fibre/g,'fiber').match(/[a-z]{3,}/g)||[]).filter(w=>!SUBJECT_STOP.has(w)))];
}
export function subjectMatches(claim, text) {
  const words = conceptWords(subjectTerms(claim).join(' '));
  if (!words.length) return false;
  const sourceWords = new Set(conceptWords(text));
  // Intervention modifiers matter: Qigong exercise is not automatically
  // aerobic exercise, and insoluble fiber is not soluble fiber.
  return words.every(word=>sourceWords.has(word));
}

// Only explicit population clashes are rejected; unknown groups remain unknown.
export function populationCompatible(claim,text){
  const adult=/\badults?\b/i,child=/\b(?:children|adolescents|infants|pediatric)\b/i;
  if(adult.test(claim)&&child.test(text)&&!adult.test(text))return false;
  if(child.test(claim)&&adult.test(text)&&!child.test(text))return false;
  if(adult.test(claim)&&/\b(?:rats|mice|murine|rodents)\b/i.test(text)&&!adult.test(text))return false;
  return true;
}
