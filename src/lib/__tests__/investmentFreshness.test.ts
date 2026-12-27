import {
  buildInvestmentFreshness,
  getPriceAsOf,
  normalizeInvestmentFreshness,
  normalizeInvestmentSnapshot,
  mergeInvestmentSnapshots,
  replaceSnapshotPrice,
} from "../investmentFreshness";
import type { InvestmentSnapshot } from "@/types/investment";

describe("replaceSnapshotPrice", () => {
  const prior: InvestmentSnapshot = {
    symbol: "AAPL",
    source: "prefetched",
    lastUpdated: "2026-08-14T23:00:00.000Z",
    freshness: {
      snapshotBuiltAt: "2026-08-14T23:00:00.000Z",
      sections: { price: "2026-08-14" },
      retainedSections: ["price", "fundamentals"],
    },
    capabilities: { price: true, fundamentals: true },
    sections: {
      price: [{ date: "2026-08-14", open: 9, high: 10, low: 8, close: 9, volume: 90 }],
      fundamentals: { ttmPe: 25 },
    },
  };
  const priced = (date: string): InvestmentSnapshot => ({
    symbol: "AAPL",
    source: "prefetched",
    lastUpdated: null,
    freshness: { snapshotBuiltAt: null, sections: { price: date } },
    capabilities: { price: true },
    sections: {
      price: [{ date, open: 10, high: 11, low: 9, close: 10, volume: 100 }],
    },
  });

  it("advances the price and leaves every other section and date as they were", () => {
    const result = replaceSnapshotPrice(prior, priced("2026-09-25"));

    expect(result.sections.price).toEqual(priced("2026-09-25").sections.price);
    expect(result.sections.fundamentals).toEqual({ ttmPe: 25 });
    expect(result.lastUpdated).toBe("2026-08-14T23:00:00.000Z");
    expect(result.freshness).toEqual({
      snapshotBuiltAt: "2026-08-14T23:00:00.000Z",
      sections: { price: "2026-09-25" },
      retainedSections: ["fundamentals"],
    });
  });

  it("keeps the prior price when the new one is older or missing", () => {
    expect(replaceSnapshotPrice(prior, priced("2026-08-13")).sections.price).toEqual(
      prior.sections.price
    );

    const unpriced = replaceSnapshotPrice(prior, {
      ...priced("2026-09-25"),
      freshness: { snapshotBuiltAt: null, sections: {} },
      sections: {},
    });
    expect(unpriced.freshness?.sections.price).toBe("2026-08-14");
    expect(unpriced.freshness?.retainedSections).toEqual(["price", "fundamentals"]);
  });
});

describe("investmentFreshness", () => {
  it("derives the latest saved price date from date and report_date rows", () => {
    expect(
      getPriceAsOf([
        { report_date: "2026-03-14", close: 195 },
        { date: "2026-03-15", close: 198 },
      ])
    ).toBe("2026-03-15");
  });

  it("prunes empty freshness sections", () => {
    expect(
      buildInvestmentFreshness({
        snapshotBuiltAt: "2026-03-16T08:00:00.000Z",
        sections: {
          price: "2026-03-15",
          news: null,
          growth: "",
        },
      })
    ).toEqual({
      snapshotBuiltAt: "2026-03-16T08:00:00.000Z",
      sections: {
        price: "2026-03-15",
      },
    });
  });

  it("preserves persisted freshness values over recomputed section dates", () => {
    const freshness = normalizeInvestmentFreshness({
      lastUpdated: "2026-03-16T08:00:00.000Z",
      freshness: {
        snapshotBuiltAt: "2026-03-17T08:00:00.000Z",
        sections: {
          price: "2026-03-14",
        },
      },
      sections: {
        price: [
          { date: "2026-03-15", close: 198 },
        ],
      },
    });

    expect(freshness).toEqual({
      snapshotBuiltAt: "2026-03-17T08:00:00.000Z",
      sections: {
        price: "2026-03-14",
      },
    });
  });

  it("normalizes snapshots by backfilling freshness from the latest available price date", () => {
    const snapshot = normalizeInvestmentSnapshot({
      symbol: "AAPL",
      source: "prefetched",
      lastUpdated: "2026-03-16T08:00:00.000Z",
      capabilities: {
        info: true,
        price: true,
        compare: true,
      },
      sections: {
        info: { shortName: "Apple" },
        price: [
          { report_date: "2026-03-14", open: 192, high: 197, low: 191, close: 195, volume: 1000 },
          { date: "2026-03-15", open: 195, high: 199, low: 194, close: 198, volume: 1200 },
        ],
      },
    });

    expect(snapshot.freshness).toEqual({
      snapshotBuiltAt: "2026-03-16T08:00:00.000Z",
      sections: {
        price: "2026-03-15",
      },
    });
  });

  it("suppresses the legacy EPS-based DCF section", () => {
    const snapshot = normalizeInvestmentSnapshot({
      symbol: "AAPL",
      source: "prefetched",
      lastUpdated: "2026-03-16T08:00:00.000Z",
      capabilities: { price: true, dcf: true },
      sections: {
        price: [{ date: "2026-03-15", open: 10, high: 11, low: 9, close: 10, volume: 100 }],
        dcf: { fairValue: 999, recommendation: "Buy" },
      },
    } as unknown as InvestmentSnapshot);

    expect(snapshot.capabilities).not.toHaveProperty("dcf");
    expect(snapshot.sections).not.toHaveProperty("dcf");
  });

  it("recomputes capabilities from meaningful served data", () => {
    const snapshot = normalizeInvestmentSnapshot({
      symbol: "SPY",
      source: "prefetched",
      lastUpdated: "2026-03-16T08:00:00.000Z",
      capabilities: {
        fundamentals: true,
        profitability: true,
        margins: true,
        compare: true,
      },
      sections: {
        info: { shortName: "SPDR S&P 500 ETF Trust" },
        fundamentals: {},
        profitability: [{}],
        margins: [{}],
      },
    });

    expect(snapshot.capabilities).toMatchObject({
      info: true,
      fundamentals: false,
      profitability: false,
      margins: false,
      compare: false,
    });
  });

  it("retains a prior meaningful section after a partial refresh", () => {
    const merged = mergeInvestmentSnapshots(
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-17T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-17T08:00:00.000Z",
          sections: { price: "2026-03-16" },
        },
        capabilities: { price: true, fundamentals: false },
        sections: {
          price: [{ date: "2026-03-16", open: 10, high: 11, low: 9, close: 10, volume: 100 }],
          fundamentals: {},
        },
      },
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-10T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-10T08:00:00.000Z",
          sections: { price: "2026-03-09" },
        },
        capabilities: { price: true, fundamentals: true },
        sections: {
          price: [{ date: "2026-03-09", open: 9, high: 10, low: 8, close: 9, volume: 90 }],
          fundamentals: { ttmPe: 25 },
        },
      }
    );

    expect(merged.sections.fundamentals).toEqual({ ttmPe: 25 });
    expect(merged.capabilities.fundamentals).toBe(true);
    expect(merged.freshness).toMatchObject({
      snapshotBuiltAt: "2026-03-17T08:00:00.000Z",
      sections: { price: "2026-03-16" },
      retainedSections: ["fundamentals"],
    });
  });

  it("retains prior price history when fresh-dated raw rows normalize to nothing", () => {
    const merged = mergeInvestmentSnapshots(
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-17T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-17T08:00:00.000Z",
          sections: {},
        },
        capabilities: { price: false },
        sections: {},
      },
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-10T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-10T08:00:00.000Z",
          sections: { price: "2026-03-09" },
        },
        capabilities: { price: true },
        sections: {
          price: [{ date: "2026-03-09", open: 9, high: 10, low: 8, close: 9, volume: 90 }],
        },
      }
    );

    expect(merged.sections.price).toEqual([
      { date: "2026-03-09", open: 9, high: 10, low: 8, close: 9, volume: 90 },
    ]);
    expect(merged.capabilities.price).toBe(true);
    expect(merged.freshness).toMatchObject({
      sections: { price: "2026-03-09" },
      retainedSections: ["price"],
    });
  });

  it("does not replace newer prior price history with an older normalized subset", () => {
    const merged = mergeInvestmentSnapshots(
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-17T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-17T08:00:00.000Z",
          sections: { price: "2026-03-07" },
        },
        capabilities: { price: true },
        sections: {
          price: [{ date: "2026-03-07", open: 8, high: 9, low: 7, close: 8, volume: 80 }],
        },
      },
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-10T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-10T08:00:00.000Z",
          sections: { price: "2026-03-09" },
        },
        capabilities: { price: true },
        sections: {
          price: [{ date: "2026-03-09", open: 9, high: 10, low: 8, close: 9, volume: 90 }],
        },
      }
    );

    expect(merged.sections.price).toEqual([
      { date: "2026-03-09", open: 9, high: 10, low: 8, close: 9, volume: 90 },
    ]);
    expect(merged.freshness).toMatchObject({
      sections: { price: "2026-03-09" },
      retainedSections: ["price"],
    });
  });

  it("fills missing fields from the prior valid section and marks the merge", () => {
    const merged = mergeInvestmentSnapshots(
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-17T08:00:00.000Z",
        capabilities: { fundamentals: true },
        sections: { fundamentals: { ttmPe: 28 } },
      },
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-10T08:00:00.000Z",
        capabilities: { fundamentals: true },
        sections: { fundamentals: { ttmPe: 25, marketCap: 3_000_000 } },
      },
    );

    expect(merged.sections.fundamentals).toEqual({
      ttmPe: 28,
      marketCap: 3_000_000,
    });
    expect(merged.freshness?.retainedSections).toEqual(["fundamentals"]);
  });

  it("retains a missing annual statement while accepting new quarterly rows", () => {
    const merged = mergeInvestmentSnapshots(
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-17T08:00:00.000Z",
        capabilities: { income_statement: true },
        sections: {
          income_statement: {
            quarterly: [{ period: "Q1", revenue: 110 }],
            annual: { error: "provider failed" },
          } as never,
        },
      },
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-10T08:00:00.000Z",
        capabilities: { income_statement: true },
        sections: {
          income_statement: {
            quarterly: [{ period: "Q4", revenue: 100 }],
            annual: [{ period: "FY", revenue: 400 }],
          },
        },
      },
    );

    expect(merged.sections.income_statement).toEqual({
      quarterly: [{ period: "Q1", revenue: 110 }],
      annual: [{ period: "FY", revenue: 400 }],
    });
    expect(merged.freshness?.retainedSections).toEqual(["income_statement"]);
  });

  it("retains full prior price coverage when a same-date refresh collapses to one row", () => {
    const priorPrice = Array.from({ length: 20 }, (_, index) => ({
      date: `2026-03-${String(index + 1).padStart(2, "0")}`,
      open: 100 + index,
      high: 102 + index,
      low: 99 + index,
      close: 101 + index,
      volume: 1_000 + index,
    }));
    const merged = mergeInvestmentSnapshots(
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-21T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-21T08:00:00.000Z",
          sections: { price: "2026-03-20" },
        },
        capabilities: { price: true },
        sections: { price: [priorPrice.at(-1)!] },
      },
      {
        symbol: "AAPL",
        source: "prefetched",
        lastUpdated: "2026-03-20T08:00:00.000Z",
        freshness: {
          snapshotBuiltAt: "2026-03-20T08:00:00.000Z",
          sections: { price: "2026-03-20" },
        },
        capabilities: { price: true },
        sections: { price: priorPrice },
      },
    );

    expect(merged.sections.price).toHaveLength(20);
    expect(merged.freshness?.retainedSections).toEqual(["price"]);
  });
});

describe("partial snapshot updates", () => {
  function snapshot(sections: InvestmentSnapshot["sections"], day: string): InvestmentSnapshot {
    return {
      symbol: "TEST", source: "prefetched", lastUpdated: day, capabilities: {}, sections,
      freshness: {
        snapshotBuiltAt: day,
        sections: {
          ...(sections.industry ? { industry: day } : {}),
          ...(sections.fundamentals ? { fundamentals: day } : {}),
        },
      },
    };
  }

  it("finds the latest valid calendar date in a mixed, unordered history", () => {
    expect(getPriceAsOf([
      null, {}, { date: "2024-02-29" }, { report_date: "2026-02-30" }, { date: "2024-02-28" }, "invalid",
    ])).toBe("2024-02-29");
    expect(getPriceAsOf([{ date: "2025-02-29" }, { date: 0 }])).toBeNull();
  });

  it("matches industry rows by metric, keeps valid zeros and preserves the older section date", () => {
    const prior = snapshot({ industry: [
      { metric: "ROE", stockValue: 8, industryValue: 7 },
      { metric: "PE", stockValue: 14, industryValue: 10 },
      { metric: "PS", stockValue: 2, industryValue: 1 },
    ] }, "2026-09-01");
    const current = snapshot({ industry: [
      { metric: "PE", stockValue: 15, industryValue: null },
      { metric: "ROE", stockValue: 0, industryValue: 9 },
      { metric: "PB", stockValue: 3, industryValue: 4 },
    ] }, "2026-10-01");
    const result = mergeInvestmentSnapshots(current, prior);
    expect(result.sections.industry).toEqual([
      { metric: "PE", stockValue: 15, industryValue: 10 },
      { metric: "ROE", stockValue: 0, industryValue: 9 },
      { metric: "PB", stockValue: 3, industryValue: 4 },
      { metric: "PS", stockValue: 2, industryValue: 1 },
    ]);
    expect(result.freshness).toEqual({
      snapshotBuiltAt: "2026-10-01", sections: { industry: "2026-09-01" }, retainedSections: ["industry"],
    });
    expect(current.sections.industry).toHaveLength(3);
    expect(prior.sections.industry).toHaveLength(3);
  });

  it("fills empty or failed nested values without replacing a newer explicit zero", () => {
    const prior = snapshot({ fundamentals: { ttmPe: 18, ttmEps: 9, marketCap: 12 } }, "2026-09-01");
    const current = snapshot({ fundamentals: { ttmPe: "", ttmEps: 0, marketCap: { error: "timeout" } } }, "2026-10-01");
    const result = mergeInvestmentSnapshots(current, prior);
    expect(result.sections.fundamentals).toEqual({ ttmPe: 18, ttmEps: 0, marketCap: 12 });
    expect(result.freshness?.sections.fundamentals).toBe("2026-09-01");
    expect(result.freshness?.retainedSections).toEqual(["fundamentals"]);
  });

  it.each([
    [19, 1, false],
    [20, 15, true],
    [20, 16, false],
    [21, 16, true],
    [21, 17, false],
  ] as const)("checks the coverage threshold for %i prior and %i current price rows", (before, after, retain) => {
    const prices = (count: number, month: string) => Array.from({ length: count }, (_, index) => ({
      date: `2026-${month}-${String(index + 1).padStart(2, "0")}`, close: 100,
    }));
    const prior = snapshot({ price: prices(before, "09") }, "2026-09-30");
    const current = snapshot({ price: prices(after, "10") }, "2026-10-31");
    const expected = retain ? prior : current;
    const merged = mergeInvestmentSnapshots(current, prior);
    expect(merged.sections.price).toEqual(expected.sections.price);
    expect(merged.freshness?.sections.price).toBe(getPriceAsOf(expected.sections.price));
    expect(merged.freshness?.retainedSections).toEqual(retain ? ["price"] : undefined);
    expect(replaceSnapshotPrice(prior, current).sections.price).toEqual(expected.sections.price);
  });
});
