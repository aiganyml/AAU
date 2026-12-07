// Pass-8 green audit: the on-device model answers "supports" for nearly every
// paper, so the validator must establish that the quoted sentence itself states
// the claim's finding. Real TRAIN abstracts (pass-7 dump); the model is assumed
// to say "supports" with the given sentence (worst case).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateAssessment, greenBlock, citedYear} from '../evidence-engine.mjs';
import {researchClaim} from '../research-context.mjs';
import {primaryOutcome, clausesCovered} from '../evidence-outcomes.mjs';
import {abbreviations} from '../text-norm.mjs';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/pass8-train.json', import.meta.url)));
function judge(name, quote, {claim = null} = {}) {
  const x = F[name];
  const original = claim || x.claim;
  const resolved = researchClaim(original, claim ? [claim] : x.claims, x.question, '');
  return validateAssessment(resolved, {id: 'x', title: x.title, abstract: x.abstract, year: x.year},
    {id: 'x', status: 'supports', quote, sameRelationship: true, entireClaim: true, explicitOpposition: false}, {original});
}
const notGreen = (name, quote, why, opts) => test(`not green (${why}): ${quote.slice(0, 60)}`, () => {
  const v = judge(name, quote, opts);
  assert.notEqual(v.status, 'found');
  assert.equal(v.greenBlocked, why);
});
const green = (name, quote, opts) => test(`green: ${quote.slice(0, 60)}`, () => {
  const v = judge(name, quote, opts);
  assert.equal(v.status, 'found', v.greenBlocked || v.reason);
});

// Failure modes seen in the worst-case replay of the train set.
notGreen('avocadoBP', 'The aim of this study was to determine the reduction in blood pressure before and after consuming avocado juice in pregnant women.', 'aim');
notGreen('exerciseStudents', 'Mental health and well-being were assessed using standardized self-report measures of depression, anxiety, positive and negative affect, perceived stress and coping strategies, body dissatisfaction, and quality of life.', 'method');
notGreen('avocadoBP', 'The potassium in avocado is very high so it can stabilize blood pressure, especially preventing high blood pressure attacks which can be minimized.', 'introduction');
notGreen('avocadoCVD', 'Background Epidemiologic studies on the relationship between avocado intake and long-term cardiovascular disease (CVD) risk are lacking.', 'background-section');
notGreen('avocadoCVDmeta', 'High cholesterol levels are a significant risk factor for heart disease, the leading cause of death worldwide.', 'introduction');
notGreen('coffeeJazan', 'However, males had better sleep quality (β = -4.17, p < 0.001).', 'subject-not-in-quote');
notGreen('dropoutSrivastava', 'We show that dropout improves the performance of neural networks on supervised learning tasks in vision, speech recognition, document classification and computational biology, obtaining state-of-the-art results on many benchmark data sets.', 'main-outcome-not-in-quote');
notGreen('screenTrends', 'PURPOSE: This study examined time trends in significant child and adolescent psychological symptoms and explored the association of frequent and problematic social media use with these symptoms.', 'method');
notGreen('screenTrends', 'RESULTS: Prevalence of more severe psychological symptoms increased from 6.7% in 2001-2002 to 10.4% in the 2017-2018 survey waves.', 'claim-not-in-quote');
notGreen('screenReview', 'CONCLUSION: Excessive screen time in adolescents seems associated with mental health problems.', 'hedged');
notGreen('vaccinesThimerosal', 'The risk of autism and other autistic-spectrum disorders did not differ significantly between children vaccinated with thimerosal-containing vaccine and children vaccinated with thimerosal-free vaccine (RR, 0.85 [95% confidence interval [CI], 0.60-1.20] for autism; RR, 1.12 [95% CI, 0.88-1.43] for other autistic-spectrum disorders).', 'compares-variants', {claim: 'Vaccines do not cause autism.'});
notGreen('vaccinesMMRupdate2004', 'The vaccine also has not been found to be associated with a unique syndrome of developmental regression and gastrointestinal disorders.', 'claim-not-in-quote');
notGreen('vaccinesMMRreview2019', 'Several epidemiologic studies have not found an association between MMR vaccination and autism, including a study that found that MMR vaccine was not associated with an increased risk of autism even among high-risk children whose older siblings had autism.', 'cited-study-not-this-paper');

test('a contrastive claim needs both clauses in the quote', () => {
  const claim = 'Research suggests an association between excessive screen time and poorer mental health, but it does not consistently establish direct causation.';
  assert.equal(clausesCovered(claim, 'Excessive screen time in adolescents is associated with mental health problems.'), false);
  assert.equal(clausesCovered(claim, 'Screen time is associated with poorer mental health, but causation is not established.'), true);
});

// True greens that must survive the stricter gate.
green('avocadoLDLjuice', 'Result: There was a statistically significant decrease in LDL cholesterol levels after giving avocado juice for 14 days with p 0.003 Conclusion: Avocado juice has a good effect that can decreased LDL cholesterol level and has a protective effect on the risk of atherosclerosis');
green('avocadoCVD', 'After adjusting for lifestyle and other dietary factors, compared with nonconsumers, those with analysis-specific higher avocado intake (≥2 servings/week) had a 16% lower risk of CVD (pooled hazard ratio, 0.84; 95% CI, 0.75-0.95) and a 21% lower risk of coronary heart disease (pooled hazard ratio, 0.79; 95% CI, 0.68-0.91).');
green('dropoutSrivastava', 'This significantly reduces overfitting and gives major improvements over other regularization methods.');
green('exerciseAerobicSleep', 'RESULTS: After four and 8 weeks of the intervention, participants in the aerobic group showed improvement in the score of sleep quality (p < 0.001 and p < 0.0001, respectively) and its components (except for sleep duration after 4 weeks intervention).', {claim: 'Regular exercise promotes better sleep quality.'});
green('sugarAspartame', "Double-blind crossover challenges with aspartame, saccharin, sucrose, and glucose produced no significant effect on aggression or observers' ratings of behavior.");
// Pass-9 review: this 2019 REVIEW summarises other studies (the sibling study is US data); it is not the cited 2019 Danish study.
notGreen('vaccinesMMRreview2019c2', 'Several epidemiologic studies have not found an association between MMR vaccination and autism, including a study that found that MMR vaccine was not associated with an increased risk of autism even among high-risk children whose older siblings had autism.', 'reports-other-studies');

test('helpers: main outcome skips verbs and relation nouns; in-word abbreviations; cited year', () => {
  assert.deepEqual(primaryOutcome('dropout helps prevent overfitting in neural networks.'), ['overfit']);
  assert.deepEqual(primaryOutcome('Regular exercise releases endorphins and supports brain chemicals involved in mood regulation.'), ['endorphin']);
  assert.deepEqual(primaryOutcome("no significant effect of sugar consumption on children's behavior, attention, or activity levels."), ['behavior']);
  assert.equal(abbreviations('long-term cardiovascular disease (CVD) risk').get('cvd'), 'cardiovascular disease');
  assert.equal(citedYear('2026 US study: Research involving more than 2.5 million children found no increased autism risk.'), 2026);
  assert.equal(citedYear('A 1995 meta-analysis published in JAMA found no reliable evidence.'), 1995);
  assert.equal(citedYear('Regular exercise reduces depression.'), null);
  assert.equal(greenBlock('Regular exercise reduces depression.', {title: 'Exercise and depression', abstract: ''}, 'Exercise reduced depressive symptoms (SMD -0.6, 95% CI -0.8 to -0.4).'), '');
});
