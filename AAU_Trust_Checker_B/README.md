# AAU Trust Checker B — Verification Priority v0.2

**Branch:** `concept-b` · **Owner:** Anika Anjum · Design decisions: [`DECISIONS.md`](DECISIONS.md)

A standalone Chrome Manifest V3 side-panel extension for the HCI project. It shows **which claims in a ChatGPT answer to check first**. No npm build is needed; load this folder in Chrome with **Load unpacked**.

Concept B uses the same evidence lookups as Concept A (Evidence Map). Only the presentation differs. See `DECISIONS.md` for every design decision and the reasons behind it.

## What it does
- Reads the latest ChatGPT answer **and the question it answers** when you click **Check this answer** (or **Analyze latest ChatGPT answer**).
- Reads the whole answer (skipping headings and source chips), drops non-claims such as advice, personal suggestions and examples, scores each claim's check-worthiness, and automatically searches OpenAlex for 8 claims chosen by check-worthiness × relevance across all parts of the answer (`claim-selection.mjs`, DECISIONS.md D29–D31). The rest are one click away.
- Compares each claim with each paper's summary using Chrome's built-in on-device AI, which must quote the exact sentence it relied on. Same code as Concept A.
- **Ranks the claims**: priority = importance to your question × weakness of the evidence.
  - **Check first**: weak, missing or conflicting evidence, or the claim states a cause while the papers only show an association.
  - **Consider checking**: some evidence, but limited or mixed, or only a keyword match.
  - **Source found**: Chrome's AI found a paper summary that supports the claim (not independently verified). Hidden under "Show N claims with sources found".
- Separates **Database check** facts (papers found, citation lookups, retractions) from **AI estimate / Automatic estimate** judgments.
- **Highlights each claim inside the ChatGPT answer** in its tier color with its number. Click a highlight to open its card; click **Show in answer** on a card to scroll to it.
- Card buttons: **View source**, **Recheck**, **This label looks wrong** (saved locally for the user study, never sent anywhere).
- Checks ChatGPT's own citations (DOI, PubMed, OpenAlex IDs; retraction flags). Same code as Concept A.
- A one-time tip on chatgpt.com points at the toolbar shield.

## Without Chrome's built-in AI
If the on-device AI is unavailable, papers are matched by keywords only. Keywords cannot tell "sleep improves grades" from "sleep does not improve grades", so these papers are shown grey as **Topic match only · not assessed**, never green, and a warning box explains why. Run user-study sessions on computers where Chrome's built-in AI works.

## How to test Concept B

### 1. Before you start
- **Google Chrome**, recent version. The side panel and Chrome's built-in AI need a current Chrome.
- **Check Chrome's built-in AI.** Open `chrome://on-device-internals` to see whether the model is downloaded. The extension also tells you: after an analysis, the panel says **"On-device AI is ready."** If it says the AI is not available or not installed yet, the extension still works, but papers are matched by keywords only and shown grey as "Topic match only". Use a laptop where the AI is ready for the user study.
- **Optional, for automated tests:** Node.js 18 or newer (`node --version`).
- No npm install or build step. The folder is loaded into Chrome as it is.

### 2. Load the extension
1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose this `AAU_Trust_Checker_B` folder (the one that contains `manifest.json`).
3. "AAU Trust Checker-B" appears with a blue shield and no red "Errors" button.
4. Pin it: puzzle-piece icon → pin **AAU Trust Checker-B**. If Concept A is also installed, hover over each shield to tell them apart.

**After pulling new code**, click **reload ↻** on the extension card, then reload the ChatGPT tab (⌘R / Ctrl+R) and reopen the side panel.

### 3. Demo test (about 5 minutes)
1. Open `chatgpt.com` and ask: *How does sleep affect health and academic performance?* Wait for the answer to finish.
   - **Expected:** a one-time tip at the top right points at the toolbar shield. (It only appears on tabs opened after the extension was loaded, and never again once you click "Got it" or open the panel.)
2. Click the blue shield → the **Verification Priority** side panel opens → click **Check this answer**.
   - **Expected:** "Searching and checking claim 1 of N…" for a few seconds per claim.
3. Read the panel.
   - **Expected:** one summary row counting Check first / Consider checking / Source found. Each card also shows its evidence label ("Evidence: …"), the same label Concept A would show.
   - A status line such as "On-device AI is ready. Checked the 8 claims most relevant to your question (of 14 found)…".
   - Red **Check first** cards are open at the top, yellow **Consider checking** cards below, green **Source found** claims behind "Show N claims with sources found", and any unchecked claims behind "Show N claims not checked yet".
4. Look at the ChatGPT answer.
   - **Expected:** each claim is highlighted in its card's color with a small number. Section headings and source chips (e.g. "NHLBI, NIH +1") are **not** highlighted.
5. Click a highlighted claim in ChatGPT → the panel scrolls to its card and outlines it in blue. On a card, click **Show in answer ↗** → ChatGPT scrolls to that claim and flashes it.
6. Open a card and check:
   - **Database check** rows (papers found in OpenAlex) and **AI estimate** rows (Chrome's AI judgment, or "Automatic estimate" without the AI).
   - Each paper shows its title link, authors · venue · year, and the AI's exact quote from the summary.
   - **View source** opens the paper; **Recheck** searches that claim again; **This label looks wrong** changes to "Thanks, noted" (saved locally only).
7. Click **How is this ranked?** to read the explanation.
8. Ask a second question (e.g. *What are the benefits of regular exercise?*) and click **Analyze latest ChatGPT answer**.
   - **Expected:** old highlights disappear and new ones appear for the new answer.
9. Click **Preview 3 colors (demo)** to see fake examples of all three evidence colors without any search; click **Back to real results** to return.

### 4. Things worth checking
- **A claim that says something *causes* something** (e.g. "sleep improves grades") while the paper only shows the two are *associated* should be **Check first**, with the reason "The claim states a cause, but the sources describe an association."
- **Without Chrome's AI** (any computer where the panel shows the orange "built-in AI is not available" box): nothing turns green; papers say "Topic match only · not assessed".
- **Same evidence as Concept A:** with both extensions installed, each B card's "Evidence: …" label should match A's label for the same claim (when Chrome's AI ran in both).

### 5. Automated tests
From this folder:
```
node --test test/*.test.mjs
```
Expected: all tests pass (27 at the time of writing). They cover Concept A's claim and citation tests, the ranking rules, the "same words, opposite finding" example, and claim extraction from a real ChatGPT answer.

### 6. Troubleshooting
| What you see | Why, and what to do |
|---|---|
| No tip on ChatGPT | The tab was open before the extension loaded, or the tip was already dismissed. Reload the tab; otherwise skip it. |
| "Open a ChatGPT conversation with a completed answer first." | The active tab is not chatgpt.com, or the answer is still being written. Click into the ChatGPT tab and try again. |
| Orange "built-in AI is not available" box | This computer or Chrome cannot run the on-device model yet. Results are keyword matches only (grey). Use another laptop for the study, or let Chrome finish downloading the model. |
| "OpenAlex request limit reached" | Too many searches in a short time. Wait a minute and click Recheck. |
| Some claims are not highlighted | Claims from table rows cannot be highlighted (their words are in separate cells). If ChatGPT re-renders the page, click Analyze again. |
| Panel looks unchanged after new code | Reload the extension at `chrome://extensions`, then reload the ChatGPT tab and reopen the panel. |

## Files
- `claim-selection.mjs` which sentences are claims and which get searched (new) · `priority.mjs` ranking (new) · `highlighter.mjs` highlights in ChatGPT (new) · `hint.js` first-time tip (new)
- `app.mjs` side panel (Concept B layout; data flow from Concept A)
- `citation-checker.mjs` identical to Concept A · `logic.mjs` Concept A's code plus `extractClaimsFromBlocks()` (D24) · `evidence-engine.mjs` identical except the no-AI label (D20)

## Limitations
Not a fact-checker. Green means Chrome's AI found a supporting paper summary, not that the claim is proven. OpenAlex may not index every paper; summaries can be missing; the AI can be wrong. Only claim sentences and citation IDs from the latest answer are sent to OpenAlex.
