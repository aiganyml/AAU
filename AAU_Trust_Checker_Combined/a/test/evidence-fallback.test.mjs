import test from 'node:test';
import assert from 'node:assert/strict';
import { heuristicAssessment, statusDisplay } from '../evidence-engine.mjs';

const source = {
  id:'work1',
  title:'Does sleep improve academic performance?',
  abstract:'Sleep does not improve academic performance in this specific controlled sample.'
};

test('keyword overlap never produces a green support badge',()=>{
  const result=heuristicAssessment('Sleep improves academic performance.',source);
  assert.equal(result.method,'topic-only');
  assert.equal(statusDisplay(result).tone,'neutral');
  assert.equal(statusDisplay(result).label,'Topic match only · not assessed');
});

test('negated claim and positive claim both remain grey without on-device AI',()=>{
  const positive=heuristicAssessment('Sleep improves academic performance.',source);
  const negative=heuristicAssessment('Sleep does not improve academic performance.',source);
  assert.equal(statusDisplay(positive).tone,'neutral');
  assert.equal(statusDisplay(negative).tone,'neutral');
});

test('no abstract also remains not assessed, not yellow evidence',()=>{
  const result=heuristicAssessment('Sleep improves academic performance.',{title:'Sleep academic performance',abstract:''});
  assert.equal(statusDisplay(result).tone,'neutral');
});

test('legacy cached keyword results cannot display green',()=>{
  assert.equal(statusDisplay({method:'topic-only',status:'found'}).tone,'neutral');
  assert.equal(statusDisplay({method:'topic-only',status:'limited'}).tone,'neutral');
});

test('an on-device AI result retains the appropriate preliminary color',()=>{
  assert.equal(statusDisplay({method:'on-device-ai',status:'found'}).tone,'success');
  assert.equal(statusDisplay({method:'on-device-ai',status:'limited'}).tone,'warning');
  assert.equal(statusDisplay({method:'on-device-ai',status:'contradicts'}).tone,'danger');
});
