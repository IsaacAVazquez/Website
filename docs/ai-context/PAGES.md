# Pages (AI context)

Fast route reference for the current app.

**Last updated:** 2026-11-24

---

## Live route inventory

| Route | File | Render pattern |
|------|------|----------------|
| `/` | `src/app/page.tsx` | Server page -> `Catalog97Home` |
| `/about` | `src/app/about/page.tsx` | Server page -> `Catalog97About` |
| `/portfolio` | `src/app/portfolio/page.tsx` | Server page -> `Catalog97Portfolio` (four lead projects and the two career write-ups) |
| `/portfolio/[slug]` | `src/app/portfolio/[slug]/page.tsx` | Redirect stub, `permanentRedirect` to each case study's live tool, `notFound` otherwise |
| `/resume` | `src/app/resume/page.tsx` | Server page -> `Catalog97Resume` |
| `/contact` | `src/app/contact/page.tsx` | Server page -> `Catalog97Contact` |
| `/dashboards` | `src/app/dashboards/page.tsx` | Async server page -> `Catalog97Dashboards` client with the category filter and name search |
| `/accessibility` | `src/app/accessibility/page.tsx` | Server page |
| `/privacy` | `src/app/privacy/page.tsx` | Server page |
| `/newsletter/confirm` | `src/app/newsletter/confirm/page.tsx` | Server page -> `NewsletterConfirm`, noindex |
| `/writing` | `src/app/writing/page.tsx` | Server page -> `Catalog97Writing` client with search, sorting, filters, and topic links |
| `/writing/[slug]` | `src/app/writing/[slug]/page.tsx` | Async server page |
| `/writing/topics/[topic]` | `src/app/writing/topics/[topic]/page.tsx` | Async server topic hub page |
| `/investments` | `src/app/investments/page.tsx` | Server page -> `InvestmentsClient` |
| `/investments/before-you-buy` | `src/app/investments/before-you-buy/page.tsx` | Server page -> `BeforeYouBuyClient` |
| `/formula-1` | `src/app/formula-1/page.tsx` | Server page -> `Formula1Client` |
| `/fantasy-formula-1` | `src/app/fantasy-formula-1/page.tsx` | Server page -> `FantasyFormula1Client` |
| `/ai-dev-tools` | `src/app/ai-dev-tools/page.tsx` | Server page with filterable AI tool directory |
| `/frontier-models` | `src/app/frontier-models/page.tsx` | Server page backed by frontier model snapshot data |
| `/github-trending-pulse` | `src/app/github-trending-pulse/page.tsx` | Server page backed by GitHub trending snapshot data |
| `/premier-league` | `src/app/premier-league/page.tsx` | Server page -> `PremierLeagueClient` |
| `/la-liga` | `src/app/la-liga/page.tsx` | Server page -> `LaLigaClient` |
| `/mlb` | `src/app/mlb/page.tsx` | Server page -> MLB dashboard client |
| `/nba` | `src/app/nba/page.tsx` | Server page -> NBA dashboard client |
| `/nfl` | `src/app/nfl/page.tsx` | Server page -> NFL dashboard client |
| `/golf` | `src/app/golf/page.tsx` | Server page -> golf dashboard client |
| `/earthquake-pulse` | `src/app/earthquake-pulse/page.tsx` | Server page -> earthquake dashboard client |
| `/world-cup-2026` | `src/app/world-cup-2026/page.tsx` | Server page -> World Cup dashboard client |
| `/bay-area-transit` | `src/app/bay-area-transit/page.tsx` | Server page -> BART dashboard client |
| `/tech-startup-tracker` | `src/app/tech-startup-tracker/page.tsx` | Server page -> startup tracker client |
| `/march-madness-2026` | `src/app/march-madness-2026/page.tsx` | Async server page -> `MarchMadnessClient` |
| `/news-pulse` | `src/app/news-pulse/page.tsx` | Server page -> `NewsPulseClient` |
| `/spacex-mission-control` | `src/app/spacex-mission-control/page.tsx` | Server page -> SpaceX client dashboard |
| `/polling-aggregator` | `src/app/polling-aggregator/page.tsx` | Async server page -> `PollingAggregatorClient` |
| `/fintech-tools/budget-planner` | `src/app/fintech-tools/budget-planner/page.tsx` | Server page -> budget planner client |
| `/fintech-tools/interchange-iq` | `src/app/fintech-tools/interchange-iq/page.tsx` | Server page -> `InterchangeIQClient` |
| `/fintech-tools/rent-vs-buy` | `src/app/fintech-tools/rent-vs-buy/page.tsx` | Server page -> `RentVsBuyClient` |
| `/fintech-tools/offer-comparison` | `src/app/fintech-tools/offer-comparison/page.tsx` | Server page -> `OfferComparisonClient` |
| `/mba-internship-notifications` | `src/app/mba-internship-notifications/page.tsx` | Async server page -> `MBAJobsClient` (full-time and internship job search tracker with Feed, Pipeline, and Candidates views) |
| `/decision-lab` | `src/app/decision-lab/page.tsx` | Server page for decision-modeling content |
| `/food-map` | `src/app/food-map/page.tsx` | Server page for food map content |
| `/recipe-finder` | `src/app/recipe-finder/page.tsx` | Server page for recipe finder content |
| `/wine-cellar` | `src/app/wine-cellar/page.tsx` | Server page for wine cellar content |
| `/blackjack-trainer` | `src/app/blackjack-trainer/page.tsx` | Server page for the blackjack basic strategy trainer |
| `/museum-log` | `src/app/museum-log/page.tsx` | Server page for museum log content |
| `/travel` | `src/app/travel/page.tsx` | Server page -> `TravelPlannerClient` (browser-persisted planner) |
| `/travel-deals` | `src/app/travel-deals/page.tsx` | Server page -> `TravelDealLabClient` |
| `/flight-tracker` | `src/app/flight-tracker/page.tsx` | Server page -> `FlightTrackerClient` |
| `/score-pools` | `src/app/score-pools/page.tsx` | Async server page -> `ScorePoolsClient` |
| `/score-pools/tracker` | `src/app/score-pools/tracker/page.tsx` | Server page -> `TrackerClient` |
| `/score-pools/settings` | `src/app/score-pools/settings/page.tsx` | Server page -> `SettingsClient` |
| `/arcade` | `src/app/arcade/page.tsx` | Server page -> `ArcadeClient` |
| `/agent-build-index` | `src/app/agent-build-index/page.tsx` | Server page |
| `/enablement-assistant` | `src/app/enablement-assistant/page.tsx` | Server page -> `EnablementAssistantClient` |
| `/fantasy-football` | `src/app/fantasy-football/page.tsx` | Server page -> fantasy client UI |
| `/fantasy-football/tiers/[position]` | `next.config.mjs` | Permanent redirect to `/fantasy-football?position=:position&scoring=ppr` |
| `/fantasy-football/rb-tiers` | `next.config.mjs` | Permanent redirect to `/fantasy-football?position=rb&scoring=ppr` |
| `/fantasy-football/draft-tracker` | `src/app/fantasy-football/draft-tracker/page.tsx` | Server page |
| `/fantasy-football/mock-draft` | `src/app/fantasy-football/mock-draft/page.tsx` | Server page -> `MockDraftClient` |
| `/fantasy-football/trade-calculator` | `src/app/fantasy-football/trade-calculator/page.tsx` | Server page -> `TradeCalculatorClient` |
| `/fantasy-football/weekly` | `src/app/fantasy-football/weekly/page.tsx` | Async server page -> `WeeklyBoardClient` |
| `/fantasy-football/waivers` | `src/app/fantasy-football/waivers/page.tsx` | Async server page -> `WeeklyBoardClient` |
| `/fantasy-football/best-ball` | `src/app/fantasy-football/best-ball/page.tsx` | Async server page -> `BestBallClient` |
| `/fantasy-football/best-ball/draft-tracker` | `src/app/fantasy-football/best-ball/draft-tracker/page.tsx` | Async server page -> `BestBallDraftTrackerClient` |
| `/search` | `src/app/search/page.tsx` | Search UI page |
| `/now` | `src/app/now/page.tsx` | Current focus / status page |
| `/changelog` | `src/app/changelog/page.tsx` | Site changelog page |
| `/back-room/[discovery]` | `src/app/back-room/[discovery]/page.tsx` | Async server page for the five noindexed easter egg slugs in its `DISCOVERIES` map (`dynamicParams = false`, so any other slug is a 404) |
| `/teapot` | `src/app/teapot/route.ts` | Route handler (`GET`) that answers 418 with a plain text easter egg note, with no page or layout |

There is no `/admin` route; it and NextAuth were removed on 2026-10-02.

---

## Shared layout facts

- `src/app/layout.tsx` renders fonts, providers, the skip link, and `ConditionalLayout`
- `src/components/ConditionalLayout.tsx` has two branches
- the seven designed Catalog 97 routes (`/`, `/portfolio`, `/writing`, `/dashboards`, `/about`, `/resume`, `/contact`, listed in `src/constants/catalog97Nav.ts`) pass through untouched because their page components render `Catalog97Shell` themselves
- every other route is wrapped in `src/components/catalog97/Catalog97ToolShell.tsx`, which adds the build-note aside

Semantics:

- `Catalog97Shell` owns the only page-level `main` landmark on every route
- route files should not render another `main`
- every route should render one page-level `h1`

Footer behavior:

- both branches get the espresso footer from `Catalog97Shell`; there is no separate `Footer` component or footer variant

---

## Route-specific notes

### `/portfolio`

- server page calls `getPortfolioProjects()` and hands the project index to `Catalog97Portfolio` (`src/components/catalog97/Catalog97Portfolio.tsx`), a server component
- `Catalog97Portfolio` prints the first `WORK_LEAD_COUNT` (four) projects in `PORTFOLIO_PROJECT_ORDER` on a saffron band, the Juno and Civitech write-ups on a blue band, and one hero line pointing to `/dashboards` for the full inventory
- the project search, sort, and category filter left this route on 2026-10-19, and `/dashboards` is the only index now, where `classifyToolSlug` buckets every slug in `caseStudies.ts` so no project disappears when a filter is on
- entries should make role, problem space, and impact scannable before click-through
- `ProjectsContent.tsx` no longer exists, so do not document it

### `/writing`

- backed by `content/blog/`
- `Writing` is promoted in the main nav
- route should still be discoverable from portfolio-shell CTAs and cross-links

### `/resume`

- uses the shared shell now and should not drift into a disconnected visual language
- keep the content resume-first even when refreshing the presentation

### `/investments`

- route metadata presents it as a public investment research platform
- client shell lives in `src/app/investments/investments-client.tsx`
- the sibling route `/investments/before-you-buy` renders `BeforeYouBuyClient`, which compares two stock purchases of the same amount against an editable portfolio; `docs/BEFORE_YOU_BUY.md` covers it

### `/march-madness-2026`

- server entry provides metadata, breadcrumb/article/FAQ/sports structured data
- client route supports deep-linked state through query params

### `/premier-league`

- server entry provides metadata plus breadcrumb and sports-application structured data
- client route deep-links the table view (`?view=` `table`, `title-race`, `europe`, or `relegation`), the selected club (`?team=`), and the fixtures or scorers tab (`?detail=`) through `premier-league-state.ts`

### `/formula-1`

- server entry provides metadata plus breadcrumb and sports-application structured data
- client route supports deep-linked `overview`, `drivers`, `constructors`, and `calendar` views (`?view=`) and a selected race weekend (`?meeting=`) through query params

### `/fantasy-formula-1`

- server entry provides metadata plus breadcrumb and sports-application structured data
- client route deep-links the slate's sort (`?sort=` `value`, `projection`, `price`, or `form`) and focus (`?focus=` `drivers` or `constructors`); the `builder`, `assets`, and `rules` views were folded into one list on 2026-10-12, and an old `?view=` param is dropped
- lineup state is browser-local and scoped by season

### `/la-liga`

- server entry provides metadata plus breadcrumb and sports-application structured data
- client route deep-links the table view (`?view=` `table`, `title-race`, `europe`, or `relegation`), the selected club (`?club=`), and the fixtures or scorers tab (`?detail=`) through `la-liga-state.core.ts`

### `/fantasy-football`

- all eight fantasy routes render inside `src/app/fantasy-football/layout.tsx`, which sets the root of the fantasy kit (`src/components/fantasy/fantasy.css`) and the product bar that links them; `docs/FANTASY_FOOTBALL_KIT.md` is the kit's reference
- server shell (`page.tsx`) supplies metadata + structured data and hands deep-linked state to the `FantasyFootballClient` rankings board; sibling route `/fantasy-football/draft-tracker` is the manual draft tracker
- both surfaces read one FantasyPros snapshot through `useFantasySnapshot` (`/data/fantasy/{scoring}.json` with an `/api/fantasy-data` fallback); the watchlist (`fantasy-player-queue-v1`) is shared by both, private notes (`fantasy-player-notes-v1`, 280-char cap) are edited in either drawer, and the compare selection (`fantasy-compare-v1`, max 3) has its tray on the best ball board only
- rankings board: rows grouped under tier breaks that carry the tier's count, rank range, and average-rank cliff, an expert spread plot on each row, and one pinned block holding the toolbar and the column heads, with the deep-linkable position switch (overall/QB/RB/WR/TE/Flex/K/DST via `?position=`), the PPR/Half-PPR/Standard scoring switch (`?scoring=`), the consensus or VORP ranking method (`?ranking=`, `?teams=`), and per-board search (`?q=`), all managed by `fantasy-state.ts`
- rows window 40 at a time (the list extends itself on scroll from 1024px up, and a Load more button does it below that); when the snapshot carries a current attributed ADP source, rows add ADP and vs-ADP columns whose delta is toned only after 20 player selections and a gap larger than the published player-level ADP and expert variation; row click opens the board's own drawer (the rank line, the facts as a definition list, the market verdict, the spread plot, points per game, the neighbouring ranks, the queue toggle, the private note)
- shared components live in `src/components/fantasy/` with no `index.ts` (see `docs/ai-context/COMPONENTS.md` for the list); cross-surface stores live in `src/hooks/use{PlayerQueue,PlayerNotes,CompareTray}.ts` over `useLocalStorageString`, with key constants in `src/lib/fantasyLocal.ts`
- board math, formatting, and tooltip copy live in `src/lib/fantasyUtils.ts`; the pure draft signal engine (steals/reaches/position-runs) lives in `src/lib/draftAnalytics.ts`
- the draft tracker reuses the same snapshot, watchlist, notes, and shared drawer, adding exact starting-lineup settings, an advisory pick clock, multi-step undo/redo, per-team naming, CSV/recap-CSV/JSON export, and per-season state under `fantasy-draft-tracker-v3-<season>`

### Standalone data tools

- `/news-pulse` is a live route backed by `/api/news-pulse`
- `/spacex-mission-control` is a live route backed by `/api/spacex/*`
- `/polling-aggregator` is a live route that reads `getPollingSnapshot`, which serves the Netlify Blobs copy that `netlify/functions/refresh-polling.ts` writes every six hours, for up to 36 hours, and otherwise the committed `src/data/pollingSnapshot.json` that `update-polling.yml` refreshes daily
- `/mlb`, `/nba`, and `/nfl` are live sports dashboards backed by committed JSON snapshots (`src/data/{league}Snapshot.json`, read through a typed `.ts` wrapper beside each one since 2026-10-02) and matching `/api/{league}/*` routes
- `/golf` is a live sports dashboard backed by `src/data/golfSnapshot.json`, rebuilt by `npm run update:golf`
- `/world-cup-2026` is a live World Cup hub backed by `src/data/worldCupSnapshot.json` and `/api/world-cup/*`
- `/bay-area-transit` is a live BART dashboard backed by `src/data/bayAreaTransitSnapshot.json` and `/api/bay-area-transit/*`
- `/earthquake-pulse` is a live USGS earthquake monitor backed by `src/data/earthquakeSnapshot.json` and `/api/earthquake-pulse/summary`
- `/tech-startup-tracker` is a live curated startup funding tracker backed by `src/data/techStartupSnapshot.json`
- `/ai-dev-tools` and `/frontier-models` are live AI/knowledge surfaces, and `/frontier-models` reads `getFrontierModelsSnapshot`, which serves the Netlify Blobs copy that `netlify/functions/refresh-frontier-models.ts` writes daily, for up to three days, and otherwise the committed `src/data/frontierModelsSnapshot.json`
- `/decision-lab`, `/food-map`, `/recipe-finder`, `/wine-cellar`, `/museum-log`, `/travel`, `/travel-deals`, `/flight-tracker`, `/now`, and `/changelog` are live personal or utility surfaces
- `/fintech-tools/budget-planner`, `/fintech-tools/interchange-iq`, `/fintech-tools/rent-vs-buy`, and `/fintech-tools/offer-comparison` are live fintech tool routes, and `/fintech-tools` itself redirects to `/dashboards`
- `/mba-internship-notifications` is a live route backed by `/api/mba-jobs` that polls the Greenhouse, Lever, Ashby, SmartRecruiters, and direct-HTML job boards of the companies in `src/constants/mba-companies.ts` (companies marked `manual` are skipped and get a career page link instead) for full-time and internship tech PM and business roles (Feed, Pipeline with fit grading and interview rounds, Candidates review, dev-mode file sync), with the route name kept for its inbound links

### `/search`

- since 2026-10-09 the backing `/api/search` indexes the full text of every published article, every case study, and a hand-listed set of pages in its route file, but no dashboard data, so it is not full site search

---

## Redirect rules

Canonical routes:

- `/portfolio`, not `/projects`
- `/writing`, not `/blog`

See `REDIRECTS-AND-NAVIGATION.md` for the redirect table.
