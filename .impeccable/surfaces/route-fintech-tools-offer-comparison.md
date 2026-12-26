---
version: 1
slug: "route-fintech-tools-offer-comparison"
primary_target: "route:/fintech-tools/offer-comparison"
related_targets: ["src/app/fintech-tools/offer-comparison/page.tsx"]
---

# /fintech-tools/offer-comparison surface brief

This brief was opened by the December 10, 2026 design audit, and it holds that audit's record and the site audit fixes of 2026-12-24.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 27/40 on Nielsen's heuristics before any fix, from the design assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Year bars are scaled to each column's width, so a bigger figure can draw a shorter bar (G4-A-033)
- Tied or empty offers read 'Offer A is ahead by $0' (G4-A-034)
- Reset wipes every offer at once, with no confirm and no undo (G4-A-035)
- Focus is lost after Add an offer and after Remove (G4-A-036)
- An out-of-range value is shown while the answer silently uses the limit (G4-A-038)
- A long offer name clips in its heading at three columns (G4-A-039)
- With three offers the result tables scroll sideways on a phone, and a keyboard cannot reach the third offer (G4-B-019)
- Every offer's Remove button has the same name (G4-B-021)
- Safari on macOS draws the fintech selects as 20 to 24px native menus (G4-B-022)
- Assumptions and limits paragraph runs about 150 characters a line (G4-B-023)

Still open, with the options for each in the audit document:

- The answer is never on screen while the offers are being edited (G4-A-037, my call)
- The breakdown table orders and aligns differently from the inputs and the year table (G4-A-040, my call)

Settled on 2026-12-24 by the site audit fixes. Removing an offer takes two presses, and a new offer takes a letter no other offer is printed under. Stock price change can be negative, so it asks for no decimal keypad, which has no minus key on an iPhone. In a contrast theme every bar and swatch paints in the text colour, since each bar sits in its own offer's column, and every cell you can edit has an edge. Asking to reset moves focus to Cancel, and the second half of a double press keeps the offers. At a larger text size on a phone each label sits over its cell, so the words stay whole.
