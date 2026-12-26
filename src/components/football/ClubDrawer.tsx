"use client";

import { X } from "lucide-react";
import { useRef } from "react";
import { useModal } from "@/hooks/useModal";
import { CrestAvatar } from "./CrestAvatar";
import { DetailStatus } from "./DetailStatus";
import { TeamResultPill } from "./TeamResultPill";
import { StatFascia, type StatFasciaItem } from "./StatFascia";
import type { GenericFixture } from "./FixtureCard";
import { formatFixed, formatFixtureDateTime, formatFixtureDay } from "./fixtureFormat";

export interface ClubDrawerScorer {
  name: string;
  goals: number;
  assists: number;
}

export interface ClubDrawerClub {
  /**
   * Must match the id used on `recentFixtures`/`upcomingFixtures`'
   * `homeTeam.id`/`awayTeam.id` (football-data.org's numeric team id) so
   * `DrawerFixtureRow` can tell home from away — for La Liga that is
   * `teamSnapshot.team.id`, NOT the TLA-based standings-row id used for
   * routing/crest lookups.
   */
  id: string;
  name: string;
  crest: string | null;
  /** Brand accent hex resolved from `src/data/clubColors.ts`, or null/undefined to fall back to a neutral token. Rendered only as a thin top rail, never a decorative wash. */
  accentColor?: string | null;
  position: number;
  points: number;
  played: number;
  won: number;
  draw: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  manager?: string | null;
  venue?: string | null;
}

function DrawerFixtureRow({ fixture, clubId }: { fixture: GenericFixture; clubId: string }) {
  const isHome = fixture.homeTeam.id === clubId;
  const opponent = isHome ? fixture.awayTeam : fixture.homeTeam;
  const isFinal = fixture.status === "FINISHED";
  const goalsFor = isHome ? fixture.score.home : fixture.score.away;
  const goalsAgainst = isHome ? fixture.score.away : fixture.score.home;
  const win = isFinal && goalsFor !== null && goalsAgainst !== null && goalsFor > goalsAgainst;
  const loss = isFinal && goalsFor !== null && goalsAgainst !== null && goalsAgainst > goalsFor;

  return (
    // With larger text on a phone the opponent keeps the first line, and the date and the score go under it.
    <div className="grid grid-cols-[1.5rem_1fr_auto] items-center border-b border-[color-mix(in_srgb,var(--c97-rule)_50%,transparent)] last:border-b-0 max-[19.99em]:grid-cols-[1.5rem_minmax(0,1fr)]" style={{ paddingBlock: "var(--c97-sp-1)", gap: "var(--c97-sp-1)" }}>
      <span
        className="inline-flex h-[22px] w-[22px] items-center justify-center border border-[var(--c97-rule)] font-mono text-3xs text-[var(--c97-ink-2)]"
      >
        <span aria-hidden="true">{isHome ? "H" : "A"}</span>
        <span className="sr-only">{isHome ? "Home" : "Away"}</span>
      </span>
      <span className={`truncate text-sm font-semibold ${isFinal ? "text-[var(--c97-ink)]" : "text-[var(--c97-ink-2)]"}`}>
        {opponent.shortName}
      </span>
      {isFinal ? (
        <span className="flex items-baseline max-[19.99em]:col-start-2" style={{ gap: "var(--c97-sp-1)" }}>
          <span className="font-mono text-2xs text-[var(--c97-ink-2)]">{formatFixtureDay(fixture)}</span>
          <span
            className="font-mono text-sm tabular-nums"
            style={{ color: win ? "var(--c97-positive)" : loss ? "var(--c97-negative)" : "var(--c97-ink)" }}
          >
            {goalsFor ?? "–"}
            <span className="px-px text-[var(--c97-ink-2)]">–</span>
            {goalsAgainst ?? "–"}
          </span>
        </span>
      ) : (
        // The full date, since a weekday alone reads the same two Sundays running.
        <span className="font-mono text-2xs text-[var(--c97-ink-2)] max-[19.99em]:col-start-2">{formatFixtureDateTime(fixture)}</span>
      )}
    </div>
  );
}

/**
 * Club detail drawer — the standings' drill-down, opened by selecting a
 * clickable club row. Built on the same pattern as
 * `src/components/fantasy/PlayerDetailDrawer.tsx` (CSS entrance from
 * `@starting-style`, manual focus trap, Escape + backdrop close,
 * `role="dialog" aria-modal="true"`), with a body-scroll lock added to match
 * the design mirror's overlay behavior. `club` is `null` when nothing is
 * selected, which unmounts the drawer.
 */
export function ClubDrawer({
  club,
  formSequence,
  topScorers,
  recentFixtures,
  upcomingFixtures,
  isLoadingDetail = false,
  detailError = null,
  onRetryDetail,
  onClose,
  testId,
}: {
  club: ClubDrawerClub | null;
  /** The last few league results, oldest first; the last one is marked as the latest. */
  formSequence: Array<"W" | "D" | "L">;
  topScorers: ClubDrawerScorer[];
  recentFixtures: GenericFixture[];
  upcomingFixtures: GenericFixture[];
  isLoadingDetail?: boolean;
  detailError?: string | null;
  /** Sends the club's request again after a failure. */
  onRetryDetail: () => void;
  onClose: () => void;
  /** Optional `data-testid` on the drawer panel, for e2e coverage. */
  testId?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const isOpen = Boolean(club);
  useModal(panelRef, isOpen, onClose, { resetKey: club?.id });

  if (!club) return null;

  const ppg = club.played > 0 ? club.points / club.played : 0;
  const metrics: StatFasciaItem[] = [
    { eyebrow: "Played", metric: String(club.played) },
    { eyebrow: "Points", metric: String(club.points) },
    { eyebrow: "Record", metric: `${club.won}-${club.draw}-${club.lost}` },
    { eyebrow: "Rank", metric: `#${String(club.position).padStart(2, "0")}` },
    { eyebrow: "Goals for", metric: String(club.goalsFor) },
    { eyebrow: "Goals against", metric: String(club.goalsAgainst) },
    { eyebrow: "Goal diff", metric: club.goalDifference > 0 ? `+${club.goalDifference}` : String(club.goalDifference) },
    { eyebrow: "Points / game", metric: formatFixed(ppg) },
  ];
  const metaLine = [club.manager, club.venue].filter(Boolean).join(" · ");

  return (
    <div className="c97-enter-fade fixed inset-0 z-[var(--c97-z-drawer)] flex items-end justify-center sm:items-stretch sm:justify-end">
      <button
        type="button"
        aria-label="Close club detail"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
        style={{ background: "var(--c97-scrim)" }}
        tabIndex={-1}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${club.name} detail`}
        data-testid={testId}
        tabIndex={-1}
        className="c97-enter-slide-x relative flex max-h-[88dvh] w-full flex-col overflow-y-auto border outline-none sm:max-h-none sm:h-full sm:w-[calc(27rem+env(safe-area-inset-right))]"
        // A phone held sideways can have its camera on this edge, so the panel
        // grows by that much and its content keeps its width clear of it.
        style={{ borderColor: "var(--c97-rule)", background: "var(--c97-surface)", paddingRight: "env(safe-area-inset-right)" }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: club.accentColor || "var(--c97-rule)" }}
        />

        {/* The 2rem starts the name below the Close button in the corner, so a long one has the full width. */}
        <div className="relative border-b border-[var(--c97-rule)]" style={{ paddingInline: "var(--c97-sp-2)", paddingTop: "max(var(--c97-sp-3), 2rem)", paddingBottom: "var(--c97-sp-2)" }}>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-2 top-2 inline-flex min-h-touch min-w-touch items-center justify-center border text-[var(--c97-ink-2)] transition-colors hover:text-[var(--c97-ink)]"
            style={{ borderColor: "var(--c97-rule)", background: "var(--c97-surface)" }}
          >
            <X size={16} aria-hidden="true" />
          </button>
          <div className="flex items-center" style={{ gap: "var(--c97-sp-2)" }}>
            <CrestAvatar crest={club.crest} name={club.name} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-3xs uppercase tracking-[0.1em] text-[var(--c97-ink-2)]">
                #{String(club.position).padStart(2, "0")} · {club.points} pts
              </p>
              <h2 className="text-xl font-bold tracking-tight text-[var(--c97-ink)]" style={{ marginTop: "var(--c97-sp-0)" }}>{club.name}</h2>
              {formSequence.length > 0 ? (
                // Oldest first, the same direction as the table's Last 5, with
                // the latest result underlined the way the table marks it.
                <div className="flex flex-wrap" style={{ marginTop: "var(--c97-sp-1)", paddingBottom: "var(--c97-sp-1)", gap: "var(--c97-sp-0)" }}>
                  <span className="sr-only">{`Last ${formSequence.length} results, oldest first, latest last:`}</span>
                  {formSequence.map((result, index) => {
                    const isLatest = index === formSequence.length - 1;
                    return (
                      <span key={`${result}-${index}`} className="relative inline-flex" data-latest={isLatest || undefined}>
                        <TeamResultPill result={result} />
                        {isLatest ? (
                          <span
                            aria-hidden="true"
                            // A border, since forced colours paint over a background.
                            className="absolute border-t-2 border-[var(--c97-ink)]"
                            style={{ insetInline: "var(--c97-sp-0)", bottom: "-5px" }}
                          />
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
          {metaLine ? (
            <p className="font-mono text-3xs uppercase tracking-[0.05em] text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-1)" }}>
              {metaLine}
            </p>
          ) : null}
        </div>

        <StatFascia items={metrics} className="border-x-0 border-t-0" />

        <DetailStatus
          className="text-sm text-[var(--c97-ink-2)]"
          style={{ paddingInline: "var(--c97-sp-2)", paddingBlock: "var(--c97-sp-1)" }}
          isLoading={isLoadingDetail}
          loadingText="Loading club fixtures…"
          error={detailError}
          onRetry={onRetryDetail}
        />

        {topScorers.length > 0 && (
          <div className="border-b border-[color-mix(in_srgb,var(--c97-rule)_55%,transparent)]" style={{ padding: "var(--c97-sp-2)" }}>
            <h3 className="font-mono text-3xs font-normal uppercase tracking-[0.12em] text-[var(--c97-ink-2)]">
              Top scorers
            </h3>
            <div style={{ marginTop: "var(--c97-sp-1)" }}>
              {topScorers.map((player, index) => (
                <div
                  key={`${player.name}-${index}`}
                  className="flex items-center border-b border-[color-mix(in_srgb,var(--c97-rule)_50%,transparent)] last:border-b-0" style={{ paddingBlock: "var(--c97-sp-1)", gap: "var(--c97-sp-1)" }}
                >
                  <span className="w-5 flex-shrink-0 font-mono text-sm text-[var(--c97-ink-2)]">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--c97-ink)]">
                    {player.name}
                  </span>
                  <span className="flex-shrink-0 font-mono text-sm text-[var(--c97-ink-2)] tabular-nums">
                    <span className="text-[var(--c97-ink)]">{player.goals}</span> G · {player.assists} A
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {(recentFixtures.length > 0 || upcomingFixtures.length > 0) && (
          <div style={{ padding: "var(--c97-sp-2)" }}>
            <h3 className="font-mono text-3xs font-normal uppercase tracking-[0.12em] text-[var(--c97-ink-2)]">
              Fixtures
            </h3>
            <div style={{ marginTop: "var(--c97-sp-1)" }}>
              {recentFixtures.map((fixture) => (
                <DrawerFixtureRow key={fixture.id} fixture={fixture} clubId={club.id} />
              ))}
              {upcomingFixtures.map((fixture) => (
                <DrawerFixtureRow key={fixture.id} fixture={fixture} clubId={club.id} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
