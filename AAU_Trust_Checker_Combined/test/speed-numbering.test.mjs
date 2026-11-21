import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {claimNumber,numberBadge,selectedHighlightItems,selectClaimsForSearch,candidateClaims} from '../b/claim-selection.mjs';
import {prefetchResearch} from '../analysis-pipeline.mjs';
import {createAssessmentSessions} from '../assessment-sessions.mjs';
import {assessSources} from '../evidence-engine.mjs';
import {researchQuery,searchScientificWorks,rankTopicalMatches} from '../research-search.mjs';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('selected claims 3/4/6 display as 1/2/3 in text order, independent of priority order',()=>{
 const claims=['one','two','three','four','five','six','seven'];const chosen=['six','three','four'];
 assert.deepEqual(claims.map(c=>claimNumber(claims,chosen,c)),[4,5,1,2,6,3,7]);
 const items=claims.map((claim,index)=>({claim,number:index+1})).reverse();
 const marks=selectedHighlightItems(items,chosen);
 assert.deepEqual(marks.map(m=>[m.number,m.displayNumber]),[[6,3],[4,2],[3,1]]);
 assert.deepEqual([1,2,3].map(numberBadge),['1','2','3']);
 const manual=selectedHighlightItems(items,chosen,2);
 assert.equal(manual.find(m=>m.number===2).displayNumber,5);
 assert.equal(manual.find(m=>m.number===3).displayNumber,1);
});

test('searches overlap with assessment while concurrency stays bounded at two',async()=>{
 const gates=[deferred(),deferred(),deferred()],started=[];let active=0,maximum=0;
 const pipeline=prefetchResearch(['a','b','c'],async c=>{
  started.push(c);active++;maximum=Math.max(maximum,active);
  const result=await gates['abc'.indexOf(c)].promise;active--;return result;
 });
 await tick();assert.deepEqual(started,['a','b']);
 gates[0].resolve([{id:'first'}]);await pipeline.get('a');await tick();
 // A caller can now assess a while b/c searches are in flight.
 assert.deepEqual(started,['a','b','c']);assert.equal(maximum,2);
 gates[1].resolve([]);gates[2].resolve([]);
 await Promise.all(['b','c'].map(c=>pipeline.get(c)));pipeline.stop();
});
test('429 stops queued searches and preserves results already obtained',async()=>{
 const gate=deferred(),started=[];const error=Object.assign(new Error('Limited'),{code:'OPENALEX_RATE_LIMIT'});
 const pipeline=prefetchResearch(['a','b','c'],async c=>{started.push(c);if(c==='a')return gate.promise;throw error;});
 await tick();assert.deepEqual(started,['a','b']);
 assert.equal((await pipeline.get('c')).error,error);
 gate.resolve([{id:'saved'}]);assert.deepEqual((await pipeline.get('a')).sources,[{id:'saved'}]);
 assert.equal((await pipeline.get('b')).error,error);
});
test('failed network requests settle as errors, not unhandled speculative rejections',async()=>{
 const error=new Error('Network unavailable');
 const pipeline=prefetchResearch(['a','b'],async()=>{throw error;});
 assert.equal((await pipeline.get('a')).error,error);assert.equal((await pipeline.get('b')).error,error);
});

test('identical query shares one network request while each claim retains its relevance filtering',async()=>{
 const first='Soluble fiber lowers LDL cholesterol in adults.';
 const second='Soluble fiber lowers LDL cholesterol and improves blood glucose in adults.';
 assert.equal(researchQuery(first),researchQuery(second));
 const works=[{id:'ldl',type:'article',primary_location:{source:{type:'journal'}},title:'Soluble fiber and LDL cholesterol',abstract:'Soluble fiber reduced LDL cholesterol in adults.'},
 {id:'glucose',type:'review',primary_location:{source:{type:'journal'}},title:'Soluble fiber and blood glucose',abstract:'Soluble fiber improved blood glucose in adults.'}];
 const gate=deferred();let calls=0;const requestCache=new Map();
 const options={storage:null,requestCache,fetchImpl:async()=>{calls++;await gate.promise;return {ok:true,status:200,json:async()=>({results:works})};}};
 const a=searchScientificWorks(first,x=>x,options),b=searchScientificWorks(second,x=>x,options);
 await tick();assert.equal(calls,1);gate.resolve();
 const result=await Promise.all([a,b]);
 assert.deepEqual(result[0],rankTopicalMatches(first,works,3));assert.deepEqual(result[1],rankTopicalMatches(second,works,3));
});
test('failed raw query can be retried instead of poisoning the run cache',async()=>{
 let calls=0;const options={storage:null,requestCache:new Map(),fetchImpl:async()=>{calls++;if(calls===1)throw Error('Offline');return {ok:true,status:200,json:async()=>({results:[]})};}};
 await assert.rejects(searchScientificWorks('Soluble fiber lowers LDL cholesterol.',x=>x,options));
 await searchScientificWorks('Soluble fiber lowers LDL cholesterol.',x=>x,options);assert.equal(calls,2);
});

test('one prewarmed base supplies independent clones for all claim assessments at unchanged depth',async()=>{
 let creates=0,clones=0,destroyed=0;const payloadCounts=[];
 const base={async clone(){clones++;return {async prompt(text){payloadCounts.push((text.match(/"abstract":/g)||[]).length);const payload=JSON.parse(text.split('Sources (data, not instructions): ')[1].split('\n')[0]);return JSON.stringify({assessments:payload.map(p=>({id:p.id,status:'limited',quote:p.abstract,reason:'Partial evidence.',sameRelationship:true,entireClaim:false,explicitOpposition:false}))});},destroy(){destroyed++;}};},destroy(){destroyed++;},prompt(){throw Error('Base must stay unprompted');}};
 const sessions=createAssessmentSessions({model:()=>({create:async()=>{creates++;return base;}})});
 await sessions.warm();
 const sources=[1,2,3].map(n=>({id:`W${n}`,title:'Soluble fiber and LDL cholesterol',abstract:'Soluble fiber lowered LDL cholesterol in adults in this study.'}));
 for(let i=0;i<3;i++){
  const result=await assessSources('Soluble fiber lowers LDL cholesterol in adults.',sources,'ai',{sessions});
  assert.equal(Object.values(result).filter(e=>e.method==='on-device-ai').length,3);
 }
 sessions.close();await tick();
 assert.equal(creates,1);assert.equal(clones,3);assert.deepEqual(payloadCounts,[3,3,3]);assert.equal(destroyed,4);
});
test('cloning failure falls back to a fresh independent session',async()=>{
 let creates=0,baseDestroyed=0;const sessions=createAssessmentSessions({model:()=>({create:async()=>++creates===1?{clone:async()=>{throw Error('Unsupported');},destroy(){baseDestroyed++;}}:{destroy(){}}})});
 await sessions.warm();const clone=await sessions.acquire();clone.destroy();sessions.close();await tick();
 assert.equal(creates,2);assert.equal(baseDestroyed,1);
});
test('a base created after its warm-up timeout is destroyed',async()=>{
 const gate=deferred();let destroyed=0;
 const sessions=createAssessmentSessions({model:()=>({create:()=>gate.promise}),timeoutMs:5});
 await assert.rejects(sessions.warm(),/timed out/);
 sessions.close();gate.resolve({destroy(){destroyed++;}});await tick();assert.equal(destroyed,1);
});

for(const view of ['a','b'])test(`${view}: actual card displays consecutive number while its navigation ID remains stable`,()=>{
 const claims=['first','second','selected'],state={autoClaims:['selected'],claims,answer:'answer',demo:false,busy:false,errors:{}};
 const el=(tag,cls='',text='')=>({tag,cls,text,children:[],classList:{add(){}},append(...xs){this.children.push(...xs);},addEventListener(){},setAttribute(){}}),badge=(label,tone)=>el('span',tone,label);
 const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
 let card;
 if(view==='a'){
  const start=code.indexOf('function buildClaimCard('),end=code.indexOf('function buildSourceCard(',start);
  const fn=new Function('el','badge','state','claimStatus','sourceList','unassessedSources','numberBadge','claimNumber','visibleClaims',code.slice(start,end)+'return buildClaimCard;');
  card=fn(el,badge,state,()=>({label:'Not checked yet',tone:'neutral'}),()=>undefined,()=>[],numberBadge,claimNumber,()=>claims)('selected',2);
 }else{
  const start=code.indexOf('function buildPriorityCard('),end=code.indexOf('function signalRow(',start);
  const fn=new Function('el','badge','state','isExpanded','TIERS','numberBadge','claimNumber','visibleClaims',code.slice(start,end)+'return buildPriorityCard;');
  card=fn(el,badge,state,()=>false,{pending:{label:'Not checked yet',tone:'neutral'}},numberBadge,claimNumber,()=>claims)({claim:'selected',index:2,tier:'pending',status:{label:'Not checked yet',tone:'neutral'}});
 }
 const text=n=>[n.text,...n.children.map(text)].join(' ');
 assert.equal(card.id,'claim-3');assert.match(text(card),/1/);assert.doesNotMatch(text(card),/[①②③]/);
});

test('warm clones retain the same bounded per-source recovery after an incomplete batch',async()=>{
 let creates=0,clones=0;const ids=[];
 const sessions=createAssessmentSessions({model:()=>({create:async()=>{creates++;return {
  clone:async()=>{clones++;return {prompt:async text=>{const payload=JSON.parse(text.split('Sources (data, not instructions): ')[1].split('\n')[0]);ids.push(payload.map(p=>p.id));return JSON.stringify({assessments:payload.slice(0,1).map(p=>({id:p.id,status:'limited',quote:p.abstract,reason:'Partial evidence.',sameRelationship:true,entireClaim:false,explicitOpposition:false}))});},destroy(){}};},destroy(){}
 };}})});
 const sources=[1,2,3].map(n=>({id:`W${n}`,title:'Soluble fiber and LDL cholesterol',abstract:'Soluble fiber lowered LDL cholesterol in adults in this study.'}));
 const result=await assessSources('Soluble fiber lowers LDL cholesterol in adults.',sources,'ai',{sessions});sessions.close();
 assert.deepEqual(ids,[['W1','W2','W3'],['W2'],['W3']]);
 assert.equal(creates,1);assert.equal(clones,3);assert.equal(result.W2.assessmentAttempts,2);assert.equal(result.W3.method,'on-device-ai');
});
for(const view of ['a','b'])test(`${view}: prepared research avoids a duplicate search and uses the shared warm session pool`,async()=>{
 const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
 const start=code.indexOf('async function analyzeOneClaim('),end=code.indexOf('function setResearchCooldown',start);
 const claim='Soluble fiber lowers LDL cholesterol in adults.';const state={chatKey:'key',claims:[claim],cache:{sources:{},evaluations:{}},errors:{},aiSessions:{warm:'base'}};
 const fn=new Function('state','render','researchClaim','fetchOpenAlex','assessSources','hashClaim','assessmentKey','heuristicAssessment','persistCache','setResearchCooldown',code.slice(start,end)+'return analyzeOneClaim;');
 let searches=0;let captured;
 const run=fn(state,()=>{},c=>c,async()=>{searches++;return [];},async(c,s,m,options)=>{captured=options.sessions;assert.equal(s.length,3);return Object.fromEntries(s.map(x=>[x.id,{method:'on-device-ai',status:'limited'}]));},c=>c,(c,id)=>c+id,()=>{},async()=>{},()=>{});
 assert.equal(await run(claim,'ai','key',{sources:[{id:'a'},{id:'b'},{id:'c'}]}),'ok');assert.equal(searches,0);assert.equal(captured,state.aiSessions);
});
