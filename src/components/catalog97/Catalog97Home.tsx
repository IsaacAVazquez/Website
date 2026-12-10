import Link from "next/link";
import Image from "next/image";
import styles from "./Catalog97Home.module.css";
import { Catalog97Shell } from "./Catalog97Shell";
import { Catalog97Collage, type CollagePanel } from "./Catalog97Collage";
import { PROJECT_PLATES } from "./projectPlates";
import {
  getProjectCardSummary,
  type CaseStudyData,
} from "@/constants/caseStudies";
import type { BlogPostPreview } from "@/lib/blog";
import { formatPtTime, type SnapshotReadouts } from "@/lib/catalog97Readouts";
import { sep } from "@/lib/date-formatters";
import { PortraitControls } from "@/components/discoveries/PortraitControls";

export interface Catalog97HomeProps {
  featuredProjects: CaseStudyData[];
  recentPosts: BlogPostPreview[];
  readouts: SnapshotReadouts;
}

// Every plate here was generated for this page on 2026-09-23 as a finished
// riso print, so it renders untouched. They are illustrative, so no label on
// them claims the picture shows a real place.
const LAUNCH_PAD = "/images/home/retro-launch-pad.jpg";
const MATCHDAY = "/images/home/retro-matchday.jpg";
const TRANSIT = "/images/home/retro-transit.jpg";
const PORTRAIT = "/images/headshot-home.webp";

/** "15 Aug 2026" in UTC, the date a post was published. */
function formatPostDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : sep(
        date.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }),
      );
}

export function Catalog97Home({
  featuredProjects,
  recentPosts,
  readouts,
}: Catalog97HomeProps) {
  const { launch, premierLeague, laLiga, transit, investments } = readouts;
  // The two dashboards the collage does not carry, printed as small ink sheets under it.
  const stripTiles = [
    { href: "/la-liga", readout: laLiga, surface: "ink-vermilion" },
    { href: "/investments", readout: investments, surface: "ink-peach" },
  ] as const;

  // The dashboard doors in the collage, each a plate with its live readout pasted on.
  const boardPanels: CollagePanel[] = [
    {
      src: LAUNCH_PAD,
      paint: "/images/home/launch-pad-van-gogh.webp",
      sizes: "(max-width: 880px) 100vw, 45vw",
      position: "60% 50%",
      href: "/spacex-mission-control",
      label: "Spaceflight dashboard",
      card: launch ? (
        <>
          <span className="c97-kicker">Next launch</span>
          <span className={`c97-poster-sm ${styles.cardFigure}`}>
            {launch.mission}
          </span>
          <span className={`c97-tabular ${styles.small}`}>
            {launch.vehicle} · {launch.site} · {launch.windowLabel}
          </span>
          <span className={styles.source}>
            Launch Library 2 · pulled {formatPtTime(launch.pulledAt)}
          </span>
        </>
      ) : null,
    },
    {
      src: TRANSIT,
      paint: "/images/home/transit-seurat.webp",
      href: "/bay-area-transit",
      label: "Bay Area transit dashboard",
      card: transit ? (
        <>
          <span className="c97-kicker">{transit.label}</span>
          <span className={`c97-poster-sm c97-tabular ${styles.cardFigure}`}>
            {transit.figure}
          </span>
          <span className={styles.small}>{transit.detail}</span>
          <span className={styles.source}>{transit.source}</span>
        </>
      ) : null,
    },
    {
      src: MATCHDAY,
      paint: "/images/home/matchday-hopper.webp",
      sizes: "(max-width: 880px) 100vw, 25vw",
      href: "/premier-league",
      label: "Premier League dashboard",
      card: premierLeague ? (
        <>
          <span className="c97-kicker">
            Premier League · Matchday {premierLeague.matchday}
          </span>
          <table className={styles.table}>
            <thead>
              <tr>
                <th colSpan={2} scope="col">
                  Club
                </th>
                <th scope="col">Pts</th>
              </tr>
            </thead>
            <tbody>
              {premierLeague.top.map((row) => (
                <tr key={row.position}>
                  <td className={styles.muted}>{row.position}</td>
                  <td>{row.name}</td>
                  <td className={styles.points}>{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className={styles.source}>
            football-data.org · pulled {formatPtTime(premierLeague.pulledAt)}
          </span>
        </>
      ) : null,
    },
  ];

  return (
    <Catalog97Shell>
      {/* The hero sheet: the poster headline and the portrait. */}
      <section
        className={`c97-band c97-sheet ${styles.hero}`}
        data-c97-surface="paper"
        data-c97-monet
      >
        <div className="c97-shell">
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <h1 className={`c97-poster ${styles.headline}`}>
                I’m Isaac Vazquez, a second-year MBA at Berkeley Haas, moving into product.
              </h1>
              <div className={styles.actions}>
                <Link className="c97-btn c97-offset" href="/portfolio">
                  See the work
                </Link>
                <Link className="c97-btn-ghost" href="/contact">
                  Start a conversation
                </Link>
              </div>

              <p className={`c97-lead ${styles.lead}`}>
                Before Haas I spent six years in campaign data and QA, mostly at
                Civitech, where my QA job grew into product work, and in summer
                2026 I was the MBA growth intern at Juno. I’m interested in
                consumer tech broadly, and I’m looking for a full-time product
                role that starts after I graduate in May 2027.
              </p>

            </div>
            <div>
              <div className={`c97-offset ${styles.portrait}`} data-c97-paint="portrait">
                <Image
                  src={PORTRAIT}
                  alt="Isaac Vazquez"
                  fill
                  priority
                  sizes="(max-width: 880px) 72vw, 42vw"
                  className={styles.portraitImage}
                />
              </div>
              <PortraitControls />
            </div>
          </div>
        </div>
      </section>

      {/* Selected work, three plates across the page's lead ink. */}
      <section
        aria-labelledby="home-selected-work"
        className="c97-band c97-band-tall c97-sheet"
        data-c97-surface="ink-blue"
        data-seam="torn"
      >
        <div className="c97-shell">
          <div className={styles.workHead}>
            <h2 id="home-selected-work" className="c97-poster-sm">Selected work</h2>
            <div className={styles.workNote}>
              <p className={`c97-prose ${styles.workIntro}`}>
                Three projects and the question each one answers.
              </p>
              <Link href="/portfolio" className="c97-sectionlink">
                All the work
              </Link>
            </div>
          </div>
          <div className={styles.workGrid}>
            {featuredProjects.map((project) => (
              <Link
                key={project.slug}
                // /portfolio/<slug> only redirects to the live tool now.
                href={project.link ?? `/portfolio/${project.slug}`}
                className={styles.workCard}
              >
                <span className={`c97-offset ${styles.workPlate}`}>
                  <Image
                    src={PROJECT_PLATES[project.slug]}
                    alt=""
                    loading="eager"
                    fill
                    sizes="(max-width: 880px) 100vw, 33vw"
                  />
                </span>
                <span className="c97-kicker c97-tabular">
                  {project.timeline}
                </span>
                {/* A heading, so screen readers can move between projects. */}
                <h3 className="c97-serif c97-h3">{project.title}</h3>
                <span className={styles.workSummary}>
                  {getProjectCardSummary(project)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Write-ups of the Juno and Civitech jobs, pinned in page.tsx */}
      {recentPosts.length > 0 ? (
        <section
          aria-labelledby="home-write-ups"
          className="c97-band c97-band-tall c97-sheet"
          data-c97-surface="paper"
          data-seam="torn"
        >
          <div className="c97-shell">
            <div className={styles.sectionHead}>
              <h2 id="home-write-ups" className="c97-poster-sm">What I built at Juno and Civitech</h2>
              <Link href="/writing" className="c97-sectionlink">
                All writing
              </Link>
            </div>
            <div className={styles.posts}>
              {recentPosts.map((post) => (
                <Link
                  key={post.slug}
                  href={`/writing/${post.slug}`}
                  className={styles.post}
                >
                  {/* A heading, like the work cards above, so screen readers can move between posts. */}
                  <div className={styles.postCopy}>
                    <h3 className="c97-serif c97-h3">{post.title}</h3>
                    <span className={styles.detail}>{post.excerpt}</span>
                  </div>
                  <span className="c97-kicker c97-tabular">
                    {formatPostDate(post.publishedAt)} · {post.category}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/*
        The dashboards board. It sat in the hero until the 2026-10-05 audit,
        which measured it pushing the selected work and the job write-ups two
        and four phone screens down. It follows the paper write-ups sheet, so it
        only tears when that sheet is missing and it lands on the blue one.
      */}
      <section
        aria-labelledby="home-dashboards"
        className="c97-band c97-band-tall c97-sheet"
        data-c97-surface="paper"
        data-seam={recentPosts.length > 0 ? undefined : "torn"}
      >
        <div className="c97-shell">
          <div className={styles.boardHead}>
            <h2 id="home-dashboards" className="c97-poster-sm">Dashboards</h2>
            <Link href="/dashboards" className="c97-sectionlink">
              All dashboards
            </Link>
          </div>
          <Catalog97Collage panels={boardPanels} />
          <div className={styles.strip}>
            {stripTiles.map(({ href, readout, surface }) =>
              readout ? (
                <Link
                  key={href}
                  href={href}
                  className={`c97-tile ${styles.stripTile}`}
                  data-c97-surface={surface}
                >
                  <span className="c97-kicker">{readout.label}</span>
                  <span
                    className={`c97-poster-sm c97-tabular ${styles.cardFigure}`}
                  >
                    {readout.figure}
                  </span>
                  <span className={styles.small}>{readout.detail}</span>
                  <span className={styles.source}>{readout.source}</span>
                </Link>
              ) : null,
            )}
          </div>
        </div>
      </section>

      {/* Compact closing invitation. */}
      <section
        className={`c97-band c97-sheet ${styles.contactBand}`}
        data-c97-surface="ink-vermilion"
        data-seam="torn"
      >
        <div className={`c97-shell ${styles.contactRow}`}>
          <p className={`c97-poster-sm ${styles.contactMessage}`}>
            If you’re hiring for a product role or want to compare notes, I’d
            like to hear from you.
          </p>
          <Link className="c97-btn-outline c97-offset" href="/contact">
            Get in touch
          </Link>
        </div>
      </section>
    </Catalog97Shell>
  );
}
