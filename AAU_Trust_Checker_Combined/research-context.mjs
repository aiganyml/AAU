import {normalizedText, rootOf} from './text-norm.mjs';
// Research context is separate from the original text used for numbering/highlights.
const DEPENDENT = /^(?:it|this|that|they|these|those)\b/i;
export const VERB = /\s+(?:can|may|might|could|will|does|do|is|are|was|were|has|have|contains?|provides?|offers?|helps?|improv\w*|reduc\w*|increas\w*|support\w*|affect\w*|impair\w*|prevent\w*|regulat\w*|lower\w*|benefit\w*|promot\w*|disrupt\w*|strengthen\w*|enhanc\w*|play\w*|form\w*|bind\w*|slow\w*|produc\w*|releases?|keeps?|blocks?|causes?|makes?|suggests?|leads?|shortens?|triggers?|stimulates?)\b/i;

export function withoutLabel(claim) {
  let text=String(claim || '').replace(/^[^.!?:]{2,40}:\s+/, '').trim()
    .replace(/^(?:for example|for instance|e\.g\.)[,\s]*/i,'');
  // Attribution is metadata, not the intervention to search. Preserve the
  // original displayed sentence in the calling app.
  const attributed=text.match(/^(.{1,180}?)\b(?:found|shows?|showed|reported|suggests?|demonstrated|observed|reaffirmed|confirmed|concluded|indicated|indicates)\s+that\s+(.+)$/i);
  if(attributed && (/\b(?:research|study|studies|trial|trials|review|analysis|meta-analysis|meta-analyses)\b/i.test(attributed[1])
      || /\bet\s+al\.\s*\(?\d{4}\)?/i.test(attributed[1])
      || /^[A-Z][\p{L}'’-]+(?:\s+[A-Z][\p{L}'’-]+){0,3}\s*\(\d{4}\)/u.test(attributed[1])))text=attributed[2];
  // "Research involving 650,000 children found no increased risk of autism…"
  // -> "no increased risk of autism…" (the finding, not the attribution).
  const nullFinding=text.match(/^(.{1,180}?)\b(?:has |have )?(?:found|shown|showed|reported|demonstrated|observed|reaffirmed|confirmed)\s+(no\b.+)$/i);
  if(nullFinding && /\b(?:research|study|studies|trial|trials|review|analysis|meta-analys[ie]s)\b/i.test(nullFinding[1]))text=nullFinding[2];
  return text;
}
// A predicate with no subject: "Contains…", "Provides…", "High in fiber…".
const NO_SUBJECT = /^(?:contains?|provides?|offers?|delivers?|supplies|gives?|has|have|helps?|supports?|keeps?|promotes?|boosts?|lowers?|raises?|reduces?|decreases?|increases?|improves?|prevents?|protects?|releases?|builds?|learns?|encourages?|strengthens?|enhances?|regulates?|triggers?|stimulates?|causes?|affects?|makes?|may|can|could|is|are|(?:very |extremely )?(?:high|rich|low|loaded|packed|full)\s+(?:in|with|of))\b/i;
const TOPIC_STOP = new Set(('is are was were be do does did can could should would will may might it its this that these those what which who how why when where '+
  'good bad healthy unhealthy health healthier better worse best worst safe effective benefit benefits beneficial effect effects '+
  'for to of in on at by with about and or a an the my your our me i you we they them really actually much many more most '+
  'eat eating drink drinking take taking use using help helps true false okay ok '+
  'affect affects cause causes caused reduce reduces improve improves prevent prevents lead leads increase increases decrease decreases '+
  'lower lowers raise raises boost boosts harm harms damage work works make makes get getting regularly daily').split(' '));
// The first content word of the question, used as the topic of subjectless list items.
// The topic of the question: the first run of up to two content words
// ("regular exercise", "screen time", "avocado"), used as the subject of
// claims that start with a verb ("Contains fiber", "Releases endorphins").
// The head of a multi-word topic: "western roman empire" -> "roman empire".
export function topicHead(topic) {
  const words = String(topic || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  return words.slice(-2).join(' ');
}
export function questionTopic(question) {
  // A proper name in the question is the topic ("the Western Roman Empire").
  const proper = String(question || '').slice(1).match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/);
  if (proper) return proper[0].toLowerCase();
  // A noun with a one-letter or numeric designator is one term ("vitamin C",
  // "omega 3", "type 2 diabetes", "COVID 19").
  const designated = String(question || '').match(/\b(?!(?:is|in|on|at|to|of|or|an|as|by|be|do|it|vs)\b)[a-z]{3,}[\s-]+(?:[a-z]|\d{1,3})\b(?![\w'’])/i);
  if (designated && !/\b(?:a|i)$/i.test(designated[0])) {
    const term = designated[0].toLowerCase().replace(/-/g, ' ');
    // "type 2" names a kind of the noun that follows ("type 2 diabetes").
    const next = String(question).slice(designated.index + designated[0].length).toLowerCase().match(/^\s+([a-z]{3,})/);
    return /\d$/.test(term) && next && !TOPIC_STOP.has(next[1]) ? `${term} ${next[1]}` : term;
  }
  const words = String(question || '').toLowerCase().replace(/[’']s\b/g, '').match(/[a-z][a-z'-]{1,}/g) || [];
  const start = words.findIndex(w => w.length > 2 && !TOPIC_STOP.has(w));
  if (start < 0) return '';
  const phrase = [words[start]];
  if (words[start + 1] && words[start + 1].length > 2 && !TOPIC_STOP.has(words[start + 1])) phrase.push(words[start + 1]);
  return phrase.join(' ');
}
// Leading connectives and adverbials are not part of the subject:
// "However, excessively high dropout rates…", "During training, dropout…",
// "Even 20–30 minutes of moderate exercise…".
const LEAD = /^(?:(?:yes|however|but|and|so|also|still|moreover|furthermore|in addition|therefore|thus|overall|importantly|notably|in fact|even|only|just|generally|typically|usually|often)\b,?\s*|(?:during|in|for|among|after|before|when|while|with|without|at)\b[^,]{1,60},\s*)+/i;
const PRONOUN_SUBJECT = /^(?:you|we|i|he|she|they|it|one|people|someone|anyone|everyone|this|that|these|those|no|not|none|neither|nor|without)$/i;
export function claimSubject(claim) {
  const text = withoutLabel(claim).replace(LEAD, '');
  const boundary = text.search(VERB);
  if (boundary < 0) return '';
  // An adverb ends the subject ("dropout randomly deactivates…" -> "dropout");
  // a leading one is dropped ("excessively high dropout rates").
  const subject = text.slice(0, boundary).trim().replace(/^(?:(?!(?:nightly|daily|weekly|early|only|family|elderly)\b)[a-z]+ly\s+)+/i, '').replace(/\s+(?!(?:nightly|daily|weekly|early|only|family|elderly)\b)[a-z]+ly\s+[a-z]+(?:es|s|ed)\b.*$/i, '').replace(/[,;]$/, '').trim();
  // Do not guess the referent of ambiguous or compound subjects.
  if (subject.length > 100 || /\b(?:and|or)\b/i.test(subject) || DEPENDENT.test(subject)) return '';
  // "Research involving 650,000 children found no increased risk…": the
  // research is not the subject being studied, so there is no subject to match.
  if (/\b(?:research|study|studies|review|analysis|analyses|trial|trials|evidence|scientists|researchers|historians|experts|doctors|data|survey)\b/i.test(subject)) return '';
  if (PRONOUN_SUBJECT.test(subject)) return '';
  // A gerund subject is about its object: "Starting vitamin C after symptoms
  // appear" -> "vitamin C"; "Comparing oneself with …" has no object to match.
  const gerund = subject.match(/^([A-Za-z]+ing)\s+(.+)$/);
  if (gerund && !/^(?:during|morning|evening|nothing|something|anything|everything|king|spring|string)$/i.test(gerund[1])) {
    const object = gerund[2].replace(/\s+(?:after|before|during|when|while|with|without|for|at|in|on|to|from|by|as|against)\s+.*$/i, '').trim();
    if (!object || /^(?:oneself|yourself|yourselves|themselves|ourselves|himself|herself|myself|itself|it|them|this|that|others?)$/i.test(object)) return '';
    return object;
  }
  return subject;
}
export function researchClaim(claim, claims, question='', answer='') {
  let text = withoutLabel(claim);
  // "Lowers bad cholesterol (LDL): Rich in monounsaturated fats…" — the label
  // is the claim and the body its explanation (pass 4: the label was dropped
  // and a fat-content sentence turned the claim green).
  const label = String(claim || '').match(/^([^.!?:]{2,40}):\s+/);
  // A content label ("Provides dietary fiber: Helps manage cholesterol…") is
  // not the health claim; the body is (pass-5 review B2).
  const contentLabel = label && /^(?:contains?|provides?|offers?|delivers?|supplies|(?:very |extremely )?(?:rich|high|low|packed|loaded|full)\b|(?:a |an )?(?:good |great |excellent )?source)/i.test(label[1].trim());
  if (label && !contentLabel && NO_SUBJECT.test(label[1].trim())) text = label[1].trim() + '.';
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
  // List items such as "Heart health: Contains monounsaturated fats…" lose
  // their subject once the label is removed. Give them the answer's topic
  // from the question ("is avocado good for health?" → "Avocado contains…").
  if (NO_SUBJECT.test(text)) {
    const topic = questionTopic(question);
    if (!topic) return null;
    // "Rich in fiber" -> "Avocado is rich in fiber" (a verb keeps the subject detectable).
    const verb = /^(?:(?:very |extremely )?(?:high|rich|low|loaded|packed|full)\s+(?:in|with|of))\b/i.test(text) ? 'is ' : '';
    text = `${topic[0].toUpperCase()}${topic.slice(1)} ${verb}${text[0].toLowerCase()}${text.slice(1)}`;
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
// Domain-general: US spelling, abbreviations the text defines and English
// morphology (vaccination = vaccine, autistic = autism). No topic synonyms.
// Other names for the question's topic, suggested per question by the on-device
// AI during planning ("social media" for "screen time", "caffeine" for
// "coffee") and saved with the plan. No names are built in.
let TOPIC_ALIASES = [];
export function setTopicAliases(aliases = [], topic = '') {
  const target = String(topic || '').toLowerCase().trim();
  TOPIC_ALIASES = target ? (Array.isArray(aliases) ? aliases : [])
    .map(a => String(a || '').toLowerCase().trim()).filter(a => a && a !== target)
    // Matched by word roots, so "caffeinated" and the stem "caffein" count too.
    .map(a => ({re: new RegExp(`\\b${a.split(/[\s-]+/).map(w => rootOf(w).replace(/[^a-z0-9]/g, '')).join('[a-z]*[\\s-]+')}[a-z]*`, 'i'), target})) : [];
}
export function topicAliases() { return TOPIC_ALIASES.length; }
export function conceptWords(text) {
  let normalized = normalizedText(text);
  // Another name for the topic counts as the topic itself (both ways).
  for (const {re, target} of TOPIC_ALIASES) normalized = normalized.replace(new RegExp(re.source, 'gi'), target);
  return [...new Set((normalized.replace(/(?<=[a-z])-(?=[a-z])/g,' ').match(/[a-z]{3,}/g) || []).map(rootOf))];
}
const SUBJECT_STOP = new Set('starting taking using consuming getting that which who whose where when contains contain provides provide the a an regular regularly consistent adequate insufficient poor good enough more less most some all every each additional average nightly hour hours daily day per adults adult people person gram grams milligram milligrams consuming getting drinking eating taking using doing having of dietary approximately about roughly intake consumption dose doses excessive moderate minutes minute most days weeks week rates rate levels level amount amounts high low higher lower before after during within prior following around across between among into onto from with without for over under near and nor'.split(' '));
export function subjectTerms(claim) {
  return [...new Set((claimSubject(claim).toLowerCase().replace(/fibre/g,'fiber').match(/[a-z]{3,}/g)||[]).filter(w=>!SUBJECT_STOP.has(w)))];
}
export function subjectMatches(claim, text) {
  // The head of the subject (its last two content words) must appear:
  // "aerobic exercise", "screen time", "dropout rates" — not every modifier
  // of "20–30 minutes of moderate exercise most days".
  const words = conceptWords(subjectTerms(claim).join(' ')).slice(-2);
  if (!words.length) return false;
  const sourceWords = new Set(conceptWords(text));
  // Intervention modifiers matter: Qigong exercise is not automatically
  // aerobic exercise, and insoluble fiber is not soluble fiber.
  return words.every(word=>sourceWords.has(word));
}

// Conservative population gates. Lexical scope is not proof of a study design.
const ADULT=/\b(?:adults?|men|women|elderly|older people|college students|university students)\b/i;
const CHILD=/\b(?:children|childhood|child|kids?|boys|girls|adolescents?|adolescence|infants?|toddlers?|pediatric|paediatric|teenagers?|teens?|youths?|schoolchildren|birth cohort|(?:[1-9]|1[0-7])\s*(?:and|to|-|–)\s*(?:[1-9]|1[0-7])\s*years? (?:of age|old))\b/i;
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

