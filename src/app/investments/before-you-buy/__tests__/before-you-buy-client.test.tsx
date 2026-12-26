import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { BeforeYouBuyClient } from "../before-you-buy-client";
import type { PortfolioHolding } from "@/types/investment";

// The real search reads the curated index over the network; a plain field
// stands in, passing the typed text straight to onChange.
jest.mock("@/components/investments/StockSearch", () => ({
  StockSearch: ({ value, onChange, label = "Search stock symbol" }: { value: string; onChange: (next: string) => void; label?: string }) => (
    <input aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

let mockSaved: PortfolioHolding[] = [];
jest.mock("@/hooks/useInvestments", () => ({
  loadHoldings: () => mockSaved,
  STORAGE_KEY: "portfolio_holdings",
}));

const mockPrices = jest.fn();
jest.mock("@/lib/investmentsClientData", () => ({
  getClientInvestmentPrices: (symbol: string) => mockPrices(symbol),
}));

const DAYS = 40;
const START = Date.UTC(2026, 0, 2);
const dateAt = (t: number) => new Date(START + t * 86_400_000).toISOString().slice(0, 10);

/** A year's worth of closes in miniature: each symbol tracks SPY by `beta` plus its own wobble. */
function prices(base: number, beta: number, wobble: number) {
  let market = 0;
  return Array.from({ length: DAYS }, (_, t) => {
    market += t === 0 ? 0 : 0.01 * Math.sin(t * 1.3);
    return { date: dateAt(t), close: base * Math.exp(beta * market + 0.004 * Math.sin(t * wobble)) };
  });
}

const UNIVERSE: Record<string, { sector?: string; shortName: string; base: number; beta: number }> = {
  SPY: { shortName: "SPDR S&P 500", base: 500, beta: 1 },
  AAPL: { sector: "Technology", shortName: "Apple", base: 200, beta: 1.2 },
  MSFT: { sector: "Technology", shortName: "Microsoft", base: 400, beta: 1.1 },
  GOOGL: { sector: "Communication Services", shortName: "Alphabet", base: 150, beta: 1.15 },
  AMZN: { sector: "Consumer Cyclical", shortName: "Amazon", base: 180, beta: 1.3 },
  JPM: { sector: "Financial Services", shortName: "JPMorgan", base: 210, beta: 0.9 },
  COST: { sector: "Consumer Defensive", shortName: "Costco", base: 900, beta: 0.7 },
  NVDA: { sector: "Technology", shortName: "NVIDIA", base: 120, beta: 1.8 },
  KO: { sector: "Consumer Defensive", shortName: "Coca-Cola", base: 60, beta: 0.5 },
  AMD: { sector: "Technology", shortName: "AMD", base: 150, beta: 1.6 },
};

function useUniverse(missing: string[] = []) {
  mockPrices.mockImplementation((symbol: string) => {
    const entry = UNIVERSE[symbol];
    if (!entry || missing.includes(symbol)) return Promise.reject(new Error(`${symbol} unavailable`));
    const i = Object.keys(UNIVERSE).indexOf(symbol);
    return Promise.resolve({
      sector: entry.sector,
      shortName: entry.shortName,
      prices: prices(entry.base, entry.beta, i + 2),
    });
  });
}

async function settle() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }
}

async function renderPage() {
  const utils = render(<BeforeYouBuyClient />);
  await settle();
  return utils;
}

function summary() {
  return screen.getAllByRole("status").find((el) => el.getAttribute("aria-live") === "polite") as HTMLElement;
}

function rows(tableLabel: string) {
  const region = screen.getByRole("region", { name: `${tableLabel} (scrollable)` });
  return within(region)
    .getAllByRole("row")
    .slice(1)
    .map((row) => Array.from(row.children).map((cell) => cell.textContent));
}

beforeEach(() => {
  mockSaved = [];
  mockPrices.mockReset();
  localStorage.clear();
});

describe("editable purchase workspace", () => {
  it("compares equal purchases against the same current portfolio", async () => {
    useUniverse();
    await renderPage();
    const comparison = screen.getByRole("region", { name: "Purchase comparison (scrollable)" });
    expect(within(comparison).getByRole("columnheader", { name: "Buy NVDA" })).toBeInTheDocument();
    expect(within(comparison).getByRole("columnheader", { name: "Buy SPY" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Purchase amount" }), { target: { value: "10000" } });
    expect(summary()).toHaveTextContent("16.7%");
    fireEvent.change(screen.getByLabelText("Alternative stock"), { target: { value: "KO" } });
    await settle();
    expect(within(screen.getByRole("region", { name: "Purchase comparison (scrollable)" })).getByRole("columnheader", { name: "Buy KO" })).toBeInTheDocument();
  });

  it("edits a copy of saved holdings and restores the separate draft", async () => {
    mockSaved = [{ symbol: "AAPL", shares: 10, averageCost: 150 }];
    useUniverse();
    const page = await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "10000" } });
    expect(summary()).toHaveTextContent("33.3%");
    expect(mockSaved).toEqual([{ symbol: "AAPL", shares: 10, averageCost: 150 }]);
    page.unmount();
    await renderPage();
    expect(summary()).toHaveTextContent("33.3%");
    expect(screen.getByRole("button", { name: "Your draft" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows a draft saved in another tab, so an edit here keeps both", async () => {
    useUniverse();
    await renderPage();
    const elsewhere = JSON.stringify([{ symbol: "AAPL", value: 2000 }, { symbol: "KO", value: 1000 }]);
    localStorage.setItem("before-you-buy-portfolio-v1", elsewhere);
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "before-you-buy-portfolio-v1", newValue: elsewhere })); });
    await settle();
    fireEvent.click(screen.getByText(/View and edit/));
    expect(screen.getByLabelText("KO value in dollars")).toHaveValue(1000);
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "3000" } });
    expect(JSON.parse(localStorage.getItem("before-you-buy-portfolio-v1")!)).toEqual([{ symbol: "AAPL", value: 3000 }, { symbol: "KO", value: 1000 }]);
  });

  it("keeps a first edit that isn't a value yet when the saved holdings change", async () => {
    mockSaved = [{ symbol: "AAPL", shares: 10, averageCost: 150 }];
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "" } });
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "portfolio_holdings", newValue: "[]" })); });
    expect(screen.getByLabelText("AAPL value in dollars")).toHaveValue(null);
  });

  it("keeps what is typed in a saved draft while a row has no value, whatever another tab saves", async () => {
    const DRAFT = [{ symbol: "AAPL", value: 1000 }, { symbol: "KO", value: 2000 }];
    localStorage.setItem("before-you-buy-portfolio-v1", JSON.stringify(DRAFT));
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("KO value in dollars"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "12345" } });
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "portfolio_holdings", newValue: "[]" })); });
    await settle();
    expect(screen.getByLabelText("AAPL value in dollars")).toHaveValue(12345);
    expect(screen.getByLabelText("KO value in dollars")).toHaveValue(null);
    fireEvent.change(screen.getByLabelText("KO value in dollars"), { target: { value: "555" } });
    expect(JSON.parse(localStorage.getItem("before-you-buy-portfolio-v1")!)).toEqual([{ symbol: "AAPL", value: 12345 }, { symbol: "KO", value: 555 }]);
  });

  it("adds and removes a holding without leaving the page", async () => {
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("Add holding symbol"), { target: { value: "KO" } });
    fireEvent.change(screen.getByLabelText("New holding value in dollars"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add holding$/ }));
    await settle();
    expect(screen.getByLabelText("KO value in dollars")).toHaveValue(10000);
    expect(summary()).toHaveTextContent("7.7%");
    fireEvent.click(screen.getByRole("button", { name: "Remove KO" }));
    expect(summary()).toHaveTextContent("7.7%");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Confirm remove KO" }));
    expect(summary()).toHaveTextContent("9.1%");
  });

  it("keeps focus in the editor after a holding is added or removed", async () => {
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    jest.useFakeTimers();
    fireEvent.change(screen.getByLabelText("Add holding symbol"), { target: { value: "KO" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add holding$/ }));
    act(() => jest.runOnlyPendingTimers());
    expect(screen.getByLabelText("Add holding symbol")).toHaveFocus();

    // Removing a row hands focus to the next row, or the previous one at the end.
    const rows = Array.from(document.querySelectorAll(".byb-remove")).map((b) => b.getAttribute("aria-label")!.slice(7));
    fireEvent.click(screen.getByRole("button", { name: `Remove ${rows[0]}` }));
    fireEvent.click(screen.getByRole("button", { name: `Confirm remove ${rows[0]}` }));
    act(() => jest.runOnlyPendingTimers());
    expect(screen.getByLabelText(`${rows[1]} value in dollars`)).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${rows[rows.length - 1]}` }));
    fireEvent.click(screen.getByRole("button", { name: `Confirm remove ${rows[rows.length - 1]}` }));
    act(() => jest.runOnlyPendingTimers());
    expect(screen.getByLabelText(`${rows[rows.length - 2]} value in dollars`)).toHaveFocus();
    jest.useRealTimers();
  });

  it("keeps each sector's colour when an edit reorders the sectors", async () => {
    useUniverse();
    const { container } = await renderPage();
    const legend = () =>
      Object.fromEntries(
        Array.from(container.querySelectorAll(".byb-legend li")).map((li) => [
          li.textContent,
          (li.firstElementChild as HTMLElement).style.background,
        ]),
      );
    const before = legend();
    expect(Object.keys(before)[0]).toBe("Technology");
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "1000" } });
    fireEvent.change(screen.getByLabelText("MSFT value in dollars"), { target: { value: "1000" } });
    await settle();
    const after = legend();
    expect(Object.keys(after)[0]).not.toBe("Technology");
    for (const sector of Object.keys(after)) {
      if (sector in before) expect(after[sector]).toBe(before[sector]);
    }
  });

  it("says where saved holdings come from while there are none", async () => {
    useUniverse();
    await renderPage();
    expect(screen.getByRole("button", { name: "Your saved holdings" })).toBeDisabled();
    const note = screen.getByText(/to start from your own portfolio/);
    expect(note).toHaveTextContent("Add holdings on Investments to start from your own portfolio.");
    expect(within(note).getByRole("link", { name: "Investments" })).toHaveAttribute("href", "/investments");
  });
});

describe("BeforeYouBuyClient", () => {
  it("discloses fund exposure introduced only by the alternative purchase", async () => {
    localStorage.setItem("before-you-buy-portfolio-v1", JSON.stringify([{ symbol: "AAPL", value: 50000 }]));
    useUniverse();
    await renderPage();
    expect(screen.getByText(/I don't have their underlying holdings/)).toHaveTextContent("9.1% after buying SPY");
  });

  it("keeps the disclaimer and loading state visible before data arrives", () => {
    mockPrices.mockReturnValue(new Promise(() => {}));
    render(<BeforeYouBuyClient />);
    expect(screen.getByRole("heading", { level: 1, name: "Before You Buy" })).toBeInTheDocument();
    expect(summary()).toHaveTextContent("Loading prices for the portfolio and the purchases…");
    expect(screen.getByText("Not investment advice.")).toBeInTheDocument();
  });

  it("leads with the resulting position and explains the direct sector tradeoff", async () => {
    useUniverse();
    await renderPage();
    expect(summary()).toHaveTextContent("9.1%");
    expect(summary()).toHaveTextContent("NVDA");
    expect(screen.getByText(/Your direct Technology share rises from 30.0% to 36.4%/)).toHaveTextContent("With SPY instead, it would be 27.3%.");
    expect(screen.getByText(/Prices through Feb 10, 2026/)).toHaveTextContent("39 shared daily returns");
    expect(screen.getByText(/I don't have their underlying holdings/)).toHaveTextContent("27.3%");
    const worst = rows("The market's five worst days");
    expect(worst).toHaveLength(5);
    expect(worst[0]).toHaveLength(5);
    expect(screen.getByRole("img", { name: /^Current:/ })).toHaveAttribute("aria-label", expect.stringContaining("Fund holdings 30.0%"));
  });

  it("changes the purchase with an example and supports a single option", async () => {
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: /^KO$/ }));
    await settle();
    expect(summary()).toHaveTextContent("KO");
    expect(screen.getByText(/Your direct Consumer Defensive share/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove comparison" }));
    expect(screen.queryByLabelText("Alternative stock")).toBeNull();
    const table = screen.getByRole("region", { name: "Purchase comparison (scrollable)" });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3);
  });

  it("does not show duplicate scenarios when both stock choices match", async () => {
    useUniverse();
    await renderPage();
    fireEvent.change(screen.getByLabelText("Alternative stock"), { target: { value: "NVDA" } });
    expect(screen.getByText(/Both choices are NVDA/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Purchase comparison (scrollable)" })).getAllByRole("columnheader")).toHaveLength(3);
  });

  it("explains invalid purchase and holding values without saving an invalid draft", async () => {
    useUniverse();
    await renderPage();
    const amount = screen.getByRole("spinbutton", { name: "Purchase amount" });
    fireEvent.change(amount, { target: { value: "0" } });
    expect(amount).toHaveAttribute("aria-invalid", "true");
    expect(summary()).toHaveTextContent("Enter an amount above zero");
    fireEvent.change(amount, { target: { value: "5000" } });
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "10000" } });
    const saved = localStorage.getItem("before-you-buy-portfolio-v1");
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "" } });
    expect(summary()).toHaveTextContent("Enter a value above zero for each holding");
    expect(localStorage.getItem("before-you-buy-portfolio-v1")).toBe(saved);
  });

  it("keeps allocations available while explaining missing historical data", async () => {
    useUniverse(["SPY"]);
    await renderPage();
    expect(summary()).toHaveTextContent("9.1%");
    expect(screen.getByText(/Prices unavailable for SPY/)).toBeInTheDocument();
    expect(screen.getByText(/Historical comparisons need at least 30/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "The market's five worst days" })).toBeNull();
  });

  it("keeps the worst days table when only the alternative has no prices", async () => {
    useUniverse(["KO"]);
    await renderPage();
    fireEvent.change(screen.getByLabelText("Alternative stock"), { target: { value: "KO" } });
    await settle();
    expect(screen.getByText(/Prices unavailable for KO/)).toBeInTheDocument();
    const worst = rows("The market's five worst days");
    expect(worst).toHaveLength(5);
    expect(worst.every((row) => row.at(-1) === "Unavailable")).toBe(true);
  });

  it("moves focus to the results when Retry data goes with its own press", async () => {
    useUniverse(["SPY"]);
    await renderPage();
    const retry = screen.getByRole("button", { name: "Retry data" });
    const results = screen.getByRole("region", { name: "What the buy changes" });
    // It takes focus only then, or a click in the results and then a key would ring all of them.
    expect(results).not.toHaveAttribute("tabindex");
    retry.focus();
    useUniverse();
    fireEvent.click(retry);
    await settle();
    expect(retry).not.toBeInTheDocument();
    expect(results).toHaveFocus();
  });

  it("makes an excluded saved holding explicit and lets the user supply its value", async () => {
    mockSaved = [{ symbol: "AAPL", shares: 10, averageCost: 150 }, { symbol: "ZZZZ", shares: 5, averageCost: 20 }];
    useUniverse();
    await renderPage();
    expect(screen.getByText(/This comparison leaves out holdings without prices/)).toHaveTextContent("ZZZZ");
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("ZZZZ value in dollars"), { target: { value: "1000" } });
    expect(screen.queryByText(/This comparison leaves out holdings without prices/)).toBeNull();
    expect(screen.getByText(/share without a sector classification/)).toBeInTheDocument();
  });

  it("starts a draft from the valued saved holdings when another row is edited first", async () => {
    mockSaved = [{ symbol: "AAPL", shares: 10, averageCost: 150 }, { symbol: "ZZZZ", shares: 5, averageCost: 20 }];
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    fireEvent.change(screen.getByLabelText("AAPL value in dollars"), { target: { value: "3000" } });
    expect(JSON.parse(localStorage.getItem("before-you-buy-portfolio-v1")!)).toEqual([{ symbol: "AAPL", value: 3000 }]);
    expect(summary()).not.toHaveTextContent("Enter a value above zero");
  });

  it.each([
    ["the next holding", ["AAPL", "ZZZZ", "MSFT", "KO"]],
    ["one above it", ["ZZZZ", "AAPL", "MSFT", "KO"]],
  ])("moves focus to the next row that is still there when %s has no value to keep", async (_, symbols) => {
    mockSaved = symbols.map((symbol) => ({ symbol, shares: 10, averageCost: 150 }));
    useUniverse();
    await renderPage();
    fireEvent.click(screen.getByText(/View and edit/));
    jest.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Remove AAPL" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm remove AAPL" }));
    act(() => jest.runOnlyPendingTimers());
    jest.useRealTimers();
    expect(screen.queryByLabelText("ZZZZ value in dollars")).toBeNull();
    expect(screen.getByLabelText("MSFT value in dollars")).toHaveFocus();
  });

  it("locks saved rows until their prices load", () => {
    mockSaved = [{ symbol: "AAPL", shares: 10, averageCost: 150 }];
    mockPrices.mockImplementation(() => new Promise(() => {}));
    render(<BeforeYouBuyClient />);
    fireEvent.click(screen.getByText(/View and edit/));
    expect(screen.getByLabelText("AAPL value in dollars")).toBeDisabled();
  });

  it("values a saved holding to the cent and counts one holding in the singular", async () => {
    mockSaved = [{ symbol: "AAPL", shares: 10, averageCost: 150 }];
    useUniverse();
    const universe = mockPrices.getMockImplementation()!;
    // 10 * 348.22 is 3482.2000000000003 in floating point.
    mockPrices.mockImplementation((symbol: string) => symbol === "AAPL"
      ? Promise.resolve({ sector: "Technology", shortName: "Apple", prices: [{ date: dateAt(0), close: 340 }, { date: dateAt(1), close: 348.22 }] })
      : universe(symbol));
    await renderPage();
    expect(screen.getByText(/View and edit 1 holding ·/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/View and edit/));
    expect(screen.getByLabelText("AAPL value in dollars")).toHaveValue(3482.2);
  });

  it("rejects malformed restored portfolios and accepts an intentional empty draft", async () => {
    localStorage.setItem("before-you-buy-portfolio-v1", JSON.stringify([{ symbol: "<script>", value: 1000 }]));
    useUniverse();
    const first = await renderPage();
    expect(screen.getByRole("button", { name: "Sample portfolio" })).toHaveAttribute("aria-pressed", "true");
    first.unmount();
    localStorage.setItem("before-you-buy-portfolio-v1", "[]");
    await renderPage();
    expect(summary()).toHaveTextContent("100.0%");
    expect(screen.getByRole("button", { name: "Your draft" })).toHaveAttribute("aria-pressed", "true");
  });

  it("opens all disclosures for print and preserves the user's open disclosures", async () => {
    useUniverse();
    await renderPage();
    const disclosures = Array.from(document.querySelectorAll<HTMLDetailsElement>(".byb details"));
    disclosures[0].open = true;
    act(() => { window.dispatchEvent(new Event("beforeprint")); });
    expect(disclosures.every((detail) => detail.open)).toBe(true);
    act(() => { window.dispatchEvent(new Event("afterprint")); });
    expect(disclosures[0].open).toBe(true);
    expect(disclosures.slice(1).every((detail) => !detail.open)).toBe(true);
  });
});
