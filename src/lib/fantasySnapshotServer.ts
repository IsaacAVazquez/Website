import { readFile } from "fs/promises";
import path from "path";
import {
  FANTASY_RANKINGS_PAGE_SIZE,
  FantasyRoutePosition,
  FantasyRouteScoring,
  FantasySnapshot,
  getFantasyPlayersForPosition,
  normalizeFantasySnapshot,
  routePositionToSnapshotPosition,
} from "@/lib/fantasy";
import {
  buildFantasyVorpIndex,
  fantasyVorpTeamSizeKey,
  sortPlayersByVorpRank,
  type FantasyVorpTeamSize,
} from "@/lib/fantasyVorp";
import {
  isFantasyWeeklySeasonCurrent,
  normalizeFantasyWeeklySnapshot,
  type FantasyWeeklySeed,
  type FantasyWeeklySnapshot,
} from "@/lib/fantasyWeeklySnapshot";

// The published boards are static committed JSON (~700KB combined) that only
// change on deploy, yet /api/fantasy-data re-read and re-parsed the file on every
// request. Cache the normalized snapshot per scoring format with the same 5-minute
// TTL the investments server uses (src/lib/investmentsData.ts), so bursts of
// requests reuse one parse instead of hitting the disk each time.
const SNAPSHOT_TTL_MS = 5 * 60 * 1000;

const snapshotCache = new Map<
  FantasyRouteScoring,
  { data: FantasySnapshot; expiresAt: number }
>();

function getFantasySnapshotPath(scoring: FantasyRouteScoring): string {
  return path.join(process.cwd(), "public", "data", "fantasy", `${scoring}.json`);
}

export async function loadFantasySnapshot(scoring: FantasyRouteScoring): Promise<FantasySnapshot> {
  const cached = snapshotCache.get(scoring);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const snapshotPath = getFantasySnapshotPath(scoring);
  const fileContents = await readFile(snapshotPath, "utf8");
  // Lenient at runtime: a bad row should cost one player, not the whole board.
  // The builder and the snapshot tests validate strictly before publishing.
  const data = normalizeFantasySnapshot(JSON.parse(fileContents), scoring, {
    lenient: true,
  });
  snapshotCache.set(scoring, { data, expiresAt: Date.now() + SNAPSHOT_TTL_MS });
  return data;
}

/**
 * The dates a draft room prints in its head and its notices, and when they were
 * read. The room's page is built ahead of time, so with these its first paint
 * already holds that text, while the board itself is still on its way.
 */
export async function loadFantasyBoardDates(scoring: FantasyRouteScoring) {
  const { season, week, upstreamUpdatedAt, sliceMetadata, adpSource } = await loadFantasySnapshot(scoring);
  return {
    season,
    week,
    upstreamUpdatedAt: sliceMetadata.overall.updatedAt ?? upstreamUpdatedAt,
    adpSource,
    readAt: new Date(),
  };
}

export type FantasyBoardDates = Awaited<ReturnType<typeof loadFantasyBoardDates>>;

export interface FantasySnapshotSeedRequest {
  scoring: FantasyRouteScoring;
  position: FantasyRoutePosition;
  ranking: "consensus" | "vorp";
  teams: FantasyVorpTeamSize;
}

/**
 * The first page of one board slice, shaped as a partial snapshot so the
 * rankings page can server-render real rows before the client's own fetch
 * lands. It applies the board's own filter and sort (see fantasy-football-
 * client.tsx) so the seeded rows are exactly the rows the full snapshot
 * yields; every other slice is empty and the client treats those as loading.
 */
export async function loadFantasySnapshotSeed(
  request: FantasySnapshotSeedRequest,
  size = FANTASY_RANKINGS_PAGE_SIZE
): Promise<FantasySnapshot> {
  const snapshot = await loadFantasySnapshot(request.scoring);
  const slice = getFantasyPlayersForPosition(snapshot, request.position);
  const vorpIndex = buildFantasyVorpIndex(snapshot.vorpRankings, request.teams);
  const vorpMode =
    request.ranking === "vorp" && snapshot.vorpSource !== null && vorpIndex.size > 0;
  const rows = (
    vorpMode
      ? sortPlayersByVorpRank(slice.filter((player) => vorpIndex.has(player.id)), vorpIndex)
      : slice
  ).slice(0, size);
  const seeded = new Set(rows.map((player) => player.id));
  const target = routePositionToSnapshotPosition(request.position);
  const teamKey = fantasyVorpTeamSizeKey(request.teams);
  const positions = Object.fromEntries(
    (Object.keys(snapshot.positions) as Array<keyof FantasySnapshot["positions"]>).map((key) => [
      key,
      key === target ? rows : [],
    ])
  ) as FantasySnapshot["positions"];

  return {
    ...snapshot,
    overall: target === "OVERALL" ? rows : [],
    positions,
    vorpRankings: {
      [teamKey]: (snapshot.vorpRankings[teamKey] ?? []).filter((entry) => seeded.has(entry.playerId)),
    },
  };
}

/** The committed weekly file, or null when there is none, since the builder publishes nothing before Week 1. */
export async function readFantasyWeeklySnapshot(): Promise<FantasyWeeklySnapshot | null> {
  let fileContents: string;
  try {
    fileContents = await readFile(
      path.join(process.cwd(), "public", "data", "fantasy", "weekly.json"),
      "utf8"
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return normalizeFantasyWeeklySnapshot(JSON.parse(fileContents));
}

let weeklyCache: { data: FantasyWeeklySnapshot; expiresAt: number } | null = null;

/**
 * The weekly board for one scoring format, read from the committed snapshot so
 * the weekly and waiver pages render real rows on the server. Only that format
 * rides in the page, and the client's own fetch fills in the other two. The
 * client reads null as "not published yet".
 */
export async function loadFantasyWeeklySeed(
  scoring: FantasyRouteScoring
): Promise<FantasyWeeklySeed | null> {
  if (!weeklyCache || weeklyCache.expiresAt <= Date.now()) {
    const data = await readFantasyWeeklySnapshot();
    if (!data) return null;
    weeklyCache = { data, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
  }

  if (!isFantasyWeeklySeasonCurrent(weeklyCache.data)) return null;

  const { boards, ...snapshot } = weeklyCache.data;
  // The weekly and waiver pages never read the rest-of-season board, so it
  // stays out of their HTML. The client's own fetch of the file carries it.
  const { restOfSeason, restOfSeasonSource, ...board } = boards[scoring];
  return { ...snapshot, boards: { [scoring]: board } };
}
