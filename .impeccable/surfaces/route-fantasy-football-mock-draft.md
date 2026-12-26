---
version: 1
slug: "route-fantasy-football-mock-draft"
primary_target: "route:/fantasy-football/mock-draft"
related_targets: ["src/app/fantasy-football/mock-draft/mock-draft-client.tsx","src/app/fantasy-football/mock-draft/hooks/useMockDraftState.ts","src/lib/mockDraft.ts"]
---

Updated on 2026-12-24 by the fixes from the December 23, 2026 site audit. The seasonal note, its dates, and the head's freshness line read the dates the page was built with until the board arrives, so they are in the first paint and nothing under them moves. The practice checkbox is off until then, since there is no board for it to unlock yet.

Updated on 2026-10-13 by the fantasy football redesign. All eight fantasy routes were rebuilt as one product on a kit of their own, `src/components/fantasy/fantasy.css`. `docs/FANTASY_FOOTBALL_KIT.md` is the kit's reference and `docs/superpowers/specs/2026-10-13-fantasy-football-redesign-design.md` is the spec. Every route renders inside `src/app/fantasy-football/layout.tsx`, which sets the kit's root and the product bar, and all eight are wide tool routes. The mock draft draws with kit classes and `fantasy-mock.css`, and its room is built from the parts the redraft room uses (`src/components/fantasy/DraftRoomParts.tsx`). The three sentences under "Decisions not to re-litigate" stand, and the lead still says "seeded practice room" and "simulated teams".

That supersedes these layout notes below and leaves the rest of the record as it was written. The 2026-09-28 line's inline 700px setup column and its 240px scroll margin on the on-the-clock panel are gone, and the panel's scroll margin is read from the pinned strip's height. The 2026-09-27 status note's sentence that the route reads `--c97-*` tokens directly under `data-c97-surface` describes the page before the kit. In "Frame removal, 2026-10-12" the shared compact header with "Mock *Draft*" on the title ramp and every y position are superseded. I did not measure the new positions for this note.

Updated on 2026-09-28 by the responsive pass. The page uses the site gutter through `SHELL_CLASS`, and the setup column keeps its text width with an inline 700px max. The on-the-clock panel's 240px scroll margin still assumes the old sticky header plus the strip, and it was left alone because the room could not be started to measure the strip while the board was stale.

# Fantasy Football Mock Draft

Checked against the code on 2026-11-02.

**Status note, 2026-09-27.** This route renders inside `Catalog97ToolShell` and reads `--c97-*` tokens directly under `data-c97-surface`. `DESIGN.md` now describes Catalog 97 and governs this route. The old site header was sticky at 73px and was deleted on 2026-09-16, and `Catalog97Header` is `position: relative`, so every measurement below that assumes a 73px sticky header predates that change. Contrast figures below were measured against Working Instrument values carried through the since-removed bridge and may need re-measuring against the shipped `--c97-*` colors.

## Mode

Operate. The visitor is rehearsing the early rounds of a one-QB draft against a seeded room, so the loop is judge, pick, and read the tape, under a self-imposed clock rather than a real one. Structure and density follow the redraft tracker's conventions, and brand lives in the same precise details.

## Audience

Isaac, plus fantasy players arriving from search who want reps before a real draft. The room is simulated, so the page has to keep saying so honestly rather than dressing simulation up as prediction.

## What the surface is

A client-driven simulator at `/fantasy-football/mock-draft` (`mock-draft-client.tsx`, state in `hooks/useMockDraftState.ts`, engine in `src/lib/mockDraft.ts`). Opponents pick from the published consensus board, and from market ADP when a current sample is published, with visible source dates. The route has three top-level states. Setup holds Start mock and the room's settings. The live room has a pinned scorebug (`DraftScorebug`), quick picks, a tape of the picks since the visitor's last turn, the available board, and a rail with the visitor's roster and the pick grid. The recap, which Sim to end or the room's last pick opens, has the value report, the haul, and the full board grid.

## Decisions not to re-litigate

Simulated picks pause when the ranking source is stale; that gate is honesty machinery, keep it. Opponent behavior comes from the published board and ADP, never from an invented projection. The room is explicitly a rehearsal aid, so copy must keep saying "simulated" and "seeded room" rather than implying prediction.

As of 2026-11-02 the gate has one explicit way past it, which #564 added on 2026-10-04. Once the season has started and the stale board is the dated preseason board (`canPracticeWithArchivedDraftBoard` in `fantasyUtils.ts` decides that), the seasonal note shows a "Practice with the dated preseason board" checkbox. The room runs on that board only while the box is ticked, the consent is tied to that exact board, and the head adds "Dated preseason practice" in the warning tone, so the pause is still the default.

## Verified state, 2026-08-22

First audit ran with the four-route batched sweep after the 2026-08-22 baseline. Zero horizontal overflow at 390 and 1440, one h1, and after same-day fixes: exactly one `main` (the client's three per-state `main` containers became divs, the layout owns `#main-content`), "You" and "You're up" moved from 4.09:1 and 4.15:1 on their signal washes to 6.08 and 6.16 in light (7.29 and 7.39 in dark) via signal mixed 72% toward ink, and the two footer tool links took the 44px floor. Remaining sub-44 matches are the hidden mobile nav toggle and the site footer's "Now" link, both shared shell. No full dual-agent critique has scored this surface yet; that is the natural next evaluate step if the surface gets real investment.


## Full-group loop, 2026-08-23

This surface was critiqued as part of the first pass to treat all seven fantasy UI surfaces
as one job. The whole record, including the instrument's blind spots and the findings the
verifiers refuted, is in `.impeccable/surfaces/route-fantasy-football.md` under
"Full-group loop, 2026-08-23". Only what is specific to the mock draft is repeated here.

It scored 29/40. Four findings landed. A `harden` pass gave the draft loop a live region and
kept focus stable across each pick, which had been announcing nothing and dropping focus every
cycle on a clock-driven surface. "Sim to end" was an unconfirmed one-way door styled
identically to the undo beside it, and is now differentiated and explained. The live room's
pause alert named the wrong cause and is now accurate with a way out. The recap's disabled
"Run it back" now carries its reason. Four `section` landmarks in the running state had no
accessible name, so they were not exposed as landmarks at all, and now carry literal labels.

Measured after, in both themes at 390 and 1440 with a draft running: zero AA contrast
failures, zero horizontal overflow, zero sub-44px targets, one `main`, one `h1`, zero unnamed
sections. The 2026-08-22 signal-on-signal-wash repair here still holds, and the same defect
was found and fixed on the redraft tracker this round.

## Full-group loop, 2026-09-11

First critique of this surface in its in-season state, run as part of the loop recorded in
`route-fantasy-football.md` under "Full-group loop, 2026-09-11". It scored 27 of 40 with zero
P0 and five P1, all five upheld two to zero. Snapshot at
`.impeccable/critique/2026-09-11T08-58-05Z__route-fantasy-football-mock-draft.md`.

The one that mattered most was the gate against the note. The scope note said the board
"stops refreshing once real games start" and the room was "left running", while
`simulationAvailable` still used the four-day stale band. Driven with a fixed clock at
2026-09-15 the chips read "Board Stale" and "ADP unavailable", Start mock was disabled, and
the pause copy told the visitor to wait for a refresh the note said would not come. Both
verifiers said keep the gate, which this brief already protects, and fix the copy, with one
correction to the finding: the refresh cron runs daily through December and the upstream stamp
moved from 09-09 to 09-10 after the opener, so "a refresh is not coming" was the note's
assertion, not an observed fact. The note now says the room drafts off the published preseason
board and its mock-draft ADP, that it pauses simulated picks if that board goes stale, carries
a mono stamp line with both dates, and links the weekly board. The stale status, the live
room's alert and the recap's blocked line all name the dated board and stop pointing at a
refresh. Measured at 09-11 the chip reads Current and Start is enabled; at 09-15 the room
pauses with the new sentences.

The fascia was sized by its button stack. Every readout cell measured 160px for 68px of
content at 1440, 768 painted three empty tracks, and 390 pinned 331 of 844px with three
readouts truncated. The readouts are a bordered description list now with the three pills on
their own row, and below `md` the four readouts collapse to one wrapping mono line. Strip
height went 162 to 81 at 1440, 245 to 137 at 768 with zero empty tracks, and 259 to 109 at
390 with zero truncations, pinned share 39% to 21%.

Board numbers carried only `title` attributes under an `aria-hidden`, static label row. Inside
the `adpAvailable` branch each value now has an sr-only label and an `md:hidden` micro label,
following the redraft tracker's `DraftBoard.tsx`; the sticky header row is deferred until the
fascia shrinks further, as both verifiers asked. The scope note rendered outside the shell
(left 0, width 1440 against the header's 180 and 1080) and is wrapped now. And Start mock,
Take back and Run it back all left focus on body with an empty status; a pending-focus ref
consumed after the on-the-clock section mounts moves focus there (Sim to end goes to the value
report) and a transition sentence feeds the status region, with Take back describing the
restored turn. The running-state h1 sits on the DESIGN.md title ramp now.

As of 2026-11-02 the fascia and that deferral are both superseded. Since the kit landed on 2026-10-13 (3e423f3d8), the live room pins the shared scorebug, `DraftScorebug` from `src/components/fantasy/DraftRoomParts.tsx`, with four cells (Pick, On the clock, Between turns, and Pool) and Take back, New mock, and Sim to end as its actions. Below 1024px it takes its short forms and drops Pool, which `fantasy-mock.css` says holds it to one row down to 768px, and on a phone it is two rows (three under 360px, per the same sheet, and I did not measure either). Under it the board's bar (`ffb-mk-boardbar`) pins the position filter, the search, the count, and the column heads while the list scrolls, so the sticky header row has shipped, and below 768px that bar scrolls with the list because the scorebug already pins two rows there. The ADP values keep their sr-only labels, and a phone row shows only the gap at the pick, under a `ffb-only-phone` "±ADP" label in place of the `md:hidden` one.

Verified after in both themes at 390, 768, 1024 and 1440, setup and running: zero AA contrast
failures, zero horizontal overflow, zero sub-44px targets, one `main`, one `h1`, zero unnamed
sections, 38 of 38 focus rings. Still open: `getFantasyAdpFreshness` hides the ADP columns on
the same four-day rule (shared `fantasyUtils.ts`), and the "Sim to end" fill in light is nearly
the same tone as the signal wash beside it (P2).

As of 2026-11-02 the first of those still holds, since `getFantasyAdpFreshness` still applies the four-day window from July through December. The second no longer applies, because the kit draws Sim to end as an outlined scorebug button with no fill, set apart from Take back and New mock by a rule and its "no take back" line.

## Frame removal, 2026-10-12

Part of the project sovereign design's fantasy group (G3), frame removal only, and the decisions above stand. The green lead-ink hero with the Anton h1 and the paper plate of chips came off, along with the torn seam on every state's sheet. The room now opens on the shared compact header (`src/components/fantasy/FantasyRouteHeader.tsx`), with "Mock *Draft*" on the title ramp, one orienting sentence that keeps the honesty framing ("A seeded practice room for rehearsing a draft, where the simulated teams pick from the published consensus board, and from market ADP when a current sample is published."), and the old chips as one muted line where the stale board and the missing ADP keep the warning colour and their words. The board and ADP dates print in that line and again in the seasonal note, and I left both because `mock-draft-client.test.tsx` pins each one.

Verified on a production build on 2026-10-12. The first setup input is at y450 at 1440 (from y680) and y682 at 390 (from 816). No contrast failures in either theme, 0 layout fails, the consent checkbox, Start mock, and the live strip all work from the keyboard, nothing infinite runs under reduced motion, and a Chromium print kept the header and the setup card. The three `project-workflows.spec.ts` mock draft tests pass against the dev server and the production build.

Correction after that pass, 2026-10-12. The lead grew by 41 characters so it holds when the ADP sample is stale, which can add a 24px line above the setup card, and I did not measure the positions above again.

As of 2026-11-02 those three tests drive the room by its accessible names and copy, which are "Start mock", "Your slot", "Rounds · early rep", the "Draft <name>" buttons, "Take back your last pick" and "Take back (no picks yet)", "Sim to end, which finishes the room with no take back", the "Practice with the dated preseason board" checkbox, "Run it back", the "Your haul" group, and the lines "past its freshness window", "Dated preseason practice", and "Choose dated preseason practice above to resume". A pass that renames one of them changes `e2e/project-workflows.spec.ts` with it.
