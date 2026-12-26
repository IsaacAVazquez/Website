---
version: 1
slug: "route-fantasy-football"
primary_target: "route:/fantasy-football"
related_targets: ["src/app/fantasy-football/fantasy-football-client.tsx","src/app/fantasy-football/draft-tracker/draft-tracker-client.tsx","src/app/fantasy-football/best-ball/draft-tracker/draft-tracker-client.tsx","src/app/fantasy-football/best-ball/best-ball-client.tsx"]
---

Updated on 2026-10-13 by the fantasy football redesign. All eight fantasy routes were rebuilt as one product on a kit of their own, `src/components/fantasy/fantasy.css`. `docs/FANTASY_FOOTBALL_KIT.md` is the kit's reference and `docs/superpowers/specs/2026-10-13-fantasy-football-redesign-design.md` is the spec. Every route renders inside `src/app/fantasy-football/layout.tsx`, which sets the kit's root and the product bar, and all eight are wide tool routes. The four routes this brief owns draw with kit classes and their own area sheets (`fantasy-rankings.css`, `fantasy-draft.css`, `fantasy-bestball.css`, and `fantasy-bbroom.css`), and the two draft rooms import their scorebug, last picks, and pick grid from `src/components/fantasy/DraftRoomParts.tsx`. The redraft room takes its roster from there too, and the best ball room draws its own in `BestBallBuildPanel`, since best ball has no lineup slots. Every item under "Decisions not to re-litigate" stands. The trackers' header still splits on whether a draft is running, with the setup headline set in the kit's title type where it was poster type. The position colours Isaac kept on 2026-09-12 stay, QB red, RB green, and TE amber, and WR, K, and DST have hues of their own.

That supersedes these layout notes below and leaves the rest of the record as it was written. The 2026-09-28 line's two wide routes are eight. The 2026-09-27 status note's sentence that the route reads `--c97-*` tokens directly under `data-c97-surface`, with `DESIGN.md` governing it, describes the pages before the kit. "Four real routes, all snapshot-driven with `error.tsx` and `loading.tsx` in place" under "Routes in scope" is eight routes, each with a `loading.tsx`, and no fantasy route has an `error.tsx`. In "Frame removal, 2026-10-12" the header and type description, the best ball contest switch and "Selected format" card layout, the poster type on the setup headline, the `c97-dash` root, and every y position are superseded, and `projectPress.ts` no longer exists. The four tracker tests that section cites as pinning `c97-poster` pin the header's `ffb-head-setup` and `ffb-head-run` classes. I did not measure the new positions for this note.

Updated on 2026-09-28 by the responsive pass. `SHELL_CLASS` is `c97-shell c97-frame` now, so every fantasy route uses the site gutter and its h1 lines up with the wordmark (it started at 16 against 28 on a phone), and `WIDE_SHELL_CLASS` is gone. The trade calculator and the best ball draft room are wide tool routes, so the header and footer widen with the 1376px tool instead of the tool running past a 1080px header. Every auto-fit floor in the fantasy grids carries `min(100%, N)`, which stopped the best ball page clipping its content at 320.

# Fantasy Football

Checked against the code on 2026-11-02.

**Status note, 2026-09-27.** This route renders inside `Catalog97ToolShell` and reads `--c97-*` tokens directly under `data-c97-surface`. `DESIGN.md` now describes Catalog 97 and governs this route. The old site header was sticky at 73px and was deleted on 2026-09-16, and `Catalog97Header` is `position: relative`, so every measurement below that assumes a 73px sticky header predates that change. Contrast figures below were measured against Working Instrument values carried through the since-removed bridge and may need re-measuring against the shipped `--c97-*` colors.

## Mode

Operate. The visitor is running a live draft against a clock, so scanability, stable density, and predictable structure outrank expression. Brand lives in precise details rather than in composition.

This holds for every route in the group, including the `/fantasy-football` board itself. The board opened under a landing-page hero until the 2026-10-12 frame removal took it off, but its job is filtering and comparing players, not persuading anyone.

## Audience

Isaac, plus fantasy players arriving from search. PRODUCT.md is explicit that the tool fleet is personal work rather than the headline proof of the site, so this surface stays credible and available without being staged as the pitch. Do not redesign it into a marketing surface.

## Routes in scope

Four real routes, all snapshot-driven, each with a `loading.tsx` and none with an `error.tsx`, because the root boundary in `src/app/error.tsx` has covered them since the per-route boundaries came out on 2026-10-01 (`12aa27d76`). `/fantasy-football` is the rankings board, `/fantasy-football/draft-tracker` is the redraft tracker, `/fantasy-football/best-ball` is the best ball board, and `/fantasy-football/best-ball/draft-tracker` is the best ball tracker. The board keeps `position`, `scoring`, `ranking`, `teams`, and `q` in the URL (`src/app/fantasy-football/fantasy-state.ts`), the best ball board keeps `contest`, `position`, and `q` (`src/app/fantasy-football/best-ball/best-ball-state.ts`), the best ball tracker keeps `contest`, and the redraft tracker keeps its state in the browser. Since 2026-09-01 (`57736ec9a`) every URL the rankings board writes drops the retired `view`, so a `?view=` link still lands but the parameter is not carried forward. The rankings page also puts the board's first page of rows into its HTML from the committed snapshot (`loadFantasySnapshotSeed`, added on 2026-08-30 in `957052428`), so the board reads without JavaScript, and a failed read falls back to the client's own fetch.

`/fantasy-football/tiers/:position` and `/fantasy-football/rb-tiers` have had no page files since 2026-09-24 (`645441c20`). They are permanent redirects in `next.config.mjs` to the board with that position and `scoring=ppr`, kept there because a page redirect under the route's `loading.tsx` lands after a 200 shell has streamed, and `src/lib/__tests__/redirect-policy.test.ts` and `e2e/fantasy-football.spec.ts` cover them. There is no page to give a boundary, so do not flag them for one.

Several of the parts these four routes draw with are shared with the fantasy routes that have briefs of their own, so a change to one reaches those routes too. `FantasyRouteHeader` also heads the trade calculator and the weekly board, `PositionFilterBar` is also the position switch on the mock draft and the weekly board, `DraftRoomParts.tsx` also builds the mock draft's room, and since 2026-10-16 (`76499efc3`) the rankings board has drawn its tier breaks and expert spread through `TierSection` and `ExpertSpread` in `src/components/fantasy/TierSection.tsx`, which the weekly board shares.

The rankings board also carries one easter egg, added on 2026-10-21 (`950c480ef`). Searching exactly "Isaac" or "Isaac Vazquez", ignoring case, puts a novelty scouting card (`src/components/fantasy/IsaacScoutCard.tsx`) above the results, and its "Leave on waivers" button clears the search and puts focus back in it. The card is meant to be there, `docs/EASTER_EGGS.md` lists it, and `fantasy-football-client.test.tsx` pins it, so a change to the board's search or results keeps it working and updates that file in the same change.

The redraft tracker's finished room is a state of its own. Once the last pick is logged, the board gives way to a "Draft complete." notice, the model recap of the user's turns when any turn recorded a recommendation (`DraftRecapPanel`, added on 2026-09-01 in `57736ec9a`), and "How the room drafted", so a sweep has to drive a draft to its last pick to measure it.

## Decisions not to re-litigate

The board order comes from Underdog ADP for standard best ball formats and from a sourced Superflex consensus for Superflex, never from a locally computed adjustment. An Underdog ADP sitting at the undrafted floor is ignored in favor of consensus rank, because roughly a third of the best ball snapshot piles up at the last pick of the draft.

Reach and steal judgments need real market data. A consensus rank past 150 is a board position rather than a pick number, so it returns null and the pick goes unjudged instead of being scored against a number that was never a pick.

Best ball recommendation weights follow published Underdog advance-rate research, including scoring completed Week 17 game stacks, allowing same-team concentration up to four players, and a three-QB standard target. The weights themselves are calibrated judgment rather than measured coefficients.

The draft tracker header splits on whether a draft is running, decided 2026-08-07. Setup keeps the display headline and the pitch paragraph, because that visitor is still deciding whether to use the tool. A running draft gets one compact line of live state. Do not restore the headline to the running state, and do not remove it from setup.

## Three false positives, already investigated

Do not re-raise these. Inputs look unlabeled to a same-line regex, but each one has a label, through a matching `htmlFor` on an `id` that sits on the following line, a `label` that wraps it, or an `aria-label` (checked on 2026-11-02). The `h1` looks missing from the two board clients to a per-file `<h1[\s>]` pattern, because both boards render theirs through `FantasyRouteHeader` in `src/components/fantasy/`, while the two trackers print `<h1 className="ffb-title">` on one line. The two tiers paths have no page files at all, only the `next.config.mjs` redirects described above.

## The detector cannot see this surface at all

Proven 2026-08-07 with a positive control rather than assumed. A planted `.tsx` carrying a `#667eea` to `#764ba2` gradient, `borderRadius: 24px`, a 40px glow, `fontFamily: Inter`, `transition: all`, and `backdropFilter: blur(12px)` returned zero findings, while the identical declarations in a `.css` file and in a styled-components literal each fired `overused-font`. The regex engine does not read JSX inline style objects, and this surface styles entirely through Tailwind utilities plus inline style objects referencing custom properties.

So `detect.mjs` returning an empty array here means nothing matchable, not clean, and it is worth no run time. URL mode does not substitute, because puppeteer is not installed and URL mode then exits 0 with an empty array, which is indistinguishable from a clean scan. The real mechanical check for this codebase is a Playwright assertion on computed values. `globals.css` is the only stylesheet these routes reach, and its five findings all sit in `.prose-writing` selectors that belong to the writing surface.

As of 2026-11-02 the premise above no longer holds. Since the 2026-10-13 redesign these routes draw with `ffb-` classes from `src/components/fantasy/fantasy.css` and the area sheets, which are plain `.css` files of the kind the positive control showed the detector reads, and the inline `style` objects left in the routes' own files each set one `--ffb-*` custom property from a measured or computed value. The routes also reach `catalog97.css` through its import in `globals.css`. The detector was not run for this note, so whether an empty result now means clean is unchecked. The kit's drawing rules (the one radius, no blurred shadow, no hex colour in markup, and every area sheet on its own prefix) are held in source by `src/app/fantasy-football/__tests__/print-shop-rules.test.ts`.

## A contrast-sweep trap worth knowing

Chrome returns `color(srgb 0.968 0.965 0.951)` for `color-mix()` results, and the Working Instrument palette uses `color-mix` heavily. A luminance parser that only handles `rgb()` reads those 0-1 values as 0-255, computes the limestone paper as near-black, and manufactures a page of 1.17:1 failures on text that is actually around 16:1. Sanity-check any sweep by asserting ink on paper lands near 16.3:1 before believing a single finding.

As of 2026-11-02 the fantasy routes paint the kit's `--ffb-ink` on `--ffb-board`, and those token values in `src/components/fantasy/fantasy.css` compute to 16.60:1 in light and 16.42:1 in dark, so that is where a gate on these routes should land. The 16.29 and 15.28 gates recorded below were Working Instrument readings. The kit writes its colours as hex and uses `color-mix` once, for the bridged `--c97-overlay`.

## Verified state, 2026-08-07 (all six passes done)

Full critique snapshot at `.impeccable/critique/2026-08-07T15-28-23Z__route-fantasy-football.md`, which carries every finding with file and line as it stood before any remediation. It scored Nielsen 25/40, all ten heuristics applicable, two P0 and three P1. The score has not been re-run, so treat 25/40 as the starting point rather than the current state.

An earlier version of this section claimed every named finding was closed. The audit of 2026-08-07 disproved that, so do not trust the claim. The critique's P1 also named `--home-ink-muted` at 4.25:1 on the signal-tinted tile in `DraftAnalyticsPanel.tsx`, and remediation darkened only the three status tokens and never touched `--home-ink-muted`, which still measures exactly 4.25:1. The audit also found a contrast failure the layout pass introduced, where "Your pick is live" renders signal on a signal wash at 3.87:1. Audit report at `.impeccable/audit-2026-08-07-fantasy-football.md`, scoring 17/20 with two P1 open.

As of 2026-11-02 that snapshot, that report, and every other critique snapshot and audit report this brief cites are out of the tree. `c6ee4f4ed` untracked `.impeccable/critique/` and `.impeccable/audit-*.md` on 2026-10-02 and `.gitignore` keeps them out, so read them from git history, for example with `git show c6ee4f4ed^:<path>`.

All six passes have landed. `audit` and `layout` are on the two branches described below. `adapt`, `harden`, `clarify`, and `polish` are all on `refine/fantasy-draft-tracker-hierarchy`, in commits `7eea9d3d`, `479fa3c6`, `0625a088`, and `d1448e36`. Typecheck is clean and the full Jest suite passes at 1747 tests, 83 of them across `src/app/fantasy-football`, `src/components/fantasy`, and `src/lib/__tests__/fantasyTeamValue.test.ts`.

Theming remains clean across the group. Zero hardcoded hex, zero legacy `--surface-*` or `--color-*` tokens, zero `transition-all`, zero `color-mix` toward literal white or black, zero arbitrary `text-[Npx]`, radii at 8px and below on plates, and all four Framer Motion consumers call `useReducedMotion`.

Correcting an earlier claim in this brief. Touch targets were recorded as verified at `min-h-[48px]`, which was true of the routes that audit measured and false on the draft board, where three row action buttons rendered 36x36. That is fixed now, but the lesson stands, so do not generalize a target sweep from one route to the whole group.

## Two branches, unpushed and unmerged as of 2026-08-07

Both were cut independently from main, so neither contains the other's work. The token change is not present when viewing the tracker branch.

`fix/skip-link-and-status-contrast` carries two site-wide fixes. The skip link was keyboard-reachable and never painted, because an unlayered `.sr-only` in `globals.css` outranked Tailwind's layered `focus:not-sr-only`. Moving it into `@layer utilities` fixed size and overflow, and the second half was that Tailwind v4 resets `clip-path` and never touches the legacy `clip`, so the rule had to switch properties too. Light-mode `--home-positive`, `--home-warning`, and `--home-negative` were darkened until each clears 4.5:1 on paper, paper-alt, and both tinted surfaces. Best ball contrast went from 42 failures to zero.

`refine/fantasy-draft-tracker-hierarchy` now carries five of the six passes. The layout P0 came first, measured at 390px with a draft running, where the first "Log pick" moved from y=2274 to y=1022, the board heading from y=1645 to y=385, the mobile Draft Outlook from y=777 to y=7193, and undersized touch targets from 56 to 6. Undo and Redo now sit in a fixed bottom bar on phones, where Undo had been 9,549px down. The clock takes the signal accent from 15 seconds out rather than only after expiry. "Your pick is live" became `role="status"` with `aria-live="polite"` and lost the pill shape that made it look like a button.

As of 2026-11-02 the redraft room has no bottom bar. Undo and Redo sit in its scorebug, which stays pinned at the top at every width, and "Your pick is live" is the heading of the pick recommendations strip. The room's announcements go through one `role="status"` line under the header, which has stayed mounted from setup through the recap since 2026-10-13 (`c48e249dd`).

`adapt` (`7eea9d3d`) finished the mobile pass. The rankings-board compare toggle went from 62 in the DOM and 2 visible to 63 and 63, each 44x44. The compare tray collapses to a single pill, which takes the fixed band from 136px to 56px at 390px without touching the pinned ids. The position filter row wraps at every width instead of scrolling with a suppressed scrollbar, so both rows report 0px hidden. Undersized tap targets on the tracker went from 5 to 0.

As of 2026-11-02 the position switch scrolls sideways again on a phone, with its scrollbar hidden and its row running off the right edge, because its buttons do not fit at 44px, and it brings the checked position into view when the value changes. The 2026-10-13 kit chose that on purpose (`c24bf5dcc`, with the reason in comments in `PositionFilterBar.tsx` and `fantasy.css`), so it is not a regression of the wrap above. The rankings board shows a native select in its place below 768px.

`harden` (`479fa3c6`) fixed the compare modal. The winning cell carries a checked "Best" token at 12.64:1 in light and 11.82:1 in dark, with the tint only reinforcing it. The grid became a real table with a caption, `th scope="col"` on the player headers, and `th scope="row"` on the metric labels. `MIN_MEANINGFUL_DELTA` sets a floor per row and a winner has to beat the next best player, which took the critique's own case, Trey McBride against Brock Bowers, from 4 banded rows to 2. Six new tests pin the thresholds.

`clarify` (`0625a088`) fixed the copy. Four em dashes acting as sentence connectors are gone, two visible and two spoken through `aria-label`, and the browser now reports zero on the board and both trackers. The board search placeholder reads "Search TE board" instead of "Search te board". The best ball tracker took its own `h1`, "Track every pick and see what your build still needs." Model vocabulary was replaced with the plain description, so "Modeled room rank" became "Your rank in this room, modeled" and "Slots per judged pick" became the sentence that says what the number counts. Nothing computed changed and the honesty framing, as-of stamps, and separate-simulation disclosure are untouched. The room rank itself now holds until a team has `ROOM_RANK_MIN_PICKS` picks and says so, instead of rendering "3 of 3" and "Ahead of 0%" three picks in. Four is exported from `fantasyTeamValue.ts` and is the same boundary `confidenceFor` already used to stop calling a read early, so the two cannot drift.

As of 2026-11-02 the best ball tracker's `h1` reads "Best Ball Draft Tracker", the tool's name as on the redraft tracker. It changed on 2026-10-10 (`d5e50a239`, PR #581), because the sentence above wrapped to four poster lines on a phone and pushed the slot picker to a third screen.

`polish` (`d1448e36`) closed the rest. The best ball room board's position chip resolves to ink on stone, which retires the last `--home-moss` in the tree and frees the status tokens, measured at 16.47:1 in light and 15.59:1 in dark against a parser sanity-checked at 16.29:1 for ink on paper. Filter state uses `router.replace`, so four position taps leave `history.length` unchanged at 38 and one Back leaves the page. Both tracker shells and the best ball build-panel card carry literal `aria-label` names. The compare tray chip went from `max-w-[8rem]` to `max-w-[12rem]` with the full name on `title`, so "Washington Commanders" renders in full at 148px instead of clipping. The shared drawer takes `compareAvailableBelowSm` and the tracker passes false, which closes the dead end where a phone user could pin players on the tracker into a tray that never appears.

One regression was introduced and caught during that pass. Collapsing the header initially dropped the freshness chips entirely, and the existing client test caught it. Freshness is a credibility feature on this surface, so it is back as a muted line carrying scoring format and source date. Watch for this in any further condensing.

One inversion was introduced deliberately and should be revisited rather than left as a leftover. The running header renders the `h1` at 20.5px against the board `h2` at 30.4px. The document outline is correct and a quiet page title mid-draft is arguably right, but it is a new visual inversion rather than an inherited one.

## `layout` on the shared components and the two boards, 2026-08-07

Run on `audit/fantasy-combined`, two commits, `2055ca12` and `833bd861`. This closes the gap the section below describes. Measured with Playwright at 390, 768, 1024 and 1440 in both themes, on the same already-running dev server.

The spatial thesis it worked to. A player row is one object with three groups in a fixed order, identity, then context, then comparable numbers, with the two row actions as furniture that must never compete with identity for width. Down the page the numbers form columns and the columns are the point. The compare tray is status plus one action rather than a roster editor, so at a width where the names cannot sit on one line the names are what yields. Inside the comparison the metric labels lead, because a value without its label is unreadable, so they are the last thing allowed to leave the viewport. Equivalent rows render at one height, and fixed overlays are sized against the viewport they cover.

Four defects, none of which fails a threshold.

The compare tray was a `max-w-3xl` box centred in the viewport. At 1440 it sat at x=336 in a page whose cards run 32 to 1408, so it aligned with nothing, and its chips wrapped to a second row with 600px of the bar's own width unused. It now wraps in `home-shell home-shell-wide`, which is what both boards and the redraft tracker already use, so its edges land on the board card's left edge and the rail's right edge. Verified at 390 (16 to 374), 768 (24 to 744), 1024 and 1440 (32 to 1408), and on the tracker at 1440. Height 120px to 68px.

At 390 each chip is 44px tall because its remove button is, so three pinned stacked one per row and pushed the minimize button onto a fourth. The bar measured 236px of an 844px viewport, with the board heading and the whole position filter underneath it. Below `sm` it now states a count. 236px to 78px. The names are still in the modal the bar opens and every board row's own compare toggle still removes a player. The brief's earlier "136px to 56px" figure was taken with fewer players pinned, so do not read it as covering the three-pinned case.

The bar is fixed and the page carried no bottom padding, so the last 132px of the page sat under it whenever anything was pinned. A spacer inside `CompareTray` reserves it.

In the rankings row the action pair held a grid column below `md`, costing 100px of a 316px row. That left the name 126px and the descriptor the same 126px, so all 60 rows spent a second line on "CIN, WR1, Avg 1.81". The row's own comment claimed this was already fixed and it was not. Out of flow at the top right, the descriptor gets 226px and one line.

The largest one was the breakpoint itself. The row took its wide inline shape at the `md` viewport breakpoint, but the width it gets is not monotonic in viewport width, because the board card runs the full page at 768 and the list is 670px, and then the rail appears at 1024 and the same list drops to 538px. So the row was widest where the breakpoint said it was narrower. At 1024, 54 of 60 rows rendered 232px tall against 82px on a desktop, with names truncated to "Christian McCaff..." and the position chip and descriptor each on their own line. The row is now a query container at `@2xl`, which is 42rem and is what the inline shape costs. Measured on the overall PPR board, 60 rows: 1024 went from 232px x54 and 209px x6 to 124px x40 and 127px x20, page 10,535px; 768 went from six heights between 82 and 162 with truncated names to 123 and 126, page 11,770px; 1440 unchanged at 82 and 85, page 8,037px; 390 unchanged. Truncated names went from 3 of the first 8 at two widths to zero everywhere. Zero horizontal overflow at all four widths.

The compare table has a 34rem floor, so at 390 it runs 544px inside a 316px box with 228px off screen and the third player entirely out of view. Scrolling to reach him took the row labels with him. The metric column is now sticky at the scroller's left edge, verified through the full 228px scroll in light and dark.

`2055ca12` also declares `adpAvailable` on `CompareTray`. `3ffea108` and `5be12171` both added callers for that prop without ever committing the declaration, so the branch tip did not typecheck on its own. That is worth remembering as a pattern rather than a one-off.

Three things this pass surfaced and deliberately did not act on.

Both board clients carry another session's in-flight work, so editing them would have meant partial staging of somebody else's diff. The rankings board at 390 puts the display controls, meaning density, view, and the "60 of 523 shown" count, between the board heading and the data selectors, so you choose how to look before you choose what to look at, and the count sits about 400px from the rows it counts. On the best ball board below `lg` the "Selected format" aside falls under 12,592px of player rows, so a phone visitor picks a contest at y=600 and reads what that contest is at y=13,563. Both are real and both are a DOM reorder inside a file another session is holding.

The metric values in the row are left-aligned under left-aligned labels, so "6.0" and "11.3" do not line their decimals up in a column you read downward. That is a smaller call than it looks, because right-aligning values under left-aligned labels has its own cost, and it was left for whoever decides the column treatment.

Two things worth knowing for the next run. The Next.js dev-tools portal renders a circular badge at the bottom left that overlaps anything docked there, which looks exactly like a real collision with the compare tray and is not, since it does not exist in a production build. And the detector still returns `[]` here, which the section below already explains; a manual sweep of the same scope found zero `transition-all`, zero hardcoded hex, zero banned tokens, zero arbitrary `text-[Npx]`, and no one-off spacing values, with every bracket value structural (grid templates, transition property lists, touch-target floors, safe-area insets).

## Remaining work, in order

No pass from the 2026-08-07 critique is outstanding. Do not re-run `adapt`, `harden`, `clarify`, or `polish` on these routes without a new reason, because each one has a commit and a measured before and after above. `layout` is now done on the shared components and the boards as well, in the two commits recorded above, so it is no longer the exception this section used to call it.

The paragraphs below record why the gap existed and are kept for the lesson rather than as open work. `layout` ran on the two draft trackers only, never on the two boards and never on the shared components in `src/components/fantasy/`. That gap shipped a real defect. The compare table used the default auto layout, so with three players pinned its columns sized themselves to their own content at 200px, 170px, and 135px, leaving whoever had the shortest name jammed against the table edge with ragged card heights. Fixed in `5be12171`.

Worth knowing why the other passes did not catch it. `audit` measures thresholds, meaning contrast ratios, 44px targets, and overflow booleans, and three columns of different widths pass every one of them. A full audit sweep of that modal came back clean. `harden` had rebuilt the same table and was looking at semantics rather than geometry. `critique` inspected the modal in a browser and wrote a P1 about it that covered only the color-only winner cue and the noise threshold. A proportion defect has no threshold to fail, so only the rendered half of `layout`, meaning the squint test and the grouping and rhythm comparison, reliably catches this class. The 232px rows at 1024 are the same lesson a second time, and they had been shipping through six passes.

What is genuinely still open is smaller and none of it came from a named finding.

The two branches still need merging. `fix/skip-link-and-status-contrast` and `refine/fantasy-draft-tracker-hierarchy` were cut independently from main, so the status-token contrast fix is not present when viewing the tracker branch and the light-mode ADP delta values still fail there. Neither branch is pushed. Whoever merges should re-sweep best ball light-mode contrast afterward, because the 42-failures-to-zero measurement was taken on the other branch.

The heading inversion on the running tracker header is still there, at 20.5px for the `h1` against 30.4px for the board `h2`. It was deliberate and the document outline is correct, but it is a visual inversion someone should decide about rather than inherit.

The shared `getPositionTone` in `src/lib/fantasyUtils.ts` still spends `--c97-accent` on QB, `--c97-positive` on RB, and `--c97-warning` on TE for position identity (renamed from `--home-signal`/`--home-positive`/`--home-warning` in the 2026-09-27 close-out, same tokens otherwise), which is the same category-versus-status confusion `polish` fixed on the best ball room board. It was left alone on purpose, because it backs the row chips, filter pills, drawer, and compare tray across every fantasy route and the critique did not name it. Changing it is a system-wide visual decision, not a cleanup.

As of 2026-11-02 `getPositionTone` no longer exists. The kit removed it on 2026-10-13 (`c48e249dd`, merged in PR #598 on 2026-10-14), and a position now takes its colour from the kit's own `--ffb-qb` to `--ffb-dst` tokens through the `ffb-pos-*` class that `positionClass` returns, kept apart from the status inks `--ffb-good`, `--ffb-bad`, and `--ffb-warn`.

The composition finding from the Design Specificity Verdict is answered as far as it is going to be, and this is a decision rather than an open item. Asked directly on 2026-08-07 whether the landing-page hero ahead of every control was deliberate, Isaac chose to cut it on the trackers only and keep it on the two boards. So the boards opening with a display headline and a pitch paragraph is intended, not a leftover. A search arrival on a board needs the orientation; someone mid-draft does not. Do not re-raise it, and do not remove those heroes.

As of 2026-11-02 later decisions in this brief replace that one. The 2026-08-22 decision put one orienting sentence where the rankings board's pitch had been, and the 2026-10-12 frame removal took the hero sheet off and marked it not to be restored, so both boards open with the kit's page head from `FantasyRouteHeader`, which is the title, one orienting sentence, and the freshness line, with best ball's contest switch in a row under them.

Four things the critique raised that nobody has picked up. There are still zero keyboard shortcuts on a clock-driven surface, no `Cmd+Z` despite the full undo stack in `useDraftState`, no next or previous in the player drawer, and nothing sticky on the board, so pick number, team on the clock, and timer all leave the screen the moment you scroll. Those are the Flexibility and Recognition heuristics, scored 2 and 3, and they are product work rather than remediation.

As of 2026-11-02 part of that list is built, and so are items the later "still open" lists below carry forward. Since 2026-09-01 (`57736ec9a`) the redraft tracker undoes the last pick when U is pressed outside a form field, the setup screen, or the open drawer, and "/" focuses its board search, where the arrow keys move a highlight through the results, Enter logs the highlighted player, and Escape clears it. The same commit gave both trackers' player drawers a "Log this pick" button, so the drawer no longer dead-ends, and let the best ball tracker undo back to any of its recent picks, which both rooms now do from the last-picks strip (`DraftLastPicks`). Both rooms pin their scorebug with the pick, the round, the team on the clock, and the user's next turn, plus the redraft tracker's clock when a pick timer is set, and every drawer keeps its head, Close button included, pinned at the top as it scrolls (`.ffb-panel-head`). The rankings board's own drawer has listed the player's board neighborhood, two either side, since the 2026-08-18 rebuild (`5e7025414`), and any of them opens from there. There is still no Cmd+Z, no keyboard shortcut on the two boards or the best ball tracker, and no next or previous in the shared drawer the trackers and the best ball board open.

On 2026-12-24 the U key and the "/" key came out of the redraft tracker, because voice input or a brushed key can set off a single key and there was no way to turn them off (finding 28 of the December 23, 2026 site audit). Undo pick is a button in the scorebug and the search is a field on the page. The arrow keys, Enter, and Escape still work inside the search.

## Update, 2026-08-12

The two branches from the section above are both merged. `fix/skip-link-and-status-contrast` landed as `0585de35`, and the five `refine/fantasy-draft-tracker-hierarchy` passes landed under rebased SHAs (`b4a1275c`, `0a028880`, `9a217ed7`, plus `b6fa6e77` and `b96ea02c`), so main now carries all six passes and the local branch refs are gone. Read the branch section as history.

A dual-agent critique re-ran today against main. It scored 31/40, up from 25, with zero P0 and two P1. Snapshot at `.impeccable/critique/2026-08-12T14-59-45Z__route-fantasy-football.md`. The mechanical evidence on main in both themes measured zero AA contrast failures on all four routes (gate verified 16.29:1 light, 15.28:1 dark), zero horizontal overflow at 390, 15 of 15 visible focus indicators including a painting skip link, and clean landmarks. The one remaining sub-44px target is the site footer's "Now" link at 34.8px wide, which is shared shell code rather than fantasy code. The in-page detector cannot inject here at all now for a newly verified reason, the app's CSP blocks the live server's script-src and connect-src, so computed-value sweeps stay the only honest instrument.

The two P1s are both on the best ball room. `best-ball-draft-board.tsx:160` spends signal orange on full rank-provenance sentences down the list, and the best ball tracker never adopted the 2026-08-07 running-header split, keeping its full pitch and no sticky live state mid-room. The P2s are the details/summary disclosure with no visual affordance on the recommendation cards and the deferred 390px control-order item on the rankings board, whose file is no longer held by another session. The keyboard gap stays open and product-shaped.

Separately today, an engine audit fixed a cross-scale compare bug in the shared lookup. Position-only players (absent from the overall board) used to resolve into compare and queue surfaces with position-scale rankEcr, tier, and expert ranges, which could mark the wrong player Best against overall-scale ranks. `getCrossBoardFantasyPlayers` in `src/lib/fantasy.ts` now strips those fields for position-only players, both clients build their lookups from it, and a test in `src/lib/__tests__/fantasy.test.ts` pins it, so a compare row showing "--" for a deep position-only player is correct behavior, not missing data.

## Four passes landed, 2026-08-12

The critique's two P1s and two P2s are fixed in the working tree, verified in one batched Playwright round at 1440 and 390 plus the full fantasy Jest suites (106 tests) and typecheck.

The quieter pass took signal orange back from the best ball room board. The rank-provenance sentences render in muted ink (measured rgb(104,101,90)) behind a single signal dot that marks the adjusted state, and the full sentence rides on `title` past the truncation, which also closes the critique's clipped-text flag. The pick countdown is a decision now, not an open question: it is advisory, nothing fires at zero, so it stays muted while other teams pick (numeral measured at ink-muted with Team 2 on the clock) and takes the accent only in the final 15 seconds of the user's own pick. Do not re-raise the always-on clock as an anxiety finding; quiet-by-default is the recorded answer.

The layout pass ported the running-header contract to the best ball tracker. Setup keeps the display h1 (65.2px measured) and the pitch; an open room collapses to a compact h1 (34px) with the freshness date kept in the muted line, a live bar sticks at top 73px reading round, pick, and who is on the clock (verified still at y=73 after a 2,500px scroll), and the phone's fixed bottom bar now pairs Undo (93x52) with My build (257x52). The room-open signal reaches the page shell through an `onRoomOpenChange` prop from `BestBallDraftRoom`. The mobile bottom-bar Undo is named "Undo", deliberately distinct from the two "Undo last pick" buttons so none shadows the others in tests or screen readers.

As of 2026-11-02 the room has one "Undo last pick" button, in its scorebug, since the 2026-10-13 rebuild (`60c672565`), and the bottom bar's button, which shows below 1200px, is still named "Undo".

The adapt pass reordered the rankings board so DOM order equals visual order at every width: heading, then position, scoring, and search, then density and view with the result count beside them, measured at 390 with the count 36px above the list it describes (previously ~400px away). The sticky heading bar now holds only the h2 at all sizes.

The polish pass gave "Why this player" an explicit chevron that rotates on open (the flex summary strips the native marker), on all three recommendation cards. The critique's "duplicated model explainer" observation did not verify at source level: the recommendations header sentence and the Draft Outlook paragraph are different copy explaining two different scores, both protected honesty framing, and both stay.

Still open from the critique, deliberately unpicked: the keyboard layer (shape-level product work), the site footer's 34.8px "Now" link (shared shell, not fantasy code), the green-encodes-disagreement range bars and NEED chip tint, and the below-sm h1/h2 inversion decision.

## Update, 2026-08-22

The rankings board was rebuilt 2026-08-18 (`5e702541`) into a tier-first design, numbered tier plates, avg-rank cliff separators whose spacing scales with the drop, a windowed 40-row list with an explicit Load more, and a board-owned player drawer that gained a prior-season PPG panel (`6e96eaef`) and metric tooltips (`2a5b031c`). The list/tiers views, density toggle, compare tray, and legend are gone from this page, so the board-specific paragraphs above this section describe the old board and read as history.

A dual-agent critique re-ran today on the rebuilt rankings board alone, not the four-route group the 08-07 and 08-12 runs scored. It came in at 31/40 with zero P0 and four P1. Snapshot at `.impeccable/critique/2026-08-22T00-36-03Z__route-fantasy-football.md`. Mechanical state in both themes: zero AA contrast failures (parser sanity gate reproduced 16.29:1 light and 15.28:1 dark; the floor is the 10px cliff label at 4.57:1), zero horizontal overflow at 390/768/1024/1440, zero board-owned targets under 44px (the footer "Now" link at 34.8px remains the one shared-shell exception), 22 of 22 visible focus indicators with a painting skip link, drawer dialog trap, Esc, and focus restore verified, no entrance motion (the board client no longer imports framer-motion), clean console and network across every interaction, queue and note persistence verified through a reload, and a clean URL contract (replaceState filters, one Back leaves the page, legacy `?view=` still lands and is preserved).

`detect.mjs` fired on this surface for the first time, one finding, `design-system-font-size` on the board h1 at `fantasy-football-client.tsx:1206`, because the clamp endpoints are literal rem values in an inline style. The blindness calibration above otherwise stands unchanged, as does the CSP block on overlay injection.

The four P1s. The row's `absolute inset-0` overlay button (`:1104`) makes the whole row-level title layer dead and blocks text selection, and the sweep found all 249 board titles on non-focusable spans with no `aria-describedby`, the six header hover triggers inside the `aria-hidden` label row. At 768px, 18 of the first 60 rows render the player-name span at 0px width (every chip-bearing row) and 58 truncate, so the row keeps everything except identity. The only column-label row is `hidden md:flex` and non-sticky, so labels vanish mid-scroll on desktop and never exist on phones. The filter bar is `md:sticky` only, so phones lose position, scoring, and search the moment they scroll. The P2 is the queue, write-only on the board (drawer round-trip per player) and color-only (orange rank digit, no sr state, no count, no queued view). Next after those: the position boards render an all-dash vs ADP column because `metricColumns` gates on `adpAvailable` rather than `vsAdpMeaningful` (`:1014`), beside an overall-scale ADP next to position-scale Avg. The drawer's "What is…?" buttons are the correct, verified-reachable tooltip pattern to copy for the header and row layers.

Two decisions surfaced rather than made. The rebuild dropped the pitch paragraph the 2026-08-07 hero decision explicitly kept, so the header is headline plus chips now, restore-or-bless was decided 2026-08-22: restore one orienting sentence under the headline (not yet implemented, slated for the polish pass). And body scroll is not locked behind the open drawer.

Another session held in-flight edits across the fantasy tree at critique time (both draft trackers, best ball, mock draft, `DraftValuePanel`, `useFantasySnapshot`, `fantasyUtils.ts`, `update-fantasy.yml`); `fantasy-football-client.tsx` itself was clean. Measurements ran against the dev server, meaning the working tree. Coordinate before any remediation touches those files. That batch landed 2026-08-22 as the baseline commits on `refine/fantasy-design-pass`, and the passes below sit on top of it.

## Remediation passes on the rebuilt board, 2026-08-22

The harden pass closed the critique's P1 #1, the dead row help layer. The row's content div now sits above the `absolute inset-0` overlay button (`relative z-[2]`) with its own click handler that opens the drawer unless text is selected, so every cell `title` fires on hover (measured 30 of 30 reachable across the first five rows, from 0), player names drag-select cleanly (verified selecting "Ja'Marr Chase" without the drawer opening), and a plain click anywhere on the row still opens the drawer. The overlay button stays as the single tab stop with its 2px focus outline, and Enter still opens the drawer. The column-label row lost its `aria-hidden` and its six definition triggers became real buttons through a new opt-in `focusable` mode on `MetricTooltip` (hover plus focus, `aria-describedby`, Escape to dismiss, an expanded invisible hit area); the default children mode is unchanged for the investments call sites. Keyboard and touch users reach metric definitions through the header buttons and the drawer's "What is…?" buttons; row cells keep native titles for pointer hover plus the existing per-cell sr-only labels.

The adapt pass closed P1 #2 and P1 #4. The player name took a `min-w-[7rem]` floor, the identity line wraps instead of clipping, and the expert spread bar yields below `lg`, measured on the first 60 PPR rows at 768 going from 18 zero-width and 58 truncated names to 0 and 1, with 1440 unchanged (0 and 0, bar still 120px) and zero horizontal overflow at 390, 768, and 1440. The controls bar is now sticky at every width (`top-[4.5rem]`), with the full row `hidden md:flex` and a one-line compact variant below md: a native position `<select>`, the scoring toggle with short labels (`PPR / Half / Std`, full names kept as `aria-label`), and a search icon that expands to a full-line input with autofocus and an explicit "Clear search" X that clears only the query. Measured at 390 after a 2,500px scroll the bar holds at top 72 at 64px tall with the select on screen; the expanded input measures 306px (it was 45px in the first cut before the open state took the whole line); searching "Nacua" filters to Puka Nacua and writes `q=` to the URL; the select drives `position=rb`. The count line ("40 of 520 shown") is desktop-only now, dropped from the compact bar so the scoring toggle stops clipping, and the Value/Reach chips wrap under the name on phones instead of clipping at the plate edge (9 chips, 0 clipped).

The layout pass closed P1 #3. The column-label row moved inside the sticky controls bar at md and up, so the labels ride with the bar and were measured still visible over their columns at 1440 after a 3,000px scroll; the "Expert spread" label hides below lg to match the bar's own breakpoint. Below md every metric value carries its own aria-hidden micro-label (Rng, Avg, ADP, ±ADP) in muted 3xs mono, so a phone row reads "RNG 22–87 AVG 38.7 ADP 56.7 ±ADP +18.7" instead of bare numbers; the cells' fixed right-aligned widths apply only at md and up so the labeled pairs flow naturally when wrapped. The sr-only cell labels stay and the micro-labels are aria-hidden, so screen readers hear each value named once. The label row renders only when the board has rows (`boardReady`), keeping it out of the loading, error, empty, and slice-unavailable states.

The queue rework closed the P2 after a shape round with Isaac on 2026-08-22 (row-edge star, filter-the-current-board queued view, star entry point in the compact bar, all three confirmed). Every row now carries a 44px star toggle at its right edge, hidden at rest for fine pointers (`pointer-fine:opacity-0`, revealed on row hover or focus-within), always visible on touch and always visible once queued, so membership reads as a filled star shape rather than color alone; the negative vertical margin keeps the row height unchanged and the sticky label row carries a matching trailing spacer (measured 1px off the vs-ADP column). The overlay button's accessible name appends "(in your queue)" when queued. A "Queued (n)" chip in the desktop controls row and a star-with-count-badge button in the compact phone bar toggle a queued-only view that filters the current position and scoring slice in place, tier plates intact; n counts queued players on the current board, not the whole stored queue. The view state is deliberately device-local and never written to the URL, because the queue itself is localStorage. An empty queued view says "No queued players on this board." with a "Show all players" button. Verified in the browser at 1440 and 390 (hover reveal 0 to 1 opacity, aria-pressed, chip count, badge, one-row filtered view) and pinned by a Jest test covering queue, filter, unqueue, and the way back.

## Audit of the four changed routes, 2026-08-22

A batched computed-value audit ran on the redraft tracker, best ball board, best ball tracker, and mock draft after the 2026-08-22 baseline landed, both themes (gate reproduced 16.29 light and 15.28 dark), 390 and 1440. Best ball board and best ball tracker came back clean and needed no pass: zero contrast failures, zero overflow, one h1 and one main each; the board's flagged sub-44px anchors are inline source links inside prose sentences (the WCAG 2.5.8 inline exemption), and the tracker's 1x1 inputs are visually hidden radios whose card-sized labels are the real targets. One caution for future sweeps is that a theme saved in `localStorage.theme` wins over `emulateMedia` (`src/lib/theme.ts`), so set or clear it explicitly or every "light" measurement silently reruns dark.

Two routes had real findings, both fixed the same day. The redraft tracker's player-name buttons in `DraftBoard.tsx` measured 20 to 23px tall across 40 rows; they now carry `min-h-touch` with a negative vertical margin so the hit target is 44px while row density is unchanged (re-measured 40 of 40 at 44px; the one remaining sub-44 match is the site header's hidden mobile nav toggle, a false positive). The mock draft repeated the 2026-08-07 signal-on-signal-wash lesson: "You" in the fascia measured 4.09:1 and the "You're up" banner label 4.15:1 in light mode, both signal text on a signal tint. Both (plus the board grid's "You" column header) now use signal mixed 72% toward ink, measured 6.08 and 6.16 in light and 7.29 and 7.39 in dark. The client also rendered its own `main` inside the layout's `#main-content` main on all three of its states, breaking the one-main rule; all three are plain divs now (one main in the DOM). Its two footer tool links took the 44px floor.

## Polish pass, 2026-08-22

The polish pass closed the critique's remaining named items, verified in one browser round at 1440. The restore-or-bless decision landed as one orienting sentence under the board headline ("The board pairs the expert consensus with market ADP, and the tier plates and cliff lines mark where the board actually drops off."), muted, max 62ch. The board h1 sits on the DESIGN.md title ramp now (`clamp(1.55rem, 1.3rem + 1.25vw, 2.1rem)`, measured 33.6px at 1440), retiring the detector's one finding. Position boards stopped rendering the all-dash vs ADP column: the column and row cells gate on `vsAdpMeaningful`, and the ADP column retitles to "ADP (overall)" so the cross-scale pairing is labeled (measured: one "ADP (overall)" label, zero vs-ADP cells on the WR board). Body scroll locks behind the open drawer and restores on close (measured hidden then empty). The drawer's stat grid keeps four cards when ADP shows but no market gap exists, with a dash card explaining why. The empty state's "Clear search" now clears only the query and keeps the position, pinned by test. The FAQ gained three entries covering the board's own vocabulary (tiers and cliffs, Value and Reach, the queue), which also flow into the page's FAQ schema through the shared `FANTASY_FOOTBALL_FAQ` array.

## Full-group loop, 2026-08-23

The first pass to treat all seven fantasy UI surfaces as one job. Four rounds ran: a
mechanical computed-value sweep, a dual-agent critique per surface with adversarial
verification of every P0 and P1, a per-surface remediation pass, and a verification re-sweep.
Two surfaces were newly brought in. `/fantasy-football/weekly` had never been critiqued and
now has its own brief at `.impeccable/surfaces/route-fantasy-football-weekly.md`.
`/fantasy-football/trade-calculator` was critiqued as part of the group for the first time.

`src/app/fantasy-football/best-ball/best-ball-client.tsx` is now a related target on this
brief. It was missing, so a run naming that file did not resolve this brief at all.

### The instrument, and the two ways it was blind

Round one measured every surface in its default state only, in both themes at 390, 768, 1024
and 1440, with the parser gate reproducing 16.29:1 light and 15.28:1 dark. That sweep came
back almost entirely clean, and it was wrong twice, both times for the same reason, which is
that a state it never entered cannot be measured.

Driving the trackers into a running draft found two AA contrast failures on the redraft
tracker that the default sweep could not see, at 4.09:1 on the fascia "You" and 4.15:1 on the
"Your pick is live" label. Those are the same two numbers the mock draft measured on
2026-08-22, so this is the signal-on-signal-wash lesson landing for the third time in this
group, fixed on one route and missed on its sibling. The running states also held five to
seven unnamed `section` landmarks on the redraft tracker and four on the mock draft, none of
which exist in the setup state.

Opening the best ball room found four `text-2xl` section headings rendering at exactly the
collapsed h1's 34px. The first attempt to drive that room failed silently and reported no
sticky bar, which would have been a false finding against a brief that correctly claims one;
the room's slot radios are visually hidden inside card-sized labels, so the label is what a
driver has to click. Anything measured on a surface that did not actually reach the state it
was supposed to be in should be thrown away rather than reported.

The recommendation score badge on the best ball tracker was a third instance. The mechanical
sweep reported zero contrast failures there, and the finding was real: those cards only
render on the user's own pick, which no driver reached. Computing it from the token values
gives 4.32:1 for `--home-signal` on the top card's `color-mix(signal-soft 38%, paper)` wash.

### What the type scale was actually doing

`--text-2xl` is a fluid clamp topping out at 2.125rem, which is 34px, and the DESIGN.md title
ramp the board h1s sit on tops out at 2.1rem, which is 33.6px. So every `text-2xl` section
heading under a compact h1 rendered at or just above its own parent's size. This was live on
the rankings board, the best ball board, and the best ball tracker's open room, and the
document nesting was announced to a screen reader while being invisible on the page. The
step that works is `text-xl`, which clamps to 1.625rem, and the mock draft already used it.
Both boards now read 33.6 to 26 to 22.

### Findings and their verdicts

Twenty P0 and P1 findings went through two independent refuters each, with a finding killed
only when both refuted it. Fifteen survived and five were refuted. The refuted five, which
should not be raised again: "Clear search also throws away the position filter" on the
redraft tracker, "both disclosures in the evaluation rail have no expand affordance" and
"the freshness row reports stale sources during the initial load" on the trade calculator,
and "the board toggle changes nothing in the panel beneath it" and "the scoring toggle is
inert on the quarterback board" on the weekly board.

### Two false positives worth not re-deriving

The rankings board's six "What is…?" column-header triggers measure a 16px-tall box, which
reads as a target-size failure to any sweep that trusts `getBoundingClientRect`. Hit-testing
with `elementFromPoint` shows the real reachable area is 32 to 81 wide by 40 tall, because
the padding expands it. That clears the 24px WCAG 2.5.8 minimum, and the drawer carries
equivalent controls, so the criterion's equivalent-control exception applies. It is under the
project's own stricter 44px floor and is worth a decision, but it is not an AA failure.

The seven 4for4 and Underdog source-study links on the best ball board measure 13px tall and
are links inside prose sentences carrying 222 to 322 characters of surrounding text, so WCAG
2.5.8's inline exception covers them. A target sweep that keys on the parent's tag name gets
this wrong in both directions: it wrongly exempted three block-display navigation links in
the same page's footer that genuinely were too small, and wrongly flagged these seven.

### What landed

On the rankings board, tier plates took literal `aria-label`s carrying tier, player count,
rank range and the cliff size above them, since an unnamed `section` is not exposed as a
landmark at all and the tier structure of a tier-first board was invisible to assistive tech.
The FAQ h2 dropped to `text-xl`. The phone search no longer traps the other controls behind a
query, the result count and the route's only live region reach below md, the phone position
select carries the unavailable-slice guard the desktop pills already had, the drawer stat
cards became focusable definition triggers instead of `title` on a div, and the ADP column
header width was matched to its row cell so the labels sit over their own columns.

On the redraft tracker, the fascia and live-banner contrast took the 72%-toward-ink mix, the
footer link took the 44px floor, `DraftBoard`'s tier plates took the same `aria-label`
treatment as the rankings board, the running state gained the sr-only h2 that closes the
h1-to-h3 skip, the ADP and vs-ADP columns gained labels below md, the board controls became
sticky, and starting a draft over a parked room now asks first.

On the best ball board, the h1 moved onto the DESIGN.md title ramp, two section h2s dropped
to `text-xl`, three footer tool links took the 44px floor, the row content moved above its
own overlay button so per-cell explanations fire and names stay selectable, search stopped
fighting the URL on every keystroke, the numeric columns gained micro-labels below md, the
controls became sticky at every width, and signal came off a static eyebrow and four ordinals.

On the best ball tracker, the recommendation badge contrast took the 72% mix, four open-room
h2s dropped to `text-xl`, the live bar moved onto the shared `top-[4.5rem]` idiom instead of
a hardcoded 73px, the room stopped stating the same four numbers three times, recommendation
cards stopped rendering the components that scored zero, board rows gained sr-only labels for
ADP and bye, and the restore notice stopped promising a backup with no way to open it.

The mock draft gained a live region and stable focus across the draft loop, a differentiated
and explained "Sim to end", a pause alert that names its real cause, a reason on the disabled
"Run it back", and accessible names on its four running-state `section` landmarks. The trade
calculator's h1 stopped naming the tool as the thing being built, its table rules moved off
`currentColor`, its idle coverage chip stopped borrowing the warning tone, its "Confirm
clear" now disarms, its combobox announces its no-results state, and its warnings panel
stopped silently truncating the model's own limits at six.

### Verified after

Both sweeps re-run. All seven surfaces in both themes at four widths: zero AA contrast
failures, zero horizontal overflow, exactly one `main` and one `h1` each, and zero unnamed
`section` landmarks anywhere, down from five on the rankings board. All three running states:
zero contrast failures, zero overflow, zero sub-44px targets, zero unnamed sections, and
descending heading ramps. Typecheck clean. Jest at 264 of 265, the one failure being the
date-dependent "shows prior-season ADP only as a dated reference", which was confirmed to
fail identically on clean main and is not from this loop.

### A real timezone bug, found by the one failing unit test

The repo's single failing Jest test, "shows prior-season ADP only as a dated reference", was
assumed at the start of this loop to be stale and date-dependent, and stashing to clean main
confirmed it failed there too. It was not stale. It asserts that a source dated
2026-09-01 renders as "Sep 1, 2026", and the board rendered "Aug 31, 2026".

`formatStamp` in `fantasy-football-client.tsx` built an `Intl.DateTimeFormat` with no
`timeZone`, so a bare date derived from a UTC instant was formatted in the runtime's local
zone. A midnight-UTC stamp therefore reads a day early for every visitor west of UTC, which
is most of the Americas. The function already compared years in UTC on the line above, so UTC
was the intent, and both best ball surfaces already passed `timeZone: "UTC"` for the same
kind of date-only stamp. The rankings board was the lone outlier. These stamps are freshness
disclosure, so a date that is silently wrong by a day is an honesty problem rather than a
cosmetic one.

With that fixed the assertion passed and the test advanced to its next line, which was a
`getByTitle` looking for an explanation the `harden` pass had deliberately moved off a `title`
attribute and onto MetricTooltip's focusable trigger. That assertion now proves something
stronger, which is that the explanation is a real control named "What is Prior-season ADP?"
and that focusing it surfaces the definition. The full Jest suite is 2134 of 2134 with that
change, the first time it has been entirely green in this tree.

### The e2e suite was already red

Playwright could not run at all at first, because the installed package is a version ahead of
the downloaded browsers and every spec failed with a missing executable, which is
indistinguishable from a broken suite if read carelessly. After installing the matching
build, `e2e/fantasy-football.spec.ts` came back 6 failed and 15 passed, and stashing the
whole working tree reproduced exactly 6 failed and 15 passed on clean main, so those six
predate this loop. One extra failure did belong to this loop: the best ball distill pass
retired a stat tile reading exactly "2 of 216", and the surviving sticky bar reads
"Pick 2 of 216", so three assertions were updated to match the copy that intentionally
changed.

The six pre-existing failures have three causes. Three drawer tests click the row's overlay
button, which the 2026-08-22 harden pass deliberately placed under the row content, so
Playwright's actionability check refuses even though a real click opens the drawer. One
search test trips strict mode because `getByLabel("Search the current rankings board")`
matches both the desktop input and the phone button, exactly one of which is visible at any
width, so it is a locator problem and not an accessibility defect. Two draft tracker tests
still name UI the 2026-08-22 rebuild removed, including "Start draft assistant", a "Manual
draft tracking that actually stays usable." heading, and a "Reset draft" and "Keep draft"
pair.

All six were repaired in the spec only, with nothing under `src/` bent to satisfy a stale
test, and the spec now runs 21 of 21 and holds under `--repeat-each=3`. The rows are opened
through the list item, which is where a real click lands, while still being identified by the
overlay button's accessible name. The search locator is disambiguated by role plus visibility
rather than by matching the hidden half of a pair. The draft tracker tests were remapped onto
the current UI, so "Start draft", the "One screen, then draft." setup heading, the
`Draft assistant · Live · Pick #1` header kicker, per-row `Log <player>` buttons scoped to the
Draft board region, the fascia counter and the undo tape in place of the retired
"N of M picks logged" string, and the non-destructive "New room" / "Start draft" /
"Back to room" flow in place of the old reset trio.

As of 2026-11-02 the `Draft assistant · Live · Pick #1` kicker is gone. It came off in the
2026-10-13 rebuild (`d7670cb22`), which states the live pick in the scorebug's Pick cell, and
the spec reads it there (`2ccc1ece0`). The other strings in that list still render, with the
fascia counter now the scorebug's Pick cell and the undo tape now the last-picks strip.

One caution for anyone running the full matrix. Under `E2E_FULL_MATRIX=1` the search test will
still fail on the mobile projects, because at phone widths the visible control is the search
button and the compact input only mounts once it is pressed, and `aria-label="Clear search"`
is carried by both the compact clear button and the empty-state button. That path was failing
before this loop too and fixing it means branching on `isMobile` the way the sticky-controls
test already does.

### Still open, deliberately

The shared Contact CTA renders an h2 at 44px at the foot of every page, which is larger than
the compact 33.6px h1 on four of these surfaces. It is shared shell code, so it was left
alone, but the inversion is real and someone should decide about it rather than inherit it.
The footer "Now" link at 34.8px is the same category.

Two findings on the redraft tracker could only be fixed inside `src/components/fantasy/`,
which was held out of the parallel remediation to avoid two agents writing the same file.
The dead Compare control is now closed. Only `best-ball-client.tsx` ever mounts a
`CompareTray`, so on the redraft tracker the drawer's Compare button toggled to "Comparing"
and pinned players into a tray that never appeared at any width. `PlayerDetailDrawer` had a
`compareAvailableBelowSm` prop whose comment already named that hazard, but it only hid the
button below `sm`, so above `sm` the control stayed dead. The prop is now `compareAvailable`,
it defaults true, and a surface with no tray does not render the button at all. Best ball is
unchanged. What is still open there is that the drawer dead-ends, since there is no way to
log the pick from it, and putting a pick action into a drawer shared by two surfaces with
different pick semantics is product work rather than remediation.

Random-access undo on the best ball tracker, and search and a position filter on the weekly
board, are product work rather than remediation and were deferred on purpose. The keyboard
layer named in the 2026-08-12 critique is still open and still product-shaped.

## Full-group loop, 2026-09-11

The second pass to treat the fantasy surfaces as one job, and the first to see them in
season. Eight surfaces this time, because the waiver list split onto its own route on
2026-09-09 (commit `11ec4dd`) and now has a brief at `route-fantasy-football-waivers.md`.
Four rounds ran as before: a computed-value sweep, a dual-agent critique per surface with
two independent refuters on every P0 and P1, a per-surface remediation round, and a
verification re-sweep. The impeccable plugin itself was not installed in the session that ran
this, so the loop was reproduced by hand with the same instrument, the same critique format,
and the same verification rule, and the eight critique snapshots under `.impeccable/critique/`
carry the `2026-09-11T` prefix.

### What had changed since 2026-08-23

Two things, and no critique had seen either. The NFL season opened Wednesday 2026-09-09, so
`getNflRegularSeasonWeek` returns 1, every draft board renders `SeasonalScopeNote`, the weekly
snapshot exists for the first time (season 2026, week 1, generated 2026-09-10), and the trade
calculator is in the state its note described as declining verdicts. And the same day the site
header took a "/" shortcut for site search. The pass measured what those two facts did to
eight surfaces that had all been verified clean in August.

### The instrument

Same sweep as August, rebuilt from the recorded lessons: theme through the `theme`
localStorage key, a contrast parser that reads `color(srgb …)` and asserts ink on paper at
16.29:1 light and 15.28:1 dark before reporting, hit-tested target sizes with the inline-prose
exemption, and a driver per state that asserts a landmark before measuring. Two new lessons.
`html` sets `scroll-behavior: smooth`, so anything that scrolls and measures in the same tick
is measuring mid-animation; set it to `auto` first, or a 16x16 radio with a 324x44 label reads
as a target failure. And a state driver that keys on markup a remediation intentionally
changes will report a timeout that looks like a regression; the "#2 / 180" fascia counter
became "#2/180" on phones and the weekly scroll box was retired, and both drivers had to
follow. Playwright 1.62.1 wanted chromium 1234 and the container had 1194, which reads as a
missing executable; `executablePath: /opt/pw-browsers/chromium` is the answer, not a download.

Round one came back almost entirely clean, which is the August result holding: one AA failure
(the redraft board's VORP value in signal on the hover wash at 4.41:1), one fantasy-owned
heading inversion, the recorded target-size decisions, and nothing else across 176 cells. As
in August, the threshold sweep could not see what the season had done to the copy, and every
P0 this loop found was a sentence or a number contradicting another one.

### Scores before, and the verdicts

Rankings 30, best ball board 24, best ball tracker 29, redraft tracker 29, mock draft 27,
trade calculator 30, weekly 29, waivers 30, all out of 40. Three P0 and 27 P1 went to two
refuters each, and 30 of 30 were upheld, with the refuters correcting numbers and fixes on
nine of them but killing none. That is a worse ratio than August's 15 of 20, and the reason
is the season: most of these were things that were true on 2026-08-23 and stopped being true
on 2026-09-09.

### The P0 that was data

The best ball board and tracker independently found the same thing. FantasyPros' best ball
board thinned to four experts in late August and the expert floor in `bestBallSource.ts` was
lowered from five to four to follow it, and on the four-expert board FantasyPros' own
`rank_ecr` sits outside the row's own `[rank_min, rank_max]` for about 120 of 350 players.
Every divergent average is a multiple of one third, so three of four experts ranked those
players and the fourth omitted them, and FantasyPros' rank-point consensus sorts the omissions
behind the 53 players all four ranked. Gibbs carried ECR 54 with an expert range of 1 to 2,
tier 7, RB19, and the site copied it verbatim (`fantasyProsPublicSource.ts:699`) and rendered
nine Round 1 reaches at minus 53, a drawer reading "Tier 7, RB 19, Reach −53" beside "best 1,
avg 1.3, worst 2", and recommendation cards at pick 1 that omitted the ADP-1 and ADP-2
players. The builder's only gate was a count. The redraft boards from the same parser were
consistent, and the last clean best ball build was 12aa353 (seven experts, 2026-09-01).

The remediation is a provider self-consistency gate, not a market comparison, because this
brief's "never a locally computed adjustment" decision bars anything that reorders. The builder
asserts, on the top 150 by expert average, that no more than five rows sit more than ten
outside their own band, failing through the existing fail-soft path; the CI verify step mirrors
the count and turns age failures into warnings once the season has opened, since a frozen
in-season board is the honest steady state; the reader gate pauses the cards and Draft Outlook
with a dated sentence and stamps `consensusWithheld` on each divergent row; and both UIs
withhold value, reach, tier, position rank and the "ECR is N" clause on those rows while
keeping best, avg and worst. The committed snapshot is restored to the seven-expert consensus
of 2026-09-01 with the 2026-09-10 ADP, bye, schedule and Week 17 layers overlaid by player id,
so Gibbs reads ADP 1, consensus 1, Even. The restored consensus reads Stale under the four-day
gate and the tracker's cards pause on that sentence today, which is correct for a market that
closed at kickoff, and nothing prints `rankAverage` under the ECR label.

### The P0 that was a promise

The trade calculator's note said it declines a verdict once the season opens, and it did not,
because the engine's gate is the four-day ADP age and the feed was still sampling real drafts
daily. The note and the model doc were wrong, not the engine, and the fix is recorded in
`route-fantasy-football-trade-calculator.md`, with one engine addition that caps coverage at
`limited` from Week 1 so a clear edge cannot appear in season.

### What landed on the four surfaces this brief owns

On the rankings board, the board-owned drawer now carries VORP mode, so in VORP view the
kicker, a VORP stat card, the neighborhood and the verdict label speak the sort the row uses
instead of consensus ranks (it had read "R57 overall, Tier 5" with a neighborhood of 39, 45,
57, 41, 9 for VORP row 19). Below `md` a compact ranking select replaces the toggle plus
league-size pair and shares a row with the count line, which stays visible as the phone's only
live region, and the six-chip tools nav leaves the header since the footer nav already lists
it; the pinned chrome at 390 went from 225px to 188px and the first row from y=873 to y=677.
The queued rank digit and the VORP value take the 72% signal-toward-ink mix, which moves the
hover and keyboard-highlight ratios from 4.41:1 to 6.54:1 in light and lifts the resting 4.61
to 6.84, and the VORP value reads in ink on the consensus board so its colour tracks the sort.
The drawer's player-name h2 dropped to `text-xl` under the 33.6px h1. The "What I use it for"
h2 at 34px is the shared `ProjectBuildNote`, left alone and recorded.

On the best ball board, beyond the data gate above, the drawer chip and compare modal had
labelled the ADP-ordered board rank as "Consensus rank" and awarded Best on it (rendered "1
Best, 2, 3" while the ECR column read 54, 55, 1). A `publishedRankLabel` prop now travels with
the value; the best ball board passes "Board rank" and the modal adds a separate consensus row
from the published ECR, and redraft callers keep their defaults. The column-label row rides
inside the sticky bar at `md` and up, gated on `boardReady`, where it had been at −1,741 after
a 2,500px scroll. The "Scoring rules" pill wraps at 390 instead of clipping 11px behind the
card edge. And the seven source-study links, recorded in August as inline prose under the
2.5.8 exemption, are standalone 13 to 18px anchors after a paragraph, so the exemption was
recorded on a false premise and they now carry the 44px floor.

On the redraft tracker, the site header's new "/" shortcut opened the site search over the
board's documented "/" board search, because the header listener on `window` never checked
`defaultPrevented`; it does now, one line, the only shared-shell edit in the loop. Logging a
pick from the keyboard or from the drawer's Log this pick left focus on body; a post-commit
effect moves it to the fascia's on-the-clock tile when nothing else claimed it. "Why these
picks" mounted a second card set under the strip, five Log buttons for three players; the
disclosure now swaps each card's sub for its reasoning and appends only what the strip did not
show. Below `sm` the fascia is three fixed columns with compact copy and no Pool tile, 192px to
148px at 390 with no clipped values, which is step one of the verifier's sequence; the one-row
phone fascia that would take it near 12% pinned is still open. Positive VORP values on the
board and the Index value on the decision panel render in ink (both verifiers preferred ink to
the mix), taking 4.01 to 4.41 on the washes to 14.3 and up. The h1 sits on the title ramp and
the season note is inside the shell.

On the best ball tracker, opening the room and logging a pick moved neither viewport nor
focus. The setup click now batches the header collapse with the open, scrolls the status card
under the live bar and focuses the on-the-clock heading; a pick from a board row moves focus
to the row that took its place, and a pick from a card or the drawer returns it to the
heading, a deliberate split from the verifiers' "always the heading" because the board is
where all 216 picks get logged and sending focus 1,000px up each time is worse than the
Chromium starting-point behaviour it replaces. The board's search, pills and column labels pin
under the live bar at every width, with the live bar's height measured rather than hardcoded,
and the phone search collapses to an icon. The 503-character scoring explainer renders full
width under its heading and only on the user's own pick, 334px with zero cards to 174px at
1440. The published field economics print their as-of date (2026-08-09), tone net EV by sign,
and take the contest name from the preset. Setup states the room shape once.

The mock draft, trade calculator, weekly and waivers passes are in their own briefs.

### Verified after

176 cells, both themes, four widths, every driven state: zero AA contrast failures, zero
horizontal overflow, one `main` and one `h1` each, zero unnamed `section` landmarks, 90 of 90
focus rings at 1440. Twenty-nine cells still carry a flag, all of them recorded: the rankings
board's "What is…?" triggers (16px by rect, 32 to 81 by 40 by hit-test), the trade
calculator's label-backed radios, and the shared build note's h2. Typecheck clean, lint clean.
Jest across the fantasy tree, hooks, lib and scripts: 1,528 tests, with three that failed under
the parallel sweep's load and pass alone (the retirement hook's two five-second timeouts and
the best ball tracker client suite), plus one real failure, the sitemap consistency test, which
pins `lastmod` to the best ball snapshot's build stamp and needed the sitemap regenerated for
the restored file. `e2e/fantasy-football.spec.ts`, the trade calculator spec and the
accessibility spec ran 29 of 29 against the dev server with no spec edited, which is worth
noting because the August loop had to repair six of those tests.

### Still open, deliberately

The keyboard layer, the drawer's shared pick semantics, random-access undo, and the shared
shell items (footer "Now" link, Contact CTA h2, the build note's h2) are unchanged from August.
New this loop and product-shaped: the one-row phone fascia on the redraft tracker, the
twenty-row cap on the waiver list, definitions for "Expert range" and "Rostered" on the weekly
board, the redraft tracker's "−0.0 pts" reading, the drawer's unlabelled Movement line, and
`getFantasyAdpFreshness` hiding the mock draft's ADP columns on the same four-day rule the
note now explains. The context note that freshness bands widen on 2026-10-01 was wrong; the
code holds the four-day band through December, and the copy across the group now says so.

### Re-score after remediation, 2026-09-11

Isaac asked for the scores after, which the section above did not have, so every surface was
re-scored with the same dual-agent method against merged main. The re-score snapshots carry
the `2026-09-11T18` prefix under `.impeccable/critique/`, each with a Before column per
heuristic and a "What closed" section that re-measured every P0 and P1 from the morning.

Rankings 30 to 34, best ball board 24 to 31, best ball tracker 29 to 36, redraft tracker 29 to
36, mock draft 27 to 32, trade calculator 30 to 36, weekly 29 to 36, waivers 30 to 33, all out
of 40, which takes the group from 228 to 274 of 320. Every one of the thirty P0 and P1
findings measured closed, with the redraft phone fascia and the rankings phone chrome closed
as far as the morning's fix went (two rows rather than one) and their remainders filed as P2.

Three P1s were new. Two were introduced by the fixes, which is the lesson worth keeping.
Restoring the best ball consensus to the 2026-09-01 board trips the four-day freshness gate,
and both best ball surfaces then described a deliberately frozen board with the preseason
words: the board's status card warned that sources were "older than the normal refresh
window" directly under the note that says the board is frozen on purpose, and the tracker
said "the required ranking source is stale" and "It will return after the published sources
refresh" three times in one viewport, a promise the builder's own fallback and the mock
draft's rewrite no longer make. A clarify pass fixed the words and left the gate alone: once
the season is open the reader gate names the frozen board with its date and that the market
closed at kickoff, the board card prints the dated consensus and ADP readings once, the
tracker's header alert carries the one full statement and its rail and phone sheet a short
form, and nothing promises a refresh. Before Week 1 the existing sentences stay. The third
was pre-existing and simply never measured: the mock draft's recap board carried 10px cell
labels on the position washes at 4.16 to 4.41:1 in light, and the morning sweep never drove
the recap. They take a muted-toward-ink mix now, 5.55:1 and up on every wash in both themes,
50 of 50 cells.

The re-score's cheap P2s went in the same follow-up. The mock draft's ADP stamp now reads
the chip's freshness gate so the two agree past the window. The redraft decision strip's
grid floor moved from 240px to 320px so the cards the disclosure appends wrap instead of
squeezing "Omarion Hampton" to 88px at 1440. The weekly and waivers board cards use the
static card helper so the hover lift no longer moves the pinned header row from 73px to
69px, Show all lands focus on the status line instead of body, and the stacked phone lists
carry an explicit list role. And the rankings drawer's stat grid, which the VORP card had
taken to five cards in a two-column grid with a blank 176px cell, now spans its lead card
across both columns on one line when the count is odd, so no cell sits blank at any count
and the phone drawer recovers 21px; the Close button still scrolls out of view at 390,
which stays open as an adapt item.

## Critique, 2026-09-12

A dual-agent critique re-ran on the rankings board alone, the day after the in-season loop
landed, against main at `6d12f70f`. It scored 26/40 with one P0 and three P1. Snapshot at
`.impeccable/critique/2026-09-12T17-35-12Z__route-fantasy-football.md`. The drop from 30 is
one functional defect that no earlier critique entered the state to see, not a regression
from the 09-11 remediation.

The P0 is that "Clear search" in the empty state and the phone search's X both resurrect the
cleared query within about 150ms. The clear handlers write an empty query to the URL in the
same tick as the state reset, the debounced sync effect re-runs because the route query
changed while the debounced value still holds the old text, and it writes the old query back.
Typing the query away works because the debounce owns that path. The debounce landed
2026-08-22 in #398, so the 08-22 and 09-11 critiques and the "clears only the query" test all
ran with it and none caught it, because the test asserts synchronously and never advances past
the 200ms window. Any fix needs a test that does.

Mechanical state, 72 of 72 driven states in both themes at four widths: zero AA failures
(floor still the 10px cliff label at 4.57:1), zero overflow, one main and one h1, zero unnamed
sections, 25 of 25 focus rings, clean console and network, drawer trap and scroll lock and
URL contract all holding. Two new mechanical facts. At 768 the column labels sit 59px left of
their columns and rows wrap to two lines, so the md-only band was never measured by the
08-23 header-to-cell match, which was done at lg. And the `ReactDOM.preload` in `page.tsx`
is discarded on every load because its credentials mode does not match the hook's fetch, so
the serial-path fix the file's comment describes is not in effect.

A correction to the 2026-08-12 note above. The in-page detector is blocked by an enforcing
`content-security-policy` header built in `src/proxy.ts`, not by the report-only header in
`next.config.mjs`, which only logs. The console shows both, and only the proxy's is enforced.
Overlay injection stays impossible here until that header allows the live server's origin,
which it should not.

Still open and product-shaped, unchanged: the keyboard layer, the position tints borrowing the
status hues (now the same finding on a second run), the drawer's tab order and phone geometry,
and the shared-shell heading inversions.

Decided 2026-09-12: the position tints stay as they are. Asked directly whether QB on
signal, RB on positive green and TE on warning amber should move to ink and stone mixes
across the group, Isaac chose to leave them. Do not re-raise the category-versus-status
colour finding on any fantasy route.

## Four passes on the rankings board, 2026-09-12

The critique's P0 and three P1s landed the same day on `fix/fantasy-board-critique-2026-09-12`,
one commit per pass, verified in one batched computed-value round across all 72 states in
both themes at 390, 768, 1024 and 1440 (parser gate 16.29 light, 15.28 dark): zero AA
failures, zero overflow, one main and one h1, zero unnamed sections, zero `transition: all`,
zero plate radii over 10px. Jest on the fantasy tree is 33 of 33, the fantasy e2e spec 23 of
23 with no spec edits, typecheck and lint clean.

The harden pass fixed the search race at its cause. The debounced URL sync effect subscribed
to `routeState.query` as well as the debounced value, so any URL change that landed before the
debounce settled re-ran it with stale text; it now depends on the debounced value alone, which
also stops a Back to a searched URL from having its query stripped. The new test reflects
router writes into the mocked search params on a zero-delay timer and steps the clock in 50ms
increments, re-rendering a fresh element each step; the first draft applied writes
synchronously and passed against the bug, and a second draft re-rendered the same element
object, which React bails out of, so neither reproduced it. Both traps are worth remembering.

The adapt pass took the 390 row from 113px to 97px and the first row from y=709 to y=645. The
queue star is positioned at the row's right edge instead of wrapping, the phone metrics sit in
a three-column grid so ±ADP lands beside ADP, format and source share one header chip, and the
ADP chip drops its provider name below md (the provider is still named in the footer and the
drawer). The row still carries four text lines on a phone (name and chip, team and bye, two
metric lines), because the identity line cannot hold the team beside a 7rem name floor once the
star's column is reserved; a two-line ledger row is the product question the critique asked.

The clarify pass replaced the in-season freshness grade. `frozenInSeason` is `seasonalWeek >= 1`,
and while it holds the header chip reads "Frozen since Sep 10" in the neutral chip tone and the
footer reads "Frozen since Sep 10 · draft consensus kept as a reference · snapshot …" in muted
ink, instead of "Aging" today and "Stale" from Sep 14. The fresh-state footer line now says
"Refreshes daily July through December, weekly in the offseason", which is what the cron does.

As of 2026-11-02 the in-season board prints "Frozen since" and the date once, as a part of the
freshness line under the title, in the neutral tone, and the line under the board reads
"Snapshot" and its date with no refresh cadence. The in-season footer wording above came off on 2026-10-13
(`28d1fd182`), and `fantasy-football-client.test.tsx` pins the new form.

The layout pass made the bar one control line from 1024 up (121px, from 151 at 1440 and 175
at 1024) by moving the desktop search into the column-label row over the Player column, turning
Queued into the phone bar's star-and-count form (same accessible name on both bars, so tests
take the first), moving the count line above the list at md and up, and using the scoring
toggle's short labels below xl through a new `compact="below-xl"` mode. The star is now
absolute at every width and the row and the label row reserve the same `pr-15` column, so
labels sit within 1px of their cells at 768, 1024 and 1440 (they had been 59px off at 768,
where the in-flow star wrapped rows to 73px; rows are 57px there now, with the team wrapping
under the name). The search is mounted in the label row even when there are no rows, so an
empty result can still be edited; only the labels wait for `boardReady`. The Player definition
trigger shows from lg. The desktop placeholder is "Player or team" because the full sentence
clipped at both input widths.

Still open from this run, until the follow-up below closed the VORP wrap the same day. In VORP
mode the league-size select adds 92px and the bar wraps to
175px at every desktop width; the second line is the select alone. The 768 identity line wraps
the team under the name. Nothing else the critique named is outstanding except the recorded
P2s (the discarded preload and the drawer's tab order and phone geometry) and the product-shaped
items above.

## Bar follow-up, 2026-09-12

The layout pass left the desktop bar wrapping in VORP mode, and a second pass on the same branch
closed it. Measured first, the bar's first line had 51px of room at 1024 and 44px from 1280 up,
and VORP mode needed 107px more for the 93px league-size select and its gap. The queue filter now
heads the star column in the column-label row, which is where the critique first proposed moving
it, and the league-size select rides inside the ranking box as its last segment. The filter is
one `QueuedFilterButton` shared with the phone bar, a 44px star button with the count as a badge.
It and the rows' own stars now both sit at `right-2`, centred in the 60px column that the rows and
the label row reserve with `pr-15`, which leaves 8px between the filter and the last column label
where centring on the old `right-3.5` star left 2px. Line one also went from `py-2.5` to `py-1`.

The bar now measures 109px at 1024, 1280 and 1440 in both ranking modes, down from 121 in
consensus mode and 175 in VORP mode, so it is under the critique's 110px target, which the first
layout pass had missed. It is 163px at 768, from 177, and the phone bar is unchanged at 116. VORP
mode holds one control line with 16 to 23px of room in Chromium, 23 to 30 in WebKit and 24 to 31
in Firefox, and the spread comes from the native select, which renders at 92, 85 and 84px across
those engines. The filter's centre sits within 1px of the row stars at 768, 1024 and 1440.

Checking focus turned up a defect that every earlier sweep had passed. Both fused boxes, scoring
and ranking, used `overflow-hidden` to round their corners, and that clipped each segment's focus
ring, so a focused Consensus button showed almost nothing and a focused VORP button showed only
its left edge, while the computed-style check still read the outline as solid. The segments now
round their own outer corners and lift with `focus-visible:z-10`, and screenshots of Consensus,
VORP and the fused select each show the whole ring. The trap is not specific to this codebase, so
it is also recorded in the machine-level operating notes.

Verification ran as one round after the edits. All 72 driven states were reached, though the 390
light context lost its first state to a dev-server reload on the first run and was rerun on its
own. The parser gate held at 16.29 light and 15.28 dark, with zero AA failures (the floor is still
the 10px cliff label at 4.57:1), zero overflow, one main and one h1, zero unnamed sections, zero
`transition: all` and zero radii over 10px. Jest on `src/app/fantasy-football` is 220 of 220, the
fantasy e2e spec 23 of 23 with no spec edits, and typecheck and lint are clean.

No hit-test flag touches a control this pass changed, but one new reading is worth knowing before
the next sweep. At 390 the sweep flags the footer's tool links in the empty-search state as
occluded from above with a 41px hit region, and measuring that state shows nothing overlapping
them. The first row of links crosses the 844px fold by 3px, so the missing height is the viewport
edge, and the sweep attributes it to the element above. The shorter header from the adapt pass and
the two-line frozen footer from the clarify pass are what moved the links onto the fold. The
VORP-state flags on the second row of links have the same 41px shape but were not measured
separately.

Still open after this pass, until the row follow-up below closed it the same day. Rows carrying a
Value or Reach chip run taller wherever the name cell
is narrower than the chip line. At 1024, 9 of the first 40 rows are 64px against 45px for the
rest, at 768 every identity wraps to two lines and chip rows are 6px taller, and at 1280 and 1440
one of the first 40 rows wraps. At 1023 every row is 45px, because the width goes to the expert
spread bar that appears at lg. The name cell on `main` works out from the markup to about 286px at
1024 against 296px measured now, so this most likely predates the day's passes, though no sweep
recorded row heights to confirm it. Moving the spread bar to xl would settle 1024 to 1279, and that
is a design call about the bar. The 768 two-line identity is consistent from row to row and its
labels align, so it is no longer a defect on its own.

## Row follow-up and PR #426, 2026-09-12

Isaac asked for everything to be fixed, merged and deployed, so the chip rows were fixed on the
same branch, and PR #426, the follow-up to the 2026-09-11 re-score, came along with it.

The row fix works on the width itself. The Value or Reach chip repeated its signed gap ("Value
+12", up to 89px), which the same row's vs ADP cell already shows, so the chip now carries the
word alone. The identity cell switches layout on its own width with a container query, the first
in the codebase, because that width moves with the columns a board shows as well as with the
viewport. Below 21.5rem the name sits over one line holding the position chip, the team and bye,
and the Value or Reach chip, and since every row has a position chip, that line is the same height
with or without a signal. From 21.5rem it is one line. The expert-spread bar and its label now
yield below xl, so from 1024 up the cell stays above the switch.

Measured before choosing the switch, the widest one-line identity is 329px ("Washington
Commanders", a defense row), and no chip row is wider once the chip lost its number. The cell is
352px at 1280 and 1440 and 432px at 1024. After the change every overall board has one row height
per width, 100px at 390, 61px at 768, 62px at 900 and 45px from 960 up, across 552 Standard, 559
PPR, 985 Half PPR and 490 VORP rows, with no truncated names or team text, no overflow, and column
labels within 1px of their cells. WebKit and Firefox match Chromium at 768, 960 and 1280. The QB
board is already one line at 900, because its cell is wider without the ADP columns, which is the
reason for querying the cell instead of the viewport. On the overall boards the band below about
950px is stacked, where at 900 it had been 45px for most rows and 64px for chip rows.

PR #426 was merged into this branch before either landed, so the combined board was verified
once. Its only conflict was this brief, where both branches appended after the 2026-09-11
section, and its re-score block stays under that section. On this route it changes the drawer's
stat grid, and beyond it the best ball, redraft tracker, mock draft and weekly surfaces. Its
rankings snapshot scored this board 34 with no P0 and no P1 on the same commit today's critique
scored 26. It does not mention the clear-search race, and it rates the freshness copy and the
chip rows as P2s, the second of which this follow-up closed.

Verification on the combined branch ran as one round. Jest across `src/app/fantasy-football`,
`src/lib/bestBall` and `src/components/fantasy` passed 322 of 322, and typecheck and lint were
clean on all 14 changed TypeScript files. The fantasy e2e spec passed 22 of 23 with default
workers against the dev server. The one failure was best ball's six ranking presets, where the
Eliminator control did not register its click within 15 seconds, and run alone on the idle server
it passed in 3 seconds, which points to load on a dev server that had just recompiled after the
merge. CI repeats it against a production build. All 72 sweep states were reached with the parser
gate at 16.29 light and 15.28 dark, zero AA failures (the floor is still 4.57:1 on the cliff label),
zero overflow, one main and one h1, zero unnamed sections, zero `transition: all`, zero radii over
10px, and the sticky bar at 116, 163, 109 and 109px across the four widths.

Hit-test flags rose to 124, and none touch a control this branch changed. 96 are row overlays
covered by their own row content, which is the overlay pattern doing its job, 20 are footer tool
links on the fold, and 8 are row overlays the sweep attributes to the tier plate header above.
Measuring every plate header against its first row, at 1440 on the PPR overall board and at 1024
on both QB boards, found a 1px gap on all 34 plates, so those 8 come from where the sweep's scroll
steps land, and the layout has no overlap there.

What stays open is all P2 or product-shaped, from the drawer's tab order and phone geometry
(including Close scrolling out of view at 390), to plate metadata recomputed from a filtered
subset, the repeated 12-team label in VORP mode, and the shared-shell heading inversions. The
discarded preload closed on 2026-09-13, recorded below.

## Preload and mobile e2e follow-up, 2026-09-13

The discarded preload is fixed on the board and on the two weekly routes that share the pattern.
`ReactDOM.preload` sent the snapshot request without a `crossorigin` attribute, so the browser made
it with different credentials from the hooks' `fetch()`, reported that the preload was found but
not used because the credentials mode did not match, and downloaded the JSON a second time. All
three preloads now pass `crossOrigin: "anonymous"`. Measured in Chromium against the dev server,
`/fantasy-football`, `/fantasy-football/weekly` and `/fantasy-football/waivers` each went from two
requests for their snapshot to one, and both preload warnings for the JSON are gone. The weekly
and waivers page tests now assert the option, and the board's page test gained the assertion it
never had.

The full browser matrix on main had failed since 2026-09-11 on two redraft tracker e2e tests in
Mobile Chrome and Mobile Safari. Both asserted the spaced "#1 / 180" pick counter, which the
fascia hides below `sm` in favour of the compact "#1/180" this brief already records, so on phones
they waited on a hidden element. They now match either form and take the visible one, and all ten
runs across the five Playwright projects pass locally. The matrix only runs on pushes to main, so
its first run after this merge is the confirmation, and a passing run closes issue #425.

## Audit, 2026-09-14

A technical audit ran on the rankings board alone against main at `16a11659`, after the site took Next 16.3.5 and framer-motion 13.3.0 in PR #439. It scored 17 of 20 (accessibility 3, performance 3, responsive 3, theming 4, implementation integrity 4), with zero P0, one P1, four P2 and two P3. The report is at `.impeccable/audit-2026-09-14-fantasy-football.md`.

The sweep was the 2026-09-11 instrument rebuilt by a subagent. It reached 73 of 73 driven states across 390, 768, 1024 and 1440 in both themes plus 320 in light, with the parser gate at 16.29 light and 15.28 dark. It found no AA text failure other than the drawer note placeholder, zero overflow at the four standard widths, one main and one h1 everywhere, zero unnamed sections, 180 of 180 focus stops painting (all 20 screenshots viewed, every ring whole), nothing left running under reduced motion, no clipping under the WCAG 1.4.12 text spacing override, and the drawer trap, Escape, focus return and scroll lock holding at every width. Load was measured on a production build served with `next start`, because dev-server timings say nothing about what visitors get.

The P1 is reflow. The compact controls bar does not wrap and the section clips horizontal overflow, so at 320 wide the queued filter button sits at 319 to 363 with 1px on screen, and at a 32px root font size on a 390 phone the search and queued buttons move off screen and the source chips cut off mid-word. A 1280 window at 400% zoom lays out at 320 CSS pixels, which is why WCAG 1.4.10 and 1.4.4 both catch it. The 320 reading was confirmed on the production build.

The P2 worth knowing mechanically is a first-visit layout shift on phones. With 4x CPU, Fast 4G and the cache disabled, CLS measured 0.1595 in three of three runs, all from one shift at about 1.7 to 1.9 seconds, and it measured 0 unthrottled and 0 at 1440. The header chips first paint in next/font's generated Fragment Mono fallback at widths of 273, 157, 243 and 187px, which wraps them to four lines (122px). When Fragment Mono loads they measure 206, 123, 199 and 151px on two lines (58px), so the season note and the board jump 64px. `fragmentMono` at `src/app/layout.tsx:40` is `display: "swap"` with `preload: false`, so the file is only discovered once the chips render, and the fallback's metrics are about a third wider than the real face for this uppercase, tracked text. Any Working Instrument route that sets mono labels above its content would share the mechanism, but only this route was measured.

Two more P2s. The drawer note textarea at `fantasy-football-client.tsx:1107` sets no placeholder colour, so it takes Tailwind's half-ink default at 3.34:1 in light, while both board search inputs set `placeholder:text-[var(--home-ink-muted)]`. And every bordered control uses the `--home-rule` hairline at 1.33:1 in light and 1.53:1 in dark, with fills within 1.05:1 of the paper, which sits under the 3:1 line WCAG 1.4.11 sets for boundaries. Each of those controls carries text or an icon well above 3:1, and the hairline is the design system's own rule, so any change there is a system-wide design decision. The fourth P2 is shared shell, the site header running past the screen edge at enlarged text sizes. The audit first recorded it at 1440, which was an artifact of the measuring method, and the section below has the real reading. One P3 is a production console warning that a CSS chunk is preloaded and then not applied within a few seconds, which was not traced to its owner, and the other is that at the same 32px root size on a 390 phone the rows' team and bye text truncates to an ellipsis and hides the bye week.

Two false positives, already investigated. The dev-server sweep saw "Clear search" leave `q=` in the URL past 1000ms in 4 of 72 trials, cleared by 2500ms, with the input and rows already reset. The URL write is `router.replace` on a dynamically rendered page, and the same trials against the production build passed 60 of 60. The dev server's 70 "preloaded but not used" warnings were all a font file and `not-found.css`, and neither appears in production.

The audit did not check screen reader output, forced colours, real browser zoom (the root font size was scaled instead), Firefox or WebKit, keyboard reach at 320, or interaction latency on the phone profile, where the measuring script most likely opened the site search.

## Audit fixes, 2026-09-14

Every recommended action from the audit landed the same day on `fix/fantasy-board-audit-2026-09-14`, with before and after numbers in the audit report's fixes section. The P1 reflow is closed, since the compact bar wraps, header chip text wraps inside the chip, and nothing on the board runs past the screen edge at 320 wide or with a 32px default font at 390. The phone layout shift is closed at CLS 0 on a throttled production build, because Fragment Mono preloads and falls back to Menlo and Courier New, which land within 4px of the real face on the header chips where next/font's generated fallback ran a third wider. The drawer placeholder reads 5.16:1 through a global placeholder rule, and the site header's top row wraps under enlarged text.

Decided 2026-09-14, the board's controls and the shared `PositionFilterBar` pills border with `--home-control-rule` (52% ink into paper, 3.52:1 light and 4.87:1 dark), and dividers, chips, the drawer and Load more keep the hairline. Isaac chose the fantasy controls first, with other routes to follow later, so do not put these controls back on the hairline and do not treat the other routes' hairline controls as a regression from this pass.

As of 2026-11-02 `--home-control-rule` no longer exists, since the fantasy routes moved onto the Catalog 97 tokens on 2026-09-27 (`9fe9858bf`). The decision stands in the kit, whose rule 7 in `docs/FANTASY_FOOTBALL_KIT.md` holds controls to a 3:1 boundary with `--ffb-edge`, and that token's values compute to at least 3.59:1 against the board, raised, and sunk surfaces in both themes.

A correction to the audit section above. The 1440 header overflow came from scaling the root font size with CSS, which leaves rem breakpoints on the browser default, and under Chrome's real font size setting the header switches to its menu button there. Test enlarged text with `Page.setFontSizes` through CDP. Overriding `--font-fragment-mono` in the page also does nothing to the rendered family, because next/font writes the whole stack into its class, so compare fallback metrics on detached clones with an explicit font-family.

Still open, the CSS chunk preload warning in the production console, the cliff labels and footer contact links past the edge at 320 with a 32px default font, and the hairline on every non-fantasy control.

## Frame removal, 2026-10-12

This is the fantasy group's share of the project sovereign design (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, G3), and it was frame removal only. The genre is a console, meaning Sleeper's and Underdog's draft rooms and the FantasyPros board, where the page is the app and the board starts under one compact title row. Every decision in "Decisions not to re-litigate" above stands, and none of them was touched.

What came off, and is not to be restored. The green lead-ink hero sheet with the Anton poster h1 on the rankings board and on best ball, the paper plate with the saffron offset that held the chips, every torn seam with the paper and bone sheets that existed to carry them, the Anton `c97-poster-sm` section heads (the rankings questions, best ball's field notes, both tracker setup cards, My team), the `.c97-panel` cards around the six rankings questions, and the offset shadow on both trackers' start buttons. All of it came from the 2026-09-27 print shop pass (`docs/superpowers/plans/2026-09-27-fantasy-print-shop.md`, PR #482), and the spec says the press idiom does not belong on a working tool. The plan file was deleted on 2026-10-01 in `6c26dc626`, before this section was written, so read it from git history.

What replaced it. `src/components/fantasy/FantasyRouteHeader.tsx` is the compact board header the 2026-08-22 polish pass left, restored from `f6a1095d3^` and shared by six routes. It prints the title on the title ramp (`clamp(1.55rem, 1.3rem + 1.25vw, 2.1rem)`, the body face, semibold, with the last word in Newsreader italic), one orienting sentence, and the source and date chips as one muted mono line (`FreshnessParts`), where the aging and stale parts take the warning or negative colour and keep their words, so the status never rides on colour alone. The whole route sits on the tool shell's one paper surface now, which is why the status colours read as themselves and nothing needs a plate to rescue them. Section heads are the body face at `text-xl` semibold. The rankings questions are plain prose in three reading columns under a rule, and the text still feeds the FAQ schema through `FANTASY_FOOTBALL_FAQ`.

On best ball the contest switch moved out of the plate into a toolbar row under the header, with "Rules checked" at its end. The "Selected format" card stays, since it carries the contest's own rules and is the object, and its four cells now run two by two below xl, where the auto-fit track had left a lone cell under three at 844 and 1024. Its "Show build guidance" toggle was printing at 1440 because `.c97-btn-ghost` sets `display` outside any layer and beat `md:hidden`, so the breakpoint sits on a wrapper now. The orienting sentence was written from what the card does, since an earlier standfirst came out in `fb9f55c41` as unsourced.

The trackers keep their running-header split exactly as decided on 2026-08-07. Setup keeps the display headline in poster type and the pitch, a running draft gets the one compact line, and the pins at `draft-tracker-client.test.tsx:184` and `:242` and the best ball tracker's twins at `:208` and `:214` hold unchanged. Both trackers' chips became the same muted freshness line. The best ball tracker's seasonal note moved from above its h1 to under the header, as on the redraft tracker, which brought the h1 from y407 to y269 at 1440.

Pinned and kept. Every h1 name, every `data-testid`, the `c97-dash` root, the sticky controls and their roving position group, the drawer with its trap, Escape, and focus return, the queue and its filter, the windowed list with Load more, every URL parameter, and the eight `PROJECT_PRESS` rows, which `projectPress.test.ts` requires. As of this pass no fantasy page reads them, so they are the lead's to delete in the close-out.

Verified state, 2026-10-12, on a production build served with `next start`. The first data row on the rankings board is at y620 at 1440 (from y1055) and y799 at 390 (from 1124), and the sticky controls at y405 and y574. Best ball's contest switch is at y293 at 1440 and y435 at 390, the redraft tracker's first input at y662 and y796, and the best ball tracker's contest switch at y634 and y671. `contrastSweep.mjs` found no failures in either theme on all eight fantasy routes, and `layoutSweep.mjs` returned 0 fail, with two orphan-row reviews left in the redraft setup form (seven lineup counts at 430 and three fields at 768) and a touch-target report on the mock draft's consent checkbox, which sits inside a 44px label. A keyboard walk from the page top reached the position group, moved it with the arrows, opened a row's drawer with Enter, and closed it with Escape with focus back on the row, and the same held on best ball. No infinite animation ran under reduced motion, and a Chromium print of each route kept the header, the freshness line, and the board. I did not check Safari's or Firefox's engines, a screen reader, or a touch device.

Correction after that pass, 2026-10-12. The rankings lead from the 2026-08-22 polish pass said the board pairs the consensus with market ADP, and the freshness line under it prints "ADP stale · signals hidden" when the sample is old. It now reads "The board pairs the expert consensus with market ADP when a current sample is published, and the tier plates and cliff lines mark where the board actually drops off.", the same wording the mock draft uses, and it stays one static string that `fantasy-football-client.test.tsx` pins. It grew by 35 characters, which can add a 24px line above the controls, and I did not measure the rankings positions above again.

As of 2026-11-02 the lead's second clause reads "the tier breaks mark where the board actually drops off". It changed on 2026-10-13 in `28d1fd182`, when the board moved onto the kit and its tier plates became tier breaks, so the consensus-mode lead is "The board pairs the expert consensus with market ADP when a current sample is published, and the tier breaks mark where the board actually drops off." In VORP mode the lead is a different sentence that names the league size. `fantasy-football-client.test.tsx` pins the end of the first clause, "with market ADP when a current sample is published,", and checks that the unqualified "expert consensus with market ADP," does not render beside "ADP stale · signals hidden".

Settled on 2026-12-24 by the site audit fixes. The spread's key shows wherever the plot does, and where the column is too narrow for it, it takes a line of its own under the label.
