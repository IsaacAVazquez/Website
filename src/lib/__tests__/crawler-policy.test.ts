import fs from "fs";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getPublicSitemapEntries } = require("../../../src/lib/sitemap.js") as {
  getPublicSitemapEntries: () => Array<{ loc: string; lastmod: string }>;
};

const robots = fs.readFileSync("public/robots.txt", "utf8");
const nextConfig = fs.readFileSync("next.config.mjs", "utf8");

function rulesFor(userAgent: string) {
  const groups = robots
    .split(/\n\s*\n/)
    .filter((group) => group.includes(`User-agent: ${userAgent}`));

  return groups.join("\n");
}

function directiveLines(userAgent: string, directive: "Allow" | "Disallow") {
  return rulesFor(userAgent)
    .split("\n")
    .filter((line) => line.startsWith(`${directive}: `))
    .sort();
}

const RETRIEVAL_AGENTS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
];

const PUBLIC_GENERATIVE_AGENTS = ["Google-Extended"];

const TRAINING_AGENTS = [
  "GPTBot",
  "ClaudeBot",
  "CCBot",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Amazonbot",
  "cohere-ai",
  // The rest of Cloudflare's managed list, read from the live file on 2026-12-22.
  "Bytespider",
  "Diffbot",
  "omgili",
  "anthropic-ai",
  "Claude-Web",
  "MistralAI-Training",
  "GoogleOther",
  "AwarioSmartBot",
  "AwarioRssBot",
  "Google-CloudVertexBot",
  "QualifiedBot",
  "Cotoyogi",
  "ICC-Crawler",
  "atlassian-bot",
  "FishBot",
  "BorderxBot",
  "NavuBot",
  "SemrushBot-SWA",
  "WARDBot",
  "magpie-crawler",
  "KimiBot",
  "CitibotSiteCrawler",
];

describe("public crawler policy", () => {
  // Whole lines, since `Allow: /api/rss` contains "Allow: /" and a group's last
  // `Disallow: /` loses its newline when the file splits into groups.
  it.each(RETRIEVAL_AGENTS)("allows %s to retrieve public pages", (userAgent) => {
    expect(directiveLines(userAgent, "Allow")).toContain("Allow: /");
    expect(directiveLines(userAgent, "Disallow")).not.toContain("Disallow: /");
  });

  it.each(RETRIEVAL_AGENTS)("lets %s fetch the RSS feed", (userAgent) => {
    expect(rulesFor(userAgent)).toContain("Allow: /api/rss");
  });

  it.each(PUBLIC_GENERATIVE_AGENTS)(
    "allows %s to use public pages for grounding",
    (userAgent) => {
      expect(directiveLines(userAgent, "Allow")).toContain("Allow: /");
      expect(rulesFor(userAgent)).toContain("Allow: /api/rss");
      expect(directiveLines(userAgent, "Disallow")).not.toContain("Disallow: /");
    }
  );

  it.each(TRAINING_AGENTS)(
    "blocks the %s training crawler from everything",
    (userAgent) => {
      expect(directiveLines(userAgent, "Disallow")).toEqual(["Disallow: /"]);
    }
  );

  it.each(["*", "OAI-SearchBot", "Google-Extended", "Googlebot"])(
    "keeps rendering assets fetchable for %s so pages index styled and hydrated",
    (userAgent) => {
      // Googlebot has no named group, so it inherits * — assert both resolve
      // to a group that re-allows /_next/static under the /_next/ disallow.
      const rules = rulesFor(userAgent === "Googlebot" ? "*" : userAgent);

      expect(rules).toContain("Allow: /_next/static/");
      expect(rules).toContain("Allow: /_next/image");
    }
  );

  it("keeps the retrieval group's rules in sync with the * group", () => {
    // A named group fully replaces * (RFC 9309), so any path blocked or
    // re-allowed for anonymous crawlers must be mirrored for retrieval bots.
    expect(directiveLines("OAI-SearchBot", "Disallow")).toEqual(
      directiveLines("*", "Disallow")
    );
    expect(directiveLines("OAI-SearchBot", "Allow")).toEqual(
      directiveLines("*", "Allow")
    );
  });

  it("keeps Google-Extended exclusions in sync with the public group", () => {
    expect(directiveLines("Google-Extended", "Disallow")).toEqual(
      directiveLines("*", "Disallow")
    );
    expect(directiveLines("Google-Extended", "Allow")).toEqual(
      directiveLines("*", "Allow")
    );
  });

  it("states the content signal in the public group", () => {
    expect(rulesFor("*")).toContain(
      "Content-Signal: search=yes,ai-train=no,use=reference"
    );
  });

  // Search engines on Cloudflare's list stay with the * group.
  it.each(["Baiduspider", "PetalBot", "Googlebot", "Bingbot"])(
    "names no group for the %s search crawler",
    (userAgent) => {
      expect(rulesFor(userAgent)).toBe("");
    }
  );

  it("publishes the canonical host and sitemap", () => {
    expect(robots).toContain("Host: isaacvazquez.com");
    expect(robots).toContain(
      "Sitemap: https://isaacvazquez.com/sitemap.xml"
    );
  });
});

describe("legacy release notes URL", () => {
  it("permanently redirects to the canonical changelog", () => {
    expect(nextConfig).toMatch(
      /source:\s*['"]\/release-notes['"][\s\S]*?destination:\s*['"]\/changelog['"][\s\S]*?permanent:\s*true/
    );
  });
});

describe("SEO page sitemap freshness", () => {
  // Each identity page carries the date of its last copy change, kept in step
  // with the page's own dateModified. The 2026-09-14 pass rewrote copy on all
  // of them, the 2026-09-28 bio pass rewrote home, about, contact, and the
  // résumé again, Isaac's answers on 2026-09-29 changed home, about, and the
  // résumé once more, and on 2026-10-01 home, about, and contact named the
  // product roles he is looking for, and on 2026-10-19 about, contact, and
  // the résumé were each set as one object (the proof, the reply card, and
  // the sheet on the press bed) with new copy on all three. Home's copy last
  // changed on 2026-12-25, when its projects line and train readout were reworded.
  // The portfolio's case study copy last changed on 2026-12-11.
  it.each([
    ["/", "2026-12-25T00:00:00.000Z"],
    ["/about", "2026-10-19T00:00:00.000Z"],
    ["/contact", "2026-10-19T00:00:00.000Z"],
    ["/resume", "2026-10-19T00:00:00.000Z"],
    ["/portfolio", "2026-12-11T00:00:00.000Z"],
  ])("records the latest copy change for %s", (pathname, lastmod) => {
    const entry = getPublicSitemapEntries().find(
      ({ loc }: { loc: string }) => loc === pathname
    );

    expect(entry?.lastmod).toBe(lastmod);
  });

  // The writing index moves with its newest post (see sitemap-consistency), so
  // only its own copy change is a fixed floor.
  it("dates /writing no earlier than its own copy change", () => {
    const entry = getPublicSitemapEntries().find(
      ({ loc }: { loc: string }) => loc === "/writing"
    );

    expect(new Date(entry?.lastmod ?? 0).getTime()).toBeGreaterThanOrEqual(
      new Date("2026-09-28T00:00:00.000Z").getTime()
    );
  });

  // The accessibility statement's contrast figures were corrected on
  // 2026-10-02 and its copy last changed on 2026-10-26.
  // The arcade's line about its keys changed on 2026-12-25.
  it.each([
    ["/accessibility", "2026-10-26T00:00:00.000Z"],
    ["/arcade", "2026-12-25T00:00:00.000Z"],
  ])("keeps the latest content date for %s", (pathname, lastmod) => {
    const entry = getPublicSitemapEntries().find(
      ({ loc }: { loc: string }) => loc === pathname
    );

    expect(entry?.lastmod).toBe(lastmod);
  });

  it("publishes the dashboards section hub with its latest copy change", () => {
    const entry = getPublicSitemapEntries().find(
      ({ loc }: { loc: string }) => loc === "/dashboards"
    );

    expect(entry).toMatchObject({
      lastmod: "2026-12-25T00:00:00.000Z",
    });
  });

  it.each([
    "/mba-internship-notifications",
    "/news-pulse",
    "/changelog",
    "/resume",
    "/score-pools",
    "/score-pools/tracker",
    "/world-cup-2026",
  ])("records the audit implementation for %s", (pathname) => {
    const entry = getPublicSitemapEntries().find(
      ({ loc }: { loc: string }) => loc === pathname
    );

    expect(new Date(entry?.lastmod ?? 0).getTime()).toBeGreaterThanOrEqual(
      new Date("2026-07-23T00:00:00.000Z").getTime()
    );
  });
});
