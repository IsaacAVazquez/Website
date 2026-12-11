"use client";

import React from "react";
import type {
  EnhancedHolding,
  PortfolioSummary as PortfolioSummaryType,
} from "@/types/investment";
import {
  formatCurrency,
  formatPercent,
} from "@/lib/investmentFormatting";
import { MetricTooltip } from "./MetricTooltip";
import styles from "@/app/investments/investments.module.css";

// The cost basis tile's short form, for a book too large for the tile.
const compactCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
});

interface Props {
  summary: PortfolioSummaryType;
  holdings: EnhancedHolding[];
}

interface ComputedStats {
  topHolding: { symbol: string; allocationPercent: number } | null;
  bestPerformer: { symbol: string; gainLossPercent: number } | null;
  biggestDayMove: { symbol: string; dayChangePercent: number } | null;
  positions: number;
  concentration: number;
  /** True when at least one holding has a market price, so the shares mean something. */
  hasPrices: boolean;
}

function computeStats(holdings: EnhancedHolding[]): ComputedStats {
  const positions = holdings.length;
  if (positions === 0) {
    return {
      topHolding: null,
      bestPerformer: null,
      biggestDayMove: null,
      positions: 0,
      concentration: 0,
      hasPrices: false,
    };
  }

  // A holding valued at cost basis has no real price, so it cannot rank as the
  // top holding, the best performer, or part of the top-three share.
  const priced = holdings.filter((h) => h.priceSource !== "costBasis");
  const sortedByAllocation = [...priced]
    .filter((h) => h.allocationPercent !== null)
    .sort((a, b) => (b.allocationPercent ?? 0) - (a.allocationPercent ?? 0));
  const top = sortedByAllocation[0] ?? null;

  const concentration = sortedByAllocation
    .slice(0, 3)
    .reduce((sum, h) => sum + (h.allocationPercent ?? 0), 0);

  const sortedByReturn = [...priced].sort(
    (a, b) => b.gainLossPercent - a.gainLossPercent,
  );
  const best = sortedByReturn[0] ?? null;

  const sortedByDayMove = holdings
    .filter((holding) => holding.priceSource === "live")
    .sort(
    (a, b) => Math.abs(b.dayChangePercent) - Math.abs(a.dayChangePercent),
  );
  const biggestMove = sortedByDayMove[0] ?? null;

  return {
    topHolding: top
      ? { symbol: top.symbol, allocationPercent: top.allocationPercent ?? 0 }
      : null,
    bestPerformer: best
      ? { symbol: best.symbol, gainLossPercent: best.gainLossPercent }
      : null,
    biggestDayMove: biggestMove
      ? { symbol: biggestMove.symbol, dayChangePercent: biggestMove.dayChangePercent }
      : null,
    positions,
    concentration,
    hasPrices: priced.length > 0,
  };
}

interface StatCellProps {
  label: string;
  hint: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "default" | "pos" | "neg";
  subTone?: "default" | "pos" | "neg";
  /** Printed in place of the value when the full figure does not fit the tile. */
  compactValue?: string;
}

function StatCell({ label, hint, value, sub, tone = "default", subTone = "default", compactValue }: StatCellProps) {
  const valueClass = tone === "pos" ? styles.statPos : tone === "neg" ? styles.statNeg : "";
  const subClass = subTone === "pos" ? styles.statPos : subTone === "neg" ? styles.statNeg : "";
  const full = String(value);
  return (
    <div className={styles.statCell}>
      <span className={styles.statLabel}>
        <MetricTooltip term={label} definition={hint} focusable>
          {label}
        </MetricTooltip>
      </span>
      {compactValue ? (
        <span
          className={styles.statValue + " " + styles.statFit + " " + valueClass}
          title={full}
          data-compact={compactValue}
          style={{ "--invest-chars": full.length } as React.CSSProperties}
        >
          <span>{value}</span>
        </span>
      ) : (
        <span
          className={styles.statValue + " " + valueClass}
        >
          {value}
        </span>
      )}
      <span
        className={styles.statSub + " " + subClass}
      >
        {sub ?? " "}
      </span>
    </div>
  );
}

export function PortfolioStatsGrid({ summary, holdings }: Props) {
  const stats = computeStats(holdings);

  return (
    // A section with no accessible name is not exposed as a landmark at all,
    // and this one is a sidebar jump target, so anyone arriving by navigation
    // landed in an unnamed region. Literal label rather than aria-labelledby,
    // because the row has no visible heading of its own.
    <section
      id="portfolio-stats"
      aria-label="Portfolio stats"
      className={styles.statsPanel + " invest-rail-target"}
    >
      <div className={styles.statsGrid}>
        <StatCell
          label="Cost basis"
          hint="What you paid for the holdings you're still tracking."
          value={formatCurrency(summary.totalCost)}
          compactValue={compactCurrency.format(summary.totalCost)}
          sub={
            stats.positions === 0
              ? undefined
              : `Across ${stats.positions} ${stats.positions === 1 ? "position" : "positions"}`
          }
        />
        <StatCell
          label="Positions"
          hint="Number of distinct tickers in the saved book."
          value={String(stats.positions)}
          sub={
            stats.positions === 0
              ? undefined
              : stats.hasPrices
                ? `${stats.concentration.toFixed(1)}% in top three`
                : "— in top three · needs a quote"
          }
        />
        <StatCell
          label="Top holding"
          hint="Largest position by current market value."
          value={stats.topHolding?.symbol ?? "—"}
          sub={
            stats.topHolding
              ? `${stats.topHolding.allocationPercent.toFixed(1)}% of book`
              : undefined
          }
        />
        <StatCell
          label="Best performer"
          hint="Position with the strongest all-time return percentage."
          value={stats.bestPerformer?.symbol ?? "—"}
          sub={
            stats.bestPerformer
              ? formatPercent(stats.bestPerformer.gainLossPercent)
              : undefined
          }
          subTone={
            stats.bestPerformer && stats.bestPerformer.gainLossPercent >= 0
              ? "pos"
              : stats.bestPerformer
                ? "neg"
                : "default"
          }
        />
        <StatCell
          label="Biggest day move"
          hint="Position with the largest absolute change in the latest quoted session."
          value={stats.biggestDayMove?.symbol ?? "—"}
          sub={
            stats.biggestDayMove
              ? formatPercent(stats.biggestDayMove.dayChangePercent)
              : undefined
          }
          subTone={
            stats.biggestDayMove && stats.biggestDayMove.dayChangePercent >= 0
              ? "pos"
              : stats.biggestDayMove
                ? "neg"
                : "default"
          }
        />
        <StatCell
          label="Top-3 concentration"
          hint="Combined allocation of your three largest positions, a quick read on portfolio shape."
          value={stats.positions === 0 || !stats.hasPrices ? "—" : `${stats.concentration.toFixed(1)}%`}
          sub={
            stats.positions === 0
              ? undefined
              : !stats.hasPrices
                ? "Needs a quote"
                : stats.positions <= 3
                ? "Whole book"
                : `${stats.positions - 3} more ${stats.positions === 4 ? "position" : "positions"}`
          }
        />
      </div>
    </section>
  );
}
