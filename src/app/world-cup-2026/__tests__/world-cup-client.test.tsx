import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { worldCupSnapshot } from "@/data/worldCupSnapshot";
import type { WorldCupSummarySnapshot, WorldCupTeamSnapshot } from "@/types/worldCup";
import { WorldCupClient } from "../world-cup-client";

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

const { teamSnapshots, ...summary } = worldCupSnapshot;
const SUMMARY: WorldCupSummarySnapshot = summary;
const MEXICO = teamSnapshots.mexico as WorldCupTeamSnapshot;

const EMPTY_SUMMARY: WorldCupSummarySnapshot = {
  ...SUMMARY,
  groups: [],
  knockout: [],
  recentFixtures: [],
  upcomingFixtures: [],
  scorers: [],
};

function renderClient(
  props: Partial<React.ComponentProps<typeof WorldCupClient>> = {}
) {
  return render(
    <WorldCupClient
      summary={SUMMARY}
      initialTeamSnapshot={null}
      {...props}
    />
  );
}

function readout(label: string) {
  const term = screen.getByText(label, { selector: "dt" });
  return term.parentElement as HTMLElement;
}

describe("WorldCupClient", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("leads with the champion, the final, and the group tables on a plain visit", async () => {
    renderClient();

    expect(screen.getByRole("heading", { level: 1, name: "World Cup Pulse" })).toBeInTheDocument();
    expect(within(readout("Champion")).getByText("Spain")).toBeInTheDocument();
    expect(within(readout("Champion")).getByText("Beat Argentina in the final")).toBeInTheDocument();
    expect(within(readout("Final")).getByText("Spain 1-0 Argentina")).toBeInTheDocument();
    expect(within(readout("Final")).getByText("MetLife Stadium")).toBeInTheDocument();
    expect(within(readout("Matches")).getByText("104")).toBeInTheDocument();

    expect(screen.getByRole("tab", { name: "Group stage" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "world-cup-tab-groups");
    expect(screen.getAllByRole("table", { name: /^Group [A-L] standings$/ })).toHaveLength(12);

    const race = screen.getByRole("table", { name: "Third-place wildcard race" });
    const raceRows = within(race).getAllByRole("row").slice(1);
    expect(raceRows).toHaveLength(12);
    expect(within(race).getAllByText("In a qualifying place")).toHaveLength(8);
    expect(within(race).getAllByText("Outside the cut")).toHaveLength(4);
    fireEvent.click(within(raceRows[0]).getByRole("button"));
    expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/^\/world-cup-2026\?team=[a-z-]+$/), {
      scroll: false,
    });
    mockPush.mockClear();

    // The tournament window prints once, in the title row's meta line.
    expect(screen.getByText("June 11 to July 19, 2026")).toBeInTheDocument();
    expect(screen.getByText("16 stadiums · 3 nations")).toBeInTheDocument();

    // A completed snapshot carries no scorers, so the golden boot table stays hidden.
    expect(screen.queryByRole("table", { name: "Top scorers" })).toBeNull();
    await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
  });

  it("calls the third-place order provisional only while a group is unfinished", () => {
    const { unmount } = renderClient();
    expect(screen.queryByText(/stays provisional/)).toBeNull();
    unmount();

    // One match short in every group, as the table stands before the last round.
    const groups = SUMMARY.groups.map((group) => ({
      ...group,
      standings: group.standings.map((row) => ({ ...row, played: 2 })),
    }));
    renderClient({ summary: { ...SUMMARY, groups } });
    expect(screen.getByText(/stays provisional until every group has finished/)).toBeInTheDocument();
  });

  it("labels group rows by qualifying zone and signs goal difference", () => {
    renderClient();
    const groupA = screen.getByRole("table", { name: "Group A standings" });
    const rows = within(groupA).getAllByRole("row").slice(1);

    expect(within(rows[0]).getByText("In a direct qualifying place")).toBeInTheDocument();
    expect(within(rows[0]).getByText("+6")).toBeInTheDocument();
    expect(within(rows[2]).getByText("In the third-place wildcard race")).toBeInTheDocument();
    expect(within(rows[3]).queryByText(/qualifying|wildcard/)).toBeNull();
    expect(within(rows[3]).getByText("-4")).toBeInTheDocument();
  });

  it("pushes view changes and team picks into the URL", () => {
    renderClient();

    fireEvent.click(screen.getByRole("tab", { name: "Knockout bracket" }));
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026?view=knockout", { scroll: false });

    fireEvent.click(screen.getByRole("tab", { name: "Match schedule" }));
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026?view=schedule", { scroll: false });

    // Picking the current view is a no-op.
    mockPush.mockClear();
    fireEvent.click(screen.getByRole("tab", { name: "Group stage" }));
    expect(mockPush).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Show MEX (Mexico) details" }));
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026?team=mexico", { scroll: false });
  });

  it("opens a team from the bracket in the hero", () => {
    const { container } = renderClient();
    const bracketName = Array.from(container.querySelectorAll(".c97-bracket-svg text")).find(
      (node) => node.textContent === "ARG"
    );
    fireEvent.click(bracketName as Element);
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026?team=argentina", { scroll: false });
  });

  it("ignores a team id that is not in the tournament", () => {
    const stranger = {
      ...SUMMARY,
      knockout: SUMMARY.knockout.map((round) =>
        round.name === "Final"
          ? {
              ...round,
              fixtures: [
                { ...round.fixtures[0], homeTeam: { ...round.fixtures[0].homeTeam, id: "atlantis", code: "ATL" } },
              ],
            }
          : round
      ),
    };
    const { container } = renderClient({ summary: stranger });
    const atlantis = Array.from(container.querySelectorAll(".c97-bracket-svg text")).find(
      (node) => node.textContent === "ATL"
    );
    fireEvent.click(atlantis as Element);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("lists every knockout round from the URL's view", () => {
    currentSearchParams = new URLSearchParams("view=knockout");
    renderClient();

    expect(screen.getByRole("tab", { name: "Knockout bracket" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Every tie from the Round of 32 to the final, round by round.")).toBeInTheDocument();
    const panel = screen.getByRole("tabpanel");
    for (const [round, ties] of [
      ["Round of 32", "16 ties"],
      ["Round of 16", "8 ties"],
      ["Third-place match", "1 tie"],
      ["Final", "1 tie"],
    ]) {
      const heading = within(panel).getByRole("heading", { level: 3, name: round });
      expect(heading.parentElement).toHaveTextContent(new RegExp(`${ties}$`));
    }
  });

  it("files each knockout round by day and marks the pinned team's ties", () => {
    currentSearchParams = new URLSearchParams("view=knockout&team=spain");
    renderClient({ initialTeamSnapshot: teamSnapshots.spain as WorldCupTeamSnapshot });

    const panel = screen.getByRole("tabpanel");
    const roundOf16 = within(panel).getByRole("heading", { level: 3, name: "Round of 16" }).parentElement
      ?.parentElement as HTMLElement;
    // Each day prints once, as a label, and no row repeats it.
    for (const day of ["Jul 4", "Jul 5", "Jul 6", "Jul 7"]) {
      expect(within(roundOf16).getByText(day)).toBeInTheDocument();
    }

    // Spain played five ties and won them all.
    const pinned = Array.from(panel.querySelectorAll<HTMLElement>("[data-selected]"));
    expect(pinned).toHaveLength(5);
    for (const row of pinned) {
      expect(within(row).getByRole("button", { name: "Spain" })).toBeInTheDocument();
      expect(within(row).getByText("Win")).toBeInTheDocument();
    }
    expect(within(panel).getAllByText("Win")).toHaveLength(5);
  });

  it("shows the schedule's recent slate and the upcoming list when present", () => {
    currentSearchParams = new URLSearchParams("view=schedule");
    const upcoming = { ...SUMMARY.recentFixtures[0], id: "next-1", status: "SCHEDULED" };
    renderClient({ summary: { ...SUMMARY, upcomingFixtures: [upcoming] } });

    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByText("Recent slate")).toBeInTheDocument();
    expect(within(panel).getByText("Next up")).toBeInTheDocument();
    // Group fixtures carry their day and their group as the label.
    expect(within(panel).getAllByText(/^[A-Z][a-z]{2} \d{1,2} · Group [A-L]$/).length).toBeGreaterThan(0);
  });

  it("labels the schedule's results by day and stage", () => {
    currentSearchParams = new URLSearchParams("view=schedule");
    // The page is sent the latest twelve results, which stop halfway through the Round of 16.
    renderClient({ summary: { ...SUMMARY, recentFixtures: SUMMARY.recentFixtures.slice(0, 12) } });

    expect(screen.getByText("The latest results, day by day.")).toBeInTheDocument();
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByText("Jul 19 · Final")).toBeInTheDocument();
    expect(within(panel).getByText("Jul 7 · Round of 16")).toBeInTheDocument();
    expect(within(panel).getByText("Jul 6 · Round of 16")).toBeInTheDocument();
    expect(within(panel).queryByText("Round of 16")).toBeNull();
    // The label names the day, so a row does not print it again.
    expect(within(panel).queryByText("Jul 19")).toBeNull();
  });

  it("explains each view while the tournament has no data", () => {
    const { rerender } = renderClient({ summary: EMPTY_SUMMARY });
    expect(screen.getByText("Group standings open with the first whistle")).toBeInTheDocument();
    expect(screen.getByText("The bracket fills in once the knockout stage is drawn.")).toBeInTheDocument();
    expect(within(readout("Champion")).getByText("—")).toBeInTheDocument();
    expect(within(readout("Final")).getByText("—")).toBeInTheDocument();

    currentSearchParams = new URLSearchParams("view=knockout");
    rerender(<WorldCupClient summary={EMPTY_SUMMARY} initialTeamSnapshot={null} />);
    expect(screen.getByText("The bracket builds after the group stage")).toBeInTheDocument();

    currentSearchParams = new URLSearchParams("view=schedule");
    rerender(<WorldCupClient summary={EMPTY_SUMMARY} initialTeamSnapshot={null} />);
    expect(screen.getByText("The full schedule lands here")).toBeInTheDocument();
  });

  it("describes the third-place race before any group match is played", () => {
    const unplayed = {
      ...SUMMARY,
      groups: SUMMARY.groups.map((group) => ({
        ...group,
        standings: group.standings.map((row) => ({ ...row, played: 0 })),
      })),
    };
    renderClient({ summary: unplayed });
    expect(screen.getByText(/This World Cup keeps eight third-placed teams/)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Third-place wildcard race" })).toBeNull();
  });

  it("prints the top ten scorers when the snapshot has them", () => {
    const scorers = Array.from({ length: 12 }, (_, index) => ({
      rank: index + 1,
      name: `Scorer ${index + 1}`,
      teamId: "spain",
      teamCode: "ESP",
      goals: 12 - index,
      assists: 1,
      penalties: 0,
    }));
    const { container } = renderClient({ summary: { ...SUMMARY, scorers } });

    const table = screen.getByRole("table", { name: "Top scorers" });
    expect(within(table).getAllByRole("row")).toHaveLength(11);
    expect(within(table).getAllByRole("rowheader")).toHaveLength(10);
    expect(within(table).getByRole("rowheader", { name: "Scorer 10" })).toBeInTheDocument();
    expect(within(table).queryByText("Scorer 11")).toBeNull();
    expect(container.querySelector(".wcup-source")).not.toHaveTextContent(/golden boot/);
  });

  it("credits ESPN for what it supplied and says the snapshot has no scorers", () => {
    const { container } = renderClient();
    const source = container.querySelector(".wcup-source");

    expect(source).toHaveTextContent(
      "The group tables, fixtures, and bracket come from ESPN's public World Cup endpoints"
    );
    expect(source).not.toHaveTextContent(/scorers come from/);
    expect(source).toHaveTextContent(
      "This snapshot carries no golden boot table, so the page lists no top scorers."
    );
  });

  it("moves between the views with the arrow keys, as one stop in the Tab order", () => {
    renderClient();
    const groups = screen.getByRole("tab", { name: "Group stage" });
    const knockout = screen.getByRole("tab", { name: "Knockout bracket" });

    expect(groups).toHaveAttribute("tabindex", "0");
    expect(knockout).toHaveAttribute("tabindex", "-1");
    // Only the open view's panel is on the page for a tab to point at.
    expect(groups).toHaveAttribute("aria-controls", "world-cup-tabpanel-groups");
    expect(knockout).not.toHaveAttribute("aria-controls");

    groups.focus();
    fireEvent.keyDown(groups, { key: "ArrowRight" });
    expect(knockout).toHaveFocus();
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026?view=knockout", { scroll: false });
  });

  it("pins a deep-linked team's standing, form, and results, and clears it", () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    renderClient({ initialTeamSnapshot: MEXICO });

    const card = screen.getByTestId("world-cup-selected-team");
    expect(card).toHaveAttribute("aria-live", "polite");
    expect(within(card).getByRole("heading", { name: "Mexico" })).toBeInTheDocument();
    expect(within(card).getByText("Group A")).toBeInTheDocument();
    expect(within(card).getByText("MEX")).toBeInTheDocument();
    expect(within(card).getByText("Pos").nextElementSibling).toHaveTextContent("1");
    expect(within(card).getByText("GD").nextElementSibling).toHaveTextContent("+6");
    expect(within(card).getByText("W-D-L").nextElementSibling).toHaveTextContent("3-0-0");
    expect(within(card).getByText("Form (last 5)")).toBeInTheDocument();
    expect(within(card).getByText("Recent results")).toBeInTheDocument();
    expect(within(card).queryByText("Upcoming")).toBeNull();
    expect(screen.getByRole("button", { name: "Show MEX (Mexico) details" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(card).getByRole("button", { name: "Clear selected team" }));
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026", { scroll: false });
  });

  it("unpins the team when Back returns to the bare URL, without writing the pick back", async () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    const { rerender } = renderClient({ initialTeamSnapshot: MEXICO });
    expect(screen.getByTestId("world-cup-selected-team")).toBeInTheDocument();

    // Back restores the page with the last render's props while the URL is bare.
    currentSearchParams = new URLSearchParams();
    rerender(<WorldCupClient summary={SUMMARY} initialTeamSnapshot={MEXICO} />);
    expect(screen.queryByTestId("world-cup-selected-team")).toBeNull();
    await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
  });

  it("moves focus to the lookup when the pinned team is cleared", () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    renderClient({ initialTeamSnapshot: MEXICO });
    const clear = within(screen.getByTestId("world-cup-selected-team")).getByRole("button", { name: "Clear selected team" });
    clear.focus();
    fireEvent.click(clear);
    expect(screen.getByRole("combobox", { name: "Find a team" })).toHaveFocus();
  });

  it("pins and clears a team from the lookup above the views", () => {
    renderClient();
    const lookup = screen.getByRole("combobox", { name: "Find a team" });
    expect(within(lookup).getAllByRole("option")).toHaveLength(SUMMARY.teamOptions.length + 1);

    fireEvent.change(lookup, { target: { value: "mexico" } });
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026?team=mexico", { scroll: false });

    currentSearchParams = new URLSearchParams("team=mexico");
    renderClient({ initialTeamSnapshot: MEXICO });
    const pinned = screen
      .getAllByRole("combobox", { name: "Find a team" })
      .find((select) => (select as HTMLSelectElement).value === "mexico")!;
    fireEvent.change(pinned, { target: { value: "" } });
    expect(mockPush).toHaveBeenLastCalledWith("/world-cup-2026", { scroll: false });
  });

  it("holds the groups past the fourth behind a button on a phone, apart from the selected team's", () => {
    const lateGroup = SUMMARY.groups[7];
    currentSearchParams = new URLSearchParams(`team=${lateGroup.standings[0].teamId}`);
    renderClient();
    // The card around each table carries the phone-only hide.
    const card = (group: { name: string }) =>
      screen.getByRole("table", { name: `${group.name} standings` }).parentElement;

    expect(card(SUMMARY.groups[3])).not.toHaveClass("hidden");
    expect(card(SUMMARY.groups[4])).toHaveClass("hidden", "lg:block");
    expect(card(lateGroup)).not.toHaveClass("hidden");

    const toggle = screen.getByRole("button", { name: "Show all 12 groups" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    // Paper is narrower than lg, so it prints every table and leaves the button off.
    expect(card(SUMMARY.groups[4])).toHaveClass("print:block");
    expect(toggle.parentElement).toHaveClass("print:hidden");
    fireEvent.click(toggle);

    expect(card(SUMMARY.groups[4])).not.toHaveClass("hidden");
    expect(screen.getByRole("button", { name: "Show the first 4 groups" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
  });

  it("brings the team card into view when a pick is made away from it", () => {
    const scrollIntoView = jest.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    const rect = jest
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValue({ top: -900 } as DOMRect);
    try {
      renderClient();
      fireEvent.click(screen.getByRole("button", { name: "Show MEX (Mexico) details" }));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });

      // In view, as the lookup and a desktop's pinned column are, nothing moves.
      scrollIntoView.mockClear();
      rect.mockReturnValue({ top: 24 } as DOMRect);
      fireEvent.click(
        screen.getByRole("button", { name: `Show ${SUMMARY.groups[0].standings[1].code} (${SUMMARY.groups[0].standings[1].name}) details` })
      );
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      rect.mockRestore();
      Element.prototype.scrollIntoView = original;
    }
  });

  it("returns the pinned column to its top when another team is picked", () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    renderClient({ initialTeamSnapshot: MEXICO });
    // On a short window the column scrolls inside itself.
    const column = screen.getByRole("complementary");
    column.scrollTop = 240;
    expect(column.scrollTop).toBe(240);

    fireEvent.click(screen.getByRole("button", { name: `Show ${SUMMARY.groups[0].standings[1].code} (${SUMMARY.groups[0].standings[1].name}) details` }));
    expect(column.scrollTop).toBe(0);
  });

  it("lists a team's upcoming fixtures, three at most", () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    const upcoming = MEXICO.recentFixtures.map((fixture, index) => ({
      ...fixture,
      id: `upcoming-${index}`,
      status: "SCHEDULED",
    }));
    renderClient({ initialTeamSnapshot: { ...MEXICO, upcomingFixtures: upcoming } });

    const card = screen.getByTestId("world-cup-selected-team");
    const section = within(card).getByText("Upcoming").parentElement as HTMLElement;
    expect(upcoming.length).toBeGreaterThan(3);
    expect(within(section).getAllByText("Mexico")).toHaveLength(3);
  });

  it("says so when a team's snapshot has nothing to show", () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    const bare: WorldCupTeamSnapshot = {
      ...MEXICO,
      standing: null,
      recentFixtures: [],
      upcomingFixtures: [],
      form: { ...MEXICO.form, sequence: [] },
    };
    renderClient({ initialTeamSnapshot: bare });
    expect(screen.getByText("This snapshot has no standings or fixtures for Mexico.")).toBeInTheDocument();
  });

  it("loads a team snapshot that the server did not send", async () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    let resolve: (value: unknown) => void = () => {};
    global.fetch = jest.fn(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    ) as unknown as typeof fetch;

    renderClient();
    expect(screen.getByRole("status")).toHaveTextContent("Loading team snapshot…");
    expect(global.fetch).toHaveBeenCalledWith("/api/world-cup/teams/mexico", expect.anything());

    await act(async () => {
      resolve({ ok: true, json: async () => MEXICO });
    });
    expect(await screen.findByText("Form (last 5)")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the API error when a team snapshot fails to load", async () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    global.fetch = jest.fn(async () => ({
      ok: false,
      json: async () => ({ error: "Team snapshot unavailable" }),
    })) as unknown as typeof fetch;

    renderClient();
    expect(await screen.findByRole("alert")).toHaveTextContent("Team snapshot unavailable");
  });

  it("asks again on Try again, once per press, and keeps focus in the card", async () => {
    currentSearchParams = new URLSearchParams("team=mexico");
    const fetchMock = jest.fn((): Promise<unknown> => Promise.reject(new TypeError("Failed to fetch")));
    global.fetch = fetchMock as unknown as typeof fetch;
    renderClient();

    const card = screen.getByTestId("world-cup-selected-team");
    expect((await within(card).findByRole("alert")).textContent).toBe("Unable to load team snapshot.");
    // The button sits after the card's live region, so it isn't read out with the error.
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    // It goes while the request runs, so focus is on the team's name.
    expect(within(card).getByRole("heading", { name: "Mexico" })).toHaveFocus();
    expect(within(card).getByRole("status")).toHaveTextContent("Loading team snapshot…");
    expect(await within(card).findByRole("alert")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockResolvedValue({ ok: true, json: async () => MEXICO });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await within(card).findByText("Form (last 5)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("asks ESPN for the tables' crests at three times the size it draws them", () => {
    const { container } = renderClient();
    const crests = Array.from(container.querySelectorAll(".wcup-crest"), (img) => img.getAttribute("src"));

    // Every team in the groups, and the twelve third-place teams again.
    expect(crests).toHaveLength(SUMMARY.groups.flatMap((group) => group.standings).length + 12);
    for (const src of crests) expect(src).toMatch(/\/combiner\/i\?img=\/i\/teamlogos\/.+&w=66&h=66$/);
  });

  it("names each group and third-place row by its team", () => {
    renderClient();
    const headers = (table: string) =>
      within(screen.getByRole("table", { name: table }))
        .getAllByRole("rowheader")
        .map((cell) => cell.getAttribute("aria-label"));

    expect(headers("Group A standings")).toEqual(SUMMARY.groups[0].standings.map((row) => row.name));
    expect(headers("Third-place wildcard race")).toHaveLength(12);
  });

  it("canonicalizes an unknown view and team back to the default route", async () => {
    currentSearchParams = new URLSearchParams("view=bad&team=atlantis");
    renderClient();

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/world-cup-2026", { scroll: false }));
    expect(screen.getByRole("tab", { name: "Group stage" })).toHaveAttribute("aria-selected", "true");
  });

  it("falls back to the raw dates when the tournament window will not parse", () => {
    renderClient({
      summary: { ...SUMMARY, tournament: { ...SUMMARY.tournament, startDate: "TBD", endDate: "later" } },
    });
    expect(screen.getByText("TBD to later")).toBeInTheDocument();
  });
});
