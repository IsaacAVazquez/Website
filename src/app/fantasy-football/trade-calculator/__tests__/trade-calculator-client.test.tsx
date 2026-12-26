import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import type { FantasySnapshot, FantasySnapshotSliceMetadata } from "@/lib/fantasy";
import type { Player } from "@/types";
import { TradeCalculatorClient } from "../trade-calculator-client";

const mockReplace = jest.fn();
const mockRetry = jest.fn();
const mockUseFantasySnapshot = jest.fn();
const NOT_PUBLISHED_WEEKLY = {
  snapshot: null,
  notPublished: true,
  isLoading: false,
  error: null,
  retry: jest.fn(),
};
const mockUseFantasyWeeklySnapshot = jest.fn();
let currentSearchParams = new URLSearchParams();

// The engine and the season note both read the wall clock, and the 2026
// season opened on September 9, so the calendar decides whether a fresh
// snapshot evaluates as preseason or in season. Pin it explicitly, faking only
// Date so the reset-arm timer and the combobox's rAF keep running for real.
const PRESEASON_NOW = "2026-08-10T12:00:00.000Z";
const IN_SEASON_NOW = "2026-09-11T12:00:00.000Z";
function pinClock(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "setImmediate",
      "clearImmediate",
      "nextTick",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "performance",
      "hrtime",
    ],
  });
}

jest.mock("next/navigation", () => ({
  usePathname: () => "/fantasy-football/trade-calculator",
  useRouter: () => ({ replace: mockReplace }),
  useSearchParams: () => currentSearchParams,
}));

jest.mock("@/hooks/useFantasySnapshot", () => ({
  useFantasySnapshot: () => mockUseFantasySnapshot(),
}));

jest.mock("@/hooks/useFantasyWeeklySnapshot", () => ({
  useFantasyWeeklySnapshot: () => mockUseFantasyWeeklySnapshot(),
}));

const AVAILABLE_SLICE: FantasySnapshotSliceMetadata = {
  available: true,
  sourceKind: "position_consensus",
  rangeKind: "position",
  playerCount: 32,
};

function buildPlayer(rank: number): Player {
  return {
    id: `rb-${rank}`,
    name:
      rank === 1
        ? "Elite Runner"
        : rank === 32
          ? "Depth Runner"
          : `Test Runner ${rank}`,
    team: rank % 2 === 0 ? "NYJ" : "SF",
    position: "RB",
    averageRank: rank,
    rankEcr: rank,
    rankAverage: rank,
    standardDeviation: 0.25,
    minRank: Math.max(1, rank - 1),
    maxRank: rank + 1,
    positionRank: rank,
    tier: Math.ceil(rank / 8),
    adp: rank,
    adpHigh: Math.max(1, rank - 1),
    adpLow: rank + 1,
    adpStandardDeviation: 0.25,
    adpTimesDrafted: 100,
  };
}

function buildSnapshot({ stale = false }: { stale?: boolean } = {}): FantasySnapshot {
  const timestamp = stale
    ? "2000-01-01T00:00:00.000Z"
    : new Date().toISOString();
  const players = Array.from({ length: 32 }, (_, index) => buildPlayer(index + 1));
  const emptySlice: FantasySnapshotSliceMetadata = {
    ...AVAILABLE_SLICE,
    playerCount: 0,
  };

  return {
    schemaVersion: 7,
    season: 2026,
    week: 0,
    generatedAt: timestamp,
    upstreamUpdatedAt: timestamp,
    scoringFormat: "PPR",
    source: "Test expert consensus",
    adpSource: {
      provider: "Test draft market",
      url: "https://example.com/adp",
      asOf: timestamp,
      sampleSize: 3_200,
      matchedCount: players.length,
    },
    vorpSource: null,
    vorpRankings: {},
    overall: players,
    positions: {
      QB: [],
      RB: players,
      WR: [],
      TE: [],
      FLEX: players,
      K: [],
      DST: [],
    },
    sliceMetadata: {
      overall: {
        ...AVAILABLE_SLICE,
        sourceKind: "overall_consensus",
        rangeKind: "overall",
      },
      qb: emptySlice,
      rb: AVAILABLE_SLICE,
      wr: emptySlice,
      te: emptySlice,
      flex: {
        ...AVAILABLE_SLICE,
        sourceKind: "derived_flex",
        rangeKind: "overall",
      },
      k: emptySlice,
      dst: emptySlice,
    },
  };
}

function useSnapshot(snapshot: FantasySnapshot) {
  mockUseFantasySnapshot.mockReturnValue({
    players: snapshot.overall,
    snapshot,
    metadata: null,
    sliceMetadata: null,
    sliceMetadataMap: snapshot.sliceMetadata,
    isLoading: false,
    error: null,
    retry: mockRetry,
  });
}

async function addPlayerWithKeyboard(
  side: "you give" | "you get",
  playerName: string,
) {
  const input = screen.getByRole("combobox", {
    name: `Add a player to ${side}`,
  });

  // A visitor cannot type into a field without being in it, and leaving the
  // other package's search is what closes its list.
  act(() => input.focus());
  fireEvent.change(input, { target: { value: playerName } });
  expect(screen.getByRole("option", { name: new RegExp(playerName) })).toBeEnabled();

  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input).toHaveAttribute("aria-activedescendant");
  fireEvent.keyDown(input, { key: "Enter" });

  await screen.findByRole("button", {
    name: `Remove ${playerName} from players ${side}`,
  });
}

describe("TradeCalculatorClient", () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
    resetBrowserStorageMemory();
    currentSearchParams = new URLSearchParams(
      "scoring=ppr&teams=8&rosterSize=13&lineup=traditional",
    );
    mockReplace.mockReset();
    mockRetry.mockReset();
    mockUseFantasySnapshot.mockReset();
    mockUseFantasyWeeklySnapshot.mockReset();
    mockUseFantasyWeeklySnapshot.mockReturnValue(NOT_PUBLISHED_WEEKLY);
    pinClock(PRESEASON_NOW);
    Object.defineProperty(window, "requestAnimationFrame", {
      configurable: true,
      writable: true,
      value: (callback: FrameRequestCallback) => {
        callback(0);
        return 1;
      },
    });
  });

  afterEach(() => {
    cleanup();
    resetBrowserStorageMemory();
    window.localStorage.clear();
    jest.useRealTimers();
  });

  it("adds both sides by keyboard, evaluates the trade, and blocks a cross-side duplicate", async () => {
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");

    const evaluation = screen.getByRole("complementary", {
      name: "Trade evaluation",
    });
    expect(within(evaluation).getByText("Clear edge to the other side")).toBeInTheDocument();
    expect(within(evaluation).getByText("supported coverage")).toBeInTheDocument();
    // The two package values are named where they print.
    expect(within(evaluation).getByText("Index")).toBeInTheDocument();
    expect(within(evaluation).getByText("Range 93.1 to 100.0")).toBeInTheDocument();
    expect(within(evaluation).getByText("Range 0.0 to 0.1")).toBeInTheDocument();
    expect(within(evaluation).getByText("Expert consensus")).toBeInTheDocument();
    expect(within(evaluation).getByText("Draft market")).toBeInTheDocument();
    expect(within(evaluation).getByText("League fit")).toBeInTheDocument();

    const getInput = screen.getByRole("combobox", {
      name: "Add a player to you get",
    });
    fireEvent.change(getInput, { target: { value: "Elite Runner" } });
    const duplicate = screen.getByRole("option", {
      name: /Elite Runner.*Already added/,
    });
    expect(duplicate).toBeDisabled();

    fireEvent.keyDown(getInput, { key: "ArrowDown" });
    fireEvent.keyDown(getInput, { key: "Enter" });
    const getPlayers = screen.getByRole("list", { name: "You get players" });
    expect(within(getPlayers).getByText("Depth Runner")).toBeInTheDocument();
    expect(within(getPlayers).queryByText("Elite Runner")).not.toBeInTheDocument();
  });

  it("scrolls the option the arrow keys are on into view, and only a real pointer move picks another", () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      useSnapshot(buildSnapshot());
      render(<TradeCalculatorClient />);
      const input = screen.getByRole("combobox", { name: "Add a player to you give" });
      act(() => input.focus());
      fireEvent.change(input, { target: { value: "Runner" } });
      const options = within(screen.getByRole("listbox", { name: "Players for you give" })).getAllByRole("option");

      fireEvent.keyDown(input, { key: "ArrowDown" });
      fireEvent.keyDown(input, { key: "ArrowDown" });
      expect(scrollIntoView.mock.contexts).toEqual([options[0], options[1]]);
      expect(options[1]).toHaveAttribute("aria-selected", "true");

      // What a browser sends when that scroll leaves another option under a pointer at rest.
      fireEvent.mouseEnter(options[0]);
      fireEvent.mouseMove(options[0]);
      expect(options[1]).toHaveAttribute("aria-selected", "true");

      fireEvent.mouseMove(options[3], { screenX: 12 });
      expect(options[3]).toHaveAttribute("aria-selected", "true");
      expect(scrollIntoView).toHaveBeenCalledTimes(2);
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  describe("the refocus a frame after an add", () => {
    let frames: FrameRequestCallback[];

    beforeEach(() => {
      frames = [];
      window.requestAnimationFrame = (callback: FrameRequestCallback) => frames.push(callback);
      useSnapshot(buildSnapshot());
    });

    function addEliteRunnerToYouGive() {
      render(<TradeCalculatorClient />);
      const giveInput = screen.getByRole("combobox", { name: "Add a player to you give" });
      act(() => giveInput.focus());
      fireEvent.change(giveInput, { target: { value: "Elite Runner" } });
      fireEvent.keyDown(giveInput, { key: "ArrowDown" });
      fireEvent.keyDown(giveInput, { key: "Enter" });
      return giveInput;
    }

    // On a slow frame the visitor can be in the other package's search before
    // the refocus runs, and taking focus back closes the list they just opened.
    it("leaves focus where the visitor has moved it", () => {
      addEliteRunnerToYouGive();
      const getInput = screen.getByRole("combobox", { name: "Add a player to you get" });
      act(() => getInput.focus());
      fireEvent.change(getInput, { target: { value: "Depth" } });

      act(() => frames.forEach((frame) => frame(0)));

      expect(getInput).toHaveFocus();
      expect(screen.getByRole("listbox", { name: "Players for you get" })).toBeInTheDocument();
    });

    it("returns focus to the search when the add left it nowhere", () => {
      const giveInput = addEliteRunnerToYouGive();
      act(() => giveInput.blur());
      expect(document.body).toHaveFocus();

      act(() => frames.forEach((frame) => frame(0)));

      expect(giveInput).toHaveFocus();
    });
  });

  it("swaps the packages and requires confirmation before clearing them", async () => {
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");
    fireEvent.click(screen.getByRole("button", { name: "Swap" }));

    expect(
      within(screen.getByRole("list", { name: "You give players" })).getByText(
        "Depth Runner",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "You get players" })).getByText(
        "Elite Runner",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear trade" }));
    // The second half of a double click lands on the same button, which is asking by then.
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear trade" }), { detail: 2 });
    expect(
      within(screen.getByRole("list", { name: "You give players" })).getByText(
        "Depth Runner",
      ),
    ).toBeInTheDocument();

    const confirm = screen.getByRole("button", { name: "Confirm clear trade" });
    act(() => confirm.focus());
    fireEvent.click(confirm);
    expect(screen.getAllByText("Search the overall board and add the first player.")).toHaveLength(
      2,
    );
    // The confirm button is disabled once the deal is empty, so focus goes to
    // the first field of the desk, with its list left closed.
    const giveSearch = screen.getByRole("combobox", { name: "Add a player to you give" });
    expect(giveSearch).toHaveFocus();
    expect(giveSearch).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Build both sides")).toBeInTheDocument();
    // An idle rail has evaluated nothing, so it must not call the sources the
    // header just stamped as fresh "Not current".
    const evaluation = screen.getByRole("complementary", { name: "Trade evaluation" });
    expect(within(evaluation).getAllByText("Waiting for players")).toHaveLength(2);
    expect(within(evaluation).queryByText("Not current")).not.toBeInTheDocument();
    // The value readouts are cut from an idle desk, not printed empty.
    expect(within(evaluation).queryByText("Sensitivity unavailable")).not.toBeInTheDocument();
    expect(screen.queryByTestId("trade-verdict-strip")).not.toBeInTheDocument();
    // The model's limits print in the open on an idle desk too, never inside a disclosure.
    expect(
      within(evaluation).getByText(/It is not projected points, win probability, dynasty value, or injury advice\./).closest("details"),
    ).toBeNull();
  });

  it("sends focus to that side's search after a remove, with its list closed", async () => {
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");
    const remove = screen.getByRole("button", { name: "Remove Elite Runner from players you give" });
    act(() => remove.focus());
    fireEvent.click(remove);

    const giveSearch = screen.getByRole("combobox", { name: "Add a player to you give" });
    expect(giveSearch).toHaveFocus();
    expect(giveSearch).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox", { name: "Players for you give" })).not.toBeInTheDocument();
    // The other side is untouched.
    expect(
      within(screen.getByRole("list", { name: "You get players" })).getByText("Depth Runner"),
    ).toBeInTheDocument();
  });

  it("sends focus to the new player's Remove button when the add fills the side", async () => {
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);

    for (const name of ["Elite Runner", "Depth Runner", "Test Runner 13", "Test Runner 15", "Test Runner 17", "Test Runner 19"]) {
      await addPlayerWithKeyboard("you give", name);
    }

    // The sixth player disables the side's search, so focus cannot go back there.
    expect(screen.getByRole("combobox", { name: "Add a player to you give" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove Test Runner 19 from players you give" })).toHaveFocus();
  });

  it("keeps the settings mounted, with focus, while another scoring's board loads", () => {
    useSnapshot(buildSnapshot());
    const { rerender } = render(<TradeCalculatorClient />);
    const radio = screen.getByRole("radio", { name: "PPR" });
    radio.focus();

    // What the snapshot hook returns after an arrow key picks a scoring whose board is not cached.
    mockUseFantasySnapshot.mockReturnValue({
      players: [],
      snapshot: null,
      metadata: null,
      sliceMetadata: null,
      sliceMetadataMap: null,
      isLoading: true,
      error: null,
      retry: mockRetry,
    });
    rerender(<TradeCalculatorClient />);

    expect(screen.getByRole("status", { name: "Loading the overall board" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Trade evaluation" })).not.toBeInTheDocument();
    // No source has been read yet, so the header claims no staleness.
    expect(screen.getByText("Loading sources")).not.toHaveClass("ffb-bad");
    expect(screen.queryByText(/stale sources/)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "PPR" })).toBe(radio);
    expect(radio).toHaveFocus();
  });

  it("marks the player whose reading withholds the verdict, in that player's own row", async () => {
    const snapshot = buildSnapshot();
    // Five selections is under the 20 the model needs before it calls a market reading reliable.
    const thin = snapshot.overall.map((player) =>
      player.name === "Depth Runner" ? { ...player, adpTimesDrafted: 5 } : player,
    );
    snapshot.overall = thin;
    snapshot.positions = { ...snapshot.positions, RB: thin, FLEX: thin };
    useSnapshot(snapshot);
    render(<TradeCalculatorClient />);

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");

    const evaluation = screen.getByRole("complementary", { name: "Trade evaluation" });
    expect(within(evaluation).getByText("Verdict withheld")).toBeInTheDocument();
    const getRow = within(screen.getByRole("list", { name: "You get players" })).getByRole("listitem");
    expect(within(getRow).getByText("No ADP sample")).toBeInTheDocument();
    const giveRow = within(screen.getByRole("list", { name: "You give players" })).getByRole("listitem");
    expect(within(giveRow).queryByText("No ADP sample")).not.toBeInTheDocument();
    expect(within(giveRow).queryByText("No market reading")).not.toBeInTheDocument();
    // The engine's sentence stays in the rail's list, word for word.
    expect(
      within(evaluation).getByText("This player has no ADP sample with at least 20 selections."),
    ).toBeInTheDocument();
  });

  it("summarises the league in one line and opens the settings on request", async () => {
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);
    const settings = screen.getByRole("complementary", { name: "League settings" });
    expect(within(settings).getByText("PPR, 8 teams, 13 roster spots, 2 WR + flex")).toBeInTheDocument();
    const toggle = within(settings).getByRole("button", { name: "Change league settings" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const fields = document.getElementById(toggle.getAttribute("aria-controls") as string) as HTMLElement;
    // Closed below 1200px, where the kit's desk is one column, and always shown from there up.
    expect(fields).toHaveClass("hidden", "min-[75rem]:block");
    expect(fields).toContainElement(within(settings).getByLabelText("Teams"));
    // The supported-format scope stays outside the collapsed fields.
    expect(fields).not.toContainElement(within(settings).getByText(/Preseason managed redraft with one starting QB/));

    fireEvent.click(toggle);
    expect(within(settings).getByRole("button", { name: "Hide league settings" })).toHaveAttribute("aria-expanded", "true");
    expect(fields).not.toHaveClass("hidden");
  });

  it("keeps the season note and the verdict strip off the page before kickoff", async () => {
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);

    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");
    const strip = screen.getByTestId("trade-verdict-strip");
    expect(within(strip).getByText("Clear edge to the other side")).toBeInTheDocument();
    expect(within(strip).getByRole("link", { name: "Evidence" })).toHaveAttribute(
      "href",
      "#trade-evaluation",
    );
  });

  it("from Week 1 says the feed is still updating, links to the live boards, and never issues a clear edge", async () => {
    pinClock(IN_SEASON_NOW);
    useSnapshot(buildSnapshot());
    render(<TradeCalculatorClient />);

    const note = screen.getByRole("note");
    expect(within(note).getByText("Week 1 of the 2026 season.")).toBeInTheDocument();
    expect(note).toHaveTextContent("was still sampling real drafts as of Sep 11, 2026");
    expect(note).toHaveTextContent("reports balanced or leaning at most and never a clear edge");
    expect(note).toHaveTextContent("I would rather it say nothing than say something I cannot support");
    expect(within(note).getByRole("link", { name: "weekly board" })).toHaveAttribute(
      "href",
      "/fantasy-football/weekly",
    );
    expect(within(note).getByRole("link", { name: "waivers page" })).toHaveAttribute(
      "href",
      "/fantasy-football/waivers",
    );
    expect(screen.getByRole("link", { name: "View rankings" })).toBeInTheDocument();

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");

    const evaluation = screen.getByRole("complementary", { name: "Trade evaluation" });
    // The same deal is a clear edge in August; in season the coverage cap
    // holds it to a lean under a limited chip.
    expect(within(evaluation).getByText("You are giving more")).toBeInTheDocument();
    expect(within(evaluation).getByText("limited coverage")).toBeInTheDocument();
    expect(within(evaluation).queryByText(/Clear edge/)).not.toBeInTheDocument();
    expect(
      within(evaluation).getByText(/prices what these players would cost in a draft this week/),
    ).toBeInTheDocument();
    // Both sources still cover both players; the cap is the season, not the feed.
    expect(within(evaluation).getAllByText(/^2\/2/)).toHaveLength(2);
    expect(within(screen.getByTestId("trade-verdict-strip")).getByText("You are giving more")).toBeInTheDocument();
  });

  it("names the weekly schedule's 14-day window after January 12", () => {
    // The draft season has not rolled yet, so Week 18 holds and the note still prints.
    pinClock("2027-01-20T12:00:00.000Z");
    const snapshot = buildSnapshot();
    snapshot.adpSource = { ...snapshot.adpSource!, asOf: "2026-12-01T00:00:00.000Z" };
    useSnapshot(snapshot);
    render(<TradeCalculatorClient />);

    expect(screen.getByRole("note")).toHaveTextContent(
      "last sampled real drafts on Dec 1, 2026, which is past the 14-day window the estimate needs",
    );
  });

  it("from Week 1 explains a withheld verdict as the feed stopping", async () => {
    pinClock(IN_SEASON_NOW);
    const snapshot = buildSnapshot();
    snapshot.adpSource = { ...snapshot.adpSource!, asOf: "2026-09-05T00:00:00.000Z" };
    useSnapshot(snapshot);
    render(<TradeCalculatorClient />);

    const note = screen.getByRole("note");
    expect(note).toHaveTextContent(
      "last sampled real drafts on Sep 5, 2026, which is past the 4-day window the estimate needs, so the verdict is withheld",
    );
    expect(within(note).getByRole("link", { name: "weekly board" })).toBeInTheDocument();
    // The stamp is a date with no time, so the head prints the same date the note does.
    expect(screen.getByText("Draft market Sep 5, 2026").closest("header")).not.toBeNull();

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");
    const evaluation = screen.getByRole("complementary", { name: "Trade evaluation" });
    expect(within(evaluation).getByText("Verdict withheld")).toBeInTheDocument();
    expect(within(evaluation).getByText("Not current")).toBeInTheDocument();
    // The whole market is old here, which is not about any one player, so no row is marked.
    expect(screen.queryByText("No ADP sample")).not.toBeInTheDocument();
    expect(screen.queryByText("No market reading")).not.toBeInTheDocument();
    expect(
      within(evaluation).queryByText(/prices what these players would cost in a draft this week/),
    ).not.toBeInTheDocument();
  });

  describe("in season, with a rest-of-season board", () => {
    const WEEK_6_NOW = "2026-10-15T12:00:00.000Z";
    const ROS_AS_OF = "2026-10-15T09:00:00.000Z";

    function seasonSnapshot(): FantasySnapshot {
      const snapshot = buildSnapshot();
      return {
        ...snapshot,
        // The draft board froze at kickoff and its market a day later.
        upstreamUpdatedAt: "2026-09-10T00:19:00.000Z",
        adpSource: { ...snapshot.adpSource!, asOf: "2026-09-10T00:00:00.000Z" },
        overall: snapshot.overall.map((player) => {
          const average = 30 - player.averageRank * 0.5;
          return {
            ...player,
            gameLog: { season: 2026, throughWeek: 5, games: 5, low: average - 1, median: average, average, high: average + 1 },
          };
        }),
      };
    }

    function useRestOfSeason(snapshot: FantasySnapshot) {
      const rows = [
        ...snapshot.overall.map((player) => ({
          id: player.id,
          name: player.name,
          team: player.team,
          position: player.position,
          rank: player.averageRank,
          rankAverage: player.averageRank,
          standardDeviation: 0.25,
          minRank: Math.max(1, player.averageRank - 1),
          maxRank: player.averageRank + 1,
        })),
        // Picked up off waivers after the draft board froze.
        { id: "rb-waiver", name: "Waiver Runner", team: "MIA", position: "RB" as const, rank: 33 },
      ];
      const source = {
        provider: "FantasyPros rest-of-season board",
        url: "https://www.fantasypros.com/nfl/rankings/ros-ppr-overall.php",
        asOf: ROS_AS_OF,
        expertCount: 5,
        playerCount: rows.length,
      };
      const weeklySource = { ...source, provider: "FantasyPros weekly flex board" };
      const board = {
        flex: rows.slice(0, 1),
        quarterbacks: rows.slice(0, 1),
        flexSource: weeklySource,
        quarterbackSource: weeklySource,
        restOfSeason: rows,
        restOfSeasonSource: source,
      };
      mockUseFantasyWeeklySnapshot.mockReturnValue({
        ...NOT_PUBLISHED_WEEKLY,
        notPublished: false,
        snapshot: {
          schemaVersion: 1,
          season: 2026,
          week: 6,
          generatedAt: ROS_AS_OF,
          boards: { ppr: board, half_ppr: board, standard: board },
        },
      });
    }

    it("prices the rest of the season, says so, and can issue a clear edge again", async () => {
      pinClock(WEEK_6_NOW);
      const snapshot = seasonSnapshot();
      useSnapshot(snapshot);
      useRestOfSeason(snapshot);
      render(<TradeCalculatorClient />);

      expect(screen.getByText("In-season redraft · Model v1")).toBeInTheDocument();
      expect(screen.getByText(/^Rest-of-season board .*, 5 experts$/).closest("header")).not.toBeNull();
      expect(screen.getByText("2026 scoring through Week 5")).toBeInTheDocument();
      const note = screen.getByRole("note");
      expect(note).toHaveTextContent("this prices the rest of the season instead");
      expect(note).toHaveTextContent("averages 5 experts");

      await addPlayerWithKeyboard("you give", "Elite Runner");
      await addPlayerWithKeyboard("you get", "Depth Runner");

      const evaluation = screen.getByRole("complementary", { name: "Trade evaluation" });
      expect(within(evaluation).getByText("supported coverage")).toBeInTheDocument();
      expect(within(screen.getByTestId("trade-verdict-strip")).getByText("Clear edge to the other side")).toBeInTheDocument();
      expect(within(evaluation).getByText("Season scoring")).toBeInTheDocument();
      expect(within(evaluation).getAllByText("2026 scoring through Week 5").length).toBeGreaterThan(0);
      expect(within(evaluation).getByText(/an in-season one-QB redraft estimate/)).toBeInTheDocument();
      expect(
        within(screen.getByRole("list", { name: "You give players" })).getByText(/29\.5 pts\/g/),
      ).toBeInTheDocument();
    });

    it("has the season note in the first paint and keeps it word for word while the boards land", () => {
      pinClock(WEEK_6_NOW);
      const loadingWeekly = { ...NOT_PUBLISHED_WEEKLY, notPublished: false, isLoading: true };
      mockUseFantasySnapshot.mockReturnValue({ players: [], snapshot: null, isLoading: true, error: null, retry: mockRetry });
      mockUseFantasyWeeklySnapshot.mockReturnValue(loadingWeekly);
      const published = { season: 2026, experts: { ppr: 5 }, refreshedAt: "2026-10-13T22:00:00.000Z" };
      const html = (props: { published?: typeof published | { season: number; experts: object; refreshedAt: string } }) =>
        renderToString(<TradeCalculatorClient {...props} />).replace(/<!-- -->/g, "");

      // The server reads no clock, so it names the week of the last refresh.
      expect(html({ published })).toContain("Week 5 of the 2026 season.");
      expect(html({ published })).toContain("averages 5 experts");
      // With nothing published for this format, there is no note and no room held for one.
      expect(html({ published: { ...published, experts: {} } })).not.toContain("of the 2026 season.");
      expect(html({})).not.toContain("of the 2026 season.");

      const { rerender } = render(<TradeCalculatorClient published={published} />);
      const note = screen.getByRole("note").textContent;
      expect(note).toContain("Week 6 of the 2026 season.");
      expect(screen.getByText("In-season redraft · Model v1")).toBeInTheDocument();

      const snapshot = seasonSnapshot();
      useSnapshot(snapshot);
      rerender(<TradeCalculatorClient published={published} />);
      expect(screen.getByRole("note").textContent).toBe(note);
      // Which board prices the deal isn't known until the weekly file is in, so the head names neither.
      expect(screen.getByText("Loading sources")).toBeInTheDocument();
      expect(screen.getByTestId("fantasy-trade-calculator-shell")).toHaveClass("ffb-tr-held");

      useRestOfSeason(snapshot);
      rerender(<TradeCalculatorClient published={published} />);
      expect(screen.getByRole("note").textContent).toBe(note);
      expect(screen.getByText(/^Rest-of-season board/)).toBeInTheDocument();
      expect(screen.getByTestId("fantasy-trade-calculator-shell")).not.toHaveClass("ffb-tr-held");

      // A weekly file that fails after all is a different note, since the page then prices the draft board.
      mockUseFantasyWeeklySnapshot.mockReturnValue({ ...loadingWeekly, isLoading: false, error: "Unavailable." });
      rerender(<TradeCalculatorClient published={published} />);
      expect(screen.getByRole("note")).toHaveTextContent("This calculator prices a preseason draft market");
    });

    it("holds a shared deal until the rest-of-season board has loaded", () => {
      pinClock(WEEK_6_NOW);
      currentSearchParams = new URLSearchParams(
        "scoring=ppr&teams=8&rosterSize=13&lineup=traditional&give=rb-30&get=rb-waiver",
      );
      const snapshot = seasonSnapshot();
      useSnapshot(snapshot);
      // The draft snapshot is usually cached, so it resolves before the weekly file.
      mockUseFantasyWeeklySnapshot.mockReturnValue({ ...NOT_PUBLISHED_WEEKLY, notPublished: false, isLoading: true });
      const { rerender } = render(<TradeCalculatorClient />);
      expect(screen.queryByRole("list", { name: "You get players" })).not.toBeInTheDocument();

      useRestOfSeason(snapshot);
      rerender(<TradeCalculatorClient />);

      // The waiver pickup is only on the rest-of-season board, and the share kept him.
      expect(within(screen.getByRole("list", { name: "You get players" })).getByText("Waiver Runner")).toBeInTheDocument();
      expect(within(screen.getByRole("list", { name: "You give players" })).getByText("Test Runner 30")).toBeInTheDocument();
    });

    it("lists a player only the rest-of-season board has, and prices him on the experts alone", async () => {
      pinClock(WEEK_6_NOW);
      const snapshot = seasonSnapshot();
      useSnapshot(snapshot);
      useRestOfSeason(snapshot);
      render(<TradeCalculatorClient />);

      await addPlayerWithKeyboard("you give", "Test Runner 30");
      await addPlayerWithKeyboard("you get", "Waiver Runner");

      const evaluation = screen.getByRole("complementary", { name: "Trade evaluation" });
      expect(within(evaluation).getByText("limited coverage")).toBeInTheDocument();
      expect(
        within(evaluation).getByText(
          "This player has no 2026 scoring log of at least four games, so the experts price this player alone.",
        ),
      ).toBeInTheDocument();
    });

    it("says the scoring log stopped when every log is past the two-week window", () => {
      pinClock(WEEK_6_NOW);
      const snapshot = seasonSnapshot();
      const stalled = {
        ...snapshot,
        overall: snapshot.overall.map((player) => ({
          ...player,
          gameLog: { ...player.gameLog!, throughWeek: 2 },
        })),
      };
      useSnapshot(stalled);
      useRestOfSeason(stalled);
      render(<TradeCalculatorClient />);

      expect(screen.getByText("2026 scoring stopped at Week 2").closest("header")).not.toBeNull();
      expect(screen.queryByText("No 2026 scoring yet")).not.toBeInTheDocument();
    });

    it("names the missing board and offers a retry when the weekly file fails in season", () => {
      pinClock(WEEK_6_NOW);
      useSnapshot(seasonSnapshot());
      const retryWeekly = jest.fn();
      mockUseFantasyWeeklySnapshot.mockReturnValue({
        ...NOT_PUBLISHED_WEEKLY,
        notPublished: false,
        error: "The weekly board is unavailable right now.",
        retry: retryWeekly,
      });
      render(<TradeCalculatorClient />);

      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent("The rest-of-season board could not be loaded.");
      expect(alert).toHaveTextContent("this page prices the frozen draft board in its place");
      fireEvent.click(within(alert).getByRole("button", { name: "Retry the rest-of-season board" }));
      expect(retryWeekly).toHaveBeenCalledTimes(1);
    });

    it("says nothing about the rest-of-season board before Week 1, when a weekly error is not this page's fault", () => {
      pinClock(PRESEASON_NOW);
      useSnapshot(buildSnapshot());
      mockUseFantasyWeeklySnapshot.mockReturnValue({
        ...NOT_PUBLISHED_WEEKLY,
        notPublished: false,
        error: "The weekly board is unavailable right now.",
      });
      render(<TradeCalculatorClient />);

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("prints the stale source line in the negative ink in the compact header, with no plate around it", () => {
    useSnapshot(buildSnapshot({ stale: true }));
    render(<TradeCalculatorClient />);

    // The status reads as the kit's error ink on the freshness line itself, in
    // the page head, and not as a notice.
    const line = screen.getByText(/stale sources/i);
    expect(line).toHaveClass("ffb-bad");
    expect(line.closest("header")).not.toBeNull();
    expect(line.closest(".ffb-notice")).toBeNull();
  });

  it("withholds the verdict and exact values when the expert snapshot is stale", async () => {
    useSnapshot(buildSnapshot({ stale: true }));
    render(<TradeCalculatorClient />);

    await addPlayerWithKeyboard("you give", "Elite Runner");
    await addPlayerWithKeyboard("you get", "Depth Runner");

    const evaluation = screen.getByRole("complementary", {
      name: "Trade evaluation",
    });
    expect(within(evaluation).getByText("Verdict withheld")).toBeInTheDocument();
    expect(within(evaluation).getByText("insufficient coverage")).toBeInTheDocument();
    expect(within(evaluation).getAllByText("Sensitivity unavailable")).toHaveLength(2);
    expect(
      within(screen.getByRole("list", { name: "You give players" })).getByText("—"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "You get players" })).getByText("—"),
    ).toBeInTheDocument();
  });

  it("renders instead of crashing when the lenient normalizer emits season 0", () => {
    // A snapshot missing its season field normalizes to season 0, which the
    // storage-key guard rejects. The route must fall back to the current
    // draft season rather than throw inside useSyncExternalStore.
    useSnapshot({ ...buildSnapshot(), season: 0 });

    render(<TradeCalculatorClient />);

    expect(
      screen.getByRole("complementary", { name: "Trade evaluation" })
    ).toBeInTheDocument();
  });

  it("warns when browser storage is unavailable while keeping the calculator usable", async () => {
    useSnapshot(buildSnapshot());
    const getItem = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });

    try {
      render(<TradeCalculatorClient />);

      const status = await screen.findByRole("status");
      expect(within(status).getByText("Browser storage is unavailable.")).toBeInTheDocument();
      expect(within(status).getByText(/will not survive a reload/i)).toBeInTheDocument();

      await addPlayerWithKeyboard("you give", "Elite Runner");
      expect(
        within(screen.getByRole("list", { name: "You give players" })).getByText(
          "Elite Runner",
        ),
      ).toBeInTheDocument();
    } finally {
      getItem.mockRestore();
    }
  });
});
