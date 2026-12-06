// Research context is separate from the original text used for numbering/highlights.
const DEPENDENT = /^(?:it|this|that|they|these|those)\b/i;
const VERB = /\s+(?:can|may|might|could|will|does|do|is|are|was|were|has|have|helps?|improv\w*|reduc\w*|increas\w*|support\w*|affect\w*|impair\w*|prevent\w*|regulat\w*|lower\w*|benefit\w*|promot\w*|disrupt\w*|strengthen\w*|enhanc\w*|play\w*|form\w*|bind\w*|slow\w*|produc\w*)\b/i;

export function withoutLabel(claim) {
  let text=String(claim || '').replace(/^[^.!?:]{2,40}:\s+/, '').trim()
    .replace(/^(?:for example|for instance|e\.g\.)[,\s]*/i,'');
  // Attribution is metadata, not the intervention to search. Preserve the
  // original displayed sentence in the calling app.
  const attributed=text.match(/^(.{1,180}?)\b(?:found|shows?|reported|suggests?|demonstrated|observed)\s+that\s+(.+)$/i);
  if(attributed && (/\b(?:research|study|studies|trial|trials|meta-analysis|meta-analyses)\b/i.test(attributed[1])
      || /\bet\s+al\.\s*\(?\d{4}\)?/i.test(attributed[1])
      || /^[A-Z][\p{L}'’-]+(?:\s+[A-Z][\p{L}'’-]+){0,3}\s*\(\d{4}\)/u.test(attributed[1])))text=attributed[2];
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
export function researchClaim(claim, claims, question='', answer='') {
  let text = withoutLabel(claim);
  if (DEPENDENT.test(text)) {
    // "This shows that X" carries a full claim X; check X itself.
    const reported=text.match(/^(?:this|that|it)\s+(?:shows|suggests|means|indicates|demonstrates)\s+that\s+(.+)$/i);
    if(reported && !DEPENDENT.test(reported[1]))return researchClaim(reported[1],claims,question,answer);
    // "This is why…", "That is because…" refer to a whole idea, not one subject.
    if (/^(?:this|that|these|those|it)\s+(?:is|was)\s+(?:why|how|because)\b/i.test(text)) return null;
    const index = claims.indexOf(claim);
    if (index <= 0) return null;
    // Resolve the referent before attaching question population context.
    const previous = researchClaim(claims[index - 1], claims.slice(0, index));
    const subject = previous && claimSubject(previous).replace(/\s+(?:also|really|actually|even|still|often|usually|generally)$/i,'');
    if(!subject)return null;
    text=text.replace(DEPENDENT,subject);
  }
  const explicit=populationScope(text),context=populationScope(question)||populationScope(answer);
  // Never rewrite an explicit child/animal population into an adult claim.
  // Broad human wording can inherit the question's more specific age group.
  if((!explicit || explicit==='human') && ['adult','child','human'].includes(context)
      && explicit!==context){
    const label={adult:'adults',child:'children',human:'humans'}[context];
    text=text.replace(/[.!?]$/,'')+` in ${label}.`;
  }
  return text;
}

// Conservative lexical guard; it never establishes support or contradiction.
export function conceptWords(text) {
  return [...new Set(String(text || '').toLowerCase()
    .replace(/physical activity|physical activities/g, 'exercise')
    .replace(/insomnia/g, 'sleep').replace(/fibre/g,'fiber')
    .match(/[a-z]{3,}/g) || [])]
    .map(w => w.replace(/ies$/, 'y').replace(/(?:ing|ed|s)$/, ''));
}
const SUBJECT_STOP = new Set('the a an regular regularly consistent adequate insufficient poor good enough more less most some all every each additional average nightly hour hours daily day per adults adult people person gram grams milligram milligrams consuming getting of dietary approximately about roughly intake consumption dose doses'.split(' '));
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

// Conservative population gates. Lexical scope is not proof of a study design.
const ADULT=/\b(?:adults?|men|women|elderly|older people|college students|university students)\b/i;
const CHILD=/\b(?:children|childhood|child|adolescents?|infants?|toddlers?|pediatric|paediatric|teenagers?|teens?)\b/i;
const HUMAN=/\b(?:humans?|people|persons?|patients?|participants?|volunteers?|subjects?)\b/i;
const ANIMAL=/\b(?:guinea[ -]pigs?|cavia porcellus|rats?|rattus|mice|mouse|mus musculus|murine|rodents?|rabbits?|hamsters?|gerbils?|pigs?|porcine|swine|zebrafish|drosophila|dogs?|canine|cats?|feline|macaques?|monkeys|non[ -]?human primates|animal models?)\b/i;
const LAB=/\b(?:in vitro|cell cultures?|cultured cells?|cell lines?)\b/i;
// Evidence that humans were the actual study participants, not background
// wording such as "fiber lowers cholesterol in humans and animals".
const HUMAN_STUDY=/\b(?:\d+\s+(?:(?:healthy|older|young|adult|male|female|human)\s+){0,3}(?:adults?|men|women|patients?|participants?|volunteers?|subjects?|children)|(?:recruited|enrolled|randomi[sz]ed|assigned)\s+(?:(?:\d+|healthy|older|young|adult|male|female|human)\s+){0,4}(?:adults?|men|women|patients?|participants?|volunteers?|subjects?|children)|(?:adults?|men|women|patients?|participants?|volunteers?|subjects?|children)\s+(?:were\s+)?(?:recruited|enrolled|randomi[sz]ed|assigned))\b/i;
export function populationScope(text){
  const adult=ADULT.test(text),child=CHILD.test(text);
  if(adult&&child)return 'human';
  if(adult)return 'adult';
  if(child)return 'child';
  if(ANIMAL.test(text)||LAB.test(text))return 'animal';
  return HUMAN.test(text)?'human':null;
}
export function populationCompatible(claim,text,title=''){
  const target=populationScope(claim);
  if(!['adult','child','human'].includes(target))return true;
  // An explicitly animal/lab-titled paper is excluded even when its abstract
  // mentions humans in the introduction. Conservative: mixed reviews may drop.
  if(ANIMAL.test(title)||LAB.test(title))return false;
  const actualHuman=HUMAN_STUDY.test(text);
  if((ANIMAL.test(text)||LAB.test(text))&&!actualHuman)return false;
  if(target==='adult'&&CHILD.test(title)&&!ADULT.test(title))return false;
  if(target==='child'&&ADULT.test(title)&&!CHILD.test(title))return false;
  if(target==='adult'&&CHILD.test(text)&&!ADULT.test(text))return false;
  if(target==='child'&&ADULT.test(text)&&!CHILD.test(text))return false;
  return true;
}

// Unknown population can remain a candidate but cannot establish whole-claim
// support/opposition for a specific human target. The model must still agree.
export function populationEstablished(claim,text,title=''){
  if(!populationCompatible(claim,text,title))return false;
  const target=populationScope(claim);
  if(target==='adult')return ADULT.test(text);
  if(target==='child')return CHILD.test(text);
  if(target==='human')return ADULT.test(text)||CHILD.test(text)||HUMAN.test(text);
  return true;
}

