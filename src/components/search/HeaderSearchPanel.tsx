"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X } from "@/components/ui/ServerIcons";
import { useDebounce } from "@/hooks/useDebounce";
import { useModal } from "@/hooks/useModal";
import { trackNavigationClick } from "@/lib/analytics";
import type { SearchResult } from "./SearchInterface";
import { fetchSearch, SEARCH_TYPE_LABELS } from "./searchApi";

interface HeaderSearchPanelProps {
  /** Called to dismiss the panel. The panel is mounted only while open, so the
   *  parent controls visibility by conditionally rendering this component. */
  onClose: () => void;
}

const RESULT_LIMIT = 6;

/** The panel cuts off anything past its edge, so its controls draw the focus ring inside themselves. */
const RING_INSIDE = { outlineOffset: "-3px" };

const STATUS_STYLE = {
  padding: "var(--c97-sp-3) var(--c97-sp-2)",
  color: "var(--c97-ink-2)",
} as const;

/**
 * The in-header search dropdown. Typing runs a debounced query against
 * /api/search and shows the top results inline; Enter (or "View all results")
 * hands off to the dedicated /search page, which remains the full-results
 * fallback. Opened by the header's Search button, Ctrl+K, and Cmd+K.
 */
export function HeaderSearchPanel({ onClose }: HeaderSearchPanelProps) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const debouncedQuery = useDebounce(query.trim(), 220);
  const hasQuery = query.trim().length > 0;

  useModal(panelRef, true, onClose, { initialFocusRef: inputRef, lockScroll: false });

  // Fetch logic lives in a callback so the effect body only invokes it (keeps
  // the data-fetch setState out of the effect body itself).
  const runSearch = useCallback(async (term: string, signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchSearch(
        new URLSearchParams({ q: term, limit: String(RESULT_LIMIT) }),
        signal
      );
      if (signal.aborted) return;
      setResults(data.results);
      setTotal(data.total);
      setActiveIndex(-1);
    } catch (error) {
      if (!signal.aborted && (error as { name?: string })?.name !== "AbortError") {
        setResults([]);
        setTotal(0);
        setError(true);
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasQuery || debouncedQuery !== query.trim()) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Debounced search on query change; runSearch updates loading/results state internally
    runSearch(debouncedQuery, controller.signal);
    return () => controller.abort();
  }, [hasQuery, debouncedQuery, query, runSearch]);

  const allResultsHref = useMemo(
    () => (hasQuery ? `/search?q=${encodeURIComponent(query.trim())}` : "/search"),
    [hasQuery, query]
  );

  // Closing puts the page back where it was, so picking the page that is already open goes to its top.
  const closeOn = useCallback(
    (url: string) => {
      onClose();
      if (url.split("?")[0] === window.location.pathname) window.scrollTo({ top: 0, behavior: "instant" });
    },
    [onClose]
  );

  const goToAllResults = useCallback(() => {
    trackNavigationClick({
      link_text: "View all results",
      // The href holds the typed query, which /privacy says no event carries.
      link_url: "/search",
      nav_location: "header_search_view_all",
    });
    router.push(allResultsHref);
    closeOn(allResultsHref);
  }, [allResultsHref, closeOn, router]);

  const goToResult = useCallback(
    (result: SearchResult) => {
      trackNavigationClick({
        link_text: result.title,
        link_url: result.url,
        nav_location: "header_search_result",
      });
      router.push(result.url);
      closeOn(result.url);
    },
    [closeOn, router]
  );

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    setQuery(next);
    setResults([]);
    setTotal(0);
    setActiveIndex(-1);
    setError(false);
    setLoading(Boolean(next.trim()));
  };

  // Focus stays in the input, so the browser never scrolls to the option itself.
  const moveTo = (index: number) => {
    setActiveIndex(index);
    document.getElementById(`${listboxId}-option-${index}`)?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveTo(results.length ? (activeIndex + 1) % results.length : -1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      // From nothing selected (-1), Up goes to the last result.
      moveTo((activeIndex <= 0 ? results.length : activeIndex) - 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (activeIndex >= 0 && results[activeIndex]) {
        goToResult(results[activeIndex]);
      } else if (hasQuery) {
        goToAllResults();
      }
    }
  };

  return (
    <div className="absolute inset-x-0 top-full z-[var(--c97-z-tray)]">
      {/* Click-catcher closes the panel; the panel sits above it. */}
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 -z-10 cursor-default bg-[var(--c97-overlay)]"
      />
      <div className="c97-shell c97-frame">
        <div
          ref={panelRef}
          data-c97-surface="paper"
          className="c97-offset overflow-hidden border"
          role="dialog"
          aria-modal="true"
          aria-label="Site search"
          style={{ borderColor: "var(--c97-rule)", marginTop: "var(--c97-sp-1)" }}
        >
          <div
            className="flex items-center border-b"
            style={{
              borderColor: "var(--c97-rule)",
              gap: "var(--c97-sp-1)",
              paddingInline: "var(--c97-sp-2)",
            }}
          >
            <Search className="h-4 w-4 shrink-0 text-[var(--c97-ink-2)]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={onChange}
              onKeyDown={onKeyDown}
              placeholder="Search projects, writing, tools…"
              aria-label="Search the site"
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={listboxId}
              aria-activedescendant={
                activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
              }
              aria-autocomplete="list"
              autoComplete="off"
              className="min-h-[48px] w-full bg-transparent text-base outline-none placeholder:text-[var(--c97-ink-2)]"
              style={{
                ...RING_INSIDE,
                color: "var(--c97-ink)",
                paddingBlock: "var(--c97-sp-2)",
                // Room for the ring beside the text, which stays where it was.
                paddingInline: "var(--c97-sp-0)",
                marginInline: "calc(-1 * var(--c97-sp-0))",
              }}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center transition-colors hover:bg-[var(--c97-field)]"
              style={{ ...RING_INSIDE, color: "var(--c97-ink-2)" }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="max-h-[60dvh] overflow-y-auto overscroll-contain">
            {/* One live region that stays mounted, since a region inserted
                with its text already in it is not announced reliably. */}
            <div role="status">
              {hasQuery && loading && results.length === 0 && (
                <p className="text-sm" style={STATUS_STYLE}>
                  Searching…
                </p>
              )}

              {hasQuery && !loading && error && (
                <p className="text-sm" style={STATUS_STYLE}>
                  Search isn&apos;t answering right now, so try again in a moment.
                </p>
              )}

              {hasQuery && !loading && !error && results.length === 0 && (
                <p className="text-sm" style={{ ...STATUS_STYLE, overflowWrap: "anywhere" }}>
                  No results for “{debouncedQuery}”.
                </p>
              )}
            </div>

            {!hasQuery && (
              <p className="text-sm" style={STATUS_STYLE}>
                Search projects, writing, and tools. Press Esc to close.
              </p>
            )}

            {results.length > 0 && (
              <ul
                id={listboxId}
                role="listbox"
                aria-label="Search results"
              >
                {results.map((result, index) => (
                  // The anchor is the option, so a result is one control. Arrow
                  // keys and Enter reach it from the input, and it stays out of
                  // the Tab order so the panel has a single keyboard path.
                  <li key={result.id} role="presentation">
                    <Link
                      href={result.url}
                      role="option"
                      id={`${listboxId}-option-${index}`}
                      aria-selected={index === activeIndex}
                      tabIndex={-1}
                      onClick={(event) => {
                        trackNavigationClick({
                          link_text: result.title,
                          link_url: result.url,
                          nav_location: "header_search_result",
                        });
                        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
                          closeOn(result.url);
                        }
                      }}
                      // When the arrow keys scroll the list under a resting pointer,
                      // every engine fires an enter there and Safari's fires a move
                      // too, so only a pointer that has really moved picks.
                      onMouseMove={(event) => {
                        if (event.movementX || event.movementY) setActiveIndex(index);
                      }}
                      // With larger text on a phone the title takes the line under the type.
                      className="flex min-h-touch items-center transition-colors max-[19.99em]:flex-wrap"
                      style={{
                        gap: "var(--c97-sp-2)",
                        padding: "var(--c97-sp-1) var(--c97-sp-2)",
                        background: index === activeIndex ? "var(--c97-accent-soft)" : undefined,
                        boxShadow: index === activeIndex ? "inset 3px 0 0 var(--c97-ink)" : undefined,
                      }}
                    >
                      <span className="c97-chip shrink-0">{SEARCH_TYPE_LABELS[result.type]}</span>
                      <span className="min-w-0 flex-1 max-[19.99em]:basis-full">
                        <span className="block truncate text-sm font-semibold" style={{ color: "var(--c97-ink)" }}>
                          {result.title}
                        </span>
                        {result.category && (
                          <span className="block truncate text-2xs" style={{ color: "var(--c97-ink-2)" }}>
                            {result.category}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {hasQuery && (
              <button
                type="button"
                onClick={goToAllResults}
                className="flex w-full items-center justify-between border-t text-sm font-semibold transition-colors hover:bg-[var(--c97-field)]"
                style={{
                  ...RING_INSIDE,
                  borderColor: "var(--c97-rule)",
                  color: "var(--c97-ink)",
                  padding: "var(--c97-sp-2)",
                }}
              >
                <span>View all results{total > results.length ? ` (${total})` : ""}</span>
                <span className="c97-arrow" aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
