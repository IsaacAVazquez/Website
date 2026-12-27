/**
 * @jest-environment node
 */
import { buildNflSnapshot, etToUtcIso, parseCsv } from "../nflData";
import {
  NFLVERSE_GAMES_CSV,
  NFLVERSE_STANDINGS_CSV,
  NFLVERSE_TEAMS_CSV,
} from "./fixtures/nflverse.fixture";

const STANDINGS_URL =
  "https://github.com/nflverse/nfldata/raw/master/data/standings.csv";
const GAMES_URL =
  "https://github.com/nflverse/nfldata/raw/master/data/games.csv";
const TEAMS_LOGOS_URL =
  "https://raw.githubusercontent.com/nflverse/nflverse-pbp/master/teams_colors_logos.csv";

const SEASON = "2025";

function csvResponse(text: string, status = 200): Response {
  return new Response(text, {
    status,
    headers: { "content-type": "text/csv" },
  });
}

/**
 * A compact, valid teams_colors_logos.csv covering both conferences. We only
 * need enough teams so standings + fixtures have metadata to join against.
 */
function teamsCsv(): string {
  const header =
    "team_abbr,team_name,team_nick,team_conf,team_division,team_color,team_color2,team_logo_espn,team_logo_wikipedia,team_wordmark";
  const rows = [
    "KC,Kansas City Chiefs,Chiefs,AFC,AFC West,#E31837,#FFB81C,https://logo/kc.png,,https://wm/kc.png",
    "BUF,Buffalo Bills,Bills,AFC,AFC East,#00338D,#C60C30,https://logo/buf.png,,https://wm/buf.png",
    "PHI,Philadelphia Eagles,Eagles,NFC,NFC East,#004C54,#A5ACAF,https://logo/phi.png,,https://wm/phi.png",
    "DAL,Dallas Cowboys,Cowboys,NFC,NFC East,#003594,#869397,https://logo/dal.png,,https://wm/dal.png",
  ];
  return [header, ...rows].join("\n");
}

function standingsCsv(): string {
  const header =
    "season,team,conf,division,div_rank,wins,losses,ties,pct,scored,allowed,net,seed,playoff";
  const rows = [
    // current season
    `${SEASON},KC,AFC,AFC West,1,14,3,0,0.824,480,350,130,1,SB`,
    `${SEASON},BUF,AFC,AFC East,1,13,4,0,0.765,460,360,100,2,DIV`,
    `${SEASON},PHI,NFC,NFC East,1,15,2,0,0.882,500,330,170,1,SB`,
    `${SEASON},DAL,NFC,NFC East,2,9,8,0,0.529,400,390,10,,`,
    // a prior season with fewer total games so selectLatestSeason picks SEASON
    `2024,KC,AFC,AFC West,1,1,0,0,1.000,30,10,20,1,`,
  ];
  return [header, ...rows].join("\n");
}

function gamesCsv(): string {
  const header =
    "season,week,game_type,home_team,away_team,home_score,away_score,gameday,gametime,game_id";
  const rows = [
    // finished regular-season games
    `${SEASON},1,REG,KC,BUF,27,24,2025-09-07,20:20,${SEASON}_01_BUF_KC`,
    `${SEASON},2,REG,PHI,DAL,31,17,2025-09-14,13:00,${SEASON}_02_DAL_PHI`,
    `${SEASON},3,REG,BUF,PHI,21,21,2025-09-21,13:00,${SEASON}_03_PHI_BUF`,
    // upcoming (no scores)
    `${SEASON},18,REG,DAL,KC,,,2026-01-04,13:00,${SEASON}_18_KC_DAL`,
    // a different season - should be ignored
    `2024,1,REG,KC,BUF,10,7,2024-09-08,13:00,2024_01_BUF_KC`,
  ];
  return [header, ...rows].join("\n");
}

function playerStatsCsv(): string {
  const header =
    "player_display_name,player_name,recent_team,position,games,passing_yards,rushing_yards,receiving_yards,def_sacks";
  const rows = [
    "Patrick Mahomes,P.Mahomes,KC,QB,17,4800,250,0,0",
    "Josh Allen,J.Allen,BUF,QB,17,4200,520,0,0",
    "Saquon Barkley,S.Barkley,PHI,RB,16,80,1900,300,0",
    "CeeDee Lamb,C.Lamb,DAL,WR,17,0,40,1400,0",
    "Micah Parsons,M.Parsons,DAL,LB,16,0,0,0,14",
  ];
  return [header, ...rows].join("\n");
}

function mockFetch(
  overrides: Partial<{
    standings: string;
    games: string;
    teams: string;
    stats: string;
    statsStatus: number;
  }> = {}
) {
  return jest
    .spyOn(global, "fetch")
    .mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === TEAMS_LOGOS_URL) {
        return Promise.resolve(csvResponse(overrides.teams ?? teamsCsv()));
      }
      if (url === STANDINGS_URL) {
        return Promise.resolve(
          csvResponse(overrides.standings ?? standingsCsv())
        );
      }
      if (url === GAMES_URL) {
        return Promise.resolve(csvResponse(overrides.games ?? gamesCsv()));
      }
      if (url.includes("stats_player_reg_")) {
        return Promise.resolve(
          csvResponse(overrides.stats ?? playerStatsCsv(), overrides.statsStatus)
        );
      }
      return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
    });
}

describe("NFLverse CSV rows", () => {
  it.each(["", "\r\n\r\n", "team,player\n"])("returns no records for %p", (input) => {
    expect(parseCsv(input)).toEqual([]);
  });

  it("preserves embedded commas and escaped quotes across CRLF and short rows", () => {
    const input = [
      "team,player,stat",
      ' KC ,"Taylor, ""T.J.""", 0 ',
      "",
      'BUF,"Smith, Jr."',
      "PHI,,12.5,extra",
    ].join("\r\n");
    expect(parseCsv(input)).toEqual([
      { team: "KC", player: 'Taylor, "T.J."', stat: "0" },
      { team: "BUF", player: "Smith, Jr.", stat: "" },
      { team: "PHI", player: "", stat: "12.5" },
    ]);
  });
});

describe("etToUtcIso", () => {
  it.each([
    ["2026-03-07", "13:00", "2026-03-07T18:00:00Z"],
    ["2026-03-08", "13:00", "2026-03-08T17:00:00Z"],
    ["2026-11-01", " 9:30 ", "2026-11-01T14:30:00Z"],
    ["2026-12-31", "20:15", "2027-01-01T01:15:00Z"],
  ])("handles offset changes and rollover for %s at %s Eastern", (date, time, expected) => {
    expect(etToUtcIso(date, time)).toBe(expected);
  });

  // NFLverse `games.csv` records `gameday`/`gametime` as US/Eastern wall-clock
  // time, not UTC. America/New_York is UTC-5 in winter (EST) and UTC-4 during
  // daylight saving (EDT), so the correct UTC offset depends on the date.

  it("converts an EST (winter) kickoff from US/Eastern wall-clock to UTC", () => {
    // 8:20pm ET Sunday Night Football on 2026-01-04. EST is UTC-5, so the true
    // UTC instant rolls into the next calendar day at 01:20 UTC.
    expect(etToUtcIso("2026-01-04", "20:20")).toBe("2026-01-05T01:20:00Z");
  });

  it("converts an EDT (summer) kickoff using the UTC-4 daylight offset", () => {
    // 8:20pm ET on 2026-09-13. EDT is UTC-4, so the true UTC instant is the
    // next calendar day at 00:20 UTC.
    expect(etToUtcIso("2026-09-13", "20:20")).toBe("2026-09-14T00:20:00Z");
  });

  it("converts an early-afternoon EST kickoff (1:00pm ET -> 18:00 UTC)", () => {
    expect(etToUtcIso("2026-01-04", "13:00")).toBe("2026-01-04T18:00:00Z");
  });
});

describe("buildNflSnapshot", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("builds standings, divisions, fixtures, and stat leaders (happy path)", async () => {
    mockFetch();

    const snapshot = await buildNflSnapshot({ skipTeamSnapshots: true });

    // The latest season with games played supplies the standings.
    expect(snapshot.season).toBe(SEASON);
    expect(snapshot.sourceLabel).toBe("NFLverse");

    // Standings populated for all four teams.
    expect(snapshot.teams).toHaveLength(4);
    const kc = snapshot.teams.find((t) => t.abbr === "KC");
    expect(kc).toBeDefined();
    expect(kc?.name).toBe("Kansas City Chiefs");
    expect(kc?.conference).toBe("AFC");
    expect(kc?.division).toBe("AFC West");
    expect(kc?.wins).toBe(14);
    expect(kc?.losses).toBe(3);
    expect(kc?.seed).toBe(1);
    expect(kc?.playoffResult).toBe("SB");

    // A team with a blank seed yields null, not 0.
    const dal = snapshot.teams.find((t) => t.abbr === "DAL");
    expect(dal?.seed).toBeNull();

    // Both conferences are represented (division coverage).
    const conferences = new Set(snapshot.teams.map((t) => t.conference));
    expect(conferences).toEqual(new Set(["AFC", "NFC"]));

    // Conference rank is assigned by seed within each conference.
    expect(kc?.conferenceRank).toBe(1);

    // Team options sorted by name.
    expect(snapshot.teamOptions.map((o) => o.name)).toEqual([
      "Buffalo Bills",
      "Dallas Cowboys",
      "Kansas City Chiefs",
      "Philadelphia Eagles",
    ]);

    // Fixtures: three finished regular-season games + one upcoming.
    expect(snapshot.recentFixtures.length).toBe(3);
    expect(snapshot.upcomingFixtures.length).toBe(1);

    // Weeks 1 to 3 are complete and week 18 is not.
    expect(snapshot.week).toBe(3);

    // A tie game records a TIE winner.
    const tie = snapshot.recentFixtures.find(
      (f) => f.homeTeam.abbr === "BUF" && f.awayTeam.abbr === "PHI"
    );
    expect(tie?.score.winner).toBe("TIE");

    // A finished game derives the correct winner.
    const kcGame = snapshot.recentFixtures.find(
      (f) => f.homeTeam.abbr === "KC" && f.awayTeam.abbr === "BUF"
    );
    expect(kcGame?.status).toBe("FINISHED");
    expect(kcGame?.score.winner).toBe("HOME_TEAM");

    // Upcoming game has null scores and SCHEDULED status.
    const upcoming = snapshot.upcomingFixtures[0];
    expect(upcoming.status).toBe("SCHEDULED");
    expect(upcoming.score.home).toBeNull();
    expect(upcoming.score.away).toBeNull();

    // Leaders are normalized and ranked.
    expect(snapshot.leaders.passing[0].name).toBe("Patrick Mahomes");
    expect(snapshot.leaders.passing[0].rank).toBe(1);
    expect(snapshot.leaders.passing[0].teamCode).toBe("KC");
    expect(snapshot.leaders.passing[0].total).toBe(4800);
    // Passing leaders are QB-only; the WR/RB/LB do not appear.
    expect(snapshot.leaders.passing.map((l) => l.position)).toEqual([
      "QB",
      "QB",
    ]);

    expect(snapshot.leaders.rushing[0].name).toBe("Saquon Barkley");
    expect(snapshot.leaders.receiving[0].name).toBe("CeeDee Lamb");
    expect(snapshot.leaders.sacks[0].name).toBe("Micah Parsons");
    expect(snapshot.leaders.sacks[0].total).toBe(14);

    // skipTeamSnapshots was honored.
    expect(snapshot.teamSnapshots).toEqual({});
  });

  it("drops a team colour that is not a six-digit hex", async () => {
    mockFetch({
      teams: teamsCsv().replace("#E31837,#FFB81C", "#fff;position:fixed;inset:0,url(//x)"),
    });

    const snapshot = await buildNflSnapshot({
      skipPlayerLeaders: true,
      skipTeamSnapshots: true,
    });

    const byId = new Map(snapshot.teamOptions.map((team) => [team.id, team]));
    expect(byId.get("kc")).toMatchObject({ primaryColor: null, secondaryColor: null });
    expect(byId.get("buf")).toMatchObject({ primaryColor: "#00338D", secondaryColor: "#C60C30" });
  });

  it("can skip player leaders without touching the stats endpoint", async () => {
    const spy = mockFetch();

    const snapshot = await buildNflSnapshot({
      skipTeamSnapshots: true,
      skipPlayerLeaders: true,
    });

    expect(snapshot.leaders).toEqual({
      passing: [],
      rushing: [],
      receiving: [],
      sacks: [],
    });

    // The stats endpoint must not be requested.
    const fetchedStats = spy.mock.calls.some((call) => {
      const url =
        typeof call[0] === "string" ? call[0] : (call[0] as URL).toString();
      return url.includes("stats_player_reg_");
    });
    expect(fetchedStats).toBe(false);
  });

  it("degrades gracefully when player stats are empty", async () => {
    mockFetch({
      stats: "player_display_name,recent_team,position,games,passing_yards",
    });

    const snapshot = await buildNflSnapshot({ skipTeamSnapshots: true });

    expect(snapshot.leaders.passing).toEqual([]);
    expect(snapshot.leaders.rushing).toEqual([]);
    expect(snapshot.leaders.receiving).toEqual([]);
    expect(snapshot.leaders.sacks).toEqual([]);
    // Standings still build fine.
    expect(snapshot.teams.length).toBeGreaterThan(0);
  });

  it("retries a missing stats file and then builds without leaders", async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const spy = mockFetch({ statsStatus: 404 });

    try {
      let settled = false;
      const pending = buildNflSnapshot({ skipTeamSnapshots: true }).finally(
        () => {
          settled = true;
        }
      );
      while (!settled) {
        await jest.advanceTimersByTimeAsync(1000);
      }
      const snapshot = await pending;

      const statsRequests = spy.mock.calls.filter((call) =>
        String(call[0]).includes("stats_player_reg_")
      );
      expect(statsRequests).toHaveLength(3);
      expect(snapshot.leaders.passing).toEqual([]);
      expect(snapshot.teams).toHaveLength(4);
    } finally {
      jest.useRealTimers();
    }
  });

  it("throws when standings have no games played", async () => {
    mockFetch({
      standings:
        "season,team,conf,division,div_rank,wins,losses,ties,pct,scored,allowed,net,seed,playoff",
    });

    await expect(
      buildNflSnapshot({ skipTeamSnapshots: true, skipPlayerLeaders: true })
    ).rejects.toThrow(/no standings rows with games played/i);
  });

  it("builds per-team snapshots with form when not skipped", async () => {
    mockFetch();

    const snapshot = await buildNflSnapshot();

    expect(Object.keys(snapshot.teamSnapshots).length).toBe(4);
    const kcSnap = snapshot.teamSnapshots["kc"];
    expect(kcSnap).toBeDefined();
    expect(kcSnap.team?.abbr).toBe("KC");
    // KC won its only finished game -> one W in the form sequence.
    expect(kcSnap.form.sequence).toEqual(["W"]);
    expect(kcSnap.form.wins).toBe(1);
    expect(kcSnap.recentFixtures.length).toBe(1);
    expect(kcSnap.upcomingFixtures.length).toBe(1);
  });
});

describe("buildNflSnapshot against upstream rows", () => {
  // The standings file as it stood after the 2025 Super Bowl.
  const standingsThrough2025 = NFLVERSE_STANDINGS_CSV.split("\n")
    .filter((line) => !line.startsWith("2026,"))
    .join("\n");

  function mockUpstream(
    overrides: Partial<{ standings: string; games: string }> = {}
  ) {
    return mockFetch({
      teams: NFLVERSE_TEAMS_CSV,
      standings: NFLVERSE_STANDINGS_CSV,
      games: NFLVERSE_GAMES_CSV,
      ...overrides,
    });
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("names relocated franchises by their current cities", async () => {
    mockUpstream();

    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });
    const nameOf = (abbr: string) =>
      snapshot.teams.find((team) => team.abbr === abbr)?.name;

    expect(nameOf("LV")).toBe("Las Vegas Raiders");
    expect(nameOf("LAC")).toBe("Los Angeles Chargers");
    expect(nameOf("LA")).toBe("Los Angeles Rams");
    expect(
      snapshot.teamOptions.find((option) => option.abbr === "LV")?.location
    ).toBe("Las Vegas");
    expect(snapshot.teamSnapshots.lac.team?.name).toBe("Los Angeles Chargers");
  });

  it("lists the playoffs of a completed season", async () => {
    mockUpstream({ standings: standingsThrough2025 });

    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });

    expect(snapshot.season).toBe("2025");
    expect(snapshot.week).toBe(18);
    expect(snapshot.recentFixtures[0].id).toBe("2025_22_SEA_NE");
    expect(snapshot.recentFixtures.map((fixture) => fixture.gameType)).toEqual([
      "SB",
      "CON",
      "CON",
      "DIV",
      "DIV",
      "DIV",
      "DIV",
      "WC",
    ]);

    const seattle = snapshot.teamSnapshots.sea;
    expect(seattle.recentFixtures.map((fixture) => fixture.gameType)).toEqual([
      "SB",
      "CON",
      "DIV",
      "REG",
    ]);
    expect(seattle.form.sequence).toEqual(["W", "W", "W", "W"]);
  });

  it("lists an unplayed playoff game as upcoming", async () => {
    // The Super Bowl row as upstream carries it before kickoff, with the
    // score, result, total, and overtime columns empty.
    const games = NFLVERSE_GAMES_CSV.replace(
      "SEA,29,NE,13,Neutral,-16,42,0,",
      "SEA,,NE,,Neutral,,,,"
    );
    mockUpstream({ standings: standingsThrough2025, games });

    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });

    expect(snapshot.upcomingFixtures.map((fixture) => fixture.id)).toEqual([
      "2025_22_SEA_NE",
    ]);
    expect(
      snapshot.teamSnapshots.ne.upcomingFixtures.map((fixture) => fixture.id)
    ).toEqual(["2025_22_SEA_NE"]);
    expect(
      snapshot.teams.find((team) => team.abbr === "SEA")?.playoffResult
    ).toBeNull();
  });

  it("takes the Super Bowl result from the game when the standings leave it empty", async () => {
    mockUpstream({ standings: standingsThrough2025 });

    const snapshot = await buildNflSnapshot({
      skipPlayerLeaders: true,
      skipTeamSnapshots: true,
    });
    const resultOf = (abbr: string) =>
      snapshot.teams.find((team) => team.abbr === abbr)?.playoffResult;

    expect(resultOf("SEA")).toBe("WonSB");
    expect(resultOf("NE")).toBe("LostSB");
    expect(resultOf("DEN")).toBe("LostCC");
    expect(resultOf("LV")).toBeNull();
  });

  it("stamps the build time on the snapshot root", async () => {
    mockUpstream();

    const before = Date.now();
    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });
    const after = Date.now();

    expect(snapshot.generatedAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
    );
    const builtAt = Date.parse(snapshot.generatedAt ?? "");
    expect(builtAt).toBeGreaterThanOrEqual(before);
    expect(builtAt).toBeLessThanOrEqual(after);
    expect(snapshot.updatedAt).toBe(snapshot.generatedAt?.slice(0, 10));
    expect(snapshot.teamSnapshots.sea.generatedAt).toBe(snapshot.generatedAt);
  });

  it("reads team metadata from the renamed repository", async () => {
    mockUpstream();

    const snapshot = await buildNflSnapshot({
      skipPlayerLeaders: true,
      skipTeamSnapshots: true,
    });

    expect(snapshot.sourceUrls.teams).toBe(TEAMS_LOGOS_URL);
  });

  it("counts a week once every game in it is final", async () => {
    mockUpstream();

    const snapshot = await buildNflSnapshot({
      skipPlayerLeaders: true,
      skipTeamSnapshots: true,
    });

    expect(snapshot.season).toBe("2026");
    // One of the six week 3 games in the file is final.
    expect(snapshot.recentFixtures[0].id).toBe("2026_03_ATL_GB");
    expect(snapshot.week).toBe(2);
  });
});

describe("NFL snapshot boundaries", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const gameHeader = gamesCsv().split("\n")[0];
  const standingsHeader = standingsCsv().split("\n")[0];

  it("selects the newest season with a result, even if it has only one tie", async () => {
    const standings = [
      standingsCsv(),
      "2026,KC,AFC,AFC West,1,0,0,1,.5,17,17,0,,",
      "2027,KC,AFC,AFC West,1,0,0,0,0,0,0,0,,",
      "unknown,BUF,AFC,AFC East,1,1,0,0,1,7,0,7,,",
    ].join("\n");
    mockFetch({ standings });
    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });
    expect(snapshot.season).toBe("2026");
    expect(snapshot.teams).toMatchObject([{ abbr: "KC", ties: 1, winPct: 0.5 }]);
    expect(snapshot.recentFixtures).toEqual([]);
    expect(snapshot.week).toBe(0);
  });

  it.each([
    [".600", 20, ".500", 50, "KC"],
    [".500", 10, ".500", 20, "BUF"],
  ] as const)("ranks unseeded teams by winning percentage then differential (%s, %i vs %s, %i)", async (kcPct, kcNet, bufPct, bufNet, first) => {
    const standings = [
      standingsHeader,
      "2025,KC,AFC,AFC West,1,6,4,0," + kcPct + ",200,180," + kcNet + ",,",
      "2025,BUF,AFC,AFC East,1,5,5,0," + bufPct + ",190,170," + bufNet + ",,",
      "2025,XXX,AFC,AFC East,1,10,0,0,1,210,70,140,,",
      "2025,DAL,other,NFC East,1,10,0,0,1,210,70,140,,",
      "2025,PHI,NFC,other,1,10,0,0,1,210,70,140,,",
    ].join("\n");
    mockFetch({ standings });
    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });
    expect(snapshot.teams).toHaveLength(2);
    expect(snapshot.teams[0]).toMatchObject({ abbr: first, conferenceRank: 1 });
    expect(snapshot.teams[1].conferenceRank).toBe(2);
  });

  it("retains a shutout and a partial score without closing an unfinished week", async () => {
    mockFetch({ games: [
      gameHeader,
      "2025,1,REG,KC,BUF,0,14,2025-09-07,13:00,shutout",
      "2025,2,REG,PHI,DAL,7,0,2025-09-14,13:00,played",
      "2025,2,REG,BUF,KC,0,NA,2025-09-14,,",
      "2025,2,REG,,PHI,7,0,2025-09-14,16:00,no-home",
      "2025,2,REG,DAL,PHI,0,7,,16:00,no-date",
      "2025,3,PRE,DAL,PHI,0,7,2025-09-21,16:00,exhibition",
    ].join("\n") });
    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });
    expect(snapshot.week).toBe(1);
    expect(snapshot.recentFixtures.map(({ id }) => id)).toEqual(["played", "shutout"]);
    expect(snapshot.upcomingFixtures).toMatchObject([{
      id: "2025-w2-KC-BUF", utcDate: "2025-09-14T17:00:00Z",
      status: "SCHEDULED", score: { home: 0, away: null, winner: null },
    }]);
    expect(snapshot.teamSnapshots.buf.form).toEqual({
      sequence: ["W"], wins: 1, losses: 0, ties: 0, pointsFor: 14, pointsAgainst: 0,
    });
  });

  it("uses franchise aliases in fixtures even without matching team metadata", async () => {
    mockFetch({ games: [
      gameHeader,
      "2025,1,REG,OAK,SD,7,14,2025-09-07,13:00,west",
      "2025,2,REG,WSH,JAC,14,14,2025-09-14,13:00,east",
    ].join("\n") });
    const snapshot = await buildNflSnapshot({ skipPlayerLeaders: true });
    expect(snapshot.recentFixtures).toMatchObject([
      { homeTeam: { id: "was" }, awayTeam: { id: "jax" }, score: { winner: "TIE" } },
      { homeTeam: { id: "lv", shortName: "LV", crest: null }, awayTeam: { id: "lac" } },
    ]);
  });

  it("filters inactive and unassigned players, retains half sacks and ranks fallback names", async () => {
    mockFetch({ stats: [
      playerStatsCsv().split("\n")[0],
      ',"Smith, Alex",OAK,QB,8,1320,0,0,0',
      "Inactive,,BUF,QB,0,4200,700,0,0",
      "Unassigned,,,QB,8,2000,0,0,0",
      "Receiver,,KC,WR,9,1400,NA,500,0",
      ",,PHI,LB,3,0,0,0,2.5",
    ].join("\n") });
    const { leaders } = await buildNflSnapshot();
    expect(leaders.passing).toMatchObject([{ name: "Smith, Alex", teamId: "lv", total: 1320, rank: 1 }]);
    expect(leaders.rushing).toEqual([]);
    expect(leaders.receiving).toMatchObject([{ name: "Receiver", total: 500 }]);
    expect(leaders.sacks).toMatchObject([{ name: "Unknown", total: 2.5 }]);
  });
});
