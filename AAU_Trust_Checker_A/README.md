# AAU Trust Checker A — Evidence Map v1.3

A standalone Chrome Manifest V3 side-panel extension for an HCI project. This folder can be installed directly in Chrome with **Load unpacked**; no npm build is required.

## Features
- Reads the latest answer from an open ChatGPT conversation when the user clicks **Analyze latest ChatGPT answer**.
- Extracts candidate factual claims; searches up to six automatically through the OpenAlex API.
- Retrieves metadata and abstracts; attempts preliminary claim–abstract comparison using Chrome's on-device LanguageModel API when available.
- Falls back to *topic matching only* when on-device AI is unavailable. Topic matching does **not** establish scientific support or contradiction.
- Shows **Source found** (green), **Limited evidence** (yellow), and **Possible contradiction** (red, model-based only) with explanations.
- Saves search results and preliminary assessments per ChatGPT conversation in Chrome local storage.
- Includes a distinctly labeled **Preview 3 colors (demo)** with simulated—not real—research findings.

## Install
1. Chrome → `chrome://extensions` → enable **Developer mode**.
2. Select **Load unpacked** and choose this `AAU_Trust_Checker_A` folder (the one containing `manifest.json`).
3. Open a completed answer on `chatgpt.com`, open the extension side panel, and click **Analyze latest ChatGPT answer**.

## Important limitations
- This is an HCI prototype, **not a scientific fact-checker**. Even green means *a potentially relevant publication was found*, not independently verified.
- OpenAlex retrieves scientific publications; it does **not** judge factual correctness.
- On-device AI depends on Chrome version, model availability, OS, language, and computer requirements. Its judgments remain preliminary and can be incorrect.
- When on-device AI is absent, no automatic red contradiction judgments are made.
- The demo is explicitly illustrative and is not based on actual study results.
- Only claim texts—not the entire ChatGPT conversation—are sent to OpenAlex upon user action.
- The extension accesses `chatgpt.com` and `api.openalex.org` only.

Original React/Figma project is preserved at the repository root; this standalone extension is located in a separate folder.
