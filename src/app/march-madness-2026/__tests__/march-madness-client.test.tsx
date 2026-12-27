import { fireEvent, render, screen, within } from "@testing-library/react";
import { MarchMadnessClient } from "../march-madness-client";
import { DEFAULT_MARCH_MADNESS_STATE } from "../march-madness-state";

const mockReplace = jest.fn();
// The address the router holds, which is where the client reads the open pick.
let mockSearch = "";

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mockReplace,
  }),
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

describe("MarchMadnessClient", () => {
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  afterEach(() => {
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
    window.history.replaceState(null, "", "/");
  });

  beforeEach(() => {
    mockReplace.mockReset();
    mockSearch = "";
    window.history.replaceState(null, "", "/");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: jest.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("renders the bracket analysis with default bracket and region tabs", () => {
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);

    expect(
      screen.getByRole("heading", { level: 1, name: /march madness bracket analysis/i })
    ).toBeVisible();
    expect(
      screen.getByRole("tab", { name: "Bracket", selected: true })
    ).toBeVisible();
    expect(screen.getByRole("tab", { name: "East", selected: true })).toBeVisible();
    expect(screen.getAllByText("Duke").length).toBeGreaterThan(0);
  });

  it("names each tab panel after its selected tab", () => {
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);

    const east = screen.getByRole("tab", { name: "East" });
    expect(screen.getByRole("tabpanel", { name: "East" })).toHaveAttribute(
      "id",
      east.getAttribute("aria-controls")
    );
    expect(screen.getByRole("tabpanel", { name: "Bracket" })).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Analytics" }));
    fireEvent.click(screen.getByRole("tab", { name: "Injuries" }));
    expect(screen.getByRole("tabpanel", { name: "Analytics" })).toBeVisible();
    expect(screen.getByRole("tabpanel", { name: "Injuries" })).toBeVisible();
  });

  function moveTab(from: string, key: string, to: string) {
    const current = screen.getByRole("tab", { name: from, selected: true });
    current.focus();
    expect(fireEvent.keyDown(current, { key })).toBe(false);
    const next = screen.getByRole("tab", { name: to, selected: true });
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute("tabindex", "0");
    expect(current).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel", { name: to })).toBeVisible();
  }

  it("wraps in both directions on the main tab list and returns to the bare bracket link", () => {
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);
    moveTab("Bracket", "ArrowLeft", "Time zones");
    expect(mockReplace).toHaveBeenLastCalledWith("/march-madness-2026?view=time-zones", { scroll: false });
    moveTab("Time zones", "ArrowRight", "Bracket");
    expect(mockReplace).toHaveBeenLastCalledWith("/march-madness-2026", { scroll: false });
  });

  it("keeps Home, End and arrow keys inside the region tab list", () => {
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);
    moveTab("East", "ArrowRight", "West");
    moveTab("West", "End", "Midwest");
    moveTab("Midwest", "ArrowLeft", "South");
    expect(mockReplace).toHaveBeenLastCalledWith("/march-madness-2026?region=south", { scroll: false });
    moveTab("South", "Home", "East");
    expect(screen.getByRole("tab", { name: "Bracket", selected: true })).toBeVisible();
  });

  it("keeps the selected region when navigating the nested analytics tabs", () => {
    render(<MarchMadnessClient initialState={{ view: "analytics", region: "west", analytics: "rankings" }} />);
    moveTab("Rankings", "ArrowLeft", "Injuries");
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/march-madness-2026?view=analytics&region=west&analytics=injuries", { scroll: false }
    );
  });

  it("leaves Tab and unrelated keys to the browser", () => {
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);
    const tab = screen.getByRole("tab", { name: "East" });
    for (const key of ["Tab", "ArrowDown", "Escape"]) {
      expect(fireEvent.keyDown(tab, { key })).toBe(true);
    }
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("drops the open pick from the copied link after leaving the picks board", async () => {
    mockSearch = "view=picks&pick=tz-0";
    render(<MarchMadnessClient initialState={{ ...DEFAULT_MARCH_MADNESS_STATE, view: "picks" }} />);
    moveTab("Picks", "ArrowRight", "Analytics");
    fireEvent.click(screen.getByRole("button", { name: /copy current view link/i }));
    expect(await screen.findByText("Deep link copied.")).toBeVisible();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("http://localhost/march-madness-2026?view=analytics");
  });

  it("offers the address bar when copying fails and retries with the current region", async () => {
    jest.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error("Denied"));
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);
    const copy = screen.getByRole("button", { name: /copy current view link/i });
    fireEvent.click(copy);
    expect(await screen.findByText(/Clipboard blocked/)).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "South" }));
    expect(screen.queryByText(/Clipboard blocked/)).toBeNull();
    fireEvent.click(copy);
    expect(await screen.findByText("Deep link copied.")).toBeVisible();
    expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith("http://localhost/march-madness-2026?region=south");
  });

  it("honors Back when a region update is still pending", () => {
    const { rerender } = render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);
    fireEvent.click(screen.getByRole("tab", { name: "West" }));
    fireEvent(window, new PopStateEvent("popstate"));
    rerender(<MarchMadnessClient initialState={{ ...DEFAULT_MARCH_MADNESS_STATE, region: "south" }} />);
    expect(screen.getByRole("tab", { name: "South", selected: true })).toBeVisible();
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it("explains every badge the picks board uses, CONFIRM included", () => {
    render(
      <MarchMadnessClient initialState={{ view: "picks", region: "east", analytics: "rankings" }} />
    );

    expect(screen.getByText("Analytics confirms the seed")).toBeVisible();
  });

  it("links straight into the workspace from the opening lines, on the view the reader is in", () => {
    render(
      <MarchMadnessClient
        initialState={{ view: "analytics", region: "south", analytics: "s-curve" }}
      />
    );

    expect(screen.getByRole("link", { name: "Open the analysis workspace" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=analytics&region=south&analytics=s-curve#analysis-workspace"
    );
  });

  it("updates route state when primary, region, and analytics tabs are selected", () => {
    render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);

    fireEvent.click(screen.getByRole("tab", { name: "West" }));
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/march-madness-2026?region=west",
      { scroll: false }
    );

    fireEvent.click(screen.getByRole("tab", { name: "Analytics" }));
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/march-madness-2026?view=analytics&region=west",
      { scroll: false }
    );

    fireEvent.click(screen.getByRole("tab", { name: "Injuries" }));
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/march-madness-2026?view=analytics&region=west&analytics=injuries",
      { scroll: false }
    );
  });

  it("copies the current deep link to the clipboard", async () => {
    render(
      <MarchMadnessClient
        initialState={{
          view: "analytics",
          region: "south",
          analytics: "s-curve",
        }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /copy current view link/i }));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "http://localhost/march-madness-2026?view=analytics&region=south&analytics=s-curve"
    );
    expect(await screen.findByText("Deep link copied.")).toBeVisible();
  });

  it("keeps the newer region when an earlier tab change's response lands late", () => {
    const { rerender } = render(<MarchMadnessClient initialState={DEFAULT_MARCH_MADNESS_STATE} />);
    const regions = screen.getByRole("tablist", { name: "March Madness regions" });

    fireEvent.click(within(regions).getByRole("tab", { name: "West" }));
    fireEvent.click(within(regions).getByRole("tab", { name: "South" }));

    // The West response arrives after the South click.
    rerender(<MarchMadnessClient initialState={{ ...DEFAULT_MARCH_MADNESS_STATE, region: "west" }} />);
    expect(within(regions).getByRole("tab", { name: "South", selected: true })).toBeVisible();
    expect(screen.getByRole("heading", { level: 2, name: "South region" })).toBeVisible();

    rerender(<MarchMadnessClient initialState={{ ...DEFAULT_MARCH_MADNESS_STATE, region: "south" }} />);
    expect(within(regions).getByRole("tab", { name: "South", selected: true })).toBeVisible();

    // With nothing of ours pending, a reading from Back or a link is adopted.
    rerender(<MarchMadnessClient initialState={{ ...DEFAULT_MARCH_MADNESS_STATE, region: "midwest" }} />);
    expect(within(regions).getByRole("tab", { name: "Midwest", selected: true })).toBeVisible();
  });

  it("keeps the open pick in the address, the copied link, and the next tab change", async () => {
    const picks = { view: "picks" as const, region: "east" as const, analytics: "rankings" as const };
    window.history.replaceState({ entry: "kept" }, "", "/march-madness-2026?view=picks");
    const { rerender } = render(<MarchMadnessClient initialState={picks} />);

    const [first] = screen.getAllByRole("button", { expanded: false });
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    // Written at once on the entry's own state, so leaving before the router answers keeps the pick.
    expect(window.location.search).toBe("?view=picks&pick=tz-0");
    expect(window.history.state).toEqual({ entry: "kept" });
    // Through the router too, so the history entry Back returns to carries the pick.
    expect(mockReplace).toHaveBeenLastCalledWith("/march-madness-2026?view=picks&pick=tz-0", { scroll: false });

    fireEvent.click(screen.getByRole("button", { name: /copy current view link/i }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "http://localhost/march-madness-2026?view=picks&pick=tz-0"
    );
    await screen.findByText("Deep link copied.");

    fireEvent.click(screen.getByRole("tab", { name: "West" }));
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/march-madness-2026?view=picks&region=west&pick=tz-0",
      { scroll: false }
    );

    // Back to a ?pick= address opens that pick.
    mockSearch = "view=picks&region=west&pick=tz-0";
    rerender(<MarchMadnessClient initialState={{ ...picks, region: "west" }} />);
    mockSearch = "view=picks&pick=tz-1";
    rerender(<MarchMadnessClient initialState={picks} />);
    const toggles = screen.getAllByRole("button", { expanded: true });
    expect(toggles).toHaveLength(1);
    expect(toggles[0]).toHaveAttribute("aria-controls", "pick-body-tz-1");
  });

  it("keeps the newer pick when an earlier toggle's response lands late", () => {
    const picks = { view: "picks" as const, region: "east" as const, analytics: "rankings" as const };
    const { rerender } = render(<MarchMadnessClient initialState={picks} />);

    const [first, second] = screen.getAllByRole("button", { expanded: false });
    fireEvent.click(first);
    fireEvent.click(second);

    // The first pick's response arrives after the second click.
    mockSearch = "view=picks&pick=tz-0";
    rerender(<MarchMadnessClient initialState={picks} />);
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(first).toHaveAttribute("aria-expanded", "false");
  });

  it("carries the open pick on the opening links that stay on the picks board", () => {
    mockSearch = "view=picks&pick=tz-0";
    render(<MarchMadnessClient initialState={{ view: "picks", region: "east", analytics: "rankings" }} />);

    expect(screen.getByRole("link", { name: "How the model works" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=picks&pick=tz-0#why-this-model-is-different"
    );
    expect(screen.getByRole("link", { name: "Open the analysis workspace" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=picks&pick=tz-0#analysis-workspace"
    );
    expect(screen.getByRole("link", { name: "See best upsets" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=picks&pick=tz-0#analysis-workspace"
    );
    expect(screen.getByRole("link", { name: "Open upset board" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=picks&pick=tz-0#analysis-workspace"
    );
  });

  it("keeps the reader's region on the upset and method links", () => {
    render(
      <MarchMadnessClient initialState={{ view: "bracket", region: "west", analytics: "rankings" }} />
    );

    expect(screen.getByRole("link", { name: "Open upset board" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=picks&region=west#analysis-workspace"
    );
    expect(screen.getByRole("link", { name: "View S-curve" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=analytics&region=west&analytics=s-curve#analysis-workspace"
    );
    expect(screen.getByRole("link", { name: "View time zones" })).toHaveAttribute(
      "href",
      "/march-madness-2026?view=time-zones&region=west#analysis-workspace"
    );
  });

  it("names each analytics row by its team, and each injury by its player", () => {
    const { unmount } = render(
      <MarchMadnessClient initialState={{ view: "analytics", region: "east", analytics: "rankings" }} />
    );
    const rankings = within(screen.getByRole("table"));
    expect(rankings.getAllByRole("rowheader")).toHaveLength(rankings.getAllByRole("row").length - 1);
    expect(rankings.getByRole("rowheader", { name: "Duke" })).toHaveAttribute("scope", "row");
    unmount();

    render(<MarchMadnessClient initialState={{ view: "analytics", region: "east", analytics: "injuries" }} />);
    const injuries = within(screen.getByRole("table"));
    expect(injuries.getAllByRole("rowheader")).toHaveLength(injuries.getAllByRole("row").length - 1);
    expect(injuries.getAllByRole("rowheader")[0].textContent).toMatch(/^\S.*, \S/);
  });

  it("names the whole city on the other time zone impacts", () => {
    render(
      <MarchMadnessClient initialState={{ view: "time-zones", region: "east", analytics: "rankings" }} />
    );
    const workspace = screen.getByRole("region", { name: "The analysis workspace" });
    const row = (team: string) => within(workspace).getByText(team).closest("li");

    expect(row("Idaho")).toHaveTextContent("PT to Oklahoma City Doesn't affect outcome");
    expect(row("Purdue")).toHaveTextContent("ET to San Jose Regional Sweet 16.");
    expect(row("Santa Clara")).toHaveTextContent("PT to St. Louis Doesn't matter");
    expect(row("Alabama")).toHaveTextContent("CT to Tampa Compounds");
  });
});
