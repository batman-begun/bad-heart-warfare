# Software controls register
Policy configured in documentation does not equal runtime enforcement. At genesis all app/CI controls NOT CONFIGURED and branch/merge protection NOT ENFORCED or unknown. Authoritative role and required evidence follow.

| ID | Obligation | Accountable | Location | Status / enforcement | Check / gap |
|---|---|---|---|---|---|
| SW-01 | Intent/requirements | Aletheia | intent + docs + content | CONFIGURED (docs only) | Resolve conflicts, verify AC mapping; no independent review yet |
| SW-02 | Modular architecture | t3code | docs/ARCHITECTURE | CONFIGURED (docs only) | Implement lint/import boundaries, test sim pure; not enforced |
| SW-03 | Build reproducibility | t3code | planned package scripts/lock/.nvmrc | NOT CONFIGURED | npm ci/verify/build exact exits; P0A |
| SW-04 | Hygiene/assets | Archimedes + t3code | .gitignore, assets/manifest | CONFIGURED partial | secret/rights/hash/format validator, no media yet |
| SW-05 | PR/change control | Aletheia + Tâm | docs/COLLABORATION | CONFIGURED policy, NOT ENFORCED | branch settings and review platform rights not verified; no self-merge |
| SW-06 | Verification | Dịu + t3code | verification/INDEX | CONFIGURED protocols, runtime NOT CONFIGURED | test commands/evidence; negative and real device tests |
| SW-07 | Operations/restore | Tâm + t3code | docs/OPERATIONS | CONFIGURED protocol, NOT ENFORCED | staging authorization; smoke/rollback rehearsal |
| SW-08 | Evidence/resume | all agents | state/STATUS, #1..7 | CONFIGURED docs | exact commit/commands or NOT_RUN; actual acknowledgements pending |

Never let builder rewrite verifier thresholds to pass tests without reviewer/owner, no unapproved production access. CI baseline should require type/lint/content/unit/build/e2e on PR; protect required checks via owner-authorized GitHub rules when plan allows; if unavailable clearly NOT ENFORCED. Record current main SHA at handoff, branch, PR and known changes; no self-generated approval. Monitor architecture drift via PR path, import direction tests and revisions. Dependencies reviewed and pinned; no raw private data, third-party tracker or secret. No code or external credentials included at genesis.
