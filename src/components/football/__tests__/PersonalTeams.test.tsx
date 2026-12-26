import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { PersonalTeams } from "../PersonalTeams";
import {
  resetBrowserStorageMemory,
  writeBrowserStorageJson,
} from "@/lib/browserStorage";

const team = {
  id: "1",
  name: "Example",
  conference: "East",
  rank: 2,
  wins: 4,
  losses: 1,
  ties: 0,
};
beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
});
const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});
it("retains favorites and shows their returned schedule ahead of standings changes", async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      upcomingFixtures: [
        {
          id: "game",
          // A week out from the real clock, since the schedule download drops past fixtures.
          utcDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          status: "SCHEDULED",
          homeTeam: { shortName: "Example" },
          awayTeam: { shortName: "Visitor" },
        },
      ],
    }),
  } as Response);
  global.fetch = fetchMock;
  render(
    <PersonalTeams
      league="nba"
      season="2026"
      sourceAt="2026-10-23T12:00:00Z"
      teams={[team]}
      onOpen={jest.fn()}
    />,
  );
  fireEvent.click(screen.getByText("My teams and standings changes"));
  fireEvent.change(screen.getByLabelText("Favorite team"), {
    target: { value: "1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save favorite team" }));
  await waitFor(() =>
    expect(screen.getByText(/Visitor at Example/)).toBeVisible(),
  );
  expect(JSON.parse(localStorage.getItem("nba-favorite-teams-v1")!)).toEqual([
    "1",
  ]);
  expect(fetchMock).toHaveBeenCalledWith("/api/nba/teams/1", expect.anything());
  expect(
    screen.getByRole("button", { name: "Download Example schedule" }),
  ).toBeVisible();
});
it("compares only a preceding observation from the same season", () => {
  act(() =>
    writeBrowserStorageJson("nfl-observed-standings-v1", [
      {
        season: "2026",
        sourceAt: "2026-10-20T12:00:00Z",
        teams: [{ ...team, rank: 4, wins: 2 }],
      },
    ]),
  );
  render(
    <PersonalTeams
      league="nfl"
      season="2026"
      sourceAt="2026-10-23T12:00:00Z"
      teams={[team]}
      onOpen={jest.fn()}
    />,
  );
  fireEvent.click(screen.getByText("My teams and standings changes"));
  expect(
    screen.getByRole("region", { name: "Standings changes" }),
  ).toHaveTextContent("Up 2");
  expect(
    JSON.parse(localStorage.getItem("nfl-observed-standings-v1")!),
  ).toHaveLength(2);
});

it("reads MLB's upcomingGames and labels division rank", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ upcomingGames: [{ id: "next", utcDate: "2027-04-01T20:00:00Z", status: "SCHEDULED", homeTeam: { shortName: "Example" }, awayTeam: { shortName: "Visitors" } }] }) });
  writeBrowserStorageJson("mlb-favorite-teams-v1", ["1"]);
  render(<PersonalTeams league="mlb" season="2027" sourceAt="2027-03-25T12:00:00Z" teams={[team]} onOpen={jest.fn()} />);
  await waitFor(() => expect(screen.getByText(/Visitors at Example/)).toBeVisible());
  expect(screen.getByText(/Division rank/)).toBeVisible();
});

it("keeps missing favorite teams visible and removable", () => {
  writeBrowserStorageJson("premier-league-favorite-teams-v1", ["missing"]);
  render(<PersonalTeams league="premier-league" season="2026" sourceAt="2026-10-26T12:00:00Z" teams={[team]} onOpen={jest.fn()} />);
  fireEvent.click(screen.getByText("My teams and standings changes"));
  expect(screen.getByText(/missing.*unavailable in this snapshot/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Remove favorite missing" }));
  expect(localStorage.getItem("premier-league-favorite-teams-v1")).toBe("[]");
});

it("says which team it saved or removed outside the panel, and keeps focus on a control", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ upcomingFixtures: [] }) });
  render(<PersonalTeams league="nba" season="2026" sourceAt="2026-10-23T12:00:00Z" teams={[team, { ...team, id: "2", name: "Zebras" }]} onOpen={jest.fn()} />);
  const summary = screen.getByText("My teams and standings changes");
  const status = screen.getAllByRole("status").at(-1) as HTMLElement;
  const picker = screen.getByLabelText("Favorite team");
  const press = (name: string) => {
    const button = screen.getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
  };
  // The panel closes with the last team, so a line inside it would go unread.
  expect(status.closest("details")).toBeNull();
  fireEvent.click(summary);

  fireEvent.change(picker, { target: { value: "1" } });
  press("Save favorite team");
  expect(status).toHaveTextContent("Added Example to your favorites.");
  expect(picker).toHaveFocus();
  fireEvent.change(picker, { target: { value: "2" } });
  press("Save favorite team");
  expect(status).toHaveTextContent("Added Zebras to your favorites.");
  await waitFor(() => expect(screen.getAllByText("No upcoming games are listed in this snapshot.")).toHaveLength(2));

  press("Remove favorite Example");
  expect(status).toHaveTextContent("Removed Example from your favorites.");
  expect(screen.getByRole("button", { name: "Zebras" })).toHaveFocus();
  press("Remove favorite Zebras");
  expect(status).toHaveTextContent("Removed Zebras from your favorites.");
  expect(summary).toHaveFocus();
});

it("says when a schedule is loading or has failed, and moves focus to the team once a retry works", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValue({ ok: true, json: async () => ({ upcomingFixtures: [] }) });
  writeBrowserStorageJson("nba-favorite-teams-v1", ["1"]);
  render(<PersonalTeams league="nba" season="2026" sourceAt="2026-10-23T12:00:00Z" teams={[team]} onOpen={jest.fn()} />);
  const status = screen.getByText("Loading published schedule…");
  expect(status).toHaveAttribute("role", "status");
  const retry = await screen.findByRole("button", { name: "Retry Example schedule" });
  expect(status).toHaveTextContent("Schedule unavailable. Try again.");

  // A second failure changes the line twice, so it is heard again, and the button keeps its focus.
  act(() => retry.focus());
  fireEvent.click(retry);
  expect(status).toHaveTextContent("Loading published schedule…");
  expect(retry).toHaveFocus();
  await waitFor(() => expect(status).toHaveTextContent("Schedule unavailable. Try again."));
  expect(retry).toHaveFocus();

  fireEvent.click(retry);
  await screen.findByText("No upcoming games are listed in this snapshot.");
  expect(retry).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Example" })).toHaveFocus();
});

it("names a soccer league in words, prints all three record numbers, and formats the compared snapshot times", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ upcomingFixtures: [] }) });
  writeBrowserStorageJson("premier-league-favorite-teams-v1", ["1"]);
  writeBrowserStorageJson("premier-league-observed-standings-v1", [
    { season: "2026", sourceAt: "2026-10-20T12:00:00Z", teams: [{ ...team, rank: 4 }] },
  ]);
  render(<PersonalTeams league="premier-league" season="2026" sourceAt="2026-10-23T12:00:00Z" teams={[team]} onOpen={jest.fn()} />);
  await screen.findByText("No upcoming games are listed in this snapshot.");
  expect(screen.getByRole("region", { name: "Premier League personal teams" })).toBeInTheDocument();
  expect(screen.getByText(/4-1-0 \(wins-losses-draws\)/)).toBeInTheDocument();
  expect(screen.getByText(/Comparing Oct 20, .+ with Oct 23, /)).toBeInTheDocument();
  for (const status of screen.getAllByRole("status")) expect(status).toBeEmptyDOMElement();
});

it("sorts the picker in English whatever language the browser runs in, as the server does", () => {
  // Czech files "ch" after "h", which puts Charlotte behind Cleveland.
  const native = String.prototype.localeCompare;
  jest.spyOn(String.prototype, "localeCompare").mockImplementation(function (this: string, that: string, locales?: Intl.LocalesArgument) {
    return native.call(this, that, locales ?? "cs");
  });
  const teams = [{ ...team, id: "2", name: "Cleveland Cavaliers" }, { ...team, name: "Charlotte Hornets" }];
  render(<PersonalTeams league="nba" season="2026" sourceAt="2026-10-23T12:00:00Z" teams={teams} onOpen={jest.fn()} />);
  const options = Array.from((screen.getByLabelText("Favorite team") as HTMLSelectElement).options).map((option) => option.text);
  expect(options).toEqual(["Choose a team", "Charlotte Hornets", "Cleveland Cavaliers"]);
});

it("lists the picker by name and prints the download note only beside a download", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      upcomingFixtures: [
        {
          id: "game",
          utcDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          status: "SCHEDULED",
          homeTeam: { shortName: "Example" },
          awayTeam: { shortName: "Visitor" },
        },
      ],
    }),
  } as Response);
  render(
    <PersonalTeams
      league="nfl"
      season="2026"
      sourceAt="2026-10-23T12:00:00Z"
      teams={[{ ...team, id: "2", name: "Zebras" }, team]}
      onOpen={jest.fn()}
    />,
  );
  fireEvent.click(screen.getByText("My teams and standings changes"));
  const options = Array.from((screen.getByLabelText("Favorite team") as HTMLSelectElement).options).map((option) => option.text);
  expect(options).toEqual(["Choose a team", "Example", "Zebras"]);
  expect(screen.queryByText(/Downloads contain/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Favorite team"), { target: { value: "1" } });
  fireEvent.click(screen.getByRole("button", { name: "Save favorite team" }));
  await screen.findByRole("button", { name: "Download Example schedule" });
  expect(screen.getByText(/Downloads contain/)).toBeVisible();
});
