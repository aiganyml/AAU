import {choosePlan,savedPlan,rulePlan,searchableClaim} from '../research-plan.mjs';
import {prefetchResearch} from '../analysis-pipeline.mjs';
// Exercise the actual A/B orchestration functions with controlled API/Chrome dependencies.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {researchClaim} from '../research-context.mjs';
import {pendingResearch} from '../research-state.mjs';
import {candidateClaims,selectClaimsForSearch} from '../b/claim-selection.mjs';
import {hashClaim,assessmentKey,storageKeyForChat} from '../a/logic.mjs';

const claims=[
  'Regular aerobic exercise can improve sleep quality in adults.',
  'It can help people fall asleep faster and reduce nighttime awakenings.',
  'Regular aerobic exercise can increase sleep duration and improve overall sleep efficiency.'
];
const snapshot={url:'https://chatgpt.com/c/resume-test',answer:claims.join('\n'),blocks:claims,parts:[0,0,0],question:'How does regular aerobic exercise affect sleep quality in adults?'};
for(const concept of ['a','b']){
  const code=readFileSync(new URL(`../${concept}/app.mjs`,import.meta.url),'utf8');
  test(`${concept}: searches and assesses the contextual statement, caches by original text, discards irrelevant sources`,async()=>{
    const state={claims:[...claims],cache:{sources:{},evaluations:{}},errors:{},chatKey:'key'};
    const section=code.slice(code.indexOf('async function analyzeOneClaim'),code.indexOf('function setResearchCooldown'));
    const requested=[],assessed=[];
    const factory=new Function('state','render','researchClaim','fetchOpenAlex','assessSources','hashClaim','assessmentKey','heuristicAssessment','persistCache','setResearchCooldown',section+'return analyzeOneClaim;');
    let saved=0;
    const check=factory(state,()=>{},researchClaim,async text=>{requested.push(text);return [{id:'relevant'},{id:'unrelated'}];},async text=>{assessed.push(text);return {relevant:{status:'limited'},unrelated:{status:'irrelevant'}};},hashClaim,assessmentKey,()=>{},async()=>saved++,()=>{});
    assert.equal(await check(claims[1],'ai','key'),'ok');
    assert.match(requested[0],/^Regular aerobic exercise can help/);
    assert.equal(assessed[0],requested[0]);
    assert.deepEqual(state.cache.sources[hashClaim(claims[1])],[{id:'relevant'}]);
    assert.equal(saved,1);
    assert.equal(state.claims[1],claims[1]);
  });
  test(`${concept}: Continue checking skips completed claims and preserves saved results`,async()=>{
    const cache={sources:{[hashClaim(claims[0])]:[{id:'saved1'}],[hashClaim(claims[1])]:[{id:'saved2'}]},evaluations:{},citationChecks:{}};
    const state={busy:false,cache,chatKey:storageKeyForChat(snapshot.url,snapshot.answer),answer:snapshot.answer,claims:[...claims],errors:{}};
    const start=code.indexOf('async function analyzeAnswer(');
    const end=code.indexOf('\n}\n',start)+3;
    const section=code.slice(start,end);
    const requested=[];
    const factory=new Function('state','render','clearHighlights','latestSnapshot','storageKeyForChat','hashClaim','candidateClaims','extractCitations','loadCache','localModelMode','selectCheckworthyClaims','selectClaimsForSearch','pendingResearch','analyzeOneClaim','verifyCitationMetadata','persistCache','applyHighlights','prefetchResearch','createAssessmentSessions','researchClaim','fetchOpenAlex','choosePlan','savedPlan','rulePlan','searchableClaim',section+'return analyzeAnswer;');
    const analyze=factory(state,()=>{},async()=>{},async()=>snapshot,storageKeyForChat,hashClaim,candidateClaims,()=>[],async()=>cache,async()=>({mode:'ai',reason:'Ready.'}),selectClaimsForSearch,selectClaimsForSearch,pendingResearch,async claim=>{requested.push(claim);cache.sources[hashClaim(claim)]=[];return 'ok';},async()=>{},async()=>{},async()=>{},prefetchResearch,()=>({warm:async()=>{},close(){}}),researchClaim,async()=>[],choosePlan,savedPlan,rulePlan,searchableClaim);
    await analyze({resume:true});
    assert.deepEqual(requested,[claims[2]]);
    assert.deepEqual(cache.sources[hashClaim(claims[0])],[{id:'saved1'}]);
    assert.equal(pendingResearch(state.autoClaims,cache,hashClaim).length,0);
  });
  test(`${concept}: rate limit leaves failed and later claims pending`,async()=>{
    const cache={sources:{},evaluations:{},citationChecks:{}};
    const state={busy:false,cache,chatKey:storageKeyForChat(snapshot.url,snapshot.answer),answer:snapshot.answer,claims:[],errors:{}};
    const start=code.indexOf('async function analyzeAnswer('),end=code.indexOf('\n}\n',start)+3;
    const section=code.slice(start,end);
    let calls=0;
    const factory=new Function('state','render','clearHighlights','latestSnapshot','storageKeyForChat','hashClaim','candidateClaims','extractCitations','loadCache','localModelMode','selectCheckworthyClaims','selectClaimsForSearch','pendingResearch','analyzeOneClaim','verifyCitationMetadata','persistCache','applyHighlights','prefetchResearch','createAssessmentSessions','researchClaim','fetchOpenAlex','choosePlan','savedPlan','rulePlan','searchableClaim',section+'return analyzeAnswer;');
    const analyze=factory(state,()=>{},async()=>{},async()=>snapshot,storageKeyForChat,hashClaim,candidateClaims,()=>[],async()=>cache,async()=>({mode:'ai',reason:'Ready.'}),selectClaimsForSearch,selectClaimsForSearch,pendingResearch,async claim=>{calls++;if(calls===2)return 'rate_limited';cache.sources[hashClaim(claim)]=[];return 'ok';},async()=>{},async()=>{},async()=>{},prefetchResearch,()=>({warm:async()=>{},close(){}}),researchClaim,async()=>[],choosePlan,savedPlan,rulePlan,searchableClaim);
    await analyze();
    assert.equal(calls,2);
    assert.equal(pendingResearch(state.autoClaims,cache,hashClaim).length,2);
    assert.match(state.message,/Saved results are kept/);
  });
}
