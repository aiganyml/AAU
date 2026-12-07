import test from 'node:test';
import assert from 'node:assert/strict';
import { researchClaim } from '../research-context.mjs';
import { validateAssessment, assessSources, statusDisplay } from '../evidence-engine.mjs';
import { assessSources as assessA } from '../a/evidence-engine.mjs';
import { assessSources as assessB } from '../b/evidence-engine.mjs';
import { pendingResearch } from '../research-state.mjs';
import { scholarlyWork, rankTopicalMatches, searchScientificWorks } from '../research-search.mjs';
import { hashClaim, storageKeyForChat as keyA } from '../a/logic.mjs';
import { storageKeyForChat as keyB } from '../b/logic.mjs';

const first='Regular aerobic exercise can improve sleep quality in adults.';
const second='It can help people fall asleep faster and reduce nighttime awakenings.';
const resolved='Regular aerobic exercise can help people fall asleep faster and reduce nighttime awakenings.';
test('pronoun context is resolved without changing display claims or numbering',()=>{
  const claims=[first,second];
  assert.equal(researchClaim(second,claims),resolved);
  assert.deepEqual(claims,[first,second]);
});
test('dependent chains keep the explicit subject and ambiguous referents abstain',()=>{
  const third='It may also increase total sleep duration.';
  assert.equal(researchClaim(third,[first,second,third]),'Regular aerobic exercise may also increase total sleep duration.');
  assert.equal(researchClaim(second,[second]),null);
  assert.equal(researchClaim(second,['Exercise and medication can affect sleep quality.',second]),null);
});
test('short labels cannot displace the actual subject in research',()=>{
  assert.equal(researchClaim('Injury prevention: Insufficient sleep can impair attention and recovery.',[]),'Insufficient sleep can impair attention and recovery.');
});
test('title overlap cannot substitute a different intervention',()=>{
  const source={id:'writing',title:'Falling asleep faster after writing a to-do list',abstract:'Participants writing a to-do list fell asleep faster and had fewer nighttime awakenings. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.deepEqual(rankTopicalMatches(resolved,[source]),[]);
  const verdict=validateAssessment(resolved,source,{status:'supports',sameRelationship:true,entireClaim:true,quote:source.abstract});
  assert.equal(verdict.status,'irrelevant');
});
test('blog, unknown venue and retracted work are excluded before evidence assessment',()=>{
  const article={type:'article',display_name:'Exercise and sleep',primary_location:{source:{type:'journal'}}};
  assert.equal(scholarlyWork(article),true);
  assert.equal(scholarlyWork({...article,display_name:'Fall asleep faster | Blog'}),false);
  assert.equal(scholarlyWork({...article,primary_location:{source:null}}),false);
  assert.equal(scholarlyWork({...article,is_retracted:true}),false);
  assert.equal(scholarlyWork({...article,type:'book'}),false);
});
test('an exact unrelated adverse excerpt cannot become a contradiction',()=>{
  const source={id:'metabolic',title:'Difficulty falling asleep predicts metabolic syndrome',abstract:'Insomnia symptoms are associated with cardiovascular disease and metabolic syndrome components. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const verdict=validateAssessment(resolved,source,{status:'contradicts',sameRelationship:true,explicitOpposition:true,quote:source.abstract});
  assert.equal(verdict.status,'irrelevant');
});
test('a matching positive result cannot become red merely because the model says so',()=>{
  const source={id:'exercise',title:'Aerobic exercise and sleep',abstract:'Aerobic exercise improved sleep quality and reduced nighttime awakenings in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(first,source,{status:'contradicts',sameRelationship:true,explicitOpposition:true,quote:source.abstract}).status,'limited');
});
test('a direct opposite finding is red and a non-significant association remains limited',()=>{
  const source={id:'exercise',title:'Aerobic exercise and sleep',abstract:'Aerobic exercise worsened sleep quality in adults compared with the control group. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const item={status:'contradicts',sameRelationship:true,explicitOpposition:true,quote:source.abstract};
  assert.equal(validateAssessment(first,source,item).status,'contradicts');
  const nullSource={...source,abstract:'Aerobic exercise had no significant effect on improving sleep quality in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(first,nullSource,{...item,quote:nullSource.abstract}).status,'limited');
});
test('support requires a real result about the entire contextual claim',()=>{
  const source={id:'exercise',title:'Aerobic exercise and sleep',abstract:'Aerobic exercise helped adults fall asleep faster and reduced nighttime awakenings. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const item={status:'supports',sameRelationship:true,entireClaim:true,quote:source.abstract};
  assert.equal(validateAssessment(resolved,source,item).status,'found');
  assert.equal(validateAssessment(resolved,source,{...item,entireClaim:false}).status,'limited');
  assert.equal(validateAssessment(resolved,source,{...item,quote:'An invented finding about aerobic exercise and sleep.'}).status,'limited');
});
test('A/B use the identical assessment function and versioned cache',()=>{
  assert.equal(assessA,assessB);
  assert.equal(keyA('https://chatgpt.com/c/test',first),keyB('https://chatgpt.com/c/test',first));
  assert.match(keyA('https://chatgpt.com/c/test',first),/ai-plan-rerank-v23/);
});
test('resume skips completed searches including completed empty results',()=>{
  const claims=[first,second,'Regular exercise increases sleep duration.'];
  const cache={sources:{[hashClaim(first)]:[{id:'paper'}],[hashClaim(second)]:[]}};
  assert.deepEqual(pendingResearch(claims,cache,hashClaim),[claims[2]]);
});
test('expired cooldown allows continuation without replaying successful queries',async()=>{
  const values={};let time=0,calls=0;
  const storage={get:async key=>({[key]:values[key]}),set:async next=>Object.assign(values,next)};
  const fetchImpl=async()=>{calls++;return calls===1?{status:429,headers:{get:()=> '30'}}:{status:200,ok:true,json:async()=>({results:[]})};};
  const options={storage,fetchImpl,now:()=>time};
  await assert.rejects(searchScientificWorks(first,x=>x,options),{code:'OPENALEX_RATE_LIMIT'});
  await assert.rejects(searchScientificWorks(first,x=>x,options),{code:'OPENALEX_RATE_LIMIT'});
  assert.equal(calls,2); // claim + concept search start together; nothing more during the cooldown
  time=30001;
  assert.deepEqual(await searchScientificWorks(first,x=>x,options),[]);assert.equal(calls,4); // claim search + short concept search
});
test('AI failure falls back to grey rather than inventing support',async()=>{
  const source={id:'exercise',title:'Exercise and sleep',abstract:'Aerobic exercise improved sleep quality in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const results=await assessSources(first,[source],'ai',{timeoutMs:20});
  assert.equal(statusDisplay(results.exercise).tone,'neutral');
});

test('AI timeout releases the session and keeps the source unassessed',async t=>{
  const original=globalThis.LanguageModel;let destroyed=0;
  t.after(()=>{if(original===undefined)delete globalThis.LanguageModel;else globalThis.LanguageModel=original;});
  globalThis.LanguageModel={create:async()=>({prompt:()=>new Promise(()=>{}),destroy:()=>destroyed++})};
  const source={id:'exercise',title:'Exercise and sleep',abstract:'Aerobic exercise improved sleep quality in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const results=await assessSources(first,[source],'ai',{timeoutMs:5});
  assert.equal(statusDisplay(results.exercise).tone,'neutral');
  assert.ok(destroyed>0);
});

test('search timeout can be retried and does not save a fabricated empty result',async()=>{
  const fetchImpl=async(_,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))));
  await assert.rejects(searchScientificWorks(first,x=>x,{storage:null,fetchImpl,timeoutMs:5}),/timed out/);
});

