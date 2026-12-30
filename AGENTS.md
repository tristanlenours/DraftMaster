# Repository Guidelines

## Project Structure & Module Organization

DraftMaster is restarting from a greenfield baseline. Product vocabulary lives in `CONTEXT.md`; binding quality and delivery rules live in `.specify/memory/constitution.md`. Keep feature artifacts under `specs/<feature>/` and durable research or decisions under `docs/`. The Magic Arena companion (Lumen, Python 3.11, Windows) lives in `companion/` with its own `AGENTS.md`; its accounts, uploads and coach API live in `src/lumen/`. Site and Lumen share one draft engine, `evaluatePack`: Lumen runs it through `src/cli/draft-engine.ts` with its own calibration (`src/domain/coaching/pack-calibration.ts`, ADR 0001). Veillée also runs this code. See ADR 0002 and `src/mtgcoachdraft/`. After scoring changes run `npm run coach:sign` on the release workstation and commit the signed artifact. CI checks it against the sources. Never add a second scoring formula in a client. Arena cubes are documented in `data/arena-cubes/` and `docs/cubes/` for the coach only: never list or serve them on the site, which presents community cubes. The preserved Titou snapshot is in `data/cubes/titou_tribal/`; its explicit bootstrap importer is `scripts/import-historical-titou-snapshot.mjs`. Future TypeScript source and tests must follow the structure approved by the active feature plan, normally `src/` and `tests/`.

## Card Reference: Facts, Lists and Images

DraftMaster is the single card reference for every sibling project: card facts, cube lists, descriptions, scores and **images**. Veillée (`MTGClient`) only copies from here. Fix a missing or wrong card, description or image here, never in the consumer.

Images live in `data/cards/images/`, which git ignores: this repository is public and the artwork is not ours to redistribute. Each machine therefore fills its own folder with `npm run cards:download-images`. Tracked card items must not assume that a local image exists.

## Build, Test, and Development Commands

The TypeScript runtime on Node.js 26 LTS and npm is active. Available scripts:

- `npm run check` — execute the complete quality gate: Prettier format check, ESLint, `tsc --noEmit`, Vitest test suite, and V8 coverage.
- `npm run test` — run Vitest test suite.
- `npm run test:coverage` — run Vitest test suite with V8 code coverage.
- `npm run test:reference` — verify non-regression against the locked reference draft fixture (seed 42).
- `npm run test:replay` — verify determinism, replay contract, and state reconstruction from journals.
- `npm run test:audit` — independent draft report audit verifying full card and pick traceability without internal engine helpers.
- `npm run test:domain-errors` — verify domain error contracts, atomicity, and rejection without mutation.
- `npm run test:mobile` — verify web navigation contracts, ARIA accessibility, responsive rules, and mobile viewport guarantees.
- `npm run test:e2e` — end-to-end CLI execution, pure stdout JSON, structured stderr, and offline exit codes (0, 2, 3, 4, 5).
- `npm run test:performance` — isolated SC-006 performance benchmark running 3 warmups + 5 fresh sessions under 2 000 ms.
- `npm run cards:build` — rebuild the unversioned `data/cards/master-cards.json` from `data/cards/items/` (source of truth); runs on install, build and start.
- `npm run cards:download-images` — complete `data/cards/images/` (network, Scryfall) for every catalog card, every `data/arena-cubes/` list and the basic lands; `-- --check` counts what is missing, offline. Run it after adding cards.
- `npm run cards:knowledge` — coverage of the knowledge base (card studies, maybeboard verdicts, Voix, analyses naming departed cards); `-- --next <cube>` lists the cards to study, `-- --apply <notes.txt>` validates and writes them. Format and upkeep: `docs/cubes/base-de-connaissance.md`.
- `npm run cube:validate -- --file <path>` — validate cube snapshot schema (Draft 2020-12) and canonical RFC 8785 SHA-256 integrity.
- `npm --silent run simulate -- --seed 42` — run the headless draft simulator CLI.
- `node scripts/fetch-cubecobra-benchmarks.mjs` — refresh peer CubeCobra cube lists, their compact card details and release metadata (network).
- `node scripts/import-peer-cube-candidates.mjs --since 2024 [--apply]` — add recent peer-cube cards missing from the catalog as upgrade candidates (Scryfall facts, Elo-calibrated score; network), then run `npm run data:sync`.
- `node scripts/import-popular-recent-cards.mjs [--since YYYY-MM-DD] [--top 150] [--card "Name"] [--apply]` — add recent first prints most played in Commander (Scryfall EDHREC rank), or cards named explicitly, as upgrade candidates graded on their CubeCobra Elo (network), then run `npm run data:sync`.
- `node --experimental-strip-types scripts/reconcile-cube-membership.mjs --cube <cubeKey> [--apply]` — after refreshing `data/cubes/<cubeKey>/cubecobra-raw.json`, align card items with the cube list (drop departed cards, add joined ones, create missing cards from Scryfall with an Elo-calibrated score; network), then update the cube's curation module and run `npm run data:sync`.
- `node scripts/build-arena-cube.mjs [--check]` — validate `data/arena-cubes/arena_powered/guide.json` against the cube list, then regenerate its `cards.json` and `docs/cubes/arena-powered-cube.md`.
- `python banc.py [--export]` (from `companion/`) — measure draft advice on 1,076 graded Powered Cube picks; `--export` rewrites `tests/fixtures/coaching/arena-powered-choices.json`, which CI checks, after a change of Lumen's raw notes. Do not tune calibrations on it.
- `python -m unittest test_nuage` (from `companion/`) — companion tests; `companion/AGENTS.md` lists the others. They need the local Arena card database, so CI does not run them.
- `npm run format` / `npm run format:check` — format / verify formatting across source, tests, config, and `.github/workflows/`.
- `npm run lint` — lint source and tests with ESLint.
- `npm run typecheck` — TypeScript typecheck with `tsc --noEmit`.
- `node --check scripts/import-historical-titou-snapshot.mjs` — syntax-check the preserved importer.
- `node scripts/import-historical-titou-snapshot.mjs` — explicitly reproduce the locked historical snapshot; this requires network access and rejects source drift.
- `git diff --check` — detect whitespace errors before committing.

## Coding Style & Naming Conventions

Follow the active feature plan and nearby code. TypeScript uses strict ESM, two-space indentation, `camelCase` values/functions, `PascalCase` types, and kebab-case filenames. Prefer immutable values, explicit inputs, typed errors, and small I/O adapters around a deterministic domain engine. Preserve UTF-8.

## Testing Guidelines

Domain behavior follows red-green-refactor. Cover every invariant, boundary, rejection-without-mutation path, and regression with focused tests. Add integration or end-to-end coverage for critical journeys. Coverage is diagnostic; passing percentages never replace behavioral evidence. Record required proof in the feature’s `qa-evidence.md` and leave human approval steps to the reviewer.

## Commit & Pull Request Guidelines

Use concise Conventional Commit subjects, such as `test(draft): reject duplicate seat decisions`. Keep commits focused. Pull requests must link their issue and specification, explain trade-offs and remaining risks, and list verification evidence. Required CI, Standards + Spec review, and human approval must pass before merge.

## Two-Tier Analytical Architecture: Foundational Intelligence vs. Runtime Engines

DraftMaster enforces a strict separation between offline structural cube understanding and hot runtime execution:

1. **Tier 1 — Cold Foundational Cube Intelligence (Frontier Reasoning AI)**:
   - Deep structural and strategic analysis of cubes, archetypes, functional bricks, cross-synergies, and card power calibrations.
   - Performed offline/a-priori by high-reasoning frontier models via the [analyzing-cubes](.agents/skills/analyzing-cubes/SKILL.md) skill.
   - Produces durable, versioned "secondary matter": `cube-meta.json`, `archetype-synergy-v1.json`, `cube.json`, `master-cards.json` (`cubeAnalyses`), and calibrated `power-ranking-v1.json`.
   - _Invariant_: Downstream evaluations and recommendations never attempt to infer deep cube theory from raw strings on the fly; they rely strictly on verified Tier 1 secondary matter.

2. **Tier 2 — Hot Runtime Execution & Decision Engines (Deterministic + Lightweight AI)**:
   - Low-latency evaluation during live drafts, simulations, and Deck Lab (_Rate my deck_ / _Pimp my deck_).
   - Driven primarily by deterministic domain algorithms (`evaluatePack`, `evaluateDeck`, `analyzeDeck`) consuming Tier 1 pre-compiled artifacts.
   - When AI inference is required at runtime, delegate to specialized, cost-effective tiers:
     - Fast tactical drafting or silent choices without user explanation: lightweight models (e.g., `Jev`) with zero reasoning overhead.
     - Pedagogical coaching tips, interactive rationale, or deck improvement suggestions: fast flash models (e.g., Gemini Flash, DeepSeek V4.1 Flash) guided by Tier 1 structured context.

## Domain and Issue Tracking

Read `docs/agents/domain.md` before changing domain behavior. Use GitHub Issues according to `docs/agents/issue-tracker.md` and the labels in `docs/agents/triage-labels.md`.
