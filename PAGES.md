# Page Architecture

Current route inventory and page ownership for the live app.

**Framework:** Next.js 16 App Router
**Last updated:** 2026-11-24

---

## Route Inventory

### Core portfolio routes

| Route | File | Notes |
|------|------|-------|
| `/` | `src/app/page.tsx` | Async server shell passing the featured projects (`getHomepageFeaturedCaseStudies`), the pinned job write-ups (`getHomepageProofOfWorkBlogPostPreviews`), and the snapshot readouts (`getSnapshotReadouts`) to `Catalog97Home` |
| `/about` | `src/app/about/page.tsx` | Renders `Catalog97About` |
| `/portfolio` | `src/app/portfolio/page.tsx` | Server shell passing the project index to `Catalog97Portfolio`, which renders the four lead projects and the two career write-ups and links to `/dashboards` for the full inventory |
| `/portfolio/[slug]` | `src/app/portfolio/[slug]/page.tsx` | Redirect stub. It generates a static param per case study and permanent-redirects each to its live tool, and any other slug is a 404. No case study template renders any more |
| `/dashboards` | `src/app/dashboards/page.tsx` | Catalog 97 index of the live data dashboards, browser-persisted tools, and calculators, grouped by `getLiveToolGroups` |
| `/resume` | `src/app/resume/page.tsx` | Renders `Catalog97Resume` |
| `/contact` | `src/app/contact/page.tsx` | Renders `Catalog97Contact` |
| `/accessibility` | `src/app/accessibility/page.tsx` | Accessibility statement |
| `/privacy` | `src/app/privacy/page.tsx` | What the site collects and where it goes, linked from the footer's site group after Accessibility |
| `/newsletter/confirm` | `src/app/newsletter/confirm/page.tsx` | The page the newsletter confirmation email links to. One button posts the link's token to `/api/newsletter/confirm`, and opening the page subscribes nobody. Noindex and out of the sitemap |

### Writing

| Route | File | Notes |
|------|------|-------|
| `/writing` | `src/app/writing/page.tsx` | Lists posts from `content/blog/` with search, sorting, curated filters, and canonical topic links |
| `/writing/[slug]` | `src/app/writing/[slug]/page.tsx` | Server-rendered article page |
| `/writing/topics/[topic]` | `src/app/writing/topics/[topic]/page.tsx` | Server-rendered hub for each curated writing topic (`getBlogTopicPage` in `src/lib/blog-config.ts`) |

### Investments, sports, and standalone data tools

| Route | File | Notes |
|------|------|-------|
| `/investments` | `src/app/investments/page.tsx` | Public investment research platform |
| `/investments/before-you-buy` | `src/app/investments/before-you-buy/page.tsx` | Before You Buy, a product concept that compares two stock purchases of the same amount against an editable portfolio (`BeforeYouBuyClient`, see `docs/BEFORE_YOU_BUY.md`) |
| `/march-madness-2026` | `src/app/march-madness-2026/page.tsx` | Metadata-driven bracket analysis with client UI |
| `/formula-1` | `src/app/formula-1/page.tsx` | Snapshot-backed Formula 1 season dashboard |
| `/fantasy-formula-1` | `src/app/fantasy-formula-1/page.tsx` | Snapshot-backed Fantasy Formula 1 team optimizer |
| `/ai-dev-tools` | `src/app/ai-dev-tools/page.tsx` | Filterable AI coding and agent tool directory |
| `/frontier-models` | `src/app/frontier-models/page.tsx` | Snapshot-backed frontier model tracker |
| `/github-trending-pulse` | `src/app/github-trending-pulse/page.tsx` | Snapshot-backed GitHub repository trend dashboard |
| `/agent-build-index` | `src/app/agent-build-index/page.tsx` | Daily read on public AI agent repositories gaining attention, ranked by seven-day star movement; reads the GitHub Trending snapshot through `getAgentBuildIndex` and carries the newsletter signup |
| `/premier-league` | `src/app/premier-league/page.tsx` | Snapshot-backed Premier League dashboard |
| `/la-liga` | `src/app/la-liga/page.tsx` | Snapshot-backed La Liga dashboard |
| `/mlb` | `src/app/mlb/page.tsx` | Snapshot-backed MLB dashboard |
| `/nba` | `src/app/nba/page.tsx` | Snapshot-backed NBA dashboard |
| `/nfl` | `src/app/nfl/page.tsx` | Snapshot-backed NFL dashboard |
| `/golf` | `src/app/golf/page.tsx` | Snapshot-backed PGA Tour leaderboard dashboard (`npm run update:golf`, refreshed by `update-golf.yml` every three hours Thursday through Sunday and once a day Monday through Wednesday) |
| `/earthquake-pulse` | `src/app/earthquake-pulse/page.tsx` | Global earthquake monitor that polls the USGS feed every five minutes through its summary route and falls back to the checked-in snapshot |
| `/world-cup-2026` | `src/app/world-cup-2026/page.tsx` | Snapshot-backed 2026 FIFA World Cup hub (groups, knockout bracket, schedule, venues) |
| `/score-pools` (+ `/tracker`, `/settings`) | `src/app/score-pools/page.tsx` | Exact-score prediction pool engine: market-calibrated scoreline model, expected-points pick sheet, tracker, and settings (`npm run update:score-pools`, 6-hourly refresh) |
| `/tech-startup-tracker` | `src/app/tech-startup-tracker/page.tsx` | Curated tech startup funding tracker (sector/stage, valuations, momentum) |
| `/bay-area-transit` | `src/app/bay-area-transit/page.tsx` | BART dashboard (street map of every line, station departures, advisories) that polls BART every minute through its summary route while the tab is visible and falls back to the checked-in snapshot |
| `/news-pulse` | `src/app/news-pulse/page.tsx` | News Pulse dashboard |
| `/spacex-mission-control` | `src/app/spacex-mission-control/page.tsx` | SpaceX Mission Control dashboard |
| `/polling-aggregator` | `src/app/polling-aggregator/page.tsx` | Snapshot-backed political polling dashboard |
| `/fintech-tools/budget-planner` | `src/app/fintech-tools/budget-planner/page.tsx` | Budget planner tool |
| `/fintech-tools/interchange-iq` | `src/app/fintech-tools/interchange-iq/page.tsx` | Interchange fee analyzer |
| `/fintech-tools/rent-vs-buy` | `src/app/fintech-tools/rent-vs-buy/page.tsx` | Rent vs buy calculator over a month-by-month net-worth model (`src/lib/rentVsBuy/*`, educational only) |
| `/fintech-tools/offer-comparison` | `src/app/fintech-tools/offer-comparison/page.tsx` | Offer comparison calculator for two or three job offers over a four year vest (`src/lib/offerComparison.ts`, pre-tax, saved in the browser under `offer_comparison_v1`) |
| `/mba-internship-notifications` | `src/app/mba-internship-notifications/page.tsx` | Full-time and internship job search tracker polling the public job boards of the tech companies in `src/constants/mba-companies.ts` for business and tech PM roles, with a career page link for the companies marked `manual` (Feed, Pipeline with fit grading and interview rounds, Candidates review, dev file sync) |
| `/decision-lab` | `src/app/decision-lab/page.tsx` | Decision-modeling sandbox |
| `/enablement-assistant` | `src/app/enablement-assistant/page.tsx` | Automation platform enablement assistant and program dashboard |
| `/food-map` | `src/app/food-map/page.tsx` | Food map |
| `/recipe-finder` | `src/app/recipe-finder/page.tsx` | Recipe finder |
| `/wine-cellar` | `src/app/wine-cellar/page.tsx` | Wine cellar |
| `/blackjack-trainer` | `src/app/blackjack-trainer/page.tsx` | Blackjack basic strategy trainer |
| `/museum-log` | `src/app/museum-log/page.tsx` | Museum visit log |
| `/travel` | `src/app/travel/page.tsx` | Browser-persisted travel planner (trips, day-by-day itineraries, journaling) via `useTravelPlanner` |
| `/travel-deals` | `src/app/travel-deals/page.tsx` | Travel Deal Lab: browser-persisted trip cost optimizer (booking-window timing, fare deal score, cash vs points, budget split) over a curated, unverified deals dataset |
| `/flight-tracker` | `src/app/flight-tracker/page.tsx` | Flight log that fills in past US flights from DOT on-time records, with a map, totals, and a look up by flight number. The log saves in the browser under `flight_log_v1` (`docs/FLIGHT_TRACKER.md`) |
| `/arcade` | `src/app/arcade/page.tsx` | Reactor, a neon synthwave reflex game and deliberate style experiment, and the first route to keep its own palette (see `STYLING.md`) |

### Fantasy football

All eight routes render inside `src/app/fantasy-football/layout.tsx`, which sets the root of the fantasy kit and renders the product bar that links them, and all eight are in `WIDE_TOOL_ROUTES`. The kit's reference is `docs/FANTASY_FOOTBALL_KIT.md`.

| Route | File | Notes |
|------|------|-------|
| `/fantasy-football` | `src/app/fantasy-football/page.tsx` | FantasyPros consensus board (`fantasy-football-client.tsx`): rows grouped under tier breaks that carry the tier's count, rank range, and average-rank cliff, an expert spread plot on each row, a pinned block holding the toolbar (position switch, scoring, ranking method, search, and the queue filter) over the column heads, windowed rendering, ADP and vs ADP columns when the ADP source allows them, and the board's own player drawer with the neighbouring ranks, the queue toggle, and a private note. State lives in `?position=`, `?scoring=`, `?ranking=`, `?teams=`, and `?q=` |
| `/fantasy-football/best-ball` | `src/app/fantasy-football/best-ball/page.tsx` | Contest-aware best ball rankings, strategy notes, Underdog ADP, and Week 17 opponent context |
| `/fantasy-football/best-ball/draft-tracker` | `src/app/fantasy-football/best-ball/draft-tracker/page.tsx` | Best ball room tracker with contest-specific recommendations, roster construction, room-relative Draft Outlook, published BBM field economics, and user-entered expected return math |
| `/fantasy-football/tiers/[position]` | `next.config.mjs` | Redirects to the canonical fantasy board with query parameters |
| `/fantasy-football/rb-tiers` | `next.config.mjs` | Redirects to the canonical RB board with query parameters |
| `/fantasy-football/draft-tracker` | `src/app/fantasy-football/draft-tracker/page.tsx` | Redraft room tracker with roster pressure, room-relative Draft Outlook, draft-slot context, and user-entered expected return math |
| `/fantasy-football/trade-calculator` | `src/app/fantasy-football/trade-calculator/page.tsx` | One-QB redraft trade estimate with league-size replacement lines and browser-local player selections. Before the season it prices players on overall expert consensus and reliable mock-draft ADP, and from Week 1, when the weekly snapshot carries a rest-of-season board, on that board and this season's points-over-replacement rank |
| `/fantasy-football/mock-draft` | `src/app/fantasy-football/mock-draft/page.tsx` | Mock draft simulator: rehearse the early rounds of a one-QB draft against a seeded room that picks from the consensus board and market ADP, then sim to the end for the board grid and value report |
| `/fantasy-football/weekly` | `src/app/fantasy-football/weekly/page.tsx` | In-season weekly FLEX and QB consensus board, printed in tiers computed from the published averages; reports a not-published state until Week 1 |
| `/fantasy-football/waivers` | `src/app/fantasy-football/waivers/page.tsx` | In-season waiver targets (rank percentile minus rostered percentage) read from the same weekly snapshot through the shared weekly client |

### Utility

| Route | File | Notes |
|------|------|-------|
| `/search` | `src/app/search/page.tsx` | Noindexed search UI over `/api/search`, which indexes the articles, the case studies, and a hand-listed set of pages but no dashboard data |
| `/now` | `src/app/now/page.tsx` | Current focus / status page |
| `/changelog` | `src/app/changelog/page.tsx` | Site changelog built from the dated MDX entries in `content/changelog/` (`src/lib/changelog.ts`), which are separate from the root `CHANGELOG.md`, where `changelog-on-merge.yml` appends a dated bullet for each merged pull request without the `skip-changelog` label |
| `/back-room/[discovery]` | `src/app/back-room/[discovery]/page.tsx` | Five noindexed easter egg pages (`receipt`, `transit`, `gallery`, `1997`, `registration`) from `generateStaticParams`, with any other slug a 404. The footer links the receipt and the registration mark, and `docs/EASTER_EGGS.md` covers how each is found |
| `/teapot` | `src/app/teapot/route.ts` | Easter egg route handler that answers HTTP 418 with a short plain text note. It has no page, so the sitemap, which walks `page.tsx` files, leaves it out (`docs/EASTER_EGGS.md`) |

---

## Redirects And Canonical Paths

Do not create these as real app routes:

- `/projects` -> `/portfolio`
- `/work` -> `/portfolio`
- `/blog` -> `/writing`
- `/blog/:slug` -> `/writing/:slug`

Fantasy shortcut and typo redirects also live in `next.config.mjs`, along with the retired portfolio slugs, `/fintech-tools` -> `/dashboards` (the fintech tools have no index page), and the feed, contact, and résumé aliases. `docs/ai-context/REDIRECTS-AND-NAVIGATION.md` lists them all.

---

## Shell Behavior

### Global shell

- `src/app/layout.tsx` renders the shared fonts, providers, and skip link, then `ConditionalLayout`
- `src/components/ConditionalLayout.tsx` wraps all page content and picks one of two branches, described below

### Catalog 97 routes and the tool shell

- `/`, `/portfolio`, `/writing`, `/dashboards`, `/about`, `/resume`, and `/contact` are the seven designed routes in `src/constants/catalog97Nav.ts`. Each page renders its own `Catalog97Shell`, and `ConditionalLayout` passes them through untouched
- every other route is wrapped in `src/components/catalog97/Catalog97ToolShell.tsx`, which is `Catalog97Shell` plus the build-note aside
- `Catalog97Shell` owns the header, the only page-level `main`, and the espresso footer, so there is one footer on every route. The old `Footer.tsx` and its variants were deleted on 2026-09-16
- see `AGENTS.md` for the full shell description

---

## Important Page Notes

- `Writing` is a live route and a top-level nav item
- `/march-madness-2026` is a first-class route and should be documented anywhere route inventories or SEO coverage are described
- `/formula-1` is a live off-nav Formula 1 dashboard
- `/fantasy-formula-1` is a live off-nav Fantasy Formula 1 optimizer
- `/premier-league`, `/la-liga`, `/mlb`, `/nba`, `/nfl`, `/golf`, and `/world-cup-2026` are live off-nav sports data dashboards
- `/bay-area-transit` is the live off-nav Bay Area civic transit dashboard, `/earthquake-pulse` is the live USGS earthquake monitor, and `/tech-startup-tracker` is a live curated startup funding tracker
- `/ai-dev-tools`, `/frontier-models`, `/decision-lab`, `/enablement-assistant`, `/news-pulse`, `/github-trending-pulse`, `/agent-build-index`, `/spacex-mission-control`, `/polling-aggregator`, `/score-pools`, `/investments/before-you-buy`, `/mba-internship-notifications`, and `/fintech-tools/*` are live standalone tool surfaces even though they are not promoted in the global header
- `/food-map`, `/recipe-finder`, `/wine-cellar`, `/museum-log`, `/travel`, `/travel-deals`, `/flight-tracker`, `/now`, and `/changelog` are live personal or utility surfaces
- `/search` exists, and since 2026-10-09 `/api/search` indexes the full text of every published article, every case study, and a hand-listed set of pages, but it indexes no dashboard data, so it is not full site search
- `/back-room/[discovery]` holds the five easter egg pages, which are noindexed and left out of the sitemap
- there is no `/admin` page; it and NextAuth were removed on 2026-10-02

---

## Metadata Pattern

Most routes build their metadata with `constructMetadata(...)` from `src/lib/seo.ts`:

- static and query-driven pages export its result as `metadata`
- `/writing`, `/writing/[slug]`, `/writing/topics/[topic]`, and `/changelog` export a Next.js `generateMetadata` function that returns it, and `/back-room/[discovery]` returns a plain noindexed object from its own `generateMetadata`

Structured data is added route-by-route with `StructuredData` and `AIStructuredData`.
