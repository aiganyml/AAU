import {claimSubject, withoutLabel} from './research-context.mjs';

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
  'get getting enough recover recovery also especially compared control group associated association correlated correlation modest meaningful greater higher regularly consuming produces produce average approximately additional each grams gram per day reduction reductions benefits intakes intake').split(/\s+/));
export function outcomeWords(text) {
  const normalized=String(text||'').toLowerCase()
    .replace(/(?:reduce|reduces|reduced|decrease|decreases|decreased) the time (?:needed )?to fall asleep/g,'sleep onset')
    .replace(/(?:fall|fell|falling) asleep faster|sleep onset latency/g,'sleep onset')
    .replace(/(?:sleep|sleeping) (?:more )?deeply|deep sleep|slow[- ]wave sleep/g,'sleep depth')
    .replace(/night[- ]?time awakenings?|nocturnal awakenings?/g,'awakening')
    .replace(/asleep|sleeping/g,'sleep');
  return [...new Set((normalized.match(/[a-z]{3,}/g)||[])
    .filter(w=>!STOP.has(w)).map(w=>w.replace(/ies$/,'y').replace(/s$/,'')))];
}
export function claimOutcomes(claim) {
  const text=withoutLabel(claim), subject=claimSubject(claim);
  if(!subject)return [];
  return outcomeWords(text.slice(subject.length));
}
// Explicit outcome families must match even if generic words such as
// "duration" or "performance" overlap. This rejects sleep/weight papers for
// sleep/GPA claims without treating absence of evidence as contradiction.
const OUTCOME_FAMILIES = [
  /\b(?:gpa|grade[- ]point average|academic (?:performance|achievement|outcomes?|success)|exam(?:ination)? (?:scores?|grades?|results)|grades?)\b/i,
  /\b(?:memor(?:y|ies)|recall|hippocamp\w*|encoding|learning)\b/i,
];
export function outcomeFamilyMatches(claim,text) {
  const research=withoutLabel(claim);
  return OUTCOME_FAMILIES.every(family=>!family.test(research)||family.test(text));
}
export function outcomeMatches(claim,text) {
  if(!outcomeFamilyMatches(claim,text))return false;
  const anchors=claimOutcomes(claim).map(w=>w==='insomnia'?'sleep':w);
  if(!anchors.length)return false;
  const words=new Set(outcomeWords(text).map(w=>w==='insomnia'?'sleep':w));
  return anchors.some(w=>words.has(w));
}
export function entireOutcomePresent(claim,quote) {
  const anchors=claimOutcomes(claim), words=new Set(outcomeWords(quote));
  const numbers=value=>String(value).match(/\d+(?:\.\d+)?/g)||[];
  const quotedNumbers=new Set(numbers(quote));
  return anchors.length>0 && anchors.every(w=>words.has(w)) && numbers(claim).every(n=>quotedNumbers.has(n));
}

