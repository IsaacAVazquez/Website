import { act, renderHook, waitFor } from "@testing-library/react";
import {
  calculateDraftOrder,
  FANTASY_DRAFT_STORAGE_KEY,
  useDraftState,
} from "../useDraftState";
import { formulaCells } from "@/lib/__tests__/fixtures/spreadsheetCells";

const SAMPLE_PLAYER = {
  id: "player-1",
  name: "Bijan Robinson",
  team: "ATL",
  position: "RB" as const,
  averageRank: 1,
  projectedPoints: 275,
  standardDeviation: 1.2,
  expertRanks: [1],
};

const playerAt = (index: number) => ({
  ...SAMPLE_PLAYER,
  id: `player-${index}`,
  name: `Player ${index}`,
});

describe("useDraftState", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("calculates snake order correctly", () => {
    expect(calculateDraftOrder(1, 4, "snake")).toBe(1);
    expect(calculateDraftOrder(4, 4, "snake")).toBe(4);
    expect(calculateDraftOrder(5, 4, "snake")).toBe(4);
    expect(calculateDraftOrder(8, 4, "snake")).toBe(1);
    expect(calculateDraftOrder(9, 4, "snake")).toBe(1);
  });

  it("advances picks as players are logged", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.updateSettings({
        totalTeams: 4,
        rounds: 3,
        userTeam: 2,
      });
    });

    act(() => {
      result.current.draftPlayer(SAMPLE_PLAYER);
    });

    expect(result.current.draftState.picks).toHaveLength(1);
    expect(result.current.draftState.picks[0].teamNumber).toBe(1);
    expect(result.current.draftState.currentPick).toBe(2);
    expect(result.current.currentTeamNumber).toBe(2);
  });

  it("keeps the final pick in the configured final round", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.updateSettings({ totalTeams: 4, rounds: 1 });
    });
    act(() => {
      for (let index = 1; index <= 4; index += 1) {
        result.current.draftPlayer(playerAt(index));
      }
    });

    expect(result.current.draftState.picks).toHaveLength(4);
    expect(result.current.draftState.currentPick).toBe(5);
    expect(result.current.draftState.currentRound).toBe(1);
    expect(result.current.draftState.isActive).toBe(false);
  });

  it("quotes CSV fields that contain commas", async () => {
    // Capture the CSV payload from the Blob constructor — jsdom's Blob here
    // does not implement text(), and the download path (createObjectURL/click)
    // needs stubbing in the test DOM.
    const csvParts: string[] = [];
    const OriginalBlob = global.Blob;
    class MockBlob {
      constructor(parts: BlobPart[]) {
        csvParts.push(parts.map(String).join(""));
      }
    }
    global.Blob = MockBlob as unknown as typeof Blob;
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => "blob:mock") as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = jest.fn() as unknown as typeof URL.revokeObjectURL;
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      const { result } = renderHook(() => useDraftState());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));

      act(() => {
        result.current.draftPlayer({
          ...SAMPLE_PLAYER,
          id: "player-comma",
          name: "Smith, Jr.",
          tier: 2,
          minRank: 1,
          maxRank: 3,
          rankEcr: 1,
        });
      });

      // A scraped name and a note that would each run as a formula.
      act(() => {
        result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "player-formula", name: '=HYPERLINK("https://example.com")', adp: 1 });
      });

      act(() => {
        result.current.exportDraftResults("csv", { notes: { "player-formula": "Sleeper;=1+1" } });
      });

      const csvText = csvParts[0];
      expect(csvText).toContain("'=HYPERLINK");
      expect(formulaCells(csvText)).toEqual([]);

      // UTF-8 BOM so Excel on Windows reads accented names correctly.
      expect(csvText.startsWith("\uFEFF")).toBe(true);
      expect(csvText).toContain('"Smith, Jr."');
      // RFC 4180 CRLF row endings, and the comma inside the quoted name must
      // not create an extra column.
      const dataRow = csvText.split("\r\n")[1];
      expect(dataRow.startsWith("1,1,Team 1,\"Smith, Jr.\",RB,ATL,1,Tier 2,1-3")).toBe(true);
    } finally {
      global.Blob = OriginalBlob;
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy.mockRestore();
    }
  });

  it("redoes the most recently undone pick", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.draftPlayer(SAMPLE_PLAYER);
    });
    act(() => {
      result.current.undoLastPick();
    });

    expect(result.current.draftState.picks).toHaveLength(0);
    expect(result.current.canRedo).toBe(true);

    act(() => {
      result.current.redoLastPick();
    });

    expect(result.current.draftState.picks).toHaveLength(1);
    expect(result.current.draftState.picks[0].player.name).toBe("Bijan Robinson");
    expect(result.current.canRedo).toBe(false);
  });

  it("keeps a redone final pick in the configured final round", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.updateSettings({ totalTeams: 4, rounds: 1 });
    });
    act(() => {
      for (let index = 1; index <= 4; index += 1) {
        result.current.draftPlayer(playerAt(index));
      }
    });
    act(() => {
      result.current.undoLastPick();
    });
    act(() => {
      result.current.redoLastPick();
    });

    expect(result.current.draftState.picks).toHaveLength(4);
    expect(result.current.draftState.currentPick).toBe(5);
    expect(result.current.draftState.currentRound).toBe(1);
    expect(result.current.draftState.isActive).toBe(false);
  });

  it("clears the redo stack when a fresh pick branches the timeline", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.draftPlayer(SAMPLE_PLAYER);
    });
    act(() => {
      result.current.undoLastPick();
    });
    act(() => {
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "other", name: "Other Player" });
    });

    expect(result.current.canRedo).toBe(false);
    expect(result.current.draftState.undoHistory).toHaveLength(0);
  });

  it("undoes back to a target pick in one step", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "a", name: "A" });
    });
    act(() => {
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "b", name: "B" });
    });
    act(() => {
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "c", name: "C" });
    });

    expect(result.current.draftState.picks).toHaveLength(3);

    act(() => {
      result.current.undoToPick(2);
    });

    expect(result.current.draftState.picks).toHaveLength(1);
    expect(result.current.draftState.currentPick).toBe(2);
    // Next redo restores the lowest removed pick first.
    act(() => {
      result.current.redoLastPick();
    });
    expect(result.current.draftState.picks[1].player.name).toBe("B");
  });

  it("renames a team and resolves it through getTeamName", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.setTeamName(2, "The Commish");
    });

    expect(result.current.getTeamName(2)).toBe("The Commish");
    expect(result.current.getTeamName(3)).toBe("Team 3");
  });

  it("preserves custom team names through multi-pick undo and reset", () => {
    const { result } = renderHook(() => useDraftState());

    act(() => {
      result.current.setTeamName(1, "First and Long");
      result.current.setTeamName(2, "The Commish");
    });
    act(() => {
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "a", name: "A" });
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "b", name: "B" });
      result.current.draftPlayer({ ...SAMPLE_PLAYER, id: "c", name: "C" });
    });

    act(() => {
      result.current.undoToPick(2);
    });

    expect(result.current.getTeamName(1)).toBe("First and Long");
    expect(result.current.getTeamName(2)).toBe("The Commish");

    act(() => {
      result.current.resetDraft();
    });

    expect(result.current.draftState.picks).toHaveLength(0);
    expect(result.current.getTeamName(1)).toBe("First and Long");
    expect(result.current.getTeamName(2)).toBe("The Commish");

    act(() => {
      // DraftSetup saves the complete settings object again before it starts.
      result.current.updateSettings({ ...result.current.draftState.settings });
      result.current.startDraft();
    });

    expect(result.current.draftState.isActive).toBe(true);
    expect(result.current.getTeamName(1)).toBe("First and Long");
    expect(result.current.getTeamName(2)).toBe("The Commish");
  });

  it("persists the draft to localStorage", async () => {
    const { result, unmount } = renderHook(() => useDraftState());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    act(() => {
      result.current.draftPlayer(SAMPLE_PLAYER);
    });

    expect(JSON.parse(localStorage.getItem(FANTASY_DRAFT_STORAGE_KEY) || "{}").picks).toHaveLength(1);

    unmount();

    const { result: restoredResult } = renderHook(() => useDraftState());
    await waitFor(() => expect(restoredResult.current.isLoaded).toBe(true));

    expect(restoredResult.current.draftState.picks).toHaveLength(1);
    expect(restoredResult.current.draftState.picks[0].player.name).toBe("Bijan Robinson");
  });
});
