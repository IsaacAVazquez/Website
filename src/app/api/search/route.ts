import { NextRequest, NextResponse } from 'next/server';
import { getBlogPostSearchEntries } from '@/lib/blog';
import { caseStudiesData } from '@/constants/caseStudies';
import { buildQueryCacheHeaders } from '@/lib/apiCacheHeaders';
import { logger } from '@/lib/logger';
import { getClientIp, rateLimitResponse, searchRateLimiter } from '@/lib/rateLimit';
import { groupBy } from '@/lib/utils';
import { classifyToolSlug, getToolCategoryLabel } from '@/constants/toolCategories';

interface SearchableContent {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  url: string;
  type: 'project' | 'page' | 'post';
  category?: string;
  tags?: string[];
  publishedAt?: string;
}

// url, title, excerpt, category, type (defaults to 'page'). One line per route;
// tools that have a case study come from caseStudiesData instead.
const STATIC_PAGES: [string, string, string, string, 'project'?][] = [
  ['/', 'Isaac Vazquez', 'My background, selected work, newest writing, and the dashboards I built.', 'Site'],
  ['/about', 'About Isaac Vazquez', 'How I got from campaign data and QA to Berkeley Haas, and the habits I work by.', 'Site'],
  ['/portfolio', 'Portfolio & Case Studies', 'The four projects I\'d show first and the two jobs the product work came from, with the decisions behind them.', 'Projects'],
  ['/dashboards', 'Dashboards', 'The instruments I built and keep running, from football ledgers to markets and spaceflight.', 'Projects'],
  ['/resume', 'Resume - Isaac Vazquez', 'My résumé, covering Open Progress, Civitech, my 2026 growth internship at Juno, and my Berkeley Haas MBA.', 'Professional'],
  ['/contact', 'Contact Isaac Vazquez', 'How to reach me about full-time product roles, Haas, or anything on this site.', 'Contact'],
  ['/writing', 'Writing', 'Writing on PM workflows, agentic AI, fintech product thinking, reliability, and systems design.', 'Writing'],
  ['/accessibility', 'Accessibility', 'Accessibility commitments and conformance notes for this site, including WCAG references and how to report issues.', 'Site'],
  ['/privacy', 'Privacy', 'How this site handles browser storage, analytics, and personal information.', 'Site'],
  ['/now', 'Now', 'What I am focused on right now, from my second year at Haas to what I am building.', 'Site'],
  ['/changelog', 'Changelog', 'A running log of notable changes, new tools, and updates shipped across the site.', 'Site'],
  ['/arcade', 'Reactor Arcade', 'Reactor is a neon synthwave reflex game built into the site, a deliberate style experiment where you light the live cell, dodge the decoys, and keep the combo alive.', 'Site'],
  ['/agent-build-index', 'Agent Build Index', 'Weekly ranking of active public AI agent repositories by measured GitHub star movement.', 'AI & dev tools', 'project'],
  ['/score-pools', 'Score Pools', 'Exact-score prediction engine for pool play, with market-calibrated scoreline distributions, expected-points pick rankings, and leaderboard-aware recommendations from a checked-in odds snapshot.', 'Sports', 'project'],
  ['/score-pools/tracker', 'Score Pools Tracker', 'Running score tracker for exact-score prediction pools, with submitted picks scored against results, cumulative totals, and rival comparisons.', 'Sports', 'project'],
  ['/fantasy-football/trade-calculator', 'Fantasy Football Trade Calculator', 'A one-QB redraft trade estimate using expert consensus and league settings, priced on mock-draft ADP before the season and on rest-of-season rankings and this season\'s scoring once it starts.', 'Sports', 'project'],
  ['/fantasy-football/mock-draft', 'Fantasy Football Mock Draft Simulator', 'A practice draft room against simulated opponents built on the published consensus board and mock-draft ADP.', 'Sports', 'project'],
  ['/fantasy-football/draft-tracker', 'Fantasy Football Draft Tracker', 'Manual fantasy football draft tracker with snake-order picks, roster pressure, a room-relative Draft Outlook, and an expected return calculator.', 'Sports', 'project'],
  ['/fantasy-football/best-ball', 'Best Ball Rankings and Draft Tracker', 'Best ball rankings, room-relative draft value, contest economics, and draft help for Best Ball Mania and other Underdog-style formats.', 'Sports', 'project'],
  ['/fantasy-football/best-ball/draft-tracker', 'Best Ball Draft Tracker', 'A manual best ball draft tracker with contest specific roster targets, a room-relative Draft Outlook, Best Ball Mania field economics, and expected return math.', 'Sports', 'project'],
  ['/fantasy-football/weekly', 'Fantasy Football Weekly Rankings', "In-season weekly consensus rankings for flex and quarterback, with each player's opponent, expert range, and how widely he is rostered.", 'Sports', 'project'],
  ['/fantasy-football/waivers', 'Fantasy Football Waiver Targets', 'In-season waiver adds where the weekly expert consensus rank runs ahead of how widely a player is rostered.', 'Sports', 'project'],
];

// Search terms a title, excerpt, or case study does not carry (abbreviations,
// model and provider names, what people actually type). Keyed by route and
// appended to that route's indexed text.
const SEARCH_KEYWORDS: Record<string, string> = {
  '/': 'home portfolio Isaac Vazquez product analytics fintech builder Berkeley Bay Area',
  '/about': 'about Isaac Vazquez background bio product analytics civic tech fintech Berkeley',
  '/portfolio': 'Portfolio case studies product management fintech product analytics decision support AI workflows product tools projects',
  '/resume': 'Resume product QA analytics civic tech fintech product work Berkeley Bay Area',
  '/contact': 'Contact product analytics AI workflows fintech product collaboration Berkeley Bay Area',
  '/writing': 'Writing blog articles product management agentic AI fintech product reliability systems design',
  '/accessibility': 'accessibility WCAG conformance contrast keyboard screen reader inclusive design',
  '/investments': 'Investment research platform fintech product valuation dashboard portfolio tracking equity analysis stocks Investments Fintech Product Portfolio Tracking Equity Analysis',
  '/fantasy-football': 'Fantasy football rankings FantasyPros consensus tiers PPR half PPR standard scoring overall position QB RB WR TE draft assistant snake draft draft value expected return EV roster composition pick position waiver Fantasy Football Rankings Draft Tools Next.js TypeScript',
  '/fantasy-football/trade-calculator': 'Fantasy football trade calculator preseason one QB redraft trade estimate expert consensus ECR mock draft ADP PPR half PPR standard league settings roster size lineup player value Fantasy Football Trade Calculator Redraft Rankings',
  '/fantasy-football/mock-draft': 'Fantasy football mock draft simulator practice draft room simulated opponents snake draft one QB redraft consensus board ADP PPR half PPR standard draft slot strategy rehearsal Fantasy Football Mock Draft Draft Tools Rankings',
  '/fantasy-football/best-ball': 'Best ball rankings draft assistant draft tracker Underdog Best Ball Mania BBM Puppy Eliminator Weekly Winners Superflex roster construction stacking correlation advance rate tournament strategy draft value expected return EV pick position NFL fantasy football Best Ball Underdog Rankings Draft Tools Fantasy Football',
  '/news-pulse': 'News Pulse dashboard media analytics RSS aggregation sentiment analysis topic extraction Media Analytics Dashboard News Product Next.js',
  '/github-trending-pulse': 'GitHub trending pulse open source repositories languages topics developer ecosystem snapshot GitHub Open Source Developer Tools Dashboard',
  '/agent-build-index': 'AI agents agentic coding open source GitHub stars developer tools skills context MCP weekly trend index AI Agents GitHub Open Source Developer Tools',
  '/spacex-mission-control': 'SpaceX mission control launches Starship Falcon rockets Dragon space exploration dashboard SpaceX Space Launches Dashboard',
  '/march-madness-2026': 'March Madness 2026 NCAA tournament bracket basketball college seeds matchups analysis March Madness NCAA Basketball Tournament',
  '/polling-aggregator': 'Polling aggregator politics elections survey methodology averages political data dashboard Polling Politics Elections Data',
  '/museum-log': 'museum log art exhibitions visits cultural institutions personal log notes Museums Art Personal',
  '/mba-internship-notifications': 'full-time job search tracker business roles product strategy operations chief of staff MBA leadership programs greenhouse lever ashby career digest email recruiting application pipeline Job Search Recruiting Career',
  '/formula-1': 'Formula 1 F1 racing constructors drivers championship standings season results dashboard Formula 1 F1 Racing Sports Data Dashboard',
  '/fantasy-formula-1': 'Fantasy Formula 1 F1 optimizer team builder drivers constructors budget model prices projections OpenF1 sports data Fantasy Formula 1 F1 Optimizer Sports Data Dashboard',
  '/premier-league': 'Premier League soccer football EPL standings fixtures scorers form table England dashboard Premier League Soccer Sports Data Dashboard',
  '/la-liga': 'La Liga soccer football Spain standings table top scorers assists Real Madrid Barcelona dashboard La Liga Soccer Sports Data Dashboard',
  '/mlb': 'MLB baseball standings schedule scores divisions American League National League players dashboard MLB Baseball Sports Data Dashboard',
  '/nba': 'NBA basketball standings scoreboard leaders conferences East West playoffs play-in teams dashboard NBA Basketball Sports Data Dashboard',
  '/nfl': 'NFL football standings AFC NFC playoffs schedule stat leaders teams weekly dashboard NFL Football Sports Data Dashboard',
  '/world-cup-2026': 'World Cup 2026 FIFA soccer football groups standings knockout bracket round of 32 schedule fixtures host cities venues United States Canada Mexico dashboard World Cup FIFA Soccer Football Sports Data Dashboard',
  '/score-pools': 'score pools exact score prediction pick sheet Dixon-Coles scoreline distribution de-vig odds expected points optimizer leaderboard pool scoring predictions markets dashboard Score Pools Predictions Exact Score Dixon-Coles Expected Points Sports Data Dashboard',
  '/bay-area-transit': 'Bay Area Transit Pulse BART trains lines stations departures advisories elevator outages San Francisco Oakland civic dashboard BART Transit Bay Area Civic Data Dashboard',
  '/tech-startup-tracker': 'Tech startup tracker private companies valuations funding rounds momentum sectors stages venture capital market intelligence dashboard Startups Venture Capital Valuations Market Intelligence Dashboard',
  '/fintech-tools/interchange-iq': 'Interchange IQ payments pricing interchange economics processor comparison fintech tools fees Payments Interchange Pricing Fintech Product',
  '/fintech-tools/budget-planner': 'Budget planner monthly personal finance savings expenses categories income browser local storage Budget Personal Finance Fintech Product',
  '/fintech-tools/rent-vs-buy': 'Rent vs buy calculator break-even year home affordability mortgage opportunity cost down payment net worth fintech tools personal finance Rent vs Buy Personal Finance Housing Fintech Product',
  '/fintech-tools/offer-comparison': 'Offer comparison calculator job offer total compensation base salary bonus signing bonus equity grant RSU vesting schedule retirement match four year comparison fintech tools personal finance Job Offers Compensation Fintech Product',
  '/golf': 'PGA Tour golf dashboard leaderboard golfer drilldown cut line round movement sports data Next.js TypeScript Golf PGA Tour Sports Data Dashboard Next.js',
  '/earthquake-pulse': 'earthquake pulse USGS seismic monitor magnitude depth tsunami significant quakes regions distribution global geojson dashboard Next.js TypeScript Earthquakes USGS Data Visualization Dashboard Next.js',
  '/travel': 'Travel planner trip itinerary vacation planning trip tracker travel journal day-by-day activities browser local storage no account Next.js TypeScript Travel Itinerary Journal Personal Productivity Next.js',
  '/travel-deals': 'Travel deal lab how to find travel deals cheap flights when to book flights hotel deals points miles award value cents per point trip budget fare price alert booking window optimizer Next.js TypeScript Travel Deals Flights Points & Miles Budgeting Next.js',
  '/ai-dev-tools': 'AI dev tools coding agents Cursor Claude Code GitHub Copilot Devin Cline OpenCode Kilo Code pricing models GitHub stars release cadence developer tools directory AI Dev Tools Coding Agents Developer Tools Dashboard',
  '/flight-tracker': 'Flight tracker flight log flight history past flights on-time performance delays cancellations airport airline aircraft tail number miles flown passport Flighty import live position FAA delays DOT BTS browser local storage Flights Travel Personal D3 Data Visualization',
  '/food-map': 'Food map restaurants curated city guide Austin San Francisco New York New Orleans Los Angeles Miami Atlanta Tokyo Copenhagen San Sebastian curator cuisine filters deep-linkable Austin Food Restaurants City Guide',
  '/recipe-finder': 'Recipe finder cooking recipes cuisine diet meal ingredients kitchen pantry browser local storage personal Recipes Cooking Food Personal',
  '/blackjack-trainer': 'Blackjack trainer basic strategy chart practice table hit stand double split surrender card counting Hi-Lo REKO running count dealer soft 17 browser local storage Blackjack Basic Strategy Card Counting Practice Personal',
  '/wine-cellar': 'Wine cellar bottles tracker regions varietals vintages tasting notes ratings personal collection browser local storage Wine Cellar Tasting Notes Personal',
  '/frontier-models': 'Frontier models AI LLM tracker OpenAI Anthropic Google Meta context window pricing modality benchmarks providers release dates AI LLMs Frontier Models Dashboard',
  '/decision-lab': 'Decision lab decision making weighted scoring criteria options tradeoffs analysis framework presets decision support tool Decision Support Analysis Frameworks Tool',
  '/enablement-assistant': 'automation enablement assistant quality engineering test automation platform team tooling standards onboarding troubleshooting CI reporting documentation gaps Platform Enablement Quality Engineering Test Automation Tool',
  '/now': 'now page current focus projects priorities what I am working on status update',
  '/changelog': 'changelog updates releases new tools shipped changes history site log',
  '/dashboards': 'dashboards live data tools index sports markets spaceflight civic trackers calculators snapshot refresh',
  '/fantasy-football/weekly': 'Fantasy football weekly rankings in season consensus flex quarterback opponent expert range rostered start sit Fantasy Football Rankings Weekly',
  '/fantasy-football/waivers': 'Fantasy football waiver wire targets adds in season consensus rank rostered percentage percentile pickup Fantasy Football Waivers Weekly',
  '/fantasy-football/draft-tracker': 'Fantasy football draft assistant draft tracker snake order roster pressure Draft Outlook expected return redraft recommendations recap Fantasy Football Draft Tools Redraft',
  '/fantasy-football/best-ball/draft-tracker': 'Best ball draft assistant draft tracker Underdog contest roster targets Draft Outlook Best Ball Mania expected return Fantasy Football Best Ball Draft Tools',
  '/score-pools/tracker': 'Score pools tracker exact score prediction pool picks results scoring rules cumulative totals rivals leaderboard Score Pools Prediction Tracker',
  '/arcade': 'arcade Reactor game synthwave neon reflex reaction combo browser style experiment play',
};

// Build the searchable corpus: blog posts + project case studies + the
// remaining curated static page entries. The matcher below stays
// substring + tag based — only the corpus expands.
async function getAllSearchableContent(): Promise<SearchableContent[]> {
  const content: SearchableContent[] = [];

  // ---- Blog posts (every published article under content/blog) -----------
  try {
    const posts = getBlogPostSearchEntries();
    for (const post of posts) {
      content.push({
        id: `post-${post.slug}`,
        title: post.title,
        excerpt: post.excerpt,
        content: [post.searchText, post.title, post.excerpt, post.category, post.tags.join(' ')]
          .filter(Boolean)
          .join(' '),
        url: `/writing/${post.slug}`,
        type: 'post',
        category: post.category,
        tags: post.tags,
        publishedAt: post.publishedAt,
      });
    }
  } catch (err) {
    logger.error('Search corpus: failed to load blog posts', err);
  }

  // ---- Project case studies ---------------------------------------------
  // A case study that names a live tool redirects there from
  // /portfolio/<slug>, so its entry points at the tool itself.
  for (const study of Object.values(caseStudiesData)) {
    const category = getToolCategoryLabel(classifyToolSlug(study.slug));
    content.push({
      id: `project-case-${study.slug}`,
      title: study.title,
      excerpt: study.description,
      content: [
        study.title,
        study.description,
        study.role,
        study.tools.join(' '),
        study.metrics,
        study.overview?.summary ?? '',
        category,
      ]
        .filter(Boolean)
        .join(' '),
      url: study.link?.startsWith('/') ? study.link : `/portfolio/${study.slug}`,
      type: 'project',
      category,
      tags: study.tools,
    });
  }

  // ---- Pages with no case study -----------------------------------------
  // Tools with a case study are indexed above, so a URL already in the corpus
  // is skipped here rather than listed twice.
  for (const [url, title, excerpt, category, type = 'page'] of STATIC_PAGES) {
    if (content.some((item) => item.url === url)) continue;
    content.push({
      id: `page-${url.slice(1).replace(/\//g, '-') || 'home'}`,
      title,
      excerpt,
      content: `${title} ${excerpt} ${category}`,
      url,
      type,
      category,
    });
  }

  for (const item of content) {
    const keywords = Object.hasOwn(SEARCH_KEYWORDS, item.url) ? SEARCH_KEYWORDS[item.url] : undefined;
    if (keywords) item.content += ` ${keywords}`;
  }

  return content;
}

const CORPUS_TTL_MS = 10 * 60 * 1000;
let cachedCorpus: { content: SearchableContent[]; expiresAt: number } | null = null;

/**
 * The corpus, kept in memory in production. It expires so a scheduled post
 * shows up on its date and a bad read does not last, and a build that found no
 * posts is never kept. Development rebuilds it, so an edited post shows at once.
 */
async function getSearchCorpus(): Promise<SearchableContent[]> {
  if (cachedCorpus && cachedCorpus.expiresAt > Date.now()) return cachedCorpus.content;
  const content = await getAllSearchableContent();
  if (process.env.NODE_ENV === 'production' && content.some((item) => item.type === 'post')) {
    cachedCorpus = { content, expiresAt: Date.now() + CORPUS_TTL_MS };
  }
  return content;
}

// Hand-written answers for a few hidden queries. They only show when the whole
// query matches a key after normalizing case, punctuation, and spacing, so they
// never leak into unrelated searches. "resume" is left out on purpose because
// it already returns the /resume page as the top result.
function answer(id: string, title: string, excerpt: string, url: string, category = 'Site'): SearchableContent {
  return { id: `answer-${id}`, title, excerpt, content: '', url, type: 'page', category };
}

const MONET_ANSWER = answer(
  'monet',
  'Monet on the home page',
  'If you hover over my name in the header, or over my portrait on the home page or the about page, they turn into paintings.',
  '/',
);
const KONAMI_ANSWER = answer(
  'konami',
  'Konami code',
  'Press up up down down left right left right B A on any page and something happens. On most pages it ends with a link to the arcade, Mission Control answers it on its own, and inside the arcade it is worth trying too.',
  '/arcade',
);
const HIRE_ANSWER = answer(
  'hire',
  'Get in touch',
  'If you want to talk about a product role or a project, the contact page is the quickest way to reach me.',
  '/contact', 'Contact',
);
const EASTER_EGG_ANSWER = answer(
  'easter-eggs',
  'Easter eggs',
  "There are a few hidden around the site, from something on the home page, to a note in the browser console, to a couple I'll leave for you to find.",
  '/',
);

// The hints below each point at one easter egg without giving the trigger
// away in full. docs/EASTER_EGGS.md has the whole list.
const DARKROOM_ANSWER = answer(
  'darkroom',
  'Darkroom',
  'The light switch in the header does more than change the theme if you flip it enough times in a row.',
  '/',
);
const STAMP_ANSWER = answer(
  'stamp',
  'Rubber stamp',
  'The wordmark in the footer works like a rubber stamp, and the press notices if you stamp it enough times in a row.',
  '/',
);
const NIGHT_SHIFT_ANSWER = answer(
  'night-shift',
  'Night shift',
  'The tab title changes when you switch away from the site, and it reads differently after midnight.',
  '/',
);
const THIRTY_LIVES_ANSWER = answer(
  'thirty-lives',
  '30 lives',
  'The Konami code works in the arcade too, and it does there what it did in Contra.',
  '/arcade',
);
const TEAPOT_ANSWER = answer(
  'teapot',
  'Teapot',
  "There's a teapot at /teapot. It can't brew coffee, and it answers with the status code that says so.",
  '/teapot',
);
const COLOPHON_ANSWER = answer(
  'colophon',
  'Colophon',
  'The stack, the typefaces, and the inks behind the site are listed in a plain text file at /humans.txt.',
  '/humans.txt',
);

const COFFEE_ANSWER = answer(
  'coffee',
  'Coffee',
  "I can't brew coffee here. The teapot at /teapot will tell you the same thing, with the status code to prove it.",
  '/teapot',
);
const HELLO_ANSWER = answer(
  'hello',
  'Hello',
  "Hi, thanks for stopping by. If you want to talk, the contact page is the quickest way to reach me.",
  '/contact',
);
const MISPRINT_ANSWER = answer(
  'misprint',
  'The misprint',
  "Any address that doesn't exist gets a sheet that came off the press wrong, and this link is one of them.",
  '/404',
);
const NOW_ANSWER = answer(
  'now',
  "What I'm doing now",
  "What I'm focused on, what I'm building, and where I am, on one page that carries the month I last updated it.",
  '/now',
);

const HIDDEN_ANSWERS: Record<string, SearchableContent> = {
  coffee: COFFEE_ANSWER,
  espresso: COFFEE_ANSWER,
  hello: HELLO_ANSWER,
  hey: HELLO_ANSWER,
  howdy: HELLO_ANSWER,
  '404': MISPRINT_ANSWER,
  misprint: MISPRINT_ANSWER,
  now: NOW_ANSWER,
  'what is isaac doing now': NOW_ANSWER,
  'what are you doing now': NOW_ANSWER,
  'take me somewhere': answer(
    'site-transit',
    'The Site Transit Authority',
    'A fictional railway through sports, museums, food, wine, and a very long branch to Mission Control. Pick a station.',
    '/back-room/transit',
  ),
  '1997': answer(
    '1997',
    'Greetings From 1997',
    'Beveled buttons, a guestbook, and a homepage that is permanently under construction.',
    '/back-room/1997',
  ),
  monet: MONET_ANSWER,
  konami: KONAMI_ANSWER,
  'konami code': KONAMI_ANSWER,
  'cheat code': KONAMI_ANSWER,
  'cheat codes': KONAMI_ANSWER,
  'hire me': HIRE_ANSWER,
  'hire isaac': HIRE_ANSWER,
  'easter egg': EASTER_EGG_ANSWER,
  'easter eggs': EASTER_EGG_ANSWER,
  darkroom: DARKROOM_ANSWER,
  safelight: DARKROOM_ANSWER,
  stamp: STAMP_ANSWER,
  'rubber stamp': STAMP_ANSWER,
  'night shift': NIGHT_SHIFT_ANSWER,
  contra: THIRTY_LIVES_ANSWER,
  '30 lives': THIRTY_LIVES_ANSWER,
  'thirty lives': THIRTY_LIVES_ANSWER,
  teapot: TEAPOT_ANSWER,
  '418': TEAPOT_ANSWER,
  'i m a teapot': TEAPOT_ANSWER,
  humans: COLOPHON_ANSWER,
  'humans txt': COLOPHON_ANSWER,
  colophon: COLOPHON_ANSWER,
};

function findHiddenAnswer(query: string): SearchableContent | undefined {
  const key = query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return Object.hasOwn(HIDDEN_ANSWERS, key) ? HIDDEN_ANSWERS[key] : undefined;
}

// Every word is looked for in the whole corpus, so both are capped. The longest
// article title was 104 characters and the wordiest 18 words on 2026-12-22, so
// a pasted title fits. A longer query is cut and still gets results, because
// the page reads an error as search being down.
const MAX_QUERY_LENGTH = 200;
const MAX_QUERY_WORDS = 24;

/** How often `word` occurs in `text`, counting no further than `max`. */
function countOccurrences(text: string, word: string, max: number): number {
  let count = 0;
  let index = text.indexOf(word);
  while (index !== -1 && count < max) {
    count += 1;
    index = text.indexOf(word, index + word.length);
  }
  return count;
}

function calculateRelevanceScore(content: SearchableContent, query: string): number {
  const allWords = query.toLowerCase().split(/\s+/).filter(word => word.length > 0);
  // Rejoined from the words, so a stray space around or inside the query does
  // not cost a title its exact-match bonus.
  const queryLower = allWords.join(' ');
  // Each different word is looked for once and scored as often as it was typed.
  const queryWords = [...groupBy(allWords, word => word)]
    .slice(0, MAX_QUERY_WORDS)
    .map(([word, uses]) => ({ word, uses: uses.length }));

  // Every query word has to appear somewhere in the item (AND), or "Josh
  // Allen" matched any page holding "allen" and "zz a" matched them all. The
  // newline keeps a word from matching across two fields.
  const haystack = [content.title, content.excerpt, content.category, ...(content.tags ?? []), content.content]
    .join('\n')
    .toLowerCase();
  if (!queryWords.every(({ word }) => haystack.includes(word))) return 0;

  let score = 0;

  // Each field adds its weight once per query word it contains. The title
  // weighs most, and double when the whole query is the title.
  const fields: [string | undefined, number][] = [
    [content.title, content.title.toLowerCase() === queryLower ? 100 : 50],
    [content.excerpt, 20],
    [content.category, 15],
    ...(content.tags ?? []).map((tag): [string, number] => [tag, 10]),
  ];
  for (const [field, weight] of fields) {
    const text = field?.toLowerCase();
    if (!text) continue;
    for (const { word, uses } of queryWords) {
      if (text.includes(word)) score += weight * uses;
    }
  }

  // Body matches carry less weight than a title, even in a long article.
  // Count substring occurrences, mirroring the .includes() matching used by
  // the fields above. This avoids the ASCII-only `\b` word-boundary regex,
  // which silently dropped tokens with punctuation or accents (e.g. "c++",
  // ".net", "café") from the content-field score.
  const contentLower = content.content.toLowerCase();
  queryWords.forEach(({ word, uses }) => {
    score += countOccurrences(contentLower, word, 3) * 2 * uses;
  });

  // Boost newer content slightly. Gated on score > 0, like the project boost
  // below, so a recent post that matches nothing never enters the results.
  if (score > 0 && content.publishedAt) {
    const publishDate = new Date(content.publishedAt);
    const now = new Date();
    const daysSincePublish = (now.getTime() - publishDate.getTime()) / (1000 * 60 * 60 * 24);

    // Boost content published in the last 30 days
    if (daysSincePublish <= 30) {
      score += 5;
    }
  }

  // Prioritize project case studies over writing: when an item already matches
  // the query, give projects a modest edge so they surface above comparable
  // posts. The bump (12) is smaller than a single title/excerpt hit, so strong
  // writing matches still win — only near-ties tilt toward projects. Gated on
  // score > 0 so a non-matching project never enters the results.
  if (score > 0 && content.type === 'project') {
    score += 12;
  }

  return score;
}

// Lower rank sorts first. Projects ahead of writing ahead of utility pages —
// the stable tiebreak behind the relevance score (see PROJECT boost above).
const TYPE_RANK: Record<SearchableContent['type'], number> = { project: 0, post: 1, page: 2 };

type ScoredContent = SearchableContent & { relevanceScore?: number };

function searchContent(content: SearchableContent[], query: string, type?: string, category?: string): ScoredContent[] {
  let filteredContent = content;

  // Apply type filter
  if (type && type !== 'all') {
    filteredContent = filteredContent.filter(item => item.type === type);
  }

  // Apply category filter
  if (category && category !== 'all') {
    filteredContent = filteredContent.filter(item =>
      item.category?.toLowerCase() === category.toLowerCase()
    );
  }

  // If no query, return the filtered corpus in a stable total order: dated
  // entries (blog posts) first by recency, then everything else by title.
  // (Pages and case studies carry no publishedAt, so a "both have dates"
  // check alone yielded a non-total, input-order-dependent ordering.)
  if (!query.trim()) {
    return filteredContent.slice().sort((a, b) => {
      if (a.publishedAt && b.publishedAt) {
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      }
      if (a.publishedAt) return -1;
      if (b.publishedAt) return 1;
      return a.title.localeCompare(b.title);
    });
  }

  // Calculate relevance scores and filter
  const scoredResults = filteredContent
    .map(item => ({
      ...item,
      relevanceScore: calculateRelevanceScore(item, query)
    }))
    .filter(item => item.relevanceScore > 0)
    .sort((a, b) =>
      b.relevanceScore - a.relevanceScore ||
      TYPE_RANK[a.type] - TYPE_RANK[b.type] ||
      a.title.localeCompare(b.title)
    );

  return scoredResults;
}

export async function GET(request: NextRequest) {
  const rate = searchRateLimiter.check(`search:${getClientIp(request)}`);
  if (!rate.success) return rateLimitResponse(rate);

  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get('q') || '').slice(0, MAX_QUERY_LENGTH);
    const type = searchParams.get('type') || 'all';
    const category = searchParams.get('category') || 'all';
    const parsedLimit = Number.parseInt(searchParams.get('limit') ?? '', 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;

    // Get all searchable content
    const allContent = await getSearchCorpus();

    // Perform search
    const matched = searchContent(allContent, query, type, category);

    // A hidden answer goes on top of an unfiltered search, replacing any normal
    // result for the same URL so the list never shows that page twice.
    const hiddenAnswer = type === 'all' && category === 'all' ? findHiddenAnswer(query) : undefined;
    const results: ScoredContent[] = hiddenAnswer
      ? [hiddenAnswer, ...matched.filter((item) => item.url !== hiddenAnswer.url)]
      : matched;

    // Limit results
    const limitedResults = results.slice(0, limit);

    // Format results for response
    const searchResults = limitedResults.map(item => ({
      id: item.id,
      title: item.title,
      excerpt: item.excerpt,
      url: item.url,
      type: item.type,
      category: item.category,
      tags: item.tags,
      publishedAt: item.publishedAt,
      relevanceScore: item.relevanceScore,
    }));

    return NextResponse.json({
      results: searchResults,
      total: results.length,
      query,
      filters: { type, category }
    }, {
      // Without the names, Netlify's edge cache keys /api/search only on Next's
      // internal params (its default Netlify-Vary), so a single cached response
      // was served for every q/type/category and search filtering silently
      // no-op'd in production while working in `next dev`.
      headers: buildQueryCacheHeaders('public, max-age=3600, stale-while-revalidate=86400', ['q', 'type', 'category', 'limit']),
    });

  } catch (error) {
    logger.error('Search API error', error);
    return NextResponse.json(
      { error: 'Search failed', results: [], total: 0 },
      { status: 500 }
    );
  }
}
