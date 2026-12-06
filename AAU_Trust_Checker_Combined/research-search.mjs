import {claimOutcomes, outcomeMatches, outcomeFamilyMatches} from './evidence-outcomes.mjs';
import {openAlexHeaders} from './openalex-auth.mjs';
import { subjectMatches, claimSubject, subjectTerms, populationCompatible } from './research-context.mjs';
// Shared OpenAlex search for both evidence views.
// Conservative topical retrieval only. A matching paper is NOT proof of a claim.
const STOP = new Set(('a an the and or but if by for from of on in at to with without into over under about also both only each after before '+
  'is are was were be been being am do does did can could should would will may might must have has had it its this that these those '+
  'your our their his her who what where when why how many much all very most some any much more less many '+
  'get gets getting make makes making help helps helping support supports supporting show shows showing enough too little higher high '+
  'improve improves improving increase increases increasing reduce reduces reducing affect affects affecting '+
  'body bodies people persons person personhood general overall health healthy wellness article study research studies paper '+
  'result results finding findings evidence effects effect impact impacts related associated linked link regular regularly '+
  'recover recovery recovered recovering risk risks strong stronger significant significantly daily time year years '+
  'such each ways can lead leads leading concept').split(/\s+/));
const THROTTLE_KEY='aau-openalex:cooldown-until';
const MAX_WAIT_SECONDS=600;

export function scholarlyWork(work) {
  const source=work.primary_location?.source;
  // OpenAlex now types conference papers as 'conference-paper'; keep the
  // older 'proceedings-article' for earlier records.
  return !work.is_retracted && ['article', 'review', 'proceedings-article', 'conference-paper'].includes(work.type)
    && ['journal', 'conference'].includes(source?.type)
    && !/\b(?:blog|editorial|news|correction|retraction)\b/i.test(work.display_name || '');
}

export async function openAlexCooldown({storage=(typeof chrome==='undefined'?null:chrome.storage?.local),now=Date.now}={}) {
  return Math.ceil(await remainingCooldown(storage,now)/1000);
}

export function keyConcepts(text) {
  const matches=String(text||'').toLowerCase().match(/[a-z][a-z'-]{2,}/g)||[];
  const result=[];
  for(let word of matches){
    if(STOP.has(word))continue;
    if(word.endsWith("'s")) word=word.slice(0,-2);
    if(!STOP.has(word)&&word.length>=3&&!result.includes(word))result.push(word);
  }
  return result;
}
export function researchQuery(claim) {
  const words=keyConcepts(claim);
  // Require at least two informative English terms; otherwise a vague
  // fragment such as "Concept A" can match an unrelated book about "concept".
  if(words.length<2)return '';
  const subject=subjectTerms(claim);
  const outcomes=claimOutcomes(claim);
  // Keep the measured academic outcome in the query rather than allowing
  // attribution words or generic "duration" to consume its three slots.
  const academic=/\b(?:gpa|grade[- ]point average|academic (?:performance|achievement|outcomes?|success)|exam(?:ination)? (?:scores?|grades?|results)|grades?)\b/i.test(claim);
  if(academic){
    const target=/\b(?:gpa|grade[- ]point average)\b/i.test(claim)?['gpa']:['academic','performance'];
    const head=subject.length?subject.slice(-2):words.filter(w=>!['academic','performance','achievement','outcome','outcomes','gpa','grades'].includes(w)).slice(0,1);
    return [...new Set([...head,...target])].slice(0,3).join(' ');
  }
  if(subject.length && outcomes.length){
    const head=subject.slice(-2);
    return [...new Set([...head,...outcomes.map(w=>w==='insomnia'?'sleep':w)])].slice(0,3).join(' ');
  }
  return words.slice(0,3).join(' ');
}
function wordsIn(text){
  const base=keyConcepts(text);
  const variants=new Set(base);
  for(const w of base){
    if(w.length>5 && w.endsWith('ies'))variants.add(w.slice(0,-3)+'y');
    else if(w.length>6 && w.endsWith('ing'))variants.add(w.slice(0,-3));
    else if(w.length>5 && w.endsWith('ed'))variants.add(w.slice(0,-2));
    else if(w.length>5 && w.endsWith('s')&&!/(ss|us|is)$/.test(w))variants.add(w.slice(0,-1));
  }
  return variants;
}
export function rankTopicalMatches(claim, works, limit=3){
  const concepts=keyConcepts(claim);
  const primary=researchQuery(claim).split(/\s+/).filter(Boolean);
  // No reliable topical anchor: do not present an unrelated publication.
  if(primary.length<2)return [];
  const ranked=[];
  for(const work of works||[]){
    if(!work?.id||!work?.title)continue;
    if(!outcomeFamilyMatches(claim,`${work.title} ${work.abstract||''}`))continue;
    if(!populationCompatible(claim,`${work.title} ${work.abstract||''}`,work.title))continue;
    const titleWords=wordsIn(work.title);
    const abstractWords=wordsIn(work.abstract||'');
    // Anchor must appear in the article's *title or abstract*. A search hit
    // based only on OpenAlex keywords/full text is not sufficiently grounded.
    const hits=primary.filter(w=>titleWords.has(w)||abstractWords.has(w));
    if(!hits.includes(primary[0]))continue;
    if(hits.length<Math.min(2,primary.length))continue;
    if(claimSubject(claim) && (!subjectMatches(claim, `${work.title} ${work.abstract || ''}`) || !outcomeMatches(claim, `${work.title} ${work.abstract || ''}`)))continue;
    const count=concepts.filter(w=>titleWords.has(w)||abstractWords.has(w)).length;
    const titleHits=concepts.filter(w=>titleWords.has(w)).length;
    ranked.push({work,score:count+titleHits*2});
  }
  ranked.sort((a,b)=>b.score-a.score||String(a.work.id).localeCompare(String(b.work.id)));
  const seen=new Set();
  return ranked.map(x=>x.work).filter(x=>!seen.has(x.id)&&seen.add(x.id)).slice(0,limit);
}
function throttleError(seconds){
  const err=new Error('OpenAlex rate limit reached. Saved results are kept; continue checking later.');
  err.code='OPENALEX_RATE_LIMIT';
  err.retryAfterSeconds=Math.max(1,Math.ceil(seconds));
  return err;
}
async function remainingCooldown(storage,now){
  if(!storage)return 0;
  try{const entry=await storage.get(THROTTLE_KEY);const until=Number(entry?.[THROTTLE_KEY]||0);return Math.max(0,until-now());}
  catch{return 0;}
}
export const RERANK_KEY='aau-openalex:rerank';
// researchClaim() may append " in adults." from the question for the AI judge.
// Searching with that extra word would require it in every paper, so the
// search uses the sentence as written unless the claim itself names the group.
export function withoutAddedPopulation(resolved,original){
  const m=String(resolved||'').match(/\s+in (adults|children|humans)\.$/);
  if(!m||original==null||new RegExp(`\\b${m[1]}\\b`,'i').test(original))return resolved;
  return resolved.slice(0,m.index)+'.';
}
// Rule fallback when on-device AI did not write a search: the cleaned claim
// sentence itself. OpenAlex joins its words with AND and ranks by relevance,
// which kept topic words that a three-word query used to lose.
export function ruleSearch(claim){
  if(keyConcepts(claim).length<2)return '';
  // OpenAlex requires every word; tokens such as "7–9" or "0.5-point" rarely
  // appear in abstracts, so drop numbers (four-digit years like 1929 stay).
  return String(claim).replace(/[“”"()]/g,' ')
    .split(/\s+/).filter(w=>!/\d/.test(w)||/^\d{4}[,.;:]?$/.test(w)).join(' ')
    .replace(/\s+/g,' ').replace(/[.!?;:,]+$/,'').trim().slice(0,200);
}
const stemWord=w=>w.toLowerCase().replace(/ies$/,'y').replace(/(?:ing|ed|es|s)$/,'');
// Light gate after OpenAlex's own ranking: the paper must mention at least two
// of the search concepts in its title or abstract, and must not study a
// different population. OpenAlex order is kept; nothing is re-sorted here.
// Each "(a OR b)" group is one concept: any member counts once.
export function searchConcepts(search){
  const groups=[],text=String(search).replace(/\(([^()]*)\)/g,(_,inner)=>{groups.push(inner);return ' ';});
  const concepts=groups.map(g=>new Set(keyConcepts(g.replace(/\bOR\b/g,' ')).map(stemWord))).filter(s=>s.size);
  for(const w of new Set(keyConcepts(text.replace(/\bOR\b/g,' ')).map(stemWord)))concepts.push(new Set([w]));
  return concepts;
}
export function passesGate(claim,search,work,{strict=false}={}){
  const text=`${work.title||''} ${work.abstract||''}`;
  if(!populationCompatible(claim,text,work.title||''))return false;
  const concepts=searchConcepts(search);
  const paper=new Set(keyConcepts(text).map(stemWord));
  const hits=concepts.filter(c=>[...c].some(w=>paper.has(w))).length;
  if(hits<Math.min(2,concepts.length))return false;
  if(strict){
    // Without the on-device AI judge nothing else removes off-topic papers:
    // the claim's outcome family and at least one subject word must appear.
    if(!outcomeFamilyMatches(claim,text))return false;
    const subject=subjectTerms(claim).map(stemWord);
    if(subject.length&&!subject.some(w=>paper.has(w)))return false;
  }
  return true;
}
export async function rerankEnabled(storage=(typeof chrome==='undefined'?null:chrome.storage?.local)){
  if(!storage)return true;
  try{const v=(await storage.get(RERANK_KEY))?.[RERANK_KEY];return v!==false;}catch{return true;}
}
export async function searchScientificWorks(claim,normalizeWork,{
  fetchImpl=fetch,storage=(typeof chrome==='undefined'?null:chrome.storage?.local),
  now=Date.now, timeoutMs=20000, requestCache=null, query=null, fallbackQuery=null, rerank=null, limit=3, original=null, strict=false
}={}){
  const remaining=await remainingCooldown(storage,now);
  if(remaining>0)throw throttleError(remaining/1000);
  const useRerank=rerank===null?await rerankEnabled(storage):!!rerank;
  // Measured on 12 claims (blind-graded): the cleaned claim + rerank found 89%
  // relevant papers; on-device AI search terms + rerank 83%. The claim is the
  // primary search; AI terms are a second search only when the first is thin.
  const primary=String(query||'').trim()||ruleSearch(withoutAddedPopulation(claim,original));
  const options={fetchImpl,storage,now,timeoutMs,requestCache,useRerank,limit,normalizeWork,strict};
  const kept=primary?await searchOnce(claim,primary,options):[];
  const extra=String(fallbackQuery||'').trim();
  if(kept.length>=2||!extra||extra===primary)return kept;
  // The backup search must never lose the papers already found.
  let more=[];
  try{more=await searchOnce(claim,extra,options);}
  catch(error){if(!kept.length)throw error;return kept;}
  const ids=new Set(kept.map(w=>w.id)),titles=new Set(kept.map(titleKey));
  for(const work of more){if(kept.length>=limit)break;if(ids.has(work.id)||titles.has(titleKey(work)))continue;kept.push(work);}
  return kept;
}
const titleKey=work=>String(work?.title||'').toLowerCase().replace(/\W+/g,' ').trim();
async function searchOnce(claim,search,{fetchImpl,storage,now,timeoutMs,requestCache,useRerank,limit,normalizeWork,strict}){
  // OpenAlex ranks by relevance; rerank re-sorts its top 100 with a model.
  const params=new URLSearchParams({search,per_page:'10',filter:'has_abstract:true'});
  if(useRerank)params.set('rerank','true');
  const cacheKey=params.toString();
  const retrieve=async()=>{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try {
  const send=async()=>fetchImpl('https://api.openalex.org/works?'+params.toString(),{
    signal:controller.signal, headers:await openAlexHeaders(storage), credentials:'omit', redirect:'error'
  });
  let response=await send();
  if(response.status===429){
    const retry=Number(response.headers?.get?.('Retry-After'));
    let body='';try{body=JSON.stringify(await response.clone?.().json?.()??'');}catch{/* no body */}
    const daily=/daily|budget/i.test(body)||(Number.isFinite(retry)&&retry>MAX_WAIT_SECONDS);
    // A per-second limit clears quickly: wait once and retry.
    if(!daily&&Number.isFinite(retry)&&retry>0&&retry<=3){
      await new Promise(resolve=>setTimeout(resolve,retry*1000));
      response=await send();
    }
    if(response.status===429){
      // The daily budget resets at midnight UTC; retrying sooner cannot work.
      const midnight=new Date(now());midnight.setUTCHours(24,0,0,0);
      const seconds=daily?Math.max(60,(midnight.getTime()-now())/1000)
        :Number.isFinite(retry)&&retry>0?Math.min(retry,MAX_WAIT_SECONDS):60;
      try{await storage?.set({[THROTTLE_KEY]:now()+seconds*1000});}catch{/* keep current error */}
      const error=throttleError(seconds);
      if(daily){error.message='OpenAlex daily budget is used up; it resets at midnight UTC. Saved results are kept. Add or check the free OpenAlex API key in settings.';error.daily=true;}
      throw error;
    }
  }
  if(response.status===401 || response.status===403)throw new Error('OpenAlex did not accept the API key. Open OpenAlex key settings and check the key and email activation.');
  if(!response.ok)throw new Error('OpenAlex search failed (HTTP '+response.status+'). Please retry later.');
  const json=await response.json();
  return (json.results||[]).filter(scholarlyWork).map(normalizeWork).filter(Boolean);
  } catch(error) {
    if(controller.signal.aborted)throw new Error('OpenAlex search timed out. Saved results are kept; continue checking to retry.');
    throw error;
  } finally {clearTimeout(timeout);}
  };
  // Cache only this run's raw query result, never a verdict or claim ranking.
  let request=requestCache?.get(cacheKey);
  if(!request){
    request=retrieve();requestCache?.set(cacheKey,request);
    request.catch(()=>{if(requestCache?.get(cacheKey)===request)requestCache.delete(cacheKey);});
  }
  const works=await request,seen=new Set(),seenTitles=new Set(),kept=[];
  for(const work of works){
    const title=String(work.title||'').toLowerCase().replace(/\W+/g,' ').trim();
    if(!work?.id||seen.has(work.id)||(title&&seenTitles.has(title)))continue;
    if(!passesGate(claim,search,work,{strict}))continue;
    seen.add(work.id);if(title)seenTitles.add(title);kept.push(work);
    if(kept.length>=limit)break;
  }
  return kept;
}
