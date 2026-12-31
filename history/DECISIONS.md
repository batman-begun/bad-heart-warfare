# Decision register
| ID | Status | Decision | Basis / review |
|---|---|---|---|
| DEC-001 | APPROVED | Product name Bad Heart: Warfare; original stationary arcade defense, modern battlefield, mobile-first PWA | Owner conversation 2026-12-19 |
| DEC-002 | APPROVED | Touch and motion options plus configurable auto/manual firing; haptic and high-quality sound first-class | Owner direction; hybrid and exact mappings prototype defaults |
| DEC-003 | APPROVED | Diverse enemy types incl Uran-inspired UGV, Geran-inspired drone, helicopters, basic units | Owner direction |
| DEC-004 | PROPOSED | TypeScript/Vite/Three.js WebGL2, static PWA; defer WebGPU/native | Broad compatibility; revisit only after benchmark or blocker |
| DEC-005 | PROPOSED | One fictional island/coastal map, 10 waves, 24 data variants, 6 guns, 4 support choices | Buildable target, no copied level. Tune at UAT |
| DEC-006 | PROPOSED | Shared behavior archetypes, simplified hit shapes, pooled render/audio | Performance and breadth tradeoff |
| DEC-007 | PROPOSED | Hybrid default when explicitly enabled; otherwise Touch + Auto, calibration, one selected special, auto-rearm | Readability and no permission coercion; test P0 |
| DEC-008 | SUPERSEDED | Private personal repo, issue channels for asynchronous human/agent collaboration; no automatic wake promise | Authorized repo creation; platform identity/access unverified |
| DEC-009 | PROPOSED | No backend/account/telemetry; local save only, static staging later after authorization | Minimizes data/security and infra |
| DEC-010 | PROPOSED | English + Vietnamese UI strings, browser language selection, VI for vi; no audio speech requirement | Owner Vietnamese/mobile audience; localization reversible |

| DEC-011 | APPROVED | Retain public repository; integrate only public-safe P0 source and test summaries. Raw local evidence and unverified assets excluded. No deployment or gameplay changes. | Owner 2026-12-31; supersedes DEC-008 visibility portion only. |

New decision: ID/status/scope, source/authority, options and rationale, affected acceptance IDs and paths, review evidence, reversal trigger. Owner approval is separate from code merge. Implementation tuning in proposed defaults is allowed for prototype; do not silently convert it into approved decisions.
