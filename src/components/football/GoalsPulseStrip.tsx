export interface GoalsPulseEntry {
  matchday: number;
  totalGoals: number;
}

/**
 * The matchdays a series holds, as "MD 1 to 15, 23". A fixture played early
 * puts a later matchday in the series, so the label names each unbroken run
 * and does not stretch from the first matchday to the last.
 */
export function matchdayRangeLabel(data: GoalsPulseEntry[]): string {
  const runs: string[] = [];
  let start = 0;
  data.forEach((entry, index) => {
    if (data[index + 1]?.matchday === entry.matchday + 1) return;
    const first = data[start].matchday;
    runs.push(first === entry.matchday ? `${first}` : `${first} to ${entry.matchday}`);
    start = index + 1;
  });
  return `MD ${runs.join(", ")}`;
}

/**
 * Goals-per-matchday pulse — the dashboard's namesake device: one bar per
 * matchday, height scaled to the season's highest-scoring matchday, the last
 * bar of the unbroken run in full ink. The bars narrow and the caption drops
 * under them before the strip is wider than the page, which a season's 38
 * bars at a fixed width were on a phone. `data` is season-to-date and can
 * legitimately be empty (a pre-season snapshot has no FINISHED matches yet),
 * so this renders a plain, on-brand empty state instead of an empty chart —
 * the page should ship now and light up once the first matchday completes.
 */
export function GoalsPulseStrip({
  data,
  className = "",
}: {
  data: GoalsPulseEntry[];
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className={className}>
        <p className="font-mono text-3xs uppercase tracking-[0.1em] text-[var(--c97-ink-2)]">
          Goals / matchday
        </p>
        <p className="max-w-[22ch] text-xs leading-relaxed text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-1)" }}>
          Pulse arrives with the first matchday of the season.
        </p>
      </div>
    );
  }

  const max = Math.max(...data.map((entry) => entry.totalGoals), 1);
  let current = 0;
  while (data[current + 1]?.matchday === data[current].matchday + 1) current += 1;

  return (
    <div
      className={`flex flex-wrap items-center ${className}`.trim()}
      style={{ gap: "var(--c97-sp-1)" }}
      role="img"
      // The bars' figures are pointer tooltips, so the label carries the series.
      aria-label={`Goals per matchday, season to date: ${data
        .map((entry) => `matchday ${entry.matchday}, ${entry.totalGoals}`)
        .join("; ")}`}
    >
      <div className="flex h-7 min-w-0 items-end" style={{ gap: "var(--c97-sp-0)" }}>
        {data.map((entry, index) => (
          <span
            key={entry.matchday}
            className="w-2"
            style={{
              minWidth: 2,
              height: `${Math.max(Math.round((entry.totalGoals / max) * 100), 4)}%`,
              background:
                index === current
                  ? "var(--c97-ink)"
                  : "color-mix(in srgb, var(--c97-ink) 20%, var(--c97-surface))",
            }}
            title={`Matchday ${entry.matchday} · ${entry.totalGoals} goals`}
          />
        ))}
      </div>
      <div className="flex flex-col text-3xs font-semibold uppercase leading-tight tracking-[0.06em] text-[var(--c97-ink-2)]">
        <span>Goals per matchday</span>
        <span>{matchdayRangeLabel(data)}</span>
      </div>
    </div>
  );
}
