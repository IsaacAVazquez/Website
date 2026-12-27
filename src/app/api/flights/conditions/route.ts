import { NextRequest, NextResponse } from "next/server";
import { buildQueryCacheHeaders, NO_STORE_HEADERS } from "@/lib/apiCacheHeaders";
import { describeEvents, describeSky, type AirportConditions } from "@/lib/flightLog/live";
import { logger } from "@/lib/logger";
import { flightLiveRateLimiter, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { isFiniteNumber, isRecord } from "@/lib/utils";

const FAA = "https://nasstatus.faa.gov/api/airport-events";
const METAR = "https://aviationweather.gov/api/data/metar";
const TIMEOUT_MS = 8000;

async function getJson(url: string): Promise<unknown> {
  // ponytail: the FAA file covers every airport and is refetched per airport pair. Cache it here if the traffic warrants it.
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 204) return [];
  if (!response.ok) throw new Error(`${new URL(url).hostname} answered ${response.status}`);
  return response.json();
}

/**
 * FAA delay events and the latest weather report at up to two airports.
 * GET /api/flights/conditions?airports=KSFO,KJFK
 */
export async function GET(request: NextRequest) {
  const rate = flightLiveRateLimiter.check(`flight-conditions:${getClientIp(request)}`);
  if (!rate.success) return rateLimitResponse(rate);

  const airports = Array.from(new Set((request.nextUrl.searchParams.get("airports") ?? "").toUpperCase().split(",")));
  if (airports.length > 2 || airports.some((code) => !/^[A-Z]{4}$/.test(code))) {
    return NextResponse.json({ error: "airports takes one or two four-letter codes, such as KSFO,KJFK." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const [events, reports] = await Promise.allSettled([getJson(FAA), getJson(`${METAR}?ids=${airports.join(",")}&format=json`)]);
  for (const result of [events, reports]) if (result.status === "rejected") logger.error("Airport conditions lookup failed", result.reason);
  if (events.status === "rejected" && reports.status === "rejected") {
    return NextResponse.json({ error: "Neither the FAA nor the weather service is answering." }, { status: 502, headers: NO_STORE_HEADERS });
  }

  const list = (result: PromiseSettledResult<unknown>) => (result.status === "fulfilled" && Array.isArray(result.value) ? result.value.filter(isRecord) : null);
  const conditions = Object.fromEntries(airports.map((icao): [string, AirportConditions] => {
    const report = list(reports)?.find((entry) => entry.icaoId === icao);
    // Date.toJSON returns null for an out-of-range date, preserving the other reports.
    const observedAt = isFiniteNumber(report?.obsTime) ? new Date(report.obsTime * 1000).toJSON() : null;
    const mph = (knots: unknown) => (isFiniteNumber(knots) ? Math.round(knots * 1.15078) : null);
    return [icao, {
      // The FAA names a US airport by the last three letters of its ICAO code.
      delays: list(events) && describeEvents(list(events)?.find((entry) => entry.airportId === icao.slice(1))),
      weather: report && observedAt ? {
        observedAt,
        fahrenheit: isFiniteNumber(report.temp) ? Math.round(report.temp * 1.8 + 32) : null,
        windMph: mph(report.wspd), gustMph: mph(report.wgst),
        visibilityMiles: report.visib === undefined || report.visib === null ? null : String(report.visib),
        sky: describeSky(report.wxString, report.cover),
      } : null,
    }];
  }));
  return NextResponse.json({ conditions }, { headers: buildQueryCacheHeaders("public, max-age=120, stale-while-revalidate=120", ["airports"]) });
}
