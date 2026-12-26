---
version: 1
slug: "route-fantasy-football-draft-tracker"
primary_target: "route:/fantasy-football/draft-tracker"
related_targets: ["src/app/fantasy-football/draft-tracker/page.tsx"]
---

# /fantasy-football/draft-tracker surface brief

Updated on 2026-12-24 by the fixes from the December 23, 2026 site audit. Isaac approved the recap rule that a turn where the player was taken at once has no measured wait, so it stays out of the averages and its own line says so. A position run is five picks in six at one position. The U and "/" keys are gone and stay out unless they can be turned off. Deleting a saved preset takes two presses. The head and the notices read the dates the page was built with, so they are in the first paint and nothing moves when the board arrives.

This brief was opened by the December 10, 2026 design audit, and apart from the note above it holds only that audit's record.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 31/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Still open, with the options for each in the audit document:

- Shared player drawer and compare modal are modal but leave the page scrolling behind them (3a-C-002, needs its own change)
- The stale-source status prints three times around the room (3a-C-003, my call)
- A finished room with a stale source leaves the left column empty (3a-C-004, my call)
