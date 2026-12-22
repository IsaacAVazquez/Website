// The lookup tables behind the flight log, and the browser reads for them and
// for the packed DOT records. Each file is fetched once per visit.
import manifest from "@/data/flightHistorySnapshot.json";
import {
  HISTORY_ROOT, monthShardPath, summaryShardPath, unpackMonth, unpackSummary,
  type FlightRecord, type FlightSummary, type PackedMonth, type PackedSummaryRow,
} from "./history";
import { fromRecord, type LoggedFlight } from "./log";

/** What the packed records hold. Each airline lists the thousands its flight numbers fall in. */
export const COVERAGE: { coveredThrough: string; months: string[]; flights: number; carriers: Record<string, number[]> } = manifest;

const hasRecords = ({ carrier, number }: FlightCode) => Boolean(COVERAGE.carriers[carrier]?.includes(Math.floor(number / 1000)));

export interface Airport {
  code: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  tz: string | null;
  icao: string;
}

export interface Reference {
  airports: Map<string, Airport>;
  /** IATA code to name and ICAO code. */
  airlines: Map<string, { name: string; icao: string }>;
}

/** ICAO type designators for the airliners in the DOT records and the common long-haul types. */
export const AIRCRAFT_NAMES: Record<string, string> = {
  A19N: "Airbus A319neo", A20N: "Airbus A320neo", A21N: "Airbus A321neo", A306: "Airbus A300-600",
  A319: "Airbus A319", A320: "Airbus A320", A321: "Airbus A321", A332: "Airbus A330-200",
  A333: "Airbus A330-300", A339: "Airbus A330-900", A343: "Airbus A340-300", A346: "Airbus A340-600",
  A359: "Airbus A350-900", A35K: "Airbus A350-1000", A388: "Airbus A380-800",
  AT72: "ATR 72", AT76: "ATR 72-600", B37M: "Boeing 737 MAX 7", B38M: "Boeing 737 MAX 8",
  B39M: "Boeing 737 MAX 9", B712: "Boeing 717-200", B733: "Boeing 737-300", B737: "Boeing 737-700",
  B738: "Boeing 737-800", B739: "Boeing 737-900", B744: "Boeing 747-400", B748: "Boeing 747-8",
  B752: "Boeing 757-200", B753: "Boeing 757-300", B763: "Boeing 767-300", B764: "Boeing 767-400",
  B772: "Boeing 777-200", B773: "Boeing 777-300", B77L: "Boeing 777-200LR", B77W: "Boeing 777-300ER",
  B788: "Boeing 787-8", B789: "Boeing 787-9", B78X: "Boeing 787-10", BCS1: "Airbus A220-100",
  BCS3: "Airbus A220-300", CRJ2: "Bombardier CRJ200", CRJ7: "Bombardier CRJ700", CRJ9: "Bombardier CRJ900",
  CRJX: "Bombardier CRJ1000", DH8D: "De Havilland Dash 8-400", E135: "Embraer ERJ-135",
  E145: "Embraer ERJ-145", E170: "Embraer 170", E190: "Embraer 190", E195: "Embraer 195",
  E290: "Embraer 190-E2", E295: "Embraer 195-E2", E45X: "Embraer ERJ-145XR", E75L: "Embraer 175",
  E75S: "Embraer 175", MD88: "McDonnell Douglas MD-88", MD90: "McDonnell Douglas MD-90",
};

const cache = new Map<string, Promise<unknown>>();

/** A gzipped JSON file under /data/flights, or null when there is none. */
export function readTable<T>(relative: string): Promise<T | null> {
  let pending = cache.get(relative) as Promise<T | null> | undefined;
  if (!pending) {
    pending = fetch(`${HISTORY_ROOT}/${relative}`).then(async (response) => {
      if (response.status === 404) return null;
      if (!response.ok || !response.body) throw new Error(`${relative} answered ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      // A server that labels the file `Content-Encoding: gzip` has the browser unzip it already.
      if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes)) as T;
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json() as Promise<T>;
    });
    // A dropped connection should not stick for the rest of the visit.
    pending.catch(() => cache.delete(relative));
    cache.set(relative, pending);
  }
  return pending;
}

export async function loadReference(): Promise<Reference> {
  const [airports, airlines] = await Promise.all([
    readTable<Record<string, [string, string, string, number, number, string | null, string]>>("airports.json.gz"),
    readTable<Record<string, [string, string]>>("airlines.json.gz"),
  ]);
  if (!airports || !airlines) throw new Error("The airport and airline tables are missing");
  return {
    airports: new Map(Object.entries(airports).map(([code, [name, city, country, lat, lon, tz, icao]]) => [code, { code, name, city, country, lat, lon, tz, icao }])),
    airlines: new Map(Object.entries(airlines).map(([iata, [name, icao]]) => [iata, { name, icao }])),
  };
}

export interface FlightCode {
  carrier: string;
  number: number;
}

/** Reads "UA 1741", "ua1741", or "UAL1741". The carrier comes back as its two-character code. */
export function parseFlightCode(text: string, airlines: Reference["airlines"]): FlightCode | null {
  const match = /^(?=.{0,2}[A-Z])([A-Z0-9]{2}|[A-Z]{3})0*([1-9]\d{0,3})$/.exec(text.toUpperCase().replace(/[\s-]/g, ""));
  if (!match) return null;
  if (match[1].length === 2) return { carrier: match[1], number: Number(match[2]) };
  for (const [iata, airline] of airlines) if (airline.icao === match[1]) return { carrier: iata, number: Number(match[2]) };
  return null;
}

/** Everything the DOT recorded for one flight number in one month. */
export async function loadMonth({ carrier, number }: FlightCode, month: string): Promise<FlightRecord[]> {
  if (!hasRecords({ carrier, number }) || !COVERAGE.months.includes(month)) return [];
  const packed = await readTable<PackedMonth>(monthShardPath(month, carrier, number));
  return packed ? unpackMonth(packed, carrier, month, number) : [];
}

/** The trailing-year record of each route the number flew, most recently flown first. */
export async function loadSummaries({ carrier, number }: FlightCode): Promise<FlightSummary[]> {
  if (!hasRecords({ carrier, number })) return [];
  const rows = await readTable<PackedSummaryRow[]>(summaryShardPath(carrier, number));
  return (rows ?? []).filter((row) => row[0] === number).map((row) => unpackSummary(carrier, row));
}

export interface Aircraft {
  name: string;
  built: number | null;
}

export async function loadAircraft(tail: string | null): Promise<Aircraft | null> {
  if (!tail) return null;
  const table = await readTable<Record<string, [string, number | null]>>("aircraft.json.gz");
  const entry = table?.[tail];
  return entry ? { name: AIRCRAFT_NAMES[entry[0]] ?? entry[0], built: entry[1] } : null;
}

/** The stops a flight number makes, from the worldwide route table. Two or more codes. */
export async function loadRoute({ carrier, number }: FlightCode): Promise<string[]> {
  const routes = await readTable<Record<string, string>>(`routes/${carrier}.json.gz`);
  return routes?.[number]?.split("-") ?? [];
}


const US_AREAS = new Set(["US", "PR", "VI", "GU", "AS", "MP"]);

/** Whether the DOT would have a record of this flight, going by its airline, month, and airports. */
function isCovered(flight: Pick<LoggedFlight, "carrier" | "date" | "from" | "to">, airports: Reference["airports"]): boolean {
  return (
    flight.carrier in COVERAGE.carriers &&
    COVERAGE.months.includes(flight.date.slice(0, 7)) &&
    [flight.from, flight.to].every((code) => US_AREAS.has(airports.get(code)?.country ?? ""))
  );
}

const toLogged = (records: FlightRecord[]) => Promise.all(records.map(async (record) => fromRecord(record, await loadAircraft(record.tail))));

/** Each leg a flight number flew on a day. Empty when the DOT has none. */
export async function findByNumber(code: FlightCode, date: string): Promise<LoggedFlight[]> {
  return toLogged((await loadMonth(code, date.slice(0, 7))).filter((record) => record.date === date));
}

/** One airline's flights between two airports on a day, for a flight whose number is forgotten. */
export async function findByRoute(carrier: string, from: string, to: string, date: string): Promise<LoggedFlight[]> {
  const month = date.slice(0, 7);
  if (!COVERAGE.months.includes(month)) return [];
  const shards = await Promise.all(
    (COVERAGE.carriers[carrier] ?? []).map((bucket) => readTable<PackedMonth>(monthShardPath(month, carrier, bucket * 1000))),
  );
  const records = shards.flatMap((packed) => (packed ? unpackMonth(packed, carrier, month) : []));
  return toLogged(
    records
      .filter((record) => record.date === date && record.from === from && record.to === to)
      .sort((a, b) => a.schedDep.localeCompare(b.schedDep)),
  );
}

/** Flights the log is missing times or a plane for and the DOT should have. */
export const fillable = (flights: readonly LoggedFlight[], airports: Reference["airports"]) =>
  flights.filter((flight) => flight.source !== "dot" && flight.number !== null && (flight.arrDelay === null || !flight.tail) && isCovered(flight, airports));

/** The DOT's record of each flight it has, matched on airline, number, day, and airports. */
export async function fillFromRecords(flights: readonly LoggedFlight[], onProgress: (done: number) => void): Promise<LoggedFlight[]> {
  const found: LoggedFlight[] = [];
  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < flights.length) {
      const flight = flights[next];
      next += 1;
      const records = await loadMonth({ carrier: flight.carrier, number: flight.number as number }, flight.date.slice(0, 7));
      found.push(...(await toLogged(records.filter((r) => r.date === flight.date && r.from === flight.from && r.to === flight.to))));
      done += 1;
      onProgress(done);
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  return found;
}
