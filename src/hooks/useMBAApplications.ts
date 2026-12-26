"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useLocalStoragePersistenceStatus,
  useLocalStorageString,
} from "@/hooks/useLocalStorageString";
import { readBrowserStorageString } from "@/lib/browserStorage";
import {
  buildMBAApplicationsCsv,
  buildMBAApplicationsExport,
  createManualMBAApplication,
  createMBAApplicationFromJob,
  findApplicationForJob,
  getMBAJobSource,
  loadMBAApplications,
  MBA_APPLICATIONS_STORAGE_KEY,
  mergeMBAApplications,
  parseMBAApplications,
  parseMBAJobCandidates,
  saveMBAApplications,
  updateMBAApplicationStatus,
  type MBAApplicationDraft,
} from "@/lib/mba-applications";
import type {
  MBAApplicationJobSnapshot,
  MBAApplicationPriority,
  MBAApplicationStatus,
  MBACandidateTriage,
  MBAJob,
  MBAJobCandidate,
  MBATrackedApplication,
} from "@/types/mba-jobs";

type MBAApplicationUpdate = Partial<
  Pick<
    MBATrackedApplication,
    | "status"
    | "priority"
    | "notes"
    | "contact"
    | "sourceUrl"
    | "followUpDate"
    | "deadline"
    | "fit"
    | "appliedVia"
    | "materialsDir"
    | "interviewRounds"
    | "facts"
  >
> & {
  jobSnapshot?: Partial<
    Pick<
      MBAApplicationJobSnapshot,
      "companyName" | "title" | "location" | "department" | "applyUrl"
    >
  >;
};

/**
 * The applications the browser itself holds. A refused save leaves that copy as
 * it was, while the shared reader answers from memory.
 */
function readSavedApplications(): MBATrackedApplication[] {
  try {
    return parseMBAApplications(window.localStorage.getItem(MBA_APPLICATIONS_STORAGE_KEY));
  } catch {
    // Blocked storage holds nothing.
    return [];
  }
}

// Removed here and still in the browser's copy, because the save was refused.
const unsavedRemovals = new Set<string>();

function commitApplications(updater: (current: MBATrackedApplication[]) => MBATrackedApplication[]) {
  const { value, persistenceStatus } = readBrowserStorageString(MBA_APPLICATIONS_STORAGE_KEY);
  const current = parseMBAApplications(value);
  let next = updater(current);
  const nextIds = new Set(next.map((application) => application.id));
  for (const { id } of current) if (!nextIds.has(id)) unsavedRemovals.add(id);
  if (persistenceStatus === "memory-only") {
    // Another tab can have saved since the refusal, so its applications are kept.
    const saved = readSavedApplications().filter(({ id }) => !unsavedRemovals.has(id));
    next = mergeMBAApplications(next, saved);
  }
  if (saveMBAApplications(next)) unsavedRemovals.clear();
  return next;
}

function visibleApplication(application: MBATrackedApplication) {
  return application.status !== "archived";
}

export function useMBAApplications() {
  const storedSnapshot = useLocalStorageString(MBA_APPLICATIONS_STORAGE_KEY, "[]");
  const { state: privateSync, flush: flushPrivateSync } = usePrivatePipelineSync(storedSnapshot);

  const applications = useMemo(
    () => parseMBAApplications(storedSnapshot),
    [storedSnapshot]
  );
  const activeApplications = useMemo(
    () => applications.filter(visibleApplication),
    [applications]
  );
  const storageStatus = useLocalStoragePersistenceStatus(MBA_APPLICATIONS_STORAGE_KEY);
  // The applications a reload would lose or take back to an earlier version.
  const unsavedIds = useMemo(() => {
    if (storageStatus === "persistent") return new Set<string>();
    const saved = new Map(readSavedApplications().map(({ id, updatedAt }) => [id, updatedAt]));
    return new Set(
      applications
        .filter((application) => saved.get(application.id) !== application.updatedAt)
        .map((application) => application.id)
    );
  }, [applications, storageStatus]);

  const getApplicationForJob = useCallback(
    (job: MBAJob) => findApplicationForJob(applications, job),
    [applications]
  );

  const trackJob = useCallback(
    (job: MBAJob, status: MBAApplicationStatus = "saved") => {
      let tracked: MBATrackedApplication | null = null;
      commitApplications((current) => {
        const now = new Date();
        const existing = findApplicationForJob(current, job);
        if (!existing) {
          tracked = createMBAApplicationFromJob(job, status, now);
          return mergeMBAApplications(current, [tracked]);
        }

        // Tracking or marking applied from the feed never moves an application
        // back a stage: a saved one stays past saved, and one that reached an
        // interview or an offer stays there.
        const keepsStage =
          (status === "saved" && existing.status !== "saved") ||
          (status === "applied" &&
            (existing.status === "interviewing" || existing.status === "offer"));
        const nextStatus = keepsStage ? existing.status : status;
        const updated =
          nextStatus === existing.status
            ? {
                ...existing,
                jobId: existing.jobId ?? job.id,
                jobSnapshot: {
                  ...existing.jobSnapshot,
                  ...job,
                  capturedAt: now.toISOString(),
                  source: getMBAJobSource(job),
                },
                updatedAt: now.toISOString(),
              }
            : updateMBAApplicationStatus(
                {
                  ...existing,
                  jobId: existing.jobId ?? job.id,
                  jobSnapshot: {
                    ...existing.jobSnapshot,
                    ...job,
                    capturedAt: now.toISOString(),
                    source: getMBAJobSource(job),
                  },
                },
                nextStatus,
                now
              );
        tracked = updated;
        return current.map((application) =>
          application.id === existing.id ? updated : application
        );
      });
      return tracked as MBATrackedApplication | null;
    },
    []
  );

  const addManualApplication = useCallback((draft: MBAApplicationDraft) => {
    let created: MBATrackedApplication | null = null;
    commitApplications((current) => {
      created = createManualMBAApplication(draft);
      return created ? mergeMBAApplications(current, [created]) : current;
    });
    return created;
  }, []);

  /** False when the application is gone, as when another tab deleted it, so nothing was saved. */
  const updateApplication = useCallback(
    (id: string, updates: MBAApplicationUpdate): boolean => {
      let found = false;
      commitApplications((current) =>
        current.map((application) => {
          if (application.id !== id) return application;

          found = true;
          const now = new Date();
          const timestamp = now.toISOString();
          const status = updates.status ?? application.status;
          const base =
            status === application.status
              ? application
              : updateMBAApplicationStatus(application, status, now);

          return {
            ...base,
            priority: updates.priority ?? base.priority,
            notes: updates.notes ?? base.notes,
            contact: updates.contact ?? base.contact,
            sourceUrl: updates.sourceUrl ?? base.sourceUrl,
            followUpDate:
              updates.followUpDate === undefined
                ? base.followUpDate
                : updates.followUpDate,
            deadline:
              updates.deadline === undefined ? base.deadline : updates.deadline,
            fit: updates.fit === undefined ? base.fit : updates.fit,
            appliedVia: updates.appliedVia ?? base.appliedVia,
            materialsDir:
              updates.materialsDir === undefined ? base.materialsDir : updates.materialsDir,
            interviewRounds: updates.interviewRounds ?? base.interviewRounds,
            facts: updates.facts ?? base.facts,
            jobSnapshot: updates.jobSnapshot
              ? { ...base.jobSnapshot, ...updates.jobSnapshot }
              : base.jobSnapshot,
            updatedAt: timestamp,
          };
        })
      );
      return found;
    },
    []
  );

  const updateStatus = useCallback(
    (id: string, status: MBAApplicationStatus) => {
      updateApplication(id, { status });
    },
    [updateApplication]
  );

  const updatePriority = useCallback(
    (id: string, priority: MBAApplicationPriority) => {
      updateApplication(id, { priority });
    },
    [updateApplication]
  );

  const archiveApplication = useCallback(
    (id: string) => {
      updateApplication(id, { status: "archived" });
    },
    [updateApplication]
  );

  const removeApplication = useCallback((id: string) => {
    commitApplications((current) => current.filter((application) => application.id !== id));
  }, []);

  const importApplications = useCallback((raw: string) => {
    const incoming = parseMBAApplications(raw);
    if (incoming.length === 0) {
      return { imported: 0, total: applications.length };
    }

    const total = commitApplications((current) => mergeMBAApplications(current, incoming)).length;
    return { imported: incoming.length, total };
  }, [applications.length]);

  const exportJson = useCallback(() => {
    return JSON.stringify(buildMBAApplicationsExport(applications), null, 2);
  }, [applications]);

  const exportCsv = useCallback(() => {
    return buildMBAApplicationsCsv(applications);
  }, [applications]);

  return {
    applications,
    activeApplications,
    unsavedIds,
    storageStatus,
    getApplicationForJob,
    trackJob,
    addManualApplication,
    updateApplication,
    updateStatus,
    updatePriority,
    archiveApplication,
    removeApplication,
    importApplications,
    exportJson,
    exportCsv,
    privateSync,
    flushPrivateSync,
  };
}

// ---------------------------------------------------------------------------
// Development-only sync with private/job-search/ through /api/job-search.
// Production never runs any of this: the route is a 404 there and the hooks
// return inert values, so the public dashboard stays localStorage only.
// ---------------------------------------------------------------------------

export interface MBAPrivateSyncState {
  lastSyncedAt: string | null;
  error: string | null;
}

interface SyncPayload {
  revision: string;
  items: unknown[];
}

const PRIVATE_SYNC_INTERVAL_MS = 30_000;
const PRIVATE_SYNC_PUSH_DELAY_MS = 500;

function syncUrl(file: "pipeline" | "candidates") {
  return `/api/job-search?file=${file}`;
}

async function readPayload(response: Response): Promise<SyncPayload> {
  const body = (await response.json()) as Partial<SyncPayload>;
  return {
    revision: typeof body.revision === "string" ? body.revision : "0",
    items: Array.isArray(body.items) ? body.items : [],
  };
}

/** The status code plus the route's own message, which names a busy lock or a broken file. */
async function syncFailure(response: Response, action: "read" | "write"): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  const detail = typeof body?.error === "string" ? ` ${body.error}` : "";
  return new Error(`Sync ${action} failed (${response.status}).${detail}`);
}

function putJson(file: "pipeline" | "candidates", revision: string, items: unknown[]) {
  return fetch(syncUrl(file), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision, items }),
  });
}

/** Server items are already sanitized; the round trip only restores the type. */
function applicationsFromServer(items: unknown[]): MBATrackedApplication[] {
  return parseMBAApplications(JSON.stringify(items));
}

function candidatesFromServer(items: unknown[]): MBAJobCandidate[] {
  return parseMBAJobCandidates(JSON.stringify(items));
}

/**
 * The `npm run dev` launcher turns private sync on for the server and the page
 * together, so a dev server started any other way runs on localStorage alone.
 */
function privateSyncEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_JOB_SEARCH_PRIVATE_SYNC === "1";
}

/** Cleared or never-written storage holds no local copy, which is different from an empty list. */
function hasLocalPipelineCopy(): boolean {
  return readBrowserStorageString(MBA_APPLICATIONS_STORAGE_KEY).value !== null;
}

/** Runs `pull` on mount, on focus, when the tab becomes visible, and every 30 s. */
function usePullOnResume(enabled: boolean, pull: () => void) {
  useEffect(() => {
    if (!enabled) return;
    pull();
    const onResume = () => {
      if (document.visibilityState !== "visible") return;
      pull();
    };
    const intervalId = window.setInterval(onResume, PRIVATE_SYNC_INTERVAL_MS);
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
    };
  }, [enabled, pull]);
}

/**
 * Keeps localStorage and private/job-search/pipeline.json in step while the
 * site runs under `npm run dev`. Pulls merge the file into localStorage (newer
 * `updatedAt` wins); a local edit pushes the whole list 500 ms later with the
 * last seen revision, and a 409 merges the server copy and retries once.
 */
function usePrivatePipelineSync(storedSnapshot: string) {
  const enabled = privateSyncEnabled();
  const [state, setState] = useState<MBAPrivateSyncState>({ lastSyncedAt: null, error: null });
  const revisionRef = useRef("0");
  const readyRef = useRef(false);
  const pulledSnapshotRef = useRef<string | null>(null);
  const pushTimerRef = useRef<number | null>(null);
  // Ids the server is known to hold. A record in here that is gone from
  // localStorage was deleted in this browser, so a pull or a 409 must not
  // merge it back. Reset to the server's list after every successful push.
  const serverIdsRef = useRef(new Set<string>());

  // Merges server items into localStorage. Returns the merged list and whether
  // it holds anything the server does not, which is the signal to push.
  const absorb = useCallback((items: unknown[]) => {
    // Clearing storage deleted nothing in this browser, so every server record comes back.
    if (!hasLocalPipelineCopy()) serverIdsRef.current.clear();
    const local = loadMBAApplications();
    const localIds = new Set(local.map((application) => application.id));
    const server = applicationsFromServer(items);
    const kept = server.filter(
      (application) => localIds.has(application.id) || !serverIdsRef.current.has(application.id)
    );
    for (const application of server) serverIdsRef.current.add(application.id);
    const merged = mergeMBAApplications(local, kept);
    const next = JSON.stringify(merged);
    if (next !== JSON.stringify(local)) {
      pulledSnapshotRef.current = next;
      saveMBAApplications(merged);
    }
    return { merged, localAhead: next !== JSON.stringify(server) };
  }, []);

  const push = useCallback(async () => {
    // With no local copy there is nothing to send, and the next pull restores it.
    if (!hasLocalPipelineCopy()) return;
    try {
      let response = await putJson("pipeline", revisionRef.current, loadMBAApplications());
      if (response.status === 409) {
        const current = await readPayload(response);
        revisionRef.current = current.revision;
        const { merged } = absorb(current.items);
        response = await putJson("pipeline", current.revision, merged);
      }
      if (!response.ok) throw await syncFailure(response, "write");
      const saved = await readPayload(response);
      revisionRef.current = saved.revision;
      serverIdsRef.current = new Set(applicationsFromServer(saved.items).map((application) => application.id));
      setState({ lastSyncedAt: new Date().toISOString(), error: null });
    } catch (error) {
      setState((prev) => ({ ...prev, error: error instanceof Error ? error.message : String(error) }));
    }
  }, [absorb]);

  const schedulePush = useCallback(() => {
    if (pushTimerRef.current !== null) window.clearTimeout(pushTimerRef.current);
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      void push();
    }, PRIVATE_SYNC_PUSH_DELAY_MS);
  }, [push]);

  const pull = useCallback(async () => {
    try {
      const response = await fetch(syncUrl("pipeline"));
      if (!response.ok) throw await syncFailure(response, "read");
      const payload = await readPayload(response);
      revisionRef.current = payload.revision;
      const { localAhead } = absorb(payload.items);
      readyRef.current = true;
      if (localAhead) schedulePush();
      else setState({ lastSyncedAt: new Date().toISOString(), error: null });
    } catch (error) {
      setState((prev) => ({ ...prev, error: error instanceof Error ? error.message : String(error) }));
    }
  }, [absorb, schedulePush]);

  usePullOnResume(enabled, pull);

  // Pushes now instead of in 500 ms, for a caller that must not act before the
  // file holds the edit. Resolves once the write settles, failed or not.
  const flush = useCallback(async () => {
    if (!enabled) return;
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    await push();
  }, [enabled, push]);

  // A local change pushes; a snapshot we just wrote from a pull does not.
  useEffect(() => {
    if (!enabled || !readyRef.current) return;
    if (storedSnapshot === pulledSnapshotRef.current) return;
    // Cleared storage is not an edit, so the file is pulled back instead of overwritten.
    if (!hasLocalPipelineCopy()) {
      void pull();
      return;
    }
    schedulePush();
  }, [enabled, storedSnapshot, schedulePush, pull]);

  return { state: enabled ? state : null, flush };
}

/**
 * The sourced-but-not-promoted list in private/job-search/candidates.json.
 * Server state only, no localStorage: the skills write the file and the
 * dashboard triages it. Inert unless `npm run dev` started the server.
 */
export function useMBAJobCandidates() {
  const enabled = privateSyncEnabled();
  const [candidates, setCandidates] = useState<MBAJobCandidate[]>([]);
  // The last save's failure, cleared by the next save that lands.
  const [error, setError] = useState<string | null>(null);
  const revisionRef = useRef("0");

  const pull = useCallback(async () => {
    if (!enabled) return;
    try {
      const response = await fetch(syncUrl("candidates"));
      if (!response.ok) return;
      const payload = await readPayload(response);
      revisionRef.current = payload.revision;
      setCandidates(candidatesFromServer(payload.items));
    } catch {
      // Keep the last good list; the next resume or interval retries.
    }
  }, [enabled]);

  usePullOnResume(enabled, pull);

  // Takes the edit itself, not the edited list, so a 409 can replay it on the
  // server's copy. Merging the two lists there would bring a removed candidate
  // back, since the server still holds it.
  const put = useCallback(
    async (edit: (list: MBAJobCandidate[]) => MBAJobCandidate[]) => {
      if (!enabled) return;
      const next = edit(candidates);
      setCandidates(next);
      try {
        let response = await putJson("candidates", revisionRef.current, next);
        if (response.status === 409) {
          const current = await readPayload(response);
          const replayed = edit(candidatesFromServer(current.items));
          setCandidates(replayed);
          response = await putJson("candidates", current.revision, replayed);
        }
        if (!response.ok) throw await syncFailure(response, "write");
        const payload = await readPayload(response);
        revisionRef.current = payload.revision;
        setCandidates(candidatesFromServer(payload.items));
        setError(null);
      } catch (failure) {
        // Local state already reflects the edit; the next pull reconciles.
        setError(failure instanceof Error ? failure.message : String(failure));
      }
    },
    [candidates, enabled]
  );

  const setTriage = useCallback(
    (id: string, triage: MBACandidateTriage) => {
      const now = new Date().toISOString();
      void put((list) =>
        list.map((candidate) =>
          candidate.id === id ? { ...candidate, triage, updatedAt: now } : candidate
        )
      );
    },
    [put]
  );

  const removeCandidate = useCallback(
    (id: string) => {
      void put((list) => list.filter((candidate) => candidate.id !== id));
    },
    [put]
  );

  return { candidates, enabled, error, setTriage, removeCandidate };
}
