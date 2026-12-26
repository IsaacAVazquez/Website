"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatUpdatedAt } from "@/lib/date-formatters";
import { ChevronDown, CircleAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type {
  TransitRouteState,
  TransitSectionStatus,
  TransitStationBoard,
  TransitSummary,
  TransitView,
} from "@/types/bayAreaTransit";
import {
  buildTransitHref,
  DEFAULT_TRANSIT_STATE,
  TRANSIT_ROUTE,
  normalizeTransitState,
} from "./bay-area-transit-state";
import { TransitSignature } from "./TransitSignature";
import "./bay-area-transit.css";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import { COMMUTE_KEY, parseCommute, commuteDepartures } from "./commute";
import { CommutePanel } from "./CommutePanel";
import { useRouteSync } from "@/hooks/useRouteSync";

interface BayAreaTransitClientProps {
  initialState: TransitRouteState;
  summary: TransitSummary;
  initialStationBoard: TransitStationBoard | null;
}

// The shared formatter pins Pacific time, which is where BART timestamps belong.
function formatGeneratedAt(value: string | null | undefined): string {
  return value ? formatUpdatedAt(value) : "Unavailable";
}

const DEPARTURES_FAILED = "The latest departures couldn't be loaded.";

/** A copy of the record without one key, or the record itself when it has no such key. */
function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

async function fetchTransitStationBoard(
  stationId: string,
  signal: AbortSignal
): Promise<TransitStationBoard> {
  let payload: (TransitStationBoard & { error?: string }) | null = null;
  let loaded = false;
  try {
    const response = await fetch(
      `/api/bay-area-transit/stations/${stationId}`,
      { signal }
    );
    payload = await response.json();
    loaded = response.ok;
  } catch {
    // No answer, or one that isn't JSON. The page's own sentence prints for
    // both, where the browser's would read "Failed to fetch".
  }

  if (!loaded || !payload) {
    throw new Error(payload?.error || "Unable to load station board.");
  }

  return payload;
}

async function fetchTransitSummary(signal: AbortSignal): Promise<TransitSummary> {
  const response = await fetch("/api/bay-area-transit/summary", {
    cache: "no-store",
    signal,
  });
  const payload = (await response.json()) as TransitSummary & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || "Unable to refresh transit summary.");
  }
  return payload;
}

const STATUS_LABEL: Record<TransitSectionStatus | "unreported" | "saved", string> = {
  fresh: "Live",
  saved: "Saved copy",
  "stale-fallback": "Last good copy",
  unavailable: "Unavailable",
  unreported: "Not reported",
};

/**
 * One feed's state, in words and a mark, so it never rests on colour alone. A
 * summary without section statuses gets "Not reported" rather than a "Live"
 * it has no evidence for, and a fresh section reads "Live" only while `live`,
 * since the page is served from a cached copy of the snapshot.
 */
function FeedBadge({
  label,
  status,
  live,
}: {
  label: string;
  status: TransitSectionStatus | undefined;
  live: boolean;
}) {
  const state = status === "fresh" && !live ? "saved" : status ?? "unreported";
  return (
    <span className="bt-badge" data-status={state}>
      <span className="bt-badge-mark" aria-hidden="true" />
      {label} <span className="bt-badge-state">{STATUS_LABEL[state]}</span>
    </span>
  );
}

// `initialState` is left unread on purpose, see the note on `routeState`.
export function BayAreaTransitClient({
  summary: initialSummary,
  initialStationBoard,
}: BayAreaTransitClientProps) {
  const searchParams = useSearchParams();
  const [summary, setSummary] = useState(initialSummary);
  // The URL alone is the state. The page keeps the props of the last render the
  // server sent, so after Back `initialState` still names the view just left,
  // and falling back to it wrote that view straight back into the URL.
  const routeState = normalizeTransitState(searchParams);

  const validStationIds = useMemo(
    () => new Set(summary.stations.map((station) => station.id)),
    [summary.stations]
  );
  const canonicalStationParam = validStationIds.has(routeState.station ?? "")
    ? routeState.station
    : null;
  const defaultStationId = summary.defaultStation;
  const selectedStationId = canonicalStationParam ?? defaultStationId;

  const desiredHref = buildTransitHref(
    {
      view: routeState.view,
      station: canonicalStationParam,
    },
    searchParams
  );

  const [stationBoards, setStationBoards] = useState<
    Record<string, TransitStationBoard>
  >(() =>
    selectedStationId && initialStationBoard
      ? { [selectedStationId]: initialStationBoard }
      : {}
  );
  // Each error keeps the tick it came on, so it stays up until that station's
  // next request has answered.
  const [stationBoardErrors, setStationBoardErrors] = useState<
    Record<string, { tick: number; message: string }>
  >({});
  // Each summary refresh bumps the tick. A board read on an older tick stays on
  // screen while its replacement loads, instead of blanking to "Loading".
  const [refreshTick, setRefreshTick] = useState(0);
  const [boardTicks, setBoardTicks] = useState<Record<string, number>>({});
  // How this browser's latest summary refresh went. Until one has answered, and
  // after one fails, the page is showing a copy it was handed earlier.
  const [summaryRead, setSummaryRead] = useState<"pending" | "live" | "failed">("pending");
  const live = summaryRead === "live";
  // Goes up when Try again sends the summary request over.
  const [summaryAttempt, setSummaryAttempt] = useState(0);

  const stationBoard = selectedStationId
    ? stationBoards[selectedStationId] ?? null
    : null;
  // A board this browser has read has a tick. A board without one is the saved
  // copy the page came with, and its replacement isn't asked for until the first
  // summary answers, so until then a failed summary is that board's failure too.
  const isBoardRead =
    selectedStationId !== null && boardTicks[selectedStationId] !== undefined;
  const stationBoardError = selectedStationId
    ? stationBoardErrors[selectedStationId]?.message ??
      (stationBoard && !isBoardRead && refreshTick === 0 && summaryRead === "failed"
        ? DEPARTURES_FAILED
        : null)
    : null;
  const isStationBoardLoading = Boolean(
    selectedStationId && !isBoardRead && !stationBoardError
  );

  const system = summary.system;
  const selectedStation =
    summary.stations.find((station) => station.id === selectedStationId) ?? null;
  const parsePreferences = useCallback(
    (raw: string) =>
      parseCommute(
        raw,
        summary.stations.map((station) => station.id),
      ),
    [summary.stations],
  );
  const {
    value: commute,
    update: updateCommute,
    status: commuteStatus,
  } = useBrowserRecord(COMMUTE_KEY, parsePreferences);
  const [commuteOpen, setCommuteOpen] = useState(false);
  const displayedBoard =
    stationBoard && commuteOpen
      ? {
          ...stationBoard,
          departures: commuteDepartures(
            stationBoard.departures,
            commute.direction,
          ),
        }
      : stationBoard;
  // A held section is the last good copy. An unavailable one is empty, because
  // the builder had no earlier copy to keep.
  const sectionsWith = (wanted: TransitSectionStatus) =>
    Object.entries(summary.sectionStatus ?? {})
      .filter(([, status]) => status === wanted)
      .map(([section]) => section);
  const heldSections = sectionsWith("stale-fallback");
  const unavailableSections = sectionsWith("unavailable");

  // BART scopes some advisories to one station; system-wide ones say "BART".
  const advisoryStations = useMemo(() => {
    const abbrs = new Set(summary.stations.map((station) => station.abbr));
    return new Set(
      summary.advisories
        .map((advisory) => advisory.station?.trim().toUpperCase() ?? "")
        .filter((abbr) => abbrs.has(abbr))
    );
  }, [summary.advisories, summary.stations]);

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    async function refreshSummary() {
      controller?.abort();
      // Held locally, since the next refresh replaces the shared one.
      const own = new AbortController();
      controller = own;
      try {
        const nextSummary = await fetchTransitSummary(own.signal);
        if (!active) return;
        setSummary(nextSummary);
        setRefreshTick((tick) => tick + 1);
        setSummaryRead("live");
      } catch {
        // Keep the last good summary and station board on transient failures. An
        // abort lands here too, and is not a failed read.
        if (active && !own.signal.aborted) setSummaryRead("failed");
      }
    }

    void refreshSummary();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshSummary();
    }, 60_000);

    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(interval);
    };
  }, [summaryAttempt]);

  const pushHref = useRouteSync(TRANSIT_ROUTE, desiredHref);

  useEffect(() => {
    if (!selectedStationId) {
      return;
    }

    if (
      stationBoards[selectedStationId] &&
      (boardTicks[selectedStationId] ?? 0) === refreshTick
    ) {
      return;
    }

    if (stationBoardErrors[selectedStationId]?.tick === refreshTick) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    fetchTransitStationBoard(selectedStationId, controller.signal)
      .then((board) => {
        if (cancelled) {
          return;
        }

        setStationBoards((current) => ({ ...current, [selectedStationId]: board }));
        setBoardTicks((current) => ({ ...current, [selectedStationId]: refreshTick }));
        setStationBoardErrors((current) => without(current, selectedStationId));
      })
      .catch((error: Error) => {
        if (cancelled) {
          return;
        }
        setStationBoardErrors((current) => ({
          ...current,
          [selectedStationId]: { tick: refreshTick, message: error.message },
        }));
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [stationBoardErrors, stationBoards, boardTicks, refreshTick, selectedStationId]);

  function navigate(nextState: TransitRouteState) {
    const href = buildTransitHref(nextState, searchParams);
    pushHref(href);
  }

  function handleViewChange(view: TransitView) {
    navigate({
      view,
      station: canonicalStationParam ?? DEFAULT_TRANSIT_STATE.station,
    });
  }

  function handleStationChange(stationId: string) {
    // The board sits beside the search and the map, so a pick keeps the view.
    navigate({ view: routeState.view, station: stationId });
  }

  function handleRetryStationBoard() {
    if (!selectedStationId) return;
    if (!stationBoardErrors[selectedStationId]) {
      setSummaryRead("pending");
      setSummaryAttempt((attempt) => attempt + 1);
      return;
    }
    // Without its tick the board counts as loading until the request answers.
    setBoardTicks((current) => without(current, selectedStationId));
    setStationBoardErrors((current) => without(current, selectedStationId));
  }

  // The alerts strip opens from the status strip. ?view=advisories is its open
  // state, and the default view (no param, or an old ?view=lines) is closed.
  const alertsOpen = routeState.view === "advisories";
  const alertCount = summary.advisories.length + summary.elevator.length;
  const title = (
    <div className="bt-title-text">
      <h1 className="bt-title">Bay Area Transit Pulse</h1>
      <p className="bt-standfirst">
        The BART map, the next trains at a station, and the service alerts on one screen.
      </p>
    </div>
  );

  if (!system) {
    return (
      <div className="bt-root">
        <div className="c97-shell c97-frame bt-page">
          <header className="bt-head">{title}</header>
          <p className="bt-muted">The transit snapshot is not available yet.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bt-root">
      <div className="c97-shell c97-frame bt-page">
        <header className="bt-head">
          {title}
          <div className="bt-status">
            <div className="bt-badges">
              <FeedBadge label="Departures" status={summary.sectionStatus?.departures} live={live} />
              <FeedBadge label="Advisories" status={summary.sectionStatus?.advisories} live={live} />
              <FeedBadge label="Elevators" status={summary.sectionStatus?.elevator} live={live} />
              <button
                type="button"
                className="bt-alerts-toggle"
                aria-expanded={alertsOpen}
                aria-controls="transit-alerts"
                data-has-alerts={alertCount > 0 || undefined}
                onClick={() => handleViewChange(alertsOpen ? DEFAULT_TRANSIT_STATE.view : "advisories")}
              >
                {`Alerts${alertCount > 0 ? ` · ${alertCount}` : ""}`}
                <ChevronDown className="bt-chevron h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="bt-stamp">
              {`${system.source} · feed ${system.feedTime || "time unavailable"} · refreshed ${formatGeneratedAt(system.generatedAt)}${system.seed ? " · seed data" : ""}${heldSections.length > 0 ? ` · ${heldSections.join(", ")} from the last good snapshot` : ""}${unavailableSections.length > 0 ? ` · ${unavailableSections.join(", ")} unavailable` : ""}`}
            </p>
            <p className="bt-stamp">
              {system.seed
                ? "This is a hand-authored seed shipped with the app. The first refresh from the BART public API replaces it with the full network and real-time departures."
                : "Lines and stations come from the checked-in snapshot, and departures, advisories, and elevator outages refresh from BART every minute while the page is open."}
            </p>
          </div>
        </header>

        {/* Always in the DOM so the toggle's aria-controls resolves; hidden while closed. */}
        <section id="transit-alerts" className="bt-alerts" aria-label="Service alerts" hidden={!alertsOpen}>
          <div role="status">
            {heldSections.length > 0 ? (
              <p className="bt-alert">
                BART did not return fresh {heldSections.join(", ")} data on this pass, so I kept
                the last good result instead of showing a false zero.
              </p>
            ) : null}
            {unavailableSections.length > 0 ? (
              <p className="bt-alert">
                BART did not answer the {unavailableSections.join(", ")} request on this pass, so
                no {unavailableSections.join(", ")} notices are shown.
              </p>
            ) : null}
          </div>

          {alertCount === 0 ? (
            // A held or missing feed cannot vouch for an all clear, so its sentence above stands alone.
            heldSections.length + unavailableSections.length === 0 ? (
              <p className="bt-alert">
                <ShieldCheck className="bt-alert-icon" data-tone="ok" aria-hidden="true" />
                No delays reported and all elevators in service at the last refresh.
              </p>
            ) : null
          ) : (
            <ul className="bt-alert-list">
              {summary.advisories.map((advisory) => (
                <li key={advisory.id} className="bt-alert">
                  <TriangleAlert className="bt-alert-icon" data-tone="warn" aria-hidden="true" />
                  <span>
                    <span className="bt-strong bt-block">
                      {advisory.type || "Advisory"}
                      {advisory.station ? ` · ${advisory.station}` : ""}
                    </span>
                    <span className="bt-muted bt-block">{advisory.description}</span>
                  </span>
                </li>
              ))}
              {summary.elevator.map((entry) => (
                <li key={entry.id} className="bt-alert">
                  <CircleAlert className="bt-alert-icon" aria-hidden="true" />
                  <span className="bt-muted">{entry.description}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <CommutePanel
          value={commute}
          update={updateCommute}
          selected={selectedStation}
          summary={summary}
          onSelect={handleStationChange}
          open={commuteOpen}
          onOpen={setCommuteOpen}
          memoryOnly={commuteStatus === "memory-only"}
        />
        <TransitSignature
          directionFilter={commuteOpen ? commute.direction : ""}
          departuresStatus={summary.sectionStatus?.departures}
          advisoryStations={advisoryStations}
          stations={summary.stations}
          lines={summary.lines}
          selectedStation={selectedStation}
          stationBoard={displayedBoard}
          isLoading={isStationBoardLoading}
          error={stationBoardError}
          onSelect={handleStationChange}
          onRetry={handleRetryStationBoard}
        />
      </div>
    </div>
  );
}
