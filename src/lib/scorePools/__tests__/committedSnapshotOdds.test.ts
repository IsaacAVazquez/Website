import { scorePoolsSnapshot } from "@/data/scorePoolsSnapshot";
import type { ScorePoolsSnapshot, SnapshotOddsEntry } from "@/types/scorePools";
import { createPool } from "../persistence";
import { analyzePoolFixtures } from "../poolAnalysis";

// Function declarations, since jest.mock runs above everything else here.
function odds(overrides: Partial<SnapshotOddsEntry> = {}): SnapshotOddsEntry {
  return {
    fetchedAt: "2026-08-01T09:00:00.000Z",
    bookmaker: "pinnacle",
    manual: false,
    moneyline: { home: 2.1, draw: 3.4, away: 3.5 },
    totals: { line: 2.5, over: 1.9, under: 1.95 },
    ...overrides,
  };
}

function mockCommitted(): ScorePoolsSnapshot {
  const later = "2026-08-01T15:00:00.000Z";
  const histories: Record<string, SnapshotOddsEntry[]> = {
    "bad-latest": [
      odds(),
      odds({ fetchedAt: later, moneyline: { home: 0, draw: 3.4, away: 3.5 } }),
    ],
    "bad-draw": [odds({ moneyline: { home: 2.1, draw: 1, away: 3.5 } })],
    "bad-totals": [odds({ totals: { line: 2.5, over: 0, under: 1.95 } })],
  };
  return {
    generatedAt: later,
    leagues: [
      {
        key: "epl",
        name: "Premier League",
        sport: "soccer",
        season: "2026",
        sources: { fixtures: "API-Football", odds: "The Odds API" },
        generatedAt: later,
        sample: false,
        notes: [],
        standings: [],
        fixtures: Object.entries(histories).map(([id, history]) => ({
          id,
          kickoff: "2026-08-02T19:00:00.000Z",
          homeTeam: "Alpha",
          awayTeam: "Beta",
          stage: null,
          round: null,
          knockout: false,
          status: "scheduled",
          result: null,
          lineupsConfirmed: null,
          injuryNotes: [],
          odds: history,
        })),
      },
    ],
  };
}

jest.mock("@/data/scorePoolsSnapshot.json", () => mockCommitted());

it("prices the pick sheet when the committed snapshot holds a bad price", () => {
  const [league] = scorePoolsSnapshot.leagues;

  const { analyzed, missingOdds } = analyzePoolFixtures(
    league.fixtures,
    league,
    createPool("epl", "Office"),
    "2026-08-01T15:00:00.000Z",
  );

  expect(missingOdds.map(({ id }) => id)).toEqual(["bad-draw"]);
  const [badLatest, badTotals] = analyzed.map(({ analysis }) => analysis);
  // The older entry is used under its own timestamp, never the dropped one's.
  expect(badLatest.market.fetchedAt).toBe("2026-08-01T09:00:00.000Z");
  expect(badTotals.market.totalsLine).toBeNull();
  expect(badTotals.recheck).toEqual(
    expect.arrayContaining([expect.stringContaining("No totals market was available")]),
  );
});
