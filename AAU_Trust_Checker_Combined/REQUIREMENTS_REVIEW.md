# Implementation and evaluation-plan review — 19 November 2026

Reviewed build: 1.0.13 on `fix-shared-claim-sentences`.
Sources: `HCI-ProjectImplementationEvaluation-Fall26 (1).pdf` (assignment, pp. 1–3) and `annotated-HCI_Project_Implementation_ACM_Format_Group_AAU-1.pdf` (team report, sections 2–5). Reported critique points come from the team's section 2.2; no separate instructor critique document was available. This is a review, not a grade or a claim that all requirements have passed live validation.

## Color/status contract from the report

| Location | Green | Yellow | Red | Grey |
| --- | --- | --- | --- | --- |
| A: claim evidence and its page highlight | Source found: all listed papers assessed as supporting | Limited or mixed evidence | Possible contradiction | Partially assessed, topic match only, not checked, or no sources found; exact label distinguishes these |
| A/B: individual paper evidence | Preliminary source support | Limited evidence | Possible contradiction | Topic match only or not assessed |
| B: priority header and page highlight | Source found: eligible lowest checking priority | Consider checking | Check first | Not checked yet |

A paper's verdict does not automatically become the entire claim's verdict. A grey partially assessed claim can contain a yellow or green assessed paper. A B priority color is not an evidence-strength verdict. Publication existence or a matching DOI is not support or scientific verification.

Build 1.0.6 replaces A's priority counters with claim-evidence counters, adds expandable text legends to both panels, and names claim-versus-paper badges explicitly. It also exposes Show in answer for candidates that were not automatically highlighted. Evidence judgments, ranking thresholds and selective numbering are unchanged.

## Four critique points reported in section 2.2

| Point | Status | Evidence / remaining check |
| --- | --- | --- |
| Same evidence in A and B | Implemented structurally; live comparison still required | Both share selection, retrieval, assessment, labels and answer-keyed cache. Reuse a single saved snapshot and do not rerun Analyze between study conditions. Screenshots with different counts cannot establish identical-snapshot behavior. |
| Replace misleading Lower priority | Implemented | B uses Source found; the report explains why it avoids Source verified. It requires every listed paper to have supporting evidence. |
| Find Back to options consistently | Implemented in existing UI | Shared header navigation is present in both concepts. Retest after loading the new build. |
| Make entry workflow discoverable | Implemented; final live pilot required | In-page Verify this answer, chooser and automatic start/saved-results restoration exist. Live reliability still needs testing. |

## Assignment requirements

| Requirement | Finding |
| --- | --- |
| Programmed interactive prototype usable for evaluation | Implemented prototype; partial AI assessment and retrieval quality remain material pilot issues. Unit tests do not establish reliable live assessment. |
| ACM double-column report, 5–10 pages excluding appendix | The supplied report uses two columns and its main sections/references end before/at the appendix on page 7; the main text falls within the page range. |
| Introduction: users, problem, importance, solution | Present in section 1. |
| Initial design and changes responding to critique | Present in section 2, including four reported critique points. |
| System: functionality, technical detail, reproducibility | Present in section 3, but stale relative to the current build: branch, key configuration, selection budget, duplicate handling, query construction, assessment guards and color legends must be updated. |
| Implementation status: completed and incomplete central features; completion estimate | Present in section 4 with an 80% estimate, but the remaining-work list needs the observed partial AI responses, selection errors, retrieval limitations and pending pilot. A percentage is an estimate, not measured reliability. |
| Population and recruitment | Section 5.1 specifies approximately 15 USF graduate students, eligibility and recruitment channels. |
| Graduate participation target: at least 3 evaluations per team member | Three members imply at least 9 evaluations in the final-project study. The plan for approximately 15 participants exceeds that planned minimum. The assignment explicitly asks for a plan at this stage, not a completed user study. |
| Primary/secondary hypotheses with nulls | H1/H2 primary and H3/H4 secondary, with corresponding null hypotheses, are present in section 5.2. |
| Replicable procedure; within/between subjects; equipment/location/time | Section 5.3 describes within-subjects, counterbalanced order, the same ChatGPT response, six timed stages totaling about 30 minutes, Chrome/computer and a quiet study room. Add an explicit rule to freeze/reuse identical evidence across conditions and handle model/API failure without changing one condition alone. |
| Primary/secondary metrics, quantitative measures, interview questions | Section 5.4 names SUS, TAM, Raw NASA-TLX and the prioritization item; section 5.3.2 lists six post-study interview questions; section 5.5 gives paired statistics. For stronger reproducibility, provide the actual questionnaire forms/scoring instructions and any additional clarity/preference items mentioned in the procedure. |
| Video: 4–5 minutes, title/group/member names, users/problem/importance, evaluation screen, majority functional demo, common format | Not verified: no final video was reviewed for this check. |
| Peer evaluation | Not verified for submission: a prepared form or file does not establish that every member submitted the separate individual assignment. |

## Material unresolved issues

- Live screenshots show partial AI assessment. Build 1.0.7 adds bounded individual recovery, per-source failure reasons and AI-only retry of saved papers. This does not establish why an older run failed or guarantee full coverage; a new live pilot must measure completion and latency.
- Build 1.0.7 fixes the tested For example numeric-claim exclusion and Overall summary/recommendation admission. Added regression tests preserve empirical numbers while excluding hypothetical student examples. General rule-based extraction still has limits.
- Build 1.0.7 requires intervention modifiers, rejects explicit adult/child and human/animal population clashes, and resolves study attribution before search. Related but insufficiently specific populations/interventions can still pass lexical gates; these cannot establish semantic support.
- Claims can contain several outcomes/mechanistic steps; a quoted result may support only a subset. Such cases must remain limited or incomplete.
- ChatGPT citation chips may not expose a DOI/PMID/URL to the reader. Zero inspected citations despite a visible chip requires inspection, not an assumption that the source was checked.
- Claim-level attachment of ChatGPT citations, automatic interaction logging, other chatbot platforms and full-text evidence checking are already declared unimplemented/out of scope in section 4.2. These must not be reported as completed features.
- Final integration into main and a live pilot remain outstanding. This review does not merge branches or certify video/submission completion.


## Release candidate 1.0.8 review

- Automatic selection is now capped at three for up to ten candidates. A and B share this choice and original numbering. A folds unselected/unsearched candidates into Other candidates instead of putting them before the selected evidence.
- Exact display spans remove only rhetorical prefixes; original cards retain qualifiers, quantities and populations. No arbitrary clause truncation or model-generated span is used. Complex sentences can still be long; semantic atomic-claim extraction is not implemented.
- The former association-keyword causal override is removed, not treated as a validated causal-design detector. B retains the report's importance × weakness formula, explicit contradictions and absolute wording. Report section 3.2 must describe this change to the original D11 rule.
- Per-card reasons and distinct Database check / Automatic rule / AI estimate labels explain priority. Validator-generated downgrades are not presented as model-authored reasons.
- Routine diagnostics are collapsed under Analysis details; error messages open automatically. Retry and live progress remain visible. Selection cache v5 requires a new analysis after upgrading, then a single saved snapshot must be reused for both study conditions.
- This repository update does not rewrite the supplied ACM PDF, merge the branch into main, review the final video, submit peer evaluations or conduct the usability study. The report's replication steps and implementation status still need to name build 1.0.8, its actual limits and the tested branch. Refer to RELEASE_CHECKLIST.md for live acceptance checks.


## Numbering and performance revision 1.0.10

The display now numbers selected claims consecutively in answer order (①/②/③), with the same identifiers across A/B and highlights; card priority order is separate. Source/candidate IDs are internal. Update figure captions if they show skipped display numbers. The report describes linked numbered badges, rather than prescribing skipped candidate numbering.

Technical replication text should now mention bounded two-job search preparation, per-run raw-query deduplication, model prewarming and independent clean session clones with fresh-session fallback. AI remains sequential. The three-claim focus for short answers, three-paper depth, abstract truncation, schema/validation and retry/time budgets are unchanged. Performance improvement on the user's actual browser has not been measured; do not add a speedup percentage to the report without paired timing/completion measurements. Historical version notes above describe earlier builds.


## Population correction 1.0.12

The question population now reaches each researched claim without rewriting the displayed claim. Known animal/laboratory studies are filtered from human evidence before assessment, with a title-level guard against misleading human background text (including the screenshot's guinea-pig paper). Explicit age-group mismatches are rejected. Unknown population prevents green whole-claim support or red opposition for specific human targets. Original selection/numbering, shared A/B data and evidence depth are preserved. Cache v6 requires a fresh run after upgrading.

This corrects a tested failure; it is not evidence of complete semantic relevance or clinical validity. The report should explain question-to-claim population context, conservative lexical filtering, remaining unknown/mixed-population limits and the actual version. It must not claim automatic scientific verification or that all possible species/populations are covered. The ACM PDF has not been rewritten by this code update.


## Live-failure follow-up 1.0.13

Later user screenshots still showed a guinea-pig source, but did not display the installed version or captured question. No specific live root cause is established by screenshots alone. Code inspection identified a missing-context path: absent or generic question text previously prevented population inheritance. A controlled regression now covers full-answer fallback in actual A/B assessment handlers. Running-manifest/question diagnostics are available in Analysis details for verification. Childhood is recognized as child population. Cache v7 invalidates previous source snapshots. Live source exclusion still needs to be checked after installing the build and analyzing again.
