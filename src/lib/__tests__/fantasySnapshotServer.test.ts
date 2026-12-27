/**
 * @jest-environment node
 */
import {
  FANTASY_SNAPSHOT_SCHEMA_VERSION,
  getFantasyPlayersForPosition,
} from "@/lib/fantasy";
import fs from "fs";
import fsPromises from "fs/promises";
import { loadFantasyBoardDates, loadFantasySnapshot, loadFantasySnapshotSeed } from "@/lib/fantasySnapshotServer";
import { normalizeFantasyWeeklySnapshot } from "@/lib/fantasyWeeklySnapshot";
import { getCurrentDraftSeason } from "@/lib/fantasyUtils";
import { buildFantasyVorpIndex, sortPlayersByVorpRank } from "@/lib/fantasyVorp";
import type { Player } from "@/types";

const ids = (players: readonly Player[]) => players.map((player) => player.id);

describe("fantasySnapshotServer", () => {
  it("dates the draft room from the overall board, falling back to the snapshot date", async () => {
    const snapshot = await loadFantasySnapshot("ppr");
    const overall = snapshot.sliceMetadata.overall;
    const updatedAt = "2026-08-01T12:00:00.000Z";
    const stamp = jest.replaceProperty(overall, "updatedAt", updatedAt);
    try {
      expect(await loadFantasyBoardDates("ppr")).toMatchObject({
        season: snapshot.season, week: snapshot.week, upstreamUpdatedAt: updatedAt, adpSource: snapshot.adpSource,
      });
      stamp.replaceValue(null);
      expect((await loadFantasyBoardDates("ppr")).upstreamUpdatedAt).toBe(snapshot.upstreamUpdatedAt);
    } finally {
      stamp.restore();
    }
  });

  it("serves the parsed snapshot from cache within the TTL", async () => {
    const first = await loadFantasySnapshot("ppr");
    const second = await loadFantasySnapshot("ppr");
    // A cache hit returns the same object; without the cache each call parses
    // the ~700KB file afresh and would return a different reference.
    expect(second).toBe(first);
  });

  it("loads published snapshots from disk with sourced overall metadata", async () => {
    const scoringFormats = {
      ppr: "PPR",
      half_ppr: "HALF_PPR",
      standard: "STANDARD",
    } as const;

    for (const [scoring, expectedFormat] of Object.entries(scoringFormats) as Array<
      [keyof typeof scoringFormats, (typeof scoringFormats)[keyof typeof scoringFormats]]
    >) {
      const snapshot = await loadFantasySnapshot(scoring);

      expect(snapshot.schemaVersion).toBe(FANTASY_SNAPSHOT_SCHEMA_VERSION);
      expect(snapshot.scoringFormat).toBe(expectedFormat);
      expect(snapshot.overall.length).toBeGreaterThan(100);
      expect(snapshot.upstreamUpdatedAt).toMatch(/^20\d{2}-/);
      expect(snapshot.sliceMetadata.overall.sourceKind).toBe("overall_consensus");
      expect(snapshot.sliceMetadata.overall.rangeKind).toBe("overall");
      expect(snapshot.sliceMetadata.qb.available).toBe(true);
      expect(snapshot.sliceMetadata.qb.sourceKind).toBe("shared_position_consensus");
      expect(snapshot.overall.every((player) => !("projectedPoints" in player))).toBe(true);
      expect(snapshot.overall.every((player) => !("expertRanks" in player))).toBe(true);
      expect(snapshot.overall.every((player) => !("overallValue" in player))).toBe(true);
    }
  });

  it("returns the right slice for flex when the snapshot supports it", async () => {
    const snapshot = await loadFantasySnapshot("half_ppr");
    const flexPlayers = getFantasyPlayersForPosition(snapshot, "flex");

    expect(snapshot.sliceMetadata.flex.available).toBe(true);
    expect(snapshot.sliceMetadata.flex.sourceKind).toBe("derived_flex");
    expect(flexPlayers.length).toBeGreaterThan(100);
    expect(flexPlayers.every((player) => ["RB", "WR", "TE"].includes(player.position))).toBe(true);
  });
});

describe("loadFantasySnapshotSeed", () => {
  it("seeds the first page of the requested slice in board order and nothing else", async () => {
    const full = await loadFantasySnapshot("ppr");
    const seed = await loadFantasySnapshotSeed({
      scoring: "ppr",
      position: "wr",
      ranking: "consensus",
      teams: 12,
    });

    expect(ids(seed.positions.WR)).toEqual(
      ids(getFantasyPlayersForPosition(full, "wr").slice(0, 40))
    );
    expect(seed.overall).toEqual([]);
    expect(seed.positions.RB).toEqual([]);
    expect(seed.sliceMetadata).toEqual(full.sliceMetadata);
    expect(seed.adpSource).toEqual(full.adpSource);
    expect(seed.vorpSource).toEqual(full.vorpSource);

    const seeded = new Set(ids(seed.positions.WR));
    expect(seed.vorpRankings["10"]).toBeUndefined();
    for (const entry of seed.vorpRankings["12"] ?? []) {
      expect(seeded.has(entry.playerId)).toBe(true);
    }
    // The seed rides in the HTML, so it has to stay small.
    expect(JSON.stringify(seed).length).toBeLessThan(60_000);
  });

  it("seeds the overall board in VORP order when the VORP ranking is requested", async () => {
    const full = await loadFantasySnapshot("ppr");
    const index = buildFantasyVorpIndex(full.vorpRankings, 10);
    // A degraded VORP commit is a valid publish, and the seed falls back to the
    // consensus board, so either branch still asserts the order it seeds.
    const vorpOrder = Boolean(full.vorpSource) && index.size > 0;

    const seed = await loadFantasySnapshotSeed({
      scoring: "ppr",
      position: "overall",
      ranking: "vorp",
      teams: 10,
    });

    const expected = vorpOrder
      ? sortPlayersByVorpRank(full.overall.filter((player) => index.has(player.id)), index)
      : full.overall;
    expect(ids(seed.overall)).toEqual(ids(expected.slice(0, 40)));
    expect(seed.positions.WR).toEqual([]);
    if (vorpOrder) expect(seed.vorpRankings["10"]?.length).toBe(40);
  });
});

// The weekly and waiver pages render their first rows on the server from this
// seed, so crawlers that do not run JavaScript see the board. One scoring
// format rides in the page; the client fetches the other two.
describe("loadFantasyWeeklySeed", () => {
  // Each test loads a fresh module so the weekly cache starts empty.
  let loadFantasyWeeklySeed: typeof import("@/lib/fantasySnapshotServer").loadFantasyWeeklySeed;

  beforeEach(async () => {
    jest.resetModules();
    ({ loadFantasyWeeklySeed } = await import("@/lib/fantasySnapshotServer"));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("shares the weekly file across formats and reads the new week at five minutes", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-10-01T12:00:00Z") });
    const fixture = JSON.parse(fs.readFileSync("public/data/fantasy/weekly.json", "utf8"));
    const read = jest.spyOn(fsPromises, "readFile")
      .mockResolvedValueOnce(JSON.stringify({ ...fixture, season: 2026, week: 4 }))
      .mockResolvedValueOnce(JSON.stringify({ ...fixture, season: 2026, week: 5 }));
    expect((await loadFantasyWeeklySeed("ppr"))?.week).toBe(4);
    jest.advanceTimersByTime(299_999);
    const standard = await loadFantasyWeeklySeed("standard");
    expect(standard?.week).toBe(4);
    expect(Object.keys(standard!.boards)).toEqual(["standard"]);
    expect(read).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect((await loadFantasyWeeklySeed("ppr"))?.week).toBe(5);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("retires last season's board at the March rollover even on a cache hit", async () => {
    jest.useFakeTimers({ now: Date.parse("2027-02-28T23:59:59Z") });
    const fixture = JSON.parse(fs.readFileSync("public/data/fantasy/weekly.json", "utf8"));
    const read = jest.spyOn(fsPromises, "readFile").mockResolvedValue(JSON.stringify({ ...fixture, season: 2026 }));
    expect((await loadFantasyWeeklySeed("ppr"))?.season).toBe(2026);
    jest.advanceTimersByTime(1000);
    await expect(loadFantasyWeeklySeed("ppr")).resolves.toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("surfaces a disk error instead of reporting an unpublished week and retries the next read", async () => {
    const denied = Object.assign(new Error("denied"), { code: "EACCES" });
    jest.spyOn(fsPromises, "readFile")
      .mockRejectedValueOnce(denied)
      .mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));
    await expect(loadFantasyWeeklySeed("ppr")).rejects.toBe(denied);
    await expect(loadFantasyWeeklySeed("ppr")).resolves.toBeNull();
  });

  it("seeds the complete boards for the requested scoring format and no other", async () => {
    // The builder publishes without a rest-of-season board when the page fails and
    // nothing was kept, so the fixture carries one rather than trusting the last refresh.
    const fixture = JSON.parse(fs.readFileSync("public/data/fantasy/weekly.json", "utf8"));
    // The committed file outlives its season, and the seed only serves the current one.
    fixture.season = getCurrentDraftSeason();
    fixture.boards.half_ppr.restOfSeason = [
      { id: "fp-1", name: "Fixture Player", team: "DET", position: "RB", rank: 1, rankAverage: 1, positionRank: 1, standardDeviation: 0, minRank: 1, maxRank: 1 },
    ];
    fixture.boards.half_ppr.restOfSeasonSource = {
      provider: "fixture", url: "https://example.com/ros", asOf: fixture.generatedAt, expertCount: 1, playerCount: 1,
    };
    jest.spyOn(fsPromises, "readFile").mockResolvedValueOnce(JSON.stringify(fixture));
    const published = normalizeFantasyWeeklySnapshot(fixture);

    const seed = await loadFantasyWeeklySeed("half_ppr");

    expect(Object.keys(seed?.boards ?? {})).toEqual(["half_ppr"]);
    // The rest-of-season board is for the trade calculator, so the weekly pages' HTML leaves it out.
    const { restOfSeason, restOfSeasonSource, ...weeklyBoard } = published.boards.half_ppr;
    expect(restOfSeason?.length).toBeGreaterThan(0);
    expect(restOfSeasonSource).toBeDefined();
    expect(seed?.boards.half_ppr).toEqual(weeklyBoard);
    expect(seed?.week).toBe(published.week);
    expect(seed?.season).toBe(published.season);
  });

  it("returns null for last season's board, which the builder never deletes", async () => {
    const fixture = JSON.parse(fs.readFileSync("public/data/fantasy/weekly.json", "utf8"));
    fixture.season = getCurrentDraftSeason() - 1;
    jest.spyOn(fsPromises, "readFile").mockResolvedValueOnce(JSON.stringify(fixture));

    await expect(loadFantasyWeeklySeed("ppr")).resolves.toBeNull();
  });

  it("returns null before Week 1, when the builder has published no file", async () => {
    jest
      .spyOn(fsPromises, "readFile")
      .mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));

    await expect(loadFantasyWeeklySeed("ppr")).resolves.toBeNull();
  });
});
