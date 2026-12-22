import { StructuredData } from "@/components/StructuredData";
import { constructMetadata, generateBreadcrumbStructuredData } from "@/lib/seo";
import { TravelDealLabClient } from "./travel-deal-lab-client";

export const metadata = constructMetadata({
  title: "Travel Deal Lab",
  description:
    "Plan a cheaper trip with booking-window timing, a fare deal score, a cash versus points check, and a budget split. It saves in your browser with no account.",
  canonicalUrl: "/travel-deals",
  dateModified: "2026-12-11",
});

export default function TravelDealLabPage() {
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Travel Deal Lab", url: "/travel-deals" },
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
        type="SoftwareApplication"
        data={{
          name: "Travel Deal Lab",
          description:
            "Travel cost optimizer: booking-window timing, fare deal-scoring, cash-vs-points valuation, budget split, and a curated deal-finding playbook and toolkit.",
          url: "https://isaacvazquez.com/travel-deals",
          applicationCategory: "TravelApplication",
          programmingLanguage: ["TypeScript", "Next.js"],
          author: "Isaac Vazquez",
          keywords: [
            "travel deals",
            "how to find flight deals",
            "when to book flights",
            "hotel deals",
            "points and miles value",
            "trip budget planner",
          ],
        }}
      />
      <TravelDealLabClient />
    </>
  );
}
