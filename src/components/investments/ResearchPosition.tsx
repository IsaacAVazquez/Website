"use client";

import React from "react";
import { TerminalPanel } from "./TerminalPanel";
import type { EnhancedHolding } from "@/types/investment";
import {
  formatCurrency,
  formatPercent as signedPercent,
  formatSignedCurrency,
} from "@/lib/investmentFormatting";
import { isFiniteNumber } from "@/lib/utils";

interface Props {
  position: EnhancedHolding;
}

// The shared formatters with a dash for a figure the position does not have.
const currency = (n: number | undefined, fractionDigits = 2) =>
  isFiniteNumber(n) ? formatCurrency(n, fractionDigits) : "—";
const signedCurrency = (n: number | undefined) =>
  isFiniteNumber(n) ? formatSignedCurrency(n) : "—";

function shareLabel(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function toneClass(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n) || n === 0) return "text-[var(--c97-ink)]";
  return n > 0 ? "text-[var(--c97-positive)]" : "text-[var(--c97-negative)]";
}

/**
 * "Your position" — surfaces the held lot for the symbol under research, drawn
 * straight from the local portfolio (no fabricated figures). Renders only when
 * the symbol is actually held, so the deep-dive carries the same position
 * context the prototype's right column did, without inventing data.
 */
export function ResearchPosition({ position }: Props) {
  const {
    shares,
    averageCost,
    currentValue,
    gainLoss,
    gainLossPercent,
    dayChange,
    dayChangePercent,
    allocationPercent,
  } = position;

  const alloc =
    allocationPercent !== null && Number.isFinite(allocationPercent)
      ? Math.max(0, Math.min(100, allocationPercent))
      : null;

  // With no quote and no saved close the hook values the lot at cost basis,
  // which read as a real $0 return under a caption promising the last close.
  const priced = position.priceSource !== "costBasis";
  const unavailable = "Price unavailable";
  const metrics: { label: string; value: string; toneValue?: number }[] = [
    { label: "Shares", value: shareLabel(shares) },
    { label: "Avg cost", value: currency(averageCost) },
    { label: "Market value", value: priced ? currency(currentValue, 0) : unavailable },
    {
      label: "Total return",
      value: priced ? `${signedCurrency(gainLoss)} · ${signedPercent(gainLossPercent)}` : unavailable,
      toneValue: priced ? gainLoss : undefined,
    },
    {
      label: "Day P/L",
      // The hook leaves the day's move out of a saved quote, and a zero here
      // would read as a flat day.
      value:
        position.priceSource === "saved"
          ? "No live quote"
          : priced
            ? `${signedCurrency(dayChange)} · ${signedPercent(dayChangePercent)}`
            : unavailable,
      toneValue: priced && position.priceSource !== "saved" ? dayChange : undefined,
    },
  ];

  return (
    <TerminalPanel ariaLabel="Your position">
      <div className="flex items-center justify-between" style={{ gap: "var(--c97-sp-1)", marginBottom: "var(--c97-sp-2)" }}>
        <div>
          <p className="invest-rail-section-label">Your position</p>
          <p className="text-xs text-[var(--c97-label)]" style={{ marginTop: "var(--c97-sp-0)" }}>
            From your local portfolio. Latest market quote when available, else the last quote this browser received, and no price without either.
          </p>
        </div>
        <span className="research-badge-pill held">
          Held · {shareLabel(shares)} sh
        </span>
      </div>

      <div className="research-key-metrics" role="list" aria-label="Position metrics">
        {metrics.map((m) => (
          <div className="research-key-metric" key={m.label} role="listitem">
            <span className="research-key-metric-label">{m.label}</span>
            <span className={`research-key-metric-value ${toneClass(m.toneValue)}`}>
              {m.value}
            </span>
          </div>
        ))}
      </div>

      {alloc !== null ? (
        <div style={{ marginTop: "var(--c97-sp-2)" }}>
          <div className="flex items-center justify-between text-xs text-[var(--c97-ink-2)]" style={{ marginBottom: "var(--c97-sp-0)" }}>
            <span>Allocation</span>
            <span className="font-semibold text-[var(--c97-ink)]">
              {alloc.toFixed(1)}%
            </span>
          </div>
          <div
            className="invest-own-colors h-2 w-full overflow-hidden bg-[var(--c97-panel)]"
            role="img"
            aria-label={`Allocation ${alloc.toFixed(1)} percent of portfolio`}
          >
            <div
              className="h-full bg-[var(--c97-accent)]"
              style={{ width: `${alloc}%` }}
            />
          </div>
        </div>
      ) : null}
    </TerminalPanel>
  );
}
