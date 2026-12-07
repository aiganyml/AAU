// Fixes for the independent pass-5 review (real pass-5 claims, quotes and abstracts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssessment, statusDisplay, findExcerpt } from '../evidence-engine.mjs';
import { researchClaim, questionTopic } from '../research-context.mjs';
import { passesGate, conceptQuery } from '../research-search.mjs';
import { evidenceStatus } from '../b/priority.mjs';
import { planSummary } from '../research-plan.mjs';

const judge=(claim,title,quote,status='supports',abstract=null)=>validateAssessment(claim,{id:'x',title,abstract:abstract??`Intro sentence here. ${quote}. Closing sentence. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`},{id:'x',status,quote,sameRelationship:true,entireClaim:status==='supports',explicitOpposition:false});
test('B1: the real solar-wind abstract no longer passes for a neural-network dropout claim',()=>{
  const q='Does dropout prevent overfitting in neural networks?',topic=questionTopic(q);
  const claim='During training, dropout randomly deactivates a fraction of neurons, preventing the network from becoming overly dependent on specific neurons or features.';
  const r=researchClaim(claim,[claim],q,'');
  const solar={title:'CORONAL SOURCES, ELEMENTAL FRACTIONATION, AND RELEASE MECHANISMS OF HEAVY ION DROPOUTS IN THE SOLAR WIND',abstract:'Heavy ion dropouts are periods of strongly depleted heavy ion abundances in the slow solar wind. We show that the depletion is mass dependent and reflects gravitational settling and FIP-dependent fractionation in closed coronal loops.'};
  const mooc={title:'Predicting student dropout in online courses',abstract:'Student dropout is a major concern. We extract behavioural features from clickstream logs and train gradient boosting models to predict and prevent dropout.'};
  for(const w of [solar,mooc])assert.equal(passesGate(r,conceptQuery(r,topic,q),w,{topic,context:q}),false,w.title);
  assert.doesNotMatch(conceptQuery(r,topic,q),/dependent/);
});
test('B2: a content label is not the health claim; an effect label is',()=>{
  const q='Is eating avocado good for heart health?';
  const fiber='Provides dietary fiber: Helps manage cholesterol and blood sugar levels.';
  assert.equal(researchClaim(fiber,[fiber],q,''),'Avocado helps manage cholesterol and blood sugar levels.');
  const ldl='Lowers bad cholesterol (LDL): Rich in monounsaturated fats.';
  assert.equal(researchClaim(ldl,[ldl],q,''),'Avocado lowers bad cholesterol (LDL).');
});
test('M1: aims and methods sentences are not findings (grey)',()=>{
  const c='Caffeine keeps your brain alert, making it harder to fall asleep.';
  const v=judge(c,'Hydrogen-rich water and caffeine for alertness and brain metabolism in sleep-deprived habitual coffee drinkers','The main aim of this randomized-controlled cross-over interventional trial was to assess the acute effects of taking caffeine on alertness and brain metabolism','partial');
  assert.equal(statusDisplay(v).label,'Related paper · no finding on this claim');
  const rome='Division of the empire: The permanent administrative division into Eastern and Western Roman Empires in 395 AD left the West with fewer economic resources than the East.';
  const w=judge(rome,'Economic Strategy of the Roman Empire in the Provinces','In my research, I examine the financial economy of the Roman Empire, with particular regard to the economic strategies used in the provinces','partial');
  assert.equal(statusDisplay(w).label,'Related paper · no finding on this claim');
});
test('M1: a record whose long abstract is about another food is not relevant',()=>{
  const c='Avocado helps manage cholesterol and blood sugar levels.';
  const abs='Preliminary findings obtained by the first 12 subjects have shown a significant increase for RHI after the wild blueberry drink. '.repeat(3)+'Blood sugar and cholesterol levels were measured in all participants before and after the drink.';
  assert.equal(judge(c,'Quantifying and Characterizing the Fiber in Hass Avocados','Preliminary findings obtained by the first 12 subjects have shown a significant increase','partial',abs).status,'irrelevant');
});
test('M3: a quote reporting an effect against a "does not reduce" claim says so; hedged or comparative claims do not trigger it',()=>{
  const c='Prevention: Regular vitamin C supplementation does not significantly reduce the likelihood of catching a cold.';
  const v=judge(c,'Vitamin C supplementation reduces the odds of developing a common cold in Republic of Korea Army recruits: randomised controlled trial','The vitamin C group had a 0.80-fold lower risk of getting a common cold than did the placebo group','partial');
  assert.equal(statusDisplay(v).label,'Reports a different finding');
  assert.equal(evidenceStatus([{},{}],[{status:'found',method:'on-device-ai',quote:'x'},v]).key,'mixed');
  const rr=judge(c,'Vitamin C for preventing and treating the common cold','In the general community trials involving 10,708 participants, the pooled RR was 0.97 (95% confidence interval (CI) 0.94 to 1.00).','partial');
  assert.notEqual(statusDisplay(rr).label,'Reports a different finding');
  const hedge='Dropout reduces the risk of overfitting but does not guarantee its prevention.';
  assert.notEqual(statusDisplay(judge(hedge,'Dropout as a Structured Shrinkage Prior','Dropout regularization of deep neural networks has been a mysterious yet effective tool to prevent overfitting','partial')).label,'Reports a different finding');
});
test('m5: the plan summary says when rules topped up the AI choice',()=>{
  assert.match(planSummary({source:'ai',claims:['a','b','c'],aiCount:2,searches:{}}),/chose 2 of these 3 claims; rules added 1/);
});
test('m7: an exact excerpt never stops mid-word',()=>{
  const abs='Lessons learned. It emerged that the research was paid by lawyers acting for parents. End.';
  assert.equal(findExcerpt('It emerged that the research was paid b',abs),'It emerged that the research was paid by');
});
test('pass 6: an opening background sentence is not "Source found"; a consequence clause must be covered',()=>{
  const c='Social isolation: Excessive screen use may reduce meaningful face-to-face interactions.';
  const q="Children's leisure time has changed in recent decades-with more time spent on screen media and less time face-to-face";
  const abs=`${q}. We randomized families to screen-free time with friends. Face-to-face interaction increased in the intervention group.`;
  assert.notEqual(judge(c,'Screen-Free Time With Friends to Promote Face-to-Face Peer Interaction',q,'supports',abs).status,'found');
  const k='Caffeine keeps your brain alert, making it harder to fall asleep.';
  assert.notEqual(judge(k,'Caffeine Effect on Cognitive Function during a Stroop Task: fNIRS Study','Acting as a brain stimulant, coffee resulted in heightening alertness, keeping arousal').status,'found');
});
