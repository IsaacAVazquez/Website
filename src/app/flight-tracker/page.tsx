import { B612 } from "next/font/google";
import { StructuredData } from "@/components/StructuredData";
import coverage from "@/data/flightHistorySnapshot.json";
import { constructMetadata, generateBreadcrumbStructuredData, laterDate } from "@/lib/seo";
import { FlightTrackerClient } from "./flight-tracker-client";

// The face Airbus commissioned for cockpit screens, on this route only.
const b612 = B612({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-ft", display: "swap" });

const DESCRIPTION =
  "A flight log that fills in your past US flights from federal on-time records, maps every route, and adds up your miles, delays, airports, and planes. Your log stays in your browser.";

export const metadata = constructMetadata({
  title: "Flight Tracker",
  description: DESCRIPTION,
  canonicalUrl: "/flight-tracker",
  dateModified: laterDate(coverage.generatedAt.slice(0, 10), "2026-12-21"),
});

interface FlightTrackerPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function FlightTrackerPage({ searchParams }: FlightTrackerPageProps) {
  // Reading the query keeps the render dynamic, so the heading is in the HTML and not behind a Suspense fallback.
  await searchParams;
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Flight Tracker", url: "/flight-tracker" },
  ];

  return (
    <div className={b612.variable}>
      <StructuredData type="BreadcrumbList" data={{ items: generateBreadcrumbStructuredData(breadcrumbs).itemListElement }} />
      <StructuredData
        type="SoftwareApplication"
        data={{
          name: "Flight Tracker",
          description: DESCRIPTION,
          url: "https://isaacvazquez.com/flight-tracker",
          applicationCategory: "TravelApplication",
          programmingLanguage: ["TypeScript", "Next.js"],
          author: "Isaac Vazquez",
          keywords: ["flight log", "flight history", "flight tracker", "on-time performance", "flight delay history"],
        }}
      />
      <FlightTrackerClient />
    </div>
  );
}
