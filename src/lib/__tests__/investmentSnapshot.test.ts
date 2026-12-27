import { buildInvestmentSnapshot } from "../investmentSnapshot";

describe("buildInvestmentSnapshot", () => {
  it("rejects impossible calendar dates from price history", () => {
    const snapshot = buildInvestmentSnapshot("TEST", "2026-03-01T00:00:00.000Z", {
      price: [
        { report_date: "2026-02-28", open: 10, high: 11, low: 9, close: 10, volume: 100 },
        { report_date: "2026-02-30", open: 10, high: 11, low: 9, close: 10, volume: 100 },
      ],
    });

    expect(snapshot.sections.price).toEqual([
      { date: "2026-02-28", open: 10, high: 11, low: 9, close: 10, volume: 100 },
    ]);
    expect(snapshot.freshness?.sections.price).toBe("2026-02-28");
  });

  it("normalizes sections, deduplicates/sorts prices, and caps output", () => {
    const rawPrice = Array.from({ length: 300 }, (_, index) => {
      const date = new Date(Date.UTC(2025, 0, 1 + index));
      return {
        report_date: date.toISOString().slice(0, 10),
        open: 100 + index,
        high: 101 + index,
        low: 99 + index,
        close: 100 + index,
        volume: 1000 + index,
      };
    });
    rawPrice.push({
      report_date: "2025-05-15",
      open: 900,
      high: 901,
      low: 899,
      close: 900,
      volume: 9000,
    });
    rawPrice.push({
      report_date: "2025-05-15",
      open: Number.NaN,
      high: 0,
      low: 0,
      close: 0,
      volume: 0,
    });
    const rawNews = Array.from({ length: 25 }, (_, index) => ({
      uuid: `n-${index}`,
      title: `Headline ${index}`,
      publisher: "Test",
      report_date: "2026-03-16",
    }));

    const snapshot = buildInvestmentSnapshot("AAPL", "2026-03-16T08:00:00.000Z", {
      info: [
        {
          symbol: "AAPL",
          sector: "Technology",
          industry: "Consumer Electronics",
        },
      ],
      fundamentals: {
        ttmPe: [{ ttm_pe: 28.4 }],
        ttmEps: [{ tailing_eps: 7.12 }],
        marketCap: [{ market_capitalization: 2900000000000 }],
        psRatio: [{ ps_ratio: 7.9 }],
        pbRatio: [{ pb_ratio: 41.2 }],
        pegRatio: [{ peg_ratio: 2.1 }],
      },
      profitability: {
        roe: [{ roe: 0.33 }],
        roa: [{ roa: 0.19 }],
        roic: [{ roic: 0.28 }],
        equityMultiplier: [{ equity_multiplier: 2.7 }],
        assetTurnover: [{ asset_turnover: 0.8 }],
      },
      margins: {
        quarterly_gross: [{ gross_margin: 0.46 }],
        quarterly_operating: [{ operating_margin: 0.31 }],
        quarterly_net: [{ net_margin: 0.24 }],
        quarterly_ebitda: [{ ebitda_margin: 0.35 }],
        quarterly_fcf: [{ fcf_margin: 0.26 }],
      },
      growth: {
        annual_revenue: [{ yoy_growth: 0.085 }],
        annual_operating_income: [{ yoy_growth: 0.091 }],
        annual_net_income: [{ yoy_growth: 0.074 }],
        annual_fcf: [{ yoy_growth: 0.102 }],
        quarterly_eps: [{ yoy_growth: 0.066 }],
      },
      income_statement: { quarterly: [], annual: [] },
      balance_sheet: { quarterly: [], annual: [] },
      cash_flow: { quarterly: [], annual: [] },
      wacc: [{ wacc: 0.084, cost_of_equity: 0.1, cost_of_debt: 0.05, tax_rate_for_calcs: 0.21 }],
      industry: {
        ttm_pe: [{ industry_pe: 31.2 }],
        ps_ratio: [{ industry_ps_ratio: 8.4 }],
        pb_ratio: [{ industry_pb_ratio: 45.0 }],
        roe: [{ industry_roe: 0.24 }],
        roa: [{ industry_roa: 0.12 }],
        gross_margin: [{ industry_gross_margin: 0.39 }],
        ebitda_margin: [{ industry_ebitda_margin: 0.28 }],
        net_margin: [{ industry_net_margin: 0.18 }],
      },
      beta: [{ period: "5y", beta: 1.12 }],
      news: rawNews,
      price: rawPrice,
    });

    expect(snapshot.source).toBe("prefetched");
    const prices = snapshot.sections.price as Array<{ date: string; close: number }>;

    expect(prices).toHaveLength(252);
    expect(snapshot.sections.news).toHaveLength(10);
    expect(snapshot.capabilities.news).toBe(true);
    expect(snapshot.capabilities.price).toBe(true);
    expect(snapshot.capabilities).not.toHaveProperty("dcf");
    expect(snapshot.sections).not.toHaveProperty("dcf");
    expect(snapshot.sections.info).toMatchObject({
      shortName: "Apple Inc.",
      longName: "Apple Inc.",
    });
    expect(snapshot.freshness).toEqual({
      snapshotBuiltAt: "2026-03-16T08:00:00.000Z",
      sections: {
        price: "2025-10-27",
      },
    });
    expect(snapshot.sections.fundamentals).toMatchObject({ ttmPe: 28.4 });
    // Return metrics are scaled from fractions to percentage units; the equity
    // multiplier and asset turnover are plain ratios and pass through as-is.
    expect(snapshot.sections.profitability).toMatchObject({
      roe: 33,
      equityMultiplier: 2.7,
      assetTurnover: 0.8,
    });
    expect(prices[0]).toMatchObject({
      date: "2025-02-18",
      close: 148,
    });
    expect(prices.at(-1)).toMatchObject({
      date: "2025-10-27",
      close: 399,
    });
  });
});

describe("investment provider rows", () => {
  const builtAt = "2026-10-02T21:00:00Z";
  const price = { date: "2026-10-02", open: 12, high: 14, low: 10, close: 13, volume: 100 };

  it("accepts zero volume, numeric strings and prices exactly on the day's limits", () => {
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, {
      price: [{ ...price, open: "10", close: "14", volume: "0" }],
    });
    expect(snapshot.sections.price).toEqual([{ ...price, open: 10, close: 14, volume: 0 }]);
    expect(snapshot.freshness?.sections.price).toBe(price.date);
  });

  it.each([
    { date: null }, { open: 0 }, { high: 0 }, { low: -1 }, { close: 0 },
    { volume: -1 }, { volume: "unknown" }, { low: 12.5 }, { high: 12.5 },
  ])("rejects invalid price data %j without claiming coverage", (invalid) => {
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, { price: [{ ...price, ...invalid }] });
    expect(snapshot.sections.price).toBeUndefined();
    expect(snapshot.capabilities.price).toBe(false);
    expect(snapshot.freshness?.sections.price).toBeUndefined();
  });

  it("keeps a valid price when a provider array also contains a missing row", () => {
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, { price: [null, price, {}] });
    expect(snapshot.sections.price).toEqual([price]);
  });

  it("keeps only named officers with a title and normalizes both pay formats", () => {
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, {
      officers: [
        { name: "   ", title: "VP" },
        { name: "Missing title" },
        { name: "  Ana    Cruz ", title: "CEO", born: 1970, age: 56, pay: 100 },
        { name: "Robin Lee", title: "CFO", yearBorn: 1981, pay: 0, totalPay: 120 },
      ],
    });
    expect(snapshot.sections.officers).toEqual([
      { name: "Ana Cruz", title: "CEO", yearBorn: 1970, age: 56, totalPay: 100 },
      { name: "Robin Lee", title: "CFO", yearBorn: 1981, totalPay: 120 },
    ]);
    expect(snapshot.capabilities.officers).toBe(true);
  });

  it("ignores missing officer records without losing a valid officer or price", () => {
    const officer = { name: "Ana Cruz", title: "CEO" };
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, { price: [price], officers: [null, officer] });
    expect(snapshot.sections.officers).toEqual([officer]);
    expect(snapshot.sections.price).toEqual([price]);
  });

  it("filters blank and missing news rows before applying the ten-story cap", () => {
    const stories = Array.from({ length: 12 }, (_, i) => ({ title: `Story ${i}` }));
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, { news: [null, {}, { title: "   " }, ...stories] });
    expect(snapshot.sections.news).toEqual(stories.slice(0, 10));
  });

  it("leaves malformed sections unavailable while keeping usable data", () => {
    const snapshot = buildInvestmentSnapshot("TEST", builtAt, {
      price: [price], news: { items: [] }, officers: [{ name: 42 }], fundamentals: { error: "timeout" },
    });
    expect(snapshot.capabilities).toMatchObject({ price: true, news: false, officers: false, fundamentals: false });
  });
});
