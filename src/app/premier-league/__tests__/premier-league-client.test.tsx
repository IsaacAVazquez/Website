import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { premierLeagueSnapshot } from "@/data/premierLeagueSnapshot";
import { PremierLeagueClient } from "../premier-league-client";
import { filterStandingsForView } from "../premier-league-state";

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

// In the app the drawer loads the first time a club is opened. Here it is the
// real drawer, mounted directly, so these tests stay about the page and stay
// synchronous.
jest.mock("@/components/football/DeferredClubDrawer", () => ({
  DeferredClubDrawer: jest.requireActual("@/components/football/ClubDrawer").ClubDrawer,
}));

describe("PremierLeagueClient", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("renders the default table view without opening the club drawer or rewriting the route", async () => {
    render(
      <PremierLeagueClient
        summary={premierLeagueSnapshot.summary}
        initialTeamSnapshot={
          // A plain visit shows the leader, so that is the snapshot the page sends.
          premierLeagueSnapshot.teamSnapshots[premierLeagueSnapshot.summary.standings[0]!.team.id] ?? null
        }
      />
    );

    // The club drawer only opens for an explicit ?team= selection, so a bare
    // visit renders the standings with no overlay.
    expect(screen.getByRole("heading", { name: "Standings" })).toBeInTheDocument();
    // Every club names its own row, so a screen reader says it with each figure.
    expect(document.querySelectorAll('.lt-table tbody th[scope="row"]')).toHaveLength(
      premierLeagueSnapshot.summary.standings.length
    );
    // The button inside is named "Show … details", so the header has a name of its own.
    expect(document.querySelector('.lt-table tbody th[scope="row"]')).toHaveAttribute(
      "aria-label",
      premierLeagueSnapshot.summary.standings[0]!.team.shortName
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
  });

  it("closes the leader's drawer on Back to the bare page and does not write the club back", async () => {
    const user = userEvent.setup();
    const leader = premierLeagueSnapshot.summary.standings[0]!;
    const page = () => (
      <PremierLeagueClient
        summary={premierLeagueSnapshot.summary}
        initialTeamSnapshot={premierLeagueSnapshot.teamSnapshots[leader.team.id] ?? null}
      />
    );
    const { rerender } = render(page());
    await user.click(screen.getByRole("button", { name: `Show ${leader.team.shortName} details` }));
    expect(mockPush).toHaveBeenLastCalledWith(`/premier-league?team=${leader.team.id}`, { scroll: false });
    currentSearchParams = new URLSearchParams(`team=${leader.team.id}`);
    rerender(page());
    expect(screen.getByRole("dialog", { name: `${leader.team.name} detail` })).toBeInTheDocument();

    // Back lands on the bare page, whose fallback club is the same leader.
    currentSearchParams = new URLSearchParams();
    rerender(page());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
  });

  it("opens the club drawer for a deep-linked club and closes it on Escape", async () => {
    const user = userEvent.setup();
    // Read off the snapshot, which the refresh lane rewrites between test runs.
    const club = premierLeagueSnapshot.summary.standings[5]!;
    currentSearchParams = new URLSearchParams(`team=${club.team.id}`);

    render(
      <PremierLeagueClient
        summary={premierLeagueSnapshot.summary}
        initialTeamSnapshot={premierLeagueSnapshot.teamSnapshots[club.team.id] ?? null}
      />
    );

    expect(
      screen.getByRole("dialog", { name: `${club.team.name} detail` })
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");

    // Closing hides the overlay and leaves the selection in the URL, so the
    // ladder and the table stay on the club that was open.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("asks for a club's snapshot again when Try again is pressed in its drawer", async () => {
    const user = userEvent.setup();
    const club = premierLeagueSnapshot.summary.standings[5]!.team;
    currentSearchParams = new URLSearchParams(`team=${club.id}`);
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({
        ok: true,
        json: async () => premierLeagueSnapshot.teamSnapshots[club.id],
      }) as unknown as typeof fetch;

    render(<PremierLeagueClient summary={premierLeagueSnapshot.summary} initialTeamSnapshot={null} />);

    const drawer = screen.getByRole("dialog", { name: `${club.name} detail` });
    expect(await within(drawer).findByText("Unable to load club snapshot.")).toBeVisible();
    await user.click(within(drawer).getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(within(drawer).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument());
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("asks for a club's snapshot again when it is opened after a failed load", async () => {
    const user = userEvent.setup();
    const club = premierLeagueSnapshot.summary.standings[5]!.team;
    currentSearchParams = new URLSearchParams(`team=${club.id}`);
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({
        ok: true,
        json: async () => premierLeagueSnapshot.teamSnapshots[club.id],
      }) as unknown as typeof fetch;

    render(<PremierLeagueClient summary={premierLeagueSnapshot.summary} initialTeamSnapshot={null} />);

    expect(await screen.findByText("Unable to load club snapshot.")).toBeVisible();
    // The club stays selected when its drawer closes.
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: `Show ${club.shortName} details` }));

    expect(screen.getByRole("dialog", { name: `${club.name} detail` })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument());
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  describe("from a plain visit", () => {
    // The router is a mock, so a push has to be fed back in as the next
    // search params for the page to see the URL it asked for.
    function renderFollowingPushes() {
      mockPush.mockImplementation((href: string) => {
        currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
      });
      const ui = () => (
        <PremierLeagueClient
          summary={premierLeagueSnapshot.summary}
          initialTeamSnapshot={null}
        />
      );
      const view = render(ui());
      return { settle: () => view.rerender(ui()) };
    }

    // Fixtures is the default tab since the Club detail tab was cut, so the
    // Fixtures case starts from the scorers tab to have somewhere to switch from.
    it.each([
      ["Fixtures", "detail=scorers"],
      ["Top scorers", ""],
    ])("switching to the %s tab opens no drawer", async (name, start) => {
      const user = userEvent.setup();
      currentSearchParams = new URLSearchParams(start);
      const { settle } = renderFollowingPushes();

      await user.click(screen.getByRole("tab", { name }));
      settle();

      expect(mockPush).toHaveBeenCalled();
      expect(screen.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // A fresh load opens the drawer for any ?team=, so the link carries none.
      expect(currentSearchParams.get("team")).toBeNull();
    });

    it.each([/title chase/i, /relegation fight/i])("the %s filter opens no drawer", async (name) => {
      const user = userEvent.setup();
      const { settle } = renderFollowingPushes();

      await user.click(screen.getByRole("button", { name }));
      settle();

      expect(mockPush).toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(currentSearchParams.get("view")).not.toBeNull();
      expect(currentSearchParams.get("team")).toBeNull();
    });

    it("picking a club in the table opens that club's drawer", async () => {
      const user = userEvent.setup();
      const { settle } = renderFollowingPushes();
      const club = premierLeagueSnapshot.summary.standings[6]!;

      await user.click(screen.getByRole("button", { name: `Show ${club.team.shortName} details` }));
      settle();

      expect(screen.getByRole("dialog", { name: `${club.team.name} detail` })).toBeInTheDocument();
    });

    it("opens a club from the lookup in the title row", async () => {
      const user = userEvent.setup();
      const { settle } = renderFollowingPushes();
      const club = premierLeagueSnapshot.summary.standings[9]!;

      await user.selectOptions(screen.getByRole("combobox", { name: "Find a club" }), club.team.id);
      // Choosing alone opens nothing, so a keyboard can walk the list.
      expect(mockPush).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Open club" }));
      settle();

      expect(screen.getByRole("dialog", { name: `${club.team.name} detail` })).toBeInTheDocument();
    });

    it("gives focus back to the ladder marker that opened the drawer", async () => {
      const user = userEvent.setup();
      const { settle } = renderFollowingPushes();
      const club = premierLeagueSnapshot.summary.standings[3]!;
      // The ladder draws a wide and a narrow chart, and CSS shows one of them.
      const marker = screen.getAllByRole("button", {
        name: `${club.team.tla || club.team.shortName} ${club.points} points, show details`,
      })[0]!;

      // The marker is an SVG group, which is the opener the modal hook used to drop.
      expect(marker).toBeInstanceOf(SVGElement);
      marker.focus();
      await user.keyboard("{Enter}");
      settle();
      expect(screen.getByRole("dialog", { name: `${club.team.name} detail` })).toBeInTheDocument();

      await user.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(marker).toHaveFocus();
    });
  });

  it("canonicalizes invalid query params back to the default route", async () => {
    currentSearchParams = new URLSearchParams("view=bad&team=invalid");

    render(
      <PremierLeagueClient
        summary={premierLeagueSnapshot.summary}
        initialTeamSnapshot={
          premierLeagueSnapshot.teamSnapshots[premierLeagueSnapshot.summary.standings[0]!.team.id] ?? null
        }
      />
    );

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/premier-league", { scroll: false })
    );
  });

  it("keeps a valid selected club when changing filters", async () => {
    const user = userEvent.setup();
    // The club has to sit inside the title-race view of whatever standings the
    // committed snapshot carries, or the client rightly swaps it for the view's
    // leader; a hardcoded id went stale the day the table moved.
    const titleRaceTeamId = String(
      filterStandingsForView(premierLeagueSnapshot.summary.standings, "title-race")[0]!.team.id
    );
    currentSearchParams = new URLSearchParams(`team=${titleRaceTeamId}`);

    render(
      <PremierLeagueClient
        summary={premierLeagueSnapshot.summary}
        initialTeamSnapshot={premierLeagueSnapshot.teamSnapshots[titleRaceTeamId] ?? null}
      />
    );

    await user.click(screen.getByRole("button", { name: /title chase/i }));

    const [href, options] = mockPush.mock.calls.at(-1) ?? [];
    expect(options).toEqual({ scroll: false });
    expect(href).toMatch(/^\/premier-league\?/);

    const nextParams = new URLSearchParams(href.split("?")[1] ?? "");
    expect(nextParams.get("view")).toBe("title-race");
    expect(nextParams.get("team")).toBe(titleRaceTeamId);
  });

  it("links to the Premier League stats page and credits football-data.org for the data", () => {
    currentSearchParams = new URLSearchParams("detail=scorers");

    render(
      <PremierLeagueClient
        summary={premierLeagueSnapshot.summary}
        initialTeamSnapshot={null}
      />
    );

    expect(screen.getByRole("link", { name: /official/i })).toHaveAttribute(
      "href",
      "https://www.premierleague.com/en/stats/top/players/goals"
    );
    expect(screen.getByText(/checked-in football-data\.org snapshot/)).toBeInTheDocument();
  });
});
