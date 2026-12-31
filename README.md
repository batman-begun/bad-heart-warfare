# Bad Heart: Warfare

Original mobile-first 3D arcade defense game: a stationary, modular near-future bunker faces waves of infantry, armored vehicles, aircraft, unmanned robots and naval units. Depth in the battlefield; simplicity in the controls.

**Stage:** P0 control testbed implemented locally in the public-safe P0 integration candidate; desktop automated gates pass while physical-device sensor/haptic/PWA UAT remains `NOT_RUN`; no release or deployment. **Visibility:** public (reviewed safe material only; owner decision 2026-12-31). **Owner:** repository owner. **Baseline:** design v0.1, 2026-12-19.

## Start here
- [AGENTS.md](AGENTS.md) — entrypoint, authority, role assignments and working protocol.
- [Intent & MVP](intent/INTENT.md) — locked direction, exclusions and success criteria.
- [Game design](docs/GAME-DESIGN.md) — rules, encounter pacing, weapons, enemies, scoring, UX.
- [Mobile controls](docs/CONTROLS.md) — touch, motion, hybrid, manual/auto fire, haptics.
- [Architecture](docs/ARCHITECTURE.md) — module boundaries, engine, build and deployment.
- [Audio & visuals](docs/ASSETS-AUDIO-VISUAL.md) — assets, animation, spatial sound and licensing.
- [Content data](content/mvp.json) — canonical initial synthetic balance values, roster and waves.
- [Build roadmap](docs/ROADMAP.md) — sequential slices, ownership, deliverables and acceptance.
- [Verification](verification/INDEX.md) — criteria, UAT and evidence.
- [State](state/STATUS.md) — current priority, blockers and next action.
- [Agent collaboration](docs/COLLABORATION.md) — GitHub issue channels, handoffs, PR and notification protocol.

Start with the control testbed, not a complete visual battlefield. Do not deploy or buy assets without owner approval. All military references are generic visual inspiration for fictional arcade content, not operational simulations. No assets or levels from existing games are to be copied.

## P0 control testbed (local development)

Branch `feat/p0-controls`, issue #7. Scope and work packages: [docs/P0-PLAN.md](docs/P0-PLAN.md). The testbed is an abstract 360° arena and input lab, not the game: no weapons/shots, damage, scoring, enemies roster, audio, PWA or deployment.

Requirements: Node `>=22.12` (`.nvmrc` pins 22 LTS; lockfile committed). Commands:

```bash
npm ci
npm run dev              # http://127.0.0.1:5173
npm run validate:content # schema/roster/wave validation of content/mvp.json
npm run typecheck
npm run lint
npm run test             # Vitest unit/integration (jsdom)
npm run build            # tsc --noEmit + vite build
npm run verify           # validate + typecheck + lint + test + build
npm run test:e2e         # Playwright Chromium/WebKit; install browsers once with: npx playwright install chromium webkit
```

Controls in the testbed: drag the canvas to aim (Touch), choose Motion/Hybrid and use **Enable motion** (explicit permission in a user gesture) then **Calibrate** on a sensor-equipped phone; Esc pauses/resumes; holding the on-screen **FIRE** button or Space fires while Manual mode is selected. Desktop mouse/keyboard and emulated sensor fixtures exercise the same code paths, but cannot prove physical phone gyroscope, haptic, thermal or installed-PWA behavior. Those device gates are tracked as `NOT_RUN` in verification evidence until QA/owner runs them on real hardware.

Limitations while P0 is in review: sensor axis conventions need physical-device UAT; no reticle/target validity gating exists yet (Auto fire intent is gated on control state only); no PWA/offline cache; no audio; no gameplay simulation/waves; desktop Q/E weapon-cycle binding is deferred to P1 with the weapon system (P0 Manual fire is FIRE hold or Space). Calibration/recalibration is offered in Motion/Hybrid when waiting or stale; active sensors keep the Calibrate button hidden. Updated live status: [state/STATUS.md](state/STATUS.md).
