import { act, renderHook, waitFor } from "@testing-library/react";
import {
  buildEnhanced,
  buildSummary,
  canPersistPortfolioSnapshot,
  upsertSnapshots,
  useInvestments,
} from "@/hooks/useInvestments";
import type { PortfolioHolding, PortfolioSnapshot, StockQuote } from "@/types/investment";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

const originalFetch = global.fetch;

function validQuote(symbol: string, price = 100): StockQuote {
  return {
    symbol,
    price,
    change: 1,
    changePercent: 1,
    dayHigh: price + 1,
    dayLow: price - 1,
    open: price - 0.5,
    previousClose: price - 1,
    volume: 1000,
    marketCap: 0,
    name: symbol,
    asOf: new Date().toISOString(),
    source: "finnhub",
  };
}

function errorQuote(symbol: string, error: string): StockQuote {
  return { ...validQuote(symbol, 0), error };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface StoredQuoteCache {
  version?: number;
  entries?: Array<{ fetchedAt: number; quote: StockQuote }>;
  quotes?: StockQuote[];
}

function readStoredQuoteCache(): StoredQuoteCache {
  return JSON.parse(
    window.localStorage.getItem("portfolio_quotes_cache") ?? "{}",
  ) as StoredQuoteCache;
}

function readStoredQuotes(): StockQuote[] {
  const cache = readStoredQuoteCache();
  return cache.entries?.map((entry) => entry.quote) ?? cache.quotes ?? [];
}

describe("useInvestments derived calculations", () => {
  it.each(["same tab", "another tab"])(
    "values updated shares after a pending quote completes following an edit in %s",
    async (editSource) => {
      localStorage.setItem("portfolio_holdings", JSON.stringify([
        { symbol: "AAPL", shares: 1, averageCost: 90 },
      ]));
      const pending = createDeferred<Response>();
      global.fetch = jest.fn().mockReturnValue(pending.promise);
      const { result } = renderHook(() => useInvestments());
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(result.current.isLoading).toBe(true);

      act(() => {
        if (editSource === "same tab") {
          result.current.updateHolding("AAPL", { shares: 2, averageCost: 95 });
        } else {
          const saved = JSON.stringify([
            { symbol: "AAPL", shares: 2, averageCost: 95 },
          ]);
          localStorage.setItem("portfolio_holdings", saved);
          window.dispatchEvent(new StorageEvent("storage", {
            key: "portfolio_holdings", newValue: saved,
          }));
        }
      });

      await act(async () => {
        pending.resolve({
          ok: true,
          json: async () => ({ quotes: [validQuote("AAPL", 110)] }),
        } as Response);
        await pending.promise;
      });

      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(result.current.enhancedHoldings[0]).toMatchObject({
        shares: 2, currentPrice: 110, currentValue: 220, totalCost: 190,
      });
      expect(JSON.parse(localStorage.getItem("portfolio_snapshots")!)).toEqual([
        expect.objectContaining({ totalValue: 220, totalCost: 190, holdingCount: 1 }),
      ]);
    },
  );

  it("rejects restored symbol markup while preserving supported symbol shapes", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ quotes: [] }) });
    localStorage.setItem("portfolio_holdings", JSON.stringify([
      { symbol: "<b>example</b>", shares: 1, averageCost: 100 },
      { symbol: " brk.b ", shares: 1, averageCost: 100 },
    ]));
    const { result } = renderHook(() => useInvestments());
    expect(result.current.holdings.map((holding) => holding.symbol)).toEqual(["BRK.B"]);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it("preserves another tab's holding when adding one, even before its event arrives", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ quotes: [] }) });
    const { result } = renderHook(() => useInvestments());
    const apple = { symbol: "AAPL", shares: 1, averageCost: 100 };
    localStorage.setItem("portfolio_holdings", JSON.stringify([apple]));
    act(() => result.current.addHolding({ symbol: "MSFT", shares: 1, averageCost: 100 }));
    expect(result.current.holdings.map((holding) => holding.symbol)).toEqual(["AAPL", "MSFT"]);
    expect(JSON.parse(localStorage.getItem("portfolio_holdings")!)).toHaveLength(2);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it("updates the displayed holdings after a cross-tab save", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ quotes: [] }) });
    const { result } = renderHook(() => useInvestments());
    const saved = JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 100 }]);
    act(() => {
      localStorage.setItem("portfolio_holdings", saved);
      window.dispatchEvent(new StorageEvent("storage", { key: "portfolio_holdings", newValue: saved }));
    });
    expect(result.current.holdings.map((holding) => holding.symbol)).toEqual(["AAPL"]);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  beforeEach(() => {
    resetBrowserStorageMemory();
    window.localStorage.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
    jest.useRealTimers();
    resetBrowserStorageMemory();
    window.localStorage.clear();
  });

  it("merges a fractional purchase into the latest lot without fetching the same symbol again", async () => {
    const lot = { symbol: "AAPL", shares: 1, averageCost: 100, notes: "Original lot" };
    localStorage.setItem("portfolio_holdings", JSON.stringify([lot]));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ quotes: [validQuote("AAPL", 140)] }),
    });
    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Another tab saved more shares before its storage event reached this one.
    localStorage.setItem("portfolio_holdings", JSON.stringify([{ ...lot, shares: 1.5 }]));
    act(() => result.current.addHolding({ symbol: "AAPL", shares: 0.5, averageCost: 180 }));
    expect(result.current.holdings).toEqual([{ ...lot, shares: 2, averageCost: 120 }]);
    expect(JSON.parse(localStorage.getItem("portfolio_holdings")!)).toEqual(result.current.holdings);
    expect(result.current.summary).toMatchObject({ totalValue: 280, totalCost: 240, totalGainLoss: 40 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("discards an in-flight quote after the last position is removed", async () => {
    localStorage.setItem("portfolio_holdings", JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]));
    const pending = createDeferred<Response>();
    global.fetch = jest.fn().mockReturnValue(pending.promise);
    const { result } = renderHook(() => useInvestments());
    expect(result.current.isLoading).toBe(true);
    act(() => result.current.removeHolding("AAPL"));
    expect(result.current.isLoading).toBe(false);
    await act(async () => {
      pending.resolve({ ok: true, json: async () => ({ quotes: [validQuote("AAPL")] }) } as Response);
      await pending.promise;
    });
    expect(result.current.holdings).toEqual([]);
    expect(result.current.summary.totalValue).toBe(0);
    expect(result.current.lastUpdated).toBeNull();
    expect(readStoredQuotes()).toEqual([]);
    expect(result.current.snapshots).toEqual([]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("backs off after an unreadable gateway response and an invalid success before recovering", async () => {
    jest.useFakeTimers();
    localStorage.setItem("portfolio_holdings", JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]));
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 502, json: async () => { throw new SyntaxError("HTML"); } })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ quotes: null }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ quotes: [validQuote("AAPL", 115)] }) });
    const { result } = renderHook(() => useInvestments());
    const advance = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
    await advance(999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await advance(2000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.current.snapshots).toEqual([]);
    await advance(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(result.current.error).toBeNull();
    expect(result.current.enhancedHoldings[0]).toMatchObject({ priceSource: "live", currentPrice: 115 });
  });

  it("stops retrying an invalid quote response and leaves the position valued at cost", async () => {
    jest.useFakeTimers();
    localStorage.setItem("portfolio_holdings", JSON.stringify([{ symbol: "AAPL", shares: 2, averageCost: 90 }]));
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    const { result } = renderHook(() => useInvestments());
    await act(async () => { await jest.advanceTimersByTimeAsync(30_000); });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(result.current.error).toMatch(/invalid response/i);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.enhancedHoldings[0]).toMatchObject({ priceSource: "costBasis", currentValue: 180 });
    expect(readStoredQuotes()).toEqual([]);
  });

  it("falls back to average cost when a quote fetch returns an error placeholder", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 10, averageCost: 150 },
      { symbol: "MSFT", shares: 5, averageCost: 300 },
    ];

    const quotes = new Map<string, StockQuote>([
      [
        "AAPL",
        {
          symbol: "AAPL",
          price: 175,
          change: 2,
          changePercent: 1.16,
          dayHigh: 176,
          dayLow: 172,
          open: 173,
          previousClose: 173,
          volume: 1000,
          marketCap: 0,
          name: "Apple Inc.",
          asOf: new Date().toISOString(),
          source: "finnhub",
        },
      ],
      [
        "MSFT",
        {
          symbol: "MSFT",
          price: 0,
          change: 0,
          changePercent: 0,
          dayHigh: 0,
          dayLow: 0,
          open: 0,
          previousClose: 0,
          volume: 0,
          marketCap: 0,
          name: "MSFT",
          error: "Failed to fetch",
        },
      ],
    ]);

    const enhanced = buildEnhanced(holdings, quotes, false);
    const summary = buildSummary(enhanced);

    expect(enhanced[0].currentValue).toBe(1750);
    expect(enhanced[1].currentValue).toBe(1500);
    expect(enhanced[1].gainLoss).toBe(0);
    expect(enhanced[1].dayChange).toBe(0);
    expect(summary.totalValue).toBe(3250);
    expect(summary.totalGainLoss).toBe(250);
    expect(summary.dayChange).toBe(20);
  });

  it("computes daily portfolio percent from the prior portfolio value", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 10, averageCost: 100 },
    ];

    const quotes = new Map<string, StockQuote>([
      [
        "AAPL",
        {
          symbol: "AAPL",
          price: 110,
          change: 10,
          changePercent: 10,
          dayHigh: 110,
          dayLow: 100,
          open: 100,
          previousClose: 100,
          volume: 1000,
          marketCap: 0,
          name: "Apple Inc.",
          asOf: new Date().toISOString(),
          source: "finnhub",
        },
      ],
    ]);

    const enhanced = buildEnhanced(holdings, quotes, false);
    const rawSummary = buildSummary(enhanced);
    const previousValue = rawSummary.totalValue - rawSummary.dayChange;
    const dayChangePercent = previousValue > 0 ? (rawSummary.dayChange / previousValue) * 100 : 0;

    expect(rawSummary.totalValue).toBe(1100);
    expect(rawSummary.dayChange).toBe(100);
    expect(dayChangePercent).toBe(10);
  });

  it("uses a saved quote for value without carrying its old day move", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 10, averageCost: 100 },
    ];
    const quotes = new Map<string, StockQuote>([
      ["AAPL", { ...validQuote("AAPL", 110), change: 10, changePercent: 10, isFallback: true }],
    ]);

    const [holding] = buildEnhanced(holdings, quotes, false);

    expect(holding.priceSource).toBe("saved");
    expect(holding.currentValue).toBe(1100);
    expect(holding.dayChange).toBe(0);
    expect(holding.dayChangePercent).toBe(0);
  });

  it("does not treat an old provider quote as current market data", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 10, averageCost: 100 },
    ];
    const oldAsOf = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const quotes = new Map<string, StockQuote>([
      [
        "AAPL",
        {
          ...validQuote("AAPL", 110),
          source: "finnhub",
          asOf: oldAsOf,
        },
      ],
    ]);

    const [holding] = buildEnhanced(holdings, quotes, false);
    expect(holding.priceSource).toBe("saved");
    expect(holding.dayChange).toBe(0);
    expect(canPersistPortfolioSnapshot(holdings, quotes)).toBe(false);
  });

  it("does not treat a source-less quote as current even with a recent timestamp", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 1, averageCost: 100 },
    ];
    const sourceLess = validQuote("AAPL", 110);
    delete sourceLess.source;
    const quotes = new Map([["AAPL", sourceLess]]);

    expect(buildEnhanced(holdings, quotes, false)[0].priceSource).toBe("saved");
    expect(canPersistPortfolioSnapshot(holdings, quotes)).toBe(false);
  });

  it("does not persist a portfolio snapshot when any holding falls back to cost basis", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 10, averageCost: 150 },
      { symbol: "MSFT", shares: 5, averageCost: 300 },
    ];

    const quotes = new Map<string, StockQuote>([
      [
        "AAPL",
        {
          symbol: "AAPL",
          price: 175,
          change: 2,
          changePercent: 1.16,
          dayHigh: 176,
          dayLow: 172,
          open: 173,
          previousClose: 173,
          volume: 1000,
          marketCap: 0,
          name: "Apple Inc.",
        },
      ],
      [
        "MSFT",
        {
          symbol: "MSFT",
          price: 0,
          change: 0,
          changePercent: 0,
          dayHigh: 0,
          dayLow: 0,
          open: 0,
          previousClose: 0,
          volume: 0,
          marketCap: 0,
          name: "MSFT",
          error: "Failed to fetch",
        },
      ],
    ]);

    expect(canPersistPortfolioSnapshot(holdings, quotes)).toBe(false);
  });

  it("does not persist a mixed-session portfolio valuation", () => {
    const holdings: PortfolioHolding[] = [
      { symbol: "AAPL", shares: 1, averageCost: 100 },
      { symbol: "MSFT", shares: 1, averageCost: 200 },
    ];
    const quotes = new Map<string, StockQuote>([
      ["AAPL", { ...validQuote("AAPL", 110), asOf: "2026-07-10T20:00:00.000Z" }],
      ["MSFT", { ...validQuote("MSFT", 210), asOf: "2026-07-11T20:00:00.000Z" }],
    ]);

    expect(canPersistPortfolioSnapshot(holdings, quotes)).toBe(false);
  });

  it("names holdings that fall back to cost basis after quote placeholders", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([
        { symbol: "AAPL", shares: 10, averageCost: 150 },
        { symbol: "MSFT", shares: 5, averageCost: 300 },
      ])
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        allFailed: false,
        quotes: [
          {
            symbol: "AAPL",
            price: 175,
            change: 2,
            changePercent: 1.16,
            dayHigh: 176,
            dayLow: 172,
            open: 173,
            previousClose: 173,
            volume: 1000,
            marketCap: 0,
            name: "Apple Inc.",
            asOf: new Date().toISOString(),
            source: "finnhub",
          },
          {
            symbol: "MSFT",
            price: 0,
            change: 0,
            changePercent: 0,
            dayHigh: 0,
            dayLow: 0,
            open: 0,
            previousClose: 0,
            volume: 0,
            marketCap: 0,
            name: "MSFT",
            error: "Failed to fetch",
          },
        ],
      }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Market quotes are temporarily unavailable for MSFT. Portfolio totals are using your saved cost basis where needed."
      );
    });
    expect(readStoredQuotes()).toEqual([
      expect.objectContaining({ symbol: "AAPL", price: 175 }),
    ]);
  });

  it("persists the quote cache and lastUpdated when one symbol keeps failing", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([
        { symbol: "AAPL", shares: 10, averageCost: 150 },
        { symbol: "MSFT", shares: 5, averageCost: 300 },
      ]),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        allFailed: false,
        quotes: [validQuote("AAPL", 175), errorQuote("MSFT", "Failed to fetch quote")],
      }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => expect(result.current.lastUpdated).not.toBeNull());
    expect(readStoredQuotes()).toEqual([
      expect.objectContaining({ symbol: "AAPL", price: 175 }),
    ]);
    // MSFT has no usable quote anywhere (fresh or last-good), so the daily
    // performance snapshot is still withheld.
    expect(result.current.snapshots).toHaveLength(0);
  });

  it("treats a structured all-failed 503 as a graceful fallback without retrying", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({
        quotes: [
          errorQuote(
            "AAPL",
            "Live price is temporarily unavailable right now. Try again in a few minutes.",
          ),
        ],
        rateLimited: true,
        allFailed: true,
      }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(
      () => {
        expect(result.current.error).toBe(
          "Market quotes are temporarily unavailable for AAPL. Portfolio totals are using your saved cost basis where needed.",
        );
      },
      { timeout: 4000 },
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result.current.enhancedHoldings[0]?.currentPrice).toBe(90);
  }, 10000);

  it("surfaces the cost-basis fallback when no symbols are eligible for live pricing", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "ZZZZ", shares: 2, averageCost: 40 }]),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: "This symbol is not eligible for live pricing.",
        quotes: [errorQuote("ZZZZ", "This symbol is not eligible for live pricing.")],
        rateLimited: false,
        allFailed: false,
      }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Market quotes are temporarily unavailable for ZZZZ. Portfolio totals are using your saved cost basis where needed.",
      );
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result.current.enhancedHoldings[0]?.currentPrice).toBe(40);
  });

  it("replaces the current day snapshot instead of leaving it stale", () => {
    const existing: PortfolioSnapshot[] = [
      { date: "2026-04-16", totalValue: 1000, totalCost: 900, holdingCount: 2 },
      { date: "2026-04-17", totalValue: 1100, totalCost: 900, holdingCount: 2 },
    ];

    const updated = upsertSnapshots(existing, {
      date: "2026-04-17",
      totalValue: 1250,
      totalCost: 950,
      holdingCount: 3,
    });

    expect(updated).toHaveLength(2);
    expect(updated[1]).toEqual({
      date: "2026-04-17",
      totalValue: 1250,
      totalCost: 950,
      holdingCount: 3,
    });
  });

  it("filters malformed persisted holdings at hydration", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([
        { symbol: " aapl ", shares: 2, averageCost: 150, purchaseDate: "2026-02-30" },
        { symbol: "MSFT", shares: "five", averageCost: 300 },
        null,
      ]),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({
        quotes: [errorQuote("AAPL", "Failed to fetch quote")],
        rateLimited: false,
        allFailed: true,
      }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => expect(result.current.holdings).toHaveLength(1));
    expect(result.current.holdings[0]).toEqual({ symbol: "AAPL", shares: 2, averageCost: 150 });
  });

  // The dashboard keys six memos and two D3 charts on these. A new array on
  // every render rebuilt the allocation donut on each keystroke in the filter.
  it("keeps the derived holdings and summary across a render that changed nothing", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 2, averageCost: 150 }]),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ allFailed: false, quotes: [validQuote("AAPL", 200)] }),
    });

    const { result, rerender } = renderHook(() => useInvestments());
    await waitFor(() => expect(result.current.enhancedHoldings[0]?.priceSource).toBe("live"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const { enhancedHoldings, summary } = result.current;
    rerender();

    expect(result.current.enhancedHoldings).toBe(enhancedHoldings);
    expect(result.current.summary).toBe(summary);
    expect(summary.totalValue).toBe(400);
  });

  it("keeps portfolio edits in memory and surfaces a failed durable write", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({
        quotes: [errorQuote("AAPL", "Failed to fetch quote")],
        rateLimited: false,
        allFailed: true,
      }),
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "QuotaExceededError");
    });

    const first = renderHook(() => useInvestments());
    act(() => {
      first.result.current.addHolding({ symbol: "AAPL", shares: 1, averageCost: 100 });
    });

    expect(first.result.current.holdings).toEqual([
      { symbol: "AAPL", shares: 1, averageCost: 100 },
    ]);
    await waitFor(() => expect(first.result.current.persistenceStatus).toBe("memory-only"));
    first.unmount();

    const second = renderHook(() => useInvestments());
    await waitFor(() => expect(second.result.current.holdings).toHaveLength(1));
    expect(second.result.current.holdings[0].symbol).toBe("AAPL");
  });

  it("does not let cached error placeholders suppress a fresh request", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]),
    );
    window.localStorage.setItem(
      "portfolio_quotes_cache",
      JSON.stringify({
        timestamp: Date.now(),
        quotes: [{ ...validQuote("AAPL", 0), error: "temporarily unavailable" }],
      }),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ quotes: [validQuote("AAPL", 110)], allFailed: false }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.enhancedHoldings[0]?.currentPrice).toBe(110));
    expect(readStoredQuotes()).toEqual([
      expect.objectContaining({ symbol: "AAPL", price: 110 }),
    ]);
    expect(readStoredQuotes().some((quote) => quote.error)).toBe(false);
  });

  it("paints cached quotes as saved values, then refreshes them in the background", async () => {
    const asOf = new Date(Date.now() - 60_000).toISOString();
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 2, averageCost: 90 }]),
    );
    window.localStorage.setItem(
      "portfolio_quotes_cache",
      JSON.stringify({
        timestamp: Date.now(),
        quotes: [{ ...validQuote("AAPL", 110), asOf }],
      }),
    );
    const response = createDeferred<{
      ok: boolean;
      status: number;
      json: () => Promise<unknown>;
    }>();
    global.fetch = jest.fn().mockReturnValue(response.promise);

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => expect(result.current.enhancedHoldings).toHaveLength(1));
    expect(result.current.enhancedHoldings[0]).toMatchObject({
      currentPrice: 110,
      priceSource: "saved",
      dayChange: 0,
      dayChangePercent: 0,
    });
    expect(result.current.lastUpdated?.toISOString()).toBe(asOf);
    expect(global.fetch).toHaveBeenCalledTimes(1);

    response.resolve({
      ok: true,
      status: 200,
      json: async () => ({ quotes: [validQuote("AAPL", 115)], allFailed: false }),
    });
    await waitFor(() =>
      expect(result.current.enhancedHoldings[0]).toMatchObject({
        currentPrice: 115,
        priceSource: "live",
      }),
    );
  });

  it("revalidates a visible long-lived tab once per cache window", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]),
    );
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ quotes: [validQuote("AAPL", 110)], allFailed: false }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ quotes: [validQuote("AAPL", 115)], allFailed: false }),
      });

    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(result.current.enhancedHoldings[0]?.currentPrice).toBe(110));

    const baseNow = Date.now();
    jest.spyOn(Date, "now").mockReturnValue(baseNow + 5 * 60 * 1000 + 1);
    act(() => window.dispatchEvent(new Event("focus")));

    await waitFor(() => expect(result.current.enhancedHoldings[0]?.currentPrice).toBe(115));
    expect(global.fetch).toHaveBeenCalledTimes(2);

    act(() => window.dispatchEvent(new Event("focus")));
    await act(async () => Promise.resolve());
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("describes a structured all-failed refresh as a saved-quote fallback", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]),
    );
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ quotes: [validQuote("AAPL", 110)], allFailed: false }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          quotes: [errorQuote("AAPL", "Live price is temporarily unavailable.")],
          allFailed: true,
        }),
      });

    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(result.current.enhancedHoldings[0]?.priceSource).toBe("live"));

    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.enhancedHoldings[0]?.priceSource).toBe("saved"));
    expect(result.current.error).toBe(
      "Market quotes are temporarily unavailable for AAPL. Portfolio totals are showing the last saved quote for those holdings.",
    );
  });

  it("preserves a last-good price when a later response fails for that symbol", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([
        { symbol: "AAPL", shares: 1, averageCost: 90 },
        { symbol: "MSFT", shares: 1, averageCost: 250 },
      ]),
    );
    const cachedAt = Date.now() - 1_000;
    const cachedPayload = {
      timestamp: cachedAt,
      quotes: [validQuote("AAPL", 100), validQuote("MSFT", 300)],
    };
    window.localStorage.setItem("portfolio_quotes_cache", JSON.stringify(cachedPayload));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        allFailed: false,
        quotes: [
          validQuote("AAPL", 105),
          { ...validQuote("MSFT", 0), error: "temporarily unavailable" },
        ],
      }),
    });

    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(result.current.holdings).toHaveLength(2));

    act(() => result.current.refetch());

    await waitFor(() =>
      expect(result.current.error).toContain("showing the last saved quote"),
    );
    expect(result.current.enhancedHoldings.find((holding) => holding.symbol === "AAPL")?.currentPrice)
      .toBe(105);
    expect(result.current.enhancedHoldings.find((holding) => holding.symbol === "MSFT")?.currentPrice)
      .toBe(300);
    expect(result.current.enhancedHoldings.find((holding) => holding.symbol === "MSFT")?.priceSource)
      .toBe("saved");
    // The prior usable MSFT quote remains cached under its original per-symbol
    // timestamp; AAPL's successful response advances only AAPL.
    const cache = readStoredQuoteCache();
    expect(cache.version).toBe(2);
    expect(readStoredQuotes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ symbol: "AAPL", price: 105 }),
        expect.objectContaining({ symbol: "MSFT", price: 300 }),
      ]),
    );
    expect(
      cache.entries?.find((entry) => entry.quote.symbol === "MSFT")?.fetchedAt,
    ).toBe(cachedAt);
    // A cached fallback stays visible but cannot be written into today's
    // performance history as though it came from the current response.
    expect(result.current.snapshots).toEqual([]);
  });

  it("ignores an older overlapping response after the holdings set changes", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 1, averageCost: 90 }]),
    );
    const first = createDeferred<{ ok: boolean; status: number; json: () => Promise<unknown> }>();
    const second = createDeferred<{ ok: boolean; status: number; json: () => Promise<unknown> }>();
    global.fetch = jest.fn().mockImplementation((input: string) => {
      const symbols = new URL(input, "http://localhost").searchParams.get("symbols");
      return symbols === "AAPL,MSFT" ? second.promise : first.promise;
    });

    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));

    act(() => {
      result.current.addHolding({ symbol: "MSFT", shares: 1, averageCost: 250 });
    });
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));

    second.resolve({
      ok: true,
      status: 200,
      json: async () => ({
        allFailed: false,
        quotes: [validQuote("AAPL", 105), validQuote("MSFT", 305)],
      }),
    });
    await waitFor(() =>
      expect(result.current.enhancedHoldings.find((holding) => holding.symbol === "MSFT")?.currentPrice)
        .toBe(305),
    );

    first.resolve({
      ok: true,
      status: 200,
      json: async () => ({ allFailed: false, quotes: [validQuote("AAPL", 95)] }),
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.enhancedHoldings.find((holding) => holding.symbol === "AAPL")?.currentPrice)
      .toBe(105);
    expect(result.current.enhancedHoldings.find((holding) => holding.symbol === "MSFT")?.currentPrice)
      .toBe(305);
  });

  it("downgrades prior quotes to saved values after a thrown refresh failure", async () => {
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([{ symbol: "AAPL", shares: 2, averageCost: 90 }]),
    );
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ allFailed: false, quotes: [validQuote("AAPL", 110)] }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: "Too many requests" }),
      });

    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(result.current.enhancedHoldings[0]?.priceSource).toBe("live"));

    act(() => result.current.refetch());

    await waitFor(() => expect(result.current.error).toMatch(/HTTP 429/));
    expect(result.current.enhancedHoldings[0]).toMatchObject({
      currentPrice: 110,
      priceSource: "saved",
      dayChange: 0,
      dayChangePercent: 0,
    });
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("values a holding at the route's saved quote without calling it live", async () => {
    const tradedAt = new Date(Date.now() - 9 * 60_000).toISOString();
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify([
        { symbol: "AAPL", shares: 10, averageCost: 50 },
        { symbol: "MSFT", shares: 1, averageCost: 50 },
      ]),
    );
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        allFailed: false,
        rateLimited: true,
        quotes: [
          { ...validQuote("AAPL", 100), asOf: new Date().toISOString(), isFallback: true },
          { ...validQuote("MSFT", 60), asOf: tradedAt },
        ],
      }),
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => expect(result.current.enhancedHoldings[0]?.currentPrice).toBe(100));
    expect(result.current.enhancedHoldings[0]).toMatchObject({ priceSource: "saved", dayChange: 0 });
    expect(result.current.summary.dayChange).toBe(1);
    expect(result.current.snapshots).toHaveLength(0);
    expect(readStoredQuotes().map((quote) => quote.symbol)).toEqual(["MSFT"]);
    // The stamp is the live quote's trade time, not the saved one's.
    expect(result.current.lastUpdated?.toISOString()).toBe(tradedAt);
    expect(result.current.error).toMatch(/AAPL/);
  });

  it("asks for the symbols that have waited longest first, so refreshes reach a whole large portfolio", async () => {
    const symbols = Array.from({ length: 150 }, (_, index) => `T${String(index).padStart(3, "0")}`);
    window.localStorage.setItem(
      "portfolio_holdings",
      JSON.stringify(symbols.map((symbol) => ({ symbol, shares: 1, averageCost: 50 }))),
    );
    // The route prices the first 45 symbols it is asked for in each refresh.
    let left = 45;
    const priced = new Set<string>();
    global.fetch = jest.fn().mockImplementation(async (input: string) => {
      const asked = new URL(input, "http://localhost").searchParams.get("symbols")!.split(",");
      const quotes = asked.map((symbol) => {
        if (left === 0) return errorQuote(symbol, "Try again in a few minutes.");
        left -= 1;
        priced.add(symbol);
        return validQuote(symbol, 75);
      });
      return { ok: true, status: 200, json: async () => ({ allFailed: false, quotes }) };
    });
    const now = jest.spyOn(Date, "now");
    const start = Date.parse(new Date().toISOString());
    now.mockReturnValue(start);

    const { result } = renderHook(() => useInvestments());
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(6));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(priced.size).toBe(45);

    for (const [refresh, expected] of [[1, 90], [2, 135], [3, 150]]) {
      left = 45;
      now.mockReturnValue(start + refresh * 5 * 60_000);
      act(() => result.current.refetch());
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(6 * (refresh + 1)));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(priced.size).toBe(expected);
    }
    now.mockRestore();
  });

  it("batches portfolios larger than the 25-symbol route limit", async () => {
    const holdings = Array.from({ length: 26 }, (_, index) => ({
      symbol: `T${String(index).padStart(2, "0")}`,
      shares: 1,
      averageCost: 50,
    }));
    window.localStorage.setItem("portfolio_holdings", JSON.stringify(holdings));
    global.fetch = jest.fn().mockImplementation(async (input: string) => {
      const url = new URL(input, "http://localhost");
      const symbols = url.searchParams.get("symbols")?.split(",") ?? [];
      return {
        ok: true,
        status: 200,
        json: async () => ({
          allFailed: false,
          quotes: symbols.map((symbol) => validQuote(symbol, 75)),
        }),
      };
    });

    const { result } = renderHook(() => useInvestments());

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
    const requestedBatchSizes = (global.fetch as jest.Mock).mock.calls
      .map(([input]: [string]) =>
        new URL(input, "http://localhost").searchParams.get("symbols")?.split(",").length ?? 0,
      )
      .sort((a, b) => a - b);
    expect(requestedBatchSizes).toEqual([1, 25]);
    await waitFor(() => expect(result.current.enhancedHoldings).toHaveLength(26));
    expect(result.current.error).toBeNull();
  });
});
