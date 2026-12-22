"use client";

import { useState, type FormEvent } from "react";
import { isLocalDateKey } from "@/lib/date-formatters";
import { flightCode, makeFlight, type LoggedFlight } from "@/lib/flightLog/log";
import { COVERAGE, findByNumber, findByRoute, loadRoute, loadSummaries, parseFlightCode, type FlightCode, type Reference } from "@/lib/flightLog/reference";
import { AirportField, airportFrom, clockText, dayText, outcome } from "./parts";

interface AddFlightProps {
  reference: Reference;
  today: string;
  onAdd: (flights: LoggedFlight[]) => void;
}

type Mode = "number" | "route";
interface Manual { code: FlightCode | null; from: string; to: string; dep: string; arr: string; why: string }

export function AddFlight({ reference, today, onAdd }: AddFlightProps) {
  const { airports, airlines } = reference;
  const [mode, setMode] = useState<Mode>("number");
  const [flight, setFlight] = useState("");
  const [date, setDate] = useState("");
  const [carrier, setCarrier] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [choices, setChoices] = useState<LoggedFlight[] | null>(null);
  const [manual, setManual] = useState<Manual | null>(null);
  const [tried, setTried] = useState(false);

  function clear() {
    setProblem(null);
    setChoices(null);
    setManual(null);
    setTried(false);
  }

  function add(flights: LoggedFlight[]) {
    onAdd(flights);
    clear();
    setFlight("");
  }

  /** The form for a flight the records don't have, started from the last schedule or the route table. */
  async function byHand(code: FlightCode) {
    const [[last], stops] = await Promise.all([
      loadSummaries(code).catch(() => []),
      loadRoute(code).catch((): string[] => []),
    ]);
    const known = last ? { from: last.from, to: last.to, dep: last.schedDep, arr: last.schedArr } : { from: stops[0] ?? "", to: stops[1] ?? "", dep: "", arr: "" };
    const month = date.slice(0, 7);
    const why = !(code.carrier in COVERAGE.carriers)
      ? `The DOT records don't include ${airlines.get(code.carrier)?.name ?? code.carrier}.`
      : date > COVERAGE.coveredThrough
        ? `The DOT has published through ${dayText(COVERAGE.coveredThrough)}, so this flight isn't in yet.${last ? ` These times are from ${dayText(last.lastDate)} and can have changed. Once its month is out, the log can fill in what happened.` : ""}`
        : month < COVERAGE.months[0]
          ? `The records here start in ${dayText(`${COVERAGE.months[0]}-01`)}.`
          : `The DOT has no ${flightCode(code)} on ${dayText(date)}. It covers flights inside the US only.`;
    setManual({ code, ...known, why });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    clear();
    if (!isLocalDateKey(date)) return setProblem("Pick the day the flight left.");
    if (date < "1930-01-01") return setProblem("That year looks mistyped.");
    setBusy(true);
    try {
      if (mode === "number") {
        const code = parseFlightCode(flight, airlines);
        if (!code) return setProblem("Enter an airline code and number, such as UA 1741.");
        const found = await findByNumber(code, date);
        if (found.length === 1) add(found);
        else if (found.length) setChoices(found);
        else await byHand(code);
      } else {
        const [start, end] = [airportFrom(from, airports), airportFrom(to, airports)];
        if (!carrier) return setProblem("Pick the airline.");
        if (!start || !end) { setTried(true); return setProblem("Pick both airports."); }
        const found = await findByRoute(carrier, start, end, date);
        if (found.length) setChoices(found);
        else setProblem(
          date > COVERAGE.coveredThrough || date.slice(0, 7) < COVERAGE.months[0]
            ? `The records here run from ${dayText(`${COVERAGE.months[0]}-01`)} through ${dayText(COVERAGE.coveredThrough)}.`
            : `The DOT has no ${airlines.get(carrier)?.name ?? carrier} flight from ${start} to ${end} that day. Check the airline that sold the ticket, or try the day before.`,
        );
      }
    } catch {
      setProblem("The flight records didn't load. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function addManual(event: FormEvent) {
    event.preventDefault();
    if (!manual) return;
    const [start, end] = [airportFrom(manual.from, airports), airportFrom(manual.to, airports)];
    if (!start || !end || start === end) {
      setTried(true);
      return setProblem(start && start === end ? "The two airports are the same." : "Pick both airports.");
    }
    add([makeFlight({
      date, from: start, to: end, carrier: manual.code?.carrier ?? "", number: manual.code?.number ?? null,
      schedDep: manual.dep || null, schedArr: manual.arr || null, source: "manual",
    })]);
  }

  return (
    <section className="ft-add" aria-label="Add a flight">
      <form onSubmit={submit} className="ft-form" noValidate>
        <div className="ft-switch" role="group" aria-label="Find the flight by">
          {([["number", "By flight number"], ["route", "By route"]] as const).map(([value, text]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => { setMode(value); clear(); }}>{text}</button>
          ))}
        </div>
        <div className="ft-form-row" data-mode={mode}>
          {mode === "number" ? (
            <div className="ft-field">
              <label htmlFor="ft-number">Flight number</label>
              <input id="ft-number" value={flight} onChange={(event) => setFlight(event.target.value)} placeholder="UA 1741" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={10} />
            </div>
          ) : (
            <>
              <div className="ft-field ft-field-wide">
                <label htmlFor="ft-airline">Airline on the ticket</label>
                <select id="ft-airline" value={carrier} onChange={(event) => setCarrier(event.target.value)}>
                  <option value="">Pick one</option>
                  {Object.keys(COVERAGE.carriers).map((code) => <option key={code} value={code}>{airlines.get(code)?.name ?? code}</option>)}
                </select>
              </div>
              <AirportField label="From" value={from} onChange={setFrom} airports={airports} invalid={tried && !airportFrom(from, airports)} />
              <AirportField label="To" value={to} onChange={setTo} airports={airports} invalid={tried && !airportFrom(to, airports)} />
            </>
          )}
          <div className="ft-field">
            <label htmlFor="ft-date">Date it left</label>
            <input id="ft-date" type="date" value={date} min="1930-01-01" onChange={(event) => setDate(event.target.value)} />
          </div>
          <button type="submit" className="ft-button" disabled={busy}>{busy ? "Looking" : mode === "number" ? "Add flight" : "Find flights"}</button>
        </div>
      </form>

      <div role="status" aria-live="polite">
        {problem ? <p className="ft-problem">{problem}</p> : null}
        {choices ? (
          <div className="ft-choices">
            <p>{choices.length === 1 ? "One flight matches." : `${choices.length} flights match. Add the one you were on.`}</p>
            <ul>
              {choices.map((choice) => (
                <li key={choice.id}>
                  <span><strong>{flightCode(choice)}</strong> {choice.from} to {choice.to}<br />{clockText(choice.schedDep as string)} to {clockText(choice.schedArr as string)}, {outcome(choice).toLowerCase()}</span>
                  <button type="button" className="ft-button ft-button-quiet" onClick={() => add([choice])}>Add</button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {manual ? <p className="ft-why">{manual.why} You can add it by hand.</p> : null}
      </div>
      {manual ? (
        <form onSubmit={addManual} className="ft-form" noValidate>
          <div className="ft-form-row" data-mode="hand">
            <AirportField label="From" value={manual.from} onChange={(value) => setManual({ ...manual, from: value })} airports={airports} invalid={tried && !airportFrom(manual.from, airports)} />
            <AirportField label="To" value={manual.to} onChange={(value) => setManual({ ...manual, to: value })} airports={airports} invalid={tried && !airportFrom(manual.to, airports)} />
            <div className="ft-field"><label htmlFor="ft-dep">Scheduled departure</label><input id="ft-dep" type="time" value={manual.dep} onChange={(event) => setManual({ ...manual, dep: event.target.value })} /></div>
            <div className="ft-field"><label htmlFor="ft-arr">Scheduled arrival</label><input id="ft-arr" type="time" value={manual.arr} onChange={(event) => setManual({ ...manual, arr: event.target.value })} /></div>
            <button type="submit" className="ft-button">Add {manual.code ? flightCode(manual.code) : "flight"}{date > today ? " as upcoming" : ""}</button>
            <button type="button" className="ft-button ft-button-quiet" onClick={clear}>Cancel</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
