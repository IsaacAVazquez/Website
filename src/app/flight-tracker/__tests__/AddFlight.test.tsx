import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { makeFlight, type LoggedFlight } from "@/lib/flightLog/log";
import { findByNumber, findByRoute, loadRoute, loadSummaries, type Reference } from "@/lib/flightLog/reference";
import { AddFlight } from "../AddFlight";

jest.mock("@/lib/flightLog/reference", () => ({
  ...jest.requireActual("@/lib/flightLog/reference"),
  COVERAGE: { months: ["2026-01"], coveredThrough: "2026-01-31", carriers: { UA: [0] } },
  findByNumber: jest.fn(),
  findByRoute: jest.fn(),
  loadRoute: jest.fn(),
  loadSummaries: jest.fn(),
}));

const reference: Reference = {
  airports: new Map(["SFO", "ORD", "EWR"].map((code) => [
    code, { code, name: code, city: code, country: "US", lat: 0, lon: 0, tz: "UTC", icao: `K${code}` },
  ])),
  airlines: new Map([["UA", { name: "United Airlines", icao: "UAL" }]]),
};
const date = "2026-01-09";
const trip = makeFlight({
  date, from: "SFO", to: "ORD", carrier: "UA", number: 335, schedDep: "07:20", schedArr: "13:30", source: "dot",
});
const onAdd = jest.fn();
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function startNumber(number = "UA 335", day = date) {
  change("Flight number", number);
  change("Date it left", day);
  click("Add flight");
}

function startRoute(day = date) {
  click("By route");
  change("Airline on the ticket", "UA");
  change("From", "sfo");
  change("To", "ord");
  change("Date it left", day);
  click("Find flights");
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(findByNumber).mockResolvedValue([]);
  jest.mocked(findByRoute).mockResolvedValue([]);
  jest.mocked(loadRoute).mockResolvedValue([]);
  jest.mocked(loadSummaries).mockResolvedValue([]);
  render(<AddFlight reference={reference} now={Date.parse("2026-02-01T00:00Z")} onAdd={onAdd} />);
});

it("validates the date and flight code before any lookup", () => {
  startNumber("UA 335", "1929-12-31");
  expect(screen.getByText("That year looks mistyped.")).toBeVisible();
  startNumber("UA");
  expect(screen.getByText(/Enter an airline code and number/)).toBeVisible();
  expect(findByNumber).not.toHaveBeenCalled();
});

it("retries a failed number lookup and adds the sole matching flight once", async () => {
  jest.mocked(findByNumber).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([trip]);
  startNumber("UAL-0335");
  expect(await screen.findByText(/Check your connection/)).toBeVisible();
  expect(onAdd).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Flight number")).toHaveValue("UAL-0335");
  await act(async () => { click("Add flight"); });
  expect(findByNumber).toHaveBeenLastCalledWith({ carrier: "UA", number: 335 }, date);
  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(onAdd).toHaveBeenCalledWith([trip]);
  expect(screen.getByLabelText("Flight number")).toHaveValue("");
  expect(screen.queryByText(/Check your connection/)).toBeNull();
});

it("requires the airline and identifies which airport needs correction", () => {
  click("By route");
  change("Date it left", date);
  click("Find flights");
  expect(screen.getByText("Pick the airline.")).toBeVisible();
  change("Airline on the ticket", "UA");
  change("From", "SFO");
  change("To", "XYZ");
  click("Find flights");
  expect(screen.getByLabelText("To")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("From")).not.toHaveAttribute("aria-invalid");
  expect(findByRoute).not.toHaveBeenCalled();
});

it("requires confirmation even for one route match and passes the chosen flight through intact", async () => {
  jest.mocked(findByRoute).mockResolvedValueOnce([trip]);
  startRoute();
  expect(await screen.findByText("One flight matches.")).toBeVisible();
  expect(findByRoute).toHaveBeenCalledWith("UA", "SFO", "ORD", date);
  expect(onAdd).not.toHaveBeenCalled();
  click("Add UA 335, SFO to ORD");
  expect(onAdd).toHaveBeenCalledWith([trip]);
  expect(screen.queryByText("One flight matches.")).toBeNull();
});

it.each([
  ["2025-12-31", /records here run from/],
  ["2026-01-31", /no United Airlines flight from SFO to ORD/],
  ["2026-02-01", /records here run from/],
] as const)("distinguishes unavailable dates from a route with no matches on %s", async (day, message) => {
  startRoute(day);
  expect(await screen.findByText(message)).toBeVisible();
  expect(onAdd).not.toHaveBeenCalled();
});

it("uses the route when schedule loading fails and allows a corrected manual entry", async () => {
  jest.mocked(loadSummaries).mockRejectedValueOnce(new Error("offline"));
  jest.mocked(loadRoute).mockResolvedValueOnce(["SFO", "ORD"]);
  startNumber("UA 335", "2026-03-01");
  expect(await screen.findByText(/DOT has published through/)).toBeVisible();
  expect(screen.getByLabelText("From")).toHaveValue("SFO");
  expect(screen.getByLabelText("To")).toHaveValue("ORD");
  change("To", "sfo");
  click("Add UA 335 as upcoming");
  expect(screen.getByText("The two airports are the same.")).toBeVisible();
  expect(onAdd).not.toHaveBeenCalled();
  change("To", "EWR");
  change("Scheduled departure", "09:00");
  click("Add UA 335 as upcoming");
  expect(onAdd).toHaveBeenCalledWith([expect.objectContaining({
    carrier: "UA", number: 335, from: "SFO", to: "EWR", source: "manual", schedDep: "09:00", schedArr: null,
  })]);
});

it.each([
  ["IB 42", date, /records don't include IB/],
  ["UA 335", "2025-12-31", /records here start/],
  ["UA 335", date, /DOT has no UA 335/],
] as const)("offers manual entry for %s on %s even when the route table fails", async (number, day, message) => {
  jest.mocked(loadRoute).mockRejectedValueOnce(new Error("offline"));
  startNumber(number, day);
  expect(await screen.findByText(message)).toBeVisible();
  click(`Add ${number}`);
  expect(screen.getByText("Pick both airports.")).toBeVisible();
  click("Cancel");
  expect(screen.getByRole("button", { name: "Add flight" })).toHaveFocus();
  expect(onAdd).not.toHaveBeenCalled();
});

it("drops route choices when the destination changes", async () => {
  jest.mocked(findByRoute).mockResolvedValueOnce([trip]);
  startRoute();
  await screen.findByText("One flight matches.");
  change("To", "EWR");
  expect(screen.queryByLabelText("Add UA 335, SFO to ORD")).toBeNull();
});

it("ignores an old single match after the date changes while the lookup is pending", async () => {
  let finish!: (value: LoggedFlight[]) => void;
  jest.mocked(findByNumber).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  startNumber();
  click("Looking");
  expect(findByNumber).toHaveBeenCalledTimes(1);
  change("Date it left", "2026-01-10");
  await act(async () => finish([trip]));
  expect(onAdd).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Flight number")).toHaveValue("UA 335");
});

it("does not reopen a manual number form after switching to route search", async () => {
  let finish!: (value: string[]) => void;
  jest.mocked(loadRoute).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  await act(async () => startNumber());
  expect(loadRoute).toHaveBeenCalledTimes(1);
  click("By route");
  await act(async () => finish(["SFO", "ORD"]));
  expect(screen.queryByLabelText("Scheduled departure")).toBeNull();
  expect(screen.getByRole("button", { name: "Find flights" })).toBeEnabled();
});

it("does not let an old failure cancel a newer search or display an error over it", async () => {
  let rejectFirst!: (reason: Error) => void;
  let finishSecond!: (value: LoggedFlight[]) => void;
  jest.mocked(findByNumber)
    .mockReturnValueOnce(new Promise((_, reject) => { rejectFirst = reject; }))
    .mockReturnValueOnce(new Promise((resolve) => { finishSecond = resolve; }));
  startNumber("UA 101");
  startNumber("UA 335");
  await act(async () => rejectFirst(new Error("Offline")));
  expect(screen.queryByText(/Check your connection/)).toBeNull();
  expect(screen.getByRole("button", { name: "Looking" })).toHaveAttribute("aria-disabled", "true");
  await act(async () => finishSecond([trip]));
  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(onAdd).toHaveBeenCalledWith([trip]);
});

it("retains manual edits but drops the old date's no-match message after a correction", async () => {
  startNumber();
  await screen.findByText(/DOT has no UA 335/);
  change("From", "SFO");
  change("To", "ORD");
  change("Date it left", "2026-01-10");
  expect(screen.queryByText(/DOT has no UA 335/)).toBeNull();
  click("Add UA 335");
  expect(onAdd).toHaveBeenCalledWith([expect.objectContaining({
    date: "2026-01-10", from: "SFO", to: "ORD", source: "manual",
  })]);
});

it("never writes an automatic match after the log has closed", async () => {
  let finish!: (value: LoggedFlight[]) => void;
  jest.mocked(findByNumber).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  startNumber();
  cleanup();
  await act(async () => finish([trip]));
  expect(onAdd).not.toHaveBeenCalled();
});

it("ignores a route response that arrives after a switch back to number search", async () => {
  let finish!: (value: LoggedFlight[]) => void;
  jest.mocked(findByRoute).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  startRoute();
  click("By flight number");
  await act(async () => finish([trip]));
  expect(screen.queryByText("One flight matches.")).toBeNull();
  expect(screen.getByRole("button", { name: "Add flight" })).toBeEnabled();
});
