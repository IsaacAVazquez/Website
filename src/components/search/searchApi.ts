import type { SearchResult } from "./SearchInterface";

/** The chip each result type prints, shared by the header panel and the search page. */
export const SEARCH_TYPE_LABELS: Record<SearchResult["type"], string> = {
  post: "Writing",
  project: "Project",
  page: "Page",
};

/** Calls /api/search, throws on a failed response, and returns its results and total. */
export async function fetchSearch(
  params: URLSearchParams,
  signal: AbortSignal
): Promise<{ results: SearchResult[]; total: number }> {
  const response = await fetch(`/api/search?${params}`, { signal });
  if (!response.ok) throw new Error(`Search failed (${response.status})`);
  const data: { results?: unknown; total?: unknown } = await response.json();
  return {
    results: Array.isArray(data.results) ? (data.results as SearchResult[]) : [],
    total: typeof data.total === "number" ? data.total : 0,
  };
}
