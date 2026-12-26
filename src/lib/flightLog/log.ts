// The visitor's own flights. They live in localStorage under FLIGHT_LOG_KEY and
// never leave the browser.
import { isLocalDateKey } from "@/lib/date-formatters";
import { isRecord } from "@/lib/utils";
import { DELAY_CAUSES, type DelayCause, type FlightRecord, type FlightStatus } from "./history";
import type { Aircraft } from "./reference";

export const FLIGHT_LOG_KEY = "flight_log_v1";

export interface LoggedFlight {
  id: string;
  /** Local departure date, YYYY-MM-DD. */
  date: string;
  /** Two-character airline code, or "" when the import did not carry one. */
  carrier: string;
  number: number | null;
  from: string;
  to: string;
  status: FlightStatus;
  divertedTo: string | null;
  schedDep: string | null;
  schedArr: string | null;
  schedMinutes: number | null;
  depDelay: number | null;
  arrDelay: number | null;
  cause: DelayCause | null;
  operator: string | null;
  tail: string | null;
  aircraft: string | null;
  built: number | null;
  seat: string;
  cabin: string;
  reason: string;
  notes: string;
  /** Where the times came from. */
  source: "dot" | "import" | "manual";
}

export const flightId = (f: Pick<LoggedFlight, "date" | "carrier" | "number" | "from" | "to">) =>
  `${f.date}_${f.carrier}${f.number ?? ""}_${f.from}_${f.to}`;

export const flightCode = (f: Pick<LoggedFlight, "carrier" | "number">) =>
  f.carrier || f.number ? `${f.carrier} ${f.number ?? ""}`.trim() : "Flight";

const BLANK: Omit<LoggedFlight, "id" | "date" | "from" | "to"> = {
  carrier: "", number: null, status: "flown", divertedTo: null, schedDep: null, schedArr: null,
  schedMinutes: null, depDelay: null, arrDelay: null, cause: null, operator: null, tail: null,
  aircraft: null, built: null, seat: "", cabin: "", reason: "", notes: "", source: "manual",
};

export function makeFlight(
  fields: Pick<LoggedFlight, "date" | "from" | "to"> & Partial<Omit<LoggedFlight, "id">>,
): LoggedFlight {
  const flight = { ...BLANK, ...fields };
  return { ...flight, id: flightId(flight) };
}

export function fromRecord(record: FlightRecord, aircraft: Aircraft | null): LoggedFlight {
  return makeFlight({
    date: record.date, carrier: record.carrier, number: record.number, from: record.from, to: record.to,
    status: record.status, divertedTo: record.divertedTo, schedDep: record.schedDep, schedArr: record.schedArr,
    schedMinutes: record.schedMinutes, depDelay: record.depDelay, arrDelay: record.arrDelay, cause: record.cause,
    operator: record.operator, tail: record.tail, aircraft: aircraft?.name ?? null, built: aircraft?.built ?? null,
    source: "dot",
  });
}

/** Not trimmed, since the notes field reads its own save back on every key and a trailing space has to survive. */
const text = (value: unknown, limit: number) => (typeof value === "string" ? value.slice(0, limit) : "");
const orNull = (value: unknown, limit: number) => text(value, limit) || null;
const whole = (value: unknown, low: number, high: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= low && value <= high ? Math.round(value) : null;
const time = (value: unknown) => (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null);
const airportCode = (value: unknown) => (typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : null);

function decodeFlight(value: unknown): LoggedFlight | null {
  if (!isRecord(value)) return null;
  const from = airportCode(value.from);
  const to = airportCode(value.to);
  if (!from || !to || !isLocalDateKey(value.date)) return null;
  return makeFlight({
    date: value.date, from, to,
    carrier: typeof value.carrier === "string" && /^[A-Z0-9]{2}$/.test(value.carrier) ? value.carrier : "",
    number: whole(value.number, 1, 9999),
    status: value.status === "cancelled" || value.status === "diverted" ? value.status : "flown",
    divertedTo: airportCode(value.divertedTo),
    schedDep: time(value.schedDep), schedArr: time(value.schedArr), schedMinutes: whole(value.schedMinutes, 1, 1440),
    depDelay: whole(value.depDelay, -1440, 4320), arrDelay: whole(value.arrDelay, -1440, 4320),
    cause: DELAY_CAUSES.find((cause) => cause === value.cause) ?? null,
    operator: orNull(value.operator, 40), tail: orNull(value.tail, 12), aircraft: orNull(value.aircraft, 80),
    built: whole(value.built, 1930, 2100),
    seat: text(value.seat, 12), cabin: text(value.cabin, 40), reason: text(value.reason, 40), notes: text(value.notes, 2000),
    source: value.source === "dot" || value.source === "import" ? value.source : "manual",
  });
}

const newestFirst = (a: LoggedFlight, b: LoggedFlight) =>
  b.date.localeCompare(a.date) || (b.schedDep ?? "").localeCompare(a.schedDep ?? "") || a.id.localeCompare(b.id);

/** Every valid flight in a saved log, newest first. A row that fails validation is left out. */
export function decodeLog(raw: string): LoggedFlight[] {
  if (!raw) return [];
  try {
    const saved: unknown = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    const byId = new Map<string, LoggedFlight>();
    for (const entry of saved) {
      const flight = decodeFlight(entry);
      if (flight) byId.set(flight.id, flight);
    }
    return Array.from(byId.values()).sort(newestFirst);
  } catch {
    return [];
  }
}

/** What the log already says wins, and an incoming flight only fills what is blank. */
function fillBlanks(saved: LoggedFlight, incoming: LoggedFlight): LoggedFlight {
  const merged = { ...saved } as Record<string, unknown>;
  for (const [key, value] of Object.entries(incoming)) {
    if ((merged[key] === null || merged[key] === "") && value !== null && value !== "") merged[key] = value;
  }
  // The status has no blank, so a cancellation in the DOT record has to win over an import's default.
  if (incoming.source === "dot") {
    merged.status = incoming.status;
    merged.source = "dot";
  }
  return merged as unknown as LoggedFlight;
}

export function mergeFlights(saved: readonly LoggedFlight[], incoming: readonly LoggedFlight[]) {
  const byId = new Map(saved.map((flight) => [flight.id, flight]));
  let added = 0;
  for (const flight of incoming) {
    const existing = byId.get(flight.id);
    if (!existing) added += 1;
    byId.set(flight.id, existing ? fillBlanks(existing, flight) : flight);
  }
  return { flights: Array.from(byId.values()).sort(newestFirst), added };
}

export function duration(minutes: number): string {
  const total = Math.round(Math.abs(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours.toLocaleString("en-US")} h ${rest} min` : `${hours.toLocaleString("en-US")} h`;
}

export function describeDelay(minutes: number | null): string {
  if (minutes === null) return "No arrival time";
  if (minutes === 0) return "On time";
  return `${duration(minutes)} ${minutes > 0 ? "late" : "early"}`;
}

/** What the slowest tenth were like, from the delay that nine arrivals in ten came in at or under. */
export function describeSlowest(p90: number): string {
  if (p90 > 0) return `one in ten was more than ${describeDelay(p90).toLowerCase()}`;
  return `nine in ten were ${p90 < 0 ? `at least ${describeDelay(p90).toLowerCase()}` : "on time or early"}`;
}
