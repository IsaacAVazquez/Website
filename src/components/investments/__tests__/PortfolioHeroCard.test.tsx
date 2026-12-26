import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { PortfolioHeroCard } from "../PortfolioHeroCard";
import { formatShortUtcDate, toLocalDateKey } from "@/lib/date-formatters";
import type { PortfolioSnapshot, PortfolioSummary } from "@/types/investment";

let mockReducedMotion = false;
jest.mock("@/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReducedMotion,
}));

// jest.setup.js installs an observer that never reports. This one reports a
// 600px wide chart as soon as it observes, the way a laid-out page would.
let chartWidth = 600;
const SetupResizeObserver = global.ResizeObserver;
class ReportingResizeObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe() {
    this.callback(
      [{ contentRect: { width: chartWidth } } as ResizeObserverEntry],
      this as unknown as ResizeObserver
    );
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  global.ResizeObserver = ReportingResizeObserver as unknown as typeof ResizeObserver;
  chartWidth = 600;
  mockReducedMotion = false;
});
afterEach(() => {
  global.ResizeObserver = SetupResizeObserver;
  jest.useRealTimers();
});

const summary: PortfolioSummary = {
  totalValue: 12345.678,
  totalCost: 10000,
  totalGainLoss: 2345.68,
  totalGainLossPercent: 23.4568,
  dayChange: 123.45,
  dayChangePercent: 1.004,
};

function daysAgo(n: number, totalValue: number): PortfolioSnapshot {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return { date: toLocalDateKey(d), totalValue, totalCost: 10000, holdingCount: 3 };
}

const baseProps = {
  summary,
  snapshots: [] as PortfolioSnapshot[],
  isLoading: false,
  marketStatus: "Market open",
  hasLiveQuotes: true,
  allQuotesLive: true,
};

function chart(container: HTMLElement) {
  return container.querySelector(".invest-chart-wrap svg") as SVGSVGElement;
}

/** The axis labels as drawn, dollars and dates apart, with where each date is centred. */
function axisLabels(container: HTMLElement) {
  const texts = Array.from(chart(container).querySelectorAll("g > text"));
  const isDollar = (t: Element) => (t.textContent ?? "").startsWith("$");
  return {
    dollars: texts.filter(isDollar).map((t) => t.textContent ?? ""),
    dates: texts
      .filter((t) => !isDollar(t))
      .map((t) => ({ text: t.textContent ?? "", x: Number(t.getAttribute("x")) })),
  };
}

function pressed() {
  return screen
    .getAllByRole("button")
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);
}

describe("PortfolioHeroCard summary", () => {
  it("shows a fetching skeleton before the first quotes arrive", () => {
    render(<PortfolioHeroCard {...baseProps} summary={{ ...summary, totalValue: 0 }} isLoading />);
    expect(screen.getByRole("status")).toHaveTextContent("Fetching market quotes");
    expect(screen.queryByRole("region", { name: "Portfolio total value" })).toBeNull();
  });

  it("splits the balance and signs the day and all-time changes", () => {
    const { container } = render(<PortfolioHeroCard {...baseProps} />);
    expect(screen.getByRole("region", { name: "Portfolio total value" })).toBeInTheDocument();
    expect(screen.getByText("Total portfolio value · Market open", { exact: false })).toBeInTheDocument();
    const balance = container.querySelector(".invest-hero-balance") as HTMLElement;
    expect(Array.from(balance.children).map((c) => c.textContent)).toEqual(["$12,345", ".68", "USD"]);

    const chip = container.querySelector(".chip") as HTMLElement;
    expect(chip.textContent).toBe("+$123.45");
    expect(chip.className).toContain("pos");
    expect(screen.getByText("+1.00% latest session")).toBeInTheDocument();
    expect(screen.getByText("+23.46% all time")).toBeInTheDocument();
    expect(container.querySelector(".invest-hero-livedot")).not.toBeNull();
  });

  it("marks a losing session and a partial set of live quotes", () => {
    const { container } = render(
      <PortfolioHeroCard
        {...baseProps}
        allQuotesLive={false}
        summary={{ ...summary, dayChange: -50, dayChangePercent: -0.4, totalGainLossPercent: -2 }}
      />
    );
    const chip = container.querySelector(".chip") as HTMLElement;
    expect(chip.textContent).toBe("−$50.00");
    expect(chip.className).toContain("neg");
    expect(screen.getByText("−0.40% latest session · partial")).toBeInTheDocument();
    expect(screen.getByText("−2.00% all time")).toBeInTheDocument();
  });

  it("prints a dash and the reason for the all-time return when every holding is at cost", () => {
    render(<PortfolioHeroCard {...baseProps} hasLiveQuotes={false} allAtCost />);
    expect(screen.getByText("— all time · needs a quote")).toBeInTheDocument();
  });

  it("says the day change is unavailable without live quotes", () => {
    const { container } = render(<PortfolioHeroCard {...baseProps} hasLiveQuotes={false} />);
    expect(screen.getByText("Day change unavailable")).toBeInTheDocument();
    expect(container.querySelector(".chip")).toBeNull();
    expect(container.querySelector(".invest-hero-livedot")).toBeNull();
  });
});

describe("PortfolioHeroCard chart", () => {
  it("tells a first visit how the line starts", () => {
    const { container } = render(<PortfolioHeroCard {...baseProps} />);
    expect(pressed()).toEqual(["ALL"]);
    const tspans = Array.from(chart(container).querySelectorAll("tspan")).map((t) => t.textContent);
    expect(tspans).toEqual([
      "A point is saved on a day you visit",
      "with a current quote for every holding,",
      "and the line draws once there are two.",
    ]);
    expect(chart(container).querySelector("path")).toBeNull();
    expect(chart(container)).toHaveAccessibleName(
      "A point is saved on a day you visit with a current quote for every holding, and the line draws once there are two."
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("draws at a sheet's width for a print, whatever the window's is", () => {
    chartWidth = 318;
    const { container } = render(<PortfolioHeroCard {...baseProps} snapshots={[daysAgo(1, 100), daysAgo(0, 120)]} />);
    const svg = container.querySelector(".invest-chart-wrap svg")!;
    expect(svg).toHaveAttribute("viewBox", "0 0 318 150");
    // The browser lays the print out when the handler returns, before act flushes.
    let printed: string | null = null;
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
      printed = svg.getAttribute("viewBox");
    });
    expect(printed).toBe("0 0 700 190");
    fireEvent(window, new Event("afterprint"));
    expect(svg).toHaveAttribute("viewBox", "0 0 318 150");
  });

  it("starts on the narrowest range holding two points", () => {
    const { container } = render(
      <PortfolioHeroCard {...baseProps} snapshots={[daysAgo(60, 9000), daysAgo(20, 9500), daysAgo(1, 10000)]} />
    );
    expect(pressed()).toEqual(["1M"]);
    // Two of the three points fall in the month, so the line draws.
    expect(chart(container).querySelectorAll("path")).toHaveLength(2);
    expect(chart(container).querySelectorAll("circle.inv-hero-point")).toHaveLength(2);
  });

  it("says a picked range is too sparse, and redraws when a wider one is picked", () => {
    const { container } = render(
      <PortfolioHeroCard {...baseProps} snapshots={[daysAgo(80, 9000), daysAgo(40, 9500)]} />
    );
    expect(pressed()).toEqual(["3M"]);

    fireEvent.click(screen.getByRole("button", { name: "1W" }));
    expect(pressed()).toEqual(["1W"]);
    const tspans = Array.from(chart(container).querySelectorAll("tspan")).map((t) => t.textContent);
    expect(tspans).toEqual(["Not enough saved points", "in this range yet."]);
    expect(chart(container)).toHaveAccessibleName("Not enough saved points in this range yet.");

    fireEvent.click(screen.getByRole("button", { name: "ALL" }));
    expect(chart(container).querySelectorAll("path")).toHaveLength(2);
  });

  it("falls back to ALL when only the full history has two points", () => {
    render(<PortfolioHeroCard {...baseProps} snapshots={[daysAgo(800, 5000), daysAgo(500, 7000)]} />);
    expect(pressed()).toEqual(["ALL"]);
  });

  it("labels the value axis in compact dollars and the time axis by day", () => {
    const { container } = render(
      <PortfolioHeroCard {...baseProps} snapshots={[daysAgo(6, 10000), daysAgo(3, 12000), daysAgo(0, 15000)]} />
    );
    const labels = Array.from(chart(container).querySelectorAll("g > text")).map((t) => t.textContent ?? "");
    const dollars = labels.filter((l) => l.startsWith("$"));
    expect(dollars.length).toBeGreaterThan(1);
    dollars.forEach((l) => expect(l).toMatch(/^\$\d+(\.\d+)?k$/));
    const days = labels.filter((l) => !l.startsWith("$"));
    expect(days.length).toBeGreaterThan(0);
    days.forEach((l) => expect(l).toMatch(/^[A-Z][a-z]{2} \d{2}$/));
  });

  it.each([
    ["equal totals", [30088.65, 30088.65]],
    ["totals a dollar apart", [30088.65, 30089.65]],
    ["a small move", [71400, 71251.57]],
    ["a six figure book", [365740, 365740, 366100]],
    ["a book that crosses a million", [999900, 1000400]],
    ["a small book", [480, 480]],
  ])("prints each dollar label once and inside the margin for %s", (_, totals) => {
    const { container } = render(
      <PortfolioHeroCard {...baseProps} snapshots={totals.map((total, i) => daysAgo(totals.length - i, total))} />
    );
    const { dollars } = axisLabels(container);
    expect(dollars.length).toBeGreaterThan(1);
    expect(new Set(dollars).size).toBe(dollars.length);
    // The margin holds 52px, and the mono face runs 6.4px a character.
    expect(Math.max(...dollars.map((d) => d.length))).toBeLessThanOrEqual(8);
  });

  it.each([
    [2, 600],
    [3, 270],
    [8, 270],
    [8, 600],
    [60, 270],
    [60, 640],
    [365, 640],
  ])("prints each date once, clear of the next, for %i saved days at %ipx", (days, width) => {
    chartWidth = width;
    const { container } = render(
      <PortfolioHeroCard
        {...baseProps}
        snapshots={Array.from({ length: days }, (_, i) => daysAgo(days - 1 - i, 10000 + i * 10))}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "ALL" }));
    const { dates } = axisLabels(container);
    expect(dates.length).toBeGreaterThan(1);
    expect(new Set(dates.map((d) => d.text)).size).toBe(dates.length);
    const textWidth = 6.4 * "Dec 24".length;
    // The plot starts 8px inside the drawing.
    expect(dates[0].x - textWidth / 2).toBeGreaterThanOrEqual(-8);
    dates.slice(1).forEach((d, i) => expect(d.x - dates[i].x).toBeGreaterThan(textWidth));
  });

  it("prints the year once a history reaches the same day of another year", () => {
    const { container } = render(
      <PortfolioHeroCard
        {...baseProps}
        snapshots={["2024-12-24", "2025-12-24", "2026-12-24"].map((date) => ({ ...daysAgo(0, 10000), date }))}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "ALL" }));
    const labels = axisLabels(container).dates.map((d) => d.text);
    expect(new Set(labels).size).toBe(labels.length);
    labels.forEach((label) => expect(label).toMatch(/^[A-Z][a-z]{2} \d{4}$/));
  });

  it("names the chart after the range on show and lists its saved values", () => {
    const snapshots = [daysAgo(20, 9000), daysAgo(3, 10000), daysAgo(1, 9900)];
    const [first, second, last] = snapshots.map((s) => formatShortUtcDate(s.date));
    const { container } = render(<PortfolioHeroCard {...baseProps} snapshots={snapshots} />);
    expect(pressed()).toEqual(["1W"]);
    expect(chart(container)).toHaveAccessibleName(
      `Portfolio value chart. It goes from $10,000.00 on ${second} to $9,900.00 on ${last}, down $100.00 (−1.00%).`
    );

    fireEvent.click(screen.getByRole("button", { name: "1M" }));
    expect(chart(container)).toHaveAccessibleName(
      `Portfolio value chart. It goes from $9,000.00 on ${first} to $9,900.00 on ${last}, up $900.00 (+10.00%).`
    );
    const table = screen.getByRole("table", { name: "Saved portfolio values" });
    expect(within(table).getAllByRole("rowheader").map((th) => th.textContent)).toEqual([first, second, last]);
    expect(within(table).getAllByRole("cell").map((td) => td.textContent)).toEqual([
      "$9,000.00",
      "$10,000.00",
      "$9,900.00",
    ]);
  });

  it("pulses the latest point unless reduced motion is asked for", () => {
    const snapshots = [daysAgo(2, 10000), daysAgo(1, 11000)];
    const { container, unmount } = render(<PortfolioHeroCard {...baseProps} snapshots={snapshots} />);
    expect(chart(container).querySelectorAll("animate")).toHaveLength(2);
    unmount();

    mockReducedMotion = true;
    const reduced = render(<PortfolioHeroCard {...baseProps} snapshots={snapshots} />);
    expect(chart(reduced.container).querySelectorAll("animate")).toHaveLength(0);
    // The static ring still marks the latest point.
    expect(chart(reduced.container).querySelectorAll("circle[r='6']")).toHaveLength(1);
  });

  it("drops the per-point dots on a long history", () => {
    const snapshots = Array.from({ length: 25 }, (_, i) => daysAgo(25 - i, 10000 + i * 10));
    const { container } = render(<PortfolioHeroCard {...baseProps} snapshots={snapshots} />);
    expect(pressed()).toEqual(["1W"]);
    fireEvent.click(screen.getByRole("button", { name: "1M" }));
    expect(chart(container).querySelectorAll("circle.inv-hero-point")).toHaveLength(0);
    expect(chart(container).querySelectorAll("path")).toHaveLength(2);
  });

  it("keeps a flat history drawable", () => {
    const { container } = render(
      <PortfolioHeroCard {...baseProps} snapshots={[daysAgo(2, 10000), daysAgo(1, 10000)]} />
    );
    const line = chart(container).querySelectorAll("path")[1];
    expect(line.getAttribute("d")).not.toMatch(/NaN/);
    expect(chart(container)).toHaveAccessibleName(expect.stringMatching(/, with no change\.$/));
  });
});
