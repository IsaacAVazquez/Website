---
version: 1
slug: "route-privacy"
primary_target: "route:/privacy"
related_targets: ["src/app/privacy/page.tsx"]
---

# /privacy surface brief

This brief was opened by the December 10, 2026 design audit, and it holds that audit's record and the site audit fixes of 2026-12-24.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 20/24 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- .c97-list paints no bullets, so lists on the utility pages read as indented paragraphs (G2-C-009)

## Site audit, 2026-12-24

The page's list was compared with every storage key in `src`, and the flight look up was described from its two API routes. A new tool that saves something, or sends something to another service, adds its line here in the same change.
