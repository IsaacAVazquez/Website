"use client";

import { useMemo, type KeyboardEvent } from "react";
import { LEAGUE_ZONE_LABEL, formatPointsGap, leagueZone, pointsLadder, type LeagueZone } from "./ladderGeometry";
import "./points-ladder.css";

export interface PointsLadderClub {
  id: string;
  position: number;
  points: number;
  /** Short name for the mark's label, the club's tla when the snapshot has one, else its shortName. */
  label: string;
  /** Brand accent hex from the snapshot; some ship without the leading "#". Null/undefined falls back to the zone tone. */
  accentColor?: string | null;
}

interface PointsLadderProps {
  clubs: PointsLadderClub[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The ladder's accessible title, e.g. "Premier League points ladder". */
  title: string;
}

/**
 * The wide ladder for a tablet, where it sits under the table, and a narrow
 * one that sits beside the table on a wide screen and under it on a phone.
 * Each prints at the size it is drawn, so the type stays at 14px.
 */
const GEOMETRY = {
  wide: { W: 640, AXIS_X: 96, LABEL_X: 118 },
  narrow: { W: 300, AXIS_X: 22, LABEL_X: 44 },
} as const;
const ROW_HEIGHT = 34;
const AXIS_TOP = 44;
const AXIS_BOTTOM_PAD = 36;
const DOT_HIT_RADIUS = 10;

/** The league table page's zone colours, for a club with no livery in the snapshot. */
const ZONE_TONE: Record<LeagueZone, string> = {
  champions: "var(--pl-ucl, var(--c97-accent))",
  europa: "var(--pl-uel, var(--c97-positive))",
  conference: "var(--pl-uecl, var(--c97-positive))",
  midtable: "var(--c97-ink-2)",
  relegation: "var(--pl-drop, var(--c97-negative))",
};

function normalizeHex(hex: string | null | undefined): string | null {
  if (!hex) return null;
  return hex.startsWith("#") ? hex : `#${hex}`;
}

/** The competitions' own short names, for the narrow ladder. */
const ZONE_SHORT: Record<LeagueZone, string> = {
  champions: "UCL",
  europa: "UEL",
  conference: "UECL",
  midtable: "",
  relegation: "Drop",
};

function zoneLineLabel(afterPosition: number, clubCount: number, short: boolean): string {
  const zoneBelow = leagueZone(afterPosition + 1, clubCount);
  if (zoneBelow === "relegation") return short ? ZONE_SHORT.relegation : "Relegation line";
  const zone = leagueZone(afterPosition, clubCount);
  return short ? ZONE_SHORT[zone] : `${LEAGUE_ZONE_LABEL[zone]} line`;
}

/**
 * Firefox doesn't scroll to a focused SVG group, so the mark's label, which is
 * its first rectangle, asks for it. Nothing moves while the whole label shows
 * clear of the sticky toolbar, or on a press, where the page would slide out
 * from under the pointer.
 */
function scrollToFocusedMark(mark: SVGGElement) {
  const label = mark.querySelector("rect");
  if (!label || !mark.matches(":focus-visible")) return;
  const { left, top, bottom } = label.getBoundingClientRect();
  const shows = (y: number) => mark.contains(document.elementFromPoint?.(left + 1, y));
  if (!shows(top + 1) || !shows(bottom - 1)) label.scrollIntoView?.({ block: "nearest" });
}

/**
 * The page's signature, shared by Premier League Pulse and La Liga Pulse: a
 * vertical points axis with every club placed by its points total, so the
 * gaps to the title race, the European lines, and the drop read as real
 * distance. Each mark supports pointer and keyboard selection, and the
 * standings table beside it provides the same selection in a tabular view.
 */
export function PointsLadder({ clubs, selectedId, onSelect, title }: PointsLadderProps) {
  const plotHeight = Math.max(360, clubs.length * ROW_HEIGHT);
  const height = AXIS_TOP + plotHeight + AXIS_BOTTOM_PAD;
  const labelHeight = clubs.length > 0 ? ROW_HEIGHT / plotHeight : 0;

  const { marks, lines } = useMemo(
    () =>
      pointsLadder(
        clubs.map((club) => ({ id: club.id, position: club.position, points: club.points })),
        { labelHeight }
      ),
    [clubs, labelHeight]
  );

  if (marks.length === 0) {
    return <p className="c97-meta">The ladder fills in once the next standings snapshot publishes.</p>;
  }

  const byId = new Map(clubs.map((club) => [club.id, club]));
  const toY = (fraction: number) => AXIS_TOP + fraction * plotHeight;
  const strongest = marks[0];
  const weakest = marks[marks.length - 1];

  // A bunched table squeezes the labels closer than a row, so a label's click
  // target is only as tall as the tightest gap, and two targets never overlap.
  const labelYs = marks.map((mark) => toY(mark.labelY)).sort((a, b) => a - b);
  const hitHeight = labelYs.reduce(
    (min, y, i) => (i === 0 ? min : Math.min(min, y - labelYs[i - 1])),
    ROW_HEIGHT
  );

  const handleMarkKeyDown = (event: KeyboardEvent<SVGGElement>, clubId: string) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onSelect(clubId);
  };

  // Each ladder sits in its own slot, and the slot is what shows or hides.
  const renderLadder = (variant: "wide" | "narrow") => {
    const { W, AXIS_X, LABEL_X } = GEOMETRY[variant];
    return (
      <div className={`c97-points-ladder-slot c97-points-ladder-slot--${variant}`}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        data-variant={variant}
        role="group"
        aria-labelledby={`ladder-title-${variant}`}
        aria-describedby={`ladder-desc-${variant}`}
        className={`c97-points-ladder c97-points-ladder--${variant}`}
      >
          <title id={`ladder-title-${variant}`}>{title}</title>
          <desc id={`ladder-desc-${variant}`}>
            {`${marks.length} clubs placed by points, from ${strongest.points} at the top to ${weakest.points} at the bottom.`}
          </desc>

          <line
            x1={AXIS_X}
            x2={AXIS_X}
            y1={AXIS_TOP}
            y2={AXIS_TOP + plotHeight}
            stroke="var(--c97-rule)"
            strokeWidth={1.5}
          />

          {lines.map((line) => {
            const y = toY(line.y);
            const labelY = toY(line.labelY);
            return (
              <g key={line.afterPosition} pointerEvents="none">
                <line
                  x1={AXIS_X - 14}
                  x2={W - 8}
                  y1={y}
                  y2={y}
                  stroke="var(--c97-rule)"
                  strokeWidth={1}
                  strokeDasharray="2 4"
                />
                <text x={W - 8} y={labelY - 6} textAnchor="end" className="c97-ladder-line-label">
                  <tspan>{zoneLineLabel(line.afterPosition, clubs.length, variant === "narrow")} </tspan>
                  <tspan>{`· ${formatPointsGap(line.gap)}`}</tspan>
                </text>
              </g>
            );
          })}

          {marks.map((mark) => {
            const club = byId.get(mark.id);
            if (!club) return null;
            const trueY = toY(mark.y);
            const labelY = toY(mark.labelY);
            const isSelected = mark.id === selectedId;
            const tone = normalizeHex(club.accentColor) ?? ZONE_TONE[mark.zone];

            return (
              <g
                key={mark.id}
                className="c97-ladder-mark"
                role="button"
                tabIndex={0}
                aria-label={`${club.label} ${mark.points} ${mark.points === 1 ? "point" : "points"}, show details`}
                onClick={() => onSelect(mark.id)}
                onFocus={(event) => scrollToFocusedMark(event.currentTarget)}
                onKeyDown={(event) => handleMarkKeyDown(event, mark.id)}
                style={{ cursor: "pointer" }}
              >
                {/* The label's target stops short of the axis, so a click on a
                    dot lands on that dot's own target below. */}
                <rect
                  className="c97-ladder-focus-label"
                  data-ladder-hit="label"
                  data-club-id={mark.id}
                  x={LABEL_X - 6}
                  y={labelY - hitHeight / 2}
                  width={W - LABEL_X - 2}
                  height={hitHeight}
                  fill="transparent"
                  strokeWidth={2}
                />
                {/* Clubs level on points share a dot, so this picks one of
                    them and the label stays the exact path. */}
                <circle
                  data-ladder-hit="dot"
                  data-club-id={mark.id}
                  cx={AXIS_X}
                  cy={trueY}
                  r={DOT_HIT_RADIUS}
                  fill="transparent"
                />
                {Math.abs(labelY - trueY) > 2 ? (
                  <line
                    x1={AXIS_X}
                    x2={LABEL_X - 6}
                    y1={trueY}
                    y2={labelY}
                    stroke="var(--c97-rule)"
                    strokeWidth={1}
                    pointerEvents="none"
                  />
                ) : null}
                {/* The edge keeps a navy or black club colour visible on the dark plate. */}
                <circle
                  cx={AXIS_X}
                  cy={trueY}
                  r={isSelected ? 6.5 : 4.5}
                  fill={tone}
                  stroke="var(--c97-ink-2)"
                  strokeWidth={1}
                  pointerEvents="none"
                >
                  <title>{`${club.label} · ${mark.points} pts`}</title>
                </circle>
                {isSelected ? (
                  <circle
                    cx={AXIS_X}
                    cy={trueY}
                    r={9.5}
                    fill="none"
                    stroke="var(--c97-ink)"
                    strokeWidth={1.3}
                    pointerEvents="none"
                  />
                ) : null}
                <circle
                  className="c97-ladder-focus-ring"
                  cx={AXIS_X}
                  cy={trueY}
                  r={12.5}
                  fill="none"
                  strokeWidth={2}
                  pointerEvents="none"
                />
                <text x={LABEL_X} y={labelY + 5} className="c97-ladder-mark-label" pointerEvents="none">
                  <tspan className="c97-ladder-mark-name">{club.label}</tspan>
                  <tspan className="c97-ladder-mark-points" dx={8}>
                    {mark.points}
                  </tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="c97-points-ladder-frame">
      {renderLadder("wide")}
      {renderLadder("narrow")}
    </div>
  );
}
