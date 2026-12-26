"use client";

import { useEffect, useId, useState } from "react";
import { formatShortUtcDate } from "@/lib/date-formatters";
import { describeDelay, type LoggedFlight } from "@/lib/flightLog/log";
import type { Airport, Reference } from "@/lib/flightLog/reference";
import { toClock } from "@/lib/flightLog/history";

/** "8:05 AM" from "08:05", moved by a delay when one is given. */
export function clockText(time: string, delay = 0): string {
  const [hours, minutes] = time.split(":").map(Number);
  const [h, m] = toClock(hours * 60 + minutes + delay).split(":");
  return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? "AM" : "PM"}`;
}

export const dayText = (date: string) => formatShortUtcDate(date);
export const count = (value: number, noun: string) => `${Math.round(value).toLocaleString("en-US")} ${noun}${Math.round(value) === 1 ? "" : "s"}`;

export function outcome(flight: LoggedFlight): string {
  if (flight.status === "cancelled") return "Cancelled";
  if (flight.status === "diverted") return flight.divertedTo ? `Diverted to ${flight.divertedTo}` : "Diverted";
  return describeDelay(flight.arrDelay);
}

/**
 * A course deviation needle, the cockpit gauge that shows how far left or right
 * of the course a plane is. Here left is early, right is late, and each dot is
 * 15 minutes, with an hour at full scale.
 */
export function Needle({ minutes }: { minutes: number | null }) {
  const offset = minutes === null ? null : Math.max(-1, Math.min(1, minutes / 60)) * 36;
  return (
    <svg className="ft-needle" width="84" height="18" viewBox="-42 -9 84 18" aria-hidden="true">
      {[-36, -27, -18, -9, 9, 18, 27, 36].map((x) => <circle key={x} cx={x} cy="0" r="1.5" />)}
      <path d="M0 -4 V4" className="ft-needle-center" />
      {offset === null ? null : <path d={`M${offset} -8 V8`} className="ft-needle-hand" data-late={minutes !== null && minutes >= 15 ? "" : undefined} />}
    </svg>
  );
}

/**
 * Loads on a key and drops an answer that a newer key has replaced. Raising `attempt` asks
 * again for the same key, and `failed` stays true until an answer comes back.
 */
export function useLoad<T>(key: string | null, load: (key: string) => Promise<T>, attempt = 0): { value: T | null; failed: boolean; loading: boolean } {
  const [state, setState] = useState<{ key: string | null; attempt: number; value: T | null; failed: boolean }>({ key: null, attempt, value: null, failed: false });
  useEffect(() => {
    if (!key) return;
    let live = true;
    load(key).then(
      (value) => live && setState({ key, attempt, value, failed: false }),
      // An answer already on the page stays when asking again fails.
      () => live && setState((last) => (last.key === key && last.value !== null ? last : { key, attempt, value: null, failed: true })),
    );
    return () => { live = false; };
  }, [key, load, attempt]);
  const current = key !== null && state.key === key;
  return {
    value: current ? state.value : null,
    failed: current && state.failed,
    loading: key !== null && (!current || (state.failed && state.attempt !== attempt)),
  };
}

const optionText = (airport: Airport) => `${airport.code} ${airport.city || airport.name}`;

/** The code in "SFO" or in a picked "SFO San Francisco". "San Francisco" alone is not SAN. */
export function airportFrom(text: string, airports: Reference["airports"]): string | null {
  const typed = text.trim();
  const airport = airports.get(typed.slice(0, 3).toUpperCase());
  return airport && (typed.length === 3 || typed.toLowerCase() === optionText(airport).toLowerCase()) ? airport.code : null;
}

/** A three-letter code, with matches by city and airport name offered as you type. */
export function AirportField({ label, value, onChange, airports, invalid }: {
  label: string; value: string; onChange: (value: string) => void; airports: Reference["airports"]; invalid?: boolean;
}) {
  const id = useId();
  const query = value.trim().toLowerCase();
  const picked = airports.get(airportFrom(value, airports) ?? "");
  const matches = query.length < 2 || query.length > 3 && picked
    ? []
    : Array.from(airports.values()).filter((a) => `${a.code} ${a.city} ${a.name}`.toLowerCase().includes(query)).slice(0, 12);
  return (
    <div className="ft-field">
      <label htmlFor={`${id}-input`}>{label}</label>
      <input
        id={`${id}-input`} type="text" value={value} list={id} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={60}
        placeholder="Code or city" aria-invalid={invalid || undefined} aria-describedby={`${id}-hint`} onChange={(event) => onChange(event.target.value)}
      />
      <datalist id={id}>{matches.map((a) => <option key={a.code} value={optionText(a)}>{a.name}</option>)}</datalist>
      <small id={`${id}-hint`}>{picked ? picked.city || picked.name : invalid ? "Pick an airport from the list." : ""}</small>
    </div>
  );
}
