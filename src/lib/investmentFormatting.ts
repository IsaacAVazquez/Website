/**
 * Shared money/percent formatting for the investments portfolio surfaces.
 *
 * Previously these helpers were copy-pasted across `PortfolioHeroCard`,
 * `HoldingsTable`, and `PortfolioStatsGrid`. They are consolidated here so the
 * rounding, currency, and sign conventions stay identical across the dashboard.
 *
 * Conventions: U+2212 MINUS SIGN ("−") for negatives, "+" for positives, and an
 * em dash ("—") for non-finite percentages.
 */

import { isFiniteNumber } from "@/lib/utils";

/** `$1,234.56`. `fractionDigits` controls both min and max decimals. */
export function formatCurrency(n: number, fractionDigits = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(n);
}

/** `+$1,234.56` / `−$1,234.56`, signed by value. */
export function formatSignedCurrency(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${formatCurrency(Math.abs(n))}`;
}

/** `+12.34%` / `−12.34%`, or `—` for non-finite input. */
export function formatPercent(n: number | undefined): string {
  if (!isFiniteNumber(n)) return "—";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(2)}%`;
}

const PRICE_MULTIPLE = /p\/e|p\/s|p\/b|peg/i;

/**
 * Whether a lower value is the favorable side for an industry-comparison
 * metric. Valuation multiples (P/E, P/S, P/B, PEG) and discount/risk rates
 * read "cheaper/safer is better"; profitability and growth metrics read
 * "higher is better".
 */
export function isLowerBetterMetric(label: string): boolean {
  return PRICE_MULTIPLE.test(label) || /wacc|beta/i.test(label);
}

/**
 * Whether one of two figures can be called the better one. A P/E, P/S, P/B,
 * PEG, or ROE at or below zero usually means a loss, or more owed than owned,
 * so the lower multiple there isn't the cheaper stock, and a company with a
 * negative ROE can still be a profitable one.
 */
export function hasBetterSide(label: string, a: number, b: number): boolean {
  return !(PRICE_MULTIPLE.test(label) || /\broe\b/i.test(label)) || (a > 0 && b > 0);
}

/** Whether an industry-comparison metric is expressed in percentage units. */
export function isPercentMetric(label: string): boolean {
  return /margin|\broe\b|\broa\b|\broic\b|growth|yield|upside|wacc/i.test(label);
}

/**
 * `37.18` for ratio metrics, `26.60%` for percentage metrics, `—` for missing
 * values — keeps the industry-comparison tables honest about units.
 */
export function formatComparisonMetricValue(label: string, n: number | undefined): string {
  if (n === undefined || n === null || !Number.isFinite(n)) return "—";
  return isPercentMetric(label) ? `${n.toFixed(2)}%` : n.toFixed(2);
}

/**
 * "just now" / "1m ago" / "Xm ago" / "Xh ago" from a fixed instant. `now` is
 * the caller's `useClientNow()` reading, not `Date.now()` taken directly:
 * several of these dashboards seed real data during SSR, so computing "ago"
 * from `Date.now()` at render time would print different text on the server
 * than it does once the client hydrates a moment later and break hydration.
 */
export function formatMinutesAgo(date: Date, now: number): string {
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes === 1) return "1m ago";
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

/**
 * Splits a balance into a whole-dollar part and a cents part so the hero card
 * can render them at different type sizes (e.g. `$12,345` + `.67`).
 */
export function formatBalance(n: number): { whole: string; cents: string } {
  if (!Number.isFinite(n)) return { whole: "$0", cents: ".00" };
  const sign = n < 0 ? "−" : "";
  // Round to total cents first so 12.999 carries into the whole-dollar part
  // ($13.00) instead of rendering "$12.100".
  const totalCents = Math.round(Math.abs(n) * 100);
  const whole = Math.floor(totalCents / 100);
  const cents = totalCents % 100;
  return {
    whole: `${sign}$${whole.toLocaleString("en-US")}`,
    cents: `.${cents.toString().padStart(2, "0")}`,
  };
}
