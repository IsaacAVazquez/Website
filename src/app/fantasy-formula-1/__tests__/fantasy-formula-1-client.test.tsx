import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Formula1DriverStanding, Formula1Summary } from "@/types/formula1";
import { getFantasyFormula1StorageKey } from "@/lib/fantasyFormula1";
import { FantasyFormula1Client } from "../fantasy-formula-1-client";
import { DEFAULT_FANTASY_FORMULA1_STATE } from "../fantasy-formula-1-state";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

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

function driver(
  position: number,
  driverNumber: number,
  driverName: string,
  acronym: string,
  teamName: string,
  points: number,
  pointsDelta: number
): Formula1DriverStanding {
  return {
    position,
    previousPosition: position + 1,
    driverNumber,
    driverName,
    broadcastName: `${driverName.charAt(0)} ${driverName.split(" ").at(-1) ?? driverName}`,
    acronym,
    teamName,
    teamColor: null,
    headshotUrl: null,
    points,
    pointsBeforeRace: points - pointsDelta,
    pointsDelta,
  };
}

function createSummary(overrides: Partial<Formula1Summary> = {}): Formula1Summary {
  const summary: Formula1Summary = {
    sourceLabel: "OpenF1 historical snapshot",
    sourceUrls: {
      docs: "https://openf1.org/docs/",
      apiBase: "https://openf1.org/",
      meetings: "https://api.openf1.org/v1/meetings",
      sessions: "https://api.openf1.org/v1/sessions",
      drivers: "https://api.openf1.org/v1/drivers",
      driverStandings: "https://api.openf1.org/v1/championship_drivers",
      constructorStandings: "https://api.openf1.org/v1/championship_teams",
    },
    season: 2026,
    generatedAt: "2026-04-15T00:00:00.000Z",
    defaultMeetingKey: "1283",
    standingsMeetingKey: "1282",
    meetings: [],
    driverStandings: [
      driver(1, 4, "Lando Norris", "NOR", "McLaren", 90, 25),
      driver(2, 63, "George Russell", "RUS", "Mercedes", 72, 18),
      driver(3, 16, "Charles Leclerc", "LEC", "Ferrari", 55, 12),
      driver(4, 12, "Kimi Antonelli", "ANT", "Mercedes", 40, 8),
      driver(5, 87, "Oliver Bearman", "BEA", "Haas", 25, 6),
      driver(6, 77, "Valtteri Bottas", "BOT", "Cadillac", 8, 2),
    ],
    constructorStandings: [
      {
        position: 1,
        previousPosition: 1,
        teamName: "McLaren",
        teamColor: null,
        points: 130,
        pointsBeforeRace: 90,
        pointsDelta: 40,
      },
      {
        position: 2,
        previousPosition: 2,
        teamName: "Mercedes",
        teamColor: null,
        points: 112,
        pointsBeforeRace: 86,
        pointsDelta: 26,
      },
      {
        position: 3,
        previousPosition: 4,
        teamName: "Cadillac",
        teamColor: null,
        points: 18,
        pointsBeforeRace: 12,
        pointsDelta: 6,
      },
    ],
    seasonMetrics: {
      season: 2026,
      totalRaces: 24,
      completedRaces: 4,
      upcomingRaces: 20,
      sprintWeekends: 6,
    },
    nextMeeting: {
      key: "1283",
      name: "Saudi Arabian Grand Prix",
      officialName: "FORMULA 1 SAUDI ARABIAN GRAND PRIX 2026",
      location: "Jeddah",
      countryName: "Saudi Arabia",
      countryCode: "KSA",
      countryFlag: null,
      circuitKey: "149",
      circuitShortName: "Jeddah",
      circuitType: "Street",
      circuitImage: null,
      gmtOffset: "03:00:00",
      startAt: "2026-04-17T15:00:00+00:00",
      endAt: "2026-04-19T19:00:00+00:00",
      status: "upcoming",
      hasSprint: true,
      raceSessionKey: "11269",
      raceStartsAt: "2026-04-19T17:00:00+00:00",
      sessions: [],
      classification: [],
      podium: [],
      resultPublished: false,
    },
    lastCompletedMeeting: null,
  };

  return { ...summary, ...overrides };
}

// The optimizer returns no lineup for the base slate's six drivers, so this
// one adds three more for it to fill a team from.
function createDeeperSummary(): Formula1Summary {
  return createSummary({
    driverStandings: [
      ...createSummary().driverStandings,
      driver(7, 11, "Sergio Perez", "PER", "Cadillac", 4, 1),
      driver(8, 18, "Lance Stroll", "STR", "Aston Martin", 2, 0),
      driver(9, 22, "Yuki Tsunoda", "TSU", "Red Bull Racing", 1, 0),
    ],
  });
}

describe("FantasyFormula1Client", () => {
  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockClear();
    mockReplace.mockClear();
    window.localStorage.clear();
    resetBrowserStorageMemory();
  });

  it("shows the default sort on Back to the bare URL while the server's state still names the sort left", async () => {
    // Back keeps the props of the last server render, here the projection sort.
    render(
      <FantasyFormula1Client
        initialState={{ ...DEFAULT_FANTASY_FORMULA1_STATE, sort: "projection" }}
        summary={createSummary()}
      />
    );

    const sorts = screen.getByRole("group", { name: "Sort assets by" });
    expect(within(sorts).getByRole("button", { name: "Value" })).toHaveAttribute("aria-pressed", "true");
    expect(within(sorts).getByRole("button", { name: "Projection" })).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(mockReplace).not.toHaveBeenCalled());
  });

  it("replaces a retired view and invalid sort while keeping the shared filter and unrelated parameters", () => {
    currentSearchParams = new URLSearchParams("view=assets&sort=bad&focus=constructors&ref=weekly");
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);

    expect(mockReplace).toHaveBeenCalledWith("/fantasy-formula-1?focus=constructors&ref=weekly", { scroll: false });
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Add Cadillac")).toBeVisible();
    expect(screen.queryByLabelText("Add Valtteri Bottas")).toBeNull();
  });

  it("adds and clears a kind filter without losing the sort or unrelated parameters", async () => {
    const user = userEvent.setup();
    currentSearchParams = new URLSearchParams("ref=weekly&sort=price");
    const props = { initialState: DEFAULT_FANTASY_FORMULA1_STATE, summary: createSummary() };
    const { rerender } = render(<FantasyFormula1Client {...props} />);
    const filters = within(screen.getByRole("group", { name: "Filter assets by kind" }));
    await user.click(filters.getByRole("button", { name: "Drivers" }));
    expect(mockPush).toHaveBeenLastCalledWith("/fantasy-formula-1?ref=weekly&sort=price&focus=drivers", { scroll: false });

    currentSearchParams = new URLSearchParams("ref=weekly&sort=price&focus=drivers");
    rerender(<FantasyFormula1Client {...props} />);
    expect(screen.getByLabelText("Add Valtteri Bottas")).toBeVisible();
    expect(screen.queryByLabelText("Add Cadillac")).toBeNull();
    await user.click(filters.getByRole("button", { name: "Drivers", pressed: true }));
    expect(mockPush).toHaveBeenLastCalledWith("/fantasy-formula-1?ref=weekly&sort=price", { scroll: false });
  });

  it.each(["Price", "Projection", "Form"])("orders the board by descending %s and clears the default sort from the URL", async (label) => {
    const user = userEvent.setup();
    currentSearchParams = new URLSearchParams(`focus=drivers&sort=${label.toLowerCase()}`);
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    const board = within(screen.getByRole("region", { name: "Formula 1 fantasy asset board" }));
    const column = board.getByRole<HTMLTableCellElement>("columnheader", { name: label }).cellIndex;
    const values = board.getAllByRole<HTMLTableRowElement>("row").slice(1).map((row) =>
      Number.parseFloat(row.cells[column].textContent!.replace(/^\$/, ""))
    );
    expect(values[0]).toBeGreaterThan(values.at(-1)!);
    expect(values).toEqual([...values].sort((a, b) => b - a));

    const sorts = within(screen.getByRole("group", { name: "Sort assets by" }));
    expect(sorts.getByRole("button", { name: label, pressed: true })).toBeVisible();
    await user.click(sorts.getByRole("button", { name: "Value" }));
    expect(mockPush).toHaveBeenCalledWith("/fantasy-formula-1?focus=drivers", { scroll: false });
  });

  it("persists lock changes and removes a locked pick from both the slate and the saved team", async () => {
    const user = userEvent.setup();
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    const board = within(screen.getByRole("region", { name: "Formula 1 fantasy asset board" }));
    const lineup = within(screen.getByTestId("fantasy-formula-1-lineup"));
    const saved = () => JSON.parse(window.localStorage.getItem(getFantasyFormula1StorageKey(2026))!);

    await user.click(board.getByLabelText("Add Valtteri Bottas"));
    await user.click(board.getByLabelText("Add Cadillac"));
    await user.click(lineup.getByLabelText("Lock Valtteri Bottas"));
    expect(saved().lockedAssetIds).toEqual(["driver-77"]);
    await user.click(lineup.getByLabelText("Unlock Valtteri Bottas"));
    expect(saved().lockedAssetIds).toEqual([]);
    await user.click(lineup.getByLabelText("Lock Cadillac"));
    await user.click(board.getByLabelText("Remove Cadillac"));
    expect(board.getByLabelText("Add Cadillac")).toBeEnabled();
    expect(lineup.queryByLabelText("Unlock Cadillac")).toBeNull();
    expect(saved()).toEqual({ driverIds: ["driver-77"], constructorIds: [], lockedAssetIds: [] });
  });

  it("selects, removes, and persists lineup assets", async () => {
    const user = userEvent.setup();
    render(
      <FantasyFormula1Client
        initialState={DEFAULT_FANTASY_FORMULA1_STATE}
        summary={createSummary()}
      />
    );

    await user.click(screen.getByLabelText("Add Valtteri Bottas"));
    await user.click(screen.getByLabelText("Add Cadillac"));

    expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent(
      "Valtteri Bottas"
    );
    expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Cadillac");

    await waitFor(() => {
      expect(window.localStorage.getItem(getFantasyFormula1StorageKey(2026))).toContain(
        "driver-77"
      );
    });

    // The slate's Remove carries the same name, so the lineup's is the one clicked.
    await user.click(
      within(screen.getByTestId("fantasy-formula-1-lineup")).getByLabelText("Remove Valtteri Bottas")
    );

    expect(screen.getByTestId("fantasy-formula-1-lineup")).not.toHaveTextContent(
      "Valtteri Bottas"
    );
  });

  it("moves focus to a pick that is left when a slot's Remove takes its slot away", async () => {
    const user = userEvent.setup();
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    for (const name of ["Lando Norris", "Oliver Bearman", "Valtteri Bottas", "Cadillac"]) {
      await user.click(screen.getByLabelText(`Add ${name}`));
    }
    const lineup = within(screen.getByTestId("fantasy-formula-1-lineup"));
    const remove = async (name: string) => {
      act(() => lineup.getByLabelText(`Remove ${name}`).focus());
      await user.keyboard("{Enter}");
    };

    await remove("Oliver Bearman");
    expect(lineup.getByLabelText("Lock Valtteri Bottas")).toHaveFocus();
    // Empty driver slots follow it, so the next pick is the constructor.
    await remove("Valtteri Bottas");
    expect(lineup.getByLabelText("Lock Cadillac")).toHaveFocus();
    await remove("Cadillac");
    expect(lineup.getByLabelText("Lock Lando Norris")).toHaveFocus();
    await remove("Lando Norris");
    expect(lineup.getByRole("button", { name: "Reset" })).toHaveFocus();
  });

  it("restores and resets persisted lineup state", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      getFantasyFormula1StorageKey(2026),
      JSON.stringify({
        driverIds: ["driver-77"],
        constructorIds: ["constructor-cadillac"],
        lockedAssetIds: ["driver-77"],
      })
    );

    render(
      <FantasyFormula1Client
        initialState={DEFAULT_FANTASY_FORMULA1_STATE}
        summary={createSummary()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent(
        "Valtteri Bottas"
      );
    });
    expect(screen.getByLabelText("Unlock Valtteri Bottas")).toBeInTheDocument();

    // A locked pick makes Reset ask once, and keeping the team puts focus back on Reset.
    const reset = screen.getByRole("button", { name: "Reset" });
    await user.click(reset);
    expect(reset).toHaveAccessibleName("Clear the team and its locks?");
    expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Valtteri Bottas");
    await user.click(screen.getByRole("button", { name: "Keep the team" }));
    expect(reset).toHaveAccessibleName("Reset");
    expect(reset).toHaveFocus();
    expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Valtteri Bottas");

    await user.click(reset);
    await user.click(screen.getByRole("button", { name: "Clear the team and its locks?" }));

    await waitFor(() => {
      expect(screen.getByTestId("fantasy-formula-1-lineup")).not.toHaveTextContent(
        "Valtteri Bottas"
      );
    });
    expect(reset).toHaveAccessibleName("Reset");
  });

  it("asks before Reset clears a team with no locks, and a double click can't answer it", async () => {
    const user = userEvent.setup();
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    const lineup = screen.getByTestId("fantasy-formula-1-lineup");
    const reset = screen.getByRole("button", { name: "Reset" });

    // An empty garage has nothing to lose, so there is nothing to ask.
    await user.click(reset);
    expect(reset).toHaveAccessibleName("Reset");

    await user.click(screen.getByLabelText("Add Valtteri Bottas"));
    await user.click(reset);
    expect(reset).toHaveAccessibleName("Clear the team?");
    const keep = screen.getByRole("button", { name: "Keep the team" });
    expect(keep).toHaveFocus();
    // On a wide screen the keep button lands under the pointer, so a double click ends on it.
    fireEvent.click(keep, { detail: 2 });
    expect(reset).toHaveAccessibleName("Clear the team?");
    await user.click(keep);
    expect(reset).toHaveAccessibleName("Reset");

    await user.dblClick(reset);
    expect(reset).toHaveAccessibleName("Clear the team?");
    expect(lineup).toHaveTextContent("Valtteri Bottas");

    await user.click(reset);
    expect(lineup).not.toHaveTextContent("Valtteri Bottas");
    expect(reset).toHaveAccessibleName("Reset");
    expect(reset).toHaveFocus();
  });

  it("asks for a press of its own after a double tap on Reset", () => {
    window.localStorage.setItem(
      getFantasyFormula1StorageKey(2026),
      JSON.stringify({ driverIds: ["driver-77"], constructorIds: [], lockedAssetIds: [] })
    );
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    // Safari and Firefox call every tap a first click, so only the time between two of them tells.
    const tap = (button: HTMLElement) => {
      fireEvent(button, Object.assign(new MouseEvent("pointerdown", { bubbles: true }), { pointerType: "touch" }));
      fireEvent.click(button, { detail: 1 });
    };

    const reset = screen.getByRole("button", { name: "Reset" });
    tap(reset);
    tap(reset);
    expect(reset).toHaveAccessibleName("Clear the team?");
    expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Valtteri Bottas");
    // On a wide screen the second tap lands on the keep button.
    tap(screen.getByRole("button", { name: "Keep the team" }));
    expect(reset).toHaveAccessibleName("Clear the team?");
  });

  it("keeps team edits usable when durable storage is blocked, and says they won't last", async () => {
    const user = userEvent.setup();
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    const write = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });
    const notice = "Browser storage is unavailable. Changes will last only while this page stays open.";
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    try {
      await user.click(screen.getByLabelText("Add Valtteri Bottas"));
      expect(screen.getByText(notice).parentElement).toHaveAttribute("role", "status");
      await user.click(screen.getByLabelText("Add Cadillac"));
      expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Valtteri Bottas");
      expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Cadillac");
    } finally {
      write.mockRestore();
    }
  });

  // The team, the entered prices, and the race notebook each save under a key of their own.
  it.each([
    ["anything", ""],
    ["the team", "lineup"],
    ["an entered price", "prices"],
    ["a race record", "results"],
  ])("prints one storage warning when the browser can't save %s", (_, store) => {
    const setItem = Storage.prototype.setItem;
    const write = jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith(`fantasy-formula-1-${store}`)) throw new DOMException("Storage is full", "QuotaExceededError");
      setItem.call(this, key, value);
    });
    try {
      render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createDeeperSummary()} />);
      fireEvent.click(screen.getByRole("button", { name: "Use option 1" }));
      fireEvent.change(screen.getByLabelText(/^Valtteri Bottas, \$m/), { target: { value: "5" } });
      fireEvent.click(screen.getByText("Record current lineup"));
      expect(screen.getByText(/^Recorded the lineup for Saudi Arabian Grand Prix\./)).toBeInTheDocument();
      expect(screen.getAllByText(/^Browser storage is unavailable/).map((line) => line.textContent)).toEqual([
        "Browser storage is unavailable. Changes will last only while this page stays open.",
      ]);
    } finally {
      write.mockRestore();
    }
  });

  it("receives another tab's edit and includes it in the next save", async () => {
    const user = userEvent.setup();
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
    const key = getFantasyFormula1StorageKey(2026);
    const value = JSON.stringify({ driverIds: ["driver-77"], constructorIds: [], lockedAssetIds: [] });
    act(() => {
      window.localStorage.setItem(key, value);
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
    });
    expect(screen.getByTestId("fantasy-formula-1-lineup")).toHaveTextContent("Valtteri Bottas");
    await user.click(screen.getByLabelText("Add Cadillac"));
    expect(JSON.parse(window.localStorage.getItem(key)!)).toMatchObject({
      driverIds: ["driver-77"], constructorIds: ["constructor-cadillac"],
    });
  });

  it("prints the projection with the one not-the-official-game line beside it", () => {
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);

    const garage = screen.getByTestId("fantasy-formula-1-lineup");
    const readout = within(garage).getByText("Projected points", { selector: "dt" }).parentElement as HTMLElement;
    expect(within(readout).getByText("0 of 7 picked")).toBeInTheDocument();
    // The page says it is not the official game once, in the garage beside the projection.
    expect(screen.getAllByText(/not the official F1 Fantasy game/)).toHaveLength(1);
    expect(within(garage).getByText(/It is\s+not the official F1 Fantasy game\./)).toBeInTheDocument();
  });

  it("offers three model lineups beside the garage and makes one the team", async () => {
    const user = userEvent.setup();
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createDeeperSummary()} />);

    const lineups = screen.getByTestId("fantasy-formula-1-lineups");
    const first = within(lineups).getByRole("button", { name: "Use option 1" });
    await user.click(first);

    const garage = screen.getByTestId("fantasy-formula-1-lineup");
    expect(within(garage).getAllByRole("button", { name: /^Remove / })).toHaveLength(7);
    const card = within(lineups).getByText("Option 1").closest("li") as HTMLElement;
    // The pressed button stays mounted as the card's label, so keyboard focus stays on the card.
    const label = within(card).getByRole("button", { name: "Your team" });
    expect(label).toHaveAttribute("aria-disabled", "true");
    expect(label).toHaveFocus();
  });

  it("prints the next race in the status line with its start time and zone", () => {
    const base = createSummary();
    render(
      <FantasyFormula1Client
        initialState={DEFAULT_FANTASY_FORMULA1_STATE}
        summary={createSummary({
          // 04:00 UTC on race day is still the evening before in Pacific time.
          nextMeeting: { ...base.nextMeeting!, name: "Australian Grand Prix", raceStartsAt: "2026-03-08T04:00:00+00:00" },
        })}
      />
    );

    expect(screen.getByText(/^2026 season · /)).toHaveTextContent(
      "Next race Australian Grand Prix, Mar 7, 8:00 PM PST"
    );
  });

  it("says the season is complete and what the projections use once no race is left", () => {
    const base = createSummary();
    render(
      <FantasyFormula1Client
        initialState={DEFAULT_FANTASY_FORMULA1_STATE}
        summary={createSummary({
          nextMeeting: null,
          seasonMetrics: { ...base.seasonMetrics, completedRaces: 24, upcomingRaces: 0 },
          lastCompletedMeeting: { ...base.nextMeeting!, name: "Abu Dhabi Grand Prix" },
        })}
      />
    );

    expect(screen.getByText(/^2026 season · /)).toHaveTextContent(
      /· Season complete, so the projections use the final standings and the Abu Dhabi Grand Prix result$/
    );
  });

  it("keeps an asset's price and projection in its own cell for a phone, with the rest behind More", () => {
    render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);

    const row = screen.getByLabelText("Add Valtteri Bottas").closest("tr") as HTMLElement;
    // The cell with the asset's name is the row's header, and is named by it alone.
    const assetCell = within(row).getByRole("rowheader", { name: "Valtteri Bottas" });
    const more = assetCell.querySelector("details") as HTMLDetailsElement;

    // The stylesheet hides this below 640px only, so the class is what is checked.
    expect(more).toHaveClass("sm:hidden");
    expect(more.querySelector("summary")).toHaveTextContent(/^Valtteri Bottas, \$[\d.]+m model · [\d.]+ projected/);
    for (const label of ["Type", "Standing", "Value", "Form", "Risk"]) {
      expect(within(more).getByText(label, { selector: "dt" })).toBeInTheDocument();
    }
    // One Add button per asset, whatever the width.
    expect(within(row).getAllByRole("button", { name: /^Add / })).toHaveLength(1);
  });

  it("brings a sort or filter button that takes focus fully into the row a phone scrolls", () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    try {
      render(<FantasyFormula1Client initialState={DEFAULT_FANTASY_FORMULA1_STATE} summary={createSummary()} />);
      const constructors = within(screen.getByRole("group", { name: "Filter assets by kind" })).getByRole("button", {
        name: "Constructors",
      });

      act(() => constructors.focus());

      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
      expect(scrollIntoView.mock.contexts).toEqual([constructors]);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("renders an empty-state when the snapshot has no usable assets", () => {
    render(
      <FantasyFormula1Client
        initialState={DEFAULT_FANTASY_FORMULA1_STATE}
        summary={createSummary({ driverStandings: [], constructorStandings: [] })}
      />
    );

    expect(screen.getByText("No Formula 1 fantasy assets are available.")).toBeInTheDocument();
  });
});
