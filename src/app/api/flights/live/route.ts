import { NextRequest, NextResponse } from "next/server";
import { buildQueryCacheHeaders, NO_STORE_HEADERS } from "@/lib/apiCacheHeaders";
import type { LivePosition } from "@/lib/flightLog/live";
import { logger } from "@/lib/logger";
import { flightLiveRateLimiter, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { isFiniteNumber, isRecord } from "@/lib/utils";

/**
 * Where a flight is now, by its air traffic callsign, from adsb.lol (ODbL).
 * GET /api/flights/live?callsign=UAL1741
 *
 * A null position means no receiver hears it, so it is not in the air or is out
 * of range. The feed allows 500 calls a day, so the CDN shares each answer.
 */
export async function GET(request: NextRequest) {
  const rate = flightLiveRateLimiter.check(`flight-live:${getClientIp(request)}`);
  if (!rate.success) return rateLimitResponse(rate);

  const callsign = request.nextUrl.searchParams.get("callsign")?.toUpperCase() ?? "";
  if (!/^[A-Z]{3}[1-9]\d{0,3}$/.test(callsign)) {
    return NextResponse.json({ error: "callsign must look like UAL1741." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  try {
    const response = await fetch(`https://api.adsb.lol/v2/callsign/${callsign}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`adsb.lol answered ${response.status}`);
    const body: unknown = await response.json();
    if (!isRecord(body) || !Array.isArray(body.ac)) throw new Error("adsb.lol sent an unexpected body");
    const plane = body.ac.find((entry) => isRecord(entry) && isFiniteNumber(entry.lat) && isFiniteNumber(entry.lon));
    const numberOr = (value: unknown) => (isFiniteNumber(value) ? value : null);
    const position: LivePosition | null = plane
      ? {
          lat: plane.lat, lon: plane.lon,
          altitude: numberOr(plane.alt_baro), speed: numberOr(plane.gs), track: numberOr(plane.track), climb: numberOr(plane.baro_rate),
          tail: typeof plane.r === "string" ? plane.r : null, type: typeof plane.t === "string" ? plane.t : null,
        }
      : null;
    return NextResponse.json(
      { position, checkedAt: new Date().toISOString() },
      { headers: buildQueryCacheHeaders("public, max-age=45, stale-while-revalidate=30") },
    );
  } catch (error) {
    logger.error("Flight position lookup failed", error);
    return NextResponse.json({ error: "The position feed is not answering." }, { status: 502, headers: NO_STORE_HEADERS });
  }
}
