import type { MissionLaunchCard } from "@/types/spacex";
import {
  isFollowingId,
  isSourceTime,
  readRecordArray,
} from "@/lib/personalFollowing";
import {
  calendarDocument,
  calendarStamp,
  escapeCalendarText,
} from "@/lib/travelExtras";

export const FOLLOWED_LAUNCHES_KEY = "spacex-followed-launches-v1";
// v1 saved every launch as imprecise, which would read here as a schedule change.
export const LAUNCH_READINGS_KEY = "spacex-launch-readings-v2";
export interface LaunchReading {
  id: string;
  sourceAt: string;
  dateUtc: string;
  precise: boolean;
  upcoming: boolean;
  success: boolean | null;
}
// `net` marks a no-earlier-than date, which every launch on the schedule has, so it doesn't count here.
const isPrecise = (launch: MissionLaunchCard) =>
  launch.hasExactTime && !launch.tbd && !launch.isStaleSchedule;
export function launchReading(
  launch: MissionLaunchCard,
  sourceAt: string,
): LaunchReading {
  return {
    id: launch.id,
    sourceAt,
    dateUtc: launch.dateUtc,
    precise: isPrecise(launch),
    upcoming: launch.upcoming,
    success: launch.success,
  };
}
export function parseLaunchReadings(raw: string): LaunchReading[] {
  return readRecordArray(raw)
    .flatMap((row): LaunchReading[] =>
      isFollowingId(row.id) &&
      isSourceTime(row.sourceAt) &&
      isSourceTime(row.dateUtc) &&
      typeof row.precise === "boolean" &&
      typeof row.upcoming === "boolean" &&
      (row.success === null || typeof row.success === "boolean")
        ? [
            {
              id: row.id,
              sourceAt: row.sourceAt,
              dateUtc: row.dateUtc,
              precise: row.precise,
              upcoming: row.upcoming,
              success: row.success,
            },
          ]
        : [],
    )
    .slice(0, 80);
}
export function scheduleChange(
  current: LaunchReading,
  previous: LaunchReading,
) {
  return (
    current.id === previous.id &&
    (current.dateUtc !== previous.dateUtc ||
      current.precise !== previous.precise ||
      current.upcoming !== previous.upcoming ||
      current.success !== previous.success)
  );
}
export function calendarLaunches(launches: MissionLaunchCard[], now: Date) {
  return launches.filter(
    (launch) =>
      isPrecise(launch) &&
      launch.upcoming &&
      isSourceTime(launch.dateUtc) &&
      Date.parse(launch.dateUtc) > now.getTime(),
  );
}
export function launchCalendar(
  launches: MissionLaunchCard[],
  now = new Date(),
) {
  return calendarDocument(
    "Launch Tracker",
    calendarLaunches(launches, now).flatMap((launch) => [
      "BEGIN:VEVENT",
      `UID:launch-${encodeURIComponent(launch.id)}@isaacvazquez.com`,
      `DTSTAMP:${calendarStamp(now)}`,
      `DTSTART:${calendarStamp(new Date(launch.dateUtc))}`,
      `SUMMARY:${escapeCalendarText(launch.name)}`,
      `LOCATION:${escapeCalendarText(launch.launchpadName ?? "")}`,
      "DESCRIPTION:Published launch schedule. Check the provider for changes before launch.",
      "END:VEVENT",
    ]),
  );
}
