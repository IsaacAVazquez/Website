"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  MBAJob,
  MBAJobsApiResponse,
  MBAJobsFetchError,
  MBAJobsSourceStatus,
} from "@/types/mba-jobs";
import {
  useLocalStoragePersistenceStatus,
  useLocalStorageString,
} from "@/hooks/useLocalStorageString";
import {
  readBrowserStorageString,
  writeBrowserStorageJson,
  type PersistenceStatus,
} from "@/lib/browserStorage";
import { MBA_COMPANIES } from "@/constants/mba-companies";

// ---------------------------------------------------------------------------
// Storage keys
// ---------------------------------------------------------------------------

const SEEN_IDS_KEY = "mba_seen_job_ids_v1";
const WATCHED_KEY = "mba_watched_companies_v2";

const POLL_INTERVAL_MS = 30 * 60 * 1_000; // 30 minutes
const DEDUPE_WINDOW_MS = 2_000;
const RETRY_AFTER_503_MS = 10_000;
const MAX_SEEN_IDS = 500;

// ---------------------------------------------------------------------------
// Default watched companies (all non-manual)
// ---------------------------------------------------------------------------

const DEFAULT_WATCHED_IDS = new Set<string>(
  MBA_COMPANIES.filter((c) => c.atsType !== "manual").map((c) => c.id)
);

const KNOWN_COMPANY_IDS = new Set<string>(MBA_COMPANIES.map((c) => c.id));

// ---------------------------------------------------------------------------
// localStorage helpers
// ---------------------------------------------------------------------------

function safeParseStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

// Every id still in the feed is kept, since the feed runs to thousands of
// roles and a cap on the whole list would leave most of them new for good.
// Only ids that have left the feed are trimmed, and a null feed (the browser's
// own fetch has not landed) trims nothing.
// ponytail: a company switched off takes its roles out of the feed, so they
// count against the cap too and can read as new again when it comes back.
// Trim against the unfiltered feed if that turns up.
function saveSeenIds(ids: Set<string>, feed: MBAJob[] | null) {
  if (typeof window === "undefined") return;
  const all = Array.from(ids);
  if (!feed) {
    writeBrowserStorageJson(SEEN_IDS_KEY, all);
    return;
  }
  const feedIds = new Set(feed.map((job) => job.id));
  const offFeed = all.filter((id) => !feedIds.has(id)).slice(-MAX_SEEN_IDS);
  writeBrowserStorageJson(
    SEEN_IDS_KEY,
    offFeed.concat(all.filter((id) => feedIds.has(id)))
  );
}

function loadWatchedCompanies(): Set<string> {
  if (typeof window === "undefined") return new Set(DEFAULT_WATCHED_IDS);
  const raw = readBrowserStorageString(WATCHED_KEY).value;
  if (!raw) return new Set(DEFAULT_WATCHED_IDS);
  const parsed = safeParseStringArray(raw);
  // Drop ids that no longer exist in MBA_COMPANIES: the API rejects unknown
  // ids with a 400, so replaying a stale persisted id would break every
  // fetch. The persisted value self-repairs on the next save.
  return new Set(parsed.filter((id) => KNOWN_COMPANY_IDS.has(id)));
}

function saveWatchedCompanies(ids: Set<string>) {
  if (typeof window === "undefined") return;
  writeBrowserStorageJson(WATCHED_KEY, Array.from(ids));
}

// The API's 503 outage payload is a full MBAJobsApiResponse whose errors and
// sourceStatuses explain which boards failed. Recover that detail from a
// non-ok response so the source health panel can still render it; return
// null for anything unstructured (non-JSON, plain error bodies).
async function parseOutageBody(
  res: Response
): Promise<Pick<MBAJobsApiResponse, "errors" | "sourceStatuses"> | null> {
  try {
    const body = (await res.json()) as Partial<MBAJobsApiResponse> | null;
    if (body && Array.isArray(body.errors) && Array.isArray(body.sourceStatuses)) {
      return { errors: body.errors, sourceStatuses: body.sourceStatuses };
    }
  } catch {
    // Non-JSON body; fall through to the generic error path.
  }
  return null;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

interface UseMBAJobsResult {
  jobs: MBAJob[];
  isLoading: boolean;
  /** True once the browser's own fetch has replaced the server-rendered slice. */
  hasFetched: boolean;
  error: string | null;
  fetchErrors: MBAJobsFetchError[];
  sourceStatuses: MBAJobsSourceStatus[];
  lastFetchedAt: Date | null;
  seenIds: Set<string>;
  watchedCompanyIds: Set<string>;
  notificationPermission: NotificationPermission | "unsupported";
  /** Whether the seen roles and the watched companies outlast this page. */
  storageStatus: PersistenceStatus;
  newJobCount: number;
  markJobSeen: (id: string) => void;
  markAllSeen: () => void;
  toggleCompany: (id: string) => void;
  setAllCompanies: (enabled: boolean) => void;
  requestNotificationPermission: () => Promise<void>;
  refresh: () => void;
}

interface UseMBAJobsOptions {
  externalLeads?: boolean;
  initialData?: MBAJobsApiResponse;
}

export function useMBAJobs(options: UseMBAJobsOptions = {}): UseMBAJobsResult {
  const externalLeadsEnabled = options.externalLeads === true;
  const initialData = options.initialData;
  // ── Seen IDs (external store for cross-tab sync) ───────────────────────
  const rawSeenSnapshot = useLocalStorageString(SEEN_IDS_KEY, "[]");
  const seenIds = useMemo<Set<string>>(
    () => new Set(safeParseStringArray(rawSeenSnapshot)),
    [rawSeenSnapshot]
  );
  // Use a ref so fetchJobs doesn't depend on seenIds (avoids restarting poll)
  const seenIdsRef = useRef(seenIds);
  useEffect(() => {
    seenIdsRef.current = seenIds;
  }, [seenIds]);

  // ── Watched companies ──────────────────────────────────────────────────
  // Start on the default set on both the server and the first client render
  // so hydration matches. The saved set is restored in an effect after mount.
  const [watchedCompanyIds, setWatchedCompanyIds] = useState<Set<string>>(
    () => new Set(DEFAULT_WATCHED_IDS)
  );
  // Use a ref so fetchJobs can read latest watched without re-triggering
  const watchedRef = useRef(watchedCompanyIds);
  useEffect(() => {
    watchedRef.current = watchedCompanyIds;
  }, [watchedCompanyIds]);
  // Declared after the ref sync above and before the initial fetch below, so
  // that fetch already asks for the saved set. The set is kept so the
  // watched-change effect can tell it from a toggle and skip a second fetch.
  const restoredWatchedRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const saved = loadWatchedCompanies();
    const current = watchedRef.current;
    if (saved.size === current.size && Array.from(saved).every((id) => current.has(id))) return;
    restoredWatchedRef.current = saved;
    watchedRef.current = saved;
    setWatchedCompanyIds(saved);
  }, []);
  const externalLeadsRef = useRef(externalLeadsEnabled);
  useEffect(() => {
    externalLeadsRef.current = externalLeadsEnabled;
  }, [externalLeadsEnabled]);

  const seenStatus = useLocalStoragePersistenceStatus(SEEN_IDS_KEY);
  const watchedStatus = useLocalStoragePersistenceStatus(WATCHED_KEY);

  // ── Notification permission ────────────────────────────────────────────
  // Always start "unsupported" on both server and first client render so
  // hydration matches; resolve the real permission in an effect after mount.
  // Reading window.Notification synchronously in the initializer caused
  // the bell to render conditionally in different positions across server
  // and client, triggering a hydration mismatch around NotificationBell.
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Resolve real Notification permission after mount to avoid SSR hydration mismatch (see comment above)
    setNotificationPermission(Notification.permission);
  }, []);

  // ── Fetch state ────────────────────────────────────────────────────────
  const [jobs, setJobs] = useState<MBAJob[]>(initialData?.jobs ?? []);
  const [isLoading, setIsLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [fetchErrors, setFetchErrors] = useState<MBAJobsFetchError[]>(
    initialData?.errors ?? []
  );
  const [sourceStatuses, setSourceStatuses] = useState<MBAJobsSourceStatus[]>(
    initialData?.sourceStatuses ?? []
  );
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(
    initialData?.fetchedAt ? new Date(initialData.fetchedAt) : null
  );
  // False until the browser's own fetch lands. The server-rendered
  // `initialData` is a short prefix of the feed, so any count taken from it
  // (roles tracked, matches, new since last visit) is a count of the slice.
  const [hasFetched, setHasFetched] = useState(false);

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const lastRefreshAtRef = useRef(0);
  // Empty until the browser's own fetch lands. Seeded from the server's first
  // page, every role past that slice would count as new on each visit.
  const prevJobIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // ── Notification helper ────────────────────────────────────────────────
  const fireNotification = useCallback((count: number, sample?: MBAJob) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    const title =
      count === 1
        ? `New MBA role at ${sample?.companyName ?? "a tracked company"}`
        : `${count} new MBA roles found`;
    const body = sample?.title ?? "Open the tracker to review new postings.";
    try {
      new Notification(title, { body, icon: "/favicon.png" });
    } catch {
      // Notification constructor may throw in certain browser contexts
    }
  }, []);

  // ── Core fetch ─────────────────────────────────────────────────────────
  const fetchJobs = useCallback(
    async (opts?: { dedupe?: boolean; showLoading?: boolean }) => {
      const now = Date.now();
      if (opts?.dedupe && now - lastRefreshAtRef.current < DEDUPE_WINDOW_MS)
        return;
      lastRefreshAtRef.current = now;

      const requestId = ++requestIdRef.current;
      if (opts?.showLoading !== false) {
        setIsLoading(true);
        setError(null);
      }

      const params = new URLSearchParams({
        companies: Array.from(watchedRef.current).join(","),
      });
      if (externalLeadsRef.current) {
        params.set("external", "on");
      }
      const url = `/api/mba-jobs?${params.toString()}`;

      // A fetch that never reached the server throws a TypeError whose message is the
      // browser's own, so only the request itself is reworded and a TypeError from
      // reading the response keeps its own message.
      const request = () =>
        fetch(url).catch((cause) => {
          throw cause instanceof TypeError
            ? new Error("The job feed could not be reached. Check your connection and try again.")
            : cause;
        });

      try {
        let res = await request();
        // A cold server answers 503 while its first refresh is still running,
        // and the next poll is 30 minutes away, so try once more.
        if (res.status === 503) {
          await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_503_MS));
          if (!isMountedRef.current || requestIdRef.current !== requestId) return;
          res = await request();
        }
        if (!res.ok) {
          const outage = await parseOutageBody(res);
          if (
            outage &&
            isMountedRef.current &&
            requestIdRef.current === requestId
          ) {
            setFetchErrors(outage.errors);
            setSourceStatuses(outage.sourceStatuses ?? []);
          }
          // A feed-level error (no company behind it, such as "still
          // refreshing") is the sentence the page should print; a board-level
          // outage already lists its boards in the partial-results banner.
          const feedError = outage?.errors.find((item) => !item.companyId);
          throw new Error(
            feedError?.message
              ? `${feedError.message} (HTTP ${res.status})`
              : `The job boards did not answer (HTTP ${res.status}).`
          );
        }
        const data = (await res.json()) as MBAJobsApiResponse;

        if (!isMountedRef.current || requestIdRef.current !== requestId) return;

        // Detect new jobs (only after the first successful load)
        if (prevJobIdsRef.current.size > 0) {
          const newJobs = data.jobs.filter(
            (j) => !seenIdsRef.current.has(j.id) && !prevJobIdsRef.current.has(j.id)
          );
          if (newJobs.length > 0) {
            fireNotification(newJobs.length, newJobs[0]);
          }
        }
        prevJobIdsRef.current = new Set(data.jobs.map((j) => j.id));

        setJobs(data.jobs);
        setFetchErrors(data.errors ?? []);
        setSourceStatuses(data.sourceStatuses ?? []);
        setLastFetchedAt(new Date(data.fetchedAt));
        setHasFetched(true);
        setError(null);
      } catch (err) {
        if (!isMountedRef.current || requestIdRef.current !== requestId) return;
        setError((err as Error)?.message ?? "Failed to load jobs.");
      } finally {
        if (isMountedRef.current && requestIdRef.current === requestId) {
          setIsLoading(false);
        }
      }
    },
    [fireNotification]
  );

  // ── Initial fetch ──────────────────────────────────────────────────────
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- One-shot mount-time fetch; fetchJobs internally manages loading/error state
    fetchJobs({ showLoading: !initialData });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Polling + visibility-aware refresh ────────────────────────────────
  useEffect(() => {
    const refreshOnResume = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      fetchJobs({ dedupe: true, showLoading: false });
    };

    const intervalId = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      fetchJobs({ dedupe: true, showLoading: false });
    }, POLL_INTERVAL_MS);

    document.addEventListener("visibilitychange", refreshOnResume);
    window.addEventListener("focus", refreshOnResume);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshOnResume);
      window.removeEventListener("focus", refreshOnResume);
    };
  }, [fetchJobs]);

  // ── Re-fetch when watched companies change ─────────────────────────────
  // (but not on mount or for the restored set, initial fetch handles both)
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (watchedCompanyIds === restoredWatchedRef.current) return;
    fetchJobs({ showLoading: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedCompanyIds]);

  // ── Re-fetch when external lead mode changes ──────────────────────────
  const isFirstExternalRender = useRef(true);
  useEffect(() => {
    if (isFirstExternalRender.current) {
      isFirstExternalRender.current = false;
      return;
    }
    fetchJobs({ showLoading: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalLeadsEnabled]);

  // ── Derived ────────────────────────────────────────────────────────────
  const newJobCount = useMemo(
    () => jobs.filter((j) => !seenIds.has(j.id)).length,
    [jobs, seenIds]
  );

  // ── Actions ────────────────────────────────────────────────────────────
  // Until the browser's fetch lands, `jobs` is the server's first page and
  // says nothing about which seen ids have left the feed.
  const feed = hasFetched ? jobs : null;

  function markJobSeen(id: string) {
    // Cards call this on every hover and focus, so a seen id writes nothing,
    // unless the browser refused the last write and the list is still unsaved.
    if (seenIds.has(id) && seenStatus === "persistent") return;
    const next = new Set(Array.from(seenIds).concat(id));
    saveSeenIds(next, feed);
  }

  function markAllSeen() {
    const next = new Set(Array.from(seenIds).concat(jobs.map((j) => j.id)));
    saveSeenIds(next, feed);
  }

  function toggleCompany(id: string) {
    setWatchedCompanyIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      saveWatchedCompanies(next);
      return next;
    });
  }

  function setAllCompanies(enabled: boolean) {
    const next = enabled ? new Set(DEFAULT_WATCHED_IDS) : new Set<string>();
    saveWatchedCompanies(next);
    setWatchedCompanyIds(next);
  }

  async function requestNotificationPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
  }

  return {
    jobs,
    isLoading,
    hasFetched,
    error,
    fetchErrors,
    sourceStatuses,
    lastFetchedAt,
    seenIds,
    watchedCompanyIds,
    notificationPermission,
    storageStatus: seenStatus === "persistent" ? watchedStatus : seenStatus,
    newJobCount,
    markJobSeen,
    markAllSeen,
    toggleCompany,
    setAllCompanies,
    requestNotificationPermission,
    refresh: () => fetchJobs({ dedupe: false, showLoading: true }),
  };
}
