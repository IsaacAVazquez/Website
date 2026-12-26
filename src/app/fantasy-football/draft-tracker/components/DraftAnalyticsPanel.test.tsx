import React from "react";
import { render, screen } from "@testing-library/react";

import { DraftAnalyticsPanel } from "./DraftAnalyticsPanel";
import { computeDraftAnalytics } from "@/lib/draftAnalytics";
import type { DraftPick, Player, TeamRoster } from "@/types";

function makePlayer(
  partial: Partial<Player> & Pick<Player, "id" | "name" | "position">
): Player {
  return {
    team: "SF",
    averageRank: 1,
    standardDeviation: 1,
    ...partial,
  } as Player;
}

function makePick(overrides: Partial<DraftPick> & { player: Player }): DraftPick {
  return {
    pickNumber: 1,
    round: 1,
    teamNumber: 1,
    timestamp: new Date("2026-08-30T00:00:00Z"),
    ...overrides,
  };
}

function makeRoster(teamNumber: number, picks: DraftPick[]): TeamRoster {
  const positionCounts = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0, DST: 0 };
  for (const pick of picks) {
    const position = pick.player.position as keyof typeof positionCounts;
    if (position in positionCounts) {
      positionCounts[position] += 1;
    }
  }
  return { teamNumber, picks, positionCounts };
}

describe("DraftAnalyticsPanel", () => {
  it("shows an honest empty state while the draft is live and uneventful", () => {
    render(
      <DraftAnalyticsPanel
        analytics={computeDraftAnalytics([], [])}
        picks={[]}
        currentPick={1}
        isDraftComplete={false}
        userTeamNumber={1}
        adpAvailable
      />
    );

    expect(screen.getByText("Draft signals")).toBeVisible();
    expect(screen.getByText(/Nothing unusual yet/)).toBeVisible();
  });

  it("surfaces the latest steal, then a position one pick short of a run, then the run", () => {
    const picks = [
      makePick({ pickNumber: 25, round: 3, player: makePlayer({ id: "s1", name: "Bargain Back", position: "RB", adp: 10 }) }),
      ...[26, 27, 28, 29].map((pickNumber) =>
        makePick({
          pickNumber,
          round: 3,
          player: makePlayer({ id: `rb${pickNumber}`, name: `Back ${pickNumber}`, position: "RB", adp: pickNumber }),
        })
      ),
    ];
    const panel = (logged: DraftPick[]) => (
      <DraftAnalyticsPanel
        analytics={computeDraftAnalytics(logged, [])}
        picks={logged}
        currentPick={25 + logged.length}
        isDraftComplete={false}
        userTeamNumber={1}
        adpAvailable
      />
    );

    const { rerender } = render(panel(picks.slice(0, 4)));
    expect(screen.getByText("Bargain Back")).toBeVisible();
    expect(screen.getByText(/Steal \+15/)).toBeVisible();
    expect(screen.getByText("RBs starting to go")).toBeVisible();
    expect(screen.queryByText(/run in progress/)).not.toBeInTheDocument();

    rerender(panel(picks));
    expect(screen.getByText("RB run in progress")).toBeVisible();
    expect(screen.getByText(/^5 RBs gone since pick 25\./)).toBeVisible();
    expect(screen.queryByText("RBs starting to go")).not.toBeInTheDocument();
  });

  it("renders the full recap without turning market deltas into letter grades", () => {
    const teamOnePicks = [
      makePick({ pickNumber: 20, round: 2, teamNumber: 1, player: makePlayer({ id: "v1", name: "Steal One", position: "RB", adp: 5 }) }),
    ];
    const teamTwoPicks = [
      makePick({ pickNumber: 3, round: 1, teamNumber: 2, player: makePlayer({ id: "r1", name: "Reach One", position: "WR", adp: 40 }) }),
    ];
    const picks = [...teamOnePicks, ...teamTwoPicks];
    const teams = [makeRoster(1, teamOnePicks), makeRoster(2, teamTwoPicks)];

    render(
      <DraftAnalyticsPanel
        analytics={computeDraftAnalytics(picks, teams)}
        picks={picks}
        currentPick={3}
        isDraftComplete
        userTeamNumber={1}
        adpAvailable
      />
    );

    expect(screen.getByText("How the room drafted")).toBeVisible();
    expect(screen.getByText("Biggest steal")).toBeVisible();
    expect(screen.getByText("Steal One")).toBeVisible();
    expect(screen.getByText("Biggest reach")).toBeVisible();
    expect(screen.getByText("Reach One")).toBeVisible();
    expect(screen.getByText("Team 1 (you)")).toBeVisible();
    expect(screen.getByText("+15")).toBeVisible();
    // A negative prints with the minus sign the boards use, not a hyphen.
    expect(screen.getByText("\u221237")).toBeVisible();
    expect(screen.queryByText("A+")).not.toBeInTheDocument();
  });

  it("discloses the consensus-only baseline when the snapshot has no ADP", () => {
    render(
      <DraftAnalyticsPanel
        analytics={computeDraftAnalytics([], [])}
        picks={[]}
        currentPick={1}
        isDraftComplete={false}
        userTeamNumber={1}
        adpAvailable={false}
      />
    );

    expect(screen.getByText(/The current snapshot has no usable ADP source/)).toBeVisible();
  });

  it("distinguishes a stale ADP source from a missing one", () => {
    render(
      <DraftAnalyticsPanel
        analytics={computeDraftAnalytics([], [])}
        picks={[]}
        currentPick={1}
        isDraftComplete={false}
        userTeamNumber={1}
        adpAvailable={false}
        adpUnavailableReason="stale"
      />
    );

    expect(screen.getByText(/The mock-draft ADP source is stale/)).toBeVisible();
  });

  it("excludes prior-season ADP from calculated draft signals", () => {
    render(
      <DraftAnalyticsPanel
        analytics={computeDraftAnalytics([], [])}
        picks={[]}
        currentPick={1}
        isDraftComplete={false}
        userTeamNumber={1}
        adpAvailable={false}
        adpUnavailableReason="reference"
      />
    );

    expect(screen.getByText(/prior-season ADP.*excluded from these calculations/i)).toBeVisible();
  });
});
