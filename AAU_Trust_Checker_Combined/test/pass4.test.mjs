// Fixes from live pass 4 (Concept A first).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssessment, statusDisplay } from '../evidence-engine.mjs';
import { evidenceStatus } from '../b/priority.mjs';
import { conceptQuery } from '../research-search.mjs';
import { setTopicAliases } from '../research-context.mjs';

import { choosePlan } from '../research-plan.mjs';
import { candidateClaims } from '../b/claim-selection.mjs';

const ai=(quote,status='supports')=>({id:'x',status,quote,sameRelationship:true,entireClaim:true,explicitOpposition:false});
const judge=(claim,title,quote,status,abstract=null)=>validateAssessment(claim,{id:'x',title,abstract:abstract??`Intro. ${quote}. End. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`},ai(quote,status));
test('a background quote about another outcome is a related paper with no finding (grey), not limited evidence',()=>{
  const v=judge('Caffeine has an average half-life of about 5 hours, meaning half of it may still be in your body five hours after drinking coffee.',
    'Influence of Various Factors on Caffeine Content in Coffee Brews','Coffee brews are one of the most popular drinks consumed for caffeine and its stimulant properties','partial');
  assert.equal(v.offPoint,true);assert.equal(statusDisplay(v).tone,'neutral');
  assert.equal(evidenceStatus([{}],[v]).key,'no-direct');
  const yellow={status:'limited',method:'on-device-ai',quote:'caffeine half-life was 5 hours'};
  assert.equal(evidenceStatus([{},{}],[v,yellow]).key,'limited');
});
test('a prevalence sentence does not support an effect claim',()=>{
  const c='regular exercise can significantly help reduce symptoms of depression and anxiety and improve overall mental well-being.';
  assert.notEqual(judge(c,'Effects of regular exercise on anxiety, depression, and quality of life in hemodialysis patients','Psychological problems such as depression and anxiety are common in hemodialysis patients').status,'found');
  // Pass-6 review B1: the real abstract repeats the sentence in its conclusion
  // with "but the association is not because of causal effects of exercise".
  const real='Regular exercise is associated with reduced anxious and depressive symptoms in the general population. We tested causality in 5952 Dutch twins and their families. Regular exercise is associated with reduced anxious and depressive symptoms in the population at large, but the association is not because of causal effects of exercise.';
  assert.notEqual(judge(c,'Testing Causality in the Association Between Regular Exercise and Symptoms of Anxiety and Depression','regular exercise is associated with reduced anxious and depressive symptoms','supports',real).status,'found');
  assert.equal(judge(c,'Exercise for depression and anxiety in adults: a meta-analysis of randomized trials','regular exercise significantly reduced anxious and depressive symptoms compared with usual care').status,'found');
});
test('a five-word minimum: a cut-off fragment is not a quote',()=>{
  const v=judge('Even 20–30 minutes of moderate exercise most days can make a difference.','Aerobic and resistance exercise','Aerobic, resistance, or a mixt','partial');
  assert.equal(v.quote,'');
});
test('concept queries keep specific terms: adenosine, half-life',()=>{
  const q='Does drinking coffee affect sleep quality?';
  setTopicAliases(['caffeine'],'coffee');
  assert.equal(conceptQuery('Coffee contains caffeine, a stimulant that blocks adenosine, a chemical that helps your brain feel sleepy.','coffee',q),'coffee stimulant adenosine');
  assert.match(conceptQuery('Caffeine has an average half-life of about 5 hours, meaning half of it may still be in your body five hours after drinking coffee.','coffee',q),/half-life/);
  assert.equal(conceptQuery('Drinking coffee can significantly affect sleep quality, especially if you drink it in the afternoon or evening.','coffee',q),'coffee sleep quality');
  setTopicAliases([]);
});
test('short subject-less fragments are not offered when full sentences exist',async()=>{
  const texts=['Dropout helps prevent overfitting in neural networks by acting as a regularizer.','Reduce dependence on specific neurons.','During training, dropout randomly deactivates a fraction of neurons in each layer.','Excessively high dropout rates can cause underfitting in small networks.'];
  let offered;
  await choosePlan({candidates:candidateClaims(texts,[0,1,2,3],30),question:'Does dropout prevent overfitting?',mode:'ai',cache:{},plan:async a=>{offered=a.candidates;return {source:'ai',claims:[a.candidates[0]],searches:{},ms:1};}});
  assert.ok(!offered.includes(texts[1]));
});
