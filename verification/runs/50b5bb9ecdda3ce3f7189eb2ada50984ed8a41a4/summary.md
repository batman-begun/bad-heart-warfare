# P0 evidence — public-safe summary
Tested source revision: `50b5bb9ecdda3ce3f7189eb2ada50984ed8a41a4`. Builder self-run, 2026-12-19; not independent UAT. macOS arm64, Node 26, npm 11, Playwright 1.66.1. Raw local machine logs are intentionally excluded from this public-safe tree.

| Gate | Reported builder results |
|---|---|
| npm ci | exit 0; 191 packages; 0 vulnerabilities |
| npm run verify | exit 0; content/typecheck/lint; 11 files, 326 tests; build passed |
| npm run test:e2e | exit 0; 27/27 Chromium, WebKit and emulated landscape viewport tests; one worker, zero retries |

Original head `3211a35fdfa550a82015aa998d19143800087064`: GitHub Actions [run 50379898756](https://github.com/batman-begun/bad-heart-warfare/actions/runs/50379898756), job 155429548254, verified independently from GitHub job metadata: clean install, content/typecheck/lint/unit/build and E2E all success. Dependency audit non-blocking; branch protection not verified. This records prior evidence, not a new commit test receipt.

Desktop tests cover boot, input/pause/fallback handling, layout/safe viewport and forced WebGL2 failure/retry. Physical device tests (real sensor permission, calibration/drift, multitouch, haptics, thermal/FPS, safe areas, PWA) remain **NOT_RUN**. No gameplay, audio, assets or deployment is added by this public-safe replacement. Preserve unmodified code/test tree; review exact new head and CI separately. No claim of history rewrite or prior exposure removal.
