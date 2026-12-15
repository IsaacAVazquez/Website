import { fireEvent, render, screen, within } from "@testing-library/react";
import { FollowedPlayers } from "../FollowedPlayers";
import type { GolfSummary } from "@/types/golf";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
});

it("pins a followed player and keeps missing rounds separate from zero", () => {
  const summary = {
    tournament: { name: "Test tournament" },
    players: [{ id: "one", name: "Player One" }],
    leaderboard: [
      {
        playerId: "one",
        playerName: "Player One",
        position: "1",
        totalToPar: -5,
        roundScores: [67],
        thru: "F",
        status: "Active",
      },
    ],
  } as unknown as GolfSummary;
  render(<FollowedPlayers summary={summary} onSelect={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Follow a player"), {
    target: { value: "one" },
  });
  const table = screen.getByRole("table");
  expect(within(table).getByText("67")).toBeVisible();
  // The field is on round one, so the three after it have not been played.
  expect(within(table).getAllByText("Not played yet")).toHaveLength(3);
});

it("keeps Not reported for a played round with no figure and lists the picker by name", () => {
  const summary = {
    tournament: { name: "Test tournament" },
    players: [
      { id: "two", name: "Zach Two" },
      { id: "one", name: "Adam One" },
    ],
    leaderboard: [
      { playerId: "two", playerName: "Zach Two", position: "1", totalToPar: -5, roundScores: [67, 68], thru: "F", status: "Active" },
      { playerId: "one", playerName: "Adam One", position: "2", totalToPar: -2, roundScores: [0, 70], thru: "F", status: "Active" },
    ],
  } as unknown as GolfSummary;
  render(<FollowedPlayers summary={summary} onSelect={jest.fn()} />);
  const picker = screen.getByLabelText("Follow a player") as HTMLSelectElement;
  expect(Array.from(picker.options).map((option) => option.text)).toEqual(["Choose to follow", "Adam One", "Zach Two"]);
  fireEvent.change(picker, { target: { value: "one" } });
  const cells = within(screen.getByRole("table")).getAllByRole("cell").map((cell) => cell.textContent);
  expect(cells).toEqual(["2", "-2", "Not reported", "70", "Not played yet", "Not played yet", "F · Active"]);
});
