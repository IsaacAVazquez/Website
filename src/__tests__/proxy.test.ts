/** @jest-environment node */

import fs from "fs";
import { NextRequest } from "next/server";
import { buildContentSecurityPolicy, proxy, config } from "@/proxy";

const nextConfig = fs.readFileSync("next.config.mjs", "utf8");

describe("proxy security headers", () => {
  it("keeps CSP enabled for HTML routes without analytics vendor domains", () => {
    expect(config.matcher).toContain("/((?!_next/static|_next/image|favicon.ico|api/).*)");

    const response = proxy(new NextRequest("https://example.com/about"));
    const contentSecurityPolicy = response.headers.get("Content-Security-Policy");

    expect(contentSecurityPolicy).toBeTruthy();
    expect(contentSecurityPolicy).toContain("default-src 'self'");
    expect(contentSecurityPolicy).toContain("frame-ancestors 'self'");
    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(contentSecurityPolicy).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com");
    expect(contentSecurityPolicy).not.toContain("googletagmanager");
    expect(contentSecurityPolicy).not.toContain("google-analytics.com");
    expect(contentSecurityPolicy).not.toContain("contentsquare");
    expect(response.headers.get("Netlify-CDN-Cache-Control")).toBe("no-store");
  });

  it("allows the pinned Leaflet CDN on every route so client-side navigation to the Food Map keeps working", () => {
    // The CSP that governs the Food Map after an in-app <Link> transition is
    // the one served with the originating document, so the allowance must not
    // be scoped to the /food-map path.
    for (const path of ["/food-map", "/", "/portfolio"]) {
      const response = proxy(new NextRequest(`https://example.com${path}`));
      const contentSecurityPolicy = response.headers.get("Content-Security-Policy");

      expect(contentSecurityPolicy).toMatch(
        /script-src [^;]*https:\/\/unpkg\.com/,
      );
      expect(contentSecurityPolicy).toMatch(
        /style-src [^;]*https:\/\/unpkg\.com/,
      );
    }
  });

  // On Netlify the proxy answers before next.config redirects run, so a proxy
  // redirect here would downgrade the config's permanent /blog rules to 307s.
  it("leaves legacy /blog URLs to the permanent next.config redirects", () => {
    const response = proxy(new NextRequest("https://example.com/blog/example-post"));

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
  });

  it("keeps the deployment-level framing policy aligned with the proxy", () => {
    expect(nextConfig).not.toContain("Content-Security-Policy-Report-Only");
    expect(nextConfig).toMatch(
      /key:\s*["']X-Frame-Options["'][\s\S]*?value:\s*["']SAMEORIGIN["']/,
    );
    expect(nextConfig).not.toMatch(
      /frame-ancestors 'none'|key:\s*["']X-Frame-Options["'][\s\S]*?value:\s*["']DENY["']/,
    );
  });

  // The transit page's Nearest station button is the one place the site asks
  // for a location. An empty allowlist makes Chromium refuse the call with no
  // prompt. The policy that governs the page after an in-app <Link> transition
  // is the one served with the originating document, so the allowance must not
  // be scoped to the /bay-area-transit path.
  it("allows geolocation for the site itself on every route so client-side navigation to the transit page keeps working", () => {
    for (const path of ["/bay-area-transit", "/", "/food-map"]) {
      const response = proxy(new NextRequest(`https://example.com${path}`));

      expect(response.headers.get("Permissions-Policy")).toBe(
        "camera=(), microphone=(), geolocation=(self)",
      );
    }
  });

  it("keeps the deployment-level geolocation policy aligned with the proxy", () => {
    const policies = [...nextConfig.matchAll(/key:\s*["']Permissions-Policy["'],\s*value:\s*["']([^"']+)["']/g)].map(
      ([, value]) => value,
    );
    expect(policies).toHaveLength(1);
    expect(policies[0]).toContain("geolocation=(self)");
    expect(nextConfig).not.toContain("geolocation=()");
  });

  // Every other case here runs under NODE_ENV=test, which takes the dev branch.
  it("ships the production policy without the dev allowances", () => {
    const policy = buildContentSecurityPolicy(
      new NextRequest("https://example.com/about"),
      true,
    );

    expect(policy).not.toMatch(/unsafe-eval|localhost/);
    expect(policy).toContain(
      "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://unpkg.com;",
    );
    // The browser fetches from this site and Cloudflare's beacon only.
    // FantasyPros is read by the build scripts, never from a page.
    expect(policy).toContain("connect-src 'self' https://cloudflareinsights.com;");
  });

  it("only upgrades subresources for browser-facing HTTPS requests", () => {
    const localRequest = new NextRequest(
      "http://localhost:3000/fantasy-football",
    );
    const forwardedRequest = new NextRequest(
      "http://internal:3000/fantasy-football",
      { headers: { "x-forwarded-proto": "https" } },
    );

    expect(buildContentSecurityPolicy(localRequest, true)).not.toContain(
      "upgrade-insecure-requests",
    );
    expect(buildContentSecurityPolicy(forwardedRequest, true)).toContain(
      "upgrade-insecure-requests",
    );
  });

  it("says hello to anyone reading the headers, in characters a header can carry", () => {
    const hello = proxy(new NextRequest("https://example.com/about")).headers.get("X-Hello");

    expect(hello).toContain("/humans.txt");
    expect(hello).toContain("/teapot");
    expect(hello).toMatch(/^[\x20-\x7e]+$/);
  });
});
