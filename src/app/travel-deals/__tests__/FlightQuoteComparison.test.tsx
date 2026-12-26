import { act, fireEvent, render, screen } from "@testing-library/react";
import { FlightQuoteComparison } from "../FlightQuoteComparison";
import { FLIGHT_QUOTES_KEY, parseFlightQuotes } from "@/lib/flightQuotes";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
});
it("retains a points option and includes its cash fees and baggage in the comparison", () => {
  render(<FlightQuoteComparison />);
  fireEvent.click(screen.getByText("Save and compare flight quotes"));
  for (const [label, value] of [
    ["Quote name or airline", "Award"],
    ["Origin airport or city", "SFO"],
    ["Destination airport or city", "JFK"],
    ["Outbound date", "2026-11-01"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.change(screen.getByLabelText("Payment method"), {
    target: { value: "points" },
  });
  fireEvent.change(screen.getByLabelText("Points for party"), {
    target: { value: "50000" },
  });
  fireEvent.change(
    screen.getByLabelText("Taxes and booking fees for party, USD"),
    { target: { value: "80" } },
  );
  fireEvent.change(screen.getByLabelText("Baggage for party, USD"), {
    target: { value: "60" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save flight quote" }));
  expect(
    parseFlightQuotes(localStorage.getItem(FLIGHT_QUOTES_KEY)!)[0],
  ).toMatchObject({ label: "Award", payment: "points", points: 50000 });
  expect(
    screen.getByRole("region", { name: "Flight quote comparison" }),
  ).toHaveTextContent("$140.00");
  expect(
    screen.getByRole("region", { name: "Flight quote comparison" }),
  ).toHaveTextContent("$840.00");
});

it("never says a quote was saved when the browser refused it", () => {
  const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  });
  render(<FlightQuoteComparison />);
  const regions = screen.getAllByRole("status");
  fireEvent.click(screen.getByText("Save and compare flight quotes"));
  for (const [label, value] of [
    ["Quote name or airline", "Delta"],
    ["Origin airport or city", "SFO"],
    ["Destination airport or city", "JFK"],
    ["Outbound date", "2026-11-01"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Save flight quote" }));
  refuse.mockRestore();

  expect(screen.getByText("Added Delta.")).toHaveAttribute("role", "status");
  expect(regions).toContain(screen.getByText(/^Browser storage is unavailable/).closest("[role=status]"));
  expect(screen.getByRole("table", { name: "Flight options, totals for the whole party" })).toBeVisible();
  expect(screen.queryByText(/^Saved/)).not.toBeInTheDocument();
});

const quote = (id: string, label: string) => ({
  id, label, origin: "SFO", destination: "JFK", departure: "2026-11-01", returnDate: "",
  travelers: 1, stops: 0, payment: "cash", fare: 300, fees: 40, baggage: 0, points: 0,
});
const message = () => document.querySelector('p[role="status"]') as HTMLElement;

it("gives an unsaved quote back once the copy loaded over it is saved or canceled", () => {
  localStorage.setItem(FLIGHT_QUOTES_KEY, JSON.stringify([quote("q1", "United")]));
  render(<FlightQuoteComparison />);
  const name = screen.getByLabelText("Quote name or airline");
  // Nothing typed, so there is nothing to come back to.
  fireEvent.click(screen.getByRole("button", { name: "Copy United" }));
  expect(screen.queryByRole("button", { name: "Cancel copy" })).not.toBeInTheDocument();

  fireEvent.change(name, { target: { value: "Delta" } });
  fireEvent.click(screen.getByRole("button", { name: "Copy United" }));
  expect(name).toHaveValue("United");
  expect(message()).toHaveTextContent("The quote you were typing comes back once this one is saved or canceled.");
  fireEvent.click(screen.getByRole("button", { name: "Cancel copy" }));
  expect(name).toHaveValue("Delta");
  // Focus is on the form and in none of its fields, so a second Enter doesn't save what came back.
  expect(screen.getByRole("form", { name: "Flight quote" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Copy United" }));
  fireEvent.click(screen.getByRole("button", { name: "Save flight quote" }));
  expect(message()).toHaveTextContent("Saved United. The quote you were typing is back in the form.");
  expect(name).toHaveValue("Delta");
  expect(screen.queryByRole("button", { name: "Cancel copy" })).not.toBeInTheDocument();
  // Neither does the second half of a double click.
  fireEvent.click(screen.getByRole("button", { name: "Save flight quote" }), { detail: 2 });
  expect(parseFlightQuotes(localStorage.getItem(FLIGHT_QUOTES_KEY)!).map((q) => q.label)).toEqual(["United", "United"]);
});

it("asks before removing a quote, says which one went, and keeps focus in the table", () => {
  const frames: FrameRequestCallback[] = [];
  jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  localStorage.setItem(FLIGHT_QUOTES_KEY, JSON.stringify([quote("q1", "United"), quote("q2", "JAL")]));
  render(<FlightQuoteComparison />);
  const stored = () => parseFlightQuotes(localStorage.getItem(FLIGHT_QUOTES_KEY)!).map((q) => q.label);

  fireEvent.click(screen.getByRole("button", { name: "Remove United" }));
  // The second half of a double click lands on the confirm button, and it only asks.
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove United" }), { detail: 2 });
  expect(stored()).toEqual(["United", "JAL"]);
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
  expect(screen.getByRole("button", { name: "Remove United" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Remove United" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove United" }));
  act(() => frames.splice(0).forEach((frame) => frame(0)));
  expect(stored()).toEqual(["JAL"]);
  expect(message()).toHaveTextContent("Removed United.");
  expect(screen.getByRole("button", { name: "Copy JAL" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Remove JAL" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove JAL" }));
  act(() => frames.splice(0).forEach((frame) => frame(0)));
  expect(screen.getByText("No saved flight quotes yet.")).toHaveFocus();
  jest.restoreAllMocks();
});
