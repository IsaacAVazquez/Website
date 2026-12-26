import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FoodMapClient } from "../food-map-client";

let currentSearchParams = new URLSearchParams();
// The page writes its state with the native history API, which the router
// syncs into useSearchParams; here the mock is fed by hand where a test needs it.
let replaceState: jest.SpyInstance;
const lastHref = () => String(replaceState.mock.calls.at(-1)?.[2]);

jest.mock("next/navigation", () => ({
  useSearchParams: () => currentSearchParams,
}));

// The Leaflet map loads from a CDN at runtime; mock it so tests stay
// deterministic and don't touch the network.
jest.mock("../food-map-leaflet", () => ({
  FoodMapLeaflet: () => <div data-testid="food-map-leaflet" />,
}));

// The real map component, run against a stand-in Leaflet that records the options it is given.
const mapOptions: Record<string, unknown>[] = [];
const markerOptions: Record<string, unknown>[] = [];
const iconOptions: Record<string, unknown>[] = [];
jest.mock("@/lib/leaflet", () => {
  const chain = () => {
    const node: Record<string, jest.Mock> = {};
    for (const name of ["addTo", "setView", "fitBounds", "flyTo", "bindPopup", "on", "openPopup", "clearLayers", "remove"]) {
      node[name] = jest.fn(() => node);
    }
    return node;
  };
  return {
    BASEMAP_TILES: { url: "", attribution: "" },
    loadLeaflet: () =>
      Promise.resolve({
        map: (_el: HTMLElement, options: Record<string, unknown>) => (mapOptions.push(options), chain()),
        tileLayer: chain,
        layerGroup: chain,
        divIcon: (options: Record<string, unknown>) => (iconOptions.push(options), {}),
        marker: (_at: unknown, options: Record<string, unknown>) => (markerOptions.push(options), chain()),
      }),
  };
});

describe("FoodMapLeaflet", () => {
  it("keeps pins out of the Tab order and leaves one-finger swipes to the page on touch", async () => {
    const { FoodMapLeaflet } = jest.requireActual("../food-map-leaflet");
    (window.matchMedia as jest.Mock).mockImplementationOnce((query: string) => ({ matches: query === "(pointer: coarse)" }));
    const spot = { id: "a", name: "A", coords: [30, -97], cuisine: "barbecue", curators: ["isaac", "google"] };
    render(<FoodMapLeaflet spots={[spot]} activeSpotId={null} onSelectSpot={() => {}} center={[30, -97]} zoom={12} />);
    await waitFor(() => expect(markerOptions).toHaveLength(1));
    expect(mapOptions[0]).toEqual(expect.objectContaining({ scrollWheelZoom: false, dragging: false }));
    expect(markerOptions[0]).toEqual(
      expect.objectContaining({ keyboard: false, title: "A (Isaac's Picks · Top Rated on Google)" })
    );
    // The first curator's initial and colour, so the colour is never the only sign.
    expect(iconOptions[0].html).toMatch(/--fm-accent:var\(--c97-chart-2\)">I<\/span>/);
  });
});

describe("FoodMapClient", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = jest.fn();
  });
  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    replaceState = jest.spyOn(window.history, "replaceState").mockImplementation(() => {});
  });
  afterEach(() => {
    replaceState.mockRestore();
  });

  it("renders the default Austin surface with the curator legend", () => {
    render(<FoodMapClient />);

    expect(
      screen.getByRole("heading", { level: 1, name: /^food map$/i })
    ).toBeVisible();
    expect(screen.getByText(/Showing 12 of 12 in Austin/i)).toBeVisible();
    expect(screen.getByText(/Reviewed 2026-04-28/i)).toBeVisible();
    expect(
      screen.getByText(/Pins are colored by who recommends them and carry the same curator's initial\./i)
    ).toBeVisible();
    // "Anthony Bourdain" appears both as a filter chip and in the legend.
    expect(screen.getAllByText(/Anthony Bourdain/i).length).toBeGreaterThan(0);
  });

  it("names who recommends a stop on its ticket, and prints each curator's initial in the key", () => {
    render(<FoodMapClient />);
    expect(screen.getByRole("button", { name: /franklin barbecue.*Isaac's Picks · Top Rated on Google/i })).toBeVisible();
    const key = within(screen.getByRole("group", { name: "Curator" })).getAllByRole("button");
    expect(key.map((button) => button.textContent)).toEqual([
      "BAnthony Bourdain",
      "IIsaac's Picks",
      "GTop Rated on Google",
    ]);
  });

  it("switches the city into the URL", () => {
    render(<FoodMapClient />);

    fireEvent.click(screen.getByRole("radio", { name: /tokyo/i }));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/food-map?city=tokyo");
  });

  it("returns to Austin after opening a Tokyo deep link", () => {
    currentSearchParams = new URLSearchParams("city=tokyo");
    const ui = () => <FoodMapClient />;
    const view = render(ui());
    fireEvent.click(screen.getByRole("radio", { name: /austin/i }));
    expect(lastHref()).toBe("/food-map");
    currentSearchParams = new URLSearchParams();
    view.rerender(ui());
    expect(screen.getByRole("radio", { name: /austin/i })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Showing 12 of 12 in Austin/i)).toBeVisible();
  });

  it("moves and selects city radios with arrow keys, including wrapping", () => {
    const view = render(<FoodMapClient />);
    const austin = screen.getByRole("radio", { name: /austin/i });
    expect(austin).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: /tokyo/i })).toHaveAttribute("tabindex", "-1");
    austin.focus();
    fireEvent.keyDown(austin, { key: "ArrowRight" });
    expect(screen.getByRole("radio", { name: /san francisco/i })).toHaveFocus();
    expect(lastHref()).toBe("/food-map?city=sf");

    currentSearchParams = new URLSearchParams("city=sf");
    view.rerender(<FoodMapClient />);
    expect(screen.getByRole("radio", { name: /san francisco/i })).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(austin, { key: "ArrowLeft" });
    expect(screen.getByRole("radio", { name: /san sebastián/i })).toHaveFocus();
    expect(lastHref()).toBe("/food-map?city=san-sebastian");
  });

  it("focuses the chosen stop and returns to the index when cleared", () => {
    replaceState.mockImplementation((_state: unknown, _title: string, href?: string | URL | null) => {
      currentSearchParams = new URLSearchParams(String(href).split("?")[1] ?? "");
    });
    const ui = () => <FoodMapClient />;
    const view = render(ui());
    fireEvent.click(screen.getByRole("button", { name: /barbecue franklin barbecue/i }));
    view.rerender(ui());
    expect(screen.getByRole("heading", { name: "Franklin Barbecue" })).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    fireEvent.click(screen.getByRole("button", { name: /clear pick/i }));
    view.rerender(ui());
    expect(screen.getByRole("heading", { name: "The stops" })).toHaveFocus();
  });

  it("puts the city choice ahead of the map and offers a direct path to the list", () => {
    render(<FoodMapClient />);
    const cities = screen.getByRole("radiogroup", { name: "Choose a city" });
    const map = screen.getByTestId("food-map-leaflet");
    expect(cities.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Go to the list of stops" }));
    expect(screen.getByRole("heading", { name: "The stops" })).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ behavior: "smooth", block: "start" });
    // Jumping to the list is a scroll, so the URL and the selection stay as they were.
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("offers the path to the list ahead of the filters and the map it skips", () => {
    render(<FoodMapClient />);
    const jump = screen.getByRole("button", { name: "Go to the list of stops" });
    const curators = screen.getByRole("group", { name: "Curator" });
    const map = screen.getByTestId("food-map-leaflet");
    expect(jump.compareDocumentPosition(curators) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(jump.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // The city bar scrolls sideways under 1200px. The boxes stand in for a 334px
  // bar, as on a phone, with the checked tab at the given offset along it.
  function renderWithCheckedTabAt(left: number) {
    const boxes = jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.getAttribute("role") === "radiogroup") return new DOMRect(0, 0, 334, 44);
      if (this.getAttribute("aria-checked") === "true") return new DOMRect(left, 0, 100, 44);
      return new DOMRect();
    });
    currentSearchParams = new URLSearchParams("city=tokyo");
    render(<FoodMapClient />);
    boxes.mockRestore();
    return screen.getByRole("radiogroup", { name: "Choose a city" });
  }

  it("centres the checked city in the bar when a link opens on one that is scrolled away", () => {
    // 832 + 100 / 2 - 334 / 2
    expect(renderWithCheckedTabAt(832).scrollLeft).toBe(715);
  });

  it("leaves the bar where it is when the checked city is already in view", () => {
    expect(renderWithCheckedTabAt(120).scrollLeft).toBe(0);
  });

  it("keeps a space between a city and its count, so a screen reader reads two words", () => {
    render(<FoodMapClient />);
    // jsdom spaces every child of a name, so the text itself is the check.
    expect(screen.getByRole("radio", { name: /austin/i }).textContent).toBe("Austin 12");
  });

  it("returns to the stop's detail when the chosen stop is picked again", () => {
    currentSearchParams = new URLSearchParams("pick=franklin-barbecue");
    render(<FoodMapClient />);
    const heading = screen.getByRole("heading", { level: 2, name: "Franklin Barbecue" });
    expect(heading).not.toHaveFocus();

    // The URL would not change, so nothing re-renders to move the focus.
    fireEvent.click(screen.getByRole("button", { name: /barbecue franklin barbecue/i }));
    expect(heading).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ behavior: "smooth", block: "start" });
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("toggles a curator chip into the URL", () => {
    render(<FoodMapClient />);

    // The tickets carry the curators' names too, so this asks for the filter's button.
    fireEvent.click(screen.getByRole("button", { name: "Anthony Bourdain" }));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/food-map?curator=bourdain");
  });

  it("rewrites a non-canonical query in place without a navigation", () => {
    currentSearchParams = new URLSearchParams("city=austin&curator=bourdain,bourdain");
    render(<FoodMapClient />);

    expect(replaceState).toHaveBeenCalledWith(null, "", "/food-map?curator=bourdain");
  });

  it("keeps focus on Reset once nothing is left to reset, and gives it to the list when Reset filters goes", () => {
    render(<FoodMapClient />);
    const filter = screen.getByRole("searchbox", { name: "Filter by name or cuisine" });
    const reset = screen.getByRole("button", { name: "Reset" });
    fireEvent.change(filter, { target: { value: "barbecue" } });
    expect(reset).not.toHaveAttribute("aria-disabled");
    reset.focus();
    fireEvent.click(reset);
    expect(filter).toHaveValue("");
    // Off but not disabled, which would drop the focus in a browser.
    expect(reset).toHaveAttribute("aria-disabled", "true");
    expect(reset).toBeEnabled();
    expect(reset).toHaveFocus();
    const writes = replaceState.mock.calls.length;
    fireEvent.click(reset);
    expect(replaceState).toHaveBeenCalledTimes(writes);

    fireEvent.change(filter, { target: { value: "zzzz" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByRole("heading", { name: "The stops" })).toHaveFocus();
  });

  it("selects a place from the URL and clears it again", () => {
    currentSearchParams = new URLSearchParams("pick=franklin-barbecue");

    render(<FoodMapClient />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Franklin Barbecue" })
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /clear pick/i }));

    expect(lastHref()).toBe("/food-map");
  });

  it("shows the empty-state copy when filters exclude every spot", () => {
    // Austin has no sushi spots.
    currentSearchParams = new URLSearchParams("cuisine=sushi");

    render(<FoodMapClient />);

    expect(
      screen.getByText(/Nothing matches that combination yet\./i)
    ).toBeVisible();
  });
});
