# Release candidate 1.0.8 — acceptance checklist

## Automated verification

Run from AAU_Trust_Checker_Combined:

```sh
node --test a/test/*.test.mjs b/test/*.test.mjs test/*.test.mjs
```

The suite covers shared selection/cache, contextual retrieval, evidence guards, bounded AI recovery, AI-only retry, A/B evidence labels, original numbering and exact-fragment highlighting across inline text nodes. These tests use controlled dependencies; they do not measure live OpenAlex/Nano accuracy or visual usability.

## Install and live pilot

1. Download the `fix-shared-claim-sentences` branch and select its AAU_Trust_Checker_Combined directory in Chrome's Load unpacked dialog. Confirm version 1.0.8. Keep the existing private key configuration on the local computer; do not commit or screenshot the key.
2. Reload the ChatGPT page after reloading the extension. Run Analyze once to create the new v5 snapshot. Previous saved automatic choices are intentionally invalidated.
3. Test an extended answer on exercise/sleep, fiber/LDL and sleep/memory, including factual quantities, qualifiers and advice. For 4–10 eligible candidates expect at most 3 automatic checks; remaining cards must be accessible individually. Three distinct short facts can all be selected. Counts/colors must reflect actual assessment, not a required balance of red/yellow/green.
4. Check highlights retain quantities, negation, populations and limitations. Example introductions can remain uncolored. Complex sentences may remain whole. Clicking a mark opens its original-numbered card; Show in answer works for an unselected card. If the answer text changes, an old approximate prefix must not be colored.
5. Open Analysis details to inspect completed searches versus assessed claim–paper matches. If AI fails, its paper stays grey with a reason and Retry AI assessment uses cached papers. An API failure opens the details; unsearched claims stay pending.
6. Switch A/B without pressing Analyze. Claim texts/numbers, source IDs, quotes and assessment counts must stay identical. A colors represent evidence; B colors represent checking priority. Association keywords alone must not generate a causal-gap assertion. Check first never means proven false.
7. Open original publications and manually check several displayed excerpts for the same intervention, outcome and population. Partial or lexical matches must not be called verified support. Record incorrect judgments and completion/latency; passing all model calls is not passing evidence accuracy.
8. Check narrow/wide side panel, keyboard navigation, Back to options, both color legends, individual retry and the no-AI state in installed Chrome.

## Submission/report consistency

Update the ACM report's System/Replication/Status sections to this branch/build and its limits (see REQUIREMENTS_REVIEW.md). For evaluation use the same saved answer/evidence for A and B; counterbalance view order and define an identical failure policy. Final video, peer-evaluation submission and the study remain separate deliverables. The available implementation/evaluation-plan assignment is not proof that the later final-project requirements are fulfilled.
