/**
 * @jest-environment node
 */
import {
  buildFixture,
  buildWorldCupSnapshotData,
  classifyStageByDate,
} from "../worldCupData";

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// --- ESPN response builders --------------------------------------------------

function makeStandingsEntry(opts: {
  id: string;
  name: string;
  abbr: string;
  rank?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  goalsFor?: number;
  goalsAgainst?: number;
}) {
  return {
    team: {
      id: opts.id,
      displayName: opts.name,
      shortDisplayName: opts.name,
      abbreviation: opts.abbr,
      logos: [{ href: `https://logos.example/${opts.abbr}.png` }],
    },
    stats: [
      { type: "rank", value: opts.rank ?? 1 },
      { type: "wins", value: opts.wins ?? 0 },
      { type: "ties", value: opts.draws ?? 0 },
      { type: "losses", value: opts.losses ?? 0 },
      { type: "pointsfor", value: opts.goalsFor ?? 0 },
      { type: "pointsagainst", value: opts.goalsAgainst ?? 0 },
    ],
  };
}

function makeStandingsResponse() {
  return {
    children: [
      {
        name: "Group A",
        abbreviation: "A",
        standings: {
          entries: [
            makeStandingsEntry({
              id: "100",
              name: "Mexico",
              abbr: "MEX",
              rank: 1,
              wins: 1,
              goalsFor: 2,
              goalsAgainst: 0,
            }),
            makeStandingsEntry({
              id: "101",
              name: "Canada",
              abbr: "CAN",
              rank: 2,
              losses: 1,
              goalsFor: 0,
              goalsAgainst: 2,
            }),
          ],
        },
      },
      {
        name: "Group B",
        abbreviation: "B",
        standings: {
          entries: [
            makeStandingsEntry({
              id: "200",
              name: "United States",
              abbr: "USA",
              rank: 1,
            }),
            makeStandingsEntry({
              id: "201",
              name: "Brazil",
              abbr: "BRA",
              rank: 2,
            }),
          ],
        },
      },
    ],
  };
}

function makeEvent(opts: {
  id: string;
  date: string;
  homeName: string;
  homeAbbr: string;
  awayName: string;
  awayAbbr: string;
  homeScore?: number | string | null;
  awayScore?: number | string | null;
  state?: string; // "pre" | "in" | "post"
  completed?: boolean;
  homeWinner?: boolean;
  awayWinner?: boolean;
  homeShootout?: number | string | null;
  awayShootout?: number | string | null;
}) {
  const statusType = {
    state: opts.state ?? "post",
    completed: opts.completed ?? true,
    description: "Status",
  };
  return {
    id: opts.id,
    date: opts.date,
    competitions: [
      {
        date: opts.date,
        venue: { fullName: "Estadio Azteca" },
        status: { type: statusType },
        competitors: [
          {
            homeAway: "home",
            winner: opts.homeWinner ?? false,
            score: opts.homeScore ?? null,
            // Only attach shootoutScore when a shootout occurred, mirroring
            // ESPN (the field is absent from regular-time results).
            ...(opts.homeShootout != null
              ? { shootoutScore: opts.homeShootout }
              : {}),
            team: {
              id: `t-${opts.homeAbbr}`,
              displayName: opts.homeName,
              shortDisplayName: opts.homeName,
              abbreviation: opts.homeAbbr,
              logos: [{ href: `https://logos.example/${opts.homeAbbr}.png` }],
            },
          },
          {
            homeAway: "away",
            winner: opts.awayWinner ?? false,
            score: opts.awayScore ?? null,
            ...(opts.awayShootout != null
              ? { shootoutScore: opts.awayShootout }
              : {}),
            team: {
              id: `t-${opts.awayAbbr}`,
              displayName: opts.awayName,
              shortDisplayName: opts.awayName,
              abbreviation: opts.awayAbbr,
              logos: [{ href: `https://logos.example/${opts.awayAbbr}.png` }],
            },
          },
        ],
      },
    ],
    status: { type: statusType },
  };
}

function makeLeader(opts: {
  id: string;
  name: string;
  teamName: string;
  teamAbbr: string;
  value: number;
}) {
  return {
    displayValue: `Matches: 5, Value: ${opts.value}`,
    value: opts.value,
    athlete: {
      id: opts.id,
      displayName: opts.name,
      shortName: opts.name,
      jersey: "10",
      team: {
        id: `team-${opts.teamAbbr}`,
        name: opts.teamName,
        displayName: opts.teamName,
        abbreviation: opts.teamAbbr,
      },
    },
  };
}

/** ESPN /statistics shape: a two-entry `stats` array of leader categories. */
function makeStatistics(opts: {
  goals?: Parameters<typeof makeLeader>[0][];
  assists?: Parameters<typeof makeLeader>[0][];
} = {}) {
  return {
    stats: [
      {
        name: "goalsLeaders",
        displayName: "Goals",
        leaders: (opts.goals ?? []).map(makeLeader),
      },
      {
        name: "assistsLeaders",
        displayName: "Assists",
        leaders: (opts.assists ?? []).map(makeLeader),
      },
    ],
  };
}

/**
 * Route fetch() by URL. The scoreboard is paged across the tournament window in
 * ~10-day chunks; this mock returns the group-stage events only for the page
 * covering June 11 and empty events for every other page. The /statistics
 * endpoint defaults to no leaders (empty scorers).
 */
function mockFetch(opts: {
  standings?: unknown;
  events?: ReturnType<typeof makeEvent>[];
  eventsWindowStart?: string; // YYYYMMDD that the events page begins with
  statistics?: unknown;
} = {}) {
  const standings = opts.standings ?? makeStandingsResponse();
  const statistics = opts.statistics ?? makeStatistics();
  const events = opts.events ?? [
    // Group-stage matches (dates well before the 2026-06-28 R32 boundary).
    makeEvent({
      id: "evt-1",
      date: "2026-06-11T18:00:00Z",
      homeName: "Mexico",
      homeAbbr: "MEX",
      awayName: "Canada",
      awayAbbr: "CAN",
      homeScore: 2,
      awayScore: 0,
      homeWinner: true,
    }),
    makeEvent({
      id: "evt-2",
      date: "2026-06-12T18:00:00Z",
      homeName: "United States",
      homeAbbr: "USA",
      awayName: "Brazil",
      awayAbbr: "BRA",
      state: "pre",
      completed: false,
    }),
  ];
  const windowStart = opts.eventsWindowStart ?? "20260611";

  return jest
    .spyOn(global, "fetch")
    .mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/standings")) {
        return Promise.resolve(jsonResponse(standings));
      }
      if (url.includes("/statistics")) {
        return Promise.resolve(jsonResponse(statistics));
      }
      if (url.includes("/scoreboard")) {
        // Only the page whose range starts on the events window carries events.
        if (url.includes(`dates=${windowStart}`)) {
          return Promise.resolve(jsonResponse({ events }));
        }
        return Promise.resolve(jsonResponse({ events: [] }));
      }
      return Promise.resolve(jsonResponse({}));
    });
}

describe("classifyStageByDate", () => {
  it("classifies dates before the Round of 32 boundary as the group stage", () => {
    expect(classifyStageByDate("2026-06-11T18:00:00Z")).toEqual({
      stage: "Group stage",
      group: null,
      knockout: null,
    });
    expect(classifyStageByDate("2026-06-27T23:00:00Z").stage).toBe(
      "Group stage"
    );
  });

  it("classifies each knockout window by kickoff date", () => {
    const round32 = classifyStageByDate("2026-06-28T18:00:00Z");
    expect(round32.stage).toBe("Round of 32");
    expect(round32.knockout).toEqual({
      id: "round-of-32",
      name: "Round of 32",
      order: 0,
    });

    expect(classifyStageByDate("2026-07-04T18:00:00Z").knockout?.id).toBe(
      "round-of-16"
    );
    expect(classifyStageByDate("2026-07-08T18:00:00Z").knockout?.id).toBe(
      "quarterfinals"
    );
    expect(classifyStageByDate("2026-07-13T18:00:00Z").knockout?.id).toBe(
      "semifinals"
    );
    expect(classifyStageByDate("2026-07-17T18:00:00Z").knockout?.id).toBe(
      "third-place"
    );
    expect(classifyStageByDate("2026-07-19T18:00:00Z").knockout).toEqual({
      id: "final",
      name: "Final",
      order: 5,
    });
  });

  it("picks the latest matching window for dates after the final boundary", () => {
    expect(classifyStageByDate("2026-08-01T00:00:00Z").knockout?.id).toBe(
      "final"
    );
  });

  it("falls back to the group stage for missing or unparseable dates", () => {
    expect(classifyStageByDate(null).stage).toBe("Group stage");
    expect(classifyStageByDate(undefined).stage).toBe("Group stage");
    expect(classifyStageByDate("not-a-date").stage).toBe("Group stage");
  });
});

describe("buildFixture", () => {
  it("captures penalty shootout scores for a knockout tie level after regulation", () => {
    // A Round-of-32 tie level at 1-1 after regulation, decided 4-2 on
    // penalties. ESPN flags the shootout winner via the competitor `winner`
    // flag and reports each side's `shootoutScore`.
    const fixture = buildFixture(
      makeEvent({
        id: "evt-pens",
        date: "2026-06-28T18:00:00Z",
        homeName: "Spain",
        homeAbbr: "ESP",
        awayName: "Portugal",
        awayAbbr: "POR",
        homeScore: 1,
        awayScore: 1,
        homeWinner: true,
        homeShootout: 4,
        awayShootout: 2,
      })
    );

    expect(fixture).not.toBeNull();
    // Regulation score and the real winner are preserved.
    expect(fixture?.score.winner).toBe("HOME_TEAM");
    expect(fixture?.score.home).toBe(1);
    expect(fixture?.score.away).toBe(1);
    // The shootout result is threaded through so the UI can render
    // "1-1 (4-2 pens)" instead of a bare draw with a winner.
    expect(fixture?.score.shootoutHome).toBe(4);
    expect(fixture?.score.shootoutAway).toBe(2);
  });

  it("takes the winner from the shootout when the feed flags neither side", () => {
    const fixture = buildFixture(
      makeEvent({
        id: "evt-pens-unflagged",
        date: "2026-06-28T18:00:00Z",
        homeName: "Spain",
        homeAbbr: "ESP",
        awayName: "Portugal",
        awayAbbr: "POR",
        homeScore: 1,
        awayScore: 1,
        homeShootout: 2,
        awayShootout: 4,
      })
    );

    expect(fixture?.score.winner).toBe("AWAY_TEAM");
  });

  it("omits shootout fields for a regular-time result", () => {
    const fixture = buildFixture(
      makeEvent({
        id: "evt-reg",
        date: "2026-06-11T18:00:00Z",
        homeName: "Mexico",
        homeAbbr: "MEX",
        awayName: "Canada",
        awayAbbr: "CAN",
        homeScore: 2,
        awayScore: 0,
        homeWinner: true,
      })
    );

    expect(fixture?.score).toEqual({ winner: "HOME_TEAM", home: 2, away: 0 });
  });
});

describe("buildWorldCupSnapshotData", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("builds groups, standings, fixtures, and carries the stable tournament block", async () => {
    mockFetch();

    const snapshot = await buildWorldCupSnapshotData();

    // Stable pre-confirmed facts carried forward from the seed.
    expect(snapshot.tournament.name).toBe("2026 FIFA World Cup");
    expect(snapshot.tournament.hosts).toEqual(
      expect.arrayContaining(["Mexico", "United States", "Canada"])
    );
    expect(snapshot.tournament.startDate).toBe("2026-06-11");
    expect(snapshot.tournament.endDate).toBe("2026-07-19");
    expect(snapshot.tournament.teamCount).toBe(48);
    expect(snapshot.tournament.groupCount).toBe(12);
    expect(snapshot.tournament.venues.length).toBeGreaterThan(0);
    expect(typeof snapshot.tournament.generatedAt).toBe("string");

    // Groups populate from the standings response, sorted by letter.
    expect(snapshot.groups.map((g) => g.letter)).toEqual(["A", "B"]);
    const groupA = snapshot.groups.find((g) => g.letter === "A");
    expect(groupA?.name).toBe("Group A");
    expect(groupA?.standings.map((row) => row.name)).toEqual([
      "Mexico",
      "Canada",
    ]);

    // Standing rows derive played/points from W/D/L.
    const mexico = groupA?.standings.find((row) => row.name === "Mexico");
    expect(mexico?.played).toBe(1);
    expect(mexico?.points).toBe(3);
    expect(mexico?.goalDifference).toBe(2);
    expect(mexico?.code).toBe("MEX");

    // Team options are derived and selectable.
    expect(snapshot.teamOptions.length).toBeGreaterThanOrEqual(4);
    const usOption = snapshot.teamOptions.find((t) => t.code === "USA");
    expect(usOption?.group).toBe("B");

    // Fixtures parsed: a finished result and a scheduled match.
    const finished = snapshot.recentFixtures.find((f) => f.id === "evt-1");
    expect(finished?.status).toBe("FINISHED");
    expect(finished?.score).toEqual({ winner: "HOME_TEAM", home: 2, away: 0 });
    expect(finished?.stage).toBe("Group stage");

    const upcoming = snapshot.upcomingFixtures.find((f) => f.id === "evt-2");
    expect(upcoming?.status).toBe("SCHEDULED");

    // Per-team snapshots keyed by team slug.
    expect(snapshot.teamSnapshots["mexico"]).toBeDefined();
    expect(snapshot.teamSnapshots["mexico"].recentFixtures.length).toBe(1);

    // Scorers stay empty (no lineup source wired in).
    expect(snapshot.scorers).toEqual([]);
  });

  it("assigns the group letter to group-stage fixtures by team membership", async () => {
    mockFetch();
    const snapshot = await buildWorldCupSnapshotData();
    const finished = snapshot.recentFixtures.find((f) => f.id === "evt-1");
    expect(finished?.group).toBe("A");
  });

  it("derives recent form for a team that has played", async () => {
    mockFetch();
    const snapshot = await buildWorldCupSnapshotData();
    const mexico = snapshot.teamSnapshots["mexico"];
    expect(mexico.form.sequence).toEqual(["W"]);
    expect(mexico.form.wins).toBe(1);
    expect(mexico.form.goalsFor).toBe(2);
    expect(mexico.form.goalsAgainst).toBe(0);
  });

  it("throws (keeping the existing snapshot) when no fixtures come back", async () => {
    mockFetch({ events: [] });
    await expect(buildWorldCupSnapshotData()).rejects.toThrow(
      /no teams, no fixtures, or no group standings/i
    );
  });

  it("throws when standings have no usable groups and there are no fixtures", async () => {
    mockFetch({ standings: { children: [] }, events: [] });
    await expect(buildWorldCupSnapshotData()).rejects.toThrow(
      /no teams, no fixtures, or no group standings/i
    );
  });

  it("throws rather than wipe committed group tables when standings come back empty", async () => {
    // HTTP 200 with children: [] is the shape an ESPN standings outage takes.
    // Fixtures are healthy here, so the team-options arm of the guard cannot
    // fire: teamOptionById is repopulated from group-stage fixtures. Without the
    // groups arm this committed groups: [] over all 12 real group tables.
    mockFetch({ standings: { children: [] } });
    await expect(buildWorldCupSnapshotData()).rejects.toThrow(
      /no group standings/i
    );
  });

  it("still builds with fixture-derived team options when the seed has no groups either", async () => {
    // The legitimate pre-tournament state: ESPN has published no standings yet
    // and the committed seed has none, so there is nothing to protect and the
    // build must not throw.
    jest.resetModules();
    const { worldCupSnapshot: realSeed } = await import(
      "@/data/worldCupSnapshot"
    );
    jest.doMock("@/data/worldCupSnapshot", () => ({
      worldCupSnapshot: { ...realSeed, groups: [] },
    }));

    try {
      mockFetch({ standings: { children: [] } });
      const { buildWorldCupSnapshotData: build } = await import(
        "../worldCupData"
      );
      const snapshot = await build();
      expect(snapshot.groups).toEqual([]);
      // Team options still populate from the group-stage fixtures.
      expect(snapshot.teamOptions.length).toBeGreaterThanOrEqual(4);
      expect(snapshot.teamOptions.some((t) => t.code === "MEX")).toBe(true);
    } finally {
      jest.dontMock("@/data/worldCupSnapshot");
      jest.resetModules();
    }
  });

  it("classifies a knockout fixture into its round", async () => {
    const events = [
      makeEvent({
        id: "evt-group",
        date: "2026-06-11T18:00:00Z",
        homeName: "Mexico",
        homeAbbr: "MEX",
        awayName: "Canada",
        awayAbbr: "CAN",
        homeScore: 2,
        awayScore: 0,
        homeWinner: true,
      }),
      makeEvent({
        id: "evt-final",
        date: "2026-07-19T19:00:00Z",
        homeName: "Argentina",
        homeAbbr: "ARG",
        awayName: "France",
        awayAbbr: "FRA",
        state: "pre",
        completed: false,
      }),
    ];
    // The final lands in a later scoreboard page; route both windows.
    jest
      .spyOn(global, "fetch")
      .mockImplementation((input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/standings")) {
          return Promise.resolve(jsonResponse(makeStandingsResponse()));
        }
        if (url.includes("/scoreboard")) {
          if (url.includes("dates=20260611")) {
            return Promise.resolve(jsonResponse({ events: [events[0]] }));
          }
          // The final is on 2026-07-19; surface it on any page covering July.
          if (url.includes("dates=202607")) {
            return Promise.resolve(jsonResponse({ events: [events[1]] }));
          }
          return Promise.resolve(jsonResponse({ events: [] }));
        }
        return Promise.resolve(jsonResponse({}));
      });

    const snapshot = await buildWorldCupSnapshotData();
    const finalRound = snapshot.knockout.find((r) => r.id === "final");
    expect(finalRound).toBeDefined();
    expect(finalRound?.fixtures.some((f) => f.id === "evt-final")).toBe(true);
  });
});

describe("World Cup fixture outcomes", () => {
  const matchup = {
    id: "test-match", date: "2026-06-28T18:00:00Z",
    homeName: "Spain", homeAbbr: "ESP", awayName: "Portugal", awayAbbr: "POR",
  };

  it.each(["home", "away"])("rejects a fixture with only the %s competitor", (side) => {
    const event = makeEvent(matchup);
    const competition = event.competitions[0];
    competition.competitors = competition.competitors.filter((team) => team.homeAway === side);
    expect(buildFixture(event)).toBeNull();
  });

  it("rejects two competitors claiming the same side", () => {
    const event = makeEvent(matchup);
    event.competitions[0].competitors[1].homeAway = "home";
    expect(buildFixture(event)).toBeNull();
  });

  it.each([
    ["", "", "ESP", "POR"],
    ["away", "", "POR", "ESP"],
    ["", "home", "POR", "ESP"],
  ])("fills missing sides for labels '%s' and '%s' without reusing a team", (first, second, home, away) => {
    const event = makeEvent(matchup);
    const sides = event.competitions[0].competitors;
    sides[0].homeAway = first;
    sides[1].homeAway = second;
    expect(buildFixture(event)).toMatchObject({
      homeTeam: { code: home },
      awayTeam: { code: away },
    });
  });

  it("uses home and away labels when the provider reverses the teams", () => {
    const event = makeEvent({ ...matchup, homeScore: 1, awayScore: 1, awayWinner: true });
    event.competitions[0].competitors.reverse();
    expect(buildFixture(event)).toMatchObject({
      homeTeam: { code: "ESP" }, awayTeam: { code: "POR" },
      score: { home: 1, away: 1, winner: "AWAY_TEAM" },
    });
  });

  it.each([
    ["pre", "SCHEDULED"], ["in", "IN_PLAY"],
  ] as const)("does not declare a winner from a provisional %s feed", (state, status) => {
    const event = makeEvent({ ...matchup, state, completed: false, homeScore: 3, awayScore: 0, homeWinner: true });
    expect(buildFixture(event)).toMatchObject({ status, score: { winner: null } });
  });

  it.each([
    [0, 0, "DRAW"], [2, 1, "HOME_TEAM"], [0, 1, "AWAY_TEAM"], [null, 0, null],
  ] as const)("infers the result from %s to %s only when both scores are present", (homeScore, awayScore, winner) => {
    const fixture = buildFixture(makeEvent({ ...matchup, homeScore, awayScore }));
    expect(fixture?.score).toEqual({ home: homeScore, away: awayScore, winner });
  });

  it.each(["  ", "TBD", -1, 1.5, NaN])("does not infer a result from an invalid score %p", (homeScore) => {
    const fixture = buildFixture(makeEvent({ ...matchup, homeScore, awayScore: "0" }));
    expect(fixture?.score).toEqual({ home: null, away: 0, winner: null });
  });

  it("omits placeholder penalties while preserving string scores", () => {
    const fixture = buildFixture(makeEvent({
      ...matchup, homeScore: " 2 ", awayScore: "2", homeShootout: "", awayShootout: "—",
    }));
    expect(fixture?.score).toEqual({ home: 2, away: 2, winner: "DRAW" });
  });

  it("distinguishes a shootout shutout from missing penalty data", () => {
    const fixture = buildFixture(makeEvent({
      ...matchup, homeScore: 0, awayScore: 0, homeShootout: 0, awayShootout: 3,
    }));
    expect(fixture?.score).toEqual({ home: 0, away: 0, shootoutHome: 0, shootoutAway: 3, winner: "AWAY_TEAM" });
  });
});
