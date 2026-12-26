import { render, screen } from "@testing-library/react";
import { IndustryPanel } from "../IndustryPanel";

jest.mock("@/hooks/useStockData", () => ({
  useStockData: () => ({
    data: [
      { metric: "P/E (TTM)", value: 20, industryAvg: 25 },
      { metric: "P/B Ratio", value: -583, industryAvg: 5.8 },
      { metric: "Net Margin", value: -4, industryAvg: 12 },
      { metric: "P/S Ratio", value: 1.4, industryAvg: 0 },
      { metric: "ROE", value: -160.99, industryAvg: 97.7 },
      { metric: "Beta", value: 1.1, industryAvg: 0 },
      { metric: "Operating Margin", value: 22, industryAvg: -0.7 },
    ],
    isLoading: false,
    error: null,
    isNotFetched: false,
    refetch: jest.fn(),
  }),
}));

describe("IndustryPanel", () => {
  it("names each row, says only the side of an average below zero, and leaves a zero average or a ratio below zero alone", () => {
    render(<IndustryPanel symbol="MCD" />);

    expect(screen.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual([
      "P/E (TTM)",
      "P/B Ratio",
      "Net Margin",
      "P/S Ratio",
      "ROE",
      "Beta",
      "Operating Margin",
    ]);
    const verdict = (metric: string) =>
      screen.getByRole("rowheader", { name: metric }).parentElement?.lastElementChild?.textContent;
    expect(verdict("P/E (TTM)")).toBe("−20.0% vs industry, favorable");
    for (const metric of ["P/B Ratio", "P/S Ratio", "ROE", "Beta"]) {
      expect(verdict(metric)).toBe("Not comparable");
    }
    expect(verdict("Operating Margin")).toBe("Above industry, favorable");
    expect(verdict("Net Margin")).toBe("−133.3% vs industry, unfavorable");
  });
});
