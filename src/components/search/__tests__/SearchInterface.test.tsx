import React from "react";
import { act } from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { SearchInterface, openFilterPanels, searchAnswers } from "../SearchInterface";

const mockPush = jest.fn();
const mockFetch = jest.fn();
const originalFetch = global.fetch;
let syncUrlState = (_url: string) => {};

jest.mock("@/lib/logger", () => ({ logger: { error: jest.fn() } }));

const mockTrackEvent = jest.fn();
jest.mock("@/lib/analytics", () => ({
  ...jest.requireActual("@/lib/analytics"),
  trackEvent: (...args: unknown[]) => mockTrackEvent(...args),
}));

// One router for every render, as Next keeps it, since a new one would run the search effect again.
const mockRouter = {
  push: (url: string, options: { scroll: boolean }) => {
    mockPush(url, options);
    syncUrlState(url);
  },
};
jest.mock("next/navigation", () => ({ useRouter: () => mockRouter }));

function buildSearchResponse(query: string) {
  return Promise.resolve({
    ok: true,
    json: async () => ({
      results: query
        ? [
            {
              id: `${query}-result`,
              title: `${query} result`,
              excerpt: `${query} excerpt`,
              url: "/writing",
              type: "page",
              relevanceScore: 42,
            },
          ]
        : [],
      total: query ? 1 : 0,
      query,
      filters: {
        type: "all",
        category: "all",
      },
    }),
  });
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function SearchHarness() {
  const [, forceSync] = React.useReducer((count) => count + 1, 0);

  React.useEffect(() => {
    syncUrlState = (url: string) => {
      window.history.replaceState({}, "", url);
      forceSync();
    };

    return () => {
      syncUrlState = () => {};
    };
  }, []);

  const params = new URLSearchParams(window.location.search);

  return (
    <SearchInterface
      initialQuery={params.get("q") ?? ""}
      initialType={params.get("type") ?? "all"}
      initialCategory={params.get("category") ?? "all"}
    />
  );
}

describe("SearchInterface", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    searchAnswers.clear();
    openFilterPanels.clear();
    mockPush.mockReset();
    mockFetch.mockReset();
    mockTrackEvent.mockReset();
    syncUrlState = () => {};
    global.fetch = mockFetch as unknown as typeof fetch;
    window.history.replaceState({}, "", "/search");
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      const query = url.searchParams.get("q") ?? "";

      return buildSearchResponse(query);
    });
  });

  afterEach(() => {
    act(() => jest.runOnlyPendingTimers());
    jest.useRealTimers();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("does not duplicate the initial fetch when hydrated state already matches the URL", async () => {
    window.history.replaceState(
      {},
      "",
      "/search?q=resume&type=page&category=Fantasy%20Football%20Analytics"
    );

    render(<SearchHarness />);

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain("q=resume");
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain("type=page");
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain(
      "category=Fantasy+Football+Analytics"
    );

    act(() => {
      jest.advanceTimersByTime(400);
    });
    await flushPromises();

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
    // Target the heading specifically: the count is intentionally mirrored in a
    // visually-hidden aria-live region, so a plain getByText would match twice.
    expect(
      screen.getByRole("heading", { name: /1 result found/i })
    ).toBeVisible();
  });

  it("loads an in-page topic URL without pushing the previous empty search over it", async () => {
    const { rerender } = render(<SearchHarness />);
    window.history.pushState({}, "", "/search?q=fantasy&type=post");
    rerender(<SearchHarness />);

    act(() => jest.advanceTimersByTime(400));
    await flushPromises();

    expect(screen.getByRole("textbox", { name: /search content/i })).toHaveValue("fantasy");
    expect(screen.getByRole("link", { name: "fantasy result" })).toBeVisible();
    expect(window.location.search).toBe("?q=fantasy&type=post");
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][1].signal.aborted).toBe(false);
  });

  it("restores the prior query and results on history navigation without pushing the newer query again", async () => {
    window.history.replaceState({}, "", "/search?q=older");
    const { rerender } = render(<SearchHarness />);
    await flushPromises();
    fireEvent.change(screen.getByRole("textbox", { name: /search content/i }), { target: { value: "newer" } });
    act(() => jest.advanceTimersByTime(300));
    await flushPromises();
    expect(screen.getByRole("link", { name: "newer result" })).toBeVisible();
    const pushCount = mockPush.mock.calls.length;

    window.history.replaceState({}, "", "/search?q=older");
    rerender(<SearchHarness />);
    act(() => jest.advanceTimersByTime(400));
    await flushPromises();

    expect(screen.getByRole("textbox", { name: /search content/i })).toHaveValue("older");
    expect(screen.getByRole("link", { name: "older result" })).toBeVisible();
    expect(window.location.search).toBe("?q=older");
    expect(mockPush).toHaveBeenCalledTimes(pushCount);
  });

  it("syncs debounced searches and filter changes into the URL, then clears back to /search", async () => {
    const user = userEvent.setup({
      advanceTimers: jest.advanceTimersByTime,
    });

    render(<SearchHarness />);

    const input = screen.getByRole("textbox", { name: /search content/i });
    await user.type(input, "fantasy");

    act(() => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

    expect(mockPush).toHaveBeenLastCalledWith("/search?q=fantasy", {
      scroll: false,
    });

    await user.click(screen.getByRole("button", { name: /show filters/i }));
    await user.click(screen.getByRole("button", { name: /^projects$/i }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenLastCalledWith("/search?q=fantasy&type=project", {
        scroll: false,
      })
    );

    await user.click(screen.getByRole("button", { name: /fantasy football/i }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenLastCalledWith(
        "/search?q=fantasy&type=project&category=Fantasy+Football+Analytics",
        { scroll: false }
      )
    );

    await user.click(screen.getByRole("button", { name: /clear all filters/i }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenLastCalledWith("/search?q=fantasy", {
        scroll: false,
      })
    );

    const fetchCallsBeforeClear = mockFetch.mock.calls.length;
    expect(input).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /clear search/i }));

    expect(input).toHaveValue("");
    expect(screen.queryByText(/active filters:/i)).not.toBeInTheDocument();
    expect(mockPush).toHaveBeenLastCalledWith("/search", {
      scroll: false,
    });

    act(() => {
      jest.advanceTimersByTime(400);
    });
    await flushPromises();

    expect(mockFetch).toHaveBeenCalledTimes(fetchCallsBeforeClear);
    expect(screen.getByText(/search tips/i)).toBeVisible();
  });

  it("keeps the newer response when an older search finishes last", async () => {
    const requests: Array<(response: unknown) => void> = [];
    mockFetch.mockImplementation(() => new Promise((resolve) => requests.push(resolve)));
    window.history.replaceState({}, "", "/search?q=older");
    render(<SearchHarness />);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const olderSignal = mockFetch.mock.calls[0][1].signal as AbortSignal;
    fireEvent.change(screen.getByRole("textbox", { name: /search content/i }), { target: { value: "newer" } });
    expect(olderSignal.aborted).toBe(true);
    act(() => jest.advanceTimersByTime(300));
    await flushPromises();
    expect(requests).toHaveLength(2);
    await act(async () => requests[1](await buildSearchResponse("newer")));
    await act(async () => requests[0](await buildSearchResponse("older")));
    expect(screen.getByRole("link", { name: "newer result" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "older result" })).not.toBeInTheDocument();
  });

  it("clears and cancels a pending search without restoring its results", async () => {
    let finish!: (response: unknown) => void;
    mockFetch.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    window.history.replaceState({}, "", "/search?q=pending");
    const { unmount } = render(<SearchHarness />);
    const signal = mockFetch.mock.calls[0][1].signal as AbortSignal;
    fireEvent.click(screen.getByRole("button", { name: /clear search/i }));
    await flushPromises();
    expect(signal.aborted).toBe(true);
    await act(async () => finish(await buildSearchResponse("pending")));
    expect(screen.queryByRole("link", { name: "pending result" })).not.toBeInTheDocument();
    expect(screen.getByText(/search tips/i)).toBeVisible();
    expect(screen.queryByText("Searching…")).not.toBeInTheDocument();
    unmount();
  });

  it("ignores an older rejection while a newer request is loading", async () => {
    let rejectOlder!: (error: Error) => void;
    let finishNewer!: (response: unknown) => void;
    mockFetch
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectOlder = reject; }))
      .mockImplementationOnce(() => new Promise((resolve) => { finishNewer = resolve; }));
    window.history.replaceState({}, "", "/search?q=older");
    render(<SearchHarness />);
    fireEvent.change(screen.getByRole("textbox", { name: /search content/i }), { target: { value: "newer" } });
    act(() => jest.advanceTimersByTime(300));
    await flushPromises();
    await act(async () => rejectOlder(new Error("Old failure")));
    expect(screen.getByRole("status")).toHaveTextContent("Searching…");
    await act(async () => finishNewer(await buildSearchResponse("newer")));
    expect(screen.getByRole("link", { name: "newer result" })).toBeVisible();
  });

  it("aborts a pending request when unmounted", () => {
    mockFetch.mockImplementation(() => new Promise(() => {}));
    window.history.replaceState({}, "", "/search?q=pending");
    const { unmount } = render(<SearchHarness />);
    const signal = mockFetch.mock.calls[0][1].signal as AbortSignal;
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it("does not consume a failed HTTP response as search results", async () => {
    const json = jest.fn().mockResolvedValue({ results: [] });
    mockFetch.mockResolvedValue({ ok: false, status: 503, json });
    window.history.replaceState({}, "", "/search?q=unavailable");
    render(<SearchHarness />);
    await flushPromises();
    expect(json).not.toHaveBeenCalled();
    expect(screen.queryByText("No results found")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("prints the last answer at once when the page is opened again, without another request", async () => {
    window.history.replaceState({}, "", "/search?q=fantasy");
    const { unmount } = render(<SearchHarness />);
    await flushPromises();
    expect(screen.getByRole("link", { name: "fantasy result" })).toBeVisible();
    unmount();

    // In the first paint, so the page is as tall as it was when the browser puts the reader back.
    expect(renderToString(<SearchHarness />)).toContain('href="/writing"');
    render(<SearchHarness />);
    expect(screen.getByRole("link", { name: "fantasy result" })).toBeVisible();
    act(() => jest.advanceTimersByTime(400));
    await flushPromises();
    expect(screen.getByRole("link", { name: "fantasy result" })).toBeVisible();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  // The page is taller with the panel, so a step back that closed it landed past the result.
  it("opens the filters again on a step back, unless they were closed before leaving", async () => {
    window.history.replaceState({}, "", "/search?q=fantasy");
    const first = render(<SearchHarness />);
    await flushPromises();
    fireEvent.click(screen.getByRole("button", { name: "Show filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Writing" }));
    await flushPromises();
    expect(window.location.search).toBe("?q=fantasy&type=post");
    first.unmount();

    const back = render(<SearchHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Hide filters" }));
    back.unmount();

    render(<SearchHarness />);
    expect(screen.getByRole("button", { name: "Show filters" })).toBeVisible();
  });

  // Both answers count one result, and a screen reader reads the line out only when its text changes.
  it("says the count again when a filter goes off and the answer comes from memory", async () => {
    window.history.replaceState({}, "", "/search?q=fantasy");
    render(<SearchHarness />);
    await flushPromises();
    fireEvent.click(screen.getByRole("button", { name: "Show filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Writing" }));
    await flushPromises();
    const status = screen.getByRole("status");
    const filtered = status.textContent;

    fireEvent.click(screen.getByRole("button", { name: "All content" }));
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(status).toHaveTextContent("1 result found");
    expect(status.textContent).not.toBe(filtered);
  });

  it("ends on the last filter pressed when the address of the one before arrives late", async () => {
    window.history.replaceState({}, "", "/search?q=fantasy");
    render(<SearchHarness />);
    await flushPromises();
    const arrive = syncUrlState;
    syncUrlState = () => {};
    fireEvent.click(screen.getByRole("button", { name: "Show filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Writing" }));
    await flushPromises();
    fireEvent.click(screen.getByRole("button", { name: "All content" }));
    await flushPromises();

    act(() => arrive("/search?q=fantasy&type=post"));
    await flushPromises();
    expect(screen.getByRole("button", { name: "All content" })).toHaveAttribute("aria-pressed", "true");
    expect(mockPush).toHaveBeenLastCalledWith("/search?q=fantasy", { scroll: false });
  });

  it("lets Back leave with typed text still waiting, while this page is still on screen", async () => {
    window.history.replaceState({}, "", "/search?q=fantasy");
    render(<SearchHarness />);
    await flushPromises();
    fireEvent.change(screen.getByRole("textbox", { name: "Search content" }), { target: { value: "golf" } });
    window.history.replaceState({}, "", "/about");
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("lets a pressed link leave with typed text still waiting", async () => {
    window.history.replaceState({}, "", "/search?q=fantasy");
    render(
      <>
        <SearchHarness />
        <a href="/about" onClick={(event) => event.preventDefault()}>About</a>
        <a href="/search?q=table%20tennis" onClick={(event) => event.preventDefault()}>Table tennis</a>
      </>,
    );
    await flushPromises();
    const box = screen.getByRole("textbox", { name: "Search content" });
    const link = screen.getByRole("link", { name: "About" });
    fireEvent.change(box, { target: { value: "golf" } });
    fireEvent.click(link);
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockPush).not.toHaveBeenCalled();

    // Typing again is a search once more, however long the pressed page takes.
    fireEvent.change(box, { target: { value: "golfer" } });
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockPush).toHaveBeenLastCalledWith("/search?q=golfer", { scroll: false });

    // A link opened in a new tab leaves this page where it is, so its search goes on.
    fireEvent.change(box, { target: { value: "table tennis" } });
    fireEvent.click(link, { metaKey: true });
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockPush).toHaveBeenLastCalledWith("/search?q=table+tennis", { scroll: false });

    // So does one to the search already open, which goes nowhere even though it spells the space another way.
    fireEvent.change(box, { target: { value: "table tennis bat" } });
    fireEvent.click(screen.getByRole("link", { name: "Table tennis" }));
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockPush).toHaveBeenLastCalledWith("/search?q=table+tennis+bat", { scroll: false });
  });

  it("asks again after a search that failed", async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 503 });
    window.history.replaceState({}, "", "/search?q=fantasy");
    render(<SearchHarness />);
    await flushPromises();
    const again = screen.getByRole("button", { name: "Try again" });
    again.focus();
    fireEvent.click(again);
    await flushPromises();
    expect(screen.getByRole("link", { name: "fantasy result" })).toBeVisible();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    // The button is gone, so its focus went to the field.
    expect(screen.getByRole("textbox", { name: /search content/i })).toHaveFocus();
  });

  it("searches for text typed in the server's box before React was ready", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(<SearchHarness />);
    const box = container.querySelector("input")!;
    box.value = "early";

    const root = await act(async () => hydrateRoot(container, <SearchHarness />));
    act(() => jest.advanceTimersByTime(300));
    await flushPromises();

    expect(box).toHaveValue("early");
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain("q=early");
    act(() => root.unmount());
    container.remove();
  });

  it("routes the Writing content-type filter to type=post (matching the API taxonomy)", async () => {
    const user = userEvent.setup({
      advanceTimers: jest.advanceTimersByTime,
    });

    render(<SearchHarness />);

    const input = screen.getByRole("textbox", { name: /search content/i });
    await user.type(input, "ai");

    act(() => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: /show filters/i }));
    await user.click(screen.getByRole("button", { name: /^writing$/i }));

    await waitFor(() =>
      expect(mockPush).toHaveBeenLastCalledWith("/search?q=ai&type=post", {
        scroll: false,
      })
    );
  });

  it("names an active filter by its button's label, and prints an id the row does not offer as it is", () => {
    window.history.replaceState({}, "", "/search?type=post&category=Sports");
    const { unmount } = render(<SearchHarness />);
    expect(screen.getByText("Type: Writing")).toBeVisible();
    expect(screen.getByText("Category: Sports Dashboards")).toBeVisible();
    unmount();

    window.history.replaceState({}, "", "/search?category=Hand%20typed");
    render(<SearchHarness />);
    expect(screen.getByText("Category: Hand typed")).toBeVisible();
  });

  it("reports a search and a filter change without the typed query or the picked option", async () => {
    const user = userEvent.setup({
      advanceTimers: jest.advanceTimersByTime,
    });

    render(<SearchHarness />);

    await user.type(screen.getByRole("textbox", { name: /search content/i }), "my private query");
    act(() => {
      jest.advanceTimersByTime(300);
    });
    await flushPromises();
    await user.click(screen.getByRole("button", { name: /show filters/i }));
    await user.click(screen.getByRole("button", { name: /^writing$/i }));

    expect(mockTrackEvent).toHaveBeenCalledWith("listing_search", {
      listing_id: "site_search",
      results_count: 1,
    });
    expect(mockTrackEvent).toHaveBeenCalledWith("listing_filter", {
      listing_id: "site_search",
      filter_type: "content_type",
    });
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toMatch(/private|post/);
  });
});
