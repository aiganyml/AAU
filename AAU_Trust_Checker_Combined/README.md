# AAU Trust Checker (combined)

One Chrome extension that contains both concepts, for the user study:

- **Concept A, Evidence Map** (`a/`), copied from `AAU_Trust_Checker_A`
- **Concept B, Verification Priority** (`b/`), copied from `AAU_Trust_Checker_B`

The concept code is unchanged apart from the three small edits listed below.

## How it works for a participant
1. On chatgpt.com, once there is an answer, a blue **Verify this answer** button appears at the bottom right of the page.
2. Clicking it (or the blue shield in the toolbar) opens the side panel with two cards: Concept A and Concept B, each with a short description.
3. Clicking a card opens that concept. **Back to options** (top right) returns to the two cards.

The button hides while the side panel is open and comes back when it is closed, including after a page refresh.

## Install
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Turn off or remove the separate `AAU Trust Checker-A` and `AAU Trust Checker-B` extensions if they are loaded, so only one shield shows.
3. Click **Load unpacked** and choose this `AAU_Trust_Checker_Combined` folder.
4. Pin **AAU Trust Checker** from the puzzle-piece menu.

Needs Chrome 116 or newer (the button opens the side panel from the page).

## What was added around the concepts
- `manifest.json`, `background.js`: one extension, one icon; the background script opens the side panel when the page button is clicked.
- `index.html`, `chooser.css`, `chooser.mjs`: the screen with the two concept cards.
- `launcher.js`: the **Verify this answer** button on chatgpt.com (replaces Concept B's toolbar hint).
- `panel-open.mjs`: tells that button when the side panel is open.
- `nav.css`: the **Back to options** link.
- `clear-highlights.mjs`: removes Concept B's in-page highlights when the panel shows the chooser or Concept A.

## Edits inside the copied concepts
- `a/index.html`, `b/index.html`: added the **Back to options** link; `a/index.html` also loads `clear-highlights.mjs`.
- `b/logic.mjs`: Concept B saves its results under its own storage key, so A and B never read each other's saved results.
- Removed from the copies: each concept's own `manifest.json` and `background.js`, and `b/hint.js`.


## Concept A in-answer navigation

Concept A now highlights identified claims in the ChatGPT answer, with numbered markers that jump to the matching Evidence Map card. Each A card also shows **Show in answer** when its text was successfully highlighted, so participants can move in both directions. A uses **evidence-status** colors (red = possible contradiction, yellow = limited, green = preliminary support, grey = not assessed), *not Concept B's priority tiers*. Highlights from one concept are cleared when another concept is opened. The original Evidence Map card styling is retained.

## Research retrieval safety

Both views now use the same title-and-abstract OpenAlex query and a conservative local topical filter, to avoid presenting publications matched only by broad full-text keywords (e.g. a disaster-recovery article for a claim about sleep recovery). A paper not returned by this heuristic has **not** been disproven; the prototype may miss genuinely relevant work. No abstract-based keyword match proves claim support.

On OpenAlex HTTP 429, both views stop further claim searches and show the rate-limit error. A shared local cooldown prevents rapid repeat requests. Requests that fail are **not** presented as successful searches.

When testing this update, click **Analyze latest ChatGPT answer** to refresh results; old cached papers may otherwise still appear.

This remains two concept views with *separate* result storage. A shared A/B evidence cache is a separate integration requirement before the formal comparative user study.
