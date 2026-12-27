import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { exportCsv } from "@/lib/flightLog/csv";
import type { LivePosition } from "@/lib/flightLog/live";
import type { FlightRecord, FlightSummary } from "@/lib/flightLog/history";
import { FLIGHT_LOG_KEY, makeFlight, type LoggedFlight } from "@/lib/flightLog/log";
import { findByNumber, loadMonth, loadReference, loadSummaries, type Airport, type Reference } from "@/lib/flightLog/reference";
import { FlightMap } from "../FlightMap";
import { FlightTrackerClient } from "../flight-tracker-client";

let params = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => params,
}));
jest.mock("@/lib/downloadFile", () => ({ downloadFile: jest.fn() }));
jest.mock("@/lib/flightLog/reference", () => ({
  ...jest.requireActual("@/lib/flightLog/reference"),
  loadReference: jest.fn(), loadSummaries: jest.fn(), loadMonth: jest.fn(), findByNumber: jest.fn(),
  loadRoute: async () => [], loadAircraft: async () => null, readTable: async () => null,
}));

const airport = (code: string, lat: number, lon: number, tz: string): [string, Airport] => [code, { code, name: code, city: code, country: "US", lat, lon, tz, icao: "" }];
const reference: Reference = {
  airports: new Map([airport("SFO", 37.62, -122.375, "America/Los_Angeles"), airport("EWR", 40.69, -74.17, "America/New_York"), airport("ORD", 41.98, -87.9, "America/Chicago")]),
  airlines: new Map([["UA", { name: "United Airlines", icao: "UAL" }]]),
};
const summary: FlightSummary = {
  carrier: "UA", number: 698, from: "SFO", to: "EWR", operator: "UA", scheduled: 300, cancelled: 0, diverted: 0, late: 30, medianArrDelay: -10, p90ArrDelay: 20,
  schedDep: "08:00", schedArr: "16:30", schedMinutes: 330, firstDate: "2025-11-01", lastDate: "2026-10-18",
};
const record = (date: string): FlightRecord => ({
  carrier: "UA", number: 698, date, from: "SFO", to: "EWR", operator: "UA", tail: "N12345", schedDep: "08:00", schedArr: "16:30", schedMinutes: 330,
  depDelay: 0, arrDelay: -5, cause: null, status: "flown", divertedTo: null,
});
const flight = (date: string): LoggedFlight => makeFlight({ date, from: "SFO", to: "EWR", carrier: "UA", number: 698, schedDep: "08:00" });

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const flights = () => screen.queryAllByRole("button", { name: /^SFO to EWR/ }).map((row) => row.getAttribute("aria-controls"));
const saved = () => (JSON.parse(localStorage.getItem(FLIGHT_LOG_KEY) ?? "[]") as LoggedFlight[]).map(({ date }) => date);

async function open(query = "", log: LoggedFlight[] = []) {
  params = new URLSearchParams(query);
  localStorage.setItem(FLIGHT_LOG_KEY, JSON.stringify(log));
  const view = render(<FlightTrackerClient />);
  await waitFor(() => expect(screen.queryByText("Opening your log.")).toBeNull());
  return view;
}

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
  global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
  jest.mocked(loadReference).mockResolvedValue(reference);
  jest.mocked(loadSummaries).mockReset().mockResolvedValue([summary]);
  jest.mocked(loadMonth).mockReset().mockImplementation(async (_code, month) => [record(`${month}-05`)]);
});

describe("the look up", () => {
  // The first status element is the one the page keeps for it, outside the view.
  const spoken = () => screen.getAllByRole("status")[0];

  it("sends a failed request again and says how each one went", async () => {
    jest.mocked(loadSummaries).mockRejectedValueOnce(new Error("offline"));
    await open("view=lookup&flight=UA698");
    await waitFor(() => expect(spoken()).toHaveTextContent("The flight records didn't load. Check your connection and try again."));

    button("Try again").focus();
    fireEvent.click(button("Try again"));
    expect(button("Look up")).toHaveFocus();
    expect(spoken()).toHaveTextContent("Looking up UA 698.");
    await waitFor(() => expect(spoken()).toHaveTextContent("Loaded 3 months of flights."));
    expect(loadSummaries).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("heading", { name: "UA 698, SFO to EWR" })).toBeInTheDocument();
  });

  it("asks again when the same flight is looked up after a failure", async () => {
    jest.mocked(loadMonth).mockRejectedValueOnce(new Error("offline"));
    await open("view=lookup&flight=UA698");
    await screen.findByText("The day by day record didn't load. Check your connection and try again.", { selector: ".ft-problem" });
    fireEvent.click(button("Look up"));
    await waitFor(() => expect(screen.getByRole("region", { name: "Past flights" })).toBeInTheDocument());
  });

  it("keeps the shorter range up, marked, until the longer one is in", async () => {
    await open("view=lookup&flight=UA698");
    const rows = () => within(screen.getByRole("region", { name: "Past flights" })).getAllByRole("rowheader");
    await waitFor(() => expect(rows()).toHaveLength(3));

    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    jest.mocked(loadMonth).mockImplementation(async (_code, month) => { await held; return [record(`${month}-05`)]; });
    const more = button("Show 12 months");
    more.focus();
    fireEvent.click(more);
    expect(rows()).toHaveLength(3);
    expect(screen.getByText("Showing 3 months.")).toBeInTheDocument();
    expect(button("Loading 12 months")).toHaveAttribute("aria-disabled", "true");
    const asked = jest.mocked(loadMonth).mock.calls.length;
    fireEvent.click(more);
    expect(loadMonth).toHaveBeenCalledTimes(asked);

    await act(async () => answer());
    await waitFor(() => expect(rows()).toHaveLength(10));
    expect(screen.queryByText("Showing 3 months.")).toBeNull();
    expect(button("Show 24 months")).toHaveFocus();
    fireEvent.click(button("Show 24 months"));
    await waitFor(() => expect(screen.getByRole("region", { name: "Past flights" })).toHaveFocus());
  });

  it("keeps the shorter range when the longer one fails", async () => {
    await open("view=lookup&flight=UA698");
    await screen.findByRole("button", { name: "Show 12 months" });
    jest.mocked(loadMonth).mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(button("Show 12 months"));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.getByRole("region", { name: "Past flights" })).toBeInTheDocument();
    await screen.findByRole("button", { name: "Show 24 months" });
  });

  it("offers a longer range when the flight hasn't flown in the shorter one", async () => {
    jest.mocked(loadMonth).mockImplementation(async (_code, month) => (month < "2026-06" ? [record(`${month}-05`)] : []));
    await open("view=lookup&flight=UA698");
    expect(await screen.findByText("It wasn't scheduled in the last 3 months of records.", { selector: ".ft-more p" })).toBeInTheDocument();
    await waitFor(() => expect(spoken()).toHaveTextContent("It wasn't scheduled in the last 3 months of records."));
    const more = button("Show 12 months");
    more.focus();
    fireEvent.click(more);
    await waitFor(() => expect(screen.getByRole("region", { name: "Past flights" })).toBeInTheDocument());
    expect(button("Show 24 months")).toHaveFocus();
    expect(screen.queryByText(/It wasn't scheduled/)).toBeNull();
  });

  const clear = { weather: null, delays: [] };
  const up = { ok: true, json: async () => ({ conditions: { KSFO: clear, KEWR: clear } }) };
  const down = { ok: false, status: 503 };
  /** Gives the airports weather stations, and answers each question about them with the next of these. */
  const feeds = (...answers: object[]) => {
    const airports = new Map(Array.from(reference.airports, ([code, value]) => [code, { ...value, icao: `K${code}` }]));
    jest.mocked(loadReference).mockResolvedValue({ ...reference, airports });
    global.fetch = jest.fn((url: string) => (url.includes("/conditions") ? Promise.resolve(answers.shift()) : new Promise(() => {}))) as unknown as typeof fetch;
  };

  it("shows delays and gusts separately from a missing FAA feed at the other airport", async () => {
    const weather = {
      fahrenheit: 45, sky: "rain", windMph: 14, gustMph: 26, visibilityMiles: "10+",
    };
    feeds({ ok: true, json: async () => ({ conditions: {
      KSFO: { delays: ["Gate hold due to rain."], weather },
      KEWR: { delays: null, weather: { ...weather, fahrenheit: 0, windMph: 0, visibilityMiles: "2" } },
    } }) });
    await open("view=lookup&flight=UA698");
    expect(await screen.findByText("Gate hold due to rain.")).toBeVisible();
    expect(screen.getByText("45°F, rain, wind 14 mph gusting to 26, visibility 10 miles or more.")).toBeVisible();
    expect(screen.getByText("0°F, rain, calm wind, visibility 2 miles.")).toBeVisible();
    expect(screen.getByText("The FAA delay feed isn't answering.")).toBeVisible();
    expect(screen.queryByText("The FAA lists no delays here.")).toBeNull();
  });

  it("keeps the live lookup usable without a known route or on-time record", async () => {
    jest.mocked(loadSummaries).mockResolvedValueOnce([]);
    await open("view=lookup&flight=UA698");
    expect(await screen.findByText(/I don't have a route for this number/)).toBeVisible();
    expect(screen.getByText(/There is no on-time record for UA 698/)).toBeVisible();
    expect(fetch).toHaveBeenCalledWith("/api/flights/live?callsign=UAL698");
    expect(screen.queryByRole("region", { name: "Past flights" })).toBeNull();
  });

  it("uses the operating carrier's callsign and switches it when a different leg is chosen", async () => {
    const airlines = new Map(reference.airlines);
    airlines.set("OO", { name: "SkyWest", icao: "SKW" });
    jest.mocked(loadReference).mockResolvedValue({ ...reference, airlines });
    jest.mocked(loadSummaries).mockResolvedValue([summary, { ...summary, from: "ORD", operator: "OO" }]);
    await open("view=lookup&flight=UA698");
    fireEvent.click(await screen.findByRole("button", { name: "ORD to EWR" }));
    expect(screen.getByText(/United Airlines, flown by SkyWest/)).toBeVisible();
    expect(fetch).toHaveBeenLastCalledWith("/api/flights/live?callsign=SKW698");
    expect(screen.getByRole("heading", { name: "UA 698, ORD to EWR" })).toBeVisible();
  });

  describe("live position", () => {
    const cruising: LivePosition = {
      lat: 41.98, lon: -87.9, altitude: 35012, speed: 450, track: 90, climb: 0, tail: "N12345", type: "A320",
    };
    const report = (position: LivePosition | null) => ({
      ok: true, json: async () => ({ position, checkedAt: "2026-01-01T12:00:00Z" }),
    } as Response);
    const tick = () => act(async () => { await jest.advanceTimersByTimeAsync(240_000); });

    it("reports distance and time at cruising speed and labels a retained position after failure", async () => {
      jest.useFakeTimers();
      jest.mocked(fetch).mockResolvedValueOnce(report(cruising)).mockRejectedValueOnce(new Error("offline"));
      await open("view=lookup&flight=UA698");
      const line = await screen.findByText(/in the air at 35,000 feet/);
      expect(line).toHaveTextContent("518 mph");
      expect(line).toHaveTextContent(/miles left to EWR, about .* at this speed/);
      expect(line).toHaveTextContent("N12345, an Airbus A320");
      await tick();
      expect(line).toHaveTextContent("The last check failed");
      expect(line).toHaveTextContent("35,000 feet");
    });

    it.each([
      [{ altitude: null }, /UA 698 is on the ground/, /miles left/],
      [{ altitude: 800, speed: 200 }, /in the air at 800 feet/, /at this speed/],
      [{ lat: 1.3, lon: 103.8 }, /probably on another leg/, /miles left/],
    ] as const)("avoids a misleading arrival estimate for %j", async (change, expected, excluded) => {
      jest.mocked(fetch).mockResolvedValueOnce(report({ ...cruising, ...change }));
      await open("view=lookup&flight=UA698");
      expect(await screen.findByText(expected)).not.toHaveTextContent(excluded);
    });

    it("retries a failed first check but stops polling when receivers report no plane", async () => {
      jest.useFakeTimers();
      jest.mocked(fetch).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(report(null));
      await open("view=lookup&flight=UA698");
      expect(await screen.findByText(/position feed isn't answering/)).toBeVisible();
      await tick();
      expect(screen.getByText(/No receiver is picking up UA 698/)).toBeVisible();
      await tick();
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("suspends checks in a hidden tab, refreshes on return and stops on unmount", async () => {
      jest.useFakeTimers();
      const visibility = jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      jest.mocked(fetch).mockResolvedValue(report(cruising));
      const view = await open("view=lookup&flight=UA698");
      await screen.findByText(/Checking whether UA 698/);
      await tick();
      expect(fetch).not.toHaveBeenCalled();
      visibility.mockReturnValue("visible");
      fireEvent(document, new Event("visibilitychange"));
      expect(await screen.findByText(/in the air at 35,000 feet/)).toBeVisible();
      view.unmount();
      fireEvent(document, new Event("visibilitychange"));
      await tick();
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  it("asks the FAA and weather feeds again when the same flight is looked up after they failed", async () => {
    feeds(down, up);
    await open("view=lookup&flight=UA698");
    expect(await screen.findAllByText("The FAA and weather feeds aren't answering.")).toHaveLength(2);
    fireEvent.click(button("Look up"));
    expect(await screen.findAllByText("The FAA lists no delays here.")).toHaveLength(2);
  });

  it("keeps what the FAA and weather feeds said when asking them again fails", async () => {
    feeds(up, down);
    await open("view=lookup&flight=UA698");
    expect(await screen.findAllByText("The FAA lists no delays here.")).toHaveLength(2);
    await act(async () => { fireEvent.click(button("Look up")); });
    expect(jest.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/conditions"))).toHaveLength(2);
    expect(screen.getAllByText("The FAA lists no delays here.")).toHaveLength(2);
    expect(screen.queryByText("The FAA and weather feeds aren't answering.")).toBeNull();
  });

  it("follows Back and Forward in the field, and its old problem line goes", async () => {
    const problem = "Enter an airline code and number, such as UA 1741.";
    const view = await open("view=lookup&flight=UA698");
    const field = screen.getByLabelText("Flight number");
    fireEvent.change(field, { target: { value: "zzz" } });
    fireEvent.click(button("Look up"));
    expect(screen.getByText(problem)).toBeInTheDocument();
    params = new URLSearchParams("view=lookup&flight=UA100");
    await act(async () => view.rerender(<FlightTrackerClient />));
    expect(field).toHaveValue("UA 100");
    expect(screen.queryByText(problem)).toBeNull();
  });

  it("keeps what was typed after Look up when the address catches up, and still follows Back", async () => {
    const view = await open("view=lookup&flight=UA698");
    const field = screen.getByLabelText("Flight number");
    const goTo = async (flight: string) => {
      params = new URLSearchParams(`view=lookup&flight=${flight}`);
      await act(async () => view.rerender(<FlightTrackerClient />));
    };
    fireEvent.change(field, { target: { value: "ua100" } });
    fireEvent.click(button("Look up"));
    expect(field).toHaveValue("UA 100");
    fireEvent.change(field, { target: { value: "DL 12" } });
    await goTo("UA100");
    expect(field).toHaveValue("DL 12");
    await goTo("UA698");
    expect(field).toHaveValue("UA 698");
  });

  it("keeps a touched day's note after the finger lifts, and drops it when a mouse leaves", async () => {
    const { container } = await open("view=lookup&flight=UA698");
    const bars = await screen.findByRole("img", { name: /^Arrival delay on/ });
    const note = () => container.querySelector("figcaption");
    // jsdom has no PointerEvent, so the pointer's kind is set by hand.
    const leave = (pointerType: string) =>
      fireEvent(bars, Object.defineProperty(createEvent.pointerOut(bars), "pointerType", { value: pointerType }));
    fireEvent.pointerEnter(bars.querySelector("g") as Element);
    leave("touch");
    expect(note()).toHaveTextContent("Aug 5, 2026");
    leave("mouse");
    expect(note()).toHaveTextContent("Oct 5, 2026");
  });

  it("names Add to log by its printed words and leaves focus on the answer", async () => {
    await open("view=lookup&flight=UA698");
    const [first] = await screen.findAllByRole("button", { name: /^Add to log, UA 698 on / });
    first.focus();
    fireEvent.click(first);
    await waitFor(() => expect(document.activeElement).toHaveTextContent("In your log"));
    expect(spoken()).toHaveTextContent(/^Added UA 698 on /);
  });
});

describe("the log", () => {
  const three = [flight("2026-01-03"), flight("2026-01-02"), flight("2026-01-01")];
  /** Safari doesn't focus a pressed button. Its focus goes to the main that the site's shell prints. */
  const pressInSafari = (name: string) => {
    const main = document.body.appendChild(document.createElement("main"));
    main.tabIndex = -1;
    main.focus();
    fireEvent.click(button(name));
    main.remove();
  };

  it("puts a removed flight's Undo in its place in the list", async () => {
    await open("", three);
    const before = flights();
    fireEvent.click(screen.getAllByRole("button", { name: /^SFO to EWR/ })[1]);
    pressInSafari("Remove flight");
    expect(saved()).toEqual(["2026-01-03", "2026-01-01"]);
    const place = button("Undo").closest("li") as HTMLElement;
    expect(place).toHaveFocus();
    expect(place).toHaveTextContent("Removed UA 698 on Jan 2, 2026.");
    expect(Array.from((place.parentElement as HTMLElement).children).indexOf(place)).toBe(1);

    // An export leaves the log alone, so it leaves the Undo too.
    fireEvent.click(button("Export a CSV"));
    expect(screen.getByText(/^Exported 2 flights as flights-\d{4}-\d{2}-\d{2}\.csv\.$/)).toBeInTheDocument();
    fireEvent.click(button("Undo"));
    expect(flights()).toEqual(before);
    expect(document.activeElement).toHaveAttribute("aria-controls", before[1]);
  });

  it("asks before it removes every flight and can put them back", async () => {
    await open("", three);
    fireEvent.click(button("Remove every flight"));
    expect(saved()).toHaveLength(3);
    pressInSafari("Confirm remove every flight");
    expect(saved()).toEqual([]);
    const files = button("Undo").closest("details") as HTMLElement;
    expect(within(files).getByRole("status")).toHaveTextContent("Removed all 3 flights.");
    expect(within(files).getByRole("status")).toHaveFocus();
    fireEvent.click(button("Undo"));
    expect(saved()).toHaveLength(3);
    expect(within(files).getByRole("status")).toHaveTextContent("Put back 3 flights.");
  });

  it("brings the result of removing every flight into view at once", async () => {
    // jsdom has no scrollIntoView.
    const scrolled = jest.fn();
    Element.prototype.scrollIntoView = scrolled;
    await open("", three);
    fireEvent.click(button("Remove every flight"));
    fireEvent.click(button("Confirm remove every flight"));
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    expect(scrolled).toHaveBeenCalledWith({ block: "center", behavior: "instant" });
  });

  it("says one flight when the log it removes holds one", async () => {
    await open("", [flight("2026-01-03")]);
    fireEvent.click(button("Remove every flight"));
    fireEvent.click(button("Confirm remove every flight"));
    expect(screen.getByText("Removed 1 flight.")).toBeInTheDocument();
  });

  // jsdom has no File.text, so a file here is what the page reads of one.
  const pick = async (text: string) => {
    const file = { size: text.length, text: async () => text };
    await act(async () => { fireEvent.change(screen.getByLabelText("Import a CSV"), { target: { files: [file] } }); });
  };

  it("keeps an Undo when it refuses a file", async () => {
    await open("", three);
    fireEvent.click(screen.getAllByRole("button", { name: /^SFO to EWR/ })[1]);
    fireEvent.click(button("Remove flight"));
    await pick("a,b\n1,2");
    expect(screen.getByText("I can't read that file. It needs to be a CSV export from Flighty, Flightradar24, or this page.")).toBeInTheDocument();
    fireEvent.click(button("Undo"));
    expect(saved()).toHaveLength(3);

    fireEvent.click(button("Remove every flight"));
    fireEvent.click(button("Confirm remove every flight"));
    await pick("a,b\n1,2");
    expect(screen.getByText(/^I can't read that file\..* Undo still puts back 3 flights\.$/)).toBeInTheDocument();
    fireEvent.click(button("Undo"));
    expect(saved()).toHaveLength(3);
  });

  it("empties the file field after a file that is too big, so the same one can be picked again", async () => {
    await open();
    const input = screen.getByLabelText<HTMLInputElement>("Import a CSV");
    await userEvent.upload(input, new File([new Uint8Array(5_000_001)], "flights.csv", { type: "text/csv" }));
    expect(screen.getByText("That file is over 5 MB, which is larger than a flight export should be.")).toBeInTheDocument();
    expect(input.files).toHaveLength(0);
  });

  it("keeps an Undo up when a check of the records finishes after it", async () => {
    let fail = () => {};
    global.fetch = jest.fn(() => new Promise((_, reject) => { fail = () => reject(new Error("offline")); })) as unknown as typeof fetch;
    await open();
    await pick(exportCsv([flight("2026-01-03")]));
    expect(screen.getByText(/^Read 1 flight from /)).toBeInTheDocument();
    fireEvent.click(button("Remove every flight"));
    fireEvent.click(button("Confirm remove every flight"));
    await act(async () => fail());
    // The check is over, so the page offers it again once the flight is back.
    fireEvent.click(button("Undo"));
    expect(saved()).toEqual(["2026-01-03"]);
    expect(button("Check the records")).toBeInTheDocument();
  });

  it("asks for a date when a flight added by hand has none, and keeps what was typed", async () => {
    jest.mocked(findByNumber).mockResolvedValue([]);
    await open();
    const date = screen.getByLabelText("Date it left");
    fireEvent.change(screen.getByLabelText("Flight number"), { target: { value: "UA 698" } });
    fireEvent.change(date, { target: { value: "2026-01-24" } });
    fireEvent.click(button("Add flight"));
    fireEvent.change(await screen.findByLabelText("Scheduled departure"), { target: { value: "09:15" } });
    fireEvent.change(date, { target: { value: "" } });
    fireEvent.click(button("Add UA 698"));
    expect(screen.getByText("Pick the day the flight left.")).toBeInTheDocument();
    expect(saved()).toEqual([]);
    expect(screen.getByLabelText("Scheduled departure")).toHaveValue("09:15");
    fireEvent.change(date, { target: { value: "2026-01-24" } });
    await act(async () => { fireEvent.click(button("Add UA 698")); });
    expect(saved()).toEqual(["2026-01-24"]);
  });

  it("moves focus to what it found after a press on Add flight, and leaves it in the field after Enter", async () => {
    jest.mocked(findByNumber).mockResolvedValue([]);
    await open();
    const number = screen.getByLabelText<HTMLInputElement>("Flight number");
    fireEvent.change(number, { target: { value: "UA 698" } });
    fireEvent.change(screen.getByLabelText("Date it left"), { target: { value: "2026-01-24" } });
    button("Add flight").focus();
    fireEvent.click(button("Add flight"));
    await screen.findByLabelText("Scheduled departure");
    expect(screen.getByText(/You can add it by hand\.$/).parentElement).toHaveFocus();

    fireEvent.click(button("Cancel"));
    number.focus();
    fireEvent.submit(number.form as HTMLFormElement);
    await screen.findByLabelText("Scheduled departure");
    expect(number).toHaveFocus();
  });

  it("moves focus to the Look up tab when a flight's own look up link is followed", async () => {
    await open("", [flight("2026-01-03")]);
    fireEvent.click(button(/^SFO to EWR/));
    const link = await screen.findByRole("link", { name: "Look up UA 698" });
    link.focus();
    fireEvent.click(link);
    expect(screen.getByRole("tab", { name: "Look up" })).toHaveFocus();
  });

  it("names each match's Add button by the flight it adds", async () => {
    const leg = (from: string, to: string) => makeFlight({ date: "2026-01-24", from, to, carrier: "UA", number: 698, schedDep: "08:00", schedArr: "10:00" });
    jest.mocked(findByNumber).mockResolvedValue([leg("SFO", "ORD"), leg("ORD", "EWR")]);
    await open();
    fireEvent.change(screen.getByLabelText("Flight number"), { target: { value: "UA 698" } });
    fireEvent.change(screen.getByLabelText("Date it left"), { target: { value: "2026-01-24" } });
    fireEvent.click(button("Add flight"));
    expect(await screen.findByRole("button", { name: "Add UA 698, SFO to ORD" })).toHaveTextContent(/^Add$/);
    expect(button("Add UA 698, ORD to EWR")).toBeInTheDocument();
  });

  it("stops saying the log is saved when the browser refuses to save it", async () => {
    await open("", three);
    expect(screen.getByText(/Your log is saved in this browser and nowhere else\./)).toBeInTheDocument();
    const refused = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("quota", "QuotaExceededError"); });
    fireEvent.click(button("Remove every flight"));
    fireEvent.click(button("Confirm remove every flight"));
    expect(screen.getByText(/this log only lasts until you close the tab/)).toBeInTheDocument();
    expect(screen.queryByText(/Your log is saved in this browser/)).toBeNull();
    refused.mockRestore();
  });
});

describe("the totals", () => {
  it("counts flown legs in the selected year and measures lateness only for recorded arrivals", async () => {
    await open("view=stats&year=2025", [
      makeFlight(record("2025-01-02")),
      makeFlight({ ...record("2025-01-03"), arrDelay: 15, cause: "weather" }),
      makeFlight({ ...record("2025-03-01"), status: "cancelled" }),
      flight("2025-03-02"),
      makeFlight({ ...record("2024-12-31"), arrDelay: 180 }),
    ]);
    const calendar = within(await screen.findByRole("region", { name: "Flights by month" }));
    expect(calendar.queryByRole("rowheader", { name: "2024" })).toBeNull();
    const cells = calendar.getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells.slice(0, 3)).toEqual(["2", "", "1"]);
    expect(cells.at(-1)).toBe("3");
    expect(screen.getByText(/1 cancelled flight is left out/)).toBeVisible();
    expect(screen.getByText(/1 of the 2 arrivals/)).toHaveTextContent("15 min of waiting");
    expect(screen.getByRole("img", { name: "2 arrivals from 5 min early to 15 min late" })).toBeVisible();
    expect(screen.getByText(/weather on 1/)).toBeVisible();
    expect(screen.getByText("Same plane twice")).toBeVisible();
  });

  it("shows no delay chart or arrival records when the log has no arrival times", async () => {
    await open("view=stats", [flight("2025-01-02")]);
    expect(await screen.findByRole("heading", { name: "Most flown" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Early and late" })).toBeNull();
    expect(screen.queryByText("Latest arrival")).toBeNull();
    expect(screen.queryByText("Shortest")).toBeNull();
  });
});

describe("the map", () => {
  const Observer = global.ResizeObserver;
  const routes = [{ from: "SFO", to: "EWR", count: 1 }, { from: "SFO", to: "ORD", count: 1 }];
  beforeEach(() => {
    global.ResizeObserver = class {
      constructor(private report: ResizeObserverCallback) {}
      observe() { this.report([{ contentRect: { width: 600, height: 400 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      unobserve() {}
      disconnect() {}
    };
  });
  afterEach(() => { global.ResizeObserver = Observer; });

  it("marks the open flight's route and fades nothing for a flight it doesn't draw", async () => {
    const states = (selected: { from: string; to: string } | null) => {
      const { container, unmount } = render(<FlightMap airports={reference.airports} routes={routes} selected={selected} label="Map" />);
      const found = Array.from(container.querySelectorAll(".ft-map-route"), (route) => route.getAttribute("data-state"));
      unmount();
      return found;
    };
    expect(states({ from: "EWR", to: "SFO" })).toEqual(["chosen", "muted"]);
    expect(states({ from: "ORD", to: "EWR" })).toEqual([null, null]);
  });

  it("draws at a sheet's size for a print, whatever the window's is", async () => {
    await act(async () => { render(<FlightMap airports={reference.airports} routes={routes} label="Map" />); });
    const map = screen.getByRole("img", { name: "Map" });
    expect(map).toHaveAttribute("viewBox", "0 0 600 400");
    // The browser lays the print out when the handler returns, before act flushes.
    let printed: string | null = null;
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
      printed = map.getAttribute("viewBox");
    });
    expect(printed).toBe("0 0 650 380");
    fireEvent(window, new Event("afterprint"));
    expect(map).toHaveAttribute("viewBox", "0 0 600 400");
  });

  it("keeps a touched route's note after the finger lifts, until the next touch or a mouse leaves", () => {
    const map = (shown: typeof routes) => <FlightMap airports={reference.airports} routes={shown} label="Map" />;
    const { container, rerender } = render(map(routes));
    const note = () => container.querySelector(".ft-map-note")?.textContent ?? null;
    // jsdom has no PointerEvent, so the pointer's kind is set by hand.
    const leave = (route: Element, pointerType: string) =>
      fireEvent(route, Object.defineProperty(createEvent.pointerOut(route), "pointerType", { value: pointerType }));
    const [ewr, ord] = Array.from(container.querySelectorAll(".ft-map-route"));

    fireEvent.pointerEnter(ewr);
    leave(ewr, "touch");
    expect(note()).toBe("SFO and EWR, 1 flight");
    fireEvent.pointerEnter(container.querySelector(".ft-map") as Element);
    expect(note()).toBeNull();
    fireEvent.pointerEnter(ord);
    leave(ord, "mouse");
    expect(note()).toBeNull();

    // The year filter can change what the map draws under a note that stayed.
    fireEvent.pointerEnter(ewr);
    leave(ewr, "touch");
    rerender(map([{ from: "SFO", to: "ORD", count: 1 }]));
    expect(note()).toBeNull();
  });
});
