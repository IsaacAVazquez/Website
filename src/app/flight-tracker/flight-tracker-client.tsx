"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import sampleLog from "@/data/flightLogSample.json";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import { useIsClient } from "@/hooks/useIsClient";
import { useRouteSync } from "@/hooks/useRouteSync";
import { toLocalDateKey } from "@/lib/date-formatters";
import { downloadFile } from "@/lib/downloadFile";
import { exportCsv, importCsv } from "@/lib/flightLog/csv";
import { decodeLog, duration, FLIGHT_LOG_KEY, flightCode, mergeFlights, type LoggedFlight } from "@/lib/flightLog/log";
import { COVERAGE, fillable, fillFromRecords, loadReference, type Reference } from "@/lib/flightLog/reference";
import { computeStats } from "@/lib/flightLog/stats";
import { buildHref, readEnum, readParam, type SearchParamInput } from "@/lib/searchParams";
import { AddFlight } from "./AddFlight";
import { FlightMap } from "./FlightMap";
import { FlightRow } from "./FlightRow";
import { LookUpView } from "./LookUpView";
import { StatsView } from "./StatsView";
import { count, dayText } from "./parts";
import "./flight-tracker.css";

const ROUTE = "/flight-tracker";
const VIEWS = [["log", "Log"], ["stats", "Totals"], ["lookup", "Look up"]] as const;
type View = (typeof VIEWS)[number][0];
const SAMPLE = decodeLog(JSON.stringify(sampleLog));
const MAX_IMPORT_BYTES = 5_000_000;

function readState(params: SearchParamInput) {
  const year = readParam(params, "year");
  return {
    view: readEnum(params, "view", VIEWS.map(([id]) => id), "log"),
    year: year && /^\d{4}$/.test(year) ? year : null,
    flight: readParam(params, "flight")?.slice(0, 10) ?? null,
  };
}

export function FlightTrackerClient() {
  const isClient = useIsClient();
  const params = useSearchParams();
  const { view, year, flight: flightParam } = useMemo(() => readState(params), [params]);
  const hrefFor = (next: { view?: View; year?: string | null; flight?: string | null }) =>
    buildHref(ROUTE, { view, year, flight: flightParam, ...next }, { view: "log" }, params);
  const pushHref = useRouteSync(ROUTE, hrefFor({}));

  const [reference, setReference] = useState<Reference | null>(null);
  const [referenceFailed, setReferenceFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadReference().then((value) => live && setReference(value), () => live && setReferenceFailed(true));
    return () => { live = false; };
  }, []);

  const { value: log, update, status } = useBrowserRecord(FLIGHT_LOG_KEY, decodeLog);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; restore?: LoggedFlight[] } | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const tabs = useRef<Partial<Record<View, HTMLButtonElement | null>>>({});

  const isSample = log.length === 0;
  const flights = isSample ? SAMPLE : log;
  const today = isClient ? toLocalDateKey() : "";
  const years = useMemo(() => Array.from(new Set(flights.map((flight) => flight.date.slice(0, 4)))).sort().reverse(), [flights]);
  const { activeYear, inRange } = useMemo(() => {
    const matches = year ? flights.filter((flight) => flight.date.startsWith(year)) : [];
    return matches.length ? { activeYear: year, inRange: matches } : { activeYear: null, inRange: flights };
  }, [flights, year]);
  const stats = useMemo(() => (reference && today ? computeStats(inRange, reference, today) : null), [inRange, reference, today]);
  const routes = useMemo(() => inRange.filter((flight) => flight.status !== "cancelled").map(({ from, to }) => ({ from, to, count: 1 })), [inRange]);
  const logged = useMemo(() => new Set(log.map((flight) => flight.id)), [log]);
  const missing = useMemo(() => (reference ? fillable(log, reference.airports) : []), [log, reference]);
  const selected = inRange.find((flight) => flight.id === openId) ?? null;

  function add(incoming: LoggedFlight[]) {
    let added = 0;
    update((latest) => {
      const merged = mergeFlights(latest, incoming);
      added = merged.added;
      return merged.flights;
    });
    const [first] = incoming;
    setOpenId(first.id);
    setNotice({ text: added ? `Added ${flightCode(first)} on ${dayText(first.date)}.` : `${flightCode(first)} on ${dayText(first.date)} was already in your log, so I filled in anything it was missing.` });
    if (activeYear && !first.date.startsWith(activeYear)) pushHref(hrefFor({ year: null }));
  }

  function remove(removed: LoggedFlight[], text: string) {
    const ids = new Set(removed.map((flight) => flight.id));
    update((latest) => latest.filter((flight) => !ids.has(flight.id)));
    setOpenId(null);
    setNotice({ text, restore: removed });
  }

  async function fill(targets: LoggedFlight[], before = "") {
    try {
      const found = await fillFromRecords(targets, (done) => setProgress(`Checking the DOT records, ${done} of ${targets.length}.`));
      if (found.length) update((latest) => mergeFlights(latest, found.filter((flight) => latest.some((entry) => entry.id === flight.id))).flights);
      setNotice({ text: `${before}${found.length ? `Filled in ${count(found.length, "flight")} from the DOT records.` : "The DOT records had nothing to add."}${targets.length > found.length && found.length ? ` ${targets.length - found.length} had no match.` : ""}` });
    } catch {
      setNotice({ text: `${before}The DOT records didn't load, so nothing was filled in. Check your connection and try again.` });
    } finally {
      setProgress(null);
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !reference) return;
    if (file.size > MAX_IMPORT_BYTES) return setNotice({ text: "That file is over 5 MB, which is larger than a flight export should be." });
    const text = await file.text();
    input.value = "";
    const result = importCsv(text, reference);
    if (!result) return setNotice({ text: "I can't read that file. It needs to be a CSV export from Flighty, Flightradar24, or this page." });
    let added = 0;
    const latest = update((current) => {
      const merged = mergeFlights(current, result.flights);
      added = merged.added;
      return merged.flights;
    });
    const summary = `Read ${count(result.flights.length, "flight")} from ${result.format} and added ${added}. ${result.skipped.length ? `Left out ${count(result.skipped.length, "row")}. ${result.skipped.slice(0, 3).join(" ")} ` : ""}`;
    setNotice({ text: summary });
    const targets = fillable(latest, reference.airports);
    if (targets.length) await fill(targets, summary);
  }

  function onTabKey(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const [next] = VIEWS[(index + step + VIEWS.length) % VIEWS.length];
    pushHref(hrefFor({ view: next }));
    tabs.current[next]?.focus();
  }

  const yearFilter = years.length > 1 ? (
    <div className="ft-switch" role="group" aria-label="Year">
      {[null, ...years].map((value) => <button key={value ?? "all"} type="button" aria-pressed={activeYear === value} onClick={() => pushHref(hrefFor({ year: value }))}>{value ?? "All years"}</button>)}
    </div>
  ) : null;
  const sampleNote = isSample ? (
    <p className="ft-sample">This is a sample log made of real flights from the DOT records. Add one of yours and it goes away.</p>
  ) : null;
  const upcoming = inRange.filter((flight) => flight.date > today).reverse();
  const past = inRange.filter((flight) => flight.date <= today);

  const row = (flight: LoggedFlight) => reference && (
    <FlightRow
      key={flight.id} flight={flight} reference={reference} open={openId === flight.id}
      onToggle={() => setOpenId(openId === flight.id ? null : flight.id)}
      onChange={isSample ? undefined : (fields) => update((latest) => latest.map((entry) => (entry.id === flight.id ? { ...entry, ...fields } : entry)))}
      onRemove={isSample ? undefined : () => remove([flight], `Removed ${flightCode(flight)} on ${dayText(flight.date)}.`)}
      recordHref={flight.carrier && flight.number ? hrefFor({ view: "lookup", flight: `${flight.carrier}${flight.number}` }) : null}
      onRecord={pushHref}
    />
  );

  return (
    <div className="ft-root" data-view={view}>
      <header className="ft-head">
        <div>
          <h1>Flight Tracker</h1>
          <p>Log the flights you&apos;ve taken and let the federal on-time records fill in what happened on each one.</p>
        </div>
        <div className="ft-tabs" role="tablist" aria-label="Flight tracker views">
          {VIEWS.map(([id, text], index) => (
            <button
              key={id} type="button" role="tab" id={`ft-tab-${id}`} aria-selected={view === id} aria-controls="ft-panel" tabIndex={view === id ? 0 : -1}
              ref={(element) => { tabs.current[id] = element; }} onClick={() => pushHref(hrefFor({ view: id }))} onKeyDown={(event) => onTabKey(event, index)}
            >{text}</button>
          ))}
        </div>
      </header>

      <div id="ft-panel" role="tabpanel" aria-labelledby={`ft-tab-${view}`} className="ft-panel">
        {!reference || !isClient ? (
          <p className="ft-empty" role="status">{referenceFailed ? "The airport list didn't load. Check your connection and reload the page. Your log is safe." : "Opening your log."}</p>
        ) : view === "log" ? (
          <>
            <div className="ft-side">
              <AddFlight reference={reference} today={today} onAdd={add} />
              {sampleNote}
              <div role="status" aria-live="polite">
                {progress ? <p className="ft-notice">{progress}</p> : notice ? (
                  <p className="ft-notice">
                    {notice.text}
                    {notice.restore ? <button type="button" className="ft-link" onClick={() => { const flightsBack = notice.restore as LoggedFlight[]; update((latest) => mergeFlights(latest, flightsBack).flights); setNotice(null); }}>Undo</button> : null}
                  </p>
                ) : null}
                {status !== "persistent" ? <p className="ft-problem">Your browser is blocking storage, so this log only lasts until you close the tab. Export it to keep it.</p> : null}
              </div>
              {!progress && missing.length ? (
                <p className="ft-notice">
                  The DOT may have times or a plane for {count(missing.length, "flight")} in your log.
                  <button type="button" className="ft-link" onClick={() => void fill(missing)}>Check the records</button>
                </p>
              ) : null}
              {yearFilter}
              {stats ? <p className="ft-tally">{count(stats.taken.length, "flight")}, {count(stats.miles, "mile")}, {duration(stats.minutes)}</p> : null}
              {upcoming.length ? <><h2>Coming up</h2><ul className="ft-list">{upcoming.map(row)}</ul></> : null}
              {past.length ? <><h2>{isSample ? "Sample flights" : "Flown"}</h2><ul className="ft-list">{past.map(row)}</ul></> : null}
              <details className="ft-files">
                <summary>Import and export</summary>
                <p>Bring in the CSV that Flighty, Flightradar24, or this page exports. The file is read in your browser and isn&apos;t uploaded, and flights the DOT covers get filled in after.</p>
                <div className="ft-files-row">
                  <label className="ft-button ft-button-quiet">Import a CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => void importFile(event)} /></label>
                  {!isSample ? (
                    <>
                      <button type="button" className="ft-button ft-button-quiet" onClick={() => downloadFile(`flights-${today}.csv`, exportCsv(log), "text/csv")}>Export a CSV</button>
                      <button type="button" className="ft-button ft-button-quiet" onClick={() => remove(log, `Removed all ${count(log.length, "flight")}.`)}>Remove every flight</button>
                    </>
                  ) : null}
                </div>
              </details>
            </div>
            <FlightMap
              airports={reference.airports} routes={routes} selected={selected}
              label={`Map of ${count(routes.length, "flight")}${stats ? ` between ${stats.airports.length} airports` : ""}. The list beside it has each one.`}
            />
          </>
        ) : view === "stats" ? (
          <div className="ft-wide">
            {sampleNote}
            {yearFilter}
            {stats ? <StatsView stats={stats} airlineName={(code) => reference.airlines.get(code)?.name ?? code} /> : null}
          </div>
        ) : (
          <div className="ft-wide">
            {notice ? <p className="ft-notice" role="status">{notice.text}</p> : null}
            <LookUpView key={flightParam ?? ""} reference={reference} flight={flightParam} onFlight={(flight) => pushHref(hrefFor({ flight }))} logged={logged} onAdd={(flight) => add([flight])} />
          </div>
        )}
      </div>

      <p className="ft-source">
        Past flights come from the US Department of Transportation&apos;s on-time records, {COVERAGE.flights.toLocaleString("en-US")} domestic flights from {dayText(`${COVERAGE.months[0]}-01`)} through {dayText(COVERAGE.coveredThrough)}, which it publishes several weeks after a month ends. Live positions are from <a href="https://adsb.lol">adsb.lol</a> (ODbL), aircraft from <a href="https://github.com/Mictronics/aircraft-database">Mictronics</a> (ODC-By), routes from <a href="https://github.com/vradarserver/standing-data">Virtual Radar Server</a>, airports from <a href="https://ourairports.com">OurAirports</a>, coastlines from Natural Earth, delays from the FAA, and weather from the National Weather Service. There are no gates and no alerts here, since both need a paid feed. Your log is saved in this browser and nowhere else.
      </p>
    </div>
  );
}
