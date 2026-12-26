import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { TransitStationBoard, TransitSummary } from "@/types/bayAreaTransit";
import { BayAreaTransitClient } from "../bay-area-transit-client";
import { DEFAULT_TRANSIT_STATE } from "../bay-area-transit-state";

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

const NOW = Date.parse("2026-10-03T19:00:00Z");
const GENERATED_AT = new Date(NOW).toISOString();

const SUMMARY: TransitSummary = {
  system: {
    name: "Bay Area Rapid Transit",
    abbr: "BART",
    source: "BART API",
    feedTime: "12:00:00 PM PDT",
    generatedAt: GENERATED_AT,
    seed: false,
  },
  heroStats: { lineCount: 2, stationCount: 3, activeAdvisories: 0, elevatorOutages: 0, trainsTracked: 4 },
  lines: [
    {
      id: "antioch-sfo",
      name: "Antioch to SFO",
      colorName: "Yellow",
      hexColor: "#ffff33",
    },
    {
      id: "richmond-berryessa",
      name: "Richmond to Berryessa",
      colorName: "Orange",
      hexColor: "#ff9933",
    },
  ],
  stations: [
    { id: "embr", abbr: "EMBR", name: "Embarcadero", city: "San Francisco", latitude: 37.793, longitude: -122.397, lines: ["Yellow", "Orange"] },
    { id: "mont", abbr: "MONT", name: "Montgomery St.", city: "San Francisco", latitude: 37.789, longitude: -122.401, lines: ["Yellow"] },
    { id: "rich", abbr: "RICH", name: "Richmond", city: "", latitude: 37.937, longitude: -122.353, lines: ["Purple"] },
  ],
  advisories: [],
  elevator: [],
  sectionStatus: { advisories: "fresh", elevator: "fresh", departures: "fresh" },
  defaultStation: "embr",
};

function board(id: string, name: string, destination: string): TransitStationBoard {
  return {
    id,
    abbr: id.toUpperCase(),
    name,
    generatedAt: GENERATED_AT,
    departures: [
      {
        destination,
        destinationAbbr: destination.slice(0, 4).toUpperCase(),
        minutes: 4,
        platform: "2",
        direction: "North",
        length: 8,
        colorName: "YELLOW",
        hexColor: "#ffff33",
        delaySeconds: 0,
      },
    ],
  };
}

type Responder = (url: string) => Promise<unknown>;

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body });
}

const never = () => new Promise(() => {});

function mockFetch(responder: Responder) {
  const fn = jest.fn((url: string) => responder(url));
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

function renderClient(
  props: Partial<React.ComponentProps<typeof BayAreaTransitClient>> = {}
) {
  const ui = (extra: typeof props = {}) => (
    <BayAreaTransitClient
      initialState={DEFAULT_TRANSIT_STATE}
      summary={SUMMARY}
      initialStationBoard={board("embr", "Embarcadero", "Antioch")}
      {...props}
      {...extra}
    />
  );
  const view = render(ui());
  return { ...view, rerenderWith: (extra: typeof props = {}) => view.rerender(ui(extra)) };
}

describe("BayAreaTransitClient", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
    // By default the summary refresh never answers, so the page keeps its props.
    mockFetch(never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it("reads the view from the URL, not from the server's last props", () => {
    // After Back to the bare URL the props still name the view just left.
    renderClient({ initialState: { ...DEFAULT_TRANSIT_STATE, view: "advisories" } });
    const written = [...mockPush.mock.calls, ...mockReplace.mock.calls].map((call) => String(call[0]));
    expect(written.filter((href) => href.includes("view=advisories"))).toEqual([]);
  });

  it("shows only the title row when there is no transit snapshot yet", () => {
    renderClient({ summary: { ...SUMMARY, system: null } });
    expect(screen.getByText("The transit snapshot is not available yet.")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("prints the status strip, the default station's board, and every line on the map", async () => {
    renderClient();

    expect(screen.getByRole("heading", { level: 1, name: "Bay Area Transit Pulse" })).toBeInTheDocument();
    // The alert count rides on the Alerts control in the status strip, bare at zero.
    expect(screen.getByRole("button", { name: "Alerts" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(/^BART API · feed 12:00:00 PM PDT · refreshed /)).toBeInTheDocument();
    expect(screen.queryByText(/seed data/)).toBeNull();
    // Each feed's state prints in words beside its mark. No refresh has answered
    // yet, so the page is still on the copy it was served with.
    expect(screen.getByText("Departures").parentElement).toHaveTextContent("Departures Saved copy");
    expect(screen.getByText("Elevators").parentElement).toHaveTextContent("Elevators Saved copy");
    expect(screen.queryByText("Live")).toBeNull();

    expect(screen.getByRole("heading", { level: 2, name: "Embarcadero" })).toBeInTheDocument();
    expect(screen.getByText("Antioch")).toBeInTheDocument();
    expect(screen.getByText("4 min")).toBeInTheDocument();

    // The line cards are gone; the map's line chips name each line and its route.
    const chips = screen.getByRole("group", { name: "Show a line on the map" });
    expect(within(chips).getByRole("button", { name: "Yellow line, Antioch to SFO" })).toBeInTheDocument();
    expect(within(chips).getByRole("button", { name: "Orange line, Richmond to Berryessa" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();

    // The server board covers the default station, so only the summary refresh goes out.
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith("/api/bay-area-transit/summary", expect.objectContaining({ cache: "no-store" }));
    await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
  });

  it("says a feed is not reported when the summary carries no section statuses", () => {
    renderClient({ summary: { ...SUMMARY, sectionStatus: undefined } });
    expect(screen.getByText("Departures").parentElement).toHaveTextContent("Departures Not reported");
    expect(screen.queryByText("Live")).toBeNull();
  });

  it("opens and closes the alerts strip from the status strip, keeping the station", () => {
    const { rerenderWith } = renderClient();
    // The strip is in the DOM but hidden while closed, so aria-controls always resolves.
    const closed = screen.getByRole("button", { name: "Alerts" });
    expect(document.getElementById(closed.getAttribute("aria-controls") as string)).toHaveAttribute("hidden");

    fireEvent.click(screen.getByRole("button", { name: "Alerts" }));
    expect(mockPush).toHaveBeenLastCalledWith("/bay-area-transit?view=advisories", { scroll: false });

    currentSearchParams = new URLSearchParams("view=advisories&station=mont");
    rerenderWith();
    const toggle = screen.getByRole("button", { name: "Alerts" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Service alerts" })).toHaveAttribute("id", "transit-alerts");

    fireEvent.click(toggle);
    expect(mockPush).toHaveBeenLastCalledWith("/bay-area-transit?station=mont", { scroll: false });
  });

  it("lists every station on the board with its line dots, and closes the list on a pick", () => {
    renderClient();
    const finder = within(document.querySelector(".c97-transit-finder") as HTMLElement);

    // The list starts closed, so the board sits right under the search field.
    expect(finder.queryByRole("button", { name: /Richmond/ })).toBeNull();
    const toggle = screen.getByRole("button", { name: "Show all 3 stations" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const board = toggle.closest(".c97-transit-board") as HTMLElement;
    expect(within(board).getByRole("heading", { level: 2, name: "Embarcadero" })).toBeInTheDocument();

    const embr = within(board).getByRole("button", { name: /Embarcadero/ });
    expect(embr).toHaveAttribute("aria-current", "true");
    expect(within(embr).getByRole("img", { name: "Yellow line" })).toBeInTheDocument();
    expect(within(embr).getByRole("img", { name: "Orange line" })).toBeInTheDocument();

    const rich = within(board).getByRole("button", { name: /Richmond/ });
    expect(rich).not.toHaveAttribute("aria-current");
    expect(within(rich).getByText("Bay Area")).toBeInTheDocument();
    expect(within(rich).getByRole("img", { name: "Purple line" })).toBeInTheDocument();

    fireEvent.click(within(board).getByRole("button", { name: /Montgomery/ }));
    expect(mockPush).toHaveBeenLastCalledWith("/bay-area-transit?station=mont", { scroll: false });
    // The list closes and focus goes back to the control that opened it.
    expect(finder.queryByRole("button", { name: /Richmond/ })).toBeNull();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("searches stations by name or city and returns focus to the field on a keyboard pick", () => {
    renderClient();
    const search = screen.getByLabelText("Find a station");
    const finder = within(search.closest(".c97-transit-finder") as HTMLElement);

    fireEvent.change(search, { target: { value: "zzz" } });
    expect(finder.getByRole("status")).toHaveTextContent("No station matches that search.");

    fireEvent.change(search, { target: { value: "san fran" } });
    expect(finder.getByRole("button", { name: /Embarcadero/ })).toBeInTheDocument();
    expect(finder.getByRole("button", { name: /Montgomery/ })).toBeInTheDocument();
    expect(finder.queryByRole("button", { name: /Richmond/ })).toBeNull();
    // The whole-list toggle steps aside while a search is typed.
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();

    fireEvent.change(search, { target: { value: " MONT " } });
    expect(finder.queryByRole("button", { name: /Embarcadero/ })).toBeNull();
    // fireEvent's click carries no click count, which is how a keyboard press arrives.
    fireEvent.click(finder.getByRole("button", { name: /Montgomery/ }));

    expect(mockPush).toHaveBeenLastCalledWith("/bay-area-transit?station=mont", { scroll: false });
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(finder.queryByRole("button", { name: /Montgomery/ })).toBeNull();
  });

  it("scrolls the finder to the top on a tap without focusing the field", () => {
    renderClient();
    const search = screen.getByLabelText("Find a station") as HTMLInputElement;
    const finderEl = search.closest(".c97-transit-finder") as HTMLElement;
    const finder = within(finderEl);
    finderEl.scrollIntoView = jest.fn();

    fireEvent.change(search, { target: { value: "rich" } });
    fireEvent.click(finder.getByRole("button", { name: /Richmond/ }), { detail: 1 });

    expect(mockPush).toHaveBeenLastCalledWith("/bay-area-transit?station=rich", { scroll: false });
    // Top of the screen, so the board under the finder is in view wherever the field sat.
    expect(finderEl.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(search).not.toHaveFocus();
  });

  it("loads the board for a deep-linked station", async () => {
    currentSearchParams = new URLSearchParams("view=stations&station=mont");
    let answer: (value: unknown) => void = () => {};
    const fetchMock = mockFetch((url) =>
      url.includes("/stations/")
        ? new Promise((resolve) => {
            answer = resolve;
          })
        : never()
    );

    // The server sends the board for the station in the URL, and here it had none.
    renderClient({ initialStationBoard: null });
    expect(screen.getByRole("heading", { level: 2, name: "Montgomery St." })).toBeInTheDocument();
    expect(screen.getByText("Loading departures…")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/bay-area-transit/stations/mont", expect.anything());

    await act(async () => {
      answer(await jsonResponse(board("mont", "Montgomery St.", "Daly City")));
    });
    expect(await screen.findByText("Daly City")).toBeInTheDocument();
    expect(screen.queryByText("Loading departures…")).toBeNull();
    // The retired Departures view drops out of the URL and the station stays.
    expect(mockReplace).toHaveBeenCalledWith("/bay-area-transit?station=mont", { scroll: false });
  });

  it("shows a failed board with a retry that loads it again", async () => {
    currentSearchParams = new URLSearchParams("station=mont");
    let attempts = 0;
    const fetchMock = mockFetch((url) => {
      if (!url.includes("/stations/")) return never();
      attempts += 1;
      return attempts === 1
        ? jsonResponse({ error: "BART is down" }, 503)
        : jsonResponse(board("mont", "Montgomery St.", "Millbrae"));
    });

    // The server sends the board for the station in the URL, and here it had none.
    renderClient({ initialStationBoard: null });
    expect(await screen.findByText("BART is down")).toHaveAttribute("role", "status");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Millbrae")).toBeInTheDocument();
    expect(screen.queryByText("BART is down")).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => url.includes("/stations/"))).toHaveLength(2);
  });

  it("keeps a failed board's message and button up through the page's own refresh", async () => {
    const intervalSpy = jest.spyOn(window, "setInterval");
    let answerBoard: (value: unknown) => void = () => {};
    let boardAnswers = 0;
    mockFetch((url) => {
      if (url.endsWith("/summary")) return jsonResponse(SUMMARY);
      boardAnswers += 1;
      // The board loads once, fails at the next refresh, and is held at the one after.
      if (boardAnswers === 1) return jsonResponse(board("embr", "Embarcadero", "Antioch"));
      if (boardAnswers === 2) return jsonResponse({ error: "BART is down" }, 503);
      return new Promise((resolve) => { answerBoard = resolve; });
    });
    renderClient();
    await waitFor(() => expect(boardAnswers).toBe(1));
    const tick = intervalSpy.mock.calls.find(([, delay]) => delay === 60_000)?.[0] as () => void;
    await act(async () => tick());
    const button = await screen.findByRole("button", { name: "Try again" });
    act(() => button.focus());

    await act(async () => tick());
    expect(boardAnswers).toBe(3);
    expect(screen.getByText("BART is down")).toBeInTheDocument();
    expect(button).toHaveFocus();

    await act(async () => answerBoard(await jsonResponse(board("embr", "Embarcadero", "Daly City"))));
    expect(screen.getByText("Daly City")).toBeInTheDocument();
    expect(screen.queryByText("BART is down")).toBeNull();
  });

  it("falls back to a generic message when the board error has none", async () => {
    currentSearchParams = new URLSearchParams("station=mont");
    mockFetch((url) => (url.includes("/stations/") ? jsonResponse({}, 500) : never()));

    // The server sends the board for the station in the URL, and here it had none.
    renderClient({ initialStationBoard: null });
    expect(await screen.findByText("Unable to load station board.")).toBeInTheDocument();
  });

  it("prints its own sentence, and not the browser's, when the board request gets no answer", async () => {
    currentSearchParams = new URLSearchParams("station=mont");
    mockFetch((url) => (url.includes("/stations/") ? Promise.reject(new TypeError("Failed to fetch")) : never()));
    renderClient({ initialStationBoard: null });
    expect(await screen.findByText("Unable to load station board.")).toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).toBeNull();
  });

  it("says the times are loading until this browser has read the default station's board", async () => {
    // The saved copy the server sent is hours old, so every train on it has left.
    const saved = { ...board("embr", "Embarcadero", "Antioch"), generatedAt: "2026-10-03T09:00:00Z" };
    let answerSummary: (value: unknown) => void = () => {};
    let answerBoard: (value: unknown) => void = () => {};
    mockFetch(
      (url) =>
        new Promise((resolve) => {
          if (url.endsWith("/summary")) answerSummary = resolve;
          else answerBoard = resolve;
        })
    );
    renderClient({ initialStationBoard: saved });
    expect(screen.getByText("Loading departures…")).toBeInTheDocument();
    expect(screen.queryByText(/no upcoming|no trains|already left/i)).toBeNull();

    // The summary answers first and the board is asked for after it.
    await act(async () => answerSummary(await jsonResponse(SUMMARY)));
    expect(screen.getByText("Loading departures…")).toBeInTheDocument();
    await act(async () => answerBoard(await jsonResponse(board("embr", "Embarcadero", "Daly City"))));
    expect(screen.getByText("Daly City")).toBeInTheDocument();
    expect(screen.queryByText("Loading departures…")).toBeNull();
  });

  it("says a failed first read failed, and sends that request again from Try again", async () => {
    const saved = { ...board("embr", "Embarcadero", "Antioch"), generatedAt: "2026-10-03T09:00:00Z" };
    let failing = true;
    const fetchMock = mockFetch((url) => {
      if (failing) return jsonResponse({}, 503);
      return url.endsWith("/summary") ? jsonResponse(SUMMARY) : jsonResponse(board("embr", "Embarcadero", "Daly City"));
    });
    renderClient({ initialStationBoard: saved });
    expect(await screen.findByText("The latest departures couldn't be loaded.")).toBeInTheDocument();
    expect(screen.queryByText(/no upcoming|no trains|already left/i)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    failing = false;
    const button = screen.getByRole("button", { name: "Try again" });
    act(() => button.focus());
    fireEvent.click(button);
    expect(await screen.findByText("Daly City")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/bay-area-transit/summary",
      "/api/bay-area-transit/summary",
      "/api/bay-area-transit/stations/embr",
    ]);
    // The button is gone, so focus is on the board it was in.
    expect(document.activeElement).toHaveClass("c97-transit-board-inner");
  });

  it("keeps the alerts view when a station is picked on the map", () => {
    currentSearchParams = new URLSearchParams("view=advisories");
    const { container } = renderClient();

    fireEvent.click(container.querySelectorAll('.c97-transit-map svg[role="img"] g')[1]);
    expect(mockPush).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/bay-area-transit\?view=advisories&station=[a-z]+$/),
      { scroll: false }
    );
  });

  it("reports normal service when there are no alerts", () => {
    currentSearchParams = new URLSearchParams("view=advisories");
    renderClient();
    expect(screen.getByText(/No delays reported and all elevators in service/)).toBeInTheDocument();
  });

  it("lists advisories and elevator outages", () => {
    currentSearchParams = new URLSearchParams("view=advisories");
    renderClient({
      summary: {
        ...SUMMARY,
        heroStats: { ...SUMMARY.heroStats, activeAdvisories: 2 },
        advisories: [
          { id: "a1", type: "DELAY", description: "Ten minute delay in the Transbay Tube.", station: "EMBR", posted: "" },
          { id: "a2", type: "", description: "Single tracking near Richmond.", station: null, posted: "" },
        ],
        elevator: [{ id: "e1", description: "Montgomery street elevator is out.", posted: "" }],
      },
    });

    expect(screen.getByRole("button", { name: "Alerts · 3" })).toBeInTheDocument();
    expect(screen.getByText("DELAY · EMBR")).toBeInTheDocument();
    expect(screen.getByText("Ten minute delay in the Transbay Tube.")).toBeInTheDocument();
    expect(screen.getByText("Advisory")).toBeInTheDocument();
    expect(screen.getByText("Montgomery street elevator is out.")).toBeInTheDocument();
    expect(screen.queryByText(/No delays reported/)).toBeNull();
  });

  it("flags feeds held from the last good snapshot instead of showing a false zero", () => {
    currentSearchParams = new URLSearchParams("view=advisories");
    renderClient({
      summary: {
        ...SUMMARY,
        system: { ...SUMMARY.system!, seed: true, feedTime: "" },
        sectionStatus: { advisories: "stale-fallback", elevator: "unavailable", departures: "fresh" },
      },
    });

    expect(
      screen.getByText(
        /feed time unavailable · refreshed .* · seed data · advisories from the last good snapshot · elevator unavailable$/
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/did not return fresh advisories data/)).toBeInTheDocument();
    // The builder writes an empty list for a feed that failed, so nothing was kept.
    expect(
      screen.getByText(/did not answer the elevator request on this pass, so no elevator notices are shown/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/No delays reported/)).toBeNull();
    expect(screen.getByText(/This is a hand-authored seed shipped with the app/)).toBeInTheDocument();
  });

  it("says so when the snapshot has no station to show", () => {
    renderClient({ summary: { ...SUMMARY, defaultStation: null }, initialStationBoard: null });
    expect(screen.getByText("No station is available in the current snapshot.")).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("replaces the summary when the refresh answers, and refreshes again each minute while visible", async () => {
    const intervalSpy = jest.spyOn(window, "setInterval");
    const fresh: TransitSummary = {
      ...SUMMARY,
      advisories: [{ id: "a1", type: "DELAY", description: "Delay.", station: null, posted: "" }],
    };
    const fetchMock = mockFetch((url) =>
      url.endsWith("/summary")
        ? jsonResponse(fresh)
        : jsonResponse(board("embr", "Embarcadero", "Pittsburg/Bay Point"))
    );

    renderClient();
    expect(await screen.findByRole("button", { name: "Alerts · 1" })).toBeInTheDocument();
    // The refresh clears the held boards, so the default station's board is fetched fresh.
    expect(await screen.findByText("Pittsburg/Bay Point")).toBeInTheDocument();

    const tick = intervalSpy.mock.calls.find(([, delay]) => delay === 60_000)?.[0] as () => void;
    const summaryCalls = () => fetchMock.mock.calls.filter(([url]) => url.endsWith("/summary")).length;
    expect(summaryCalls()).toBe(1);

    await act(async () => tick());
    expect(summaryCalls()).toBe(2);

    const visibility = jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => tick());
    expect(summaryCalls()).toBe(2);
    visibility.mockRestore();
  });

  it("keeps the last good summary when the refresh fails", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ error: "nope" }, 500));
    renderClient();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Alerts" })).toBeInTheDocument();
    expect(screen.getByText("Antioch")).toBeInTheDocument();
    expect(screen.queryByText("Live")).toBeNull();
  });

  it("calls a feed live only once the browser's own refresh has answered", async () => {
    mockFetch((url) =>
      url.endsWith("/summary") ? jsonResponse(SUMMARY) : jsonResponse(board("embr", "Embarcadero", "Antioch"))
    );
    renderClient();
    await waitFor(() => expect(screen.getAllByText("Live")).toHaveLength(3));
    expect(screen.queryByText("Saved copy")).toBeNull();
  });

  it("goes back to a saved copy when a later refresh fails", async () => {
    const intervalSpy = jest.spyOn(window, "setInterval");
    let summaryCalls = 0;
    mockFetch((url) => {
      if (!url.endsWith("/summary")) return jsonResponse(board("embr", "Embarcadero", "Antioch"));
      summaryCalls += 1;
      return summaryCalls === 1 ? jsonResponse(SUMMARY) : jsonResponse({ error: "nope" }, 500);
    });

    renderClient();
    await waitFor(() => expect(screen.getAllByText("Live")).toHaveLength(3));

    const tick = intervalSpy.mock.calls.find(([, delay]) => delay === 60_000)?.[0] as () => void;
    await act(async () => tick());
    await waitFor(() => expect(screen.queryByText("Live")).toBeNull());
    expect(screen.getByText("Departures").parentElement).toHaveTextContent("Departures Saved copy");
  });

  it("prints no empty list when a feed is held and nothing is reported", () => {
    currentSearchParams = new URLSearchParams("view=advisories");
    renderClient({
      summary: {
        ...SUMMARY,
        sectionStatus: { advisories: "stale-fallback", elevator: "fresh", departures: "fresh" },
      },
    });

    const alerts = screen.getByRole("region", { name: "Service alerts" });
    expect(within(alerts).getByRole("status")).toHaveTextContent(/did not return fresh advisories data/);
    expect(within(alerts).queryByRole("list")).toBeNull();
  });

  it("drops an unknown station from the URL and shows the default board", async () => {
    currentSearchParams = new URLSearchParams("view=advisories&station=zzzz");
    renderClient();

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/bay-area-transit?view=advisories", { scroll: false })
    );
    expect(screen.getByRole("heading", { level: 2, name: "Embarcadero" })).toBeInTheDocument();
  });
});
