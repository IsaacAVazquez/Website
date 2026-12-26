import type { MissionLaunchDetail } from "@/types/spacex";
import { aggregateMissionRecovery } from "@/lib/spacexRecovery";

interface MissionRecoveryPanelProps {
  launchDetails: Record<string, MissionLaunchDetail>;
}

const TONE_COLOR: Record<"signal" | "ink" | "stone", string> = {
  signal: "var(--c97-accent)",
  ink: "var(--c97-ink)",
  stone: "var(--c97-rule)",
};

/**
 * Landing-method split (droneship / return-to-pad / expended) plus a
 * fleet-leaders list of boosters by flights flown, built from the core
 * records `normalizeCores` in spacexData.ts reads off each hydrated detail.
 * When no detail carries a booster or landing record it renders an empty
 * state instead of a chart.
 */
export function MissionRecoveryPanel({ launchDetails }: MissionRecoveryPanelProps) {
  const recovery = aggregateMissionRecovery(launchDetails);

  if (!recovery) {
    return (
      <div className="sx-empty">
        <p className="sx-strong">
          No recovery data in the current snapshot.
        </p>
        <p>
          None of the missions I have full detail for in this snapshot list a booster or a
          landing attempt, so there is nothing to chart yet. The panel fills in once a refresh
          brings in missions that do.
        </p>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start" style={{ gap: "var(--c97-sp-2)" }}>
      <div className="sx-sect">
        <h3 className="sx-h3" style={{ paddingInline: "var(--c97-sp-2)" }}>
          Recovery split
        </h3>
        <p className="font-mono text-3xs uppercase tracking-[0.08em] text-[var(--c97-ink-2)]" style={{ paddingInline: "var(--c97-sp-2)", paddingTop: "var(--c97-sp-0)" }}>
          {recovery.total} recovery attempt{recovery.total === 1 ? "" : "s"} in the hydrated sample
        </p>
        <div className="flex flex-col" style={{ paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-2)", gap: "var(--c97-sp-1)" }}>
          {recovery.split.map((bucket) => (
            <div key={bucket.label} className="grid grid-cols-[5.5rem_1fr_auto] items-center" style={{ gap: "var(--c97-sp-1)" }}>
              <span className="font-mono text-2xs uppercase tracking-[0.04em] text-[var(--c97-ink-2)]">
                {bucket.label}
              </span>
              <span className="h-2 overflow-hidden bg-[var(--c97-field)]">
                <span
                  className="block h-full "
                  style={{
                    width: `${Math.round((bucket.count / recovery.total) * 100)}%`,
                    background: TONE_COLOR[bucket.tone],
                  }}
                />
              </span>
              <span className="font-mono text-sm tabular-nums text-[var(--c97-ink)]">
                {bucket.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="sx-sect">
        <h3 className="sx-h3" style={{ paddingInline: "var(--c97-sp-2)" }}>
          Fleet leaders
        </h3>
        <p className="font-mono text-3xs uppercase tracking-[0.08em] text-[var(--c97-ink-2)]" style={{ paddingInline: "var(--c97-sp-2)", paddingTop: "var(--c97-sp-0)" }}>
          Boosters by flights flown, in the hydrated sample
        </p>
        <div style={{ paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-1)" }}>
          {recovery.fleetLeaders.map((leader, index) => (
            <div
              key={leader.serial}
              // The booster's name keeps its width, so the mission's gives way to it, or goes under it with larger text on a phone.
              className="grid grid-cols-[1.375rem_minmax(max-content,1fr)_minmax(0,auto)_auto] items-center border-b border-[color-mix(in_srgb,var(--c97-rule)_50%,transparent)] last:border-b-0 max-[19.99em]:grid-cols-[1.375rem_minmax(0,1fr)_auto]" style={{ paddingBlock: "var(--c97-sp-1)", gap: "var(--c97-sp-1)" }}
            >
              <span className="font-mono text-sm text-[var(--c97-ink-2)]">{index + 1}</span>
              <span className="truncate font-mono text-sm text-[var(--c97-ink)]">
                {leader.serial}
              </span>
              <span className="truncate text-xs text-[var(--c97-ink-2)] max-[19.99em]:col-start-2 max-[19.99em]:row-start-2">
                last · {leader.lastMissionName}
              </span>
              <span className="font-mono text-base tabular-nums text-[var(--c97-ink)]">
                {leader.flights}
                <span className="text-2xs text-[var(--c97-ink-2)]" style={{ marginLeft: "var(--c97-sp-0)" }}>flts</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
