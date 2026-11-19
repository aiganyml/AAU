# AAU Trust Checker (combined)

One Chrome extension with two interfaces for the HCI comparison:

- **Concept A — Evidence Map:** numbered claims, candidate research papers, and preliminary evidence labels.
- **Concept B — Verification Priority:** the *same* claims and research records, presented by checking priority.

Both use the same claim extraction, OpenAlex title-and-abstract retrieval, source assessments, DOI metadata checks and **shared per-answer Chrome storage**. Concept B's original red / yellow / green priority design is unchanged. Priority is a recommendation for *what to check first*, not evidence certainty.

## Install and use

1. Download the `fix-shared-claim-sentences` branch ZIP, unzip it and open `chrome://extensions` in Chrome.
2. Enable **Developer mode**, remove/disable any older versions, select **Load unpacked**, and choose the `AAU_Trust_Checker_Combined` folder.
3. Reload the ChatGPT tab after installing or updating the extension.
4. Open a completed answer on `chatgpt.com`; click the blue **Verify this answer** launcher (or the toolbar shield).
5. Choose Concept A or B to check the latest ChatGPT answer. Saved results for the same answer open immediately when available.
6. Use **Continue checking** to finish missing selected claims after an interruption. It is temporarily disabled during OpenAlex cooldown. **Analyze latest ChatGPT answer** deliberately refreshes all selected claims; **Back to options** switches concepts.
7. Click a numbered in-answer highlight to jump to its card; click **Show in answer ↗** on a card to flash the text in ChatGPT.

The shared claim filter skips setup instructions, grammar corrections, and status reports about the extension (including PR and button descriptions), while retaining empirical research claims. This is a heuristic, not a complete fact-versus-instruction classifier. Claims with too little meaningful English search terminology do not trigger OpenAlex; generic GitHub pull-request links are not scientific citations.

Only the selected research sentences go to OpenAlex for retrieval. For a dependent sentence such as “It can help…”, a conservative subject resolver uses the preceding claim’s explicit subject. The original sentence and number remain unchanged on screen. Ambiguous subjects are left unchecked rather than guessed. A publication match or DOI metadata match **does not prove** the claim. Without on-device Chrome AI the publication evidence stays grey, marked not assessed. Concept B can still assign its independent checking priorities.

## Code map

- `index.html`, `chooser.mjs`, `launcher.js`, `panel-open.mjs`, `background.js`: launcher, panel and concept selection.
- `a/`: Evidence Map cards and claim highlighting.
- `b/`: Verification Priority cards, priority colors, and shared claim selector (`b/claim-selection.mjs`).
- `research-search.mjs`: shared OpenAlex search with topical filtering and persistent 429 cooldown.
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

## Personal OpenAlex key (version 1.0.2)

Open **OpenAlex key** in the chooser or either view (or the extension’s Options in chrome://extensions). Sign in to OpenAlex, verify your email and copy the free API key from Settings → API key. Paste it into the password field and choose **Check and save key**. Validation calls only OpenAlex’s rate-limit endpoint; the old key is preserved if validation fails. Reopen the panel before continuing an interrupted check.

Both scientific searches and citation lookups send the saved key in an Authorization header to api.openalex.org. Keys are stored only in chrome.storage.local for this profile, separate from evidence caches; the settings page never renders the saved value. Removing a key restores anonymous access. Saving/removing a key clears the previous local cooldown because the authentication context changed; server-side limits still apply. No keys belong in this repository or chat. A free key does not guarantee unlimited or uninterrupted service.
