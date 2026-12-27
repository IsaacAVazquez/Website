import { NextRequest, NextResponse } from "next/server";
import { buildQueryCacheHeaders, NO_STORE_HEADERS } from "@/lib/apiCacheHeaders";
import type { LivePosition } from "@/lib/flightLog/live";
import { logger } from "@/lib/logger";
import { readDurableJson, writeDurableJson } from "@/lib/netlifyBlobs";
import { flightLiveRateLimiter, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { spendSharedBudget } from "@/lib/sharedBudget";
import { isFiniteNumber, isRecord } from "@/lib/utils";

// Half the page's four minutes, so a second tab on the same flight finds the
// first one's answer and two tabs cost about what one does.
const ANSWER_SECONDS = 120;
const ANSWERS_KEY = "flight-positions";

/**
 * The feed allows 500 calls a day, and the 50 left over cover a retry or a local
 * run. The page asks every four minutes, so one client's 200 follow a plane for
 * 13 hours and 20 minutes, which covers the East Coast to Hawaii.
 */
const FEED_BUDGET = { name: "adsb-lol", limit: 450, perClient: 200, windowMs: 24 * 60 * 60 * 1000 };

interface Answer { position: LivePosition | null; checkedAt: string }

const ageSeconds = (answer: Answer) => (Date.now() - Date.parse(answer.checkedAt)) / 1000;

function isReusable(answer: Answer | null) {
  if (!isRecord(answer) || typeof answer.checkedAt !== "string") return false;
  const age = ageSeconds(answer);
  return age >= 0 && age < ANSWER_SECONDS &&
    (answer.position === null || (isFiniteNumber(answer.position?.lat) && isFiniteNumber(answer.position.lon)));
}

/** The answers every instance can reuse, by callsign, without the expired or malformed ones. */
async function readAnswers(): Promise<Record<string, Answer>> {
  const saved = await readDurableJson<Record<string, Answer>>(ANSWERS_KEY, ANSWER_SECONDS * 1000);
  return Object.fromEntries(Object.entries(saved ?? {}).filter(([, answer]) => isReusable(answer)));
}

/** A reused answer keeps only the time it has left, so sharing it never makes it older. */
const respond = (answer: Answer) => NextResponse.json(answer, {
  headers: buildQueryCacheHeaders(`public, max-age=${Math.max(1, Math.round(ANSWER_SECONDS - ageSeconds(answer)))}, stale-while-revalidate=30`, ["callsign"]),
});

/**
 * Where a flight is now, by its air traffic callsign, from adsb.lol (ODbL).
 * GET /api/flights/live?callsign=UAL1741
 *
 * A null position means no receiver hears it, so it is not in the air or is out
 * of range. The CDN and every instance share each answer for two minutes.
 */
export async function GET(request: NextRequest) {
  const rate = flightLiveRateLimiter.check(`flight-live:${getClientIp(request)}`);
  if (!rate.success) return rateLimitResponse(rate);

  const callsign = request.nextUrl.searchParams.get("callsign")?.toUpperCase() ?? "";
  if (!/^[A-Z]{3}[1-9]\d{0,3}$/.test(callsign)) {
    return NextResponse.json({ error: "callsign must look like UAL1741." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const answers = await readAnswers();
  if (answers[callsign]) return respond(answers[callsign]);

  if (!(await spendSharedBudget(FEED_BUDGET, { client: getClientIp(request) }))) {
    return NextResponse.json({ error: "The position feed's calls for today are used up." }, { status: 503, headers: NO_STORE_HEADERS });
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
    const answer: Answer = { position, checkedAt: new Date().toISOString() };
    // ponytail: one record for every callsign, so it never piles up, and two
    // writes at once can drop one answer, which costs one extra call.
    await writeDurableJson(ANSWERS_KEY, { ...answers, [callsign]: answer });
    return respond(answer);
  } catch (error) {
    logger.error("Flight position lookup failed", error);
    return NextResponse.json({ error: "The position feed is not answering." }, { status: 502, headers: NO_STORE_HEADERS });
  }
}
