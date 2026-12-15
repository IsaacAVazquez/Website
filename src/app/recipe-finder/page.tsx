import { StructuredData } from "@/components/StructuredData";
import { constructMetadata, generateBreadcrumbStructuredData } from "@/lib/seo";
import { RecipeFinderClient } from "./recipe-finder-client";

export const metadata = constructMetadata({
  title: "Recipe Finder",
  description:
    "Ingredient-based search over recipes Isaac added by hand. Add what you have on hand and see what you can cook tonight, ranked by pantry match.",
  canonicalUrl: "/recipe-finder",
  dateModified: "2026-12-11",
});

export default function RecipeFinderPage() {
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Recipe Finder", url: "/recipe-finder" },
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
          name: "Recipe Finder",
          description:
            "Ingredient-based recipe search. Add what's in your pantry; the tool ranks recipes by how much of each one you already have.",
          url: "https://isaacvazquez.com/recipe-finder",
          applicationCategory: "LifestyleApplication",
          programmingLanguage: ["TypeScript", "Next.js"],
          author: "Isaac Vazquez",
          keywords: [
            "recipe finder",
            "ingredient search",
            "pantry recipes",
            "what to cook",
          ],
        }}
      />
      <RecipeFinderClient />
    </>
  );
}
