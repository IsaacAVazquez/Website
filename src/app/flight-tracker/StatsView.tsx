"use client";

import { describeDelay, duration, flightCode, type LoggedFlight } from "@/lib/flightLog/log";
import { EQUATOR_MILES, LATE_MINUTES, type LogStats, type Tally } from "@/lib/flightLog/stats";
import { count, dayText } from "./parts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TOP = 8;

function Ranking({ title, rows, noun }: { title: string; rows: Tally[]; noun: string }) {
  if (!rows.length) return null;
  const most = rows[0].count;
  const rest = rows.length - TOP;
  return (
    <section>
      <h3>{title}</h3>
      <ol className="ft-ranking">
        {rows.slice(0, TOP).map((row) => (
          <li key={row.key}>
            <span>{row.label}{row.key.length <= 3 && row.key !== row.label ? <small> {row.key}</small> : null}</span>
            <span className="ft-ranking-bar" aria-hidden="true"><span style={{ inlineSize: `${(row.count / most) * 100}%` }} /></span>
            <span className="ft-ranking-count">{count(row.count, noun)}</span>
          </li>
        ))}
      </ol>
      {rest > 0 ? <p className="ft-small">And {rest} more.</p> : null}
    </section>
  );
}

/** Every flight as a dot on one early-to-late scale, stacked where they share a minute band. */
function DelayPlot({ delays }: { delays: number[] }) {
  const low = -45;
  const high = 180;
  const x = (minutes: number) => ((Math.max(low, Math.min(high, minutes)) - low) / (high - low)) * 100;
  const stacks = new Map<number, number>();
  const dots = delays.map((minutes) => {
    const band = Math.round(Math.max(low, Math.min(high, minutes)) / 4);
    const level = stacks.get(band) ?? 0;
    stacks.set(band, level + 1);
    return { minutes, level };
  });
  const tallest = Math.max(1, ...stacks.values());
  const step = Math.min(12, 150 / tallest);
  return (
    <figure className="ft-delays">
      <div className="ft-delays-plot" style={{ blockSize: tallest * step + 12 }} role="img" aria-label={`${delays.length} arrivals from ${describeDelay(delays[0])} to ${describeDelay(delays[delays.length - 1])}`}>
        <span className="ft-delays-zero" style={{ insetInlineStart: `${x(0)}%` }} />
        <span className="ft-delays-late" style={{ insetInlineStart: `${x(LATE_MINUTES)}%` }} />
        {dots.map(({ minutes, level }, i) => (
          <span key={i} className="ft-delays-dot" title={describeDelay(minutes)} data-late={minutes >= LATE_MINUTES || undefined} style={{ insetInlineStart: `${x(minutes)}%`, insetBlockEnd: level * step }} />
        ))}
      </div>
      <div className="ft-delays-axis" aria-hidden="true">
        {[[-45, "45 min early"], [0, "On time"], [60, "1 h late"], [120, "2 h"], [180, "3 h or more"]].map(([minutes, text]) => (
          <span key={text} style={{ insetInlineStart: `${x(minutes as number)}%` }}>{text}</span>
        ))}
      </div>
    </figure>
  );
}

function CalendarGrid({ stats }: { stats: LogStats }) {
  const most = Math.max(1, ...stats.months.values());
  return (
    <div className="ft-scroll" tabIndex={0} role="region" aria-label="Flights by month">
      <table className="ft-calendar">
        <thead><tr><th scope="col">Year</th>{MONTHS.map((month) => <th key={month} scope="col">{month}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>
          {stats.years.map((year) => {
            const row = MONTHS.map((_, i) => stats.months.get(`${year}-${String(i + 1).padStart(2, "0")}`) ?? 0);
            return (
              <tr key={year}>
                <th scope="row">{year}</th>
                {row.map((value, i) => <td key={MONTHS[i]} style={value ? { "--ft-heat": `${14 + Math.round((value / most) * 34)}%` } as React.CSSProperties : undefined} data-flights={value || undefined}>{value || ""}</td>)}
                <td>{row.reduce((sum, value) => sum + value, 0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const leg = (flight: LoggedFlight) => `${flightCode(flight)} from ${flight.from} to ${flight.to} on ${dayText(flight.date)}`;

export function StatsView({ stats, airlineName }: { stats: LogStats; airlineName: (code: string) => string }) {
  if (!stats.taken.length) return <p className="ft-empty">No flights taken in this range yet. Add one from the log and the totals start here.</p>;
  const { arrivals } = stats;
  const laps = stats.miles / EQUATOR_MILES;
  const facts = [
    stats.longest && ["Longest", `${Math.round(stats.longest.miles as number).toLocaleString("en-US")} miles`, leg(stats.longest.flight)],
    stats.shortest && stats.taken.length > 1 && ["Shortest", `${Math.round(stats.shortest.miles as number).toLocaleString("en-US")} miles`, leg(stats.shortest.flight)],
    stats.worst && ["Latest arrival", describeDelay(stats.worst.arrDelay), leg(stats.worst)],
    stats.best && ["Earliest arrival", describeDelay(stats.best.arrDelay), leg(stats.best)],
    stats.oldestPlane && ["Oldest plane", count(stats.oldestPlane.age, "year"), `${stats.oldestPlane.flight.tail}, a ${stats.oldestPlane.flight.aircraft} built in ${stats.oldestPlane.flight.built}, on ${leg(stats.oldestPlane.flight)}`],
    stats.repeatTails[0] && ["Same plane twice", stats.repeatTails[0].label, `You were on it ${stats.repeatTails[0].count} times.`],
  ].filter((fact): fact is string[] => Array.isArray(fact));

  return (
    <div className="ft-stats">
      <p className="ft-headline">
        {count(stats.taken.length, "flight")}, {count(stats.miles, "mile")}, and {duration(stats.minutes)} gate to gate, through {count(stats.airports.length, "airport")} in {stats.countries.length === 1 ? "one country" : `${stats.countries.length} countries`}.
      </p>
      <p>
        {laps >= 1 ? `That is ${laps.toFixed(1)} times around the equator.` : `That is ${Math.round(laps * 100)}% of the way around the equator.`} Miles are great-circle distance, so the planes flew somewhat farther.
        {stats.estimatedCount ? ` ${count(stats.estimatedCount, "flight")} had no times, so I worked out the hours from distance.` : ""}
        {stats.cancelled.length ? ` ${count(stats.cancelled.length, "cancelled flight")} ${stats.cancelled.length === 1 ? "is" : "are"} left out.` : ""}
      </p>

      <section>
        <h2>By month</h2>
        <CalendarGrid stats={stats} />
      </section>

      {arrivals.known ? (
        <section>
          <h2>Early and late</h2>
          <p>
            {arrivals.late === 0
              ? `None of the ${count(arrivals.known, "arrival")} with a recorded time came in 15 or more minutes late.`
              : `${arrivals.late} of the ${count(arrivals.known, "arrival")} with a recorded time came in 15 or more minutes late, which is where the DOT draws the line. Those added up to ${duration(arrivals.lateMinutes)} of waiting.`}
            {arrivals.median !== null ? ` The one in the middle was ${describeDelay(arrivals.median).toLowerCase()}.` : ""}
          </p>
          <DelayPlot delays={arrivals.delays} />
          {stats.causes.length ? (
            <p>
              The largest reported cause was {new Intl.ListFormat("en-US").format(stats.causes.map(({ cause, count: flights }) =>
                `${cause === "airline" ? "the airline's own operation" : cause === "late inbound plane" ? "a late inbound plane" : cause} on ${flights}`))}.
            </p>
          ) : null}
        </section>
      ) : null}

      <section>
        <h2>Records</h2>
        <dl className="ft-facts">
          {facts.map(([name, value, detail]) => <div key={name}><dt>{name}</dt><dd><strong>{value}</strong><span>{detail}</span></dd></div>)}
        </dl>
      </section>

      <section>
        <h2>Most flown</h2>
        <div className="ft-rankings">
          <Ranking title="Airports" rows={stats.airports} noun="stop" />
          <Ranking title="Routes" rows={stats.routes} noun="flight" />
          <Ranking title="Airlines" rows={stats.airlines.map((row) => ({ ...row, label: airlineName(row.key) }))} noun="flight" />
          <Ranking title="Planes" rows={stats.aircraft} noun="flight" />
          {stats.countries.length > 1 ? <Ranking title="Countries" rows={stats.countries} noun="stop" /> : null}
        </div>
      </section>
    </div>
  );
}
