"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { buildHref as buildRouteHref } from "@/lib/searchParams";
import { ExternalLink } from "lucide-react";
import { DATE_ONLY_TIME_ZONE } from "@/lib/date-formatters";
import { CrestAvatar } from "@/components/football/CrestAvatar";
import { TeamResultPill } from "@/components/football/TeamResultPill";
import { FixtureLedgerSection } from "@/components/football/FixtureLedger";
import { LeaderLedger, type LeaderLedgerEntry } from "@/components/football/LeaderLedger";
import { SegmentedTabs } from "@/components/football/SegmentedTabs";
import { groupFixtures } from "@/components/football/fixtureGroups";
import { useKeepPressedInView } from "@/components/football/useKeepPressedInView";
import { DetailDrawer } from "@/components/football/DetailDrawer";
import { DetailStatus } from "@/components/football/DetailStatus";
import type {
  MlbHittingLeaders,
  MlbLeader,
  MlbPitchingLeaders,
  MlbRouteState,
  MlbStandingsRow,
  MlbSummarySnapshot,
  MlbTeamSnapshot,
  MlbView,
} from "@/types/mlb";
import {
  buildTeamAliasMap,
  canonicalizeTeamId,
  filterStandings,
  getDefaultTeam,
  MLB_ROUTE,
  normalizeState,
  resolveDefaultState,
} from "./mlb-state.core";
import { divisionBoard, wildCardBoard } from "./scoreboard";
import { MlbScoreboard } from "./MlbScoreboard";
import "@/components/football/sports-board.css";
import "./mlb.css";
import { PersonalTeams } from "@/components/football/PersonalTeams";
import { useRouteSync } from "@/hooks/useRouteSync";
import { useCachedSnapshot } from "@/hooks/useCachedSnapshot";
import { formatFixed, formatRank } from "@/components/football/fixtureFormat";

interface MlbClientProps {
  initialState: MlbRouteState;
  summary: MlbSummarySnapshot;
  initialTeamSnapshot: MlbTeamSnapshot | null;
}

type DetailTab = "games" | "leaders";

const viewOptions: Array<{ id: MlbView; label: string }> = [
  { id: "all", label: "All divisions" },
  { id: "al", label: "American League" },
  { id: "nl", label: "National League" },
  { id: "wildcard", label: "Wild card" },
];

// Keyed by the API's gameType, which the snapshot carries as `stage`.
const postseasonRoundLabels: Record<string, string> = {
  F: "Wild Card Series",
  D: "Division Series",
  L: "League Championship Series",
  W: "World Series",
};

// The rest of the API's gameType codes, so a spring training or All-Star
// game never groups under the regular season.
const otherGameLabels: Record<string, string> = {
  R: "Regular season",
  S: "Spring training",
  E: "Exhibition",
  A: "All-Star Game",
};

/** Joins the summary's clauses as "a, b, and c", and reads right with one or two. */
const SUMMARY_CLAUSES = new Intl.ListFormat("en-US", { type: "conjunction" });

function formatGamesBack(games: number) {
  if (!Number.isFinite(games) || games <= 0) return "—";
  return `${games.toFixed(1)} GB`;
}

function formatRecord(row: MlbStandingsRow) {
  return `${row.wins}-${row.losses}`;
}

/** The box score's precision: an average without its leading zero, an ERA to two places, a count whole. */
function formatLeaderTotal(total: number, statLabel: string): string | number {
  if (statLabel === "AVG") return formatFixed(total, 3).replace(/^0\./, ".");
  if (statLabel === "ERA") return formatFixed(total, 2);
  return Math.round(total);
}

/** The top five places, so players tied for fifth all print. */
function leadersToEntries(leaders: MlbLeader[], statLabel: string): LeaderLedgerEntry[] {
  return leaders.filter((leader) => leader.rank <= 5).map((leader) => ({
    rank: leader.rank,
    name: leader.name,
    clubCode: leader.teamCode,
    value: formatLeaderTotal(leader.total, statLabel),
  }));
}

export function MlbClient({ initialState, summary, initialTeamSnapshot }: MlbClientProps) {
  const searchParams = useSearchParams();

  const standings = summary.standings;
  // Route-state helpers operate on the lean `summary` data the server already
  // sent, so the full mlbSnapshot never enters the client bundle.
  const aliasMap = useMemo(() => buildTeamAliasMap(summary.teams), [summary.teams]);
  const defaultState = useMemo(
    () => resolveDefaultState(standings, summary.teams),
    [standings, summary.teams]
  );
  const teamLookup = useMemo(
    () => new Map(summary.teams.map((team) => [team.id, team])),
    [summary.teams]
  );
  const standingsById = useMemo(
    () => new Map(standings.map((row) => [row.id, row])),
    [standings]
  );
  const logoByTeamId = useMemo(
    () => new Map(summary.teams.map((team) => [team.id, team.logo])),
    [summary.teams]
  );

  const offenseRankByTeam = useMemo(
    () =>
      new Map(
        [...standings]
          .sort(
            (a, b) =>
              b.runsScored - a.runsScored ||
              a.divisionRank - b.divisionRank
          )
          .map((row, idx) => [row.id, idx + 1] as const)
      ),
    [standings]
  );
  const defenseRankByTeam = useMemo(
    () =>
      new Map(
        [...standings]
          .sort(
            (a, b) =>
              a.runsAllowed - b.runsAllowed ||
              a.divisionRank - b.divisionRank
          )
          .map((row, idx) => [row.id, idx + 1] as const)
      ),
    [standings]
  );

  const snapshotDateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        // summary.updatedAt is a YYYY-MM-DD date-only value (parses to UTC midnight).
        timeZone: DATE_ONLY_TIME_ZONE,
      }).format(new Date(summary.updatedAt)),
    [summary.updatedAt]
  );

  // The URL alone says which view and team are showing, and a bare one is the
  // default state. `initialState` belongs to whichever URL the server rendered
  // last, and after Back that is the page being left.
  const linkedState = normalizeState(searchParams, defaultState, aliasMap);
  // A link that names a team outside its view (an NL club on the AL view)
  // opens that team in the full league, the way a game card's pick does.
  // Until 2026-10-09 the team was dropped and the URL rewritten without it.
  // Only a link that names a team moves the view; a bare ?view= fills in the
  // view's own first team instead of the default one, which may sit outside it.
  const routeState: MlbRouteState =
    searchParams.get("team") !== null &&
    standingsById.has(linkedState.team) &&
    !filterStandings(standings, linkedState.view).some((row) => row.id === linkedState.team)
      ? { ...linkedState, view: defaultState.view }
      : linkedState;
  const visibleStandings = filterStandings(standings, routeState.view);
  const selectedTeamId = visibleStandings.some((row) => row.id === routeState.team)
    ? routeState.team
    : getDefaultTeam(standings, routeState.view, defaultState.team);
  const selectedRow = standingsById.get(selectedTeamId) ?? standings[0];
  const selectedTeam = teamLookup.get(selectedRow?.id ?? "") ?? null;

  const {
    snapshot: teamSnapshot,
    isLoading: isTeamSnapshotLoading,
    error: teamSnapshotError,
    retry: retryTeamSnapshot,
  } = useCachedSnapshot<MlbTeamSnapshot>(
    "/api/mlb/teams",
    selectedRow?.id ?? null,
    // Keyed by the team the server loaded, which a bare ?view= link leaves
    // on the default team while the view selects its own first team.
    { id: initialState.team, snapshot: initialTeamSnapshot },
    "Unable to load team snapshot."
  );
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>("games");
  // A team in the URL is the open drawer, and a view writes no team of its
  // own, so opening any team, the view's first included, is one history entry
  // that Back closes. Until 2026-12-10 the drawer was its own state, because
  // every view wrote its first team into ?team=.
  const openTeamId = canonicalizeTeamId(searchParams.get("team"), aliasMap);
  const isDrawerOpen = openTeamId !== null && openTeamId === selectedTeamId;
  const switchRef = useRef<HTMLDivElement>(null);
  useKeepPressedInView(switchRef, routeState.view);

  const hrefFor = (view: MlbView, team: string | null) =>
    buildRouteHref(MLB_ROUTE, { view, team }, { view: defaultState.view }, searchParams);
  const desiredHref = hrefFor(routeState.view, isDrawerOpen ? selectedTeamId : null);

  const pushHref = useRouteSync(MLB_ROUTE, desiredHref);
  const router = useRouter();

  // A drawer this page pushed closes by going back, so no second copy of the
  // board is left in the history, and one a link opened closes in place.
  // ponytail: the ref does not survive a reload, so a pushed drawer closed after one is replaced instead.
  const pushedDrawerRef = useRef(false);
  // history.back() lands later, and a second close before it would leave the page.
  const closingRef = useRef(false);
  useEffect(() => {
    const landed = () => {
      closingRef.current = false;
    };
    window.addEventListener("popstate", landed);
    return () => window.removeEventListener("popstate", landed);
  }, []);

  function closeDrawer() {
    if (closingRef.current) return;
    if (pushedDrawerRef.current) {
      closingRef.current = true;
      window.history.back();
    } else {
      startTransition(() => router.replace(hrefFor(routeState.view, null), { scroll: false }));
    }
  }

  function handleViewChange(view: MlbView) {
    pushHref(hrefFor(view, null));
  }

  // A bracket placeholder such as "NL Champion" is no club, so the games
  // ledger prints it as plain text and it opens nothing.
  const isClub = (teamId: string) => standingsById.has(canonicalizeTeamId(teamId, aliasMap) ?? "");

  function handleTeamChange(teamId: string) {
    const team = canonicalizeTeamId(teamId, aliasMap);
    if (!team || !standingsById.has(team)) return;
    // A game card can name a team the current view leaves out, so that team
    // opens in the full league, where it can be selected.
    const view = visibleStandings.some((row) => row.id === team)
      ? routeState.view
      : defaultState.view;
    pushedDrawerRef.current = true;
    // The team a view starts on may have failed before its drawer opens, so opening it asks again.
    if (team === selectedTeamId && teamSnapshotError) retryTeamSnapshot();
    pushHref(hrefFor(view, team));
  }

  const leagueLeader = useMemo(
    () => [...standings].sort((a, b) => b.pct - a.pct || b.wins - a.wins)[0] ?? null,
    [standings]
  );
  const hottest = useMemo(() => {
    const pool = [...standings].filter((row) => /^W\d+/i.test(row.streak));
    pool.sort((a, b) => (Number.parseInt(b.streak.slice(1), 10) || 0) - (Number.parseInt(a.streak.slice(1), 10) || 0));
    return pool[0] ?? null;
  }, [standings]);
  // Tightest division: smallest games-back among 2nd-place teams
  const tightestDivision = useMemo(() => {
    const seconds = standings.filter(
      (row) => row.divisionRank === 2 && Number.isFinite(row.gamesBack) && row.gamesBack >= 0
    );
    return seconds.toSorted((a, b) => a.gamesBack - b.gamesBack)[0] ?? null;
  }, [standings]);

  const hasStandings = standings.length > 0 && standings.some((row) => row.wins + row.losses > 0);
  // Postseason games on the slate mean the regular season table is final, so
  // the board reads as a finish and not a race still being chased.
  const isPostseason = [...summary.recentGames, ...summary.upcomingGames].some((game) =>
    Object.hasOwn(postseasonRoundLabels, game.stage ?? "")
  );
  // In season the snapshot always holds ten days of games either side of its
  // build, so a played table with an empty slate is a season that is over.
  const isOffSeason = hasStandings && summary.recentGames.length === 0 && summary.upcomingGames.length === 0;
  const isFinal = isPostseason || isOffSeason;

  const divisions = useMemo(() => divisionBoard(standings), [standings]);
  const wildCards = useMemo(() => wildCardBoard(standings), [standings]);
  const boards =
    routeState.view === "wildcard"
      ? wildCards
      : routeState.view === "all"
        ? divisions
        : divisions.filter((board) => board.name.startsWith(routeState.view === "al" ? "AL" : "NL"));

  const streakGames = hottest ? Number.parseInt(hottest.streak.slice(1), 10) : 0;
  // The three readouts the old hero printed, folded into the board's header
  // line. The streak is the regular season's, so in the postseason and the
  // off-season every clause reads as a finish.
  const summaryParts = [
    leagueLeader
      ? `the ${leagueLeader.shortName} ${isFinal ? "finished with" : "have"} the best record at ${formatRecord(leagueLeader)}`
      : null,
    tightestDivision
      ? `the ${tightestDivision.division} ${isFinal ? "finished closest" : "is the closest race"} with the ${tightestDivision.shortName} ${tightestDivision.gamesBack.toFixed(1)} games back`
      : null,
    hottest
      ? `the ${hottest.shortName} ${isFinal ? "ended the regular season on" : "are on"} the longest win streak at ${streakGames} game${streakGames === 1 ? "" : "s"}`
      : null,
  ].filter((part): part is string => part !== null);
  const boardSummary =
    summaryParts.length > 0
      ? `${SUMMARY_CLAUSES.format(summaryParts)}.`.replace(/^./, (c) => c.toUpperCase())
      : null;

  const updatedLabel =
    summary.updatedAt && summary.updatedAt > "1970-01-02" ? ` · updated ${snapshotDateLabel}` : "";
  const roundLabel = (game: { stage: string | null }) =>
    postseasonRoundLabels[game.stage ?? ""] ?? otherGameLabels[game.stage ?? ""] ?? "Other games";
  const teamRecent = (teamSnapshot?.recentGames ?? []).slice(0, 3);
  const teamUpcoming = (teamSnapshot?.upcomingGames ?? []).slice(0, 3);

  return (
    <div className="sb-root mlb-root">
      <div className="c97-shell c97-frame sb-column">
        <div className="sb-titlebar">
          <h1 className="sb-title">MLB Pulse</h1>
          <p className="sb-standfirst">
            I lay the division and wild card races out the way the out-of-town scoreboard at the ballpark shows
            them, team by team, so the games back and each club&apos;s last ten are easy to scan.
          </p>
          <p className="sb-status">
            <span className="sb-state" data-state={isOffSeason ? "off" : isPostseason ? "post" : "live"}>
              {isOffSeason ? "Off-season" : isPostseason ? "Postseason" : "Regular season"}
            </span>
            <span>
              {summary.sourceLabel} · Season {summary.season}
              {updatedLabel}
            </span>
          </p>
        </div>

        <PersonalTeams league="mlb" season={summary.season} sourceAt={summary.generatedAt} teams={standings.map((team) => ({ id: team.id, name: team.name, conference: `${team.league}-${team.division}`, rank: team.divisionRank, wins: team.wins, losses: team.losses, ties: 0 }))} onOpen={handleTeamChange} />

        <section id="mlb-standings" className="sb-board" aria-label="MLB standings">
          <div className="sb-toolbar">
            <h2 className="sb-h2">{isFinal ? "Final standings" : "Standings"}</h2>
            <div ref={switchRef} className="sb-switch" role="group" aria-label="Standings view">
              {viewOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={option.id === routeState.view}
                  onClick={() => handleViewChange(option.id)}
                >
                  {option.label} <span className="sb-switch-count">{filterStandings(standings, option.id).length}</span>
                </button>
              ))}
            </div>
          </div>

          {boardSummary && hasStandings ? <p className="sb-summary">{boardSummary}</p> : null}
          {!hasStandings ? (
            <p className="sb-muted">
              The clubs are listed below by division. Win and loss data will appear once the next snapshot is
              published.
            </p>
          ) : null}

          {/* A row reads as pressed only while its drawer is open, since nothing else on the page shows a selected team. */}
          <MlbScoreboard boards={boards} selectedId={isDrawerOpen ? selectedTeamId : null} onSelect={handleTeamChange} />

          <ul className="sb-legend">
            {routeState.view === "wildcard" ? (
              <>
                <li>
                  <abbr className="mlb-mark" data-mark="In">In</abbr> holds one of three wild card slots, above the
                  dashed line
                </li>
                <li>A plus is a slot holder&apos;s lead over the last wild card slot</li>
              </>
            ) : (
              <>
                <li>
                  <abbr className="mlb-mark" data-mark="Leads">Leads</abbr> the division
                </li>
                <li>
                  <abbr className="mlb-mark" data-mark="WC">WC</abbr> holds one of three wild card slots
                </li>
              </>
            )}
            <li>Lit squares are wins in the last ten</li>
          </ul>
        </section>

        <section className="sb-detail" aria-labelledby="mlb-detail-heading">
          <div className="sb-toolbar">
            <h2 id="mlb-detail-heading" className="sb-h2">
              Games and leaders
            </h2>
            <SegmentedTabs
              tabs={[
                { id: "games", label: "Games" },
                { id: "leaders", label: "League leaders" },
              ]}
              activeId={activeDetailTab}
              onChange={(id) => setActiveDetailTab(id as DetailTab)}
              ariaLabel="Team and league details"
              idPrefix="mlb-detail-tab"
              panelId="mlb-detail-panel"
              className="sb-switch"
            />
          </div>

          <div id="mlb-detail-panel" role="tabpanel" aria-labelledby={`mlb-detail-tab-${activeDetailTab}`}>
            {activeDetailTab === "games" ? (
              isOffSeason ? (
                <p className="sb-muted">
                  The {summary.season} season is over, so no games are on the schedule. Games show up here again
                  once spring training starts.
                </p>
              ) : summary.recentGames.length === 0 && summary.upcomingGames.length === 0 ? (
                <p className="sb-muted">
                  No games are on the schedule right now. Recent results and upcoming games will appear here once
                  the next snapshot is published.
                </p>
              ) : (
                <div className="sb-pair">
                  <div>
                    <h3 className="sb-h3">Latest results</h3>
                    <FixtureLedgerSection
                      groups={groupFixtures(summary.recentGames, roundLabel)}
                      onOpenTeam={handleTeamChange}
                      canOpenTeam={isClub}
                      emptyLabel="No results are in this snapshot."
                    />
                  </div>
                  <div>
                    <h3 className="sb-h3">Upcoming games</h3>
                    <FixtureLedgerSection
                      groups={groupFixtures(summary.upcomingGames, roundLabel)}
                      onOpenTeam={handleTeamChange}
                      canOpenTeam={isClub}
                      emptyLabel="No upcoming games are in this snapshot."
                    />
                  </div>
                </div>
              )
            ) : (
              <LeagueLeaders
                hitting={summary.hittingLeaders}
                pitching={summary.pitchingLeaders}
              />
            )}
          </div>
        </section>

        <p className="sb-source">
          Standings, the schedule, and the league leaders come from the {summary.sourceLabel} endpoints, checked in
          as a snapshot that refreshes on a schedule
          {isOffSeason
            ? `. The ${summary.season} season is over, so these are its final standings.`
            : ", so tonight's games show up after the next refresh."}
        </p>
      </div>

      {selectedRow ? (
        <DetailDrawer
          open={isDrawerOpen}
          title={selectedRow.name}
          lead={<CrestAvatar crest={logoByTeamId.get(selectedRow.id) ?? null} name={selectedRow.name} size="md" />}
          onClose={closeDrawer}
          resetKey={selectedRow.id}
          testId="mlb-selected-team"
        >
          <p className="dd-tags">
            <span>{selectedRow.division || `${selectedRow.league} club`}</span>
            {selectedRow.divisionRank > 0 ? <span>{ordinal(selectedRow.divisionRank)} in the division</span> : null}
            <span>{formatRecord(selectedRow)}</span>
            {selectedRow.streak ? <span>{selectedRow.streak}</span> : null}
          </p>

          <dl className="dd-stats dd-section">
            {(
              [
                ["W%", formatFixed(selectedRow.pct, 3)],
                ["GB", formatGamesBack(selectedRow.gamesBack)],
                ["Runs scored", `${selectedRow.runsScored}`],
                ["Runs allowed", `${selectedRow.runsAllowed}`],
                ["Run diff", formatRunDiff(selectedRow.runDifferential)],
                ["L10", selectedRow.last10],
                ["Offense", formatRank(offenseRankByTeam.get(selectedRow.id))],
                ["Defense", formatRank(defenseRankByTeam.get(selectedRow.id))],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          {(teamSnapshot?.form?.sequence?.length ?? 0) > 0 ? (
            <div className="dd-section">
              <p className="dd-label">Last 5</p>
              <div className="dd-form">
                <span className="sr-only">Oldest first, latest last:</span>
                {(teamSnapshot?.form.sequence ?? []).slice(0, 5).toReversed().map((result, idx) => (
                  <TeamResultPill key={idx} result={result} />
                ))}
              </div>
            </div>
          ) : null}

          {selectedTeam?.venue ? <p className="dd-note">Home park is {selectedTeam.venue}.</p> : null}

          {teamRecent.length > 0 || teamUpcoming.length > 0 ? (
            <div className="dd-section sb-games">
              <FixtureLedgerSection
                groups={[
                  ...(teamRecent.length > 0 ? [{ key: "recent", label: "Recent results", fixtures: teamRecent }] : []),
                  ...(teamUpcoming.length > 0 ? [{ key: "upcoming", label: "Upcoming games", fixtures: teamUpcoming }] : []),
                ]}
              />
            </div>
          ) : null}

          <DetailStatus
            className="dd-note"
            isLoading={isTeamSnapshotLoading}
            loadingText="Loading team snapshot…"
            error={teamSnapshot ? null : teamSnapshotError}
            onRetry={retryTeamSnapshot}
          />
        </DetailDrawer>
      ) : null}
    </div>
  );
}

function LeagueLeaders({
  hitting,
  pitching,
}: {
  hitting: MlbHittingLeaders;
  pitching: MlbPitchingLeaders;
}) {
  const groups: Array<{ title: string; statLabel: string; leaders: MlbLeader[] }> = [
    { title: "Home runs", statLabel: "HR", leaders: hitting.homeRuns },
    { title: "RBIs", statLabel: "RBI", leaders: hitting.runsBattedIn },
    { title: "Batting average", statLabel: "AVG", leaders: hitting.battingAverage },
    { title: "ERA", statLabel: "ERA", leaders: pitching.earnedRunAverage },
    { title: "Wins", statLabel: "W", leaders: pitching.wins },
    { title: "Strikeouts", statLabel: "K", leaders: pitching.strikeouts },
  ];
  const populated = groups.filter((group) => group.leaders.length > 0);
  const source = (
    <a href="https://www.mlb.com/stats" target="_blank" rel="noreferrer" className="sb-link">
      Official
      <span className="sr-only"> MLB league leaders (opens in a new tab)</span>
      <span aria-hidden="true"> leaders</span>
      <ExternalLink className="sb-link-icon" aria-hidden="true" />
    </a>
  );

  if (populated.length === 0) {
    return (
      <div className="sb-detail-leaders">
        <p className="sb-muted">League leaders will appear here once the next snapshot is published.</p>
        {source}
      </div>
    );
  }

  return (
    <div className="sb-detail-leaders">
      <div className="sb-trio">
        {populated.map((group) => (
          <LeaderLedger
            key={group.title}
            title={group.title}
            unit={group.statLabel}
            entries={leadersToEntries(group.leaders, group.statLabel)}
          />
        ))}
      </div>
      {source}
    </div>
  );
}

function formatRunDiff(diff: number): string {
  if (!Number.isFinite(diff) || diff === 0) return "0";
  return diff > 0 ? `+${diff}` : `${diff}`;
}

const ORDINAL_RULES = new Intl.PluralRules("en-US", { type: "ordinal" });
const ORDINAL_SUFFIX: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };

/** 2 → "2nd", so a standing reads as a place rather than a bare count. */
function ordinal(n: number): string {
  return `${n}${ORDINAL_SUFFIX[ORDINAL_RULES.select(n)] ?? "th"}`;
}
