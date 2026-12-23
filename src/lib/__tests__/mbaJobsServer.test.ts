/**
 * @jest-environment node
 */

jest.mock("@netlify/blobs", () => ({ getStore: jest.fn() }));

import { getStore } from "@netlify/blobs";
import * as mbaJobsServer from "../mbaJobsServer";
import { fakeBlobStore } from "./fixtures/fakeBlobStore";

const { getDefaultMBACompanyIds } = mbaJobsServer;
// Every instance in a test shares this store, the way they share Netlify Blobs.
const store = fakeBlobStore();

// The answer comes back before its copies are saved, so this lets them land.
async function letSavesLand(): Promise<void> {
  for (let turn = 0; turn < 200; turn += 1) await Promise.resolve();
}

async function getMBAJobsData(
  ...args: Parameters<typeof mbaJobsServer.getMBAJobsData>
): ReturnType<typeof mbaJobsServer.getMBAJobsData> {
  const result = await mbaJobsServer.getMBAJobsData(...args);
  await letSavesLand();
  return result;
}

// A module graph of its own, for instances that run at the same time.
function newInstance(): typeof mbaJobsServer.getMBAJobsData {
  let instance!: typeof mbaJobsServer;
  jest.isolateModules(() => {
    const blobs = jest.requireMock("@netlify/blobs") as { getStore: jest.Mock };
    blobs.getStore.mockReturnValue(store);
    instance = jest.requireActual("../mbaJobsServer");
  });
  return instance.getMBAJobsData;
}

function savedValue<T>(key: string): T {
  return (store.entries.get(key)?.data as { value: T }).value;
}

// The budget record of a window another instance has already used up.
function spendBudget(name: string, windowMs: number, used: number): void {
  store.entries.set(`budget/${name}`, {
    etag: `spent-${name}`,
    data: { window: Math.floor(Date.now() / windowMs), used, clients: {} },
  });
}

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const GREENHOUSE = "https://boards-api.greenhouse.io/v1/boards";
const ADZUNA = "https://api.adzuna.com/";
const CANVA_POSTINGS = "https://api.smartrecruiters.com/v1/companies/Canva/postings";

const originalFetch = global.fetch;
const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();

// Clears the module's memory the way a new serverless instance starts, while
// the durable store keeps what earlier instances wrote. Read here because each
// newInstance() puts its own reset on globalThis.
const startColdInstance = (globalThis as Record<symbol, unknown>)[
  Symbol.for("__mbaJobsCacheResetForTesting")
] as () => void;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function greenhouseJob(id: number, title: string) {
  return {
    id,
    title,
    location: { name: "San Francisco, CA" },
    absolute_url: `https://example.com/jobs/${id}`,
    first_published: "2026-09-20T16:00:00.000Z",
    updated_at: "2026-09-21T16:00:00.000Z",
    departments: [{ name: "Strategy" }],
    content: "<p>MBA summer internship.</p>",
  };
}

function smartRecruitersPosting(id: string, name: string, department: string) {
  return {
    id,
    name,
    releasedDate: "2026-09-20T13:00:00.000Z",
    location: { city: "Austin", region: "TX", country: "us", remote: false },
    department: { label: department },
    typeOfEmployment: { label: "Full-time" },
  };
}

type Responder = (url: string) => Response | Error;

// Every board answers 200 with no postings unless a responder claims the URL.
// Responders are matched by URL prefix, longest prefix first.
function installBoards(responders: Record<string, Responder> = {}): void {
  const prefixes = Object.keys(responders).sort((a, b) => b.length - a.length);
  mockFetch.mockImplementation(async (input) => {
    const url = String(input);
    const prefix = prefixes.find((candidate) => url.startsWith(candidate));
    if (prefix) {
      const response = responders[prefix](url);
      if (response instanceof Error) throw response;
      return response;
    }
    if (url.startsWith("https://api.lever.co/")) {
      return json([]);
    }
    if (url.startsWith("https://api.smartrecruiters.com/")) {
      return json({ offset: 0, limit: 100, totalFound: 0, content: [] });
    }
    if (url.startsWith("https://us.miro.com/")) {
      return new Response(
        `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
          props: { pageProps: { jobs: [] } },
        })}</script>`,
        { status: 200 }
      );
    }
    return json({ jobs: [], meta: { total: 0 } });
  });
}

// Every board hangs until its own 8 second fetch timeout aborts the request.
function installHangingFetch(): void {
  mockFetch.mockImplementation(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("The operation was aborted."))
        );
      })
  );
}

function requestedUrls(prefix = ""): string[] {
  return mockFetch.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.startsWith(prefix));
}

// Every pollable company but one, once per company.
function subsetsMissingOne(): string[][] {
  const ids = getDefaultMBACompanyIds();
  return ids.map((left) => ids.filter((id) => id !== left));
}

function adzunaLead() {
  return json({
    results: [
      {
        id: "a1",
        title: "MBA Strategy Intern",
        description: "MBA summer internship.",
        redirect_url: "https://example.com/adzuna/a1",
        created: "2026-09-20T16:00:00.000Z",
      },
    ],
  });
}

function jobBoardWrites(): string[] {
  return store.setJSON.mock.calls
    .map(([key]) => key)
    .filter((key) => key.startsWith("mba-jobs"));
}

describe("getMBAJobsData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    store.entries.clear();
    (getStore as jest.Mock).mockReturnValue(store);
    globalThis.netlifyBlobsContext = "context";
    startColdInstance();
    Object.defineProperty(global, "fetch", {
      configurable: true,
      value: mockFetch,
      writable: true,
    });
    delete process.env.ADZUNA_APP_ID;
    delete process.env.ADZUNA_APP_KEY;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    delete globalThis.netlifyBlobsContext;
    Object.defineProperty(global, "fetch", {
      configurable: true,
      value: originalFetch,
      writable: true,
    });
  });

  it("reads HubSpot from its live board and leaves Atlassian's retired Lever board alone", async () => {
    installBoards({
      [`${GREENHOUSE}/hubspotjobs/`]: () =>
        json({ jobs: [greenhouseJob(8185547, "MBA Strategy Intern")], meta: { total: 1 } }),
    });

    const result = await getMBAJobsData();
    const requested = mockFetch.mock.calls.map(([input]) => String(input));

    expect(requested).not.toContain("https://api.lever.co/v0/postings/atlassian?mode=json");
    expect(requested).not.toContain(`${GREENHOUSE}/hubspot/jobs?content=true`);
    expect(result.body.errors).toEqual([]);
    expect(result.isDegraded).toBe(false);
    expect(result.body.sourceStatuses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ companyId: "hubspot", status: "ok", jobCount: 1 }),
      ])
    );
  });

  it("keeps a healthy board's last good jobs when another board fails on every run", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      [`${GREENHOUSE}/brex/`]: () => json({ status: 404, error: "Job not found" }, 404),
    });
    const first = await getMBAJobsData(["stripe", "brex"]);
    expect(first.isDegraded).toBe(true);
    expect(first.body.jobs).toHaveLength(1);

    jest.advanceTimersByTime(31 * 60 * 1000);
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () => new Error("upstream timeout"),
      [`${GREENHOUSE}/brex/`]: () => json({ status: 404, error: "Job not found" }, 404),
    });
    const second = await getMBAJobsData(["stripe", "brex"]);

    expect(second.isError).toBe(false);
    expect(second.isStale).toBe(true);
    expect(second.body.jobs).toEqual(first.body.jobs);
    expect(second.body.fetchedAt).toBe(first.body.fetchedAt);
    expect(second.body.errors.map((error) => error.companyId)).toEqual(["stripe", "brex"]);
    expect(second.body.sourceStatuses).toEqual([
      expect.objectContaining({
        companyId: "stripe",
        status: "failed",
        jobCount: 1,
        message: expect.stringContaining("previously fetched"),
      }),
      expect.objectContaining({ companyId: "brex", status: "failed", jobCount: 0 }),
    ]);
  });

  it("stops serving a failed board's last good jobs after 24 hours", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    await getMBAJobsData(["stripe", "brex"]);

    jest.advanceTimersByTime(25 * 60 * 60 * 1000);
    installBoards({ [`${GREENHOUSE}/stripe/`]: () => new Error("upstream timeout") });
    const later = await getMBAJobsData(["stripe", "brex"]);

    expect(later.body.jobs).toEqual([]);
    expect(later.body.sourceStatuses).toEqual([
      expect.objectContaining({ companyId: "stripe", status: "failed", jobCount: 0 }),
      expect.objectContaining({ companyId: "brex", status: "ok" }),
    ]);
  });

  it("saves the default scan even when one board fails, and only the boards for a filtered scan", async () => {
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      [`${GREENHOUSE}/brex/`]: () => json({ status: 404, error: "Job not found" }, 404),
    });

    await getMBAJobsData(["stripe", "brex"]);
    await getMBAJobsData(["stripe"]);
    expect(jobBoardWrites()).toEqual(["mba-jobs/sources"]);
    store.setJSON.mockClear();

    const result = await getMBAJobsData();
    expect(result.isDegraded).toBe(true);
    expect(jobBoardWrites().sort()).toEqual(["mba-jobs-served/default", "mba-jobs/sources"]);
    expect(savedValue("mba-jobs/sources")).toEqual(
      expect.objectContaining({
        stripe: expect.objectContaining({
          jobs: [expect.objectContaining({ id: "stripe-7001" })],
        }),
      })
    );
  });

  it("answers a cold instance with the saved list and its fetched date for 7 days", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    const warm = await getMBAJobsData();
    expect(warm.body.jobs).toHaveLength(1);

    jest.advanceTimersByTime(5 * DAY_MS);
    startColdInstance();
    installHangingFetch();
    const pending = getMBAJobsData();
    await jest.advanceTimersByTimeAsync(5_000);
    const cold = await pending;

    expect(cold.isError).toBe(false);
    expect(cold.isStale).toBe(true);
    expect(cold.body.jobs).toEqual(warm.body.jobs);
    expect(cold.body.fetchedAt).toBe(warm.body.fetchedAt);
    await jest.advanceTimersByTimeAsync(8_000);

    jest.advanceTimersByTime(3 * DAY_MS);
    startColdInstance();
    const expired = getMBAJobsData();
    await jest.advanceTimersByTimeAsync(5_000);
    expect((await expired).isError).toBe(true);
    await jest.advanceTimersByTimeAsync(8_000);
  });

  it("answers a cold instance from a saved list under 30 minutes old without scanning", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    const warm = await getMBAJobsData();
    expect(warm.body.jobs).toHaveLength(1);

    // A second instance starts ten minutes after the first one saved its scan.
    jest.advanceTimersByTime(10 * 60 * 1000);
    startColdInstance();
    mockFetch.mockClear();
    store.setJSON.mockClear();
    installHangingFetch();
    const pending = getMBAJobsData();
    await jest.advanceTimersByTimeAsync(100);

    expect(mockFetch).not.toHaveBeenCalled();
    const cold = await pending;
    expect(cold.isError).toBe(false);
    expect(cold.isStale).toBeFalsy();
    expect(cold.body.jobs).toEqual(warm.body.jobs);
    expect(cold.body.fetchedAt).toBe(warm.body.fetchedAt);
    expect(store.setJSON).not.toHaveBeenCalled();

    // The list is good until 30 minutes after it was fetched, not after this
    // instance read it.
    jest.advanceTimersByTime(21 * 60 * 1000);
    const expired = getMBAJobsData();
    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockFetch).toHaveBeenCalled();
    expect((await expired).isStale).toBe(true);
    await jest.advanceTimersByTimeAsync(8_000);
  });

  it.each([undefined, ["stripe"]])("uses the saved board for prompt failures with filter %j", async (companies) => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      [`${GREENHOUSE}/brex/`]: () =>
        json({ jobs: [greenhouseJob(7002, "MBA Strategy Intern")], meta: { total: 1 } }),
    });
    const warm = await getMBAJobsData();
    jest.advanceTimersByTime(5 * DAY_MS);
    startColdInstance();
    store.setJSON.mockClear();
    mockFetch.mockRejectedValue(new Error("provider unavailable"));

    const cold = await getMBAJobsData(companies);
    expect(cold.isError).toBe(false);
    expect(cold.isStale).toBe(true);
    expect(cold.isDegraded).toBe(true);
    expect(cold.body.jobs).toEqual(warm.body.jobs.filter((job) => !companies || companies.includes(job.companyId)));
    expect(cold.body.fetchedAt).toBe(warm.body.fetchedAt);
    expect(cold.body.errors.length).toBeGreaterThan(0);
    expect(cold.body.sourceStatuses?.find((source) => source.companyId === "stripe"))
      .toMatchObject({ status: "failed", jobCount: 1 });
    expect(jobBoardWrites()).toEqual([]);

    // A warm instance must respect the same limit as a fresh durable read.
    jest.advanceTimersByTime(3 * DAY_MS);
    expect((await getMBAJobsData(companies)).isError).toBe(true);
    startColdInstance();
    expect((await getMBAJobsData(companies)).isError).toBe(true);
  });

  it("answers a filtered request on a cold instance by filtering the saved default list", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      [`${GREENHOUSE}/brex/`]: () =>
        json({ jobs: [greenhouseJob(7002, "MBA Strategy Intern")], meta: { total: 1 } }),
    });
    const warm = await getMBAJobsData();
    expect(warm.body.jobs).toHaveLength(2);

    jest.advanceTimersByTime(DAY_MS);
    startColdInstance();
    installHangingFetch();
    const pending = getMBAJobsData(["brex"]);
    await jest.advanceTimersByTimeAsync(5_000);
    const cold = await pending;

    expect(cold.isError).toBe(false);
    expect(cold.isStale).toBe(true);
    expect(cold.body.jobs.map((job) => job.id)).toEqual(["brex-7002"]);
    expect(cold.body.fetchedAt).toBe(warm.body.fetchedAt);
    expect(cold.body.sourceStatuses?.map((source) => source.companyId)).toEqual(["brex"]);
    await jest.advanceTimersByTimeAsync(8_000);
  });

  it("serves the snippet at the length the job card shows and still matches on the longer text", async () => {
    const opening =
      "We are a small team that meets every week to plan the year ahead, share what we have learned, and decide together where the next few months of our time and attention should go.";
    expect(opening.length).toBeGreaterThan(160);
    expect(opening.length).toBeLessThan(200);
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({
          jobs: [
            {
              ...greenhouseJob(7003, "Associate"),
              departments: [{ name: "General" }],
              // Greenhouse sends the posting body as entity-escaped HTML.
              content: `&lt;p&gt;${opening} MBA candidates are welcome. ${opening}&lt;/p&gt;`,
            },
          ],
          meta: { total: 1 },
        }),
    });

    const result = await getMBAJobsData(["stripe"]);

    // "MBA" sits past character 160, so the role is only found when matching
    // reads more text than the card shows.
    expect(result.body.jobs.map((job) => job.id)).toEqual(["stripe-7003"]);
    const snippet = result.body.jobs[0].snippet ?? "";
    expect(snippet.length).toBeLessThanOrEqual(161);
    expect(opening.startsWith(snippet.slice(0, -1))).toBe(true);
  });

  it("reads the same snippet from a long description as from its opening", async () => {
    const opening =
      "We are a small team that meets every week to plan the year ahead, share what we have learned, and decide together where the next few months of our time and attention should go.";
    const filler = "&lt;p&gt;More about the role and the team.&lt;/p&gt;".repeat(600);
    // Markup with almost no text, long enough that the text starts past the
    // part of the description that is decoded first.
    const wrappers = "&lt;div class=&quot;content-intro&quot;&gt;&lt;/div&gt;".repeat(40);
    const posting = (id: number, content: string) => ({
      ...greenhouseJob(id, "MBA Strategy Intern"),
      content,
    });
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({
          jobs: [
            posting(1, `&lt;p&gt;${opening} ${opening}&lt;/p&gt;`),
            posting(2, `&lt;p&gt;${opening} ${opening}&lt;/p&gt;${filler}`),
            posting(3, `${wrappers}&lt;p&gt;${opening} ${opening}&lt;/p&gt;${filler}`),
            // The cut lands inside this link's address, after too little text.
            posting(4, `&lt;p&gt;Apply&lt;/p&gt;&lt;a href=&quot;https://example.com/${"x".repeat(6000)}&quot;&gt;here&lt;/a&gt; ${opening} ${opening}`),
          ],
          meta: { total: 4 },
        }),
    });

    const result = await getMBAJobsData(["stripe"]);
    const snippets = Object.fromEntries(
      result.body.jobs.map((job) => [job.id, job.snippet])
    );

    expect(snippets["stripe-1"]?.startsWith("We are a small team")).toBe(true);
    expect(snippets["stripe-2"]).toBe(snippets["stripe-1"]);
    expect(snippets["stripe-3"]).toBe(snippets["stripe-1"]);
    expect(snippets["stripe-4"]?.startsWith("Apply here We are a small team")).toBe(true);
  });

  it("settles a scan at its time budget and saves the boards that answered", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    // Every Canva request lands just inside its own 8 second fetch timeout,
    // and each matching posting needs a detail request of its own, so the
    // board alone would hold the scan for minutes.
    const answer = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (input, init) => {
      const url = String(input);
      if (!url.startsWith(CANVA_POSTINGS)) return answer(input, init);
      await new Promise((resolve) => setTimeout(resolve, 7_000));
      const offset = Number(new URL(url).searchParams.get("offset") ?? 0);
      return json({
        offset,
        limit: 100,
        totalFound: 5000,
        content: Array.from({ length: 100 }, (_, index) =>
          smartRecruitersPosting(`${offset + index}`, "Sales Strategy & Operations Lead", "Sales")
        ),
      });
    });

    const pending = getMBAJobsData();
    await jest.advanceTimersByTimeAsync(5_000);
    expect((await pending).isError).toBe(true);
    expect(jobBoardWrites()).toEqual([]);

    await jest.advanceTimersByTimeAsync(16_000);
    expect(jobBoardWrites().sort()).toEqual(["mba-jobs-served/default", "mba-jobs/sources"]);
    const settled = await getMBAJobsData();
    expect(settled.isError).toBe(false);
    expect(settled.isStale).toBeFalsy();
    expect(settled.isDegraded).toBe(true);
    expect(settled.body.jobs.map((job) => job.id)).toEqual(["stripe-7001"]);
    expect(settled.body.errors.map((error) => error.companyId)).toEqual(["canva"]);

    await jest.advanceTimersByTimeAsync(30_000);
  });

  it("keeps a board whose posting carries a numeric entity past the last code point", async () => {
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({
          jobs: [
            {
              ...greenhouseJob(7004, "MBA Associate"),
              content: "MBA candidates &#1114112; &#x110000; are welcome.",
            },
          ],
          meta: { total: 1 },
        }),
    });

    const result = await getMBAJobsData(["stripe"]);

    expect(result.body.errors).toEqual([]);
    expect(result.body.jobs.map((job) => job.id)).toEqual(["stripe-7004"]);
  });

  it("dates an Ashby posting from when it was published, not when it was last edited", async () => {
    installBoards({
      "https://api.ashbyhq.com/posting-api/job-board/ramp": () =>
        json({
          jobs: [
            {
              id: "a1",
              title: "MBA Associate",
              publishedAt: "2026-06-01T00:00:00.000Z",
              updatedAt: "2026-10-25T00:00:00.000Z",
              descriptionPlain: "MBA candidates are welcome.",
            },
          ],
        }),
    });

    const result = await getMBAJobsData(["ramp"]);

    expect(result.body.jobs.map((job) => [job.id, job.postedAt])).toEqual([
      ["ramp-a1", "2026-06-01T00:00:00.000Z"],
    ]);
  });

  it("pages SmartRecruiters until totalFound is reached", async () => {
    const engineers = (count: number, start: number) =>
      Array.from({ length: count }, (_, index) =>
        smartRecruitersPosting(`${start + index}`, "Senior UI Engineer", "Engineering")
      );
    installBoards({
      [CANVA_POSTINGS]: (url) => {
        if (url === `${CANVA_POSTINGS}?limit=100`) {
          return json({ offset: 0, limit: 100, totalFound: 197, content: engineers(100, 1000) });
        }
        if (url === `${CANVA_POSTINGS}?limit=100&offset=100`) {
          return json({
            offset: 100,
            limit: 100,
            totalFound: 197,
            content: [
              ...engineers(96, 2000),
              smartRecruitersPosting("3000", "Sales Strategy & Operations Lead", "Sales"),
            ],
          });
        }
        return json({ id: "3000", applyUrl: "https://jobs.smartrecruiters.com/Canva/3000" });
      },
    });

    const result = await getMBAJobsData(["canva"]);

    expect(result.body.errors).toEqual([]);
    expect(result.body.jobs.map((job) => job.id)).toEqual(["canva-3000"]);
  });

  it("stops paging SmartRecruiters at 5 pages", async () => {
    installBoards({
      [CANVA_POSTINGS]: (url) => {
        const offset = Number(new URL(url).searchParams.get("offset") ?? 0);
        return json({
          offset,
          limit: 100,
          totalFound: 5000,
          content: Array.from({ length: 100 }, (_, index) =>
            smartRecruitersPosting(`${offset + index}`, "Senior UI Engineer", "Engineering")
          ),
        });
      },
    });

    await getMBAJobsData(["canva"]);

    expect(mockFetch.mock.calls.map(([input]) => String(input))).toEqual([
      `${CANVA_POSTINGS}?limit=100`,
      `${CANVA_POSTINGS}?limit=100&offset=100`,
      `${CANVA_POSTINGS}?limit=100&offset=200`,
      `${CANVA_POSTINGS}?limit=100&offset=300`,
      `${CANVA_POSTINGS}?limit=100&offset=400`,
    ]);
  });

  it.each(["one after another", "at the same time"])(
    "fetches each board once for many different sets of companies asked for %s",
    async (order) => {
      installBoards({
        [`${GREENHOUSE}/stripe/`]: () =>
          json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      });
      const subsets = subsetsMissingOne();
      const results: Awaited<ReturnType<typeof getMBAJobsData>>[] = [];
      if (order === "at the same time") {
        results.push(...(await Promise.all(subsets.map((ids) => getMBAJobsData(ids)))));
      } else {
        for (const ids of subsets) results.push(await getMBAJobsData(ids));
      }

      // With no postings to page through, a board is one request.
      expect(requestedUrls()).toHaveLength(getDefaultMBACompanyIds().length);
      expect(new Set(requestedUrls()).size).toBe(requestedUrls().length);
      results.forEach((result, index) => {
        expect(result.body.sourceStatuses?.map((source) => source.companyId)).toEqual(
          subsets[index]
        );
        expect(result.body.jobs.map((job) => job.id)).toEqual(
          subsets[index].includes("stripe") ? ["stripe-7001"] : []
        );
      });
    }
  );

  it("asks a lone failed board again after 30 minutes and keeps the answers around it good", async () => {
    jest.useFakeTimers();
    installBoards({ [`${GREENHOUSE}/brex/`]: () => new Error("upstream timeout") });

    await getMBAJobsData(["brex", "stripe"]);
    for (let minute = 2; minute < 30; minute += 2) {
      jest.advanceTimersByTime(2 * MINUTE_MS);
      const list = await getMBAJobsData();
      const pair = await getMBAJobsData(["brex", "reddit"]);
      for (const answer of [list, pair]) {
        expect(answer.isStale).toBe(false);
        expect(answer.body.errors).toEqual([
          expect.objectContaining({ companyId: "brex", message: "upstream timeout" }),
        ]);
      }
    }
    expect(requestedUrls(`${GREENHOUSE}/brex/`)).toHaveLength(1);

    jest.advanceTimersByTime(2 * MINUTE_MS);
    installBoards();
    const recovered = await getMBAJobsData(["brex", "chime"]);
    expect(requestedUrls(`${GREENHOUSE}/brex/`)).toHaveLength(2);
    expect(recovered.body.errors).toEqual([]);
  });

  it("asks failed boards again after 2 minutes when most of the answer failed", async () => {
    jest.useFakeTimers();
    mockFetch.mockRejectedValue(new Error("network down"));
    await getMBAJobsData(["brex", "stripe"]);
    await getMBAJobsData(["brex", "stripe", "reddit"]);
    expect(requestedUrls(`${GREENHOUSE}/brex/`)).toHaveLength(1);

    jest.advanceTimersByTime(2 * MINUTE_MS);
    installBoards();
    expect((await getMBAJobsData(["brex", "stripe"])).body.errors).toEqual([]);
  });

  it("marks an answer with refused boards stale and keeps the fuller saved list", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-12-22T12:00:00.000Z") });
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    const full = await getMBAJobsData();
    expect(full.body.jobs).toHaveLength(1);

    // Every saved board is too old to stand in, and other instances have spent
    // the budget, so every board but Reddit is turned down.
    jest.advanceTimersByTime(25 * 60 * MINUTE_MS);
    startColdInstance();
    spendBudget("mba-boards", 10 * MINUTE_MS, 288);
    const ids = getDefaultMBACompanyIds();
    await getMBAJobsData(ids.filter((id) => id !== "reddit"));
    store.entries.delete("budget/mba-boards");

    const partial = await getMBAJobsData();
    expect(requestedUrls(`${GREENHOUSE}/reddit/`)).toHaveLength(2);
    expect(partial.isStale).toBe(true);
    expect(partial.body.jobs).toEqual(full.body.jobs);
    expect(partial.body.fetchedAt).toBe(full.body.fetchedAt);
    expect(partial.expiresAt - Date.now()).toBeLessThanOrEqual(2 * MINUTE_MS);
    expect(
      savedValue<{ body: { jobs: unknown[] } }>("mba-jobs-served/default").body.jobs
    ).toHaveLength(1);

    jest.advanceTimersByTime(2 * MINUTE_MS);
    const recovered = await getMBAJobsData();
    expect(recovered.isStale).toBe(false);
    expect(recovered.body.errors).toEqual([]);
  });

  it("keeps what the boards that answered sent when most of the others are down", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-12-22T12:00:00.000Z") });
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern"), greenhouseJob(7002, "MBA Strategy Intern")] }),
      [`${GREENHOUSE}/brex/`]: () => json({ jobs: [greenhouseJob(8001, "MBA Finance Intern")] }),
    });
    const full = await getMBAJobsData();
    expect(full.body.jobs).toHaveLength(3);

    // Past the 24 hours a board's own last good copy lasts, only Stripe is up.
    jest.advanceTimersByTime(25 * 60 * MINUTE_MS);
    startColdInstance();
    mockFetch.mockImplementation(async (input) => {
      if (!String(input).startsWith(`${GREENHOUSE}/stripe/`)) throw new Error("down");
      return json({ jobs: [greenhouseJob(7003, "MBA Growth Intern")] });
    });
    const outage = await getMBAJobsData();

    expect(outage.isStale).toBe(true);
    expect(outage.body.fetchedAt).toBe(full.body.fetchedAt);
    expect(outage.body.jobs.map(({ title }) => title).sort()).toEqual([
      "MBA Finance Intern",
      "MBA Growth Intern",
    ]);
  });

  it("reads what other instances saved before it fetches, and not when its own copies are fresh", async () => {
    jest.useFakeTimers();
    installBoards();
    const warm = newInstance();
    await warm();
    await letSavesLand();
    jest.advanceTimersByTime(31 * MINUTE_MS);
    await newInstance()();
    await letSavesLand();

    mockFetch.mockClear();
    const answer = await warm();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(answer.isStale).toBeFalsy();
    await warm(["stripe"]);

    store.get.mockClear();
    store.getWithMetadata.mockClear();
    await warm(["brex", "reddit"]);
    expect(store.get).not.toHaveBeenCalledWith("mba-jobs/sources", expect.anything());
    expect(store.getWithMetadata).not.toHaveBeenCalled();
  });

  it("uses boards another instance saved while the budget was turning it down", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-12-22T12:00:00.000Z") });
    installBoards();
    await getMBAJobsData();
    const sources = store.entries.get("mba-jobs/sources")!;
    store.entries.clear();
    startColdInstance();
    mockFetch.mockClear();

    spendBudget("mba-boards", 10 * MINUTE_MS, 288);
    const spent = store.entries.get("budget/mba-boards")!;
    store.getWithMetadata.mockImplementationOnce(async () => {
      store.entries.set("mba-jobs/sources", sources);
      return { ...spent, metadata: {} };
    });
    const answer = await getMBAJobsData();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(answer.isStale).toBe(false);
    expect(answer.body.errors).toEqual([]);
  });

  it("does not date the whole list from one board that has been down for 20 hours", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    await getMBAJobsData();
    jest.advanceTimersByTime(20 * 60 * MINUTE_MS);
    installBoards({ [`${GREENHOUSE}/stripe/`]: () => new Error("upstream timeout") });

    const list = await getMBAJobsData();
    expect(list.body.jobs.map((job) => job.id)).toEqual(["stripe-7001"]);
    expect(list.body.fetchedAt).toBe(new Date().toISOString());
    expect(list.body.sourceStatuses).toContainEqual(
      expect.objectContaining({
        companyId: "stripe",
        status: "failed",
        message: expect.stringContaining("previously fetched"),
      })
    );
  });

  it("logs a board save the store refused", async () => {
    installBoards();
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    const setJSON = store.setJSON.getMockImplementation()!;
    // What the library returns for a refused write that is not a lost race.
    store.setJSON.mockImplementation(async (key, data, options) =>
      key === "mba-jobs/sources"
        ? { modified: true, etag: "" }
        : setJSON(key, data, options)
    );
    await getMBAJobsData(["stripe"]);
    store.setJSON.mockImplementation(setJSON);

    expect(logged.mock.calls.flat().join(" ")).toContain("Job board save dropped");
    logged.mockRestore();
  });

  it("dates an answer from its oldest board and expires it with that board", async () => {
    jest.useFakeTimers();
    installBoards();
    const first = await getMBAJobsData(["stripe"]);

    jest.advanceTimersByTime(20 * 60 * 1000);
    const wider = await getMBAJobsData(["stripe", "brex"]);
    expect(wider.body.fetchedAt).toBe(first.body.fetchedAt);
    expect(requestedUrls(`${GREENHOUSE}/stripe/`)).toHaveLength(1);

    jest.advanceTimersByTime(10 * 60 * 1000);
    await getMBAJobsData(["stripe", "brex"]);
    expect(requestedUrls(`${GREENHOUSE}/stripe/`)).toHaveLength(2);
    expect(requestedUrls(`${GREENHOUSE}/brex/`)).toHaveLength(1);
  });

  it("answers a filtered request on a cold instance from boards saved under 30 minutes ago", async () => {
    jest.useFakeTimers();
    installBoards();
    await getMBAJobsData();

    jest.advanceTimersByTime(10 * 60 * 1000);
    startColdInstance();
    mockFetch.mockClear();
    const cold = await getMBAJobsData(["stripe", "brex"]);

    expect(mockFetch).not.toHaveBeenCalled();
    expect(cold.isStale).toBeFalsy();
  });

  it("saves the boards a filtered scan fetched, so later instances do not fetch them again", async () => {
    jest.useFakeTimers();
    installBoards();
    await getMBAJobsData();
    jest.advanceTimersByTime(31 * 60 * 1000);
    mockFetch.mockClear();

    for (const ids of subsetsMissingOne().slice(0, 20)) {
      startColdInstance();
      await getMBAJobsData(ids);
    }

    // The first instance leaves one board out and the second fetches that one.
    expect(requestedUrls()).toHaveLength(getDefaultMBACompanyIds().length);
  });

  it("caps the board fetches of many instances that start at once and answers the rest from saved copies", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    const warm = await getMBAJobsData();
    jest.advanceTimersByTime(31 * 60 * 1000);
    mockFetch.mockClear();
    const answer = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      return answer(...args);
    });

    const subsets = subsetsMissingOne().filter((ids) => ids.includes("stripe"));
    const pending = Promise.all(
      subsets.slice(0, 20).map((ids) => newInstance()(ids))
    );
    await jest.advanceTimersByTimeAsync(4_900);
    const results = await pending;

    expect(requestedUrls().length).toBeGreaterThan(0);
    expect(requestedUrls().length).toBeLessThanOrEqual(288);
    const refused = results.filter((result) => result.isStale);
    expect(refused.length).toBeGreaterThanOrEqual(14);
    for (const result of refused) {
      expect(result.body.jobs.map((job) => job.id)).toEqual(["stripe-7001"]);
      expect(result.body.fetchedAt).toBe(warm.body.fetchedAt);
    }
  });

  it("answers still refreshing when the board budget is spent and nothing is saved", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-12-22T12:00:00.000Z") });
    installBoards();
    for (let instance = 0; instance < 6; instance += 1) {
      store.entries.delete("mba-jobs/sources");
      store.entries.delete("mba-jobs-served/default");
      startColdInstance();
      expect((await getMBAJobsData()).isError).toBe(false);
    }
    store.entries.delete("mba-jobs/sources");
    store.entries.delete("mba-jobs-served/default");
    startColdInstance();
    mockFetch.mockClear();

    const refused = await getMBAJobsData();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(refused.isError).toBe(true);
    expect(refused.body.errors).toEqual([
      { companyId: "", companyName: "", message: "The job boards are still refreshing." },
    ]);

    jest.advanceTimersByTime(10 * 60 * 1000);
    expect((await getMBAJobsData()).isError).toBe(false);
  });

  it("merges saved boards from scans that end together and never saves an older or failed copy", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    const early = newInstance();
    await early(["reddit"]);
    await letSavesLand();

    jest.advanceTimersByTime(60 * 1000);
    const together = Promise.all([newInstance()(["stripe"]), newInstance()(["brex"])]);
    // The one that loses the race for the budget pauses before it tries again.
    await jest.advanceTimersByTimeAsync(1_000);
    await together;
    type Saved = Record<string, { fetchedAt: string; jobs: unknown[] }>;
    const before = savedValue<Saved>("mba-jobs/sources");
    expect(Object.keys(before).sort()).toEqual(["brex", "reddit", "stripe"]);

    // The early instance knows nothing of stripe, whose fetch fails for it.
    installBoards({ [`${GREENHOUSE}/stripe/`]: () => new Error("upstream timeout") });
    jest.advanceTimersByTime(60 * 1000);
    await early(["stripe", "chime"]);
    await letSavesLand();
    const later = savedValue<Saved>("mba-jobs/sources");
    expect(Object.keys(later).sort()).toEqual(["brex", "chime", "reddit", "stripe"]);
    expect(later.stripe).toEqual(before.stripe);
  });

  it("settles a scan and its saves inside 27 seconds when the store is slow", async () => {
    jest.useFakeTimers();
    installBoards();
    const answer = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (input, init) => {
      if (String(input).startsWith(`${GREENHOUSE}/stripe/`)) {
        await new Promise((resolve) => setTimeout(resolve, 60_000));
      }
      return answer(input, init);
    });
    const landed: string[] = [];
    const slow = <A extends unknown[], R>(call: (...args: A) => Promise<R>, write = false) =>
      async (...args: A): Promise<R> => {
        await new Promise((resolve) => setTimeout(resolve, 2_900));
        if (write) landed.push(String(args[0]));
        return call(...args);
      };
    (getStore as jest.Mock).mockReturnValue({
      get: slow(store.get),
      getWithMetadata: slow(store.getWithMetadata),
      setJSON: slow(store.setJSON, true),
    });

    const pending = mbaJobsServer.getMBAJobsData();
    await jest.advanceTimersByTimeAsync(27_000);
    expect((await pending).isError).toBe(true);
    expect(landed.sort()).toEqual([
      "budget/mba-boards",
      "heartbeat/mba-jobs",
      "mba-jobs-served/default",
      "mba-jobs/sources",
    ]);
    await jest.advanceTimersByTimeAsync(60_000);
  });

  it("treats an outage as stale even when one board is still fresh in memory", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      [`${GREENHOUSE}/brex/`]: () =>
        json({ jobs: [greenhouseJob(7002, "MBA Strategy Intern")], meta: { total: 1 } }),
    });
    const first = await getMBAJobsData();
    jest.advanceTimersByTime(31 * 60 * 1000);
    await getMBAJobsData(["stripe"]);

    jest.advanceTimersByTime(60 * 1000);
    const answer = mockFetch.getMockImplementation()!;
    mockFetch.mockRejectedValue(new Error("network down"));
    store.setJSON.mockClear();
    const outage = await getMBAJobsData();
    expect(outage.isStale).toBe(true);
    expect(outage.body.jobs).toHaveLength(2);
    // The Brex role is from the first scan, so the list is as old as that.
    expect(outage.body.fetchedAt).toBe(first.body.fetchedAt);
    expect(jobBoardWrites()).toEqual([]);

    mockFetch.mockImplementation(answer);
    jest.advanceTimersByTime(2 * 60 * 1000);
    const recovered = await getMBAJobsData();
    expect(recovered.body.errors).toEqual([]);
    expect(recovered.isStale).toBe(false);
  });

  it("expires an answer that carries an earlier request's failure when its retry is due", async () => {
    jest.useFakeTimers();
    installBoards({ [`${GREENHOUSE}/brex/`]: () => new Error("upstream timeout") });
    await getMBAJobsData(["brex"]);
    jest.advanceTimersByTime(90 * 1000);
    installBoards();
    const wider = await getMBAJobsData(["brex", "stripe"]);
    expect(wider.body.errors).toHaveLength(1);
    expect(wider.expiresAt - Date.now()).toBe(30 * 1000);

    jest.advanceTimersByTime(30 * 1000);
    expect((await getMBAJobsData(["brex", "stripe"])).body.errors).toEqual([]);
  });

  it("keeps the default list when 100 other sets of companies have been served", async () => {
    jest.useFakeTimers();
    installBoards({
      [`${GREENHOUSE}/stripe/`]: () =>
        json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
    });
    const warm = await getMBAJobsData();
    const ids = getDefaultMBACompanyIds();
    const pairs = ids.flatMap((a, index) => ids.slice(index + 1).map((b) => [a, b]));
    for (const pair of pairs.slice(0, 101)) await getMBAJobsData(pair);

    jest.advanceTimersByTime(31 * 60 * 1000);
    installHangingFetch();
    const pending = getMBAJobsData();
    await jest.advanceTimersByTimeAsync(5_000);
    const slow = await pending;
    expect(slow.isError).toBe(false);
    expect(slow.body.jobs).toEqual(warm.body.jobs);
    await jest.advanceTimersByTimeAsync(8_000);
  });

  describe("with Adzuna keys", () => {
    beforeEach(() => {
      process.env.ADZUNA_APP_ID = "test-id";
      process.env.ADZUNA_APP_KEY = "test-key";
    });

    afterAll(() => {
      delete process.env.ADZUNA_APP_ID;
      delete process.env.ADZUNA_APP_KEY;
    });

    it("searches Adzuna once for many different sets of companies", async () => {
      installBoards({ [ADZUNA]: adzunaLead });
      const subsets = subsetsMissingOne();

      const together = await Promise.all(
        subsets.slice(0, 24).map((ids) => getMBAJobsData(ids, true))
      );
      const later = [];
      for (const ids of subsets.slice(24)) later.push(await getMBAJobsData(ids, true));

      expect(requestedUrls(ADZUNA)).toHaveLength(1);
      for (const result of [...together, ...later]) {
        expect(result.body.jobs.map((job) => job.id)).toEqual(["adzuna-a1"]);
      }
    });

    it("shares one Adzuna search between instances until it is 30 minutes old", async () => {
      jest.useFakeTimers();
      installBoards({ [ADZUNA]: adzunaLead });
      await getMBAJobsData(["stripe"], true);

      jest.advanceTimersByTime(20 * 60 * 1000);
      startColdInstance();
      const cold = await getMBAJobsData(["brex"], true);
      expect(requestedUrls(ADZUNA)).toHaveLength(1);
      expect(cold.body.jobs.map((job) => job.id)).toEqual(["adzuna-a1"]);

      // The age counts from the search, not from when this instance read it.
      jest.advanceTimersByTime(10 * 60 * 1000);
      await getMBAJobsData(["brex"], true);
      expect(requestedUrls(ADZUNA)).toHaveLength(2);
    });

    it("holds a failed Adzuna search for 30 minutes", async () => {
      jest.useFakeTimers();
      installBoards({ [ADZUNA]: () => new Error("Adzuna unavailable") });

      await getMBAJobsData(["stripe"], true);
      await getMBAJobsData(["brex"], true);
      await getMBAJobsData([], true);
      jest.advanceTimersByTime(29 * 60 * 1000);
      const held = await getMBAJobsData([], true);
      expect(requestedUrls(ADZUNA)).toHaveLength(1);
      expect(held.isError).toBe(true);

      jest.advanceTimersByTime(3 * 60 * 1000);
      await getMBAJobsData([], true);
      expect(requestedUrls(ADZUNA)).toHaveLength(2);
    });

    it("searches Adzuna once per half hour when many instances start at once or it keeps failing", async () => {
      jest.useFakeTimers({ now: Date.parse("2026-12-22T12:00:00.000Z") });
      installBoards({ [ADZUNA]: adzunaLead });
      const pending = Promise.all(
        Array.from({ length: 12 }, () => newInstance()([], true))
      );
      await jest.advanceTimersByTimeAsync(4_000);
      for (const answer of await pending) {
        expect(answer.body.jobs.map((job) => job.id)).toEqual(["adzuna-a1"]);
      }
      expect(requestedUrls(ADZUNA)).toHaveLength(1);

      jest.advanceTimersByTime(30 * MINUTE_MS);
      installBoards({ [ADZUNA]: () => new Error("Adzuna unavailable") });
      for (let instance = 0; instance < 5; instance += 1) {
        startColdInstance();
        await getMBAJobsData([], true);
      }
      expect(requestedUrls(ADZUNA)).toHaveLength(2);

      jest.advanceTimersByTime(30 * MINUTE_MS);
      installBoards({ [ADZUNA]: adzunaLead });
      startColdInstance();
      expect((await getMBAJobsData([], true)).body.errors).toEqual([]);
      expect(requestedUrls(ADZUNA)).toHaveLength(3);
    });

    it("uses leads another instance saved while it waited for the budget, and asks again in 2 minutes", async () => {
      jest.useFakeTimers({ now: Date.parse("2026-12-22T12:00:00.000Z") });
      installBoards({ [ADZUNA]: adzunaLead });
      await getMBAJobsData([], true);
      const leads = store.entries.get("mba-jobs/adzuna")!;
      const spent = store.entries.get("budget/adzuna")!;
      store.entries.delete("mba-jobs/adzuna");
      startColdInstance();
      mockFetch.mockClear();

      // Nothing saved yet, so the refusal stands, for 2 minutes and not 30.
      const refused = await getMBAJobsData([], true);
      expect(refused.isError).toBe(true);
      store.entries.set("mba-jobs/adzuna", leads);
      jest.advanceTimersByTime(2 * 60 * 1000);
      const later = await getMBAJobsData([], true);
      expect(later.body.jobs.map((job) => job.id)).toEqual(["adzuna-a1"]);

      // Saved between the first read and the budget's answer, either way it goes.
      for (const record of [spent, null]) {
        store.entries.delete("mba-jobs/adzuna");
        store.entries.delete("budget/adzuna");
        startColdInstance();
        store.getWithMetadata.mockImplementationOnce(async () => {
          store.entries.set("mba-jobs/adzuna", leads);
          return record && { ...record, metadata: {} };
        });
        const raced = await getMBAJobsData([], true);
        expect(raced.body.errors).toEqual([]);
        expect(raced.body.jobs.map((job) => job.id)).toEqual(["adzuna-a1"]);
      }
      expect(requestedUrls(ADZUNA)).toEqual([]);
    });

    it("does not call 48 fresh boards stale because Adzuna is down", async () => {
      jest.useFakeTimers();
      installBoards({ [ADZUNA]: () => new Error("Adzuna unavailable") });
      await getMBAJobsData();
      const answer = await getMBAJobsData(undefined, true);
      expect(answer.body.errors.map((error) => error.companyId)).toEqual(["external-adzuna"]);
      expect(answer.isStale).toBe(false);
    });

    it("does not replace newer leads in memory with an older saved copy", async () => {
      jest.useFakeTimers();
      installBoards({ [ADZUNA]: adzunaLead });
      await getMBAJobsData([], true);
      const older = store.entries.get("mba-jobs/adzuna")!;
      jest.advanceTimersByTime(10 * 60 * 60 * 1000);
      const newer = await getMBAJobsData([], true);
      // The newer write was lost.
      store.entries.set("mba-jobs/adzuna", older);

      jest.advanceTimersByTime(31 * 60 * 1000);
      installBoards({ [ADZUNA]: () => new Error("Adzuna unavailable") });
      const fallback = await getMBAJobsData([], true);
      expect(fallback.isStale).toBe(true);
      expect(fallback.body.fetchedAt).toBe(newer.body.fetchedAt);
    });

    it("does not let saved leads hide that every board is down", async () => {
      jest.useFakeTimers();
      installBoards({
        [ADZUNA]: adzunaLead,
        [`${GREENHOUSE}/stripe/`]: () =>
          json({ jobs: [greenhouseJob(7001, "MBA Product Intern")], meta: { total: 1 } }),
      });
      await getMBAJobsData(["stripe"]);
      jest.advanceTimersByTime(31 * 60 * 1000);
      installBoards({
        [ADZUNA]: adzunaLead,
        [`${GREENHOUSE}/stripe/`]: () => new Error("network down"),
      });

      const outage = await getMBAJobsData(["stripe"], true);
      expect(outage.body.jobs).toHaveLength(2);
      expect(outage.isStale).toBe(true);
    });
  });
});
