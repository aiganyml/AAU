# AAU Trust Checker A — Evidence Map v1.4

A standalone Chrome Manifest V3 side-panel extension for an HCI project. This folder can be installed directly in Chrome with **Load unpacked**; no npm build is required.

## Features
- Reads the latest answer from an open ChatGPT conversation when the user clicks **Analyze latest ChatGPT answer**.
- Extracts candidate factual claims; searches up to six automatically through the OpenAlex API.
- Retrieves metadata and abstracts; attempts preliminary claim–abstract comparison using Chrome's on-device LanguageModel API when available.
- Falls back to *topic matching only* when on-device AI is unavailable. **Topic matches are shown in neutral grey as `Topic match only · not assessed`, never green or yellow.** Topic similarity does **not** establish scientific support or contradiction.
- Shows **Source found** (green), **Limited evidence** (yellow), and **Possible contradiction** (red, model-based only) with explanations.
- Saves search results and preliminary assessments per ChatGPT conversation in Chrome local storage.
- Includes a distinctly labeled **Preview 3 colors (demo)** with simulated—not real—research findings.
- **New in v1.4:** extracts external links and DOI strings from the latest ChatGPT answer, independently of the OpenAlex source search.
- Looks up DOI, PubMed ID or OpenAlex work ID in the OpenAlex publication catalog, shows title, venue, authors, year, and a red **Retracted publication** warning when OpenAlex flags a retraction.
- External links without recognizable scholarly IDs are explicitly labeled **Link not verified** (no unsafe arbitrary website fetch); an unindexed DOI is inconclusive, not proof of fabrication.

## Install
1. Chrome → `chrome://extensions` → enable **Developer mode**.
2. Select **Load unpacked** and choose the `AAU_Trust_Checker_Combined` folder (the one containing `manifest.json`), then pick **Concept A** in the side panel.
3. Open a completed answer on `chatgpt.com`, preferably one that includes a DOI or linked scientific paper. Open the extension side panel and click **Analyze latest ChatGPT answer**.
4. Scroll below the claims to **Citations provided by ChatGPT**. A DOI lookup confirms publication metadata only—not that the cited study supports a claim.
5. To test: ask ChatGPT to cite a journal article with a DOI. Some ChatGPT citation UI elements are not ordinary links and may not be detected.

## Important limitations
- This is an HCI prototype, **not a scientific fact-checker**. Green means only *preliminary on-device AI alignment*, not independently verified support. Grey means *not assessed*, even if relevant papers were found.
- OpenAlex retrieves scientific publications; it does **not** judge factual correctness.
- On-device AI depends on Chrome version, model availability, OS, language, and computer requirements. Its judgments remain preliminary and can be incorrect.
- When on-device AI is absent, keyword overlap cannot assess support or contradiction: the result remains **grey, not assessed**. Existing saved topic-only results also display grey.
- During usability studies, check on-device AI availability on each laptop in advance; report whether participants used AI assessment or topic-only fallback so conditions are comparable.
- The demo is explicitly illustrative and is not based on actual study results.
- Only claim texts and citation IDs from the latest answer (not the entire conversation) are sent to OpenAlex upon user action.
- The extension reads from `chatgpt.com` and requests `api.openalex.org` only. Clicking an original paper link opens that site in a browser tab.
- Finding a DOI record does **not** prove that the author/title/year shown by ChatGPT is accurate unless those exact details are compared; this prototype displays catalog metadata alongside ChatGPT's original link.
- A source not indexed by OpenAlex may still be valid. Some plain-text references and citations rendered in a non-link browser widget may not be captured.

Original React/Figma project is preserved at the repository root; this standalone extension is located in a separate folder.
