# QA evidence — 2026-10-11

## DeepSeek/OpenRouter priority — #127

[Issue #127](https://github.com/tristanlenours/DraftMaster/issues/127) tracks the user's explicit provider switch. Photo recognition now uses the existing OpenRouter key first and deepseek/deepseek-v4.1-flash-1214 by default; DECK_PHOTO_OPENROUTER_MODEL configures it separately from coaching. The live OpenRouter catalog advertises text+image inputs and response_format/reasoning support for this model ([catalog](https://openrouter.ai/api/v1/models), [model](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214/)). Gemini is the fallback on transport, upstream or unusable-response failure. Entry-point environment loading and the same catalog enrichment remain in place. Successful results carry provider/model metadata.

Test-first evidence: the initial boundary run failed 9 new priority/provenance/fallback cases before implementation, with 9 prior/compatibility checks passing. After the adapter/routing change, timeout/socket/total-deadline/truncated-stream tests also pass. Unknown-only tiled results preserve editable unresolved titles. A double-failure regression initially exposed UPSTREAM_PRIVATE_MARKER in the Gemini HTTP error, then passes after sanitizing HTTP, parse, network and outer exception messages.

Final focused Node 26.15.1 checks: 48 tests pass, one existing opt-in test skips, across the two deck-photo unit suites and photo/tournament HTTP integration suites. Type checking and focused ESLint pass. Node 26 executable was explicitly downloaded and SHA-256 verified against the Node distribution manifest because both preinstalled executables were Node 24; no runtime/dependency/package changes are included. Whole-repository check outcome follows below.

Both retained photos were sent through the real browser six-crop preparation and the default production factory. Both successfully used provider=openrouter, model=deepseek/deepseek-v4.1-flash-1214; no Gemini fallback was used in those successful calls. Live run: 19.63 seconds of tests, 21.26 seconds including startup. Accuracy assertions still fail as expected for this accepted limitation:

| Photo | Returned main-deck count | Matched reference subset | Islands / Swamps | Companion found |
| --- | ---: | ---: | --- | --- |
| 1000019031.jpg | 32/40 | 25/27 | 2 / 3 | No |
| 1000019032.jpg | 31/40 | 26/28 | 2 / 3 | No |

These are returned counts, not a claim that every returned identity is correct. Photo 1 misses Miscalculation/Lutri and additionally outputs Counterspell (unverified against the photo reference); photo 2 misses Undercity Sewers/Lutri. Other unresolved titles remain in the observations. Retained sanitized outputs: [OpenRouter photo 1](evidence/nico-live-openrouter-1000019031.jpg.json), [OpenRouter photo 2](evidence/nico-live-openrouter-1000019032.jpg.json). Earlier Gemini-era observations are preserved. Artifact observedAt values come from the execution host clock; they do not change the original fixture provenance.

Standards: one P2 on losing unknown-only review results, fixed and independently rechecked; no remaining actionable findings. Spec: one P2 on raw Gemini fallback errors, reproduced red, fixed and independently rechecked; no remaining actionable findings. Convergence against FR-008/SC-005 finds provider priority, configuration, unchanged enrichment, sanitized fallback, provenance and live measurements implemented. The accepted full-deck accuracy gap remains; no 40-card success or model superiority is claimed. No scoring, coaching router, alias data or crop change is included.

## Release decision — 2026-10-25

- Product owner accepts the 40-card gap (32/40 and 31/40, below) for this feature; the live 40-card check stays opt-in and red, by design, as a measurement rather than a gate.
- The photo-review confirmation gate is removed by decision (commit d1eb9daf); spec FR-006 and SC-003 are amended accordingly.
- The branch was brought up to date with main (#91 to #105) before the pull request; on Node 24.22.1 the full suite (795 tests), lint, types, format and data verifiers pass.

## Follow-up: model and API-key diagnosis

The web server loads .env.local, which configures GEMINI_MODEL=gemini-3.6-flash. The earlier standalone Vitest process did not load that model setting: its recognizer started with the default gemini-3.5-flash, although it separately read API keys from local files. The previously archived count observations contain no actual successful-model metadata, so their responses cannot be attributed to a particular model.

A subsequent test of photo 2 with GEMINI_MODEL=gemini-3.6-flash returned 27 main-deck entries in 10.62 seconds and failed the readable-title check (25/28 matches). That test alone likewise did not establish which fallback answered.

A temporary standalone harness then used the same actual six crops and traced only model names and HTTP status, never request query strings or keys. Two sequential attempts produced:

| Requested model | First HTTP status | Successful fallback | Fallback HTTP status | Returned main-deck count |
| --- | ---: | --- | ---: | ---: |
| gemini-3.5-flash | 503 | gemini-3.5-flash-lite | 200 | 31 |
| gemini-3.6-flash | 503 | gemini-3.5-flash-lite | 200 | 25 |

These traces establish successful authentication and an actual downgrade after provider unavailability, not an authentication failure. They do not demonstrate comparative OCR accuracy between 3.5 and 3.6: neither requested model answered successfully in those attempts. A contribution from fallback-model capability is plausible but not isolated experimentally. Changing the key alone is not shown to improve recognition.

There is also a model-independent count limitation: enrichTiledResult retains the maximum visible basic count from a single region, rather than summing across overlapping regions. That conservative rule can undercount a physical pile. The printed-title requirement and glare further limit the information available. Model availability, OCR/title accuracy and quantity reconciliation must therefore be distinguished; no exclusive model-cause claim is justified. Temporary tracing/harness code was removed after the observation.

## Follow-up: actual 40-card audit (Lutri excluded)

The user subsequently requested verification of all 40 cards, then confirmed Lutri is the companion outside the main deck. The reported 5 Islands and 4 Swamps remain tentative (the user said "je crois"). This stronger whole-deck criterion is not satisfied by the earlier four-anchor checks or deterministic title replay.

Actual production preparation sends six JPEG crops per original fixture to the live recognizer. Three successive provider runs were observed; none returned 40 main-deck cards. The first returned 29/30 after subtracting Lutri, the second 27/30, and the final companion-aware audit returned the following. Results vary across provider calls; these are observations, not fixed accuracy guarantees.

| Photo | Returned main-deck count | Companion | Islands | Swamps | Listed readable titles matched |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1000019031.jpg | 32/40 | 1 Lutri | 2 | 2 | 27/27 |
| 1000019032.jpg | 31/40 | 1 Lutri | 2 | 3 | 26/28 |

Sanitized final observations, with image hashes, full returned identities/quantities and unresolved titles: [photo 1](evidence/nico-live-1000019031.jpg.json), [photo 2](evidence/nico-live-1000019032.jpg.json). Photo 2 misses Persist and Undercity Sewers (transcriptions "Persistence" and "Égouts de la Citerne"). Malcolm is unresolved on both photos; successive invented subtitles are rejected rather than silently mapped. Raffine's Tower was independently confirmed by inspection and appears as an additional name outside the earlier subset. Photo 1 also returns Archon of Cruelty, whose clipped title is deliberately outside its visual reference; that additional output is not an independently verified identity claim.

The live test now requires every independently listed readable title, rather than only four anchors. With TEST_NICO_REQUIRE_40=true it additionally persists observations, requires one companion and compares the count excluding that companion against 40. Reproduce on Node 24: `TEST_LIVE_NICO_OCR=true TEST_NICO_REQUIRE_40=true VITEST_MAX_WORKERS=1 npx vitest run tests/integration/nico-photo-live-ocr.test.ts --reporter=verbose` (set environment variables using the host shell). Final execution: both cases fail in 39.51 seconds, correctly rejecting a 40/40 claim. A 40 total alone would still be insufficient to prove all identities: a full independent deck list, including glare-obscured cards and confirmed basic quantities, is not available.

No production recognition rule was changed during this verification. The 40-card acceptance gap remains open; neither basic lands nor hidden titles are filled in to manufacture a passing total. This finding supersedes the earlier convergence claim for the user's newly requested whole-deck criterion. Focused offline regressions: 14/14 pass. Formatting, targeted lint, type checking and git diff --check pass; the live count audit intentionally remains red.

## Current English/French scope

The user clarified that only English and French are needed. The canonical English master catalog is retained; the alias cache is a French-only projection of the earlier source import, with its original printing provenance and explicit selection timestamp/method. Current cache: 771 aliases, 177,764 bytes, languages=[fr]. All 771/771 resolve to their recorded oracle identity. Importer refreshes query lang:fr and reject other-language source records; the runtime loader ignores other-language aliases. Both recognition prompts now specify English/French. Photos and crop behavior are unchanged.

Red scope tests reproduced three failures (wrong query language, foreign source record accepted, foreign alias loaded). After correction, 23 targeted import/index/HTTP-photo tests pass. French face names, collisions, rejection of foreign aliases, overlap counts and both original photo hashes remain covered. Focused independent Standards and Spec rechecks report no actionable source findings; documentation follow-ups are incorporated. Final Node 24 quality results are recorded below.

Current Node 24.20.0 / npm 11.19.0 qualification, VITEST_MAX_WORKERS=1: formatting, lint, types and catalog/coach/synergy checks pass. All 726 unit/integration/contract tests pass (111 files pass, one file and three tests opt-in/existing skips). Coverage also passes with 726 tests: statements 84.79%, branches 73.24%, functions 91.28%, lines 86.18%, meeting existing thresholds. Seed 42 report verification passes unchanged. Browser stage finishes with 46/47 passes, including all nine Deck Lab scenarios and both original photos. The unchanged multiplayer join/resume journey again exceeds 30 seconds at four workers, as in the prior qualification; the combined npm run check exits 1 and remains a red delivery gate. No assertion, timeout or threshold is relaxed.

Current convergence: the revised seven functional requirements, four success criteria and plan decisions are implemented, with actual SC-004 failures recorded. No remaining buildable English/French feature gap; remote CI and human approval still qualify delivery. Standards: zero remaining findings. Spec: zero remaining actionable findings. T013 is implemented and verified; it does not approve a release.

## Historical qualification — before scope reduction

### Diagnosis and regression

Initial `npx vitest run tests/unit/tournaments/deck-photo-service-fallback.test.ts`: 5 existing tests pass and both actual-photo title replays fail on absent French aliases. The manifest was independently corrected after rendering both original photos upright: Convulsion cérébrale is Mind Twist, Preneuse d'otage is Hostage Taker, the rear black creature is Crabomination, and Brainstorm is not visible. Synthetic Brainstorm titles remain appropriate independent multilingual index regressions.

Explicit Scryfall import completed for 730 Nico catalog entries plus five ordinary basics: 6,592 aliases in 12 archived languages, 720 translated identities, approximately 1.5 MB. Every alias retains oracle and printing identity, language and source provenance. Some cards have no foreign printing; existing canonical and French entries still resolve. No runtime per-card request was added.

Targeted recognition/index/import/HTTP/integration suite: 38 passed, one existing opt-in live sample skipped. Subsequent corpus/index replay: 13 passed after correcting and expanding the independently inspected visible subset.

### Actual image preparation and live vision

The second image places the Serum Visions title ribbon at original JPEG coordinates x=770, y=1210, width=60, height=310. The actual canvas crop regression fails before the overlap correction: the complete ribbon does not fit in any uploaded region. Overlap changes from 12% to 35%, retaining six regions, maximum dimension 1600 px and existing body limits.

Before this correction, live Gemini missed the central French column in photo 2 while correctly resolving titles it did read. After correction, `TEST_LIVE_NICO_OCR=true npx vitest run tests/integration/nico-photo-live-ocr.test.ts` passes both photos (73.93 s total), requiring Serum Visions, Mind Twist, Vampiric Tutor and Hullbreacher from actual six-crop requests. This demonstrates four explicit French anchors on each photo, not a guarantee of complete deck counts or perfect future vision runs. Provider checks remain opt-in; offline replay is the deterministic regression gate.

`npx playwright test tests/browser/deck-lab.spec.ts`: 9/9 passed, including both original JPEG uploads, six distinct bounded regions, canonical editable titles, review-gated Rate/Pimp, Space-key confirmation, editing requiring reconfirmation, 360 px/desktop layouts and no horizontal overflow. See [photo 1 mobile](evidence/photo-1-mobile.png), [photo 1 desktop](evidence/photo-1-desktop.png), [photo 2 mobile](evidence/photo-2-mobile.png), [photo 2 desktop](evidence/photo-2-desktop.png). Mobile evidence visually inspected; existing UI is unchanged.

### Quality and delivery

Initial unconstrained `npm run check` passed formatting/lint/type/catalog checks but two existing computational tests timed out under full local worker contention. Both pass unchanged when run with VITEST_MAX_WORKERS=2 (3/3 tests, 2.99 s). Full quality rerun uses that documented environment limit; no test timeout, assertion or threshold was relaxed. Final outcome and reviews pending below.

GitHub connector issue creation returned 403, “Resource not accessible by integration”. Originating #88/#86 are linked. A dedicated remote issue, PR, CI and human review are delivery gates; no remote success or human approval is claimed.

### Standards review

One P2: generated source metadata needed explicit license/use-condition status. Importer and dataset now consistently record source terms and rights conditions, explicitly assuming no open-content license grant. Focused independent recheck: resolved; no remaining Standards findings.

### Spec review

One P2: the truncation guard rejected the official complete French title “Il était une fois...”. A red regression reproduced this failure; literal aliases now precede the truncation guard, while unmatched truncated readings stay unresolved. Targeted suite: 22/22 passed. Independent exhaustive recheck: 6,586/6,592 aliases resolve correctly; the remaining six are intentional identity collisions (Isla, Llanura, Liquidar). No remaining actionable Spec findings.

Final corpus replay uses 27 readable nonbasic titles in photo 1 and 28 in photo 2: the clipped Archon title in photo 1 is excluded explicitly. No whole-deck quantity claim is made.

The full gate's browser stage and a repeat at four workers each report 46 passes and the same existing multiplayer journey timeout at 30 seconds (tests/browser/multiplayer-draft.spec.ts:31). npm forwarded no worker argument in the attempted script invocation; the subsequent direct Playwright CLI invocation explicitly uses one worker. This is an unresolved gate until its result is recorded; no timeout is increased.

Initial `npm audit --audit-level=high` reported one existing high-severity dependency advisory in source-map-js (GHSA-68fv-2mgg-jv7q). At that stage no dependency or lockfile change had been made. This red delivery gate required remediation before merge.

Gate follow-up: update only source-map-js 1.2.1 -> 1.2.2 within its existing range (three lockfile values). Node 24.20.0 / npm 11.19.0 dependency audit now reports zero vulnerabilities. The earlier global Node 22 / npm 10 invocation rejected maintenance on engine-strict; it made no lockfile change. No dependency was added.

Supplementary verification accidentally used the global Node 22 runtime: 30 reference/replay tests pass and all 47 browser tests pass with one worker (4.1 min); a simultaneous coverage run hit the same two computational 5 s limits. These are supplementary diagnostics, not the required Node 24 qualification. Final isolated Node 24 quality rerun follows, with one Vitest worker and unchanged thresholds.

Node 24.20.0 / npm 11.19.0, VITEST_MAX_WORKERS=1: full unit/integration/contract suite passes 725 tests, with three existing/opt-in skips (111 files pass, one skip). The coverage rerun also passes 725 tests: statements 84.77%, branches 73.23%, functions 91.28%, lines 86.15%, existing thresholds met. Formatting, lint, types, catalog facts, synergy/coach data and reference report verification pass. Seed 42 reports retain 24 boosters, 21 bombs and 360 traced decisions.

Final Node 24 browser stage: 46/47 pass, including all nine Deck Lab scenarios. The same existing multiplayer join/resume journey exceeds 30 s at four workers. Consequently the combined npm run check command exits 1: no green combined-gate claim and no merge waiver. A focused direct Node 24, one-worker rerun of that journey follows; assertions and timeouts stay unchanged. Durable screenshots are refreshed from this final Node 24 execution.

Branch codex/013-multilingual-deck-photos is pushed; source commit 62c2ddbe. Draft PR creation via the connector also returned 403, “Resource not accessible by integration”. Proposed description is preserved in pull-request.md. Remote CI and human approval are unverified; no merge performed.

Focused Node 24 browser rerun, one worker, same multiplayer journey: passes in 21.8 s (24.3 s including startup), with the original 30 s timeout. Thus all 47 journeys have passing Node 24 evidence: 46 in the combined run, one isolated. The combined command remains recorded as red under four-worker concurrency; remote required CI must still qualify before merge.

### Convergence and final delivery status

Present implementation compared with seven functional requirements, four success criteria, seven plan decisions and five constitution principles. No remaining buildable feature gap, partial language-resolution implementation or unrequested scoring/domain change. SC-004 explicitly records actual gate failures; this is not a release waiver. No empty convergence phase was added. Standards: zero remaining findings; Spec: zero remaining actionable findings after independent rechecks, including the focused lockfile maintenance.

T009/T010 mean checks, reviews, convergence and delivery status have been executed and recorded. They do not approve the human checklist or claim remote delivery success. Branch is reviewable; PR creation, remote CI and human release approval remain pending. Original root photos and all unrelated local files remain untouched.
