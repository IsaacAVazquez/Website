/**
 * @jest-environment node
 */
import {
  FANTASY_TRADE_IN_SEASON_MODEL_VERSION,
  FANTASY_TRADE_IN_SEASON_WARNING,
  FANTASY_TRADE_MODEL_VERSION,
  buildInSeasonTradeBoard,
  evaluateFantasyTrade,
  type FantasyTradeEvaluationInput,
  type FantasyTradeLeagueSettings,
} from "@/lib/fantasyTrade";
import type { FantasySnapshot } from "@/lib/fantasy";
import type { FantasyWeeklyPlayer } from "@/lib/fantasyWeeklySnapshot";
import type { Player } from "@/types";

const NOW = new Date("2026-08-10T12:00:00.000Z");
const SOURCE_DATE = "2026-08-09T12:00:00.000Z";
const POSITIONS = ["QB", "RB", "WR", "TE", "K", "DST"] as const;

function makePlayer(
  position: (typeof POSITIONS)[number],
  index: number,
  rank: number
): Player {
  return {
    id: `${position}-${index}`,
    name: `${position} ${index}`,
    team: "SF",
    position,
    averageRank: rank,
    rankEcr: rank,
    rankAverage: rank,
    standardDeviation: 1,
    minRank: Math.max(1, rank - 2),
    maxRank: rank + 2,
    positionRank: index,
    tier: Math.ceil(index / 12),
    adp: rank,
    adpHigh: Math.max(1, rank - 4),
    adpLow: rank + 4,
    adpStandardDeviation: 1,
    adpTimesDrafted: 100,
    lastUpdated: SOURCE_DATE,
  };
}

function buildSnapshot(): FantasySnapshot {
  const overall: Player[] = [];
  let rank = 1;
  for (let index = 1; index <= 100; index += 1) {
    for (const position of POSITIONS) {
      overall.push(makePlayer(position, index, rank));
      rank += 1;
    }
  }
  overall.push({
    ...makePlayer("RB", 101, 20),
    id: "RB-twin-a",
    name: "RB Twin A",
  });
  overall.push({
    ...makePlayer("RB", 102, 20),
    id: "RB-twin-b",
    name: "RB Twin B",
  });

  const positions = {
    QB: overall.filter((player) => player.position === "QB"),
    RB: overall.filter((player) => player.position === "RB"),
    WR: overall.filter((player) => player.position === "WR"),
    TE: overall.filter((player) => player.position === "TE"),
    K: overall.filter((player) => player.position === "K"),
    DST: overall.filter((player) => player.position === "DST"),
    FLEX: overall.filter((player) => ["RB", "WR", "TE"].includes(player.position)),
  };
  const metadata = {
    available: true,
    sourceKind: "position_consensus" as const,
    rangeKind: "position" as const,
    playerCount: 100,
    updatedAt: SOURCE_DATE,
  };

  return {
    schemaVersion: 7,
    season: 2026,
    week: 0,
    generatedAt: SOURCE_DATE,
    upstreamUpdatedAt: SOURCE_DATE,
    scoringFormat: "PPR",
    source: "Test consensus",
    adpSource: {
      provider: "Test market",
      url: "https://example.com/adp",
      asOf: SOURCE_DATE,
      sampleSize: 10_000,
      matchedCount: overall.length,
    },
    vorpSource: null,
    vorpRankings: {},
    overall,
    positions,
    sliceMetadata: {
      overall: {
        ...metadata,
        sourceKind: "overall_consensus",
        rangeKind: "overall",
        playerCount: overall.length,
      },
      qb: metadata,
      rb: metadata,
      wr: metadata,
      te: metadata,
      flex: {
        ...metadata,
        sourceKind: "derived_flex",
        rangeKind: "overall",
        playerCount: positions.FLEX.length,
      },
      k: metadata,
      dst: metadata,
    },
  };
}

const LEAGUE: FantasyTradeLeagueSettings = {
  scoring: "ppr",
  teams: 8,
  rosterSize: 13,
  lineup: { QB: 1, RB: 1, WR: 1, TE: 1, FLEX: 1, K: 0, DST: 0 },
};

function input(
  sideA: readonly string[],
  sideB: readonly string[],
  overrides: Partial<FantasyTradeEvaluationInput> = {}
): FantasyTradeEvaluationInput {
  return {
    snapshot: buildSnapshot(),
    league: LEAGUE,
    sideA: { playerIds: sideA },
    sideB: { playerIds: sideB },
    now: NOW,
    ...overrides,
  };
}

function replaceOverallPlayer(
  snapshot: FantasySnapshot,
  playerId: string,
  changes: Partial<Player>
): FantasySnapshot {
  return {
    ...snapshot,
    overall: snapshot.overall.map((player) =>
      player.id === playerId ? { ...player, ...changes } : player
    ),
  };
}

describe("evaluateFantasyTrade", () => {
  it("returns a balanced result for equal evidence and exposes the versioned contract", () => {
    const result = evaluateFantasyTrade(input(["RB-twin-a"], ["RB-twin-b"]));

    expect(result.modelVersion).toBe(FANTASY_TRADE_MODEL_VERSION);
    expect(result.scope).toBe("preseason-one-qb-redraft");
    expect(result.coverage).toBe("supported");
    expect(result.verdict).toBe("balanced");
    expect(result.relativeGap).toBe(0);
    expect(result.sideA.value).toBe(result.sideB.value);
  });

  it("gives scarce players more value in deeper leagues", () => {
    const shallow = evaluateFantasyTrade(input(["QB-8"], ["RB-8"]));
    const deep = evaluateFantasyTrade(
      input(["QB-8"], ["RB-8"], {
        league: { ...LEAGUE, teams: 16 },
      })
    );

    expect(deep.sideA.players[0].blendedValue).toBeGreaterThan(
      shallow.sideA.players[0].blendedValue as number
    );
  });

  it("raises wide-receiver value when the lineup starts more receivers and flexes", () => {
    const shallow = evaluateFantasyTrade(
      input(["WR-20"], ["RB-20"], {
        league: {
          ...LEAGUE,
          lineup: { QB: 1, RB: 3, WR: 1, TE: 1, FLEX: 0, K: 0, DST: 0 },
        },
      })
    );
    const receiverHeavy = evaluateFantasyTrade(
      input(["WR-20"], ["RB-20"], {
        league: {
          ...LEAGUE,
          lineup: { QB: 1, RB: 1, WR: 4, TE: 1, FLEX: 2, K: 0, DST: 0 },
        },
      })
    );

    expect(receiverHeavy.sideA.players[0].expertValue).toBeGreaterThan(
      shallow.sideA.players[0].expertValue as number
    );
  });

  it("separates expert and reliable current-market values", () => {
    const result = evaluateFantasyTrade(input(["RB-1"], ["RB-10"]));
    const player = result.sideA.players[0];

    expect(player.expertValue).not.toBeNull();
    expect(player.marketValue).not.toBeNull();
    expect(player.blendedValue).not.toBeNull();
    expect(player.marketReliability).toBeGreaterThan(0);
    expect(result.sideA.marketPlayerCount).toBe(1);
  });

  it("withholds the verdict when any selected player lacks reliable market coverage", () => {
    const snapshot = replaceOverallPlayer(buildSnapshot(), "RB-1", {
      adpTimesDrafted: 19,
    });
    const result = evaluateFantasyTrade(
      input(["RB-1"], ["RB-10"], { snapshot })
    );

    expect(result.sideA.players[0].expertValue).not.toBeNull();
    expect(result.sideA.players[0].marketValue).toBeNull();
    expect(result.sideA.players[0].coverage).toBe("limited");
    expect(result.coverage).toBe("insufficient");
    expect(result.verdict).toBe("insufficient");
    expect(result.relativeGap).toBeNull();
  });

  it("withholds the verdict for a stale market while retaining expert explanation", () => {
    const snapshot = buildSnapshot();
    snapshot.adpSource = {
      ...snapshot.adpSource!,
      asOf: "2026-08-01T00:00:00.000Z",
    };
    const result = evaluateFantasyTrade(
      input(["RB-1"], ["RB-10"], { snapshot })
    );

    expect(result.sources.market.usable).toBe(false);
    expect(result.sideA.players[0].expertValue).not.toBeNull();
    expect(result.sideA.players[0].marketValue).toBeNull();
    expect(result.coverage).toBe("insufficient");
    expect(result.verdict).toBe("insufficient");
    expect(result.relativeGap).toBeNull();
  });

  it("fails closed when the expert board is stale", () => {
    const snapshot = buildSnapshot();
    snapshot.upstreamUpdatedAt = "2026-08-01T00:00:00.000Z";
    const result = evaluateFantasyTrade(
      input(["RB-1"], ["RB-10"], { snapshot })
    );

    expect(result.coverage).toBe("insufficient");
    expect(result.verdict).toBe("insufficient");
    expect(result.relativeGap).toBeNull();
  });

  it("prices only overall-board players", () => {
    const snapshot = buildSnapshot();
    snapshot.positions.RB.push({
      ...makePlayer("RB", 500, 1),
      id: "position-only",
    });
    const result = evaluateFantasyTrade(
      input(["position-only"], ["RB-10"], { snapshot })
    );

    expect(result.sideA.players[0].expertValue).toBeNull();
    expect(result.coverage).toBe("insufficient");
    expect(result.verdict).toBe("insufficient");
  });

  it("limits unequal quick-mode packages and states the replacement assumption", () => {
    const result = evaluateFantasyTrade(
      input(["RB-1"], ["RB-10", "WR-10"])
    );

    expect(result.coverage).toBe("limited");
    expect(result.verdict).not.toMatch(/^clear-edge/);
    expect(result.warnings.join(" ")).toContain("replacement-level asset worth zero");
  });

  it("widens its sensitivity range when source spreads grow", () => {
    const narrow = evaluateFantasyTrade(input(["RB-3"], ["WR-3"]));
    const snapshot = replaceOverallPlayer(buildSnapshot(), "RB-3", {
      standardDeviation: 20,
      adpStandardDeviation: 20,
    });
    const wide = evaluateFantasyTrade(
      input(["RB-3"], ["WR-3"], { snapshot })
    );
    const narrowRange = narrow.sideA.players[0].range!;
    const wideRange = wide.sideA.players[0].range!;

    expect(wideRange.high - wideRange.low).toBeGreaterThan(
      narrowRange.high - narrowRange.low
    );
  });

  it("issues a clear edge only when supported ranges do not overlap", () => {
    const result = evaluateFantasyTrade(input(["RB-1"], ["RB-30"]));

    expect(result.coverage).toBe("supported");
    expect(result.rangesOverlap).toBe(false);
    expect(result.verdict).toBe("clear-edge-side-a");
    expect(result.winner).toBe("side-a");
  });

  it("holds a supported deal past the clear-edge gap to a lean while the ranges overlap", () => {
    let snapshot = buildSnapshot();
    for (const id of ["RB-10", "RB-14"]) {
      snapshot = replaceOverallPlayer(snapshot, id, { standardDeviation: 12, adpStandardDeviation: 12 });
    }
    const result = evaluateFantasyTrade(input(["RB-10"], ["RB-14"], { snapshot }));

    expect(result.coverage).toBe("supported");
    expect(result.relativeGap).toBeGreaterThanOrEqual(0.15);
    expect(result.rangesOverlap).toBe(true);
    expect(result.verdict).toBe("leans-side-a");
  });

  describe("from Week 1", () => {
    // 2026 opens Wednesday September 9. The provider kept stamping the
    // mock-draft feed after kickoff, so these pin the season boundary with a
    // market that is still current by the four-day daily-refresh window.
    const IN_SEASON_NOW = new Date("2026-09-11T12:00:00.000Z");
    const DAY_BEFORE_KICKOFF = new Date("2026-09-08T12:00:00.000Z");

    function inSeasonSnapshot(
      marketAsOf = "2026-09-10T00:00:00.000Z",
      expertAsOf = "2026-09-10T00:19:00.000Z"
    ): FantasySnapshot {
      const snapshot = buildSnapshot();
      snapshot.upstreamUpdatedAt = expertAsOf;
      snapshot.adpSource = { ...snapshot.adpSource!, asOf: marketAsOf };
      return snapshot;
    }

    it("keeps pricing a current feed but caps coverage at limited so no clear edge is issued", () => {
      const result = evaluateFantasyTrade(
        input(["RB-1"], ["RB-30"], { snapshot: inSeasonSnapshot(), now: IN_SEASON_NOW })
      );

      expect(result.sources.market.usable).toBe(true);
      expect(result.warnings).toContain(FANTASY_TRADE_IN_SEASON_WARNING);
      expect(result.coverage).toBe("limited");
      expect(result.verdict).toBe("leans-side-a");
      expect(result.winner).toBe("side-a");
      expect(result.relativeGap).not.toBeNull();
    });

    it("still calls a balanced deal balanced", () => {
      const result = evaluateFantasyTrade(
        input(["RB-twin-a"], ["RB-twin-b"], { snapshot: inSeasonSnapshot(), now: IN_SEASON_NOW })
      );

      expect(result.coverage).toBe("limited");
      expect(result.verdict).toBe("balanced");
    });

    it("issues a clear edge the day before kickoff with the same inputs", () => {
      const result = evaluateFantasyTrade(
        input(["RB-1"], ["RB-30"], {
          snapshot: inSeasonSnapshot("2026-09-07T00:00:00.000Z", "2026-09-07T00:19:00.000Z"),
          now: DAY_BEFORE_KICKOFF,
        })
      );

      expect(result.warnings).not.toContain(FANTASY_TRADE_IN_SEASON_WARNING);
      expect(result.coverage).toBe("supported");
      expect(result.verdict).toBe("clear-edge-side-a");
    });

    it("withholds on the stale feed alone once the market stops updating", () => {
      const result = evaluateFantasyTrade(
        input(["RB-1"], ["RB-30"], {
          snapshot: inSeasonSnapshot("2026-09-05T00:00:00.000Z"),
          now: IN_SEASON_NOW,
        })
      );

      expect(result.sources.market.usable).toBe(false);
      expect(result.coverage).toBe("insufficient");
      expect(result.verdict).toBe("insufficient");
      expect(result.warnings).not.toContain(FANTASY_TRADE_IN_SEASON_WARNING);
      expect(result.warnings).toContain(
        "Current market ADP is unavailable, so the calculator cannot issue exact values or a trade verdict."
      );
    });
  });

  it("withholds the verdict when a side includes a position the league does not roster", () => {
    const result = evaluateFantasyTrade(input(["K-1"], ["DST-1"]));

    // An unrosterable player has no market in this league, so the evaluation
    // mirrors the dropped-player case instead of pricing him at zero and
    // issuing a "balanced" verdict.
    expect(result.sideA.players[0].blendedValue).toBeNull();
    expect(result.sideA.players[0].coverage).toBe("insufficient");
    expect(result.sideA.players[0].warnings).toContain(
      "K is not used in this league's roster settings."
    );
    expect(result.coverage).toBe("insufficient");
    expect(result.verdict).toBe("insufficient");
  });

  it.each([
    [{ teams: 9 }, /supports .* teams/],
    [{ rosterSize: 12 }, /roster sizes/],
    [{ lineup: { ...LEAGUE.lineup, WR: 5 } }, /lineup is outside/],
    [{ lineup: { QB: 1, RB: 3, WR: 4, TE: 2, FLEX: 3, K: 1, DST: 1 } }, /larger than the roster/],
  ] as const)("withholds a verdict for unsupported league settings %j", (settings, warning) => {
    // Simulate a restored league that bypassed the settings controls.
    const league = { ...LEAGUE, ...settings } as FantasyTradeLeagueSettings;
    const result = evaluateFantasyTrade(input(["RB-1"], ["RB-30"], { league }));
    expect(result).toMatchObject({
      coverage: "insufficient", verdict: "insufficient", winner: null, relativeGap: null,
    });
    expect(result.warnings.join(" ")).toMatch(warning);
  });

  it.each([
    [[], ["RB-1"]],
    [["RB-1"], []],
  ])("withholds a winner for an incomplete trade %j versus %j", (sideA, sideB) => {
    const result = evaluateFantasyTrade(input(sideA, sideB));
    expect(result).toMatchObject({ verdict: "insufficient", winner: null });
    expect(result.warnings.join(" ")).toContain("at least one player");
  });

  it("does not substitute position boards for a missing overall board", () => {
    const snapshot = { ...buildSnapshot(), overall: [] };
    const result = evaluateFantasyTrade(input(["RB-1"], ["RB-30"], { snapshot }));
    expect(result).toMatchObject({ verdict: "insufficient", winner: null });
    expect(result.warnings.join(" ")).toContain("no overall expert board");
  });

  it("limits the verdict when ADP is aging but still usable", () => {
    const snapshot = buildSnapshot();
    snapshot.adpSource = { ...snapshot.adpSource!, asOf: "2026-08-07T12:00:00.000Z" };
    const result = evaluateFantasyTrade(input(["RB-1"], ["RB-30"], { snapshot }));
    expect(result.sources.market).toMatchObject({ freshness: "aging", usable: true });
    expect(result.coverage).toBe("limited");
    expect(result.verdict).toBe("leans-side-a");
    expect(result.warnings.join(" ")).toContain("market ADP source is aging");
  });

  describe("ranking uncertainty", () => {
    function pricePlayer(changes: Partial<Player>) {
      const snapshot = replaceOverallPlayer(buildSnapshot(), "RB-3", changes);
      return evaluateFantasyTrade(input(["RB-3"], ["WR-3"], { snapshot })).sideA.players[0];
    }

    it("uses one quarter of each observed rank range when deviations are missing", () => {
      const inferred = pricePlayer({
        standardDeviation: undefined, minRank: 7, maxRank: 19,
        adpStandardDeviation: undefined, adpHigh: 6, adpLow: 22,
      });
      const reported = pricePlayer({ standardDeviation: 3, adpStandardDeviation: 4 });
      expect(inferred.coverage).toBe("supported");
      expect(inferred.range).toEqual(reported.range);
    });

    it("falls back to the distance between the average and consensus ranks", () => {
      const { expertRank } = pricePlayer({});
      const inferred = pricePlayer({
        standardDeviation: undefined, minRank: undefined, maxRank: undefined,
        rankAverage: expertRank! - 3,
      });
      expect(inferred.coverage).toBe("supported");
      expect(inferred.range).toEqual(pricePlayer({ standardDeviation: 3 }).range);
    });

    it("flags both missing spreads while retaining the point estimate", () => {
      const player = pricePlayer({
        standardDeviation: undefined, minRank: undefined, maxRank: undefined, rankAverage: undefined,
        adpStandardDeviation: undefined, adpHigh: undefined, adpLow: undefined,
      });
      expect(player.coverage).toBe("limited");
      expect(player.blendedValue).toBeGreaterThan(0);
      expect(player.range).toEqual({ low: player.blendedValue, high: player.blendedValue });
      expect(player.warnings.filter((warning) => warning.includes("usable spread"))).toHaveLength(2);
    });
  });

  it("rejects duplicate assets and scoring-mismatched snapshots", () => {
    const duplicate = evaluateFantasyTrade(input(["RB-1"], ["RB-1"]));
    expect(duplicate.coverage).toBe("insufficient");
    expect(duplicate.verdict).toBe("insufficient");

    const mismatch = evaluateFantasyTrade(
      input(["RB-1"], ["RB-10"], {
        league: { ...LEAGUE, scoring: "standard" },
      })
    );
    expect(mismatch.coverage).toBe("insufficient");
    expect(mismatch.verdict).toBe("insufficient");
  });

  describe("in season, on the rest-of-season board and this season's scoring", () => {
    // Week 6 of 2026. The draft board and its ADP are a month old, which would withhold every
    // verdict on the preseason basis.
    const WEEK_6 = new Date("2026-10-15T12:00:00.000Z");
    const ROS_AS_OF = "2026-10-14T12:00:00.000Z";

    function withScoring(snapshot: FantasySnapshot, games = 5, season = 2026, throughWeek = 5): FantasySnapshot {
      return {
        ...snapshot,
        upstreamUpdatedAt: "2026-09-10T00:19:00.000Z",
        adpSource: { ...snapshot.adpSource!, asOf: "2026-09-10T00:00:00.000Z" },
        overall: snapshot.overall.map((player) => {
          const average = 30 - (player.positionRank ?? 0) * 0.2;
          return {
            ...player,
            gameLog: { season, throughWeek, games, low: average - 2, median: average, average, high: average + 2 },
          };
        }),
      };
    }

    function restOfSeasonRows(snapshot: FantasySnapshot): FantasyWeeklyPlayer[] {
      return snapshot.overall.map((player) => ({
        id: player.id,
        name: player.name,
        team: player.team,
        position: player.position,
        rank: player.averageRank,
        rankAverage: player.averageRank,
        standardDeviation: 1,
        minRank: Math.max(1, player.averageRank - 2),
        maxRank: player.averageRank + 2,
      }));
    }

    function inSeasonInput(
      sideA: readonly string[],
      sideB: readonly string[],
      { snapshot = withScoring(buildSnapshot()), asOf = ROS_AS_OF, rows }: {
        snapshot?: FantasySnapshot;
        asOf?: string;
        rows?: FantasyWeeklyPlayer[];
      } = {}
    ): FantasyTradeEvaluationInput {
      return input(sideA, sideB, {
        snapshot,
        now: WEEK_6,
        restOfSeason: {
          players: rows ?? restOfSeasonRows(snapshot),
          source: {
            provider: "FantasyPros rest-of-season board",
            url: "https://www.fantasypros.com/nfl/rankings/ros-ppr-overall.php",
            asOf,
            expertCount: 5,
            playerCount: snapshot.overall.length,
          },
        },
      });
    }

    it("prices the rest of the season and can issue a clear edge again", () => {
      const result = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["RB-30"]));

      expect(result.basis).toBe("in-season");
      expect(result.modelVersion).toBe(FANTASY_TRADE_IN_SEASON_MODEL_VERSION);
      expect(result.scope).toBe("in-season-one-qb-redraft");
      expect(result.warnings).not.toContain(FANTASY_TRADE_IN_SEASON_WARNING);
      expect(result.coverage).toBe("supported");
      expect(result.verdict).toBe("clear-edge-side-a");
      expect(result.sources.expert).toMatchObject({ asOf: ROS_AS_OF, freshness: "fresh", expertCount: 5 });
      expect(result.sources.market).toMatchObject({
        provider: "2026 scoring through Week 5",
        usable: true,
      });
      expect(result.sideA.players[0].production).toEqual({ pointsPerGame: 29.8, games: 5 });
    });

    it("weights the scoring leg by games played", () => {
      const five = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["RB-30"]));
      const ten = evaluateFantasyTrade(
        inSeasonInput(["RB-1"], ["RB-30"], { snapshot: withScoring(buildSnapshot(), 10) })
      );
      expect(five.sideA.players[0].marketReliability).toBe(0.5);
      expect(ten.sideA.players[0].marketReliability).toBe(1);
    });

    it("ranks the scoring leg against each position's replacement level, not raw points", () => {
      // Every position scores the same points per game by depth. Without a FLEX
      // slot the top quarterback and the top running back are both one
      // starter-line above replacement and share the top ranks.
      const base = inSeasonInput(["QB-1"], ["RB-1"]);
      const noFlex = evaluateFantasyTrade({
        ...base,
        league: { ...base.league, lineup: { ...base.league.lineup, FLEX: 0 } },
      });
      const noFlexRanks = [noFlex.sideA.players[0].marketRank, noFlex.sideB.players[0].marketRank];
      expect(noFlexRanks.every((rank) => rank !== null && rank <= 4)).toBe(true);

      // With eight FLEX slots the RB, WR, and TE replacement lines sit deeper, so
      // the top players at those positions carry more points over replacement
      // than the top quarterback, who falls behind them but no further.
      const withFlex = evaluateFantasyTrade(base);
      expect(withFlex.sideB.players[0].marketRank).toBe(1);
      expect(withFlex.sideA.players[0].marketRank).toBe(9);
    });

    it("prices a player with no scoring log on the experts alone, at limited coverage", () => {
      const snapshot = withScoring(buildSnapshot());
      const noLog = {
        ...snapshot,
        overall: snapshot.overall.map(({ gameLog, ...player }) =>
          player.id === "RB-1" ? player : { ...player, gameLog }
        ),
      };
      const result = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["RB-30"], { snapshot: noLog }));

      expect(result.sideA.players[0].blendedValue).toBe(result.sideA.players[0].expertValue);
      expect(result.sideA.players[0].warnings).toContain(
        "This player has no 2026 scoring log of at least four games, so the experts price this player alone."
      );
      expect(result.coverage).toBe("limited");
      expect(result.verdict).toBe("leans-side-a");
    });

    it("prices a player under the four-game floor on the experts alone", () => {
      const snapshot = withScoring(buildSnapshot());
      const thin = {
        ...snapshot,
        overall: snapshot.overall.map((player) =>
          player.id === "RB-1" && player.gameLog ? { ...player, gameLog: { ...player.gameLog, games: 3 } } : player
        ),
      };
      const result = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["RB-30"], { snapshot: thin }));

      expect(result.sideA.players[0].production).toBeNull();
      expect(result.sideA.players[0].blendedValue).toBe(result.sideA.players[0].expertValue);
      expect(result.coverage).toBe("limited");
    });

    it("counts FLEX starters in the scoring leg's replacement level", () => {
      // Twelve teams, two RB slots and one FLEX: the twenty-fourth back is a
      // dedicated starter, so his points over replacement cannot be zero.
      const base = inSeasonInput(["RB-24"], ["RB-30"]);
      const withFlex = evaluateFantasyTrade(base);
      const noFlex = evaluateFantasyTrade({
        ...base,
        league: { ...base.league, lineup: { ...base.league.lineup, FLEX: 0 } },
      });
      expect(withFlex.sideA.players[0].replacementCutoffs.marketStarter).toBeGreaterThan(
        noFlex.sideA.players[0].replacementCutoffs.marketStarter!
      );
      expect(withFlex.sideA.players[0].marketValue).toBeGreaterThan(0);
    });

    it("treats a log with no throughWeek as no current scoring, so freshness and pricing agree", () => {
      const snapshot = withScoring(buildSnapshot());
      const noWeek = {
        ...snapshot,
        overall: snapshot.overall.map(({ gameLog, ...player }) =>
          gameLog ? { ...player, gameLog: { ...gameLog, throughWeek: undefined } } : player
        ),
      };
      const result = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["RB-30"], { snapshot: noWeek }));

      expect(result.sources.market.usable).toBe(false);
      expect(result.sources.market.freshness).toBe("stale");
      expect(result.sideA.players[0].production).toBeNull();
      expect(result.sideA.players[0].blendedValue).toBe(result.sideA.players[0].expertValue);
    });

    it("says the scoring log does not cover a kicker, with no four-game claim", () => {
      const scored = withScoring(buildSnapshot());
      const snapshot = {
        ...scored,
        overall: scored.overall.map(({ gameLog, ...player }) =>
          player.position === "K" ? player : { ...player, gameLog }
        ),
      };
      const base = inSeasonInput(["K-1"], ["K-2"], { snapshot });
      const result = evaluateFantasyTrade({
        ...base,
        league: { ...base.league, lineup: { ...base.league.lineup, K: 1 } },
      });

      expect(result.sideA.players[0].warnings).toEqual([
        "The scoring log does not cover kickers or team defenses, so the experts price this player alone.",
      ]);
      expect(result.sideA.players[0].blendedValue).toBe(result.sideA.players[0].expertValue);
      expect(result.coverage).toBe("limited");
    });

    it("still prices a log two weeks behind the calendar", () => {
      const result = evaluateFantasyTrade(
        inSeasonInput(["RB-1"], ["RB-30"], { snapshot: withScoring(buildSnapshot(), 5, 2026, 4) })
      );

      expect(result.sources.market).toMatchObject({ provider: "2026 scoring through Week 4", usable: true });
      expect(result.sideA.players[0].production).toEqual({ pointsPerGame: 29.8, games: 5 });
    });

    it("drops a log three weeks behind and says it stopped, not that the season has no scoring yet", () => {
      const result = evaluateFantasyTrade(
        inSeasonInput(["RB-1"], ["RB-30"], { snapshot: withScoring(buildSnapshot(), 5, 2026, 3) })
      );

      expect(result.sources.market).toMatchObject({
        provider: "2026 scoring stopped at Week 3",
        freshness: "stale",
        usable: false,
      });
      expect(result.sideA.players[0].production).toBeNull();
      expect(result.warnings).toContain(
        "The 2026 scoring log stopped at Week 3, so the experts price every player alone."
      );
    });

    it("ignores last season's scoring", () => {
      const result = evaluateFantasyTrade(
        inSeasonInput(["RB-1"], ["RB-30"], { snapshot: withScoring(buildSnapshot(), 17, 2025) })
      );
      expect(result.sideA.players[0].production).toBeNull();
      expect(result.sources.market.usable).toBe(false);
      expect(result.sources.market.provider).toBe("2026 scoring");
      expect(result.warnings).toContain(
        "No player has a current 2026 scoring log yet, so the experts price every player alone."
      );
      expect(result.coverage).toBe("limited");
    });

    it("reads aging after five days and withholds after eight", () => {
      const aging = evaluateFantasyTrade(
        inSeasonInput(["RB-1"], ["RB-30"], { asOf: "2026-10-09T12:00:00.000Z" })
      );
      expect(aging.sources.expert.freshness).toBe("aging");
      expect(aging.coverage).toBe("limited");

      const stale = evaluateFantasyTrade(
        inSeasonInput(["RB-1"], ["RB-30"], { asOf: "2026-10-06T12:00:00.000Z" })
      );
      expect(stale.coverage).toBe("insufficient");
      expect(stale.verdict).toBe("insufficient");
      expect(stale.warnings).toContain(
        "The rest-of-season expert board is stale, so the calculator cannot issue a trade verdict."
      );
    });

    it("withholds a player the rest-of-season board does not list", () => {
      const snapshot = withScoring(buildSnapshot());
      const rows = restOfSeasonRows(snapshot).filter((row) => row.id !== "RB-30");
      const result = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["RB-30"], { snapshot, rows }));
      // The draft board still lists the player, so the row and the warning carry the name.
      expect(result.sideB.players[0].name).toBe("RB 30");
      expect(result.sideB.players[0].warnings).toEqual(["RB 30 is not on the rest-of-season board."]);
      expect(result.verdict).toBe("insufficient");
    });

    it("never prints a stored id as a name when neither board lists the player", () => {
      const result = evaluateFantasyTrade(inSeasonInput(["RB-1"], ["fp-19788"]));
      expect(result.sideB.players[0].name).toBe("Unavailable player");
      expect(result.sideB.players[0].warnings).toEqual(["A selected player is not on the rest-of-season board."]);
    });
  });
});

describe("buildInSeasonTradeBoard", () => {
  it("takes the rest-of-season board and carries over only the bye week and scoring", () => {
    const draft = buildSnapshot().overall.slice(0, 2).map((player) => ({
      ...player,
      byeWeek: 9,
      gameLog: { season: 2026, throughWeek: 5, games: 5, low: 1, median: 2, average: 2, high: 3 },
    }));
    const board = buildInSeasonTradeBoard(draft, [
      { id: draft[1].id, name: "Second", team: "KC", position: "RB", rank: 1, rankAverage: 1.4, standardDeviation: 0.5 },
      { id: "fp-waiver", name: "Waiver Add", team: "NYJ", position: "WR", rank: 2 },
    ]);

    expect(board[0]).toEqual({
      id: draft[1].id,
      name: "Second",
      team: "KC",
      position: "RB",
      averageRank: 1,
      rankEcr: 1,
      rankAverage: 1.4,
      standardDeviation: 0.5,
      byeWeek: 9,
      gameLog: draft[1].gameLog,
    });
    expect(board[0]).not.toHaveProperty("adp");
    expect(board[1]).toEqual({
      id: "fp-waiver",
      name: "Waiver Add",
      team: "NYJ",
      position: "WR",
      averageRank: 2,
      rankEcr: 2,
    });
  });
});
