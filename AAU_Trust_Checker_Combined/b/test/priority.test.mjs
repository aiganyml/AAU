// Run: node --test ./test/priority.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evidenceStatus, importanceScore, rankClaims, tierCounts, citationWarnings } from '../priority.mjs';
import { statusDisplay, heuristicAssessment } from '../evidence-engine.mjs';

import { storageKeyForChat as storageKeyA } from '../../a/logic.mjs';
import { storageKeyForChat as storageKeyB } from '../logic.mjs';

const src = (id, abstract = 'An abstract about the topic.') => ({ id, title: 'Paper ' + id, abstract });
const ev = (status, method = 'on-device-ai', reason = '') => ({ status, method, reason });

// D4: B must label evidence exactly like Concept A. Load A's claimStatus() from A's own file.
function conceptAClaimStatus() {
  const code = readFileSync(new URL('../../a/app.mjs', import.meta.url), 'utf8');
  const body = code.slice(code.indexOf('function claimStatus'), code.indexOf('function render'));
  return new Function('statusDisplay', 'sourceList', 'evaluation', body + 'return claimStatus;');
}
test('evidence labels match Concept A whenever on-device AI assessed the sources', () => {
  const cases = [
    undefined, [],
    [[src('1'), ev('found')]],
    [[src('1'), ev('limited')], [src('2'), ev('limited')]],
    [[src('1'), ev('found')], [src('2'), ev('limited')]],
    [[src('1'), ev('found')], [src('2'), ev('contradicts')]],
  ];
  for (const c of cases) {
    const sources = c === undefined ? undefined : c.map(([s]) => s);
    const evals = (c || []).map(([, e]) => e);
    const aStatus = conceptAClaimStatus()(statusDisplay, () => sources,
      (_, s) => evals[sources.indexOf(s)])('claim');
    const bStatus = evidenceStatus(sources, evals);
    assert.equal(bStatus.label, aStatus.label);
    assert.equal(bStatus.tone, aStatus.tone);
  }
});

test('claims matching the question are more important', () => {
  const q = 'How does sleep affect health and academic performance?';
  const grades = importanceScore('Consistent, high-quality sleep can improve learning and academic performance.', q);
  const immune = importanceScore('Sleep also plays an important role in immune function.', q);
  assert.ok(grades.score > immune.score);
  assert.ok(immune.score >= 0.5);
});

test('importance falls back to 0.5 when the question is unknown', () => {
  assert.equal(importanceScore('Exercise strengthens the heart.', '').score, 0.5);
});

test('contradiction is always check first; unsearched claims are pending', () => {
  const sources = { a: [src('1')], b: undefined };
  const ranked = rankClaims({
    claims: ['Claim a about something important.', 'Claim b about something else.'],
    question: '', getSources: c => sources[c[6]], getEvaluation: () => ev('contradicts'),
  });
  assert.equal(ranked[0].tier, 'check-first');
  assert.equal(ranked[1].tier, 'pending');
});

test('one validated supporting paper puts the claim in Source found (D7, revised Dec 2026)', () => {
  const ranked = rankClaims({
    claims: ['Mixed evidence claim that is quite long.'], question: '',
    getSources: () => [src('1'), src('2')],
    getEvaluation: (_, s) => s.id === '1' ? ev('found') : ev('limited'),
  });
  assert.equal(ranked[0].tier, 'source-found');
  const contradicted = rankClaims({
    claims: ['Mixed evidence claim that is quite long.'], question: '',
    getSources: () => [src('1'), src('2')],
    getEvaluation: (_, s) => s.id === '1' ? ev('found') : ev('contradicts'),
  });
  assert.equal(contradicted[0].tier, 'check-first');
});

test('well-supported claim with AI agreement lands in Source found', () => {
  const ranked = rankClaims({
    claims: ['Physical activity is associated with heart health in adults.'], question: '',
    getSources: () => [src('1', 'A randomized controlled trial of exercise.')],
    getEvaluation: () => ev('found','on-device-ai','The same outcome was reported.'), aiRan: true,
  });
  assert.equal(ranked[0].tier, 'source-found');
  assert.equal(ranked[0].estimateLabel, 'AI estimate');
});

test('association words alone cannot manufacture a causal-gap warning', () => {
  const ranked = rankClaims({
    claims: ['Consistent, high-quality sleep can improve learning and academic performance.'],
    question: 'How does sleep affect health and academic performance?',
    getSources: () => [src('1', 'Sleep quality was associated with better grades in an observational study.')],
    getEvaluation: () => ev('found'),
  });
  assert.ok(!ranked[0].signals.estimate.some(t => /cause/.test(t)));
  assert.equal(ranked[0].tier, 'source-found'); // No invented mismatch over the shared evidence.
});

test('ranking puts check first above consider above source found', () => {
  const data = {
    'Claim one is well supported by research.': ev('found'),
    'Claim two has only limited evidence available.': ev('limited'),
    'Claim three is contradicted by a study.': ev('contradicts'),
  };
  const ranked = rankClaims({
    claims: Object.keys(data), question: '',
    getSources: () => [src('1', 'A randomized trial.')], getEvaluation: c => data[c], aiRan: true,
  });
  assert.deepEqual(ranked.map(r => r.tier), ['check-first', 'consider', 'source-found']);
  assert.deepEqual(tierCounts(ranked), { 'check-first': 1, consider: 1, 'source-found': 1, pending: 0 });
});

test('citation warnings report retractions and unmatched citations', () => {
  const out = citationWarnings({ a: { status: 'retracted' }, b: { status: 'unchecked' }, c: { status: 'found' } });
  assert.equal(out.length, 2);
  assert.equal(out[0].tone, 'danger');
});

test('without on-device AI, a keyword match is grey "Topic match only", never green (D20)', () => {
  const topic = { status: 'found', method: 'topic-only', reason: '' };
  assert.equal(statusDisplay(topic).tone, 'neutral');
  const status = evidenceStatus([src('1'), src('2')], [topic, topic]);
  assert.equal(status.label, 'Topic match only · not assessed');
  const ranked = rankClaims({
    claims: ['Sleep makes grades better for many students.'], question: '',
    getSources: () => [src('1'), src('2')], getEvaluation: () => topic,
  });
  assert.equal(ranked[0].tier, 'consider');
  assert.equal(ranked[0].estimateLabel, 'Automatic estimate');
});

test('opposite findings with the same words are not both green without AI', () => {
  const claim = 'Sleep makes grades better for students.';
  const papers = [src('1', 'Sleep makes grades better for students in this study.'),
                  src('2', 'Sleep does not make grades better for students in this study.')];
  const evals = papers.map(p => heuristicAssessment(claim, p));
  assert.ok(evals.every(e => statusDisplay(e).tone !== 'success'));
});

// D24: Anika's real ChatGPT sleep answer (2026-11-12), as the page reader splits it into blocks.
import { extractClaimsFromBlocks } from '../logic.mjs';
test('real ChatGPT answer: headings and source chips never become claims', () => {
  const blocks = [
    'Sleep plays a crucial role in both physical and mental health and academic performance. It is not simply a period of rest; during sleep, the brain processes information, strengthens memories, and the body repairs itself.',
    'Brain health: Sleep supports memory, concentration, decision-making, and emotional regulation.',
    'Mental health: Adequate sleep helps reduce stress and regulate mood. Chronic sleep deprivation is associated with a higher risk of anxiety and depression.',
    'Immune system: Sleep supports immune function, helping the body fight infections and recover from illness.',
    'Physical recovery: During sleep, the body repairs tissues and supports cellular recovery. NHLBI, NIH +1',
    'Memory: Consolidates newly learned information into long-term memory.',
  ];
  const claims = extractClaimsFromBlocks(blocks);
  assert.ok(claims.length >= 7);
  assert.ok(!claims.some(c => /^\d\.\s|How sleep affects|What scientific research says/.test(c)));
  assert.ok(claims.includes('Physical recovery: During sleep, the body repairs tissues and supports cellular recovery.'));
  assert.ok(claims.includes('Chronic sleep deprivation is associated with a higher risk of anxiety and depression.'));
  assert.ok(claims.length <= 10);
});

test('assessed and unassessed sources get the same claim label in both concepts', () => {
  const sources=[src('1'),src('2')];
  const evaluations=[ev('limited'),ev('found','topic-only')];
  const a=conceptAClaimStatus()(statusDisplay,()=>sources,(_,source)=>evaluations[sources.indexOf(source)])('claim');
  const b=evidenceStatus(sources,evaluations);
  assert.equal(b.label,'Partially assessed');
  assert.equal(b.label,a.label);
  assert.equal(b.tone,a.tone);
  const ranked=rankClaims({claims:['This paper compares exercise and physical fitness in adults.'],
    question:'',getSources:()=>sources,getEvaluation:(_,source)=>evaluations[sources.indexOf(source)]});
  assert.notEqual(ranked[0].tier,'source-found');
});
test('A and B read exactly the same cache for the same ChatGPT answer',()=>{
  const url='https://chatgpt.com/c/test-123';
  const answer='Sleep is associated with memory consolidation.';
  assert.equal(storageKeyA(url,answer),storageKeyB(url,answer));
  assert.notEqual(storageKeyA(url,answer),storageKeyB(url,'Another answer in the same chat.'));
});

