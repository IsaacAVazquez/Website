// Reads a flight history exported from Flighty, Flightradar24 (my.flightradar24.com),
// or this page, and writes this page's own export. The two outside layouts follow
// the importers in johanohly/AirTrail and timelinize, read on 2026-12-21.
import { csvParseRows } from "d3";
import { isLocalDateKey } from "@/lib/date-formatters";
import { escapeCsvValue, unguardCsvValue } from "@/lib/utils";
import { DELAY_CAUSES } from "./history";
import { makeFlight, type LoggedFlight } from "./log";
import { AIRCRAFT_NAMES, parseFlightCode, type Reference } from "./reference";

export interface ImportResult {
  format: "Flighty" | "Flightradar24" | "Flight Tracker";
  flights: LoggedFlight[];
  /** One line per row left out, with why. */
  skipped: string[];
}

type Row = Record<string, string>;
const COLUMNS = [
  "Date", "Flight", "From", "To", "Status", "Diverted to", "Scheduled departure", "Scheduled arrival", "Scheduled minutes",
  "Departure delay", "Arrival delay", "Delay cause", "Operator", "Tail number", "Aircraft", "Year built", "Seat", "Cabin", "Reason", "Notes", "Source",
] as const;

export function exportCsv(flights: readonly LoggedFlight[]): string {
  return [
    COLUMNS,
    ...flights.map((f) => [
      f.date, `${f.carrier}${f.number ?? ""}`, f.from, f.to, f.status, f.divertedTo, f.schedDep, f.schedArr, f.schedMinutes,
      f.depDelay, f.arrDelay, f.cause, f.operator, f.tail, f.aircraft, f.built, f.seat, f.cabin, f.reason, f.notes, f.source,
    ]),
  ].map((row) => row.map((value) => escapeCsvValue(value ?? "")).join(",")).join("\n");
}

const integer = (value: string | undefined) => (value && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null);
const clock = (value: string | undefined) => /(?:^|[T ])([01]\d|2[0-3]):([0-5]\d)/.exec(value ?? "")?.slice(1, 3).join(":") ?? null;
/** Both ends are local to the same airport, so the wall clocks subtract. */
function minutesBetween(scheduled: string, actual: string): number | null {
  const [a, b] = [scheduled, actual].map((value) => Date.parse(`${value.slice(0, 16).replace(" ", "T")}Z`));
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 60_000) : null;
}
const titled = (value: string) => value.toLowerCase().replace(/^./, (first) => first.toUpperCase());

function fromFlighty(row: Row, reference: Reference): LoggedFlight | string {
  // Older flights carry runway times and no gate times, so each end uses whichever pair it has.
  const pair = (gate: string, runway: string) => (row[`${gate}_scheduled`] ? gate : runway);
  const dep = pair("gate_departure", "take_off");
  const arr = pair("gate_arrival", "landing");
  const date = (row[`${dep}_scheduled`] || row.date || "").slice(0, 10);
  const airline = row.airline.toUpperCase();
  const code = parseFlightCode(`${airline}${row.flight}`, reference.airlines);
  return makeFlight({
    date, from: row.from, to: row.to,
    carrier: code?.carrier ?? (/^[A-Z0-9]{2}$/.test(airline) ? airline : ""),
    number: code?.number ?? integer(row.flight),
    status: row.canceled === "true" ? "cancelled" : row.diverted_to ? "diverted" : "flown",
    divertedTo: row.diverted_to || null,
    schedDep: clock(row[`${dep}_scheduled`]), schedArr: clock(row[`${arr}_scheduled`]),
    depDelay: minutesBetween(row[`${dep}_scheduled`] ?? "", row[`${dep}_actual`] ?? ""),
    // On a diverted flight this could be the landing at the other airport, so it stays blank for the DOT to fill.
    arrDelay: row.diverted_to ? null : minutesBetween(row[`${arr}_scheduled`] ?? "", row[`${arr}_actual`] ?? ""),
    tail: row.tail_number || null, aircraft: row.aircraft_type_name || null,
    seat: row.seat ?? "", cabin: titled(row.cabin_class ?? ""), reason: titled(row.flight_reason ?? ""), notes: row.notes ?? "",
    source: "import",
  });
}

const FR24_CABIN: Row = { 1: "Economy", 2: "Business", 3: "First", 4: "Premium economy", 5: "Private" };
const FR24_REASON: Row = { 1: "Leisure", 2: "Business", 3: "Crew", 4: "Other" };

function fromFlightradar(row: Row, reference: Reference): LoggedFlight | string {
  if (/^\d{4}(-\d{2})?$/.test(row.date)) return "has no full date";
  const airport = (value: string) => /\(([A-Z0-9]{3})\/[A-Z]{4}\)/i.exec(value)?.[1].toUpperCase() ?? value;
  const code = parseFlightCode(row.flight_number, reference.airlines);
  const type = /\(([A-Z0-9]{2,4})\)\s*$/.exec(row.aircraft)?.[1];
  const [hours, minutes] = (row.duration ?? "").split(":").map(Number);
  return makeFlight({
    date: row.date, from: airport(row.from), to: airport(row.to),
    carrier: code?.carrier ?? /\(([A-Z0-9]{2})\//.exec(row.airline)?.[1] ?? "",
    number: code?.number ?? null,
    schedDep: clock(row.dep_time), schedArr: clock(row.arr_time), schedMinutes: hours * 60 + minutes || null,
    tail: row.registration || null,
    aircraft: (type && AIRCRAFT_NAMES[type]) || row.aircraft?.replace(/\s*\([^)]*\)\s*$/, "") || null,
    seat: row.seat_number ?? "", cabin: FR24_CABIN[row.flight_class] ?? "", reason: FR24_REASON[row.flight_reason] ?? "", notes: row.note ?? "",
    source: "import",
  });
}

function fromOwn(row: Row, reference: Reference): LoggedFlight | string {
  // A log entry can carry only the airline or only the flight number. Both
  // contribute to its ID, so dropping either creates a duplicate on reimport.
  const flight = (row.flight ?? "").toUpperCase();
  const code = parseFlightCode(flight, reference.airlines);
  const numberOnly = /^[1-9]\d{0,3}$/.test(flight);
  const carrierOnly = /^[A-Z0-9]{2}$/.test(flight) && /[A-Z]/.test(flight);
  return makeFlight({
    date: row.date, from: row.from, to: row.to,
    carrier: code?.carrier ?? (carrierOnly ? flight : ""),
    number: code?.number ?? (numberOnly ? Number(flight) : null),
    status: row.status === "cancelled" || row.status === "diverted" ? row.status : "flown", divertedTo: row.diverted_to || null,
    schedDep: clock(row.scheduled_departure), schedArr: clock(row.scheduled_arrival), schedMinutes: integer(row.scheduled_minutes),
    depDelay: integer(row.departure_delay), arrDelay: integer(row.arrival_delay), cause: DELAY_CAUSES.find((cause) => cause === row.delay_cause) ?? null,
    operator: row.operator || null, tail: row.tail_number || null, aircraft: row.aircraft || null, built: integer(row.year_built),
    seat: row.seat ?? "", cabin: row.cabin ?? "", reason: row.reason ?? "", notes: row.notes ?? "",
    source: row.source === "dot" || row.source === "manual" ? row.source : "import",
  });
}

/** Null when the file is none of the three layouts. */
export function importCsv(input: string, reference: Reference): ImportResult | null {
  const key = (header: string) => header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  // Not csvParse, which writes its row reader with new Function, and the site's
  // Content-Security-Policy blocks that everywhere but the dev server.
  const [head = [], ...rows] = csvParseRows(input.replace(/^\uFEFF/, ""));
  const columns = head.map(key);
  const headers = new Set(columns);
  const has = (...names: string[]) => names.every((name) => headers.has(name));
  const [format, read] = has("scheduled_minutes", "from", "to", "date")
    ? (["Flight Tracker", fromOwn] as const)
    : has("from", "to", "airline", "flight", "take_off_scheduled")
      ? (["Flighty", fromFlighty] as const)
      : has("from", "to", "flight_number", "dep_time", "airline")
        ? (["Flightradar24", fromFlightradar] as const)
        : [null, null];
  if (!format) return null;
  // Only this page's export carries the apostrophes escapeCsvValue adds.
  const text = format === "Flight Tracker" ? unguardCsvValue : (cell: string) => cell;

  const flights: LoggedFlight[] = [];
  const skipped: string[] = [];
  rows.forEach((cells, i) => {
    const row: Row = Object.fromEntries(columns.map((column, at) => [column, text(cells[at] ?? "").trim()]));
    const flight = read(row, reference);
    const problem =
      typeof flight === "string" ? flight
        : !isLocalDateKey(flight.date) ? "has no date I can read"
          : [flight.from, flight.to].find((code) => !reference.airports.has(code)) !== undefined
            ? `names an airport I don't know (${[flight.from, flight.to].filter((code) => !reference.airports.has(code)).join(", ") || "blank"})`
            : null;
    if (problem) skipped.push(`Row ${i + 2} ${problem}.`);
    else flights.push(flight as LoggedFlight);
  });
  return { format, flights, skipped };
}
