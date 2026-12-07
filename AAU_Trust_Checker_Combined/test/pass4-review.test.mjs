// Fixes for the independent pass-4 review (real pass-4 claims and quotes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssessment, statusDisplay } from '../evidence-engine.mjs';
import { researchClaim, claimSubject, setTopicAliases } from '../research-context.mjs';
import { passesGate } from '../research-search.mjs';
import { choosePlan } from '../research-plan.mjs';
import { candidateClaims } from '../b/claim-selection.mjs';
import { RESEARCH_VERSION } from '../research-state.mjs';

const ai=(quote,status='supports')=>({id:'x',status,quote,sameRelationship:true,entireClaim:status==='supports',explicitOpposition:false});
const judge=(claim,title,quote,status='supports',abstract=null)=>validateAssessment(claim,{id:'x',title,abstract:abstract??`Intro sentence here. ${quote} Closing sentence. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`},ai(quote,status));
test('M1: a quantitative result is a finding (fasting -4.61 kg stays green)',()=>{
  const c='intermittent fasting can be effective for weight loss, primarily because it helps reduce overall calorie intake by limiting the time available for eating.';
  // "Time-restricted eating" is the same subject only when the planner names it for this question.
  setTopicAliases(['time-restricted eating'],'intermittent fasting');
  const v=judge(c,'Time-Restricted Eating Without Calorie Counting for Weight Loss in a Racially Diverse Population: A Randomized Controlled Trial','weight loss by month 12 was -4.61 kg (95% CI, -7.37 to -1.85 kg; P ≤ 0.01');
  setTopicAliases([]);
  // Pass-8 audit: the quote must name the subject (or a study arm of it); this
  // one names neither, so it stays Limited. Naming the arm keeps it green.
  assert.equal(v.status,'limited');
  assert.equal(v.greenBlocked,'subject-not-in-quote');
  const named=judge(c,'Intermittent fasting for weight loss: a randomized controlled trial','weight loss by month 12 was -4.61 kg (95% CI, -7.37 to -1.85 kg; P ≤ 0.01) in the intermittent fasting group');
  assert.equal(named.status,'found');
});
test('M2: a result whose numbers sit under an on-topic title is not greyed (Cochrane pooled RR)',()=>{
  const c='Regular vitamin C supplementation does not significantly reduce the likelihood of catching a cold.';
  const v=judge(c,'Vitamin C for preventing and treating the common cold','In the general community trials involving 10,708 participants, the pooled RR was 0.97 (95% confidence interval (CI) 0.94 to 1.00).','partial');
  assert.notEqual(statusDisplay(v).label,'Related paper · no finding on this claim');
});
test('M2: subject words are not outcome anchors; endorphin release is a finding about the claim',()=>{
  const c='Improving mood: Releases endorphins and supports brain chemicals involved in mood regulation.';
  const r=researchClaim(c,[c],'Does regular exercise help reduce depression and anxiety?','');
  const v=judge(r,'Release of beta endorphin and met-enkephalin during exercise in normal women: response to training.','Significant release of beta endorphin occurred in all three test runs','partial');
  assert.notEqual(statusDisplay(v).label,'Related paper · no finding on this claim');
  const coffee='Coffee contains caffeine, a stimulant that blocks adenosine, a chemical that helps your brain feel sleepy.';
  setTopicAliases(['caffeine'],'coffee');
  const bg=judge(coffee,'Effects of Caffeine and Coffee on Human Functioning','this analysis shows the elevated amount of new information published each year regarding the utility of coffee and caffeine','partial');
  setTopicAliases([]);
  assert.equal(statusDisplay(bg).label,'Related paper · no finding on this claim');
});
test('M3: a predicate list label is the research claim (avocado LDL), not the body',()=>{
  const c='Lowers bad cholesterol (LDL): Rich in monounsaturated fats, especially when it replaces foods high in saturated fat.';
  assert.equal(researchClaim(c,[c],'Is eating avocado good for heart health?',''),'Avocado lowers bad cholesterol (LDL).');
  const e='Supports blood vessel health: Contains antioxidants, including vitamin E.';
  const r=researchClaim(e,[e],'Is eating avocado good for heart health?','');
  assert.notEqual(judge(r,'Physicochemical Parameters, Phytochemical Composition and Antioxidant Capacity of Avocado','the vitamin E content of avocado pulp was 2.1 mg per 100 g').status,'found');
});
test('M4: gerund subjects are about their object; "comparing oneself" has no subject',()=>{
  assert.equal(claimSubject('Starting vitamin C after symptoms appear has no consistent proven benefit.'),'vitamin C');
  assert.equal(claimSubject('Comparing oneself with unrealistic online standards can negatively affect body image and confidence.'),'');
  const c='Comparing oneself with unrealistic online standards can negatively affect body image and confidence in children.';
  const paper={title:'Social media use and body image in adolescents',abstract:'Social media use was associated with poorer body image and lower confidence among adolescents. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  setTopicAliases(['social media'],'screen time');
  const kept=passesGate(c,'screen time online standards image',paper,{topic:'screen time'});
  setTopicAliases([]);
  assert.equal(kept,true);
  // Without planner names, "social media" is not assumed to be screen time.
  assert.equal(passesGate(c,'screen time online standards image',paper,{topic:'screen time'}),false);
});
test('M6: a rat study is not "Source found" for a claim about people',()=>{
  const c='Regular exercise helps regulate the body\'s stress response.';
  const q='long-term exercise accelerated recovery of stress-evoked cardiovascular responses differentially altering hypothalamic and medullar neuron activities.';
  assert.notEqual(judge(c,'Long-term moderate exercise accelerates the recovery of stress-evoked cardiovascular responses',q,'supports',`Male Wistar rats were trained for 8 weeks. ${q}`).status,'found');
});
test('M7: research cache version bumped so pass-4 labels are not reused',()=>{
  assert.equal(RESEARCH_VERSION,'ai-plan-rerank-v23');
});
test('m3: two claims with the same research text are not both checked',async()=>{
  const texts=['Vaccines do not cause autism in children.','2025 WHO review: Vaccines do not cause autism in children.','Measles vaccination rates fell in several European countries last year.'];
  const plan=await choosePlan({candidates:candidateClaims(texts,[0,1,2],30),question:'Do vaccines cause autism?',mode:'ai',cache:{},plan:async()=>({source:'ai',claims:[texts[0],texts[1]],searches:{},ms:1})});
  assert.ok(!(plan.claims.includes(texts[0])&&plan.claims.includes(texts[1])));
});
test('pass 5: same word in another field is dropped (solar-wind and student "dropout")',()=>{
  const q='Does dropout prevent overfitting in neural networks?';
  const c='During training, dropout randomly deactivates a fraction of neurons, preventing the network from becoming overly dependent on specific neurons or features.';
  const solar={title:'ACE/SWICS observations of heavy ion dropouts within the solar wind',abstract:'We present the first in situ observations of heavy ion dropouts within the slow solar wind. Elemental fractionation is discussed. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const mooc={title:'Dropout Prediction Optimization through SMOTE and Ensemble Learning',abstract:'Dropout rates on Massive Open Online Courses (MOOCs) are still very high. We predict which students drop out. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const cnn={title:'Effects of dropout layer in reducing overfitting with CNN',abstract:'Dropout randomly deactivates neurons during training to reduce overfitting in convolutional neural networks. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(passesGate(c,'dropout fraction neurons',solar,{topic:'dropout',context:q}),false);
  assert.equal(passesGate('Dropout reduces the risk of overfitting but does not guarantee its prevention.','dropout risk overfitting',mooc,{topic:'dropout',context:q}),false);
  assert.equal(passesGate(c,'dropout fraction neurons',cnn,{topic:'dropout',context:q}),true);
  const pk={title:'Pharmacokinetics of Caffeine following a Single Administration of Coffee Enema versus Oral Coffee Consumption',abstract:'The half-life of caffeine was about 5 hours after oral coffee in healthy men. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(passesGate('Caffeine has an average half-life of about 5 hours.','coffee half-life hours',pk,{topic:'coffee',context:'Does drinking coffee affect sleep quality?'}),true);
});
test('pass 5: "was not associated with poor sleep quality" is a null result',()=>{
  const c='Drinking coffee can significantly affect sleep quality, especially if you drink it in the afternoon or evening.';
  const q='Caffeine consumption was highly prevalent among Saudis; however, it was not associated with poor sleep quality';
  const v=validateAssessment(c,{id:'x',title:'Coffee Consumption and Sleep Quality: A Cross-Sectional Study among Saudi Adults',abstract:`Intro. ${q}. End. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`},{id:'x',status:'contradicts',quote:q,sameRelationship:true,entireClaim:false,explicitOpposition:true});
  assert.equal(statusDisplay(v).label,'Reports no clear effect');
});
test('pass 5: ADHD counts as hyperactivity and "6 and 11 years of age" as children',()=>{
  const c='sugar does not directly make children hyperactive.';
  // Pass-8 audit: "sucrose" is not "sugar" (no synonyms), so the quote names the subject itself.
  const q='there is no association between sugar consumption between 6 and 11 years of age and incidence of ADHD';
  const v=validateAssessment(c,{id:'x',title:'Sugar consumption and attention-deficit/hyperactivity disorder (ADHD): A birth cohort study',abstract:`Intro. ${q}. End. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`},{id:'x',status:'supports',quote:q,sameRelationship:true,entireClaim:true,explicitOpposition:false});
  assert.equal(v.status,'found');
});
test('pass 5: a claim with only generic outcome words keeps subject-matched papers for the judge',()=>{
  const q='Does vitamin C prevent the common cold?';
  const r='Starting vitamin C after symptoms appear has no consistent proven benefit.';
  const w={title:'Vitamin C for preventing and treating the common cold',abstract:'Trials of high doses of vitamin C administered therapeutically, starting after the onset of symptoms, showed no consistent effect on either duration or severity of common cold symptoms. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(passesGate(r,'vitamin c benefit common cold',w,{topic:'vitamin c',context:q}),true);
});
test('pass 5: a leaf extract study is not "Source found" for eating the fruit',()=>{
  const c='Avocado supports healthy blood pressure.';
  const q='The results showed a decrease in blood pressure in the intervention group with P value = 0.000 in systolic and diastolic';
  const v=validateAssessment(c,{id:'x',title:'The Effect of Avocado Leaf Decoction on Lowering Blood Pressure in Elderly',abstract:`Intro. ${q}. End. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.`},{id:'x',status:'supports',quote:q,sameRelationship:true,entireClaim:true,explicitOpposition:false});
  assert.notEqual(v.status,'found');
});
