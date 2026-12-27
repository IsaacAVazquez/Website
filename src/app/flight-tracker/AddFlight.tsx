"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isLocalDateKey } from "@/lib/date-formatters";
import { flightCode, makeFlight, type LoggedFlight } from "@/lib/flightLog/log";
import { COVERAGE, findByNumber, findByRoute, loadRoute, loadSummaries, parseFlightCode, type FlightCode, type Reference } from "@/lib/flightLog/reference";
import { hasLeft } from "@/lib/flightLog/stats";
import { AirportField, airportFrom, clockText, dayText, outcome } from "./parts";

interface AddFlightProps {
  reference: Reference;
  now: number;
  onAdd: (flights: LoggedFlight[]) => void;
}

type Mode = "number" | "route";
interface Manual { code: FlightCode | null; from: string; to: string; dep: string; arr: string; why: string }

export function AddFlight({ reference, now, onAdd }: AddFlightProps) {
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
  const find = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLDivElement>(null);

  // A lookup can add a single match directly. Ignore its result after an edit
  // or leaving the log, even if the next search has the same inputs.
  const revision = useRef(0);
  useEffect(() => () => { revision.current++; }, []);

  const dateProblem = !isLocalDateKey(date) ? "Pick the day the flight left." : date < "1930-01-01" ? "That year looks mistyped." : null;

  function clear(dateChanged = false) {
    revision.current++;
    setBusy(false);
    setProblem(null);
    setChoices(null);
    // A corrected date keeps the hand-entered airports and times, but the
    // explanation of why the original date had no match no longer applies.
    setManual((draft) => dateChanged && draft ? { ...draft, why: "" } : null);
    setTried(false);
  }

  function add(flights: LoggedFlight[]) {
    clear();
    setFlight("");
    onAdd(flights);
  }

  /** A press on the button moves on to what it found. Enter in a field keeps its place there. */
  const moveOn = () => { if (document.activeElement === find.current) answer.current?.focus({ preventScroll: true }); };

  function offer(flights: LoggedFlight[]) {
    setChoices(flights);
    moveOn();
  }

  /** The form for a flight the records don't have, started from the last schedule or the route table. */
  async function byHand(code: FlightCode, request: number) {
    const [[last], stops] = await Promise.all([
      loadSummaries(code).catch(() => []),
      loadRoute(code).catch((): string[] => []),
    ]);
    if (request !== revision.current) return;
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
    moveOn();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    clear();
    if (dateProblem) return setProblem(dateProblem);
    const request = revision.current;
    setBusy(true);
    try {
      if (mode === "number") {
        const code = parseFlightCode(flight, airlines);
        if (!code) return setProblem("Enter an airline code and number, such as UA 1741.");
        const found = await findByNumber(code, date);
        if (request !== revision.current) return;
        if (found.length === 1) add(found);
        else if (found.length) offer(found);
        else await byHand(code, request);
      } else {
        const [start, end] = [airportFrom(from, airports), airportFrom(to, airports)];
        if (!carrier) return setProblem("Pick the airline.");
        if (!start || !end) { setTried(true); return setProblem("Pick both airports."); }
        const found = await findByRoute(carrier, start, end, date);
        if (request !== revision.current) return;
        if (found.length) offer(found);
        else setProblem(
          date > COVERAGE.coveredThrough || date.slice(0, 7) < COVERAGE.months[0]
            ? `The records here run from ${dayText(`${COVERAGE.months[0]}-01`)} through ${dayText(COVERAGE.coveredThrough)}.`
            : `The DOT has no ${airlines.get(carrier)?.name ?? carrier} flight from ${start} to ${end} that day. Check the airline that sold the ticket, or try the day before.`,
        );
      }
    } catch {
      if (request !== revision.current) return;
      setProblem("The flight records didn't load. Check your connection and try again.");
    } finally {
      if (request === revision.current) setBusy(false);
    }
  }

  function addManual(event: FormEvent) {
    event.preventDefault();
    if (!manual) return;
    if (dateProblem) return setProblem(dateProblem);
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

  const upcoming = manual && date && !hasLeft({ date, from: airportFrom(manual.from, airports) ?? "", schedDep: manual.dep || null }, airports, now);
  return (
    <section className="ft-add" aria-label="Add a flight">
      <form
        onSubmit={submit}
        onChange={(event) => clear(event.target instanceof HTMLInputElement && event.target.type === "date")}
        className="ft-form"
        noValidate
      >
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
          <button ref={find} type="submit" className="ft-button" aria-disabled={busy || undefined}>{busy ? "Looking" : mode === "number" ? "Add flight" : "Find flights"}</button>
        </div>
      </form>

      <div ref={answer} role="status" aria-live="polite" tabIndex={-1}>
        {problem ? <p className="ft-problem">{problem}</p> : null}
        {choices ? (
          <div className="ft-choices">
            <p>{choices.length === 1 ? "One flight matches." : `${choices.length} flights match. Add the one you were on.`}</p>
            <ul>
              {choices.map((choice) => (
                <li key={choice.id}>
                  <span><strong>{flightCode(choice)}</strong> {choice.from} to {choice.to}<br />{clockText(choice.schedDep as string)} to {clockText(choice.schedArr as string)}, {outcome(choice).toLowerCase()}</span>
                  <button type="button" className="ft-button ft-button-quiet" aria-label={`Add ${flightCode(choice)}, ${choice.from} to ${choice.to}`} onClick={() => add([choice])}>Add</button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {manual?.why ? <p className="ft-why">{manual.why} You can add it by hand.</p> : null}
      </div>
      {manual ? (
        <form onSubmit={addManual} className="ft-form" noValidate>
          <div className="ft-form-row" data-mode="hand">
            <AirportField label="From" value={manual.from} onChange={(value) => setManual({ ...manual, from: value })} airports={airports} invalid={tried && !airportFrom(manual.from, airports)} />
            <AirportField label="To" value={manual.to} onChange={(value) => setManual({ ...manual, to: value })} airports={airports} invalid={tried && !airportFrom(manual.to, airports)} />
            <div className="ft-field"><label htmlFor="ft-dep">Scheduled departure</label><input id="ft-dep" type="time" value={manual.dep} onChange={(event) => setManual({ ...manual, dep: event.target.value })} /></div>
            <div className="ft-field"><label htmlFor="ft-arr">Scheduled arrival</label><input id="ft-arr" type="time" value={manual.arr} onChange={(event) => setManual({ ...manual, arr: event.target.value })} /></div>
            <button type="submit" className="ft-button">Add {manual.code ? flightCode(manual.code) : "flight"}{upcoming ? " as upcoming" : ""}</button>
            <button type="button" className="ft-button ft-button-quiet" onClick={() => { find.current?.focus(); clear(); }}>Cancel</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
