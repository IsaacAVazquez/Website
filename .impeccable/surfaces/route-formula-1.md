---
version: 1
slug: "route-formula-1"
primary_target: "route:/formula-1"
related_targets: ["src/app/formula-1/formula-1-client.tsx","src/app/formula-1/TimingTowerSignature.tsx","src/app/formula-1/formula-1.module.css","src/app/formula-1/timingTower.ts","src/app/formula-1/formula-1-state.ts","src/lib/formula1Snapshot.ts"]
---

# Formula 1 Pulse surface brief

Checked against the code on 2026-11-02.

Written on 2026-10-12 by the stage 2 G2 pass of the project sovereign design (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Board).

Scope. The `/formula-1` route, rendered by `src/app/formula-1/formula-1-client.tsx` with the timing tower in `TimingTowerSignature.tsx` and every style in `formula-1.module.css`. Data comes from the checked-in OpenF1 snapshot through `src/lib/formula1Snapshot.ts`, and a meeting the page was not seeded with loads from `/api/formula-1/meetings/[meetingId]`. Neither was touched.

Visitor mode. Scan. The visitor wants where the championship stands and when lights go out next, then drills into one race weekend.

Genre. F1 TV's timing tower beside the official app's race hub. The references are the broadcast timing tower (position, livery stripe, three-letter code, gap, interval), the F1 app's race hub card (next session, countdown, circuit), and the FIA classification sheet for results.

## Decisions

The first screen is a title row (h1 "Formula 1 Pulse" in caps, one sentence, and a mono status line with the rounds complete and the snapshot time), one sticky view switch (Overview, Drivers, Constructors, Calendar), and the board. The four tabs need about 350px in one row, so under 400px the switch prints them two by two. A switch made from below the board's top scrolls the board back up under the switch, because the views differ in length and the page would otherwise be left near the footer. From 960px the board is two columns, the tower on the left (22 to 24rem, sticky under the switch on a window at least 900px tall, so a laptop at 1280x800 or 1366x768 scrolls it with the page) and the race hub on the right. Under 960px the tower comes first, and under 640px and on paper it names drivers by their three-letter codes and prints its top ten with a "See all" link to the Drivers or Constructors view, which lands on that table's heading (`#f1-drivers-heading` or `#f1-constructors-heading`). A tower no more than two rows longer than ten prints whole (`PHONE_ROWS` in `TimingTowerSignature.tsx`). The link also scrolls to the heading itself when it is already on the page, because the router does not scroll for a link to the address it is on.

The right column always opens on the next race (or the latest one when the season is over), with the round number, the venue, the race start in Pacific time, the circuit type, the sprint flag, and the track's UTC offset, plus the five start lights and the countdown as plain mono figures while that weekend is upcoming or live. Under it, Overview holds the constructors table, the last podium as three ruled rows, the race strip, and the selected weekend's schedule and classification. In Overview, when the selected weekend is the one the masthead already names, its detail prints without repeating the name and venue. Calendar always prints them, because a pick there scrolls the detail to the top and the masthead off the screen. The detail's kicker is the weekend's own status (completed, live, or upcoming), since any round can be picked, and each classification row prints the team, the status, the laps completed, the gap, and the finishing time. Drivers and Constructors hold the full standings in table markup with team, points, last-race gain, gap, and movement. Under 560px the Team and Last race columns are hidden, and the team prints under the name and the gain under the points. A name that wraps starts its second line under the first and clear of the livery swatch, at every width. Under 360px the cells take half their side padding, which is what fits the five columns without a sideways scroll at 320px. Calendar holds the weekend detail above the season timeline, and a pick in the timeline scrolls the detail into view.

The route paints its own page. `.root` declares `--f1-*` properties with a light story (track grey `#f3f3f0`, carbon ink `#15151e`) and a dark one under `:global(.dark) .root` (`#101015`, `#ececf1`), and points `--c97-surface`, `--c97-ink`, `--c97-ink-2`, `--c97-label`, `--c97-rule`, `--c97-field`, and `--c97-accent` at them so the shell and the focus ring follow. The tower is a carbon broadcast graphic in both themes, which is the display-board allowance, and it drops to paper under print so a print without backgrounds keeps its figures. On paper the switch stops sticking, the lamps print lit, and the lamps and the tables' livery swatches keep their colour through `print-color-adjust: exact`. Liveries come from data and are the only saturated colour besides the start lamps, the movement arrows, and the sprint flag. Focus is a blue ring, drawn inside the buttons of the view switch and the race strip because both rows scroll sideways and clip a ring drawn outside them. The tower's "See all" link rings in the tower's own light ink, since it sits on the carbon. The race strip also brings a button that takes focus fully into view, since Chromium gives a partly visible button focus without scrolling the strip. Type is the site's body face (`--c97-font-body`, in caps for names and section labels) and Fragment Mono for figures, with no added face.

Cut, and not to be restored. The vermilion hero sheet and the poster h1, the paper plate around the tower, the hero control plate (the view links and the race lookup form), the three readouts (driver leader, constructor leader, rounds complete), the "Race weekend" band, the view description sentence, the Overview's driver and constructor leaderboards with their bars (they restated the tower), the bordered countdown cells, the podium panels, and the "Data notes" and "Attribution" bands, which are now one source line at the foot. The route stopped reading its `PROJECT_PRESS` row.

## Pinned, and kept

`e2e/product-surfaces.spec.ts` (the h1, one h1, the `Drivers` button with `aria-pressed`, `view=drivers` in the URL, no horizontal overflow). `formula-1-client.test.tsx` keeps the default-route, canonicalization, view switch, venue, race strip URL, deep-linked fetch, and error-state tests. Its two hero tests ("links from the hero into each season view" and "opens a race from the hero lookup") were replaced with one test of the view switch, since the brief cut the plate they pinned. `TimingTowerSignature.test.tsx` holds, with one more test for the link's own scroll to a heading that is on the page. `view` and `meeting` params, `#race-weekend-detail`, the "1 · DRIVER" classification row text, "Loading race weekend detail…", and the alert on a failed fetch all stay. The client test also pins the tower link's `#f1-drivers-heading` target, the scroll back to `#f1-board` on a view switch, the phone's team and gain lines, the status kicker, the laps and time on a classification row, and the named detail in Calendar, along with the heading's anchor class, the race strip's scroll on focus, the status kicker on a failed fetch, and a row level on points with the leader printing "Level" in the table's Gap column, never "−0". `formula-1-css.test.ts` pins the inset focus ring, the two by two switch under 400px, the sticky switch with the 56px scroll margin on the board, its anchors, and every button and link inside it (100px under 400px), the query that shows the phone's second line, the name cell's hanging indent, and the half padding under 360px.

## Verified state, 2026-10-12

Against a production build (`next build --webpack`, served on 3760) in Chromium. `scripts/contrastSweep.mjs` reported no failures in either theme on the four views. `scripts/layoutSweep.mjs` reported 0 fails; its reviews are the board's 56px `scroll-margin-top`, which clears the sticky switch on an anchor jump, and the tower's `top: 52px`, which seats it under that switch. Widening the tower to 24rem fixed three clipped codes the first sweep found.

First data row (the tower's first driver), page coordinates including the header: y485 at 1440x900 and y526 at 390x844, down from y1140 and y1275. The keyboard order from the page top runs header, then Overview and Drivers. Enter on Drivers set `view=drivers` and `aria-pressed`, Space on Calendar set `view=calendar`, and Enter on a timeline race set `meeting=` and showed its detail. Under reduced motion the start lights hold lit with no animation, and a Chromium print came out with the tower on paper. I did not check Safari's and Firefox's engines, touch devices, or a screen reader.

A later pass on 2026-10-12 added the two by two switch under 400px (with a 100px `scroll-margin-top` on the board and the anchors there), the same 56px and 100px margins on every button and link inside the board so a row focused by the keyboard scrolls clear of the switch, the inset focus ring, the phone's team and gain lines, the scroll back to the board on a view switch, and the tower link's new target. I worked those out from the stylesheet and the unit tests and did not run them in a browser, so the figures above describe the page before them.

A third pass on 2026-10-12 added the race strip's scroll on focus, the tower link's own scroll, the name cell's hanging indent, and the half padding under 360px. A browser pass had tried each one in Chromium against a production build as an injected listener or style, and I did not run the written code in a browser.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 30/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Standings table scroll wrapper has no role, focus, or name (5a-C-011)

Still open, with the options for each in the audit document:

- Off-season page never names the champion (5a-C-012, my call)

On 2026-12-24 the site audit fixes settled two things here. The weekend detail is one `article` from a failed load to the finished one, so it can hold focus while Try again runs, and its loader skips a weekend with a stored error until that button, or picking the weekend again, drops it. The driver or team name is the row header in the standings table, and the hanging indent moved to that cell with it.
