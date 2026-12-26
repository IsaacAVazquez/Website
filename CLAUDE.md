# CLAUDE.md

Deep implementation context for Claude Code and other agents working in this repo.

**Last updated:** 2026-12-25

---

## How this file works

Claude Code loads this file into context at the start of every session, walking up
from the working directory. Keep it focused: durable, cross-cutting context that an
agent needs in *most* sessions. Anything narrower belongs elsewhere.

- `AGENTS.md` is the start-here companion (route map, command reference,
  data-workflow runbooks, guardrails). Read it first; this file holds the deeper
  "why" and the patterns that span surfaces.
- `CLAUDE.local.md` (gitignored) is for personal, machine-specific notes, such as
  sandbox URLs, local test data, worktree quirks. Do not commit personal setup here.
- Subsystem docs carry the per-surface depth (see [Documentation map](#documentation-map)).
  Prefer pointing at them over re-documenting a subsystem in full here.
- To pull another file inline, use an `@path` import (e.g. `@AGENTS.md`). Imports load
  at launch like the rest of this file, so use them for organization, not token savings.

When docs and code disagree, code wins. Confirm routes from `src/app/**/page.tsx`,
API routes from `src/app/api/**/route.ts`, and shell behavior from the components below.

---

## Platform overview

A multi-surface Next.js 16 site for Isaac Vazquez. It is portfolio-first, with
secondary authority-building content, and it is not a generic blog template. It has eight
surfaces.

1. Portfolio, meaning the homepage, about, projects, resume, and contact
2. Writing, the long-form MDX under `/writing`
3. Fantasy football analytics, covering rankings, tiers, draft tooling, the in-season weekly
   and waiver boards, and a trade calculator
4. Investments and seasonal pages, `/investments` and `/march-madness-2026`
5. Experimental dashboards, about 20 standalone data tools (sports, civic polls, science
   and space, news and data, AI and dev tools, and decision tools); see the route list in
   `AGENTS.md`
6. Fintech tools, the calculators under `/fintech-tools/*`
7. The full-time job search tracker, `/mba-internship-notifications` (full-time and internship feed, candidate triage, application pipeline with interview rounds and fit grading, dev-mode file sync)
8. Personal-interest tools, which are browser-persisted (`/travel`, `/recipe-finder`,
   `/wine-cellar`, `/museum-log`, `/blackjack-trainer`, `/flight-tracker`), plus the curated `/food-map`, which saves a saved flag, a visited flag, and a note per place

The site also has utility pages (`/now`, `/changelog`, `/search`, `/privacy`,
`/accessibility`), the `/arcade` reflex game, and the easter-egg pages under
`/back-room/[discovery]`.

---

## Tech stack

- Next.js 16 App Router · React 19 · TypeScript · Tailwind CSS v4
- D3 (charting) · `src/lib/theme.ts` (dark mode)
- Leaflet 1.9.4 for the `/food-map` and `/bay-area-transit` maps, loaded from unpkg at
  runtime by `src/lib/leaflet.ts` and not installed from npm
- Netlify hosting via `@netlify/plugin-nextjs`. Production is built and deployed from
  GitHub Actions by `.github/workflows/publish-data.yml` on each push to `main`, at 01:15,
  07:15, 13:15, and 19:15 UTC, and on dispatch, while `scripts/ci/netlify-ignore.sh` stops
  Netlify from building `main` or dependabot branches itself (a pull request from any other
  branch still gets a deploy preview). Refresh commits carry `[skip ci]`, so they go live at
  the next scheduled run. `DEPLOYMENT.md` has the details.
- Node 22 (`.nvmrc`, with `engines` set to `>=22.12.0`)

Build pipeline: `npm run build` (`next build --webpack`) consumes committed snapshots without
mutating data; `postbuild` runs `scripts/generatePublicSitemap.mjs` and `scripts/buildLlmsFull.mjs`,
which rewrite the committed `public/sitemap.xml` and `public/llms-full.txt`. Production
webpack snapshots validate module and dependency contents with hashes (`next.config.mjs`) to
prevent cached symlink context hash failures on repeated builds. Full command and
data-refresh runbooks live in `AGENTS.md` and `docs/DATA_UPDATE_OPERATIONS.md`.

---

## Routes, navigation, and shell

The full route map and header links live in
`AGENTS.md`. The patterns that matter when editing the shell:

- `src/app/layout.tsx` renders fonts, providers, the skip link, then
  `ConditionalLayout`.
- `src/components/ConditionalLayout.tsx` has two branches. The seven designed
  Catalog 97 routes (`/`, `/portfolio`, `/writing`, `/dashboards`, `/about`,
  `/resume`, `/contact`, listed in `src/constants/catalog97Nav.ts`) pass through
  untouched because their page components render `Catalog97Shell` themselves.
  Every other route is wrapped in
  `src/components/catalog97/Catalog97ToolShell.tsx`, which supplies the header,
  the only page-level `main`, the espresso footer, and, on the routes
  `src/components/projectBuildNoteLinks.ts` lists, the build-note aside.
  Leaf sections use `div`/`section`, never a nested `main`. Every route exposes
  exactly one page-level `h1`.
- Header links are the seven in `catalog97NavLinks`. The Working Instrument
  header, footer, and `navlinks.tsx` were deleted on 2026-09-16. Dashboards reads as
  the current section (`aria-current="true"`) on every live tool route and the pages
  below it, through `isDashboardRoute` and `DASHBOARD_ROUTES` in the same file.
  `src/constants/__tests__/project-routes-complete.test.ts` fails if that list drifts
  from the case studies' links, so a new tool adds its route there. The same test fails
  on any `page.tsx` route that is not a designed route, at or below a `DASHBOARD_ROUTES`
  entry, or in the test's own `UTILITY_ROUTES` set, so a new page goes in one of the three.
- `src/app/catalog97.css` holds every Catalog 97 token, scoped under
  `[data-c97]` and `[data-c97-surface]` apart from the stacking and easing tokens on
  `:root`, and every component class. The
  Working Instrument tokens, helpers, and the bridge that aliased them were
  deleted on 2026-09-27 when the unification closed
  (`docs/superpowers/specs/2026-09-16-catalog97-unification-design.md`).

Redirects (`next.config.mjs`): `/projects`,`/work` → `/portfolio`; `/blog` →
`/writing`; `/blog/:slug` → `/writing/:slug`; `/fintech-tools` → `/dashboards`; plus
fantasy-football shortcuts/typos and other aliases, including `/cv`, `/hire-me`, and the
feed paths. Never create real pages at `/projects`, `/work`, `/blog`, or `/fintech-tools`.

### Error boundaries

- Shared fallback: `src/components/RouteErrorBoundary.tsx` (one Catalog 97 paper band,
  calls `logger.error`, exposes `reset()` retry). Top-level catch-all: `src/app/error.tsx`.
  A throw in the root layout itself (providers, `ConditionalLayout`, the header) lands in
  `src/app/global-error.tsx`, which prints its own `html` and `body` without the shell.
  `src/components/RouteLoadingState.tsx` is the matching loading band.
- The root boundary covers every dashboard, so a new route needs no `error.tsx` of its
  own. Add one only when the route has something specific to say, and give it a
  `surfaceName`. Data-fetching dashboards still add a `loading.tsx`.

---

## Content and data patterns

Most surfaces share a few repeating patterns. Learn the pattern once; the per-surface
specifics live in the subsystem docs.

### Snapshot-driven dashboards (the dominant pattern)

15+ dashboards follow one shape: a committed TypeScript/JSON snapshot → a
builder script (`npm run update:<name>`) → an optional GitHub Action that
commits refreshes → accessors → pages and thin API routes that read the
committed snapshot. Within this pattern the only request-time external fetches are
the three routes that pass `preferLive: true`, which are the earthquake summary, the Bay
Area transit summary, and the Bay Area transit station board. `/frontier-models` and
`/polling-aggregator` also have a Netlify scheduled function in `netlify/functions/` that
writes a Netlify Blob, which their accessors read before the committed seed. Outside the
pattern, the RSS feeds behind `/news-pulse` (`src/lib/newsPulseServer.ts`), the company job
boards behind the job feed on `/mba-internship-notifications` (`src/lib/mbaJobsServer.ts`),
and the live portfolio quotes on `/investments`, which `/api/investments/quotes` reads from
Finnhub, are fetched at request time, and so are the plane position, FAA delays, and weather
behind the look up on `/flight-tracker` (`/api/flights/*`). The first two keep a last-good copy in Netlify Blobs.
Canonical reference: `SNAPSHOT_DRIVEN_DASHBOARDS.md`. Per-tool sources, schedules, and route state are in
`AGENTS.md` and `docs/DATA_UPDATE_OPERATIONS.md`.

Shared conventions worth internalizing:

- A failed or empty fetch keeps the previous snapshot rather
  than wiping it (the shared `readGeneratedSnapshot` fallback), which is the fail-soft refresh. Several seeds ship empty
  or with a hand-authored seed so the page is useful before the first live refresh.
- The curated, unverified datasets include `/tech-startup-tracker`, `/frontier-models`,
  `/ai-dev-tools`, `/museum-log`, `/travel-deals`, `/food-map`, the retirement
  planner CMAs, and the rent versus buy tax constants. The weekly curated-data audit
  fails a dataset on age or structure, and the verified flag is a label that never
  fails it. When you change a figure in one of these files, name the page it was read
  from and the date it was read, which is how the 2026-09-28 review recorded each
  correction. Keep the on-page source and estimate disclosures intact.
- The shared football components in `src/components/football/*` back the soccer, NBA,
  MLB, and NFL dashboards (`FixtureLedgerSection`, `LeaderLedger`, `StatFascia`, etc.).
  Golf, Frontier Models, Decision Lab, GitHub Trending, Blackjack Trainer, and Bay Area
  Transit each import a part from the same folder, so a change there reaches those pages too.
- Most dashboards keep their route state, such as a view, a filter, or a selected team, in
  the query string, and read and write it through `src/lib/searchParams.ts` (`readParam`,
  `readEnum`, `buildHref`).

### Portfolio / writing

- Project data: `src/constants/caseStudies.ts`. `/portfolio` reads it through
  `getPortfolioProjects` and renders `Catalog97Portfolio`.
- Writing posts live in `content/blog/`; `src/lib/blog.ts` reads frontmatter and
  converts each `.mdx` file to HTML via `remark`. Live routes: `/writing`, `/writing/[slug]`,
  `/writing/topics/[topic]`.
  The article HTML renders inside `.c97-article` (`catalog97.css`), which styles the
  whole remark tree; the cover is a `Catalog97Slot` with the credit as its caption.
- Cover images are part of publishing. Every post has a
  plan entry in `scripts/data/articleCoverImages.ts` (one per slug): a `wikimedia`
  photo (fetched license-safe by `npm run update:article-images`, saved to
  `public/images/writing/covers/`, written into `coverImage*` frontmatter), an
  `editorial-card` for abstract pieces that keep the generated
  `/writing/<slug>/opengraph-image`, or a hand-curated `manual` photo. When you
  add a post, add its plan entry in the same change. The fetch is blocked in the
  agent sandbox (image hosts are egress-denied) and runs in CI or locally.
  Runbook: `docs/ARTICLE_IMAGE_WORKFLOW.md`.
- An edit to the body text of an existing post needs a new `updatedAt` in the same change,
  or CI's `npm run check:blog-dates` fails. The new date also moves the post's entry in
  `public/sitemap.xml`, so run `npm run generate:sitemap` as well, or
  `src/lib/__tests__/sitemap-consistency.test.ts` fails.
- A new post needs exactly one of `cluster` or `archiveBucket` in its frontmatter, which
  `src/lib/__tests__/blog-taxonomy.test.ts` checks, and a regenerated `public/sitemap.xml`.
  `docs/SEO_CONTENT_MAP.md` has the topic hubs and the publishing checklist.
- The voice reference articles (the worked examples for `WRITING_VOICE.md`):
  `content/blog/rb-vs-wr-draft-strategy-modeling-positional-value.mdx` (data woven into
  prose, clear positional argument) and
  `content/blog/building-an-investment-research-platform.mdx` (product rationale in first
  person, restraint as a feature). The original 22 articles were rewritten to the voice in
  April 2026 and every article in `content/blog/` now follows it, so any of them works as
  a reference. Fantasy football and QA articles especially tend to be padded, so cut
  those hardest.

### Browser-persisted tools

`/travel`, `/wine-cellar`, `/museum-log`, `/recipe-finder`, `/flight-tracker`, the
investments portfolio, retirement plan, and fantasy draft tracker keep state in
localStorage via dedicated hooks. `/food-map` keeps its filters in the URL and saves each place's saved flag, visited flag,
and note under `food-map-records-v1`. All local stores subscribe to browser storage
events and merge edits with the latest validated save to prevent multi-tab data
loss. Before each write the redraft and best ball trackers also compare the stored save
with the last one the tab read, and when another tab has saved since, they load that save
and ask for the action again. These stores go through `src/lib/browserStorage.ts`, which
guards each read and write, keeps the newest value in memory when storage is blocked, and
relays other tabs' `storage` events, and `src/hooks/useBrowserRecord.ts` applies each edit
to the latest validated save. Reference: `PERSONAL_INTEREST_TOOLS.md`, and
`docs/PROJECT_TOOL_WORKFLOWS.md` for the stores added on 2026-10-22.

### Engines worth knowing

- The retirement planner (`src/lib/retirement/*`) is a framework-free, unit-tested
  projection + seeded Monte Carlo engine surfaced in the investments dashboard.
  Returns/volatility are derived from the allocation via dated capital-market
  assumptions (`capitalMarketAssumptions.ts`, with `CMA_VERIFIED = false` as of 2026-11-02).
  Output is educational only, so keep the disclaimer and assumption disclosure
  intact (compliance). Full spec: `RETIREMENT_PLANNER_ENGINE.md`.
- Draft analytics (`src/lib/draftAnalytics.ts`) is a pure, unit-tested engine
  (reaches/steals vs. an ADP-or-consensus baseline, position-run detection, per-team
  market deltas and roster coverage) rendered in the draft tracker.
- Fantasy Draft Outlook (`src/lib/fantasyTeamValue.ts`) is a pure, unit-tested
  room comparison shared by redraft and best ball. It combines market price,
  roster shape, format fit, and bye coverage, then keeps the user-entered expected
  return calculation separate. Treat the room rank as draft-process guidance, not
  projected points, win probability, or roster-specific payout EV.
- The fantasy trade calculator (`src/lib/fantasyTrade.ts`) is a pure, unit-tested
  one-QB redraft estimator behind `/fantasy-football/trade-calculator`. Before
  the season its two legs are expert consensus and mock-draft ADP; from Week 1,
  when the weekly snapshot carries a rest-of-season board, they are that board and
  this season's points per game above replacement, weighted by games played
  (`basis: "in-season"`, model `in-season-redraft-v1`). Each leg becomes a league-specific
  replacement-relative index (log curve above a starter cutoff and a depth cutoff,
  weighted 75/25), blended by an ADP-reliability factor, and reported with a value
  range, a `coverage` grade, and a `verdict`. A relative gap at or under 5% reads
  balanced; a clear edge needs 15%, `supported` coverage, and non-overlapping
  ranges. Not a dynasty, superflex, projected-points, or
  win-probability model. Full spec: `docs/FANTASY_DRAFT_MODEL.md`.
- Rent vs buy (`src/lib/rentVsBuy/*`) is a pure, unit-tested nominal-dollar
  buy-versus-rent comparison behind `/fintech-tools/rent-vs-buy`. It seeds the
  renter with the buyer's up-front cash and invests each month's cost difference
  on whichever side spends less. Dated tax assumptions (`SALT_CAP`,
  `STANDARD_DEDUCTION`, `CAPITAL_GAINS_EXCLUSION`) live in `defaults.ts`. Output
  is educational only, so keep the disclaimer and assumption disclosure intact.
- Score pools (`src/lib/scorePools/*`) is a pure, unit-tested exact-score prediction
  engine covering odds de-vig, market-calibrated Dixon-Coles scoreline distribution with a
  90-minute vs final-result scoring basis, expected-points optimizer, and a
  standing-aware leaderboard layer. Calibration compromises surface in `diagnostics`, so
  keep the honesty framing (as-of stamps, sample/manual labels, residual disclosure)
  intact. Full spec: `SCORE_POOLS_ENGINE.md`.

### Fantasy football specifics

- The eight fantasy routes are one product on a kit of their own, inside
  `src/app/fantasy-football/layout.tsx`, which sets the kit's root (`ffb-root`), loads the
  product's typeface, and renders the product bar. The kit is
  `src/components/fantasy/fantasy.css` (`--ffb-*` tokens, `ffb-` classes in
  `@layer components`). Each page or family of shared parts has an unlayered area sheet
  beside it (`fantasy-<area>.css`) with a class prefix of its own, and every selector in one
  starts on that prefix or on `.ffb-root`, which
  `src/app/fantasy-football/__tests__/print-shop-rules.test.ts` holds. A draft room imports
  the shared room parts from `src/components/fantasy/DraftRoomParts.tsx` and does not copy
  their markup. Read `docs/FANTASY_FOOTBALL_KIT.md` before writing markup for one of these
  pages. The spec is `docs/superpowers/specs/2026-10-13-fantasy-football-redesign-design.md`.
- Rankings ship as static JSON: `public/data/fantasy/{ppr,half_ppr,standard}.json`
  (schema v9), generated by `npm run update:fantasy:redraft`, the first step of
  `npm run update:fantasy` (FantasyPros consensus scrape, FantasyPros VORP reports,
  mock-draft ADP, and nflverse per-game scoring). `/api/fantasy-data` is a server-side
  fallback reading the same snapshots, and there are no live FantasyPros calls at runtime.
- ADP is build-time only (`src/lib/fantasyAdpMatcher.ts`, tiered exact matching, never
  fuzzy); when the `adpSource` is `null` the UI hides every ADP surface.
- Per-game scoring (`player.gameLog`) is the newest regular season with enough games in
  nflverse's weekly `stats_player` release, built by
  `scripts/buildFantasyGameLogData.ts` and matched onto the consensus board through
  the same exact matcher ADP uses. It backs the points-per-game block in the player
  drawers only, and it is history rather than a projection, so never let it read as a
  forecast. Players under the four-game floor and anyone unmatched carry no `gameLog`
  and the block simply does not render. The builder tries the current season first and
  falls back to the prior one until at least 100 players clear the four-game floor, so
  the rollover needs no manual edit; `gameLog.throughWeek` carries the last covered week and
  `getFantasyPointsPerGameTooltip` names the actual season instead of assuming the
  prior one.
- The snapshot build also maintains `src/data/fantasyRankHistory.generated.json`, a
  rolling 17-day history of overall ECR and ADP per player (one dated reading per
  run, `src/lib/fantasyRankHistory.ts`), and stamps `rankMove7d/14d` and
  `adpMove7d/14d` onto the overall and flex boards (past minus current, so positive
  means up the board). Position boards stay unstamped because they rank on their
  own scale.
- The redraft tracker keeps two localStorage surfaces beyond the room itself:
  per-turn recommendation telemetry (`fantasy-draft-telemetry-v2-<draftId>`,
  `src/lib/draftTelemetry.ts`, where outcomes derive from the final pick log and are never
  stored) behind the post-draft recap and turn replay, and named league presets
  (`fantasy-draft-presets-v1`, `src/lib/draftPresets.ts`) on the setup screen.
- `useFantasySnapshot` is the single client entry point for the redraft snapshots.
- Best ball ships separately at `public/data/fantasy/best-ball.json`, built by `npm run update:fantasy:best-ball` (`scripts/buildBestBallSnapshot.ts`), with consensus rankings, a separate half PPR Superflex consensus, Underdog ADP, bye weeks, and Week 17 opponents. `useBestBallSnapshot` is its client entry point, and `src/lib/bestBall/` owns contest presets and draft recommendations (`contests.ts`, `draft.ts`, `rankings.ts`, `recommendations.ts`, `strategy.ts`). Keep best ball state and roster logic separate from the redraft tracker.
- The in-season weekly board ships at `public/data/fantasy/weekly.json` (schema v1), built by `npm run update:fantasy:weekly` (`scripts/buildFantasyWeeklySnapshot.ts`) from the FantasyPros weekly FLEX and QB consensus pages through `src/lib/fantasyWeeklySource.ts`. FantasyPros publishes no single overall board in season, so FLEX stands in for the Overall tab, and flex and quarterback ranks stay in separate rank spaces because a flex rank of 12 and a quarterback rank of 12 are not comparable. `src/lib/fantasyWeeklySnapshot.ts` owns the schema, the reader's validator, and the waiver reading, which is a published rank percentile minus a published rostered percentage and models no bid, projection, or points total. Each scoring format also carries FantasyPros' rest-of-season overall board (`restOfSeason`, fetched fail-soft after the weekly pages) for the trade calculator; the server seed leaves it out of the weekly and waiver pages' HTML. The weekly board prints in tiers that `src/lib/fantasyWeeklyTiers.ts` draws from the published averages, since FantasyPros publishes none for weekly boards, through the same `TierSection` and `ExpertSpread` (`src/components/fantasy/TierSection.tsx`) the draft board uses. `/fantasy-football/weekly` renders the snapshot (`weekly-client.tsx`, via `useFantasyWeeklySnapshot`); when the file is missing, as it is before a season's first weekly board publishes, or when it still holds last season's board (`isFantasyWeeklySeasonCurrent` in `src/lib/fantasyWeeklySnapshot.ts`), the hook maps that to a `notPublished` state and the route explains that the board opens with Week 1.
- `src/components/fantasy/DraftValuePanel.tsx` is the shared UI for Draft Outlook and expected return math. Best Ball Mania VII field economics are published inputs from the dated contest preset. Weekly Winners, Sit and Go, and other variable lobby cards must not receive invented static economics.
- `/fantasy-football/trade-calculator` reads the same redraft snapshot through `src/lib/fantasyTrade.ts` and `src/hooks/useFantasyTradeCalculator.ts`, and in season the weekly snapshot's rest-of-season board through `useFantasyWeeklySnapshot` (`buildInSeasonTradeBoard` makes the player pool). Selected player IDs persist under `fantasy-trade-calculator-v1-<season>-<scoring>` via `src/lib/fantasyTradePersistence.ts`; scoring, team count, roster size, and lineup preset stay in the URL. It never issues a verdict when the expert board is stale, or, on the preseason basis, when any selected player lacks a reliable current-market reading. In season a player with no scoring log is priced on the experts alone at limited coverage.
- The fantasy draft companion is a private Chrome/Edge side panel, not a deployed surface. Its source is `extension/` (Vite, `service-worker.ts`, `sidepanel.html`, and `autodraft-content.ts`), its shared logic is `src/lib/fantasyCompanion/*`, and it builds with `npm run build:fantasy-companion` (`scripts/buildFantasyCompanionExtension.mjs`), which packages compact snapshot copies into `extension/dist`. At open it fetches the published snapshot from `isaacvazquez.com` and falls back to the packaged copy. Completed picks sync automatically from Underdog draft-room cells, ESPN's read-only league draft detail API (polled from the signed-in draft-room tab), or Sleeper's read-only draft picks API. The reconciliation path only appends a complete, uniquely matched provider sequence and pauses on gaps or conflicts. ESPN and Sleeper redraft rooms can also use the explicit away controller, which binds to that tab and the provider's room identity (disarming on room change or same-doc navigation), requires matching candidate confirmation dialogs, and verifies submitted picks against pre- and post-click provider pick logs. Underdog away mode prepares contest specific rankings and position limits for Underdog's native Autopilot. Runbook: `docs/FANTASY_DRAFT_COMPANION.md`.
- `docs/FANTASY_DRAFT_MODEL.md` defines every fantasy draft metric, model limit, and remaining validation requirement.

---

## Styling rules

Catalog 97 is the design language of the site frame (the header, the one `main`, the footer)
and the seven designed pages. Since 2026-10-11 each project route owns its design inside that
frame (`docs/superpowers/specs/2026-10-11-project-sovereign-design.md`): the `--c97-*` tokens
are available there as a default and never required, the rules below bind the frame and the
designed pages, and the contract for a project route is the "Project routes" section of
`DESIGN_CHECKLIST.md`. `/arcade` was the first route to work that way. Formula 1's old scoped
red is gone, and its module declares its own `--f1-*` palette and maps the `--c97-*` tokens the
shell and the focus ring read onto it. Every route renders inside `Catalog97Shell` or
`Catalog97ToolShell`, and the frame's tokens and classes live in
`src/app/catalog97.css`. `STYLING.md` is the reference for it. `DESIGN.md` describes
Catalog 97, and where it disagrees with `catalog97.css`, the CSS wins.
Before merging any UI, run the single pre-merge `DESIGN_CHECKLIST.md`.

- Every section sets `data-c97-surface` and reads the `--c97-*` tokens (`--c97-ink`,
  `--c97-accent`, and the rest). Never set a colour on a component directly. The
  Working Instrument `--home-*` tokens, the legacy `--surface-*`, `--text-*`,
  `--border-*`, and `--color-*` aliases, `--radius-*`, `--shadow-*`, and the `.home-*`,
  `.section-*`, and `.tool-*` helpers no longer exist, and
  `src/app/__tests__/catalog97-closeout.test.ts` fails if any file under `src` or `e2e`
  reads one of those tokens or imports the deleted `HomeStatsPanel`.
- The seven designed routes use the print shop layout (2026-09-23): two lead inks per page, left
  unlabelled, `c97-sheet` bands with `data-seam` wherever the surface changes,
  `.c97-poster`/`.c97-poster-sm` Anton headings with the
  `--c97-overprint` offset, `.c97-halftone` for tone, and `.c97-offset` as the only shadow. The
  method and its rules are in `STYLING.md` under "Print shop layout"; Home is the reference build.
- Every project route owns its design inside the frame as of 2026-10-12 (the four pilots landed in
  #582 and the remaining 31 routes in #595), so `Catalog97ProjectHero`, `projectPress.ts`, and the
  `data-c97-press-second` overprint no longer exist. A route root sets its heading font, resets the
  `p` and list defaults it does not want, redeclares the `--c97-*` tokens any borrowed `c97-*` class
  reads, and sets `--c97-accent` for the focus ring. `node scripts/contrastSweep.mjs <baseUrl>
  <routes…>` measures text contrast in both themes on any palette. Specs:
  `docs/superpowers/specs/2026-09-25-project-specific-ui-design.md` (the old pattern) and
  `docs/superpowers/specs/2026-10-11-project-sovereign-design.md`.
- A designed page or a utility page is a sequence of `c97-band` sections, each carrying
  its own `data-c97-surface`, and it uses only the `catalog97.css` vocabulary (a project
  route may borrow these classes or write its own): `.c97-kicker`, `.c97-display`, `.c97-serif` with `.c97-h2`/`.c97-h3`,
  `.c97-lead`, `.c97-prose`, `.c97-meta`, the ledger row `.c97-row` and its
  variants, `.c97-columns`, `.c97-mosaic`/`.c97-tile`, `.c97-panel`, `.c97-stat`,
  `.c97-chip`, `.c97-table`, `.c97-segmented`, the buttons and fields, and the
  page-furniture block (`.c97-article` for injected HTML, `.c97-list`,
  `.c97-breadcrumb`, `.c97-disclosure`, `.c97-kbd`, `.c97-skeleton`, `.c97-meter`).
  Spacing comes off `--c97-sp-0` (the hairline step) through `--c97-sp-7`, as inline
  `style` or as a token utility. Spacing that changes at a breakpoint uses token utilities
  at every breakpoint, base included (`p-[var(--c97-sp-1)] sm:p-[var(--c97-sp-2)]`), never
  an inline base beside responsive utilities, since inline style beats every breakpoint.
  A stack is a flex column with a token gap, not `space-y-*`. Never use Tailwind's own
  spacing scale or its colour, radius, or shadow utilities. Overlays read the `--c97-z-*`
  stacking tokens on `:root`, never an arbitrary z-index, and an in-page sticky bar reads
  `--c97-z-sticky`. The running-prose column is
  `--c97-column`. The type classes and `.c97-panel` are unlayered and set their own
  margin or padding, so a Tailwind margin or padding utility on the same element silently
  loses; put that spacing in an inline style. `.c97-btn` and `.c97-btn-ghost` set `display` the same
  way, so a responsive display utility such as `md:hidden` on a button does nothing; put the
  utility on a wrapper `div`.
- The dense tools in `WIDE_TOOL_ROUTES` (`src/constants/catalog97Nav.ts`), which are Bay Area
  Transit, all eight fantasy football routes, Investments, score pools, and the flight tracker, print on the
  1376px `--c97-container-wide`, and every shell on those pages widens with them, header and
  footer included, so a page keeps one edge. Content outside a `.c97-band` pairs `.c97-shell`
  with `.c97-frame`. `node scripts/layoutSweep.mjs <baseUrl>` checks every route from phone to
  big-monitor sizes, and `e2e/layoutChecks.ts` holds the h1, breadcrumb, and footer to the
  header's edges in CI.
- Tailwind's radius and shadow scales compile to `0` and `none` in `tailwind.config.ts`,
  so a leftover `rounded-lg` or `shadow-sm` paints nothing. Remove it when you touch the
  file. The hard `.c97-offset` is the one shadow the system allows.
- The accent stays reserved for data, state, and action, never decorative washes. Status
  uses `--c97-positive`, `--c97-negative`, and `--c97-warning`; on ink-green those fall back
  to ink, so status lines there sit on a paper plate.
- Never hardcode hex colors in components, and use the CSS variables instead.
- A raised block is `.c97-panel` (or `var(--c97-panel)`) on its sheet, never a
  `color-mix(…, white)`, which lightens in both themes and breaks dark mode. Fields paint the
  pale `--c97-field`, so a field inside an espresso, chocolate, or lead-ink sheet sits on a
  paper plate.
- D3/SVG charts take token colors from the theme and never bake a token's hex into a
  constant. Set them on each mark as `var(--c97-…)` through `.style()`, which follows a theme
  change with no redraw; `ComparisonRadarChart` and `FrontierCostContextChart` are the
  references. Resolve with `getComputedStyle` only where a colour feeds a computation, and
  read it from the chart's own element, since the colour tokens are scoped to the `[data-c97]`
  container and `document.documentElement` resolves none of them. An effect keyed on
  `useTheme()` can run before the theme class moves, so it can read the old theme.
- No arbitrary `text-[Npx]` micro-type. Use `text-3xs` (10px), `text-2xs` (11px), or
  `text-1xs` (a fixed 12px), which `src/app/globals.css` registers (see `STYLING.md`).
- CSS-Module surfaces must alias the tokens (`--x-ink: var(--c97-ink)`), never
  re-declare the palette as fresh hex with its own `.dark` mirror.
- Keep light/dark mode support, 44px minimum touch targets, and `prefers-reduced-motion`
  for animated components. Shared portfolio-shell primitives must not use
  `transition-all`, and transition specific properties instead.
- Entrances are CSS transitions (`.c97-enter-*` in `catalog97.css`), which the global
  reduced-motion guard covers. JS-driven motion (D3 transitions, scroll behavior) reads
  `useReducedMotion()` from `src/hooks/useReducedMotion.ts`.

---

## Guardrails

- Server components take icons from `@/components/ui/ServerIcons` (inline SVG). The
  installed icon library is `lucide-react`. `@tabler/icons-react` and `better-sqlite3`
  are not dependencies, so do not add imports of either.
- Every easter egg is listed in `docs/EASTER_EGGS.md`. A change that adds, alters, or
  removes one updates that file in the same change.
- `/api/search` matches substrings and tags across the published articles' text, the case
  studies, and a hand-kept list of the other pages, and it indexes no dashboard data, so do
  not describe it as a search of the whole site.
- The enforcing Content-Security-Policy on every page route comes from `src/proxy.ts`,
  Next.js 16's replacement for `middleware.ts`, so a script, stylesheet, font, or fetch
  from a new host needs that host added there. Redirects stay in `next.config.mjs`,
  since on Netlify the proxy answers first and a redirect in it would shadow the config's
  rules.
- All user-facing text (articles, UI copy, page descriptions, bios, hero text) must
  follow `WRITING_VOICE.md`. Read it before editing or creating any copy; rewrite
  non-conforming copy to match it rather than patching around it.

---

## Testing

Jest for unit/integration, Playwright for browser. Coverage thresholds are
intentionally modest. Prefer targeted runs while iterating and match the style of
nearby tests. Full guidance, covering commands, where tests live, and the browser matrix, is in
`TESTING.md`.

```bash
npm test                                 # full Jest suite
npx jest -t "name of test"               # single test by name
npm run test:e2e                         # Playwright (default subset)
npx playwright test e2e/homepage.spec.ts # single spec
```

CI (`.github/workflows/test.yml`) also runs `npm run check:blog-dates`, `npm run typecheck`,
`npm run build`, and `npm run lint`.

---

## Documentation map

Current source-of-truth docs:

- `AGENTS.md` (start-here) · `README.md`
- `PAGES.md` · `COMPONENTS.md` · `ARCHITECTURE.md` · `API.md` · `DEVELOPMENT.md`
- `TESTING.md` · `STYLING.md` · `DESIGN_CHECKLIST.md` · `SEO.md` · `WRITING_VOICE.md`
- `docs/README.md` · `docs/ai-context/*` · `docs/DESIGN_AUDIT_2026-06.md` (point-in-time audit + fix backlog)

Subsystem references:

- `SNAPSHOT_DRIVEN_DASHBOARDS.md`, the shared snapshot → builder → action → API pattern
- `PERSONAL_INTEREST_TOOLS.md`, the browser-persisted localStorage tools
- `RETIREMENT_PLANNER_ENGINE.md`, the pure projection/Monte Carlo engine
- `SCORE_POOLS_ENGINE.md`, the exact-score prediction engine (`/score-pools`): de-vig →
  market-calibrated Dixon-Coles scoreline distribution → expected-points optimizer →
  leaderboard layer. Pure modules in `src/lib/scorePools/`; snapshot-driven data with
  capped append-only odds history; pool config/picks in localStorage.
- `docs/FANTASY_DRAFT_MODEL.md`, every fantasy draft and trade metric, its formula,
  its source limits, and the remaining validation requirements
- `docs/FANTASY_DRAFT_COMPANION.md`, the private Chrome/Edge side panel's build, load,
  ranking refresh, automatic pick sync, and the opt-in away controller
- `docs/FANTASY_FOOTBALL_KIT.md`, the kit the eight fantasy football pages draw with, covering
  its tokens, classes, cascade, shared parts, and how a page is put together
- `docs/FLIGHT_TRACKER.md`, the packed DOT on-time records behind `/flight-tracker`, their sources, the saved log, and what the free data can't show
- `docs/BEFORE_YOU_BUY.md`, the comparison model and saved state behind `/investments/before-you-buy`
- `docs/PROJECT_TOOL_WORKFLOWS.md`, the workflows added to the project tools on 2026-10-22 and where each keeps its records
- `docs/DATA_UPDATE_OPERATIONS.md`, the command → artifact → schedule runbook for every refresh
- `docs/ARTICLE_IMAGE_WORKFLOW.md`, the blog cover-image plan, the fetch builder, and the writing-time step
- `docs/EASTER_EGGS.md`, every easter egg on the site, with its trigger, what it shows, and its code
- `docs/JOB_SEARCH_PRIVATE_DATA.md`, the private job-search pipeline data contract, local directory structure (`private/job-search/`), ATS candidates extraction script, and development sync route
- `docs/TODO.md`, the open items that need Isaac (secrets, dashboards, decisions) or a scheduled run; add blocked work here and delete an item when it is done

Legacy and historical docs, which you should not quote as current without checking code, are the files
`docs/README.md` lists under "Historical or reference docs". `SEO.md` is the current SEO
reference. The older root-level SEO, UX, and performance summaries were all gone by
2026-08-22, the `docs/archive/*` and `content-redesign/*` trees were deleted on 2026-08-11,
and the historical snapshots under `content/` on 2026-10-02. Git history keeps all of them.

---

## Safe working heuristics

- Confirm routes from `src/app/**/page.tsx`, not old docs.
- Confirm API routes from `src/app/api/**/route.ts`.
- Confirm nav/footer from `ConditionalLayout.tsx` and `Catalog97ToolShell.tsx`.
- Confirm portfolio behavior from `src/app/portfolio/page.tsx`.
- Confirm writing behavior from `src/app/writing/*` and `src/lib/blog.ts`.
- Confirm investments behavior from `src/app/investments/*`, `src/components/investments/*`,
  and the investments API routes.
- When adding a new data dashboard, follow the snapshot-driven pattern end to end
  (snapshot, builder, fail-soft fetch, accessors, API route, and a `loading.tsx`).
- A dashboard page is cached at Netlify's CDN only if it is listed in `cdnCachedPages`
  in `next.config.mjs`. It belongs there when its server render reads no clock, random
  number, live data, or Blobs. `SNAPSHOT_DRIVEN_DASHBOARDS.md` has the rule, and
  `src/lib/__tests__/edge-cache-policy.test.ts` names every page on the list and the
  dashboards kept off it, so a change to the list edits that test too.
