import { fireEvent, render, screen, within } from "@testing-library/react";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import type {
  GitHubTrendingRepository,
  GitHubTrendingSegment,
  GitHubTrendingSnapshot,
} from "@/types/githubTrending";
import { GitHubTrendingClient } from "../github-trending-client";
import { DEFAULT_GITHUB_TRENDING_STATE } from "../github-trending-state";

const mockPush = jest.fn();
const mockReplace = jest.fn();
let currentSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => currentSearchParams,
}));

const repo: GitHubTrendingRepository = {
  id: 42,
  nodeId: "R_42",
  name: "fixture",
  fullName: "openai/fixture",
  owner: "openai",
  description: "Fixture repository",
  url: "https://github.com/openai/fixture",
  homepageUrl: null,
  primaryLanguage: "TypeScript",
  topics: ["ai"],
  stars: 1000,
  forks: 100,
  openIssues: 10,
  watchers: 1000,
  licenseSpdxId: "MIT",
  pushedAt: "2026-05-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-05-01T00:00:00.000Z",
  weeklyStars: 120,
  weeklyStarsStatus: "measured",
  weeklyStarsBaselineDate: null,
  starHistory: [],
  matchedSegments: ["typescript", "ai"],
  trendScore: 98,
};

function segment(overrides: Partial<GitHubTrendingSegment>): GitHubTrendingSegment {
  return {
    key: "typescript",
    label: "TypeScript",
    kind: "language",
    query: "language:typescript",
    sourceUrl: "https://github.com/search",
    repoIds: [42],
    repoCount: 1,
    totalStars: 1000,
    weeklyStars: 120,
    topRepoId: 42,
    ...overrides,
  };
}

const snapshot: GitHubTrendingSnapshot = {
  generatedAt: "2026-05-04T00:00:00.000Z",
  windowDays: 7,
  activityWindowDays: 30,
  sourceLabel: "Fixture",
  sourceUrl: "https://github.com/search",
  repositories: [repo],
  languages: [segment({ key: "typescript", label: "TypeScript", kind: "language" })],
  topics: [segment({ key: "ai", label: "AI", kind: "topic", query: "topic:ai" })],
  totals: {
    repositories: 1,
    languages: 1,
    topics: 1,
    totalStars: 1000,
    weeklyStars: 120,
    measuredWeeklyDeltaCount: 1,
    partialWeeklyDeltaCount: 0,
    baselineCount: 0,
  },
};

describe("GitHubTrendingClient", () => {
  beforeEach(() => {
    localStorage.clear();
    resetBrowserStorageMemory();
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  it("shows the default segment type on Back to the bare URL while the server's state still names the one left", () => {
    // Back keeps the props of the last server render, here the topic view.
    render(<GitHubTrendingClient initialState={{ ...DEFAULT_GITHUB_TRENDING_STATE, kind: "topic" }} snapshot={snapshot} />);

    const kinds = screen.getByRole("group", { name: "Trend segment type" });
    expect(within(kinds).getByRole("button", { name: "Language" })).toHaveAttribute("aria-pressed", "true");
    expect(within(kinds).getByRole("button", { name: "Topic" })).toHaveAttribute("aria-pressed", "false");
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("saves a repository, restores its comparison, and removes it", () => {
    const { unmount } = render(<GitHubTrendingClient initialState={DEFAULT_GITHUB_TRENDING_STATE} snapshot={snapshot} />);
    const statuses = screen.getAllByRole("status");
    for (const status of statuses) expect(status).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole("button", { name: "Save to shortlist openai/fixture" }));
    expect(statuses).toContain(screen.getByText("Saved openai/fixture to your shortlist."));
    expect(screen.getByRole("button", { name: "Saved openai/fixture" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "Repository comparison (scrolls sideways)" })).toHaveTextContent("MIT");
    expect(screen.getByRole("region", { name: "Repository comparison (scrolls sideways)" })).toHaveTextContent("+120 over 7 days");
    unmount();
    render(<GitHubTrendingClient initialState={DEFAULT_GITHUB_TRENDING_STATE} snapshot={snapshot} />);
    expect(screen.getByRole("checkbox", { name: "Compare openai/fixture" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Remove saved openai/fixture" }));
    expect(screen.queryByRole("checkbox", { name: "Compare openai/fixture" })).not.toBeInTheDocument();
    expect(screen.getByText("Removed openai/fixture from your shortlist.")).toHaveAttribute("role", "status");
    // The pressed button went with its row.
    expect(screen.getByRole("heading", { name: "Your repository shortlist" })).toHaveFocus();
  });

  it("says storage failed in a status element that was already on the page", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    render(<GitHubTrendingClient initialState={DEFAULT_GITHUB_TRENDING_STATE} snapshot={snapshot} />);
    const statuses = screen.getAllByRole("status");

    fireEvent.click(screen.getByRole("button", { name: "Save to shortlist openai/fixture" }));
    expect(statuses).toContain(screen.getByText(/Browser storage is unavailable/).parentElement);
    jest.restoreAllMocks();
  });

  it("names each row and its link by the repository", () => {
    render(<GitHubTrendingClient initialState={DEFAULT_GITHUB_TRENDING_STATE} snapshot={snapshot} />);

    expect(screen.getByRole("rowheader", { name: "openai/fixture" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Repo openai/fixture" })).toHaveTextContent(/^Repo$/);
  });

  it("renders trend filters and navigates segment type, segment, and sort changes", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={snapshot}
      />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: /github trending pulse/i })
    ).toBeVisible();

    const filters = screen.getByRole("region", { name: "GitHub trending filters" });

    fireEvent.click(
      within(filters).getByRole("button", { name: "Topic" })
    );
    expect(mockPush).toHaveBeenLastCalledWith(
      "/github-trending-pulse?view=topic",
      { scroll: false }
    );

    // Sort only reorders the table, so it sits with the table and not in the
    // filters above the star log.
    fireEvent.click(
      within(screen.getByRole("group", { name: "Sort repositories" })).getByRole("button", {
        name: "Stars",
      })
    );
    expect(mockPush).toHaveBeenLastCalledWith(
      "/github-trending-pulse?sort=stars",
      { scroll: false }
    );

    fireEvent.click(within(filters).getByRole("button", { name: "TypeScript" }));
    expect(mockPush).toHaveBeenLastCalledWith(
      "/github-trending-pulse?segment=typescript",
      { scroll: false }
    );
  });

  it("scrolls the segment row to show a focused segment cut by its edge", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={snapshot}
      />
    );

    const row = screen.getByRole("group", { name: "Filter by segment" });
    const cut = within(row).getByRole("button", { name: "TypeScript" });
    row.style.paddingLeft = "5px";
    row.getBoundingClientRect = () => ({ left: 0, right: 390 }) as DOMRect;
    cut.getBoundingClientRect = () => ({ left: 345, right: 445 }) as DOMRect;

    // 55px past the edge, plus the 5px of padding its focus ring needs.
    fireEvent.focus(cut);
    expect(row.scrollLeft).toBe(60);

    // A button already whole inside the padding leaves the row alone.
    cut.getBoundingClientRect = () => ({ left: 285, right: 385 }) as DOMRect;
    fireEvent.focus(cut);
    expect(row.scrollLeft).toBe(60);
  });

  it("prints the filters ahead of the list they redraw", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={snapshot}
      />
    );

    // The star log and the table are one list now, with the gain drawn in each row.
    const filters = screen.getByRole("region", { name: "GitHub trending filters" });
    const list = screen.getByRole("region", { name: /repository table/i });
    expect(
      filters.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("carries the columns a phone hides into the open row", () => {
    currentSearchParams = new URLSearchParams("repo=42");
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={snapshot}
      />
    );

    const toggle = screen.getByRole("button", { name: "openai/fixture" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const detail = document.getElementById(
      toggle.getAttribute("aria-controls") as string
    ) as HTMLElement;
    expect(within(detail).getByText("Stars").nextElementSibling).toHaveTextContent("1K");
    expect(within(detail).getByText("Language").nextElementSibling).toHaveTextContent("TypeScript");
    expect(within(detail).getByText("Pushed")).toBeInTheDocument();
    expect(within(detail).getByRole("link", { name: "Repo openai/fixture" })).toHaveAttribute(
      "href",
      "https://github.com/openai/fixture"
    );
  });

  it("counts only the repositories that gained stars in the strip's base and names the grey", () => {
    const flat = { ...repo, id: 43, fullName: "openai/flat", weeklyStars: 0 };
    const other = { ...repo, id: 44, fullName: "openai/kotlin", primaryLanguage: "Kotlin", weeklyStars: 40 };
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{
          ...snapshot,
          repositories: [repo, flat, other],
          languages: [segment({ repoIds: [42, 43, 44], repoCount: 3 })],
        }}
      />
    );

    expect(
      screen.getByText(
        "TypeScript has 75% of this week's star gain, counted across the 2 repositories in this view that gained stars."
      )
    ).toBeVisible();
    expect(screen.getByText("Other languages")).toBeVisible();
  });

  it("reads a share that rounds to nothing as under 1% in the strip's label", () => {
    const large = { ...repo, weeklyStars: 999 };
    const small = { ...repo, id: 44, fullName: "openai/kotlin", primaryLanguage: "Kotlin", weeklyStars: 1 };
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{
          ...snapshot,
          repositories: [large, small],
          languages: [segment({ repoIds: [42, 44], repoCount: 2 })],
        }}
      />
    );

    const label = screen.getByRole("img").getAttribute("aria-label");
    expect(label).toContain("Kotlin under 1%");
    expect(label).not.toMatch(/\s0%/);
  });

  it("folds a long table after 25 rows and opens the rest on one button", () => {
    const repos = Array.from({ length: 30 }, (_, index) => ({
      ...repo,
      id: 100 + index,
      fullName: `owner/repo-${index}`,
    }));
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{
          ...snapshot,
          repositories: repos,
          languages: [segment({ repoIds: repos.map((entry) => entry.id), repoCount: 30 })],
        }}
      />
    );

    const table = screen.getByRole("region", { name: /repository table/i });
    expect(within(table).getAllByRole("row")).toHaveLength(26);
    fireEvent.click(screen.getByRole("button", { name: "Show all 30 repositories" }));
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(31);
    expect(screen.queryByRole("button", { name: /show all/i })).toBeNull();
    // The button went with its press, so focus is on the first repository it added.
    const added = within(rows[26]).getByRole("button", { expanded: false });
    expect(added).toHaveFocus();
    // An Enter still held from the button doesn't open it.
    expect(fireEvent.keyDown(added, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(added, { key: "Enter" })).toBe(true);
  });

  it("keeps the table open once a selected repository below the fold has opened it", () => {
    const repos = Array.from({ length: 30 }, (_, index) => ({
      ...repo,
      id: 100 + index,
      fullName: `owner/repo-${index}`,
    }));
    const long = {
      ...snapshot,
      repositories: repos,
      languages: [segment({ repoIds: repos.map((entry) => entry.id), repoCount: 30 })],
    };
    currentSearchParams = new URLSearchParams("repo=127");
    const { rerender } = render(
      <GitHubTrendingClient initialState={DEFAULT_GITHUB_TRENDING_STATE} snapshot={long} />
    );

    const table = screen.getByRole("region", { name: /repository table/i });
    expect(within(table).getAllByRole("row")).toHaveLength(32);

    // Closing the row clears ?repo=, and the row just pressed has to stay on the page.
    currentSearchParams = new URLSearchParams();
    rerender(<GitHubTrendingClient initialState={DEFAULT_GITHUB_TRENDING_STATE} snapshot={long} />);

    expect(within(table).getAllByRole("row")).toHaveLength(31);
    expect(screen.queryByRole("button", { name: /show all/i })).toBeNull();
  });

  it("counts the measured repositories in the status line", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{
          ...snapshot,
          totals: { ...snapshot.totals, repositories: 2, measuredWeeklyDeltaCount: 1 },
        }}
      />
    );

    expect(
      screen.getByText(/1 of 2 tracked repositories measured over the full 7 days/)
    ).toBeVisible();
    expect(screen.queryByText(/% of the weekly gains measured/)).toBeNull();
  });

  it("writes the degraded line in the singular for one segment", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{
          ...snapshot,
          sourceStatus: { status: "degraded", failedSegments: ["Rust"], reusedSegments: ["Rust"] },
        }}
      />
    );

    expect(screen.getByText("1 segment is using earlier data.")).toHaveAttribute("role", "status");
  });

  it("counts a segment with nothing to restore apart from the reused ones", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{
          ...snapshot,
          sourceStatus: {
            status: "degraded",
            failedSegments: ["Swift", "Java"],
            reusedSegments: ["Swift"],
          },
        }}
      />
    );

    expect(
      screen.getByText("1 segment is using earlier data and 1 is unavailable right now.")
    ).toHaveAttribute("role", "status");
  });

  it("prints a lost week with a minus sign, and one word for a repository with no language", () => {
    const lost = { ...repo, primaryLanguage: null, weeklyStars: -10 };
    const { unmount } = render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{ ...snapshot, repositories: [lost] }}
      />
    );
    const row = within(screen.getByRole("table")).getAllByRole("row")[1];
    expect(row).toHaveTextContent("\u221210");
    expect(row).toHaveTextContent("Other");
    expect(row).not.toHaveTextContent("Mixed");
    unmount();

    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={{ ...snapshot, repositories: [{ ...lost, weeklyStars: 40 }] }}
      />
    );
    expect(
      screen.getByText(
        "Repositories with no primary language have 100% of this week's star gain, counted across the 1 repository in this view that gained stars."
      )
    ).toBeVisible();
  });

  it("names the pool behind the leading language share", () => {
    render(
      <GitHubTrendingClient
        initialState={DEFAULT_GITHUB_TRENDING_STATE}
        snapshot={snapshot}
      />
    );

    // The language strip's caption replaced the "Leading language" readout.
    expect(
      screen.getByText(
        "TypeScript has 100% of this week's star gain, counted across the 1 repository in this view that gained stars."
      )
    ).toBeVisible();
  });
});
