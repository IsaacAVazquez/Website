import {
  calculateRedraftDraftDecision,
  describeRedraftNeed,
  describeRedraftTier,
  describeRedraftWait,
  getRedraftNextPickForTeam,
  getRedraftTeamAtPick,
  type RedraftDraftDecisionInput,
  type RedraftWaitReading,
} from "@/lib/redraftDraftDecision";
import type { Player, Position, RedraftLineupSettings } from "@/types";

const lineup: RedraftLineupSettings = {
  QB: 1,
  RB: 1,
  WR: 1,
  TE: 1,
  FLEX: 0,
  K: 0,
  DST: 0,
};

function player(
  id: string,
  position: Position,
  rank: number,
  options: Partial<Player> = {}
): Player {
  return {
    id,
    name: id,
    team: "SF",
    position,
    averageRank: rank,
    rankEcr: rank,
    tier: Math.ceil(rank / 12),
    positionRank: 1,
    ...options,
  };
}

function fixture(): Pick<
  RedraftDraftDecisionInput,
  "players" | "positionBoards"
> {
  const players = [
    player("qb-1", "QB", 5, { adp: 2, adpTimesDrafted: 100 }),
    player("qb-2", "QB", 9, { adp: 5, adpTimesDrafted: 100 }),
    player("qb-3", "QB", 18, { adp: 20, adpTimesDrafted: 100 }),
    player("rb-1", "RB", 1, { adp: 1, adpTimesDrafted: 100 }),
    player("rb-2", "RB", 7, { adp: 6, adpTimesDrafted: 100 }),
    player("rb-3", "RB", 15, { adp: 16, adpTimesDrafted: 100 }),
    player("wr-1", "WR", 2, { adp: 2, adpTimesDrafted: 100 }),
    player("wr-2", "WR", 8, { adp: 7, adpTimesDrafted: 100 }),
    player("wr-3", "WR", 16, { adp: 17, adpTimesDrafted: 100 }),
    player("te-1", "TE", 4, { adp: 3, adpTimesDrafted: 100 }),
    player("te-2", "TE", 12, { adp: 9, adpTimesDrafted: 100 }),
    player("te-3", "TE", 20, { adp: 21, adpTimesDrafted: 100 }),
  ];
  const positionBoards = {
    QB: [
      player("qb-1", "QB", 1, { tier: 1, positionRank: 1 }),
      player("qb-2", "QB", 2, { tier: 1, positionRank: 2 }),
      player("qb-3", "QB", 3, { tier: 2, positionRank: 3 }),
    ],
    RB: [
      player("rb-1", "RB", 1, { tier: 1, positionRank: 1 }),
      player("rb-2", "RB", 2, { tier: 2, positionRank: 2 }),
      player("rb-3", "RB", 3, { tier: 3, positionRank: 3 }),
    ],
    WR: [
      player("wr-1", "WR", 1, { tier: 1, positionRank: 1 }),
      player("wr-2", "WR", 2, { tier: 1, positionRank: 2 }),
      player("wr-3", "WR", 3, { tier: 2, positionRank: 3 }),
    ],
    TE: [
      player("te-1", "TE", 1, { tier: 1, positionRank: 1 }),
      player("te-2", "TE", 2, { tier: 2, positionRank: 2 }),
      player("te-3", "TE", 3, { tier: 3, positionRank: 3 }),
    ],
  };
  return { players, positionBoards };
}

function report(overrides: Partial<RedraftDraftDecisionInput> = {}) {
  const data = fixture();
  return calculateRedraftDraftDecision({
    ...data,
    picks: [],
    room: {
      teams: 2,
      rounds: 6,
      userTeam: 1,
      draftOrder: "snake",
      lineup,
    },
    currentPick: 1,
    rankingUsable: true,
    marketCurrent: true,
    ...overrides,
  });
}

describe("redraft draft decision model", () => {
  it("uses positional tiers while keeping replacement value on the overall scale", () => {
    const result = report();
    const quarterback = result.positions.find((entry) => entry.position === "QB");

    expect(quarterback?.bestAvailable?.expertRank).toBe(5);
    expect(quarterback?.tier).toMatchObject({
      tier: 1,
      positionRank: 1,
      remaining: 2,
      nextTier: 2,
      nextTierPositionRank: 3,
    });
    expect(quarterback?.bestAvailable?.value).toBeGreaterThan(0);
  });

  it("names the plausible survivor when no priced player reaches the next pick", () => {
    const survivor = {
      player: player("rb-9", "RB", 30, { name: "Late Runner" }),
      expertRank: 30,
      rankCost: 12,
      replacementDrop: 8.5,
      pointsDrop: null,
    };
    const wait: RedraftWaitReading = {
      kind: "no-priced-survivor",
      nextPick: 16,
      plausibleSurvivor: survivor,
      coverage: "supported",
    };
    expect(describeRedraftWait(wait)).toBe(
      "No reliably priced option reaches pick #16 at the market midpoint. Late Runner remains inside the published uncertainty band."
    );
    expect(describeRedraftWait({ ...wait, plausibleSurvivor: null })).toBe(
      "No reliably priced option reaches pick #16 at the market midpoint."
    );
  });

  it("measures the market midpoint cost of waiting only on the user's turn", () => {
    const onClock = report();
    const quarterback = onClock.positions.find((entry) => entry.position === "QB");
    expect(onClock.followingUserPick).toBe(4);
    expect(quarterback?.wait).toMatchObject({
      kind: "measured",
      nextPick: 4,
      survivor: { player: { id: "qb-2" }, rankCost: 4 },
    });

    const offClock = report({ currentPick: 2 });
    expect(offClock.positions[0].bestAvailable).not.toBeNull();
    expect(offClock.positions[0].wait).toMatchObject({
      kind: "unmeasurable",
      reason: "off-clock",
    });
  });

  it("withholds wait cost for stale and thin market readings", () => {
    const stale = report({ marketCurrent: false });
    expect(stale.positions[0].wait).toMatchObject({
      kind: "unmeasurable",
      reason: "market-unavailable",
    });

    const data = fixture();
    const thinPlayers = data.players.map((entry) => ({
      ...entry,
      adpTimesDrafted: 2,
    }));
    const thin = report({ players: thinPlayers });
    expect(thin.positions[0].wait).toMatchObject({
      kind: "unmeasurable",
      reason: "no-reliable-market",
    });
  });

  it("keeps fixed league replacement lines when alternatives are drafted", () => {
    const initial = report();
    const afterPick = report({
      picks: [{ teamNumber: 2, player: fixture().players[0] }],
      currentPick: 2,
    });
    const initialQb = initial.playerValues.find((entry) => entry.player.id === "qb-2");
    const afterQb = afterPick.playerValues.find((entry) => entry.player.id === "qb-2");
    expect(afterQb?.starterCutoff).toBe(initialQb?.starterCutoff);
    expect(afterQb?.value).toBe(initialQb?.value);
  });

  it("gives a filled position zero urgency", () => {
    const quarterback = fixture().players.find((entry) => entry.id === "qb-1");
    if (!quarterback) throw new Error("fixture missing quarterback");
    const result = report({ picks: [{ teamNumber: 1, player: quarterback }] });
    expect(result.positions.find((entry) => entry.position === "QB")).toMatchObject({
      need: "filled",
      scarcityScore: 0,
    });
  });

  it("supports snake turns, adjacent turn picks, linear order, and the last round", () => {
    expect(getRedraftTeamAtPick(13, 12, "snake")).toBe(12);
    expect(getRedraftNextPickForTeam({
      fromPick: 1,
      team: 1,
      teams: 12,
      rounds: 15,
      draftOrder: "snake",
      strictlyAfter: true,
    })).toBe(24);
    expect(getRedraftNextPickForTeam({
      fromPick: 12,
      team: 12,
      teams: 12,
      rounds: 15,
      draftOrder: "snake",
      strictlyAfter: true,
    })).toBe(13);
    expect(getRedraftNextPickForTeam({
      fromPick: 3,
      team: 3,
      teams: 10,
      rounds: 2,
      draftOrder: "linear",
      strictlyAfter: true,
    })).toBe(13);
    expect(getRedraftNextPickForTeam({
      fromPick: 13,
      team: 3,
      teams: 10,
      rounds: 2,
      draftOrder: "linear",
      strictlyAfter: true,
    })).toBeNull();
  });
});

/**
 * Five players per position so a four-team room's starter cutoffs exist. The
 * QB market spreads separate the market-only survival band from the wider
 * combined value/reach band: qb-1 carries a tight ADP sample under a huge
 * expert disagreement, which must not stretch his survival odds.
 */
function roomFixture(): Pick<
  RedraftDraftDecisionInput,
  "players" | "positionBoards"
> {
  const quarterbacks = [
    player("qb-1", "QB", 5, {
      adp: 1,
      adpTimesDrafted: 100,
      adpStandardDeviation: 1,
      standardDeviation: 12,
    }),
    player("qb-2", "QB", 9, { adp: 9, adpTimesDrafted: 100, adpStandardDeviation: 1 }),
    player("qb-3", "QB", 12, { adp: 20, adpTimesDrafted: 100, adpStandardDeviation: 1 }),
    player("qb-4", "QB", 20, { adp: 24, adpTimesDrafted: 100 }),
    player("qb-5", "QB", 30, { adp: 32, adpTimesDrafted: 100 }),
  ];
  const flexPlayers = (["RB", "WR", "TE"] as const).flatMap((position, positionIndex) =>
    [1, 2, 3, 4, 5].map((slot) =>
      player(`${position.toLowerCase()}-${slot}`, position, 40 + positionIndex * 10 + slot, {
        adp: 40 + positionIndex * 10 + slot,
        adpTimesDrafted: 100,
      })
    )
  );
  const positionBoards = {
    QB: [
      player("qb-1", "QB", 1, { tier: 1, positionRank: 1 }),
      player("qb-2", "QB", 2, { tier: 1, positionRank: 2 }),
      player("qb-3", "QB", 3, { tier: 2, positionRank: 3 }),
      player("qb-4", "QB", 4, { tier: 2, positionRank: 4 }),
      player("qb-5", "QB", 5, { tier: 3, positionRank: 5 }),
    ],
  };
  return { players: [...quarterbacks, ...flexPlayers], positionBoards };
}

function roomReport(teams: number, overrides: Partial<RedraftDraftDecisionInput> = {}) {
  return calculateRedraftDraftDecision({
    ...roomFixture(),
    picks: [],
    room: { teams, rounds: 6, userTeam: 1, draftOrder: "snake", lineup },
    currentPick: 1,
    rankingUsable: true,
    marketCurrent: true,
    ...overrides,
  });
}

describe("league-size and market-band corrections", () => {
  it("normalizes the tier cliff by the room's team count, not a fixed 12", () => {
    // QB tier 1 tops out at overall rank 9 and tier 2 opens at 12, a 3-rank
    // gap. Against one round of picks that gap saturates a 2-team room and
    // reads 0.75 in a 4-team room; the old fixed /12 gave 0.2 in both.
    const twoTeam = roomReport(2).positions.find((entry) => entry.position === "QB");
    const fourTeam = roomReport(4).positions.find((entry) => entry.position === "QB");
    expect(twoTeam?.tier.overallBoardGap).toBe(3);
    expect(twoTeam?.tier.signal).toBe(0.7);
    expect(fourTeam?.tier.signal).toBe(0.5);
  });

  it("counts the gap to the next tier in picks, and in one pick when it is one", () => {
    const quarterback = roomReport(2).positions.find((entry) => entry.position === "QB");
    if (!quarterback) throw new Error("the fixture has a quarterback entry");
    expect(describeRedraftTier(quarterback)).toContain("about 3 overall picks down the board.");
    expect(
      describeRedraftTier({ ...quarterback, tier: { ...quarterback.tier, overallBoardGap: 1 } })
    ).toContain("about 1 overall pick down the board.");
  });

  it("publishes a 0-100 scarcity score no smaller than the tier signal", () => {
    // The score is max(tier signal, wait signal) scaled to 100, so with the
    // 4-team tier signal pinned at 0.5 above, the published number is bounded
    // below by 50 and above by the scale itself.
    const quarterback = roomReport(4).positions.find((entry) => entry.position === "QB");
    expect(typeof quarterback?.scarcityScore).toBe("number");
    expect(quarterback?.scarcityScore).toBeGreaterThanOrEqual(50);
    expect(quarterback?.scarcityScore).toBeLessThanOrEqual(100);
  });

  it("sizes survival bands from the market spread alone, without expert disagreement", () => {
    // Next user turn in the 4-team room is pick #8. qb-1 sits at ADP 1 with a
    // 1-pick market deviation, so the survival band (floor 6) ends at 7 and he
    // is not a plausible survivor; the combined band, inflated to 13 by his
    // 12-rank expert disagreement, wrongly kept him plausible.
    const quarterback = roomReport(4).positions.find((entry) => entry.position === "QB");
    expect(quarterback?.wait).toMatchObject({
      kind: "measured",
      nextPick: 8,
      survivor: { player: { id: "qb-2" }, pointsDrop: null },
      plausibleSurvivor: { player: { id: "qb-2" } },
      saferSurvivor: { player: { id: "qb-3" } },
    });
  });

  it("prices the wait cost in projected season points when VORP covers both players", () => {
    const withVorp = roomReport(4, {
      vorpValues: new Map([
        ["qb-1", { value: 60 }],
        ["qb-2", { value: 38 }],
      ]),
    });
    const wait = withVorp.positions.find((entry) => entry.position === "QB")?.wait;
    expect(wait).toMatchObject({
      kind: "measured",
      survivor: { player: { id: "qb-2" }, pointsDrop: 22 },
    });
    if (wait?.kind === "measured") {
      expect(describeRedraftWait(wait)).toBe(
        "At pick #8, the market midpoint moves to qb-2. Waiting costs about 22 projected season points (4 consensus spots and 19.6 replacement index points) against the best option now. qb-3 is the safer bet to last, with the whole published range clearing that pick."
      );
    }

    const partialCoverage = roomReport(4, {
      vorpValues: new Map([["qb-1", { value: 60 }]]),
    });
    const partialWait = partialCoverage.positions.find(
      (entry) => entry.position === "QB"
    )?.wait;
    expect(partialWait).toMatchObject({
      kind: "measured",
      survivor: { pointsDrop: null },
    });
  });
});

describe("redraft pick boundaries", () => {
  it.each([[0, 12], [1.5, 12], [1, 1], [3, 2.5]])(
    "rejects pick %p in an invalid pick or room combination with %p teams",
    (pick, teams) => {
      expect(getRedraftTeamAtPick(pick, teams, "snake")).toBeNull();
    }
  );

  it.each([
    { team: 0 }, { team: 2.5 }, { team: 13 }, { rounds: 0 }, { rounds: 1.5 },
  ])("returns no next turn for invalid settings %j", (settings) => {
    expect(getRedraftNextPickForTeam({
      fromPick: 1, team: 3, teams: 12, rounds: 15, draftOrder: "snake", ...settings,
    })).toBeNull();
  });

  it.each(["linear", "snake"] as const)("visits every team once per round in %s order", (draftOrder) => {
    const teams = 5;
    const rounds = 4;
    for (let team = 1; team <= teams; team++) {
      const turns = Array.from({ length: rounds }, (_, round) =>
        getRedraftNextPickForTeam({ fromPick: round * teams + 1, team, teams, rounds, draftOrder })
      );
      expect(turns).toEqual(draftOrder === "linear"
        ? [team, 5 + team, 10 + team, 15 + team]
        : [team, 11 - team, 10 + team, 21 - team]);
    }
  });

  it("keeps turn information but withholds recommendations when rankings are unusable", () => {
    expect(report({ rankingUsable: false })).toMatchObject({
      userOnClock: true, nextUserPick: 1, followingUserPick: 4,
      guidanceAvailable: false, playerValues: [], positions: [], mostAtRisk: null,
    });
  });

  it("does not wrap the last pick into another round", () => {
    const final = report({ currentPick: 12 });
    expect(final).toMatchObject({ userOnClock: true, nextUserPick: 12, followingUserPick: null });
    expect(final.positions[0].wait).toMatchObject({ kind: "unmeasurable", reason: "no-next-pick" });
    expect(describeRedraftWait(final.positions[0].wait)).toContain("final turn");
    expect(report({ currentPick: 13 })).toMatchObject({
      userOnClock: false, nextUserPick: null, followingUserPick: null,
    });
  });
});

describe("redraft guidance with incomplete boards", () => {
  function quarterback(overrides: Partial<RedraftDraftDecisionInput> = {}) {
    return roomReport(4, overrides).positions.find((entry) => entry.position === "QB")!;
  }

  it("distinguishes a missing positional board from missing overall ranks", () => {
    const entry = quarterback({ positionBoards: {} });
    expect(entry.tier).toMatchObject({ coverage: "unavailable", tier: null });
    expect(describeRedraftTier(entry)).toContain("No positional tier");
    expect(entry.wait.kind).toBe("measured");
    expect(entry.bestAvailable?.player.id).toBe("qb-1");
  });

  it("removes the last drafted quarterback without filling another team's starter slot", () => {
    const picks = roomFixture().players.filter((p) => p.position === "QB")
      .map((player) => ({ player, teamNumber: 2 }));
    const entry = quarterback({ picks });
    expect(entry.bestAvailable).toBeNull();
    expect(describeRedraftNeed(entry)).toBe("Starter open");
    expect(entry.wait).toMatchObject({ kind: "unmeasurable", reason: "no-ranked-player" });
    expect(describeRedraftWait(entry.wait)).toContain("enough overall ranks");
  });

  it("excludes unranked players even when they have current market prices", () => {
    const players = roomFixture().players.map((p) =>
      p.position === "QB" ? { ...p, rankEcr: undefined, averageRank: 0 } : p
    );
    const result = roomReport(4, { players });
    expect(result.playerValues.some((value) => value.player.position === "QB")).toBe(false);
    expect(result.mostAtRisk?.position).not.toBe("QB");
    expect(quarterback({ players }).wait).toMatchObject({ reason: "no-ranked-player" });
  });

  it("reports limited coverage when the top candidate is missing a reliable price", () => {
    const players = roomFixture().players.map((p) => p.id === "qb-1" ? { ...p, adp: undefined } : p);
    expect(quarterback({ players }).wait).toMatchObject({
      kind: "measured", coverage: "limited", survivor: { player: { id: "qb-2" } },
    });
  });

  it("marks a needed position at maximum risk when every reliable range ends before the next pick", () => {
    const players = roomFixture().players.map((p) => p.position === "QB" ? { ...p, adp: 1, adpStandardDeviation: 1 } : p);
    const entry = quarterback({ players });
    expect(entry.wait).toMatchObject({
      kind: "no-priced-survivor", nextPick: 8, plausibleSurvivor: null, coverage: "supported",
    });
    expect(entry.scarcityScore).toBe(100);
    expect(describeRedraftWait(entry.wait)).not.toContain("uncertainty band");
  });

  it("does not claim a free wait when the projected drop rounds to zero", () => {
    const wait = quarterback({ vorpValues: new Map([
      ["qb-1", { value: 40.1 }], ["qb-2", { value: 40 }],
    ]) }).wait;
    expect(wait).toMatchObject({ kind: "measured", survivor: { pointsDrop: 0.1 } });
    expect(describeRedraftWait(wait)).toContain("less than one projected season point");
  });

  it("identifies the optimistic and safer options without inventing point projections", () => {
    const players = roomFixture().players.map((p) => p.id === "qb-1" ? { ...p, adp: 3 } : p);
    const text = describeRedraftWait(quarterback({ players }).wait);
    expect(text).toContain("midpoint moves to qb-2");
    expect(text).toContain("qb-3 is the safer bet");
    expect(text).toContain("best case, qb-1");
    expect(text).not.toContain("projected season points");
  });

  it("explains whether timing, freshness, or a thin sample prevents a wait estimate", () => {
    const players = roomFixture().players.map((p) => ({ ...p, adpTimesDrafted: 0 }));
    expect(describeRedraftWait(quarterback({ currentPick: 2 }).wait)).toContain("when your pick is live");
    expect(describeRedraftWait(quarterback({ marketCurrent: false }).wait)).toContain("ADP is unavailable");
    expect(describeRedraftWait(quarterback({ players }).wait)).toContain("no ADP sample large enough");
  });
});
