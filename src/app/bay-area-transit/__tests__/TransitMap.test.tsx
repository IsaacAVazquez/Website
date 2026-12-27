import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { TransitStation } from "@/types/bayAreaTransit";
import { loadLeaflet } from "@/lib/leaflet";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { TransitMap } from "../TransitMap";

const mockFitBounds = jest.fn();
const mockSetView = jest.fn();
const mockFlyTo = jest.fn();
const mockRemove = jest.fn();
const mockPolyline = jest.fn();

jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: jest.fn() }));

// A stand-in for the slice of Leaflet the map uses. A stop is an SVG path in
// the map's box with a focus listener, which is what a tooltip binds in 1.9.
jest.mock("@/lib/leaflet", () => {
  let box: HTMLElement | null = null;
  const chain = () => {
    const layer: Record<string, unknown> = {};
    for (const key of ["addTo", "on", "bindTooltip", "setStyle"]) layer[key] = () => layer;
    return layer;
  };
  const L = {
    map: (el: HTMLElement) => {
      box = el;
      return {
        fitBounds: mockFitBounds,
        setView: mockSetView,
        flyTo: mockFlyTo,
        on() {},
        invalidateSize() {},
        remove: mockRemove,
        getZoom: () => 10,
        project: ([y, x]: number[]) => ({ x, y }),
        unproject: ([lng, lat]: number[]) => ({ lat, lng }),
      };
    },
    tileLayer: chain,
    layerGroup: () => ({ addTo: () => ({ clearLayers() {} }), clearLayers() {} }),
    polyline: (coords: unknown, options: unknown) => {
      mockPolyline(coords, options);
      return chain();
    },
    circleMarker: (_at: unknown, style: { className: string }) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `leaflet-interactive ${style.className}`);
      const layer = chain();
      layer.addTo = () => {
        box?.appendChild(path);
        return layer;
      };
      layer.on = (event: string, listener: EventListener) => {
        path.addEventListener(event, listener);
        return layer;
      };
      layer.bindTooltip = () => {
        path.addEventListener("focus", () => {});
        return layer;
      };
      return layer;
    },
  };
  return { BASEMAP_TILES: { url: "", attribution: "" }, loadLeaflet: jest.fn(async () => L) };
});

const station = (id: string, abbr: string): TransitStation => ({
  id,
  abbr,
  name: `${abbr} station`,
  city: "SF",
  latitude: 37.79,
  longitude: -122.39,
  lines: ["Yellow"],
});

const props = {
  stations: [
    station("embr", "EMBR"),
    { ...station("mont", "MONT"), latitude: 37.78, longitude: -122.4, lines: ["Yellow", "Blue"] },
    { ...station("lake", "LAKE"), latitude: 37.8, longitude: -122.26, lines: ["Blue"] },
  ],
  lines: [
    { id: "y", name: "Antioch", colorName: "Yellow", hexColor: "#ffff33", stationSequence: ["EMBR", "MONT"] },
    { id: "b", name: "Dublin", colorName: "Blue", hexColor: "#0099cc", stationSequence: ["MONT", "LAKE"] },
  ],
  selectedStationId: "embr",
  advisoryStations: new Set(["MONT"]),
  highlightedLine: null,
  framedLine: null,
  onSelect: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

async function renderMap() {
  const result = render(<TransitMap {...props} />);
  await waitFor(() => expect(screen.getByRole("application")).toHaveAttribute("data-ready", "true"));
  return result;
}

it("keeps the station stops out of the Tab order", async () => {
  const { container } = await renderMap();
  const stops = container.querySelectorAll(".c97-transit-stop");
  expect(stops).toHaveLength(props.stations.length);
  for (const stop of stops) {
    expect(stop.getAttribute("tabindex")).toBe("-1");
  }
});

it("uses the latest selection handler on an existing advisory stop and cleans up on unmount", async () => {
  const { container, rerender, unmount } = await renderMap();
  const onSelect = jest.fn();
  rerender(<TransitMap {...props} onSelect={onSelect} />);
  fireEvent.click(container.querySelector(".c97-transit-stop-alert")!);
  expect(props.onSelect).not.toHaveBeenCalled();
  expect(onSelect).toHaveBeenCalledWith("mont");
  unmount();
  expect(mockRemove).toHaveBeenCalledTimes(1);
});

it("opens on the network and moves only once for a new station", async () => {
  const { rerender } = await renderMap();
  expect(mockFitBounds).toHaveBeenCalledWith(
    [[37.79, -122.39], [37.78, -122.4], [37.8, -122.26]],
    expect.objectContaining({ animate: false })
  );
  expect(mockFlyTo).not.toHaveBeenCalled();
  rerender(<TransitMap {...props} selectedStationId="mont" />);
  expect(mockFlyTo).toHaveBeenCalledWith([37.78, -122.4], 13);
  rerender(<TransitMap {...props} selectedStationId="mont" stations={[...props.stations]} />);
  expect(mockFlyTo).toHaveBeenCalledTimes(1);
});

it("avoids animation for station and line changes under reduced motion", async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true);
  const { rerender } = await renderMap();
  rerender(<TransitMap {...props} selectedStationId="mont" />);
  expect(mockSetView).toHaveBeenCalledWith([37.78, -122.4], 13);
  expect(mockFlyTo).not.toHaveBeenCalled();
  rerender(<TransitMap {...props} selectedStationId="mont" framedLine="yellow" />);
  expect(mockFitBounds).toHaveBeenLastCalledWith(
    [[37.79, -122.39], [37.78, -122.4]], expect.objectContaining({ animate: false })
  );
});

it("dims other lines on hover and changes the frame only when pinned or cleared", async () => {
  const { rerender } = await renderMap();
  mockPolyline.mockClear();
  rerender(<TransitMap {...props} highlightedLine="blue" />);
  expect(mockPolyline).toHaveBeenCalledWith(expect.any(Array),
    expect.objectContaining({ color: props.lines[0].hexColor, opacity: 0.18 }));
  expect(mockPolyline).toHaveBeenCalledWith(expect.any(Array),
    expect.objectContaining({ color: props.lines[1].hexColor, opacity: 1 }));
  expect(mockFitBounds).toHaveBeenCalledTimes(1);
  rerender(<TransitMap {...props} framedLine="blue" />);
  expect(mockFitBounds).toHaveBeenLastCalledWith(
    [[37.78, -122.4], [37.8, -122.26]], expect.objectContaining({ animate: true })
  );
  rerender(<TransitMap {...props} />);
  expect(mockFitBounds).toHaveBeenLastCalledWith(
    [[37.79, -122.39], [37.78, -122.4], [37.8, -122.26]], expect.any(Object)
  );
});

it("removes the street map overlay when Leaflet fails to load", async () => {
  jest.mocked(loadLeaflet).mockRejectedValueOnce(new Error("Offline"));
  render(<TransitMap {...props} />);
  expect(screen.getByRole("application")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("application")).toBeNull());
});
