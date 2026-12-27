import { transformIndustryWithStockValues, transformSection } from "../investmentTransforms";

describe("transformSection info", () => {
  it.each([
    [{ ticker: "ZXQ", longName: " Zed Corp ", shortName: "zxq" }, "Zed Corp"],
    [{ symbol: "ZXQ", long_name: "ZXQ", short_name: " Zed " }, "Zed"],
    [{ ticker: "ZXQ", displayName: " Zed Display " }, "Zed Display"],
    [{ symbol: "ZXQ", name: "   " }, "ZXQ"],
  ] as const)("resolves a provider name or ticker for %j", (row, name) => {
    expect(transformSection("info", [row])).toMatchObject({ shortName: name, longName: name });
  });

  it("preserves provider company names when available", () => {
    const result = transformSection("info", [
      {
        symbol: "V",
        short_name: "Visa",
        long_name: "Visa Inc.",
        sector: "Financial Services",
        industry: "Credit Services",
      },
    ]) as {
      shortName?: string;
      longName?: string;
      sector?: string;
      industry?: string;
    };

    expect(result).toMatchObject({
      shortName: "Visa",
      longName: "Visa Inc.",
      sector: "Financial Services",
      industry: "Credit Services",
    });
  });

  it("falls back to curated company names when provider names are missing", () => {
    const result = transformSection("info", [
      {
        symbol: "BRK-B",
      },
    ]) as {
      shortName?: string;
      longName?: string;
    };

    expect(result.shortName).toBe("Berkshire Hathaway Inc.");
    expect(result.longName).toBe("Berkshire Hathaway Inc.");
  });
});

describe("provider time series", () => {
  it("finds the latest non-null observation without changing provider order", () => {
    const series = [{ ttm_pe: 8 }, { ttm_pe: "12.5" }, null, { ttm_pe: null }];
    const original = [...series];
    expect(transformSection("fundamentals", { ttmPe: series })).toMatchObject({ ttmPe: 12.5 });
    expect(series).toEqual(original);
  });

  it.each(["", "   ", false, [], "N/A", "Infinity"])(
    "does not publish an invalid latest value %p as a zero or an older observation",
    (value) => {
      expect(transformSection("growth", {
        annual_revenue: [{ yoy_growth: 0.25 }, { yoy_growth: value }],
        annual_net_income: [{ yoy_growth: 0 }],
      })).toEqual([{ metric: "Net Income YoY", yoyGrowth: 0 }]);
    }
  );

  it("scales returns to percentages while preserving turnover and multiplier ratios", () => {
    expect(transformSection("profitability", {
      roe: [{ roe: -0.125 }], roa: [{ roa: 0 }], roic: [{ roic: "0.25" }],
      equityMultiplier: [{ equity_multiplier: "3.5" }], assetTurnover: [{ asset_turnover: 0.75 }],
    })).toEqual({ roe: -12.5, roa: 0, roic: 25, equityMultiplier: 3.5, assetTurnover: 0.75 });
  });

  it("keeps each quarterly margin in the right column and preserves negative margins", () => {
    expect(transformSection("margins", {
      quarterly_gross: [{ gross_margin: 0.5 }],
      quarterly_operating: [{ operating_margin: "0.25" }],
      quarterly_net: [{ net_margin: 0 }],
      quarterly_ebitda: [{ ebitda_margin: 0.125 }],
      quarterly_fcf: [{ fcf_margin: -0.125 }],
    })).toEqual([{ grossMargin: 50, operatingMargin: 25, netMargin: 0, ebitdaMargin: 12.5, fcfMargin: -12.5 }]);
  });

  it("matches industry metrics by field and scales both sides consistently", () => {
    const rows = transformIndustryWithStockValues(
      {
        ttm_pe: [{ industry_pe: 17 }], roe: [{ industry_roe: 0.25 }],
        gross_margin: [{ industry_gross_margin: "0.5" }], net_margin: [{ industry_net_margin: 0 }],
        ebitda_margin: [{ industry_ebitda_margin: "unavailable" }],
      },
      { ttmPe: [{ ttm_pe: 21 }], psRatio: [{ ps_ratio: 1 }] },
      { roe: [{ roe: -0.125 }] },
      { quarterly_gross: [{ gross_margin: 0.75 }] },
    );
    expect(rows).toEqual([
      { metric: "P/E (TTM)", value: 21, industryAvg: 17 },
      { metric: "ROE", value: -12.5, industryAvg: 25 },
      { metric: "Gross Margin", value: 75, industryAvg: 50 },
      { metric: "Net Margin", value: undefined, industryAvg: 0 },
    ]);
  });

  it.each(["income_statement", "balance_sheet", "cash_flow"])(
    "preserves valid %s periods independently of the other feed",
    (section) => {
      const rows = [{ date: "2026-03-31", value: 0 }];
      expect(transformSection(section, { quarterly: rows, annual: {} })).toEqual({ quarterly: rows, annual: [] });
      expect(transformSection(section, { annual: rows })).toEqual({ quarterly: [], annual: rows });
    }
  );

  it("uses the latest cost of capital row, converting only finite rates into percentages", () => {
    expect(transformSection("wacc", [
      { wacc: 0.05, cost_of_equity: 0.1 },
      { wacc: "0.125", cost_of_equity: "N/A", cost_of_debt: 0, tax_rate_for_calcs: " ",
        beta_5y: 1.25, market_capitalization: 1200 },
    ])).toEqual({
      wacc: 12.5, costOfEquity: undefined, costOfDebt: 0, taxRate: undefined, beta: 1.25, marketCap: 1200,
    });
  });

  it("matches beta by period while skipping missing rows and invalid values", () => {
    expect(transformSection("beta", [
      null, { period: "3y", beta: "-0.45" }, { period: "1y", beta: 0 }, { period: "5y", beta: "N/A" },
    ])).toEqual({ beta5y: undefined, beta3y: -0.45, beta1y: 0 });
  });

  it("leaves beta unavailable when the provider does not return an array", () => {
    expect(transformSection("beta", {})).toEqual({ beta5y: undefined, beta3y: undefined, beta1y: undefined });
  });
});

describe("transformSection growth", () => {
  it("drops a growth row whose latest provider value is not a number", () => {
    expect(
      transformSection("growth", {
        annual_revenue: [{ yoy_growth: "N/A" }],
        annual_fcf: [{ yoy_growth: 0.1 }],
      }),
    ).toEqual([{ metric: "FCF YoY", yoyGrowth: 10 }]);
  });
});
