import { load, type Cheerio, type CheerioAPI } from "cheerio";
import type { NewsArticle } from "@/lib/news-pulse-utils";
import type { NewsFeedDefinition } from "./news-pulse-sources";

// cheerio does not re-export domhandler's node union, so read it off load().
type AnyNode = Exclude<Parameters<typeof load>[0], string | Buffer | unknown[]>;

const DESCRIPTION_LIMIT = 300;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const MARKUP_TAG = /<\/?[a-z][^>]*>/i;
/** Marks where a paragraph, list item, or line ended, until the blocks are joined. */
const BLOCK_END = "\u2029";

function textOf(markup: string): string {
  const marked = markup.replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, `${BLOCK_END}$&`);
  return load(`<root>${marked}</root>`).root().text();
}

/**
 * Joins the blocks with a full stop where one ends without punctuation of its
 * own, so list items and paragraphs don't run together into one sentence.
 */
function joinBlocks(text: string): string {
  const blocks = text.split(BLOCK_END).map(normalizeWhitespace).filter(Boolean);
  return blocks
    .map((block, index) => (index < blocks.length - 1 && !/[.!?:;…]["”’')\]]*$/.test(block) ? `${block}.` : block))
    .join(" ");
}

function decodeMarkup(value: string): string {
  if (!value) return "";
  const normalizedValue = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const text = textOf(normalizedValue);
  // Some feeds (the Guardian's) entity-escape their HTML, so one pass leaves
  // literal tags behind as text. Decode once more when that happens.
  return joinBlocks(MARKUP_TAG.test(text) ? textOf(text) : text);
}

function getDirectChild(parent: Cheerio<AnyNode>, selector: string): Cheerio<AnyNode> {
  return parent.children(selector).first();
}

function getDirectChildText(parent: Cheerio<AnyNode>, selector: string): string {
  const child = getDirectChild(parent, selector);
  return decodeMarkup(child.html() ?? child.text());
}

function getDirectChildAttr(parent: Cheerio<AnyNode>, selector: string, attr: string): string {
  return normalizeWhitespace(getDirectChild(parent, selector).attr(attr) ?? "");
}

function normalizeLink(value: string): string {
  const normalized = normalizeWhitespace(value);
  if (!normalized) return "";

  try {
    const url = new URL(normalized);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function normalizePubDate(value: string): string {
  const normalized = normalizeWhitespace(value);
  return normalized && !Number.isNaN(Date.parse(normalized)) ? normalized : "";
}

function normalizeCategory(value: string): string {
  return normalizeWhitespace(value) || "General";
}

function normalizeDescription(...values: string[]): string {
  const description = normalizeWhitespace(values.find((value) => normalizeWhitespace(value).length > 0) ?? "");
  if (description.length <= DESCRIPTION_LIMIT) return description;
  // Cut at the last word boundary that leaves room for the ellipsis, so a
  // summary never stops partway through a word.
  const space = description.lastIndexOf(" ", DESCRIPTION_LIMIT - 1);
  const kept = space > 0 ? description.slice(0, space) : description.slice(0, DESCRIPTION_LIMIT - 1);
  return `${kept.replace(/[\s.,;:!?-]+$/, "")}…`;
}

function buildArticle(
  feed: NewsFeedDefinition,
  article: Omit<NewsArticle, "source" | "sourceName" | "sourceColor">,
): NewsArticle {
  return {
    ...article,
    source: feed.id,
    sourceName: feed.name,
    sourceColor: feed.color,
  };
}

function parseRssItem($: CheerioAPI, itemNode: AnyNode, feed: NewsFeedDefinition) {
  const item = $(itemNode);
  const title = getDirectChildText(item, "title");
  const link = normalizeLink(
    getDirectChildAttr(item, "link", "href") ||
      getDirectChildText(item, "link") ||
      getDirectChildText(item, "guid"),
  );

  if (!title || !link) return null;

  return buildArticle(feed, {
    title,
    link,
    description: normalizeDescription(
      getDirectChildText(item, "description"),
      getDirectChildText(item, "content\\:encoded"),
    ),
    pubDate: normalizePubDate(getDirectChildText(item, "pubDate")),
    category: normalizeCategory(
      getDirectChildAttr(item, "category", "term") || getDirectChildText(item, "category"),
    ),
  });
}

function parseAtomEntry($: CheerioAPI, entryNode: AnyNode, feed: NewsFeedDefinition) {
  const entry = $(entryNode);
  const title = getDirectChildText(entry, "title");
  const link = normalizeLink(
    getDirectChildAttr(entry, "link[rel='alternate']", "href") ||
      getDirectChildAttr(entry, "link[href]", "href"),
  );

  if (!title || !link) return null;

  return buildArticle(feed, {
    title,
    link,
    description: normalizeDescription(
      getDirectChildText(entry, "summary"),
      getDirectChildText(entry, "content"),
    ),
    pubDate: normalizePubDate(
      getDirectChildText(entry, "published") || getDirectChildText(entry, "updated"),
    ),
    category: normalizeCategory(
      getDirectChildAttr(entry, "category", "term") ||
        getDirectChildAttr(entry, "category", "label") ||
        getDirectChildText(entry, "category"),
    ),
  });
}

function isDefined<T>(value: T | null): value is T {
  return value !== null;
}

export function parseNewsFeed(xml: string, feed: NewsFeedDefinition): NewsArticle[] {
  const $ = load(xml, { xmlMode: true });
  const entries = $("entry").toArray();

  if (entries.length > 0) {
    return entries.map((entry) => parseAtomEntry($, entry, feed)).filter(isDefined);
  }

  return $("item").toArray().map((item) => parseRssItem($, item, feed)).filter(isDefined);
}
