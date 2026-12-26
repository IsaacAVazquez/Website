---
version: 1
slug: "route-fantasy-football-waivers"
primary_target: "route:/fantasy-football/waivers"
related_targets: ["src/app/fantasy-football/waivers/page.tsx","src/app/fantasy-football/weekly/weekly-client.tsx","src/lib/fantasyWeeklySnapshot.ts","src/hooks/useFantasyWeeklySnapshot.ts"]
---

Updated on 2026-10-13 by the fantasy football redesign. All eight fantasy routes were rebuilt as one product on a kit of their own, `src/components/fantasy/fantasy.css`. `docs/FANTASY_FOOTBALL_KIT.md` is the kit's reference and `docs/superpowers/specs/2026-10-13-fantasy-football-redesign-design.md` is the spec. Every route renders inside `src/app/fantasy-football/layout.tsx`, which sets the kit's root and the product bar, and all eight are wide tool routes. Waivers draws with kit classes and `fantasy-weekly.css`, through the weekly client it shares with the weekly board. Every item under "Decisions not to re-litigate" stands.

That supersedes these layout notes below and leaves the rest of the record as it was written. The 2026-09-27 status note's sentence that the route reads `--c97-*` tokens directly under `data-c97-surface` describes the page before the kit. In "Frame removal, 2026-10-12" the header description and every y position are superseded. My team sits in a rail beside the waiver list from 1200px up and after it below that, where it used to sit above the list. That order was the lead's call, and the spec says it is one change to put back if the earlier order was Isaac's. I did not measure the new positions for this note.

Updated on 2026-09-28 by the responsive pass. The page uses the site gutter through `SHELL_CLASS`, and `MyTeamPanel`'s 96px scroll margin, sized for the deleted sticky header, is gone, since nothing is pinned above it.

# Fantasy Football Waiver Targets

Checked against the code on 2026-11-02.

**Status note, 2026-09-27.** This route renders inside `Catalog97ToolShell` and reads `--c97-*` tokens directly under `data-c97-surface`. `DESIGN.md` now describes Catalog 97 and governs this route. The old site header was sticky at 73px and was deleted on 2026-09-16, and `Catalog97Header` is `position: relative`, so every measurement below that assumes a 73px sticky header predates that change. Contrast figures below were measured against Working Instrument values carried through the since-removed bridge and may need re-measuring against the shipped `--c97-*` colors.

## Mode

Operate. The visitor is deciding a waiver claim on a Tuesday, so the list has to be scannable,
honest about what the gap number is, and usable on a phone, which is where most claims get
placed. It shares one client with the weekly board (`weekly-client.tsx`, `view="waivers"`),
so the decisions in `route-fantasy-football-weekly.md` apply here too.

## Audience

Isaac, plus fantasy players arriving from search in season. Same standing as the rest of the
tool fleet in PRODUCT.md, credible and available rather than staged as the pitch.

## Decisions not to re-litigate

The waiver reading is a published rank percentile minus a published rostered percentage.
It models no bid, no projection and no points total, and the copy says so and refuses to
invent a bid figure. The percentile is measured against the whole published board, the
denominators print on the page, and a candidate has to be startable, rostered under the
published threshold, and clear the minimum gap to be listed. Flex and quarterback rows keep
their board named on every row because the two rank spaces are not comparable.

## First critique, 2026-09-11

The route was split from weekly on 2026-09-09 (commit `11ec4dd`) and had never been
critiqued or briefed. It scored 30 of 40 with zero P0 and two P1, both upheld two to zero by
independent verification. Snapshot at
`.impeccable/critique/2026-09-11T08-57-02Z__route-fantasy-football-waivers.md`. The whole
loop, including the instrument and the season state, is recorded in
`.impeccable/surfaces/route-fantasy-football.md` under "Full-group loop, 2026-09-11".

The phone table was the first P1. At 390 the table carried a 38rem floor inside a 316px
wrapper, so the default paint showed names and "Flex" or "QB" and nothing else, with Rank,
Percentile, Rostered and the Gap column the page is named for sitting at x=369 to 645 behind a
clip with no scroll hint, no sticky column, and no tab stop. Sticky-left was not the fix,
because the Player cell alone is 274px and the five numeric columns alone measure 334px, so
neither half fits. Below `md` the list is now stacked, name over position, team and opponent,
then labeled pairs with Gap first and bold, measured at 390 as a 316px list with every value
on screen. From `md` up the table puts Gap directly after Player inside a labeled, focusable
region.

As of 2026-11-02 Gap still comes first on a phone, and since 2026-10-13 (8f7b870a0) the phone list
reads as a table reflowed. Its values sit in five columns under one head pinned above the list (Gap, Board,
Rank, Percentile, Rostered), and each row keeps its labels for assistive tech while the kit's
`ffb-pairs-cols` hides them on screen. `weekly-client.test.tsx` holds a row's labels and the head
to those five in that order.

The freshness stamp was the second. `page.tsx` pins the route to the flex board and the
client derived source and staleness from that board alone, so the header read "Sep 10, 7:26 PM
· Current · 157 experts" while six of nineteen PPR rows came from the quarterback board, whose
own stamp (19:02Z, 142 experts) was never printed and whose staleness was never checked. The
stamp now prints both boards and the chip reads the worse of the two, and a test pins a
thirty-day-old quarterback source reading Stale while flex is fresh.

Two P2s fell out of the same edits. The count line is a polite status region, so a scoring
tap that takes nineteen rows to seventeen announces it, and the section h2 no longer repeats
the h1's words.

## Verified state, 2026-09-11

Both themes at 390, 768, 1024 and 1440, parser gate at 16.29:1 light and 15.28:1 dark: zero
AA contrast failures, zero horizontal overflow, zero sub-44px targets, one `main`, one `h1`,
zero unnamed `section` landmarks, 90 of 90 focus rings at 1440.

## Deliberately deferred

The critique's P2s on the silent twenty-row cap in `getFantasyWeeklyWaiverCandidates`
(uncapped counts were 19, 17 and 18 this week, so it is one row from biting), the duplicated
lead sentence between the title and the h2, and the preload that Chrome logs as a
credentials-mode mismatch are recorded, not fixed. The cap needs a product decision about
whether the list is "everyone who clears the gap" or "the top twenty", and the copy currently
promises the former.

As of 2026-11-02 the cap is biting and the preload item is fixed. Run against the committed
`public/data/fantasy/weekly.json` (2026 Week 8, generated 2026-11-02T23:54Z),
`getFantasyWeeklyWaiverCandidates` finds 43 players who clear the gap in PPR, 43 in Half PPR, and
41 in Standard. Its default `limit = 20` leaves the page listing 20 in each format, and in PPR the
count line reads "20 players clear the gap in PPR scoring", so the product decision above is now
due. On 2026-09-13 (8dfa27dd2) the preload took `crossOrigin: "anonymous"`, which makes it a CORS
request like the client's fetch, and I did not check Chrome's console after that change. The
repeated opening sentence under the h2 still stands.

The method's opening sentence is deliberate as of 2026-10-13. The move onto the kit dropped it
that day (ecdc01bd5), the fix round the same day put it back (8f7b870a0), and
`weekly-client.test.tsx` now pins it ("opens the method with the sentence that says what the list
is"), so it is a pinned string.

## Frame removal, 2026-10-12

Part of the project sovereign design's fantasy group (G3), frame removal only, and the waiver reading above stands. The route shares `weekly-client.tsx` with the weekly board, so the hero, plate, seam, and poster heads came off both together, and the weekly brief's section of the same date has the detail. The waiver header keeps its orienting copy and prints the flex and quarterback dates and expert counts as one muted line, with the staleness label in the negative colour when it is stale.

Verified on a production build on 2026-10-12. The scoring toggle is at y343 at 1440 (from y855) and y483 at 390 (from 810), and the first waiver row at y1396 at 1440 (from 1938). No contrast failures, 0 layout fails, and the `project-workflows.spec.ts` waivers test passes on dev and production.

## My team, 2026-09-15

The saved team recorded in the weekly brief under "My team, 2026-09-15" is on this route too. For a saved team it puts "Compare an add and a drop" ahead of the lineup here, since that comparison works from the players marked available, which are the saved waiver targets. The `project-workflows.spec.ts` waivers test ("waivers saves a player marked available in the league") drives it through the "Find a player to roster or mark available" search box and the "Available in my league: <name>" toggle, whose pressed state has to survive a reload.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 29/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- The add and drop result mounts together with its live region (3b-C-006)

Still open, with the options for each in the audit document:

- A waiver target can't be marked available from the list (3b-C-005, my call)

Settled on 2026-12-24 by the site audit fixes. Removing a saved player takes two presses, and the note over the list and the method under it take the kit's 62ch measure. Both come from what the route shares with the weekly board.
