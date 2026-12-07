// Pass-8 audit: fair-share judging, measured speed, and papers settled without the model.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createJudgeClock, papersToJudge, prepareJudging, paperPotential} from '../judging-plan.mjs';
import {researchClaim} from '../research-context.mjs';
import {unassessedSources, statusDisplay} from '../evidence-engine.mjs';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/pass8-train.json', import.meta.url)));

test('every remaining claim gets a share: at least one paper while time is left, none after', () => {
  const clock = createJudgeClock();
  assert.equal(papersToJudge({msLeft: 60000, claimsLeft: 2, available: 3, clock}), 3);
  assert.equal(papersToJudge({msLeft: 40000, claimsLeft: 5, available: 3, clock}), 1);
  assert.equal(papersToJudge({msLeft: 1000, claimsLeft: 5, available: 3, clock}), 1);
  assert.equal(papersToJudge({msLeft: 0, claimsLeft: 5, available: 3, clock}), 0);
  assert.equal(papersToJudge({msLeft: Infinity, claimsLeft: 1, available: 2, clock}), 2);
});
test('the clock learns this device: a fast device gets more papers per claim', () => {
  const fast = createJudgeClock(), slow = createJudgeClock();
  fast.record(7000, 3);   // ~1.3 s per paper -> floored at 1.5 s
  slow.record(24000, 3);  // 7 s per paper
  assert.ok(fast.perPaperMs < slow.perPaperMs);
  const share = {msLeft: 45000, claimsLeft: 3, available: 3};
  assert.equal(papersToJudge({...share, clock: fast}), 3);
  assert.equal(papersToJudge({...share, clock: slow}), 1);
});
test('a paper whose abstract never names the claim outcome is settled without the model (grey, not "not assessed")', () => {
  const claim = 'Avocado reduces cardiovascular disease risk.';
  const unrelated = {id: 'u', title: 'Avocado seed starch as a food ingredient', abstract: 'Avocado seeds are a by-product of the fruit industry. We extracted starch from the seeds and measured its gelatinization temperature and swelling power. The starch formed stable gels and could replace corn starch in baked goods. Further details appear in the full article together with tables and figures.'};
  const x = F.avocadoCVD, real = {id: 'r', title: x.title, abstract: x.abstract, year: x.year};
  assert.equal(paperPotential(claim, unrelated), 0);
  assert.equal(paperPotential(claim, real, x.claim), 2);
  const {order, settled} = prepareJudging(claim, [unrelated, real], x.claim);
  assert.deepEqual(order.map(s => s.id), ['r']);
  assert.equal(settled.u.method, 'rules');
  assert.equal(statusDisplay(settled.u).label, 'Related paper · no finding on this claim');
  assert.deepEqual(unassessedSources([unrelated], () => settled.u), []);
});
test('green-capable papers are judged first', () => {
  // Pass-9 review: the 2019 MMR review is no longer green-capable for the cited-study claim; use the avocado cohort.
  const x = F.avocadoCVD;
  const claim = researchClaim(x.claim, x.claims, x.question, '');
  const weak = {id: 'w', title: 'Avocado and the heart: a history of the debate', abstract: 'Avocado has been discussed as a possible aid to heart health for decades. This essay describes how the debate began and how consumers perceived it. Public interest in avocado changed over time. Further details appear in the full article together with tables and figures prepared by the authors.'};
  const strong = {id: 's', title: x.title, abstract: x.abstract, year: x.year};
  const {order} = prepareJudging(claim, [weak, strong], x.claim);
  assert.equal(order[0].id, 's');
});
