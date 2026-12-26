// Minimal, dependency-free Leaflet loader.
//
// We avoid adding `leaflet`/`react-leaflet` as npm dependencies and instead load
// Leaflet from a pinned CDN at runtime, tiling from OpenStreetMap (both free, no
// API key). Consumers must handle the rejected promise and fall back to a
// non-map view. Only the slice of the Leaflet API we actually use is typed.

export type LatLng = [number, number];

const VERSION = "1.9.4";
const CSS_URL = `https://unpkg.com/leaflet@${VERSION}/dist/leaflet.css`;
const JS_URL = `https://unpkg.com/leaflet@${VERSION}/dist/leaflet.js`;
// SHA-384 of the two 1.9.4 files, hashed from unpkg on 2026-11-16 and matching
// the same files in the npm tarball. A version bump needs new hashes.
const CSS_INTEGRITY = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H";
const JS_INTEGRITY = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH";

export interface LeafletMap {
  setView(center: LatLng, zoom: number): LeafletMap;
  flyTo(center: LatLng, zoom: number): LeafletMap;
  fitBounds(
    bounds: LatLng[],
    options?: { padding?: [number, number]; maxZoom?: number; animate?: boolean }
  ): LeafletMap;
  invalidateSize(): void;
  remove(): void;
  getZoom(): number;
  on(event: string, handler: () => void): LeafletMap;
  project(latlng: LatLng, zoom?: number): { x: number; y: number };
  unproject(point: [number, number], zoom?: number): { lat: number; lng: number };
}

interface LeafletPathStyle {
  color?: string;
  weight?: number;
  opacity?: number;
  fillColor?: string;
  fillOpacity?: number;
  radius?: number;
  className?: string;
  interactive?: boolean;
}

/** A vector layer: polyline or circle marker. */
interface LeafletPath {
  addTo(target: LeafletMap | LeafletLayerGroup): LeafletPath;
  setStyle(style: LeafletPathStyle): LeafletPath;
  bringToFront(): LeafletPath;
  on(event: string, handler: () => void): LeafletPath;
  bindTooltip(content: string, options?: Record<string, unknown>): LeafletPath;
  openTooltip(): LeafletPath;
  closeTooltip(): LeafletPath;
}

export interface LeafletLayer {
  addTo(target: LeafletMap | LeafletLayerGroup): LeafletLayer;
  remove(): void;
}

export interface LeafletLayerGroup {
  addTo(map: LeafletMap): LeafletLayerGroup;
  clearLayers(): void;
}

export interface LeafletMarker {
  addTo(target: LeafletMap | LeafletLayerGroup): LeafletMarker;
  on(event: string, handler: () => void): LeafletMarker;
  bindPopup(content: string, options?: Record<string, unknown>): LeafletMarker;
  openPopup(): LeafletMarker;
}

interface LeafletIcon {
  readonly _icon?: unknown;
}

export interface LeafletStatic {
  map(el: HTMLElement, options?: Record<string, unknown>): LeafletMap;
  tileLayer(url: string, options?: Record<string, unknown>): LeafletLayer;
  marker(
    latlng: LatLng,
    options?: { icon?: LeafletIcon } & Record<string, unknown>
  ): LeafletMarker;
  layerGroup(): LeafletLayerGroup;
  polyline(latlngs: LatLng[], style?: LeafletPathStyle): LeafletPath;
  circleMarker(latlng: LatLng, style?: LeafletPathStyle): LeafletPath;
  divIcon(options: Record<string, unknown>): LeafletIcon;
}

type WindowWithLeaflet = Window & typeof globalThis & { L?: LeafletStatic };

let cached: Promise<LeafletStatic> | null = null;

export function loadLeaflet(): Promise<LeafletStatic> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Leaflet requires a browser environment"));
  }

  const existing = (window as WindowWithLeaflet).L;
  if (existing) return Promise.resolve(existing);
  if (cached) return cached;

  cached = new Promise<LeafletStatic>((resolve, reject) => {
    if (!document.querySelector("link[data-leaflet]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = CSS_URL;
      link.setAttribute("integrity", CSS_INTEGRITY);
      link.crossOrigin = "";
      link.dataset.leaflet = "true";
      document.head.appendChild(link);
    }

    const script = document.createElement("script");
    script.src = JS_URL;
    script.async = true;
    script.setAttribute("integrity", JS_INTEGRITY);
    script.crossOrigin = "";
    script.onload = () => {
      const L = (window as WindowWithLeaflet).L;
      if (L) resolve(L);
      else reject(new Error("Leaflet loaded but window.L is undefined"));
    };
    script.onerror = () => {
      cached = null;
      reject(new Error("Failed to load Leaflet from CDN"));
    };
    document.head.appendChild(script);
  });

  return cached;
}

// OpenStreetMap's standard tiles: free, no API key, attribution required.
// CARTO's basemaps started answering every request with an "API KEY
// REQUIRED" watermark in September 2026. The warm paper and dark field-map
// looks now come from a CSS filter on the tile pane (.c97-basemap in
// catalog97.css), so one tile URL serves both themes.
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const BASEMAP_TILES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: OSM_ATTRIBUTION,
} as const;
