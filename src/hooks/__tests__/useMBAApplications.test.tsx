import { act, renderHook, waitFor } from "@testing-library/react";
import {
  MBA_APPLICATIONS_STORAGE_KEY,
  buildMBAApplicationsExport,
  createMBAApplicationFromJob,
  loadMBAApplications,
} from "@/lib/mba-applications";
import { useMBAApplications, useMBAJobCandidates } from "../useMBAApplications";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import type { MBAJob, MBAJobCandidate } from "@/types/mba-jobs";

const job: MBAJob = {
  id: "stripe-1",
  companyId: "stripe",
  companyName: "Stripe",
  title: "MBA Product Intern",
  location: "San Francisco, CA",
  department: "Product",
  applyUrl: "https://example.com/apply",
  postedAt: "2026-04-14T16:00:00.000Z",
  atsType: "greenhouse",
  category: "fintech",
  snippet: "Summer associate role.",
  roleType: "internship",
  roleFamilies: ["product"],
};

/** Sets the flag the `npm run dev` launcher passes to the page, and returns the undo. */
function setPrivateSyncFlag(value: string | undefined): () => void {
  const previous = process.env.NEXT_PUBLIC_JOB_SEARCH_PRIVATE_SYNC;
  if (value === undefined) delete process.env.NEXT_PUBLIC_JOB_SEARCH_PRIVATE_SYNC;
  else process.env.NEXT_PUBLIC_JOB_SEARCH_PRIVATE_SYNC = value;
  return () => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_JOB_SEARCH_PRIVATE_SYNC;
    else process.env.NEXT_PUBLIC_JOB_SEARCH_PRIVATE_SYNC = previous;
  };
}

// Sync runs only in development, so the flag matters only where a test sets NODE_ENV.
let restorePrivateSyncFlag = () => {};
beforeEach(() => {
  restorePrivateSyncFlag = setPrivateSyncFlag("1");
});
afterEach(() => {
  restorePrivateSyncFlag();
});

describe("useMBAApplications", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("tracks jobs, persists them, and updates status", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.trackJob(job);
    });

    expect(result.current.applications).toHaveLength(1);
    expect(result.current.applications[0].status).toBe("saved");
    expect(window.localStorage.getItem(MBA_APPLICATIONS_STORAGE_KEY)).toContain(
      "MBA Product Intern"
    );

    act(() => {
      result.current.updateStatus(result.current.applications[0].id, "applied");
    });

    expect(result.current.applications[0].status).toBe("applied");
    expect(result.current.applications[0].appliedAt).not.toBeNull();
  });

  it("names only the applications a refused save would lose", () => {
    const { result } = renderHook(() => useMBAApplications());
    act(() => {
      result.current.trackJob(job);
    });
    const [kept] = result.current.applications;
    expect(result.current.unsavedIds.size).toBe(0);

    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      const other = { ...job, id: "brex-1", applyUrl: "https://example.com/brex" };
      let added: string | undefined;
      act(() => {
        added = result.current.trackJob(other)?.id;
      });
      expect(result.current.storageStatus).toBe("memory-only");
      expect([...result.current.unsavedIds]).toEqual([added]);

      // An edit to the one that was saved is refused too, and a reload would undo it.
      jest.useFakeTimers({ now: Date.now() + 1000 });
      act(() => result.current.updateStatus(kept.id, "applied"));
      expect(result.current.unsavedIds).toEqual(new Set([added, kept.id]));

      // The next save that goes through takes the whole list with it.
      setItem.mockRestore();
      act(() => result.current.updateStatus(kept.id, "interviewing"));
      expect(result.current.storageStatus).toBe("persistent");
      expect(result.current.unsavedIds.size).toBe(0);
    } finally {
      jest.useRealTimers();
      setItem.mockRestore();
      resetBrowserStorageMemory();
    }
  });

  it("keeps another tab's role, and its own delete, when saving works again after a refusal", () => {
    const { result } = renderHook(() => useMBAApplications());
    const role = (id: string) => ({ ...job, id, applyUrl: `https://example.com/${id}` });
    act(() => {
      result.current.trackJob(role("kept"));
      result.current.trackJob(role("deleted"));
    });
    const deleted = result.current.applications.find(({ jobId }) => jobId === "deleted")!;

    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      act(() => result.current.removeApplication(deleted.id));
      act(() => void result.current.trackJob(role("here")));
      setItem.mockRestore();

      // Another tab saves a role of its own over the copy this one could not write to.
      const held = JSON.parse(window.localStorage.getItem(MBA_APPLICATIONS_STORAGE_KEY)!);
      window.localStorage.setItem(
        MBA_APPLICATIONS_STORAGE_KEY,
        JSON.stringify([...held, createMBAApplicationFromJob(role("elsewhere"))])
      );
      const kept = result.current.applications.find(({ jobId }) => jobId === "kept")!;
      act(() => result.current.updateStatus(kept.id, "applied"));

      const saved = JSON.parse(window.localStorage.getItem(MBA_APPLICATIONS_STORAGE_KEY)!);
      expect(saved.map(({ jobId }: { jobId: string }) => jobId).sort()).toEqual(["elsewhere", "here", "kept"]);
      expect(result.current.applications).toHaveLength(3);
    } finally {
      setItem.mockRestore();
      resetBrowserStorageMemory();
    }
  });

  it("keeps one application when a role added by hand is tracked from the feed while saves are refused", () => {
    const { result } = renderHook(() => useMBAApplications());
    act(() => {
      result.current.addManualApplication({ ...manualDraft, applyUrl: job.applyUrl });
    });
    const [{ id }] = result.current.applications;

    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      act(() => {
        result.current.trackJob(job);
      });
      act(() => {
        result.current.updateApplication(id, { notes: "Call back Friday." });
      });
      expect(result.current.applications).toMatchObject([{ id, jobId: job.id, notes: "Call back Friday." }]);
    } finally {
      setItem.mockRestore();
      resetBrowserStorageMemory();
    }
  });

  it("imports backup data and merges it with existing applications", () => {
    const { result } = renderHook(() => useMBAApplications());
    const imported = createMBAApplicationFromJob(
      {
        ...job,
        id: "brex-1",
        companyId: "brex",
        companyName: "Brex",
      },
      "interviewing"
    );

    act(() => {
      result.current.trackJob(job);
      result.current.importApplications(JSON.stringify(buildMBAApplicationsExport([imported])));
    });

    expect(result.current.applications).toHaveLength(2);
    expect(
      result.current.applications.some((application) => application.status === "interviewing")
    ).toBe(true);
  });

  it("responds to cross-tab storage updates", async () => {
    const { result } = renderHook(() => useMBAApplications());
    const imported = createMBAApplicationFromJob(job);

    act(() => {
      window.localStorage.setItem(
        MBA_APPLICATIONS_STORAGE_KEY,
        JSON.stringify([imported])
      );
      window.dispatchEvent(
        new StorageEvent("storage", { key: MBA_APPLICATIONS_STORAGE_KEY, newValue: JSON.stringify([imported]) })
      );
    });

    await waitFor(() => expect(result.current.applications).toHaveLength(1));
  });

  const manualDraft = {
    companyName: "Ramp",
    title: "Strategy Intern",
    location: "New York, NY",
    department: "Strategy",
    applyUrl: "https://example.com/ramp",
    notes: "Referral from alum",
  };

  it("matches a job by id or by its normalized apply URL", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.trackJob(job);
      result.current.addManualApplication({ ...manualDraft, applyUrl: "https://example.com/ramp/role" });
    });

    expect(result.current.getApplicationForJob(job)?.jobId).toBe(job.id);
    const byUrl = result.current.getApplicationForJob({
      ...job,
      id: "ramp-live",
      applyUrl: "  HTTPS://EXAMPLE.COM/ramp/role/  ",
    });
    expect(byUrl?.jobSnapshot.companyName).toBe("Ramp");
    expect(result.current.getApplicationForJob({ ...job, id: "other", applyUrl: "" })).toBeUndefined();
  });

  it("keeps a browser-sourced candidate's manual source when it is tracked", () => {
    const { result } = renderHook(() => useMBAApplications());
    const sourced = {
      ...job,
      id: "inbox-1",
      atsType: "manual" as const,
      applyUrl: "https://example.com/inbox",
      capturedAt: "2026-10-06T09:00:00.000Z",
      source: "manual" as const,
    };

    act(() => {
      result.current.trackJob(sourced);
      result.current.trackJob(job);
    });

    const sourceOf = (id: string) =>
      result.current.applications.find((application) => application.jobId === id)?.jobSnapshot.source;
    expect(sourceOf("inbox-1")).toBe("manual");
    expect(sourceOf(job.id)).toBe("live-feed");

    // Marking it applied refreshes the snapshot and keeps where it came from.
    act(() => {
      result.current.trackJob(sourced, "applied");
    });
    expect(sourceOf("inbox-1")).toBe("manual");
  });

  it("keeps an advanced status when the same job is saved again but refreshes its snapshot", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.trackJob(job, "applied");
    });
    const appliedAt = result.current.applications[0].appliedAt;

    let tracked: ReturnType<typeof result.current.trackJob> = null;
    act(() => {
      tracked = result.current.trackJob({ ...job, title: "MBA Product Intern (Payments)" });
    });

    expect(result.current.applications).toHaveLength(1);
    expect(result.current.applications[0].status).toBe("applied");
    expect(result.current.applications[0].appliedAt).toBe(appliedAt);
    expect(result.current.applications[0].jobSnapshot.title).toBe("MBA Product Intern (Payments)");
    expect(result.current.applications[0].jobSnapshot.source).toBe("live-feed");
    expect(tracked).toMatchObject({ status: "applied" });
  });

  it("keeps an interviewing application where it is when the same job is marked applied again", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.trackJob(job, "interviewing");
    });
    act(() => {
      result.current.trackJob(job, "applied");
    });

    expect(result.current.applications).toHaveLength(1);
    expect(result.current.applications[0].status).toBe("interviewing");
  });

  it("moves a tracked job to a new status and links a manual entry to the live job", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.addManualApplication({ ...manualDraft, applyUrl: job.applyUrl });
    });
    expect(result.current.applications[0].jobId).toBeNull();

    act(() => {
      result.current.trackJob(job, "interviewing");
    });

    expect(result.current.applications).toHaveLength(1);
    expect(result.current.applications[0]).toMatchObject({
      jobId: job.id,
      status: "interviewing",
      notes: "Referral from alum",
    });
    expect(result.current.applications[0].jobSnapshot.companyName).toBe("Stripe");
  });

  it("adds valid manual applications and ignores drafts without a company or title", () => {
    const { result } = renderHook(() => useMBAApplications());

    let created: ReturnType<typeof result.current.addManualApplication> = null;
    let rejected: ReturnType<typeof result.current.addManualApplication> = null;
    act(() => {
      created = result.current.addManualApplication(manualDraft);
      rejected = result.current.addManualApplication({ ...manualDraft, companyName: "   " });
    });

    expect(created).toMatchObject({ jobId: null, status: "saved" });
    expect(rejected).toBeNull();
    expect(result.current.applications).toHaveLength(1);
  });

  it("updates fields, clears nullable dates, and merges snapshot edits on one application only", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.trackJob(job);
      result.current.addManualApplication({ ...manualDraft, followUpDate: "2026-11-01" });
    });
    const manual = result.current.applications.find((application) => application.jobId === null)!;
    const tracked = result.current.applications.find((application) => application.jobId === job.id)!;

    act(() => {
      result.current.updateApplication(manual.id, {
        notes: "Coffee chat booked",
        contact: "jane@example.com",
        sourceUrl: "https://example.com/source",
        followUpDate: null,
        deadline: "2026-12-01",
        jobSnapshot: { location: "Remote" },
      });
      result.current.updatePriority(manual.id, "high");
    });

    const updated = result.current.applications.find((application) => application.id === manual.id)!;
    expect(updated).toMatchObject({
      notes: "Coffee chat booked",
      contact: "jane@example.com",
      sourceUrl: "https://example.com/source",
      followUpDate: null,
      deadline: "2026-12-01",
      priority: "high",
      status: "saved",
    });
    expect(updated.jobSnapshot.location).toBe("Remote");
    expect(updated.jobSnapshot.title).toBe("Strategy Intern");

    const untouched = result.current.applications.find((application) => application.id === tracked.id)!;
    expect(untouched).toEqual(tracked);
  });

  it("archives out of the active list and removes applications entirely", () => {
    const { result } = renderHook(() => useMBAApplications());

    act(() => {
      result.current.trackJob(job);
      result.current.addManualApplication(manualDraft);
    });
    const manualId = result.current.applications.find((application) => application.jobId === null)!.id;
    const trackedId = result.current.applications.find((application) => application.jobId === job.id)!.id;

    act(() => {
      result.current.archiveApplication(manualId);
    });
    expect(result.current.applications).toHaveLength(2);
    expect(result.current.activeApplications.map((application) => application.id)).toEqual([trackedId]);
    expect(
      result.current.applications.find((application) => application.id === manualId)?.archivedAt
    ).not.toBeNull();

    act(() => {
      result.current.removeApplication(trackedId);
    });
    expect(result.current.applications.map((application) => application.id)).toEqual([manualId]);
  });

  it("reports nothing imported for an empty or unreadable backup", () => {
    const { result } = renderHook(() => useMBAApplications());
    act(() => {
      result.current.trackJob(job);
    });

    let summary: ReturnType<typeof result.current.importApplications> | null = null;
    act(() => {
      summary = result.current.importApplications("not json");
    });
    expect(summary).toEqual({ imported: 0, total: 1 });

    act(() => {
      summary = result.current.importApplications(
        JSON.stringify(buildMBAApplicationsExport([createMBAApplicationFromJob({ ...job, id: "brex-2", applyUrl: "https://example.com/brex" })]))
      );
    });
    expect(summary).toEqual({ imported: 1, total: 2 });
  });

  it("exports JSON and CSV built from the stored applications", () => {
    const { result } = renderHook(() => useMBAApplications());
    act(() => {
      result.current.trackJob(job);
    });

    const exported = JSON.parse(result.current.exportJson());
    expect(exported.schema).toBe("mba-applications-export");
    expect(exported.applications).toHaveLength(1);

    const csvLines = result.current.exportCsv().split("\n");
    expect(csvLines[0].startsWith("Status,Priority,Company,Title")).toBe(true);
    expect(csvLines[1]).toContain("Stripe");
  });

  it("reports no private sync outside development", () => {
    const { result } = renderHook(() => useMBAApplications());
    expect(result.current.privateSync).toBeNull();
  });
});

describe("useMBAApplications private sync in development", () => {
  const originalFetch = global.fetch;
  const fileRecord = createMBAApplicationFromJob(
    { ...job, id: "brex-9", companyId: "brex", companyName: "Brex", applyUrl: "https://example.com/brex" },
    "applied",
    new Date("2026-10-06T09:00:00.000Z")
  );
  let restoreEnv: { restore: () => void };

  function jsonResponse(status: number, body: unknown) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  }

  beforeEach(() => {
    window.localStorage.clear();
    restoreEnv = jest.replaceProperty(process.env, "NODE_ENV", "development");
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        const sent = JSON.parse(String(init.body)) as { items: unknown[] };
        return Promise.resolve(jsonResponse(200, { revision: "200", items: sent.items }));
      }
      return Promise.resolve(jsonResponse(200, { revision: "100", items: [fileRecord] }));
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    restoreEnv.restore();
    global.fetch = originalFetch;
  });

  it("pulls the private file on mount and merges it into localStorage", async () => {
    const { result } = renderHook(() => useMBAApplications());

    await waitFor(() => expect(result.current.applications).toHaveLength(1));
    expect(result.current.applications[0]).toMatchObject({ id: fileRecord.id, status: "applied" });
    expect(loadMBAApplications().map((application) => application.id)).toEqual([fileRecord.id]);
    expect(result.current.privateSync).toEqual({ lastSyncedAt: expect.any(String), error: null });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith("/api/job-search?file=pipeline");
  });

  it("pushes a local change with the pulled revision", async () => {
    const { result } = renderHook(() => useMBAApplications());
    await waitFor(() => expect(result.current.applications).toHaveLength(1));

    act(() => {
      result.current.trackJob(job);
    });
    expect(result.current.applications).toHaveLength(2);

    await waitFor(
      () =>
        expect(global.fetch).toHaveBeenCalledWith(
          "/api/job-search?file=pipeline",
          expect.objectContaining({ method: "PUT" })
        ),
      { timeout: 2_000 }
    );
    const putCall = (global.fetch as jest.Mock).mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "PUT"
    )!;
    const body = JSON.parse(String((putCall[1] as RequestInit).body));
    expect(body.revision).toBe("100");
    expect(body.items.map((item: { id: string }) => item.id).sort()).toEqual(
      [fileRecord.id, result.current.applications.find((a) => a.jobId === job.id)!.id].sort()
    );
  });

  it("reports the route's own message when a push is refused", async () => {
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(
        init?.method === "PUT"
          ? jsonResponse(503, { error: "The job search files are busy. Try again in a few seconds." })
          : jsonResponse(200, { revision: "100", items: [fileRecord] })
      )
    ) as unknown as typeof fetch;
    const { result } = renderHook(() => useMBAApplications());
    await waitFor(() => expect(result.current.applications).toHaveLength(1));

    act(() => {
      result.current.trackJob(job);
    });

    await waitFor(
      () =>
        expect(result.current.privateSync?.error).toBe(
          "Sync write failed (503). The job search files are busy. Try again in a few seconds."
        ),
      { timeout: 2_000 }
    );
  });

  it("keeps a browser delete deleted when the push hits a 409", async () => {
    const other = createMBAApplicationFromJob(
      { ...job, id: "ramp-1", companyId: "ramp", companyName: "Ramp", applyUrl: "https://example.com/ramp" },
      "saved",
      new Date("2026-10-06T10:00:00.000Z")
    );
    let puts = 0;
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        puts += 1;
        const sent = JSON.parse(String(init.body)) as { items: unknown[] };
        // The skill touched the file since the pull, so the first push is stale and the
        // server answers with its copy, which still holds the record deleted here.
        if (puts === 1) return Promise.resolve(jsonResponse(409, { revision: "150", items: [fileRecord, other] }));
        return Promise.resolve(jsonResponse(200, { revision: "200", items: sent.items }));
      }
      return Promise.resolve(jsonResponse(200, { revision: "100", items: [fileRecord, other] }));
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => useMBAApplications());
    await waitFor(() => expect(result.current.applications).toHaveLength(2));

    act(() => {
      result.current.removeApplication(fileRecord.id);
    });

    await waitFor(() => expect(puts).toBe(2), { timeout: 2_000 });
    const retry = (global.fetch as jest.Mock).mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "PUT"
    )[1]!;
    const body = JSON.parse(String((retry[1] as RequestInit).body));
    expect(body.revision).toBe("150");
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([other.id]);
    expect(loadMBAApplications().map((application) => application.id)).toEqual([other.id]);
    expect(result.current.applications.map((application) => application.id)).toEqual([other.id]);
  });

  it.each(["the next pull", "another tab's storage event"])(
    "brings the file back after browser storage is cleared, on %s, without pushing an empty list",
    async (trigger) => {
      const other = createMBAApplicationFromJob(
        { ...job, id: "ramp-1", companyId: "ramp", companyName: "Ramp", applyUrl: "https://example.com/ramp" },
        "saved",
        new Date("2026-10-06T10:00:00.000Z")
      );
      const puts: unknown[][] = [];
      global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "PUT") {
          const sent = JSON.parse(String(init.body)) as { items: unknown[] };
          puts.push(sent.items);
          return Promise.resolve(jsonResponse(200, { revision: "200", items: sent.items }));
        }
        return Promise.resolve(jsonResponse(200, { revision: "100", items: [fileRecord, other] }));
      }) as unknown as typeof fetch;

      const { result, unmount } = renderHook(() => useMBAApplications());
      await waitFor(() => expect(result.current.applications).toHaveLength(2));
      await waitFor(() => expect(result.current.privateSync?.lastSyncedAt).not.toBeNull());

      // Clear site data, or localStorage.clear() in another tab, takes the key away.
      window.localStorage.clear();
      await act(async () => {
        if (trigger === "the next pull") window.dispatchEvent(new Event("focus"));
        else window.dispatchEvent(new StorageEvent("storage", { key: null }));
      });

      await waitFor(() => expect(loadMBAApplications()).toHaveLength(2));
      // The push delay passes with nothing sent.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 700));
      });
      expect(puts).toEqual([]);
      unmount();
    }
  );

  it("still clears the file when every application is removed in the page", async () => {
    const puts: unknown[][] = [];
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        const sent = JSON.parse(String(init.body)) as { items: unknown[] };
        puts.push(sent.items);
        return Promise.resolve(jsonResponse(200, { revision: "200", items: sent.items }));
      }
      return Promise.resolve(jsonResponse(200, { revision: "100", items: [fileRecord] }));
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => useMBAApplications());
    await waitFor(() => expect(result.current.applications).toHaveLength(1));

    act(() => {
      result.current.removeApplication(fileRecord.id);
    });

    await waitFor(() => expect(puts).toEqual([[]]), { timeout: 2_000 });
  });
});

describe("useMBAJobCandidates in development", () => {
  const originalFetch = global.fetch;
  let restoreEnv: { restore: () => void };

  function jsonResponse(status: number, body: unknown) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  }

  function candidate(id: string): MBAJobCandidate {
    return {
      id,
      job: {
        ...job,
        id: `${id}-job`,
        applyUrl: `https://example.com/${id}`,
        capturedAt: "2026-10-06T09:00:00.000Z",
        source: "live-feed",
      },
      triage: "sourced",
      fit: null,
      sourcedAt: "2026-10-06T09:00:00.000Z",
      updatedAt: "2026-10-06T09:00:00.000Z",
    };
  }

  beforeEach(() => {
    restoreEnv = jest.replaceProperty(process.env, "NODE_ENV", "development");
  });

  afterEach(() => {
    restoreEnv.restore();
    global.fetch = originalFetch;
  });

  it("keeps a removed candidate removed when the save hits a 409", async () => {
    const kept = candidate("kept");
    const removed = candidate("removed");
    const sourcedSince = candidate("sourced-since");
    let puts = 0;
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        puts += 1;
        const sent = JSON.parse(String(init.body)) as { items: unknown[] };
        // Sourcing added a candidate since the pull, so the first save is stale and the
        // server answers with its copy, which still holds the candidate removed here.
        if (puts === 1) {
          return Promise.resolve(jsonResponse(409, { revision: "150", items: [kept, removed, sourcedSince] }));
        }
        return Promise.resolve(jsonResponse(200, { revision: "200", items: sent.items }));
      }
      return Promise.resolve(jsonResponse(200, { revision: "100", items: [kept, removed] }));
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => useMBAJobCandidates());
    await waitFor(() => expect(result.current.candidates).toHaveLength(2));

    act(() => {
      result.current.removeCandidate(removed.id);
    });

    await waitFor(() => expect(puts).toBe(2));
    const retry = (global.fetch as jest.Mock).mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "PUT"
    )[1]!;
    const body = JSON.parse(String((retry[1] as RequestInit).body));
    expect(body.revision).toBe("150");
    expect(body.items.map((item: { id: string }) => item.id).sort()).toEqual([kept.id, sourcedSince.id]);
    await waitFor(() =>
      expect(result.current.candidates.map((item) => item.id).sort()).toEqual([kept.id, sourcedSince.id])
    );
  });
  // The page saves a promoted candidate to the pipeline and then drops it from
  // candidates.json, and the drop has to wait for the pipeline write, or a
  // failed or slow write leaves the role in neither file.
  it("lands the pipeline write before the candidates write when a candidate is promoted", async () => {
    window.localStorage.clear();
    const promoted = candidate("promoted");
    const writes: string[] = [];
    let finishPipelineWrite = () => {};
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const file = String(input).endsWith("pipeline") ? "pipeline" : "candidates";
      if (init?.method !== "PUT") {
        return Promise.resolve(jsonResponse(200, { revision: "100", items: file === "pipeline" ? [] : [promoted] }));
      }
      const sent = JSON.parse(String(init.body)) as { items: unknown[] };
      const answer = () => {
        writes.push(file);
        return jsonResponse(200, { revision: "200", items: sent.items });
      };
      return file === "pipeline"
        ? new Promise((resolve) => (finishPipelineWrite = () => resolve(answer())))
        : Promise.resolve(answer());
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => ({
      applications: useMBAApplications(),
      candidates: useMBAJobCandidates(),
    }));
    await waitFor(() => expect(result.current.candidates.candidates).toHaveLength(1));
    await waitFor(() => expect(result.current.applications.privateSync?.lastSyncedAt).not.toBeNull());

    // What the page's promote handler does.
    act(() => {
      result.current.applications.trackJob(promoted.job);
      void result.current.applications
        .flushPrivateSync()
        .then(() => result.current.candidates.removeCandidate(promoted.id));
    });

    await waitFor(() =>
      expect((global.fetch as jest.Mock).mock.calls.some(([, init]) => init?.method === "PUT")).toBe(true)
    );
    expect(writes).toEqual([]);
    await act(async () => finishPipelineWrite());
    await waitFor(() => expect(writes).toEqual(["pipeline", "candidates"]));
    expect(result.current.candidates.candidates).toEqual([]);
  });
});

describe("useMBAJobCandidates save failures in development", () => {
  const originalFetch = global.fetch;
  let restoreEnv: { restore: () => void };

  beforeEach(() => {
    restoreEnv = jest.replaceProperty(process.env, "NODE_ENV", "development");
  });

  afterEach(() => {
    restoreEnv.restore();
    global.fetch = originalFetch;
  });

  it("reports a refused save and clears the message once a save lands", async () => {
    const item: MBAJobCandidate = {
      id: "only",
      job: { ...job, capturedAt: "2026-10-06T09:00:00.000Z", source: "live-feed" },
      triage: "sourced",
      fit: null,
      sourcedAt: "2026-10-06T09:00:00.000Z",
      updatedAt: "2026-10-06T09:00:00.000Z",
    };
    let busy = true;
    global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== "PUT") {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ revision: "100", items: [item] }) });
      }
      if (busy) {
        return Promise.resolve({ ok: false, status: 503, json: async () => ({ error: "The files are busy." }) });
      }
      const sent = JSON.parse(String(init.body)) as { items: unknown[] };
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ revision: "200", items: sent.items }) });
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => useMBAJobCandidates());
    await waitFor(() => expect(result.current.candidates).toHaveLength(1));
    expect(result.current.error).toBeNull();

    act(() => {
      result.current.setTriage(item.id, "dismissed");
    });
    await waitFor(() => expect(result.current.error).toBe("Sync write failed (503). The files are busy."));

    busy = false;
    act(() => {
      result.current.setTriage(item.id, "dismissed");
    });
    await waitFor(() => expect(result.current.error).toBeNull());
  });
});

describe("private sync in a dev server the launcher did not start", () => {
  const originalFetch = global.fetch;
  let restoreEnv: { restore: () => void };

  beforeEach(() => {
    window.localStorage.clear();
    restoreEnv = jest.replaceProperty(process.env, "NODE_ENV", "development");
    setPrivateSyncFlag(undefined);
    global.fetch = jest.fn() as unknown as typeof fetch;
  });

  afterEach(() => {
    restoreEnv.restore();
    global.fetch = originalFetch;
  });

  it("keeps the pipeline and the candidates off the private route", () => {
    const applications = renderHook(() => useMBAApplications());
    const candidates = renderHook(() => useMBAJobCandidates());
    expect(applications.result.current.privateSync).toBeNull();
    expect(candidates.result.current.enabled).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
