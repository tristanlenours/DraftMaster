# Repository Guidelines

## Project Structure & Module Organization

DraftMaster is the site: showcase, accounts, data collection, and the reference for cubes and cards. Drafting, playing and coaching live in Veillée, a separate repository (ADR 0003): never add a draft, a bot, a deck score or a play engine here. Product vocabulary lives in `CONTEXT.md`; binding quality and delivery rules live in `.specify/memory/constitution.md`. Keep feature artifacts under `specs/<feature>/` and durable research or decisions under `docs/`.

- `scripts/serve-web.mjs` is the server, `src/web/` the pages, the other `src/` folders one concern each. `src/cards/` and `src/cubes/` are the reference and depend on nothing above them.
- `mtgcoachdraft/v1.json` is the signed scoring engine shared by Veillée and Lumen. It is written, measured and signed in Veillée (`moteurs/draft`, `node release.mjs --publish <this repository>`). The site publishes it and CI checks its signature.
- `/api/lumen/*` (Lumen and Veillée) and `/api/mtgcoachdraft/v1` are used by installed applications: keep their contracts.
- Veillée copies cards and cubes from here through its `factory/`. It reads `src/cubes/coach-context.ts`, the `home-cube-card` blocks of `src/web/index.html`, `src/web/cube-art.js` and `data/`. Lumen's bench reads `data/untapped_history`.
- Arena cubes are documented in `data/arena-cubes/` and `docs/cubes/` for the coach only: never list or serve them on the site, which presents community cubes.
- Old drafts and records are archives: readable, never written again, never deleted.
- The preserved Titou snapshot is in `data/cubes/titou_tribal/`; its explicit bootstrap importer is `scripts/import-historical-titou-snapshot.mjs`.

## Build, Test, and Development Commands

The TypeScript runtime on Node.js 26 LTS and npm is active. Available scripts:

- `npm run check` — execute the complete quality gate: published engine signature, Prettier, ESLint, `tsc --noEmit`, card and cube data checks, Vitest with V8 coverage, archived reports, browser journeys.
- `npm run test` — run Vitest test suite.
- `npm run test:coverage` — run Vitest test suite with V8 code coverage.
- `npm run test:mobile` — verify web navigation contracts, ARIA accessibility, responsive rules, and mobile viewport guarantees.
- `npm run test:browser` — run the browser journeys (Playwright).
- `npm run coach:verify` — verify the signature and contract of the published scoring engine.
- `npm run cards:build` — rebuild the unversioned `data/cards/master-cards.json` from `data/cards/items/` (source of truth); runs on install, build and start.
- `npm run cards:knowledge` — coverage of the knowledge base (card studies, maybeboard verdicts, Voix, analyses naming departed cards); `-- --next <cube>` lists the cards to study, `-- --apply <notes.txt>` validates and writes them. Format and upkeep: `docs/cubes/base-de-connaissance.md`.
- `npm run cube:validate -- --file <path>` — validate cube snapshot schema (Draft 2020-12) and canonical RFC 8785 SHA-256 integrity.
- `node scripts/fetch-cubecobra-benchmarks.mjs` — refresh peer CubeCobra cube lists, their compact card details and release metadata (network).
- `node scripts/import-peer-cube-candidates.mjs --since 2024 [--apply]` — add recent peer-cube cards missing from the catalog as upgrade candidates (Scryfall facts, Elo-calibrated score; network), then run `npm run data:sync`.
- `node scripts/import-popular-recent-cards.mjs [--since YYYY-MM-DD] [--top 150] [--card "Name"] [--apply]` — add recent first prints most played in Commander (Scryfall EDHREC rank), or cards named explicitly, as upgrade candidates graded on their CubeCobra Elo (network), then run `npm run data:sync`.
- `node --experimental-strip-types scripts/reconcile-cube-membership.mjs --cube <cubeKey> [--apply]` — after refreshing `data/cubes/<cubeKey>/cubecobra-raw.json`, align card items with the cube list (drop departed cards, add joined ones, create missing cards from Scryfall with an Elo-calibrated score; network), then update the cube's curation module and run `npm run data:sync`.
- `node scripts/build-arena-cube.mjs [--check]` — validate `data/arena-cubes/arena_powered/guide.json` against the cube list, then regenerate its `cards.json` and `docs/cubes/arena-powered-cube.md`.
- `node scripts/build-arena-power.mjs [--check]` — recompute `data/arena-cubes/arena_powered/power.json`, the base power out of 10 that Veillée and Lumen read, from 17Lands, LimitedGrades, Untapped and the catalog. Run it after a change of one of them or of the cube list. A card without any source needs an entry in `text-estimates.json`.
- `npm run format` / `npm run format:check` — format / verify formatting across source, tests, config, and `.github/workflows/`.
- `npm run lint` — lint source and tests with ESLint.
- `npm run typecheck` — TypeScript typecheck with `tsc --noEmit`.
- `node --check scripts/import-historical-titou-snapshot.mjs` — syntax-check the preserved importer.
- `node scripts/import-historical-titou-snapshot.mjs` — explicitly reproduce the locked historical snapshot; this requires network access and rejects source drift.
- `git diff --check` — detect whitespace errors before committing.

## Coding Style & Naming Conventions

Follow the active feature plan and nearby code. TypeScript uses strict ESM, two-space indentation, `camelCase` values/functions, `PascalCase` types, and kebab-case filenames. Prefer immutable values, explicit inputs, typed errors, and small I/O adapters. Preserve UTF-8.

## Testing Guidelines

Domain behavior follows red-green-refactor. Cover every invariant, boundary, rejection-without-mutation path, and regression with focused tests. Add integration or end-to-end coverage for critical journeys. Coverage is diagnostic; passing percentages never replace behavioral evidence. Record required proof in the feature’s `qa-evidence.md` and leave human approval steps to the reviewer.

## Commit & Pull Request Guidelines

Use concise Conventional Commit subjects, such as `test(draft): reject duplicate seat decisions`. Keep commits focused. Pull requests must link their issue and specification, explain trade-offs and remaining risks, and list verification evidence. Required CI, Standards + Spec review, and human approval must pass before merge.

## Cube Knowledge Is Written Offline

Deep analysis of cubes, archetypes, synergies and card power is done offline by high-reasoning models with the [analyzing-cubes](.agents/skills/analyzing-cubes/SKILL.md) skill. It produces versioned data: `cube-meta.json`, `archetype-synergy-v1.json`, `cube.json`, card studies and `power-ranking-v1.json`. Veillée and Lumen consume that data at runtime and never infer cube theory from raw text on the fly. Card power scores change only at the owner's request.

## Domain and Issue Tracking

Read `docs/agents/domain.md` before changing domain behavior. Use GitHub Issues according to `docs/agents/issue-tracker.md` and the labels in `docs/agents/triage-labels.md`.
