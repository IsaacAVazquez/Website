# Flight Tracker

**Last updated:** 2026-12-24

`/flight-tracker` is a flight log that fills itself in. You give it a flight number and a
date and it looks up what happened in the US Department of Transportation's on-time
records, then maps and adds up everything you've saved. It runs on free sources with no
API key.

## What it can and can't show

Past flights come from the DOT's Marketing Carrier On-Time Performance files, which cover
domestic flights sold by ten US airlines (AA, AS, B6, DL, F9, G4, HA, NK, UA, and WN),
including the ones their regional partners fly.
International flights, foreign airlines, and small US carriers aren't in them, and neither
is anything before the first packed month. Those flights are added by hand or imported.
The DOT posts a month six to seven weeks after it ends, so a flight from last week can be
logged now and filled in later with the Check the records button on the log.

There are no gates, no revised departure times, no push alerts, and no look at where the
inbound plane is. I found no free source for any of them. The live position comes from
volunteer receivers, so a plane over the ocean or a remote area reads as not heard.

## Data

`scripts/buildFlightHistory.ts` (`npm run update:flight-history`) builds everything under
`public/data/flights/`, all of it gzipped JSON the browser unpacks itself.

| Path | Holds | Source |
| --- | --- | --- |
| `history/<month>/<airline>-<thousand>.json.gz` | Every scheduled flight in the month, one array per column | DOT, public domain |
| `summary/<airline>-<thousand>.json.gz` | The last 12 packed months for each flight number and route | the files above |
| `airports.json.gz` | Name, city, country, position, time zone, ICAO code | OurAirports, public domain, with time zones from mwgg/Airports, MIT |
| `aircraft.json.gz` | Type and year built for tails in the records | Mictronics through tar1090-db, ODC-By |
| `airlines.json.gz`, `routes/<airline>.json.gz` | Airline codes and worldwide routes by flight number | vradarserver/standing-data, CC0 |
| `outlines.json.gz` | Land, country, and state lines for the map | Natural Earth, public domain, cut down once by hand and not rebuilt |

`src/data/flightHistorySnapshot.json` is the manifest. It names the packed months, the last
day covered, and which thousands each airline's flight numbers fall in, so the page never
asks for a file that isn't there.

A month is about 3.4 MB. A refresh adds one, and it also rewrites the 3 MB of summaries
and whichever tables changed. Nothing drops old months.

The builder stops and writes no manifest when a month has under 400,000 rows, when an
airport code has no match, when under 80% of tails match an aircraft, or when the newest
month is more than 120 days old. To backfill, name months and then run it bare:

```bash
npm run update:flight-history -- 2024-09 2024-10
npm run update:flight-history
```

## Reading the records

Delays are gate to gate and in minutes. Early is negative, and late means 15 minutes or
more, which is the DOT's own line. The cause is the largest of the five shares the DOT
reports for a late arrival. A cancelled flight counts as scheduled and is left out of the
arrival figures, and so is a diverted one. A diverted flight counts the airport it was sent
to, and its destination too when the DOT has an arrival delay for it, since the DOT gives
one only when the flight went on. In the 24 months packed on 2026-12-21 that was 39,328 of
44,445 diverted flights.

A route needs five scheduled flights in the last 12 months before it gets a record. Hours
in the totals use the actual gate times when both are known, the schedule when they
aren't, and an estimate from distance when there is neither, and the page says when it
estimated. Miles are great-circle distance.

## The log

The log saves in the browser under `flight_log_v1` through `useBrowserRecord`.
`decodeLog` in `src/lib/flightLog/log.ts` drops a row it can't read and keeps the rest.
When a DOT record fills in a saved flight, anything already entered stays, except the
status, which follows the DOT.

A flight moves from Coming up to Flown, and into the totals, when its scheduled departure
passes on the clock at its airport (`hasLeft` in `src/lib/flightLog/stats.ts`). A flight with
no departure time, or from an airport with no time zone on file, moves at the start of its
date on the visitor's clock.

Each result prints beside the control it came from. A removed flight leaves an Undo in its
place in the list. Remove every flight asks first, and its Undo prints under the import and
export buttons. An Undo stays until the next add, import, or removal, or until the page
reloads. A file the page can't read or that is over 5 MB changes nothing, so it leaves the
Undo there.

`src/lib/flightLog/csv.ts` imports Flighty and Flightradar24 exports and this page's own.
The Flighty and Flightradar24 layouts follow two open source importers (AirTrail and
timelinize) and haven't been checked against a real export. A booking reference in the
file is not saved. The page's own export goes through `escapeCsvValue`, which puts an
apostrophe in front of text a spreadsheet would run as a formula, and importing that file
takes the apostrophe back out.

## Live routes

`/api/flights/live` asks adsb.lol (ODbL) for one callsign. That feed allows 500 calls a
day, so the CDN and a record in Netlify Blobs share each answer for two minutes, and the
page asks every four minutes, only while a plane is being heard. A second tab on the same
flight mostly finds the first one's answer, so two cost about what one does. Before each call the route
spends from a shared budget of 450 a day (UTC), and one client can spend 200 of those,
which follows a plane for 13 hours and 20 minutes. Once either runs out the route answers
503, and the page says it can't tell whether the plane is in the air. `/api/flights/conditions` asks the FAA for delay events
and the National Weather Service for the latest report at up to two airports. When either
source fails, its half is `null` and the page says so instead of reporting no delays.

## The look up

Try again sends a failed request again, and so does pressing Look up on the same flight.
`readTable` in `src/lib/flightLog/reference.ts` forgets a request that failed, so only the
missing files are asked for. Both also ask the FAA and weather feeds again. A longer range of
days leaves the shorter one up, marked with the months it covers, until the longer one is in,
and a flight with no days in the shorter range still offers the longer one.

What the look up prints comes and goes with the view, so one status element outside it
(`said` in `flight-tracker-client.tsx`) reads out that a flight is loading, loaded, or failed.

## Tests

`src/lib/flightLog/__tests__/flightLog.test.ts` covers the packing, the log, the totals,
and the imports, `src/app/flight-tracker/__tests__/flight-tracker.test.tsx` covers the look
up's retry and ranges, both removes, a flight added by hand, a refused file, and the map's
selection and touch,
`src/app/api/flights/__tests__/route.test.ts` covers both routes, and
`e2e/flight-tracker.spec.ts` runs the page against the committed records.
