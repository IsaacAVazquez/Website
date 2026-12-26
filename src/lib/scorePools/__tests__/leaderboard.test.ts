import { buildComparisonDistribution, calibrateDistribution, type CalibrationConfig } from "../scorelineModel";
import { buildFieldPicks } from "../field";
import { deriveRiskProfile, recommendPick } from "../leaderboard";
import { devigMoneyline, devigTotals } from "../odds";
import { evaluateCandidates } from "../optimizer";
import { DEFAULT_EXTRA_TIME, DEFAULT_FIELD_CONFIG, DEFAULT_RISK_PARAMS, DEFAULT_SCORING_RULES } from "../defaults";
import { type StandingContext } from "../types";

const RULES = DEFAULT_SCORING_RULES;
const CONFIG: CalibrationConfig = {
  maxGoals: 7,
  defaultRho: -0.1,
  defaultExpectedTotal: 2.6,
};

function standing(overrides: Partial<StandingContext>): StandingContext {
  return {
    myPoints: 50,
    nearestAbovePoints: null,
    nearestBelowPoints: null,
    poolSize: 10,
    gamesRemaining: 5,
    posture: "auto",
    ...overrides,
  };
}

// The tight game from the optimizer tests: home favorite, live draw.
const tight = calibrateDistribution(
  {
    outcome: devigMoneyline({ home: 2.6, draw: 3.0, away: 3.05 }).probabilities,
    totals: { line: 2.5, pOver: devigTotals(2.2, 1.7) as number },
  },
  CONFIG,
);
const tightComparison = buildComparisonDistribution(tight, {
  basis: "ninetyMinutes",
  knockout: false,
  penaltiesCountAsWin: false,
  extraTime: DEFAULT_EXTRA_TIME,
});
const tightCandidates = evaluateCandidates(tightComparison, RULES);
const tightField = buildFieldPicks(tight, DEFAULT_FIELD_CONFIG);

describe("field model", () => {
  it("concentrates the room on the favorite's modal scoreline", () => {
    const heavy = calibrateDistribution(
      {
        outcome: devigMoneyline({ home: 1.25, draw: 6.0, away: 11.0 }).probabilities,
        totals: { line: 2.5 },
      },
      CONFIG,
    );
    const field = buildFieldPicks(heavy, DEFAULT_FIELD_CONFIG);
    expect(field[0].share).toBeCloseTo(DEFAULT_FIELD_CONFIG.modalShare, 10);
    expect(field[0].score.home).toBeGreaterThan(field[0].score.away);
    expect(field.reduce((sum, pick) => sum + pick.share, 0)).toBeCloseTo(1, 10);
  });

  it("puts a visible slice on 1-1 in a tight game", () => {
    const drawPick = tightField.find(
      (pick) => pick.score.home === 1 && pick.score.away === 1,
    );
    expect(drawPick).toBeDefined();
    expect((drawPick as { share: number }).share).toBeGreaterThan(0.05);
  });

  it("known rival picks replace the heuristic wholesale", () => {
    const field = buildFieldPicks(tight, {
      ...DEFAULT_FIELD_CONFIG,
      overrides: [
        { score: { home: 2, away: 1 }, share: 7 },
        { score: { home: 1, away: 1 }, share: 3 },
      ],
    });
    expect(field).toHaveLength(2);
    expect(field[0].share).toBeCloseTo(0.7, 10);
    expect(field[1].share).toBeCloseTo(0.3, 10);
  });
});

describe("risk profile from the standing", () => {
  it("a slim lead late means strong variance aversion", () => {
    const profile = deriveRiskProfile(
      standing({ nearestBelowPoints: 49, gamesRemaining: 2 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    expect(profile.derivedPosture).toBe("protect");
    expect(profile.k).toBeLessThan(-0.4);
  });

  it("a ten-point lead with ten to play protects far less than one point with two", () => {
    const slim = deriveRiskProfile(
      standing({ nearestBelowPoints: 49, gamesRemaining: 2 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    const comfortable = deriveRiskProfile(
      standing({ myPoints: 60, nearestBelowPoints: 50, gamesRemaining: 10 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    expect(slim.k).toBeLessThan(comfortable.k);
    expect(comfortable.k).toBeLessThan(0);
  });

  it("an uncatchable lead frees the pick back to expected points", () => {
    const profile = deriveRiskProfile(
      standing({ myPoints: 80, nearestBelowPoints: 40, gamesRemaining: 3 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    expect(profile.derivedPosture).toBe("neutral");
    expect(Math.abs(profile.k)).toBeLessThan(0.05);
  });

  it("trailing turns the appetite positive, scaled by the deficit", () => {
    const smallDeficit = deriveRiskProfile(
      standing({ nearestAbovePoints: 52, gamesRemaining: 8 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    const bigDeficit = deriveRiskProfile(
      standing({ nearestAbovePoints: 58, gamesRemaining: 2 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    expect(smallDeficit.k).toBeGreaterThan(0);
    expect(bigDeficit.k).toBeGreaterThan(smallDeficit.k);
  });

  it("mid-pack pressures roughly cancel", () => {
    const profile = deriveRiskProfile(
      standing({ nearestAbovePoints: 52, nearestBelowPoints: 48, gamesRemaining: 5 }),
      RULES,
      DEFAULT_RISK_PARAMS,
    );
    expect(Math.abs(profile.k)).toBeLessThan(0.15);
  });

  it("names both gaps mid-pack, and only calls it a lead with nobody above", () => {
    const say = (overrides: Partial<StandingContext>) =>
      deriveRiskProfile(standing({ myPoints: 41, gamesRemaining: 9, ...overrides }), RULES, DEFAULT_RISK_PARAMS).explanation;

    expect(say({ nearestAbovePoints: 44, nearestBelowPoints: 39 })).toMatch(/^You're 3 back and 2 clear with 9 games left, so the play is to move with the field/);
    expect(say({ nearestAbovePoints: 61, nearestBelowPoints: 21, gamesRemaining: 1 })).toMatch(/^You're 20 back and 20 clear with 1 game left, so it makes sense to accept variance/);
    expect(say({ nearestBelowPoints: 39 })).toMatch(/^You lead by 2 with 9 games left, so the play is/);
    expect(say({ nearestAbovePoints: 44 })).toMatch(/^You trail by 3 with 9 games left, so it makes sense/);
  });

  it("says a forced approach was set by hand when no gap backs it", () => {
    const say = (overrides: Partial<StandingContext>) =>
      deriveRiskProfile(standing(overrides), RULES, DEFAULT_RISK_PARAMS).explanation;

    expect(say({ posture: "protect", nearestAbovePoints: 52 })).toMatch(/^You trail by 2 with 5 games left, and this pool is set to protect the lead, so the play is/);
    expect(say({ posture: "chase", nearestBelowPoints: 48 })).toMatch(/^You lead by 2 with 5 games left, and this pool is set to chase, so it makes sense/);
    expect(say({ posture: "protect" })).toMatch(/^With 5 games left, this pool is set to protect the lead, so/);
  });

  it("gives the pool's own setting as the reason whenever the approach is set by hand", () => {
    const say = (overrides: Partial<StandingContext>) =>
      deriveRiskProfile(standing(overrides), RULES, DEFAULT_RISK_PARAMS).explanation;

    expect(say({ posture: "neutral", nearestAbovePoints: 70, nearestBelowPoints: 49 })).toBe(
      "You're 20 back and 1 clear with 5 games left, and this pool is set to neutral, so straight expected points is the play.",
    );
    expect(say({ posture: "neutral", nearestBelowPoints: 49 })).toMatch(/^You lead by 1 with 5 games left, and this pool is set to neutral/);
    expect(say({ posture: "protect", nearestAbovePoints: 70, nearestBelowPoints: 49 })).toMatch(/1 clear with 5 games left, and this pool is set to protect the lead/);
  });

  it("only says the pressures cancel, or that nobody is near, when that is so", () => {
    const read = (overrides: Partial<StandingContext>) => {
      const { k, explanation } = deriveRiskProfile(standing(overrides), RULES, DEFAULT_RISK_PARAMS);
      expect(k).toBe(0);
      return explanation;
    };

    expect(read({ nearestAbovePoints: 54, nearestBelowPoints: 48, gamesRemaining: 9 })).toMatch(/^You're 4 back and 2 clear with 9 games left, so the pressures roughly cancel/);
    expect(read({ nearestAbovePoints: 51, gamesRemaining: 38 })).toMatch(/^You trail by 1 with 38 games left, which isn't enough to change the approach/);
    expect(read({ nearestAbovePoints: 50, gamesRemaining: 0 })).toMatch(/^You're level with the rival above with 0 games left/);
    expect(read({})).toBe("With 5 games left and no tight race on either side, straight expected points is the play.");
  });

  it("prints a level total in words and a fractional gap without float noise", () => {
    const say = (overrides: Partial<StandingContext>) =>
      deriveRiskProfile(standing(overrides), RULES, DEFAULT_RISK_PARAMS).explanation;

    expect(say({ nearestBelowPoints: 50 })).toMatch(/^You're level at the top with 5 games left/);
    expect(say({ myPoints: 50.1, nearestAbovePoints: 52.3 })).toMatch(/^You trail by 2.2 with/);
  });

  it("forced postures override the derivation", () => {
    expect(
      deriveRiskProfile(standing({ posture: "neutral", nearestBelowPoints: 49 }), RULES, DEFAULT_RISK_PARAMS).k,
    ).toBe(0);
    expect(
      deriveRiskProfile(
        standing({ posture: "chase", nearestAbovePoints: null }),
        RULES,
        DEFAULT_RISK_PARAMS,
      ).k,
    ).toBeGreaterThan(0);
  });
});

describe("standing-aware recommendation", () => {
  it("neutral posture takes the raw expected-points winner (the draw)", () => {
    const rec = recommendPick(
      tightCandidates,
      tightField,
      tightComparison,
      RULES,
      standing({ posture: "neutral" }),
      DEFAULT_RISK_PARAMS,
    );
    expect(rec.recommended.score).toEqual({ home: 1, away: 1 });
  });

  it("protecting a slim lead moves the pick to the field's chalk", () => {
    const rec = recommendPick(
      tightCandidates,
      tightField,
      tightComparison,
      RULES,
      standing({ posture: "protect", nearestBelowPoints: 49, gamesRemaining: 2 }),
      DEFAULT_RISK_PARAMS,
    );
    expect(rec.recommended.score).toEqual(tightField[0].score);
    // Moving with the room collapses the variance of the points gap.
    expect(rec.recommended.relative.standardDeviation).toBeLessThan(
      rec.candidates.find(
        (pick) => pick.score.home === 1 && pick.score.away === 1,
      )!.relative.standardDeviation,
    );
  });

  it("chasing surfaces a real differentiator with low field ownership", () => {
    const rec = recommendPick(
      tightCandidates,
      tightField,
      tightComparison,
      RULES,
      standing({ posture: "chase", nearestAbovePoints: 58, gamesRemaining: 2 }),
      DEFAULT_RISK_PARAMS,
    );
    expect(rec.differentiator).not.toBeNull();
    const diff = rec.differentiator!;
    expect(diff.fieldShare).toBeLessThanOrEqual(DEFAULT_RISK_PARAMS.diffMaxFieldShare);
    // A differentiator has to be competitive on expected points, not a punt.
    const topEp = Math.max(...rec.candidates.map((pick) => pick.expectedPoints));
    expect(diff.expectedPoints).toBeGreaterThanOrEqual(topEp - DEFAULT_RISK_PARAMS.diffEpWindow);
  });

  it("the safest pick prefers expected points among equal floors, not a shadow scoreline", () => {
    // Every home-win pick banks on every home win, so their floors tie
    // exactly; a 7-6 must never beat the real chalk on float noise.
    const rec = recommendPick(
      tightCandidates,
      tightField,
      tightComparison,
      RULES,
      standing({ posture: "neutral" }),
      DEFAULT_RISK_PARAMS,
    );
    expect(rec.safest.score).toEqual({ home: 1, away: 0 });
  });

  it("the safest pick maximizes the chance of banking something", () => {
    const rec = recommendPick(
      tightCandidates,
      tightField,
      tightComparison,
      RULES,
      standing({}),
      DEFAULT_RISK_PARAMS,
    );
    const topEp = Math.max(...rec.candidates.map((pick) => pick.expectedPoints));
    expect(rec.safest.expectedPoints).toBeGreaterThanOrEqual(
      topEp - DEFAULT_RISK_PARAMS.safetyEpWindow,
    );
    // Nothing in the near-top band should have a better floor.
    for (const pick of rec.candidates) {
      if (pick.expectedPoints >= topEp - DEFAULT_RISK_PARAMS.safetyEpWindow) {
        expect(rec.safest.pAnyPoints).toBeGreaterThanOrEqual(pick.pAnyPoints - 1e-12);
      }
    }
  });
});

describe("confidence", () => {
  it("a heavy favorite reads high and a spread coin flip reads low", () => {
    const heavy = calibrateDistribution(
      {
        outcome: devigMoneyline({ home: 1.22, draw: 6.5, away: 12.0 }).probabilities,
        totals: { line: 2.5 },
      },
      CONFIG,
    );
    const heavyComparison = buildComparisonDistribution(heavy, {
      basis: "ninetyMinutes",
      knockout: false,
      penaltiesCountAsWin: false,
      extraTime: DEFAULT_EXTRA_TIME,
    });
    const heavyRec = recommendPick(
      evaluateCandidates(heavyComparison, RULES),
      buildFieldPicks(heavy, DEFAULT_FIELD_CONFIG),
      heavyComparison,
      RULES,
      standing({}),
      DEFAULT_RISK_PARAMS,
    );
    expect(heavyRec.confidence.level).toBe("high");

    const flip = calibrateDistribution(
      {
        outcome: devigMoneyline({ home: 2.9, draw: 3.15, away: 2.9 }).probabilities,
        totals: { line: 3.5, pOver: 0.52 },
      },
      CONFIG,
    );
    const flipComparison = buildComparisonDistribution(flip, {
      basis: "ninetyMinutes",
      knockout: false,
      penaltiesCountAsWin: false,
      extraTime: DEFAULT_EXTRA_TIME,
    });
    const flipRec = recommendPick(
      evaluateCandidates(flipComparison, RULES),
      buildFieldPicks(flip, DEFAULT_FIELD_CONFIG),
      flipComparison,
      RULES,
      standing({}),
      DEFAULT_RISK_PARAMS,
    );
    expect(flipRec.confidence.level).toBe("low");
    expect(flipRec.confidence.outcomeConcentration).toBeLessThan(
      heavyRec.confidence.outcomeConcentration,
    );
  });
});
