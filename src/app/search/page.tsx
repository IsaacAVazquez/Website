import { Metadata } from "next";
import Link from "next/link";
import { constructMetadata } from "@/lib/seo";
import { SearchInterfaceClient } from "@/components/search/SearchInterface.client";

export const metadata: Metadata = constructMetadata({
  title: "Search",
  description: "Search across the pages, writing, and tools on this site, covering product strategy, QA engineering, fantasy football analytics, and fintech tooling.",
  canonicalUrl: "/search",
  dateModified: "2026-10-26",
  noIndex: true,
});

interface SearchPageProps {
  searchParams: Promise<unknown>;
}

// Each chip runs that search. The popular queries that used to sit in their
// own panel joined this row, and the coverage list lives once, in the search
// tips under the field.
const topicSearches = [
  "PM workflows",
  "Agentic AI",
  "Fintech tools",
  "Quality systems",
  "Career",
  "Fantasy football rankings",
  "Investment research",
];

export default async function SearchPage({ searchParams }: SearchPageProps) {
  // The client wrapper reads the query string itself. Awaiting it here keeps
  // the route dynamic, which useSearchParams needs without a Suspense boundary.
  await searchParams;

  return (
    <>
      <section className="c97-band" data-c97-surface="paper" aria-label="Search">
        <div className="c97-shell">
          <p className="c97-kicker">Search · Portfolio, writing, tools</p>
          <h1 className="c97-display" style={{ marginTop: "var(--c97-sp-2)" }}>
            Search my portfolio, writing, and tools.
          </h1>
          <p className="c97-lead" style={{ marginTop: "var(--c97-sp-3)", maxWidth: "var(--c97-measure-wide)" }}>
            This is a lightweight search over the main pages, the writing, and the tools. It is useful for getting around the site, though it doesn&apos;t index every page.
          </p>
        </div>
      </section>

      <section className="c97-band c97-band-continues" data-c97-surface="paper">
        <div className="c97-shell">
          <noscript>
            {/* No answer comes without scripts, so the space that waits for it goes. */}
            <style>{"#search-results{display:none}"}</style>
            <p className="c97-prose">The search box needs JavaScript turned on to work.</p>
          </noscript>
          <SearchInterfaceClient />
        </div>
      </section>

      {/* The suggested topics follow the field. Ahead of it they held the input at y855 on a phone. */}
      <section className="c97-band c97-band-continues" data-c97-surface="paper">
        <div className="c97-shell">
          <p className="c97-kicker" id="search-topics-label" >
            Try a topic
          </p>
          <ul
            aria-labelledby="search-topics-label"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "var(--c97-sp-1)",
              marginTop: "var(--c97-sp-1)",
              listStyle: "none",
              padding: 0,
            }}
          >
            {topicSearches.map((topic) => (
              <li key={topic}>
                {/* A prefetch of this dynamic page streams and never closes, so the page never went idle. */}
                <Link
                  href={`/search?q=${encodeURIComponent(topic)}`}
                  prefetch={false}
                  className="c97-chip c97-link"
                  style={{ minHeight: 44 }}
                >
                  {topic}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
