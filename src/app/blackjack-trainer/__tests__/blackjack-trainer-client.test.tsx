import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Card, Rank } from "@/lib/blackjack/cards";
import { BLACKJACK_PROGRESS_STORAGE_KEY, parseBlackjackProgress } from "@/lib/blackjack/progress";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { BlackjackTrainerClient } from "../blackjack-trainer-client";

const cards = (...ranks: Rank[]): Card[] => ranks.map((rank) => ({ rank, suit: "spades" }));
/** Pads a known opening with low cards so the shoe is long enough to skip a reshuffle. */
const shoeOf = (...ranks: Rank[]) => () => [...cards(...ranks), ...Array.from({ length: 100 }, () => cards("2")[0])];

const saved = () => parseBlackjackProgress(window.localStorage.getItem(BLACKJACK_PROGRESS_STORAGE_KEY));

describe("BlackjackTrainerClient", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetBrowserStorageMemory();
  });

  it("renders the table with one h1 and waits for a deal", () => {
    render(<BlackjackTrainerClient />);
    expect(screen.getByRole("heading", { level: 1, name: "Blackjack Trainer" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Table" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: /Deal a hand/ })).toBeVisible();
    expect(screen.getByText("No decisions graded yet this visit.")).toBeVisible();
    expect(screen.getByText(/saved in this browser only/)).toBeVisible();
  });

  it("grades a correct stand, plays the dealer out, and saves the record", () => {
    // player 10, 9 against a dealer 6 with a 10 in the hole, who then draws a king and busts
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "6", "9", "10", "K")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));

    expect(within(screen.getByLabelText("Dealer")).getByLabelText("Face-down card")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Split/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Surrender/ })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: /Stand/ }));
    expect(screen.getByText("Correct. Hard 19 against 6 is a stand.")).toBeVisible();
    expect(screen.getByText("Win, the dealer busted with 26. Net +1 unit.")).toBeVisible();
    expect(screen.getByText(/1 of 1 decision correct this visit, net \+1 unit\./)).toBeVisible();
    expect(screen.getByRole("button", { name: /Deal next hand/ })).toBeVisible();
    expect(saved()).toMatchObject({ decisions: 1, correct: 1, hands: 1, wins: 1, netUnits: 1, mistakes: [] });
  });

  it("names the right play after a mistake and lists it under progress", () => {
    // player hard 16 against a ten, where the chart surrenders
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "10", "6", "7")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));
    fireEvent.click(screen.getByRole("button", { name: "Show the play" }));
    expect(screen.getByText("Basic strategy here is to surrender.")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Stand/ }));
    expect(screen.getByText("Hard 16 against 10 is a surrender, and you stood.")).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Progress" }));
    expect(screen.getByText("Hard 16 against 10")).toBeVisible();
    expect(screen.getByText("You stood, and the play is surrender.")).toBeVisible();
    expect(screen.getByText("0% of 1")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear the record" }));
    expect(screen.getByText(/Nothing is recorded yet/)).toBeVisible();
    expect(saved().decisions).toBe(0);
  });

  it("keeps focus on the reset row as it swaps its buttons", async () => {
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "6", "9", "10", "K")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));
    fireEvent.click(screen.getByRole("button", { name: /Stand/ }));
    fireEvent.click(screen.getByRole("tab", { name: "Progress" }));

    fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Reset progress" })).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
    // The second half of a double click on Reset progress lands here, and keeps the record.
    fireEvent.click(screen.getByRole("button", { name: "Clear the record" }), { detail: 2 });
    expect(saved().decisions).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Clear the record" }));
    await waitFor(() => expect(screen.getByText(/Nothing is recorded yet/)).toHaveFocus());
  });

  it("plays from the keyboard on the table and ignores the same keys anywhere else", () => {
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "6", "9", "10", "K")} />);
    const table = screen.getByRole("group", { name: "Blackjack table" });
    const elsewhere = [document.body, screen.getByRole("tab", { name: "Table" }), screen.getByLabelText("Table rules")];

    elsewhere.forEach((element) => fireEvent.keyDown(element, { key: "n" }));
    expect(screen.getByRole("button", { name: /Deal a hand/ })).toBeVisible();

    fireEvent.keyDown(table, { key: "n" });
    expect(screen.getByRole("button", { name: /Stand/ })).toBeVisible();
    expect(table).toHaveFocus();

    // Every button that has a key prints it.
    const show = screen.getByRole("button", { name: "Show the play" });
    expect(show).toHaveAttribute("aria-keyshortcuts", "?");
    expect(show).toHaveTextContent("Show the play?");
    fireEvent.keyDown(table, { key: "?" });
    expect(screen.getByRole("button", { name: "Hide the play" })).toBeVisible();

    elsewhere.forEach((element) => fireEvent.keyDown(element, { key: "s" }));
    expect(saved().decisions).toBe(0);
    fireEvent.keyDown(table, { key: "s" });
    expect(saved().decisions).toBe(1);
  });

  it("keeps the chosen table and redraws the chart for it", () => {
    render(<BlackjackTrainerClient />);
    fireEvent.change(screen.getByLabelText("Table rules"), { target: { value: "h17-6to5" } });
    expect(saved().rulesId).toBe("h17-6to5");

    fireEvent.click(screen.getByRole("tab", { name: "Strategy chart" }));
    expect(screen.getByText(/the chart for the “6 decks, 6 to 5 blackjack” table/)).toBeVisible();
    expect(screen.getByRole("table", { name: "Hard totals" })).toBeVisible();
    expect(screen.getByRole("table", { name: "Soft totals" })).toBeVisible();
    expect(screen.getByRole("table", { name: "Pairs" })).toBeVisible();
    // no surrender at this table, so the key leaves it out
    expect(within(screen.getByRole("list", { name: "Chart key" })).queryByText(/Surrender/)).not.toBeInTheDocument();
  });

  it("checks a running count in the counting drill", () => {
    render(<BlackjackTrainerClient shuffleDeck={() => cards("5", "K", "2", "3")} />);
    fireEvent.click(screen.getByRole("tab", { name: "Counting drill" }));
    fireEvent.click(screen.getByRole("button", { name: "Start counting" }));
    expect(screen.getByLabelText("Five of spades")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Add one" }));
    fireEvent.click(screen.getByRole("button", { name: "Check count" }));
    expect(screen.getByText("Correct, the running count is +1.")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Next card" }));
    fireEvent.click(screen.getByRole("button", { name: "Check count" }));
    expect(screen.getByText("The running count is 0, and you had +1.")).toBeVisible();
    expect(screen.getByText("1 of 2 checks correct this deck.")).toBeVisible();
    expect(saved()).toMatchObject({ countChecks: 2, countCorrect: 1 });
  });

  it("moves focus on from the drill buttons that leave with their own press", () => {
    render(<BlackjackTrainerClient shuffleDeck={() => cards("5", "K")} />);
    fireEvent.click(screen.getByRole("tab", { name: "Counting drill" }));
    fireEvent.click(screen.getByRole("button", { name: "Start counting" }));
    expect(screen.getByRole("button", { name: "Subtract one" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Next card" }));
    expect(screen.queryByRole("button", { name: "Next card" })).not.toBeInTheDocument();
    const check = screen.getByRole("button", { name: "Check count" });
    expect(check).toHaveFocus();
    // An Enter still held from Next card checks nothing, and the second half of a double click keeps the deck.
    expect(fireEvent.keyDown(check, { key: "Enter", repeat: true })).toBe(false);
    const again = screen.getByRole("button", { name: "Start over" });
    fireEvent.click(again, { detail: 2 });
    expect(screen.getByText("Card 2 of 2")).toBeVisible();

    // Start over stays on the page, so it keeps its focus.
    again.focus();
    fireEvent.click(again);
    expect(screen.getByText("Card 1 of 2")).toBeVisible();
    expect(again).toHaveFocus();
  });

  it("reads a count below zero typed key by key", async () => {
    const user = userEvent.setup();
    render(<BlackjackTrainerClient shuffleDeck={() => cards("K", "5")} />);
    await user.click(screen.getByRole("tab", { name: "Counting drill" }));
    await user.click(screen.getByRole("button", { name: "Start counting" }));

    const field = screen.getByLabelText("Your running count");
    expect(field).not.toHaveAttribute("inputmode");
    await user.click(field);
    await user.keyboard("-1");
    expect(field).toHaveValue(-1);
    await user.click(screen.getByRole("button", { name: "Check count" }));
    expect(screen.getByText("Correct, the running count is -1.")).toBeVisible();

    // Past the end of the range, or left empty, it settles on a count it can check.
    await user.click(field);
    await user.keyboard("60");
    await user.tab();
    expect(field).toHaveValue(52);
    await user.clear(field);
    await user.tab();
    expect(field).toHaveValue(0);

    // The step buttons stop where the field does.
    for (const [name, end] of [["Add one", 52], ["Subtract one", -52]] as const) {
      await user.clear(field);
      await user.type(field, String(end));
      await user.click(screen.getByRole("button", { name }));
      expect(field).toHaveValue(end);
    }
  });

  it("has a word for splitting tens, and none for any other split", () => {
    // player king and queen against a dealer 6
    const tens = render(<BlackjackTrainerClient shuffleShoe={shoeOf("K", "6", "Q", "10")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));
    fireEvent.click(screen.getByRole("button", { name: /Split/ }));
    expect(screen.getByText("Pair of 10s against 6 is a stand, and you split.")).toBeVisible();
    expect(screen.getByText(/Splitting tens gets a look/)).toBeVisible();

    // The remark belongs to that one decision, so the next one clears it.
    fireEvent.click(screen.getByRole("button", { name: /Hit/ }));
    expect(screen.queryByText(/Splitting tens/)).not.toBeInTheDocument();
    tens.unmount();

    // player eights against a dealer 6, where the chart splits
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("8", "6", "8", "10")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));
    fireEvent.click(screen.getByRole("button", { name: /Split/ }));
    expect(screen.getByText("Correct. Pair of 8s against 6 is a split.")).toBeVisible();
    expect(screen.queryByText(/Splitting tens/)).not.toBeInTheDocument();
  });

  it("keeps focus in the action row and speaks each deal", () => {
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "6", "9", "10", "K")} />);
    const deal = screen.getByRole("button", { name: /Deal a hand/ });
    deal.focus();
    fireEvent.click(deal);
    expect(screen.getByRole("button", { name: /Hit/ })).toHaveFocus();
    expect(screen.getByText("You have 19, the dealer shows 6.").closest("[role='status']")).not.toBeNull();

    const stand = screen.getByRole("button", { name: /Stand/ });
    stand.focus();
    fireEvent.click(stand);
    expect(screen.getByRole("button", { name: /Deal next hand/ })).toHaveFocus();
    expect(screen.queryByText(/the dealer shows/)).not.toBeInTheDocument();
  });

  it("plays nothing for a held key, or for the second half of a double click on Deal or the last play", () => {
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "6", "9", "10", "K")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));
    const hit = screen.getByRole("button", { name: /Hit/ });
    fireEvent.click(hit, { detail: 2 });
    // A key held down plays once, and the browser would press the button again for each repeat of Enter.
    expect(fireEvent.keyDown(hit, { key: "Enter", repeat: true })).toBe(false);
    fireEvent.keyDown(hit, { key: "h", repeat: true });
    expect(screen.getByText(/No decisions graded yet this visit\./)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Stand/ }));
    fireEvent.click(screen.getByRole("button", { name: /Deal next hand/ }), { detail: 2 });
    expect(screen.getByText("Win, the dealer busted with 26. Net +1 unit.")).toBeVisible();
  });

  it("plays the third press of a quick run that began on Deal", () => {
    render(<BlackjackTrainerClient shuffleShoe={shoeOf("10", "6", "9", "10", "K")} />);
    fireEvent.click(screen.getByRole("button", { name: /Deal a hand/ }));
    const stand = screen.getByRole("button", { name: /Stand/ });
    fireEvent.click(stand, { detail: 2 });
    fireEvent.click(stand, { detail: 3 });
    expect(screen.getByText("Correct. Hard 19 against 6 is a stand.")).toBeVisible();
  });
});
