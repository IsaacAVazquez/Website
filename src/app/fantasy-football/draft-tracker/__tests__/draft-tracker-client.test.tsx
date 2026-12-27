import fs from "node:fs";
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { FANTASY_NOTES_STORAGE_KEY } from "@/lib/fantasyLocal";
import { DraftTrackerClient, waitCellReading } from "../draft-tracker-client";

const mockUseDraftState = jest.fn();
const mockUseFantasySnapshot = jest.fn();
const mockExportDraftResults = jest.fn();
const mockDraftPlayer = jest.fn();
const mockUpdateSettings = jest.fn();
const FRESH_AS_OF = new Date(Date.now() - 60 * 60 * 1000).toISOString();
// The shape useDraftState emits for a logged pick: a full player and a Date.
const LOGGED_PICK = {
  pickNumber: 1,
  teamNumber: 1,
  round: 1,
  timestamp: new Date("2026-08-31T00:00:00.000Z"),
  player: { id: "picked-1", name: "Pat One", team: "ATL", position: "RB", averageRank: 1, adp: 1 },
};

function mockSnapshotWithVorp(asOf: string) {
  const snapshotResult = mockUseFantasySnapshot();
  mockUseFantasySnapshot.mockReturnValue({
    ...snapshotResult,
    snapshot: {
      ...snapshotResult.snapshot,
      vorpSource: {
        provider: "FantasyPros projected VORP",
        asOf,
        urls: { "10": "https://www.fantasypros.com/nfl/rankings/ppr-vorp.php?team_size=10" },
        matchedCounts: { "10": 1 },
      },
      vorpRankings: {
        "10": [{ playerId: "rb-1", rank: 1, value: 54 }],
      },
    },
  });
}

jest.mock("@/hooks/useFantasySnapshot", () => ({
  useFantasySnapshot: (options: unknown) => mockUseFantasySnapshot(options),
}));

// In the app the drawer loads the first time a player is opened. Here it is
// the real drawer, mounted directly, so these tests stay about the room and
// stay synchronous. The loading itself is covered in
// DeferredPlayerDetailDrawer.test.tsx.
jest.mock("@/components/fantasy/DeferredPlayerDetailDrawer", () => ({
  DeferredPlayerDetailDrawer: jest.requireActual("@/components/fantasy/PlayerDetailDrawer")
    .PlayerDetailDrawer,
}));

jest.mock("../hooks/useDraftState", () => ({
  // Keep the module's pure exports (calculateDraftOrder feeds the fascia's
  // "your next turn" cell) while stubbing the stateful hook.
  ...jest.requireActual("../hooks/useDraftState"),
  useDraftState: () => mockUseDraftState(),
}));

jest.mock("../components/DraftSetup", () => ({
  DraftSetup: ({
    onSaveSettings,
    onPreviewScoring,
    onResume,
    onStartDraft,
    focusHeadingOnMount,
    storageBlocked,
  }: {
    onSaveSettings: (settings: { totalTeams: number }) => boolean | void;
    onPreviewScoring?: (scoring: "STANDARD") => void;
    onResume?: () => void;
    onStartDraft?: () => void;
    focusHeadingOnMount?: boolean;
    storageBlocked?: boolean;
  }) => (
    <div
      data-testid="draft-setup-mock"
      data-focus-heading={String(Boolean(focusHeadingOnMount))}
      data-storage-blocked={String(Boolean(storageBlocked))}
    >
      Draft setup mock
      <button type="button" onClick={() => onPreviewScoring?.("STANDARD")}>
        Preview Standard
      </button>
      <button type="button" onClick={onResume}>
        Resume room
      </button>
      <button type="button" onClick={() => {
        if (onSaveSettings({ totalTeams: 12 }) !== false) onStartDraft?.();
      }}>
        Start mock draft
      </button>
    </div>
  ),
}));

describe("DraftTrackerClient", () => {
  beforeEach(() => {
    mockExportDraftResults.mockReset();
    mockDraftPlayer.mockReset();
    mockUpdateSettings.mockReset();
    mockUseDraftState.mockReturnValue({
      draftState: {
        settings: {
          totalTeams: 10,
          userTeam: 1,
          scoringFormat: "PPR",
          draftType: "snake",
          rounds: 15,
          timerSeconds: 90,
          lineup: { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, K: 1, DST: 1 },
        },
        picks: [LOGGED_PICK],
        currentPick: 2,
        currentRound: 1,
        isActive: true,
        undoHistory: [],
        teams: [
          {
            teamNumber: 1,
            picks: [LOGGED_PICK],
            positionCounts: { QB: 0, RB: 0, WR: 0, TE: 0, K: 0, DST: 0 },
          },
        ],
      },
      updateSettings: mockUpdateSettings,
      startDraft: jest.fn(),
      draftPlayer: mockDraftPlayer,
      undoLastPick: jest.fn(),
      redoLastPick: jest.fn(),
      undoToPick: jest.fn(),
      setTeamName: jest.fn(),
      getTeamName: (teamNumber: number) => `Team ${teamNumber}`,
      canRedo: false,
      resetDraft: jest.fn(),
      exportDraftResults: mockExportDraftResults,
      isUserPick: true,
      isDraftComplete: false,
      currentTeamNumber: 1,
    });

    mockUseFantasySnapshot.mockReturnValue({
      snapshot: {
        scoringFormat: "PPR",
        overall: [
          {
            id: "rb-1",
            name: "Bijan Robinson",
            team: "ATL",
            position: "RB",
            averageRank: 1,
            rankEcr: 1,
            rankAverage: 1.1,
            standardDeviation: 0.5,
            tier: 1,
            minRank: 1,
            maxRank: 2,
          },
        ],
        positions: {
          QB: [],
          RB: [],
          WR: [],
          TE: [],
          K: [],
          DST: [],
          FLEX: [],
        },
        sliceMetadata: {
          overall: {
            available: true,
            sourceKind: "overall_consensus",
            rangeKind: "overall",
            playerCount: 1,
            updatedAt: FRESH_AS_OF,
          },
        },
      },
      metadata: {
        season: 2026,
        week: 0,
        scoringFormat: "PPR",
        generatedAt: FRESH_AS_OF,
        upstreamUpdatedAt: FRESH_AS_OF,
      },
      isLoading: false,
      error: null,
      retry: jest.fn(),
    });
  });

  it("renders the editorial shell and sourced-only draft board copy", () => {
    const { container } = render(<DraftTrackerClient />);

    // The client renders one top-level node, the route's shell.
    expect(container.firstChild).toHaveAttribute("data-testid", "fantasy-draft-tracker-shell");
    // This fixture is a running draft (one pick logged, isActive), so the
    // head is the kit's one-line running head, and the scorebug carries the
    // pick number, the team on the clock, and the advisory clock.
    const title = screen.getByRole("heading", { level: 1, name: /Draft Tracker/i });
    expect(title).toBeVisible();
    expect(title.closest("header")).toHaveClass("ffb-head-run");
    expect(title.closest("header")).not.toHaveClass("ffb-head-setup");
    // The scorebug is the room's one statement of where the draft is.
    expect(screen.queryByText(/Draft assistant ·/)).not.toBeInTheDocument();
    // The pinned bar names the pick just logged, under the team on the clock.
    expect(within(screen.getByText("On the clock").closest("div") as HTMLElement).getByText("Prev · P. One #1")).toBeVisible();
    expect(screen.getByText("#2 / 150")).toBeVisible();
    expect(screen.getByText("On the clock")).toBeVisible();
    expect(screen.getByText("You")).toBeVisible();
    expect(screen.getAllByText(/Source updated/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("timer")).toHaveAccessibleName(/90 seconds left/i);
    expect(screen.queryByText(/^ADP$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Proj\. Pts$/)).not.toBeInTheDocument();
    expect(container.querySelector("button button")).not.toBeInTheDocument();

    // What the room hands the shared parts: the user's one pick on the roster,
    // the cell on the clock in its slot, and the user's slot.
    expect(screen.getByText("1 of 15 picked")).toBeVisible();
    expect(screen.getByRole("img", { name: "Pick 2, slot 2, on the clock" })).toHaveClass("ffb-is-live");
    expect(screen.getByText("Slot 1 is yours")).toBeVisible();

    // The compact strip and the board row both offer the best available
    // player, so the detail affordance legitimately appears twice.
    expect(screen.getByText("Your pick is live")).toBeVisible();
    expect(screen.getByRole("button", { name: /Why these picks/i })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Open Bijan Robinson detail" })[0]);
    expect(screen.getByRole("dialog", { name: "Bijan Robinson detail" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "JSON" }));
    expect(mockExportDraftResults).toHaveBeenCalledWith(
      "json",
      expect.objectContaining({
        picks: [expect.objectContaining({ player: expect.objectContaining({ adp: undefined }) })],
      })
    );
  });

  it("does not render or time a cached board from another scoring format", () => {
    const draftStateResult = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...draftStateResult,
      draftState: {
        ...draftStateResult.draftState,
        settings: {
          ...draftStateResult.draftState.settings,
          scoringFormat: "STANDARD",
        },
      },
    });

    render(<DraftTrackerClient />);

    expect(screen.getByText("Loading the Standard board")).toBeVisible();
    expect(screen.queryByText("Bijan Robinson")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Log pick" })).not.toBeInTheDocument();
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(screen.queryByText("How this room reads right now")).not.toBeInTheDocument();
    expect(mockDraftPlayer).not.toHaveBeenCalled();
  });

  it("previews setup scoring without changing the parked room", () => {
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getByRole("button", { name: "New room" }));
    // Setup keeps the headline: the kit's setup head, not the running head's one line.
    expect(screen.getByRole("heading", { level: 1, name: /Draft Tracker/i }).closest("header")).toHaveClass(
      "ffb-head-setup"
    );
    fireEvent.click(screen.getByRole("button", { name: "Preview Standard" }));

    expect(mockUseFantasySnapshot).toHaveBeenLastCalledWith({
      scoring: "standard",
      all: true,
    });
    expect(mockUpdateSettings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Resume room" }));
    expect(mockUseFantasySnapshot).toHaveBeenLastCalledWith({ scoring: "ppr", all: true });
  });

  it("keeps manual picks available but pauses Draft Outlook on a stale ranking source", () => {
    const snapshotResult = mockUseFantasySnapshot();
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      snapshot: {
        ...snapshotResult.snapshot,
        upstreamUpdatedAt: "2020-01-01T00:00:00.000Z",
        sliceMetadata: {
          ...snapshotResult.snapshot.sliceMetadata,
          overall: {
            ...snapshotResult.snapshot.sliceMetadata.overall,
            updatedAt: "2020-01-01T00:00:00.000Z",
          },
        },
      },
      metadata: {
        ...snapshotResult.metadata,
        upstreamUpdatedAt: "2020-01-01T00:00:00.000Z",
      },
    });

    render(<DraftTrackerClient />);

    expect(screen.getByRole("alert")).toHaveTextContent(/Draft Outlook.*paused/i);
    expect(screen.getByText("#2 / 150")).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Draft Outlook paused" })).toHaveLength(1);
    expect(screen.queryByText("Calculated market value")).not.toBeInTheDocument();
  });

  it("prints the head and the notices while the board loads, from the dates the page was built with", () => {
    const loading = { ...mockUseFantasySnapshot(), snapshot: null, metadata: null, isLoading: true };
    mockUseFantasySnapshot.mockReturnValue(loading);
    const boardDates = { season: 2026, week: 1, upstreamUpdatedAt: "2026-09-10T00:19:11.000Z", adpSource: null };

    const { container, rerender } = render(
      <DraftTrackerClient
        boardDates={{ ...boardDates, readAt: new Date("2026-12-24T12:00:00.000Z") }}
      />
    );
    expect(screen.getByText("2026 season")).toBeVisible();
    expect(screen.getByText(/^Source updated Sep 9, 2026/)).toBeVisible();
    expect(screen.getByRole("note")).toHaveTextContent("Week 16 of the 2026 season.");
    expect(screen.getByRole("alert")).toHaveTextContent(/The ranking source is stale/);

    // In August the same board calls for no notice, so the page holds no space for one.
    rerender(
      <DraftTrackerClient
        boardDates={{
          ...boardDates,
          upstreamUpdatedAt: "2026-08-20T00:00:00.000Z",
          readAt: new Date("2026-08-20T12:00:00.000Z"),
        }}
      />
    );
    expect(container.querySelector(".ffb-dt-notices")).not.toBeInTheDocument();
  });

  it("labels stale ADP and keeps the current consensus model explicit", () => {
    const snapshotResult = mockUseFantasySnapshot();
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      metadata: {
        ...snapshotResult.metadata,
        // The season matches the reading's year, so from January to June this
        // stays a stale reading and never becomes a prior-season reference.
        season: 2020,
        adpSource: { asOf: "2020-01-01T00:00:00.000Z" },
      },
    });

    render(<DraftTrackerClient />);

    expect(
      screen.getAllByRole("status").some((status) =>
        /ADP source is stale/i.test(status.textContent ?? "")
      )
    ).toBe(true);
    expect(screen.queryByRole("heading", { name: "Draft Outlook paused" })).not.toBeInTheDocument();
    expect(screen.getAllByText(/consensus rank/i).length).toBeGreaterThan(0);
  });

  it("uses fresh VORP in a supported room", () => {
    mockSnapshotWithVorp(FRESH_AS_OF);

    render(<DraftTrackerClient />);

    expect(
      screen.getByText(/VORP is FantasyPros.*projected season points/i)
    ).toBeVisible();
    expect(screen.getAllByText("54").length).toBeGreaterThan(0);
  });

  it("drops retained stale VORP from live decision inputs", () => {
    mockSnapshotWithVorp("2026-08-01T00:00:00.000Z");

    render(<DraftTrackerClient />);

    expect(
      screen.queryByText(/VORP is FantasyPros.*projected season points/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText("54")).not.toBeInTheDocument();
  });

  it("keeps a restored room timer stopped until its board is ready", () => {
    const snapshotResult = mockUseFantasySnapshot();
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      isLoading: true,
    });

    render(<DraftTrackerClient />);

    expect(screen.getByText("Loading the PPR board")).toBeVisible();
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Log pick" })).not.toBeInTheDocument();
  });

  it("clears and refocuses board search after logging a pick", () => {
    render(<DraftTrackerClient />);

    const search = screen.getByRole("textbox", { name: "Search the board" });
    fireEvent.change(search, { target: { value: "Bijan" } });
    fireEvent.click(screen.getByRole("button", { name: "Log Bijan Robinson" }));

    expect(mockDraftPlayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: "rb-1", name: "Bijan Robinson" })
    );
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
  });

  it("notes a second kicker on the user's roster", () => {
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...state,
      draftState: {
        ...state.draftState,
        picks: [
          { pickNumber: 1, teamNumber: 1, round: 10, player: { id: "k-1", position: "K", adp: 140 } },
        ],
        currentRound: 14,
      },
    });
    const snapshotResult = mockUseFantasySnapshot();
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      snapshot: {
        ...snapshotResult.snapshot,
        overall: [
          { ...snapshotResult.snapshot.overall[0], id: "k-2", name: "Sample Kicker", position: "K" },
        ],
      },
    });

    render(<DraftTrackerClient />);
    fireEvent.click(screen.getByRole("button", { name: "Log Sample Kicker" }));

    expect(screen.getByText(/A second kicker is a bold call\./)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss note" }));
    expect(screen.queryByText(/A second kicker/)).toBeNull();
    expect(mockDraftPlayer).toHaveBeenCalledTimes(1);
  });

  it("does not focus board search when a pick was logged without a search", () => {
    render(<DraftTrackerClient />);

    const search = screen.getByRole("textbox", { name: "Search the board" });
    fireEvent.click(screen.getByRole("button", { name: "Log Bijan Robinson" }));

    expect(mockDraftPlayer).toHaveBeenCalled();
    expect(search).not.toHaveFocus();
  });

  it("moves focus to the on-the-clock tile when a logged pick leaves it on the document", () => {
    render(<DraftTrackerClient />);

    // The row button unmounts with the pick in a live room; here the click
    // never focused it, so focus is already on the document as it would be
    // after that unmount.
    expect(document.body).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Log Bijan Robinson" }));

    const tile = screen.getByText("On the clock").closest("div");
    expect(tile).toHaveAttribute("tabindex", "-1");
    expect(tile).toHaveFocus();
  });

  it("moves focus to the on-the-clock tile after the drawer logs its pick", () => {
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getAllByRole("button", { name: "Open Bijan Robinson detail" })[0]);
    const logThisPick = screen.getByRole("button", { name: "Log this pick" });
    logThisPick.focus();
    expect(logThisPick).toHaveFocus();

    // The player leaves the board with the pick, and so does the button that opened the drawer.
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...state,
      draftState: {
        ...state.draftState,
        picks: [LOGGED_PICK, { ...LOGGED_PICK, pickNumber: 2, player: { ...LOGGED_PICK.player, id: "rb-1" } }],
      },
    });
    fireEvent.click(logThisPick);

    expect(mockDraftPlayer).toHaveBeenCalledWith(expect.objectContaining({ id: "rb-1" }));
    expect(screen.queryByRole("dialog", { name: "Bijan Robinson detail" })).not.toBeInTheDocument();
    expect(screen.getByText("On the clock").closest("div")).toHaveFocus();
  });

  it("keeps the scorebug pick counter whole on a phone", () => {
    render(<DraftTrackerClient />);

    // The compact copy renders on a phone and the spaced copy above it; both
    // are in the document and the kit's two helpers pick one. The scorebug's
    // phone layout starts at the same 768px those helpers switch at.
    expect(screen.getByText("#2/150")).toHaveClass("ffb-only-phone");
    expect(screen.getByText("#2 / 150")).toHaveClass("ffb-not-phone");
    expect(screen.getByText("Next turn")).toHaveClass("ffb-only-phone");
    expect(screen.getByText("Pool").closest("div")).toHaveClass("ffb-not-phone");
  });

  it("expands the strip cards with their reasoning instead of a second card set", () => {
    const snapshotResult = mockUseFantasySnapshot();
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      snapshot: {
        ...snapshotResult.snapshot,
        overall: [
          ...snapshotResult.snapshot.overall,
          {
            id: "wr-1",
            name: "Ja'Marr Chase",
            team: "CIN",
            position: "WR",
            averageRank: 2,
            rankEcr: 2,
            rankAverage: 2.1,
            standardDeviation: 0.5,
            tier: 1,
            minRank: 1,
            maxRank: 3,
          },
        ],
      },
    });

    render(<DraftTrackerClient />);

    const toggle = screen.getByRole("button", { name: /Why these picks/i });
    expect(toggle).toHaveAttribute("aria-controls", "draft-decision-strip draft-decision-detail");
    // The column floor is the width a card needs to print a chip, a name, and
    // its Log button, so the cards the disclosure appends wrap to a new row
    // instead of squeezing the first three. The floor is 248px at the default
    // text size, which holds three cards in the list column at 1440. It is the
    // kit's strip rule, and a name it cannot hold takes a second line (the
    // route's own rule).
    expect(document.querySelector("#draft-decision-strip")).toHaveClass("ffb-strip", "ffb-dt-strip");
    expect(fs.readFileSync("src/components/fantasy/fantasy.css", "utf8")).toContain(
      `.ffb-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15.5rem), 1fr));`
    );
    expect(fs.readFileSync("src/components/fantasy/fantasy-draft.css", "utf8")).toMatch(
      /\.ffb-dt-strip \.ffb-strip-line > \.ffb-c-name \{[^}]*white-space: normal;/
    );
    expect(screen.queryByText(/^Board #1 · Tier 1/)).not.toBeInTheDocument();
    expect(screen.queryByText("Fills WR1")).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/^Board #1 · Tier 1/)).toBeVisible();
    expect(screen.getByText("Fills WR1")).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Log Bijan Robinson as pick 2" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Log Ja'Marr Chase as pick 2" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Log pick" })).not.toBeInTheDocument();
    expect(
      document.querySelector("#draft-decision-detail")?.querySelector('button[aria-label^="Log "]')
    ).toBeNull();
    expect(screen.getByRole("heading", { name: "What changes if you wait" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Log Ja'Marr Chase as pick 2" }));
    expect(mockDraftPlayer).toHaveBeenCalledTimes(1);
    expect(mockDraftPlayer).toHaveBeenCalledWith(expect.objectContaining({ id: "wr-1" }));
  });

  it("logs the top recommendation once and routes Undo to the active room", () => {
    const { undoLastPick } = mockUseDraftState();
    render(<DraftTrackerClient />);
    fireEvent.click(screen.getByRole("button", { name: "Log Bijan Robinson as pick 2" }));
    expect(mockDraftPlayer).toHaveBeenCalledTimes(1);
    expect(mockDraftPlayer).toHaveBeenCalledWith(expect.objectContaining({ id: "rb-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo pick" }));
    expect(undoLastPick).toHaveBeenCalledTimes(1);
  });

  it("keeps team names tied to draft slots and collapses the editor on request", () => {
    const { setTeamName } = mockUseDraftState();
    render(<DraftTrackerClient />);
    const toggle = screen.getByRole("button", { name: /Name the teams/ });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const name = screen.getByRole("textbox", { name: "Slot 1 (you)" });
    expect(name).toHaveAttribute("maxlength", "40");
    fireEvent.change(name, { target: { value: "Oakland" } });
    expect(setTeamName).toHaveBeenCalledWith(1, "Oakland");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(name).not.toBeInTheDocument();
  });

  it("reads notes at export time and keeps the latest confirmation visible for its full duration", () => {
    jest.useFakeTimers();
    try {
      render(<DraftTrackerClient />);
      localStorage.setItem(FANTASY_NOTES_STORAGE_KEY, JSON.stringify({ "picked-1": "Starter" }));
      fireEvent.click(screen.getByRole("button", { name: "Picks CSV" }));
      expect(mockExportDraftResults).toHaveBeenLastCalledWith("csv", expect.objectContaining({
        notes: { "picked-1": "Starter" },
      }));
      act(() => jest.advanceTimersByTime(2000));
      localStorage.setItem(FANTASY_NOTES_STORAGE_KEY, JSON.stringify({ "picked-1": "Bench" }));
      fireEvent.click(screen.getByRole("button", { name: "Recap CSV" }));
      expect(mockExportDraftResults).toHaveBeenLastCalledWith("recap-csv", expect.objectContaining({
        notes: { "picked-1": "Bench" },
      }));
      act(() => jest.advanceTimersByTime(3499));
      expect(screen.getByText("Exported team recap CSV.")).toBeVisible();
      act(() => jest.advanceTimersByTime(1));
      expect(screen.queryByText("Exported team recap CSV.")).toBeNull();
    } finally {
      jest.useRealTimers();
      localStorage.removeItem(FANTASY_NOTES_STORAGE_KEY);
    }
  });

  it("preserves the parked room through Resume and resets it only when starting over", () => {
    const { resetDraft, startDraft } = mockUseDraftState();
    render(<DraftTrackerClient />);
    const park = () => fireEvent.click(screen.getByRole("button", { name: "New room" }));
    park();
    fireEvent.click(screen.getByRole("button", { name: "Resume room" }));
    expect(screen.getByText("#2 / 150")).toBeVisible();
    expect(resetDraft).not.toHaveBeenCalled();
    expect(mockUpdateSettings).not.toHaveBeenCalled();
    park();
    fireEvent.click(screen.getByRole("button", { name: "Start mock draft" }));
    expect(resetDraft).toHaveBeenCalledTimes(1);
    expect(mockUpdateSettings).toHaveBeenCalledWith({ totalTeams: 12 });
    expect(resetDraft.mock.invocationCallOrder[0]).toBeLessThan(mockUpdateSettings.mock.invocationCallOrder[0]);
    expect(startDraft).toHaveBeenCalledTimes(1);
  });

  it("keeps fascia undo available after the final pick", () => {
    const draftStateResult = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...draftStateResult,
      draftState: {
        ...draftStateResult.draftState,
        settings: {
          ...draftStateResult.draftState.settings,
          totalTeams: 1,
          rounds: 1,
        },
        currentPick: 2,
        currentRound: 1,
        isActive: false,
      },
      isDraftComplete: true,
    });

    render(<DraftTrackerClient />);

    expect(screen.getByRole("button", { name: "Undo pick" })).toBeEnabled();
    // Nobody is on the clock and there is no next turn, so the bar is the
    // counter and the pool, and the counter's cell is the focus target.
    expect(screen.getByText("Done").closest("div")).toHaveAttribute("tabindex", "-1");
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(screen.queryByText("On the clock")).not.toBeInTheDocument();
    expect(screen.queryByText(/next turn/i)).not.toBeInTheDocument();
    expect(screen.getByText("Every pick is logged in this room. Start a new room to run it back.")).toBeVisible();
  });

  it("moves focus to the on-the-clock cell after Start draft", () => {
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getByRole("button", { name: "New room" }));
    const start = screen.getByRole("button", { name: "Start mock draft" });
    start.focus();
    fireEvent.click(start);

    // The setup screen left with its Start button, and focus did not fall to the page.
    expect(screen.queryByTestId("draft-setup-mock")).not.toBeInTheDocument();
    expect(screen.getByText("On the clock").closest("div")).toHaveFocus();
  });

  it("keeps one status line mounted from setup into the room, so Start draft announces inside a region already there", () => {
    render(<DraftTrackerClient />);
    const roomStatus = () =>
      screen.getAllByRole("status").find((status) => status.classList.contains("sr-only")) as HTMLElement;

    fireEvent.click(screen.getByRole("button", { name: "New room" }));
    const onSetup = roomStatus();
    expect(onSetup).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole("button", { name: "Start mock draft" }));

    // The same node, now carrying the room's sentence. The scorebug prints none of its own.
    expect(roomStatus()).toBe(onSetup);
    expect(onSetup).toHaveTextContent(/^Pick \d+ of \d+, round \d+\. /);
    expect(
      within(screen.getByRole("region", { name: "Live draft status" })).queryByRole("status")
    ).not.toBeInTheDocument();
  });

  it("asks the setup screen to take focus when New room opens it", () => {
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getByRole("button", { name: "New room" }));

    expect(screen.getByTestId("draft-setup-mock")).toHaveAttribute("data-focus-heading", "true");
  });

  it("moves focus to the on-the-clock cell when Redo disables itself", () => {
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({ ...state, canRedo: true });
    render(<DraftTrackerClient />);

    const redo = screen.getByRole("button", { name: "Redo pick" });
    redo.focus();
    // The redo empties the stack, so the next render disables the button it was pressed on.
    mockUseDraftState.mockReturnValue({ ...state, canRedo: false });
    fireEvent.click(redo);

    expect(redo).toBeDisabled();
    expect(screen.getByText("On the clock").closest("div")).toHaveFocus();
  });

  it("keeps focus on Redo while there is more to redo", () => {
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({ ...state, canRedo: true });
    render(<DraftTrackerClient />);

    const redo = screen.getByRole("button", { name: "Redo pick" });
    redo.focus();
    fireEvent.click(redo);

    expect(redo).toHaveFocus();
  });

  it("moves focus to the on-the-clock cell after an undo back to a pick", () => {
    const state = mockUseDraftState();
    const undoToPick = jest.fn();
    mockUseDraftState.mockReturnValue({ ...state, undoToPick });
    render(<DraftTrackerClient />);

    const sticker = screen.getByRole("button", { name: /, undo back to pick 1 / });
    sticker.focus();
    // The undo takes the pick, and its sticker, out of the room.
    mockUseDraftState.mockReturnValue({
      ...state,
      undoToPick,
      draftState: { ...state.draftState, picks: [], currentPick: 1 },
    });
    fireEvent.click(sticker);

    expect(undoToPick).toHaveBeenCalledWith(1);
    expect(screen.queryByRole("button", { name: /, undo back to pick / })).not.toBeInTheDocument();
    expect(screen.getByText("On the clock").closest("div")).toHaveFocus();
  });

  it("offers a way past the board that lands on the rail", () => {
    render(<DraftTrackerClient />);

    // Below 1200px the roster is drawn above the link, so its name says what it skips and not where it lands.
    const skip = screen.getByRole("link", { name: "Skip the board" });
    expect(document.querySelector(skip.getAttribute("href") as string)).toBe(
      screen.getByRole("complementary", { name: "Your draft" })
    );
    // It comes before the board, so a keyboard meets it first.
    expect(
      skip.compareDocumentPosition(screen.getByRole("region", { name: "Draft board" })) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(skip);

    expect(screen.getByRole("complementary", { name: "Your draft" })).toHaveFocus();
  });

  it("lays round two of a snake room out from the room's own order", () => {
    const state = mockUseDraftState();
    const picks = Array.from({ length: 10 }, (_, index) => ({
      pickNumber: index + 1,
      teamNumber: index + 1,
      round: 1,
      player: { id: `picked-${index + 1}`, adp: index + 1 },
    }));
    mockUseDraftState.mockReturnValue({
      ...state,
      draftState: { ...state.draftState, picks, currentPick: 11, currentRound: 2 },
      isUserPick: false,
      currentTeamNumber: 10,
    });

    render(<DraftTrackerClient />);

    // Pick 11 opens round two from the far end in a snake, so it is slot 10's.
    // A linear order would put it in slot 1.
    expect(screen.getByRole("img", { name: "Pick 11, slot 10, on the clock" })).toHaveClass("ffb-is-live");
    expect(screen.getByRole("img", { name: "Pick 20, slot 1, yours, open" })).toBeInTheDocument();
  });

  it("ends the announcement once after a name that ends in a full stop", () => {
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...state,
      draftState: {
        ...state.draftState,
        picks: [{ pickNumber: 1, teamNumber: 1, round: 1, player: { id: "jr-1", name: "Travis Etienne Jr.", adp: 1 } }],
      },
    });

    render(<DraftTrackerClient />);

    expect(
      screen.getAllByRole("status").find((status) => /Last pick:/.test(status.textContent ?? ""))
    ).toHaveTextContent(/Last pick: Travis Etienne Jr\.$/);
  });

  it("does not say the picks stay on the device when the browser cannot save", () => {
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...state,
      persistenceError: "This draft is running in this tab, but changes cannot be saved locally.",
      storageBlocked: true,
    });

    render(<DraftTrackerClient />);

    expect(screen.queryByText(/picks stay on this device/)).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Change league settings by starting a new room. Active drafts keep one fixed room configuration, and picks last only in this tab."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("Advisory clock only, nothing auto-picks at zero · picks last only in this tab")
    ).toBeInTheDocument();
    // The setup screen gets the same state for its preset note.
    fireEvent.click(screen.getByRole("button", { name: "New room" }));
    expect(screen.getByTestId("draft-setup-mock")).toHaveAttribute("data-storage-blocked", "true");
  });

  it("keeps the device lines when two tabs conflict, since saving still works", () => {
    const state = mockUseDraftState();
    mockUseDraftState.mockReturnValue({
      ...state,
      persistenceError: "This draft changed in another tab. I loaded the latest save. Try that action again.",
      storageBlocked: false,
    });

    render(<DraftTrackerClient />);

    expect(
      screen.getByText("Advisory clock only, nothing auto-picks at zero · picks stay on this device")
    ).toBeInTheDocument();
    expect(screen.queryByText(/picks last only in this tab/)).not.toBeInTheDocument();
  });

  it("keeps the device lines as they were when the browser saves", () => {
    render(<DraftTrackerClient />);

    expect(
      screen.getByText("Advisory clock only, nothing auto-picks at zero · picks stay on this device")
    ).toBeInTheDocument();
    expect(screen.queryByText(/picks last only in this tab/)).not.toBeInTheDocument();
  });

  it("gives the drawer the room's VORP fact for its league size", () => {
    mockSnapshotWithVorp(FRESH_AS_OF);
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getAllByRole("button", { name: "Open Bijan Robinson detail" })[0]);
    const drawer = screen.getByRole("dialog", { name: "Bijan Robinson detail" });

    // The room's VORP is read for a 10-team league, which is this room's size.
    expect(within(drawer).getByText("VORP · 10-team")).toBeInTheDocument();
    expect(within(drawer).getByText("VORP · 10-team").closest("div")).toHaveTextContent("54");
  });

  it("gives the drawer no VORP fact when the room has none", () => {
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getAllByRole("button", { name: "Open Bijan Robinson detail" })[0]);

    expect(within(screen.getByRole("dialog", { name: "Bijan Robinson detail" })).queryByText(/^VORP/)).not.toBeInTheDocument();
  });

  it("names the room's scoring on the drawer's points per game line", () => {
    const snapshotResult = mockUseFantasySnapshot();
    const [bijan] = snapshotResult.snapshot.overall;
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      snapshot: {
        ...snapshotResult.snapshot,
        overall: [
          {
            ...bijan,
            gameLog: { season: 2025, throughWeek: 18, games: 17, low: 3.2, median: 19.7, average: 18.1, high: 31.5 },
          },
        ],
      },
    });
    render(<DraftTrackerClient />);

    fireEvent.click(screen.getAllByRole("button", { name: "Open Bijan Robinson detail" })[0]);

    expect(within(screen.getByRole("dialog", { name: "Bijan Robinson detail" })).getByText(/2025 season · PPR · 17 games/)).toBeInTheDocument();
  });

  it("offers New room when a parked room's scoring has no overall board", () => {
    const snapshotResult = mockUseFantasySnapshot();
    mockUseFantasySnapshot.mockReturnValue({
      ...snapshotResult,
      snapshot: {
        ...snapshotResult.snapshot,
        overall: [],
        sliceMetadata: {
          overall: {
            ...snapshotResult.snapshot.sliceMetadata.overall,
            available: false,
            reason: "Published PPR overall rankings are unavailable in the current snapshot.",
          },
        },
      },
    });
    render(<DraftTrackerClient />);

    expect(screen.getByText("Draft tracker unavailable for this scoring format")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "New room" }));
    expect(screen.getByTestId("draft-setup-mock")).toBeVisible();
  });

  it("undoes nothing when a letter is typed outside a field", () => {
    const undoLastPick = jest.fn();
    mockUseDraftState.mockReturnValue({ ...mockUseDraftState(), undoLastPick });
    render(<DraftTrackerClient />);

    fireEvent.keyDown(document, { key: "u" });

    expect(undoLastPick).not.toHaveBeenCalled();
  });
});

describe("waitCellReading", () => {
  const survivor = {
    player: { id: "rb-1", name: "Bijan Robinson", team: "ATL", position: "RB", averageRank: 1 },
    expertRank: 1,
    replacementDrop: 0,
  };
  const reading = (rankCost: number, pointsDrop: number | null) =>
    waitCellReading({
      wait: {
        kind: "measured",
        nextPick: 20,
        survivor: { ...survivor, rankCost, pointsDrop },
        plausibleSurvivor: null,
        saferSurvivor: null,
        coverage: "supported",
      },
    } as unknown as Parameters<typeof waitCellReading>[0]);

  it("says the best option likely lasts where the drop is zero, with no signed zero", () => {
    expect(reading(0, 0)).toMatchObject({
      value: "Likely lasts",
      sub: "B. Robinson reaches #20 at the market midpoint",
    });
    expect(reading(0, null).value).toBe("Likely lasts");
  });

  it("keeps the signed cost for a real drop", () => {
    expect(reading(3, 12.4).value).toBe("−12 pts");
    expect(reading(3, 0.4).value).toBe("−0.4 pts");
    expect(reading(3, null).value).toBe("−3 spots");
  });
});
