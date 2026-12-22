# Verification

Run npx vitest run tests/unit/deck-photos/deck-photo-service-fallback.test.ts tests/unit/deck-photos/deck-photo-recognition.test.ts tests/unit/cards/import-printed-names.test.ts for deterministic recognition/import regressions (Node 26).

Run npx playwright test tests/browser/deck-lab.spec.ts for fixture upload, real cropping, editable list and keyboard review. These replay OCR evidence and do not measure live vision accuracy.

Run npm run check and affected HTTP/reference/replay suites. Explicit source refresh: node scripts/import-printed-card-names.mjs --cube nico_candyshop.

Photo routing: OPENROUTER_API_KEY takes priority, with OPENROUTER_PREMIUM_API_KEY as its alternative. The default photo model is deepseek/deepseek-v4.1-flash-1214; override it with DECK_PHOTO_OPENROUTER_MODEL. The generic coaching OPENROUTER_MODEL does not change photo selection. GEMINI_MODEL and GEMINI_API_KEY* remain the fallback. Load environment files only at entry points; restart the server to pick up source/environment changes.

PowerShell live audit of both retained photos (sends images to the configured provider and records sanitized results; full recognition can still fail):

```powershell
$env:TEST_LIVE_NICO_OCR = 'true'
$env:TEST_NICO_REQUIRE_40 = 'true'
npx vitest run tests/integration/nico-photo-live-ocr.test.ts --reporter=verbose
```

The audit records provider/model and excludes Lutri from the main-deck count. Evidence uses provider-specific filenames so earlier observations are preserved. Failed 40-card checks do not prove a routing failure; inspect the returned names and provenance. Do not treat the reported tentative basic quantities as established ground truth.
