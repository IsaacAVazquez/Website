"use client";

import type {
  InvestmentCapabilities,
  InvestmentDataSource,
  InvestmentSnapshot,
  InvestmentsIndex,
  StockPrice,
} from "@/types/investment";
import { normalizeInvestmentSnapshot } from "@/lib/investmentFreshness";
import { normalizeInvestmentsIndex } from "@/lib/investmentsIndex";

type CachedEntry<T> = {
  data: T;
  timestamp: number;
};

/** prices.json, the part of a snapshot that needs no statements. `closes` runs beside `dates`. */
export interface InvestmentPricesFile {
  shortName?: string;
  sector?: string;
  dates: string[];
  closes: number[];
}

export interface InvestmentPrices {
  shortName?: string;
  sector?: string;
  prices: Pick<StockPrice, "date" | "close">[];
}

interface SymbolStore<T> {
  cache: Map<string, CachedEntry<T>>;
  inflight: Map<string, Promise<T>>;
}

const INDEX_TTL_MS = 5 * 60 * 1000;
const SNAPSHOT_TTL_MS = 5 * 60 * 1000;

const indexCache = new Map<string, CachedEntry<InvestmentsIndex>>();
const indexInflight = new Map<string, Promise<InvestmentsIndex>>();
const snapshotStore: SymbolStore<InvestmentSnapshot> = { cache: new Map(), inflight: new Map() };
const pricesStore: SymbolStore<InvestmentPrices> = { cache: new Map(), inflight: new Map() };

interface ClientInvestmentDataError extends Error {
  status: number;
  source: InvestmentDataSource | null;
  capabilities: InvestmentCapabilities;
  lastUpdated: string | null;
}

function createClientInvestmentDataError(
  message: string,
  options: {
    status: number;
    source?: InvestmentDataSource | null;
    capabilities?: InvestmentCapabilities;
    lastUpdated?: string | null;
  }
): ClientInvestmentDataError {
  return Object.assign(new Error(message), {
    status: options.status,
    source: options.source ?? "prefetched",
    capabilities: options.capabilities ?? {},
    lastUpdated: options.lastUpdated ?? null,
  });
}

async function fetchJson<T>(url: string): Promise<{ data: T; status: number }> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw Object.assign(new Error(`Failed to load ${url}: HTTP ${response.status}`), {
        status: response.status,
      });
    }

    return {
      data: (await response.json()) as T,
      status: response.status,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      "status" in error &&
      typeof (error as { status?: unknown }).status === "number"
    ) {
      throw error;
    }

    throw Object.assign(new Error(`Failed to load ${url}`), { status: 503 });
  }
}

export async function getClientInvestmentsIndex(): Promise<InvestmentsIndex> {
  const cacheKey = "index";
  const cached = indexCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < INDEX_TTL_MS) {
    return cached.data;
  }

  const existing = indexInflight.get(cacheKey);
  if (existing) {
    return existing;
  }

  const promise = fetchJson<InvestmentsIndex>("/data/investments/index.json")
    .then((data) => {
      const normalized = normalizeInvestmentsIndex(data.data);
      indexCache.set(cacheKey, { data: normalized, timestamp: Date.now() });
      return normalized;
    })
    .catch(() => {
      throw createClientInvestmentDataError(
        "The research universe is temporarily unavailable.",
        { status: 503 }
      );
    })
    .finally(() => indexInflight.delete(cacheKey));

  indexInflight.set(cacheKey, promise);
  return promise;
}

async function loadSymbolFile<File, T>(
  symbol: string,
  fileName: string,
  { cache, inflight }: SymbolStore<T>,
  parse: (file: File) => T
): Promise<T> {
  const upperSymbol = symbol.toUpperCase();
  const cached = cache.get(upperSymbol);
  if (cached && Date.now() - cached.timestamp < SNAPSHOT_TTL_MS) {
    return cached.data;
  }

  const existing = inflight.get(upperSymbol);
  if (existing) {
    return existing;
  }

  const promise = getClientInvestmentsIndex()
    .then(async (index) => {
      if (!index.symbols.includes(upperSymbol)) {
        throw createClientInvestmentDataError(
          `${upperSymbol} is not in the curated research universe.`,
          {
            status: 404,
            lastUpdated: index.lastUpdated,
          }
        );
      }

      try {
        const response = await fetchJson<File>(
          `/data/investments/${encodeURIComponent(upperSymbol)}/${fileName}`
        );
        const data = parse(response.data);
        cache.set(upperSymbol, { data, timestamp: Date.now() });
        return data;
      } catch {
        throw createClientInvestmentDataError(
          `Curated research data for ${upperSymbol} is temporarily unavailable.`,
          {
            status: 503,
            lastUpdated: index.lastUpdated,
          }
        );
      }
    })
    .finally(() => inflight.delete(upperSymbol));

  inflight.set(upperSymbol, promise);
  return promise;
}

export function getClientInvestmentSnapshot(symbol: string): Promise<InvestmentSnapshot> {
  return loadSymbolFile(symbol, "snapshot.json", snapshotStore, normalizeInvestmentSnapshot);
}

/** The closes, sector, and name on their own, about 1.5 KB compressed where a whole snapshot is nearer 30. */
export function getClientInvestmentPrices(symbol: string): Promise<InvestmentPrices> {
  return loadSymbolFile(symbol, "prices.json", pricesStore, ({ dates, closes, ...about }: InvestmentPricesFile) => ({
    ...about,
    prices: dates.map((date, i) => ({ date, close: closes[i] })),
  }));
}

export function clearClientInvestmentDataCaches() {
  indexCache.clear();
  indexInflight.clear();
  for (const { cache, inflight } of [snapshotStore, pricesStore]) {
    cache.clear();
    inflight.clear();
  }
}
