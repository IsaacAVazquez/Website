"use client";

import { Check, Pencil, Search, Trash2, X } from "lucide-react";
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useStockData } from "@/hooks/useStockData";
import { isSecondPress } from "@/lib/doublePress";
import { escapeCsvValue } from "@/lib/utils";
import { downloadFile } from "@/lib/downloadFile";
import {
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
} from "@/lib/investmentFormatting";
import type { EnhancedHolding, PriceData, StockPrice } from "@/types/investment";
import { holdingColor } from "./holdingPalette";
import styles from "@/app/investments/investments.module.css";

interface Props {
  holdings: EnhancedHolding[];
  onUpdate: (symbol: string, updates: { shares?: number; averageCost?: number }) => void;
  onRemove: (symbol: string) => void;
  onResearch: (symbol: string) => void;
  /** Every symbol in the portfolio, so a filtered table keeps each holding's colour. */
  portfolioSymbols?: readonly string[];
  /** Controls printed in the table head beside Export CSV, such as the filter. */
  toolbar?: React.ReactNode;
  /** The empty row, when the table is empty for a reason other than the filter. */
  emptyMessage?: string;
}

// The stylesheet hides .col-trend in print and at 1500px and under, and the
// sparkline is all a row reads from the per-symbol snapshot, so a row only
// downloads it where the column shows. Keep this in step with that rule.
const TREND_COLUMN_QUERY = "screen and (min-width: 93.8125em)";

function subscribeToTrendColumn(onChange: () => void) {
  const query = window.matchMedia(TREND_COLUMN_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function sparkPath(data: number[], w = 86, h = 26): string {
  if (data.length < 2) return "";
  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const stepX = w / (data.length - 1);
  return data
    .map((v, i) => {
      const x = i * stepX;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

interface RowProps {
  holding: EnhancedHolding;
  color: string;
  showTrend: boolean;
  onUpdate: Props["onUpdate"];
  onRemove: Props["onRemove"];
  onResearch: Props["onResearch"];
}

function HoldingRow({ holding, color, showTrend, onUpdate, onRemove, onResearch }: RowProps) {
  // What the fields held when Edit was pressed, and null while the row isn't being edited.
  const [opened, setOpened] = useState<{ shares: string; cost: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Focus follows the remove confirmation so a keyboard user is not dropped
  // to the top of the page when the buttons swap out.
  const removeRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Closing the editor swaps it back for the row, so focus returns to Edit.
  const editRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmDelete) cancelRef.current?.focus();
  }, [confirmDelete]);
  const [editShares, setEditShares] = useState("");
  const [editCost, setEditCost] = useState("");
  const [editError, setEditError] = useState<{ field: "shares" | "cost"; message: string } | null>(null);
  const editErrorId = `edit-error-${holding.symbol}`;

  const { data: priceData } = useStockData<PriceData>(showTrend ? holding.symbol : null, "price");
  const sparkData = React.useMemo(() => {
    if (!priceData || !Array.isArray(priceData)) return [];
    return (priceData as StockPrice[]).slice(-30).map((p) => p.close);
  }, [priceData]);

  const dayPositive = holding.dayChangePercent >= 0;
  const plPositive = holding.gainLoss >= 0;
  const allocPct = holding.allocationPercent ?? 0;

  function openEditor() {
    const shares = String(holding.shares);
    const cost = String(holding.averageCost);
    setEditShares(shares);
    setEditCost(cost);
    setOpened({ shares, cost });
  }

  function closeEditor() {
    setEditError(null);
    setOpened(null);
    setTimeout(() => editRef.current?.focus(), 0);
  }

  // An invalid value keeps the editor open with the add form's messages.
  function handleSave() {
    const shares = parseFloat(editShares);
    const cost = parseFloat(editCost);
    if (isNaN(shares) || shares <= 0) {
      setEditError({ field: "shares", message: "Shares must be a positive number." });
      return;
    }
    if (isNaN(cost) || cost <= 0) {
      setEditError({ field: "cost", message: "Average cost must be a positive number." });
      return;
    }
    // Only what was typed, so an edit from another tab keeps the other figure.
    onUpdate(holding.symbol, {
      ...(editShares !== opened?.shares && { shares }),
      ...(editCost !== opened?.cost && { averageCost: cost }),
    });
    closeEditor();
  }

  function handleEditKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeEditor();
    }
  }

  if (opened) {
    return (
      <tr>
        <td colSpan={8} style={{ paddingBlock: "var(--c97-sp-2)" }}>
          <div className="flex flex-wrap items-center" style={{ gap: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-0)" }}>
            <div className={styles.tick}>
              <span className={styles.tickBar} style={{ background: color }} aria-hidden="true" />
              <div>
                <div className={styles.tickSym}>{holding.symbol}</div>
                <div className={styles.tickName}>Edit position</div>
              </div>
            </div>
            <label className="text-2xs font-semibold uppercase tracking-[0.14em] text-[var(--c97-ink-2)]">
              Shares
              <input
                type="number"
                step="0.0001"
                min="0"
                value={editShares}
                onChange={(e) => { setEditShares(e.target.value); setEditError(null); }}
                aria-invalid={editError?.field === "shares" || undefined}
                aria-describedby={editError?.field === "shares" ? editErrorId : undefined}
                onKeyDown={handleEditKeyDown}
                autoFocus
                className="c97-field c97-mono"
                style={{ width: "7rem", marginInlineStart: "var(--c97-sp-2)" }}
              />
            </label>
            <label className="text-2xs font-semibold uppercase tracking-[0.14em] text-[var(--c97-ink-2)]">
              Avg cost
              <input
                type="number"
                step="0.01"
                min="0"
                value={editCost}
                onChange={(e) => { setEditCost(e.target.value); setEditError(null); }}
                aria-invalid={editError?.field === "cost" || undefined}
                aria-describedby={editError?.field === "cost" ? editErrorId : undefined}
                onKeyDown={handleEditKeyDown}
                className="c97-field c97-mono"
                style={{ width: "7rem", marginInlineStart: "var(--c97-sp-2)" }}
              />
            </label>
            <div className="invest-row-actions ml-auto">
              <button
                type="button"
                className="invest-ghost is-primary"
                onClick={handleSave}
              >
                Save
              </button>
              <button
                type="button"
                className="invest-ghost"
                onClick={closeEditor}
              >
                Cancel
              </button>
            </div>
            {editError ? (
              <p id={editErrorId} role="alert" className="text-xs text-[var(--c97-negative)]" style={{ flexBasis: "100%", margin: 0 }}>
                {editError.message}
              </p>
            ) : null}
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <th scope="row">
        <div className={styles.tick}>
          <span className={styles.tickBar} style={{ background: color }} aria-hidden="true" />
          <div>
            <div className={styles.tickSym} data-testid="ticker-symbol">{holding.symbol}</div>
            <div className={styles.tickName} title={holding.name ?? holding.symbol}>
              {holding.name ?? holding.symbol}
            </div>
          </div>
        </div>
      </th>
      <td className="num">
        <div>{formatCurrency(holding.currentPrice)}</div>
        {holding.priceSource !== "live" ? (
          <div className="text-3xs font-medium text-[var(--c97-warning)]">
            {holding.priceSource === "saved" ? "Saved quote" : "Cost basis"}
          </div>
        ) : null}
      </td>
      <td className="num">
        {holding.priceSource === "live" ? (
          <span
            className={dayPositive ? "text-[var(--c97-positive)]" : "text-[var(--c97-negative)]"}
            style={{ fontWeight: 600 }}
          >
            {formatPercent(holding.dayChangePercent)}
          </span>
        ) : (
          <span className="text-[var(--c97-ink-2)]">—</span>
        )}
      </td>
      <td className="col-trend">
        {sparkData.length >= 2 ? (
          <svg className="invest-spark" viewBox="0 0 86 26" preserveAspectRatio="none" aria-hidden="true">
            <path
              d={sparkPath(sparkData)}
              fill="none"
              stroke={color}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <span className="text-2xs text-[var(--c97-ink-2)]">—</span>
        )}
      </td>
      <td className="num" style={{ color: "var(--c97-ink-2)", fontWeight: 600 }}>
        {formatCurrency(holding.currentValue)}
      </td>
      <td>
        <div className="invest-alloc-bar">
          <div className="invest-alloc-track">
            <div
              className="invest-alloc-fill"
              style={{ width: `${allocPct}%`, background: color }}
            />
          </div>
          <span className="invest-alloc-pct">{allocPct.toFixed(1)}%</span>
        </div>
      </td>
      <td className="num">
        {holding.priceSource === "costBasis" ? (
          // Valued at cost there is no return to colour, as in the Day column.
          <span className="text-[var(--c97-ink-2)]">—</span>
        ) : (
          <>
            <div
              className={plPositive ? "text-[var(--c97-positive)]" : "text-[var(--c97-negative)]"}
              style={{ fontWeight: 600 }}
            >
              {formatSignedCurrency(holding.gainLoss)}
            </div>
            <div className="text-2xs text-[var(--c97-ink-2)]">
              {formatPercent(holding.gainLossPercent)}
            </div>
          </>
        )}
      </td>
      <td>
        <div className="invest-row-actions">
          {confirmDelete ? (
            <>
              <button
                type="button"
                className="invest-ghost is-primary"
                aria-label="Confirm remove holding"
                onClick={(event) => {
                  // A quick run of presses on Remove ends here, and Safari has moved focus by then.
                  if (isSecondPress(event)) {
                    cancelRef.current?.focus();
                    return;
                  }
                  onRemove(holding.symbol);
                  setConfirmDelete(false);
                }}
              >
                <Check size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="invest-ghost"
                ref={cancelRef}
                aria-label="Cancel remove"
                onClick={() => {
                  setConfirmDelete(false);
                  setTimeout(() => removeRef.current?.focus(), 0);
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="invest-ghost is-primary"
                onClick={() => onResearch(holding.symbol)}
                aria-label={`Research ${holding.symbol}`}
                title={`Research ${holding.symbol}`}
              >
                <Search size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="invest-ghost"
                ref={editRef}
                onClick={openEditor}
                aria-label={`Edit ${holding.symbol}`}
                title={`Edit ${holding.symbol}`}
              >
                <Pencil size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="invest-ghost"
                ref={removeRef}
                onClick={() => setConfirmDelete(true)}
                aria-label={`Remove ${holding.symbol}`}
                title={`Remove ${holding.symbol}`}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

function buildHoldingsCsv(holdings: EnhancedHolding[]): string {
  const header = [
    "symbol",
    "name",
    "shares",
    "averageCost",
    "currentPrice",
    "currentValue",
    "gainLoss",
    "gainLossPercent",
  ];
  const rows = holdings.map((h) =>
    [
      h.symbol,
      h.name,
      h.shares,
      h.averageCost,
      h.currentPrice,
      h.currentValue,
      h.gainLoss,
      h.gainLossPercent,
    ]
      .map(escapeCsvValue)
      .join(","),
  );
  // Leading BOM so Excel opens the UTF-8 file with the right encoding.
  return `\uFEFF${[header.join(","), ...rows].join("\r\n")}`;
}

export function HoldingsTable({ holdings, onUpdate, onRemove, onResearch, portfolioSymbols, toolbar, emptyMessage }: Props) {
  const sorted = React.useMemo(
    () =>
      [...holdings].sort(
        (a, b) => (b.allocationPercent ?? 0) - (a.allocationPercent ?? 0),
      ),
    [holdings],
  );
  const showTrend = useSyncExternalStore(
    subscribeToTrendColumn,
    () => window.matchMedia(TREND_COLUMN_QUERY).matches,
    () => false,
  );

  // A removed row takes its focused button with it, so focus moves to the
  // next row's first action, or to the table when no row follows.
  const regionRef = useRef<HTMLDivElement>(null);
  const focusAfterRemove = useRef<string | null>(null);
  function handleRemove(symbol: string) {
    const index = sorted.findIndex((h) => h.symbol === symbol);
    focusAfterRemove.current = sorted[index + 1]?.symbol ?? sorted[index - 1]?.symbol ?? "";
    onRemove(symbol);
  }
  useEffect(() => {
    const next = focusAfterRemove.current;
    if (next === null) return;
    focusAfterRemove.current = null;
    const region = regionRef.current;
    (region?.querySelector<HTMLElement>(`button[aria-label="Research ${next}"]`) ?? region)?.focus();
  }, [sorted]);

  // portfolioSymbols is the whole book, so a filter that hides rows reads as
  // "0 of 4 positions" and not as an empty portfolio.
  const total = portfolioSymbols?.length ?? holdings.length;

  function handleExportCsv() {
    if (holdings.length === 0) return;
    downloadFile(
      `portfolio-holdings-${new Date().toISOString().slice(0, 10)}.csv`,
      buildHoldingsCsv(sorted),
      "text/csv;charset=utf-8",
    );
  }

  return (
    <section id="holdings-list" className="invest-panel invest-rail-target">
      <div className="invest-panel-head">
        <div>
          <h2>Holdings</h2>
          <div className="invest-panel-head-meta">
            {holdings.length < total ? `${holdings.length} of ${total}` : holdings.length}{" "}
            {(holdings.length < total ? total : holdings.length) === 1 ? "position" : "positions"}
            {holdings.length > 0 ? " · sorted by allocation" : null}
          </div>
        </div>
        <div className="invest-panel-tools">
          {toolbar}
          {total > 0 ? (
            <button
              type="button"
              className="invest-ghost"
              onClick={handleExportCsv}
            >
              Export CSV
            </button>
          ) : null}
        </div>
      </div>
      <div ref={regionRef} className="overflow-x-auto invest-holdings-scroll" role="region" tabIndex={0} aria-label="Holdings table">
        <table className="invest-holdings">
          <thead>
            <tr>
              <th scope="col">Asset</th>
              <th scope="col" className="num">Price</th>
              <th scope="col" className="num">Day</th>
              <th scope="col" className="col-trend">Trend (30d)</th>
              <th scope="col" className="num">Holdings</th>
              <th scope="col">Allocation</th>
              <th scope="col" className="num">P/L</th>
              <th scope="col"><span className="sr-only">Row actions</span></th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="invest-empty-row"
                >
                  <div>{emptyMessage ?? "No holdings match this filter. Clear the search box to see every position."}</div>
                </td>
              </tr>
            ) : null}
            {sorted.map((h) => (
              <HoldingRow
                key={h.symbol}
                holding={h}
                color={holdingColor(h.symbol, portfolioSymbols ?? holdings.map((holding) => holding.symbol))}
                showTrend={showTrend}
                onUpdate={onUpdate}
                onRemove={handleRemove}
                onResearch={onResearch}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
