import { Metadata } from "next";
import { constructMetadata, generateBreadcrumbStructuredData, laterDate } from "@/lib/seo";
import { fantasySnapshotRevision } from "@/data/fantasySnapshotRevision.generated";
import { loadFantasyBoardDates } from "@/lib/fantasySnapshotServer";
import { StructuredData } from "@/components/StructuredData";
import { DraftTrackerClient } from "./draft-tracker-client";

export const metadata: Metadata = constructMetadata({
  title: "Fantasy Football Draft Tracker",
  description:
    "Manual fantasy football draft tracker with snake-order picks, roster pressure, a room-relative Draft Outlook, and an expected return calculator.",
  canonicalUrl: "/fantasy-football/draft-tracker",
  image: "/fantasy-football/draft-tracker/opengraph-image",
  dateModified: laterDate(fantasySnapshotRevision.slice(0, 10), "2026-12-25"),
});

const breadcrumbs = [
  { name: "Home", url: "/" },
  { name: "Fantasy Football", url: "/fantasy-football" },
  { name: "Draft Tracker", url: "/fantasy-football/draft-tracker" },
];

export default async function DraftTrackerPage() {
  const boardDates = await loadFantasyBoardDates("ppr").catch(() => null);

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
          name: "Fantasy Football Draft Tracker",
          description: "Manual fantasy football draft tracker with sourced rankings, snake-order awareness, room-relative draft value, and expected return math",
          url: "https://isaacvazquez.com/fantasy-football/draft-tracker",
          applicationCategory: "SportsApplication",
          operatingSystem: "Web Browser",
        }}
      />

      <DraftTrackerClient boardDates={boardDates} />
    </>
  );
}
