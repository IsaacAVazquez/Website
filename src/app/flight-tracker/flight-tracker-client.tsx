"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import { ConfirmRemove } from "@/components/ui/ConfirmRemove";
import sampleLog from "@/data/flightLogSample.json";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import { useIsClient } from "@/hooks/useIsClient";
import { useRouteSync } from "@/hooks/useRouteSync";
import { toLocalDateKey } from "@/lib/date-formatters";
import { downloadFile } from "@/lib/downloadFile";
import { exportCsv, importCsv } from "@/lib/flightLog/csv";
import { decodeLog, duration, FLIGHT_LOG_KEY, flightCode, mergeFlights, type LoggedFlight } from "@/lib/flightLog/log";
import { COVERAGE, fillable, fillFromRecords, loadReference, type Reference } from "@/lib/flightLog/reference";
import { computeStats, hasLeft } from "@/lib/flightLog/stats";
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
/** To the minute, so the totals aren't worked out again on every render. */
const thisMinute = () => Math.floor(Date.now() / 60_000) * 60_000;

/** A result prints beside the control it came from. "row" is the place in the list that a removed flight left. */
type Place = "add" | "files" | "row";
interface Notice { text: string; restore?: LoggedFlight[] }
type Notices = Partial<Record<Place, Notice>>;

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
  const [notices, setNotices] = useState<Notices>({});
  const [filling, setFilling] = useState(false);
  const [said, setSaid] = useState("");
  const tabs = useRef<Partial<Record<View, HTMLButtonElement | null>>>({});
  const places = useRef<Partial<Record<Place, HTMLElement | null>>>({});

  const isSample = log.length === 0;
  const flights = isSample ? SAMPLE : log;
  const now = isClient ? thisMinute() : 0;
  const years = useMemo(() => Array.from(new Set(flights.map((flight) => flight.date.slice(0, 4)))).sort().reverse(), [flights]);
  const { activeYear, inRange } = useMemo(() => {
    const matches = year ? flights.filter((flight) => flight.date.startsWith(year)) : [];
    return matches.length ? { activeYear: year, inRange: matches } : { activeYear: null, inRange: flights };
  }, [flights, year]);
  const stats = useMemo(() => (reference && now ? computeStats(inRange, reference, now) : null), [inRange, reference, now]);
  const routes = useMemo(() => inRange.filter((flight) => flight.status !== "cancelled").map(({ from, to }) => ({ from, to, count: 1 })), [inRange]);
  const logged = useMemo(() => new Set(log.map((flight) => flight.id)), [log]);
  const missing = useMemo(() => (reference ? fillable(log, reference.airports) : []), [log, reference]);
  const selected = inRange.find((flight) => flight.id === openId) ?? null;

  /**
   * Prints a result and brings it into view. If the change took the pressed button off the page,
   * the result gets its focus. It replaces the other results unless they're passed as `others`.
   */
  function say(place: Place, notice: Notice, others: Notices = {}) {
    flushSync(() => {
      setNotices({ ...others, [place]: notice });
      // "add" and "files" are status elements themselves, and the look up shows neither.
      setSaid(place === "row" || view === "lookup" ? notice.text : "");
    });
    const box = places.current[place];
    // Safari doesn't focus a pressed button, so there the focus is on main around it.
    if (document.activeElement === document.body || document.activeElement?.tagName === "MAIN") box?.focus({ preventScroll: true });
    // At once after "Remove every flight", since Safari drops a smooth scroll when the page gets shorter.
    box?.scrollIntoView?.({ block: place === "add" ? "nearest" : "center", behavior: place === "files" ? "instant" : "auto" });
  }

  function add(incoming: LoggedFlight[]) {
    let added = 0;
    update((latest) => {
      const merged = mergeFlights(latest, incoming);
      added = merged.added;
      return merged.flights;
    });
    const [first] = incoming;
    setOpenId(first.id);
    say("add", { text: added ? `Added ${flightCode(first)} on ${dayText(first.date)}.` : `${flightCode(first)} on ${dayText(first.date)} was already in your log, so I filled in anything it was missing.` });
    if (activeYear && !first.date.startsWith(activeYear)) pushHref(hrefFor({ year: null }));
  }

  function remove(removed: LoggedFlight[], place: Place, text: string) {
    const ids = new Set(removed.map((flight) => flight.id));
    update((latest) => latest.filter((flight) => !ids.has(flight.id)));
    setOpenId(null);
    say(place, { text, restore: removed });
  }

  function undo(place: Place, flightsBack: LoggedFlight[]) {
    update((latest) => mergeFlights(latest, flightsBack).flights);
    if (place !== "row") return say(place, { text: `Put back ${count(flightsBack.length, "flight")}.` });
    flushSync(() => {
      setNotices({});
      setSaid("");
    });
    const row = document.querySelector<HTMLElement>(`[aria-controls="ft-flight-${flightsBack[0].id}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "center" });
  }

  function exportLog() {
    const name = `flights-${toLocalDateKey()}.csv`;
    downloadFile(name, exportCsv(log), "text/csv");
    // The log is as it was, so an Undo in the list stays there.
    say("files", { text: `Exported ${count(log.length, "flight")} as ${name}.` }, notices);
  }

  async function fill(targets: LoggedFlight[], place: Place, before = "") {
    // An Undo printed in the same place since then outranks how the check is going.
    const tell = (text: string) => setNotices((all) => (all[place]?.restore ? all : { ...all, [place]: { text } }));
    setFilling(true);
    if (!before) say(place, { text: `Checking the DOT records, 0 of ${targets.length}.` }, notices);
    try {
      const found = await fillFromRecords(targets, (done) => tell(`Checking the DOT records, ${done} of ${targets.length}.`));
      if (found.length) update((latest) => mergeFlights(latest, found.filter((flight) => latest.some((entry) => entry.id === flight.id))).flights);
      tell(`${before}${found.length ? `Filled in ${count(found.length, "flight")} from the DOT records.` : "The DOT records had nothing to add."}${targets.length > found.length && found.length ? ` ${targets.length - found.length} had no match.` : ""}`);
    } catch {
      tell(`${before}The DOT records didn't load, so nothing was filled in. Check your connection and try again.`);
    } finally {
      setFilling(false);
    }
  }

  /** The log is as it was, so an Undo stays, in the list or here, and this says what it puts back. */
  function refuse(text: string) {
    const restore = notices.files?.restore;
    say("files", { text: restore ? `${text} Undo still puts back ${count(restore.length, "flight")}.` : text, restore }, notices);
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !reference) return;
    // Emptied at once, since the browser ignores a second pick of the file the field still holds.
    input.value = "";
    if (file.size > MAX_IMPORT_BYTES) return refuse("That file is over 5 MB, which is larger than a flight export should be.");
    const result = importCsv(await file.text().catch(() => ""), reference);
    if (!result) return refuse("I can't read that file. It needs to be a CSV export from Flighty, Flightradar24, or this page.");
    let added = 0;
    const latest = update((current) => {
      const merged = mergeFlights(current, result.flights);
      added = merged.added;
      return merged.flights;
    });
    const summary = `Read ${count(result.flights.length, "flight")} from ${result.format} and added ${added}. ${result.skipped.length ? `Left out ${count(result.skipped.length, "row")}. ${result.skipped.slice(0, 3).join(" ")} ` : ""}`;
    say("files", { text: summary });
    const targets = fillable(latest, reference.airports);
    if (targets.length) await fill(targets, "files", summary);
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
  // A removed flight holds its place in the list, with its Undo, until the log changes again.
  const gone = notices.row?.restore?.find((flight) => !logged.has(flight.id) && (!activeYear || flight.date.startsWith(activeYear)));
  const listed = gone ? mergeFlights(inRange, [gone]).flights : inRange;
  const left = (flight: LoggedFlight) => reference !== null && hasLeft(flight, reference.airports, now);
  const upcoming = listed.filter((flight) => !left(flight)).reverse();
  const past = listed.filter(left);

  const printed = (place: Place) => {
    const notice = notices[place];
    if (!notice) return null;
    const { text, restore } = notice;
    return (
      <p className="ft-notice">
        {text}
        {restore ? <button type="button" className="ft-link" onClick={() => undo(place, restore)}>Undo</button> : null}
      </p>
    );
  };

  const row = (flight: LoggedFlight) => reference && (flight.id === gone?.id ? (
    <li key={flight.id} className="ft-gone" tabIndex={-1} ref={(element) => { places.current.row = element; }}>{printed("row")}</li>
  ) : (
    <FlightRow
      key={flight.id} flight={flight} reference={reference} open={openId === flight.id}
      onToggle={() => setOpenId(openId === flight.id ? null : flight.id)}
      onChange={isSample ? undefined : (fields) => update((latest) => latest.map((entry) => (entry.id === flight.id ? { ...entry, ...fields } : entry)))}
      onRemove={isSample ? undefined : () => remove([flight], "row", `Removed ${flightCode(flight)} on ${dayText(flight.date)}.`)}
      recordHref={flight.carrier && flight.number ? hrefFor({ view: "lookup", flight: `${flight.carrier}${flight.number}` }) : null}
      onRecord={(href) => {
        // At once and before the list goes, since Safari drops a smooth scroll when the page gets shorter.
        tabs.current.lookup?.focus({ preventScroll: true });
        tabs.current.lookup?.scrollIntoView?.({ block: "center", behavior: "instant" });
        pushHref(href);
      }}
    />
  ));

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

      {/* What the look up and a removed flight print comes and goes with the page around it, so this reads it out. */}
      <p className="sr-only" role="status">{said}</p>

      <div id="ft-panel" role="tabpanel" aria-labelledby={`ft-tab-${view}`} className="ft-panel">
        {!reference || !isClient ? (
          <p className="ft-empty" role="status">{referenceFailed ? "The airport list didn't load. Check your connection and reload the page. Your log is safe." : "Opening your log."}</p>
        ) : view === "log" ? (
          <>
            {/* A result under the list is scrolled to, and that needs every row at its real height. */}
            <div className="ft-side" data-drawn={notices.files ? true : undefined}>
              <AddFlight reference={reference} now={now} onAdd={add} />
              {sampleNote}
              <div role="status" aria-live="polite" tabIndex={-1} ref={(element) => { places.current.add = element; }}>
                {printed("add")}
                {status !== "persistent" ? <p className="ft-problem">Your browser is blocking storage, so this log only lasts until you close the tab. Export it to keep it.</p> : null}
              </div>
              {!filling && missing.length ? (
                <p className="ft-notice">
                  The DOT may have times or a plane for {count(missing.length, "flight")} in your log.
                  <button type="button" className="ft-link" onClick={() => void fill(missing, "add")}>Check the records</button>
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
                      <button type="button" className="ft-button ft-button-quiet" onClick={exportLog}>Export a CSV</button>
                      <ConfirmRemove name="every flight" printName className="ft-button ft-button-quiet" onConfirm={() => remove(log, "files", `Removed ${log.length > 1 ? "all " : ""}${count(log.length, "flight")}.`)} />
                    </>
                  ) : null}
                </div>
                <div role="status" aria-live="polite" tabIndex={-1} ref={(element) => { places.current.files = element; }}>{printed("files")}</div>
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
            <LookUpView reference={reference} flight={flightParam} onFlight={(flight) => pushHref(hrefFor({ flight }))} logged={logged} onAdd={(flight) => add([flight])} onSay={setSaid} />
          </div>
        )}
      </div>

      <p className="ft-source">
        Past flights come from the US Department of Transportation&apos;s on-time records, {COVERAGE.flights.toLocaleString("en-US")} domestic flights from {dayText(`${COVERAGE.months[0]}-01`)} through {dayText(COVERAGE.coveredThrough)}, which it publishes several weeks after a month ends. Live positions are from <a href="https://adsb.lol">adsb.lol</a> (ODbL), aircraft from <a href="https://github.com/Mictronics/aircraft-database">Mictronics</a> (ODC-By), routes from <a href="https://github.com/vradarserver/standing-data">Virtual Radar Server</a>, airports from <a href="https://ourairports.com">OurAirports</a>, coastlines from Natural Earth, delays from the FAA, and weather from the National Weather Service. There are no gates and no alerts here, since both need a paid feed.{status === "persistent" ? " Your log is saved in this browser and nowhere else." : null}
      </p>
    </div>
  );
}
