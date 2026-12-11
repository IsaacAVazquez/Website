import { fireEvent, render, screen } from "@testing-library/react";
import { RaceNotebook } from "../RaceNotebook";
import { f1ResultsKey, parseF1Results } from "@/lib/fantasyFormula1Records";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import type {
  FantasyFormula1Asset,
  FantasyFormula1LineupSummary,
} from "@/types/fantasyFormula1";

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
});
it("freezes a complete lineup and keeps a zero actual result distinct from unknown", () => {
  const assets = Array.from({ length: 7 }, (_, index) => ({
    id: `${index < 5 ? "driver" : "constructor"}-${index}`,
    name: `Pick ${index}`,
    price: 10,
    projectedPoints: 20,
  })) as FantasyFormula1Asset[];
  const lineup = {
    assets,
    isComplete: true,
    isOverBudget: false,
  } as FantasyFormula1LineupSummary;
  render(
    <RaceNotebook
      season={2026}
      race="Austin"
      date="2026-10-25"
      sourceAt="2026-10-23T12:00:00Z"
      assets={assets}
      lineup={lineup}
      prices={{}}
      onPrice={jest.fn()}
      memoryOnly={false}
    />,
  );
  fireEvent.click(screen.getByText("Game prices and race notebook"));
  fireEvent.click(
    screen.getByRole("button", { name: "Record current lineup" }),
  );
  expect(
    parseF1Results(localStorage.getItem(f1ResultsKey(2026))!)[0].actual,
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Actual points for Austin"), {
    target: { value: "0" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save race result" }));
  expect(
    parseF1Results(localStorage.getItem(f1ResultsKey(2026))!)[0].actual,
  ).toBe(0);
  expect(screen.getByText(/Actual minus model -140.0 points/)).toBeVisible();
});

it("keeps an out-of-range price as typed with an error, and says why recording is closed", () => {
  const assets = [{ id: "driver-1", name: "Pick 1", price: 10, projectedPoints: 20 }] as FantasyFormula1Asset[];
  const onPrice = jest.fn();
  render(
    <RaceNotebook
      season={2026}
      race="Austin"
      date="2026-10-25"
      sourceAt="2026-10-23T12:00:00Z"
      assets={assets}
      lineup={{ assets: [], isComplete: false, isOverBudget: false } as unknown as FantasyFormula1LineupSummary}
      prices={{}}
      onPrice={onPrice}
      memoryOnly={false}
    />,
  );
  fireEvent.click(screen.getByText("Game prices and race notebook"));
  const field = screen.getByLabelText(/Pick 1, \$m/);
  fireEvent.change(field, { target: { value: "150" } });
  expect(field).toHaveValue(150);
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(field).toHaveAccessibleDescription(/Enter a price from 0\.1 to 100\. Until then the builder keeps the model price\./);
  expect(onPrice).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: "15" } });
  expect(onPrice).toHaveBeenCalledWith("driver-1", 15);
  expect(field).not.toHaveAttribute("aria-invalid");

  const record = screen.getByRole("button", { name: "Record current lineup" });
  expect(record).toBeDisabled();
  expect(record).toHaveAccessibleDescription("Build a complete lineup within the $100m planning budget first.");
});
