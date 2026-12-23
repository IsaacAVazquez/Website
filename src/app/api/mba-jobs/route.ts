import { NextRequest, NextResponse } from "next/server";
import {
  getDefaultMBACompanyIds,
  getMBAJobsData,
  getUnknownMBACompanyIds,
} from "@/lib/mbaJobsServer";
import {
  buildQueryCacheHeaders,
  NO_STORE_HEADERS,
} from "@/lib/apiCacheHeaders";
import {
  getClientIp,
  mbaJobsRateLimiter,
  rateLimitResponse,
} from "@/lib/rateLimit";

// The CDN keeps an answer no longer than the server would, which is 30 minutes
// from its oldest board, or less when it carries a failure due for a retry.
function successCacheHeaders(expiresAt: number) {
  const seconds = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
  return buildQueryCacheHeaders(
    `public, s-maxage=${seconds}, stale-while-revalidate=3600`,
    ["companies", "external"]
  );
}

function normalizeRequestedCompanyIds(request: NextRequest): string[] {
  const params = request.nextUrl.searchParams;
  if (!params.has("companies")) {
    return getDefaultMBACompanyIds();
  }

  const rawParam = params.get("companies") ?? "";
  return Array.from(
    new Set(
      rawParam
        .split(",")
        .map((id) => id.trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

export async function GET(request: NextRequest) {
  const rate = mbaJobsRateLimiter.check(`mba-jobs:${getClientIp(request)}`);
  if (!rate.success) {
    return rateLimitResponse(rate);
  }

  const requestedIds = normalizeRequestedCompanyIds(request);
  const externalParam = request.nextUrl.searchParams.get("external");
  if (
    externalParam !== null &&
    externalParam !== "on" &&
    externalParam !== "off"
  ) {
    return NextResponse.json(
      { error: "Invalid external parameter." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const unknownCompanyIds = getUnknownMBACompanyIds(requestedIds);
  if (unknownCompanyIds.length > 0) {
    return NextResponse.json(
      {
        error: "One or more company ids are unknown.",
        unknownCompanyIds,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const result = await getMBAJobsData(
    requestedIds,
    externalParam === "on"
  );

  return NextResponse.json(result.body, {
    status: result.isError ? 503 : 200,
    headers:
      result.isError || result.isStale
        ? NO_STORE_HEADERS
        : successCacheHeaders(result.expiresAt),
  });
}
