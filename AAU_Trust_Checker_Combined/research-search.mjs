import {claimOutcomes, outcomeMatches, outcomeFamilyMatches, outcomeWords, stemOutcome, coreClaim} from './evidence-outcomes.mjs';
import {openAlexHeaders} from './openalex-auth.mjs';
import {rootOf} from './text-norm.mjs';
import {citedYear} from './evidence-engine.mjs';
import { subjectMatches, claimSubject, subjectTerms, populationCompatible, withoutLabel, topicHead, conceptWords } from './research-context.mjs';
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
// v2: cooldowns saved by older builds could last until midnight UTC after a
// per-second limit was misread as a spent daily budget; they are ignored.
const THROTTLE_KEY='aau-openalex:cooldown-until-v2';
const MAX_WAIT_SECONDS=600;
const sleepMs=ms=>new Promise(resolve=>setTimeout(resolve,ms));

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
// A short concept search (3-4 words) used when the sentence search finds too
// little: long sentences are an AND of every word and often match nothing.
// The question topic ("coffee", "screen time") leads when the claim mentions it.
const FILLER=new Set(('you your which when while even normally particularly especially negatively positively overly highly '+
  'contain contains containing preventing becoming specific real life symptoms symptom excessive certain various several '+
  'during drinking eating taking using doing having keeps keep regulate regulates decrease decreases lower lowers raise raises '+
  'boost boosts promote promotes deactivate deactivates prevent prevents cause causes interfere interferes '+
  'likelihood chance catching catch starting start appear appears proven consistent undergoing experience experiences '+
  'harder easier making keeps feel feels chemical about average meaning still blocks block need needed needs').split(' '));
const FINDING_WORDS=new Set(('not never neither nor significant reliable clear causal relationship relationships connection between '+
  'consumption intake children child kids adults people levels level risk increased decreased reduced').split(' '));
// Outcome words as written in the claim (search engines need "immune", not the
// matching stem "immun").
function surfaceOutcomes(claim){
  const words=String(claim||'').toLowerCase().match(/[a-z][a-z'-]*[a-z]/g)||[];
  // The written word for each stem; a hyphenated compound ("half-life") is
  // found by its joined form and then stands for its parts too.
  const surface=claimOutcomes(coreClaim(claim)).map(stem=>(words.find(w=>w.replace(/-/g,'').startsWith(stem))||stem).replace(/'s$/,''));
  const compounds=surface.filter(w=>w.includes('-'));
  return [...new Set(surface)].filter(w=>w.includes('-')||!compounds.some(c=>c.split('-').includes(w)||c.split('-').some(p=>p.startsWith(w))));
}
export function conceptQuery(claim,topic='',context=''){
  const claimText=String(claim||'').toLowerCase();
  const usable=w=>w&&w.length>2&&!FILLER.has(w)&&!VAGUE.has(w)&&!/ly$/.test(w)&&!/\d/.test(w);
  // The topic head is one term ("vitamin c", "roman empire", "screen time");
  // a list item that never names it ("Exceptions: marathon runners…") is
  // searched with it too.
  const topicText=topicHead(topic);
  const head=topicText?[topicText]:[];
  const headWords=topicText.split(/\s+/).filter(w=>w.length>2);
  // "caffeine" is the same concept as the topic "coffee" (conceptWords).
  const headConcepts=conceptWords(topicText).map(w=>w.slice(0,5));
  const near=w=>headWords.some(h=>h.slice(0,5)===w.slice(0,5))||conceptWords(w).some(c=>headConcepts.includes(c.slice(0,5)));
  // Subject head + outcomes (not free words: "coffee restorative deep" found
  // dental-staining papers; "coffee restorative sleep" finds sleep studies).
  const subject=subjectTerms(claim).slice(-2).filter(w=>usable(w)&&!near(w));
  // The first outcome, then the most specific (longest) of the rest:
  // "stimulant adenosine", "sleep quality".
  const listed=surfaceOutcomes(claim).filter(w=>usable(w)&&!near(w)&&!subject.includes(w));
  const outcomes=listed.length<=2?listed:[listed[0],listed.slice(1).reduce((a,b)=>b.length>a.length?b:a)];
  let words=[...new Set([...head,...subject,...outcomes])].slice(0,4);
  if(words.length<2&&!claimSubject(claim)){
    // A finding with no subject ("…studies have found no significant effect of
    // sugar consumption on behavior") searches its content words, not the
    // attribution ("although idea", "meta-analysis published").
    const body=withoutLabel(claim).toLowerCase().match(/[a-z][a-z'-]{2,}/g)||[];
    const content=body.map(w=>w.replace(/'s?$/,'')).filter(w=>usable(w)&&!near(w)&&!STOP.has(w)&&!FINDING_WORDS.has(w));
    if(content.length)words=[...new Set([...head,...content])].slice(0,3);
  }
  if(words.length<2)words=[...new Set([...head,...keyConcepts(claim).map(w=>w.replace(/'$/,'')).filter(w=>usable(w)&&!near(w))])].slice(0,3);
  // A claim that names little beyond the topic ("Starting vitamin C after
  // symptoms appear has no proven benefit") borrows the question's outcome.
  const own=words.filter(w=>!head.includes(w)).map(stemOutcome);
  if(context&&own.length<2){
    const asked=(String(context).toLowerCase().match(/[a-z][a-z'-]{2,}/g)||[])
      .filter(w=>usable(w)&&!STOP.has(w)&&!FINDING_WORDS.has(w)&&!near(w)&&!near(w)&&!own.includes(stemOutcome(w)));
    words=[...new Set([...words,...asked])].slice(0,4);
  }
  return words.length>=2?words.join(' '):'';
}
export function researchQuery(claim) {
  const words=keyConcepts(claim);
  // Require at least two informative English terms; otherwise a vague
  // fragment such as "Concept A" can match an unrelated book about "concept".
  if(words.length<2)return '';
  const subject=subjectTerms(claim);
  const outcomes=surfaceOutcomes(claim);
  if(subject.length && outcomes.length){
    const head=subject.slice(-2);
    return [...new Set([...head,...outcomes.filter(w=>!VAGUE.has(w)&&!FILLER.has(w))])].slice(0,3).join(' ');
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
const stemWord=w=>rootOf(w);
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
// The question's own content words beyond the topic ("overfitting", "neural",
// "networks" for "Does dropout prevent overfitting in neural networks?").
export function questionContext(question,topic=''){
  const head=new Set(conceptWords(topic).map(w=>w.slice(0,5)));
  return [...new Set((String(question||'').toLowerCase().match(/[a-z][a-z'-]{2,}/g)||[])
    .map(w=>w.replace(/'s?$/,''))
    .filter(w=>w.length>2&&!STOP.has(w)&&!FILLER.has(w)&&!FINDING_WORDS.has(w)&&!VAGUE.has(w)&&!CONTEXT_GENERIC.has(w)&&!head.has(conceptWords(w)[0]?.slice(0,5))))];
}
// Words of the question that do not place a paper in its field ("common" in
// "the common cold" matched COVID-19 papers in pass 6).
const CONTEXT_GENERIC=new Set(['common','people','person','humans','human','body','daily','everyday','modern','new','old','long','short','term']);
// Research outcome words that fit any field (domain-general).
const GENERIC_OUTCOMES=new Set(('supplement supplements supplementation severity severe symptom symptoms modest modestly benefit benefits function functions '+
  'response responses risk risks level levels outcome outcomes change changes health healthy disease diseases quality management manage '+
  'effect effects improvement status factor factors rate rates performance treatment treatments therapy intervention interventions').split(' ').map(stemOutcome));
// Evaluative or generic words that never place a paper in a field.
const VAGUE=new Set(('bad good best better worse worst caused cause causes safe healthy unhealthy true false really '+
  'dependent depend depends specific feature features train training trained prevent preventing prevents model models data '+
  'method methods result results use used using effect effects level levels rate rates mass time times become becoming overly randomly').split(' '));
export function passesGate(claim,search,work,{strict=false,topic='',context=''}={}){
  const text=`${work.title||''} ${work.abstract||''}`;
  // Same word, other field: "heavy ion dropouts in the solar wind" or "student
  // dropout" for a question about neural networks (pass 5). The paper must
  // share a word of the question beyond its topic, or two of the claim's terms.
  const asked=questionContext(context,topic);
  if(asked.length){
    // Whole stems, not prefixes ("fractionation" is not "fraction").
    const words=new Set([...conceptWords(text),...outcomeWords(text)]);
    const topicStems=conceptWords(topic);
    const anchors=outcomeWords(withoutLabel(claim)).filter(w=>!VAGUE.has(w)&&![...VAGUE].some(v=>stemOutcome(v)===w)&&!topicStems.some(h=>h.slice(0,5)===w.slice(0,5)));
    const shared=asked.some(w=>[...conceptWords(w),...outcomeWords(w)].some(c=>words.has(c)));
    // A claim that names none of the question's words ("Regular vitamin C
    // supplementation may modestly reduce symptom severity" under a common-cold
    // question): generic outcome words (supplementation, severity, risk …) also
    // fit papers from other fields (COVID-19), so they do not count (pass 6).
    const claimStems=new Set([...conceptWords(claim),...outcomeWords(claim)]);
    const claimInContext=asked.some(w=>[...conceptWords(w),...outcomeWords(w)].some(c=>claimStems.has(c)));
    const terms=anchors.filter(w=>words.has(w)&&(claimInContext||!GENERIC_OUTCOMES.has(w))).length;
    // A paper that names a multi-word topic in full ("Roman Empire") and one of
    // the claim's own terms is in the question's field even without the
    // question's other words (pass 6: Rome taxation papers lacked "fall").
    const headWords=conceptWords(topicHead(topic)).filter(w=>w.length>2);
    const textStems=new Set(conceptWords(text).map(w=>w.slice(0,5)));
    const topicNamed=headWords.length>=2&&headWords.every(w=>textStems.has(w.slice(0,5)));
    if(!shared&&terms<2&&!(topicNamed&&terms>=1))return false;
  }
  // A claim with no clear subject (list items, "X or Y …", research-noun
  // subjects) must at least be about the question's topic (pass 3: Nigerian
  // taxation papers for "Economic decline: heavy taxation" under Rome).
  const head=conceptWords(topicHead(topic));
  if(!claimSubject(claim)&&head.length){
    const paper=new Set(conceptWords(text).map(w=>w.slice(0,5)));
    if(!head.some(w=>paper.has(w.slice(0,5))))return false;
  }
  if(!populationCompatible(claim,text,work.title||''))return false;
  const concepts=searchConcepts(search);
  const paper=new Set([...keyConcepts(text),...conceptWords(text)].map(stemWord)); // synonyms count: "social media" is screen use
  // "vaccines" matches "vaccination" (same 6-letter stem).
  const prefixes=new Set([...paper].filter(w=>w.length>=6).map(w=>w.slice(0,6)));
  const hits=concepts.filter(c=>[...c].some(w=>paper.has(w)||(w.length>=6&&prefixes.has(w.slice(0,6))))).length;
  if(hits<Math.min(2,concepts.length))return false;
  // The same subject + outcome check the judge's validator applies, run BEFORE
  // judging: papers it would drop no longer cost on-device AI time, and a thin
  // result now triggers the backup searches (pass 1: ~200 s of AI time and
  // most "No sources found" cards came from papers dropped after judging).
  // A claim with a subject but only generic outcome words ("…has no proven
  // benefit") is matched on its subject; the judge decides the rest.
  if(claimSubject(claim)&&!(subjectMatches(claim,text)&&(!claimOutcomes(claim).length||outcomeMatches(claim,text))))return false;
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
  now=Date.now, timeoutMs=20000, requestCache=null, query=null, fallbackQuery=null, rerank=null, limit=3, original=null, strict=false, topic='', context=''
}={}){
  const remaining=await remainingCooldown(storage,now);
  if(remaining>0)throw throttleError(remaining/1000);
  const useRerank=rerank===null?await rerankEnabled(storage):!!rerank;
  // Measured on 12 claims (blind-graded): the cleaned claim + rerank found 89%
  // relevant papers; on-device AI search terms + rerank 83%. The claim is the
  // primary search; AI terms are a second search only when the first is thin.
  let primary=String(query||'').trim()||ruleSearch(withoutAddedPopulation(claim,original));
  // A list item that never names the topic ("Economic decline: heavy taxation…"
  // under a question about Rome) is searched together with the topic.
  const head=topicHead(topic), headWords=head.split(/\s+/).filter(w=>w.length>2);
  const said=`${claim} ${primary}`.toLowerCase();
  if(primary&&headWords.length&&!headWords.every(w=>said.includes(w.replace(/s$/,''))))primary=`${head} ${primary}`.slice(0,220);
  const options={fetchImpl,storage,now,timeoutMs,requestCache,useRerank,limit:10,normalizeWork,strict,topic,context};
  // The cleaned claim and a short concept search run together (pass 3: long
  // sentence searches missed landmark papers such as Srivastava 2014 on
  // dropout). Results are merged: papers whose titles name the claim's terms
  // first, then the more cited, then search order.
  const concept=conceptQuery(claim,topic,context);
  // Pass 11: a claim that names its study ("a 1995 meta-analysis…", "Smith et
  // al. (2014)") also searches for that study: the claim's concepts plus the
  // study type, limited to the cited year ±1. Only that paper can show the
  // claim's own source green (the green gate rejects other years).
  const cited=citedStudy(original||claim);
  // The year narrows the search, so the query is only the subject and study
  // type ("sugar meta-analysis"): the cited paper's title often words the
  // outcome differently from the answer (pass 11 sugar).
  const citedHead=subjectTerms(claim).slice(-2).join(' ')||head||(concept||primary||'').split(' ')[0]||'';
  const citedQuery=cited?`${citedHead||concept||primary} ${cited.kind}`.trim():'';
  const [first,second,third]=await Promise.all([
    primary?searchOnce(claim,primary,options):Promise.resolve([]),
    concept&&concept!==primary?searchOnce(claim,concept,options).catch(error=>primary?[]:Promise.reject(error)):Promise.resolve([]),
    citedQuery?searchOnce(claim,citedQuery,{...options,filter:`from_publication_date:${cited.year-1}-01-01,to_publication_date:${cited.year+1}-12-31`}).catch(()=>[]):Promise.resolve([]),
  ]);
  const terms=new Set(outcomeWords(withoutLabel(claim)));
  const titleHits=work=>Math.min(3,outcomeWords(work.title).filter(w=>terms.has(w)).length);
  const pool=[],seenIds=new Set(),seenTitles=new Set();
  const add=(work,order)=>{if(seenIds.has(work.id)||seenTitles.has(titleKey(work)))return;seenIds.add(work.id);seenTitles.add(titleKey(work));pool.push({work,order});};
  const citedIds=new Set(third.slice(0,2).map(w=>w.id));
  third.slice(0,2).forEach((w,i)=>add(w,i));first.forEach((w,i)=>add(w,i));second.forEach((w,i)=>add(w,i+0.5));
  const score=({work,order})=>titleHits(work)*2+Math.log10((work.cited||0)+1)*0.6-order*0.15+(citedIds.has(work.id)?2:0);
  const kept=pool.sort((a,b)=>score(b)-score(a)).map(x=>x.work).slice(0,limit);
  // The on-device AI's backup search runs only while fewer than two papers
  // were kept, or none of their titles names a claim outcome.
  const extras=[String(fallbackQuery||'').trim()].filter(q=>q&&q!==primary&&q!==concept);
  // Papers whose titles name none of the claim's outcomes ("Market analysis of
  // vitamin C supplements" for a common-cold claim) do not end the search.
  const anchors=claimOutcomes(claim);
  const onTopic=work=>!anchors.length||outcomeWords(work.title).some(w=>anchors.includes(w));
  for(const extra of extras){
    if(kept.length>=2&&kept.some(onTopic))break;
    // A backup search must never lose the papers already found.
    let more=[];
    try{more=await searchOnce(claim,extra,options);}
    catch(error){if(!kept.length)throw error;return kept;}
    for(const work of more){if(seenIds.has(work.id)||seenTitles.has(titleKey(work)))continue;kept.push(work);seenIds.add(work.id);seenTitles.add(titleKey(work));}
    // On-topic titles first; keep the original order otherwise.
    const ranked=[...kept.filter(onTopic),...kept.filter(w=>!onTopic(w))].slice(0,limit);
    kept.splice(0,kept.length,...ranked);
  }
  return kept;
}
const titleKey=work=>String(work?.title||'').toLowerCase().replace(/['’`]/g,'').replace(/\W+/g,' ').trim().slice(0,50);
const STUDY_KIND=/\b(meta-analys[ie]s|systematic review|randomi[sz]ed (?:controlled )?trial|cohort study|review|trial)\b/i;
export function citedStudy(text){
  const year=citedYear(text);
  if(!year)return null;
  const kind=(String(text).match(STUDY_KIND)?.[1]||'').toLowerCase().replace(/meta-analyses/,'meta-analysis');
  return {year,kind};
}
async function searchOnce(claim,search,{fetchImpl,storage,now,timeoutMs,requestCache,useRerank,limit,normalizeWork,strict,topic='',context='',filter=''}){
  // OpenAlex ranks by relevance; rerank re-sorts its top 100 with a model.
  const params=new URLSearchParams({search,per_page:'10',filter:'has_abstract:true'+(filter?','+filter:'')});
  if(useRerank)params.set('rerank','true');
  const cacheKey=params.toString();
  const retrieve=async()=>{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try {
  const send=async()=>{return fetchImpl('https://api.openalex.org/works?'+params.toString(),{
    signal:controller.signal, headers:await openAlexHeaders(storage), credentials:'omit', redirect:'error'
  });};
  let response=await send();
  if(response.status===429){
    let retry=0,daily=false;
    // A per-second limit (OpenAlex: 10 requests/s per key) clears quickly:
    // wait and retry, twice at most. A missing Retry-After is treated as short.
    for(let attempt=0;attempt<2&&response.status===429;attempt++){
      retry=Number(response.headers?.get?.('Retry-After')||NaN);
      let body='';try{body=JSON.stringify(await response.clone?.().json?.()??'');}catch{/* no body */}
      // OpenAlex's per-second 429 says "Your daily budget is not affected", so
      // the words "daily budget" alone do not mean the budget is spent.
      const perSecond=/requests_per_second|per second/i.test(body);
      daily=!perSecond&&(/daily|budget/i.test(body)||(Number.isFinite(retry)&&retry>MAX_WAIT_SECONDS));
      const wait=daily?null:!Number.isFinite(retry)||retry<=0?1000*(1+attempt)+Math.random()*500:retry<=3?retry*1000+attempt*500:null;
      if(wait===null)break;
      await sleepMs(wait);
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
    const title=titleKey(work);
    if(!work?.id||seen.has(work.id)||(title&&seenTitles.has(title)))continue;
    if(!passesGate(claim,search,work,{strict,topic,context}))continue;
    seen.add(work.id);if(title)seenTitles.add(title);kept.push(work);
    if(kept.length>=limit)break;
  }
  return kept;
}
