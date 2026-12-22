# Implementation plan

## Provider priority follow-up — #127

Runtime target is now Node 26 (per current repository guidance). Current extracted module is src/deck-photos/deck-photo-recognition.ts. Extend its existing recognizer/factory options with openrouterKey and openrouterModel. Read OPENROUTER_API_KEY, then OPENROUTER_PREMIUM_API_KEY, and DECK_PHOTO_OPENROUTER_MODEL (default deepseek/deepseek-v4.1-flash-1214); do not change coaching's OPENROUTER_MODEL. Keep library environment loading at entry points.

Send OpenRouter chat/completions multipart image_url data URLs, low temperature, JSON object output and disabled reasoning to the explicitly selected vision model. A small HTTPS adapter owns timeout/JSON parsing and returns typed outcomes with sanitized errors. Reuse the current image prompt and local enrichment without scoring changes. Only valid/enrichable responses succeed; otherwise try existing Gemini routing. Successful results carry provider/model metadata. No extra request on success, no per-card network access, no UI changes. HTTP-boundary tests are written before production changes; opt-in retained-photo live checks use the default factory and preserve model provenance. Required QA and human review still apply.

## Technical Context

Node 24, strict TypeScript ESM, existing Vitest and Playwright. No new dependencies, scoring changes or runtime network requests. Runtime additions belong in src/cards/ and src/tournaments/deck-photo-recognition.ts; tests follow tests/unit/, tests/integration/ and tests/browser/.

## Constitution Check

Dedicated branch; originating issues #88/#86 and spec linked. New issue creation failed with connector 403 and is recorded for delivery. Regression test precedes fix. Engine/reference/replay behavior stays protected. User expressly authorized these two test photos; no general upload retention. Reviewer checklist remains unchecked and human merge approval is required.

## Design

1. Preserve both original files under tests/fixtures/deck-photos/nico-candyshop/ with hashes and visually inspected title/identity pairs. Original root files remain for local convenience.
2. Explicit offline importer scripts/import-printed-card-names.mjs, backed by testable src/cards/import-printed-names.ts: query bounded batches of catalog oracle IDs using lang:fr unique:prints, follow pagination, keep French top-level and face names with source printing IDs, rate-limit requests, and write only after complete success. Include five ordinary basics. --cube nico_candyshop supplies initial data; --all supports the entire catalog.
3. Load data/cards/printed-names.json in the master name index. Attach only lang=fr aliases to known matching canonical name/oracle ID (plus validated ordinary basics). Preserve Unicode letters/numbers during normalization. Store candidate sets and decline collisions between distinct identities. Exact literal aliases precede normalization; empty and visibly truncated titles fail closed.
4. Tiled recognition resolves only exact aliases. Classify French and English basic identities before conservative max-per-region counts. Single-image enrichment uses the same aliases. Limit its language prompt to English and French; tiled transcription stays in the printed language without cube suggestions.
5. Replay source-visible titles through mocked Gemini HTTP responses with actual images. Add corruption/collision/script tests and importer pagination/failure tests. Browser scenarios load both original JPEGs, use actual cropping and canonical response enrichment, exercise keyboard review and capture mobile/desktop evidence. Live provider accuracy is separately measured if available.
6. Live follow-up: preserve the complete Serum Visions title ribbon (original photo 1000019032.jpg coordinates recorded in the manifest) within at least one region. The old 12% overlap cuts this ribbon in both adjacent regions. Increase overlap without changing six-region/1600 px/body limits; test observed canvas crop bounds before correction.
7. Delivery gate follow-up: npm audit identifies the existing transitive source-map-js 1.2.1 advisory. Update only that locked patch within its existing range to 1.2.2 and verify the dependency audit; no dependency is added.

## Trade-offs

Aliases omit images and oracle text duplication. One local JSON read supplies the index. Missing translations and incorrect vision reads remain manual; ambiguous names are rejected. Source refresh is explicit and uses network; runtime enrichment stays offline.

## Performance and UX

Zero additional recognition requests or per-card network latency, no new UI controls/dependencies. Dataset below 10 MB. Existing six-region/25 MB upload bounds remain. Verify review at 360 px and desktop via keyboard without horizontal overflow; existing Lighthouse release budgets apply.
