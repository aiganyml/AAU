// Pass-9 train review: worst-case replay of the aauPass9 train data (model says
// "supports" with any abstract sentence) found latent false greens and false
// "different finding" labels, plus outcome words lost to stem collisions.
// Real TRAIN abstracts (test/fixtures/pass9-train.json); no topic word lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateAssessment, rescueAssessment, statusDisplay} from '../evidence-engine.mjs';
import {researchClaim} from '../research-context.mjs';
import {outcomeWords, quoteAnchors} from '../evidence-outcomes.mjs';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/pass9-train.json', import.meta.url)));
const src = x => ({id: 'x', title: x.title, abstract: x.abstract, year: x.year});
const item = quote => ({id: 'x', status: 'supports', quote, sameRelationship: true, entireClaim: true, explicitOpposition: false});
function judge(name, quote) {
  const x = F[name];
  const resolved = researchClaim(x.claim, x.claims, x.question, '');
  return validateAssessment(resolved, src(x), item(quote), {original: x.claim});
}
const label = v => statusDisplay(v).label;
const notGreen = (name, quote, why) => test(`not green (${why}): ${quote.slice(0, 60)}`, () => {
  const v = judge(name, quote); assert.notEqual(v.status, 'found'); if (why) assert.equal(v.greenBlocked, why);
});
const green = (name, quote) => test(`green: ${quote.slice(0, 60)}`, () => {
  const v = judge(name, quote); assert.equal(v.status, 'found', v.greenBlocked || v.reason);
});
const notDiffers = (name, quote) => test(`not "different finding": ${quote.slice(0, 60)}`, () => {
  const v = judge(name, quote); assert.ok(!v.differs && v.status !== 'contradicts', label(v));
});
const differs = (name, quote) => test(`different finding: ${quote.slice(0, 60)}`, () => {
  assert.equal(label(judge(name, quote)), 'Reports a different finding');
});
const grey = (name, quote) => test(`grey (not a finding): ${quote.slice(0, 60)}`, () => {
  assert.equal(label(judge(name, quote)), 'Related paper · no finding on this claim');
});

// Latent false greens in the working copy (worst-case replay of pass-9 train abstracts).
notGreen('exerciseMolecular', "Understanding the molecular pathways and neural mechanisms involved in exercise's antidepressant effect opens new avenues for developing novel therapies for managing depression.", 'implication');
notGreen('dropoutEarly', 'Our findings lead us to a solution for improving performance in underfitting models - early dropout: dropout is applied only during the initial phases of training, and turned off afterwards.', 'implication');
notGreen('sugarWolraich1991', 'Although the children with attention deficit disorder with hyperactivity were significantly more aggressive than the control subjects, there were no significant effects of sugar or either placebo on the aggressive behavior of either group.', 'main-outcome-not-in-quote');
notGreen('sugarWolraich1991', 'However, inattention, as measured by a continuous performance task, increased only in the attention deficit disorder with hyperactivity group following sugar, but not saccharin or aspartame.');
notGreen('vaccinesMMRreview2019', 'Several epidemiologic studies have not found an association between MMR vaccination and autism, including a study that found that MMR vaccine was not associated with an increased risk of autism even among high-risk children whose older siblings had autism.', 'reports-other-studies');
test('polarity: a negation attached to a comparator is not a null finding', () => {
  const x = F.sugarWolraich1991;
  const v = validateAssessment('sugar does not make children aggressive.', src(x), item('However, aggression increased only after sugar, but not saccharin or aspartame.'), {original: 'sugar does not make children aggressive.'});
  assert.notEqual(v.status, 'found');
});
test('dose: a claim about high rates needs the rate in the quote', () => {
  const x = F.dropoutEarly;
  const v = validateAssessment('However, excessively high dropout rates can cause underfitting.', src(x), item('Dropout can cause underfitting when it is applied throughout training.'), {original: x.claim});
  assert.notEqual(v.status, 'found');
});

// False "Reports a different finding" (observed: vaccines c2; latent: vitamin C, background sentences).
notDiffers('vitCcochraneC1', 'In adults the duration of colds was reduced by 8% (3% to 12%) and in children by 14% (7% to 21%).');
notDiffers('vitCcochraneC1', 'The severity of colds was also reduced by regular vitamin C administration.');
notDiffers('vitCcochraneC2', 'In adults the duration of colds was reduced by 8% (3% to 12%) and in children by 14% (7% to 21%).');
notDiffers('vaccinesGeierC2', 'In phase II, it was observed that cases diagnosed with an ASD were significantly more likely than controls to receive increased organic-Hg from Thimerosal-containing hepatitis B vaccine administered within the first, second, and sixth month of life.');
notDiffers('vaccinesASDreview', 'Is the high rate of autism now due to increased diagnosis and reporting, changing autism definitions, or a rise in the number of people with ASD?');
notDiffers('vaccinesASDreview', 'People started to blame vaccines as a cause of the increased number of people with ASD.');
notDiffers('sugarADHDreview', 'Attention-deficit/hyperactivity disorder (ADHD) affects nearly 10% of children in the United States, and the prevalence of this disorder has increased significantly throughout the past decade.');
// True different findings stay.
differs('vitCkorea', 'The vitamin C group had a 0.80-fold lower risk of getting a common cold than did the placebo group.');
differs('vaccinesGeierC1', 'In phase II, it was observed that cases diagnosed with an ASD were significantly more likely than controls to receive increased organic-Hg from Thimerosal-containing hepatitis B vaccine administered within the first, second, and sixth month of life.');

// True greens that must survive (and one gained by the stem fix).
green('vitCselfCare', 'Regarding vitamin C, regular supplementation (1 to 2 g/day) has shown that vitamin C reduces the duration (in adults by 8%, in children by 14%) and the severity of CC.');
green('dropoutSrivastava', 'This significantly reduces overfitting and gives major improvements over other regularization methods.');
green('avocadoCVD', 'Conclusions Higher avocado intake was associated with lower risk of CVD and coronary heart disease in 2 large prospective cohorts of US men and women.');
green('dropoutTradeoff', 'Our contribution highlights the trade-off in choosing an optimal dropout rate since high or low rates can lead to underfitting or insufficient regularization.');
test('no clear effect: Jazan coffee survey', () => {
  assert.equal(label(judge('coffeeJazan', 'No significant association was found between coffee intake and sleep quality (daily drinker: β = 1.66, p = 0.415; regular drinker: β = 2.72, p = 0.151).')), 'Reports no clear effect');
});

// A yellow needs a finding: background and method sentences are grey.
grey('screenReview', 'BACKGROUND: Adolescents have extensive use of screens and, they have common complains related to mental health.');
grey('dropoutStudents', 'To address this issue and achieve a balance between overfitting, data size, and model complexity, the predictive models were evaluated with L1 (Lasso) and L2 (Ridge) regularization terms.');

// Stem collisions: "several" -> "sever" hid "severity"; "healthy" -> "health".
test('descriptive adjectives are dropped before stemming', () => {
  assert.ok(outcomeWords('symptom severity').includes(outcomeWords('severity')[0]));
  assert.deepEqual(outcomeWords('several healthy highly'), []);
  assert.ok(quoteAnchors('Regular vitamin C supplementation may modestly reduce symptom severity.').length > 0);
});

// Sentence rescue: the model quoted a method sentence or drifted; a result
// sentence of the same abstract that passes the full gate is shown instead.
test('rescue: a result sentence the model skipped', () => {
  const x = F.dropoutSrivastava, R = researchClaim(x.claim, x.claims, x.question, '');
  const it = item('During training, dropout samples from an exponential number of different “thinned ” networks.');
  const v = rescueAssessment(R, src(x), validateAssessment(R, src(x), it, {original: x.claim}), it, {original: x.claim});
  assert.equal(v.status, 'found'); assert.equal(v.quoteBy, 'rules');
});
test('rescue: a drifted quote of a null result becomes "no clear effect"', () => {
  const x = F.coffeeJazan, R = researchClaim(x.claim, x.claims, x.question, '');
  const it = item('However, no significant relationship observed between coffee intake and sleep quality.');
  const v = rescueAssessment(R, src(x), validateAssessment(R, src(x), it, {original: x.claim}), it, {original: x.claim});
  assert.equal(label(v), 'Reports no clear effect');
});
test('rescue: never for a special population, never against the model', () => {
  const x = F.avocadoJuiceBP, R = researchClaim(x.claim, x.claims, x.question, '');
  const it = item('The aim of this study was to determine the reduction in blood pressure before and after consuming avocado juice in pregnant women.');
  assert.notEqual(rescueAssessment(R, src(x), validateAssessment(R, src(x), it, {original: x.claim}), it, {original: x.claim}).status, 'found');
  const y = F.dropoutSrivastava, R2 = researchClaim(y.claim, y.claims, y.question, '');
  const un = {...item(''), status: 'irrelevant', sameRelationship: false};
  const base = validateAssessment(R2, src(y), un, {original: y.claim});
  assert.equal(rescueAssessment(R2, src(y), base, un, {original: y.claim}).status, base.status);
});

// A generic-measure claim ("It may modestly reduce symptom severity") takes its
// condition from the question: a COVID-19 severity paper is not evidence for colds.
test('question context: generic outcome needs the question\'s condition', () => {
  const claim = 'Regular vitamin C supplementation may modestly reduce symptom severity.';
  const covid = {id: 'c', title: 'The Role of Vitamin C Supplementation in Preventing Severity of COVID-19', abstract: 'Background sentence about the pandemic and hospital care in many countries. We randomised 200 adults with COVID-19 to vitamin C or placebo. Vitamin C supplementation significantly reduced symptom severity (p < 0.01) compared with placebo in this trial.'};
  const q = 'Vitamin C supplementation significantly reduced symptom severity (p < 0.01) compared with placebo in this trial.';
  const ctx = 'Does vitamin C prevent the common cold?';
  const v = validateAssessment(claim, covid, item(q), {original: 'Severity: It may modestly reduce symptom severity.', context: ctx});
  assert.equal(label(v), 'Related paper · no finding on this claim');
  const cold = {...covid, title: 'Vitamin C supplementation and the common cold: a randomised trial'};
  assert.equal(validateAssessment(claim, cold, item(q), {original: 'Severity: It may modestly reduce symptom severity.', context: ctx}).status, 'found');
});
