/**
 * @jest-environment node
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures are edited loosely per test */
import { getSnapshotStaleness } from "@/lib/fantasyUtils";
import {
  assessBestBall,
  assessRedraftAdp,
  assessRedraftQuality,
  inDraftSeason,
  seasonOpened,
  sourceAgeLimits,
} from "../verify-fantasy-snapshots.mjs";

const DAY = 86400000;
// Inside the daily-lane window and before the 2026 season opens on Sept 9.
const NOW = Date.parse("2026-08-20T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * DAY).toISOString();

const POSITION_SIZES = { QB: 48, RB: 100, WR: 120, TE: 48, K: 32, DST: 32 };
const VORP_PATHS = { ppr: "ppr-vorp.php", half_ppr: "half-ppr-vorp.php", standard: "vorp.php" };

function redraftSnapshot(format: keyof typeof VORP_PATHS): any {
  const overall = Array.from({ length: 300 }, (_, i) => ({ id: `p${i + 1}`, adp: i + 1 }));
  const positions = Object.fromEntries(
    Object.entries(POSITION_SIZES).map(([pos, size]) => [
      pos,
      Array.from({ length: size }, (_, i) => ({ id: `${pos}${i}` })),
    ])
  );
  const board = () => overall.map((player, i) => ({ playerId: player.id, rank: i + 1, value: 300 - i }));
  const base = `https://www.fantasypros.com/nfl/rankings/${VORP_PATHS[format]}`;
  return {
    season: 2026,
    overall,
    positions,
    adpSource: { asOf: daysAgo(1) },
    vorpSource: {
      provider: "FantasyPros projected VORP",
      asOf: daysAgo(1),
      urls: { "10": `${base}?team_size=10`, "12": base, "14": `${base}?team_size=14` },
      matchedCounts: { "10": 300, "12": 300, "14": 300 },
    },
    vorpRankings: { "10": board(), "12": board(), "14": board() },
  };
}

function loaderWith(edit: (snapshot: any) => void = () => {}) {
  return (format: string) => {
    const snapshot = redraftSnapshot(format as keyof typeof VORP_PATHS);
    if (format === "ppr") edit(snapshot);
    return snapshot;
  };
}

function bestBallSnapshot(): any {
  const players = Array.from({ length: 250 }, (_, i) => ({
    name: `Player ${i + 1}`,
    rankAverage: i + 1,
    rankEcr: i + 1,
    minRank: i + 1,
    maxRank: i + 1,
  }));
  return {
    season: 2026,
    generatedAt: daysAgo(1),
    players,
    rankingSource: { expertCount: 4, asOf: daysAgo(1) },
    adpSource: { matchedCount: 150, asOf: daysAgo(1) },
    superflexSource: { matchedCount: 150, asOf: daysAgo(1) },
    scheduleSource: { asOf: daysAgo(1), url: "https://example.com/scoreboard?dates=2026" },
    week17Opponents: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`T${i}`, `O${i}`])),
  };
}

describe("fantasy gate calendar", () => {
  it("computes the daily-lane window the way the site's freshness bands do", () => {
    const threeDays = 3 * DAY;
    for (const iso of [
      "2026-01-01T00:00:00Z",
      "2026-01-12T23:59:59Z",
      "2026-01-13T00:00:00Z",
      "2026-06-30T23:59:59Z",
      "2026-07-01T00:00:00Z",
      "2026-12-31T23:59:59Z",
    ]) {
      const now = new Date(iso);
      // Three days old is aging on the daily bands (2 and 4 days) and fresh on
      // the weekly ones (8 and 14), so the band says which window the site is in.
      const siteIsDaily = getSnapshotStaleness(new Date(now.getTime() - threeDays), now) === "aging";
      expect(inDraftSeason(now)).toBe(siteIsDaily);
    }
  });

  it("holds sources to the UI's age limits, daily in draft season and weekly outside it", () => {
    expect(sourceAgeLimits(new Date(NOW))).toEqual({ warn: 2, fail: 4 });
    expect(sourceAgeLimits(new Date("2026-04-15T00:00:00Z"))).toEqual({ warn: 8, fail: 14 });
  });

  it("opens the season two days after Labor Day", () => {
    // Labor Day 2026 is Monday Sept 7.
    expect(seasonOpened(2026, Date.parse("2026-09-08T23:59:59Z"))).toBe(false);
    expect(seasonOpened(2026, Date.parse("2026-09-09T00:00:00Z"))).toBe(true);
    expect(seasonOpened(0, NOW)).toBe(false);
  });
});

describe("assessRedraftQuality", () => {
  it("passes healthy boards with no warnings", () => {
    const result = assessRedraftQuality(loaderWith(), NOW);
    expect(result.failures).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.lines[0]).toBe(
      "ppr: overall=300 QB=48 RB=100 WR=120 TE=48 K=32 DST=32 VORP 10-team=300 12-team=300 14-team=300"
    );
  });

  it("fails thin overall and position boards", () => {
    const { failures } = assessRedraftQuality(
      loaderWith((snapshot) => {
        snapshot.overall = snapshot.overall.slice(0, 299);
        snapshot.positions.RB = snapshot.positions.RB.slice(0, 99);
      }),
      NOW
    );
    expect(failures).toContain("ppr overall has 299 players (need >= 300)");
    expect(failures).toContain("ppr RB board has 99 players (need >= 100)");
  });

  it("only warns when a VORP board or the whole VORP source is absent", () => {
    const oneBoard = assessRedraftQuality(
      loaderWith((snapshot) => {
        delete snapshot.vorpRankings["14"];
        delete snapshot.vorpSource.matchedCounts["14"];
        delete snapshot.vorpSource.urls["14"];
      }),
      NOW
    );
    expect(oneBoard.failures).toEqual([]);
    expect(oneBoard.warnings).toEqual(["ppr 14-team VORP board is absent; the snapshot publishes without it"]);

    const noSource = assessRedraftQuality(
      loaderWith((snapshot) => {
        snapshot.vorpSource = null;
        snapshot.vorpRankings = {};
      }),
      NOW
    );
    expect(noSource.failures).toEqual([]);
    expect(noSource.warnings[0]).toBe("ppr VORP source is absent; the snapshot publishes without VORP");
  });

  it("warns, not fails, on a stale VORP source", () => {
    const aging = assessRedraftQuality(loaderWith((s) => (s.vorpSource.asOf = daysAgo(3))), NOW);
    expect(aging.warnings).toEqual([]);
    expect(aging.lines).toContain("::warning::ppr VORP source is 3.0 days old (warn above 2, fail above 4)");

    const stale = assessRedraftQuality(loaderWith((s) => (s.vorpSource.asOf = daysAgo(5))), NOW);
    expect(stale.failures).toEqual([]);
    expect(stale.warnings).toEqual(["ppr VORP source is 5.0 days old, past the 4-day limit; the retained board is stale"]);
  });

  it.each<[string, (snapshot: any) => void, string]>([
    ["the provider", (s) => (s.vorpSource.provider = "Someone else"), "ppr VORP source provider is missing or invalid"],
    ["a future asOf", (s) => (s.vorpSource.asOf = new Date(NOW + 10 * 60000).toISOString()), "ppr VORP source asOf is missing, invalid, or future-dated"],
    ["a short board", (s) => {
      s.vorpRankings["12"] = s.vorpRankings["12"].slice(0, 299);
      s.vorpSource.matchedCounts["12"] = 299;
    }, "ppr 12-team VORP board has 299 players (need >= 300)"],
    ["a matched count", (s) => (s.vorpSource.matchedCounts["12"] = 301), "ppr 12-team VORP matchedCount does not equal its board length"],
    ["the URL's format", (s) => (s.vorpSource.urls["12"] = "https://www.fantasypros.com/nfl/rankings/vorp.php"), "ppr 12-team VORP source URL does not match its scoring format"],
    ["the URL's league size", (s) => (s.vorpSource.urls["10"] = s.vorpSource.urls["14"]), "ppr 10-team VORP source URL has the wrong league size"],
    ["a missing URL", (s) => (s.vorpSource.urls["12"] = undefined), "ppr 12-team VORP source URL is missing or invalid"],
    ["a duplicate player", (s) => (s.vorpRankings["12"][1].playerId = "p1"), "ppr 12-team VORP board contains duplicate player IDs"],
    ["a player outside the snapshot", (s) => (s.vorpRankings["12"][1].playerId = "nobody"), "ppr 12-team VORP board contains a player outside the snapshot"],
    ["an out-of-order rank", (s) => (s.vorpRankings["12"][1].rank = 1), "ppr 12-team VORP ranks are invalid, duplicated, or out of order"],
    ["a rising value", (s) => (s.vorpRankings["12"][1].value = 1000), "ppr 12-team VORP values are invalid, negative, or out of order"],
    ["a negative value", (s) => (s.vorpRankings["12"][299].value = -1), "ppr 12-team VORP values are invalid, negative, or out of order"],
    ["the first rank", (s) => s.vorpRankings["12"].forEach((entry: { rank: number }) => (entry.rank += 1)), "ppr 12-team VORP board does not start at rank 1"],
  ])("fails a VORP board on %s", (_label, edit, failure) => {
    expect(assessRedraftQuality(loaderWith(edit), NOW).failures).toContain(failure);
  });

  it("reports a snapshot that cannot be read", () => {
    const { failures } = assessRedraftQuality((format: string) => {
      if (format === "standard") throw new Error("Unexpected end of JSON input");
      return redraftSnapshot(format as keyof typeof VORP_PATHS);
    }, NOW);
    expect(failures).toEqual(["standard failed to parse: Unexpected end of JSON input"]);
  });
});

describe("assessBestBall", () => {
  const assess = (edit: (snapshot: any) => void = () => {}, now = NOW) =>
    assessBestBall(() => {
      const snapshot = bestBallSnapshot();
      edit(snapshot);
      return snapshot;
    }, now);

  it("passes a board at its floors", () => {
    expect(assess().failures).toEqual([]);
  });

  it("fails each floor", () => {
    const { failures } = assess((s) => {
      s.players = s.players.slice(0, 249);
      s.rankingSource.expertCount = 3;
      s.adpSource.matchedCount = 149;
      s.superflexSource.matchedCount = 149;
      s.week17Opponents = { A: "B" };
    });
    expect(failures).toEqual([
      "best-ball has 249 players (need >= 250)",
      "best-ball has 3 ranking experts (need >= 4)",
      "best-ball has 149 Superflex matches (need >= 150)",
      "best-ball has 149 ADP matches (need >= 150)",
      "best-ball has 1 Week 17 team mappings (need >= 30)",
    ]);
  });

  it("fails a consensus that disagrees with its own expert ranges on more than five players", () => {
    const { failures } = assess((s) => {
      for (const player of s.players.slice(0, 6)) player.rankEcr = player.maxRank + 11;
    });
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatch(/^best-ball consensus disagrees with its own expert ranges on 6 of its top 150 players/);
  });

  it("fails stale sources and an old build before the season opens", () => {
    const { failures } = assess((s) => {
      s.generatedAt = daysAgo(11);
      s.scheduleSource.asOf = daysAgo(5);
    });
    expect(failures).toEqual([
      "best-ball snapshot was built 11.0 days ago (fail above 10 before the season opens)",
      "best-ball schedule source is 5.0 days old (fail above 4 before the season opens)",
    ]);
  });

  it("only warns about age once the season has opened and the board is frozen", () => {
    const inSeason = Date.parse("2026-10-01T00:00:00Z");
    // Every source and the build are weeks old by then.
    const { failures, lines } = assess(() => {}, inSeason);
    expect(failures).toEqual([]);
    expect(lines.filter((line: string) => line.includes("the board is frozen at its dated sources"))).toHaveLength(5);
  });

  it("fails a source dated past the clock-skew tolerance but not one inside it", () => {
    const future = (minutes: number) => (s: any) =>
      (s.adpSource.asOf = new Date(NOW + minutes * 60000).toISOString());
    expect(assess(future(4)).failures).toEqual([]);
    expect(assess(future(10)).failures).toEqual(["best-ball ADP source is invalid or future-dated"]);
  });

  it("fails a Week 17 schedule from another season", () => {
    expect(assess((s) => (s.scheduleSource.url = "https://example.com/scoreboard?dates=2025")).failures).toEqual([
      "best-ball Week 17 schedule does not match snapshot season",
    ]);
  });
});

describe("assessRedraftAdp", () => {
  it("reports coverage over the top 150 and warns below 90%", () => {
    const { lines, darkFormats } = assessRedraftAdp(
      loaderWith((s) => {
        for (const player of s.overall.slice(0, 16)) player.adp = undefined;
      }),
      NOW
    );
    expect(darkFormats).toEqual([]);
    expect(lines).toContain(
      "ppr: ADP covered 134 of the top 150 players (89%), asOf " + daysAgo(1) + " (1.0d)"
    );
    expect(lines).toContain(
      "::warning::ppr top-board ADP coverage is 89%, below the 90% floor. Check the matcher or the upstream feed."
    );
  });

  it("goes dark past the age limit, on a future date, and with no ADP source", () => {
    const stale = assessRedraftAdp(loaderWith((s) => (s.adpSource.asOf = daysAgo(5))), NOW);
    expect(stale).toMatchObject({ darkFormats: ["ppr (5.0d)"], ageFailLimit: 4 });

    const future = assessRedraftAdp(loaderWith((s) => (s.adpSource.asOf = new Date(NOW + 10 * 60000).toISOString())), NOW);
    expect(future.darkFormats).toEqual(["ppr (-0.0d)"]);

    const missing = assessRedraftAdp(loaderWith((s) => (s.adpSource = null)), NOW);
    expect(missing.darkFormats).toEqual(["ppr (no adpSource)"]);
  });

  it("warns between the limits", () => {
    const { lines, darkFormats } = assessRedraftAdp(loaderWith((s) => (s.adpSource.asOf = daysAgo(3))), NOW);
    expect(darkFormats).toEqual([]);
    expect(lines).toContain(
      "::warning::ppr ADP source is 3.0d old (warn above 2, fail above 4). The site treats it as stale and hides ADP surfaces."
    );
  });

  it("treats old draft ADP as frozen once the season opens", () => {
    const inSeason = Date.parse("2026-10-01T00:00:00Z");
    const { lines, darkFormats } = assessRedraftAdp(
      loaderWith((s) => (s.adpSource.asOf = new Date(inSeason - 20 * DAY).toISOString())),
      inSeason
    );
    expect(darkFormats).toEqual([]);
    expect(lines).toContain(
      "::warning::ppr ADP source is 20.0d old; the season has opened and draft ADP is frozen at its last reading."
    );
  });
});
