import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { MBAJobsClient } from "../mba-jobs-client";
import { DEFAULT_MBA_JOBS_STATE, JOB_PAGE_SIZE } from "../mba-jobs-state";
import MBAJobsPage from "../page";
import { getMBAJobsData } from "@/lib/mbaJobsServer";
import { MBA_COMPANIES } from "@/constants/mba-companies";
import type { MBAJob, MBAJobCandidate, MBATrackedApplication } from "@/types/mba-jobs";
import { useMBAJobs } from "@/hooks/useMBAJobs";
import { useMBAApplications, useMBAJobCandidates } from "@/hooks/useMBAApplications";
import { DISPLAY_TIME_ZONE, toLocalDateKey } from "@/lib/date-formatters";
import { MBA_APPLICATIONS_STORAGE_KEY } from "@/lib/mba-applications";
import { downloadFile } from "@/lib/downloadFile";

jest.mock("@/lib/downloadFile", () => ({ downloadFile: jest.fn() }));
jest.mock("@/lib/mbaJobsServer", () => ({ getMBAJobsData: jest.fn() }));

// A YYYY-MM-DD key `days` from today, anchored at local noon so the calendar
// day is stable regardless of the test machine's clock or DST.
function dayKeyOffset(days: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return toLocalDateKey(date);
}

const mockPush = jest.fn();
const mockReplace = jest.fn();
let currentSearchParams = new URLSearchParams();
const mockUseMBAJobs = useMBAJobs as jest.MockedFunction<typeof useMBAJobs>;
const mockUseMBAApplications = useMBAApplications as jest.MockedFunction<typeof useMBAApplications>;
const mockUseMBAJobCandidates = useMBAJobCandidates as jest.MockedFunction<typeof useMBAJobCandidates>;

function buildCandidatesHookValue(
  overrides: Partial<ReturnType<typeof useMBAJobCandidates>> = {}
) {
  return {
    candidates: [] as MBAJobCandidate[],
    enabled: false,
    error: null,
    setTriage: jest.fn(),
    removeCandidate: jest.fn(),
    ...overrides,
  };
}

function buildJob(overrides: Partial<MBAJob> = {}): MBAJob {
  return {
    id: "stripe-1",
    companyId: "stripe",
    companyName: "Stripe",
    title: "MBA Product Intern",
    location: "San Francisco, CA",
    department: "Product",
    applyUrl: "https://example.com/stripe/apply",
    postedAt: "2026-04-14T16:00:00.000Z",
    atsType: "greenhouse",
    category: "fintech",
    snippet: "Summer associate role for product-minded MBA students.",
    // The feed defaults to full-time roles, so the shared fixture has to pass that filter.
    roleType: "full-time",
    roleFamilies: ["product"],
    ...overrides,
  };
}

function buildCandidate(overrides: Partial<MBAJobCandidate> = {}): MBAJobCandidate {
  const job = buildJob();
  return {
    id: "cand-1",
    job: { ...job, capturedAt: "2026-10-01T10:00:00.000Z", source: "live-feed" },
    triage: "sourced",
    fit: { score: 82, rationale: "Product role at a fintech I already follow.", scoredAt: "2026-10-01T10:00:00.000Z" },
    sourcedAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
    ...overrides,
  };
}

function buildApplication(
  overrides: Partial<MBATrackedApplication> = {}
): MBATrackedApplication {
  const job = buildJob();
  return {
    id: "app-1",
    jobId: job.id,
    jobSnapshot: {
      ...job,
      capturedAt: "2026-04-14T18:30:00.000Z",
      source: "live-feed",
    },
    status: "saved",
    priority: "medium",
    notes: "",
    contact: "",
    sourceUrl: job.applyUrl,
    followUpDate: null,
    deadline: null,
    createdAt: "2026-04-14T18:30:00.000Z",
    updatedAt: "2026-04-14T18:30:00.000Z",
    appliedAt: null,
    archivedAt: null,
    ...overrides,
  };
}

function buildHookValue(overrides: Partial<ReturnType<typeof useMBAJobs>> = {}) {
  return {
    jobs: [buildJob()],
    isLoading: false,
    hasFetched: true,
    error: null,
    fetchErrors: [],
    sourceStatuses: [],
    lastFetchedAt: new Date("2026-04-14T18:30:00.000Z"),
    seenIds: new Set<string>(),
    watchedCompanyIds: new Set(
      MBA_COMPANIES.filter((company) => company.atsType !== "manual").map(
        (company) => company.id
      )
    ),
    notificationPermission: "unsupported" as const,
    storageStatus: "persistent" as const,
    newJobCount: 1,
    markJobSeen: jest.fn(),
    markAllSeen: jest.fn(),
    toggleCompany: jest.fn(),
    setAllCompanies: jest.fn(),
    requestNotificationPermission: jest.fn().mockResolvedValue(undefined),
    refresh: jest.fn(),
    ...overrides,
  };
}

function buildApplicationsHookValue(
  overrides: Partial<ReturnType<typeof useMBAApplications>> = {}
) {
  return {
    applications: [],
    activeApplications: [],
    unsavedIds: new Set<string>(),
    storageStatus: "persistent" as const,
    getApplicationForJob: jest.fn(),
    trackJob: jest.fn(),
    addManualApplication: jest.fn(),
    updateApplication: jest.fn(),
    updateStatus: jest.fn(),
    updatePriority: jest.fn(),
    archiveApplication: jest.fn(),
    removeApplication: jest.fn(),
    importApplications: jest.fn(() => ({ imported: 0, total: 0 })),
    exportJson: jest.fn(() => "{}"),
    exportCsv: jest.fn(() => ""),
    privateSync: null,
    flushPrivateSync: jest.fn(() => Promise.resolve()),
    ...overrides,
  };
}

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => currentSearchParams,
}));

jest.mock("@/hooks/useMBAJobs", () => ({
  useMBAJobs: jest.fn(),
}));

jest.mock("@/hooks/useMBAApplications", () => ({
  useMBAApplications: jest.fn(),
  useMBAJobCandidates: jest.fn(),
}));

describe("MBAJobsClient", () => {
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

  afterEach(() => {
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  });

  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockUseMBAJobs.mockReturnValue(buildHookValue());
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue());
    mockUseMBAJobCandidates.mockReturnValue(buildCandidatesHookValue());
  });

  it("hides the Candidates view in production and falls back to the feed for ?view=candidates", () => {
    currentSearchParams = new URLSearchParams("view=candidates");

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const toggle = screen.getByRole("group", { name: "Job tracker view" });
    expect(within(toggle).queryByRole("button", { name: "Candidates" })).not.toBeInTheDocument();
    expect(within(toggle).getByRole("button", { name: "Role feed", pressed: true })).toBeVisible();
    expect(screen.getByTestId("live-jobs-grid")).toBeInTheDocument();
    expect(screen.queryByTestId("candidates-grid")).not.toBeInTheDocument();
  });

  it("renders sourced candidates by fit and wires promote and dismiss", async () => {
    currentSearchParams = new URLSearchParams("view=candidates");
    const trackJob = jest.fn(() => buildApplication({ id: "app-promoted" }));
    const updateApplication = jest.fn();
    const setTriage = jest.fn();
    const removeCandidate = jest.fn();
    let finishPipelineWrite = () => {};
    const flushPrivateSync = jest.fn(
      () => new Promise<void>((resolve) => (finishPipelineWrite = resolve))
    );
    const strong = buildCandidate({
      id: "cand-strong",
      job: { ...buildCandidate().job, id: "job-strong", title: "Chief of Staff", companyName: "Brex" },
      fit: { score: 91, rationale: "Chief of staff seat under a product leader.", scoredAt: "2026-10-02T10:00:00.000Z" },
      sourcedAt: "2026-09-30T10:00:00.000Z",
    });
    const weaker = buildCandidate({ id: "cand-weaker", fit: { score: 64, rationale: "Adjacent operations role.", scoredAt: "2026-10-02T10:00:00.000Z" } });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ trackJob, updateApplication, flushPrivateSync }));
    mockUseMBAJobCandidates.mockReturnValue(
      buildCandidatesHookValue({ enabled: true, candidates: [strong, weaker], setTriage, removeCandidate })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByRole("button", { name: "Candidates", pressed: true })).toBeVisible();
    const headings = within(screen.getByTestId("candidates-grid")).getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual(["Chief of Staff", "MBA Product Intern"]);
    expect(screen.getByText("Fit 91")).toBeVisible();

    const [promote] = screen.getAllByRole("button", { name: "Save to pipeline" });
    fireEvent.click(promote);
    expect(trackJob).toHaveBeenCalledWith(strong.job);
    // The candidate's fit score goes with it onto the pipeline card.
    expect(updateApplication).toHaveBeenCalledWith("app-promoted", { fit: strong.fit });
    // The candidate stays in its file until the pipeline write settles.
    expect(flushPrivateSync).toHaveBeenCalledTimes(1);
    expect(removeCandidate).not.toHaveBeenCalled();
    finishPipelineWrite();
    await waitFor(() => expect(removeCandidate).toHaveBeenCalledWith("cand-strong"));

    const [dismiss] = screen.getAllByRole("button", { name: "Dismiss" });
    fireEvent.click(dismiss);
    expect(setTriage).toHaveBeenCalledWith("cand-strong", "dismissed");
  });

  it("shows the fit tag and the sync line only when the private data is there", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const application = buildApplication({
      fit: { score: 88, rationale: "Strong match.", scoredAt: "2026-10-02T10:00:00.000Z" },
      appliedVia: "Referral",
      materialsDir: "private/job-search/roles/stripe-pm",
      interviewRounds: [{ label: "Recruiter screen", date: "2026-10-09", outcome: "scheduled", notes: "" }],
      facts: [{ label: "Base pay", value: "$143,000 plus equity" }],
    });
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({
        applications: [application],
        activeApplications: [application],
        privateSync: { lastSyncedAt: "2026-10-07T15:04:00.000Z", error: null },
      })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("Fit 88")).toBeVisible();
    expect(screen.getByText("Applied via Referral")).toBeVisible();
    expect(screen.getByText("private/job-search/roles/stripe-pm")).toBeVisible();
    expect(screen.getByRole("button", { name: "Copy path" })).toBeVisible();
    expect(within(screen.getByRole("list", { name: "Interview rounds" })).getByText(/Recruiter screen/)).toBeVisible();
    expect(within(screen.getByRole("list", { name: "Posting facts" })).getByText(/Base pay · \$143,000 plus equity/)).toBeVisible();
    expect(
      screen.getByText(/Synced with private\/job-search\/pipeline\.json, last sync/)
    ).toHaveAttribute("role", "status");
    expect(screen.getByRole("button", { name: "By fit", pressed: false })).toBeVisible();
  });

  function renderFolderPath() {
    currentSearchParams = new URLSearchParams("view=applications");
    const application = buildApplication({ materialsDir: "private/job-search/roles/stripe-pm" });
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({ applications: [application], activeApplications: [application] })
    );
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    return screen.getByRole("button", { name: "Copy path" });
  }

  it("reports a missing clipboard on the folder button", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    fireEvent.click(renderFolderPath());
    expect(await screen.findByRole("button", { name: "Couldn't copy" })).toBeVisible();
  });

  it("allows retrying a failed folder copy without losing the path", async () => {
    const writeText = jest.fn().mockRejectedValueOnce(new Error("Denied")).mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const button = renderFolderPath();
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAccessibleName("Couldn't copy"));
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAccessibleName("Copied"));
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith("private/job-search/roles/stripe-pm");
  });

  it("shows company names in the partial-failure banner and button-styled manual links", () => {
    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [buildJob()],
      fetchErrors: [
        { companyId: "stripe", companyName: "Stripe", message: "timeout" },
        { companyId: "reddit", companyName: "Reddit", message: "503" },
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(
      screen.getByText(/Some companies could not be reached: Stripe, Reddit\./i)
    ).toBeVisible();

    const googleLinkedIn = screen.getByRole("link", {
      name: "LinkedIn search for Google",
    });
    const microsoftCareerPage = screen.getByRole("link", {
      name: "Career page for Microsoft",
    });
    const applyButton = screen.getByRole("link", {
      name: "Apply now, MBA Product Intern at Stripe",
    });

    expect(googleLinkedIn).toHaveClass("c97-btn-ghost");
    expect(microsoftCareerPage).toHaveClass("c97-btn");
    expect(applyButton).toHaveClass("c97-btn");
  });

  it("keeps the partial-results notice under the title bar on the pipeline view", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    mockUseMBAJobs.mockReturnValue(buildHookValue({
      fetchErrors: [{ companyId: "stripe", companyName: "Stripe", message: "timeout" }],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByLabelText("Search applications")).toBeVisible();
    expect(screen.getByText(/Some companies could not be reached: Stripe\./)).toBeVisible();
  });

  it("shows the fetched date of the list it displays, however old the list is", () => {
    const fetchedAt = new Date("2026-09-20T18:30:00.000Z");
    mockUseMBAJobs.mockReturnValue(buildHookValue({ lastFetchedAt: fetchedAt }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const shown = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: DISPLAY_TIME_ZONE,
      timeZoneName: "short",
    }).format(fetchedAt);
    expect(screen.getByText(`Updated ${shown}`)).toBeVisible();
  });

  it("groups tracked companies by category and keeps job-card chips wrappable", () => {
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(
      screen.getByText(/Manual-only targets stay separate in Manual checks below\./i)
    ).toBeVisible();
    const trackedCompaniesToggle = screen.getByRole("button", {
      name: /Tracked company feeds/i,
    });
    expect(trackedCompaniesToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Stripe" })).not.toBeInTheDocument();

    fireEvent.click(trackedCompaniesToggle);

    expect(trackedCompaniesToggle).toHaveAttribute("aria-expanded", "true");

    const fintechGroup = screen.getByTestId("tracked-companies-fintech");
    const startupGroup = screen.getByTestId("tracked-companies-startup");
    const chipRail = screen.getByTestId("job-card-stripe-1-chips");
    const fintechTracked = MBA_COMPANIES.filter(
      (company) => company.category === "fintech" && company.atsType !== "manual"
    ).length;
    const startupTracked = MBA_COMPANIES.filter(
      (company) => company.category === "startup" && company.atsType !== "manual"
    ).length;
    const startupToggle = within(startupGroup).getByRole("button", { name: /Startup/i });
    const stripeButton = within(fintechGroup).getByRole("button", { name: "Stripe" });
    const stripeDot = stripeButton.querySelector("span");

    expect(stripeButton).toBeVisible();
    expect(within(startupGroup).getByRole("button", { name: "OpenAI" })).toBeVisible();
    // Big Tech polls only the boards Pinterest and Roblox publish. The rest,
    // Atlassian included since its Lever board closed, stay manual checks.
    const bigTechTracked = MBA_COMPANIES.filter(
      (company) => company.category === "big-tech" && company.atsType !== "manual"
    ).length;
    const bigTechGroup = screen.getByTestId("tracked-companies-big-tech");
    expect(within(bigTechGroup).getByText(`${bigTechTracked} / ${bigTechTracked} watched`)).toBeVisible();
    expect(screen.getByRole("link", { name: "Career page for Atlassian" })).toBeVisible();
    expect(within(fintechGroup).getByText(`${fintechTracked} / ${fintechTracked} watched`)).toBeVisible();
    expect(within(startupGroup).getByText(`${startupTracked} / ${startupTracked} watched`)).toBeVisible();
    expect(startupToggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(startupToggle);
    expect(startupToggle).toHaveAttribute("aria-expanded", "false");
    expect(
      within(startupGroup).queryByRole("button", { name: "OpenAI" })
    ).not.toBeInTheDocument();
    // The field tint and the hover come from .mba-toggle in mba-jobs.css.
    expect(stripeButton).toHaveClass("mba-toggle");
    expect(stripeDot).not.toBeNull();
    // jsdom drops color-mix() values, so the active dot's category colour can't be
    // read back from its style. Check the colour it is given and that the active dot
    // does not fall back to the inactive rule colour.
    expect(MBA_COMPANIES.find((company) => company.id === "stripe")?.color).toBe(
      "color-mix(in srgb, var(--c97-positive) 62%, var(--c97-ink) 38%)"
    );
    expect(stripeDot).not.toHaveStyle("background: var(--c97-rule)");
    expect(chipRail).toHaveClass("flex-wrap");
    expect(chipRail).not.toHaveClass("shrink-0");
  });

  it("hydrates search state from the URL and ranks best matches first", () => {
    currentSearchParams = new URLSearchParams("q=product%20finance&sort=relevance");

    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({
          id: "combo",
          title: "Product Finance Manager",
          postedAt: "2026-04-12T10:00:00.000Z",
          roleType: "full-time",
          roleFamilies: ["product", "finance"],
          snippet: "Own product strategy and finance planning.",
        }),
        buildJob({
          id: "product",
          title: "Product Marketing Manager",
          companyId: "openai",
          companyName: "OpenAI",
          category: "startup",
          postedAt: "2026-04-14T10:00:00.000Z",
          roleType: "full-time",
          roleFamilies: ["product-marketing"],
          snippet: "Drive product positioning and GTM.",
        }),
        buildJob({
          id: "finance",
          title: "Strategic Finance Associate",
          companyId: "brex",
          companyName: "Brex",
          postedAt: "2026-04-15T10:00:00.000Z",
          roleType: "full-time",
          roleFamilies: ["strategy", "finance"],
          snippet: "Lead finance planning and strategy work.",
        }),
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByLabelText("Search roles")).toHaveValue("product finance");
    const liveJobsGrid = screen.getByTestId("live-jobs-grid");

    expect(within(liveJobsGrid).getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual([
      "Product Finance Manager",
      "Strategic Finance Associate",
      "Product Marketing Manager",
    ]);

    fireEvent.change(screen.getByLabelText("Search roles"), {
      target: { value: "pmm" },
    });

    // Typing replaces the entry, so Back does not step through each letter.
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/mba-internship-notifications?q=pmm",
      { scroll: false }
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("keeps typed search text when an earlier URL update lands, and follows the URL on a back step", () => {
    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const search = screen.getByLabelText("Search roles");

    fireEvent.change(search, { target: { value: "pr" } });
    fireEvent.change(search, { target: { value: "product " } });

    // The update for "pr" lands after the visitor has typed on.
    currentSearchParams = new URLSearchParams("q=pr");
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(search).toHaveValue("product ");

    // The latest update lands with the trimmed query, and the trailing space stays.
    currentSearchParams = new URLSearchParams("q=product");
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(search).toHaveValue("product ");

    fireEvent(window, new PopStateEvent("popstate"));
    currentSearchParams = new URLSearchParams("q=pr");
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(search).toHaveValue("pr");
  });

  it("hydrates location from the URL and filters jobs independently from keyword search", () => {
    currentSearchParams = new URLSearchParams("q=finance&location=remote");

    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({
          id: "remote-finance",
          title: "Remote Finance Manager",
          location: "Remote US",
          roleType: "full-time",
          roleFamilies: ["finance"],
          snippet: "Remote finance role.",
        }),
        buildJob({
          id: "new-york-finance",
          title: "New York Finance Manager",
          location: "New York, NY",
          roleType: "full-time",
          roleFamilies: ["finance"],
          snippet: "NY finance role.",
        }),
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByLabelText("Search roles")).toHaveValue("finance");
    expect(screen.getByLabelText("Filter by location")).toHaveValue("remote");
    expect(screen.getByRole("button", { name: "Remote · 1", pressed: true })).toBeVisible();
    expect(screen.getByRole("button", { name: "New York · 1", pressed: false })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Remote Finance Manager" })).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "New York Finance Manager" })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New York · 1" }));

    expect(mockPush).toHaveBeenLastCalledWith(
      "/mba-internship-notifications?q=finance&location=New+York",
      { scroll: false }
    );
  });

  it("lists every role a location pill counts, whichever name the posting used for the place", () => {
    currentSearchParams = new URLSearchParams("location=New+York");

    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({ id: "ny-long", title: "Strategy Manager", location: "New York, NY" }),
        buildJob({ id: "ny-short", title: "Growth Manager", location: "NYC, SF" }),
        buildJob({ id: "austin", title: "Operations Manager", location: "Austin, TX" }),
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByRole("button", { name: "New York · 2", pressed: true })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Strategy Manager" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Growth Manager" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Operations Manager" })).not.toBeInTheDocument();
    expect(screen.getByText("2 matching roles")).toBeVisible();
  });

  it("prints a single match, source role, and import in the singular", async () => {
    mockUseMBAJobs.mockReturnValue(buildHookValue({
      sourceStatuses: [
        { companyId: "stripe", companyName: "Stripe", atsType: "greenhouse", status: "ok", jobCount: 1 },
      ],
    }));
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      importApplications: jest.fn(() => ({ imported: 1, total: 1 })),
    }));

    const { unmount } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("1 matching role")).toBeVisible();
    expect(screen.getByText("1 role before location filtering")).toBeVisible();
    expect(screen.getByText("Stripe · 1 role")).toBeInTheDocument();
    unmount();

    currentSearchParams = new URLSearchParams("view=applications");
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    fireEvent.change(screen.getByLabelText("Import applications JSON"), {
      target: { files: [{ text: async () => "{}" }] },
    });

    expect(await screen.findByText("Imported 1 application. 1 total now.")).toBeVisible();
  });

  it("sorts a role with no readable date last under oldest first", () => {
    currentSearchParams = new URLSearchParams("sort=oldest");

    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({ id: "undated", title: "Undated Role", postedAt: "" }),
        buildJob({ id: "newer", title: "Newer Role", postedAt: "2026-04-14T10:00:00.000Z" }),
        buildJob({ id: "older", title: "Older Role", postedAt: "2026-04-01T10:00:00.000Z" }),
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const liveJobsGrid = screen.getByTestId("live-jobs-grid");
    expect(within(liveJobsGrid).getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual([
      "Older Role",
      "Newer Role",
      "Undated Role",
    ]);
  });

  it("filters by career type and role family, hides unclear roles, and clears filters", () => {
    currentSearchParams = new URLSearchParams("q=finance&roleType=full-time&roleFamily=finance");

    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({
          id: "finance-full-time",
          title: "Strategic Finance Associate",
          roleType: "full-time",
          roleFamilies: ["strategy", "finance"],
          snippet: "Corporate finance role.",
        }),
        buildJob({
          id: "finance-intern",
          title: "Finance Intern",
          roleType: "internship",
          roleFamilies: ["finance"],
          snippet: "Summer finance role.",
        }),
        buildJob({
          id: "unclear",
          title: "MBA Leadership Program",
          roleType: "unclear",
          roleFamilies: [],
          snippet: "MBA rotational program.",
        }),
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByRole("heading", { name: "Strategic Finance Associate" })).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Finance Intern" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "MBA Leadership Program" })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    // Clearing lands on the full-time default, so the intern and unclear roles stay hidden.
    expect(screen.getByRole("heading", { name: "Strategic Finance Associate" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Finance Intern" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "MBA Leadership Program" })
    ).not.toBeInTheDocument();
    expect(mockPush).toHaveBeenLastCalledWith("/mba-internship-notifications", {
      scroll: false,
    });

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(mockPush).toHaveBeenLastCalledWith(
      "/mba-internship-notifications?roleType=all",
      { scroll: false }
    );
    expect(screen.getByRole("heading", { name: "Finance Intern" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "MBA Leadership Program" })).toBeVisible();
  });

  it("paginates the live grid and resets to the first page when a filter changes", () => {
    const jobs = Array.from({ length: 75 }, (_, i) =>
      buildJob({
        id: `job-${i}`,
        title: `Role ${i}`,
        postedAt: `2026-04-${String((i % 27) + 1).padStart(2, "0")}T10:00:00.000Z`,
      })
    );
    mockUseMBAJobs.mockReturnValue(buildHookValue({ jobs }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const liveJobsGrid = screen.getByTestId("live-jobs-grid");
    expect(within(liveJobsGrid).getAllByRole("heading", { level: 3 })).toHaveLength(12);
    expect(screen.getByRole("button", { name: "Show more (12 of 75 shown)" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Show more/ }));
    expect(within(liveJobsGrid).getAllByRole("heading", { level: 3 })).toHaveLength(24);
    expect(screen.getByRole("button", { name: "Show more (24 of 75 shown)" })).toBeVisible();

    // A filter change (not a data refresh) starts back at the first page.
    fireEvent.change(screen.getByLabelText("Sort"), { target: { value: "oldest" } });
    expect(within(liveJobsGrid).getAllByRole("heading", { level: 3 })).toHaveLength(12);
    expect(screen.getByRole("button", { name: "Show more (12 of 75 shown)" })).toBeVisible();
  });

  it("prints the server's feed size, with a separator, until the browser fetch lands", () => {
    mockUseMBAJobs.mockReturnValue(buildHookValue({ jobs: [buildJob()], hasFetched: false }));

    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} initialJobCount={1870} />);

    expect(screen.getByText("1,870")).toBeVisible();
    // Counts taken from the first page would be counts of the slice.
    expect(screen.queryByText(/matching role/)).not.toBeInTheDocument();
    expect(screen.queryByText(/new since last visit/)).not.toBeInTheDocument();
    expect(screen.queryByText(/before location filtering/)).not.toBeInTheDocument();
    const places = screen.getByRole("group", { name: "Suggested locations" });
    expect(within(places).getByRole("button", { name: "San Francisco" })).toBeVisible();
    expect(screen.getByText("Still loading the full list, so no counts yet")).toBeVisible();

    mockUseMBAJobs.mockReturnValue(buildHookValue({ jobs: [buildJob()] }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} initialJobCount={1870} />);
    expect(within(places).getByRole("button", { name: "San Francisco · 1" })).toBeVisible();
    expect(screen.getByText("1 role before location filtering")).toBeVisible();
  });

  it("pages a status column six cards at a time, one column per button", async () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const applications = (["saved", "applied"] as const).flatMap((status) =>
      Array.from({ length: 7 }, (_, i) =>
        buildApplication({
          id: `${status}-${i}`,
          jobId: `${status}-job-${i}`,
          status,
          jobSnapshot: { ...buildApplication().jobSnapshot, id: `${status}-job-${i}`, title: `${status} role ${i}` },
        })
      )
    );
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({ applications, activeApplications: applications })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getAllByRole("heading", { level: 3, name: /saved role/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Show more (6 of 7 saved)" }));
    expect(screen.getAllByRole("heading", { level: 3, name: /saved role/ })).toHaveLength(7);
    // The applied column stays on its first page with its own button.
    expect(screen.getAllByRole("heading", { level: 3, name: /applied role/ })).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Show more (6 of 7 applied)" })).toBeVisible();
    // The saved column's button is gone, so the card it added has the focus.
    await waitFor(() => expect(screen.getByRole("heading", { name: "saved role 6" })).toHaveFocus());
  });

  it("pages the candidates list twelve at a time, and hands focus on as cards come and go", async () => {
    currentSearchParams = new URLSearchParams("view=candidates");
    const candidates = Array.from({ length: 13 }, (_, i) =>
      buildCandidate({
        id: `cand-${i}`,
        job: { ...buildCandidate().job, id: `job-${i}`, title: `Candidate role ${i}` },
      })
    );
    mockUseMBAJobCandidates.mockReturnValue(buildCandidatesHookValue({ enabled: true, candidates }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const grid = screen.getByTestId("candidates-grid");
    expect(within(grid).getAllByRole("heading", { level: 3 })).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: "Show more (12 of 13 shown)" }));
    const titles = within(grid).getAllByRole("heading", { level: 3 });
    expect(titles).toHaveLength(13);
    await waitFor(() => expect(titles[12]).toHaveFocus());

    // A decision takes its card off the list.
    fireEvent.click(screen.getAllByRole("button", { name: "Dismiss" })[0]);
    expect(titles[1]).toHaveFocus();
    fireEvent.click(screen.getAllByRole("button", { name: "Save to pipeline" })[12]);
    expect(titles[11]).toHaveFocus();
  });

  it("hands focus on when All off, All on, Clear filters, or the last Show more goes", async () => {
    currentSearchParams = new URLSearchParams("sort=newest");
    const setAllCompanies = jest.fn();
    const jobs = Array.from({ length: 14 }, (_, i) => buildJob({ id: `job-${i}`, title: `Role ${i}` }));
    mockUseMBAJobs.mockReturnValue(buildHookValue({ jobs, setAllCompanies }));
    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    fireEvent.click(screen.getByRole("button", { name: "Show more (12 of 14 shown)" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Role 12" })).toHaveFocus());

    // A tap on an iPhone gives the button no focus, and focus on Sort would open its picker.
    const sort = screen.getByLabelText("Sort");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(sort).not.toHaveFocus();
    fireEvent.change(sort, { target: { value: "newest" } });
    const clear = screen.getByRole("button", { name: "Clear filters" });
    clear.focus();
    fireEvent.click(clear);
    expect(clear).not.toBeInTheDocument();
    expect(sort).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: /^Tracked company feeds/ }));
    const allOn = screen.getByRole("button", { name: "All on" });
    const allOff = screen.getByRole("button", { name: "All off" });
    fireEvent.click(allOn);
    expect(setAllCompanies).not.toHaveBeenCalled();
    allOff.focus();
    fireEvent.click(allOff);
    expect(setAllCompanies).toHaveBeenCalledWith(false);
    mockUseMBAJobs.mockReturnValue(buildHookValue({ jobs, setAllCompanies, watchedCompanyIds: new Set() }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(allOff).toHaveFocus();
    expect(allOff).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(allOff);
    expect(setAllCompanies).toHaveBeenCalledTimes(1);
  });

  it("keeps each status element in the page before its words arrive", async () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const application = buildApplication({
      interviewRounds: [{ label: "First call", date: dayKeyOffset(1), outcome: "scheduled", notes: "" }],
      materialsDir: "demo/role",
    });
    const applicationsValue = buildApplicationsHookValue({ applications: [application] });
    mockUseMBAApplications.mockReturnValue(applicationsValue);
    mockUseMBAJobCandidates.mockReturnValue(buildCandidatesHookValue({ enabled: true }));
    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const before = screen.getAllByRole("status");
    const says = (words: RegExp) =>
      waitFor(() => expect(before.filter((element) => words.test(element.textContent ?? ""))).toHaveLength(1));

    const copy = screen.getByRole("button", { name: "Copy preparation path" });
    fireEvent.click(copy);
    await says(/^Copied demo\/role\/prep\.md$/);
    // The same words again are a change too, by a space nobody sees.
    fireEvent.click(copy);
    await says(/^Copied demo\/role\/prep\.md\xa0$/);

    fireEvent.change(screen.getByLabelText("Import applications JSON"), {
      target: { files: [{ text: async () => "{}" }] },
    });
    await says(/^No valid applications were found/);

    currentSearchParams = new URLSearchParams("view=candidates");
    mockUseMBAJobs.mockReturnValue(
      buildHookValue({ fetchErrors: [{ companyId: "stripe", companyName: "Stripe", message: "timeout" }] })
    );
    mockUseMBAJobCandidates.mockReturnValue(buildCandidatesHookValue({ enabled: true, error: "HTTP 500" }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    await says(/^Partial results\./);
    await says(/^Not saved\./);
  });

  it("renders outbound search shortcuts and toggles external leads through URL state", () => {
    currentSearchParams = new URLSearchParams("q=strategy&location=remote");

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("Search elsewhere")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Search LinkedIn for the current role filters" })
    ).toHaveAttribute(
      "href",
      expect.stringContaining("https://www.linkedin.com/jobs/search/")
    );
    expect(
      screen.getByRole("link", { name: "Search Google for the current role filters" })
    ).toHaveAttribute("href", expect.stringContaining("strategy"));

    fireEvent.click(screen.getByRole("button", { name: "Direct + external leads" }));

    expect(mockPush).toHaveBeenLastCalledWith(
      "/mba-internship-notifications?external=on&q=strategy&location=remote",
      { scroll: false }
    );
  });

  it("tracks live jobs and marks them applied without opening the apply link", () => {
    const trackJob = jest.fn();
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      trackJob,
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    fireEvent.click(screen.getByRole("button", { name: "Track MBA Product Intern at Stripe" }));
    expect(trackJob).toHaveBeenCalledWith(expect.objectContaining({ id: "stripe-1" }), "saved");

    fireEvent.click(screen.getByRole("button", { name: "Mark applied, MBA Product Intern at Stripe" }));
    expect(trackJob).toHaveBeenCalledWith(expect.objectContaining({ id: "stripe-1" }), "applied");
  });

  it("marks a role seen on a mouse's hover or keyboard focus, and only on the click of a tap", () => {
    const markJobSeen = jest.fn();
    mockUseMBAJobs.mockReturnValue(buildHookValue({ markJobSeen }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const track = screen.getByRole("button", { name: "Track MBA Product Intern at Stripe" });
    // The test DOM has no PointerEvent, so the type is set by hand.
    const enterWith = (pointerType: string) =>
      fireEvent(track, Object.assign(createEvent.pointerOver(track), { pointerType }));

    enterWith("touch");
    fireEvent.mouseEnter(track);
    // The focus a press gives, which :focus-visible does not match.
    fireEvent.focusIn(track);
    expect(markJobSeen).not.toHaveBeenCalled();
    fireEvent.click(track);
    expect(markJobSeen).toHaveBeenCalledWith("stripe-1");

    markJobSeen.mockClear();
    enterWith("mouse");
    expect(markJobSeen).toHaveBeenCalledTimes(1);
    track.focus();
    expect(markJobSeen).toHaveBeenCalledTimes(2);
  });

  it("shows tracked application state on feed cards", () => {
    const application = buildApplication({ status: "applied" });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      applications: [application],
      activeApplications: [application],
      getApplicationForJob: jest.fn(() => application),
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("Applied")).toBeVisible();
    expect(screen.getByRole("button", { name: "Tracked MBA Product Intern at Stripe" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Edit MBA Product Intern at Stripe" })).toBeVisible();
  });

  it("calls nothing tracked or saved on a card the browser refused to save, and says so", () => {
    const saved = buildApplication({ id: "app-kept", jobId: "kept" });
    const refused = buildApplication({ id: "app-refused", jobId: "refused" });
    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({ id: "kept", title: "Kept role" }),
        buildJob({ id: "refused", title: "Refused role" }),
      ],
    }));
    const hookValue = (overrides = {}) => buildApplicationsHookValue({
      applications: [saved, refused],
      getApplicationForJob: jest.fn((job: MBAJob) => (job.id === "kept" ? saved : refused)),
      ...overrides,
    });
    mockUseMBAApplications.mockReturnValue(hookValue());
    const { container, rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    // The notice is in the page before its words are, so it is read out when they arrive.
    const notice = container.querySelector(".mba-page > .c97-status")!;
    expect(notice).toHaveAttribute("role", "status");
    expect(notice).toBeEmptyDOMElement();
    expect(screen.getByRole("button", { name: "Tracked Refused role at Stripe" })).toBeVisible();

    mockUseMBAApplications.mockReturnValue(
      hookValue({ unsavedIds: new Set(["app-refused"]), storageStatus: "memory-only" })
    );
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(notice).toHaveTextContent("Changes will last only while this page stays open.");
    expect(screen.getByRole("button", { name: "Kept until reload Refused role at Stripe" })).toBeVisible();
    const chips = within(screen.getByTestId("job-card-refused-chips"));
    expect(chips.getByText("Not saved")).toBeVisible();
    expect(chips.queryByText("Saved")).not.toBeInTheDocument();
    // An application the browser saved before it filled up is still tracked.
    expect(screen.getByRole("button", { name: "Tracked Kept role at Stripe" })).toBeVisible();
    expect(within(screen.getByTestId("job-card-kept-chips")).getByText("Saved")).toBeVisible();

    currentSearchParams = new URLSearchParams("view=applications");
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(screen.getAllByText("Not saved")).toHaveLength(1);
    expect(notice).toHaveTextContent("Browser storage is unavailable.");
  });

  it("says a search is still loading, or only partly loaded, until the full list is here", () => {
    currentSearchParams = new URLSearchParams("q=Figma");
    mockUseMBAJobs.mockReturnValue(buildHookValue({ hasFetched: false }));

    const markup = renderToStaticMarkup(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(markup).toContain("Still loading the full list");
    expect(markup).toContain("the rest of the list is still loading");
    expect(markup).not.toContain("No roles found right now.");

    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const line = screen.getByText("Still loading the full list");
    expect(line).toHaveAttribute("role", "status");
    expect(screen.getByText("No match yet.")).toBeVisible();
    expect(screen.queryByText(/before location filtering/)).not.toBeInTheDocument();

    mockUseMBAJobs.mockReturnValue(buildHookValue({ hasFetched: false, error: "HTTP 503" }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(line).toHaveTextContent("Only part of the list loaded");
    expect(screen.getByText("No match in the roles that loaded.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();

    mockUseMBAJobs.mockReturnValue(buildHookValue({ hasFetched: false, error: "HTTP 503", jobs: [] }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(line).toBeEmptyDOMElement();

    mockUseMBAJobs.mockReturnValue(buildHookValue());
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(line).toHaveTextContent("0 matching roles");
    expect(screen.getByText("No roles found right now.")).toBeVisible();
  });

  it("keeps focus through Refresh, Try again, and Mark all seen, and says each state in one element", () => {
    const refresh = jest.fn();
    mockUseMBAJobs.mockReturnValue(buildHookValue({ refresh }));
    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const status = screen.getByText(/^Updated /);
    expect(status).toHaveAttribute("role", "status");

    const markAll = screen.getByRole("button", { name: "Mark all seen" });
    markAll.focus();
    fireEvent.click(markAll);
    const button = screen.getByRole("button", { name: "Refresh" });
    expect(button).toHaveFocus();

    fireEvent.click(button);
    expect(refresh).toHaveBeenCalledTimes(1);
    mockUseMBAJobs.mockReturnValue(buildHookValue({ refresh, isLoading: true }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(status).toHaveTextContent("Loading…");
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    expect(refresh).toHaveBeenCalledTimes(1);

    mockUseMBAJobs.mockReturnValue(buildHookValue({ refresh, error: "HTTP 503" }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(status).toHaveTextContent(/^Could not refresh\./);
    expect(button).not.toHaveAttribute("aria-disabled");

    // Try again leaves with its box while the list loads, so the list's heading takes the focus.
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("heading", { name: "Live roles" })).toHaveFocus();
  });

  it("passes external lead mode to the hook and labels external roles", () => {
    currentSearchParams = new URLSearchParams("external=on");
    mockUseMBAJobs.mockReturnValue(buildHookValue({
      jobs: [
        buildJob({
          id: "adzuna-1",
          companyId: "external-adzuna-1",
          companyName: "External Fintech",
          title: "Strategic Finance Associate",
          location: "Remote",
          department: "Finance Jobs",
          applyUrl: "https://adzuna.example.com/jobs/1",
          atsType: "external-api",
          category: "startup",
          roleType: "full-time",
          roleFamilies: ["finance"],
          sourceName: "Adzuna",
          sourceUrl: "https://adzuna.example.com/jobs/1",
        }),
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(mockUseMBAJobs).toHaveBeenCalledWith({ externalLeads: true });
    expect(screen.getByRole("heading", { name: "Strategic Finance Associate" })).toBeVisible();
    expect(screen.getByText("Adzuna lead")).toBeVisible();
    expect(screen.getByText(/Found through Adzuna/)).toBeVisible();
  });

  it("renders source health when the API reports feed statuses", () => {
    mockUseMBAJobs.mockReturnValue(buildHookValue({
      sourceStatuses: [
        {
          companyId: "stripe",
          companyName: "Stripe",
          atsType: "greenhouse",
          status: "ok",
          jobCount: 1,
        },
        {
          companyId: "external-adzuna",
          companyName: "Adzuna leads",
          atsType: "external-api",
          status: "external-disabled",
          jobCount: 0,
          message: "External leads are off on this site.",
        },
        {
          companyId: "microsoft",
          companyName: "Microsoft",
          atsType: "manual",
          status: "skipped",
          jobCount: 0,
          message: "Manual-only company; use the career page fallback.",
        },
      ],
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const heading = screen.getByRole("heading", { name: "Source health" });
    expect(heading).toBeVisible();
    expect(screen.getByText("1 healthy")).toBeVisible();
    expect(screen.getByText("1 external disabled")).toBeVisible();

    // The counts stay in view. The tag for each source opens on request.
    const stripe = screen.getByText("Stripe · 1 role");
    expect(stripe).not.toBeVisible();
    fireEvent.click(screen.getByText("Show all 3 sources"));
    expect(stripe).toBeVisible();
    expect(screen.getByText(/Adzuna leads · external-disabled/)).toBeVisible();
    // A source's reason is printed text, since a tooltip is mouse only.
    expect(
      screen.getByText("Adzuna leads: External leads are off on this site.")
    ).toBeVisible();

    // Source health prints after the roles, with a link to it beside them.
    const roles = screen.getByRole("heading", { name: "Live roles" });
    expect(roles.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("link", { name: "Source health" })).toHaveAttribute(
      "href",
      "#mba-source-health-heading"
    );
  });

  it("puts the search and the roles ahead of the company toggles and the outside boards", () => {
    mockUseMBAJobs.mockReturnValue(buildHookValue({ jobs: [buildJob()] }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const order = [
      screen.getByRole("group", { name: "Job tracker view" }),
      screen.getByRole("textbox", { name: "Search roles" }),
      screen.getByTestId("live-jobs-grid"),
      screen.getByRole("heading", { name: "Tracked feeds" }),
      screen.getByRole("heading", { name: "Search elsewhere" }),
    ];
    order.slice(1).forEach((element, index) => {
      expect(order[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  it("opens the location, role, company, and source filters on request on a phone", () => {
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const toggle = screen.getByRole("button", { name: /location, role, company, and source filters/ });
    const filters = document.getElementById("mba-role-refinements")!;
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "mba-role-refinements");
    // Hidden below 768px only, so a wider window always prints them.
    expect(filters).toHaveClass("hidden", "md:flex");
    expect(within(filters).getByRole("group", { name: "Filter by role family" })).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(filters).not.toHaveClass("hidden");
  });

  it("keeps the funnel out of the feed and prints it over the pipeline once a role is tracked", () => {
    const { unmount } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    // The feed's title bar carries the live count, and no placeholder funnel stands above the search.
    expect(screen.getByText("Live roles tracked")).toBeVisible();
    expect(screen.queryByText("Pipeline funnel")).not.toBeInTheDocument();
    expect(screen.queryByText("Response rate")).not.toBeInTheDocument();
    unmount();

    currentSearchParams = new URLSearchParams("view=applications");
    const applications = [buildApplication({ id: "a1", jobId: "j1", status: "applied" })];
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({ applications, activeApplications: applications })
    );
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("Pipeline funnel")).toBeVisible();
    expect(screen.getByText("Response rate")).toBeVisible();
  });

  it("deep-links into the application pipeline and updates application status", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const updateStatus = jest.fn();
    const application = buildApplication({
      status: "interviewing",
      notes: "Follow up with recruiter.",
      followUpDate: "2026-04-15",
    });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      applications: [application],
      activeApplications: [application],
      updateStatus,
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByLabelText("Search applications")).toBeVisible();
    expect(screen.getByRole("heading", { name: "MBA Product Intern" })).toBeVisible();

    fireEvent.change(
      screen.getByLabelText("Application status for MBA Product Intern"),
      { target: { value: "offer" } }
    );

    expect(updateStatus).toHaveBeenCalledWith("app-1", "offer");
  });

  it("shows the next scheduled interview with access to its preparation path", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const interviewDay = dayKeyOffset(1);
    const application = buildApplication({
      interviewRounds: [{ label: "Hiring manager", date: interviewDay, outcome: "scheduled", notes: "Discuss product scope" }],
      materialsDir: "private/job-search/roles/stripe-pm",
    });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ applications: [application] }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const agenda = screen.getByRole("list", { name: "Upcoming interviews" });
    expect(within(agenda).getByText(/Hiring manager/)).toBeVisible();
    // The agenda prints the date the way the pipeline card does, as "Nov 5".
    const printedDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
      new Date(`${interviewDay}T00:00:00`)
    );
    expect(within(agenda).getByText(printedDay)).toHaveAttribute("datetime", interviewDay);
    expect(within(agenda).getByText("Discuss product scope")).toBeVisible();
    expect(within(agenda).getByRole("button", { name: "Copy preparation path" })).toBeVisible();
  });

  it("shows recorded stage durations without assigning durations to imported observations", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const application = buildApplication({
      statusHistory: [
        { status: "saved", at: "2026-10-01T12:00:00Z", kind: "observed" },
        { status: "applied", at: "2026-10-02T12:00:00Z", kind: "changed" },
        { status: "interviewing", at: "2026-10-05T12:00:00Z", kind: "changed" },
      ],
    });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ applications: [application] }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const history = screen.getByRole("list", { name: "Application status history", hidden: true });
    expect(within(history).getByText(/Applied.*3 days/)).toBeInTheDocument();
    expect(within(history).getByText(/Observed Saved/)).not.toHaveTextContent(/days/);
  });

  it("searches posting facts, application channels, and fit notes in the pipeline", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const application = buildApplication({
      facts: [{ label: "Work arrangement", value: "Hybrid, three days" }],
      appliedVia: "Alumni referral",
      fit: { score: 88, rationale: "Payments experience", scoredAt: "2026-10-07T12:00:00.000Z" },
    });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      applications: [application], activeApplications: [application],
    }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    for (const query of ["HYBRID", "alumni", "payments"]) {
      fireEvent.change(screen.getByLabelText("Search applications"), { target: { value: query } });
      expect(screen.getByRole("heading", { name: application.jobSnapshot.title })).toBeVisible();
    }
    fireEvent.change(screen.getByLabelText("Search applications"), { target: { value: "unmatched" } });
    expect(screen.queryByRole("heading", { name: application.jobSnapshot.title })).not.toBeInTheDocument();
  });

  it("asks for a second click before deleting a tracked application", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const removeApplication = jest.fn();
    const application = buildApplication({ status: "interviewing" });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      applications: [application],
      activeApplications: [application],
      removeApplication,
    }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete MBA Product Intern" }));
    expect(removeApplication).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.getByRole("button", { name: "Delete MBA Product Intern" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Delete MBA Product Intern" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete MBA Product Intern" }));
    expect(removeApplication).toHaveBeenCalledWith("app-1");
  });

  it("keeps focus on the board after Keep it and after an archive", async () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const first = buildApplication({ id: "app-1", jobId: "j1", status: "saved" });
    const second = buildApplication({
      id: "app-2",
      jobId: "j2",
      status: "saved",
      jobSnapshot: { ...first.jobSnapshot, id: "j2", title: "Strategy Associate" },
    });
    const third = buildApplication({
      id: "app-3",
      jobId: "j3",
      status: "applied",
      jobSnapshot: { ...first.jobSnapshot, id: "j3", title: "Growth Lead" },
    });
    let applications = [first, second, third];
    const archiveApplication = jest.fn((id: string) => {
      applications = applications.filter((application) => application.id !== id);
    });
    const hookValue = () =>
      buildApplicationsHookValue({ applications, activeApplications: applications, archiveApplication });
    mockUseMBAApplications.mockImplementation(hookValue);

    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    // Backing out of a delete hands focus back to Delete instead of the page.
    fireEvent.click(screen.getByRole("button", { name: "Delete MBA Product Intern" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.getByRole("button", { name: "Delete MBA Product Intern" })).toHaveFocus();

    // An archived card leaves the column, and focus moves to the next card in it.
    fireEvent.click(screen.getByRole("button", { name: "Archive MBA Product Intern" }));
    expect(archiveApplication).toHaveBeenCalledWith("app-1");
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    await waitFor(() =>
      expect(screen.getByLabelText("Application status for Strategy Associate")).toHaveFocus()
    );

    // The last card in a column hands focus to the board itself.
    fireEvent.click(screen.getByRole("button", { name: "Archive Strategy Associate" }));
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    await waitFor(() => expect(screen.getByRole("region", { name: "Pipeline columns" })).toHaveFocus());
  });

  it("follows a card to its new column, and never leaves focus on a card that is gone", async () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const card = (id: string, title: string) =>
      buildApplication({ id, jobId: id, jobSnapshot: { ...buildApplication().jobSnapshot, id, title } });
    let applications = [card("a", "Role A"), card("b", "Role B")];
    mockUseMBAApplications.mockImplementation(() =>
      buildApplicationsHookValue({
        applications,
        updateStatus: (id, status) => {
          applications = applications.map((item) => (item.id === id ? { ...item, status } : item));
        },
        updateApplication: (id, updates) => {
          applications = applications.map((item) =>
            item.id === id ? { ...item, status: updates.status ?? item.status } : item
          );
          return true;
        },
        removeApplication: (id) => {
          applications = applications.filter((item) => item.id !== id);
        },
      })
    );
    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const redraw = () => rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const statusOf = (title: string) => screen.getByLabelText(`Application status for ${title}`);

    const select = statusOf("Role A");
    select.focus();
    fireEvent.change(select, { target: { value: "applied" } });
    redraw();
    expect(select).not.toBeInTheDocument();
    await waitFor(() => expect(statusOf("Role A")).toHaveFocus());

    // The dialog moves the card too, and the Edit button that opened it goes with the old place.
    const editButton = screen.getByRole("button", { name: "Edit Role A" });
    editButton.focus();
    fireEvent.click(editButton);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByDisplayValue("Applied"), { target: { value: "offer" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save application" }));
    redraw();
    await waitFor(() => expect(statusOf("Role A")).toHaveFocus());
    expect(statusOf("Role A")).toHaveValue("offer");

    // The board goes with its last card, and the part of the page that held it takes the focus.
    for (const title of ["Role A", "Role B"]) {
      fireEvent.click(screen.getByRole("button", { name: `Delete ${title}` }));
      expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
      fireEvent.click(screen.getByRole("button", { name: `Confirm delete ${title}` }));
      redraw();
      await waitFor(() => expect(document.body).not.toHaveFocus());
    }
    expect(screen.getByText("No applications tracked yet.").closest("div")).toHaveFocus();
  });

  it("says what each pipeline action did, and does it once for a double click", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const updateApplication = jest.fn();
    const updateStatus = jest.fn();
    const archiveApplication = jest.fn();
    const card = (id: string, companyName: string, rest: Partial<MBATrackedApplication> = {}) =>
      buildApplication({
        id,
        jobId: id,
        jobSnapshot: { ...buildApplication().jobSnapshot, id, companyName, title: `${companyName} role` },
        ...rest,
      });
    const applications = [
      card("a", "Stripe"),
      card("b", "Brex", { status: "applied", followUpDate: dayKeyOffset(-1) }),
      card("c", "Plaid", { deadline: dayKeyOffset(2) }),
    ];
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({ applications, updateApplication, updateStatus, archiveApplication })
    );
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const statuses = screen.getAllByRole("status");
    const press = (name: string, detail?: number) => fireEvent.click(screen.getByRole("button", { name }), { detail });
    const says = (words: string) => expect(statuses.filter(({ textContent }) => textContent === words)).toHaveLength(1);

    // Each of these takes its own row or card away, so a second press would land on the next one's.
    for (const name of ["Mark done", "Mark applied", "Archive Stripe role"]) press(name, 2);
    for (const action of [updateApplication, updateStatus, archiveApplication]) expect(action).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Application status for Stripe role"), { target: { value: "interviewing" } });
    says("Moved Stripe to Interviewing.");
    press("Archive Stripe role");
    says("Archived the Stripe application.");
    press("Mark done");
    says("Marked the Brex follow-up done.");
    press("Mark applied");
    says("Moved Plaid to Applied.");
    press("Delete Stripe role");
    press("Confirm delete Stripe role");
    says("Deleted the Stripe application.");
  });

  it("keeps an edit to an application another tab deleted or changed", async () => {
    currentSearchParams = new URLSearchParams("view=applications");
    mockUseMBAApplications.mockImplementation(jest.requireActual("@/hooks/useMBAApplications").useMBAApplications);
    const saved = () => JSON.parse(localStorage.getItem(MBA_APPLICATIONS_STORAGE_KEY)!);
    const otherTabSaves = (newValue: string) => {
      localStorage.setItem(MBA_APPLICATIONS_STORAGE_KEY, newValue);
      window.dispatchEvent(new StorageEvent("storage", { key: MBA_APPLICATIONS_STORAGE_KEY, newValue }));
    };
    try {
      localStorage.setItem(MBA_APPLICATIONS_STORAGE_KEY, JSON.stringify([buildApplication()]));
      render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
      fireEvent.click(screen.getByRole("button", { name: "Edit MBA Product Intern" }));
      const dialog = await screen.findByRole("dialog");
      fireEvent.change(within(dialog).getByLabelText("Notes"), { target: { value: "Call back Friday." } });
      const save = within(dialog).getByRole("button", { name: "Save application" });

      act(() => otherTabSaves("[]"));
      fireEvent.click(save);
      expect(within(dialog).getByRole("alert")).toHaveTextContent(/no longer in the pipeline/);
      expect(within(dialog).getByLabelText("Notes")).toHaveValue("Call back Friday.");
      expect(saved()).toEqual([]);
      // The board waits a frame before it takes focus, and doesn't while the dialog is open.
      await new Promise((done) => requestAnimationFrame(done));
      expect(within(dialog).getByRole("alert")).toHaveFocus();

      fireEvent.click(save);
      expect(dialog).not.toBeInTheDocument();
      expect(saved()).toMatchObject([{ notes: "Call back Friday.", jobSnapshot: { companyName: "Stripe" } }]);
      // The card that opened the dialog is gone, so the board takes the focus.
      await waitFor(() => expect(screen.getByRole("region", { name: "Pipeline columns" })).toHaveFocus());

      // What another tab saved while the dialog was open stays, beside what was changed here.
      fireEvent.click(screen.getByRole("button", { name: "Edit MBA Product Intern" }));
      const again = await screen.findByRole("dialog");
      act(() => otherTabSaves(JSON.stringify([{ ...saved()[0], status: "applied", contact: "Ana" }])));
      fireEvent.change(within(again).getByLabelText("Notes"), { target: { value: "Called back." } });
      fireEvent.click(within(again).getByRole("button", { name: "Save application" }));
      expect(saved()).toMatchObject([{ status: "applied", contact: "Ana", notes: "Called back." }]);

      // A rationale typed here keeps the score beside it, though another tab has taken the fit off.
      const fit = { score: 88, rationale: "Close.", scoredAt: "2026-04-14T18:30:00.000Z" };
      act(() => otherTabSaves(JSON.stringify([{ ...saved()[0], fit }])));
      fireEvent.click(screen.getByRole("button", { name: "Edit MBA Product Intern" }));
      const third = await screen.findByRole("dialog");
      act(() => otherTabSaves(JSON.stringify([{ ...saved()[0], fit: null }])));
      fireEvent.change(within(third).getByLabelText("Fit rationale"), { target: { value: "Closer." } });
      fireEvent.click(within(third).getByRole("button", { name: "Save application" }));
      expect(saved()).toMatchObject([{ fit: { score: 88, rationale: "Closer." } }]);
    } finally {
      localStorage.clear();
    }
  });

  it("keeps the last list on screen when a refresh fails and says so above it", () => {
    const fetchedAt = new Date("2026-09-20T18:30:00.000Z");
    mockUseMBAJobs.mockReturnValue(
      buildHookValue({ error: "Failed to fetch", hasFetched: false, lastFetchedAt: fetchedAt })
    );
    const { rerender } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const shown = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: DISPLAY_TIME_ZONE,
      timeZoneName: "short",
    }).format(fetchedAt);
    // The status line says it once, and the box under the heading adds the reason and the button.
    const status = screen.getByText(`Could not refresh. Showing the list from ${shown}`);
    expect(status).toBeVisible();
    expect(status).toHaveAttribute("role", "status");
    expect(screen.queryByText(/^Updated /)).not.toBeInTheDocument();
    expect(screen.getByText("Could not refresh jobs.")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("live-jobs-grid")).toHaveTextContent("MBA Product Intern");

    // With no list to fall back on, the page says the load failed and shows no grid.
    mockUseMBAJobs.mockReturnValue(
      buildHookValue({ error: "Failed to fetch", jobs: [], hasFetched: false, lastFetchedAt: null })
    );
    rerender(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    expect(status).toHaveTextContent("Could not load jobs");
    expect(screen.getByText("Could not load jobs.")).toBeVisible();
    expect(screen.queryByTestId("live-jobs-grid")).not.toBeInTheDocument();
  });

  it("summarizes the pipeline funnel and conversion rates in the applications view", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const applications = [
      buildApplication({ id: "a1", jobId: "j1", status: "saved" }),
      buildApplication({ id: "a2", jobId: "j2", status: "applied" }),
      buildApplication({ id: "a3", jobId: "j3", status: "applied" }),
      buildApplication({ id: "a4", jobId: "j4", status: "interviewing" }),
      buildApplication({ id: "a5", jobId: "j5", status: "offer" }),
    ];
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({ applications, activeApplications: applications })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    // submitted = applied(2) + interviewing(1) + offer(1) = 4; responded = 2.
    expect(screen.getByText("Response rate")).toBeVisible();
    expect(screen.getByText("2 of 4 heard back")).toBeVisible();
    expect(screen.getByText("Pipeline funnel")).toBeVisible();
    // The old ad-hoc stat cards are gone.
    expect(screen.queryByText("Overdue follow-ups")).not.toBeInTheDocument();
  });

  it("surfaces overdue follow-ups in the needs-attention panel and clears them", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const updateApplication = jest.fn();
    const application = buildApplication({
      status: "applied",
      followUpDate: dayKeyOffset(-3),
      jobSnapshot: {
        ...buildApplication().jobSnapshot,
        companyName: "Acme",
        title: "Strategy Manager",
      },
    });
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({
        applications: [application],
        activeApplications: [application],
        updateApplication,
      })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("What to chase today.")).toBeVisible();
    expect(screen.getByText("Follow-up overdue by 3 days")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Mark done" }));
    expect(updateApplication).toHaveBeenCalledWith("app-1", { followUpDate: null });
    // The only row goes, so its heading takes the focus.
    expect(screen.getByRole("heading", { name: "What to chase today." })).toHaveFocus();
  });

  it("marks an approaching-deadline role applied straight from the attention panel", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const updateStatus = jest.fn();
    const application = buildApplication({
      status: "saved",
      deadline: dayKeyOffset(2),
    });
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({
        applications: [application],
        activeApplications: [application],
        updateStatus,
      })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("Deadline in 2 days")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Mark applied" }));
    expect(updateStatus).toHaveBeenCalledWith("app-1", "applied");
  });

  it("shows an all-caught-up state and changes priority inline from a card", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const updatePriority = jest.fn();
    const application = buildApplication({ status: "applied", priority: "medium" });
    mockUseMBAApplications.mockReturnValue(
      buildApplicationsHookValue({
        applications: [application],
        activeApplications: [application],
        updatePriority,
      })
    );

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    // No follow-ups or deadlines are pending, so the panel reassures instead.
    expect(screen.getByText("All caught up.")).toBeVisible();

    fireEvent.change(
      screen.getByLabelText("Priority for MBA Product Intern"),
      { target: { value: "high" } }
    );
    expect(updatePriority).toHaveBeenCalledWith("app-1", "high");
  });

  it("does not call the to-do list clear in the server HTML, before the saved applications are read", () => {
    currentSearchParams = new URLSearchParams("view=applications");

    const markup = renderToStaticMarkup(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(markup).toContain("Loading interview dates…");
    expect(markup).toContain("Loading follow-ups…");
    expect(markup).not.toContain("All caught up.");
  });

  it("prints a pipeline card's location alone when the application has no department", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const application = buildApplication({
      jobSnapshot: { ...buildApplication().jobSnapshot, department: "", location: "Remote" },
    });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ applications: [application] }));

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("Remote")).toBeVisible();
  });

  it("says where the pipeline is kept once on the empty pipeline view", () => {
    currentSearchParams = new URLSearchParams("view=applications");

    const { container } = render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    expect(screen.getByText("No applications tracked yet.")).toBeVisible();
    expect(container.textContent?.match(/in this browser/g)).toHaveLength(1);
  });

  it("shows archived roles only on request and combines the status and search filters", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const active = buildApplication();
    const archived = buildApplication({
      id: "old", jobId: "old", status: "archived", archivedAt: active.updatedAt,
      jobSnapshot: { ...active.jobSnapshot, id: "old", title: "Previous role" },
    });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      applications: [active, archived], activeApplications: [active],
    }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const status = screen.getByLabelText("Filter applications by status");
    const search = screen.getByLabelText("Search applications");
    expect(screen.queryByText("Previous role")).toBeNull();
    fireEvent.change(status, { target: { value: "archived" } });
    expect(screen.getByRole("heading", { name: "Previous role" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: active.jobSnapshot.title })).toBeNull();
    fireEvent.change(search, { target: { value: active.jobSnapshot.title } });
    expect(screen.getByText("No applications match.")).toBeVisible();
    fireEvent.change(status, { target: { value: "all" } });
    expect(screen.getByRole("heading", { name: active.jobSnapshot.title })).toBeVisible();
  });

  it("ranks scored roles first, breaks fit ties by priority and restores the original order", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const role = (title: string, priority: MBATrackedApplication["priority"], score?: number) =>
      buildApplication({
        id: title, jobId: title, priority,
        jobSnapshot: { ...buildApplication().jobSnapshot, id: title, title },
        fit: score === undefined ? undefined : { score, rationale: "Test", scoredAt: "2026-12-01T00:00:00Z" },
      });
    const applications = [
      role("Unscored", "high"),
      role("Alpha", "low", 90),
      role("Beta", "medium", 90),
      role("Gamma", "medium", 70),
    ];
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ applications, activeApplications: applications }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const board = within(screen.getByRole("region", { name: "Pipeline columns" }));
    const titles = () => board.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    const original = titles();
    expect(original[0]).toBe("Unscored");
    const toggle = screen.getByRole("button", { name: "By fit" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(titles()).toEqual(["Beta", "Alpha", "Gamma", "Unscored"]);
    fireEvent.click(toggle);
    expect(titles()).toEqual(original);
  });

  it("distinguishes unreadable imports from empty imports and accepts a later valid backup", async () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const importApplications = jest.fn()
      .mockReturnValueOnce({ imported: 0, total: 1 })
      .mockReturnValueOnce({ imported: 2, total: 3 });
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ importApplications }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const input = screen.getByLabelText("Import applications JSON");
    const choose = (text: () => Promise<string>) => fireEvent.change(input, { target: { files: [{ text }] } });
    choose(async () => { throw new Error("disk read failed"); });
    expect(await screen.findByText("Could not read that import file.")).toHaveAttribute("role", "status");
    expect(importApplications).not.toHaveBeenCalled();
    choose(async () => "[]");
    expect(await screen.findByText("No valid applications were found in that file.")).toBeVisible();
    choose(async () => '[{"id":"a"},{"id":"b"}]');
    expect(await screen.findByText("Imported 2 applications. 3 total now.")).toBeVisible();
    expect(importApplications).toHaveBeenLastCalledWith('[{"id":"a"},{"id":"b"}]');
  });

  it("passes each backup to the browser with the corresponding file type and date", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    jest.mocked(downloadFile).mockClear();
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({
      exportJson: () => '{"applications":[]}', exportCsv: () => "company,title",
    }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    const base = `mba-applications-${toLocalDateKey()}`;
    fireEvent.click(screen.getByRole("button", { name: "JSON backup" }));
    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    expect(jest.mocked(downloadFile).mock.calls).toEqual([
      [`${base}.json`, '{"applications":[]}', "application/json"],
      [`${base}.csv`, "company,title", "text/csv"],
    ]);
  });

  it("cancels a manual application without creating a record", () => {
    currentSearchParams = new URLSearchParams("view=applications");
    const addManualApplication = jest.fn();
    mockUseMBAApplications.mockReturnValue(buildApplicationsHookValue({ addManualApplication }));
    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);
    fireEvent.click(screen.getByRole("button", { name: "Add application" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(addManualApplication).not.toHaveBeenCalled();
  });

  it("requests notification permission only on a click and reflects the browser's answer", () => {
    const requestNotificationPermission = jest.fn();
    const view = (permission: NotificationPermission) => {
      mockUseMBAJobs.mockReturnValue(buildHookValue({ notificationPermission: permission, requestNotificationPermission }));
      return <MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />;
    };
    const { rerender } = render(view("default"));
    expect(requestNotificationPermission).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Enable notifications" }));
    expect(requestNotificationPermission).toHaveBeenCalledTimes(1);
    rerender(view("denied"));
    expect(screen.getByText("Notifications blocked in browser")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enable notifications" })).toBeNull();
    rerender(view("granted"));
    expect(screen.getByText("Notifications on")).toBeInTheDocument();
    expect(requestNotificationPermission).toHaveBeenCalledTimes(1);
  });

  it("seeds one page of external leads and reports the full feed count before the browser refresh", async () => {
    const jobs = Array.from({ length: JOB_PAGE_SIZE + 5 }, (_, i) => buildJob({ id: `role-${i}` }));
    const body = { jobs, fetchedAt: "2026-12-01T12:00:00Z", errors: [], companiesRequested: ["stripe"] };
    jest.mocked(getMBAJobsData).mockResolvedValueOnce({ body, isError: false, isDegraded: false, expiresAt: 0 });
    currentSearchParams = new URLSearchParams("external=on");
    mockUseMBAJobs.mockReturnValue(buildHookValue({ hasFetched: false }));
    render(await MBAJobsPage({ searchParams: Promise.resolve({ external: "on" }) }));
    expect(getMBAJobsData).toHaveBeenLastCalledWith(undefined, true);
    expect(mockUseMBAJobs).toHaveBeenLastCalledWith({
      externalLeads: true, initialData: { ...body, jobs: jobs.slice(0, JOB_PAGE_SIZE) },
    });
    expect(screen.getByText("Live roles tracked").parentElement).toHaveTextContent(String(JOB_PAGE_SIZE + 5));
    expect(jobs).toHaveLength(JOB_PAGE_SIZE + 5);
  });

  it("leaves the browser to load the feed after a failed server read and ignores invalid external mode", async () => {
    jest.mocked(getMBAJobsData).mockResolvedValueOnce({
      body: { jobs: [buildJob()], fetchedAt: "2026-12-01T12:00:00Z", errors: [], companiesRequested: [] },
      isError: true, isDegraded: true, expiresAt: 0,
    });
    render(await MBAJobsPage({ searchParams: Promise.resolve({ external: "invalid" }) }));
    expect(getMBAJobsData).toHaveBeenLastCalledWith(undefined, false);
    expect(mockUseMBAJobs).toHaveBeenLastCalledWith({ externalLeads: false, initialData: undefined });
  });

  it("keeps the hidden import file input out of the tab order, since Import opens it", () => {
    currentSearchParams = new URLSearchParams("view=applications");

    render(<MBAJobsClient initialState={DEFAULT_MBA_JOBS_STATE} />);

    const input = screen.getByLabelText("Import applications JSON");
    expect(input).toHaveAttribute("tabindex", "-1");
    const open = jest.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
