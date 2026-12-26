import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

jest.mock("../GrowthPanel", () => ({
  GrowthPanel: () => null,
}));

jest.mock("../PriceChartPanel", () => ({
  PriceChartPanel: () => null,
}));

jest.mock("../ComparisonTab", () => ({
  ComparisonTab: () => null,
}));

import { StockSearch } from "../StockSearch";
import { ResearchSection } from "../ResearchSection";
import { AddStockForm } from "../AddStockForm";
import { __testUtils as liveQuoteTestUtils } from "@/hooks/useLiveQuote";
import { __testUtils as stockDataTestUtils } from "@/hooks/useStockData";
import { DISPLAY_TIME_ZONE } from "@/lib/date-formatters";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

function flushPromises() {
  return act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

// Fake-timer fast-forward past StockSearch's 200ms input debounce. Callers
// must enable jest.useFakeTimers() before typing so the debounce timer is
// registered against the fake clock.
function waitForDebounce() {
  return act(async () => {
    jest.advanceTimersByTime(250);
    await Promise.resolve();
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  valueSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function pressKey(input: HTMLInputElement, key: string) {
  input.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      code: key,
      bubbles: true,
    })
  );
}

function queryTabs(container: HTMLElement) {
  return Array.from(container.querySelectorAll('[role="tab"]')).map((tab) =>
    tab.textContent?.trim()
  );
}

const curatedIndex = {
  symbols: ["AAPL", "MSFT", "V"],
  failed: [],
  lastUpdated: "2026-03-16T08:00:00.000Z",
  entries: [
    {
      symbol: "AAPL",
      shortName: "Apple",
      longName: "Apple Inc.",
      searchText: "aapl apple apple inc",
    },
    {
      symbol: "MSFT",
      shortName: "Microsoft",
      longName: "Microsoft Corporation",
      searchText: "msft microsoft microsoft corporation",
    },
    {
      symbol: "V",
      shortName: "Visa",
      longName: "Visa Inc.",
      searchText: "v visa visa inc visa inc class a",
    },
  ],
};

const appleSnapshot = {
  symbol: "AAPL",
  source: "prefetched",
  lastUpdated: "2026-03-16T08:00:00.000Z",
  capabilities: {
    info: true,
    fundamentals: true,
    profitability: true,
    margins: true,
    growth: true,
    income_statement: true,
    balance_sheet: true,
    cash_flow: true,
    price: true,
    beta: true,
    wacc: true,
    industry: true,
    news: true,
    compare: true,
  },
  sections: {
    info: {
      shortName: "Apple",
      longName: "Apple Inc.",
      sector: "Technology",
      industry: "Consumer Electronics",
      country: "United States",
    },
    fundamentals: {
      ttmPe: 28.4,
      psRatio: 7.9,
      pbRatio: 41.2,
      pegRatio: 2.1,
      marketCap: 2900000000000,
    },
    profitability: { roe: 33.2, roic: 28.4, roa: 19.1 },
    margins: [{ grossMargin: 46.1, netMargin: 24.4, fcfMargin: 25.7 }],
    growth: [{ metric: "Revenue YoY", yoyGrowth: 8.5 }],
    income_statement: { quarterly: [], annual: [] },
    balance_sheet: { quarterly: [], annual: [] },
    cash_flow: { quarterly: [], annual: [] },
    beta: { beta5y: 1.12 },
    wacc: { wacc: 8.4 },
    industry: [{ metric: "P/E (TTM)", value: 28.4, industryAvg: 31.2 }],
    news: [{ title: "Apple expands services push", publisher: "Reuters" }],
    price: [
      { date: "2026-03-14", open: 192, high: 197, low: 191, close: 195, volume: 1000 },
      { date: "2026-03-15", open: 195, high: 199, low: 194, close: 198, volume: 1200 },
    ],
  },
};

const visaSnapshot = {
  symbol: "V",
  source: "prefetched",
  lastUpdated: "2026-03-16T08:00:00.000Z",
  capabilities: appleSnapshot.capabilities,
  sections: {
    ...appleSnapshot.sections,
    info: {
      shortName: "Visa",
      longName: "Visa Inc.",
      sector: "Financial Services",
      industry: "Credit Services",
      country: "United States",
      longBusinessSummary: "Visa operates a global payments network.",
    },
    fundamentals: {
      ttmPe: 31.2,
      psRatio: 15.2,
      pbRatio: 14.9,
      pegRatio: 2.4,
      marketCap: 620000000000,
    },
    beta: { beta5y: 0.95 },
    price: [
      { date: "2026-02-26", open: 334, high: 339, low: 333, close: 338.2, volume: 900 },
      { date: "2026-02-27", open: 338.2, high: 341.4, low: 337.5, close: 340.12, volume: 925 },
    ],
  },
};

const appleSnapshotWithoutPrice = {
  ...appleSnapshot,
  capabilities: {
    ...appleSnapshot.capabilities,
    price: false,
  },
  sections: {
    ...appleSnapshot.sections,
    price: undefined,
  },
};

describe("investments UI", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mockFetch.mockReset();
    stockDataTestUtils.clearCaches();
    liveQuoteTestUtils.clearQuoteCache();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    jest.useRealTimers();
  });

  it("matches company names and supports keyboard selection for curated symbols", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => curatedIndex,
    });

    const onChange = jest.fn();

    await act(async () => {
      root.render(<StockSearch value="" onChange={onChange} />);
    });
    await flushPromises();

    const input = container.querySelector(
      'input[aria-label="Search stock symbol"]'
    ) as HTMLInputElement | null;

    expect(input).not.toBeNull();

    jest.useFakeTimers();
    await act(async () => {
      if (!input) return;
      setInputValue(input, "visa");
    });
    await waitForDebounce();

    expect(document.body.textContent).toContain("Visa Inc.");

    await act(async () => {
      if (!input) return;
      pressKey(input, "ArrowDown");
      pressKey(input, "Enter");
    });

    expect(onChange).toHaveBeenCalledWith("V");
  });

  it("blocks non-curated symbols from entering research", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => curatedIndex,
    });

    const onChange = jest.fn();

    await act(async () => {
      root.render(<StockSearch value="" onChange={onChange} />);
    });
    await flushPromises();

    const input = container.querySelector(
      'input[aria-label="Search stock symbol"]'
    ) as HTMLInputElement | null;

    expect(input).not.toBeNull();

    jest.useFakeTimers();
    await act(async () => {
      if (!input) return;
      setInputValue(input, "SHOP");
    });
    await waitForDebounce();

    await act(async () => {
      if (!input) return;
      pressKey(input, "Enter");
    });

    expect(onChange).not.toHaveBeenCalled();
    expect(container.textContent).toContain("My data covers a curated set of tickers only");
  });

  it("blocks adding holdings that cannot receive market quotes", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => curatedIndex,
    });

    const onAdd = jest.fn();

    await act(async () => {
      root.render(<AddStockForm onAdd={onAdd} />);
    });
    await flushPromises();

    await act(async () => {
      const button = Array.from(container.querySelectorAll("button")).find((item) =>
        item.textContent?.includes("Add holding")
      ) as HTMLButtonElement | undefined;
      button?.click();
    });
    await flushPromises();

    const symbolInput = container.querySelector("#add-symbol") as HTMLInputElement | null;
    const sharesInput = container.querySelector("#add-shares") as HTMLInputElement | null;
    const costInput = container.querySelector("#add-cost") as HTMLInputElement | null;

    await act(async () => {
      if (!symbolInput || !sharesInput || !costInput) return;
      setInputValue(symbolInput, "SHOP");
      setInputValue(sharesInput, "3");
      setInputValue(costInput, "80");
    });

    await act(async () => {
      const button = Array.from(container.querySelectorAll("button")).find((item) =>
        item.textContent?.includes("Add position")
      ) as HTMLButtonElement | undefined;
      button?.click();
    });

    expect(onAdd).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "SHOP wasn't added, since it isn't one of the 3 tickers this tracker covers. The Symbol box suggests them as you type."
    );
  });

  it("asks for the ticker list again on Add position when it didn't load", async () => {
    mockFetch.mockRejectedValue(new Error("offline"));
    const onAdd = jest.fn();
    await act(async () => {
      root.render(<AddStockForm onAdd={onAdd} />);
    });
    const press = async (label: string) => {
      await act(async () => (container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement).click());
      await flushPromises();
    };

    await press("Add holding");
    await act(async () => {
      setInputValue(container.querySelector("#add-symbol") as HTMLInputElement, "MSFT");
      setInputValue(container.querySelector("#add-shares") as HTMLInputElement, "3");
      setInputValue(container.querySelector("#add-cost") as HTMLInputElement, "80");
    });
    await press("Add position");
    expect(container.textContent).toContain("Ticker coverage could not be checked. Try again in a moment.");

    let load!: (response: unknown) => void;
    mockFetch.mockReturnValue(new Promise((resolve) => (load = resolve)));
    await press("Add position");
    // The list can be slow. What is typed meanwhile counts, and focus stays where the visitor put it.
    await act(async () => setInputValue(container.querySelector("#add-shares") as HTMLInputElement, "30"));
    const elsewhere = document.body.appendChild(document.createElement("button"));
    elsewhere.focus();
    await act(async () => load({ ok: true, json: async () => curatedIndex }));
    await flushPromises();
    expect(onAdd).toHaveBeenCalledWith({ symbol: "MSFT", shares: 30, averageCost: 80 });
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it.each([
    ["the page", false],
    ["something around the button, as in Safari", true],
  ])("returns focus to the Add holding toggle when the form closes with focus on %s", async (_, isAround) => {
    jest.useFakeTimers();
    mockFetch.mockResolvedValue({ ok: true, json: async () => curatedIndex });
    await act(async () => {
      root.render(<AddStockForm onAdd={jest.fn()} />);
    });
    const toggle = () => container.querySelector('button[aria-label="Add holding"]') as HTMLButtonElement | null;

    await act(async () => toggle()?.click());
    if (isAround) {
      container.tabIndex = -1;
      container.focus();
    }
    await act(async () => (container.querySelector('button[aria-label="Cancel"]') as HTMLButtonElement | null)?.click());
    act(() => jest.runOnlyPendingTimers());

    expect(document.activeElement).toBe(toggle());
  });

  function mockVisaQuote(asOf: string) {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/data/investments/index.json")) {
        return Promise.resolve({
          ok: true,
          json: async () => curatedIndex,
        });
      }

      if (url.includes("/data/investments/V/snapshot.json")) {
        return Promise.resolve({
          ok: true,
          json: async () => visaSnapshot,
        });
      }

      if (url.includes("/api/investments/quotes?symbols=V")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            quotes: [
              {
                symbol: "V",
                price: 352.45,
                change: 3.1,
                changePercent: 0.89,
                dayHigh: 353,
                dayLow: 348.2,
                open: 349.7,
                previousClose: 349.35,
                volume: 2500000,
                marketCap: 0,
                name: "Visa Inc.",
                asOf,
                source: "finnhub",
              },
            ],
            timestamp: "2026-03-16T15:30:00.000Z",
          }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });
  }

  async function renderVisaResearch() {
    await act(async () => {
      root.render(
        <ResearchSection
          symbol="V"
          activeTab="overview"
          onTabChange={() => {}}
        />
      );
    });
    await flushPromises();
    await flushPromises();
  }

  function marketTimeLabel(asOf: string) {
    return new Date(asOf).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: DISPLAY_TIME_ZONE,
      timeZoneName: "short",
    });
  }

  it("dates a weekend quote with its market time and shows no live dot", async () => {
    // A Sunday visit gets Friday's close. The provider's response time is new,
    // and the trade it describes is two days old.
    const asOf = new Date(Date.now() - 47 * 60 * 60 * 1000).toISOString();
    mockVisaQuote(asOf);
    await renderVisaResearch();

    expect(container.textContent).toContain("$352.45");
    expect(container.textContent).toContain(
      `Market quote as of ${marketTimeLabel(asOf)}`
    );
    expect(container.querySelector(".invest-hero-livedot")).toBeNull();
  });

  it("uses market quotes for current price while labeling stale historical data", async () => {
    const asOf = new Date().toISOString();
    mockVisaQuote(asOf);
    await renderVisaResearch();

    expect(container.textContent).toContain("Visa Inc.");
    expect(container.textContent).toContain("$352.45");
    expect(container.textContent).toContain(
      `Market quote as of ${marketTimeLabel(asOf)}`
    );
    expect(container.querySelector(".invest-hero-livedot")).not.toBeNull();

    const tabs = queryTabs(container);
    expect(tabs).toEqual(
      expect.arrayContaining([
        "Overview",
        "Growth",
        "Valuation",
        "Industry",
        "Chart",
        "Compare",
      ])
    );
  });

  it("falls back to the saved close and price-as-of copy when market quotes are unavailable", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/data/investments/index.json")) {
        return Promise.resolve({
          ok: true,
          json: async () => curatedIndex,
        });
      }

      if (url.includes("/data/investments/AAPL/snapshot.json")) {
        return Promise.resolve({
          ok: true,
          json: async () => appleSnapshot,
        });
      }

      if (url.includes("/api/investments/quotes?symbols=AAPL")) {
        return Promise.resolve({
          ok: false,
          status: 503,
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <ResearchSection
          symbol="AAPL"
          activeTab="overview"
          onTabChange={() => {}}
        />
      );
    });
    await flushPromises();
    await flushPromises();

    expect(container.textContent).toContain("Apple Inc.");
    expect(container.textContent).toContain("$198.00");
    expect(container.textContent).toContain("Price as of Mar 15, 2026");
    expect(container.textContent).toContain("Showing the latest saved close from Mar 15, 2026.");
    expect(container.textContent).toContain("Market quote is temporarily unavailable.");
  });

  it("keeps focus around Retry when the button goes with its own press", async () => {
    const failThenRetry = async (tab: "overview" | "industry") => {
      stockDataTestUtils.clearCaches();
      mockFetch.mockRejectedValue(new Error("offline"));
      await act(async () => {
        root.render(<ResearchSection symbol="V" activeTab={tab} onTabChange={() => {}} />);
      });
      await flushPromises();
      const retry = Array.from(container.querySelectorAll("button")).find((item) => item.textContent === "Retry")!;
      retry.focus();
      mockVisaQuote(new Date().toISOString());
      await act(async () => retry.click());
      await flushPromises();
      expect(retry.isConnected).toBe(false);
    };

    // The company itself didn't load, so there are no tabs yet.
    await failThenRetry("overview");
    expect(document.activeElement?.id).toBe("research-section");
    // The company is here and one tab's own request failed.
    await failThenRetry("industry");
    expect(document.activeElement?.id).toBe("research-panel-industry");
  });

  it("shows a no-price state when neither market quotes nor historical prices are available", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/data/investments/index.json")) {
        return Promise.resolve({
          ok: true,
          json: async () => curatedIndex,
        });
      }

      if (url.includes("/data/investments/AAPL/snapshot.json")) {
        return Promise.resolve({
          ok: true,
          json: async () => appleSnapshotWithoutPrice,
        });
      }

      if (url.includes("/api/investments/quotes?symbols=AAPL")) {
        return Promise.resolve({
          ok: false,
          status: 503,
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <ResearchSection
          symbol="AAPL"
          activeTab="overview"
          onTabChange={() => {}}
        />
      );
    });
    await flushPromises();
    await flushPromises();

    expect(container.textContent).toContain("Apple Inc.");
    expect(container.textContent).toContain("Unavailable");
    expect(container.textContent).toContain("No price data");
    expect(container.textContent).toContain("Market quote is temporarily unavailable.");
    expect(container.textContent).not.toContain("Price as of Mar 16, 2026");
  });
});
