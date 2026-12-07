import {prefetchResearch} from '../analysis-pipeline.mjs';
import {createAssessmentSessions} from '../assessment-sessions.mjs';
import {createJudgeClock, papersToJudge, prepareJudging} from '../judging-plan.mjs';
import {appendColorLegend} from '../status-presentation.mjs';
import { extractClaims, extractClaimsFromBlocks, normalizeWork, hashClaim, assessmentKey, storageKeyForChat } from './logic.mjs';
import { assessSources, heuristicAssessment, localModelMode, statusDisplay, assessmentProgressText, unassessedSources, assessPendingSources } from './evidence-engine.mjs';
import { extractCitations, verifyCitationMetadata, citationLabel } from './citation-checker.mjs';
import { searchScientificWorks, openAlexCooldown } from '../research-search.mjs';
import { researchClaim, questionTopic } from '../research-context.mjs';
import { choosePlan, savedPlan, rulePlan, planSummary, searchableClaim } from '../research-plan.mjs';
import { pendingResearch } from '../research-state.mjs';
import { rankClaims, tierCounts, evidenceStatus, citationWarnings, importanceScore, TIERS } from './priority.mjs';
import { pageHighlight, pageScrollTo, pageClear } from './highlighter.mjs';
import { candidateClaims, selectedHighlightItems, claimNumber, numberBadge } from './claim-selection.mjs';

const FEEDBACK_KEY = 'aau-trust-checker-b:label-feedback';

const RUN_BUDGET_MS = 70000;
const root = document.querySelector('#root');
const state = {
  // Pass-8 judging plan (judging-plan.mjs); absent in the orchestration unit tests.
  judging: {createJudgeClock, papersToJudge, prepareJudging},
  answer: null, claims: [], chatKey: null, answerKey: null, citationEntries: [],
  cache: { sources: {}, evaluations: {}, citationChecks: {} },
  autoClaims: [], retryAt: 0, retryTimer: null,
  busy: false, progress: '', message: '', errors: {}, aiMode: 'topic-only', demo: false,
  question: '', aiReason: '', tabId: null, highlighted: null, expanded: {}, showFound: false, showPending: false, showHow: false, flagged: {}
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
// Same rules as Concept A (tested in test/priority.test.mjs, decision D4).
function claimStatus(claim) {
  const sources = sourceList(claim);
  return evidenceStatus(sources, (sources || []).map(s => evaluation(claim, s)));
}
function ranking() {
  return rankClaims({
    claims: visibleClaims(), question: state.demo ? '' : state.question,
    getSources: sourceList, getEvaluation: evaluation,
    aiRan: !state.demo && state.aiMode === 'ai',
  });
}
function render() {
  const panel=el('aside','trust-panel'), body=el('section','evidence-panel'); panel.append(body);
  const brand=el('div','extension-brand'), shield=el('div','panel-shield'), icon=el('img');
  icon.src='assets/cc754.svg';icon.alt='';icon.width=21;icon.height=21;
  shield.append(icon);brand.append(shield,el('span','','AAU Trust Checker'));body.append(brand);

  if(state.busy){
    body.append(el('h1','','Checking your answer…'));
    const progress=el('p','evidence-message checking',state.progress||'Preparing the check…');
    progress.setAttribute('role','status');progress.setAttribute('aria-live','polite');body.append(progress);
    body.append(el('p','','Selected claims are being checked automatically. Results will appear when this run finishes.'));
    root.replaceChildren(panel);return;
  }

  if(!state.answer&&!state.demo){
    if(!state.busy && state.message){
      const retry=el('button','evidence-back','Analyze latest ChatGPT answer');
      retry.type='button';retry.addEventListener('click',openSavedOrAnalyze);
      body.append(retry);
    }
    if(state.progress){const p=el('p','evidence-message',state.progress);p.setAttribute('role','status');body.append(p);}
    if(state.message){const p=el('p','evidence-message',state.message);p.setAttribute('role','status');body.append(p);}
    root.replaceChildren(panel);
    return;
  }

  // Same action row, in the same place and style as Concept A (professor feedback).
  const actions=el('div','action-row');
  const run=el('button','evidence-back',state.busy?'Analyzing…':'Analyze latest ChatGPT answer');
  run.type='button';run.disabled=state.busy;run.addEventListener('click',analyzeAnswer);actions.append(run);
  if(!state.demo && !state.busy && pendingResearch(state.autoClaims,state.cache,hashClaim).length){
    const cooling=Date.now()<state.retryAt;
    const remaining=pendingResearch(state.autoClaims,state.cache,hashClaim).length;
    const next=el('button','evidence-back',cooling?'OpenAlex temporarily unavailable':`Retry unfinished checks (${remaining})`);
    next.type='button';next.disabled=state.busy||cooling;
    next.addEventListener('click',()=>analyzeAnswer({resume:true}));actions.append(next);
  }
  if(!state.demo && retryableClaims().length){
    const retryAI=el('button','evidence-back',state.busy?'Assessing…':'Retry AI check of unassessed papers');retryAI.type='button';retryAI.disabled=state.busy;
    retryAI.addEventListener('click',()=>retryAIOnly());actions.append(retryAI);
  }
  const demo=el('button','evidence-back demo-link',state.demo?'Back to real results':'Preview 3 colors (demo)');
  demo.type='button';demo.disabled=state.busy;
  demo.addEventListener('click',async()=>{state.demo=!state.demo;if(state.demo)await clearHighlights();else if(state.answer)await applyHighlights();state.message=state.demo?'DEMO MODE: all three examples and evaluations are simulated, not scientific findings.':'';render();});actions.append(demo);
  body.append(actions);

  const ranked=ranking(), counts=tierCounts(ranked);
  const intro=el('div','evidence-intro');intro.append(el('h1','','Verification Priority'));
  intro.append(el('p','',state.demo?'Illustrative examples only — NOT real scientific verification.'
    :state.answer?'Claims are ranked by where to check first. Start at the top.'
    :'Shows which claims in a ChatGPT answer to check first.'));
  if(state.answer||state.demo){
    // D28: only the priority summary; each card still shows its Concept A evidence label.
    const priority=el('div','evidence-summary priority-summary');priority.setAttribute('aria-label','Verification priority summary');
    priority.append(badge(`${counts['check-first']} check first`,'danger'),badge(`${counts.consider} consider`,'warning'),badge(`${counts['source-found']} source found`,'success'));
    if(counts.pending)priority.append(badge(`${counts.pending} not selected`,'neutral'));
    intro.append(priority);appendColorLegend(intro,el,badge,'b');
    const how=el('button','how-ranked',`How is this ranked? ${state.showHow?'▴':'▾'}`);how.type='button';
    how.setAttribute('aria-expanded',String(state.showHow));
    how.addEventListener('click',()=>{state.showHow=!state.showHow;render();});intro.append(how);
    if(state.showHow)intro.append(el('p','how-text','Priority = importance to your question × weakness of the evidence. A database check confirms facts from the OpenAlex publication catalog: which papers were found and whether a cited paper exists or was retracted. An estimate is an automatic judgment of whether a paper summary supports the claim. AI estimate identifies an actual model assessment; Automatic rule identifies a wording or scoring rule. Association keywords alone do not establish a causal mismatch. Priority shows where to check first; it is not the same as evidence strength.'));
  }
  body.append(intro);
  if(state.progress){const progress=el('p','evidence-message checking',state.progress);progress.setAttribute('role','status');body.append(progress);}
  if(!state.demo&&state.answer&&state.aiMode!=='ai'){
    const warn=el('div','ai-warning');warn.setAttribute('role','alert');
    warn.append(el('strong','','Chrome’s built-in AI is not available on this computer'));
    if(state.aiReason)warn.append(el('small','',state.aiReason));
    warn.append(el('p','','Papers were matched by keywords only, so the extension cannot tell whether a paper supports or contradicts a claim. Those papers are shown grey as “Topic match only”. Use a computer where Chrome’s built-in AI works for full results.'));
    body.append(warn);
  }
  if(!state.demo && state.answer)body.append(el('p','selection-summary',`Selected ${state.autoClaims.length} of ${state.claims.length} candidate claims for automatic checking. ${planSummary(state.plan)} Open a card to inspect evidence.`));
  if(state.message || (!state.demo && state.answer)){
    const details=el('details','analysis-details');
    details.open=/limit reached|temporarily unavailable|could not|failed|error|timeout|no checkable|not found|incomplete check/i.test(state.message||'');
    details.append(el('summary','','Analysis details'));
    const build=typeof chrome!=='undefined'&&chrome.runtime?.getManifest?chrome.runtime.getManifest().version:'development';
    details.append(el('p','analysis-build',`Extension version: ${build}`));
    details.append(el('p','analysis-question',`Question read: ${String(state.question||'').trim()||'Not captured; population context falls back to the answer.'}`));
    if(state.message){const msg=el('p','evidence-message',state.message);details.append(msg);}
    if(!state.demo && state.answer){const summary=assessmentProgressText(state.claims,sourceList,evaluation);if(summary)details.append(el('p','assessment-progress',summary));}
    body.append(details);
  }
  if(!state.demo&&state.answer)for(const w of citationWarnings(currentCitationChecks())){
    const p=el('p',`citation-warning status-${w.tone}`,w.text);p.setAttribute('role','alert');body.append(p);}

  if(!state.demo&&state.highlighted)body.append(el('p','highlight-note',state.highlighted.count===state.highlighted.total
    ?'Only selected claims are highlighted automatically. Other candidates remain available below; Show in answer reveals an individual claim.'
    :`${state.highlighted.count} of ${state.highlighted.total} claims are highlighted in the ChatGPT answer. Click a highlight to jump to its card.`));
  const list=el('div','evidence-list');
  if(!ranked.length) list.append(el('p','evidence-empty','No candidate claims detected; short or complex answers may be missed by this prototype.'));
  const top=ranked.filter(r=>r.tier==='check-first'||r.tier==='consider'), found=ranked.filter(r=>r.tier==='source-found'), pending=ranked.filter(r=>r.tier==='pending');
  top.forEach(r=>list.append(buildPriorityCard(r)));
  if(found.length){
    const toggle=el('button','show-found',state.showFound?`Hide ${found.length} claim${found.length===1?'':'s'} with sources found`:`Show ${found.length} claim${found.length===1?'':'s'} with sources found`);
    toggle.type='button';toggle.setAttribute('aria-expanded',String(state.showFound));
    toggle.addEventListener('click',()=>{state.showFound=!state.showFound;render();});list.append(toggle);
    if(state.showFound)found.forEach(r=>list.append(buildPriorityCard(r)));
  }
  if(pending.length){
    const toggle=el('button','show-found',state.showPending?`Hide ${pending.length} claim${pending.length===1?'':'s'} not checked yet`:`Show ${pending.length} claim${pending.length===1?'':'s'} not checked yet`);
    toggle.type='button';toggle.setAttribute('aria-expanded',String(state.showPending));
    toggle.addEventListener('click',()=>{state.showPending=!state.showPending;render();});list.append(toggle);
    if(state.showPending)pending.forEach(r=>list.append(buildPriorityCard(r)));
  }
  if(!state.demo && state.answer) list.append(buildCitationSection());
  body.append(list);
  const footer=el('div','evidence-footer');
  footer.append(el('p','',state.demo?'ⓘ DEMO ONLY: colors are illustrative. These are not real publications or verified findings.'
    :'ⓘ Labels help you decide where to look. Check the evidence before using a claim.'));
  footer.append(el('p','','Priority reflects where to check first; it is not the same as evidence strength.'));
  body.append(footer);
  root.replaceChildren(panel);
}
function cardKey(r){return hashClaim(r.claim);}
function isExpanded(r){const k=cardKey(r);return k in state.expanded?state.expanded[k]:r.tier==='check-first';}
function buildPriorityCard(r){
  const tier=TIERS[r.tier], number=r.index+1;
  const card=el('article',`evidence-card priority-card tier-${r.tier}`);card.id=`claim-${number}`;
  const head=el('button','priority-head');head.type='button';head.setAttribute('aria-expanded',String(isExpanded(r)));
  head.addEventListener('click',()=>{state.expanded[cardKey(r)]=!isExpanded(r);render();});
  const chip=badge(`${numberBadge(claimNumber(visibleClaims(),state.autoClaims,r.claim))} · ${tier.label}`,tier.tone);chip.classList.add('tier-chip');
  head.append(chip,el('span','priority-claim',r.claim),el('span','chevron',isExpanded(r)?'▴':'▾'));
  card.append(head);
  const line=el('div','claim-status-line');
  line.append(badge(`Claim evidence: ${r.status.label}`,r.status.tone));
  if(!state.demo&&state.answer){
    const show=el('button','text-action show-in-answer','Show in answer ↗');show.type='button';
    show.addEventListener('click',async()=>{
      const reached=await scrollAnswerTo(number);
      show.textContent=reached?'Highlighted in ChatGPT ✓':'Could not locate claim';
      setTimeout(()=>{if(show.isConnected)show.textContent='Show in answer ↗';},2300);
    });
    line.append(show);
  }
  card.append(line);
  if(r.priorityReason)card.append(el('p','priority-reason',r.priorityReason));
  if(state.errors[r.claim]){const p=el('p','source-error',state.errors[r.claim]);p.setAttribute('role','alert');card.append(p);}
  if(r.tier==='pending'){
    if(!state.demo){const go=el('button','find-sources-button',state.busy?'Analyzing…':'Find & assess sources');go.type='button';go.disabled=state.busy;
      go.addEventListener('click',()=>findAndAssess(r.claim));card.append(go);}
    return card;
  }
  if(!isExpanded(r))return card;
  const signals=el('div','signal-list');
  for(const text of r.signals.database)signals.append(signalRow('Database check',text,'database'));
  for(const text of r.signals.automatic||[])signals.append(signalRow('Automatic rule',text,'automatic'));
  for(const text of r.signals.estimate)signals.append(signalRow(r.estimateLabel,text,'estimate'));
  card.append(signals);
  const sources=sourceList(r.claim)||[];
  if(!sources.length)card.append(el('p','source-error','No relevant journal or conference papers found (books and theses are not searched). This does not prove the claim is false.'));
  sources.forEach((s,i)=>card.append(buildSourceCard(r.claim,s,i)));
  const actions=el('div','card-actions');
  const first=sources.find(s=>s.url);
  if(first){const view=el('a','view-source','View source');view.href=first.url;view.target='_blank';view.rel='noopener noreferrer';actions.append(view);}
  if(!state.demo){
    const recheck=el('button','text-action',state.busy?'Rechecking…':'↻ Recheck');recheck.type='button';recheck.disabled=state.busy;
    recheck.addEventListener('click',()=>findAndAssess(r.claim));actions.append(recheck);
    if(unassessedSources(sources,source=>evaluation(r.claim,source)).length){
      const retryAI=el('button','text-action','Retry AI assessment');retryAI.type='button';retryAI.disabled=state.busy;
      retryAI.addEventListener('click',()=>retryAIOnly(r.claim));actions.append(retryAI);
    }
    const key=cardKey(r), sent=state.flagged[key];
    const flag=el('button','text-action',sent?'✓ Thanks, noted':'⚑ This label looks wrong');flag.type='button';flag.disabled=!!sent;
    flag.addEventListener('click',()=>flagLabel(r));actions.append(flag);
  }
  card.append(actions);
  return card;
}
function signalRow(kind,text,type){
  const row=el('div',`signal-row signal-${type}`);
  row.append(el('span','signal-kind',kind),el('span','signal-text',text));return row;
}
function buildSourceCard(claim,source,position){
  const card=el('div','source-preview'),icon=el('span','document-icon','▤');icon.setAttribute('aria-hidden','true');
  const body=el('span');body.append(el('strong','',`Potentially relevant source ${position+1}`));
  const evalResult=evaluation(claim,source),sd=statusDisplay(evalResult);body.append(badge(`Paper evidence: ${sd.label}`,sd.tone));
  if(source.url){const link=el('a','',source.title);link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';body.append(link);}
  else body.append(el('span','source-title',source.title));
  body.append(el('small','',`${source.authors||'Authors unavailable'} · ${source.venue} · ${source.year??'Year unknown'}`));
  if(evalResult?.quote)body.append(el('small','evidence-quote',`Excerpt: “${evalResult.quote}”`));
  else body.append(el('small','',source.abstract?`Abstract excerpt: ${source.abstract.slice(0,200)}${source.abstract.length>200?'…':''}`:'Abstract unavailable.'));
  if(evalResult?.note)body.append(el('small','evaluation-explanation',evalResult.note));
  card.append(icon,body);return card;
}
function currentCitationChecks(){
  const out={};
  for(const c of state.citationEntries){const r=state.cache.citationChecks[state.answerKey+':'+hashClaim(c.id)];if(r)out[c.id]=r;}
  return out;
}
// "This label looks wrong": saved locally for the user study, never sent anywhere.
async function flagLabel(r){
  const key=cardKey(r);state.flagged[key]=true;render();
  try{
    const data=await chrome.storage.local.get(FEEDBACK_KEY);
    const list=Array.isArray(data[FEEDBACK_KEY])?data[FEEDBACK_KEY]:[];
    list.push({time:new Date().toISOString(),chat:state.chatKey,claim:r.claim,tier:r.tier,evidence:r.status.label,score:r.score});
    await chrome.storage.local.set({[FEEDBACK_KEY]:list.slice(-500)});
  }catch{/* feedback is optional */}
}

// Highlights inside the ChatGPT answer (DECISIONS.md D22).
async function applyHighlights(){
  if(state.demo||!state.tabId||!chrome.scripting?.executeScript)return;
  const items=selectedHighlightItems(ranking().map(r=>({claim:r.claim,number:r.index+1,tier:r.tier,label:TIERS[r.tier].label})),state.autoClaims);
  try{
    const [res]=await chrome.scripting.executeScript({target:{tabId:state.tabId},func:pageHighlight,args:[items]});
    state.highlighted={count:res?.result?.count||0,total:items.length,numbers:res?.result?.numbers||[]};
  }catch{state.highlighted=null;}
  render();
}
async function clearHighlights(){
  if(!state.tabId||!chrome.scripting?.executeScript)return;
  try{await chrome.scripting.executeScript({target:{tabId:state.tabId},func:pageClear});}catch{/* tab closed */}
  state.highlighted=null;
}
async function scrollAnswerTo(number){
  if(!state.tabId||!chrome.scripting?.executeScript)return false;
  try{
    const target={tabId:state.tabId};
    const [first]=await chrome.scripting.executeScript({target,func:pageScrollTo,args:[number]});
    if(first?.result)return true;
    // ChatGPT can re-render the answer and remove our old markers.
    // Restore the current concept's highlights once, then retry the jump.
    const items=selectedHighlightItems(ranking().map(r=>({claim:r.claim,number:r.index+1,tier:r.tier,label:TIERS[r.tier].label})),state.autoClaims,number);
    const [highlight]=await chrome.scripting.executeScript({target,func:pageHighlight,args:[items]});
    state.highlighted={count:highlight?.result?.count||0,total:items.length,numbers:highlight?.result?.numbers||[]};
    const [second]=await chrome.scripting.executeScript({target,func:pageScrollTo,args:[number]});
    return Boolean(second?.result);
  }catch{return false;}
}

function openClaimCard(number){
  const r=ranking().find(x=>x.index+1===number);if(!r)return;
  state.expanded[cardKey(r)]=true;if(r.tier==='source-found')state.showFound=true;if(r.tier==='pending')state.showPending=true;render();
  const card=document.getElementById(`claim-${number}`);
  if(card){
    card.scrollIntoView({behavior:'smooth',block:'center'});
    card.classList.remove('card-flash');
    void card.offsetWidth;
    card.classList.add('card-flash');
    card.setAttribute('tabindex','-1');
    card.focus({preventScroll:true});
    setTimeout(()=>card.classList.remove('card-flash'),2200);
  }
}
if(typeof chrome!=='undefined'&&chrome.runtime?.onMessage){
  chrome.runtime.onMessage.addListener(message=>{if(message?.type==='aau-b-open-claim')openClaimCard(Number(message.number));});
}

function buildCitationSection() {
  const section=el('section','citation-section');
  const title=el('h2','citations-heading','Citations provided by ChatGPT');
  section.append(title);
  section.append(el('p','citation-help','DOI, PubMed and OpenAlex identifiers are checked against publication records. This does not verify what the paper says.'));
  if(!state.citationEntries.length) {
    section.append(el('p','evidence-empty','No clickable external links or DOI identifiers were detected in this answer.'));
    return section;
  }
  for(const citation of state.citationEntries) {
    const entry=el('article','citation-card');
    const id=state.answerKey+':'+hashClaim(citation.id);
    const outcome=state.cache.citationChecks[id] || null;
    const label=citationLabel(outcome);
    entry.append(badge(outcome?label.label:'Awaiting lookup',outcome?label.tone:'neutral'));
    const link=el('a','citation-link',citation.label || citation.url);
    link.href=citation.url;link.target='_blank';link.rel='noopener noreferrer';
    entry.append(link);
    entry.append(el('small','citation-meta',citation.doi?'DOI: '+citation.doi:citation.pmid?'PubMed ID: '+citation.pmid:citation.openalexId?'OpenAlex ID: '+citation.openalexId:'External web page'));
    if(outcome) {
      entry.append(el('p','citation-explanation',outcome.explanation));
      if(outcome.record) {
        const record=outcome.record;
        const details=el('div','citation-metadata');
        details.append(el('strong','',record.title));
        details.append(el('small','',(record.authors || 'Authors not listed')+' · '+record.venue+' · '+(record.year ?? 'Year unknown')));
        if(record.url) {
          const original=el('a','citation-record-link','Open publication record');
          original.href=record.url;original.target='_blank';original.rel='noopener noreferrer';
          details.append(original);
        }
        entry.append(details);
      }
    }
    section.append(entry);
  }
  return section;
}

async function latestSnapshot(){
  if(typeof chrome==='undefined'||!chrome.scripting?.executeScript)throw new Error('Open this in Google Chrome as an installed extension.');
  // Developer test hook (test-hook.mjs) may pin the ChatGPT tab it drives; otherwise the active tab.
  let [tab]=globalThis.aauTestTabId?[await chrome.tabs.get(globalThis.aauTestTabId).catch(()=>null)]:await chrome.tabs.query({active:true,lastFocusedWindow:true});
  if(!tab?.id||!tab.url)[tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id||!tab.url||new URL(tab.url).origin!=='https://chatgpt.com')return null;
  state.tabId=tab.id;
  const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
    const messages=[...document.querySelectorAll('[data-markdown-text-style="assistant-message"], [data-message-author-role="assistant"]')];
    for(let i=messages.length-1;i>=0;i--){const element=messages[i];
      const md=element.querySelector('[data-markdown-text-style="assistant-message"]')||element;
      const answerCopy=md.cloneNode(true);
      answerCopy.querySelectorAll('.aau-a-num,.aau-b-num').forEach(n=>n.remove());
      const answer=(answerCopy.textContent||'').replace(/\s+/g,' ').trim();if(answer) {
        // Concept B (D24): read the answer's structure so headings and source chips are not claims.
        const isChip=node=>node.matches('button,[role="button"],[data-testid*="citation"],[data-testid*="pill"],[class*="citation"],sup')
          ||/^\s*[\w .,&()'’-]{1,40}\+\d+\s*$/.test(node.textContent||'');
        const textOf=node=>{const copy=node.cloneNode(true);
          copy.querySelectorAll('*').forEach(child=>{if(isChip(child))child.remove();});
          copy.querySelectorAll('ul,ol').forEach(list=>list.remove());
          return (copy.textContent||'').replace(/\s+/g,' ').trim();};
        const blocks=[],parts=[];
        // D31: remember which part of the answer each block is in. A heading, or moving
        // into a different list or table (or back to paragraphs), starts a new part.
        let part=0,lastContainer=null;
        md.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,tr').forEach(node=>{
          if(/^H[1-6]$/.test(node.tagName)){part++;lastContainer=null;return;}
          if(node.closest('h1,h2,h3,h4,h5,h6,thead'))return;
          if(node.matches('p')&&node.closest('li,td,th'))return;
          const container=node.closest('ul,ol,table')||'paragraphs';
          if(lastContainer!==null&&container!==lastContainer)part++;
          lastContainer=container;
          if(node.matches('tr')){
            const cells=[...node.querySelectorAll('td')].map(textOf).filter(Boolean);
            if(cells.length>=2){blocks.push(cells[0]+': '+cells.slice(1).join(' ')+(/[.!?]$/.test(cells[cells.length-1])?'':'.'));parts.push(part);}
            return;
          }
          const text=textOf(node);if(text){blocks.push(text);parts.push(part);}
        });
        const links=[...md.querySelectorAll('a[href]')].map(anchor=>({
          href:anchor.href,
          label:(anchor.textContent||anchor.title||'').trim().slice(0,180)
        })).slice(0,30);
        // Concept B: also read the user's question that this answer replies to.
        const turn=element.closest('[data-message-author-role]')||element;
        // ChatGPT (Dec 2026) marks the user's turn with data-user-message-bubble;
        // older pages used data-message-author-role="user".
        const users=[...document.querySelectorAll('[data-message-author-role="user"], [data-user-message-bubble]')]
          .filter(u=>u.compareDocumentPosition(turn)&Node.DOCUMENT_POSITION_FOLLOWING);
        const question=(users.length?users[users.length-1].innerText:'').replace(/^\s*You said:\s*/i,'').trim().slice(0,1000);
        return {answer,links,question,blocks,parts};
      }}
    return null;
  }});
  return result?.result?.answer?{answer:result.result.answer.trim(),links:result.result.links||[],question:result.result.question||'',blocks:result.result.blocks||[],parts:result.result.parts||[],url:tab.url}:null;
}
async function loadCache(key){
  const data=await chrome.storage.local.get(key),raw=data[key];
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {sources:{},evaluations:{},citationChecks:{}};
  return {
    sources:raw.sources&&typeof raw.sources==='object'&&!Array.isArray(raw.sources)?raw.sources:{},
    evaluations:raw.evaluations&&typeof raw.evaluations==='object'&&!Array.isArray(raw.evaluations)?raw.evaluations:{},
    citationChecks:raw.citationChecks&&typeof raw.citationChecks==='object'&&!Array.isArray(raw.citationChecks)?raw.citationChecks:{},
    ...(raw.plan&&typeof raw.plan==='object'&&Array.isArray(raw.plan.claims)?{plan:raw.plan}:{})
  };
}
async function persistCache(){if(state.chatKey)await chrome.storage.local.set({[state.chatKey]:state.cache});}
async function fetchOpenAlex(resolved,claim=resolved){
  // The cleaned claim is searched first; on-device AI terms back up a thin result.
  return searchScientificWorks(resolved,normalizeWork,{requestCache:state.searchRequests,original:claim,strict:state.aiMode!=='ai',fallbackQuery:state.cache?.plan?.searches?.[claim]||null,topic:questionTopic(state.question),context:state.question});
}
async function analyzeOneClaim(claim,mode,chatKey,prepared,claimsLeft=1){
  delete state.errors[claim];render();
  let status='ok';
  try{
    const resolved=researchClaim(claim,state.claims,state.question,state.answer);
    if(!resolved)throw new Error('The subject of this sentence is unclear. A preceding explicit claim is needed before it can be checked.');
    if(prepared?.error)throw prepared.error;
    const sources=prepared?.sources ?? await fetchOpenAlex(resolved,claim);
    if(state.chatKey!==chatKey||!state.claims.includes(claim))return 'cancelled';
    // Run budget: no new AI judgment starts more than 70 s into a full check,
    // so the whole check stays near 90 s; the rest can be retried from the card.
    const left=state.runStart?state.runStart+RUN_BUDGET_MS-Date.now():Infinity;
    // Pass-8: papers that can never be evidence are settled without the model;
    // the rest are judged best-first, as many as this claim's fair share of the
    // time left allows at the speed measured in this run (judging-plan.mjs).
    const J=state.judging;
    const {order,settled}=J&&mode==='ai'?J.prepareJudging(resolved,sources,claim,state.question):{order:sources,settled:{}};
    const clock=J?(state.judgeClock||(state.judgeClock=J.createJudgeClock())):null;
    const k=J?J.papersToJudge({msLeft:left,claimsLeft,available:order.length,clock}):(left!==Infinity&&left>0&&left<25000?1:order.length);
    const judged=k?order.slice(0,k):order;
    const started=Date.now();
    const results={...settled,...await assessSources(resolved,judged,mode,{original:claim,context:state.question,sessions:state.aiSessions,timeoutMs:left===Infinity?60000:left>0&&k?Math.min(60000,left+10000):1})};
    if(clock&&mode==='ai'&&k)clock.record(Date.now()-started,judged.length);
    if(state.chatKey!==chatKey||!state.claims.includes(claim))return 'cancelled';
    const relevant=sources.filter(source=>results[source.id]?.status!=='irrelevant');
    state.cache.sources[hashClaim(claim)]=relevant;
    for(const source of relevant)state.cache.evaluations[assessmentKey(claim,source.id)]=results[source.id]||heuristicAssessment(resolved,source);
    await persistCache();
  }catch(error){
    state.errors[claim]=error?.message||'Search failed';
    if(error?.code==='OPENALEX_RATE_LIMIT')setResearchCooldown(error.retryAfterSeconds);
    status=error?.code==='OPENALEX_RATE_LIMIT'?'rate_limited':'failed';
  }
  render();return status;
}
function setResearchCooldown(seconds){
  state.retryAt=Date.now()+Math.max(1,seconds)*1000;
  clearTimeout(state.retryTimer);
  state.retryTimer=setTimeout(()=>{state.retryAt=0;render();},Math.max(1,seconds)*1000);
}
function retryableClaims(){
  return state.claims.filter(claim=>unassessedSources(sourceList(claim),source=>evaluation(claim,source)).length);
}
async function retryAIOnly(claim=null){
  if(state.busy||!state.chatKey)return;
  const targets=claim?[claim]:retryableClaims(),key=state.chatKey;
  if(!targets.length)return;
  state.busy=true;state.progress='Retrying AI assessment of saved papers…';render();
  try{
    const support=await localModelMode();state.aiMode=support.mode;state.aiReason=support.reason;
    if(support.mode!=='ai'){state.message=support.reason;return;}
    for(const target of targets){
      const sources=sourceList(target)||[],resolved=researchClaim(target,state.claims,state.question,state.answer);
      if(!resolved)continue;
      const previous=Object.fromEntries(sources.map(source=>[source.id,evaluation(target,source)]));
      const results=await assessPendingSources(resolved,sources,previous,support.mode,{original:target,context:state.question});
      if(state.chatKey!==key)return;
      const relevant=sources.filter(source=>results[source.id]?.status!=='irrelevant');
      state.cache.sources[hashClaim(target)]=relevant;
      for(const source of relevant)state.cache.evaluations[assessmentKey(target,source.id)]=results[source.id];
      await persistCache();render();
    }
    state.message='Retried AI assessment using saved papers. No new OpenAlex search was run. Remaining unassessed papers show the reason.';
  }catch{state.message='Could not retry AI assessment. Saved results are kept.';}
  finally{state.busy=false;state.progress='';render();await applyHighlights();}
}
async function findAndAssess(claim){
  if(state.busy||!state.chatKey)return;
  state.busy=true;state.runStart=null;state.progress='Searching and assessing this claim…';render();
  try{const support=await localModelMode();state.aiMode=support.mode;state.aiReason=support.reason;state.message=support.mode==='ai'?support.reason:'';
    await analyzeOneClaim(claim,support.mode,state.chatKey);
  }finally{state.busy=false;state.progress='';render();await applyHighlights();}
}
// Pass-8: after every selected claim has had its first share, the time left in
// the run budget judges the papers still waiting, claim by claim, so fewer
// papers end "not assessed" (the Retry button covers the rest).
async function topUpAssessments(claims,mode,chatKey){
  const J=state.judging;
  if(mode!=='ai'||!state.runStart||!J||!state.judgeClock)return;
  for(let i=0;i<claims.length;i++){
    const claim=claims[i],left=state.runStart+RUN_BUDGET_MS-Date.now();
    if(left<=0||state.chatKey!==chatKey)return;
    const resolved=researchClaim(claim,state.claims,state.question,state.answer);
    const sources=sourceList(claim)||[];
    const pending=resolved?unassessedSources(sources,source=>evaluation(claim,source)):[];
    if(!pending.length)continue;
    const k=J.papersToJudge({msLeft:left+10000,claimsLeft:claims.length-i,available:pending.length,clock:state.judgeClock});
    if(!k)return;
    const judged=pending.slice(0,k),started=Date.now();
    const results=await assessSources(resolved,judged,mode,{original:claim,context:state.question,sessions:state.aiSessions,timeoutMs:Math.min(60000,left+10000)});
    state.judgeClock.record(Date.now()-started,judged.length);
    if(state.chatKey!==chatKey)return;
    state.cache.sources[hashClaim(claim)]=sources.filter(source=>results[source.id]?.status!=='irrelevant');
    for(const source of judged)if(results[source.id]&&results[source.id].status!=='irrelevant')state.cache.evaluations[assessmentKey(claim,source.id)]=results[source.id];
    await persistCache();render();
  }
}
state.judging.topUp=topUpAssessments;
async function analyzeAnswer(options={}){
  const resume=options.resume===true;
  let preparedSearches;
  if(state.busy)return;
  state.searchRequests=new Map();state.runStart=Date.now();state.judgeClock=state.judging?state.judging.createJudgeClock():null;
  state.busy=true;state.demo=false;state.message='';state.progress='Reading the latest answer…';render();
  await clearHighlights();
  try{
    const snapshot=await latestSnapshot();
    if(!snapshot){state.message='Open a ChatGPT conversation with a completed answer first.';return;}
    const key=storageKeyForChat(snapshot.url,snapshot.answer),changed=state.chatKey!==key||state.answer!==snapshot.answer;
    state.chatKey=key;state.answer=snapshot.answer;state.question=snapshot.question;state.answerKey=hashClaim(snapshot.answer);
    // D29–D31: checkable claims from the whole answer; fall back to Concept A's text splitter.
    const candidates=candidateClaims(snapshot.blocks?.length?snapshot.blocks:[snapshot.answer],snapshot.parts,30);
    state.claims=candidates.map(c=>c.text);
    state.citationEntries=extractCitations(snapshot.answer,snapshot.links);
    if(changed){state.cache=await loadCache(key);state.errors={};state.plan=null;state.autoClaims=[];}
    if(!state.claims.length && !state.citationEntries.length){state.message='No research-oriented claims or scientific citation identifiers detected. Setup instructions and interface-status messages were skipped.';return;}
    const support=state.claims.length ? await localModelMode() : {mode:'topic-only',reason:'Citation metadata lookup only.'};
    state.aiMode=support.mode;state.aiReason=support.reason;state.message=support.mode==='ai'?support.reason:'';
    // A shared focus set limits automatic research and page highlights.
    // On-device AI picks up to five crucial claims and writes their searches
    // in one call; the rule-based selection is the fallback (research-plan.mjs).
    if(candidates.length&&support.mode==='ai'&&!savedPlan(state.cache,state.claims)){state.progress='Choosing the claims to check with on-device AI (usually 10–30 seconds)…';render();}
    state.plan=candidates.length?await choosePlan({candidates,question:state.question,mode:support.mode,cache:state.cache,hash:hashClaim,
      checkable:text=>searchableClaim(text,state.claims,state.question,state.answer)}):null;
    if(state.plan)await persistCache();
    const work=state.plan?state.plan.claims
      :state.claims.map((claim,i)=>({claim,i,score:importanceScore(claim,state.question).score}))
        .sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,5).map(x=>x.claim);
    state.autoClaims=work;
    const tasks=resume?pendingResearch(work,state.cache,hashClaim):work;
    if(tasks.length&&support.mode==='ai'){
      state.aiSessions=createAssessmentSessions();state.aiSessions.warm().catch(()=>{});
    }
    preparedSearches=prefetchResearch(tasks,async claim=>{
      const resolved=researchClaim(claim,state.claims,state.question,state.answer);
      if(!resolved)throw new Error('The subject of this sentence is unclear. A preceding explicit claim is needed before it can be checked.');
      return fetchOpenAlex(resolved,claim);
    });
    let completed=0, rateLimited=false;
    for(let i=0;i<tasks.length;i++){
      state.progress=`Searching and checking claim ${i+1} of ${tasks.length}…`;
      render();
      const outcome=await analyzeOneClaim(tasks[i],support.mode,key,await preparedSearches.get(tasks[i]),tasks.length-i);
      if(outcome==='ok')completed++;
      if(outcome==='rate_limited'){rateLimited=true;break;}
      if(outcome==='cancelled')return;
    }
    if(!rateLimited&&state.judging?.topUp)await state.judging.topUp(tasks,support.mode,key);
    // Avoid additional API calls after the rate limit is reached.
    let citationsInspected=0;
    if(!rateLimited)for(let i=0;i<state.citationEntries.length;i++){
      const citation=state.citationEntries[i];
      if(resume && state.cache.citationChecks[state.answerKey+':'+hashClaim(citation.id)])continue;
      state.progress='Checking citation '+(i+1)+' of '+state.citationEntries.length+'…';
      render();
      const result=await verifyCitationMetadata(citation);
      if(state.chatKey!==key || state.answerKey!==hashClaim(snapshot.answer))return;
      state.cache.citationChecks[state.answerKey+':'+hashClaim(citation.id)]=result;
      await persistCache();citationsInspected++;
    }
    const remaining=pendingResearch(work,state.cache,hashClaim).length;
    state.message=(remaining
      ? `Incomplete check: ${work.length-remaining} of ${work.length} selected claim searches completed. Saved results are kept. `
      : `Check finished: all ${work.length} selected claim searches completed. `)
      +(typeof retryableClaims==='function'&&retryableClaims().length?'Some papers were not assessed in time; use “Retry AI check of unassessed papers” to finish them. ':'')
      +(citationsInspected?`Checked ${citationsInspected} citation${citationsInspected===1?"":"s"} from the answer. `:"")
      +(rateLimited?'OpenAlex rate limit reached. Retry unfinished checks when the service is available.':remaining?'Some searches failed; inspect the card errors before retrying.':'Open a card to inspect the preliminary evidence.');
  }catch(error){state.message=error?.message||'Could not analyze ChatGPT. Check site permissions.';}
  finally{preparedSearches?.stop();state.aiSessions?.close();state.aiSessions=null;state.searchRequests=null;state.busy=false;state.progress='';render();await applyHighlights();}
}
// Opening the panel once means the user found the shield: hide the first-time hint (D23).
try{chrome.storage?.local?.set({'aau-trust-checker-b:hint-done':true});}catch{/* not running as an extension */}
render();

// Runs when this view opens from the options page (or is reopened after "Back to options").
// Already checked this chat: show the saved results right away, without searching.
async function openSavedOrAnalyze(){
  if(state.busy||state.answer)return;
  try{
    const snapshot=await latestSnapshot();if(!snapshot){state.message='Open a ChatGPT conversation with a completed answer first.';render();return;}
    if(state.busy||state.answer)return;
    const key=storageKeyForChat(snapshot.url,snapshot.answer),cache=await loadCache(key);
    const candidates=candidateClaims(snapshot.blocks?.length?snapshot.blocks:[snapshot.answer],snapshot.parts,30);
    const claims=candidates.map(c=>c.text);
    // Start a fresh check when this answer has no saved search results.
    if(!claims.some(claim=>cache.sources[hashClaim(claim)])){await analyzeAnswer();return;}
    const support=await localModelMode();
    const cooldown=await openAlexCooldown();
    if(cooldown)setResearchCooldown(cooldown);
    if(state.busy||state.answer)return;
    Object.assign(state,{chatKey:key,answer:snapshot.answer,question:snapshot.question,answerKey:hashClaim(snapshot.answer),
      plan:savedPlan(cache,claims),claims,citationEntries:extractCitations(snapshot.answer,snapshot.links),cache,errors:{},aiMode:support.mode,aiReason:support.reason});
    // No saved plan for this answer (older results): build it through the normal path.
    if(!state.plan){if(!cooldown){await analyzeAnswer({resume:true});return;}state.plan=rulePlan(candidates,snapshot.question);}
    state.autoClaims=state.plan.claims;
    const remaining=pendingResearch(state.autoClaims,state.cache,hashClaim).length;
    if(remaining && !cooldown){await analyzeAnswer({resume:true});return;}
    state.message=remaining
      ? `Incomplete check: ${remaining} selected searches are waiting. OpenAlex temporarily unavailable. Saved results are kept; retry when available.`
      : 'Showing completed saved searches for this answer. Evidence assessments remain preliminary; inspect the cards and analysis details.';
    render();await applyHighlights();
  }catch(error){state.message=error?.message||'Could not read ChatGPT. Try again.';render();}
}
void openSavedOrAnalyze();


