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
  return String(claim).trim().slice(0,200);
}
function throttleError(seconds){
  const err=new Error('OpenAlex rate limit reached. Please retry later; unsearched claims remain Not searched.');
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
  now=Date.now
}={}){
  const remaining=await remainingCooldown(storage,now);
  if(remaining>0)throw throttleError(remaining/1000);
  const query=researchQuery(claim);
  if(!query)return [];
  const params=new URLSearchParams({
    search:query,per_page:'3',rerank:'true',filter:'has_abstract:true'
  });
  const response=await fetchImpl('https://api.openalex.org/works?'+params.toString(),{
    headers:{Accept:'application/json'}
  });
  if(response.status===429){
    const retry=Number(response.headers?.get?.('Retry-After'));
    const seconds=Number.isFinite(retry)&&retry>0?Math.min(retry,MAX_WAIT_SECONDS):60;
    try{await storage?.set({[THROTTLE_KEY]:now()+seconds*1000});}catch{/* keep current error */}
    throw throttleError(seconds);
  }
  if(!response.ok)throw new Error('OpenAlex search failed (HTTP '+response.status+'). Please retry later.');
  const json=await response.json();
  const normalized=(json.results||[]).map(normalizeWork).filter(Boolean);
  return normalized.slice(0,3);
}
