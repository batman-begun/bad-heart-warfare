# Web build handoff

Source: Bad Heart Sites V6, 2026-12-19. The complete static game is in dist/. Serve over HTTPS (or localhost). Open /play/ as a fallback entry. No build step is required.

## Progress
- 24 enemy models, 10 waves, six weapons, four supports.
- Procedural movement, terrain, lighting, smoke, audio, touch and motion controls.
- Offline service worker revised in V6 to prefer network navigation.
- Android Chrome access reported failing with ERR_FAILED. Root cause unconfirmed. /play/ added as alternate entry; physical Android verification outstanding.

## Verification
From web-game run node tests/campaign.mjs and node tests/maneuvers.mjs (Node 24). Tests use simulated targeting. Browser and physical sensor QA remain necessary.

## t3code
Read the root AGENTS.md and docs/COLLABORATION.md. Review web-game/dist and tests before integrating into the canonical architecture. Claim a task in the designated issue, work on a topic branch and submit a PR. Check Android Chrome navigation, service worker updates and device performance. No secrets included.
