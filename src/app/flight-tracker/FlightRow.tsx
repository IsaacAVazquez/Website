"use client";

import { duration, flightCode, type LoggedFlight } from "@/lib/flightLog/log";
import { loadSummaries, type Reference } from "@/lib/flightLog/reference";
import type { FlightSummary } from "@/lib/flightLog/history";
import { scheduledMinutes } from "@/lib/flightLog/stats";
import { clockText, dayText, Needle, outcome, useLoad } from "./parts";

const CABINS = ["", "Economy", "Premium economy", "Business", "First"];
const REASONS = ["", "Leisure", "Business", "Crew", "Other"];

const loadRecord = (key: string): Promise<FlightSummary[]> => {
  const [carrier, number] = key.split(" ");
  return loadSummaries({ carrier, number: Number(number) });
};

/** "Of 312 flights that landed here, 61 were 15 or more minutes late." Every rate keeps its base. */
export function recordSentence(summary: FlightSummary): string {
  const landed = summary.scheduled - summary.cancelled - summary.diverted;
  const share = landed ? Math.round((summary.late / landed) * 100) : 0;
  return `Between ${dayText(summary.firstDate)} and ${dayText(summary.lastDate)}, ${flightCode(summary)} was scheduled ${summary.scheduled.toLocaleString("en-US")} times on this route. ${
    summary.cancelled ? `${summary.cancelled} ${summary.cancelled === 1 ? "was" : "were"} cancelled, and of` : "Of"
  } the ${landed.toLocaleString("en-US")} that landed, ${summary.late} (${share}%) came in 15 or more minutes late.`;
}

interface FlightRowProps {
  flight: LoggedFlight;
  reference: Reference;
  open: boolean;
  onToggle: () => void;
  /** Absent on the sample log, which can't be edited. */
  onChange?: (fields: Partial<Pick<LoggedFlight, "seat" | "cabin" | "reason" | "notes">>) => void;
  onRemove?: () => void;
  recordHref: string | null;
  onRecord: (href: string) => void;
}

export function FlightRow({ flight, reference, open, onToggle, onChange, onRemove, recordHref, onRecord }: FlightRowProps) {
  const { airports, airlines } = reference;
  const from = airports.get(flight.from);
  const to = airports.get(flight.to);
  const late = flight.status !== "flown" || (flight.arrDelay ?? 0) >= 15;
  const record = useLoad(open && recordHref ? `${flight.carrier} ${flight.number}` : null, loadRecord);
  const summary = record.value?.find((entry) => entry.from === flight.from && entry.to === flight.to) ?? null;
  const minutes = from && to ? scheduledMinutes(flight, from, to) : flight.schedMinutes;
  const operator = flight.operator && flight.operator !== flight.carrier ? (airlines.get(flight.operator)?.name ?? flight.operator) : null;
  const panel = `ft-flight-${flight.id}`;

  return (
    <li className="ft-row" data-open={open || undefined}>
      <button type="button" className="ft-row-head" aria-expanded={open} aria-controls={panel} onClick={onToggle}>
        <span className="ft-row-route">{flight.from} <span className="ft-row-to">to</span> {flight.to}</span>
        <span className="ft-row-date">{dayText(flight.date)}</span>
        <span className="ft-row-meta">{flightCode(flight)}{flight.aircraft ? `, ${flight.aircraft}` : ""}</span>
        <span className="ft-row-outcome" data-late={late || undefined}>
          {flight.status === "flown" && flight.arrDelay !== null ? <Needle minutes={flight.arrDelay} /> : null}
          <span>{flight.status === "flown" && flight.arrDelay === null ? "" : outcome(flight)}</span>
        </span>
      </button>
      {open ? (
        <div className="ft-detail" id={panel}>
          <table>
            <thead><tr><td /><th scope="col">Departure, {from?.city || flight.from}</th><th scope="col">Arrival, {to?.city || flight.to}</th></tr></thead>
            <tbody>
              <tr><th scope="row">Scheduled</th><td>{flight.schedDep ? clockText(flight.schedDep) : "Unknown"}</td><td>{flight.schedArr ? clockText(flight.schedArr) : "Unknown"}</td></tr>
              {flight.status === "flown" && (flight.depDelay !== null || flight.arrDelay !== null) ? (
                <tr>
                  <th scope="row">Actual</th>
                  <td>{flight.schedDep && flight.depDelay !== null ? clockText(flight.schedDep, flight.depDelay) : "Unknown"}</td>
                  <td>{flight.schedArr && flight.arrDelay !== null ? clockText(flight.schedArr, flight.arrDelay) : "Unknown"}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
          <p>
            {flight.status === "cancelled"
              ? `Cancelled${flight.cause ? `. The airline reported the cause as ${flight.cause === "airline" ? "its own operation" : flight.cause}` : ""}.`
              : [
                  minutes ? `Scheduled for ${duration(minutes)}.` : "",
                  flight.status === "diverted" ? `${outcome(flight)}${flight.arrDelay !== null ? `, then reached ${flight.to} ${duration(flight.arrDelay)} late` : ""}.` : "",
                  flight.cause && flight.status === "flown" ? `The largest reported cause of the delay was ${flight.cause === "airline" ? "the airline's own operation" : flight.cause === "late inbound plane" ? "the plane arriving late from its last flight" : flight.cause}.` : "",
                  flight.tail ? `The plane was ${flight.tail}${flight.built ? `, built in ${flight.built}` : ""}${operator ? `, flown by ${operator}` : ""}.` : "",
                ].filter(Boolean).join(" ")}
          </p>
          {recordHref && (summary || record.loading) ? (
            <p className="ft-record">{summary ? recordSentence(summary) : "Checking how this flight usually runs."}</p>
          ) : null}
          {recordHref ? (
            <a className="ft-link" href={recordHref} onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              onRecord(recordHref);
            }}>Look up {flightCode(flight)}</a>
          ) : null}
          {onChange && onRemove ? (
            <>
              <div className="ft-form-row" data-mode="detail">
                <div className="ft-field"><label htmlFor={`${panel}-seat`}>Seat</label><input id={`${panel}-seat`} value={flight.seat} maxLength={12} autoComplete="off" onChange={(event) => onChange({ seat: event.target.value })} /></div>
                <div className="ft-field"><label htmlFor={`${panel}-cabin`}>Cabin</label>
                  <select id={`${panel}-cabin`} value={flight.cabin} onChange={(event) => onChange({ cabin: event.target.value })}>
                    {(CABINS.includes(flight.cabin) ? CABINS : [...CABINS, flight.cabin]).map((value) => <option key={value} value={value}>{value || "Not set"}</option>)}
                  </select></div>
                <div className="ft-field"><label htmlFor={`${panel}-reason`}>Reason</label>
                  <select id={`${panel}-reason`} value={flight.reason} onChange={(event) => onChange({ reason: event.target.value })}>
                    {(REASONS.includes(flight.reason) ? REASONS : [...REASONS, flight.reason]).map((value) => <option key={value} value={value}>{value || "Not set"}</option>)}
                  </select></div>
              </div>
              <div className="ft-field"><label htmlFor={`${panel}-notes`}>Notes</label><textarea id={`${panel}-notes`} rows={2} maxLength={2000} value={flight.notes} onChange={(event) => onChange({ notes: event.target.value })} /></div>
              {/* Safari doesn't focus a clicked button, and what takes this one's place takes its focus too. */}
              <button type="button" className="ft-button ft-button-quiet" onClick={(event) => { event.currentTarget.focus(); onRemove(); }}>Remove flight</button>
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
