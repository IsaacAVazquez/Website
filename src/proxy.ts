import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const isProduction = process.env.NODE_ENV === "production";

// Only widen the CSP for Google Analytics when a measurement id is configured.
// With the env var unset (local dev, CI, tests) the policy stays exactly as it
// was — no analytics vendor domains are allow-listed.
const analyticsEnabled = /^G-[A-Z0-9]+$/i.test(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "",
);

function isSecureRequest(request: NextRequest) {
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",", 1)[0]
    ?.trim()
    .toLowerCase();

  return forwardedProtocol
    ? forwardedProtocol === "https"
    : request.nextUrl.protocol === "https:";
}

export function buildContentSecurityPolicy(
  request: NextRequest,
  production = isProduction,
) {
  // Food Map injects pinned Leaflet assets from unpkg at runtime. The
  // allowance cannot be scoped to the /food-map document: a client-side
  // navigation keeps the CSP of whatever document the visitor landed on, so a
  // per-route policy blocks the map on every in-app transition. Self-hosting
  // Leaflet would let this narrow again.
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(production ? [] : ["'unsafe-eval'"]),
    "https://static.cloudflareinsights.com",
    "https://unpkg.com",
    ...(analyticsEnabled ? ["https://www.googletagmanager.com"] : []),
    // Dev-only allowance so Impeccable live mode can load its picker.
    ...(production ? [] : ["http://localhost:8400"]),
  ];

  const styleSrc = ["'self'", "'unsafe-inline'", "https://unpkg.com"];

  const connectSrc = [
    "'self'",
    "https://cloudflareinsights.com",
    ...(analyticsEnabled
      ? [
          "https://www.googletagmanager.com",
          "https://www.google-analytics.com",
          "https://region1.google-analytics.com",
        ]
      : []),
    ...(production ? [] : ["http://localhost:8400"]),
  ];

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    `style-src ${styleSrc.join(" ")}`,
    "img-src 'self' data: https: blob:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    // Keep cross-origin embedding blocked while allowing the same-origin
    // Catalog layouts canvas to review the seven real routes in iframes.
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    // WebKit applies this directive to localhost subresources too. Only emit it
    // when the browser-facing request is already HTTPS so local production-mode
    // testing does not rewrite localhost assets to an unavailable TLS URL.
    ...(production && isSecureRequest(request)
      ? ["upgrade-insecure-requests"]
      : []),
  ].join("; ");
}

function withSecurityHeaders(response: NextResponse, request: NextRequest) {
  response.headers.set(
    "Content-Security-Policy",
    buildContentSecurityPolicy(request),
  );
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // The transit page's Nearest station button is the one geolocation call on
  // the site, and an empty allowlist refuses it with no prompt. The policy
  // belongs to the document, so a visitor who reaches that page by an in-app
  // link keeps the policy of the page they landed on, and the allowance has to
  // be on every route. next.config.mjs carries the same allowance.
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(self)",
  );
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  // For anyone who reads the headers. Listed in docs/EASTER_EGGS.md.
  response.headers.set(
    "X-Hello",
    "Thanks for reading the headers. The colophon is at /humans.txt, and /teapot is worth a request too.",
  );

  // This header reaches the browser and does not decide what Netlify's cache
  // stores. Netlify runs the proxy in front of its cache, so a page is stored
  // under the headers the page itself sends, and prerendered pages are served
  // from the cache with this header on them.
  // Static assets (/_next/static/) are excluded by the proxy matcher.
  response.headers.set("Netlify-CDN-Cache-Control", "no-store");

  return response;
}

// Apply security headers to HTML routes.
// Redirects belong in next.config.mjs: on Netlify this proxy answers first, so
// a redirect here would shadow the config's permanent rules.
export function proxy(request: NextRequest) {
  return withSecurityHeaders(NextResponse.next(), request);
}

// Apply to all routes except static files and API routes.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/).*)",
  ],
};
