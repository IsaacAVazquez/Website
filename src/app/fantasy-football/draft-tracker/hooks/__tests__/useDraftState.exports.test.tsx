import { act, renderHook } from "@testing-library/react";
import { downloadFile } from "@/lib/downloadFile";
import { formulaCells } from "@/lib/__tests__/fixtures/spreadsheetCells";
import { FANTASY_DRAFT_STORAGE_KEY, useDraftState } from "../useDraftState";

jest.mock("@/lib/downloadFile", () => ({ downloadFile: jest.fn() }));

const first = {
  id: "first", name: "First pick", team: "ATL", position: "RB" as const,
  averageRank: 10, projectedPoints: 200, standardDeviation: 2, expertRanks: [8, 12],
};
const second = { ...first, id: "second", name: "Second pick", position: "QB" as const, averageRank: 1 };

function room() {
  const { result } = renderHook(() => useDraftState());
  act(() => {
    result.current.updateSettings({ totalTeams: 4, draftType: "linear", rounds: 3 });
    result.current.setTeamName(1, "First, Inc.");
    result.current.draftPlayer(first);
    result.current.draftPlayer(second);
  });
  return result;
}

beforeEach(() => {
  localStorage.clear();
  jest.mocked(downloadFile).mockClear();
});

it("exports only drafted teams in market value order with their own position counts", () => {
  const result = room();
  result.current.exportDraftResults("recap-csv");
  const [filename, text, type] = jest.mocked(downloadFile).mock.calls[0];
  expect(filename).toBe(`draft-recap-${result.current.draftState.draftId}.csv`);
  expect(type).toBe("text/csv;charset=utf-8");
  const [header, best, next, ...empty] = text.split("\r\n");
  expect(header).toMatch(/^\uFEFFTeam,Net Market Value/);
  expect(best).toMatch(/^Team 2,1,.*?,1,0,0,0,0,0$/);
  expect(next).toMatch(/^"First, Inc.",-9,.*?,0,1,0,0,0,0$/);
  expect(empty).toEqual([]);
});

it("keeps formula-like team names inert and leaves private pick notes out of the recap", () => {
  const result = room();
  act(() => result.current.setTeamName(2, "=1+1"));
  result.current.exportDraftResults("recap-csv", { notes: { first: "private assessment" } });
  const [, csv] = jest.mocked(downloadFile).mock.calls[0];
  expect(csv).toContain("'=1+1");
  expect(formulaCells(csv)).toEqual([]);
  expect(csv).not.toContain("private assessment");
});

it("reconciles the JSON rosters and analytics with supplied picks without editing the saved room", () => {
  const result = room();
  const { draftId, picks, settings } = result.current.draftState;
  const saved = localStorage.getItem(FANTASY_DRAFT_STORAGE_KEY);
  const revised = { ...picks[0], player: { ...first, position: "TE" as const, averageRank: 3 } };
  result.current.exportDraftResults("json", { picks: [revised], notes: { first: "private assessment" } });
  const [filename, json, type] = jest.mocked(downloadFile).mock.calls[0];
  expect(filename).toBe(`draft-results-${draftId}.json`);
  expect(type).toBe("application/json");
  const data = JSON.parse(json);
  expect(data).toMatchObject({ draftId, settings });
  expect(data.picks).toEqual([{ ...revised, timestamp: revised.timestamp.toISOString() }]);
  expect(data.teams[0].picks).toEqual(data.picks);
  expect(data.teams[0].positionCounts).toMatchObject({ TE: 1, RB: 0 });
  expect(data.teams[1].picks).toEqual([]);
  expect(data.analytics.teamStrengths).toEqual([expect.objectContaining({ teamNumber: 1, valueTotal: -2 })]);
  expect(json).not.toContain("private assessment");
  expect(localStorage.getItem(FANTASY_DRAFT_STORAGE_KEY)).toBe(saved);
  expect(result.current.draftState.picks).toHaveLength(2);
});

it("excludes undone players from both exports and restores them after redo", () => {
  const result = room();
  act(() => result.current.undoLastPick());
  result.current.exportDraftResults("recap-csv");
  result.current.exportDraftResults("json");
  const calls = jest.mocked(downloadFile).mock.calls;
  expect(calls[0][1]).not.toContain("Team 2,");
  expect(calls[1][1]).not.toContain(second.name);
  act(() => result.current.redoLastPick());
  result.current.exportDraftResults("json");
  expect(JSON.parse(calls[2][1]).teams[1].picks[0].player.id).toBe(second.id);
});

it("keeps the same first team each round in a linear draft", () => {
  const result = room();
  act(() => {
    for (let n = 3; n <= 5; n++) result.current.draftPlayer({ ...first, id: String(n) });
  });
  result.current.exportDraftResults("json");
  const [, json] = jest.mocked(downloadFile).mock.calls[0];
  const { picks, teams } = JSON.parse(json);
  expect(picks[4]).toMatchObject({ round: 2, pickNumber: 5, teamNumber: 1 });
  expect(teams[0].positionCounts.RB).toBe(2);
  expect(teams[3].positionCounts.RB).toBe(1);
});
