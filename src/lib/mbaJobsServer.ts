import { getStore } from "@netlify/blobs";
import { load } from "cheerio";
import { after } from "next/server";
import type {
  MBAATSType,
  MBACompany,
  MBAJob,
  MBAJobsApiResponse,
  MBAJobsSourceStatus,
} from "@/types/mba-jobs";
import { MBA_COMPANIES } from "@/constants/mba-companies";
import { getPostedAtTime, matchMBAJobRole, normalizeMBAJobText } from "@/lib/mba-job-matching";
import { mbaJobsRateLimiter } from "@/lib/rateLimit";
import { logger } from "@/lib/logger";
import {
  hasNetlifyRuntime,
  readDurableJson,
  RUNTIME_STORE,
  withTimeout,
  writeDurableJson,
} from "@/lib/netlifyBlobs";
import { spendSharedBudget } from "@/lib/sharedBudget";
import type { DataDeliveryStatus } from "@/lib/dataRevision";
import { recordRuntimeSurfaceHeartbeat } from "@/lib/runtimeSurfaceHeartbeat";

const TIMEOUT_MS = 8_000;
const MAX_SNIPPET_LENGTH = 220;
// The job card clamps the snippet to 3 lines of at most 54ch, so the response
// carries no more than that. Role matching still reads the longer text.
const SERVED_SNIPPET_LENGTH = 160;
const DIRECT_HTML_DETAIL_CONCURRENCY = 6;
const SMARTRECRUITERS_DETAIL_CONCURRENCY = 6;
const SMARTRECRUITERS_PAGE_SIZE = 100;
const SMARTRECRUITERS_MAX_PAGES = 5;
const ADZUNA_RESULTS_PER_PAGE = 25;
type PollableMBACompany = MBACompany & {
  atsType: Exclude<MBAATSType, "manual" | "external-api">;
};
type GreenhouseMBACompany = MBACompany & { atsType: "greenhouse" };
type LeverMBACompany = MBACompany & { atsType: "lever" };
type AshbyMBACompany = MBACompany & { atsType: "ashby" };
type SmartRecruitersMBACompany = MBACompany & { atsType: "smartrecruiters" };
type DirectHtmlMBACompany = MBACompany & { atsType: "direct-html" };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// cheerio's parser knows every named entity and maps a numeric one past
// U+10FFFF to the replacement character. Escaping "<" first keeps the markup
// as text, so tags are still stripped by normalizeJobSnippet's own pattern.
function decodeHtmlEntities(value: string): string {
  let output = value;
  for (let pass = 0; pass < 2; pass += 1) {
    const decoded = load(output.replace(/</g, "&lt;"), null, false).text();
    if (decoded === output) break;
    output = decoded;
  }
  return output;
}

function truncatePlainText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;

  const candidate = value.slice(0, maxLength + 1).trim();
  const boundary = candidate.slice(0, maxLength).lastIndexOf(" ");
  const cutIndex = boundary >= Math.floor(maxLength * 0.6) ? boundary : maxLength;
  return `${candidate.slice(0, cutIndex).trimEnd()}…`;
}

function htmlToPlainText(html: string): string {
  return decodeHtmlEntities(html)
    .replace(/<[^>]*>/g, " ")
    // A tag the prefix cut below left open.
    .replace(/<[^>]*$/, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// A scan downloads about 100 MB of descriptions and keeps the first
// MAX_SNIPPET_LENGTH characters of each. Decoding all of it took most of the
// scan's CPU time, so a long description is decoded from its opening, and
// from the whole text only when the opening holds too little. The margin
// covers an entity the cut split. On 2026-12-10 an opening this long was
// enough for all but 15 of 7,449 descriptions.
const SNIPPET_SOURCE_LENGTH = 1_200;
const SNIPPET_CUT_MARGIN = 100;

function normalizeJobSnippet(html: string): string | null {
  let plainText =
    html.length > SNIPPET_SOURCE_LENGTH
      ? htmlToPlainText(html.slice(0, SNIPPET_SOURCE_LENGTH))
      : "";
  if (plainText.length <= MAX_SNIPPET_LENGTH + SNIPPET_CUT_MARGIN) {
    plainText = htmlToPlainText(html);
  }

  if (!plainText) return null;
  return truncatePlainText(plainText, MAX_SNIPPET_LENGTH);
}

function trimServedSnippet(snippet: string | null): string | null {
  return snippet ? truncatePlainText(snippet, SERVED_SNIPPET_LENGTH) : null;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    // Some ATS responses exceed Next's 2 MB fetch-cache limit. The route's
    // normalized in-memory cache and response cache handle reuse instead.
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  return (await res.json()) as T;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    // Some careers pages exceed Next's 2 MB fetch-cache limit. The route's
    // normalized in-memory cache and response cache handle reuse instead.
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  return await res.text();
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

function buildMBAJob(
  company: MBACompany,
  job: Omit<MBAJob, "companyId" | "companyName" | "category" | "atsType">
): MBAJob {
  return {
    ...job,
    snippet: trimServedSnippet(job.snippet),
    companyId: company.id,
    companyName: company.name,
    category: company.category,
    atsType: company.atsType,
  };
}

// ---------------------------------------------------------------------------
// Greenhouse
// ---------------------------------------------------------------------------

interface GHJob {
  id: number;
  title: string;
  location: { name: string };
  absolute_url: string;
  // `first_published` is when the posting first went live; `updated_at` moves on
  // any later edit, so it overstates recency. Prefer first_published for the
  // posted date and fall back to updated_at only when it's absent.
  first_published?: string;
  updated_at: string;
  departments: { name: string }[];
  content?: string;
}

async function fetchGreenhouse(company: GreenhouseMBACompany): Promise<MBAJob[]> {
  const data = await fetchJson<{ jobs: GHJob[] }>(
    `https://boards-api.greenhouse.io/v1/boards/${company.sourceKey}/jobs?content=true`
  );

  return data.jobs.flatMap((job) => {
    const snippet = job.content ? normalizeJobSnippet(job.content) : null;
    const match = matchMBAJobRole({
      title: job.title,
      department: job.departments?.[0]?.name,
      location: job.location?.name,
      snippet,
    });
    if (!match) return [];
    return buildMBAJob(company, {
      id: `${company.id}-${job.id}`,
      title: job.title,
      location: job.location?.name ?? "Remote",
      department: job.departments?.[0]?.name ?? "General",
      applyUrl: job.absolute_url,
      postedAt: job.first_published ?? job.updated_at,
      snippet,
      roleType: match.roleType,
      roleFamilies: match.roleFamilies,
    });
  });
}

// ---------------------------------------------------------------------------
// Lever
// ---------------------------------------------------------------------------

interface LeverPosting {
  id: string;
  text: string;
  categories: {
    team?: string;
    commitment?: string;
    level?: string;
    location?: string;
  };
  hostedUrl: string;
  createdAt: number;
}

async function fetchLever(company: LeverMBACompany): Promise<MBAJob[]> {
  const data = await fetchJson<LeverPosting[]>(
    `https://api.lever.co/v0/postings/${company.sourceKey}?mode=json`
  );

  return data.flatMap((job) => {
    const match = matchMBAJobRole({
      title: job.text,
      department: job.categories?.team,
      location: job.categories?.location,
      snippet: job.categories?.level ?? null,
      employmentType: job.categories?.commitment ?? null,
    });
    if (!match) return [];
    return buildMBAJob(company, {
      id: `${company.id}-${job.id}`,
      title: job.text,
      location: job.categories?.location ?? "Remote",
      department: job.categories?.team ?? "General",
      applyUrl: job.hostedUrl,
      postedAt: new Date(job.createdAt).toISOString(),
      snippet: null,
      roleType: match.roleType,
      roleFamilies: match.roleFamilies,
    });
  });
}

// ---------------------------------------------------------------------------
// Ashby
// ---------------------------------------------------------------------------

interface AshbyJobPosting {
  id: string;
  title: string;
  updatedAt?: string | null;
  publishedAt?: string | null;
  publishedDate?: string | null;
  department?: string | null;
  departmentName?: string | null;
  team?: string | null;
  teamName?: string | null;
  location?: string | null;
  locationName?: string | null;
  workplaceType?: string | null;
  employmentType?: string | null;
  jobUrl?: string | null;
  descriptionHtml?: string | null;
  descriptionPlain?: string | null;
  isListed?: boolean;
}

interface AshbyPostingApiResponse {
  jobs?: AshbyJobPosting[];
}

function getAshbyJobText(value?: string | null): string | null {
  if (!value) return null;
  return normalizeJobSnippet(value);
}

async function fetchAshby(company: AshbyMBACompany): Promise<MBAJob[]> {
  const data = await fetchJson<AshbyPostingApiResponse>(
    `https://api.ashbyhq.com/posting-api/job-board/${company.sourceKey}?includeCompensation=true`
  );
  const postings = data.jobs ?? [];

  return postings
    .filter((job) => job.isListed !== false)
    .flatMap((job) => {
      const department = job.team ?? job.teamName ?? job.department ?? job.departmentName;
      const location = job.location ?? job.locationName ?? job.workplaceType;
      const snippet =
        getAshbyJobText(job.descriptionPlain) ?? getAshbyJobText(job.descriptionHtml);
      const match = matchMBAJobRole({
        title: job.title,
        department,
        location,
        snippet,
        employmentType: job.employmentType,
      });
      if (!match) return [];
      return buildMBAJob(company, {
        id: `${company.id}-${job.id}`,
        title: job.title.trim(),
        location: location ?? "Remote",
        department: department ?? "General",
        applyUrl: job.jobUrl ?? `https://jobs.ashbyhq.com/${company.sourceKey}/${job.id}`,
        // Same rule as Greenhouse: an edit moves updatedAt, so it is the last resort.
        postedAt:
          job.publishedAt ?? job.publishedDate ?? job.updatedAt ?? new Date().toISOString(),
        snippet,
        roleType: match.roleType,
        roleFamilies: match.roleFamilies,
      });
    });
}

// ---------------------------------------------------------------------------
// SmartRecruiters
// ---------------------------------------------------------------------------

interface SmartRecruitersPosting {
  id: string;
  name: string;
  releasedDate?: string | null;
  location?: {
    city?: string | null;
    region?: string | null;
    country?: string | null;
    remote?: boolean | null;
  } | null;
  department?: { label?: string | null } | null;
  function?: { label?: string | null } | null;
  typeOfEmployment?: { label?: string | null } | null;
  ref?: string | null;
}

interface SmartRecruitersListResponse {
  totalFound?: number;
  content?: SmartRecruitersPosting[];
}

interface SmartRecruitersPostingDetail extends SmartRecruitersPosting {
  applyUrl?: string | null;
  jobAd?: {
    sections?: Record<string, { text?: string | null } | undefined>;
  } | null;
}

function formatSmartRecruitersLocation(
  location: SmartRecruitersPosting["location"]
): string {
  if (!location) return "Remote";
  const parts = [location.city, location.region, location.country]
    .filter((part): part is string => !!part?.trim())
    .map((part) => part.trim());
  if (location.remote) {
    return parts.length > 0 ? `${parts.join(", ")} / Remote` : "Remote";
  }
  return parts.length > 0 ? parts.join(", ") : "Remote";
}

function getSmartRecruitersSnippet(detail: SmartRecruitersPostingDetail): string | null {
  const sections = detail.jobAd?.sections;
  if (!sections) return null;
  const raw = [
    sections.jobDescription?.text,
    sections.qualifications?.text,
    sections.additionalInformation?.text,
  ]
    .filter(Boolean)
    .join(" ");
  return raw ? normalizeJobSnippet(raw) : null;
}

async function fetchSmartRecruiters(
  company: SmartRecruitersMBACompany
): Promise<MBAJob[]> {
  const listUrl = new URL(
    `https://api.smartrecruiters.com/v1/companies/${company.sourceKey}/postings`
  );
  listUrl.searchParams.set("limit", String(SMARTRECRUITERS_PAGE_SIZE));
  const firstPage = await fetchJson<SmartRecruitersListResponse>(listUrl.toString());
  const pageCount = Math.min(
    Math.ceil((firstPage.totalFound ?? 0) / SMARTRECRUITERS_PAGE_SIZE),
    SMARTRECRUITERS_MAX_PAGES
  );
  const laterPages = await Promise.all(
    Array.from({ length: Math.max(pageCount - 1, 0) }, (_, index) => {
      listUrl.searchParams.set(
        "offset",
        String((index + 1) * SMARTRECRUITERS_PAGE_SIZE)
      );
      return fetchJson<SmartRecruitersListResponse>(listUrl.toString());
    })
  );
  const postings = [firstPage, ...laterPages].flatMap(
    (page) => page.content ?? []
  );

  const matchedSeeds = postings.flatMap((job) => {
    const department = job.department?.label ?? job.function?.label ?? "General";
    const location = formatSmartRecruitersLocation(job.location);
    const match = matchMBAJobRole({
      title: job.name,
      department,
      location,
      employmentType: job.typeOfEmployment?.label,
    });
    if (!match) return [];
    return [{ job, department, location, match }];
  });

  const results = await mapWithConcurrency(
    matchedSeeds,
    SMARTRECRUITERS_DETAIL_CONCURRENCY,
    async ({ job, department, location, match }) => {
      let detail: SmartRecruitersPostingDetail | null;
      try {
        detail = await fetchJson<SmartRecruitersPostingDetail>(
          `https://api.smartrecruiters.com/v1/companies/${company.sourceKey}/postings/${job.id}`
        );
      } catch {
        detail = null;
      }

      return buildMBAJob(company, {
        id: `${company.id}-${job.id}`,
        title: job.name.trim(),
        location: detail ? formatSmartRecruitersLocation(detail.location) : location,
        department: detail?.department?.label ?? detail?.function?.label ?? department,
        applyUrl:
          detail?.applyUrl ??
          `https://jobs.smartrecruiters.com/${company.sourceKey}/${job.id}`,
        postedAt: detail?.releasedDate ?? job.releasedDate ?? new Date().toISOString(),
        snippet: detail ? getSmartRecruitersSnippet(detail) : null,
        roleType: match.roleType,
        roleFamilies: match.roleFamilies,
      });
    }
  );

  return results;
}

// ---------------------------------------------------------------------------
// Direct HTML
// ---------------------------------------------------------------------------

interface DirectHtmlJobSeed {
  id: string;
  title: string;
  location: string;
  department: string;
  applyUrl: string;
  detailUrl?: string;
  postedAt?: string;
  snippet?: string | null;
}

interface DirectHtmlJobDetail {
  title?: string;
  location?: string;
  department?: string;
  applyUrl?: string;
  postedAt?: string;
  snippet?: string | null;
}

interface DirectHtmlParser {
  jobsUrl: string;
  parseList: (html: string) => DirectHtmlJobSeed[];
  parseDetail?: (html: string, seed: DirectHtmlJobSeed) => DirectHtmlJobDetail;
}

function parseNextData<T>(html: string): T {
  const $ = load(html);
  const raw = $('script#__NEXT_DATA__[type="application/json"]').html();

  if (!raw) {
    throw new Error("Next.js page payload missing __NEXT_DATA__");
  }

  return JSON.parse(raw) as T;
}

interface MiroOpenPositionsPageData {
  props: {
    pageProps: {
      jobs?: Array<{
        id: number;
        title: string;
        location?: string | null;
        departmentName?: string | null;
      }>;
    };
  };
}

interface MiroVacancyPageData {
  props: {
    pageProps: {
      title: string;
      department?: string | null;
      location?: string | null;
      content?: string | null;
    };
  };
}

const DIRECT_HTML_PARSERS: Record<string, DirectHtmlParser> = {
  miro: {
    jobsUrl: "https://us.miro.com/careers/open-positions/",
    parseList(html) {
      const data = parseNextData<MiroOpenPositionsPageData>(html);
      const jobs = data.props.pageProps.jobs ?? [];

      return jobs.map((job) => {
        const applyUrl = `https://us.miro.com/careers/vacancy/${job.id}/`;
        return {
          id: `${job.id}`,
          title: job.title.trim(),
          location: job.location?.trim() || "Remote",
          department: job.departmentName?.trim() || "General",
          applyUrl,
          detailUrl: applyUrl,
          postedAt: "",
        };
      });
    },
    parseDetail(html, seed) {
      const data = parseNextData<MiroVacancyPageData>(html);
      const pageProps = data.props.pageProps;

      return {
        location: pageProps.location?.trim() || seed.location,
        department: pageProps.department?.trim() || seed.department,
        snippet: pageProps.content ? normalizeJobSnippet(pageProps.content) : null,
        postedAt: "",
      };
    },
  },
};

async function fetchDirectHtml(company: DirectHtmlMBACompany): Promise<MBAJob[]> {
  const parser = DIRECT_HTML_PARSERS[company.sourceKey];
  if (!parser) {
    throw new Error(`Direct HTML parser missing for ${company.sourceKey}`);
  }

  const html = await fetchText(company.jobsUrl ?? parser.jobsUrl);
  const seeds = parser.parseList(html);

  const results = await mapWithConcurrency(
    seeds,
    DIRECT_HTML_DETAIL_CONCURRENCY,
    async (seed) => {
      let detail: DirectHtmlJobDetail = {};
      if (parser.parseDetail && seed.detailUrl) {
        try {
          const detailHtml = await fetchText(seed.detailUrl);
          detail = parser.parseDetail(detailHtml, seed);
        } catch {
          detail = {};
        }
      }

      const title = detail.title?.trim() || seed.title.trim();
      const location = detail.location?.trim() || seed.location;
      const department = detail.department?.trim() || seed.department;
      const snippet = detail.snippet ?? seed.snippet ?? null;
      const match = matchMBAJobRole({
        title,
        department,
        location,
        snippet,
      });

      if (!match) {
        return null;
      }

      return buildMBAJob(company, {
        id: `${company.id}-${seed.id}`,
        title,
        location,
        department,
        applyUrl: detail.applyUrl ?? seed.applyUrl,
        postedAt: detail.postedAt ?? seed.postedAt ?? "",
        snippet,
        roleType: match.roleType,
        roleFamilies: match.roleFamilies,
      });
    }
  );

  return results.filter((job): job is MBAJob => job !== null);
}

const PROVIDER_FETCHERS = {
  greenhouse: fetchGreenhouse,
  lever: fetchLever,
  ashby: fetchAshby,
  smartrecruiters: fetchSmartRecruiters,
  "direct-html": fetchDirectHtml,
} as const;

// ---------------------------------------------------------------------------
// Optional external leads
// ---------------------------------------------------------------------------

interface AdzunaJob {
  id: string | number;
  title?: string;
  description?: string;
  redirect_url?: string;
  created?: string;
  company?: { display_name?: string | null } | null;
  location?: { display_name?: string | null } | null;
  category?: { label?: string | null } | null;
  contract_type?: string | null;
  contract_time?: string | null;
}

interface AdzunaResponse {
  results?: AdzunaJob[];
}

interface AdzunaKeys {
  appId: string;
  appKey: string;
}

const ADZUNA_SOURCE = {
  companyId: "external-adzuna",
  companyName: "Adzuna leads",
  atsType: "external-api" as const,
};

function normalizeJobUrlForDedupe(value: string): string {
  try {
    const url = new URL(value);
    url.hash = "";
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(utm_|gh_src|source|ref)/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    return url.toString().replace(/\/+$/, "").toLowerCase();
  } catch {
    return value.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function getJobDedupeKey(job: MBAJob): string {
  const urlKey = normalizeJobUrlForDedupe(job.applyUrl);
  if (urlKey) return `url:${urlKey}`;
  return `title:${normalizeMBAJobText(job.companyName)}:${normalizeMBAJobText(job.title)}`;
}

function dedupeJobs(jobs: MBAJob[]): MBAJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    const key = getJobDedupeKey(job);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getKnownCompanyForName(companyName: string): MBACompany | undefined {
  const normalized = normalizeMBAJobText(companyName);
  return MBA_COMPANIES.find((company) => normalizeMBAJobText(company.name) === normalized);
}

function getAdzunaKeys(): AdzunaKeys | null {
  const appId = process.env.ADZUNA_APP_ID?.trim();
  const appKey = process.env.ADZUNA_APP_KEY?.trim();
  return appId && appKey ? { appId, appKey } : null;
}

async function fetchAdzunaJobs({ appId, appKey }: AdzunaKeys): Promise<MBAJob[]> {
  const country = process.env.ADZUNA_COUNTRY?.trim().toLowerCase() || "us";
  const url = new URL(
    `https://api.adzuna.com/v1/api/jobs/${country}/search/1`
  );
  url.searchParams.set("app_id", appId);
  url.searchParams.set("app_key", appKey);
  url.searchParams.set("results_per_page", String(ADZUNA_RESULTS_PER_PAGE));
  url.searchParams.set(
    "what",
    "MBA intern product marketing strategy operations finance growth"
  );
  url.searchParams.set("content-type", "application/json");

  const data = await fetchJson<AdzunaResponse>(url.toString());
  return (data.results ?? []).flatMap((job) => {
    const title = job.title?.trim();
    const companyName = job.company?.display_name?.trim() || "External company";
    const applyUrl = job.redirect_url?.trim();
    if (!title || !applyUrl) return [];

    const snippet = job.description ? normalizeJobSnippet(job.description) : null;
    const match = matchMBAJobRole({
      title,
      department: job.category?.label,
      location: job.location?.display_name,
      snippet,
      employmentType: [job.contract_type, job.contract_time].filter(Boolean).join(" "),
    });
    if (!match) return [];

    const knownCompany = getKnownCompanyForName(companyName);
    return [
      {
        id: `adzuna-${job.id}`,
        companyId: knownCompany?.id ?? `external-adzuna-${job.id}`,
        companyName,
        title,
        location: job.location?.display_name ?? "See posting",
        department: job.category?.label ?? "External lead",
        applyUrl,
        postedAt: job.created ?? new Date().toISOString(),
        atsType: "external-api" as const,
        category: knownCompany?.category ?? "startup",
        snippet: trimServedSnippet(snippet),
        roleType: match.roleType,
        roleFamilies: match.roleFamilies,
        sourceName: "Adzuna",
        sourceUrl: applyUrl,
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// Single-flight in-memory cache
// ---------------------------------------------------------------------------
//
// Two layers. Each source (a board, or the Adzuna search) is fetched once and
// shared by every request that names it, so the upstream load does not depend
// on which sets of companies are asked for. The assembled answer for one set is
// cached on top of that, and concurrent callers share its in-flight promise.

const SUCCESS_TTL_MS = 30 * 60 * 1000; // 30 minutes
const ERROR_TTL_MS = 2 * 60 * 1000; // 2 minutes
const KNOWN_COMPANY_IDS = new Set(MBA_COMPANIES.map((company) => company.id));

interface MBAJobsDataResult {
  body: MBAJobsApiResponse;
  isError: boolean;
  isDegraded: boolean;
  isStale?: boolean;
  /** When the answer is due to be built again, in epoch milliseconds. */
  expiresAt: number;
}

interface JobsCacheEntry {
  promise: Promise<MBAJobsDataResult>;
  /** Settles once the answer's copies are in the store. Never rejects. */
  saved: Promise<void>;
  /** Null while the answer is being built. */
  expiresAt: number | null;
}

interface LastGoodSource {
  jobs: MBAJob[];
  fetchedAt: string;
}

const jobsCache = new Map<string, JobsCacheEntry>();
// Last good jobs per source, so a board that fails on every run cannot stop
// the boards that answered from being saved. A copy under SUCCESS_TTL_MS old
// answers for its source without a fetch.
const lastGoodBySource = new Map<string, LastGoodSource>();
// Fetches still running, which concurrent requests join, and failed ones, which
// stay until their retry is due.
const sourceAttempts = new Map<
  string,
  { retryAt: number; promise: Promise<LastGoodSource> }
>();
// The most recent non-error result per key, degraded ones included. Failed
// refreshes and refresh deadlines both use it as a fallback.
const lastServedJobs = new Map<string, MBAJobsDataResult>();
const MAX_CACHE_KEYS = 100;
const LAST_GOOD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// A week old list with its fetched date shown is more useful than an error.
const SERVED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Fixed keys. Boards and the Adzuna search are saved per source and only the
// default scan is saved as a list, so query strings cannot add blobs to the
// store.
const DURABLE_SOURCES_KEY = "mba-jobs/sources";
const DURABLE_ADZUNA_KEY = "mba-jobs/adzuna";
const DURABLE_SERVED_KEY = "mba-jobs-served/default";
const DEFAULT_CACHE_KEY = buildCacheKey(getDefaultMBACompanyIds(), false);
let savedCopiesRead: Promise<void> | null = null;

function buildCacheKey(targetIds: string[], includeExternalLeads: boolean): string {
  return (
    [...targetIds]
      .sort()
      .concat(includeExternalLeads ? ["external:adzuna"] : [])
      .join(",") || "__empty__"
  );
}

function keepNewestSource(sourceId: string, source: LastGoodSource): void {
  const current = lastGoodBySource.get(sourceId);
  if (!current || Date.parse(source.fetchedAt) > Date.parse(current.fetchedAt)) {
    lastGoodBySource.set(sourceId, source);
  }
}

function keepSavedSources(
  saved: Record<string, LastGoodSource> | null | undefined
): void {
  for (const [sourceId, source] of Object.entries(saved ?? {})) {
    if (Array.isArray(source?.jobs)) keepNewestSource(sourceId, source);
  }
}

// Brings in what other instances saved: the copies a cold start has nothing
// without, and the boards a warm instance would otherwise fetch again. Requests
// that need it at the same moment share one read.
function readSavedCopies(): Promise<void> {
  savedCopiesRead ??= (async () => {
    const [sources, served] = await Promise.all([
      readDurableJson<Record<string, LastGoodSource>>(
        DURABLE_SOURCES_KEY,
        LAST_GOOD_MAX_AGE_MS
      ),
      readDurableJson<MBAJobsDataResult>(DURABLE_SERVED_KEY, SERVED_MAX_AGE_MS),
    ]);
    keepSavedSources(sources);
    const current = lastServedJobs.get(DEFAULT_CACHE_KEY);
    if (
      served &&
      !served.isError &&
      Array.isArray(served.body?.jobs) &&
      (!current ||
        Date.parse(served.body.fetchedAt) > Date.parse(current.body.fetchedAt))
    ) {
      setBoundedCacheValue(lastServedJobs, DEFAULT_CACHE_KEY, served);
    }
  })().finally(() => {
    savedCopiesRead = null;
  });
  return savedCopiesRead;
}

function getLastGoodSource(sourceId: string): LastGoodSource | null {
  const lastGood = lastGoodBySource.get(sourceId);
  if (!lastGood) return null;
  if (Date.now() - Date.parse(lastGood.fetchedAt) <= LAST_GOOD_MAX_AGE_MS) {
    return lastGood;
  }
  lastGoodBySource.delete(sourceId);
  return null;
}

// The default list is what every other set of companies falls back on, so it is
// never the one dropped.
function setBoundedCacheValue<T>(map: Map<string, T>, key: string, value: T): void {
  map.delete(key);
  map.set(key, value);

  for (const oldestKey of map.keys()) {
    if (map.size <= MAX_CACHE_KEYS) break;
    if (oldestKey !== DEFAULT_CACHE_KEY) map.delete(oldestKey);
  }
}

// Netlify ends a function 30 seconds in. On 2026-12-10 its logs showed every
// refresh running to exactly 30,000 ms and being cut off before it saved
// anything, which left the feed on its 2026-12-07 copy. A scan settles at
// this budget instead: a board still running counts as failed for the run,
// its last good jobs stand in, and the boards that answered are saved. The
// budget counts from the start of the refresh, so slow store reads come out of
// it, and the saves get SAVE_BUDGET_MS after it.
const SCAN_BUDGET_MS = 20_000;
const SAVE_BUDGET_MS = 6_000;

function withinBudget<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([work, budget]).finally(() => clearTimeout(timer));
}

// A shared budget turned the fetch down, so nothing was asked of the source.
class BudgetSpentError extends Error {}

function getFreshSource(sourceId: string, now: number): LastGoodSource | null {
  const lastGood = getLastGoodSource(sourceId);
  return lastGood && now - Date.parse(lastGood.fetchedAt) < SUCCESS_TTL_MS
    ? lastGood
    : null;
}

function getHeldAttempt(sourceId: string, now: number) {
  const attempt = sourceAttempts.get(sourceId);
  return attempt && now < attempt.retryAt ? attempt : undefined;
}

function needsFetch(sourceId: string, now: number): boolean {
  return !getFreshSource(sourceId, now) && !getHeldAttempt(sourceId, now);
}

// Ages count from `now`, the start of the refresh, so the boards of one scan
// all expire together and not one by one.
function fetchSource(
  sourceId: string,
  now: number,
  retryAfterMs: number,
  fetcher: () => Promise<LastGoodSource>
): Promise<LastGoodSource> {
  const fresh = getFreshSource(sourceId, now);
  if (fresh) return Promise.resolve(fresh);
  const held = getHeldAttempt(sourceId, now);
  if (held) return held.promise;

  const attempt = {
    retryAt: now + retryAfterMs,
    promise: withinBudget(
      fetcher(),
      now + SCAN_BUDGET_MS - Date.now(),
      "did not finish inside the scan's time budget"
    ).then(
      (source) => {
        keepNewestSource(sourceId, source);
        sourceAttempts.delete(sourceId);
        return source;
      },
      (error) => {
        if (error instanceof BudgetSpentError) attempt.retryAt = now + ERROR_TTL_MS;
        throw error;
      }
    ),
  };
  sourceAttempts.set(sourceId, attempt);
  return attempt.promise;
}

// Board fetches the whole site may make, one unit a board. A scan of every
// board is 48 and is good for 30 minutes, so this is six of them in 10 minutes,
// enough for several instances that start with nothing saved. One instance that
// retries every board every 2 minutes through an outage stays inside it too.
const BOARD_BUDGET = { name: "mba-boards", limit: 288, windowMs: 10 * 60 * 1000 };
const STILL_REFRESHING = "The job boards are still refreshing.";

function fetchBoard(
  company: PollableMBACompany,
  now: number,
  allowed: Promise<boolean>
): Promise<LastGoodSource> {
  const fetcher = PROVIDER_FETCHERS[company.atsType] as (
    company: PollableMBACompany
  ) => Promise<MBAJob[]>;
  return fetchSource(company.id, now, ERROR_TTL_MS, async () => {
    if (!(await allowed)) {
      const saved = getFreshSource(company.id, now);
      if (saved) return saved;
      throw new BudgetSpentError(STILL_REFRESHING);
    }
    return { jobs: await fetcher(company), fetchedAt: new Date(now).toISOString() };
  });
}

// Adds this instance's copies to the saved ones, board by board, keeping the
// newer of each. The write goes through only if no other instance wrote since
// the read, so two scans that end together cannot undo each other.
async function saveSources(): Promise<void> {
  if (!hasNetlifyRuntime()) return;
  const store = getStore({ name: RUNTIME_STORE, consistency: "strong" });
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const saved = await withTimeout(
      store.getWithMetadata(DURABLE_SOURCES_KEY, { type: "json" })
    );
    keepSavedSources(saved?.data?.value);
    const value = Object.fromEntries(
      Array.from(lastGoodBySource.keys()).flatMap((sourceId) => {
        const source = getLastGoodSource(sourceId);
        return source ? [[sourceId, source]] : [];
      })
    );
    const { modified, etag } = await withTimeout(
      store.setJSON(
        DURABLE_SOURCES_KEY,
        { savedAt: new Date().toISOString(), value },
        saved?.etag ? { onlyIfMatch: saved.etag } : { onlyIfNew: true }
      )
    );
    // The library reports every refusal but a lost race as modified, with no etag.
    if (modified && !etag) throw new Error("The store refused the write");
    if (modified) return;
  }
  throw new Error("Other instances kept writing first");
}

// The Adzuna search is the same for every request and spends one of the
// account's keyed calls, so the whole site makes one per half hour, 48 a day at
// most, however many instances ask at once.
const ADZUNA_BUDGET = { name: "adzuna", limit: 1, windowMs: SUCCESS_TTL_MS };

function fetchAdzunaLeads(keys: AdzunaKeys, now: number): Promise<LastGoodSource> {
  // A failure waits as long as a success does, since a retry costs a call too.
  return fetchSource(ADZUNA_SOURCE.companyId, now, SUCCESS_TTL_MS, async () => {
    const readSaved = async () => {
      const saved = await readDurableJson<LastGoodSource>(
        DURABLE_ADZUNA_KEY,
        LAST_GOOD_MAX_AGE_MS
      );
      if (saved) keepSavedSources({ [ADZUNA_SOURCE.companyId]: saved });
      return getFreshSource(ADZUNA_SOURCE.companyId, now);
    };
    const saved = await readSaved();
    if (saved) return saved;
    const allowed = await spendSharedBudget(ADZUNA_BUDGET);
    // Another instance may have searched while this one waited.
    const savedSince = await readSaved();
    if (savedSince) return savedSince;
    if (!allowed) {
      throw new BudgetSpentError("External leads are still refreshing.");
    }
    const source = {
      jobs: await fetchAdzunaJobs(keys),
      fetchedAt: new Date(now).toISOString(),
    };
    await writeDurableJson(DURABLE_ADZUNA_KEY, source);
    return source;
  });
}

async function fetchAllJobs(
  targets: PollableMBACompany[],
  includeExternalLeads: boolean,
  now: number
): Promise<{ result: MBAJobsDataResult; fetchedBoards: boolean }> {
  const errors: MBAJobsApiResponse["errors"] = [];
  const sourceStatuses: MBAJobsSourceStatus[] = [];

  const adzunaKeys = includeExternalLeads ? getAdzunaKeys() : null;

  const sources = [
    ...targets.map((company) => ({
      companyId: company.id,
      companyName: company.name,
      atsType: company.atsType,
    })),
    ...(adzunaKeys ? [ADZUNA_SOURCE] : []),
  ];
  // Read before the fetches start, which change it.
  const neededIds = new Set(
    targets.map((company) => company.id).filter((id) => needsFetch(id, now))
  );
  const allowed =
    neededIds.size > 0
      ? spendSharedBudget(BOARD_BUDGET, { cost: neededIds.size }).then(
          async (granted) => {
            // Whoever spent the budget may have saved these boards by now.
            if (!granted) await readSavedCopies();
            return granted;
          }
        )
      : Promise.resolve(false);
  const results = await Promise.allSettled([
    ...targets.map((company) => fetchBoard(company, now, allowed)),
    ...(adzunaKeys ? [fetchAdzunaLeads(adzunaKeys, now)] : []),
  ]);

  const isRefused = (result: PromiseSettledResult<LastGoodSource>) =>
    result.status === "rejected" && result.reason instanceof BudgetSpentError;
  // Adzuna counts only when no board was asked for.
  const judged = targets.length > 0 ? results.slice(0, targets.length) : results;
  const boardsRefused = targets.length > 0 && judged.some(isRefused);
  const mostFailed =
    judged.filter((result) => result.status === "rejected").length >
    judged.length / 2;
  const needsQuickRetry = boardsRefused || mostFailed;

  // A board that fails while most answer has a problem of its own, and one that
  // is down for good should not be asked again every 2 minutes, so its failure
  // is held as long as a good answer is.
  if (!needsQuickRetry) {
    for (const id of neededIds) {
      const attempt = sourceAttempts.get(id);
      if (attempt) attempt.retryAt = now + SUCCESS_TTL_MS;
    }
  }

  let oldestAnswer = now;
  let oldestStandIn = now;
  let expiresAt = now + SUCCESS_TTL_MS;
  const jobs: MBAJob[] = [];

  // A source that failed is still reported as failed, and its last good jobs
  // stand in so a partial outage does not make its postings vanish.
  results.forEach((result, index) => {
    const source = sources[index];
    if (result.status === "fulfilled") {
      const fetchedAt = Date.parse(result.value.fetchedAt);
      oldestAnswer = Math.min(oldestAnswer, fetchedAt);
      expiresAt = Math.min(expiresAt, fetchedAt + SUCCESS_TTL_MS);
      jobs.push(...result.value.jobs);
      sourceStatuses.push({
        ...source,
        status: "ok",
        jobCount: result.value.jobs.length,
      });
      return;
    }

    expiresAt = Math.min(
      expiresAt,
      sourceAttempts.get(source.companyId)?.retryAt ?? now + ERROR_TTL_MS
    );
    const message = (result.reason as Error)?.message ?? "unknown error";
    errors.push({
      companyId: source.companyId,
      companyName: source.companyName,
      message,
    });
    const lastGood = getLastGoodSource(source.companyId);
    if (!lastGood || lastGood.jobs.length === 0) {
      sourceStatuses.push({ ...source, status: "failed", jobCount: 0, message });
      return;
    }
    oldestStandIn = Math.min(oldestStandIn, Date.parse(lastGood.fetchedAt));
    jobs.push(...lastGood.jobs);
    sourceStatuses.push({
      ...source,
      status: "failed",
      jobCount: lastGood.jobs.length,
      message: `${message} (serving previously fetched roles)`,
    });
  });

  if (includeExternalLeads && !adzunaKeys) {
    sourceStatuses.push({
      ...ADZUNA_SOURCE,
      status: "external-disabled",
      jobCount: 0,
      message: "External leads are off on this site.",
    });
  }

  const dedupedJobs = dedupeJobs(jobs);

  dedupedJobs.sort(
    (a, b) => getPostedAtTime(b.postedAt) - getPostedAtTime(a.postedAt)
  );

  const attemptedSources = sourceStatuses.filter(
    (source) => source.status === "ok" || source.status === "failed"
  );
  const failedSources = attemptedSources.filter(
    (source) => source.status === "failed"
  );
  const allAttemptedSourcesFailed =
    attemptedSources.length > 0 &&
    failedSources.length === attemptedSources.length;

  // An empty result is trustworthy only when at least one attempted source
  // actually responded and none was turned down. Otherwise return an error so
  // clients keep their previous jobs rather than replacing them with an empty
  // outage payload.
  const isError =
    dedupedJobs.length === 0 && (allAttemptedSourcesFailed || boardsRefused);
  const isDegraded = failedSources.length > 0 && !isError;
  const isStale = needsQuickRetry && !isError;

  return {
    result: {
      body: {
        jobs: dedupedJobs,
        // One failed board has its own notice and does not date the whole list.
        fetchedAt: new Date(
          isStale ? Math.min(oldestAnswer, oldestStandIn) : oldestAnswer
        ).toISOString(),
        errors: isError && boardsRefused ? stillRefreshing().body.errors : errors,
        companiesRequested: targets.map((target) => target.id),
        sourceStatuses,
      },
      isError,
      isDegraded,
      isStale,
      expiresAt,
    },
    fetchedBoards:
      (await allowed) &&
      results.some(
        (result, index) =>
          result.status === "fulfilled" && neededIds.has(sources[index].companyId)
      ),
  };
}

function stillRefreshing(): MBAJobsDataResult {
  return {
    body: {
      jobs: [],
      fetchedAt: new Date().toISOString(),
      errors: [{ companyId: "", companyName: "", message: STILL_REFRESHING }],
      companiesRequested: [],
      sourceStatuses: [],
    },
    isError: true,
    isDegraded: false,
    expiresAt: Date.now(),
  };
}

function getOrFetchJobs(
  cacheKey: string,
  targets: PollableMBACompany[],
  includeExternalLeads: boolean
): JobsCacheEntry {
  const now = Date.now();
  const existing = jobsCache.get(cacheKey);

  if (existing && (existing.expiresAt === null || now < existing.expiresAt)) {
    return existing;
  }

  const entry: JobsCacheEntry = {
    promise: Promise.resolve(stillRefreshing()),
    saved: Promise.resolve(),
    expiresAt: null,
  };

  let saving: Promise<void> = Promise.resolve();
  entry.promise = (async () => {
    if (targets.some((company) => needsFetch(company.id, now))) {
      await readSavedCopies();
    }

    // An instance with nothing in memory uses the default scan another
    // instance saved, while that scan is as recent as one of its own would
    // have to be. On 2026-12-15 every new instance scanned all 48 boards and
    // held its visitor for REFRESH_WAIT_MS with a 30 second old list saved,
    // three of them in the same minute. The list keeps the expiry it was saved
    // with, so it is scanned again 30 minutes after it was fetched and not
    // after this read.
    const saved =
      cacheKey === DEFAULT_CACHE_KEY ? lastServedJobs.get(cacheKey) : undefined;
    if (saved && !saved.isStale && now < saved.expiresAt) {
      entry.expiresAt = saved.expiresAt;
      return saved;
    }

    const settle = (
      result: MBAJobsDataResult,
      fetchedBoards: boolean
    ): MBAJobsDataResult => {
      if (result.isError || result.isStale) {
        // The saved list stands in for the boards this answer has nothing for.
        // A board that answered keeps its own roles, even when they are fewer.
        const saved = getSavedJobs(cacheKey, targets);
        const { jobs, sourceStatuses } = result.body;
        const covered = new Set([
          ...jobs.map((job) => job.companyId),
          ...(sourceStatuses ?? [])
            .filter((source) => source.status === "ok")
            .map((source) => source.companyId),
        ]);
        const standIns = saved?.body.jobs.filter((job) => !covered.has(job.companyId)) ?? [];
        if (saved && (result.isError || standIns.length > 0)) {
          const merged = dedupeJobs([...jobs, ...standIns]).sort(
            (a, b) => getPostedAtTime(b.postedAt) - getPostedAtTime(a.postedAt)
          );
          const served = merged.length > 0 ? merged : saved.body.jobs;
          result = {
            ...result,
            body: {
              ...result.body,
              jobs: served,
              fetchedAt: jobs.length > 0 && result.body.fetchedAt < saved.body.fetchedAt
                ? result.body.fetchedAt
                : saved.body.fetchedAt,
              sourceStatuses: sourceStatuses?.map((source) => ({
                ...source,
                jobCount: served.filter((job) => job.companyId === source.companyId).length,
              })),
            },
            isError: false,
            isDegraded: true,
            isStale: true,
          };
        }
      }
      entry.expiresAt = result.expiresAt;
      const status: DataDeliveryStatus = result.isError
        ? "unavailable"
        : result.isStale
          ? "stale-fallback"
          : result.isDegraded
            ? "degraded"
            : "fresh";

      // The answer does not wait for the store. waitForRefresh keeps the
      // function alive until these land.
      const saves: Promise<void>[] = [];
      if (fetchedBoards) {
        // Caught here so its failure does not cut the other saves short.
        saves.push(
          saveSources().catch((error) => logger.error("Job board save dropped", error))
        );
      }
      if (!result.isError) {
        setBoundedCacheValue(lastServedJobs, cacheKey, result);
        // A stale result holds nothing new, and saving it again would reset
        // the age the saved copies are read against.
        if (cacheKey === DEFAULT_CACHE_KEY && !result.isStale) {
          saves.push(writeDurableJson(DURABLE_SERVED_KEY, result));
        }
      }
      // Stamp the revision-ledger heartbeat with the served condition. A total
      // outage with no last-good (unavailable) served nothing, so it's skipped
      // and the last known-good heartbeat stands.
      if (status !== "unavailable") {
        saves.push(
          recordRuntimeSurfaceHeartbeat("mba-jobs", {
            fetchedAt: result.body.fetchedAt,
            status,
          })
        );
      }
      saving = withinBudget(
        Promise.all(saves),
        SAVE_BUDGET_MS,
        "The store took too long."
      ).then(
        () => undefined,
        (error) => logger.error("Job feed save dropped", error)
      );
      return result;
    };

    try {
      const { result, fetchedBoards } = await fetchAllJobs(
        targets,
        includeExternalLeads,
        now
      );
      return settle(result, fetchedBoards);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      const result: MBAJobsDataResult = {
        body: {
          jobs: [],
          fetchedAt: new Date().toISOString(),
          errors: [{ companyId: "", companyName: "", message }],
          companiesRequested: targets.map((target) => target.id),
          sourceStatuses: targets.map((target) => ({
            companyId: target.id,
            companyName: target.name,
            atsType: target.atsType,
            status: "failed",
            jobCount: 0,
            message,
          })),
        },
        isError: true,
        isDegraded: false,
        expiresAt: Date.now() + ERROR_TTL_MS,
      };
      return settle(result, false);
    }
  })();
  entry.saved = entry.promise.then(() => saving);

  setBoundedCacheValue(jobsCache, cacheKey, entry);
  return entry;
}

// A key this instance has not served yet is answered from the default scan's
// copy, narrowed to the boards that were asked for.
function filterDefaultServedJobs(
  targets: PollableMBACompany[]
): MBAJobsDataResult | undefined {
  const served = lastServedJobs.get(DEFAULT_CACHE_KEY);
  if (!served || targets.length === 0) return undefined;
  const targetIds = new Set(targets.map((target) => target.id));
  return {
    ...served,
    body: {
      ...served.body,
      jobs: served.body.jobs.filter((job) => targetIds.has(job.companyId)),
      errors: served.body.errors.filter((error) =>
        targetIds.has(error.companyId)
      ),
    },
  };
}

function getSavedJobs(
  cacheKey: string,
  targets: PollableMBACompany[]
): MBAJobsDataResult | undefined {
  const saved = lastServedJobs.get(cacheKey) ?? filterDefaultServedJobs(targets);
  if (!saved) return undefined;
  const age = Date.now() - Date.parse(saved.body.fetchedAt);
  // Check memory copies too, and never extend their life by serving them again.
  return Number.isFinite(age) && age >= 0 && age <= SERVED_MAX_AGE_MS
    ? saved
    : undefined;
}

// A cold instance or an expired entry refreshes by fanning out to every board,
// and in production requests waiting on that fan-out were cut off 18 to 27
// seconds in, after the Job Search page's loading shell. Callers wait this
// long at most. Past it they get the last result served for the key, marked
// stale, or an error when the key has never been served, and the refresh keeps
// running for the next request, inside SCAN_BUDGET_MS.
const REFRESH_WAIT_MS = 5_000;

async function waitForRefresh(
  cacheKey: string,
  targets: PollableMBACompany[],
  refresh: JobsCacheEntry
): Promise<MBAJobsDataResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), REFRESH_WAIT_MS);
  });
  const result = await Promise.race([refresh.promise, deadline]);
  clearTimeout(timer);

  try {
    // Keeps the serverless function alive until the refresh and its saves land.
    after(refresh.saved);
  } catch {
    // after() throws outside a request scope (tests, scripts), where there is
    // no function to keep alive.
  }
  if (result) return result;

  const served = getSavedJobs(cacheKey, targets);
  if (served) return { ...served, isDegraded: true, isStale: true };
  return stillRefreshing();
}

export function getDefaultMBACompanyIds(): string[] {
  return MBA_COMPANIES.filter((company) => company.atsType !== "manual").map(
    (company) => company.id
  );
}

export function getUnknownMBACompanyIds(requestedIds: string[]): string[] {
  return requestedIds.filter((companyId) => !KNOWN_COMPANY_IDS.has(companyId));
}

function buildSkippedSourceStatuses(requestedIds: string[]): MBAJobsSourceStatus[] {
  return requestedIds.flatMap((id) => {
    const company = MBA_COMPANIES.find((candidate) => candidate.id === id);
    if (!company || company.atsType !== "manual") return [];
    return [
      {
        companyId: company.id,
        companyName: company.name,
        atsType: company.atsType,
        status: "skipped" as const,
        jobCount: 0,
        message: "Manual-only company; use the career page fallback.",
      },
    ];
  });
}

function orderSourceStatuses(
  requestedIds: string[],
  sourceStatuses: MBAJobsSourceStatus[]
): MBAJobsSourceStatus[] {
  const byCompanyId = new Map(
    sourceStatuses.map((status) => [status.companyId, status])
  );
  const orderedCompanyStatuses = requestedIds
    .map((id) => byCompanyId.get(id))
    .filter((status): status is MBAJobsSourceStatus => !!status);
  const externalStatuses = sourceStatuses.filter((status) =>
    status.companyId.startsWith("external-")
  );
  return [...orderedCompanyStatuses, ...externalStatuses];
}

export async function getMBAJobsData(
  requestedIds: string[] = getDefaultMBACompanyIds(),
  includeExternalLeads = false
): Promise<MBAJobsDataResult> {
  const unknownCompanyIds = getUnknownMBACompanyIds(requestedIds);
  if (unknownCompanyIds.length > 0) {
    throw new Error(
      `Unknown MBA company ids: ${unknownCompanyIds.join(", ")}`
    );
  }

  const targets = MBA_COMPANIES.filter(
    (c): c is PollableMBACompany =>
      c.atsType !== "manual" &&
      c.atsType !== "external-api" &&
      requestedIds.includes(c.id)
  );

  // Stable cache key: sorted validated pollable company ids. Manual-only and
  // unknown ids do not affect fetched data, so they are added to source health
  // outside the single-flight cache.
  const cacheKey = buildCacheKey(
    targets.map((target) => target.id),
    includeExternalLeads
  );

  const result = await waitForRefresh(
    cacheKey,
    targets,
    getOrFetchJobs(cacheKey, targets, includeExternalLeads)
  );
  const sourceStatuses = orderSourceStatuses(requestedIds, [
    ...buildSkippedSourceStatuses(requestedIds),
    ...(result.body.sourceStatuses ?? []),
  ]);

  return {
    ...result,
    body: {
      ...result.body,
      companiesRequested: requestedIds,
      sourceStatuses,
    },
  };
}

// Test-only side channel. Next.js route-type checking forbids non-handler
// exports, so the cache reset is hung off a Symbol on `globalThis` instead.
// Tests call `(globalThis as any)[Symbol.for(...)]()` between cases to clear
// the module-level single-flight cache. Do not call this from production.
(globalThis as Record<symbol, unknown>)[
  Symbol.for("__mbaJobsCacheResetForTesting")
] = (): void => {
  jobsCache.clear();
  sourceAttempts.clear();
  lastGoodBySource.clear();
  lastServedJobs.clear();
  savedCopiesRead = null;
  mbaJobsRateLimiter.reset();
};
