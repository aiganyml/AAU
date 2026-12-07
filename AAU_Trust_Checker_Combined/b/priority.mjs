// Concept B — Verification Priority.
// Ranks claims by WHERE to check first. It never computes evidence itself:
// it only re-presents the evidence results produced by the shared engine
// (logic.mjs, evidence-engine.mjs, citation-checker.mjs), so Concept A and
// Concept B always agree on the evidence. See DECISIONS.md D3–D8.
import { statusDisplay } from './evidence-engine.mjs';

export const TIERS = {
  'check-first': { label: 'Check first', tone: 'danger', order: 0 },
  'consider': { label: 'Consider checking', tone: 'warning', order: 1 },
  'source-found': { label: 'Source found', tone: 'success', order: 2 },
  'pending': { label: 'Not checked yet', tone: 'neutral', order: 3 },
};

// Same rules as Concept A's claimStatus() in AAU_Trust_Checker_A/app.mjs (D4),
// plus one extra case for keyword-only matches (D20).
export function evidenceStatus(sources, evaluations) {
  if (!sources) return { key: 'not-searched', label: 'Not checked yet', tone: 'neutral' };
  if (!sources.length) return { key: 'none', label: 'No sources found', tone: 'neutral' };
  // Related papers without a finding on this claim do not count either way (same rule as Concept A).
  const shown = evaluations.map(e => statusDisplay(e)).filter(s => !s.offPoint), tones = shown.map(s => s.tone);
  if (!shown.length) return { key: 'no-direct', label: 'No direct finding in these papers', tone: 'neutral' };
  if (tones.some(t => t === 'danger')) return { key: 'contradiction', label: 'Possible contradiction', tone: 'danger' };
  // A supporting paper (validated quote) is a source found, even when the other
  // papers are only partly related; the card still lists every paper's label.
  // A supporting paper next to one reporting no clear effect is mixed (same rule as Concept A).
  if (tones.some(t => t === 'success') && shown.some(s => s.mixedSignal)) return { key: 'mixed', label: 'Mixed / limited evidence', tone: 'warning' };
  if (tones.some(t => t === 'success')) return { key: 'found', label: 'Source found', tone: 'success' };
  if (tones.every(t => t === 'neutral')) return { key: 'topic-only', label: 'Topic match only · not assessed', tone: 'neutral' };
  // Do not show green if even one paper was not assessed.
  if (tones.some(t => t === 'neutral')) return { key: 'partial', label: 'Partially assessed', tone: 'neutral' };
  if (tones.every(t => t === 'warning')) return { key: 'limited', label: 'Limited evidence', tone: 'warning' };
  if (tones.some(t => t === 'warning')) return { key: 'mixed', label: 'Mixed / limited evidence', tone: 'warning' };
  if (tones.every(t => t === 'success')) return { key: 'found', label: 'Source found', tone: 'success' };
  return { key: 'not-assessed', label: 'Not assessed', tone: 'neutral' };
}

const STOP = new Set(('a an and are as at be been being but by can could did do does for from had has have how if in into is it its may might more most of on or our should so than that the their them then there these they this those to too was were what when where which while who why will with would you your about also both each other some such very just only much many make makes made help helps get gets').split(' '));

function words(text) {
  return (String(text || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g) || [])
    .map(w => w.replace(/'s$/, '').replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, ''))
    .filter(w => w.length > 2 && !STOP.has(w));
}

// Importance to the user's question: 0.5 to 1.0 (D5).
export function importanceScore(claim, question) {
  const q = [...new Set(words(question))];
  const c = new Set(words(claim));
  let score = 0.5;
  let overlap = 0;
  if (q.length) {
    overlap = q.filter(w => c.has(w)).length / q.length;
    score += 0.4 * overlap;
  }
  const hasNumber = /\d/.test(claim);
  if (hasNumber) score += 0.1;
  return { score: Math.min(1, +score.toFixed(3)), overlap: +overlap.toFixed(3), hasNumber };
}

const ABSOLUTE = /\b(always|never|all|every|everyone|guarantee\w*|proven|definitely|certainly|completely)\b/i;

// Weakness of the evidence: 0 to 1 (D5). Returns the score and the reasons.
export function weaknessScore(claim, sources, evaluations, status) {
  const base = { contradiction: 1, none: 0.8, 'no-direct': 0.75, limited: 0.7, 'topic-only': 0.6, partial: 0.6, 'not-assessed': 0.6, mixed: 0.45, found: 0.15 }[status.key];
  if (base === undefined) return null; // not searched yet
  let score = base;
  const estimates = [];
  if (status.key === 'topic-only') {
    estimates.push('Matched by keywords only. Chrome’s on-device AI did not compare the claim with the summaries, so support or contradiction was not assessed.');
  }
  // Association words anywhere in an abstract cannot establish study
  // design or a causal mismatch. Do not elevate priority on that shortcut.
  if (ABSOLUTE.test(claim)) {
    score += 0.1;
    estimates.push('The claim uses absolute wording (for example "always" or "all").');
  }
  return { score: Math.min(1, +score.toFixed(3)), estimates };
}

function tierFor(score, status) {
  // Red priority follows the actual evidence status or the published score.
  if (status.key === 'contradiction' || score >= 0.5) return 'check-first';
  if (score >= 0.25 || status.key !== 'found') return 'consider'; // D7 floor rule
  return 'source-found';
}

// Database-check signals: catalog facts only (D8).
function databaseSignals(sources) {
  if (!sources) return [];
  if (!sources.length) return ['No matching publications found in OpenAlex.'];
  const withAbstract = sources.filter(s => s.abstract).length;
  return [`${sources.length} publication${sources.length === 1 ? '' : 's'} found in OpenAlex; ${withAbstract} with an abstract.`];
}

// Main entry point. getSources(claim) -> array|undefined; getEvaluation(claim, source) -> object|null.
export function rankClaims({ claims, question, getSources, getEvaluation, aiRan = false }) {
  const ranked = claims.map((claim, index) => {
    const sources = getSources(claim);
    const evaluations = (sources || []).map(s => getEvaluation(claim, s));
    const status = evidenceStatus(sources, evaluations);
    const importance = importanceScore(claim, question);
    const weakness = weaknessScore(claim, sources, evaluations, status);
    if (!weakness) {
      return { claim, index, tier: 'pending', score: null, status, importance, weakness: null, priorityReason:'This claim has not been checked yet.', signals: { database: [], automatic: [], estimate: [] } };
    }
    const score = +(importance.score * weakness.score).toFixed(3);
    const estimate = [], automatic=[...weakness.estimates];
    for (const e of evaluations) {
      if (e?.method === 'on-device-ai' && e.reason) {
        (e.reasonOrigin==='validation'?automatic:estimate).push(e.reason);
      }
    }
    return {
      claim, index, score, status, importance, weakness,
      tier: tierFor(score, status),
      estimateLabel: estimate.length ? 'AI estimate' : 'Automatic estimate',
      priorityReason: status.key === 'contradiction'
        ? 'Check first: a paper was preliminarily assessed as a possible contradiction.'
        : score >= 0.5 ? 'Check first: relevance to your question and weak evidence give this claim a high checking priority.'
        : status.key === 'found' ? 'At least one listed paper was preliminarily assessed as supporting this claim. Open the card to read its quote.'
        : 'Consider checking: evidence is limited, incomplete or unavailable. Inspect the sources before relying on this claim.',
      signals: { database: databaseSignals(sources), automatic: [...new Set(automatic)], estimate: [...new Set(estimate)] },
    };
  });
  return ranked.sort((a, b) =>
    TIERS[a.tier].order - TIERS[b.tier].order || (b.score ?? -1) - (a.score ?? -1) || a.index - b.index);
}

export function tierCounts(ranked) {
  const counts = { 'check-first': 0, consider: 0, 'source-found': 0, pending: 0 };
  for (const r of ranked) counts[r.tier]++;
  return counts;
}

// Answer-level warnings from ChatGPT's own citations (D9).
export function citationWarnings(checks) {
  const results = Object.values(checks || {});
  const retracted = results.filter(r => r?.status === 'retracted').length;
  const unverified = results.filter(r => r && ['unchecked', 'not_indexed'].includes(r.status)).length;
  const out = [];
  if (retracted) out.push({ tone: 'danger', text: `${retracted} cited publication${retracted === 1 ? ' is' : 's are'} flagged as retracted.` });
  if (unverified) out.push({ tone: 'warning', text: `${unverified} citation${unverified === 1 ? '' : 's'} could not be matched to a publication record.` });
  return out;
}

