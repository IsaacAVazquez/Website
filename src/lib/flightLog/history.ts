// The packed copy of the DOT on-time records that /flight-tracker reads.
//
// The Bureau of Transportation Statistics publishes one row per US domestic
// flight per day. scripts/buildFlightHistory.ts packs each month into gzipped
// column files, one per airline and thousand flight numbers, so looking up one
// flight costs one small download. This module owns that format on both sides.

export type FlightStatus = "flown" | "cancelled" | "diverted";
export type DelayCause = "airline" | "weather" | "air traffic" | "security" | "late inbound plane";

/** One flight on one day, as the DOT recorded it. Times are local HH:MM. */
export interface FlightRecord {
  carrier: string;
  number: number;
  /** Local departure date, YYYY-MM-DD. */
  date: string;
  from: string;
  to: string;
  operator: string;
  tail: string | null;
  schedDep: string;
  schedArr: string;
  /** Scheduled gate-to-gate minutes. */
  schedMinutes: number | null;
  /** Minutes against schedule at the gate. Negative is early. */
  depDelay: number | null;
  arrDelay: number | null;
  /** The largest reported share of an arrival delay of 15 minutes or more, or why it was cancelled. */
  cause: DelayCause | null;
  status: FlightStatus;
  divertedTo: string | null;
}

/** How one flight number did on one route over the trailing twelve months. */
export interface FlightSummary {
  carrier: string;
  number: number;
  from: string;
  to: string;
  operator: string;
  scheduled: number;
  cancelled: number;
  diverted: number;
  /** Arrived 15 or more minutes after schedule, the DOT's own line for late. */
  late: number;
  medianArrDelay: number | null;
  p90ArrDelay: number | null;
  /** The schedule on the last day it flew. */
  schedDep: string;
  schedArr: string;
  schedMinutes: number | null;
  firstDate: string;
  lastDate: string;
}

export const DELAY_CAUSES: readonly DelayCause[] = [
  "airline",
  "weather",
  "air traffic",
  "security",
  "late inbound plane",
];
const STATUSES: readonly FlightStatus[] = ["flown", "cancelled", "diverted"];

export interface PackedMonth {
  airports: string[];
  tails: string[];
  operators: string[];
  /** Flight number, delta-coded against the row above. */
  n: number[];
  day: number[];
  from: number[];
  to: number[];
  op: number[];
  tail: number[];
  /** Minutes after local midnight. */
  dep: number[];
  arr: number[];
  mins: (number | null)[];
  depDelay: (number | null)[];
  arrDelay: (number | null)[];
  cause: number[];
  status: number[];
  diverted: Record<string, string>;
}

/** Rows of [number, from, to, operator, scheduled, cancelled, diverted, late, median, p90, dep, arr, mins, first, last]. */
export type PackedSummaryRow = [
  number, string, string, string, number, number, number, number,
  number | null, number | null, string, string, number | null, string, string,
];

export const HISTORY_ROOT = "/data/flights";

const bucket = (number: number) => Math.floor(number / 1000);
export const monthShardPath = (month: string, carrier: string, number: number) =>
  `history/${month}/${carrier}-${bucket(number)}.json.gz`;
export const summaryShardPath = (carrier: string, number: number) =>
  `summary/${carrier}-${bucket(number)}.json.gz`;

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toClock = (minutes: number) => {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
};

function dictionary() {
  const values: string[] = [];
  const index = new Map<string, number>();
  return {
    values,
    add(value: string) {
      let at = index.get(value);
      if (at === undefined) {
        at = values.push(value) - 1;
        index.set(value, at);
      }
      return at;
    },
  };
}

/** Sorts by flight and day first, since neighbouring rows that match are what gzip shrinks. */
export function packMonth(records: readonly FlightRecord[]): PackedMonth {
  const rows = [...records].sort(
    (a, b) =>
      a.number - b.number ||
      a.from.localeCompare(b.from) ||
      a.to.localeCompare(b.to) ||
      a.date.localeCompare(b.date) ||
      a.schedDep.localeCompare(b.schedDep),
  );
  const airports = dictionary();
  const tails = dictionary();
  const operators = dictionary();
  const packed: PackedMonth = {
    airports: airports.values, tails: tails.values, operators: operators.values,
    n: [], day: [], from: [], to: [], op: [], tail: [], dep: [], arr: [],
    mins: [], depDelay: [], arrDelay: [], cause: [], status: [], diverted: {},
  };
  let previous = 0;
  rows.forEach((row, i) => {
    packed.n.push(row.number - previous);
    previous = row.number;
    packed.day.push(Number(row.date.slice(8, 10)));
    packed.from.push(airports.add(row.from));
    packed.to.push(airports.add(row.to));
    packed.op.push(operators.add(row.operator));
    packed.tail.push(row.tail ? tails.add(row.tail) : -1);
    packed.dep.push(toMinutes(row.schedDep));
    packed.arr.push(toMinutes(row.schedArr));
    packed.mins.push(row.schedMinutes);
    packed.depDelay.push(row.depDelay);
    packed.arrDelay.push(row.arrDelay);
    packed.cause.push(row.cause ? DELAY_CAUSES.indexOf(row.cause) + 1 : 0);
    packed.status.push(STATUSES.indexOf(row.status));
    if (row.divertedTo) packed.diverted[i] = row.divertedTo;
  });
  return packed;
}

/** Every row, or only one flight number's when `only` is given. */
export function unpackMonth(packed: PackedMonth, carrier: string, month: string, only?: number): FlightRecord[] {
  const records: FlightRecord[] = [];
  let number = 0;
  for (let i = 0; i < packed.n.length; i += 1) {
    number += packed.n[i];
    if (only !== undefined && number !== only) continue;
    records.push({
      carrier,
      number,
      date: `${month}-${String(packed.day[i]).padStart(2, "0")}`,
      from: packed.airports[packed.from[i]],
      to: packed.airports[packed.to[i]],
      operator: packed.operators[packed.op[i]],
      tail: packed.tail[i] < 0 ? null : packed.tails[packed.tail[i]],
      schedDep: toClock(packed.dep[i]),
      schedArr: toClock(packed.arr[i]),
      schedMinutes: packed.mins[i],
      depDelay: packed.depDelay[i],
      arrDelay: packed.arrDelay[i],
      cause: packed.cause[i] ? DELAY_CAUSES[packed.cause[i] - 1] : null,
      status: STATUSES[packed.status[i]],
      divertedTo: packed.diverted[i] ?? null,
    });
  }
  return records;
}

/** Nearest-rank percentile over an ascending list. */
function percentile(sorted: readonly number[], share: number): number | null {
  return sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] : null;
}

export function summarize(records: readonly FlightRecord[]): FlightSummary[] {
  const legs = new Map<string, FlightRecord[]>();
  for (const record of records) {
    const key = `${record.carrier}|${record.number}|${record.from}|${record.to}`;
    const leg = legs.get(key);
    if (leg) leg.push(record);
    else legs.set(key, [record]);
  }
  return Array.from(legs.values(), (leg) => {
    leg.sort((a, b) => a.date.localeCompare(b.date));
    const last = leg[leg.length - 1];
    const arrivals = leg
      .filter((r) => r.status === "flown" && r.arrDelay !== null)
      .map((r) => r.arrDelay as number)
      .sort((a, b) => a - b);
    return {
      carrier: last.carrier, number: last.number, from: last.from, to: last.to, operator: last.operator,
      scheduled: leg.length,
      cancelled: leg.filter((r) => r.status === "cancelled").length,
      diverted: leg.filter((r) => r.status === "diverted").length,
      late: arrivals.filter((delay) => delay >= 15).length,
      medianArrDelay: percentile(arrivals, 0.5),
      p90ArrDelay: percentile(arrivals, 0.9),
      schedDep: last.schedDep, schedArr: last.schedArr, schedMinutes: last.schedMinutes,
      firstDate: leg[0].date, lastDate: last.date,
    };
  });
}

export const packSummary = (s: FlightSummary): PackedSummaryRow => [
  s.number, s.from, s.to, s.operator, s.scheduled, s.cancelled, s.diverted, s.late,
  s.medianArrDelay, s.p90ArrDelay, s.schedDep, s.schedArr, s.schedMinutes, s.firstDate, s.lastDate,
];

export function unpackSummary(carrier: string, row: PackedSummaryRow): FlightSummary {
  const [number, from, to, operator, scheduled, cancelled, diverted, late, medianArrDelay, p90ArrDelay, schedDep, schedArr, schedMinutes, firstDate, lastDate] = row;
  return { carrier, number, from, to, operator, scheduled, cancelled, diverted, late, medianArrDelay, p90ArrDelay, schedDep, schedArr, schedMinutes, firstDate, lastDate };
}
