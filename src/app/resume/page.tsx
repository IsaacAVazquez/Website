import { constructMetadata, generateBreadcrumbStructuredData } from "@/lib/seo";
import { StructuredData } from "@/components/StructuredData";
import { AIStructuredData } from "@/components/AIStructuredData";
import { profilePageSchema } from "@/lib/profile";
import { Catalog97Resume } from "@/components/catalog97/Catalog97Resume";

export const metadata = constructMetadata({
  title: "Isaac Vazquez Resume | Product and Analytics",
  description:
    "My résumé covers campaign data at Open Progress, QA and product work at Civitech, a 2026 growth internship at Juno, and my Berkeley Haas MBA.",
  canonicalUrl: "/resume",
  dateModified: "2026-10-19",
});

export default function ResumePage() {
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Résumé", url: "/resume" },
  ];

  return (
    <>
      {/* Breadcrumb Structured Data */}
      <StructuredData
        type="BreadcrumbList"
        data={{
          items: (
            generateBreadcrumbStructuredData(breadcrumbs) as {
              itemListElement: object[];
            }
          ).itemListElement,
        }}
      />

      {/* ProfilePage Schema with comprehensive Person data */}
      <AIStructuredData
        schema={{
          type: "ProfilePage",
          data: profilePageSchema(
            "https://isaacvazquez.com/resume",
            "Isaac Vazquez's résumé. He is a second-year Berkeley Haas MBA candidate with experience in QA systems, analytics, civic technology, and product growth.",
          ),
        }}
      />

      <Catalog97Resume />
    </>
  );
}
