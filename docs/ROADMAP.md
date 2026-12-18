# Build sequence & gates
Every slice has owner, output, acceptance criteria and dependencies. Workstreams parallel only where interfaces stable. Owner requested documentation and channels—not coding or deployment performed at genesis. Issue #7 is ready to claim; subsequent issues created by coordinator once prior evidence reviewed. All agents ACK access first.

| Slice | Accountable | Scope/output | Acceptance & dependency |
|---|---|---|---|
| P0A | t3code | project scaffold, Node/npm lock, Vite/TS/Three, scripts/CI draft, abstract stationary 360° scene + target spheres, validation | Clean commands pass, no real art; source boundaries; AC-09. |
| P0B | t3code + Dịu QA | Input modes, touch/pointer, sensor capability/permissions/calibration, manual/auto, aim assist option, safe-area HUD/pause + local debug | AC-04; actual Android/iOS tests or documented NOT_RUN; no ghost fire. P0A first. |
| P0C | Archimedes | Research rights-verified art/audio candidates and sample/feedback test, asset manifest; benchmark plan | AC-05/07 preparation; no unlicensed media/spend; parallel to P0. |
| G0 | Aletheia + Dịu, Tâm if scope conflict | Review P0 controls clips/logs, suggest tuning; choose baseline | Touch fallback must work regardless sensors. Fix FAIL before P1; sensor tests missing explicitly block corresponding platform claims/release, may allow local simulation development with owner's review. |
| P1 | t3code | pure sim FSM, content loader, scheduling, 7 behaviors, all 24 types with placeholders, caps/timeouts, HUD score/health, basic weapon/special runtime and result screen | AC-01/02/03 logic, deterministic fixtures; all 10 waves completes; no stuck queues. G0 review first. |
| P2 | t3code + Archimedes | turret transforms, six weapons visual/audio cue mappings, support feedback, first legal assets, spatial mix/pools; 3 weather modes, original map; haptics | AC-03/05/07. Start with complete representative vertical slice: wave1 + delta drone + tracked UGV + helicopter in debug, then replace all placeholder asset IDs. P1 core contracts stable. |
| P3 | t3code | offline pack/update/install/settings/local saves, error/recovery/context-loss; adaptive quality | AC-06/07/08/09; no backend; HTTPS staging authorized separately. P2 build playable. |
| P4 | Dịu (QA), Archimedes (rights/perf), Aletheia (review) | actual-device full campaign UAT, accessibility, audio, license check, telemetry-free audit, exploit/regression tests, tuning | all AC-01..09, independent evidence, no critical defects. P3. |
| P5 | Tâm release decision | reviewed revision, preview/production authorization separately, package, deployment/rollback, smoke | G4 owner approval; no deployment until authorized. |

## Task implementation order inside P0
1. Choose exact dependency versions (locked) and TypeScript interfaces. Create readme local build steps and content validator. Unit tests run in Node; E2E installs Playwright browsers in CI.
2. Toy scene: original simple horizon and 8 direction markers + moving abstract targets; separate render from simulated orientation; measure test FPS. Add debug yaw/pitch & sensor state.
3. Touch pointer roles, safe areas, pause; manual/auto logic tested without sensors. Add menu toggles sensitivity, reduced motion. Desktop pointer test path.
4. Sensor abstraction + simulated adapter for automated tests; explicit permission button, calibration, landscape remap, motion rate, hybrid delta, missing/stale fallback; physical phone UAT. No raw sensor logging.
5. Haptic capability probe and pulse event, basic audio unlock and a short owned temporary test sound if available (not final). Provide simple no-sensor phone path.
6. PR with commands, actual outputs, screenshots/recordings or NOT_RUN; reviewer posts issues. No complete battlefield before control risk addressed.

## P1 completion definition
Runnable offline-dev local app; every game rules test, deterministic debug wave replay, all fixture references validated. All toy enemies spawn/advance or expire; weapons/specials have visible feedback; results/restart never leaks state. UI touch and portrait pause. Placeholders explicitly marked temporary; not final playable quality.

## Definition of done per PR
Scoped issue and branch; acceptance IDs; no unrelated changes; code/type/lint/test/build log and version; new negative/regression tests; actual screenshots/video where relevant; clear limitations; asset rights manifest if media; updated live state if material; review by another authorized role; no self-waiver. Release readiness separately decided by owner.
