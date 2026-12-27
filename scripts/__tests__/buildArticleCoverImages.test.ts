/**
 * @jest-environment node
 */
import { spawnSync } from "child_process";
import { createHash } from "crypto";
import os from "os";
import path from "path";
import { pathToFileURL } from "node:url";
import { promises as fs } from "fs";

import {
  applyCoverFrontmatter,
  buildArticleCoverImages,
} from "../buildArticleCoverImages";
import { ARTICLE_COVER_IMAGES } from "../data/articleCoverImages";

const THUMB_URL = "https://upload.wikimedia.org/thumb/example/1600px-example.jpg";

type WikimediaEntry = Extract<
  (typeof ARTICLE_COVER_IMAGES)[number],
  { strategy: "wikimedia" }
>;
const WIKIMEDIA_ENTRIES = ARTICLE_COVER_IMAGES.filter(
  (entry): entry is WikimediaEntry => entry.strategy === "wikimedia"
);
const HOROLOGY = WIKIMEDIA_ENTRIES.find(
  (entry) => entry.slug === "a-history-of-horology"
)!;

function commonsFileResponse(overrides: Record<string, unknown> = {}): Response {
  const body = {
    query: {
      pages: {
        "42": {
          title: HOROLOGY.title,
          imageinfo: [
            {
              url: overrides.url ?? "https://upload.wikimedia.org/example.jpg",
              sha1: overrides.sha1 ?? HOROLOGY.sha1,
              thumburl: THUMB_URL,
              descriptionurl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
              mime: overrides.mime ?? "image/jpeg",
              width: 1600,
              height: 900,
              extmetadata: {
                License: { value: "cc-by-2.0" },
                LicenseShortName: { value: "CC BY 2.0" },
                Artist: { value: '<a href="/wiki/User:Jane">Jane Doe</a>' },
                ImageDescription: { value: "An example subject" },
                ...(overrides.extmetadata as Record<string, unknown> | undefined),
              },
            },
          ],
        },
      },
    },
  };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

function imageResponse(): Response {
  return new Response(Buffer.from("fake-image-bytes", "utf8"), {
    headers: { "content-type": "image/jpeg" },
  });
}

/** A mock fetch that answers Commons API lookups and thumbnail downloads. */
function makeFetch(
  apiResponse: () => Response
): jest.MockedFunction<typeof fetch> {
  return jest.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("/w/api.php")) {
      return apiResponse();
    }
    if (url === THUMB_URL) {
      return imageResponse();
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as jest.MockedFunction<typeof fetch>;
}

async function makeProjectRoot(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "article-covers-"));
}

async function writeArticle(
  projectRoot: string,
  slug: string,
  frontmatter: string
): Promise<string> {
  const dir = path.join(projectRoot, "content", "blog");
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${slug}.mdx`);
  await fs.writeFile(filePath, `${frontmatter}\n\n# ${slug}\n\nBody.\n`, "utf8");
  return filePath;
}

const HOROLOGY_FRONTMATTER = `---
title: "A Short History of Horology"
excerpt: "From sundials to atomic clocks."
publishedAt: "2026-06-09"
category: "Essay"
tags: ["Horology"]
featured: false
archiveBucket: "Signals & Commentary"
author: "Isaac Vazquez"
seo:
  title: "A Short History of Horology"
  description: "A history of timekeeping."
---`;

const EARTHQUAKE_FRONTMATTER = `---
title: "Building an Earthquake Dashboard"
excerpt: "A calm read on a firehose."
publishedAt: "2026-05-01"
category: "Data Product"
tags: ["Dashboards"]
featured: false
archiveBucket: "Space & Experiments"
author: "Isaac Vazquez"
coverImage: "/writing/building-an-earthquake-dashboard/opengraph-image"
---`;

describe("applyCoverFrontmatter", () => {
  const fields = {
    coverImage: "/images/writing/covers/x.jpg",
    coverImageAlt: "Alt text",
    coverImageCredit: "Jane Doe, CC BY 2.0 via Wikimedia Commons",
    coverImageCreditUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
  };

  it("inserts the four fields after author, before seo", () => {
    const out = applyCoverFrontmatter(HOROLOGY_FRONTMATTER, fields);
    expect(out).toContain('coverImage: "/images/writing/covers/x.jpg"');
    expect(out).toContain('coverImageAlt: "Alt text"');
    expect(out).toContain(
      'coverImageCredit: "Jane Doe, CC BY 2.0 via Wikimedia Commons"'
    );
    // Placed between author and the seo block.
    expect(out.indexOf("author:")).toBeLessThan(out.indexOf("coverImage:"));
    expect(out.indexOf("coverImage:")).toBeLessThan(out.indexOf("seo:"));
    // Untouched fields survive.
    expect(out).toContain('title: "A Short History of Horology"');
  });

  it("replaces an existing coverImage line in place", () => {
    const out = applyCoverFrontmatter(EARTHQUAKE_FRONTMATTER, fields);
    expect(out).not.toContain("opengraph-image");
    expect(out).toContain('coverImage: "/images/writing/covers/x.jpg"');
    // Exactly one coverImage line.
    expect(out.match(/^coverImage:/gm)).toHaveLength(1);
  });

  it("is idempotent", () => {
    const once = applyCoverFrontmatter(HOROLOGY_FRONTMATTER, fields);
    const twice = applyCoverFrontmatter(once, fields);
    expect(twice).toEqual(once);
  });
});

describe("buildArticleCoverImages", () => {
  it("downloads a photo and writes attribution for a wikimedia entry", async () => {
    const projectRoot = await makeProjectRoot();
    await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
    const fetchImpl = makeFetch(() => commonsFileResponse());

    const result = await buildArticleCoverImages({
      projectRoot,
      fetchImpl,
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    expect(result.updated).toEqual(["a-history-of-horology"]);
    expect(result.failed).toEqual([]);

    const savedImage = path.join(
      projectRoot,
      "public/images/writing/covers/a-history-of-horology.jpg"
    );
    expect(await fs.readFile(savedImage, "utf8")).toBe("fake-image-bytes");

    const article = await fs.readFile(
      path.join(projectRoot, "content/blog/a-history-of-horology.mdx"),
      "utf8"
    );
    expect(article).toContain(
      'coverImage: "/images/writing/covers/a-history-of-horology.jpg"'
    );
    expect(article).toContain(
      'coverImageCredit: "Jane Doe, CC BY 2.0 via Wikimedia Commons"'
    );
    expect(article).toContain(
      'coverImageCreditUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg"'
    );
  });

  it("skips a post that already has a cover unless forced", async () => {
    const projectRoot = await makeProjectRoot();
    await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
    const coversDir = path.join(projectRoot, "public/images/writing/covers");
    await fs.mkdir(coversDir, { recursive: true });
    await fs.writeFile(
      path.join(coversDir, "a-history-of-horology.jpg"),
      "existing"
    );
    const fetchImpl = makeFetch(() => commonsFileResponse());

    const result = await buildArticleCoverImages({
      projectRoot,
      fetchImpl,
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    expect(result.skipped).toEqual(["a-history-of-horology"]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("fails soft when the file is not free, leaving frontmatter intact", async () => {
    const projectRoot = await makeProjectRoot();
    const articlePath = await writeArticle(
      projectRoot,
      "a-history-of-horology",
      HOROLOGY_FRONTMATTER
    );
    const fetchImpl = makeFetch(() =>
      commonsFileResponse({
        extmetadata: {
          License: { value: "fair use" },
          LicenseShortName: { value: "Fair use" },
        },
      })
    );

    const result = await buildArticleCoverImages({
      projectRoot,
      fetchImpl,
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    expect(result.updated).toEqual([]);
    expect(result.failed).toHaveLength(1);
    expect(await fs.readFile(articlePath, "utf8")).toEqual(
      `${HOROLOGY_FRONTMATTER}\n\n# a-history-of-horology\n\nBody.\n`
    );
  });

  it("asks Commons for the planned file by title and never searches", async () => {
    const projectRoot = await makeProjectRoot();
    await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
    const fetchImpl = makeFetch(() => commonsFileResponse());

    await buildArticleCoverImages({
      projectRoot,
      fetchImpl,
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    const { searchParams } = new URL(String(fetchImpl.mock.calls[0][0]));
    expect(searchParams.get("titles")).toBe(HOROLOGY.title);
    expect(searchParams.get("iiprop")?.split("|")).toContain("sha1");
    expect(searchParams.has("generator")).toBe(false);
  });

  it.each([
    [
      "has a file with another hash under the title",
      () => commonsFileResponse({ sha1: "0".repeat(40) }),
      /no longer the pinned file/,
    ],
    [
      "has no file under the title",
      () =>
        new Response(
          JSON.stringify({ query: { pages: { "-1": { title: HOROLOGY.title, missing: "" } } } })
        ),
      /Commons has no/,
    ],
  ])("fails the entry with nothing downloaded when Commons %s", async (_case, apiResponse, error) => {
    const projectRoot = await makeProjectRoot();
    await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
    const fetchImpl = makeFetch(apiResponse);

    const result = await buildArticleCoverImages({
      projectRoot,
      fetchImpl,
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    expect(result.updated).toEqual([]);
    expect(result.failed[0].error).toMatch(error);
    // One lookup, with no second try by search and no image request.
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  describe("when Commons serves the original instead of a scaled copy", () => {
    const original = () =>
      commonsFileResponse({ url: `${THUMB_URL}?utm_content=original`, sha1: HOROLOGY.sha1 });

    async function run() {
      const projectRoot = await makeProjectRoot();
      await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
      const result = await buildArticleCoverImages({
        projectRoot,
        fetchImpl: makeFetch(original),
        only: ["a-history-of-horology"],
        logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
      });
      return { projectRoot, result };
    }

    it("fails the entry and writes no file when the bytes do not match the hash", async () => {
      const { projectRoot, result } = await run();

      expect(result.failed[0].error).toMatch(/do not match its SHA-1/);
      await expect(
        fs.access(path.join(projectRoot, "public/images/writing/covers"))
      ).rejects.toThrow();
    });

    it("saves bytes that match the hash", async () => {
      const pinned = jest.replaceProperty(
        HOROLOGY,
        "sha1",
        createHash("sha1").update("fake-image-bytes").digest("hex")
      );
      try {
        const { result } = await run();
        expect(result.updated).toEqual(["a-history-of-horology"]);
      } finally {
        pinned.restore();
      }
    });
  });

  it.each(WIKIMEDIA_ENTRIES.map((entry) => [entry.slug, entry] as const))(
    "pins %s to the Commons file its post already credits",
    async (slug, entry) => {
      expect(entry.sha1).toMatch(/^[0-9a-f]{40}$/);
      const article = await fs.readFile(path.resolve(`content/blog/${slug}.mdx`), "utf8");
      const creditUrl = article.match(/^coverImageCreditUrl: "(.+)"$/m)?.[1];
      // A new post has no credit until its first fetch writes one.
      if (!creditUrl) return;
      expect(decodeURIComponent(creditUrl).replaceAll("_", " ")).toBe(
        `https://commons.wikimedia.org/wiki/${entry.title}`
      );
    }
  );

  it("writes the alt text from the plan, whatever the Commons description says", async () => {
    const projectRoot = await makeProjectRoot();
    await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
    await buildArticleCoverImages({
      projectRoot,
      fetchImpl: makeFetch(() => commonsFileResponse()),
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    const article = await fs.readFile(
      path.join(projectRoot, "content/blog/a-history-of-horology.mdx"),
      "utf8"
    );
    expect(article).toContain(`coverImageAlt: ${JSON.stringify(HOROLOGY.alt)}`);
    expect(article).not.toContain("An example subject");
  });

  it("credits the attribution Commons asks for when it differs from the artist", async () => {
    const projectRoot = await makeProjectRoot();
    await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);

    await buildArticleCoverImages({
      projectRoot,
      fetchImpl: makeFetch(() =>
        commonsFileResponse({
          extmetadata: {
            Artist: { value: "Waltham Watch Company" },
            Attribution: { value: "Auckland Museum" },
          },
        })
      ),
      only: ["a-history-of-horology"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    expect(
      await fs.readFile(
        path.join(projectRoot, "content/blog/a-history-of-horology.mdx"),
        "utf8"
      )
    ).toContain('coverImageCredit: "Auckland Museum, CC BY 2.0 via Wikimedia Commons"');
  });

  // The cover workflow reads this exit code, so it is checked on the real
  // command. The project root has no articles, which fails the entry before
  // any network call.
  it("exits non-zero and prints the failed count when a planned cover fails", async () => {
    // Load tsx in Node so the CLI test also runs where IPC sockets are unavailable.
    const run = spawnSync(
      process.execPath,
      ["--import", pathToFileURL(require.resolve("tsx")).href, path.resolve("scripts/buildArticleCoverImages.ts"), "--only=a-history-of-horology"],
      { cwd: await makeProjectRoot(), encoding: "utf8" }
    );

    expect(run.status).toBe(1);
    expect(run.stdout).toContain("1 failed.");
    expect(run.stderr).toContain("a-history-of-horology");
  });

  // Commons serves scanned books as application/pdf and image/vnd.djvu, and a
  // DjVu scan would pass a check that only looked for an "image/" prefix.
  it.each(["application/pdf", "image/vnd.djvu"])(
    "rejects a freely licensed %s file",
    async (mime) => {
      const projectRoot = await makeProjectRoot();
      await writeArticle(projectRoot, "a-history-of-horology", HOROLOGY_FRONTMATTER);
      const fetchImpl = makeFetch(() => commonsFileResponse({ mime }));

      const result = await buildArticleCoverImages({
        projectRoot,
        fetchImpl,
        only: ["a-history-of-horology"],
        logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
      });

      expect(result.updated).toEqual([]);
      expect(result.failed).toHaveLength(1);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  );

  it("leaves editorial-card and manual entries untouched", async () => {
    const projectRoot = await makeProjectRoot();
    const fetchImpl = makeFetch(() => commonsFileResponse());

    const result = await buildArticleCoverImages({
      projectRoot,
      fetchImpl,
      only: ["is-rag-dead-2026", "world-cup-2026-contenders-1-spain"],
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });

    expect(result.keptCard).toEqual(["is-rag-dead-2026"]);
    expect(result.manual).toEqual(["world-cup-2026-contenders-1-spain"]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
