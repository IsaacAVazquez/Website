"use client";

import { useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { Catalog97Shell } from "./Catalog97Shell";
import { readEnum } from "@/lib/searchParams";
import { useAddressFilters } from "@/hooks/useAddressFilters";
import type {
  LiveToolGroup,
  ToolCategoryId,
} from "@/constants/toolCategories";

const ALL = "all";
/** What the address leaves out. */
const DEFAULT_FILTERS = { q: "", category: ALL };

export interface Catalog97DashboardsProps {
  groups: LiveToolGroup[];
  /**
   * One-line summary per tool slug, so a tile can carry the design's blurb
   * rather than only a title. Missing slugs simply render without one.
   */
  summaries: Record<string, string>;
  /** Tabular readout per tool href, read from its snapshot. */
  cardLines: Record<string, string>;
  /** Newest snapshot time across the sources, already formatted in PT. */
  latestPull: string | null;
  /** Source name and formatted PT time, newest first. */
  pullLog: { label: string; time: string }[];
  /** The stale-price note, built from the investments price health. */
  staleNote: string | null;
}

/*
 * One field per category, so a tile's colour says which run it belongs to. The
 * page's two lead inks alternate with a bone rest. Until 2026-12-22 the four
 * fields cycled tile by tile inside each run, and colour was the loudest signal
 * on the page while carrying no information.
 */
const CATEGORY_SURFACES = ["ink-blue", "ink-saffron", "bone"] as const;

/** The riso banner printed above each category run. Decorative, so no alt. */
const CATEGORY_BANNERS: Record<ToolCategoryId, string> = {
  fintech: "/images/dashboards/category-fintech.jpg",
  ai: "/images/dashboards/category-ai.jpg",
  decision: "/images/dashboards/category-decision.jpg",
  pulse: "/images/dashboards/category-news.jpg",
  science: "/images/dashboards/category-science.jpg",
  sports: "/images/dashboards/category-sports.jpg",
  civic: "/images/dashboards/category-civic.jpg",
  lifestyle: "/images/dashboards/category-lifestyle.jpg",
};

/**
 * The dashboard index, in the Catalog 97 language. This route is new. The
 * design calls for it, and the repo previously surfaced its live tools only
 * from the homepage directory.
 *
 * The mosaic is the design's own device: full-bleed color panels with a
 * hairline of paper between them, each declaring its own surface, so the grid
 * reads as inlaid fields rather than as cards. There is no border, radius, or
 * shadow anywhere in it.
 *
 * The route's mode is Operate, so the eight `classifyToolSlug` categories are
 * the page's primary structure rather than a label printed on each tile. Each
 * category is a headed run, which is what lets a visitor skip a whole group,
 * and it is why the tiles no longer repeat their category as a kicker: the
 * heading above the run already names it, eleven times over in the case of
 * Sports. Tool titles are `h3` under that `h2` so the document outline matches
 * what the page looks like.
 *
 * The category filter runs over the `classifyToolSlug` buckets. Until
 * 2026-10-19 `/portfolio` ran the same control; this is the only index now. It is what
 * makes Sports being eleven deep a state you chose rather than one imposed on
 * you, and it is the only thing on the route that lets a phone reduce what is
 * on screen. It is a client component for that one piece of state; everything
 * else here is static.
 *
 * The pull log, card readouts, and "Latest pull" time come from
 * `getSnapshotReadouts`, which reads the committed snapshots at build time.
 * Tools without a snapshot reader simply render no readout line.
 */
export function Catalog97Dashboards({
  groups,
  summaries,
  cardLines,
  latestPull,
  pullLog,
  staleNote,
}: Catalog97DashboardsProps) {
  const dataNotes = [
    {
      title: "One committed snapshot",
      body: "Most of the data is checked into the repo, so those pages never depend on a third party being awake when you visit them.",
    },
    {
      title: "Named sources",
      body: "football-data.org for both football leagues, Launch Library 2 for launches, and the BART public API for transit.",
    },
    {
      // The page says the fail-soft rule here and nowhere else. The investments
      // count, when there is one, follows it as the worked example.
      title: "Stale data is labeled",
      body: [
        "If a pull fails, the panel keeps its last snapshot and prints that snapshot's date.",
        staleNote,
      ]
        .filter(Boolean)
        .join(" "),
    },
  ];
  const toolCount = groups.reduce((sum, group) => sum + group.tools.length, 0);
  const { params, change, type, settle, watcher } = useAddressFilters(DEFAULT_FILTERS);
  const query = params.get("q") ?? "";
  const searchInputRef = useRef<HTMLInputElement>(null);

  // The server's box takes typing before React is ready, and a difference from
  // what the server sent is that text.
  useEffect(() => {
    const box = searchInputRef.current;
    if (box && box.value !== box.defaultValue) type(box.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Read the box once, on mount
  }, []);

  const tabs = useMemo(
    () => [
      { id: ALL, label: "All", count: toolCount },
      ...groups.map((group) => ({
        id: group.id as string,
        label: group.label,
        count: group.tools.length,
      })),
    ],
    [groups, toolCount],
  );
  const active = readEnum(params, "category", tabs.map((tab) => tab.id), ALL);

  /*
   * The field is pinned to each group's position in the full list, not
   * to its position in the filtered list, so a run keeps the same colours
   * whether you are looking at all eight or at that one on its own. Filtering
   * should change what is on screen and nothing else.
   */
  const visibleGroups = useMemo(() => {
    // The name search narrows the tiles inside each run and drops a run it empties.
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return groups
      .map((group, index) => ({
        group: {
          ...group,
          tools: group.tools.filter((tool) => {
            const name = tool.title.toLowerCase();
            return tokens.every((token) => name.includes(token));
          }),
        },
        cycleOffset: index,
      }))
      .filter(
        (entry) =>
          (active === ALL || entry.group.id === active) &&
          entry.group.tools.length > 0,
      );
  }, [groups, active, query]);
  const shownCount = visibleGroups.reduce(
    (sum, entry) => sum + entry.group.tools.length,
    0,
  );

  return (
    <Catalog97Shell>
      {/* Hero, the proofed sheet. */}
      <section
        className="c97-band c97-sheet"
        data-c97-surface="paper"
        style={{ paddingBottom: "var(--c97-sp-4)" }}
      >
        <div
          className="c97-shell"
          // Wraps rather than a fixed two-column grid: Anton's longest word
          // plus the pull block overflow a 320px phone side by side.
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "var(--c97-sp-3) var(--c97-sp-5)",
            alignItems: "end",
          }}
        >
          <div style={{ flex: "1 1 32rem", minWidth: 0 }}>
            <h1 className="c97-poster-sm">
              {toolCount} instruments I built, and I keep them running.
            </h1>
          </div>
          {latestPull ? (
            <div className="text-left md:text-right">
              <p className="c97-kicker">Latest pull</p>
              <p
                className="c97-serif c97-h3 c97-tabular"
                style={{ marginTop: "var(--c97-sp-1)" }}
              >
                {latestPull}
              </p>
            </div>
          ) : null}
        </div>
      </section>

      {/* Filter row over the classifyToolSlug buckets. */}
      <section
        className="c97-band c97-band-continues"
        data-c97-surface="paper"
        style={{ paddingBottom: "var(--c97-sp-3)" }}
      >
        <noscript>
          <div className="c97-shell" style={{ marginBottom: "var(--c97-sp-3)" }}>
            <p className="c97-prose">The search and the filters need JavaScript turned on to work.</p>
          </div>
        </noscript>
        {/* The directory holds more than thirty tools, so a name gets you to one directly. */}
        <label
          className="c97-shell"
          style={{
            display: "grid",
            gap: "var(--c97-sp-1)",
            marginBottom: "var(--c97-sp-3)",
          }}
        >
          <span className="c97-kicker">Find an instrument by name</span>
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(event) => type(event.target.value)}
            onBlur={settle}
            placeholder="Transit, Premier League"
            className="c97-field"
            style={{ maxWidth: "var(--c97-measure-body)" }}
          />
        </label>
        {/* Read out when a search or filter changes the directory. */}
        <p className="sr-only" role="status">
          {shownCount} of {toolCount} instruments shown
        </p>
        {watcher}
        <label className="c97-shell c97-category-picker">
          <span className="c97-kicker">Instrument category</span>
          <select
            name="category"
            value={active}
            onChange={(event) => change({ category: event.target.value })}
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
          className="c97-shell c97-category-links"
          role="group"
          aria-label="Filter instruments by category"
        >
          {tabs.map((tab) => {
            const selected = tab.id === active;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={selected}
                onClick={() => change({ category: tab.id })}
                className="c97-microlink"
                style={{
                  background: "none",
                  border: 0,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "baseline",
                  gap: "var(--c97-sp-0)",
                  // Unselected buttons take the microlink's label colour and its hover.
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
      </section>

      {/* Mosaic, as headed category runs */}
      <section
        className="c97-band c97-band-continues"
        data-c97-surface="paper"
        aria-label="Instruments by category"
      >
        {/*
          Each banner's min-height carries through its aspect ratio into a
          minimum width (96px at 5 / 1 was 480px, which ran the page 118px past
          a 390 phone). The minmax(0, 1fr) track stops the column growing to
          fit it, and the banner's max-width stops it overhanging the column.

          The banner is an 8 / 1 strip since 2026-10-19. At 5 / 1 it was 216px
          per run at 1440, and with the h1 already down to the 56px step it was
          the single largest thing between the heading and the first tile,
          which sat at y 909 against a 900px fold. The strip keeps the riso
          plate as the seam of each run and gives back about 80px per run.
        */}
        <div
          className="c97-shell"
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr)",
            gap: "var(--c97-sp-6)",
          }}
        >
          {visibleGroups.length === 0 ? (
            <div
              style={{
                display: "grid",
                justifyItems: "start",
                gap: "var(--c97-sp-2)",
              }}
            >
              <p className="c97-prose">No instruments match that name.</p>
              <button
                type="button"
                className="c97-btn-ghost"
                onClick={() => {
                  change(DEFAULT_FILTERS);
                  searchInputRef.current?.focus();
                }}
              >
                Clear search
              </button>
            </div>
          ) : null}
          {visibleGroups.map(({ group, cycleOffset }) => (
            <div key={group.id}>
              <div
                style={{
                  position: "relative",
                  aspectRatio: "8 / 1",
                  minHeight: "72px",
                  maxWidth: "100%",
                  overflow: "hidden",
                  marginBottom: "var(--c97-sp-3)",
                }}
              >
                <Image
                  src={CATEGORY_BANNERS[group.id]}
                  alt=""
                  fill
                  sizes="(min-width: 80em) 75rem, 100vw"
                  style={{ objectFit: "cover" }}
                />
              </div>
              <h2 className="c97-poster-sm">{group.label}</h2>
              <div
                className="c97-mosaic"
                style={{ marginTop: "var(--c97-sp-3)" }}
              >
                {group.tools.map((tool) => {
                  const surface =
                    CATEGORY_SURFACES[cycleOffset % CATEGORY_SURFACES.length];
                  const summary = summaries[tool.slug];
                  const readout = cardLines[tool.href];
                  // The readout is the tile's second child, so the tile's
                  // space-between pins it to the bottom edge across a row.
                  const body = (
                    <>
                      <div>
                        <h3 className="c97-serif c97-h3">
                          {tool.title}
                          {tool.isExternal ? (
                            <span className="sr-only"> (opens in a new tab)</span>
                          ) : null}
                        </h3>
                        {summary ? (
                          <p
                            className="c97-prose"
                            style={{
                              marginTop: "var(--c97-sp-1)",
                              color: "var(--c97-ink-2)",
                              maxWidth: "var(--c97-measure-body)",
                            }}
                          >
                            {summary}
                          </p>
                        ) : null}
                      </div>
                      {readout ? (
                        <p className="c97-meta c97-tabular">{readout}</p>
                      ) : null}
                    </>
                  );

                  return tool.isExternal ? (
                    <a
                      key={tool.slug}
                      href={tool.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-c97-surface={surface}
                      className="c97-tile"
                    >
                      {body}
                    </a>
                  ) : (
                    <Link
                      key={tool.slug}
                      href={tool.href}
                      data-c97-surface={surface}
                      className="c97-tile"
                    >
                      {body}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pull log. Its own band, because in the grid it read as an openable tile. */}
      {pullLog.length > 0 ? (
        <section
          aria-labelledby="dashboards-pull-log"
          className="c97-band c97-sheet"
          data-c97-surface="bone"
          data-seam="deckle"
        >
          <div className="c97-shell">
            {/*
              A poster h2 like every other section heading on the route. As
              `c97-kicker` this h2 rendered at 11px between 56px siblings and
              under its own 22px h3 neighbours, the kicker-as-heading defect
              the August sweeps fixed on the other six routes.
            */}
            <h2 id="dashboards-pull-log" className="c97-poster-sm">Pull log</h2>
            <p className="c97-kicker" style={{ marginTop: "var(--c97-sp-1)" }}>
              Times PT
            </p>
            <dl
              style={{
                marginTop: "var(--c97-sp-2)",
                maxWidth: "var(--c97-measure-wide)",
              }}
            >
              {pullLog.map((entry) => (
                <div key={entry.label} className="c97-row">
                  <dt>{entry.label}</dt>
                  <dd className="c97-tabular" style={{ margin: 0 }}>
                    {entry.time}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ) : null}

      {/* How the data works */}
      <section
        aria-labelledby="dashboards-how-the-data-works"
        className="c97-band c97-band-taller c97-sheet"
        data-c97-surface="ink-blue"
        data-seam="torn"
      >
        <div className="c97-shell">
          <h2 id="dashboards-how-the-data-works" className="c97-poster-sm">How the data works</h2>
          <div className="c97-columns" style={{ marginTop: "var(--c97-sp-4)" }}>
            {dataNotes.map((note) => (
              <div key={note.title}>
                <h3 className="c97-serif c97-lead">{note.title}</h3>
                <p
                  className="c97-prose"
                  style={{
                    marginTop: "var(--c97-sp-1)",
                    color: "var(--c97-ink-2)",
                    maxWidth: "var(--c97-measure-body)",
                  }}
                >
                  {note.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section
        className="c97-band c97-sheet"
        data-c97-surface="ink-saffron"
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
          <p className="c97-poster-sm" style={{ maxWidth: "24ch" }}>
            The build notes behind most of these are in the writing archive.
          </p>
          <Link className="c97-btn c97-btn-invert c97-offset" href="/writing">
            Read the writing
          </Link>
        </div>
      </section>
    </Catalog97Shell>
  );
}
