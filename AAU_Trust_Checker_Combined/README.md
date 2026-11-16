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
