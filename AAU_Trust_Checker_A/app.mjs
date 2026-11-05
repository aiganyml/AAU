import { extractClaims, normalizeWork, hashClaim, assessmentKey, storageKeyForChat } from './logic.mjs';
import { assessSources, heuristicAssessment, localModelMode, statusDisplay } from './evidence-engine.mjs';

const root = document.querySelector('#root');
const state = {
  answer: null, claims: [], chatKey: null, cache: { sources: {}, evaluations: {} },
  busy: false, progress: '', message: '', errors: {}, aiMode: 'topic-only', demo: false
};
function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}
function badge(label, tone) {
  const node = el('span', `source-status-badge status-${tone}`, label);
  node.setAttribute('aria-label', label);
  return node;
}
const demoData = [
  { claim: 'Regular exercise benefits cardiovascular health.', status: 'found', title: 'Illustrative matching abstract', reason: 'The example excerpt directly discusses cardiovascular benefits.' },
  { claim: 'Regular exercise improves every physical and mental health outcome for everyone.', status: 'limited', title: 'Illustrative limited-population abstract', reason: 'The example excerpt covers only one specific outcome and population.' },
  { claim: 'Regular exercise always increases resting blood pressure.', status: 'contradicts', title: 'Illustrative conflicting abstract', reason: 'The example excerpt explicitly describes the opposite direction of effect.' }
];
function visibleClaims() { return state.demo ? demoData.map(d => d.claim) : state.claims; }
function sourceList(claim) {
  if (state.demo) {
    const demo = demoData.find(d => d.claim === claim);
    return demo ? [{ id:`demo-${demo.status}`, title: demo.title, authors:'Illustrative only', venue:'Not an actual publication', year:null, url:'', abstract:demo.reason }] : [];
  }
  return state.cache.sources[hashClaim(claim)];
}
function evaluation(claim, source) {
  if (state.demo) {
    const demo = demoData.find(d => d.claim === claim);
    return { status:demo?.status || 'limited', method:'demo', reason:demo?.reason || '' };
  }
  return state.cache.evaluations[assessmentKey(claim, source.id)] || null;
}
function claimStatus(claim) {
  const sources = sourceList(claim);
  if (!sources) return { label:'Not searched', tone:'neutral' };
  if (!sources.length) return { label:'No sources found', tone:'neutral' };
  const statuses = sources.map(s => statusDisplay(evaluation(claim, s)));
  if (statuses.some(s => s.tone === 'danger')) return { label:'Possible contradiction', tone:'danger' };
  if (statuses.every(s => s.tone === 'warning')) return { label:'Limited evidence', tone:'warning' };
  if (statuses.some(s => s.tone === 'warning')) return { label:'Mixed / limited evidence', tone:'warning' };
  return { label:'Source found', tone:'success' };
}
function summaryStats() {
  const claims = visibleClaims();
  let found=0, limited=0, contradicts=0;
  claims.forEach(claim => {
    const sources = sourceList(claim);
    if (!sources?.length) return;
    const tone = claimStatus(claim).tone;
    if (tone==='success') found++;
    if (tone==='warning') limited++;
    if (tone==='danger') contradicts++;
  });
  return { total:claims.length, found, limited, contradicts };
}
function render() {
  const panel=el('aside','trust-panel'), body=el('section','evidence-panel'); panel.append(body);
  const brand=el('div','extension-brand'), shield=el('div','panel-shield'), icon=el('img');
  icon.src='assets/cc754.svg';icon.alt='';icon.width=21;icon.height=21;
  shield.append(icon);brand.append(shield,el('span','','AAU Trust Checker'));body.append(brand);

  const actions=el('div','action-row');
  const run=el('button','evidence-back',state.busy?'Analyzing…':'Analyze latest ChatGPT answer');
  run.type='button';run.disabled=state.busy;run.addEventListener('click',analyzeAnswer);actions.append(run);
  const demo=el('button','evidence-back demo-link',state.demo?'Back to real results':'Preview 3 colors (demo)');
  demo.type='button';demo.disabled=state.busy;
  demo.addEventListener('click',()=>{state.demo=!state.demo;state.message=state.demo?'DEMO MODE: all three examples and evaluations are simulated, not scientific findings.':'';render();});actions.append(demo);
  body.append(actions);

  const intro=el('div','evidence-intro');intro.append(el('h1','','Evidence Map'));
  intro.append(el('p','',state.demo?'Illustrative examples only — NOT real scientific verification.'
    :state.answer?'Research matched to claims. All assessments are preliminary, not fact checks.'
    :'Open a ChatGPT answer and click Analyze. Claims are sent to OpenAlex for search.'));
  const stats=summaryStats(),summary=el('div','evidence-summary');
  summary.append(badge(`${stats.found} source found`,'success'),badge(`${stats.limited} limited`,'warning'),badge(`${stats.contradicts} possible contradiction`,'danger'));
  intro.append(summary);body.append(intro);
  if(state.progress){const progress=el('p','evidence-message',state.progress);progress.setAttribute('role','status');body.append(progress);}
  if(state.message){const msg=el('p','evidence-message',state.message);msg.setAttribute('role','status');body.append(msg);}
  body.append(el('h2','claims-heading',`Key claims and sources · ${stats.total} claims  ⓘ`));
  const list=el('div','evidence-list');
  if(!state.demo&&!state.answer) list.append(el('p','evidence-empty','No answer loaded. Click Analyze latest ChatGPT answer to start automatic search and preliminary matching.'));
  else if(!visibleClaims().length) list.append(el('p','evidence-empty','No candidate claims detected; short or complex answers may be missed by this prototype.'));
  visibleClaims().forEach((claim,i)=>list.append(buildClaimCard(claim,i)));
  body.append(list);
  body.append(el('p','evidence-footer',state.demo
    ?'ⓘ DEMO ONLY: colors are illustrative. These are not real publications or verified findings.'
    :'ⓘ Automatic preliminary triage only. Green = source found, not verified. Yellow = limited. Red = possible contradiction from an explicit abstract excerpt. Review full papers before relying on results.'));
  root.replaceChildren(panel);
}
function buildClaimCard(claim,index){
  const card=el('article','evidence-card'),row=el('div','evidence-claim-row');
  row.append(el('span','claim-number',String(index+1)));
  const body=el('div');body.append(el('strong','','Claim to check'),el('p','',claim));row.append(body);card.append(row);
  const foot=el('div','evidence-card-footer'),line=el('div','claim-status-line');
  const status=claimStatus(claim);line.append(badge(status.label,status.tone),el('small','',state.demo?'Simulated example':'Not independently verified'));foot.append(line);
  if(!state.demo){const retry=el('button','find-sources-button',state.busy?'Analyzing…':sourceList(claim)?'Re-analyze this claim':'Find & assess sources');
    retry.type='button';retry.disabled=state.busy;retry.addEventListener('click',()=>findAndAssess(claim));foot.append(retry);}
  card.append(foot);
  if(state.errors[claim]){const p=el('p','source-error',state.errors[claim]);p.setAttribute('role','alert');card.append(p);}
  const sources=sourceList(claim);
  if(sources&&!sources.length)card.append(el('p','source-error','No publications found. This does not prove the claim is false.'));
  (sources||[]).forEach((source,i)=>card.append(buildSourceCard(claim,source,i)));
  return card;
}
function buildSourceCard(claim,source,position){
  const card=el('div','source-preview'),icon=el('span','document-icon','▤');icon.setAttribute('aria-hidden','true');
  const body=el('span');body.append(el('strong','',`Potentially relevant source ${position+1}`));
  const evalResult=evaluation(claim,source),sd=statusDisplay(evalResult);body.append(badge(sd.label,sd.tone));
  if(source.url){const link=el('a','',source.title);link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';body.append(link);}
  else body.append(el('span','source-title',source.title));
  body.append(el('small','',`${source.authors||'Authors unavailable'} · ${source.venue} · ${source.year??'Year unknown'}`));
  body.append(el('small','',source.abstract?`Abstract excerpt: ${source.abstract.slice(0,240)}${source.abstract.length>240?'…':''}`:'Abstract unavailable.'));
  if(evalResult){
    body.append(el('small','assessment-result',`Method: ${evalResult.method==='on-device-ai'?'Chrome on-device AI · preliminary':evalResult.method==='demo'?'SIMULATED DEMO':'Automatic topic match only'}`));
    body.append(el('small','evaluation-explanation',evalResult.reason||'No explanation available.'));
    if(evalResult.quote)body.append(el('small','evidence-quote',`Excerpt: “${evalResult.quote}”`));
    if(evalResult.note)body.append(el('small','',evalResult.note));
  }
  card.append(icon,body);return card;
}
async function latestSnapshot(){
  if(typeof chrome==='undefined'||!chrome.scripting?.executeScript)throw new Error('Open this in Google Chrome as an installed extension.');
  let [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
  if(!tab?.id||!tab.url)[tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id||!tab.url||new URL(tab.url).origin!=='https://chatgpt.com')return null;
  const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
    const messages=[...document.querySelectorAll('[data-markdown-text-style="assistant-message"], [data-message-author-role="assistant"]')];
    for(let i=messages.length-1;i>=0;i--){const element=messages[i];
      const md=element.querySelector('[data-markdown-text-style="assistant-message"]')||element;
      const answer=md.innerText?.trim();if(answer)return answer;}
    return null;
  }});
  return result?.result?{answer:result.result.trim(),url:tab.url}:null;
}
async function loadCache(key){
  const data=await chrome.storage.local.get(key),raw=data[key];
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {sources:{},evaluations:{}};
  return {
    sources:raw.sources&&typeof raw.sources==='object'&&!Array.isArray(raw.sources)?raw.sources:{},
    evaluations:raw.evaluations&&typeof raw.evaluations==='object'&&!Array.isArray(raw.evaluations)?raw.evaluations:{}
  };
}
async function persistCache(){if(state.chatKey)await chrome.storage.local.set({[state.chatKey]:state.cache});}
async function fetchOpenAlex(claim){
  const params=new URLSearchParams({search:claim.slice(0,200),per_page:'3',rerank:'true',filter:'has_abstract:true'});
  const response=await fetch(`https://api.openalex.org/works?${params}`,{headers:{Accept:'application/json'}});
  if(response.status===429)throw new Error('OpenAlex request limit reached. Retry later.');
  if(!response.ok)throw new Error(`OpenAlex returned HTTP ${response.status}.`);
  const data=await response.json();return (data.results||[]).map(normalizeWork).filter(Boolean);
}
async function analyzeOneClaim(claim,mode,chatKey){
  delete state.errors[claim];render();
  try{
    const sources=await fetchOpenAlex(claim);
    if(state.chatKey!==chatKey||!state.claims.includes(claim))return;
    const results=await assessSources(claim,sources,mode);
    if(state.chatKey!==chatKey||!state.claims.includes(claim))return;
    state.cache.sources[hashClaim(claim)]=sources;
    for(const source of sources)state.cache.evaluations[assessmentKey(claim,source.id)]=results[source.id]||heuristicAssessment(claim,source);
    await persistCache();
  }catch(error){state.errors[claim]=error?.message||'Search failed';}
  render();
}
async function findAndAssess(claim){
  if(state.busy||!state.chatKey)return;
  state.busy=true;state.progress='Searching and assessing this claim…';render();
  try{const support=await localModelMode();state.aiMode=support.mode;state.message=support.reason;
    await analyzeOneClaim(claim,support.mode,state.chatKey);
  }finally{state.busy=false;state.progress='';render();}
}
async function analyzeAnswer(){
  if(state.busy)return;
  state.busy=true;state.demo=false;state.message='';state.progress='Reading the latest answer…';render();
  try{
    const snapshot=await latestSnapshot();
    if(!snapshot){state.message='Open a ChatGPT conversation with a completed answer first.';return;}
    const key=storageKeyForChat(snapshot.url),changed=state.chatKey!==key||state.answer!==snapshot.answer;
    state.chatKey=key;state.answer=snapshot.answer;state.claims=extractClaims(snapshot.answer);
    if(changed){state.cache=await loadCache(key);state.errors={};}
    if(!state.claims.length){state.message='No candidate factual claims detected.';return;}
    const support=await localModelMode();state.aiMode=support.mode;state.message=support.reason;
    // One user click initiates at most six research queries, using claim text only.
    const work=state.claims.slice(0,6);
    for(let i=0;i<work.length;i++){
      state.progress=`Searching and checking claim ${i+1} of ${work.length}…`;
      render();await analyzeOneClaim(work[i],support.mode,key);
    }
    state.message+=` Analyzed ${work.length} claim(s) automatically. Search any remaining claims individually.`;
  }catch(error){state.message=error?.message||'Could not analyze ChatGPT. Check site permissions.';}
  finally{state.busy=false;state.progress='';render();}
}
render();
