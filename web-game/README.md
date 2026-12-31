# Bad Heart: Warfare

The campaign is served directly from dist/ as static ES modules. There is no compile step. Edit game.js for input and menus, sim.js for the 60 Hz simulation, world.js for rendering, models.js for original meshes, overlay.js for effects and audio.js for the original PCM sound atlas. mvp.json is the arcade roster and spawn schedule. Runtime positions, difficulty scaling and the opening formation live in sim.js. The deployment includes local Three.js and font licenses.

Run `node tests/campaign.mjs` with Node 24 from the repository root. This exercises the roster, win paths with simulated ideal targeting, defeat, retry, weapons, support and offline asset inventory. It does not measure player difficulty. Bump cacheName in sw.js with each release and update the asset list when adding files. Existing tabs retain their running version until closed.

For device QA, check Touch and Manual with two fingers, gesture-based sensor consent, rotation and recenter, audio interruptions, vibration support, safe areas and offline relaunch on the actual phone. Scores and preferences are local. The campaign uses WebGL2 if available, otherwise a Canvas renderer projects cached model sprites.

## Legacy Night Signal playtest at /night.html

A one-stage fictional arcade playtest with three waves, three difficulty modes, local personal bests, and VI/EN/ZH. Touch is the default; optional Gyro/Hybrid use phone orientation only after explicit selection. Audio is generated locally. The playtest sends no analytics, accounts, or score data.

The previous WebGL2 P0 controls lab is preserved at `/controls.html`; its JS and CSS stay unchanged. Night Signal uses Canvas 2D, not WebGL2.

## Rebuild the arcade build

From this checkout, using a project-approved esbuild and TypeScript:
- Bundle `src/playtest/main.ts` with esbuild (ES2022) to `dist/assets/night-signal-v1.js`.
- Minify `src/playtest/playtest.css` to `dist/assets/night-signal-v1.css`.
- Copy `src/playtest/index.html` to `dist/night.html`.
- Run `node tests/playtest/loop.check.mjs` using Node 24+.
- Keep `dist/controls.html` and the original hashed P0 assets, and bump Night Signal asset filenames in the HTML when publishing source changes after v1.

Physical sensor direction, device cutouts, and actual audio output remain phone validation targets. This playtest is separate from the full game and not a GitHub main merge.

## Coastal update

Run `node tests/maneuvers.mjs` for the approach, terrain, reaction and continuity checks. The camera is at y=6.5. Flight, ground and naval paths in maneuvers.js use compressed arcade distance and time. Each unit starts at long range, approaches before the first attack and becomes identifiable before arriving. The two long land corridors leave open channels for naval encounters. World-space plumes and surface details live in plumes.js and finish.js. The low setting keeps contact shadows and disables the directional shadow map. On browsers without WebGL2 the fallback caches terrain and uses pre-rendered mesh views with simplified light and shadows.
