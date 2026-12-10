/**
 * @jest-environment node
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures are edited loosely per test */
import { assessInvestmentsIndex } from "../verify-investments-snapshot.mjs";

const LAST_UPDATED = "2026-11-17T08:45:00Z";
const NOW = Date.parse(LAST_UPDATED) + 30 * 60000;
const SYMBOLS = Array.from({ length: 20 }, (_, i) => `S${i}`);

/** A healthy run: every symbol fresh, priced the day before, nothing reused. */
function healthyIndex(): any {
  return {
    lastUpdated: LAST_UPDATED,
    symbols: [...SYMBOLS],
    failed: [],
    entries: SYMBOLS.map((symbol) => ({ symbol, stale: false, asOf: "2026-11-17", retainedSections: [] })),
    priceHealth: { pricedCount: 20, missingCount: 0, recentCount: 20, maxAgeDays: 7, oldestAsOf: "2026-11-16" },
  };
}

const pricedOn = (date: string) => () => ({ capabilities: { price: true }, freshness: { sections: { price: date } } });

function assess(edit: (index: any) => void = () => {}, readSnapshot: (symbol: string) => any = pricedOn("2026-11-16")) {
  const index = healthyIndex();
  edit(index);
  return assessInvestmentsIndex(index, readSnapshot, NOW);
}

describe("assessInvestmentsIndex", () => {
  it("passes a healthy run and reports the step outputs", () => {
    const result = assess();
    expect(result.error).toBeNull();
    expect(result.outputs).toEqual({
      success_count: 20,
      fresh_count: 20,
      stale_count: 0,
      failed_count: 0,
      with_price: 20,
      rotation_overdue: 0,
    });
  });

  it("fails an index the refresh did not rewrite", () => {
    const result = assessInvestmentsIndex(healthyIndex(), pricedOn("2026-11-16"), Date.parse(LAST_UPDATED) + 3 * 3600000);
    expect(result.error).toMatch(/^index\.lastUpdated is older than 2 hours/);
    expect(result.lines).toHaveLength(3);
  });

  it("distinguishes fresh results from stale recoveries", () => {
    expect(assess((index) => index.entries.forEach((entry: any) => (entry.stale = true))).error).toMatch(
      /^No symbols refreshed successfully/
    );
    expect(assess((index) => (index.freshCount = 19)).error).toBe(
      "Fresh/stale counts do not reconcile with the available symbol count."
    );
    // 17 of 20 stale warns, 19 of 20 fails.
    const mostlyStale = assess((index) => index.entries.slice(0, 17).forEach((entry: any) => (entry.stale = true)));
    expect(mostlyStale.error).toBeNull();
    expect(mostlyStale.lines).toContain("::warning::85.0% of symbols are using earlier snapshots.");
    expect(assess((index) => index.entries.slice(0, 19).forEach((entry: any) => (entry.stale = true))).error).toBe(
      "More than 90% of the research universe is using earlier snapshots."
    );
  });

  it("gates on the dates of the prices and not on the time of the run", () => {
    const result = assess((index) => (index.priceHealth.recentCount = 18));
    expect(result.error).toMatch(/^Only 90\.0% of symbols have a recent price \(need 95%\)/);
  });

  it("fails a symbol marked fresh whose price is more than seven days old", () => {
    expect(assess(() => {}, pricedOn("2026-11-10")).error).toBeNull();
    expect(assess(() => {}, pricedOn("2026-11-09")).error).toMatch(
      /^Symbols marked fresh have delayed price history: S0:2026-11-09/
    );
  });

  it("fails when fewer than 80% of snapshots hold price history", () => {
    const result = assess(() => {}, (symbol) => {
      if (["S0", "S1", "S2", "S3", "S4"].includes(symbol)) throw new Error("missing");
      return pricedOn("2026-11-16")();
    });
    expect(result.error).toMatch(/^Only 75\.0% of symbols have valid price history \(threshold: 80%\)/);
    expect(result.lines).toContain("Symbols missing price (first 20): S0, S1, S2, S3, S4");
  });

  it("reports partial retention without gating on it", () => {
    const result = assess((index) => index.entries.forEach((entry: any) => (entry.partial = true)));
    expect(result.error).toBeNull();
    expect(result.lines).toContain("Symbols carrying one or more retained sections: 20 (100.0%)");
  });

  it("warns past 75% reused fundamentals and fails past 90%", () => {
    const reuse = (count: number) => (index: any) =>
      index.entries.slice(0, count).forEach((entry: any) => (entry.retainedSections = ["fundamentals"]));
    const warned = assess(reuse(16));
    expect(warned.error).toBeNull();
    expect(warned.lines).toContain(
      "::warning::80.0% of symbols are reusing earlier fundamentals; the non-price sections may be degrading."
    );
    expect(assess(reuse(19)).error).toMatch(/^More than 90% of the research universe is reusing earlier fundamentals/);
  });

  it("counts stale symbols more than 21 days past their last full fetch without failing", () => {
    const result = assess((index) => {
      index.entries[0] = { symbol: "S0", stale: true, asOf: "2026-10-27" };
      index.entries[1] = { symbol: "S1", stale: true, asOf: "2026-10-26" };
    });
    expect(result.error).toBeNull();
    expect(result.outputs?.rotation_overdue).toBe(1);
    expect(result.lines).toContain(
      "::warning::1 symbols are more than 21 days past their last full fetch, led by S1 at 22 days."
    );
  });
});
