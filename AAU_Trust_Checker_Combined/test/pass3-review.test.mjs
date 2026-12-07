// Fixes for the independent pass-3 review (B1, M1, M2, M4, M5, M6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { passesGate, conceptQuery } from '../research-search.mjs';
import { setTopicAliases } from '../research-context.mjs';

import { validateAssessment, statusDisplay } from '../evidence-engine.mjs';
import { evidenceStatus } from '../b/priority.mjs';
import { choosePlan } from '../research-plan.mjs';
import { candidateClaims } from '../b/claim-selection.mjs';

const ai=(quote,status='supports',extra={})=>({id:'x',status,quote,sameRelationship:true,entireClaim:true,explicitOpposition:false,...extra});
test('B1: a subject-less claim keeps only papers about the question topic',()=>{
  const claim='Economic decline: Heavy taxation, inflation, declining trade, and the loss of wealthy provinces made it increasingly difficult to maintain the empire.';
  const nigeria={title:'Taxation In a high inflation-Inflated Economy',abstract:'This paper studies taxation and inflation in Nigeria.'};
  const rome={title:'Taxation and the late Roman Empire',abstract:'Heavy taxation and inflation weakened the Roman state.'};
  assert.equal(passesGate(claim,'heavy taxation inflation',nigeria,{topic:'western roman empire'}),false);
  assert.equal(passesGate(claim,'heavy taxation inflation',rome,{topic:'western roman empire'}),true);
});
test('B1: a subject-less claim marks a paper irrelevant when neither title nor quote names its terms',()=>{
  const claim='Duration: It shortens colds by approximately 8% in adults and 14% in children.';
  const v=validateAssessment(claim,{id:'x',title:'Risk factors for marathon collapse',abstract:'Running speed predicted collapse in marathon runners.'},ai('Running speed predicted collapse in marathon runners','partial'));
  assert.equal(v.status,'irrelevant');
});
test('M1: a quote naming only the exposure does not turn a subject-less claim green',()=>{
  const c='Excessive or problematic social media use is associated with increased psychological distress.';
  const t='Problematic social media use and psychological symptoms in adolescents';
  for(const q of ['Problematic social media use rose sharply between 2001 and 2018 among girls','the prevalence of excessive social media use increased from 2001 to 2018'])
    assert.notEqual(validateAssessment(c,{id:'x',title:t,abstract:`Background. ${q}. End.`},ai(q)).status,'found');
});
test('M2: a null result for an effect claim is shown as "Reports no clear effect" and makes the claim mixed',()=>{
  const c='Drinking coffee can significantly affect sleep quality, especially if you drink it in the afternoon or evening.';
  const q='Despite high coffee consumption in Jazan, no significant relationship was observed between coffee intake and sleep quality.';
  const v=validateAssessment(c,{id:'n',title:'Impact of Coffee Intake on Sleep Quality Among Adults',abstract:`Drinking coffee was common. ${q}`},ai(q,'contradicts',{explicitOpposition:true,entireClaim:false}));
  assert.equal(v.status,'limited');assert.equal(statusDisplay(v).label,'Reports no clear effect');
  const green={status:'found',method:'on-device-ai',quote:'caffeine reduced sleep quality'};
  assert.equal(evidenceStatus([{},{}],[green,v]).key,'mixed');
  assert.equal(evidenceStatus([{}],[green]).key,'found');
});
test('M4: "IER vs CER" papers stay with the claim when the planner names the topic, but "calorie" ≠ "energy" restriction is not assumed',()=>{
  // Topic names come from the on-device planner per question, never from code.
  setTopicAliases(['intermittent energy restriction','time-restricted eating'],'intermittent fasting');
  const c='Yes, intermittent fasting is generally no more effective than traditional calorie restriction when total calorie intake is similar.';
  const q='Overall, the available evidence suggests that IER paradigms produce equivalent weight loss when compared to CER';
  const abs=`Background: intermittent energy restriction (IER) and continuous energy restriction (CER) are popular for weight loss in adults with obesity. We pooled randomized trials. ${q}. End.`;
  const v=validateAssessment(c,{id:'f',title:'Intermittent energy restriction versus continuous energy restriction for weight loss',abstract:abs},ai(q));
  setTopicAliases([]);
  // Kept and judged; green would need "calorie restriction" in the quote (no
  // topic-specific synonyms in code), so it is honestly "Limited".
  assert.equal(v.status,'limited');
  // Without the topic names the paper is not about "intermittent fasting": never green.
  assert.notEqual(validateAssessment(c,{id:'f',title:'Intermittent energy restriction versus continuous energy restriction for weight loss',abstract:abs},ai(q)).status,'found');
});
test('M5: a multi-word topic does not fill the concept query; the claim terms stay',()=>{
  const q=conceptQuery('Political instability and corruption: Frequent changes of emperors, civil wars, assassinations, and struggles for power weakened the central government.','western roman empire','What caused the fall of the Western Roman Empire?');
  assert.match(q,/^roman empire /);assert.doesNotMatch(q,/caused/);
});
test('M6: debate statements are not offered, and same-content claims are not both checked',async()=>{
  const texts=['Historians continue to debate which factors were most important.','Vaccines do not cause autism, according to large studies of children.','Large studies of children show vaccines do not cause autism.','The MMR vaccine prevents measles outbreaks in schools.'];
  const candidates=candidateClaims(texts,[0,1,2,3],30);
  let offered;
  const plan=await choosePlan({candidates,question:'Do vaccines cause autism?',mode:'ai',cache:{},plan:async a=>{offered=a.candidates;return {source:'ai',claims:[texts[1],texts[2],texts[3]],searches:{},ms:1};}});
  assert.ok(!offered.includes(texts[0]));
  assert.ok(!(plan.claims.includes(texts[1])&&plan.claims.includes(texts[2])));
});
