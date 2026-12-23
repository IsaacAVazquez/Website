"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { FlightRecord, FlightSummary } from "@/lib/flightLog/history";
import type { AirportConditions, LivePosition } from "@/lib/flightLog/live";
import { describeDelay, duration, flightCode, fromRecord, type LoggedFlight } from "@/lib/flightLog/log";
import {
  AIRCRAFT_NAMES, COVERAGE, loadAircraft, loadMonth, loadRoute, loadSummaries, parseFlightCode,
  type Airport, type FlightCode, type Reference,
} from "@/lib/flightLog/reference";
import { greatCircleMiles } from "@/lib/flightLog/stats";
import { FlightMap } from "./FlightMap";
import { recordSentence } from "./FlightRow";
import { clockText, count, dayText, Needle, outcome, useLoad } from "./parts";

const DEPTHS = [3, 12, 24];
const TABLE_ROWS = 10;

interface Profile { summaries: FlightSummary[]; stops: string[] }

async function loadProfile(key: string): Promise<Profile> {
  const code = keyToCode(key);
  const summaries = await loadSummaries(code);
  return { summaries, stops: summaries.length ? [] : await loadRoute(code) };
}
const keyToCode = (key: string): FlightCode => ({ carrier: key.slice(0, 2), number: Number(key.slice(2)) });

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json() as Promise<T>;
}
const loadConditions = (airports: string) => getJson<{ conditions: Record<string, AirportConditions> }>(`/api/flights/conditions?airports=${airports}`);

/** Asks every four minutes while the page is on screen, and keeps the last answer when one fails. */
function useLivePosition(callsign: string | null) {
  const [state, setState] = useState<{ callsign: string; position: LivePosition | null; checkedAt: string | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!callsign) return;
    let live = true;
    // The feed allows 500 calls a day for the whole site, so a tab left open on a plane nobody hears stops asking.
    let worthAsking = true;
    const check = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const answer = await getJson<{ position: LivePosition | null; checkedAt: string }>(`/api/flights/live?callsign=${callsign}`);
        worthAsking = answer.position !== null;
        if (live) setState({ callsign, ...answer, failed: false });
      } catch {
        if (live) setState((last) => (last?.callsign === callsign && last.checkedAt ? { ...last, failed: true } : { callsign, position: null, checkedAt: null, failed: true }));
      }
    };
    void check();
    const timer = window.setInterval(() => { if (worthAsking) void check(); }, 240_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [callsign]);
  return state?.callsign === callsign ? state : null;
}

/**
 * One number can fly several legs in a day, so a plane on it may not be on the
 * leg shown. This allows a detour of a quarter of the route plus 100 miles.
 */
const isOnLeg = (plane: LivePosition, from: Airport, to: Airport) =>
  greatCircleMiles(from, plane) + greatCircleMiles(plane, to) < greatCircleMiles(from, to) * 1.25 + 100;

function LiveLine({ live, code, from, to }: { live: ReturnType<typeof useLivePosition>; code: string; from: Airport | null; to: Airport | null }) {
  if (!live) return <p>Checking whether {code} is in the air.</p>;
  if (live.failed && !live.checkedAt) return <p>The position feed isn&apos;t answering right now, so I can&apos;t tell whether {code} is in the air. This page tries again every four minutes.</p>;
  const { position } = live;
  if (!position) return <p>No receiver is picking up {code} right now, so it is either not flying or out of range.</p>;
  const astray = from && to && !isOnLeg(position, from, to);
  const remaining = to && !astray ? greatCircleMiles(position, to) : null;
  const mph = position.speed === null ? null : position.speed * 1.15078;
  // tz-local: the answer is fetched in the browser, so the server never prints this time.
  const asOf = live.checkedAt ? new Date(live.checkedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : null;
  // A plane climbing out is at half its cruising speed, which would double the time left.
  const steady = mph !== null && mph > 150 && ((position.altitude ?? 0) >= 18_000 || (remaining !== null && remaining < 100));
  return (
    <p>
      {position.altitude === null
        ? `${code} is on the ground.`
        : `${code} is in the air at ${Math.round(position.altitude / 100) * 100 >= 1000 ? (Math.round(position.altitude / 100) * 100).toLocaleString("en-US") : Math.round(position.altitude)} feet${mph ? `, doing ${Math.round(mph)} mph over the ground` : ""}.`}
      {position.altitude !== null && remaining !== null && to ? ` It has ${count(remaining, "mile")} left to ${to.city || to.name}${steady ? `, about ${duration((remaining / (mph as number)) * 60)} at this speed in a straight line` : ""}.` : ""}
      {astray ? ` It isn't near the route from ${from.code} to ${to.code}, so it is probably on another leg of the same number.` : ""}
      {position.tail ? ` The plane is ${position.tail}${position.type ? `, ${/^[AE]/.test(AIRCRAFT_NAMES[position.type] ?? position.type) ? "an" : "a"} ${AIRCRAFT_NAMES[position.type] ?? position.type}` : ""}.` : ""}
      {asOf ? ` That is as of ${asOf} your time.` : ""}
      {live.failed ? " The last check failed, so this is the position from the one before." : ""}
    </p>
  );
}

function Conditions({ airport, conditions, failed }: { airport: Airport; conditions: AirportConditions | null; failed: boolean }) {
  const weather = conditions?.weather;
  const parts = weather ? [
    weather.fahrenheit !== null ? `${weather.fahrenheit}°F` : "",
    weather.sky,
    weather.windMph !== null ? (weather.windMph ? `wind ${weather.windMph} mph${weather.gustMph ? ` gusting to ${weather.gustMph}` : ""}` : "calm wind") : "",
    weather.visibilityMiles ? `visibility ${weather.visibilityMiles.replace("+", " miles or more").replace(/(\d)$/, "$1 miles")}` : "",
  ].filter(Boolean).join(", ") : null;
  return (
    <section className="ft-conditions">
      <h3>{airport.city || airport.name} now</h3>
      {conditions === null ? <p>{failed ? "The FAA and weather feeds aren't answering." : "Checking the FAA and the weather."}</p> : (
        <>
          <p>{parts ? `${parts[0].toUpperCase()}${parts.slice(1)}.` : "No weather report came back for this airport."}</p>
          {conditions.delays === null
            ? <p>The FAA delay feed isn&apos;t answering.</p>
            : conditions.delays.length ? conditions.delays.map((line) => <p key={line} className="ft-problem">{line}</p>)
              : airport.country === "US" ? <p>The FAA lists no delays here.</p> : null}
        </>
      )}
    </section>
  );
}

/** A bar for each day the flight was scheduled, up for late and down for early. */
function HistoryBars({ records }: { records: FlightRecord[] }) {
  const [active, setActive] = useState<FlightRecord | null>(null);
  const TOP = 180;
  const BOTTOM = -60;
  const height = 160;
  const y = (minutes: number) => ((TOP - Math.max(BOTTOM, Math.min(TOP, minutes))) / (TOP - BOTTOM)) * height;
  const shown = active ?? records[records.length - 1];
  return (
    <figure className="ft-bars">
      <figcaption>
        <strong>{dayText(shown.date)}</strong> {shown.status === "flown" ? describeDelay(shown.arrDelay) : outcome(fromRecord(shown, null))}
      </figcaption>
      <div className="ft-bars-plot">
        <svg viewBox={`0 0 ${records.length} ${height}`} preserveAspectRatio="none" height={height} role="img" aria-label={`Arrival delay on ${records.length} scheduled days. The table below lists them.`} onPointerLeave={() => setActive(null)}>
          {[0, 60, 120].map((minutes) => <line key={minutes} x1="0" x2={records.length} y1={y(minutes)} y2={y(minutes)} className="ft-bars-rule" data-zero={minutes === 0 || undefined} />)}
          {records.map((record, i) => {
            const flown = record.status === "flown" && record.arrDelay !== null;
            const top = flown ? Math.min(y(0), y(record.arrDelay as number)) : 0;
            const bottom = flown ? Math.max(y(0), y(record.arrDelay as number)) : height;
            return (
              <g key={`${record.date}${record.schedDep}`} onPointerEnter={() => setActive(record)}>
                <rect x={i} y="0" width="1" height={height} fill="transparent" />
                <rect
                  x={i + 0.12} y={top} width="0.76" height={Math.max(1.5, bottom - top)}
                  className="ft-bars-bar" data-kind={!flown ? "missing" : (record.arrDelay as number) >= 15 ? "late" : "fine"}
                />
              </g>
            );
          })}
        </svg>
        <div className="ft-bars-labels" aria-hidden="true">
          {([[120, "2 h late"], [60, "1 h late"], [0, "On time"]] as const).map(([minutes, text]) => <span key={text} style={{ insetBlockStart: y(minutes) }}>{text}</span>)}
        </div>
      </div>
      <p className="ft-small">
        {dayText(records[0].date)} to {dayText(records[records.length - 1].date)}. Bars stop at 3 hours late.
        {records.some((record) => record.status !== "flown") ? " A pale bar the full height is a day it was cancelled or diverted." : ""}
      </p>
    </figure>
  );
}

function PastFlights({ code, summary, logged, onAdd }: {
  code: FlightCode; summary: FlightSummary; logged: ReadonlySet<string>; onAdd: (flight: LoggedFlight) => void;
}) {
  const [depth, setDepth] = useState(DEPTHS[0]);
  const [all, setAll] = useState(false);
  const months = COVERAGE.months.slice(-depth);
  const history = useLoad(`${code.carrier}${code.number}|${months.join(",")}`, loadHistory);
  // The longer range keeps the shorter one on screen while it loads.
  const last = useRef<FlightRecord[] | null>(null);
  useEffect(() => { if (history.value) last.current = history.value; }, [history.value]);
  const records = history.value?.filter((record) => record.from === summary.from && record.to === summary.to) ?? null;
  const deeper = DEPTHS.find((value) => value > depth && COVERAGE.months.length > depth);

  if (history.failed) return <p className="ft-problem">The day by day record didn&apos;t load. Check your connection and look the flight up again.</p>;
  if (!records) return <p>Loading {months.length} months of flights.</p>;
  if (!records.length) return <p>It wasn&apos;t scheduled in the last {months.length} months of records.</p>;
  const newest = [...records].reverse();
  return (
    <>
      <HistoryBars records={records} />
      {deeper ? <button type="button" className="ft-button ft-button-quiet" onClick={() => setDepth(deeper)}>Show {Math.min(deeper, COVERAGE.months.length)} months</button> : null}
      <div className="ft-scroll" tabIndex={0} role="region" aria-label="Past flights">
        <table className="ft-past">
          <thead><tr><th scope="col">Date</th><th scope="col">Departed</th><th scope="col">Arrived</th><th scope="col">Outcome</th><th scope="col">Plane</th><th scope="col"><span className="sr-only">Log</span></th></tr></thead>
          <tbody>
            {(all ? newest : newest.slice(0, TABLE_ROWS)).map((record) => {
              const flight = fromRecord(record, null);
              return (
                <tr key={`${record.date}${record.schedDep}`}>
                  <th scope="row">{dayText(record.date)}</th>
                  <td>{record.depDelay === null ? "" : clockText(record.schedDep, record.depDelay)}</td>
                  <td>{record.arrDelay === null ? "" : clockText(record.schedArr, record.arrDelay)}</td>
                  <td>{record.status === "flown" ? <Needle minutes={record.arrDelay} /> : null} {outcome(flight)}</td>
                  <td>{record.tail ?? ""}</td>
                  <td>{logged.has(flight.id) ? "In your log" : <button type="button" className="ft-link" aria-label={`Add ${flightCode(flight)} on ${dayText(record.date)} to your log`} onClick={() => void loadAircraft(record.tail).catch(() => null).then((plane) => onAdd(fromRecord(record, plane)))}>Add to log</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {newest.length > TABLE_ROWS ? <button type="button" className="ft-button ft-button-quiet" onClick={() => setAll(!all)}>{all ? `Show the last ${TABLE_ROWS}` : `Show all ${newest.length}`}</button> : null}
    </>
  );
}

async function loadHistory(key: string): Promise<FlightRecord[]> {
  const [code, months] = key.split("|");
  const loaded = await Promise.all(months.split(",").map((month) => loadMonth(keyToCode(code), month)));
  return loaded.flat().sort((a, b) => a.date.localeCompare(b.date) || a.schedDep.localeCompare(b.schedDep));
}

interface LookUpViewProps {
  reference: Reference;
  /** From the URL, such as "UA1741". */
  flight: string | null;
  onFlight: (flight: string) => void;
  logged: ReadonlySet<string>;
  onAdd: (flight: LoggedFlight) => void;
}

export function LookUpView({ reference, flight, onFlight, logged, onAdd }: LookUpViewProps) {
  const { airports, airlines } = reference;
  const code = flight ? parseFlightCode(flight, airlines) : null;
  const key = code ? `${code.carrier}${code.number}` : null;
  const [text, setText] = useState(code ? flightCode(code) : (flight ?? ""));
  const [problem, setProblem] = useState<string | null>(null);
  const [legIndex, setLegIndex] = useState<{ key: string | null; index: number }>({ key: null, index: 0 });
  const profile = useLoad(key, loadProfile);

  const summaries = profile.value?.summaries ?? [];
  const index = legIndex.key === key ? legIndex.index : 0;
  const summary = summaries[index] ?? null;
  const stops = summary ? [summary.from, summary.to] : (profile.value?.stops ?? []);
  const [from, to] = [airports.get(stops[0]) ?? null, airports.get(stops[stops.length - 1]) ?? null];
  // A regional partner flies under its own callsign, so UA 5938 on SkyWest is SKW5938 to a controller.
  const caller = code ? airlines.get(summary?.operator ?? code.carrier) ?? airlines.get(code.carrier) : null;
  const live = useLivePosition(code && caller && profile.value ? `${caller.icao}${code.number}` : null);
  const pair = [from, to].filter((airport): airport is Airport => airport !== null && /^[A-Z]{4}$/.test(airport.icao));
  const conditions = useLoad(pair.length ? pair.map((airport) => airport.icao).join(",") : null, loadConditions);

  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = parseFlightCode(text, airlines);
    setProblem(typed ? null : "Enter an airline code and number, such as UA 1741.");
    if (typed) onFlight(`${typed.carrier}${typed.number}`);
  }

  const airline = code ? (airlines.get(code.carrier)?.name ?? code.carrier) : "";
  return (
    <div className="ft-lookup">
      <form className="ft-form" onSubmit={submit} noValidate>
        <div className="ft-form-row" data-mode="lookup">
          <div className="ft-field"><label htmlFor="ft-lookup">Flight number</label><input id="ft-lookup" value={text} onChange={(event) => setText(event.target.value)} placeholder="UA 1741" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={10} /></div>
          <button type="submit" className="ft-button">Look up</button>
        </div>
        <div role="status">{problem ? <p className="ft-problem">{problem}</p> : null}</div>
      </form>

      {!code ? <p className="ft-empty">Look up a flight to see where it is now, how often it runs late, and each day it flew. The day by day record covers US domestic flights, and a live position needs a volunteer receiver within range of the plane.</p> : null}
      {code && profile.loading ? <p>Looking up {flightCode(code)}.</p> : null}
      {profile.failed ? <p className="ft-problem">The flight records didn&apos;t load. Check your connection and try again.</p> : null}
      {code && profile.value ? (
        <>
          <div className="ft-lookup-top">
            <div className="ft-lookup-facts">
              <h2>{flightCode(code)}{from && to ? `, ${from.city || from.name} to ${to.city || to.name}` : ""}</h2>
              <p>
                {airline}{summary && summary.operator !== code.carrier ? `, flown by ${airlines.get(summary.operator)?.name ?? summary.operator}` : ""}.
                {summary ? ` On ${dayText(summary.lastDate)} it was scheduled out at ${clockText(summary.schedDep)} and in at ${clockText(summary.schedArr)}${summary.schedMinutes ? `, ${duration(summary.schedMinutes)} gate to gate` : ""}. Check the airline for today's times.` : ""}
                {!summary && !stops.length ? " I don't have a route for this number." : ""}
              </p>
              {summaries.length > 1 ? (
                <div className="ft-switch" role="group" aria-label="Route">
                  {summaries.slice(0, 8).map((leg, i) => <button key={`${leg.from}${leg.to}`} type="button" aria-pressed={i === index} onClick={() => setLegIndex({ key, index: i })}>{leg.from} to {leg.to}</button>)}
                </div>
              ) : null}
              <section><h3>Right now</h3><LiveLine live={live} code={flightCode(code)} from={from} to={to} /></section>
              {pair.map((airport) => <Conditions key={airport.icao} airport={airport} failed={conditions.failed} conditions={conditions.value?.conditions[airport.icao] ?? null} />)}
            </div>
            {stops.length > 1 ? (
              <FlightMap
                airports={airports}
                routes={stops.slice(1).map((stop, i) => ({ from: stops[i], to: stop, count: 1 }))}
                plane={live?.position ?? null}
                label={`Map of the route from ${stops.join(" to ")}${live?.position ? " with the plane's position" : ""}`}
              />
            ) : null}
          </div>
          <section className="ft-lookup-record">
            <h2>Its record</h2>
            {summary ? (
              <>
                <p>
                  {recordSentence(summary)}
                  {summary.medianArrDelay !== null && summary.p90ArrDelay !== null ? ` Half of them were ${describeDelay(summary.medianArrDelay).toLowerCase()} or better, and one in ten was more than ${describeDelay(summary.p90ArrDelay).toLowerCase()}.` : ""}
                </p>
                <PastFlights key={`${key}${summary.from}${summary.to}`} code={code} summary={summary} logged={logged} onAdd={onAdd} />
              </>
            ) : (
              <p>There is no on-time record for {flightCode(code)}. The DOT publishes one for US domestic flights on the {Object.keys(COVERAGE.carriers).length} largest airlines, and a number needs at least five flights in the past year to get a record here.</p>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
