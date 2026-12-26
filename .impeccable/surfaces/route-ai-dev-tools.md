---
version: 1
slug: "route-ai-dev-tools"
primary_target: "route:/ai-dev-tools"
related_targets: ["src/app/ai-dev-tools/ai-dev-tools-client.tsx","src/app/ai-dev-tools/ai-dev-tools.css","src/app/ai-dev-tools/SurfaceMap.tsx","src/app/ai-dev-tools/ai-dev-tools-data.ts","src/app/ai-dev-tools/ai-dev-tools-state.ts"]
---

# AI Dev Tool Ecosystem surface brief

Checked against the code on 2026-11-02.

Written on 2026-10-12 by the stage 2 G6 agent (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Reference).

Scope. The `/ai-dev-tools` route, rendered by `ai-dev-tools-client.tsx` with its stylesheet `ai-dev-tools.css` and `SurfaceMap.tsx`, over the hand-kept list in `ai-dev-tools-data.ts` (`AI_DEV_TOOLS_VERIFIED` is false).

Visitor mode. Search and compare. The visitor is narrowing a choice of coding assistant or agent by price, model access, source, and release pace.

Genre. A tool directory, like a package registry's search results, with G2's category grid as the second view.

## Decisions

The directory is the page. The first screen is a title row (h1 and one sentence), the toolbar with search, the Category, Pricing, Models, and Source selects, and Reset, then a line with "N of N tools shown", the one curated-as-of disclosure, kept word for word from the old meta line ("Curated by hand · figures as of <date> · not yet independently verified, so directional"), the Sort select, and the List and Map switch, then the rows. Each tool is one ruled row that is a button, with the name and a lifecycle word (Active, In transition, Enterprise) beside it, the category and company under it, then pricing, models, release cadence with the date and a freshness dot, and GitHub stars with a small bar. From 900px the facts line up under one header row and the per-cell labels stay for screen readers only; under 900px each fact carries its label.

The category by pricing map is the directory's Map view, held in component state, and it maps the filtered tools, so the filters and the count apply to both views. Only one layout mounts, chosen by a `matchMedia("(min-width: 60em)")` read through `useSyncExternalStore` (the grid from 960px, the stacked list under that), so each tool has one plate in the DOM. The server and hydration read false, which is safe because the Map view only renders after a click. The drawer is the one box on the page, a sheet from the bottom on a phone and a rail on the right from 640px, with the details as a ruled definition list.

The URL is the only state for the filters, the search, and the open tool, while the Sort select and the List and Map switch are component state that a reload resets. The client reads every filter and the open tool from `useSearchParams` and takes no state prop from the server page, because a history write never re-renders that page, and a state passed down from it kept naming the first URL's tool and filters after the bar was cleared. `page.tsx` still awaits `searchParams` so the page renders per request. A drawer opened from a row or a plate is pushed with a mark in its history state (`adtDrawer`), and closing it goes back, so opening and closing three tools leaves one entry for the list, where a replace on close left four. `history.back()` lands later, and until it does the bar still shows the drawer's entry, so a second close inside that gap (a double click on Close or the scrim, or Escape twice) went back twice and left the page. A ref now drops every close after the first until `popstate` reports the traversal. A drawer opened from a deep link has no entry under it, so it still closes with a replace. Before the push, the list's entry takes the search field's text, so Back from the drawer keeps what was typed inside the 250ms pause.

The search field and each select show one focus ring, on the label, through `:focus-within`. The frame's own ring on the input and the select is cleared under `.adt-root`, since the plain reset lost to `.c97-page input:focus-visible`. On a hovered or open row the star bar's track takes `--adt-rule`, because the row fills with the track's own `--adt-raise`.

The route paints its own paper with `--adt-*` properties on `.adt-root`, a cool white `#f7f8fa` with near-black ink and a violet accent `#5b3fd1` in light and `#121318` with `#a996ff` in dark, and redeclares the `--c97-*` tokens the map reads. Archivo throughout, Fragment Mono for star counts and dates, no added typeface.

Cut, and not to be restored. The hero sheet and torn seam, the three readouts (tools tracked, open source, most recent release, which restated the count line, the Source filter, and the Recently shipped sort), the long meta line, "Jump to the directory", the map as the hero's signature with its paper plate and offset, "The directory" poster heading, the bordered row cards and their icon boxes, the bordered detail boxes and icon tile in the drawer, and the EmptyPanel card, now a plain block. The route stopped reading its `PROJECT_PRESS` row.

## Pinned, and kept

`ai-dev-tools-client.test.tsx` holds the h1 ("AI Dev Tool Directory" since 2026-10-26, when #641 renamed the page from AI Dev Tool Ecosystem in its title, breadcrumb, and schema too), "tools shown", the labelled selects, "Search tools" with its 250ms URL pause and every reseed rule, Reset, the history replace for filters and push for the drawer, and the drawer named "Cursor detail" with its h2, "Sources", Close, Escape, and focus. Two tests changed on 2026-10-12. The phone-map ordering test became a test that the list opens first and the Map switch shows the grid table, and the drawer test opens from the row and then, after switching to Map, from a plate. Later on 2026-10-12 (0fe66e77f), once only one map layout mounts, that first test came to hold the stacked list alone under the narrow window the Jest `matchMedia` mock reports, and a new test holds the grid table alone on a wide window. The suite also holds that a deep-linked drawer closes once the URL no longer names the tool, that a drawer opened from the list closes with `history.back()` and no replace, that two clicks on Close and an Escape before the traversal lands go back once, and that the list's entry gets the field's text before the drawer's entry is pushed, and it renders the client with no props. `ai-dev-tools-css.test.ts` holds the focus rule under `.adt-root` and the ring on the two labels. `metadata.test.ts` holds the page's modified date to the day the sitemap gives the route, so a later `AI_DEV_TOOLS_GENERATED_AT` needs the hand date in `src/lib/sitemap.js` moved with it. `e2e/all-projects.spec.ts` ("Search tools", "No tools match those filters", "Reset") holds unchanged, as do the `category`, `pricing`, `model`, `source`, `q`, and `tool` parameters. The drawer backdrop reads `var(--c97-scrim)`.

## Verified state, 2026-10-12

Against a production build in Chromium, the contrast sweep found no failures in either theme on the list and an open drawer, and `measurePage` found none on the Map view at 1440 and 390 in both themes. The layout sweep reported 0 fail, 0 review, and 0 report after the inputs, selects, and view switch were brought to a full 44px. The search field sits at y334 at 1440x900 and y395 at 390x844 (y2051 and y1078 before), and the first row at y564 and y822 (y2219 and y1451 before). The keyboard walk from the page top reaches search at the 12th stop, right after the header, Enter on the Cursor row opens the drawer with focus on the dialog, Escape returns focus to the row, and Space on Map shows the grid. Under reduced motion the row transition and the drawer's entrance resolve to 1e-05s. I did not check Safari's and Firefox's engines, a screen reader, or touch devices.

The URL-only state, the drawer's close through Back, the single focus ring, and the star bar's track on a filled row came after that check. The route's Jest suites cover the first two, and none of the four has been seen in a browser yet. The guard against a second close came later still, after a browser pass on a production build measured a double click on Close ending on the page before this one. The suite covers the guard, and I have not seen it in a browser.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 31/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Map plate icons shrink when the tool name wraps (6b-C-007)

Still open, with the options for each in the audit document:

- Shortlist table drops the tool name when scrolled on phone (6b-C-008, my call)

Settled on 2026-12-24 by the site audit fixes. Deleting a saved shortlist asks first, and taking a tool out of the unsaved comparison still takes one press. Search and the filter dropdowns draw their edges in `--adt-ink-2`. In a forced palette the star bar and the freshness dot use system colour names, because `currentColor` on an element that opts out of the palette is the page's own ink.
