// ============================================================
// Engine orchestration — markets in, an explained pick out
//
// analyzeFixture runs the full chain: de-vig → context shading →
// market-calibrated scoreline distribution → the comparison
// distribution the pool actually scores → expected points for every
// candidate → the standing-aware recommendation, with a
// plain-language reason and a recheck list. Pure and synchronous,
// so it runs the same in tests, on the server, and in the browser.
// ============================================================

import { applyContextAdjustments, suggestContextFlags } from "./context";
import { buildFieldPicks } from "./field";
import { assessConfidence, recommendPick } from "./leaderboard";
import { devigMoneyline, devigTotals } from "./odds";
import { evaluateCandidate, evaluateCandidates } from "./optimizer";
import {
  buildComparisonDistribution,
  calibrateDistribution,
  outcomeOfScore,
} from "./scorelineModel";
import { sameScoreline } from "./scoring";
import type {
  CalibrationTargets,
  ComparisonDistribution,
  ConfidenceLevel,
  ContextFlagKey,
  FixtureAnalysis,
  FixtureInput,
  MarketInputs,
  MovementSummary,
  OutcomeProbabilities,
  PickRecommendation,
  PoolAnalysisConfig,
  Scoreline,
  ScorelineDistribution,
  ScoringRules,
  StandingsTeam,
} from "./types";

// ─── Fixture analysis ────────────────────────────────────────────────────────

export interface AnalyzeOptions {
  /** ISO timestamp treated as "now" for staleness and lock checks. */
  now?: string;
  /** Standings rows for deriving suggested flags when the caller has them. */
  standings?: StandingsTeam[];
}

/** When picks close: the kickoff less the pool's lock offset, as an ISO timestamp. */
export function lockTimeFor(kickoff: string, lockOffsetMinutes: number): string {
  return new Date(new Date(kickoff).getTime() - lockOffsetMinutes * 60_000).toISOString();
}

export function analyzeFixture(
  fixture: FixtureInput,
  pool: PoolAnalysisConfig,
  options: AnalyzeOptions = {},
): FixtureAnalysis {
  const now = options.now ?? new Date().toISOString();
  const { markets } = fixture;

  // 1. De-vig the moneyline (and totals when priced).
  const { probabilities, overround } = devigMoneyline(markets.moneyline, pool.devigMethod);
  const pOver = markets.totals
    ? devigTotals(markets.totals.over, markets.totals.under, pool.devigMethod)
    : null;

  // 2. Context flags shade the calibration targets, not the finished grid.
  const baseTargets: CalibrationTargets = {
    outcome: probabilities,
    ...(markets.totals
      ? { totals: { line: markets.totals.line, ...(pOver !== null ? { pOver } : {}) } }
      : {}),
  };
  const suggested =
    fixture.suggestedFlags ??
    suggestContextFlags(fixture.homeTeam, fixture.awayTeam, options.standings);
  const context = applyContextAdjustments(
    baseTargets,
    fixture.flags,
    pool.model.context,
  );

  // 3. Calibrate. When flags want the total moved but the totals anchor is a
  //    priced market, calibrate to the market first and rescale that total.
  const calibrationConfig = {
    maxGoals: pool.model.maxGoals,
    defaultRho: pool.model.defaultRho,
    defaultExpectedTotal: pool.model.defaultExpectedTotal,
  };
  let distribution: ScorelineDistribution;
  if (context.totalFactor !== 1) {
    const marketCalibrated = calibrateDistribution(context.targets, calibrationConfig);
    distribution = calibrateDistribution(
      {
        ...context.targets,
        totals: undefined,
        expectedTotalOverride: marketCalibrated.expectedTotal * context.totalFactor,
      },
      calibrationConfig,
    );
    const from = marketCalibrated.expectedTotal.toFixed(2);
    const to = distribution.expectedTotal.toFixed(2);
    // A total already at the model's floor has nowhere to move.
    if (from !== to) {
      distribution.diagnostics.notes.push(`Context flags moved the expected total from ${from} to ${to}.`);
    }
  } else {
    distribution = calibrateDistribution(context.targets, calibrationConfig);
  }

  // 4. The distribution the pool scores, per the basis flag.
  const comparison = buildComparisonDistribution(distribution, {
    basis: pool.rules.basis,
    knockout: fixture.knockout,
    penaltiesCountAsWin: pool.rules.penaltiesCountAsWin,
    extraTime: pool.model.extraTime,
  });

  // 5. Expected points for every candidate, then the standing-aware pick.
  const candidates = evaluateCandidates(comparison, pool.rules);
  const fieldPicks = buildFieldPicks(distribution, pool.field);
  const recommendation = recommendPick(
    candidates,
    fieldPicks,
    comparison,
    pool.rules,
    pool.standing,
    pool.risk,
    // Known rival picks are the actual opponent; the heuristic field only
    // stands in when no real picks are configured.
    pool.field.overrides && pool.field.overrides.length > 0 ? fieldPicks : undefined,
  );
  recommendation.reason = buildReason(
    fixture,
    pool,
    probabilities,
    distribution,
    comparison,
    recommendation,
    context.applied,
  );

  const locksAt = lockTimeFor(fixture.kickoff, pool.lockOffsetMinutes);

  return {
    fixtureId: fixture.id,
    homeTeam: fixture.homeTeam,
    awayTeam: fixture.awayTeam,
    kickoff: fixture.kickoff,
    locksAt,
    knockout: fixture.knockout,
    stage: fixture.stage,
    market: {
      probabilities,
      overround,
      totalsLine: markets.totals?.line ?? null,
      fetchedAt: markets.fetchedAt ?? null,
      bookmaker: markets.bookmaker ?? null,
      manual: markets.manual ?? false,
    },
    appliedFlags: context.applied,
    contextAudit: context.audit,
    suggestedFlags: suggested,
    distribution,
    comparison,
    recommendation,
    recheck: buildRecheckList(fixture, pool, distribution, suggested, now),
    asOf: now,
  };
}

// ─── Reasons and recheck lists ───────────────────────────────────────────────

/** How far apart the two win chances can sit before a sentence stops calling the game close. */
const CLOSE_GAP = 0.15;

function formatScore(pick: { score: Scoreline }): string {
  return `${pick.score.home}-${pick.score.away}`;
}

/** Each context flag as the words a reader sees, never its key. */
function flagWords(fixture: FixtureInput): Record<ContextFlagKey, string> {
  return {
    deadRubber: "a dead rubber",
    drawSuitsBoth: "a draw suiting both sides",
    mustWinHome: `a must-win for ${fixture.homeTeam}`,
    mustWinAway: `a must-win for ${fixture.awayTeam}`,
    rotationRiskHome: `rotation risk for ${fixture.homeTeam}`,
    rotationRiskAway: `rotation risk for ${fixture.awayTeam}`,
  };
}

/** Expected points as the page prints them, so no sentence calls two equal figures different. */
function printed(points: number): number {
  return Number(points.toFixed(2));
}

function buildReason(
  fixture: FixtureInput,
  pool: PoolAnalysisConfig,
  market: OutcomeProbabilities,
  distribution: ScorelineDistribution,
  comparison: ComparisonDistribution,
  recommendation: PickRecommendation,
  appliedFlags: ContextFlagKey[],
): string {
  const { recommended, risk, fieldPicks, candidates } = recommendation;
  const { rules, standing } = pool;
  const outcome = outcomeOfScore(recommended.score);
  const fieldModal = fieldPicks[0];
  const matchesField = fieldModal && sameScoreline(fieldModal.score, recommended.score);
  const epTop = candidates.reduce(
    (best, pick) => (pick.expectedPoints > best.expectedPoints ? pick : best),
    candidates[0],
  );
  const favorite =
    distribution.outcome.home >= distribution.outcome.away ? fixture.homeTeam : fixture.awayTeam;
  const close = Math.abs(market.home - market.away) < CLOSE_GAP;
  const parts: string[] = [];

  // A tie at the top is still the top, and the sums carry float noise.
  const epTopIsRecommended = recommended.expectedPoints >= epTop.expectedPoints - 1e-9;
  // A level pick banks the difference points on every draw, unless the pool pays
  // none or a shootout settles every level game.
  const drawPays =
    outcome === "draw" &&
    epTopIsRecommended &&
    comparison.outcome.draw > 0 &&
    rules.correctDifference > 0 &&
    rules.exact >= rules.correctDifference;
  const bestWin = Math.max(
    ...candidates.filter((pick) => outcomeOfScore(pick.score) !== "draw").map((pick) => pick.expectedPoints),
  );
  const ahead =
    printed(epTop.expectedPoints) > printed(recommended.expectedPoints)
      ? `Expected points has ${formatScore(epTop)} ahead`
      : `Expected points has ${formatScore(epTop)} and ${formatScore(recommended)} level`;

  if (drawPays && rules.basis === "ninetyMinutes" && fixture.knockout) {
    parts.push(
      `${close ? "This looks tight, and under" : "Under"} 90-minute scoring a knockout that stays level through 90 pays the draw pick even when it's settled on penalties, so ${formatScore(recommended)} collects on every level scoreline.`,
    );
  } else if (
    drawPays &&
    close &&
    distribution.expectedTotal < 3.05 &&
    printed(recommended.expectedPoints) > printed(bestWin)
  ) {
    parts.push(
      `The market has this close and the expected total is ${distribution.expectedTotal < 2.45 ? "low" : "moderate"}, so ${formatScore(recommended)} banks the difference points on every draw and edges the narrow ${favorite} picks on expected points.`,
    );
  } else if (risk.derivedPosture === "protect" && !epTopIsRecommended && matchesField) {
    const leads =
      standing.nearestAbovePoints === null &&
      standing.nearestBelowPoints !== null &&
      standing.nearestBelowPoints < standing.myPoints;
    parts.push(
      `${ahead}, but you're protecting ${leads ? "a lead" : "your place"}, so staying with the field on ${formatScore(recommended)} keeps the gap variance down and lets the shared result cancel.`,
    );
  } else if (matchesField && epTopIsRecommended) {
    const winner =
      outcome === "draw" ? "" : ` for ${outcome === "home" ? fixture.homeTeam : fixture.awayTeam}`;
    // The grid on the page covers 90 minutes and the pool can score past that, so
    // the likeliest score has to be the same one in both.
    const { home, away } = recommended.score;
    const isModal =
      candidates.every((pick) => pick.pExact <= recommended.pExact) &&
      distribution.grid.flat().every((p) => p <= distribution.grid[home][away]);
    parts.push(
      `The best pick here is also the score the pool is most likely to pick. ${formatScore(recommended)}${winner} ${isModal ? "is the modal score and" : "has"} the best expected points, so there's nothing to gain by diverging.`,
    );
  } else if (
    standing.nearestAbovePoints !== null &&
    standing.nearestAbovePoints > standing.myPoints &&
    risk.derivedPosture === "chase" &&
    recommended === recommendation.differentiator
  ) {
    parts.push(
      `You need to make ground and ${formatScore(fieldModal)} is the score the field is most likely on, so ${formatScore(recommended)} is the quality differentiator since the model has it ${epTopIsRecommended ? "on top" : `within ${pool.risk.diffEpWindow} points of the top`} on expected points with almost nobody on it.`,
    );
  } else if (epTopIsRecommended) {
    parts.push(
      `${formatScore(recommended)} comes out on top of the expected-points table against the whole scoreline distribution, not just the most likely single result.`,
    );
  } else {
    // Only the variance term can put a pick past the top one, so the sign of k says which way.
    parts.push(
      `${ahead}, but your standing and risk approach favor ${formatScore(recommended)}, which swings the gap to your nearest rival ${risk.k > 0 ? "more" : "less"}.`,
    );
  }

  if (appliedFlags.length > 0) {
    const words = flagWords(fixture);
    parts.push(
      `The numbers are shaded for ${appliedFlags.map((flag) => words[flag]).join(" and ")}.`,
    );
  }

  if (recommendation.confidence.level === "low") {
    parts.push(
      close
        ? "It's a genuine coin flip, so treat the edge here as thin."
        : "Confidence is low here, so treat the edge as thin.",
    );
  }
  return parts.join(" ");
}

/**
 * What a pick the reader made is worth, how sure it is, and why. The
 * recommendation's own figures describe the recommended score only, so any
 * other score is priced here against the same distribution.
 */
export function readPick(
  score: Scoreline,
  analysis: FixtureAnalysis,
  rules: ScoringRules,
): { expectedPoints: number; confidence: ConfidenceLevel; reason: string } {
  const { comparison, recommendation } = analysis;
  const { recommended, confidence, reason, fieldExpectedPoints } = recommendation;
  if (sameScoreline(score, recommended.score)) {
    return { expectedPoints: recommended.expectedPoints, confidence: confidence.level, reason };
  }

  const own = evaluateCandidate(score, comparison, rules);
  const outcome = outcomeOfScore(score);
  // A pool that counts a shootout winner never scores a draw, so a level pick
  // earns only when the game ends on that exact score.
  const exactOnly = outcome === "draw" && comparison.outcome.draw === 0;
  const chance = exactOnly
    ? comparison.cells.reduce((sum, cell) => (sameScoreline(cell.score, score) ? sum + cell.probability : sum), 0)
    : comparison.outcome[outcome];
  const event = exactOnly
    ? `the game ending ${formatScore(own)}`
    : outcome === "draw"
      ? "a draw"
      : `${outcome === "home" ? analysis.homeTeam : analysis.awayTeam} winning`;
  const share = chance < 0.01 ? "under 1" : String(Math.round(chance * 100));
  const theirs = `${recommended.expectedPoints.toFixed(2)} for the recommended ${formatScore(recommended)}`;
  const against =
    printed(own.expectedPoints) > printed(recommended.expectedPoints)
      ? `, more than the ${theirs}, which your standing and risk approach favor`
      : ` against ${theirs}`;
  return {
    expectedPoints: own.expectedPoints,
    confidence: assessConfidence(own.pExact, chance, own.expectedPoints - fieldExpectedPoints).level,
    reason: `This is your own pick. The model has ${event} ${share}% of the time, and ${formatScore(own)} is worth ${own.expectedPoints.toFixed(2)} expected points${against}.`,
  };
}

function buildRecheckList(
  fixture: FixtureInput,
  pool: PoolAnalysisConfig,
  distribution: ScorelineDistribution,
  suggested: FixtureAnalysis["suggestedFlags"],
  now: string,
): string[] {
  const recheck: string[] = [];
  const { markets } = fixture;

  if (markets.fetchedAt) {
    const ageMinutes = (new Date(now).getTime() - new Date(markets.fetchedAt).getTime()) / 60_000;
    if (ageMinutes > pool.staleOddsMinutes) {
      // Days past 48 hours, the same switch the page's age stamps make.
      const hours = Math.round(ageMinutes / 60);
      const age = hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`;
      recheck.push(
        `The odds are about ${age} old, so check for line movement before you lock.`,
      );
    }
  } else {
    recheck.push("The odds carry no timestamp, so treat them as possibly stale.");
  }
  if (markets.manual) {
    recheck.push("These odds were entered by hand; re-check them against a live book if you can.");
  }
  if (!markets.totals) {
    recheck.push(
      `No totals market was available, so the expected total leans on a default of ${pool.model.defaultExpectedTotal} goals.`,
    );
  }
  if (fixture.lineupsConfirmed === false) {
    recheck.push("Lineups aren't confirmed yet; rotation would change the totals side of this.");
  }
  const applied = new Set(Object.entries(fixture.flags ?? {}).filter(([, v]) => v).map(([k]) => k));
  const pendingSuggestions = suggested.filter((s) => !applied.has(s.flag));
  const words = flagWords(fixture);
  for (const suggestion of pendingSuggestions) {
    recheck.push(
      `${suggestion.reason} That suggests ${words[suggestion.flag]}, and the flag is not applied yet.`,
    );
  }
  if (!distribution.diagnostics.converged) {
    recheck.push(
      "Calibration couldn't match every market number exactly; the notes under the scoreline distribution show what gave.",
    );
  }
  return recheck;
}

// ─── Line movement ───────────────────────────────────────────────────────────

/**
 * Compare the earliest and latest odds snapshots for a fixture. Every
 * snapshot is kept rather than overwritten precisely so this stays queryable.
 */
export function summarizeLineMovement(
  history: MarketInputs[],
  devigMethod: PoolAnalysisConfig["devigMethod"] = "proportional",
): MovementSummary | null {
  const dated = history
    .filter((entry) => entry.fetchedAt)
    .sort((a, b) => (a.fetchedAt as string).localeCompare(b.fetchedAt as string));
  if (dated.length < 2) return null;
  const first = dated[0];
  const last = dated[dated.length - 1];
  const firstProbs = devigMoneyline(first.moneyline, devigMethod).probabilities;
  const lastProbs = devigMoneyline(last.moneyline, devigMethod).probabilities;
  return {
    from: first.fetchedAt as string,
    to: last.fetchedAt as string,
    snapshots: dated.length,
    outcomeDelta: {
      home: lastProbs.home - firstProbs.home,
      draw:
        lastProbs.draw !== undefined && firstProbs.draw !== undefined
          ? lastProbs.draw - firstProbs.draw
          : null,
      away: lastProbs.away - firstProbs.away,
    },
    totalLineDelta:
      last.totals && first.totals ? last.totals.line - first.totals.line : null,
  };
}
