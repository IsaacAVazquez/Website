/**
 * Builds the data behind /flight-tracker, all of it from free public sources.
 *
 *   npm run update:flight-history                  every month not packed yet, then the tables if one was
 *   npm run update:flight-history -- 2024-01 ...   pack the named months only (backfill)
 *
 * Set FLIGHT_HISTORY_CACHE to a folder to keep the source downloads between runs.
 * outlines.json.gz is the one file here that this doesn't build. It is Natural Earth's
 * land, country, and state lines, cut down once by hand.
 */
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  DELAY_CAUSES, monthShardPath, packMonth, packSummary, summarize, summaryShardPath, unpackMonth,
  type FlightRecord, type PackedMonth, type PackedSummaryRow,
} from "../src/lib/flightLog/history";
import { AIRCRAFT_NAMES } from "../src/lib/flightLog/reference";
import { parseCsv } from "../src/lib/nflData";

const OUT = path.join(process.cwd(), "public/data/flights");
const MANIFEST = path.join(process.cwd(), "src/data/flightHistorySnapshot.json");
const CACHE = process.env.FLIGHT_HISTORY_CACHE ?? path.join(tmpdir(), "flight-history");
const SUMMARY_MONTHS = 12;
/** Months to look back for a file when none are packed yet, and per run after that. */
const LOOKBACK_MONTHS = 4;
/** The DOT has posted each month six to seven weeks after it ends, so coverage this old means a file is late or has moved. */
const MAX_AGE_DAYS = 120;
/** A flight number needs this many days in the window before it gets a record of its own. */
const MIN_SUMMARY_FLIGHTS = 5;
/** The thinnest month since 2022 had over 500,000 rows, so fewer means a truncated file. */
const MIN_MONTH_ROWS = 400_000;

const BTS = (month: string) => {
  const [year, m] = month.split("-");
  return `https://transtats.bts.gov/PREZIP/On_Time_Marketing_Carrier_On_Time_Performance_Beginning_January_2018_${year}_${Number(m)}.zip`;
};
/** In the DOT records and not in the airline table. */
const MISSING_AIRLINES: Record<string, [string, string]> = { NK: ["Spirit Airlines", "NKS"] };
const AIRPORTS = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const TIMEZONES = "https://raw.githubusercontent.com/mwgg/Airports/master/airports.json";
const AIRCRAFT = "https://github.com/wiedehopf/tar1090-db/raw/csv/aircraft.csv.gz";
const STANDING_DATA = "https://codeload.github.com/vradarserver/standing-data/tar.gz/refs/heads/main";

function writeGz(relative: string, value: unknown) {
  const file = path.join(OUT, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, gzipSync(JSON.stringify(value), { level: 9 }));
  renameSync(`${file}.tmp`, file);
}
const readGz = <T>(relative: string): T => JSON.parse(gunzipSync(readFileSync(path.join(OUT, relative))).toString()) as T;

async function download(url: string, name: string, fresh = false): Promise<string> {
  mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, name);
  if (!fresh && existsSync(file) && statSync(file).size > 0) return file;
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) });
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`);
  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(`${file}.tmp`));
  renameSync(`${file}.tmp`, file);
  return file;
}

const number = (value: string) => (value === "" ? null : Math.round(Number(value)));
const clock = (value: string) => {
  const digits = value.padStart(4, "0");
  // The DOT writes midnight as 2400 on some rows.
  return digits === "2400" ? "00:00" : `${digits.slice(0, 2)}:${digits.slice(2)}`;
};

function largestCause(minutes: (number | null)[]) {
  let best = -1;
  minutes.forEach((value, i) => {
    if ((value ?? 0) > 0 && (best < 0 || (value ?? 0) > (minutes[best] ?? 0))) best = i;
  });
  return best < 0 ? null : DELAY_CAUSES[best];
}

async function buildMonth(month: string): Promise<number> {
  const zip = await download(BTS(month), `m_${month.replace("-0", "-").replace("-", "_")}.zip`);
  const unzip = spawn("unzip", ["-p", zip, "*.csv"], { stdio: ["ignore", "pipe", "inherit"] });
  const exit = new Promise<number | null>((resolve) => unzip.on("close", resolve));
  const shards = new Map<string, FlightRecord[]>();
  let columns: Record<string, number> | null = null;
  let width = 0;
  let rows = 0;

  for await (const line of createInterface({ input: unzip.stdout, crlfDelay: Infinity })) {
    if (!columns) {
      const names = line.split(",").map((name) => name.replace(/"/g, "").trim());
      columns = Object.fromEntries(names.map((name, i) => [name, i]));
      width = names.length;
      continue;
    }
    if (!line) continue;
    // Only city names hold a comma inside quotes, and theirs is followed by a space.
    const cells = line.replace(/"/g, "").split(/,(?! )/);
    if (cells.length !== width) throw new Error(`${month}: row with ${cells.length} cells, expected ${width}: ${line.slice(0, 160)}`);
    const at = (name: string) => cells[(columns as Record<string, number>)[name]];
    const cancelled = Number(at("Cancelled")) === 1;
    const diverted = Number(at("Diverted")) === 1;
    const record: FlightRecord = {
      carrier: at("IATA_Code_Marketing_Airline"),
      number: Number(at("Flight_Number_Marketing_Airline")),
      date: at("FlightDate"),
      from: at("Origin"),
      to: at("Dest"),
      operator: at("IATA_Code_Operating_Airline"),
      tail: at("Tail_Number") || null,
      schedDep: clock(at("CRSDepTime")),
      schedArr: clock(at("CRSArrTime")),
      schedMinutes: number(at("CRSElapsedTime")),
      depDelay: number(at("DepDelay")),
      arrDelay: number(diverted ? at("DivArrDelay") : at("ArrDelay")),
      cause: cancelled
        ? (DELAY_CAUSES["ABCD".indexOf(at("CancellationCode") || "?")] ?? null)
        : largestCause(["CarrierDelay", "WeatherDelay", "NASDelay", "SecurityDelay", "LateAircraftDelay"].map((name) => number(at(name)))),
      status: cancelled ? "cancelled" : diverted ? "diverted" : "flown",
      divertedTo: diverted ? at("Div1Airport") || null : null,
    };
    const shard = monthShardPath(month, record.carrier, record.number);
    const list = shards.get(shard);
    if (list) list.push(record);
    else shards.set(shard, [record]);
    rows += 1;
  }
  if ((await exit) !== 0) throw new Error(`${month}: unzip failed`);
  if (rows < MIN_MONTH_ROWS) throw new Error(`${month}: only ${rows} rows, so the file looks truncated`);

  rmSync(path.join(OUT, "history", month), { recursive: true, force: true });
  for (const [shard, records] of shards) writeGz(shard, packMonth(records));
  console.log(`${month}: ${rows.toLocaleString("en-US")} flights in ${shards.size} files`);
  return rows;
}

const packedMonths = () => {
  const root = path.join(OUT, "history");
  return existsSync(root) ? readdirSync(root).filter((name) => /^\d{4}-\d{2}$/.test(name)).sort() : [];
};

async function newMonths(): Promise<string[]> {
  const have = new Set(packedMonths());
  const found: string[] = [];
  const now = new Date();
  for (let back = 1; back <= LOOKBACK_MONTHS; back += 1) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7);
    if (have.has(month)) continue;
    const response = await fetch(BTS(month), { method: "HEAD", signal: AbortSignal.timeout(60_000) });
    if (response.ok) found.push(month);
    else if (response.status !== 404) throw new Error(`BTS answered ${response.status} for ${month}`);
  }
  return found;
}

/** The trailing year by flight number, plus every tail, airport, and carrier the packed months mention. */
function buildSummaries(months: string[]) {
  const window = months.slice(-SUMMARY_MONTHS);
  const tails = new Set<string>();
  const codes = new Set<string>();
  const carriers = new Map<string, Set<number>>();
  let flights = 0;
  for (const month of months) {
    for (const file of readdirSync(path.join(OUT, "history", month))) {
      const packed = readGz<PackedMonth>(`history/${month}/${file}`);
      packed.tails.forEach((tail) => tails.add(tail));
      packed.airports.forEach((code) => codes.add(code));
      flights += packed.n.length;
      const [carrier, start] = file.replace(".json.gz", "").split("-");
      carriers.set(carrier, (carriers.get(carrier) ?? new Set()).add(Number(start)));
    }
  }
  const files = new Set(window.flatMap((month) => readdirSync(path.join(OUT, "history", month))));
  rmSync(path.join(OUT, "summary"), { recursive: true, force: true });
  for (const file of files) {
    const [carrier, start] = file.replace(".json.gz", "").split("-");
    const records = window.flatMap((month) =>
      existsSync(path.join(OUT, "history", month, file))
        ? unpackMonth(readGz<PackedMonth>(`history/${month}/${file}`), carrier, month)
        : [],
    );
    const rows: PackedSummaryRow[] = summarize(records)
      .filter((leg) => leg.scheduled >= MIN_SUMMARY_FLIGHTS)
      .sort((a, b) => a.number - b.number || b.lastDate.localeCompare(a.lastDate) || b.scheduled - a.scheduled)
      .map(packSummary);
    writeGz(summaryShardPath(carrier, Number(start) * 1000), rows);
  }
  return { tails, codes, carriers, flights };
}

async function buildTables(tails: Set<string>, codes: Set<string>) {
  // Airports. OurAirports is public domain, and the timezones come from mwgg/Airports (MIT).
  const zones = JSON.parse(readFileSync(await download(TIMEZONES, "timezones.json", true), "utf8")) as Record<string, { iata?: string; tz?: string }>;
  const zoneByIata = new Map(Object.values(zones).filter((a) => a.iata && a.tz).map((a) => [a.iata as string, a.tz as string]));
  const airports: Record<string, [string, string, string, number, number, string | null, string]> = {};
  const iataByIcao = new Map<string, string>();
  for (const row of parseCsv(readFileSync(await download(AIRPORTS, "airports.csv", true), "utf8"))) {
    if (!/_airport$/.test(row.type)) continue;
    const icao = row.icao_code || row.gps_code || row.ident;
    const add = (code: string) => { airports[code] = [
      row.name.replace(/\s+(International\s+)?Airport$/, ""), row.municipality, row.iso_country,
      Math.round(Number(row.latitude_deg) * 1000) / 1000, Math.round(Number(row.longitude_deg) * 1000) / 1000,
      zoneByIata.get(code) ?? zones[icao]?.tz ?? zones[row.ident]?.tz ?? null, icao,
    ]; };
    if (/^[A-Z]{3}$/.test(row.iata_code) && row.scheduled_service === "yes") {
      iataByIcao.set(icao, row.iata_code);
      add(row.iata_code);
    }
    // The DOT keeps a code after an airport drops scheduled service or is renamed. West Palm
    // Beach is DJT in this table and still PBI in the records.
    const domestic = /^(US|PR|VI|GU|AS|MP)$/.test(row.iso_country);
    if (domestic && row.ident === `K${row.local_code}` && codes.has(row.iata_code) && !airports[row.iata_code]) add(row.iata_code);
    const old = row.ident.slice(1);
    if (domestic && row.ident.startsWith("K") && old !== row.iata_code && codes.has(old)) add(old);
  }
  const unknown = [...codes].filter((code) => !airports[code]);
  if (unknown.length) throw new Error(`No airport for ${unknown.join(", ")}`);
  if (Object.keys(airports).length < 3000) throw new Error("The airport table came back short");
  writeGz("airports.json.gz", airports);

  // Aircraft. Mictronics' database (ODC-By), cut to the tails in the DOT records.
  const aircraft: Record<string, [string, number | null]> = {};
  for (const line of gunzipSync(readFileSync(await download(AIRCRAFT, "aircraft.csv.gz", true))).toString("utf8").split("\n")) {
    const [, tail, type, , , year] = line.split(";");
    // A tail that left the fleet can be on a small private plane by now, which is not what flew.
    if (tail && tails.has(tail) && AIRCRAFT_NAMES[type]) aircraft[tail] = [type, Number(year) || null];
  }
  if (Object.keys(aircraft).length < tails.size * 0.8) throw new Error(`Only ${Object.keys(aircraft).length} of ${tails.size} tails matched an aircraft`);
  writeGz("aircraft.json.gz", aircraft);

  // Airlines and worldwide routes. vradarserver/standing-data is CC0.
  const tar = await download(STANDING_DATA, "standing-data.tar.gz", true);
  const extracted = path.join(CACHE, "standing-data");
  rmSync(extracted, { recursive: true, force: true });
  mkdirSync(extracted, { recursive: true });
  execFileSync("tar", ["-xzf", tar, "-C", extracted, "--strip-components=1"]);
  const readTable = (relative: string) => parseCsv(readFileSync(path.join(extracted, relative), "utf8").replace(/^\uFEFF/, ""));
  const routesByIcao = new Map<string, Record<string, string>>();
  const root = path.join(extracted, "routes/schema-01");
  for (const letter of readdirSync(root)) {
    const folder = path.join(root, letter);
    if (!statSync(folder).isDirectory()) continue;
    for (const file of readdirSync(folder)) {
      if (!file.endsWith(".csv")) continue;
      for (const row of readTable(path.join("routes/schema-01", letter, file))) {
        const stops = row.AirportCodes.split("-").map((icao) => iataByIcao.get(icao));
        if (!/^\d{1,4}$/.test(row.Number) || stops.length < 2 || stops.some((stop) => !stop)) continue;
        const routes = routesByIcao.get(row.AirlineCode) ?? {};
        routes[Number(row.Number)] = stops.join("-");
        routesByIcao.set(row.AirlineCode, routes);
      }
    }
  }
  // Several airlines have shared a two-character code over the years, so the one with the most routes today keeps it.
  const airlines: Record<string, [string, string]> = {};
  const sizeOf = (icao: string) => Object.keys(routesByIcao.get(icao) ?? {}).length;
  for (const row of readTable("airlines/schema-01/airlines.csv")) {
    if (!/^[A-Z0-9]{2}$/.test(row.IATA) || !/^[A-Z]{3}$/.test(row.ICAO)) continue;
    const current = airlines[row.IATA];
    if (!current || sizeOf(row.ICAO) > sizeOf(current[1])) airlines[row.IATA] = [row.Name, row.ICAO];
  }
  for (const [iata, entry] of Object.entries(MISSING_AIRLINES)) airlines[iata] ??= entry;
  writeGz("airlines.json.gz", airlines);
  rmSync(path.join(OUT, "routes"), { recursive: true, force: true });
  let routeCount = 0;
  for (const [iata, [, icao]] of Object.entries(airlines)) {
    const routes = routesByIcao.get(icao);
    if (!routes) continue;
    routeCount += Object.keys(routes).length;
    writeGz(`routes/${iata}.json.gz`, routes);
  }
  return { airports: Object.keys(airports).length, aircraft: Object.keys(aircraft).length, airlines: Object.keys(airlines).length, routes: routeCount };
}

async function main() {
  const named = process.argv.slice(2).filter((arg) => /^\d{4}-\d{2}$/.test(arg));
  if (named.length) {
    for (const month of named) await buildMonth(month);
    return;
  }
  for (const month of await newMonths()) await buildMonth(month);
  const months = packedMonths();
  if (!months.length) throw new Error("No months are packed. Name some to backfill, such as 2026-10.");
  const last = months[months.length - 1];
  const [year, month] = last.split("-").map(Number);
  const coveredThrough = new Date(Date.UTC(year, month, 0));
  const age = Math.floor((Date.now() - coveredThrough.getTime()) / 86_400_000);
  if (age > MAX_AGE_DAYS) throw new Error(`The newest month is ${last}, ${age} days back. Check whether ${BTS(last)} has moved.`);
  // The manifest is written last, so a run that failed partway doesn't match it and builds again.
  const built = existsSync(MANIFEST) ? (JSON.parse(readFileSync(MANIFEST, "utf8")) as { months: string[] }).months : [];
  if (built.join() === months.join()) {
    console.log(`Nothing newer than ${last}. Delete ${path.relative(process.cwd(), MANIFEST)} to rebuild the tables anyway.`);
    return;
  }
  const { tails, codes, carriers, flights } = buildSummaries(months);
  const tables = await buildTables(tails, codes);
  writeFileSync(MANIFEST, `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    /** The last day the records cover. */
    coveredThrough: coveredThrough.toISOString().slice(0, 10),
    months,
    flights,
    /** Each airline in the records with the thousands its flight numbers fall in, which names its files. */
    carriers: Object.fromEntries(Array.from(carriers, ([carrier, buckets]) => [carrier, [...buckets].sort((a, b) => a - b)] as const).sort(([a], [b]) => a.localeCompare(b))),
    tables,
  }, null, 2)}\n`);
  console.log(`${months.length} months, ${flights.toLocaleString("en-US")} flights, ${JSON.stringify(tables)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
