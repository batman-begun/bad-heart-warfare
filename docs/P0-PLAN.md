# P0 plan — control testbed work packages

**Branch:** `feat/p0-controls` (base `main` `42ab52f`). **Task:** issue #7. **Scope:** docs/ROADMAP.md P0 + docs/CONTROLS.md.
**Required gates:** AC-04 (controls) and AC-09 (scaffold/reproducible build). No full game, art, audio, PWA or deployment.
**Status vocabulary:** PASS / FAIL / INCONCLUSIVE / NOT_RUN. Desktop browser evidence never proves physical phone sensors.

## Strategy

1. Lead freezes contracts and a compiling scaffold first (lead-owned files below), so every package can proceed without waiting on another package.
2. Five packages run in parallel on disjoint file sets in the same checkout. Each owner only writes its listed files, adds no dependencies, and runs scoped tests. Lead integrates afterward.
3. A separate review package (WP6) starts only after integration; findings are fixed by the owner and re-tested.
4. Physical Android/iOS sensor, haptic and PWA install tests remain **NOT_RUN** unless the owner or QA supplies device evidence. No PASS is claimed from emulation.

## Work packages

| WP | Owner | Files (exclusive write) | Deliverable | Acceptance / tests | Depends on |
|---|---|---|---|---|---|
| WP0 | lead (t3code) | `package.json`, lockfile, `.nvmrc`, `.gitignore`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `index.html`, `src/main.ts`, `src/app/**`, `src/controls/controller.ts`, `src/controls/aim.ts`, `src/controls/types.ts`, `tests/app/**`, `README.md`, `state/STATUS.md`, `verification/runs/**` | Scaffold, pinned lockfile, settings persistence, controller gating + fixed-step loop, boot/fallback, evidence summary | AC-09 clean `npm ci`/verify/build; controller unit tests (ghost fire, pause/restart, invalid content/WebGL fallback) | — |
| WP1 | sub-agent | `src/controls/pointer-math.ts`, `src/controls/pointer.ts`, `tests/controls/pointer*.test.ts` | Touch drag mapping, per-frame cap, multi-pointer roles (aim vs fire), pointer capture, cancel/blur/hidden/orientation reset | Unit: drag sign, sensitivity clamp, 45° cap, wrapping, role separation, second finger on fire never hijacks aim, cancel/out-of-canvas release, reset; AC-04 | WP0 contracts |
| WP2 | sub-agent | `src/controls/sensor-math.ts`, `src/controls/sensor.ts`, `tests/controls/sensor*.test.ts` | DeviceOrientation permission in user gesture, screen-angle mapping, calibration (~350 ms, ≥5 stable samples), Motion rate mapping, Hybrid fine delta, stale 500 ms / fallback 2 s, suspend/dispose listeners | Unit with synthetic quats/fake window + fake timers: permission granted/denied/unsupported, no-sample timeout, axis/orientation fixtures, neutral drift zero, calibration rejects unstable/insufficient, stale suppresses, dispose removes listeners; AC-04 | WP0 contracts |
| WP3 | sub-agent | `src/render/arena.ts`, `src/ui/hud.ts`, `src/ui/styles.css`, `tests/ui/**` (optional pure tests) | Abstract 360° Three.js arena (horizon, 8 direction markers, target shapes, reticle), safe-area HUD, mode/fire/sensitivity controls, enable/calibrate motion UI, debug overlay, portrait overlay, FPS/frame stats, reduced motion, WebGL2 error | Runs in desktop Chromium/WebKit; debug shows FPS, pointer type, aim state, sensor status, sample rate, valid samples, yaw/pitch; no scroll in landscape; data-testid contract | WP0 contracts |
| WP4 | sub-agent | `src/content/**`, `tools/validate-content.ts`, `tests/content/**` | Schema v1 `GameContent` types + validator for canonical `content/mvp.json`; CLI; negative fixtures; boot parser returns typed errors | `npm run validate:content`; tests reject duplicate ID, missing ref, invalid unlock, NaN/negative, roster ≠ 24, wave coverage gap, unknown behavior/projectile/domain, excessive queue; AC-02 prep, AC-09 | WP0 contract |
| WP5 | sub-agent | `.github/workflows/ci.yml`, `playwright.config.ts`, `tests/e2e/**`, `verification/P0-EVIDENCE-FORMAT.md` | Playwright Chromium+WebKit desktop tests for menu→start→pointer drag→fire mode→pause→resume→restart, portrait overlay, debug overlay, keyboard manual hold, no console errors; CI running verify + E2E | E2E spec passes against integrated app (lead runs after WP3); CI workflow valid; no device PASS claimed; AC-04/AC-09 desktop only | WP0 contracts + fixed selectors |
| WP6 | reviewer sub-agent | report only (no writes) | Adversarial review of diff vs docs/CONTROLS.md, docs/ARCHITECTURE.md, issue #7; tries to falsify ghost-fire/gating/permission/stale claims | Findings list with file:line and severity. Lead fixes FAIL before PR/handoff | WP0–WP5 integrated |

## Frozen DOM contract (WP3 produces, WP5 queries, WP0 wires)

- Canvas: `#arena-canvas` (`data-testid="arena-canvas"`), HUD root `#ui-root`.
- Test IDs: `phase-label`, `start-button`, `pause-button`, `resume-button`, `restart-button`, `fire-button`, `fire-mode-toggle`, `mode-touch`, `mode-motion`, `mode-hybrid`, `enable-motion-button`, `calibrate-button`, `touch-sensitivity`, `motion-sensitivity`, `hybrid-sensitivity`, `reduced-motion-toggle`, `debug-toggle`, `debug-overlay` (contains `debug-fps`, `debug-yaw`, `debug-pitch`, `debug-sensor-state`, `debug-fire-intent`, `debug-pointer-type`, `debug-aiming`, `debug-sensor-rate`, `debug-samples`), `notice`, `portrait-overlay`, `sensor-panel`, `sensor-message`, `fire-indicator`, `content-summary`.
- All interactive HUD nodes carry `data-hud`; HUD root is `pointer-events:none`, controls `pointer-events:auto`; fire button sits bottom-right within safe-area inset.
- `fire-button` is visible/enabled only while `phase === "running"` and `fireMode === "manual"`.
- `enable-motion-button` shown when motion/hybrid selected and sensor state `off`/`denied`/`unsupported`; `calibrate-button` shown when permission granted and not active/calibrated (state `waiting`/`stale`). `sensor-message` shows status message.

## Gating rules (single source: lead controller)

- No aim/fire while `phase !== running` (idle/paused/portrait/blur/hidden) or pointer is on HUD.
- Touch aim = accumulated drag delta from canvas pointer; Auto fire = aim contact AND running AND reticle valid; Manual = fire button or Space hold AND running.
- Motion aim = sensor frame rates only while `active` (calibrated + fresh); Auto = active AND running AND reticle valid; Manual never implicit.
- Hybrid aim = touch drag + sensor fine delta; Auto = active-sensor semantics when calibrated+fresh; `stale` suppresses auto entirely; never-enabled/denied falls back to touch Auto semantics.
- Sensor lost > 500 ms: stale, aim paused, auto suppressed, recalibrate required; > 2 s: fallback to Touch, pause if running, notice. Denied/unsupported on enable: immediate Touch fallback with notice, fire mode preserved.
- Pause/blur/hidden/orientation/resume: clear pointer roles, deltas and fire; suspend sensors and clear calibration (explicit re-enable/recalibrate required); restart resets yaw/pitch to 0.
- No reticle-validity/target logic in P0 (`isReticleValid` hook defaults true); no shots, damage or scoring exist. Documented limitation.

## Timeline / sequencing

1. Lead: scaffold + contracts + lockfile + initial green verify (blocking, short).
2. Parallel: WP1, WP2, WP3, WP4, WP5 (sub-agents) while lead builds controller/app/settings/storage/tests in parallel on its own files.
3. Lead integrates, runs `npm run verify`, `npm run test:e2e` (Chromium; WebKit if browser available), fixes failures.
4. WP6 review in parallel with lead evidence capture; fix findings; rerun.
5. Commit series, open PR to `main` linking #7 and AC-04/AC-09; handoff in #7/#2; update `state/STATUS.md`; no merge/deploy.
