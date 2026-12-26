import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { laLigaSnapshot } from "@/data/laLigaSnapshot";
import { LaLigaClient } from "../la-liga-client";
import type { LaLigaView } from "@/types/la-liga";
import { getDefaultClub, resolveDefaultState } from "../la-liga-state.core";

const DEFAULT_LA_LIGA_STATE = resolveDefaultState(laLigaSnapshot.clubs);
const getDefaultClubForView = (view: LaLigaView) =>
  getDefaultClub(laLigaSnapshot.clubs, view, DEFAULT_LA_LIGA_STATE.club);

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

describe("LaLigaClient", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("hydrates from the URL state and keeps focused views shareable", async () => {
    const user = userEvent.setup();
    // Pin a club that is actually visible in the europe view. A hardcoded id
    // ("bet") broke when a snapshot refresh moved that club out of European
    // contention: an explicit ?club= that the view cannot resolve falls back
    // to the default selection and never opens the drawer.
    const europeClubId = getDefaultClubForView("europe");
    currentSearchParams = new URLSearchParams(`view=europe&club=${europeClubId}`);

    render(
      <LaLigaClient
        summary={{
          season: laLigaSnapshot.season,
          matchday: laLigaSnapshot.matchday,
          generatedAt: laLigaSnapshot.generatedAt,
          updatedAt: laLigaSnapshot.updatedAt,
          sourceLabel: laLigaSnapshot.sourceLabel,
          sourceUrls: laLigaSnapshot.sourceUrls,
          clubs: laLigaSnapshot.clubs,
          scorers: laLigaSnapshot.scorers,
          assists: laLigaSnapshot.assists,
          recentFixtures: laLigaSnapshot.recentFixtures.slice(0, 8),
          upcomingFixtures: laLigaSnapshot.upcomingFixtures.slice(0, 8),
          teams: laLigaSnapshot.teams,
        }}
        initialTeamSnapshot={laLigaSnapshot.teamSnapshots[europeClubId] ?? null}
      />
    );

    // Derive the expected club from the pinned club id rather than a
    // hardcoded name, mirroring the client's selectedClub ?? clubs[0] fallback,
    // so the test survives snapshot refreshes (club renames / relegation).
    const expectedClub =
      laLigaSnapshot.clubs.find((club) => club.id === europeClubId) ??
      laLigaSnapshot.clubs[0];

    // The pinned id is an explicit, resolvable ?club= selection, so it opens
    // the club drawer, the standings row's click target.
    expect(
      screen.getByRole("dialog", { name: `${expectedClub.name} detail` })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /relegation fight/i }));

    // The view selects its own first club, and a fresh load opens the drawer
    // for any club the link names, so the link names none.
    expect(mockPush).toHaveBeenCalledWith("/la-liga?view=relegation", { scroll: false });
  });

  it("opens the club drawer on an explicit selection and closes it on Escape", async () => {
    const user = userEvent.setup();
    // Any club but the leader, which the default view leaves out of the URL.
    const clubId = laLigaSnapshot.clubs[8]!.id;
    currentSearchParams = new URLSearchParams(`club=${clubId}`);

    render(
      <LaLigaClient
        summary={{
          season: laLigaSnapshot.season,
          matchday: laLigaSnapshot.matchday,
          generatedAt: laLigaSnapshot.generatedAt,
          updatedAt: laLigaSnapshot.updatedAt,
          sourceLabel: laLigaSnapshot.sourceLabel,
          sourceUrls: laLigaSnapshot.sourceUrls,
          clubs: laLigaSnapshot.clubs,
          scorers: laLigaSnapshot.scorers,
          assists: laLigaSnapshot.assists,
          recentFixtures: laLigaSnapshot.recentFixtures.slice(0, 8),
          upcomingFixtures: laLigaSnapshot.upcomingFixtures.slice(0, 8),
          teams: laLigaSnapshot.teams,
        }}
        initialTeamSnapshot={laLigaSnapshot.teamSnapshots[clubId] ?? null}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  describe("picking a club", () => {
    const summary = {
      season: laLigaSnapshot.season,
      matchday: laLigaSnapshot.matchday,
      generatedAt: laLigaSnapshot.generatedAt,
      updatedAt: laLigaSnapshot.updatedAt,
      sourceLabel: laLigaSnapshot.sourceLabel,
      sourceUrls: laLigaSnapshot.sourceUrls,
      clubs: laLigaSnapshot.clubs,
      scorers: laLigaSnapshot.scorers,
      assists: laLigaSnapshot.assists,
      recentFixtures: laLigaSnapshot.recentFixtures.slice(0, 8),
      upcomingFixtures: laLigaSnapshot.upcomingFixtures.slice(0, 8),
      teams: laLigaSnapshot.teams,
    };
    const ui = () => (
      <LaLigaClient summary={summary} initialTeamSnapshot={null} />
    );
    const byPosition = [...laLigaSnapshot.clubs].sort((a, b) => a.position - b.position);

    // The router is a mock, so a push has to be fed back in as the next
    // search params for the page to see the URL it asked for.
    function followPushes() {
      mockPush.mockImplementation((href: string) => {
        currentSearchParams = new URLSearchParams(href.split("?")[1] ?? "");
      });
    }

    it("opens the drawer on the club that was picked and never on the last one", async () => {
      const user = userEvent.setup();
      // The route stays where it was until the rerender below, the way a
      // real navigation lags the click.
      let pushed = "";
      mockPush.mockImplementation((href: string) => {
        pushed = href;
      });
      const club = byPosition[6]!;
      const view = render(ui());

      await user.click(screen.getByRole("button", { name: `Show ${club.shortName} details` }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      currentSearchParams = new URLSearchParams(pushed.split("?")[1] ?? "");
      view.rerender(ui());
      expect(screen.getByRole("dialog", { name: `${club.name} detail` })).toBeInTheDocument();
    });

    it("opens the leader on an entry of its own, so Back closes its drawer and leaves the URL bare", async () => {
      const user = userEvent.setup();
      followPushes();
      const leader = byPosition[0]!;
      const view = render(ui());

      await user.click(screen.getByRole("button", { name: `Show ${leader.shortName} details` }));
      // The leader is the bare page's own club, and it is written out anyway.
      expect(mockPush).toHaveBeenLastCalledWith(`/la-liga?club=${leader.id}`, { scroll: false });
      view.rerender(ui());
      expect(screen.getByRole("dialog", { name: `${leader.name} detail` })).toBeInTheDocument();
      await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());

      // Back to the bare page closes the drawer and writes nothing back.
      currentSearchParams = new URLSearchParams();
      view.rerender(ui());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
    });

    it("asks for a club's snapshot again when Try again is pressed in its drawer", async () => {
      const user = userEvent.setup();
      const club = byPosition[8]!;
      currentSearchParams = new URLSearchParams(`club=${club.id}`);
      global.fetch = jest
        .fn()
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValue({
          ok: true,
          json: async () => laLigaSnapshot.teamSnapshots[club.id],
        }) as unknown as typeof fetch;

      render(ui());

      const drawer = screen.getByRole("dialog", { name: `${club.name} detail` });
      expect(await within(drawer).findByText("Unable to load club snapshot.")).toBeVisible();
      await user.click(within(drawer).getByRole("button", { name: "Try again" }));

      await waitFor(() => expect(within(drawer).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument());
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it("asks for a club's snapshot again when it is opened after a failed load", async () => {
      const user = userEvent.setup();
      const club = byPosition[8]!;
      currentSearchParams = new URLSearchParams(`club=${club.id}`);
      global.fetch = jest
        .fn()
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValue({
          ok: true,
          json: async () => laLigaSnapshot.teamSnapshots[club.id],
        }) as unknown as typeof fetch;

      render(ui());

      expect(await screen.findByText("Unable to load club snapshot.")).toBeVisible();
      // The club stays selected when its drawer closes.
      await user.keyboard("{Escape}");
      await user.click(screen.getByRole("button", { name: `Show ${club.shortName} details` }));

      expect(screen.getByRole("dialog", { name: `${club.name} detail` })).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument());
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it("opens a club from the lookup in the title row", async () => {
      const user = userEvent.setup();
      followPushes();
      const club = byPosition[9]!;
      const view = render(ui());

      await user.selectOptions(screen.getByRole("combobox", { name: "Find a club" }), club.id);
      // Choosing alone opens nothing, so a keyboard can walk the list.
      expect(mockPush).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Open club" }));
      view.rerender(ui());

      expect(screen.getByRole("dialog", { name: `${club.name} detail` })).toBeInTheDocument();
    });

    it("leaves a focused view when the ladder club sits outside it", async () => {
      const user = userEvent.setup();
      followPushes();
      const leader = byPosition[0]!;
      currentSearchParams = new URLSearchParams("view=relegation");
      const view = render(ui());

      const dot = view.container.querySelector(
        `svg[data-variant="wide"] [data-ladder-hit="dot"][data-club-id="${leader.id}"]`
      )!;
      await user.click(dot);
      view.rerender(ui());

      expect(currentSearchParams.get("view")).toBeNull();
      expect(screen.getByRole("dialog", { name: `${leader.name} detail` })).toBeInTheDocument();
    });

    it.each([/title chase/i, /relegation fight/i])(
      "the %s filter pushes a link that opens no drawer on a fresh load",
      async (name) => {
        const user = userEvent.setup();
        followPushes();
        const view = render(ui());

        await user.click(screen.getByRole("button", { name }));

        expect(currentSearchParams.get("view")).not.toBeNull();
        expect(currentSearchParams.get("club")).toBeNull();
        view.unmount();
        render(ui());
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      }
    );
  });

  it("canonicalizes hidden club selections for a focused view", async () => {
    const defaultRelegationClub = getDefaultClubForView("relegation");
    const defaultRelegationName = laLigaSnapshot.clubs.find(
      (club) => club.id === defaultRelegationClub
    )?.shortName;
    expect(defaultRelegationName).toBeDefined();
    currentSearchParams = new URLSearchParams("view=relegation&club=barcelona");

    render(
      <LaLigaClient
        summary={{
          season: laLigaSnapshot.season,
          matchday: laLigaSnapshot.matchday,
          generatedAt: laLigaSnapshot.generatedAt,
          updatedAt: laLigaSnapshot.updatedAt,
          sourceLabel: laLigaSnapshot.sourceLabel,
          sourceUrls: laLigaSnapshot.sourceUrls,
          clubs: laLigaSnapshot.clubs,
          scorers: laLigaSnapshot.scorers,
          assists: laLigaSnapshot.assists,
          recentFixtures: laLigaSnapshot.recentFixtures.slice(0, 8),
          upcomingFixtures: laLigaSnapshot.upcomingFixtures.slice(0, 8),
          teams: laLigaSnapshot.teams,
        }}
        initialTeamSnapshot={laLigaSnapshot.teamSnapshots[defaultRelegationClub] ?? null}
      />
    );

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/la-liga?view=relegation", { scroll: false })
    );

    // The Club detail tab that printed the selected club as a heading was cut
    // on 2026-10-11, so the selection is read off the table row instead.
    expect(
      screen.getByRole("button", { name: `Show ${defaultRelegationName} details` })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("links to the LALIGA stats page and credits football-data.org for the data", () => {
    currentSearchParams = new URLSearchParams("detail=scorers");

    render(
      <LaLigaClient
        summary={{
          season: laLigaSnapshot.season,
          matchday: laLigaSnapshot.matchday,
          generatedAt: laLigaSnapshot.generatedAt,
          updatedAt: laLigaSnapshot.updatedAt,
          sourceLabel: laLigaSnapshot.sourceLabel,
          sourceUrls: laLigaSnapshot.sourceUrls,
          clubs: laLigaSnapshot.clubs,
          scorers: laLigaSnapshot.scorers,
          assists: laLigaSnapshot.assists,
          recentFixtures: laLigaSnapshot.recentFixtures.slice(0, 8),
          upcomingFixtures: laLigaSnapshot.upcomingFixtures.slice(0, 8),
          teams: laLigaSnapshot.teams,
        }}
        initialTeamSnapshot={null}
      />
    );

    expect(screen.getByRole("link", { name: /official/i })).toHaveAttribute(
      "href",
      "https://www.laliga.com/en-GB/stats/laliga-easports/scorers"
    );
    expect(screen.getByText(/checked-in football-data\.org snapshot/)).toBeInTheDocument();
    expect(screen.queryByText(/official LALIGA table/)).not.toBeInTheDocument();
  });
});
