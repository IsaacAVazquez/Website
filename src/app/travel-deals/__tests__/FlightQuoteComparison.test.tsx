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

it("asks before removing a quote, says which one went, and keeps focus in the table", () => {
  const frames: FrameRequestCallback[] = [];
  jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  const quote = (id: string, label: string) => ({
    id, label, origin: "SFO", destination: "JFK", departure: "2026-11-01", returnDate: "",
    travelers: 1, stops: 0, payment: "cash", fare: 300, fees: 40, baggage: 0, points: 0,
  });
  localStorage.setItem(FLIGHT_QUOTES_KEY, JSON.stringify([quote("q1", "United"), quote("q2", "JAL")]));
  render(<FlightQuoteComparison />);
  const stored = () => parseFlightQuotes(localStorage.getItem(FLIGHT_QUOTES_KEY)!).map((q) => q.label);

  fireEvent.click(screen.getByRole("button", { name: "Remove United" }));
  expect(stored()).toEqual(["United", "JAL"]);
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
  expect(screen.getByRole("button", { name: "Remove United" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Remove United" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove United" }));
  act(() => frames.splice(0).forEach((frame) => frame(0)));
  expect(stored()).toEqual(["JAL"]);
  expect(screen.getByRole("status")).toHaveTextContent("Removed United.");
  expect(screen.getByRole("button", { name: "Copy JAL" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Remove JAL" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove JAL" }));
  act(() => frames.splice(0).forEach((frame) => frame(0)));
  expect(screen.getByText("No saved flight quotes yet.")).toHaveFocus();
  jest.restoreAllMocks();
});
