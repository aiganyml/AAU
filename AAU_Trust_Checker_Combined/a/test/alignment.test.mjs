// From AAU_Trust_Checker_Combined/a: node --test test/*.test.mjs
// These tests ensure Concept A follows Concept B's structural-claim and
// question-relevance selection behaviour. They do not test Chrome's DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractClaimsFromBlocks, importanceScore, selectClaimsForSearch } from '../logic.mjs';

test('structure-based extraction keeps claims but not source-chip suffixes', () => {
  const blocks=[
    'Sleep supports memory consolidation and learning in college students. NIH +1',
    'Lack of sleep reduces attention and executive function.',
    'Some observational papers report an association with better academic outcomes.'
  ];
  const claims=extractClaimsFromBlocks(blocks,20);
  assert.equal(claims.length,3);
  assert.equal(claims[0], 'Sleep supports memory consolidation and learning in college students.');
  assert.match(claims[2],/observational papers/);
});

test('extracts up to twenty claims without truncating to ten', () => {
  const blocks=Array.from({length:15},(_,i)=>'Scientific finding '+i+' discusses a measurable outcome in students.');
  assert.equal(extractClaimsFromBlocks(blocks,20).length,15);
});

test('question relevance matches the established Concept B importance rule', () => {
  const relevant=importanceScore('Sleep improves academic performance for college students.','How does sleep affect academic performance?');
  const other=importanceScore('Regular exercise helps maintain cardiovascular fitness.','How does sleep affect academic performance?');
  assert.ok(relevant.score>other.score);
  assert.ok(relevant.score<=1);
});

test('automatically researches at most eight most relevant claims', () => {
  const question='How does sleep affect academic performance?';
  const claims=[
    'Regular walking can improve cardiovascular function in older adults.',
    ...Array.from({length:8},(_,i)=>'Sleep influences academic performance in different university settings '+String.fromCharCode(65+i)+'.'),
    'Diet and exercise play a role in metabolism and weight regulation.'
  ];
  const selected=selectClaimsForSearch(claims,question,8);
  assert.equal(selected.length,8);
  assert.ok(selected.every(claim=>/sleep/i.test(claim)));
});

test('ties preserve original claim order',()=>{
  const claims=[
    'Nutrition supports general wellness and daily energy levels.',
    'Physical activity supports general wellness and daily energy levels.'
  ];
  assert.deepEqual(selectClaimsForSearch(claims,'',2),claims);
});
