import { transformSection } from "../investmentTransforms";

describe("transformSection info", () => {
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
