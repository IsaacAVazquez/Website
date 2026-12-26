---
version: 1
slug: "route-arcade"
primary_target: "route:/arcade"
related_targets: ["src/app/arcade/page.tsx"]
---

# /arcade surface brief

This brief was opened by the December 10, 2026 design audit, and it holds that audit's record and the site audit fixes of 2026-12-24.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 34/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Focus falls to the page body when Start is pressed (G2-C-013)

Still open, with the options for each in the audit document:

- The board and its timer do not fit the screen during play at 390x844 or 1440x900 (G2-C-012, my call)

## Site audit fixes, 2026-12-24

The number keys are heard on the grid alone, so a digit typed or spoken elsewhere plays nothing. The cyan outline shows on the grid whenever the keys are on, after a mouse press too, and the KEYS note says so. With reduced motion a hit is white inside a dark band and a miss is a deep magenta fill, picked so they differ from each other and from the live and decoy tiles in lightness or shape as well as hue. The small number on a lit tile takes the tile's dark ink. A digit held with Ctrl, Cmd, or Alt is left to the browser. On paper the neon inks print dark, and the grid, the buttons, and the timer drop out.
