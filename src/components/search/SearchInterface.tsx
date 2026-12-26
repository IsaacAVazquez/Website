"use client";

import { Funnel, Search, X } from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { SearchResults } from "./SearchResults";
import { SearchFilters, categories, contentTypes } from "./SearchFilters";
import { useDebounce } from "@/hooks/useDebounce";
import { useStatusLine } from "@/hooks/useStatusLine";
import { GA_EVENT, trackEvent } from "@/lib/analytics";
import { logger } from "@/lib/logger";
import { fetchSearch } from "./searchApi";

interface SearchInterfaceProps {
  initialQuery?: string;
  initialType?: string;
  initialCategory?: string;
}

export interface SearchResult {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  type: 'post' | 'project' | 'page';
  category?: string;
  tags?: string[];
  publishedAt?: string;
}

export interface SearchState {
  query: string;
  type: string;
  category: string;
  results: SearchResult[];
  isLoading: boolean;
  hasSearched: boolean;
  error: boolean;
  totalResults: number;
  searchTime: number;
}

// A chip prints the label on the button that set it. An id the filter row does
// not offer, which a hand-typed URL can carry, prints as it is.
function filterLabel(options: { id: string; label: string }[], id: string) {
  return options.find((option) => option.id === id)?.label ?? id;
}

function getSearchStateKey(query: string, type: string, category: string) {
  return JSON.stringify([query, type, category]);
}

/**
 * The answer to each search made since the page loaded. A step back prints it
 * at once, at full height, so the browser can put the reader where they were.
 */
// ponytail: never trimmed. One answer holds 50 results at most and a reload clears them all.
export const searchAnswers = new Map<
  string,
  Pick<SearchState, "results" | "totalResults" | "searchTime">
>();

/** The searches left with the filter panel open. A step back opens it again, since the page is taller with it. */
export const openFilterPanels = new Set<string>();

export function SearchInterface({
  initialQuery = "",
  initialType = "all",
  initialCategory = "all"
}: SearchInterfaceProps) {
  const router = useRouter();
  const pendingUrlSyncKeyRef = useRef<string | null>(null);
  const initialSearchKey = getSearchStateKey(initialQuery, initialType, initialCategory);
  const incomingUrlKeyRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const leavingRef = useRef(false);
  const searchControllerRef = useRef<AbortController | null>(null);
  const cancelActiveSearch = useCallback(() => {
    searchControllerRef.current?.abort();
    searchControllerRef.current = null;
  }, []);

  const [searchState, setSearchState] = useState<SearchState>(() => {
    const answer = searchAnswers.get(initialSearchKey);
    return {
      query: initialQuery,
      type: initialType,
      category: initialCategory,
      results: [],
      // A query in the address is searched for on mount.
      isLoading: !answer && Boolean(initialQuery.trim()),
      hasSearched: Boolean(answer),
      error: false,
      totalResults: 0,
      searchTime: 0,
      ...answer,
    };
  });

  const [showFilters, setShowFilters] = useState(() => openFilterPanels.has(initialSearchKey));
  useEffect(() => {
    if (showFilters) openFilterPanels.add(initialSearchKey);
    else openFilterPanels.delete(initialSearchKey);
  }, [showFilters, initialSearchKey]);
  const debouncedQuery = useDebounce(searchState.query, 300);
  const effectiveQuery = searchState.query === "" ? "" : debouncedQuery;

  useEffect(() => {
    incomingUrlKeyRef.current = initialSearchKey;
    // A URL written by this input must not replace text typed since that write.
    if (pendingUrlSyncKeyRef.current === initialSearchKey) return;

    setSearchState((prev) => {
      if (
        prev.query === initialQuery &&
        prev.type === initialType &&
        prev.category === initialCategory
      ) {
        return prev;
      }

      return {
        ...prev,
        query: initialQuery,
        type: initialType,
        category: initialCategory,
      };
    });
  }, [initialCategory, initialQuery, initialType, initialSearchKey]);

  // Invalidate the previous request as soon as the input or filters change,
  // including the debounce window, and prevent updates after unmount.
  useEffect(() => {
    cancelActiveSearch();
    return cancelActiveSearch;
  }, [searchState.query, searchState.type, searchState.category, cancelActiveSearch]);

  // A link pressed inside the typing pause can still be on its way when the pause ends, and the
  // router follows whichever of the two came last. So the link wins until something else is pressed.
  // A link to the address already open goes nowhere, and the typed search runs.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link =
        event.target instanceof Element &&
        event.target.closest<HTMLAnchorElement>("a[href^='/']:not([target='_blank'])");
      // Compared as read, since one address can hold a space as + or %20 and end in a #fragment.
      const asRead = ({ pathname, search }: HTMLAnchorElement | Location) => `${pathname}?${new URLSearchParams(search)}`;
      leavingRef.current =
        Boolean(link && asRead(link) !== asRead(window.location)) &&
        !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Update URL when search parameters change
  const updateURL = useCallback((query: string, type: string, category: string) => {
    pendingUrlSyncKeyRef.current = getSearchStateKey(query, type, category);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query);
    if (type !== 'all') params.set('type', type);
    if (category !== 'all') params.set('category', category);

    const queryString = params.toString();
    const newUrl = queryString ? `/search?${queryString}` : '/search';

    router.push(newUrl, { scroll: false });
  }, [router]);

  // Perform search
  const performSearch = useCallback(async (query: string, type: string, category: string) => {
    cancelActiveSearch();
    if (!query.trim()) {
      setSearchState(prev => ({
        ...prev,
        results: [],
        isLoading: false,
        hasSearched: false,
        error: false,
        totalResults: 0,
        searchTime: 0
      }));
      return;
    }

    const searchKey = getSearchStateKey(query, type, category);
    const answer = searchAnswers.get(searchKey);
    if (answer) {
      setSearchState(prev => ({ ...prev, ...answer, isLoading: false, hasSearched: true, error: false }));
      return;
    }

    const controller = new AbortController();
    searchControllerRef.current = controller;
    setSearchState(prev => ({ ...prev, isLoading: true }));

    const startTime = Date.now();

    try {
      const data = await fetchSearch(new URLSearchParams({
        q: query,
        ...(type !== 'all' && { type }),
        ...(category !== 'all' && { category })
      }), controller.signal);
      const searchTime = Date.now() - startTime;
      if (controller.signal.aborted) return;

      // /privacy says no event carries what was typed or picked, so a finished
      // search reports its result count and never the query or the filters.
      trackEvent(GA_EVENT.listingSearch, { listing_id: "site_search", results_count: data.total });

      const answer = { results: data.results, totalResults: data.total, searchTime };
      searchAnswers.set(searchKey, answer);
      setSearchState(prev => ({ ...prev, ...answer, isLoading: false, hasSearched: true, error: false }));
    } catch (error) {
      if (controller.signal.aborted) return;
      logger.error('Search failed', error);
      setSearchState(prev => ({
        ...prev,
        results: [],
        isLoading: false,
        hasSearched: true,
        error: true,
        totalResults: 0,
        searchTime: Date.now() - startTime
      }));
    }
  }, [cancelActiveSearch]);

  // Effect for debounced search
  useEffect(() => {
    // Incoming topic links and history navigation take priority over the old
    // local state in this render. The sync above applies them before searching.
    if (incomingUrlKeyRef.current === initialSearchKey) {
      incomingUrlKeyRef.current = null;
      // An address this page wrote itself brings no news, and the field can have moved on since.
      if (pendingUrlSyncKeyRef.current !== initialSearchKey) return;
    }
    if (effectiveQuery !== searchState.query) return;
    // Back moves the address at once, and this page can stay on screen until the one before it arrives.
    if (leavingRef.current || !window.location.pathname.startsWith("/search")) return;
    if (
      effectiveQuery !== initialQuery ||
      searchState.type !== initialType ||
      searchState.category !== initialCategory
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Run a debounced search and URL sync when filters change; performSearch internally updates loading/results state
      performSearch(effectiveQuery, searchState.type, searchState.category);
      updateURL(effectiveQuery, searchState.type, searchState.category);
    }
  }, [
    effectiveQuery,
    searchState.query,
    searchState.type,
    searchState.category,
    performSearch,
    updateURL,
    initialQuery,
    initialType,
    initialCategory,
    initialSearchKey,
  ]);

  // Initial search if query is provided
  useEffect(() => {
    const nextSearchKey = getSearchStateKey(initialQuery, initialType, initialCategory);

    if (pendingUrlSyncKeyRef.current === nextSearchKey) {
      pendingUrlSyncKeyRef.current = null;
      return;
    }

    // Wait for incoming URL state to reach the input. Starting earlier would
    // let the input-change cleanup abort this new request on the next render.
    if (getSearchStateKey(searchState.query, searchState.type, searchState.category) !== nextSearchKey) return;

    if (initialQuery) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Initial search when URL provides a query; performSearch updates results/loading state
      performSearch(initialQuery, initialType, initialCategory);
      return;
    }

    setSearchState((prev) => ({
      ...prev,
      results: [],
      isLoading: false,
      hasSearched: false,
      error: false,
      totalResults: 0,
      searchTime: 0,
    }));
  }, [performSearch, initialCategory, initialQuery, initialType, searchState.query, searchState.type, searchState.category]);

  const handleQueryChange = (query: string) => {
    leavingRef.current = false;
    cancelActiveSearch();
    setSearchState(prev => ({
      ...prev,
      query,
      ...(!query.trim() ? { results: [], isLoading: false, hasSearched: false, error: false, totalResults: 0, searchTime: 0 } : {}),
    }));
  };

  // The server's box takes typing before React is ready. defaultValue is what
  // the server sent, so a difference on mount is text a visitor already typed.
  // It runs after the effects above, which put the address's query in the box.
  useEffect(() => {
    const box = inputRef.current;
    if (box && box.value !== box.defaultValue) handleQueryChange(box.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Read the box once, on mount
  }, []);

  const handleTypeChange = (type: string) => {
    trackEvent(GA_EVENT.listingFilter, { listing_id: "site_search", filter_type: "content_type" });
    setSearchState(prev => ({ ...prev, type }));
  };

  const handleCategoryChange = (category: string) => {
    trackEvent(GA_EVENT.listingFilter, { listing_id: "site_search", filter_type: "category" });
    setSearchState(prev => ({ ...prev, category }));
  };

  const clearSearch = () => {
    cancelActiveSearch();
    setSearchState(prev => ({
      ...prev,
      query: "",
      type: "all",
      category: "all",
      results: [],
      isLoading: false,
      hasSearched: false,
      error: false,
      totalResults: 0,
      searchTime: 0
    }));
    updateURL("", "all", "all");
    // The clear (X) button unmounts the moment the query is empty; move focus
    // back to the input so keyboard/screen-reader users aren't dropped to <body>.
    inputRef.current?.focus();
  };

  const clearFilters = () => {
    setSearchState(prev => ({
      ...prev,
      type: "all",
      category: "all"
    }));
    inputRef.current?.focus();
  };

  // An answer from memory has no "Searching…" before it, so the same count twice in a row is
  // said again here.
  const [status, say] = useStatusLine();
  const { results, isLoading, error, hasSearched, totalResults, query } = searchState;
  useEffect(() => {
    say(
      isLoading
        ? "Searching…"
        : error
          ? "Search isn't answering right now, so try again in a moment."
          : !hasSearched
            ? ""
            : totalResults === 0
              ? `No results found${query ? ` for ${query}` : ""}`
              : `${totalResults} result${totalResults === 1 ? "" : "s"} found`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Once for each answer, and not for each letter typed
  }, [results, isLoading, error, hasSearched]);

  const filterActive = showFilters || searchState.type !== "all" || searchState.category !== "all";

  return (
    <div style={{ display: "grid", gap: "var(--c97-sp-4)" }}>
      {/* Search Bar */}
      <div style={{ display: "grid", gap: "var(--c97-sp-2)" }}>
        <label className="c97-kicker" htmlFor="site-search-input">
          Search content
        </label>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "var(--c97-sp-2)",
          }}
        >
          <div
            style={{
              position: "relative",
              flex: "1 1 16rem",
              minWidth: 0,
              display: "flex",
              alignItems: "center",
            }}
          >
            <Search
              className="h-5 w-5"
              style={{
                position: "absolute",
                left: "var(--c97-sp-2)",
                color: "var(--c97-label)",
                pointerEvents: "none",
              }}
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              id="site-search-input"
              type="text"
              value={searchState.query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Search writing, projects, and tools…"
              aria-label="Search content"
              aria-controls="search-results"
              className="c97-field"
              style={{
                paddingLeft: "calc(var(--c97-sp-2) * 2 + 1.25rem)",
                paddingRight: searchState.query ? "calc(var(--c97-sp-2) + 48px)" : undefined,
              }}
            />
            {searchState.query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="c97-btn-ghost"
                style={{
                  position: "absolute",
                  right: 0,
                  minWidth: 48,
                  justifyContent: "center",
                  textDecoration: "none",
                }}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-label={showFilters ? "Hide filters" : "Show filters"}
            aria-expanded={showFilters}
            aria-controls="search-filters"
            className="c97-btn-ghost"
            style={{
              gap: "var(--c97-sp-1)",
              color: filterActive ? "var(--c97-ink)" : undefined,
            }}
          >
            <Funnel className="h-4 w-4" aria-hidden="true" />
            {showFilters ? "Hide filters" : "Show filters"}
          </button>
        </div>

        {/* Filters */}
        {showFilters && (
          <div id="search-filters">
            <SearchFilters
              type={searchState.type}
              category={searchState.category}
              onTypeChange={handleTypeChange}
              onCategoryChange={handleCategoryChange}
              onClearFilters={clearFilters}
            />
          </div>
        )}

        {/* Active Filters Display */}
        {(searchState.type !== 'all' || searchState.category !== 'all') && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "var(--c97-sp-1)",
            }}
          >
            <span className="c97-kicker">Active filters:</span>
            {searchState.type !== 'all' && (
              <span className="c97-chip">Type: {filterLabel(contentTypes, searchState.type)}</span>
            )}
            {searchState.category !== 'all' && (
              <span className="c97-chip">Category: {filterLabel(categories, searchState.category)}</span>
            )}
            <button type="button" onClick={clearFilters} className="c97-btn-ghost">
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Politely announce loading / result-count / empty states to assistive tech. */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {status}
      </div>

      {/* Search Results. A screen tall while they load, so the sections under them
          start out of view and the answer doesn't push those down. */}
      <div id="search-results" style={searchState.isLoading ? { minHeight: "100vh" } : undefined}>
        {searchState.error && !searchState.isLoading ? (
          <div className="c97-panel" style={{ display: "grid", gap: "var(--c97-sp-2)", justifyItems: "start" }}>
            <p className="c97-prose">Search isn&apos;t answering right now, so try again in a moment.</p>
            <button
              type="button"
              className="c97-btn-ghost"
              onClick={() => {
                // The button goes as the search starts again, so its focus moves up to the field.
                inputRef.current?.focus();
                performSearch(searchState.query, searchState.type, searchState.category);
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <SearchResults
            query={searchState.query}
            results={searchState.results}
            isLoading={searchState.isLoading}
            hasSearched={searchState.hasSearched}
            totalResults={searchState.totalResults}
            searchTime={searchState.searchTime}
          />
        )}
      </div>

      {/* Search Tips. The topic chips above the field already run example
          searches, so this lists coverage only. */}
      {!searchState.hasSearched && !searchState.query && (
        <div className="c97-panel">
          <p className="c97-kicker">Search tips</p>
          <h2 className="c97-serif c97-h3" style={{ marginTop: "var(--c97-sp-2)" }}>
            What you can search for
          </h2>
          <ul className="c97-list" style={{ marginTop: "var(--c97-sp-2)" }}>
            <li>Writing on product strategy and analytics</li>
            <li>Case studies and project details</li>
            <li>Fantasy football rankings and analysis</li>
            <li>Investment and fintech tools</li>
            <li>Sports dashboards</li>
          </ul>
        </div>
      )}
    </div>
  );
}
