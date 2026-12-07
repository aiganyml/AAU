// Fixes found while running pass 6 on the laptop (real claims, quotes and abstracts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssessment, statusDisplay } from '../evidence-engine.mjs';
import { researchClaim, questionTopic } from '../research-context.mjs';
import { passesGate, conceptQuery, ruleSearch } from '../research-search.mjs';

const ROME='What caused the fall of the Western Roman Empire?';
const TAX='Economic decline: Heavy taxation, inflation, declining trade, and the loss of wealthy provinces made it increasingly difficult to maintain the empire.';

test('Rome: a Roman Empire paper naming a claim term passes the question gate without the word "fall"',()=>{
  const topic=questionTopic(ROME),claim=researchClaim(TAX,[TAX],ROME,'');
  const work={title:'An Empire at War: Economic Disparities in the Roman Empire 260-275 CE',abstract:'The third century CE was a period of turmoil for the Roman Empire. Heavy taxation and debasement followed.'};
  assert.equal(passesGate(claim,conceptQuery(claim,topic,ROME),work,{topic,context:ROME}),true);
  // Naming the topic alone is not enough.
  const war={title:'Roman Warfare and Military Violence in Late Antiquity',abstract:'Warfare became more frequent in the Roman Empire and impacted on regions long insulated from military conflict.'};
  assert.equal(passesGate(claim,conceptQuery(claim,topic,ROME),war,{topic,context:ROME}),false);
  // A one-word topic keeps the strict gate (dropout homonyms).
  const q='Does dropout prevent overfitting in neural networks?',t=questionTopic(q);
  const c=researchClaim('During training, dropout randomly deactivates a fraction of neurons, preventing the network from becoming overly dependent on specific neurons or features.',[],q,'');
  const solar={title:'CORONAL SOURCES, ELEMENTAL FRACTIONATION, AND RELEASE MECHANISMS OF HEAVY ION DROPOUTS IN THE SOLAR WIND',abstract:'Heavy ion dropouts are periods of strongly depleted heavy ion abundances in the slow solar wind. We show that the depletion is mass dependent and reflects gravitational settling and FIP-dependent fractionation in closed coronal loops.'};
  assert.equal(passesGate(c,ruleSearch(c),solar,{topic:t,context:q}),false);
});

test('Rome: a judged paper whose abstract names two claim terms is grey "Related paper", not dropped',()=>{
  const claim=researchClaim(TAX,[TAX],ROME,'');
  const abstract='Beginning with the third century B.C. Roman economic policy started to contrast more and more sharply with that in the Hellenistic world, especially Egypt. In Greece and Egypt economic policy had become highly regimented, depriving individuals of the freedom to pursue profit in production or trade, crushing them under a heavy burden of oppressive taxation.';
  const v=validateAssessment(claim,{id:'x',title:'How EXCESSIVE GOVERNMENT KILLED',abstract},{id:'x',status:'supports',quote:'Roman economic policy started to contrast more and more sharply with that in the Hellenistic world, especially Egypt.',sameRelationship:true,entireClaim:true});
  assert.equal(v.status,'limited');assert.equal(v.offPoint,true);
  assert.equal(statusDisplay(v).label,'Related paper · no finding on this claim');
  // An abstract naming no claim term is still dropped.
  const w=validateAssessment(claim,{id:'y',title:'Persians, Ports, and Pepper',abstract:'This thesis synthesizes recent scholarship on the Red Sea in Late Antiquity and Rome’s connections with the Far East.'},{id:'y',status:'supports',quote:'This thesis synthesizes recent scholarship on the Red Sea in Late Antiquity.',sameRelationship:true,entireClaim:true});
  assert.equal(w.status,'irrelevant');
});

test('Vaccines: "relative risk of autistic disorder … 0.92" names the outcome (not grey)',()=>{
  const q='Is there a link between vaccines and autism?';
  const claim=researchClaim('Extensive scientific research involving millions of children has found no causal relationship between vaccination and autism spectrum disorder (ASD).',[],q,'');
  const quote='After adjustment for potential confounders, the relative risk of autistic disorder in the group of vaccinated children, as compared with the unvaccinated group, was 0.92 (95 percent confidence interval, 0.68 to 1.24).';
  const abstract=`We conducted a retrospective cohort study of all children born in Denmark from 1991 through 1998, of whom 82 percent had received the MMR vaccine. ${quote} There was no association between the age at vaccination and autistic disorder.`;
  const v=validateAssessment(claim,{id:'x',title:'A Population-Based Study of Measles, Mumps, and Rubella Vaccination and Autism',abstract},{id:'x',status:'supports',quote,sameRelationship:true,entireClaim:true});
  assert.notEqual(v.offPoint,true);assert.notEqual(v.status,'irrelevant');
});

test('Sugar: a belief sentence ("are claimed to exacerbate hyperactivity") is not "Reports a different finding"',()=>{
  const q='Does sugar make kids hyperactive?';
  const claim=researchClaim("A 1995 meta-analysis published in JAMA, covering 23 controlled studies, found no reliable evidence that sugar causes hyperactivity or affects children's cognitive performance.",[],q,'');
  const quote='Foods high in refined sugar are claimed to exacerbate hyperactivity and increase aggressive behavior in children with attention deficit disorder.';
  const abstract=`${quote} We conducted a double-blind challenge study in 30 boys. Sugar challenge did not increase aggression or inattention compared with aspartame.`;
  const v=validateAssessment(claim,{id:'x',title:'Effects of Sugar on Aggressive and Inattentive Behavior in Children With Attention Deficit Disorder',abstract},{id:'x',status:'contradicts',quote,sameRelationship:false,entireClaim:false,explicitOpposition:false});
  assert.notEqual(v.differs,true);assert.notEqual(statusDisplay(v).label,'Reports a different finding');
});
