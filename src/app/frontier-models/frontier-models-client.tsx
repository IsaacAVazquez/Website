"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useClientNow } from "@/hooks/useClientNow";
import {
  filterFrontierModels,
  formatPriceUsd,
  formatTokenCount,
  PRICE_TIER_LABELS,
} from "@/lib/frontierModels";
import { frontierReadouts } from "./readouts";
import { FrontierModelsTable } from "./components/FrontierModelsTable";
import { FrontierCostContextChart } from "./components/FrontierCostContextChart";
import { FrontierWorkload } from "./components/FrontierWorkload";
import {
  buildFrontierModelsHref,
  FRONTIER_MODALITY_LABELS,
  FRONTIER_MODELS_ROUTE,
  normalizeFrontierModelsState,
  resolveFrontierModelsState,
} from "./frontier-models-state";
import type {
  FrontierModalityFilter,
  FrontierModelsRouteState,
  FrontierModelsSnapshot,
  FrontierPriceTier,
  FrontierProviderFilter,
  FrontierTierFilter,
} from "@/types/frontierModels";
import { useRouteSync } from "@/hooks/useRouteSync";
import { formatLongUtcDate } from "@/lib/date-formatters";
import "./frontier-models.css";

interface FrontierModelsClientProps {
  initialState: FrontierModelsRouteState;
  snapshot: FrontierModelsSnapshot;
}

const MODALITY_FILTERS: FrontierModalityFilter[] = [
  "all",
  "text",
  "vision",
  "audio",
];

const SPEC_SHEET_ID = "frontier-spec-sheet";
const REVIEW_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;

const TIER_FILTERS: FrontierTierFilter[] = [
  "all",
  "budget",
  "standard",
  "premium",
];

// `initialState` is left unread on purpose, see the note on `routeState`.
export function FrontierModelsClient({
  snapshot,
}: FrontierModelsClientProps) {
  const searchParams = useSearchParams();

  // The URL alone is the state, and a bare URL is the default. The page keeps
  // the props of the last render the server sent, so after Back `initialState`
  // can still name the provider just left, and writing it would undo the Back.
  const routeState = normalizeFrontierModelsState(searchParams);
  const resolvedState = resolveFrontierModelsState(routeState, snapshot);

  const desiredHref = buildFrontierModelsHref(resolvedState, searchParams);

  const pushHref = useRouteSync(FRONTIER_MODELS_ROUTE, desiredHref);

  function navigate(nextState: FrontierModelsRouteState) {
    const resolvedNext = resolveFrontierModelsState(nextState, snapshot);
    const href = buildFrontierModelsHref(resolvedNext, searchParams);
    pushHref(href);
  }

  const filteredModels = useMemo(
    () =>
      filterFrontierModels(snapshot.models, {
        provider: resolvedState.provider,
        modality: resolvedState.modality,
        priceTier: resolvedState.priceTier,
      }),
    [
      snapshot.models,
      resolvedState.provider,
      resolvedState.modality,
      resolvedState.priceTier,
    ]
  );

  const readouts = useMemo(() => frontierReadouts(snapshot.models), [snapshot.models]);

  const asOf = snapshot.asOf ?? snapshot.generatedAt.slice(0, 10);
  const updatedAt = formatLongUtcDate(snapshot.generatedAt);
  // `now` is null on the server and during hydration, so the review window
  // reads as still open until the browser clock can say otherwise.
  const now = useClientNow();
  const reviewIsOverdue =
    !snapshot.verified || (now !== null && !(now - Date.parse(asOf) <= REVIEW_WINDOW_MS));

  function handleSelectModel(id: string | null) {
    navigate({ ...resolvedState, selectedModelId: id });
  }

  // A dot is pointer-only and the row it opens sits below the chart, often
  // off screen, so a pick from the chart brings that row into view and onto
  // focus. A pick from the table leaves the page where it is.
  const chartPick = useRef<string | null>(null);
  function handleChartSelect(id: string | null) {
    chartPick.current = id;
    handleSelectModel(id);
  }
  useEffect(() => {
    const id = chartPick.current;
    if (!id || resolvedState.selectedModelId !== id) return;
    chartPick.current = null;
    const toggle = document.querySelector<HTMLElement>(`[aria-controls="frontier-row-detail-${id}"]`);
    if (!toggle) return;
    const row = toggle.closest("tr") ?? toggle;
    const { top } = row.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight - 160) row.scrollIntoView?.({ block: "start" });
    toggle.focus({ preventScroll: true });
  }, [resolvedState.selectedModelId]);

  // Provider is the filter most visits use, so it stays in view. Modality and
  // price tier sit one action away, and open on their own whenever either is
  // set, so an active filter is never hidden.
  const hasExtraFilter = resolvedState.modality !== "all" || resolvedState.priceTier !== "all";
  const [extraFiltersOpen, setExtraFiltersOpen] = useState(hasExtraFilter);

  const liveFactsNote = snapshot.liveFacts
    ? ` · facts auto-checked ${formatLongUtcDate(snapshot.liveFacts.checkedAt)} against ${snapshot.liveFacts.sources.join(" + ")} · ${snapshot.liveFacts.updated} changed by the check, ${snapshot.liveFacts.confirmed} matched, ${snapshot.liveFacts.curatedOnly} not found in either catalog`
    : "";
  const asOfLine = `Snapshot built ${updatedAt}${liveFactsNote}`;

  return (
    <div className="frm-root">
      <div className="c97-shell c97-frame frm-page">
        <header className="frm-head">
          <h1 className="frm-title">Frontier Model Tracker</h1>
          <p className="frm-lede">
            A curated table of leading large language models with context windows, pricing, and
            modality coverage, set side by side without the marketing.
            {readouts.cheapest && readouts.largestContext
              ? ` The cheapest input price is ${formatPriceUsd(readouts.cheapest.inputPricePerMTokens)} per million tokens (${readouts.cheapest.providerLabel} ${readouts.cheapest.name}), and the largest context window is ${formatTokenCount(readouts.largestContext.contextWindow)} tokens (${readouts.largestContext.providerLabel} ${readouts.largestContext.name}).`
              : ""}
          </p>
          <p className="frm-asof">{asOfLine}</p>
          <p className="frm-disclosure">
            {/* The disclosure keeps the original meta line's words, as one sentence. */}
            {`Curated by hand, facts as of ${formatLongUtcDate(asOf)}${snapshot.verified ? "" : ", independent review pending"}.`}{" "}
            <a href={`#${SPEC_SHEET_ID}`} className="frm-jump">
              Jump to the spec sheet
            </a>
            {" · "}<a href="#frontier-workload" className="frm-jump">Estimate monthly cost</a>
          </p>
        </header>

        <section className="frm-chart" aria-label="Price against context window">
          <FrontierCostContextChart
            models={filteredModels}
            selectedModelId={resolvedState.selectedModelId}
            onSelectModel={handleChartSelect}
          />
        </section>

        <section id={SPEC_SHEET_ID} className="frm-sheet" aria-labelledby="frm-sheet-heading">
          <div className="frm-toolbar">
            <FilterGroup
              label="Provider"
              options={[
                { id: "all", label: "All providers" },
                ...snapshot.providers.map((provider) => ({
                  id: provider.id,
                  label: `${provider.label} (${provider.count})`,
                })),
              ]}
              value={resolvedState.provider}
              onChange={(value) =>
                navigate({
                  ...resolvedState,
                  provider: value as FrontierProviderFilter,
                  selectedModelId: null,
                })
              }
            />
            <details
              className="frm-more"
              open={extraFiltersOpen || hasExtraFilter}
              onToggle={(event) => setExtraFiltersOpen(event.currentTarget.open)}
            >
              {/* A set filter holds the block open. React would not reopen a
                  details the browser had just closed, because the open prop
                  stays true, so the close is stopped at the click, and the
                  summary says why it will not close. */}
              <summary
                aria-disabled={hasExtraFilter || undefined}
                onClick={(event) => {
                  if (hasExtraFilter) event.preventDefault();
                }}
              >
                <span data-when="closed">More filters</span>
                <span data-when="open">
                  {hasExtraFilter ? "Open while a filter is set" : "Fewer filters"}
                </span>
              </summary>
              <div className="frm-more-body">
                <FilterGroup
                  label="Modality"
                  options={MODALITY_FILTERS.map((modality) => ({
                    id: modality,
                    label:
                      modality === "all"
                        ? "Any modality"
                        : FRONTIER_MODALITY_LABELS[modality],
                  }))}
                  value={resolvedState.modality}
                  onChange={(value) =>
                    navigate({
                      ...resolvedState,
                      modality: value as FrontierModalityFilter,
                      selectedModelId: null,
                    })
                  }
                />
                <FilterGroup
                  label="Price tier"
                  options={TIER_FILTERS.map((tier) => ({
                    id: tier,
                    label:
                      tier === "all"
                        ? "Any tier"
                        : PRICE_TIER_LABELS[tier as FrontierPriceTier],
                  }))}
                  value={resolvedState.priceTier}
                  onChange={(value) =>
                    navigate({
                      ...resolvedState,
                      priceTier: value as FrontierTierFilter,
                      selectedModelId: null,
                    })
                  }
                />
                <p className="frm-tier-note">
                  A tier goes by the higher of a model&apos;s input and output price per million
                  tokens, so Budget is under $1, Standard is under $10, and Premium is $10 and up.
                </p>
              </div>
            </details>
          </div>

          <div className="frm-sheet-head">
            <h2 id="frm-sheet-heading" className="frm-h2">
              The spec sheet
            </h2>
            <p className="frm-count">
              {filteredModels.length} of {snapshot.models.length} models shown
            </p>
          </div>

          {reviewIsOverdue ? (
            <p className="frm-warn" role="status">
              This dataset is outside its 45-day review window or still unverified. I would not
              use its prices or model availability for a purchase decision until the source list
              is reviewed.
            </p>
          ) : null}

          {filteredModels.length === 0 ? (
            <div className="frm-empty">
              <p className="frm-empty-title">No models match those filters</p>
              <p>Try widening the provider, modality, or price-tier filters to see more options.</p>
            </div>
          ) : (
            <FrontierModelsTable
              models={filteredModels}
              selectedModelId={resolvedState.selectedModelId}
              onSelectModel={handleSelectModel}
            />
          )}
        </section>
        <FrontierWorkload models={snapshot.models} snapshotGeneratedAt={snapshot.generatedAt} factsAsOf={asOf} reviewIsOverdue={reviewIsOverdue} />
      </div>
    </div>
  );
}

interface FilterGroupProps {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

function FilterGroup({ label, options, value, onChange }: FilterGroupProps) {
  const labelId = useId();
  return (
    <div className="frm-group">
      <span id={labelId} className="frm-label">
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className="frm-switch">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === value}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
