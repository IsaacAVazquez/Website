import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getNflSummarySnapshot, getNflTeamSnapshot } from "@/lib/nflSnapshot";
import { NflClient } from "../nfl-client";
import { nflSnapshot } from "@/data/nflSnapshot";
import type { NFLRouteState, NFLView } from "@/types/nfl";
import * as core from "../nfl-state.core";

const aliasMap = core.buildTeamAliasMap(nflSnapshot.teams);
const DEFAULT_NFL_STATE = core.resolveDefaultState(nflSnapshot.teams);
const getDefaultTeamForView = (view: NFLView) =>
  core.getDefaultTeam(nflSnapshot.teams, view, DEFAULT_NFL_STATE.team);
const buildNflHref = (state: NFLRouteState, base?: URLSearchParams) =>
  core.buildHref(state, DEFAULT_NFL_STATE, aliasMap, base);
// The conference whose first team is not the league's default, so a link that
// names only that view selects a team the server did not load.
const otherView = (["nfc", "afc"] as const).find(
  (view) => getDefaultTeamForView(view) !== DEFAULT_NFL_STATE.team
)!;

const mockPush = jest.fn();
const mockReplace = jest.fn();
let currentSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => currentSearchParams,
}));

describe("NflClient", () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("prints the snapshot date the same in every time zone", async () => {
    // A formatter built without a zone uses the reader's, and a US reader is
    // still on the evening before when a date-only value lands on UTC midnight.
    const RealDateTimeFormat = Intl.DateTimeFormat;
    jest.spyOn(Intl, "DateTimeFormat").mockImplementation(
      (locales, options) =>
        new RealDateTimeFormat(locales, {
          timeZone: "America/Los_Angeles",
          ...options,
        })
    );
    const summary = await getNflSummarySnapshot();
    const initialTeamSnapshot = await getNflTeamSnapshot(DEFAULT_NFL_STATE.team);

    render(
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={{ ...summary, updatedAt: "2026-09-22" }}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    expect(screen.getByText(/snapshot Sep 22, 2026/)).toBeVisible();
  });

  it("says week 1 is in progress before any week is complete", async () => {
    const summary = await getNflSummarySnapshot();
    const initialTeamSnapshot = await getNflTeamSnapshot(DEFAULT_NFL_STATE.team);

    render(
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={{ ...summary, week: 0 }}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    expect(screen.getByText(/· week 1 in progress ·/)).toBeVisible();
  });

  it("renders standings, navigates conference filters, and switches detail tabs", async () => {
    const summary = await getNflSummarySnapshot();
    const initialTeamSnapshot = await getNflTeamSnapshot(DEFAULT_NFL_STATE.team);

    render(
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={summary}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    expect(screen.getByRole("heading", { level: 1, name: /nfl pulse/i })).toBeVisible();
    expect(screen.getByRole("region", { name: /nfl standings/i })).toBeVisible();
    // A plain visit selects the first team without opening its drawer.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // A view writes no team of its own, since a team in the URL is an open drawer.
    fireEvent.click(screen.getByRole("button", { name: /^afc/i }));
    expect(mockPush).toHaveBeenLastCalledWith("/nfl?view=afc", { scroll: false });

    // Schedule is the tab the page opens on, so the switch is to the other one.
    const detailTabs = screen.getByRole("tablist", { name: "Team and league details" });
    expect(within(detailTabs).getByRole("tab", { name: "Schedule" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    fireEvent.click(within(detailTabs).getByRole("tab", { name: "Stat leaders" }));
    expect(within(detailTabs).getByRole("tab", { name: "Stat leaders" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("heading", { level: 3, name: "Top passing yards" })).toBeVisible();
  });

  it("shows half sacks without rounding and clears the board for an empty category", async () => {
    const summary = await getNflSummarySnapshot();
    const leaders = {
      ...summary.leaders,
      sacks: [{ rank: 1, name: "Test Defender", position: "DE", teamId: "den", teamCode: "DEN", total: 12.5 }],
      receiving: [],
    };
    render(<NflClient
      initialState={DEFAULT_NFL_STATE}
      summary={{ ...summary, leaders }}
      initialTeamSnapshot={await getNflTeamSnapshot(DEFAULT_NFL_STATE.team)}
    />);
    fireEvent.click(screen.getByRole("tab", { name: "Stat leaders" }));
    const category = within(screen.getByRole("group", { name: "Leader category" }));
    fireEvent.click(category.getByRole("button", { name: "Sacks" }));
    expect(screen.getByRole("heading", { name: "Top sacks" })).toBeVisible();
    expect(screen.getByText("Test Defender (DE)")).toBeVisible();
    expect(screen.getByText("12.5")).toBeVisible();
    fireEvent.click(category.getByRole("button", { name: "Receiving yards" }));
    expect(screen.getByText("No leaders are in this snapshot yet.")).toBeVisible();
    expect(screen.queryByText("Test Defender (DE)")).toBeNull();
  });

  // Use the real team identities with fixed division and conference standings
  // so the assertions hold before and after the next snapshot refresh.
  async function openPlayoffTeam(index: number, wins: number, playoffResult: string | null = null) {
    const summary = await getNflSummarySnapshot();
    const conference = summary.teams.filter((team) => team.conference === "AFC");
    const teams = conference.map((team, i) => ({
      ...team,
      seed: null,
      conferenceRank: i + 1,
      divisionRank: Math.floor(i / 4) + 1,
      wins: i === index ? wins : 16 - i,
      losses: i === index ? 16 - wins : i,
      ties: 1,
      playoffResult: i === index ? playoffResult : null,
    }));
    const team = teams[index];
    currentSearchParams = new URLSearchParams({ team: team.id });
    render(<NflClient
      initialState={{ ...DEFAULT_NFL_STATE, team: team.id }}
      summary={{ ...summary, teams }}
      initialTeamSnapshot={await getNflTeamSnapshot(team.id)}
    />);
    return within(screen.getByRole("dialog", { name: `${team.name} detail` }));
  }

  it("identifies the last wild card without a provider seed and includes ties in the record", async () => {
    const drawer = await openPlayoffTeam(6, 10);
    expect(drawer.getByText("Wild card")).toBeVisible();
    expect(drawer.getByText("Seed 7")).toBeVisible();
    expect(drawer.getByText(/wild card spot at #7 \(10-6-1\).*2nd in the/)).toBeVisible();
  });

  it.each([
    [10, "tied with the last team in the picture on wins"],
    [9, "1 win short of the seventh seed"],
    [8, "2 wins short of the seventh seed"],
  ] as const)("explains the gap for an unseeded team with %i wins", async (wins, message) => {
    const drawer = await openPlayoffTeam(7, wins);
    expect(drawer.getByText("Outside the picture")).toBeVisible();
    expect(drawer.getByText("Seed –")).toBeVisible();
    expect(drawer.getByText(message, { exact: false })).toBeVisible();
  });

  it.each([
    ["WonSB", "Super Bowl champion"],
    ["LostSB", "Super Bowl runner-up"],
    ["LostCC", "Lost conference championship"],
    ["LostDV", "Lost divisional round"],
    ["LostWC", "Lost wild card round"],
    ["Eliminated", "Eliminated"],
  ])("renders postseason result %s in the linked team's drawer", async (code, label) => {
    const drawer = await openPlayoffTeam(0, 14, code);
    expect(drawer.getByText(`Postseason result: ${label}.`)).toBeVisible();
  });

  it("calls the regular season over once week 18 is complete, with playoff games still to come", async () => {
    const summary = await getNflSummarySnapshot();
    const initialTeamSnapshot = await getNflTeamSnapshot(DEFAULT_NFL_STATE.team);

    render(
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={{
          ...summary,
          week: 18,
          upcomingFixtures: [{ ...summary.recentFixtures[0]!, status: "SCHEDULED", gameType: "WC" }],
        }}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    expect(screen.getByText("Regular season over")).toBeVisible();
  });

  it("says where the seeds come from without saying the snapshot has none", async () => {
    const summary = await getNflSummarySnapshot();
    const initialTeamSnapshot = await getNflTeamSnapshot(DEFAULT_NFL_STATE.team);

    render(
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={summary}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    expect(screen.getByText(/division rank and conference rank/)).toBeVisible();
    expect(screen.queryByText(/carries no seeds/)).not.toBeInTheDocument();
  });

  it("fetches the view's first team when a link names only the view", async () => {
    currentSearchParams = new URLSearchParams(`view=${otherView}`);
    // Never settles, so the test ends with the request still open.
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    const summary = await getNflSummarySnapshot();
    // The server reads no team from that link, so it loads the default one.
    const initialTeamSnapshot = await getNflTeamSnapshot(DEFAULT_NFL_STATE.team);

    render(
      <NflClient
        initialState={{ view: otherView, team: DEFAULT_NFL_STATE.team }}
        summary={summary}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    expect(global.fetch).toHaveBeenCalledWith(
      `/api/nfl/teams/${getDefaultTeamForView(otherView)}`,
      expect.anything()
    );
  });

  it("asks for a team's snapshot again when Try again is pressed in its drawer", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams[3]!;
    const teamSnapshot = await getNflTeamSnapshot(team.id);
    currentSearchParams = new URLSearchParams(`team=${team.id}`);
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({ ok: true, json: async () => teamSnapshot }) as unknown as typeof fetch;

    render(
      <NflClient
        initialState={{ ...DEFAULT_NFL_STATE, team: team.id }}
        summary={summary}
        initialTeamSnapshot={null}
      />
    );

    const drawer = screen.getByRole("dialog", { name: `${team.name} detail` });
    expect(await within(drawer).findByText("Unable to load team snapshot.")).toBeVisible();
    await user.click(within(drawer).getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(within(drawer).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument());
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("brings the pressed view pill into the switch row on a link to a later view", async () => {
    // jsdom lays nothing out, so the pressed pill is given a box outside the row's.
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return (
        this.getAttribute("aria-pressed") === "true"
          ? { left: 400, width: 100, right: 500 }
          : { left: 0, width: 300, right: 300 }
      ) as DOMRect;
    });
    currentSearchParams = new URLSearchParams("view=playoffs");
    const team = getDefaultTeamForView("playoffs");
    const summary = await getNflSummarySnapshot();
    const initialTeamSnapshot = await getNflTeamSnapshot(team);

    render(
      <NflClient
        initialState={{ view: "playoffs", team }}
        summary={summary}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );

    // The pill's centre is at 450 and the row's at 150.
    expect(screen.getByRole("group", { name: "Conference and seeding view" }).scrollLeft).toBe(300);
  });

  it("marks no team as pressed until its drawer is open", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams.find((entry) => entry.id === DEFAULT_NFL_STATE.team)!;
    const initialTeamSnapshot = await getNflTeamSnapshot(team.id);
    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    const ui = () => (
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={summary}
        initialTeamSnapshot={initialTeamSnapshot}
      />
    );
    const view = render(ui());

    const opener = screen.getByRole("button", { name: `Show ${team.name} details` });
    expect(opener).toHaveAttribute("aria-pressed", "false");
    expect(
      within(screen.getByRole("region", { name: "Divisions" })).queryByRole("button", { pressed: true })
    ).not.toBeInTheDocument();

    await user.click(opener);
    view.rerender(ui());
    expect(await screen.findByRole("dialog", { name: `${team.name} detail` })).toBeVisible();
    expect(opener).toHaveAttribute("aria-pressed", "true");
  });

  it("dates each upcoming game in the team drawer", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams.find((entry) => entry.id === DEFAULT_NFL_STATE.team)!;
    const teamSnapshot = await getNflTeamSnapshot(team.id);
    // The same kickoff two Sundays apart, around a bye.
    const upcoming = (id: string, utcDate: string) => ({
      ...summary.recentFixtures[0]!,
      id,
      utcDate,
      status: "SCHEDULED",
      score: { winner: null, home: null, away: null },
    });

    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    const ui = () => (
      <NflClient
        initialState={DEFAULT_NFL_STATE}
        summary={summary}
        initialTeamSnapshot={{
          ...teamSnapshot,
          recentFixtures: [],
          upcomingFixtures: [upcoming("first", "2026-10-18T17:00:00Z"), upcoming("second", "2026-11-01T18:00:00Z")],
        }}
      />
    );
    const view = render(ui());

    await user.click(screen.getByRole("button", { name: `Show ${team.name} details` }));
    view.rerender(ui());
    const drawer = await screen.findByRole("dialog", { name: `${team.name} detail` });
    expect(within(drawer).getByText("Oct 18")).toBeVisible();
    expect(within(drawer).getByText("Nov 1")).toBeVisible();
  });

  it("opens the picked team in a drawer beside the table and returns focus on Escape", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams[3]!;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => getNflTeamSnapshot(team.id),
    }) as unknown as typeof fetch;
    // The router is a mock, so a push has to be fed back in as the next
    // search params for the page to see the URL it asked for.
    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    const ui = () => (
      <NflClient initialState={DEFAULT_NFL_STATE} summary={summary} initialTeamSnapshot={null} />
    );
    const view = render(ui());

    const opener = screen.getByRole("button", { name: `Show ${team.name} details` });
    await user.click(opener);
    view.rerender(ui());

    expect(mockPush).toHaveBeenLastCalledWith(
      buildNflHref({ view: "league", team: team.id }),
      { scroll: false }
    );
    const drawer = await screen.findByRole("dialog", { name: `${team.name} detail` });
    // The columns a phone drops from the table are in the drawer.
    expect(within(drawer).getByText("Points against")).toBeInTheDocument();

    // The page pushed the drawer's entry, so closing it goes back to the board's,
    // and a reload or a copied link after that names no team.
    const back = jest.spyOn(window.history, "back").mockImplementation(() => {
      currentSearchParams = new URLSearchParams();
    });
    await user.keyboard("{Escape}");
    view.rerender(ui());
    expect(back).toHaveBeenCalledTimes(1);
    expect(currentSearchParams.get("team")).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("opens the first team on an entry of its own, so Back closes its drawer and stays on the page", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const first = summary.teams.find((entry) => entry.id === DEFAULT_NFL_STATE.team)!;
    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    const firstSnapshot = await getNflTeamSnapshot(first.id);
    const ui = () => (
      <NflClient initialState={DEFAULT_NFL_STATE} summary={summary} initialTeamSnapshot={firstSnapshot} />
    );
    const view = render(ui());

    await user.click(screen.getByRole("button", { name: `Show ${first.name} details` }));
    // The default team is written out, so the push is a new entry and not the bare page again.
    expect(mockPush).toHaveBeenLastCalledWith(`/nfl?team=${first.id}`, { scroll: false });
    view.rerender(ui());
    await screen.findByRole("dialog", { name: `${first.name} detail` });

    // Back to the bare page closes the drawer, where it used to leave the page.
    currentSearchParams = new URLSearchParams();
    view.rerender(ui());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("clears a linked team from the URL in place when its drawer closes", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams[3]!;
    currentSearchParams = new URLSearchParams(`team=${team.id}`);
    render(
      <NflClient
        initialState={{ ...DEFAULT_NFL_STATE, team: team.id }}
        summary={summary}
        initialTeamSnapshot={await getNflTeamSnapshot(team.id)}
      />
    );
    expect(screen.getByRole("dialog", { name: `${team.name} detail` })).toBeInTheDocument();

    // A link opened this drawer, so there is no board entry under it to go back to.
    await user.keyboard("{Escape}");
    expect(mockReplace).toHaveBeenCalledWith("/nfl", { scroll: false });
  });

  it("shuts the drawer on Back to the plain page while the server's state still names the team", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams[3]!;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => getNflTeamSnapshot(team.id),
    }) as unknown as typeof fetch;
    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    const ui = (initialState: NFLRouteState) => (
      <NflClient initialState={initialState} summary={summary} initialTeamSnapshot={null} />
    );
    const view = render(ui(DEFAULT_NFL_STATE));

    await user.click(screen.getByRole("button", { name: `Show ${team.name} details` }));
    // The push renders the server page again, for the team's link this time.
    const pushedState: NFLRouteState = { view: "league", team: team.id };
    view.rerender(ui(pushedState));
    await screen.findByRole("dialog", { name: `${team.name} detail` });

    // Back empties the URL and leaves the page with the props of the link it left.
    currentSearchParams = new URLSearchParams();
    view.rerender(ui(pushedState));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // The team is not written back into the URL either.
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("keeps a drawer that Back closed shut when the view moves to its team", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const team = summary.teams.find((entry) => entry.id === getDefaultTeamForView(otherView))!;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => getNflTeamSnapshot(team.id),
    }) as unknown as typeof fetch;
    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    const ui = () => (
      <NflClient initialState={DEFAULT_NFL_STATE} summary={summary} initialTeamSnapshot={null} />
    );
    const view = render(ui());

    await user.click(screen.getByRole("button", { name: `Show ${team.name} details` }));
    view.rerender(ui());
    await screen.findByRole("dialog", { name: `${team.name} detail` });

    // Back takes the team out of the URL, which shuts the drawer without its own close.
    currentSearchParams = new URLSearchParams();
    view.rerender(ui());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // That team leads its conference, so the conference view selects it again,
    // and the view names no team, which would read as an open drawer.
    await user.click(screen.getByRole("button", { name: new RegExp(`^${otherView} `, "i") }));
    view.rerender(ui());
    expect(currentSearchParams.get("team")).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the drawer shut on Back to a view's own link", async () => {
    const user = userEvent.setup();
    const summary = await getNflSummarySnapshot();
    const startState: NFLRouteState = { view: otherView, team: getDefaultTeamForView(otherView) };
    const second = core.filterTeams(summary.teams, otherView).find((team) => team.id !== startState.team)!;
    global.fetch = jest.fn().mockImplementation(async (input: RequestInfo) => ({
      ok: true,
      json: async () => getNflTeamSnapshot(String(input).split("/").at(-1)!),
    })) as unknown as typeof fetch;
    mockPush.mockImplementation((href: string) => {
      currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
    });
    // A view's own link names no team, since a team in the URL is an open drawer.
    const startHref = `/nfl?view=${otherView}`;
    currentSearchParams = new URLSearchParams(startHref.split("?")[1] ?? "");
    const ui = () => <NflClient initialState={startState} summary={summary} initialTeamSnapshot={null} />;
    const view = render(ui());
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: `Show ${second.name} details` }));
    view.rerender(ui());
    await screen.findByRole("dialog", { name: `${second.name} detail` });

    // Back returns to the view's own link, and the browser's history event
    // must not read the view's first team as opened.
    currentSearchParams = new URLSearchParams(startHref.split("?")[1] ?? "");
    window.history.replaceState(null, "", startHref);
    fireEvent.popState(window);
    view.rerender(ui());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
