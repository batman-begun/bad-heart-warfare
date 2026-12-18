# Technical Design Document — blueprint v0.1

## Stack and rationale
Mobile-first static client, no server/API/auth for MVP. TypeScript strict + Vite + vanilla Three.js renderer (WebGL2) + HTML/CSS HUD; no heavyweight UI framework necessary. Node.js 22 LTS (>=22.12), npm, Vite 7, TypeScript 5.x, Three.js compatible version pinned by lockfile. Start by verifying registry versions and Node requirements; commit exact resolved dependencies, node version and package-lock.json. Vitest for unit/integration, Playwright Chromium/WebKit desktop/mobile viewport for behavior; real phones are authoritative for sensors/thermal/audio. ESLint/typescript-eslint and Prettier can be pinned in P0. vite-plugin-pwa/Workbox or thin own SW (choose Workbox when feasible); keep SW code/version explicit. No WebGPU dependence/native wrapper. Alternative Babylon/Unity WebGL offers features but larger runtime/overhead and unnecessary physics; revisit only if measured blocker. WebGL2 capability check at boot; if unavailable show supported browsers/Retry, not blank screen.

Planned commands (not yet executed):
- npm ci (after lockfile committed); npm run dev (Vite, host 0.0.0.0 if local LAN; sensor only HTTPS/localhost, so use authorized TLS staging for physical phone or trusted local HTTPS)
- npm run typecheck (tsc --noEmit); npm run lint; npm run test (vitest run), npm run test:e2e, npm run validate:content; npm run build; npm run preview
- npm run verify executes content validation + typecheck + lint + unit tests + build; CI also runs E2E, npm audit --omit=dev (triage findings, no blind dependency upgrades). All scripts present before P1. Include .nvmrc and package.json engines, lockfile. CI on PR and main; gate not enforced until actual branch configuration and independent owner review.

## Source layout (planned, no app code at genesis)
    src/
      main.ts                   bootstrap + capability, page lifecycle, run orchestrator
      app/                      Menu, settings, route/controller, localization
      sim/
        types.ts                pure TS data models and events, no DOM/rendering imports
        world.ts                fixed step, game FSM, state transitions
        rng.ts                  seeded RNG
        waves.ts                schedule/queue/caps and timeouts
        enemies.ts              archetype strategy movement, hit shapes, health, timer
        weapons.ts              weapon runtime, shots, lock/charge, heat, reload/switch
        supports.ts             support effects
        targeting.ts            pure hit/range/domain and occlusion tests
        score.ts                event-based score
      controls/                 pointer, sensor adapters, calibration, input mixer/permissions
      render/                   Three scene/camera, models/LOD/animation, effects/pool
      audio/                    Web Audio engine, buffers, mixing, spatial emitter lifecycle
      feedback/                 haptic capability scheduler, camera shake presentation
      ui/                       HUD DOM, menus, accessibility, input hints
      content/                  loader/type/schema/validation, generated typed fixture
      storage/                  versioned local settings/results, no network
      pwa/                      install flow, pack manager, update coordination
      diagnostics/              local-only FPS/event metrics, mock input
    content/mvp.json            canonical versioned seed
    public/                     manifest/icons + optimized licensed/owned runtime asset packs
    assets/manifest.json        provenance, rights, source pointer; no raw unlicensed assets
    tests/                      unit, integration, e2e, fixtures
    tools/                      schema validation, asset conversion/size audit, build metadata
    .github/workflows/          CI
    verification/runs/          sanitized evidence summaries; no huge video in git

## Dependency boundaries
sim and content types pure, independent of DOM/Three/audio/storage. Controls produce InputFrame only, renderer consumes readonly snapshots and event batch; only orchestrator may call sim.step. Audio/feedback consume committed events; must never modify gameplay. UI sends intents via orchestrator; storage only persists settings/result; SW/pack manager no access to simulation state. All network same-origin static assets; no external cross-origin runtime dependencies, no tracking. Use async asset loader with AbortController and lifecycle cleanup. Destroy scene disposes materials/textures/geometries with ref counts, listeners/AudioNodes/timers clean on restart/menu/background. No direct UI rendering inside hot sim loop; HUD updates on changed values/throttled 10Hz; reticle render each frame.

## Data and interface contract
Schema v1 content/mvp.json:
- gameVersion, status, arena config/limits, defaults, enemies[], weapons[], supports[], waves[]; unique stable IDs, non-negative HP, damage/score/magazine/cooldown, finite speed/ranges, valid domain/behavior/projectile enums, unlock waves 1..10, wave groups reference existing enemy, interval positive, count integer, start < maxDuration, all 24 included. Validate every load and CI. Reject invalid content with visible retry/error rather than silently overriding. Derived scheduled count; don't duplicate JSON in code. JSON changes gated by schema + rule tests. Set language labels via i18n dictionary keyed ID; name fallback in fixture.
- Units use fictional virtual units, seconds, degrees, HP and normalized ratios. Use radians internally if Three requires conversion at render API boundary only.
- Runtime types (illustrative signatures to implement):
    type GamePhase = 'boot'|'menu'|'drill'|'countdown'|'wave'|'intermission'|'paused'|'victory'|'defeat'|'error';
    type AimMode = 'touch'|'motion'|'hybrid';
    type FireMode = 'auto'|'manual';
    type InputFrame = { yawDeltaDeg:number; pitchDeltaDeg:number; fireIntent:boolean; fireMode:FireMode; switchWeaponId?:string; activateSpecial:boolean; pause:boolean; timestampMs:number };
    type EntityState = { eid:number; typeId:string; domain:'ground'|'air'|'sea'; position:[number,number,number]; hp:number; alive:boolean; statusUntilS?:number };
    type WorldSnapshot = { tick:number; simTimeS:number; phase:GamePhase; yawDeg:number; pitchDeg:number; bastionHp:number; score:number; wave:number; remaining:number; enemies:readonly EntityState[]; activeWeaponId:string; mag:number; heat:number; reloadRemainingS:number; supportId:string; supportCooldownS:number };
    type GameEvent = { eventId:number; tick:number; kind:EventKind; position?:[number,number,number]; entityId?:number; weaponId?:string; amount?:number; variant?:string };
EventKind: wave-start, wave-end, spawn, shot, lock-start, lock-lost, charge-start, charge-cancel, hit, destroy, damage-bastion, escape, reload-start, reload-end, overheat, cooled, weapon-switch, support-start, support-end, victory, defeat, pause, resume. Unique eventId, monotonic tick, event consumers dedup by eventId. Emit once after state change. Spatial positions world coordinates. Haptic/shake cues derived from kind with accessibility settings. Debug trace may store synthetic events (not real sensor streams) only in memory, clear on restart.
- Commands queued once at frame boundary, idempotent where appropriate (pause already paused; support cooldown prevents double; switch same id noop). Settings apply via normalized storage adapter; input settings current each frame, never raw unsanitized URL/string values.
- Settings persistence: localStorage key bhw.settings.v1, bhw.stats.v1; safe try/catch, schema validation/default normalization, no PII. No persistent raw sensor, no network. session/game in memory. Restart explicitly clears world, queues, active pooled references and transient timers; seed set at new run.

## Frame lifecycle
requestAnimationFrame drives loop; clamped real delta max 100ms, fixed dt=1/60 simulation, max 5 steps/frame; discard excess backlog with diagnostic counter to avoid spiral after hitches. No offline catch-up. Use input accumulators consumed once per step, clamp and interpolate camera/render transforms; sensor time integrated only once, no multiplier at high display refresh. Pause clears accumulator, inputs; stop sim/audio loops or mute/suspend (except menu ambience). Resume resets timestamp. One RAF chain and one event subscription set.
Rendering: PerspectiveCamera ~65° vertical FOV initial adjustable, near .1, far 240 units; yaw/pitch quaternion; weapon view model separate overlay camera or scene/layer so no world clip; no independent recoil affecting actual aim unless explicit future design. Occlusion simple authored geometry. Renderer quality tier chosen after boot heuristic + rolling device metrics; effects and LOD only, simulation constant.

## PWA/runtime packaging
Manifest name Bad Heart: Warfare; short_name Bad Heart; start_url and scope relative deployment path; display:standalone, display_override:[fullscreen,standalone] when recognized; orientation:landscape; background/theme dark charcoal; 192/512 normal/maskable icons before staging. iOS can show status bar/ignore orientation locks, use safe-area insets and rotate screen notice; Android fullscreen only where supported and user gesture, fallback standalone. Install affordance via beforeinstallprompt only if emitted; iOS manual help, no fake prompt. Use HTTPS. Handle WebGL context lost by pause + accessible recovery/reinit from last in-memory snapshot if possible or clear restart; resource cleanup. Loading progress bytes when length known else indeterminate status.
- SW precache versioned app shell/core assets, content fixture, immutable hashed code. Build pack manifest with packVersion, each URL/bytes/hash/critical flag. Essential pack and optional quality audio/model packs cached via explicit Download offline action, show bytes/errors; atomically switch local complete marker only when all required files fetched and verified; retry missing, handle quota, evicted cache by integrity check/notice. No claim offline-ready while partially cached. Use cache-first hashed assets, network-first with offline fallback app shell; no unsafe cross-origin response. Keep previous compatible shell until idle and successful activation; never skip waiting mid-run. On update: show New version ready in menu; confirm reload, content/schema mismatch forces safe reload after run. Offline without first download shows explanation.
- Initial budgets: app shell compressed ≤1.5 MB excluding feature/media; first playable low pack ≤20 MB transfer; full campaign standard pack target ≤65 MB; optional high pack ≤120 MB, explicit download. Tune with real network and licenses. Do not cache huge raw sources. Static hosting preview TBD owner approval. Production and staging isolated; no secrets, no third-party trackers; restrictive CSP for same-origin scripts/assets, no arbitrary external JS. Font system fonts or locally licensed font only.

## Performance target and degrade policy
Initial budgets (hypotheses, not measured): simulation active 24 incl 10 air; 24 pooled enemies + spare pool, 64 visible effects, 32 audio voices max, 8 spatial HRTF premium voices max (mobile tier 4); configurable FX caps. Pixel ratio cap low 1, medium 1.25, high 1.75; dynamic renderScale 0.6–1.0, resize only across stable thresholds. Texture KTX2/Basis where support; fallback WebP/PNG; max 1024 for most enemy textures, 2048 environment atlas; GLB compressed glTF assets/LOD with same shape/skeleton; avoid runtime decompress burst during battle by loading next-wave data in intermission, memory dispose unused. Shadows: one directional light baked or low-resolution near, no per-enemy dynamic lighting; pooled tracer/emitter and flat smoke billboards; avoid full-screen heavy postprocessing on low. Instancing repeated same models/materials; close model detail, simplified distance LOD. Draw-call target ≤100 low/≤170 medium; triangle target ≤120k low/≤250k medium visible, measure GPU actual. No procedural costly full ocean fluid sim, use cheap layered animated shader and sky; storm low-quality still readable.
- Monitor FPS/frame time locally; rolling 5s samples. If p90 frame >40ms for 5s downscale one step (render resolution first; then effects/shadows/LOD); recovery if p90 <23ms for 15s and thermal stable, increase slowly. Quality settings Low/Medium/High/Auto, manual forced tier still emergency recover on context errors. No unit removal, audio timing changes or difficulty changes. Low device target median ≥30FPS & p95 frame ≤50ms over 3-minute worst wave; mid device target median ≥55FPS & p95 ≤33ms; thermal 15min run without irreversible failure. Report actual model/OS/browser/mode, render tier, FPS p50/p95 frame, memory estimate, notes—not guarantee hardware. UAT on actual low/mid/high Android and iOS when accessible.
- No remote measurement by default. Debug overlay FPS, active, queue, draw calls, triangles, voices, loaded pack/current version; visible debug setting off by default. Use browser perf recording and sanitized evidence. CPU-only fallback not a replacement for PWA 3D; supported-device requirements determined by actual tests.

## Risks & alternatives
Realistic art versus performance: use strong silhouettes, lighting, sound, animation and authored textures rather than photoreal complexity; prioritize frame stability. Audio sample library rights and package size: use curated legal sample variants and local compressed loops. Motion feel varies by browser/phone and physical grip: offer touch fallback and independent options. If target hardware fails even low tier, block release or seek owner approval for scope/quality changes/native exploration. Do not substitute untested claims for results.
