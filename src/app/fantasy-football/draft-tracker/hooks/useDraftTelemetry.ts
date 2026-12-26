"use client";

import { useCallback } from "react";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import {
  DRAFT_TELEMETRY_STORAGE_PREFIX,
  decodeDraftTurnRecords,
  getDraftTelemetryStorageKey,
  type DraftTurnRecord,
} from "@/lib/draftTelemetry";

function parseRecords(raw: string): DraftTurnRecord[] {
  try {
    return decodeDraftTurnRecords(JSON.parse(raw));
  } catch {
    return [];
  }
}

/**
 * Best-effort persistence for per-turn recommendation records, keyed by the
 * room's draft id. Storage failures stay silent because telemetry must never
 * take the draft room down with it; the worst case is an unscored turn. Each
 * record joins the latest save, so a turn logged in another tab is kept.
 */
export function useDraftTelemetry(draftId: string | undefined) {
  const { value: records, update } = useBrowserRecord(
    getDraftTelemetryStorageKey(draftId ?? ""),
    parseRecords
  );

  const appendRecord = useCallback(
    (turnRecord: DraftTurnRecord) => {
      if (!draftId) return;
      // A re-logged turn replaces its old record and everything after it,
      // because an undo branched the timeline those later records described.
      update((saved) => [...saved.filter((entry) => entry.pick < turnRecord.pick), turnRecord]);
      try {
        // One active room per season is the tracker's model, so telemetry
        // left behind by any other room id is an orphan and gets swept.
        // Swept on write rather than on mount, because the draft id present
        // at first render is a pre-hydration placeholder, and a mount-time
        // sweep keyed to it deleted the restored room's own records on
        // every page load.
        for (let index = localStorage.length - 1; index >= 0; index -= 1) {
          const key = localStorage.key(index);
          if (
            key &&
            key.startsWith(DRAFT_TELEMETRY_STORAGE_PREFIX) &&
            key !== getDraftTelemetryStorageKey(draftId)
          ) {
            localStorage.removeItem(key);
          }
        }
      } catch {
        // Best-effort only.
      }
    },
    [draftId, update]
  );

  return { records, appendRecord };
}
