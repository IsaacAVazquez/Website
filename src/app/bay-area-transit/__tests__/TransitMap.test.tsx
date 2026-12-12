import { render, waitFor } from "@testing-library/react";
import type { TransitStation } from "@/types/bayAreaTransit";
import { TransitMap } from "../TransitMap";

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
        fitBounds() {},
        setView() {},
        flyTo() {},
        on() {},
        invalidateSize() {},
        remove() {},
        getZoom: () => 10,
        project: () => ({ x: 0, y: 0 }),
        unproject: () => ({ lat: 0, lng: 0 }),
      };
    },
    tileLayer: chain,
    layerGroup: () => ({ addTo: () => ({ clearLayers() {} }), clearLayers() {} }),
    polyline: chain,
    circleMarker: (_at: unknown, style: { className: string }) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `leaflet-interactive ${style.className}`);
      const layer = chain();
      layer.addTo = () => {
        box?.appendChild(path);
        return layer;
      };
      layer.bindTooltip = () => {
        path.addEventListener("focus", () => {});
        return layer;
      };
      return layer;
    },
  };
  return { BASEMAP_TILES: { url: "", attribution: "" }, loadLeaflet: () => Promise.resolve(L) };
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

it("keeps the station stops out of the Tab order", async () => {
  const { container } = render(
    <TransitMap
      stations={[station("embr", "EMBR"), station("mont", "MONT")]}
      lines={[]}
      selectedStationId="embr"
      advisoryStations={new Set()}
      highlightedLine={null}
      framedLine={null}
      onSelect={() => {}}
    />
  );
  await waitFor(() => expect(container.querySelectorAll(".c97-transit-stop")).toHaveLength(2));
  for (const stop of container.querySelectorAll(".c97-transit-stop")) {
    expect(stop.getAttribute("tabindex")).toBe("-1");
  }
});
