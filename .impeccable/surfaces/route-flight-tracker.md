---
version: 1
slug: "route-flight-tracker"
primary_target: "route:/flight-tracker"
related_targets: ["src/app/flight-tracker/flight-tracker-client.tsx","src/app/flight-tracker/flight-tracker.css","src/app/flight-tracker/FlightMap.tsx","src/app/flight-tracker/LookUpView.tsx","src/app/flight-tracker/StatsView.tsx","src/lib/flightLog/log.ts"]
---

# Flight Tracker surface brief

Written on 2026-12-21 with the route.

Scope. The `/flight-tracker` route, with its Log, Totals, and Look up views. The saved log, the packed DOT records, and the free sources' limits are in `docs/FLIGHT_TRACKER.md`.

Visitor mode. Operate. The visitor types a flight number and a date, and the page tells them what happened.

Genre. An aeronautical chart with a logbook beside it. Flighty is the product people will compare it to, and its dark glass cards are what this doesn't copy.

## Decisions

The map is the memorable thing. It bleeds off the window's right edge and holds still while the log scrolls from 1000px, sits above the flights on anything narrower, and draws each route as a magenta line, which is how a chart and a cockpit display draw the course. Magenta is also the one action colour. Chart blue is for airports, arrivals on time, and counts in Totals, and orange is for a late arrival or a problem on the form.

Each flight's outcome is a course deviation needle, the cockpit instrument that shows how far off course a plane is. Left is early, right is late, a dot is 15 minutes, and the needle stops at an hour. The words beside it say the same thing, so nothing rests on the drawing or on colour.

B612 is the one added typeface, on this route only. Airbus commissioned it for cockpit screens.

`.ft-root` declares `--ft-*` in light and dark and redeclares the `--c97-*` tokens the frame reads. Text contrast passed `scripts/contrastSweep.mjs` in both themes on all three views on 2026-12-21, and the three data colours passed a colour vision check on each surface.

The page opens on a sample log of real DOT flights, so the map isn't empty, and says so in one line. The sample goes away with the first saved flight and never saves itself.

Settled 2026-12-24. Each result prints beside the control it came from, so a removed flight leaves its Undo in its own place in the list. Rows off screen are skipped with `content-visibility`, which clips a row to its own box, so `overflow-clip-margin` gives the focus ring its 6px and a browser without that property draws every row. Turning the skipping off only while a row had focus lost the first mouse click on that row in Safari's engine. A long plane name wraps on a phone, and no row cuts it off. A touched route's note stays on the map after the finger lifts, until the next touch, and the line about the log being saved here goes when the browser refuses to save it. On paper the map is a 380px band. The drawing is made again at 650 by 380 just before the print, so the airport codes stay readable, and the past flights leave off their Add to log column.

## Cut, and not to be restored

A hero sheet, stat tiles over the map, a card around each flight, a boarding pass graphic, an animated plane on a saved route, and any gate, terminal, or alert, since no free source carries them.
