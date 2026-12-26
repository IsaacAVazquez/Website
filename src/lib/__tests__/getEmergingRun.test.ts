import { getEmergingRun } from "@/lib/draftAnalytics";
import type { DraftPick, Player, Position } from "@/types";

function pick(pickNumber: number, position: Position): DraftPick {
  const player = {
    id: `p-${pickNumber}`,
    name: `Player ${pickNumber}`,
    team: "FA",
    position,
    averageRank: pickNumber,
    standardDeviation: 1,
  } as Player;
  return {
    pickNumber,
    round: Math.ceil(pickNumber / 10),
    teamNumber: ((pickNumber - 1) % 10) + 1,
    player,
    timestamp: new Date(),
  };
}

describe("getEmergingRun", () => {
  const inARow = (from: number, positions: Position[]) =>
    positions.map((position, index) => pick(from + index, position));

  it("flags a position one pick short of a run", () => {
    expect(getEmergingRun(inARow(5, ["RB", "WR", "RB", "RB", "WR", "RB"]), 11)).toEqual({
      position: "RB",
      count: 4,
    });
  });

  it("leaves a full run to the hard signal", () => {
    expect(getEmergingRun(inARow(5, ["RB", "RB", "RB", "WR", "RB", "RB"]), 11)).toBeNull();
  });

  it("says nothing while a run that just ended passes back through four", () => {
    expect(getEmergingRun(inARow(1, ["WR", "RB", "RB", "RB", "RB", "RB", "WR", "WR"]), 9)).toBeNull();
  });

  it("reads only the last six picks", () => {
    expect(getEmergingRun(inARow(1, ["RB", "RB", "RB", "RB", "WR", "QB", "WR", "TE"]), 9)).toBeNull();
  });

  it("returns null for three picks in six", () => {
    expect(getEmergingRun(inARow(5, ["RB", "WR", "RB", "WR", "RB", "TE"]), 11)).toBeNull();
  });
});
