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
 * the next window starts. It holds one id for each client that spent a unit, so
 * at most `limit` of them unless units are given back.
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

interface SpendOptions {
  cost?: number;
  client?: string;
  /** How long to wait for the store, 3 seconds unless set, before counting in this process instead. */
  timeoutMs?: number;
}

const MAX_ATTEMPTS = 8;
const localRecords = new Map<string, BudgetRecord>();

/**
 * One client's id. An IPv6 client arrives as its /64 (see `getClientIp`) and is
 * counted by /48 here, because one connection can hold every /64 inside it.
 */
function clientId(client: string): string {
  const network = client.replace(/^((?:[^:]+:){2}[^:]+):[^:]+::\/64$/, "$1::/48");
  return createHash("sha256").update(network).digest("hex").slice(0, 16);
}

/** What the budget grants, all of `cost` or up to it, and the record after. */
function grant(
  budget: SharedBudget,
  record: BudgetRecord | null | undefined,
  cost: number,
  client: string | undefined,
  partial: boolean
): { granted: number; next: BudgetRecord } {
  const window = Math.floor(Date.now() / budget.windowMs);
  const current =
    record?.window === window ? record : { window, used: 0, clients: {} };
  const id = client && budget.perClient !== undefined ? clientId(client) : null;
  const clientUsed = id ? (current.clients[id] ?? 0) : 0;
  const left = Math.min(
    budget.limit - current.used,
    id ? budget.perClient! - clientUsed : Infinity
  );
  const granted = cost <= left ? cost : partial ? Math.max(0, left) : 0;
  return {
    granted,
    next: {
      window,
      used: Math.max(0, current.used + granted),
      clients: id
        ? { ...current.clients, [id]: Math.max(0, clientUsed + granted) }
        : current.clients,
    },
  };
}

async function take(
  budget: SharedBudget,
  { cost = 1, client, timeoutMs = 3_000 }: SpendOptions,
  partial: boolean
): Promise<number> {
  const takeLocally = () => {
    const { granted, next } = grant(budget, localRecords.get(budget.name), cost, client, partial);
    if (granted) localRecords.set(budget.name, next);
    return granted;
  };
  if (!hasNetlifyRuntime()) return takeLocally();

  const key = `budget/${budget.name}`;
  const deadline = Date.now() + timeoutMs;
  const takeShared = async () => {
    const store = getStore({ name: RUNTIME_STORE, consistency: "strong" });
    for (let attempt = 0; attempt < MAX_ATTEMPTS && Date.now() < deadline; attempt += 1) {
      const saved = await withTimeout(store.getWithMetadata(key, { type: "json" }));
      const { granted, next } = grant(
        budget,
        saved?.data as BudgetRecord | undefined,
        cost,
        client,
        partial
      );
      if (!granted) return 0;
      const { modified, etag } = await withTimeout(
        store.setJSON(
          key,
          next,
          saved?.etag ? { onlyIfMatch: saved.etag } : { onlyIfNew: true }
        )
      );
      // The library reports every refusal but a lost race as modified, with no etag.
      if (modified && !etag) throw new Error("The store refused the write");
      if (modified) return granted;
      // Spread the losers out so they do not collide again on the next try.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 40 * (attempt + 1)));
    }
    return 0;
  };

  try {
    return await withTimeout(takeShared(), timeoutMs);
  } catch (error) {
    logger.error(`Shared budget ${budget.name} fell back to this process`, error);
    return takeLocally();
  }
}

/**
 * Spend `cost` units. False means the budget is spent, so do not make the call.
 * A negative cost gives units back when a call is known to have done nothing.
 *
 * Off Netlify, and when the store does not answer, the count falls back to this
 * process's memory. A write that keeps losing to other instances is refused,
 * because heavy contention is what a flood looks like.
 */
export async function spendSharedBudget(
  budget: SharedBudget,
  options: SpendOptions = {}
): Promise<boolean> {
  return (await take(budget, options, false)) !== 0;
}

/** Spend up to `cost` units and return how many the budget still covered. */
export function takeFromSharedBudget(
  budget: SharedBudget,
  options: SpendOptions
): Promise<number> {
  return take(budget, options, true);
}

export function resetSharedBudgetsForTesting(): void {
  localRecords.clear();
}
