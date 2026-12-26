"use client";

import { startTransition, useEffect, useMemo, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { formatDateTime, formatUpdatedAt } from "@/lib/date-formatters";
import { useLocalStoragePersistenceStatus, useLocalStorageString } from "@/hooks/useLocalStorageString";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import { f1PricesKey, f1ResultsKey, parseF1Prices, applyF1Prices } from "@/lib/fantasyFormula1Records";
import { StorageNotice } from "@/components/StorageNotice";
import { RaceNotebook } from "./RaceNotebook";
import { readBrowserStorageString, writeBrowserStorageJson } from "@/lib/browserStorage";
import {
  buildFantasyFormula1Assets,
  EMPTY_FANTASY_FORMULA1_LINEUP,
  FANTASY_FORMULA1_BUDGET,
  FANTASY_FORMULA1_CONSTRUCTOR_SLOTS,
  FANTASY_FORMULA1_DRIVER_SLOTS,
  getFantasyFormula1StorageKey,
  optimizeFantasyFormula1Lineups,
  sanitizeFantasyFormula1Lineup,
  summarizeFantasyFormula1Lineup,
} from "@/lib/fantasyFormula1";
import type { Formula1Summary } from "@/types/formula1";
import type {
  FantasyFormula1Asset,
  FantasyFormula1Lineup,
  FantasyFormula1OptimizationCandidate,
} from "@/types/fantasyFormula1";
import { GarageSignature } from "./GarageSignature";
import { normalizeHexColor } from "@/lib/hexColor";
import { formatMoney } from "./garage";
import "./fantasy-formula-1.css";
import {
  buildFantasyFormula1Href,
  FANTASY_FORMULA1_FOCUS_OPTIONS,
  FANTASY_FORMULA1_ROUTE,
  FANTASY_FORMULA1_SORT_LABELS,
  FANTASY_FORMULA1_SORT_OPTIONS,
  normalizeFantasyFormula1State,
  type FantasyFormula1Focus,
  type FantasyFormula1RouteState,
  type FantasyFormula1Sort,
} from "./fantasy-formula-1-state";

interface FantasyFormula1ClientProps {
  initialState: FantasyFormula1RouteState;
  summary: Formula1Summary;
}

function formatPoints(value: number): string {
  return value.toFixed(1);
}

function getTeamAccentStyle(teamColor: string | null): CSSProperties {
  return { boxShadow: `inset 4px 0 0 ${normalizeHexColor(teamColor) ?? "var(--ff1-ink-2)"}` };
}

function AssetAvatar({ asset }: { asset: FantasyFormula1Asset }) {
  if (asset.headshotUrl) {
    return (
      <span className="ff1-avatar">
        <img src={asset.headshotUrl} alt="" loading="lazy" decoding="async" />
      </span>
    );
  }

  return <span className="ff1-avatar">{asset.shortName.slice(0, 3)}</span>;
}

function SortAndFocusControls({
  activeSort,
  activeFocus,
  onSort,
  onFocus,
}: {
  activeSort: FantasyFormula1Sort;
  activeFocus: FantasyFormula1Focus;
  onSort: (sort: FantasyFormula1Sort) => void;
  onFocus: (focus: FantasyFormula1Focus) => void;
}) {
  return (
    // On a phone the row scrolls sideways, and a browser gives a partly visible button focus
    // without scrolling it, so the row brings the focused button fully into view.
    <div
      className="ff1-controls"
      onFocus={(event) => event.target.scrollIntoView?.({ block: "nearest", inline: "nearest" })}
    >
      <div className="ff1-switch" role="group" aria-label="Sort assets by">
        {FANTASY_FORMULA1_SORT_OPTIONS.map((sort) => (
          <button key={sort} type="button" aria-pressed={sort === activeSort} onClick={() => onSort(sort)}>
            {FANTASY_FORMULA1_SORT_LABELS[sort]}
          </button>
        ))}
      </div>
      <div className="ff1-switch" role="group" aria-label="Filter assets by kind">
        {FANTASY_FORMULA1_FOCUS_OPTIONS.map((focus) => {
          const isActive = focus === activeFocus;
          return (
            <button
              key={focus}
              type="button"
              aria-pressed={isActive}
              onClick={() => onFocus(isActive ? null : focus)}
            >
              {focus === "drivers" ? "Drivers" : "Constructors"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LineupCard({
  candidate,
  isCurrent,
  onApply,
}: {
  candidate: FantasyFormula1OptimizationCandidate;
  isCurrent: boolean;
  onApply: (candidate: FantasyFormula1OptimizationCandidate) => void;
}) {
  return (
    <li className="ff1-card" data-current={isCurrent ? "true" : undefined}>
      <p className="ff1-card-head">
        <span>Option {candidate.rank}</span>
        <span className="ff1-card-points">{formatPoints(candidate.projectedPoints)} pts</span>
        <span>value {formatPoints(candidate.valueRating)}</span>
      </p>
      <p className="ff1-card-drivers">{candidate.drivers.map((asset) => asset.shortName).join(" · ")}</p>
      <p className="ff1-card-meta">{candidate.constructors.map((asset) => asset.name).join(" · ")}</p>
      <p className="ff1-card-meta ff1-mono">
        {formatMoney(candidate.totalPrice)} · {formatMoney(candidate.budgetRemaining)} left
      </p>
      {/* One button in both states. Swapping it for a label on Use would unmount
          the element that has focus and drop a keyboard user to the page top. */}
      <button
        type="button"
        className={isCurrent ? "ff1-card-current" : "ff1-btn"}
        aria-label={isCurrent ? undefined : `Use option ${candidate.rank}`}
        aria-disabled={isCurrent || undefined}
        onClick={isCurrent ? undefined : () => onApply(candidate)}
      >
        {isCurrent ? (
          "Your team"
        ) : (
          <>
            <Sparkles size={16} aria-hidden="true" />
            Use
          </>
        )}
      </button>
    </li>
  );
}

function LineupCards({
  candidates,
  selectedIds,
  onApply,
}: {
  candidates: FantasyFormula1OptimizationCandidate[];
  selectedIds: Set<string>;
  onApply: (candidate: FantasyFormula1OptimizationCandidate) => void;
}) {
  return (
    <section className="ff1-lineups" aria-labelledby="ff1-lineups-heading" data-testid="fantasy-formula-1-lineups">
      <h2 id="ff1-lineups-heading" className="ff1-h2">
        Best model lineups
      </h2>
      {candidates.length > 0 ? (
        <ol className="ff1-cards">
          {candidates.map((candidate) => (
            <LineupCard
              key={`${candidate.rank}-${candidate.assets.map((asset) => asset.id).join("-")}`}
              candidate={candidate}
              isCurrent={
                selectedIds.size === candidate.assets.length &&
                candidate.assets.every((asset) => selectedIds.has(asset.id))
              }
              onApply={onApply}
            />
          ))}
        </ol>
      ) : (
        <p className="ff1-empty">
          No valid optimized lineup is available. Unlock a few picks or reset the team, since the
          optimizer only returns complete lineups inside the budget.
        </p>
      )}
    </section>
  );
}

function AssetAction({
  asset,
  selected,
  disabled,
  onAdd,
  onRemove,
}: {
  asset: FantasyFormula1Asset;
  selected: boolean;
  disabled: boolean;
  onAdd: (asset: FantasyFormula1Asset) => void;
  onRemove: (asset: FantasyFormula1Asset) => void;
}) {
  if (selected) {
    return (
      <button type="button" className="ff1-btn" aria-label={`Remove ${asset.name}`} onClick={() => onRemove(asset)}>
        <Trash2 size={15} aria-hidden="true" />
        Remove
      </button>
    );
  }

  return (
    <button
      type="button"
      className="ff1-btn ff1-btn-add"
      disabled={disabled}
      aria-label={`Add ${asset.name}`}
      onClick={() => onAdd(asset)}
    >
      <Plus size={15} aria-hidden="true" />
      Add
    </button>
  );
}

const RISK_CLASS = { low: "ff1-risk-low", medium: "ff1-risk-medium", high: "ff1-risk-high" } as const;

function AssetsTable({
  assets,
  selectedIds,
  lineup,
  onAdd,
  onRemove,
  enteredPrices,
}: {
  assets: FantasyFormula1Asset[];
  selectedIds: Set<string>;
  lineup: FantasyFormula1Lineup;
  onAdd: (asset: FantasyFormula1Asset) => void;
  onRemove: (asset: FantasyFormula1Asset) => void;
  enteredPrices: Record<string, number>;
}) {
  if (assets.length === 0) {
    return (
      <div className="ff1-empty">
        <p className="ff1-strong">No Formula 1 fantasy assets are available.</p>
        <p>
          The checked-in OpenF1 snapshot needs standings or a published race classification before
          this model can build a slate.
        </p>
      </div>
    );
  }

  return (
    <div className="ff1-table-scroll" role="region" aria-label="Formula 1 fantasy asset board" tabIndex={0}>
      {/* One table for both widths, so each Add button exists once. Below
          640px the middle columns are hidden and the asset cell carries them. */}
      <table className="ff1-table">
        <thead>
          <tr>
            <th scope="col">Asset</th>
            <th scope="col" className="hidden sm:table-cell">Type</th>
            <th scope="col" data-align="end" className="hidden sm:table-cell">Price</th>
            <th scope="col" data-align="end" className="hidden sm:table-cell">Projection</th>
            <th scope="col" data-align="end" className="hidden sm:table-cell">Value</th>
            <th scope="col" data-align="end" className="hidden sm:table-cell">Form</th>
            <th scope="col" className="hidden sm:table-cell">Risk</th>
            <th scope="col" data-align="end" className="ff1-col-action">
              Team
            </th>
          </tr>
        </thead>
        <tbody>
          {assets.map((asset) => {
            const selected = selectedIds.has(asset.id);
            const slotFull =
              asset.kind === "driver"
                ? lineup.driverIds.length >= FANTASY_FORMULA1_DRIVER_SLOTS
                : lineup.constructorIds.length >= FANTASY_FORMULA1_CONSTRUCTOR_SLOTS;
            const standing = `P${asset.standingPosition}`;
            const risk = (
              <span className={`ff1-risk ${RISK_CLASS[asset.risk]}`}>
                {asset.risk}
              </span>
            );

            return (
              <tr key={asset.id} data-selected={selected ? "true" : undefined}>
                <th scope="row" aria-label={asset.name} style={getTeamAccentStyle(asset.teamColor)}>
                  <div className="ff1-asset">
                    <AssetAvatar asset={asset} />
                    <div className="ff1-asset-text">
                      <p className="ff1-strong">{asset.name}</p>
                      <p className="ff1-asset-meta hidden sm:block">
                        {standing}
                        {asset.kind === "driver" && asset.teamName ? ` · ${asset.teamName}` : ""}
                      </p>
                    </div>
                  </div>
                  {/* A phone's row. The line that is always there has the two
                      numbers a pick turns on, and it opens the other columns. */}
                  <details className="ff1-more sm:hidden">
                    <summary>
                      <span>
                        <span className="sr-only">{asset.name}, </span>
                        {formatMoney(asset.price)} {Object.hasOwn(enteredPrices, asset.id) ? "entered" : "model"} &middot; {formatPoints(asset.projectedPoints)} projected
                      </span>
                      <span className="ff1-more-toggle" aria-hidden="true">
                        <span data-when="closed">More</span>
                        <span data-when="open">Less</span>
                      </span>
                    </summary>
                    <dl className="ff1-more-list">
                      {(
                        [
                          ["Type", <span key="type" className="capitalize">{asset.kind}</span>],
                          ["Standing", standing],
                          ["Value", formatPoints(asset.valueRating)],
                          ["Form", formatPoints(asset.formScore)],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                      <div className="ff1-more-wide">
                        <dt>Risk</dt>
                        <dd>
                          {risk} {asset.riskReason}
                        </dd>
                      </div>
                    </dl>
                  </details>
                </th>
                <td className="hidden capitalize sm:table-cell">{asset.kind}</td>
                <td data-align="end" className="hidden sm:table-cell">{formatMoney(asset.price)}<span className="ff1-asset-meta"> {Object.hasOwn(enteredPrices, asset.id) ? "Entered" : "Model"}</span></td>
                <td data-align="end" className="hidden sm:table-cell">{formatPoints(asset.projectedPoints)}</td>
                <td data-align="end" className="hidden sm:table-cell">{formatPoints(asset.valueRating)}</td>
                <td data-align="end" className="hidden sm:table-cell">{formatPoints(asset.formScore)}</td>
                <td className="hidden sm:table-cell">
                  <span title={asset.riskReason}>
                    {risk}
                    <span className="sr-only">. {asset.riskReason}</span>
                  </span>
                </td>
                <td data-align="end">
                  <AssetAction
                    asset={asset}
                    selected={selected}
                    disabled={!selected && slotFull}
                    onAdd={onAdd}
                    onRemove={onRemove}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function sortFantasyFormula1Assets(assets: FantasyFormula1Asset[], sort: FantasyFormula1Sort): FantasyFormula1Asset[] {
  return [...assets].sort((left, right) => {
    switch (sort) {
      case "projection":
        return right.projectedPoints - left.projectedPoints || left.price - right.price;
      case "price":
        return right.price - left.price || right.projectedPoints - left.projectedPoints;
      case "form":
        return right.formScore - left.formScore || right.projectedPoints - left.projectedPoints;
      case "value":
      default:
        return right.valueRating - left.valueRating || right.projectedPoints - left.projectedPoints;
    }
  });
}

function parsePersistedLineup(value: string | null): FantasyFormula1Lineup | null {
  if (!value) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as Partial<FantasyFormula1Lineup>;
    return {
      driverIds: Array.isArray(parsed.driverIds) ? parsed.driverIds : [],
      constructorIds: Array.isArray(parsed.constructorIds) ? parsed.constructorIds : [],
      lockedAssetIds: Array.isArray(parsed.lockedAssetIds) ? parsed.lockedAssetIds : [],
    };
  } catch {
    return null;
  }
}

// `initialState` is left unread on purpose, see the note on `routeState`.
export function FantasyFormula1Client({ summary: seasonSummary }: FantasyFormula1ClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // The URL alone is the state, and a bare URL is the default. The page keeps
  // the props of the last render the server sent, so after Back `initialState`
  // can still name the sort just left, and writing it would undo the Back.
  const routeState = useMemo(() => normalizeFantasyFormula1State(searchParams), [searchParams]);
  const modelAssets = useMemo(() => buildFantasyFormula1Assets(seasonSummary), [seasonSummary]);
  const prices = useBrowserRecord(f1PricesKey(seasonSummary.season, seasonSummary.nextMeeting?.key ?? "season"), parseF1Prices);
  const assets = useMemo(() => applyF1Prices(modelAssets, prices.value), [modelAssets, prices.value]);
  const storageKey = getFantasyFormula1StorageKey(seasonSummary.season);
  const storedLineup = useLocalStorageString(storageKey);
  const lineupStorage = useLocalStoragePersistenceStatus(storageKey);
  const resultsStorage = useLocalStoragePersistenceStatus(f1ResultsKey(seasonSummary.season));
  // The team, the entered prices, and the race notebook each save under a key of their own, and one notice covers them.
  const isUnsaved = [lineupStorage, prices.status, resultsStorage].includes("memory-only");
  const lineup = useMemo(
    () => sanitizeFantasyFormula1Lineup(parsePersistedLineup(storedLineup) ?? EMPTY_FANTASY_FORMULA1_LINEUP, assets),
    [storedLineup, assets]
  );

  useEffect(() => {
    const currentQuery = searchParams.toString();
    const currentHref = `${FANTASY_FORMULA1_ROUTE}${currentQuery ? `?${currentQuery}` : ""}`;
    const normalizedHref = buildFantasyFormula1Href(routeState, searchParams);
    if (currentHref === normalizedHref) {
      return;
    }

    startTransition(() => {
      router.replace(normalizedHref, { scroll: false });
    });
  }, [routeState, router, searchParams]);

  function updateRouteState(nextState: Partial<FantasyFormula1RouteState>) {
    const nextRouteState = { ...routeState, ...nextState };

    startTransition(() => {
      router.push(buildFantasyFormula1Href(nextRouteState, searchParams), { scroll: false });
    });
  }

  function updateLineup(updater: (current: FantasyFormula1Lineup) => FantasyFormula1Lineup) {
    // Commit before rendering so an immediate reload keeps the edit. Read the
    // newest save first so a second tab's additions are included in this edit.
    const current = sanitizeFantasyFormula1Lineup(
      parsePersistedLineup(readBrowserStorageString(storageKey).value) ?? EMPTY_FANTASY_FORMULA1_LINEUP,
      assets
    );
    writeBrowserStorageJson(storageKey, sanitizeFantasyFormula1Lineup(updater(current), assets));
  }

  function addAsset(asset: FantasyFormula1Asset) {
    updateLineup((current) => {
      if (asset.kind === "driver") {
        if (current.driverIds.includes(asset.id) || current.driverIds.length >= FANTASY_FORMULA1_DRIVER_SLOTS) {
          return current;
        }

        return { ...current, driverIds: [...current.driverIds, asset.id] };
      }

      if (
        current.constructorIds.includes(asset.id) ||
        current.constructorIds.length >= FANTASY_FORMULA1_CONSTRUCTOR_SLOTS
      ) {
        return current;
      }

      return { ...current, constructorIds: [...current.constructorIds, asset.id] };
    });
  }

  function removeAsset(asset: FantasyFormula1Asset) {
    updateLineup((current) => ({
      driverIds: current.driverIds.filter((id) => id !== asset.id),
      constructorIds: current.constructorIds.filter((id) => id !== asset.id),
      lockedAssetIds: current.lockedAssetIds.filter((id) => id !== asset.id),
    }));
  }

  function toggleLock(asset: FantasyFormula1Asset) {
    updateLineup((current) => {
      const locked = current.lockedAssetIds.includes(asset.id);
      return {
        ...current,
        lockedAssetIds: locked
          ? current.lockedAssetIds.filter((id) => id !== asset.id)
          : [...current.lockedAssetIds, asset.id],
      };
    });
  }

  function applyCandidate(candidate: FantasyFormula1OptimizationCandidate) {
    // The locks come from the newest save too, so a lock made in another tab survives.
    updateLineup((current) => ({
      driverIds: candidate.drivers.map((asset) => asset.id),
      constructorIds: candidate.constructors.map((asset) => asset.id),
      lockedAssetIds: current.lockedAssetIds.filter((id) => candidate.assets.some((asset) => asset.id === id)),
    }));
  }

  function resetLineup() {
    updateLineup(() => EMPTY_FANTASY_FORMULA1_LINEUP);
  }

  const summary = useMemo(() => summarizeFantasyFormula1Lineup(assets, lineup), [assets, lineup]);
  const lockedIds = useMemo(() => new Set(lineup.lockedAssetIds), [lineup.lockedAssetIds]);
  const selectedIds = useMemo(
    () => new Set([...lineup.driverIds, ...lineup.constructorIds]),
    [lineup.constructorIds, lineup.driverIds]
  );
  const candidates = useMemo(() => optimizeFantasyFormula1Lineups(assets, lockedIds, 3), [assets, lockedIds]);
  const sortedAssets = useMemo(() => {
    const focusedAssets =
      routeState.focus === "drivers"
        ? assets.filter((asset) => asset.kind === "driver")
        : routeState.focus === "constructors"
          ? assets.filter((asset) => asset.kind === "constructor")
          : assets;

    return sortFantasyFormula1Assets(focusedAssets, routeState.sort);
  }, [assets, routeState.focus, routeState.sort]);

  const nextMeeting = seasonSummary.nextMeeting;
  const nextRaceStart = nextMeeting?.raceStartsAt ?? nextMeeting?.startAt ?? null;
  // Read from the snapshot and not the clock, so the server and the browser print the same line.
  const { completedRaces, upcomingRaces } = seasonSummary.seasonMetrics;
  const lastRace = seasonSummary.lastCompletedMeeting;
  const isSeasonComplete = !nextMeeting && upcomingRaces === 0 && completedRaces > 0;
  const statusLine = [
    `${seasonSummary.season} season`,
    `OpenF1 snapshot built ${formatUpdatedAt(seasonSummary.generatedAt)}`,
    // The start prints with its time and zone, since a bare Pacific date reads a day early for some rounds.
    nextMeeting ? `Next race ${nextMeeting.name}${nextRaceStart ? `, ${formatDateTime(nextRaceStart)}` : ""}` : null,
    isSeasonComplete
      ? `Season complete, so the projections use the final standings${lastRace ? ` and the ${lastRace.name} result` : ""}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="ff1-root">
      <div className="c97-shell c97-frame ff1-page">
        <header className="ff1-titlerow">
          <h1 className="ff1-title">Fantasy Formula 1</h1>
          <p className="ff1-standfirst">
            Pick five drivers and two constructors under a $100m budget, lock the ones you are sure
            of, and let the optimizer fill the rest.
          </p>
          <p className="ff1-status">{statusLine}</p>
        </header>

        <div className="ff1-builder">
          <GarageSignature
            summary={summary}
            budget={FANTASY_FORMULA1_BUDGET}
            lockedIds={lockedIds}
            onRemove={removeAsset}
            onToggleLock={toggleLock}
            onReset={resetLineup}
          />
          <StorageNotice status={isUnsaved ? "memory-only" : "persistent"} className="ff1-empty" />
          <LineupCards candidates={candidates} selectedIds={selectedIds} onApply={applyCandidate} />
        </div>

        <section className="ff1-slate" aria-labelledby="ff1-slate-heading" data-testid="fantasy-formula-1-shell">
          <div className="ff1-slate-toolbar">
            <h2 id="ff1-slate-heading" className="ff1-h2">
              {Object.keys(prices.value).length ? "Planning slate" : "Model slate"}
            </h2>
            <SortAndFocusControls
              activeSort={routeState.sort}
              activeFocus={routeState.focus}
              onSort={(sort) => updateRouteState({ sort })}
              onFocus={(focus) => updateRouteState({ focus })}
            />
          </div>
          <AssetsTable
            assets={sortedAssets}
            selectedIds={selectedIds}
            lineup={lineup}
            onAdd={addAsset}
            onRemove={removeAsset}
            enteredPrices={prices.value}
          />
        </section>

        <RaceNotebook key={`${seasonSummary.season}-${nextMeeting?.key ?? "season"}`} season={seasonSummary.season} race={nextMeeting?.name ?? ""} date={(nextRaceStart ?? "").slice(0, 10)} sourceAt={seasonSummary.generatedAt} assets={modelAssets} lineup={summary} prices={prices.value} onPrice={(id, value) => prices.update(latest => { const next = { ...latest }; if (value === null) delete next[id]; else next[id] = value; return next; })} />
        <section className="ff1-rules" aria-labelledby="ff1-rules-heading">
          <h2 id="ff1-rules-heading" className="ff1-h2">
            How the model scores a pick
          </h2>
          <p>
            Season points anchor each projection, last-race movement catches form, and the standings
            rank keeps the front-runners expensive, so the value rating moves a cheaper pick up when
            its projection earns the slot. A sprint weekend adds a small lift, a team holds five
            drivers and two constructors under the $100m model budget, the optimizer keeps every
            pick you lock, and the team {lineupStorage === "memory-only" ? "lasts only while this page stays open" : "saves in this browser"}.
          </p>
        </section>
      </div>
    </div>
  );
}
