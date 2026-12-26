import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsClient } from "../settings/settings-client";
import {
  HOUR,
  fixture,
  isoFromNow,
  league,
  pool,
  readStore,
  resetStore,
  seedStore,
  snapshot,
} from "./fixtures/scorePoolsTestData";

const SNAPSHOT = snapshot([
  league(),
  league({ key: "empty-league", name: "Empty League", fixtures: [] }),
  league({
    key: "sample-cup",
    name: "Sample Cup",
    sample: true,
    generatedAt: isoFromNow(-5 * HOUR),
    sources: { fixtures: "manual entry", odds: "manual entry" },
    fixtures: [fixture({ id: "s-1" }), fixture({ id: "s-2" })],
  }),
]);

function renderSettings() {
  return render(<SettingsClient snapshot={SNAPSHOT} />);
}

const stored = () => readStore().pools[0];

/** Everything the page's status lines say. */
const statuses = () => screen.getAllByRole("status").map((line) => line.textContent);

beforeEach(resetStore);
afterEach(() => {
  jest.restoreAllMocks();
  resetStore();
});

describe("SettingsClient pools", () => {
  it("prompts for a pool when none exists and adds one", async () => {
    const user = userEvent.setup();
    renderSettings();
    expect(screen.getByText(/No pool selected\./)).toBeInTheDocument();

    const pools = screen.getByRole("region", { name: "Pools" });
    await user.selectOptions(within(pools).getByLabelText("League"), "sample-cup");
    await user.type(within(pools).getByLabelText("Name"), "  Cup pool ");
    await user.click(within(pools).getByRole("button", { name: "Add pool" }));

    expect(stored()).toMatchObject({ name: "Cup pool", leagueKey: "sample-cup" });
    expect(within(pools).getByRole("button", { name: "Cup pool", pressed: true })).toBeInTheDocument();
    expect(within(pools).getByLabelText("Name")).toHaveValue("");
    expect(screen.getByRole("heading", { name: "Cup pool" })).toBeInTheDocument();
  });

  it("switches the active pool", async () => {
    const user = userEvent.setup();
    seedStore([pool(), pool({ id: "pool-2", name: "Family pool" })]);
    renderSettings();
    await user.click(screen.getByRole("button", { name: "Family pool" }));
    expect(readStore().activePoolId).toBe("pool-2");
    expect(screen.getByRole("heading", { name: "Family pool" })).toBeInTheDocument();
  });

  it("creates pools and rivals with Enter and reports the result", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.type(within(screen.getByRole("region", { name: "Pools" })).getByLabelText("Name"), "Keyboard pool{Enter}");
    expect(stored().name).toBe("Keyboard pool");
    expect(statuses()).toContain("Added Keyboard pool. Its settings are below.");
    const input = screen.getByLabelText("New rival");
    await user.type(input, "  {Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a name for the rival.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await user.clear(input);
    await user.type(input, "Dana{Enter}");
    expect(stored().rivals[0].name).toBe("Dana");
    expect(statuses()).toContain("Added Dana to Keyboard pool. Enter their picks in the tracker.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("asks before deleting a pool and can back out", async () => {
    const user = userEvent.setup();
    seedStore([pool(), pool({ id: "pool-2", name: "Family pool" })]);
    renderSettings();
    const danger = screen.getByRole("region", { name: "Delete pool" });

    await user.click(within(danger).getByRole("button", { name: "Delete Office pool" }));
    expect(within(danger).getByRole("button", { name: "Keep it" })).toHaveFocus();
    await user.click(within(danger).getByRole("button", { name: "Keep it" }));
    expect(readStore().pools).toHaveLength(2);

    await user.click(within(danger).getByRole("button", { name: "Delete Office pool" }));
    // Switching pools drops a pending confirmation.
    await user.click(screen.getByRole("button", { name: "Family pool" }));
    expect(within(screen.getByRole("region", { name: "Delete pool" })).queryByRole("button", { name: "Keep it" })).not.toBeInTheDocument();

    await user.click(within(screen.getByRole("region", { name: "Delete pool" })).getByRole("button", { name: "Delete Family pool" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete Family pool" }));
    const after = readStore();
    expect(after.pools.map((entry) => entry.id)).toEqual(["pool-1"]);
    expect(after.activePoolId).toBe("pool-1");
    expect(screen.getByRole("heading", { name: "Office pool" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Pools" })).getByLabelText("Name")).toHaveFocus();
    expect(statuses()).toContain("Deleted Family pool and its saved data.");
  });

  it("keeps a pool through a double press on Delete", async () => {
    const user = userEvent.setup();
    seedStore([pool()]);
    renderSettings();
    await user.dblClick(screen.getByRole("button", { name: "Delete Office pool" }));
    expect(readStore().pools).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
  });

  it("says when the browser refuses to save, and never that something was saved", async () => {
    const user = userEvent.setup();
    seedStore([pool({ rivals: [{ id: "r1", name: "Dana", pointsAdjustment: 0, picks: {} }] })]);
    renderSettings();
    expect(screen.queryByText(/Browser storage is unavailable/)).not.toBeInTheDocument();
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    await user.click(screen.getByRole("button", { name: "Remove Dana" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove Dana" }));
    expect(statuses()).toContain("Removed Dana and their picks.");
    expect(statuses()).toContain("Browser storage is unavailable. Changes will last only while this page stays open.");
  });

  // The name has no length limit and the shared button never wraps on its own,
  // so the confirmation has to give way on a phone instead of widening the page.
  it("lets the delete confirmation wrap, and a long pool name wrap inside its button", async () => {
    const user = userEvent.setup();
    seedStore([pool({ name: "Work Champions League pool 2026" })]);
    renderSettings();
    const danger = screen.getByRole("region", { name: "Delete pool" });

    await user.click(within(danger).getByRole("button", { name: "Delete Work Champions League pool 2026" }));
    const confirm = within(danger).getByRole("button", { name: "Confirm delete Work Champions League pool 2026" });
    expect(confirm.parentElement).toHaveClass("flex-wrap");
    expect(confirm.parentElement).toContainElement(within(danger).getByRole("button", { name: "Keep it" }));
    expect(confirm).toHaveClass("sp-btn-wrap");
  });
});

describe("SettingsClient pool settings", () => {
  beforeEach(() => seedStore([pool()]));

  it("persists the basics: name, league, timezone, lock offset", async () => {
    const user = userEvent.setup();
    renderSettings();
    const basics = screen.getByRole("region", { name: "Pool basics" });

    await user.type(within(basics).getByLabelText("Pool name"), "!");
    expect(stored().name).toBe("Office pool!");

    expect(within(basics).getByRole("option", { name: "Empty League · no fixtures" })).toBeDisabled();
    await user.selectOptions(within(basics).getByLabelText("League"), "sample-cup");
    expect(stored().leagueKey).toBe("sample-cup");

    const zone = within(basics).getByLabelText(/^Timezone/);
    expect(zone).toHaveValue("browser");
    await user.selectOptions(zone, "Europe/London");
    expect(stored().timezone).toBe("Europe/London");
    await user.selectOptions(zone, "browser");
    expect(stored().timezone).toBeNull();

    const lock = within(basics).getByLabelText("Lock offset (minutes before kickoff)");
    fireEvent.change(lock, { target: { value: "90" } });
    expect(stored().lockOffsetMinutes).toBe(90);
    fireEvent.change(lock, { target: { value: "5000" } });
    expect(stored().lockOffsetMinutes).toBe(90);
    fireEvent.blur(lock);
    expect(stored().lockOffsetMinutes).toBe(1440);
    expect(lock).toHaveValue(1440);
  });

  it("keeps a cleared name empty while a new one is typed, and brings the old one back when it is left empty", async () => {
    const user = userEvent.setup();
    seedStore([pool({ rivals: [{ id: "r1", name: "Dana", pointsAdjustment: 0, picks: {} }] })]);
    renderSettings();
    const poolName = screen.getByLabelText("Pool name");
    const rivalName = within(screen.getByRole("region", { name: "Rivals" })).getByLabelText("Name");

    await user.type(poolName, "{Backspace>20/}");
    expect(poolName).toHaveValue("");
    await user.tab();
    expect(poolName).toHaveValue("Office pool");
    expect(stored().name).toBe("Office pool");

    await user.clear(poolName);
    await user.type(poolName, "Cup pool");
    await user.clear(rivalName);
    expect(rivalName).toHaveValue("");
    await user.type(rivalName, "Sam Lee");
    expect(stored()).toMatchObject({ name: "Cup pool", rivals: [{ name: "Sam Lee" }] });
  });

  it("asks for the decimal keypad, which has no minus sign on an iPhone, only where a number can't go below zero", () => {
    seedStore([pool({ rivals: [{ id: "r1", name: "Dana", pointsAdjustment: 0, picks: {} }] })]);
    renderSettings();
    expect(screen.getByLabelText("Points adjustment")).not.toHaveAttribute("inputmode");
    expect(screen.getByLabelText("Pool size")).toHaveAttribute("inputmode", "decimal");
  });

  it("puts scoring before the risk settings, which sit in a closed advanced section", async () => {
    const user = userEvent.setup();
    renderSettings();
    const rules = screen.getByRole("region", { name: "Scoring rules" });
    const advanced = screen.getByText("Hide advanced settings").closest("details") as HTMLDetailsElement;
    expect(advanced.open).toBe(false);
    expect(rules.compareDocumentPosition(advanced) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The pool identity and rivals stay outside it.
    expect(advanced).not.toContainElement(screen.getByRole("region", { name: "Pool basics" }));
    expect(advanced).not.toContainElement(screen.getByRole("region", { name: "Rivals" }));
    for (const name of ["Standing and risk", "Rest of the pool", "Odds conversion"]) {
      expect(advanced).toContainElement(screen.getByRole("region", { name }));
    }

    await user.selectOptions(within(advanced).getByLabelText(/^Bookmaker margin removal/), "power");
    expect(stored().devigMethod).toBe("power");
  });

  it("persists the scoring rules, clamped to 0 to 100", async () => {
    const user = userEvent.setup();
    renderSettings();
    const rules = screen.getByRole("region", { name: "Scoring rules" });

    fireEvent.change(within(rules).getByLabelText("Exact score points"), { target: { value: "8" } });
    // An out-of-range value adds its hint to the label, so hold the elements.
    const difference = within(rules).getByLabelText("Winner and goal difference");
    fireEvent.change(difference, { target: { value: "250" } });
    fireEvent.blur(difference);
    const outcome = within(rules).getByLabelText("Correct outcome only");
    fireEvent.change(outcome, { target: { value: "" } });
    fireEvent.blur(outcome);
    await user.selectOptions(within(rules).getByLabelText("Scoring basis"), "finalResult");
    await user.click(within(rules).getByRole("checkbox", { name: "Shootout winner counts as the winner" }));

    expect(stored().rules).toEqual({
      exact: 8,
      correctDifference: 100,
      correctOutcome: 0,
      basis: "finalResult",
      penaltiesCountAsWin: true,
    });
  });

  it("switches the shootout setting off under 90-minute scoring, which never reads it", async () => {
    const user = userEvent.setup();
    renderSettings();
    const rules = screen.getByRole("region", { name: "Scoring rules" });
    const shootout = within(rules).getByRole("checkbox", { name: "Shootout winner counts as the winner" });

    expect(shootout).toBeDisabled();
    expect(shootout).toHaveAccessibleDescription(/only applies under final-result scoring/);

    await user.selectOptions(within(rules).getByLabelText("Scoring basis"), "finalResult");
    expect(shootout).toBeEnabled();
  });

  it("persists the standing, with empty gaps meaning none", async () => {
    const user = userEvent.setup();
    renderSettings();
    const standing = screen.getByRole("region", { name: "Standing and risk" });

    fireEvent.change(within(standing).getByLabelText("My points"), { target: { value: "41" } });
    const above = within(standing).getByLabelText(/^Nearest above \(points\)/);
    fireEvent.change(above, { target: { value: "44" } });
    expect(stored().standing.nearestAbovePoints).toBe(44);
    fireEvent.change(above, { target: { value: "" } });
    fireEvent.change(within(standing).getByLabelText(/^Nearest below \(points\)/), { target: { value: "39" } });
    fireEvent.change(within(standing).getByLabelText("Pool size"), { target: { value: "12.4" } });
    const games = within(standing).getByLabelText("Games remaining");
    fireEvent.change(games, { target: { value: "-3" } });
    fireEvent.blur(games);
    await user.selectOptions(within(standing).getByLabelText("Risk approach"), "chase");

    expect(stored().standing).toEqual({
      myPoints: 41,
      nearestAbovePoints: null,
      nearestBelowPoints: 39,
      poolSize: 12,
      gamesRemaining: 0,
      posture: "chase",
    });
    expect(above).toHaveValue(null);

    // A cleared field without an empty meaning holds its value until it is left.
    fireEvent.change(within(standing).getByLabelText("My points"), { target: { value: "" } });
    expect(stored().standing.myPoints).toBe(41);
    fireEvent.blur(within(standing).getByLabelText("My points"));
    expect(stored().standing.myPoints).toBe(0);
  });

  it("says a gap was typed where a total belongs, and still saves it", async () => {
    const user = userEvent.setup();
    renderSettings();
    const region = screen.getByRole("region", { name: "Standing and risk" });
    const above = within(region).getByLabelText(/^Nearest above/);
    const below = within(region).getByLabelText(/^Nearest below/);
    const mine = within(region).getByLabelText("My points");
    await user.clear(mine);
    await user.type(mine, "20");

    // A real total passes through values below mine on the way, and none of them warn.
    await user.type(above, "2");
    expect(above).not.toHaveAccessibleDescription();
    await user.type(above, "4");
    await user.tab();
    expect(above).not.toHaveAccessibleDescription();

    await user.clear(above);
    await user.type(above, "3");
    expect(above).not.toHaveAccessibleDescription();
    await user.tab();
    expect(above).toHaveAccessibleDescription("Someone above you can't have fewer than your 20 points, so enter their full total.");
    expect(above).toHaveAccessibleName(/^Nearest above \(points\) Leave empty when you lead the pool\.$/);
    expect(stored().standing.nearestAbovePoints).toBe(3);

    await user.type(below, "30");
    await user.tab();
    expect(below).toHaveAccessibleDescription("Someone below you can't have more than your 20 points, so enter their full total.");
    expect(stored().standing.nearestBelowPoints).toBe(30);

    // Level is fine on both sides, and a fix clears the line while the field is still in use.
    await user.clear(above);
    await user.type(above, "20");
    expect(above).not.toHaveAccessibleDescription();
    await user.clear(below);
    await user.type(below, "20");
    await user.tab();
    expect(below).not.toHaveAccessibleDescription();
  });

  it("lets a bounded number be typed digit by digit and snaps it into range on leaving", async () => {
    const user = userEvent.setup();
    renderSettings();
    const standing = screen.getByRole("region", { name: "Standing and risk" });
    const size = within(standing).getByLabelText("Pool size");
    await user.clear(size);
    await user.type(size, "12");
    expect(size).toHaveValue(12);
    expect(stored().standing.poolSize).toBe(12);

    const share = within(screen.getByRole("region", { name: "Rest of the pool" })).getByLabelText(
      /^Share on the single most likely score/,
    );
    await user.clear(share);
    await user.type(share, "0.4");
    expect(share).toHaveValue(0.4);
    expect(stored().field.modalShare).toBe(0.4);

    await user.clear(size);
    await user.type(size, "1");
    expect(within(standing).getByText(/Use a value from 2 to any/)).toBeInTheDocument();
    expect(stored().standing.poolSize).toBe(12);
    await user.tab();
    expect(stored().standing.poolSize).toBe(2);
    expect(size).toHaveValue(2);
    expect(within(standing).queryByText(/Use a value from 2/)).not.toBeInTheDocument();
  });

  it("persists the field model shares", () => {
    renderSettings();
    const field = screen.getByRole("region", { name: "Rest of the pool" });
    fireEvent.change(within(field).getByLabelText(/^Share on the single most likely score/), { target: { value: "0.4" } });
    fireEvent.change(within(field).getByLabelText(/^Total share on the few obvious scores/), { target: { value: "0.7" } });
    expect(stored().field).toEqual({ modalShare: 0.4, chalkShare: 0.7 });
  });

  it("adds, edits, and removes rivals", async () => {
    const user = userEvent.setup();
    renderSettings();
    const rivals = screen.getByRole("region", { name: "Rivals" });
    const add = within(rivals).getByRole("button", { name: "Add rival" });

    await user.click(add);
    await user.type(within(rivals).getByLabelText("New rival"), "   ");
    await user.click(add);
    expect(stored().rivals).toHaveLength(0);

    await user.clear(within(rivals).getByLabelText("New rival"));
    await user.type(within(rivals).getByLabelText("New rival"), " Dana ");
    await user.click(add);
    expect(stored().rivals).toEqual([expect.objectContaining({ name: "Dana", pointsAdjustment: 0, picks: {} })]);
    expect(within(rivals).getByLabelText("New rival")).toHaveValue("");

    const item = within(rivals).getByDisplayValue("Dana").closest("li") as HTMLElement;
    await user.type(within(item).getByLabelText("Name"), "e");
    fireEvent.change(within(item).getByLabelText("Points adjustment"), { target: { value: "7" } });
    expect(stored().rivals[0]).toMatchObject({ name: "Danae", pointsAdjustment: 7 });

    await user.click(within(item).getByRole("button", { name: "Remove Danae" }));
    expect(stored().rivals).toHaveLength(1);
    expect(within(item).getByRole("button", { name: "Keep it" })).toHaveFocus();
    await user.click(within(item).getByRole("button", { name: "Confirm remove Danae" }));
    expect(stored().rivals).toHaveLength(0);
    expect(within(rivals).getByLabelText("New rival")).toHaveFocus();
    expect(statuses()).toContain("Removed Danae and their saved picks.");
  });

  it("reports each league's freshness, fixture count, sources, and sample status", () => {
    renderSettings();
    const table = screen.getByRole("table", { name: "Snapshot status per league" });
    const cells = (name: string) =>
      within(within(table).getByRole("rowheader", { name }).closest("tr") as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
    expect(cells("Test League")).toEqual(["3h ago", "1", "football-data / the-odds-api"]);
    expect(cells("Sample Cup sample")).toEqual(["5h ago", "2", "manual entry / manual entry"]);
    expect(cells("Empty League")[1]).toBe("0");
  });
});
