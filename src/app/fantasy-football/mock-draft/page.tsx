import type { Metadata } from "next";
import { StructuredData } from "@/components/StructuredData";
import { constructMetadata, generateBreadcrumbStructuredData, laterDate } from "@/lib/seo";
import { fantasySnapshotRevision } from "@/data/fantasySnapshotRevision.generated";
import { loadFantasyBoardDates } from "@/lib/fantasySnapshotServer";
import { MockDraftClient } from "./mock-draft-client";

export const metadata: Metadata = constructMetadata({
  title: "Fantasy Football Mock Draft Simulator",
  description:
    "Rehearse the early rounds of a one-QB draft against a seeded room that picks from the consensus board and market ADP, then sim the rest for a value report.",
  canonicalUrl: "/fantasy-football/mock-draft",
  image: "/fantasy-football/mock-draft/opengraph-image",
  dateModified: laterDate(fantasySnapshotRevision.slice(0, 10), "2026-12-25"),
});

const breadcrumbs = [
  { name: "Home", url: "/" },
  { name: "Fantasy Football", url: "/fantasy-football" },
  { name: "Mock Draft", url: "/fantasy-football/mock-draft" },
];

export default async function MockDraftPage() {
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
          name: "Fantasy Football Mock Draft Simulator",
          description:
            "A practice draft room against simulated opponents built on the published consensus board and mock-draft ADP",
          url: "https://isaacvazquez.com/fantasy-football/mock-draft",
          applicationCategory: "SportsApplication",
          operatingSystem: "Web Browser",
        }}
      />

      <MockDraftClient boardDates={boardDates} />
    </>
  );
}
