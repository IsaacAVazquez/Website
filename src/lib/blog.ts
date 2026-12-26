import fs from "fs";
import path from "path";
import matter from "gray-matter";
import {
  BLOG_ARCHIVE_BUCKET_ORDER,
  BLOG_CLUSTER_ORDER,
  getBlogTopicPage,
  HOMEPAGE_PROOF_OF_WORK_SLUGS,
  getBlogCoverImageUrl,
  type BlogArchiveBucket,
  type BlogCluster,
  type BlogPostCTA,
} from "./blog-config";

export interface BlogPostPreview {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  /** The day the post first went live, when that came after publishedAt. */
  postedAt?: string;
  updatedAt?: string;
  category: string;
  tags: string[];
  readingTime: string;
  wordCount: number;
  coverImage: string;
  coverImageAlt?: string;
  coverImageCredit?: string;
  coverImageCreditUrl?: string;
  cluster?: BlogCluster;
  archiveBucket?: BlogArchiveBucket;
  cta?: BlogPostCTA;
}

export interface BlogPost extends BlogPostPreview {
  content: string;
  seo?: {
    title?: string;
    description?: string;
    keywords?: string[];
  };
}

interface BlogPostMetadata {
  title: string;
  excerpt: string;
  publishedAt: string;
  /** The day the post first went live, when that came after publishedAt. */
  postedAt?: string;
  updatedAt?: string;
  category: string;
  tags: string[];
  coverImage?: string;
  coverImageAlt?: string;
  coverImageCredit?: string;
  coverImageCreditUrl?: string;
  cluster?: BlogCluster;
  archiveBucket?: BlogArchiveBucket;
  cta?: BlogPostCTA;
  seo?: BlogPost["seo"];
}

const postsDirectory = path.join(process.cwd(), "content/blog");

function calculateWordCount(content: string): number {
  return content.trim().split(/\s+/).filter(Boolean).length;
}

function calculateReadingTime(content: string): string {
  const wordsPerMinute = 200;
  const minutes = Math.ceil(calculateWordCount(content) / wordsPerMinute);
  return `${minutes} min read`;
}

function compareBlogEntriesByPublishedDateDesc<
  T extends { publishedAt: string; slug: string }
>(a: T, b: T): number {
  const dateDifference =
    new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();

  if (dateDifference !== 0) {
    return dateDifference;
  }

  return a.slug.localeCompare(b.slug);
}

// The slug is a route param, and Next decodes %2F in it, so anything that is
// not a plain post slug never reaches the filesystem.
const BLOG_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

function resolveBlogPostPath(slug: string): string | null {
  if (!BLOG_SLUG_PATTERN.test(slug)) {
    return null;
  }

  const fullPath = path.join(postsDirectory, `${slug}.mdx`);
  return fs.existsSync(fullPath) ? fullPath : null;
}

// Required frontmatter fields for every blog post. A post missing any of these
// is logged and left out of the listings, the article route, the feed, and the
// sitemap (sitemap.js applies the same rule), and blog-seo-content.test.ts
// fails on it.
const REQUIRED_FRONTMATTER_FIELDS = [
  "title",
  "excerpt",
  "category",
  "publishedAt",
] as const;

function assertValidFrontmatter(
  fileLabel: string,
  data: Record<string, unknown>
): asserts data is Record<string, unknown> & BlogPostMetadata {
  for (const field of REQUIRED_FRONTMATTER_FIELDS) {
    const value = data[field];
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error(
        `Blog post ${fileLabel} is missing required field: ${field}`
      );
    }
  }
}

function readBlogPostSource(slug: string): {
  metadata: BlogPostMetadata;
  content: string;
} | null {
  const filePath = resolveBlogPostPath(slug);

  if (!filePath) {
    return null;
  }

  const fileContents = fs.readFileSync(filePath, "utf8");
  const { data, content } = matter(fileContents);

  assertValidFrontmatter(path.basename(filePath), data);

  return {
    metadata: data as BlogPostMetadata,
    content,
  };
}

function stripLeadingMarkdownH1(content: string): string {
  return content.replace(/^\s*#\s+.+(?:\r?\n)+/, "");
}

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const childrenNamed = (node: HastNode, ...names: string[]) =>
  (node.children ?? []).filter((child) => names.includes(child.tagName ?? ""));

const textOf = (node: HastNode): string =>
  node.value ?? (node.children ?? []).map(textOf).join("");

/**
 * Makes the first cell of each body row the row's header, so a screen reader
 * says which row a cell belongs to. Only when the first column names the rows,
 * meaning every cell in it has a letter and no two are the same.
 */
// ponytail: this reads the text, so a first column of distinct words that aren't names passes too.
// Markdown has no mark for a row header, and all five tables on 2026-12-24 have a first column of names.
function markRowHeaders(table: HastNode) {
  const cells = childrenNamed(table, "tbody")
    .flatMap((body) => childrenNamed(body, "tr"))
    .flatMap((row) => childrenNamed(row, "td", "th").slice(0, 1));
  const names = cells.map((cell) => textOf(cell).trim());
  if (new Set(names).size !== names.length || !names.every((name) => /\p{L}/u.test(name))) return;
  for (const cell of cells) {
    cell.tagName = "th";
    cell.properties = { ...cell.properties, scope: "row" };
  }
}

// A wide table scrolls sideways inside the column, so each one sits in a named
// region the keyboard can focus, since WebKit never tabs to a bare scroller.
// It runs after rehype-sanitize, which would strip the role and tabindex.
function wrapTablesInScrollRegions() {
  let count = 0;
  const walk = (node: HastNode) => {
    if (!node.children) return;
    node.children = node.children.map((child) => {
      if (child.type !== "element" || child.tagName !== "table") {
        walk(child);
        return child;
      }
      markRowHeaders(child);
      return {
        type: "element",
        tagName: "div",
        properties: { className: ["c97-article-table"], role: "region", tabIndex: 0, ariaLabel: `Table ${++count}` },
        children: [child],
      };
    });
  };
  // Numbered per article, so two tables in one post get different names.
  return (tree: HastNode) => {
    count = 0;
    walk(tree);
  };
}

async function renderBlogPostHtml(content: string): Promise<string> {
  const [
    { remark },
    { default: remarkGfm },
    { default: remarkRehype },
    { default: rehypeSanitize },
    { default: rehypeStringify },
  ] = await Promise.all([
    import("remark"),
    import("remark-gfm"),
    import("remark-rehype"),
    import("rehype-sanitize"),
    import("rehype-stringify"),
  ]);

  // Posts are author-controlled today, but rendering through rehype-sanitize means
  // the safety no longer rests on that assumption: unsafe HTML (raw <script>,
  // javascript: URLs, inline event handlers) is stripped before the result ever
  // reaches dangerouslySetInnerHTML, so introducing third-party or user-supplied
  // content later can't turn this path into stored XSS.
  const processedContent = await remark()
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSanitize)
    .use(wrapTablesInScrollRegions)
    .use(rehypeStringify)
    .process(content);

  return processedContent.toString();
}

function buildBlogPostPreview(
  slug: string,
  metadata: BlogPostMetadata,
  content: string
): BlogPostPreview {
  return {
    slug,
    title: metadata.title,
    excerpt: metadata.excerpt,
    publishedAt: metadata.publishedAt,
    postedAt: metadata.postedAt,
    updatedAt: metadata.updatedAt,
    category: metadata.category,
    tags: metadata.tags || [],
    readingTime: calculateReadingTime(content),
    wordCount: calculateWordCount(content),
    coverImage: getBlogCoverImageUrl(slug, metadata.coverImage),
    coverImageAlt: metadata.coverImageAlt,
    coverImageCredit: metadata.coverImageCredit,
    coverImageCreditUrl: metadata.coverImageCreditUrl,
    cluster: metadata.cluster,
    archiveBucket: metadata.archiveBucket,
    cta: metadata.cta,
  };
}

export function getBlogPostSlugs(): string[] {
  try {
    const files = fs.readdirSync(postsDirectory);
    return files
      .filter((file) => file.endsWith(".mdx"))
      .map((file) => file.replace(/\.mdx$/, ""));
  } catch (error) {
    console.warn("Blog directory not found or empty:", error);
    return [];
  }
}

export function getBlogPostPreviewBySlug(slug: string): BlogPostPreview | null {
  try {
    const source = readBlogPostSource(slug);

    if (!source) {
      return null;
    }

    return buildBlogPostPreview(slug, source.metadata, source.content);
  } catch (error) {
    console.error(`Error reading blog post preview ${slug}:`, error);
    return null;
  }
}

export async function getBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  try {
    const source = readBlogPostSource(slug);

    if (!source) {
      return null;
    }

    const { metadata, content } = source;

    return {
      ...buildBlogPostPreview(slug, metadata, content),
      content: await renderBlogPostHtml(stripLeadingMarkdownH1(content)),
      seo: metadata.seo,
    };
  } catch (error) {
    console.error(`Error reading blog post ${slug}:`, error);
    return null;
  }
}

/**
 * True once a post's publishedAt date has arrived (UTC). Future-dated posts —
 * e.g. a staggered countdown series — stay out of listings, the sitemap, and
 * RSS until a build runs on or after their date; the site rebuilds at least
 * daily, so each post surfaces on schedule. Direct slug access still works.
 */
export function isBlogPostPublished(
  post: Pick<BlogPostPreview, "publishedAt">,
  today: string = new Date().toISOString().slice(0, 10)
): boolean {
  return post.publishedAt.slice(0, 10) <= today;
}

export function getAllBlogPostPreviews(): BlogPostPreview[] {
  const slugs = getBlogPostSlugs();
  const previews: BlogPostPreview[] = [];

  for (const slug of slugs) {
    const preview = getBlogPostPreviewBySlug(slug);
    if (preview && isBlogPostPublished(preview)) {
      previews.push(preview);
    }
  }

  return previews.sort(compareBlogEntriesByPublishedDateDesc);
}

/** Published previews plus readable source text, without rendering article HTML. */
export function getBlogPostSearchEntries(): (BlogPostPreview & { searchText: string })[] {
  return getBlogPostSlugs().flatMap((slug) => {
    try {
      const source = readBlogPostSource(slug);
      if (!source) return [];
      const preview = buildBlogPostPreview(slug, source.metadata, source.content);
      if (!isBlogPostPublished(preview)) return [];
      const searchText = source.content
        .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]*>/g, " ")
        .replace(/[#*_`~|]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return [{ ...preview, searchText }];
    } catch (error) {
      console.error(`Error reading blog post ${slug}:`, error);
      return [];
    }
  }).sort(compareBlogEntriesByPublishedDateDesc);
}

/** Published previews plus the seo block, for the feed. Renders no article HTML. */
export function getBlogFeedEntries(): (BlogPostPreview & Pick<BlogPost, "seo">)[] {
  return getBlogPostSlugs().flatMap((slug) => {
    try {
      const source = readBlogPostSource(slug);
      if (!source) return [];
      const preview = buildBlogPostPreview(slug, source.metadata, source.content);
      if (!isBlogPostPublished(preview)) return [];
      return [{ ...preview, seo: source.metadata.seo }];
    } catch (error) {
      console.error(`Error reading blog post ${slug}:`, error);
      return [];
    }
  }).sort(compareBlogEntriesByPublishedDateDesc);
}

export function getHomepageProofOfWorkBlogPostPreviews(): BlogPostPreview[] {
  return HOMEPAGE_PROOF_OF_WORK_SLUGS.flatMap((slug) => {
    const preview = getBlogPostPreviewBySlug(slug);
    // A pinned post waits for its publish date like every other listing.
    return preview && isBlogPostPublished(preview) ? [preview] : [];
  });
}

/**
 * The newest updatedAt-or-publishedAt among posts, which is how sitemap.js
 * dates the writing index and each topic page.
 */
export function newestBlogPostDate(
  posts: Pick<BlogPostPreview, "publishedAt" | "updatedAt">[]
): string | undefined {
  return posts
    .map((post) => post.updatedAt || post.publishedAt)
    .sort()
    .at(-1);
}

export function getCuratedBlogPostPreviewsByCluster(): Record<
  BlogCluster,
  BlogPostPreview[]
> {
  const previews = getAllBlogPostPreviews();

  return BLOG_CLUSTER_ORDER.reduce((acc, cluster) => {
    acc[cluster] = previews.filter((post) => post.cluster === cluster);
    return acc;
  }, {} as Record<BlogCluster, BlogPostPreview[]>);
}

export function getArchiveBlogPostPreviews(): BlogPostPreview[] {
  return getAllBlogPostPreviews().filter((post) => !post.cluster);
}

export function getArchiveBlogPostPreviewsByBucket(): Record<
  BlogArchiveBucket,
  BlogPostPreview[]
> {
  const archivePosts = getArchiveBlogPostPreviews();

  return BLOG_ARCHIVE_BUCKET_ORDER.reduce((acc, bucket) => {
    acc[bucket] = archivePosts
      .filter((post) => post.archiveBucket === bucket)
      .sort(compareBlogEntriesByPublishedDateDesc);
    return acc;
  }, {} as Record<BlogArchiveBucket, BlogPostPreview[]>);
}

export function getBlogPostPreviewsByTopicSlug(
  topicSlug: string
): BlogPostPreview[] {
  const topic = getBlogTopicPage(topicSlug);
  if (!topic) {
    return [];
  }

  return getAllBlogPostPreviews().filter((post) =>
    topic.kind === "cluster"
      ? post.cluster === topic.label
      : post.archiveBucket === topic.label
  );
}

export async function getRelatedBlogPosts(
  slug: string,
  limit = 3
): Promise<BlogPostPreview[]> {
  // Scoring reads frontmatter only, so it works from previews. Loading full
  // posts rendered the whole archive to HTML once for every article page.
  const currentPost = getBlogPostPreviewBySlug(slug);
  if (!currentPost) return [];

  const otherPosts = getAllBlogPostPreviews().filter((post) => post.slug !== slug);

  const scoredPosts = otherPosts.map((post) => {
    let score = 0;

    if (post.category === currentPost.category) {
      score += 10;
    }

    if (post.cluster && currentPost.cluster && post.cluster === currentPost.cluster) {
      score += 12;
    }

    if (
      post.archiveBucket &&
      currentPost.archiveBucket &&
      post.archiveBucket === currentPost.archiveBucket
    ) {
      score += 8;
    }

    const sharedTags = post.tags.filter((tag) => currentPost.tags.includes(tag));
    score += sharedTags.length * 5;

    return { post, score };
  });

  const stronglyRelated = scoredPosts
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      return compareBlogEntriesByPublishedDateDesc(a.post, b.post);
    })
    .map((item) => item.post);

  if (stronglyRelated.length >= limit) {
    return stronglyRelated.slice(0, limit);
  }

  const fallbackPosts = otherPosts
    .filter((post) => !stronglyRelated.some((relatedPost) => relatedPost.slug === post.slug))
    .sort(compareBlogEntriesByPublishedDateDesc);

  return [...stronglyRelated, ...fallbackPosts].slice(0, limit);
}
