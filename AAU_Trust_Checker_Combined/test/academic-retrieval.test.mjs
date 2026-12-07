import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateClaims} from '../b/claim-selection.mjs';
import {researchClaim} from '../research-context.mjs';
import {researchQuery,rankTopicalMatches} from '../research-search.mjs';

const finding='Creswell et al. (2023) found that each additional hour of average nightly sleep was associated with a 0.07-point increase in university students’ GPA.';
const weight={id:'weight',title:'Short Sleep Duration and Weight Gain: A Systematic Review',abstract:'Sleep duration and consistency were associated with weight gain and obesity in adults.'};
const academic={id:'gpa',title:'Nightly sleep duration predicts grade point average in the first year of college',abstract:'Average nightly sleep duration in university students was associated with higher end-of-term GPA.'};
test('author abbreviation and year stay attached before candidate filtering',()=>{
  const intro='Sleep duration is associated with GPA.';
  const candidates=candidateClaims([intro+' '+finding]);
  assert.deepEqual(candidates.map(c=>c.text),[intro,finding]);
  assert.ok(candidates.every(c=>!(c.text.startsWith('(2023)'))));
});
test('a genuine sentence after an author abbreviation is not merged',()=>{
  const text='This result was discussed by Creswell et al. Additional sleep studies measured memory in healthy adults.';
  assert.equal(candidateClaims([text]).length,2);
});
test('dated attribution stays on screen but not in the scientific query',()=>{
  const resolved=researchClaim(finding,[finding]);
  assert.ok(resolved.startsWith('each additional hour'));
  // No topic-specific query rewriting (pass-7 review B2): only the attribution is kept out.
  assert.match(researchQuery(resolved),/^sleep /);assert.doesNotMatch(researchQuery(resolved),/creswell|2023/i);
  const yoo='Yoo et al. (2007) demonstrated that sleep deprivation reduced hippocampal activity during learning.';
  assert.ok(researchClaim(yoo,[yoo]).startsWith('sleep deprivation'));
});
test('sleep/weight overlap cannot substitute for academic performance',()=>{
  const claim=researchClaim(finding,[finding]);
  assert.deepEqual(rankTopicalMatches(claim,[weight,academic]).map(p=>p.id),['gpa']);
  // (The GPA/memory outcome families were topic word lists and were removed.)
});
test('a clinical case is excluded even with generic performance wording',()=>{
  const claim='Overgeneralization: The word always is unsupported because academic performance depends on multiple factors, including prior knowledge, study habits, and assessment results.';
  const unrelated={id:'clinical',title:'A 7-Year-Old Girl with Cerebral Palsy and Multiple Warts',abstract:'A clinical assessment of multiple factors and physical performance.'};
  assert.deepEqual(rankTopicalMatches(claim,[unrelated]),[]);
});
test('memory claims require a memory or learning outcome, not only sleep duration',()=>{
  assert.deepEqual(rankTopicalMatches('Sleep duration improves memory in healthy adults.',[weight]),[]);
  const memory={id:'memory',title:'Sleep duration and memory consolidation',abstract:'Sleep duration improves memory recall in healthy adults.'};
  assert.deepEqual(rankTopicalMatches('Sleep duration improves memory in healthy adults.',[weight,memory]).map(p=>p.id),['memory']);
});
