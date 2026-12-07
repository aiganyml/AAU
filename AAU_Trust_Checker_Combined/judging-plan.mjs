// Which papers the on-device model judges, and how many, within the run budget.
// Pass-8 audit: train runs spent 9–22 s per 3-paper judgment and "top paper
// only when < 25 s are left" left most late claims partly "not assessed".
// Instead every remaining claim gets the same fair share of the time left, the
// share is converted into a paper count with the speed measured in this run,
// and papers that can never be evidence are settled without the model.
import {validateAssessment} from './evidence-engine.mjs';
import {quoteNamesOutcome} from './evidence-outcomes.mjs';

// Measured speed of this device in this run (first guess from the train logs:
// about 3 s per call plus about 4 s per paper).
export function createJudgeClock({baseMs = 3000, perPaperMs = 4500} = {}) {
  let base = baseMs, perPaper = perPaperMs, calls = 0;
  return {
    record(ms, papers) {
      if (!(ms > 0) || !(papers > 0)) return;
      const observed = Math.max(1500, (ms - base) / papers);
      // Exponential average: one slow call should not starve every later claim.
      perPaper = calls ? perPaper * 0.5 + observed * 0.5 : observed;
      calls++;
    },
    estimate(papers) { return base + perPaper * papers; },
    get perPaperMs() { return perPaper; },
  };
}

// Papers to judge for this claim: the fair share of the time left for the
// claims still to come, at least one while time is left, at most `max`.
export function papersToJudge({msLeft, claimsLeft, available, clock, max = 3}) {
  if (!(msLeft > 0) || !available) return 0;
  if (!Number.isFinite(msLeft)) return Math.min(max, available);
  const share = msLeft / Math.max(1, claimsLeft);
  let k = Math.min(max, available);
  while (k > 1 && clock.estimate(k) > share) k--;
  return k;
}

const sentencesOf = text => String(text || '').split(/(?<=[.!?])\s+(?=[A-Z(])/).map(s => s.trim()).filter(s => s.split(/\s+/).length >= 5);
// What the validator could make of this paper whatever the model says:
// 2 = some sentence could be shown as green, 1 = only yellow/grey, 0 = always grey.
export function paperPotential(claim, source, original = '', context = '') {
  const abstract = source.abstract || '';
  if (!abstract.trim()) return 0;
  let best = 0;
  for (const quote of sentencesOf(abstract)) {
    if (!quoteNamesOutcome(claim, quote) && !quoteNamesOutcome(claim, source.title || '')) continue;
    const item = {id: source.id, quote, sameRelationship: true, explicitOpposition: false};
    const s = validateAssessment(claim, source, {...item, status: 'supports', entireClaim: true}, {original, context});
    if (s.status === 'found') return 2;
    const p = validateAssessment(claim, source, {...item, status: 'limited', entireClaim: false}, {original, context});
    if ((s.status !== 'irrelevant' && !s.offPoint) || (p.status !== 'irrelevant' && !p.offPoint)) best = 1;
  }
  return best;
}
// Order the papers for judging (green-capable first, search order otherwise)
// and settle the ones that can only ever be "Related paper · no finding".
export function prepareJudging(claim, sources, original = '', context = '') {
  const scored = sources.map((source, i) => ({source, i, potential: paperPotential(claim, source, original, context)}));
  const settled = {};
  for (const x of scored) if (x.potential === 0 && x.source.abstract?.trim()) settled[x.source.id] = {
    status: 'limited', method: 'rules', offPoint: true, assessmentState: 'assessed', assessmentAttempts: 0, reasonOrigin: 'rules',
    reason: 'No sentence of this abstract names the claim’s outcome; the paper is related but is not evidence for or against the claim.', quote: '', note: '',
  };
  const order = scored.filter(x => x.potential > 0).sort((a, b) => b.potential - a.potential || a.i - b.i).map(x => x.source);
  return {order, settled};
}
