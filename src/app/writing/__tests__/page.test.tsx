import { useSyncExternalStore } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("@/components/StructuredData", () => ({
  StructuredData: () => null,
}));

// Catalog97Header defers its theme toggle through next/dynamic, which would
// resolve after the first render and commit outside act() during a later test.
jest.mock("@/components/ui/DeferredThemeToggle", () => ({
  DeferredThemeToggle: () => null,
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

const mockPmWorkflowsPosts = [
  {
    slug: "lead-workflow-essay",
    title: "Lead Workflow Essay",
    excerpt: "A PM workflow piece.",
    // A September date, since that is the month engines abbreviate differently.
    publishedAt: "2026-09-25",
    category: "Product Management",
    tags: ["PM", "Workflow"],
    readingTime: "4 min read",
    wordCount: 800,
    coverImage: "/writing/lead-workflow-essay/opengraph-image",
    cluster: "PM Workflows" as const,
  },
];

const mockAgenticAiPosts = [
  {
    slug: "lead-agentic-essay",
    title: "Lead Agentic Essay",
    excerpt: "An agentic AI piece.",
    publishedAt: "2026-04-09",
    category: "Agentic AI",
    tags: ["AI", "Agents"],
    readingTime: "5 min read",
    wordCount: 900,
    coverImage: "/writing/lead-agentic-essay/opengraph-image",
    cluster: "Agentic AI" as const,
  },
];

const mockFintechPosts = [
  {
    slug: "lead-fintech-essay",
    title: "Lead Fintech Essay",
    excerpt: "A fintech product piece.",
    publishedAt: "2026-04-08",
    category: "Fintech Product",
    tags: ["Fintech", "Pricing"],
    readingTime: "6 min read",
    wordCount: 1100,
    coverImage: "/writing/lead-fintech-essay/opengraph-image",
    cluster: "Fintech Product & Pricing" as const,
  },
];

const mockSystemsPosts = [
  {
    slug: "lead-systems-essay",
    title: "Lead Systems Essay",
    excerpt: "A systems and quality piece.",
    publishedAt: "2026-04-07",
    category: "Systems Design",
    tags: ["Systems", "Quality"],
    readingTime: "7 min read",
    wordCount: 1200,
    coverImage: "/writing/lead-systems-essay/opengraph-image",
    cluster: "Systems & Quality" as const,
  },
];

const mockArchiveByBucket = {
  "Sports & Fantasy": [
    {
      slug: "sports-archive-essay",
      title: "Sports Archive Essay",
      excerpt: "A sports archive piece.",
      publishedAt: "2026-03-17",
      category: "Sports Analytics",
      tags: ["Sports"],
      readingTime: "4 min read",
      wordCount: 700,
      coverImage: "/writing/sports-archive-essay/opengraph-image",
      archiveBucket: "Sports & Fantasy" as const,
    },
  ],
  "Signals & Commentary": [
    {
      slug: "weekly-tech-note",
      title: "Weekly Tech Note",
      excerpt: "A weekly commentary piece.",
      publishedAt: "2026-04-06",
      // Edited after every other post was published, for the metadata test.
      updatedAt: "2026-10-23",
      category: "Technology",
      tags: ["Commentary"],
      readingTime: "3 min read",
      wordCount: 600,
      coverImage: "/writing/weekly-tech-note/opengraph-image",
      archiveBucket: "Signals & Commentary" as const,
    },
  ],
  "Space & Experiments": [
    {
      slug: "space-product-note",
      title: "Space Product Note",
      excerpt: "A space and experiments piece.",
      publishedAt: "2026-04-02",
      category: "Space Exploration",
      tags: ["Space"],
      readingTime: "4 min read",
      wordCount: 650,
      coverImage: "/writing/space-product-note/opengraph-image",
      archiveBucket: "Space & Experiments" as const,
    },
  ],
};

jest.mock("@/lib/blog", () => {
  const allPosts = [
    ...mockPmWorkflowsPosts,
    ...mockAgenticAiPosts,
    ...mockFintechPosts,
    ...mockSystemsPosts,
    ...mockArchiveByBucket["Sports & Fantasy"],
    ...mockArchiveByBucket["Signals & Commentary"],
    ...mockArchiveByBucket["Space & Experiments"],
  ];

  return {
    getAllBlogPostPreviews: jest.fn(() => allPosts),
    getCuratedBlogPostPreviewsByCluster: jest.fn(() => ({
      "PM Workflows": mockPmWorkflowsPosts,
      "Agentic AI": mockAgenticAiPosts,
      "Fintech Product & Pricing": mockFintechPosts,
      "Systems & Quality": mockSystemsPosts,
    })),
    getArchiveBlogPostPreviewsByBucket: jest.fn(() => mockArchiveByBucket),
    newestBlogPostDate: jest.requireActual("@/lib/blog").newestBlogPostDate,
  };
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let WritingPage: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let generateMetadata: any;

// The filters live in the address, so each test starts from a clean one.
beforeEach(() => {
  window.history.replaceState(null, "", "/writing");
  jest.spyOn(jest.requireMock("next/navigation"), "usePathname").mockReturnValue("/writing");
});

describe("WritingPage", () => {
  beforeAll(async () => {
    const mod = await import("../page");
    WritingPage = mod.default;
    generateMetadata = mod.generateMetadata;
  });

  // The sitemap dates /writing by its newest post, so the page says the same.
  it("dates the index by the most recently published or edited post", () => {
    expect(generateMetadata().other["og:updated_time"]).toBe("2026-10-23");
  });

  it("renders the archive controls with curated filters before archive buckets", () => {
    render(<WritingPage />);

    const filterButtons = within(
      screen.getByRole("group", { name: "Filter articles" })
    ).getAllByRole("button");

    expect(
      filterButtons.map((button) =>
        button.textContent?.replace(/\s+/g, " ").trim(),
      ),
    ).toEqual([
      "All7",
      "PM Workflows1",
      "Agentic AI1",
      "Fintech Product & Pricing1",
      "Systems & Quality1",
      "Sports & Fantasy1",
      "Signals & Commentary1",
      "Space & Experiments1",
    ]);
    expect(filterButtons[0]).toHaveAttribute("aria-pressed", "true");
    expect(
      filterButtons.slice(1).map((button) => button.getAttribute("aria-pressed")),
    ).toEqual(Array(filterButtons.length - 1).fill("false"));
  });

  // This component renders on the server and again in the browser. Node prints
  // an en-GB September as "Sept" and WebKit on macOS prints "Sep", so a dateline
  // that skips `sep` fails hydration there for as long as September is featured.
  it("dates the featured pair with Sep, whichever way the engine spelled it", () => {
    render(<WritingPage />);

    expect(screen.getByText("Featured · 25 Sep 2026")).toBeInTheDocument();
    expect(screen.getByText("Featured · 9 Apr 2026")).toBeInTheDocument();
  });

  it("keeps curated and archive-only posts separated by the active filter", () => {
    render(<WritingPage />);

    // The featured pair only renders on the default view, so once a filter,
    // search, or sort is on, every match is an archive row (an h3).
    const filterControls = within(
      screen.getByRole("group", { name: "Filter articles" }),
    );

    fireEvent.click(filterControls.getByRole("button", { name: /PM Workflows/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: "Lead Workflow Essay" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Weekly Tech Note" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Weekly Tech Note" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      filterControls.getByRole("button", { name: /Signals & Commentary/i }),
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "Weekly Tech Note" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Lead Workflow Essay" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Lead Workflow Essay" }),
    ).not.toBeInTheDocument();
  });

  // Length used to be two more buttons in the topic row, which mixed two axes.
  it("filters by length from its own control, on top of the topic filter", () => {
    render(<WritingPage />);
    const length = screen.getByRole("combobox", { name: "Length" });

    expect(
      within(length).getAllByRole("option").map((option) => option.textContent),
    ).toEqual([
      "Any length",
      "Notes, five minutes or under (5)",
      "Essays, over five minutes (2)",
    ]);

    fireEvent.change(length, { target: { value: "essays" } });
    const essays = screen.getAllByRole("heading", { level: 3 }).length;
    fireEvent.change(length, { target: { value: "notes" } });
    const notes = screen.getAllByRole("heading", { level: 3 }).length;

    // The mocked index holds seven posts, and every one is a note or an essay.
    expect(essays).toBeGreaterThan(0);
    expect(notes).toBeGreaterThan(0);
    expect(essays + notes).toBe(7);
    // A length filter is not the default view, so the featured pair is gone.
    expect(screen.queryByText(/^Featured · /)).not.toBeInTheDocument();
  });

  it("puts the featured pair ahead of the filters", () => {
    render(<WritingPage />);

    const featured = screen.getByText("Featured · 25 Sep 2026");
    const search = screen.getByRole("searchbox", { name: "Search writing" });

    expect(
      featured.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("searches and sorts the archive while keeping canonical topic links", () => {
    render(<WritingPage />);

    const search = screen.getByRole("searchbox", { name: "Search writing" });
    fireEvent.change(search, { target: { value: "weekly commentary" } });

    expect(
      screen.getByRole("heading", { level: 3, name: "Weekly Tech Note" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Lead Workflow Essay" }),
    ).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Sort writing" }), {
      target: { value: "longest" },
    });

    expect(
      screen.getByRole("heading", { level: 3, name: "Lead Systems Essay" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "PM Workflows" }),
    ).toHaveAttribute("href", "/writing/topics/pm-workflows");
    expect(
      screen.getByRole("link", { name: "Sports & Fantasy" }),
    ).toHaveAttribute("href", "/writing/topics/sports-fantasy");
  });
});

describe("Catalog97Writing filters in the address", () => {
  const setUp = () => {
    const view = render(<WritingPage />);
    return { ...view, search: screen.getByRole("searchbox", { name: "Search writing" }) };
  };

  it("opens on the filters the address names, and on the whole list for one it does not know", () => {
    window.history.replaceState(null, "", "/writing?q=weekly&category=Signals+%26+Commentary&sort=longest");
    const { search, unmount } = setUp();
    expect(search).toHaveValue("weekly");
    expect(screen.getByRole("button", { name: /Signals & Commentary/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: "Sort writing" })).toHaveValue("longest");
    expect(screen.getByText("1 of 7 pieces match")).toBeInTheDocument();
    unmount();

    window.history.replaceState(null, "", "/writing?category=nothing-here&sort=loudest");
    setUp();
    expect(screen.getByText("7 of 7 pieces match")).toBeInTheDocument();
  });

  it("writes typed text once it has paused, in one step of history, and keeps the other filters", () => {
    jest.useFakeTimers();
    const { search } = setUp();
    const steps = window.history.length;
    fireEvent.click(screen.getByRole("button", { name: /PM Workflows/ }));
    for (const text of ["l", "le", "lead"]) fireEvent.change(search, { target: { value: text } });

    expect(search).toHaveValue("lead");
    expect(window.location.search).toBe("?category=PM+Workflows");
    act(() => jest.advanceTimersByTime(250));
    expect(window.location.search).toBe("?category=PM+Workflows&q=lead");
    expect(search).toHaveValue("lead");

    // Leaving the field writes at once, so a link pressed next is not cancelled by a late write.
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.blur(search);
    expect(window.location.search).toBe("?category=PM+Workflows");
    expect(window.history.length).toBe(steps);
    jest.useRealTimers();
  });

  it("leaves the address alone once Back has moved it on, while this page is still on screen", () => {
    jest.useFakeTimers();
    const { search } = setUp();
    fireEvent.change(search, { target: { value: "lead" } });
    window.history.replaceState(null, "", "/about");
    act(() => jest.advanceTimersByTime(250));
    fireEvent.blur(search);
    expect(window.location.pathname + window.location.search).toBe("/about");
    jest.useRealTimers();
  });

  describe("bringing the controls into view", () => {
    const scrollIntoView = jest.fn();
    const nextFrame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    const hydrateWithText = async (text: string) => {
      const container = document.createElement("div");
      document.body.append(container);
      container.innerHTML = renderToString(<WritingPage />);
      container.querySelector<HTMLInputElement>('input[type="search"]')!.value = text;
      const root = await act(async () => hydrateRoot(container, <WritingPage />));
      await nextFrame();
      return () => {
        act(() => root.unmount());
        container.remove();
      };
    };
    beforeEach(() => {
      window.history.replaceState(null, "", "/writing");
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
      jest.restoreAllMocks();
    });

    it("leaves a link back to the whole list alone after the topic already on is pressed", async () => {
      const onMove = (listener: () => void) => {
        window.addEventListener("popstate", listener);
        return () => window.removeEventListener("popstate", listener);
      };
      jest
        .spyOn(jest.requireMock("next/navigation"), "useSearchParams")
        .mockImplementation(function useAddress() {
          return new URLSearchParams(useSyncExternalStore(onMove, () => window.location.search));
        });
      setUp();
      fireEvent.click(screen.getByRole("button", { name: /PM Workflows/ }));
      // Safari's engine undoes a scroll made while the press is still being handled.
      expect(scrollIntoView).not.toHaveBeenCalled();
      await nextFrame();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: /PM Workflows/ }));

      act(() => {
        window.history.replaceState(null, "", "/writing");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      expect(screen.getByText("7 of 7 pieces match")).toBeInTheDocument();
      await nextFrame();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it("searches for text typed in the server's box before React was ready", async () => {
      const cleanUp = await hydrateWithText("weekly");
      expect(screen.getByRole("searchbox", { name: "Search writing" })).toHaveValue("weekly");
      expect(screen.getByText("1 of 7 pieces match")).toBeInTheDocument();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      cleanUp();
    });

    it("leaves a reloaded search and its open archive alone when the browser puts the text back", async () => {
      window.history.replaceState(null, "", "/writing?q=weekly&archive=all");
      const cleanUp = await hydrateWithText("weekly");
      // Leaving the box writes any text the page took for new typing.
      fireEvent.blur(screen.getByRole("searchbox", { name: "Search writing" }));
      expect(window.location.search).toBe("?q=weekly&archive=all");
      expect(scrollIntoView).not.toHaveBeenCalled();
      cleanUp();
    });
  });
});

describe("Catalog97Writing archive fold", () => {
  // Every article is linked from this page's HTML, whether its row is folded or not.
  it("keeps folded rows in the document and shows them on request", async () => {
    const { Catalog97Writing } = await import(
      "@/components/catalog97/Catalog97Writing"
    );
    const posts = Array.from({ length: 35 }, (_, index) => ({
      ...mockArchiveByBucket["Sports & Fantasy"][0],
      slug: `archive-post-${index}`,
      title: `Archive Post ${index}`,
    }));
    const { container } = render(
      <Catalog97Writing posts={posts} clusters={[]} buckets={[]} />,
    );
    const foldedRows = () =>
      container.querySelectorAll("[data-archive-row][hidden]").length;

    expect(
      container.querySelectorAll('[data-archive-row] a[href^="/writing/archive-post-"]'),
    ).toHaveLength(35);
    expect(foldedRows()).toBe(5);

    fireEvent.click(
      screen.getByRole("button", { name: /Show the rest of the archive/ }),
    );

    expect(foldedRows()).toBe(0);
    expect(window.location.search).toBe("?archive=all");

    // A new filter is a new list, so it starts at the first page.
    fireEvent.change(screen.getByRole("combobox", { name: "Sort writing" }), { target: { value: "shortest" } });
    expect(foldedRows()).toBe(5);
    expect(window.location.search).toBe("?sort=shortest");
  });
});
