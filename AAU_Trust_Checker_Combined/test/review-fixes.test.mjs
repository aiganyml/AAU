// Regression tests for the independent review of the v1.1 research flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import {searchScientificWorks, passesGate, searchConcepts, ruleSearch} from '../research-search.mjs';
import {planResearch, cleanSearch} from '../ai-planner.mjs';
import {choosePlan} from '../research-plan.mjs';
import {researchClaim} from '../research-context.mjs';
import {candidateClaims} from '../b/claim-selection.mjs';

const journal={type:'article',primary_location:{source:{type:'journal'}}};
const paper=(id,title,abstract)=>({...journal,id,title,abstract});
const ok=results=>({ok:true,status:200,json:async()=>({results})});

test('a failing backup search keeps the papers the claim search already found',async()=>{
  let n=0;const claim='Sleep supports the immune system in adults.';
  const fetchImpl=async()=>{n++;return n===1?ok([paper('W1','Sleep and the immune system','Sleep supports immune function in adults.')]):{ok:false,status:500};};
  const found=await searchScientificWorks(claim,x=>x,{storage:null,fetchImpl,fallbackQuery:'sleep "immune system"'});
  assert.equal(n,2);assert.deepEqual(found.map(w=>w.id),['W1']);
});
test('a short per-second 429 is retried once; a spent daily budget explains the midnight reset',async()=>{
  let n=0;const values={};const storage={get:async k=>({[k]:values[k]}),set:async v=>Object.assign(values,v)};
  const claim='Sleep supports the immune system in adults.';
  const quick=async()=>{n++;return n===1?{status:429,headers:{get:()=>'1'},clone:()=>({json:async()=>({error:'rate limited'})})}:ok([]);};
  await searchScientificWorks(claim,x=>x,{storage,fetchImpl:quick});assert.equal(n,2);
  const daily=async()=>({status:429,headers:{get:()=>null},clone:()=>({json:async()=>({error:'daily budget exceeded'})})});
  await assert.rejects(searchScientificWorks(claim,x=>x,{storage,fetchImpl:daily,now:()=>Date.UTC(2026,11,6,20)}),e=>e.daily===true&&/midnight UTC/.test(e.message));
  assert.equal(values['aau-openalex:cooldown-until'],Date.UTC(2026,11,7,0));
});
test('AI searches with commas or periods are cleaned, not discarded',()=>{
  assert.equal(cleanSearch('"sleep quality", "college students"'),'"sleep quality" "college students"');
  assert.equal(cleanSearch('"blue light" melatonin.'),'"blue light" melatonin');
});
test('a model session that arrives after the planning timeout is destroyed and never prompted',async()=>{
  let destroyed=0,prompted=0;
  const model=()=>({create:()=>new Promise(r=>setTimeout(()=>r({prompt:async()=>{prompted++;return '{}';},destroy(){destroyed++;}}),60))});
  const cands=['A','B','C','D'].map(x=>`Claim ${x} about sleep and memory in adults.`);
  const plan=await planResearch({candidates:cands,ruleSelection:[cands[0]],mode:'ai',model,timeoutMs:10});
  assert.equal(plan.source,'rules');
  await new Promise(r=>setTimeout(r,100));
  assert.equal(destroyed,1);assert.equal(prompted,0);
});
test('"This shows that X" checks X; "This is why…" stays unresolved',()=>{
  const claims=['Aerobic exercise improves sleep quality.','This shows that regular exercise reduces insomnia symptoms.','This is why doctors recommend it.'];
  assert.match(researchClaim(claims[1],claims),/^regular exercise reduces insomnia symptoms/);
  assert.equal(researchClaim(claims[2],claims),null);
});
test('an OR group counts as one concept, and strict mode needs the subject without AI',()=>{
  assert.equal(searchConcepts('"screen" anxiety (adolescents OR teenagers)').length,3);
  const claim='Caffeine disrupts sleep quality in adults.';
  const offTopic=paper('X','Teenagers and adolescents','Adolescents and teenagers in adults sleep quality study.');
  assert.equal(passesGate(claim,'(adolescents OR teenagers) caffeine',offTopic),false);
  const sleepOnly=paper('Y','Sleep quality in adults','Poor sleep quality in adults.');
  assert.equal(passesGate(claim,'caffeine sleep quality',sleepOnly),true);
  assert.equal(passesGate(claim,'caffeine sleep quality',sleepOnly,{strict:true}),false);
});
test('rule search drops numbers that papers would not contain but keeps years',()=>{
  assert.equal(ruleSearch('Getting 7–9 hours of sleep matters for students.'),'Getting hours of sleep matters for students');
  assert.match(ruleSearch('The 1929 stock market crash caused bank failures.'),/1929/);
});
test('a rules plan saved while AI was unavailable is replaced once AI is ready (before any search)',async()=>{
  const blocks=['Caffeine disrupts sleep quality in adults.','Sleep deprivation impairs memory in students.','Exercise reduces depression symptoms in adults.','Screen time increases anxiety in teenagers.'];
  const cands=candidateClaims(blocks,[0,1,2,3],30),cache={};
  const hash=x=>x;
  await choosePlan({candidates:cands,question:'',mode:'topic-only',cache,hash});
  assert.equal(cache.plan.source,'rules');
  const ai=async({candidates})=>({source:'ai',claims:[candidates[3]],searches:{},ms:1});
  const replanned=await choosePlan({candidates:cands,question:'',mode:'ai',cache,hash,plan:ai});
  assert.equal(replanned.source,'ai');assert.equal(replanned.claims[0],cands[3].text);
  assert.ok(replanned.claims.length>=3,'topped up with rule claims');
  cache.sources={[replanned.claims[0]]:[]};
  const again=await choosePlan({candidates:cands,question:'',mode:'ai',cache,hash,plan:async()=>{throw Error('must reuse');}});
  assert.equal(again,replanned);
});
