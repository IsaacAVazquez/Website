import fs from "fs";
import matter from "gray-matter";
import { BLOG_TOPIC_PAGES } from "@/lib/blog-config";
import { formula1Snapshot } from "@/data/formula1Snapshot";
import { golfSnapshot } from "@/data/golfSnapshot";
import { laLigaSnapshot } from "@/data/laLigaSnapshot";
import { mlbSnapshot } from "@/data/mlbSnapshot";
import { nbaSnapshot } from "@/data/nbaSnapshot";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getPublicSitemapEntries } = require("../../../src/lib/sitemap.js") as {
  getPublicSitemapEntries: () => Array<{
    loc: string;
    lastmod: string;
    changefreq: string;
    priority: number;
  }>;
};

// sitemap.js leaves a post out until its publish date, read from the clock.
// On that date the committed file still lacks the post until the next refresh
// commit regenerates it (scripts/ci/commit-and-push-snapshot.sh), so a file
// built the day before also counts.
function expectCommittedInventory() {
  const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");
  const siteUrl = "https://isaacvazquez.com";
  const readTag = (block: string, tag: string) =>
    block.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1];

  const actual = Array.from(sitemap.matchAll(/<url>(.*?)<\/url>/gs), (match) => {
    const block = match[1];
    const loc = readTag(block, "loc") ?? "";
    return {
      loc: loc === siteUrl ? "/" : loc.replace(siteUrl, ""),
      lastmod: readTag(block, "lastmod"),
      changefreq: readTag(block, "changefreq"),
      priority: Number(readTag(block, "priority")),
    };
  }).sort((a, b) => a.loc.localeCompare(b.loc));

  const inventoryAt = (now: number) => {
    jest.useFakeTimers({ now });
    try {
      let entries: ReturnType<typeof getPublicSitemapEntries> = [];
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        entries = (require("../sitemap.js") as { getPublicSitemapEntries: typeof getPublicSitemapEntries })
          .getPublicSitemapEntries();
      });
      return entries
        .map((entry) => ({
          loc: entry.loc,
          lastmod: entry.lastmod,
          changefreq: entry.changefreq,
          priority: entry.priority,
        }))
        .sort((a, b) => a.loc.localeCompare(b.loc));
    } finally {
      jest.useRealTimers();
    }
  };
  const today = inventoryAt(Date.now());
  const yesterday = inventoryAt(Date.now() - 24 * 60 * 60 * 1000);

  expect(actual).toEqual(JSON.stringify(actual) === JSON.stringify(yesterday) ? yesterday : today);
}

describe("public sitemap", () => {
  it("matches the canonical route inventory and freshness metadata", () => {
    expectCommittedInventory();
  });

  it("still matches on the publish date of a post the committed file has not picked up", () => {
    const read = fs.readFileSync;
    const list = fs.readdirSync;
    const publishedToday = new Date().toISOString().slice(0, 10);
    const isScheduled = (file: unknown) => String(file).endsWith("content/blog/zz-scheduled.mdx");
    const readSpy = jest.spyOn(fs, "readFileSync").mockImplementation((file, options) =>
      isScheduled(file)
        ? `---\ntitle: "Later"\nexcerpt: "Later"\ncategory: "Test"\ncluster: "Test"\npublishedAt: "${publishedToday}"\n---\nBody`
        : read(file, options)
    );
    const listSpy = jest.spyOn(fs, "readdirSync").mockImplementation(((dir: string, options: never) => {
      const entries = list(dir, options) as unknown[];
      return String(dir).endsWith("content/blog") ? [...entries, "zz-scheduled.mdx"] : entries;
    }) as typeof fs.readdirSync);
    try {
      expectCommittedInventory();
    } finally {
      readSpy.mockRestore();
      listSpy.mockRestore();
    }
  });

  it.each([
    ["/formula-1", formula1Snapshot.generatedAt],
    ["/golf", golfSnapshot.summary.tournament?.generatedAt],
    ["/la-liga", laLigaSnapshot.generatedAt],
    ["/mlb", mlbSnapshot.generatedAt],
    ["/nba", nbaSnapshot.generatedAt],
    ...["/fantasy-football/weekly", "/fantasy-football/waivers"].map((route) => [
      route,
      JSON.parse(fs.readFileSync(
        fs.existsSync("public/data/fantasy/weekly.json")
          ? "public/data/fantasy/weekly.json"
          : "public/data/fantasy/ppr.json",
        "utf8"
      )).generatedAt,
    ]),
    [
      "/spacex-mission-control",
      JSON.parse(fs.readFileSync("src/data/spacexSnapshot.generated.json", "utf8"))
        .generatedAt,
    ],
  ])("never lags the current snapshot timestamp for %s", (pathname, generatedAt) => {
    // A redesign may date a route past its snapshot, so the floor is the snapshot, not the exact value.
    const entry = getPublicSitemapEntries().find(({ loc }) => loc === pathname);
    expect(entry?.lastmod).toBeDefined();
    expect(entry!.lastmod >= new Date(generatedAt as string).toISOString()).toBe(true);
  });

  it("keeps the existing fantasy date before a weekly snapshot is published", () => {
    const read = fs.readFileSync;
    const spy = jest.spyOn(fs, "readFileSync").mockImplementation((file, options) => {
      if (String(file).endsWith("public/data/fantasy/weekly.json")) {
        throw Object.assign(new Error("Not published"), { code: "ENOENT" });
      }
      return read(file, options);
    });
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getPublicSitemapEntries: readEntries } = require("../sitemap.js") as {
          getPublicSitemapEntries: typeof getPublicSitemapEntries;
        };
        const entries = readEntries();
        const draftDate = entries.find((entry) => entry.loc === "/fantasy-football/draft-tracker")?.lastmod;
        for (const route of ["/fantasy-football/weekly", "/fantasy-football/waivers"]) {
          expect(entries.find((entry) => entry.loc === route)?.lastmod).toBe(draftDate);
        }
      });
    } finally {
      spy.mockRestore();
    }
  });

  // The reader drops a post with a missing required field, so the article
  // route 404s; the sitemap must not advertise that URL.
  it("leaves out a post the reader would reject", () => {
    const read = fs.readFileSync;
    const list = fs.readdirSync;
    const isBadPost = (file: unknown) => String(file).endsWith("content/blog/zz-bad-excerpt.mdx");
    const readSpy = jest.spyOn(fs, "readFileSync").mockImplementation((file, options) =>
      isBadPost(file)
        ? '---\ntitle: "Bad"\nexcerpt: ""\ncategory: "Test"\npublishedAt: "2026-01-01"\n---\nBody'
        : read(file, options)
    );
    const listSpy = jest.spyOn(fs, "readdirSync").mockImplementation(((dir: string, options: never) => {
      const entries = list(dir, options) as unknown[];
      return String(dir).endsWith("content/blog") ? [...entries, "zz-bad-excerpt.mdx"] : entries;
    }) as typeof fs.readdirSync);
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getPublicSitemapEntries: readEntries } = require("../sitemap.js") as {
          getPublicSitemapEntries: typeof getPublicSitemapEntries;
        };
        const locs = readEntries().map(({ loc }) => loc);
        expect(locs).toContain("/writing");
        expect(locs).not.toContain("/writing/zz-bad-excerpt");
      });
    } finally {
      readSpy.mockRestore();
      listSpy.mockRestore();
    }
  });

  // Google only trusts lastmod when it tracks real changes, and a new post
  // changes the writing index and the topic page it is filed under.
  describe("writing freshness", () => {
    const entries = getPublicSitemapEntries();
    const lastmodOf = (loc: string) => entries.find((entry) => entry.loc === loc)?.lastmod ?? "";
    const posts = entries
      .filter(({ loc }) => /^\/writing\/(?!topics\/)[^/]+$/.test(loc))
      .map(({ loc, lastmod }) => {
        const slug = loc.replace("/writing/", "");
        const { data } = matter(fs.readFileSync(`content/blog/${slug}.mdx`, "utf8"));
        return { lastmod, topic: data.cluster || data.archiveBucket };
      });
    const newest = (candidates: typeof posts) =>
      candidates.map(({ lastmod }) => lastmod).sort().at(-1) ?? "";

    it("dates the writing index no earlier than its newest post", () => {
      expect(posts.length).toBeGreaterThan(0);
      expect(lastmodOf("/writing") >= newest(posts)).toBe(true);
    });

    it.each(BLOG_TOPIC_PAGES.map(({ slug, label }) => [slug, label]))(
      "dates /writing/topics/%s no earlier than the newest post filed under it",
      (slug, label) => {
        const filed = posts.filter(({ topic }) => topic === label);
        expect(filed.length).toBeGreaterThan(0);
        expect(lastmodOf(`/writing/topics/${slug}`) >= newest(filed)).toBe(true);
      }
    );
  });

  it("keeps the score pools settings form out of the sitemap", () => {
    const locs = getPublicSitemapEntries().map(({ loc }) => loc);
    expect(locs).not.toContain("/score-pools/settings");
  });

  it("publishes the trade calculator as a weekly fantasy leaf", () => {
    const entries = getPublicSitemapEntries();
    const draftTracker = entries.find(({ loc }) => loc === "/fantasy-football/draft-tracker");
    const tradeCalculator = entries.find(
      ({ loc }) => loc === "/fantasy-football/trade-calculator"
    );

    expect(tradeCalculator).toMatchObject({
      changefreq: "weekly",
      priority: 0.6,
      lastmod: draftTracker?.lastmod,
    });
  });
});
