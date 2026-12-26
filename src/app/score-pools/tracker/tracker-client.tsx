"use client";

// The running score tracker: my submitted picks scored against results
// under the pool's rules as games finish, a cumulative total, rival
// comparisons when their picks are known, and manual result entry for
// games no provider covers.

import { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { StorageNotice } from "@/components/StorageNotice";
import { ConfirmRemove, focusNeighbour } from "@/components/ui/ConfirmRemove";
import { useScorePools } from "@/hooks/useScorePools";
import { PickReview } from "../PickReview";
import { effectiveResult, scoreParticipantPicks } from "@/lib/scorePools/poolAnalysis";
import type { Scoreline } from "@/lib/scorePools";
import type { ScorePoolsSnapshot, SnapshotFixture } from "@/types/scorePools";
import {
  SCORE_FIELD_STYLE,
  SampleDataNotice,
  ScorePoolsTitleBar,
  formatKickoff,
  formatScoreline,
} from "../score-pools-ui";
import "../score-pools.css";

interface TrackerClientProps {
  snapshot: ScorePoolsSnapshot;
}

const COMPONENT_LABELS: Record<string, string> = {
  exact: "exact score",
  difference: "winner and difference",
  outcome: "outcome only",
  none: "no points",
};

function parseScoreInput(home: string, away: string): Scoreline | null {
  if (!/^\d+$/.test(home.trim()) || !/^\d+$/.test(away.trim())) return null;
  const h = Number(home);
  const a = Number(away);
  if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0 || h > 15 || a > 15) {
    return null;
  }
  return { home: h, away: a };
}

function ManualResultForm({
  fixture,
  onSave,
}: {
  fixture: SnapshotFixture;
  onSave: (result: { ninetyMinutes: Scoreline; afterExtraTime: Scoreline | null; penaltyWinner: "home" | "away" | null }) => void;
}) {
  const [ninety, setNinety] = useState({ home: "", away: "" });
  const [et, setEt] = useState({ home: "", away: "" });
  const [pens, setPens] = useState<"" | "home" | "away">("");
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const ninetyScore = parseScoreInput(ninety.home, ninety.away);
    if (!ninetyScore) {
      setError("The 90-minute score needs two whole numbers from 0 to 15.");
      return;
    }
    const etScore =
      et.home.trim() !== "" || et.away.trim() !== "" ? parseScoreInput(et.home, et.away) : null;
    if ((et.home.trim() !== "" || et.away.trim() !== "") && !etScore) {
      setError("The extra-time score needs two whole numbers, or leave both empty.");
      return;
    }
    setError(null);
    onSave({
      ninetyMinutes: ninetyScore,
      afterExtraTime: etScore,
      penaltyWinner: pens === "" ? null : pens,
    });
  };

  const scoreInput = (
    value: { home: string; away: string },
    set: (next: { home: string; away: string }) => void,
    label: string,
  ) => (
    <span className="flex items-center" style={{ gap: "var(--c97-sp-0)" }}>
      <input
        type="number"
        min={0}
        max={15}
        inputMode="numeric"
        value={value.home}
        onChange={(event) => set({ ...value, home: event.target.value })}
        className="c97-field"
                  style={SCORE_FIELD_STYLE}
        aria-label={`${label} home goals`}
      />
      <span className="text-[var(--c97-ink-2)]">-</span>
      <input
        type="number"
        min={0}
        max={15}
        inputMode="numeric"
        value={value.away}
        onChange={(event) => set({ ...value, away: event.target.value })}
        className="c97-field"
                  style={SCORE_FIELD_STYLE}
        aria-label={`${label} away goals`}
      />
    </span>
  );

  return (
    <form
      noValidate
      aria-label={`Result for ${fixture.homeTeam} vs ${fixture.awayTeam}`}
      onSubmit={(event) => { event.preventDefault(); save(); }}
      className="flex flex-wrap items-center text-2xs text-[var(--c97-ink-2)]"
      style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-1)" }}
    >
      <span className="font-semibold text-[var(--c97-ink)]">Enter result:</span>
      90&apos; {scoreInput(ninety, setNinety, "Ninety minute")}
      {fixture.knockout ? (
        <>
          aet {scoreInput(et, setEt, "After extra time")}
          <label className="flex items-center" style={{ gap: "var(--c97-sp-0)" }}>
            pens
            <select
              value={pens}
              onChange={(event) => setPens(event.target.value as "" | "home" | "away")}
              className="c97-field"
              style={{ width: "auto" }}
            >
              <option value="">none</option>
              <option value="home">{fixture.homeTeam}</option>
              <option value="away">{fixture.awayTeam}</option>
            </select>
          </label>
        </>
      ) : null}
      <button type="submit" className="c97-btn">
        Save result
      </button>
      {error ? (
        <span role="alert" className="font-semibold" style={{ color: "var(--c97-negative)" }}>
          {error}
        </span>
      ) : null}
    </form>
  );
}

export function TrackerClient({ snapshot }: TrackerClientProps) {
  const { pools, activePool, persistenceStatus, setActivePool, setManualResult, updateRival } = useScorePools();
  const [selectedRivalId, setSelectedRivalId] = useState<string | null>(null);
  const [rivalPickDrafts, setRivalPickDrafts] = useState<Record<string, { home: string; away: string }>>({});
  const [rivalPickErrors, setRivalPickErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const rivalErrorPrefix = useId();
  const myPicksRef = useRef<HTMLDivElement>(null);
  // One "now" per visit keeps render pure and the pending/played split stable.
  const [nowIso] = useState(() => new Date().toISOString());

  const league = activePool
    ? (snapshot.leagues.find((entry) => entry.key === activePool.leagueKey) ?? null)
    : null;

  const myScoring = useMemo(() => {
    if (!activePool || !league) return null;
    const scoring = scoreParticipantPicks(
      league,
      activePool,
      Object.fromEntries(
        Object.entries(activePool.submissions).map(([fixtureId, submission]) => [
          fixtureId,
          submission.score,
        ]),
      ),
    );
    // Precompute the running total so the table render stays pure.
    let running = 0;
    const rows = scoring.rows.map((row) => {
      if (row.score) running += row.score.points;
      return { ...row, running: row.score ? running : null };
    });
    return { total: scoring.total, rows };
  }, [activePool, league]);

  const rivalScoring = useMemo(() => {
    if (!activePool || !league) return [];
    return activePool.rivals.map((rival) => ({
      rival,
      scoring: scoreParticipantPicks(league, activePool, rival.picks),
    }));
  }, [activePool, league]);

  const needsResult = useMemo(() => {
    if (!activePool || !league) return [];
    const nowMs = new Date(nowIso).getTime();
    return league.fixtures.filter(
      (fixture) =>
        !effectiveResult(fixture, activePool) &&
        // A postponed game keeps its original kickoff and has no result to enter.
        fixture.status !== "postponed" &&
        (fixture.status === "finished" || new Date(fixture.kickoff).getTime() < nowMs) &&
        activePool.submissions[fixture.id],
    );
  }, [activePool, league, nowIso]);

  const selectedRival = activePool?.rivals.find((rival) => rival.id === selectedRivalId) ?? null;
  const scoredCount = myScoring?.rows.filter((row) => row.score).length ?? 0;

  return (
    <div className="sp-root">
      <div className="c97-shell c97-frame sp-page">
        <ScorePoolsTitleBar title="Score Pools Tracker" current="tracker">
          Your saved picks scored against results under the pool&apos;s rules as games finish, with
          a running total and the gap to each rival whose picks you know.
        </ScorePoolsTitleBar>

        <div className="sp-status">
          <SampleDataNotice snapshot={snapshot} />
          <p role="status" aria-live="polite" className="sp-typed">{status}</p>
          <StorageNotice status={persistenceStatus} className="sp-muted" />
        </div>

        {!activePool || !league ? (
          <p className="text-sm text-[var(--c97-ink-2)]">
            No pool yet. Create one on the{" "}
            <Link className="c97-link" href="/score-pools">pick sheet</Link> first.
          </p>
        ) : (
          <>
            {pools.length > 1 ? (
              <nav className="c97-segmented sp-toolbar" aria-label="Pools">
                {pools.map((pool) => (
                  <button
                    key={pool.id}
                    type="button"
                    aria-pressed={pool.id === activePool.id}
                    className="sp-typed min-h-[44px] text-sm font-semibold"
                    onClick={() => setActivePool(pool.id)}
                  >
                    {pool.name}
                  </button>
                ))}
              </nav>
            ) : null}

            <section className="sp-totals" aria-label="Totals">
              <div className="c97-stat">
                <p className="c97-stat-label">Tracked points</p>
                <p className="c97-stat-value c97-mono">{myScoring?.total ?? 0}</p>
                <p className="c97-stat-delta">
                  computed here from {scoredCount} scored {scoredCount === 1 ? "pick" : "picks"}
                </p>
              </div>
              <div className="c97-stat">
                <p className="c97-stat-label">Entered standing</p>
                <p className="c97-stat-value c97-mono">{activePool.standing.myPoints}</p>
                <p className="c97-stat-delta">
                  typed in{" "}
                  <Link className="c97-link" href="/score-pools/settings">settings</Link> as your
                  full pool total, and it stays as entered. The pick advice and the rival gaps both
                  read it, so update it as rounds finish.
                </p>
              </div>
              <div className="c97-stat">
                <p className="c97-stat-label">Rules</p>
                <p className="c97-stat-value c97-mono">
                  {activePool.rules.exact}/{activePool.rules.correctDifference}/{activePool.rules.correctOutcome}
                </p>
                <p className="c97-stat-delta">
                  scored on the{" "}
                  {activePool.rules.basis === "ninetyMinutes" ? "90-minute" : "final"} result
                </p>
              </div>
            </section>

            {myScoring && myScoring.rows.length > 0 ? (
              <section aria-label="My scored picks">
                <h2 className="sp-h2">My picks</h2>
                <div ref={myPicksRef} className="scroll-shadow-x overflow-x-auto" style={{ marginTop: "var(--c97-sp-1)" }} role="region" aria-label="My scored picks (scrollable)" tabIndex={0}>
                  <table className="c97-table" aria-label="My picks scored against results">
                    <thead>
                      <tr>
                        <th scope="col">Match</th>
                        <th scope="col">My pick</th>
                        <th scope="col">Result</th>
                        <th scope="col" className="hidden sm:table-cell">How it scored</th>
                        <th scope="col">Pts</th>
                        <th scope="col" className="hidden sm:table-cell">Running</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myScoring.rows.map((row) => {
                        return (
                          <tr key={row.fixture.id}>
                            <th scope="row" abbr={`${row.fixture.homeTeam} vs ${row.fixture.awayTeam}`}>
                              <p className="font-semibold">
                                {row.fixture.homeTeam} vs {row.fixture.awayTeam}
                              </p>
                              <p className="text-2xs text-[var(--c97-ink-2)]">
                                {formatKickoff(row.fixture.kickoff, activePool.timezone)}
                              </p>
                            </th>
                            <td className="font-mono font-bold tabular-nums">
                              {formatScoreline(row.pick)}
                            </td>
                            <td className="font-mono tabular-nums">
                              {row.result ? (
                                <>
                                  {formatScoreline(row.result.ninetyMinutes)}
                                  {row.result.afterExtraTime
                                    ? ` (aet ${formatScoreline(row.result.afterExtraTime)})`
                                    : ""}
                                  {row.result.penaltyWinner
                                    ? ` · pens ${row.result.penaltyWinner === "home" ? row.fixture.homeTeam : row.fixture.awayTeam}`
                                    : ""}
                                  {activePool.manualResults[row.fixture.id] && !row.fixture.result ? (
                                    <span className="flex items-center" style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-0)", fontFamily: "var(--c97-font-body)" }}>
                                      <span className="c97-chip">manual</span>
                                      {/* The row stays, so focus goes to the table and not to the next row. */}
                                      <ConfirmRemove
                                        key={activePool.id}
                                        label="Clear"
                                        name={`the manual result for ${row.fixture.homeTeam} vs ${row.fixture.awayTeam}`}
                                        row="td"
                                        emptyFocusRef={myPicksRef}
                                        className="inline-flex min-h-[44px] items-center text-2xs font-semibold text-[var(--c97-accent)] hover:underline"
                                        onConfirm={() => {
                                          setManualResult(activePool.id, row.fixture.id, null);
                                          setStatus(`Cleared the manual result for ${row.fixture.homeTeam} vs ${row.fixture.awayTeam}.`);
                                        }}
                                      />
                                    </span>
                                  ) : null}
                                </>
                              ) : (
                                <span className="text-2xs text-[var(--c97-ink-2)]">
                                  {row.fixture.status === "postponed" ? "postponed" : "pending"}
                                </span>
                              )}
                            </td>
                            <td className="hidden text-2xs text-[var(--c97-ink-2)] sm:table-cell">
                              {row.score ? COMPONENT_LABELS[row.score.component] : "—"}
                            </td>
                            <td className="font-mono font-bold tabular-nums">
                              {row.score ? row.score.points : "—"}
                            </td>
                            <td className="hidden font-mono tabular-nums sm:table-cell">
                              {row.running ?? ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <p className="text-sm text-[var(--c97-ink-2)]">
                No saved picks yet. Save a submission from the pick sheet and it lands here.
              </p>
            )}

            <PickReview pool={activePool} league={league} kept={persistenceStatus === "persistent"} />

            {needsResult.length > 0 ? (
              <section aria-label="Missing results">
                <h2 className="sp-h2">Missing results</h2>
                <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                  These games have picks but no result from the data feed. Enter the result by hand
                  and the scoring uses it until a feed result shows up.
                </p>
                <ul className="sp-rows">
                  {needsResult.map((fixture) => (
                    <li key={fixture.id} className="sp-row sp-row-stack">
                      <p className="font-semibold">
                        {fixture.homeTeam} vs {fixture.awayTeam}
                      </p>
                      <ManualResultForm
                        key={JSON.stringify([activePool.id, fixture.id])}
                        fixture={fixture}
                        onSave={(result) => {
                          // The row goes with its form. In Safari a click leaves focus outside it, and
                          // then moving focus would only jump the page.
                          const row = document.activeElement?.closest("li");
                          if (row) focusNeighbour(row, myPicksRef.current);
                          const kept = setManualResult(activePool.id, fixture.id, result) === "persistent";
                          setStatus(`${kept ? "Saved" : "Entered"} the result for ${fixture.homeTeam} vs ${fixture.awayTeam}. The points above have been updated.`);
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section aria-label="Rivals">
              <h2 className="sp-h2">Rivals</h2>
              {activePool.rivals.length === 0 ? (
                <p className="text-sm text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                  Add rivals on the{" "}
                  <Link className="c97-link" href="/score-pools/settings">settings page</Link>{" "}
                  and enter their picks here to see the gaps game by game.
                </p>
              ) : (
                <>
                  <div className="scroll-shadow-x overflow-x-auto" style={{ marginTop: "var(--c97-sp-1)" }} role="region" aria-label="Rival totals (scrollable)" tabIndex={0}>
                    <table className="c97-table" aria-label="Rival totals">
                      <thead>
                        <tr>
                          <th scope="col">Rival</th>
                          <th scope="col">Tracked</th>
                          <th scope="col">Adjustment</th>
                          <th scope="col">Total</th>
                          <th scope="col">Gap to me</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rivalScoring.map(({ rival, scoring }) => {
                          const total = scoring.total + rival.pointsAdjustment;
                          // The entered standing is my full total, the same number the engine's gaps read.
                          const gap = total - activePool.standing.myPoints;
                          return (
                            <tr key={rival.id}>
                              <th scope="row"><span className="sp-rival-name font-semibold">{rival.name}</span></th>
                              <td className="font-mono tabular-nums">{scoring.total}</td>
                              <td className="font-mono tabular-nums">{rival.pointsAdjustment}</td>
                              <td className="font-mono font-bold tabular-nums">{total}</td>
                              <td className="font-mono tabular-nums">
                                {gap > 0 ? `+${gap} on me` : gap < 0 ? `${-gap} behind` : "level"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ marginTop: "var(--c97-sp-2)" }}>
                    <h3 className="sp-h3">Enter rival picks</h3>
                    <div className="c97-segmented" style={{ marginTop: "var(--c97-sp-1)" }}>
                      {activePool.rivals.map((rival) => (
                        <button
                          key={rival.id}
                          type="button"
                          aria-pressed={rival.id === selectedRivalId}
                          className="sp-typed min-h-[44px] text-sm font-semibold"
                          onClick={() =>
                            setSelectedRivalId(rival.id === selectedRivalId ? null : rival.id)
                          }
                        >
                          {rival.name}
                        </button>
                      ))}
                    </div>
                    {selectedRival ? (
                      <ul className="sp-rows">
                        {league.fixtures.map((fixture) => {
                          const existing = selectedRival.picks[fixture.id];
                          const draftKey = JSON.stringify([activePool.id, selectedRival.id, fixture.id]);
                          const errorId = `${rivalErrorPrefix}-${fixture.id}`;
                          const draft = rivalPickDrafts[draftKey] ?? {
                            home: existing ? String(existing.home) : "",
                            away: existing ? String(existing.away) : "",
                          };
                          return (
                            <li key={fixture.id} className="sp-row">
                              <span className="min-w-48 font-semibold">
                                {fixture.homeTeam} vs {fixture.awayTeam}
                              </span>
                              <span className="font-mono text-2xs text-[var(--c97-ink-2)]">
                                {existing
                                  ? `${persistenceStatus === "persistent" ? "saved" : "entered"} ${formatScoreline(existing)}`
                                  : "no pick saved"}
                              </span>
                              <form
                                noValidate
                                aria-label={`${selectedRival.name} pick for ${fixture.homeTeam} vs ${fixture.awayTeam}`}
                                className="flex flex-wrap items-center"
                                style={{ gap: "var(--c97-sp-0)" }}
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  const score = parseScoreInput(draft.home, draft.away);
                                  if (!score) {
                                    setRivalPickErrors((errors) => ({ ...errors, [draftKey]: "Both scores need whole numbers from 0 to 15." }));
                                    return;
                                  }
                                  setRivalPickErrors((errors) => ({ ...errors, [draftKey]: "" }));
                                  const kept = updateRival(activePool.id, selectedRival.id, (rival) => ({
                                    ...rival,
                                    picks: { ...rival.picks, [fixture.id]: score },
                                  })) === "persistent";
                                  setRivalPickDrafts((drafts) => {
                                    const next = { ...drafts };
                                    delete next[draftKey];
                                    return next;
                                  });
                                  setStatus(`${kept ? "Saved" : "Entered"} ${selectedRival.name}'s ${formatScoreline(score)} pick for ${fixture.homeTeam} vs ${fixture.awayTeam}.`);
                                }}
                              >
                                <input
                                  type="number"
                                  min={0}
                                  max={15}
                                  inputMode="numeric"
                                  value={draft.home}
                                  onChange={(event) =>
                                    setRivalPickDrafts((drafts) => ({
                                      ...drafts,
                                      [draftKey]: { ...draft, home: event.target.value },
                                    }))
                                  }
                                  className="c97-field"
                  style={SCORE_FIELD_STYLE}
                                  aria-label={`${selectedRival.name} pick, ${fixture.homeTeam} goals`}
                                  aria-invalid={!!rivalPickErrors[draftKey] || undefined}
                                  aria-describedby={rivalPickErrors[draftKey] ? errorId : undefined}
                                />
                                <span className="text-[var(--c97-ink-2)]">-</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={15}
                                  inputMode="numeric"
                                  value={draft.away}
                                  onChange={(event) =>
                                    setRivalPickDrafts((drafts) => ({
                                      ...drafts,
                                      [draftKey]: { ...draft, away: event.target.value },
                                    }))
                                  }
                                  className="c97-field"
                  style={SCORE_FIELD_STYLE}
                                  aria-label={`${selectedRival.name} pick, ${fixture.awayTeam} goals`}
                                  aria-invalid={!!rivalPickErrors[draftKey] || undefined}
                                  aria-describedby={rivalPickErrors[draftKey] ? errorId : undefined}
                                />
                                {/* Two wrappers side by side, since the row stays and clearing hands focus back to Save. */}
                                <span className="contents">
                                  <button
                                    type="submit"
                                    className="c97-btn"
                                  >
                                    Save
                                  </button>
                                </span>
                                {existing ? (
                                  <span className="contents">
                                    <ConfirmRemove
                                      key={draftKey}
                                      label="Clear"
                                      name={`${selectedRival.name}'s pick for ${fixture.homeTeam} vs ${fixture.awayTeam}`}
                                      row="span"
                                      className="c97-btn"
                                      onConfirm={() => {
                                        updateRival(activePool.id, selectedRival.id, (rival) => {
                                          const picks = { ...rival.picks };
                                          delete picks[fixture.id];
                                          return { ...rival, picks };
                                        });
                                        setRivalPickDrafts((drafts) => ({
                                          ...drafts,
                                          [draftKey]: { home: "", away: "" },
                                        }));
                                        setRivalPickErrors((errors) => ({ ...errors, [draftKey]: "" }));
                                        setStatus(`Cleared ${selectedRival.name}'s pick for ${fixture.homeTeam} vs ${fixture.awayTeam}.`);
                                      }}
                                    />
                                  </span>
                                ) : null}
                              </form>
                              {rivalPickErrors[draftKey] ? (
                                <span id={errorId} role="alert" className="text-2xs font-semibold" style={{ color: "var(--c97-negative)" }}>
                                  {rivalPickErrors[draftKey]}
                                </span>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
