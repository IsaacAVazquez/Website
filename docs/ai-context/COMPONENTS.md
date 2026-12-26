# Components (AI context)

Current component ownership reference.

**Last updated:** 2026-12-26

---

## Shared shell

| Component | File | Notes |
|----------|------|------|
| `ConditionalLayout` | `src/components/ConditionalLayout.tsx` | Picks the shell. The seven routes in `src/constants/catalog97Nav.ts` pass through and render `Catalog97Shell` themselves; every other route is wrapped in `Catalog97ToolShell` |
| `Catalog97Shell` | `src/components/catalog97/Catalog97Shell.tsx` | Header, the only page-level `main`, and the espresso footer, plus `VisitLedger` (`src/components/discoveries/`), which records each visit for the back room receipt |
| `Catalog97ToolShell` | `src/components/catalog97/Catalog97ToolShell.tsx` | `Catalog97Shell` plus the build-note aside from `projectBuildNoteLinks` |
| `Catalog97Header` | `src/components/catalog97/Catalog97Header.tsx` | Global nav built from `catalog97NavLinks` |
| `Providers` | `src/components/Providers.tsx` | Root provider wrapper |
| `FragmentLinkNavigation` | `src/components/navigation/FragmentLinkNavigation.tsx` | Mounted once by `Providers`. Follows same-page `#` links from the current address, so Firefox does not load the page again after a route rewrote its URL, and keeps the router's state on the entry it makes, so Back returns to the page |
| `FragmentScrollOnLoad` | `src/components/navigation/FragmentScrollOnLoad.tsx` | Mounted once by `Providers`. Lands a fresh load on the element its URL fragment names and holds it there while the page settles, since React reveals a streamed route after the browser has looked the fragment up |
| `RouteErrorBoundary` | `src/components/RouteErrorBoundary.tsx` | Shared error fallback rendered by the root `src/app/error.tsx` and by `src/app/global-error.tsx` |
| `RouteLoadingState` | `src/components/RouteLoadingState.tsx` | The matching loading band, rendered by every `loading.tsx` outside the eight fantasy football routes, which use `FantasyLoadingState` |
| `ProjectBuildNote` | `src/components/ProjectBuildNote.tsx` | The build-note aside `Catalog97ToolShell` adds for a route listed in `projectBuildNoteLinks`, with its prose in `projectBuildNoteContent.ts` |
| `NotFoundNote` | `src/components/NotFoundNote.tsx` | The line the 404 (`src/app/not-found.tsx`) prints for a few addresses people type on purpose or that scanners try, listed in `docs/EASTER_EGGS.md` |

---

## Portfolio and homepage

The seven designed routes each render one page component from `src/components/catalog97/`.

| Route | Component |
|------|-----------|
| `/` | `Catalog97Home` |
| `/portfolio` | `Catalog97Portfolio` |
| `/writing` | `Catalog97Writing` |
| `/dashboards` | `Catalog97Dashboards` |
| `/about` | `Catalog97About` |
| `/resume` | `Catalog97Resume` |
| `/contact` | `Catalog97Contact` |

`Catalog97Primitives.tsx` holds the shared `Catalog97Slot` image field, and `Catalog97Plate` was deleted from it on 2026-09-24. `Catalog97Collage.tsx` draws the home page's dashboards board, and `projectPlates.ts` maps a project slug to its riso plate for Home and Work. Tool routes open on their own root, since `SectionIntro` was deleted on 2026-09-27 and `Catalog97ProjectHero` on 2026-10-12, once every project route owned its design.

The earlier homepage and portfolio components (`ModernHero`, `FeaturedWorkSection`, `PortfolioProjectCard`, `ThinkingPreview`, `ContactSection`, `About`, `ContactContent`, `ProjectsContent`, `WritingPreview`) no longer exist. See the root `COMPONENTS.md` and `AGENTS.md` for the wider component map.

---

## Writing and SEO

| Component | Role |
|----------|------|
| `StructuredData` | JSON-LD helper |
| `AIStructuredData` | AI-oriented structured data helper |
| `AuthorBio` | Writing article author block |
| `NewsletterSignup` | Email opt-in in `src/components/newsletter/`, rendered only on `/agent-build-index`, posting to `/api/newsletter/subscribe` |
| `NewsletterConfirm` | Confirm button in `src/components/newsletter/`, rendered only on `/newsletter/confirm`, posting to `/api/newsletter/confirm` |
| `ArticleEndMark` | The "-30-" button at the end of a post (`src/components/editorial/`), which says how long the reader took and names the next post |
| `ArticlePostscript` | The "-30-" that opens a note from the build in place of `ArticleEndMark` on the posts listed in `src/lib/articlePostscripts.ts` (`src/components/discoveries/`) |
| `ArticleCodeCopy` | Adds a Copy code button to each code block in a post and records the GA4 `code_copy` event (`src/components/analytics/`) |

---

## Investments

Primary investments components:

- `InvestmentsDashboard`
- `PortfolioHeroCard`
- `PortfolioStatsGrid`
- `PortfolioSummary`
- `HoldingsTable`
- `StockSearch`
- `AddStockForm`
- `AllocationChart`
- `ResearchAssetHeader`
- `ResearchOverview`
- `ResearchPosition`
- `ResearchSection`
- `ResearchWorkspace`
- `ComparisonTab`
- `PriceChartPanel`
- `FinancialStatementsPanel`
- `GrowthPanel`
- `ValuationRatiosPanel`
- `ProfitabilityPanel`
- `IndustryPanel`

Top-level ownership:

- `src/app/investments/investments-client.tsx` is the route shell
- it renders `InvestmentsDashboard` from `src/components/investments/InvestmentsDashboard.tsx`
- retirement planner UI lives in `src/components/investments/retirement/` on top of the pure engine in `src/lib/retirement/`

---

## Football dashboards

Shared components for `/premier-league`, `/la-liga`, `/mlb`, `/nba`, `/nfl`, and `/world-cup-2026` live in `src/components/football/`:

- `FixtureCard`
- `FixtureLedgerSection` (in `FixtureLedger.tsx`)
- `LeaderLedger`
- `SeedLadder` (in `SeedLadderPanel.tsx`)
- `DetailDrawer`, which the golf route opens its player detail in as well
- `DetailStatus`, the loading line and the Try again button inside the MLB, NBA, and NFL drawers, `ClubDrawer`, the Bay Area Transit departure board, and the schedules in `PersonalTeams`
- `LeagueTableBoard`, with `ResultsTape`, `GoalsPulseStrip`, `SegmentedTabs`, and `PointsLadder` (in `PointsLadderChart.tsx`)
- `ClubDrawer` and `DeferredClubDrawer`, the Premier League and La Liga club drawer, with `StatFascia` inside it
- `InfoChip`
- `CrestAvatar`, which loads ESPN's logos at three times their drawn size through `crestUrl`
- `TeamResultPill`
- `EmptyPanel`

Page-level clients live at `src/app/premier-league/premier-league-client.tsx`, `src/app/la-liga/la-liga-client.tsx`, `src/app/mlb/mlb-client.tsx`, `src/app/nba/nba-client.tsx`, `src/app/nfl/nfl-client.tsx`, and `src/app/world-cup-2026/world-cup-client.tsx`.

---

## Standalone data tools

- `src/app/news-pulse/*` plus `src/lib/newsPulseServer.ts`, which reads six outlets' RSS feeds at request time, and `src/lib/news-pulse-utils.ts`
- `src/components/spacex/*` plus `src/app/spacex-mission-control/*`
- `src/app/mlb/*`, `src/app/nba/*`, `src/app/nfl/*`, and `src/components/football/*`
- `src/app/golf/*` plus `src/data/golfSnapshot.json`
- `src/app/world-cup-2026/*` plus `src/data/worldCupSnapshot.json`
- `src/app/bay-area-transit/*` plus `src/data/bayAreaTransitSnapshot.json`
- `src/app/earthquake-pulse/*` plus `src/data/earthquakeSnapshot.json`
- `src/app/tech-startup-tracker/*` plus `src/data/techStartupSnapshot.json`
- `src/app/travel/*` plus `src/hooks/useTravelPlanner.ts`
- `src/app/polling-aggregator/*` plus `src/data/pollingSnapshot.json`
- `src/app/fintech-tools/budget-planner/*` plus `src/hooks/useBudgetPlanner.ts`
- `src/app/fintech-tools/interchange-iq/*`
- `src/app/mba-internship-notifications/*` (`MBAJobsClient`, `CandidatesView`, `ApplicationEditDialog`) plus `src/constants/mba-companies.ts` and `src/lib/mba-applications.ts`
- `src/app/formula-1/*` and `src/app/fantasy-formula-1/*` plus `src/data/formula1Snapshot.json`
- `src/app/frontier-models/*` plus `src/data/frontierModelsSnapshot.json`
- `src/app/ai-dev-tools/*`, whose curated data is `ai-dev-tools-data.ts` in the route folder
- `src/app/github-trending-pulse/*` plus `src/data/githubTrendingSnapshot.json`, which `src/app/agent-build-index/*` also reads, ranking it through `src/lib/agentBuildIndex.ts`
- `src/app/score-pools/*` plus `src/data/scorePoolsSnapshot.json`, `src/lib/scorePools/*`, and `src/hooks/useScorePools.ts`
- `src/app/fintech-tools/rent-vs-buy/*` plus `src/lib/rentVsBuy/*` and `src/hooks/useRentVsBuy.ts`
- `src/app/investments/before-you-buy/*` plus `src/lib/beforeYouBuy.ts`
- `src/app/decision-lab/*` and `src/app/enablement-assistant/*`, which keep their data in the route folder (`decision-lab-data.ts`, `enablement-data.ts`)
- `src/app/travel-deals/*` plus `src/data/travelDealsSnapshot.ts` and `src/lib/travelDeals.ts`
- `src/app/museum-log/*` plus `src/data/museumSnapshot.ts` and `src/hooks/useMuseumLog.ts`
- `src/app/wine-cellar/*` plus `src/hooks/useWineCellar.ts`
- `src/app/recipe-finder/*` plus `src/data/recipesSnapshot.ts`
- `src/app/food-map/*`, a curated map that saves a saved flag, a visited flag, and a note per place under `food-map-records-v1` (`foodPersonal.ts`)
- `src/app/march-madness-2026/*` (`march-madness-client.tsx`, with its data in `march-madness-data.ts`)
- `src/app/arcade/*`, the Reactor game in `ArcadeClient.tsx`, which keeps its high score in the browser
- `src/app/back-room/[discovery]/page.tsx` plus `src/components/discoveries/*`, the easter egg pages and parts listed in `docs/EASTER_EGGS.md`

---

## Fantasy football

The eight routes are one product inside `src/app/fantasy-football/layout.tsx`, which sets the kit's root (`ffb-root`), loads the product's typeface, and renders `FantasyProductBar`. The kit is `src/components/fantasy/fantasy.css`, each page or family of shared parts has an area sheet beside it (`fantasy-<area>.css`), and `docs/FANTASY_FOOTBALL_KIT.md` is the reference.

Route clients:

- `src/app/fantasy-football/fantasy-football-client.tsx`, the rankings board (rows under tier breaks with the average-rank cliff, an expert spread plot per row, a pinned toolbar over the column heads, windowing, and its own player drawer with the neighbouring ranks, the queue toggle, and a private note)
- `src/app/fantasy-football/draft-tracker/draft-tracker-client.tsx`, the redraft room (reuses the snapshot, the queue, and the shared drawer)
- `src/app/fantasy-football/draft-tracker/components/DraftSetup.tsx`, `DraftBoard.tsx`, `DraftClock.tsx`, `DraftRecapPanel.tsx`
- `src/app/fantasy-football/draft-tracker/components/DraftAnalyticsPanel.tsx`, live signals and the completion recap, backed by the pure `draftAnalytics` engine
- `src/app/fantasy-football/mock-draft/mock-draft-client.tsx`, the mock draft
- `src/app/fantasy-football/trade-calculator/trade-calculator-client.tsx`, the trade calculator, with `trade-package-fieldset.tsx`, `trade-player-combobox.tsx`, `trade-result-rail.tsx`, `trade-balance-scale.tsx`, and `trade-roster-impact.tsx`
- `src/app/fantasy-football/best-ball/best-ball-client.tsx`, the best ball board
- `src/app/fantasy-football/best-ball/draft-tracker/draft-tracker-client.tsx`, the best ball room, with `best-ball-draft-board.tsx`, `best-ball-recommendations.tsx`, `best-ball-build-panel.tsx`, and `best-ball-build-sheet.tsx`
- `src/app/fantasy-football/weekly/weekly-client.tsx`, the weekly board and waivers

Shared components in `src/components/fantasy/` (no `index.ts`, so each is imported by its file path):

- `FantasyProductBar`, the bar above every fantasy route that links the eight tools
- `FantasyRouteHeader` (+ `FantasySectionHeading`, `FreshnessParts`), the page head and the line of source dates
- `FantasyLoadingState`, the loading skeleton in all eight `loading.tsx` files
- `SeasonalScopeNote`, the dated note a draft-season page prints from Week 1
- `PositionFilterBar` (+ `PositionFilterOption` type), the position switch, one radiogroup with a roving tab stop and a disabled "NA" state per option
- `RankDistributionBar`, the expert spread plot, with the range as a line, one standard deviation as a thicker segment, and the mean as a tick
- `TierSection` (+ `ExpertSpread`, `SpreadScaleLabels`), the tier break and the row spread plot the rankings board and the weekly board share
- `IsaacScoutCard`, the novelty scouting card the rankings board shows for a search of `Isaac` or `Isaac Vazquez`, listed in `docs/EASTER_EGGS.md`
- `PlayerPointsPerGame`, `PlayerNoteField`, the points per game block and the private note field every player drawer renders
- `PlayerDetailDrawer`, the focus-trapped drawer, a bottom sheet on a phone (rank, tier, expert range, ADP, movement, points per game, queue and compare controls, private note); opened by the best ball board, the redraft room, and the best ball room through `DeferredPlayerDetailDrawer`, while the rankings board renders its own drawer in `fantasy-football-client.tsx`
- `CompareTray`, `CompareModal`, the band pinned to the bottom of the screen for the compare selection (up to 3) and the side by side dialog it opens; rendered through `DeferredCompareTray`, and the best ball board is the one page that renders it
- `DraftRoomParts` holds `DraftScorebug`, `DraftScorebugCell`, `DraftLastPicks`, `DraftRoster`, and `DraftPickGrid`, which the redraft room, the mock draft, and the best ball room share, though the best ball room uses all of them except `DraftRoster`
- `RedraftDecisionPanel`, the redraft room's reading of what waiting costs at each position
- `DraftValuePanel`, Draft Outlook and the expected return calculator for both draft trackers
- `MyTeamPanel`, the saved roster on the weekly board and waivers

Cross-surface browser-local stores in `src/hooks/`:

- `usePlayerQueue`, starred watchlist of player ids (`fantasy-player-queue-v1`), read by the rankings board, the redraft room's board, and the shared drawer
- `usePlayerNotes`, private per-player notes, 280-char cap (`fantasy-player-notes-v1`), read by the rankings board and the shared drawer
- `useCompareTray`, compare selection, max 3 (`fantasy-compare-v1`), read by the shared drawer and the compare tray
- `useLocalStorageString`, low-level reactive single-key localStorage reader the three stores build on
- draft state persists per-season under `fantasy-draft-tracker-v3-<season>`

Supporting libs:

- `src/lib/fantasyUtils.ts`, board math, formatting, and tooltip copy (`getValueVsAdp`, `getConsensusSpread`, `withTierBreaks`, freshness helpers, the `FANTASY_*_TOOLTIP` strings)
- `src/lib/draftAnalytics.ts`, pure steal/reach/position-run engine consumed by `DraftAnalyticsPanel`
- `src/lib/fantasyLocal.ts`, parse/serialize helpers + storage-key constants for the queue/notes/compare stores

These work with the generated fantasy snapshots (the redraft boards through `useFantasySnapshot`, best ball through `useBestBallSnapshot`, and the weekly board through `useFantasyWeeklySnapshot`) and the `/api/fantasy-data` route described elsewhere in `docs/ai-context`.

---

## UI primitives

The React primitives still in use are `ModernButton`, `ThemeToggle` (loaded through `DeferredThemeToggle`), `AuthorBio`, `ConfirmRemove` (the two-press delete), and `ServerIcons`. Most UI is composed from the `catalog97.css` classes instead (`.c97-panel`, `.c97-chip`, `.c97-btn`, `.c97-table`), and `WarmCard`, `Heading`, `Paragraph`, `Badge`, `Chip`, `Kicker`, and `SectionIntro` were deleted on 2026-09-27.

Shared primitive rules:

- `Catalog97Shell` owns the only page-level `main`, on every route; `ConditionalLayout` renders none
- shared shell primitives should not use `transition-all`

---

## Practical rule

When docs and code disagree about component ownership, verify the route entry file first. The current route file is the best indicator of which component path is live.
