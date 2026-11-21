> Current release: 1.0.8 (19 November 2026). Historical decisions below record the original design; D33 supersedes D11's keyword-triggered causal override and D8's global AI label. Current shared selection, cache and evidence rules are documented in the root README.

# Concept B (Verification Priority): decision log

Every decision made while building Concept B goes here, with the reason, so nothing is lost.
Newest decisions go at the bottom of each section. Open questions are listed at the end.

## Setup

**D1. Build on `citation-verification` (v1.4).** (2026-11-12)
The local `concept-b` branch was rebuilt from `origin/citation-verification`, which already contains everything in `chrome-extension` plus Aiganym's citation checks (DOI lookup, retraction flags) and improved claim extraction. Concept B's "Database check" signals depend on those checks.
The branch's upstream was removed, so `git push -u origin concept-b` creates a new `concept-b` branch and can never push into `citation-verification` by accident.

**D2. Concept B is a separate extension folder, `AAU_Trust_Checker_B/`.** (2026-11-12)
It started as a copy of `AAU_Trust_Checker_A/` and is named "AAU Trust Checker-B" (version 0.1.0). Concept A's folder is never edited from this branch.
Why: the team agreed to test each concept separately as a full workflow, and separate folders avoid merge conflicts with Aiganym and Urmi.
Update: both concepts now live in one extension, `AAU_Trust_Checker_Combined/` (`a/` and `b/`); the separate folders were removed.

## Consistency with Concept A (professor feedback)

**D3. B reuses A's evidence engine unchanged.** (2026-11-12)
`logic.mjs`, `evidence-engine.mjs` and `citation-checker.mjs` are byte-identical copies of A's files. B changes only how results are *presented*: ranking, highlights and labels.
Why: the professor noted that the Figma version showed all 5 sources verified in A but only 3 in B. Since the research question is about presentation, both concepts must start from the same evidence.
Rule: any bug fix to these three files goes into A's folder first and is then copied here, until the team moves them into a shared folder.

**D4. Each claim's evidence status is computed exactly the way A computes it.** (2026-11-12)
A's `claimStatus()` lives inside A's `app.mjs` and is not exported, so `priority.mjs` reimplements the same rules (`evidenceStatus()`), and a test checks they match. Labels: Not searched, No sources found, Possible contradiction, Limited evidence, Mixed / limited evidence, Source found.

## Ranking

**D5. Priority = importance to the question × weakness of the evidence.** (2026-11-12)
This matches the prototype's "How is this ranked?" text and the proposal.
- *Importance* (0.5 to 1.0): starts at 0.5, rises with how many of the user's question words the claim covers, plus a small bump for numbers or statistics. It never drops below 0.5, so no claim is ignored just because it shares few words with the question.
- *Weakness of evidence* (0 to 1): contradiction 1.0; no sources found 0.8; limited evidence 0.7; mixed evidence 0.45; source found 0.15. Additions: +0.15 when the source match is only a keyword match (on-device AI unavailable); +0.25 when the claim states a cause ("improve", "reduce", "prevent"…) but every source abstract only describes an association; +0.1 for absolute wording ("always", "never", "all"…). Capped at 1.0.

**D6. Three tiers: "Check first", "Consider checking", "Source found".** (2026-11-12)
Check first: score ≥ 0.5, or any possible contradiction. Consider checking: score ≥ 0.25. Otherwise the lowest tier.
The professor suggested renaming "Lower priority" to "Source verified" or similar. We use **"Source found"** rather than "Source verified" because Concept A's green label is "Source found" and A's README states green does *not* mean verified. "Verified" would overclaim and make A and B disagree again. *Confirm with the team (open question Q1).*

**D7. A claim can only land in the lowest tier if A would show it green.** (2026-11-12)
If A would show limited, mixed, no sources or contradiction, B shows at least "Consider checking". This keeps the two concepts from contradicting each other.

**D8. Signals are split into two groups.** (2026-11-12)
- *Database check*: facts from the OpenAlex catalog (how many papers were found, whether abstracts exist, citation lookups and retraction flags).
- *Estimate*: anything inferred (the on-device AI verdict, keyword matching, the cause-vs-association wording check). It is labelled "AI estimate" only when Chrome's on-device AI actually ran; otherwise "Automatic estimate".
Why: the proposal's key idea is keeping verifiable facts separate from AI judgment.

**D9. ChatGPT's own citations are treated at answer level for now.** (2026-11-12)
v1.4 extracts DOIs and links from the whole answer but does not record which sentence each belongs to, so B cannot reliably attach a citation to a claim. A retracted or unverifiable citation is shown as an answer-level warning. *Revisit (open question Q3).*

**D10. B reads the user's question too.** (2026-11-12)
The question is the last user message before the latest ChatGPT answer. If it cannot be read, importance falls back to 0.5 for every claim and ranking depends on evidence alone.

## Decisions confirmed by Anika (2026-11-12)

**D11. A cause-vs-association gap always goes to "Check first".** (2026-11-12)
When the claim says something *causes* an effect but every source abstract only shows the two *go together*, the claim is placed in "Check first" regardless of its score. This matches the Figma prototype, where the sleep-and-grades claim was "Check first". (Applied as the default; Anika can reverse it.) Resolves Q5.

**D12. Lowest tier is named "Source found", consistent with Concept A.** (2026-11-12)
Confirmed by Anika. Resolves Q1. "Source verified" is not used, because the tool finds related papers but does not verify that the paper supports the claim.

**D13. Checking depth: abstracts only, exactly as Concept A does.** (2026-11-12)
Confirmed by Anika. B uses only OpenAlex abstracts and Chrome's on-device AI (or keyword fallback), the same as A. Full-text checking of open-access papers is a possible later extension, not part of this version.

**D14. Branch base question sent to Aiganym.** (2026-11-12)
Anika asked Aiganym whether `citation-verification` is the right base. Waiting for her answer before pushing (Q2).

## Side panel design (Phase 2)

**D15. The header and main button are the same as Concept A.** (2026-11-12)
Same shield, title row, "Analyze latest ChatGPT answer" link and demo link, in the same place and style. Why: the professor found B's "Back to options" hard to find because it was designed differently from A.

**D16. One clear "Check this answer" button on the empty screen.** (2026-11-12)
Before anything is analyzed, the panel shows a short explanation and one large button. Why: professor feedback that users should not need instructions.

**D17. The summary shows two rows: Concept A's evidence totals, then the priority tiers.** (2026-11-12)
Row 1 ("Evidence, same as Evidence Map") uses exactly A's counting. Row 2 ("Where to check") counts the tiers. Each card also shows its A evidence label ("Evidence: Source found"), so a claim never shows different evidence in A and B. *See open question Q6.*

**D18. Card behaviour.** (2026-11-12)
"Check first" cards open by default. "Consider checking" cards are closed and open on click. "Source found" claims are hidden behind "Show N claims with sources found". Cards keep the claim's original number from the answer (e.g. "2 · Check first"), as in the Figma prototype, so they can later match the highlights in ChatGPT. Each open card shows Database check and estimate rows, the source papers (with the AI's exact quote when available), and View source / Recheck / "This label looks wrong".

**D19. "This label looks wrong" is saved locally only.** (2026-11-12)
It stores the time, claim, tier and evidence label in Chrome storage (`aau-trust-checker-b:label-feedback`, last 500 entries) for the user study. Nothing is sent anywhere.

## Chrome's built-in AI (agreed in the team chat, 2026-11-12)

**D20. Without Chrome's built-in AI, a matching paper is grey "Topic match only", never green.** (2026-11-12)
Anika's example: for the claim "sleep makes grades better", the keyword fallback would mark both "Sleep makes grades better" and "Sleep does not make grades better" as "Source found", because they share the same words. So without the AI:
- each paper that matches by keywords shows "Topic match only · not assessed" (grey);
- a claim whose papers are only keyword matches shows "Topic match only" and is ranked at least "Consider checking";
- the evidence summary adds an "N topic match only" chip;
- a warning box explains that Chrome's built-in AI is not available and results are keyword matches only.
Green "Source found" now means Chrome's on-device AI judged at least one paper summary as supporting the claim, with an exact quote.
This changes one label function in B's copy of `evidence-engine.mjs` (`statusDisplay`). It is the only intentional difference from Concept A's shared files (exception to D3). A test reproduces Anika's opposite-finding example.

**D21. The user study runs on computers where Chrome's built-in AI works.** (2026-11-12)
Chrome's AI (Gemini Nano) is built into Chrome, not an extension. Chrome downloads it on first use, and only on computers that meet its hardware requirements, so it cannot be made a hard install requirement for every user. Instead, study sessions use laptops where it is confirmed working. No cloud AI backup for now; revisit if the team needs it.

## Highlights and first-time help (Phase 3)

**D22. Claims are highlighted inside the ChatGPT answer.** (2026-11-12)
After analysis, each claim in the latest answer gets a background in its tier color (red Check first, yellow Consider checking, green Source found, grey not checked yet) and a small number badge. Clicking a highlight opens and scrolls to its card in the side panel; each card has "Show in answer" to scroll back. Highlights are cleared and redrawn on every new analysis. Matching ignores spacing, quote-style and case, works across bold text, and falls back to the first 40 characters of a claim. If ChatGPT re-renders the page, highlights can disappear; running the check again restores them. This is what makes B different from A, as in the Figma prototype.

**D23. One-time tip on chatgpt.com and a shield toolbar icon.** (2026-11-12)
Professor feedback: users did not know to click the verify icon. A small tip appears at the top right of chatgpt.com pointing at the toolbar ("Click the blue shield…", plus how to pin it). It disappears after "Got it" or once the side panel has been opened, and never comes back. The extension now has a real blue shield icon (16–128 px PNGs drawn from the project's shield) instead of Chrome's default letter icon. Added a content script (`hint.js`) for chatgpt.com only; no new permissions.

## Real ChatGPT answers (found during Anika's walkthrough)

**D24. B reads claims from the answer's structure, not plain text.** (2026-11-12)
Found in the first real test: for Anika's sleep answer, the shared text splitter returned only 2 "claims", and both were section headings ("2. How sleep affects academic performance", "3. What scientific research says"). ChatGPT's page text keeps heading numbers but not bullet symbols, so the splitter mistook the numbered headings for the list.
Fix (B only): the page reader now collects the text of each paragraph, list item and table row ("Memory: Consolidates…"), and leaves out headings, table headers, footnote numbers and source chips such as "NHLBI, NIH +1". A new function `extractClaimsFromBlocks()` in B's `logic.mjs` splits those into sentences. Concept A's `extractClaims()` is unchanged and is still used as a fallback.
Known limits: table-row claims get cards but cannot be highlighted (their words sit in separate cells). ChatGPT's source chips are buttons without links, so they are not checked as citations.
*For Aiganym:* Concept A has the same problem; she can copy the page-reader code and `extractClaimsFromBlocks()` (see Q8).

**D25. Up to 20 claims are collected; the 8 most relevant to the question are checked automatically.** (2026-11-12)
Long answers have many sentences. Checking only the first ones missed the parts that answer the question (in Anika's test, the npj study findings came after the 10-claim cut-off). B now collects up to 20 claims and automatically checks the 8 with the highest importance to the question (same importance score as the ranking, D5). The rest appear under "Show N claims not checked yet", each with a "Find & assess sources" button. Concept A checks the first 6 in order; this difference is about which claims are searched first, not about the evidence.

**D26. The whole side panel scrolls, not just the card list.** (2026-11-12)
Found in Anika's second real test: in a normal-height Chrome window, the header and summaries filled the panel and Concept A's layout (only the card list scrolls) squeezed the cards to two thin lines. B now scrolls the whole panel, so cards always have room. Concept A's layout is unchanged.

**D27. README includes a full "How to test Concept B" guide.** (2026-11-12)
Requested by Anika so teammates can test without asking: prerequisites (Chrome, checking the built-in AI, optional Node.js), loading and reloading the extension, a 9-step demo test with expected results, key behaviours to check (cause vs association, no-AI grey labels, same evidence as A), automated tests, and a troubleshooting table based on what happened in the first real tests.

**D28. Removed the "Evidence (same as Evidence Map)" summary row.** (2026-11-12)
Anika's call after the real test: it duplicated Concept A's information, and showing "source found" in two rows with different counts was confusing (Q6). The panel now shows one summary row: Check first / Consider checking / Source found. Consistency with A is kept on each card, which still shows its A evidence label ("Evidence: Mixed / limited evidence", etc.). Replaces the two-row summary in D17. Resolves Q6.

## Better claim selection (branch `concept-b-claim-selection`, 2026-11-14)

Anika: the old selection (word overlap with the question, first 20 sentences) picked advice and lead-ins and missed checkable facts. New file `claim-selection.mjs`, self-contained so Concept A can copy it and both concepts pick the same claims. Replaces the selection part of D24–D25. Plain text rules only: a few milliseconds per answer, no extra searches.

**D29. Filter out non-claims.** Trims greetings, emoji and lead-ins ("Yes! 🌞", "But here's the catch:"), then drops instructions ("Avoid caffeine…", "Exercise regularly…"), personal suggestions ("For you, I'd suggest…"), obligations ("you must…"), lead-ins and summaries ("Here's why…"), and made-up examples ("For example, a student…").

**D30. Score check-worthiness** (0–1, like fact-checking tools such as ClaimBuster): points for numbers or statistics, cause-and-effect wording, comparisons, references to research, health or science topics, and strong or absolute wording; small deductions for personal framing ("you/your" with no effect or research) and chatty words ("really"). Claims scoring under 0.3 are not searched automatically.

**D31. Cover the whole answer.** Every sentence is scored (up to 30 claims shown). The page reader tags each block with the part of the answer it belongs to (a heading, a new list or table, or returning to paragraphs starts a new part). The 8 searched claims are chosen by check-worthiness × relevance to the question, taking the best claim from each part first, then the next best overall.

Tested on Anika's two real answers (`test/claim-selection.test.mjs`, 5 new tests, 27/27 pass). Waking-up answer: 7 of 8 claims checked (only "You get uninterrupted time to plan your day" skipped); advice and the "I'd suggest" sentence dropped. Sleep answer: the tips and the "For example" sentence dropped; the 2019 study, the 25% finding and the 2026 meta-analysis are now searched. End-to-end on a fake page shaped like the waking-up answer: 8 claims, 7 checked, all highlighted, no errors.

*For Aiganym:* to keep A and B identical, Concept A can copy `claim-selection.mjs` and the page-reader change (`parts`) from B's `app.mjs`.

**D32. Highlight fix for bold text on real ChatGPT.** Anika's real chat showed "0 of 8 claims are highlighted". Cause: ChatGPT wraps bold words in elements styled `display: contents`, and `highlighter.mjs` added a space after every text node whose parent was not `inline`, so the page text read "circadian rhythm . it" and no claim matched. Now a space is added only when the text moves into a different block (paragraph, list item, heading); inline and `display: contents` wrappers are ignored. Tested on a fake page with bold labels inside `display: contents` spans: 4 of 4 claims highlighted (the bold claim was missed before); 27/27 tests pass. Concept A's code does not have this line. Urmi's copy (`Urmi_popupextension: AAU_Trust_Checker/concept-b/highlighter.mjs`) still has the old line, so it picks up the fix once B moves there with `git mv`.

## Open questions

- ~~**Q1.**~~ Resolved by D12.
- **Q2.** Confirm with Aiganym that `citation-verification` is the right base before pushing.
- **Q3.** Should citations be matched to individual claims (needs a change to the shared extraction code)?
- **Q4.** A and B are separate extensions, so they keep separate local storage and each runs its own OpenAlex search. OpenAlex's reranking could occasionally return different papers between runs. Should the team share one cache, or accept this for the study?

- ~~**Q5.**~~ Resolved by D11. Threshold tuning. In the first dry run (below), the grades claim scored 0.41 and landed in "Consider checking", while the Figma prototype showed it as "Check first". Should a cause-vs-association mismatch push a claim straight to "Check first"?

- **Q7. Action for Aiganym:** apply the D20 change to Concept A's `statusDisplay` too, otherwise A shows green and B shows grey for the same keyword-only results (the professor's consistency issue again).

- **Q8. Note for Aiganym (shared claim splitter), now fixed in B by D24:** on real ChatGPT pages, list items have no "•" in the page text, so `extractClaims()` treats the answer as prose. For the exercise answer it returns 8 claims, including the intro sentence and the closing advice, instead of the 5 benefits. Not changed here (D3); affects A and B equally.

## Checkpoint log

**Checkpoint 1 (2026-11-12): ranking logic.** 19/19 tests pass (10 of Aiganym's, 9 new in `test/priority.test.mjs`).
Dry run on the Example 2 sleep answer, using real abstracts from the Rasch & Born, Lim & Dinges, Okano et al., Besedovsky et al. and Palmer & Alfano papers. The run used keyword matching only, because the test sandbox cannot reach OpenAlex or Chrome's on-device AI:
1. "Consistent, high-quality sleep can improve learning and academic performance." Consider checking, score 0.41. Flagged: claim states a cause, the source shows an association.
2. "Getting enough sleep supports memory consolidation and concentration." Consider checking, score 0.26. Concept A shows "Mixed / limited evidence".
3. "Sleep also plays an important role in immune function and emotional regulation." Source found, score 0.17.
A's shared claim extraction keeps "immune function and emotional regulation" as one sentence, so it is one claim. That is consistent with A and was not changed.

- ~~**Q6.**~~ Resolved by D28. "Source found" appeared twice with different counts. In the test, Evidence row says "2 source found" (same as A) but Where-to-check row says "1 source found", because the grades claim has a source but was moved to "Check first" (D11). This is honest, but it may confuse users the same way the professor described. Options: keep both rows; or show only the priority row; or rename the bottom tier (would reverse D12).

**Checkpoint 2 (2026-11-12): side panel.** Rendered in a test browser with a simulated ChatGPT answer (Example 2, sleep) and simulated OpenAlex results built from the real papers. No errors. Result: claim 2 (grades) Check first with the cause-vs-association flag; claim 1 (memory) Consider checking, A evidence "Mixed / limited"; claim 3 (immune and emotion) Source found, hidden until "Show 1 claim with sources found". Evidence totals match A (2 source found, 1 limited, 0 contradiction). 19/19 tests pass.

**Checkpoint 3 (2026-11-12): no-AI labels.** 21/21 tests pass. Rendered twice in a test browser with the sleep example. Without the AI: no green anywhere; 2 claims "Topic match only", warning box shown; grades claim still Check first (cause vs association). With a simulated on-device AI: 2 source found, 1 limited, matching Concept A's counting; the AI's exact quote appears on the source card.

**Checkpoint 4 (2026-11-12): highlights, tip, icon.** 21/21 tests pass. Highlights tested on a fake ChatGPT page with both example answers: sleep 3/3 claims highlighted (three claims in one paragraph), exercise 8/8 (bold labels inside claims), re-running leaves no duplicates, clicking a badge sends the open-card message. A first version broke when two claims shared one paragraph; fixed by planning all highlights before changing the page. The full extension was loaded in a test Chrome: it installs without errors, the tip appears on a chatgpt.com page, "Got it" removes it and it stays gone after reload, and the side panel opens with no errors.

**Checkpoint 5 (2026-11-12): first real test + fix.** Anika's real test showed Chrome's on-device AI is ready on her Mac and highlights render on real chatgpt.com, but only 2 headings were found as claims. After D24–D25, an end-to-end test (the real side panel driving a fake ChatGPT page built like her answer: numbered headings with footnotes, bulleted bold labels, a source-chip button, a table) found 14 claims, checked the 8 most relevant including the npj study findings, highlighted 12 of 14 in the page, and clicking a highlight opened its card. 22/22 tests pass, including one built from her real answer.

## Professor feedback still to address (Phase 2–3)

- ~~Users should not need instructions~~ addressed by D16 and D23.
- ~~Back control hard to find~~ addressed by D15. ~~Same totals as A~~ addressed by D17 (see Q6).



**D33. Conservative priority and selective exact spans (2026-11-19).**
An association word anywhere in an abstract is insufficient to infer study design or a cause-versus-association mismatch. Remove that automatic override; retain the importance × weakness score and contradiction/absolute-wording rules. An explicit per-card priority reason describes why to inspect the claim without declaring it false. Database check, Automatic rule and AI estimate signals distinguish provenance; running the model does not turn all rules into AI judgments. Quote-validation downgrades are automatic rules.

Both concepts select at most three claims automatically when there are up to ten candidates. Longer answers retain an adaptive maximum of eight. Safe rhetorical-prefix trimming changes only the exact page span; cards, numbers, research and cache preserve the full original text. No meaning-bearing limitation is deleted to make a shorter highlight. Complex sentences may remain long. Details of searches/assessment counts are expandable, errors open automatically, and unselected candidates remain available for individual checks.
