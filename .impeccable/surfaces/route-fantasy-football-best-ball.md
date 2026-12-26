---
version: 1
slug: "route-fantasy-football-best-ball"
primary_target: "route:/fantasy-football/best-ball"
related_targets: ["src/app/fantasy-football/best-ball/page.tsx"]
---

# /fantasy-football/best-ball surface brief

This brief was opened by the December 10, 2026 design audit, and it holds that audit's record and the site audit fixes of 2026-12-24.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 28/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Board names a dated Underdog ADP as its source while every ADP and value cell is NA (3a-C-005)

Settled on 2026-12-24 by the site audit fixes. The two in-season notices and the dates in the head line are in the server's HTML, written from the committed file, because they pushed the page down when they came in with the board. The page is cached at the CDN and reads no clock, so the last refresh stands in for today until it hydrates.
