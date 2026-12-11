import path from "path";
import { fileURLToPath } from "url";
import { withRetry } from "@/lib/fetchRetry";
import { readGeneratedSnapshot, writeFileAtomic } from "./snapshotFallback";
import { fetchFantasyAdpBoard, type FantasyAdpEntry } from "@/lib/fantasyAdpSource";
import { adpCoversTopBoard, getSnapshotSeason } from "@/lib/fantasySnapshotBuilder";
import { ScoringFormat } from "@/types";
import { setTimeout as sleep } from "node:timers/promises";

/**
 * Fetches mock-draft ADP for each scoring format and writes the generated ADP
 * module the snapshot builder reads. ADP is a nice-to-have layered on top of
 * the FantasyPros consensus refresh, so this script never fails the
 * `update:fantasy` chain: a failed or thin fetch keeps the previous generated
 * data (its own asOf stays disclosed) or, with nothing to fall back to,
 * leaves the empty seed in place, and the snapshots then simply ship without ADP.
 */

const OUTPUT_PATH = path.join(process.cwd(), "src", "data", "fantasyAdpData.generated.json");

interface FantasyAdpDatasetRecord {
  entries: FantasyAdpEntry[];
  asOf: string | null;
  sampleSize: number | null;
  sourceUrl: string;
  season: number | null;
}

type FantasyAdpDataRecord = Record<ScoringFormat, FantasyAdpDatasetRecord>;

const SCORING_FORMATS: ScoringFormat[] = ["PPR", "HALF_PPR", "STANDARD"];

// Minimum players a fresh ADP board must carry to be trusted. Fantasy Football
// Calculator's annual late-June mock-pool rollover briefly returns boards of
// 1-4 players; healthy boards run ~130-200. A board below this floor is treated
// as unusable so it can't overwrite a fuller previous board.
export const MIN_ADP_ENTRIES = 50;
export const MIN_ADP_RELATIVE_COVERAGE = 0.8;
export const ADP_REFRESH_TOP_BOARD_SIZE = 150;

export type AdpFormatResolution = {
  record: FantasyAdpDatasetRecord | null;
  source: "fresh" | "previous" | "degraded-fresh" | "thin-fresh" | "empty";
};

function adpEntryKey(entry: FantasyAdpEntry): string {
  return `${entry.name.trim().toLowerCase()}|${entry.position}`;
}

function hasHealthyRelativeAdpCoverage(
  fresh: FantasyAdpDatasetRecord,
  previous: FantasyAdpDatasetRecord,
  coversTopBoard: (record: FantasyAdpDatasetRecord) => boolean
): boolean {
  if (
    Number.isInteger(fresh.season) &&
    Number.isInteger(previous.season) &&
    fresh.season !== previous.season
  ) {
    return true;
  }
  const requiredEntries = Math.ceil(previous.entries.length * MIN_ADP_RELATIVE_COVERAGE);
  const previousTop = previous.entries.slice(0, ADP_REFRESH_TOP_BOARD_SIZE);
  const freshKeys = new Set(fresh.entries.map(adpEntryKey));
  const retainedTop = previousTop.filter((entry) => freshKeys.has(adpEntryKey(entry))).length;
  const requiredTop = Math.ceil(previousTop.length * MIN_ADP_RELATIVE_COVERAGE);
  return (
    fresh.entries.length >= requiredEntries &&
    retainedTop >= requiredTop &&
    // The snapshot build stops below 90% of its own top 150, a stricter bar
    // than the two above. From 2026-11-25 the thinned post-draft feed cleared
    // those and then failed the build, which froze the whole redraft refresh.
    (coversTopBoard(fresh) || !coversTopBoard(previous))
  );
}

/**
 * Chooses the ADP record to keep for one scoring format. A fresh board is used
 * only when it clears the entry floor; a thin board or a failed fetch (null
 * fresh) falls back to the previous fuller board so good data is never
 * overwritten by a rollover blip. With no usable previous, a thin fresh board
 * is still better than nothing. `coversTopBoard` says whether a board would
 * clear the snapshot build's top-board gate.
 */
export function resolveAdpFormat(
  fresh: FantasyAdpDatasetRecord | null,
  previous: FantasyAdpDatasetRecord | null,
  floor: number = MIN_ADP_ENTRIES,
  coversTopBoard: (record: FantasyAdpDatasetRecord) => boolean = () => true
): AdpFormatResolution {
  if (
    fresh &&
    fresh.entries.length >= floor &&
    (!previous || hasHealthyRelativeAdpCoverage(fresh, previous, coversTopBoard))
  ) {
    return { record: fresh, source: "fresh" };
  }
  if (previous && previous.entries.length > 0) {
    return {
      record: previous,
      source: fresh && fresh.entries.length >= floor ? "degraded-fresh" : "previous",
    };
  }
  if (fresh) {
    return { record: fresh, source: "thin-fresh" };
  }
  return { record: null, source: "empty" };
}

async function main() {
  const generatedAt = new Date().toISOString();
  const season = getSnapshotSeason();
  const previous =
    readGeneratedSnapshot<{ data?: FantasyAdpDataRecord }>(OUTPUT_PATH)?.data ?? null;
  const dataset = {} as FantasyAdpDataRecord;
  const notes: string[] = [];

  // Resolve each scoring format independently: a failed or thin fetch for one
  // format keeps that format's previous board (with its older, disclosed asOf)
  // rather than discarding every format or overwriting good data with a blip.
  for (const scoringFormat of SCORING_FORMATS) {
    let fresh: FantasyAdpDatasetRecord | null = null;
    try {
      const board = await withRetry(`ADP ${scoringFormat}`, () =>
        fetchFantasyAdpBoard(scoringFormat, season)
      );
      fresh = {
        entries: board.entries,
        asOf: board.asOf,
        sampleSize: board.sampleSize,
        sourceUrl: board.sourceUrl,
        season,
      };
    } catch (error) {
      console.warn(
        `[adp] ${scoringFormat} fetch failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    const previousRecord = previous?.[scoringFormat] ?? null;
    const resolution = resolveAdpFormat(fresh, previousRecord, MIN_ADP_ENTRIES, (record) =>
      adpCoversTopBoard(scoringFormat, record.entries)
    );
    dataset[scoringFormat] = resolution.record ?? {
      entries: [],
      asOf: null,
      sampleSize: null,
      sourceUrl: previousRecord?.sourceUrl ?? fresh?.sourceUrl ?? "",
      season: previousRecord?.season ?? fresh?.season ?? null,
    };
    notes.push(
      `${scoringFormat}: ${dataset[scoringFormat].entries.length} entries (${resolution.source}, asOf ${
        dataset[scoringFormat].asOf ?? "unknown"
      }, ${dataset[scoringFormat].sampleSize ?? "?"} drafts)`
    );
    await sleep(250);
  }

  const totalEntries = SCORING_FORMATS.reduce(
    (total, format) => total + (dataset[format]?.entries.length ?? 0),
    0
  );

  if (totalEntries === 0) {
    console.warn("[adp] no ADP data (fresh or previous); leaving the existing module untouched.");
    return;
  }

  writeFileAtomic(OUTPUT_PATH, JSON.stringify({ generatedAt, data: dataset }, null, 2) + "\n");

  for (const note of notes) console.log(`[adp] ${note}`);
  console.log(`Wrote fantasy ADP data: ${OUTPUT_PATH}`);
}

const isMainModule =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main().catch((error) => {
    // Unexpected failures (filesystem, programming errors) are still non-fatal:
    // ADP must never block the consensus refresh.
    console.warn(`[adp] unexpected failure: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(0);
  });
}
