#!/usr/bin/env tsx
/**
 * Refreshes src/data/golfSnapshot.json from ESPN's public golf leaderboard.
 *
 *   npm run update:golf
 *
 * ESPN's site API needs no token. The script tracks whichever PGA Tour event
 * ESPN is currently featuring (in-progress event preferred, else most recent).
 * If the fetch or parse fails, the existing snapshot is kept instead of being
 * wiped — matching the Formula 1 pipeline.
 */

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { GolfNoLiveEventError, buildGolfSnapshotData } from "../src/lib/golfData";
import type { GolfSnapshot } from "../src/types/golf";
import { readGeneratedSnapshot, writeFileAtomic } from "./snapshotFallback";

function hasContents(snapshot: GolfSnapshot | null): snapshot is GolfSnapshot {
  return Boolean(snapshot && snapshot.summary.leaderboard.length > 0);
}

/**
 * A re-stamp vouches that the committed board is still the newest one there
 * is. The longest gap between PGA Tour boards is about four weeks over the
 * winter break, so past this age the claim stops being believable and the
 * freshness gate is left to go red.
 */
const MAX_RESTAMP_DAYS = 45;

function isRecentFinalBoard(snapshot: GolfSnapshot, now: Date): boolean {
  const tournament = snapshot.summary.tournament;
  if (!tournament) return false;
  // `completed` is already true once a round's play ends or is suspended
  // ("Round 3 - Play Complete", "Round 2 - Suspended"), so the flag can only
  // rule a board out. The status text is what says the event itself is over.
  const completed =
    tournament.completed !== false && /^(final|complete|completed)$/i.test(tournament.status.trim());
  const endedAt = Date.parse(tournament.endDate);
  const ageMs = now.getTime() - endedAt;
  return (
    completed &&
    Number.isFinite(endedAt) &&
    ageMs >= 0 &&
    ageMs <= MAX_RESTAMP_DAYS * 24 * 60 * 60 * 1000
  );
}

export async function buildGolfSnapshot(
  outPath = resolve(__dirname, "../src/data/golfSnapshot.json"),
  now = new Date()
): Promise<void> {
  let snapshot: GolfSnapshot;
  try {
    console.log("⛳ Building golf snapshot from ESPN…");
    snapshot = await buildGolfSnapshotData();
  } catch (error) {
    const existing = readGeneratedSnapshot<GolfSnapshot>(outPath);
    if (!hasContents(existing)) {
      throw error;
    }
    if (
      !(error instanceof GolfNoLiveEventError) ||
      !existing.summary.tournament ||
      !isRecentFinalBoard(existing, now)
    ) {
      console.warn(
        "⛳ Golf snapshot refresh failed; keeping the existing snapshot.",
        error
      );
      return;
    }
    // Between tournaments, and during a team event, ESPN has no individual
    // field to score, so the last final board is still the freshest data that
    // exists. Re-stamp its verification time so the freshness gate reads a
    // checked source rather than a frozen one for the whole off week.
    const generatedAt = now.toISOString();
    snapshot = {
      ...existing,
      summary: {
        ...existing.summary,
        tournament: { ...existing.summary.tournament, generatedAt },
      },
    };
    console.log(
      `⛳ ${error.message} Re-verified the ${existing.summary.tournament.name} board at ${generatedAt}.`
    );
  }

  const output = JSON.stringify(snapshot, null, 2) + "\n";
  writeFileAtomic(outPath, output);

  const tournament = snapshot.summary.tournament;
  const leader = snapshot.summary.leaderboard[0];
  console.log(
    `⛳ Done. ${tournament?.name ?? "Unknown event"} — ` +
      `${snapshot.summary.leaderboard.length} players, leader ` +
      `${leader?.playerName ?? "?"} ` +
      `(${leader?.totalToPar ?? "?"}).`
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildGolfSnapshot().catch((err) => {
    console.error("Golf snapshot update failed:", err);
    process.exitCode = 1;
  });
}
