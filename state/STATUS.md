# Live handoff — 2026-12-19
## Observed baseline
P0 [Control testbed](https://github.com/batman-begun/bad-heart-warfare/issues/7) is implemented on topic branch `feat/p0-controls` (base `main` `42ab52f`; scaffold `d55b06f`; implementation/evidence head in PR [#8](https://github.com/batman-begun/bad-heart-warfare/pull/8)). Tested source revision `50b5bb9ecdda3ce3f7189eb2ada50984ed8a41a4`; local automated gates passed (builder self-run, macOS arm64, Node 26.15.1 / npm 11.21.3, Playwright 1.66.1): `npm ci` exit 0, `npm run verify` exit 0 with 11 files / 326 Vitest tests and build, `npm run test:e2e` exit 0 with 27/27 Playwright tests (9 tests × Chromium desktop / WebKit desktop / emulated `chromium-landscape-phone`), 1 worker, 0 retries. Evidence and logs: [verification/runs/50b5bb9ecdda3ce3f7189eb2ada50984ed8a41a4/summary.md](verification/runs/50b5bb9ecdda3ce3f7189eb2ada50984ed8a41a4/summary.md). No deployment, release, staging URL or rollback artifact exists.

## Current priority
P0 review of PR [#8](https://github.com/batman-begun/bad-heart-warfare/pull/8) (issue #7; acceptance AC-04 controls, AC-09 scaffold/build; prep for AC-02 content schema). Accountable implementation workstream t3code; independent UX/QA input by Phùng Vi Dịu; architecture/spec review by Aletheia; owner Tâm decides merge/release. WP6 independent read-only review found no blocker and its HIGH/MEDIUM findings were fixed before the tested revision (fatal Retry pointer-events, calibrate visibility, focused-button Space, fallback input reset, resize/orientation recalibration reset, serialized deterministic E2E).

## Next action
1. Aletheia/owner review PR [#8](https://github.com/batman-begun/bad-heart-warfare/pull/8) and the evidence summary; review the CI workflow result on the PR head (not yet recorded in evidence; branch protection not verified). Only an owner-authorized operator merges; builder does not self-merge or deploy.
2. Dịu/owner run physical Android Chrome (browser + installed PWA) and iPhone Safari/PWA UAT using [verification/P0-EVIDENCE-FORMAT.md](verification/P0-EVIDENCE-FORMAT.md) section 3, especially sensor permission allow/deny, calibration/drift, both landscape directions, stale/2 s loss fallback, two-finger Manual aim+fire, safe-area/notch, haptics and FPS/thermal. Until real device output exists, all device rows stay `NOT_RUN` — desktop/emulated results are not phone evidence.
3. After review + UAT decision, owner approves merge or requests fixes; P1 waits for reviewed P0 result.

## Risks / blockers
- **Physical device UAT is `NOT_RUN`:** no real Android/iOS hardware evidence for gyroscope permission/calibration/drift/axis conventions, sensor loss, real touch latency/multi-touch, haptics, notch/safe-area, or phone FPS/thermal/installed-PWA behavior.
- **Independent acceptance pending:** local final gates were builder-run (Node 26, not `.nvmrc` Node 22); independent re-review/owner/QA acceptance after fixes is not recorded yet. CI run on PR head was in progress/not awaited at handoff.
- **P0 scope limitations:** Auto fire intent is gated on control state only (`isReticleValid` defaults true; no targets/shots/damage/scoring/enemies gameplay); no audio; no PWA pack/offline cache; Q/E weapon cycle deferred to P1; active sensor hides Calibrate (recalibrate is offered while waiting/stale); headless WebGL FPS is not phone performance; Vite warns on >500 kB three.js chunk.
- **Environment warnings:** `npm ci` printed deprecated eslint 9.39.5 and npm 11 allowScripts warnings; exit 0 and all gates passed, 0 vulnerabilities, lockfile unchanged.

## Release
Not authorized. No staging/production URL, deployment or rollback artifact exists. Check issue [#6](https://github.com/batman-begun/bad-heart-warfare/issues/6) and [docs/OPERATIONS.md](docs/OPERATIONS.md).
