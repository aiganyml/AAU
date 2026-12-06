// Shared by both views: which claims to search and with what OpenAlex search.
// The plan is saved with the answer's results, so Evidence Map and
// Verification Priority always check the same claims with the same searches.
import {planResearch, MAX_AI_CLAIMS} from './ai-planner.mjs';
import {selectClaimsForSearch, nearDuplicateClaim} from './b/claim-selection.mjs';

export function savedPlan(cache, claims) {
  const plan = cache?.plan;
  if (!plan || !Array.isArray(plan.claims) || !plan.claims.length) return null;
  return plan.claims.every(claim => claims.includes(claim)) ? plan : null;
}
export function rulePlan(candidates, question) {
  return {source: 'rules', claims: selectClaimsForSearch(candidates, question, MAX_AI_CLAIMS), searches: {}, ms: 0};
}
const hasResults = (plan, cache, hash) => plan.claims.some(claim => cache?.sources?.[hash(claim)]);
export async function choosePlan({candidates, question, mode, cache, plan = planResearch, hash = null,
  checkable = () => true}) {
  const claims = candidates.map(c => c.text);
  const saved = savedPlan(cache, claims);
  // A rules plan saved while AI was unavailable is replaced once AI is ready,
  // as long as nothing has been searched with it yet (same condition for all).
  if (saved && !(mode === 'ai' && saved.source === 'rules' && hash && !hasResults(saved, cache, hash))) return saved;
  // Sentences whose subject cannot be resolved can never be searched: not offered to the AI.
  const usable = candidates.filter(c => checkable(c.text));
  const rules = rulePlan(usable, question);
  const result = await plan({question, candidates: usable.map(c => c.text), ruleSelection: rules.claims, mode});
  let chosen = result.claims.length ? [...result.claims] : [...rules.claims];
  // The AI picked too few: top up with rule claims that are not near-duplicates.
  const minimum = Math.min(3, rules.claims.length);
  for (const claim of rules.claims) {
    if (chosen.length >= minimum) break;
    if (!chosen.includes(claim) && !chosen.some(c => nearDuplicateClaim(c, claim))) chosen.push(claim);
  }
  const finalPlan = {source: result.source, claims: chosen.slice(0, MAX_AI_CLAIMS),
    searches: result.searches || {}, ms: result.ms || 0, note: result.note || ''};
  if (cache) cache.plan = finalPlan;
  return finalPlan;
}
export function planSummary(plan) {
  if (!plan) return '';
  const n = plan.claims.length, what = n === 1 ? 'this claim' : `these ${n} claims`;
  if (plan.source === 'ai') return `On-device AI chose ${what}${Object.keys(plan.searches || {}).length ? ' and wrote backup searches' : ''}.`;
  if (plan.note === 'short answer') return `Short answer: all ${n} checkable claims were selected.`;
  return `Claims chosen by rules${plan.note ? ` because ${plan.note}` : ' (on-device AI unavailable)'}.`;
}
