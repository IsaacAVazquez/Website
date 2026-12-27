import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import type { TransitLine, TransitStation, TransitStationBoard } from "@/types/bayAreaTransit";
import { TransitSignature, upcomingDepartures } from "../TransitSignature";

const station = (id: string, abbr: string, lat: number, lon: number): TransitStation => ({
  id,
  abbr,
  name: `${abbr} station`,
  latitude: lat,
  longitude: lon,
  city: "SF",
  lines: ["Yellow"],
});
const stations = [station("s1", "EMBR", 37.79, -122.39), station("s2", "MONT", 37.78, -122.4)];
const line = (
  fields: Pick<TransitLine, "id" | "colorName" | "hexColor"> & Partial<TransitLine>
): TransitLine => ({
  name: "",
  ...fields,
});
const lines = [line({ id: "y", colorName: "Yellow", hexColor: "#ffff33" })];
/** One train four minutes out on a board read just now, so nothing ages it. */
const board = (delay: number): TransitStationBoard => {
  const read = servedBoard([4], new Date().toISOString());
  read.departures[0].delaySeconds = delay;
  return read;
};

function signature(props: Partial<Parameters<typeof TransitSignature>[0]> = {}) {
  return (
    <TransitSignature
      stations={stations}
      lines={lines}
      selectedStation={stations[0]}
      stationBoard={board(0)}
      isLoading={false}
      error={null}
      onSelect={() => {}}
      onRetry={() => {}}
      {...props}
    />
  );
}

function renderSignature(props: Partial<Parameters<typeof TransitSignature>[0]> = {}) {
  return render(signature(props));
}

it("keeps the station dots out of the tab order, since the station list is the keyboard path", () => {
  const { container } = renderSignature();
  const svg = container.querySelector('svg[role="img"]')!;
  expect(svg.querySelectorAll("[tabindex]")).toHaveLength(0);
});

it("still selects a station from a pointer click on its dot", () => {
  const onSelect = jest.fn();
  const { container } = renderSignature({ onSelect });
  fireEvent.click(container.querySelectorAll('svg[role="img"] g')[1]);
  expect(onSelect).toHaveBeenCalledWith("s2");
});

it("brings the board back into view after a pick on the map below it", () => {
  const onSelect = jest.fn();
  const { container } = renderSignature({ onSelect });
  const display = container.querySelector<HTMLElement>(".c97-transit-board-inner")!;
  display.getBoundingClientRect = () => ({ top: -662 }) as DOMRect;
  display.scrollIntoView = jest.fn();
  fireEvent.click(container.querySelectorAll('svg[role="img"] g')[1]);
  expect(onSelect).toHaveBeenCalledWith("s2");
  expect(display.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
});

it("shows a late train's delay on the platform board", () => {
  renderSignature({ stationBoard: board(180) });
  expect(screen.getByText(/3 min late/i)).toBeInTheDocument();
});

it("warns on the board when departures come from the last good snapshot", () => {
  renderSignature({ departuresStatus: "stale-fallback" });
  expect(screen.getByText(/last good snapshot/i)).toBeInTheDocument();
});

it("says so on the board when BART has no departures to give", () => {
  renderSignature({ departuresStatus: "unavailable" });
  expect(screen.getByText(/departures are unavailable/i)).toBeInTheDocument();
});

it("describes an empty direction filter without claiming no trains are scheduled", () => {
  renderSignature({ stationBoard: { ...board(0), departures: [] }, directionFilter: "North" });
  expect(screen.getByText("No upcoming northbound trains in this feed for EMBR station.")).toBeVisible();
  expect(screen.queryByText(/No trains are scheduled/)).toBeNull();
});

/** A board in the shape the station route serves. */
function servedBoard(
  minutes: Array<number | null>,
  generatedAt: string
): TransitStationBoard {
  return {
    id: "embr",
    abbr: "EMBR",
    name: "Embarcadero",
    departures: minutes.map((value) => ({
      destination: "Antioch",
      destinationAbbr: "ANTC",
      minutes: value,
      platform: "2",
      direction: "North",
      length: 8,
      colorName: "YELLOW",
      hexColor: "#ffff33",
      delaySeconds: 0,
    })),
    generatedAt,
    status: "fresh",
  };
}

const READ_AT = "2026-09-27T17:14:27.469Z";
const minutesAfterRead = (minutes: number, seconds = 0) =>
  Date.parse(READ_AT) + minutes * 60_000 + seconds * 1_000;

describe("upcomingDepartures", () => {
  it("counts the minutes from now instead of from when the board was read", () => {
    const board = servedBoard([4, 12, 31], READ_AT);

    expect(
      upcomingDepartures(board, minutesAfterRead(3, 59)).map((d) => d.minutes)
    ).toEqual([1, 9, 28]);
  });

  it("drops a train whose time has passed and keeps one that is due now", () => {
    const board = servedBoard([null, 2, 5, 12], READ_AT);

    expect(
      upcomingDepartures(board, minutesAfterRead(5)).map((d) => d.minutes)
    ).toEqual([0, 7]);
  });

  it("empties a board that is older than its last train", () => {
    // The committed 10:14 AM board as the page served it at 12:23 PM.
    const board = servedBoard([null, 7, 27, 47], READ_AT);

    expect(upcomingDepartures(board, minutesAfterRead(129))).toEqual([]);
  });

  it("leaves the board alone inside the first minute", () => {
    const board = servedBoard([null, 4], READ_AT);

    expect(upcomingDepartures(board, minutesAfterRead(0, 59))).toBe(
      board.departures
    );
  });

  it("leaves the board alone when the age cannot be trusted", () => {
    const behind = servedBoard([4], READ_AT);
    const unreadable = servedBoard([4], "");

    expect(upcomingDepartures(behind, minutesAfterRead(-10))).toBe(
      behind.departures
    );
    expect(upcomingDepartures(unreadable, minutesAfterRead(10))).toBe(
      unreadable.departures
    );
  });
});

describe("the platform board's clock", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("adjusts the minutes for the board's age once it has mounted", () => {
    jest.useFakeTimers({ now: minutesAfterRead(5) });
    renderSignature({ stationBoard: servedBoard([4, 12], READ_AT) });

    expect(screen.getByText("7 min")).toBeInTheDocument();
    expect(screen.queryByText("4 min")).not.toBeInTheDocument();
    expect(screen.queryByText("12 min")).not.toBeInTheDocument();
  });

  it("keeps counting down while the page stays open", () => {
    jest.useFakeTimers({ now: minutesAfterRead(0) });
    renderSignature({ stationBoard: servedBoard([3], READ_AT) });
    expect(screen.getByText("3 min")).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(2 * 60_000);
    });

    expect(screen.getByText("1 min")).toBeInTheDocument();
  });

  // The page is CDN-cached, so the copy a viewer gets can be much older than
  // the moment the server rendered it. A stamp the server adds at render time
  // says that copy is seconds old; the board's own stamp says how old it is.
  it("ages a copy the CDN held from when BART answered, not from when the server rendered it", () => {
    // Rendered the moment the board was read, then held for 40 minutes.
    jest.useFakeTimers({ now: minutesAfterRead(40) });
    const held = servedBoard([4, 12, 47], READ_AT);
    renderSignature({ stationBoard: held });

    expect(screen.getByText("7 min")).toBeInTheDocument();
    expect(screen.queryByText("4 min")).not.toBeInTheDocument();
    expect(screen.queryByText("12 min")).not.toBeInTheDocument();
  });

  it("ages a board that arrives later from its own stamp, not from when the page opened", () => {
    // The page has been open for 30 minutes when the viewer picks another
    // station and a board read seconds ago comes in.
    jest.useFakeTimers({ now: minutesAfterRead(0) });
    const { rerender } = renderSignature({ stationBoard: servedBoard([4], READ_AT) });
    act(() => {
      jest.advanceTimersByTime(30 * 60_000);
    });
    const readNow = new Date(minutesAfterRead(30)).toISOString();
    const fresh = servedBoard([4, 12], readNow);
    rerender(signature({ stationBoard: fresh }));

    expect(screen.getByText("4 min")).toBeInTheDocument();
    expect(screen.getByText("12 min")).toBeInTheDocument();
  });

  // The server has no viewer clock to read, so it prints the board as it was
  // read, and the first client render has to print the same thing.
  it("prints the same minutes on the server whatever the time is", () => {
    const signature = (
      <TransitSignature
        stations={stations}
        lines={lines}
        selectedStation={stations[0]}
        stationBoard={servedBoard([4, 12], READ_AT)}
        isLoading={false}
        error={null}
        onSelect={() => {}}
        onRetry={() => {}}
      />
    );

    jest.useFakeTimers({ now: minutesAfterRead(0) });
    const early = renderToString(signature);
    jest.setSystemTime(minutesAfterRead(90));
    const late = renderToString(signature);

    expect(late).toBe(early);
    expect(early).toContain("4 min");
    expect(early).toContain("12 min");
  });
});

describe("an empty platform board", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("says no trains are scheduled when BART's live answer has none", () => {
    renderSignature({ stationBoard: servedBoard([], READ_AT) });

    expect(
      screen.getByText("No trains are scheduled at EMBR station right now.")
    ).toBeInTheDocument();
  });

  it("keeps the snapshot wording when the empty board is the fallback copy", () => {
    renderSignature({
      stationBoard: servedBoard([], READ_AT),
      departuresStatus: "stale-fallback",
    });

    expect(
      screen.getByText("No upcoming departures in this snapshot for EMBR station.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/no trains are scheduled/i)).not.toBeInTheDocument();
  });

  it("says the trains have left, and not that there are none, when a loaded board has run out", () => {
    jest.useFakeTimers({ now: minutesAfterRead(129) });
    renderSignature({ stationBoard: servedBoard([null, 7, 47], READ_AT) });

    expect(
      screen.getByText("Every train on this board has already left. The page asks BART again every minute.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/no upcoming departures/i)).toBeNull();
  });

  it("has the status element on the page before the feed goes stale", () => {
    const { container, rerender } = renderSignature();
    const status = Array.from(container.querySelectorAll('p[role="status"]')).at(-1) as HTMLElement;
    expect(status).toBeEmptyDOMElement();
    expect(status).not.toHaveClass("c97-transit-board-status");
    rerender(signature({ departuresStatus: "stale-fallback" }));
    expect(status).toHaveTextContent(/^BART did not answer, so these times come from the last good snapshot/);
    expect(status).toHaveClass("c97-transit-board-status");
  });

  it("claims nothing about an empty board while its times load, or after they failed to", () => {
    jest.useFakeTimers({ now: minutesAfterRead(129) });
    const stationBoard = servedBoard([null, 7, 47], READ_AT);
    const claim = /no upcoming|no trains|already left/i;
    const { rerender } = renderSignature({ stationBoard, isLoading: true });
    const status = screen.getByText("Loading departures…");
    expect(status).toHaveAttribute("role", "status");
    expect(screen.queryByText(claim)).toBeNull();

    rerender(signature({ stationBoard, error: "The latest departures couldn't be loaded." }));
    expect(status).toHaveTextContent("The latest departures couldn't be loaded.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(screen.queryByText(claim)).toBeNull();
  });

  it("sends the same first HTML for a board with no trains saved, which says it is loading", () => {
    const html = renderToString(signature({ stationBoard: servedBoard([], READ_AT), isLoading: true }));
    expect(html).toContain("Loading departures…");
    expect(html).not.toMatch(/no upcoming|no trains/i);
  });
});

describe("the drawn map's lines", () => {
  const sequenced = [
    // BART's route feed has sent a line another line's colour, as here.
    line({ id: "y", colorName: "Yellow", hexColor: "#339933", stationSequence: ["EMBR", "MONT"] }),
    line({ id: "r", colorName: "Red", hexColor: "#ffff33", stationSequence: ["MONT", "EMBR"] }),
  ];
  const stroke = (container: HTMLElement, hex: string) =>
    container.querySelector(`svg[role="img"] line[stroke="${hex}"]`)!;

  it("sets lines that share track side by side over one ink casing", () => {
    const { container } = renderSignature({ lines: sequenced });
    expect(container.querySelectorAll("line.c97-transit-casing")).toHaveLength(1);
    const yellow = stroke(container, "#ffff33");
    const red = stroke(container, "#ff0000");
    expect(yellow).toBeInTheDocument();
    expect(red).toBeInTheDocument();
    expect(yellow.getAttribute("x1")).not.toBe(red.getAttribute("x1"));
  });

  it("prints a line's own colour in the key, the station list, and the board when the feed sent the wrong one", () => {
    const stationBoard = servedBoard([5], new Date().toISOString());
    stationBoard.departures[0].hexColor = "#ff0000";
    const { container } = renderSignature({ lines: sequenced, stationBoard });
    const yellow = { background: "#ffff33" };
    expect(container.querySelector(".c97-transit-departure-bar")).toHaveStyle(yellow);
    expect(screen.getByRole("button", { name: "Yellow" }).querySelector("[style]")).toHaveStyle(yellow);
    fireEvent.click(screen.getByRole("button", { name: /show all/i }));
    expect(screen.getAllByRole("img", { name: "Yellow line" })[0]).toHaveStyle(yellow);
  });

  it("dims the other lines when a line button is pressed, and undoes it on a second press", () => {
    const { container } = renderSignature({ lines: sequenced });
    const yellow = screen.getByRole("button", { name: "Yellow" });
    fireEvent.click(yellow);
    expect(yellow).toHaveAttribute("aria-pressed", "true");
    expect(stroke(container, "#ff0000")).toHaveAttribute("opacity", "0.2");
    expect(stroke(container, "#ffff33")).toHaveAttribute("opacity", "1");
    fireEvent.click(yellow);
    fireEvent.mouseLeave(yellow);
    expect(stroke(container, "#ff0000")).toHaveAttribute("opacity", "1");
  });

  it("shows a departure's line from its row on the board", () => {
    const { container } = renderSignature({ lines: sequenced });
    fireEvent.click(screen.getByRole("button", { name: /antioch/i }));
    expect(stroke(container, "#ff0000")).toHaveAttribute("opacity", "0.2");
  });
});

describe("the board's rows", () => {
  it("give a long name a place to break after its slash and leave its text whole", () => {
    const stationBoard = servedBoard([5], new Date().toISOString());
    stationBoard.departures[0].destination = "Dublin/Pleasanton";
    const { container } = renderSignature({ stationBoard });
    const name = container.querySelector(".c97-transit-departure-dest")!;
    expect(name.innerHTML).toBe("Dublin/<wbr>Pleasanton");
    expect(name).toHaveTextContent(/^Dublin\/Pleasanton$/);
  });

  it("print the line, platform, and car count under the destination", () => {
    renderSignature({ stationBoard: servedBoard([5], new Date().toISOString()) });
    expect(screen.getByText("Yellow line · Platform 2 · 8 cars")).toBeInTheDocument();
  });

  it("read as one sentence to a screen reader, in the order the row prints its words", () => {
    renderSignature({ stationBoard: servedBoard([5], new Date().toISOString()) });
    expect(
      screen.getByRole("button", {
        name: "Antioch, 5 min, Yellow line, Platform 2, 8 cars. Show this line on the map.",
      })
    ).toBeInTheDocument();
  });

  it("count a one-car train as one car, on the row and in its spoken sentence", () => {
    const oneCar = servedBoard([5], new Date().toISOString());
    oneCar.departures[0].length = 1;
    renderSignature({ stationBoard: oneCar });

    expect(screen.getByText("Yellow line · Platform 2 · 1 car")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Antioch, 5 min, Yellow line, Platform 2, 1 car. Show this line on the map.",
      })
    ).toBeInTheDocument();
  });

  it("say when BART's times were read", () => {
    renderSignature({ stationBoard: servedBoard([5], "2026-10-03T21:18:00Z") });
    expect(screen.getByText(/read from bart oct 3, 2:18/i)).toBeInTheDocument();
  });
});

it("names a line button by its route as well as its colour", () => {
  renderSignature({
    lines: [line({ id: "y", colorName: "Yellow", hexColor: "#ffff33", name: "Antioch to SFO/Millbrae" })],
  });
  expect(
    screen.getByRole("button", { name: "Yellow line, Antioch to SFO/Millbrae" })
  ).toBeInTheDocument();
});

describe("nearest station", () => {
  const original = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  const getCurrentPosition = jest.fn();

  beforeEach(() => {
    getCurrentPosition.mockClear();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });
  });

  afterEach(() => {
    if (original) Object.defineProperty(navigator, "geolocation", original);
    else Reflect.deleteProperty(navigator, "geolocation");
  });

  function locate() {
    fireEvent.click(screen.getByRole("button", { name: "Nearest station" }));
  }

  it.each([
    [37.78, -122.4, "s2", "MONT", "0.0 mi"],
    [38.79, -122.39, "s1", "EMBR", "69 mi"],
  ] as const)("asks only on request and selects the closest station at %s, %s", (latitude, longitude, id, abbr, distance) => {
    const onSelect = jest.fn();
    renderSignature({ onSelect });
    expect(getCurrentPosition).not.toHaveBeenCalled();
    locate();
    expect(screen.getByText(/Finding the closest station/)).toBeVisible();
    expect(onSelect).not.toHaveBeenCalled();
    const [success] = getCurrentPosition.mock.calls[0];
    act(() => success({ coords: { latitude, longitude } }));
    expect(onSelect).toHaveBeenCalledWith(id);
    expect(screen.getByText(`${abbr} station is the closest station, about ${distance} away.`)).toBeVisible();
  });

  it("keeps manual selection available after a location denial", () => {
    const onSelect = jest.fn();
    const { container } = renderSignature({ onSelect });
    locate();
    const [, deny] = getCurrentPosition.mock.calls[0];
    act(() => deny());
    expect(screen.getByText(/Location is turned off/)).toBeVisible();
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(container.querySelectorAll('svg[role="img"] g')[1]);
    expect(onSelect).toHaveBeenCalledWith("s2");
  });

  it("explains the manual path when the browser lacks geolocation", () => {
    Reflect.deleteProperty(navigator, "geolocation");
    const onSelect = jest.fn();
    renderSignature({ onSelect });
    locate();
    expect(screen.getByText(/can't share a location.*pick a station/)).toBeVisible();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("clears the pending message if no stations can be matched", () => {
    const onSelect = jest.fn();
    renderSignature({ onSelect, stations: [], selectedStation: null, stationBoard: null });
    locate();
    const [success] = getCurrentPosition.mock.calls[0];
    act(() => success({ coords: { latitude: 37.78, longitude: -122.4 } }));
    expect(screen.queryByText(/closest station/)).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
