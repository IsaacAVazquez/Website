---
version: 1
slug: "route-travel"
primary_target: "route:/travel"
related_targets: ["src/app/travel/travel-planner-client.tsx","src/app/travel/travel.css","src/app/travel/itinerary.ts","src/hooks/useTravelPlanner.ts","src/lib/travelPlanner.ts"]
---

# Travel Planner surface brief

Checked against the code on 2026-11-02.

Written on 2026-10-12 by the stage 2 project sovereign pass (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`, archetype Log, group G7).

Scope. The `/travel` route, rendered by `src/app/travel/travel-planner-client.tsx` with its own stylesheet `travel.css`. Trips live in `localStorage` under `travel_planner_trips_v1`, read and written through `useTravelPlanner` and `src/lib/travelPlanner.ts`, which this redesign did not touch.

Visitor mode. Operate. The visitor makes a trip, files stops under its days, ticks them off on the day, and writes a journal entry at night.

Genre. A trip planner, with TripIt's trip header and Wanderlog's day-by-day itinerary as the references. The page is the trip, read top to bottom as a title row, a trip header, the days, and the journal.

## Decisions

The route paints its own paper inside the site frame. `.tp-root` declares `--tp-paper`, `--tp-field`, `--tp-ink`, `--tp-ink-2`, `--tp-teal`, `--tp-rule`, and `--tp-rule-strong`, with a light story (warm paper `#f5f3ee`, deep teal `#0c6468`) and a dark one under `.dark .tp-root` (blue-black `#0f1619`, pale teal `#74cbc6`). It redeclares `--c97-surface`, `--c97-field`, `--c97-ink`, `--c97-ink-2`, `--c97-label`, `--c97-rule`, `--c97-accent`, and the three status tokens so the borrowed `c97-field`, `c97-btn`, `c97-btn-ghost`, `c97-chip`, `c97-kicker`, and `c97-meta` read the route's palette and the focus ring paints teal. The category swatches stay on the `--c97-chart-*` ramp, since they are data.

The root handles the frame's base layer itself. Headings take Archivo explicitly, and `.tp-root :where(p, ul, li, figure, dl, dd)` resets the paragraph measure, margins, and list padding at one class of weight.

Type is Archivo throughout, with an 800 weight for the h1 and 700 for the destination, and Fragment Mono for times, dates, and counts. No added typeface.

The trip header is the old boarding pass flattened to one ruled strip between two 3px rules. It holds the trip select (only when there are two or more trips; with one trip the name prints as a kicker over the destination, or in the destination's place when the trip has none), the destination, the dates, a definition list with Countdown and Stops, the New trip button, the Planned spending block added on 2026-10-22 (described below), and a native `details` disclosure, "Trip details and all trips (N)", which holds the trip's fields, Delete trip, and the All trips list. The whole strip is the "Trip management" region the route test reads.

The itinerary is the first screen on a return visit. Each day is a heading rule ("Day N", the date, " · Today" when it is today, and N/M done), then the stops as ruled rows with the time in a mono margin, the done toggle drawn in the category's colour, the title and its category and place, and Edit and Delete at the right edge. "Day N" prints in teal, and today's heading rule turns teal. A stop with no time reads "Any time" in the margin, a done stop's title is struck through, and a stop that overlaps another on its day carries an Overlap chip in the warning tone. On phones the time moves above the title. "Day N" counts from the trip's start date, so a day that only holds a stop left outside the trip's dates prints no number and the trip's own days keep theirs. The time grid (the old timeline chart) sits beside the days from 1024px up as a sticky companion with no border, and after the days on narrower screens. It draws one column per day with each timed stop as a bar in its category's colour, faded once done and hatched in the paper colour where it overlaps another, scrolls sideways inside itself, and shows "Scroll to see every day" past three days under 1024px and past eight from 1024px.

Add stop is one form, inline at the end of a day. It opens under the day the plan defaults to (today during the trip, else the first or last day). Every other day ends with an "Add a stop" ghost button, named "Add a stop on <day>" so it never matches the submit's "Add stop", which moves the form there, fills the date, and puts the cursor in Title. Editing a stop moves the form to that stop's day. Both moves run inside `flushSync` so the title field exists before focus goes to it. The Date field stays, so a stop can still be filed under another day from the form. The form is four fields across from 720px to 1023px, while the days have the page's full width, and two across at the other widths from 360px up, since from 1024px the time grid takes its column and a quarter of what is left clipped the date and time fields. Under 360px it is one across, since half of a screen that narrow leaves no room for a date's year. An edit of a stop or a journal entry ends on Save, Cancel, a delete, or a change of trip. The default day moving at midnight, or the trip's dates changing, leaves it an edit.

A first visit shows the title row, one trip form, and beside it from 900px (under it below that) a sample day set off by a dashed rule on its left, drawn with the same stop markup and captioned "A sample day, to show what the plan turns into". The sample has no controls and is never stored or counted.

The journal is the second section, with the postcards on the left and the entry form on the right from 1024px up. A postcard is the one box on the page, a hairline with the note on the left and a dotted stamp holding the date and the mood, since the card is the object and carries the entry's own data. Under 640px and on paper the stamp moves above the note.

Today is read after mount. `today` comes from `useClientNow()`, which is null on the server and during hydration, and the new-trip draft keeps a null date to mean "today", so the server HTML and the first client render print the same empty date and the client fills it in. An empty string in the draft is a date the visitor cleared or has half typed, and it stays empty, so the field is not written over mid-edit. The two date fields are `required` only once today has filled them, since an empty required date matches `:invalid` and the site's field rule painted both in the error colour in the server HTML. Before this the date was read during render, and a browser whose clock was a day ahead of the server's (Asia/Tokyo from 08:00 Pacific until midnight) failed hydration on the first-trip form's date inputs.

Print hides the forms, the New trip button, the disclosure, the Add a stop buttons, the row and postcard actions, and the time grid's scroll cue, and keeps the trip header, the days, the time grid, and the postcards. The trip's budget and notes have their fields inside the disclosure, so a print-only block under the trip header (`.tp-print-details`, hidden on screen) prints the saved values when the trip has either.

The sample day's done marks are drawings on a span, so only the real toggle, a button, takes the pointer cursor and the hover colour.

Planned costs and the calendar file came after the stage 2 pass, on 2026-10-22 (`214d1dfb7`). The stop form takes a "Planned cost (USD)" field that stays blank for unknown and takes 0 for a free stop, and each stop's meta line ends with the amount or "Cost unknown". `src/lib/travelPlanner.ts` cleans the cost through `normalizeActivityCost` in `src/lib/travelExtras.ts`, which keeps 0 to 10,000,000 rounded to the cent. The trip header's "Trip spending plan" region, under the header's row and above the disclosure, holds an h2, "Planned spending", the total across the priced stops with the count still unpriced, the gap to the trip's budget or a prompt to set one in Trip details, a Download calendar button (disabled until the trip has a stop) that saves `trip-itinerary.ics` from `tripCalendar`, and a note that the calendar carries no time zone and makes untimed stops all-day events. The block sits above the itinerary, so the return-visit coordinates under Verified state predate it.

## Cut, and not to be restored

The hero sheet and poster h1, the boarding pass plate with its stub, the blank first-visit pass with "No trip yet", "Nothing planned", and "Start a trip" (the form was already open, so the button only moved focus), the second plate around the first-trip form, the timeline plate, the torn and deckled seams, the "N/M stops checked off" line over the itinerary (it repeated the header's Stops figure), the panel boxes around the stop form, the journal form, and the trip details, the offset shadow on each postcard, and the separate "Manage / Trip" band.

## Pinned, and kept

`src/app/travel/__tests__/travel-planner-client.test.tsx` covers the regions "Day-by-day itinerary", "Trip journal", and "Trip management", the "Create a new trip" form, its fields and "Save trip", "The day-by-day itinerary and the journal open once a trip is saved.", the Stops figure as the next sibling of "Stops", the countdown strings, per-day headings with " · Today", "N/M done", "0 stops", "Nothing planned yet.", "No stops yet. Add the first one with the Add stop form.", the timeline's img label and "Timeline key", the "Overlap" chips and the key's "Overlaps another stop", "N untimed", "Scroll to see every day", the long-trip note, every alert string, the edit, toggle, and delete names, "Delete trip", "Confirm delete", "Keep it", "New trip" with `aria-expanded`, "All trips (N)", "X (active)", the "Trip" select, the "Amazing" chip's `c97-chip-positive`, and the storage-unavailable status. The test changed in four ways in the same commit as the redesign. The first-visit checks no longer look for the blank pass or Start a trip, the "N/M stops checked off" reads moved to the header's Stops figure, the `.c97-boarding-pass-destination`, `.c97-serif`, and `.c97-panel` selectors became `.tp-destination`, `.tp-postcard-title`, and `.tp-details`, and two tests were added, one for the server render printing no date and one for Add a stop moving the form.

`e2e/all-projects.spec.ts` ("travel saves a trip, a completed stop, and a journal entry") holds unchanged, as does `data-testid="travel-planner-shell"`. `src/app/travel/__tests__/itinerary.test.ts`, unchanged since 2026-09-26, pins the time grid's columns (overlaps flagged, untimed stops kept off the grid, and a late stop never squashing the rest of the day), the countdown readings, and the 6am, noon, and 6pm ticks. Since 2026-10-22 `src/lib/__tests__/travelExtras.test.ts` covers an unpriced stop staying apart from a free one with totals kept in whole cents, all-day events ending on the next day with their text escaped, and timed events written with no time zone, lines folded by bytes, and invalid dates skipped. No client test exercises the cost field, the spending block, or Download calendar.

Added on 2026-10-12 after the stage 2 review. The client test pins a cleared date staying cleared in the new-trip form, the date fields being `required` only after mount, "Day N" counted from the trip's start with an empty number for a day outside it, the `.tp-print-details` block outside the disclosure, and an edit staying an edit across midnight. `travel-css.test.ts` pins the stop form's four-across range and the print rules for that block.

## Verified state, 2026-10-12

First field and first row, page coordinates including the header. On a first visit the Trip name field sits at y416 at 1440x900 and y473 at 390x844, against y914 and y977 before. On a return visit with a four-day trip the trip header sits at y355 and y419 and the first itinerary row at y669 and y782, against y1697 and y1546 before (the phone budget is 1266).

The hydration fault is fixed at its root. With the server one calendar day behind the browser (I ran the server with `TZ=Pacific/Pago_Pago`, since the real window is 08:00 Pacific to midnight and the check ran at about 01:00 Pacific), `e2e/project-routes.spec.ts -g "/travel "` failed on main's code in both Los Angeles and Tokyo with the attribute mismatch on the first-trip form's dates, and passed after the fix on the dev server and on the production build. I did not re-run it inside the real window.

Checked against a production build (`next build --webpack`, served with `next start` on 3810) in Chromium. `scripts/contrastSweep.mjs` reported no failures in either theme, and its `measurePage` run on the seeded states (a saved collection, an opened detail, a filtered view, with every disclosure opened) found none in either theme either. `scripts/layoutSweep.mjs` reported 0 fails across the five G7 routes. The route's e2e specs passed against both the dev server and the production build. A scripted keyboard walk from the page top reached New trip, the disclosure, each stop's toggle, Edit, and Delete, then the stop form's fields in order; Enter on Add a stop on Tue moved focus to Title, Enter in Title added the stop, Space on its toggle marked it done, and Enter on the disclosure opened it. As of 2026-11-02 the Download calendar button added on 2026-10-22 sits between New trip and the disclosure in the tab order, so this walk predates it. Under `prefers-reduced-motion` the shared button transition collapsed to 1e-05s. A Chromium print with `page.pdf()` of a seeded trip printed the title row, the trip header, the days, the time grid, and the postcard, with the forms, the disclosure, and the row actions hidden. I did not check Safari's and Firefox's engines, touch devices, or a screen reader.

Changed on 2026-10-12 after these checks and not seen in a browser since. The stop form's two columns from 1024px, the print-only budget and notes block, and the sample day's cursor are read from the stylesheet and not measured.

Added later on 2026-10-12, after the browser pass, and not seen in a browser yet. The trip's Budget field went from a step of 50 to `step="any"`. The planner saves any amount to the cent, and at a step of 50 a budget of 1,275 painted the field's rule in the error colour. The arrows now move the budget by 1, and a negative number still reads as invalid. The client test pins that a budget of 1250.5 leaves the field valid.

## Design audit, 2026-12-10

The December 10, 2026 audit scored this page 29/40 on Nielsen's heuristics before any fix, from one assessor's reading. The full record is `docs/DESIGN_AUDIT_2026-12-10.md`, and the fixes are on the branch `design/site-audit-2026-12-10`.

Fixed on that branch:

- Stop and journal deletes have no confirm and no undo (7a-C-001)
- Focus falls to the page body after Save trip and after a delete (7a-C-002)
- Stop time margin wraps 'AM' onto its own line (7a-C-003)

Still open, with the options for each in the audit document:

- Placeholders read as filled-in values (7a-C-004, my call)

Settled on 2026-12-24 by the site audit fixes. One visually hidden status line, on the page from the start, says each trip added or deleted, and each stop and journal entry added, updated, or deleted. The line under the lede stops saying the trips are saved once the browser refuses a save. The browser refuses a trip name of only spaces with its own message, and a long name wraps in the trip header.

Updated on 2026-12-24 after a review of those fixes. Every delete here is `ConfirmRemove`, so a double click only asks, and more than one row can be asking at once. Pressing Edit while the form holds unsaved typing, or Add a stop on another day while it holds a changed edit, puts that typing aside and says so over the form, and it comes back once the open one is saved or canceled. A new stop's typing moves with the form to the day pressed. Typing set aside lasts only as long as the page stays open. When another tab has deleted the stop or entry being edited, Save says so in the form, keeps the typing, and becomes Add. Cancel hands focus to the button beside it, to the form's heading when typing comes back, or to New trip.
