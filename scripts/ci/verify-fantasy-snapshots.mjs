#!/usr/bin/env node
/**
 * The three gates update-fantasy.yml runs on the fantasy snapshots before it
 * commits them, one per step:
 *
 *   node scripts/ci/verify-fantasy-snapshots.mjs quality    redraft boards and VORP
 *   node scripts/ci/verify-fantasy-snapshots.mjs best-ball  best ball board
 *   node scripts/ci/verify-fantasy-snapshots.mjs adp        redraft ADP coverage and age
 *
 * Each assess function takes a loader and the current time and returns what
 * the step prints, so the rules can be tested on small fixtures. The CLI reads
 * public/data/fantasy, prints the result, writes the step outputs, and sets
 * the exit code.
 */
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join("public", "data", "fantasy");
const FORMATS = ["ppr", "half_ppr", "standard"];
const DAY_MS = 86400000;
const FUTURE_SKEW_TOLERANCE_DAYS = 5 / 1440;

/**
 * The daily-lane window, July through January 12, matching
 * isDailyRefreshWindow. Inside it the sources age out on the daily bands.
 */
export function inDraftSeason(today) {
  return today.getUTCMonth() >= 6 || (today.getUTCMonth() === 0 && today.getUTCDate() <= 12);
}

/** Source age limits in days: warn above `warn`, fail above `fail`. */
export function sourceAgeLimits(today) {
  return inDraftSeason(today) ? { warn: 2, fail: 4 } : { warn: 8, fail: 14 };
}

/**
 * Week 1 opens the Wednesday after Labor Day, the same anchor as
 * getNflRegularSeasonWeek in src/lib/fantasyUtils.ts. From then on the draft
 * market is closed and a dated board is frozen by design.
 */
export function seasonOpened(season, now) {
  const septFirst = new Date(Date.UTC(season, 8, 1));
  const laborDay = Date.UTC(season, 8, 1 + ((8 - septFirst.getUTCDay()) % 7));
  return season >= 1920 && now >= laborDay + 2 * DAY_MS;
}

const MIN_OVERALL = 300;
const MIN_POSITION = { QB: 48, RB: 100, WR: 120, TE: 48, K: 32, DST: 32 };
const MIN_VORP = 300;
const VORP_TEAM_SIZES = ["10", "12", "14"];
const VORP_PATHS = {
  ppr: "ppr-vorp.php",
  half_ppr: "half-ppr-vorp.php",
  standard: "vorp.php",
};

/**
 * Every scoring format needs a healthy overall board, every position board
 * clears the source parser's room-completeness floor, and every VORP board the
 * snapshot publishes (10, 12, and 14 teams) is valid. VORP is a fail-soft
 * overlay, so an absent or stale board is a warning that sets vorp_dark rather
 * than a failure that withholds validated rankings.
 *
 * @param {(format: string) => any} load parsed snapshot for a scoring format
 * @param {number} now epoch milliseconds
 * @returns {{ lines: string[], warnings: string[], failures: string[] }}
 */
export function assessRedraftQuality(load, now) {
  const lines = [];
  const failures = [];
  const warnings = [];

  for (const format of FORMATS) {
    try {
      const snapshot = load(format);
      const overallCount = Array.isArray(snapshot.overall) ? snapshot.overall.length : 0;
      const positions = snapshot.positions || {};
      const counts = Object.keys(MIN_POSITION)
        .map((pos) => pos + "=" + (positions[pos] || []).length)
        .join(" ");
      const vorpCounts = VORP_TEAM_SIZES.map(
        (teamSize) => teamSize + "-team=" + (snapshot.vorpRankings?.[teamSize] || []).length
      ).join(" ");
      lines.push(format + ": overall=" + overallCount + " " + counts + " VORP " + vorpCounts);

      if (overallCount < MIN_OVERALL) {
        failures.push(format + " overall has " + overallCount + " players (need >= " + MIN_OVERALL + ")");
      }
      for (const [pos, min] of Object.entries(MIN_POSITION)) {
        const count = Array.isArray(positions[pos]) ? positions[pos].length : 0;
        if (count < min) {
          failures.push(format + " " + pos + " board has " + count + " players (need >= " + min + ")");
        }
      }

      const vorpSource = snapshot.vorpSource;
      if (vorpSource === null || vorpSource === undefined) {
        warnings.push(format + " VORP source is absent; the snapshot publishes without VORP");
      } else {
        const vorpAsOf = Date.parse(vorpSource?.asOf || "");
        const futureSkewToleranceMs = 5 * 60 * 1000;
        if (vorpSource?.provider !== "FantasyPros projected VORP") {
          failures.push(format + " VORP source provider is missing or invalid");
        }
        if (!Number.isFinite(vorpAsOf) || vorpAsOf > now + futureSkewToleranceMs) {
          failures.push(format + " VORP source asOf is missing, invalid, or future-dated");
        } else {
          // Same limits as the ADP and best ball gates. The VORP fetch retains
          // the previous board on failure with no maximum age, so without this
          // a silently failing fetch produces green runs forever. Recorded as
          // vorp_dark rather than failed: a stale overlay must not withhold
          // fresh validated rankings, but the terminal report step turns the
          // run red so the outage is noticed.
          const vorpAgeDays = (now - vorpAsOf) / DAY_MS;
          const limits = sourceAgeLimits(new Date(now));
          if (vorpAgeDays > limits.fail) {
            warnings.push(
              format + " VORP source is " + vorpAgeDays.toFixed(1) + " days old, past the " + limits.fail +
                "-day limit; the retained board is stale"
            );
          } else if (vorpAgeDays > limits.warn) {
            lines.push(
              "::warning::" + format + " VORP source is " + vorpAgeDays.toFixed(1) + " days old (warn above " +
                limits.warn + ", fail above " + limits.fail + ")"
            );
          }
        }
      }

      const snapshotPlayerIds = new Set(
        [
          ...(Array.isArray(snapshot.overall) ? snapshot.overall : []),
          ...Object.values(positions).flatMap((board) => (Array.isArray(board) ? board : [])),
        ]
          .map((player) => player?.id)
          .filter(Boolean)
      );

      for (const teamSize of VORP_TEAM_SIZES) {
        const entries = snapshot.vorpRankings?.[teamSize];
        const count = Array.isArray(entries) ? entries.length : 0;
        const matchedCount = vorpSource?.matchedCounts?.[teamSize];
        const sourceUrl = vorpSource?.urls?.[teamSize];
        const board = format + " " + teamSize + "-team VORP";

        if (entries === undefined && matchedCount === undefined && sourceUrl === undefined) {
          warnings.push(board + " board is absent; the snapshot publishes without it");
          continue;
        }
        if (count < MIN_VORP) {
          failures.push(board + " board has " + count + " players (need >= " + MIN_VORP + ")");
        }
        if (!Number.isInteger(matchedCount) || matchedCount !== count) {
          failures.push(board + " matchedCount does not equal its board length");
        }

        try {
          const parsedUrl = new URL(sourceUrl);
          if (
            parsedUrl.origin !== "https://www.fantasypros.com" ||
            parsedUrl.pathname !== "/nfl/rankings/" + VORP_PATHS[format]
          ) {
            failures.push(board + " source URL does not match its scoring format");
          }
          const urlTeamSize = parsedUrl.searchParams.get("team_size");
          if (
            (teamSize === "12" && urlTeamSize !== null && urlTeamSize !== "12") ||
            (teamSize !== "12" && urlTeamSize !== teamSize)
          ) {
            failures.push(board + " source URL has the wrong league size");
          }
        } catch {
          failures.push(board + " source URL is missing or invalid");
        }

        if (!Array.isArray(entries)) continue;
        const playerIds = new Set();
        const ranks = new Set();
        let previousRank = 0;
        let previousValue = Infinity;
        for (const entry of entries) {
          const rank = entry?.rank;
          const value = entry?.value;
          if (typeof entry?.playerId !== "string" || entry.playerId.length === 0) {
            failures.push(board + " board contains a missing player ID");
            break;
          }
          if (playerIds.has(entry.playerId)) {
            failures.push(board + " board contains duplicate player IDs");
            break;
          }
          if (!snapshotPlayerIds.has(entry.playerId)) {
            failures.push(board + " board contains a player outside the snapshot");
            break;
          }
          if (!Number.isInteger(rank) || rank <= 0 || ranks.has(rank) || rank <= previousRank) {
            failures.push(board + " ranks are invalid, duplicated, or out of order");
            break;
          }
          if (!Number.isFinite(value) || value < 0 || value > previousValue) {
            failures.push(board + " values are invalid, negative, or out of order");
            break;
          }
          playerIds.add(entry.playerId);
          ranks.add(rank);
          previousRank = rank;
          previousValue = value;
        }
        if (entries.length > 0 && entries[0]?.rank !== 1) {
          failures.push(board + " board does not start at rank 1");
        }
      }
    } catch (err) {
      failures.push(format + " failed to parse: " + err.message);
    }
  }

  return { lines, warnings, failures };
}

/**
 * Best ball has its own upstream sources, so it is a soft lane with its own
 * floors. Once the season opens the board is a dated, frozen snapshot by design
 * (the builder keeps it on a failed refresh, see getBestBallRefreshFallback),
 * so age then reads as a warning, never a failure.
 *
 * @param {() => any} load the parsed best ball snapshot
 * @param {number} now epoch milliseconds
 * @returns {{ lines: string[], failures: string[] }}
 */
export function assessBestBall(load, now) {
  const lines = [];
  const failures = [];

  try {
    const bestBall = load();
    const playerCount = Array.isArray(bestBall.players) ? bestBall.players.length : 0;
    const rankingExperts = Number(bestBall.rankingSource?.expertCount || 0);
    const adpMatches = Number(bestBall.adpSource?.matchedCount || 0);
    const superflexMatches = Number(bestBall.superflexSource?.matchedCount || 0);
    const scheduleTeams = Object.keys(bestBall.week17Opponents || {}).length;
    const generatedAgeDays = (now - Date.parse(bestBall.generatedAt || "")) / DAY_MS;
    const opened = seasonOpened(Number(bestBall.season || 0), now);
    const ageProblems = [];
    // The builder fail-softs each source to the previous snapshot's asOf.
    // Record the failure here without skipping the other lane's commit, using
    // the same age boundaries the deployed tools enforce.
    const limits = sourceAgeLimits(new Date(now));
    const checkSourceAge = (label, ageDays) => {
      if (!Number.isFinite(ageDays) || ageDays < -FUTURE_SKEW_TOLERANCE_DAYS) {
        failures.push("best-ball " + label + " source is invalid or future-dated");
      } else if (ageDays > limits.fail) {
        ageProblems.push(
          "best-ball " + label + " source is " + ageDays.toFixed(1) + " days old (fail above " + limits.fail +
            " before the season opens)"
        );
      } else if (ageDays > limits.warn) {
        lines.push(
          "::warning::best-ball " + label + " source is " + ageDays.toFixed(1) + " days old (warn above " +
            limits.warn + ", fail above " + limits.fail + ")"
        );
      }
    };
    // Provider self-consistency, mirroring assertBestBallConsensusConsistency in
    // src/lib/bestBall/sourceCapabilities.ts: over the top 150 players by
    // published average rank, rank_ecr must sit within 10 places of the same
    // row's published expert range for all but a handful. The four-expert
    // boards of 2026-09-06 and 2026-09-09 cleared the expert floor with 33 and
    // 39 offenders, so the floor alone is not a quality gate.
    const players = Array.isArray(bestBall.players) ? bestBall.players : [];
    const finite = (value) => typeof value === "number" && Number.isFinite(value);
    const divergent = players
      .filter((player) => finite(player.rankAverage))
      .sort((left, right) => left.rankAverage - right.rankAverage || (left.rankEcr || 0) - (right.rankEcr || 0))
      .slice(0, 150)
      .filter(
        (player) =>
          finite(player.rankEcr) &&
          finite(player.minRank) &&
          finite(player.maxRank) &&
          (player.rankEcr < player.minRank - 10 || player.rankEcr > player.maxRank + 10)
      );
    const ageOf = (source) => (now - Date.parse(source?.asOf || "")) / DAY_MS;
    lines.push(
      "best-ball: players=" + playerCount + " experts=" + rankingExperts + " divergent=" + divergent.length +
        " superflex=" + superflexMatches + " adp=" + adpMatches + " week17=" + scheduleTeams + " built=" +
        generatedAgeDays.toFixed(1) + "d" + (opened ? " (season open, board frozen)" : "")
    );
    if (playerCount < 250) failures.push("best-ball has " + playerCount + " players (need >= 250)");
    if (rankingExperts < 4) failures.push("best-ball has " + rankingExperts + " ranking experts (need >= 4)");
    if (divergent.length > 5) {
      failures.push(
        "best-ball consensus disagrees with its own expert ranges on " + divergent.length +
          " of its top 150 players (allow <= 5): " +
          divergent
            .slice(0, 5)
            .map((player) => player.name + " ECR " + player.rankEcr + " vs " + player.minRank + "-" + player.maxRank)
            .join(", ")
      );
    }
    if (superflexMatches < 150) failures.push("best-ball has " + superflexMatches + " Superflex matches (need >= 150)");
    if (adpMatches < 150) failures.push("best-ball has " + adpMatches + " ADP matches (need >= 150)");
    if (scheduleTeams < 30) failures.push("best-ball has " + scheduleTeams + " Week 17 team mappings (need >= 30)");
    if (!Number.isFinite(generatedAgeDays)) failures.push("best-ball snapshot has no valid generatedAt");
    else if (generatedAgeDays > 10) {
      ageProblems.push(
        "best-ball snapshot was built " + generatedAgeDays.toFixed(1) + " days ago (fail above 10 before the season opens)"
      );
    }
    checkSourceAge("rankings", ageOf(bestBall.rankingSource));
    checkSourceAge("ADP", ageOf(bestBall.adpSource));
    checkSourceAge("Superflex", ageOf(bestBall.superflexSource));
    checkSourceAge("schedule", ageOf(bestBall.scheduleSource));
    for (const problem of ageProblems) {
      if (opened) {
        lines.push("::warning::" + problem + "; the season has opened and the board is frozen at its dated sources");
      } else {
        failures.push(problem);
      }
    }
    if (!String(bestBall.scheduleSource?.url || "").includes("dates=" + bestBall.season)) {
      failures.push("best-ball Week 17 schedule does not match snapshot season");
    }
  } catch (err) {
    failures.push("best-ball failed to parse: " + err.message);
  }

  return { lines, failures };
}

const TOP_BOARD_SIZE = 150;
const MIN_COVERAGE = 0.9;

/**
 * ADP is a soft signal on top of the consensus boards, so coverage is only a
 * warning. Age is recorded as adp_dark, because resolveAdpFormat retains the
 * previous board with no maximum age and the site hides every ADP surface past
 * the limit. Draft ADP stops moving once Week 1 opens (FantasyPros froze its
 * 2026 board at week 0 on 9/10), so from then on its age is a warning.
 *
 * @param {(format: string) => any} load parsed snapshot for a scoring format
 * @param {number} now epoch milliseconds
 * @returns {{ lines: string[], darkFormats: string[], ageFailLimit: number }}
 */
export function assessRedraftAdp(load, now) {
  const lines = [];
  const darkFormats = [];
  const limits = sourceAgeLimits(new Date(now));

  for (const format of FORMATS) {
    try {
      const snapshot = load(format);
      const opened = seasonOpened(Number(snapshot.season || 0), now);
      const topBoard = Array.isArray(snapshot.overall) ? snapshot.overall.slice(0, TOP_BOARD_SIZE) : [];
      if (!snapshot.adpSource) {
        lines.push(
          "::warning::" + format +
            " snapshot has no ADP data (adpSource is null). The boards still work; ADP surfaces are hidden."
        );
        darkFormats.push(format + " (no adpSource)");
        continue;
      }
      const topBoardMatches = topBoard.filter((player) => Number.isFinite(player.adp)).length;
      const coverage = topBoard.length > 0 ? topBoardMatches / topBoard.length : 0;
      const pct = Math.round(coverage * 100);
      const adpAgeDays = (now - Date.parse(snapshot.adpSource.asOf || "")) / DAY_MS;
      const ageLabel = Number.isFinite(adpAgeDays) ? adpAgeDays.toFixed(1) + "d" : "unparseable asOf";
      lines.push(
        format + ": ADP covered " + topBoardMatches + " of the top " + topBoard.length + " players (" + pct +
          "%), asOf " + snapshot.adpSource.asOf + " (" + ageLabel + ")"
      );
      if (coverage < MIN_COVERAGE) {
        lines.push(
          "::warning::" + format + " top-board ADP coverage is " + pct + "%, below the " + MIN_COVERAGE * 100 +
            "% floor. Check the matcher or the upstream feed."
        );
      }
      if (opened && adpAgeDays > limits.fail) {
        lines.push(
          "::warning::" + format + " ADP source is " + ageLabel +
            " old; the season has opened and draft ADP is frozen at its last reading."
        );
      } else if (!Number.isFinite(adpAgeDays) || adpAgeDays < -FUTURE_SKEW_TOLERANCE_DAYS || adpAgeDays > limits.fail) {
        darkFormats.push(format + " (" + ageLabel + ")");
      } else if (adpAgeDays > limits.warn) {
        lines.push(
          "::warning::" + format + " ADP source is " + ageLabel + " old (warn above " + limits.warn + ", fail above " +
            limits.fail + "). The site treats it as stale and hides ADP surfaces."
        );
      }
    } catch (err) {
      lines.push("::warning::" + format + " ADP coverage check failed to parse the snapshot: " + err.message);
    }
  }

  return { lines, darkFormats, ageFailLimit: limits.fail };
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8"));
}

function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, name + "=" + value + "\n");
}

function reportFailures(title, failures) {
  console.error("::error::" + title);
  for (const failure of failures) console.error("::error::  - " + failure);
  process.exit(1);
}

function main(gate) {
  const now = Date.now();
  const loadFormat = (format) => readJson(format + ".json");

  if (gate === "quality") {
    const { lines, warnings, failures } = assessRedraftQuality(loadFormat, now);
    for (const line of lines) console.log(line);
    for (const warning of warnings) console.log("::warning::" + warning);
    // Recorded rather than failed, like adp_dark: an absent VORP board must not
    // skip the redraft commit, but the terminal report step still turns the run red.
    setOutput("vorp_dark", warnings.length > 0 ? "true" : "false");
    if (failures.length > 0) reportFailures("Fantasy snapshot quality gate failed:", failures);
    console.log("All scoring formats cleared the overall, position, and VORP checks. Quality gate passed.");
  } else if (gate === "best-ball") {
    const { lines, failures } = assessBestBall(() => readJson("best-ball.json"), now);
    for (const line of lines) console.log(line);
    if (failures.length > 0) reportFailures("Best ball snapshot quality gate failed:", failures);
    console.log("Best ball snapshot cleared its floors. Quality gate passed.");
  } else if (gate === "adp") {
    const { lines, darkFormats, ageFailLimit } = assessRedraftAdp(loadFormat, now);
    for (const line of lines) console.log(line);
    if (darkFormats.length > 0) {
      console.error(
        "::error::Redraft ADP is unusable past the " + ageFailLimit + "-day limit for: " + darkFormats.join(", ")
      );
    }
    // Never a failing exit: this step must not be the thing that skips the redraft commit.
    setOutput("adp_dark", darkFormats.length > 0 ? "true" : "false");
  } else {
    console.error("::error::Usage: verify-fantasy-snapshots.mjs quality|best-ball|adp");
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv[2]);
}
