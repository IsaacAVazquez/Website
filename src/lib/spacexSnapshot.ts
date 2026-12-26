import generatedSnapshot from "@/data/spacexSnapshot.generated.json";
import type {
  MissionControlCadence,
  MissionControlSnapshot,
  MissionControlStatus,
  MissionLaunchCard,
  MissionLaunchDetail,
  MissionControlSummary,
} from "@/types/spacex";

const EMPTY_SPACEX_SNAPSHOT: MissionControlSnapshot = {
  generatedAt: null,
  sourceLabel: null,
  summary: null,
  upcomingLaunches: [],
  pastLaunches: [],
  launchDetails: {},
  cadence: null,
};

let snapshotOverride: MissionControlSnapshot | null = null;

/**
 * Launch Library gives launches dated only to a month or a quarter one shared
 * number, so a number is kept only for a launch dated to the day.
 */
export function readFlightNumber(count: number | null, datePrecision: string): number | null {
  return datePrecision === "hour" || datePrecision === "day" ? count || null : null;
}

// Digits also sit beside "satellites" in a name ("Block 1 satellites"), in part
// of a launch ("also carries 2 satellites"), in a company's plans ("hopes to
// deploy 648 satellites"), and in a constellation's size, so a number counts only
// after "batch of" or a verb that says what this launch does.
const PAYLOAD_COUNT_PATTERNS = [
  /\bbatch of (\d+)\b(?!,\d)/i,
  /(?<!\b(?:also|to) )\b(?:carr(?:y|ies|ying)|deliver(?:s|ing)?|deploy(?:s|ing)?|features?) (\d+) (?:[a-z][\w-]* ){0,2}satellites\b/i,
  /\bthe (\d+) satellites include\b/i,
];

/** Null when the text gives no count, so "dozens of satellites" never prints as one payload. */
export function readPayloadCount(description: string | null | undefined): number | null {
  for (const pattern of PAYLOAD_COUNT_PATTERNS) {
    const match = pattern.exec(description ?? "");
    if (match) return Number(match[1]) || null;
  }
  return null;
}

function isLaunchCardArray(value: unknown): value is MissionLaunchCard[] {
  return Array.isArray(value);
}

function isLaunchDetailRecord(value: unknown): value is Record<string, MissionLaunchDetail> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeSnapshot(value: unknown): MissionControlSnapshot {
  if (!value || typeof value !== "object") {
    return EMPTY_SPACEX_SNAPSHOT;
  }

  const snapshot = value as Partial<MissionControlSnapshot>;
  const launchDetails = isLaunchDetailRecord(snapshot.launchDetails) ? snapshot.launchDetails : {};
  // The builder reads both values this way too, and a saved file can be older
  // than the builder. A crewed launch counts its crew, which only its detail holds.
  const reread = <T extends MissionLaunchCard>(launch: T): T => ({
    ...launch,
    flightNumber: readFlightNumber(launch.flightNumber, launch.datePrecision),
    payloadCount: launchDetails[launch.id]?.crew.length
      ? launch.payloadCount
      : readPayloadCount(launch.details),
  });
  const rereadAll = (launches: unknown) => (isLaunchCardArray(launches) ? launches.map(reread) : []);
  const summary = snapshot.summary;

  return {
    generatedAt: typeof snapshot.generatedAt === "string" ? snapshot.generatedAt : null,
    sourceLabel: typeof snapshot.sourceLabel === "string" ? snapshot.sourceLabel : null,
    summary:
      summary && typeof summary === "object"
        ? {
            ...summary,
            heroLaunch: summary.heroLaunch && reread(summary.heroLaunch),
            nextLaunch: summary.nextLaunch && reread(summary.nextLaunch),
            fallbackLaunch: summary.fallbackLaunch && reread(summary.fallbackLaunch),
          }
        : null,
    upcomingLaunches: rereadAll(snapshot.upcomingLaunches),
    pastLaunches: rereadAll(snapshot.pastLaunches),
    launchDetails: Object.fromEntries(
      Object.entries(launchDetails).map(([id, detail]) => [id, reread(detail)])
    ),
    cadence:
      snapshot.cadence && typeof snapshot.cadence === "object"
        ? (snapshot.cadence as MissionControlCadence)
        : null,
  };
}

function createCardDetailFallback(card: MissionLaunchCard): MissionLaunchDetail {
  return {
    ...card,
    staticFireDateUtc: null,
    window: null,
    failures: [],
    rocket: card.rocketName
      ? {
          id: null,
          name: card.rocketName,
          type: null,
          active: null,
          costPerLaunch: null,
          successRatePct: null,
          firstFlight: null,
          company: "SpaceX",
          description: null,
          wikipedia: null,
          heightMeters: null,
          diameterMeters: null,
          massKg: null,
          image: card.vehicleImage,
          flickrImages: card.vehicleImage ? [card.vehicleImage] : [],
        }
      : null,
    launchpad:
      card.launchpadName || card.launchpadLocation
        ? {
            id: null,
            name: card.launchpadName,
            fullName: card.launchpadName,
            locality: card.launchpadLocation,
            region: null,
            timezone: null,
            status: null,
            details: null,
            image: null,
          }
        : null,
    crew: [],
    payloads: [],
    capsules: [],
    cores: [],
  };
}

const committedSnapshot = normalizeSnapshot(generatedSnapshot);

export function getSpaceXSnapshot(): MissionControlSnapshot {
  return snapshotOverride ?? committedSnapshot;
}

export function getSpaceXSnapshotSummary(): MissionControlSummary | null {
  return getSpaceXSnapshot().summary;
}

export function getSpaceXSnapshotLaunches(
  status: MissionControlStatus,
  limit: number
): MissionLaunchCard[] {
  const launches =
    status === "upcoming"
      ? getSpaceXSnapshot().upcomingLaunches
      : getSpaceXSnapshot().pastLaunches;

  return launches.slice(0, Math.max(0, limit));
}

export function getSpaceXSnapshotLaunchDetail(id: string): MissionLaunchDetail | null {
  const snapshot = getSpaceXSnapshot();
  const hydratedDetail = snapshot.launchDetails[id];
  if (hydratedDetail) {
    return hydratedDetail;
  }

  const card = [...snapshot.upcomingLaunches, ...snapshot.pastLaunches].find(
    (launch) => launch.id === id
  );

  return card ? createCardDetailFallback(card) : null;
}

export function getSpaceXSnapshotLaunchDetails(): Record<string, MissionLaunchDetail> {
  return getSpaceXSnapshot().launchDetails;
}

export function getSpaceXSnapshotCadence(): MissionControlCadence | null {
  return getSpaceXSnapshot().cadence;
}

export function hasSpaceXSnapshotData(): boolean {
  const snapshot = getSpaceXSnapshot();

  return Boolean(
    snapshot.summary ||
      snapshot.upcomingLaunches.length > 0 ||
      snapshot.pastLaunches.length > 0 ||
      Object.keys(snapshot.launchDetails).length > 0
  );
}

export function setSpaceXSnapshotForTests(snapshot: MissionControlSnapshot | null) {
  snapshotOverride = snapshot;
}
