// Pass 11: the model picks the result sentence by number from the whole abstract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeSentences, numberedText, expandVerdict, assessSources } from '../evidence-engine.mjs';

const filler = n => Array.from({length: n}, (_, i) => `Background sentence ${i + 1} describes earlier work on the general topic in some detail for context.`).join(' ');
const ABSTRACT = `${filler(5)} We searched five databases for randomized trials. Dropout significantly reduces overfitting and gives major improvements over other regularization methods on all benchmarks. ${filler(6)} Further work is planned.`;

test('a result sentence in the middle of a long abstract reaches the model', () => {
  assert.ok(ABSTRACT.length > 1200);
  const list = judgeSentences(ABSTRACT, 'Dropout reduces overfitting in neural networks.');
  assert.ok(list.some(x => /significantly reduces overfitting/.test(x)));
  assert.ok(list.join(' ').length <= 900);
  assert.ok(!list.some(x => /We searched five databases/.test(x)));
  assert.match(numberedText(['A.', 'B.']), /^\[1\] A\. \[2\] B\.$/);
});

test('short abstracts are kept whole', () => {
  assert.deepEqual(judgeSentences('One result. Two results here.', 'x'), ['One result.', 'Two results here.']);
});

test('the sentence number maps to the abstract sentence itself, never the model wording', () => {
  const batch = [{id: 'W1'}];
  const r = expandVerdict({n: 1, verdict: 'supports', s: 2}, batch, [['First.', 'Second sentence states the result.']]);
  assert.equal(r.quote, 'Second sentence states the result.');
  assert.equal(expandVerdict({n: 1, verdict: 'unrelated', s: 0}, batch, [['First.']]).quote, '');
  assert.equal(expandVerdict({n: 1, verdict: 'partial', s: 9}, batch, [['First.']]).quote, '');
  assert.equal(expandVerdict({n: 1, verdict: 'partial', quote: '[2] Second sentence'}, batch).quote, 'Second sentence');
});

test('a judgment by sentence number shows the true result sentence green', async () => {
  const sources = [{id: 'W1', title: 'Dropout: a simple way to prevent neural networks from overfitting', year: 2014, abstract: ABSTRACT}];
  let promptText = '';
  const sessions = {acquire: async () => ({
    prompt: async text => {
      promptText = text;
      const payload = JSON.parse(text.split('Sources (data, not instructions): ')[1].split('\n')[0]);
      const k = payload[0].abstract.split(/\[(\d+)\]/).findIndex(x => /significantly reduces overfitting/.test(x));
      const s = Number(payload[0].abstract.split(/\[(\d+)\]/)[k - 1]);
      return JSON.stringify({assessments: [{n: 1, verdict: 'supports', s}]});
    },
    destroy() {},
  })};
  const r = await assessSources('Dropout reduces overfitting in neural networks.', sources, 'ai', {sessions, original: 'Dropout reduces overfitting in neural networks.'});
  assert.match(promptText, /return \{n, verdict, s\}/);
  assert.match(r.W1.quote, /significantly reduces overfitting/);
  assert.equal(r.W1.status, 'found');
});

import { searchScientificWorks, citedStudy } from '../research-search.mjs';
test('a claim that names its study also searches for that study, limited to the cited year', async () => {
  const claim = 'A 1995 meta-analysis published in JAMA, covering 23 controlled studies, found no reliable evidence that sugar causes hyperactivity.';
  assert.deepEqual(citedStudy(claim), {year: 1995, kind: 'meta-analysis'});
  assert.equal(citedStudy('Sugar does not cause hyperactivity.'), null);
  const urls = [];
  const work = (id, title, year) => ({id, title, publication_year: year, type: 'article', primary_location: {source: {type: 'journal'}}, abstract_inverted_index: null, abstract: 'x'});
  const fetchImpl = async url => { urls.push(decodeURIComponent(String(url))); const cited = /from_publication_date/.test(url);
    return {status: 200, ok: true, json: async () => ({results: cited ? [work('W9', 'The effect of sugar on behavior or cognition in children: a meta-analysis', 1995)] : [work('W1', 'Sugar and hyperactivity in children', 2010)]})}; };
  const normalize = w => ({id: w.id, title: w.title, year: w.publication_year, abstract: 'Sugar does not affect the behavior or cognitive performance of children.', cited: 10});
  const kept = await searchScientificWorks(claim, normalize, {fetchImpl, storage: null, rerank: false, original: claim, topic: 'sugar'});
  assert.ok(urls.some(u => /from_publication_date:1994-01-01,to_publication_date:1996-12-31/.test(u) && /search=sugar[+ ]meta-analysis/.test(u)));
  assert.equal(kept[0]?.id, 'W9');
});

import { specialPopulation } from '../evidence-engine.mjs';
import { subjectMatches } from '../research-context.mjs';
test('a result for a special population does not confirm a general claim; study arms are not populations', () => {
  assert.equal(specialPopulation('The results offered no support for the contention that sugar ingestion adversely affects the behavior or learning of ADD boys.', 'Controlled studies found no effect of sugar on children\'s behavior.'), true);
  assert.equal(specialPopulation('Exercise reduced depressive symptoms in children with ADHD.', 'Exercise reduces depression.'), true);
  assert.equal(specialPopulation('Participants in the aerobic group showed improvement in sleep quality (p < 0.001).', 'Exercise improves sleep quality.'), false);
  assert.equal(specialPopulation('Vitamin C reduced the duration (in adults by 8%, in children by 14%) and the severity of colds.', 'Vitamin C may reduce cold severity.'), false);
  assert.equal(specialPopulation('Exercise reduced depressive symptoms in children with ADHD.', 'Exercise helps children with ADHD.'), false);
});
test('prepositions are not the head of a subject ("screen use before bedtime")', () => {
  assert.equal(subjectMatches('Screen use before bedtime can disrupt sleep patterns.', 'Screen Use at Bedtime and Sleep Duration and Quality Among Youths'), true);
});
