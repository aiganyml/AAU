# Release candidate 1.0.12 — acceptance checklist

## Automated verification

Run from AAU_Trust_Checker_Combined:

```sh
node --test a/test/*.test.mjs b/test/*.test.mjs test/*.test.mjs
```

The suite covers shared selection/cache, contextual retrieval, evidence guards, bounded AI recovery, AI-only retry, A/B evidence labels, stable matching display numbers and exact-fragment highlighting across inline text nodes. These tests use controlled dependencies; they do not measure live OpenAlex/Nano accuracy or visual usability.

## Install and live pilot

1. Download the `fix-shared-claim-sentences` branch and select its AAU_Trust_Checker_Combined directory in Chrome's Load unpacked dialog. Confirm version 1.0.12. Keep the existing private key configuration on the local computer; do not commit or screenshot the key.
2. Reload the ChatGPT page after reloading the extension. Run Analyze once to create the new v5 snapshot. Previous saved automatic choices are intentionally invalidated.
3. Test an extended answer on exercise/sleep, fiber/LDL and sleep/memory, including factual quantities, qualifiers and advice. For 4–10 eligible candidates expect at most 3 automatic checks; remaining cards must be accessible individually. Three distinct short facts can all be selected. Counts/colors must reflect actual assessment, not a required balance of red/yellow/green.
4. Check highlights retain quantities, negation, populations and limitations. Example introductions can remain uncolored. Complex sentences may remain whole. Clicking a mark opens its matching-numbered card; Show in answer works for an unselected card. If the answer text changes, an old approximate prefix must not be colored.
5. Open Analysis details to inspect completed searches versus assessed claim–paper matches. If AI fails, its paper stays grey with a reason and Retry AI assessment uses cached papers. An API failure opens the details; unsearched claims stay pending.
6. Switch A/B without pressing Analyze. Claim texts/numbers, source IDs, quotes and assessment counts must stay identical. A colors represent evidence; B colors represent checking priority. Association keywords alone must not generate a causal-gap assertion. Check first never means proven false.
7. Open original publications and manually check several displayed excerpts for the same intervention, outcome and population. Partial or lexical matches must not be called verified support. Record incorrect judgments and completion/latency; passing all model calls is not passing evidence accuracy.
8. Check narrow/wide side panel, keyboard navigation, Back to options, both color legends, individual retry and the no-AI state in installed Chrome.

## Submission/report consistency

Update the ACM report's System/Replication/Status sections to this branch/build and its limits (see REQUIREMENTS_REVIEW.md). For evaluation use the same saved answer/evidence for A and B; counterbalance view order and define an identical failure policy. Final video, peer-evaluation submission and the study remain separate deliverables. The available implementation/evaluation-plan assignment is not proof that the later final-project requirements are fulfilled.


## Numbering/performance acceptance

- For the fiber example, the previously selected candidates 3/4/6 now display 1/2/3 in text order. B can reorder these cards by priority without changing their identifiers. Opening another candidate assigns its existing subsequent display number.
- Run the same three-claim answer before/after upgrading and record wall time, unique OpenAlex queries, papers found and papers AI-assessed. Keep the key/device/browser and study conditions the same. Do not infer a guaranteed speedup from synthetic delays or tests alone.
- Confirm all three papers per eligible claim are still considered, bounded individual retries remain, and fallback works when session cloning is unavailable. A 429 must pause queued research; concurrency must not become an unbounded request burst.


## Population regression acceptance

- Analyze the same fiber/LDL-in-adults answer afresh under cache v6. Its displayed three-claim text and 1/2/3 numbering must stay unchanged. The guinea-pig article must not appear as a source for those adult-context claims.
- Include a human randomized trial, a child-only paper, an animal paper mentioning humans in its background and a paper with unstated population. Retain relevant human work, reject explicit mismatches and do not convert unknown population into full support/opposition.
- Compare A/B on the same saved v6 result. Do not rerun one condition alone. Record and inspect source IDs, population, intervention, outcomes and AI coverage; a matched human population alone is not proof of support.
- Missing information, mixed reviews, unfamiliar wording, dosage and disease-specific/general-adult differences remain limitations for the live pilot and report.

## Study-laptop hygiene (before the first participant)

- Delete `test-hook.local.json` from the extension folder, then reload the extension (chrome://extensions → ↻). Without that file the developer test hook is dormant: no timing instrumentation, no page messaging, and the pinned test tab is cleared on the next panel open.
- Clear saved results from test runs so no participant can see an earlier chat's checks: in the side panel's DevTools console run `chrome.storage.local.get(null).then(all=>chrome.storage.local.remove(Object.keys(all).filter(k=>k.startsWith('aau-test:')||/ai-plan-rerank-v\d+:/.test(k))))` (removes every saved check, whatever its version), or remove the extension's site data.
- Clear the test driver's data from chatgpt.com: in a chatgpt.com tab's DevTools console run `Object.keys(localStorage).filter(k=>/^aau(?:Pass\d+:|Drv)/.test(k)).forEach(k=>localStorage.removeItem(k))`.
- On chatgpt.com, remove the test driver: DevTools console `localStorage.removeItem('aauDrv')`.
- Regenerate the OpenAlex API key used during development and store the new key only through OpenAlex key settings.
