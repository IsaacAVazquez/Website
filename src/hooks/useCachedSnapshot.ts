"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Loads `${basePath}/${id}` whenever the selected id has no snapshot yet and
 * keeps every answer, so going back to an id never refetches. A failed id is
 * asked for again the next time it is selected, or when `retry` is called.
 * `initial` seeds the cache with the snapshot the server already rendered.
 */
export function useCachedSnapshot<T>(
  basePath: string,
  id: string | null,
  initial: { id: string | null; snapshot: T | null },
  fallbackError: string
) {
  const [snapshots, setSnapshots] = useState<Record<string, T>>(() =>
    initial.id && initial.snapshot ? { [initial.id]: initial.snapshot } : {}
  );
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    if (!id || snapshots[id]) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear request flags when nothing is selected or the snapshot is cached
      setLoadingId(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoadingId(id);
    setError(null);

    // The API's own message can name what went wrong. Anything else, such as the
    // browser's "Failed to fetch" or a CDN error page that isn't JSON, is not
    // something to show a visitor, so those get the page's own sentence.
    const load = async () => {
      let payload: (T & { error?: string }) | null = null;
      let loaded = false;
      try {
        const response = await fetch(`${basePath}/${id}`, { signal: controller.signal });
        payload = await response.json();
        loaded = response.ok;
      } catch {
        // Nothing loaded, so the page's sentence prints below.
      }
      if (cancelled) return;
      setLoadingId(null);
      if (loaded && payload) {
        const snapshot = payload;
        setSnapshots((current) => ({ ...current, [id]: snapshot }));
      } else {
        setError(payload?.error || fallbackError);
      }
    };
    void load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [attempt, basePath, fallbackError, id, snapshots]);

  return {
    snapshot: id ? snapshots[id] ?? null : null,
    isLoading: id !== null && loadingId === id,
    error,
    retry,
  };
}
