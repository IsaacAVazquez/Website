import { geoDistance } from "d3";
import { toLocalDateKey } from "@/lib/date-formatters";
import type { DelayCause } from "./history";
import type { LoggedFlight } from "./log";
import type { Airport, Reference } from "./reference";

const EARTH_RADIUS_MILES = 3958.8;
export const EQUATOR_MILES = 24_901;
/** The DOT counts an arrival 15 or more minutes after schedule as late. */
export const LATE_MINUTES = 15;

export const greatCircleMiles = (a: Pick<Airport, "lat" | "lon">, b: Pick<Airport, "lat" | "lon">): number =>
  geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_RADIUS_MILES;

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

/** Milliseconds a zone is ahead of UTC at an instant. */
function zoneOffset(instant: number, zone: string): number {
  let format = zoneFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
    });
    zoneFormats.set(zone, format);
  }
  const part = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute) - Math.floor(instant / 60_000) * 60_000;
}

/** The instant a wall clock in a zone reads this. */
function toInstant(date: string, clock: string, zone: string, addDays = 0): number {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day + addDays, hour, minute);
  const guess = wall - zoneOffset(wall, zone);
  return wall - zoneOffset(guess, zone);
}

/**
 * Whether a flight's scheduled departure has passed, on the clock at its airport. One with no
 * time, or from an airport with no time zone on file, counts from the start of its day here.
 */
export function hasLeft(flight: Pick<LoggedFlight, "date" | "from" | "schedDep">, airports: Reference["airports"], now: number): boolean {
  const zone = airports.get(flight.from)?.tz;
  if (!flight.schedDep || !zone) return flight.date <= toLocalDateKey(new Date(now));
  // Working out a zone is slow over a long log, and none is a day off UTC, so only a flight this close needs its own.
  const utc = Date.parse(`${flight.date}T${flight.schedDep}Z`);
  return Math.abs(utc - now) > 86_400_000 ? utc < now : toInstant(flight.date, flight.schedDep, zone) <= now;
}

/**
 * Gate-to-gate minutes from two local clocks. A flight can land on the day
 * before it left (Tokyo to San Francisco) or two days after, so this takes the
 * shortest reading that a jet could fly.
 */
export function scheduledMinutes(flight: LoggedFlight, from: Airport, to: Airport): number | null {
  if (flight.schedMinutes !== null) return flight.schedMinutes;
  if (!flight.schedDep || !flight.schedArr || !from.tz || !to.tz) return null;
  const left = toInstant(flight.date, flight.schedDep, from.tz);
  const fastest = (greatCircleMiles(from, to) / 700) * 60;
  for (const days of [-1, 0, 1, 2]) {
    const minutes = (toInstant(flight.date, flight.schedArr, to.tz, days) - left) / 60_000;
    if (minutes > 0 && minutes >= fastest) return minutes;
  }
  return null;
}

export interface Measured {
  flight: LoggedFlight;
  miles: number | null;
  /** Gate to gate, actual where both delays are known. */
  minutes: number | null;
  /** The minutes are figured from distance because the flight has no times. */
  estimated: boolean;
}

/**
 * The airports it touched, in order. The DOT gives a diverted flight an arrival
 * delay only when it went on to its destination, which about nine in ten do.
 */
const stopsOf = ({ from, to, status, divertedTo, arrDelay }: LoggedFlight) =>
  status !== "diverted" || !divertedTo ? [from, to] : arrDelay === null ? [from, divertedTo] : [from, divertedTo, to];

export function measure(flight: LoggedFlight, airports: Reference["airports"]): Measured {
  const from = airports.get(flight.from);
  const to = airports.get(flight.to);
  if (!from || !to) return { flight, miles: null, minutes: flight.schedMinutes, estimated: false };
  const path = stopsOf(flight).flatMap((code) => airports.get(code) ?? []);
  const miles = path.slice(1).reduce((sum, stop, i) => sum + greatCircleMiles(path[i], stop), 0);
  const scheduled = scheduledMinutes(flight, from, to);
  if (scheduled === null) return { flight, miles, minutes: 40 + (miles / 480) * 60, estimated: true };
  const actual = scheduled + (flight.arrDelay ?? 0) - (flight.depDelay ?? 0);
  return { flight, miles, minutes: flight.arrDelay !== null && flight.depDelay !== null && actual > 0 ? actual : scheduled, estimated: false };
}

export interface Tally {
  key: string;
  label: string;
  count: number;
}

function tally(entries: Iterable<{ key: string; label: string }>): Tally[] {
  const byKey = new Map<string, Tally>();
  for (const { key, label } of entries) {
    const entry = byKey.get(key);
    if (entry) entry.count += 1;
    else byKey.set(key, { key, label, count: 1 });
  }
  return Array.from(byKey.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export interface LogStats {
  /** Flights that have left, meaning flown or diverted. */
  taken: Measured[];
  upcoming: LoggedFlight[];
  cancelled: LoggedFlight[];
  diverted: number;
  miles: number;
  minutes: number;
  /** How many of the hours are figured from distance. */
  estimatedCount: number;
  airports: Tally[];
  countries: Tally[];
  airlines: Tally[];
  aircraft: Tally[];
  /** Both directions count as one route. */
  routes: Tally[];
  /** Planes flown on more than once. */
  repeatTails: Tally[];
  /** YYYY-MM to flights taken. */
  months: Map<string, number>;
  years: string[];
  arrivals: {
    known: number;
    late: number;
    median: number | null;
    /** Minutes lost on the late flights only. */
    lateMinutes: number;
    delays: number[];
  };
  causes: { cause: DelayCause; count: number }[];
  worst: LoggedFlight | null;
  best: LoggedFlight | null;
  longest: Measured | null;
  shortest: Measured | null;
  oldestPlane: { flight: LoggedFlight; age: number } | null;
}

const countryName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

const extreme = <T,>(items: readonly T[], value: (item: T) => number, sign: 1 | -1): T | null =>
  items.reduce<T | null>((best, item) => (best === null || sign * (value(item) - value(best)) > 0 ? item : best), null);

export function computeStats(flights: readonly LoggedFlight[], reference: Reference, now: number): LogStats {
  const { airports, airlines } = reference;
  const past = flights.filter((flight) => hasLeft(flight, airports, now));
  const taken = past.filter((flight) => flight.status !== "cancelled").map((flight) => measure(flight, airports));
  const flown = taken.map((entry) => entry.flight);
  const place = (code: string) => airports.get(code)?.city || airports.get(code)?.name || code;
  const stops = flown.flatMap(stopsOf);

  const arrived = flown.filter((flight) => flight.arrDelay !== null && flight.status === "flown");
  const delays = arrived.map((flight) => flight.arrDelay as number).sort((a, b) => a - b);
  const late = arrived.filter((flight) => (flight.arrDelay as number) >= LATE_MINUTES);
  const causes = tally(late.filter((flight) => flight.cause).map((flight) => ({ key: flight.cause as string, label: flight.cause as string })));
  const ranged = taken.filter((entry) => entry.miles);
  const aged = flown
    .filter((flight) => flight.built)
    .map((flight) => ({ flight, age: Number(flight.date.slice(0, 4)) - (flight.built as number) }))
    .filter((entry) => entry.age >= 0);
  const months = new Map<string, number>();
  for (const flight of flown) months.set(flight.date.slice(0, 7), (months.get(flight.date.slice(0, 7)) ?? 0) + 1);

  return {
    taken,
    upcoming: flights.filter((flight) => !hasLeft(flight, airports, now)).sort((a, b) => a.date.localeCompare(b.date)),
    cancelled: past.filter((flight) => flight.status === "cancelled"),
    diverted: flown.filter((flight) => flight.status === "diverted").length,
    miles: taken.reduce((sum, entry) => sum + (entry.miles ?? 0), 0),
    minutes: taken.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0),
    estimatedCount: taken.filter((entry) => entry.estimated).length,
    airports: tally(stops.map((code) => ({ key: code, label: place(code) }))),
    countries: tally(stops.flatMap((code) => {
      const country = airports.get(code)?.country;
      return country ? [{ key: country, label: countryName(country) }] : [];
    })),
    airlines: tally(flown.filter((flight) => flight.carrier).map((flight) => ({ key: flight.carrier, label: airlines.get(flight.carrier)?.name ?? flight.carrier }))),
    aircraft: tally(flown.filter((flight) => flight.aircraft).map((flight) => ({ key: flight.aircraft as string, label: flight.aircraft as string }))),
    routes: tally(flown.map((flight) => {
      const pair = [flight.from, flight.to].sort();
      return { key: pair.join("-"), label: `${pair[0]} and ${pair[1]}` };
    })),
    repeatTails: tally(flown.filter((flight) => flight.tail).map((flight) => ({ key: flight.tail as string, label: `${flight.tail}${flight.aircraft ? `, ${flight.aircraft}` : ""}` }))).filter((entry) => entry.count > 1),
    months,
    years: Array.from(new Set(flown.map((flight) => flight.date.slice(0, 4)))).sort().reverse(),
    arrivals: {
      known: delays.length,
      late: late.length,
      median: delays.length ? delays[Math.ceil(delays.length / 2) - 1] : null,
      lateMinutes: late.reduce((sum, flight) => sum + (flight.arrDelay as number), 0),
      delays,
    },
    causes: causes.map(({ key, count }) => ({ cause: key as DelayCause, count })),
    worst: extreme(late, (flight) => flight.arrDelay as number, 1),
    best: extreme(arrived.filter((flight) => (flight.arrDelay as number) < 0), (flight) => flight.arrDelay as number, -1),
    longest: extreme(ranged, (entry) => entry.miles as number, 1),
    shortest: extreme(ranged, (entry) => entry.miles as number, -1),
    oldestPlane: extreme(aged, (entry) => entry.age, 1),
  };
}
