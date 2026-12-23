import { getStore } from "@netlify/blobs";
import {
  errorQuote,
  fetchFinnhubQuote,
  getCachedQuote,
  RATE_LIMITED_ERROR,
} from "@/lib/finnhub";
import { logger } from "@/lib/logger";
import { hasNetlifyRuntime, RUNTIME_STORE, withTimeout } from "@/lib/netlifyBlobs";
import { takeFromSharedBudget } from "@/lib/sharedBudget";
import { boundedNumber } from "@/lib/utils";
import type { StockQuote } from "@/types/investment";

const PROVIDER_DEADLINE_ERROR =
  "Market quote request reached its time limit. Showing the latest saved data instead.";
const MAX_PROVIDER_CONCURRENCY = 5;
const PROVIDER_REQUEST_BUDGET_MS = 6_000;

const SHARED_QUOTES_KEY = "investment-quotes";
// A slow store gives up its turn, so the provider keeps three of the six seconds.
const SHARED_READ_TIMEOUT_MS = 1_000;
const BUDGET_TIMEOUT_MS = 2_000;
const SHARED_WRITE_TIMEOUT_MS = 1_500;
// The budget counts by the minute, so nobody pays twice for a symbol in one.
const SHARED_QUOTE_FRESH_MS = 60 * 1000;
// How long a refused symbol can still show its last shared quote, as a saved one.
const SHARED_QUOTE_MAX_AGE_MS = 10 * 60 * 1000;

// Below the 60 calls a minute I understand Finnhub's free plan to allow.
const PROVIDER_CALLS_PER_MINUTE = boundedNumber(
  Number(process.env.FINNHUB_CALLS_PER_MINUTE || NaN),
  50,
  1,
  10_000,
  true,
);
const PROVIDER_BUDGET = {
  name: "finnhub",
  limit: PROVIDER_CALLS_PER_MINUTE,
  // Nearly all of it, since a large portfolio needs that. The tenth left over
  // keeps one address from closing live quotes to everybody else.
  perClient: Math.ceil(PROVIDER_CALLS_PER_MINUTE * 0.9),
  windowMs: 60 * 1000,
};

/** Quotes every instance shares, by symbol. */
type SharedQuotes = Record<string, { quote: StockQuote; fetchedAt: number }>;
interface SavedQuotes { quotes: SharedQuotes; etag?: string }

const sharedStore = () => getStore({ name: RUNTIME_STORE, consistency: "strong" });

const isWithin = (entry: SharedQuotes[string] | undefined, maxAgeMs: number) =>
  Boolean(entry?.quote) && Date.now() - entry!.fetchedAt < maxAgeMs;

/** The shared quotes and the version read, or a throw when the store does not answer. */
async function readSharedQuotes(timeoutMs: number): Promise<SavedQuotes> {
  const saved = await withTimeout(
    sharedStore().getWithMetadata(SHARED_QUOTES_KEY, { type: "json" }),
    timeoutMs,
  );
  return { quotes: saved?.data?.value ?? {}, etag: saved?.etag };
}

/**
 * Adds the quotes to the shared record, keeping the newer of each. The write
 * goes through only if no other instance wrote since the read, so two batches of
 * one page load cannot undo each other.
 */
async function saveSharedQuotes(priced: SharedQuotes, saved: SavedQuotes, deadlineAt: number) {
  for (let attempt = 0; attempt < 8 && Date.now() < deadlineAt; attempt += 1) {
    const { quotes, etag } =
      attempt === 0 ? saved : await readSharedQuotes(deadlineAt - Date.now());
    const value = { ...priced };
    for (const [symbol, entry] of Object.entries(quotes)) {
      if (!isWithin(entry, SHARED_QUOTE_MAX_AGE_MS)) continue;
      if (!value[symbol] || value[symbol].fetchedAt < entry.fetchedAt) value[symbol] = entry;
    }
    const result = await withTimeout(
      sharedStore().setJSON(
        SHARED_QUOTES_KEY,
        { savedAt: new Date().toISOString(), value },
        etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
      ),
      deadlineAt - Date.now(),
    );
    // The library reports every refusal but a lost race as modified, with no etag.
    if (result.modified && !result.etag) throw new Error("The store refused the write");
    if (result.modified) return;
  }
}

/**
 * Prices the symbols from this process, then from the shared quotes, then from
 * the provider for as many as the shared call budget covers, starting with the
 * ones nobody has priced and then the oldest. A symbol the budget or the
 * provider refuses gets its last shared quote, marked as a fallback and with the
 * trade time it came with, or the rate-limited error. `rateLimited` is true in
 * both cases.
 */
export async function fetchQuotesWithConcurrency(
  symbols: string[],
  requestBudgetMs = PROVIDER_REQUEST_BUDGET_MS,
  client?: string,
): Promise<{ quotes: StockQuote[]; rateLimited: boolean }> {
  const deadlineAt = Date.now() + requestBudgetMs;
  const timeLeft = (atMost: number) => Math.max(0, Math.min(atMost, deadlineAt - Date.now()));
  const found = new Map<string, StockQuote>();
  for (const symbol of symbols) {
    const cached = getCachedQuote(symbol);
    if (cached) found.set(symbol, cached);
  }
  if (found.size === symbols.length) {
    return { quotes: symbols.map((symbol) => found.get(symbol)!), rateLimited: false };
  }

  // Null off Netlify and after a failed read, and then nothing is written back,
  // because the write would replace quotes this request never saw.
  const saved = hasNetlifyRuntime()
    ? await readSharedQuotes(timeLeft(SHARED_READ_TIMEOUT_MS)).catch(() => null)
    : null;
  const shared = saved?.quotes ?? {};
  for (const symbol of symbols) {
    if (!found.has(symbol) && isWithin(shared[symbol], SHARED_QUOTE_FRESH_MS)) {
      found.set(symbol, shared[symbol].quote);
    }
  }

  const missing = symbols
    .filter((symbol) => !found.has(symbol))
    .sort((a, b) => (shared[a]?.fetchedAt ?? 0) - (shared[b]?.fetchedAt ?? 0));
  if (missing.length > 0) {
    const granted = await takeFromSharedBudget(PROVIDER_BUDGET, {
      cost: missing.length,
      client,
      timeoutMs: timeLeft(BUDGET_TIMEOUT_MS),
    });
    const fetched = await fetchFromProvider(missing.slice(0, granted), deadlineAt);
    for (const quote of fetched) found.set(quote.symbol, quote);

    const priced = fetched.filter((quote) => !quote.error);
    if (saved && priced.length > 0) {
      const fetchedAt = Date.now();
      await saveSharedQuotes(
        Object.fromEntries(priced.map((quote) => [quote.symbol, { quote, fetchedAt }])),
        saved,
        fetchedAt + timeLeft(SHARED_WRITE_TIMEOUT_MS),
      ).catch((error) => logger.error("Shared quotes were not saved", error));
    }
  }

  let rateLimited = false;
  const quotes = symbols.map((symbol): StockQuote => {
    const quote = found.get(symbol) ?? errorQuote(symbol, RATE_LIMITED_ERROR);
    if (quote.error !== RATE_LIMITED_ERROR) return quote;
    rateLimited = true;
    const last = shared[symbol];
    return isWithin(last, SHARED_QUOTE_MAX_AGE_MS) ? { ...last.quote, isFallback: true } : quote;
  });
  return { quotes, rateLimited };
}

async function fetchFromProvider(symbols: string[], deadlineAt: number): Promise<StockQuote[]> {
  const quotes = new Array<StockQuote>(symbols.length);
  let nextIndex = 0;
  let deadlineReached = false;

  const deadlineQuote = (symbol: string): StockQuote =>
    errorQuote(symbol, PROVIDER_DEADLINE_ERROR);

  const fetchBeforeDeadline = (symbol: string): Promise<StockQuote> => {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) {
      deadlineReached = true;
      return Promise.resolve(deadlineQuote(symbol));
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (quote: StockQuote) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve(quote);
      };
      const timeoutId = setTimeout(
        () => {
          deadlineReached = true;
          finish(deadlineQuote(symbol));
        },
        remainingMs,
      );
      void fetchFinnhubQuote(symbol, { timeoutMs: remainingMs }).then(
        finish,
        () => finish(deadlineQuote(symbol)),
      );
    });
  };

  async function worker() {
    while (
      nextIndex < symbols.length &&
      !deadlineReached &&
      Date.now() < deadlineAt
    ) {
      const index = nextIndex;
      nextIndex += 1;
      quotes[index] = await fetchBeforeDeadline(symbols[index]);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(MAX_PROVIDER_CONCURRENCY, symbols.length) },
      () => worker(),
    ),
  );

  return Array.from(
    { length: symbols.length },
    (_, index) => quotes[index] ?? deadlineQuote(symbols[index]),
  );
}
