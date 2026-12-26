import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
afterEach(() => jest.restoreAllMocks());

/** The notebook on a complete lineup for Austin, inside the budget. */
function renderNotebook() {
  const assets = Array.from({ length: 7 }, (_, index) => ({
    id: `${index < 5 ? "driver" : "constructor"}-${index}`,
    name: `Pick ${index}`,
    price: 10,
    projectedPoints: 20,
  })) as FantasyFormula1Asset[];
  render(
    <RaceNotebook
      season={2026}
      race="Austin"
      date="2026-10-25"
      sourceAt="2026-10-23T12:00:00Z"
      assets={assets}
      lineup={{ assets, isComplete: true, isOverBudget: false } as FantasyFormula1LineupSummary}
      prices={{}}
      onPrice={jest.fn()}
    />,
  );
}

it("freezes a complete lineup and keeps a zero actual result distinct from unknown", () => {
  renderNotebook();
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

  // A screen reader reads the line when its text changes, so saying it twice has to change it.
  const [status] = screen.getAllByRole("status");
  const said = status.textContent;
  expect(said).toBe("Saved the result for Austin.");
  fireEvent.click(screen.getByRole("button", { name: "Save race result" }));
  expect(status).toHaveTextContent("Saved the result for Austin.");
  expect(status.textContent).not.toBe(said);
});

it("says a recorded lineup lasts only while the page is open when the browser refuses it", () => {
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  renderNotebook();
  fireEvent.click(screen.getByText("Game prices and race notebook"));
  fireEvent.click(screen.getByRole("button", { name: "Record current lineup" }));
  expect(screen.getAllByRole("status")[0]).toHaveTextContent(
    "Recorded the lineup for Austin. This browser can’t save your changes, so they last only while this page stays open.",
  );
});

it("shows the result another tab saved after one was saved here", async () => {
  const user = userEvent.setup();
  renderNotebook();
  await user.click(screen.getByText("Game prices and race notebook"));
  await user.click(screen.getByRole("button", { name: "Record current lineup" }));
  const field = screen.getByLabelText("Actual points for Austin");
  await user.type(field, "120{Enter}");
  expect(parseF1Results(localStorage.getItem(f1ResultsKey(2026))!)[0].actual).toBe(120);
  expect(field).toHaveValue(120);
  const other = JSON.stringify(parseF1Results(localStorage.getItem(f1ResultsKey(2026))!).map((row) => ({ ...row, actual: 90 })));
  act(() => { localStorage.setItem(f1ResultsKey(2026), other); window.dispatchEvent(new StorageEvent("storage", { key: f1ResultsKey(2026), newValue: other })); });
  expect(screen.getByText(/Actual 90.0 points/)).toBeVisible();
  expect(field).toHaveValue(90);
  await user.click(screen.getByRole("button", { name: "Save race result" }));
  expect(parseF1Results(localStorage.getItem(f1ResultsKey(2026))!)[0].actual).toBe(90);
});

it("asks before it removes a record, then says so and moves focus on", async () => {
  const user = userEvent.setup();
  renderNotebook();
  const saved = () => parseF1Results(localStorage.getItem(f1ResultsKey(2026))!).map((row) => row.race);
  const raceName = () => screen.getByLabelText("Race record name");
  await user.click(screen.getByText("Game prices and race notebook"));
  await user.click(screen.getByRole("button", { name: "Record current lineup" }));
  await user.clear(raceName());
  await user.type(raceName(), "Las Vegas");
  await user.click(screen.getByRole("button", { name: "Record current lineup" }));
  expect(saved()).toEqual(["Las Vegas", "Austin"]);

  await user.click(screen.getByRole("button", { name: "Remove Las Vegas" }));
  expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
  expect(saved()).toEqual(["Las Vegas", "Austin"]);
  // The line still says the lineup was recorded, which is true until the record goes.
  const [status] = screen.getAllByRole("status");
  expect(status).toHaveTextContent("Recorded the lineup for Las Vegas.");

  await user.click(screen.getByRole("button", { name: "Confirm remove Las Vegas" }));
  expect(saved()).toEqual(["Austin"]);
  expect(status).toHaveTextContent("Removed Las Vegas.");
  expect(screen.getByLabelText("Actual points for Austin")).toHaveFocus();

  await user.click(screen.getByRole("button", { name: "Remove Austin" }));
  await user.click(screen.getByRole("button", { name: "Confirm remove Austin" }));
  expect(screen.getByText("No recorded race lineups yet.")).toBeVisible();
  expect(raceName()).toHaveFocus();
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
