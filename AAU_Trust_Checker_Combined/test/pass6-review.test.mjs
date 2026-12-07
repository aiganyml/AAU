// Pass-6 review fixes and the domain-general matching that replaced topic word lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssessment, statusDisplay } from '../evidence-engine.mjs';
import { researchClaim, questionTopic, setTopicAliases, subjectMatches, conceptWords } from '../research-context.mjs';
import { passesGate, ruleSearch } from '../research-search.mjs';
import { rootOf, abbreviations, normalizedText, usSpelling } from '../text-norm.mjs';
import { validateAliases, PLAN_SCHEMA, planPrompt } from '../ai-planner.mjs';

const PAD = ' Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors.';
const ai = (quote, status = 'supports', extra = {}) => ({id: 'x', status, quote, sameRelationship: true, entireClaim: status === 'supports', explicitOpposition: false, ...extra});

test('general morphology: one root for derived forms, no topic synonyms', () => {
  for (const [a, b] of [['autism', 'autistic'], ['vaccination', 'vaccines'], ['anxiety', 'anxious'], ['hyperactive', 'hyperactivity'],
    ['depressive', 'depression'], ['metabolic', 'metabolism'], ['taxation', 'taxes'], ['inflammation', 'inflammatory'], ['cases', 'case']])
    assert.equal(rootOf(a), rootOf(b), `${a}/${b}`);
  assert.notEqual(rootOf('caffeine'), rootOf('coffee'));
  assert.equal(usSpelling('behaviour fibre randomised'), 'behavior fiber randomized');
  assert.equal(usSpelling('exercise promise your'), 'exercise promise your');
});

test('abbreviations are taken only from the same text, with exact initials', () => {
  assert.equal(abbreviations('intermittent energy restriction (IER) vs CER').get('ier'), 'intermittent energy restriction');
  assert.equal(abbreviations('attention-deficit/hyperactivity disorder (ADHD)').get('adhd'), 'attention deficit hyperactivity disorder');
  assert.equal(abbreviations('Avocado lowers bad cholesterol (LDL).').size, 0);
  assert.match(normalizedText('Sugar and ADHD in children with attention-deficit/hyperactivity disorder (ADHD)'), /hyperactivity/);
});

test('no topic synonyms in code; the planner no longer supplies them (pass 7: it named outcomes)', () => {
  assert.doesNotMatch(planPrompt('Is screen time bad for teens?', ['a', 'b']), /other names/i);
  assert.equal(PLAN_SCHEMA.properties.aliases, undefined);
  assert.deepEqual(validateAliases({aliases: ['social media', 'Smartphone use', 'health', 'screen time', 'x', 'a very long list of many words']}, 'screen time'), ['social media', 'smartphone use']);
  assert.equal(subjectMatches('Social media use harms sleep in teenagers.', 'Effects of screen time on sleep'), false);
  setTopicAliases(['caffeine'], 'coffee');
  assert.ok(conceptWords('Caffeinated drinks').includes(rootOf('coffee')));
  assert.equal(subjectMatches('Caffeine keeps your brain alert.', 'Coffee and alertness in adults'), true);
  setTopicAliases([]);
  assert.equal(subjectMatches('Caffeine keeps your brain alert.', 'Coffee and alertness in adults'), false);
});

test('M1: "X does not…, but Y" — a quote must agree with every clause it names', () => {
  const c = 'Vitamin C does not reliably prevent the common cold in most people, but taking it regularly may slightly reduce the duration and severity of cold symptoms.';
  const q = 'We concluded vitamin C has minimal or no impact on the duration of common cold or in the number of days at home or out of work.';
  const v = validateAssessment(c, {id: 'x', title: 'What are the effects of vitamin C on the duration and severity of the common cold?', abstract: `Adults with a cold were studied in systematic reviews. ${q}${PAD}`}, ai(q));
  assert.notEqual(v.status, 'found');
});

test('M2: a trial protocol is never evidence', () => {
  const c = 'Excessive screen use may reduce meaningful face-to-face interactions in children.';
  const q = 'The intervention aims to promote face-to-face peer interaction and reduce recreational screen media use among children.';
  const v = validateAssessment(c, {id: 'x', title: 'Screen-Free Time With Friends: protocol for a cluster randomized controlled trial', abstract: `Children's leisure time has changed. ${q} Results will be published in peer-reviewed journals.${PAD}`}, ai(q));
  assert.equal(statusDisplay(v).label, 'Related paper · no finding on this claim');
});

test('M3: "no significant effect on sleep duration" is not "no clear effect" for a sleep-quality claim', () => {
  const c = 'Regular exercise promotes better sleep quality, which supports mental health.';
  const q = 'Four-week aerobic exercise with mild intensity had no significant effect on sleep duration.';
  const v = validateAssessment(c, {id: 'x', title: 'The effect of regular aerobic exercise on sleep quality and fatigue among female students', abstract: `Sleep quality improved significantly (p < 0.001). ${q}${PAD}`}, ai(q, 'contradicts', {explicitOpposition: true, entireClaim: false}));
  assert.notEqual(statusDisplay(v).label, 'Reports no clear effect');
});

test('M4: background phrasing and sample counts are not findings', () => {
  const c = 'Excessive screen time is linked to poorer mental health in young people.';
  const q = 'An increase in time spent on screen-based technologies has been suggested to underlie poorer mental health in young people.';
  const v = validateAssessment(c, {id: 'x', title: 'The relationship between screen time and mental health in young people', abstract: `${q} We reviewed 40 studies.${PAD}`}, ai(q));
  assert.notEqual(v.status, 'found');
  const c2 = 'Regular vitamin C supplementation does not significantly reduce the likelihood of catching a cold.';
  const q2 = 'A total of 1444 participants were included in our study. Of these participants, 695 received vitamin C (6000 mg/day).';
  const v2 = validateAssessment(c2, {id: 'y', title: 'Vitamin C supplementation reduces the odds of developing a common cold', abstract: `Soldiers were randomised. ${q2}${PAD}`}, ai(q2, 'partial'));
  assert.equal(statusDisplay(v2).label, 'Related paper · no finding on this claim');
});

test('m2: a news teaser (very short record) is never green', () => {
  const c = 'vaccines do not cause autism.';
  const q = "Researchers long ago rejected the theory that vaccines cause autism, yet many parents don't believe them.";
  assert.notEqual(validateAssessment(c, {id: 'x', title: 'A Broken Trust: Lessons from the Vaccine–Autism Wars', abstract: `${q} Why?`}, ai(q)).status, 'found');
});

test('B2: generic outcome words do not let other-field papers in, but real ones stay', () => {
  const q = 'Does vitamin C prevent the common cold?', topic = questionTopic(q);
  const r = researchClaim('Regular vitamin C supplementation may modestly reduce symptom severity.', [], q, '');
  const covid = {title: 'The Role of Vitamin C Supplementation in Preventing Severity Progression of COVID-19', abstract: 'Vitamin C supplementation dosages and disease severity progression among mild and moderate COVID-19 patients; symptom severity was recorded.'};
  assert.equal(passesGate(r, ruleSearch(r), covid, {topic, context: q}), false);
  const aq = 'Is eating avocado good for heart health?', at = questionTopic(aq);
  const ar = researchClaim('Lowers bad cholesterol (LDL): Rich in monounsaturated fats.', [], aq, '');
  const ldl = {title: 'Effect of Avocados to LDL Cholesterol as a Preventive Risk of Atherosclerosis', abstract: 'Avocado juice for 14 days decreased LDL cholesterol (p 0.003) in adults; cardiovascular disease risk factors were measured.'};
  assert.equal(passesGate(ar, ruleSearch(ar), ldl, {topic: at, context: aq}), true);
});

test('pass 7: a manner adverb is not an outcome ("modestly reduce severity" vs "modestly shortens the duration")', () => {
  const c = 'Vitamin C may modestly reduce symptom severity.';
  const q = 'Results: Regular vitamin C supplementation modestly shortens the duration of colds by about 8% in adults and 14% in children.';
  const v = validateAssessment(c, {id: 'x', title: 'The vitamin C and the common cold: a narrative review', abstract: `Background: colds are common. ${q} Conclusion: more trials are needed.${PAD}`}, ai(q));
  assert.notEqual(v.status, 'found');
});

test('pass 7: a two-sentence quote is judged on the sentence about the claim (CHD result + stroke null)', () => {
  const c = 'Regular avocado consumption has been associated with a lower risk of heart disease.';
  const q = 'Higher avocado intake was associated with a 21% lower risk of coronary heart disease (pooled hazard ratio, 0.79; 95% CI, 0.68-0.91). No significant associations were observed for stroke.';
  const v = validateAssessment(c, {id: 'x', title: 'Avocado Consumption and Risk of Cardiovascular Disease in US Adults', abstract: `Background: avocados are rich in fats. We followed 110,487 adults in two prospective cohorts for 30 years. ${q} Conclusion: replacing fats with avocado may lower risk.${PAD}`}, ai(q));
  assert.equal(v.status, 'found');
  const n = 'Regular avocado consumption has been associated with a lower risk of stroke.';
  assert.notEqual(validateAssessment(n, {id: 'y', title: 'Avocado Consumption and Risk of Cardiovascular Disease in US Adults', abstract: `Background. ${q}${PAD}`}, ai(q)).status, 'found');
});
