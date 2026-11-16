// Run: node --test ./test/claims.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractClaims } from '../logic.mjs';

test('two bullet claims remain exactly two claims despite et al. and DOI', () => {
  const answer = [
    'In The State of OA (2018), Piwowar et al. used the oaDOI database to estimate open-access rates. DOI 10.7717/peerj.4375.',
    '• At least 28% of scholarly articles were openly accessible, equivalent to about 19 million articles.',
    '• Open-access articles received 18% more citations than the overall average after accounting for age and discipline.'
  ].join('\n');
  const claims=extractClaims(answer);
  assert.equal(claims.length,2);
  assert.match(claims[0],/28%/);
  assert.match(claims[1],/18%/);
});

test('six bulleted factual statements produce six cards', () => {
  const answer='Key benefits:\n' +
  Array.from({length:6},(_,i)=>'• Exercise benefit '+(i+1)+' can improve a separate aspect of overall physical fitness.').join('\n');
  assert.equal(extractClaims(answer).length,6);
});

test('et al. does not create a short fragment in a prose answer', () => {
  const answer='Piwowar et al. studied the prevalence of open access articles in 2018. Their study estimated how much research is openly available.';
  const claims=extractClaims(answer);
  assert.equal(claims.length,2);
  assert.equal(claims[0].startsWith('Piwowar et al. studied'),true);
});

test('DOI-only line is not a factual claim', () => {
  assert.deepEqual(extractClaims(
    'DOI 10.7717/peerj.4375.\nRegular exercise improves cardiovascular fitness for many adults.'
  ),['Regular exercise improves cardiovascular fitness for many adults.']);
});
