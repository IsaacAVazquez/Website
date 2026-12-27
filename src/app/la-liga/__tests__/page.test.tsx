import { render } from "@testing-library/react";
import { LaLigaClient } from "../la-liga-client";
import LaLigaPage from "../page";

jest.mock("../la-liga-client", () => ({ LaLigaClient: jest.fn(() => null) }));
jest.mock("@/data/laLigaSnapshot", () => {
  const teams = ["FCB", "RMA", "ATH", "ATM", "VIL", "BET", "CEL", "GIR", "VAL", "ALA"]
    .map((tla, i) => ({ id: String(100 + i), tla }));
  return {
    laLigaSnapshot: {
      teams,
      clubs: teams.map((team) => ({ id: team.tla.toLowerCase() })),
      updatedAt: "2026-12-01",
      recentFixtures: [],
      upcomingFixtures: [],
      teamSnapshots: Object.fromEntries(teams.slice(0, -1).map((team) => [team.tla.toLowerCase(), {
        team, recentFixtures: [], upcomingFixtures: [],
        form: { sequence: ["L", "D", "W", "W", "D", "L"] },
      }])),
    },
  };
});

async function loadPage(view: string, club: string) {
  jest.mocked(LaLigaClient).mockClear();
  render(await LaLigaPage({ searchParams: Promise.resolve({ view, club }) }));
  return jest.mocked(LaLigaClient).mock.calls[0][0];
}

it.each([
  ["title-race", "102", "ATH"],
  ["title-race", "VAL", "FCB"],
  ["relegation", "fcb", "BET"],
  ["relegation", "VaL", "VAL"],
  ["europe", "missing", "FCB"],
] as const)("preloads the visible club for view %s and link %s", async (view, club, expected) => {
  const props = await loadPage(view, club);
  expect(props.initialTeamSnapshot?.team?.tla).toBe(expected);
});

it("sends the short form history for every available club without shipping the entire detail dictionary", async () => {
  const props = await loadPage("table", "rma");
  expect(props.summary).not.toHaveProperty("teamSnapshots");
  expect(Object.keys(props.formByClub!)).toHaveLength(9);
  expect(props.formByClub?.fcb).toEqual(["D", "W", "W", "D", "L"]);
});

it("leaves details empty when the linked club has no snapshot", async () => {
  const props = await loadPage("table", "ala");
  expect(props.initialTeamSnapshot).toBeNull();
  expect(props.summary.clubs).toHaveLength(10);
});
