#!/usr/bin/env tsx
/**
 * Gives each blog post a real, license-safe cover photo in place of the
 * auto-generated `/writing/<slug>/opengraph-image` editorial card.
 *
 *   npm run update:article-images                 # every wikimedia entry missing a photo
 *   npm run update:article-images -- --only=slug  # a single post (used by the writing workflow)
 *   npm run update:article-images -- --force      # re-fetch even posts that already have a photo
 *   npm run update:article-images -- --dry-run    # report the plan; no network, no writes
 *
 * The plan lives in `scripts/data/articleCoverImages.ts`. For each `wikimedia`
 * entry this asks Wikimedia Commons for the one file the plan names, checks
 * that its SHA-1 is still the planned one, saves a scaled copy under
 * `public/images/writing/covers/`, and writes the four cover-image frontmatter
 * fields. It never searches, since anyone can upload a file that matches a
 * search and the workflow pushes to main without a review. Credit and license are
 * read from the Commons API at fetch time, so attribution always matches the
 * file that actually lands. `editorial-card` and `manual` entries are left
 * alone.
 *
 * Fail-soft: a failed lookup, check, or download for one post is logged and skipped;
 * the post keeps whatever cover it already had. No source is hammered — a
 * malformed 4xx fails that post immediately rather than retrying. The run
 * still exits 1 when any planned cover failed, and the last line it prints
 * carries the failed count, so a workflow can commit what landed and then fail.
 */

import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { load } from "cheerio";

import {
  ARTICLE_COVER_IMAGES,
  type ArticleCoverImageSpec,
} from "./data/articleCoverImages";

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const COVERS_DIR_SEGMENTS = ["public", "images", "writing", "covers"] as const;
const PUBLIC_COVERS_PREFIX = "/images/writing/covers";
const BLOG_DIR_SEGMENTS = ["content", "blog"] as const;
const REQUEST_TIMEOUT_MS = 15_000;
const THUMB_WIDTH = 1600;
const MIN_IMAGE_WIDTH = 800;
// A polite, identifying UA is required by the Wikimedia API etiquette policy.
const USER_AGENT =
  "isaacvazquez.com article-cover-image builder (https://isaacvazquez.com)";

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

type WikimediaSpec = Extract<ArticleCoverImageSpec, { strategy: "wikimedia" }>;

type Logger = Pick<Console, "log" | "warn" | "error">;

export interface BuildArticleCoverImagesOptions {
  projectRoot?: string;
  fetchImpl?: typeof fetch;
  logger?: Logger;
  /** Restrict to these slugs (the `--only` flag). */
  only?: string[];
  /** Re-fetch even posts that already have a saved cover. */
  force?: boolean;
  /** Report the plan without any network calls or file writes. */
  dryRun?: boolean;
}

export interface BuildArticleCoverImagesResult {
  updated: string[];
  skipped: string[];
  keptCard: string[];
  manual: string[];
  failed: Array<{ slug: string; error: string }>;
}

interface CommonsImageInfo {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  mime?: string;
  sha1?: string;
  width?: number;
  height?: number;
  extmetadata?: Record<string, { value?: string } | undefined>;
}

interface CommonsPage {
  imageinfo?: CommonsImageInfo[];
}

interface SelectedImage {
  downloadUrl: string;
  isOriginal: boolean;
  extension: string;
  credit: string;
  creditUrl: string;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Any of covers/<slug>.{jpg,png,webp} already on disk. */
async function existingCoverPath(
  projectRoot: string,
  slug: string
): Promise<string | null> {
  for (const extension of Object.values(ALLOWED_MIME)) {
    const candidate = path.join(
      projectRoot,
      ...COVERS_DIR_SEGMENTS,
      `${slug}${extension}`
    );
    if (await fileExists(candidate)) {
      return candidate;
    }
  }
  return null;
}

function stripHtml(value: string): string {
  return load(value).text().replace(/\s+/g, " ").trim();
}

function extMetaValue(
  info: CommonsImageInfo,
  key: string
): string | undefined {
  const raw = info.extmetadata?.[key]?.value;
  return typeof raw === "string" ? raw : undefined;
}

/**
 * Only accept licenses that clearly permit reuse with attribution: Creative
 * Commons (CC0/BY/BY-SA), public domain, or an explicit PD mark. Anything we
 * cannot positively identify as free is rejected rather than guessed at.
 */
function isFreeLicense(info: CommonsImageInfo): boolean {
  const license = (extMetaValue(info, "License") ?? "").toLowerCase();
  const shortName = (extMetaValue(info, "LicenseShortName") ?? "").toLowerCase();
  const haystack = `${license} ${shortName}`;
  if (/non-?free|fair use|copyright|all rights reserved/.test(haystack)) {
    return false;
  }
  return (
    license.startsWith("cc0") ||
    license.startsWith("cc-") ||
    license.startsWith("pd") ||
    /public domain/.test(haystack) ||
    /\bcc0\b/.test(haystack) ||
    /\bcc by\b/.test(shortName)
  );
}

function buildCredit(info: CommonsImageInfo): string {
  // A museum object lists its maker as the artist, so the credit goes to the
  // attribution line where Commons gives one.
  const artist = extMetaValue(info, "Attribution") ?? extMetaValue(info, "Artist");
  const licenseShort = extMetaValue(info, "LicenseShortName");
  const artistPlain = artist ? stripHtml(artist).slice(0, 120) : "";
  const licensePlain = licenseShort ? stripHtml(licenseShort) : "Public domain";
  const parts = [artistPlain, licensePlain].filter(Boolean);
  return `${parts.join(", ")} via Wikimedia Commons`;
}

async function fetchJson(
  fetchImpl: typeof fetch,
  url: string
): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Commons API responded ${response.status}`);
  }
  return response.json();
}

/** Look up the pinned file on Commons, and fail unless it is still that exact file. */
async function resolvePinnedImage(
  fetchImpl: typeof fetch,
  entry: WikimediaSpec
): Promise<SelectedImage> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    titles: entry.title,
    prop: "imageinfo",
    iiprop: "url|extmetadata|mime|size|sha1",
    iiurlwidth: String(THUMB_WIDTH),
  });
  const payload = (await fetchJson(
    fetchImpl,
    `${COMMONS_API}?${params.toString()}`
  )) as { query?: { pages?: Record<string, CommonsPage> } };

  const info = Object.values(payload.query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!info?.url || !info.thumburl) {
    throw new Error(`Commons has no "${entry.title}"`);
  }
  if (info.sha1 !== entry.sha1) {
    throw new Error(
      `"${entry.title}" is no longer the pinned file. The plan has SHA-1 ${entry.sha1} and Commons has ${info.sha1}`
    );
  }
  const extension = ALLOWED_MIME[info.mime ?? ""];
  if (!extension) {
    throw new Error(`"${entry.title}" is ${info.mime}, not a JPEG, PNG, or WebP`);
  }
  if ((info.width ?? 0) < MIN_IMAGE_WIDTH) {
    throw new Error(`"${entry.title}" is under ${MIN_IMAGE_WIDTH} pixels wide`);
  }
  if (!isFreeLicense(info)) {
    throw new Error(`"${entry.title}" has no license this can identify as free`);
  }

  return {
    downloadUrl: info.thumburl,
    // Commons links the original here when it is too small to scale down. The
    // two links then differ only in their tracking query.
    isOriginal: new URL(info.thumburl).pathname === new URL(info.url).pathname,
    extension,
    credit: buildCredit(info),
    creditUrl: info.descriptionurl ?? "",
  };
}

async function downloadImage(
  fetchImpl: typeof fetch,
  url: string
): Promise<Buffer> {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "image/*" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Image download responded ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Insert or replace the four cover-image frontmatter fields, preserving the
 * rest of the block and its formatting. Idempotent: running twice is a no-op.
 * New fields are placed just after `author:` (mirroring the curated World Cup
 * posts), otherwise before `seo:`, otherwise at the end of the block.
 */
export function applyCoverFrontmatter(
  source: string,
  fields: {
    coverImage: string;
    coverImageAlt: string;
    coverImageCredit: string;
    coverImageCreditUrl: string;
  }
): string {
  const match = source.match(/^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n?)/);
  if (!match) {
    throw new Error("Article is missing a frontmatter block");
  }
  const [, open, block, close] = match;
  const body = source.slice(match[0].length);
  const lines = block.split(/\r?\n/);

  const topLevelKey = (line: string): string | null => {
    const keyMatch = line.match(/^([A-Za-z0-9_]+):/);
    return keyMatch ? keyMatch[1] : null;
  };

  const pending: string[] = [];
  for (const [key, value] of Object.entries(fields)) {
    const yamlLine = `${key}: ${JSON.stringify(value)}`;
    const existing = lines.findIndex((line) => topLevelKey(line) === key);
    if (existing >= 0) {
      lines[existing] = yamlLine;
    } else {
      pending.push(yamlLine);
    }
  }

  if (pending.length > 0) {
    const authorAt = lines.findIndex((line) => topLevelKey(line) === "author");
    let insertAt: number;
    if (authorAt >= 0) {
      insertAt = authorAt + 1;
    } else {
      const seoAt = lines.findIndex((line) => topLevelKey(line) === "seo");
      insertAt = seoAt >= 0 ? seoAt : lines.length;
    }
    lines.splice(insertAt, 0, ...pending);
  }

  return `${open}${lines.join("\n")}${close}${body}`;
}

async function resolveArticlePath(
  projectRoot: string,
  slug: string
): Promise<string | null> {
  const candidate = path.join(projectRoot, ...BLOG_DIR_SEGMENTS, `${slug}.mdx`);
  return (await fileExists(candidate)) ? candidate : null;
}

async function processWikimediaEntry(
  entry: WikimediaSpec,
  options: Required<Pick<BuildArticleCoverImagesOptions, "force" | "dryRun">> & {
    projectRoot: string;
    fetchImpl: typeof fetch;
    logger: Logger;
  }
): Promise<"updated" | "skipped"> {
  const { projectRoot, fetchImpl, logger, force, dryRun } = options;

  const articlePath = await resolveArticlePath(projectRoot, entry.slug);
  if (!articlePath) {
    throw new Error(`No article file for slug "${entry.slug}"`);
  }

  const alreadyDownloaded = await existingCoverPath(projectRoot, entry.slug);
  if (alreadyDownloaded && !force) {
    logger.log(`• ${entry.slug}: cover already present, skipping (use --force)`);
    return "skipped";
  }

  if (dryRun) {
    logger.log(`• ${entry.slug}: would fetch "${entry.title}"`);
    return "skipped";
  }

  const selection = await resolvePinnedImage(fetchImpl, entry);
  const buffer = await downloadImage(fetchImpl, selection.downloadUrl);
  // A scaled copy has a hash of its own, which the API does not give, so the
  // bytes can only be checked when they are the original.
  if (
    selection.isOriginal &&
    createHash("sha1").update(buffer).digest("hex") !== entry.sha1
  ) {
    throw new Error(`The bytes downloaded for "${entry.title}" do not match its SHA-1`);
  }

  const coversDir = path.join(projectRoot, ...COVERS_DIR_SEGMENTS);
  await fs.mkdir(coversDir, { recursive: true });

  // Store under a single canonical extension per slug; clear stale variants so
  // a jpg->png change never leaves two covers for one post.
  for (const extension of Object.values(ALLOWED_MIME)) {
    if (extension !== selection.extension) {
      await fs
        .rm(path.join(coversDir, `${entry.slug}${extension}`), { force: true })
        .catch(() => undefined);
    }
  }

  const fileName = `${entry.slug}${selection.extension}`;
  await fs.writeFile(path.join(coversDir, fileName), buffer);

  const source = await fs.readFile(articlePath, "utf8");
  const updated = applyCoverFrontmatter(source, {
    coverImage: `${PUBLIC_COVERS_PREFIX}/${fileName}`,
    // A Commons description can miss the subject or leave out the year, so
    // the alt text is the one written for the plan.
    coverImageAlt: entry.alt,
    coverImageCredit: selection.credit,
    coverImageCreditUrl: selection.creditUrl,
  });
  if (updated !== source) {
    await fs.writeFile(articlePath, updated, "utf8");
  }

  logger.log(`✓ ${entry.slug}: ${selection.credit}`);
  return "updated";
}

/** Warn if the manifest and the blog directory have drifted out of sync. */
async function reportCoverage(
  projectRoot: string,
  logger: Logger
): Promise<void> {
  const blogDir = path.join(projectRoot, ...BLOG_DIR_SEGMENTS);
  let files: string[];
  try {
    files = await fs.readdir(blogDir);
  } catch {
    return;
  }
  const slugs = new Set(
    files
      .filter((file) => file.endsWith(".mdx"))
      .map((file) => file.replace(/\.mdx$/, ""))
  );
  const planned = new Set(ARTICLE_COVER_IMAGES.map((entry) => entry.slug));

  const missing = [...slugs].filter((slug) => !planned.has(slug)).sort();
  const stale = [...planned].filter((slug) => !slugs.has(slug)).sort();
  if (missing.length > 0) {
    logger.warn(
      `⚠ ${missing.length} article(s) have no cover plan (add to articleCoverImages.ts): ${missing.join(", ")}`
    );
  }
  if (stale.length > 0) {
    logger.warn(
      `⚠ ${stale.length} cover plan entr(ies) reference missing articles: ${stale.join(", ")}`
    );
  }
}

export async function buildArticleCoverImages(
  options: BuildArticleCoverImagesOptions = {}
): Promise<BuildArticleCoverImagesResult> {
  const projectRoot = options.projectRoot ?? process.cwd();
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger = options.logger ?? console;
  const force = options.force ?? false;
  const dryRun = options.dryRun ?? false;
  const only = options.only && options.only.length > 0 ? new Set(options.only) : null;

  const result: BuildArticleCoverImagesResult = {
    updated: [],
    skipped: [],
    keptCard: [],
    manual: [],
    failed: [],
  };

  await reportCoverage(projectRoot, logger);

  const entries = only
    ? ARTICLE_COVER_IMAGES.filter((entry) => only.has(entry.slug))
    : ARTICLE_COVER_IMAGES;

  if (only) {
    const unknown = [...only].filter(
      (slug) => !ARTICLE_COVER_IMAGES.some((entry) => entry.slug === slug)
    );
    for (const slug of unknown) {
      logger.warn(`⚠ ${slug}: not in the cover plan, ignoring`);
    }
  }

  for (const entry of entries) {
    if (entry.strategy === "manual") {
      result.manual.push(entry.slug);
      continue;
    }
    if (entry.strategy === "editorial-card") {
      result.keptCard.push(entry.slug);
      continue;
    }
    try {
      const outcome = await processWikimediaEntry(entry, {
        projectRoot,
        fetchImpl,
        logger,
        force,
        dryRun,
      });
      result[outcome].push(entry.slug);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`✗ ${entry.slug}: ${message}`);
      result.failed.push({ slug: entry.slug, error: message });
    }
  }

  logger.log(
    `Article covers: ${result.updated.length} updated, ${result.skipped.length} skipped, ` +
      `${result.keptCard.length} editorial cards, ${result.manual.length} manual, ${result.failed.length} failed.`
  );

  return result;
}

function parseCliOptions(argv: string[]): BuildArticleCoverImagesOptions {
  const options: BuildArticleCoverImagesOptions = {};
  for (const arg of argv) {
    if (arg === "--force") {
      options.force = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg.startsWith("--only=")) {
      options.only = arg
        .slice("--only=".length)
        .split(",")
        .map((slug) => slug.trim())
        .filter(Boolean);
    }
  }
  return options;
}

async function main(): Promise<void> {
  const result = await buildArticleCoverImages(parseCliOptions(process.argv.slice(2)));
  if (result.failed.length > 0) {
    // Fail-soft overall, but signal partial failure for CI visibility.
    process.exitCode = 1;
  }
}

const isMainModule =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main().catch((error) => {
    console.error("Failed to build article cover images:", error);
    process.exitCode = 1;
  });
}
