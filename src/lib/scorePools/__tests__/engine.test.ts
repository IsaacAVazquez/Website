import { analyzeFixture, readPick, summarizeLineMovement } from "../engine";
import { createDefaultPoolConfig } from "../defaults";
import { type FixtureInput, type MarketInputs } from "../types";

const NOW = "2026-07-10T12:00:00.000Z";

function fixture(overrides: Partial<FixtureInput> = {}): FixtureInput {
  return {
    id: "final-1",
    kickoff: "2026-07-11T19:00:00.000Z",
    homeTeam: "Alpha",
    awayTeam: "Beta",
    knockout: false,
    markets: {
      moneyline: { home: 2.6, draw: 3.0, away: 3.05 },
      totals: { line: 2.5, over: 2.2, under: 1.7 },
      fetchedAt: "2026-07-10T09:00:00.000Z",
      bookmaker: "book",
    },
    ...overrides,
  };
}

describe("analyzeFixture end to end", () => {
  const pool = createDefaultPoolConfig();
  const analysis = analyzeFixture(fixture(), pool, { now: NOW });

  it("produces a coherent, stamped analysis", () => {
    expect(analysis.asOf).toBe(NOW);
    expect(analysis.market.fetchedAt).toBe("2026-07-10T09:00:00.000Z");
    const { home, draw, away } = analysis.market.probabilities;
    expect(home + (draw as number) + away).toBeCloseTo(1, 10);
    expect(analysis.market.overround).toBeGreaterThan(0);
    const gridSum = analysis.distribution.grid
      .flat()
      .reduce((sum, p) => sum + p, 0);
    expect(gridSum).toBeCloseTo(1, 10);
    expect(analysis.recommendation.candidates.length).toBe(64);
    expect(analysis.recommendation.reason.length).toBeGreaterThan(20);
  });

  it("locks one hour before kickoff by default", () => {
    expect(analysis.locksAt).toBe("2026-07-11T18:00:00.000Z");
  });

  it("recommends the draw in the tight game under default neutral-ish standing", () => {
    expect(analysis.recommendation.recommended.score).toEqual({ home: 1, away: 1 });
  });
});

describe("reasons", () => {
  const TOP_CLAIM = /comes out on top|best expected points|edges the narrow|has it on top/;
  const reasonFor = (standing: Partial<ReturnType<typeof createDefaultPoolConfig>["standing"]>, moneyline = { home: 2.6, draw: 3.0, away: 3.05 }) => {
    const pool = createDefaultPoolConfig();
    pool.standing = { ...pool.standing, myPoints: 50, ...standing };
    const { recommendation } = analyzeFixture(
      fixture({ markets: { moneyline, totals: { line: 2.5, over: 1.9, under: 1.9 }, fetchedAt: NOW } }),
      pool,
      { now: NOW },
    );
    const top = Math.max(...recommendation.candidates.map((pick) => pick.expectedPoints));
    return { ...recommendation, isTop: recommendation.recommended.expectedPoints >= top - 1e-9 };
  };

  it("claims the top of the expected points table only for the pick that is there", () => {
    let below = 0;
    for (const home of [1.4, 2.1, 2.6, 4.5]) {
      for (const [above, under] of [[null, null], [null, 49], [58, null], [52, 48], [51, 40]]) {
        for (const posture of ["auto", "protect", "chase", "neutral"] as const) {
          const rec = reasonFor(
            { nearestAbovePoints: above, nearestBelowPoints: under, gamesRemaining: 2, posture },
            { home, draw: 3.4, away: 1 / Math.max(0.05, 1.06 - 1 / home - 1 / 3.4) },
          );
          if (!rec.isTop) {
            below += 1;
            expect(rec.reason).not.toMatch(TOP_CLAIM);
          }
        }
      }
    }
    expect(below).toBeGreaterThan(0);
  });

  it("calls it protecting a lead only when nobody is above", () => {
    expect(reasonFor({ nearestBelowPoints: 49, gamesRemaining: 2 }).reason).toMatch(/you're protecting a lead/);
    expect(reasonFor({ nearestAbovePoints: 51, nearestBelowPoints: 49, gamesRemaining: 2, posture: "protect" }).reason).toMatch(
      /you're protecting your place/,
    );
    expect(reasonFor({ gamesRemaining: 2, posture: "protect" }, { home: 1.4, draw: 4.8, away: 8 }).reason).not.toMatch(/protecting a lead/);
  });

  it("names the score that is ahead, and which way the pick swings the gap", () => {
    const chasing = { nearestAbovePoints: 52, gamesRemaining: 2 };
    expect(reasonFor(chasing, { home: 1.4, draw: 4.8, away: 8 }).reason).toBe(
      "Expected points has 1-0 ahead, but your standing and risk approach favor 2-0, which swings the gap to your nearest rival more.",
    );
  });

  it("says a level pick in a knockout is off the top when it is", () => {
    const pool = createDefaultPoolConfig();
    pool.standing = { ...pool.standing, myPoints: 20, nearestAbovePoints: 40 };
    const { recommendation } = analyzeFixture(
      fixture({
        knockout: true,
        markets: { moneyline: { home: 1.5, draw: 4.3, away: 6.5 }, totals: { line: 2.5, over: 1.9, under: 1.9 }, fetchedAt: NOW },
      }),
      pool,
      { now: NOW },
    );
    expect(recommendation.recommended.score).toEqual({ home: 1, away: 1 });
    expect(recommendation.reason).toMatch(/^Expected points has 1-0 ahead, but your standing and risk approach favor 1-1/);
  });

  // Every claim is read back against the numbers the page prints beside it.
  it("says only what the numbers beside it say", () => {
    const seen = { modal: 0, notModal: 0, close: 0, notClose: 0, ahead: 0, chase: 0, more: 0 };
    const shown = (points: number) => Number(points.toFixed(2));
    for (const [home, draw, away] of [[1.7, 3.8, 5], [1.25, 6, 11], [2.55, 3.05, 3], [1.5, 4.3, 6.5], [1.95, 3.1, 4.6], [3.4, 3.2, 2.2]]) {
      for (const [above, below] of [[null, null], [null, 49], [70, 49], [51, 49]]) {
        for (const knockout of [false, true]) {
          const pool = createDefaultPoolConfig();
          if (above === 51) pool.rules = { ...pool.rules, exact: 3, correctDifference: 1, correctOutcome: 1, basis: "finalResult" };
          pool.standing = { ...pool.standing, myPoints: 50, nearestAbovePoints: above, nearestBelowPoints: below, gamesRemaining: 1 };
          const analysis = analyzeFixture(
            fixture({ knockout, markets: { moneyline: { home, draw, away }, totals: { line: 2.5, over: 2.1, under: 1.78 }, fetchedAt: NOW } }),
            pool,
            { now: NOW },
          );
          const { recommended, reason, candidates, differentiator } = analysis.recommendation;
          const { probabilities } = analysis.market;
          const top = Math.max(...candidates.map((pick) => pick.expectedPoints));

          const likeliest = Math.max(...analysis.distribution.grid.flat());
          if (/is the modal score/.test(reason)) {
            seen.modal += 1;
            expect(analysis.distribution.grid[recommended.score.home][recommended.score.away]).toBe(likeliest);
            expect(recommended.pExact).toBe(Math.max(...candidates.map((pick) => pick.pExact)));
          } else if (/has the best expected points/.test(reason)) seen.notModal += 1;

          if (/looks tight|has this close|coin flip/.test(reason)) {
            seen.close += 1;
            expect(Math.abs(probabilities.home - probabilities.away)).toBeLessThan(0.15);
          } else seen.notClose += 1;

          if (/ ahead, but/.test(reason)) {
            seen.ahead += 1;
            expect(shown(top)).toBeGreaterThan(shown(recommended.expectedPoints));
          }
          if (/You need to make ground/.test(reason)) {
            seen.chase += 1;
            expect(above).not.toBeNull();
            expect(recommended).toBe(differentiator);
          }
          for (const { score } of candidates) {
            const own = readPick(score, analysis, pool.rules);
            if (!/, more than the/.test(own.reason)) continue;
            seen.more += 1;
            expect(shown(own.expectedPoints)).toBeGreaterThan(shown(recommended.expectedPoints));
          }
        }
      }
    }
    expect(Object.entries(seen).filter(([, count]) => count === 0)).toEqual([]);
  });
});

describe("a pick the reader made", () => {
  const pool = createDefaultPoolConfig();
  const heavy = analyzeFixture(
    fixture({ markets: { moneyline: { home: 1.4, draw: 4.8, away: 8 }, totals: { line: 2.5, over: 1.9, under: 1.9 }, fetchedAt: NOW } }),
    pool,
    { now: NOW },
  );
  const { recommended, confidence, reason, candidates } = heavy.recommendation;

  it("is priced on its own score, with its own confidence and reason", () => {
    const own = readPick({ home: 0, away: 3 }, heavy, pool.rules);
    const candidate = candidates.find((pick) => pick.score.home === 0 && pick.score.away === 3)!;
    expect(own.expectedPoints).toBeCloseTo(candidate.expectedPoints, 10);
    expect(own.expectedPoints).toBeLessThan(recommended.expectedPoints / 2);
    expect(confidence.level).toBe("high");
    expect(own.confidence).toBe("low");
    expect(own.reason).toBe(
      `This is your own pick. The model has Beta winning ${Math.round(heavy.comparison.outcome.away * 100)}% of the time, and 0-3 is worth ${own.expectedPoints.toFixed(2)} expected points against ${recommended.expectedPoints.toFixed(2)} for the recommended ${recommended.score.home}-${recommended.score.away}.`,
    );
  });

  it("reads like the recommendation when it is the recommended score", () => {
    expect(readPick({ ...recommended.score }, heavy, pool.rules)).toEqual({
      expectedPoints: recommended.expectedPoints,
      confidence: confidence.level,
      reason,
    });
  });

  it("says it is worth more when the standing moved the recommendation off the top", () => {
    const chasing = createDefaultPoolConfig();
    chasing.standing = { ...chasing.standing, myPoints: 50, nearestAbovePoints: 52, gamesRemaining: 2 };
    const analysis = analyzeFixture(
      fixture({ markets: { moneyline: { home: 1.4, draw: 4.8, away: 8 }, totals: { line: 2.5, over: 1.9, under: 1.9 }, fetchedAt: NOW } }),
      chasing,
      { now: NOW },
    );
    expect(readPick({ home: 1, away: 0 }, analysis, chasing.rules).reason).toMatch(
      /worth 1\.89 expected points, more than the 1\.85 for the recommended 2-0, which your standing and risk approach favor\.$/,
    );
  });

  it("gives a level pick its own exact chance when a shootout winner counts as the winner", () => {
    const shootout = createDefaultPoolConfig();
    shootout.rules = { ...shootout.rules, basis: "finalResult", penaltiesCountAsWin: true };
    const analysis = analyzeFixture(fixture({ knockout: true }), shootout, { now: NOW });
    const own = readPick({ home: 1, away: 1 }, analysis, shootout.rules);
    const { pExact } = analysis.recommendation.candidates.find((pick) => pick.score.home === 1 && pick.score.away === 1)!;
    expect(own.expectedPoints).toBeCloseTo(pExact * shootout.rules.exact, 10);
    expect(own.reason).toContain(`The model has the game ending 1-1 ${Math.round(pExact * 100)}% of the time, and 1-1 is worth`);
  });

  it("prices a score past the model's grid", () => {
    const own = readPick({ home: 15, away: 15 }, heavy, pool.rules);
    expect(own.expectedPoints).toBeGreaterThan(0);
    expect(own.reason).toMatch(/The model has a draw \d+% of the time, and 15-15 is worth/);
  });
});

describe("recheck list", () => {
  const pool = createDefaultPoolConfig();

  it("flags stale odds in hours, and in days once they are two days old", () => {
    const staleSince = (fetchedAt: string) =>
      analyzeFixture(
        fixture({ markets: { moneyline: { home: 2.6, draw: 3.0, away: 3.05 }, fetchedAt } }),
        pool,
        { now: NOW },
      ).recheck.join(" ");

    expect(staleSince("2026-07-09T22:00:00.000Z")).toMatch(/about 14 hours old/);
    expect(staleSince("2026-07-08T09:00:00.000Z")).toMatch(/about 2 days old/);
  });

  it("flags hand-entered odds and missing totals", () => {
    const analysis = analyzeFixture(
      fixture({
        markets: {
          moneyline: { home: 2.6, draw: 3.0, away: 3.05 },
          fetchedAt: NOW,
          manual: true,
        },
      }),
      pool,
      { now: NOW },
    );
    const text = analysis.recheck.join(" ");
    expect(text).toMatch(/entered by hand/);
    expect(text).toMatch(/No totals market/);
  });

  it("flags unconfirmed lineups", () => {
    const analysis = analyzeFixture(fixture({ lineupsConfirmed: false }), pool, { now: NOW });
    expect(analysis.recheck.join(" ")).toMatch(/Lineups aren't confirmed/);
  });
});

describe("context flags", () => {
  const pool = createDefaultPoolConfig();

  it("derives suggested flags from standings and surfaces them for confirmation", () => {
    const standings = [
      { team: "Alpha", qualified: true },
      { team: "Beta", qualified: true },
    ];
    const analysis = analyzeFixture(fixture(), pool, { now: NOW, standings });
    expect(analysis.suggestedFlags.map((s) => s.flag)).toContain("deadRubber");
    // The reader gets the flag in words, never its key.
    const recheck = analysis.recheck.join(" ");
    expect(recheck).toMatch(/That suggests a dead rubber, and the flag is not applied yet\./);
    expect(recheck).not.toMatch(/deadRubber|drawSuitsBoth/);
  });

  it("applying drawSuitsBoth raises the draw mass and lowers the total", () => {
    const base = analyzeFixture(fixture(), pool, { now: NOW });
    const shaded = analyzeFixture(
      fixture({ flags: { drawSuitsBoth: true } }),
      pool,
      { now: NOW },
    );
    expect(shaded.distribution.outcome.draw).toBeGreaterThan(base.distribution.outcome.draw);
    expect(shaded.distribution.expectedTotal).toBeLessThan(base.distribution.expectedTotal);
    expect(shaded.appliedFlags).toContain("drawSuitsBoth");
    expect(shaded.contextAudit.length).toBeGreaterThan(0);
  });

  it("a dead rubber scales the priced total down via the two-pass calibration", () => {
    const base = analyzeFixture(fixture(), pool, { now: NOW });
    const dead = analyzeFixture(fixture({ flags: { deadRubber: true } }), pool, { now: NOW });
    expect(dead.distribution.expectedTotal).toBeCloseTo(
      base.distribution.expectedTotal * pool.model.context.deadRubberTotalFactor,
      1,
    );
  });
});

describe("line movement", () => {
  it("summarizes de-vigged movement between the first and latest snapshots", () => {
    const history: MarketInputs[] = [
      {
        moneyline: { home: 2.8, draw: 3.0, away: 2.9 },
        totals: { line: 2.5 },
        fetchedAt: "2026-07-09T09:00:00.000Z",
      },
      {
        moneyline: { home: 2.6, draw: 3.0, away: 3.05 },
        totals: { line: 2.25 },
        fetchedAt: "2026-07-10T09:00:00.000Z",
      },
    ];
    const movement = summarizeLineMovement(history);
    expect(movement).not.toBeNull();
    expect(movement!.snapshots).toBe(2);
    // Home shortened from 2.8 to 2.6, so its de-vigged probability rose.
    expect(movement!.outcomeDelta.home).toBeGreaterThan(0);
    expect(movement!.totalLineDelta).toBeCloseTo(-0.25, 10);
  });

  it("needs at least two timestamped snapshots", () => {
    expect(summarizeLineMovement([])).toBeNull();
    expect(
      summarizeLineMovement([{ moneyline: { home: 2.0, away: 1.9 } }]),
    ).toBeNull();
  });
});
