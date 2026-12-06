# AAU Trust Checker (combined)

One Chrome extension with two interfaces for the HCI comparison:

- **Concept A — Evidence Map:** numbered claims, candidate research papers, and preliminary evidence labels.
- **Concept B — Verification Priority:** the *same* claims and research records, presented by checking priority.

Both use the same claim extraction, the same research plan (below), OpenAlex retrieval, source assessments, DOI metadata checks and **shared per-answer Chrome storage**. Concept B's original red / yellow / green priority design is unchanged. Priority is a recommendation for *what to check first*, not evidence certainty.

## Install and use

1. Download the `nano-plan-rerank` branch ZIP, unzip it and open `chrome://extensions` in Chrome.
2. Enable **Developer mode**, remove/disable any older versions, select **Load unpacked**, and choose the `AAU_Trust_Checker_Combined` folder.
3. Reload the ChatGPT tab after installing or updating the extension.
4. Open a completed answer on `chatgpt.com`; click the blue **Verify this answer** launcher (or the toolbar shield).
5. Choose Concept A or B to check the latest ChatGPT answer. Saved results for the same answer open immediately when available.
6. Use **Continue checking** to finish missing selected claims after an interruption. It is temporarily disabled during OpenAlex cooldown. **Analyze latest ChatGPT answer** deliberately refreshes all selected claims; **Back to options** switches concepts.
7. Click a numbered in-answer highlight to jump to its card; click **Show in answer ↗** on a card to flash the text in ChatGPT.

The shared claim filter skips setup instructions, grammar corrections, and status reports about the extension (including PR and button descriptions), while retaining empirical research claims. This is a heuristic, not a complete fact-versus-instruction classifier. Claims with too little meaningful English search terminology do not trigger OpenAlex; generic GitHub pull-request links are not scientific citations.

Only the selected research sentences go to OpenAlex for retrieval. For a dependent sentence such as “It can help…”, a conservative subject resolver uses the preceding claim’s explicit subject. The original sentence and number remain unchanged on screen. Ambiguous subjects are left unchecked rather than guessed. A publication match or DOI metadata match **does not prove** the claim. Without on-device Chrome AI the publication evidence stays grey, marked not assessed. Concept B can still assign its independent checking priorities.

## Research flow (v1.1)

1. **Read** the latest ChatGPT answer and the user's question.
2. **Filter** non-claims with rules (advice, lead-ins, setup text) and number the candidates.
3. **Plan with on-device AI** (`ai-planner.mjs`, one Gemini Nano call per answer): choose up to **5** crucial claims by number (it cannot add or reword a claim) and write a short backup search for each. The plan is saved with the answer, so both views use it. Without Nano, on timeout or on unusable output, the rule-based selection is used.
4. **Search OpenAlex** (`research-search.mjs`): the cleaned claim sentence with `rerank=true`, OpenAlex order kept, then a light gate (population, at least two search concepts in title/abstract, scholarly type, no duplicates). If fewer than two papers remain, the AI's backup search runs once.
5. **Assess** each abstract with Nano (supports / limited / contradicts / irrelevant, exact quote required); irrelevant papers are removed. Without Nano, papers stay grey ("Topic match only").
6. **Show** the same evidence in Evidence Map and Verification Priority.

Rerank can be switched off on the OpenAlex settings page. Measured on 12 claims with blind grading (Dec 2026): relevant papers in the top 3 — claim without rerank 53%, claim + rerank 89%, AI search terms + rerank 83%, semantic search 81%. Rerank costs $0.002 per search instead of $0.001 and adds about 0.1 s. A free OpenAlex key gives $1/day.

Tests: `node --test` (unit and module tests) and `node e2e/run.mjs` (loads the extension in Chromium with a saved ChatGPT page, mocked OpenAlex and a fake model; needs `npm i playwright`).

## Code map

- `index.html`, `chooser.mjs`, `launcher.js`, `panel-open.mjs`, `background.js`: launcher, panel and concept selection.
- `a/`: Evidence Map cards and claim highlighting.
- `b/`: Verification Priority cards, priority colors, and shared claim selector (`b/claim-selection.mjs`).
- `ai-planner.mjs`, `research-plan.mjs`: on-device AI claim selection and backup searches, saved per answer.
- `research-search.mjs`: shared OpenAlex search (claim + rerank, light gate, AI backup search) and persistent 429 cooldown.
- `a/logic.mjs`, `b/logic.mjs`: identical storage keys keyed to the conversation pathname **and full answer hash**. A/B read and write the same sources, evaluations and citation checks.
- `clear-highlights.mjs`: cleans both sets of marks when visiting the concept chooser. Each view clears opposite marks while drawing its own. The chooser-only cleanup avoids a race when loading a view.

Previous concept-specific storage keys are not migrated automatically; installing this update may require the first fresh analysis for previously checked chats. Analyzing a different answer in the same conversation uses a new cache key. If the extension is reloaded, refresh `chatgpt.com` as well.

## Limitations and testing

OpenAlex can return irrelevant or missing papers, and the conservative topical filter may omit relevant research. The search is an exploratory aid, not an independent scientific verifier. On OpenAlex HTTP 429 the extension stops and delays repeated requests.

Code-level unit and mock tests can run with Node (e.g. `node --test AAU_Trust_Checker_Combined/{a,b,test}/**/*.test.mjs` as appropriate for the shell). Browser interactions, Chrome AI availability and live OpenAlex must also be tested manually before the HCI user study.


## Version 1.0.1: contextual research and interrupted checks

- Shared `research-context.mjs` supplies an explicit subject to search and evidence assessment. It handles simple pronoun chains, not general coreference or arbitrary languages.
- Retrieval keeps only non-retracted article/review records in venues identified as journals or conferences, rejecting known blog/news/editorial titles. Missing venue/type metadata is excluded conservatively. OpenAlex metadata does **not** guarantee peer review or evidence quality.
- `evidence-engine.mjs` is shared by both views. The AI must assess the same relationship and the entire claim. Sources marked irrelevant are excluded from evidence. Green/red verdicts require a real excerpt containing the subject; red also requires an explicit opposing direction. These conservative guards can miss valid evidence and cannot guarantee correct scientific judgments.
- Saved results use a new, shared versioned namespace. Previous results remain stored but are not reused under the new rules. Injected number badges do not affect the answer identity.
- Continue checking skips searches already completed, including searches returning no relevant papers. Search and model calls have time limits. OpenAlex’s provider limits remain in force; the button does not bypass them or retry automatically.
- Local automated tests use controlled API/model/Chrome dependencies. Live ChatGPT DOM behavior, actual OpenAlex retrieval and Chrome’s real on-device model still require a pilot in installed Chrome.

## Local assignment key (version 1.0.3)

The demo interface has no API-key controls. An existing key in this Chrome profile is still used automatically.

To configure a key directly in the unpacked extension folder, copy `openalex-local.example.json` to `openalex-local.json` and put your own key between the quotes after `apiKey`. Keep that file on your computer; it is excluded by this folder’s .gitignore. Reload the extension and the ChatGPT tab. A nonempty local key takes precedence over a previously saved profile key. Never commit or send the populated file to GitHub. Keyed requests still have provider limits.

## Outcome-aware evidence rules (version 1.0.4)

Both views use subject-plus-outcome queries and a local outcome gate. A paper matching aerobic exercise alone is excluded when it does not mention a sleep outcome. Pronouns are resolved for research while original claim text and numbering remain unchanged.

A preliminary green result additionally requires every extracted outcome term in the model's exact result quote, as well as the existing same-relationship and whole-claim model checks. A result about sleep quality alone cannot cover a claim that also asserts deeper sleep. These English lexical gates are necessary conditions, not semantic verification: unfamiliar paraphrases can conservatively remain limited or be omitted. Population, causality and direction still depend on the model and human review.

The panel reports assessed versus unassessed claim–paper matches separately from completed searches. The same paper used for two claims counts twice. Missing model responses stay grey. The shared evidence cache namespace was changed to v3 so previous incorrectly green results are not restored; stored API credentials are unaffected. Run Analyze after installing this version.

Validation: 101 Node unit/mock tests, including the screenshot claims and unrelated mood, blood-pressure and heart-rate papers, compound outcomes, another subject (dietary fiber/LDL), and partial AI responses. Actual Chrome model behavior and live retrieval still need an installed-browser pilot.

## Selective highlighting (version 1.0.5)

Both panels automatically highlight only the shared research focus set, preserving the original candidate numbers (gaps are expected). All candidate cards remain available. Show in answer can explicitly reveal one extra candidate; marker recovery uses the same filter, so a jump cannot accidentally restore highlights across the whole paragraph.

Selection keeps the existing eligibility, check-worthiness, question relevance and answer-part coverage rules. The automatic budget is now min(requested maximum, max(3, ceil(candidate count / 2))), capped at eight by both panels. Thus a five-candidate answer selects at most three; a three-candidate factual answer can still select all three. Broad unquantified qualifications are downweighted; research/statistical qualifications keep their original weight.

Conservative lexical near-duplicate suppression requires matching subject and outcome terms and high word overlap. Different numeric values, directions, negation, outcomes and population terms are preserved. It does not perform full semantic paraphrase detection. API credentials and evidence assessment rules are unchanged.

Validation: 110 Node tests pass, including the five-sentence screenshot, distinct versus repeated outcomes, original numbering, explicit reveal, and actual A/B highlight and jump-recovery functions with mocked Chrome scripting. Installed-browser behavior remains to be checked in Chrome.

## Report-aligned colors (version 1.0.6)

Evidence Map now summarizes claim evidence rather than repeating B's priority counters. A uses green for preliminary source support, yellow for limited/mixed evidence, red for possible contradiction and grey for incomplete/unavailable evidence (including partially assessed, keyword-only, not checked and no sources). Existing exact card labels distinguish grey cases. A grey claim may contain a yellow or green individual paper because the whole claim is not fully assessed.

Verification Priority retains the report's Check first / Consider checking / Source found / Not checked yet mapping to red/yellow/green/grey. These colors encode priority, not truth. Expandable text legends explain both mappings. Claim evidence and Paper evidence badges identify the level explicitly without changing the shared assessment or ranking rules. Show in answer is available on all candidate cards, including those omitted from automatic highlighting.

See REQUIREMENTS_REVIEW.md for the assignment/critique audit, unresolved issues and items not verified (including final video and submission). Validation: 120 Node unit/mock tests pass, including an actual A renderer check and A/B source/candidate-card checks. Final visual verification in installed Chrome remains necessary.

## Assessment recovery and empirical claims (version 1.0.7)

Numeric empirical examples introduced by For example / For instance remain eligible; hypothetical student scenarios and summary/recommendation sentences are excluded. Original candidate text is preserved for highlights. Research-only context removes example introductions and study attribution (for example, A 2023 meta-analysis found that) so queries retain the intervention and outcome instead of publication-method words. Intervention modifiers are required in lexical matching; explicit adult/child or human/animal clashes are rejected. Unknown populations and unfamiliar paraphrases still need model/human review. Numeric values in a proposed whole-claim support quote must match the claim; lexical checks alone do not verify numerical interpretation.

AI assessment first requests a batch, then gives each missing/invalid source at most one individual retry in a fresh model session. All attempts share a 30-second budget per claim, with each attempt capped at 12 seconds (or the remaining budget). Successful assessments are preserved. Results record assessmentState and assessmentAttempts, distinguishing omitted sources, invalid JSON, malformed/mismatched entries, timeouts, model errors, unavailable AI, unsupported language and missing abstracts. Reasons appear on source cards in both views. These diagnostics identify the new run's failure mode, not the cause of older saved screenshots.

Retry unassessed AI (all relevant saved claims) and Retry AI assessment (one claim) use existing cached papers only. They do not call OpenAlex or redo completed source assessments. Re-analyze / Recheck still performs a fresh search. Sources without abstracts cannot be retried by AI and explain why. Grey results can remain if the model still fails; no support or contradiction is fabricated. Evidence cache v4 invalidates prior retrieval/assessment results; profile/local API credentials are unchanged.

Validation: 136 Node unit/mock tests, including bounded omitted-source retries, malformed output, timeouts, model failures, no-abstract states, preservation of completed judgments, actual A/B AI-only retry handlers without search dependencies, numeric examples, attribution-aware queries, modifier/population gates and numerical mismatch. Real Chrome model latency/coverage and live OpenAlex retrieval still require a pilot.


## Release candidate 1.0.8 — selective, exact highlights

For up to ten candidate claims, automatically check at most three. Longer answers retain the adaptive budget and maximum of eight; individual checks remain available. Near-duplicate filtering preserves different quantities, populations, directions and outcomes. Evidence Map now groups unselected, unsearched candidates under Other candidates; their original numbers and Show in answer actions are preserved.

Page highlights use an exact contiguous fragment within the exact original claim, removing only safe rhetorical framing (example prefixes, short labels and non-quantified generic research attribution). The full original claim remains on the card and is used for research/cache identity. Numerical attributions, qualifiers, negations, populations and trailing limitations stay intact. Complex mechanistic or multi-outcome sentences can remain long: this version does not claim semantic subclaim extraction. Approximate prefix matching is removed to avoid painting an edited answer as if it were the old claim.

Association words in an abstract no longer force Check first. Priority still follows importance × evidence weakness, possible contradictions and the absolute-wording adjustment. Each priority card explains its placement. Database facts, Automatic rule diagnostics (including quote-validation downgrades) and actual AI estimates have separate labels. A/B evidence colors and shared saved evidence are unchanged.

Routine search/AI counts are under Analysis details; errors open that section automatically. In-progress status and retry actions stay visible. Selection/cache version v5 prevents old automatic sets from being silently restored; Analyze the answer again after upgrading. A/B switching then reuses the new saved snapshot without rerunning analysis.

Validation: Node unit/mock and injected-text-node regression tests; see RELEASE_CHECKLIST.md. Installed Chrome appearance, Gemini Nano execution and OpenAlex response quality still require a live pilot. Do not describe this release candidate as a completed user evaluation or fully verified scientific checker.


## One-run result presentation (1.0.9)

While a check is running, both panels show progress instead of interim counts, cards and colored highlights. After the run ends, they display its results with an explicit finished or incomplete-search summary. A partially saved run resumes unfinished selected searches automatically on view opening/switching when no API cooldown is active; completed searches are preserved. A/B reuse a completed saved snapshot without searching again. External API failures cannot be hidden or treated as a finished check: Retry unfinished checks is shown only for remaining failed/blocked searches after the run, never as a required normal step. Completion refers to searches, not to independently verified findings or guaranteed full AI coverage. Native Chrome/network verification remains required.


## Consecutive numbering and overlapping preparation (1.0.10)

Selected claims display ① ② ③ in their order in the answer, identically in A/B and page marks. Priority sorting moves cards without changing their numbers. Remaining candidates receive the following display numbers; revealing/checking one does not renumber the selected set. Original internal IDs/cache identities and event routing are preserved. This supersedes earlier versions' display of source-candidate numbers such as 3/4/6.

The main analysis starts up to two searches concurrently and prewarms an unprompted model base while search runs. Later searches overlap sequential AI inference. Identical title/abstract queries share a raw publication-result promise within the current run, but each contextual claim still runs its own relevance filter and independent assessment. Failed queries are not retained as successes. A 429 stops new queued searches; already in-flight requests may settle. This does not bypass API cooldowns.

Prompt API requests use independent clones of the never-prompted warm base, then destroy each clone. If cloning is unavailable or fails, a fresh independent session is created. The base is closed at the end of the run; late warm-up creation is cleaned up after timeout. This avoids accumulating earlier claim/paper conversations. See Chrome documentation: https://developer.chrome.com/docs/ai/session-management and https://developer.chrome.com/docs/ai/prompt-api .

Depth is unchanged: up to three selected claims for 4–10 candidates, up to three relevant papers per claim, up to 1,500 abstract characters, the same schema/quote/outcome/population checks, 12-second per-request and 30-second per-claim AI budgets, and one individual recovery attempt per incomplete paper. OpenAlex retains its 20-second request timeout. AI inference remains sequential. No new cloud AI service or account is introduced.

Tests confirm overlap, request deduplication, independent clone lifecycle/fallback, preserved recovery/depth, and matching display numbers/navigation. These are controlled tests, not a measured Chrome/Gemini Nano speedup. Run the live pilot on the same answers and record elapsed time and assessed-paper counts before claiming a percentage improvement.


## Number badge appearance (1.0.11)

Restore plain decimal digits inside the existing styled page markers and card badges. Circled Unicode glyphs are no longer nested inside a second visual badge. Consecutive display numbering (1, 2, 3), shared A/B mapping, navigation and all search/session optimizations from 1.0.10 remain unchanged. This appearance revision supersedes the circled-glyph examples above.


## Population-aware source selection (1.0.12)

For research only, each selected claim can inherit an explicit adult/child/human population from the user's question when the claim omits it or uses broad human wording. Explicit populations in the claim are preserved. Display text, selection, numbers, cache identities within a version and A/B evidence sharing remain unchanged.

Retrieval and assessment now exclude explicitly animal/laboratory-titled papers for human claims, including guinea pigs and additional common species, even when the abstract's introduction refers to humans. Pediatric-only and adult-only titles are distinguished. A human trial can survive animal-background mentions if actual human enrollment/randomization is detectable. A source with unknown population can remain a topic candidate, but it cannot receive whole-claim support/opposition for a specific human target without population evidence in its record. Model judgments and existing intervention/outcome/quote guards are still required.

These are conservative lexical gates, not a complete biomedical population classifier. They can miss unfamiliar species/phrases and exclude mixed human/animal reviews or papers whose participants are only described in full text. Age, conditions, dose and generalization still need source/model/human review. A relevant human trial is not automatically sufficient evidence; labels remain preliminary.

Cache v6 intentionally discards prior saved source/evidence snapshots so the animal-paper result cannot reappear from the old cache. Analyze once after upgrade, then reuse that saved snapshot for both study conditions. API-key settings are unchanged. Three selected claims, up to three articles per claim, review depth and the performance optimizations remain unchanged. Controlled regression tests cover the screenshot's guinea-pig example, adult/child mismatches, human trials with animal background, unknown-population abstention and actual A/B question-context orchestration. Live Chrome/OpenAlex accuracy still requires a pilot.


## Missing-question fallback and diagnostics (1.0.13)

If the captured user question has no explicit population, research context now falls back to an explicit population in the complete current answer. The question still takes precedence; an explicit population in an individual claim is not overwritten. This covers missing user-message capture and generic follow-ups such as Answer broadly when the answer itself states adults. Without an explicit scope in either place, the system does not invent one. Unknown or mixed scopes remain a limitation.

Analysis details now displays the version from the running extension manifest and the actual captured question, or a missing-question notice. These help distinguish an outdated installation/saved result from missing DOM context; the screenshots alone did not establish the installed build or the precise live cause. Childhood is now recognized as child-only population wording. Cache v7 requires a fresh analysis to remove prior source lists. Appearance, numbering, selection/depth and search/session optimizations are unchanged.



## Evidence Map readability (1.0.14)

Only Concept A presentation changes. Its panel now scrolls as one document, with larger claim/source text. Summary counts, legends, diagnostics, all retry/analyze/demo actions, and each source's authors, abstract, method, reason, quote and note remain accessible in labeled disclosure sections. Claim numbers, Show in answer, source links, errors and exact evidence badges remain available. Concept B files and shared extraction, selection, retrieval, ranking, AI assessment, storage and highlighting code are unchanged; saved results retain the same cache namespace.

Install this build from the `concept-a-readable-panel` branch. Confirm 1.0.14 in Chrome and refresh the ChatGPT tab. Open More actions for a fresh analysis or retry; existing saved results do not require reanalysis for this presentation update. Source details & evidence opens the same metadata and excerpts previously shown inline.


## Attribution and academic-source fixes (1.0.15)

The shared claim selector keeps et al. plus its citation year in one sentence. Displayed text, author names and original numeric findings are preserved; named dated research attribution is stripped only from retrieval context. Academic searches retain GPA/academic performance as an explicit query outcome. Retrieval requires academic claims to match an academic outcome, and memory claims to match a memory/learning outcome, rather than accepting generic overlap such as sleep duration. These conservative English lexical gates can miss relevant paraphrases and do not prove scientific relevance or truth.

Concept B layout, priority computation and colors are unchanged. Both views use the shared corrected extraction/search. Cache v8 leaves older results stored but does not reuse them, so run Analyze once after installing 1.0.15 and refresh ChatGPT. Keep the existing private local OpenAlex key file in the extension folder. Then switch A/B using the saved new result without reanalyzing one condition.

Regression fixtures reproduce the dated-author splitting, sleep/weight versus GPA mismatch, irrelevant clinical case and sleep/memory mismatch, while retaining a matching GPA source. Live OpenAlex/Nano behavior still needs a pilot on the unchanged saved ChatGPT answer; there is no guarantee of specific evidence colors.
