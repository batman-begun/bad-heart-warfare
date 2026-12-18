# Live handoff — 2026-12-19
## Observed baseline
Repository genesis requested and initial design documented. This status lives with the spec commit; its own hash will be visible in Git history, not fabricated here. No game runtime code or runtime tests have occurred, no deployed URL. Local UPR strict and fixture structural checks passed; see verification/GENESIS.md. Initial docs, JSON content and GitHub channels are deliverables of this stage, not evidence of a playable game.

## Current priority
P0 [Control testbed](https://github.com/batman-begun/bad-heart-warfare/issues/7). Accountable workstream t3code, with independent UX/QA input from Phùng Vi Dịu; Archimedes can research assets/audio in parallel; Aletheia maintains contracts. Task acceptance: docs/ROADMAP.md P0 and verification/INDEX.md AC-04 / AC-07. Before editing, each agent ACK in own channel. No role enrollment acknowledged yet.

## Next action
t3code clones repo after confirming authorized access; branches feat/p0-controls; bootstraps package scripts and abstract 3D control arena, then posts runnable local/test URL or reproducible commands, exact commit, tests and known gaps. Dịu tests device/browser combinations; if sensors unavailable, mark NOT_RUN or INCONCLUSIVE, not PASS. Aletheia reviews P0 evidence and owner decides any material scope changes. P1 waits for reviewed P0 result.
## Risks / blockers
- No actual device benchmark, assets, audio or title trademark screening. First build pending.
- Separate GitHub identities and installations for external agents unknown; issue channels exist but no automatic waking or delivery guarantee. Agents need authorized read/write access.
- iOS sensor permission/fullscreen and vibration limitations; fallback required.
- Quality vs memory/thermal tradeoff; test real hardware.
## Release
Not authorized. No staging/production URL, previous release or rollback artifact exists. Check issue 6 and docs/OPERATIONS.md.
