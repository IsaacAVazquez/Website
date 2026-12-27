/**
 * @jest-environment node
 */
import {
  getCurrentSeason,
  getMlbSummary,
  getMlbTeamSnapshot,
  isValidMlbTeamId,
} from "../mlbData";
import {
  DODGERS_SCHEDULE_DATES,
  HYDRATED_LEADERS_RESPONSE,
  LATE_GAME_SCHEDULE_DATES,
  ORIOLES_SCHEDULE_DATES,
  RESUMED_GAME_SCHEDULE_DATES,
} from "./fixtures/mlbStatsApi.fixture";

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// ---- Fixtures -------------------------------------------------------------

const AL_LEAGUE_ID = 103;
const NL_LEAGUE_ID = 104;

function teamsPayload() {
  return {
    teams: [
      {
        id: 147,
        name: "New York Yankees",
        teamName: "Yankees",
        shortName: "NY Yankees",
        locationName: "New York",
        abbreviation: "NYY",
        league: { id: AL_LEAGUE_ID, name: "American League" },
        division: { id: 201, name: "American League East" },
        venue: { name: "Yankee Stadium" },
        firstYearOfPlay: "1903",
      },
      {
        id: 111,
        name: "Boston Red Sox",
        teamName: "Red Sox",
        shortName: "Boston",
        locationName: "Boston",
        abbreviation: "BOS",
        league: { id: AL_LEAGUE_ID, name: "American League" },
        division: { id: 201, name: "American League East" },
        venue: { name: "Fenway Park" },
        firstYearOfPlay: "1901",
      },
      {
        id: 119,
        name: "Los Angeles Dodgers",
        teamName: "Dodgers",
        shortName: "LA Dodgers",
        locationName: "Los Angeles",
        abbreviation: "LAD",
        league: { id: NL_LEAGUE_ID, name: "National League" },
        division: { id: 203, name: "National League West" },
        venue: { name: "Dodger Stadium" },
        firstYearOfPlay: "1884",
      },
      // A team in neither AL nor NL (e.g. a spring/other league) must be dropped.
      {
        id: 999,
        name: "Phantom Club",
        teamName: "Phantoms",
        abbreviation: "PHA",
        league: { id: 160, name: "Cactus League" },
        division: { id: 999, name: "Cactus West" },
        venue: { name: "Nowhere Park" },
        firstYearOfPlay: "2099",
      },
    ],
  };
}

function standingsPayload() {
  return {
    records: [
      {
        league: { id: AL_LEAGUE_ID, name: "American League" },
        division: { id: 201, name: "American League East" },
        teamRecords: [
          {
            team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
            divisionRank: "2",
            leagueRank: "3",
            wildCardRank: "1",
            divisionGamesBack: "4.0",
            // A slot holder's lead, as the API prints it.
            wildCardGamesBack: "+2.0",
            wins: 50,
            losses: 40,
            winningPercentage: ".556",
            runsScored: 420,
            runsAllowed: 390,
            runDifferential: 30,
            streak: { streakCode: "W2" },
            records: {
              splitRecords: [
                { type: "lastTen", wins: 6, losses: 4 },
                { type: "home", wins: 28, losses: 18 },
              ],
            },
          },
          {
            team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
            divisionRank: "1",
            leagueRank: "1",
            wildCardRank: null,
            divisionGamesBack: "-",
            wildCardGamesBack: "-",
            wins: 55,
            losses: 35,
            winningPercentage: ".611",
            runsScored: 460,
            runsAllowed: 360,
            runDifferential: 100,
            streak: { streakCode: "W4" },
            records: {
              splitRecords: [{ type: "lastTen", wins: 7, losses: 3 }],
            },
          },
        ],
      },
      {
        league: { id: NL_LEAGUE_ID, name: "National League" },
        division: { id: 203, name: "National League West" },
        teamRecords: [
          {
            team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" },
            divisionRank: "1",
            leagueRank: "1",
            wildCardRank: null,
            divisionGamesBack: "-",
            wildCardGamesBack: "-",
            wins: 58,
            losses: 32,
            winningPercentage: ".644",
            runsScored: 480,
            runsAllowed: 350,
            runDifferential: 130,
            streak: { streakCode: "L1" },
            records: { splitRecords: [{ type: "lastTen", wins: 5, losses: 5 }] },
          },
        ],
      },
    ],
  };
}

function recentSchedulePayload() {
  return {
    dates: [
      {
        date: "2026-06-19",
        games: [
          {
            gamePk: 700001,
            gameDate: "2026-06-19T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Final", detailedState: "Final" },
            teams: {
              home: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
                score: 6,
                isWinner: true,
              },
              away: {
                team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
                score: 3,
                isWinner: false,
              },
            },
          },
        ],
      },
      {
        date: "2026-06-20",
        games: [
          {
            gamePk: 700002,
            gameDate: "2026-06-20T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Final", detailedState: "Final" },
            teams: {
              home: {
                team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
                score: 2,
                isWinner: false,
              },
              away: {
                team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" },
                score: 5,
                isWinner: true,
              },
            },
          },
          // A non-final game inside the recent window must be excluded.
          {
            gamePk: 700003,
            gameDate: "2026-06-20T20:00:00Z",
            gameType: "R",
            status: { abstractGameState: "Live", detailedState: "In Progress" },
            teams: {
              home: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
                score: 1,
              },
              away: {
                team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" },
                score: 1,
              },
            },
          },
        ],
      },
    ],
  };
}

function upcomingSchedulePayload() {
  return {
    dates: [
      {
        date: "2026-06-24",
        games: [
          {
            gamePk: 800001,
            gameDate: "2026-06-24T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Preview", detailedState: "Scheduled" },
            teams: {
              home: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
              },
              away: {
                team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" },
              },
            },
          },
        ],
      },
      {
        date: "2026-06-25",
        games: [
          {
            gamePk: 800002,
            gameDate: "2026-06-25T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Preview", detailedState: "Scheduled" },
            teams: {
              home: {
                team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
              },
              away: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
              },
            },
          },
        ],
      },
    ],
  };
}

function leadersPayload(category: string) {
  // Use distinct values so we can confirm the right category routed through.
  const value = category === "battingAverage" ? "0.345" : "30";
  // Games played sits on the hydrated season line, as it does upstream.
  const seasonLine = (gamesPlayed: number) => [{ splits: [{ stat: { gamesPlayed } }] }];
  return {
    leagueLeaders: [
      {
        leaderCategory: category,
        statGroup: "hitting",
        season: "2026",
        leaders: [
          {
            rank: 1,
            value,
            person: { id: 5001, fullName: "Aaron Judge", stats: seasonLine(90) },
            team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
          },
          {
            rank: 2,
            value: category === "battingAverage" ? "0.330" : "28",
            person: { id: 5002, fullName: "Mookie Betts", stats: seasonLine(88) },
            team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" },
          },
          // Malformed entry (missing person name) must be dropped.
          {
            rank: 3,
            value: "27",
            person: { id: 5003, fullName: null, stats: seasonLine(85) },
            team: { id: 111, abbreviation: "BOS" },
          },
        ],
      },
    ],
  };
}

// ---- Routing --------------------------------------------------------------

function routeFetch(input: RequestInfo | URL): Response {
  const url = typeof input === "string" ? input : input.toString();

  if (url.includes("/teams?")) {
    return jsonResponse(teamsPayload());
  }
  if (url.includes("/standings?")) {
    return jsonResponse(standingsPayload());
  }
  if (url.includes("/stats/leaders?")) {
    const match = url.match(/leaderCategories=([^&]+)/);
    const category = match ? decodeURIComponent(match[1]) : "homeRuns";
    return jsonResponse(leadersPayload(category));
  }
  if (url.includes("/schedule?")) {
    // The two windows overlap, so the end date tells them apart. The recent
    // window ends today and the upcoming window ends in the future.
    const endMatch = url.match(/endDate=([^&]+)/);
    const end = endMatch ? endMatch[1] : "";
    const today = new Date().toISOString().slice(0, 10);
    return jsonResponse(end > today ? upcomingSchedulePayload() : recentSchedulePayload());
  }

  throw new Error(`Unexpected fetch URL in test: ${url}`);
}

describe("getCurrentSeason", () => {
  // The MLB regular season and postseason (through the early-November World
  // Series) all resolve within the same calendar year. The refresh cron runs
  // March through November, never December, so the season should only roll
  // forward in December, not in November, when a next-season request would
  // return empty/zeroed standings and break World Series coverage.
  it("keeps the current year through November (World Series window)", () => {
    expect(getCurrentSeason(new Date("2026-11-15T12:00:00Z"))).toBe("2026");
  });

  it("rolls forward to the next season in December", () => {
    expect(getCurrentSeason(new Date("2026-12-15T12:00:00Z"))).toBe("2027");
  });

  it("returns the current year mid-season", () => {
    expect(getCurrentSeason(new Date("2026-07-04T12:00:00Z"))).toBe("2026");
  });
});

describe("getMlbSummary", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("builds a summary with sorted standings, normalized leaders, and split schedule", async () => {
    jest
      .spyOn(global, "fetch")
      .mockImplementation(async (input: RequestInfo | URL) =>
        routeFetch(input)
      );

    const summary = await getMlbSummary();

    // --- Teams: AL/NL only, non-MLB league dropped, sorted by shortName. ---
    expect(summary.teams).toHaveLength(3);
    expect(summary.teams.some((t) => t.abbreviation === "PHA")).toBe(false);
    const shortNames = summary.teams.map((t) => t.shortName);
    expect([...shortNames].sort((a, b) => a.localeCompare(b))).toEqual(
      shortNames
    );
    const yankees = summary.teams.find((t) => t.id === "147");
    expect(yankees).toMatchObject({
      name: "New York Yankees",
      shortName: "Yankees",
      abbreviation: "NYY",
      league: "AL",
      division: "AL East",
      venue: "Yankee Stadium",
    });
    expect(yankees?.logo).toContain("147.svg");

    // --- Standings: populated and sorted by league, division, divisionRank. ---
    expect(summary.standings).toHaveLength(3);
    // AL sorts before NL; within AL East, divisionRank 1 (Yankees) precedes 2 (Red Sox).
    expect(summary.standings.map((r) => r.code)).toEqual([
      "NYY",
      "BOS",
      "LAD",
    ]);
    // The "+2.0" lead keeps its sign, so it never reads as two games behind.
    expect(summary.standings[1].wildCardGamesBack).toBe(-2);
    const yankeesRow = summary.standings[0];
    expect(yankeesRow.wins).toBe(55);
    expect(yankeesRow.losses).toBe(35);
    expect(yankeesRow.pct).toBeCloseTo(0.611, 3);
    expect(yankeesRow.divisionRank).toBe(1);
    expect(yankeesRow.gamesBack).toBe(0); // "-" parses to 0
    expect(yankeesRow.runDifferential).toBe(100);
    expect(yankeesRow.streak).toBe("W4");
    expect(yankeesRow.last10).toBe("7-3");

    const redSoxRow = summary.standings[1];
    expect(redSoxRow.gamesBack).toBe(4); // "4.0" parses to 4
    expect(redSoxRow.wildCardRank).toBe(1);
    expect(redSoxRow.last10).toBe("6-4");

    // --- Recent games: only FINISHED, sorted newest-first. ---
    expect(summary.recentGames).toHaveLength(2);
    expect(summary.recentGames.every((g) => g.status === "FINISHED")).toBe(
      true
    );
    // 06-20 game is newer than 06-19 game.
    expect(summary.recentGames[0].id).toBe("700002");
    expect(summary.recentGames[1].id).toBe("700001");
    // Winner derivation from scores.
    const yanksWin = summary.recentGames.find((g) => g.id === "700001");
    expect(yanksWin?.score.winner).toBe("HOME_TEAM");
    expect(yanksWin?.score.home).toBe(6);
    expect(yanksWin?.score.away).toBe(3);
    // Known-team enrichment: home team shortName comes from team lookup.
    expect(yanksWin?.homeTeam.shortName).toBe("Yankees");

    // --- Upcoming games: only non-FINISHED, sorted oldest-first. ---
    expect(summary.upcomingGames).toHaveLength(2);
    expect(
      summary.upcomingGames.every((g) => g.status !== "FINISHED")
    ).toBe(true);
    expect(summary.upcomingGames[0].id).toBe("800001");
    expect(summary.upcomingGames[1].id).toBe("800002");

    // --- Leaders: normalized, malformed entries dropped. ---
    const hr = summary.hittingLeaders.homeRuns;
    expect(hr).toHaveLength(2); // third entry (null name) dropped
    expect(hr[0]).toMatchObject({
      rank: 1,
      name: "Aaron Judge",
      teamId: "147",
      teamCode: "NYY",
      total: 30,
    });

    const avg = summary.hittingLeaders.battingAverage;
    expect(avg[0].total).toBeCloseTo(0.345, 3);

    expect(summary.pitchingLeaders.earnedRunAverage).toHaveLength(2);
    expect(summary.pitchingLeaders.strikeouts[0].name).toBe("Aaron Judge");

    // --- Misc shape. ---
    expect(typeof summary.season).toBe("string");
    expect(typeof summary.generatedAt).toBe("string");
  });

  it("handles empty and malformed upstream feeds gracefully", async () => {
    jest
      .spyOn(global, "fetch")
      .mockImplementation(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/teams?")) {
          // No teams at all.
          return jsonResponse({ teams: [] });
        }
        if (url.includes("/standings?")) {
          // Missing records key entirely.
          return jsonResponse({});
        }
        if (url.includes("/stats/leaders?")) {
          // Empty leaderboard group.
          return jsonResponse({ leagueLeaders: [] });
        }
        if (url.includes("/schedule?")) {
          // Null dates.
          return jsonResponse({ dates: null });
        }
        throw new Error(`Unexpected fetch URL in test: ${url}`);
      });

    const summary = await getMlbSummary();

    expect(summary.teams).toEqual([]);
    expect(summary.standings).toEqual([]);
    expect(summary.recentGames).toEqual([]);
    expect(summary.upcomingGames).toEqual([]);
    expect(summary.hittingLeaders.homeRuns).toEqual([]);
    expect(summary.hittingLeaders.runsBattedIn).toEqual([]);
    expect(summary.hittingLeaders.battingAverage).toEqual([]);
    expect(summary.pitchingLeaders.earnedRunAverage).toEqual([]);
    expect(summary.pitchingLeaders.wins).toEqual([]);
    expect(summary.pitchingLeaders.strikeouts).toEqual([]);
    expect(typeof summary.season).toBe("string");
  });
});

// ---- Team snapshot fixtures ----------------------------------------------

function teamDetailPayload() {
  return {
    teams: [
      {
        id: 147,
        name: "New York Yankees",
        teamName: "Yankees",
        shortName: "NY Yankees",
        locationName: "New York",
        abbreviation: "NYY",
        league: { id: AL_LEAGUE_ID, name: "American League" },
        division: { id: 201, name: "American League East" },
        venue: { name: "Yankee Stadium" },
        firstYearOfPlay: "1903",
      },
    ],
  };
}

function teamRecentSchedulePayload() {
  return {
    dates: [
      {
        date: "2026-06-10",
        games: [
          // past-1: Yankees (147) at home, win.
          {
            gamePk: 910001,
            gameDate: "2026-06-10T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Final", detailedState: "Final" },
            teams: {
              home: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
                score: 6,
                isWinner: true,
              },
              away: {
                team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
                score: 3,
                isWinner: false,
              },
            },
          },
        ],
      },
      {
        date: "2026-06-12",
        games: [
          // past-2: Yankees (147) on the road, loss (home team wins).
          {
            gamePk: 910002,
            gameDate: "2026-06-12T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Final", detailedState: "Final" },
            teams: {
              home: {
                team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
                score: 5,
                isWinner: true,
              },
              away: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
                score: 2,
                isWinner: false,
              },
            },
          },
          // A non-final game inside the recent window must be excluded from recentGames.
          {
            gamePk: 910003,
            gameDate: "2026-06-12T20:00:00Z",
            gameType: "R",
            status: { abstractGameState: "Live", detailedState: "In Progress" },
            teams: {
              home: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
                score: 1,
              },
              away: {
                team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" },
                score: 1,
              },
            },
          },
        ],
      },
    ],
  };
}

function teamUpcomingSchedulePayload() {
  return {
    dates: [
      {
        date: "2026-06-25",
        games: [
          // future-1: scheduled, soonest.
          {
            gamePk: 920001,
            gameDate: "2026-06-25T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Preview", detailedState: "Scheduled" },
            teams: {
              home: { team: { id: 147, name: "New York Yankees", abbreviation: "NYY" } },
              away: { team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD" } },
            },
          },
          // A FINISHED game inside the upcoming window must be excluded from upcomingGames.
          {
            gamePk: 920003,
            gameDate: "2026-06-25T18:00:00Z",
            gameType: "R",
            status: { abstractGameState: "Final", detailedState: "Final" },
            teams: {
              home: {
                team: { id: 147, name: "New York Yankees", abbreviation: "NYY" },
                score: 4,
                isWinner: true,
              },
              away: {
                team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" },
                score: 2,
                isWinner: false,
              },
            },
          },
        ],
      },
      {
        date: "2026-06-27",
        games: [
          // future-2: scheduled, later.
          {
            gamePk: 920002,
            gameDate: "2026-06-27T23:05:00Z",
            gameType: "R",
            status: { abstractGameState: "Preview", detailedState: "Scheduled" },
            teams: {
              home: { team: { id: 111, name: "Boston Red Sox", abbreviation: "BOS" } },
              away: { team: { id: 147, name: "New York Yankees", abbreviation: "NYY" } },
            },
          },
        ],
      },
    ],
  };
}

// Routes the four endpoints getMlbTeamSnapshot can hit: the teams list (used to
// build the lookup when none is passed), the single-team detail (/teams/:id?),
// and the recent/upcoming schedule windows (split by their start/end dates).
function makeTeamRouter(payloads: {
  teams?: unknown;
  detail: unknown;
  recent: unknown;
  upcoming: unknown;
}) {
  return async (input: RequestInfo | URL): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    if (/\/teams\/\d+\?/.test(url)) {
      return jsonResponse(payloads.detail);
    }
    if (url.includes("/teams?")) {
      return jsonResponse(payloads.teams ?? teamsPayload());
    }
    if (url.includes("/schedule?")) {
      const endMatch = url.match(/endDate=([^&]+)/);
      const end = endMatch ? endMatch[1] : "";
      const today = new Date().toISOString().slice(0, 10);
      return jsonResponse(end > today ? payloads.upcoming : payloads.recent);
    }
    throw new Error(`Unexpected fetch URL in test: ${url}`);
  };
}

describe("isValidMlbTeamId", () => {
  it("accepts positive integer ids and rejects everything else", () => {
    expect(isValidMlbTeamId("147")).toBe(true);
    expect(isValidMlbTeamId("1")).toBe(true);
    expect(isValidMlbTeamId("119")).toBe(true);
    expect(isValidMlbTeamId("0")).toBe(false); // leading zero / zero not allowed
    expect(isValidMlbTeamId("012")).toBe(false); // leading zero
    expect(isValidMlbTeamId("")).toBe(false);
    expect(isValidMlbTeamId("-1")).toBe(false);
    expect(isValidMlbTeamId("12a")).toBe(false);
    expect(isValidMlbTeamId("1.5")).toBe(false);
    expect(isValidMlbTeamId("abc")).toBe(false);
    expect(isValidMlbTeamId(" 147")).toBe(false);
  });
});

describe("getMlbTeamSnapshot", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("rejects an invalid team id before hitting the network", async () => {
    const fetchSpy = jest.spyOn(global, "fetch");
    await expect(getMlbTeamSnapshot("bad-id")).rejects.toMatchObject({
      status: 400,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("normalizes the profile, splits recent/upcoming games, and derives form", async () => {
    jest
      .spyOn(global, "fetch")
      .mockImplementation(
        makeTeamRouter({
          detail: teamDetailPayload(),
          recent: teamRecentSchedulePayload(),
          upcoming: teamUpcomingSchedulePayload(),
        }) as unknown as typeof fetch
      );

    const snapshot = await getMlbTeamSnapshot("147");

    // --- Profile: normalized from the /teams/:id detail feed. ---
    expect(snapshot.team).not.toBeNull();
    expect(snapshot.team).toMatchObject({
      id: "147",
      name: "New York Yankees",
      shortName: "Yankees",
      abbreviation: "NYY",
      league: "AL",
      division: "AL East",
      venue: "Yankee Stadium",
      founded: 1903,
      primaryColor: null,
    });
    expect(snapshot.team?.logo).toContain("147.svg");

    // --- Recent games: only FINISHED, newest-first; live game dropped. ---
    expect(snapshot.recentGames.map((g) => g.id)).toEqual(["910002", "910001"]);
    expect(snapshot.recentGames.every((g) => g.status === "FINISHED")).toBe(true);
    // Enrichment: known team lookup supplies the shortName on the home side.
    const past1 = snapshot.recentGames.find((g) => g.id === "910001");
    expect(past1?.homeTeam.shortName).toBe("Yankees");
    expect(past1?.score.winner).toBe("HOME_TEAM");

    // --- Upcoming games: only non-FINISHED, soonest-first; final game dropped. ---
    expect(snapshot.upcomingGames.map((g) => g.id)).toEqual(["920001", "920002"]);
    expect(snapshot.upcomingGames.every((g) => g.status !== "FINISHED")).toBe(true);

    // --- Form: derived from the (ordered) recent games. ---
    // Iteration order is [910002 (away loss), 910001 (home win)].
    expect(snapshot.form.wins).toBe(1);
    expect(snapshot.form.losses).toBe(1);
    expect(snapshot.form.sequence).toEqual(["L", "W"]);
    expect(snapshot.form.runsFor).toBe(8); // 2 (away) + 6 (home)
    expect(snapshot.form.runsAgainst).toBe(8); // 5 (away) + 3 (home)

    expect(typeof snapshot.generatedAt).toBe("string");
    expect(() => new Date(snapshot.generatedAt).toISOString()).not.toThrow();
  });

  it("returns a null profile when the detail feed has no team, keeping games/form empty", async () => {
    jest
      .spyOn(global, "fetch")
      .mockImplementation(
        makeTeamRouter({
          detail: { teams: [] },
          recent: { dates: [] },
          upcoming: { dates: [] },
        }) as unknown as typeof fetch
      );

    const snapshot = await getMlbTeamSnapshot("147");

    expect(snapshot.team).toBeNull();
    expect(snapshot.recentGames).toEqual([]);
    expect(snapshot.upcomingGames).toEqual([]);
    expect(snapshot.form).toEqual({
      sequence: [],
      wins: 0,
      losses: 0,
      runsFor: 0,
      runsAgainst: 0,
    });
  });

  it("surfaces a 404 from the upstream team detail feed", async () => {
    jest
      .spyOn(global, "fetch")
      .mockImplementation(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (/\/teams\/\d+\?/.test(url)) {
          return jsonResponse({}, 404);
        }
        if (url.includes("/teams?")) {
          return jsonResponse(teamsPayload());
        }
        if (url.includes("/schedule?")) {
          return jsonResponse({ dates: [] });
        }
        throw new Error(`Unexpected fetch URL in test: ${url}`);
      });

    await expect(getMlbTeamSnapshot("147")).rejects.toMatchObject({
      status: 404,
    });
  });
});

// ---- Rows shaped like the live API -------------------------------------------

type ScheduleDates = Array<{
  date: string;
  games: Array<{
    teams: { away: { team: { id: number } }; home: { team: { id: number } } };
  }>;
}>;

// Answers a schedule request the way the API does, by US calendar date and club.
function scheduleResponse(dates: ScheduleDates, url: string) {
  const params = new URL(url).searchParams;
  const start = params.get("startDate") ?? "";
  const end = params.get("endDate") ?? "";
  const teamId = Number(params.get("teamId"));
  return {
    dates: dates
      .filter((entry) => entry.date >= start && entry.date <= end)
      .map((entry) => ({
        ...entry,
        games: entry.games.filter(
          (game) =>
            !teamId ||
            game.teams.home.team.id === teamId ||
            game.teams.away.team.id === teamId
        ),
      }))
      .filter((entry) => entry.games.length > 0),
  };
}

// The season line is on a leader only when the request hydrates it.
function leadersResponse(url: string) {
  if (url.includes("hydrate=")) return HYDRATED_LEADERS_RESPONSE;
  return {
    leagueLeaders: HYDRATED_LEADERS_RESPONSE.leagueLeaders.map((group) => ({
      ...group,
      leaders: group.leaders.map(({ person, ...leader }) => ({
        ...leader,
        person: { id: person.id, fullName: person.fullName },
      })),
    })),
  };
}

function mockApi(dates: ScheduleDates, now?: string) {
  if (now) {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(now));
  }
  jest.spyOn(global, "fetch").mockImplementation((async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("/schedule?")) return jsonResponse(scheduleResponse(dates, url));
    if (/\/teams\/\d+\?/.test(url)) return jsonResponse({ teams: [] });
    if (url.includes("/teams?")) return jsonResponse(teamsPayload());
    if (url.includes("/standings?")) return jsonResponse(standingsPayload());
    if (url.includes("/stats/leaders?")) return jsonResponse(leadersResponse(url));
    throw new Error(`Unexpected fetch URL in test: ${url}`);
  }) as unknown as typeof fetch);
}

describe("schedule and leader rows from the live API", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("drops a postponed row and lists its makeup once", async () => {
    mockApi(ORIOLES_SCHEDULE_DATES, "2026-09-27T19:50:00Z");

    const snapshot = await getMlbTeamSnapshot("110");

    expect(snapshot.recentGames.map((g) => `${g.id} ${g.utcDate}`)).toEqual([
      "823489 2026-09-25T20:10:00Z",
      "823491 2026-09-25T20:05:00Z",
      "824784 2026-09-23T22:35:00Z",
      "824785 2026-09-23T17:35:00Z",
      "824787 2026-09-21T22:35:00Z",
    ]);
    expect(snapshot.recentGames.every((g) => g.score.home !== null)).toBe(true);
    expect(snapshot.form).toEqual({
      sequence: ["L", "W", "W", "W", "W"],
      wins: 4,
      losses: 1,
      runsFor: 25,
      runsAgainst: 15,
    });
    expect(snapshot.upcomingGames.map((g) => g.id)).toEqual(["823490"]);
  });

  it("lists a resumed game once, under the date it finished", async () => {
    mockApi(RESUMED_GAME_SCHEDULE_DATES, "2026-06-18T12:00:00Z");

    const summary = await getMlbSummary();

    expect(summary.recentGames.map((g) => `${g.id} ${g.utcDate}`)).toEqual([
      "824913 2026-06-17T23:15:00Z",
      "824912 2026-06-17T18:00:00Z",
    ]);
  });

  it("carries start times that are not set and games played only if necessary", async () => {
    mockApi(DODGERS_SCHEDULE_DATES, "2026-09-27T19:50:00Z");

    const snapshot = await getMlbTeamSnapshot("119");

    expect(
      snapshot.upcomingGames.map((g) => [g.id, g.stage, g.startTimeTbd, g.ifNecessary])
    ).toEqual([
      ["823164", "R", false, false],
      ["849828", "D", true, false],
      ["849823", "D", true, false],
      ["849819", "D", true, false],
      ["849822", "D", true, true],
    ]);
  });

  it("reads a midnight UTC start as a published 8:00 PM ET first pitch", async () => {
    // Postseason games listed on the hour, as the API served them on
    // 2026-10-09. Game 849831's feed gives 8:00 PM and it started at 00:08Z.
    const status = {
      abstractGameState: "Preview",
      codedGameState: "S",
      detailedState: "Scheduled",
      statusCode: "S",
      startTimeTBD: false,
      abstractGameCode: "P",
    };
    const dates = [
      {
        date: "2026-10-09",
        games: [
          {
            gamePk: 849830,
            gameType: "D",
            gameDate: "2026-10-10T00:08:00Z",
            officialDate: "2026-10-09",
            status,
            teams: {
              away: { team: { id: 145 } },
              home: { team: { id: 114 } },
            },
            doubleHeader: "N",
            seriesDescription: "Division Series",
            ifNecessary: "N",
          },
        ],
      },
      {
        date: "2026-10-10",
        games: [
          {
            gamePk: 849831,
            gameType: "D",
            gameDate: "2026-10-11T00:00:00Z",
            officialDate: "2026-10-10",
            status,
            teams: {
              away: { team: { id: 145 } },
              home: { team: { id: 114 } },
            },
            doubleHeader: "N",
            seriesDescription: "Division Series",
            ifNecessary: "N",
          },
        ],
      },
    ];
    mockApi(dates, "2026-10-09T21:00:00Z");

    const summary = await getMlbSummary();
    const cubs = await getMlbTeamSnapshot("114");

    for (const upcoming of [summary.upcomingGames, cubs.upcomingGames]) {
      expect(upcoming.map((g) => [g.id, g.utcDate, g.startTimeTbd])).toEqual([
        ["849830", "2026-10-10T00:08:00Z", false],
        ["849831", "2026-10-11T00:00:00Z", false],
      ]);
    }
  });

  it("keeps a game in progress after the UTC date has rolled over", async () => {
    mockApi(LATE_GAME_SCHEDULE_DATES, "2026-09-27T03:00:00Z");

    const summary = await getMlbSummary();
    const astros = await getMlbTeamSnapshot("117");
    const athletics = await getMlbTeamSnapshot("133");

    for (const upcoming of [
      summary.upcomingGames,
      astros.upcomingGames,
      athletics.upcomingGames,
    ]) {
      expect(upcoming.map((g) => [g.id, g.status])).toEqual([
        ["824949", "In Progress"],
        ["824948", "Scheduled"],
      ]);
      expect(upcoming[0].score).toEqual({ winner: null, home: 1, away: 6 });
    }
  });

  it("lists a game that finished earlier on the current UTC date as a result", async () => {
    mockApi(DODGERS_SCHEDULE_DATES, "2026-09-26T23:30:00Z");

    const summary = await getMlbSummary();
    const dodgers = await getMlbTeamSnapshot("119");

    expect(summary.recentGames.map((g) => g.id)).toEqual(["823165"]);
    expect(dodgers.recentGames.map((g) => g.id)).toEqual(["823165"]);
  });
});


describe("MLB summaries with partial provider data", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function summary({ teams = [], standings = [], leaders = [] }: {
    teams?: unknown[];
    standings?: unknown[];
    leaders?: unknown[];
  }) {
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = new URL(String(input));
      switch (url.pathname.split("/").at(-1)) {
        case "teams": return jsonResponse({ teams });
        case "standings": return jsonResponse({ records: standings });
        case "leaders": return jsonResponse({ leagueLeaders: [{ leaders }] });
        case "schedule": return jsonResponse({});
        default: throw new Error("Unexpected endpoint " + url.pathname);
      }
    });
    return getMlbSummary();
  }

  it.each([
    [undefined, 0.75], [null, 0.75], ["—", 0.75], [".746", 0.746], ["0", 0],
  ] as const)("uses the record when the supplied winning percentage %p is missing or invalid", async (winningPercentage, pct) => {
    const result = await summary({ standings: [{
      league: { id: AL_LEAGUE_ID },
      teamRecords: [{ team: { id: 147 }, wins: 9, losses: 3, winningPercentage }],
    }] });
    expect(result.standings[0].pct).toBe(pct);
  });

  it("keeps partial standings, ignoring unsupported leagues and records without IDs", async () => {
    const result = await summary({ standings: [
      { league: { id: 999 }, teamRecords: [{ team: { id: 1 } }] },
      { league: { id: NL_LEAGUE_ID }, division: { name: "National League West" }, teamRecords: [
        {}, { team: { id: 119 }, wildCardGamesBack: " +1.5 ", divisionGamesBack: "—", leagueRank: " " },
        {
          team: { id: 137, name: " Giants ", abbreviation: " SF " }, divisionRank: "2",
          wildCardRank: "unranked", divisionGamesBack: "1.5", records: { splitRecords: [{ type: "lastTen", wins: 2 }] },
        },
      ] },
    ] });
    expect(result.standings).toMatchObject([
      { id: "119", name: "Team 119", code: "119", division: "NL West", leagueRank: 0, pct: 0, gamesBack: 0, wildCardGamesBack: -1.5 },
      { id: "137", name: "Giants", code: "SF", last10: "2-0", gamesBack: 1.5, wildCardRank: null, wildCardGamesBack: null },
    ]);
  });

  it("uses available team names and skips non-MLB teams before building the directory", async () => {
    const league = { id: NL_LEAGUE_ID };
    const result = await summary({ teams: [
      { id: 7, league, shortName: " Braves " }, { id: 3, league, locationName: " Atlanta " },
      { id: 5, league }, { id: 42 }, { league }, { id: 9, league: { id: 0 } },
    ] });
    expect(result.teams).toMatchObject([
      { id: "3", shortName: "Atlanta" },
      { id: "7", shortName: "Braves" },
      { id: "5", shortName: "Team", name: "Team 5", abbreviation: "5", division: "", venue: null },
    ]);
  });

  it("discards incomplete leaders before applying the ten-player limit", async () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      rank: index + 1, person: { fullName: " Player " + index }, team: { id: 100 + index }, value: String(40 - index),
    }));
    const result = await summary({ leaders: [
      { person: { fullName: "Missing team" } }, { team: { id: 4 }, person: { fullName: " " } },
      { person: { fullName: " Unknown " }, team: { id: 99, abbreviation: " ABC " }, value: "—" },
      ...rows,
    ] });
    const leaders = result.hittingLeaders.homeRuns;
    expect(leaders).toHaveLength(10);
    expect(leaders[0]).toMatchObject({ name: "Unknown", teamCode: "ABC", total: 0 });
    expect(leaders[9]).toMatchObject({ name: "Player 8", teamCode: "108", total: 32 });
  });
});

describe("MLB team schedule reconciliation", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const game = {
    gamePk: 1, gameDate: "2026-07-01T19:00:00Z", status: { abstractGameState: "Final" },
    teams: { home: { team: { id: 147 }, score: 0 }, away: { team: { id: 111 }, score: 3 } },
  };

  function load(games: unknown[]) {
    const feed = { dates: [{}, { games }] };
    jest.spyOn(global, "fetch").mockImplementation(makeTeamRouter({
      detail: { teams: [{ id: 147, league: { id: AL_LEAGUE_ID } }] },
      recent: feed, upcoming: feed,
    }));
    return getMlbTeamSnapshot("147", new Map());
  }

  it.each([true, false])("prefers a scored result over a later placeholder, scored row first = %s", async (first) => {
    const placeholder = {
      ...game, status: {}, gameDate: "2026-07-02T19:00:00Z",
      teams: { home: { team: { id: 147 } }, away: { team: { id: 111 } } },
    };
    const snapshot = await load(first ? [game, placeholder] : [placeholder, game]);
    expect(snapshot.recentGames).toMatchObject([{ id: "1", utcDate: game.gameDate, score: { home: 0, away: 3, winner: "AWAY_TEAM" } }]);
    expect(snapshot.upcomingGames).toEqual([]);
    expect(snapshot.form).toEqual({ sequence: ["L"], wins: 0, losses: 1, runsFor: 0, runsAgainst: 3 });
  });

  it("uses the later result when both copies have scores and counts it only once", async () => {
    const later = {
      ...game, gameDate: "2026-07-02T19:00:00Z",
      teams: { ...game.teams, home: { ...game.teams.home, score: 4 } },
    };
    const snapshot = await load([game, later, game]);
    expect(snapshot.recentGames).toMatchObject([{ utcDate: later.gameDate, score: { winner: "HOME_TEAM" } }]);
    expect(snapshot.form).toMatchObject({ sequence: ["W"], runsFor: 4, runsAgainst: 3 });
  });

  it("drops incomplete or cancelled games and resolves missing team names from IDs", async () => {
    const snapshot = await load([
      {}, { ...game, gamePk: 2, gameDate: " " }, { ...game, gamePk: 3, teams: { home: game.teams.home } },
      { ...game, gamePk: 4, status: { detailedState: "Cancelled: Rain" } }, game,
    ]);
    expect(snapshot.recentGames).toMatchObject([{
      homeTeam: { id: "147", name: "Team 147", abbreviation: "147" },
      awayTeam: { id: "111", shortName: "Team 111" },
    }]);
    expect(snapshot.upcomingGames).toEqual([]);
    expect(snapshot.team?.founded).toBeNull();
  });

  it.each([
    ["home", "HOME_TEAM"], ["away", "AWAY_TEAM"],
  ] as const)("uses the confirmed %s winner when a final lacks scores", async (side, winner) => {
    const snapshot = await load([{
      ...game,
      teams: {
        home: { team: { id: 147 }, isWinner: side === "home" },
        away: { team: { id: 111 }, isWinner: side === "away" },
      },
    }]);
    expect(snapshot.recentGames[0].score).toEqual({ home: null, away: null, winner });
  });

  it.each(["home", "away"] as const)("ignores a provisional %s winner while play continues", async (side) => {
    const snapshot = await load([{
      ...game, status: { abstractGameState: "Live", detailedState: "In Progress" },
      teams: { ...game.teams, [side]: { ...game.teams[side], isWinner: true } },
    }]);
    expect(snapshot.upcomingGames).toMatchObject([{ status: "In Progress", score: { winner: null } }]);
    expect(snapshot.form.sequence).toEqual([]);
  });
});
