---
version: 1
slug: "route-fantasy-football-best-ball-draft-tracker"
primary_target: "route:/fantasy-football/best-ball/draft-tracker"
related_targets: ["src/app/fantasy-football/best-ball/draft-tracker/page.tsx"]
---

# /fantasy-football/best-ball/draft-tracker surface brief

Updated on 2026-12-24 by the fixes from the December 23, 2026 site audit. A control that takes keyboard focus stops clear of the scorebug, and below 1200px clear of the bottom bar as well. On a screen under 480px tall only those two stay pinned, and the board bar scrolls with the page. From 496px wide the scorebug takes one row there, so a 667x375 phone keeps three whole rows of the list where it had two.

This brief was opened by the December 10, 2026 design audit, and apart from the note above it holds only that audit's record. Nothing on this page has been settled as cut or not to be restored.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 32/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Contest switch names the same eight contests differently from the best ball board (3a-C-006)
- The frozen consensus is explained twice above the board (3a-C-007)
