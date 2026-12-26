"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoAzimuthalEqualArea, geoCentroid, geoDistance, geoEqualEarth, geoGraticule10, geoPath, type GeoPermissibleObjects } from "d3";
import { usePrinting } from "@/hooks/usePrinting";
import { readTable, type Airport, type Reference } from "@/lib/flightLog/reference";

export interface MapRoute {
  from: string;
  to: string;
  count: number;
}

interface Outlines {
  land: GeoPermissibleObjects;
  borders: GeoPermissibleObjects;
}

interface FlightMapProps {
  airports: Reference["airports"];
  routes: MapRoute[];
  selected?: { from: string; to: string } | null;
  plane?: { lat: number; lon: number; track: number | null } | null;
  label: string;
}

const PADDING = 44;
const LABEL_HEIGHT = 16;
/** The map's box on a printed sheet, 380px tall in the stylesheet and about this wide on Letter. */
const PAPER = { width: 650, height: 380 };
/** Radians from the middle of the log beyond which a flat local chart stops working. */
const LOCAL_CHART_RADIUS = 1;
/** The lower 48, for a log with no flights on it. */
const DEFAULT_VIEW: [number, number][] = [[-122, 47], [-118, 33], [-80, 26], [-70, 44]];

const pairKey = (a: string, b: string) => [a, b].sort().join("-");

export function FlightMap({ airports, routes, selected, plane, label }: FlightMapProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [screenSize, setSize] = useState<{ width: number; height: number } | null>(null);
  // Shrunk from a window's size, the airport codes would be too small to read on paper.
  const size = usePrinting() ? PAPER : screenSize;
  const [outlines, setOutlines] = useState<Outlines | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      setSize((current) => (current?.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let live = true;
    // The routes still draw without the coastline, so a failed load is left at that.
    readTable<Outlines>("outlines.json.gz").then((value) => live && setOutlines(value), () => undefined);
    return () => { live = false; };
  }, []);

  const lines = useMemo(() => {
    const byPair = new Map<string, MapRoute>();
    for (const route of routes) {
      if (!airports.has(route.from) || !airports.has(route.to)) continue;
      const key = pairKey(route.from, route.to);
      const existing = byPair.get(key);
      byPair.set(key, { ...route, count: route.count + (existing?.count ?? 0) });
    }
    return Array.from(byPair.values());
  }, [routes, airports]);

  const chart = useMemo(() => {
    if (!size || size.width < 40 || size.height < 40) return null;
    const at = (code: string): [number, number] => {
      const { lon, lat } = airports.get(code) as Airport;
      return [lon, lat];
    };
    const visits = new Map<string, number>();
    for (const line of lines) for (const code of [line.from, line.to]) visits.set(code, (visits.get(code) ?? 0) + line.count);
    const points = visits.size ? Array.from(visits.keys(), at) : DEFAULT_VIEW;
    const center = geoCentroid({ type: "MultiPoint", coordinates: points });
    const wide = points.some((point) => geoDistance(point, center) > LOCAL_CHART_RADIUS);
    const projection = wide ? geoEqualEarth().rotate([-center[0], 0]) : geoAzimuthalEqualArea().rotate([-center[0], -center[1]]);
    projection.fitExtent(
      [[PADDING, PADDING], [size.width - PADDING, size.height - PADDING]],
      {
        type: "GeometryCollection",
        geometries: [
          { type: "MultiLineString", coordinates: lines.map((line) => [at(line.from), at(line.to)]) },
          // Keeps one short hop from filling the frame.
          { type: "MultiPoint", coordinates: [...points, [center[0] - 6, center[1]], [center[0] + 6, center[1]]] },
        ],
      },
    );
    projection.clipExtent([[-8, -8], [size.width + 8, size.height + 8]]);
    const path = geoPath(projection);

    // The busiest airports claim their labels first, and one with no room goes without.
    const taken: { x: number; y: number; w: number }[] = [];
    const stops = Array.from(visits, ([code, count]) => ({ code, count, point: projection(at(code)) }))
      .filter((stop): stop is typeof stop & { point: [number, number] } => stop.point !== null)
      .sort((a, b) => b.count - a.count)
      .map(({ code, count, point: [x, y] }) => {
        const w = 34;
        const spot = [
          { x: x + 8, y: y - LABEL_HEIGHT / 2 }, { x: x - 8 - w, y: y - LABEL_HEIGHT / 2 },
          { x: x - w / 2, y: y - 8 - LABEL_HEIGHT }, { x: x - w / 2, y: y + 8 },
        ].find((box) =>
          box.x > 2 && box.x + w < size.width - 2 && box.y > 2 && box.y + LABEL_HEIGHT < size.height - 2 &&
          taken.every((other) => box.x > other.x + other.w || box.x + w < other.x || box.y > other.y + LABEL_HEIGHT || box.y + LABEL_HEIGHT < other.y),
        );
        if (spot) taken.push({ ...spot, w });
        return { code, count, x, y, label: spot ?? null };
      });
    return {
      path, stops, projection,
      arcs: lines.map((line) => ({ line, d: path({ type: "LineString", coordinates: [at(line.from), at(line.to)] }) ?? "" })),
      graticule: path(geoGraticule10()) ?? "",
    };
  }, [size, lines, airports]);

  const coast = useMemo(
    () => (chart && outlines ? { land: chart.path(outlines.land) ?? "", borders: chart.path(outlines.borders) ?? "" } : null),
    [chart, outlines],
  );
  // A cancelled flight, or one from an airport that isn't on file, has no line here to mark.
  const wanted = selected ? pairKey(selected.from, selected.to) : null;
  const chosen = lines.some((line) => pairKey(line.from, line.to) === wanted) ? wanted : null;
  const noted = lines.find((line) => pairKey(line.from, line.to) === hovered);
  const planeAt = plane && chart ? chart.projection([plane.lon, plane.lat]) : null;

  return (
    // The note goes when a mouse leaves the route. A lifted finger counts as leaving too, so a touched
    // route's note stays until the next touch, which reaches this box before the route in it.
    <div className="ft-map" ref={frame} onPointerEnter={() => setHovered(null)}>
      {chart && size ? (
        <svg width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={label}>
          <path className="ft-map-graticule" d={chart.graticule} />
          {coast ? (<><path className="ft-map-land" d={coast.land} /><path className="ft-map-borders" d={coast.borders} /></>) : null}
          {chart.arcs.map(({ line, d }) => {
            const key = pairKey(line.from, line.to);
            return (
              <g key={key} onPointerEnter={() => setHovered(key)} onPointerLeave={(event) => { if (event.pointerType !== "touch") setHovered(null); }}>
                <path className="ft-map-hit" d={d} />
                <path
                  className="ft-map-route"
                  data-state={chosen === key ? "chosen" : chosen ? "muted" : undefined}
                  style={{ strokeWidth: Math.min(5, 1.5 + Math.log2(line.count) * 0.8) }}
                  d={d}
                />
              </g>
            );
          })}
          {chart.stops.map((stop) => (
            <g key={stop.code} className="ft-map-stop">
              <circle cx={stop.x} cy={stop.y} r={4} />
              {stop.label ? <text x={stop.label.x + 17} y={stop.label.y + 12} textAnchor="middle">{stop.code}</text> : null}
            </g>
          ))}
          {plane && planeAt ? (
            <path
              className="ft-map-plane"
              transform={`translate(${planeAt[0]} ${planeAt[1]}) rotate(${plane.track ?? 0})`}
              d="M0 -13 L2.4 -4 L12 3 L12 5.5 L2.4 3 L1.8 9 L5 11.5 L5 13 L0 12 L-5 13 L-5 11.5 L-1.8 9 L-2.4 3 L-12 5.5 L-12 3 L-2.4 -4 Z"
            />
          ) : null}
        </svg>
      ) : null}
      {noted ? (
        <p className="ft-map-note" aria-hidden="true">
          {noted.from} and {noted.to}, {noted.count} {noted.count === 1 ? "flight" : "flights"}
        </p>
      ) : null}
    </div>
  );
}
