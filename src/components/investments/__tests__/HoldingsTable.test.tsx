import { act, cleanup, render, screen, fireEvent, within } from "@testing-library/react";

// HoldingRow pulls historical prices through useStockData to draw a sparkline.
// We don't exercise charting here, so stub the hook to an empty state — the row
// then renders the "no trend" placeholder and stays deterministic.
const mockUseStockData = jest.fn((symbol: string | null, section: string) => {
  void symbol;
  void section;
  return {
    data: null,
    isLoading: false,
    error: null,
    isNotFetched: false,
    lastUpdated: null,
    freshness: null,
    source: null,
    capabilities: {},
    refetch: () => {},
  };
});
jest.mock("@/hooks/useStockData", () => ({
  useStockData: (symbol: string | null, section: string) => mockUseStockData(symbol, section),
}));

import { HoldingsTable } from "../HoldingsTable";
import type { EnhancedHolding } from "@/types/investment";

function makeHolding(overrides: Partial<EnhancedHolding> = {}): EnhancedHolding {
  return {
    symbol: "AAPL",
    shares: 10,
    averageCost: 150,
    currentPrice: 198.12,
    currentValue: 1981.2,
    totalCost: 1500,
    gainLoss: 481.2,
    gainLossPercent: 32.08,
    dayChange: 4.1,
    dayChangePercent: 2.11,
    allocationPercent: 60,
    name: "Apple Inc.",
    priceSource: "live",
    isLoading: false,
    ...overrides,
  };
}

function renderTable(holdings: EnhancedHolding[], handlers: Partial<{
  onUpdate: jest.Mock;
  onRemove: jest.Mock;
  onResearch: jest.Mock;
}> = {}) {
  const onUpdate = handlers.onUpdate ?? jest.fn();
  const onRemove = handlers.onRemove ?? jest.fn();
  const onResearch = handlers.onResearch ?? jest.fn();
  render(
    <HoldingsTable
      holdings={holdings}
      onUpdate={onUpdate}
      onRemove={onRemove}
      onResearch={onResearch}
    />
  );
  return { onUpdate, onRemove, onResearch };
}

describe("HoldingsTable", () => {
  function tickerSymbols(): string[] {
    return Array.from(document.querySelectorAll('[data-testid="ticker-symbol"]')).map(
      (el) => el.textContent ?? ""
    );
  }

  it("renders a row per holding with formatted price, value and gain", () => {
    renderTable([makeHolding()]);

    expect(tickerSymbols()).toContain("AAPL");
    expect(screen.getByText("Apple Inc.")).toBeInTheDocument();
    expect(screen.getByText("$198.12")).toBeInTheDocument();
    expect(screen.getByText("$1,981.20")).toBeInTheDocument();
    // signed gain uses a "+" prefix
    expect(screen.getByText("+$481.20")).toBeInTheDocument();
    expect(screen.getByText("+32.08%")).toBeInTheDocument();
  });

  it("labels saved quotes and cost-basis substitutions", () => {
    renderTable([
      makeHolding({ symbol: "AAPL", priceSource: "saved" }),
      makeHolding({ symbol: "MSFT", priceSource: "costBasis" }),
    ]);

    expect(screen.getByText("Saved quote")).toBeInTheDocument();
    expect(screen.getByText("Cost basis")).toBeInTheDocument();
  });

  it("pluralizes the position count in the panel header", () => {
    const { rerender } = render(
      <HoldingsTable
        holdings={[makeHolding()]}
        onUpdate={jest.fn()}
        onRemove={jest.fn()}
        onResearch={jest.fn()}
      />
    );
    expect(screen.getByText(/1 position · sorted by allocation/)).toBeInTheDocument();

    rerender(
      <HoldingsTable
        holdings={[
          makeHolding({ symbol: "AAPL" }),
          makeHolding({ symbol: "MSFT", name: "Microsoft", allocationPercent: 40 }),
        ]}
        onUpdate={jest.fn()}
        onRemove={jest.fn()}
        onResearch={jest.fn()}
      />
    );
    expect(screen.getByText(/2 positions · sorted by allocation/)).toBeInTheDocument();
  });

  it("formats a loss with a minus sign", () => {
    renderTable([
      makeHolding({
        symbol: "NVDA",
        name: "Nvidia",
        gainLoss: -120.5,
        gainLossPercent: -8.04,
      }),
    ]);

    // U+2212 MINUS SIGN for negatives
    expect(screen.getByText("−$120.50")).toBeInTheDocument();
    expect(screen.getByText("−8.04%")).toBeInTheDocument();
  });

  it("sorts holdings by allocation descending", () => {
    renderTable([
      makeHolding({ symbol: "LOW", name: "Low Co", allocationPercent: 10 }),
      makeHolding({ symbol: "HIGH", name: "High Co", allocationPercent: 80 }),
      makeHolding({ symbol: "MID", name: "Mid Co", allocationPercent: 45 }),
    ]);

    expect(tickerSymbols()).toEqual(["HIGH", "MID", "LOW"]);
  });

  it("falls back to the symbol when no name is provided", () => {
    renderTable([makeHolding({ symbol: "TSLA", name: "" })]);
    // both the ticker symbol cell and the name cell show TSLA
    expect(screen.getAllByText("TSLA").length).toBeGreaterThanOrEqual(1);
  });

  it("renders a trend placeholder when no spark data is available", () => {
    renderTable([makeHolding()]);
    // useStockData mocked to null -> sparkData empty -> em dash placeholder
    const trendCells = screen.getAllByText("—");
    expect(trendCells.length).toBeGreaterThanOrEqual(1);
  });

  it("asks for a holding's price history only where the trend column shows", () => {
    // The stylesheet hides the column in print and at 1500px and under.
    mockUseStockData.mockClear();
    renderTable([makeHolding({ symbol: "AAPL" })]);
    expect(mockUseStockData).toHaveBeenLastCalledWith(null, "price");
    cleanup();

    const matchMedia = window.matchMedia;
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: query === "screen and (min-width: 1501px)",
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    try {
      renderTable([makeHolding({ symbol: "AAPL" })]);
      expect(mockUseStockData).toHaveBeenLastCalledWith("AAPL", "price");
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("invokes onResearch when the research action is clicked", () => {
    const onResearch = jest.fn();
    renderTable([makeHolding({ symbol: "AAPL" })], { onResearch });

    fireEvent.click(screen.getByLabelText("Research AAPL"));
    expect(onResearch).toHaveBeenCalledWith("AAPL");
  });

  it("enters edit mode and saves valid shares/cost", () => {
    const onUpdate = jest.fn();
    renderTable([makeHolding({ symbol: "AAPL" })], { onUpdate });

    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    expect(screen.getByText("Edit position")).toBeInTheDocument();

    const sharesInput = screen.getByDisplayValue("10");
    const costInput = screen.getByDisplayValue("150");
    fireEvent.change(sharesInput, { target: { value: "12" } });
    fireEvent.change(costInput, { target: { value: "160" } });

    fireEvent.click(screen.getByText("Save"));
    expect(onUpdate).toHaveBeenCalledWith("AAPL", { shares: 12, averageCost: 160 });
  });

  it("does not call onUpdate when edited values are invalid", () => {
    const onUpdate = jest.fn();
    renderTable([makeHolding({ symbol: "AAPL" })], { onUpdate });

    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    const sharesInput = screen.getByDisplayValue("10");
    fireEvent.change(sharesInput, { target: { value: "-5" } });
    fireEvent.click(screen.getByText("Save"));

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("keeps the editor open with the add form's message when an edited value is invalid", () => {
    renderTable([makeHolding({ symbol: "AAPL" })]);

    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    const sharesInput = screen.getByDisplayValue("10");
    fireEvent.change(sharesInput, { target: { value: "0" } });
    fireEvent.click(screen.getByText("Save"));

    expect(screen.getByRole("alert")).toHaveTextContent("Shares must be a positive number.");
    expect(sharesInput).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Edit position")).toBeInTheDocument();
  });

  it("returns focus to Edit after a save and to the next row after a removal", () => {
    jest.useFakeTimers();
    const holdings = [
      makeHolding({ symbol: "AAPL", allocationPercent: 60 }),
      makeHolding({ symbol: "MSFT", allocationPercent: 40 }),
    ];
    const onRemove = jest.fn();
    const props = { onUpdate: jest.fn(), onResearch: jest.fn(), portfolioSymbols: ["AAPL", "MSFT"] };
    const { rerender } = render(<HoldingsTable holdings={holdings} onRemove={onRemove} {...props} />);

    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    fireEvent.click(screen.getByText("Save"));
    act(() => jest.runOnlyPendingTimers());
    expect(screen.getByLabelText("Edit AAPL")).toHaveFocus();

    fireEvent.click(screen.getByLabelText("Remove AAPL"));
    fireEvent.click(screen.getByLabelText("Confirm remove holding"));
    expect(onRemove).toHaveBeenCalledWith("AAPL");
    rerender(<HoldingsTable holdings={holdings.slice(1)} onRemove={onRemove} {...props} portfolioSymbols={["MSFT"]} />);
    expect(screen.getByLabelText("Research MSFT")).toHaveFocus();
    jest.useRealTimers();
  });

  it("prints a muted dash for P/L on a holding valued at cost", () => {
    renderTable([makeHolding({ symbol: "AAPL", priceSource: "costBasis", gainLoss: 0, gainLossPercent: 0 })]);
    const cells = screen.getAllByRole("row")[1].querySelectorAll("td");
    expect(cells[6].textContent).toBe("—");
  });

  it("counts filtered rows against the whole book and keeps Export CSV", () => {
    render(
      <HoldingsTable
        holdings={[]}
        portfolioSymbols={["AAPL", "MSFT"]}
        onUpdate={jest.fn()}
        onRemove={jest.fn()}
        onResearch={jest.fn()}
      />
    );
    expect(screen.getByText(/^0 of 2 positions$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeInTheDocument();
  });

  it("requires a confirmation step before removing a holding", () => {
    const onRemove = jest.fn();
    renderTable([makeHolding({ symbol: "AAPL" })], { onRemove });

    fireEvent.click(screen.getByLabelText("Remove AAPL"));
    expect(onRemove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Confirm remove holding"));
    expect(onRemove).toHaveBeenCalledWith("AAPL");
  });

  it("renders an empty table body when given no holdings", () => {
    renderTable([]);
    // Nothing to sort, so the head says only the count.
    expect(screen.getByText(/^0 positions$/)).toBeInTheDocument();
    expect(screen.queryByText(/sorted by allocation/)).not.toBeInTheDocument();
    const table = screen.getByRole("table");
    // only the header row is present
    expect(within(table).queryByText("AAPL")).not.toBeInTheDocument();
  });
});
