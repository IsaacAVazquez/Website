/**
 * @jest-environment node
 */
import { FANTASY_SNAPSHOT_SCHEMA_VERSION } from "@/lib/fantasy";
import {
  adpCoversTopBoard,
  buildFantasySnapshot,
  getNflRegularSeasonWeek,
  getSnapshotSeason,
} from "@/lib/fantasySnapshotBuilder";
import type { Player } from "@/types";
import { getFantasyOverallData } from "@/lib/fantasyPositionData";

const NFL_WEEKS = 18;

describe("getSnapshotSeason", () => {
  it("keeps the in-progress season through the January playoffs", () => {
    expect(getSnapshotSeason(new Date(Date.UTC(2027, 0, 6)))).toBe(2026); // championship week
    expect(getSnapshotSeason(new Date(Date.UTC(2027, 1, 10)))).toBe(2026); // post-Super Bowl
  });

  it("rolls to the new season in March", () => {
    expect(getSnapshotSeason(new Date(Date.UTC(2027, 2, 1)))).toBe(2027);
    expect(getSnapshotSeason(new Date(Date.UTC(2026, 8, 10)))).toBe(2026); // in-season
  });
});

describe("getNflRegularSeasonWeek", () => {
  it("reports week 0 during the offseason and before Week 1 kickoff", () => {
    expect(getNflRegularSeasonWeek(2026, new Date(Date.UTC(2026, 5, 8)))).toBe(0); // June
    expect(getNflRegularSeasonWeek(2026, new Date(Date.UTC(2026, 8, 1)))).toBe(0); // Sep 1, before kickoff
  });

  it("reports week 0 for the season-0 placeholder clients pass before the snapshot loads", () => {
    // Season 0 used to anchor to the year 1900 and report week 18, rendering
    // "Week 18 of the 0 season" on loading and error states.
    expect(getNflRegularSeasonWeek(0, new Date(Date.UTC(2026, 9, 1)))).toBe(0);
  });

  it("counts up through the regular season", () => {
    const earlyOctober = getNflRegularSeasonWeek(2026, new Date(Date.UTC(2026, 9, 1)));
    const lateNovember = getNflRegularSeasonWeek(2026, new Date(Date.UTC(2026, 10, 25)));

    expect(earlyOctober).toBeGreaterThanOrEqual(3);
    expect(earlyOctober).toBeLessThanOrEqual(6);
    expect(lateNovember).toBeGreaterThan(earlyOctober);
    expect(lateNovember).toBeLessThanOrEqual(NFL_WEEKS);
  });

  it("names the right week on every real 2026 week opener", () => {
    // Verified against nflverse games.csv, the same file src/lib/nflData.ts
    // downloads. 2026 opens Wednesday September 9 rather than the usual
    // Thursday, and week 12 opens Wednesday November 25, so a Thursday anchor
    // reported week 0 on opening day and week 11 on Thanksgiving week.
    const openers: Array<[string, number]> = [
      ["2026-09-09", 1],
      ["2026-09-17", 2],
      ["2026-09-24", 3],
      ["2026-10-01", 4],
      ["2026-11-19", 11],
      ["2026-11-25", 12],
      ["2026-12-03", 13],
      ["2026-12-31", 17],
    ];

    for (const [gameday, week] of openers) {
      expect(getNflRegularSeasonWeek(2026, new Date(`${gameday}T18:00:00.000Z`))).toBe(week);
    }
  });

  it("caps at the final regular-season week through the playoffs and offseason rollover", () => {
    expect(getNflRegularSeasonWeek(2026, new Date(Date.UTC(2026, 11, 25)))).toBeGreaterThanOrEqual(15); // late December
    expect(getNflRegularSeasonWeek(2026, new Date(Date.UTC(2027, 1, 1)))).toBe(NFL_WEEKS); // following February
  });
});

describe("fantasySnapshotBuilder", () => {
  it("publishes sourced overall and position availability for every scoring format", () => {
    for (const scoring of ["ppr", "half_ppr", "standard"] as const) {
      const snapshot = buildFantasySnapshot(scoring);

      expect(snapshot.schemaVersion).toBe(FANTASY_SNAPSHOT_SCHEMA_VERSION);
      expect(snapshot.upstreamUpdatedAt).toMatch(/^20\d{2}-/);
      expect(snapshot.sliceMetadata.overall.available).toBe(true);
      expect(snapshot.sliceMetadata.overall.sourceKind).toBe("overall_consensus");
      expect(snapshot.sliceMetadata.overall.rangeKind).toBe("overall");
      expect(snapshot.sliceMetadata.overall.updatedAt).toBe(snapshot.upstreamUpdatedAt);
      expect(snapshot.sliceMetadata.qb.available).toBe(true);
      expect(snapshot.sliceMetadata.rb.available).toBe(true);
      expect(snapshot.sliceMetadata.wr.available).toBe(true);
      expect(snapshot.sliceMetadata.te.available).toBe(true);
      expect(snapshot.sliceMetadata.flex.available).toBe(true);
      expect(snapshot.sliceMetadata.k.available).toBe(true);
      expect(snapshot.sliceMetadata.dst.available).toBe(true);
      expect(snapshot.positions.RB.length).toBeGreaterThan(50);
      expect(snapshot.positions.FLEX.length).toBeGreaterThan(100);
      // VORP is a fail-soft overlay: a degraded automated commit may carry
      // fewer sizes, so assert whatever the committed module published. The
      // steady state (all three sizes) is pinned by the synthetic test below.
      if (snapshot.vorpSource) {
        expect(snapshot.vorpSource.provider).toBe("FantasyPros projected VORP");
        expect(snapshot.vorpSource.asOf).toMatch(/^20\d{2}-/);
        const publishedSizes = Object.keys(snapshot.vorpSource.matchedCounts) as Array<
          "10" | "12" | "14"
        >;
        expect(publishedSizes.length).toBeGreaterThan(0);
        for (const teamSize of publishedSizes) {
          expect(snapshot.vorpRankings[teamSize]?.length).toBeGreaterThan(300);
          expect(snapshot.vorpSource.matchedCounts[teamSize]).toBe(
            snapshot.vorpRankings[teamSize]?.length
          );
          expect(snapshot.vorpRankings[teamSize]?.[0]).toMatchObject({
            rank: 1,
          });
          expect(snapshot.vorpRankings[teamSize]?.[0].value).toBeGreaterThan(0);
        }
      } else {
        expect(snapshot.vorpRankings).toEqual({});
      }
    }
  });

  it("marks qb, k, and dst as shared scoring-agnostic slices across formats", () => {
    const pprSnapshot = buildFantasySnapshot("ppr");
    const halfPprSnapshot = buildFantasySnapshot("half_ppr");
    const standardSnapshot = buildFantasySnapshot("standard");

    expect(pprSnapshot.sliceMetadata.qb.sourceKind).toBe("shared_position_consensus");
    expect(pprSnapshot.sliceMetadata.k.sourceKind).toBe("shared_position_consensus");
    expect(pprSnapshot.sliceMetadata.dst.sourceKind).toBe("shared_position_consensus");

    // The QB/K/DST consensus boards are scoring-agnostic, but two overlays are
    // matched per scoring format and legitimately differ between them: ADP, and
    // the prior season's points per game (a quarterback who caught a pass really
    // did score differently in PPR than in standard). Strip both to assert that
    // the consensus data underneath is shared.
    const withoutPerFormatOverlays = (players: Player[]) =>
      players.map(
        ({
          adp: _adp,
          adpHigh: _adpHigh,
          adpLow: _adpLow,
          adpStandardDeviation: _adpStandardDeviation,
          adpTimesDrafted: _adpTimesDrafted,
          gameLog: _gameLog,
          ...rest
        }) => rest
      );

    expect(withoutPerFormatOverlays(pprSnapshot.positions.QB)).toEqual(withoutPerFormatOverlays(halfPprSnapshot.positions.QB));
    expect(withoutPerFormatOverlays(pprSnapshot.positions.QB)).toEqual(withoutPerFormatOverlays(standardSnapshot.positions.QB));
    expect(withoutPerFormatOverlays(pprSnapshot.positions.K)).toEqual(withoutPerFormatOverlays(halfPprSnapshot.positions.K));
    expect(withoutPerFormatOverlays(pprSnapshot.positions.K)).toEqual(withoutPerFormatOverlays(standardSnapshot.positions.K));
    expect(withoutPerFormatOverlays(pprSnapshot.positions.DST)).toEqual(withoutPerFormatOverlays(halfPprSnapshot.positions.DST));
    expect(withoutPerFormatOverlays(pprSnapshot.positions.DST)).toEqual(withoutPerFormatOverlays(standardSnapshot.positions.DST));
  });

  it("keeps sourced position ranges and freshness metadata", () => {
    const snapshot = buildFantasySnapshot("standard");
    const topQuarterback = snapshot.positions.QB[0];

    expect(snapshot.sliceMetadata.qb.available).toBe(true);
    expect(snapshot.sliceMetadata.qb.rangeKind).toBe("position");
    expect(snapshot.sliceMetadata.qb.updatedAt).toMatch(/^20\d{2}-/);
    // The committed board is refreshed daily, so no player name is pinned here.
    expect(topQuarterback.name.length).toBeGreaterThan(0);
    expect(topQuarterback.positionRank).toBe(1);
    expect(Number(topQuarterback.minRank)).toBeGreaterThan(0);
    expect(Number(topQuarterback.maxRank)).toBeGreaterThanOrEqual(Number(topQuarterback.minRank));
  });

  it("never publishes synthetic player projections or expert rank arrays, and attaches sourced ADP and VORP", () => {
    // Consensus boards never expose synthetic projections or raw expert-rank
    // arrays. The committed ADP dataset is populated, so the top of the board
    // carries a matched adp reading and the snapshot discloses its ADP source.
    // (Per-player adp matching, including unmatched players carrying no adp, is
    // exercised against a mocked dataset below.)
    const snapshot = buildFantasySnapshot("ppr");
    const firstOverallPlayer = snapshot.overall[0];
    const firstPositionPlayer = snapshot.positions.RB[0];

    expect(firstOverallPlayer).toBeDefined();
    expect("projectedPoints" in firstOverallPlayer).toBe(false);
    expect("expertRanks" in firstOverallPlayer).toBe(false);
    expect("projectedPoints" in firstPositionPlayer).toBe(false);
    expect("expertRanks" in firstPositionPlayer).toBe(false);
    expect("adp" in firstOverallPlayer).toBe(true);
    expect(snapshot.adpSource).not.toBeNull();
    if (snapshot.vorpSource) {
      expect(snapshot.vorpRankings["12"]?.[0].value).toBeGreaterThan(0);
    }
  });

  function withVorpDataset(
    factory: () => unknown,
    run: (build: typeof buildFantasySnapshot) => void
  ) {
    jest.resetModules();
    jest.doMock("@/lib/fantasyVorpData", factory);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    try {
      jest.isolateModules(() => {
        const {
          buildFantasySnapshot: build,
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.isolateModules requires a synchronous callback; dynamic import() would not work here
        } = require("../fantasySnapshotBuilder") as typeof import("../fantasySnapshotBuilder");
        run(build);
      });
    } finally {
      warn.mockRestore();
      jest.dontMock("@/lib/fantasyVorpData");
      jest.resetModules();
    }
  }

  function actualVorpData() {
    return jest.requireActual("@/lib/fantasyVorpData") as typeof import("@/lib/fantasyVorpData");
  }

  it("omits VORP entirely and discloses no source when no dataset is usable", () => {
    withVorpDataset(
      () => ({
        getFantasyVorpDataset: () => ({
          season: getSnapshotSeason(),
          sourceUrl: "https://www.fantasypros.com/nfl/rankings/ppr-vorp.php",
          accessedAt: "",
          players: [],
        }),
      }),
      (build) => {
        const snapshot = build("ppr");
        expect(snapshot.vorpSource).toBeNull();
        expect(snapshot.vorpRankings).toEqual({});
        expect(snapshot.overall.length).toBeGreaterThan(300);
      }
    );
  });

  it("omits a VORP team size whose dataset belongs to another season", () => {
    withVorpDataset(
      () => ({
        getFantasyVorpDataset: (scoring: "PPR" | "HALF_PPR" | "STANDARD", teamSize: 10 | 12 | 14) => {
          const dataset = actualVorpData().getFantasyVorpDataset(scoring, teamSize);
          return teamSize === 10 ? { ...dataset, season: getSnapshotSeason() - 1 } : dataset;
        },
      }),
      (build) => {
        const snapshot = build("ppr");
        expect(snapshot.vorpRankings["10"]).toBeUndefined();
        expect(snapshot.vorpSource?.urls["10"]).toBeUndefined();
        expect(snapshot.vorpSource?.matchedCounts["10"]).toBeUndefined();
        expect(snapshot.vorpRankings["12"]?.length).toBeGreaterThan(300);
        expect(snapshot.vorpRankings["14"]?.length).toBeGreaterThan(300);
      }
    );
  });

  it("drops a VORP team size whose join misses the top of the board", () => {
    withVorpDataset(
      () => ({
        getFantasyVorpDataset: (scoring: "PPR" | "HALF_PPR" | "STANDARD", teamSize: 10 | 12 | 14) => {
          const dataset = actualVorpData().getFantasyVorpDataset(scoring, teamSize);
          return teamSize === 10
            ? {
                ...dataset,
                players: dataset.players.map((player, index) => ({
                  ...player,
                  playerId: `fp-unknown-${index}`,
                })),
              }
            : dataset;
        },
      }),
      (build) => {
        const snapshot = build("ppr");
        expect(snapshot.vorpRankings["10"]).toBeUndefined();
        expect(snapshot.vorpRankings["12"]?.length).toBeGreaterThan(300);
      }
    );
  });

  it("omits adp and discloses no source when the dataset is empty", () => {
    // The degradation path: with an empty ADP dataset (mocked so the assertion
    // holds regardless of what the committed seed ships), no player carries an
    // adp field and the snapshot discloses no ADP source.
    jest.resetModules();
    jest.doMock("@/lib/fantasyAdpData", () => ({
      getFantasyAdpDataset: () => ({
        entries: [],
        asOf: null,
        sampleSize: null,
        sourceUrl: "",
      }),
    }));
    try {
      jest.isolateModules(() => {
        const {
          buildFantasySnapshot: buildEmptyAdpSnapshot,
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.isolateModules requires a synchronous callback; dynamic import() would not work here
        } = require("../fantasySnapshotBuilder") as typeof import("../fantasySnapshotBuilder");
        const snapshot = buildEmptyAdpSnapshot("ppr");
        const firstOverallPlayer = snapshot.overall[0];
        const firstPositionPlayer = snapshot.positions.RB[0];

        expect("adp" in firstOverallPlayer).toBe(false);
        expect("adp" in firstPositionPlayer).toBe(false);
        expect(snapshot.adpSource).toBeNull();
      });
    } finally {
      jest.dontMock("@/lib/fantasyAdpData");
      jest.resetModules();
    }
  });

  it("rejects a large ADP dataset when the player join is mostly broken", () => {
    jest.resetModules();
    jest.doMock("@/lib/fantasyAdpData", () => ({
      getFantasyAdpDataset: () => ({
        entries: Array.from({ length: 60 }, (_, index) => ({
          name: `Missing Player ${index}`,
          team: "FA",
          position: "WR",
          adp: index + 1,
        })),
        asOf: "2026-08-07T00:00:00.000Z",
        sampleSize: 1000,
        sourceUrl: "https://example.test/adp/ppr",
      }),
    }));
    try {
      jest.isolateModules(() => {
        const {
          buildFantasySnapshot: buildBrokenAdpSnapshot,
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.isolateModules requires a synchronous callback; dynamic import() would not work here
        } = require("../fantasySnapshotBuilder") as typeof import("../fantasySnapshotBuilder");

        expect(() => buildBrokenAdpSnapshot("ppr")).toThrow(
          "below the 60% minimum"
        );
      });
    } finally {
      jest.dontMock("@/lib/fantasyAdpData");
      jest.resetModules();
    }
  });

  it("rejects ADP that misses the players people are most likely to draft", () => {
    const deepOverallPlayers = getFantasyOverallData("PPR").slice(-60);

    jest.resetModules();
    jest.doMock("@/lib/fantasyAdpData", () => ({
      getFantasyAdpDataset: () => ({
        entries: deepOverallPlayers.map((player, index) => ({
          name: player.name,
          team: player.team,
          position: player.position,
          adp: 250 + index,
        })),
        asOf: "2026-08-07T00:00:00.000Z",
        sampleSize: 1000,
        sourceUrl: "https://example.test/adp/ppr",
      }),
    }));

    try {
      jest.isolateModules(() => {
        const {
          buildFantasySnapshot: buildDeepOnlyAdpSnapshot,
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.isolateModules requires a synchronous callback; dynamic import() would not work here
        } = require("../fantasySnapshotBuilder") as typeof import("../fantasySnapshotBuilder");

        expect(() => buildDeepOnlyAdpSnapshot("ppr")).toThrow(
          /top 150 overall players, below the 90% minimum/
        );
      });
    } finally {
      jest.dontMock("@/lib/fantasyAdpData");
      jest.resetModules();
    }
  });

  it("tells the ADP refresh whether a board would clear the top-board gate", () => {
    const entries = (count: number) =>
      [...getFantasyOverallData("PPR")]
        .sort((left, right) => Number(left.rankEcr) - Number(right.rankEcr))
        .slice(0, count)
        .map((player, index) => ({
          name: player.name,
          team: player.team,
          position: player.position,
          adp: index + 1,
        }));

    expect(adpCoversTopBoard("PPR", entries(150))).toBe(true);
    // 134 of 150 is the coverage the thinned feed reached on 2026-12-10.
    expect(adpCoversTopBoard("PPR", entries(134))).toBe(false);
  });

  it("attaches matched adp readings and discloses the adp source when a dataset is present", () => {
    jest.resetModules();
    jest.doMock("@/lib/fantasyAdpData", () => ({
      getFantasyAdpDataset: () => ({
        entries: [
          {
            name: "Josh Allen",
            team: "BUF",
            position: "QB",
            adp: 22.4,
            high: 14,
            low: 36,
            stdev: 4.8,
            timesDrafted: 219,
          },
          { name: "Nobody Matched", team: "FA", position: "WR", adp: 199.9 },
        ],
        asOf: "2026-06-07T00:00:00.000Z",
        sampleSize: 421,
        sourceUrl: "https://example.test/adp/ppr",
      }),
    }));

    try {
      jest.isolateModules(() => {
        const {
          buildFantasySnapshot: buildAdpFantasySnapshot,
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.isolateModules requires a synchronous callback; dynamic import() would not work here
        } = require("../fantasySnapshotBuilder") as typeof import("../fantasySnapshotBuilder");
        const snapshot = buildAdpFantasySnapshot("ppr");

        const joshAllen = snapshot.positions.QB.find((player) => player.name === "Josh Allen");
        expect(joshAllen).toMatchObject({
          adp: 22.4,
          adpHigh: 14,
          adpLow: 36,
          adpStandardDeviation: 4.8,
          adpTimesDrafted: 219,
        });

        // Players without a matched reading carry no adp field at all.
        const unmatched = snapshot.positions.QB.find((player) => player.name !== "Josh Allen");
        expect(unmatched).toBeDefined();
        expect(unmatched && "adp" in unmatched).toBe(false);

        expect(snapshot.adpSource).toMatchObject({
          url: "https://example.test/adp/ppr",
          asOf: "2026-06-07T00:00:00.000Z",
          sampleSize: 421,
        });
        expect(snapshot.adpSource?.provider).toBeTruthy();
        expect(snapshot.adpSource?.matchedCount).toBeGreaterThan(0);
      });
    } finally {
      jest.dontMock("@/lib/fantasyAdpData");
      jest.resetModules();
    }
  });

  it("derives flex from the sourced overall board and preserves eligible positions", () => {
    const snapshot = buildFantasySnapshot("ppr");

    expect(snapshot.sliceMetadata.flex.sourceKind).toBe("derived_flex");
    expect(snapshot.sliceMetadata.flex.rangeKind).toBe("overall");
    expect(snapshot.sliceMetadata.flex.updatedAt).toBe(snapshot.sliceMetadata.overall.updatedAt);
    expect(snapshot.positions.FLEX.every((player) => ["RB", "WR", "TE"].includes(player.position))).toBe(true);
    expect(snapshot.positions.FLEX[0].averageRank).toBe(1);
  });

  it("uses the mocked sourced overall board when isolated with synthetic public data", () => {
    const createPlayers = (position: "QB" | "RB" | "WR" | "TE" | "K" | "DST", teamPrefix: string) =>
      Array.from({ length: 20 }, (_, index) => ({
        id: `${position}-${index + 1}`,
        name: `${position} ${index + 1}`,
        team: `${teamPrefix}${index % 10}`,
        position,
        averageRank: index + 1,
        rankEcr: index + 1,
        rankAverage: index + 1.25,
        standardDeviation: 1,
        minRank: index + 1,
        maxRank: index + 2,
        positionRank: index + 1,
        tier: Math.floor(index / 5) + 1,
        lastUpdated: "2026-04-15T15:29:20.000Z",
        projectedPoints: 0,
        expertRanks: [],
      }));

    const syntheticPositionData = {
      QB: createPlayers("QB", "Q"),
      RB: createPlayers("RB", "R"),
      WR: createPlayers("WR", "W"),
      TE: createPlayers("TE", "T"),
      K: createPlayers("K", "K"),
      DST: createPlayers("DST", "D"),
    };
    const syntheticOverall = [
      ...syntheticPositionData.RB,
      ...syntheticPositionData.WR,
      ...syntheticPositionData.QB,
      ...syntheticPositionData.TE,
      ...syntheticPositionData.K,
      ...syntheticPositionData.DST,
    ].map((player, index) => ({
      ...player,
      averageRank: index + 1,
      rankEcr: index + 1,
      rankAverage: index + 1.25,
    }));

    jest.resetModules();
    jest.doMock("@/lib/fantasyPositionData", () => ({
      getFantasyOverallData: () => syntheticOverall,
      getFantasyPositionData: (position: keyof typeof syntheticPositionData) =>
        syntheticPositionData[position] ?? [],
      getFantasyPositionDataMetadata: () => ({
        generatedAt: "2026-04-15T16:00:00.000Z",
        source: "mock",
        upstreamUpdatedAt: "2026-04-15T15:29:20.000Z",
      }),
    }));
    jest.doMock("@/lib/fantasyAdpData", () => ({
      getFantasyAdpDataset: () => ({
        asOf: "2026-04-15",
        entries: [],
        sampleSize: 0,
        sourceUrl: "https://example.com/synthetic-adp",
      }),
    }));
    jest.doMock("@/lib/fantasyVorpData", () => ({
      getFantasyVorpDataset: (_scoring: string, teamSize: number) => ({
        season: getSnapshotSeason(),
        sourceUrl: `https://www.fantasypros.com/mock-vorp?team_size=${teamSize}`,
        accessedAt: "2026-04-15T16:00:00.000Z",
        players: syntheticOverall.map((player, index) => ({
          playerId: player.id,
          name: player.name,
          team: player.team,
          position: player.position,
          positionRank: player.positionRank,
          rank: index + 1,
          value: syntheticOverall.length - index,
        })),
      }),
    }));

    try {
      jest.isolateModules(() => {
        const {
          buildFantasySnapshot: buildSyntheticFantasySnapshot,
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.isolateModules requires a synchronous callback; dynamic import() would not work here
        } = require("../fantasySnapshotBuilder") as typeof import("../fantasySnapshotBuilder");
        const snapshot = buildSyntheticFantasySnapshot("ppr");

        expect(snapshot.source).toBe("mock");
        expect(snapshot.sliceMetadata.overall.sourceKind).toBe("overall_consensus");
        expect(snapshot.overall[0].id).toBe("RB-1");
        expect(snapshot.positions.FLEX[0].averageRank).toBe(1);
        expect(snapshot.sliceMetadata.flex.updatedAt).toBe("2026-04-15T15:29:20.000Z");
        expect(snapshot.vorpSource?.provider).toBe("FantasyPros projected VORP");
        expect(Object.keys(snapshot.vorpRankings).sort()).toEqual(["10", "12", "14"]);
      });
    } finally {
      jest.dontMock("@/lib/fantasyPositionData");
      jest.dontMock("@/lib/fantasyAdpData");
      jest.dontMock("@/lib/fantasyVorpData");
      jest.resetModules();
    }
  });
});
