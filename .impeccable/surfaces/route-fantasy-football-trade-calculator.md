---
version: 1
slug: "route-fantasy-football-trade-calculator"
primary_target: "route:/fantasy-football/trade-calculator"
related_targets: ["src/app/fantasy-football/trade-calculator/page.tsx","src/app/fantasy-football/trade-calculator/trade-calculator-client.tsx"]
---

Updated on 2026-10-13 by the fantasy football redesign. All eight fantasy routes were rebuilt as one product on a kit of their own, `src/components/fantasy/fantasy.css`. `docs/FANTASY_FOOTBALL_KIT.md` is the kit's reference and `docs/superpowers/specs/2026-10-13-fantasy-football-redesign-design.md` is the spec. Every route renders inside `src/app/fantasy-football/layout.tsx`, which sets the kit's root and the product bar, and all eight are wide tool routes. The trade calculator draws with kit classes and `fantasy-trade.css`. The deal desk approved on 2026-08-13 stays as a composition, with the league settings at the left, the Give and Get ledger in the centre, and the evaluation at the right from 1200px up, and every invariant under "Route-specific invariants" about data, the model, and behaviour stands.

That supersedes these layout notes below and leaves the rest of the record as it was written. The 2026-09-28 line's x positions and the 2026-09-27 status note's sentence that the route reads `--c97-*` tokens directly under `data-c97-surface` describe the page before the kit. "Implemented state, August 13, 2026" names a breadcrumb in the first view, Signal Orange, small-radius plates, and rail widths of 15rem and 20rem, and the page has none of those. The last invariant's "single Instrument Serif italic gesture" is gone, since the kit has one face, and the method disclaimer prints in the open beside the verdict with its words unchanged. In "Frame removal, 2026-10-12" the breadcrumb over the shared header, the header description, and every y position are superseded. The visible breadcrumb came off because the product bar sits above the page, and the BreadcrumbList structured data in `page.tsx` is still there.

One piece of text was removed. The League fit row in the evaluation used to print "Set your league" until a trade had a result, and it prints the roster spots of the league as it is set, in every state. The map the redesign worked from listed that string as protected, and taking it out was the lead's call, which Isaac had not confirmed when this was written. I did not measure the new positions for this note.

Updated on 2026-09-28 by the responsive pass. The trade calculator is a wide tool route. At 1920 the wordmark, the breadcrumb, the title, and the footer all start at x 272, where the tool used to run from 152 to 1768 under a header at 420. The result rail's 96px scroll margin, sized for the deleted sticky header, is gone.

# Fantasy Football Trade Calculator

Checked against the code on 2026-11-02.

**Status note, 2026-09-27.** This route renders inside `Catalog97ToolShell` and reads `--c97-*` tokens directly under `data-c97-surface`. `DESIGN.md` now describes Catalog 97 and governs this route. The old site header was sticky at 73px and was deleted on 2026-09-16, and `Catalog97Header` is `position: relative`, so every measurement below that assumes a 73px sticky header predates that change. Contrast figures below were measured against Working Instrument values carried through the since-removed bridge and may need re-measuring against the shipped `--c97-*` colors.

## Scope and mode

- Primary target is `route:/fantasy-football/trade-calculator`.
- Mode is Operate. A user should be able to enter league settings, build both sides of a trade, understand the evidence, and revise the offer without leaving the workspace.

## Audience and job

The primary user is managing a one-quarterback redraft league and wants to compare an unequal player trade against sourced market and expert inputs while accounting for scoring, league size, lineup, roster depth, and any required roster cuts.

The main action is to add players to You give and You get, then read a plain verdict with its evidence and limits. The result must never imply projected points, win probability, dynasty value, or a guarantee.

## Proof and constraints

- Every source has an as-of date and a visible coverage state. On the in-season basis, since 2026-10-16, the scoring leg has no feed date and prints the week its scoring runs through instead.
- The result is withheld when a required input is stale, unsupported, or materially incomplete.
- Player selection is keyboard operable and prevents duplicates across both sides.
- Player selections persist as IDs in versioned browser storage, and since 2026-09-01 they also mirror into the `give` and `get` URL parameters so a deal can be sent as a link. League settings live in the URL.
- The page uses the fantasy kit (`fantasy.css` with `fantasy-trade.css`), one page-level `h1`, no nested `main`, dark mode, and no required motion. Controls hold 44px on a phone and for a touch pointer, per rule 8 in `docs/FANTASY_FOOTBALL_KIT.md`, and the kit's `--ffb-control` height is 36px with a mouse from 768px up.
- The first version supports PPR, Half PPR, and Standard managed redraft. Unsupported formats are stated plainly.

## Approved direction

The approved composition is the operational deal desk in `.impeccable/mocks/trade-calculator-comp-c-deal-desk.png`, approved August 13, 2026.

As of 2026-11-02 that image is not in the repository, and git has no record of it in any commit, so the description below and the shipped page are the record of the composition.

A narrow settings rail sits left, the Give and Get ledger owns the center, and a pinned verdict rail sits right on large screens. Mobile stacks settings, Give, Get, then verdict. The memorable moment is the calibrated balance scale moving as a player is added while the source mix and roster-cut cost remain visible beside it.

As of 2026-11-02 that order holds, and below 1200px the league settings fold behind a button named "Change league settings" (it prints "Change", or "Hide" once open), with a one-line summary of the scoring, teams, roster spots, and lineup in their place. #574 added the fold below 1024px on 2026-10-05, and the kit moved it to 1200px on 2026-10-13 (902bd0470). `e2e/fantasy-trade-calculator.spec.ts` presses that button when it is visible before it changes the scoring.

## Implementation inventory

| Ingredient | Commitment | Medium |
| --- | --- | --- |
| Compact task header | Breadcrumb, one `h1`, plain orientation copy, source freshness | Semantic HTML and existing navigation components |
| League settings rail | Scoring, teams, starting QB, lineup, roster size | Semantic fieldsets, radio groups, and number controls |
| Give and Get ledger | Two visible fieldsets, independent comboboxes, ordered selected-player rows, swap and reset | React, semantic HTML, existing fantasy tokens |
| Verdict rail | Calibrated balance scale, textual verdict, coverage, sources, limits | HTML, CSS, and authored SVG for the scale |
| Evidence mix | Market, expert, and league-fit readings with dates and coverage | Mono readout rows and accessible tooltips |
| Roster impact | Before and after starter and bench impact, including required cuts | Responsive semantic table or ledger rows |
| Persistence | IDs and versioned settings only, cross-tab safe | Existing browser-storage helpers |
| Responsive behavior | Three-column desk at large sizes, single-column task order on mobile | CSS Grid and container-aware wrapping |

## Source decision at approval

The existing snapshot has draft consensus and mock-draft ADP but no rest-of-season projections, observed trade market, or named creator outputs. The source adapter and model must keep those inputs separate. If a defensible licensed in-season source is unavailable, the shipped promise must narrow to a preseason redraft balance estimate instead of relabeling draft ranks as trade market data.

## Implemented state, August 13, 2026

The approved deal desk is implemented in the existing Working Instrument world. On large screens, the workspace uses a 15rem settings rail, a flexible center ledger, and a 20rem evaluation rail. Both side rails stay pinned below the site header, while the Give and Get fieldsets share the center only at the widest breakpoint. On smaller screens, the DOM and visual order is league settings, You give, You get, evaluation, then package fit.

The first view contains the breadcrumb, one `h1`, the preseason scope, dated source status, league settings, both trade ledgers, and the evaluation rail. Signal Orange is limited to selection, focus, balance position, and status. Hairlines, small-radius plates, muted paper layers, and mono tabular readouts carry the rest of the hierarchy in light and dark themes.

The source decision is closed. This route is a preseason one-quarterback redraft estimate built from overall expert consensus and current mock-draft ADP, with league-specific replacement lines. It does not claim rest-of-season projections, completed-trade market data, named creator values, win probability, dynasty value, or injury advice.

As of 2026-11-02 that closes the preseason basis only. From Week 1 the route can also price an in-season basis, recorded under "In-season basis, 2026-10-16" below.

## Route-specific invariants

- Keep expert consensus, draft market, and league fit visible as separate evidence rows with dates or a plain unavailable state. On the in-season basis, since 2026-10-16, the second row is "Season scoring" and prints the week its scoring runs through in place of a date.
- Withhold exact values and the verdict unless both required sources cover every selected player with usable data. Keep sensitivity ranges and coverage warnings next to the verdict. On the in-season basis, since 2026-10-16, the rest-of-season expert board is the one required source, so a player with no scoring log of at least four games is priced on the experts alone at limited coverage, and a stale rest-of-season board still withholds.
- Keep the balance scale, both package values, roster-slot effect, evidence mix, and model limits together in the evaluation rail.
- Keep league settings in the URL and player IDs in versioned browser storage. Since 2026-09-01 the IDs also mirror into the `give` and `get` URL parameters, and a shared link's players replace the stored deal on the first load unless none of them is on the board. A scoring change selects the saved trade for that scoring model instead of copying a calculated result.
- Keep player search keyboard operable, prevent duplicates across both sides, cap each side at six players, and preserve swap plus confirm-to-clear controls.
- Keep the package-fit table below the desk and describe only the assets in the offer against league-specific starter and roster lines. Do not present it as a projection of either full roster.
- Keep the balance marker's short transition behind the reduced-motion guard, and keep the method disclaimer in the open beside the verdict. The serif italic it wore, Newsreader since the page moved onto Catalog 97 on 2026-09-27, went with the kit on 2026-10-13, and since 2026-10-16 its first sentence names the basis, "This is a preseason one-QB redraft estimate." or "This is an in-season one-QB redraft estimate."
- As of 2026-11-02, since the kit landed on 2026-10-13 (902bd0470 and 3ca0cea07), an idle desk shows the scale at rest, the "Build both sides" line, the disclaimer, and the evidence mix, and the two package values, the roster-slot effect, and the package-fit table appear once both sides hold a player, as the verdict strip below 1200px has since 2026-09-11. `trade-calculator-client.test.tsx` asserts that an idle desk prints no value readouts and no verdict strip.

## Finish review

Final review passed on August 13, 2026, after all four findings were resolved. The checked states cover empty and populated deals, the methodology disclosure, light and dark themes, and desktop and mobile layouts. The composition is complete and should not be reopened without a new product or data requirement.


## Full-group loop, 2026-08-23

First time this surface was critiqued as part of the fantasy group. The whole record is in
`.impeccable/surfaces/route-fantasy-football.md` under "Full-group loop, 2026-08-23"; only
what is specific to the trade calculator is repeated here.

It scored 29/40. Six findings landed. The `h1` had read "Build a Trade Calculator", naming
the tool as the thing being built rather than the trade, and both verifiers upheld it. The
package-fit table drew its interior rules in `currentColor` instead of `var(--home-rule)`, so
the rules took the text colour. The idle coverage chip borrowed the warning tone, so an
untouched page opened looking like it was already warning about something. An armed "Confirm
clear" never disarmed, degrading a two-step guard on an unrecoverable action to one step. The
player combobox announced its no-results state to nobody and reported `aria-expanded` as
collapsed while the listbox was open. And the warnings panel silently truncated the model's
own limits at six, which is the one thing this surface must never do, since those limits are
the honesty framing.

Two findings were refuted 2 to 0 and should not be raised again: "both disclosures in the
evaluation rail have no expand affordance" and "the freshness row reports stale sources
during the initial load".

Measured after, in both themes at 390, 768, 1024 and 1440: zero AA contrast failures, zero
horizontal overflow, one `main`, one `h1`, zero unnamed `section` landmarks. The three 16x16
scoring radios flagged by a naive target sweep are visually paired with 324x44 labels, which
are the real targets, so they are not a defect.

## Full-group loop, 2026-09-11

First critique of this surface with the season open, part of the loop recorded in
`route-fantasy-football.md` under "Full-group loop, 2026-09-11". It scored 30 of 40 with one
P0 and two P1, all upheld two to zero. Snapshot at
`.impeccable/critique/2026-09-11T09-00-19Z__route-fantasy-football-trade-calculator.md`.

The P0 was a promise the code did not keep. The scope note said that from kickoff the tool
"declines a verdict rather than reading a frozen market", but `evaluateFantasyTrade`'s gate is
the four-day ADP age check and nothing else, and the ADP feed was still sampling real drafts
daily (the window moved from 09-09 to 09-10, 4,588 to 3,631 drafts, with ADP changing for 214
of 236 players), so Chase for Gibbs rendered "Supported coverage, Balanced offer" under a
"fresh sources" stamp, and the model doc described a Week 1 rule the engine never had. Both
verifiers said the note and the doc should change, not the engine, because the staleness gate
tracks the data and already withholds when the feed stops (verified with a five-day-old
stamp). So the note is rewritten in the true tense with two branches, feed still sampling as of
the printed date or feed stopped and verdict withheld, and the doc describes the age gate. One
engine addition came from verifier A: from Week 1 a warning caps coverage at `limited`, so a
clear edge and the green chip cannot appear in season. Chase for Watson went from "Clear edge
to the other side" to "You are giving more". Four engine tests and three client tests pin it,
and the client suite now fakes the date because a real-date snapshot silently flipped to
in-season on 2026-09-09.

As of 2026-11-02 that cap holds on the preseason basis only, which stays the fallback in season
for any week the weekly file has no rest-of-season board. The in-season basis that landed on
2026-10-16 can issue a clear edge again (see "In-season basis, 2026-10-16" below).

The two P1s were routing and the scale. This was the only scope note in the group without the
weekly-board link, so the sibling sentence and links to weekly and waivers are in the note and
"View rankings" stays the header action. The balance scale marker sat at 0px for a 3.9% gap
and moved 11px of a 100px range for a 12% lean, and at 390 the rail landed at 856px in an
844px viewport after the second add with focus still in the combobox. The track is scaled to
the verdict thresholds now, with a drawn plus or minus five percent band and a fifteen percent
line, so the 12% lean moves 42px and a 90% gap reaches the outer tick; and a sticky verdict
strip under the site header carries the verdict, coverage, and a 44px link to the rail on
phones, where auto-scrolling would have fought the combobox.

Two P2s fell out of the same files: the idle rail reads "Waiting for players" instead of "Not
current" under a header that says fresh, and a balanced verdict wears ink rather than the
warning tone, which is reserved for withheld. Still open: the minute-precision timestamps in
the rail (`formatUpdatedAt` in shared `fantasyUtils.ts`) and verifier B's thinning-sample
caveat, recorded in the doc as model work. The three 16x16 scoring radios still flag in a naive
target sweep at 390 and 768 for the reason recorded above, with one more detail: `html` sets
`scroll-behavior: smooth`, so a sweep that calls `scrollIntoView` and hit-tests immediately is
measuring mid-animation. Set it to `auto` before measuring.

Verified after in both themes at 390, 768, 1024 and 1440, idle and populated: zero AA contrast
failures, zero horizontal overflow, one `main`, one `h1`, zero unnamed sections.

One CI lesson from the same day. The narrow-screen e2e test on this route walks every visible
anchor in the shell and holds it to 44px, and the two links the clarify pass put inside the
note's prose measured 18px, so CI's second shard went red while the same spec had passed four
times against the dev server here. The links now carry `inline-flex min-h-touch` with negative
vertical margins so the sentence keeps its line rhythm, measured at 94x44 and 93x44. The
sibling notes on the other surfaces keep their inline links under the 2.5.8 prose exemption,
because their specs do not hold anchors to the floor and their briefs recorded the exemption;
this route's brief says 44px controls, so here the floor wins.

As of 2026-11-02 the floor no longer wins for those two links. On 2026-10-13 the kit exempted a
link that runs inside a sentence from the 44px box (rule 8 in `docs/FANTASY_FOOTBALL_KIT.md`,
commit 933f9529c), the scope note's links lost theirs, and the narrow-screen test now skips an
`a` inside a `p` (710dbd359). The kit also lays each scoring radio over its whole 44px plate
(`.ffb-choice input` in `fantasy.css`), so the radio input is no longer 16 by 16.

## Frame removal, 2026-10-12

Part of the project sovereign design's fantasy group (G3), frame removal only, so the deal desk, its rails, the balance scale, and every invariant above stand. The green lead-ink hero with the Anton h1, its torn seam, and the paper plate that held the source line came off. The breadcrumb now sits over the shared compact header (`src/components/fantasy/FantasyRouteHeader.tsx`), with "Build a Trade Offer" on the title ramp, the existing orienting sentence, the expert board and draft market dates as one muted line, and the "Preseason redraft · Model v1" tag with the View rankings link to the right from md up. The line turns "stale sources" in the negative colour in place, so the plate that used to rescue it from the green sheet is gone, and `trade-calculator-client.test.tsx` now asserts that colour, a header ancestor, and no plate or surface wrapper, where it used to assert the paper plate.

Verified on a production build on 2026-10-12. The first input is at y724 at 1440 (from y1040, which was off screen) and y1068 at 390 (from 1337, past a screen and a half). No contrast failures in either theme, 0 layout fails at every width, the first combobox takes a typed search and Enter adds the player, and `e2e/fantasy-trade-calculator.spec.ts` passes against the dev server and the production build.

As of 2026-11-02 that spec drives the page through `data-testid="fantasy-trade-calculator-shell"` and its `data-hydrated` flag, the h1 "Build a Trade Offer", the "Add a player to you give" and "Add a player to you get" comboboxes with their "Players for you give" and "Players for you get" listboxes, the "You give players" and "You get players" lists, the "Trade evaluation" rail with its "Build both sides" line, the "Half PPR" radio, the "players available in PPR" count line, and the empty side's "Search the overall board and add the first player." A pass that renames one of them changes the spec with it.

## In-season basis, 2026-10-16

PR #610 and its follow-up #611, both merged on 2026-10-16, gave the calculator a second basis. From Week 1, when `public/data/fantasy/weekly.json` carries FantasyPros' rest-of-season board for the season and scoring format, the two legs are that board and this season's points per game above replacement, weighted by games played, as model `in-season-redraft-v1`. Before Week 1, or in any week the weekly file has no rest-of-season board, the page stays on the preseason basis described above. `docs/FANTASY_DRAFT_MODEL.md` has the model under "The in-season basis".

The basis changes the page in several places. The lead names rest-of-season expert consensus and this season's scoring, the muted line prints the rest-of-season board's stamp and expert count and a part such as "2026 scoring through Week 5" ahead of the source state, the tag reads "In-season redraft · Model v1", and the supported-format line reads "In-season managed redraft with one starting QB". The second evidence row is "Season scoring", a package row prints points per game where it printed ADP, and the disclaimer reads "This is an in-season one-QB redraft estimate." The season note gains a third branch that explains the basis, prints how many experts the rest-of-season board averages, and says a player with fewer than four games is priced on the experts alone at limited coverage. That case lowers coverage where the preseason basis would withhold the verdict, and on this basis a clear edge can appear again, which `trade-calculator-client.test.tsx` pins. I checked this against the code and the unit tests and did not run the in-season state in a browser.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 29/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Focus falls to the page body when the sixth player is added (3b-C-010)

Still open, with the options for each in the audit document:

- A player the experts barely ranked is priced at 0.0 with a zero-width range (3b-C-007, needs its own change)
- Changing scoring hides the built trade without saying so (3b-C-008, my call)
- The two lean verdicts are not mirrors (3b-C-009, my call)
- On a phone the first search box sits more than a screen down (3b-C-011, my call)

Settled on 2026-12-24 by the site audit fixes. The season note is in the server's HTML, written from the committed weekly file, because it pushed the whole page down when it came in with the boards. The page is cached at the CDN and reads no clock, so the last refresh stands in for today until it hydrates. The source line in the head names nothing until both boards are in, and in season it keeps the height of two lines until then. In the player search the arrow keys scroll the active option into view, and only a pointer that really moves can pick another one.
