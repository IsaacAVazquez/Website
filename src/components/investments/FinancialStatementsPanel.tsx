"use client";

import React, { useState } from "react";
import { TerminalPanel } from "./TerminalPanel";
import { useStockData } from "@/hooks/useStockData";
import type { InvestmentSection } from "@/types/investment";
import { ErrorState } from "./ErrorState";

interface Props { symbol: string }

type StatementType = "income_statement" | "balance_sheet" | "cash_flow";
type Period = "quarterly" | "annual";

const TABS: { key: StatementType; label: string }[] = [
  { key: "income_statement", label: "Income statement" },
  { key: "balance_sheet",    label: "Balance sheet" },
  { key: "cash_flow",        label: "Cash flow" },
];

function formatNum(val: unknown): string {
  const n = typeof val === "number" ? val : Number(val);
  if (isNaN(n)) return String(val ?? "—");
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

// API returns { quarterly: [...], annual: [...] } for financial statements.
// Pick the selected period array and normalize to { columns, rows } for rendering.
function normalize(
  raw: unknown,
  period: Period
): { columns: string[]; rows: Record<string, unknown>[] } | null {
  if (!raw || typeof raw !== "object") return null;

  let arr: unknown;

  if (Array.isArray(raw)) {
    arr = raw;
  } else {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj[period])) {
      arr = obj[period];
    } else if (Array.isArray(obj.quarterly)) {
      arr = obj.quarterly;
    } else {
      // Fallback: object of { rowLabel: { period: value } }
      const rows = Object.entries(obj).map(([label, vals]) => ({
        label,
        ...(vals as Record<string, unknown>),
      }));
      if (rows.length === 0) return null;
      const allCols = Array.from(new Set(rows.flatMap(Object.keys)));
      return { columns: allCols, rows };
    }
  }

  if (!Array.isArray(arr) || arr.length === 0) return null;
  const columns = Object.keys(arr[0] as object);
  return { columns, rows: arr as Record<string, unknown>[] };
}

function StatementTable({
  section,
  symbol,
  period,
}: {
  section: InvestmentSection;
  symbol: string;
  period: Period;
}) {
  const { data, isLoading, error, isNotFetched, refetch } = useStockData(symbol, section);

  if (isLoading) {
    return (
      <div className="flex flex-col" style={{ rowGap: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-1)" }} role="status" aria-busy="true">
        <span className="sr-only">Loading financial statement</span>
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className="c97-skeleton" style={{ height: 28 }} />
        ))}
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} isNotFetched={isNotFetched} onRetry={refetch} />;
  }

  const table = normalize(data, period);
  if (!table) {
    return <p className="text-sm text-[var(--c97-label)]" style={{ paddingBlock: "var(--c97-sp-2)" }}>No data available.</p>;
  }

  // Identify the label column (first string column) vs numeric period columns
  const labelCol = table.columns[0];
  const periodCols = table.columns.slice(1, 9); // cap at 8 periods

  return (
    <div className="overflow-x-auto" style={{ marginInline: "calc(-1 * var(--c97-sp-0))" }} role="region" tabIndex={0} aria-label="Financial statement table">
      <table className="w-full text-xs min-w-[480px]" aria-label={TABS.find((tab) => tab.key === section)?.label}>
        <thead>
          <tr className="border-b border-[var(--c97-rule)]">
            <th scope="col" className="text-left text-[var(--c97-label)] font-medium w-[8rem] sm:w-40 sticky left-0 bg-[var(--c97-panel)]" style={{ paddingBlock: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-1)" }}>
              Metric
            </th>
            {periodCols.map((col) => (
              <th
                key={col}
                scope="col"
                className="text-right text-[var(--c97-label)] font-medium whitespace-nowrap" style={{ paddingBlock: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-1)" }}
              >
                {String(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr
              key={i}
              className="border-b border-[var(--c97-rule)] last:border-0 hover:bg-[var(--c97-panel)] transition-colors"
            >
              <th scope="row" className="text-left text-[var(--c97-ink-2)] font-medium sticky left-0 bg-[var(--c97-panel)] sm:whitespace-nowrap" style={{ paddingBlock: "var(--c97-sp-1)", paddingInline: "var(--c97-sp-1)" }}>
                {String(row[labelCol] ?? "")}
              </th>
              {periodCols.map((col) => {
                const val = row[col];
                const n = typeof val === "number" ? val : Number(val);
                const isNeg = !isNaN(n) && n < 0;
                return (
                  <td
                    key={col}
                    style={{ padding: "var(--c97-sp-1)" }}
                    className={`text-right whitespace-nowrap ${isNeg ? "text-[var(--c97-negative)]" : "text-[var(--c97-ink)]"}`}
                  >
                    {val !== undefined && val !== null && val !== "*" ? formatNum(val) : "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FinancialStatementsPanel({ symbol }: Props) {
  const [activeTab, setActiveTab] = useState<StatementType>("income_statement");
  const [period, setPeriod] = useState<Period>("quarterly");

  return (
    <TerminalPanel>
      {/* Statement type tabs + period toggle */}
      <div className="flex items-center justify-between flex-wrap" style={{ gap: "var(--c97-sp-1)", marginBottom: "var(--c97-sp-2)" }}>
        <div className="flex overflow-x-auto" style={{ gap: "var(--c97-sp-0)", paddingBottom: "var(--c97-sp-0)" }} role="group" aria-label="Financial statement">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeTab === key}
              onClick={() => setActiveTab(key)}
              style={{ paddingInline: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-0)" }}
              className={`shrink-0 text-xs font-medium transition whitespace-nowrap min-h-touch ${
                activeTab === key
                  ? "bg-[var(--c97-accent)] text-[var(--c97-surface)]"
                  : "text-[var(--c97-ink-2)] hover:bg-[var(--c97-panel)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Period toggle */}
        <div className="flex shrink-0" style={{ gap: "var(--c97-sp-0)" }} role="group" aria-label="Period">
          {(["quarterly", "annual"] as Period[]).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              style={{ paddingInline: "var(--c97-sp-1)", paddingBlock: "var(--c97-sp-0)" }}
              className={`text-xs font-medium transition capitalize min-h-touch ${
                period === p
                  ? "bg-[var(--c97-rule)] text-[var(--c97-ink)]"
                  : "text-[var(--c97-label)] hover:bg-[var(--c97-panel)]"
              }`}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <StatementTable section={activeTab} symbol={symbol} period={period} />
    </TerminalPanel>
  );
}
