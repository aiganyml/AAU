import test from 'node:test';
import assert from 'node:assert/strict';
import {planResearch, validatePlan, cleanSearch, searchGrounded, planPrompt, MAX_AI_CLAIMS} from '../ai-planner.mjs';
import {choosePlan, savedPlan, planSummary} from '../research-plan.mjs';
import {candidateClaims} from '../b/claim-selection.mjs';

const question='Is waking up early good for students grades?';
const candidates=[
  'Waking up early can be really good for students — but the details matter.',
  'Studies have found that students with an early chronotype tend to have higher GPAs than night owls.',
  'Getting 7–9 hours of sleep matters much more than waking up extremely early.',
  'Sleep deprivation impairs memory consolidation and attention in college students.',
  'Morning sunlight helps regulate your sleep-wake cycle.',
  'A consistent sleep schedule supports your body\'s natural circadian rhythm.'];
const fakeModel=(reply,calls=[])=>()=>({create:async()=>({prompt:async(p,o)=>{calls.push({p,o});return typeof reply==='function'?reply():reply;},destroy(){}})});

test('prompt numbers candidates and carries the question as data',()=>{
  const p=planPrompt(question,candidates);
  assert.match(p,/"id":2,"sentence":"Studies have found/);
  assert.match(p,/Student question: "Is waking up early/);
  assert.match(p,/"ids"/);
});
test('valid AI plan picks claims by number (ids only, the fast format)',async()=>{
  const calls=[];
  const plan=await planResearch({question,candidates,ruleSelection:[candidates[2]],mode:'ai',model:fakeModel(JSON.stringify({ids:[2,4]}),calls)});
  assert.equal(plan.source,'ai');
  assert.deepEqual(plan.claims,[candidates[1],candidates[3]]);
  assert.deepEqual(plan.searches,{});
  assert.deepEqual(calls[0].o.responseConstraint.required,['ids']);
  // The earlier {selected:[{id,search}]} format is still understood.
  const old=await planResearch({question,candidates,ruleSelection:[],mode:'ai',model:fakeModel(JSON.stringify({selected:[{id:2,search:'"early chronotype" GPA students'}]}))});
  assert.equal(old.searches[candidates[1]],'"early chronotype" GPA students');
});
test('a slow model load does not use up the prompt time',async()=>{
  const model=()=>({create:()=>new Promise(r=>setTimeout(()=>r({prompt:async()=>JSON.stringify({ids:[1,2,4]}),destroy(){}}),40))});
  const plan=await planResearch({question,candidates,ruleSelection:[],mode:'ai',model,timeoutMs:30,loadTimeoutMs:200});
  assert.equal(plan.source,'ai');
});
test('AI can never invent, repeat or exceed five claims',()=>{
  const sel=[{id:99,why:'',search:'x y'},{id:2,why:'',search:'chronotype GPA'},{id:2,why:'',search:'chronotype GPA'},
    ...[1,3,4,5,6].map(id=>({id,why:'',search:'sleep students'}))];
  const plan=validatePlan({selected:sel},candidates,question);
  assert.equal(plan.length,MAX_AI_CLAIMS);
  assert.equal(new Set(plan.map(p=>p.claim)).size,plan.length);
  assert.ok(plan.every(p=>candidates.includes(p.claim)));
});
test('ungrounded or malformed searches are dropped, claims kept',()=>{
  const plan=validatePlan({selected:[{id:2,why:'',search:'stock market crash 1929'},{id:4,why:'',search:'sleep <script>'}]},candidates,question);
  assert.equal(plan.length,2);assert.equal(plan[0].search,'');assert.equal(plan[1].search,'');
  assert.equal(cleanSearch('"sleep quality" AND caffeine'),'"sleep quality" caffeine');
  assert.equal(cleanSearch('(teens OR adolescents "screen time"'),'teens OR adolescents "screen time"');
  assert.ok(searchGrounded('"screen time" anxiety (adolescents OR teenagers)','More than three hours of screen time per day is associated with anxiety among teenagers.'));
});
test('no AI, an AI error, a timeout or junk output fall back to the rule selection',async()=>{
  const rules=[candidates[1],candidates[3]];
  assert.equal((await planResearch({question,candidates,ruleSelection:rules,mode:'topic-only'})).source,'rules');
  assert.equal((await planResearch({question,candidates,ruleSelection:rules,mode:'ai',model:()=>({create:async()=>{throw Error('no model');}})})).source,'rules');
  assert.equal((await planResearch({question,candidates,ruleSelection:rules,mode:'ai',model:fakeModel('not json')})).source,'rules');
  const slow=await planResearch({question,candidates,ruleSelection:rules,mode:'ai',timeoutMs:20,model:fakeModel(()=>new Promise(()=>{}))});
  assert.equal(slow.source,'rules');assert.deepEqual(slow.claims,rules);
});
test('the plan is saved with the answer so both views check the same claims',async()=>{
  const blocks=candidates;const cands=candidateClaims(blocks,blocks.map(()=>0),30);
  const cache={};let calls=0;
  const plan=async()=>{calls++;return {source:'ai',claims:[cands[1].text],searches:{[cands[1].text]:'chronotype GPA'},why:{},ms:5};};
  const first=await choosePlan({candidates:cands,question,mode:'ai',cache,plan});
  const second=await choosePlan({candidates:cands,question,mode:'ai',cache,plan});
  assert.equal(calls,1);assert.deepEqual(second,first);assert.equal(cache.plan.source,'ai');
  assert.equal(savedPlan({plan:{claims:['gone']}},cands.map(c=>c.text)),null);
  assert.match(planSummary(first),/On-device AI chose/);assert.ok(first.claims.length>=Math.min(3,cands.length));
  assert.match(planSummary({source:'rules',claims:[]}),/rules/);
});
test('model preloading never starts a download and never throws',async()=>{
  const {warmModel}=await import('../ai-planner.mjs');
  let created=0;
  assert.equal(await warmModel(()=>({availability:async()=>'downloadable',create:async()=>{created++;return {destroy(){}};}})),false);
  assert.equal(created,0);
  assert.equal(await warmModel(()=>({availability:async()=>'available',create:async()=>{created++;return {destroy(){}};}})),true);
  assert.equal(created,1);
  assert.equal(await warmModel(()=>undefined),false);
});
