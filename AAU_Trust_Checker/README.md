# AAU Trust Checker — combined extension

One Chrome side-panel extension that contains both concepts. No npm build is needed.

## What the user sees
1. On `chatgpt.com`, a one-time tip points at the toolbar shield and has a **Verify now** button that opens the side panel.
2. The side panel opens on a home screen with two options and a short description of each:
   - **Concept A — Evidence Map**
   - **Concept B — Verification Priority**
3. Clicking an option opens that concept. **‹ Back to options** at the top returns to the home screen.

## Install
1. Chrome → `chrome://extensions` → turn on **Developer mode**.
2. Click **Load unpacked** and choose this `AAU_Trust_Checker` folder (the one containing `manifest.json`).
3. Remove or turn off the separate "AAU Trust Checker-A" and "AAU Trust Checker-B" extensions, so there is only one shield in the toolbar.
4. Reload any open ChatGPT tab.

To see the tip again after it has been dismissed, remove the extension and load it again.

## How this folder is put together
- `home.html`, `home.css`, `home.js` — the home screen and the "Back to options" bar.
- `hint.js` — the tip shown on chatgpt.com. `background.js` opens the side panel when **Verify now** is clicked.
- `concept-a/` — an unchanged copy of the runtime files from `AAU_Trust_Checker_A/` (branch `citation-verification`).
- `concept-b/` — an unchanged copy of the runtime files from `AAU_Trust_Checker_B/` (branch `concept-b`).

The concept folders are copies. When Concept A or B changes in its own folder, copy the changed files here again. Tests stay in the original folders.

## Known limits
- Both concepts save their paper lookups under the same key per ChatGPT conversation, so the second concept opened reuses the papers the first one found. Each concept still extracts and labels claims with its own copy of the code; see `AAU_Trust_Checker_A/INTEGRATION_NOTES.md` for the remaining differences.
- This is an HCI prototype, not a scientific fact-checker. The limitations in each concept's own README still apply.
