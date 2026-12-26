import { readFile } from "fs/promises";
import path from "path";
import { StructuredData } from "@/components/StructuredData";
import { normalizeBestBallSnapshot } from "@/lib/bestBallSnapshot";
import {
  absoluteUrl,
  constructMetadata,
  freeApplicationOffer,
  generateBreadcrumbStructuredData,
  laterDate,
} from "@/lib/seo";
import { fantasySnapshotRevision } from "@/data/fantasySnapshotRevision.generated";

import { BestBallClient, type PublishedBestBallDates } from "./best-ball-client";
import { normalizeBestBallState } from "./best-ball-state";

// One date for the metadata and the structured data, so the two cannot disagree.
const dateModified = laterDate(fantasySnapshotRevision.slice(0, 10), "2026-12-25");

export const metadata = constructMetadata({
  title: "Best Ball Rankings and Draft Strategy",
  description:
    "2026 best ball rankings, Underdog ADP, contest specific strategy, room-relative Draft Outlook, and expected return math for Best Ball Mania and related formats.",
  canonicalUrl: "/fantasy-football/best-ball",
  image: "/fantasy-football/best-ball/opengraph-image",
  dateModified,
});

interface BestBallPageProps {
  searchParams: Promise<{
    contest?: string;
    position?: string;
    q?: string;
  }>;
}

/** The dates the notices are written from, so they are in the first paint. */
async function readPublishedDates(): Promise<PublishedBestBallDates | null> {
  try {
    const { season, generatedAt, rankingSource, superflexSource, adpSource } = normalizeBestBallSnapshot(
      JSON.parse(
        await readFile(path.join(process.cwd(), "public", "data", "fantasy", "best-ball.json"), "utf8")
      )
    );
    return {
      season,
      generatedAt,
      rankingSource,
      superflexSource,
      adpSource,
      refreshedAt: laterDate(fantasySnapshotRevision, generatedAt),
    };
  } catch {
    // The board's own fetch reports a file that cannot be read.
    return null;
  }
}

export default async function BestBallPage({ searchParams }: BestBallPageProps) {
  const initialState = normalizeBestBallState(await searchParams);
  const published = await readPublishedDates();
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Fantasy Football", url: "/fantasy-football" },
    { name: "Best Ball", url: "/fantasy-football/best-ball" },
  ];

  return (
    <>
      <StructuredData
        type="BreadcrumbList"
        data={{
          items: generateBreadcrumbStructuredData(breadcrumbs).itemListElement,
        }}
      />
      <StructuredData
        type="SportsApplication"
        data={{
          name: "Best Ball Rankings and Draft Tracker",
          description:
            "A sourced 2026 best ball rankings board with contest specific draft guidance and a manual draft tracker.",
          url: absoluteUrl("/fantasy-football/best-ball"),
          dateModified,
          applicationCategory: "SportsApplication",
          operatingSystem: "Web browser",
          featureList: [
            "Underdog ADP board",
            "PPR best ball consensus reference",
            "Published Underdog average draft position",
            "Best Ball Mania, Puppy, Eliminator, Weekly Winners, Sit and Go, and Superflex guidance",
            "Week 17 opponent context",
            "Linked manual draft tracker",
            "Room-relative Draft Outlook and expected return calculator",
          ],
          about: {
            "@type": "Thing",
            name: "Fantasy Football",
            description: "Strategic game based on NFL player performance statistics",
          },
          audience: {
            "@type": "Audience",
            audienceType: "Fantasy Football Players",
          },
          offers: freeApplicationOffer,
        }}
      />
      <BestBallClient initialState={initialState} published={published} />
    </>
  );
}
