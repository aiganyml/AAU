// Shared by both views: which claims to search and with what OpenAlex search.
// The plan is saved with the answer's results, so Evidence Map and
// Verification Priority always check the same claims with the same searches.
import {planResearch, MAX_AI_CLAIMS} from './ai-planner.mjs';
import {selectClaimsForSearch, nearDuplicateClaim} from './b/claim-selection.mjs';
import {researchClaim, withoutLabel, claimSubject, questionTopic, setTopicAliases} from './research-context.mjs';
import {outcomeWords} from './evidence-outcomes.mjs';
import {ruleSearch} from './research-search.mjs';

// A sentence can be checked only when its subject resolves and it has at least
// two searchable concepts ("Healthy fats (total fat): 11 g." does not).
export function searchableClaim(text, claims, question = '', answer = '') {
  const resolved = researchClaim(text, claims, question, answer);
  return resolved !== null && ruleSearch(resolved) !== '';
}

export function savedPlan(cache, claims) {
  const plan = cache?.plan;
  if (!plan || !Array.isArray(plan.claims) || !plan.claims.length) return null;
  return plan.claims.every(claim => claims.includes(claim)) ? plan : null;
}
export function rulePlan(candidates, question) {
  return {source: 'rules', claims: selectClaimsForSearch(candidates, question, MAX_AI_CLAIMS), searches: {}, ms: 0};
}
// Two sentences with mostly the same content words say the same thing
// (pass 3: vaccines claims 1 and 2 were both checked).
function sameContent(a, b) {
  const x = new Set(outcomeWords(withoutLabel(a))), y = new Set(outcomeWords(withoutLabel(b)));
  if (x.size < 3 || y.size < 3) return false;
  const shared = [...x].filter(w => y.has(w)).length;
  return shared / (x.size + y.size - shared) >= 0.6;
}
const norm = t => withoutLabel(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const duplicate = (a, b) => nearDuplicateClaim(a, b) || sameContent(a, b) || norm(a) === norm(b);
// Statements about a debate are not checkable findings.
const META = /^(?:historians|experts|scientists|researchers|scholars)\s+(?:continue to|still|often|may)?\s*(?:debate|disagree|argue|discuss)\b/i;
const hasResults = (plan, cache, hash) => plan.claims.some(claim => cache?.sources?.[hash(claim)]);
export async function choosePlan({candidates, question, mode, cache, plan = planResearch, hash = null,
  checkable = () => true}) {
  const claims = candidates.map(c => c.text);
  const saved = savedPlan(cache, claims);
  // A rules plan saved while AI was unavailable is replaced once AI is ready,
  // as long as nothing has been searched with it yet (same condition for all).
  if (saved && !(mode === 'ai' && saved.source === 'rules' && hash && !hasResults(saved, cache, hash))) {
    setTopicAliases(saved.aliases || [], questionTopic(question));
    return saved;
  }
  // Sentences whose subject cannot be resolved can never be searched: not offered to the AI.
  // Short fragments without a subject ("Reduce dependence on specific
  // neurons.") read badly as a checked claim; a full sentence is offered instead.
  const fragment = text => !claimSubject(text) && withoutLabel(text).split(/\s+/).length < 6;
  const preferred = candidates.filter(c => checkable(c.text) && !META.test(withoutLabel(c.text)) && !fragment(c.text));
  const usable = preferred.length >= 2 ? preferred : candidates.filter(c => checkable(c.text));
  const rules = rulePlan(usable, question);
  // The small model favours the first ids it sees (pass 3: ids 1–5 in 4 of 9
  // runs), so the rule-ranked claims are listed first.
  // At most 10 are offered: a shorter prompt plans faster (pass 4: 16 candidates took 17 s).
  const offered = [...rules.claims, ...usable.map(c => c.text).filter(t => !rules.claims.includes(t))].slice(0, 10);
  const result = await plan({question, candidates: offered, ruleSelection: rules.claims, mode, topic: questionTopic(question)});
  // Never check two sentences that say the same thing (the AI sometimes picks both).
  let chosen = (result.claims.length ? result.claims : rules.claims)
    .filter((claim, i, all) => !all.slice(0, i).some(c => duplicate(c, claim)));
  // The AI picked too few: top up with rule claims that are not near-duplicates.
  const minimum = Math.min(3, rules.claims.length);
  for (const claim of rules.claims) {
    if (chosen.length >= minimum) break;
    if (!chosen.includes(claim) && !chosen.some(c => duplicate(c, claim))) chosen.push(claim);
  }
  // Checked in answer order.
  chosen = chosen.slice(0, MAX_AI_CLAIMS).sort((x, y) => claims.indexOf(x) - claims.indexOf(y));
  const aiCount = result.claims.length ? chosen.filter(c => result.claims.includes(c)).length : 0;
  const finalPlan = {source: result.source, claims: chosen, aiCount, aliases: result.aliases || [],
    searches: result.searches || {}, ms: result.ms || 0, note: result.note || ''};
  if (cache) cache.plan = finalPlan;
  setTopicAliases(finalPlan.aliases, questionTopic(question));
  return finalPlan;
}
export function planSummary(plan) {
  if (!plan) return '';
  const n = plan.claims.length, what = n === 1 ? 'this claim' : `these ${n} claims`;
  if (plan.source === 'ai' && plan.aiCount && plan.aiCount < n) return `On-device AI chose ${plan.aiCount} of these ${n} claims; rules added ${n - plan.aiCount}.`;
  if (plan.source === 'ai') return `On-device AI chose ${what}${Object.keys(plan.searches || {}).length ? ' and wrote backup searches' : ''}.`;
  if (plan.note === 'short answer') return `Short answer: all ${n} checkable claims were selected.`;
  return `Claims chosen by rules${plan.note ? ` because ${plan.note}` : ' (on-device AI unavailable)'}.`;
}
