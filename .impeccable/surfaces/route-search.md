---
version: 1
slug: "route-search"
primary_target: "route:/search"
related_targets: ["src/app/search/page.tsx"]
---

# /search surface brief

This brief was opened by the December 10, 2026 design audit, and it holds that audit's record and the site audit fixes of 2026-12-24.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 28/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Search matches word fragments with OR, so multi-word and short-word queries return unrelated results (G2-C-007)

Still open, with the options for each in the audit document:

- Result lists stop at 50 with no way to see the rest (G2-C-008, my call)

## Site audit, 2026-12-24

The search box is in the page's first HTML now, so nothing moves when React starts, and the last answer to each search stays in memory until a reload, so Back returns to the result you opened. Don't put the box back behind `ssr: false`. A link pressed while typed text is still waiting to run wins over that text, unless it points at the search that's already open.
