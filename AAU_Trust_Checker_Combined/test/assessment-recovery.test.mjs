import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidateClaims,selectClaimsForSearch} from '../b/claim-selection.mjs';
import {researchClaim} from '../research-context.mjs';
import {researchQuery,rankTopicalMatches} from '../research-search.mjs';
import {assessSources,assessPendingSources,validateAssessment,unassessedSources} from '../evidence-engine.mjs';
import {hashClaim,assessmentKey} from '../a/logic.mjs';

const claim='Aerobic exercise improves sleep quality in adults.';
const sources=[1,2,3].map(n=>({id:`W${n}`,title:'Aerobic exercise and sleep quality',abstract:'Aerobic exercise improved sleep quality in adults.'}));
const item=source=>({id:source.id,status:'supports',quote:source.abstract,reason:'Same result.',sameRelationship:true,entireClaim:true,explicitOpposition:false});
function mockModel(t,prompt){
  const previous=globalThis.LanguageModel;let created=0,destroyed=0;
  t.after(()=>{if(previous===undefined)delete globalThis.LanguageModel;else globalThis.LanguageModel=previous;});
  globalThis.LanguageModel={create:async()=>{created++;return {prompt,destroy(){destroyed++;}};}};
  return {get created(){return created;},get destroyed(){return destroyed;}};
}
test('numeric empirical examples survive while recommendations and hypothetical examples do not',()=>{
  const fact='For example, consuming approximately 5–10 grams of soluble fiber daily can lower LDL cholesterol by around 3–5%, although results vary.';
  const advice='Overall, dietary fiber is a useful part of a heart-healthy diet, but it should not replace prescribed medication when treatment is necessary.';
  const hypothetical='For example, a student who studies for six hours and sleeps eight hours may remember more than another student.';
  const candidates=candidateClaims([fact,advice,hypothetical]);
  assert.deepEqual(candidates.map(c=>c.text),[fact]);
  assert.deepEqual(selectClaimsForSearch(candidates,'How does soluble fiber affect LDL cholesterol?'),[fact]);
  assert.equal(researchQuery(researchClaim(fact,[fact])),'soluble fiber ldl');
});
test('research attribution and dosage cannot replace the actual subject in a query',()=>{
  const text='A 2023 meta-analysis of randomized controlled trials found that each additional 5 grams of soluble fiber per day was associated with an average LDL reduction of approximately 5.6 mg/dL.';
  const resolved=researchClaim(text,[text]);
  assert.match(resolved,/^each additional/);
  assert.equal(researchQuery(resolved),'soluble fiber ldl');
});
test('intervention modifiers and explicit population mismatches filter retrieval',()=>{
  const unrelated={id:'qigong',title:'Qigong exercise and sleep quality in adults',abstract:'Qigong exercise improved sleep quality in adults.'};
  const child={id:'child',title:'Aerobic exercise and sleep quality in children',abstract:'Children had improved sleep quality after aerobic exercise.'};
  assert.deepEqual(rankTopicalMatches(claim,[unrelated,child,sources[0]]).map(s=>s.id),['W1']);
  assert.equal(validateAssessment(claim,child,item(child)).status,'irrelevant');
});
test('numeric mismatch cannot produce green despite a whole-claim model verdict',()=>{
  const source={id:'fiber',title:'Soluble fiber and LDL cholesterol',abstract:'Soluble fiber lowered LDL cholesterol by 3 percent in adults.'};
  assert.equal(validateAssessment('Soluble fiber lowers LDL cholesterol by 5 percent.',source,item(source)).status,'limited');
});
test('partial response retries only omitted sources once, retaining successful results',async t=>{
  const requested=[];
  const model=mockModel(t,async prompt=>{
    const ids=sources.filter(s=>prompt.includes(`"id":"${s.id}"`));requested.push(ids.map(s=>s.id));
    return JSON.stringify({assessments:ids.length>1?[item(sources[0])]:ids.map(item)});
  });
  const result=await assessSources(claim,sources,'ai');
  assert.deepEqual(requested,[['W1','W2','W3'],['W2'],['W3']]);
  assert.equal(result.W1.assessmentAttempts,1);assert.equal(result.W2.assessmentAttempts,2);
  assert.ok(Object.values(result).every(r=>r.method==='on-device-ai'));
  assert.equal(model.created,3);assert.equal(model.destroyed,3);
});
for(const [name,response,expected] of [
  ['invalid JSON','{bad','invalid-json'],
  ['invalid structure','{"assessments":{}}','invalid-response'],
  ['missing fields','{"assessments":[{"id":"W1","status":"supports"}]}','invalid-response'],
  ['omitted item','{"assessments":[]}','omitted'],
])test(`${name} stays grey with a diagnostic after a bounded retry`,async t=>{
  const model=mockModel(t,async()=>response);
  const result=await assessSources(claim,[sources[0]],'ai');
  assert.equal(result.W1.assessmentState,expected);assert.equal(result.W1.method,'topic-only');
  assert.equal(result.W1.assessmentAttempts,2);assert.equal(model.created,2);
  assert.match(result.W1.note,/Retry AI assessment/);
});
test('timeout remains identifiable and closes the model session',async t=>{
  const model=mockModel(t,()=>new Promise(()=>{}));
  const result=await assessSources(claim,[sources[0]],'ai',{timeoutMs:5});
  assert.equal(result.W1.assessmentState,'timeout');assert.equal(result.W1.method,'topic-only');
  assert.ok(model.destroyed>0);
});
test('unavailable model and missing abstract have different reasons',async()=>{
  const result=await assessSources(claim,[sources[0],{...sources[1],abstract:''}],'topic-only');
  assert.equal(result.W1.assessmentState,'unavailable');assert.equal(result.W2.assessmentState,'no-abstract');
  assert.deepEqual(unassessedSources([sources[0],{...sources[1],abstract:''}],s=>result[s.id]).map(s=>s.id),['W1']);
});
test('a model failure remains grey with a model-error diagnostic',async t=>{
  const model=mockModel(t,async()=>{throw new Error('Model execution failed');});
  const result=await assessSources(claim,[sources[0]],'ai');
  assert.equal(result.W1.assessmentState,'model-error');assert.equal(result.W1.method,'topic-only');
  assert.equal(model.created,2);
});
test('duplicate or mismatched IDs cannot manufacture an assessed result',async t=>{
  mockModel(t,async()=>JSON.stringify({assessments:[item(sources[0]),item(sources[0])]}));
  const result=await assessSources(claim,[sources[0]],'ai');
  assert.equal(result.W1.assessmentState,'invalid-response');assert.equal(result.W1.method,'topic-only');
});
test('AI-only helper retains completed results and sends only pending cached papers',async()=>{
  const previous={W1:{method:'on-device-ai',status:'limited'},W2:{method:'topic-only',status:'topic-only'}};
  let requested;
  const result=await assessPendingSources(claim,sources.slice(0,2),previous,'ai',{assess:async(_,pending)=>{requested=pending;return {W2:{method:'on-device-ai',status:'found'}};}});
  assert.deepEqual(requested,[sources[1]]);assert.equal(result.W1,previous.W1);assert.equal(result.W2.status,'found');
});
for(const view of ['a','b'])test(`${view}: actual retry handler uses saved papers without any search and saves shared evaluations`,async()=>{
  const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
  const start=code.indexOf('async function retryAIOnly('),end=code.indexOf('async function findAndAssess(',start);
  const state={chatKey:'same-answer',claims:[claim],busy:false,cache:{sources:{[hashClaim(claim)]:sources.slice(0,2)},evaluations:{}}};
  const completed={status:'limited',method:'on-device-ai'},pending={status:'topic-only',method:'topic-only'};
  state.cache.evaluations[assessmentKey(claim,'W1')]=completed;state.cache.evaluations[assessmentKey(claim,'W2')]=pending;
  let saved=0;const requested=[];
  const run=new Function('state','retryableClaims','render','localModelMode','sourceList','researchClaim','evaluation','assessPendingSources','hashClaim','assessmentKey','persistCache','applyHighlights',code.slice(start,end)+'return retryAIOnly;');
  const realRetry=(_,papers,previous,mode)=>assessPendingSources(claim,papers,previous,mode,{assess:async(_,missing)=>{requested.push(...missing.map(s=>s.id));return {W2:{method:'on-device-ai',status:'limited'}};}});
  await run(state,()=>[claim],()=>{},async()=>({mode:'ai',reason:'Ready'}),c=>state.cache.sources[hashClaim(c)],researchClaim,(c,s)=>state.cache.evaluations[assessmentKey(c,s.id)],realRetry,hashClaim,assessmentKey,async()=>saved++,async()=>{})();
  assert.deepEqual(requested,['W2']);assert.equal(state.cache.evaluations[assessmentKey(claim,'W1')],completed);
  assert.equal(saved,1);assert.equal(state.busy,false);assert.match(state.message,/No new OpenAlex search/);
});
