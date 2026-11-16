# AAU Trust Checker (combined)

One Chrome extension with two interfaces for the HCI comparison:

- **Concept A — Evidence Map:** numbered claims, candidate research papers, and preliminary evidence labels.
- **Concept B — Verification Priority:** the *same* claims and research records, presented by checking priority.

Both use the same claim extraction, OpenAlex title-and-abstract retrieval, source assessments, DOI metadata checks and **shared per-answer Chrome storage**. Concept B's original red / yellow / green priority design is unchanged. Priority is a recommendation for *what to check first*, not evidence certainty.

## Install and use

1. Download the `a-uses-b-claim-selection` branch ZIP, unzip it and open `chrome://extensions` in Chrome.
2. Enable **Developer mode**, remove/disable any older versions, select **Load unpacked**, and choose the `AAU_Trust_Checker_Combined` folder.
3. Reload the ChatGPT tab after installing or updating the extension.
4. Open a completed answer on `chatgpt.com`; click the blue **Verify this answer** launcher (or the toolbar shield).
5. Choose Concept A or B. Each concept first opens its own **separate start screen** with a large blue **Check this answer** button; it does not begin searching until the participant clicks it.
6. Press **Check this answer** to show saved results for this *same answer* (when available), or to start a fresh OpenAlex search. On the results screen, the blue start button is gone; **Analyze latest ChatGPT answer** is a smaller text action for an explicit refresh. Use **Back to options** to switch concepts.
7. Click a numbered in-answer highlight to jump to its card; click **Show in answer ↗** on a card to flash the text in ChatGPT.

The shared claim filter skips setup instructions, grammar corrections, and status reports about the extension (including PR and button descriptions), while retaining empirical research claims. This is a heuristic, not a complete fact-versus-instruction classifier. Claims with too little meaningful English search terminology do not trigger OpenAlex; generic GitHub pull-request links are not scientific citations.

Only the selected claim sentences go to OpenAlex for research retrieval. A publication match or DOI metadata match **does not prove** the claim. Without on-device Chrome AI the publication evidence stays grey, marked not assessed. Concept B can still assign its independent checking priorities.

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
