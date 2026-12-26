"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LocateFixed } from "lucide-react";
import { DetailStatus } from "@/components/football/DetailStatus";
import { transitLineColor } from "@/lib/bayAreaTransitLineColors";
import { formatUpdatedAt } from "@/lib/date-formatters";
import type {
  TransitDeparture,
  TransitLine,
  TransitSectionStatus,
  TransitStation,
  TransitStationBoard,
} from "@/types/bayAreaTransit";
import { bundleTrack, lineKey, linePath, nearestStation, projectStations } from "./station-map";
import { TransitMap } from "./TransitMap";

interface TransitSignatureProps {
  directionFilter?: "" | "North" | "South";
  stations: TransitStation[];
  lines: TransitLine[];
  selectedStation: TransitStation | null;
  stationBoard: TransitStationBoard | null;
  isLoading: boolean;
  error: string | null;
  onSelect: (stationId: string) => void;
  onRetry: () => void;
  /** Whether the snapshot's departures are fresh, the last good copy, or missing. */
  departuresStatus?: TransitSectionStatus;
  /** Uppercase abbrs of stations with a station-scoped advisory. */
  advisoryStations?: Set<string>;
}

const W = 640;
const H = 460;
const PAD = 28;
const DOT_R = 5;
const SELECTED_R = 9;
const DRAWN_LINE_WEIGHT = 3;
const NO_ADVISORIES = new Set<string>();

/** Miles, since the Bay reads distance in miles. */
function formatMiles(km: number): string {
  const miles = km * 0.621371;
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
}

function formatMinutes(minutes: number | null): string {
  if (minutes === null) return "Leaving";
  if (minutes <= 0) return "Now";
  return `${minutes} min`;
}

/** BART's feed sends "RED"; the board prints "Red". */
function lineName(colorName: string): string {
  const trimmed = colorName.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

/** "Dublin/Pleasanton" with a place to break after its slash, which no browser breaks at by itself. */
function destinationName(destination: string): ReactNode {
  return destination.split("/").map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? <>/<wbr /></> : null}
      {part}
    </Fragment>
  ));
}

/** "8 cars", or "1 car" for the single-car eBART trains, or nothing when BART sent no length. */
function carCount(departure: TransitDeparture): string | null {
  if (!(departure.length > 0)) return null;
  return `${departure.length} ${departure.length === 1 ? "car" : "cars"}`;
}

/** Line, platform, and cars, leaving out whatever BART didn't send. */
function departureParts(departure: TransitDeparture): string[] {
  return [
    `${lineName(departure.colorName)} line`,
    departure.platform ? `Platform ${departure.platform}` : null,
    carCount(departure),
  ].filter((part): part is string => Boolean(part));
}

/** "Red line · Platform 2 · 8 cars". */
function departureDetail(departure: TransitDeparture): string {
  return departureParts(departure).join(" · ");
}

/**
 * The whole row as one sentence, so a screen reader hears more than "Daly City
 * Leaving". It reads the row's words in the row's order, so a rider who says
 * what they see reaches the button.
 */
function departureLabel(departure: TransitDeparture): string {
  const late =
    departure.delaySeconds >= 60 ? [`${Math.round(departure.delaySeconds / 60)} min late`] : [];
  return `${[
    departure.destination,
    formatMinutes(departure.minutes),
    ...departureParts(departure),
    ...late,
  ].join(", ")}. Show this line on the map.`;
}

/**
 * The trains still ahead at `now`, with their minutes counted from `now`.
 * BART counts minutes from the moment it answered, so a board that has been
 * held for a while overstates every wait by its own age.
 *
 * The age is the viewer's clock against the board's own `generatedAt`, for
 * every board, the one the page was served with and the ones fetched after.
 * The page and the station route are both CDN-cached, so a stamp the server
 * adds when it renders cannot say how long the copy then sat in the cache,
 * and the data's own stamp is the only one that can.
 *
 * ponytail: trusts the viewer's clock against the server's. A viewer clock
 * that runs fast drops trains early, and one that runs slow leaves the board
 * as it was read. If skew turns up, the repair is the Age header on a client
 * fetch, not a stamp written at render time.
 */
export function upcomingDepartures(
  board: TransitStationBoard,
  now: number
): TransitDeparture[] {
  const elapsed = Math.floor((now - Date.parse(board.generatedAt)) / 60_000);
  // Written this way round so an unreadable generatedAt, which gives NaN, and
  // a clock that runs behind the server both leave the board as it was read.
  if (!(elapsed >= 1)) return board.departures;
  return board.departures
    .filter((departure) => (departure.minutes ?? 0) >= elapsed)
    .map((departure) => ({
      ...departure,
      minutes: (departure.minutes ?? 0) - elapsed,
    }));
}

/** A readable swatch border that still shows bright BART colors on light paper. */
function swatchStyle(hexColor: string): CSSProperties {
  return {
    background: hexColor,
    border: "1px solid color-mix(in srgb, var(--c97-ink) 16%, transparent)",
  };
}

/**
 * Station search and the full station list, printed on the board itself so a
 * pick changes the departures right under it. The list closes on a pick, which
 * is what keeps the board in view on a phone.
 */
function StationFinder({
  stations,
  lines,
  selectedStationId,
  onSelect,
}: {
  stations: TransitStation[];
  lines: TransitLine[];
  selectedStationId: string | null;
  onSelect: (stationId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const hexByColor = useMemo(
    () => new Map(lines.map((line) => [line.colorName.trim().toLowerCase(), line.hexColor])),
    [lines]
  );
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? stations.filter(
        (station) =>
          station.name.toLowerCase().includes(needle) ||
          (station.city ?? "").toLowerCase().includes(needle) ||
          station.abbr.toLowerCase() === needle
      )
    : showAll
    ? stations
    : [];

  function pick(stationId: string, byKeyboard: boolean) {
    const opener = needle ? inputRef.current : toggleRef.current;
    onSelect(stationId);
    setQuery("");
    setShowAll(false);
    // The opener sits above the list, so bringing it back into view also brings
    // the board under it into view. A tap only scrolls, since focusing the
    // field would reopen the phone keyboard over the board, and it scrolls the
    // finder to the top of the screen because a field that is already in view
    // low on the screen leaves the board under the fold.
    if (byKeyboard || opener !== inputRef.current) opener?.focus();
    else opener?.closest(".c97-transit-finder")?.scrollIntoView?.({ block: "start" });
  }

  return (
    <div className="c97-transit-finder">
      <label className="bt-kicker" htmlFor="transit-station-search">
        Find a station
      </label>
      <input
        ref={inputRef}
        id="transit-station-search"
        type="search"
        className="bt-field"
        autoComplete="off"
        placeholder="Station or city"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {needle ? null : (
        <button
          ref={toggleRef}
          type="button"
          className="bt-text-button"
          aria-expanded={showAll}
          onClick={() => setShowAll((open) => !open)}
        >
          {showAll ? "Hide the station list" : `Show all ${stations.length} stations`}
        </button>
      )}
      {visible.length > 0 ? (
        <ul className="c97-transit-station-list">
          {visible.map((station) => (
            <li key={station.id}>
              <button
                type="button"
                // A click that came from the keyboard carries no click count.
                onClick={(event) => pick(station.id, event.detail === 0)}
                aria-current={station.id === selectedStationId ? "true" : undefined}
                className="c97-transit-station-row"
              >
                <span className="min-w-0">
                  <span className="block truncate bt-strong">
                    {station.name}
                  </span>
                  <span className="block bt-muted bt-small">
                    {station.city || "Bay Area"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center" style={{ gap: "var(--c97-sp-0)" }}>
                  {station.lines.map((colorName) => (
                    <span
                      key={`${station.id}-${colorName}`}
                      className="c97-transit-swatch"
                      style={swatchStyle(
                        hexByColor.get(colorName.trim().toLowerCase()) ?? "var(--c97-ink-2)"
                      )}
                      title={`${colorName} line`}
                      role="img"
                      aria-label={`${colorName} line`}
                    />
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="bt-muted bt-small" role="status">
        {needle && visible.length === 0 ? "No station matches that search." : ""}
      </p>
    </div>
  );
}

function PlatformBoard({
  directionFilter = "",
  station,
  board,
  isLoading,
  error,
  onRetry,
  departuresStatus,
  finder,
  pinnedLine,
  onHoverLine,
  onPinLine,
}: {
  directionFilter?: "" | "North" | "South";
  station: TransitStation | null;
  board: TransitStationBoard | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  departuresStatus: TransitSectionStatus;
  finder: ReactNode;
  pinnedLine: string | null;
  onHoverLine: (line: string | null) => void;
  onPinLine: (line: string) => void;
}) {
  // Null on the server and on the first client render, so both print the board
  // as it was read and hydration matches. The viewer's clock takes over after.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The viewer's clock can only be read after mount without breaking hydration
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const departures =
    board && now !== null ? upcomingDepartures(board, now) : board?.departures ?? [];
  // A board whose trains have all left is out of date, which is not the same as
  // one BART sent with nothing on it.
  const isOutOfDate = departures.length === 0 && (board?.departures.length ?? 0) > 0;
  const bound = directionFilter ? `${directionFilter.toLowerCase()}bound ` : "";

  return (
    <div className="c97-transit-board">
      {finder}
      {/* The display over the platform, dark in both themes. It can take focus
          by script, for when Try again has worked and its button is gone. */}
      <div className="c97-transit-board-inner" tabIndex={-1}>
        <p className="bt-board-kicker">Next trains</p>
        {!station ? (
          <p className="bt-board-note">
            No station is available in the current snapshot.
          </p>
        ) : (
          <>
            <h2 className="bt-board-station">{station.name}</h2>
            {board?.generatedAt ? (
              <p className="bt-board-note">
                Read from BART {formatUpdatedAt(board.generatedAt)}
              </p>
            ) : null}
            {/* On the page before its text, so a feed that goes stale is read out. */}
            <p
              className={departuresStatus === "fresh" ? undefined : "c97-transit-board-status"}
              role="status"
            >
              {departuresStatus === "fresh"
                ? null
                : departuresStatus === "stale-fallback"
                  ? "BART did not answer, so these times come from the last good snapshot and may be out of date."
                  : "Departures are unavailable from BART right now."}
            </p>

            <DetailStatus
              isLoading={isLoading}
              loadingText="Loading departures…"
              error={error}
              onRetry={onRetry}
              className={error ? "bt-board-error" : "bt-board-note"}
            />

            {departures.length > 0 ? (
              <ul className="c97-transit-departures">
                {departures.slice(0, 8).map((departure, index) => (
                  <li key={`${departure.destinationAbbr}-${departure.platform}-${index}`}>
                    {/* A row shows its line on the map: hover or focus to
                        preview it, press to keep it there. */}
                    <button
                      type="button"
                      className="c97-transit-departure-row"
                      aria-label={departureLabel(departure)}
                      aria-pressed={pinnedLine === lineKey(departure.colorName)}
                      onClick={() => onPinLine(lineKey(departure.colorName))}
                      onMouseEnter={() => onHoverLine(lineKey(departure.colorName))}
                      onMouseLeave={() => onHoverLine(null)}
                      onFocus={() => onHoverLine(lineKey(departure.colorName))}
                      onBlur={() => onHoverLine(null)}
                    >
                      <span
                        className="c97-transit-departure-bar"
                        style={{ background: transitLineColor(departure.colorName, departure.hexColor) }}
                        aria-hidden="true"
                      />
                      <span className="c97-transit-departure-dest">
                        {destinationName(departure.destination)}
                      </span>
                      <span className="c97-transit-departure-min">
                        {formatMinutes(departure.minutes)}
                      </span>
                      <span className="c97-transit-departure-detail">
                        {departureDetail(departure)}
                      </span>
                      {departure.delaySeconds >= 60 ? (
                        <span className="c97-transit-departure-late">
                          {Math.round(departure.delaySeconds / 60)} min late
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : board && !isLoading && !error ? (
              <p className="bt-board-note">
                {isOutOfDate
                  ? `Every ${bound}train on this board has already left. The page asks BART again every minute.`
                  : directionFilter
                  ? `No upcoming ${bound}trains in this feed for ${station.name}.`
                  : departuresStatus === "fresh"
                  ? `No trains are scheduled at ${station.name} right now.`
                  : `No upcoming departures in this snapshot for ${station.name}.`}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The page's signature. A street map of the network with every line drawn
 * through its stations in BART's order, beside a platform board for the
 * selected station, set large like the display over the platform. The drawn
 * map under the street map is the server render, the print copy, and the
 * fallback when Leaflet can't load. Stations respond to a pointer; the line
 * buttons and the station search on the board are the keyboard path.
 */
export function TransitSignature({
  directionFilter = "",
  stations,
  lines: feedLines,
  selectedStation,
  stationBoard,
  isLoading,
  error,
  onSelect,
  onRetry,
  departuresStatus = "fresh",
  advisoryStations = NO_ADVISORIES,
}: TransitSignatureProps) {
  const points = useMemo(
    () => projectStations(stations, W, H, PAD),
    [stations]
  );
  // The key, the station list, and both maps take the line colours from here.
  const lines = useMemo(
    () =>
      feedLines.map((line) => ({
        ...line,
        hexColor: transitLineColor(line.colorName, line.hexColor),
      })),
    [feedLines]
  );
  const byAbbr = useMemo(() => new Map(stations.map((s) => [s.abbr, s])), [stations]);
  const pointByAbbr = useMemo(() => new Map(points.map((p) => [p.abbr, p])), [points]);

  const [pinnedLine, setPinnedLine] = useState<string | null>(null);
  const [hoverLine, setHoverLine] = useState<string | null>(null);
  const highlightedLine = hoverLine ?? pinnedLine;
  const isDimmed = (key: string) => highlightedLine !== null && key !== highlightedLine;
  const track = useMemo(
    () =>
      bundleTrack(
        lines.map((line) => ({
          key: lineKey(line.colorName),
          hex: line.hexColor,
          path: linePath(line, pointByAbbr),
        })),
        DRAWN_LINE_WEIGHT
      ),
    [lines, pointByAbbr]
  );
  const togglePin = (key: string) =>
    setPinnedLine((current) => (current === key ? null : key));
  // Only the line buttons reframe the map. A board row highlights its line
  // and leaves the view on the station the rider is looking at.
  const [framedLine, setFramedLine] = useState<string | null>(null);

  // Below 1050px the board sits above the map, so a pick on the map would
  // change a board that is off screen. Bring the board back into view then.
  const rootRef = useRef<HTMLDivElement>(null);
  function pickFromMap(stationId: string) {
    onSelect(stationId);
    const board = rootRef.current?.querySelector(".c97-transit-board-inner");
    if (board && board.getBoundingClientRect().top < 0) board.scrollIntoView?.({ block: "start" });
  }

  const [locateNote, setLocateNote] = useState<string | null>(null);
  function handleLocate() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocateNote("This browser can't share a location, so pick a station on the map or search for one on the board.");
      return;
    }
    setLocateNote("Finding the closest station…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const hit = nearestStation(stations, position.coords.latitude, position.coords.longitude);
        if (!hit) {
          setLocateNote(null);
          return;
        }
        onSelect(hit.station.id);
        setLocateNote(`${hit.station.name} is the closest station, about ${formatMiles(hit.km)} away.`);
      },
      () =>
        setLocateNote("Location is turned off, so pick a station on the map or search for one on the board."),
      { timeout: 10_000, maximumAge: 60_000 }
    );
  }

  return (
    <div ref={rootRef} className="c97-transit-signature">
      <div className="c97-transit-map">
        <div className="c97-transit-map-head">
          <div className="c97-transit-line-toggles" role="group" aria-label="Show a line on the map">
            {lines.map((line) => {
              const key = lineKey(line.colorName);
              return (
                <button
                  key={line.id}
                  type="button"
                  className="bt-line"
                  // "Blue" means little outside the Bay, so the name carries the route.
                  aria-label={line.name ? `${line.colorName} line, ${line.name}` : undefined}
                  title={line.name || undefined}
                  aria-pressed={pinnedLine === key}
                  onClick={() => {
                    togglePin(key);
                    setFramedLine(pinnedLine === key ? null : key);
                  }}
                  onMouseEnter={() => setHoverLine(key)}
                  onMouseLeave={() => setHoverLine(null)}
                  onFocus={() => setHoverLine(key)}
                  onBlur={() => setHoverLine(null)}
                >
                  <span
                    className="c97-transit-swatch"
                    style={swatchStyle(line.hexColor)}
                    aria-hidden="true"
                  />
                  {lineName(line.colorName)}
                </button>
              );
            })}
          </div>
          <button type="button" className="bt-line c97-transit-locate" onClick={handleLocate}>
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            Nearest station
          </button>
        </div>
        <p className="bt-muted bt-small c97-transit-locate-note" role="status">
          {locateNote}
        </p>

        <p className="bt-muted bt-small c97-transit-touch-note">Use two fingers to move the map.</p>
        <div className="c97-transit-map-frame">
          {points.length === 0 ? (
            <p className="bt-muted">No stations in the current snapshot.</p>
          ) : (
            <svg
              className="c97-transit-drawn-map"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-labelledby="transit-map-title"
            >
              <title id="transit-map-title">
                {`The BART network, ${points.length} stations, ${
                  selectedStation ? `with ${selectedStation.name} selected` : "none selected"
                }`}
              </title>
              {track.map((segment) => (
                <line
                  key={`casing-${segment.members.join("-")}-${segment.ends[0].x}-${segment.ends[0].y}`}
                  className="c97-transit-casing"
                  x1={segment.ends[0].x}
                  y1={segment.ends[0].y}
                  x2={segment.ends[1].x}
                  y2={segment.ends[1].y}
                  strokeWidth={segment.members.length * DRAWN_LINE_WEIGHT + 2}
                  strokeLinecap="round"
                  opacity={segment.members.every(isDimmed) ? 0.2 : 1}
                  aria-hidden="true"
                />
              ))}
              {track.flatMap((segment) =>
                segment.strokes.map((stroke) => (
                  <line
                    key={`${stroke.key}-${stroke.ends[0].x}-${stroke.ends[0].y}`}
                    x1={stroke.ends[0].x}
                    y1={stroke.ends[0].y}
                    x2={stroke.ends[1].x}
                    y2={stroke.ends[1].y}
                    stroke={stroke.hex}
                    strokeWidth={DRAWN_LINE_WEIGHT}
                    strokeLinecap="round"
                    opacity={isDimmed(stroke.key) ? 0.2 : 1}
                    aria-hidden="true"
                  />
                ))
              )}
              {points.map((point) => {
                const station = byAbbr.get(point.abbr);
                const isSelected = station?.id === selectedStation?.id;
                const r = isSelected ? SELECTED_R : DOT_R;
                return (
                  // Pointer only. The station search on the board is the keyboard path, and
                  // role="img" makes these marks presentational anyway.
                  <g
                    key={point.abbr}
                    style={{ cursor: "pointer" }}
                    onClick={() => station && pickFromMap(station.id)}
                  >
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={r}
                      className="c97-transit-drawn-stop"
                      strokeWidth={isSelected ? 3 : 1.5}
                    />
                    {isSelected ? (
                      <text
                        x={point.x}
                        y={point.y - r - 10}
                        textAnchor="middle"
                        className="c97-transit-station-label"
                      >
                        {station?.name ?? point.abbr}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          )}
          <TransitMap
            stations={stations}
            lines={lines}
            selectedStationId={selectedStation?.id ?? null}
            advisoryStations={advisoryStations}
            highlightedLine={highlightedLine}
            framedLine={framedLine}
            onSelect={pickFromMap}
          />
        </div>
      </div>

      <PlatformBoard
        directionFilter={directionFilter}
        departuresStatus={departuresStatus}
        station={selectedStation}
        board={stationBoard}
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        finder={
          <StationFinder
            stations={stations}
            lines={lines}
            selectedStationId={selectedStation?.id ?? null}
            onSelect={onSelect}
          />
        }
        pinnedLine={pinnedLine}
        onHoverLine={setHoverLine}
        onPinLine={togglePin}
      />
    </div>
  );
}
