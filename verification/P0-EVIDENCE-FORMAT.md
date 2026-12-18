# P0 evidence capture format (AC-04 / AC-09)

Template for P0 control-testbed evidence. Follows the evidence format in `verification/INDEX.md`.
This file is a blank template: **no result, SHA, version, browser build or timestamp is recorded
here until a run is actually executed**. Replace every `<...>` placeholder with observed facts;
never pre-fill `PASS` or invent values.

## Rules

- Status vocabulary (per criterion): `PASS` / `FAIL` / `INCONCLUSIVE` / `NOT_RUN`.
  `NOT_RUN` stays until real output exists for the exact revision and environment.
- Canonical row fields (from `verification/INDEX.md`):
  `EVD-ID | AC-ID | gate | revision SHA | timestamp/timezone | executor/context independence | environment | protocol/command+exit status | expected/actual | result | artifact link | gaps | authorized decision (separate)`
- Shared run metadata (below) supplies revision SHA, timestamp/timezone, executor and environment
  for the rows in that run. If an individual row differs (different machine/browser/time), state
  the difference in the row or its `gaps` cell.
- Every row is tied to the exact commit SHA tested, the command or steps actually executed, the
  exit code, expected vs. actual, and a sanitized artifact link (`verification/runs/<sha>/...`,
  CI run URL, or sanitized screenshot/report). Re-run affected gates when source, assets or
  thresholds change.
- **Desktop browser evidence ≠ physical device evidence.** Chromium/WebKit desktop and the
  emulated `chromium-landscape-phone` project (small viewport + `hasTouch` in a desktop browser)
  never prove physical touch timing, real motion sensors, calibration drift, haptics, GPU/FPS on
  phones, or installed-PWA behavior. Those rows remain `NOT_RUN` until QA/owner supplies real
  device evidence.
- No secrets, tokens, raw sensor streams/logs, private device identifiers or personal metadata in
  evidence or artifacts. Playwright artifacts are limited to local reports/screenshots/traces from
  synthetic local runs.
- Owner/authorized decision is recorded **separately** and never rewrites a `FAIL`/`NOT_RUN`
  row result.

## Run metadata (fill once per run)

| Field | Value |
| --- | --- |
| Run / EVD batch ID | `<TBD>` |
| Revision SHA (full) | `<TBD>` |
| Branch / PR / issue | `feat/p0-controls` / `<PR link>` / `#7` |
| Timestamp + timezone | `<TBD>` |
| Executor (role, independence) | `<TBD — e.g. QA/owner; non-builder where possible>` |
| OS / arch | `<TBD>` |
| Node / npm (`node --version`, `npm --version`) | `<TBD>` (expected Node from `.nvmrc` 22, npm from lockfile) |
| Playwright version (`npx playwright --version`) | `<TBD>` |
| Browser builds (Chromium, WebKit revisions/builds) | `<TBD>` |
| Working tree state (`git status --short`) | `<TBD — expect clean checkout at revision>` |
| Artifact location / checksum | `<TBD>` |

## 1. Automated local & CI gates (AC-09; AC-04 E2E, Chromium/WebKit desktop only)

Record each command with exit status, expected and actual output. Do not pre-fill `PASS`.

| EVD-ID | AC-ID | gate | protocol / command + exit status | expected | actual | result | artifact link | gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EVD-P0-01 | AC-09 | G1 clean install | `npm ci` (exit `<code>`) | Exit 0, clean lockfile install, no lockfile diff | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-02 | AC-02 prep, AC-09 | G1 content validation | `npm run validate:content` (exit `<code>`) | Exit 0, canonical `content/mvp.json` valid | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-03 | AC-09 | G1 typecheck | `npm run typecheck` (exit `<code>`) | Exit 0, no TS errors | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-04 | AC-09 | G1 lint | `npm run lint` (exit `<code>`) | Exit 0, no errors | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-05 | AC-04, AC-09 | G2 unit tests | `npm run test` (exit `<code>`) | Exit 0; controller/pointer/sensor/content suites pass (unit stubs do not prove sensors) | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-06 | AC-09 | G1 build | `npm run build` (exit `<code>`) | Exit 0; `dist/` produced from exact revision | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-07 | AC-09 | G1 verify | `npm run verify` (exit `<code>`) | Exit 0 (validate:content, typecheck, lint, test, build) | `<actual>` | NOT_RUN | `<link>` | `<none/gap>` |
| EVD-P0-08 | AC-04, AC-09 | G2 E2E Chromium desktop | `npm run test:e2e -- --project=chromium` (exit `<code>`) | 9 tests pass, exit 0, no retries (workers=1, retries=0), no unexpected console/page/network errors | `<actual>` | NOT_RUN | `<link>` | Desktop emulation only |
| EVD-P0-09 | AC-04, AC-09 | G2 E2E WebKit desktop | `npm run test:e2e -- --project=webkit` (exit `<code>`) | 9 tests pass, exit 0; no unexpected errors; WebGL2 available | `<actual>` | NOT_RUN | `<link>` | Desktop emulation only |
| EVD-P0-10 | AC-04, AC-09 | G2 E2E landscape small viewport | `npm run test:e2e -- --project=chromium-landscape-phone` (exit `<code>`) | 9 tests pass at 844×390 with `hasTouch` (emulated viewport, desktop browser) | `<actual>` | NOT_RUN | `<link>` | Emulation ≠ physical phone |
| EVD-P0-11 | AC-09 | G1 CI workflow | CI run URL for this revision; `npm ci`, audit triage, `npm run verify`, Playwright install, `npm run test:e2e`, artifacts on failure | Workflow valid and green; required-check enforcement is a branch-protection decision (not verified here) | `<actual>` | NOT_RUN | `<link>` | Branch protection NOT_VERIFIED until configured |

Browser/environment detail to attach with EVD-P0-08..10: exact Playwright version, Chromium and
WebKit build/revision reported by the run, launch flags (desktop headsets/headless), and whether
software WebGL (SwiftShader/etc.) was used. Record any retry count and flaky test name.

## 2. Desktop control matrix (Chromium + WebKit; AC-04, AC-09 desktop scope only)

Coverage comes from `tests/e2e/control-testbed.spec.ts`. Fill `<actual>` per browser project; the
result applies only to desktop browser/E2E scope. Emulated touch viewport does not satisfy
physical-device sensor/haptic/PWA criteria.

| EVD-ID | AC-ID | gate | protocol (E2E test / manual step) + exit status | expected | actual (per project) | result | artifact link | gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EVD-P0-20 | AC-04 | G2 boot/menu | `boots to Idle menu with content summary and no runtime errors` | Title contains "Bad Heart"; phase `Idle`; Start visible; Pause/Resume/Restart/FIRE/debug/portrait hidden; content summary contains 24, 6, 10; no console/page errors or failed same-origin requests (only optional `/favicon.ico` 404 tolerated); no external requests | `<actual>` | NOT_RUN | Playwright report/trace | Desktop only |
| EVD-P0-21 | AC-04 | G2 touch/mouse aim + Auto fire | `start shows debug readouts and Auto canvas drag aims and fires only while held` | Start → `Running`, Pause visible, debug overlay toggle works with all 9 readouts; canvas-center drag right increases yaw (wrapped 0–360) by >0.5°; drag up increases pitch by >0.5°; Auto fire indicator + debug fire intent active only while held on canvas (running, reticle valid); released → hidden/no; drag does not toggle phase or fire mode | `<actual>` | NOT_RUN | Playwright report/trace | Mouse pointer on desktop; real touch timing NOT_RUN |
| EVD-P0-22 | AC-04 | G2 Manual fire + no auto fire | `Manual fires via FIRE hold and Space, and canvas drag never auto fires` | FIRE visible only running+manual; pointer hold shows fire intent, press does not nudge yaw; release clears; canvas drag in Manual aims but never shows fire indicator/intent; Space hold/release fires and clears; toggling to Auto hides FIRE | `<actual>` | NOT_RUN | Playwright report/trace | Hardware keyboard/mouse; mobile keyboard NOT_RUN |
| EVD-P0-23 | AC-04 | G2 pause / ghost-fire gating | `Escape pause while FIRE is held clears intent and resume requires a new press` | Held FIRE + Escape → `Paused`, Resume/Restart visible, FIRE hidden, indicator hidden, fire intent no; release while paused then Resume → `Running`, no ghost fire; explicit new press works | `<actual>` | NOT_RUN | Playwright report/trace | Desktop only |
| EVD-P0-24 | AC-04 | G2 pause button / restart reset | `pause button gates aim and restart resets yaw and pitch to zero` | Pause button → `Paused`; canvas drag while paused changes neither yaw nor pitch; Restart → `Running`, yaw and pitch reset to 0.0 (±0.2), fire intent no | `<actual>` | NOT_RUN | Playwright report/trace | Desktop only |
| EVD-P0-25 | AC-04 | G2 portrait / safe orientation | `portrait viewport pauses and requires explicit resume after returning to landscape` | Running → 390×844 shows portrait overlay, phase `Portrait`, FIRE/fire indicator hidden, Pause/Resume not actionable; restore landscape → overlay hidden, `Paused`; explicit Resume → `Running`, no ghost fire | `<actual>` | NOT_RUN | Playwright report/trace | Viewport resize emulation; real device rotation/notch safe-area NOT_RUN |
| EVD-P0-26 | AC-04 | G2 sensor-unavailable fallback | `unsupported DeviceOrientation falls back immediately to Touch with notice and keeps Auto fire` | With `DeviceOrientationEvent` forced undefined: select Motion → sensor panel + Enable motion visible; Enable → notice visible within 1.8 s (well before any 2 s no-sample timer) containing "Touch", `mode-touch` `aria-pressed="true"`, Motion not pressed, sensor state unsupported/off, fire mode still Auto, FIRE hidden while running, no page errors | `<actual>` | NOT_RUN | Playwright report/trace | Synthetic unsupported capability; real permission deny/no-sample/stale paths NOT_RUN |
| EVD-P0-27 | AC-04 | G2 layout / no scroll / safe area | `layout has no page scroll and keeps controls in safe viewport across landscape sizes` | At 1280×720, 844×390, 667×375: no document overflow in either axis, scroll offsets 0; canvas visible; Pause, FIRE mode/debug toggles, Touch/Motion/Hybrid and FIRE visible, inside viewport and hit-testable; FIRE fully inside viewport at bottom-right (right edge ≥ width−260, bottom edge ≥ height−200) | `<actual>` | NOT_RUN | Playwright report/trace | Viewport emulation without notch/OS bars; physical safe-area NOT_RUN |
| EVD-P0-28 | AC-04, AC-09 | G2 fatal fallback / Retry | `WebGL2 failure shows a clickable fatal fallback whose Retry reloads the app` | With `getContext('webgl2')` forced to null: fatal panel visible with "WebGL2 is required", HUD absent, Retry button hit-testable and a real pointer click reloads the page showing the fatal panel again (boot count ≥2) | `<actual>` | NOT_RUN | Playwright report/trace | Synthetic WebGL2 denial; real GPU context loss NOT_RUN |

Explicit non-claims for section 2: Chromium/WebKit desktop runs (including the emulated
`chromium-landscape-phone` project) do **not** validate physical sensors, permission prompts on
real OS/browsers, calibration drift, haptics, real touch latency, installed PWA, or phone GPU/FPS.
Those remain `NOT_RUN` in section 3.

## 3. Physical-device UAT matrix (QA/owner; AC-04, AC-07, AC-05/06 where noted)

**All rows are `NOT_RUN` until QA/owner supplies real device evidence.** Fill one column per tested
device/install mode; use additional columns for low/mid/high Android or other browsers. Record
device model, OS build, browser/version, browser vs. installed PWA, screen resolution/refresh,
approximate battery state (no serial numbers/private identifiers), game revision SHA, and
orientation (landscape-left and landscape-right).

Columns (minimum, per `verification/INDEX.md` and `docs/CONTROLS.md`):
`Android Chrome browser` | `Android Chrome installed PWA` | `Android other browser (name)` |
`iPhone Safari browser` | `iPhone installed PWA`.

| EVD-ID | AC-ID | UAT check / protocol | expected | Android Chrome browser | Android Chrome PWA | Android other | iPhone Safari | iPhone PWA | result (all) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EVD-P0-40 | AC-04 | Device/OS/browser/revision/orientation record; open app over HTTPS or authorized TLS | Metadata recorded; app boots in landscape, no blank screen | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-41 | AC-04 | Touch: hold/drag aim at 10 test targets after 30 s practice; record time-to-first-human-control and touch success | ≥8/10 targets; continuous drag wraps; pitch clamped; no page scroll | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-42 | AC-04 | Touch Manual two-finger: fire with second thumb while dragging; release fire while aiming; release aim while firing; leave canvas during drag; pointercancel | Zero ghost shots; second finger never hijacks aim; capture persists; cancel clears | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-43 | AC-04 | Tap all HUD controls, pause/resume/restart, FIRE hitbox; check notch/browser-bar safe area in both landscape directions | No camera nudge on HUD taps; controls usable/reachable; no overlap with system bars | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-44 | AC-04 | Motion: select Motion, tap Enable motion; handle allow and deny separately (reset browser permission as needed, no coercion) | Allow: explicit gesture prompt handled; Calibrate available. Deny: immediate Touch fallback + notice; fire mode preserved; zero ghost fire | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-45 | AC-04 | Calibration: hold comfortably, tap Calibrate; unstable/insufficient attempts | Stable sampling over ~350 ms with ≥5 samples; rejects movement/insufficient; brief success; last valid fallback on retry | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-46 | AC-04 | Motion neutral: 30 s stationary | No movement in Motion (neutral stops); no uncommanded auto fire | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-47 | AC-04 | Motion turn: deliberate 90° turn at chosen sensitivity; tilt left/right/up/down; sweep 360° in landscape-left and landscape-right | 90° within ≤2 s; 360° reachable; no axis reversal when landscape swapped; pitch clamps | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-48 | AC-04 | Hybrid: coarse swipe + fine gyro adjust at 10 small targets; 30 s stationary drift | Coarse+fine additive without double-apply; 30 s stationary median drift ≤2° | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-49 | AC-04 | Sensor loss/fallback (if reproducible: OS permission revoke/background/cover sensor): stale >500 ms and >2 s | Stale suppresses auto/aim; >2 s falls back to Touch, pauses, shows notice; no ghost fire | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-50 | AC-04 | Lifecycle: rotate landscape→portrait→landscape, call/background/home, return, explicit Resume and Recalibrate | Portrait overlay + not actionable; no auto fire on return; explicit resume/recalibrate required; aim does not jump | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-51 | AC-05 | Android haptic pulse on supported device (OS haptics enabled) and throttle; pause/visibility stops; iOS/no-vibration fallback | Android: pulses ≤1/80 ms, stop on pause/visibility. iOS/unsupported: no vibration calls, non-strobe visual fallback, no errors | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-52 | AC-04, AC-07 | Performance: 3-minute worst-wave (wave 10 fixture) run with local diagnostics | Record median FPS, p95 frame ms, draw calls, triangles, voices, active peaks; targets low ≥30 FPS/p95 ≤50 ms, mid ≥55 FPS/p95 ≤33 ms (or record gap/FAIL) | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-53 | AC-07 | Stability: 15-minute repeated gameplay run | No crash/unrecoverable error/runaway heat; note thermal slowdown/resolution changes | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |
| EVD-P0-54 | AC-06 (if in scope) | PWA install path over HTTPS; airplane-mode reopen; note P0 scope excludes full PWA pack | Record install/offline result or mark NOT_RUN/N/A for P0 | `<fill>` | `<fill>` | `<fill>` | `<fill>` | `<fill>` | NOT_RUN |

## 4. Gaps and limitations log

- `NOT_RUN` items must be listed here with owner/next action (e.g. "physical Android/iOS devices
  unavailable → sensor, haptic and installed-PWA claims blocked; touch fallback only").
- Desktop browser/E2E limitations to note: headless/software WebGL, synthetic pointer events, no
  real hardware sensors, no real GPU/thermal measurement, no iOS/Android OS permission UI.
- Known P0 scope limits: no weapon/shot/target logic (`isReticleValid` defaults true), no audio/PWA
  pack deployment; do not report those as tested.
- Retry/flake notes: Playwright is configured serialized (`workers: 1`, `fullyParallel: false`, `retries: 0`) so software-WebGL contention cannot mask flakes via retries; record any failed attempt, test name, and whether a rerun passed cleanly.
  Rectifying a test by weakening assertions requires reviewer/owner decision, not builder edit.
- Artifacts sanitized? `<yes/no + note>`; no raw sensor logs or private data included.

## 5. Authorized decision (separate from EVD rows)

| Field | Value |
| --- | --- |
| Decision scope | `<e.g. G0 P0 review, local simulation continuation, release claim>` |
| Decision authority | `<owner or delegated role>` |
| Decision date/timezone | `<TBD>` |
| Revision SHA considered | `<TBD>` |
| Summary | `<TBD — cannot change PASS/FAIL/NOT_RUN results in this file>` |
| Open blockers / next action | `<TBD>` |
