// Run: node --test ./test/claim-selection.test.mjs
// Fixtures are Anika's real ChatGPT answers (2026-11-12 and 2026-11-14), split the way the page reader splits them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateClaims, selectClaimsForSearch, cleanClaim, isCheckable, checkWorthiness } from '../claim-selection.mjs';

test('keeps all short factual sentences within one paragraph', () => {
  const sentences = ['Exercise improves sleep quality.', 'Sleep improves attention.', 'Adequate sleep supports memory.'];
  assert.deepEqual(candidateClaims([sentences.join(' ')]).map(c => c.text), sentences);
});

test('removes an explicit source chip without deleting the preceding finding', () => {
  const sentences = ['Exercise improves sleep quality.', 'Sleep improves attention.', 'Adequate sleep supports memory.'];
  assert.deepEqual(candidateClaims([sentences.join(' ') + ' NHLBI, NIH +1']).map(c => c.text), sentences);
});

test('drops advice between factual sentences without losing the following claim', () => {
  const blocks = ['Exercise improves sleep quality. Avoid caffeine in the evening. Adequate sleep supports memory.'];
  assert.deepEqual(candidateClaims(blocks).map(c => c.text), ['Exercise improves sleep quality.', 'Adequate sleep supports memory.']);
});

test('cleans a lead-in and preserves a short factual sentence after it', () => {
  const blocks = ["But here's the catch: Sleep deprivation impairs attention. Adequate sleep supports memory."];
  assert.deepEqual(candidateClaims(blocks).map(c => c.text), ['Sleep deprivation impairs attention.', 'Adequate sleep supports memory.']);
});

test('short findings remain eligible for automatic selection with shared ordering', () => {
  const sentences = ['Exercise improves sleep quality.', 'Sleep improves attention.', 'Adequate sleep supports memory.'];
  const candidates = candidateClaims([sentences.join(' ')]);
  const chosen = selectClaimsForSearch(candidates, 'How does sleep affect health?');
  assert.equal(chosen.length, 3);
  assert.deepEqual(new Set(chosen), new Set(sentences));
  assert.deepEqual(candidates.map(c => c.order), [0, 1, 2]);
});

const waking = {
  question: 'Is waking up early good for my health?',
  blocks: [
    "Yes! 🌞 Waking up early can be really good for your physical health, mental well-being, and productivity. But there's one important condition: you must get enough sleep.",
    "Here’s why waking up early can help:",
    "🧠 Better focus: A quiet morning can help you concentrate on studying and research.",
    "❤️ Better health: A consistent sleep schedule supports your body's natural circadian rhythm.",
    "🌸 Better mood: Morning sunlight helps regulate your sleep-wake cycle.",
    "📚 More productivity: You get uninterrupted time to plan your day and work.",
    "😴 Better sleep: A regular wake-up time can help improve your sleep quality.",
    "But here's the catch: Waking up at 5 AM after sleeping at 1 AM isn't healthy. Getting 7–9 hours of sleep matters much more than waking up extremely early.",
    "For you, I'd suggest aiming for 10:30–11 PM bedtime and 6:30–7 AM wake-up, especially because maintaining a consistent sleep schedule can help manage migraines.",
  ],
  parts: [0, 0, 1, 1, 1, 1, 1, 2, 2],
};

const sleep = {
  question: 'How does sleep affect health and academic performance?',
  blocks: [
    'Sleep plays a crucial role in both physical and mental health and academic performance. It is not simply a period of rest; during sleep, the brain processes information, strengthens memories, and the body repairs itself.',
    'Brain health: Sleep supports memory, concentration, decision-making, and emotional regulation.',
    'Mental health: Adequate sleep helps reduce stress and regulate mood. Chronic sleep deprivation is associated with a higher risk of anxiety and depression.',
    'Immune system: Sleep supports immune function, helping the body fight infections and recover from illness.',
    'Heart health: Consistently insufficient sleep is associated with increased risks of hypertension, heart disease, and stroke.',
    'Metabolism: Poor sleep can disrupt hormones that regulate appetite and blood sugar, increasing the risk of obesity and type 2 diabetes.',
    'Physical recovery: During sleep, the body repairs tissues and supports cellular recovery. NHLBI, NIH +1',
    'For university students, especially those doing demanding research, sleep has a direct impact on several essential cognitive abilities.',
    'Memory: Consolidates newly learned information into long-term memory.',
    'Concentration: Improves attention during lectures, reading, and research.',
    'For example, a student who studies for six hours and sleeps eight hours may remember more than someone who studies for eight hours but sleeps only four hours.',
    'A 2019 study published in npj Science of Learning examined the sleep patterns and academic results of 88 college students.',
    'Longer sleep duration was associated with better academic performance.',
    'Better sleep quality correlated with higher grades.',
    'Sleep measures accounted for nearly 25% of the variation in academic performance in this particular study. This was an association, not proof that sleep alone caused the differences. PubMed +1',
    'A larger 2026 meta-analysis involving 59 studies and 163,357 participants also found a positive, though modest, relationship between sleep quality and academic achievement.',
    'Maintain a consistent bedtime and wake-up time, including weekends.',
    'Avoid caffeine in the afternoon and evening.',
    'Keep the bedroom dark, quiet, and comfortably cool.',
    'Exercise regularly, preferably earlier in the day.',
    'Avoid sacrificing sleep to study, particularly over several consecutive nights.',
    'Sleep is an essential component of academic success, not time wasted away from studying.',
  ],
  parts: [0, 1, 1, 1, 1, 1, 1, 2, 3, 3, 4, 5, 6, 6, 7, 7, 8, 8, 8, 8, 8, 9],
};

test('greetings, emoji and lead-ins are trimmed from claims', () => {
  assert.equal(cleanClaim('Yes! 🌞 Waking up early can be really good for your health.'), 'Waking up early can be really good for your health.');
  assert.equal(cleanClaim("But here's the catch: Waking up at 5 AM after sleeping at 1 AM isn't healthy."), "Waking up at 5 AM after sleeping at 1 AM isn't healthy.");
  assert.equal(cleanClaim('🧠 Better focus: A quiet morning can help you concentrate.'), 'Better focus: A quiet morning can help you concentrate.');
});

test('advice, personal suggestions and lead-ins are not claims', () => {
  for (const text of [
    "For you, I'd suggest aiming for 10:30–11 PM bedtime and 6:30–7 AM wake-up.",
    'Avoid caffeine in the afternoon and evening.',
    'Keep the bedroom dark, quiet, and comfortably cool.',
    'Exercise regularly, preferably earlier in the day.',
    'Maintain a consistent bedtime and wake-up time, including weekends.',
    'you must get enough sleep.',
    'Here’s why waking up early can help:',
  ]) assert.equal(isCheckable(cleanClaim(text)), false, text);
  for (const text of [
    'Exercise improves mood and reduces stress in adults.',
    'Morning sunlight helps regulate your sleep-wake cycle.',
    'Better mood: Morning sunlight helps regulate your sleep-wake cycle.',
  ]) assert.equal(isCheckable(text), true, text);
});

test('check-worthiness prefers specific, research-based claims', () => {
  const study = checkWorthiness('Sleep measures accounted for nearly 25% of the variation in academic performance in this particular study.');
  const vague = checkWorthiness('You get uninterrupted time to plan your day and work.');
  assert.ok(study.score > vague.score);
  assert.ok(study.reasons.includes('numbers or statistics'));
});

test('waking-up answer: real claims kept, advice dropped', () => {
  const claims = candidateClaims(waking.blocks, waking.parts).map(c => c.text);
  assert.ok(claims.includes('Waking up early can be really good for your physical health, mental well-being, and productivity.'));
  assert.ok(claims.includes("Waking up at 5 AM after sleeping at 1 AM isn't healthy."));
  assert.ok(claims.includes('Getting 7–9 hours of sleep matters much more than waking up extremely early.'));
  assert.ok(!claims.some(c => /I'd suggest|Here’s why|must get enough sleep/.test(c)));
  const chosen = selectClaimsForSearch(candidateClaims(waking.blocks, waking.parts), waking.question);
  // Focus selection no longer promises every eligible claim is researched.
  assert.ok(chosen.some(text=>candidatesForPart(text, waking)));
  assert.ok(chosen.includes('Getting 7–9 hours of sleep matters much more than waking up extremely early.'));
});

function candidatesForPart(text,fixture) {
  return candidateClaims(fixture.blocks,fixture.parts).some(c=>c.text===text && c.part===1);
}

test('sleep answer: whole answer covered, study findings chosen, tips dropped', () => {
  const candidates = candidateClaims(sleep.blocks, sleep.parts);
  assert.ok(!candidates.some(c => /^(Avoid|Keep|Maintain|Exercise regularly)/.test(c.text)));
  const chosen = selectClaimsForSearch(candidates, sleep.question);
  assert.equal(chosen.length, 8);
  // Something from the research section near the end is chosen, not only the first paragraphs.
  assert.ok(chosen.some(c => /25%|2019 study|meta-analysis|correlated with higher grades|associated with better academic/.test(c)));
  // Claims come from at least 5 different parts of the answer.
  const parts = new Set(chosen.map(c => candidates.find(x => x.text === c).part));
  assert.ok(parts.size >= 5, `only ${parts.size} parts`);
});

test('grammar corrections in a health answer are not scientific claims', () => {
  const blocks = [
    'Healthy eating gives your body the energy and nutrients it needs.',
    'Over time, healthy eating habits can also support your heart health.',
    'После does используй affect. Говорим affect your health без to.',
    'After does use the verb affect, not affects.'
  ];
  const claims = candidateClaims(blocks).map(c => c.text);
  assert.equal(claims.length, 2);
  assert.ok(claims.every(c => /Healthy eating|healthy eating/i.test(c)));
  assert.ok(!claims.some(c => /does|говорим|используй/i.test(c)));
});

test('extension setup and PR status are not treated as scientific claims', () => {
  const commentary = [
    'Посмотрела оба скриншота.',
    'Concept A и B определили одинаковые 3 утверждения, но обнаружились две проблемы.',
    'Включён не самый последний вариант расширения.',
    'Наверху всё ещё написано Analyze latest ChatGPT answer, а в обновлённом PR #5 должна быть синяя кнопка Check this answer.',
    'При этом цветовые приоритеты Concept B отображаются правильно.',
    'Ошибку с грамматическим советом я уже исправила в PR #5.',
    'Скачай заново ветку a-uses-b-claim-selection.',
    'В chrome://extensions удали старую версию и установи новую через Load unpacked.',
    'PR #5 по-прежнему открыт и готов к объединению.'
  ];
  assert.deepEqual(candidateClaims(commentary).map(c => c.text), []);
});

test('filter preserves empirical research and normal health claims', () => {
  const statements = [
    'После does используй affect. Sleep deprivation is associated with memory loss.',
    'Healthy eating gives your body the energy and nutrients it needs.',
    'A controlled study found that a browser extension improved students’ ability to check citations.',
    'A 2023 randomized trial found that a reading interface improved comprehension.'
  ];
  const claims = candidateClaims(statements).map(c => c.text);
  assert.equal(claims.length, 4);
  assert.ok(claims.some(c => c.startsWith('Sleep deprivation')));
  assert.ok(claims.some(c => c.startsWith('Healthy eating')));
  assert.ok(claims.some(c => c.startsWith('A controlled study')));
});


