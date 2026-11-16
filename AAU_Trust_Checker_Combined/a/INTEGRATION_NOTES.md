# Integration notes for Urmi and the team

Current development branches:
- Concept A: citation-verification, now in AAU_Trust_Checker_Combined/a/
- Concept B: concept-b, now in AAU_Trust_Checker_Combined/b/
- Popup/chat: Urmi, React source at the repository root

The team agreed that Urmi will integrate the popup and both concepts. These are integration notes, not a completed integration.

## Concept A alignment completed
- A now captures the latest ChatGPT answer as paragraphs, list items, and table rows, plus the preceding user question.
- A uses the same structural claim extraction helper as B and collects up to 20 claims.
- Both select the eight claims most relevant to the question using the identical importance-score formula.
- A retains its original Evidence Map card layout and the original order of the extracted claims.
- Regression tests are in AAU_Trust_Checker_Combined/a/test/alignment.test.mjs.

## Still needed for a fair A/B user study
1. One shared snapshot and claim list. Extract once and pass identical claims to both concepts.
2. One shared OpenAlex retrieval and evidence evaluation. Independent requests and per-extension storage may otherwise return different papers and different assessments, even with identical queries.
3. One common evidence-status function. A's updated evidence engine always labels topic-only matching grey (Not assessed). B's copy can return yellow (Limited evidence) for a source without an abstract, despite AI being unavailable. B's priority module also aggregates evidence labels slightly differently. Align these before integrating.
4. Keep priority separate from evidence. B's red Check first is a review priority, not A's red Possible contradiction. These are different meanings.
5. Preserve A and B card designs and make entry point and navigation consistent. A found DOI is not proof of a claim.
6. Test both views with the same question, answer, sources and AI availability.

## Suggested merge process
- Create an integration branch from reviewed citation-verification changes.
- Import Concept B's separate folder and Urmi's popup/React changes; review conflicts carefully rather than overwriting files.
- Run all tests, install the extension with Chrome Load unpacked and test the complete workflow.
- Merge into main only after the team has validated it.

The two concept views are not guaranteed to display exactly identical evidence until shared fetching, evaluation and storage have actually been integrated.
