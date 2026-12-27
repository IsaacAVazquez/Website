import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { STORAGE_KEY } from "@/hooks/useInvestments";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import type { StockQuote } from "@/types/investment";
import { InvestmentsDashboard } from "../InvestmentsDashboard";

// Exercise the real holdings hook, storage, quote tape, add form and table together.
jest.mock("@/lib/investmentsClientData", () => ({
  getClientInvestmentsIndex: async () => ({ entries: [{ symbol: "AAPL" }, { symbol: "MSFT" }] }),
}));
jest.mock("@/hooks/useStockData", () => ({ useStockData: () => ({ data: null }) }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../PortfolioSummary", () => ({ PortfolioSummary: () => null }));
jest.mock("../AllocationChart", () => ({ AllocationChart: () => null }));
jest.mock("../StockSearch", () => ({ StockSearch: () => null }));
jest.mock("../ResearchSection", () => ({ ResearchSection: () => null }));
jest.mock("../retirement/RetirementPlanner", () => ({ RetirementPlanner: () => null }));

const originalFetch = global.fetch;
const requestQuotes = jest.fn();
const props = {
  researchSymbol: "AAPL",
  researchTab: "overview" as const,
  onResearchSymbolChange: jest.fn(),
  onResearchTabChange: jest.fn(),
  onTaskChange: jest.fn(),
};

function quote(symbol: string, name: string, price: number, changePercent: number): StockQuote {
  return {
    symbol, name, price, changePercent, change: 1, open: price, dayLow: price, dayHigh: price,
    previousClose: price - 1, marketCap: 0, volume: 10, source: "finnhub", asOf: new Date().toISOString(),
  };
}

const quotes = () => [quote("AAPL", "Apple Inc.", 180, 1.7), quote("MSFT", "Microsoft", 405, -2.8)];
const button = (name: string) => screen.getByRole("button", { name });
const filter = () => screen.getByRole<HTMLInputElement>("searchbox", { name: "Filter holdings" });
const tape = () => screen.getByRole("region", { name: "Holdings quote tape" });
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function open(symbols = ["AAPL", "MSFT"], prices = quotes()) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(symbols.map((symbol) => ({ symbol, shares: 1, averageCost: 99 }))));
  requestQuotes.mockResolvedValue({ ok: true, status: 200, json: async () => ({ quotes: prices }) });
  const view = render(<InvestmentsDashboard {...props} />);
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  localStorage.clear();
  resetBrowserStorageMemory();
  global.fetch = requestQuotes;
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  global.fetch = originalFetch;
});

it("shows signed daily changes only for live quotes, even on a mixed tape", async () => {
  const [apple, microsoft] = quotes();
  await open(["AAPL", "MSFT"], [apple, { ...microsoft, isFallback: true }]);
  expect(screen.getByText("Live quotes")).toBeVisible();
  expect(tape()).toHaveTextContent("$180.00");
  expect(tape()).toHaveTextContent("+1.70%");
  expect(tape()).toHaveTextContent("$405.00");
  expect(tape()).not.toHaveTextContent("2.80%");
  expect(tape()).not.toHaveTextContent("0.00%");
});

it("labels a saved-only tape and withholds the stale day move", async () => {
  await open(["MSFT"], [{ ...quotes()[1], isFallback: true }]);
  expect(screen.getByText("Last saved prices")).toBeVisible();
  expect(tape()).toHaveTextContent("$405.00");
  expect(tape()).not.toHaveTextContent("%");
});

it("keeps cost basis out of the quote tape when the market request fails", async () => {
  await open(["AAPL"], []);
  expect(screen.getByText("Prices unavailable")).toBeVisible();
  expect(tape()).toHaveTextContent("Price unavailable");
  expect(tape()).not.toHaveTextContent("$99");
  expect(screen.getByRole("alert")).toHaveTextContent(/cost basis/);
});

it("keeps a retrying quote unpriced and replaces it with the recovered market price", async () => {
  requestQuotes.mockRejectedValueOnce(new Error("offline"));
  await open(["AAPL"], [quotes()[0]]);
  expect(tape()).toHaveTextContent("Price unavailable");
  expect(tape()).not.toHaveTextContent("$99");
  await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
  expect(requestQuotes).toHaveBeenCalledTimes(2);
  expect(tape()).toHaveTextContent("$180.00");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("matches company or ticker without changing the full quote tape or persisted holdings", async () => {
  await open();
  const table = within(screen.getByRole("region", { name: "Holdings table" }));
  change("Filter holdings", "  mIcRo  ");
  expect(table.getByLabelText("Research MSFT")).toBeVisible();
  expect(table.queryByLabelText("Research AAPL")).toBeNull();
  expect(tape()).toHaveTextContent("−2.80%");
  expect(tape()).toHaveTextContent("AAPL");
  change("Filter holdings", "aap");
  expect(table.getByLabelText("Research AAPL")).toBeVisible();
  change("Filter holdings", "unknown");
  expect(table.getByText(/No holdings match/)).toBeVisible();
  change("Filter holdings", "");
  expect(table.getAllByLabelText(/^Research /)).toHaveLength(2);
  expect(saved()).toHaveLength(2);
});

it.each(["ctrlKey", "metaKey"])("selects the current filter on %s+K and releases the shortcut on unmount", async (modifier) => {
  const view = await open();
  change("Filter holdings", "AAPL");
  const shortcut = { key: "K", [modifier]: true, cancelable: true };
  const input = filter();
  expect(fireEvent.keyDown(document.body, shortcut)).toBe(false);
  expect(input).toHaveFocus();
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 4]);
  view.unmount();
  expect(fireEvent.keyDown(document.body, shortcut)).toBe(true);
});

it("leaves the shortcut to site search on an empty portfolio and alone while editing another field", async () => {
  const view = await open([]);
  const shortcut = { key: "k", ctrlKey: true };
  expect(fireEvent.keyDown(document.body, shortcut)).toBe(true);
  expect(screen.queryByRole("link", { name: "Portfolio stats" })).toBeNull();
  view.unmount();
  await open();
  fireEvent.click(button("Add holding"));
  const input = screen.getByLabelText("Symbol");
  input.focus();
  expect(fireEvent.keyDown(input, shortcut)).toBe(true);
  expect(input).toHaveFocus();
});

it("preserves the draft and holdings filter when a workspace moves to the front", async () => {
  const view = await open();
  change("Filter holdings", "Apple");
  fireEvent.click(button("Add holding"));
  change("Symbol", "MSFT");
  change("Shares", "2.5");
  fireEvent.click(button("Retirement"));
  expect(props.onTaskChange).toHaveBeenCalledWith("retirement");
  view.rerender(<InvestmentsDashboard {...props} task="retirement" />);
  expect(button("Retirement")).toHaveAttribute("aria-pressed", "true");
  const rail = within(screen.getByRole("navigation", { name: "Section navigation" }));
  expect(rail.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "#hero", "#retirement", "#research-section", "#performance", "#portfolio-stats", "#holdings-list",
  ]);
  expect(filter()).toHaveValue("Apple");
  expect(screen.getByLabelText("Symbol")).toHaveValue("MSFT");
  expect(screen.getByLabelText("Shares")).toHaveValue(2.5);
});

it("opens the form from the header, saves a fractional position and announces confirmed removal", async () => {
  await open([], [quotes()[0]]);
  const panel = screen.getByRole("region", { name: "Add a holding" });
  panel.scrollIntoView = jest.fn();
  fireEvent.click(button("Add a holding"));
  act(() => jest.advanceTimersByTime(200));
  expect(panel.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  expect(screen.getByLabelText("Symbol")).toHaveFocus();
  change("Symbol", "aapl");
  change("Shares", "1.25");
  change("Avg cost ($)", "123.50");
  await act(async () => { fireEvent.click(button("Add position")); });
  expect(saved()).toEqual([{ symbol: "AAPL", shares: 1.25, averageCost: 123.5 }]);
  expect(screen.getByText("AAPL added to holdings.")).toHaveAttribute("role", "status");
  fireEvent.click(button("Remove AAPL"));
  expect(saved()).toHaveLength(1);
  fireEvent.click(button("Confirm remove holding"));
  expect(saved()).toEqual([]);
  expect(screen.getByText("AAPL removed from holdings.")).toHaveAttribute("role", "status");
  expect(screen.queryByLabelText("Filter holdings")).toBeNull();
});

it("opens research for the selected holding without animated scrolling under reduced motion", async () => {
  await open();
  const section = screen.getByRole("region", { name: "Company research" });
  section.scrollIntoView = jest.fn();
  fireEvent.click(button("Research MSFT"));
  expect(props.onResearchSymbolChange).toHaveBeenCalledWith("MSFT");
  act(() => jest.advanceTimersByTime(80));
  expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
});

async function addPosition(symbol: string, shares: string, cost: string) {
  fireEvent.click(button("Add holding"));
  change("Symbol", symbol);
  change("Shares", shares);
  change("Avg cost ($)", cost);
  await act(async () => { fireEvent.click(button("Add position")); });
}

it("shows the first new position after the last filtered holding was removed", async () => {
  await open(["AAPL"]);
  change("Filter holdings", "AAPL");
  fireEvent.click(button("Remove AAPL"));
  fireEvent.click(button("Confirm remove holding"));
  expect(screen.queryByLabelText("Filter holdings")).toBeNull();
  await addPosition("MSFT", "2", "300");
  expect(filter()).toHaveValue("");
  expect(button("Research MSFT")).toBeVisible();
});

it("keeps edits in this tab during a failed save and persists them when the next write succeeds", async () => {
  await open([]);
  const blocked = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  await addPosition("AAPL", "2", "120");
  expect(saved()).toEqual([]);
  expect(button("Research AAPL")).toBeVisible();
  expect(screen.getByText(/Portfolio changes are available in this tab/)).toBeVisible();
  blocked.mockRestore();
  await addPosition("MSFT", "1", "310");
  expect(saved()).toEqual([
    { symbol: "AAPL", shares: 2, averageCost: 120 },
    { symbol: "MSFT", shares: 1, averageCost: 310 },
  ]);
  expect(screen.queryByText(/Portfolio changes are available in this tab/)).toBeNull();
});

it("merges a second purchase at weighted average cost without fetching the same quote again", async () => {
  await open(["AAPL"], [quotes()[0]]);
  await addPosition("aapl", "3", "107");
  expect(saved()).toEqual([{ symbol: "AAPL", shares: 4, averageCost: 105 }]);
  expect(requestQuotes).toHaveBeenCalledTimes(1);
  expect(screen.getAllByLabelText("Research AAPL")).toHaveLength(1);
});

it("keeps the filter through cross-tab edits until the portfolio becomes empty", async () => {
  await open();
  change("Filter holdings", "AAPL");
  const sync = async (symbols: string[]) => {
    const newValue = JSON.stringify(symbols.map((symbol) => ({ symbol, shares: 2, averageCost: 90 })));
    localStorage.setItem(STORAGE_KEY, newValue);
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, newValue }));
    });
  };
  await sync(["MSFT"]);
  expect(filter()).toHaveValue("AAPL");
  expect(screen.getByText(/No holdings match/)).toBeVisible();
  await sync([]);
  expect(screen.queryByLabelText("Filter holdings")).toBeNull();
  await sync(["MSFT"]);
  expect(filter()).toHaveValue("");
  expect(button("Research MSFT")).toBeVisible();
});
