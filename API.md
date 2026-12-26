# API Reference

Current API route inventory for the app.

**Last updated:** 2026-12-25

---

## Route inventory

### System and freshness ledger

| Route | Methods | Notes |
|------|---------|-------|
| `/api/data-revisions` | GET | Uncached (`no-store`) revision and freshness ledger used to verify production publication |

### Fantasy football

| Route | Methods | Notes |
|------|---------|-------|
| `/api/fantasy-data` | GET | Snapshot-backed redraft rankings read from `public/data/fantasy/{ppr,half_ppr,standard}.json`. Optional `?scoring=` (`ppr`, `half_ppr`, or `standard`, plus aliases such as `half` and `std`; default `ppr`), `?position=` (`overall`, `qb`, `rb`, `wr`, `te`, `flex`, `k`, or `dst`; default `overall`), and `?all=true` for the whole snapshot (`false` is the default), with a 400 for any other value. 10 requests a minute per IP and user agent |

### Investments

| Route | Methods | Notes |
|------|---------|-------|
| `/api/investments/quotes` | GET | Finnhub quote proxy for the investments UI. `?symbols=` takes up to 25 comma-separated symbols, and only symbols listed in `public/data/investments/index.json` are priced. 7 requests a minute per IP, and 50 Finnhub calls a minute for the whole site (`FINNHUB_CALLS_PER_MINUTE`). One client can spend 45 of those, and a request that asks for more gets what is left. A symbol that is refused gets its last shared quote if it was fetched within ten minutes, with the original `asOf` and `isFallback: true`, or an error, and `rateLimited` is true. A response with every quote filled caches for 30 seconds, and one with a failed, unlisted, or rate-limited symbol is `no-store` |

### Sports dashboards

| Route | Methods | Notes |
|------|---------|-------|
| `/api/golf/players/[playerId]` | GET | Golf player detail payload from the committed golf snapshot |
| `/api/formula-1/meetings/[meetingId]` | GET | Formula 1 meeting detail payload from the committed Formula 1 snapshot |
| `/api/premier-league/teams/[teamId]` | GET | Snapshot-backed Premier League club drilldown payload |
| `/api/la-liga/teams/[teamId]` | GET | Snapshot-backed La Liga club drilldown payload |
| `/api/mlb/teams/[teamId]` | GET | Snapshot-backed MLB team drilldown payload |
| `/api/nba/teams/[teamId]` | GET | Snapshot-backed NBA team drilldown payload |
| `/api/nfl/teams/[teamId]` | GET | Snapshot-backed NFL team drilldown payload |
| `/api/world-cup/teams/[teamId]` | GET | Snapshot-backed World Cup team drilldown payload, keyed by lowercased team slug |

### Civic / transit / geo

| Route | Methods | Notes |
|------|---------|-------|
| `/api/bay-area-transit/summary` | GET | BART catalog plus request-time advisories, elevator status, and a count of the departures on every station board (`trainsTracked`, where one train counts once per board), with snapshot fallback. The departure boards themselves come from the station route |
| `/api/bay-area-transit/stations/[stationId]` | GET | Request-time station board with snapshot fallback, keyed by lowercased BART abbreviation |
| `/api/earthquake-pulse/summary` | GET | Request-time USGS earthquake summary with checked-in last-good fallback |

### Flights

| Route | Methods | Notes |
|------|---------|-------|
| `/api/flights/live` | GET | `?callsign=UAL1741`. Where a plane is now, from adsb.lol, or `position: null` when no receiver hears it. Cached two minutes. The whole site can spend 450 adsb.lol calls a day and one client 200, and past either the route answers 503 with `no-store` |
| `/api/flights/conditions` | GET | `?airports=KSFO,KJFK`, one or two ICAO codes. FAA delay events and the latest weather report at each, and either half can come back `null` when its source fails. Cached two minutes |

### MBA internship notifications and job search

| Route | Methods | Notes |
|------|---------|-------|
| `/api/mba-jobs` | GET | Aggregates MBA-relevant and tech PM postings across Greenhouse, Lever, Ashby, SmartRecruiters, and direct-HTML job boards (plus optional Adzuna external leads). `src/constants/mba-companies.ts` tracks 59 companies, 48 actively fetched (37 Greenhouse, 7 Ashby, 2 SmartRecruiters, 1 Lever, 1 direct-HTML; 11 manual catalog entries); filters via `src/lib/mba-job-matching.ts`; accepts optional `?companies=` (an unknown id returns 400) and `?external=on` (Adzuna leads, which need `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`); 30 requests a minute per IP, and a fresh success caches at the CDN for up to 30 minutes, until its oldest board is due again, while a stale or failed answer is `no-store`. An answer is stale when any board it asked for was held back by the site's budget or more than half of them failed. `fetchedAt` is the date of the oldest board that answered, and in a stale answer the date of the oldest roles in it. Each server process fetches a board once per 30 minutes whatever set of companies is asked for, saves it for the others, and reads what they saved before it fetches. A failed board is asked again after 30 minutes, or after 2 when the answer was stale. The whole site fetches at most 288 boards per 10 minutes, and past that the saved roles answer, marked stale, or a 503 when nothing is saved. The Adzuna search is one saved result every process shares, searched at most once per half hour |
| `/api/job-search` | GET, PUT | Development only, and only for a server started with `npm run dev` and a request from this machine (404 otherwise, including production). Reads and writes `private/job-search/pipeline.json` or `candidates.json` (`?file=`) with a content-hash revision, 409 conflict detection, and a 503 when another writer holds the shared write lock, enabling bidirectional sync between the local tracker and job search skills |

### Content and utilities

| Route | Methods | Notes |
|------|---------|-------|
| `/api/newsletter/subscribe` | POST | Takes `{ email, source }` as JSON from this site's own origin and emails a confirmation link through Resend. It creates no contact. Needs `RESEND_CONTACTS_API_KEY` and `RESEND_FROM_EMAIL`. Answers 415 for another content type and 403 for another origin |
| `/api/newsletter/confirm` | POST | Takes `{ token }` from the link in that email and creates or resubscribes the Resend contact, inside `RESEND_NEWSLETTER_SEGMENT_ID` when it is set. Answers 400 for a missing, altered, or expired token |
| `/api/news-pulse` | GET | News Pulse article summary data and bounded public headline observation history |
| `/api/spacex/summary` | GET | SpaceX Mission Control summary payload |
| `/api/spacex/launches` | GET | SpaceX launch list payload. Optional `?status=` (`upcoming` or `past`; default `upcoming`) and `?limit=` from 1 to 100 |
| `/api/spacex/launches/[id]` | GET | SpaceX launch detail payload |
| `/api/rss` | GET | RSS 2.0 feed of every published post, built once per deploy (`force-static`) |
| `/api/search` | GET | Limited search endpoint, not a full site search. Takes `?q=`, `?type=` (`project`, `post`, or `page`), `?category=`, and `?limit=` (1 to 100, default 50). A query is cut to 200 characters and 24 different words. 120 requests a minute per IP |

---

## Important API notes

### Search limitations

`/api/search` indexes the full text of every published blog post, the case studies in `src/constants/caseStudies.ts` (categorized through `toolCategories.ts`), and a short table of pages with no case study. A few exact queries also pin a hand-written answer to the top of an unfiltered search, listed under "Hidden search answers" in `docs/EASTER_EGGS.md`. It should be documented honestly:

- useful for the existing UI
- guards against prototype property resolution (e.g. `constructor` query returns no corrupted answer) via `Object.hasOwn`
- not a full site index, since it covers only part of each case study (title, description, role, tools, metrics, and overview summary) and none of the dashboards' data, so it is not a reliable source of truth for project content

### Investments routes

The current investments implementation is not a single generic `/api/investments` endpoint.

The live pattern is:

- `/api/investments/quotes`

The research index and the per-symbol snapshots have no API route. The investments page reads the index from `public/data/investments/` on the server, and the browser fetches `/data/investments/index.json`, `/data/investments/<SYMBOL>/snapshot.json`, and, for Before You Buy, `/data/investments/<SYMBOL>/prices.json` as static files.

The sports, transit, and earthquake routes are separate from the investments surface:

- `/api/premier-league/teams/[teamId]`
- `/api/la-liga/teams/[teamId]`
- `/api/mlb/teams/[teamId]`
- `/api/nba/teams/[teamId]`
- `/api/nfl/teams/[teamId]`
- `/api/golf/players/[playerId]`
- `/api/formula-1/meetings/[meetingId]`
- `/api/world-cup/teams/[teamId]`
- `/api/bay-area-transit/summary`
- `/api/bay-area-transit/stations/[stationId]`
- `/api/earthquake-pulse/summary`

### Fantasy data

The live fantasy API surface is intentionally narrow:

- `/api/fantasy-data` reads the three redraft snapshots in `public/data/fantasy/` (`ppr.json`, `half_ppr.json`, and `standard.json`). The best ball and weekly boards in the same folder have no API route, and the browser fetches `/data/fantasy/best-ball.json` and `/data/fantasy/weekly.json` as static files
- scheduled fantasy refreshes happen through `.github/workflows/update-fantasy.yml`
- there are no live `/api/fantasy-pros-*`, `/api/data-manager`, `/api/data-metadata`, `/api/sample-data`, or `/api/scheduled-update` routes in the current app tree

## Common response shapes

There is no single strict global response contract across every route. Most routes return their payload as the top-level JSON object, and only `/api/fantasy-data` and the two `/api/newsletter` routes wrap a success in a `success` flag. The fields that recur across those wrappers and the error responses are:

```ts
{
  success?: boolean;
  data?: unknown;
  error?: string;
  message?: string;
}
```

Most failures carry an `error` string. `/api/mba-jobs` and `/api/news-pulse` report source failures in an `errors` array instead, and the newsletter routes answer with `{ success: false, message }`. Route-specific payloads vary and should be checked in the route file itself before making assumptions.

The snapshot-backed routes, meaning `/api/fantasy-data` and the team, golf, Formula 1, SpaceX, Bay Area transit, and earthquake routes, build their headers with `createSnapshotResponseHeaders` in `src/lib/snapshotResponse.ts`. A success carries `Cache-Control` with a durable `Netlify-CDN-Cache-Control` companion, `ETag`, `X-Data-Revision`, `X-Data-Source`, and `X-Data-Status`, plus `Last-Modified` and `X-Data-Source-As-Of` when the source time is known. The id-keyed drilldowns return 400 for a malformed id and 404 for a well-formed id the snapshot does not hold, and they send every error `no-store` so the CDN never keeps a failure. `/api/fantasy-data`, `/api/investments/quotes`, `/api/mba-jobs`, `/api/spacex/launches`, `/api/search`, and the two `/api/flights` routes also send `Netlify-Vary: query`, because Netlify's cache key for a route handler leaves out the query string unless a response asks for it. The quotes, job feed, search, and flight routes name the parameters they read, so an unknown parameter shares the cached copy.

The seven rate-limited routes are `/api/fantasy-data`, `/api/flights/live` and `/api/flights/conditions` (20 a minute each per IP), `/api/investments/quotes`, `/api/mba-jobs`, `/api/search`, and `/api/newsletter/subscribe`, which allows five attempts an hour per IP. `/api/newsletter/confirm` has the same limit on a count of its own. Each one counts requests in its own server process's memory, and the newsletter signup counts across processes too, and answers a request over the limit with 429, `Retry-After` and `X-RateLimit-*` headers, and a `{ error, message, retryAfter }` body.

---

## Source files

Use these as the actual source of truth:

- `src/app/api/data-revisions/route.ts`
- `src/app/api/fantasy-data/route.ts`
- `src/app/api/investments/quotes/route.ts`
- `src/app/api/golf/players/[playerId]/route.ts`
- `src/app/api/formula-1/meetings/[meetingId]/route.ts`
- `src/app/api/premier-league/teams/[teamId]/route.ts`
- `src/app/api/la-liga/teams/[teamId]/route.ts`
- `src/app/api/mlb/teams/[teamId]/route.ts`
- `src/app/api/nba/teams/[teamId]/route.ts`
- `src/app/api/nfl/teams/[teamId]/route.ts`
- `src/app/api/world-cup/teams/[teamId]/route.ts`
- `src/lib/teamRoute.ts` (`createTeamRouteHandler`, the shared handler behind the six team routes)
- `src/app/api/bay-area-transit/summary/route.ts`
- `src/app/api/bay-area-transit/stations/[stationId]/route.ts`
- `src/app/api/earthquake-pulse/summary/route.ts`
- `src/app/api/newsletter/subscribe/route.ts`
- `src/app/api/newsletter/confirm/route.ts`
- `src/app/api/news-pulse/route.ts`
- `src/app/api/spacex/summary/route.ts`
- `src/app/api/spacex/launches/route.ts`
- `src/app/api/spacex/launches/[id]/route.ts`
- `src/app/api/mba-jobs/route.ts`
- `src/app/api/job-search/route.ts`
- `src/app/api/rss/route.ts`
- `src/app/api/search/route.ts`

---

## Related docs

- `ARCHITECTURE.md`
- `DEVELOPMENT.md`
- `docs/ai-context/API-ROUTES.md`
- `docs/ai-context/DATA-PIPELINE.md`
