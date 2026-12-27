import { act, cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { downloadFile } from "@/lib/downloadFile";

jest.mock("@/lib/downloadFile", () => ({ downloadFile: jest.fn() }));

// HoldingRow pulls historical prices through useStockData to draw a sparkline.
// Default to an empty history unless a test supplies closing prices.
const mockUseStockData = jest.fn((symbol: string | null, section: string) => {
  void symbol;
  void section;
  return {
    data: null as { close: number }[] | null,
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

  it("draws a finite flat trend from only the last thirty closes", () => {
    const history = [{ close: 1 }, ...Array.from({ length: 30 }, () => ({ close: 120 }))];
    const empty = mockUseStockData(null, "price");
    mockUseStockData.mockReturnValueOnce({ ...empty, data: history });
    renderTable([makeHolding()]);
    const path = screen.getByRole("table").querySelector("svg.invest-spark path");
    const points = path?.getAttribute("d")?.split(" ") ?? [];
    expect(points).toHaveLength(30);
    const heights = points.map((point) => Number(point.split(",")[1]));
    expect(heights.every(Number.isFinite)).toBe(true);
    expect(new Set(heights).size).toBe(1);
  });

  it("asks for a holding's price history only where the trend column shows", () => {
    // The stylesheet hides the column in print and at 1500px and under.
    mockUseStockData.mockClear();
    renderTable([makeHolding({ symbol: "AAPL" })]);
    expect(mockUseStockData).toHaveBeenLastCalledWith(null, "price");
    cleanup();

    const matchMedia = window.matchMedia;
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: query === "screen and (min-width: 93.8125em)",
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

  it("opens the editor on the holding as it is now and saves only what was typed", () => {
    const onUpdate = jest.fn();
    const table = (shares: number, averageCost: number) => (
      <HoldingsTable
        holdings={[makeHolding({ shares, averageCost })]}
        onUpdate={onUpdate}
        onRemove={jest.fn()}
        onResearch={jest.fn()}
      />
    );
    const { rerender } = render(table(12, 300));
    // A second lot, added after the row was drawn.
    rerender(table(20, 340));
    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    expect(screen.getByLabelText("Shares")).toHaveValue(20);
    expect(screen.getByLabelText("Avg cost")).toHaveValue(340);

    // Another tab changes the shares while the editor is open here.
    rerender(table(15, 340));
    fireEvent.change(screen.getByLabelText("Avg cost"), { target: { value: "350" } });
    fireEvent.click(screen.getByText("Save"));
    expect(onUpdate).toHaveBeenCalledWith("AAPL", { averageCost: 350 });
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
    // The holding's name is the row header, so P/L is the sixth td.
    const cells = screen.getAllByRole("row")[1].querySelectorAll("td");
    expect(cells[5].textContent).toBe("—");
  });

  it("makes each holding's name its row header", () => {
    renderTable([makeHolding({ symbol: "AAPL" }), makeHolding({ symbol: "MSFT", name: "Microsoft", allocationPercent: 40 })]);
    expect(screen.getAllByRole("rowheader").map((th) => th.textContent)).toEqual(["AAPLApple Inc.", "MSFTMicrosoft"]);
    expect(screen.getAllByRole("columnheader")).toHaveLength(8);
  });

  it("draws each allocation bar at the holding's share", () => {
    renderTable([
      makeHolding({ symbol: "AAPL", allocationPercent: 75 }),
      makeHolding({ symbol: "MSFT", allocationPercent: 24 }),
      makeHolding({ symbol: "KO", allocationPercent: 1 }),
    ]);
    const bars = Array.from(document.querySelectorAll<HTMLElement>(".invest-alloc-fill"));
    expect(bars.map((bar) => bar.style.width)).toEqual(["75%", "24%", "1%"]);
  });

  it("counts filtered rows against the whole book and keeps Export CSV", () => {
    jest.mocked(downloadFile).mockClear();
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
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(downloadFile).not.toHaveBeenCalled();
  });

  it("exports only visible positions in allocation order with safe names and numeric losses", () => {
    jest.mocked(downloadFile).mockClear();
    render(
      <HoldingsTable
        holdings={[
          makeHolding({ symbol: "LOW", name: "=1+2", allocationPercent: 10, gainLoss: -12, gainLossPercent: -1 }),
          makeHolding({ symbol: "HIGH", name: 'Acme, "A"', allocationPercent: 80 }),
        ]}
        portfolioSymbols={["LOW", "HIDDEN", "HIGH"]}
        onUpdate={jest.fn()} onRemove={jest.fn()} onResearch={jest.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(downloadFile).toHaveBeenCalledTimes(1);
    const [filename, csv, type] = jest.mocked(downloadFile).mock.calls[0];
    expect(filename).toMatch(/^portfolio-holdings-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(type).toBe("text/csv;charset=utf-8");
    expect(csv.split("\r\n")).toEqual([
      "\uFEFFsymbol,name,shares,averageCost,currentPrice,currentValue,gainLoss,gainLossPercent",
      'HIGH,"Acme, ""A""",10,150,198.12,1981.2,481.2,32.08',
      "LOW,'=1+2,10,150,198.12,1981.2,-12,-1",
    ]);
  });

  it("links a cost error to its field and accepts the correction with Enter", () => {
    const { onUpdate } = renderTable([makeHolding()]);
    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    const cost = screen.getByLabelText("Avg cost");
    fireEvent.change(cost, { target: { value: "" } });
    fireEvent.keyDown(cost, { key: "Enter" });
    expect(cost).toBeInvalid();
    expect(cost).toHaveAccessibleDescription("Average cost must be a positive number.");
    expect(onUpdate).not.toHaveBeenCalled();
    fireEvent.change(cost, { target: { value: "123.45" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.keyDown(cost, { key: "Enter" });
    expect(onUpdate).toHaveBeenCalledWith("AAPL", { averageCost: 123.45 });
  });

  it("discards unsaved changes and returns focus to Edit on Escape", async () => {
    const { onUpdate } = renderTable([makeHolding()]);
    fireEvent.click(screen.getByLabelText("Edit AAPL"));
    const shares = screen.getByLabelText("Shares");
    fireEvent.change(shares, { target: { value: "40" } });
    fireEvent.keyDown(shares, { key: "Escape" });
    expect(onUpdate).not.toHaveBeenCalled();
    const edit = screen.getByLabelText("Edit AAPL");
    await waitFor(() => expect(edit).toHaveFocus());
    fireEvent.click(edit);
    expect(screen.getByLabelText("Shares")).toHaveValue(10);
  });

  it("requires a confirmation step before removing a holding", () => {
    const onRemove = jest.fn();
    renderTable([makeHolding({ symbol: "AAPL" })], { onRemove });

    fireEvent.click(screen.getByLabelText("Remove AAPL"));
    expect(onRemove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Confirm remove holding"));
    expect(onRemove).toHaveBeenCalledWith("AAPL");
  });

  it("doesn't remove a holding on the later presses of a quick run", () => {
    const { onRemove } = renderTable([makeHolding()]);

    fireEvent.click(screen.getByLabelText("Remove AAPL"));
    fireEvent.click(screen.getByLabelText("Confirm remove holding"), { detail: 2 });
    // Safari has taken focus off Cancel by the time the third press lands.
    act(() => screen.getByLabelText("Cancel remove").blur());
    fireEvent.click(screen.getByLabelText("Confirm remove holding"), { detail: 3 });
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Cancel remove")).toHaveFocus();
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
