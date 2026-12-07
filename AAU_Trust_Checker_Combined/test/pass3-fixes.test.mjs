// Fixes from live pass 3 (sugar, vitamin C, vaccines).
import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptQuery, searchScientificWorks } from '../research-search.mjs';
import { withoutLabel } from '../research-context.mjs';
import { outcomesMostlyCovered, stemOutcome } from '../evidence-outcomes.mjs';

test('null findings drop the attribution and keep the finding',()=>{
  assert.equal(withoutLabel('Extensive research involving millions of children has found no causal relationship between vaccination and autism.'),
    'no causal relationship between vaccination and autism.');
  assert.match(withoutLabel('Although the idea is widely believed, controlled studies have generally found no significant effect of sugar on behavior.'),/^no significant effect of sugar/);
});
test('vaccination/autism wording matches a "no link" result',()=>{
  const claim='Research involving millions of children has found no causal relationship between vaccination and autism spectrum disorder (ASD).';
  const quote='No evidence of a direct link between vaccines and an increase in autism cases';
  assert.equal(outcomesMostlyCovered(claim,'Vaccines and Autism '+quote,quote),true);
  assert.equal(outcomesMostlyCovered(claim,'Measles vaccine coverage in Europe','Coverage rose to 90%'),false);
});
test('hyperactive and hyperactivity share a stem',()=>{
  assert.equal(stemOutcome('hyperactive'),stemOutcome('hyperactivity'));
});
test('concept query keeps "vitamin c" whole, adds the topic to list items and borrows the question outcome',()=>{
  const q='Does vitamin C prevent the common cold?';
  assert.equal(conceptQuery('Prevention: Regular vitamin C supplementation does not significantly reduce the likelihood of catching a cold.','vitamin c',q),'vitamin c supplementation cold');
  assert.match(conceptQuery('Exceptions: People undergoing extreme physical exertion, such as marathon runners, may experience a reduced risk of catching colds.','vitamin c',q),/^vitamin c .*marathon/);
  assert.equal(conceptQuery('Vitamin C is effective.','vitamin c',q),'vitamin c effective common cold');
  assert.equal(conceptQuery('Sleep deprivation impairs memory consolidation and attention in college students.','waking','Is waking up early good for students grades?'),'waking sleep deprivation memory');
  assert.equal(conceptQuery('A 1995 meta-analysis published in JAMA, covering 23 controlled studies, found no reliable evidence that sugar causes hyperactivity or affects children\'s cognitive performance.','sugar','Does sugar make kids hyperactive?'),'sugar hyperactivity cognitive');
});
test('off-topic first results do not stop the backup search; on-topic papers come first',async()=>{
  const claim='Vitamin C does not reliably prevent the common cold in most people.';
  const art={type:'article',primary_location:{source:{type:'journal'}}};
  const off1={...art,id:'W1',title:'Market analysis of vitamin C supplements',abstract:'Vitamin C products and the common cold were reviewed for labels.'};
  const off2={...art,id:'W2',title:'Vitamin C micronutrient guideline',abstract:'Vitamin C dosing; common cold mentioned.'};
  const on={...art,id:'W3',title:'Vitamin C for preventing and treating the common cold',abstract:'Vitamin C did not reduce the incidence of the common cold.'};
  const searches=[];
  const found=await searchScientificWorks(claim,x=>x,{storage:null,rerank:false,topic:'vitamin c',
    fetchImpl:async url=>{const s=new URL(url).searchParams.get('search');searches.push(s);
      return {ok:true,status:200,json:async()=>({results:searches.length===1?[off1,off2]:[on]})};}});
  assert.ok(searches.length>=2,'a backup search ran');
  assert.equal(found[0].id,'W3');
});
test('a related paper with no finding on the claim is grey and says so',async()=>{
  const {statusDisplay}=await import('../evidence-engine.mjs');
  assert.equal(statusDisplay({status:'limited',method:'on-device-ai',quote:'',offPoint:true}).label,'Related paper · no finding on this claim');
  assert.equal(statusDisplay({status:'limited',method:'on-device-ai',quote:'x'}).label,'Limited evidence');
  assert.equal(statusDisplay({status:'limited',method:'on-device-ai',quote:'',offPoint:true}).tone,'neutral');
});
