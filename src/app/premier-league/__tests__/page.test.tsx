import { render } from "@testing-library/react";
import { premierLeagueSnapshot } from "@/data/premierLeagueSnapshot";
import { getPremierLeagueTeamSnapshot } from "@/lib/premierLeagueSnapshot";
import { PremierLeagueClient } from "../premier-league-client";
import PremierLeaguePage from "../page";

jest.mock("../premier-league-client", () => ({ PremierLeagueClient: jest.fn(() => null) }));
jest.mock("@/lib/premierLeagueSnapshot", () => {
  const real = jest.requireActual("@/lib/premierLeagueSnapshot");
  return { ...real, getPremierLeagueTeamSnapshot: jest.fn(real.getPremierLeagueTeamSnapshot) };
});
jest.mock("@/data/premierLeagueSnapshot", () => {
  const teams = [{ id: "57" }, { id: "58" }, { id: "59" }];
  const fixtures = Array.from({ length: 10 }, (_, i) => ({ id: String(i) }));
  return {
    premierLeagueSnapshot: {
      summary: {
        teams,
        standings: [teams[1], teams[0], teams[2]].map((team) => ({ team })),
        generatedAt: "2026-12-02T00:00:00Z",
        recentFixtures: fixtures,
        upcomingFixtures: fixtures,
      },
      teamSnapshots: Object.fromEntries(teams.slice(0, 2).map((team) => [team.id, {
        team, recentFixtures: fixtures, upcomingFixtures: fixtures,
        form: { sequence: ["W", "L", "D", "W", "D", "L"] },
      }])),
    },
  };
});

beforeEach(() => { jest.clearAllMocks(); });
afterEach(() => { jest.restoreAllMocks(); });

async function loadPage(team?: string) {
  render(await PremierLeaguePage({ searchParams: Promise.resolve({ team }) }));
  return jest.mocked(PremierLeagueClient).mock.calls[0][0];
}

it("preloads the linked team and limits the fixtures sent to the browser", async () => {
  const props = await loadPage(" 57 ");
  expect(props.initialTeamSnapshot?.team?.id).toBe("57");
  expect(props.initialTeamSnapshot?.recentFixtures).toHaveLength(5);
  expect(props.summary.upcomingFixtures).toHaveLength(8);
});

it.each([undefined, "999", "57x"])("uses the standings leader for a missing or unknown team %s", async (team) => {
  expect((await loadPage(team)).initialTeamSnapshot?.team?.id).toBe("58");
});

it("retains the standings when the selected team has no detail file", async () => {
  const props = await loadPage("59");
  expect(props.initialTeamSnapshot).toBeNull();
  expect(props.summary.standings).toHaveLength(3);
});

it("skips team loading before standings are published", async () => {
  jest.replaceProperty(premierLeagueSnapshot.summary, "standings", []);
  expect((await loadPage()).initialTeamSnapshot).toBeNull();
  expect(getPremierLeagueTeamSnapshot).not.toHaveBeenCalled();
});

it("presents only the latest five results oldest first without changing the snapshot", async () => {
  const props = await loadPage();
  expect(props.formByTeam?.["57"]).toEqual(["D", "W", "D", "L", "W"]);
  expect(premierLeagueSnapshot.teamSnapshots["57"].form.sequence).toEqual(["W", "L", "D", "W", "D", "L"]);
});
