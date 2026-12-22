import fs from "fs";
import path from "path";
import matter from "gray-matter";
import {
  BLOG_CLUSTER_ORDER,
  BLOG_TOPIC_PAGES,
  getBlogTopicPageForPost,
} from "../blog-config";
import { fitMetaDescription } from "../seo";

const LEAD_GEN_BLOG_SLUGS = [
  "ai-prd-writing-prompts-structure",
  "ai-product-discovery-workflow",
  "ai-roadmapping-from-feedback",
  "ai-user-research-synthesis-workflow",
  "ai-email-stakeholder-comms-pm",
  "agentic-ai-explained-for-product-managers",
  "build-vs-buy-agentic-ai-platform",
  "ai-agents-customer-support-what-works",
  "evaluate-agentic-ai-product-pm-framework",
  "building-an-investment-research-platform",
  "interchange-iq-payment-fee-analyzer",
  "reasoning-model-economics-when-to-use-which",
  "building-reliable-software-systems",
  "complete-guide-qa-engineering",
  "qa-engineer-guide-testing-ai-systems",
] as const;

const LEAD_GEN_INTERNAL_LINK_RULES = {
  minRelatedWritingLinks: 2,
};

const blogDirectory = path.join(process.cwd(), "content/blog");

function readBlogPost(slug: string) {
  const filePath = path.join(blogDirectory, `${slug}.mdx`);
  const fileContents = fs.readFileSync(filePath, "utf8");
  return matter(fileContents);
}

function readLeadGenPost(slug: string) {
  return readBlogPost(slug);
}

function getWorldCupPostSlugs() {
  return fs
    .readdirSync(blogDirectory)
    .filter((file) => file.includes("world-cup") && file.endsWith(".mdx"))
    .map((file) => file.replace(/\.mdx$/, ""));
}

const WORLD_CUP_TEAM_COVER_IMAGES: Record<string, string> = {
  "world-cup-2026-contenders-1-spain":
    "/images/writing/world-cup-team-photos/spain.jpg",
  "world-cup-2026-contenders-2-france":
    "/images/writing/world-cup-team-photos/france.jpg",
  "world-cup-2026-contenders-3-england":
    "/images/writing/world-cup-team-photos/england.jpg",
  "world-cup-2026-contenders-4-argentina":
    "/images/writing/world-cup-team-photos/argentina.jpg",
  "world-cup-2026-contenders-5-brazil":
    "/images/writing/world-cup-team-photos/brazil.jpg",
  "world-cup-2026-contenders-6-portugal":
    "/images/writing/world-cup-team-photos/portugal.jpg",
  "world-cup-2026-contenders-7-germany":
    "/images/writing/world-cup-team-photos/germany.jpg",
  "world-cup-2026-contenders-8-netherlands":
    "/images/writing/world-cup-team-photos/netherlands.jpg",
  "world-cup-2026-contenders-9-morocco":
    "/images/writing/world-cup-team-photos/morocco.jpg",
  "world-cup-2026-contenders-10-belgium":
    "/images/writing/world-cup-team-photos/belgium.jpg",
};

describe("lead-gen blog content rules", () => {
  it("requires cluster, cover image, and CTA metadata for every priority post", () => {
    for (const slug of LEAD_GEN_BLOG_SLUGS) {
      const { data } = readLeadGenPost(slug);

      expect(data.coverImage).toBe(`/writing/${slug}/opengraph-image`);
      expect(typeof data.cluster).toBe("string");
      expect(BLOG_CLUSTER_ORDER).toContain(data.cluster);
      expect(data.cta).toEqual(
        expect.objectContaining({
          title: expect.any(String),
          description: expect.any(String),
          href: expect.stringMatching(/^\//),
        })
      );
    }
  });

  it("requires at least two related-writing links in every priority post body", () => {
    for (const slug of LEAD_GEN_BLOG_SLUGS) {
      const { content } = readLeadGenPost(slug);
      const writingLinks = content.match(/\]\(\/writing\//g) || [];

      expect(writingLinks.length).toBeGreaterThanOrEqual(
        LEAD_GEN_INTERNAL_LINK_RULES.minRelatedWritingLinks
      );
    }
  });
});

describe("World Cup blog content rules", () => {
  it("uses explicit object cover metadata for every World Cup article", () => {
    const slugs = getWorldCupPostSlugs();

    expect(slugs.length).toBeGreaterThan(0);

    for (const slug of slugs) {
      const { data } = readBlogPost(slug);
      const teamCoverImage = WORLD_CUP_TEAM_COVER_IMAGES[slug];

      if (teamCoverImage) {
        expect(data.coverImage).toBe(teamCoverImage);
        expect(data.coverImageAlt).toEqual(expect.any(String));
        expect(data.coverImageCredit).toEqual(
          expect.stringContaining("Wikimedia Commons")
        );
        expect(data.coverImageCreditUrl).toEqual(
          expect.stringMatching(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
        );
        continue;
      }

      if (data.coverImage === `/images/writing/covers/${slug}.jpg`) {
        expect(data.coverImageAlt).toEqual(expect.any(String));
        expect(data.coverImageCredit).toEqual(
          expect.stringContaining("Wikimedia Commons")
        );
        expect(data.coverImageCreditUrl).toEqual(
          expect.stringMatching(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
        );
        continue;
      }

      expect(data.coverImage).toBe(`/writing/${slug}/opengraph-image`);
    }
  });
});

describe("article search metadata rules", () => {
  it("uses complete, distinct search snippets for professional writing topics", () => {
    const files = fs.readdirSync(blogDirectory).filter((file) => /\.mdx?$/.test(file));
    const titles = new Set<string>();

    for (const file of files) {
      const { data } = matter(fs.readFileSync(path.join(blogDirectory, file), "utf8"));
      if (!data.cluster) continue;

      // Check authored text before the fitting helper can silently clip it.
      const title = data.seo?.title;
      const description = data.seo?.description;
      expect(typeof title).toBe("string");
      expect(typeof description).toBe("string");
      // 44 characters keeps the title within 60 once the site name is added.
      expect(title.length).toBeLessThanOrEqual(44);
      expect(fitMetaDescription(description)).toBe(description);
      expect(description).toMatch(/[.!?]$/);
      expect(titles.has(title.toLowerCase())).toBe(false);
      titles.add(title.toLowerCase());
    }
    expect(titles.size).toBeGreaterThan(0);
  });

  // Every post, lead or archive, as the article page sends it out.
  it("ships every post a whole title and a description that fits", () => {
    const files = fs.readdirSync(blogDirectory).filter((file) => /\.mdx?$/.test(file));
    const problems: string[] = [];

    for (const file of files) {
      const { data } = matter(fs.readFileSync(path.join(blogDirectory, file), "utf8"));
      const title = String(data.seo?.title || data.title);
      const description = fitMetaDescription(
        String(data.seo?.description || data.excerpt || data.title),
      );
      // constructMetadata adds the site name, so an authored suffix would show beside it.
      if (title.includes(" | ")) problems.push(`${file}: title carries its own suffix`);
      if (description.endsWith("…")) problems.push(`${file}: description is clipped`);
      if (description.length < 110) {
        problems.push(`${file}: description is ${description.length} characters`);
      }
    }

    expect(problems).toEqual([]);
  });

  // blog.ts drops a post that fails either check, which would 404 it quietly.
  it("gives every post a plain slug and the frontmatter the reader requires", () => {
    const files = fs.readdirSync(blogDirectory).filter((file) => /\.mdx?$/.test(file));

    for (const file of files) {
      const { data } = matter(fs.readFileSync(path.join(blogDirectory, file), "utf8"));
      // The reader, the sitemap, and the build scripts only read .mdx.
      expect(file).toMatch(/^[a-z0-9][a-z0-9-]*\.mdx$/);
      for (const field of ["title", "excerpt", "category", "publishedAt"]) {
        expect({ file, field, value: data[field] }).toEqual({
          file,
          field,
          value: expect.stringMatching(/\S/),
        });
      }
    }
  });

  it("keeps publication and update dates valid and chronological", () => {
    const files = fs
      .readdirSync(blogDirectory)
      .filter((file) => file.endsWith(".mdx") || file.endsWith(".md"));

    for (const file of files) {
      const { data } = matter(
        fs.readFileSync(path.join(blogDirectory, file), "utf8")
      );
      expect(data.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // The engine rolls an impossible day such as 2026-02-30 forward and
      // never rejects it, so the date has to survive a round trip.
      expect(new Date(data.publishedAt).toISOString().slice(0, 10)).toBe(data.publishedAt);

      if (data.updatedAt) {
        expect(data.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(new Date(data.updatedAt).toISOString().slice(0, 10)).toBe(data.updatedAt);
        expect(data.updatedAt >= data.publishedAt).toBe(true);
      }

      // postedAt is the day a backdated post actually went live, so it only
      // belongs on a post that went live after its stated date.
      if (data.postedAt) {
        expect(data.postedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(new Date(data.postedAt).toISOString().slice(0, 10)).toBe(data.postedAt);
        expect(data.postedAt > data.publishedAt).toBe(true);
      }
    }
  });
});

// public/llms.txt is kept by hand, so a retitled post leaves its old title there.
describe("llms.txt article list", () => {
  it("names every linked article by its current title", () => {
    const llms = fs.readFileSync(path.join(process.cwd(), "public/llms.txt"), "utf8");
    const links = [
      ...llms.matchAll(/^- \[(.+)\]\(https:\/\/isaacvazquez\.com\/writing\/([a-z0-9-]+)\)$/gm),
    ];

    expect(links.length).toBeGreaterThan(0);
    for (const [, title, slug] of links) {
      expect({ slug, title }).toEqual({ slug, title: readBlogPost(slug).data.title });
    }
  });
});

describe("writing topic architecture", () => {
  it("assigns every article to one crawlable topic page", () => {
    const files = fs
      .readdirSync(blogDirectory)
      .filter((file) => file.endsWith(".mdx") || file.endsWith(".md"));

    expect(new Set(BLOG_TOPIC_PAGES.map((topic) => topic.slug)).size).toBe(
      BLOG_TOPIC_PAGES.length
    );

    for (const file of files) {
      const { data } = matter(
        fs.readFileSync(path.join(blogDirectory, file), "utf8")
      );
      expect(getBlogTopicPageForPost(data)).toBeDefined();
    }
  });
});

describe("primary-source citation rules", () => {
  it.each([
    "context-engineering-replacing-prompt-engineering",
    "evals-are-the-new-test-suite",
    "is-rag-dead-2026",
    "prompt-injection-is-a-product-problem",
    "what-an-ai-agent-actually-costs-in-production",
  ])("keeps primary-source links in %s", (slug) => {
    const { content } = readBlogPost(slug);
    const externalLinks = content.match(/\]\(https:\/\/[^)]+\)/g) || [];

    expect(externalLinks.length).toBeGreaterThan(0);
  });
});
