"use client";

import { MapPin } from "lucide-react";
import { escapeHtml } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import {
  loadLeaflet,
  BASEMAP_TILES,
  type LeafletLayer,
  type LeafletLayerGroup,
  type LeafletMap,
  type LeafletMarker,
  type LeafletStatic,
} from "@/lib/leaflet";
import {
  getFoodMapCuisine,
  getFoodMapCurator,
  getPlaceCuratorNames,
  type FoodMapCurator,
  type FoodMapPlace,
  type LatLng,
} from "./food-map-data";

interface FoodMapLeafletProps {
  /** Spots to plot, already filtered by the page. */
  spots: ReadonlyArray<FoodMapPlace>;
  /** Currently selected spot, highlighted and centered. */
  activeSpotId: string | null;
  /** Fired when a map pin is clicked. */
  onSelectSpot: (id: string) => void;
  /** Center used when there are no spots / nothing selected. */
  center: LatLng;
  zoom: number;
  /** When true, jump instead of animating (honors prefers-reduced-motion). */
  reduceMotion?: boolean;
}

// Each pin's box is the site's 44px touch target, with the visible mark
// centred in it (food-map.css).
const PIN_HIT = 44;

// The first curator's initial in a circle rather than the old teardrop shape.
// The print shop CSS system only allows a border-radius of 0 or 50%, and a
// teardrop needs an asymmetric radius. The anchor is the circle's own center,
// since a circle (unlike a teardrop) has no point to anchor from.
const pinIcon = (L: LeafletStatic, curator: FoodMapCurator, active: boolean) =>
  L.divIcon({
    className: `fm-pin-el${active ? " fm-pin-active" : ""}`,
    html: `<span class="fm-mark" aria-hidden="true" style="--fm-accent:${curator.accent}">${curator.initial}</span>`,
    iconSize: [PIN_HIT, PIN_HIT],
    iconAnchor: [PIN_HIT / 2, PIN_HIT / 2],
    // 6px clear of the mark, which is 24px across and 32px once chosen.
    popupAnchor: [0, active ? -22 : -18],
  });

export function FoodMapLeaflet({
  spots,
  activeSpotId,
  onSelectSpot,
  center,
  zoom,
  reduceMotion = false,
}: FoodMapLeafletProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<LeafletStatic | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const groupRef = useRef<LeafletLayerGroup | null>(null);
  const tileRef = useRef<LeafletLayer | null>(null);
  const markersRef = useRef<Map<string, LeafletMarker>>(new Map());
  // Tracks the last spot set we fit the viewport to, so re-styling the active
  // pin doesn't refit the bounds and fight the separate fly-to effect.
  const fittedKeyRef = useRef<string | null>(null);
  // Keep the latest click handler without re-running the map-init effect.
  const selectRef = useRef(onSelectSpot);
  useEffect(() => {
    selectRef.current = onSelectSpot;
  }, [onSelectSpot]);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  // Initialize the map once.
  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        // On a touch screen one finger scrolls the page rather than the map;
        // two fingers still pan and pinch it, as on the transit map.
        const touch = window.matchMedia("(pointer: coarse)").matches;
        const map = L.map(containerRef.current, { scrollWheelZoom: false, dragging: !touch }).setView(
          center,
          zoom
        );
        tileRef.current = L.tileLayer(BASEMAP_TILES.url, {
          attribution: BASEMAP_TILES.attribution,
          maxZoom: 19,
        }).addTo(map);
        groupRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    const markers = markersRef.current;
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      groupRef.current = null;
      tileRef.current = null;
      markers.clear();
    };
    // Only run on mount. Center/zoom/theme changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild markers whenever the set of spots (or active highlight) changes.
  const spotsKey = spots.map((s) => s.id).join(",");
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = groupRef.current;
    if (status !== "ready" || !L || !map || !group) return;

    group.clearLayers();
    markersRef.current.clear();

    spots.forEach((spot) => {
      const curator = getFoodMapCurator(spot.curators[0]);
      const isActive = spot.id === activeSpotId;
      // Pins stay out of the Tab order, since the list of stops holds every
      // place on the map and is the keyboard path to each one.
      const marker = L.marker(spot.coords, {
        icon: pinIcon(L, curator, isActive),
        title: `${spot.name} (${getPlaceCuratorNames(spot)})`,
        keyboard: false,
      }).addTo(group);
      marker.bindPopup(
        `<span class="fm-popup-title">${escapeHtml(spot.name)}</span><br/><span class="fm-popup-sub">${escapeHtml(
          getFoodMapCuisine(spot.cuisine).label
        )}</span>`
      );
      marker.on("click", () => selectRef.current(spot.id));
      markersRef.current.set(spot.id, marker);
    });

    // Only refit the viewport when the spot set actually changed. A pure
    // active-pin change re-styles markers but must not move the camera (that's
    // handled by the fly-to effect below).
    if (fittedKeyRef.current !== spotsKey) {
      fittedKeyRef.current = spotsKey;
      if (spots.length > 0) {
        map.fitBounds(
          spots.map((s) => s.coords),
          { padding: [48, 48], maxZoom: 14, animate: !reduceMotion }
        );
      } else {
        map.setView(center, zoom);
      }
    }
    // center/zoom are derived from the same filter change; intentionally omitted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotsKey, status, activeSpotId]);

  // Fly to + open the active spot when it changes (e.g. clicked in the list).
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map || !activeSpotId) return;
    const spot = spots.find((s) => s.id === activeSpotId);
    const marker = markersRef.current.get(activeSpotId);
    if (!spot) return;
    const target = Math.max(14, zoom);
    if (reduceMotion) {
      map.setView(spot.coords, target);
    } else {
      map.flyTo(spot.coords, target);
    }
    marker?.openPopup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpotId, status]);

  if (status === "error") {
    return (
      <div className="fm-map-fallback c97-panel">
        <MapPin size={24} aria-hidden="true" />
        <p
          className="c97-prose"
          style={{ maxInlineSize: "var(--c97-measure-body)", fontSize: "var(--c97-fs-small)" }}
        >
          The interactive map couldn&apos;t load right now. The full list of stops is
          still below.
        </p>
      </div>
    );
  }

  return (
    <>
      <p className="fm-touch-note">Use two fingers to move the map.</p>
      <div style={{ position: "relative" }}>
        <div
          ref={containerRef}
          className="fm-map c97-basemap"
          role="application"
          aria-label="Map of recommended food spots"
        />
        {status === "loading" && (
          <div className="fm-map-loading">Loading map…</div>
        )}
      </div>
    </>
  );
}
