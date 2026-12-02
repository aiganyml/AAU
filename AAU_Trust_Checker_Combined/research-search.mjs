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
  return !work.is_retracted && ['article', 'review', 'proceedings-article'].includes(work.type)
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
export async function searchScientificWorks(claim,normalizeWork,{
  fetchImpl=fetch,storage=(typeof chrome==='undefined'?null:chrome.storage?.local),
  now=Date.now, timeoutMs=20000, requestCache=null
}={}){
  const remaining=await remainingCooldown(storage,now);
  if(remaining>0)throw throttleError(remaining/1000);
  const query=researchQuery(claim);
  if(!query)return [];
  // Restrict search to publication title and abstract, not full-text body.
  // Request up to 12 candidates but show at most 3 that pass the local filter.
  const params=new URLSearchParams({
    'search.title_and_abstract':query,per_page:'12',filter:'has_abstract:true'
  });
  const retrieve=async()=>{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try {
  const response=await fetchImpl('https://api.openalex.org/works?'+params.toString(),{
    signal:controller.signal, headers:await openAlexHeaders(storage), credentials:'omit', redirect:'error'
  });
  if(response.status===429){
    const retry=Number(response.headers?.get?.('Retry-After'));
    const seconds=Number.isFinite(retry)&&retry>0?Math.min(retry,MAX_WAIT_SECONDS):60;
    try{await storage?.set({[THROTTLE_KEY]:now()+seconds*1000});}catch{/* keep current error */}
    throw throttleError(seconds);
  }
  if(response.status===401 || response.status===403)throw new Error('OpenAlex did not accept the API key. Open OpenAlex key settings and check the key and email activation.');
  if(!response.ok)throw new Error('OpenAlex search failed (HTTP '+response.status+'). Please retry later.');
  const json=await response.json();
  const normalized=(json.results||[]).filter(scholarlyWork).map(normalizeWork).filter(Boolean);
  return normalized;
  } catch(error) {
    if(controller.signal.aborted)throw new Error('OpenAlex search timed out. Saved results are kept; continue checking to retry.');
    throw error;
  } finally {clearTimeout(timeout);}
  };
  // Cache only this run's raw query result, never a verdict or claim ranking.
  // Each claim still receives its own contextual relevance filter and AI check.
  let request=requestCache?.get(query);
  if(!request){
    request=retrieve();requestCache?.set(query,request);
    request.catch(()=>{if(requestCache?.get(query)===request)requestCache.delete(query);});
  }
  return rankTopicalMatches(claim,await request,3);
}


