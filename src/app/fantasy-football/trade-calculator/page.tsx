import type { Metadata } from "next";
import { StructuredData } from "@/components/StructuredData";
import { readFantasyWeeklySnapshot } from "@/lib/fantasySnapshotServer";
import { isFantasyWeeklySeasonCurrent } from "@/lib/fantasyWeeklySnapshot";
import { constructMetadata, generateBreadcrumbStructuredData, laterDate } from "@/lib/seo";
import { fantasySnapshotRevision } from "@/data/fantasySnapshotRevision.generated";
import { TradeCalculatorClient, type PublishedTradeBoard } from "./trade-calculator-client";

// TradeCalculatorClient reads useSearchParams(). In a statically prerendered
// route that bails the whole page out to client rendering at loading.tsx, so
// the HTML shipped with no h1, no body text, and no JSON-LD. Rendering per
// request, as the other fantasy boards already do, lets the client render on
// the server with the real query.
export const dynamic = "force-dynamic";

export const metadata: Metadata = constructMetadata({
  title: "Fantasy Football Trade Calculator",
  description:
    "Compare one-QB redraft trades using expert consensus, preseason ADP or in-season scoring, and your league settings, with source dates and data limits shown.",
  canonicalUrl: "/fantasy-football/trade-calculator",
  image: "/fantasy-football/trade-calculator/opengraph-image",
  dateModified: laterDate(fantasySnapshotRevision.slice(0, 10), "2026-12-25"),
});

const breadcrumbs = [
  { name: "Home", url: "/" },
  { name: "Fantasy Football", url: "/fantasy-football" },
  { name: "Trade Calculator", url: "/fantasy-football/trade-calculator" },
];

/** What the in-season note is written from, so it is in the first paint. */
async function readPublishedBoard(): Promise<PublishedTradeBoard | null> {
  // The page works without its note, so a file that can't be read leaves the note out.
  const snapshot = await readFantasyWeeklySnapshot().catch(() => null);
  if (!snapshot || !isFantasyWeeklySeasonCurrent(snapshot, new Date(fantasySnapshotRevision))) return null;
  const { season, boards } = snapshot;
  return {
    season,
    experts: {
      ppr: boards.ppr.restOfSeasonSource?.expertCount,
      half_ppr: boards.half_ppr.restOfSeasonSource?.expertCount,
      standard: boards.standard.restOfSeasonSource?.expertCount,
    },
    refreshedAt: fantasySnapshotRevision,
  };
}

export default async function TradeCalculatorPage() {
  const published = await readPublishedBoard();

  return (
    <>
      <StructuredData
        type="BreadcrumbList"
        data={{
          items: generateBreadcrumbStructuredData(breadcrumbs).itemListElement,
        }}
      />
      <StructuredData
        type="SoftwareApplication"
        data={{
          name: "Fantasy Football Trade Calculator",
          description:
            "A one-quarterback redraft trade estimator using expert consensus and league settings, priced on mock-draft ADP before the season and on rest-of-season rankings and this season's scoring after kickoff",
          url: "https://isaacvazquez.com/fantasy-football/trade-calculator",
          applicationCategory: "SportsApplication",
          operatingSystem: "Web Browser",
        }}
      />

      <TradeCalculatorClient published={published} />
    </>
  );
}
