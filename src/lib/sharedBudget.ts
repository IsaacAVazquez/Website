import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { hasNetlifyRuntime, RUNTIME_STORE, withTimeout } from "./netlifyBlobs";
import { logger } from "./logger";

/**
 * A usage budget every function instance shares, for calls that spend something
 * capped or paid for (a provider quota, an outgoing email).
 *
 * The limiters in `rateLimit.ts` count in one process's memory, so parallel
 * requests multiply their allowance. This counts in one Netlify Blob per budget,
 * written only if nobody else wrote it since it was read.
 *
 * `perClient` caps one client's share, so a single visitor cannot spend the
 * whole budget. Client ids are stored hashed, and the record is replaced when
 * the next window starts. The number of ids it holds never exceeds `limit`.
 */
export interface SharedBudget {
  name: string;
  /** Units the whole site may spend in one window. */
  limit: number;
  windowMs: number;
  /** Units one client may spend in one window. */
  perClient?: number;
}

interface BudgetRecord {
  window: number;
  used: number;
  clients: Record<string, number>;
}

const MAX_ATTEMPTS = 4;
const localRecords = new Map<string, BudgetRecord>();

/** The record after spending, or null when the budget does not cover it. */
function spend(
  budget: SharedBudget,
  record: BudgetRecord | null | undefined,
  cost: number,
  client: string | undefined
): BudgetRecord | null {
  const window = Math.floor(Date.now() / budget.windowMs);
  const current =
    record?.window === window ? record : { window, used: 0, clients: {} };
  if (current.used + cost > budget.limit) return null;
  if (!client || budget.perClient === undefined) {
    return { ...current, used: current.used + cost };
  }

  const id = createHash("sha256").update(client).digest("hex").slice(0, 16);
  const clientUsed = (current.clients[id] ?? 0) + cost;
  if (clientUsed > budget.perClient) return null;
  return {
    window,
    used: current.used + cost,
    clients: { ...current.clients, [id]: clientUsed },
  };
}

function spendLocally(budget: SharedBudget, cost: number, client?: string): boolean {
  const next = spend(budget, localRecords.get(budget.name), cost, client);
  if (next) localRecords.set(budget.name, next);
  return next !== null;
}

/**
 * Spend `cost` units. False means the budget is spent, so do not make the call.
 *
 * Off Netlify, and when the store does not answer, the count falls back to this
 * process's memory. A write that keeps losing to other instances is refused,
 * because heavy contention is what a flood looks like.
 */
export async function spendSharedBudget(
  budget: SharedBudget,
  { cost = 1, client }: { cost?: number; client?: string } = {}
): Promise<boolean> {
  if (!hasNetlifyRuntime()) return spendLocally(budget, cost, client);

  const key = `budget/${budget.name}`;
  try {
    const store = getStore({ name: RUNTIME_STORE, consistency: "strong" });
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const saved = await withTimeout(store.getWithMetadata(key, { type: "json" }));
      const next = spend(budget, saved?.data as BudgetRecord | undefined, cost, client);
      if (!next) return false;
      const { modified } = await withTimeout(
        store.setJSON(
          key,
          next,
          saved?.etag ? { onlyIfMatch: saved.etag } : { onlyIfNew: true }
        )
      );
      if (modified) return true;
    }
    return false;
  } catch (error) {
    logger.error(`Shared budget ${budget.name} fell back to this process`, error);
    return spendLocally(budget, cost, client);
  }
}

export function resetSharedBudgetsForTesting(): void {
  localRecords.clear();
}
