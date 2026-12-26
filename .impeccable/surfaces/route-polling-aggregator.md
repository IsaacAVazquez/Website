---
version: 1
slug: "route-polling-aggregator"
primary_target: "route:/polling-aggregator"
related_targets: ["src/app/polling-aggregator/polling-aggregator-client.tsx","src/app/polling-aggregator/polling-aggregator.css","src/app/polling-aggregator/polling-aggregator-state.ts"]
---

# Polling Aggregator surface brief

Checked against the code on 2026-11-02.

Written on 2026-10-12 by the project sovereign stage 2 (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Board, group G5).

## What the page is

A polling tracker, borrowing conventions from FiveThirtyEight's approval tracker, RealClearPolling's averages tables, and the race pages the newspapers run, and none of their branding. The first screen is a title row (the h1 in Newsreader, one sentence), then the national strip between two rules, where the approval trend chart takes the wide column and the two averages (approval net, generic ballot margin) with the ballot bar sit beside it from 1024px and under it on a phone. One source line closes the strip, holding the VoteHub attribution with its link, the CC BY 4.0 note, both series' newest poll dates, the polls-tracked count, the days to the Nov 3 midterms, and the server-written stale sentence when a series is more than 14 days old. The board follows, a sticky view switch (Senate, Governors, Approval) over the margin-sorted race table with the selected race beside it as a ruled column, or over the two poll tables on the Approval view.

## Decisions

The hero sheet, its three readouts, the chart's paper plate, "The numbers" band, the bordered source box, the Overview view, and the Approval view's kicker and headline pair are cut. Overview is gone, so the default view is Senate, then Governors, then Approval when a race list is empty, and `?view=overview` falls back to the default. A view named in the URL that has no polls falls back to the first view that does, and the board prints the no-poll sentence for the view that was asked for under the switch, which also covers a default load when the Senate list is empty. The board carries a screen-reader-only h2, "Races and polls", so the outline steps from the h1 to the h3s. Days to the election lives in the source line, not as a figure, and it counts calendar days on the visitor's own date, so it reads "election day" for the whole of Nov 3. Before the browser's clock is read, and from Nov 4 on, it reads "midterms Nov 3, 2026" with no count. A level race prints "tied with" under Leading where the others print "over". Every width query names `screen` or `print`, so paper takes the one-column page from every engine and leaves the Sample, Polls, and Last polled columns off, as a phone does. The chart's two colour keys, the ballot bar, and the party swatches are background fills, so on paper they ask to be printed exactly and survive a print with backgrounds off. From 640px, where the view switch is sticky, a race button carries a 56px scroll margin, so focus moving up the table does not land under the switch. The note on how a race row is averaged, and why the rows carry no party colour, sits under the race table, since it qualifies those rows.

The spec's brief asked for an "illustrative sample data" line in the chart caption. The page has carried only VoteHub's live feed since before the brief was written, so the caption is the VoteHub attribution instead. A trend point is a month of polls that the builder stamps on the 15th, so the axis prints the month alone and the legend, the chart's label, and its hidden table print the month and year ("Oct 2025 to Oct 2026"). The chart's type is 14 viewBox units from 640px and 25 under it and on paper, which keeps it over 11px in the 562px column the chart gets at 1024px. The chart's box starts 8 units above the plot, so the top gridline label is whole at the 25-unit size.

The route has its own palette as `--pa-*` custom properties on `.pa-root`, a cool newsprint white (#f7f6f2) with graphite ink in light and a blue-black (#131518) in dark. The focus, active tab, and selected-row colour is the graphite ink, so nothing reads as D or R. Party colours stay data and come from the `--c97-party-*-mark` tokens through `DEM_COLOR` and `REP_COLOR`. No typeface was added; Newsreader is the h1 and the race title only. `getRowStyle` was deleted with its test, since nothing reads it.

## Pinned, and kept

The h1 "Polling Aggregator"; the `view` and `race` parameters; the "Senate races" h3 and the "Senate race averages" table name (`e2e/product-surfaces.spec.ts`); the "Show the X Senate race" buttons with `aria-pressed`; the race status announcement; the VoteHub link to `https://votehub.com/polls/api/`; the stale sentence inside the `role="note"` source line; "Average of the N polls from ... that asked about both names."; "for <sponsor>"; the "<name> <n>%" answers; the no-poll sentence.

The client test changed in five places, all with the cut readouts and Overview. The e2e polling case no longer asserts `view=senate` stays in the URL, since Senate is now the default and the page canonicalises it away, and asserts the pressed Senate tab instead. `__tests__/polling-aggregator-css.test.ts` holds what a unit render cannot see, which is `screen` or `print` on every width query, the chart's type at 14 viewBox units or more at every width, the colour keys, the ballot bar, and the party swatches kept on paper, and the race button's scroll margin inside the query that makes the view switch sticky.

## Verified state on 2026-10-12

Against a production build, `scripts/contrastSweep.mjs` found no failures in either theme and `scripts/layoutSweep.mjs` reported 0 fail. Its only reviews were the race column's sticky offset (60px, under the sticky toolbar, on purpose). The trend chart sits at y314 and the first race row at y756 at 1440x900 (before y850 and y1755), and at y372 and y922 at 390x844 (before y972 and y1605). A keyboard walk reaches the VoteHub link at the 12th stop and the view switch at the 13th, and Enter on Governors pushes `?view=governors`. Under reduced motion nothing animates. A Chromium print is in the G5 scratchpad.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 29/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- On a phone, picking a race opens its detail two screens below with no visible cue (6a-C-008)
- Race buttons' accessible names leave out the visible state code (6a-C-009)

Still open, with the options for each in the audit document:

- Approval chart's December endpoint is one poll, labelled as the current figure (6a-C-007, needs its own change)

## Site audit, 2026-12-24

The site audit fixes settled four things here. The state is the row header in the race tables and the pollster is in the approval tables, printed like the other cells. The state's header is named by the state alone, because its cell also holds the button that shows the race. The trend chart's hidden table sits inside an `sr-only` div, because a table keeps its full size under that class and Firefox printed its caption over the page. A contrast theme leaves the party and line colours their own, since colour is what tells the two sides apart, and it rings the ballot bar and swatches in its text colour, because the site's theme and the contrast theme can differ. The chart keeps the page's own colours and ground, which is the shared rule for a drawing with words in it. The source line and the notes under the followed races hold to 62ch, which comes to about 76 characters a line.
