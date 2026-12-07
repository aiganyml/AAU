import {claimSubject, withoutLabel, VERB, conceptWords} from './research-context.mjs';
import {normalizedText, rootOf} from './text-norm.mjs';

// Lexical necessary conditions, never proof. Unknown paraphrases abstain.
// Keep separate outcomes distinct for support; collapse synonyms only for retrieval.
const STOP = new Set(('a an the and or but for from of on in at to with after before by as '+
  'can could may might will does do is are was were be been has have had it this that '+
  'help helps helped helping improve improves improved improving reduce reduces reduced reducing '+
  'increase increases increased increasing decrease decreases decreased decreasing lower lowers lowered '+
  'support supports supported supporting affect affects affected benefit benefits beneficial '+
  'enhance enhances enhanced impair impairs impaired worsen worsens worsened disrupt disrupted '+
  'people adults adult person participants subjects patient patients humans human children child adolescents infants toddlers men women elderly their your our body '+
  'more less overall total regular consistent significantly significant symptoms symptom '+
  // Filler that is not an outcome (pass 1: "you", "even", "normally" blocked valid greens).
  'provide provides provided cause causes caused produce produced produces result results broadly establish established consistently direct necessarily involved involve feel feels makes making keeps harder become becoming overly specific acting act technique randomly contain contains containing including include reliably slightly most taking proven way experience due combination into left frequent increasingly difficult maintain appear appears consistent about link not never neither nor directly between encourage encourages promote promotes regulate regulates better than generally traditional similar typically effective effectiveness you even when while which whether because primarily particularly normally available just still really make makes made '+
  'get getting enough recover recovery also especially compared control group associated association correlated correlation modest meaningful greater higher regularly consuming produces produce average approximately additional each grams gram per day reduction reductions benefits intakes intake').split(/\s+/));
// Degree and hedge adverbs (general English); manner words that carry an
// outcome ("sleep more deeply") are kept.
const DEGREE_ADVERBS=new Set(('modestly slightly significantly greatly substantially markedly considerably moderately mildly strongly highly largely partly partially '+
  'generally typically usually consistently reliably regularly likely possibly potentially relatively somewhat marginally dramatically sharply notably '+
  'clearly substantively meaningfully appreciably minimally barely hardly nearly roughly approximately').split(' '));
// Relation verbs say how the subject acts on an outcome; a quote that shares
// only the verb ("This prevents units from co-adapting") names no outcome.
const RELATION=new Set(['prevent','prevents','prevented','preventing','protect','protects','protected','protecting','alleviate','alleviates','mitigate','mitigates','cause','causes'].map(w=>rootOf(w)));
export const stemOutcome=w=>rootOf(w);
export function outcomeWords(text) {
  // Domain-general only: US spelling, abbreviations the text defines, English
  // morphology (text-norm.mjs) and relation words. No topic synonyms.
  const normalized=normalizedText(text)
    .replace(/\b(?:causal )?(?:links?|relationships?|connections?)\b/g,'link')
    // A hyphenated compound is one outcome (half-life, well-being).
    .replace(/\b([a-z]+)-([a-z]+)\b/g,'$1$2');
  return [...new Set((normalized.match(/[a-z]{3,}/g)||[])
    // Degree adverbs ("modestly", "significantly") qualify an outcome; they are
    // not one (pass 7: "modestly reduce severity" was green on "modestly
    // shortens the duration").
    .filter(w=>!STOP.has(w)&&!DEGREE_ADVERBS.has(w)&&!DESCRIPTIVE_ADJ.has(w)).map(stemOutcome))];
}
export function claimOutcomes(claim) {
  const text=withoutLabel(claim), subject=claimSubject(claim);
  if(!subject)return [];
  // The subject may follow a stripped lead-in ("However, dropout …", "Yes, …").
  const at=text.toLowerCase().indexOf(subject.toLowerCase());
  return outcomeWords(text.slice(at<0?subject.length:at+subject.length));
}
// Explicit outcome families must match even if generic words such as
// "duration" or "performance" overlap. This rejects sleep/weight papers for
// sleep/GPA claims without treating absence of evidence as contradiction.
// Outcome families (GPA/grades, memory/learning) were topic word lists; removed
// (pass-7 review B2). The general requirement is that the paper names one of the
// claim's own outcome words (outcomeMatches). Kept as a no-op for callers.
export function outcomeFamilyMatches(claim,text) {
  void claim; void text;
  return true;
}
export function outcomeMatches(claim,text) {
  if(!outcomeFamilyMatches(claim,text))return false;
  const anchors=claimOutcomes(claim);
  if(!anchors.length)return false;
  const words=new Set(outcomeWords(text));
  return anchors.some(w=>words.has(w));
}
// Descriptive words that no finding repeats ("a highly nutritious fruit rich
// in…", "bad cholesterol when replacing…"); they are not outcomes to verify.
// Pass-9 review: adjectives are dropped as whole words BEFORE stemming
// (outcomeWords). Stemming them collided with real outcomes: "several" ->
// "sever" removed "severity", "healthy" -> "health", "highly" -> "high",
// "many" -> "man", "various" -> "var".
const DESCRIPTIVE_ADJ=new Set('highly very rich good bad healthy natural important key essential great strong when which while whose where instead like such various certain many several known'.split(' '));
const DESCRIPTIVE_WORDS=('replacing replace '+
  // Generic condition nouns: "autism spectrum disorder" is about autism.
  'disorder disorders disease diseases syndrome syndromes spectrum condition conditions').split(' ');
const DESCRIPTIVE=new Set([...DESCRIPTIVE_ADJ,...DESCRIPTIVE_WORDS,...DESCRIPTIVE_WORDS.map(stemOutcome)]);
// Whole-outcome check used for green/red: every real outcome word and every
// number must appear; a long list (5+ outcomes) may miss one item.
export function outcomesCovered(claim,text) {
  const anchors=claimOutcomes(claim).filter(w=>!DESCRIPTIVE.has(w)), words=new Set(outcomeWords(text));
  if(!anchors.length)return false;
  const hits=anchors.filter(w=>words.has(w)).length;
  const numbers=value=>String(value).match(/\d+(?:\.\d+)?/g)||[];
  const quoted=new Set(numbers(text));
  return hits>=(anchors.length>=5?anchors.length-1:anchors.length) && numbers(claim).every(n=>quoted.has(n));
}
// Green check: most real outcome words (at least half) and every number. The
// on-device judge already said the paper supports the claim and quoted the
// result; requiring every word (e.g. "overall mental well-being") hid valid papers.
// Trailing qualifiers are context, not outcomes: "…affect sleep quality,
// especially if you drink it in the evening" is about sleep quality.
export function coreClaim(claim){
  return String(claim||'').replace(/,?\s+(?:especially|particularly|primarily|mainly|mostly|even|which|when|if|because|meaning|depending on|as long as|rather than|unless)\b[^.]*([.!?]?)$/i,'$1')
    // A means clause ("… by acting as a regularization technique") says how, not what.
    .replace(/,?\s+by\s+[a-z]+ing\b[^.]*([.!?]?)$/i,'$1');
}
// The words a quoted finding must name to be about this claim: the claim's
// outcomes, or for a claim without a subject the words AFTER its verb
// ("…is associated with psychological distress"), not only the exposure
// ("social media use rose sharply") — pass-3 review M1.
const OCCURRENCE=new Set(['occur','occurs','occurred','happen','happens','exist','exists','arise','arises','appear','appears','develop','develops','emerge','emerges','persist','persists'].map(w=>rootOf(w)));
export function quoteAnchors(claim){
  const core=coreClaim(claim);
  // The subject's own words ("caffeine" for coffee) say nothing about the outcome.
  const subjectStems=new Set(conceptWords(claimSubject(core)).map(w=>w.slice(0,5)));
  const notSubject=w=>!conceptWords(w).some(c=>subjectStems.has(c.slice(0,5)));
  let anchors=claimOutcomes(core).filter(w=>!DESCRIPTIVE.has(w)&&notSubject(w));
  if(claimSubject(core))return anchors;
  const body=withoutLabel(core), at=body.search(VERB);
  // Occurrence verbs ("…can occur", "…may happen") put the content BEFORE the
  // verb (pass 7: "Hunger, headaches … can occur" anchored only on "occur").
  const after=at>0?outcomeWords(body.slice(at)).filter(w=>!DESCRIPTIVE.has(w)&&!OCCURRENCE.has(w)):[];
  return after.length?after:outcomeWords(body).filter(w=>!DESCRIPTIVE.has(w)&&!OCCURRENCE.has(w));
}
export function quoteNamesOutcome(claim,quote){
  const all=quoteAnchors(claim), q=new Set(outcomeWords(quote));
  const anchors=all.some(w=>!RELATION.has(w))?all.filter(w=>!RELATION.has(w)):all;
  return anchors.length>0&&anchors.some(w=>q.has(w));
}
// The claim's main outcome: the first outcome word after its verb ("…prevent
// OVERFITTING in neural networks", "…reduce symptoms of DEPRESSION and anxiety").
// A green quote must name it itself; the title may only fill in the rest
// (pass 8 audit: "We show that dropout improves the performance of neural
// networks" was green for "prevents overfitting" because the title said
// "overfitting").
// Statistics and relation nouns name no outcome ("no increased RISK of autism",
// "no significant EFFECT of sugar on behavior").
const RELATION_NOUN=new Set(['effect','effects','impact','impacts','risk','risks','association','associations','link','links','relationship','relationships','influence','role','level','levels','rate','rates','likelihood','chance','odds','incidence','change','changes','difference','differences'].map(w=>rootOf(w)));
export function primaryOutcome(claim){
  const core=coreClaim(claim), subject=claimSubject(core), body=withoutLabel(core);
  // The words after the subject (or, without a subject, from the verb on),
  // minus the leading verbs, modals and adverbs ("can significantly help reduce").
  let at=subject?body.toLowerCase().indexOf(subject.toLowerCase()):-1;
  let rest=at>=0?body.slice(at+subject.length):(body.search(VERB)>0?body.slice(body.search(VERB)):body);
  // "effect of X on Y", "association between X and Y", "risk of Y after X": Y is the outcome.
  const rel=rest.match(/\b(?:effects?|impacts?|influence|role)\s+of\s+.+?\s+on\s+(.+)$/i)
    ||rest.match(/\b(?:associations?|links?|relationships?|correlations?)\s+between\s+.+?\s+and\s+(.+)$/i);
  if(rel)rest=rel[1];
  const tokens=rest.trim().split(/\s+/);
  while(tokens.length&&(VERB.test(' '+tokens[0])||/^[a-z]+ly$/i.test(tokens[0])||STOP.has(tokens[0].toLowerCase().replace(/[^a-z]/g,''))))tokens.shift();
  const subjectStems=new Set(conceptWords(subject).map(w=>w.slice(0,5)));
  const keep=w=>!DESCRIPTIVE.has(w)&&!RELATION.has(w)&&!RELATION_NOUN.has(w)&&!OCCURRENCE.has(w)&&!subjectStems.has(w.slice(0,5));
  // The first noun phrase that carries an outcome word ("chronic low back
  // pain", "symptoms of DEPRESSION"): phrases end at function words.
  for(const phrase of tokens.join(' ').split(/[,;:()]|\s(?:of|in|on|for|with|and|or|by|to|from|among|at|during|after|before|than|while|when|which|that|especially|making|leading)\s/i)){
    const words=outcomeWords(phrase).filter(keep);
    if(words.length)return words;
  }
  const all=quoteAnchors(claim).filter(w=>!RELATION.has(w));
  return all.length?[all[0]]:[];
}
// A generic head noun ("stress RESPONSE", "mental HEALTH", "sleep QUALITY")
// needs its modifier too: "inflammatory response" is not "stress response".
const GENERIC_HEAD=new Set(['response','responses','function','functions','functioning','health','quality','performance','level','levels','outcome','outcomes','status','activity','activities','system','systems','control','profile','markers','problems'].map(w=>rootOf(w)));
export function quoteNamesPrimary(claim,quote){
  const p=primaryOutcome(claim), q=new Set(outcomeWords(quote));
  if(!p.length)return true;
  if(p.length>=2&&GENERIC_HEAD.has(p[p.length-1]))return p.every(w=>q.has(w));
  return p.some(w=>q.has(w));
}
// Words of the claim a subject-less claim's quote must name on its own: at
// least two (the exposure and the outcome), not one word plus the title.
export function quoteCoversSubjectless(claim,quote){
  const core=coreClaim(claim);
  const words=outcomeWords(withoutLabel(core)).filter(w=>!DESCRIPTIVE.has(w)&&!RELATION.has(w));
  const q=new Set(outcomeWords(quote));
  return words.filter(w=>q.has(w)).length>=Math.min(2,words.length);
}
// Every contrastive clause of the claim ("…an association…, BUT it does not
// establish causation") must be named by the quote; one clause is not the claim.
export function clausesCovered(claim,quote){
  const core=coreClaim(claim);
  const clauses=String(core).split(/,?\s+(?:but|however|whereas|yet|although|though)\s+/i).filter(c=>c.trim());
  if(clauses.length<2)return true;
  const subjectStems=new Set(conceptWords(claimSubject(core)).map(w=>w.slice(0,5)));
  const q=new Set(outcomeWords(quote));
  return clauses.every(c=>{
    const words=outcomeWords(c).filter(w=>!DESCRIPTIVE.has(w)&&!subjectStems.has(w.slice(0,5)));
    return !words.length||words.some(w=>q.has(w));
  });
}
// Pass-9 review: a claim whose only outcome is a generic measure ("It may
// modestly reduce symptom SEVERITY") takes its condition from the question
// ("…prevent the common cold?"): the paper's title or quote must name it, or a
// COVID-19 severity paper counts as evidence for colds.
const GENERIC_MEASURE=new Set('severity duration length risk risks likelihood odds incidence chance prevalence outcome outcomes level levels effect effects benefit benefits frequency rate rates score scores improvement improvements difference'.split(' ').map(w=>rootOf(w)));
export function contextNamed(claim,context,text){
  if(!context)return true;
  const anchors=quoteAnchors(claim).filter(w=>!RELATION.has(w));
  if(!anchors.length||!anchors.every(w=>GENERIC_MEASURE.has(w)))return true;
  const own=new Set(outcomeWords(claim));
  const ctx=quoteAnchors(context).filter(w=>!RELATION.has(w)&&!own.has(w)&&!DESCRIPTIVE.has(w)&&!GENERIC_MEASURE.has(w));
  if(!ctx.length)return true;
  const t=new Set(outcomeWords(text));
  return ctx.some(w=>t.has(w));
}
export function outcomesMostlyCovered(claim,text,quote=null) {
  const core=coreClaim(claim);
  // Without a clear subject ("Excessive or problematic social media use …")
  // every content word of the claim counts as an anchor.
  let anchors=claimOutcomes(core).filter(w=>!DESCRIPTIVE.has(w));
  if(!anchors.length&&!claimSubject(core))anchors=outcomeWords(withoutLabel(core)).filter(w=>!DESCRIPTIVE.has(w));
  if(anchors.some(w=>!RELATION.has(w)))anchors=anchors.filter(w=>!RELATION.has(w));
  const words=new Set(outcomeWords(text));
  if(!anchors.length)return false;
  // The quoted result itself must name at least one outcome; a title alone is
  // not a finding (pass 3: a prevalence sentence turned green from its title).
  if(quote!==null&&!quoteNamesOutcome(claim,quote))return false;
  const hits=anchors.filter(w=>words.has(w)).length;
  const numbers=value=>String(value).match(/\d+(?:\.\d+)?/g)||[];
  const quoted=new Set(numbers(text));
  // Up to three outcomes must all appear (a paper on sleep quality does not
  // establish sleep depth); longer lists need at least half.
  // A consequence clause is part of the claim ("keeps your brain alert, making
  // it harder to fall asleep"): the title or quote must name one of its outcomes.
  const consequence=String(core).match(/,\s*(?:making|leading to|resulting in|causing|so that)\s+(.+)$/i);
  const after=consequence?outcomeWords(consequence[1]).filter(w=>!DESCRIPTIVE.has(w)):[];
  if(after.length&&!after.some(w=>words.has(w)))return false;
  return hits>=(anchors.length<=3?anchors.length:Math.ceil(anchors.length/2)) && numbers(claim).every(n=>quoted.has(n));
}
export function entireOutcomePresent(claim,quote) {
  const anchors=claimOutcomes(claim), words=new Set(outcomeWords(quote));
  const numbers=value=>String(value).match(/\d+(?:\.\d+)?/g)||[];
  const quotedNumbers=new Set(numbers(quote));
  return anchors.length>0 && anchors.every(w=>words.has(w)) && numbers(claim).every(n=>quotedNumbers.has(n));
}

