// Regression tests for the independent review of the v1.1 research flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import {searchScientificWorks, passesGate, searchConcepts, ruleSearch} from '../research-search.mjs';
import {planResearch, cleanSearch} from '../ai-planner.mjs';
import {choosePlan} from '../research-plan.mjs';
import {researchClaim} from '../research-context.mjs';
import {candidateClaims} from '../b/claim-selection.mjs';
import {assessSources} from '../evidence-engine.mjs';

const journal={type:'article',primary_location:{source:{type:'journal'}}};
const paper=(id,title,abstract)=>({...journal,id,title,abstract});
const ok=results=>({ok:true,status:200,json:async()=>({results})});

test('a failing backup search keeps the papers the claim search already found',async()=>{
  let n=0;const claim='Sleep supports the immune system in adults.';
  const fetchImpl=async()=>{n++;return n===1?ok([paper('W1','Sleep and the immune system','Sleep supports immune function in adults.')]):{ok:false,status:500};};
  const found=await searchScientificWorks(claim,x=>x,{storage:null,fetchImpl,fallbackQuery:'sleep "immune system"'});
  assert.equal(n,3);assert.deepEqual(found.map(w=>w.id),['W1']);
});
test('a short per-second 429 is retried once; a spent daily budget explains the midnight reset',async()=>{
  let n=0;const values={};const storage={get:async k=>({[k]:values[k]}),set:async v=>Object.assign(values,v)};
  const claim='Sleep supports the immune system in adults.';
  const quick=async()=>{n++;return n===1?{status:429,headers:{get:()=>'1'},clone:()=>({json:async()=>({error:'rate limited'})})}:ok([]);};
  await searchScientificWorks(claim,x=>x,{storage,fetchImpl:quick});assert.equal(n,3); // retried once, then the concept backup
  const daily=async()=>({status:429,headers:{get:()=>null},clone:()=>({json:async()=>({error:'daily budget exceeded'})})});
  await assert.rejects(searchScientificWorks(claim,x=>x,{storage,fetchImpl:daily,now:()=>Date.UTC(2026,11,6,20)}),e=>e.daily===true&&/midnight UTC/.test(e.message));
  assert.equal(values['aau-openalex:cooldown-until-v2'],Date.UTC(2026,11,7,0));
});
test('AI searches with commas or periods are cleaned, not discarded',()=>{
  assert.equal(cleanSearch('"sleep quality", "college students"'),'"sleep quality" "college students"');
  assert.equal(cleanSearch('"blue light" melatonin.'),'"blue light" melatonin');
});
test('a model session that arrives after the planning timeout is destroyed and never prompted',async()=>{
  let destroyed=0,prompted=0;
  const model=()=>({create:()=>new Promise(r=>setTimeout(()=>r({prompt:async()=>{prompted++;return '{}';},destroy(){destroyed++;}}),60))});
  const cands=['A','B','C','D'].map(x=>`Claim ${x} about sleep and memory in adults.`);
  const plan=await planResearch({candidates:cands,ruleSelection:[cands[0]],mode:'ai',model,timeoutMs:10,loadTimeoutMs:10});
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
  // Since pass 1 the subject + outcome check runs before judging in every mode.
  assert.equal(passesGate(claim,'caffeine sleep quality',sleepOnly),false);
  assert.equal(passesGate(claim,'caffeine sleep quality',sleepOnly,{strict:true}),false);
  const both=paper('Z','Caffeine and sleep quality in adults','Caffeine reduced sleep quality in adults.');
  assert.equal(passesGate(claim,'caffeine sleep quality',both),true);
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
  let picked;const ai=async({candidates})=>{picked=candidates[3];return {source:'ai',claims:[picked],searches:{},ms:1};};
  const replanned=await choosePlan({candidates:cands,question:'',mode:'ai',cache,hash,plan:ai});
  assert.equal(replanned.source,'ai');assert.ok(replanned.claims.includes(picked));
  assert.ok(replanned.claims.length>=3,'topped up with rule claims');
  cache.sources={[picked]:[]};
  const again=await choosePlan({candidates:cands,question:'',mode:'ai',cache,hash,plan:async()=>{throw Error('must reuse');}});
  assert.equal(again,replanned);
});
test('compact judge answers map back onto sources by number, and the schema asks for one answer per source',async t=>{
  const previous=globalThis.LanguageModel;let schema;
  t.after(()=>{if(previous===undefined)delete globalThis.LanguageModel;else globalThis.LanguageModel=previous;});
  const sources=[1,2].map(n=>({id:`W${n}`,title:`Coffee and sleep quality study ${n}`,abstract:`In adults, coffee intake reduced sleep quality in study ${n} of this cohort. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`}));
  globalThis.LanguageModel={create:async()=>({prompt:async(text,options)=>{schema=options.responseConstraint;assert.ok(!text.includes('"id"'));
    return JSON.stringify({assessments:[{n:2,verdict:'unrelated',quote:''},{n:1,verdict:'supports',quote:sources[0].abstract}]});},destroy(){}})};
  const result=await assessSources('Coffee reduces sleep quality.',sources,'ai');
  assert.equal(schema.properties.assessments.minItems,2);assert.equal(schema.properties.assessments.maxItems,2);
  assert.equal(result.W1.status,'found');assert.equal(result.W2.status,'irrelevant');
});
test('a supporting verdict cannot turn green when the quote denies or reverses the claim',async()=>{
  const {validateAssessment}=await import('../evidence-engine.mjs');
  const item=quote=>({status:'supports',quote,sameRelationship:true,entireClaim:true,explicitOpposition:false});
  const denied={id:'d',title:'Caffeine and sleep quality in adults',abstract:'In this trial caffeine did not disrupt sleep quality in healthy adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.notEqual(validateAssessment('Caffeine can disrupt sleep quality.',denied,item('caffeine did not disrupt sleep quality in healthy adults')).status,'found');
  const reversed={id:'r',title:'Coffee and sleep quality',abstract:'Coffee intake improved sleep quality in older adults in this cohort. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.notEqual(validateAssessment('Coffee can reduce sleep quality.',reversed,item('Coffee intake improved sleep quality in older adults')).status,'found');
  const negClaim={id:'n',title:'Measles–mumps–rubella vaccine does not cause autism',abstract:'The evidence that the MMR vaccine does not cause autism grows ever stronger. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const ok=validateAssessment('Vaccines do not cause autism.',negClaim,item('the MMR vaccine does not cause autism grows ever stronger'));
  assert.equal(ok.status,'found');assert.match(ok.reason,/supports the claim/);
});
test('quotes are matched ignoring punctuation, and a drifting quote shows the abstract’s own sentence',async()=>{
  const {findExcerpt}=await import('../evidence-engine.mjs');
  const abstract='Methods were standard. Significant effects occurred with the high dose of caffeine on sleep efficiency, even when consumed in the morning. Other results varied.';
  assert.equal(findExcerpt('significant effects occurred with the high-dose of caffeine on sleep efficiency',abstract),'Significant effects occurred with the high dose of caffeine on sleep efficiency');
  assert.equal(findExcerpt('Significant effects occurred with the high dose of caffeine on total sleep and wake time',abstract),'Significant effects occurred with the high dose of caffeine on sleep efficiency, even when consumed in the morning.');
  assert.equal(findExcerpt('Caffeine improved memory in mice',abstract),'');
});
