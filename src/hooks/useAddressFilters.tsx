"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { buildHref } from "@/lib/searchParams";

/** Says when the address's query has changed, however it changed. Prints nothing. */
function QueryWatcher({ onChange }: { onChange: () => void }) {
  const query = useSearchParams().toString();
  // The first read swaps the whole list for the filtered one. After a reload
  // the browser has already put the scroll back, and its scroll anchoring would
  // follow the old rows away from that place, so it sits out the swap.
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.overflowAnchor = "none";
    const release = window.setTimeout(() => { style.overflowAnchor = ""; }, 100);
    return () => {
      window.clearTimeout(release);
      style.overflowAnchor = "";
    };
  }, []);
  useLayoutEffect(() => onChange(), [query, onChange]);
  return null;
}

/**
 * A page's filters, kept in its address so Back, a reload, and a shared link
 * bring them back. Every write replaces the current history entry.
 *
 * It is for a page built once for every visitor. The server and the first
 * render see no query, so the HTML holds the whole list, and `watcher` reads
 * the address right after. The page has to render `watcher`, which sits in its
 * own Suspense boundary because useSearchParams would otherwise take everything
 * up to the nearest one out of the HTML.
 *
 * Search text goes in `q` once typing has paused, or when the field loses
 * focus, since a write that lands during a navigation cancels it. `archive` is
 * whether a folded list is open, and any other change folds it again.
 */
export function useAddressFilters(defaults: Record<string, string>) {
  const route = usePathname();
  const [search, setSearch] = useState("");
  const [typed, setTyped] = useState<string | null>(null);

  const next = useCallback(
    (route: string, from: string, patch: Record<string, string | null>) =>
      buildHref(
        route,
        { archive: null, ...(typed !== null && { q: typed || null }), ...patch },
        defaults,
        new URLSearchParams(from),
      ),
    [defaults, typed],
  );

  const readAddress = useCallback(() => setSearch(window.location.search), []);

  const change = useCallback(
    (patch: Record<string, string | null>) => {
      const { pathname, search: current } = window.location;
      // Back moves the address at once, and this page can stay on screen until the one before it arrives.
      if (pathname !== route) return;
      const href = next(pathname, current, patch);
      if (href !== pathname + current) window.history.replaceState(null, "", href);
      setTyped(null);
      setSearch(window.location.search);
    },
    [next, route],
  );

  useEffect(() => {
    if (typed === null) return;
    const pause = window.setTimeout(() => change({}), 250);
    return () => window.clearTimeout(pause);
  }, [typed, change]);

  return {
    params: useMemo(
      () => new URLSearchParams(typed === null ? search : next("", search, {})),
      [next, search, typed],
    ),
    change,
    type: setTyped,
    /** For the search field's onBlur. */
    settle: () => {
      if (typed !== null) change({});
    },
    watcher: (
      <Suspense fallback={null}>
        <QueryWatcher onChange={readAddress} />
      </Suspense>
    ),
  };
}
