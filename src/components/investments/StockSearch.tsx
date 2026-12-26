"use client";

import { CircleAlert, Search } from "lucide-react";
import React, {
  useState,
  useId,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useDebounce } from "@/hooks/useDebounce";
import { useIsClient } from "@/hooks/useIsClient";
import { ModernButton } from "@/components/ui/ModernButton";
import { isValidSymbol } from "@/lib/investmentSymbol";
import { getClientInvestmentsIndex } from "@/lib/investmentsClientData";
import { isScoutQuery } from "@/lib/siteDiscoveries";
import type { InvestmentIndexEntry, InvestmentsIndex } from "@/types/investment";

interface Props {
  value: string;
  onChange: (symbol: string) => void;
  label?: string;
}

function normalizeQuery(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreEntry(entry: InvestmentIndexEntry, query: string): number | null {
  const symbol = entry.symbol.toLowerCase();
  const shortName = entry.shortName.toLowerCase();
  const longName = entry.longName.toLowerCase();
  const searchText = entry.searchText.toLowerCase();

  if (symbol === query) return 0;
  if (symbol.startsWith(query)) return 1;
  if (shortName === query || longName === query) return 2;
  if (shortName.startsWith(query) || longName.startsWith(query)) return 3;
  if (query.length >= 2 && searchText.includes(query)) return 4;
  return null;
}

export function StockSearch({ value, onChange, label = "Search stock symbol" }: Props) {
  const searchId = useId();
  const listboxId = `${searchId}-suggestions`;
  const [input, setInput] = useState(value);
  // Follows the prop during render and not from an effect, since an effect
  // would also run on mount and undo the early-typing recovery below.
  const [syncedValue, setSyncedValue] = useState(value);
  // A pick made here comes back as the prop, and by then the field can hold newer typing.
  const [sent, setSent] = useState<string | null>(null);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setSent(null);
    if (value !== sent) setInput(value);
  }
  const [index, setIndex] = useState<InvestmentsIndex | null>(null);
  const [indexFailed, setIndexFailed] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  // Hydration flag: a one-shot setState inside the first passive effect gets
  // dropped after hydration on this tree (React 19.2 + Next 16), which left
  // the portal permanently unrendered.
  const mounted = useIsClient();

  const debouncedInput = useDebounce(input, 200);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadIndex = useCallback(
    () => getClientInvestmentsIndex().then(setIndex, () => setIndexFailed(true)),
    []
  );

  useEffect(() => {
    void loadIndex();
  }, [loadIndex]);

  // The server's box takes typing before React is ready, and React's next
  // render would put its own value back over it. defaultValue is what the
  // server sent, so a difference on mount is text a visitor already typed.
  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box || box.value === box.defaultValue) return;
    setInput(box.value);
    setShowDropdown(document.activeElement === box);
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const listbox = document.getElementById(listboxId);
      const target = e.target as Node;
      const insideInput = containerRef.current?.contains(target) ?? false;
      const insideDropdown = listbox?.contains(target) ?? false;

      if (!insideInput && !insideDropdown) {
        setShowDropdown(false);
      }
    }

    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [listboxId]);

  const normalizedQuery = normalizeQuery(debouncedInput);
  const upperSymbolCandidate = debouncedInput.trim().toUpperCase();
  const hasInput = normalizedQuery.length > 0;
  const entries = useMemo(() => index?.entries ?? [], [index]);

  const suggestions = useMemo(
    () =>
      normalizedQuery.length >= 1 && index
        ? [...entries]
            .map((entry) => ({
              entry,
              score: scoreEntry(entry, normalizedQuery),
            }))
            .filter(
              (item): item is { entry: InvestmentIndexEntry; score: number } =>
                item.score !== null
            )
            .sort((a, b) => {
              if (a.score !== b.score) return a.score - b.score;
              if (a.entry.symbol.length !== b.entry.symbol.length) {
                return a.entry.symbol.length - b.entry.symbol.length;
              }
              return a.entry.symbol.localeCompare(b.entry.symbol);
            })
            .map((item) => item.entry)
            .slice(0, 6)
        : [],
    [entries, index, normalizedQuery]
  );

  const exactSymbolEntry =
    entries.find((entry) => entry.symbol === upperSymbolCandidate) ?? null;

  const isSeededSymbol = !!exactSymbolEntry;

  const shouldShowCuratedOnlyHint =
    hasInput && index !== null && !isSeededSymbol && suggestions.length === 0;

  // Quiet until someone types, so a field nobody has touched says nothing.
  const showMissingList =
    hasInput && index === null && input !== value && !isScoutQuery(debouncedInput);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset highlighted suggestion when the suggestion list changes
    setActiveIndex(suggestions.length > 0 ? 0 : -1);
  }, [suggestions]);

  const activeOptionId =
    showDropdown && activeIndex >= 0
      ? `${searchId}-option-${suggestions[activeIndex]?.symbol}`
      : undefined;

  // Focus stays in the input, so the browser never scrolls to the active option.
  // This moves the list alone. scrollIntoView could move the page too, since on
  // the first focus the list sits in the page for a moment before it's placed.
  useEffect(() => {
    const option = activeOptionId ? document.getElementById(activeOptionId) : null;
    const list = option?.closest("ul");
    if (!option || !list) return;
    const bottom = option.offsetTop + option.offsetHeight;
    list.scrollTop = Math.min(option.offsetTop, Math.max(list.scrollTop, bottom - list.clientHeight));
  }, [activeOptionId, suggestions, dropdownStyle.maxHeight]);

  const updateDropdownPosition = useCallback(() => {
    if (!inputRef.current) return;

    const rect = inputRef.current.getBoundingClientRect();
    const below = Math.max(0, window.innerHeight - rect.bottom - 12);
    const above = Math.max(0, rect.top - 12);
    const openAbove = below < 220 && above > below;

    setDropdownStyle({
      position: "fixed",
      ...(openAbove ? { bottom: Math.round(window.innerHeight - rect.top + 6) } : { top: Math.round(rect.bottom + 6) }),
      left: Math.round(rect.left),
      width: Math.round(rect.width),
      maxHeight: Math.min(360, openAbove ? above : below),
      overflowY: "auto",
      // Above the terminal's sticky cells (z-index 4 at most), below the site overlays (55 and up).
      zIndex: 10,
    });
  }, []);

  useLayoutEffect(() => {
    if (!showDropdown) return;
    updateDropdownPosition();
  }, [showDropdown, suggestions.length, updateDropdownPosition]);

  useEffect(() => {
    if (!showDropdown) return;

    const handleReposition = () => updateDropdownPosition();

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [showDropdown, updateDropdownPosition]);

  function pick(symbol: string) {
    setInput(symbol);
    setSent(symbol);
    setShowDropdown(false);
    onChange(symbol);
  }

  function submit(queryOverride?: string) {
    const candidate = (queryOverride ?? input).trim().toUpperCase();
    // The list trails the field by a moment, so right after typing its rows answer older text.
    const isListCurrent = input === debouncedInput;
    const highlightedSuggestion =
      isListCurrent && activeIndex >= 0 && activeIndex < suggestions.length ? suggestions[activeIndex] : null;
    const exactCandidateEntry =
      entries.find((entry) => entry.symbol === candidate) ?? null;

    if (highlightedSuggestion) {
      pick(highlightedSuggestion.symbol);
      return;
    }

    if (!candidate || !isValidSymbol(candidate) || !exactCandidateEntry) {
      setInput(queryOverride ?? input);
      setShowDropdown(!isListCurrent);
      return;
    }

    pick(candidate);
  }

  // The button goes while the list loads, so focus waits in the field, where
  // the suggestions open once it's there.
  function retryIndex() {
    setIndexFailed(false);
    void loadIndex();
    setShowDropdown(true);
    inputRef.current?.focus();
  }

  // Leaving the field settles it, so it never shows a symbol the page isn't
  // using. A covered ticker is taken and anything else goes back to the last one.
  function handleBlur(e: React.FocusEvent<HTMLInputElement>) {
    if (document.getElementById(listboxId)?.contains(e.relatedTarget)) return;
    setShowDropdown(false);
    // The scout line holds a link, which has to outlive the field's focus.
    if (!index || isScoutQuery(input)) return;

    const candidate = input.trim().toUpperCase();
    if (candidate !== value && entries.some((entry) => entry.symbol === candidate)) {
      pick(candidate);
    } else {
      setSent(null);
      setInput(value);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setShowDropdown(true);
      setActiveIndex((current) => (current + 1) % suggestions.length);
      return;
    }

    if (e.key === "ArrowUp") {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setShowDropdown(true);
      setActiveIndex((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      submit(input);
      return;
    }

    if (e.key === "Escape") {
      setShowDropdown(false);
    }
  }

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <label htmlFor={searchId} className="sr-only">
        {label}
      </label>

      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--c97-label)]"
          style={{ left: "var(--c97-sp-2)" }}
        />

        <input
          ref={inputRef}
          id={searchId}
          name="stock-search"
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => setShowDropdown(true)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder="Search symbol or company…"
          autoComplete="off"
          spellCheck={false}
          className="box-border w-full border-0 border-b border-[var(--c97-ink-2)] bg-[var(--c97-panel)] text-sm text-[var(--c97-ink)] transition placeholder:text-[var(--c97-label)] focus:border-[var(--c97-accent)]" style={{ minHeight: 44, paddingBlock: "var(--c97-sp-1)", paddingLeft: "var(--c97-sp-4)", paddingRight: "var(--c97-sp-2)" }}
          // aria-expanded and aria-activedescendant are only allowed on a combobox, not a plain textbox.
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-expanded={showDropdown && suggestions.length > 0}
        />
      </div>

      {mounted &&
        showDropdown &&
        suggestions.length > 0 &&
        createPortal(
          // Portalled into the page root, not document.body, because the
          // --c97-* tokens only resolve inside it. The contents-only wrapper
          // gives the list paper tokens without painting a box of its own.
          <div data-c97-surface="paper" style={{ display: "contents" }}>
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Symbol suggestions"
              style={dropdownStyle}
              className="m-0 list-none p-0 box-border overflow-hidden border border-[var(--c97-rule)] bg-[var(--c97-panel)]"
            >
            {suggestions.map((entry, indexPosition) => (
              <li key={entry.symbol} role="presentation">
                <button
                  id={`${searchId}-option-${entry.symbol}`}
                  role="option"
                  // The combobox is the one Tab stop, and the arrow keys move through the list.
                  tabIndex={-1}
                  aria-selected={indexPosition === activeIndex}
                  // Keeps focus in the input so its blur can't close the list before the click lands.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(entry.symbol)}
                  style={{
                    paddingInline: "var(--c97-sp-1)",
                    paddingBlock: "var(--c97-sp-1)",
                    // The tint is at most 1.34 to 1 against the rest, so a bar marks it too.
                    boxShadow: indexPosition === activeIndex ? "inset 3px 0 0 var(--c97-ink)" : undefined,
                  }}
                  className={`flex min-h-[52px] w-full flex-col items-start justify-center text-left text-sm transition ${
                    indexPosition === activeIndex
                      ? "bg-[color-mix(in_srgb,var(--c97-accent)_14%,var(--c97-panel))] text-[var(--c97-ink)]"
                      : "text-[var(--c97-ink)] hover:bg-[color-mix(in_srgb,var(--c97-ink)_6%,var(--c97-panel))]"
                  }`}
                >
                  <span className="font-semibold">{entry.symbol}</span>
                  <span className="text-xs text-[var(--c97-ink-2)]">
                    {entry.longName !== entry.symbol ? entry.longName : entry.shortName}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          </div>,
          // A route that paints its own palette marks its root, so the list
          // inherits that palette; everywhere else it portals to the page.
          document.querySelector("[data-stock-search-portal]") ?? document.querySelector(".c97-page") ?? document.body
        )}

      {isScoutQuery(debouncedInput) ? (
        // A novelty line, listed in docs/EASTER_EGGS.md. It never reaches
        // onChange, so no symbol is selected and nothing is priced.
        <p className="text-xs text-[var(--c97-ink-2)]" style={{ marginTop: "var(--c97-sp-0)" }}>
          ISAAC isn&apos;t listed on any exchange, so there&apos;s no quote to pull. The closest thing I have to
          investor relations is the{" "}
          <Link href="/contact" className="c97-link">
            contact page
          </Link>
          .
        </p>
      ) : shouldShowCuratedOnlyHint && (
        <p className="flex items-center text-xs text-[var(--c97-warning)]" style={{ gap: "var(--c97-sp-0)", marginTop: "var(--c97-sp-0)" }}>
          <CircleAlert size={13} />
          <span>
            My data covers a curated set of tickers only, so pick one from the suggestions.
          </span>
        </p>
      )}

      <div role="status">
        {showMissingList ? (
          <div
            className="flex flex-wrap items-center text-xs text-[var(--c97-ink-2)]"
            style={{ gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-0)" }}
          >
            <span>{indexFailed ? "The symbol list didn't load." : "Loading the symbol list…"}</span>
            {indexFailed ? (
              <ModernButton type="button" variant="outline" size="sm" onClick={retryIndex}>
                Try again
              </ModernButton>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
