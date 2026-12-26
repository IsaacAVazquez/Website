"use client";

// Pool settings: the scoring rules first (including the 90-minute vs
// final-result basis that changes the whole scoring path), then the pool's
// name and league, rivals, an advanced disclosure holding the standing and
// posture, the field model, and the de-vig method, and per-league data
// provenance.

import { useId, useRef, useState } from "react";
import { StorageNotice } from "@/components/StorageNotice";
import { ConfirmRemove } from "@/components/ui/ConfirmRemove";
import { useScorePools } from "@/hooks/useScorePools";
import type { StoredPool } from "@/lib/scorePools/persistence";
import type { DevigMethod, Posture, ScoringBasis, StandingContext } from "@/lib/scorePools";
import type { ScorePoolsSnapshot } from "@/types/scorePools";
import {
  SampleDataNotice,
  ScorePoolsTitleBar,
  formatAge,
  leagueOptionLabel,
} from "../score-pools-ui";
import "../score-pools.css";

interface SettingsClientProps {
  snapshot: ScorePoolsSnapshot;
}

const TIMEZONES = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Berlin",
  "UTC",
];

const HINT_STYLE = {
  display: "block" as const,
  marginTop: "var(--c97-sp-1)",
  fontSize: "var(--c97-fs-small)",
  color: "var(--c97-ink-2)",
};

/** Which totals sit on the wrong side of mine, as when a gap is typed where a total belongs. */
function wrongSide(standing: StandingContext) {
  const { myPoints, nearestAbovePoints: above, nearestBelowPoints: below } = standing;
  return {
    above: above !== null && above < myPoints,
    below: below !== null && below > myPoints,
  };
}

/**
 * The store swaps an empty name for a default, so the field holds the typed
 * text itself. Left empty, it goes back to the name it had.
 */
function NameSetting({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [edit, setEdit] = useState<{ text: string; before: string } | null>(null);
  const before = edit?.before ?? value;
  return (
    <label className="block">
      <span className="c97-kicker">{label}</span>
      <input
        type="text"
        value={edit?.text ?? value}
        onChange={(event) => {
          const text = event.target.value;
          setEdit({ text, before });
          onChange(text.trim() || before);
        }}
        onBlur={() => setEdit(null)}
        className="c97-field"
        style={{ marginTop: "var(--c97-sp-1)" }}
      />
    </label>
  );
}

function NumberSetting({
  label,
  value,
  onChange,
  hint,
  warning,
  min,
  max,
  step,
  allowEmpty,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  hint?: string;
  /** Says a saved value looks wrong. Pass "" while it doesn't, so the line is there before its words. */
  warning?: string;
  min?: number;
  max?: number;
  step?: number;
  allowEmpty?: boolean;
}) {
  // While focused the field keeps exactly what was typed and only passes a value
  // up once it is in range, because the callers and the store decoder clamp what
  // they get, and clamping each keystroke turned "12" into "212" in a field with a
  // minimum of 2. Leaving the field snaps the typed value into range.
  const [draft, setDraft] = useState<string | null>(null);
  const warningId = useId();
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const typed = draft === null ? value : Number.parseFloat(draft);
  const outOfRange = typed !== null && Number.isFinite(typed) && clamp(typed) !== typed;
  const field = (
    <label className="block">
      <span className="c97-kicker">{label}</span>
      <input
        type="number"
        // The decimal keypad on an iPhone has no minus sign.
        inputMode={min === undefined || min < 0 ? undefined : "decimal"}
        value={draft ?? value ?? ""}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          if (raw === "") {
            if (allowEmpty) onChange(null);
            return;
          }
          const parsed = Number.parseFloat(raw);
          if (Number.isFinite(parsed) && clamp(parsed) === parsed) onChange(parsed);
        }}
        onBlur={() => {
          if (draft === null) return;
          const parsed = Number.parseFloat(draft);
          if (Number.isFinite(parsed)) onChange(clamp(parsed));
          else if (!allowEmpty) onChange(clamp(0));
          setDraft(null);
        }}
        aria-describedby={warning ? warningId : undefined}
        className="c97-field"
        style={{ marginTop: "var(--c97-sp-1)" }}
      />
      {hint ? (
        <span className="c97-prose" style={HINT_STYLE}>
          {hint}
        </span>
      ) : null}
      {outOfRange ? (
        <span className="c97-prose" style={{ ...HINT_STYLE, color: "var(--c97-negative)" }}>
          Use a value from {min ?? "any"} to {max ?? "any"}. It snaps into range when you leave the field.
        </span>
      ) : null}
    </label>
  );
  if (warning === undefined) return field;
  // Outside the label, or its words would join the field's name.
  return (
    <div>
      {field}
      <div role="status" id={warningId}>
        {warning ? (
          <p className="c97-prose" style={{ ...HINT_STYLE, color: "var(--c97-warning)" }}>
            {warning}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function SelectSetting<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  onChange: (value: T) => void;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="c97-kicker">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="c97-field"
        style={{ marginTop: "var(--c97-sp-1)" }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? (
        <span className="c97-prose" style={HINT_STYLE}>
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export function SettingsClient({ snapshot }: SettingsClientProps) {
  const {
    pools,
    activePool,
    persistenceStatus,
    addPool,
    removePool,
    setActivePool,
    updatePool,
    addRival,
    updateRival,
    removeRival,
  } = useScorePools();
  const [newPoolLeague, setNewPoolLeague] = useState(
    snapshot.leagues.find((entry) => entry.fixtures.length > 0)?.key ?? "",
  );
  const [newPoolName, setNewPoolName] = useState("");
  const [newRivalName, setNewRivalName] = useState("");
  const [newRivalError, setNewRivalError] = useState("");
  const [status, setStatus] = useState("");
  const newRivalErrorId = useId();
  const shootoutNoteId = useId();
  const newRivalInputRef = useRef<HTMLInputElement>(null);
  const newPoolNameRef = useRef<HTMLInputElement>(null);
  // The standing as it was when a standing field took focus. A total typed digit by digit passes
  // through values that look wrong, so a warning only starts once the field is left.
  const [heldStanding, setHeldStanding] = useState<StandingContext | null>(null);
  // One "now" per visit keeps the freshness column pure across renders.
  const [nowIso] = useState(() => new Date().toISOString());

  const pool = activePool;
  const wrong = pool ? wrongSide(pool.standing) : null;
  const wrongBefore = heldStanding ? wrongSide(heldStanding) : wrong;
  const mine = pool ? `${pool.standing.myPoints} ${pool.standing.myPoints === 1 ? "point" : "points"}` : "";
  const patch = (updater: (current: StoredPool) => StoredPool) => {
    if (pool) updatePool(pool.id, updater);
  };

  return (
    <div className="sp-root">
      <div className="c97-shell c97-frame sp-page">
        <ScorePoolsTitleBar title="Score Pools Settings" current="settings">
          The scoring rules decide which picks get recommended, so set those first, and the standing
          and risk settings under advanced settings have defaults that work.
        </ScorePoolsTitleBar>

        <div className="sp-status">
          <SampleDataNotice snapshot={snapshot} />
        </div>

        <section className="sp-section" aria-label="Pools">
          <h2 className="sp-h2">Pools</h2>
          <div className="c97-segmented" style={{ marginTop: "var(--c97-sp-1)" }}>
            {pools.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={entry.id === pool?.id}
                className="sp-typed min-h-[44px] text-sm font-semibold"
                onClick={() => setActivePool(entry.id)}
              >
                {entry.name}
              </button>
            ))}
          </div>
          <form
            aria-label="Create pool"
            className="flex flex-wrap items-end"
            style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-1)" }}
            onSubmit={(event) => {
              event.preventDefault();
              if (!newPoolLeague) return;
              const name = newPoolName.trim() || "My pool";
              addPool(newPoolLeague, name);
              setNewPoolName("");
              setStatus(`Added ${name}. Its settings are below.`);
            }}
          >
            <label className="block">
              <span className="c97-kicker">League</span>
              <select
                value={newPoolLeague}
                onChange={(event) => setNewPoolLeague(event.target.value)}
                className="c97-field"
                style={{ marginTop: "var(--c97-sp-1)" }}
              >
                {snapshot.leagues.map((entry) => (
                  <option key={entry.key} value={entry.key} disabled={entry.fixtures.length === 0}>
                    {leagueOptionLabel(entry)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="c97-kicker">Name</span>
              <input
                type="text"
                ref={newPoolNameRef}
                value={newPoolName}
                onChange={(event) => setNewPoolName(event.target.value)}
                placeholder="Office pool"
                className="c97-field"
                style={{ marginTop: "var(--c97-sp-1)" }}
              />
            </label>
            <button
              type="submit"
              className="c97-btn"
            >
              Add pool
            </button>
          </form>
          <p role="status" aria-live="polite" className="sp-typed text-sm text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-1)" }}>
            {status}
          </p>
          <StorageNotice status={persistenceStatus} className="sp-muted" />
        </section>

        {pool ? (
          <>
            <section className="sp-section" aria-label="Scoring rules">
              <h2 className="sp-h2">Scoring rules</h2>
              <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                Set these to match your pool&apos;s own rules, since every recommendation is ranked by
                the points it should earn under them. The scoring basis matters most in knockouts,
                since under 90-minute scoring a game that finishes 1-1 and goes to penalties scores
                as a 1-1 draw, and under final-result scoring your pick compares against the score
                after extra time.{" "}
                <span id={shootoutNoteId}>
                  The shootout setting only applies under final-result scoring, so it is switched
                  off while the basis is the 90-minute result.
                </span>
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3" style={{ gap: "var(--c97-sp-2)", marginTop: "var(--c97-sp-1)" }}>
                <NumberSetting
                  label="Exact score points"
                  value={pool.rules.exact}
                  min={0}
                  max={100}
                  onChange={(value) =>
                    patch((current) => ({
                      ...current,
                      rules: { ...current.rules, exact: Math.max(0, Math.min(100, value ?? 0)) },
                    }))
                  }
                />
                <NumberSetting
                  label="Winner and goal difference"
                  value={pool.rules.correctDifference}
                  min={0}
                  max={100}
                  onChange={(value) =>
                    patch((current) => ({
                      ...current,
                      rules: { ...current.rules, correctDifference: Math.max(0, Math.min(100, value ?? 0)) },
                    }))
                  }
                />
                <NumberSetting
                  label="Correct outcome only"
                  value={pool.rules.correctOutcome}
                  min={0}
                  max={100}
                  onChange={(value) =>
                    patch((current) => ({
                      ...current,
                      rules: { ...current.rules, correctOutcome: Math.max(0, Math.min(100, value ?? 0)) },
                    }))
                  }
                />
                <SelectSetting<ScoringBasis>
                  label="Scoring basis"
                  value={pool.rules.basis}
                  options={[
                    { value: "ninetyMinutes", label: "90-minute result" },
                    { value: "finalResult", label: "Final result (after extra time)" },
                  ]}
                  onChange={(basis) =>
                    patch((current) => ({ ...current, rules: { ...current.rules, basis } }))
                  }
                />
                <label className="sp-check">
                  <input
                    type="checkbox"
                    checked={pool.rules.penaltiesCountAsWin}
                    // Only the final-result path reads it, so it is off under 90-minute scoring.
                    disabled={pool.rules.basis !== "finalResult"}
                    aria-describedby={shootoutNoteId}
                    onChange={(event) =>
                      patch((current) => ({
                        ...current,
                        rules: { ...current.rules, penaltiesCountAsWin: event.target.checked },
                      }))
                    }
                    className="c97-check"
                  />
                  <span className="text-xs font-semibold text-[var(--c97-ink)]">
                    Shootout winner counts as the winner
                  </span>
                </label>
              </div>
            </section>

            <section className="sp-section" aria-label="Pool basics">
              <h2 className="sp-typed sp-h2">
                {pool.name}
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3" style={{ gap: "var(--c97-sp-2)", marginTop: "var(--c97-sp-1)" }}>
                {/* Keyed, so switching pools drops a name typed for the last one. */}
                <NameSetting
                  key={pool.id}
                  label="Pool name"
                  value={pool.name}
                  onChange={(name) => patch((current) => ({ ...current, name }))}
                />
                <SelectSetting
                  label="League"
                  value={pool.leagueKey}
                  options={snapshot.leagues.map((entry) => ({
                    value: entry.key,
                    label: leagueOptionLabel(entry),
                    disabled: entry.fixtures.length === 0,
                  }))}
                  onChange={(leagueKey) => patch((current) => ({ ...current, leagueKey }))}
                />
                <SelectSetting
                  label="Timezone"
                  value={pool.timezone ?? "browser"}
                  options={[
                    { value: "browser", label: "Browser default" },
                    ...TIMEZONES.map((zone) => ({ value: zone, label: zone })),
                  ]}
                  onChange={(zone) =>
                    patch((current) => ({ ...current, timezone: zone === "browser" ? null : zone }))
                  }
                  hint="Kickoffs and lock times display in this zone."
                />
                <NumberSetting
                  label="Lock offset (minutes before kickoff)"
                  value={pool.lockOffsetMinutes}
                  min={0}
                  max={1440}
                  onChange={(value) =>
                    patch((current) => ({
                      ...current,
                      lockOffsetMinutes: Math.max(0, Math.min(1440, Math.round(value ?? 0))),
                    }))
                  }
                />
              </div>
            </section>

            <section className="sp-section" aria-label="Rivals">
              <h2 className="sp-h2">Rivals</h2>
              <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                The people you&apos;re actually racing. Their picks go in on the tracker page; the
                adjustment covers points they banked before you started tracking.
              </p>
              <ul className="sp-rows">
                {pool.rivals.map((rival) => (
                  <li key={rival.id} className="sp-row sp-row-form">
                    <NameSetting
                      label="Name"
                      value={rival.name}
                      onChange={(name) =>
                        updateRival(pool.id, rival.id, (current) => ({ ...current, name }))
                      }
                    />
                    <NumberSetting
                      label="Points adjustment"
                      value={rival.pointsAdjustment}
                      onChange={(value) =>
                        updateRival(pool.id, rival.id, (current) => ({
                          ...current,
                          pointsAdjustment: value ?? 0,
                        }))
                      }
                    />
                    <ConfirmRemove
                      name={rival.name}
                      className="c97-btn"
                      emptyFocusRef={newRivalInputRef}
                      onConfirm={() => {
                        const kept = removeRival(pool.id, rival.id) === "persistent";
                        setStatus(`Removed ${rival.name} and their ${kept ? "saved picks" : "picks"}.`);
                      }}
                    />
                  </li>
                ))}
              </ul>
              <form
                aria-label="Create rival"
                className="flex flex-wrap items-end"
                style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-1)" }}
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = newRivalName.trim();
                  if (!name) {
                    setNewRivalError("Enter a name for the rival.");
                    newRivalInputRef.current?.focus();
                    return;
                  }
                  addRival(pool.id, name);
                  setNewRivalName("");
                  setNewRivalError("");
                  setStatus(`Added ${name} to ${pool.name}. Enter their picks in the tracker.`);
                }}
              >
                <label className="block">
                  <span className="c97-kicker">New rival</span>
                  <input
                    type="text"
                    ref={newRivalInputRef}
                    value={newRivalName}
                    onChange={(event) => {
                      setNewRivalName(event.target.value);
                      setNewRivalError("");
                    }}
                    aria-invalid={!!newRivalError || undefined}
                    aria-describedby={newRivalError ? newRivalErrorId : undefined}
                    placeholder="Dana"
                    className="c97-field"
                    style={{ marginTop: "var(--c97-sp-1)" }}
                  />
                </label>
                <button
                  type="submit"
                  className="c97-btn"
                >
                  Add rival
                </button>
              </form>
              {newRivalError ? (
                <p id={newRivalErrorId} role="alert" className="text-sm" style={{ marginTop: "var(--c97-sp-1)", color: "var(--c97-negative)" }}>
                  {newRivalError}
                </p>
              ) : null}
            </section>

            <details className="c97-disclosure">
              <summary className="c97-btn-ghost">
                <span data-when="closed">Show advanced settings</span>
                <span data-when="open">Hide advanced settings</span>
              </summary>
              <h2 className="sp-h2">Advanced settings</h2>
              <p className="text-sm text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                These three groups shape the recommendation and all of them have working defaults,
                so a new pool can skip them.
              </p>
              <div className="flex flex-col" style={{ rowGap: "var(--c97-sp-3)", marginTop: "var(--c97-sp-2)" }}>
                <section className="sp-section" aria-label="Standing and risk">
                  <h3 className="sp-h3">Your standing and how much risk to take</h3>
                  <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                    The gap to whoever sits nearest above and below you, against the games remaining,
                    sets how much risk the recommendation takes. Auto works that out from these numbers,
                    and protect and chase force it. A new pool starts on auto with no gaps entered. My
                    points is your full current total in the pool. You type it in, the tracker does not
                    update it, and the tracker measures each rival&apos;s gap against it.
                  </p>
                  <div
                    className="grid sm:grid-cols-2 lg:grid-cols-3"
                    style={{ gap: "var(--c97-sp-2)", marginTop: "var(--c97-sp-1)" }}
                    onFocus={() => setHeldStanding(pool.standing)}
                    onBlur={() => setHeldStanding(null)}
                  >
                    <NumberSetting
                      label="My points"
                      value={pool.standing.myPoints}
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          standing: { ...current.standing, myPoints: value ?? 0 },
                        }))
                      }
                    />
                    <NumberSetting
                      label="Nearest above (points)"
                      value={pool.standing.nearestAbovePoints}
                      allowEmpty
                      hint="Leave empty when you lead the pool."
                      warning={
                        wrong?.above && wrongBefore?.above
                          ? `Someone above you can't have fewer than your ${mine}, so enter their full total.`
                          : ""
                      }
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          standing: { ...current.standing, nearestAbovePoints: value },
                        }))
                      }
                    />
                    <NumberSetting
                      label="Nearest below (points)"
                      value={pool.standing.nearestBelowPoints}
                      allowEmpty
                      hint="Leave empty when you're last."
                      warning={
                        wrong?.below && wrongBefore?.below
                          ? `Someone below you can't have more than your ${mine}, so enter their full total.`
                          : ""
                      }
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          standing: { ...current.standing, nearestBelowPoints: value },
                        }))
                      }
                    />
                    <NumberSetting
                      label="Pool size"
                      value={pool.standing.poolSize}
                      min={2}
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          standing: { ...current.standing, poolSize: Math.max(2, Math.round(value ?? 2)) },
                        }))
                      }
                    />
                    <NumberSetting
                      label="Games remaining"
                      value={pool.standing.gamesRemaining}
                      min={0}
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          standing: {
                            ...current.standing,
                            gamesRemaining: Math.max(0, Math.round(value ?? 0)),
                          },
                        }))
                      }
                    />
                    <SelectSetting<Posture>
                      label="Risk approach"
                      value={pool.standing.posture}
                      options={[
                        { value: "auto", label: "Auto (from the gaps)" },
                        { value: "protect", label: "Protect the lead" },
                        { value: "chase", label: "Chase" },
                        { value: "neutral", label: "Neutral (most expected points)" },
                      ]}
                      onChange={(posture) =>
                        patch((current) => ({
                          ...current,
                          standing: { ...current.standing, posture },
                        }))
                      }
                    />
                  </div>
                </section>

                <section className="sp-section" aria-label="Rest of the pool">
                  <h3 className="sp-h3">What the rest of the pool picks</h3>
                  <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                    An estimate of what everyone else in the pool submits, which is mostly the favorite
                    at its single most likely score. It is a rule of thumb, and these shares were not
                    measured from a real pool. Rival picks you enter in the tracker score the rival table only
                    and do not change this estimate.
                  </p>
                  <div className="grid sm:grid-cols-2" style={{ gap: "var(--c97-sp-2)", marginTop: "var(--c97-sp-1)" }}>
                    <NumberSetting
                      label="Share on the single most likely score"
                      value={pool.field.modalShare}
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      hint="0.30 means about a third of the pool lands on the single obvious score."
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          field: { ...current.field, modalShare: value ?? 0.3 },
                        }))
                      }
                    />
                    <NumberSetting
                      label="Total share on the few obvious scores"
                      value={pool.field.chalkShare}
                      min={0.1}
                      max={0.95}
                      step={0.05}
                      hint="0.65 means about two thirds of the pool lands on one of a few obvious scores, the one above included."
                      onChange={(value) =>
                        patch((current) => ({
                          ...current,
                          field: { ...current.field, chalkShare: value ?? 0.65 },
                        }))
                      }
                    />
                  </div>
                </section>

                <section className="sp-section" aria-label="Odds conversion">
                  <h3 className="sp-h3">How the odds become probabilities</h3>
                  <div className="grid sm:grid-cols-2" style={{ gap: "var(--c97-sp-2)", marginTop: "var(--c97-sp-1)" }}>
                    <SelectSetting<DevigMethod>
                      label="Bookmaker margin removal"
                      value={pool.devigMethod}
                      options={[
                        { value: "proportional", label: "Proportional (standard)" },
                        { value: "power", label: "Power (accounts for long shots being overpriced)" },
                      ]}
                      onChange={(devigMethod) => patch((current) => ({ ...current, devigMethod }))}
                      hint="Bookmaker odds add up to more than 100% because of the bookmaker's margin. This sets how that margin is taken out, which the match detail calls the de-vig."
                    />
                  </div>
                </section>
              </div>
            </details>

            <section className="sp-section" aria-label="Data status">
              <h2 className="sp-h2">Data status</h2>
              <div className="scroll-shadow-x overflow-x-auto" style={{ marginTop: "var(--c97-sp-1)" }} role="region" aria-label="League data status (scrollable)" tabIndex={0}>
                <table className="c97-table" aria-label="Snapshot status per league">
                  <thead>
                    <tr>
                      <th scope="col">League</th>
                      <th scope="col">Refreshed</th>
                      <th scope="col">Fixtures</th>
                      <th scope="col" className="hidden sm:table-cell">Sources</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.leagues.map((league) => (
                      <tr key={league.key}>
                        <th scope="row">
                          <span className="font-semibold">
                            {league.name}
                            {league.sample ? (
                              <span className="text-3xs uppercase text-[var(--c97-ink-2)]" style={{ marginLeft: "var(--c97-sp-0)" }}>sample</span>
                            ) : null}
                          </span>
                        </th>
                        <td className="text-2xs text-[var(--c97-ink-2)]">
                          {formatAge(league.generatedAt, nowIso)}
                        </td>
                        <td className="font-mono">
                          {league.fixtures.length}
                        </td>
                        <td className="hidden text-2xs text-[var(--c97-ink-2)] sm:table-cell">
                          {league.sources.fixtures} / {league.sources.odds}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-1)" }}>
                The fixtures and odds come from a snapshot I set up to refresh every six hours once
                the live data feeds are connected, and until then it stays as it was built, so the
                Refreshed column above is where to check how current each league is. The newest 48 price
                changes per game are kept, which is what lets the match detail show how the line
                moved.
              </p>
            </section>

            <section className="sp-section" aria-label="Delete pool">
              <h2 className="sp-h2">Delete this pool</h2>
              <p className="text-2xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
                Removes the pool, its picks, rivals, flags, and hand-entered odds from this
                browser. There is no undo.
              </p>
              <div className="flex flex-wrap" style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-1)" }}>
                {/* Keyed, so switching pools drops a question asked about the last one. */}
                <ConfirmRemove
                  key={pool.id}
                  label="Delete"
                  name={pool.name}
                  printName
                  className="sp-btn-wrap c97-btn"
                  emptyFocusRef={newPoolNameRef}
                  onConfirm={() => {
                    const kept = removePool(pool.id) === "persistent";
                    setStatus(`Deleted ${pool.name} and its ${kept ? "saved data" : "data"}.`);
                  }}
                />
              </div>
            </section>
          </>
        ) : (
          <p className="text-sm text-[var(--c97-ink-2)]">
            No pool selected. Add one above and its settings show up here.
          </p>
        )}
      </div>
    </div>
  );
}
