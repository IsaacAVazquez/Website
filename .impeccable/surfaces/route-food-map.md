---
version: 1
slug: "route-food-map"
primary_target: "route:/food-map"
related_targets: ["src/app/food-map/food-map-client.tsx","src/app/food-map/food-map.css","src/app/food-map/food-map-leaflet.tsx","src/app/food-map/food-map-state.ts","src/app/food-map/food-map-data.ts"]
---

# Food Map surface brief

Checked against the code on 2026-11-02.

Written on 2026-10-12 by the stage 2 project sovereign pass (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Log and guide, group G7).

Scope. The `/food-map` route, rendered by `src/app/food-map/food-map-client.tsx` with `food-map.css` and the Leaflet map in `food-map-leaflet.tsx`. The state (city, curators, cuisines, pick) lives in the URL through `food-map-state.ts`, and the places are the curated list in `food-map-data.ts`, reviewed as of `FOOD_MAP_AS_OF`. A place's saved flag, visited flag, and note are kept in the browser under `food-map-records-v1` through `useBrowserRecord`. Since 2026-10-15 (`15baed07c`) the client reads the URL state from `useSearchParams` alone, and `page.tsx` awaits `searchParams` only to keep the page rendered per request, so the server HTML already shows the URL's city and filters. Leaflet's assets load from unpkg, which is why `src/proxy.ts` allows that host site-wide (a client-side navigation keeps the CSP of the document the visitor landed on).

Visitor mode. Browse and choose. The visitor picks a city, narrows by who is vouching for a place or by cuisine, and opens a stop for what to order.

Genre. A field guide and a city eats map, with the Eater city maps and the Infatuation's guides as the references. The map is the first screen, full width.

## Decisions

Colour stays on the Catalog 97 paper tokens, which suit a field guide, and the route reads them from its own `data-c97-surface="paper"` on the root section. `food-map-css.test.ts` still bans hex and rgb literals, `--fm-*` declarations, radii other than 0 and 50%, and blurred shadows, so this pass did not change that test. The curator colours stay the chart ramp, passed inline as `--fm-accent` and painted only on the curator marks, the ticket's left edge, the chosen ticket's tint and border, the pressed stamp's underline, the curator cards' left rules in the rail, and the detail's top rule. Headings take Newsreader explicitly (the frame's base layer gives headings the body face), and so do the city tabs, the place names, and the empty state's line. Fragment Mono sets the counts, the status line, the stamp, and the small uppercase labels, from a stop's cuisine and number to the detail's row labels, and the rest is Archivo.

The masthead is a title row, the h1, a two-sentence lede, and the passport stamp as a 132px mark at the row's end (hidden under 640px and on paper). The ring was 96px, and its second line, "NO RESERVATIONS", is 105px wide at the 11px label size, so the ring cut through the first and last letters. At 132px the line's far corner sits 8px inside the ring.

The city tabs are one sticky bar (`top: 0`, `z-index: var(--c97-z-sticky)`) with a 2px ink rule along its bottom edge, painted in the paper's own grain so it reads as the page while it rides over the map. On phones and laptops the ten cities scroll sideways inside the bar, and from 1200px, and on paper, they wrap. The bar's padding sits on the scroller (`.fm-tabs`) with a matching scroll padding, since the scroller clips at its own edge and a tab's focus ring needs room inside it. When the page opens on a city the bar has scrolled away, as a shared link to Tokyo does on a phone, `CityTabs` centres the checked tab with the bar's own `scrollLeft` and leaves a tab that is already in view where it is. The map's wrapper sets `isolation: isolate`, so Leaflet's pane z-indexes (400 and up) stay inside the map and the bar passes over it.

On paper the chosen city and a pressed cuisine pill keep their ink fill through `print-color-adjust: exact`. A browser prints with backgrounds off by default, and without the fill the chosen city printed as pale grey type, fainter than the nine cities beside it.

The bar stays stuck over the whole page, so everything that scrolls or sticks under it carries its height as a literal length (the CSS test bans `--fm-*` declarations). One row of tabs is 62 to 66px, and up to 11px more where the scrollbar takes room, so the rail sticks at `5rem` and the page takes `scroll-padding-top: 5rem`, which stops the two headings it scrolls to and every control a Tab lands on short of the bar. From 1200px the wrapped bar is two rows, 120px, and both take `8.5rem`. The city tabs take the same amount off as a negative scroll margin, since they sit in the bar itself.

The status line ("Showing N of M in City · Reviewed DATE · I would still verify hours before going.") prints once, under the city bar, as the source and as-of line.

The curator stamps, the cuisine pills, and Reset sit on the map's top edge as one chip strip, and the map runs full width under it with no panel or border around it. The chips stay out of the map itself because Leaflet's zoom control and the pins own that space. On one column (1000px and under) "Go to the list of stops" sits above the chip strip, ahead of the filters and the map it skips, which is where it sat before this design. The map is `clamp(360px, 58vh, 600px)` tall and leaves the scroll wheel to the page (`scrollWheelZoom: false`). Each pin is the first curator's initial (B, I, or G) in a circle of their colour, 24px across (32px with a heavier ring once chosen), the same mark the curator stamps and cards carry, with a bone edge inside a black ring so it stands off light and dark tiles and off a neighbouring pin of the same colour, centred in a 44px hit box. While Leaflet loads, a "Loading map…" label covers the tiles, and if it fails to load, a panel takes the map's place and points to the list below.

Under the map, the stops are ticket stubs in two columns (the stub is the object, a hairline with the first curator's colour on its left edge, the stop's two-digit number at the top right, the cuisine, the name, the neighbourhood or, without one, the city, the price, and everyone who recommends it) beside a sticky rail. At 1000px and under, and on paper, the rail moves under the list and no longer sticks, and at 620px and under, and on paper, the stubs run in one column. The heading row over the stubs pairs the h2 "The stops" with a "Filter by name or cuisine" search above a hairline. The search narrows the stubs, the pins, and the status line's count, stays out of the URL, and clears on a city change or on Reset. When the chips and the search rule out every stop, a dashed box says "Nothing matches that combination yet." and offers Reset filters. The rail holds the three curator cards as ruled entries under an h2, "The curators", and a note that opens "Pins are colored by who recommends them and carry the same curator's initial.", or, once a stop is chosen, its detail as one ruled column (cuisine, name, locale, Order, Recommended by, why, and Open in Google Maps) under a Clear pick button. Picking the chosen stop again, from its ticket or its pin, moves focus back to the detail's heading, since the URL does not change and nothing else would answer the tap.

## Cut, and not to be restored

The vermilion hero sheet and poster h1, the 148px rotated stamp as a masthead feature, the "Choose a city" jump link (the city bar is now at the top), the three readouts (curated stops, in city, cities mapped, each repeating the city tabs' counts or the status line), the word ticker (it repeated the city list), the torn seam, the panel around the map, the panel around the filters with its Filters kicker, the map's curator legend (the curator stamps carry the same marks and names), the box around each curator card, the tinted panel and offset shadow on the stop detail, and the rail's foot line (it repeated the lede).

## Pinned, and kept

`src/app/food-map/__tests__/food-map-client.test.tsx` keeps every assertion it had, covering the h1, "Showing 12 of 12 in Austin", "Reviewed 2026-04-28", "Pins are colored by who recommends them and carry the same curator's initial.", the "Choose a city" radiogroup ahead of the map with roving tabindex and wrapping arrow keys, the URL writes for city, curator, and pick, the canonical rewrite, focus to the stop's h2 on select and back to "The stops" on Clear pick, "Go to the list of stops", and "Nothing matches that combination yet.". It also covers "Go to the list of stops" sitting ahead of the Curator group and the map, the checked tab centred in a scrolled bar, the space between a city and its count ("Austin 12"), and focus returning to the detail when the chosen stop is picked again. Since 2026-10-14 (`5a1bd0f3a`) it also covers a Tokyo deep link going back to Austin when Austin is pressed, where the emptied query had left Tokyo checked. `page.test.tsx` (one h1, no nested main) holds unchanged. `food-map-css.test.ts` keeps its bans and adds pins for the city bar, which are the scroller's padding and scroll padding, the wrap under `print, screen and (min-width: 75em)`, the page's scroll padding, the rail's `top` at both widths, and the print fill on the chosen city and a pressed cuisine. It also pins the stamp's ring at 132px. `e2e/all-projects.spec.ts` (the last city radio, `.fm-ticket`, `.fm-ticket-name`, the level 2 heading after a reload) holds, as do `data-testid="food-map-shell"`, the "Food Map" region, the "Food map side panel" aside, `#food-map-city`, the OpenStreetMap tiles through `.c97-basemap`, and the pin markup. No test exercises the map's loading and fallback states.

## Verified state, 2026-10-12

The board, page coordinates including the header. The first city tab sits at y361 at 1440x900 and y443 at 390x844, the map at y682 and y931, and the first stop at y1341 and y1613, against y1212 and y1464, y1490 and y1902, and y2581 and y2984 before.

Checked against a production build (`next build --webpack`, served with `next start` on 3810) in Chromium. `scripts/contrastSweep.mjs` reported no failures in either theme, and its `measurePage` run on the seeded states (a saved collection, an opened detail, a filtered view, with every disclosure opened) found none in either theme either. `scripts/layoutSweep.mjs` reported 0 fails across the five G7 routes (the one sticky-offset review is the rail's `top: 4.5rem` under the city bar, which is intended). The route's e2e specs passed against both the dev server and the production build. A scripted keyboard walk from the page top reached the checked city tab, then the curator stamps and cuisine pills; ArrowRight moved to and selected San Francisco, Enter on a stop moved focus to its h2, and Enter on Clear pick returned focus to "The stops". Under `prefers-reduced-motion` the shared button transition collapsed to 1e-05s. A Chromium print with `page.pdf()` printed the title row, the city bar unstuck, the status line, the chips, and the map tiles. I did not check Safari's and Firefox's engines, touch devices, or a screen reader.

The rail's `top: 4.5rem` named above is now `5rem`, and `8.5rem` from 1200px. That change, the scroll margins, the padding moved onto the scroller, the print wrap, the checked tab centring, and the place of "Go to the list of stops" came after this check. I reasoned them from the cascade and pinned them in the two Jest suites, and I did not run them in a browser.

The stamp's 132px ring and the print fill came later still. A check against a production build measured the faults they answer, and tried each remedy in the page, where the 132px ring held the line 8px inside and the chosen city printed 90% dark with backgrounds off. I did not run the committed CSS in a browser, and I did not measure whether the wider stamp moves the board coordinates above. The pressed cuisine pill's print fill was not measured at all.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 30/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- The map traps one-finger page scrolling on phones (7a-C-009)
- 17 Tab stops inside the map before the list, with no skip on desktop (7a-C-010)
- Popup close button is 24x24 on phones and repeats the detail (7a-C-013)
- No loading.tsx, so a slow navigation shows the old page with no feedback (7a-C-015)

Still open, with the options for each in the audit document:

- Restaurant collection select pushes the map below the first screen (7a-C-011, my call)
- Saved and visited marks show nowhere on the board (7a-C-012, my call)
- Popup close button is 24x24 on phones and repeats the detail (7a-C-013, fixed in part)
- Thin seams across the map tiles at 2x on phones (7a-C-014, needs its own change)

Settled on 2026-12-24, for the December 23 site audit. The pins, the curator stamps, and the curator cards print the curator's initial, and each ticket names everyone who recommends the stop, so the colour is never the only sign. Firefox leaves a stop where it is while any of it shows under the bar's scroll padding, so each stop carries a `12rem` scroll margin of its own, the height of the tallest one, and none in a window under 30em tall, which has no room for it. It was padding on the page at first, and that shortened Page Down to about half a screen while a stop had focus. After a click on text in one of the two headings the page moves focus to, Firefox sends the next Tab to the top of the page, so `Providers` runs `tabFromText` (`src/lib/tabFromText.ts`) on every page. A touch pointer also gets one line above the map, "Use two fingers to move the map."
