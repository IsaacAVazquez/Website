"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { Catalog97Shell } from "./Catalog97Shell";
import { Catalog97Slot } from "./Catalog97Primitives";
import type { BlogPostPreview } from "@/lib/blog";
import { BLOG_TOPIC_PAGES } from "@/lib/blog-config";
import { sep } from "@/lib/date-formatters";
import { readEnum } from "@/lib/searchParams";
import { useAddressFilters } from "@/hooks/useAddressFilters";

interface SectionSummary {
  id: string;
  label: string;
  count: number;
}

type WritingIndexPost = Pick<
  BlogPostPreview,
  | "slug"
  | "title"
  | "excerpt"
  | "publishedAt"
  | "category"
  | "tags"
  | "readingTime"
  | "coverImage"
  | "coverImageAlt"
  | "cluster"
  | "archiveBucket"
>;

export interface Catalog97WritingProps {
  posts: WritingIndexPost[];
  clusters: SectionSummary[];
  buckets: SectionSummary[];
}

const ALL = "all";
// The length filter is derived from reading time, with no frontmatter of its
// own, and its two totals use the same five-minute cut.
const SORT_MODES = ["newest", "shortest", "longest"] as const;
/** Notes run five minutes or under, and essays run longer. */
const LENGTH_FILTERS = ["any", "notes", "essays"] as const;
/** What the address leaves out. */
const DEFAULT_FILTERS = { q: "", category: ALL, sort: "newest", length: "any" };

/** The two flat fields the design alternates across the featured pair. */
const FEATURED_FIELDS = ["ink-vermilion", "ink-peach"] as const;
// Slot widths measured 2026-11-02: one column (about 88vw) up to 727px, two
// columns (about 42vw) to 1280px, then 508px. The columns and the page's full
// width are in rem, so the steps are too. ponytail: phones claim 55vw, not
// their real 85vw, so 2x to 3x screens fetch the 640w or 750w cover (39 to 55 KB)
// instead of 1080w to 1200w (120 to 158 KB), since the first cover is this page's
// LCP element. Raise 55vw toward 85vw if the covers read soft on 3x phones.
const FEATURED_SIZES =
  "(max-width: 480px) 55vw, (max-width: 45.45em) 88vw, (max-width: 80em) 42vw, 31.75rem";

/**
 * The cover to lay over a featured field, or nothing.
 *
 * `coverImage` holds one of two things. Most posts point at a real photograph
 * under `/images/`, which is what the design wants in this position. The rest
 * point at `/writing/<slug>/opengraph-image`, the generated editorial card that
 * exists for posts too abstract to photograph. That card is built for link
 * unfurls at a fixed 1200x630 with type baked into it, so dropping it into a
 * 3:2 field would crop the type and read as a screenshot of a share preview
 * rather than as photography. Those print their title on the flat field, so the
 * plate at the top of the page is never blank.
 */
function featuredCover(post: WritingIndexPost): string | undefined {
  return post.coverImage?.startsWith("/images/") ? post.coverImage : undefined;
}

function readingMinutes(readingTime: string): number {
  const match = readingTime.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

/** "15 Aug 2026", the dateline on featured pieces. */
function dayMonthYear(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return sep(
    date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }),
  );
}

/**
 * The writing index, in the Catalog 97 language.
 *
 * The design draws two featured pieces on paper over flat image fields, a
 * vermilion line between them and the archive, and then the archive itself on
 * the tallest blue band in the system. That shape is kept exactly.
 *
 * What the design does not draw is a filter, because its mockup holds eight
 * pieces and this index holds closer to two hundred. The curated cluster,
 * length, and archive-bucket filter is kept, rendered in the design's own
 * filter-row treatment so nothing foreign is introduced.
 */
export function Catalog97Writing({
  posts,
  clusters,
  buckets,
}: Catalog97WritingProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  /*
    The archive shows 30 rows and offers the rest behind one control.

    On 2026-08-03 this index was 195 rows unfiltered and rendered the route at
    42,598px, about 47 screens, with well over 90% of that height being the one
    list. The brief already treats the archive as unbounded and that is why it
    sits on Paper rather than Blue, but taking the field away from it does not
    make it shorter.

    Every row is in the HTML and the folded ones carry `hidden`, which takes
    their height away the same as leaving them out. Until #733 the folded rows
    were left out of the HTML, so on 2026-12-22 the page linked 32 of 266
    articles and 215 sat three clicks from home. A link in the HTML puts each
    one two clicks away. docs/seo-aeo-audit-2026-12-21.md, finding 1, has what
    that costs in page weight and what it has not been shown to change.
  */
  const archivePageSize = 30;
  const { params, change, type, settle, watcher } = useAddressFilters(DEFAULT_FILTERS);
  const query = params.get("q") ?? "";
  const sort = readEnum(params, "sort", SORT_MODES, "newest");
  const length = readEnum(params, "length", LENGTH_FILTERS, "any");
  const filtersRef = useRef<HTMLDivElement>(null);

  const totalNotes = useMemo(
    () => posts.filter((post) => readingMinutes(post.readingTime) <= 5).length,
    [posts],
  );
  const totalEssays = posts.length - totalNotes;

  const tabs = useMemo(
    () => [
      { id: ALL, label: "All", count: posts.length },
      ...clusters.map((c) => ({ id: c.id, label: c.label, count: c.count })),
      ...buckets.map((b) => ({ id: b.id, label: b.label, count: b.count })),
    ],
    [posts.length, clusters, buckets],
  );
  const active = readEnum(params, "category", tabs.map((tab) => tab.id), ALL);

  const filtered = useMemo(() => {
    let matches: WritingIndexPost[];
    if (active === ALL) {
      matches = posts;
    } else {
      matches = posts.filter(
        (post) => post.cluster === active || post.archiveBucket === active,
      );
    }
    // Length is its own control, so it narrows whichever topic is showing.
    if (length !== "any") {
      matches = matches.filter(
        (post) => (readingMinutes(post.readingTime) <= 5) === (length === "notes"),
      );
    }

    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      matches = matches.filter((post) => {
        const searchable = [
          post.title,
          post.excerpt,
          post.category,
          post.cluster ?? "",
          post.archiveBucket ?? "",
          ...post.tags,
        ]
          .join(" ")
          .toLowerCase();
        return tokens.every((token) => searchable.includes(token));
      });
    }

    return [...matches].sort((left, right) => {
      if (sort === "shortest") {
        return (
          readingMinutes(left.readingTime) - readingMinutes(right.readingTime)
        );
      }
      if (sort === "longest") {
        return (
          readingMinutes(right.readingTime) - readingMinutes(left.readingTime)
        );
      }
      return right.publishedAt.localeCompare(left.publishedAt);
    });
  }, [posts, active, query, sort, length]);

  // The featured pair only exists on the default view, where it is the two
  // newest pieces from the product clusters. The top two of whatever list was
  // showing featured sports posts by date, the two shortest posts under
  // "Shortest first", and pointed at empty space after a search.
  const isDefaultView =
    active === ALL && query.trim() === "" && sort === "newest" && length === "any";

  // The featured band sits above the filters and leaves when a filter goes
  // on. An engine without scroll anchoring would then slide the controls out
  // from under the reader, so the controls are brought back into view. Only
  // for a change made here, since Back and a reload have their own place.
  const wasDefaultView = useRef(isDefaultView);
  const changedHere = useRef(false);
  useEffect(() => {
    const flipped = wasDefaultView.current !== isDefaultView;
    if (flipped && changedHere.current) {
      // A frame later, since Safari's engine ends a key press by scrolling back
      // to where the caret was.
      requestAnimationFrame(() =>
        filtersRef.current?.scrollIntoView?.({ block: "nearest" }),
      );
    }
    wasDefaultView.current = isDefaultView;
    changedHere.current = false;
  });
  const filter = (patch: Partial<typeof DEFAULT_FILTERS>) => {
    // Pressing the filter already on changes nothing and renders nothing, so it leaves no mark.
    const before = window.location.search;
    change(patch);
    changedHere.current = window.location.search !== before;
  };
  // The server's box takes typing before React is ready, and a difference from
  // what the server sent is that text. It runs after the effect above, which
  // clears the mark.
  useEffect(() => {
    const box = searchInputRef.current;
    if (!box || box.value === box.defaultValue) return;
    // After a reload the browser puts the address's own text back in the box.
    if (box.value === new URLSearchParams(window.location.search).get("q")) return;
    changedHere.current = true;
    type(box.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Read the box once, on mount
  }, []);
  const featured = isDefaultView
    ? filtered.filter((post) => post.cluster).slice(0, 2)
    : [];
  const archive = filtered.filter((post) => !featured.includes(post));
  const archiveLimit =
    params.get("archive") === "all" ? archive.length : archivePageSize;
  const remainingArchive = Math.max(archive.length - archiveLimit, 0);

  return (
    <Catalog97Shell>
      {/* Hero, the proofed sheet. */}
      <section
        className="c97-band c97-sheet"
        data-c97-surface="paper"
        style={{ paddingBottom: "var(--c97-sp-4)" }}
      >
        <div className="c97-shell">
          {/*
            The 56px step, like /portfolio and /dashboards since 2026-10-19. At
            the 107px poster step this ran four lines and pushed the two
            featured pieces to the second screen on a Read page.
          */}
          <h1 className="c97-poster-sm">
            I write about product management, AI, and a lot of sports.
          </h1>
          <p className="c97-prose" style={{ marginTop: "var(--c97-sp-2)" }}>
            A lot of the product writing comes out of work I&rsquo;ve done at
            Civitech, Juno, and Haas or out of building the tools on this site,
            and the sports writing covers Formula 1, soccer, and fantasy
            football.
          </p>
        </div>
      </section>

      {/*
        Featured pair. This is the route's Blue moment rather than the archive
        below it: the featured set is bounded at two, so Blue stays a fixed
        share of the page, where an archive of ~200 posts on Blue turned the
        whole route into one blue field.
      */}
      {featured.length > 0 ? (
        <section
          aria-label="Featured writing"
          className="c97-band c97-band-tall c97-sheet"
          data-c97-surface="ink-blue"
          data-seam="torn"
        >
          <div
            className="c97-shell"
            style={{
              display: "grid",
              // min() so the 18.75rem floor cannot exceed a narrower shell. At a
              // 320px viewport the shell is 249px and the bare floor pushed
              // this band to 328px, which was real horizontal scroll.
              gridTemplateColumns:
                "repeat(auto-fit,minmax(min(100%, 18.75rem),1fr))",
              gap: "var(--c97-sp-5)",
            }}
          >
            {featured.map((post, index) => {
              const cover = featuredCover(post);
              /*
              --c97-fs-h2 rather than h3. The featured pair and the archive
              rows were both drawing at --c97-fs-h3, so the two tiers of
              this route were typographically identical and the whole
              distinction rested on the image slot and the "Featured"
              kicker. The band comment above says these two are the ones to
              hand someone first, and now the type says so too. It also puts
              every h2 on the route at one size, which is the same thing
              /portfolio settled on.
            */
              const title = (
                <h2
                  className="c97-serif c97-h2"
                  style={{
                    position: "relative",
                    marginTop: cover ? "var(--c97-sp-1)" : 0,
                    color: cover ? "var(--c97-ink-2)" : "var(--c97-ink)",
                    fontSize: cover ? undefined : "var(--c97-fs-h1)",
                    maxWidth: cover ? "var(--c97-measure-tight)" : undefined,
                  }}
                >
                  <Link
                    href={`/writing/${post.slug}`}
                    className="c97-link-heading"
                  >
                    {post.title}
                  </Link>
                </h2>
              );
              return (
              <article key={post.slug}>
                <Catalog97Slot
                  surface={FEATURED_FIELDS[index % FEATURED_FIELDS.length]}
                  ratio="3 / 2"
                  src={cover}
                  alt={post.coverImageAlt ?? post.title}
                  sizes={FEATURED_SIZES}
                  priority={index === 0}
                  offset
                >
                  {title}
                </Catalog97Slot>
                <p
                  className="c97-kicker"
                  style={{ marginTop: "var(--c97-sp-2)" }}
                >
                  Featured · {dayMonthYear(post.publishedAt)}
                </p>
                {cover ? title : null}
                <p
                  className="c97-prose"
                  style={{
                    marginTop: "var(--c97-sp-1)",
                    maxWidth: "var(--c97-measure-body)",
                  }}
                >
                  {post.excerpt}
                </p>
                <p
                  className="c97-meta"
                  style={{ marginTop: "var(--c97-sp-2)" }}
                >
                  <span className="c97-tabular">{post.readingTime}</span>
                  <span>{post.category}</span>
                </p>
              </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Vermilion line, set in poster type. */}
      <section
        className="c97-band c97-sheet"
        data-c97-surface="ink-vermilion"
        data-seam="torn"
      >
        <div className="c97-shell">
          <p className="c97-poster-sm" style={{ maxWidth: "26ch" }}>
            {featured.length > 0
              ? "The two above are my newest pieces on product work, and the rest are below, newest at the top."
              : archive.length > 0
                ? "Everything that matches is below."
                : "Nothing here matches that yet, so try another filter or clear the search."}
          </p>
        </div>
      </section>

      {/*
        Archive. Paper rather than Blue, because it is the one band on the site
        holding an unbounded list, and at ~200 rows it is over 90% of the route's
        height, so whatever field it takes becomes the route.
      */}
      <section
        aria-labelledby="writing-archive"
        className="c97-band c97-sheet"
        data-c97-surface="paper"
        data-seam="torn"
      >
        <div className="c97-shell">
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: "var(--c97-sp-2)",
              flexWrap: "wrap",
            }}
          >
            {/*
              `c97-kicker` put this h2 at 11px directly above 26px h3 children.
              --c97-fs-h3 is not available as the fix, because the archive rows
              are already at that step and the header would land exactly on its
              own children. --c97-fs-h2 clears them at both ends of the clamp.
            */}
            <h2 id="writing-archive" className="c97-poster-sm">Archive</h2>
            <p className="c97-kicker c97-tabular">
              {archive.length} {archive.length === 1 ? "piece" : "pieces"}
            </p>
          </div>
          {/*
            The filters sit with the list they filter. They were their own band
            above the featured pair until the 2026-10-05 audit, which measured
            three stacked controls holding the first featured title at y1216 on
            a phone.
          */}
          <div
            ref={filtersRef}
            style={{
              display: "grid",
              gap: "var(--c97-sp-3)",
              marginTop: "var(--c97-sp-4)",
              scrollMarginTop: "var(--c97-sp-7)",
            }}
          >
            <noscript>
              <p className="c97-prose">
                The search, the filters, and the rest of the archive need JavaScript turned on to work.
              </p>
            </noscript>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(min(100%,12.5rem),1fr))",
                gap: "var(--c97-sp-2)",
                alignItems: "end",
              }}
            >
              <label style={{ display: "grid", gap: "var(--c97-sp-1)" }}>
                <span className="c97-kicker">Search writing</span>
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(event) => {
                    changedHere.current = true;
                    type(event.target.value);
                  }}
                  onBlur={settle}
                  placeholder="Search writing"
                  className="c97-field"
                />
              </label>
              <label style={{ display: "grid", gap: "var(--c97-sp-1)" }}>
                <span className="c97-kicker">Sort writing</span>
                <select
                  value={sort}
                  onChange={(event) => filter({ sort: event.target.value })}
                  className="c97-field"
                >
                  <option value="newest">Newest first</option>
                  <option value="shortest">Shortest first</option>
                  <option value="longest">Longest first</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: "var(--c97-sp-1)" }}>
                <span className="c97-kicker">Length</span>
                <select
                  value={length}
                  onChange={(event) => filter({ length: event.target.value })}
                  className="c97-field"
                >
                  <option value="any">Any length</option>
                  <option value="notes">Notes, five minutes or under ({totalNotes})</option>
                  <option value="essays">Essays, over five minutes ({totalEssays})</option>
                </select>
              </label>
            </div>
            <label className="c97-category-picker">
              <span className="c97-kicker">Writing category</span>
              <select
                name="category"
                value={active}
                onChange={(event) => filter({ category: event.target.value })}
                className="c97-field"
              >
                {tabs.map((tab) => (
                  <option key={tab.id} value={tab.id}>
                    {tab.label} ({tab.count})
                  </option>
                ))}
              </select>
            </label>
            <div
              className="c97-category-links"
              role="group"
              aria-label="Filter articles"
            >
              {tabs.map((tab) => {
                const selected = tab.id === active;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => filter({ category: tab.id })}
                    className="c97-microlink"
                    style={{
                      background: "none",
                      border: 0,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "baseline",
                      gap: "var(--c97-sp-0)",
                      // Unselected buttons take the microlink's label colour
                      // and its hover.
                      color: selected ? "var(--c97-ink)" : undefined,
                      // Pressed is never colour alone; this is .c97-segmented's underline.
                      // The longhand, since React rewrites only the property that
                      // changed and the shorthand resets thickness and colour.
                      textDecorationLine: selected ? "underline" : "none",
                      textDecorationThickness: "2px",
                      textUnderlineOffset: "6px",
                      textDecorationColor: "var(--c97-accent)",
                    }}
                  >
                    <span>{tab.label}</span>
                    <span className="c97-tabular">{tab.count}</span>
                  </button>
                );
              })}
            </div>
            {/* Read out when a search or filter changes the list. */}
            <p className="sr-only" role="status">
              {filtered.length} of {posts.length} pieces match
            </p>
            {watcher}
          </div>

          {archive.length > 0 ? (
            <div
              className="c97-print-stack"
              style={{
                display: "grid",
                gap: "var(--c97-sp-4)",
                marginTop: "var(--c97-sp-4)",
              }}
            >
              {archive.map((post, index) => (
                <article
                  key={post.slug}
                  className="c97-row c97-row-stack-sm"
                  data-archive-row={index}
                  hidden={index >= archiveLimit}
                >
                  <div>
                    <h3 className="c97-serif c97-h3">
                      <Link
                        href={`/writing/${post.slug}`}
                        className="c97-link-heading"
                      >
                        {post.title}
                      </Link>
                    </h3>
                    <p
                      className="c97-prose"
                      style={{
                        marginTop: "var(--c97-sp-1)",
                        color: "var(--c97-ink-2)",
                      }}
                    >
                      {post.excerpt}
                    </p>
                  </div>
                  <p className="c97-meta">
                    <span className="c97-tabular">{post.readingTime}</span>
                    <span>{post.category}</span>
                  </p>
                </article>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div
              style={{
                display: "grid",
                justifyItems: "start",
                gap: "var(--c97-sp-2)",
                marginTop: "var(--c97-sp-4)",
              }}
            >
              <p
                className="c97-prose"
                style={{
                  color: "var(--c97-ink-2)",
                  maxWidth: "var(--c97-measure-body)",
                }}
              >
                No writing matches that search.
              </p>
              <button
                type="button"
                className="c97-btn-ghost"
                onClick={() => {
                  filter({ q: "", category: ALL, length: "any" });
                  searchInputRef.current?.focus();
                }}
              >
                Clear search
              </button>
            </div>
          ) : (
            <p
              className="c97-prose"
              style={{
                marginTop: "var(--c97-sp-4)",
                color: "var(--c97-ink-2)",
                maxWidth: "var(--c97-measure-body)",
              }}
            >
              Everything under this filter is already above.
            </p>
          )}

          {/*
            Drawn as the same `c97-microlink` button the filter row above uses,
            so the one control that reveals rows matches the controls that
            reduce them. The count opposite the "Archive" heading keeps
            reporting the real total, so the number here is what is still
            folded away rather than a second, different total.
          */}
          {remainingArchive > 0 ? (
            <button
              type="button"
              className="c97-microlink"
              onClick={() => {
                // The button unmounts, so hand focus to the first row it
                // revealed rather than letting it fall back to the page.
                change({ archive: "all" });
                window.setTimeout(() => {
                  document
                    .querySelector<HTMLElement>(
                      `[data-archive-row="${archivePageSize}"] a`,
                    )
                    ?.focus();
                }, 0);
              }}
              style={{
                background: "none",
                border: 0,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "baseline",
                gap: "var(--c97-sp-1)",
                marginTop: "var(--c97-sp-5)",
              }}
            >
              <span>Show the rest of the archive</span>
              <span className="c97-tabular">{remainingArchive}</span>
            </button>
          ) : null}
        </div>
      </section>

      <section
        aria-label="Browse by topic"
        className="c97-band c97-sheet"
        data-c97-surface="bone"
        data-seam="deckle"
      >
        <div className="c97-shell">
          <p className="c97-kicker">Browse by topic</p>
          <h2
            className="c97-poster-sm"
            style={{ marginTop: "var(--c97-sp-2)" }}
          >
            Follow one thread through the archive.
          </h2>
          <div
            style={{
              display: "grid",
              // An 11.25rem floor fits four across from about 990px, so the seven
              // topics print 4+3 instead of 3+3 and one on its own.
              gridTemplateColumns:
                "repeat(auto-fit,minmax(min(100%,11.25rem),1fr))",
              columnGap: "var(--c97-sp-5)",
              // Each topic link is a 50px hit box, so a --c97-sp-2 gap let every
              // row overlap the next by 15 to 20px. sp-5 keeps the boxes apart,
              // as it does in the filter row above.
              rowGap: "var(--c97-sp-5)",
              marginTop: "var(--c97-sp-4)",
            }}
          >
            {BLOG_TOPIC_PAGES.map((topic) => (
              <Link
                key={topic.slug}
                href={`/writing/topics/${topic.slug}`}
                className="c97-row c97-microlink"
              >
                <span>{topic.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      {/* Peach, the vermilion tint, so the page keeps to its two inks. */}
      <section
        className="c97-band c97-band-tall c97-sheet"
        data-c97-surface="ink-peach"
        data-seam="torn"
      >
        <div
          className="c97-shell"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--c97-sp-3)",
            alignItems: "end",
            justifyContent: "space-between",
          }}
        >
          <p className="c97-poster-sm" style={{ maxWidth: "22ch" }}>
            If one of these got you thinking, I would like to hear about it.
          </p>
          <Link className="c97-btn c97-offset" href="/contact">
            Get in touch
          </Link>
        </div>
      </section>
    </Catalog97Shell>
  );
}
