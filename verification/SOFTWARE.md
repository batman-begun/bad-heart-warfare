# Software gate status
All statuses at genesis reflect docs-only baseline, not code availability.
| Gate | Criteria | Status | Evidence / next |
|---|---|---|---|
| G0 intent & design | AC-01..09 mapped; owner direction and constraints; P0 design review | CONFIGURED (not run) | Specs authored; independent review and control proof pending |
| G1 build | AC-09, npm ci/verify/build; CI and deps/secret review | NOT CONFIGURED | t3code P0A creates package/lock/scripts and CI |
| G2 behavior | AC-01..04/06/08 with automated and device tests | NOT CONFIGURED | P0/P1 implement tests; no device proof yet |
| G3 risk/QA | AC-05/07/08, rights, perf, independent review | NOT CONFIGURED | Candidate research and actual-device UAT required |
| G4 delivery | AC-06/09, staged smoke, restore/rollback and owner authorization | NOT CONFIGURED | No staging/live target or deployment authorized |

No app code exists, so npm commands and hardware testing are NOT_RUN. Repo structural/navigation and fixture validation can be performed at genesis only; report them separately with exact commands/checks in genesis evidence/commit and do not equate them to build. No external branch enforcement configured; owner approval required for release. See harness/CONTROLS.md.
