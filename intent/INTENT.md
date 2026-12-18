# INT-001 — Product intent
**Date:** 2026-12-19. **Owner:** Tâm. **Status:** APPROVED direction (current conversation), implementation defaults are PROPOSED and executable for safe local prototypes, subject to UAT. Not production approval.

## Promise
An original, mobile-first, single-player 3D arcade turret defense game. One stationary modular coastal bastion in a fictional near-future 2035 theater. Threats arrive in waves from horizon, land, sea and sky. No character traversal, no squad micro-management. The player sees, hears, aims, chooses a weapon and survives. The pleasure comes from physical control, audiovisual impact, clear progression and chaotic but readable encounters.

## Owner-stated direction
- Name: Bad Heart: Warfare. Maintain simple classic stationary defense genre loop; independently designed scene, HUD, assets, rules, and content.
- Prioritize mobile touch; offer touch and gyro-based controls instead of forcing one. Hybrid combines them. Fire mode configurable. Designed for PWA, across Android/iOS.
- Diverse modern enemy units from MVP: humans and conventional armor/transport; MBT, Terminator-like armored platform, Uran-9-inspired UGV, robotic dog, FPV and Geran-class delta-wing drone, rotorcraft and fixed-wing aircraft, and naval units.
- Realistic cinematic feel, modern bunker and distinct arsenal. Quality audio is first-class, directional, layered, sample-based rather than cheap MIDI. Android vibration/haptic effects if available; equivalent audiovisual cues on unsupported platforms.
- Gameplay rule: complexity in battlefield, simplicity in controls. No mandatory tutorial wall. Player interacts within seconds.

## MVP acceptance outcomes
REQ-01 original playable 10-wave run with one map; defeat/victory/restart and clear HUD. REQ-02 22–25 enemy variants, data-driven shared archetypes; all archetypes visibly distinguishable and roster covered by campaign. REQ-03 six active weapons, four support actions as loadout options, no excessive controls. REQ-04 responsive touch, motion, hybrid plus auto/manual fire; permission-safe fallback, calibration, landscape and safe areas. REQ-05 responsive render/audio/haptic events; original or licensed assets and sound signatures. REQ-06 PWA install/cache offline after explicit content download; safe update/recovery. REQ-07 real-device performance evidence; fail gracefully. REQ-08 functional accessible options, privacy, no hidden sensor access. REQ-09 reproducible versioned build and tests, documented handoff, release review. See verification/INDEX.md for measurable gates.

## Non-goals for 0.1
Multiplayer, matchmaking, advertising, account/login, monetization, leaderboards against others, actual-world combat simulation, actual wars/factions or historical recreations, advanced rigid-body destruction, gamepad support (later), fully open world, native app, cloud saves, collectible monetization, real-world weapon accuracy/training. No live release before owner go/no-go.

## Delegated defaults
Use plausible fictional values and placeholder geometry during P0; defaults may be changed in PRs with evidence without re-asking owner unless changing user-level direction, privacy, spending, external access or release. Choose reversible implementation path with scope and acceptance intact.
